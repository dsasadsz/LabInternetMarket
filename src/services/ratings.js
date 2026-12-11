const { sequelize } = require('../db/sequelize');
const Product = require('../models/product');

// Средний рейтинг и число отзывов по товарам одним запросом; отсутствующие товары получают нули у вызывающего кода
async function productRatings(productIds) {
  const map = new Map();
  const ids = [...new Set((productIds || []).filter(Boolean))];
  if (!ids.length) return map;
  const [rows] = await sequelize.query(
    'SELECT productId, AVG(rating) AS ratingAvg, COUNT(*) AS ratingCount FROM reviews WHERE productId IN (?) GROUP BY productId',
    { replacements: [ids] }
  );
  for (const row of rows) {
    map.set(String(row.productId), {
      ratingAvg: row.ratingAvg === null ? null : Number(row.ratingAvg),
      ratingCount: Number(row.ratingCount)
    });
  }
  return map;
}

// Средний рейтинг продавца по отзывам о его товарах
async function sellerRating(sellerIds) {
  const map = new Map();
  const ids = [...new Set((sellerIds || []).filter((n) => Number.isInteger(n)))] ;
  if (!ids.length) return map;
  const [rows] = await sequelize.query(
    'SELECT sellerId, AVG(rating) AS ratingAvg, COUNT(*) AS ratingCount FROM reviews WHERE sellerId IN (?) GROUP BY sellerId',
    { replacements: [ids] }
  );
  for (const row of rows) {
    map.set(Number(row.sellerId), {
      ratingAvg: row.ratingAvg === null ? null : Number(row.ratingAvg),
      ratingCount: Number(row.ratingCount)
    });
  }
  return map;
}

// Пересчитывает денормализованный рейтинг одного товара из отзывов и пишет обратно в Mongo
async function recomputeProductRating(productId) {
  const [rows] = await sequelize.query(
    'SELECT AVG(rating) AS ratingAvg, COUNT(*) AS ratingCount FROM reviews WHERE productId = ?',
    { replacements: [String(productId)] }
  );
  const row = rows[0] || {};
  const ratingAvg = row.ratingAvg === null || row.ratingAvg === undefined ? null : Number(row.ratingAvg);
  const ratingCount = Number(row.ratingCount || 0);
  await Product.updateOne({ _id: productId }, { $set: { ratingAvg, ratingCount } });
  return { ratingAvg, ratingCount };
}

module.exports = { productRatings, sellerRating, recomputeProductRating };
