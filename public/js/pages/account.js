import { api, toastError } from '../core/api.js';
import { setState, setUser, setSession, clearSession } from '../core/state.js';
import { t, getLang, LOCALES } from '../core/i18n.js';
import { esc, formatPhoneInput, normalizePhone } from '../core/dom.js';
import { toast } from '../core/toast.js';
import { skeletonText } from '../ui/skeleton.js';
import { renderErrorView } from '../ui/errorView.js';
import { avatarElement } from '../ui/avatar.js';
import { navigate } from '../core/router.js';

let mounted = false;
let root = null;
let me = null;
let pendingAvatar = null;
let pendingPreviewUrl = null;
let needFields = [];

function clearPendingAvatar() {
  if (pendingPreviewUrl) URL.revokeObjectURL(pendingPreviewUrl);
  pendingPreviewUrl = null;
  pendingAvatar = null;
}

function renderAvatarPreview() {
  const box = root?.querySelector('#avatar-preview');
  if (!box || !me) return;
  box.replaceChildren();
  if (pendingPreviewUrl) {
    const img = document.createElement('img');
    img.src = pendingPreviewUrl;
    img.alt = '';
    img.className = 'avatar-preview';
    img.loading = 'lazy';
    img.decoding = 'async';
    box.append(img);
  } else {
    box.append(avatarElement(me.user, null, { large: true }));
  }
  const saveBtn = root.querySelector('#avatar-save');
  if (saveBtn) saveBtn.disabled = !pendingAvatar;
  const removeBtn = root.querySelector('#avatar-remove');
  if (removeBtn) removeBtn.disabled = !pendingAvatar && !me.user.avatarUrl;
}

function cropSquare(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const side = Math.min(img.naturalWidth, img.naturalHeight);
      const canvas = document.createElement('canvas');
      canvas.width = side;
      canvas.height = side;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, side, side);
      URL.revokeObjectURL(url);
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('crop failed'))), 'image/webp', 0.85);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('bad image'));
    };
    img.src = url;
  });
}

function providerLabel(provider) {
  const key = 'acc.provider.' + provider;
  const label = t(key);
  return label === key ? provider : label;
}

function renderSections(needFields) {
  if (!mounted || !root || !me) return;
  const { user, profile } = me;
  const date = user.createdAt ? new Date(user.createdAt).toLocaleDateString(LOCALES[getLang()]) : '';
  const completeBadge = me.profileComplete
    ? `<span class="badge">${esc(t('acc.complete'))}</span>`
    : `<span class="badge new">${esc(t('acc.incomplete'))}</span>`;
  const needBox = needFields.length
    ? `<div class="need-box">${esc(t('acc.needFields'))} ${needFields.map((f) => esc(t('f.' + f))).join(', ')}</div>`
    : '';

  root.querySelector('#acc-body').innerHTML = `
    <div class="account-sections">
      <section class="card">
        <h2>${esc(t('acc.avatar'))}</h2>
        <div class="avatar-row">
          <div id="avatar-preview"></div>
          <div class="avatar-actions">
            <label class="btn soft" for="avatar-file">${esc(t('acc.avatarChange'))}</label>
            <input id="avatar-file" type="file" accept="image/png,image/jpeg,image/webp" hidden>
            <button class="btn soft" id="avatar-save" type="button" disabled>${esc(t('acc.avatarSave'))}</button>
            <button class="btn danger" id="avatar-remove" type="button" disabled>${esc(t('acc.avatarRemove'))}</button>
          </div>
        </div>
        <form id="name-form" class="row">
          <input id="acc-name" name="name" value="${esc(user.name)}" aria-label="${esc(t('f.cname'))}" required>
          <button class="btn" type="submit">${esc(t('acc.saveName'))}</button>
        </form>
      </section>

      <section class="card">
        <h2>${esc(t('acc.delivery'))} ${completeBadge}</h2>
        ${needBox}
        <form id="delivery-form" class="stack">
          <label>${esc(t('f.phone'))}<input id="acc-phone" name="phone" value="${esc(profile?.phone || '')}" placeholder="+7 (___) ___-__-__" autocomplete="tel"></label>
          <label>${esc(t('f.city'))}<input id="acc-city" name="city" value="${esc(profile?.city || '')}" autocomplete="address-level2"></label>
          <label>${esc(t('f.address'))}<input id="acc-address" name="address" value="${esc(profile?.address || '')}" autocomplete="street-address"></label>
          <button class="btn" type="submit">${esc(t('acc.saveDelivery'))}</button>
        </form>
      </section>

      <section class="card">
        <h2>${esc(t('acc.privacy'))}</h2>
        <div class="switch-row">
          <label for="acc-show-purchases">${esc(t('acc.showPurchases'))}</label>
          <input class="switch" id="acc-show-purchases" type="checkbox" role="switch" ${user.showPurchases ? 'checked' : ''}>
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
        <button class="btn danger" id="bo" type="button">${esc(t('acc.logout'))}</button>
      </section>
    </div>`;

  renderAvatarPreview();
  bindEvents();
}

