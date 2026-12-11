# Техномаркет

Учебный интернет-магазин электроники на Node.js и Express. Каталог товаров хранится в MongoDB, корзина и заказы в MySQL, покупатели, отзывы, купоны, пользователи, сообщения поддержки и аудит в MySQL через Sequelize и mysql2. Фотографии товаров и аватары хранятся файлами в каталоге `uploads` после обработки sharp. Доступ к API защищен JWT и разделен по ролям admin, customer и seller.

## Стек
Node.js, Express, MongoDB (драйвер mongodb и Mongoose), MySQL (mysql2), Sequelize, bcryptjs, jsonwebtoken, helmet, cors, express-rate-limit, multer, sharp.

## Запуск
1. Полный запуск в Docker: `docker compose up -d --build` — поднимет MongoDB, MySQL и приложение (`app`, собирается из `Dockerfile`, образ на node:20-slim ради готовых бинарников sharp), сайт откроется на http://localhost:3000. Загруженные файлы хранятся в именованном томе `uploads-data` (`/app/uploads`).
2. Локальный запуск без приложения в Docker: запустите базы данных `docker compose up -d mongo mysql` (или локально MongoDB на порту 27017 и MySQL с пользователем root без пароля), установите зависимости `npm install` и запустите сервер `npm start`, сайт откроется на http://localhost:3000.
3. Каталог при первом запуске заполняется демонстрационными товарами.
4. Проверки при работающем сервере: `npm run test:api` (сценарии лабораторной 9), `npm run test:features` (расширенные сценарии), `npm run check:i18n` (ключи словарей интерфейса).

Переменные окружения описаны в `.env.example`; это шаблон: сервер сам файл `.env` не читает (пакета dotenv нет), значения задаются в окружении или через `docker compose` (он подхватывает `.env` рядом с `docker-compose.yml`). Для повторных прогонов тестов запускайте сервер как `NODE_ENV=test npm start`: в этом режиме лимитеры запросов и блокировка входа отключены. Администратор создается при запуске: `admin@shop.kz` / `Admin123!`. Демо-вход через соцсети и по телефону включен вне production, если не задано иное переменной `DEMO_SOCIAL`; в production он выключен, пока не подключен настоящий провайдер (точка расширения: `src/auth/providers/`).

Демо-оплата выполняется провайдером `demo` (`src/payments/providers/`): успешный и неуспешный сценарии выбираются на экране оплаты, настоящие Kaspi и Stripe подключаются в том же реестре по ключам окружения. Корзина авторизованного покупателя резервирует товар на 15 минут (`CART_RESERVATION_TTL_MINUTES`); гостевые корзины в localStorage не резервируются.

## Структура
```
server.js            точка входа, подключение маршрутов и единый обработчик ошибок (лабораторная 8)
Dockerfile, docker-compose.yml   запуск приложения вместе с MongoDB и MySQL
src/db/              mongo-native.js (драйвер mongodb), mysql.js (mysql2: соединение, пул, таблицы), sequelize.js (модели и связи)
src/models/          модель товара (Mongoose)
src/routes/          маршруты API: auth и me, products, native-products, orders и checkout, cart, customers, support, admin, questions, payments, returns, ledger, verification, subscribe
src/services/        accounts (создание аккаунтов), ratings (групповые рейтинги SQL), audit (журнал действий), orderStatus (статусный автомат заказов), coupon (правила купонов), ledger (комиссия и выплаты продавцов)
src/auth/providers/  реестр провайдеров входа для демо-режима и будущего OAuth
src/payments/        реестр платежных провайдеров; первым реализован demo, Kaspi и Stripe включаются ключами окружения
src/views/           HTML-страницы ошибок сервера
src/seed.js          демонстрационные товары при первом запуске
src/middleware.js    аутентификация (`auth`), авторизация (`authorize`, `adminOnly`), лимит запросов
src/upload.js        загрузка изображений: multer, проверка магических байтов, sharp в webp
src/errors.js        класс бизнес-ошибки
src/messages.js      тексты ошибок
public/              клиентская часть
uploads/             загруженные аватары и фотографии товаров (создается при работе, в git не хранится)
private/             документы верификации продавцов, вне публичной папки (в git не хранится)
scripts/test-api.js  автоматические тесты лабораторной 9
scripts/test-features.js расширенные автоматические сценарии
scripts/check-i18n.js проверка ключей словарей интерфейса
scripts/backfill-ratings.js пересчет рейтингов товаров по отзывам
docs/                диаграммы Mermaid, коллекция Postman (`postman_collection.json`), журнал работ `PROGRESS.md`
```

