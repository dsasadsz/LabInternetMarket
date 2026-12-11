import { api, toastError } from '../../core/api.js';
import { t, pick } from '../../core/i18n.js';
import { esc, h } from '../../core/dom.js';
import { toast } from '../../core/toast.js';
import { skeletonRows, skeletonText } from '../../ui/skeleton.js';
import { renderErrorView } from '../../ui/errorView.js';
import { starsHTML } from '../../ui/stars.js';
import { avatarElement } from '../../ui/avatar.js';
import { mountPagination } from '../../ui/pagination.js';
import { openModal, confirmDialog } from '../../ui/modal.js';
import { dataTable } from '../../ui/table.js';
import { emptyState } from '../../ui/emptyState.js';
import { ctx, moneyOf, fmtDate, debounce } from './shared.js';

function providerLabel(provider) {
  const key = 'acc.provider.' + provider;
  const label = t(key);
  return label === key ? provider : label;
}

async function loadUsers() {
  const box = ctx.root.querySelector('#admin-users');
  if (box) box.innerHTML = skeletonRows(4);
  try {
    const params = new URLSearchParams({ page: String(ctx.usersPage), limit: '12' });
    if (ctx.usersQ) params.set('q', ctx.usersQ);
    if (ctx.usersRole) params.set('role', ctx.usersRole);
    const data = await api('/admin/users?' + params.toString());
    if (!ctx.mounted) return;
    if (!data.items.length) {
      box.replaceChildren(emptyState({ icon: 'user', title: t('admin.noUsers') }));
    } else {
      const table = dataTable({
        compact: true,
        rowAttributes: (u) => ({ 'data-user-row': String(u.id) }),
        columns: [
          { key: 'avatar', label: '', render: (u) => h('span', { class: 'row-avatar', dataset: { avatarFor: u.id } }) },
          { key: 'name', label: t('f.cname'), render: (u) => h('b', null, u.name) },
          { key: 'contacts', label: t('f.email') + ' / ' + t('f.phone'), render: (u) => h('span', null, u.email || '', h('br'), h('small', null, u.phone || '')) },
          { key: 'role', label: t('acc.role'), render: (u) => h('span', { class: 'badge cat' }, t('role.' + u.role)) },
          { key: 'provider', label: t('acc.provider'), render: (u) => providerLabel(u.provider) },
          { key: 'createdAt', label: t('acc.created'), render: (u) => fmtDate(u.createdAt) },
          { key: 'lastSeenAt', label: t('admin.lastSeen'), render: (u) => (u.lastSeenAt ? fmtDate(u.lastSeenAt) : '—') },
          { key: 'blocked', label: t('admin.blocked'), render: (u) => (u.isBlocked ? h('span', { class: 'badge low' }, t('admin.blocked')) : u.lockedUntil && new Date(u.lockedUntil) > new Date() ? h('span', { class: 'badge new' }, t('admin.lockedUntil')) : '') }
        ],
        rows: data.items
      });
      box.replaceChildren(table);
      box.querySelectorAll('.row-avatar').forEach((slot) => {
        const user = data.items.find((u) => String(u.id) === slot.dataset.avatarFor);
        if (user) {
          slot.append(avatarElement(user, (e) => { e.stopPropagation(); openInspector(user.id); }));
        }
      });
    }
    mountPagination(ctx.root.querySelector('#admin-users-pagination'), {
      page: data.page,
      pages: data.pages,
      onChange: (next) => { ctx.usersPage = next; loadUsers(); }
    });
  } catch (err) {
    if (ctx.mounted && box) renderErrorView(box, { status: err.status || 503, message: err.message, onRetry: () => loadUsers() });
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
  if (!ctx.mounted) return;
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
  const locked = user.lockedUntil && new Date(user.lockedUntil) > new Date();

  body.innerHTML = `
    <div class="user-head">
      <span id="inspector-avatar"></span>
      <div>
        <h2>${esc(user.name)}</h2>
        <span class="badge cat">${esc(t('role.' + user.role))}</span>
        ${user.sellerVerified ? `<span class="badge">${esc(t('verified.badge'))}</span>` : ''}
        ${user.isBlocked ? `<span class="badge low">${esc(t('admin.blocked'))}</span>` : ''}
        ${locked ? `<span class="badge new">${esc(t('admin.lockedUntil'))}: ${esc(fmtDate(user.lockedUntil))}</span>` : ''}
      </div>
    </div>
    <dl>
      <dt>${esc(t('f.email'))}</dt><dd>${esc(user.email || '—')}</dd>
      <dt>${esc(t('f.phone'))}</dt><dd>${esc(user.phone || profile?.phone || '—')}</dd>
      <dt>${esc(t('acc.provider'))}</dt><dd>${esc(providerLabel(user.provider))}</dd>
      <dt>${esc(t('acc.created'))}</dt><dd>${esc(fmtDate(user.createdAt))}</dd>
      <dt>${esc(t('admin.lastSeen'))}</dt><dd>${esc(user.lastSeenAt ? fmtDate(user.lastSeenAt) : '—')}</dd>
      <dt>${esc(t('admin.failedAttempts'))}</dt><dd>${esc(user.failedLoginCount || 0)}</dd>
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
      ${locked ? `<button class="btn soft" id="inspector-unlock" type="button">${esc(t('admin.unlock'))}</button>` : ''}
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
    ctx.switchTab?.('support');
    ctx.selectThread?.(user.id);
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
  body.querySelector('#inspector-unlock')?.addEventListener('click', async () => {
    if (!await confirmDialog(t('admin.unlock') + ' ' + user.name + '?')) return;
    try {
      await api('/admin/users/' + user.id, 'PATCH', { unlock: true });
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

function bindEvents() {
  const root = ctx.root;
  root.querySelector('#admin-users-q')?.addEventListener('input', (e) => {
    debounce('usersQ', () => { ctx.usersQ = e.target.value.trim(); ctx.usersPage = 1; loadUsers(); });
  });
  root.querySelector('#admin-users-role')?.addEventListener('change', (e) => {
    ctx.usersRole = e.target.value;
    ctx.usersPage = 1;
    loadUsers();
  });
  root.querySelector('#admin-users')?.addEventListener('click', (e) => {
    const row = e.target.closest('[data-user-row]');
    if (row) openInspector(Number(row.dataset.userRow));
  });
}

export { loadUsers, openInspector, bindEvents };
