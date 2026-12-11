import { api, toastError } from '../core/api.js';
import { state, isAdmin } from '../core/state.js';
import { t, pick, getLang, LOCALES, money } from '../core/i18n.js';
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
import { PATHS, icon } from '../ui/icons.js';
import { isFavorite, toggleFavorite } from '../core/favorites.js';
import { getRecent, recordView } from '../core/recent.js';
import { toggleCompare, isCompared } from '../core/compare.js';

let mounted = false;
let root = null;
let product = null;
let reviewsData = null;
let productId = null;
let reviewsPage = 1;
let selectedPhoto = 0;
let activeTab = 'description';
let reviewsLoaded = false;
let questionsLoaded = false;
let questionsData = null;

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

function specLabel(key) {
  const label = t('spec.' + key);
  return label !== 'spec.' + key ? label : key;
}

function specsTableHTML() {
  const specs = product.specs || {};
  const rows = [];
  if (product.brand) rows.push([t('seller.brand'), product.brand]);
  rows.push([t('f.category'), t('category.' + product.category)]);
  for (const [key, value] of Object.entries(specs)) rows.push([specLabel(key), String(value)]);
  if (!rows.length) return `<p class="empty">${esc(t('product.specsEmpty'))}</p>`;
  return `<div class="table-scroll"><table class="sales-table specs-table"><tbody>${rows.map(([label, value]) => `<tr><th scope="row">${esc(label)}</th><td>${esc(value)}</td></tr>`).join('')}</tbody></table></div>`;
}

function switchTab(tab) {
  activeTab = tab;
  root?.querySelectorAll('[data-product-tab]').forEach((btn) => {
    const on = btn.dataset.productTab === tab;
    btn.classList.toggle('on', on);
    btn.setAttribute('aria-selected', String(on));
  });
  root?.querySelectorAll('[data-product-panel]').forEach((panel) => {
    panel.hidden = panel.dataset.productPanel !== tab;
  });
  if (tab === 'reviews' && !reviewsLoaded) loadReviews();
  if (tab === 'questions' && !questionsLoaded) loadQuestions();
}

async function addCurrentToCart(btn) {
  const qtyInput = root.querySelector('#qty-input');
  const qty = Math.max(1, parseInt(qtyInput?.value, 10) || 1);
  try {
    await addToCart(product._id, qty, product.availableStock ?? product.stock);
  } catch (err) {
    toastError(err);
    return;
  }
  btn.classList.add('added');
  setTimeout(() => btn.classList.remove('added'), 600);
  toast(t('cart.added'), true);
}

function updateCompareButton() {
  const btn = root?.querySelector('#compare-product');
  if (!btn || !product) return;
  const compared = isCompared(product._id);
  btn.classList.toggle('on', compared);
  btn.setAttribute('aria-pressed', String(compared));
  const label = btn.querySelector('.compare-btn-label');
  if (label) label.textContent = compared ? t('compare.remove') : t('compare.add');
}

