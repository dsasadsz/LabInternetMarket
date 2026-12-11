// ЛР 7, глава 8 (Sequelize): подключение, модели и связи; ЛР 8 (валидаторы); ЛР 9 (модель User).
// 8.1 Подключение: new Sequelize(база, пользователь, пароль, { dialect: 'mysql' }) создает ORM-соединение с базой shop_seq.
//     Таблицы создает sequelize.sync() при запуске сервера (см. server.js).
// 8.2 Модели: sequelize.define описывает таблицу как JavaScript-объект. Модели: User, Customer, Profile, Review,
//     Coupon, SupportMessage, ProductQuestion.
// ЛР 8, валидация: allowNull, unique, defaultValue и validate (isEmail, len, is, min, max, notEmpty).
//     В msg указан ключ из src/messages.js; SequelizeValidationError превращается в ответ 422.
// Связи (8.5-8.7) объявлены ниже в конце файла; запросы к моделям (8.3, 8.4) находятся в src/routes/customers.js.

const { Sequelize, DataTypes } = require('sequelize');
const { cfg } = require('./mysql');

const sequelize = new Sequelize('shop_seq', cfg.user, cfg.password, { host: cfg.host, dialect: 'mysql', logging: false });

// Пользователь системы; пароль хранится только в виде bcrypt-хэша и может отсутствовать у социальных аккаунтов
const User = sequelize.define('user', {
  name: { type: DataTypes.STRING, allowNull: false },
  email: { type: DataTypes.STRING, unique: true, validate: { isEmail: { msg: 'auth.email' } } },
  password: { type: DataTypes.STRING },
  role: { type: DataTypes.ENUM('admin', 'customer', 'seller'), allowNull: false, defaultValue: 'customer' },
  avatarUrl: { type: DataTypes.STRING },
  provider: { type: DataTypes.ENUM('local', 'google', 'vk', 'facebook', 'yandex', 'mailru', 'apple', 'phone'), allowNull: false, defaultValue: 'local' },
  providerId: { type: DataTypes.STRING },
  phone: { type: DataTypes.STRING, unique: true, validate: { is: { args: /^\+[1-9]\d{7,14}$/, msg: 'auth.phone' } } },
  showPurchases: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  isBlocked: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  sellerVerified: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  failedLoginCount: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  lockedUntil: { type: DataTypes.DATE },
  totpSecret: { type: DataTypes.TEXT },
  totpEnabled: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  recoveryCodes: { type: DataTypes.TEXT },
  lastSeenAt: { type: DataTypes.DATE }
});

// Покупатель привязан к аккаунту пользователя; для старых записей userId может быть пустым
const Customer = sequelize.define('customer', {
  userId: { type: DataTypes.INTEGER, unique: true },
  name: { type: DataTypes.STRING, allowNull: false, validate: { len: { args: [2, 50], msg: 'v.customer.name' } } },
  email: { type: DataTypes.STRING, unique: true, validate: { isEmail: { msg: 'v.customer.email' } } }
});

const Profile = sequelize.define('profile', {
  phone: { type: DataTypes.STRING, validate: { is: { args: /^\+?\d{10,15}$/, msg: 'v.customer.phone' } } },
  city: { type: DataTypes.STRING, validate: { len: { args: [0, 80], msg: 'v.profile.city' } } },
  address: { type: DataTypes.STRING, validate: { len: { args: [0, 200], msg: 'v.customer.address' } } }
});

// Отзыв о товаре: sellerId копируется с товара при создании, один покупатель пишет один отзыв на товар
const Review = sequelize.define('review', {
  productId: { type: DataTypes.STRING(24), allowNull: false },
  sellerId: { type: DataTypes.INTEGER },
  rating: { type: DataTypes.INTEGER, allowNull: false, validate: { min: { args: [1], msg: 'v.review.rating' }, max: { args: [5], msg: 'v.review.rating' } } },
  text: { type: DataTypes.STRING, allowNull: false, validate: { notEmpty: { msg: 'v.review.text' } } }
}, {
  indexes: [{ unique: true, fields: ['customerId', 'productId'] }]
});

