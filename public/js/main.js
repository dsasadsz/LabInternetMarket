import { createRouter } from './core/router.js';
import { state } from './core/state.js';
import { applyI18n, t } from './core/i18n.js';
import { onPendingChange } from './core/api.js';
import { mountHeader } from './ui/header.js';
import { renderErrorView } from './ui/errorView.js';
import * as catalogPage from './pages/catalog.js';
import * as ordersPage from './pages/orders.js';
import * as adminPage from './pages/admin/index.js';
import * as accountPage from './pages/account.js';
import * as loginPage from './pages/login.js';
import * as errorsPage from './pages/errors.js';
import * as sellerPage from './pages/seller.js';
import * as productPage from './pages/product.js';
import * as userPage from './pages/user.js';
import * as cartPage from './pages/cart.js';
import * as favoritesPage from './pages/favorites.js';
import * as homePage from './pages/home.js';
import * as comparePage from './pages/compare.js';
import * as checkoutPage from './pages/checkout.js';
import * as settingsPage from './pages/settings.js';
import * as staticPage from './pages/static.js';
import { mountFooter } from './ui/footer.js';
import { maybeStartTour } from './ui/tour.js';
import { refreshFavorites } from './core/favorites.js';
import { initCompare } from './core/compare.js';
import { mountSupportWidget } from './widgets/support.js';
import { refreshCartCount } from './core/cart.js';

const app = document.getElementById('app');
const progress = document.getElementById('progress');
const slowBanner = document.getElementById('slow-banner');
const offlineBanner = document.getElementById('offline-banner');
let slowDismissed = false;

function isSlowConnection() {
  const conn = navigator.connection;
  return Boolean(conn && (conn.effectiveType === '2g' || conn.effectiveType === 'slow-2g' || conn.saveData));
}

function updateSlowBanner(slowCount) {
  const show = !slowDismissed && (slowCount > 0 || isSlowConnection());
  if (slowBanner) slowBanner.hidden = !show;
}

function updateOfflineBanner() {
  if (offlineBanner) offlineBanner.hidden = navigator.onLine;
}

function removeSplash() {
  const splash = document.getElementById('splash');
  if (!splash) return;
  splash.classList.add('done');
  setTimeout(() => splash.remove(), 450);
}

const routes = [
  { pattern: '/', mount: homePage.mount, unmount: homePage.unmount },
  { pattern: '/catalog', mount: catalogPage.mount, unmount: catalogPage.unmount },
  { pattern: '/orders', mount: ordersPage.mount, unmount: ordersPage.unmount, requiresAuth: true },
  { pattern: '/account', mount: accountPage.mount, unmount: accountPage.unmount, requiresAuth: true },
  { pattern: '/login', mount: loginPage.mount, unmount: loginPage.unmount, guestOnly: true },
  { pattern: '/register', mount: loginPage.mount, unmount: loginPage.unmount, guestOnly: true },
  { pattern: '/admin/customers', mount: adminPage.mount, unmount: adminPage.unmount, requiresAdmin: true },
  { pattern: '/admin/users', mount: adminPage.mount, unmount: adminPage.unmount, requiresAdmin: true },
  { pattern: '/admin/orders', mount: adminPage.mount, unmount: adminPage.unmount, requiresAdmin: true },
  { pattern: '/admin/support', mount: adminPage.mount, unmount: adminPage.unmount, requiresAdmin: true },
  { pattern: '/admin/products', mount: adminPage.mount, unmount: adminPage.unmount, requiresAdmin: true },
  { pattern: '/admin/returns', mount: adminPage.mount, unmount: adminPage.unmount, requiresAdmin: true },
  { pattern: '/admin/payouts', mount: adminPage.mount, unmount: adminPage.unmount, requiresAdmin: true },
  { pattern: '/admin/verification', mount: adminPage.mount, unmount: adminPage.unmount, requiresAdmin: true },
  { pattern: '/cart', mount: cartPage.mount, unmount: cartPage.unmount },
  { pattern: '/checkout', mount: checkoutPage.mount, unmount: checkoutPage.unmount, requiresAuth: true },
  { pattern: '/compare', mount: comparePage.mount, unmount: comparePage.unmount },
  { pattern: '/settings', mount: settingsPage.mount, unmount: settingsPage.unmount, requiresAuth: true },
  { pattern: '/addresses', mount: accountPage.mount, unmount: accountPage.unmount, requiresAuth: true },
  { pattern: '/favorites', mount: favoritesPage.mount, unmount: favoritesPage.unmount },
  { pattern: '/seller', mount: sellerPage.mount, unmount: sellerPage.unmount, requiresSeller: true },
  { pattern: '/product/:id', mount: productPage.mount, unmount: productPage.unmount },
  { pattern: '/user/:id', mount: userPage.mount, unmount: userPage.unmount },
  { pattern: '/errors', mount: errorsPage.mount, unmount: errorsPage.unmount },
  { pattern: '/about', mount: staticPage.mount, unmount: staticPage.unmount },
  { pattern: '/delivery', mount: staticPage.mount, unmount: staticPage.unmount },
  { pattern: '/contacts', mount: staticPage.mount, unmount: staticPage.unmount },
  { pattern: '/faq', mount: staticPage.mount, unmount: staticPage.unmount },
  { pattern: '/sellers', mount: staticPage.mount, unmount: staticPage.unmount },
  { pattern: '/privacy', mount: staticPage.mount, unmount: staticPage.unmount },
  { pattern: '/terms', mount: staticPage.mount, unmount: staticPage.unmount }
];

