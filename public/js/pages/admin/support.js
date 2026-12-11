import { api, toastError } from '../../core/api.js';
import { t } from '../../core/i18n.js';
import { esc, h } from '../../core/dom.js';
import { skeletonRows } from '../../ui/skeleton.js';
import { avatarElement } from '../../ui/avatar.js';
import { ctx, fmtDate, fmtTime } from './shared.js';

function threadBubble(message) {
  const mine = message.senderRole === 'admin';
  const bubble = h('div', { class: 'support-bubble' + (mine ? ' mine' : '') });
  bubble.append(document.createTextNode(message.text));
  const time = h('span', { class: 'support-time' });
  time.textContent = fmtTime(message.createdAt);
  bubble.append(time);
  return bubble;
}

function drawThread() {
  const box = ctx.root?.querySelector('#support-thread-messages');
  if (!box) return;
  box.replaceChildren();
  let lastDay = '';
  for (const message of ctx.threadMessages) {
    const day = fmtDate(message.createdAt);
    if (day !== lastDay) {
      const sep = h('div', { class: 'support-day' });
      sep.textContent = day;
      box.append(sep);
      lastDay = day;
    }
    box.append(threadBubble(message));
  }
  ctx.threadLastDay = lastDay;
  box.scrollTop = box.scrollHeight;
}

function appendThreadMessages(fresh) {
  const box = ctx.root?.querySelector('#support-thread-messages');
  if (!box) return;
  const stick = box.scrollHeight - box.scrollTop - box.clientHeight < 60;
  for (const message of fresh) {
    if (ctx.threadMessages.some((m) => m.id === message.id)) continue;
    ctx.threadMessages.push(message);
    ctx.threadLastId = Math.max(ctx.threadLastId, message.id || 0);
    const day = fmtDate(message.createdAt);
    if (day !== ctx.threadLastDay) {
      const sep = h('div', { class: 'support-day' });
      sep.textContent = day;
      box.append(sep);
      ctx.threadLastDay = day;
    }
    box.append(threadBubble(message));
  }
  if (stick) box.scrollTop = box.scrollHeight;
}

function renderThreads() {
  const box = ctx.root?.querySelector('#support-threads');
  if (!box) return;
  if (!ctx.threads.length) {
    box.innerHTML = `<p class="empty">${esc(t('admin.noThreads'))}</p>`;
    return;
  }
  box.replaceChildren(...ctx.threads.map((thread) => {
    const btn = h('button', {
      class: 'thread-item' + (thread.userId === ctx.selectedThreadId ? ' on' : ''),
      type: 'button',
      onclick: () => selectThread(thread.userId)
    });
    const avatarSlot = h('span', { class: 'thread-avatar' });
    if (thread.user?.id) {
      avatarSlot.append(avatarElement(thread.user, (e) => { e.stopPropagation(); ctx.openInspector?.(thread.user.id); }));
    }
    const main = h('span', null);
    main.append(h('b', null, thread.user?.name || String(thread.userId)), h('br'));
    main.append(document.createTextNode(thread.lastMessage?.text || ''));
    btn.append(avatarSlot, main);
    if (thread.unreadCount > 0) btn.append(h('span', { class: 'thread-unread' }, String(thread.unreadCount)));
    return btn;
  }));
}

async function reloadThreads() {
  try {
    ctx.threads = await api('/admin/support/threads');
    if (!ctx.mounted) return;
    renderThreads();
  } catch (err) { /* список обновится при следующем опросе */ }
}

function scheduleSupportPoll() {
  clearTimeout(ctx.supportTimer);
  const base = 4000;
  const delay = document.hidden ? 5000 : (ctx.supportFailures ? Math.min(30000, base * Math.pow(2, ctx.supportFailures - 1)) : base);
  ctx.supportTimer = setTimeout(pollSupport, delay);
}

async function pollSupport() {
  if (!ctx.mounted || document.hidden || ctx.activeTab !== 'support') {
    if (ctx.mounted && ctx.activeTab === 'support') scheduleSupportPoll();
    return;
  }
  try {
    if (ctx.selectedThreadId) {
      const data = await api(`/admin/support/threads/${ctx.selectedThreadId}/messages?after=${ctx.threadLastId}`);
      if (ctx.mounted) appendThreadMessages(data.items || []);
    }
    ctx.supportFailures = 0;
    ctx.supportPollCount += 1;
    if (ctx.supportPollCount % 4 === 0) await reloadThreads();
  } catch (e) {
    ctx.supportFailures += 1;
  }
  if (ctx.mounted && ctx.activeTab === 'support') scheduleSupportPoll();
}

async function selectThread(userId) {
  ctx.selectedThreadId = userId;
  ctx.threadMessages = [];
  ctx.threadLastId = 0;
  ctx.threadLastDay = '';
  renderThreads();
  const box = ctx.root.querySelector('#support-thread-messages');
  if (box) box.replaceChildren();
  const title = ctx.root.querySelector('#support-thread-title');
  const thread = ctx.threads.find((x) => x.userId === userId);
  if (title) title.textContent = thread?.user?.name || String(userId);
  try {
    const data = await api(`/admin/support/threads/${userId}/messages?after=0`);
    if (!ctx.mounted || ctx.selectedThreadId !== userId) return;
    appendThreadMessages(data.items || []);
    drawThread();
    reloadThreads();
  } catch (err) {
    if (ctx.mounted) toastError(err);
  }
  scheduleSupportPoll();
}

function panelHTML() {
  return `
    <div class="support-inbox">
      <div id="support-threads">${skeletonRows(3)}</div>
      <div>
        <h2 id="support-thread-title">${esc(t('support.title'))}</h2>
        <div class="support-messages support-thread-box" id="support-thread-messages"></div>
        <form id="support-reply-form" class="support-form">
          <div class="support-form-row">
            <textarea id="support-reply-text" rows="2" maxlength="1000" placeholder="${esc(t('support.placeholder'))}" aria-label="${esc(t('support.placeholder'))}"></textarea>
            <button class="btn sm" type="submit">${esc(t('auth.send'))}</button>
          </div>
        </form>
      </div>
    </div>`;
}

function bindEvents() {
  const root = ctx.root;
  root.querySelector('#support-reply-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!ctx.selectedThreadId) return;
    const textarea = root.querySelector('#support-reply-text');
    const text = textarea.value.trim();
    if (!text) return;
    try {
      const saved = await api(`/admin/support/threads/${ctx.selectedThreadId}/messages`, 'POST', { text });
      textarea.value = '';
      appendThreadMessages([saved]);
      reloadThreads();
    } catch (err) { toastError(err); }
  });
}

export { reloadThreads, scheduleSupportPoll, selectThread, panelHTML, bindEvents };
