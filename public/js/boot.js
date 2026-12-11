// Применяет тему, акцент, фон и язык до первой отрисовки, чтобы не было вспышки.
// Формулы цветов здесь зеркалят core/theme.js: этот скрипт обязан работать до загрузки модулей.
(function () {
  var root = document.documentElement;

  function parseHex(v) {
    if (typeof v !== 'string') return null;
    v = v.trim();
    var m = /^#([0-9a-f]{6})$/i.exec(v);
    if (m) return [parseInt(m[1].slice(0, 2), 16), parseInt(m[1].slice(2, 4), 16), parseInt(m[1].slice(4, 6), 16)];
    m = /^#([0-9a-f]{3})$/i.exec(v);
    if (m) return [parseInt(m[1][0] + m[1][0], 16), parseInt(m[1][1] + m[1][1], 16), parseInt(m[1][2] + m[1][2], 16)];
    return null;
  }
  function toHex(rgb) {
    return '#' + rgb.map(function (c) {
      var s = Math.max(0, Math.min(255, Math.round(c))).toString(16);
      return s.length === 1 ? '0' + s : s;
    }).join('');
  }
  function mix(a, b, w) {
    return [a[0] * w + b[0] * (1 - w), a[1] * w + b[1] * (1 - w), a[2] * w + b[2] * (1 - w)];
  }
  function luminance(rgb) {
    function lin(c) {
      c = c / 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    }
    return 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2]);
  }
  function contrast(a, b) {
    var l1 = luminance(a);
    var l2 = luminance(b);
    var hi = Math.max(l1, l2);
    var lo = Math.min(l1, l2);
    return (hi + 0.05) / (lo + 0.05);
  }
  function heroShade(rgb) {
    var c = rgb.slice();
    var guard = 0;
    while (luminance(c) > 0.16 && guard < 24) {
      c = [c[0] * 0.85, c[1] * 0.85, c[2] * 0.85];
      guard += 1;
    }
    return c;
  }
  function readableInk(bgRgb) {
    var dark = [17, 19, 24];
    var light = [245, 246, 250];
    var best = contrast(bgRgb, dark) >= contrast(bgRgb, light) ? dark : light;
    // Для средних фонов мягкие кандидаты могут не дотянуть до 4.5:1, тогда берем чистые черный или белый
    if (contrast(bgRgb, best) < 4.5) {
      best = contrast(bgRgb, [0, 0, 0]) >= contrast(bgRgb, [255, 255, 255]) ? [0, 0, 0] : [255, 255, 255];
    }
    return best;
  }

  var lang = null;
  var mode = null;
  var accent = null;
  var bgByMode = { light: null, dark: null };
  try {
    var storedMode = localStorage.getItem('theme');
    if (storedMode === 'light' || storedMode === 'dark' || storedMode === 'system') mode = storedMode;
    var storedAccent = localStorage.getItem('accent');
    if (parseHex(storedAccent)) accent = toHex(parseHex(storedAccent));
    var storedBg = localStorage.getItem('bg');
    var storedBgLight = localStorage.getItem('bg-light');
    var storedBgDark = localStorage.getItem('bg-dark');
    if (parseHex(storedBgLight)) bgByMode.light = toHex(parseHex(storedBgLight));
    if (parseHex(storedBgDark)) bgByMode.dark = toHex(parseHex(storedBgDark));
    // Единый ключ bg применяем только если per-mode ключей нет совсем, иначе фон одного режима утек бы в другой
    if (!bgByMode.light && !bgByMode.dark && parseHex(storedBg)) {
      bgByMode.light = toHex(parseHex(storedBg));
      bgByMode.dark = toHex(parseHex(storedBg));
    }
    var storedLang = localStorage.getItem('lang');
    if (['kk', 'ru', 'en'].includes(storedLang)) lang = storedLang;
  } catch (e) { /* localStorage недоступен, применим значения по умолчанию ниже */ }

  var prefersDark = false;
  try {
    prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  } catch (e) { /* нет matchMedia, считаем светлой темой */ }
  var resolved = mode === 'system' || !mode ? (prefersDark ? 'dark' : 'light') : mode;
  root.dataset.theme = resolved;

  if (accent) {
    var accentRgb = parseHex(accent);
    var accentInk = contrast(accentRgb, [255, 255, 255]) >= contrast(accentRgb, [0, 0, 0]) ? '#ffffff' : '#000000';
    root.style.setProperty('--accent', accent);
    root.style.setProperty('--accent-ink', accentInk);
    var heroB = heroShade(accentRgb);
    root.style.setProperty('--hero-a', toHex(mix(heroB, [0, 0, 0], 0.45)));
    root.style.setProperty('--hero-b', toHex(heroB));
    root.dataset.accent = 'custom';
  }

  var bg = bgByMode[resolved];
  if (bg) {
    var bgRgb = parseHex(bg);
    var inkRgb = readableInk(bgRgb);
    var isLightBg = luminance(bgRgb) >= 0.18;
    var white = [255, 255, 255];
    root.style.setProperty('--bg', bg);
    root.style.setProperty('--surface', toHex(mix(bgRgb, white, isLightBg ? 0.35 : 0.93)));
    root.style.setProperty('--surface-2', toHex(mix(bgRgb, white, isLightBg ? 0.65 : 0.86)));
    root.style.setProperty('--ink', toHex(inkRgb));
    root.style.setProperty('--muted', toHex(mix(inkRgb, bgRgb, 0.62)));
    root.style.setProperty('--line', toHex(isLightBg ? mix(bgRgb, inkRgb, 0.88) : mix(bgRgb, white, 0.84)));
    root.dataset.bg = 'custom';
  }

  if (!lang) {
    var navLang = String(window.navigator.language || '').slice(0, 2).toLowerCase();
    lang = ['kk', 'ru', 'en'].includes(navLang) ? navLang : 'ru';
  }
  root.lang = lang;
  try {
    document.cookie = 'lang=' + encodeURIComponent(lang) + '; path=/; max-age=31536000; samesite=lax';
  } catch (e) { /* cookie не обязателен, язык все равно применится */ }
})();
