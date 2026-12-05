const $ = (s) => document.querySelector(s);
const all = (s) => document.querySelectorAll(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const CATEGORIES = ['phones', 'laptops', 'accessories'];
const ICONS = {
  phones: '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>',
  laptops: '<rect x="4" y="5" width="16" height="11" rx="1.5"/><path d="M2 20h20"/>',
  accessories: '<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="14" width="4" height="7" rx="1.5"/><rect x="17" y="14" width="4" height="7" rx="1.5"/>'
};
const icon = (cat) => `<svg viewBox="0 0 24 24">${ICONS[cat] || ICONS.accessories}</svg>`;

// Состояние интерфейса; данные хранятся здесь, чтобы перерисовывать их при смене языка
const state = { products: [], orders: [], customers: [], coupons: [], category: 'all', query: '' };
const getUser = () => JSON.parse(localStorage.getItem('user') || 'null');
const getToken = () => localStorage.getItem('token');
const isAdmin = () => (getUser() || {}).role === 'admin';

let toastTimer;
function toast(text, ok) {
  const el = $('#toast');
  el.textContent = text;
  el.className = 'show' + (ok ? ' ok' : '');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 4000);
}

// Запрос к API: добавляет токен и язык, показывает ошибку сервера уведомлением
async function api(path, method = 'GET', body, opts = {}) {
  const headers = { 'Content-Type': 'application/json', 'Accept-Language': lang };
  if (getToken() && !opts.anonymous) headers.Authorization = 'Bearer ' + getToken();
  const r = await fetch('/api' + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const data = r.status === 204 ? null : await r.json().catch(() => null);
  if (opts.raw) return { status: r.status, data };
  if (!r.ok) {
    const message = (data && data.message) || r.statusText;
    // Просроченный токен: сбрасываем сессию
    if (r.status === 401 && getToken() && path !== '/login') {
      logout();
      toast(t('acc.expired'));
    } else {
      toast(`${r.status} ${message}` + (data && data.details ? ': ' + data.details.join('; ') : ''));
    }
    throw new Error(message);
  }
  return data;
}

// Собирает значения формы; числовые поля отправляются числами
const formData = (f) => Object.fromEntries([...new FormData(f)].map(([k, v]) => [k, f[k].type === 'number' && v !== '' ? Number(v) : v]));
const submit = (sel, path, after) => $(sel).addEventListener('submit', async (e) => {
  e.preventDefault();
  try { await api(path, 'POST', formData(e.target)); e.target.reset(); toast(t('saved'), true); await after(); } catch (err) { /* ошибка уже показана */ }
});
const confirmDelete = () => confirm(t('confirm'));

function showTab(id) {
  all('.tab').forEach((b) => b.classList.toggle('on', b.dataset.tab === id));
  all('.panel').forEach((p) => p.classList.toggle('on', p.id === id));
}
all('.tab').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab)));

// Каталог
function renderCatalog() {
  const q = state.query.trim().toLowerCase();
  const list = state.products.filter((p) => (state.category === 'all' || p.category === state.category) && p.name.toLowerCase().includes(q));
  $('#chips').innerHTML = ['all', ...CATEGORIES].map((c) =>
    `<button class="chip ${state.category === c ? 'on' : ''}" data-c="${c}">${c === 'all' ? t('cat.all') : t('category.' + c)}</button>`).join('');
  $('#count').textContent = t('cat.found', { n: list.length });
  $('#lp').innerHTML = list.map((p) => `<article class="product">
      <div class="thumb">${icon(p.category)}</div>
      <span class="badge cat">${t('category.' + p.category)}</span>
      <h4>${esc(p.name)}</h4>
      <div class="price">${money(p.price)}</div>
      ${p.stock > 0 ? `<small>${t('cat.inStock', { n: p.stock })}</small>` : `<span class="badge low">${t('cat.out')}</span>`}
      <div class="acts">
        <button class="btn sm" data-o="${p._id}" ${p.stock > 0 ? '' : 'disabled'}>${t('cat.order')}</button>
        ${isAdmin() ? `<button class="btn sm danger" data-d="${p._id}">${t('cat.delete')}</button>` : ''}
      </div></article>`).join('') || `<p class="empty">${t('cat.empty')}</p>`;

  const options = state.products.map((p) => `<option value="${p._id}">${esc(p.name)}</option>`).join('');
  const selected = $('#sp').value;
  $('#sp').innerHTML = options;
  if (selected) $('#sp').value = selected;
  all('.sp2').forEach((s) => { s.innerHTML = options; });
  all('#fp option').forEach((o) => { o.textContent = t('category.' + o.value); });
  updateTotal();
}

