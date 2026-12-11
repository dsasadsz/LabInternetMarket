import { api } from './api.js';
import { state, setState } from './state.js';

const GUEST_KEY = 'guestCart';
let lastServerCart = null;

function getGuestCart() {
  try {
    const parsed = JSON.parse(localStorage.getItem(GUEST_KEY) || '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (e) {
    return {};
  }
}

function guestCartCount(cart = getGuestCart()) {
  return Object.values(cart).reduce((sum, qty) => sum + (Number(qty) || 0), 0);
}

function saveGuestCart(cart) {
  localStorage.setItem(GUEST_KEY, JSON.stringify(cart));
  setState({ cartCount: guestCartCount(cart) });
}

async function refreshCartCount() {
  if (!state.token) {
    setState({ cartCount: guestCartCount() });
    return null;
  }
  try {
    lastServerCart = await api('/cart');
    setState({ cartCount: lastServerCart.count || 0 });
    return lastServerCart;
  } catch (e) {
    return null;
  }
}

function getLastServerCart() {
  return lastServerCart;
}

// Добавление в корзину: гостям в localStorage, авторизованным абсолютным количеством на сервер
async function addToCart(productId, quantity = 1, stock) {
  if (!state.token) {
    const cart = getGuestCart();
    let next = (Number(cart[productId]) || 0) + quantity;
    if (Number.isFinite(stock)) next = Math.min(next, stock);
    next = Math.min(next, 100);
    if (next > 0) cart[productId] = next;
    saveGuestCart(cart);
    return;
  }
  const cart = lastServerCart || await api('/cart');
  const current = cart.items.find((i) => i.productId === productId)?.quantity || 0;
  const next = Math.min(current + quantity, 100);
  lastServerCart = await api(`/cart/items/${productId}`, 'PUT', { quantity: next });
  setState({ cartCount: lastServerCart.count || 0 });
}

// После входа гостевая корзина сливается в серверную по одной позиции, ошибки по позициям пропускаются
async function mergeGuestCart() {
  if (!state.token) return refreshCartCount();
  const guest = getGuestCart();
  const entries = Object.entries(guest).filter(([, qty]) => Number(qty) > 0);
  if (!entries.length) return refreshCartCount();
  let cart = lastServerCart;
  try {
    cart = await api('/cart');
  } catch (e) {
    return refreshCartCount();
  }
  for (const [productId, qty] of entries) {
    const current = cart.items.find((i) => i.productId === productId)?.quantity || 0;
    try {
      cart = await api(`/cart/items/${productId}`, 'PUT', { quantity: Math.min(current + Number(qty), 100) });
    } catch (e) { /* позиция могла устареть, остальные переносим дальше */ }
  }
  lastServerCart = cart;
  localStorage.removeItem(GUEST_KEY);
  setState({ cartCount: cart?.count || 0 });
  return cart;
}

// Остаток времени резерва в формате минуты:секунды для обратного отсчета в корзине
function formatReservationTime(ms) {
  const totalSeconds = Math.max(0, Math.ceil(Number(ms) / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return String(minutes).padStart(2, '0') + ':' + String(seconds).padStart(2, '0');
}

export { getGuestCart, saveGuestCart, guestCartCount, refreshCartCount, getLastServerCart, addToCart, mergeGuestCart, formatReservationTime };
