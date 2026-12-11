import { api, toastError } from '../core/api.js';
import { state, setState } from '../core/state.js';
import { t, pick, getLang, LOCALES } from '../core/i18n.js';
import { esc, h } from '../core/dom.js';
import { toast } from '../core/toast.js';
import { skeletonRows, skeletonText } from '../ui/skeleton.js';
import { renderErrorView } from '../ui/errorView.js';
import { starsHTML } from '../ui/stars.js';
import { avatarElement } from '../ui/avatar.js';
import { mountPagination } from '../ui/pagination.js';
import { confirmDialog } from '../ui/modal.js';
import { navigate } from '../core/router.js';

const LANGS = ['kk', 'ru', 'en'];
const CATEGORIES = ['phones', 'laptops', 'accessories'];
const ICONS = {
  phones: '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>',
  laptops: '<rect x="4" y="5" width="16" height="11" rx="1.5"/><path d="M2 20h20"/>',
  accessories: '<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="14" width="4" height="7" rx="1.5"/><rect x="17" y="14" width="4" height="7" rx="1.5"/>'
};
const icon = (cat) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[cat] || ICONS.accessories}</svg>`;

let mounted = false;
let root = null;
let me = null;
let productsData = null;
let salesData = null;
let productsPage = 1;
let salesPage = 1;
let activeTab = 'products';
let activeLang = 'kk';
let editingId = null;
let photoItems = [];

function renderStats() {
  const box = root?.querySelector('#seller-stats');
  if (!box || !me) return;
  const seller = me.seller || {};
  const avg = seller.ratingAvg;
  box.replaceChildren();
  const starsSpan = h('span', null);
  starsSpan.innerHTML = starsHTML(Math.round(avg || 0));
  const stats = h('div', { class: 'seller-stats' },
    avatarElement(me.user, null, { large: true }),
    h('div', null,
      h('h2', null, me.user.name),
      h('div', null,
        starsSpan,
        ' ',
        h('span', null, avg === null || avg === undefined ? '—' : Number(avg).toFixed(1))
      )
    ),
    h('span', { class: 'seller-stat' }, `${t('seller.statsReviews')}: `, h('b', null, String(seller.ratingCount || 0))),
    h('span', { class: 'seller-stat' }, `${t('seller.statsProducts')}: `, h('b', null, String(productsData?.total ?? seller.productCount ?? 0))),
    h('span', { class: 'seller-stat' }, `${t('seller.statsSales')}: `, h('b', null, String(salesData?.total ?? 0)))
  );
  box.append(stats);
}

function renderProducts() {
  if (!mounted || !root || !productsData) return;
  const list = root.querySelector('#seller-products');
  if (!productsData.items.length) {
    list.innerHTML = `<p class="empty">${esc(t('cat.empty'))}</p>`;
  } else {
    list.innerHTML = productsData.items.map((p) => `<div class="item">
      ${p.images?.[0] ? `<img class="seller-thumb" src="${esc(p.images[0])}" alt="" loading="lazy" decoding="async">` : `<span class="thumb seller-thumb-fallback">${icon(p.category)}</span>`}
      <div class="seller-row-main">
        <b><a class="product-title-link" href="#/product/${esc(p._id)}">${esc(pick(p.name))}</a></b>
        <span class="badge ${p.status === 'active' ? '' : 'new'}">${esc(p.status === 'active' ? t('seller.active') : t('seller.hidden'))}</span><br>
        <span class="price">${esc(String(p.price))}</span> <small>${esc(t('f.stock'))}: ${esc(p.stock)} · ${starsHTML(Math.round(p.ratingAvg || 0))} ${p.ratingAvg === null ? '—' : Number(p.ratingAvg).toFixed(1)} (${esc(p.ratingCount)})</small>
      </div>
      <div class="acts">
        <button class="btn sm soft" type="button" data-edit="${esc(p._id)}">${esc(t('seller.edit'))}</button>
        <button class="btn sm soft" type="button" data-toggle="${esc(p._id)}">${esc(p.status === 'active' ? t('seller.hide') : t('seller.show'))}</button>
        <button class="btn sm danger" type="button" data-delete="${esc(p._id)}">${esc(t('cat.delete'))}</button>
      </div>
    </div>`).join('');
  }
  mountPagination(root.querySelector('#seller-products-pagination'), {
    page: productsData.page,
    pages: productsData.pages,
    onChange: (next) => { productsPage = next; loadProducts(); }
  });
}

function renderSales() {
  if (!mounted || !root || !salesData) return;
  const box = root.querySelector('#seller-sales');
  if (!salesData.items.length) {
    box.innerHTML = `<p class="empty">${esc(t('ord.empty'))}</p>`;
  } else {
    const dateFmt = new Intl.DateTimeFormat(LOCALES[getLang()], { dateStyle: 'medium' });
    const rows = salesData.items.map((s) => `<tr>
      <td>${esc(dateFmt.format(new Date(s.date)))}</td>
      <td><a class="product-title-link" href="#/product/${esc(s.productId)}">${esc(pick(s.title))}</a></td>
      <td>${esc(s.quantity)}</td>
      <td><span class="buyer-cell" data-buyer="${esc(s.buyer?.id ?? '')}">${esc(s.buyer?.name || '')}</span></td>
      <td><span class="badge ${s.status === 'new' ? 'new' : ''}">${esc(t('status.' + s.status))}</span></td>
    </tr>`).join('');
    box.innerHTML = `<div class="table-scroll"><table class="sales-table">
      <thead><tr><th>${esc(t('seller.date'))}</th><th>${esc(t('seller.product'))}</th><th>${esc(t('ord.qty'))}</th><th>${esc(t('seller.buyer'))}</th><th>${esc(t('seller.status'))}</th></tr></thead>
      <tbody>${rows}</tbody></table></div>`;
    box.querySelectorAll('.buyer-cell').forEach((cell) => {
      const sale = salesData.items.find((s) => String(s.buyer?.id) === cell.dataset.buyer && cell.textContent === (s.buyer?.name || ''));
      if (sale?.buyer?.id) {
        const avatar = avatarElement(sale.buyer, () => navigate('/user/' + sale.buyer.id));
        cell.prepend(avatar);
      }
    });
  }
  mountPagination(root.querySelector('#seller-sales-pagination'), {
    page: salesData.page,
    pages: salesData.pages,
    onChange: (next) => { salesPage = next; loadSales(); }
  });
}

async function loadProducts() {
  try {
    productsData = await api(`/my/products?page=${productsPage}&limit=12`);
    if (!mounted) return;
    setState({ products: productsData.items });
    renderProducts();
    renderStats();
  } catch (err) {
    if (mounted) toastError(err);
  }
}

async function loadSales() {
  try {
    salesData = await api(`/my/sales?page=${salesPage}&limit=12`);
    if (!mounted) return;
    renderSales();
    renderStats();
  } catch (err) {
    if (mounted) toastError(err);
  }
}

async function loadAll() {
  if (root) {
    root.querySelector('#seller-error')?.replaceChildren();
    const body = root.querySelector('#seller-body');
    if (body) body.hidden = false;
  }
  try {
    const [meData, products, sales] = await Promise.all([
      api('/me'),
      api(`/my/products?page=${productsPage}&limit=12`),
      api(`/my/sales?page=${salesPage}&limit=12`)
    ]);
    if (!mounted) return;
    me = meData;
    productsData = products;
    salesData = sales;
    setState({ products: products.items });
    renderStats();
    renderProducts();
    renderSales();
  } catch (err) {
    if (!mounted || !root) return;
    renderErrorView(root.querySelector('#seller-error'), { status: err.status || 503, message: err.message, onRetry: () => loadAll() });
  }
}

function switchTab(tab) {
  activeTab = tab;
  root.querySelectorAll('[data-seller-tab]').forEach((btn) => {
    const on = btn.dataset.sellerTab === tab;
    btn.classList.toggle('on', on);
    btn.setAttribute('aria-selected', String(on));
  });
  for (const name of ['products', 'sales', 'add']) {
    const panel = root.querySelector(`#seller-panel-${name}`);
    if (panel) panel.hidden = name !== tab;
  }
}

