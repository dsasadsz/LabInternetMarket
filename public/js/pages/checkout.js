import { api, toastError } from '../core/api.js';
import { state, setState, setUser, setSession } from '../core/state.js';
import { t, pick, money, getLang, LOCALES } from '../core/i18n.js';
import { esc, h, formatPhoneInput, normalizePhone } from '../core/dom.js';
import { toast } from '../core/toast.js';
import { skeletonRows } from '../ui/skeleton.js';
import { renderErrorView } from '../ui/errorView.js';
import { navigate } from '../core/router.js';
import { icon } from '../ui/icons.js';
import { formatReservationTime } from '../core/cart.js';
import { createDeliveryForm } from './account.js';
import { timelineElement } from '../ui/timeline.js';
import { emptyState } from '../ui/emptyState.js';

let mounted = false;
let root = null;
let step = 1;
let cartData = null;
let meData = null;
let providers = [{ id: 'demo', mode: 'demo', enabled: true }];
let selectedProvider = 'demo';
let simulateMode = 'success';
let couponCode = localStorage.getItem('couponCode') || '';
let deliveryFormApi = null;
let createdOrder = null;
let paymentResult = null;
let placing = false;
let timer = null;
let expiryNotified = false;
let paymentFailedMessage = false;

const STEP_KEYS = ['checkout.stepContacts', 'checkout.stepDelivery', 'checkout.stepPayment', 'checkout.stepConfirmation'];

function newIdempotencyKey() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return 'pay-' + Date.now() + '-' + Math.random().toString(36).slice(2, 12);
}

function renderSteps() {
  const box = root?.querySelector('#checkout-steps');
  if (!box) return;
  box.replaceChildren();
  STEP_KEYS.forEach((key, index) => {
    const num = index + 1;
    const stateName = step === 4 ? 'done' : num < step ? 'done' : num === step ? 'current' : 'todo';
    const btn = h('button', {
      class: 'checkout-step is-' + stateName,
      type: 'button',
      disabled: !(num < step),
      'aria-current': num === step && step !== 4 ? 'step' : null
    },
      h('span', { class: 'checkout-step-num' }, stateName === 'done' ? '✓' : String(num)),
      h('span', { class: 'checkout-step-label' }, t(key))
    );
    btn.addEventListener('click', () => { if (num < step) showStep(num); });
    box.append(btn);
    if (num < STEP_KEYS.length) box.append(h('span', { class: 'checkout-step-line', 'aria-hidden': 'true' }));
  });
}

function nearestReservation() {
  const items = cartData?.items || [];
  const times = items.map((i) => i.reservedUntil).filter(Boolean).map((v) => new Date(v).getTime()).filter((n) => n > Date.now());
  return times.length ? Math.min(...times) : null;
}

