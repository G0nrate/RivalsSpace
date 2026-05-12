/**
 * Маршруты для управления профилем пользователя и балансом.
 */
const { Router } = require('express');
const { authenticate } = require('../middleware/auth.middleware');
const userService = require('../services/user.service');
const transactionService = require('../services/transaction.service');
const paymentService = require('../services/payment.service');
const matchService = require('../services/match.service');
const reputationService = require('../services/reputation.service');
const { AppError } = require('../middleware/error.middleware');

const router = Router();

/**
 * GET /api/users/me
 * Возвращает профиль текущего авторизованного пользователя.
 */
router.get('/me', authenticate, async (req, res, next) => {
  try {
    const user = await userService.getProfile(req.user.id);
    res.json(user);
  } catch (err) {
    next(err);
  }
});

/**
 * PATCH /api/users/me
 * Обновляет профиль текущего пользователя.
 * Тело: { nickname?, fullName?, age?, position?, cityId? }
 */
router.patch('/me', authenticate, async (req, res, next) => {
  try {
    const user = await userService.updateProfile(req.user.id, req.body);
    res.json(user);
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/users/me/avatar
 * Загружает аватар текущего пользователя.
 * Тело: { fileData: base64 }
 */
router.post('/me/avatar', authenticate, async (req, res, next) => {
  try {
    const { fileData } = req.body;
    const user = await userService.uploadAvatar(req.user.id, fileData);
    res.json(user);
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/users/me/organizer-request
 * Подаёт заявку на роль организатора.
 */
router.post('/me/organizer-request', authenticate, async (req, res, next) => {
  try {
    const request = await userService.requestOrganizerRole(req.user.id);
    res.status(201).json(request);
  } catch (err) {
    next(err);
  }
});

/** POST /api/users/me/balance/deposit — шаг 1: отправить код */
router.post('/me/balance/deposit', authenticate, async (req, res, next) => {
  try {
    const result = await paymentService.initiateDeposit(req.user.id, req.body);
    res.json(result);
  } catch (err) { next(err); }
});

/** POST /api/users/me/balance/deposit/confirm — шаг 2: подтвердить код */
router.post('/me/balance/deposit/confirm', authenticate, async (req, res, next) => {
  try {
    const { code } = req.body;
    if (!code) throw new (require('../middleware/error.middleware').AppError)('Код обязателен', 'VALIDATION_ERROR');
    const result = await paymentService.confirmDeposit(req.user.id, code);
    res.json(result);
  } catch (err) { next(err); }
});

/** POST /api/users/me/balance/withdraw — шаг 1: отправить код */
router.post('/me/balance/withdraw', authenticate, async (req, res, next) => {
  try {
    const result = await paymentService.initiateWithdrawal(req.user.id, req.body);
    res.json(result);
  } catch (err) { next(err); }
});

/** POST /api/users/me/balance/withdraw/confirm — шаг 2: подтвердить код */
router.post('/me/balance/withdraw/confirm', authenticate, async (req, res, next) => {
  try {
    const { code } = req.body;
    if (!code) throw new (require('../middleware/error.middleware').AppError)('Код обязателен', 'VALIDATION_ERROR');
    const result = await paymentService.confirmWithdrawal(req.user.id, code);
    res.json(result);
  } catch (err) { next(err); }
});

/**
 * GET /api/users/me/transactions
 * История транзакций текущего пользователя (новые первыми).
 */
router.get('/me/transactions', authenticate, async (req, res, next) => {
  try {
    const transactions = await transactionService.getTransactions(req.user.id);
    res.json(transactions);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/users/me/matches
 * История матчей текущего пользователя (завершённые и отменённые).
 */
router.get('/me/matches', authenticate, async (req, res, next) => {
  try {
    const matches = await matchService.getMatchHistory(req.user.id);
    res.json(matches);
  } catch (err) {
    next(err);
  }
});

/** GET /api/users/me/reputation */
router.get('/me/reputation', authenticate, async (req, res, next) => {
  try {
    const rep = await reputationService.getReputationProfile(req.user.id);
    res.json(rep);
  } catch (err) {
    next(err);
  }
});

/** GET /api/users/me/dashboard */
router.get('/me/dashboard', authenticate, async (req, res, next) => {
  try {
    const data = await userService.getDashboardData(req.user.id);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

/** PATCH /api/users/me/password — смена пароля */
router.patch('/me/password', authenticate, async (req, res, next) => {
  try {
    const result = await userService.changePassword(req.user.id, req.body);
    res.json(result);
  } catch (err) { next(err); }
});

/** PATCH /api/users/me/email — смена email */
router.patch('/me/email', authenticate, async (req, res, next) => {
  try {
    const result = await userService.changeEmail(req.user.id, req.body);
    res.json(result);
  } catch (err) { next(err); }
});

/**
 * GET /api/users/:id
 * Возвращает публичный профиль пользователя по ID.
 */
router.get('/:id', async (req, res, next) => {
  try {
    const user = await userService.getPublicProfile(req.params.id);
    res.json(user);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
