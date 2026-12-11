const router = require('express').Router();
const myRouter = require('express').Router();
const jwt = require('jsonwebtoken');
const Product = require('../models/product');
const { sequelize, User, Customer, Review } = require('../db/sequelize');
const { pool } = require('../db/mysql');
const { AppError, wrap } = require('../errors');
const { auth, authorize, SECRET } = require('../middleware');
const { recomputeProductRating } = require('../services/ratings');
const { ensureCustomer } = require('../services/accounts');
const { productUpload, saveProductImages, deleteUpload } = require('../upload');
const { logAudit } = require('../services/audit');

// ЛР 7, темы 6.9-6.10 (CRUD в Mongoose, Express и Mongoose) и ЛР 9 (авторизация).
// Суть: маршруты этого файла используют модель Product из src/models/product.js:
//   Create  Product.create / new Product().validate()    POST /api/products
//   Read    Product.find / findById (+ пагинация, поиск)  GET /api/products, GET /api/products/:id
//   Update  Product.findByIdAndUpdate (runValidators)    PUT /api/products/:id
//   Delete  Product.findByIdAndDelete                    DELETE /api/products/:id
// Чтение открыто всем, а запись закрыта цепочкой canWrite = auth + authorize('admin', 'seller'):
// customer получает 403, а продавец меняет только свои товары (loadOwnProduct).
const categories = ['phones', 'laptops', 'accessories'];
const canWrite = [auth, authorize('admin', 'seller')];
const sorts = ['new', 'price_asc', 'price_desc', 'rating'];

function parsePage(query) {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(48, Math.max(1, parseInt(query.limit, 10) || 12));
  return { page, limit };
}

