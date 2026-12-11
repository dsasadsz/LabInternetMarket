import { h } from '../core/dom.js';
import { t } from '../core/i18n.js';

// Карточка показателя с трендом к прошлой неделе
function kpiCard({ label, value, trendPct = null }) {
  const trend = h('span', { class: 'kpi-trend' });
  if (trendPct === null || trendPct === undefined) {
    trend.textContent = t('analytics.noTrend');
  } else {
    const arrow = trendPct > 0 ? '▲' : trendPct < 0 ? '▼' : '—';
    trend.classList.add(trendPct >= 0 ? 'up' : 'down');
    trend.textContent = arrow + ' ' + t('analytics.vsPrevWeek', { pct: (trendPct > 0 ? '+' : '') + trendPct });
  }
  return h('div', { class: 'kpi-card' },
    h('b', { class: 'kpi-value' }, String(value)),
    h('span', { class: 'kpi-label' }, label),
    trend
  );
}

export { kpiCard };