function renderSummary() {
  const box = root?.querySelector('#checkout-summary-col');
  if (!box) return;
  box.replaceChildren();
  const card = h('div', { class: 'card checkout-summary' },
    h('h2', null, t('checkout.yourOrder'))
  );
  const until = nearestReservation();
  if (until && step !== 4) {
    card.append(h('div', { class: 'reserved-pill checkout-reserved', dataset: { reservedUntil: new Date(until).toISOString() } }, ''));
  }
  const items = createdOrder?.items || cartData?.items || [];
  const list = h('div', { class: 'checkout-summary-items' });
  if (!items.length && step === 4) {
    list.append(h('p', { class: 'muted' }, '—'));
  } else {
    for (const item of items) {
      const title = pick(item.title);
      const qty = item.quantity;
      const price = item.unit_price ?? item.price ?? 0;
      list.append(h('div', { class: 'checkout-summary-line' },
        h('span', null, title + ' × ' + qty),
        h('span', null, money(price * qty))
      ));
    }
  }
  card.append(list);

  const subtotal = createdOrder?.subtotal ?? cartData?.subtotal ?? 0;
  const discount = createdOrder?.discount ?? cartData?.discount ?? 0;
  const total = createdOrder?.total ?? cartData?.total ?? 0;
  card.append(
    h('div', { class: 'row-line' }, h('span', null, t('cart.subtotal')), h('b', null, money(subtotal))),
    h('div', { class: 'row-line' }, h('span', null, t('cart.discount')), h('span', null, '−' + money(discount))),
    h('div', { class: 'row-line' }, h('span', null, t('checkout.delivery')), h('span', null, t('checkout.deliveryFree'))),
    h('div', { class: 'row-line grand' }, h('span', null, t('cart.total')), h('span', null, money(total)))
  );

  if (step !== 4 && cartData) {
    const form = h('form', { class: 'row checkout-coupon' },
      h('input', { id: 'checkout-coupon-code', value: couponCode, placeholder: t('cart.coupon'), 'aria-label': t('cart.coupon') }),
      h('button', { class: 'btn soft sm', type: 'submit' }, t('cart.apply'))
    );
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      couponCode = form.querySelector('#checkout-coupon-code').value.trim();
      if (couponCode) localStorage.setItem('couponCode', couponCode);
      else localStorage.removeItem('couponCode');
      loadCheckout(false);
    });
    card.append(form);
  }
  box.append(card);
  updateReservationLabels();
}

function updateReservationLabels() {
  if (!root) return;
  root.querySelectorAll('[data-reserved-until]').forEach((el) => {
    const left = new Date(el.dataset.reservedUntil).getTime() - Date.now();
    if (left <= 0) {
      el.textContent = t('cart.reservationExpired');
      el.classList.add('is-expired');
      if (!expiryNotified && step !== 4) {
        expiryNotified = true;
        toast(t('cart.reservationExpired'));
        loadCheckout(false);
      }
    } else {
      el.textContent = t('cart.reservedFor', { time: formatReservationTime(left) });
    }
  });
}

function stepShell(form) {
  return form;
}

function renderStepContacts() {
  const box = root.querySelector('#checkout-main');
  const profile = meData?.profile || {};
  const nameInput = h('input', { id: 'co-name', value: meData?.user?.name || '', required: true, minlength: '2', autocomplete: 'name', 'aria-label': t('f.cname') });
  const phoneInput = h('input', { id: 'co-phone', value: profile.phone || '', placeholder: '+7 (___) ___-__-__', autocomplete: 'tel', required: true, 'aria-label': t('f.phone') });
  phoneInput.addEventListener('input', () => formatPhoneInput(phoneInput));
  const form = h('form', { class: 'stack checkout-step-form', id: 'step1-form' },
    h('h2', null, t('checkout.stepContacts')),
    h('label', { class: 'form-field' }, t('f.cname'), nameInput),
    h('label', { class: 'form-field' }, t('f.phone'), phoneInput),
    h('p', { class: 'muted' }, t('checkout.contactsHint')),
    state.user?.email ? h('p', { class: 'muted' }, t('f.email') + ': ' + state.user.email) : null,
    h('div', { class: 'acts checkout-nav' },
      h('button', { class: 'btn', type: 'submit' }, t('checkout.continue'))
    )
  );
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const phone = normalizePhone(phoneInput.value);
    const name = nameInput.value.trim();
    if (name.length < 2 || phone.replace(/\D/g, '').length < 10) {
      toast(t('checkout.invalidContacts'));
      return;
    }
    try {
      if (name !== meData?.user?.name) {
        const saved = await api('/me', 'PATCH', { name });
        if (saved.token) setSession(saved.token, saved.user);
        else setUser(saved.user);
        if (meData) meData = { ...meData, user: saved.user };
      }
      if (deliveryFormApi) deliveryFormApi.inputs.phone.value = phoneInput.value;
      showStep(2);
    } catch (err) {
      toastError(err);
    }
  });
  box.replaceChildren(stepShell(form));
}

