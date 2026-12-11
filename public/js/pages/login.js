import { api, toastError } from '../core/api.js';
import { setSession } from '../core/state.js';
import { t } from '../core/i18n.js';
import { esc, formData, h } from '../core/dom.js';
import { toast } from '../core/toast.js';
import { navigate } from '../core/router.js';
import { openModal } from '../ui/modal.js';
import { mergeGuestCart } from '../core/cart.js';
import { icon } from '../ui/icons.js';
import { mergeGuestFavorites } from '../core/favorites.js';

let mounted = false;

const PROVIDER_NAMES = {
  google: 'Google', vk: 'VK', facebook: 'Facebook', yandex: 'Yandex', mailru: 'Mail.ru', apple: 'Apple', phone: 'Phone'
};
const PROVIDER_HINTS = { google: '@gmail.com', yandex: '@yandex.ru', mailru: '@mail.ru' };
const PROVIDER_COLORS = {
  google: '#4285f4', vk: '#0077ff', facebook: '#1877f2', yandex: '#fc3f1d', mailru: '#005ff9', apple: '#111111', phone: 'var(--accent)'
};

const GOOGLE_PATHS = '<path fill="#ea4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/><path fill="#4285f4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.51h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.34z"/><path fill="#fbbc05" d="M5.84 14.1a7.2 7.2 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88l3.66-2.84z"/><path fill="#34a853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>';
const FACEBOOK_PATH = '<path d="M13.5 21v-7h2.4l.4-3h-2.8V9.1c0-.9.3-1.5 1.6-1.5h1.3V4.9c-.3 0-1.1-.1-2-.1-2 0-3.4 1.2-3.4 3.5V11H8.5v3H11v7h2.5z"/>';
const APPLE_PATH = '<path d="M16.36 12.76c0-2.43 1.99-3.63 2.08-3.69-1.13-1.66-2.9-1.88-3.53-1.91-1.5-.15-2.93.88-3.69.88-.76 0-1.94-.86-3.19-.84-1.64.02-3.15.95-4 2.42-1.71 2.96-.43 7.35 1.21 9.75.8 1.18 1.75 2.5 3.01 2.45 1.21-.05 1.66-.78 3.12-.78s1.87.78 3.14.76c1.3-.02 2.12-1.18 2.92-2.36.92-1.35 1.3-2.65 1.32-2.72-.03-.01-2.54-.98-2.39-3.96zM14.16 5.06c.67-.81 1.12-1.94 1-3.06-.97.04-2.14.64-2.83 1.45-.62.72-1.16 1.87-1.02 2.97 1.08.08 2.18-.55 2.85-1.36z"/>';
function providerIcon(id) {
  const span = h('span', { class: 'provider-icon', 'aria-hidden': 'true' });
  if (id === 'phone') {
    span.append(icon('phone'));
    return span;
  }
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  if (id === 'google') {
    svg.innerHTML = GOOGLE_PATHS;
  } else if (id === 'facebook') {
    svg.innerHTML = FACEBOOK_PATH;
    svg.setAttribute('fill', PROVIDER_COLORS[id]);
  } else if (id === 'apple') {
    svg.innerHTML = APPLE_PATH;
    svg.setAttribute('fill', PROVIDER_COLORS[id]);
  } else {
    const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    text.setAttribute('x', '12');
    text.setAttribute('y', '16');
    text.setAttribute('text-anchor', 'middle');
    text.setAttribute('font-size', id === 'yandex' ? '15' : '10');
    text.setAttribute('font-weight', '800');
    text.setAttribute('fill', PROVIDER_COLORS[id]);
    text.textContent = id === 'vk' ? 'VK' : id === 'yandex' ? 'Я' : '@';
    svg.append(text);
  }
  span.append(svg);
  return span;
}

function finishLogin(data) {
  setSession(data.token, data.user);
  mergeGuestCart();
  mergeGuestFavorites();
  toast(t('acc.loggedAs', { role: t('role.' + data.user.role) }), true);
  navigate('/account');
}

