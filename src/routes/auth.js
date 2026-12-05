const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { User } = require('../db/sequelize');
const { AppError, wrap } = require('../errors');
const { auth, SECRET } = require('../middleware');

const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Регистрация; поле role из запроса игнорируется, новый пользователь всегда customer
router.post('/register', wrap(async (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password) throw new AppError(400, 'auth.registerFields');
  if (String(name).trim().length < 2) throw new AppError(400, 'auth.name');
  if (!emailRe.test(email)) throw new AppError(400, 'auth.email');
  if (String(password).length < 6) throw new AppError(400, 'auth.password');
  if (await User.findOne({ where: { email } })) throw new AppError(409, 'auth.emailTaken');

  const hash = await bcrypt.hash(password, 10);
  const user = await User.create({ name: String(name).trim(), email, password: hash, role: 'customer' });
  res.status(201).json({ id: user.id, name: user.name, email: user.email, role: user.role });
}));

// Вход; для неверного email и неверного пароля возвращается одно и то же сообщение
router.post('/login', wrap(async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) throw new AppError(400, 'auth.loginFields');
  const user = await User.findOne({ where: { email } });
  if (!user || !(await bcrypt.compare(password, user.password))) throw new AppError(401, 'auth.credentials');

  const info = { id: user.id, name: user.name, email: user.email, role: user.role };
  const token = jwt.sign(info, SECRET, { expiresIn: '1h' });
  res.json({ token, user: info });
}));

// Профиль текущего пользователя
router.get('/profile', auth, wrap(async (req, res) => {
  const user = await User.findByPk(req.user.id, { attributes: ['id', 'name', 'email', 'role', 'createdAt'] });
  if (!user) throw new AppError(404, 'auth.userNotFound');
  res.json(user);
}));

// Создает учетную запись администратора при запуске сервера, если ее еще нет
router.seedAdmin = async () => {
  const email = process.env.ADMIN_EMAIL || 'admin@shop.kz';
  if (await User.findOne({ where: { email } })) return;
  const password = await bcrypt.hash(process.env.ADMIN_PASSWORD || 'Admin123!', 10);
  await User.create({ name: 'Administrator', email, password, role: 'admin' });
};

module.exports = router;
