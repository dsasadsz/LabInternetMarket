const router = require('express').Router();
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { User, Customer, Profile, Review } = require('../db/sequelize');
const { pool } = require('../db/mysql');
const { AppError, wrap } = require('../errors');
const { auth, SECRET, clearUserCache, intId } = require('../middleware');
const { createAccount } = require('../services/accounts');
const { avatarUpload, saveAvatar, deleteUpload } = require('../upload');
const { sellerRating } = require('../services/ratings');
const { SOCIAL_IDS, demoSocialEnabled, providerList } = require('../auth/providers');
const Product = require('../models/product');
const { authenticator } = require('otplib');
const QRCode = require('qrcode');

authenticator.options = { window: 1 };

const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const phoneRe = /^\+[1-9]\d{7,14}$/;

function signToken(user) {
  const info = { id: user.id, name: user.name, email: user.email, role: user.role };
  return { token: jwt.sign(info, SECRET, { expiresIn: '1h' }), user: info };
}

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    avatarUrl: user.avatarUrl || null,
    provider: user.provider,
    phone: user.phone || null,
    showPurchases: Boolean(user.showPurchases),
    sellerVerified: Boolean(user.sellerVerified),
    totpEnabled: Boolean(user.totpEnabled),
    createdAt: user.createdAt
  };
}

// Временная блокировка входит после нескольких неверных попыток; в тестовом режиме отключена, чтобы сценарии не упирались в лимит
function lockoutEnabled() {
  return process.env.NODE_ENV !== 'test';
}

function lockoutThreshold() {
  const parsed = parseInt(process.env.LOGIN_LOCKOUT_THRESHOLD, 10);
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : 5;
}

function lockoutMinutes() {
  const parsed = parseInt(process.env.LOGIN_LOCKOUT_MINUTES, 10);
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : 15;
}

function supportEmail() {
  return process.env.SUPPORT_EMAIL || 'admin@777.com';
}

async function assertNotLocked(user) {
  if (!lockoutEnabled() || !user.lockedUntil) return;
  if (new Date(user.lockedUntil).getTime() > Date.now()) {
    throw new AppError(423, 'auth.locked', undefined, { email: supportEmail() });
  }
}

async function noteFailedLogin(user) {
  if (!lockoutEnabled()) return;
  const count = (Number(user.failedLoginCount) || 0) + 1;
  if (count >= lockoutThreshold()) {
    const lockedUntil = new Date(Date.now() + lockoutMinutes() * 60000);
    await user.update({ failedLoginCount: 0, lockedUntil });
  } else {
    await user.update({ failedLoginCount: count });
  }
  clearUserCache(user.id);
}

async function resetLoginFailures(user) {
  if (!user.failedLoginCount && !user.lockedUntil) return;
  await user.update({ failedLoginCount: 0, lockedUntil: null });
  clearUserCache(user.id);
}

// Секрет TOTP хранится только в зашифрованном виде; ключ выводится из окружения
function totpKey() {
  return crypto.createHash('sha256').update(process.env.TOTP_ENCRYPTION_KEY || process.env.JWT_SECRET || 'dev-secret-change-me').digest();
}

function encryptTotpSecret(plain) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', totpKey(), iv);
  const data = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]);
  return [iv.toString('hex'), cipher.getAuthTag().toString('hex'), data.toString('hex')].join(':');
}

function decryptTotpSecret(stored) {
  const [ivHex, tagHex, dataHex] = String(stored || '').split(':');
  if (!ivHex || !tagHex || !dataHex) return null;
  const decipher = crypto.createDecipheriv('aes-256-gcm', totpKey(), Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  return Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()]).toString('utf8');
}

function hashRecoveryCode(code) {
  return crypto.createHash('sha256').update(String(code).toUpperCase().replace(/[^A-Z0-9]/g, '')).digest('hex');
}

function generateRecoveryCodes() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const pickGroup = () => Array.from({ length: 4 }, () => alphabet[crypto.randomInt(alphabet.length)]).join('');
  return Array.from({ length: 8 }, () => pickGroup() + '-' + pickGroup());
}

async function verifyTotpOrRecovery(user, rawCode) {
  const code = String(rawCode || '').trim();
  if (!code) return false;
  let hashes = [];
  try { hashes = JSON.parse(user.recoveryCodes || '[]'); } catch (e) { hashes = []; }
  const recoveryIndex = hashes.indexOf(hashRecoveryCode(code));
  if (recoveryIndex >= 0) {
    hashes.splice(recoveryIndex, 1);
    await user.update({ recoveryCodes: JSON.stringify(hashes) });
    return true;
  }
  const secret = user.totpSecret ? decryptTotpSecret(user.totpSecret) : null;
  if (!secret) return false;
  try {
    const delta = authenticator.check(code.replace(/\s/g, ''), secret);
    return delta !== false && delta !== null && delta !== undefined;
  } catch (e) {
    return false;
  }
}

