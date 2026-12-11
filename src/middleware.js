const jwt = require('jsonwebtoken');
const { rateLimit } = require('express-rate-limit');
const { AppError } = require('./errors');
const { detectLanguage, languageFromCookie } = require('./messages');
const { User } = require('./db/sequelize');

const SECRET = process.env.JWT_SECRET || 'dev-secret-change-me';

// Определяет язык: сначала cookie lang (выбор в интерфейсе), иначе Accept-Language
const language = (req, res, next) => {
  req.lang = languageFromCookie(req.get('Cookie')) || detectLanguage(req.get('Accept-Language'));
  next();
};

// Кеш claims пользователя: роль и блокировка берутся из базы, а не только из токена
const claimsCache = new Map();
const CLAIMS_TTL_MS = 30000;
const SEEN_TTL_MS = 60000;

function clearUserCache(id) {
  if (id === undefined) claimsCache.clear();
  else claimsCache.delete(id);
}

// ЛР 9, пункт 3: Authentication middleware. Порядок действий:
//   1. берет токен из заголовка Authorization: Bearer <token>; нет заголовка или токена -> 401
//   2. jwt.verify проверяет подпись и срок действия; подделанный или просроченный токен -> 401
//   3. кладет данные пользователя в req.user (роль и блокировка берутся из базы, а не только из токена,
//      поэтому смена роли или блокировка действует сразу, а не после истечения токена)
// Проверяет JWT, затем подставляет актуальные роль и блокировку из базы; заблокированным отвечает 403
const auth = async (req, res, next) => {
  try {
    const [type, token] = (req.get('Authorization') || '').split(' ');
    if (type !== 'Bearer' || !token) throw new AppError(401, 'auth.header');
    let claims;
    try {
      claims = jwt.verify(token, SECRET);
    } catch (e) {
      throw new AppError(401, 'auth.token');
    }
    // Короткий pending-токен второго шага 2FA не открывает обычные маршруты
    if (claims.pending2fa) throw new AppError(401, 'auth.token');

    let cached = claimsCache.get(claims.id);
    if (!cached || Date.now() - cached.at >= CLAIMS_TTL_MS) {
      const user = await User.findByPk(claims.id, {
        attributes: ['id', 'name', 'email', 'role', 'avatarUrl', 'provider', 'showPurchases', 'isBlocked', 'sellerVerified', 'lastSeenAt']
      });
      if (!user) throw new AppError(401, 'auth.token');
      cached = { at: Date.now(), user: user.toJSON() };
      claimsCache.set(claims.id, cached);
    }

    if (cached.user.isBlocked) throw new AppError(403, 'auth.blocked');
    req.user = { ...claims, ...cached.user };

    // lastSeenAt обновляем не чаще раза в минуту на пользователя
    const lastSeen = cached.user.lastSeenAt ? new Date(cached.user.lastSeenAt).getTime() : 0;
    if (Date.now() - lastSeen > SEEN_TTL_MS) {
      cached.user.lastSeenAt = new Date();
      User.update({ lastSeenAt: cached.user.lastSeenAt }, { where: { id: claims.id } }).catch(() => {});
    }
    next();
  } catch (e) {
    next(e);
  }
};

// ЛР 9, пункт 4: Authorization middleware. Работает после auth и сверяет req.user.role со списком разрешенных ролей.
// Пример: authorize('admin') пропускает администратора, а customer получает 403 Forbidden.
// Пропускает только пользователей с указанными ролями, иначе 403
const authorize = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role)) throw new AppError(403, 'auth.forbidden');
  next();
};

// Маршрут только для администратора
const adminOnly = [auth, authorize('admin')];

// Создает ограничитель частоты запросов; при превышении отдает бизнес-ошибку 429. В тестовом режиме не применяется, чтобы test:api не упирался в лимит.
// skipMethods позволяет не считать безопасные чтения: обычный просмотр страниц не должен исчерпывать лимит и ломать корзину ошибкой 429.
const createLimiter = ({ windowMs, max, skipMethods = [] }) => rateLimit({
  windowMs,
  max,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => process.env.NODE_ENV === 'test' || skipMethods.includes(req.method),
  handler: (req, res, next) => next(new AppError(429, 'http.429'))
});

// Проверяет, что id является положительным целым числом
const intId = (value) => {
  const id = Number(value);
  if (!Number.isInteger(id) || id < 1) throw new AppError(400, 'err.idInt');
  return id;
};

module.exports = { SECRET, language, auth, authorize, adminOnly, createLimiter, intId, clearUserCache };
