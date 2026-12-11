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
import { navigate } from '../core/router.js';
import { addToCart } from '../core/cart.js';
import { PATHS, icon } from '../ui/icons.js';
import { observeReveals } from '../ui/reveal.js';
import { isFavorite, toggleFavorite } from '../core/favorites.js';
import { toggleCompare, isCompared } from '../core/compare.js';
import { emptyState } from '../ui/emptyState.js';

const CATEGORIES = ['phones', 'laptops', 'accessories'];
const SORTS = ['new', 'price_asc', 'price_desc', 'rating'];
const catIcon = (cat) => `<svg viewBox="0 0 24 24" aria-hidden="true">${PATHS['cat-' + cat] || PATHS['cat-accessories']}</svg>`;
const heartSvg = () => `<svg viewBox="0 0 24 24" aria-hidden="true">${PATHS.heart}</svg>`;
const compareSvg = () => `<svg viewBox="0 0 24 24" aria-hidden="true">${PATHS.compare}</svg>`;
function onMessageForCompare(status) { return status === 'added' ? t('compare.added') : t('compare.removed'); }

let mounted = false;
let root = null;
let searchTimer = null;
let current = null;
let productsData = null;
let facetsData = null;

function defaultFilters() {
  return { brand: '', priceMin: '', priceMax: '', inStock: false, ratingMin: '', sellerId: '', specs: {} };
}

function urlFor(patch = {}) {
  const s = { ...current, ...patch };
  const params = new URLSearchParams();
  if (s.page > 1) params.set('page', String(s.page));
  if (s.q) params.set('q', s.q);
  if (s.category !== 'all') params.set('category', s.category);
  if (s.sort !== 'new') params.set('sort', s.sort);
  if (s.limit !== 12) params.set('limit', String(s.limit));
  if (s.brand) params.set('brand', s.brand);
  if (s.priceMin) params.set('priceMin', s.priceMin);
  if (s.priceMax) params.set('priceMax', s.priceMax);
  if (s.inStock) params.set('inStock', '1');
  if (s.ratingMin) params.set('ratingMin', s.ratingMin);
  if (s.sellerId) params.set('sellerId', s.sellerId);
  for (const [key, value] of Object.entries(s.specs || {})) {
    if (value) params.set('spec.' + key, value);
  }
  if (s.view === 'list') params.set('view', 'list');
  const qs = params.toString();
  return '/catalog' + (qs ? '?' + qs : '');
}

function replaceUrl() {
  window.history.replaceState(null, '', '#' + urlFor());
}

function activeFilterChips() {
  const chips = [];
  if (current.q) chips.push({ key: 'q', label: current.q, patch: { q: '' } });
  if (current.category !== 'all') chips.push({ key: 'category', label: t('category.' + current.category), patch: { category: 'all' } });
  if (current.brand) chips.push({ key: 'brand', label: current.brand, patch: { brand: '' } });
  if (current.priceMin) chips.push({ key: 'priceMin', label: t('cat.priceFrom') + ' ' + current.priceMin, patch: { priceMin: '' } });
  if (current.priceMax) chips.push({ key: 'priceMax', label: t('cat.priceTo') + ' ' + current.priceMax, patch: { priceMax: '' } });
  if (current.inStock) chips.push({ key: 'inStock', label: t('cat.inStockShort'), patch: { inStock: false } });
  if (current.ratingMin) chips.push({ key: 'ratingMin', label: t('cat.ratingMin') + ' ' + current.ratingMin, patch: { ratingMin: '' } });
  if (current.sellerId) {
    const seller = facetsData?.sellers?.find((s) => String(s.id) === String(current.sellerId));
    chips.push({ key: 'sellerId', label: seller?.name || String(current.sellerId), patch: { sellerId: '' } });
  }
  for (const [key, value] of Object.entries(current.specs || {})) {
    if (!value) continue;
    chips.push({
      key: 'spec.' + key,
      label: `${t('spec.' + key) !== 'spec.' + key ? t('spec.' + key) : key}: ${value}`,
      patch: { specs: { ...current.specs, [key]: '' } }
    });
  }
  return chips;
}