function renderProduct() {
  if (!mounted || !root || !product) return;
  const list = photos();
  const seller = product.seller;
  const available = product.availableStock ?? product.stock ?? 0;
  const discount = product.oldPrice && product.oldPrice > product.price ? Math.round((1 - product.price / product.oldPrice) * 100) : 0;
  document.title = pick(product.name) + ' — ' + t('brand');
  root.querySelector('#product-body').innerHTML = `
    <nav class="breadcrumbs" aria-label="breadcrumb">
      <a href="#/">${esc(t('home'))}</a><span aria-hidden="true">›</span>
      <a href="#/catalog?category=${esc(product.category)}">${esc(t('category.' + product.category))}</a><span aria-hidden="true">›</span>
      <span aria-current="page">${esc(pick(product.name))}</span>
    </nav>
    <section class="panel">
      <h1>${esc(pick(product.name))}</h1>
      <div class="product-meta">
        <button class="meta-rating" type="button" id="meta-rating">${starsHTML(Math.round(product.ratingAvg || 0))} ${product.ratingAvg === null ? '—' : Number(product.ratingAvg).toFixed(1)} (${esc(product.ratingCount)})</button>
        ${product.brand ? `<span class="badge cat">${esc(product.brand)}</span>` : ''}
        ${seller ? `<span class="catalog-seller"><span id="product-seller-avatar"></span><span>${esc(t('product.seller'))}:</span><a href="#/user/${esc(seller.id)}">${esc(seller.name)}</a>${seller.verified ? `<span class="badge verified-badge"><svg viewBox="0 0 24 24" aria-hidden="true">${PATHS.shield}</svg>${esc(t('verified.badge'))}</span>` : ''}</span>` : ''}
      </div>
      <div class="product-layout-v2">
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
        <aside class="buy-box" aria-label="${esc(t('cart.add'))}">
          ${discount ? `<span class="badge discount-badge-static">−${discount}%</span>` : ''}
          <div class="buy-price-row">
            <span class="price buy-price">${esc(money(product.price))}</span>
            ${product.oldPrice && product.oldPrice > product.price ? `<span class="old-price">${esc(money(product.oldPrice))}</span>` : ''}
          </div>
          ${available > 0 ? `<p class="stock-line"><span class="stock-dot${available <= 3 ? ' low' : ''}"></span>${available <= 3 ? esc(t('cat.onlyLeft', { n: available })) : esc(t('cat.inStock', { n: available }))}</p>` : `<p><span class="badge low">${esc(t('cat.out'))}</span></p>`}
          <div class="quantity-row buy-qty-row">
            <span class="stepper" aria-label="${esc(t('ord.qty'))}">
              <button class="icon-btn" type="button" id="qty-dec" aria-label="−" ${available > 0 ? '' : 'disabled'}>−</button>
              <input id="qty-input" type="number" min="1" max="${esc(available)}" value="1" aria-label="${esc(t('ord.qty'))}" ${available > 0 ? '' : 'disabled'}>
              <button class="icon-btn" type="button" id="qty-inc" aria-label="+" ${available > 0 ? '' : 'disabled'}>+</button>
            </span>
          </div>
          <button class="btn buy-add" id="add-to-cart" type="button" ${available > 0 ? '' : 'disabled'}>${esc(t('cart.add'))}</button>
          <div class="buy-actions-row">
            <button class="btn soft buy-fav${isFavorite(product._id) ? ' on' : ''}" id="fav-product" type="button" aria-pressed="${isFavorite(product._id)}"><svg viewBox="0 0 24 24" aria-hidden="true">${PATHS.heart}</svg><span>${esc(t('favorites.toggle'))}</span></button>
            <button class="btn soft buy-compare${isCompared(product._id) ? ' on' : ''}" id="compare-product" type="button" aria-pressed="${isCompared(product._id)}">${icon('compare') ? '' : ''}<span class="compare-btn-label">${esc(isCompared(product._id) ? t('compare.remove') : t('compare.add'))}</span></button>
          </div>
          <div class="buy-info">
            <span class="buy-info-icon" id="buy-delivery-icon"></span>
            <span>${esc(t('product.deliveryInfo'))}</span>
          </div>
          ${seller ? `<div class="catalog-seller seller-block"><span id="buy-seller-avatar"></span><span>${esc(t('product.seller'))}:</span><a href="#/user/${esc(seller.id)}">${esc(seller.name)}</a><span>${starsHTML(Math.round(product.ratingAvg || 0))} ${product.ratingAvg === null ? '—' : Number(product.ratingAvg).toFixed(1)} (${esc(product.ratingCount)})</span></div>` : ''}
        </aside>
      </div>
    </section>
    <section class="panel product-tabs-panel">
      <div class="product-tabs" role="tablist" aria-label="${esc(pick(product.name))}">
        <button class="tab-btn" type="button" role="tab" data-product-tab="description" aria-selected="false">${esc(t('product.tabDescription'))}</button>
        <button class="tab-btn" type="button" role="tab" data-product-tab="specs" aria-selected="false">${esc(t('seller.specs'))}</button>
        <button class="tab-btn" type="button" role="tab" data-product-tab="reviews" aria-selected="false">${esc(t('product.reviews'))}</button>
        <button class="tab-btn" type="button" role="tab" data-product-tab="questions" aria-selected="false">${esc(t('product.tabQuestions'))}<span class="tab-count" id="qa-count" hidden></span></button>
      </div>
      <div data-product-panel="description" role="tabpanel"><p class="product-description">${esc(pick(product.description))}</p></div>
      <div data-product-panel="specs" role="tabpanel" hidden>${specsTableHTML()}</div>
      <div data-product-panel="reviews" role="tabpanel" hidden>
        <div id="reviews-summary">${skeletonText()}</div>
        <div id="reviews-list"></div>
        <div id="reviews-pagination"></div>
        <div id="review-form-slot" class="review-form-slot"></div>
      </div>
      <div data-product-panel="questions" role="tabpanel" hidden>
        <div id="questions-list">${skeletonText()}</div>
        <div id="question-form-slot" class="review-form-slot"></div>
        <div id="questions-error"></div>
      </div>
    </section>
    <section class="panel reviews-section" id="related-together-section" hidden>
      <h2>${esc(t('related.together'))}</h2>
      <div id="related-together-row" class="grid"></div>
    </section>
    <section class="panel reviews-section" id="related-similar-section" hidden>
      <h2>${esc(t('related.similar'))}</h2>
      <div id="related-similar-row" class="grid"></div>
    </section>
    <section class="panel reviews-section" id="recent-section" hidden>
      <h2>${esc(t('favorites.recent'))}</h2>
      <div id="recent-row" class="grid"></div>
    </section>
    <div class="product-sticky-bar">
      <span class="price sticky-price">${esc(money(product.price))}</span>
      <button class="btn sticky-add" id="sticky-add-to-cart" type="button" ${available > 0 ? '' : 'disabled'}>${esc(t('cart.add'))}</button>
    </div>`;

  root.querySelector('#buy-delivery-icon')?.append(icon('truck'));
  const compareBtn = root.querySelector('#compare-product');
  if (compareBtn) compareBtn.prepend(icon('compare'));
  const favBtn = root.querySelector('#fav-product');
  favBtn?.querySelector('svg')?.setAttribute('aria-hidden', 'true');

  root.querySelector('#add-to-cart')?.addEventListener('click', (e) => addCurrentToCart(e.currentTarget));
  root.querySelector('#sticky-add-to-cart')?.addEventListener('click', (e) => addCurrentToCart(e.currentTarget));
  const qtyInput = root.querySelector('#qty-input');
  root.querySelector('#qty-dec')?.addEventListener('click', () => { if (qtyInput) qtyInput.value = Math.max(1, Number(qtyInput.value || 1) - 1); });
  root.querySelector('#qty-inc')?.addEventListener('click', () => { if (qtyInput) qtyInput.value = Math.min(available, Number(qtyInput.value || 1) + 1); });
  root.querySelector('#fav-product')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    try {
      const added = await toggleFavorite(product._id);
      btn.classList.toggle('on', added);
      btn.setAttribute('aria-pressed', String(added));
    } catch (err) {
      toastError(err);
    }
  });
  compareBtn?.addEventListener('click', () => {
    const result = toggleCompare(product);
    if (result.status === 'limit') { toast(t('compare.limit')); return; }
    if (result.status === 'category') { toast(t('compare.categoryMismatch')); return; }
    updateCompareButton();
    if (result.status === 'added') toast(t('compare.added'), true);
    if (result.status === 'removed') toast(t('compare.removed'));
  });
  root.querySelector('#meta-rating')?.addEventListener('click', () => switchTab('reviews'));
  root.querySelectorAll('[data-product-tab]').forEach((btn) => btn.addEventListener('click', () => switchTab(btn.dataset.productTab)));
  const sellerSlot = root.querySelector('#product-seller-avatar');
  if (sellerSlot && seller) sellerSlot.append(avatarElement(seller, () => navigate('/user/' + seller.id)));
  const buySellerSlot = root.querySelector('#buy-seller-avatar');
  if (buySellerSlot && seller) buySellerSlot.append(avatarElement(seller, () => navigate('/user/' + seller.id)));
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
  switchTab(activeTab);
}

