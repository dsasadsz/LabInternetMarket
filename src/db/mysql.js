const mysql = require('mysql2/promise');

const cfg = {
  host: process.env.MYSQL_HOST || '127.0.0.1',
  user: process.env.MYSQL_USER || 'root',
  password: process.env.MYSQL_PASSWORD || ''
};

// Пул подключений для запросов приложения
const pool = mysql.createPool({ ...cfg, database: 'shop_mysql', connectionLimit: 10 });

// Создает базы и таблицу заказов; одиночное соединение закрывается после настройки
async function init() {
  const conn = await mysql.createConnection(cfg);
  await conn.query('CREATE DATABASE IF NOT EXISTS shop_mysql');
  await conn.query('CREATE DATABASE IF NOT EXISTS shop_seq');
  await conn.end();

  await pool.query(`CREATE TABLE IF NOT EXISTS orders (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NULL,
    product_id VARCHAR(24) NOT NULL,
    customer VARCHAR(50) NOT NULL,
    quantity INT NOT NULL,
    total DECIMAL(12,2) NOT NULL,
    status ENUM('new','paid','shipped') NOT NULL DEFAULT 'new',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )`);

  // Добавляет user_id в таблицу, созданную более ранней версией проекта
  const [cols] = await pool.query("SHOW COLUMNS FROM orders LIKE 'user_id'");
  if (!cols.length) await pool.query('ALTER TABLE orders ADD COLUMN user_id INT NULL AFTER id');
}

module.exports = { pool, init, cfg };
