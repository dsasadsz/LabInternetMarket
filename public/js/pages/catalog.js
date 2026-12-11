import { api, toastError } from '../core/api.js';
import { state, setState, isAdmin } from '../core/state.js';
import { t, money, pick } from '../core/i18n.js';
import { esc, formData } from '../core/dom.js';
import { toast } from '../core/toast.js';
import { skeletonCards } from '../ui/skeleton.js';
import { renderErrorView } from '../ui/errorView.js';
import { mountPagination } from '../ui/pagination.js';
import { confirmDialog } from '../ui/modal.js';
import { avatarElement } from '../ui/avatar.js';
import { starsHTML } from '../ui/stars.js';
import { navigate } from '../core/router.js';
import { addToCart } from '../core/cart.js';

const CATEGORIES = ['phones', 'laptops', 'accessories'];
const SORTS = ['new', 'price_asc', 'price_desc', 'rating'];
const ICONS = {
  phones: '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>',
  laptops: '<rect x="4" y="5" width="16" height="11" rx="1.5"/><path d="M2 20h20"/>',
  accessories: '<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="14" width="4" height="7" rx="1.5"/><rect x="17" y="14" width="4" height="7" rx="1.5"/>'
};
const icon = (cat) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[cat] || ICONS.accessories}</svg>`;

let mounted = false;
let root = null;
let searchTimer = null;
let current = { page: 1, limit: 12, q: '', category: 'all', sort: 'new' };
let productsData = null;

function urlFor(patch = {}) {
  const s = { ...current, ...patch };
  const params = new URLSearchParams();
  if (s.page > 1) params.set('page', String(s.page));
  if (s.q) params.set('q', s.q);
  if (s.category !== 'all') params.set('category', s.category);
  if (s.sort !== 'new') params.set('sort', s.sort);
  if (s.limit !== 12) params.set('limit', String(s.limit));
  const qs = params.toString();
  return '/' + (qs ? '?' + qs : '');
}

function replaceUrl() {
  window.history.replaceState(null, '', '#' + urlFor());
}

function renderCatalog() {
  if (!mounted || !root || !productsData) return;
  root.querySelector('#chips').innerHTML = ['all', ...CATEGORIES].map((c) =>
    `<button class="chip ${current.category === c ? 'on' : ''}" data-c="${c}">${c === 'all' ? t('cat.all') : t('category.' + c)}</button>`).join('');
  root.querySelector('#count').textContent = t('cat.found', { n: productsData.total });
  root.querySelector('#catalog-error')?.replaceChildren();

  const lp = root.querySelector('#lp');
  if (!productsData.items.length) {
    lp.innerHTML = `<p class="empty">${esc(t('cat.empty'))}</p>`;
  } else {
    lp.innerHTML = `<div class="grid">${productsData.items.map((p) => `<article class="product" data-product-card="${esc(p._id)}">
      ${p.images?.[0] ? `<img class="product-img" src="${esc(p.images[0])}" alt="" loading="lazy" decoding="async">` : `<div class="thumb">${icon(p.category)}</div>`}
      <span class="badge cat">${esc(t('category.' + p.category))}</span>
      <h4><a class="product-title-link" href="#/product/${esc(p._id)}">${esc(pick(p.name))}</a></h4>
      <div class="price">${esc(money(p.price))}</div>
      ${p.stock > 0 ? `<small>${esc(t('cat.inStock', { n: p.stock }))}</small>` : `<span class="badge low">${esc(t('cat.out'))}</span>`}
      ${p.seller ? `<div class="catalog-seller"><span class="card-seller-avatar" data-seller-id="${esc(p.seller.id)}"></span><a href="#/user/${esc(p.seller.id)}">${esc(p.seller.name)}</a><span>${starsHTML(Math.round(p.ratingAvg || 0))} ${p.ratingAvg === null ? '—' : Number(p.ratingAvg).toFixed(1)} (${esc(p.ratingCount)})</span></div>` : ''}
      <div class="acts">
        <button class="btn sm" data-cart="${esc(p._id)}" data-stock="${esc(p.stock)}" ${p.stock > 0 ? '' : 'disabled'}>${esc(t('cart.add'))}</button>
        ${isAdmin() ? `<button class="btn sm danger" data-d="${esc(p._id)}">${esc(t('cat.delete'))}</button>` : ''}
      </div></article>`).join('')}</div>`;
    lp.querySelectorAll('.card-seller-avatar').forEach((slot) => {
      const product = productsData.items.find((p) => p.seller && String(p.seller.id) === slot.dataset.sellerId);
      if (product?.seller) {
        slot.append(avatarElement(product.seller, () => navigate('/user/' + product.seller.id)));
      }
    });
  }

  mountPagination(root.querySelector('#catalog-pagination'), {
    page: productsData.page,
    pages: productsData.pages,
    onChange: (next) => navigate(urlFor({ page: next }))
  });
}

async function loadCatalog() {
  if (root) {
    root.querySelector('#catalog-error')?.replaceChildren();
    const lp = root.querySelector('#lp');
    if (lp) lp.innerHTML = skeletonCards(6);
  }
  try {
    const params = new URLSearchParams({ page: String(current.page), limit: String(current.limit) });
    if (current.q) params.set('q', current.q);
    if (current.category !== 'all') params.set('category', current.category);
    if (current.sort !== 'new') params.set('sort', current.sort);
    const data = await api('/products?' + params.toString());
    if (!mounted) return;
    if (data.page > data.pages && data.total > 0) {
      current.page = data.pages;
      replaceUrl();
      return loadCatalog();
    }
    productsData = data;
    setState({ products: data.items });
    renderCatalog();
  } catch (err) {
    if (!mounted || !root) return;
    root.querySelector('#lp')?.replaceChildren();
    root.querySelector('#catalog-pagination')?.replaceChildren();
    renderErrorView(root.querySelector('#catalog-error'), { status: err.status || 503, message: err.message, onRetry: () => loadCatalog() });
  }
}

function mount(container, ctx = {}) {
  mounted = true;
  root = container;
  const q = ctx.query || {};
  current = {
    page: Math.max(1, parseInt(q.page, 10) || 1),
    limit: [12, 24, 48].includes(Number(q.limit)) ? Number(q.limit) : 12,
    q: String(q.q || ''),
    category: [...CATEGORIES, 'all'].includes(q.category) ? q.category : 'all',
    sort: SORTS.includes(q.sort) ? q.sort : 'new'
  };
  const sortOptions = [
    ['new', t('cat.sortNew')],
    ['price_asc', t('cat.sortPriceAsc')],
    ['price_desc', t('cat.sortPriceDesc')],
    ['rating', t('cat.sortRating')]
  ];
  container.innerHTML = `
    <section class="hero">
      <div class="wrap">
        <h1>${esc(t('brand'))}</h1>
        <p>${esc(t('tagline'))}</p>
      </div>
    </section>
    <div class="wrap catalog-overlap">
      <section class="panel">
        <div class="panel-head">
          <div><h2>${esc(t('nav.catalog'))}</h2><p class="sub">${esc(t('cat.sub'))}</p></div>
          <input id="search" type="search" aria-label="${esc(t('cat.search'))}" placeholder="${esc(t('cat.search'))}" value="${esc(current.q)}">
        </div>
        <div class="row">
          <label class="form-field">${esc(t('cat.sort'))}
            <select id="sort-select" aria-label="${esc(t('cat.sort'))}">
              ${sortOptions.map(([v, label]) => `<option value="${v}" ${v === current.sort ? 'selected' : ''}>${esc(label)}</option>`).join('')}
            </select>
          </label>
          <label class="form-field">${esc(t('cat.pageSize'))}
            <select id="limit-select" aria-label="${esc(t('cat.pageSize'))}">
              ${[12, 24, 48].map((n) => `<option value="${n}" ${n === current.limit ? 'selected' : ''}>${n}</option>`).join('')}
            </select>
          </label>
        </div>
        <div class="chips" id="chips"></div>
        <form id="fp" class="row admin-only" ${isAdmin() ? '' : 'hidden'}>
          <input name="name" placeholder="${esc(t('f.name'))}" aria-label="${esc(t('f.name'))}" required>
          <input name="price" type="number" min="1" placeholder="${esc(t('f.price'))}" aria-label="${esc(t('f.price'))}" required>
          <input name="stock" type="number" min="0" placeholder="${esc(t('f.stock'))}" aria-label="${esc(t('f.stock'))}">
          <select name="category" aria-label="${esc(t('f.category'))}">
            ${CATEGORIES.map((c) => `<option value="${c}">${esc(t('category.' + c))}</option>`).join('')}
          </select>
          <button class="btn">${esc(t('cat.add'))}</button>
        </form>
        <p class="muted" id="count"></p>
        <div id="lp-wrap">
          <div id="lp">${skeletonCards(6)}</div>
          <div id="catalog-pagination"></div>
          <div id="catalog-error"></div>
        </div>
      </section>
    </div>`;

  container.querySelector('#search').addEventListener('input', (e) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      if (!mounted) return;
      current.q = e.target.value.trim();
      current.page = 1;
      replaceUrl();
      loadCatalog();
    }, 300);
  });
  container.querySelector('#chips').addEventListener('click', (e) => {
    if (e.target.dataset.c) navigate(urlFor({ category: e.target.dataset.c, page: 1 }));
  });
  container.querySelector('#sort-select').addEventListener('change', (e) => {
    navigate(urlFor({ sort: e.target.value, page: 1 }));
  });
  container.querySelector('#limit-select').addEventListener('change', (e) => {
    navigate(urlFor({ limit: Number(e.target.value), page: 1 }));
  });
  container.querySelector('#lp').addEventListener('click', async (e) => {
    const d = e.target.dataset;
    if (d.cart) {
      try {
        await addToCart(d.cart, 1, Number(d.stock));
      } catch (err) {
        toastError(err);
        return;
      }
      e.target.classList.add('added');
      setTimeout(() => e.target.classList.remove('added'), 600);
      toast(t('cart.added'), true);
    }
    if (d.d && await confirmDialog(t('confirm'))) {
      try { await api('/products/' + d.d, 'DELETE'); } catch (err) { toastError(err); return; }
      loadCatalog();
    }
  });
  container.querySelector('#fp').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api('/products', 'POST', formData(e.target));
      e.target.reset();
      toast(t('saved'), true);
      loadCatalog();
    } catch (err) { toastError(err); }
  });

  loadCatalog();
}

function unmount() {
  mounted = false;
  root = null;
  clearTimeout(searchTimer);
}

export { mount, unmount };
