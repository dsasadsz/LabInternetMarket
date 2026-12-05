
 интернет-магазин электроники на Node.js и Express. Каталог товаров хранится в MongoDB, заказы в MySQL, покупатели, отзывы, купоны и пользователи в MySQL через Sequelize. Доступ к API защищен JWT и разделен по ролям admin и customer.

## Стек
Node.js, Express, MongoDB (драйвер mongodb и Mongoose), MySQL (mysql2), Sequelize, bcryptjs, jsonwebtoken.

## Запуск
1.  базы данных: `docker compose up -d`
2. Установите зависимости: `npm install`.
3. Запустите сервер: `npm start`,  http://localhost:3000.

Переменные окружения описаны в `.env.example`. Администратор создается при запуске: `admin@shop.kz` / `Admin123!`.

## Структура
```
server.js            точка входа, подключение маршрутов и обработчик ошибок
src/db/              подключения к MongoDB, MySQL и Sequelize
src/models/          модель товара (Mongoose)
src/routes/          маршруты API
src/middleware.js    аутентификация, авторизация, лимит запросов
src/errors.js        класс бизнес-ошибки
src/messages.js      тексты ошибок
public/              клиентская часть
scripts/test-api.js  автоматические тесты лабораторной 9
docs/                диаграммы Mermaid
```

Диаграммы: [база данных](docs/database.mmd), [архитектура](docs/architecture.mmd).

## Лабораторная работа 7. Связь с базами данных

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
| 7.2 Выполнение запросов | `src/db/mysql.js` (создание таблицы `orders`) |
| 7.3 Promise API | `mysql2/promise` в `src/db/mysql.js` и `src/routes/orders.js` |
| 7.4 Основные операции с данными | `src/routes/orders.js` (SELECT, INSERT, UPDATE, DELETE) |
| 7.5 Пулы подключений | `src/db/mysql.js` (`createPool`) |
| 7.6 MySQL и Express | `src/routes/orders.js` |
| 8.1 Подключение к базе данных | `src/db/sequelize.js` |
| 8.2 Определение моделей | `src/db/sequelize.js` (Customer, Profile, Review, Coupon, User) |
| 8.3 Запросы к базе данных | `src/routes/customers.js` (`findAll`, `create`, `destroy`) |
| 8.4 Sequelize и Express | `src/routes/customers.js` |
| 8.5 Связь один-ко-многим | покупатель и отзывы: `src/db/sequelize.js`, `POST /api/reviews` |
| 8.6 Связь один-к-одному | покупатель и профиль: `src/db/sequelize.js`, `POST /api/customers` |
| 8.7 Связь многие-ко-многим | покупатели и купоны: `src/db/sequelize.js`, `POST /api/customers/:id/coupons` |

## Лабораторная работа 8. Валидация и обработка ошибок

**Задание 1. Валидация моделей**
- Mongoose (`src/models/product.js`): `required`, `min`, `minlength`, `maxlength`, `enum`, собственный `validator`.
- Sequelize (`src/db/sequelize.js`): `allowNull`, `unique`, `len`, `isEmail`, `is`, `min`, `max`, `notEmpty`.
- Заказы (`src/routes/orders.js`): проверка `productId`, `quantity` и `status`.
- Все ошибки валидации возвращаются с кодом 422 и списком `details`.

**Задание 2. Бизнес-ошибки**

| Код | Где возникает |
|---|---|
| 400 | неверный id, неверный JSON, ошибки полей регистрации (`src/middleware.js`, `src/routes/auth.js`) |
| 401 | нет или недействителен токен, неверный пароль (`src/middleware.js`, `src/routes/auth.js`) |
| 403 | недостаточно прав, `authorize` в `src/middleware.js` |
| 404 | не найден товар, заказ, покупатель, купон или маршрут |
| 409 | повторный email, нехватка товара на складе, повторная выдача купона, смена статуса отправленного заказа |
| 422 | ошибки валидации моделей и заказов |
| 429 | лимит запросов, `limiter` в `src/middleware.js` |
| 500 | необработанные ошибки, общий обработчик в `server.js` |
| 503 | база данных недоступна, общий обработчик в `server.js` |

Класс `AppError` находится в `src/errors.js`, единый обработчик ошибок в конце `server.js`. Каждый код можно вызвать вкладкой «Ошибки API» на сайте или запросом `GET /api/debug/:code`.

## Лабораторная работа 9. Аутентификация и авторизация

| Требование | Где выполнено |
|---|---|
| `POST /api/register`: проверка полей, уникальность email, хэш bcrypt | `src/routes/auth.js` |
| Роль при регистрации всегда customer, admin создается на сервере | `src/routes/auth.js` (`seedAdmin`), `server.js` |
| `POST /api/login`: проверка пароля, JWT, 401 при ошибке | `src/routes/auth.js` |
| Authentication middleware: токен из `Authorization`, `req.user`, 401 | `src/middleware.js` (`auth`) |
| Authorization middleware: проверка роли, 403 | `src/middleware.js` (`authorize`, `adminOnly`) |
| Модель пользователя | `src/db/sequelize.js` (`User`) |
| Тест-сценарии | `scripts/test-api.js`, запуск: `npm run test:api` при работающем сервере |

Токен передается в заголовке `Authorization: Bearer <token>`, секрет задается переменной `JWT_SECRET`.

| Метод | Маршрут | Доступ |
|---|---|---|
| POST | /api/register, /api/login | все |
| GET | /api/products | все |
| GET | /api/profile | после входа |
| POST, PUT, DELETE | /api/products | только admin |
| GET, POST | /api/orders | после входа, покупатель видит только свои заказы |
| PUT, DELETE | /api/orders/:id | только admin |
| GET, POST | /api/customers, /api/reviews, /api/coupons | после входа |
| DELETE | /api/customers/:id | только admin |
| POST | /api/coupons | только admin |
