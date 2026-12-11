import { getLang, LOCALES } from '../../core/i18n.js';

// Общее состояние панели администратора: модули вкладок работают через этот объект, а не через замыкания одного файла
const ctx = {
  mounted: false,
  root: null,
  activeTab: 'users',
  loaded: {},
  usersPage: 1,
  usersQ: '',
  usersRole: '',
  ordersPage: 1,
  ordersStatus: '',
  ordersQ: '',
  productsPage: 1,
  productsQ: '',
  productsStatus: '',
  customersPage: 1,
  editingCouponId: null,
  threads: [],
  selectedThreadId: null,
  threadMessages: [],
  threadLastId: 0,
  threadLastDay: '',
  supportTimer: null,
  supportFailures: 0,
  supportPollCount: 0,
  searchTimers: {},
  adminProductsItems: [],
  switchTab: null,
  openInspector: null,
  selectThread: null
};

function moneyOf(n) {
  return new Intl.NumberFormat({ ru: 'ru-RU', kk: 'kk-KZ', en: 'en-US' }[getLang()], { maximumFractionDigits: 0 }).format(Number(n) || 0) + ' ₸';
}

function fmtDate(iso) {
  if (!iso) return '—';
  return new Intl.DateTimeFormat(LOCALES[getLang()], { dateStyle: 'medium' }).format(new Date(iso));
}

function fmtTime(iso) {
  return new Intl.DateTimeFormat(LOCALES[getLang()], { hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
}

function debounce(key, fn, ms = 300) {
  clearTimeout(ctx.searchTimers[key]);
  ctx.searchTimers[key] = setTimeout(fn, ms);
}

export { ctx, moneyOf, fmtDate, fmtTime, debounce };
