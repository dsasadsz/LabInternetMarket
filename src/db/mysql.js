// ЛР 7, глава 7 (MySQL, драйвер mysql2).
// 7.1 Подключение: в init() используется mysql.createConnection - одиночное соединение, которое нужно один раз,
//     чтобы создать базы shop_mysql и shop_seq, и сразу закрывается через conn.end().
// 7.3 Promise API: подключается mysql2/promise, поэтому все запросы пишутся через async/await, а не через callback.
// 7.5 Пул подключений: mysql.createPool держит до 10 готовых соединений и раздает их запросам приложения
//     (pool.query сам берет и возвращает соединение), поэтому каждый запрос не открывает новое подключение.
// 7.2 Выполнение запросов: init() выполняет CREATE TABLE IF NOT EXISTS для orders, order_items, cart_items,
//     audit_log и других таблиц, а addColumnIfMissing добавляет колонки к уже существующим базам.
// Значения в запросах всегда передаются плейсхолдерами "?", что защищает от SQL-инъекций.
// SELECT/INSERT/UPDATE/DELETE по этим таблицам выполняются в src/routes/orders.js (7.4, 7.6).
const mysql = require('mysql2/promise');

const cfg = {
  host: process.env.MYSQL_HOST || '127.0.0.1',
  user: process.env.MYSQL_USER || 'root',
  password: process.env.MYSQL_PASSWORD || ''
};

// Пул подключений для запросов приложения
const pool = mysql.createPool({ ...cfg, database: 'shop_mysql', connectionLimit: 10 });

