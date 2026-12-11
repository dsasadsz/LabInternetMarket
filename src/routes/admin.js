const router = require('express').Router();
const { Op } = require('sequelize');
const { User, Customer, Profile, Review, SupportMessage } = require('../db/sequelize');
const { pool } = require('../db/mysql');
const Product = require('../models/product');
const { AppError, wrap } = require('../errors');
const { auth, authorize, clearUserCache, intId } = require('../middleware');
const { sellerRating } = require('../services/ratings');
const { withItems } = require('./orders');
const { enrich } = require('./products');
const { logAudit } = require('../services/audit');
const { STATUSES } = require('../services/orderStatus');

const adminOnly = [auth, authorize('admin')];
const ROLES = ['admin', 'customer', 'seller'];

function parsePage(query) {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(48, Math.max(1, parseInt(query.limit, 10) || 12));
  return { page, limit };
}

function pageResponse(items, total, page, limit) {
  return { items, total, page, limit, pages: Math.max(1, Math.ceil(total / limit)) };
}

router.use(adminOnly);

router.get('/users', wrap(async (req, res) => {
  const { page, limit } = parsePage(req.query);
  const where = {};
  if (ROLES.includes(req.query.role)) where.role = req.query.role;
  if (req.query.q) {
    const like = { [Op.like]: `%${String(req.query.q).trim()}%` };
    where[Op.or] = [{ name: like }, { email: like }, { phone: like }];
  }
  const { count, rows } = await User.findAndCountAll({
    where,
    attributes: ['id', 'name', 'email', 'phone', 'role', 'provider', 'avatarUrl', 'isBlocked', 'sellerVerified', 'failedLoginCount', 'lockedUntil', 'createdAt', 'lastSeenAt'],
    order: [['id', 'DESC']],
    limit,
    offset: (page - 1) * limit
  });
  res.json(pageResponse(rows.map((u) => u.toJSON()), count, page, limit));
}));

router.get('/users/:id', wrap(async (req, res) => {
  const user = await User.findByPk(intId(req.params.id));
  if (!user) throw new AppError(404, 'auth.userNotFound');
  const plainUser = user.toJSON();
  delete plainUser.password;

  const customer = await Customer.findOne({ where: { userId: user.id }, include: Profile });
  const profile = customer?.profile ? {
    phone: customer.profile.phone,
    city: customer.profile.city,
    address: customer.profile.address
  } : null;

  const [orderRows] = await pool.query('SELECT * FROM orders WHERE user_id = ? ORDER BY id DESC LIMIT 50', [user.id]);
  const orders = await withItems(orderRows);

  let reviews = [];
  if (customer) {
    const rows = await Review.findAll({ where: { customerId: customer.id }, order: [['id', 'DESC']], limit: 50 });
    const productIds = [...new Set(rows.map((r) => r.productId))];
    const products = productIds.length ? await Product.find({ _id: { $in: productIds } }).select('name') : [];
    const titleById = new Map(products.map((p) => [String(p._id), p.name]));
    reviews = rows.map((r) => ({
      id: r.id, rating: r.rating, text: r.text, createdAt: r.createdAt,
      productId: r.productId, sellerId: r.sellerId, productTitle: titleById.get(String(r.productId)) || null
    }));
  }

  const messages = await SupportMessage.findAll({ where: { userId: user.id }, order: [['id', 'DESC']], limit: 1 });
  const unreadCount = await SupportMessage.count({ where: { userId: user.id, senderRole: 'user', readAt: null } });
  const support = {
    lastMessage: messages[0] ? messages[0].toJSON() : null,
    unreadCount,
    messageCount: await SupportMessage.count({ where: { userId: user.id } })
  };

  const body = { user: plainUser, profile, orders, reviews, support };
  if (user.role === 'seller') {
    const [ratings] = [...(await sellerRating([user.id])).values()];
    const sellerProducts = await Product.find({ sellerId: user.id }).sort({ createdAt: -1 }).limit(50);
    body.seller = {
      ratingAvg: ratings?.ratingAvg ?? null,
      ratingCount: ratings?.ratingCount || 0,
      products: sellerProducts.map((p) => p.toJSON())
    };
  }
  res.json(body);
}));

router.patch('/users/:id', wrap(async (req, res) => {
  const user = await User.findByPk(intId(req.params.id));
  if (!user) throw new AppError(404, 'auth.userNotFound');
  const updates = {};

  if (req.body.isBlocked !== undefined) {
    if (typeof req.body.isBlocked !== 'boolean') throw new AppError(422, 'err.validation', ['v.type']);
    updates.isBlocked = req.body.isBlocked;
  }
  if (req.body.role !== undefined) {
    if (!['customer', 'seller'].includes(req.body.role)) throw new AppError(403, 'auth.forbidden');
    if (!['customer', 'seller'].includes(user.role)) throw new AppError(403, 'auth.forbidden');
    updates.role = req.body.role;
  }
  if (req.body.unlock !== undefined) {
    if (req.body.unlock !== true) throw new AppError(422, 'err.validation', ['v.type']);
    updates.failedLoginCount = 0;
    updates.lockedUntil = null;
  }
  if (!Object.keys(updates).length) throw new AppError(422, 'err.validation', ['v.type']);

  await user.update(updates);
  clearUserCache(user.id);
  if (req.body.unlock) await logAudit(req.user.id, 'user.unlock', user.id);
  if (updates.isBlocked !== undefined) await logAudit(req.user.id, updates.isBlocked ? 'user.block' : 'user.unblock', user.id);
  if (updates.role !== undefined) await logAudit(req.user.id, 'user.role', `${user.id}:${updates.role}`);
  const plainUser = user.toJSON();
  delete plainUser.password;
  res.json(plainUser);
}));