function escapeRegExp(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function pageResponse(items, total, page, limit) {
  return { items, total, page, limit, pages: Math.max(1, Math.ceil(total / limit)) };
}

// Старые JSON-запросы со строковым name принимаем для совместимости; multipart требует объекты на трех языках как есть
function expandLocalized(value) {
  if (typeof value === 'string') return { kk: value, ru: value, en: value };
  if (value && typeof value === 'object') return { kk: value.kk, ru: value.ru, en: value.en };
  return undefined;
}

function fallbackDescription(name) {
  const suffix = { kk: ' — тауар сипаттамасы', ru: ' — описание товара', en: ' — product description' };
  const out = {};
  for (const code of ['kk', 'ru', 'en']) {
    const base = name?.[code] || '';
    out[code] = base.length >= 10 ? base : base + suffix[code];
  }
  return out;
}

function cleanSpecs(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const out = {};
  for (const [key, val] of Object.entries(value)) {
    const cleanKey = String(key).trim().slice(0, 40);
    const cleanVal = String(val ?? '').trim().slice(0, 200);
    if (cleanKey && cleanVal) out[cleanKey] = cleanVal;
    if (Object.keys(out).length >= 30) break;
  }
  return out;
}

function normalizeBody(body, user, { multipart = false, fallbackSellerId } = {}) {
  const name = multipart ? body.name : expandLocalized(body.name);
  const description = multipart ? body.description : (expandLocalized(body.description) || fallbackDescription(name));
  let sellerId = fallbackSellerId !== undefined ? fallbackSellerId : user.id;
  if (user.role === 'admin' && Number.isInteger(body.sellerId)) sellerId = body.sellerId;
  return {
    name,
    description,
    price: body.price,
    stock: body.stock === undefined ? 0 : body.stock,
    category: body.category,
    brand: typeof body.brand === 'string' ? body.brand.trim().slice(0, 60) : '',
    oldPrice: body.oldPrice === undefined || body.oldPrice === null || body.oldPrice === '' ? null : Number(body.oldPrice),
    specs: cleanSpecs(body.specs),
    images: Array.isArray(body.images) ? body.images.slice(0, 5) : [],
    status: body.status === 'hidden' ? 'hidden' : 'active',
    sellerId
  };
}

function parseProductData(req) {
  const multipart = Boolean(req.files) || (typeof req.is === 'function' && req.is('multipart/form-data'));
  if (!multipart) return { data: req.body, multipart: false };
  if (!req.body || req.body.data === undefined) throw new AppError(400, 'err.badFormat');
  try {
    return { data: JSON.parse(req.body.data), multipart: true };
  } catch (e) {
    throw new AppError(400, 'err.badFormat');
  }
}

// Пользователь из необязательного токена: нужен только для расчета доступного остатка без собственных резервов
function optionalUserId(req) {
  const [type, token] = (req.get('Authorization') || '').split(' ');
  if (type !== 'Bearer' || !token) return null;
  try {
    return jwt.verify(token, SECRET).id || null;
  } catch (e) {
    return null;
  }
}

async function enrich(products, currentUserId = null) {
  const list = products.map((p) => (typeof p.toObject === 'function' ? p.toObject() : p));
  const sellerIds = [...new Set(list.map((p) => p.sellerId).filter((n) => Number.isInteger(n)))];
  const sellers = sellerIds.length
    ? await User.findAll({ where: { id: sellerIds }, attributes: ['id', 'name', 'avatarUrl', 'sellerVerified'] })
    : [];
  const sellerById = new Map(sellers.map((s) => [s.id, { id: s.id, name: s.name, avatarUrl: s.avatarUrl || null, verified: Boolean(s.sellerVerified) }]));

  // Доступный остаток: физический остаток минус активные резервы чужих корзин
  const reservedByProduct = new Map();
  const productIds = list.map((p) => String(p._id)).filter(Boolean);
  if (productIds.length) {
    try {
      const params = currentUserId ? [productIds, currentUserId] : [productIds];
      const userClause = currentUserId ? 'AND user_id <> ?' : '';
      const [rows] = await pool.query(
        `SELECT product_id, COALESCE(SUM(quantity), 0) AS reserved FROM cart_items
         WHERE product_id IN (?) AND reserved_until > NOW() ${userClause} GROUP BY product_id`,
        params
      );
      for (const row of rows) reservedByProduct.set(row.product_id, Number(row.reserved) || 0);
    } catch (e) { /* на базах без таблицы корзины доступный остаток равен физическому */ }
  }

  return list.map((p) => {
    const reservedStock = reservedByProduct.get(String(p._id)) || 0;
    const stock = Number(p.stock) || 0;
    return {
      ...p,
      // Карта характеристик не сериализуется в JSON сама, превращаем ее в обычный объект
      specs: p.specs instanceof Map ? Object.fromEntries(p.specs) : (p.specs || {}),
      // Рейтинг денормализован в документе товара и пересчитывается при записи и удалении отзывов
      ratingAvg: p.ratingAvg ?? null,
      ratingCount: p.ratingCount || 0,
      availableStock: Math.max(0, stock - reservedStock),
      reservedStock,
      seller: sellerById.get(p.sellerId) || null
    };
  });
}

async function loadOwnProduct(req) {
  const item = await Product.findById(req.params.id);
  if (!item) throw new AppError(404, 'nf.product');
  if (req.user.role !== 'admin' && item.sellerId !== req.user.id) throw new AppError(403, 'product.owner');
  return item;
}

async function paginateProducts(filter, req) {
  const { page, limit } = parsePage(req.query);
  const sort = sorts.includes(req.query.sort) ? req.query.sort : 'new';
  if (sort === 'rating') {
    const enriched = await enrich(await Product.find(filter), optionalUserId(req));
    enriched.sort((a, b) => ((b.ratingAvg ?? -1) - (a.ratingAvg ?? -1)) || (b.ratingCount - a.ratingCount));
    return pageResponse(enriched.slice((page - 1) * limit, page * limit), enriched.length, page, limit);
  }
  const sortMap = {
    new: { createdAt: -1, _id: -1 },
    price_asc: { price: 1, createdAt: -1 },
    price_desc: { price: -1, createdAt: -1 }
  };
  const total = await Product.countDocuments(filter);
  const docs = await Product.find(filter).sort(sortMap[sort]).skip((page - 1) * limit).limit(limit);
  return pageResponse(await enrich(docs, optionalUserId(req)), total, page, limit);
}

// Список активных товаров постранично, доступен всем; поиск по трем названиям и фильтры каталога
router.get('/', wrap(async (req, res) => {
  const filter = { status: 'active' };
  if (categories.includes(req.query.category)) filter.category = req.query.category;
  if (req.query.sellerId !== undefined && Number.isInteger(Number(req.query.sellerId))) filter.sellerId = Number(req.query.sellerId);
  const priceMin = Number(req.query.priceMin);
  const priceMax = Number(req.query.priceMax);
  if (Number.isFinite(priceMin) && req.query.priceMin !== undefined && priceMin >= 0) filter.price = { ...(filter.price || {}), $gte: priceMin };
  if (Number.isFinite(priceMax) && req.query.priceMax !== undefined && priceMax >= 0) filter.price = { ...(filter.price || {}), $lte: priceMax };
  if (req.query.inStock === '1' || req.query.inStock === 'true') filter.stock = { $gt: 0 };
  if (req.query.brand) filter.brand = new RegExp('^' + escapeRegExp(req.query.brand) + '$', 'i');
  const ratingMin = Number(req.query.ratingMin);
  if (Number.isFinite(ratingMin) && req.query.ratingMin !== undefined && ratingMin > 0 && ratingMin <= 5) filter.ratingAvg = { $gte: ratingMin };
  if (req.query.ids !== undefined) {
    const ids = String(req.query.ids).split(',').map((s) => s.trim()).filter((s) => /^[a-f0-9]{24}$/i.test(s));
    filter._id = { $in: ids };
  }
  for (const [key, value] of Object.entries(req.query)) {
    if (key.startsWith('spec.') && value) filter['specs.' + key.slice(5)] = String(value);
  }
  if (req.query.q) {
    const re = new RegExp(escapeRegExp(req.query.q), 'i');
    filter.$or = [{ 'name.kk': re }, { 'name.ru': re }, { 'name.en': re }];
  }
  res.json(await paginateProducts(filter, req));
}));

// Гранти для фильтров каталога: бренды, диапазон цен, значения характеристик и счетчики категорий
router.get('/facets', wrap(async (req, res) => {
  const categoryFilter = categories.includes(req.query.category) ? { status: 'active', category: req.query.category } : { status: 'active' };
  const [categoryCounts, docs] = await Promise.all([
    Product.aggregate([
      { $match: { status: 'active' } },
      { $group: { _id: '$category', count: { $sum: 1 } } }
    ]),
    Product.find(categoryFilter).select('brand price specs sellerId').lean()
  ]);
  const brandCounts = new Map();
  const specCounts = {};
  const sellerCounts = new Map();
  let priceMin = null;
  let priceMax = null;
  for (const doc of docs) {
    if (doc.brand) brandCounts.set(doc.brand, (brandCounts.get(doc.brand) || 0) + 1);
    if (typeof doc.price === 'number') {
      priceMin = priceMin === null ? doc.price : Math.min(priceMin, doc.price);
      priceMax = priceMax === null ? doc.price : Math.max(priceMax, doc.price);
    }
    const specs = doc.specs instanceof Map ? Object.fromEntries(doc.specs) : (doc.specs || {});
    for (const [key, value] of Object.entries(specs)) {
      if (!specCounts[key]) specCounts[key] = new Map();
      specCounts[key].set(String(value), (specCounts[key].get(String(value)) || 0) + 1);
    }
    if (Number.isInteger(doc.sellerId)) sellerCounts.set(doc.sellerId, (sellerCounts.get(doc.sellerId) || 0) + 1);
  }
  const sellerIds = [...sellerCounts.keys()];
  const sellers = sellerIds.length ? await User.findAll({ where: { id: sellerIds }, attributes: ['id', 'name'] }) : [];
  const sellerName = new Map(sellers.map((s) => [s.id, s.name]));
  res.json({
    categories: categories
      .map((category) => ({ category, count: categoryCounts.find((c) => c._id === category)?.count || 0 }))
      .filter((c) => c.count > 0),
    brands: [...brandCounts.entries()].map(([brand, count]) => ({ brand, count })).sort((a, b) => b.count - a.count || a.brand.localeCompare(b.brand)),
    price: { min: priceMin, max: priceMax },
    specs: Object.fromEntries(Object.entries(specCounts).map(([key, map]) => [
      key,
      [...map.entries()].map(([value, count]) => ({ value, count })).sort((a, b) => b.count - a.count || a.value.localeCompare(b.value))
    ])),
    sellers: [...sellerCounts.entries()].map(([id, count]) => ({ id, name: sellerName.get(id) || null, count })).sort((a, b) => b.count - a.count)
  });
}));

// Легкие подсказки для глобального поиска в шапке
router.get('/suggest', wrap(async (req, res) => {
  const q = String(req.query.q || '').trim();
  if (!q) return res.json([]);
  const re = new RegExp(escapeRegExp(q), 'i');
  const docs = await Product.find({ status: 'active', $or: [{ 'name.kk': re }, { 'name.ru': re }, { 'name.en': re }] })
    .sort({ createdAt: -1 })
    .limit(6)
    .select('name price images');
  return res.json(docs.map((p) => ({ id: p._id, name: p.name, price: p.price, image: p.images?.[0] || null })));
}));

// Свои товары продавца, включая скрытые; монтируется в server.js на /api/my
myRouter.get('/products', canWrite, wrap(async (req, res) => {
  const filter = { sellerId: req.user.id };
  if (req.query.status === 'active' || req.query.status === 'hidden') filter.status = req.query.status;
  const { page, limit } = parsePage(req.query);
  const total = await Product.countDocuments(filter);
  const docs = await Product.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit);
  res.json(pageResponse(await enrich(docs, req.user.id), total, page, limit));
}));

