// Одноразовый пересчет денормализованных рейтингов товаров из отзывов.
// Запуск: npm run backfill:ratings (сервер можно не останавливать)
const mongoose = require('mongoose');
const Product = require('../src/models/product');
const { sequelize } = require('../src/db/sequelize');
const { recomputeProductRating } = require('../src/services/ratings');

(async () => {
  await mongoose.connect(process.env.MONGO_URL || 'mongodb://127.0.0.1:27017/shop');
  const products = await Product.find({}).select('_id');
  for (const product of products) {
    await recomputeProductRating(product._id);
  }
  console.log(`ratings backfilled for ${products.length} products`);
  await mongoose.disconnect();
  await sequelize.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
