import { api, toastError } from '../../core/api.js';
import { t } from '../../core/i18n.js';
import { esc, h } from '../../core/dom.js';
import { skeletonText } from '../../ui/skeleton.js';
import { createChart } from '../../ui/chart.js';
import { kpiCard } from '../../ui/kpiCard.js';
import { ctx, moneyOf, fmtDate, fmtTime } from './shared.js';

async function loadStats() {
  try {
    const data = await api('/admin/stats');
    if (!ctx.mounted) return;
    const c = data.counts;
    const box = ctx.root.querySelector('#admin-stats');
    if (!box) return;
    box.replaceChildren();
    const cards = h('div', { class: 'admin-stats-cards' },
      kpiCard({ label: t('admin.users'), value: c.users }),
      kpiCard({ label: t('role.seller'), value: c.sellers }),
      kpiCard({ label: t('seller.statsProducts'), value: c.products }),
      kpiCard({ label: t('nav.orders'), value: c.orders }),
      kpiCard({ label: t('admin.revenueMonth'), value: moneyOf(c.revenueMonth), trendPct: data.trend?.revenuePct })
    );
    const byDate = new Map((data.daily || []).map((d) => [d.date, d]));
    const chartData = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      chartData.push({ label: key, value: byDate.get(key)?.orders || 0 });
    }
    box.append(
      cards,
      h('h3', null, t('admin.ordersChart')),
      h('div', { class: 'admin-chart' }, createChart({ data: chartData, label: t('admin.ordersChart') }))
    );
  } catch (err) {
    if (ctx.mounted) toastError(err);
  }
}

async function loadAudit() {
  try {
    const rows = await api('/admin/audit?limit=50');
    if (!ctx.mounted) return;
    const box = ctx.root.querySelector('#admin-audit');
    if (!box) return;
    box.innerHTML = rows.length
      ? rows.map((a) => `<div class="item"><div><b>${esc(a.action)}</b> <small>${esc(a.target)}</small><br><small>${esc(a.adminName || '')} · ${esc(fmtDate(a.created_at))} ${esc(fmtTime(a.created_at))}</small></div></div>`).join('')
      : `<p class="empty">${esc(t('admin.noThreads'))}</p>`;
  } catch (err) {
    if (ctx.mounted) toastError(err);
  }
}

function panelHTML() {
  return `
    <div id="admin-stats">${skeletonText()}</div>
    <div class="row">
      <input id="admin-users-q" type="search" placeholder="${esc(t('admin.search'))}" aria-label="${esc(t('admin.search'))}">
      <select id="admin-users-role" aria-label="${esc(t('acc.role'))}">
        <option value="">${esc(t('admin.allRoles'))}</option>
        <option value="admin">${esc(t('role.admin'))}</option>
        <option value="customer">${esc(t('role.customer'))}</option>
        <option value="seller">${esc(t('role.seller'))}</option>
      </select>
    </div>
    <div id="admin-users">${skeletonText()}</div>
    <div id="admin-users-pagination"></div>
    <h2 class="admin-audit-title">${esc(t('admin.audit'))}</h2>
    <div id="admin-audit">${skeletonText()}</div>`;
}

export { loadStats, loadAudit, panelHTML };