// Продажи продавца: позиции заказов его товаров постранично
myRouter.get('/sales', canWrite, wrap(async (req, res) => {
  const { page, limit } = parsePage(req.query);
  const [countRows] = await pool.query('SELECT COUNT(*) AS cnt FROM order_items WHERE seller_id = ?', [req.user.id]);
  const total = Number(countRows[0].cnt);
  const [rows] = await pool.query(
    `SELECT oi.id, oi.order_id, o.created_at, oi.product_id, oi.title, oi.unit_price, oi.quantity, o.status, o.user_id AS buyer_id
     FROM order_items oi JOIN orders o ON o.id = oi.order_id
     WHERE oi.seller_id = ? ORDER BY o.created_at DESC, oi.id DESC LIMIT ? OFFSET ?`,
    [req.user.id, limit, (page - 1) * limit]
  );
  const buyerIds = [...new Set(rows.map((r) => r.buyer_id).filter(Boolean))];
  const buyers = buyerIds.length ? await User.findAll({ where: { id: buyerIds }, attributes: ['id', 'name', 'avatarUrl'] }) : [];
  const buyerById = new Map(buyers.map((u) => [u.id, { id: u.id, name: u.name, avatarUrl: u.avatarUrl || null }]));
  const items = rows.map((row) => {
    let title = row.title;
    try { title = JSON.parse(row.title); } catch (e) { /* заголовок уже строка */ }
    return {
      id: row.id,
      orderId: row.order_id,
      date: row.created_at,
      productId: row.product_id,
      title,
      unit_price: Number(row.unit_price),
      quantity: row.quantity,
      status: row.status,
      buyer: buyerById.get(row.buyer_id) || { id: row.buyer_id, name: null, avatarUrl: null }
    };
  });
  res.json(pageResponse(items, total, page, limit));
}));

