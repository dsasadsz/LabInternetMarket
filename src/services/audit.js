const { pool } = require('../db/mysql');

// Записывает административное действие; падение аудита не должно ломать основное действие
async function logAudit(adminId, action, target) {
  try {
    await pool.query('INSERT INTO audit_log (admin_id, action, target) VALUES (?, ?, ?)', [adminId, action, String(target ?? '')]);
  } catch (e) {
    console.error('Audit:', e.message);
  }
}

module.exports = { logAudit };
