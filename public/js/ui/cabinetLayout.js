import { h } from '../core/dom.js';
import { t } from '../core/i18n.js';
import { state, clearSession } from '../core/state.js';
import { navigate } from '../core/router.js';

const ITEMS = [
  { key: 'profile', href: '#/account', labelKey: 'cabinet.profile' },
  { key: 'orders', href: '#/orders', labelKey: 'cabinet.orders' },
  { key: 'favorites', href: '#/favorites', labelKey: 'cabinet.favorites' },
  { key: 'addresses', href: '#/account?section=addresses', labelKey: 'cabinet.addresses' },
  { key: 'settings', href: '#/settings', labelKey: 'cabinet.settings' }
];

// Общая раскладка личного кабинета: боковое меню и область содержимого для страниц профиля, заказов, избранного и настроек
function cabinetLayout(activeKey) {
  const nav = h('nav', { class: 'cabinet-nav', 'aria-label': t('cabinet.profile') });
  for (const item of ITEMS) {
    const link = h('a', {
      class: 'cabinet-link' + (item.key === activeKey ? ' on' : ''),
      href: item.href,
      'aria-current': item.key === activeKey ? 'page' : null
    }, t(item.labelKey));
    nav.append(link);
  }
  if (state.token) {
    const logout = h('button', { class: 'cabinet-link cabinet-logout', type: 'button' }, t('acc.logout'));
    logout.addEventListener('click', () => {
      clearSession();
      navigate('/catalog');
    });
    nav.append(logout);
  }
  const content = h('div', { class: 'cabinet-content' });
  const layout = h('div', { class: 'cabinet-layout' },
    h('aside', { class: 'cabinet-sidebar' }, nav),
    content
  );
  return { layout, content };
}

export { cabinetLayout };