// Аналитика продавца: продажи по дням за 14 дней, тренд недели к предыдущей, конверсия просмотры в заказы и топ товаров
myRouter.get('/stats', canWrite, wrap(async (req, res) => {
  const sellerId = req.user.id;
  const [[dailyRows], [trendRows], [totalsRow], [viewsRow], [topRows]] = await Promise.all([
    pool.query(
      `SELECT DATE(o.created_at) AS day, COUNT(DISTINCT o.id) AS orders, COALESCE(SUM(oi.unit_price * oi.quantity), 0) AS revenue, COALESCE(SUM(oi.quantity), 0) AS items
       FROM order_items oi JOIN orders o ON o.id = oi.order_id
       WHERE oi.seller_id = ? AND o.status <> 'cancelled' AND o.created_at >= DATE_SUB(CURDATE(), INTERVAL 13 DAY)
       GROUP BY DATE(o.created_at) ORDER BY day`,
      [sellerId]
    ),
    pool.query(
      `SELECT
         COALESCE(SUM(CASE WHEN o.created_at >= DATE_SUB(CURDATE(), INTERVAL 6 DAY) THEN oi.unit_price * oi.quantity ELSE 0 END), 0) AS revenueCurrent,
         COALESCE(SUM(CASE WHEN o.created_at >= DATE_SUB(CURDATE(), INTERVAL 13 DAY) AND o.created_at < DATE_SUB(CURDATE(), INTERVAL 6 DAY) THEN oi.unit_price * oi.quantity ELSE 0 END), 0) AS revenuePrevious,
         COUNT(DISTINCT CASE WHEN o.created_at >= DATE_SUB(CURDATE(), INTERVAL 6 DAY) THEN o.id END) AS ordersCurrent,
         COUNT(DISTINCT CASE WHEN o.created_at >= DATE_SUB(CURDATE(), INTERVAL 13 DAY) AND o.created_at < DATE_SUB(CURDATE(), INTERVAL 6 DAY) THEN o.id END) AS ordersPrevious
       FROM order_items oi JOIN orders o ON o.id = oi.order_id
       WHERE oi.seller_id = ? AND o.status <> 'cancelled' AND o.created_at >= DATE_SUB(CURDATE(), INTERVAL 13 DAY)`,
      [sellerId]
    ),
    pool.query(
      `SELECT COUNT(DISTINCT o.id) AS orders, COALESCE(SUM(oi.quantity), 0) AS units, COALESCE(SUM(oi.unit_price * oi.quantity), 0) AS revenue
       FROM order_items oi JOIN orders o ON o.id = oi.order_id
       WHERE oi.seller_id = ? AND o.status <> 'cancelled'`,
      [sellerId]
    ),
    pool.query(
      `SELECT COALESCE(SUM(pv.views), 0) AS views FROM product_views pv
       JOIN (SELECT DISTINCT product_id FROM order_items WHERE seller_id = ?) mine ON mine.product_id = pv.product_id`,
      [sellerId]
    ).catch(() => [[{ views: 0 }]]),
    pool.query(
      `SELECT oi.product_id, oi.title, SUM(oi.quantity) AS units, COALESCE(SUM(oi.unit_price * oi.quantity), 0) AS revenue
       FROM order_items oi JOIN orders o ON o.id = oi.order_id
       WHERE oi.seller_id = ? AND o.status <> 'cancelled'
       GROUP BY oi.product_id, oi.title ORDER BY units DESC, revenue DESC LIMIT 5`,
      [sellerId]
    )
  ]);

  const byDay = new Map(dailyRows.map((r) => [typeof r.day === 'string' ? r.day : r.day.toISOString().slice(0, 10), r]));
  const daily = [];
  for (let offset = 13; offset >= 0; offset--) {
    const day = new Date();
    day.setDate(day.getDate() - offset);
    const key = day.toISOString().slice(0, 10);
    const row = byDay.get(key);
    daily.push({
      date: key,
      orders: row ? Number(row.orders) : 0,
      revenue: row ? Number(row.revenue) : 0,
      items: row ? Number(row.items) : 0
    });
  }

  const pctChange = (current, previous) => {
    const cur = Number(current) || 0;
    const prev = Number(previous) || 0;
    if (!prev) return null;
    return Math.round(((cur - prev) / prev) * 1000) / 10;
  };
  const views = Number(viewsRow[0]?.views || 0);
  const units = Number(totalsRow[0]?.units || 0);
  const parseTitle = (raw) => {
    try { return JSON.parse(raw); } catch (e) { return raw; }
  };

  res.json({
    daily,
    trend: {
      revenuePct: pctChange(trendRows[0]?.revenueCurrent, trendRows[0]?.revenuePrevious),
      ordersPct: pctChange(trendRows[0]?.ordersCurrent, trendRows[0]?.ordersPrevious)
    },
    totals: {
      revenue: Number(totalsRow[0]?.revenue || 0),
      orders: Number(totalsRow[0]?.orders || 0),
      units,
      avgOrderValue: Number(totalsRow[0]?.orders) ? Math.round((Number(totalsRow[0].revenue) / Number(totalsRow[0].orders)) * 100) / 100 : 0
    },
    conversion: {
      views,
      unitsSold: units,
      ratePercent: views ? Math.round((units / views) * 10000) / 100 : 0
    },
    topProducts: topRows.map((r) => ({
      productId: r.product_id,
      title: parseTitle(r.title),
      units: Number(r.units),
      revenue: Number(r.revenue)
    }))
  });
}));

