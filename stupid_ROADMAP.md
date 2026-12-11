# Technomarket (shop-lab) — Merged Roadmap

This document merges two sources into one task list:

- **[D]** the UI/UX review ("why the site looks like a lab project") and
- **[F]** the feature ideas (quick wins, marketplace, security, scale).

Overlapping ideas were merged into a single task (see [Merge notes](#merge-notes)). Every task lists the **files to touch**, so you can pick a task and start working.

Size: **S** ≈ up to 1 day, **M** ≈ 2–3 days, **L** ≈ 4+ days.

---

## 0. Project snapshot (what you already have)

| Area | Where | Notes |
|---|---|---|
| Entry point | `server.js` | helmet strict CSP, CORS, rate limits, route mounting, one error handler |
| Products (MongoDB, Mongoose) | `src/models/product.js`, `src/routes/products.js`, `src/seed.js` | multilingual `name`/`description` (kk/ru/en), `price`, `oldPrice`, `brand`, `specs`, denormalized `ratingAvg`/`ratingCount`, `stock`, `category`, `images`, `sellerId`, `status` |
| Orders / cart / audit (MySQL, `shop_mysql`) | `src/db/mysql.js`, `src/routes/orders.js`, `src/routes/cart.js`, `src/services/audit.js` | tables `orders`, `order_items`, `cart_items`, `audit_log`; `orders.status` ENUM is `new/paid/shipped` |
| Users, reviews, coupons, support (MySQL via Sequelize, `shop_seq`) | `src/db/sequelize.js`, `src/routes/auth.js`, `customers.js`, `support.js`, `admin.js` | JWT auth, roles `admin/customer/seller`, claims cache in `src/middleware.js` |
| Login providers registry | `src/auth/providers/index.js` | pattern to reuse for payment providers |
| Server messages (kk/ru/en) | `src/messages.js` | every new error key goes here |
| Uploads | `src/upload.js` | multer + magic bytes + sharp → webp, served from public `/uploads` |
| Frontend (vanilla ES modules, hash router) | `public/index.html`, `public/js/main.js` (route table) | `core/` (api, state, router, i18n, theme, dom, toast, cart), `ui/` (header, modal, skeleton, stars, avatar, pagination, errorView), `pages/`, `widgets/support.js` |
| Styles | `public/css/tokens.css`, `base.css`, `components.css`, `splash.css` | CSS variables, light/dark |
| UI dictionary | `public/js/core/i18n.js` + `scripts/check-i18n.js` | kk/ru/en, checked by `npm run check:i18n` |
| Tests | `scripts/test-api.js`, `scripts/test-features.js` | run against a live server, `NODE_ENV=test` skips rate limits |
| Docs | `README.md`, `docs/PROGRESS.md`, `docs/database.mmd`, `docs/architecture.mmd`, `docs/postman_collection.json` | update when schema/API changes |

### Constraints you must respect in every task

1. **Strict CSP** (`server.js`): `script-src 'self'`, `style-src 'self'`, `img-src 'self' data: blob:`, `connect-src 'self'`.
   - No CDN scripts/fonts/icons (Lucide, Chart.js, Stripe.js from CDN will be blocked) → copy assets into `public/`.
   - No inline `<script>`, `<style>`, or `style="..."` in HTML strings. Set positions from JS via `el.style.left = ...` / `el.style.setProperty(...)`, or use CSS classes.
2. **Three languages.** Every visible string needs kk/ru/en keys in `public/js/core/i18n.js`; every server error needs a key in `src/messages.js`. Run `npm run check:i18n`.
3. **Two databases, no cross-DB transaction in code today.** Stock lives in Mongo, orders in MySQL. Any "cancel / reserve / checkout" logic must be ordered so a crash leaves a recoverable state (conditional `UPDATE ... WHERE status = ...` first, then `$inc` stock).
4. **Schema changes.** Sequelize uses `sync({ alter: true })` outside production; MySQL tables in `src/db/mysql.js` use `CREATE TABLE IF NOT EXISTS`, which **does not alter existing tables**. For every new column / ENUM value add an idempotent `ALTER TABLE` check in `init()`.
5. **`/uploads` is public static.** Never store private files (seller documents) there.
6. **Seed only runs on an empty catalog** (`seedProducts`). New seed data will not appear in an existing database until you drop the Mongo volume or add an upsert.
7. **Tests must keep passing.** Security features (2FA, lockout) must not break `test:api` / `test:features` (admin logs in with a password; 2FA must be opt-in, lockout threshold must not trigger in tests).

---

## 1. Task index

| ID | Task | Source | Size | Depends on |
|---|---|---|---|---|
| **T0** | Housekeeping + Docker app service (done) | F | S | — |
| **T1** | Design system foundation (tokens, icons, states) (done) | D | M | — |
| **T2** | Catalog data model: `specs`, `brand`, `oldPrice`, denormalized rating (done) | D+F | M | — |
| **T3** | Seed data with real photos and specs (done) | D | S | T2 |
| **T4** | Product filters + facets API + filter sidebar (done) | D+F | M | T2 |
| **T5** | Product card redesign + grid/list + active filter chips (done) | D | M | T1, T2 |
| **T6** | Favorites (wishlist) + recently viewed (done) | D+F | M | T1 |
| **T7** | Header redesign + global search with autocomplete (done) | D+F | M | T1 |
| **T8** | Home page + catalog moves to `#/catalog` (done) | D | M | T1, T4, T5 |
| **T9** | Product page redesign (tabs, sticky buy box, breadcrumbs) (done) | D | M | T2, T5 |
| **T10** | Product comparison (done) | F | M | T2, T5 |
| **T11** | Recommendations ("bought together", "similar") (done) | D+F | S | T2, T9 |
| **T12** | Product Q&A (done) | F | M | T9 |
| **T13** | Order status machine, timeline, buyer cancel + stock return (done) | D+F | M | — |
| **T14** | Coupon rules + fix "coupon after commit" (done) | F | M | — |
| **T15** | Payment abstraction (`demo`, then Kaspi/Stripe test) + idempotency + webhooks (done) | F | L | T13 |
| **T16** | Checkout flow redesign (steps, order summary, success page) (done) | D | M | T13, T14, T15 |
| **T17** | Stock reservation with TTL (done) | F | M | T13 |
| **T18** | Cabinet layout (shared sidebar) + settings page (appearance moved here) (done) | D | M | T1, T6 |
| **T19** | Seller analytics + shared chart component + KPI cards (done) | D+F | M | T1 |
| **T20** | Admin panel split into modules + table polish (done) | D | M | T19 |
| **T21** | Returns and disputes (done) | F | L | T13 |
| **T22** | Seller payouts: commission, ledger, CSV report (done) | F | L | T13, T15 |
| **T23** | Seller verification + "Verified seller" badge (done) | F | M | T18 |
| **T24** | Login lockout after N failed attempts (done) | F | S | — |
| **T25** | 2FA (TOTP) for admin (done) | F | M | T18 |
| **T26** | Footer + static pages (About, Delivery, Contacts, FAQ) (done) | D | M | T1 |
| **T27** | Polish: empty states, toasts, skeletons, mobile nav, support quick questions, SEO (done) | D | M | T1 |
| **T28** | **First-visit onboarding tour** (dark overlay + arrows) (done) | D (new) | M | T7, T8 (do last) |

---

## 2. Tasks

### T0-T8 — completed

T0-T8 are done. What was built and verified is recorded in `shop-lab/docs/PROGRESS.md` (Roadmap T0-T8 line). T9-T18 are also done; their completion lines are recorded in the same file (Roadmap T9-T18 entries). T19-T27 are also done (Roadmap T19-T27 entries), and T28 closes the roadmap. Contracts reused by later tasks (Docker app service, design tokens/icons/reveal, `specs`/`brand`/`oldPrice` product fields with denormalized ratings, facets and filter params, favorites + recently viewed, header search/suggest endpoint, home page and `#/catalog` route) live in the code and in sections 0-1 above.

### T9 — Product page redesign  `M`

**Do**
- Gallery on the left; **sticky** buy box on the right (price, quantity, "Add to cart", delivery info).
- Tabs: Description / Specs (table from `specs`) / Reviews (and Q&A from T12).
- Breadcrumbs: Home › Phones › Product name.
- "Similar products" block (data from T11).
- Mobile sticky bottom bar with price + "Add to cart".

**Files**
- `public/js/pages/product.js`, `public/css/components.css`, `public/js/core/i18n.js`

---

### T10 — Product comparison  `M`

**Do**
- Compare button on card and product page; up to 4 products from the **same category**; stored in `localStorage` (guests and users alike).
- Compare page: table built from `specs` (rows = union of keys, highlight differences, "show only differences" toggle). Row labels come from i18n keys defined in T2.
- Uses the bulk `ids` endpoint from T6.

**Files**
- `public/js/core/compare.js` (new), `public/js/pages/compare.js` (new), `public/js/main.js` (route `#/compare`)
- `public/js/pages/catalog.js`, `public/js/pages/product.js`, `public/js/ui/header.js` (counter)
- `public/js/core/i18n.js`

---

### T11 — Recommendations  `S`

**Do**
- "Bought together": SQL self-join on `order_items` by `order_id` (index `idx_order_items_product` already exists), top N products that appear with this product.
- "Similar": same `category` + closest price + matching `specs`/`brand` (Mongo query, no ML).
- One endpoint: `GET /api/products/:id/related` → `{ together: [...], similar: [...] }`. Fall back to the same category when there is not enough order history.

**Files**
- `src/routes/products.js` (new route before `/:id`-style catch-alls), `src/db/mysql.js` (no schema change needed)
- `public/js/pages/product.js` (render blocks), `public/js/core/i18n.js`, `scripts/test-features.js`

---

### T12 — Product Q&A  `M`

**Do**
- Sequelize model `ProductQuestion` (`productId`, `userId`, `question`, `answer`, `answeredBy`, `answeredAt`, status). Buyer asks, the product's seller (or admin) answers; admin can delete.
- Endpoints: `GET /api/products/:id/questions`, `POST` (auth, rate-limited), `PUT /api/questions/:id/answer` (seller of that product / admin), `DELETE` (admin).
- Product page tab "Questions"; seller cabinet list "Unanswered questions" with a badge.

**Files**
- `src/db/sequelize.js` (model + associations), `src/routes/products.js` or new `src/routes/questions.js` + `server.js`
- `src/messages.js`, `public/js/pages/product.js`, `public/js/pages/seller.js`, `public/js/core/i18n.js`, `docs/database.mmd`

---

### T13 — Order status machine, timeline, buyer cancel  `M`

**Goal.** Statuses `new → paid → shipped → delivered`, plus `cancelled`; timeline in UI; buyer can cancel and stock is returned.

**Do**
- One place that defines allowed transitions: `src/services/orderStatus.js` (new). Use it from the admin status route, the new cancel route, and (later) payments and returns.
- DB: extend the ENUM (`ALTER TABLE orders MODIFY status ENUM('new','paid','shipped','delivered','cancelled')` as an idempotent migration in `init()`), add `order_status_history (order_id, status, actor_id, created_at)` to power the timeline.
- `POST /api/orders/:id/cancel` (owner, only while `new`/`paid`): conditional `UPDATE ... WHERE id=? AND status IN (...)` **first**, then `$inc` stock back for every item in Mongo; write history + audit. Idempotent: a second call must not return stock twice.
- Current admin route rejects any change after `shipped` (`conflict.shipped`) — update it to the state machine.
- UI: timeline component (created → paid → shipped → delivered; cancelled branch) on the orders page and the checkout success page; "Cancel order" button with confirm.

**Files**
- `src/db/mysql.js`, `src/services/orderStatus.js` (new), `src/routes/orders.js` (`PUT /:id/status`, new `POST /:id/cancel`), `src/routes/admin.js` (orders tab data)
- `src/messages.js` (`v.order.status`, new conflict keys)
- `public/js/pages/orders.js`, `public/js/pages/admin.js` (orders tab), `public/js/ui/timeline.js` (new), `public/css/components.css`, `public/js/core/i18n.js`
- `scripts/test-features.js` (cancel returns stock; double-cancel; cancel after shipped → 409)

---

### T14 — Coupon rules + fix "coupon after commit"  `M`

**Do**
- Rules: percent or fixed amount, minimum order total, start/end date, category restriction, total usage limit, per-user limit.
- Today the coupon is consumed **after** the MySQL commit (`src/routes/orders.js` ~line 143), so a crash can leave a reusable coupon (listed as a known leftover in `docs/PROGRESS.md`). Both databases are on the **same MySQL server**, so one connection/transaction can write `shop_seq.coupons`/`customerCoupons` and `shop_mysql.orders` together using qualified table names — consume the coupon inside the checkout transaction. (Alternative: move coupon tables into `shop_mysql`.)
- Add a `coupon_redemptions` table (`coupon_id`, `user_id`, `order_id`) for limits and history.
- Admin UI to create/edit coupons with rules (the old lab view in the admin "customers" tab only has code + discount).

**Files**
- `src/db/sequelize.js` (`Coupon` fields), `src/db/mysql.js` (`coupon_redemptions`)
- `src/routes/orders.js` (checkout transaction), `src/routes/cart.js` (`buildCart` coupon preview must apply the same rules), `src/routes/customers.js` (coupon routes) or new `src/routes/coupons.js`
- `public/js/pages/admin.js`, `public/js/pages/cart.js`, `src/messages.js`, `public/js/core/i18n.js`, `scripts/test-features.js`

---

### T15 — Payment abstraction + idempotency + webhooks  `L`

**Do**
- Registry like `src/auth/providers/index.js`: `src/payments/providers/index.js` with `{ id, mode, enabled, createPayment, verifyWebhook, parseEvent }`. Providers: `demo` first, later `kaspi` / `stripe` (test mode) behind env keys.
- Table `payments (id, order_id, provider, status, amount, idempotency_key UNIQUE, external_id, created_at)` and `payment_events (provider_event_id UNIQUE, payload, processed_at)` for webhook de-duplication.
- `POST /api/orders/:id/pay` requires an `Idempotency-Key` header; same key + same order returns the stored result, never a second charge.
- `POST /api/payments/webhook/:provider`: verify signature (HMAC). **This route needs the raw body** — mount it before `express.json()` or capture the raw buffer, otherwise the signature check fails.
- On success call the status service (T13): `new → paid`.
- `demo` provider: auto-success / simulated failure button for the defense.
- CSP: redirect-based hosted checkout works with the current policy; embedding Stripe.js would require changing `scriptSrc`/`connectSrc` in `server.js`.

**Files**
- `src/payments/providers/index.js`, `src/payments/providers/demo.js` (new), `src/routes/payments.js` (new), `server.js` (mount, raw body for webhook)
- `src/db/mysql.js`, `src/services/orderStatus.js`, `src/messages.js`, `.env.example` (provider keys)
- `public/js/pages/cart.js` (payment step, see T16), `public/js/core/api.js` (send `Idempotency-Key`)
- `docs/architecture.mmd`, `docs/database.mmd`, `docs/postman_collection.json`, `scripts/test-features.js` (double pay with same key; webhook replay)

---

### T16 — Checkout flow redesign  `M`

**Do**
- Steps with an indicator: Contacts → Delivery → Payment → Confirmation (replaces the "incomplete profile" modal).
- Right column "Your order": items, subtotal, coupon discount, delivery, total.
- Empty-cart state with illustration + "Go to catalog".
- Success page: order number, expected delivery date, timeline (T13).
- Payment step uses T15 (provider select, demo by default).

**Files**
- `public/js/pages/cart.js` (split into `pages/cart.js` + `pages/checkout.js`), `public/js/main.js` (route `#/checkout`)
- `public/js/pages/account.js` (shared address form), `public/js/core/dom.js` (phone mask reuse)
- `public/css/components.css`, `public/js/core/i18n.js`

---

### T17 — Stock reservation with TTL  `M`

**Do**
- When a logged-in user adds to cart, reserve the quantity for 15 minutes. Available = `stock − SUM(active reservations of other users)`.
- Simplest model: add `reserved_until` to `cart_items` (or a `reservations` table), refreshed on cart changes; a periodic cleanup job (or "lazy" expiry in queries).
- Checkout converts reservation → real stock decrement (the existing atomic `$gte` decrement stays as the final guard).
- UI: countdown "Reserved for 14:32" in the cart; clear message on expiry.
- Guest carts (localStorage) are not reserved; that is fine, state it in the README.

**Files**
- `src/db/mysql.js`, `src/routes/cart.js` (`buildCart`, `PUT` item), `src/routes/orders.js` (checkout), `src/routes/products.js` (available stock in `enrich`)
- `public/js/pages/cart.js`, `public/js/core/cart.js`, `src/messages.js`, `public/js/core/i18n.js`, `scripts/test-features.js` (two users, last item)

---

### T18 — Cabinet layout + settings page  `M`

**Do**
- Shared sidebar layout for the personal cabinet: Profile, Orders, Favorites, Addresses, Settings.
- Move the **Appearance popover** (mode, 8 accents, background presets, custom colors, reset) out of the header into a **Settings** page; header keeps only the light/dark toggle.
- Security block in settings: place for 2FA (T25) and seller verification entry (T23).

**Files**
- `public/js/pages/account.js` (split into sections), `public/js/pages/orders.js`, `public/js/pages/favorites.js`, `public/js/pages/settings.js` (new), `public/js/ui/cabinetLayout.js` (new)
- `public/js/ui/header.js` (remove popover code), `public/js/core/theme.js` (API stays the same)
- `public/js/main.js` (routes), `public/css/components.css`, `public/js/core/i18n.js`

---

### T19 — Seller analytics + chart component + KPI cards  `M`

**Do**
- `GET /api/my/stats`: sales per day, revenue, orders count, conversion (views → orders; needs a lightweight `viewCount` on product or a `product_views` counter), top products.
- Extract the inline-SVG chart from the admin dashboard into a reusable component with axis labels and tooltip; use it in seller and admin dashboards.
- KPI cards with trend ("+12% vs last week").

**Files**
- `src/routes/products.js` (`myRouter`: `/stats`), `src/routes/admin.js` (`/stats` trend fields), `src/db/mysql.js` (optional `product_views`)
- `public/js/ui/chart.js` (new), `public/js/ui/kpiCard.js` (new)
- `public/js/pages/seller.js`, `public/js/pages/admin.js`, `public/css/components.css`, `public/js/core/i18n.js`

---

### T20 — Admin panel split + table polish  `M`

**Do**
- `public/js/pages/admin.js` is one 38 KB file. Split by tab: `pages/admin/index.js` (tab router, exports `mount`/`unmount` so `main.js` stays unchanged), `dashboard.js`, `users.js`, `orders.js`, `support.js`, `products.js`, `customers.js`.
- Tables: sticky header, zebra rows, compact mode, empty states with icon.
- Show the "API errors" page link only to admins here (see T26).

**Files**
- `public/js/pages/admin.js` → `public/js/pages/admin/*.js`, `public/js/main.js` (import path)
- `public/js/ui/table.js` (new), `public/css/components.css`

---

### T21 — Returns and disputes  `L`

**Do**
- Tables `return_requests (order_item_id, buyer_id, reason, status, seller_decision, admin_decision, created_at)` and messages/notes.
- Flow: buyer files a request (only for `delivered` orders, within N days) → seller approves/rejects → if rejected, buyer can escalate → admin makes the final decision → on approve: stock returned, ledger entry reversed (T22).
- Pages: buyer "Return" button in orders, seller "Returns" tab, admin "Disputes" tab.

**Files**
- `src/db/mysql.js`, `src/routes/returns.js` (new), `server.js`, `src/services/orderStatus.js`, `src/services/audit.js` (new actions)
- `public/js/pages/orders.js`, `public/js/pages/seller.js`, `public/js/pages/admin/` (new `returns.js`), `src/messages.js`, `public/js/core/i18n.js`

---

### T22 — Commission, ledger, seller payouts, CSV  `L`

**Do**
- Table `ledger_entries (seller_id, order_id, order_item_id, type [sale|commission|refund|payout], amount, created_at)`; balance = sum of entries. Never edit rows; corrections are new rows.
- Commission rate from env/config (e.g. `COMMISSION_PERCENT`), applied when an order becomes `delivered` (or `paid`, choose and document it).
- Seller balance card + sales report with CSV export (`GET /api/my/sales.csv`); admin "Payouts" tab to record a payout.
- Reuse the existing `/api/my/sales` query (`src/routes/products.js`).

**Files**
- `src/db/mysql.js`, `src/services/ledger.js` (new), `src/services/orderStatus.js` (hook on status change), `src/routes/products.js` (`myRouter`), `src/routes/admin.js` (payouts)
- `public/js/pages/seller.js`, `public/js/pages/admin/` (payouts), `src/messages.js`, `public/js/core/i18n.js`, `docs/database.mmd`

---

### T23 — Seller verification  `M`

**Do**
- User fields `sellerVerified` (bool), table `seller_verifications (user_id, status, comment, created_at)` + document files.
- **Documents must NOT go to `/uploads`** (public static). Store outside the static root and serve only through an admin-only endpoint with auth.
- `src/upload.js` only accepts images (magic bytes + sharp); add a separate uploader for PDF/images with size/type checks.
- Flow: seller submits application → admin approves/rejects with a comment (audit log) → badge "Verified seller" on product card, product page, public profile.

**Files**
- `src/db/sequelize.js` (`User` field), `src/db/mysql.js`, `src/routes/verification.js` (new), `src/upload.js`, `src/routes/admin.js`, `src/services/audit.js`
- `public/js/pages/settings.js` (apply), `public/js/pages/admin/` (verification tab), `public/js/pages/user.js`, `public/js/pages/product.js`, `public/js/pages/catalog.js` (badge), `src/messages.js`, `public/js/core/i18n.js`

---

### T24 — Login lockout after N failed attempts  `S`

**Do**
- Add `failedLoginCount` and `lockedUntil` to `User`. On a wrong password increment; at N (e.g. 5) lock for 15 minutes; reset on success. Do the check **before** `bcrypt.compare` so a locked account gives no timing hints.
- The message shown to the user must include the contact address **admin@777.com**. Put it in an env var (e.g. `SUPPORT_EMAIL`, default `admin@777.com`) and pass it as a parameter into the `auth.locked` message in kk/ru/en. Do not hardcode it in several places.
- Choose one status code and document it (429 or 423 fits better than 401); add a key to the error table in README.
- Admin can unlock a user (admin users tab, written to audit log). Keep the existing per-IP limiter in `server.js`; per-account lock is a second layer.
- Beware: lockout allows someone to lock the **admin** account on purpose. Use a time-based lock (not permanent) and make sure tests don't trip it (skip or raise the threshold when `NODE_ENV=test`).
- Note: the seeded admin login is currently `admin@shop.kz` (`ADMIN_EMAIL` in `.env.example`); `admin@777.com` here is the contact address for the lock message, not a new account (change `ADMIN_EMAIL` only if you want them to match).

**Files**
- `src/routes/auth.js` (`POST /login`), `src/db/sequelize.js` (`User`), `src/messages.js`, `src/errors.js` (only if a new class is needed)
- `src/routes/admin.js` (unlock action), `src/services/audit.js` (`user.unlock`)
- `public/js/pages/login.js` (show the message), `public/js/pages/admin/users.js`, `public/js/core/i18n.js`, `.env.example`, `README.md`, `scripts/test-api.js`

---

### T25 — 2FA (TOTP) for admin  `M`

**Do**
- Opt-in (so the existing tests and the seeded admin still work). Fields on `User`: `totpSecret` (encrypted at rest with a key from env), `totpEnabled`, hashed recovery codes.
- Login becomes two-step for users with 2FA: password OK → short-lived "pending" token → `POST /api/login/2fa` with the 6-digit code → real JWT. The `auth` middleware must reject the pending token on normal routes.
- Setup page: show QR (generate on the server as a data URL — `img-src data:` is already allowed), confirm with a code, show recovery codes once.
- Libraries: `otplib` (TOTP) + `qrcode`.
- Count wrong codes toward the lockout from T24.

**Files**
- `src/routes/auth.js` (login, new `/login/2fa`, `/me/2fa/setup|enable|disable`), `src/middleware.js` (pending token handling), `src/db/sequelize.js`, `src/messages.js`
- `public/js/pages/login.js` (second step), `public/js/pages/settings.js` (security block), `public/js/core/api.js`, `public/js/core/i18n.js`, `package.json`, `.env.example`

---

### T26 — Footer + static pages  `M`

**Do**
- Four-column footer: About (contacts, address, hours) / For buyers (delivery, payment, returns, FAQ) / For sellers (how to start, rules) / newsletter + socials + payment icons; bottom line: © year, privacy, terms.
- Remove "API errors" and the disabled "API Docs" button from the public footer. Keep `#/errors` reachable by direct URL, and show the link only to admins.
- Pages: About, Delivery & payment, Contacts, FAQ (content in i18n, three languages). Optional newsletter: a `subscribers` table + `POST /api/subscribe`.
- Own favicon, Open Graph image, `<meta name="description">`.

**Files**
- `public/index.html` (footer markup removed, meta tags, favicon links), `public/js/ui/footer.js` (new), `public/js/pages/static.js` (new), `public/js/main.js` (routes)
- `public/img/favicon.*`, `public/img/og.png` (new), `public/css/components.css`, `public/js/core/i18n.js`
- optional: `src/routes/subscribe.js`, `src/db/mysql.js`

---

### T27 — Polish  `M`

**Do**
- Nice empty states (cart, orders, search without results) with illustration + hint.
- Toasts with an icon (`core/toast.js` is 15 lines; keep `textContent` only).
- Skeletons instead of spinners on every page.
- Dark theme: check photos on dark background (white matte behind product images should not glow).
- Mobile: bottom navigation (catalog, search, cart, profile); filters in a slide-in panel.
- Support widget: greeting + quick questions ("Where is my order?", "Returns").
- Per-route `document.title` (router hook), `meta description`.

**Files**
- `public/js/core/toast.js`, `public/js/ui/skeleton.js`, `public/js/ui/emptyState.js` (new), `public/js/widgets/support.js`, `public/js/core/router.js` (title hook), `public/js/ui/header.js` / `public/js/ui/bottomNav.js` (new)
- `public/css/components.css`, `public/js/core/i18n.js`

---

### T28 — First-visit onboarding tour (dark overlay + arrows)  `M`

**Goal.** On the very first visit the screen dims and a few arrows/tooltips explain what is what ("search", "cart", "favorites", "language", "theme", "support chat"...).

**Do**
- New module `public/js/ui/tour.js`: a step list `{ target: CSS selector, titleKey, textKey, placement }`; for each step it highlights the target and dims everything else, with a tooltip + arrow, "Next / Back / Skip", step dots.
  - Spotlight technique: one absolutely positioned "hole" element sized from `getBoundingClientRect()` with a huge `box-shadow` (or an SVG mask). **CSP:** set size/position from JS (`el.style.top = ...`), never via inline `style` attributes in HTML strings.
  - Recalculate on `resize`/`scroll`; if a target is missing or hidden (mobile layout), skip that step automatically.
  - Accessibility: `role="dialog"`, focus moves into the tooltip, `Esc` = skip, arrow keys = next/back, respect `prefers-reduced-motion`.
- Role-aware steps: guests see search/cart/favorites/language/theme/support/login; sellers additionally see "Seller cabinet"; admins see "Admin panel".
- Persistence: `localStorage` key like `tour.v1.done` (bump the version to re-show after big UI changes). Wrap storage in try/catch. Optionally also remember it per user after login.
- Trigger once, after the splash is removed and the header is mounted (use the router's `onFirstRender` in `main.js`), only on the home page, not on error/login pages, and not while a modal is open.
- "Take the tour again" link in the footer or Settings.
- **Do this task last**: its targets (header search, favorites, mini-cart, bottom nav) are created by T6, T7, T8, T27, so selectors should be written against the final markup. Use `data-tour="search"`-style attributes on those elements instead of fragile class selectors.

**Files**
- `public/js/ui/tour.js` (new), `public/css/tour.css` (new, add `<link>` in `public/index.html`) or a section in `public/css/components.css`
- `public/js/main.js` (start the tour), `public/js/ui/header.js` + `public/js/widgets/support.js` + footer/settings (add `data-tour` attributes, "restart tour" link)
- `public/js/core/i18n.js` (`tour.*` keys in kk/ru/en; run `npm run check:i18n`)

---

## 3. Suggested order

**Sprint 1 — foundation (visible result fast)**
T0 → T1 → T2 → T3 → T5 → T4

**Sprint 2 — storefront**
T6 → T7 → T8 → T9 → T10 → T11 → T26

**Sprint 3 — orders and money**
T13 → T14 → T15 → T16 → T17

**Sprint 4 — cabinets and security**
T18 → T19 → T20 → T24 → T25

**Sprint 5 — marketplace depth**
T12 → T21 → T22 → T23

**Final — polish and tour**
T27 → T28

If time is short, the strongest "defense" combination is: **T13 + T15 + T17 + T14** (orders, idempotent payments, reservation, atomic coupons — all show you understand races and consistency) plus **T1 + T5 + T8 + T9** (the visual change).

---

## 4. Merge notes

How overlapping ideas from the two sources were combined:

| Topic | In the UI review [D] | In the feature list [F] | Merged into |
|---|---|---|---|
| Favorites | heart on card | `favorites` table, recently viewed | **T6** (heart UI is in T5) |
| Search | global search with suggestions in header | autocomplete + query history | **T7** |
| Filters | sidebar: price, stock, rating, seller | price, brand, stock, rating, `specs` | **T4** (+ **T2** for data) |
| `specs` | specs table on product page | comparison + filters | **T2** (one field serves T4, T9, T10, T11) |
| Similar products | "Similar products" block | "Similar" and "Bought together" | **T11**, rendered in **T9** |
| Order timeline | order statuses as timeline | statuses + buyer cancel + stock return | **T13** (UI in T16) |
| Checkout | step-by-step, summary, success page | payment stub, coupons rules | **T14 + T15** (backend) → **T16** (UI) |
| Charts / KPI | better charts, tooltips, KPI trends | seller analytics | **T19** |
| Docker | — | Dockerfile + compose app | **T0** |
| Header theme popover | remove "developer tool" from header | — | **T18** (moved to Settings) |
| Onboarding tour | new request | — | **T28** |
| Login lockout contact address | — | admin@777.com in the message | **T24** |

Items from the UI review that are intentionally left small or optional: SEO (hash router is hard to index; only titles/meta in T27), Swagger (skipped earlier because of CSP, see `docs/PROGRESS.md`).

---

## 5. Per-task checklist (copy into each PR/commit)

- [ ] kk/ru/en keys added (`public/js/core/i18n.js`, `src/messages.js`), `npm run check:i18n` passes
- [ ] Idempotent DB migration added where a column / ENUM / table changed (`src/db/mysql.js` or `src/db/sequelize.js`)
- [ ] No inline styles/scripts, no external hosts (CSP)
- [ ] `npm run test:api` and `npm run test:features` pass; new scenario added for the feature
- [ ] `docs/database.mmd`, `docs/architecture.mmd`, `docs/postman_collection.json`, `README.md` updated
- [ ] Works in light and dark theme and at 360px width
