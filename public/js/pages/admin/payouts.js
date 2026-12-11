import { api, toastError } from '../../core/api.js';
import { t } from '../../core/i18n.js';
import { esc, h, formData } from '../../core/dom.js';
import { toast } from '../../core/toast.js';
import { skeletonRows } from '../../ui/skeleton.js';
import { renderErrorView } from '../../ui/errorView.js';
import { dataTable } from '../../ui/table.js';
import { ctx, moneyOf, fmtDate } from './shared.js';

let payoutsData = null;

async function loadPayouts() {
  const box = ctx.root.querySelector('#admin-payouts-body');
  if (box) box.innerHTML = skeletonRows(3);
  try {
    payoutsData = await api('/admin/payouts');
    if (!ctx.mounted) return;
    renderPayouts();
  } catch (err) {
    if (ctx.mounted && box) renderErrorView(box, { status: err.status || 503, message: err.message, onRetry: () => loadPayouts() });
  }
}

function renderPayouts() {
  const box = ctx.root?.querySelector('#admin-payouts-body');
  if (!box || !payoutsData) return;
  box.replaceChildren();

  const form = h('form', { id: 'payout-form', class: 'row' });
  const sellerSelect = h('select', { name: 'sellerId', 'aria-label': t('payout.seller'), required: true });
  sellerSelect.append(h('option', { value: '' }, t('payout.seller')));
  for (const b of payoutsData.balances) {
    sellerSelect.append(h('option', { value: String(b.sellerId) }, (b.sellerName || ('#' + b.sellerId)) + ' — ' + moneyOf(b.balance)));
  }
  const amountInput = h('input', { name: 'amount', type: 'number', min: '1', step: 'any', placeholder: t('payout.amount'), 'aria-label': t('payout.amount'), required: true });
  form.append(sellerSelect, amountInput, h('button', { class: 'btn soft', type: 'submit' }, t('payout.record')));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const values = formData(e.target);
    try {
      await api('/admin/payouts', 'POST', { sellerId: Number(values.sellerId), amount: Number(values.amount) });
      toast(t('saved'), true);
      loadPayouts();
    } catch (err) {
      toastError(err);
    }
  });

  const balancesTable = dataTable({
    compact: true,
    emptyText: t('payout.noEntries'),
    columns: [
      { key: 'sellerName', label: t('payout.seller'), render: (r) => r.sellerName || ('#' + r.sellerId) },
      { key: 'balance', label: t('payout.balance'), align: 'right', render: (r) => moneyOf(r.balance) }
    ],
    rows: payoutsData.balances
  });
  const payoutsTable = dataTable({
    compact: true,
    emptyText: t('payout.noEntries'),
    columns: [
      { key: 'sellerName', label: t('payout.seller'), render: (r) => r.sellerName || ('#' + r.sellerId) },
      { key: 'amount', label: t('payout.amount'), align: 'right', render: (r) => moneyOf(Math.abs(r.amount)) },
      { key: 'created_at', label: t('seller.date'), render: (r) => fmtDate(r.created_at) }
    ],
    rows: payoutsData.payouts
  });

  box.append(form, balancesTable, h('h3', { class: 'admin-audit-title' }, t('payout.history')), payoutsTable);
}

function panelHTML() {
  return `<h2>${esc(t('payout.title'))}</h2><div id="admin-payouts-body">${skeletonRows(3)}</div>`;
}

function bindEvents() {
  // Форма выплаты собирается в renderPayouts, отдельный обработчик не нужен
}

export { loadPayouts, panelHTML, bindEvents };