// Создает базы и таблицы магазина; миграция идемпотентна и применима к базам старой версии
async function init() {
  const conn = await mysql.createConnection(cfg);
  await conn.query('CREATE DATABASE IF NOT EXISTS shop_mysql');
  await conn.query('CREATE DATABASE IF NOT EXISTS shop_seq');
  await conn.end();

  // Старая таблица заказов с одной записью товара заменяется новой схемой; строки старой версии в dev отбрасываются
  let legacyCols = [];
  try {
    [legacyCols] = await pool.query("SHOW COLUMNS FROM orders LIKE 'product_id'");
  } catch (e) {
    if (e.code !== 'ER_NO_SUCH_TABLE') throw e;
  }
  if (legacyCols.length) {
    await pool.query('DROP TABLE IF EXISTS order_items');
    await pool.query('DROP TABLE IF EXISTS orders');
  }

  await pool.query(`CREATE TABLE IF NOT EXISTS orders (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NULL,
    status ENUM('new','paid','shipped','delivered','cancelled') NOT NULL DEFAULT 'new',
    subtotal DECIMAL(12,2) NOT NULL DEFAULT 0,
    discount DECIMAL(12,2) NOT NULL DEFAULT 0,
    total DECIMAL(12,2) NOT NULL DEFAULT 0,
    coupon_code VARCHAR(100) NULL,
    ship_phone VARCHAR(30) NULL,
    ship_address VARCHAR(500) NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_orders_user (user_id)
  )`);

  // Расширение ENUM у существующей таблицы: CREATE TABLE IF NOT EXISTS уже созданную таблицу не меняет
  await pool.query("ALTER TABLE orders MODIFY status ENUM('new','paid','shipped','delivered','cancelled') NOT NULL DEFAULT 'new'");

  // История смен статуса нужна для временной шкалы заказа в интерфейсе
  await pool.query(`CREATE TABLE IF NOT EXISTS order_status_history (
    id INT AUTO_INCREMENT PRIMARY KEY,
    order_id INT NOT NULL,
    status VARCHAR(30) NOT NULL,
    actor_id INT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_order_status_history_order (order_id),
    CONSTRAINT fk_order_status_history_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
  )`);
  await pool.query(`INSERT INTO order_status_history (order_id, status, actor_id, created_at)
    SELECT o.id, o.status, o.user_id, o.created_at FROM orders o
    WHERE NOT EXISTS (SELECT 1 FROM order_status_history h WHERE h.order_id = o.id)`);

  await pool.query(`CREATE TABLE IF NOT EXISTS order_items (
    id INT AUTO_INCREMENT PRIMARY KEY,
    order_id INT NOT NULL,
    product_id VARCHAR(24) NOT NULL,
    seller_id INT NULL,
    title TEXT NULL,
    unit_price DECIMAL(12,2) NOT NULL DEFAULT 0,
    quantity INT NOT NULL DEFAULT 1,
    INDEX idx_order_items_order (order_id),
    INDEX idx_order_items_product (product_id),
    INDEX idx_order_items_seller (seller_id),
    CONSTRAINT fk_order_items_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
  )`);

  await pool.query(`CREATE TABLE IF NOT EXISTS audit_log (
    id INT AUTO_INCREMENT PRIMARY KEY,
    admin_id INT NOT NULL,
    action VARCHAR(100) NOT NULL,
    target VARCHAR(255) NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_audit_created (created_at)
  )`);

  await pool.query(`CREATE TABLE IF NOT EXISTS favorites (
    user_id INT NOT NULL,
    product_id VARCHAR(24) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, product_id),
    INDEX idx_favorites_product (product_id)
  )`);

  await pool.query(`CREATE TABLE IF NOT EXISTS cart_items (
    user_id INT NOT NULL,
    product_id VARCHAR(24) NOT NULL,
    quantity INT NOT NULL DEFAULT 1,
    reserved_until DATETIME NULL,
    PRIMARY KEY (user_id, product_id),
    INDEX idx_cart_items_product (product_id)
  )`);
  await addColumnIfMissing('shop_mysql', 'cart_items', 'reserved_until', 'DATETIME NULL');

  // Использование купонов пишется в момент оформления заказа, внутри той же транзакции
  await pool.query(`CREATE TABLE IF NOT EXISTS coupon_redemptions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    coupon_id INT NOT NULL,
    user_id INT NOT NULL,
    order_id INT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_coupon_redemptions_coupon (coupon_id),
    INDEX idx_coupon_redemptions_user (coupon_id, user_id),
    UNIQUE KEY uq_coupon_redemptions_order (coupon_id, order_id),
    CONSTRAINT fk_coupon_redemptions_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
  )`);

  await pool.query(`CREATE TABLE IF NOT EXISTS payments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    order_id INT NOT NULL,
    provider VARCHAR(30) NOT NULL,
    status ENUM('pending','paid','failed','refunded') NOT NULL DEFAULT 'pending',
    amount DECIMAL(12,2) NOT NULL DEFAULT 0,
    currency VARCHAR(10) NOT NULL DEFAULT 'KZT',
    idempotency_key VARCHAR(100) NOT NULL,
    external_id VARCHAR(150) NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_payments_idempotency (idempotency_key),
    INDEX idx_payments_order (order_id),
    INDEX idx_payments_external (external_id),
    CONSTRAINT fk_payments_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
  )`);

  await pool.query(`CREATE TABLE IF NOT EXISTS payment_events (
    id INT AUTO_INCREMENT PRIMARY KEY,
    provider VARCHAR(30) NOT NULL,
    provider_event_id VARCHAR(150) NOT NULL,
    payment_id INT NULL,
    payload TEXT NULL,
    processed_at TIMESTAMP NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_payment_events_provider_event (provider, provider_event_id),
    INDEX idx_payment_events_payment (payment_id),
    CONSTRAINT fk_payment_events_payment FOREIGN KEY (payment_id) REFERENCES payments(id) ON DELETE SET NULL
  )`);

  // Правила купонов лежат в shop_seq рядом с таблицей coupons; в production Sequelize не делает alter, поэтому столбцы добавляются здесь
  await addColumnIfMissing('shop_seq', 'coupons', 'type', "ENUM('percent','fixed') NOT NULL DEFAULT 'percent'");
  await addColumnIfMissing('shop_seq', 'coupons', 'minTotal', 'DECIMAL(12,2) NOT NULL DEFAULT 0');
  await addColumnIfMissing('shop_seq', 'coupons', 'startsAt', 'DATETIME NULL');
  await addColumnIfMissing('shop_seq', 'coupons', 'endsAt', 'DATETIME NULL');
  await addColumnIfMissing('shop_seq', 'coupons', 'category', 'VARCHAR(30) NULL');
  await addColumnIfMissing('shop_seq', 'coupons', 'maxUses', 'INT NULL');
  await addColumnIfMissing('shop_seq', 'coupons', 'perUserLimit', 'INT NOT NULL DEFAULT 1');

  // Вопросы о товаре хранятся в shop_seq; таблица создается здесь же, чтобы работать и в production без alter-синхронизации
  await pool.query(`CREATE TABLE IF NOT EXISTS shop_seq.product_questions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    productId VARCHAR(24) NOT NULL,
    userId INT NOT NULL,
    sellerId INT NULL,
    question TEXT NOT NULL,
    answer TEXT NULL,
    answeredBy INT NULL,
    answeredAt DATETIME NULL,
    status ENUM('pending','answered') NOT NULL DEFAULT 'pending',
    createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_product_questions_product (productId),
    INDEX idx_product_questions_user (userId),
    INDEX idx_product_questions_seller_status (sellerId, status)
  )`);

  // Поля безопасности, верификации и 2FA в shop_seq.users; в production Sequelize не делает alter
  await addColumnIfMissing('shop_seq', 'users', 'sellerVerified', 'TINYINT(1) NOT NULL DEFAULT 0');
  await addColumnIfMissing('shop_seq', 'users', 'failedLoginCount', 'INT NOT NULL DEFAULT 0');
  await addColumnIfMissing('shop_seq', 'users', 'lockedUntil', 'DATETIME NULL');
  await addColumnIfMissing('shop_seq', 'users', 'totpSecret', 'TEXT NULL');
  await addColumnIfMissing('shop_seq', 'users', 'totpEnabled', 'TINYINT(1) NOT NULL DEFAULT 0');
  await addColumnIfMissing('shop_seq', 'users', 'recoveryCodes', 'TEXT NULL');

  // Легкий счетчик просмотров товаров для конверсии в аналитике продавца
  await pool.query(`CREATE TABLE IF NOT EXISTS product_views (
    product_id VARCHAR(24) PRIMARY KEY,
    views INT NOT NULL DEFAULT 0
  )`);

  // Запросы на возврат и сообщения по ним
  await pool.query(`CREATE TABLE IF NOT EXISTS return_requests (
    id INT AUTO_INCREMENT PRIMARY KEY,
    order_item_id INT NOT NULL,
    order_id INT NOT NULL,
    buyer_id INT NOT NULL,
    seller_id INT NULL,
    product_id VARCHAR(24) NOT NULL,
    reason VARCHAR(500) NOT NULL,
    status ENUM('pending','seller_approved','seller_rejected','escalated','approved','rejected') NOT NULL DEFAULT 'pending',
    seller_decision ENUM('approve','reject') NULL,
    admin_decision ENUM('approve','reject') NULL,
    amount DECIMAL(12,2) NOT NULL DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_return_requests_buyer (buyer_id),
    INDEX idx_return_requests_seller_status (seller_id, status),
    INDEX idx_return_requests_item (order_item_id),
    CONSTRAINT fk_return_requests_item FOREIGN KEY (order_item_id) REFERENCES order_items(id) ON DELETE CASCADE,
    CONSTRAINT fk_return_requests_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
  )`);

  await pool.query(`CREATE TABLE IF NOT EXISTS return_messages (
    id INT AUTO_INCREMENT PRIMARY KEY,
    return_id INT NOT NULL,
    sender_id INT NOT NULL,
    sender_role ENUM('buyer','seller','admin') NOT NULL,
    text VARCHAR(1000) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_return_messages_return (return_id),
    CONSTRAINT fk_return_messages_return FOREIGN KEY (return_id) REFERENCES return_requests(id) ON DELETE CASCADE
  )`);

  // Журнал продавца: записи не правятся, исправления оформляются новыми записями; сумма со знаком, баланс это сумма
  await pool.query(`CREATE TABLE IF NOT EXISTS ledger_entries (
    id INT AUTO_INCREMENT PRIMARY KEY,
    seller_id INT NOT NULL,
    order_id INT NULL,
    order_item_id INT NULL,
    return_id INT NULL,
    type ENUM('sale','commission','refund','payout') NOT NULL,
    amount DECIMAL(12,2) NOT NULL DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_ledger_seller (seller_id, created_at),
    INDEX idx_ledger_order (order_id),
    UNIQUE KEY uq_ledger_item_type (order_item_id, type),
    CONSTRAINT fk_ledger_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
    CONSTRAINT fk_ledger_item FOREIGN KEY (order_item_id) REFERENCES order_items(id) ON DELETE CASCADE,
    CONSTRAINT fk_ledger_return FOREIGN KEY (return_id) REFERENCES return_requests(id) ON DELETE SET NULL
  )`);

  // Заявки на верификацию продавца; файлы документов лежат вне публичной папки uploads
  await pool.query(`CREATE TABLE IF NOT EXISTS seller_verifications (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
    comment VARCHAR(500) NULL,
    document_path VARCHAR(255) NULL,
    reviewed_by INT NULL,
    reviewed_at TIMESTAMP NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_seller_verifications_user (user_id),
    INDEX idx_seller_verifications_status (status)
  )`);

  await pool.query(`CREATE TABLE IF NOT EXISTS subscribers (
    id INT AUTO_INCREMENT PRIMARY KEY,
    email VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_subscribers_email (email)
  )`);
}

async function addColumnIfMissing(schema, table, column, definition) {
  const [rows] = await pool.query(
    'SELECT COUNT(*) AS cnt FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = ?',
    [schema, table, column]
  );
  if (!Number(rows[0].cnt)) {
    await pool.query(`ALTER TABLE \`${schema}\`.\`${table}\` ADD COLUMN \`${column}\` ${definition}`);
  }
}

module.exports = { pool, init, cfg, addColumnIfMissing };