Диаграммы: [база данных](docs/database.mmd), [архитектура](docs/architecture.mmd).

**Комментарии в коде.** В начале каждого файла, который выполняет задание лабораторной, стоит комментарий «ЛР N, тема …»: какая тема применена, как именно и в чем суть (какие методы вызываются и зачем). Связи Sequelize, middleware, регистрация и вход, обработчик ошибок в `server.js` объяснены комментариями рядом с кодом.

## Лабораторная работа 7. Связь с базами данных

Задание: темы глав 6 (MongoDB и Mongoose), 7 (MySQL) и 8 (Sequelize) на сайте metanit. Все темы выполнены; MongoDB хранит каталог товаров, MySQL (mysql2) хранит корзину, заказы и журналы, Sequelize (база `shop_seq`) хранит пользователей, покупателей, профили, отзывы и купоны.

| Тема | Где выполнено |
|---|---|
| 6.1 Начало работы с MongoDB | `src/db/mongo-native.js` (`npm run mongo:native`) |
| 6.2 Добавление данных | `src/db/mongo-native.js`, `POST /api/native/products` в `src/routes/native-products.js` |
| 6.3 Получение данных | `src/db/mongo-native.js`, `GET /api/native/products` |
| 6.4 Удаление документов | `src/db/mongo-native.js`, `DELETE /api/native/products/:id` |
| 6.5 Обновление документов | `src/db/mongo-native.js`, `PUT /api/native/products/:id` |
| 6.6 Express и MongoDB | `src/routes/native-products.js` |
| 6.7 Mongoose | `server.js` (`mongoose.connect`), `src/models/product.js` |
| 6.8 Определение схемы | `src/models/product.js` |
| 6.9 CRUD в Mongoose | `src/routes/products.js` |
| 6.10 Express и Mongoose | `src/routes/products.js`, подключение в `server.js` |
| 7.1 Подключение к MySQL | `src/db/mysql.js` (`init`, `createConnection`) |
| 7.2 Выполнение запросов | `src/db/mysql.js` (создание таблиц `orders`, `order_items`, `cart_items`, `audit_log`) |
| 7.3 Promise API | `mysql2/promise` в `src/db/mysql.js` и `src/routes/orders.js` |
| 7.4 Основные операции с данными | `src/routes/orders.js` (SELECT, INSERT, UPDATE, DELETE) |
| 7.5 Пулы подключений | `src/db/mysql.js` (`createPool`) |
| 7.6 MySQL и Express | `src/routes/orders.js` |
| 8.1 Подключение к базе данных | `src/db/sequelize.js` |
| 8.2 Определение моделей | `src/db/sequelize.js` (User, Customer, Profile, Review, Coupon, SupportMessage, ProductQuestion) |
| 8.3 Запросы к базе данных | `src/routes/customers.js` (`findAll`, `create`, `destroy`) |
| 8.4 Sequelize и Express | `src/routes/customers.js` |
| 8.5 Связь один-ко-многим | покупатель и отзывы: `src/db/sequelize.js`, `POST /api/products/:id/reviews`, `POST /api/reviews` (только admin) |
| 8.6 Связь один-к-одному | покупатель и профиль: `src/db/sequelize.js`, `POST /api/customers` |
| 8.7 Связь многие-ко-многим | покупатели и купоны: `src/db/sequelize.js`, `POST /api/customers/:id/coupons` |

## Лабораторная работа 8. Валидация и обработка ошибок

**Задание 1. Валидация моделей**
- Mongoose (`src/models/product.js`): `required`, `min`, `minlength`, `maxlength`, `enum`, собственный `validator`.
- Sequelize (`src/db/sequelize.js`): `allowNull`, `unique`, `len`, `isEmail`, `is`, `min`, `max`, `notEmpty`.
- Заказы (`src/routes/orders.js`): проверка `productId`, `quantity` и `status`.
- Регистрация (`src/routes/auth.js`): проверка имени, email и пароля вручную, ошибки полей дают 400 по заданию лабораторной 9.
- Все ошибки валидации моделей и заказов возвращаются с кодом 422 и списком `details` (преобразование в `server.js`).

**Задание 2. Бизнес-ошибки**

