const mainRouter = require('express').Router();
const webhookRouter = require('express').Router();
const express = require('express');
const { pool } = require('../db/mysql');
const { AppError, wrap } = require('../errors');
const { auth, intId } = require('../middleware');
const { getProvider, providerList } = require('../payments/providers/index');
const { changeOrderStatus } = require('../services/orderStatus');
const { withItems } = require('./orders');

function paymentView(row) {
  if (!row) return null;
  return {
    id: row.id,
    orderId: row.order_id,
    order_id: row.order_id,
    provider: row.provider,
    status: row.status,
    amount: Number(row.amount),
    currency: row.currency,
    externalId: row.external_id,
    external_id: row.external_id,
    idempotencyKey: row.idempotency_key,
    created_at: row.created_at
  };
}

async function findPaymentByKey(key) {
  const [rows] = await pool.query('SELECT * FROM payments WHERE idempotency_key = ?', [key]);
  return rows[0] || null;
}

async function findPaymentByExternal(externalId) {
  if (!externalId) return null;
  const [rows] = await pool.query('SELECT * FROM payments WHERE external_id = ? ORDER BY id DESC LIMIT 1', [String(externalId)]);
  return rows[0] || null;
}

async function loadOrderForUser(orderId, user) {
  const [rows] = await pool.query('SELECT * FROM orders WHERE id = ?', [orderId]);
  if (!rows.length || (user.role !== 'admin' && rows[0].user_id !== user.id)) throw new AppError(404, 'nf.order');
  return rows[0];
}

async function orderPayload(orderId) {
  const [rows] = await pool.query('SELECT * FROM orders WHERE id = ?', [orderId]);
  return rows.length ? (await withItems(rows))[0] : null;
}

async function storedResult(payment) {
  const order = await orderPayload(payment.order_id);
  return { payment: paymentView(payment), orderStatus: order?.status || null, order, replayed: true };
}

// Переводит платеж в оплачено и заказ new в paid через общий сервис статусов; повторная обработка не меняет заказ второй раз
async function markPaid(payment, actorId) {
  await pool.query(
    "UPDATE payments SET status = 'paid' WHERE id = ? AND status IN ('pending', 'failed')",
    [payment.id]
  );
  const order = await orderPayload(payment.order_id);
  if (order && order.status === 'new') {
    await changeOrderStatus({ orderId: payment.order_id, to: 'paid', actorId });
  }
}

mainRouter.get('/payments/providers', wrap(async (req, res) => {
  res.json(providerList());
}));

// Оплата заказа: ключ идемпотентности обязателен, повтор с тем же ключом возвращает сохраненный результат без второго списания
mainRouter.post('/orders/:id/pay', auth, wrap(async (req, res) => {
  const orderId = intId(req.params.id);
  const idempotencyKey = String(req.get('Idempotency-Key') || '').trim();
  if (!idempotencyKey || idempotencyKey.length < 8 || idempotencyKey.length > 100) {
    throw new AppError(400, 'payment.idempotencyRequired');
  }

  const existing = await findPaymentByKey(idempotencyKey);
  if (existing) {
    if (existing.order_id !== orderId) throw new AppError(409, 'payment.idempotencyConflict');
    return res.json(await storedResult(existing));
  }

  const order = await loadOrderForUser(orderId, req.user);
  const providerId = String(req.body?.provider || 'demo');
  const provider = getProvider(providerId);
  if (!provider || !provider.enabled) throw new AppError(503, 'payment.unavailable');

  if (order.status === 'paid') {
    const [rows] = await pool.query(
      "SELECT * FROM payments WHERE order_id = ? AND status = 'paid' ORDER BY id DESC LIMIT 1",
      [orderId]
    );
    if (rows.length) return res.json(await storedResult(rows[0]));
    throw new AppError(409, 'conflict.orderStatus');
  }
  if (order.status !== 'new') throw new AppError(409, 'conflict.orderStatus');

  let created;
  try {
    created = await provider.createPayment({ order, user: req.user, simulate: req.body?.simulate });
  } catch (e) {
    if (e instanceof AppError) throw e;
    throw new AppError(503, 'payment.unavailable');
  }

  let paymentId;
  try {
    const [inserted] = await pool.query(
      'INSERT INTO payments (order_id, provider, status, amount, idempotency_key, external_id) VALUES (?, ?, ?, ?, ?, ?)',
      [orderId, providerId, 'pending', order.total, idempotencyKey, created.externalId || null]
    );
    paymentId = inserted.insertId;
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') {
      const winner = await findPaymentByKey(idempotencyKey);
      if (winner && winner.order_id === orderId) return res.json(await storedResult(winner));
      throw new AppError(409, 'payment.idempotencyConflict');
    }
    throw e;
  }

  let payment = (await pool.query('SELECT * FROM payments WHERE id = ?', [paymentId]))[0][0];
  if (created.status === 'succeeded') {
    await markPaid(payment, req.user.id);
    payment = (await pool.query('SELECT * FROM payments WHERE id = ?', [paymentId]))[0][0];
  } else if (created.status === 'failed') {
    await pool.query("UPDATE payments SET status = 'failed' WHERE id = ? AND status = 'pending'", [paymentId]);
    payment = (await pool.query('SELECT * FROM payments WHERE id = ?', [paymentId]))[0][0];
  }

  const freshOrder = await orderPayload(orderId);
  res.status(201).json({ payment: paymentView(payment), orderStatus: freshOrder?.status || null, order: freshOrder, replayed: false });
}));

