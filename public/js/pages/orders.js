import { api } from '../core/api.js';
import { t, pick, getLang, LOCALES } from '../core/i18n.js';
import { esc } from '../core/dom.js';
import { skeletonRows } from '../ui/skeleton.js';
import { renderErrorView } from '../ui/errorView.js';
import { mountPagination } from '../ui/pagination.js';
import { navigate } from '../core/router.js';

let mounted = false;
let root = null;
let ordersData = null;
let ordersPage = 1;
let expanded = new Set();

function moneyOf(n) {
  return new Intl.NumberFormat({ ru: 'ru-RU', kk: 'kk-KZ', en: 'en-US' }[getLang()]).format(Number(n) || 0) + ' ₸';
}

function renderOrders() {
  if (!mounted || !root || !ordersData) return;
  const dateFmt = new Intl.DateTimeFormat(LOCALES[getLang()], { dateStyle: 'medium' });
  const box = root.querySelector('#lo');
  if (!ordersData.items.length) {
    box.innerHTML = `<p class="empty">${esc(t('ord.empty'))}</p>`;
  } else {
    box.innerHTML = ordersData.items.map((o) => {
      const open = expanded.has(o.id);
      const details = (o.items || []).map((i) => `<div class="order-line"><span><a class="product-title-link" href="#/product/${esc(i.product_id)}">${esc(pick(i.title))}</a> × ${esc(i.quantity)}</span><span>${esc(moneyOf(i.unit_price * i.quantity))}</span></div>`).join('');
      return `<div class="item">
        <div class="order-row-main">
          <b>${esc(t('ord.number', { id: o.id }))}</b> <span class="badge ${o.status === 'new' ? 'new' : ''}">${esc(t('status.' + o.status))}</span>
          <small>${esc(dateFmt.format(new Date(o.created_at)))}</small><br>
          <span class="price">${esc(moneyOf(o.total))}</span> <small>${esc(o.customer || '')}</small>
        </div>
        <button class="btn sm soft" type="button" data-expand="${esc(o.id)}" aria-expanded="${open}">${open ? '‹' : '›'}</button>
      </div>
      <div class="order-details" data-details="${esc(o.id)}" ${open ? '' : 'hidden'}>${details}</div>`;
    }).join('');
  }
  mountPagination(root.querySelector('#orders-pagination'), {
    page: ordersData.page,
    pages: ordersData.pages,
    onChange: (next) => navigate(`/orders?page=${next}`)
  });
}

async function loadOrders() {
  if (root) {
    root.querySelector('#ord-error')?.replaceChildren();
    const lo = root.querySelector('#lo');
    if (lo) lo.innerHTML = skeletonRows(4);
  }
  try {
    ordersData = await api(`/orders?page=${ordersPage}&limit=12`);
    if (!mounted) return;
    renderOrders();
  } catch (err) {
    if (!mounted || !root) return;
    renderErrorView(root.querySelector('#ord-error'), { status: err.status || 503, message: err.message, onRetry: () => loadOrders() });
  }
}

function mount(container, ctx = {}) {
  mounted = true;
  root = container;
  ordersData = null;
  expanded = new Set();
  ordersPage = Math.max(1, parseInt(ctx.query?.page, 10) || 1);
  container.innerHTML = `
    <div class="wrap page-main">
      <section class="panel">
        <h1>${esc(t('ord.title'))}</h1><p class="sub">${esc(t('ord.sub'))}</p>
        <div id="lo">${skeletonRows(4)}</div>
        <div id="orders-pagination"></div>
        <div id="ord-error"></div>
      </section>
    </div>`;

  container.querySelector('#lo').addEventListener('click', (e) => {
    const id = e.target.dataset?.expand;
    if (!id) return;
    const numId = Number(id);
    if (expanded.has(numId)) expanded.delete(numId);
    else expanded.add(numId);
    renderOrders();
  });

  loadOrders();
}

function unmount() {
  mounted = false;
  root = null;
  ordersData = null;
}

export { mount, unmount };