function switchLang(lang) {
  activeLang = lang;
  root.querySelectorAll('[data-lang-tab]').forEach((btn) => {
    const on = btn.dataset.langTab === lang;
    btn.classList.toggle('on', on);
    btn.setAttribute('aria-selected', String(on));
  });
  for (const code of LANGS) {
    const panel = root.querySelector(`[data-lang-panel="${code}"]`);
    if (panel) panel.hidden = code !== lang;
  }
}

function updateLangCompleteness() {
  for (const code of LANGS) {
    const name = root.querySelector(`#pname-${code}`)?.value.trim() || '';
    const desc = root.querySelector(`#pdesc-${code}`)?.value.trim() || '';
    const tab = root.querySelector(`[data-lang-tab="${code}"]`);
    if (tab) tab.classList.toggle('complete', name.length >= 2 && desc.length >= 10);
  }
}

function clearPhotoItems() {
  for (const item of photoItems) {
    if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
  }
  photoItems = [];
}

function renderPhotos() {
  const grid = root?.querySelector('#photo-grid');
  if (!grid) return;
  grid.replaceChildren();
  photoItems.forEach((item, index) => {
    const wrap = h('div', { class: 'photo-item', draggable: 'true' });
    const img = document.createElement('img');
    img.src = item.kind === 'existing' ? item.url : item.previewUrl;
    img.alt = '';
    img.loading = 'lazy';
    img.decoding = 'async';
    const remove = h('button', { class: 'photo-remove', type: 'button', 'aria-label': t('seller.removePhoto') }, '×');
    remove.addEventListener('click', () => {
      if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      photoItems.splice(index, 1);
      renderPhotos();
    });
    wrap.append(img, remove);
    if (index === 0) wrap.append(h('span', { class: 'photo-cover' }, t('seller.cover')));
    wrap.addEventListener('dragstart', (e) => {
      e.dataTransfer.setData('text/plain', String(index));
      e.dataTransfer.effectAllowed = 'move';
    });
    wrap.addEventListener('dragover', (e) => e.preventDefault());
    wrap.addEventListener('drop', (e) => {
      e.preventDefault();
      const from = Number(e.dataTransfer.getData('text/plain'));
      if (Number.isNaN(from) || from === index) return;
      const [moved] = photoItems.splice(from, 1);
      photoItems.splice(index, 0, moved);
      renderPhotos();
    });
    grid.append(wrap);
  });
}

