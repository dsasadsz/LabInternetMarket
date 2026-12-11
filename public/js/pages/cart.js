import { api, toastError } from '../core/api.js';
import { state, setState } from '../core/state.js';
import { t, pick, getLang } from '../core/i18n.js';
import { esc, h, formatPhoneInput, normalizePhone } from '../core/dom.js';
import { toast } from '../core/toast.js';
import { skeletonRows } from '../ui/skeleton.js';
import { renderErrorView } from '../ui/errorView.js';
import { openModal } from '../ui/modal.js';
import { getGuestCart, saveGuestCart, refreshCartCount } from '../core/cart.js';
import { navigate } from '../core/router.js';

let mounted = false;
let root = null;
let items = [];
let subtotal = 0;
let discount = 0;
let couponCode = localStorage.getItem('couponCode') || '';
let confirmation = null;

function moneyOf(n) {
  return new Intl.NumberFormat({ ru: 'ru-RU', kk: 'kk-KZ', en: 'en-US' }[getLang()], { maximumFractionDigits: 2 }).format(Number(n) || 0) + ' ₸';
}

function renderCart() {
  if (!mounted || !root) return;
  if (confirmation) {
    renderConfirmation();
    return;
  }
  const box = root.querySelector('#cart-body');
  if (!items.length) {
    box.innerHTML = `
      <p class="empty">${esc(t('cart.empty'))}</p>
      <p class="cart-empty-action"><a class="btn" href="#/">${esc(t('cart.continueShopping'))}</a></p>`;
    return;
  }
  const rows = items.map((item) => `<div class="item${item.available ? '' : ' cart-row-unavailable'}" data-row="${esc(item.productId)}">
    ${item.image ? `<img class="seller-thumb" src="${esc(item.image)}" alt="" loading="lazy" decoding="async">` : `<span class="thumb seller-thumb-fallback">${esc(pick(item.title) || '')}</span>`}
    <div class="seller-row-main">
      <b><a class="product-title-link" href="#/product/${esc(item.productId)}">${esc(pick(item.title) || item.productId)}</a></b>
      ${item.available ? '' : `<span class="badge new">${esc(t('cart.unavailable'))}</span>`}<br>
      <span class="price">${esc(moneyOf(item.price))}</span>
    </div>
    <div class="stepper" aria-label="${esc(t('ord.qty'))}">
      <button class="icon-btn" type="button" data-dec="${esc(item.productId)}" aria-label="−">−</button>
      <input type="number" min="0" max="${esc(item.stock || 100)}" value="${esc(item.quantity)}" data-qty="${esc(item.productId)}" aria-label="${esc(t('ord.qty'))}">
      <button class="icon-btn" type="button" data-inc="${esc(item.productId)}" aria-label="+">+</button>
    </div>
    <b>${esc(moneyOf(item.price * item.quantity))}</b>
    <button class="btn sm danger" type="button" data-remove="${esc(item.productId)}">${esc(t('acc.avatarRemove'))}</button>
  </div>`).join('');

  box.innerHTML = `
    <div id="cart-items">${rows}</div>
    <form id="coupon-form" class="row cart-coupon-form">
      <input id="coupon-code" value="${esc(couponCode)}" placeholder="${esc(t('cart.coupon'))}" aria-label="${esc(t('cart.coupon'))}">
      <button class="btn soft" type="submit">${esc(t('cart.apply'))}</button>
    </form>
    <div class="card cart-summary">
      <div class="row-line"><span>${esc(t('cart.subtotal'))}</span><b>${esc(moneyOf(subtotal))}</b></div>
      <div class="row-line"><span>${esc(t('cart.discount'))}</span><span>−${esc(moneyOf(discount))}</span></div>
      <div class="row-line grand"><span>${esc(t('cart.total'))}</span><span>${esc(moneyOf(subtotal - discount))}</span></div>
      <button class="btn cart-checkout-btn" id="checkout-btn" type="button" ${items.some((i) => !i.available) ? 'disabled' : ''}>${esc(t('ord.create'))}</button>
    </div>`;

  box.querySelector('#checkout-btn')?.addEventListener('click', doCheckout);
  box.querySelector('#coupon-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    couponCode = box.querySelector('#coupon-code').value.trim();
    if (couponCode) localStorage.setItem('couponCode', couponCode);
    else localStorage.removeItem('couponCode');
    loadCart();
  });
  box.querySelector('#cart-items').addEventListener('click', (e) => {
    const id = e.target.dataset.dec || e.target.dataset.inc || e.target.dataset.remove;
    if (!id) return;
    const item = items.find((i) => i.productId === id);
    if (!item) return;
    if (e.target.dataset.remove) updateQuantity(id, 0);
    else if (e.target.dataset.dec) updateQuantity(id, item.quantity - 1);
    else if (e.target.dataset.inc) updateQuantity(id, Math.min(item.quantity + 1, item.stock || 100));
  });
  box.querySelector('#cart-items').addEventListener('change', (e) => {
    const id = e.target.dataset.qty;
    if (!id) return;
    const qty = parseInt(e.target.value, 10);
    if (Number.isInteger(qty) && qty >= 0) updateQuantity(id, qty);
  });
}

