import { t } from '../core/i18n.js';
import { esc, h } from '../core/dom.js';

const PAGE_KEYS = {
  about: 'about',
  delivery: 'delivery',
  contacts: 'contacts',
  faq: 'faq',
  sellers: 'sellers',
  privacy: 'privacy',
  terms: 'terms'
};

function mount(container, ctx = {}) {
  const segment = String(ctx.path || '').split('/').filter(Boolean)[0] || 'about';
  const key = PAGE_KEYS[segment] || 'about';
  document.title = t('static.' + key + '.title') + ' — ' + t('brand');
  const body = h('div', { class: 'wrap page-main' });
  const section = h('section', { class: 'panel static-page' },
    h('h1', null, t('static.' + key + '.title'))
  );
  if (key === 'faq') {
    for (const n of [1, 2, 3]) {
      section.append(h('div', { class: 'faq-item' },
        h('h3', null, t('static.faq.q' + n)),
        h('p', null, t('static.faq.a' + n))
      ));
    }
  } else {
    section.append(h('p', null, t('static.' + key + '.text')));
    if (key === 'contacts') {
      section.append(
        h('p', null, t('footer.addressLine')),
        h('p', null, t('footer.hoursLine'))
      );
    }
    if (key === 'about') {
      section.append(h('p', null, t('footer.addressLine') + ' · ' + t('footer.hoursLine')));
    }
  }
  body.append(section);
  container.replaceChildren(body);
}

function unmount() {}

export { mount, unmount };
