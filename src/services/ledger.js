const { pool } = require('../db/mysql');
const { AppError } = require('../errors');

function commissionPercent() {
  const parsed = Number(process.env.COMMISSION_PERCENT);
  if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 100) return parsed;
  return 10;
}

function round2(value) {
  return Math.round(Number(value) * 100) / 100;
}

// Проводки ставятся при переходе заказа в delivered: продажа плюс комиссия на каждую позицию.
// Уникальный ключ (order_item_id, type) делает повторную проводку безопасной.
async function bookOrderDelivered(orderId) {
  const [items] = await pool.query('SELECT * FROM order_items WHERE order_id = ?', [orderId]);
  const rate = commissionPercent();
  for (const item of items) {
    if (!item.seller_id) continue;
    const gross = round2(Number(item.unit_price) * Number(item.quantity));
    const commission = round2((gross * rate) / 100);
    await pool.query(
      'INSERT IGNORE INTO ledger_entries (seller_id, order_id, order_item_id, type, amount) VALUES (?, ?, ?, ?, ?)',
      [item.seller_id, orderId, item.id, 'sale', gross]
    );
    await pool.query(
      'INSERT IGNORE INTO ledger_entries (seller_id, order_id, order_item_id, type, amount) VALUES (?, ?, ?, ?, ?)',
      [item.seller_id, orderId, item.id, 'commission', -commission]
    );
  }
}

// Обратная проводка при одобренном возврате: одна запись refund на чистую сумму возвращает баланс позиции к нулю
async function reverseItem(itemId, returnId) {
  const [[item]] = await pool.query('SELECT * FROM order_items WHERE id = ?', [itemId]);
  if (!item || !item.seller_id) return false;
  const [[sale]] = await pool.query(
    "SELECT id, amount FROM ledger_entries WHERE order_item_id = ? AND type = 'sale'",
    [item.id]
  );
  if (!sale) return false;
  const [[commissionRow]] = await pool.query(
    "SELECT amount FROM ledger_entries WHERE order_item_id = ? AND type = 'commission'",
    [item.id]
  );
  const gross = Number(sale.amount);
  const commission = commissionRow ? Math.abs(Number(commissionRow.amount)) : round2((gross * commissionPercent()) / 100);
  const net = round2(gross - commission);
  const [inserted] = await pool.query(
    'INSERT IGNORE INTO ledger_entries (seller_id, order_id, order_item_id, return_id, type, amount) VALUES (?, ?, ?, ?, ?, ?)',
    [item.seller_id, item.order_id, item.id, returnId, 'refund', -net]
  );
  return inserted.affectedRows > 0;
}

async function sellerBalance(sellerId) {
  const [[row]] = await pool.query(
    'SELECT COALESCE(SUM(amount), 0) AS balance FROM ledger_entries WHERE seller_id = ?',
    [sellerId]
  );
  return round2(row.balance);
}

async function recordPayout(sellerId, amount) {
  const value = round2(amount);
  if (!Number.isFinite(value) || value <= 0) throw new AppError(422, 'err.validation', ['payout.amount']);
  const balance = await sellerBalance(sellerId);
  if (value > balance) throw new AppError(409, 'payout.balance');
  const [inserted] = await pool.query(
    "INSERT INTO ledger_entries (seller_id, type, amount) VALUES (?, 'payout', ?)",
    [sellerId, -value]
  );
  return { id: inserted.insertId, sellerId, amount: value, balance: round2(balance - value) };
}

module.exports = { commissionPercent, bookOrderDelivered, reverseItem, sellerBalance, recordPayout, round2 };
