import { h } from '../core/dom.js';
import { t } from '../core/i18n.js';

// Звезды только для чтения: полная оценка и пустые позиции
function starsHTML(rating) {
  const value = Math.max(0, Math.min(5, Math.round(Number(rating) || 0)));
  const stars = Array.from({ length: 5 }, (_, i) => (i < value ? '★' : '<span class="off">★</span>')).join('');
  return `<span class="stars" role="img" aria-label="${t('stars.rating', { n: value })}">${stars}</span>`;
}

// Ввод оценки звездами для будущих форм: возвращает элемент и доступ к текущему значению
function starsInput(initial = 0, onChange) {
  let value = Math.max(0, Math.min(5, Math.round(Number(initial) || 0)));
  const buttons = [];
  const wrap = h('span', { class: 'stars-input', role: 'radiogroup', 'aria-label': t('stars.rating', { n: value }) });

  function paint() {
    buttons.forEach((btn, i) => {
      btn.classList.toggle('on', i < value);
      btn.setAttribute('aria-checked', String(i + 1 === value));
    });
    wrap.setAttribute('aria-label', t('stars.rating', { n: value }));
  }

  for (let i = 1; i <= 5; i++) {
    const btn = h('button', {
      type: 'button',
      role: 'radio',
      'aria-checked': 'false',
      'aria-label': t('stars.rating', { n: i }),
      onclick: () => { value = i; paint(); onChange?.(value); }
    }, '★');
    buttons.push(btn);
    wrap.append(btn);
  }
  paint();

  return { element: wrap, get value() { return value; }, set value(v) { value = v; paint(); } };
}

export { starsHTML, starsInput };
