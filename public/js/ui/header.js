import { h } from '../core/dom.js';
import { state, subscribe, clearSession } from '../core/state.js';
import { t, setLang, getLang, pick, money } from '../core/i18n.js';
import { api } from '../core/api.js';
import { getGuestCart } from '../core/cart.js';
import { skeletonText } from './skeleton.js';
import {
  toggleTheme, withThemeTransition, initSystemThemeListener, prefersReducedMotion
} from '../core/theme.js';
import { avatarElement } from './avatar.js';
import { navigate } from '../core/router.js';
import { icon } from './icons.js';

function closeMenu() {
  const menu = document.querySelector('.user-menu');
  const btn = document.querySelector('[data-user-menu-btn]');
  if (menu) menu.hidden = true;
  if (btn) btn.setAttribute('aria-expanded', 'false');
}

// Шапка приложения: навигация, корзина, язык с ползунком, тема и меню пользователя
function mountHeader(container, { onLanguageChange } = {}) {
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

  // Глобальный поиск: подсказки с сервера, история в localStorage, навигация стрелками
  let suggestSeq = 0;
  let suggestItems = [];
  let suggestActive = -1;
  let suggestTimer = null;
  let miniOpen = false;
  let miniLoading = false;

  function getSearchHistory() {
    try {
      const parsed = JSON.parse(localStorage.getItem('searchHistory') || '[]');
      return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
    } catch (e) {
      return [];
    }
  }

  function pushSearchHistory(q) {
    const clean = String(q || '').trim();
    if (!clean) return;
    const next = [clean, ...getSearchHistory().filter((x) => x !== clean)].slice(0, 8);
    try {
      localStorage.setItem('searchHistory', JSON.stringify(next));
    } catch (e) { /* история не критична */ }
  }

  function buildSearch() {
    const input = h('input', {
      id: 'global-search',
      class: 'search-input',
      type: 'search',
      role: 'combobox',
      'aria-expanded': 'false',
      'aria-controls': 'search-suggest',
      'aria-autocomplete': 'list',
      'aria-label': t('cat.search'),
      placeholder: t('cat.search'),
      autocomplete: 'off'
    });
    const list = h('div', { id: 'search-suggest', class: 'suggest-list', role: 'listbox', hidden: true });
    const wrap = h('form', { class: 'search-wrap', role: 'search', dataset: { tour: 'search' } },
      h('span', { class: 'search-icon', 'aria-hidden': 'true' }, icon('search')),
      input,
      list
    );

    function hideSuggest() {
      list.hidden = true;
      input.setAttribute('aria-expanded', 'false');
      input.removeAttribute('aria-activedescendant');
      suggestActive = -1;
    }
    function setActive(index) {
      suggestActive = suggestItems.length ? ((index % suggestItems.length) + suggestItems.length) % suggestItems.length : -1;
      list.querySelectorAll('.suggest-item').forEach((el, i) => {
        el.classList.toggle('active', i === suggestActive);
        el.setAttribute('aria-selected', String(i === suggestActive));
      });
      if (suggestActive >= 0) {
        input.setAttribute('aria-activedescendant', 'suggest-opt-' + suggestActive);
        list.querySelectorAll('.suggest-item')[suggestActive]?.scrollIntoView({ block: 'nearest' });
      } else {
        input.removeAttribute('aria-activedescendant');
      }
    }
    function selectSuggestion(index) {
      const item = suggestItems[index];
      if (!item) return;
      if (item.history) {
        submitSearch(item.history);
        return;
      }
      pushSearchHistory(input.value.trim() || pick(item.name));
      hideSuggest();
      navigate('/product/' + item.id);
    }
    function submitSearch(value) {
      const q = String(value || '').trim();
      if (!q) return;
      pushSearchHistory(q);
      hideSuggest();
      navigate('/catalog?q=' + encodeURIComponent(q));
    }
    function showHistory() {
      const history = getSearchHistory();
      suggestItems = history.map((q) => ({ history: q }));
      suggestActive = -1;
      if (!history.length) {
        list.hidden = true;
        return;
      }
      list.replaceChildren(
        h('div', { class: 'suggest-caption' }, t('header.searchHistory')),
        ...history.map((q, i) => h('button', {
          class: 'suggest-item',
          type: 'button',
          role: 'option',
          id: 'suggest-opt-' + i,
          'aria-selected': 'false',
          onclick: () => submitSearch(q)
        }, h('span', { class: 'search-icon suggest-icon' }, icon('clock')), h('span', { class: 'suggest-name' }, q)))
      );
      list.hidden = false;
      input.setAttribute('aria-expanded', 'true');
    }
    async function fetchSuggest() {
      const q = input.value.trim();
      if (!q) {
        showHistory();
        return;
      }
      const seq = ++suggestSeq;
      try {
        const items = await api('/products/suggest?q=' + encodeURIComponent(q));
        if (seq !== suggestSeq) return;
        // Шапка могла перерисоваться во время запроса, поэтому работаем с актуальными элементами
        const currentInput = container.querySelector('#global-search');
        const currentList = container.querySelector('#search-suggest');
        if (!currentInput || !currentList || currentInput.value.trim() !== q) return;
        suggestItems = items;
        suggestActive = -1;
        if (!items.length) {
          currentList.hidden = true;
          return;
        }
        currentList.replaceChildren(...items.map((item, i) => {
          const btn = h('button', {
            class: 'suggest-item',
            type: 'button',
            role: 'option',
            id: 'suggest-opt-' + i,
            'aria-selected': 'false',
            onclick: () => selectSuggestion(i)
          });
          if (item.image) {
            const img = document.createElement('img');
            img.src = item.image;
            img.alt = '';
            img.loading = 'lazy';
            img.className = 'suggest-thumb';
            btn.append(img);
          } else {
            btn.append(icon('package'));
          }
          btn.append(h('span', { class: 'suggest-name' }, pick(item.name)), h('span', { class: 'suggest-price' }, money(item.price)));
          return btn;
        }));
        currentList.hidden = false;
        currentInput.setAttribute('aria-expanded', 'true');
      } catch (e) { /* подсказки не критичны, обычный поиск по Enter работает */ }
    }

    wrap.addEventListener('submit', (e) => {
      e.preventDefault();
      if (suggestActive >= 0) selectSuggestion(suggestActive);
      else submitSearch(input.value);
    });
    input.addEventListener('input', () => {
      clearTimeout(suggestTimer);
      suggestTimer = setTimeout(fetchSuggest, 200);
    });
    input.addEventListener('focus', () => {
      if (input.value.trim()) fetchSuggest();
      else showHistory();
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); setActive(suggestActive + 1); }
      if (e.key === 'ArrowUp') { e.preventDefault(); setActive(suggestActive - 1); }
    });
    wrap.addEventListener('focusout', (e) => {
      if (!wrap.contains(e.relatedTarget)) hideSuggest();
    });
    return wrap;
  }

  async function loadMiniCart(panel) {
    // Повторные mouseenter/focusin во время загрузки не плодят запросы, а прямой api('/cart') не перерисовывает всю шапку через setState
    if (miniLoading) return;
    miniLoading = true;
    panel.innerHTML = skeletonText();
    try {
      let data;
      if (state.token) {
        data = await api('/cart');
      } else {
        const guest = getGuestCart();
        const ids = Object.keys(guest);
        const found = ids.length ? await api('/products?ids=' + encodeURIComponent(ids.join(',')) + '&limit=48') : { items: [] };
        const byId = new Map((found.items || []).map((p) => [p._id, p]));
        const guestItems = ids.map((id) => {
          const p = byId.get(id);
          return { productId: id, title: p?.name || null, price: p?.price || 0, quantity: guest[id] };
        });
        data = { items: guestItems, subtotal: guestItems.reduce((s, i) => s + i.price * i.quantity, 0), count: guestItems.reduce((s, i) => s + i.quantity, 0) };
      }
      // Шапка могла перерисоваться во время запроса, рендерим в актуальную панель
      panel = container.querySelector('.mini-cart-panel') || panel;
      if (miniOpen) panel.hidden = false;
      if (!data?.items?.length) {
        panel.replaceChildren(h('p', { class: 'empty' }, t('cart.empty')));
        miniLoading = false;
        return;
      }
      panel.replaceChildren(
        ...data.items.map((item) => h('div', { class: 'mini-cart-item' },
          h('span', null, `${pick(item.title)} × ${item.quantity}`),
          h('b', null, money(item.price * item.quantity))
        )),
        h('div', { class: 'mini-cart-item' }, h('b', null, t('cart.total')), h('b', null, money(data.subtotal))),
        h('a', { class: 'btn', href: '#/cart', onclick: () => { miniOpen = false; panel.hidden = true; } }, t('ord.create'))
      );
      miniLoading = false;
    } catch (e) {
      panel = container.querySelector('.mini-cart-panel') || panel;
      panel.replaceChildren(h('p', { class: 'muted' }, t('net.failed')));
      miniLoading = false;
    }
  }

  function render() {
    container.replaceChildren();
    const user = state.user;

    const brand = h('a', { class: 'brand', href: '#/' },
      h('span', { class: 'logo', 'aria-hidden': 'true' }, 'T'),
      h('span', null, t('brand'))
    );
    const nav = h('nav', { class: 'main-nav', 'aria-label': t('brand') },
      h('a', { href: '#/catalog' }, t('nav.catalog')),
      h('a', { href: '#/orders' }, t('nav.orders'))
    );

    const favBtn = h('a', {
      class: 'icon-btn', href: '#/favorites', dataset: { tour: 'favorites' },
      'aria-label': t('favorites.title'), title: t('favorites.title')
    }, icon('heart'));
    if (state.favorites.length > 0) {
      favBtn.append(h('span', { class: 'cart-badge' }, String(state.favorites.length)));
    }

    const compareBtn = h('a', {
      class: 'icon-btn', href: '#/compare', dataset: { tour: 'compare' },
      'aria-label': t('compare.title'), title: t('compare.title')
    }, icon('compare'));
    if (state.compare?.length > 0) {
      compareBtn.append(h('span', { class: 'cart-badge' }, String(state.compare.length)));
    }

    const cartBtn = h('a', {
      class: 'icon-btn', href: '#/cart',
      'aria-label': t('nav.cart'), title: t('nav.cart')
    }, icon('cart'));
    if (state.cartCount > 0) {
      cartBtn.append(h('span', { class: 'cart-badge' }, String(state.cartCount)));
    }
    const miniPanel = h('div', { class: 'mini-cart-panel', hidden: true });
    const cartWrap = h('div', { class: 'mini-cart-wrap', dataset: { tour: 'cart' } }, cartBtn, miniPanel);
    const openMini = () => { miniOpen = true; miniPanel.hidden = false; loadMiniCart(miniPanel); };
    const closeMini = () => { miniOpen = false; miniPanel.hidden = true; };
    cartWrap.addEventListener('mouseenter', openMini);
    cartWrap.addEventListener('mouseleave', closeMini);
    cartWrap.addEventListener('focusin', openMini);
    cartWrap.addEventListener('focusout', (e) => { if (!cartWrap.contains(e.relatedTarget)) closeMini(); });

    const langGroup = h('div', { class: 'lang', role: 'group', 'aria-label': 'Language', dataset: { tour: 'language' } },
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
      class: 'icon-btn', type: 'button', dataset: { tour: 'theme' },
      'aria-label': t('theme'), title: t('theme'),
      onclick: (e) => { withThemeTransition(() => toggleTheme(), e.currentTarget); }
    }, icon('sun', 'i-sun'), icon('moon', 'i-moon'));

    let userArea;
    if (user) {
      const menu = h('div', { class: 'user-menu', role: 'menu', hidden: true });
      const addItem = (node) => { node.addEventListener('click', closeMenu); menu.append(node); };
      addItem(h('a', { href: '#/account', role: 'menuitem' }, t('nav.account')));
      addItem(h('a', { href: '#/orders', role: 'menuitem' }, t('nav.orders')));
      addItem(h('a', { href: '#/settings', role: 'menuitem' }, t('cabinet.settings')));
      if (user.role === 'seller') addItem(h('a', { href: '#/seller', role: 'menuitem' }, t('nav.seller')));
      if (user.role === 'admin') addItem(h('a', { href: '#/admin/users', role: 'menuitem' }, t('nav.admin')));
      const logoutBtn = h('button', { type: 'button', role: 'menuitem' }, t('acc.logout'));
      logoutBtn.addEventListener('click', () => {
        closeMenu();
        clearSession();
        navigate('/catalog');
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

      userArea = h('div', { class: 'user-wrap', dataset: { tour: 'account' } },
        avatarElement(user, () => navigate('/account')),
        h('div', { class: 'dropdown-wrap' }, menuBtn, menu)
      );
    } else {
      userArea = h('a', { class: 'btn signin-link', href: '#/login', dataset: { tour: 'account' } }, t('acc.signin'));
    }

    const search = buildSearch();
    const topTools = h('div', { class: 'top-tools' }, langGroup, themeBtn);
    const mainTools = h('div', { class: 'top-tools' }, favBtn, compareBtn, cartWrap, userArea);
    const bottomNav = h('nav', { class: 'bottom-nav', 'aria-label': t('brand') },
      h('a', { href: '#/catalog' }, icon('home'), h('span', null, t('nav.catalog'))),
      h('button', {
        type: 'button',
        onclick: () => {
          window.scrollTo({ top: 0, behavior: 'smooth' });
          container.querySelector('#global-search')?.focus();
        }
      }, icon('search'), h('span', null, t('cat.search'))),
      h('a', { href: '#/favorites' }, icon('heart'), h('span', null, t('favorites.title'))),
      h('a', { href: '#/cart' }, icon('cart'), h('span', null, t('nav.cart'))),
      h('a', { href: state.token ? '#/account' : '#/login' }, icon('user'), h('span', null, t('nav.account')))
    );
    container.append(
      h('div', { class: 'top-strip' },
        h('div', { class: 'wrap top-strip-row' },
          h('span', { class: 'top-strip-note' }, t('header.deliveryNote')),
          topTools
        )
      ),
      h('div', { class: 'wrap top-row' }, brand, nav, search, mainTools),
      bottomNav
    );
    requestAnimationFrame(positionLangPill);
  }

  document.addEventListener('click', (e) => {
    if (!e.target.closest?.('.user-wrap')) closeMenu();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeMenu();
  });
  window.addEventListener('resize', positionLangPill);
  initSystemThemeListener(() => {});
  subscribe(render);
  render();

  return { render };
}

export { mountHeader, closeMenu };
