import { api, toastError } from '../core/api.js';
import { t, money, pick } from '../core/i18n.js';
import { esc, h } from '../core/dom.js';
import { toast } from '../core/toast.js';
import { skeletonCards } from '../ui/skeleton.js';
import { renderErrorView } from '../ui/errorView.js';
import { starsHTML } from '../ui/stars.js';
import { icon } from '../ui/icons.js';
import { getCompareIds, removeFromCompare, clearCompare, isCompared } from '../core/compare.js';
import { addToCart } from '../core/cart.js';

let mounted = false;
let root = null;
let products = [];
let onlyDiffs = false;

function specLabel(key) {
  const label = t('spec.' + key);
  return label !== 'spec.' + key ? label : key;
}

function cellText(product, key) {
  if (key === '__price') return money(product.price);
  if (key === '__brand') return product.brand || '—';
  if (key === '__rating') return product.ratingAvg === null || product.ratingAvg === undefined ? '—' : Number(product.ratingAvg).toFixed(1) + ' (' + product.ratingCount + ')';
  if (key === '__stock') return String(product.availableStock ?? product.stock ?? 0);
  return product.specs?.[key] ?? '—';
}

function renderCompare() {
  if (!mounted || !root) return;
  const box = root.querySelector('#compare-body');
  if (!products.length) {
    box.innerHTML = `
      <div class="empty-block">
        <div class="empty-icon">${''}</div>
        <p class="empty">${esc(t('compare.empty'))}</p>
        <a class="btn" href="#/catalog">${esc(t('cart.continueShopping'))}</a>
      </div>`;
    box.querySelector('.empty-icon')?.append(icon('compare'));
    return;
  }

  const specKeys = [];
  for (const product of products) {
    for (const key of Object.keys(product.specs || {})) {
      if (!specKeys.includes(key)) specKeys.push(key);
    }
  }
  const rows = ['__price', '__brand', '__rating', '__stock', ...specKeys];
  const rowLabel = (key) => {
    if (key === '__price') return t('f.price');
    if (key === '__brand') return t('seller.brand');
    if (key === '__rating') return t('product.reviews');
    if (key === '__stock') return t('f.stock');
    return specLabel(key);
  };

  const table = h('div', { class: 'table-scroll compare-scroll' });
  const elTable = document.createElement('table');
  elTable.className = 'sales-table compare-table';
  const headRow = document.createElement('tr');
  headRow.append(h('th', { class: 'compare-label-cell' }, ''));
  for (const product of products) {
    const th = document.createElement('th');
    const card = h('div', { class: 'compare-head-card' });
    if (product.images?.[0]) {
      const img = document.createElement('img');
      img.src = product.images[0];
      img.alt = '';
      img.loading = 'lazy';
      img.className = 'compare-thumb';
      card.append(img);
    }
    const ratingLine = h('small', null);
    ratingLine.innerHTML = starsHTML(Math.round(product.ratingAvg || 0));
    ratingLine.append(' ' + (product.ratingAvg === null ? '—' : Number(product.ratingAvg).toFixed(1)) + ' (' + product.ratingCount + ')');
    card.append(
      h('a', { class: 'product-title-link', href: '#/product/' + product._id }, pick(product.name)),
      h('div', { class: 'price' }, money(product.price)),
      ratingLine
    );
    const actions = h('div', { class: 'acts compare-actions' });
    const addBtn = h('button', { class: 'btn sm', type: 'button', dataset: { compareCart: product._id }, disabled: (product.availableStock ?? product.stock) <= 0 }, t('cart.add'));
    const removeBtn = h('button', { class: 'btn sm soft', type: 'button', dataset: { compareRemove: product._id } }, t('compare.remove'));
    actions.append(addBtn, removeBtn);
    card.append(actions);
    th.append(card);
    headRow.append(th);
  }
  const thead = document.createElement('thead');
  thead.append(headRow);
  elTable.append(thead);

  const tbody = document.createElement('tbody');
  for (const key of rows) {
    const values = products.map((p) => String(cellText(p, key)));
    const differs = new Set(values).size > 1;
    if (onlyDiffs && !differs) continue;
    const tr = document.createElement('tr');
    if (differs) tr.className = 'compare-diff-row';
    tr.append(h('th', { scope: 'row', class: 'compare-label-cell' }, rowLabel(key)));
    values.forEach((value, index) => {
      const td = h('td', null, value);
      if (differs) td.classList.add('compare-diff');
      if (key === '__rating') {
        td.innerHTML = '';
        td.append(document.createTextNode(value));
      }
      if (index === 0 && differs) td.setAttribute('aria-label', rowLabel(key));
      tr.append(td);
    });
    tbody.append(tr);
  }
  elTable.append(tbody);
  table.append(elTable);

  box.replaceChildren(
    h('div', { class: 'row compare-toolbar' },
      h('label', { class: 'switch-row compare-toggle' },
        h('span', null, t('compare.onlyDiffs')),
        (() => {
          const input = h('input', { class: 'switch', type: 'checkbox', role: 'switch', checked: onlyDiffs });
          input.addEventListener('change', () => { onlyDiffs = input.checked; renderCompare(); });
          return input;
        })()
      ),
      h('button', { class: 'btn sm soft', type: 'button', id: 'compare-clear' }, t('compare.clear'))
    ),
    table
  );
}

async function loadCompare() {
  if (root) {
    const body = root.querySelector('#compare-body');
    if (body) body.innerHTML = skeletonCards(3);
  }
  try {
    const ids = getCompareIds();
    if (!ids.length) {
      products = [];
      if (mounted) renderCompare();
      return;
    }
    const data = await api('/products?ids=' + encodeURIComponent(ids.join(',')) + '&limit=48');
    if (!mounted) return;
    const items = Array.isArray(data) ? data : data.items || [];
    products = ids.map((id) => items.find((p) => p._id === id)).filter(Boolean);
    renderCompare();
  } catch (err) {
    if (!mounted || !root) return;
    renderErrorView(root.querySelector('#compare-error'), { status: err.status || 503, message: err.message, onRetry: () => loadCompare() });
  }
}

function mount(container) {
  mounted = true;
  root = container;
  products = [];
  onlyDiffs = false;
  container.innerHTML = `
    <div class="wrap page-main">
      <section class="panel">
        <h1>${esc(t('compare.title'))}</h1>
        <div id="compare-body">${skeletonCards(3)}</div>
        <div id="compare-error"></div>
      </section>
    </div>`;

  container.querySelector('#compare-body').addEventListener('click', async (e) => {
    if (e.target.id === 'compare-clear') {
      clearCompare();
      products = [];
      renderCompare();
      return;
    }
    const removeId = e.target.dataset?.compareRemove;
    if (removeId) {
      removeFromCompare(removeId);
      products = products.filter((p) => p._id !== removeId);
      renderCompare();
      return;
    }
    const cartId = e.target.dataset?.compareCart;
    if (cartId) {
      const product = products.find((p) => p._id === cartId);
      try {
        await addToCart(cartId, 1, product?.availableStock ?? product?.stock);
        toast(t('cart.added'), true);
      } catch (err) {
        toastError(err);
      }
    }
  });

  loadCompare();
}

function unmount() {
  mounted = false;
  root = null;
  products = [];
}

export { mount, unmount };
