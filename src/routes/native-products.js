// CRUD для коллекции native_products через драйвер mongodb без Mongoose.
// Используется то же подключение, что открыто для Mongoose.
const router = require('express').Router();
const mongoose = require('mongoose');
const { AppError, wrap } = require('../errors');
const { adminOnly } = require('../middleware');

const categories = ['phones', 'laptops', 'accessories'];
const collection = () => mongoose.connection.db.collection('native_products');

// Идентификатор документа, неверный формат дает 400
const objectId = (value) => {
  if (!mongoose.Types.ObjectId.isValid(value)) throw new AppError(400, 'err.badFormat');
  return new mongoose.Types.ObjectId(value);
};

// Проверка тела запроса вручную, так как схемы Mongoose здесь нет
function parse(body) {
  const errors = [];
  const { name, price, category } = body;
  if (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 100) errors.push('v.product.name');
  if (typeof price !== 'number' || price < 1) errors.push('v.product.price');
  if (!categories.includes(category)) errors.push('v.product.category');
  if (errors.length) throw new AppError(422, 'err.validation', errors);
  return { name: name.trim(), price, category };
}

router.get('/', wrap(async (req, res) => {
  res.json(await collection().find().sort({ _id: -1 }).toArray());
}));

router.get('/:id', wrap(async (req, res) => {
  const item = await collection().findOne({ _id: objectId(req.params.id) });
  if (!item) throw new AppError(404, 'nf.product');
  res.json(item);
}));

router.post('/', adminOnly, wrap(async (req, res) => {
  const doc = parse(req.body);
  const { insertedId } = await collection().insertOne(doc);
  res.status(201).json({ _id: insertedId, ...doc });
}));

router.put('/:id', adminOnly, wrap(async (req, res) => {
  const doc = parse(req.body);
  const { matchedCount } = await collection().updateOne({ _id: objectId(req.params.id) }, { $set: doc });
  if (!matchedCount) throw new AppError(404, 'nf.product');
  res.json({ _id: req.params.id, ...doc });
}));

router.delete('/:id', adminOnly, wrap(async (req, res) => {
  const { deletedCount } = await collection().deleteOne({ _id: objectId(req.params.id) });
  if (!deletedCount) throw new AppError(404, 'nf.product');
  res.status(204).end();
}));

module.exports = router;