// ЛР 9, пункт 1: POST /api/register. Шаги: проверка обязательных полей (400), формата email (400),
// проверка, что email не занят (409), хэширование пароля bcrypt (пароль в открытом виде не хранится),
// сохранение пользователя в MySQL через Sequelize и ответ 201 с JSON без пароля.
// Защита от повышения прав: клиент может выбрать только customer или seller, значение admin игнорируется и
// становится customer; администратор создается только на сервере функцией seedAdmin из ADMIN_EMAIL и ADMIN_PASSWORD.
// Регистрация: роль принимается только customer или seller, все остальное становится customer
router.post('/register', wrap(async (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password) throw new AppError(400, 'auth.registerFields');
  if (String(name).trim().length < 2) throw new AppError(400, 'auth.name');
  if (!emailRe.test(email)) throw new AppError(400, 'auth.email');
  if (String(password).length < 6) throw new AppError(400, 'auth.password');
  if (await User.findOne({ where: { email } })) throw new AppError(409, 'auth.emailTaken');

  const role = req.body.role === 'seller' ? 'seller' : 'customer';
  const hash = await bcrypt.hash(password, 10);
  const { user } = await createAccount({ name: String(name).trim(), email, password: hash, role });
  res.status(201).json({ id: user.id, name: user.name, email: user.email, role: user.role });
}));

// ЛР 9, пункт 2: POST /api/login. Ищет пользователя по email, сверяет пароль через bcrypt.compare и при успехе
// выпускает JWT (signToken: id, name, email, role, срок 1 час, подпись секретом JWT_SECRET). Неверный email и неверный
// пароль дают один и тот же ответ 401, чтобы нельзя было узнать, зарегистрирован ли email.
// Вход: блокировка по числу неверных попыток проверяется до сверки пароля; для неверного email и пароля одно сообщение 401
router.post('/login', wrap(async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) throw new AppError(400, 'auth.loginFields');
  const user = await User.findOne({ where: { email } });
  if (!user) throw new AppError(401, 'auth.credentials');
  await assertNotLocked(user);
  if (!user.password || !(await bcrypt.compare(password, user.password))) {
    await noteFailedLogin(user);
    throw new AppError(401, 'auth.credentials');
  }
  if (user.isBlocked) throw new AppError(403, 'auth.blocked');
  await resetLoginFailures(user);

  if (user.totpEnabled) {
    const pendingToken = jwt.sign({ id: user.id, email: user.email, pending2fa: true }, SECRET, { expiresIn: '5m' });
    return res.json({ requires2fa: true, pendingToken, user: { id: user.id, email: user.email } });
  }
  res.json(signToken(user));
}));

// Второй шаг входа с 2FA: короткий pending-токен обменивается на полноценный JWT после верного кода
router.post('/login/2fa', wrap(async (req, res) => {
  const pendingToken = String(req.body.pendingToken || req.body.token || '');
  if (!pendingToken) throw new AppError(401, 'auth.token');
  let claims;
  try {
    claims = jwt.verify(pendingToken, SECRET);
  } catch (e) {
    throw new AppError(401, 'auth.token');
  }
  if (!claims.pending2fa || !claims.id) throw new AppError(401, 'auth.token');
  const user = await User.findByPk(claims.id);
  if (!user || !user.totpEnabled) throw new AppError(401, 'auth.token');
  await assertNotLocked(user);
  if (user.isBlocked) throw new AppError(403, 'auth.blocked');
  if (!(await verifyTotpOrRecovery(user, req.body.code))) {
    await noteFailedLogin(user);
    throw new AppError(401, 'auth.code');
  }
  await resetLoginFailures(user);
  res.json(signToken(user));
}));

// Настройка 2FA: секрет шифруется сразу, включается только после подтверждения кодом
router.post('/me/2fa/setup', auth, wrap(async (req, res) => {
  const user = await User.findByPk(req.user.id);
  if (!user) throw new AppError(404, 'auth.userNotFound');
  if (user.totpEnabled) throw new AppError(409, 'auth.2faState');
  const secret = authenticator.generateSecret();
  const account = user.email || user.name;
  const otpauthUri = authenticator.keyuri(account, 'TechMarket', secret);
  const qrDataUrl = await QRCode.toDataURL(otpauthUri, { margin: 1, width: 220 });
  await user.update({ totpSecret: encryptTotpSecret(secret), recoveryCodes: null });
  clearUserCache(user.id);
  res.json({ secret, otpauthUri, qrDataUrl });
}));

