import { h } from '../core/dom.js';
import { t } from '../core/i18n.js';
import { state } from '../core/state.js';

const STORAGE_KEY = 'tour.v1.done';
const PAD = 8;

let active = false;
let steps = [];
let index = 0;
let rootEl = null;
let holeEl = null;
let arrowEl = null;
let tooltipEl = null;
let titleEl = null;
let textEl = null;
let stepLabelEl = null;
let dotsEl = null;
let backBtn = null;
let nextBtn = null;
let rafId = null;
let previouslyFocused = null;

function storageGet() {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch (e) {
    return null;
  }
}

function storageSet() {
  try {
    localStorage.setItem(STORAGE_KEY, '1');
  } catch (e) { /* приватный режим: тур просто покажется снова */ }
}

function storageClear() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch (e) { /* игнорируем */ }
}

function hasSeenTour() {
  return storageGet() === '1';
}

function modalOpen() {
  return Boolean(document.querySelector('#modal-root')?.children.length);
}

function buildSteps() {
  const list = [
    { target: '[data-tour="search"]', titleKey: 'tour.search.title', textKey: 'tour.search.text', placement: 'bottom' },
    { target: '[data-tour="favorites"]', titleKey: 'tour.favorites.title', textKey: 'tour.favorites.text', placement: 'bottom' },
    { target: '[data-tour="compare"]', titleKey: 'tour.compare.title', textKey: 'tour.compare.text', placement: 'bottom' },
    { target: '[data-tour="cart"]', titleKey: 'tour.cart.title', textKey: 'tour.cart.text', placement: 'bottom' },
    { target: '[data-tour="language"]', titleKey: 'tour.language.title', textKey: 'tour.language.text', placement: 'bottom' },
    { target: '[data-tour="theme"]', titleKey: 'tour.theme.title', textKey: 'tour.theme.text', placement: 'bottom' },
    { target: '[data-tour="support"]', titleKey: 'tour.support.title', textKey: 'tour.support.text', placement: 'top' },
    { target: '[data-tour="account"]', titleKey: 'tour.account.title', textKey: 'tour.account.text', placement: 'bottom' }
  ];
  if (state.user?.role === 'seller') {
    list.push({ target: '[data-tour="account"]', titleKey: 'tour.seller.title', textKey: 'tour.seller.text', placement: 'bottom' });
  }
  if (state.user?.role === 'admin') {
    list.push({ target: '[data-tour="account"]', titleKey: 'tour.admin.title', textKey: 'tour.admin.text', placement: 'bottom' });
  }
  return list;
}

function visibleTarget(step) {
  const el = document.querySelector(step.target);
  if (!el) return null;
  const style = getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden') return null;
  const rect = el.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  if (rect.bottom < 0 || rect.right < 0 || rect.top > window.innerHeight || rect.left > window.innerWidth) return null;
  return { el, rect };
}

