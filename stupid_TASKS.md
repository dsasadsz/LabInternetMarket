# TechMarket: Roadmap for AI agents

How to use this file: give the agent ONE task at a time. Tell it: "Read section A, B, C of TASKS.md, then Task N and the files it lists. Do only Task N."
Do not make the agent read the whole file. Every task lists exactly what to read.

Suggested order: 1, 4, 2, 3, 5, 6, 7, 8, 9, 10, 11, 12. (1 and 4 are backend, 2 and 3 are frontend; they can run in parallel.)

| Task | Title | Read sections | Depends on |
|---|---|---|---|
| 1 | Backend hardening, styled error pages (done) | A, B, C1 | none |
| 2 | Frontend foundation (modules, router, loading UX, error views) (done) | A, B, C2, C3 | none |
| 3 | Theming and language polish (done) | A, B, C3 | 2 |
| 4 | Data model, roles, migration (done) | A, B, C1, C4 | none |
| 5 | Uploads and account page (done) | A, B, C4, C5 | 1, 2, 4 |
| 6 | Social and phone sign-in (done) | A, B, C4, C5 | 2, 4 |
| 7 | Seller features (done) | A, B, C4, C5 | 4, 5 |
| 8 | Catalog pagination, product page, reviews, public profiles (done) | A, B, C4, C5 | 2, 4, 7 |
| 9 | Cart and checkout (done) | A, B, C4, C5 | 5, 8 |
| 10 | Support chat (done) | A, B, C4, C5 | 2, 4 |
| 11 | Admin panel (done) | A, B, C4, C5 | 5, 8, 9, 10 |
| 12 | Docs, tests, final QA (done) | A, B, C4, C5 | all |

---

## A. Project description (always read)

TechMarket is a student web shop (Node.js 18+, Express 4, vanilla JS frontend without build step). It was written for university labs 7, 8, 9/10 and is now being turned into a realistic marketplace. The labs must keep working and stay documented in README.md.

Stack and storage:
- MongoDB (Mongoose + native driver): products. DB `shop`. Collection `native_products` is a lab demo of the native driver.
- MySQL via mysql2 (raw SQL, pool): database `shop_mysql`, table `orders`.
- MySQL via Sequelize: database `shop_seq`, models Customer, Profile, Review, Coupon, User (+ join table customerCoupons).
- Auth: bcryptjs + JWT (1 hour) in header `Authorization: Bearer <token>`. Roles now: `admin`, `customer`. Admin is seeded at startup (`admin@shop.kz` / `Admin123!`).
- Run: `docker compose up -d` (Mongo + MySQL), `npm install`, `npm start`, open http://localhost:3000. `npm run test:api` runs 10 auth scenarios against a running server.
- Docs: `docs/database.mmd` (ER diagram), `docs/architecture.mmd` (flowchart), both Mermaid.

Current files (approx lines):
- `server.js` (81): middleware order, route mounting, central error handler that maps library errors to HTTP codes and translates messages, startup (connect DBs, seed).
- `src/errors.js` (13): `AppError(status, key, details)` and `wrap(asyncFn)`.
- `src/messages.js` (77): API message dictionary, keys -> {ru, kk, en}; `translate`, `detectLanguage` (Accept-Language). Services throw `AppError` with a KEY, never raw text.
- `src/middleware.js` (58): `language`, `auth` (JWT -> req.user), `authorize(...roles)`, `adminOnly`, hand-written `limiter` (429), `intId`.
- `src/models/product.js` (12): Mongoose Product (single-language name, price, stock, category enum phones|laptops|accessories).
- `src/db/mysql.js` (35), `src/db/sequelize.js` (48), `src/db/mongo-native.js` (27, standalone script).
- `src/routes/`: `auth.js` (register, login, profile, seedAdmin), `products.js`, `native-products.js`, `orders.js` (one product per order, stock decrement in Mongo then INSERT in MySQL with rollback), `customers.js` (customers, reviews, coupons).
- `src/seed.js` (20): demo products when the collection is empty.
- `public/index.html` (142), `public/css/styles.css` (97), `public/js/app.js` (249, one big script), `public/js/i18n.js` (110, kk/ru/en UI dictionaries, `t()`, `applyI18n()`).
- `scripts/test-api.js` (56): the 10 lab 9 scenarios.

Existing UX that works today: light/dark theme toggle (stored in localStorage, follows OS on first visit), KK/RU/EN switcher (stored, API errors localized through Accept-Language), role-aware buttons, error-code demo tab, toasts.

Goal state ("real site"): social/phone sign-in, seller role with multilingual products and photos and rating, account page with avatar/name/phone/address, cart and checkout, support chat to admin, clickable user profiles, pagination, hardened server, styled error pages, slow-network loading UX, color customization.

## B. Global rules (always read)

