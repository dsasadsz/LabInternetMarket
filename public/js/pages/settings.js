import { api, toastError } from '../core/api.js';
import { setUser } from '../core/state.js';
import { t, getLang, LOCALES } from '../core/i18n.js';
import { esc, h } from '../core/dom.js';
import { toast } from '../core/toast.js';
import { skeletonText } from '../ui/skeleton.js';
import { renderErrorView } from '../ui/errorView.js';
import { cabinetLayout } from '../ui/cabinetLayout.js';
import { restartTour } from '../ui/tour.js';
import {
  ACCENT_PRESETS, BG_PRESETS, getAppearance, setMode, setAccent, setBackground,
  resetAppearance, withThemeTransition
} from '../core/theme.js';

let mounted = false;
let root = null;
let me = null;

function providerLabel(provider) {
  const key = 'acc.provider.' + provider;
  const label = t(key);
  return label === key ? provider : label;
}

function buildAppearanceControls(onChange) {
  const box = h('div', { class: 'settings-appearance' });

  function refresh() {
    const appearance = getAppearance();
    box.querySelectorAll('[data-mode-btn]').forEach((btn) => {
      const on = btn.dataset.modeBtn === appearance.mode;
      btn.classList.toggle('on', on);
      btn.setAttribute('aria-pressed', String(on));
    });
    box.querySelectorAll('[data-accent-value]').forEach((btn) => {
      const on = appearance.accent === btn.dataset.accentValue;
      btn.classList.toggle('on', on);
      btn.setAttribute('aria-pressed', String(on));
    });
    box.querySelectorAll('[data-bg-value]').forEach((btn) => {
      const on = appearance.bg === btn.dataset.bgValue;
      btn.classList.toggle('on', on);
      btn.setAttribute('aria-pressed', String(on));
    });
    const accentInput = box.querySelector('[data-accent-custom]');
    if (accentInput && appearance.accent) accentInput.value = appearance.accent;
    const bgInput = box.querySelector('[data-bg-custom]');
    if (bgInput) bgInput.value = appearance.bg || (appearance.resolved === 'dark' ? '#0f172a' : '#ffffff');
    const bgSwatches = box.querySelector('[data-bg-swatches]');
    if (bgSwatches && bgSwatches.dataset.resolved !== appearance.resolved) {
      bgSwatches.dataset.resolved = appearance.resolved;
      bgSwatches.replaceChildren(...BG_PRESETS[appearance.resolved].map((preset) => bgSwatchButton(preset)));
    }
    onChange?.();
  }

  function bgSwatchButton(preset) {
    return h('button', {
      class: 'swatch swatch-' + preset.id,
      type: 'button',
      'aria-label': t('appearance.bg.' + preset.id),
      'aria-pressed': 'false',
      dataset: { bgValue: preset.value },
      onclick: () => { setBackground(preset.value); refresh(); }
    });
  }

  const modeGroup = h('div', { class: 'mode-group', role: 'group', 'aria-label': t('appearance.mode') },
    ['light', 'dark', 'system'].map((mode) => h('button', {
      type: 'button',
      dataset: { modeBtn: mode },
      'aria-pressed': 'false',
      onclick: (e) => { withThemeTransition(() => { setMode(mode); refresh(); }, e.currentTarget); }
    }, t('appearance.mode.' + mode)))
  );

  const accentSwatches = h('div', { class: 'swatches' },
    ACCENT_PRESETS.map((preset) => h('button', {
      class: 'swatch swatch-' + preset.id,
      type: 'button',
      'aria-label': t('appearance.accent.' + preset.id),
      'aria-pressed': 'false',
      dataset: { accentValue: preset.value },
      onclick: () => { setAccent(preset.value); refresh(); }
    }))
  );
  const accentCustom = h('input', {
    type: 'color', value: '#4f46e5',
    'aria-label': t('appearance.custom'),
    dataset: { accentCustom: '' },
    onchange: (e) => { setAccent(e.target.value); refresh(); },
    oninput: (e) => { setAccent(e.target.value); refresh(); }
  });

  const bgSwatches = h('div', { class: 'swatches swatches-bg', dataset: { bgSwatches: '', resolved: getAppearance().resolved } },
    BG_PRESETS[getAppearance().resolved].map((preset) => bgSwatchButton(preset))
  );
  const bgCustom = h('input', {
    type: 'color', value: getAppearance().resolved === 'dark' ? '#0f172a' : '#ffffff',
    'aria-label': t('appearance.custom'),
    dataset: { bgCustom: '' },
    onchange: (e) => { setBackground(e.target.value); refresh(); },
    oninput: (e) => { setBackground(e.target.value); refresh(); }
  });

  const resetBtn = h('button', {
    class: 'btn soft appearance-reset', type: 'button',
    onclick: (e) => { withThemeTransition(() => { resetAppearance(); refresh(); }, e.currentTarget); }
  }, t('appearance.reset'));

  box.append(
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
  refresh();
  return box;
}

function renderTwofaSlot() {
  const slot = root?.querySelector('#twofa-slot');
  if (!slot || !me) return;
  slot.replaceChildren();
  const enabled = Boolean(me.user.totpEnabled);
  if (enabled) {
    const codeInput = h('input', { placeholder: t('2fa.code'), 'aria-label': t('2fa.code'), autocomplete: 'one-time-code', inputmode: 'numeric' });
    const disableBtn = h('button', { class: 'btn danger', type: 'button' }, t('2fa.disable'));
    disableBtn.addEventListener('click', async () => {
      try {
        await api('/me/2fa/disable', 'POST', { code: codeInput.value.trim() });
        if (!mounted) return;
        me = { ...me, user: { ...me.user, totpEnabled: false } };
        setUser(me.user);
        toast(t('saved'), true);
        renderTwofaSlot();
        const badge = root.querySelector('#twofa-state-badge');
        if (badge) badge.textContent = t('2fa.notEnabled');
      } catch (err) { toastError(err); }
    });
    slot.append(h('div', { class: 'stack' },
      h('p', { class: 'muted' }, t('2fa.enabled')),
      h('div', { class: 'row' }, codeInput, disableBtn)
    ));
    return;
  }

  const setupBtn = h('button', { class: 'btn soft', type: 'button' }, t('2fa.setup'));
  const setupBox = h('div', { class: 'stack', hidden: true });
  setupBtn.addEventListener('click', async () => {
    try {
      const data = await api('/me/2fa/setup', 'POST', {});
      if (!mounted) return;
      setupBox.hidden = false;
      setupBox.replaceChildren();
      const img = document.createElement('img');
      img.src = data.qrDataUrl;
      img.alt = 'QR';
      const codeInput = h('input', { placeholder: t('2fa.code'), 'aria-label': t('2fa.code'), autocomplete: 'one-time-code', inputmode: 'numeric' });
      const enableBtn = h('button', { class: 'btn', type: 'button' }, t('2fa.enable'));
      enableBtn.addEventListener('click', async () => {
        try {
          const enabledData = await api('/me/2fa/enable', 'POST', { code: codeInput.value.trim() });
          if (!mounted) return;
          me = { ...me, user: { ...me.user, totpEnabled: true } };
          setUser(me.user);
          setupBox.replaceChildren(
            h('p', { class: 'muted' }, t('2fa.recoveryHint')),
            h('textarea', { class: 'recovery-codes', rows: '4', readonly: true }, (enabledData.recoveryCodes || []).join('\n'))
          );
          const badge = root.querySelector('#twofa-state-badge');
          if (badge) badge.textContent = t('2fa.enabled');
          toast(t('saved'), true);
        } catch (err) { toastError(err); }
      });
      setupBox.append(
        h('p', { class: 'muted' }, t('2fa.qrHint')),
        h('div', { class: 'qr-box' }, img, h('div', null, h('small', null, t('2fa.secret')), h('div', { class: 'code' }, data.secret))),
        h('div', { class: 'row' }, codeInput, enableBtn)
      );
    } catch (err) {
      toastError(err);
    }
  });
  slot.append(h('div', { class: 'stack' }, setupBtn, setupBox));
}

async function renderVerificationSlot() {
  const slot = root?.querySelector('#verification-slot');
  if (!slot || !me) return;
  slot.replaceChildren(h('p', { class: 'muted' }, t('loading')));
  try {
    const data = await api('/me/verification');
    if (!mounted) return;
    slot.replaceChildren();
    const badge = root.querySelector('#verification-state-badge');
    if (data.verified) {
      if (badge) { badge.textContent = t('verified.badge'); badge.className = 'badge'; }
      slot.append(h('p', { class: 'muted' }, t('verification.status.approved')));
      return;
    }
    const application = data.application;
    if (application?.status === 'pending') {
      if (badge) badge.textContent = t('verification.status.pending');
      slot.append(h('p', { class: 'muted' }, t('verification.status.pending')));
      return;
    }
    if (badge) badge.textContent = application?.status === 'rejected' ? t('verification.status.rejected') : '';
    if (me.user.role !== 'seller') {
      slot.append(h('p', { class: 'muted' }, t('settings.verificationSoon')));
      return;
    }
    const fileInput = h('input', { type: 'file', accept: '.pdf,image/png,image/jpeg,image/webp', 'aria-label': t('verification.document') });
    const submitBtn = h('button', { class: 'btn', type: 'button' }, t('verification.submit'));
    submitBtn.addEventListener('click', async () => {
      const fd = new FormData();
      if (fileInput.files?.[0]) fd.append('document', fileInput.files[0]);
      try {
        await api('/me/verification', 'POST', fd);
        if (!mounted) return;
        toast(t('saved'), true);
        renderVerificationSlot();
      } catch (err) {
        toastError(err);
      }
    });
    slot.append(h('div', { class: 'stack' },
      application?.status === 'rejected' ? h('p', { class: 'muted' }, t('verification.status.rejected') + (application.comment ? ': ' + application.comment : '')) : null,
      h('label', { class: 'form-field' }, t('verification.document'), fileInput),
      h('div', null, submitBtn)
    ));
  } catch (err) {
    if (mounted) slot.replaceChildren(h('p', { class: 'muted' }, err.message || t('net.failed')));
  }
}

function renderSettings() {
  if (!mounted || !root || !me) return;
  const { user } = me;
  const date = user.createdAt ? new Date(user.createdAt).toLocaleDateString(LOCALES[getLang()]) : '';
  const box = root.querySelector('#settings-body');
  box.innerHTML = `
    <div class="account-sections">
      <section class="card">
        <h2>${esc(t('appearance'))}</h2>
        <div id="appearance-slot"></div>
        <div class="acts"><button class="btn soft sm" id="tour-restart-btn" type="button">${esc(t('tour.restart'))}</button></div>
      </section>
      <section class="card">
        <h2>${esc(t('acc.privacy'))}</h2>
        <div class="switch-row">
          <label for="settings-show-purchases">${esc(t('acc.showPurchases'))}</label>
          <input class="switch" id="settings-show-purchases" type="checkbox" role="switch" ${user.showPurchases ? 'checked' : ''}>
        </div>
      </section>
      <section class="card">
        <h2>${esc(t('acc.security'))}</h2>
        <dl>
          <dt>${esc(t('f.email'))}</dt><dd>${esc(user.email || '')}</dd>
          <dt>${esc(t('acc.role'))}</dt><dd>${esc(t('role.' + user.role))}</dd>
          <dt>${esc(t('acc.provider'))}</dt><dd>${esc(providerLabel(user.provider))}</dd>
          <dt>${esc(t('acc.created'))}</dt><dd>${esc(date)}</dd>
        </dl>
        <div class="settings-soon-list">
          <div class="settings-soon">
            <div><b>${esc(t('settings.twofaTitle'))}</b><p class="muted">${esc(t('settings.twofaText'))}</p></div>
            <span class="badge new" id="twofa-state-badge">${esc(user.totpEnabled ? t('2fa.enabled') : t('2fa.notEnabled'))}</span>
          </div>
          <div id="twofa-slot"></div>
          <div class="settings-soon">
            <div><b>${esc(t('settings.verificationTitle'))}</b><p class="muted">${esc(t('settings.verificationText'))}</p></div>
            <span class="badge new" id="verification-state-badge"></span>
          </div>
          <div id="verification-slot"></div>
        </div>
      </section>
    </div>`;
  box.querySelector('#appearance-slot')?.append(buildAppearanceControls());
  box.querySelector('#tour-restart-btn')?.addEventListener('click', () => restartTour());
  renderTwofaSlot();
  renderVerificationSlot();
  box.querySelector('#settings-show-purchases')?.addEventListener('change', async (e) => {
    const checked = e.target.checked;
    try {
      const saved = await api('/me', 'PATCH', { showPurchases: checked });
      if (!mounted) return;
      setUser(saved.user);
      me = { ...me, user: saved.user };
      toast(t('saved'), true);
    } catch (err) {
      e.target.checked = !checked;
      if (mounted) toastError(err);
    }
  });
}

async function loadMe() {
  try {
    me = await api('/me');
    if (!mounted) return;
    setUser(me.user);
    renderSettings();
  } catch (err) {
    if (!mounted || !root) return;
    renderErrorView(root.querySelector('#settings-error'), { status: err.status || 503, message: err.message, onRetry: () => loadMe() });
  }
}

function mount(container) {
  mounted = true;
  root = container;
  me = null;
  container.innerHTML = `<div class="wrap page-main"><div id="cabinet-slot"></div></div>`;
  const { layout, content } = cabinetLayout('settings');
  container.querySelector('#cabinet-slot')?.replaceChildren(layout);
  content.innerHTML = `
    <section class="panel">
      <h1>${esc(t('cabinet.settings'))}</h1>
      <div id="settings-body">${skeletonText()}</div>
      <div id="settings-error"></div>
    </section>`;
  loadMe();
}

function unmount() {
  mounted = false;
  root = null;
  me = null;
}

export { mount, unmount };
