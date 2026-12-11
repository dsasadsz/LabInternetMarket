const { AppError } = require('../../errors');
const { demo, verifyHmac, parseEvent } = require('./demo');

// Реестр платежных провайдеров по образцу реестра входа в src/auth/providers.
// Настоящие Kaspi и Stripe подключаются здесь же и включаются только при заданных ключах окружения.
function stubProvider(id, secretEnv) {
  return {
    id,
    mode: 'test',
    enabled: Boolean(process.env[secretEnv]),
    async createPayment() {
      throw new AppError(503, 'payment.unavailable');
    },
    verifyWebhook(rawBody, signature) {
      const secret = process.env[secretEnv];
      return Boolean(secret) && verifyHmac(rawBody, signature, secret);
    },
    parseEvent
  };
}

const providers = [
  demo,
  stubProvider('kaspi', 'KASPI_WEBHOOK_SECRET'),
  stubProvider('stripe', 'STRIPE_WEBHOOK_SECRET')
];

function getProvider(id) {
  return providers.find((p) => p.id === id) || null;
}

function providerList() {
  return providers.map((p) => ({ id: p.id, mode: p.mode, enabled: p.enabled }));
}

module.exports = { providers, getProvider, providerList };
