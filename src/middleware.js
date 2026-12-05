const jwt = require('jsonwebtoken');
const { AppError } = require('./errors');
const { detectLanguage } = require('./messages');

const SECRET = process.env.JWT_SECRET || 'dev-secret-change-me';

// Определяет язык ответа по заголовку Accept-Language
const language = (req, res, next) => {
  req.lang = detectLanguage(req.get('Accept-Language'));
  next();
};

// Проверяет JWT из заголовка Authorization и сохраняет данные пользователя в req.user
const auth = (req, res, next) => {
  const [type, token] = (req.get('Authorization') || '').split(' ');
  if (type !== 'Bearer' || !token) throw new AppError(401, 'auth.header');
  try {
    req.user = jwt.verify(token, SECRET);
  } catch (e) {
    throw new AppError(401, 'auth.token');
  }
  next();
};

// Пропускает только пользователей с указанными ролями, иначе 403
const authorize = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role)) throw new AppError(403, 'auth.forbidden');
  next();
};

// Маршрут только для администратора
const adminOnly = [auth, authorize('admin')];

// Ограничение числа запросов с одного IP за период, иначе 429
const hits = new Map();
const limiter = (max, ms) => (req, res, next) => {
  const now = Date.now();
  const list = (hits.get(req.ip) || []).filter((t) => now - t < ms);
  if (list.length >= max) throw new AppError(429, 'http.429');
  list.push(now);
  hits.set(req.ip, list);
  next();
};

// Периодически удаляет устаревшие записи лимитера
setInterval(() => {
  const now = Date.now();
  for (const [ip, list] of hits) if (!list.some((t) => now - t < 60000)) hits.delete(ip);
}, 60000).unref();

// Проверяет, что id является положительным целым числом
const intId = (value) => {
  const id = Number(value);
  if (!Number.isInteger(id) || id < 1) throw new AppError(400, 'err.idInt');
  return id;
};

module.exports = { SECRET, language, auth, authorize, adminOnly, limiter, intId };
