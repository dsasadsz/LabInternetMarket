// Маленькое наблюдаемое хранилище: сессия, счетчики для шапки и кеш данных списков
const listeners = new Set();

function readUser() {
  try {
    return JSON.parse(localStorage.getItem('user') || 'null');
  } catch (e) {
    return null;
  }
}

const state = {
  token: localStorage.getItem('token'),
  user: readUser(),
  profile: null,
  cartCount: 0,
  compare: [],
  favorites: [],
  supportUnread: 0,
  products: [],
  orders: [],
  customers: [],
  coupons: [],
  pendingProductId: null
};

function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function setState(patch) {
  Object.assign(state, patch);
  listeners.forEach((fn) => fn(state));
}

function setSession(token, user) {
  localStorage.setItem('token', token);
  localStorage.setItem('user', JSON.stringify(user));
  setState({ token, user, profile: null });
}

// Обновляет пользователя без смены токена и сразу перерисовывает шапку через подписку
function setUser(user) {
  if (user) localStorage.setItem('user', JSON.stringify(user));
  setState({ user });
}

function clearSession() {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  setState({ token: null, user: null, profile: null });
}

const isAdmin = () => state.user?.role === 'admin';

export { state, subscribe, setState, setSession, setUser, clearSession, isAdmin };
