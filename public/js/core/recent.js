// Недавно просмотренные товары хранятся локально для всех посетителей
const KEY = 'recentViewed';
const MAX_ITEMS = 10;

function getRecent() {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'string') : [];
  } catch (e) {
    return [];
  }
}

function recordView(productId) {
  if (!productId) return;
  const id = String(productId);
  const next = [id, ...getRecent().filter((x) => x !== id)].slice(0, MAX_ITEMS);
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch (e) { /* localStorage может быть недоступен, история не критична */ }
}

export { getRecent, recordView };
