import { t } from '../../core/i18n.js';
import { esc, h } from '../../core/dom.js';
import { icon } from '../../ui/icons.js';
import { ctx } from './shared.js';
import * as dashboard from './dashboard.js';
import * as users from './users.js';
import * as orders from './orders.js';
import * as support from './support.js';
import * as products from './products.js';
import * as customers from './customers.js';
import * as returns from './returns.js';
import * as payouts from './payouts.js';
import * as verification from './verification.js';

const TABS = [
  { key: 'users', labelKey: 'admin.users', module: users, panel: () => dashboard.panelHTML(), load: () => { dashboard.loadStats(); users.loadUsers(); dashboard.loadAudit(); } },
  { key: 'orders', labelKey: 'nav.orders', module: orders, panel: () => orders.panelHTML(), load: () => orders.loadAdminOrders() },
  { key: 'support', labelKey: 'support.title', module: support, panel: () => support.panelHTML(), load: () => { support.reloadThreads(); support.scheduleSupportPoll(); } },
  { key: 'products', labelKey: 'seller.statsProducts', module: products, panel: () => products.panelHTML(), load: () => products.loadAdminProducts() },
  { key: 'customers', labelKey: 'nav.customers', module: customers, panel: () => customers.panelHTML(), load: () => customers.loadCustomersTab() },
  { key: 'returns', labelKey: 'returns.title', module: returns, panel: () => returns.panelHTML(), load: () => returns.loadReturns() },
  { key: 'payouts', labelKey: 'payout.tab', module: payouts, panel: () => payouts.panelHTML(), load: () => payouts.loadPayouts() },
  { key: 'verification', labelKey: 'verification.tab', module: verification, panel: () => verification.panelHTML(), load: () => verification.loadVerifications() }
];

function switchTab(tab) {
  ctx.activeTab = tab;
  ctx.root.querySelectorAll('[data-atab]').forEach((btn) => {
    const on = btn.dataset.atab === tab;
    btn.classList.toggle('on', on);
    btn.setAttribute('aria-selected', String(on));
  });
  for (const entry of TABS) {
    const panel = ctx.root.querySelector(`#admin-panel-${entry.key}`);
    if (panel) panel.hidden = entry.key !== tab;
  }
  if (!ctx.loaded[tab]) {
    ctx.loaded[tab] = true;
    TABS.find((entry) => entry.key === tab)?.load();
  } else if (tab === 'support') {
    support.scheduleSupportPoll();
  }
}

function mount(container, mountCtx = {}) {
  ctx.mounted = true;
  ctx.root = container;
  ctx.loaded = {};
  ctx.usersPage = 1;
  ctx.usersQ = '';
  ctx.usersRole = '';
  ctx.ordersPage = 1;
  ctx.ordersStatus = '';
  ctx.ordersQ = '';
  ctx.productsPage = 1;
  ctx.productsQ = '';
  ctx.productsStatus = '';
  ctx.customersPage = 1;
  ctx.editingCouponId = null;
  ctx.threads = [];
  ctx.selectedThreadId = mountCtx.query?.userId ? Number(mountCtx.query.userId) : null;
  ctx.threadMessages = [];
  ctx.threadLastId = 0;
  ctx.threadLastDay = '';
  ctx.supportFailures = 0;
  ctx.supportPollCount = 0;
  ctx.switchTab = switchTab;
  ctx.openInspector = users.openInspector;
  ctx.selectThread = support.selectThread;

  const pathTab = String(mountCtx.path || '').split('/')[2] || 'users';
  ctx.activeTab = TABS.some((entry) => entry.key === pathTab) ? pathTab : 'users';

  const nav = h('nav', { class: 'admin-tabs', 'aria-label': t('nav.admin') });
  for (const entry of TABS) {
    const on = entry.key === ctx.activeTab;
    nav.append(h('button', {
      class: 'tab-btn' + (on ? ' on' : ''),
      type: 'button',
      role: 'tab',
      'aria-selected': String(on),
      dataset: { atab: entry.key }
    }, t(entry.labelKey)));
  }
  const errorsLink = h('a', { class: 'admin-errors-link', href: '#/errors' }, icon('settings'), h('span', null, t('nav.api')));
  nav.append(errorsLink);

  const panels = h('div', null);
  for (const entry of TABS) {
    const panel = h('div', { id: 'admin-panel-' + entry.key });
    panel.hidden = entry.key !== ctx.activeTab;
    panel.innerHTML = entry.panel();
    panels.append(panel);
  }

  container.innerHTML = `
    <div class="wrap page-main">
      <section class="panel">
        <h1>${esc(t('nav.admin'))}</h1>
        <div class="admin-layout">
          <div id="admin-nav-slot"></div>
          <div id="admin-panels-slot"></div>
        </div>
      </section>
    </div>`;
  container.querySelector('#admin-nav-slot')?.replaceChildren(nav);
  container.querySelector('#admin-panels-slot')?.replaceChildren(panels);

  container.querySelectorAll('[data-atab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      window.history.replaceState(null, '', '#/admin/' + btn.dataset.atab);
      switchTab(btn.dataset.atab);
    });
  });
  for (const entry of TABS) entry.module.bindEvents?.();

  switchTab(ctx.activeTab);
  if (ctx.activeTab === 'support' && ctx.selectedThreadId) {
    support.reloadThreads().then(() => support.selectThread(ctx.selectedThreadId));
  }
}

function unmount() {
  ctx.mounted = false;
  ctx.root = null;
  clearTimeout(ctx.supportTimer);
  Object.values(ctx.searchTimers).forEach((id) => clearTimeout(id));
}

export { mount, unmount };
