import { $ } from './dom.js';

let toastTimer;

// Показывает уведомление; текст всегда выставляется через textContent
function toast(text, ok) {
  const el = $('#toast');
  if (!el) return;
  el.textContent = text;
  el.className = 'show' + (ok ? ' ok' : '');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 4000);
}

export { toast };