router.post('/me/2fa/enable', auth, wrap(async (req, res) => {
  const user = await User.findByPk(req.user.id);
  if (!user) throw new AppError(404, 'auth.userNotFound');
  if (user.totpEnabled) throw new AppError(409, 'auth.2faState');
  if (!user.totpSecret) throw new AppError(400, 'auth.2faState');
  if (!(await verifyTotpOrRecovery(user, req.body.code))) {
    await noteFailedLogin(user);
    throw new AppError(401, 'auth.code');
  }
  const recoveryCodes = generateRecoveryCodes();
  await user.update({ totpEnabled: true, recoveryCodes: JSON.stringify(recoveryCodes.map(hashRecoveryCode)) });
  await resetLoginFailures(user);
  clearUserCache(user.id);
  res.json({ enabled: true, recoveryCodes });
}));

router.post('/me/2fa/disable', auth, wrap(async (req, res) => {
  const user = await User.findByPk(req.user.id);
  if (!user) throw new AppError(404, 'auth.userNotFound');
  if (!user.totpEnabled) throw new AppError(400, 'auth.2faState');
  if (!(await verifyTotpOrRecovery(user, req.body.code))) {
    await noteFailedLogin(user);
    throw new AppError(401, 'auth.code');
  }
  await user.update({ totpEnabled: false, totpSecret: null, recoveryCodes: null });
  await resetLoginFailures(user);
  clearUserCache(user.id);
  res.json({ enabled: false });
}));

// Список провайдеров входа и их режим для интерфейса
router.get('/auth/providers', (req, res) => {
  res.json(providerList());
});

function cleanDisplayName(name, fallback) {
  const cleaned = String(name || '').trim().slice(0, 50);
  if (cleaned.length >= 2) return cleaned;
  const prefix = String(fallback || '').split('@')[0].replace(/[^\p{L}\p{N} ]/gu, ' ').trim();
  return prefix.length >= 2 ? prefix.slice(0, 50) : 'User';
}

// Демо-вход через соцсети: настоящий OAuth подключается в src/auth/providers, аккаунты здесь не сливаются
router.post('/auth/social', wrap(async (req, res) => {
  if (!demoSocialEnabled()) throw new AppError(404, 'auth.provider');
  const provider = String(req.body.provider || '');
  if (!SOCIAL_IDS.includes(provider)) throw new AppError(400, 'auth.provider');
  const email = String(req.body.email || '').trim().toLowerCase();
  if (!emailRe.test(email)) throw new AppError(400, 'auth.email');

  const adminEmail = String(process.env.ADMIN_EMAIL || 'admin@shop.kz').toLowerCase();
  if (email === adminEmail) throw new AppError(409, 'auth.provider');

  const existing = await User.findOne({ where: { provider, providerId: email } });
  if (existing) {
    if (existing.isBlocked) throw new AppError(403, 'auth.blocked');
    return res.json(signToken(existing));
  }
  if (await User.findOne({ where: { email } })) throw new AppError(409, 'auth.provider');

  const { user } = await createAccount({
    name: cleanDisplayName(req.body.name, email),
    email,
    password: null,
    role: 'customer',
    provider,
    providerId: email
  });
  return res.json(signToken(user));
}));

// Коды входа по телефону хранятся только хешем, в демо действует фиксированный код 123456
const phoneCodes = new Map();
const PHONE_CODE_TTL_MS = 5 * 60000;
const PHONE_RESEND_MS = 60000;

function hashCode(code) {
  return crypto.createHash('sha256').update(String(code)).digest('hex');
}

router.post('/auth/phone/request', wrap(async (req, res) => {
  if (!demoSocialEnabled()) throw new AppError(404, 'auth.provider');
  const phone = String(req.body.phone || '').trim();
  if (!phoneRe.test(phone)) throw new AppError(400, 'auth.phone');
  const now = Date.now();
  const existing = phoneCodes.get(phone);
  if (existing && now - existing.sentAt < PHONE_RESEND_MS) throw new AppError(429, 'http.429');
  const code = '123456';
  phoneCodes.set(phone, { hash: hashCode(code), expiresAt: now + PHONE_CODE_TTL_MS, attempts: 0, sentAt: now });
  res.json({ sent: true, demoCode: code });
}));

