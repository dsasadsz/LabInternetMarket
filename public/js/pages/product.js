import { api, toastError } from '../core/api.js';
import { state, isAdmin } from '../core/state.js';
import { t, pick, getLang, LOCALES } from '../core/i18n.js';
import { esc, h } from '../core/dom.js';
import { toast } from '../core/toast.js';
import { skeletonText } from '../ui/skeleton.js';
import { renderErrorView } from '../ui/errorView.js';
import { starsHTML, starsInput } from '../ui/stars.js';
import { avatarElement } from '../ui/avatar.js';
import { mountPagination } from '../ui/pagination.js';
import { openModal, confirmDialog } from '../ui/modal.js';
import { navigate } from '../core/router.js';
import { addToCart } from '../core/cart.js';

let mounted = false;
let root = null;
let product = null;
let reviewsData = null;
let productId = null;
let reviewsPage = 1;
let selectedPhoto = 0;

function photos() {
  return product?.images?.length ? product.images : [];
}

function selectPhoto(index) {
  const list = photos();
  if (!list.length) return;
  selectedPhoto = ((index % list.length) + list.length) % list.length;
  const mainImg = root.querySelector('#gallery-main-img');
  if (mainImg) mainImg.src = list[selectedPhoto];
  root.querySelectorAll('.gallery-thumb').forEach((btn, i) => {
    btn.classList.toggle('on', i === selectedPhoto);
    btn.setAttribute('aria-current', String(i === selectedPhoto));
  });
  const counter = root.querySelector('#gallery-counter');
  if (counter) counter.textContent = t('product.photoOf', { n: selectedPhoto + 1, total: list.length });
}

function openEnlarged() {
  const list = photos();
  if (!list.length) return;
  const img = document.createElement('img');
  img.src = list[selectedPhoto];
  img.alt = pick(product.name);
  openModal({ title: pick(product.name), body: img, actions: [{ label: t('close'), kind: 'soft', onClick: (close) => close() }] });
}