1. Keep labs 7, 8, 9/10 working. Do not delete lab demos: `src/db/mongo-native.js`, `/api/native/products`, `/api/debug/:code`, the 10 tests in `scripts/test-api.js`, Sequelize relations (hasOne, hasMany, belongsToMany), error codes 400, 401, 403, 404, 409, 422, 429, 500, 503 produced as business errors through `AppError`.
2. Never throw raw text. Add a key to `src/messages.js` with all three languages (ru, kk, en). Frontend strings go to `public/js/i18n.js` (or its successor) in all three languages. Kazakh must be proper Kazakh, not transliteration.
3. Security: no inline `<script>`, inline event handlers or `style=""` attributes anywhere (a strict CSP is added in Task 1). Escape every dynamic string (`esc()` or `textContent`). Never trust client role, user id, price or seller id; take them from the JWT or the database. Validate every body, query and file upload on the server.
4. Code comments: short, professional, Russian, say what and why. No decorative characters (`====`, `----`, long dashes), no lab or task tags in comments. Do not leave commented-out code.
5. Keep the existing code style (CommonJS on the server, 2 spaces, single quotes). Frontend: plain ES modules after Task 2, no frameworks, no bundler, no CDN scripts.
6. Responsive: everything must work from 360 px width. Accessibility: labels, `aria-label` on icon buttons, visible focus, Esc closes modals, focus is trapped in modals.
7. README.md: only project description, how to run, structure, and the tables mapping labs to files. Never mention themes, languages or UI features in README. When a task changes a file listed in the lab tables, update the table.
8. After finishing a task: run `node --check` on changed server files, run the server against Docker DBs if possible, run `npm run test:api`, and append 3 to 6 lines to `docs/PROGRESS.md` (task number, what was done, new endpoints or files, open issues). The next agent reads that file first.
9. Do not add heavy dependencies without need. Allowed: helmet, cors, express-rate-limit, multer, sharp, express-validator or zod (pick one), cookie-parser if needed. Pin versions in package.json.
10. Do not commit secrets. New env vars go to `.env.example` with safe defaults.

## C. Shared contracts

### C1. Server conventions (Tasks 1, 4)
- Middleware order in `server.js`: helmet, cors, json body (limit 100kb), static, language, rate limiters, routes, 404, error handler.
- All API errors are JSON `{ status, message, details? }` with translated `message`. All non-API errors for browsers (`Accept: text/html`) are styled HTML pages (Task 1).
- Pagination response everywhere: `{ items, total, page, limit, pages }`. Query: `page` (default 1), `limit` (default 12, max 48).
- New error keys needed over the whole roadmap (add where used): `profile.incomplete`, `auth.blocked`, `auth.provider`, `auth.phone`, `auth.code`, `upload.type`, `upload.size`, `upload.count`, `product.owner`, `review.notBuyer`, `review.duplicate`, `cart.empty`, `cart.limit`, `support.text`, `v.required`.

### C2. Frontend architecture target (Tasks 2, 3 and all UI work)
```
public/index.html            thin shell: #splash, header, <main id="app">, footer, #toast, support widget mount
public/css/tokens.css        CSS variables (colors, radius, shadows) for light, dark, accent, background
public/css/base.css          reset, typography, layout
public/css/components.css    buttons, inputs, cards, modal, toast, skeleton, pagination, badges
public/js/boot.js            tiny blocking script in <head>: applies theme, accent, background, language before paint
public/js/main.js            entry (type="module")
public/js/core/              api.js, state.js, router.js, i18n.js, theme.js, dom.js, toast.js
public/js/ui/                modal.js, skeleton.js, pagination.js, errorView.js, avatar.js, stars.js, header.js
public/js/pages/             catalog.js, product.js, cart.js, orders.js, account.js, login.js, seller.js, user.js, admin.js, errors.js
public/js/widgets/           support.js
```
Hash router routes: `#/` catalog (query: page, q, category, sort), `#/product/:id`, `#/cart`, `#/orders`, `#/account`, `#/login`, `#/register`, `#/seller`, `#/user/:id`, `#/admin/users|orders|support|customers`, `#/errors` (lab 8 demo), anything else shows the 404 view. Each page module exports `mount(container, params)` and `unmount()`.

### C3. Loading, error and empty states (Tasks 2, 3 and all UI work)
Every page and widget must have all four states: loading (skeleton), empty (message plus action), error (error view with retry), content. Error view maps HTTP status to an illustration icon, localized title and text, and buttons (Retry, Home, Sign in for 401).

