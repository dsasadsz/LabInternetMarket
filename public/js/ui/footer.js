import { api, toastError } from '../core/api.js';
import { t } from '../core/i18n.js';
import { h } from '../core/dom.js';
import { toast } from '../core/toast.js';
import { restartTour } from './tour.js';

// Подвал сайта: колонки о магазине, покупателях и продавцах, подписка и строка с копирайтом
function mountFooter(container) {
  if (!container) return;
  function render() {
    container.replaceChildren();
    const year = new Date().getFullYear();
    const emailInput = h('input', { type: 'email', placeholder: t('footer.emailPlaceholder'), 'aria-label': t('footer.emailPlaceholder'), required: true });
    const subscribeForm = h('form', { class: 'footer-subscribe' },
      emailInput,
      h('button', { class: 'btn soft sm', type: 'submit' }, t('footer.subscribe'))
    );
    subscribeForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await api('/subscribe', 'POST', { email: emailInput.value.trim() }, { anonymous: true });
        emailInput.value = '';
        toast(t('footer.subscribed'), true);
      } catch (err) {
        toastError(err);
      }
    });

    const col = (title, children) => h('div', { class: 'footer-col' }, h('h3', null, title), ...children);
    const link = (href, label) => h('a', { href }, label);

    container.append(
      h('div', { class: 'wrap' },
        h('div', { class: 'footer-grid' },
          col(t('footer.about'), [
            h('p', null, t('footer.addressLine')),
            h('p', null, t('footer.hoursLine')),
            h('nav', null,
              link('#/about', t('static.about.title')),
              link('#/contacts', t('footer.contacts'))
            )
          ]),
          col(t('footer.buyers'), [
            h('nav', null,
              link('#/delivery', t('footer.deliveryPayment')),
              link('#/faq', t('footer.faq')),
              link('#/orders', t('nav.orders'))
            )
          ]),
          col(t('footer.sellers'), [
            h('nav', null,
              link('#/sellers', t('static.sellers.title')),
              link('#/register', t('footer.becomeSeller')),
              link('#/seller', t('nav.seller'))
            )
          ]),
          col(t('footer.newsletter'), [
            h('p', null, t('footer.newsletterText')),
            subscribeForm,
            h('div', { class: 'footer-payments', 'aria-label': t('payment.method') },
              h('span', null, 'Kaspi'), h('span', null, 'Stripe'), h('span', null, 'Demo')
            )
          ])
        ),
        h('div', { class: 'footer-bottom' },
          h('span', null, t('footer.rights', { year })),
          h('nav', null,
            link('#/privacy', t('footer.privacy')),
            link('#/terms', t('footer.terms')),
            h('button', { class: 'footer-link-btn', type: 'button', onclick: () => restartTour() }, t('tour.restart'))
          )
        )
      )
    );
  }
  render();
  window.addEventListener('app-language-change', render);
  return { render };
}

export { mountFooter };
