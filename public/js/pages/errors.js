import { api } from '../core/api.js';
import { t } from '../core/i18n.js';
import { esc } from '../core/dom.js';
import { skeletonText } from '../ui/skeleton.js';

const LABELS = ['400 Bad Request', '401 Unauthorized', '403 Forbidden', '404 Not Found', '409 Conflict', '422 Unprocessable Content', '429 Too Many Requests', '500 Internal Server Error', '503 Service Unavailable'];

let mounted = false;

// Демонстрация кодов ошибок API: запрос уходит на /api/debug/:code, ответ печатается как есть
function mount(container) {
  mounted = true;
  container.innerHTML = `
    <div class="wrap page-main">
      <section class="panel">
        <h1>${esc(t('api.title'))}</h1><p class="sub">${esc(t('api.sub'))}</p>
        <div class="chips" id="eb"></div>
        <h2>${esc(t('api.response'))}</h2>
        <pre class="code" id="resp">{ }</pre>
      </section>
    </div>`;

  const resp = container.querySelector('#resp');
  for (const label of LABELS) {
    const btn = document.createElement('button');
    btn.className = 'chip';
    btn.textContent = label;
    btn.addEventListener('click', async () => {
      resp.innerHTML = skeletonText();
      try {
        const { status, data } = await api('/debug/' + label.slice(0, 3), 'GET', null, { raw: true });
        if (mounted) resp.textContent = `HTTP ${status}\n` + JSON.stringify(data, null, 2);
      } catch (err) {
        if (mounted) resp.textContent = `${err.status || 0} ${err.message || ''}`;
      }
    });
    container.querySelector('#eb').append(btn);
  }
}

function unmount() {
  mounted = false;
}

export { mount, unmount };