router.post('/auth/phone/verify', wrap(async (req, res) => {
  if (!demoSocialEnabled()) throw new AppError(404, 'auth.provider');
  const phone = String(req.body.phone || '').trim();
  if (!phoneRe.test(phone)) throw new AppError(400, 'auth.phone');
  const record = phoneCodes.get(phone);
  if (!record || Date.now() > record.expiresAt || record.attempts >= 5) throw new AppError(400, 'auth.code');
  const expected = Buffer.from(record.hash, 'hex');
  const given = Buffer.from(hashCode(String(req.body.code || '')), 'hex');
  if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) {
    record.attempts += 1;
    throw new AppError(400, 'auth.code');
  }
  phoneCodes.delete(phone);

  let user = await User.findOne({ where: { phone } });
  if (user) {
    if (user.isBlocked) throw new AppError(403, 'auth.blocked');
    return res.json(signToken(user));
  }
  const created = await createAccount({
    name: cleanDisplayName(req.body.name, ''),
    email: null,
    password: null,
    role: 'customer',
    provider: 'phone',
    providerId: phone,
    phone
  });
  user = created.user;
  return res.json(signToken(user));
}));

// Публичный профиль: только безопасные поля, покупки видны лишь если пользователь их не скрыл, админ и заблокированные показаны минимально
router.get('/users/:id/public', wrap(async (req, res) => {
  const user = await User.findByPk(intId(req.params.id));
  if (!user) throw new AppError(404, 'auth.userNotFound');
  const base = {
    id: user.id,
    name: user.name,
    avatarUrl: user.avatarUrl || null,
    role: user.role,
    joinedAt: user.createdAt
  };
  if (user.role === 'admin' || user.isBlocked) return res.json(base);

  const body = { ...base };
  if (user.role === 'seller') {
    const [ratings] = [...(await sellerRating([user.id])).values()];
    body.seller = {
      ratingAvg: ratings?.ratingAvg ?? null,
      ratingCount: ratings?.ratingCount || 0,
      verified: Boolean(user.sellerVerified),
      productCount: await Product.countDocuments({ sellerId: user.id, status: 'active' })
    };
  }

  const customer = await Customer.findOne({ where: { userId: user.id }, attributes: ['id'] });
  let reviews = [];
  if (customer) {
    const rows = await Review.findAll({ where: { customerId: customer.id }, order: [['id', 'DESC']], limit: 20 });
    const productIds = [...new Set(rows.map((r) => r.productId))];
    const products = productIds.length ? await Product.find({ _id: { $in: productIds } }).select('name') : [];
    const titleById = new Map(products.map((p) => [String(p._id), p.name]));
    reviews = rows.map((r) => ({
      id: r.id,
      rating: r.rating,
      text: r.text,
      createdAt: r.createdAt,
      productId: r.productId,
      sellerId: r.sellerId,
      productTitle: titleById.get(String(r.productId)) || null
    }));
  }
  body.reviews = reviews;

  if (user.showPurchases) {
    const [rows] = await pool.query(
      `SELECT oi.product_id, oi.title, o.created_at AS boughtAt FROM order_items oi
       JOIN orders o ON o.id = oi.order_id WHERE o.user_id = ? ORDER BY o.created_at DESC, oi.id DESC LIMIT 50`,
      [user.id]
    );
    const seen = new Set();
    body.purchases = [];
    for (const row of rows) {
      if (seen.has(row.product_id)) continue;
      seen.add(row.product_id);
      let title = row.title;
      try { title = JSON.parse(row.title); } catch (e) { /* заголовок уже строка */ }
      body.purchases.push({ productId: row.product_id, title, boughtAt: row.boughtAt });
      if (body.purchases.length >= 20) break;
    }
  }
  return res.json(body);
}));

// ЛР 9, маршрут GET /api/profile: доступен любому вошедшему пользователю; без токена 401, с токеном customer 200
// Профиль текущего пользователя, совместимый с лабораторной работой 9
router.get('/profile', auth, wrap(async (req, res) => {
  const user = await User.findByPk(req.user.id, { attributes: ['id', 'name', 'email', 'role', 'createdAt'] });
  if (!user) throw new AppError(404, 'auth.userNotFound');
  res.json(user);
}));

