const Product = require('./models/product');

const demo = [
  { name: 'Galaxy S24', price: 429000, stock: 12, category: 'phones' },
  { name: 'iPhone 15', price: 489000, stock: 8, category: 'phones' },
  { name: 'Redmi Note 13', price: 119000, stock: 25, category: 'phones' },
  { name: 'MacBook Air 13', price: 649000, stock: 5, category: 'laptops' },
  { name: 'Lenovo IdeaPad 3', price: 289000, stock: 9, category: 'laptops' },
  { name: 'ASUS TUF Gaming', price: 559000, stock: 4, category: 'laptops' },
  { name: 'AirPods Pro', price: 119000, stock: 30, category: 'accessories' },
  { name: 'Чехол для смартфона', price: 4500, stock: 80, category: 'accessories' }
];

// Заполняет каталог демонстрационными товарами, если он пуст
async function seedProducts() {
  if (await Product.estimatedDocumentCount()) return;
  await Product.insertMany(demo);
}

module.exports = { seedProducts };
