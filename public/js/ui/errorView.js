import { h } from '../core/dom.js';
import { t } from '../core/i18n.js';
import { navigate } from '../core/router.js';

const ICONS = {
  400: '<circle cx="12" cy="12" r="9"/><path d="M12 8v5"/><path d="M12 16.5h.01"/>',
  401: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  403: '<path d="M12 3l7 3v5c0 5-3.5 8-7 10-3.5-2-7-5-7-10V6z"/><path d="M9.5 9.5l5 5M14.5 9.5l-5 5"/>',
  404: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
  409: '<path d="M4 8h13l-3-3M20 16H7l3 3"/>',
  422: '<path d="M6 3h8l4 4v14H6z"/><path d="M9.5 12.5l5 5M14.5 12.5l-5 5"/>',
  429: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2.5h6"/>',
  500: '<rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 7.5h.01M7 16.5h.01"/>',
  503: '<path d="M12 4L2.5 20h19z"/><path d="M12 10v4M12 17.5h.01"/>'
};

// Экран ошибки для страницы: иконка, заголовок и текст по статусу, кнопки по ситуации
function renderErrorView(container, { status = 500, message, onRetry } = {}) {
  const code = status === 0 ? 503 : status;
  const title = t(`errorView.${code}.title`);
  const text = t(`errorView.${code}.text`);
  const iconWrap = h('div', { class: 'error-icon', 'aria-hidden': 'true' });
  iconWrap.innerHTML = `<svg viewBox="0 0 24 24">${ICONS[code] || ICONS[503]}</svg>`;

  const children = [
    iconWrap,
    h('p', { class: 'error-code' }, String(code)),
    h('h1', { class: 'error-title' }, title),
    h('p', { class: 'error-text' }, text)
  ];
  if (message && message !== title && message !== text) {
    children.push(h('p', { class: 'error-detail' }, message));
  }

  const actions = [h('a', { class: 'btn', href: '#/' }, t('home'))];
  if (onRetry) {
    actions.push(h('button', { class: 'btn soft', type: 'button', onclick: () => onRetry() }, t('retry')));
  }
  if (code === 401) {
    actions.push(h('button', { class: 'btn soft', type: 'button', onclick: () => navigate('/login') }, t('acc.signin')));
  }
  children.push(h('div', { class: 'error-actions' }, actions));

  const card = h('div', { class: 'error-card' }, children);
  container.replaceChildren(h('div', { class: 'error-view' }, card));
}

export { renderErrorView };