// Полные данные текущего пользователя: карточка, профиль доставки и статистика продавца
router.get('/me', auth, wrap(async (req, res) => {
  const user = await User.findByPk(req.user.id);
  if (!user) throw new AppError(404, 'auth.userNotFound');
  const customer = await Customer.findOne({ where: { userId: user.id }, include: Profile });
  const profile = customer?.profile || null;
  const body = {
    user: publicUser(user),
    profile: profile ? { phone: profile.phone, city: profile.city, address: profile.address } : null,
    profileComplete: Boolean(profile?.phone && profile.city && profile.address)
  };
  if (user.role === 'seller') {
    const [ratings] = [...(await sellerRating([user.id])).values()];
    body.seller = {
      ratingAvg: ratings?.ratingAvg ?? null,
      ratingCount: ratings?.ratingCount || 0,
      productCount: await Product.countDocuments({ sellerId: user.id })
    };
  }
  res.json(body);
}));

// Изменение имени или видимости покупок; при смене имени возвращаем свежий токен
router.patch('/me', auth, wrap(async (req, res) => {
  const user = await User.findByPk(req.user.id);
  if (!user) throw new AppError(404, 'auth.userNotFound');
  const updates = {};
  let claimsChanged = false;
  if (req.body.name !== undefined) {
    const name = String(req.body.name).trim();
    if (name.length < 2) throw new AppError(400, 'auth.name');
    if (name !== user.name) { updates.name = name; claimsChanged = true; }
  }
  if (req.body.showPurchases !== undefined) {
    if (typeof req.body.showPurchases !== 'boolean') throw new AppError(422, 'err.validation', ['v.type']);
    updates.showPurchases = req.body.showPurchases;
  }
  if (Object.keys(updates).length) await user.update(updates);
  clearUserCache(user.id);
  const body = { user: publicUser(user) };
  if (claimsChanged) body.token = signToken(user).token;
  res.json(body);
}));

// Профиль доставки для оформления заказов: телефон в E.164 после плюса, город и адрес заданной длины
router.put('/me/profile', auth, wrap(async (req, res) => {
  const { phone, city, address } = req.body;
  const errors = [];
  if (!phoneRe.test(String(phone || '')) || String(phone).replace('+', '').length < 10 || String(phone).replace('+', '').length > 15) errors.push('v.profile.phone');
  if (!city || String(city).trim().length < 2 || String(city).trim().length > 80) errors.push('v.profile.city');
  if (!address || String(address).trim().length < 5 || String(address).trim().length > 200) errors.push('v.profile.address');
  if (errors.length) throw new AppError(422, 'err.validation', errors);

  const user = await User.findByPk(req.user.id);
  if (!user) throw new AppError(404, 'auth.userNotFound');
  let customer = await Customer.findOne({ where: { userId: user.id }, include: Profile });
  if (!customer) {
    customer = await Customer.create({ userId: user.id, name: user.name, email: user.email }, { include: Profile });
    if (!customer.profile) await customer.createProfile({});
    customer = await Customer.findByPk(customer.id, { include: Profile });
  }
  if (!customer.profile) await customer.createProfile({});
  await customer.profile.update({ phone: String(phone), city: String(city).trim(), address: String(address).trim() });
  res.json({ phone: customer.profile.phone, city: customer.profile.city, address: customer.profile.address, profileComplete: true });
}));

// Загрузка аватара: старый файл удаляется только после успешной записи нового
router.post('/me/avatar', auth, avatarUpload.single('avatar'), wrap(async (req, res) => {
  if (!req.file) throw new AppError(400, 'upload.type');
  const user = await User.findByPk(req.user.id);
  if (!user) throw new AppError(404, 'auth.userNotFound');
  const oldUrl = user.avatarUrl;
  const avatarUrl = await saveAvatar(req.file);
  await user.update({ avatarUrl });
  clearUserCache(user.id);
  await deleteUpload(oldUrl, 'avatars');
  res.json({ user: publicUser(user), avatarUrl });
}));

router.delete('/me/avatar', auth, wrap(async (req, res) => {
  const user = await User.findByPk(req.user.id);
  if (!user) throw new AppError(404, 'auth.userNotFound');
  const oldUrl = user.avatarUrl;
  await user.update({ avatarUrl: null });
  clearUserCache(user.id);
  await deleteUpload(oldUrl, 'avatars');
  res.json({ user: publicUser(user), avatarUrl: null });
}));

// Создает учетную запись администратора при запуске сервера, если ее еще нет; возвращает пользователя для сида товаров
router.seedAdmin = async () => {
  const email = process.env.ADMIN_EMAIL || 'admin@shop.kz';
  const existing = await User.findOne({ where: { email } });
  if (existing) return existing;
  const password = await bcrypt.hash(process.env.ADMIN_PASSWORD || 'Admin123!', 10);
  const { user } = await createAccount({ name: 'Administrator', email, password, role: 'admin' });
  return user;
};

module.exports = router;
