const router = require('express').Router();
const fs = require('fs');
const { pool } = require('../db/mysql');
const { User } = require('../db/sequelize');
const { AppError, wrap } = require('../errors');
const { auth, authorize, clearUserCache } = require('../middleware');
const { documentUpload, saveVerificationDocument, verificationFilePath } = require('../upload');
const { logAudit } = require('../services/audit');

async function withUser(rows) {
  const ids = [...new Set(rows.map((r) => r.user_id).filter(Boolean))];
  const users = ids.length ? await User.findAll({ where: { id: ids }, attributes: ['id', 'name', 'avatarUrl', 'sellerVerified'] }) : [];
  const byId = new Map(users.map((u) => [u.id, { id: u.id, name: u.name, avatarUrl: u.avatarUrl || null, verified: Boolean(u.sellerVerified) }]));
  return rows.map((r) => ({ ...r, user: byId.get(r.user_id) || null, hasDocument: Boolean(r.document_path) }));
}

// Продавец подает заявку; файл уходит в приватную папку, а не в публичные uploads
router.post('/me/verification', auth, authorize('seller'), documentUpload.single('document'), wrap(async (req, res) => {
  const [pending] = await pool.query(
    "SELECT id FROM seller_verifications WHERE user_id = ? AND status = 'pending'",
    [req.user.id]
  );
  if (pending.length) throw new AppError(409, 'verification.pending');

  let filename = null;
  if (req.file) {
    filename = (await saveVerificationDocument(req.file)).filename;
  }
  const [inserted] = await pool.query(
    'INSERT INTO seller_verifications (user_id, status, document_path) VALUES (?, ?, ?)',
    [req.user.id, 'pending', filename]
  );
  const [[row]] = await pool.query('SELECT * FROM seller_verifications WHERE id = ?', [inserted.insertId]);
  res.status(201).json((await withUser([row]))[0]);
}));

router.get('/me/verification', auth, wrap(async (req, res) => {
  const [rows] = await pool.query(
    'SELECT * FROM seller_verifications WHERE user_id = ? ORDER BY id DESC LIMIT 1',
    [req.user.id]
  );
  const user = await User.findByPk(req.user.id, { attributes: ['sellerVerified'] });
  res.json({
    verified: Boolean(user?.sellerVerified),
    application: rows.length ? (await withUser(rows))[0] : null
  });
}));

// Список заявок для администратора; документы здесь не отдаются, только признак наличия файла
router.get('/admin/verifications', auth, authorize('admin'), wrap(async (req, res) => {
  const where = ['pending', 'approved', 'rejected'].includes(req.query.status) ? 'WHERE status = ?' : '';
  const params = where ? [req.query.status] : [];
  const [rows] = await pool.query(`SELECT * FROM seller_verifications ${where} ORDER BY id DESC LIMIT 100`, params);
  res.json(await withUser(rows));
}));

// Файл заявки доступен только администратору по отдельному маршруту с авторизацией
router.get('/admin/verifications/:id/document', auth, authorize('admin'), wrap(async (req, res) => {
  const [[row]] = await pool.query('SELECT document_path FROM seller_verifications WHERE id = ?', [Number(req.params.id)]);
  if (!row || !row.document_path) throw new AppError(404, 'nf.verification');
  const filePath = verificationFilePath(row.document_path);
  if (!filePath || !fs.existsSync(filePath)) throw new AppError(404, 'nf.verification');
  res.download(filePath);
}));

// Решение администратора: одобрение ставит бейдж проверенного продавца и пишется в аудит
router.put('/admin/verifications/:id', auth, authorize('admin'), wrap(async (req, res) => {
  const decision = String(req.body.decision || '');
  if (!['approve', 'reject'].includes(decision)) throw new AppError(422, 'err.validation', ['return.decision']);
  const comment = String(req.body.comment || '').trim().slice(0, 500) || null;
  const [[row]] = await pool.query('SELECT * FROM seller_verifications WHERE id = ?', [Number(req.params.id)]);
  if (!row) throw new AppError(404, 'nf.verification');
  if (row.status !== 'pending') throw new AppError(409, 'return.state');

  const status = decision === 'approve' ? 'approved' : 'rejected';
  await pool.query(
    'UPDATE seller_verifications SET status = ?, comment = ?, reviewed_by = ?, reviewed_at = NOW() WHERE id = ?',
    [status, comment, req.user.id, row.id]
  );
  if (decision === 'approve') {
    await User.update({ sellerVerified: true }, { where: { id: row.user_id } });
    clearUserCache(row.user_id);
  }
  await logAudit(req.user.id, 'verification.decision', `${row.id}:${decision}`);
  const [[fresh]] = await pool.query('SELECT * FROM seller_verifications WHERE id = ?', [row.id]);
  res.json((await withUser([fresh]))[0]);
}));

module.exports = router;