function addPhotoFiles(files) {
  for (const file of files) {
    if (photoItems.length >= 5) {
      toast(t('upload.count'));
      break;
    }
    if (!file.type.startsWith('image/')) {
      toast(t('upload.type'));
      continue;
    }
    photoItems.push({ kind: 'file', file, previewUrl: URL.createObjectURL(file) });
  }
  renderPhotos();
}

function fillForm(product) {
  editingId = product?._id || null;
  root.querySelector('#product-form-title').textContent = product ? t('seller.editTitle') : t('seller.newTitle');
  root.querySelector('#cancel-edit').hidden = !product;
  for (const code of LANGS) {
    root.querySelector(`#pname-${code}`).value = product?.name?.[code] || '';
    root.querySelector(`#pdesc-${code}`).value = product?.description?.[code] || '';
  }
  root.querySelector('#pprice').value = product?.price ?? '';
  root.querySelector('#pstock').value = product?.stock ?? 0;
  root.querySelector('#pcategory').value = product?.category || 'phones';
  root.querySelector('#pstatus').checked = product ? product.status === 'active' : true;
  clearPhotoItems();
  photoItems = (product?.images || []).map((url) => ({ kind: 'existing', url }));
  renderPhotos();
  updateLangCompleteness();
  switchLang('kk');
}

function resetForm() {
  editingId = null;
  root.querySelector('#product-form').reset();
  root.querySelector('#product-form-title').textContent = t('seller.newTitle');
  root.querySelector('#cancel-edit').hidden = true;
  root.querySelector('#pstatus').checked = true;
  clearPhotoItems();
  renderPhotos();
  updateLangCompleteness();
  switchLang('kk');
}

