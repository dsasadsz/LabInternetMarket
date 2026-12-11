const router = require('express').Router();
const checkoutRouter = require('express').Router();
const { pool } = require('../db/mysql');
const { sequelize, User, Customer, Profile, Coupon } = require('../db/sequelize');
const Product = require('../models/product');
const { AppError, wrap } = require('../errors');
const { auth, adminOnly, intId } = require('../middleware');
const { buildCart, loadCartRows, MAX_DISTINCT } = require('./cart');
const { logAudit } = require('../services/audit');

// Проверка тела запроса, все ошибки возвращаются одним ответом 422
function check(b) {
  const errors = [];
  if (!/^[a-f0-9]{24}$/i.test(b.productId || '')) errors.push('v.order.product');
  if (!Number.isInteger(b.quantity) || b.quantity < 1 || b.quantity > 100) errors.push('v.order.quantity');
  if (errors.length) throw new AppError(422, 'err.validation', errors);
}

async function withItems(orders) {
  if (!orders.length) return orders;
  const ids = orders.map((o) => o.id);
  const [items] = await pool.query('SELECT * FROM order_items WHERE order_id IN (?) ORDER BY id', [ids]);
  const nameById = new Map();
  const userIds = [...new Set(orders.map((o) => o.user_id).filter(Boolean))];
  if (userIds.length) {
    const users = await User.findAll({ where: { id: userIds }, attributes: ['id', 'name'] });
    users.forEach((u) => nameById.set(u.id, u.name));
  }
  return orders.map((order) => ({
    ...order,
    customer: nameById.get(order.user_id) || null,
    items: items
      .filter((i) => i.order_id === order.id)
      .map((i) => ({
        ...i,
        title: parseTitle(i.title),
        unit_price: Number(i.unit_price)
      }))
  }));
}

function parseTitle(raw) {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch (e) {
    return raw;
  }
}

// Администратор видит все заказы, покупатель только свои; список постраничен по C1
router.get('/', wrap(async (req, res) => {
  const own = req.user.role !== 'admin';
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(48, Math.max(1, parseInt(req.query.limit, 10) || 12));
  const where = own ? 'WHERE user_id = ?' : '';
  const params = own ? [req.user.id] : [];
  const [countRows] = await pool.query(`SELECT COUNT(*) AS cnt FROM orders ${where}`, params);
  const total = Number(countRows[0].cnt);
  const [rows] = await pool.query(
    `SELECT * FROM orders ${where} ORDER BY id DESC LIMIT ? OFFSET ?`,
    [...params, limit, (page - 1) * limit]
  );
  res.json({
    items: await withItems(rows),
    total,
    page,
    limit,
    pages: Math.max(1, Math.ceil(total / limit))
  });
}));

router.get('/:id', wrap(async (req, res) => {
  const [rows] = await pool.query('SELECT * FROM orders WHERE id = ?', [intId(req.params.id)]);
  if (!rows.length || (req.user.role !== 'admin' && rows[0].user_id !== req.user.id)) throw new AppError(404, 'nf.order');
  res.json((await withItems(rows))[0]);
}));

