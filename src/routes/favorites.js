const router = require('express').Router();
const { pool } = require('../db/mysql');
const Product = require('../models/product');
const { AppError, wrap } = require('../errors');
const { auth } = require('../middleware');

router.use(auth);

router.get('/', wrap(async (req, res) => {
  const [rows] = await pool.query('SELECT product_id, created_at FROM favorites WHERE user_id = ? ORDER BY created_at DESC', [req.user.id]);
  res.json(rows.map((r) => ({ productId: r.product_id, createdAt: r.created_at })));
}));

router.put('/:productId', wrap(async (req, res) => {
  const productId = String(req.params.productId || '');
  if (!/^[a-f0-9]{24}$/i.test(productId)) throw new AppError(400, 'err.badFormat');
  if (!(await Product.exists({ _id: productId }))) throw new AppError(404, 'nf.product');
  await pool.query(
    'INSERT INTO favorites (user_id, product_id) VALUES (?, ?) ON DUPLICATE KEY UPDATE product_id = VALUES(product_id)',
    [req.user.id, productId]
  );
  res.json({ productId, favorite: true });
}));

router.delete('/:productId', wrap(async (req, res) => {
  await pool.query('DELETE FROM favorites WHERE user_id = ? AND product_id = ?', [req.user.id, String(req.params.productId)]);
  res.status(204).end();
}));

module.exports = router;
