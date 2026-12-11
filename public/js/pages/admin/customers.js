import { api, toastError } from '../../core/api.js';
import { state, setState } from '../../core/state.js';
import { t, pick } from '../../core/i18n.js';
import { esc, formData } from '../../core/dom.js';
import { toast } from '../../core/toast.js';
import { skeletonRows } from '../../ui/skeleton.js';
import { renderErrorView } from '../../ui/errorView.js';
import { starsHTML } from '../../ui/stars.js';
import { mountPagination } from '../../ui/pagination.js';
import { confirmDialog } from '../../ui/modal.js';
import { ctx, moneyOf, fmtDate } from './shared.js';

const CUSTOMERS_PAGE_SIZE = 10;

function couponLabel(k) {
  return k.type === 'fixed' ? '-' + moneyOf(k.discount) : '-' + Number(k.discount) + '%';
}

function renderCustomers() {
  if (!ctx.mounted || !ctx.root) return;
  const root = ctx.root;
  const names = Object.fromEntries(state.products.map((p) => [p._id, pick(p.name)]));
  root.querySelectorAll('.sc').forEach((s) => { s.innerHTML = state.customers.map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join(''); });
  root.querySelectorAll('.sp2').forEach((s) => { s.innerHTML = state.products.map((p) => `<option value="${esc(p._id)}">${esc(pick(p.name))}</option>`).join(''); });
  const sk = root.querySelector('#sk');
  if (sk) sk.innerHTML = state.coupons.map((k) => `<option value="${esc(k.code)}">${esc(k.code)} (${esc(couponLabel(k))})</option>`).join('');
  const couponList = root.querySelector('#coupon-list');
  if (couponList) {
    couponList.innerHTML = state.coupons.length ? state.coupons.map((k) => `<div class="item">
      <div class="seller-row-main">
        <b>${esc(k.code)}</b> <span class="badge">${esc(couponLabel(k))}</span><br>
        <small>${esc(k.type === 'fixed' ? t('coupon.typeFixed') : t('coupon.typePercent'))} · ${esc(t('coupon.minTotal'))}: ${esc(moneyOf(k.minTotal || 0))}${k.category ? ' · ' + esc(t('category.' + k.category)) : ''}${k.maxUses ? ' · ' + esc(t('coupon.maxUses')) + ': ' + esc(k.maxUses) : ''}${k.perUserLimit ? ' · ' + esc(t('coupon.perUserLimit')) + ': ' + esc(k.perUserLimit) : ''}</small>
        ${k.startsAt || k.endsAt ? `<br><small>${k.startsAt ? esc(fmtDate(k.startsAt)) : ''} – ${k.endsAt ? esc(fmtDate(k.endsAt)) : ''}</small>` : ''}
      </div>
      <button class="btn sm soft" type="button" data-edit-coupon="${esc(k.id)}">${esc(t('coupon.edit'))}</button>
    </div>`).join('') : `<p class="empty">${esc(t('cus.empty'))}</p>`;
  }

  const pages = Math.max(1, Math.ceil(state.customers.length / CUSTOMERS_PAGE_SIZE));
  if (ctx.customersPage > pages) ctx.customersPage = pages;
  const pageCustomers = state.customers.slice((ctx.customersPage - 1) * CUSTOMERS_PAGE_SIZE, ctx.customersPage * CUSTOMERS_PAGE_SIZE);
  root.querySelector('#lc').innerHTML = pageCustomers.map((c) => `<div class="item"><div>
      <b>${esc(c.name)}</b> <small>${esc(c.email)}</small><br><small>${esc(c.profile?.phone)} ${esc(c.profile?.address)}</small>
      ${(c.coupons || []).map((k) => `<br><span class="badge">${esc(k.code)} ${esc(couponLabel(k))}</span>`).join('')}
      ${(c.reviews || []).map((r) => `<br><small>${starsHTML(r.rating)} ${esc(names[r.productId] || '')}: ${esc(r.text)}</small>`).join('')}</div>
      <button class="btn sm danger" data-d="${esc(c.id)}">${esc(t('cat.delete'))}</button></div>`).join('') || `<p class="empty">${esc(t('cus.empty'))}</p>`;
  mountPagination(root.querySelector('#customers-pagination'), {
    page: ctx.customersPage,
    pages,
    onChange: (next) => { ctx.customersPage = next; renderCustomers(); }
  });
}

