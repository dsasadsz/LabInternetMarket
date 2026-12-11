import { h } from '../core/dom.js';
import { t } from '../core/i18n.js';

// Список номеров страниц с многоточием между крайними и соседними
function pageList(page, pages) {
  const set = new Set([1, pages, page - 1, page, page + 1].filter((n) => n >= 1 && n <= pages));
  const sorted = [...set].sort((a, b) => a - b);
  const result = [];
  sorted.forEach((n, i) => {
    if (i > 0 && n - sorted[i - 1] > 1) result.push('…');
    result.push(n);
  });
  return result;
}

// Нумерованная пагинация с кнопками Назад/Вперед; ничего не рисует при одной странице
function mountPagination(container, { page, pages, onChange }) {
  container.replaceChildren();
  if (!pages || pages < 2) return;
  const nav = h('nav', { class: 'pagination', 'aria-label': t('pagination.label') });

  const prev = h('button', {
    class: 'page-btn', type: 'button', disabled: page <= 1,
    'aria-label': t('pagination.prev'),
    onclick: () => onChange(page - 1)
  }, t('pagination.prev'));
  nav.append(prev);

  for (const item of pageList(page, pages)) {
    if (item === '…') {
      nav.append(h('span', { class: 'page-ellipsis', 'aria-hidden': 'true' }, '…'));
    } else {
      nav.append(h('button', {
        class: 'page-btn' + (item === page ? ' on' : ''),
        type: 'button',
        'aria-label': t('pagination.page', { n: item }),
        'aria-current': item === page ? 'page' : null,
        onclick: () => onChange(item)
      }, String(item)));
    }
  }

  nav.append(h('button', {
    class: 'page-btn', type: 'button', disabled: page >= pages,
    'aria-label': t('pagination.next'),
    onclick: () => onChange(page + 1)
  }, t('pagination.next')));

  container.append(nav);
}

export { mountPagination, pageList };
