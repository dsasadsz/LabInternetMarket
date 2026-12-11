import { h } from '../core/dom.js';
import { t, getLang, LOCALES } from '../core/i18n.js';

const FLOW = ['new', 'paid', 'shipped', 'delivered'];

// Строит временную шкалу заказа из истории переходов; если истории нет, выводит шаги из текущего статуса
function timelineElement(order) {
  const history = Array.isArray(order.history) ? order.history : [];
  const reachedAt = new Map();
  for (const entry of history) {
    if (!reachedAt.has(entry.status)) reachedAt.set(entry.status, entry.created_at || entry.createdAt || null);
  }
  if (!reachedAt.has('new')) reachedAt.set('new', order.created_at || null);

  const current = order.status;
  const currentIndex = FLOW.indexOf(current);
  const dateFmt = new Intl.DateTimeFormat(LOCALES[getLang()], { dateStyle: 'medium', timeStyle: 'short' });
  const formatDate = (value) => {
    if (!value) return '';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '' : dateFmt.format(date);
  };

  const steps = [];
  if (current === 'cancelled') {
    for (const status of FLOW) {
      const at = reachedAt.get(status);
      if (!at && status !== 'new') continue;
      steps.push({ status, at, state: 'done' });
      if (status !== 'new' && !(reachedAt.get(status) || reachedAt.get('paid') || reachedAt.get('shipped'))) break;
    }
    if (!steps.length) steps.push({ status: 'new', at: reachedAt.get('new') || null, state: 'done' });
    steps.push({ status: 'cancelled', at: reachedAt.get('cancelled') || null, state: 'cancelled' });
  } else {
    FLOW.forEach((status, index) => {
      const reached = index === 0 || (currentIndex >= 0 && index <= currentIndex) || reachedAt.has(status);
      const stateName = !reached ? 'todo' : index === currentIndex ? 'current' : 'done';
      steps.push({ status, at: reachedAt.get(status) || null, state: stateName });
    });
  }

  const list = h('ol', { class: 'timeline' + (current === 'cancelled' ? ' timeline-cancelled' : ''), 'aria-label': t('timeline.title') });
  for (const step of steps) {
    const label = h('span', { class: 'timeline-label' }, t('status.' + step.status));
    const date = formatDate(step.at);
    list.append(h('li', { class: 'timeline-step is-' + step.state, 'data-status': step.status },
      h('span', { class: 'timeline-dot', 'aria-hidden': 'true' }),
      label,
      date ? h('small', { class: 'timeline-date' }, date) : null
    ));
  }
  return h('div', { class: 'timeline-box' },
    h('h3', { class: 'timeline-title' }, t('timeline.title')),
    list
  );
}

export { timelineElement };
