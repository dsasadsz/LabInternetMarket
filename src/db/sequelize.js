const { Sequelize, DataTypes } = require('sequelize');
const { cfg } = require('./mysql');

const sequelize = new Sequelize('shop_seq', cfg.user, cfg.password, { host: cfg.host, dialect: 'mysql', logging: false });

// Покупатель; в сообщениях валидаторов указаны ключи из src/messages.js
const Customer = sequelize.define('customer', {
  name: { type: DataTypes.STRING, allowNull: false, validate: { len: { args: [2, 50], msg: 'v.customer.name' } } },
  email: { type: DataTypes.STRING, allowNull: false, unique: true, validate: { isEmail: { msg: 'v.customer.email' } } }
});

const Profile = sequelize.define('profile', {
  phone: { type: DataTypes.STRING, validate: { is: { args: /^\+?\d{10,15}$/, msg: 'v.customer.phone' } } },
  address: { type: DataTypes.STRING, validate: { len: { args: [0, 200], msg: 'v.customer.address' } } }
});

const Review = sequelize.define('review', {
  productId: { type: DataTypes.STRING(24), allowNull: false },
  rating: { type: DataTypes.INTEGER, allowNull: false, validate: { min: { args: [1], msg: 'v.review.rating' }, max: { args: [5], msg: 'v.review.rating' } } },
  text: { type: DataTypes.STRING, allowNull: false, validate: { notEmpty: { msg: 'v.review.text' } } }
});

const Coupon = sequelize.define('coupon', {
  code: { type: DataTypes.STRING, allowNull: false, unique: true, validate: { notEmpty: { msg: 'v.coupon.code' } } },
  discount: { type: DataTypes.INTEGER, allowNull: false, validate: { min: { args: [1], msg: 'v.coupon.discount' }, max: { args: [90], msg: 'v.coupon.discount' } } }
});

// Пользователь системы; пароль хранится только в виде bcrypt-хэша
const User = sequelize.define('user', {
  name: { type: DataTypes.STRING, allowNull: false },
  email: { type: DataTypes.STRING, allowNull: false, unique: true, validate: { isEmail: { msg: 'auth.email' } } },
  password: { type: DataTypes.STRING, allowNull: false },
  role: { type: DataTypes.ENUM('admin', 'customer'), allowNull: false, defaultValue: 'customer' }
});

// Один к одному: у покупателя один профиль
Customer.hasOne(Profile, { onDelete: 'CASCADE' });
Profile.belongsTo(Customer);

// Один ко многим: у покупателя много отзывов
Customer.hasMany(Review, { onDelete: 'CASCADE' });
Review.belongsTo(Customer);

// Многие ко многим: покупатели и купоны
Customer.belongsToMany(Coupon, { through: 'customerCoupons' });
Coupon.belongsToMany(Customer, { through: 'customerCoupons' });

module.exports = { sequelize, User, Customer, Profile, Review, Coupon };
