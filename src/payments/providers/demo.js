const crypto = require('crypto');
const { AppError } = require('../../errors');

// Демо-провайдер для защиты проекта: исход подписи webhook известен из окружения или значения по умолчанию для разработки
function webhookSecret() {
  return process.env.PAYMENT_WEBHOOK_SECRET || process.env.DEMO_PAYMENT_SECRET || 'demo-webhook-secret';
}

function signPayload(rawBody, secret = webhookSecret()) {
  return crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
}

function verifyHmac(rawBody, signature, secret) {
  const body = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(String(rawBody ?? ''));
  const expected = Buffer.from(signPayload(body, secret));
  const given = Buffer.from(String(signature || ''));
  return expected.length === given.length && crypto.timingSafeEqual(expected, given);
}

function parseEvent(rawBody) {
  const data = JSON.parse(Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : String(rawBody ?? ''));
  const type = String(data.type || '');
  const failed = type.includes('failed') || String(data.status || '') === 'failed';
  return {
    eventId: String(data.id || data.eventId || ''),
    type,
    externalId: data.externalId || data.paymentExternalId || data.external_id || null,
    paymentId: data.paymentId || data.payment_id || null,
    status: failed ? 'failed' : 'succeeded'
  };
}

// simulate: succeeded по умолчанию, failed для кнопки симуляции отказа, pending для проверки webhook
const demo = {
  id: 'demo',
  mode: 'demo',
  enabled: true,
  async createPayment({ order, simulate }) {
    const outcome = simulate === 'failure' || simulate === 'failed'
      ? 'failed'
      : simulate === 'pending'
        ? 'pending'
        : 'succeeded';
    return {
      externalId: 'demo_' + order.id + '_' + crypto.randomBytes(6).toString('hex'),
      status: outcome
    };
  },
  verifyWebhook(rawBody, signature) {
    return verifyHmac(rawBody, signature, webhookSecret());
  },
  parseEvent
};

module.exports = { demo, webhookSecret, signPayload, verifyHmac, parseEvent };