function openSocialModal(providerId) {
  const name = PROVIDER_NAMES[providerId] || providerId;
  const hint = PROVIDER_HINTS[providerId] || '';
  const emailInput = h('input', { type: 'email', name: 'email', required: true, placeholder: 'name@example.com', 'aria-label': t('f.email') });
  const nameInput = h('input', { name: 'name', placeholder: t('auth.nameOptional'), 'aria-label': t('auth.nameOptional') });
  const body = h('div', { class: 'stack' },
    h('p', { class: 'muted' }, t('auth.demoText')),
    h('label', { class: 'form-field' }, t('f.email'), emailInput),
    hint ? h('small', null, hint) : null,
    h('label', { class: 'form-field' }, t('auth.nameOptional'), nameInput)
  );
  let closeModal = () => {};
  const submit = async () => {
    try {
      const data = await api('/auth/social', 'POST', {
        provider: providerId,
        email: emailInput.value.trim(),
        name: nameInput.value.trim() || undefined
      }, { anonymous: true });
      closeModal();
      if (mounted) finishLogin(data);
    } catch (err) {
      if (mounted) toastError(err);
    }
  };
  closeModal = openModal({
    title: t('auth.demoTitle', { provider: name }),
    body,
    actions: [
      { label: t('close'), kind: 'soft', onClick: (close) => close() },
      { label: t('auth.send'), onClick: () => { submit(); } }
    ]
  });
  emailInput.focus();
}

function openPhoneModal() {
  const phoneInput = h('input', { type: 'tel', name: 'phone', required: true, placeholder: '+7 ___ ___-__-__', 'aria-label': t('f.phone'), autocomplete: 'tel' });
  const codeInput = h('input', { name: 'code', required: true, inputmode: 'numeric', maxlength: '6', placeholder: '123456', 'aria-label': t('auth.phoneCode'), disabled: true });
  const nameInput = h('input', { name: 'name', placeholder: t('auth.nameOptional'), 'aria-label': t('auth.nameOptional'), disabled: true });
  const demoHint = h('p', { class: 'need-box', hidden: true });
  const body = h('div', { class: 'stack' },
    h('p', { class: 'muted' }, t('auth.demoText')),
    h('label', { class: 'form-field' }, t('f.phone'), phoneInput),
    demoHint,
    h('label', { class: 'form-field' }, t('auth.phoneCode'), codeInput),
    h('label', { class: 'form-field' }, t('auth.nameOptional'), nameInput)
  );
  let step = 1;
  let closeModal = () => {};
  const act = async () => {
    try {
      if (step === 1) {
        const data = await api('/auth/phone/request', 'POST', { phone: phoneInput.value.trim() }, { anonymous: true });
        if (data.demoCode) {
          demoHint.textContent = t('auth.demoCode', { code: data.demoCode });
          demoHint.hidden = false;
        }
        step = 2;
        codeInput.disabled = false;
        nameInput.disabled = false;
        const actionBtn = demoHint.closest('.modal')?.querySelector('.modal-actions .btn:last-child');
        if (actionBtn) actionBtn.textContent = t('auth.verify');
        codeInput.focus();
        return;
      }
      const data = await api('/auth/phone/verify', 'POST', {
        phone: phoneInput.value.trim(),
        code: codeInput.value.trim(),
        name: nameInput.value.trim() || undefined
      }, { anonymous: true });
      closeModal();
      if (mounted) finishLogin(data);
    } catch (err) {
      if (mounted) toastError(err);
    }
  };
  closeModal = openModal({
    title: t('auth.phoneTitle'),
    body,
    actions: [
      { label: t('close'), kind: 'soft', onClick: (close) => close() },
      { label: t('auth.sendCode'), onClick: () => { act(); } }
    ]
  });
  phoneInput.focus();
}

function providerButtons(container) {
  const grid = container.querySelector('#provider-grid');
  if (!grid) return;
  const ids = ['google', 'vk', 'facebook', 'yandex', 'mailru', 'apple', 'phone'];
  grid.replaceChildren(...ids.map((id) => {
    const btn = h('button', {
      class: 'provider-btn',
      type: 'button',
      dataset: { provider: id },
      'aria-label': t('auth.withProvider', { provider: PROVIDER_NAMES[id] }),
      onclick: () => { if (id === 'phone') openPhoneModal(); else openSocialModal(id); }
    },
      providerIcon(id),
      h('span', null, PROVIDER_NAMES[id]),
      h('span', { class: 'provider-demo', hidden: true }, t('auth.demoBadge'))
    );
    return btn;
  }));

  api('/auth/providers', 'GET', null, { anonymous: true })
    .then((providers) => {
      if (!mounted || !Array.isArray(providers)) return;
      for (const provider of providers) {
        const btn = grid.querySelector(`[data-provider="${provider.id}"]`);
        if (!btn) continue;
        const usable = provider.enabled && provider.mode === 'demo';
        btn.disabled = !usable;
        const badge = btn.querySelector('.provider-demo');
        if (badge) badge.hidden = provider.mode !== 'demo';
      }
    })
    .catch(() => { /* при недоступности API кнопки остаются в демо-режиме по умолчанию */ });
}

