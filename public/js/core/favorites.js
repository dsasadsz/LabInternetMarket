import { api } from './api.js';
import { state, setState } from './state.js';

const GUEST_KEY = 'guestFavorites';

function getGuestFavorites() {
  try {
    const parsed = JSON.parse(localStorage.getItem(GUEST_KEY) || '[]');
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'string') : [];
  } catch (e) {
    return [];
  }
}

function saveGuestFavorites(ids) {
  localStorage.setItem(GUEST_KEY, JSON.stringify(ids));
  setState({ favorites: ids });
}

function isFavorite(productId) {
  return state.favorites.includes(String(productId));
}

async function refreshFavorites() {
  if (!state.token) {
    setState({ favorites: getGuestFavorites() });
    return state.favorites;
  }
  try {
    const rows = await api('/favorites');
    const ids = rows.map((r) => r.productId);
    setState({ favorites: ids });
    return ids;
  } catch (e) {
    return state.favorites;
  }
}

// Переключает избранное: гостям в localStorage, авторизованным на сервере; возвращает новое состояние
async function toggleFavorite(productId) {
  const id = String(productId);
  const currently = isFavorite(id);
  if (!state.token) {
    const ids = getGuestFavorites();
    const next = currently ? ids.filter((x) => x !== id) : [id, ...ids];
    saveGuestFavorites(next);
    return !currently;
  }
  if (currently) await api(`/favorites/${id}`, 'DELETE');
  else await api(`/favorites/${id}`, 'PUT', {});
  await refreshFavorites();
  return !currently;
}

// После входа гостевой список переносится на сервер, затем гостевая копия очищается
async function mergeGuestFavorites() {
  if (!state.token) return refreshFavorites();
  const guest = getGuestFavorites();
  for (const id of guest) {
    try {
      await api(`/favorites/${id}`, 'PUT', {});
    } catch (e) { /* позиция могла устареть, остальные переносим дальше */ }
  }
  if (guest.length) localStorage.removeItem(GUEST_KEY);
  return refreshFavorites();
}

export { getGuestFavorites, saveGuestFavorites, isFavorite, refreshFavorites, toggleFavorite, mergeGuestFavorites };