async function loadCustomersTab() {
  const lc = ctx.root.querySelector('#lc');
  if (lc) lc.innerHTML = skeletonRows(4);
  try {
    const [customers, coupons, productsRes] = await Promise.all([
      api('/customers'),
      api('/coupons'),
      api('/products?limit=48')
    ]);
    if (!ctx.mounted) return;
    const products = Array.isArray(productsRes) ? productsRes : productsRes.items || [];
    setState({ customers, coupons, products });
    ctx.root?.querySelector('#cus-error')?.replaceChildren();
    renderCustomers();
  } catch (err) {
    if (!ctx.mounted || !ctx.root) return;
    renderErrorView(ctx.root.querySelector('#cus-error'), { status: err.status || 503, message: err.message, onRetry: () => loadCustomersTab() });
  }
}

function panelHTML() {
  return `
    <h2>${esc(t('cus.title'))}</h2><p class="sub">${esc(t('cus.sub'))}</p>
    <form id="fc" class="row">
      <input name="name" placeholder="${esc(t('f.cname'))}" aria-label="${esc(t('f.cname'))}" required>
      <input name="email" type="email" placeholder="${esc(t('f.email'))}" aria-label="${esc(t('f.email'))}" required>
      <input name="phone" placeholder="${esc(t('f.phone'))}" aria-label="${esc(t('f.phone'))}">
      <input name="address" placeholder="${esc(t('f.address'))}" aria-label="${esc(t('f.address'))}">
      <button class="btn">${esc(t('cus.add'))}</button>
    </form>
    <h3>${esc(t('cus.reviewTitle'))}</h3>
    <form id="fr" class="row">
      <select name="customerId" class="sc" aria-label="${esc(t('f.cname'))}"></select>
      <select name="productId" class="sp2" aria-label="${esc(t('f.name'))}"></select>
      <input name="rating" type="number" min="1" max="5" placeholder="${esc(t('f.rating'))}" aria-label="${esc(t('f.rating'))}" required>
      <input name="text" placeholder="${esc(t('f.text'))}" aria-label="${esc(t('f.text'))}" required>
      <button class="btn">${esc(t('cus.review'))}</button>
    </form>
    <h3>${esc(t('coupon.rulesTitle'))}</h3>
    <form id="fk" class="stack">
      <div class="row">
        <input name="code" placeholder="${esc(t('f.code'))}" aria-label="${esc(t('f.code'))}" required>
        <select name="type" aria-label="${esc(t('coupon.type'))}">
          <option value="percent">${esc(t('coupon.typePercent'))}</option>
          <option value="fixed">${esc(t('coupon.typeFixed'))}</option>
        </select>
        <input name="discount" type="number" min="1" step="any" placeholder="${esc(t('coupon.value'))}" aria-label="${esc(t('coupon.value'))}" required>
      </div>
      <div class="row">
        <label class="form-field">${esc(t('coupon.minTotal'))}<input name="minTotal" type="number" min="0" step="any"></label>
        <label class="form-field">${esc(t('coupon.startsAt'))}<input name="startsAt" type="date"></label>
        <label class="form-field">${esc(t('coupon.endsAt'))}<input name="endsAt" type="date"></label>
      </div>
      <div class="row">
        <label class="form-field">${esc(t('f.category'))}
          <select name="category" aria-label="${esc(t('f.category'))}">
            <option value="">${esc(t('cat.all'))}</option>
            <option value="phones">${esc(t('category.phones'))}</option>
            <option value="laptops">${esc(t('category.laptops'))}</option>
            <option value="accessories">${esc(t('category.accessories'))}</option>
          </select>
        </label>
        <label class="form-field">${esc(t('coupon.maxUses'))}<input name="maxUses" type="number" min="1" step="1"></label>
        <label class="form-field">${esc(t('coupon.perUserLimit'))}<input name="perUserLimit" type="number" min="1" step="1" value="1"></label>
      </div>
      <div class="acts">
        <button class="btn soft" type="submit" id="fk-submit">${esc(t('cus.createCoupon'))}</button>
        <button class="btn soft" type="button" id="fk-cancel" hidden>${esc(t('coupon.cancelEdit'))}</button>
      </div>
    </form>
    <div id="coupon-list"></div>
    <form id="fg" class="row">
      <select name="customerId" class="sc" aria-label="${esc(t('f.cname'))}"></select>
      <select name="code" id="sk" aria-label="${esc(t('f.code'))}"></select>
      <button class="btn soft">${esc(t('cus.giveCoupon'))}</button>
    </form>
    <div id="lc">${skeletonRows(4)}</div>
    <div id="customers-pagination"></div>
    <div id="cus-error"></div>`;
}