function renderActiveChips() {
  const box = root.querySelector('#active-chips');
  if (!box) return;
  const chips = activeFilterChips();
  box.replaceChildren(
    ...chips.map((chip) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip';
      btn.dataset.clearChip = chip.key;
      btn.textContent = chip.label + ' ×';
      btn.setAttribute('aria-label', chip.label);
      return btn;
    })
  );
  if (chips.length) {
    const reset = document.createElement('button');
    reset.type = 'button';
    reset.className = 'btn soft sm';
    reset.id = 'reset-all-filters';
    reset.textContent = t('cat.resetFilters');
    box.append(reset);
  }
  box._chips = chips;
}

function renderSidebar() {
  if (!mounted || !root) return;
  const catBox = root.querySelector('#filter-categories');
  if (catBox && facetsData) {
    catBox.replaceChildren(...[['all', t('cat.all'), productsData?.total ?? ''], ...facetsData.categories.map((c) => [c.category, t('category.' + c.category), c.count])]
      .map(([value, label, count]) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'chip filter-cat' + (current.category === value ? ' on' : '');
        btn.dataset.catfilter = value;
        const name = document.createElement('span');
        name.textContent = label;
        const cnt = document.createElement('span');
        cnt.className = 'count';
        cnt.textContent = count === '' ? '' : String(count);
        btn.append(name, cnt);
        return btn;
      }));
  }

  const brandSelect = root.querySelector('#filter-brand');
  if (brandSelect && facetsData) {
    const prev = current.brand;
    brandSelect.replaceChildren(...[
      Object.assign(document.createElement('option'), { value: '', textContent: t('cat.all') }),
      ...facetsData.brands.map((b) => Object.assign(document.createElement('option'), { value: b.brand, textContent: `${b.brand} (${b.count})` }))
    ]);
    brandSelect.value = prev;
  }
  const sellerSelect = root.querySelector('#filter-seller');
  if (sellerSelect && facetsData) {
    const prev = current.sellerId;
    sellerSelect.replaceChildren(...[
      Object.assign(document.createElement('option'), { value: '', textContent: t('cat.all') }),
      ...facetsData.sellers.map((s) => Object.assign(document.createElement('option'), { value: String(s.id), textContent: s.name || String(s.id) }))
    ]);
    sellerSelect.value = prev;
  }
  const specsBox = root.querySelector('#filter-specs');
  if (specsBox && facetsData) {
    const specKeys = Object.keys(facetsData.specs || {});
    if (!specKeys.length) {
      specsBox.replaceChildren();
    } else {
      specsBox.replaceChildren(...specKeys.map((key) => {
        const wrap = document.createElement('label');
        wrap.className = 'form-field';
        const labelText = document.createElement('span');
        const label = t('spec.' + key);
        labelText.textContent = label !== 'spec.' + key ? label : key;
        const select = document.createElement('select');
        select.dataset.specKey = key;
        select.setAttribute('aria-label', labelText.textContent);
        select.append(Object.assign(document.createElement('option'), { value: '', textContent: t('cat.all') }));
        for (const entry of facetsData.specs[key]) {
          select.append(Object.assign(document.createElement('option'), { value: entry.value, textContent: `${entry.value} (${entry.count})` }));
        }
        select.value = current.specs[key] || '';
        select.addEventListener('change', () => {
          navigate(urlFor({ specs: { ...current.specs, [key]: select.value }, page: 1 }));
        });
        wrap.append(labelText, select);
        return wrap;
      }));
    }
  }
}

