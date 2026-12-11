const router = require('express').Router();
const { pool } = require('../db/mysql');
const Product = require('../models/product');
const { User } = require('../db/sequelize');
const { AppError, wrap } = require('../errors');
const { auth, authorize, intId } = require('../middleware');
const { reverseItem } = require('../services/ledger');
const { logAudit } = require('../services/audit');

function returnWindowDays() {
  const parsed = parseInt(process.env.RETURN_WINDOW_DAYS, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 14;
}

function cleanText(value, messageKey, max) {
  const text = String(value ?? '').trim();
  if (text.length < 2 || text.length > max) throw new AppError(422, 'err.validation', [messageKey]);
  return text;
}

async function present(rows) {
  if (!rows.length) return rows;
  const [messages] = await pool.query(
    'SELECT * FROM return_messages WHERE return_id IN (?) ORDER BY id',
    [rows.map((r) => r.id)]
  );
  const userIds = [...new Set([
    ...rows.map((r) => r.buyer_id),
    ...rows.map((r) => r.seller_id),
    ...messages.map((m) => m.sender_id)
  ].filter(Boolean))];
  const users = userIds.length ? await User.findAll({ where: { id: userIds }, attributes: ['id', 'name', 'avatarUrl'] }) : [];
  const byId = new Map(users.map((u) => [u.id, { id: u.id, name: u.name, avatarUrl: u.avatarUrl || null }]));
  return rows.map((row) => ({
    ...row,
    amount: Number(row.amount),
    buyer: byId.get(row.buyer_id) || null,
    seller: row.seller_id ? byId.get(row.seller_id) || null : null,
    messages: messages
      .filter((m) => m.return_id === row.id)
      .map((m) => ({ ...m, sender: byId.get(m.sender_id) || null }))
  }));
}

async function loadReturn(id) {
  const [rows] = await pool.query('SELECT * FROM return_requests WHERE id = ?', [id]);
  if (!rows.length) throw new AppError(404, 'nf.return');
  return rows[0];
}

function assertParty(req, row) {
  const isAdmin = req.user.role === 'admin';
  const isBuyer = row.buyer_id === req.user.id;
  const isSeller = row.seller_id === req.user.id;
  if (!isAdmin && !isBuyer && !isSeller) throw new AppError(403, 'return.forbidden');
  return { isAdmin, isBuyer, isSeller };
}

async function applyApproval(row) {
  const [[item]] = await pool.query('SELECT quantity FROM order_items WHERE id = ?', [row.order_item_id]);
  const quantity = item ? Number(item.quantity) : 1;
  await Product.updateOne({ _id: row.product_id }, { $inc: { stock: quantity } }).catch(() => {});
  await reverseItem(row.order_item_id, row.id).catch((e) => console.error('Ledger reverse:', e.message));
}

// Покупатель открывает возврат по позиции доставленного заказа в пределах окна возврата
router.post('/returns', auth, wrap(async (req, res) => {
  const itemId = intId(req.body.orderItemId);
  const reason = cleanText(req.body.reason, 'return.reason', 500);
  const [[joined]] = await pool.query(
    `SELECT oi.*, o.user_id AS buyer_id, o.status AS order_status, o.created_at AS order_created_at
     FROM order_items oi JOIN orders o ON o.id = oi.order_id WHERE oi.id = ?`,
    [itemId]
  );
  if (!joined || joined.buyer_id !== req.user.id) throw new AppError(404, 'nf.orderItem');
  if (joined.order_status !== 'delivered') throw new AppError(409, 'return.orderState');
  const ageMs = Date.now() - new Date(joined.order_created_at).getTime();
  if (ageMs > returnWindowDays() * 24 * 60 * 60 * 1000) throw new AppError(409, 'return.window');

  const [open] = await pool.query(
    "SELECT id FROM return_requests WHERE order_item_id = ? AND status NOT IN ('approved', 'rejected')",
    [itemId]
  );
  if (open.length) throw new AppError(409, 'return.duplicate');

  const amount = Math.round(Number(joined.unit_price) * Number(joined.quantity) * 100) / 100;
  const [inserted] = await pool.query(
    'INSERT INTO return_requests (order_item_id, order_id, buyer_id, seller_id, product_id, reason, amount) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [itemId, joined.order_id, req.user.id, joined.seller_id ?? null, joined.product_id, reason, amount]
  );
  const row = await loadReturn(inserted.insertId);
  res.status(201).json((await present([row]))[0]);
}));

// Свои возвраты покупателя и, отдельной выборкой, возвраты продавца для кабинета
router.get('/my/returns', auth, wrap(async (req, res) => {
  const asSeller = req.query.as === 'seller' && (req.user.role === 'seller' || req.user.role === 'admin');
  const where = asSeller
    ? (req.user.role === 'admin' ? '' : 'WHERE seller_id = ?')
    : 'WHERE buyer_id = ?';
  const params = asSeller ? (req.user.role === 'admin' ? [] : [req.user.id]) : [req.user.id];
  const [rows] = await pool.query(`SELECT * FROM return_requests ${where} ORDER BY id DESC`, params);
  res.json(await present(rows));
}));

router.get('/returns/:id', auth, wrap(async (req, res) => {
  const row = await loadReturn(intId(req.params.id));
  assertParty(req, row);
  res.json((await present([row]))[0]);
}));

router.post('/returns/:id/messages', auth, wrap(async (req, res) => {
  const row = await loadReturn(intId(req.params.id));
  const party = assertParty(req, row);
  const text = cleanText(req.body.text, 'return.text', 1000);
  const role = party.isAdmin ? 'admin' : party.isSeller ? 'seller' : 'buyer';
  const [inserted] = await pool.query(
    'INSERT INTO return_messages (return_id, sender_id, sender_role, text) VALUES (?, ?, ?, ?)',
    [row.id, req.user.id, role, text]
  );
  const [[saved]] = await pool.query('SELECT * FROM return_messages WHERE id = ?', [inserted.insertId]);
  res.status(201).json(saved);
}));

// Решение продавца по новому запросу
router.put('/returns/:id/seller-decision', auth, wrap(async (req, res) => {
  const row = await loadReturn(intId(req.params.id));
  if (row.seller_id !== req.user.id && req.user.role !== 'admin') throw new AppError(403, 'return.forbidden');
  const decision = String(req.body.decision || '');
  if (!['approve', 'reject'].includes(decision)) throw new AppError(422, 'err.validation', ['return.decision']);
  if (row.status !== 'pending') throw new AppError(409, 'return.state');

  if (decision === 'approve') {
    await pool.query(
      "UPDATE return_requests SET status = 'seller_approved', seller_decision = 'approve' WHERE id = ? AND status = 'pending'",
      [row.id]
    );
    await applyApproval(row);
  } else {
    await pool.query(
      "UPDATE return_requests SET status = 'seller_rejected', seller_decision = 'reject' WHERE id = ? AND status = 'pending'",
      [row.id]
    );
  }
  res.json((await present([await loadReturn(row.id)]))[0]);
}));

// Покупатель эскалирует отклоненный продавцом возврат администратору
router.post('/returns/:id/escalate', auth, wrap(async (req, res) => {
  const row = await loadReturn(intId(req.params.id));
  if (row.buyer_id !== req.user.id) throw new AppError(403, 'return.forbidden');
  if (row.status !== 'seller_rejected') throw new AppError(409, 'return.state');
  await pool.query("UPDATE return_requests SET status = 'escalated' WHERE id = ? AND status = 'seller_rejected'", [row.id]);
  res.json((await present([await loadReturn(row.id)]))[0]);
}));

// Финальное решение администратора по эскалированному спору
router.put('/returns/:id/admin-decision', auth, authorize('admin'), wrap(async (req, res) => {
  const row = await loadReturn(intId(req.params.id));
  const decision = String(req.body.decision || '');
  if (!['approve', 'reject'].includes(decision)) throw new AppError(422, 'err.validation', ['return.decision']);
  if (row.status !== 'escalated') throw new AppError(409, 'return.state');

  const finalStatus = decision === 'approve' ? 'approved' : 'rejected';
  await pool.query('UPDATE return_requests SET status = ?, admin_decision = ? WHERE id = ? AND status = ?', [finalStatus, decision, row.id, 'escalated']);
  if (decision === 'approve') await applyApproval(row);
  await logAudit(req.user.id, 'return.adminDecision', `${row.id}:${decision}`);
  res.json((await present([await loadReturn(row.id)]))[0]);
}));

// Администратору нужен общий список споров
router.get('/admin/returns', auth, authorize('admin'), wrap(async (req, res) => {
  const clauses = [];
  const params = [];
  if (['pending', 'seller_approved', 'seller_rejected', 'escalated', 'approved', 'rejected'].includes(req.query.status)) {
    clauses.push('status = ?');
    params.push(req.query.status);
  }
  const where = clauses.length ? 'WHERE ' + clauses.join(' AND ') : '';
  const [rows] = await pool.query(`SELECT * FROM return_requests ${where} ORDER BY id DESC`, params);
  res.json(await present(rows));
}));

module.exports = router;
