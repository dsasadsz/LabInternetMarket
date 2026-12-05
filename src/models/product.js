const mongoose = require('mongoose');

// Схема товара; в сообщениях валидаторов указаны ключи из src/messages.js
const schema = new mongoose.Schema({
  name: { type: String, required: [true, 'v.required'], trim: true, minlength: [2, 'v.product.name'], maxlength: [100, 'v.product.name'] },
  price: { type: Number, required: [true, 'v.required'], min: [1, 'v.product.price'] },
  stock: { type: Number, default: 0, min: [0, 'v.product.stock'], validate: { validator: Number.isInteger, message: 'v.product.stock' } },
  category: { type: String, required: [true, 'v.required'], enum: { values: ['phones', 'laptops', 'accessories'], message: 'v.product.category' } },
  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Product', schema);
