const router = require('express').Router();
const { Op } = require('sequelize');
const { SupportMessage, User } = require('../db/sequelize');
const { AppError, wrap } = require('../errors');
const { auth, authorize, createLimiter, intId } = require('../middleware');

const adminOnly = [auth, authorize('admin')];
const sendLimiter = createLimiter({ windowMs: 60000, max: 10 });

function parseAfter(req) {
  const after = parseInt(req.query.after, 10);
  return Number.isInteger(after) && after > 0 ? after : 0;
}

function cleanText(req) {
  const text = String(req.body.text || '').trim();
  if (!text || text.length > 1000) throw new AppError(422, 'err.validation', ['support.text']);
  return text;
}

function plain(row) {
  const p = row.toJSON ? row.toJSON() : row;
  return {
    id: p.id,
    userId: p.userId,
    senderRole: p.senderRole,
    senderId: p.senderId,
    text: p.text,
    createdAt: p.createdAt,
    readAt: p.readAt
  };
}

async function markRead(userId, fromRole) {
  const count = await SupportMessage.count({ where: { userId, senderRole: fromRole, readAt: null } });
  if (count) {
    await SupportMessage.update({ readAt: new Date() }, { where: { userId, senderRole: fromRole, readAt: null } });
  }
  return count;
}

async function threadMessages(userId, after) {
  const where = { userId };
  if (after) where.id = { [Op.gt]: after };
  const rows = await SupportMessage.findAll({ where, order: [['id', 'ASC']] });
  return rows.map(plain);
}

// Тред текущего пользователя; сообщения администратора отмечаются прочитанными при выборке
router.get('/support/messages', auth, wrap(async (req, res) => {
  const unreadCount = await markRead(req.user.id, 'admin');
  res.json({ items: await threadMessages(req.user.id, parseAfter(req)), unreadCount });
}));

router.post('/support/messages', auth, sendLimiter, wrap(async (req, res) => {
  const text = cleanText(req);
  const message = await SupportMessage.create({
    userId: req.user.id,
    senderRole: 'user',
    senderId: req.user.id,
    text
  });
  res.status(201).json(plain(message));
}));

// Список тредов для администратора: последнее сообщение и непрочитанные от пользователей
router.get('/admin/support/threads', adminOnly, wrap(async (req, res) => {
  const all = await SupportMessage.findAll({ order: [['id', 'DESC']] });
  const byUser = new Map();
  for (const row of all) {
    const p = plain(row);
    if (!byUser.has(p.userId)) {
      byUser.set(p.userId, { userId: p.userId, lastMessage: p, unreadCount: 0 });
    }
    const thread = byUser.get(p.userId);
    if (p.senderRole === 'user' && !p.readAt) thread.unreadCount += 1;
  }
  const userIds = [...byUser.keys()];
  const users = userIds.length ? await User.findAll({ where: { id: userIds }, attributes: ['id', 'name', 'avatarUrl', 'email'] }) : [];
  const userById = new Map(users.map((u) => [u.id, { id: u.id, name: u.name, avatarUrl: u.avatarUrl || null, email: u.email || null }]));
  const threads = [...byUser.values()].map((t) => ({ ...t, user: userById.get(t.userId) || { id: t.userId, name: null, avatarUrl: null, email: null } }));
  res.json(threads);
}));

router.get('/admin/support/threads/:userId/messages', adminOnly, wrap(async (req, res) => {
  const userId = intId(req.params.userId);
  if (!(await User.findByPk(userId, { attributes: ['id'] }))) throw new AppError(404, 'auth.userNotFound');
  const unreadCount = await markRead(userId, 'user');
  res.json({ items: await threadMessages(userId, parseAfter(req)), unreadCount });
}));

router.post('/admin/support/threads/:userId/messages', adminOnly, wrap(async (req, res) => {
  const userId = intId(req.params.userId);
  if (!(await User.findByPk(userId, { attributes: ['id'] }))) throw new AppError(404, 'auth.userNotFound');
  const text = cleanText(req);
  const message = await SupportMessage.create({
    userId,
    senderRole: 'admin',
    senderId: req.user.id,
    text
  });
  res.status(201).json(plain(message));
}));

router.post('/admin/support/threads/:userId/read', adminOnly, wrap(async (req, res) => {
  const userId = intId(req.params.userId);
  await markRead(userId, 'user');
  res.json({ ok: true });
}));

module.exports = router;
