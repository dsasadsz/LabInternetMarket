// Хеш-роутер: маршруты с параметрами и query, защита маршрутов через beforeEach, фокус на заголовок страницы

function parseHash() {
  const raw = window.location.hash.replace(/^#/, '') || '/';
  const [pathname, search = ''] = raw.split('?', 2);
  const path = pathname.length > 1 ? pathname.replace(/\/$/, '') : pathname;
  return {
    path: path || '/',
    query: Object.fromEntries(new URLSearchParams(search)),
    params: {}
  };
}

function matchRoute(routes, path) {
  const segments = path.split('/').filter(Boolean);
  for (const route of routes) {
    const pattern = route.pattern.split('/').filter(Boolean);
    if (pattern.length !== segments.length) continue;
    const params = {};
    let ok = true;
    pattern.forEach((seg, i) => {
      if (seg.startsWith(':')) params[seg.slice(1)] = decodeURIComponent(segments[i]);
      else if (seg !== segments[i]) ok = false;
    });
    if (ok) return { route, params };
  }
  return null;
}

let activeRouter = null;

function navigate(path) {
  const target = '#' + path;
  if (window.location.hash === target) {
    activeRouter?.render();
  } else {
    window.location.hash = target;
  }
}

function createRouter({ container, routes, beforeEach, onGuardError, onNotFound, onError, onFirstRender, onAfterRender }) {
  let current = null;
  let firstDone = false;

  function focusHeading() {
    const heading = container.querySelector('h1, h2');
    if (heading) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
  }

  async function render() {
    const { path, query } = parseHash();
    const found = matchRoute(routes, path);

    if (current?.route.unmount) {
      try { current.route.unmount(); } catch (e) { /* страница уже снята */ }
    }
    current = null;
    container.replaceChildren();
    window.scrollTo(0, 0);

    let redirected = false;
    try {
      if (!found) {
        onNotFound?.(path);
        focusHeading();
        return;
      }
      const ctx = { path, params: found.params, query, route: found.route };
      const guard = beforeEach ? await beforeEach(found.route, ctx) : true;
      if (typeof guard === 'string') {
        redirected = true;
        window.location.hash = '#' + guard;
        return;
      }
      if (typeof guard === 'number') {
        current = ctx;
        onGuardError?.(guard, ctx);
        focusHeading();
        return;
      }
      current = ctx;
      await found.route.mount(container, ctx);
      focusHeading();
      onAfterRender?.(ctx);
    } catch (e) {
      current = found ? { path, params: found.params, query, route: found.route } : null;
      onError?.(e, { path, query });
      focusHeading();
    } finally {
      if (!firstDone && !redirected) {
        firstDone = true;
        onFirstRender?.();
      }
    }
  }

  const router = {
    render,
    parseHash,
    get current() { return current; }
  };
  activeRouter = router;
  window.addEventListener('hashchange', render);
  return router;
}

export { createRouter, navigate, parseHash };