function relatedCardHTML(p) {
  const available = p.availableStock ?? p.stock ?? 0;
  return `<article class="product" data-product-card="${esc(p._id)}">
    <div class="product-photo-wrap">
      ${p.images?.[0] ? `<img class="product-photo" src="${esc(p.images[0])}" alt="" loading="lazy" decoding="async">` : `<div class="product-photo-fallback">${esc(pick(p.name))}</div>`}
      <button class="btn sm product-add" type="button" data-related-cart="${esc(p._id)}" data-stock="${esc(available)}" ${available > 0 ? '' : 'disabled'}>${esc(t('cart.add'))}</button>
    </div>
    <h4><a class="product-title-link" href="#/product/${esc(p._id)}">${esc(pick(p.name))}</a></h4>
    <div>${p.oldPrice && p.oldPrice > p.price ? `<span class="old-price">${esc(money(p.oldPrice))}</span>` : ''}<span class="price">${esc(money(p.price))}</span></div>
    <small>★ ${p.ratingAvg === null || p.ratingAvg === undefined ? '—' : Number(p.ratingAvg).toFixed(1)} (${esc(p.ratingCount || 0)})</small>
  </article>`;
}

function bindRelatedCartButtons(scope) {
  scope.querySelectorAll('[data-related-cart]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await addToCart(btn.dataset.relatedCart, 1, Number(btn.dataset.stock));
        btn.classList.add('added');
        setTimeout(() => btn.classList.remove('added'), 600);
        toast(t('cart.added'), true);
      } catch (err) {
        toastError(err);
      }
    });
  });
}

