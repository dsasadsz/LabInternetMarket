import { h } from '../core/dom.js';
import { state, subscribe, clearSession } from '../core/state.js';
import { t, setLang, getLang } from '../core/i18n.js';
import {
  ACCENT_PRESETS, BG_PRESETS, getAppearance, setMode, setAccent, setBackground,
  resetAppearance, toggleTheme, withThemeTransition, initSystemThemeListener, prefersReducedMotion
} from '../core/theme.js';
import { avatarElement } from './avatar.js';
import { navigate } from '../core/router.js';

const CART_ICON = '<circle cx="9" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/><path d="M2.5 3h2.2l2.5 12.2a2 2 0 0 0 2 1.6h8.4a2 2 0 0 0 2-1.6L21 7H6"/>';
const APPEARANCE_ICON = '<path d="M12 3s6 6.6 6 11a6 6 0 1 1-12 0c0-4.4 6-11 6-11z"/>';
const SUN_ICON = '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>';
const MOON_ICON = '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>';

function svgIcon(inner, cls) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  if (cls) svg.setAttribute('class', cls);
  svg.innerHTML = inner;
  return svg;
}

function closeMenu() {
  const menu = document.querySelector('.user-menu');
  const btn = document.querySelector('[data-user-menu-btn]');
  if (menu) menu.hidden = true;
  if (btn) btn.setAttribute('aria-expanded', 'false');
}

function closeAppearance() {
  const pop = document.querySelector('.appearance-popover');
  const btn = document.querySelector('[data-appearance-btn]');
  if (pop) pop.hidden = true;
  if (btn) btn.setAttribute('aria-expanded', 'false');
}

