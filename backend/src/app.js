/**
 * Конфигурация Express-приложения.
 * Подключает все middleware, маршруты и обработчик ошибок.
 */
const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');
const { errorHandler } = require('./middleware/error.middleware');

const app = express();

// --- Trust proxy для работы за nginx ---
app.set('trust proxy', true);

// --- CORS: разрешаем только фронтенд ---
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost',
  credentials: true,
}));

// --- Парсинг JSON и cookies (лимит 10mb для загрузки изображений) ---
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser());

// --- Rate limiting для авторизации: 20 запросов за 15 минут ---
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'TOO_MANY_REQUESTS', message: 'Слишком много запросов, попробуйте позже' },
});
app.use('/api/auth', authLimiter);

// --- Rate limiting для операций с балансом: 10 запросов за 1 минуту ---
const balanceLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'TOO_MANY_REQUESTS', message: 'Слишком много запросов, попробуйте позже' },
});
app.use('/api/users/me/balance', balanceLimiter);

// --- Базовый маршрут проверки работоспособности ---
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

// --- Маршруты аутентификации ---
const authRouter = require('./routes/auth.routes');
app.use('/api/auth', authRouter);

// --- Маршруты пользователей ---
const usersRouter = require('./routes/users.routes');
app.use('/api/users', usersRouter);

// --- Маршруты матчей ---
const matchesRouter = require('./routes/matches.routes');
app.use('/api/matches', matchesRouter);

// --- Маршруты уведомлений ---
const notificationsRouter = require('./routes/notifications.routes');
app.use('/api/notifications', notificationsRouter);

// --- Маршруты команд ---
const teamsRouter = require('./routes/teams.routes');
app.use('/api/teams', teamsRouter);

// --- Маршруты турниров ---
const tournamentsRouter = require('./routes/tournaments.routes');
app.use('/api/tournaments', tournamentsRouter);

// --- Маршруты лидерборда и городов ---
const leaderboardRouter = require('./routes/leaderboard.routes');
app.use('/api/leaderboard', leaderboardRouter);
app.use('/api/cities', require('./routes/cities.routes'));

// --- Площадки ---
app.use('/api/venues', require('./routes/venues.routes'));

// --- Промокоды ---
app.use('/api/promo', require('./routes/promo.routes'));

// --- Маршруты администратора ---
const adminRouter = require('./routes/admin.routes');
app.use('/api/admin', adminRouter);

// --- Социальные функции ---
app.use('/api/social', require('./routes/social.routes'));

// --- Централизованный обработчик ошибок (должен быть последним) ---
app.use(errorHandler);

module.exports = app;
