// ЛР 7, темы 8.3-8.4 (запросы к базе данных, Sequelize и Express) и ЛР 8 (валидация, ошибки 404 и 409).
// Суть: маршруты вызывают методы моделей Sequelize вместо SQL:
//   findAll({ include })  получить покупателей сразу с профилем, отзывами и купонами (связи 8.5-8.7)
//   create({ ..., profile }, { include })  создать покупателя и его профиль одним вызовом
//   findByPk / findOne    найти запись по id или по условию where
//   destroy({ where })    удалить запись; возвращает число удаленных, по нему выбирается ответ 404
//   update                изменить запись (купон)
// Ошибки валидации моделей (SequelizeValidationError) превращаются в 422 в общем обработчике server.js.
// Доступ: чтение и создание покупателя после входа, удаление и работа с купонами только admin (ЛР 9).
const router = require('express').Router();
const { Customer, Profile, Review, Coupon } = require('../db/sequelize');
const Product = require('../models/product');
const { AppError, wrap } = require('../errors');
const { adminOnly, intId } = require('../middleware');
const { recomputeProductRating } = require('../services/ratings');
const { parseCouponBody } = require('../services/coupon');

// Пустые строки из форм сохраняются как null, чтобы не срабатывали валидаторы формата
const blank = (v) => (v === '' || v === undefined ? null : v);

// Покупатели вместе с профилем, отзывами и купонами
router.get('/customers', wrap(async (req, res) => {
  res.json(await Customer.findAll({ include: [Profile, Review, Coupon], order: [['id', 'DESC']] }));
}));

// Покупатель создается вместе с профилем
router.post('/customers', wrap(async (req, res) => {
  const { name, email, phone, address } = req.body;
  res.status(201).json(await Customer.create({ name, email, profile: { phone: blank(phone), address: blank(address) } }, { include: Profile }));
}));

// Удаление каскадно удаляет профиль и отзывы
router.delete('/customers/:id', adminOnly, wrap(async (req, res) => {
  const count = await Customer.destroy({ where: { id: intId(req.params.id) } });
  if (!count) throw new AppError(404, 'nf.customer');
  res.status(204).end();
}));

// Старый способ создания отзыва от любого покупателя оставлен только администратору для демо; обычные отзывы идут через POST /api/products/:id/reviews
router.post('/reviews', adminOnly, wrap(async (req, res) => {
  const { customerId, productId, rating, text } = req.body;
  const customer = await Customer.findByPk(intId(customerId));
  if (!customer) throw new AppError(404, 'nf.customer');
  const product = await Product.findById(productId);
  if (!product) throw new AppError(404, 'nf.product');
  const review = await customer.createReview({ productId: String(product._id), sellerId: product.sellerId ?? null, rating, text });
  await recomputeProductRating(product._id);
  res.status(201).json(review);
}));

// Удаление отзыва доступно автору и администратору
router.delete('/reviews/:id', wrap(async (req, res) => {
  const review = await Review.findOne({ where: { id: intId(req.params.id) }, include: Customer });
  if (!review) throw new AppError(404, 'nf.review');
  if (req.user.role !== 'admin' && review.customer?.userId !== req.user.id) throw new AppError(403, 'auth.forbidden');
  const productId = review.productId;
  await review.destroy();
  await recomputeProductRating(productId);
  res.status(204).end();
}));

router.get('/coupons', wrap(async (req, res) => res.json(await Coupon.findAll())));

router.post('/coupons', adminOnly, wrap(async (req, res) => {
  res.status(201).json(await Coupon.create(parseCouponBody(req.body)));
}));

// Изменение правил купона доступно только администратору
router.put('/coupons/:id', adminOnly, wrap(async (req, res) => {
  const coupon = await Coupon.findByPk(intId(req.params.id));
  if (!coupon) throw new AppError(404, 'nf.coupon');
  await coupon.update(parseCouponBody(req.body, coupon.toJSON()));
  res.json(coupon);
}));

router.delete('/coupons/:id', adminOnly, wrap(async (req, res) => {
  const count = await Coupon.destroy({ where: { id: intId(req.params.id) } });
  if (!count) throw new AppError(404, 'nf.coupon');
  res.status(204).end();
}));

// Выдача купона покупателю
router.post('/customers/:id/coupons', wrap(async (req, res) => {
  const customer = await Customer.findByPk(intId(req.params.id));
  if (!customer) throw new AppError(404, 'nf.customer');
  const coupon = await Coupon.findOne({ where: { code: req.body.code || '' } });
  if (!coupon) throw new AppError(404, 'nf.coupon');
  if (await customer.hasCoupon(coupon)) throw new AppError(409, 'conflict.coupon');
  await customer.addCoupon(coupon);
  res.status(201).json(coupon);
}));

module.exports = router;
