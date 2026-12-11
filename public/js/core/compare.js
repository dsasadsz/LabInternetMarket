import { state, setState } from './state.js';

const KEY = 'compareProducts';
const MAX_COMPARE = 4;

function readStored() {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) || '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((entry) => entry && typeof entry.id === 'string')
      .slice(0, MAX_COMPARE)
      .map((entry) => ({ id: entry.id, category: entry.category || null }));
  } catch (e) {
    return [];
  }
}

function save(entries) {
  const clean = entries.slice(0, MAX_COMPARE);
  try {
    localStorage.setItem(KEY, JSON.stringify(clean));
  } catch (e) { /* список сравнения не критичен */ }
  setState({ compare: clean.map((e) => e.id) });
  return clean;
}

function getCompareEntries() {
  return readStored();
}

function getCompareIds() {
  return readStored().map((e) => e.id);
}

function isCompared(productId) {
  return getCompareIds().includes(String(productId));
}

// Переключает товар в списке сравнения: не более четырех и только из одной категории
function toggleCompare(product) {
  const id = String(product?._id || product?.id || '');
  if (!id) return { status: 'invalid', ids: getCompareIds() };
  const entries = readStored();
  const existing = entries.find((e) => e.id === id);
  if (existing) {
    const next = entries.filter((e) => e.id !== id);
    save(next);
    return { status: 'removed', ids: getCompareIds() };
  }
  if (entries.length >= MAX_COMPARE) return { status: 'limit', ids: getCompareIds() };
  const category = product.category || null;
  const knownCategory = entries.find((e) => e.category)?.category || null;
  if (knownCategory && category && knownCategory !== category) return { status: 'category', ids: getCompareIds() };
  save([...entries, { id, category }]);
  return { status: 'added', ids: getCompareIds() };
}

function removeFromCompare(productId) {
  save(readStored().filter((e) => e.id !== String(productId)));
}

function clearCompare() {
  save([]);
}

function initCompare() {
  setState({ compare: getCompareIds() });
}

window.addEventListener('storage', (e) => {
  if (e.key === KEY) setState({ compare: getCompareIds() });
});

export { MAX_COMPARE, getCompareEntries, getCompareIds, isCompared, toggleCompare, removeFromCompare, clearCompare, initCompare };
