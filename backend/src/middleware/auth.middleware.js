/**
 * Middleware для верификации JWT и загрузки текущего пользователя.
 */
const jwt = require('jsonwebtoken');
const prisma = require('../utils/prisma');
const { AppError } = require('./error.middleware');

/**
 * Верифицирует JWT из заголовка Authorization: Bearer <token>,
 * загружает пользователя из БД и добавляет его в req.user.
 * Если пользователь заблокирован — выбрасывает AppError с кодом USER_BLOCKED.
 *
 * @param {import('express').Request} req - Объект запроса
 * @param {import('express').Response} res - Объект ответа
 * @param {import('express').NextFunction} next - Следующий middleware
 */
async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers['authorization'];
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppError('Токен авторизации отсутствует', 'UNAUTHORIZED');
    }

    const token = authHeader.slice(7);
    let payload;
    try {
      payload = jwt.verify(token, process.env.JWT_SECRET);
    } catch {
      throw new AppError('Недействительный или истёкший токен', 'UNAUTHORIZED');
    }

    const user = await prisma.user.findUnique({ where: { id: payload.userId } });
    if (!user) {
      throw new AppError('Пользователь не найден', 'UNAUTHORIZED');
    }

    if (user.isBlocked) {
      throw new AppError('Аккаунт заблокирован', 'USER_BLOCKED');
    }

    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

module.exports = { authenticate };