async function loadCatalog() {
  state.products = await api('/products').catch(() => []);
  renderCatalog();
}

$('#search').addEventListener('input', (e) => { state.query = e.target.value; renderCatalog(); });
$('#chips').addEventListener('click', (e) => { if (e.target.dataset.c) { state.category = e.target.dataset.c; renderCatalog(); } });
$('#lp').addEventListener('click', async (e) => {
  const d = e.target.dataset;
  if (d.o) {
    if (!getToken()) { toast(t('loginToOrder')); showTab('acc'); return; }
    $('#sp').value = d.o;
    showTab('ord');
    updateTotal();
    $('#qty').focus();
  }
  if (d.d && confirmDelete()) { await api('/products/' + d.d, 'DELETE').catch(() => {}); loadCatalog(); }
});
submit('#fp', '/products', loadCatalog);

// Заказы
function updateTotal() {
  const p = state.products.find((x) => x._id === $('#sp').value);
  const q = Number($('#qty').value);
  $('#total').textContent = p && q > 0 ? t('ord.total', { sum: money(p.price * q) }) : '';
}
$('#sp').addEventListener('change', updateTotal);
$('#qty').addEventListener('input', updateTotal);

function renderOrders() {
  const logged = !!getToken();
  $('#fo').hidden = !logged;
  if (!logged) { $('#lo').innerHTML = `<p class="empty">${t('ord.loginHint')}</p>`; return; }
  const names = Object.fromEntries(state.products.map((p) => [p._id, p.name]));
  $('#lo').innerHTML = state.orders.map((o) => `<div class="item"><div>
      <b>${t('ord.number', { id: o.id })}</b> <span class="badge ${o.status === 'new' ? 'new' : ''}">${t('status.' + o.status)}</span><br>
      ${esc(names[o.product_id] || o.product_id)} x ${o.quantity} = ${money(o.total)}<br><small>${esc(o.customer)}</small></div>
      ${isAdmin() ? `<div class="acts"><button class="btn sm soft" data-s="paid" data-i="${o.id}">${t('ord.paid')}</button>
        <button class="btn sm soft" data-s="shipped" data-i="${o.id}">${t('ord.shipped')}</button>
        <button class="btn sm danger" data-d="${o.id}">${t('cat.delete')}</button></div>` : ''}</div>`).join('') || `<p class="empty">${t('ord.empty')}</p>`;
}
async function loadOrders() {
  state.orders = getToken() ? await api('/orders').catch(() => []) : [];
  renderOrders();
}
submit('#fo', '/orders', async () => { await loadCatalog(); await loadOrders(); });
$('#lo').addEventListener('click', async (e) => {
  const d = e.target.dataset;
  if (d.s) await api(`/orders/${d.i}/status`, 'PUT', { status: d.s }).catch(() => {});
  if (d.d && confirmDelete()) await api('/orders/' + d.d, 'DELETE').catch(() => {});
  if (d.s || d.d) loadOrders();
});