// Второй шаг входа: пароль принят, нужен код из приложения или резервный код
function showTwofaStep(container, pendingToken) {
  const form = container.querySelector('#auth-form');
  if (!form) return;
  const codeInput = h('input', {
    name: 'code', required: true, inputmode: 'text', autocomplete: 'one-time-code',
    placeholder: t('2fa.code'), 'aria-label': t('2fa.code')
  });
  const stepForm = h('form', { class: 'stack card auth-card', id: 'twofa-form' },
    h('h2', null, t('settings.twofaTitle')),
    h('p', { class: 'muted' }, t('auth.twofaHint')),
    codeInput,
    h('button', { class: 'btn', type: 'submit' }, t('2fa.verify'))
  );
  stepForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const data = await api('/login/2fa', 'POST', { pendingToken, code: codeInput.value.trim() }, { anonymous: true });
      if (!mounted) return;
      finishLogin(data);
    } catch (err) {
      if (mounted) toastError(err);
    }
  });
  form.replaceWith(stepForm);
  codeInput.focus();
}

// Вход и регистрация: один модуль на два маршрута, провайдеры и телефон доступны на обоих
function mount(container, { path } = {}) {
  mounted = true;
  const isRegister = path === '/register';
  let selectedRole = 'customer';
  container.innerHTML = `
    <div class="wrap page-main">
      <section class="panel">
        <h1>${esc(t(isRegister ? 'acc.register' : 'acc.login'))}</h1>
        <p class="sub">${esc(t('acc.sub'))}</p>
        <form class="stack card auth-card" id="auth-form">
          ${isRegister ? `
            <div class="mode-group role-switch" role="radiogroup" aria-label="${esc(t('acc.register'))}">
              <button type="button" role="radio" aria-checked="true" data-role="customer" class="on">${esc(t('auth.roleBuy'))}</button>
              <button type="button" role="radio" aria-checked="false" data-role="seller">${esc(t('auth.roleSell'))}</button>
            </div>
            <input name="name" placeholder="${esc(t('f.cname'))}" aria-label="${esc(t('f.cname'))}" required>` : ''}
          <input name="email" type="email" placeholder="${esc(t('f.email'))}" aria-label="${esc(t('f.email'))}" required>
          <input name="password" type="password" minlength="6" placeholder="${esc(t(isRegister ? 'f.passwordHint' : 'f.password'))}" aria-label="${esc(t('f.password'))}" required>
          <button class="btn">${esc(t(isRegister ? 'acc.registerBtn' : 'acc.loginBtn'))}</button>
        </form>
        <div class="auth-card">
          <div class="provider-divider">${esc(t('auth.orContinue'))}</div>
          <div class="provider-grid" id="provider-grid"></div>
          <p class="terms-note">${esc(t('auth.agreeBefore'))} <a href="#/terms">${esc(t('auth.terms'))}</a> ${esc(t('auth.and'))} <a href="#/privacy">${esc(t('auth.privacy'))}</a>.</p>
        </div>
        <p class="auth-switch">
          ${isRegister
            ? `${esc(t('login.haveAccount'))} <a href="#/login">${esc(t('acc.login'))}</a>`
            : `${esc(t('login.noAccount'))} <a href="#/register">${esc(t('acc.register'))}</a>`}
        </p>
      </section>
    </div>`;

  container.querySelectorAll('[data-role]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedRole = btn.dataset.role;
      container.querySelectorAll('[data-role]').forEach((b) => {
        const on = b === btn;
        b.classList.toggle('on', on);
        b.setAttribute('aria-checked', String(on));
      });
    });
  });

  providerButtons(container);

  container.querySelector('#auth-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      if (isRegister) {
        await api('/register', 'POST', { ...formData(e.target), role: selectedRole }, { anonymous: true });
        if (!mounted) return;
        toast(t('acc.registered'), true);
        navigate('/login');
        return;
      }
      const data = await api('/login', 'POST', formData(e.target), { anonymous: true });
      if (!mounted) return;
      if (data.requires2fa) {
        showTwofaStep(container, data.pendingToken);
        return;
      }
      finishLogin(data);
    } catch (err) {
      if (mounted) toastError(err);
    }
  });
}

function unmount() {
  mounted = false;
}

export { mount, unmount };