const Coupon = sequelize.define('coupon', {
  code: { type: DataTypes.STRING, allowNull: false, unique: true, validate: { notEmpty: { msg: 'v.coupon.code' } } },
  // discount это процент при type percent или сумма в тенге при type fixed; верхний предел процента проверяет маршрут создания
  discount: { type: DataTypes.DECIMAL(12, 2), allowNull: false, validate: { min: { args: [1], msg: 'v.coupon.discount' } } },
  type: { type: DataTypes.ENUM('percent', 'fixed'), allowNull: false, defaultValue: 'percent' },
  minTotal: { type: DataTypes.DECIMAL(12, 2), allowNull: false, defaultValue: 0, validate: { min: { args: [0], msg: 'v.coupon.minTotal' } } },
  startsAt: { type: DataTypes.DATE },
  endsAt: { type: DataTypes.DATE },
  category: { type: DataTypes.STRING },
  maxUses: { type: DataTypes.INTEGER },
  perUserLimit: { type: DataTypes.INTEGER, defaultValue: 1 }
});

// Вопрос о товаре: продавец копируется с товара при создании, статус выставляется при ответе
const ProductQuestion = sequelize.define('productQuestion', {
  productId: { type: DataTypes.STRING(24), allowNull: false },
  userId: { type: DataTypes.INTEGER, allowNull: false },
  sellerId: { type: DataTypes.INTEGER },
  question: { type: DataTypes.TEXT, allowNull: false, validate: { len: { args: [2, 1000], msg: 'v.question.text' } } },
  answer: { type: DataTypes.TEXT, validate: { len: { args: [2, 1000], msg: 'v.answer.text' } } },
  answeredBy: { type: DataTypes.INTEGER },
  answeredAt: { type: DataTypes.DATE },
  status: { type: DataTypes.ENUM('pending', 'answered'), allowNull: false, defaultValue: 'pending' }
});

// Сообщение поддержки: тред принадлежит пользователю, senderId указывает автора с его ролью
const SupportMessage = sequelize.define('supportMessage', {
  userId: { type: DataTypes.INTEGER, allowNull: false },
  senderRole: { type: DataTypes.ENUM('user', 'admin'), allowNull: false },
  senderId: { type: DataTypes.INTEGER, allowNull: false },
  text: { type: DataTypes.STRING(1000), allowNull: false, validate: { len: { args: [1, 1000], msg: 'support.text' } } },
  readAt: { type: DataTypes.DATE }
}, { updatedAt: false });

// 8.6 Один к одному (hasOne + belongsTo): у покупателя ровно один профиль доставки (внешний ключ customerId в profiles),
// у пользователя ровно одна запись покупателя. Customer.create({..., profile}, { include: Profile }) создает обе записи сразу,
// а include: Profile в findAll подгружает профиль вместе с покупателем.
Customer.hasOne(Profile, { onDelete: 'CASCADE' });
Profile.belongsTo(Customer);
User.hasOne(Customer, { foreignKey: 'userId', onDelete: 'SET NULL' });
Customer.belongsTo(User, { foreignKey: 'userId' });

// 8.5 Один ко многим (hasMany + belongsTo): у покупателя много отзывов (customer.createReview в products.js),
// у пользователя много сообщений поддержки. onDelete: 'CASCADE' удаляет зависимые записи вместе с владельцем.
Customer.hasMany(Review, { onDelete: 'CASCADE' });
Review.belongsTo(Customer);
User.hasMany(SupportMessage, { foreignKey: 'userId', onDelete: 'CASCADE' });
SupportMessage.belongsTo(User, { foreignKey: 'userId' });

// 8.7 Многие ко многим (belongsToMany через таблицу customerCoupons): покупатель может иметь много купонов,
// а купон выдан многим покупателям. Sequelize добавляет методы customer.addCoupon и customer.hasCoupon,
// они используются при выдаче купона в POST /api/customers/:id/coupons.
Customer.belongsToMany(Coupon, { through: 'customerCoupons' });
Coupon.belongsToMany(Customer, { through: 'customerCoupons' });

// Вопросы задает пользователь, на них отвечает продавец товара или администратор
User.hasMany(ProductQuestion, { foreignKey: 'userId', onDelete: 'CASCADE' });
ProductQuestion.belongsTo(User, { foreignKey: 'userId' });

module.exports = { sequelize, User, Customer, Profile, Review, Coupon, SupportMessage, ProductQuestion };
