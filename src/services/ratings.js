const { sequelize } = require('../db/sequelize');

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

module.exports = { productRatings, sellerRating };