router.get('/:id/related', wrap(async (req, res) => {
  const current = await Product.findById(req.params.id);
  if (!current || current.status !== 'active') throw new AppError(404, 'nf.product');
  const currentId = String(current._id);
  const viewerId = optionalUserId(req);

  // Вместе покупали: другие товары из тех же заказов, отмененные заказы не учитываются
  let togetherRows = [];
  try {
    [togetherRows] = await pool.query(
      `SELECT oi2.product_id AS product_id, COUNT(DISTINCT oi2.order_id) AS cnt, COALESCE(SUM(oi2.quantity), 0) AS qty
       FROM order_items oi1
       JOIN orders o ON o.id = oi1.order_id AND o.status <> 'cancelled'
       JOIN order_items oi2 ON oi2.order_id = oi1.order_id AND oi2.product_id <> oi1.product_id
       WHERE oi1.product_id = ?
       GROUP BY oi2.product_id ORDER BY cnt DESC, qty DESC LIMIT 10`,
      [currentId]
    );
  } catch (e) { /* без истории заказов сработает запасной вариант по категории ниже */ }

  const togetherIds = togetherRows.map((r) => String(r.product_id)).filter((id) => /^[a-f0-9]{24}$/i.test(id));
  let togetherDocs = togetherIds.length ? await Product.find({ _id: { $in: togetherIds }, status: 'active' }) : [];
  const docById = new Map(togetherDocs.map((p) => [String(p._id), p]));
  let together = togetherIds.map((id) => docById.get(id)).filter(Boolean).slice(0, 8);

  // Запасной вариант при нехватке истории: популярные товары той же категории
  if (together.length < 4) {
    const known = new Set([currentId, ...together.map((p) => String(p._id))]);
    const popular = await Product.find({ category: current.category, status: 'active', _id: { $nin: [...known] } })
      .sort({ ratingCount: -1, createdAt: -1 })
      .limit(4 - together.length);
    together = [...together, ...popular];
  }

  // Похожие: та же категория, совпадение бренда и характеристик, близость цены
  const currentSpecs = current.specs instanceof Map ? Object.fromEntries(current.specs) : (current.specs || {});
  const candidates = await Product.find({ category: current.category, status: 'active', _id: { $ne: current._id } })
    .sort({ createdAt: -1 })
    .limit(100);
  const excluded = new Set([currentId, ...together.map((p) => String(p._id))]);
  const scored = candidates
    .filter((p) => !excluded.has(String(p._id)))
    .map((p) => {
      const specs = p.specs instanceof Map ? Object.fromEntries(p.specs) : (p.specs || {});
      let specMatches = 0;
      for (const [key, value] of Object.entries(currentSpecs)) {
        if (specs[key] !== undefined && String(specs[key]) === String(value)) specMatches += 1;
      }
      const priceDiff = Math.abs(Number(p.price) - Number(current.price));
      const priceScore = Math.max(0, 1 - priceDiff / Math.max(1, Number(current.price))) * 2;
      const brandScore = current.brand && p.brand && String(p.brand).toLowerCase() === String(current.brand).toLowerCase() ? 2 : 0;
      const score = brandScore + specMatches * 1.5 + priceScore + Math.min(1, (p.ratingCount || 0) / 10);
      return { product: p, score, priceDiff };
    })
    .sort((a, b) => (b.score - a.score) || (a.priceDiff - b.priceDiff))
    .slice(0, 8)
    .map((entry) => entry.product);

  res.json({
    together: await enrich(together, viewerId),
    similar: await enrich(scored, viewerId)
  });
}));

