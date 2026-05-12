/**
 * Middleware для проверки ролей пользователя.
 * Должен применяться после authenticate middleware.
 */
const { AppError } = require('./error.middleware');

/**
 * Проверяет, что текущий пользователь является организатором (isOrganizer = true).
 * Иначе выбрасывает AppError с кодом FORBIDDEN.
 *
 * @param {import('express').Request} req - Объект запроса
 * @param {import('express').Response} res - Объект ответа
 * @param {import('express').NextFunction} next - Следующий middleware
 */
function requireOrganizer(req, res, next) {
  if (!req.user || (!req.user.isOrganizer && !req.user.isAdmin)) {
    return next(new AppError('Недостаточно прав: требуется роль организатора', 'FORBIDDEN'));
  }
  next();
}

/**
 * Проверяет, что текущий пользователь является администратором (isAdmin = true).
 * Иначе выбрасывает AppError с кодом FORBIDDEN.
 *
 * @param {import('express').Request} req - Объект запроса
 * @param {import('express').Response} res - Объект ответа
 * @param {import('express').NextFunction} next - Следующий middleware
 */
function requireAdmin(req, res, next) {
  if (!req.user || !req.user.isAdmin) {
    return next(new AppError('Недостаточно прав: требуется роль администратора', 'FORBIDDEN'));
  }
  next();
}

module.exports = { requireOrganizer, requireAdmin };
