import { api, toastError } from '../core/api.js';
import { state, setState } from '../core/state.js';
import { t, pick, money } from '../core/i18n.js';
import { esc, h } from '../core/dom.js';
import { toast } from '../core/toast.js';
import { skeletonRows } from '../ui/skeleton.js';
import { renderErrorView } from '../ui/errorView.js';
import { getGuestCart, saveGuestCart, formatReservationTime } from '../core/cart.js';
import { navigate } from '../core/router.js';
import { icon } from '../ui/icons.js';
import { emptyState } from '../ui/emptyState.js';

let mounted = false;
let root = null;
let items = [];
let subtotal = 0;
let discount = 0;
let couponCode = localStorage.getItem('couponCode') || '';
let timer = null;
let expiryNotified = false;

function renderCart() {
  if (!mounted || !root) return;
  const box = root.querySelector('#cart-body');
  if (!box) return;
  if (!items.length) {
    box.replaceChildren(emptyState({ icon: 'cart', title: t('cart.empty'), actionLabel: t('cart.continueShopping'), actionHref: '#/catalog' }));
    return;
  }
  const rowsEl = h('div', { id: 'cart-items' });
  for (const item of items) {
    const row = h('div', { class: 'item' + (item.available ? '' : ' cart-row-unavailable'), dataset: { row: item.productId } });
    if (item.image) {
      const img = document.createElement('img');
      img.className = 'seller-thumb';
      img.src = item.image;
      img.alt = '';
      img.loading = 'lazy';
      row.append(img);
    } else {
      row.append(h('span', { class: 'thumb seller-thumb-fallback' }, pick(item.title) || ''));
    }
    const main = h('div', { class: 'seller-row-main' },
      h('b', null, h('a', { class: 'product-title-link', href: '#/product/' + item.productId }, pick(item.title) || item.productId))
    );
    if (!item.available) main.append(h('span', { class: 'badge new' }, ' ' + t('cart.unavailable')));
    main.append(
      h('br'),
      h('span', { class: 'price' }, money(item.price))
    );
    if (state.token && item.reservedUntil) {
      const reserved = h('div', null);
      reserved.append(h('span', {
        class: 'reserved-pill' + (item.reservationActive ? '' : ' is-expired'),
        dataset: { reservedUntil: item.reservedUntil, reservationActive: item.reservationActive ? '1' : '' }
      }, ''));
      main.append(reserved);
    }
    row.append(main);

    const stepper = h('div', { class: 'stepper', 'aria-label': t('ord.qty') });
    const dec = h('button', { class: 'icon-btn', type: 'button', dataset: { dec: item.productId }, 'aria-label': '−' }, '−');
    const input = h('input', {
      type: 'number', min: '0', max: String(item.availableStock ?? item.stock ?? 100),
      value: String(item.quantity), dataset: { qty: item.productId }, 'aria-label': t('ord.qty')
    });
    const inc = h('button', { class: 'icon-btn', type: 'button', dataset: { inc: item.productId }, 'aria-label': '+' }, '+');
    stepper.append(dec, input, inc);
    row.append(stepper);
    row.append(h('b', null, money(item.price * item.quantity)));
    const remove = h('button', { class: 'btn sm danger', type: 'button', dataset: { remove: item.productId } }, t('cart.removeItem'));
    row.append(remove);
    rowsEl.append(row);
  }

  const couponForm = h('form', { id: 'coupon-form', class: 'row cart-coupon-form' },
    h('input', { id: 'coupon-code', value: couponCode, placeholder: t('cart.coupon'), 'aria-label': t('cart.coupon') }),
    h('button', { class: 'btn soft', type: 'submit' }, t('cart.apply'))
  );
  couponForm.addEventListener('submit', (e) => {
    e.preventDefault();
    couponCode = box.querySelector('#coupon-code').value.trim();
    if (couponCode) localStorage.setItem('couponCode', couponCode);
    else localStorage.removeItem('couponCode');
    loadCart();
  });

  const checkoutBtn = h('button', {
    class: 'btn cart-checkout-btn', type: 'button', id: 'checkout-btn',
    disabled: items.some((i) => !i.available)
  }, t('cart.goCheckout'));
  checkoutBtn.addEventListener('click', () => {
    if (!state.token) {
      toast(t('loginToOrder'));
      navigate('/login');
      return;
    }
    navigate('/checkout');
  });

  const summary = h('div', { class: 'card cart-summary' },
    h('div', { class: 'row-line' }, h('span', null, t('cart.subtotal')), h('b', null, money(subtotal))),
    h('div', { class: 'row-line' }, h('span', null, t('cart.discount')), h('span', null, '−' + money(discount))),
    h('div', { class: 'row-line grand' }, h('span', null, t('cart.total')), h('span', null, money(subtotal - discount))),
    checkoutBtn
  );

  box.replaceChildren(rowsEl, couponForm, summary);
  updateReservationLabels();

  box.querySelector('#cart-items').addEventListener('click', (e) => {
    const id = e.target.dataset.dec || e.target.dataset.inc || e.target.dataset.remove;
    if (!id) return;
    const item = items.find((i) => i.productId === id);
    if (!item) return;
    if (e.target.dataset.remove) updateQuantity(id, 0);
    else if (e.target.dataset.dec) updateQuantity(id, item.quantity - 1);
    else if (e.target.dataset.inc) updateQuantity(id, Math.min(item.quantity + 1, item.availableStock ?? item.stock ?? 100));
  });
  box.querySelector('#cart-items').addEventListener('change', (e) => {
    const id = e.target.dataset.qty;
    if (!id) return;
    const qty = parseInt(e.target.value, 10);
    if (Number.isInteger(qty) && qty >= 0) updateQuantity(id, qty);
  });
}