const ROUTE_TITLE_KEYS = {
  '/': 'home.heroTitle',
  '/catalog': 'nav.catalog',
  '/cart': 'nav.cart',
  '/checkout': 'checkout.title',
  '/compare': 'compare.title',
  '/orders': 'ord.title',
  '/account': 'acc.title',
  '/addresses': 'cabinet.addresses',
  '/settings': 'cabinet.settings',
  '/favorites': 'favorites.title',
  '/login': 'acc.login',
  '/register': 'acc.register',
  '/seller': 'nav.seller',
  '/admin/users': 'nav.admin',
  '/admin/orders': 'nav.admin',
  '/admin/support': 'nav.admin',
  '/admin/products': 'nav.admin',
  '/admin/customers': 'nav.admin',
  '/admin/returns': 'nav.admin',
  '/admin/payouts': 'nav.admin',
  '/admin/verification': 'nav.admin',
  '/errors': 'nav.api'
};

const router = createRouter({
  container: app,
  routes,
  beforeEach: (route) => {
    if (route.guestOnly && state.token) return '/account';
    if ((route.requiresAuth || route.requiresAdmin || route.requiresSeller) && !state.token) return 401;
    if (route.requiresAdmin && state.user?.role !== 'admin') return 403;
    if (route.requiresSeller && !['seller', 'admin'].includes(state.user?.role)) return 403;
    return true;
  },
  onGuardError: (status) => {
    renderErrorView(app, { status, onRetry: status === 503 ? () => router.render() : undefined });
  },
  onNotFound: () => {
    renderErrorView(app, { status: 404 });
  },
  onError: () => {
    renderErrorView(app, { status: 500, onRetry: () => router.render() });
  },
  onFirstRender: () => {
    removeSplash();
    maybeStartTour();
  },
  onAfterRender: (ctx) => {
    const path = ctx.path || '/';
    const staticKey = path.split('/').filter(Boolean)[0];
    let titleKey = ROUTE_TITLE_KEYS[path];
    if (!titleKey && ['about', 'delivery', 'contacts', 'faq', 'sellers', 'privacy', 'terms'].includes(staticKey)) {
      titleKey = 'static.' + staticKey + '.title';
    }
    if (titleKey) document.title = t(titleKey) + ' — ' + t('brand');
    const meta = document.querySelector('meta[name="description"]');
    if (meta) meta.setAttribute('content', t('tagline'));
  }
});

mountHeader(document.getElementById('site-header'), {
  onLanguageChange: () => {
    applyI18n();
    router.render();
  }
});

onPendingChange((pending, slowCount) => {
  if (progress) {
    progress.classList.toggle('on', pending > 0);
    progress.setAttribute('aria-valuenow', pending > 0 ? '50' : '0');
  }
  updateSlowBanner(slowCount);
});

slowBanner?.querySelector('[data-retry]')?.addEventListener('click', () => router.render());
slowBanner?.querySelector('[data-dismiss]')?.addEventListener('click', () => { slowDismissed = true; updateSlowBanner(0); });
offlineBanner?.querySelector('[data-retry]')?.addEventListener('click', () => router.render());
window.addEventListener('online', updateOfflineBanner);
window.addEventListener('offline', updateOfflineBanner);

mountSupportWidget(document.getElementById('support-widget'));
mountFooter(document.getElementById('site-footer'));
initCompare();
refreshCartCount();
refreshFavorites();
applyI18n();
updateSlowBanner(0);
updateOfflineBanner();
router.render();