function renderProduct() {
  if (!mounted || !root || !product) return;
  const list = photos();
  const seller = product.seller;
  root.querySelector('#product-body').innerHTML = `
    <section class="panel">
      <h1>${esc(pick(product.name))}</h1>
      <div class="product-layout">
        <div class="product-gallery-col">
          ${list.length ? `
          <div class="gallery-main" id="gallery" tabindex="0" role="group" aria-label="${esc(t('product.gallery'))}">
            <img id="gallery-main-img" src="${esc(list[selectedPhoto] || list[0])}" alt="" loading="lazy" decoding="async">
          </div>
          <div class="gallery-nav">
            <button class="btn soft sm" id="gallery-prev" type="button" aria-label="${esc(t('product.prevPhoto'))}">‹</button>
            <span id="gallery-counter" class="muted gallery-counter">${esc(t('product.photoOf', { n: selectedPhoto + 1, total: list.length }))}</span>
            <button class="btn soft sm" id="gallery-next" type="button" aria-label="${esc(t('product.nextPhoto'))}">›</button>
          </div>
          <div class="gallery-thumbs">
            ${list.map((url, i) => `<button class="gallery-thumb${i === selectedPhoto ? ' on' : ''}" type="button" data-photo="${i}" aria-label="${esc(t('product.photoOf', { n: i + 1, total: list.length }))}"><img src="${esc(url)}" alt="" loading="lazy" decoding="async"></button>`).join('')}
          </div>` : `<div class="thumb thumb-lg">${esc(pick(product.name))}</div>`}
        </div>
        <div class="product-info-col">
          <div class="price">${esc(String(product.price))}</div>
          ${product.stock > 0 ? `<p class="muted">${esc(t('cat.inStock', { n: product.stock }))}</p>` : `<p><span class="badge low">${esc(t('cat.out'))}</span></p>`}
          <div class="quantity-row">
            <label>${esc(t('ord.qty'))} <input id="qty-input" type="number" min="1" max="${esc(product.stock)}" value="1" ${product.stock > 0 ? '' : 'disabled'}></label>
            <button class="btn" id="add-to-cart" type="button" ${product.stock > 0 ? '' : 'disabled'}>${esc(t('cart.add'))}</button>
          </div>
          ${seller ? `<div class="catalog-seller seller-block"><span id="product-seller-avatar"></span><span>${esc(t('product.seller'))}:</span><a href="#/user/${esc(seller.id)}">${esc(seller.name)}</a><span>${starsHTML(Math.round(product.ratingAvg || 0))} ${product.ratingAvg === null ? '—' : Number(product.ratingAvg).toFixed(1)} (${esc(product.ratingCount)})</span></div>` : ''}
          <p>${esc(pick(product.description))}</p>
        </div>
      </div>
    </section>
    <section class="panel reviews-section">
      <h2>${esc(t('product.reviews'))}</h2>
      <div id="reviews-summary">${skeletonText()}</div>
      <div id="reviews-list"></div>
      <div id="reviews-pagination"></div>
      <div id="review-form-slot" class="review-form-slot"></div>
    </section>`;

  root.querySelector('#add-to-cart')?.addEventListener('click', async (e) => {
    const qty = Math.max(1, parseInt(root.querySelector('#qty-input')?.value, 10) || 1);
    try {
      await addToCart(product._id, qty, product.stock);
    } catch (err) {
      toastError(err);
      return;
    }
    e.currentTarget.classList.add('added');
    setTimeout(() => e.currentTarget.classList.remove('added'), 600);
    toast(t('cart.added'), true);
  });
  const sellerSlot = root.querySelector('#product-seller-avatar');
  if (sellerSlot && seller) {
    sellerSlot.append(avatarElement(seller, () => navigate('/user/' + seller.id)));
  }
  if (list.length) {
    root.querySelector('#gallery').addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') selectPhoto(selectedPhoto - 1);
      if (e.key === 'ArrowRight') selectPhoto(selectedPhoto + 1);
    });
    root.querySelector('#gallery-main-img')?.addEventListener('click', openEnlarged);
    root.querySelector('#gallery-prev')?.addEventListener('click', () => selectPhoto(selectedPhoto - 1));
    root.querySelector('#gallery-next')?.addEventListener('click', () => selectPhoto(selectedPhoto + 1));
    root.querySelectorAll('[data-photo]').forEach((btn) => btn.addEventListener('click', () => selectPhoto(Number(btn.dataset.photo))));
  }
}

function renderReviews() {
  if (!mounted || !root || !reviewsData) return;
  const summary = root.querySelector('#reviews-summary');
  const total = reviewsData.ratingCount || 0;
  const avg = reviewsData.ratingAvg;
  const bars = h('div', { class: 'rating-bars' });
  for (let star = 5; star >= 1; star--) {
    const count = reviewsData.distribution?.[star] || 0;
    const pct = total ? Math.round((count / total) * 100) : 0;
    const fill = h('div', { class: 'rating-bar-fill' });
    fill.style.width = pct + '%';
    bars.append(h('div', { class: 'rating-bar-row' },
      h('span', null, star + ' ★'),
      h('div', { class: 'rating-bar-track' }, fill),
      h('span', null, String(count))
    ));
  }
  const summaryStars = h('span', null);
  summaryStars.innerHTML = starsHTML(Math.round(avg || 0));
  summary.replaceChildren(
    h('div', { class: 'seller-stats' },
      h('span', { class: 'price' }, avg === null ? '—' : Number(avg).toFixed(1)),
      summaryStars,
      h('span', { class: 'seller-stat' }, `(${total})`)
    ),
    bars
  );

  const list = root.querySelector('#reviews-list');
  const dateFmt = new Intl.DateTimeFormat(LOCALES[getLang()], { dateStyle: 'medium' });
  if (!reviewsData.items.length) {
    list.innerHTML = `<p class="empty">${esc(t('product.noReviews'))}</p>`;
  } else {
    list.innerHTML = reviewsData.items.map((r) => `<div class="item">
      <div>
        <span class="review-author" data-author-id="${esc(r.author?.id ?? '')}"></span>
        <b>${r.author?.id ? `<a class="product-title-link" href="#/user/${esc(r.author.id)}">${esc(r.author.name || '')}</a>` : esc(r.author?.name || '')}</b>
        ${starsHTML(r.rating)} <small>${esc(dateFmt.format(new Date(r.createdAt)))}</small><br>
        ${esc(r.text)}
      </div>
      ${state.user && (r.userId === state.user.id || isAdmin()) ? `<button class="btn sm danger" type="button" data-del-review="${esc(r.id)}">${esc(t('product.deleteReview'))}</button>` : ''}
    </div>`).join('');
    list.querySelectorAll('.review-author').forEach((slot) => {
      const review = reviewsData.items.find((r) => String(r.author?.id) === slot.dataset.authorId);
      if (review?.author?.id) {
        slot.append(avatarElement(review.author, () => navigate('/user/' + review.author.id)));
      }
    });
  }

  mountPagination(root.querySelector('#reviews-pagination'), {
    page: reviewsData.page,
    pages: reviewsData.pages,
    onChange: (next) => navigate(`/product/${productId}?reviewPage=${next}`)
  });

  renderReviewForm();
}