function bindEvents() {
  const root = ctx.root;
  const submitTo = (sel, path) => root.querySelector(sel)?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api(path, 'POST', formData(e.target));
      e.target.reset();
      toast(t('saved'), true);
      loadCustomersTab();
    } catch (err) { toastError(err); }
  });
  submitTo('#fc', '/customers');
  submitTo('#fr', '/reviews');
  root.querySelector('#fk')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const values = formData(e.target);
    try {
      if (ctx.editingCouponId) await api('/coupons/' + ctx.editingCouponId, 'PUT', values);
      else await api('/coupons', 'POST', values);
      ctx.editingCouponId = null;
      e.target.reset();
      const perUser = e.target.querySelector('[name="perUserLimit"]');
      if (perUser) perUser.value = '1';
      const cancelBtn = root.querySelector('#fk-cancel');
      if (cancelBtn) cancelBtn.hidden = true;
      const submitBtn = root.querySelector('#fk-submit');
      if (submitBtn) submitBtn.textContent = t('cus.createCoupon');
      toast(t('saved'), true);
      loadCustomersTab();
    } catch (err) { toastError(err); }
  });
  root.querySelector('#fk-cancel')?.addEventListener('click', () => {
    ctx.editingCouponId = null;
    root.querySelector('#fk')?.reset();
    const perUser = root.querySelector('#fk [name="perUserLimit"]');
    if (perUser) perUser.value = '1';
    const cancelBtn = root.querySelector('#fk-cancel');
    if (cancelBtn) cancelBtn.hidden = true;
    const submitBtn = root.querySelector('#fk-submit');
    if (submitBtn) submitBtn.textContent = t('cus.createCoupon');
  });
  root.querySelector('#coupon-list')?.addEventListener('click', (e) => {
    const id = e.target.dataset?.editCoupon;
    if (!id) return;
    const coupon = state.coupons.find((k) => String(k.id) === String(id));
    if (!coupon) return;
    ctx.editingCouponId = coupon.id;
    const form = root.querySelector('#fk');
    if (!form) return;
    const setField = (name, value) => { const field = form.querySelector(`[name="${name}"]`); if (field) field.value = value ?? ''; };
    setField('code', coupon.code);
    setField('type', coupon.type || 'percent');
    setField('discount', coupon.discount);
    setField('minTotal', coupon.minTotal ?? '');
    setField('startsAt', coupon.startsAt ? String(coupon.startsAt).slice(0, 10) : '');
    setField('endsAt', coupon.endsAt ? String(coupon.endsAt).slice(0, 10) : '');
    setField('category', coupon.category || '');
    setField('maxUses', coupon.maxUses ?? '');
    setField('perUserLimit', coupon.perUserLimit ?? '');
    const cancelBtn = root.querySelector('#fk-cancel');
    if (cancelBtn) cancelBtn.hidden = false;
    const submitBtn = root.querySelector('#fk-submit');
    if (submitBtn) submitBtn.textContent = t('coupon.edit');
    form.querySelector('[name="code"]')?.focus();
  });
  root.querySelector('#fg')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = formData(e.target);
    try {
      await api(`/customers/${v.customerId}/coupons`, 'POST', { code: v.code });
      toast(t('saved'), true);
      loadCustomersTab();
    } catch (err) { toastError(err); }
  });
  root.querySelector('#lc')?.addEventListener('click', async (e) => {
    if (e.target.dataset.d && await confirmDialog(t('confirm'))) {
      try { await api('/customers/' + e.target.dataset.d, 'DELETE'); } catch (err) { toastError(err); return; }
      loadCustomersTab();
    }
  });
}

export { loadCustomersTab, panelHTML, bindEvents };