router.get('/orders', wrap(async (req, res) => {
  const { page, limit } = parsePage(req.query);
  const clauses = [];
  const params = [];
  if (STATUSES.includes(req.query.status)) {
    clauses.push('status = ?');
    params.push(req.query.status);
  }
  if (req.query.q) {
    const q = String(req.query.q).trim();
    if (/^\d+$/.test(q)) {
      clauses.push('id = ?');
      params.push(Number(q));
    } else {
      const buyers = await User.findAll({ where: { name: { [Op.like]: `%${q}%` } }, attributes: ['id'] });
      const ids = buyers.map((u) => u.id);
      if (!ids.length) return res.json(pageResponse([], 0, page, limit));
      clauses.push(`user_id IN (${ids.map(() => '?').join(',')})`);
      params.push(...ids);
    }
  }
  const where = clauses.length ? 'WHERE ' + clauses.join(' AND ') : '';
  const [countRows] = await pool.query(`SELECT COUNT(*) AS cnt FROM orders ${where}`, params);
  const total = Number(countRows[0].cnt);
  const [rows] = await pool.query(
    `SELECT * FROM orders ${where} ORDER BY id DESC LIMIT ? OFFSET ?`,
    [...params, limit, (page - 1) * limit]
  );
  res.json(pageResponse(await withItems(rows), total, page, limit));
}));

router.get('/products', wrap(async (req, res) => {
  const { page, limit } = parsePage(req.query);
  const filter = {};
  if (req.query.status === 'active' || req.query.status === 'hidden') filter.status = req.query.status;
  if (req.query.sellerId !== undefined && Number.isInteger(Number(req.query.sellerId))) filter.sellerId = Number(req.query.sellerId);
  if (req.query.q) {
    const escape = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(escape(req.query.q), 'i');
    filter.$or = [{ 'name.kk': re }, { 'name.ru': re }, { 'name.en': re }];
  }
  const total = await Product.countDocuments(filter);
  const docs = await Product.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit);
  res.json(pageResponse(await enrich(docs), total, page, limit));
}));

router.get('/stats', wrap(async (req, res) => {
  const [users, sellers, products, ordersCount] = await Promise.all([
    User.count(),
    User.count({ where: { role: 'seller' } }),
    Product.countDocuments({}),
    pool.query('SELECT COUNT(*) AS cnt FROM orders').then(([rows]) => Number(rows[0].cnt))
  ]);
  const [revenueRows] = await pool.query(
    "SELECT COALESCE(SUM(total), 0) AS revenue FROM orders WHERE status IN ('paid', 'shipped', 'delivered') AND created_at >= DATE_FORMAT(CURDATE(), '%Y-%m-01')"
  );
  const revenueRow = revenueRows[0];
  const [daily] = await pool.query(
    `SELECT DATE(created_at) AS day, COUNT(*) AS orders, COALESCE(SUM(total), 0) AS revenue
     FROM orders WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL 13 DAY)
     GROUP BY DATE(created_at) ORDER BY day`
  );
  const [[trendRow]] = await pool.query(
    `SELECT
       COALESCE(SUM(CASE WHEN created_at >= DATE_SUB(CURDATE(), INTERVAL 6 DAY) AND status <> 'cancelled' THEN total ELSE 0 END), 0) AS revenueCurrent,
       COALESCE(SUM(CASE WHEN created_at >= DATE_SUB(CURDATE(), INTERVAL 13 DAY) AND created_at < DATE_SUB(CURDATE(), INTERVAL 6 DAY) AND status <> 'cancelled' THEN total ELSE 0 END), 0) AS revenuePrevious,
       COUNT(CASE WHEN created_at >= DATE_SUB(CURDATE(), INTERVAL 6 DAY) THEN 1 END) AS ordersCurrent,
       COUNT(CASE WHEN created_at >= DATE_SUB(CURDATE(), INTERVAL 13 DAY) AND created_at < DATE_SUB(CURDATE(), INTERVAL 6 DAY) THEN 1 END) AS ordersPrevious
     FROM orders WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL 13 DAY)`
  );
  const pctChange = (current, previous) => {
    const prev = Number(previous) || 0;
    if (!prev) return null;
    return Math.round(((Number(current) - prev) / prev) * 1000) / 10;
  };
  res.json({
    counts: { users, sellers, products, orders: ordersCount, revenueMonth: Number(revenueRow.revenue) },
    trend: {
      revenuePct: pctChange(trendRow?.revenueCurrent, trendRow?.revenuePrevious),
      ordersPct: pctChange(trendRow?.ordersCurrent, trendRow?.ordersPrevious)
    },
    daily: daily.map((d) => ({
      date: typeof d.day === 'string' ? d.day : d.day.toISOString().slice(0, 10),
      orders: Number(d.orders),
      revenue: Number(d.revenue)
    }))
  });
}));

router.get('/audit', wrap(async (req, res) => {
  const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 50));
  const [rows] = await pool.query('SELECT * FROM audit_log ORDER BY id DESC LIMIT ?', [limit]);
  const adminIds = [...new Set(rows.map((r) => r.admin_id))];
  const admins = adminIds.length ? await User.findAll({ where: { id: adminIds }, attributes: ['id', 'name'] }) : [];
  const nameById = new Map(admins.map((u) => [u.id, u.name]));
  res.json(rows.map((r) => ({ ...r, adminName: nameById.get(r.admin_id) || null })));
}));

module.exports = router;
