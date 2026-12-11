import { api, toastError } from '../core/api.js';
import { t, pick, getLang, LOCALES, money } from '../core/i18n.js';
import { esc, h } from '../core/dom.js';
import { toast } from '../core/toast.js';
import { skeletonRows } from '../ui/skeleton.js';
import { renderErrorView } from '../ui/errorView.js';
import { mountPagination } from '../ui/pagination.js';
import { navigate } from '../core/router.js';
import { confirmDialog, openModal } from '../ui/modal.js';
import { cabinetLayout } from '../ui/cabinetLayout.js';
import { timelineElement } from '../ui/timeline.js';
import { emptyState } from '../ui/emptyState.js';

let mounted = false;
let root = null;
let ordersData = null;
let ordersPage = 1;
let expanded = new Set();
let payingOrderId = null;
let myReturns = [];

function moneyOf(n) {
  return new Intl.NumberFormat({ ru: 'ru-RU', kk: 'kk-KZ', en: 'en-US' }[getLang()]).format(Number(n) || 0) + ' ₸';
}

function renderOrders() {
  if (!mounted || !root || !ordersData) return;
  const dateFmt = new Intl.DateTimeFormat(LOCALES[getLang()], { dateStyle: 'medium' });
  const box = root.querySelector('#lo');
  if (!box) return;
  box.replaceChildren();
  if (!ordersData.items.length) {
    box.append(emptyState({ icon: 'package', title: t('ord.empty'), actionLabel: t('empty.goCatalog'), actionHref: '#/catalog' }));
  } else {
    for (const o of ordersData.items) {
      const open = expanded.has(o.id);
      const row = h('div', { class: 'item order-item-row' });
      const main = h('div', { class: 'order-row-main' });
      const head = h('div', { class: 'order-head-line' },
        h('b', null, t('ord.number', { id: o.id })),
        h('span', { class: 'badge' + (o.status === 'new' ? ' new' : o.status === 'cancelled' ? ' low' : '') }, t('status.' + o.status)),
        h('small', null, o.created_at ? dateFmt.format(new Date(o.created_at)) : ''),
        h('span', { class: 'price order-total' }, money(o.total))
      );
      main.append(head);
      const actions = h('div', { class: 'acts order-actions' });
      if (o.status === 'new') {
        const payBtn = h('button', { class: 'btn sm', type: 'button', dataset: { payOrder: o.id }, disabled: payingOrderId === o.id }, t('ord.pay'));
        actions.append(payBtn);
      }
      if (['new', 'paid'].includes(o.status)) {
        actions.append(h('button', { class: 'btn sm danger', type: 'button', dataset: { cancelOrder: o.id } }, t('ord.cancelOrder')));
      }
      const expandBtn = h('button', {
        class: 'btn sm soft', type: 'button',
        dataset: { expand: o.id },
        'aria-expanded': String(open)
      }, open ? '‹' : '›');
      actions.append(expandBtn);
      main.append(actions);
      row.append(main);

      const details = h('div', { class: 'order-details', dataset: { details: o.id } });
      details.hidden = !open;
      const lines = h('div', null);
      for (const i of o.items || []) {
        const line = h('div', { class: 'order-line' },
          h('span', null, h('a', { class: 'product-title-link', href: '#/product/' + i.product_id }, pick(i.title)), ' × ' + i.quantity),
          h('span', null, moneyOf(i.unit_price * i.quantity))
        );
        lines.append(line);
        if (o.status === 'delivered') {
          const returnBtn = h('button', { class: 'btn sm soft', type: 'button', dataset: { returnItem: i.id } }, t('ord.returnItem'));
          lines.append(h('div', { class: 'return-actions-row' }, returnBtn));
        }
      }
      if (o.discount) lines.append(h('div', { class: 'order-line' }, h('span', null, t('cart.discount')), h('span', null, '−' + moneyOf(o.discount))));
      lines.append(h('div', { class: 'order-line grand' }, h('span', null, t('cart.total')), h('span', null, moneyOf(o.total))));
      details.append(lines, timelineElement(o));

      box.append(row, details);
    }
  }
  mountPagination(root.querySelector('#orders-pagination'), {
    page: ordersData.page,
    pages: ordersData.pages,
    onChange: (next) => navigate(`/orders?page=${next}`)
  });
}

function renderMyReturns() {
  const box = root?.querySelector('#my-returns');
  if (!box) return;
  box.replaceChildren();
  if (!myReturns.length) {
    box.innerHTML = `<p class="empty">${esc(t('returns.empty'))}</p>`;
    return;
  }
  for (const r of myReturns) {
    const item = h('div', { class: 'item return-admin-item' });
    const main = h('div', { class: 'seller-row-main' });
    main.append(
      h('b', null, '#' + r.id + ' · ' + money(r.amount)),
      ' ',
      h('span', { class: 'badge ' + (r.status === 'pending' || r.status === 'escalated' ? 'new' : r.status.includes('rejected') ? 'low' : '') }, t('returns.status.' + r.status)),
      h('p', { class: 'qa-question' }, r.reason)
    );
    const messages = h('div', { class: 'return-messages' });
    for (const m of r.messages || []) {
      messages.append(h('div', { class: 'return-message' }, h('b', null, (m.sender?.name || '') + ': '), document.createTextNode(m.text)));
    }
    main.append(messages);
    if (r.status === 'seller_rejected') {
      const escalateBtn = h('button', { class: 'btn sm danger', type: 'button', dataset: { escalateReturn: r.id } }, t('returns.escalate'));
      main.append(h('div', { class: 'return-actions-row' }, escalateBtn));
    }
    const msgInput = h('input', { placeholder: t('returns.messagePlaceholder'), 'aria-label': t('returns.messagePlaceholder') });
    const sendBtn = h('button', { class: 'btn sm soft', type: 'button', dataset: { sendReturnMessage: r.id } }, t('returns.send'));
    sendBtn.addEventListener('click', async () => {
      const text = msgInput.value.trim();
      if (!text) return;
      try {
        await api(`/returns/${r.id}/messages`, 'POST', { text });
        msgInput.value = '';
        loadMyReturns();
      } catch (err) { toastError(err); }
    });
    main.append(h('div', { class: 'return-form' }, msgInput, sendBtn));
    item.append(main);
    box.append(item);
  }
}