function bindEvents() {
  const fileInput = root.querySelector('#avatar-file');
  fileInput?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const cropped = await cropSquare(file);
      if (!mounted) return;
      clearPendingAvatar();
      pendingAvatar = cropped;
      pendingPreviewUrl = URL.createObjectURL(cropped);
      renderAvatarPreview();
    } catch (err) {
      if (mounted) toast(t('upload.type'));
    }
    e.target.value = '';
  });

  root.querySelector('#avatar-save')?.addEventListener('click', async () => {
    if (!pendingAvatar) return;
    const fd = new FormData();
    fd.append('avatar', pendingAvatar, 'avatar.webp');
    try {
      const saved = await api('/me/avatar', 'POST', fd);
      if (!mounted) return;
      setUser(saved.user);
      clearPendingAvatar();
      toast(t('saved'), true);
      loadMe();
    } catch (err) {
      if (mounted) toastError(err);
    }
  });

  root.querySelector('#avatar-remove')?.addEventListener('click', async () => {
    if (pendingAvatar) {
      clearPendingAvatar();
      renderAvatarPreview();
      return;
    }
    try {
      const saved = await api('/me/avatar', 'DELETE');
      if (!mounted) return;
      setUser(saved.user);
      toast(t('saved'), true);
      loadMe();
    } catch (err) {
      if (mounted) toastError(err);
    }
  });

  root.querySelector('#name-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = root.querySelector('#acc-name').value.trim();
    try {
      const saved = await api('/me', 'PATCH', { name });
      if (!mounted) return;
      if (saved.token) setSession(saved.token, saved.user);
      else setUser(saved.user);
      me = { ...me, user: saved.user };
      toast(t('saved'), true);
    } catch (err) {
      if (mounted) toastError(err);
    }
  });

  const phoneInput = root.querySelector('#acc-phone');
  phoneInput?.addEventListener('input', () => formatPhoneInput(phoneInput));

  root.querySelector('#delivery-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api('/me/profile', 'PUT', {
        phone: normalizePhone(phoneInput.value),
        city: root.querySelector('#acc-city').value.trim(),
        address: root.querySelector('#acc-address').value.trim()
      });
      if (!mounted) return;
      toast(t('saved'), true);
      loadMe();
    } catch (err) {
      if (mounted) toastError(err);
    }
  });

  root.querySelector('#acc-show-purchases')?.addEventListener('change', async (e) => {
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

  root.querySelector('#bo')?.addEventListener('click', () => {
    clearSession();
    navigate('/');
  });
}

async function loadMe() {
  if (root) {
    root.querySelector('#acc-error')?.replaceChildren();
    const body = root.querySelector('#acc-body');
    if (body && !me) body.innerHTML = skeletonText();
  }
  try {
    const data = await api('/me');
    if (!mounted) return;
    me = data;
    setUser(data.user);
    setState({ profile: data.profile });
    renderSections(parseNeed());
  } catch (err) {
    if (!mounted || !root) return;
    const body = root.querySelector('#acc-body');
    if (body) body.replaceChildren();
    renderErrorView(root.querySelector('#acc-error'), { status: err.status || 503, message: err.message, onRetry: () => loadMe() });
  }
}

function parseNeed() {
  return needFields;
}

function mount(container, ctx = {}) {
  mounted = true;
  root = container;
  me = null;
  needFields = String(ctx.query?.need || '').split(',').map((s) => s.trim()).filter((s) => ['phone', 'city', 'address'].includes(s));
  clearPendingAvatar();
  container.innerHTML = `
    <div class="wrap page-main">
      <section class="panel">
        <h1>${esc(t('acc.title'))}</h1><p class="sub">${esc(t('acc.sub'))}</p>
        <div id="acc-body">${skeletonText()}</div>
        <div id="acc-error"></div>
      </section>
    </div>`;
  loadMe();
}

function unmount() {
  mounted = false;
  root = null;
  me = null;
  clearPendingAvatar();
}

export { mount, unmount };