router.get('/:id', wrap(async (req, res) => {
  const item = await Product.findById(req.params.id);
  if (!item || item.status !== 'active') throw new AppError(404, 'nf.product');
  // Просмотр товара для конверсии продавца; ошибка счетчика не ломает страницу
  pool.query(
    'INSERT INTO product_views (product_id, views) VALUES (?, 1) ON DUPLICATE KEY UPDATE views = views + 1',
    [String(item._id)]
  ).catch(() => {});
  res.json((await enrich([item], optionalUserId(req)))[0]);
}));

// Отзывы о товаре постранично, с распределением оценок и признаками для формы текущего пользователя
router.get('/:id/reviews', wrap(async (req, res) => {
  const { page, limit } = parsePage(req.query);
  const productDoc = await Product.findById(req.params.id).select('ratingAvg ratingCount');
  if (!productDoc) throw new AppError(404, 'nf.product');
  const [{ count, rows }, [distRows]] = await Promise.all([
    Review.findAndCountAll({
      where: { productId: String(req.params.id) },
      include: [{ model: Customer, include: [User] }],
      order: [['id', 'DESC']],
      limit,
      offset: (page - 1) * limit
    }),
    sequelize.query('SELECT rating, COUNT(*) AS cnt FROM reviews WHERE productId = ? GROUP BY rating', { replacements: [String(req.params.id)] })
  ]);
  const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const row of distRows) distribution[row.rating] = Number(row.cnt);

  let mine = null;
  const [type, token] = (req.get('Authorization') || '').split(' ');
  if (type === 'Bearer' && token) {
    try {
      const claims = jwt.verify(token, SECRET);
      const customer = await Customer.findOne({ where: { userId: claims.id }, attributes: ['id'] });
      const [bought] = await pool.query(
        `SELECT oi.id FROM order_items oi JOIN orders o ON o.id = oi.order_id
         WHERE o.user_id = ? AND oi.product_id = ? LIMIT 1`,
        [claims.id, String(req.params.id)]
      );
      mine = {
        isBuyer: bought.length > 0,
        hasReviewed: customer ? Boolean(await Review.findOne({ where: { customerId: customer.id, productId: String(req.params.id) }, attributes: ['id'] })) : false
      };
    } catch (e) { /* гостевой запрос без действующего токена */ }
  }

  const items = rows.map((r) => {
    const plain = r.toJSON();
    const authorUser = plain.customer?.user;
    return {
      id: plain.id,
      productId: plain.productId,
      sellerId: plain.sellerId,
      rating: plain.rating,
      text: plain.text,
      createdAt: plain.createdAt,
      customerId: plain.customerId,
      userId: plain.customer?.userId ?? null,
      author: authorUser ? { id: authorUser.id, name: authorUser.name, avatarUrl: authorUser.avatarUrl || null } : { id: null, name: plain.customer?.name || null, avatarUrl: null }
    };
  });
  res.json({
    ...pageResponse(items, count, page, limit),
    ratingAvg: productDoc.ratingAvg ?? null,
    ratingCount: productDoc.ratingCount || 0,
    distribution,
    mine
  });
}));