// Webhook получает сырое тело до express.json, иначе проверка подписи HMAC невозможна
webhookRouter.use(express.raw({ type: '*/*', limit: '100kb' }));
webhookRouter.post('/:provider', wrap(async (req, res) => {
  const provider = getProvider(String(req.params.provider || ''));
  if (!provider) throw new AppError(404, 'nf.payment');
  const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from(String(req.body ?? ''));
  const signature = req.get('x-signature') || req.get('x-payment-signature') || '';
  if (!provider.verifyWebhook(rawBody, signature)) throw new AppError(401, 'payment.signature');

  let event;
  try {
    event = provider.parseEvent(rawBody);
  } catch (e) {
    throw new AppError(400, 'err.badFormat');
  }
  if (!event.eventId) throw new AppError(400, 'err.badFormat');

  let payment = null;
  if (event.paymentId) {
    const [rows] = await pool.query('SELECT * FROM payments WHERE id = ?', [Number(event.paymentId)]);
    payment = rows[0] || null;
  }
  if (!payment) payment = await findPaymentByExternal(event.externalId);
  if (!payment) throw new AppError(404, 'nf.payment');
  if (payment.provider !== provider.id) throw new AppError(400, 'err.badFormat');

  let eventId;
  try {
    const [inserted] = await pool.query(
      'INSERT INTO payment_events (provider, provider_event_id, payment_id, payload) VALUES (?, ?, ?, ?)',
      [provider.id, event.eventId, payment.id, rawBody.toString('utf8')]
    );
    eventId = inserted.insertId;
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') {
      const [events] = await pool.query(
        'SELECT * FROM payment_events WHERE provider = ? AND provider_event_id = ?',
        [provider.id, event.eventId]
      );
      const existingPaymentId = events[0]?.payment_id;
      const [rows] = existingPaymentId
        ? await pool.query('SELECT * FROM payments WHERE id = ?', [existingPaymentId])
        : [[]];
      return res.json({ ok: true, duplicate: true, payment: paymentView(rows[0] || payment), orderStatus: (await orderPayload(payment.order_id))?.status || null });
    }
    throw e;
  }

  if (event.status === 'succeeded') {
    await markPaid(payment, null);
  } else {
    await pool.query("UPDATE payments SET status = 'failed' WHERE id = ? AND status = 'pending'", [payment.id]);
  }
  await pool.query('UPDATE payment_events SET processed_at = NOW() WHERE id = ?', [eventId]);

  const [fresh] = await pool.query('SELECT * FROM payments WHERE id = ?', [payment.id]);
  const order = await orderPayload(payment.order_id);
  res.json({ ok: true, duplicate: false, payment: paymentView(fresh[0] || payment), orderStatus: order?.status || null, order });
}));

module.exports = { mainRouter, webhookRouter };
