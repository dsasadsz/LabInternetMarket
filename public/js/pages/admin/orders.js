import { api, toastError } from '../../core/api.js';
import { t, pick } from '../../core/i18n.js';
import { esc } from '../../core/dom.js';
import { skeletonRows } from '../../ui/skeleton.js';
import { renderErrorView } from '../../ui/errorView.js';
import { mountPagination } from '../../ui/pagination.js';
import { confirmDialog } from '../../ui/modal.js';
import { timelineElement } from '../../ui/timeline.js';
import { emptyState } from '../../ui/emptyState.js';
import { ctx, moneyOf, fmtDate, debounce } from './shared.js';

const ORDER_NEXT = { new: ['paid', 'cancelled'], paid: ['shipped', 'cancelled'], shipped: ['delivered'], delivered: [], cancelled: [] };

async function loadAdminOrders() {
  const box = ctx.root.querySelector('#admin-orders');
  if (box) box.innerHTML = skeletonRows(4);
  try {
    const params = new URLSearchParams({ page: String(ctx.ordersPage), limit: '12' });
    if (ctx.ordersStatus) params.set('status', ctx.ordersStatus);
    if (ctx.ordersQ) params.set('q', ctx.ordersQ);
    const data = await api('/admin/orders?' + params.toString());
    if (!ctx.mounted) return;
    if (!data.items.length) {
      box.replaceChildren(emptyState({ icon: 'package', title: t('ord.empty') }));
    } else {
      box.innerHTML = data.items.map((o) => `<div class="item">
        <div class="order-row-main">
          <b>${esc(t('ord.number', { id: o.id }))}</b> <span class="badge ${o.status === 'new' ? 'new' : o.status === 'cancelled' ? 'low' : ''}">${esc(t('status.' + o.status))}</span>
          <small>${esc(fmtDate(o.created_at))}</small><br>
          <span class="price">${esc(moneyOf(o.total))}</span> <small>${esc(o.customer || '')}</small>
          <div class="order-details" data-order-details="${esc(o.id)}" hidden>
            ${(o.items || []).map((i) => `<div class="order-line"><span><a class="product-title-link" href="#/product/${esc(i.product_id)}">${esc(pick(i.title))}</a> × ${esc(i.quantity)}</span><span>${esc(moneyOf(i.unit_price * i.quantity))}</span></div>`).join('')}
            <div data-order-timeline="${esc(o.id)}"></div>
          </div>
        </div>
        <div class="acts">
          <button class="btn sm soft" type="button" data-expand-order="${esc(o.id)}">›</button>
          ${(ORDER_NEXT[o.status] || []).map((status) => `<button class="btn sm ${status === 'cancelled' ? 'danger' : 'soft'}" type="button" data-status="${status}" data-order="${esc(o.id)}">${esc(status === 'cancelled' ? t('ord.cancelOrder') : t('status.' + status))}</button>`).join('')}
          <button class="btn sm danger" type="button" data-delete-order="${esc(o.id)}">${esc(t('cat.delete'))}</button>
        </div>
      </div>`).join('');
      for (const order of data.items) {
        const slot = box.querySelector(`[data-order-timeline="${order.id}"]`);
        if (slot) slot.append(timelineElement(order));
      }
    }
    mountPagination(ctx.root.querySelector('#admin-orders-pagination'), {
      page: data.page,
      pages: data.pages,
      onChange: (next) => { ctx.ordersPage = next; loadAdminOrders(); }
    });
  } catch (err) {
    if (ctx.mounted && box) renderErrorView(box, { status: err.status || 503, message: err.message, onRetry: () => loadAdminOrders() });
  }
}

function panelHTML() {
  return `
    <div class="row">
      <input id="admin-orders-q" type="search" placeholder="${esc(t('admin.search'))}" aria-label="${esc(t('admin.search'))}">
      <select id="admin-orders-status" aria-label="${esc(t('seller.status'))}">
        <option value="">${esc(t('admin.allStatuses'))}</option>
        <option value="new">${esc(t('status.new'))}</option>
        <option value="paid">${esc(t('status.paid'))}</option>
        <option value="shipped">${esc(t('status.shipped'))}</option>
        <option value="delivered">${esc(t('status.delivered'))}</option>
        <option value="cancelled">${esc(t('status.cancelled'))}</option>
      </select>
    </div>
    <div id="admin-orders">${skeletonRows(4)}</div>
    <div id="admin-orders-pagination"></div>`;
}

function bindEvents() {
  const root = ctx.root;
  root.querySelector('#admin-orders-q')?.addEventListener('input', (e) => {
    debounce('ordersQ', () => { ctx.ordersQ = e.target.value.trim(); ctx.ordersPage = 1; loadAdminOrders(); });
  });
  root.querySelector('#admin-orders-status')?.addEventListener('change', (e) => {
    ctx.ordersStatus = e.target.value;
    ctx.ordersPage = 1;
    loadAdminOrders();
  });
  root.querySelector('#admin-orders')?.addEventListener('click', async (e) => {
    const expandId = e.target.dataset.expandOrder;
    if (expandId) {
      const details = root.querySelector(`[data-order-details="${expandId}"]`);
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
}

export { loadAdminOrders, panelHTML, bindEvents };
