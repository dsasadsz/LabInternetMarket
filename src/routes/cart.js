const router = require('express').Router();
const { pool } = require('../db/mysql');
const Product = require('../models/product');
const { AppError, wrap } = require('../errors');
const { auth } = require('../middleware');
const { evaluateCoupon } = require('../services/coupon');

const MAX_DISTINCT = 20;
const MAX_PER_ITEM = 100;
const parsedTtl = parseInt(process.env.CART_RESERVATION_TTL_MINUTES, 10);
const RESERVATION_TTL_MINUTES = Number.isFinite(parsedTtl) && parsedTtl >= 1 && parsedTtl <= 24 * 60 ? parsedTtl : 15;

router.use(auth);

async function loadCartRows(userId) {
  // reserved_until отдается строкой ISO в UTC и флагом активности из SQL: так обратный отсчет не зависит от часового пояса хоста приложения
  const [rows] = await pool.query(
    `SELECT user_id, product_id, quantity, reserved_until,
      DATE_FORMAT(reserved_until, '%Y-%m-%dT%H:%i:%s.000Z') AS reserved_until_iso,
      CASE WHEN reserved_until > NOW() THEN 1 ELSE 0 END AS reservation_active
     FROM cart_items WHERE user_id = ? ORDER BY product_id`,
    [userId]
  );
  return rows;
}

// Суммы чужих активных резервов по товарам; истекшие резервы не учитываются прямо в запросе
async function reservedByOthers(productIds, userId) {
  const out = new Map();
  const clean = [...new Set((productIds || []).filter(Boolean))];
  if (!clean.length) return out;
  const [rows] = await pool.query(
    `SELECT product_id, COALESCE(SUM(quantity), 0) AS reserved
     FROM cart_items WHERE product_id IN (?) AND user_id <> ? AND reserved_until > NOW()
     GROUP BY product_id`,
    [clean, userId]
  );
  for (const row of rows) out.set(row.product_id, Number(row.reserved) || 0);
  return out;
}

async function buildCart(userId, couponCode) {
  const rows = await loadCartRows(userId);
  const ids = rows.map((r) => r.product_id);
  const products = ids.length ? await Product.find({ _id: { $in: ids } }) : [];
  const byId = new Map(products.map((p) => [String(p._id), p]));
  const othersReserved = await reservedByOthers(ids, userId);
  let subtotal = 0;
  let count = 0;
  const items = rows.map((row) => {
    const product = byId.get(row.product_id);
    const reservedByOther = othersReserved.get(row.product_id) || 0;
    const stock = product ? product.stock : 0;
    const availableStock = Math.max(0, stock - reservedByOther);
    const reservedUntil = row.reserved_until_iso || (row.reserved_until ? new Date(row.reserved_until).toISOString() : null);
    const reservationActive = Number(row.reservation_active) === 1;
    const available = Boolean(product && product.status === 'active' && stock > 0 && row.quantity <= availableStock);
    const price = product ? Number(product.price) : 0;
    const line = price * row.quantity;
    if (available) subtotal += line;
    count += row.quantity;
    return {
      productId: row.product_id,
      title: product ? product.name : null,
      price,
      image: product?.images?.[0] || null,
      category: product?.category || null,
      stock,
      availableStock,
      quantity: row.quantity,
      available,
      reservedUntil,
      reservationActive,
      subtotal: line
    };
  });

  let discount = 0;
  let coupon = null;
  if (couponCode) {
    const evaluated = await evaluateCoupon({ code: couponCode, userId, items });
    coupon = evaluated.coupon;
    discount = evaluated.discount;
  }
  return {
    items,
    subtotal,
    discount,
    total: subtotal - discount,
    count,
    couponCode: couponCode || null,
    couponDiscount: coupon?.discount || 0,
    couponType: coupon?.type || null,
    reservationTtlMinutes: RESERVATION_TTL_MINUTES
  };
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

  const others = await reservedByOthers([productId], req.user.id);
  const availableForUser = product.stock - (others.get(productId) || 0);
  if (quantity > availableForUser) throw new AppError(409, 'cart.reserved');

  const rows = await loadCartRows(req.user.id);
  const existing = rows.find((r) => r.product_id === productId);
  if (!existing && rows.length >= MAX_DISTINCT) throw new AppError(400, 'cart.limit');
  // Резерв на CART_RESERVATION_TTL_MINUTES обновляется при каждом изменении позиции корзины
  await pool.query(
    `INSERT INTO cart_items (user_id, product_id, quantity, reserved_until)
     VALUES (?, ?, ?, DATE_ADD(NOW(), INTERVAL ${RESERVATION_TTL_MINUTES} MINUTE))
     ON DUPLICATE KEY UPDATE quantity = VALUES(quantity), reserved_until = VALUES(reserved_until)`,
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

// Периодическая чистка истекших резервов; запросы доступности и так игнорируют истекшие записи
async function cleanupExpiredReservations() {
  await pool.query('UPDATE cart_items SET reserved_until = NULL WHERE reserved_until IS NOT NULL AND reserved_until <= NOW()');
}

module.exports = { router, buildCart, loadCartRows, reservedByOthers, cleanupExpiredReservations, MAX_DISTINCT, MAX_PER_ITEM, RESERVATION_TTL_MINUTES };