async function loadRelated() {
  try {
    const data = await api(`/products/${productId}/related`);
    if (!mounted) return;
    const fill = (sectionId, rowId, items) => {
      const section = root.querySelector(sectionId);
      const row = root.querySelector(rowId);
      if (!section || !row || !items?.length) return;
      section.hidden = false;
      row.innerHTML = items.map(relatedCardHTML).join('');
      bindRelatedCartButtons(row);
    };
    fill('#related-together-section', '#related-together-row', data.together);
    fill('#related-similar-section', '#related-similar-row', data.similar);
  } catch (e) { /* рекомендации не критичны для страницы товара */ }
}

function renderReviews() {
  if (!mounted || !root || !reviewsData) return;
  const summary = root.querySelector('#reviews-summary');
  if (!summary) return;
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
    onChange: (next) => navigate(`/product/${productId}?reviewPage=${next}&tab=reviews`)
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
      reviewsLoaded = false;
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
    reviewsLoaded = true;
    if (!mounted) return;
    renderReviews();
  } catch (err) {
    if (!mounted || !root) return;
    const slot = root.querySelector('#reviews-list');
    if (slot) renderErrorView(slot, { status: err.status || 503, message: err.message, onRetry: () => loadReviews() });
  }
}

function canAnswerQuestions() {
  return Boolean(state.user && product && (isAdmin() || state.user.id === product.sellerId));
}

function renderQuestions() {
  if (!mounted || !root) return;
  const list = root.querySelector('#questions-list');
  const slot = root.querySelector('#question-form-slot');
  if (!list || !slot) return;
  const dateFmt = new Intl.DateTimeFormat(LOCALES[getLang()], { dateStyle: 'medium' });
  const items = questionsData?.items || [];
  const pending = items.filter((q) => !q.answer).length;
  const countBadge = root.querySelector('#qa-count');
  if (countBadge) {
    countBadge.hidden = !pending;
    countBadge.textContent = pending ? ' ' + pending : '';
  }

  list.replaceChildren();
  if (!items.length) {
    list.innerHTML = `<p class="empty">${esc(t('qa.noQuestions'))}</p>`;
  } else {
    for (const q of items) {
      const block = h('div', { class: 'qa-item item' });
      const main = h('div', { class: 'qa-main' });
      const authorLine = h('div', { class: 'qa-author-line' });
      if (q.author?.id) authorLine.append(avatarElement(q.author, () => navigate('/user/' + q.author.id)));
      authorLine.append(h('b', null, q.author?.name || ''), h('small', null, ' ' + (q.createdAt ? dateFmt.format(new Date(q.createdAt)) : '')));
      main.append(authorLine, h('p', { class: 'qa-question' }, q.question));
      if (q.answer) {
        main.append(
          h('div', { class: 'qa-answer' },
            h('b', null, t('qa.answered') + ': '),
            h('span', null, q.answer),
            h('small', { class: 'qa-answer-meta' }, ' ' + (q.answerer?.name || '') + (q.answeredAt ? ' · ' + dateFmt.format(new Date(q.answeredAt)) : ''))
          )
        );
      } else {
        main.append(h('span', { class: 'badge new' }, t('qa.pending')));
      }
      if (canAnswerQuestions()) {
        const textarea = h('textarea', { rows: '2', placeholder: t('qa.answerPlaceholder'), 'aria-label': t('qa.answerPlaceholder') }, q.answer || '');
        const saveBtn = h('button', { class: 'btn sm', type: 'button' }, q.answer ? t('qa.saveAnswer') : t('qa.answerAction'));
        saveBtn.addEventListener('click', async () => {
          try {
            await api(`/questions/${q.id}/answer`, 'PUT', { answer: textarea.value.trim() });
            toast(t('saved'), true);
            questionsLoaded = false;
            loadQuestions();
          } catch (err) {
            toastError(err);
          }
        });
        main.append(h('div', { class: 'qa-answer-form' }, textarea, saveBtn));
      }
      block.append(main);
      if (isAdmin()) {
        const delBtn = h('button', { class: 'btn sm danger', type: 'button' }, t('qa.delete'));
        delBtn.addEventListener('click', async () => {
          if (await confirmDialog(t('confirm'))) {
            try {
              await api(`/questions/${q.id}`, 'DELETE');
              toast(t('saved'), true);
              questionsLoaded = false;
              loadQuestions();
            } catch (err) {
              toastError(err);
            }
          }
        });
        block.append(delBtn);
      }
      list.append(block);
    }
  }

  slot.replaceChildren();
  if (!state.token) {
    slot.append(h('p', { class: 'muted' }, t('qa.signInToAsk') + ' '));
    slot.append(h('a', { href: '#/login' }, t('acc.signin')));
    return;
  }
  const textarea = h('textarea', { rows: '3', placeholder: t('qa.questionPlaceholder'), 'aria-label': t('qa.questionPlaceholder') });
  const form = h('form', { class: 'stack' },
    h('h3', null, t('qa.ask')),
    textarea,
    h('button', { class: 'btn', type: 'submit' }, t('qa.ask'))
  );
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api(`/products/${productId}/questions`, 'POST', { question: textarea.value.trim() });
      toast(t('saved'), true);
      questionsLoaded = false;
      loadQuestions();
    } catch (err) {
      toastError(err);
    }
  });
  slot.append(form);
}