function renderCatalog() {
  if (!mounted || !root || !productsData) return;
  renderSidebar();
  renderActiveChips();
  root.querySelector('#count').textContent = t('cat.found', { n: productsData.total });
  root.querySelector('#catalog-error')?.replaceChildren();
  root.querySelectorAll('[data-view-btn]').forEach((btn) => {
    const on = btn.dataset.viewBtn === current.view;
    btn.classList.toggle('on', on);
    btn.setAttribute('aria-pressed', String(on));
  });

  const lp = root.querySelector('#lp');
  if (!productsData.items.length) {
    lp.replaceChildren(emptyState({
      icon: 'search',
      title: t('cat.empty'),
      text: t('empty.defaultText'),
      actionLabel: t('empty.resetFilters'),
      onAction: () => resetFilters({ q: '' })
    }));
  } else {
    lp.innerHTML = `<div class="grid${current.view === 'list' ? ' list-view' : ''}">${productsData.items.map((p) => {
      const discount = p.oldPrice && p.oldPrice > p.price ? Math.round((1 - p.price / p.oldPrice) * 100) : 0;
      const fav = isFavorite(p._id);
      const available = p.availableStock ?? p.stock;
      return `<article class="product reveal" data-product-card="${esc(p._id)}">
      <div class="product-photo-wrap">
        ${p.images?.[0] ? `<img class="product-photo" src="${esc(p.images[0])}" alt="" loading="lazy" decoding="async">` : `<div class="product-photo-fallback">${catIcon(p.category)}</div>`}
        ${discount ? `<span class="badge discount-badge">−${discount}%</span>` : ''}
        <button class="fav-btn${fav ? ' on' : ''}" type="button" data-fav="${esc(p._id)}" aria-pressed="${fav}" aria-label="${esc(t('favorites.toggle'))}">${heartSvg()}</button>
        <button class="compare-btn${isCompared(p._id) ? ' on' : ''}" type="button" data-compare="${esc(p._id)}" aria-pressed="${isCompared(p._id)}" aria-label="${esc(t('compare.add'))}">${compareSvg()}</button>
        <button class="btn sm product-add" type="button" data-cart="${esc(p._id)}" data-stock="${esc(available)}" ${available > 0 ? '' : 'disabled'}>${esc(t('cart.add'))}</button>
      </div>
      <span class="badge cat">${esc(t('category.' + p.category))}</span>
      <h4><a class="product-title-link" href="#/product/${esc(p._id)}">${esc(pick(p.name))}</a></h4>
      <div>${p.oldPrice && p.oldPrice > p.price ? `<span class="old-price">${esc(money(p.oldPrice))}</span>` : ''}<span class="price">${esc(money(p.price))}</span></div>
      ${available > 0
        ? `<span class="stock-line"><span class="stock-dot${available <= 3 ? ' low' : ''}"></span>${available <= 3 ? esc(t('cat.onlyLeft', { n: available })) : esc(t('cat.inStockShort'))}</span>`
        : `<span class="badge low">${esc(t('cat.out'))}</span>`}
      <small>★ ${p.ratingAvg === null ? '—' : Number(p.ratingAvg).toFixed(1)} (${esc(p.ratingCount)})</small>
      ${p.seller ? `<small><a class="product-title-link" href="#/user/${esc(p.seller.id)}">${esc(p.seller.name)}</a>${p.seller.verified ? ` <span class="badge verified-badge"><svg viewBox="0 0 24 24" aria-hidden="true">${PATHS.shield}</svg>${esc(t('verified.badge'))}</span>` : ''}</small>` : ''}
      ${isAdmin() ? `<div class="acts"><button class="btn sm danger" data-d="${esc(p._id)}">${esc(t('cat.delete'))}</button></div>` : ''}
    </article>`;
    }).join('')}</div>`;
  }

  mountPagination(root.querySelector('#catalog-pagination'), {
    page: productsData.page,
    pages: productsData.pages,
    onChange: (next) => navigate(urlFor({ page: next }))
  });
  observeReveals(lp);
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
    if (current.brand) params.set('brand', current.brand);
    if (current.priceMin) params.set('priceMin', current.priceMin);
    if (current.priceMax) params.set('priceMax', current.priceMax);
    if (current.inStock) params.set('inStock', '1');
    if (current.ratingMin) params.set('ratingMin', current.ratingMin);
    if (current.sellerId) params.set('sellerId', current.sellerId);
    for (const [key, value] of Object.entries(current.specs || {})) {
      if (value) params.set('spec.' + key, value);
    }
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

async function loadFacets() {
  try {
    const qs = current.category !== 'all' ? '?category=' + encodeURIComponent(current.category) : '';
    facetsData = await api('/products/facets' + qs);
    if (mounted) renderSidebar();
  } catch (err) {
    facetsData = null;
  }
}

function resetFilters(patch = {}) {
  current = { ...current, ...defaultFilters(), ...patch, page: 1 };
  navigate(urlFor());
}

function mount(container, ctx = {}) {
  mounted = true;
  root = container;
  facetsData = null;
  const q = ctx.query || {};
  const specs = {};
  for (const [key, value] of Object.entries(q)) {
    if (key.startsWith('spec.')) specs[key.slice(5)] = value;
  }
  current = {
    page: Math.max(1, parseInt(q.page, 10) || 1),
    limit: [12, 24, 48].includes(Number(q.limit)) ? Number(q.limit) : 12,
    q: String(q.q || ''),
    category: [...CATEGORIES, 'all'].includes(q.category) ? q.category : 'all',
    sort: SORTS.includes(q.sort) ? q.sort : 'new',
    brand: String(q.brand || ''),
    priceMin: String(q.priceMin || ''),
    priceMax: String(q.priceMax || ''),
    inStock: q.inStock === '1' || q.inStock === 'true',
    ratingMin: ['4', '4.5', '4.8'].includes(String(q.ratingMin)) ? String(q.ratingMin) : '',
    sellerId: String(q.sellerId || ''),
    specs,
    view: q.view === 'list' ? 'list' : 'grid'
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
        <div class="catalog-layout">
          <aside class="filters-panel" id="filters-panel">
            <div class="filters-head">
              <h2>${esc(t('cat.filters'))}</h2>
              <button class="btn soft sm" id="clear-filters" type="button">${esc(t('cat.resetFilters'))}</button>
            </div>
            <div class="filter-section">
              <span class="filter-label">${esc(t('f.category'))}</span>
              <div id="filter-categories"></div>
            </div>
            <div class="filter-section">
              <label class="form-field">${esc(t('seller.brand'))}<select id="filter-brand" aria-label="${esc(t('seller.brand'))}"></select></label>
            </div>
            <div class="filter-section">
              <span class="filter-label">${esc(t('f.price'))}</span>
              <div class="row">
                <input id="filter-price-min" type="number" min="0" placeholder="${esc(t('cat.priceFrom'))}" aria-label="${esc(t('cat.priceFrom'))}" value="${esc(current.priceMin)}">
                <input id="filter-price-max" type="number" min="0" placeholder="${esc(t('cat.priceTo'))}" aria-label="${esc(t('cat.priceTo'))}" value="${esc(current.priceMax)}">
              </div>
            </div>
            <div class="filter-section">
              <label class="switch-row"><span>${esc(t('cat.inStockShort'))}</span><input class="switch" id="filter-instock" type="checkbox" role="switch" ${current.inStock ? 'checked' : ''}></label>
            </div>
            <div class="filter-section">
              <label class="form-field">${esc(t('cat.ratingMin'))}
                <select id="filter-rating" aria-label="${esc(t('cat.ratingMin'))}">
                  <option value="">${esc(t('cat.ratingAny'))}</option>
                  <option value="4" ${current.ratingMin === '4' ? 'selected' : ''}>4+</option>
                  <option value="4.5" ${current.ratingMin === '4.5' ? 'selected' : ''}>4.5+</option>
                  <option value="4.8" ${current.ratingMin === '4.8' ? 'selected' : ''}>4.8+</option>
                </select>
              </label>
            </div>
            <div class="filter-section">
              <label class="form-field">${esc(t('product.seller'))}<select id="filter-seller" aria-label="${esc(t('product.seller'))}"></select></label>
            </div>
            <div class="filter-section" id="filter-specs"></div>
          </aside>
          <div>
            <button class="btn soft sm" id="filters-toggle" type="button" aria-expanded="false">${esc(t('cat.showFilters'))}</button>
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
              <span class="view-switch" role="group" aria-label="${esc(t('cat.viewGrid'))}">
                <button type="button" data-view-btn="grid" aria-pressed="${current.view === 'grid'}" aria-label="${esc(t('cat.viewGrid'))}"></button>
                <button type="button" data-view-btn="list" aria-pressed="${current.view === 'list'}" aria-label="${esc(t('cat.viewList'))}"></button>
              </span>
            </div>
            <form id="fp" class="row admin-only" ${isAdmin() ? '' : 'hidden'}>
              <input name="name" placeholder="${esc(t('f.name'))}" aria-label="${esc(t('f.name'))}" required>
              <input name="price" type="number" min="1" placeholder="${esc(t('f.price'))}" aria-label="${esc(t('f.price'))}" required>
              <input name="stock" type="number" min="0" placeholder="${esc(t('f.stock'))}" aria-label="${esc(t('f.stock'))}">
              <select name="category" aria-label="${esc(t('f.category'))}">
                ${CATEGORIES.map((c) => `<option value="${c}">${esc(t('category.' + c))}</option>`).join('')}
              </select>
              <button class="btn">${esc(t('cat.add'))}</button>
            </form>
            <div class="active-chips" id="active-chips"></div>
            <p class="muted" id="count"></p>
            <div id="lp-wrap">
              <div id="lp">${skeletonCards(6)}</div>
              <div id="catalog-pagination"></div>
              <div id="catalog-error"></div>
            </div>
          </div>
        </div>
      </section>
    </div>`;

  container.querySelector('[data-view-btn="grid"]').append(icon('grid'));
  container.querySelector('[data-view-btn="list"]').append(icon('list'));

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
  container.querySelector('#filters-toggle')?.addEventListener('click', (e) => {
    const panel = container.querySelector('#filters-panel');
    const open = panel.classList.toggle('open');
    e.currentTarget.setAttribute('aria-expanded', String(open));
  });
  container.querySelector('#clear-filters')?.addEventListener('click', () => resetFilters());
  container.querySelector('#filter-categories')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-catfilter]');
    if (btn) navigate(urlFor({ category: btn.dataset.catfilter, page: 1 }));
  });
  container.querySelector('#filter-brand')?.addEventListener('change', (e) => navigate(urlFor({ brand: e.target.value, page: 1 })));
  container.querySelector('#filter-seller')?.addEventListener('change', (e) => navigate(urlFor({ sellerId: e.target.value, page: 1 })));
  container.querySelector('#filter-rating')?.addEventListener('change', (e) => navigate(urlFor({ ratingMin: e.target.value, page: 1 })));
  container.querySelector('#filter-instock')?.addEventListener('change', (e) => navigate(urlFor({ inStock: e.target.checked, page: 1 })));
  for (const sel of ['#filter-price-min', '#filter-price-max']) {
    container.querySelector(sel)?.addEventListener('change', () => {
      navigate(urlFor({
        priceMin: container.querySelector('#filter-price-min').value,
        priceMax: container.querySelector('#filter-price-max').value,
        page: 1
      }));
    });
  }
  container.querySelector('#active-chips')?.addEventListener('click', (e) => {
    if (e.target.id === 'reset-all-filters') {
      resetFilters({ q: '' });
      return;
    }
    const key = e.target.dataset?.clearChip;
    if (!key) return;
    const chip = (container.querySelector('#active-chips')._chips || []).find((c) => c.key === key);
    if (chip) navigate(urlFor({ ...chip.patch, page: 1 }));
  });
  container.querySelector('#sort-select').addEventListener('change', (e) => {
    navigate(urlFor({ sort: e.target.value, page: 1 }));
  });
  container.querySelector('#limit-select').addEventListener('change', (e) => {
    navigate(urlFor({ limit: Number(e.target.value), page: 1 }));
  });
  container.querySelectorAll('[data-view-btn]').forEach((btn) => {
    btn.addEventListener('click', () => {
      current.view = btn.dataset.viewBtn;
      replaceUrl();
      renderCatalog();
    });
  });
  container.querySelector('#lp').addEventListener('click', async (e) => {
    const d = e.target.dataset;
    if (d.compare) {
      const comparedProduct = productsData?.items?.find((p) => p._id === d.compare);
      const result = toggleCompare(comparedProduct || { _id: d.compare });
      const btn = e.target.closest('[data-compare]');
      if (result.status === 'limit') { toast(t('compare.limit')); return; }
      if (result.status === 'category') { toast(t('compare.categoryMismatch')); return; }
      if (btn) {
        const on = result.status === 'added';
        btn.classList.toggle('on', on);
        btn.setAttribute('aria-pressed', String(on));
      }
      toast(onMessageForCompare(result.status), result.status === 'added');
      return;
    }
    if (d.fav) {
      const added = await toggleFavorite(d.fav);
      const btn = e.target.closest('[data-fav]');
      if (btn) {
        btn.classList.toggle('on', added);
        btn.setAttribute('aria-pressed', String(added));
      }
      return;
    }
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
      return;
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

  loadFacets();
  loadCatalog();
}

function unmount() {
  mounted = false;
  root = null;
  clearTimeout(searchTimer);
}

export { mount, unmount };