function renderStepDelivery() {
  const box = root.querySelector('#checkout-main');
  if (!deliveryFormApi) deliveryFormApi = createDeliveryForm(meData?.profile || {});
  const form = h('form', { class: 'stack checkout-step-form', id: 'step2-form' },
    h('h2', null, t('checkout.stepDelivery')),
    h('div', { id: 'delivery-slot' }),
    h('div', { class: 'acts checkout-nav' },
      h('button', { class: 'btn soft', type: 'button', id: 'step2-back' }, t('checkout.back')),
      h('button', { class: 'btn', type: 'submit' }, t('checkout.continue'))
    )
  );
  form.querySelector('#delivery-slot')?.append(deliveryFormApi.element);
  form.querySelector('#step2-back')?.addEventListener('click', () => showStep(1));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const values = deliveryFormApi.values();
    if (!values.city || !values.address || values.phone.replace(/\D/g, '').length < 10) {
      toast(t('checkout.invalidDelivery'));
      return;
    }
    try {
      await api('/me/profile', 'PUT', values);
      if (meData) meData = { ...meData, profile: values, profileComplete: true };
      showStep(3);
    } catch (err) {
      toastError(err);
    }
  });
  box.replaceChildren(form);
}

function renderStepPayment() {
  const box = root.querySelector('#checkout-main');
  const form = h('div', { class: 'stack checkout-step-form' },
    h('h2', null, t('checkout.stepPayment'))
  );
  if (paymentFailedMessage) {
    form.append(h('div', { class: 'need-box', role: 'alert' }, t('checkout.paymentFailed')));
  }
  const providerBox = h('div', { class: 'stack' }, h('span', { class: 'form-field' }, t('payment.method')));
  for (const provider of providers) {
    const labelText = provider.id === 'demo' ? t('payment.demo') : provider.id;
    const input = h('input', {
      type: 'radio', name: 'provider', value: provider.id,
      checked: selectedProvider === provider.id,
      disabled: !provider.enabled
    });
    input.addEventListener('change', () => { selectedProvider = provider.id; renderStepPayment(); });
    providerBox.append(h('label', { class: 'radio-row' }, input, h('span', null, labelText), provider.enabled ? null : h('span', { class: 'badge new' }, t('payment.providerUnavailable'))));
  }
  form.append(providerBox);

  if (selectedProvider === 'demo') {
    const simBox = h('div', { class: 'stack' });
    for (const mode of ['success', 'failure']) {
      const input = h('input', { type: 'radio', name: 'simulate', value: mode, checked: simulateMode === mode });
      input.addEventListener('change', () => { simulateMode = mode; });
      simBox.append(h('label', { class: 'radio-row' }, input, h('span', null, mode === 'success' ? t('payment.simulateSuccess') : t('payment.simulateFailure'))));
    }
    form.append(simBox);
  }

  const placeBtn = h('button', { class: 'btn checkout-place', type: 'button', id: 'place-order-btn', disabled: placing }, placing ? t('loading') : t('checkout.placeOrder'));
  placeBtn.addEventListener('click', placeOrderWithPayment);
  form.append(
    h('div', { class: 'acts checkout-nav' },
      h('button', { class: 'btn soft', type: 'button', id: 'step3-back' }, t('checkout.back')),
      placeBtn
    )
  );
  form.querySelector('#step3-back')?.addEventListener('click', () => showStep(2));
  box.replaceChildren(form);
}