// Покупатели, отзывы и купоны
function renderCustomers() {
  const logged = !!getToken();
  $('#cus-body').querySelectorAll('form').forEach((f) => { f.hidden = !logged || (f.classList.contains('admin-only') && !isAdmin()); });
  document.querySelectorAll('#cus-body h3').forEach((h) => { h.hidden = !logged; });
  if (!logged) { $('#lc').innerHTML = `<p class="empty">${t('cus.loginHint')}</p>`; return; }
  const names = Object.fromEntries(state.products.map((p) => [p._id, p.name]));
  all('.sc').forEach((s) => { s.innerHTML = state.customers.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join(''); });
  $('#sk').innerHTML = state.coupons.map((k) => `<option value="${esc(k.code)}">${esc(k.code)} (-${k.discount}%)</option>`).join('');
  $('#lc').innerHTML = state.customers.map((c) => `<div class="item"><div>
      <b>${esc(c.name)}</b> <small>${esc(c.email)}</small><br><small>${esc(c.profile && c.profile.phone)} ${esc(c.profile && c.profile.address)}</small>
      ${c.coupons.map((k) => `<br><span class="badge">${esc(k.code)} -${k.discount}%</span>`).join('')}
      ${c.reviews.map((r) => `<br><small>${'★'.repeat(r.rating)} ${esc(names[r.productId] || '')}: ${esc(r.text)}</small>`).join('')}</div>
      ${isAdmin() ? `<button class="btn sm danger" data-d="${c.id}">${t('cat.delete')}</button>` : ''}</div>`).join('') || `<p class="empty">${t('cus.empty')}</p>`;
}
async function loadCustomers() {
  if (getToken()) {
    [state.customers, state.coupons] = await Promise.all([api('/customers').catch(() => []), api('/coupons').catch(() => [])]);
  } else {
    state.customers = []; state.coupons = [];
  }
  renderCustomers();
}
submit('#fc', '/customers', loadCustomers);
submit('#fr', '/reviews', loadCustomers);
submit('#fk', '/coupons', loadCustomers);
$('#fg').addEventListener('submit', async (e) => {
  e.preventDefault();
  const v = formData(e.target);
  await api(`/customers/${v.customerId}/coupons`, 'POST', { code: v.code }).then(() => toast(t('saved'), true)).then(loadCustomers).catch(() => {});
});
$('#lc').addEventListener('click', async (e) => {
  if (e.target.dataset.d && confirmDelete()) { await api('/customers/' + e.target.dataset.d, 'DELETE').catch(() => {}); loadCustomers(); }
});

// Аккаунт
function renderAccount() {
  const user = getUser();
  $('#who').textContent = user ? `${user.name} (${t('role.' + user.role)})` : t('acc.signin');
  $('#acc-forms').hidden = !!user;
  $('#acc-profile').hidden = !user;
  $('#fp').hidden = !isAdmin();
  if (user && state.profile) {
    const date = state.profile.createdAt ? new Date(state.profile.createdAt).toLocaleDateString(LOCALES[lang]) : '';
    $('#pr').innerHTML = `<dt>${t('f.cname')}</dt><dd>${esc(state.profile.name)}</dd><dt>${t('f.email')}</dt><dd>${esc(state.profile.email)}</dd>
      <dt>${t('acc.role')}</dt><dd>${t('role.' + state.profile.role)}</dd><dt>${t('acc.created')}</dt><dd>${date}</dd>`;
  }
}
async function loadProfile() {
  state.profile = getToken() ? await api('/profile').catch(() => null) : null;
  renderAccount();
}
function logout() {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  state.profile = null;
  refreshAll();
}
async function refreshAll() {
  renderAccount();
  await loadCatalog();
  await Promise.all([loadOrders(), loadCustomers(), loadProfile()]);
}

$('#fa').addEventListener('submit', async (e) => {
  e.preventDefault();
  await api('/register', 'POST', formData(e.target), { anonymous: true }).then(() => { e.target.reset(); toast(t('acc.registered'), true); }).catch(() => {});
});
$('#fl').addEventListener('submit', async (e) => {
  e.preventDefault();
  const d = await api('/login', 'POST', formData(e.target), { anonymous: true }).catch(() => null);
  if (!d) return;
  localStorage.setItem('token', d.token);
  localStorage.setItem('user', JSON.stringify(d.user));
  e.target.reset();
  toast(t('acc.loggedAs', { role: t('role.' + d.user.role) }), true);
  refreshAll();
});
$('#bo').addEventListener('click', logout);
$('#who').addEventListener('click', () => showTab('acc'));

// Страница с кодами ошибок API
['400 Bad Request', '401 Unauthorized', '403 Forbidden', '404 Not Found', '409 Conflict', '422 Unprocessable Content', '429 Too Many Requests', '500 Internal Server Error', '503 Service Unavailable']
  .forEach((label) => {
    const b = document.createElement('button');
    b.className = 'chip';
    b.textContent = label;
    b.addEventListener('click', async () => {
      const { status, data } = await api('/debug/' + label.slice(0, 3), 'GET', null, { raw: true });
      $('#resp').textContent = `HTTP ${status}\n` + JSON.stringify(data, null, 2);
    });
    $('#eb').append(b);
  });

// Язык и тема
all('.lang button').forEach((b) => b.addEventListener('click', () => {
  setLang(b.dataset.lang);
  renderCatalog(); renderOrders(); renderCustomers(); renderAccount();
}));
$('#theme').addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  localStorage.setItem('theme', next);
});

applyI18n();
refreshAll();
