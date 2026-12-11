const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const mongoose = require('mongoose');
const { AppError } = require('./src/errors');
const { translate, detectLanguage, languageFromCookie } = require('./src/messages');
const { language, auth, createLimiter } = require('./src/middleware');
const { renderErrorPage } = require('./src/views/errorPage');
const authRoutes = require('./src/routes/auth');
const mysqlDb = require('./src/db/mysql');
const { sequelize } = require('./src/db/sequelize');
const { seedProducts } = require('./src/seed');
const { backfillCustomers } = require('./src/services/accounts');

const app = express();

// Доверять заголовкам прокси только если TRUST_PROXY явно задан
const trustProxyRaw = process.env.TRUST_PROXY;
const trustProxy = trustProxyRaw === undefined || trustProxyRaw === '' || trustProxyRaw === 'false'
  ? false
  : trustProxyRaw === 'true' ? true : (Number.isNaN(Number(trustProxyRaw)) ? trustProxyRaw : Number(trustProxyRaw));
app.set('trust proxy', trustProxy);

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'"],
      imgSrc: ["'self'", 'data:', 'blob:'],
      fontSrc: ["'self'"],
      connectSrc: ["'self'"],
      objectSrc: ["'none'"],
      frameAncestors: ["'none'"]
    }
  }
}));

// Разрешенные CORS-источники задаются в CORS_ORIGIN; без него действует только same-origin
const corsOrigins = (process.env.CORS_ORIGIN || '').split(',').map((s) => s.trim()).filter(Boolean);
app.use(cors({
  origin: corsOrigins.length ? corsOrigins : false,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Authorization', 'Content-Type', 'Accept-Language', 'Idempotency-Key', 'X-Signature']
}));

// Webhook платежей монтируется до JSON-парсера: проверка подписи требует исходное тело запроса
app.use('/api/payments/webhook', require('./src/routes/payments').webhookRouter);

app.use(express.json({ limit: '100kb' }));
app.use(express.static('public'));
app.use('/uploads', express.static('uploads'));
app.use(language);

app.get('/healthz', (req, res) => res.json({ ok: true }));

// Общий лимит API и строгий лимит на вход, регистрацию и будущие auth-маршруты
app.use('/api', createLimiter({ windowMs: 60000, max: 120, skipMethods: ['GET'] }));
app.use(['/api/login', '/api/register', '/api/auth'], createLimiter({ windowMs: 15 * 60000, max: 10, skipMethods: ['GET'] }));

// ЛР 8, задание 2: демонстрация всех кодов из таблицы задания (400, 401, 403, 404, 409, 422, 429, 500, 503).
// GET /api/debug/:code бросает AppError с нужным кодом, обработчик ниже отдает его в виде JSON; вызывается вкладкой "Ошибки API" на сайте
const demoCodes = [400, 401, 403, 404, 409, 422, 429, 500, 503];
app.get('/api/debug/:code', (req, res) => {
  const code = Number(req.params.code);
  if (!demoCodes.includes(code)) throw new AppError(404, 'err.route');
  throw new AppError(code, 'http.' + code);
});

// Регистрация, вход и профиль
app.use('/api', authRoutes);

// Товары: чтение открыто всем, изменение только для продавца или admin (проверка внутри роутера)
const productsRouter = require('./src/routes/products');
app.use('/api/products', productsRouter);
app.use('/api/my', productsRouter.myRouter);
app.use('/api/native/products', require('./src/routes/native-products'));

// Заказы, корзина, поддержка, покупатели, отзывы и купоны требуют токен
app.use(['/api/orders', '/api/cart', '/api/favorites', '/api/support', '/api/admin', '/api/customers', '/api/reviews', '/api/coupons', '/api/payments'], auth);
const ordersRouter = require('./src/routes/orders');
app.use('/api', ordersRouter.checkoutRouter);
app.use('/api/orders', ordersRouter);
app.use('/api/cart', require('./src/routes/cart').router);
app.use('/api/favorites', require('./src/routes/favorites'));
app.use('/api', require('./src/routes/support'));
app.use('/api/admin', require('./src/routes/admin'));
app.use('/api', require('./src/routes/customers'));
app.use('/api', require('./src/routes/questions'));
app.use('/api', require('./src/routes/payments').mainRouter);
app.use('/api', require('./src/routes/returns'));
app.use('/api', require('./src/routes/ledger'));
app.use('/api', require('./src/routes/verification'));
app.use('/api', require('./src/routes/subscribe'));

