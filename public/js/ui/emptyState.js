import { h } from '../core/dom.js';
import { t } from '../core/i18n.js';
import { icon } from './icons.js';

// Единое пустое состояние страниц: иконка, заголовок, подсказка и необязательное действие
function emptyState({ icon: iconName = 'package', title = '', text = '', actionLabel = '', actionHref = '', onAction = null } = {}) {
  const box = h('div', { class: 'empty-block' },
    h('div', { class: 'empty-icon' }, icon(iconName)),
    title ? h('h3', { class: 'empty-title' }, title) : null,
    h('p', { class: 'empty' }, text || t('empty.defaultText'))
  );
  if (actionLabel && actionHref) {
    box.append(h('a', { class: 'btn', href: actionHref }, actionLabel));
  } else if (actionLabel && onAction) {
    const btn = h('button', { class: 'btn', type: 'button' }, actionLabel);
    btn.addEventListener('click', onAction);
    box.append(btn);
  }
  return box;
}

export { emptyState };
