// ЛР 7, темы 6.7-6.8 (Mongoose, определение схемы) и ЛР 8, задание 1 (валидация моделей).
// Суть: mongoose.Schema описывает структуру документа товара в коллекции MongoDB, а mongoose.model
// создает класс Product с методами CRUD (используется в src/routes/products.js).
// Виды валидации, примененные в схеме:
//   required            обязательные поля (name, description, price, category)
//   min / minlength / maxlength   границы числа и длины строки (price >= 1, название 2-100 символов)
//   enum                допустимые значения (category, status)
//   validate (собственный validator)   целое число для stock, не более 5 картинок, oldPrice больше price
//   trim, default       нормализация и значения по умолчанию
// В message каждого правила стоит ключ из src/messages.js: общий обработчик в server.js превращает
// ValidationError в ответ 422 со списком details на языке пользователя.

const mongoose = require('mongoose');

function localizedText(message, min, max) {
  return {
    type: String,
    required: [true, 'v.required'],
    trim: true,
    minlength: [min, message],
    maxlength: [max, message]
  };
}

// Название и описание товара обязательны на трех языках; в сообщениях валидаторов указаны ключи из src/messages.js
const localized = new mongoose.Schema({
  kk: localizedText('v.product.name', 2, 100),
  ru: localizedText('v.product.name', 2, 100),
  en: localizedText('v.product.name', 2, 100)
}, { _id: false });

const localizedDescription = new mongoose.Schema({
  kk: localizedText('v.product.description', 10, 2000),
  ru: localizedText('v.product.description', 10, 2000),
  en: localizedText('v.product.description', 10, 2000)
}, { _id: false });

const schema = new mongoose.Schema({
  name: { type: localized, required: [true, 'v.required'] },
  description: { type: localizedDescription, required: [true, 'v.required'] },
  price: { type: Number, required: [true, 'v.required'], min: [1, 'v.product.price'], index: true },
  stock: { type: Number, default: 0, min: [0, 'v.product.stock'], validate: { validator: Number.isInteger, message: 'v.product.stock' } },
  category: { type: String, required: [true, 'v.required'], enum: { values: ['phones', 'laptops', 'accessories'], message: 'v.product.category' }, index: true },
  brand: { type: String, trim: true, default: '', index: true },
  oldPrice: {
    type: Number,
    default: null,
    validate: {
      validator: function (v) { return v === null || v === undefined || v > this.price; },
      message: 'v.product.oldPrice'
    }
  },
  specs: {
    type: Map,
    of: String,
    default: new Map(),
    validate: { validator: (v) => !v || v.size <= 30, message: 'v.product.specs' }
  },
  ratingAvg: { type: Number, default: null, index: true },
  ratingCount: { type: Number, default: 0, min: [0, 'v.product.rating'] },
  images: {
    type: [String],
    default: [],
    validate: { validator: (v) => Array.isArray(v) && v.length <= 5, message: 'v.product.images' }
  },
  sellerId: { type: Number, default: null, index: true },
  status: { type: String, enum: ['active', 'hidden'], default: 'active' }
}, { timestamps: true });

schema.index({ createdAt: -1 });

module.exports = mongoose.model('Product', schema);