| Код | Где возникает |
|---|---|
| 400 | неверный id, неверный JSON, ошибки полей регистрации (`src/middleware.js`, `src/routes/auth.js`) |
| 401 | нет или недействителен токен, неверный пароль (`src/middleware.js`, `src/routes/auth.js`) |
| 403 | недостаточно прав, `authorize` в `src/middleware.js` |
| 404 | не найден товар, заказ, покупатель, купон или маршрут |
| 409 | повторный email, нехватка товара на складе, повторная выдача купона, смена статуса отправленного заказа |
| 422 | ошибки валидации моделей и заказов |
| 423 | вход временно заблокирован после неверных попыток (`src/routes/auth.js`, дополнительно к заданию) |
| 413 | тело запроса больше 100kb или файл больше лимита загрузки (`express.json`, `src/upload.js`) |
| 429 | лимит запросов, `createLimiter` (express-rate-limit) в `src/middleware.js` |
| 500 | необработанные ошибки, общий обработчик в `server.js` |
| 503 | база данных недоступна, общий обработчик в `server.js` |

Класс `AppError` находится в `src/errors.js`, единый обработчик ошибок в конце `server.js`. Каждый код можно вызвать вкладкой «Ошибки API» на сайте или запросом `GET /api/debug/:code`.

## Лабораторная работа 9. Аутентификация и авторизация

| Требование | Где выполнено |
|---|---|
| `POST /api/register`: проверка полей, уникальность email, хэш bcrypt | `src/routes/auth.js` |
| Роль при регистрации customer или seller, admin через API создать нельзя, admin создается на сервере | `src/routes/auth.js` (`seedAdmin`), `server.js` |
| `POST /api/login`: проверка пароля, JWT, 401 при ошибке | `src/routes/auth.js` |
| Authentication middleware: токен из `Authorization`, `req.user`, роль и блокировка из базы, 401/403 | `src/middleware.js` (`auth`) |
| Authorization middleware: проверка роли, 403 | `src/middleware.js` (`authorize`, `adminOnly`) |
| Модель пользователя | `src/db/sequelize.js` (`User`) |
| Тест-сценарии (10 из задания) | `scripts/test-api.js`, запуск: `npm run test:api` при работающем сервере |
| Проверка в Postman и браузере | `docs/postman_collection.json` (папка «Lab 9: auth scenarios»), вход и регистрация на сайте (`public/js/pages/login.js`) |

Ресурс из задания (`/api/ресурс`) это товары: `/api/products` (Mongoose). Те же правила доступа у `/api/native/products` (драйвер mongodb), там запись разрешена только admin.

Отличие от буквы задания: создавать, менять и удалять товары могут не только admin, но и seller (свои товары). Customer получает 403, как требует сценарий 7. Если по заданию «только admin» нужно соблюдать строго, достаточно заменить `canWrite` в `src/routes/products.js` на `adminOnly`.

Токен передается в заголовке `Authorization: Bearer <token>`, секрет задается переменной `JWT_SECRET`.