### C4. Data model (Tasks 4 and later)
MySQL `shop_seq` (Sequelize):
- `users`: id, name, email (unique, nullable), password (bcrypt, nullable for social/phone), role ENUM(admin, customer, seller), avatarUrl, provider ENUM(local, google, vk, facebook, yandex, mailru, apple, phone), providerId, phone (unique, nullable, E.164, phone sign-in identity), showPurchases BOOL default true, isBlocked BOOL default false, lastSeenAt, createdAt.
- `customers`: add `userId` (FK users, unique, nullable for legacy rows); email becomes nullable (still `isEmail` and unique when present). A customer row is created automatically for every non-admin user (including sellers, since sellers can buy).
- `profiles` (hasOne of customer): phone (delivery contact), city, address. These three are required for checkout.
- `reviews`: id, customerId, productId (Mongo ObjectId string), sellerId (copied from the product at creation), rating 1..5, text, createdAt; unique (customerId, productId).
- `coupons`, `customerCoupons`: unchanged.
- `support_messages`: id, userId (thread owner), senderRole ENUM(user, admin), senderId, text (max 1000), createdAt, readAt nullable.

MySQL `shop_mysql` (mysql2, raw SQL):
- `orders`: id, user_id, status ENUM(new, paid, shipped), subtotal, discount, total, coupon_code NULL, ship_phone, ship_address, created_at. (Old one-product rows may be dropped in dev; the migration must be idempotent.)
- `order_items`: id, order_id (FK, ON DELETE CASCADE), product_id (Mongo id), seller_id, title (JSON string with kk, ru, en), unit_price, quantity.
- `cart_items`: user_id, product_id, quantity, PRIMARY KEY (user_id, product_id).

MongoDB `products`:
```
name:        { kk, ru, en }   all three required, 2..100 chars each
description: { kk, ru, en }   all three required, 10..2000 chars each
price (>=1), stock (int >=0), category (phones|laptops|accessories),
images: [url] (0..5), sellerId: Number (users.id), status: active|hidden,
createdAt, updatedAt
```
Indexes: category, sellerId, createdAt. Search `q` matches the three names with an escaped regex.
Rating: product rating and seller rating are computed with SQL AVG over `reviews` (grouped by productId or sellerId). Seller rating = average of all review ratings on that seller's products, with count. Never trust client input for these.

Files: uploads go to `uploads/avatars/` and `uploads/products/` (Docker volume), random file names, only jpeg, png, webp (check magic bytes, not only MIME), avatar max 2 MB, product photo max 3 MB, max 5 photos, re-encode with sharp to webp (avatar 256x256 cover, product max 1200 px side). Served at `/uploads/...` with `X-Content-Type-Options: nosniff`.

### C5. API contract (Tasks 4 and later)
Existing endpoints stay unless stated.

Auth
- `POST /api/register` `{ name, email, password, role? }`: role accepts only `customer` or `seller`; `admin` or anything else becomes `customer` (test 1 of lab 9 must still pass).
- `POST /api/login` (blocked user gets 403 `auth.blocked`).
- `GET /api/auth/providers` -> `[{ id, mode: 'demo'|'oauth', enabled }]`.
- `POST /api/auth/social` `{ provider, email, name? }` (demo mode only, see Task 6) -> `{ token, user }`.
- `POST /api/auth/phone/request` `{ phone }` -> `{ sent: true, demoCode? }`; `POST /api/auth/phone/verify` `{ phone, code, name? }` -> `{ token, user }`.

Me
- `GET /api/me` -> user, profile, `profileComplete`, seller stats if seller. `GET /api/profile` stays as a lab 9 alias.
- `PATCH /api/me` `{ name?, showPurchases? }`; `PUT /api/me/profile` `{ phone, city, address }`; `POST /api/me/avatar` (multipart field `avatar`); `DELETE /api/me/avatar`. After a change the server returns a fresh token if claims (name, role) changed.

Public and admin users
- `GET /api/users/:id/public` -> `{ id, name, avatarUrl, role, joinedAt, seller?: { ratingAvg, ratingCount, productCount }, reviews: [...], purchases?: [{ productId, title, boughtAt }] }`. `purchases` only if the user allows it, titles only (no price, quantity, address, phone, email).
- `GET /api/admin/users?q&role&page` and `GET /api/admin/users/:id` (everything: email, provider, phone, profile, orders with items, reviews, support thread summary, seller products); `PATCH /api/admin/users/:id` `{ isBlocked?, role? }` (role only customer <-> seller; admin role cannot be assigned or removed through the API).

Products
- `GET /api/products?page&limit&q&category&sort&sellerId`; `sort` is `new` (default), `price_asc`, `price_desc`, `rating`. Each item includes `ratingAvg`, `ratingCount`, `seller: { id, name, avatarUrl }`.
- `GET /api/products/:id` (same fields, plus full description).
- `POST /api/products` (seller or admin; multipart: field `data` with JSON, files `images`), `PUT /api/products/:id`, `DELETE /api/products/:id`: seller only for own products, admin for all (403 `product.owner` otherwise). `GET /api/my/products` for the seller.

