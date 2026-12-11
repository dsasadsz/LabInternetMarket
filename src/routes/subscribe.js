const router = require('express').Router();
const { pool } = require('../db/mysql');
const { AppError, wrap } = require('../errors');
const { createLimiter } = require('../middleware');

const subscribeLimiter = createLimiter({ windowMs: 60 * 60 * 1000, max: 10 });

// Подписка на новости из подвала сайта; дубликаты не считаются ошибкой
router.post('/subscribe', subscribeLimiter, wrap(async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new AppError(422, 'err.validation', ['subscribe.email']);
  await pool.query('INSERT IGNORE INTO subscribers (email) VALUES (?)', [email]);
  res.status(201).json({ subscribed: true });
}));

module.exports = router;
