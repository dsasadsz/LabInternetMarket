const router = require('express').Router();
const { pool } = require('../db/mysql');
const { User } = require('../db/sequelize');
const { AppError, wrap } = require('../errors');
const { auth, authorize, intId } = require('../middleware');
const { commissionPercent, sellerBalance, recordPayout, round2 } = require('../services/ledger');
const { logAudit } = require('../services/audit');

function csvCell(value) {
  const text = String(value ?? '');
  return /[",\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
}

function plainTitle(raw) {
  try {
    const parsed = JSON.parse(raw);
    return parsed.ru || parsed.kk || parsed.en || '';
  } catch (e) {
    return String(raw || '');
  }
}

// Баланс и проводки продавца для кабинета
router.get('/my/balance', auth, authorize('admin', 'seller'), wrap(async (req, res) => {
  const [entries] = await pool.query(
    'SELECT * FROM ledger_entries WHERE seller_id = ? ORDER BY id DESC LIMIT 50',
    [req.user.id]
  );
  res.json({
    balance: await sellerBalance(req.user.id),
    commissionPercent: commissionPercent(),
    entries: entries.map((e) => ({ ...e, amount: Number(e.amount) }))
  });
}));

// Отчет по продажам продавца в CSV: та же выборка, что /api/my/sales, с комиссией и чистой суммой
router.get('/my/sales.csv', auth, authorize('admin', 'seller'), wrap(async (req, res) => {
  const [rows] = await pool.query(
    `SELECT oi.*, o.created_at AS order_created_at, o.status AS order_status
     FROM order_items oi JOIN orders o ON o.id = oi.order_id
     WHERE oi.seller_id = ? ORDER BY o.created_at DESC, oi.id DESC`,
    [req.user.id]
  );
  const rate = commissionPercent();
  const lines = [['date', 'order_id', 'product_id', 'title', 'quantity', 'unit_price', 'gross', 'commission', 'net', 'status'].join(',')];
  for (const row of rows) {
    const gross = round2(Number(row.unit_price) * Number(row.quantity));
    const commission = row.order_status === 'delivered' ? round2((gross * rate) / 100) : 0;
    const date = row.order_created_at instanceof Date ? row.order_created_at.toISOString() : String(row.order_created_at || '');
    lines.push([
      csvCell(date),
      row.order_id,
      row.product_id,
      csvCell(plainTitle(row.title)),
      row.quantity,
      Number(row.unit_price).toFixed(2),
      gross.toFixed(2),
      commission.toFixed(2),
      (gross - commission).toFixed(2),
      row.order_status
    ].join(','));
  }
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="sales.csv"');
  res.send(lines.join('\n') + '\n');
}));

// Администратору: балансы продавцов и история выплат
router.get('/admin/payouts', auth, authorize('admin'), wrap(async (req, res) => {
  const [balanceRows] = await pool.query(
    `SELECT seller_id, COALESCE(SUM(amount), 0) AS balance FROM ledger_entries GROUP BY seller_id`
  );
  const sellerIds = [...new Set(balanceRows.map((r) => Number(r.seller_id)).filter(Boolean))];
  const sellers = sellerIds.length ? await User.findAll({ where: { id: sellerIds }, attributes: ['id', 'name', 'sellerVerified'] }) : [];
  const nameById = new Map(sellers.map((u) => [u.id, u.name]));
  const [payoutRows] = await pool.query(
    "SELECT * FROM ledger_entries WHERE type = 'payout' ORDER BY id DESC LIMIT 50"
  );
  res.json({
    balances: balanceRows.map((r) => ({
      sellerId: Number(r.seller_id),
      sellerName: nameById.get(Number(r.seller_id)) || null,
      balance: round2(r.balance)
    })),
    payouts: payoutRows.map((e) => ({
      ...e,
      amount: Number(e.amount),
      sellerName: nameById.get(Number(e.seller_id)) || null
    }))
  });
}));

// Выплата проводится новой записью журнала и никогда не превышает текущий баланс
router.post('/admin/payouts', auth, authorize('admin'), wrap(async (req, res) => {
  const sellerId = intId(req.body.sellerId);
  const seller = await User.findByPk(sellerId);
  if (!seller) throw new AppError(404, 'auth.userNotFound');
  const result = await recordPayout(sellerId, req.body.amount);
  await logAudit(req.user.id, 'seller.payout', `${sellerId}:${result.amount}`);
  res.status(201).json(result);
}));

module.exports = router;
