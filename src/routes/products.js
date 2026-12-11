const router = require('express').Router();
const myRouter = require('express').Router();
const jwt = require('jsonwebtoken');
const Product = require('../models/product');
const { sequelize, User, Customer, Review } = require('../db/sequelize');
const { pool } = require('../db/mysql');
const { AppError, wrap } = require('../errors');
const { auth, authorize, SECRET } = require('../middleware');
const { productRatings } = require('../services/ratings');
const { ensureCustomer } = require('../services/accounts');
const { productUpload, saveProductImages, deleteUpload } = require('../upload');
const { logAudit } = require('../services/audit');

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

async function enrich(products) {
  const list = products.map((p) => (typeof p.toObject === 'function' ? p.toObject() : p));
  const ratings = await productRatings(list.map((p) => String(p._id)));
  const sellerIds = [...new Set(list.map((p) => p.sellerId).filter((n) => Number.isInteger(n)))];
  const sellers = sellerIds.length
    ? await User.findAll({ where: { id: sellerIds }, attributes: ['id', 'name', 'avatarUrl'] })
    : [];
  const sellerById = new Map(sellers.map((s) => [s.id, { id: s.id, name: s.name, avatarUrl: s.avatarUrl || null }]));
  return list.map((p) => {
    const rating = ratings.get(String(p._id));
    return {
      ...p,
      ratingAvg: rating?.ratingAvg ?? null,
      ratingCount: rating?.ratingCount || 0,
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
    const enriched = await enrich(await Product.find(filter));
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
  return pageResponse(await enrich(docs), total, page, limit);
}

// Список активных товаров постранично, доступен всем; поиск по трем названиям, фильтр категории и продавца
router.get('/', wrap(async (req, res) => {
  const filter = { status: 'active' };
  if (categories.includes(req.query.category)) filter.category = req.query.category;
  if (req.query.sellerId !== undefined && Number.isInteger(Number(req.query.sellerId))) filter.sellerId = Number(req.query.sellerId);
  if (req.query.q) {
    const re = new RegExp(escapeRegExp(req.query.q), 'i');
    filter.$or = [{ 'name.kk': re }, { 'name.ru': re }, { 'name.en': re }];
  }
  res.json(await paginateProducts(filter, req));
}));

// Свои товары продавца, включая скрытые; монтируется в server.js на /api/my
myRouter.get('/products', canWrite, wrap(async (req, res) => {
  const filter = { sellerId: req.user.id };
  if (req.query.status === 'active' || req.query.status === 'hidden') filter.status = req.query.status;
  const { page, limit } = parsePage(req.query);
  const total = await Product.countDocuments(filter);
  const docs = await Product.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit);
  res.json(pageResponse(await enrich(docs), total, page, limit));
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

router.get('/:id', wrap(async (req, res) => {
  const item = await Product.findById(req.params.id);
  if (!item || item.status !== 'active') throw new AppError(404, 'nf.product');
  res.json((await enrich([item]))[0]);
}));

// Отзывы о товаре постранично, с распределением оценок и признаками для формы текущего пользователя
router.get('/:id/reviews', wrap(async (req, res) => {
  const { page, limit } = parsePage(req.query);
  if (!(await Product.exists({ _id: req.params.id }))) throw new AppError(404, 'nf.product');
  const [{ count, rows }, [distRows], ratings] = await Promise.all([
    Review.findAndCountAll({
      where: { productId: String(req.params.id) },
      include: [{ model: Customer, include: [User] }],
      order: [['id', 'DESC']],
      limit,
      offset: (page - 1) * limit
    }),
    sequelize.query('SELECT rating, COUNT(*) AS cnt FROM reviews WHERE productId = ? GROUP BY rating', { replacements: [String(req.params.id)] }),
    productRatings([String(req.params.id)])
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
  const rating = ratings.get(String(req.params.id));
  res.json({
    ...pageResponse(items, count, page, limit),
    ratingAvg: rating?.ratingAvg ?? null,
    ratingCount: rating?.ratingCount || 0,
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
      ? normalized.images.filter((u) => typeof u === 'string' && u.startsWith('/uploads/products/')).slice(0, 5)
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
