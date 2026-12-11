import { api, toastError } from '../../core/api.js';
import { state } from '../../core/state.js';
import { t } from '../../core/i18n.js';
import { esc, h } from '../../core/dom.js';
import { toast } from '../../core/toast.js';
import { skeletonRows } from '../../ui/skeleton.js';
import { renderErrorView } from '../../ui/errorView.js';
import { avatarElement } from '../../ui/avatar.js';
import { ctx, fmtDate } from './shared.js';

let verifications = [];

function renderVerifications() {
  const box = ctx.root?.querySelector('#admin-verifications');
  if (!box) return;
  box.replaceChildren();
  if (!verifications.length) {
    box.innerHTML = `<p class="empty">${esc(t('verification.noApplications'))}</p>`;
    return;
  }
  for (const v of verifications) {
    const item = h('div', { class: 'item verification-item' });
    const main = h('div', { class: 'seller-row-main' });
    const head = h('div', { class: 'qa-author-line' });
    if (v.user) head.append(avatarElement(v.user, () => ctx.openInspector?.(v.user.id)));
    head.append(
      h('b', null, v.user?.name || ('#' + v.user_id)),
      h('span', { class: 'badge ' + (v.status === 'approved' ? '' : v.status === 'rejected' ? 'low' : 'new') }, t('verification.status.' + v.status)),
      h('small', null, fmtDate(v.created_at))
    );
    main.append(head);
    if (v.comment) main.append(h('p', { class: 'muted' }, t('verification.comment') + ': ' + v.comment));
    if (v.status === 'pending') {
      const comment = h('input', { placeholder: t('verification.comment'), 'aria-label': t('verification.comment') });
      const actions = h('div', { class: 'acts' });
      const approveBtn = h('button', { class: 'btn sm', type: 'button', dataset: { verDecision: 'approve', verId: v.id } }, t('verification.approve'));
      const rejectBtn = h('button', { class: 'btn sm danger', type: 'button', dataset: { verDecision: 'reject', verId: v.id } }, t('verification.reject'));
      actions.append(comment, approveBtn, rejectBtn);
      main.append(actions);
    }
    if (v.hasDocument) {
      const docBtn = h('button', { class: 'btn sm soft', type: 'button', dataset: { verDocument: v.id } }, t('verification.viewDocument'));
      main.append(h('div', { class: 'acts' }, docBtn));
    }
    item.append(main);
    box.append(item);
  }
}

async function loadVerifications() {
  const box = ctx.root.querySelector('#admin-verifications');
  if (box) box.innerHTML = skeletonRows(3);
  try {
    verifications = await api('/admin/verifications?status=pending');
    if (!ctx.mounted) return;
    renderVerifications();
  } catch (err) {
    if (ctx.mounted && box) renderErrorView(box, { status: err.status || 503, message: err.message, onRetry: () => loadVerifications() });
  }
}

function panelHTML() {
  return `<h2>${esc(t('verification.tab'))}</h2><div id="admin-verifications">${skeletonRows(3)}</div>`;
}

async function openDocument(id) {
  try {
    const res = await fetch('/api/admin/verifications/' + id + '/document', {
      headers: { Authorization: 'Bearer ' + state.token }
    });
    if (!res.ok) throw new Error('document');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    window.open(url, '_blank');
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (e) {
    toast(t('verification.noApplications'));
  }
}

function bindEvents() {
  ctx.root.querySelector('#admin-verifications')?.addEventListener('click', async (e) => {
    const docId = e.target.dataset?.verDocument;
    if (docId) {
      openDocument(docId);
      return;
    }
    const decision = e.target.dataset?.verDecision;
    const verId = e.target.dataset?.verId;
    if (!decision || !verId) return;
    const item = e.target.closest('.verification-item');
    const comment = item?.querySelector('input')?.value || '';
    try {
      await api(`/admin/verifications/${verId}`, 'PUT', { decision, comment });
      toast(t('saved'), true);
      loadVerifications();
    } catch (err) {
      toastError(err);
    }
  });
}

export { loadVerifications, panelHTML, bindEvents };