function mount(container) {
  mounted = true;
  root = container;
  me = null;
  productsData = null;
  salesData = null;
  productsPage = 1;
  salesPage = 1;
  editingId = null;
  clearPhotoItems();
  container.innerHTML = `
    <div class="wrap page-main">
      <section class="panel">
        <h1>${esc(t('nav.seller'))}</h1>
        <div id="seller-stats">${skeletonText()}</div>
        <div class="seller-tabs" role="tablist" aria-label="${esc(t('nav.seller'))}">
          <button class="tab-btn on" type="button" role="tab" aria-selected="true" data-seller-tab="products">${esc(t('seller.tabProducts'))}</button>
          <button class="tab-btn" type="button" role="tab" aria-selected="false" data-seller-tab="sales">${esc(t('seller.tabSales'))}</button>
          <button class="tab-btn" type="button" role="tab" aria-selected="false" data-seller-tab="add">${esc(t('cat.add'))}</button>
        </div>
        <div id="seller-body">
          <div id="seller-panel-products">
            <div id="seller-products">${skeletonRows(4)}</div>
            <div id="seller-products-pagination"></div>
          </div>
          <div id="seller-panel-sales" hidden>
            <div id="seller-sales">${skeletonRows(4)}</div>
            <div id="seller-sales-pagination"></div>
          </div>
          <div id="seller-panel-add" hidden>
            <h2 id="product-form-title">${esc(t('seller.newTitle'))}</h2>
            <form id="product-form" class="stack">
              <div class="lang-tabs" role="tablist" aria-label="${esc(t('seller.tabProducts'))}">
                ${LANGS.map((code) => `<button class="lang-tab${code === 'kk' ? ' on complete' : ''}" type="button" role="tab" aria-selected="${code === 'kk'}" data-lang-tab="${code}">${code.toUpperCase()}<span class="lang-dot" aria-hidden="true"></span></button>`).join('')}
              </div>
              ${LANGS.map((code) => `
                <div data-lang-panel="${code}" ${code === 'kk' ? '' : 'hidden'}>
                  <label class="form-field">${esc(t('f.name'))} (${code.toUpperCase()})<input id="pname-${code}" name="name-${code}"></label>
                  <label class="form-field">${esc(t('seller.description'))} (${code.toUpperCase()})<textarea id="pdesc-${code}" name="description-${code}" rows="3"></textarea></label>
                </div>`).join('')}
              <div class="row">
                <label class="form-field">${esc(t('seller.copyFrom'))}
                  <span><select id="copy-from">${LANGS.map((c) => `<option value="${c}">${c.toUpperCase()}</option>`).join('')}</select>
                  <button class="btn soft sm" id="copy-lang-btn" type="button">${esc(t('seller.copyFrom'))}</button></span>
                </label>
              </div>
              <div class="row">
                <label class="form-field">${esc(t('f.price'))}<input id="pprice" name="price" type="number" min="1" required></label>
                <label class="form-field">${esc(t('f.stock'))}
                  <span class="stepper"><button class="icon-btn" id="stock-minus" type="button" aria-label="−">−</button><input id="pstock" name="stock" type="number" min="0" value="0"><button class="icon-btn" id="stock-plus" type="button" aria-label="+">+</button></span>
                </label>
                <label class="form-field">${esc(t('f.category'))}
                  <select id="pcategory" name="category">${CATEGORIES.map((c) => `<option value="${c}">${esc(t('category.' + c))}</option>`).join('')}</select>
                </label>
                <label class="form-field">${esc(t('seller.status'))}
                  <span class="switch-row"><span>${esc(t('seller.active'))}</span><input class="switch" id="pstatus" type="checkbox" role="switch" checked></span>
                </label>
              </div>
              <div>
                <span class="form-field seller-photos-label">${esc(t('seller.photos'))}</span>
                <div class="photo-drop" id="photo-drop">${esc(t('seller.dropPhotos'))}
                  <div class="photo-drop-btn"><label class="btn soft sm" for="photo-file">${esc(t('acc.avatarChange'))}</label>
                  <input id="photo-file" type="file" accept="image/png,image/jpeg,image/webp" multiple hidden></div>
                </div>
                <div class="photo-grid" id="photo-grid"></div>
              </div>
              <div class="acts">
                <button class="btn" type="submit">${esc(t('cat.add'))}</button>
                <button class="btn soft" id="cancel-edit" type="button" hidden>${esc(t('seller.cancel'))}</button>
              </div>
            </form>
          </div>
        </div>
        <div id="seller-error"></div>
      </section>
    </div>`;

  container.querySelectorAll('[data-seller-tab]').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.sellerTab));
  });
  container.querySelectorAll('[data-lang-tab]').forEach((btn) => {
    btn.addEventListener('click', () => switchLang(btn.dataset.langTab));
  });
  for (const code of LANGS) {
    container.querySelector(`#pname-${code}`).addEventListener('input', updateLangCompleteness);
    container.querySelector(`#pdesc-${code}`).addEventListener('input', updateLangCompleteness);
  }
  container.querySelector('#copy-lang-btn').addEventListener('click', () => {
    const from = container.querySelector('#copy-from').value;
    if (from === activeLang) return;
    container.querySelector(`#pname-${activeLang}`).value = container.querySelector(`#pname-${from}`).value;
    container.querySelector(`#pdesc-${activeLang}`).value = container.querySelector(`#pdesc-${from}`).value;
    updateLangCompleteness();
  });
  const stockInput = container.querySelector('#pstock');
  container.querySelector('#stock-minus').addEventListener('click', () => { stockInput.value = Math.max(0, Number(stockInput.value || 0) - 1); });
  container.querySelector('#stock-plus').addEventListener('click', () => { stockInput.value = Number(stockInput.value || 0) + 1; });

  const drop = container.querySelector('#photo-drop');
  drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', (e) => {
    e.preventDefault();
    drop.classList.remove('over');
    addPhotoFiles([...(e.dataTransfer?.files || [])]);
  });
  container.querySelector('#photo-file').addEventListener('change', (e) => {
    addPhotoFiles([...(e.target.files || [])]);
    e.target.value = '';
  });
  container.querySelector('#cancel-edit').addEventListener('click', () => {
    resetForm();
    switchTab('products');
  });

  container.querySelector('#product-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const incomplete = LANGS.some((code) => container.querySelector(`#pname-${code}`).value.trim().length < 2 || container.querySelector(`#pdesc-${code}`).value.trim().length < 10);
    if (incomplete) {
      toast(t('seller.fillAll'));
      const firstBad = LANGS.find((code) => container.querySelector(`#pname-${code}`).value.trim().length < 2 || container.querySelector(`#pdesc-${code}`).value.trim().length < 10);
      if (firstBad) switchLang(firstBad);
      return;
    }
    const data = {
      name: Object.fromEntries(LANGS.map((c) => [c, container.querySelector(`#pname-${c}`).value.trim()])),
      description: Object.fromEntries(LANGS.map((c) => [c, container.querySelector(`#pdesc-${c}`).value.trim()])),
      price: Number(container.querySelector('#pprice').value),
      stock: Number(container.querySelector('#pstock').value || 0),
      category: container.querySelector('#pcategory').value,
      status: container.querySelector('#pstatus').checked ? 'active' : 'hidden',
      images: photoItems.filter((i) => i.kind === 'existing').map((i) => i.url)
    };
    const fd = new FormData();
    fd.append('data', JSON.stringify(data));
    for (const item of photoItems) {
      if (item.kind === 'file') fd.append('images', item.file, item.file.name);
    }
    try {
      if (editingId) await api('/products/' + editingId, 'PUT', fd);
      else await api('/products', 'POST', fd);
      if (!mounted) return;
      toast(t('saved'), true);
      resetForm();
      switchTab('products');
      loadAll();
    } catch (err) {
      if (mounted) toastError(err);
    }
  });

  container.querySelector('#seller-products').addEventListener('click', async (e) => {
    const product = productsData?.items.find((p) => p._id === e.target.dataset.edit || p._id === e.target.dataset.toggle || p._id === e.target.dataset.delete);
    if (!product) return;
    if (e.target.dataset.edit) {
      fillForm(product);
      switchTab('add');
      return;
    }
    if (e.target.dataset.toggle) {
      try {
        await api('/products/' + product._id, 'PUT', {
          name: product.name,
          description: product.description,
          price: product.price,
          stock: product.stock,
          category: product.category,
          images: product.images,
          status: product.status === 'active' ? 'hidden' : 'active'
        });
        if (mounted) loadAll();
      } catch (err) { if (mounted) toastError(err); }
      return;
    }
    if (e.target.dataset.delete && await confirmDialog(t('confirm'))) {
      try {
        await api('/products/' + product._id, 'DELETE');
        if (mounted) { toast(t('saved'), true); loadAll(); }
      } catch (err) { if (mounted) toastError(err); }
    }
  });

  resetForm();
  loadAll();
}

function unmount() {
  mounted = false;
  root = null;
  clearPhotoItems();
}

export { mount, unmount };