async function loadMyReturns() {
  try {
    myReturns = await api('/my/returns');
    if (!mounted) return;
    renderMyReturns();
  } catch (e) { /* раздел возвратов не критичен для списка заказов */ }
}

function openReturnModal(orderItemId) {
  const textarea = h('textarea', { rows: '3', placeholder: t('returns.reasonPlaceholder'), 'aria-label': t('returns.reasonPlaceholder') });
  const body = h('div', { class: 'stack' },
    h('p', { class: 'muted' }, t('returns.windowHint')),
    textarea
  );
  let closeModal = () => {};
  const submit = async () => {
    try {
      await api('/returns', 'POST', { orderItemId: Number(orderItemId), reason: textarea.value.trim() });
      closeModal();
      toast(t('saved'), true);
      loadMyReturns();
    } catch (err) {
      toastError(err);
    }
  };
  closeModal = openModal({
    title: t('returns.file'),
    body,
    actions: [
      { label: t('close'), kind: 'soft', onClick: (close) => close() },
      { label: t('returns.submit'), onClick: () => { submit(); } }
    ]
  });
  textarea.focus();
}

async function loadOrders() {
  if (root) {
    root.querySelector('#ord-error')?.replaceChildren();
    const lo = root.querySelector('#lo');
    if (lo) lo.innerHTML = skeletonRows(4);
  }
  try {
    ordersData = await api(`/orders?page=${ordersPage}&limit=12`);
    if (!mounted) return;
    renderOrders();
  } catch (err) {
    if (!mounted || !root) return;
    renderErrorView(root.querySelector('#ord-error'), { status: err.status || 503, message: err.message, onRetry: () => loadOrders() });
  }
}

function newIdempotencyKey() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return 'pay-' + Date.now() + '-' + Math.random().toString(36).slice(2, 12);
}

async function payOrder(orderId) {
  payingOrderId = orderId;
  renderOrders();
  try {
    const result = await api(`/orders/${orderId}/pay`, 'POST', { provider: 'demo', simulate: 'success' }, { idempotencyKey: newIdempotencyKey() });
    payingOrderId = null;
    if (!mounted) return;
    if (result.payment?.status === 'paid') toast(t('payment.paid'), true);
    else if (result.payment?.status === 'failed') toast(t('payment.failed'));
    else toast(t('payment.pending'));
    loadOrders();
  } catch (err) {
    payingOrderId = null;
    if (mounted) {
      toastError(err);
      renderOrders();
    }
  }
}

async function cancelOrderById(orderId) {
  if (!(await confirmDialog(t('ord.cancelConfirm')))) return;
  try {
    await api(`/orders/${orderId}/cancel`, 'POST', {});
    if (!mounted) return;
    toast(t('status.cancelled'), true);
    loadOrders();
  } catch (err) {
    if (mounted) toastError(err);
  }
}

function mount(container, ctx = {}) {
  mounted = true;
  root = container;
  ordersData = null;
  payingOrderId = null;
  expanded = new Set();
  ordersPage = Math.max(1, parseInt(ctx.query?.page, 10) || 1);
  container.innerHTML = `<div class="wrap page-main"><div id="cabinet-slot"></div></div>`;
  const { layout, content } = cabinetLayout('orders');
  container.querySelector('#cabinet-slot')?.replaceChildren(layout);
  content.innerHTML = `
    <section class="panel">
      <h1>${esc(t('ord.title'))}</h1><p class="sub">${esc(t('ord.sub'))}</p>
      <div id="lo">${skeletonRows(4)}</div>
      <div id="orders-pagination"></div>
      <div id="ord-error"></div>
      <h2 class="admin-audit-title">${esc(t('returns.title'))}</h2>
      <div id="my-returns">${skeletonRows(2)}</div>
    </section>`;

  container.querySelector('#lo').addEventListener('click', (e) => {
    const expandId = e.target.dataset?.expand;
    if (expandId) {
      const numId = Number(expandId);
      if (expanded.has(numId)) expanded.delete(numId);
      else expanded.add(numId);
      renderOrders();
      return;
    }
    const cancelId = e.target.dataset?.cancelOrder;
    if (cancelId) {
      cancelOrderById(Number(cancelId));
      return;
    }
    const payId = e.target.dataset?.payOrder;
    if (payId) payOrder(Number(payId));
  });

  container.querySelector('#my-returns').addEventListener('click', async (e) => {
    const escalateId = e.target.dataset?.escalateReturn;
    if (escalateId) {
      try {
        await api(`/returns/${escalateId}/escalate`, 'POST', {});
        toast(t('saved'), true);
        loadMyReturns();
      } catch (err) { toastError(err); }
    }
  });
  container.querySelector('#lo').addEventListener('click', (e) => {
    const returnItemId = e.target.dataset?.returnItem;
    if (returnItemId) openReturnModal(returnItemId);
  });

  loadOrders();
  loadMyReturns();
}

function unmount() {
  mounted = false;
  root = null;
  ordersData = null;
  payingOrderId = null;
}

export { mount, unmount };
