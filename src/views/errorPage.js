const { translate } = require('../messages');

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const ICONS = {
  400: '<circle cx="12" cy="12" r="9"/><path d="M12 8v5"/><path d="M12 16.5h.01"/>',
  401: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  403: '<path d="M12 3l7 3v5c0 5-3.5 8-7 10-3.5-2-7-5-7-10V6z"/><path d="M9.5 9.5l5 5M14.5 9.5l-5 5"/>',
  404: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
  409: '<path d="M4 8h13l-3-3M20 16H7l3 3"/>',
  413: '<path d="M12 16V5M7 10l5-5 5 5"/><path d="M4 20h16"/>',
  422: '<path d="M6 3h8l4 4v14H6z"/><path d="M9.5 12.5l5 5M14.5 12.5l-5 5"/>',
  429: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2.5h6"/>',
  500: '<rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 7.5h.01M7 16.5h.01"/>',
  503: '<path d="M2.5 9.5a15 15 0 0 1 5.2-3.2M21.5 9.5a15 15 0 0 0-8-3.7M5 12.8a10 10 0 0 1 2.8-2M19 12.8a10 10 0 0 0-3.6-2.2M9 15.8a5.5 5.5 0 0 1 6 0M12 20h.01"/><path d="M3 3l18 18"/>'
};
const RETRY_STATUSES = [429, 500, 503];

// Рендерит полностраничную HTML-ошибку в общем оформлении сайта
function renderErrorPage(status, lang = 'ru', message) {
  const code = Number(status) || 500;
  const titleKey = `page.${code}.title`;
  const textKey = `page.${code}.text`;
  const title = translate(titleKey, lang) !== titleKey ? translate(titleKey, lang) : translate(`http.${code}`, lang);
  const text = translate(textKey, lang) !== textKey ? translate(textKey, lang) : translate(`http.${code}`, lang);
  const detail = message && message !== title && message !== text ? `<p class="error-detail">${esc(message)}</p>` : '';
  const retry = RETRY_STATUSES.includes(code) ? `<button class="btn soft" type="button" data-retry>${esc(translate('page.retry', lang))}</button>` : '';
  const icon = ICONS[code] || '<path d="M12 4L2.5 20h19z"/><path d="M12 10v4M12 17.5h.01"/>';

  return `<!DOCTYPE html>
<html lang="${esc(lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${code} · ${esc(title)}</title>
<script src="/js/boot.js"></script>
<link rel="stylesheet" href="/css/tokens.css">
<link rel="stylesheet" href="/css/base.css">
<link rel="stylesheet" href="/css/components.css">
</head>
<body>
<header class="top">
  <div class="wrap top-row">
    <a class="brand" href="/"><span class="logo" aria-hidden="true">T</span><span>${esc(translate('page.brand', lang))}</span></a>
  </div>
</header>
<main class="wrap error-page">
  <div class="error-card">
    <div class="error-icon" aria-hidden="true"><svg viewBox="0 0 24 24">${icon}</svg></div>
    <p class="error-code">${code}</p>
    <h1 class="error-title">${esc(title)}</h1>
    <p class="error-text">${esc(text)}</p>
    ${detail}
    <div class="error-actions">
      <a class="btn" href="/">${esc(translate('page.home', lang))}</a>
      <button class="btn soft" type="button" data-back>${esc(translate('page.back', lang))}</button>
      ${retry}
    </div>
  </div>
</main>
<script src="/js/error-page.js"></script>
</body>
</html>
`;
}

module.exports = { renderErrorPage };
