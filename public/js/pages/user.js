import { api } from '../core/api.js';
import { t, pick, getLang, LOCALES } from '../core/i18n.js';
import { esc } from '../core/dom.js';
import { skeletonText } from '../ui/skeleton.js';
import { renderErrorView } from '../ui/errorView.js';
import { starsHTML } from '../ui/stars.js';
import { avatarElement } from '../ui/avatar.js';

let mounted = false;
let root = null;
let current = null;

function renderProfile() {
  if (!mounted || !root || !current) return;
  const dateFmt = new Intl.DateTimeFormat(LOCALES[getLang()], { dateStyle: 'medium' });
  const joined = current.joinedAt ? dateFmt.format(new Date(current.joinedAt)) : '';
  const isAdminOrBlocked = current.role === 'admin' || (!current.seller && !current.reviews && !current.purchases);

  let html = `
    <div class="wrap page-main">
      <section class="panel">
        <div class="user-head">
          <span id="user-avatar"></span>
          <div>
            <h1>${esc(current.name)}</h1>
            <p class="muted"><span class="badge cat">${esc(t('role.' + current.role))}</span>${current.seller?.verified ? ` <span class="badge">${esc(t('verified.badge'))}</span>` : ''} ${esc(t('acc.created'))}: ${esc(joined)}</p>
          </div>
        </div>`;

  if (!isAdminOrBlocked) {
    if (current.seller) {
      const avg = current.seller.ratingAvg;
      html += `
        <h2>${esc(t('user.sellerProducts'))}</h2>
        <p>${starsHTML(Math.round(avg || 0))} ${avg === null ? '—' : Number(avg).toFixed(1)} (${esc(current.seller.ratingCount)}) · ${esc(t('seller.statsProducts'))}: ${esc(current.seller.productCount)}</p>
        <div id="user-products">${skeletonText()}</div>`;
    }
    html += `<h2>${esc(t('user.reviewsWritten'))}</h2><div id="user-reviews">`;
    if (current.reviews?.length) {
      html += current.reviews.map((r) => `<div class="item"><div>
        ${starsHTML(r.rating)} <small>${esc(dateFmt.format(new Date(r.createdAt)))}</small><br>
        ${r.productId ? `<a class="product-title-link" href="#/product/${esc(r.productId)}">${esc(pick(r.productTitle))}</a>: ` : ''}${esc(r.text)}
      </div></div>`).join('');
    } else {
      html += `<p class="empty">${esc(t('user.noReviews'))}</p>`;
    }
    html += `</div>`;

    html += `<h2>${esc(t('user.purchases'))}</h2>`;
    if (current.purchases === undefined) {
      html += `<p class="muted">${esc(t('user.purchasesHidden'))}</p>`;
    } else if (current.purchases.length) {
      html += current.purchases.map((p) => `<div class="item"><div><a class="product-title-link" href="#/product/${esc(p.productId)}">${esc(pick(p.title))}</a><br><small>${esc(dateFmt.format(new Date(p.boughtAt)))}</small></div></div>`).join('');
    } else {
      html += `<p class="empty">${esc(t('user.noPurchases'))}</p>`;
    }
  }
  html += `</section></div>`;
  root.querySelector('#user-body').innerHTML = html;

  root.querySelector('#user-avatar').append(avatarElement(current, null, { large: true }));
  if (current.seller) loadSellerProducts();
}

async function loadSellerProducts() {
  try {
    const data = await api(`/products?sellerId=${current.id}&limit=12`);
    if (!mounted || !root) return;
    const box = root.querySelector('#user-products');
    if (!box) return;
    const items = Array.isArray(data) ? data : data.items || [];
    box.innerHTML = items.length ? `<div class="grid">${items.map((p) => `<article class="product">
      ${p.images?.[0] ? `<img class="product-img" src="${esc(p.images[0])}" alt="" loading="lazy" decoding="async">` : ''}
      <h4><a class="product-title-link" href="#/product/${esc(p._id)}">${esc(pick(p.name))}</a></h4>
      <div class="price">${esc(String(p.price))}</div>
    </article>`).join('')}</div>` : `<p class="empty">${esc(t('cat.empty'))}</p>`;
  } catch (err) {
    const box = root?.querySelector('#user-products');
    if (box && mounted) renderErrorView(box, { status: err.status || 503, message: err.message, onRetry: () => loadSellerProducts() });
  }
}

async function loadProfile(id) {
  try {
    current = await api(`/users/${id}/public`);
    if (!mounted) return;
    renderProfile();
  } catch (err) {
    if (!mounted || !root) return;
    renderErrorView(root.querySelector('#user-body'), { status: err.status || 503, message: err.message, onRetry: () => loadProfile(id) });
  }
}

function mount(container, ctx = {}) {
  mounted = true;
  root = container;
  current = null;
  container.innerHTML = `
    <div class="wrap page-main">
      <div id="user-body">${skeletonText()}</div>
    </div>`;
  loadProfile(ctx.params?.id || '');
}

function unmount() {
  mounted = false;
  root = null;
  current = null;
}

export { mount, unmount };
