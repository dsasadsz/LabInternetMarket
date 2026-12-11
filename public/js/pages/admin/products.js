import { api, toastError } from '../../core/api.js';
import { t, pick } from '../../core/i18n.js';
import { esc } from '../../core/dom.js';
import { skeletonRows } from '../../ui/skeleton.js';
import { renderErrorView } from '../../ui/errorView.js';
import { avatarElement } from '../../ui/avatar.js';
import { mountPagination } from '../../ui/pagination.js';
import { confirmDialog } from '../../ui/modal.js';
import { emptyState } from '../../ui/emptyState.js';
import { ctx, moneyOf, debounce } from './shared.js';

async function loadAdminProducts() {
  const box = ctx.root.querySelector('#admin-products');
  if (box) box.innerHTML = skeletonRows(4);
  try {
    const params = new URLSearchParams({ page: String(ctx.productsPage), limit: '12' });
    if (ctx.productsStatus) params.set('status', ctx.productsStatus);
    if (ctx.productsQ) params.set('q', ctx.productsQ);
    const data = await api('/admin/products?' + params.toString());
    if (!ctx.mounted) return;
    ctx.adminProductsItems = data.items;
    if (!data.items.length) {
      box.replaceChildren(emptyState({ icon: 'package', title: t('cat.empty') }));
    } else {
      box.innerHTML = data.items.map((p) => `<div class="item">
        ${p.images?.[0] ? `<img class="seller-thumb" src="${esc(p.images[0])}" alt="" loading="lazy" decoding="async">` : ''}
        <div class="order-row-main">
          <b><a class="product-title-link" href="#/product/${esc(p._id)}">${esc(pick(p.name))}</a></b>
          <span class="badge ${p.status === 'active' ? '' : 'new'}">${esc(p.status === 'active' ? t('seller.active') : t('seller.hidden'))}</span><br>
          <span class="catalog-seller"><span class="row-avatar" data-seller-avatar="${esc(p.seller?.id ?? '')}"></span>${esc(p.seller?.name || '')}</span>
          <span class="price">${esc(moneyOf(p.price))}</span> <small>${esc(t('f.stock'))}: ${esc(p.stock)}</small>
        </div>
        <div class="acts">
          <button class="btn sm soft" type="button" data-toggle-product="${esc(p._id)}">${esc(p.status === 'active' ? t('seller.hide') : t('seller.show'))}</button>
          <button class="btn sm danger" type="button" data-delete-product="${esc(p._id)}">${esc(t('cat.delete'))}</button>
        </div>
      </div>`).join('');
      box.querySelectorAll('.row-avatar').forEach((slot) => {
        const sellerId = slot.dataset.sellerAvatar;
        const product = data.items.find((p) => String(p.seller?.id) === sellerId);
        if (product?.seller) {
          slot.append(avatarElement(product.seller, () => ctx.openInspector?.(product.seller.id)));
        }
      });
    }
    mountPagination(ctx.root.querySelector('#admin-products-pagination'), {
      page: data.page,
      pages: data.pages,
      onChange: (next) => { ctx.productsPage = next; loadAdminProducts(); }
    });
  } catch (err) {
    if (ctx.mounted && box) renderErrorView(box, { status: err.status || 503, message: err.message, onRetry: () => loadAdminProducts() });
  }
}

function panelHTML() {
  return `
    <div class="row">
      <input id="admin-products-q" type="search" placeholder="${esc(t('admin.search'))}" aria-label="${esc(t('admin.search'))}">
      <select id="admin-products-status" aria-label="${esc(t('seller.status'))}">
        <option value="">${esc(t('admin.allStatuses'))}</option>
        <option value="active">${esc(t('seller.active'))}</option>
        <option value="hidden">${esc(t('seller.hidden'))}</option>
      </select>
    </div>
    <div id="admin-products">${skeletonRows(4)}</div>
    <div id="admin-products-pagination"></div>`;
}

function bindEvents() {
  const root = ctx.root;
  root.querySelector('#admin-products-q')?.addEventListener('input', (e) => {
    debounce('productsQ', () => { ctx.productsQ = e.target.value.trim(); ctx.productsPage = 1; loadAdminProducts(); });
  });
  root.querySelector('#admin-products-status')?.addEventListener('change', (e) => {
    ctx.productsStatus = e.target.value;
    ctx.productsPage = 1;
    loadAdminProducts();
  });
  root.querySelector('#admin-products')?.addEventListener('click', async (e) => {
    const toggleId = e.target.dataset.toggleProduct;
    const deleteId = e.target.dataset.deleteProduct;
    const product = toggleId || deleteId
      ? ctx.adminProductsItems.find((p) => p._id === (toggleId || deleteId))
      : null;
    if (toggleId && product) {
      try {
        await api('/products/' + toggleId, 'PUT', {
          name: product.name, description: product.description, price: product.price, stock: product.stock,
          category: product.category, images: product.images, status: product.status === 'active' ? 'hidden' : 'active'
        });
        loadAdminProducts();
      } catch (err) { toastError(err); }
      return;
    }
    if (deleteId && await confirmDialog(t('confirm'))) {
      try { await api('/products/' + deleteId, 'DELETE'); loadAdminProducts(); }
      catch (err) { toastError(err); }
    }
  });
}

export { loadAdminProducts, panelHTML, bindEvents };