Reviews
- `GET /api/products/:id/reviews?page`; `POST /api/products/:id/reviews` `{ rating, text }` (only a user who has this product in an order; one per user per product; 403 `review.notBuyer`, 409 `review.duplicate`); `DELETE /api/reviews/:id` (author or admin).
- The old `POST /api/reviews` with `customerId` is replaced; customer management routes remain for admin.

Cart and orders
- `GET /api/cart`, `PUT /api/cart/items/:productId` `{ quantity }` (1..min(stock,100)), `DELETE /api/cart/items/:productId`, `DELETE /api/cart`.
- `POST /api/checkout` `{ couponCode? }` -> 201 order. Fails with 422 `profile.incomplete` and `details` listing missing fields (phone, city, address).
- `GET /api/orders?page` (own; admin all), `GET /api/orders/:id`, `PUT /api/orders/:id/status` (admin), `DELETE /api/orders/:id` (admin), `GET /api/my/sales?page` (seller: order items of own products).

Support
- User: `GET /api/support/messages?after=<id>`, `POST /api/support/messages` `{ text }`.
- Admin: `GET /api/admin/support/threads` (user, last message, unread count), `GET /api/admin/support/threads/:userId/messages?after`, `POST /api/admin/support/threads/:userId/messages`, `POST /api/admin/support/threads/:userId/read`.

---

## Completed tasks

All tasks 1-12 are done. What was built, verification results and open issues are recorded in `shop-lab/docs/PROGRESS.md`. Contracts reused by the final QA (the `createLimiter` factory, styled server error pages, frontend modules/routes, appearance storage keys, `createAccount()`, ratings helpers, the C4 data model, `src/upload.js`, auth providers, paginated product/review APIs, cart/checkout, support routes and admin endpoints) are described in sections A-C above and live in the code.

---

## D. Answers to your questions

Q (item 6): Is there dark and light mode, button/background color choice, language change (kk, ru, en), and will sellers write products in all languages?
- Dark and light: yes, already works (header toggle, remembered, follows OS on first visit).
- Language: yes, KK/RU/EN, remembered; server error messages are localized too.
- Choice of button color and background color: no, not yet. Added in Task 3 (accent presets and custom color, background presets and custom color, automatic readable text color).
- Smooth switching: only a basic color fade exists. Task 3 adds a View Transitions reveal for theme and a fade plus sliding pill for language.
- Products in all languages: no, today a product name is one plain string. Task 4 and Task 7 make name and description required in kk, ru and en; the seller form has language tabs, the shop shows the visitor's language with fallback.

Q (item 1): social sign-in without licenses: done as a clearly marked demo (Task 6): provider buttons with icons, a modal asking for the e-mail with the hint `@gmail.com` or `@yandex.ru`, phone sign-in with a demo code. Real OAuth and real SMS need provider accounts and secret keys, so they are left as a plug-in point.

Design decisions you may want to know:
- The "purchases of other users" requirement is implemented as product titles only, with a user switch to hide them, because showing what a person buys is personal data. Admin sees everything.
- Sellers can also buy. Admin cannot be created through registration, social or phone sign-in.
- Seller rating is the average of all review ratings on the seller's products. Only verified buyers can review, once per product.
- Support chat uses polling now (simple, no new infrastructure) and can move to WebSocket or SSE later.
- Real shops must have Terms, Privacy Policy and a cookie notice; placeholders are suggested in Tasks 6 and 12.

## E. Ideas backlog (not in tasks, pick later)

1. Payments: demo "Pay" step first, then Kaspi Pay, CloudPayments or Stripe.
2. E-mail: verification, password reset, order notifications (nodemailer), localized templates.
3. Favorites (wishlist) and recently viewed products; product comparison.
4. Order status timeline and delivery tracking; returns and refunds flow.
5. Seller verification and product moderation queue; seller payouts and commission.
6. Search suggestions, filters by price and rating, in-stock toggle, product variants (color, memory).
7. Promo banners, discounts on products, flash sales, coupon campaigns.
8. Notification center in the header (new order, new reply from support).
9. PWA (installable, offline catalog cache), image CDN, responsive `srcset`.
10. SEO: server-side meta tags, sitemap, Open Graph; clean URLs instead of hash routes.
11. Security: JWT in httpOnly cookie with CSRF protection, refresh tokens, 2FA for admin, account lockout, audit log (partly in Task 11).
12. Quality: Jest and supertest integration tests, GitHub Actions CI, ESLint and Prettier, pino logging, structured error tracking, backups for volumes.
13. Admin analytics with charts, CSV export of orders.
14. Real-time features through WebSocket: chat, stock updates, order status push.
15. Accessibility audit and a high-contrast theme; right-to-left safe layout for future languages.
