import { t } from './i18n.js';

// Пресеты акцента (цвет кнопки) одинаковы для обеих тем
const ACCENT_PRESETS = [
  { id: 'indigo', value: '#4f46e5' },
  { id: 'blue', value: '#2563eb' },
  { id: 'teal', value: '#0f766e' },
  { id: 'green', value: '#16a34a' },
  { id: 'orange', value: '#ea580c' },
  { id: 'rose', value: '#e11d48' },
  { id: 'purple', value: '#9333ea' },
  { id: 'slate', value: '#475569' }
];

// Пресеты фона заданы отдельно для светлого и темного режимов
const BG_PRESETS = {
  light: [
    { id: 'white', value: '#ffffff' },
    { id: 'warm', value: '#faf1e3' },
    { id: 'cool', value: '#eef4fb' },
    { id: 'mint', value: '#ecf7f0' },
    { id: 'paper', value: '#f5efe2' }
  ],
  dark: [
    { id: 'navy', value: '#0f172a' },
    { id: 'graphite', value: '#23252d' },
    { id: 'black', value: '#000000' },
    { id: 'plum', value: '#241327' },
    { id: 'forest', value: '#12291d' }
  ]
};

const MODES = ['light', 'dark', 'system'];
const root = document.documentElement;

function parseHex(v) {
  if (typeof v !== 'string') return null;
  const m6 = /^#([0-9a-f]{6})$/i.exec(v.trim());
  if (m6) return [parseInt(m6[1].slice(0, 2), 16), parseInt(m6[1].slice(2, 4), 16), parseInt(m6[1].slice(4, 6), 16)];
  const m3 = /^#([0-9a-f]{3})$/i.exec(v.trim());
  if (m3) return [parseInt(m3[1][0] + m3[1][0], 16), parseInt(m3[1][1] + m3[1][1], 16), parseInt(m3[1][2] + m3[1][2], 16)];
  return null;
}
function toHex(rgb) {
  return '#' + rgb.map((c) => Math.max(0, Math.min(255, Math.round(c))).toString(16).padStart(2, '0')).join('');
}
function normHex(v) {
  const rgb = parseHex(v);
  return rgb ? toHex(rgb) : null;
}
function mix(a, b, w) {
  return [a[0] * w + b[0] * (1 - w), a[1] * w + b[1] * (1 - w), a[2] * w + b[2] * (1 - w)];
}
function luminance(rgb) {
  const lin = (c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2]);
}
function contrast(a, b) {
  const l1 = luminance(a);
  const l2 = luminance(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}
function heroShade(rgb) {
  let c = rgb.slice();
  let guard = 0;
  while (luminance(c) > 0.16 && guard < 24) {
    c = [c[0] * 0.85, c[1] * 0.85, c[2] * 0.85];
    guard += 1;
  }
  return c;
}
function readableInk(bgRgb) {
  const dark = [17, 19, 24];
  const light = [245, 246, 250];
  let best = contrast(bgRgb, dark) >= contrast(bgRgb, light) ? dark : light;
  // Для средних фонов мягкие кандидаты могут не дотянуть до 4.5:1, тогда берем чистые черный или белый
  if (contrast(bgRgb, best) < 4.5) {
    best = contrast(bgRgb, [0, 0, 0]) >= contrast(bgRgb, [255, 255, 255]) ? [0, 0, 0] : [255, 255, 255];
  }
  return best;
}

function systemResolved() {
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function getAppearance() {
  const storedMode = localStorage.getItem('theme');
  const mode = MODES.includes(storedMode) ? storedMode : 'system';
  const resolved = mode === 'system' ? systemResolved() : mode;
  const bgLight = normHex(localStorage.getItem('bg-light'));
  const bgDark = normHex(localStorage.getItem('bg-dark'));
  let bg = resolved === 'light' ? bgLight : bgDark;
  // Единый ключ bg применяем только если per-mode ключей нет совсем
  if (!bg && !bgLight && !bgDark) bg = normHex(localStorage.getItem('bg'));
  return { mode, resolved, accent: normHex(localStorage.getItem('accent')), bg };
}

// Применяет режим, акцент и фон через CSS-переменные на :root; формулы совпадают с boot.js
function applyAppearance() {
  const { resolved, accent, bg } = getAppearance();
  root.dataset.theme = resolved;

  if (accent) {
    const accentRgb = parseHex(accent);
    root.style.setProperty('--accent', accent);
    root.style.setProperty('--accent-ink', contrast(accentRgb, [255, 255, 255]) >= contrast(accentRgb, [0, 0, 0]) ? '#ffffff' : '#000000');
    const heroB = heroShade(accentRgb);
    root.style.setProperty('--hero-a', toHex(mix(heroB, [0, 0, 0], 0.45)));
    root.style.setProperty('--hero-b', toHex(heroB));
    root.dataset.accent = 'custom';
  } else {
    for (const prop of ['--accent', '--accent-ink', '--hero-a', '--hero-b']) root.style.removeProperty(prop);
    delete root.dataset.accent;
  }

  if (bg) {
    const bgRgb = parseHex(bg);
    const inkRgb = readableInk(bgRgb);
    const isLightBg = luminance(bgRgb) >= 0.18;
    const white = [255, 255, 255];
    root.style.setProperty('--bg', bg);
    root.style.setProperty('--surface', toHex(mix(bgRgb, white, isLightBg ? 0.35 : 0.93)));
    root.style.setProperty('--surface-2', toHex(mix(bgRgb, white, isLightBg ? 0.65 : 0.86)));
    root.style.setProperty('--ink', toHex(inkRgb));
    root.style.setProperty('--muted', toHex(mix(inkRgb, bgRgb, 0.62)));
    root.style.setProperty('--line', toHex(isLightBg ? mix(bgRgb, inkRgb, 0.88) : mix(bgRgb, white, 0.84)));
    root.dataset.bg = 'custom';
  } else {
    for (const prop of ['--bg', '--surface', '--surface-2', '--ink', '--muted', '--line']) root.style.removeProperty(prop);
    delete root.dataset.bg;
  }
  return getAppearance();
}

function setMode(mode) {
  if (!MODES.includes(mode)) return getAppearance();
  localStorage.setItem('theme', mode);
  return applyAppearance();
}

function setAccent(hex) {
  const value = normHex(hex);
  if (!value) return getAppearance();
  localStorage.setItem('accent', value);
  return applyAppearance();
}

function setBackground(hex) {
  const value = normHex(hex);
  if (!value) return getAppearance();
  const { resolved } = getAppearance();
  localStorage.setItem('bg', value);
  localStorage.setItem('bg-' + resolved, value);
  return applyAppearance();
}

function resetAppearance() {
  for (const key of ['theme', 'accent', 'bg', 'bg-light', 'bg-dark']) localStorage.removeItem(key);
  return applyAppearance();
}

function getTheme() {
  return getAppearance().resolved;
}

// Переключение кнопкой в шапке: явный противоположный режим вместо прежнего unstored
function toggleTheme() {
  const next = getAppearance().resolved === 'dark' ? 'light' : 'dark';
  return setMode(next);
}

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// Смена темы с круговым раскрытием из точки элемента; без View Transitions работает короткая CSS-переходная заливка
function withThemeTransition(change, originEl) {
  if (prefersReducedMotion() || typeof document.startViewTransition !== 'function' || !originEl) {
    if (!prefersReducedMotion() && originEl) {
      root.classList.add('theme-transition');
      const result = change();
      setTimeout(() => root.classList.remove('theme-transition'), 300);
      return result;
    }
    return change();
  }
  const rect = originEl.getBoundingClientRect();
  const x = rect.left + rect.width / 2;
  const y = rect.top + rect.height / 2;
  const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  const transition = document.startViewTransition(() => change());
  transition.ready.then(() => {
    root.animate(
      { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
      { duration: 450, easing: 'ease-out', pseudoElement: '::view-transition-new(root)' }
    );
  }).catch(() => { /* анимация не критична, тема уже применена */ });
  return transition.finished.catch(() => {});
}

// В системном режиме следим за сменой ОС-темы и переприменяем фон нового режима
let systemListenerAttached = false;
function initSystemThemeListener(onChange) {
  if (systemListenerAttached) return;
  systemListenerAttached = true;
  const mq = window.matchMedia('(prefers-color-scheme: dark)');
  const handler = () => {
    if (getAppearance().mode === 'system') {
      applyAppearance();
      onChange?.();
    }
  };
  if (typeof mq.addEventListener === 'function') mq.addEventListener('change', handler);
  else if (typeof mq.addListener === 'function') mq.addListener(handler);
}

function appearanceLabel() {
  return t('appearance');
}

export {
  ACCENT_PRESETS, BG_PRESETS, MODES,
  getAppearance, applyAppearance, setMode, setAccent, setBackground, resetAppearance,
  getTheme, toggleTheme, withThemeTransition, initSystemThemeListener, prefersReducedMotion, appearanceLabel,
  parseHex, toHex, luminance, contrast
};
