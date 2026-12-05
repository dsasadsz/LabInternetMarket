const router = require('express').Router();
const { pool } = require('../db/mysql');
const Product = require('../models/product');
const { AppError, wrap } = require('../errors');
const { adminOnly, intId } = require('../middleware');

// Проверка тела запроса, все ошибки возвращаются одним ответом 422
function check(b) {
  const errors = [];
  if (!/^[a-f0-9]{24}$/i.test(b.productId || '')) errors.push('v.order.product');
  if (!Number.isInteger(b.quantity) || b.quantity < 1 || b.quantity > 100) errors.push('v.order.quantity');
  if (errors.length) throw new AppError(422, 'err.validation', errors);
}

// Администратор видит все заказы, покупатель только свои
router.get('/', wrap(async (req, res) => {
  const own = req.user.role !== 'admin';
  const [rows] = await pool.query(`SELECT * FROM orders ${own ? 'WHERE user_id = ?' : ''} ORDER BY id DESC`, own ? [req.user.id] : []);
  res.json(rows);
}));

router.get('/:id', wrap(async (req, res) => {
  const [rows] = await pool.query('SELECT * FROM orders WHERE id = ?', [intId(req.params.id)]);
  if (!rows.length || (req.user.role !== 'admin' && rows[0].user_id !== req.user.id)) throw new AppError(404, 'nf.order');
  res.json(rows[0]);
}));

// Создание заказа: товар берется из MongoDB, остаток уменьшается сразу.
// Покупатель определяется по токену, а не по телу запроса.
router.post('/', wrap(async (req, res) => {
  check(req.body);
  const { productId, quantity } = req.body;
  const product = await Product.findOneAndUpdate({ _id: productId, stock: { $gte: quantity } }, { $inc: { stock: -quantity } });
  if (!product) {
    if (!(await Product.exists({ _id: productId }))) throw new AppError(404, 'nf.product');
    throw new AppError(409, 'conflict.stock');
  }
  try {
    const total = product.price * quantity;
    const [r] = await pool.query(
      'INSERT INTO orders (user_id, product_id, customer, quantity, total) VALUES (?, ?, ?, ?, ?)',
      [req.user.id, productId, req.user.name, quantity, total]
    );
    res.status(201).json({ id: r.insertId, user_id: req.user.id, product_id: productId, customer: req.user.name, quantity, total, status: 'new' });
  } catch (e) {
    // Возвращает остаток на склад, если заказ не удалось сохранить
    await Product.updateOne({ _id: productId }, { $inc: { stock: quantity } });
    throw e;
  }
}));

// Смена статуса только для администратора; отправленный заказ изменить нельзя
router.put('/:id/status', adminOnly, wrap(async (req, res) => {
  const id = intId(req.params.id);
  const { status } = req.body;
  if (!['new', 'paid', 'shipped'].includes(status)) throw new AppError(422, 'err.validation', ['v.order.status']);
  const [rows] = await pool.query('SELECT status FROM orders WHERE id = ?', [id]);
  if (!rows.length) throw new AppError(404, 'nf.order');
  if (rows[0].status === 'shipped') throw new AppError(409, 'conflict.shipped');
  await pool.query('UPDATE orders SET status = ? WHERE id = ?', [status, id]);
  res.json({ id, status });
}));

router.delete('/:id', adminOnly, wrap(async (req, res) => {
  const [r] = await pool.query('DELETE FROM orders WHERE id = ?', [intId(req.params.id)]);
  if (!r.affectedRows) throw new AppError(404, 'nf.order');
  res.status(204).end();
}));

module.exports = router;
