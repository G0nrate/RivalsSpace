/**
 * Централизованная обработка ошибок приложения.
 * Содержит класс AppError и Express error-handler middleware.
 */

/**
 * Коды ошибок приложения и соответствующие HTTP-статусы.
 */
const ERROR_STATUS_MAP = {
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  USER_BLOCKED: 403,
  INSUFFICIENT_BALANCE: 400,
  MATCH_FULL: 409,
  VALIDATION_ERROR: 400,
  NOT_FOUND: 404,
  MAIL_NOT_CONFIGURED: 503,
  SMTP_ERROR: 503,
};

/**
 * Класс для создания структурированных ошибок приложения.
 * @extends Error
 */
class AppError extends Error {
  /**
   * @param {string} message - Сообщение об ошибке
   * @param {string} code - Код ошибки (например, 'NOT_FOUND', 'UNAUTHORIZED')
   * @param {number} [statusCode] - HTTP-статус (определяется автоматически по коду, если не указан)
   */
  constructor(message, code, statusCode) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.statusCode = statusCode || ERROR_STATUS_MAP[code] || 500;
  }
}

const { createLogger } = require('../utils/logger');
const logger = createLogger('ErrorHandler');

/**
 * Express middleware для централизованной обработки ошибок.
 * Должен подключаться последним в цепочке middleware.
 *
 * @param {Error} err - Объект ошибки
 * @param {import('express').Request} req - Объект запроса
 * @param {import('express').Response} res - Объект ответа
 * @param {import('express').NextFunction} next - Следующий middleware
 */
function errorHandler(err, req, res, next) {
  if (err instanceof AppError) {
    // Логируем AppError с дополнительной информацией
    logger.error(`${err.code}: ${err.message}`, {
      statusCode: err.statusCode,
      path: req.path,
      method: req.method,
      userId: req.user?.id,
    });
    
    return res.status(err.statusCode).json({
      error: err.code,
      message: err.message,
    });
  }

  // Неизвестная ошибка — логируем с полной информацией и возвращаем 500
  logger.error('Internal server error', {
    message: err.message,
    stack: err.stack,
    path: req.path,
    method: req.method,
    userId: req.user?.id,
    body: req.body,
    query: req.query,
    params: req.params,
  });
  
  return res.status(500).json({
    error: 'INTERNAL_SERVER_ERROR',
    message: 'Внутренняя ошибка сервера',
  });
}

module.exports = { AppError, errorHandler };