// Оформление корзины: профиль обязателен, остаток списывается атомарно по товарам, заказ пишется одной транзакцией MySQL
checkoutRouter.post('/checkout', auth, wrap(async (req, res) => {
  const rows = await loadCartRows(req.user.id);
  if (!rows.length) throw new AppError(422, 'cart.empty');
  if (rows.length > MAX_DISTINCT) throw new AppError(400, 'cart.limit');

  const user = await User.findByPk(req.user.id);
  const customer = await Customer.findOne({ where: { userId: req.user.id }, include: Profile });
  const profile = customer?.profile;
  const missing = [];
  if (!profile?.phone) missing.push('phone');
  if (!profile?.city) missing.push('city');
  if (!profile?.address) missing.push('address');
  if (missing.length) throw new AppError(422, 'profile.incomplete', missing);

  const couponCode = req.body.couponCode ? String(req.body.couponCode).trim() : null;
  const preview = await buildCart(req.user.id, couponCode);

  const decremented = [];
  try {
    for (const row of rows) {
      const updated = await Product.findOneAndUpdate(
        { _id: row.product_id, stock: { $gte: row.quantity }, status: 'active' },
        { $inc: { stock: -row.quantity } },
        { new: true }
      );
      if (!updated) throw new AppError(409, 'conflict.stock');
      decremented.push({ productId: row.product_id, quantity: row.quantity, product: updated });
    }
  } catch (e) {
    for (const item of decremented) {
      await Product.updateOne({ _id: item.productId }, { $inc: { stock: item.quantity } });
    }
    throw e instanceof AppError ? e : new AppError(409, 'conflict.stock');
  }

  const shipAddress = `${profile.city}, ${profile.address}`;
  let orderId;
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [r] = await conn.query(
      'INSERT INTO orders (user_id, status, subtotal, discount, total, coupon_code, ship_phone, ship_address) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [req.user.id, 'new', preview.subtotal, preview.discount, preview.total, couponCode, profile.phone, shipAddress]
    );
    orderId = r.insertId;
    for (const item of decremented) {
      await conn.query(
        'INSERT INTO order_items (order_id, product_id, seller_id, title, unit_price, quantity) VALUES (?, ?, ?, ?, ?, ?)',
        [orderId, item.productId, item.product.sellerId ?? null, JSON.stringify(item.product.name), item.product.price, item.quantity]
      );
    }
    await conn.query('DELETE FROM cart_items WHERE user_id = ?', [req.user.id]);
    await conn.commit();
  } catch (e) {
    await conn.rollback().catch(() => {});
    for (const item of decremented) {
      await Product.updateOne({ _id: item.productId }, { $inc: { stock: item.quantity } });
    }
    throw e;
  } finally {
    conn.release();
  }

  if (couponCode) {
    try {
      const coupon = await Coupon.findOne({ where: { code: couponCode } });
      if (coupon && customer) {
        await sequelize.query('DELETE FROM customerCoupons WHERE customerId = ? AND couponId = ?', { replacements: [customer.id, coupon.id] });
      }
    } catch (e) {
      console.error('Coupon consume:', e.message);
    }
  }

  res.status(201).json({
    id: orderId,
    user_id: req.user.id,
    customer: user?.name || null,
    status: 'new',
    subtotal: preview.subtotal,
    discount: preview.discount,
    total: preview.total,
    coupon_code: couponCode,
    ship_phone: profile.phone,
    ship_address: shipAddress,
    items: decremented.map((item) => ({
      product_id: item.productId,
      seller_id: item.product.sellerId ?? null,
      title: item.product.name,
      unit_price: item.product.price,
      quantity: item.quantity
    }))
  });
}));

// Создание заказа: товар берется из MongoDB, остаток уменьшается сразу, позиция заказа пишется в order_items.
// Покупатель определяется по токену, а не по телу запроса. Полноценный checkout с корзиной появится в Task 9.
router.post('/', wrap(async (req, res) => {
  check(req.body);
  const { productId, quantity } = req.body;
  const product = await Product.findOneAndUpdate(
    { _id: productId, stock: { $gte: quantity }, status: 'active' },
    { $inc: { stock: -quantity } },
    { new: true }
  );
  if (!product) {
    if (!(await Product.exists({ _id: productId }))) throw new AppError(404, 'nf.product');
    throw new AppError(409, 'conflict.stock');
  }
  let orderId;
  try {
    const total = product.price * quantity;
    const [r] = await pool.query(
      'INSERT INTO orders (user_id, status, subtotal, discount, total, coupon_code, ship_phone, ship_address) VALUES (?, ?, ?, ?, ?, NULL, NULL, NULL)',
      [req.user.id, 'new', total, 0, total]
    );
    orderId = r.insertId;
    await pool.query(
      'INSERT INTO order_items (order_id, product_id, seller_id, title, unit_price, quantity) VALUES (?, ?, ?, ?, ?, ?)',
      [orderId, String(product._id), product.sellerId ?? null, JSON.stringify(product.name), product.price, quantity]
    );
    res.status(201).json({
      id: orderId,
      user_id: req.user.id,
      status: 'new',
      subtotal: total,
      discount: 0,
      total,
      items: [{
        product_id: String(product._id),
        seller_id: product.sellerId ?? null,
        title: product.name,
        unit_price: product.price,
        quantity
      }]
    });
  } catch (e) {
    // Возвращает остаток на склад, если заказ не удалось сохранить, и чистит полусозданный заказ
    await Product.updateOne({ _id: productId }, { $inc: { stock: quantity } });
    if (orderId) await pool.query('DELETE FROM orders WHERE id = ?', [orderId]).catch(() => {});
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
  const id = intId(req.params.id);
  const [r] = await pool.query('DELETE FROM orders WHERE id = ?', [id]);
  if (!r.affectedRows) throw new AppError(404, 'nf.order');
  await logAudit(req.user.id, 'order.delete', id);
  res.status(204).end();
}));

module.exports = router;
module.exports.withItems = withItems;
module.exports.checkoutRouter = checkoutRouter;
