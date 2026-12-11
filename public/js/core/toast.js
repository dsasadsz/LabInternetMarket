import { $ } from './dom.js';

let toastTimer;

const ICONS = {
  ok: '<circle cx="12" cy="12" r="9"/><path d="m8.5 12.5 2.5 2.5 4.5-5"/>',
  err: '<circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 16.5v.5"/>'
};

// Показывает уведомление с иконкой; текст всегда выставляется через textContent
function toast(text, ok) {
  const el = $('#toast');
  if (!el) return;
  const iconSpan = document.createElement('span');
  iconSpan.className = 'toast-icon';
  iconSpan.setAttribute('aria-hidden', 'true');
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.innerHTML = ok ? ICONS.ok : ICONS.err;
  iconSpan.append(svg);
  const textSpan = document.createElement('span');
  textSpan.className = 'toast-text';
  textSpan.textContent = text;
  el.replaceChildren(iconSpan, textSpan);
  el.className = 'show' + (ok ? ' ok' : '');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 4000);
}

export { toast };
