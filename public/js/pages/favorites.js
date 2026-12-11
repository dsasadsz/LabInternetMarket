import { api, toastError } from '../core/api.js';
import { state } from '../core/state.js';
import { t, money, pick } from '../core/i18n.js';
import { esc } from '../core/dom.js';
import { toast } from '../core/toast.js';
import { skeletonCards } from '../ui/skeleton.js';
import { renderErrorView } from '../ui/errorView.js';
import { refreshFavorites, toggleFavorite } from '../core/favorites.js';
import { icon } from '../ui/icons.js';
import { addToCart } from '../core/cart.js';
import { cabinetLayout } from '../ui/cabinetLayout.js';
import { emptyState } from '../ui/emptyState.js';

let mounted = false;
let root = null;
let products = [];

function renderFavorites() {
  if (!mounted || !root) return;
  const box = root.querySelector('#favorites-body');
  const ordered = state.favorites.map((id) => products.find((p) => p._id === id)).filter(Boolean);
  if (!ordered.length) {
    box.replaceChildren(emptyState({ icon: 'heart', title: t('favorites.empty'), actionLabel: t('cart.continueShopping'), actionHref: '#/catalog' }));
    return;
  }
  box.innerHTML = `<div class="grid">${ordered.map((p) => `<article class="product" data-product-card="${esc(p._id)}">
    <div class="product-photo-wrap">
      ${p.images?.[0] ? `<img class="product-photo" src="${esc(p.images[0])}" alt="" loading="lazy" decoding="async">` : `<div class="product-photo-fallback">${esc(pick(p.name))}</div>`}
      <button class="fav-btn on" type="button" data-fav="${esc(p._id)}" aria-pressed="true" aria-label="${esc(t('favorites.toggle'))}"></button>
      <button class="btn sm product-add" type="button" data-cart="${esc(p._id)}" data-stock="${esc(p.stock)}" ${p.stock > 0 ? '' : 'disabled'}>${esc(t('cart.add'))}</button>
    </div>
    <h4><a class="product-title-link" href="#/product/${esc(p._id)}">${esc(pick(p.name))}</a></h4>
    <div class="price">${esc(money(p.price))}</div>
  </article>`).join('')}</div>`;
  box.querySelectorAll('[data-fav]').forEach((btn) => {
    btn.append(icon('heart'));
  });
}

async function loadFavorites() {
  if (root) {
    root.querySelector('#favorites-error')?.replaceChildren();
    const body = root.querySelector('#favorites-body');
    if (body) body.innerHTML = skeletonCards(4);
  }
  try {
    await refreshFavorites();
    const ids = state.favorites;
    products = [];
    for (let i = 0; i < ids.length; i += 48) {
      const chunk = ids.slice(i, i + 48);
      if (!chunk.length) break;
      const data = await api('/products?ids=' + encodeURIComponent(chunk.join(',')) + '&limit=48');
      products.push(...(Array.isArray(data) ? data : data.items || []));
    }
    if (!mounted) return;
    renderFavorites();
  } catch (err) {
    if (!mounted || !root) return;
    renderErrorView(root.querySelector('#favorites-error'), { status: err.status || 503, message: err.message, onRetry: () => loadFavorites() });
  }
}

function mount(container) {
  mounted = true;
  root = container;
  products = [];
  container.innerHTML = `<div class="wrap page-main"><div id="cabinet-slot"></div></div>`;
  const { layout, content } = cabinetLayout('favorites');
  container.querySelector('#cabinet-slot')?.replaceChildren(layout);
  content.innerHTML = `
    <section class="panel">
      <h1>${esc(t('favorites.title'))}</h1>
      <div id="favorites-body">${skeletonCards(4)}</div>
      <div id="favorites-error"></div>
    </section>`;

  container.querySelector('#favorites-body').addEventListener('click', async (e) => {
    const favBtn = e.target.closest('[data-fav]');
    if (favBtn) {
      try {
        await toggleFavorite(favBtn.dataset.fav);
      } catch (err) {
        toastError(err);
        return;
      }
      renderFavorites();
      return;
    }
    const cartBtn = e.target.closest('[data-cart]');
    if (cartBtn) {
      try {
        await addToCart(cartBtn.dataset.cart, 1, Number(cartBtn.dataset.stock));
        cartBtn.classList.add('added');
        setTimeout(() => cartBtn.classList.remove('added'), 600);
        toast(t('cart.added'), true);
      } catch (err) {
        toastError(err);
      }
    }
  });

  loadFavorites();
}

function unmount() {
  mounted = false;
  root = null;
  products = [];
}

export { mount, unmount };
