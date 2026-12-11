import { api, toastError } from '../core/api.js';
import { state, setState, subscribe } from '../core/state.js';
import { t, getLang, LOCALES } from '../core/i18n.js';
import { h } from '../core/dom.js';
import { navigate } from '../core/router.js';
import { icon } from '../ui/icons.js';

function isMine(message) {
  const role = state.user?.role;
  return role === 'admin' ? message.senderRole === 'admin' : message.senderRole === 'user';
}

// Виджет поддержки: кнопка с бейджем, панель сообщений, опрос с паузой на скрытой вкладке и экспоненциальной паузой при ошибках
function mountSupportWidget(container) {
  let open = false;
  let messages = [];
  let lastId = 0;
  let unreadLocal = 0;
  let timer = null;
  let failures = 0;
  let autoShown = false;
  let elements = null;
  let lastDayLabel = '';

  function schedule(delay) {
    clearTimeout(timer);
    timer = setTimeout(tick, delay);
  }

  function nextDelay() {
    if (document.hidden) return 5000;
    if (failures > 0) return Math.min(30000, (open ? 4000 : 30000) * Math.pow(2, failures - 1));
    return open ? 4000 : 30000;
  }

  async function tick() {
    if (document.hidden) {
      schedule(nextDelay());
      return;
    }
    try {
      if (!state.token) {
        schedule(nextDelay());
        return;
      }
      if (state.user?.role === 'admin' && !open) {
        const threads = await api('/admin/support/threads');
        const total = Array.isArray(threads) ? threads.reduce((s, x) => s + (x.unreadCount || 0), 0) : 0;
        unreadLocal = total;
        setState({ supportUnread: total });
        updateBadge();
        failures = 0;
        schedule(nextDelay());
        return;
      }
      const data = await api(`/support/messages?after=${lastId}`);
      failures = 0;
      const fresh = (data.items || []).filter((m) => !isMine(m));
      if (data.items?.length) {
        appendMessages(data.items, { scroll: open });
      }
      if (!open && fresh.length) {
        unreadLocal += fresh.length;
        setState({ supportUnread: unreadLocal });
        updateBadge();
      }
    } catch (e) {
      failures += 1;
    }
    schedule(nextDelay());
  }

  function updateBadge() {
    if (!elements) return;
    const badge = elements.fab.querySelector('.support-badge');
    if (badge) badge.hidden = unreadLocal <= 0;
    if (badge) badge.textContent = String(unreadLocal);
  }

  function dayLabel(iso) {
    return new Intl.DateTimeFormat(LOCALES[getLang()], { day: 'numeric', month: 'long' }).format(new Date(iso));
  }

  function bubbleFor(message, { failed = false, pending = false } = {}) {
    const mine = isMine(message);
    const bubble = h('div', { class: 'support-bubble' + (mine ? ' mine' : '') + (failed ? ' failed' : '') });
    bubble.append(document.createTextNode(message.text));
    const time = h('span', { class: 'support-time' });
    time.textContent = new Intl.DateTimeFormat(LOCALES[getLang()], { hour: '2-digit', minute: '2-digit' }).format(new Date(message.createdAt || Date.now()));
    bubble.append(time);
    if (failed) {
      const retry = h('button', { class: 'btn sm soft support-retry', type: 'button' }, t('retry'));
      retry.addEventListener('click', () => {
        bubble.remove();
        sendText(message.text);
      });
      bubble.append(retry);
    }
    if (pending) bubble.dataset.pending = 'true';
    return bubble;
  }

  function nearBottom(box) {
    return box.scrollHeight - box.scrollTop - box.clientHeight < 60;
  }

  function appendMessages(fresh, { scroll = false } = {}) {
    if (!elements || !fresh.length) return;
    const box = elements.messages;
    const stick = scroll || nearBottom(box);
    for (const message of fresh) {
      if (messages.some((m) => m.id === message.id)) continue;
      messages.push(message);
      lastId = Math.max(lastId, message.id || 0);
      const day = dayLabel(message.createdAt);
      if (day !== lastDayLabel) {
        const sep = h('div', { class: 'support-day' });
        sep.textContent = day;
        box.append(sep);
        lastDayLabel = day;
      }
      box.append(bubbleFor(message));
    }
    if (stick) box.scrollTop = box.scrollHeight;
  }

  function drawMessages() {
    if (!elements) return;
    const box = elements.messages;
    box.replaceChildren();
    lastDayLabel = '';
    for (const message of messages) {
      const day = dayLabel(message.createdAt);
      if (day !== lastDayLabel) {
        const sep = h('div', { class: 'support-day' });
        sep.textContent = day;
        box.append(sep);
        lastDayLabel = day;
      }
      box.append(bubbleFor(message));
    }
  }

  async function sendText(text) {
    if (!elements) return;
    const trimmed = text.trim();
    if (!trimmed) return;
    const wasEmpty = messages.length === 0;
    const temp = { id: -Date.now(), senderRole: state.user?.role === 'admin' ? 'admin' : 'user', senderId: state.user?.id, text: trimmed, createdAt: new Date().toISOString() };
    const bubble = bubbleFor(temp, { pending: true });
    elements.messages.append(bubble);
    elements.messages.scrollTop = elements.messages.scrollHeight;
    try {
      const saved = await api('/support/messages', 'POST', { text: trimmed });
      bubble.remove();
      appendMessages([saved], { scroll: true });
      if (wasEmpty && !autoShown) {
        autoShown = true;
        const auto = { id: -1, senderRole: 'admin', senderId: 0, text: t('support.autoReply'), createdAt: new Date().toISOString() };
        elements.messages.append(bubbleFor(auto));
        elements.messages.scrollTop = elements.messages.scrollHeight;
      }
    } catch (e) {
      bubble.remove();
      elements.messages.append(bubbleFor(temp, { failed: true }));
      elements.messages.scrollTop = elements.messages.scrollHeight;
      toastError(e);
    }
  }

  async function openPanel() {
    open = true;
    if (elements) {
      elements.panel.hidden = false;
      elements.fab.setAttribute('aria-expanded', 'true');
    }
    unreadLocal = 0;
    setState({ supportUnread: 0 });
    updateBadge();
    if (state.token) {
      try {
        const data = await api('/support/messages?after=0');
        messages = [];
        lastId = 0;
        lastDayLabel = '';
        elements?.messages.replaceChildren();
        appendMessages(data.items || [], { scroll: true });
        if (!data.items?.length && elements) {
          const greeting = { id: -2, senderRole: state.user?.role === 'admin' ? 'user' : 'admin', senderId: 0, text: t('support.greeting'), createdAt: new Date().toISOString() };
          elements.messages.append(bubbleFor(greeting));
          elements.messages.scrollTop = elements.messages.scrollHeight;
        }
        failures = 0;
      } catch (e) {
        failures += 1;
      }
    }
    elements?.input.focus();
    schedule(nextDelay());
  }

  function closePanel() {
    open = false;
    if (elements) {
      elements.panel.hidden = true;
      elements.fab.setAttribute('aria-expanded', 'false');
    }
    schedule(nextDelay());
  }

  function buildGuestPanel() {
    const body = h('div', { class: 'support-messages' });
    const note = h('p', { class: 'muted' }, t('support.signInPrompt') + ' ');
    note.append(h('a', { href: '#/login' }, t('acc.signin')));
    body.append(note);
    return body;
  }

  function render() {
    container.replaceChildren();
    const fab = h('button', {
      class: 'support-fab',
      type: 'button',
      dataset: { tour: 'support' },
      'aria-label': t('support.title'),
      'aria-expanded': String(open),
      onclick: () => { if (open) closePanel(); else openPanel(); }
    }, icon('chat'), h('span', { class: 'support-badge', hidden: unreadLocal <= 0 }, String(unreadLocal)));

    const messagesBox = state.token ? h('div', { class: 'support-messages' }) : buildGuestPanel();
    const textarea = h('textarea', {
      rows: '2',
      placeholder: t('support.placeholder'),
      'aria-label': t('support.placeholder'),
      maxlength: '1000',
      disabled: !state.token
    });
    const counter = h('div', { class: 'support-counter' }, '0 / 1000');
    textarea.addEventListener('input', () => { counter.textContent = `${textarea.value.length} / 1000`; });
    textarea.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        const text = textarea.value;
        textarea.value = '';
        counter.textContent = '0 / 1000';
        sendText(text);
      }
    });
    const sendBtn = h('button', {
      class: 'btn sm',
      type: 'button',
      disabled: !state.token,
      onclick: () => {
        const text = textarea.value;
        textarea.value = '';
        counter.textContent = '0 / 1000';
        sendText(text);
      }
    }, t('auth.send'));

    const quickBox = h('div', { class: 'support-quick' });
    if (state.token) {
      for (const key of ['support.quickOrder', 'support.quickReturns', 'support.quickDelivery']) {
        const chip = h('button', { class: 'chip', type: 'button' }, t(key));
        chip.addEventListener('click', () => sendText(t(key)));
        quickBox.append(chip);
      }
    }
    const form = h('div', { class: 'support-form' },
      quickBox,
      h('div', { class: 'support-form-row' }, textarea, sendBtn),
      counter
    );
    const panel = h('div', { class: 'support-panel', role: 'dialog', 'aria-label': t('support.title'), hidden: !open },
      h('div', { class: 'support-head' },
        h('span', null, t('support.title')),
        h('button', { class: 'icon-btn', type: 'button', 'aria-label': t('close'), onclick: () => closePanel() }, '×')
      ),
      messagesBox,
      form
    );
    elements = { fab, panel, messages: messagesBox, input: textarea };
    container.append(panel, fab);
    if (state.token) drawMessages();
    updateBadge();
    if (open && state.token) messagesBox.scrollTop = messagesBox.scrollHeight;
  }

  const unsubscribe = subscribe(() => {
    const hadToken = Boolean(elements?.input && !elements.input.disabled);
    const hasToken = Boolean(state.token);
    if (hadToken !== hasToken) render();
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) schedule(nextDelay());
  });
  const onLanguageChange = () => render();
  window.addEventListener('app-language-change', onLanguageChange);

  render();
  schedule(30000);

  return {
    destroy() {
      clearTimeout(timer);
      unsubscribe();
      window.removeEventListener('app-language-change', onLanguageChange);
      container.replaceChildren();
    }
  };
}

export { mountSupportWidget };
