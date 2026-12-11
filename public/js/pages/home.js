import { api } from '../core/api.js';
import { state } from '../core/state.js';
import { t, pick } from '../core/i18n.js';
import { esc } from '../core/dom.js';
import { skeletonRows, skeletonText } from '../ui/skeleton.js';
import { renderErrorView } from '../ui/errorView.js';
import { icon } from '../ui/icons.js';
import { getRecent } from '../core/recent.js';

let mounted = false;
let root = null;

function miniCard(p) {
  return `<article class="product">
    <div class="product-photo-wrap">
      ${p.images?.[0] ? `<img class="product-photo" src="${esc(p.images[0])}" alt="" loading="lazy" decoding="async">` : `<div class="product-photo-fallback">${icon('cat-' + p.category)}</div>`}
    </div>
    <h4><a class="product-title-link" href="#/product/${esc(p._id)}">${esc(pick(p.name))}</a></h4>
    <div class="price">${esc(String(p.price))}</div>
    <small>★ ${p.ratingAvg === null ? '—' : Number(p.ratingAvg).toFixed(1)} (${esc(p.ratingCount || 0)})</small>
  </article>`;
}

function renderHome({ facets, fresh, popular, recent }) {
  if (!mounted || !root) return;
  const featured = popular[0] || fresh[0];
  const benefits = [
    ['truck', t('home.benefitDeliveryTitle'), t('home.benefitDeliveryText')],
    ['shield', t('home.benefitWarrantyTitle'), t('home.benefitWarrantyText')],
    ['chat', t('home.benefitSupportTitle'), t('home.benefitSupportText')],
    ['card', t('home.benefitPaymentTitle'), t('home.benefitPaymentText')]
  ];
  const sellHref = !state.token ? '#/register' : (['seller', 'admin'].includes(state.user?.role) ? '#/seller' : '#/register');
  root.querySelector('#home-body').innerHTML = `
    <section class="home-hero">
      <div class="wrap home-hero-grid">
        <div>
          <h1>${esc(t('home.heroTitle'))}</h1>
          <p>${esc(t('home.heroText'))}</p>
          <p><a class="btn" href="#/catalog">${esc(t('nav.catalog'))}</a></p>
        </div>
        ${featured ? `<a class="home-hero-card" href="#/product/${esc(featured._id)}">
          ${featured.images?.[0] ? `<img src="${esc(featured.images[0])}" alt="" loading="lazy" decoding="async">` : `<div class="product-photo-fallback">${icon('cat-' + featured.category)}</div>`}
          <b>${esc(pick(featured.name))}</b>
        </a>` : ''}
      </div>
    </section>
    <div class="wrap page-main">
      <div class="benefits-grid">
        ${benefits.map(([ic, title, text]) => `<div class="benefit-card"><span class="benefit-icon">${''}</span><b>${esc(title)}</b><small>${esc(text)}</small></div>`).join('')}
      </div>
      <div class="home-row-head"><h2>${esc(t('home.categories'))}</h2></div>
      <div class="category-tiles">
        ${(facets?.categories || []).map((c) => `<a class="category-tile" href="#/catalog?category=${esc(c.category)}"><span class="category-tile-icon">${''}</span><b>${esc(t('category.' + c.category))}</b><small>${esc(c.count)} ${esc(t('seller.statsProducts'))}</small></a>`).join('')}
      </div>
      <div class="home-row-head"><h2>${esc(t('home.newProducts'))}</h2><a href="#/catalog?sort=new">${esc(t('nav.catalog'))} ›</a></div>
      <div class="grid">${fresh.map(miniCard).join('')}</div>
      <div class="home-row-head"><h2>${esc(t('home.popular'))}</h2><a href="#/catalog?sort=rating">${esc(t('nav.catalog'))} ›</a></div>
      <div class="grid">${popular.map(miniCard).join('')}</div>
      ${recent.length ? `<div class="home-row-head"><h2>${esc(t('favorites.recent'))}</h2></div><div class="grid">${recent.map(miniCard).join('')}</div>` : ''}
      <section class="sell-block">
        <div>
          <h2>${esc(t('home.sellTitle'))}</h2>
          <p>${esc(t('home.sellText'))}</p>
        </div>
        <a class="btn" href="${sellHref}">${esc(t('home.sellCta'))}</a>
      </section>
    </div>`;
  // Иконки в benefit и category плитках вставляем элементами, чтобы не собирать SVG строками в шаблоне
  root.querySelectorAll('.benefit-icon').forEach((slot, i) => slot.append(icon(benefits[i][0])));
  root.querySelectorAll('.category-tile-icon').forEach((slot, i) => {
    slot.append(icon('cat-' + facets.categories[i].category));
  });
}

async function loadHome() {
  try {
    const recentIds = getRecent();
    const [facets, freshData, popularData, recentData] = await Promise.all([
      api('/products/facets'),
      api('/products?sort=new&limit=4'),
      api('/products?sort=rating&limit=4'),
      recentIds.length ? api('/products?ids=' + encodeURIComponent(recentIds.join(',')) + '&limit=48') : Promise.resolve({ items: [] })
    ]);
    if (!mounted) return;
    const recentItems = Array.isArray(recentData) ? recentData : recentData.items || [];
    const recent = recentIds.map((id) => recentItems.find((p) => p._id === id)).filter(Boolean);
    renderHome({ facets, fresh: freshData.items || [], popular: popularData.items || [], recent });
  } catch (err) {
    if (!mounted || !root) return;
    renderErrorView(root.querySelector('#home-body'), { status: err.status || 503, message: err.message, onRetry: () => loadHome() });
  }
}

function mount(container) {
  mounted = true;
  root = container;
  container.innerHTML = `
    <div id="home-body">${skeletonText()}${skeletonRows(2)}</div>`;
  loadHome();
}

function unmount() {
  mounted = false;
  root = null;
}

export { mount, unmount };
