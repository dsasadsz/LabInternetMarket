import { api, toastError } from '../core/api.js';
import { state, setState, isAdmin } from '../core/state.js';
import { t, pick, getLang, LOCALES } from '../core/i18n.js';
import { esc, formData, h } from '../core/dom.js';
import { toast } from '../core/toast.js';
import { skeletonRows, skeletonText } from '../ui/skeleton.js';
import { renderErrorView } from '../ui/errorView.js';
import { starsHTML } from '../ui/stars.js';
import { avatarElement } from '../ui/avatar.js';
import { mountPagination } from '../ui/pagination.js';
import { openModal, confirmDialog } from '../ui/modal.js';

let mounted = false;
let root = null;
let activeTab = 'users';
let loaded = {};
let usersPage = 1;
let usersQ = '';
let usersRole = '';
let ordersPage = 1;
let ordersStatus = '';
let ordersQ = '';
let productsPage = 1;
let productsQ = '';
let productsStatus = '';
let customersPage = 1;
const CUSTOMERS_PAGE_SIZE = 10;
let searchTimers = {};
let supportTimer = null;
let supportFailures = 0;
let supportPollCount = 0;
let threads = [];
let selectedThreadId = null;
let threadMessages = [];
let threadLastId = 0;
let threadLastDay = '';
let adminProductsItems = [];