function renderConfirmation() {
  const box = root.querySelector('#cart-body');
  if (!box || !confirmation) return;
  const order = confirmation;
  box.innerHTML = `
    <div class="card order-confirmation">
      <h2>${esc(t('cart.orderDone'))}</h2>
      <p><b>${esc(t('ord.number', { id: order.id }))}</b> <span class="badge ${order.status === 'new' ? 'new' : ''}">${esc(t('status.' + order.status))}</span></p>
      <div class="order-confirmation-list">
        ${(order.items || []).map((i) => `<div class="order-line"><span>${esc(pick(i.title))} × ${esc(i.quantity)}</span><span>${esc(moneyOf(i.unit_price * i.quantity))}</span></div>`).join('')}
        <div class="order-line"><span>${esc(t('cart.discount'))}</span><span>${order.coupon_code ? '−' + esc(moneyOf(order.discount)) : '—'}</span></div>
        <div class="order-line grand"><span>${esc(t('cart.total'))}</span><span>${esc(moneyOf(order.total))}</span></div>
      </div>
      <p class="muted">${esc(t('cart.shipTo'))}: ${esc(order.ship_address || '')} · ${esc(order.ship_phone || '')}</p>
      <div class="acts confirmation-acts">
        <a class="btn" href="#/">${esc(t('cart.continueShopping'))}</a>
        <a class="btn soft" href="#/orders">${esc(t('nav.orders'))}</a>
      </div>
    </div>`;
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
        quantity: Number(quantity),
        available: p.status === 'active' && p.stock > 0
      };
    } catch (e) {
      return { productId, title: null, price: 0, image: null, stock: 0, quantity: Number(quantity), available: false };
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
    if (body && !confirmation) body.innerHTML = skeletonRows(3);
  }
  try {
    if (state.token) {
      const data = await api('/cart' + (couponCode ? '?couponCode=' + encodeURIComponent(couponCode) : ''));
      items = data.items;
      subtotal = data.subtotal;
      discount = data.discount || 0;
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

async function openDeliveryModal(missing) {
  let me = null;
  try {
    me = await api('/me');
  } catch (e) { /* профиль подставится пустым, сервер проверит при сохранении */ }
  const profile = me?.profile || {};
  const phoneInput = h('input', { value: profile.phone || '', placeholder: '+7 (___) ___-__-__', autocomplete: 'tel', 'aria-label': t('f.phone') });
  phoneInput.addEventListener('input', () => formatPhoneInput(phoneInput));
  const cityInput = h('input', { value: profile.city || '', 'aria-label': t('f.city'), autocomplete: 'address-level2' });
  const addressInput = h('input', { value: profile.address || '', 'aria-label': t('f.address'), autocomplete: 'street-address' });
  const missingLabels = (missing || []).map((f) => t('f.' + f)).join(', ');
  const body = h('div', { class: 'stack' },
    missingLabels ? h('p', { class: 'need-box' }, t('acc.needFields') + ' ' + missingLabels) : null,
    h('label', { class: 'form-field' }, t('f.phone'), phoneInput),
    h('label', { class: 'form-field' }, t('f.city'), cityInput),
    h('label', { class: 'form-field' }, t('f.address'), addressInput),
    h('p', null, h('a', { href: '#/account?need=phone,city,address' }, t('cart.goAccount')))
  );
  let closeModal = () => {};
  const saveAndCheckout = async () => {
    try {
      await api('/me/profile', 'PUT', {
        phone: normalizePhone(phoneInput.value),
        city: cityInput.value.trim(),
        address: addressInput.value.trim()
      });
      closeModal();
      doCheckout();
    } catch (err) {
      toastError(err);
    }
  };
  closeModal = openModal({
    title: t('cart.shipTo'),
    body,
    actions: [
      { label: t('close'), kind: 'soft', onClick: (close) => close() },
      { label: t('cart.saveAndContinue'), onClick: () => { saveAndCheckout(); } }
    ]
  });
}

async function doCheckout() {
  if (!state.token) {
    toast(t('loginToOrder'));
    navigate('/login');
    return;
  }
  try {
    const order = await api('/checkout', 'POST', couponCode ? { couponCode } : {});
    if (!mounted) return;
    confirmation = order;
    couponCode = '';
    localStorage.removeItem('couponCode');
    setState({ cartCount: 0 });
    toast(t('cart.orderDone'), true);
    renderCart();
  } catch (err) {
    if (!mounted) return;
    if (err.status === 422 && Array.isArray(err.details) && err.details.some((d) => ['phone', 'city', 'address'].includes(d))) {
      openDeliveryModal(err.details);
      return;
    }
    toastError(err);
    loadCart();
  }
}

function mount(container) {
  mounted = true;
  root = container;
  confirmation = null;
  couponCode = localStorage.getItem('couponCode') || '';
  container.innerHTML = `
    <div class="wrap page-main">
      <section class="panel">
        <h1>${esc(t('nav.cart'))}</h1>
        <div id="cart-body">${skeletonRows(3)}</div>
        <div id="cart-error"></div>
      </section>
    </div>`;
  loadCart();
}

function unmount() {
  mounted = false;
  root = null;
  confirmation = null;
}

export { mount, unmount };