async function loadQuestions() {
  try {
    questionsData = await api(`/products/${productId}/questions?page=1&limit=25`);
    questionsLoaded = true;
    if (!mounted) return;
    root.querySelector('#questions-error')?.replaceChildren();
    renderQuestions();
  } catch (err) {
    if (!mounted || !root) return;
    renderErrorView(root.querySelector('#questions-error'), { status: err.status || 503, message: err.message, onRetry: () => loadQuestions() });
  }
}

async function loadRecent() {
  const ids = getRecent().filter((id) => id !== String(productId));
  if (!ids.length || !mounted) return;
  try {
    const data = await api('/products?ids=' + encodeURIComponent(ids.join(',')) + '&limit=48');
    if (!mounted) return;
    const items = (Array.isArray(data) ? data : data.items || []);
    const ordered = ids.map((id) => items.find((p) => p._id === id)).filter(Boolean);
    if (!ordered.length) return;
    const row = root.querySelector('#recent-row');
    const section = root.querySelector('#recent-section');
    if (!row || !section) return;
    section.hidden = false;
    row.innerHTML = ordered.map((p) => `<article class="product">
      ${p.images?.[0] ? `<img class="product-photo" src="${esc(p.images[0])}" alt="" loading="lazy" decoding="async">` : ''}
      <h4><a class="product-title-link" href="#/product/${esc(p._id)}">${esc(pick(p.name))}</a></h4>
      <div class="price">${esc(money(p.price))}</div>
    </article>`).join('');
  } catch (e) { /* недавно просмотренные не критичны для страницы товара */ }
}

async function loadProduct(showSkeleton = true) {
  try {
    product = await api(`/products/${productId}`);
    if (!mounted) return;
    recordView(product._id);
    selectedPhoto = 0;
    renderProduct();
    loadRecent();
    loadRelated();
    if (activeTab === 'reviews') loadReviews();
    if (activeTab === 'questions') loadQuestions();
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
  questionsData = null;
  reviewsLoaded = false;
  questionsLoaded = false;
  selectedPhoto = 0;
  productId = ctx.params?.id || '';
  reviewsPage = Math.max(1, parseInt(ctx.query?.reviewPage, 10) || 1);
  activeTab = ['specs', 'reviews', 'questions'].includes(ctx.query?.tab) ? ctx.query.tab : (ctx.query?.reviewPage ? 'reviews' : 'description');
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
        reviewsLoaded = false;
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
