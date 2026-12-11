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
    status ENUM('new','paid','shipped') NOT NULL DEFAULT 'new',
    subtotal DECIMAL(12,2) NOT NULL DEFAULT 0,
    discount DECIMAL(12,2) NOT NULL DEFAULT 0,
    total DECIMAL(12,2) NOT NULL DEFAULT 0,
    coupon_code VARCHAR(100) NULL,
    ship_phone VARCHAR(30) NULL,
    ship_address VARCHAR(500) NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_orders_user (user_id)
  )`);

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

  await pool.query(`CREATE TABLE IF NOT EXISTS cart_items (
    user_id INT NOT NULL,
    product_id VARCHAR(24) NOT NULL,
    quantity INT NOT NULL DEFAULT 1,
    PRIMARY KEY (user_id, product_id),
    INDEX idx_cart_items_product (product_id)
  )`);
}

module.exports = { pool, init, cfg };