function renderReviewForm() {
  const slot = root.querySelector('#review-form-slot');
  if (!slot) return;
  slot.replaceChildren();
  if (!state.token) {
    slot.append(h('p', { class: 'muted' }, t('product.signInToReview') + ' '));
    slot.append(h('a', { href: '#/login' }, t('acc.signin')));
    return;
  }
  const mine = reviewsData?.mine;
  if (mine?.hasReviewed) {
    slot.append(h('p', { class: 'muted' }, t('product.alreadyReviewed')));
    return;
  }
  if (mine && !mine.isBuyer) {
    slot.append(h('p', { class: 'muted' }, t('product.onlyBuyers')));
    return;
  }
  const stars = starsInput(0);
  const textarea = h('textarea', { rows: '3', placeholder: t('f.text'), 'aria-label': t('f.text') });
  const form = h('form', { class: 'stack' },
    h('h3', null, t('product.yourReview')),
    stars.element,
    textarea,
    h('button', { class: 'btn', type: 'submit' }, t('cus.review'))
  );
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api(`/products/${productId}/reviews`, 'POST', { rating: stars.value, text: textarea.value.trim() });
      toast(t('saved'), true);
      loadReviews();
      loadProduct(false);
    } catch (err) {
      toastError(err);
    }
  });
  slot.append(form);
}

async function loadReviews() {
  try {
    reviewsData = await api(`/products/${productId}/reviews?page=${reviewsPage}&limit=12`);
    if (!mounted) return;
    renderReviews();
  } catch (err) {
    if (!mounted || !root) return;
    const slot = root.querySelector('#reviews-list');
    if (slot) renderErrorView(slot, { status: err.status || 503, message: err.message, onRetry: () => loadReviews() });
  }
}

async function loadProduct(showSkeleton = true) {
  try {
    product = await api(`/products/${productId}`);
    if (!mounted) return;
    selectedPhoto = 0;
    renderProduct();
    loadReviews();
  } catch (err) {
    if (!mounted || !root) return;
    if (showSkeleton) {
      renderErrorView(root.querySelector('#product-body'), { status: err.status || 503, message: err.message, onRetry: () => loadProduct() });
    }
  }
}

function mount(container, ctx = {}) {
  mounted = true;
  root = container;
  product = null;
  reviewsData = null;
  selectedPhoto = 0;
  productId = ctx.params?.id || '';
  reviewsPage = Math.max(1, parseInt(ctx.query?.reviewPage, 10) || 1);
  container.innerHTML = `
    <div class="wrap page-main">
      <div id="product-body">${skeletonText()}</div>
    </div>`;

  container.addEventListener('click', async (e) => {
    const deleteId = e.target.dataset?.delReview;
    if (!deleteId) return;
    if (await confirmDialog(t('confirm'))) {
      try {
        await api(`/reviews/${deleteId}`, 'DELETE');
        toast(t('saved'), true);
        loadReviews();
        loadProduct(false);
      } catch (err) {
        toastError(err);
      }
    }
  });

  loadProduct();
}

function unmount() {
  mounted = false;
  root = null;
}

export { mount, unmount };
