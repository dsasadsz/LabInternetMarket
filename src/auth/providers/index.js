// Реестр провайдеров входа: demo-режим работает без ключей провайдеров, настоящий OAuth подключается здесь же по env
const SOCIAL_IDS = ['google', 'vk', 'facebook', 'yandex', 'mailru', 'apple'];

function demoSocialEnabled() {
  if (process.env.DEMO_SOCIAL !== undefined && process.env.DEMO_SOCIAL !== '') return process.env.DEMO_SOCIAL === 'true';
  return process.env.NODE_ENV !== 'production';
}

function hasGoogleOAuth() {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

function providerList() {
  const demo = demoSocialEnabled();
  const providers = SOCIAL_IDS.map((id) => {
    if (id === 'google' && hasGoogleOAuth()) return { id, mode: 'oauth', enabled: true };
    return { id, mode: demo ? 'demo' : 'oauth', enabled: demo };
  });
  providers.push({ id: 'phone', mode: demo ? 'demo' : 'oauth', enabled: demo });
  return providers;
}

const providers = providerList().map((p) => ({
  ...p,
  start: undefined,
  callback: undefined
}));

module.exports = { SOCIAL_IDS, demoSocialEnabled, hasGoogleOAuth, providerList, providers };