function updateReservationLabels() {
  if (!root) return;
  let expired = false;
  root.querySelectorAll('[data-reserved-until]').forEach((el) => {
    const until = new Date(el.dataset.reservedUntil).getTime();
    const left = until - Date.now();
    if (Number.isNaN(left)) return;
    if (left <= 0) {
      el.classList.add('is-expired');
      el.textContent = t('cart.reservationExpired');
      if (el.dataset.reservationActive) expired = true;
    } else {
      el.textContent = t('cart.reservedFor', { time: formatReservationTime(left) });
    }
  });
  if (expired && !expiryNotified) {
    expiryNotified = true;
    toast(t('cart.reservationExpired'));
    loadCart();
  }
}

async function updateQuantity(productId, quantity) {
  if (!state.token) {
    const cart = getGuestCart();
    if (quantity <= 0) delete cart[productId];
    else cart[productId] = quantity;
    saveGuestCart(cart);
    loadCart();
    return;
  }
  try {
    if (quantity <= 0) await api(`/cart/items/${productId}`, 'DELETE');
    else await api(`/cart/items/${productId}`, 'PUT', { quantity });
    expiryNotified = false;
    loadCart();
  } catch (err) {
    toastError(err);
    loadCart();
  }
}

async function loadGuestCart() {
  const cart = getGuestCart();
  const entries = Object.entries(cart).filter(([, q]) => Number(q) > 0);
  const loaded = await Promise.all(entries.map(async ([productId, quantity]) => {
    try {
      const p = await api(`/products/${productId}`);
      return {
        productId,
        title: p.name,
        price: p.price,
        image: p.images?.[0] || null,
        stock: p.stock,
        availableStock: p.availableStock ?? p.stock,
        quantity: Number(quantity),
        available: p.status === 'active' && (p.availableStock ?? p.stock) > 0
      };
    } catch (e) {
      return { productId, title: null, price: 0, image: null, stock: 0, availableStock: 0, quantity: Number(quantity), available: false };
    }
  }));
  items = loaded;
  subtotal = loaded.filter((i) => i.available).reduce((s, i) => s + i.price * i.quantity, 0);
  discount = 0;
}

async function loadCart() {
  if (root) {
    root.querySelector('#cart-error')?.replaceChildren();
    const body = root.querySelector('#cart-body');
    if (body) body.innerHTML = skeletonRows(3);
  }
  try {
    if (state.token) {
      const data = await api('/cart' + (couponCode ? '?couponCode=' + encodeURIComponent(couponCode) : ''));
      items = data.items;
      subtotal = data.subtotal;
      discount = data.discount || 0;
      expiryNotified = items.some((i) => i.reservedUntil && !i.reservationActive) ? expiryNotified : false;
      setState({ cartCount: data.count || 0 });
    } else {
      await loadGuestCart();
      discount = 0;
    }
    if (!mounted) return;
    renderCart();
  } catch (err) {
    if (!mounted || !root) return;
    if (couponCode && state.token && (err.status === 400 || err.status === 404)) {
      couponCode = '';
      localStorage.removeItem('couponCode');
      toastError(err);
      return loadCart();
    }
    renderErrorView(root.querySelector('#cart-error'), { status: err.status || 503, message: err.message, onRetry: () => loadCart() });
  }
}

function mount(container) {
  mounted = true;
  root = container;
  expiryNotified = false;
  couponCode = localStorage.getItem('couponCode') || '';
  container.innerHTML = `
    <div class="wrap page-main">
      <section class="panel">
        <h1>${esc(t('nav.cart'))}</h1>
        <div id="cart-body">${skeletonRows(3)}</div>
        <div id="cart-error"></div>
      </section>
    </div>`;
  clearInterval(timer);
  timer = setInterval(() => { if (mounted) updateReservationLabels(); }, 1000);
  loadCart();
}

function unmount() {
  mounted = false;
  root = null;
  clearInterval(timer);
  timer = null;
}

export { mount, unmount };
