/**
 * Сервис аутентификации через Google OAuth 2.0, email/password и JWT.
 */
const axios = require('axios');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const prisma = require('../utils/prisma');
const { AppError } = require('../middleware/error.middleware');

const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GOOGLE_USERINFO_URL = 'https://www.googleapis.com/oauth2/v2/userinfo';

/**
 * Обменивает authorization code на профиль Google и создаёт/обновляет пользователя в БД.
 * @param {string} code - Authorization code от Google OAuth
 * @returns {Promise<{user: object, accessToken: string, refreshToken: string}>}
 */
async function googleCallback(code) {
  // 1. Обмен code на токены Google
  const tokenResponse = await axios.post(GOOGLE_TOKEN_URL, {
    code,
    client_id: process.env.GOOGLE_CLIENT_ID,
    client_secret: process.env.GOOGLE_CLIENT_SECRET,
    redirect_uri: process.env.GOOGLE_REDIRECT_URI,
    grant_type: 'authorization_code',
  });

  const { access_token } = tokenResponse.data;

  // 2. Получение профиля пользователя
  const profileResponse = await axios.get(GOOGLE_USERINFO_URL, {
    headers: { Authorization: `Bearer ${access_token}` },
  });

  const { email, name, picture } = profileResponse.data;

  // 3. Upsert пользователя (найти или создать)
  let user = await prisma.user.findUnique({ where: { email } });

  if (!user) {
    // Генерируем уникальный nickname из имени
    const baseNickname = name.replace(/[^a-zA-Z0-9]/g, '').toLowerCase().slice(0, 20) || 'user';
    let nickname = baseNickname;
    let counter = 1;
    while (await prisma.user.findUnique({ where: { nickname } })) {
      nickname = `${baseNickname}${counter++}`;
    }

    user = await prisma.user.create({
      data: {
        email,
        fullName: name,
        nickname,
        avatarUrl: picture || null,
        playerStats: { create: {} }, // создаём пустую статистику
      },
    });
  }

  // 4. Генерация токенов
  const { accessToken, refreshToken } = generateTokens(user.id);

  return { user, accessToken, refreshToken };
}

/**
 * Генерирует пару JWT токенов: access (1 час) и refresh (7 дней).
 * @param {string} userId - ID пользователя
 * @returns {{ accessToken: string, refreshToken: string }}
 */
function generateTokens(userId) {
  const accessToken = jwt.sign(
    { userId },
    process.env.JWT_SECRET,
    { expiresIn: '1h' }
  );

  const refreshToken = jwt.sign(
    { userId },
    process.env.JWT_REFRESH_SECRET,
    { expiresIn: '7d' }
  );

  return { accessToken, refreshToken };
}

/**
 * Верифицирует access JWT токен.
 * @param {string} token - JWT токен
 * @returns {object} payload токена
 * @throws {AppError} если токен невалиден или истёк
 */
function verifyToken(token) {
  try {
    return jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    throw new AppError('Недействительный или истёкший токен', 'UNAUTHORIZED');
  }
}

/**
 * Обновляет access токен по refresh токену из cookie.
 * @param {string} refreshToken - Refresh JWT токен
 * @returns {{ accessToken: string, refreshToken: string }}
 * @throws {AppError} если refresh токен невалиден
 */
async function refreshAccessToken(refreshToken) {
  let payload;
  try {
    payload = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);
  } catch {
    throw new AppError('Недействительный refresh токен', 'UNAUTHORIZED');
  }

  const user = await prisma.user.findUnique({ where: { id: payload.userId } });
  if (!user) {
    throw new AppError('Пользователь не найден', 'UNAUTHORIZED');
  }
  if (user.isBlocked) {
    throw new AppError('Аккаунт заблокирован', 'USER_BLOCKED');
  }

  return generateTokens(user.id);
}

/**
 * Регистрация нового пользователя по email и паролю.
 */
async function register({ email, password, nickname, fullName }) {
  // Проверка уникальности email
  const existingEmail = await prisma.user.findUnique({ where: { email } });
  if (existingEmail) throw new AppError('Email уже занят', 'VALIDATION_ERROR');

  // Проверка уникальности nickname
  const existingNick = await prisma.user.findUnique({ where: { nickname } });
  if (existingNick) throw new AppError('Никнейм уже занят', 'VALIDATION_ERROR');

  const passwordHash = await bcrypt.hash(password, 10);

  // Первый пользователь — сразу админ и организатор
  const userCount = await prisma.user.count();
  const isFirstUser = userCount === 0;

  const user = await prisma.user.create({
    data: {
      email,
      passwordHash,
      nickname,
      fullName: fullName || nickname,
      isAdmin: isFirstUser,
      isOrganizer: isFirstUser,
      playerStats: { create: {} },
    },
  });

  const tokens = generateTokens(user.id);
  return { user, ...tokens };
}

/**
 * Вход по email и паролю.
 */
async function login({ email, password }) {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !user.passwordHash) {
    throw new AppError('Неверный email или пароль', 'UNAUTHORIZED');
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) throw new AppError('Неверный email или пароль', 'UNAUTHORIZED');

  if (user.isBlocked) throw new AppError('Аккаунт заблокирован', 'USER_BLOCKED');

  const tokens = generateTokens(user.id);
  return { user, ...tokens };
}

module.exports = { googleCallback, generateTokens, verifyToken, refreshAccessToken, register, login };
