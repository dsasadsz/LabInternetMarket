import { h } from '../core/dom.js';
import { t } from '../core/i18n.js';

// Модальное окно: ловушка фокуса, Esc и клик по фону закрывают, фокус возвращается вызвавшему элементу
function openModal({ title, body, actions = [], onClose, wide = false }) {
  const root = document.getElementById('modal-root');
  const previouslyFocused = document.activeElement;
  let closed = false;

  const dialog = h('div', { class: 'modal' + (wide ? ' wide' : ''), role: 'dialog', 'aria-modal': 'true' });
  const titleId = 'modal-title-' + Date.now();
  dialog.setAttribute('aria-labelledby', titleId);

  const head = h('div', { class: 'modal-head' },
    h('h2', { id: titleId }, title),
    h('button', { class: 'icon-btn', type: 'button', 'aria-label': t('close') }, '×')
  );
  const bodyEl = h('div', { class: 'modal-body' });
  if (body instanceof Node) bodyEl.append(body);
  else bodyEl.textContent = body ?? '';
  const actionsEl = h('div', { class: 'modal-actions' });

  function close() {
    if (closed) return;
    closed = true;
    backdrop.remove();
    onClose?.();
    document.removeEventListener('keydown', onKeyDown, true);
    if (previouslyFocused instanceof HTMLElement) previouslyFocused.focus();
  }

  head.querySelector('button').addEventListener('click', close);
  for (const action of actions) {
    actionsEl.append(h('button', {
      class: 'btn' + (action.kind ? ' ' + action.kind : ''),
      type: 'button',
      onclick: () => action.onClick?.(close)
    }, action.label));
  }
  dialog.append(head, bodyEl);
  if (actionsEl.children.length) dialog.append(actionsEl);

  const backdrop = h('div', { class: 'modal-backdrop' }, dialog);
  backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(); });

  function onKeyDown(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
      return;
    }
    if (e.key !== 'Tab') return;
    const focusable = [...dialog.querySelectorAll('button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])')]
      .filter((el) => !el.disabled && el.offsetParent !== null);
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
  document.addEventListener('keydown', onKeyDown, true);
  root.append(backdrop);

  const firstFocusable = dialog.querySelector('button, a[href], input, select, textarea');
  (firstFocusable || dialog).focus?.();
  dialog.tabIndex = -1;
  if (!firstFocusable) dialog.focus({ preventScroll: true });

  return close;
}

// Подтверждение действия в модальном окне вместо window.confirm
function confirmDialog(message) {
  return new Promise((resolve) => {
    let settled = false;
    const done = (value) => { if (!settled) { settled = true; resolve(value); } };
    openModal({
      title: t('confirm'),
      body: message === t('confirm') ? '' : message,
      onClose: () => done(false),
      actions: [
        { label: t('close'), kind: 'soft', onClick: (close) => { done(false); close(); } },
        { label: t('confirm'), kind: 'danger', onClick: (close) => { done(true); close(); } }
      ]
    });
  });
}

export { openModal, confirmDialog };