// Шапка приложения: навигация, корзина, внешний вид, язык с ползунком, тема и меню пользователя
function mountHeader(container, { onLanguageChange } = {}) {
  let appearanceOpen = false;
  let animatePill = false;

  function positionLangPill() {
    const pill = container.querySelector('.lang-pill');
    const active = container.querySelector('.lang button.on');
    if (!pill || !active) return;
    if (!animatePill) pill.classList.add('instant');
    pill.style.width = active.offsetWidth + 'px';
    pill.style.transform = `translateX(${active.offsetLeft}px)`;
    if (!animatePill) {
      requestAnimationFrame(() => pill.classList.remove('instant'));
    } else {
      animatePill = false;
    }
  }

  function refreshAppearanceUI() {
    const appearance = getAppearance();
    container.querySelectorAll('[data-mode-btn]').forEach((btn) => {
      const on = btn.dataset.modeBtn === appearance.mode;
      btn.classList.toggle('on', on);
      btn.setAttribute('aria-pressed', String(on));
    });
    container.querySelectorAll('[data-accent-value]').forEach((btn) => {
      const on = appearance.accent === btn.dataset.accentValue;
      btn.classList.toggle('on', on);
      btn.setAttribute('aria-pressed', String(on));
    });
    container.querySelectorAll('[data-bg-value]').forEach((btn) => {
      const on = appearance.bg === btn.dataset.bgValue;
      btn.classList.toggle('on', on);
      btn.setAttribute('aria-pressed', String(on));
    });
    const accentInput = container.querySelector('[data-accent-custom]');
    if (accentInput && appearance.accent) accentInput.value = appearance.accent;
    const bgInput = container.querySelector('[data-bg-custom]');
    if (bgInput) bgInput.value = appearance.bg || (appearance.resolved === 'dark' ? '#0f172a' : '#ffffff');
    const bgSwatches = container.querySelector('[data-bg-swatches]');
    if (bgSwatches && bgSwatches.dataset.resolved !== appearance.resolved) {
      bgSwatches.dataset.resolved = appearance.resolved;
      bgSwatches.replaceChildren(...BG_PRESETS[appearance.resolved].map((preset) => bgSwatchButton(preset)));
    }
  }

  function bgSwatchButton(preset) {
    return h('button', {
      class: 'swatch swatch-' + preset.id,
      type: 'button',
      'aria-label': t('appearance.bg.' + preset.id),
      'aria-pressed': 'false',
      dataset: { bgValue: preset.value },
      onclick: () => { setBackground(preset.value); refreshAppearanceUI(); }
    });
  }

  function buildAppearancePopover() {
    const modeGroup = h('div', { class: 'mode-group', role: 'group', 'aria-label': t('appearance.mode') },
      ['light', 'dark', 'system'].map((mode) => h('button', {
        type: 'button',
        dataset: { modeBtn: mode },
        'aria-pressed': 'false',
        onclick: (e) => {
          withThemeTransition(() => { setMode(mode); refreshAppearanceUI(); }, e.currentTarget);
        }
      }, t('appearance.mode.' + mode)))
    );

    const accentSwatches = h('div', { class: 'swatches' },
      ACCENT_PRESETS.map((preset) => h('button', {
        class: 'swatch swatch-' + preset.id,
        type: 'button',
        'aria-label': t('appearance.accent.' + preset.id),
        'aria-pressed': 'false',
        dataset: { accentValue: preset.value },
        onclick: () => { setAccent(preset.value); refreshAppearanceUI(); }
      }))
    );
    const accentCustom = h('input', {
      type: 'color', value: '#4f46e5',
      'aria-label': t('appearance.custom'),
      dataset: { accentCustom: '' },
      onchange: (e) => { setAccent(e.target.value); refreshAppearanceUI(); },
      oninput: (e) => { setAccent(e.target.value); refreshAppearanceUI(); }
    });

    const bgSwatches = h('div', { class: 'swatches swatches-bg', dataset: { bgSwatches: '', resolved: getAppearance().resolved } },
      BG_PRESETS[getAppearance().resolved].map((preset) => bgSwatchButton(preset))
    );
    const bgCustom = h('input', {
      type: 'color', value: getAppearance().resolved === 'dark' ? '#0f172a' : '#ffffff',
      'aria-label': t('appearance.custom'),
      dataset: { bgCustom: '' },
      onchange: (e) => { setBackground(e.target.value); refreshAppearanceUI(); },
      oninput: (e) => { setBackground(e.target.value); refreshAppearanceUI(); }
    });

    const resetBtn = h('button', {
      class: 'btn soft appearance-reset', type: 'button',
      onclick: (e) => { withThemeTransition(() => { resetAppearance(); refreshAppearanceUI(); }, e.currentTarget); }
    }, t('appearance.reset'));

    return h('div', { class: 'appearance-popover', role: 'dialog', 'aria-label': t('appearance'), hidden: !appearanceOpen },
      h('div', { class: 'appearance-title' }, t('appearance')),
      h('span', { class: 'appearance-label' }, t('appearance.mode')),
      modeGroup,
      h('span', { class: 'appearance-label' }, t('appearance.accent')),
      accentSwatches,
      h('label', { class: 'custom-color' }, accentCustom, t('appearance.custom')),
      h('span', { class: 'appearance-label' }, t('appearance.background')),
      bgSwatches,
      h('label', { class: 'custom-color' }, bgCustom, t('appearance.custom')),
      resetBtn
    );
  }

  function render() {
    container.replaceChildren();
    const user = state.user;

    const brand = h('a', { class: 'brand', href: '#/' },
      h('span', { class: 'logo', 'aria-hidden': 'true' }, 'T'),
      h('span', null, t('brand'))
    );
    const nav = h('nav', { class: 'main-nav', 'aria-label': t('brand') },
      h('a', { href: '#/' }, t('nav.catalog')),
      h('a', { href: '#/orders' }, t('nav.orders'))
    );

    const cartBtn = h('a', {
      class: 'icon-btn', href: '#/cart',
      'aria-label': t('nav.cart'), title: t('nav.cart')
    }, svgIcon(CART_ICON));
    if (state.cartCount > 0) {
      cartBtn.append(h('span', { class: 'cart-badge' }, String(state.cartCount)));
    }

    const popover = buildAppearancePopover();
    const appearanceBtn = h('button', {
      class: 'icon-btn', type: 'button',
      'aria-haspopup': 'dialog', 'aria-expanded': String(appearanceOpen),
      'aria-label': t('appearance'), title: t('appearance'),
      dataset: { appearanceBtn: '' },
      onclick: () => {
        appearanceOpen = !appearanceOpen;
        popover.hidden = !appearanceOpen;
        appearanceBtn.setAttribute('aria-expanded', String(appearanceOpen));
        if (appearanceOpen) {
          refreshAppearanceUI();
          popover.querySelector('[data-mode-btn]')?.focus();
        }
      }
    }, svgIcon(APPEARANCE_ICON));
    const appearanceWrap = h('div', { class: 'appearance-wrap' }, appearanceBtn, popover);

    const langGroup = h('div', { class: 'lang', role: 'group', 'aria-label': 'Language' },
      h('span', { class: 'lang-pill', 'aria-hidden': 'true' })
    );
    for (const code of ['kk', 'ru', 'en']) {
      langGroup.append(h('button', {
        class: getLang() === code ? 'on' : '',
        type: 'button',
        'aria-pressed': String(getLang() === code),
        onclick: async () => {
          const appEl = document.getElementById('app');
          if (appEl && code !== getLang() && !prefersReducedMotion()) {
            appEl.classList.add('lang-fading');
            await new Promise((resolve) => setTimeout(resolve, 180));
          }
          animatePill = true;
          setLang(code);
          render();
          onLanguageChange?.();
          if (appEl) requestAnimationFrame(() => appEl.classList.remove('lang-fading'));
        }
      }, code.toUpperCase()));
    }

    const themeBtn = h('button', {
      class: 'icon-btn', type: 'button',
      'aria-label': t('theme'), title: t('theme'),
      onclick: (e) => { withThemeTransition(() => toggleTheme(), e.currentTarget); }
    }, svgIcon(SUN_ICON, 'i-sun'), svgIcon(MOON_ICON, 'i-moon'));

    let userArea;
    if (user) {
      const menu = h('div', { class: 'user-menu', role: 'menu', hidden: true });
      const addItem = (node) => { node.addEventListener('click', closeMenu); menu.append(node); };
      addItem(h('a', { href: '#/account', role: 'menuitem' }, t('nav.account')));
      addItem(h('a', { href: '#/orders', role: 'menuitem' }, t('nav.orders')));
      if (user.role === 'seller') addItem(h('a', { href: '#/seller', role: 'menuitem' }, t('nav.seller')));
      if (user.role === 'admin') addItem(h('a', { href: '#/admin/users', role: 'menuitem' }, t('nav.admin')));
      const logoutBtn = h('button', { type: 'button', role: 'menuitem' }, t('acc.logout'));
      logoutBtn.addEventListener('click', () => {
        closeMenu();
        clearSession();
        navigate('/');
      });
      menu.append(logoutBtn);

      const menuBtn = h('button', {
        class: 'user-chip', type: 'button',
        'aria-haspopup': 'true', 'aria-expanded': 'false', 'aria-label': t('user.menu'),
        dataset: { userMenuBtn: '' },
        onclick: () => {
          const isHidden = menu.hidden;
          menu.hidden = !isHidden;
          menuBtn.setAttribute('aria-expanded', String(isHidden));
        }
      }, user.name, h('span', { class: 'chev', 'aria-hidden': 'true' }, '▾'));

      userArea = h('div', { class: 'user-wrap' },
        avatarElement(user, () => navigate('/account')),
        h('div', { class: 'dropdown-wrap' }, menuBtn, menu)
      );
    } else {
      userArea = h('a', { class: 'btn signin-link', href: '#/login' }, t('acc.signin'));
    }

    const tools = h('div', { class: 'top-tools' }, cartBtn, appearanceWrap, langGroup, themeBtn, userArea);
    container.append(h('div', { class: 'wrap top-row' }, brand, nav, tools));
    refreshAppearanceUI();
    requestAnimationFrame(positionLangPill);
  }

  document.addEventListener('click', (e) => {
    if (!e.target.closest?.('.user-wrap')) closeMenu();
    if (!e.target.closest?.('.appearance-wrap')) { appearanceOpen = false; closeAppearance(); }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { closeMenu(); appearanceOpen = false; closeAppearance(); }
  });
  window.addEventListener('resize', positionLangPill);
  initSystemThemeListener(() => refreshAppearanceUI());
  subscribe(render);
  render();

  return { render };
}

export { mountHeader, closeMenu, closeAppearance };
