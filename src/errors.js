// ЛР 8, задание 2: бизнес-ошибки. AppError хранит HTTP-код и ключ сообщения; код 400, 401, 403, 404, 409, 422, 429, 500 или 503
// выбирается в месте, где нарушено правило (например, 409 при нехватке товара, 403 при нехватке прав).
// Класс бросается через throw new AppError(код, ключ), а единый обработчик в конце server.js
// переводит сообщение на язык пользователя и возвращает JSON { status, message, details }.
// Бизнес-ошибка с HTTP-кодом; message это ключ из src/messages.js
class AppError extends Error {
  constructor(status, message, details, params) {
    super(message);
    this.status = status;
    this.details = details;
    this.params = params;
  }
}

// Передает ошибки async-обработчиков в общий обработчик ошибок: в Express 4 отклоненный Promise иначе не доходит до next(err)
const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next);

module.exports = { AppError, wrap };
