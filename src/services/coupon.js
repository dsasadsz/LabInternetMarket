const { pool } = require('../db/mysql');
const { Coupon, Customer } = require('../db/sequelize');
const { AppError } = require('../errors');

const COUPON_CATEGORIES = ['phones', 'laptops', 'accessories'];

// Часть суммы, к которой применяется купон: при ограничении по категории остальные товары не участвуют
function eligibleSubtotalFor(coupon, items) {
  const wanted = coupon.category || null;
  return (items || [])
    .filter((i) => i.available !== false && (!wanted || i.category === wanted))
    .reduce((sum, i) => sum + Number(i.price || 0) * Number(i.quantity || 0), 0);
}

function computeDiscount(coupon, eligibleSubtotal) {
  const eligible = Math.max(0, Number(eligibleSubtotal) || 0);
  const value = Number(coupon.discount) || 0;
  const raw = coupon.type === 'fixed' ? Math.min(value, eligible) : (eligible * value) / 100;
  return Math.round(raw * 100) / 100;
}

async function getRedemptionCounts(couponId, userId, executor = pool) {
  const [totalRows] = await executor.query('SELECT COUNT(*) AS cnt FROM coupon_redemptions WHERE coupon_id = ?', [couponId]);
  const [userRows] = await executor.query(
    'SELECT COUNT(*) AS cnt FROM coupon_redemptions WHERE coupon_id = ? AND user_id = ?',
    [couponId, userId]
  );
  return { totalCount: Number(totalRows[0].cnt), userCount: Number(userRows[0].cnt) };
}

// Проверяет правила купона и возвращает сумму скидки; назначенным купон считается, пока не израсходован по лимиту на пользователя
function assertCouponRules({ coupon, eligibleSubtotal, totalCount = 0, userCount = 0, assigned = false, now = new Date() }) {
  if (coupon.startsAt && now < new Date(coupon.startsAt)) throw new AppError(400, 'coupon.notStarted');
  if (coupon.endsAt && now > new Date(coupon.endsAt)) throw new AppError(400, 'coupon.expired');
  if (!assigned) {
    if (coupon.perUserLimit != null && userCount >= Number(coupon.perUserLimit)) throw new AppError(409, 'coupon.userLimit');
    throw new AppError(400, 'coupon.notAssigned');
  }
  const eligible = Number(eligibleSubtotal) || 0;
  if (coupon.category && eligible <= 0) throw new AppError(400, 'coupon.category');
  if (eligible < Number(coupon.minTotal || 0)) throw new AppError(400, 'coupon.minTotal');
  if (coupon.maxUses != null && totalCount >= Number(coupon.maxUses)) throw new AppError(409, 'coupon.limit');
  if (coupon.perUserLimit != null && userCount >= Number(coupon.perUserLimit)) throw new AppError(409, 'coupon.userLimit');
  return computeDiscount(coupon, eligible);
}

// Предварительная проверка для корзины: назначение проверяется через связь customerCoupons, лимиты по таблице использований
async function evaluateCoupon({ code, userId, items }) {
  const coupon = await Coupon.findOne({ where: { code } });
  if (!coupon) throw new AppError(404, 'nf.coupon');
  const customer = await Customer.findOne({ where: { userId } });
  const assigned = customer ? await customer.hasCoupon(coupon) : false;
  const eligible = eligibleSubtotalFor(coupon.toJSON(), items);
  const { totalCount, userCount } = await getRedemptionCounts(coupon.id, userId);
  const discount = assertCouponRules({ coupon: coupon.toJSON(), eligibleSubtotal: eligible, totalCount, userCount, assigned });
  return { coupon, customer, discount, eligibleSubtotal: eligible };
}

// Проверяет и приводит тело запроса создания или изменения купона к полям модели
function parseCouponBody(body = {}, existing = null) {
  const errors = [];
  const isCreate = !existing;

  let type = existing?.type || 'percent';
  if (body.type !== undefined && body.type !== '' && body.type !== null) {
    if (!['percent', 'fixed'].includes(body.type)) errors.push('v.coupon.type');
    else type = body.type;
  }

  const rawValue = body.discount ?? body.value ?? body.amount ?? body.discountValue;
  let discount = existing ? Number(existing.discount) : NaN;
  if (rawValue !== undefined && rawValue !== '' && rawValue !== null) discount = Number(rawValue);
  if (!Number.isFinite(discount) || discount < 1) errors.push('v.coupon.value');
  else if (type === 'percent' && discount > 90) errors.push('v.coupon.discount');

  let minTotal = existing ? Number(existing.minTotal || 0) : 0;
  if (body.minTotal !== undefined && body.minTotal !== '' && body.minTotal !== null) minTotal = Number(body.minTotal);
  if (!Number.isFinite(minTotal) || minTotal < 0) errors.push('v.coupon.minTotal');

  const parseDate = (value, fallback) => {
    if (value === undefined) return fallback;
    if (value === '' || value === null) return null;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? 'invalid' : date;
  };
  const startsAt = parseDate(body.startsAt, existing?.startsAt || null);
  const endsAt = parseDate(body.endsAt, existing?.endsAt || null);
  if (startsAt === 'invalid' || endsAt === 'invalid') errors.push('v.coupon.dates');
  else if (startsAt && endsAt && new Date(endsAt) <= new Date(startsAt)) errors.push('v.coupon.dates');

  let category = existing?.category || null;
  if (body.category !== undefined) {
    category = body.category === '' || body.category === null ? null : String(body.category);
    if (category && !COUPON_CATEGORIES.includes(category)) errors.push('v.coupon.category');
  }

  const parseLimit = (value, fallback) => {
    if (value === undefined) return fallback;
    if (value === '' || value === null) return null;
    const num = Number(value);
    return Number.isInteger(num) && num > 0 ? num : 'invalid';
  };
  const maxUses = parseLimit(body.maxUses, existing?.maxUses ?? null);
  const perUserLimit = parseLimit(body.perUserLimit, isCreate ? 1 : (existing?.perUserLimit ?? null));
  if (maxUses === 'invalid' || perUserLimit === 'invalid') errors.push('v.coupon.limit');

  let code = existing?.code || '';
  if (body.code !== undefined) code = String(body.code || '').trim();
  if (!code) errors.push('v.coupon.code');

  if (errors.length) throw new AppError(422, 'err.validation', errors);
  return { code, discount, type, minTotal, startsAt, endsAt, category, maxUses, perUserLimit };
}

module.exports = { COUPON_CATEGORIES, eligibleSubtotalFor, computeDiscount, getRedemptionCounts, assertCouponRules, evaluateCoupon, parseCouponBody };