// Отзыв пишет только покупатель, купивший товар; продавец копируется с товара, а не из запроса
router.post('/:id/reviews', auth, wrap(async (req, res) => {
  const product = await Product.findById(req.params.id);
  if (!product) throw new AppError(404, 'nf.product');
  const { rating, text } = req.body;
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new AppError(422, 'err.validation', ['v.review.rating']);
  if (!text || !String(text).trim()) throw new AppError(422, 'err.validation', ['v.review.text']);
  const [bought] = await pool.query(
    `SELECT oi.id FROM order_items oi JOIN orders o ON o.id = oi.order_id
     WHERE o.user_id = ? AND oi.product_id = ? LIMIT 1`,
    [req.user.id, String(product._id)]
  );
  if (!bought.length) throw new AppError(403, 'review.notBuyer');
  const customer = await ensureCustomer(req.user);
  if (await Review.findOne({ where: { customerId: customer.id, productId: String(product._id) } })) {
    throw new AppError(409, 'review.duplicate');
  }
  const review = await customer.createReview({
    productId: String(product._id),
    sellerId: product.sellerId ?? null,
    rating,
    text: String(text).trim()
  });
  await recomputeProductRating(product._id);
  res.status(201).json(review);
}));

// Создание доступно продавцу и администратору; продавец всегда берется из токена, фото обрабатываются до создания товара
router.post('/', canWrite, productUpload.array('images', 5), wrap(async (req, res) => {
  const { data, multipart } = parseProductData(req);
  const normalized = normalizeBody(data, req.user, { multipart });
  await new Product({ ...normalized, images: [] }).validate();
  let uploadedUrls = [];
  try {
    if (multipart) {
      uploadedUrls = await saveProductImages(req.files || []);
      normalized.images = uploadedUrls;
    }
    const created = await Product.create(normalized);
    return res.status(201).json((await enrich([created]))[0]);
  } catch (e) {
    for (const url of uploadedUrls) await deleteUpload(url, 'products');
    throw e;
  }
}));

