/**
 * Маршруты аутентификации через Google OAuth 2.0 и email/password.
 */
const express = require('express');
const router = express.Router();
const authService = require('../services/auth.service');
const { AppError } = require('../middleware/error.middleware');

const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax',
  maxAge: 7 * 24 * 60 * 60 * 1000,
};

/** POST /api/auth/register — регистрация по email/password */
router.post('/register', async (req, res, next) => {
  try {
    const { email, password, nickname, fullName } = req.body;
    if (!email || !password || !nickname) {
      throw new AppError('email, password и nickname обязательны', 'VALIDATION_ERROR');
    }
    if (password.length < 6) {
      throw new AppError('Пароль минимум 6 символов', 'VALIDATION_ERROR');
    }
    const { user, accessToken, refreshToken } = await authService.register({ email, password, nickname, fullName });
    res.cookie('refreshToken', refreshToken, COOKIE_OPTIONS);
    res.status(201).json({ user, accessToken });
  } catch (err) {
    next(err);
  }
});

/** POST /api/auth/login — вход по email/password */
router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      throw new AppError('email и password обязательны', 'VALIDATION_ERROR');
    }
    const { user, accessToken, refreshToken } = await authService.login({ email, password });
    res.cookie('refreshToken', refreshToken, COOKIE_OPTIONS);
    res.json({ user, accessToken });
  } catch (err) {
    next(err);
  }
});

/** GET /api/auth/google — редирект на Google OAuth */
router.get('/google', (req, res) => {
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID,
    redirect_uri: process.env.GOOGLE_REDIRECT_URI,
    response_type: 'code',
    scope: 'email profile',
    access_type: 'offline',
  });
  res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params}`);
});

/**
 * GET /api/auth/google/callback
 * Обработка callback от Google OAuth.
 * Устанавливает refresh token в httpOnly cookie.
 */
router.get('/google/callback', async (req, res, next) => {
  try {
    const { code } = req.query;
    if (!code) throw new AppError('Authorization code отсутствует', 'UNAUTHORIZED');

    const { user, accessToken, refreshToken } = await authService.googleCallback(code);

    res.cookie('refreshToken', refreshToken, COOKIE_OPTIONS);

    // Редирект на фронтенд с access токеном в query (фронтенд сохранит в памяти)
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost';
    res.redirect(`${frontendUrl}/auth/callback?token=${accessToken}`);
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/auth/refresh
 * Обновление access токена по refresh токену из cookie.
 */
router.post('/refresh', async (req, res, next) => {
  try {
    const { refreshToken } = req.cookies;
    if (!refreshToken) throw new AppError('Refresh токен отсутствует', 'UNAUTHORIZED');

    const tokens = await authService.refreshAccessToken(refreshToken);

    res.cookie('refreshToken', tokens.refreshToken, COOKIE_OPTIONS);
    res.json({ accessToken: tokens.accessToken });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/auth/logout
 * Выход из системы — очистка refresh token cookie.
 */
router.post('/logout', (req, res) => {
  res.clearCookie('refreshToken');
  res.json({ message: 'Выход выполнен успешно' });
});

module.exports = router;
