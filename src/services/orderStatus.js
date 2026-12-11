const { pool } = require('../db/mysql');
const Product = require('../models/product');
const { AppError } = require('../errors');

const STATUSES = ['new', 'paid', 'shipped', 'delivered', 'cancelled'];

// Единственное место, которое определяет разрешенные переходы статуса заказа.
// Отмену дополнительно выполняет cancelOrder ниже с возвратом остатков на склад.
const TRANSITIONS = {
  new: ['paid', 'cancelled'],
  paid: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: []
};

function canTransition(from, to) {
  return Boolean(TRANSITIONS[from]?.includes(to));
}

async function getHistory(executor, orderId) {
  const [rows] = await executor.query(
    'SELECT id, order_id, status, actor_id, created_at FROM order_status_history WHERE order_id = ? ORDER BY id',
    [orderId]
  );
  return rows;
}

async function recordHistory(executor, orderId, status, actorId) {
  await executor.query(
    'INSERT INTO order_status_history (order_id, status, actor_id) VALUES (?, ?, ?)',
    [orderId, status, actorId ?? null]
  );
}

// Меняет статус условным UPDATE по ожидаемому текущему значению: параллельные запросы не пропускают друг друга
async function changeOrderStatus({ orderId, to, actorId, executor = pool }) {
  const [rows] = await executor.query('SELECT status FROM orders WHERE id = ?', [orderId]);
  if (!rows.length) throw new AppError(404, 'nf.order');
  const from = rows[0].status;
  if (from === to) return { orderId, status: to, changed: false, history: await getHistory(executor, orderId) };
  if (!canTransition(from, to)) throw new AppError(409, 'conflict.orderStatus');

  const [updated] = await executor.query(
    'UPDATE orders SET status = ? WHERE id = ? AND status = ?',
    [to, orderId, from]
  );
  if (!updated.affectedRows) {
    const [fresh] = await executor.query('SELECT status FROM orders WHERE id = ?', [orderId]);
    if (fresh.length && fresh[0].status === to) {
      return { orderId, status: to, changed: false, history: await getHistory(executor, orderId) };
    }
    throw new AppError(409, 'conflict.orderStatus');
  }
  await recordHistory(executor, orderId, to, actorId);
  return { orderId, status: to, changed: true, history: await getHistory(executor, orderId) };
}

// Отмена: сначала условный UPDATE по статусам new и paid, затем возврат остатков.
// Повторный вызов при отмененном заказе не возвращает остатки второй раз.
async function cancelOrder({ orderId, actorId, executor = pool }) {
  const [rows] = await executor.query('SELECT * FROM orders WHERE id = ?', [orderId]);
  if (!rows.length) throw new AppError(404, 'nf.order');
  if (rows[0].status === 'cancelled') {
    return { orderId, status: 'cancelled', changed: false, history: await getHistory(executor, orderId) };
  }
  if (!['new', 'paid'].includes(rows[0].status)) throw new AppError(409, 'conflict.cancelled');

  const [items] = await executor.query('SELECT product_id, quantity FROM order_items WHERE order_id = ?', [orderId]);

  const [updated] = await executor.query(
    "UPDATE orders SET status = 'cancelled' WHERE id = ? AND status IN ('new', 'paid')",
    [orderId]
  );
  if (!updated.affectedRows) {
    const [fresh] = await executor.query('SELECT status FROM orders WHERE id = ?', [orderId]);
    if (fresh.length && fresh[0].status === 'cancelled') {
      return { orderId, status: 'cancelled', changed: false, history: await getHistory(executor, orderId) };
    }
    throw new AppError(409, 'conflict.cancelled');
  }

  await recordHistory(executor, orderId, 'cancelled', actorId);
  for (const item of items) {
    await Product.updateOne({ _id: item.product_id }, { $inc: { stock: item.quantity } });
  }
  return { orderId, status: 'cancelled', changed: true, history: await getHistory(executor, orderId) };
}

module.exports = { STATUSES, TRANSITIONS, canTransition, changeOrderStatus, cancelOrder, getHistory, recordHistory };
