import { state, clearSession } from './state.js';
import { t, getLang } from './i18n.js';
import { toast } from './toast.js';

// Типизированная ошибка API с кодом и деталями с сервера
class ApiError extends Error {
  constructor(status, message, details) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

const pendingListeners = new Set();
let pendingCount = 0;
let slowCount = 0;

function emitPending() {
  pendingListeners.forEach((fn) => fn(pendingCount, slowCount));
}

// Подписка на счетчик активных запросов: для полосы прогресса и баннера медленной сети
function onPendingChange(fn) {
  pendingListeners.add(fn);
  return () => pendingListeners.delete(fn);
}

function toastError(err) {
  const status = err?.status ? `${err.status} ` : '';
  const details = Array.isArray(err?.details) && err.details.length ? ': ' + err.details.join('; ') : '';
  toast(`${status}${err?.message || t('net.failed')}${details}`);
}

// Запрос к API: токен и язык в заголовках, таймаут 15 секунд; FormData отправляется как есть, при 401 сбрасываем сессию
async function api(path, method = 'GET', body, opts = {}) {
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  const headers = { 'Accept-Language': getLang() };
  if (!isFormData) headers['Content-Type'] = 'application/json';
  if (state.token && !opts.anonymous) headers.Authorization = 'Bearer ' + state.token;
  if (opts.idempotencyKey) headers['Idempotency-Key'] = String(opts.idempotencyKey);
  if (opts.headers) Object.assign(headers, opts.headers);

  pendingCount += 1;
  emitPending();
  let slow = false;
  const slowTimer = setTimeout(() => { slow = true; slowCount += 1; emitPending(); }, 3000);
  const controller = new AbortController();
  let timedOut = false;
  const timeoutTimer = setTimeout(() => { timedOut = true; controller.abort(); }, 15000);

  try {
    const r = await fetch('/api' + path, { method, headers, body: body ? (isFormData ? body : JSON.stringify(body)) : undefined, signal: controller.signal });
    const data = r.status === 204 ? null : await r.json().catch(() => null);
    if (opts.raw) return { status: r.status, data };
    if (!r.ok) {
      const message = (data && data.message) || r.statusText || t('net.failed');
      if (r.status === 401 && state.token && path !== '/login') {
        clearSession();
        toast(t('acc.expired'));
      }
      throw new ApiError(r.status, message, data?.details);
    }
    return data;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (timedOut) throw new ApiError(0, t('net.timeout'));
    throw new ApiError(0, t('net.failed'));
  } finally {
    clearTimeout(slowTimer);
    clearTimeout(timeoutTimer);
    if (slow) { slowCount -= 1; }
    pendingCount -= 1;
    emitPending();
  }
}

export { api, ApiError, onPendingChange, toastError };
