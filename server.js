const express = require('express');
const mongoose = require('mongoose');
const { AppError } = require('./src/errors');
const { translate } = require('./src/messages');
const { language, auth, limiter } = require('./src/middleware');
const authRoutes = require('./src/routes/auth');
const mysqlDb = require('./src/db/mysql');
const { sequelize } = require('./src/db/sequelize');
const { seedProducts } = require('./src/seed');

const app = express();
app.use(express.json());
app.use(express.static('public'));
app.use('/api', language);

// Демонстрация бизнес-ошибок: возвращает ошибку с указанным кодом
const demoCodes = [400, 401, 403, 404, 409, 422, 429, 500, 503];
app.get('/api/debug/:code', (req, res) => {
  const code = Number(req.params.code);
  if (!demoCodes.includes(code)) throw new AppError(404, 'err.route');
  throw new AppError(code, 'http.' + code);
});

// Ограничение частоты запросов к API (429)
app.use('/api', limiter(120, 60000));

// Регистрация, вход и профиль
app.use('/api', authRoutes);

// Товары: чтение открыто всем, изменение только для admin (проверка внутри роутера)
app.use('/api/products', require('./src/routes/products'));
app.use('/api/native/products', require('./src/routes/native-products'));

// Заказы, покупатели, отзывы и купоны требуют токен
app.use(['/api/orders', '/api/customers', '/api/reviews', '/api/coupons'], auth);
app.use('/api/orders', require('./src/routes/orders'));
app.use('/api', require('./src/routes/customers'));

// Неизвестные маршруты API
app.use('/api', (req, res, next) => next(new AppError(404, 'err.route')));

// Единый обработчик: приводит ошибки библиотек к HTTP-кодам и переводит сообщения
app.use((err, req, res, next) => {
  const lang = req.lang || 'ru';
  const t = (key, params) => translate(key, lang, params);
  let status = err.status;
  let message = err.message;
  let details = Array.isArray(err.details) ? err.details.map((d) => t(d)) : err.details;
  const kind = `${err.name} ${err.code}`;

  if (err.name === 'ValidationError') {
    status = 422; message = 'err.validation';
    details = Object.values(err.errors).map((e) => (e.name === 'CastError' ? t('v.type', { field: e.path }) : t(e.message, { field: e.path })));
  } else if (err.name === 'SequelizeValidationError') {
    status = 422; message = 'err.validation';
    details = err.errors.map((e) => (e.type === 'notNull Violation' ? t('v.required', { field: e.path }) : t(e.message, { field: e.path })));
  } else if (err.name === 'SequelizeUniqueConstraintError' || err.code === 'ER_DUP_ENTRY' || err.code === 11000) {
    status = 409; message = 'err.duplicate'; details = undefined;
  } else if (err.name === 'CastError' || err.type === 'entity.parse.failed') {
    status = 400; message = 'err.badFormat';
  } else if (/ECONNREFUSED|ServerSelection|SequelizeConnection|PROTOCOL_CONNECTION/.test(kind)) {
    status = 503; message = 'err.dbDown';
  }
  if (!status || status < 400 || status > 599) {
    status = 500; message = 'err.internal';
    console.error(err);
  }
  res.status(status).json({ status, message: t(message), details });
});

// Каждая база подключается отдельно: если одна недоступна, сервер все равно запускается и отвечает 503
(async () => {
  await mongoose.connect(process.env.MONGO_URL || 'mongodb://127.0.0.1:27017/shop', { serverSelectionTimeoutMS: 3000 })
    .then(() => console.log('MongoDB connected')).catch((e) => console.error('MongoDB:', e.message));
  await seedProducts().catch((e) => console.error('Seed:', e.message));
  await mysqlDb.init().then(() => console.log('MySQL connected')).catch((e) => console.error('MySQL:', e.message));
  await sequelize.sync().then(() => console.log('Sequelize ready')).catch((e) => console.error('Sequelize:', e.message));
  await authRoutes.seedAdmin().catch((e) => console.error('Admin:', e.message));
  const port = process.env.PORT || 3000;
  app.listen(port, () => console.log(`http://localhost:${port}`));
})();
