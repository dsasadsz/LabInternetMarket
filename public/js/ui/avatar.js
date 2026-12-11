import { h } from '../core/dom.js';

// Аватар: фото из профиля или инициалы в круге с цветом от имени; всегда кнопка с data-user-id для открытия профиля позже
function avatarColorClass(name) {
  const text = String(name || '?');
  let hash = 0;
  for (const ch of text) hash = (hash * 31 + ch.codePointAt(0)) >>> 0;
  return 'avatar-c' + (hash % 8);
}

function initials(name) {
  const words = String(name || '?').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '?';
  return (words[0][0] + (words[1]?.[0] || '')).toUpperCase();
}

function avatarElement(user, onClick, { large = false } = {}) {
  const name = user?.name || '?';
  const btn = h('button', {
    class: 'avatar ' + avatarColorClass(name) + (large ? ' avatar-lg' : ''),
    type: 'button',
    'aria-label': name,
    dataset: { userId: user?.id != null ? String(user.id) : '' },
    onclick: (e) => onClick?.(e)
  });
  if (user?.avatarUrl) {
    const img = document.createElement('img');
    img.src = user.avatarUrl;
    img.alt = '';
    img.loading = 'lazy';
    img.decoding = 'async';
    img.width = large ? 72 : 36;
    img.height = large ? 72 : 36;
    img.className = 'avatar-img';
    btn.append(img);
  } else {
    btn.textContent = initials(name);
  }
  return btn;
}

export { avatarElement, avatarColorClass, initials };
