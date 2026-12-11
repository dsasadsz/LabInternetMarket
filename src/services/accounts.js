const { sequelize, User, Customer, Profile } = require('../db/sequelize');

// Создает аккаунт: пользователя и, кроме администратора, покупателя с пустым профилем в одной транзакции
async function createAccount(fields) {
  return sequelize.transaction(async (transaction) => {
    const user = await User.create({
      name: fields.name,
      email: fields.email || null,
      password: fields.password || null,
      role: fields.role || 'customer',
      provider: fields.provider || 'local',
      providerId: fields.providerId || null,
      phone: fields.phone || null,
      avatarUrl: fields.avatarUrl || null
    }, { transaction });

    let customer = null;
    if (user.role !== 'admin') {
      customer = await Customer.create({ userId: user.id, name: user.name, email: user.email }, { transaction });
      await Profile.create({ customerId: customer.id }, { transaction });
    }
    return { user, customer };
  });
}

// Возвращает покупателя пользователя, создавая запись и профиль при отсутствии (нужно отзывам и профилю доставки)
async function ensureCustomer(user) {
  let customer = await Customer.findOne({ where: { userId: user.id }, include: Profile });
  if (customer) return customer;
  return sequelize.transaction(async (transaction) => {
    customer = await Customer.create({ userId: user.id, name: user.name, email: user.email }, { transaction });
    await Profile.create({ customerId: customer.id }, { transaction });
    return Customer.findByPk(customer.id, { include: Profile, transaction });
  });
}

// Дозаполняет покупателей пользователям, созданным до появления этой логики, чтобы старые базы стартовали без ручной чистки
async function backfillCustomers() {
  const users = await User.findAll({ where: { role: ['customer', 'seller'] }, attributes: ['id', 'name', 'email'] });
  for (const user of users) {
    const existing = await Customer.findOne({ where: { userId: user.id }, attributes: ['id'] });
    if (!existing) await ensureCustomer(user);
  }
}

module.exports = { createAccount, ensureCustomer, backfillCustomers };