function visibleSteps(list) {
  return list.filter((step) => visibleTarget(step));
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function positionTour() {
  if (!active || !rootEl) return;
  const step = steps[index];
  const found = step ? visibleTarget(step) : null;
  if (!step || !found) {
    showStep(index + 1, 1);
    return;
  }
  const { rect } = found;
  holeEl.style.left = (rect.left - PAD) + 'px';
  holeEl.style.top = (rect.top - PAD) + 'px';
  holeEl.style.width = (rect.width + PAD * 2) + 'px';
  holeEl.style.height = (rect.height + PAD * 2) + 'px';

  const tooltipWidth = tooltipEl.offsetWidth || Math.min(340, window.innerWidth - 24);
  const tooltipHeight = tooltipEl.offsetHeight || 160;
  let placement = step.placement || 'bottom';
  if (placement === 'bottom' && rect.bottom + tooltipHeight + 28 > window.innerHeight) placement = 'top';
  if (placement === 'top' && rect.top - tooltipHeight - 28 < 0) placement = 'bottom';

  const left = clamp(rect.left + rect.width / 2 - tooltipWidth / 2, 12, Math.max(12, window.innerWidth - tooltipWidth - 12));
  let top;
  if (placement === 'bottom') top = rect.bottom + 18;
  else top = rect.top - tooltipHeight - 18;
  top = clamp(top, 12, Math.max(12, window.innerHeight - tooltipHeight - 12));

  tooltipEl.style.left = left + 'px';
  tooltipEl.style.top = top + 'px';
  const arrowLeft = clamp(rect.left + rect.width / 2 - left - 10, 16, Math.max(16, tooltipWidth - 36));
  arrowEl.style.left = arrowLeft + 'px';
  arrowEl.className = 'tour-arrow is-' + placement;
  arrowEl.style.top = placement === 'bottom' ? (top - 9) + 'px' : (top + tooltipHeight - 1) + 'px';
}

function schedulePosition() {
  if (rafId) return;
  rafId = requestAnimationFrame(() => {
    rafId = null;
    positionTour();
  });
}

function renderStepContent() {
  const step = steps[index];
  if (!step) return;
  titleEl.textContent = t(step.titleKey);
  textEl.textContent = t(step.textKey);
  tooltipEl.setAttribute('aria-label', t(step.titleKey));
  stepLabelEl.textContent = t('tour.stepOf', { n: index + 1, total: steps.length });
  backBtn.disabled = index === 0;
  nextBtn.textContent = index === steps.length - 1 ? t('tour.finish') : t('tour.next');
  dotsEl.replaceChildren();
  steps.forEach((_, i) => {
    const dot = h('span', { class: 'tour-dot' + (i === index ? ' on' : ''), 'aria-hidden': 'true' });
    dotsEl.append(dot);
  });
}

function showStep(startIndex, dir = 1) {
  let i = startIndex;
  while (i >= 0 && i < steps.length) {
    if (visibleTarget(steps[i])) break;
    i += dir;
  }
  if (i < 0 || i >= steps.length) {
    endTour(true);
    return;
  }
  index = i;
  renderStepContent();
  positionTour();
  tooltipEl.focus({ preventScroll: true });
}

function nextStep() {
  showStep(index + 1, 1);
}

function prevStep() {
  showStep(index - 1, -1);
}

function onKeyDown(e) {
  if (!active) return;
  if (e.key === 'Escape') {
    e.preventDefault();
    endTour(true);
    return;
  }
  const target = e.target;
  const editing = target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement;
  if (editing) return;
  if (e.key === 'ArrowRight') {
    e.preventDefault();
    nextStep();
  } else if (e.key === 'ArrowLeft') {
    e.preventDefault();
    prevStep();
  }
}

function onLanguageChange() {
  if (!active) return;
  renderStepContent();
  schedulePosition();
}

function buildDom() {
  rootEl = h('div', { class: 'tour-root' });
  const backdrop = h('div', { class: 'tour-backdrop', 'aria-hidden': 'true' });
  holeEl = h('div', { class: 'tour-hole', 'aria-hidden': 'true' });
  arrowEl = h('div', { class: 'tour-arrow', 'aria-hidden': 'true' });

  titleEl = h('h3', { class: 'tour-title' });
  textEl = h('p', { class: 'tour-text' });
  stepLabelEl = h('span', { class: 'tour-step-label' });
  dotsEl = h('div', { class: 'tour-dots', 'aria-hidden': 'true' });
  backBtn = h('button', { class: 'btn soft sm', type: 'button' }, t('tour.back'));
  backBtn.addEventListener('click', prevStep);
  nextBtn = h('button', { class: 'btn sm', type: 'button' }, t('tour.next'));
  nextBtn.addEventListener('click', nextStep);
  const skipBtn = h('button', { class: 'btn soft sm tour-skip', type: 'button' }, t('tour.skip'));
  skipBtn.addEventListener('click', () => endTour(true));

  tooltipEl = h('div', {
    class: 'tour-tooltip',
    role: 'dialog',
    'aria-modal': 'false',
    'aria-label': t('tour.next'),
    tabindex: '-1'
  },
    titleEl,
    textEl,
    h('div', { class: 'tour-footer' },
      h('div', { class: 'tour-dots-wrap' }, stepLabelEl, dotsEl),
      h('div', { class: 'tour-actions' }, skipBtn, backBtn, nextBtn)
    )
  );

  rootEl.append(backdrop, holeEl, arrowEl, tooltipEl);
  document.body.append(rootEl);
}

function startTour(force = false) {
  if (active) return false;
  if (!force && hasSeenTour()) return false;
  if (modalOpen()) return false;
  const candidates = buildSteps();
  steps = visibleSteps(candidates);
  if (!steps.length) return false;
  previouslyFocused = document.activeElement;
  buildDom();
  active = true;
  document.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('resize', schedulePosition);
  window.addEventListener('scroll', schedulePosition, true);
  window.addEventListener('app-language-change', onLanguageChange);
  index = 0;
  renderStepContent();
  positionTour();
  tooltipEl.focus({ preventScroll: true });
  return true;
}

function endTour(markDone = true) {
  if (!active) return;
  active = false;
  document.removeEventListener('keydown', onKeyDown, true);
  window.removeEventListener('resize', schedulePosition);
  window.removeEventListener('scroll', schedulePosition, true);
  window.removeEventListener('app-language-change', onLanguageChange);
  if (rafId) cancelAnimationFrame(rafId);
  rafId = null;
  rootEl?.remove();
  rootEl = null;
  if (markDone) storageSet();
  if (previouslyFocused instanceof HTMLElement && previouslyFocused.isConnected) {
    previouslyFocused.focus({ preventScroll: true });
  }
  previouslyFocused = null;
}

function maybeStartTour() {
  if (hasSeenTour() || active) return;
  setTimeout(() => {
    const path = window.location.hash.replace(/^#/, '') || '/';
    const pathname = path.split('?')[0];
    if (pathname !== '/' && pathname !== '') return;
    if (document.getElementById('splash')) return;
    startTour(false);
  }, 650);
}

function restartTour() {
  storageClear();
  if (active) endTour(false);
  startTour(true);
}

export { startTour, restartTour, maybeStartTour, hasSeenTour, endTour };