function moneyOf(n) {
  return new Intl.NumberFormat({ ru: 'ru-RU', kk: 'kk-KZ', en: 'en-US' }[getLang()], { maximumFractionDigits: 0 }).format(Number(n) || 0) + ' ₸';
}
function fmtDate(iso) {
  if (!iso) return '—';
  return new Intl.DateTimeFormat(LOCALES[getLang()], { dateStyle: 'medium' }).format(new Date(iso));
}
function fmtTime(iso) {
  return new Intl.DateTimeFormat(LOCALES[getLang()], { hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
}
function providerLabel(provider) {
  const key = 'acc.provider.' + provider;
  const label = t(key);
  return label === key ? provider : label;
}
function debounce(key, fn, ms = 300) {
  clearTimeout(searchTimers[key]);
  searchTimers[key] = setTimeout(fn, ms);
}

// ---------- Статистика и графики ----------
function chartSvg(daily) {
  const byDate = new Map((daily || []).map((d) => [d.date, d]));
  const days = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    days.push({ date: key, orders: byDate.get(key)?.orders || 0, revenue: byDate.get(key)?.revenue || 0 });
  }
  const maxOrders = Math.max(1, ...days.map((d) => d.orders));
  const maxRevenue = Math.max(1, ...days.map((d) => d.revenue));
  const slot = 560 / 14;
  const bars = days.map((d, i) => {
    const hgt = d.orders ? Math.round((d.orders / maxOrders) * 90) : 0;
    const x = Math.round(i * slot + 6);
    return `<rect class="chart-bar" x="${x}" y="${118 - hgt}" width="${Math.round(slot - 12)}" height="${hgt}"><title>${esc(d.date)}: ${esc(d.orders)}</title></rect><text class="chart-label" x="${Math.round(i * slot + slot / 2)}" y="134" text-anchor="middle">${esc(d.date.slice(5))}</text>`;
  }).join('');
  const points = days.map((d, i) => `${Math.round(i * slot + slot / 2)},${118 - Math.round((d.revenue / maxRevenue) * 90)}`).join(' ');
  return `<svg viewBox="0 0 560 145" class="admin-chart-svg" role="img" aria-label="${esc(t('admin.ordersChart'))}"><line x1="0" y1="118" x2="560" y2="118" class="chart-axis"/><polyline class="chart-line" points="${points}"/>${bars}</svg>`;
}

async function loadStats() {
  try {
    const data = await api('/admin/stats');
    if (!mounted) return;
    const c = data.counts;
    root.querySelector('#admin-stats').innerHTML = `
      <div class="admin-stats-cards">
        <div class="admin-stat-card"><b>${esc(c.users)}</b><span>${esc(t('admin.users'))}</span></div>
        <div class="admin-stat-card"><b>${esc(c.sellers)}</b><span>${esc(t('role.seller'))}</span></div>
        <div class="admin-stat-card"><b>${esc(c.products)}</b><span>${esc(t('seller.statsProducts'))}</span></div>
        <div class="admin-stat-card"><b>${esc(c.orders)}</b><span>${esc(t('nav.orders'))}</span></div>
        <div class="admin-stat-card"><b>${esc(moneyOf(c.revenueMonth))}</b><span>${esc(t('admin.revenueMonth'))}</span></div>
      </div>
      <h3>${esc(t('admin.ordersChart'))}</h3>
      <div class="admin-chart">${chartSvg(data.daily)}</div>`;
  } catch (err) {
    if (mounted) toastError(err);
  }
}

async function loadAudit() {
  try {
    const rows = await api('/admin/audit?limit=50');
    if (!mounted) return;
    root.querySelector('#admin-audit').innerHTML = rows.length
      ? rows.map((a) => `<div class="item"><div><b>${esc(a.action)}</b> <small>${esc(a.target)}</small><br><small>${esc(a.adminName || '')} · ${esc(fmtDate(a.created_at))} ${esc(fmtTime(a.created_at))}</small></div></div>`).join('')
      : `<p class="empty">${esc(t('admin.noThreads'))}</p>`;
  } catch (err) {
    if (mounted) toastError(err);
  }
}

// ---------- Пользователи ----------
async function loadUsers() {
  const box = root.querySelector('#admin-users');
  if (box) box.innerHTML = skeletonRows(4);
  try {
    const params = new URLSearchParams({ page: String(usersPage), limit: '12' });
    if (usersQ) params.set('q', usersQ);
    if (usersRole) params.set('role', usersRole);
    const data = await api('/admin/users?' + params.toString());
    if (!mounted) return;
    if (!data.items.length) {
      box.innerHTML = `<p class="empty">${esc(t('admin.noUsers'))}</p>`;
    } else {
      box.innerHTML = `<div class="table-scroll"><table class="sales-table"><thead><tr>
        <th></th><th>${esc(t('f.cname'))}</th><th>${esc(t('f.email'))} / ${esc(t('f.phone'))}</th><th>${esc(t('acc.role'))}</th><th>${esc(t('acc.provider'))}</th><th>${esc(t('acc.created'))}</th><th>${esc(t('admin.lastSeen'))}</th><th>${esc(t('admin.blocked'))}</th>
        </tr></thead><tbody>
        ${data.items.map((u) => `<tr data-user-row="${esc(u.id)}">
          <td><span class="row-avatar" data-avatar-for="${esc(u.id)}"></span></td>
          <td><b>${esc(u.name)}</b></td>
          <td>${esc(u.email || '')}<br><small>${esc(u.phone || '')}</small></td>
          <td><span class="badge cat">${esc(t('role.' + u.role))}</span></td>
          <td>${esc(providerLabel(u.provider))}</td>
          <td>${esc(fmtDate(u.createdAt))}</td>
          <td>${esc(u.lastSeenAt ? fmtDate(u.lastSeenAt) : '—')}</td>
          <td>${u.isBlocked ? `<span class="badge low">${esc(t('admin.blocked'))}</span>` : ''}</td>
        </tr>`).join('')}
        </tbody></table></div>`;
      box.querySelectorAll('.row-avatar').forEach((slot) => {
        const user = data.items.find((u) => String(u.id) === slot.dataset.avatarFor);
        if (user) {
          slot.append(avatarElement(user, (e) => { e.stopPropagation(); openInspector(user.id); }));
        }
      });
    }
    mountPagination(root.querySelector('#admin-users-pagination'), {
      page: data.page,
      pages: data.pages,
      onChange: (next) => { usersPage = next; loadUsers(); }
    });
  } catch (err) {
    if (mounted && box) renderErrorView(box, { status: err.status || 503, message: err.message, onRetry: () => loadUsers() });
  }
}

async function openInspector(userId) {
  const body = h('div', { class: 'stack' });
  body.innerHTML = skeletonText();
  let closeModal = () => {};
  closeModal = openModal({ title: t('admin.inspector'), body, wide: true, actions: [{ label: t('close'), kind: 'soft', onClick: (close) => close() }] });

  let data;
  try {
    data = await api('/admin/users/' + userId);
  } catch (err) {
    toastError(err);
    closeModal();
    return;
  }
  if (!mounted) return;
  const { user, profile, orders, reviews, support, seller } = data;
  const purchases = [];
  const seen = new Set();
  for (const order of orders || []) {
    for (const item of order.items || []) {
      if (!seen.has(item.product_id)) {
        seen.add(item.product_id);
        purchases.push(item);
      }
    }
  }

  body.innerHTML = `
    <div class="user-head">
      <span id="inspector-avatar"></span>
      <div>
        <h2>${esc(user.name)}</h2>
        <span class="badge cat">${esc(t('role.' + user.role))}</span>
        ${user.isBlocked ? `<span class="badge low">${esc(t('admin.blocked'))}</span>` : ''}
      </div>
    </div>
    <dl>
      <dt>${esc(t('f.email'))}</dt><dd>${esc(user.email || '—')}</dd>
      <dt>${esc(t('f.phone'))}</dt><dd>${esc(user.phone || profile?.phone || '—')}</dd>
      <dt>${esc(t('acc.provider'))}</dt><dd>${esc(providerLabel(user.provider))}</dd>
      <dt>${esc(t('acc.created'))}</dt><dd>${esc(fmtDate(user.createdAt))}</dd>
      <dt>${esc(t('admin.lastSeen'))}</dt><dd>${esc(user.lastSeenAt ? fmtDate(user.lastSeenAt) : '—')}</dd>
    </dl>
    <h3>${esc(t('acc.delivery'))}</h3>
    <dl>
      <dt>${esc(t('f.phone'))}</dt><dd>${esc(profile?.phone || '—')}</dd>
      <dt>${esc(t('f.city'))}</dt><dd>${esc(profile?.city || '—')}</dd>
      <dt>${esc(t('f.address'))}</dt><dd>${esc(profile?.address || '—')}</dd>
    </dl>
    <h3>${esc(t('nav.orders'))} (${esc(orders.length)})</h3>
    ${orders.length ? orders.map((o) => `<div class="item"><div><b>${esc(t('ord.number', { id: o.id }))}</b> <span class="badge ${o.status === 'new' ? 'new' : ''}">${esc(t('status.' + o.status))}</span> ${esc(moneyOf(o.total))}<br><small>${(o.items || []).map((i) => esc(pick(i.title)) + ' × ' + esc(i.quantity)).join(', ')}</small></div></div>`).join('') : `<p class="muted">${esc(t('ord.empty'))}</p>`}
    <h3>${esc(t('user.purchases'))}</h3>
    ${purchases.length ? purchases.map((i) => `<div class="order-line"><span>${esc(pick(i.title))}</span></div>`).join('') : `<p class="muted">${esc(t('user.noPurchases'))}</p>`}
    <h3>${esc(t('user.reviewsWritten'))}</h3>
    ${reviews.length ? reviews.map((r) => `<div class="item"><div>${starsHTML(r.rating)} <b>${esc(pick(r.productTitle))}</b><br><small>${esc(r.text)}</small></div></div>`).join('') : `<p class="muted">${esc(t('product.noReviews'))}</p>`}
    ${seller ? `<h3>${esc(t('seller.tabProducts'))}</h3><p>${starsHTML(Math.round(seller.ratingAvg || 0))} ${seller.ratingAvg === null ? '—' : Number(seller.ratingAvg).toFixed(1)} (${esc(seller.ratingCount)})</p>${seller.products.map((p) => `<div class="order-line"><span><a class="product-title-link" href="#/product/${esc(p._id)}">${esc(pick(p.name))}</a></span><span>${esc(p.status)}</span></div>`).join('')}` : ''}
    <h3>${esc(t('support.title'))}</h3>
    <p class="muted">${support.lastMessage ? esc(support.lastMessage.text) : esc(t('admin.noThreads'))} ${support.unreadCount ? `<span class="badge low">${esc(support.unreadCount)}</span>` : ''}</p>
    <div class="acts">
      <button class="btn soft" id="inspector-chat" type="button">${esc(t('admin.openChat'))}</button>
    </div>
    <h3>${esc(t('acc.security'))}</h3>
    <div class="row">
      <button class="btn ${user.isBlocked ? 'soft' : 'danger'}" id="inspector-block" type="button">${esc(user.isBlocked ? t('admin.unblock') : t('admin.block'))}</button>
      <label class="form-field">${esc(t('acc.role'))}
        <select id="inspector-role" ${['customer', 'seller'].includes(user.role) ? '' : 'disabled'}>
          <option value="customer" ${user.role === 'customer' ? 'selected' : ''}>${esc(t('role.customer'))}</option>
          <option value="seller" ${user.role === 'seller' ? 'selected' : ''}>${esc(t('role.seller'))}</option>
        </select>
      </label>
      <button class="btn" id="inspector-role-save" type="button" ${['customer', 'seller'].includes(user.role) ? '' : 'disabled'}>${esc(t('admin.saveChanges'))}</button>
    </div>`;

  body.querySelector('#inspector-avatar')?.append(avatarElement(user, null, { large: true }));

  body.querySelector('#inspector-chat')?.addEventListener('click', () => {
    closeModal();
    switchTab('support');
    selectThread(user.id);
  });
  body.querySelector('#inspector-block')?.addEventListener('click', async () => {
    const nextBlocked = !user.isBlocked;
    if (!await confirmDialog(`${nextBlocked ? t('admin.block') : t('admin.unblock')} ${user.name}?`)) return;
    try {
      await api('/admin/users/' + user.id, 'PATCH', { isBlocked: nextBlocked });
      toast(t('saved'), true);
      closeModal();
      loadUsers();
    } catch (err) { toastError(err); }
  });
  body.querySelector('#inspector-role-save')?.addEventListener('click', async () => {
    const role = body.querySelector('#inspector-role').value;
    if (role === user.role) return;
    if (!await confirmDialog(`${t('acc.role')}: ${t('role.' + role)}?`)) return;
    try {
      await api('/admin/users/' + user.id, 'PATCH', { role });
      toast(t('saved'), true);
      closeModal();
      loadUsers();
    } catch (err) { toastError(err); }
  });
}

// ---------- Заказы ----------
async function loadAdminOrders() {
  const box = root.querySelector('#admin-orders');
  if (box) box.innerHTML = skeletonRows(4);
  try {
    const params = new URLSearchParams({ page: String(ordersPage), limit: '12' });
    if (ordersStatus) params.set('status', ordersStatus);
    if (ordersQ) params.set('q', ordersQ);
    const data = await api('/admin/orders?' + params.toString());
    if (!mounted) return;
    if (!data.items.length) {
      box.innerHTML = `<p class="empty">${esc(t('ord.empty'))}</p>`;
    } else {
      box.innerHTML = data.items.map((o) => `<div class="item">
        <div class="order-row-main">
          <b>${esc(t('ord.number', { id: o.id }))}</b> <span class="badge ${o.status === 'new' ? 'new' : ''}">${esc(t('status.' + o.status))}</span>
          <small>${esc(fmtDate(o.created_at))}</small><br>
          <span class="price">${esc(moneyOf(o.total))}</span> <small>${esc(o.customer || '')}</small>
          <div class="order-details" data-order-details="${esc(o.id)}" hidden>
            ${(o.items || []).map((i) => `<div class="order-line"><span><a class="product-title-link" href="#/product/${esc(i.product_id)}">${esc(pick(i.title))}</a> × ${esc(i.quantity)}</span><span>${esc(moneyOf(i.unit_price * i.quantity))}</span></div>`).join('')}
          </div>
        </div>
        <div class="acts">
          <button class="btn sm soft" type="button" data-expand-order="${esc(o.id)}">›</button>
          <button class="btn sm soft" type="button" data-status="paid" data-order="${esc(o.id)}">${esc(t('ord.paid'))}</button>
          <button class="btn sm soft" type="button" data-status="shipped" data-order="${esc(o.id)}">${esc(t('ord.shipped'))}</button>
          <button class="btn sm danger" type="button" data-delete-order="${esc(o.id)}">${esc(t('cat.delete'))}</button>
        </div>
      </div>`).join('');
    }
    mountPagination(root.querySelector('#admin-orders-pagination'), {
      page: data.page,
      pages: data.pages,
      onChange: (next) => { ordersPage = next; loadAdminOrders(); }
    });
  } catch (err) {
    if (mounted && box) renderErrorView(box, { status: err.status || 503, message: err.message, onRetry: () => loadAdminOrders() });
  }
}

// ---------- Товары ----------
async function loadAdminProducts() {
  const box = root.querySelector('#admin-products');
  if (box) box.innerHTML = skeletonRows(4);
  try {
    const params = new URLSearchParams({ page: String(productsPage), limit: '12' });
    if (productsStatus) params.set('status', productsStatus);
    if (productsQ) params.set('q', productsQ);
    const data = await api('/admin/products?' + params.toString());
    if (!mounted) return;
    adminProductsItems = data.items;
    if (!data.items.length) {
      box.innerHTML = `<p class="empty">${esc(t('cat.empty'))}</p>`;
    } else {
      box.innerHTML = data.items.map((p) => `<div class="item">
        ${p.images?.[0] ? `<img class="seller-thumb" src="${esc(p.images[0])}" alt="" loading="lazy" decoding="async">` : ''}
        <div class="order-row-main">
          <b><a class="product-title-link" href="#/product/${esc(p._id)}">${esc(pick(p.name))}</a></b>
          <span class="badge ${p.status === 'active' ? '' : 'new'}">${esc(p.status === 'active' ? t('seller.active') : t('seller.hidden'))}</span><br>
          <span class="catalog-seller"><span class="row-avatar" data-seller-avatar="${esc(p.seller?.id ?? '')}"></span>${esc(p.seller?.name || '')}</span>
          <span class="price">${esc(moneyOf(p.price))}</span> <small>${esc(t('f.stock'))}: ${esc(p.stock)}</small>
        </div>
        <div class="acts">
          <button class="btn sm soft" type="button" data-toggle-product="${esc(p._id)}">${esc(p.status === 'active' ? t('seller.hide') : t('seller.show'))}</button>
          <button class="btn sm danger" type="button" data-delete-product="${esc(p._id)}">${esc(t('cat.delete'))}</button>
        </div>
      </div>`).join('');
      box.querySelectorAll('.row-avatar').forEach((slot) => {
        const sellerId = slot.dataset.sellerAvatar;
        const product = data.items.find((p) => String(p.seller?.id) === sellerId);
        if (product?.seller) {
          slot.append(avatarElement(product.seller, () => openInspector(product.seller.id)));
        }
      });
    }
    mountPagination(root.querySelector('#admin-products-pagination'), {
      page: data.page,
      pages: data.pages,
      onChange: (next) => { productsPage = next; loadAdminProducts(); }
    });
  } catch (err) {
    if (mounted && box) renderErrorView(box, { status: err.status || 503, message: err.message, onRetry: () => loadAdminProducts() });
  }
}

// ---------- Поддержка ----------
function threadBubble(message) {
  const mine = message.senderRole === 'admin';
  const bubble = h('div', { class: 'support-bubble' + (mine ? ' mine' : '') });
  bubble.append(document.createTextNode(message.text));
  const time = h('span', { class: 'support-time' });
  time.textContent = fmtTime(message.createdAt);
  bubble.append(time);
  return bubble;
}

function drawThread() {
  const box = root?.querySelector('#support-thread-messages');
  if (!box) return;
  box.replaceChildren();
  let lastDay = '';
  for (const message of threadMessages) {
    const day = fmtDate(message.createdAt);
    if (day !== lastDay) {
      const sep = h('div', { class: 'support-day' });
      sep.textContent = day;
      box.append(sep);
      lastDay = day;
    }
    box.append(threadBubble(message));
  }
  threadLastDay = lastDay;
  box.scrollTop = box.scrollHeight;
}

function appendThreadMessages(fresh) {
  const box = root?.querySelector('#support-thread-messages');
  if (!box) return;
  const stick = box.scrollHeight - box.scrollTop - box.clientHeight < 60;
  for (const message of fresh) {
    if (threadMessages.some((m) => m.id === message.id)) continue;
    threadMessages.push(message);
    threadLastId = Math.max(threadLastId, message.id || 0);
    const day = fmtDate(message.createdAt);
    if (day !== threadLastDay) {
      const sep = h('div', { class: 'support-day' });
      sep.textContent = day;
      box.append(sep);
      threadLastDay = day;
    }
    box.append(threadBubble(message));
  }
  if (stick) box.scrollTop = box.scrollHeight;
}

function renderThreads() {
  const box = root?.querySelector('#support-threads');
  if (!box) return;
  if (!threads.length) {
    box.innerHTML = `<p class="empty">${esc(t('admin.noThreads'))}</p>`;
    return;
  }
  box.replaceChildren(...threads.map((thread) => {
    const btn = h('button', {
      class: 'thread-item' + (thread.userId === selectedThreadId ? ' on' : ''),
      type: 'button',
      onclick: () => selectThread(thread.userId)
    });
    const avatarSlot = h('span', { class: 'thread-avatar' });
    if (thread.user?.id) {
      avatarSlot.append(avatarElement(thread.user, (e) => { e.stopPropagation(); openInspector(thread.user.id); }));
    }
    const main = h('span', null);
    main.append(h('b', null, thread.user?.name || String(thread.userId)), h('br'));
    main.append(document.createTextNode(thread.lastMessage?.text || ''));
    btn.append(avatarSlot, main);
    if (thread.unreadCount > 0) btn.append(h('span', { class: 'thread-unread' }, String(thread.unreadCount)));
    return btn;
  }));
}

async function reloadThreads() {
  try {
    threads = await api('/admin/support/threads');
    if (!mounted) return;
    renderThreads();
  } catch (err) { /* список обновится при следующем опросе */ }
}

function scheduleSupportPoll() {
  clearTimeout(supportTimer);
  const base = 4000;
  const delay = document.hidden ? 5000 : (supportFailures ? Math.min(30000, base * Math.pow(2, supportFailures - 1)) : base);
  supportTimer = setTimeout(pollSupport, delay);
}

async function pollSupport() {
  if (!mounted || document.hidden || activeTab !== 'support') {
    if (mounted && activeTab === 'support') scheduleSupportPoll();
    return;
  }
  try {
    if (selectedThreadId) {
      const data = await api(`/admin/support/threads/${selectedThreadId}/messages?after=${threadLastId}`);
      if (mounted) appendThreadMessages(data.items || []);
    }
    supportFailures = 0;
    supportPollCount += 1;
    if (supportPollCount % 4 === 0) await reloadThreads();
  } catch (e) {
    supportFailures += 1;
  }
  if (mounted && activeTab === 'support') scheduleSupportPoll();
}

async function selectThread(userId) {
  selectedThreadId = userId;
  threadMessages = [];
  threadLastId = 0;
  threadLastDay = '';
  renderThreads();
  const box = root.querySelector('#support-thread-messages');
  if (box) box.replaceChildren();
  const title = root.querySelector('#support-thread-title');
  const thread = threads.find((x) => x.userId === userId);
  if (title) title.textContent = thread?.user?.name || String(userId);
  try {
    const data = await api(`/admin/support/threads/${userId}/messages?after=0`);
    if (!mounted || selectedThreadId !== userId) return;
    appendThreadMessages(data.items || []);
    drawThread();
    reloadThreads();
  } catch (err) {
    if (mounted) toastError(err);
  }
  scheduleSupportPoll();
}

// ---------- Покупатели и купоны (лабораторный вид) ----------
function renderCustomers() {
  if (!mounted || !root) return;
  const names = Object.fromEntries(state.products.map((p) => [p._id, pick(p.name)]));
  root.querySelectorAll('.sc').forEach((s) => { s.innerHTML = state.customers.map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join(''); });
  root.querySelectorAll('.sp2').forEach((s) => { s.innerHTML = state.products.map((p) => `<option value="${esc(p._id)}">${esc(pick(p.name))}</option>`).join(''); });
  const sk = root.querySelector('#sk');
  if (sk) sk.innerHTML = state.coupons.map((k) => `<option value="${esc(k.code)}">${esc(k.code)} (-${esc(k.discount)}%)</option>`).join('');

  const pages = Math.max(1, Math.ceil(state.customers.length / CUSTOMERS_PAGE_SIZE));
  if (customersPage > pages) customersPage = pages;
  const pageCustomers = state.customers.slice((customersPage - 1) * CUSTOMERS_PAGE_SIZE, customersPage * CUSTOMERS_PAGE_SIZE);
  root.querySelector('#lc').innerHTML = pageCustomers.map((c) => `<div class="item"><div>
      <b>${esc(c.name)}</b> <small>${esc(c.email)}</small><br><small>${esc(c.profile?.phone)} ${esc(c.profile?.address)}</small>
      ${(c.coupons || []).map((k) => `<br><span class="badge">${esc(k.code)} -${esc(k.discount)}%</span>`).join('')}
      ${(c.reviews || []).map((r) => `<br><small>${starsHTML(r.rating)} ${esc(names[r.productId] || '')}: ${esc(r.text)}</small>`).join('')}</div>
      <button class="btn sm danger" data-d="${esc(c.id)}">${esc(t('cat.delete'))}</button></div>`).join('') || `<p class="empty">${esc(t('cus.empty'))}</p>`;
  mountPagination(root.querySelector('#customers-pagination'), {
    page: customersPage,
    pages,
    onChange: (next) => { customersPage = next; renderCustomers(); }
  });
}

async function loadCustomersTab() {
  const lc = root.querySelector('#lc');
  if (lc) lc.innerHTML = skeletonRows(4);
  try {
    const [customers, coupons, productsRes] = await Promise.all([
      api('/customers'),
      api('/coupons'),
      api('/products?limit=48')
    ]);
    if (!mounted) return;
    const products = Array.isArray(productsRes) ? productsRes : productsRes.items || [];
    setState({ customers, coupons, products });
    root?.querySelector('#cus-error')?.replaceChildren();
    renderCustomers();
  } catch (err) {
    if (!mounted || !root) return;
    renderErrorView(root.querySelector('#cus-error'), { status: err.status || 503, message: err.message, onRetry: () => loadCustomersTab() });
  }
}

// ---------- Вкладки и монтирование ----------
function switchTab(tab) {
  activeTab = tab;
  root.querySelectorAll('[data-atab]').forEach((btn) => {
    const on = btn.dataset.atab === tab;
    btn.classList.toggle('on', on);
    btn.setAttribute('aria-selected', String(on));
  });
  for (const name of ['users', 'orders', 'support', 'products', 'customers']) {
    const panel = root.querySelector(`#admin-panel-${name}`);
    if (panel) panel.hidden = name !== tab;
  }
  if (!loaded[tab]) {
    loaded[tab] = true;
    if (tab === 'users') { loadStats(); loadUsers(); loadAudit(); }
    if (tab === 'orders') loadAdminOrders();
    if (tab === 'support') { reloadThreads(); scheduleSupportPoll(); }
    if (tab === 'products') loadAdminProducts();
    if (tab === 'customers') loadCustomersTab();
  } else if (tab === 'support') {
    scheduleSupportPoll();
  }
}

function mount(container, ctx = {}) {
  mounted = true;
  root = container;
  loaded = {};
  usersPage = 1;
  ordersPage = 1;
  productsPage = 1;
  customersPage = 1;
  threads = [];
  selectedThreadId = ctx.query?.userId ? Number(ctx.query.userId) : null;
  threadMessages = [];
  threadLastId = 0;
  const pathTab = String(ctx.path || '').split('/')[2] || 'users';
  activeTab = ['users', 'orders', 'support', 'products', 'customers'].includes(pathTab) ? pathTab : 'users';

  container.innerHTML = `
    <div class="wrap page-main">
      <section class="panel">
        <h1>${esc(t('nav.admin'))}</h1>
        <div class="admin-layout">
          <nav class="admin-tabs" aria-label="${esc(t('nav.admin'))}">
            <button class="tab-btn${activeTab === 'users' ? ' on' : ''}" type="button" role="tab" aria-selected="${activeTab === 'users'}" data-atab="users">${esc(t('admin.users'))}</button>
            <button class="tab-btn${activeTab === 'orders' ? ' on' : ''}" type="button" role="tab" aria-selected="${activeTab === 'orders'}" data-atab="orders">${esc(t('nav.orders'))}</button>
            <button class="tab-btn${activeTab === 'support' ? ' on' : ''}" type="button" role="tab" aria-selected="${activeTab === 'support'}" data-atab="support">${esc(t('support.title'))}</button>
            <button class="tab-btn${activeTab === 'products' ? ' on' : ''}" type="button" role="tab" aria-selected="${activeTab === 'products'}" data-atab="products">${esc(t('seller.statsProducts'))}</button>
            <button class="tab-btn${activeTab === 'customers' ? ' on' : ''}" type="button" role="tab" aria-selected="${activeTab === 'customers'}" data-atab="customers">${esc(t('nav.customers'))}</button>
          </nav>
          <div>
            <div id="admin-panel-users" ${activeTab === 'users' ? '' : 'hidden'}>
              <div id="admin-stats">${skeletonText()}</div>
              <div class="row">
                <input id="admin-users-q" type="search" placeholder="${esc(t('admin.search'))}" aria-label="${esc(t('admin.search'))}">
                <select id="admin-users-role" aria-label="${esc(t('acc.role'))}">
                  <option value="">${esc(t('admin.allRoles'))}</option>
                  <option value="admin">${esc(t('role.admin'))}</option>
                  <option value="customer">${esc(t('role.customer'))}</option>
                  <option value="seller">${esc(t('role.seller'))}</option>
                </select>
              </div>
              <div id="admin-users">${skeletonRows(4)}</div>
              <div id="admin-users-pagination"></div>
              <h2 class="admin-audit-title">${esc(t('admin.audit'))}</h2>
              <div id="admin-audit">${skeletonText()}</div>
            </div>
            <div id="admin-panel-orders" ${activeTab === 'orders' ? '' : 'hidden'}>
              <div class="row">
                <input id="admin-orders-q" type="search" placeholder="${esc(t('admin.search'))}" aria-label="${esc(t('admin.search'))}">
                <select id="admin-orders-status" aria-label="${esc(t('seller.status'))}">
                  <option value="">${esc(t('admin.allStatuses'))}</option>
                  <option value="new">${esc(t('status.new'))}</option>
                  <option value="paid">${esc(t('status.paid'))}</option>
                  <option value="shipped">${esc(t('status.shipped'))}</option>
                </select>
              </div>
              <div id="admin-orders">${skeletonRows(4)}</div>
              <div id="admin-orders-pagination"></div>
            </div>
            <div id="admin-panel-support" ${activeTab === 'support' ? '' : 'hidden'}>
              <div class="support-inbox">
                <div id="support-threads">${skeletonRows(3)}</div>
                <div>
                  <h2 id="support-thread-title">${esc(t('support.title'))}</h2>
                  <div class="support-messages support-thread-box" id="support-thread-messages"></div>
                  <form id="support-reply-form" class="support-form">
                    <div class="support-form-row">
                      <textarea id="support-reply-text" rows="2" maxlength="1000" placeholder="${esc(t('support.placeholder'))}" aria-label="${esc(t('support.placeholder'))}"></textarea>
                      <button class="btn sm" type="submit">${esc(t('auth.send'))}</button>
                    </div>
                  </form>
                </div>
              </div>
            </div>
            <div id="admin-panel-products" ${activeTab === 'products' ? '' : 'hidden'}>
              <div class="row">
                <input id="admin-products-q" type="search" placeholder="${esc(t('admin.search'))}" aria-label="${esc(t('admin.search'))}">
                <select id="admin-products-status" aria-label="${esc(t('seller.status'))}">
                  <option value="">${esc(t('admin.allStatuses'))}</option>
                  <option value="active">${esc(t('seller.active'))}</option>
                  <option value="hidden">${esc(t('seller.hidden'))}</option>
                </select>
              </div>
              <div id="admin-products">${skeletonRows(4)}</div>
              <div id="admin-products-pagination"></div>
            </div>
            <div id="admin-panel-customers" ${activeTab === 'customers' ? '' : 'hidden'}>
              <h2>${esc(t('cus.title'))}</h2><p class="sub">${esc(t('cus.sub'))}</p>
              <form id="fc" class="row">
                <input name="name" placeholder="${esc(t('f.cname'))}" aria-label="${esc(t('f.cname'))}" required>
                <input name="email" type="email" placeholder="${esc(t('f.email'))}" aria-label="${esc(t('f.email'))}" required>
                <input name="phone" placeholder="${esc(t('f.phone'))}" aria-label="${esc(t('f.phone'))}">
                <input name="address" placeholder="${esc(t('f.address'))}" aria-label="${esc(t('f.address'))}">
                <button class="btn">${esc(t('cus.add'))}</button>
              </form>
              <h3>${esc(t('cus.reviewTitle'))}</h3>
              <form id="fr" class="row">
                <select name="customerId" class="sc" aria-label="${esc(t('f.cname'))}"></select>
                <select name="productId" class="sp2" aria-label="${esc(t('f.name'))}"></select>
                <input name="rating" type="number" min="1" max="5" placeholder="${esc(t('f.rating'))}" aria-label="${esc(t('f.rating'))}" required>
                <input name="text" placeholder="${esc(t('f.text'))}" aria-label="${esc(t('f.text'))}" required>
                <button class="btn">${esc(t('cus.review'))}</button>
              </form>
              <h3>${esc(t('cus.couponsTitle'))}</h3>
              <form id="fk" class="row">
                <input name="code" placeholder="${esc(t('f.code'))}" aria-label="${esc(t('f.code'))}" required>
                <input name="discount" type="number" min="1" max="90" placeholder="${esc(t('f.discount'))}" aria-label="${esc(t('f.discount'))}" required>
                <button class="btn soft">${esc(t('cus.createCoupon'))}</button>
              </form>
              <form id="fg" class="row">
                <select name="customerId" class="sc" aria-label="${esc(t('f.cname'))}"></select>
                <select name="code" id="sk" aria-label="${esc(t('f.code'))}"></select>
                <button class="btn soft">${esc(t('cus.giveCoupon'))}</button>
              </form>
              <div id="lc">${skeletonRows(4)}</div>
              <div id="customers-pagination"></div>
              <div id="cus-error"></div>
            </div>
          </div>
        </div>
      </section>
    </div>`;

  container.querySelectorAll('[data-atab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.atab;
      window.history.replaceState(null, '', '#/admin/' + tab);
      switchTab(tab);
    });
  });

  container.querySelector('#admin-users-q')?.addEventListener('input', (e) => {
    debounce('usersQ', () => { usersQ = e.target.value.trim(); usersPage = 1; loadUsers(); });
  });
  container.querySelector('#admin-users-role')?.addEventListener('change', (e) => {
    usersRole = e.target.value;
    usersPage = 1;
    loadUsers();
  });
  container.querySelector('#admin-users')?.addEventListener('click', (e) => {
    const row = e.target.closest('[data-user-row]');
    if (row) openInspector(Number(row.dataset.userRow));
  });

  container.querySelector('#admin-orders-q')?.addEventListener('input', (e) => {
    debounce('ordersQ', () => { ordersQ = e.target.value.trim(); ordersPage = 1; loadAdminOrders(); });
  });
  container.querySelector('#admin-orders-status')?.addEventListener('change', (e) => {
    ordersStatus = e.target.value;
    ordersPage = 1;
    loadAdminOrders();
  });
  container.querySelector('#admin-orders')?.addEventListener('click', async (e) => {
    const expandId = e.target.dataset.expandOrder;
    if (expandId) {
      const details = container.querySelector(`[data-order-details="${expandId}"]`);
      if (details) details.hidden = !details.hidden;
      return;
    }
    const status = e.target.dataset.status;
    const orderId = e.target.dataset.order;
    if (status && orderId) {
      try { await api(`/orders/${orderId}/status`, 'PUT', { status }); loadAdminOrders(); }
      catch (err) { toastError(err); }
      return;
    }
    const deleteId = e.target.dataset.deleteOrder;
    if (deleteId && await confirmDialog(t('confirm'))) {
      try { await api('/orders/' + deleteId, 'DELETE'); loadAdminOrders(); }
      catch (err) { toastError(err); }
    }
  });

  container.querySelector('#admin-products-q')?.addEventListener('input', (e) => {
    debounce('productsQ', () => { productsQ = e.target.value.trim(); productsPage = 1; loadAdminProducts(); });
  });
  container.querySelector('#admin-products-status')?.addEventListener('change', (e) => {
    productsStatus = e.target.value;
    productsPage = 1;
    loadAdminProducts();
  });
  container.querySelector('#admin-products')?.addEventListener('click', async (e) => {
    const toggleId = e.target.dataset.toggleProduct;
    const deleteId = e.target.dataset.deleteProduct;
    const product = toggleId || deleteId
      ? adminProductsItems.find((p) => p._id === (toggleId || deleteId))
      : null;
    if (toggleId && product) {
      try {
        await api('/products/' + toggleId, 'PUT', {
          name: product.name, description: product.description, price: product.price, stock: product.stock,
          category: product.category, images: product.images, status: product.status === 'active' ? 'hidden' : 'active'
        });
        loadAdminProducts();
      } catch (err) { toastError(err); }
      return;
    }
    if (deleteId && await confirmDialog(t('confirm'))) {
      try { await api('/products/' + deleteId, 'DELETE'); loadAdminProducts(); }
      catch (err) { toastError(err); }
    }
  });

  container.querySelector('#support-reply-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!selectedThreadId) return;
    const textarea = container.querySelector('#support-reply-text');
    const text = textarea.value.trim();
    if (!text) return;
    try {
      const saved = await api(`/admin/support/threads/${selectedThreadId}/messages`, 'POST', { text });
      textarea.value = '';
      appendThreadMessages([saved]);
      reloadThreads();
    } catch (err) { toastError(err); }
  });

  const submitTo = (sel, path) => container.querySelector(sel)?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api(path, 'POST', formData(e.target));
      e.target.reset();
      toast(t('saved'), true);
      loadCustomersTab();
    } catch (err) { toastError(err); }
  });
  submitTo('#fc', '/customers');
  submitTo('#fr', '/reviews');
  submitTo('#fk', '/coupons');
  container.querySelector('#fg')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = formData(e.target);
    try {
      await api(`/customers/${v.customerId}/coupons`, 'POST', { code: v.code });
      toast(t('saved'), true);
      loadCustomersTab();
    } catch (err) { toastError(err); }
  });
  container.querySelector('#lc')?.addEventListener('click', async (e) => {
    if (e.target.dataset.d && await confirmDialog(t('confirm'))) {
      try { await api('/customers/' + e.target.dataset.d, 'DELETE'); } catch (err) { toastError(err); return; }
      loadCustomersTab();
    }
  });

  switchTab(activeTab);
  if (activeTab === 'support' && selectedThreadId) {
    reloadThreads().then(() => selectThread(selectedThreadId));
  }
}

function unmount() {
  mounted = false;
  root = null;
  clearTimeout(supportTimer);
  Object.values(searchTimers).forEach((id) => clearTimeout(id));
}

export { mount, unmount };
