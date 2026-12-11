const router = require('express').Router();
const { pool } = require('../db/mysql');
const { Customer, Coupon } = require('../db/sequelize');
const Product = require('../models/product');
const { AppError, wrap } = require('../errors');
const { auth } = require('../middleware');

const MAX_DISTINCT = 20;
const MAX_PER_ITEM = 100;

router.use(auth);

async function loadCartRows(userId) {
  const [rows] = await pool.query('SELECT * FROM cart_items WHERE user_id = ? ORDER BY product_id', [userId]);
  return rows;
}

async function buildCart(userId, couponCode) {
  const rows = await loadCartRows(userId);
  const ids = rows.map((r) => r.product_id);
  const products = ids.length ? await Product.find({ _id: { $in: ids } }) : [];
  const byId = new Map(products.map((p) => [String(p._id), p]));
  let subtotal = 0;
  let count = 0;
  const items = rows.map((row) => {
    const product = byId.get(row.product_id);
    const available = Boolean(product && product.status === 'active' && product.stock > 0);
    const price = product ? Number(product.price) : 0;
    const line = price * row.quantity;
    if (available) subtotal += line;
    count += row.quantity;
    return {
      productId: row.product_id,
      title: product ? product.name : null,
      price,
      image: product?.images?.[0] || null,
      stock: product ? product.stock : 0,
      quantity: row.quantity,
      available,
      subtotal: line
    };
  });

  let discount = 0;
  let coupon = null;
  if (couponCode) {
    const found = await Coupon.findOne({ where: { code: couponCode } });
    if (!found) throw new AppError(404, 'nf.coupon');
    const customer = await Customer.findOne({ where: { userId } });
    const assigned = customer ? await customer.hasCoupon(found) : false;
    if (!assigned) throw new AppError(400, 'coupon.notAssigned');
    coupon = found;
    discount = Math.round(subtotal * found.discount) / 100;
  }
  return { items, subtotal, discount, total: subtotal - discount, count, couponCode: couponCode || null, couponDiscount: coupon?.discount || 0 };
}

router.get('/', wrap(async (req, res) => {
  res.json(await buildCart(req.user.id, req.query.couponCode ? String(req.query.couponCode) : null));
}));

router.put('/items/:productId', wrap(async (req, res) => {
  const productId = String(req.params.productId || '');
  if (!/^[a-f0-9]{24}$/i.test(productId)) throw new AppError(400, 'err.badFormat');
  const quantity = req.body.quantity;
  if (!Number.isInteger(quantity) || quantity < 1) throw new AppError(422, 'err.validation', ['v.order.quantity']);
  if (quantity > MAX_PER_ITEM) throw new AppError(400, 'cart.limit');
  const product = await Product.findById(productId);
  if (!product || product.status !== 'active') throw new AppError(404, 'nf.product');
  if (quantity > product.stock) throw new AppError(409, 'conflict.stock');

  const rows = await loadCartRows(req.user.id);
  const existing = rows.find((r) => r.product_id === productId);
  if (!existing && rows.length >= MAX_DISTINCT) throw new AppError(400, 'cart.limit');
  await pool.query(
    'INSERT INTO cart_items (user_id, product_id, quantity) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE quantity = VALUES(quantity)',
    [req.user.id, productId, quantity]
  );
  res.json(await buildCart(req.user.id, null));
}));

router.delete('/items/:productId', wrap(async (req, res) => {
  await pool.query('DELETE FROM cart_items WHERE user_id = ? AND product_id = ?', [req.user.id, String(req.params.productId)]);
  res.json(await buildCart(req.user.id, null));
}));

router.delete('/', wrap(async (req, res) => {
  await pool.query('DELETE FROM cart_items WHERE user_id = ?', [req.user.id]);
  res.json(await buildCart(req.user.id, null));
}));

module.exports = { router, buildCart, loadCartRows, MAX_DISTINCT, MAX_PER_ITEM };