// Обновление: multipart-вариант сохраняет названные существующие фото и добавляет новые, удаленные файлы чистятся после записи
router.put('/:id', canWrite, productUpload.array('images', 5), wrap(async (req, res) => {
  const existing = await loadOwnProduct(req);
  const { data, multipart } = parseProductData(req);
  const normalized = normalizeBody(data, req.user, { multipart, fallbackSellerId: existing.sellerId });
  if (req.user.role !== 'admin') normalized.sellerId = existing.sellerId;

  let keptImages;
  if (multipart) {
    keptImages = Array.isArray(normalized.images)
      ? normalized.images.filter((u) => typeof u === 'string' && (u.startsWith('/uploads/products/') || u.startsWith('/img/seed/'))).slice(0, 5)
      : [...existing.images];
    if (keptImages.length + (req.files?.length || 0) > 5) throw new AppError(400, 'upload.count');
  } else {
    keptImages = normalized.images;
  }

  await new Product({ ...normalized, images: keptImages }).validate();
  const newUrls = multipart ? await saveProductImages(req.files || []) : [];
  const finalImages = [...keptImages, ...newUrls].slice(0, 5);
  const item = await Product.findByIdAndUpdate(req.params.id, { ...normalized, images: finalImages }, { new: true, runValidators: true });
  for (const url of existing.images.filter((u) => !finalImages.includes(u))) {
    await deleteUpload(url, 'products');
  }
  return res.json((await enrich([item]))[0]);
}));

router.delete('/:id', canWrite, wrap(async (req, res) => {
  const existing = await loadOwnProduct(req);
  await Product.findByIdAndDelete(req.params.id);
  for (const url of existing.images || []) await deleteUpload(url, 'products');
  if (req.user.role === 'admin') await logAudit(req.user.id, 'product.delete', existing._id);
  res.status(204).end();
}));

module.exports = router;
module.exports.myRouter = myRouter;
module.exports.enrich = enrich;
