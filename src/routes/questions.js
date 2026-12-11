const router = require('express').Router();
const Product = require('../models/product');
const { ProductQuestion, User } = require('../db/sequelize');
const { AppError, wrap } = require('../errors');
const { auth, authorize, createLimiter, intId } = require('../middleware');

const questionLimiter = createLimiter({ windowMs: 60000, max: 10 });

function cleanText(value, messageKey) {
  const text = String(value ?? '').trim();
  if (text.length < 2 || text.length > 1000) throw new AppError(422, 'err.validation', [messageKey]);
  return text;
}

async function present(rows) {
  const askerIds = [...new Set(rows.map((r) => r.userId).filter(Boolean))];
  const answererIds = [...new Set(rows.map((r) => r.answeredBy).filter(Boolean))];
  const allIds = [...new Set([...askerIds, ...answererIds])];
  const users = allIds.length ? await User.findAll({ where: { id: allIds }, attributes: ['id', 'name', 'avatarUrl'] }) : [];
  const byId = new Map(users.map((u) => [u.id, { id: u.id, name: u.name, avatarUrl: u.avatarUrl || null }]));
  return rows.map((r) => {
    const plain = typeof r.toJSON === 'function' ? r.toJSON() : r;
    return {
      ...plain,
      author: byId.get(plain.userId) || { id: plain.userId, name: null, avatarUrl: null },
      answerer: plain.answeredBy ? (byId.get(plain.answeredBy) || { id: plain.answeredBy, name: null, avatarUrl: null }) : null
    };
  });
}

// Список вопросов товара открыт всем; продавец и администратор подставляются из базы товара, а не из запроса
router.get('/products/:id/questions', wrap(async (req, res) => {
  const product = await Product.findById(req.params.id).select('_id status');
  if (!product || product.status !== 'active') throw new AppError(404, 'nf.product');
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(48, Math.max(1, parseInt(req.query.limit, 10) || 12));
  const { count, rows } = await ProductQuestion.findAndCountAll({
    where: { productId: String(product._id) },
    order: [['id', 'DESC']],
    limit,
    offset: (page - 1) * limit
  });
  res.json({
    items: await present(rows),
    total: count,
    page,
    limit,
    pages: Math.max(1, Math.ceil(count / limit))
  });
}));

router.post('/products/:id/questions', auth, questionLimiter, wrap(async (req, res) => {
  const product = await Product.findById(req.params.id);
  if (!product || product.status !== 'active') throw new AppError(404, 'nf.product');
  const question = cleanText(req.body.question, 'v.question.text');
  const created = await ProductQuestion.create({
    productId: String(product._id),
    userId: req.user.id,
    sellerId: product.sellerId ?? null,
    question,
    status: 'pending'
  });
  res.status(201).json((await present([created]))[0]);
}));

// Неотвеченные вопросы продавца для кабинета; администратор видит все
router.get('/my/questions', auth, authorize('admin', 'seller'), wrap(async (req, res) => {
  const where = req.user.role === 'admin' ? {} : { sellerId: req.user.id };
  if (req.query.status === 'pending' || req.query.status === 'answered') where.status = req.query.status;
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(48, Math.max(1, parseInt(req.query.limit, 10) || 25));
  const { count, rows } = await ProductQuestion.findAndCountAll({
    where,
    order: [['status', 'ASC'], ['id', 'DESC']],
    limit,
    offset: (page - 1) * limit
  });
  const productIds = [...new Set(rows.map((r) => r.productId))];
  const products = productIds.length ? await Product.find({ _id: { $in: productIds } }).select('name') : [];
  const titleById = new Map(products.map((p) => [String(p._id), p.name]));
  const items = (await present(rows)).map((item) => ({ ...item, productTitle: titleById.get(item.productId) || null }));
  res.json({ items, total: count, page, limit, pages: Math.max(1, Math.ceil(count / limit)) });
}));

// Отвечает продавец именно этого товара или администратор; продавец сверяется с текущим документом товара
router.put('/questions/:id/answer', auth, wrap(async (req, res) => {
  const question = await ProductQuestion.findByPk(intId(req.params.id));
  if (!question) throw new AppError(404, 'nf.question');
  const product = await Product.findById(question.productId);
  const isAdmin = req.user.role === 'admin';
  const isSeller = Boolean(product && product.sellerId === req.user.id) || question.sellerId === req.user.id;
  if (!isAdmin && !isSeller) throw new AppError(403, 'qa.forbidden');
  const answer = cleanText(req.body.answer, 'v.answer.text');
  await question.update({ answer, answeredBy: req.user.id, answeredAt: new Date(), status: 'answered' });
  res.json((await present([question]))[0]);
}));

router.delete('/questions/:id', auth, authorize('admin'), wrap(async (req, res) => {
  const question = await ProductQuestion.findByPk(intId(req.params.id));
  if (!question) throw new AppError(404, 'nf.question');
  await question.destroy();
  res.status(204).end();
}));

module.exports = router;