function renderConfirmation() {
  const box = root.querySelector('#checkout-main');
  const order = createdOrder;
  if (!order) return;
  const expected = new Date(order.created_at || Date.now());
  expected.setDate(expected.getDate() + 2);
  const dateFmt = new Intl.DateTimeFormat(LOCALES[getLang()], { dateStyle: 'full' });
  const wrap = h('div', { class: 'checkout-confirmation' },
    h('div', { class: 'empty-icon checkout-success-icon' }, icon('check')),
    h('h2', null, t('cart.orderDone')),
    h('p', null,
      h('b', null, t('ord.number', { id: order.id })),
      ' ',
      h('span', { class: 'badge' }, t('status.' + order.status))
    )
  );
  if (paymentResult?.payment) {
    const payStatus = paymentResult.payment.status;
    wrap.append(h('p', null,
      h('span', { class: 'badge ' + (payStatus === 'paid' ? '' : 'new') }, payStatus === 'paid' ? t('payment.paid') : payStatus === 'failed' ? t('payment.failed') : t('payment.pending'))
    ));
  }
  wrap.append(
    h('p', { class: 'muted' }, t('checkout.expectedDelivery') + ': ' + dateFmt.format(expected)),
    h('div', { class: 'checkout-confirmation-items' })
  );
  const itemsBox = wrap.querySelector('.checkout-confirmation-items');
  for (const item of order.items || []) {
    itemsBox.append(h('div', { class: 'order-line' },
      h('span', null, pick(item.title) + ' × ' + item.quantity),
      h('span', null, money((item.unit_price ?? item.price ?? 0) * item.quantity))
    ));
  }
  itemsBox.append(
    h('div', { class: 'order-line' }, h('span', null, t('cart.discount')), h('span', null, order.coupon_code ? '−' + money(order.discount) : '—')),
    h('div', { class: 'order-line grand' }, h('span', null, t('cart.total')), h('span', null, money(order.total)))
  );
  if (order.ship_address || order.ship_phone) {
    wrap.append(h('p', { class: 'muted' }, t('cart.shipTo') + ': ' + (order.ship_address || '') + ' · ' + (order.ship_phone || '')));
  }
  wrap.append(timelineElement(order));
  wrap.append(h('div', { class: 'acts confirmation-acts' },
    h('a', { class: 'btn', href: '#/orders' }, t('nav.orders')),
    h('a', { class: 'btn soft', href: '#/catalog' }, t('cart.continueShopping'))
  ));
  box.replaceChildren(wrap);
}

function showStep(next) {
  step = next;
  renderSteps();
  renderSummary();
  if (step === 1) renderStepContacts();
  else if (step === 2) renderStepDelivery();
  else if (step === 3) renderStepPayment();
  else renderConfirmation();
  root?.querySelector('#checkout-main')?.scrollIntoView?.({ block: 'start' });
}

async function placeOrderWithPayment() {
  if (placing) return;
  placing = true;
  paymentFailedMessage = false;
  renderSteps();
  renderStepPayment();
  try {
    if (!createdOrder) {
      try {
        createdOrder = await api('/checkout', 'POST', couponCode ? { couponCode } : {});
      } catch (err) {
        if (err.status === 422 && Array.isArray(err.details) && err.details.some((d) => ['phone', 'city', 'address'].includes(d))) {
          const field = err.details.find((d) => ['phone', 'city', 'address'].includes(d));
          placing = false;
          showStep(field === 'phone' ? 1 : 2);
          toast(t('acc.needFields') + ' ' + err.details.map((f) => t('f.' + f)).join(', '));
          return;
        }
        throw err;
      }
      couponCode = '';
      localStorage.removeItem('couponCode');
      setState({ cartCount: 0 });
      renderSummary();
    }

    const key = newIdempotencyKey();
    const result = await api(`/orders/${createdOrder.id}/pay`, 'POST', {
      provider: selectedProvider,
      simulate: selectedProvider === 'demo' ? (simulateMode === 'failure' ? 'failure' : 'success') : undefined
    }, { idempotencyKey: key });
    paymentResult = result;
    if (result.order) createdOrder = result.order;
    else if (result.orderStatus) createdOrder = { ...createdOrder, status: result.orderStatus };

    placing = false;
    if (result.payment?.status === 'failed') {
      paymentFailedMessage = true;
      toast(t('payment.failed'));
      showStep(3);
      return;
    }
    toast(t('cart.orderDone'), true);
    step = 4;
    expiryNotified = false;
    renderSteps();
    renderSummary();
    renderConfirmation();
  } catch (err) {
    placing = false;
    if (!mounted) return;
    if (createdOrder) {
      paymentFailedMessage = true;
      toastError(err);
      showStep(3);
    } else {
      toastError(err);
      loadCheckout(false);
    }
  }
}

