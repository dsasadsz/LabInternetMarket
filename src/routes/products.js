const router = require('express').Router();
const Product = require('../models/product');
const { AppError, wrap } = require('../errors');
const { adminOnly } = require('../middleware');

const categories = ['phones', 'laptops', 'accessories'];

// Список товаров, доступен всем; необязательный фильтр по категории
router.get('/', wrap(async (req, res) => {
  const filter = categories.includes(req.query.category) ? { category: req.query.category } : {};
  res.json(await Product.find(filter).sort({ createdAt: -1 }));
}));

router.get('/:id', wrap(async (req, res) => {
  const item = await Product.findById(req.params.id);
  if (!item) throw new AppError(404, 'nf.product');
  res.json(item);
}));

// Создание, изменение и удаление доступны только администратору
router.post('/', adminOnly, wrap(async (req, res) => {
  const { name, price, stock, category } = req.body;
  res.status(201).json(await Product.create({ name, price, stock, category }));
}));

// runValidators включает проверку схемы при обновлении
router.put('/:id', adminOnly, wrap(async (req, res) => {
  const { name, price, stock, category } = req.body;
  const item = await Product.findByIdAndUpdate(req.params.id, { name, price, stock, category }, { new: true, runValidators: true });
  if (!item) throw new AppError(404, 'nf.product');
  res.json(item);
}));

router.delete('/:id', adminOnly, wrap(async (req, res) => {
  const item = await Product.findByIdAndDelete(req.params.id);
  if (!item) throw new AppError(404, 'nf.product');
  res.status(204).end();
}));

module.exports = router;
