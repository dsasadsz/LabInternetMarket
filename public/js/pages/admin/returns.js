import { api, toastError } from '../../core/api.js';
import { t, pick } from '../../core/i18n.js';
import { esc, h } from '../../core/dom.js';
import { toast } from '../../core/toast.js';
import { skeletonRows } from '../../ui/skeleton.js';
import { renderErrorView } from '../../ui/errorView.js';
import { avatarElement } from '../../ui/avatar.js';
import { ctx, moneyOf, fmtDate } from './shared.js';

let returnsData = [];

function messageNode(m) {
  const main = h('span', null);
  main.append(h('b', null, m.sender?.name || ''), ' ');
  main.append(document.createTextNode(m.text));
  main.append(h('small', { class: 'qa-answer-meta' }, ' · ' + fmtDate(m.created_at)));
  return h('div', { class: 'return-message' }, main);
}

function renderReturns() {
  const box = ctx.root?.querySelector('#admin-returns');
  if (!box) return;
  box.replaceChildren();
  if (!returnsData.length) {
    box.innerHTML = `<p class="empty">${esc(t('returns.empty'))}</p>`;
    return;
  }
  for (const r of returnsData) {
    const item = h('div', { class: 'item return-admin-item' });
    const main = h('div', { class: 'seller-row-main' });
    main.append(
      h('b', null, '#' + r.id + ' · ' + moneyOf(r.amount)),
      ' ',
      h('span', { class: 'badge ' + (r.status === 'escalated' ? 'new' : r.status === 'approved' || r.status === 'seller_approved' ? '' : r.status.includes('rejected') ? 'low' : 'new') }, t('returns.status.' + r.status)),
      h('div', null,
        h('small', null, t('returns.buyer') + ': ' + (r.buyer?.name || '') + ' · ' + t('returns.seller') + ': ' + (r.seller?.name || '—') + ' · ' + fmtDate(r.created_at))
      ),
      h('p', { class: 'qa-question' }, r.reason)
    );
    const messages = h('div', { class: 'return-messages' });
    for (const m of r.messages || []) messages.append(messageNode(m));
    main.append(messages);
    if (r.status === 'escalated') {
      const actions = h('div', { class: 'acts return-admin-actions' });
      const approve = h('button', { class: 'btn sm', type: 'button', dataset: { returnDecision: 'approve', returnId: r.id } }, t('returns.approve'));
      const reject = h('button', { class: 'btn sm danger', type: 'button', dataset: { returnDecision: 'reject', returnId: r.id } }, t('returns.reject'));
      actions.append(approve, reject);
      main.append(actions);
    }
    item.append(main);
    box.append(item);
  }
}

async function loadReturns() {
  const box = ctx.root.querySelector('#admin-returns');
  if (box) box.innerHTML = skeletonRows(4);
  try {
    returnsData = await api('/admin/returns');
    if (!ctx.mounted) return;
    renderReturns();
  } catch (err) {
    if (ctx.mounted && box) renderErrorView(box, { status: err.status || 503, message: err.message, onRetry: () => loadReturns() });
  }
}

function panelHTML() {
  return `<div id="admin-returns">${skeletonRows(4)}</div>`;
}

function bindEvents() {
  ctx.root.querySelector('#admin-returns')?.addEventListener('click', async (e) => {
    const decision = e.target.dataset?.returnDecision;
    const returnId = e.target.dataset?.returnId;
    if (!decision || !returnId) return;
    try {
      await api(`/returns/${returnId}/admin-decision`, 'PUT', { decision });
      toast(t('saved'), true);
      loadReturns();
    } catch (err) {
      toastError(err);
    }
  });
}

export { loadReturns, panelHTML, bindEvents };