| Метод | Маршрут | Доступ |
|---|---|---|
| POST | /api/register, /api/login | все |
| POST | /api/auth/social, /api/auth/phone/request, /api/auth/phone/verify | все, только в демо-режиме |
| GET | /api/auth/providers, /api/products, /api/products/:id, /api/products/:id/reviews, /api/users/:id/public, /api/native/products | все |
| GET | /api/profile, /api/me | после входа |
| PATCH, PUT | /api/me, /api/me/profile | после входа |
| POST, DELETE | /api/me/avatar | после входа |
| POST, PUT, DELETE | /api/products, /api/products/:id | seller (свои товары) или admin |
| GET | /api/my/products, /api/my/sales | seller или admin |
| POST | /api/products/:id/reviews | после входа, только купивший товар |
| DELETE | /api/reviews/:id | автор отзыва или admin |
| GET, PUT, DELETE | /api/cart, /api/cart/items/:productId | после входа |
| POST | /api/checkout | после входа, с заполненным профилем доставки |
| GET, POST | /api/orders | после входа, покупатель видит только свои заказы |
| GET | /api/orders/:id | после входа, владелец или admin |
| POST | /api/orders/:id/cancel | после входа, владелец или admin, только пока new или paid |
| POST | /api/orders/:id/pay | после входа, владелец; нужен заголовок Idempotency-Key |
| GET | /api/payments/providers | после входа |
| POST | /api/payments/webhook/:provider | подпись провайдера в заголовке X-Signature, без JWT |
| PUT | /api/orders/:id/status | только admin, смена статуса по разрешенным переходам |
| DELETE | /api/orders/:id | только admin |
| GET | /api/products/facets, /api/products/suggest, /api/products/:id/related, /api/products/:id/questions | все |
| GET, PUT, DELETE | /api/favorites, /api/favorites/:productId | после входа |
| GET | /api/debug/:code | все, демонстрация кодов ошибок лабораторной 8 |
| POST | /api/products/:id/questions | после входа |
| PUT | /api/questions/:id/answer | продавец товара или admin |
| DELETE | /api/questions/:id | только admin |
| GET | /api/my/questions | seller или admin |
| GET | /api/my/stats | seller или admin, аналитика продаж |
| GET | /api/my/balance, /api/my/sales.csv | seller или admin, баланс и отчет |
| POST, GET | /api/returns, /api/my/returns | после входа, покупатель или продавец |
| PUT, POST | /api/returns/:id/seller-decision, /api/returns/:id/escalate, /api/returns/:id/admin-decision | продавец товара, покупатель, admin |
| GET, POST | /api/admin/returns, /api/admin/payouts | только admin |
| POST, GET | /api/me/verification, /api/admin/verifications | seller подает заявку, admin решает |
| GET | /api/admin/verifications/:id/document | только admin, файл из приватной папки |
| POST | /api/login/2fa, /api/me/2fa/setup, /api/me/2fa/enable, /api/me/2fa/disable | второй шаг входа и настройка TOTP |
| POST | /api/subscribe | все, подписка на новости |
| PATCH | /api/admin/users/:id с unlock | только admin, снятие блокировки входа (423 auth.locked) |
| GET, POST | /api/customers, /api/coupons, POST /api/reviews | после входа; POST /api/reviews только admin |
| DELETE | /api/customers/:id | только admin |
| POST, PUT, DELETE | /api/coupons, /api/coupons/:id | только admin |
| GET, POST | /api/support/messages | после входа, только свой тред |
| GET, PATCH | /api/admin/users, /api/admin/users/:id | только admin |
| GET | /api/admin/orders, /api/admin/products, /api/admin/stats, /api/admin/audit | только admin |
| GET, POST | /api/admin/support/threads, /api/admin/support/threads/:userId/messages | только admin |

## Переменные окружения

| Переменная | Назначение | Значение по умолчанию |
|---|---|---|
| `PORT` | порт HTTP-сервера | `3000` |
| `NODE_ENV` | режим работы; вне production Sequelize синхронизируется с alter, лимитеры отключены в режиме `test` | `development` |
| `CORS_ORIGIN` | разрешенные CORS-источники через запятую; пусто значит только same-origin | пусто |
| `TRUST_PROXY` | доверять заголовкам прокси: `true`, `false`, число переходов или подсети | `false` |
| `MONGO_URL` | строка подключения MongoDB | `mongodb://127.0.0.1:27017/shop` |
| `MYSQL_HOST`, `MYSQL_USER`, `MYSQL_PASSWORD` | параметры подключения MySQL | `127.0.0.1`, `root`, пусто |
| `JWT_SECRET` | секрет подписи JWT | `change-me` в примере, в реальном окружении обязательно свой |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | учетная запись администратора, создаваемая при запуске | `admin@shop.kz`, `Admin123!` |
| `DEMO_SOCIAL` | демо-вход через соцсети и телефон: `true` или `false`; пусто значит включен вне production | пусто |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | необязательная точка расширения OAuth для Google; oauth-поток не реализован | пусто |
| `CART_RESERVATION_TTL_MINUTES` | на сколько минут корзина авторизованного покупателя резервирует товар | `15` |
| `PAYMENT_WEBHOOK_SECRET` | секрет подписи webhook демо-провайдера | `demo-webhook-secret` в примере |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `KASPI_API_KEY`, `KASPI_WEBHOOK_SECRET` | ключи тестовых провайдеров Kaspi и Stripe; провайдер включается только при заданном секрете webhook | пусто |
| `COMMISSION_PERCENT` | комиссия площадки с продаж продавца, проводится при доставке заказа | `10` |
| `RETURN_WINDOW_DAYS` | окно возврата товара после доставки, дней | `14` |
| `SUPPORT_EMAIL` | контакт в сообщении о блокировке входа (423) | `admin@777.com` |
| `LOGIN_LOCKOUT_THRESHOLD`, `LOGIN_LOCKOUT_MINUTES` | число неверных попыток входа и длительность блокировки, минут; в `NODE_ENV=test` блокировка отключена | `5`, `15` |
| `TOTP_ENCRYPTION_KEY` | ключ шифрования секретов 2FA в базе | `JWT_SECRET`, если не задана |