async function loadCheckout(replaceSteps = true) {
  if (root) {
    root.querySelector('#checkout-error')?.replaceChildren();
    const main = root.querySelector('#checkout-main');
    if (main && !cartData) main.innerHTML = skeletonRows(4);
  }
  try {
    const [cart, me, providerList] = await Promise.all([
      api('/cart' + (couponCode ? '?couponCode=' + encodeURIComponent(couponCode) : '')),
      api('/me'),
      api('/payments/providers').catch(() => [{ id: 'demo', mode: 'demo', enabled: true }])
    ]);
    if (!mounted) return;
    cartData = cart;
    meData = me;
    providers = Array.isArray(providerList) && providerList.length ? providerList : providers;
    if (!providers.find((p) => p.id === selectedProvider)?.enabled) {
      selectedProvider = providers.find((p) => p.enabled)?.id || 'demo';
    }
    setState({ cartCount: cart.count || 0 });
    deliveryFormApi = createDeliveryForm(me.profile || {});
    if (createdOrder) {
      const fresh = await api('/orders/' + createdOrder.id).catch(() => null);
      if (fresh) createdOrder = fresh;
    }
    renderSteps();
    renderSummary();
    if (step === 4 && createdOrder) renderConfirmation();
    else if (replaceSteps) showStep(Math.min(step, 3));
    else if (step === 3) renderStepPayment();
    else if (step === 2) renderStepDelivery();
    else renderStepContacts();

    if (!cartData.items?.length && !createdOrder) {
      const main = root.querySelector('#checkout-main');
      main?.replaceChildren(emptyState({
        icon: 'cart',
        title: t('checkout.emptyTitle'),
        text: t('checkout.emptyText'),
        actionLabel: t('cart.continueShopping'),
        actionHref: '#/catalog'
      }));
    }
  } catch (err) {
    if (!mounted || !root) return;
    if (couponCode && (err.status === 400 || err.status === 404)) {
      couponCode = '';
      localStorage.removeItem('couponCode');
      toastError(err);
      return loadCheckout(replaceSteps);
    }
    renderErrorView(root.querySelector('#checkout-error'), { status: err.status || 503, message: err.message, onRetry: () => loadCheckout() });
  }
}

function mount(container) {
  mounted = true;
  root = container;
  step = 1;
  cartData = null;
  meData = null;
  createdOrder = null;
  paymentResult = null;
  placing = false;
  paymentFailedMessage = false;
  expiryNotified = false;
  selectedProvider = 'demo';
  simulateMode = 'success';
  couponCode = localStorage.getItem('couponCode') || '';
  deliveryFormApi = null;
  container.innerHTML = `
    <div class="wrap page-main">
      <section class="panel">
        <h1>${esc(t('checkout.title'))}</h1>
        <div id="checkout-steps" class="checkout-steps" aria-label="${esc(t('checkout.title'))}"></div>
        <div id="checkout-body">
          <div class="checkout-layout">
            <div id="checkout-main">${skeletonRows(4)}</div>
            <div id="checkout-summary-col"></div>
          </div>
        </div>
        <div id="checkout-error"></div>
      </section>
    </div>`;
  clearInterval(timer);
  timer = setInterval(() => { if (mounted) updateReservationLabels(); }, 1000);
  loadCheckout();
}

function unmount() {
  mounted = false;
  root = null;
  clearInterval(timer);
  timer = null;
}

export { mount, unmount };
