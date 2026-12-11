// Бизнес-ошибка с HTTP-кодом; message это ключ из src/messages.js
class AppError extends Error {
  constructor(status, message, details, params) {
    super(message);
    this.status = status;
    this.details = details;
    this.params = params;
  }
}

// Передает ошибки async-обработчиков в общий обработчик ошибок
const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next);

module.exports = { AppError, wrap };