// Неизвестные маршруты API
app.use('/api', (req, res, next) => next(new AppError(404, 'err.route')));

// Неизвестные маршруты страниц; обработчик ниже выберет HTML для браузера или JSON
app.use((req, res, next) => next(new AppError(404, 'err.route')));

// ЛР 8: единый обработчик ошибок. Приводит ошибки библиотек к кодам из задания:
//   ValidationError (Mongoose) и SequelizeValidationError   -> 422 с перечнем полей в details
//   дубликат уникального ключа (Sequelize, MySQL, MongoDB 11000) -> 409
//   CastError (неверный ObjectId) и неверный JSON            -> 400
//   слишком большое тело запроса                             -> 413
//   база данных недоступна (ECONNREFUSED и т.п.)             -> 503
//   все остальное, не распознанное                           -> 500 (подробности только в логе сервера)
// AppError (401, 403, 404, 409, 422, 429 и др.) уже содержит свой код и проходит без изменений.
app.use((err, req, res, next) => {
  const lang = req.lang || languageFromCookie(req.get('Cookie')) || detectLanguage(req.get('Accept-Language'));
  const t = (key, params) => translate(key, lang, params);
  let status = err.status;
  let message = err.message;
  let details = Array.isArray(err.details) ? err.details.map((d) => t(d)) : err.details;
  const kind = `${err.name} ${err.code}`;

  if (err.type === 'entity.too.large') {
    status = 413; message = 'err.tooLarge';
  } else if (err.name === 'ValidationError') {
    status = 422; message = 'err.validation';
    details = Object.entries(err.errors).map(([path, e]) => (e.name === 'CastError' ? t('v.type', { field: path }) : t(e.message, { field: path })));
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
  const translated = t(message, err.params || {});
  // Для браузерных запросов вне /api отдаем HTML-страницу, для API всегда JSON
  const acceptsHtml = (req.get('Accept') || '').includes('text/html');
  if (!req.path.startsWith('/api') && acceptsHtml) {
    return res.status(status).type('html').send(renderErrorPage(status, lang, translated));
  }
  return res.status(status).json({ status, message: translated, details });
});

// Каждая база подключается отдельно: если одна недоступна, сервер все равно запускается и отвечает 503
// ЛР 7: mongoose.connect (6.7), mysqlDb.init (7.1, 7.5: создание баз, таблиц и пула), sequelize.sync (8.1: создание таблиц моделей)
(async () => {
  await mongoose.connect(process.env.MONGO_URL || 'mongodb://127.0.0.1:27017/shop', { serverSelectionTimeoutMS: 3000 })
    .then(() => console.log('MongoDB connected')).catch((e) => console.error('MongoDB:', e.message));
  await mysqlDb.init().then(() => console.log('MySQL connected')).catch((e) => console.error('MySQL:', e.message));
  // Истекшие резервы корзины чистятся раз в минуту; доступность и без чистки не учитывает истекшие записи
  const { cleanupExpiredReservations } = require('./src/routes/cart');
  setInterval(() => { cleanupExpiredReservations().catch(() => {}); }, 60000).unref?.();
  // В production нужны настоящие миграции, вне его достаточно alter-синхронизации моделей
  await sequelize.sync(process.env.NODE_ENV === 'production' ? {} : { alter: true })
    .then(() => console.log('Sequelize ready')).catch((e) => console.error('Sequelize:', e.message));
  const admin = await authRoutes.seedAdmin().catch((e) => { console.error('Admin:', e.message); return null; });
  await backfillCustomers().catch((e) => console.error('Customers:', e.message));
  await seedProducts(admin?.id).catch((e) => console.error('Seed:', e.message));
  const port = process.env.PORT || 3000;
  app.listen(port, () => console.log(`http://localhost:${port}`));
})();
