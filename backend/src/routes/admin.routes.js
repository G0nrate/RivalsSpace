/**
 * Маршруты администратора.
 * Все маршруты требуют аутентификации и роли администратора.
 */
const express = require('express');
const { authenticate } = require('../middleware/auth.middleware');
const { requireAdmin } = require('../middleware/role.middleware');
const adminService = require('../services/admin.service');

const router = express.Router();

// Все маршруты требуют authenticate + requireAdmin
router.use(authenticate, requireAdmin);

/**
 * POST /api/admin/broadcast — рассылка уведомлений в приложении всем активным пользователям.
 * Body: { message (обяз.), title?, notificationType?, sendEmail?: boolean, emailSubject?: string }
 * При sendEmail=true нужен emailSubject (или подставится тема по умолчанию).
 */
router.post('/broadcast', async (req, res, next) => {
  try {
    const { title, message, sendEmail, emailSubject, notificationType } = req.body || {};
    if (!message || typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Поле message обязательно' });
    }
    const result = await adminService.broadcastPlatformMessage({
      title,
      message,
      sendEmail: !!sendEmail,
      emailSubject,
      notificationType,
    });
    const { notifications, email } = result;
    const partialEmail = email && email.failed > 0;
    res.json({
      ok: true,
      message: partialEmail
        ? 'Уведомления созданы; email отправлен частично'
        : 'Рассылка уведомлений выполнена',
      notifications: {
        recipients: notifications.recipientCount,
        created: notifications.created,
      },
      email: email || undefined,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/admin/stats — сводная статистика платформы
 */
router.get('/stats', async (req, res, next) => {
  try {
    const stats = await adminService.getPlatformStatistics();
    res.json(stats);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/admin/users
 * Получить список пользователей с фильтрацией и пагинацией.
 * Query: search, isBlocked, isOrganizer, cursor, limit
 */
router.get('/users', async (req, res, next) => {
  try {
    const { search, isBlocked, isOrganizer, cursor, limit } = req.query;

    const filters = {
      search: search || undefined,
      cursor: cursor || undefined,
      limit: limit ? parseInt(limit, 10) : 20,
    };

    if (isBlocked !== undefined) {
      filters.isBlocked = isBlocked === 'true';
    }
    if (isOrganizer !== undefined) {
      filters.isOrganizer = isOrganizer === 'true';
    }

    const result = await adminService.getUsers(filters);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

/**
 * PATCH /api/admin/users/:id/block
 * Заблокировать пользователя.
 * Body: { reason: string }
 */
router.patch('/users/:id/block', async (req, res, next) => {
  try {
    const { reason } = req.body;
    if (!reason) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Укажите причину блокировки' });
    }
    await adminService.blockUser(req.params.id, reason, req.user.id);
    res.json({ message: 'Пользователь заблокирован' });
  } catch (err) {
    next(err);
  }
});

/**
 * PATCH /api/admin/users/:id/unblock
 * Разблокировать пользователя.
 */
router.patch('/users/:id/unblock', async (req, res, next) => {
  try {
    await adminService.unblockUser(req.params.id, req.user.id);
    res.json({ message: 'Пользователь разблокирован' });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/admin/organizer-requests
 * Получить список заявок на роль организатора со статусом PENDING.
 */
router.get('/organizer-requests', async (req, res, next) => {
  try {
    const requests = await adminService.getOrganizerRequests();
    res.json(requests);
  } catch (err) {
    next(err);
  }
});

/**
 * PATCH /api/admin/organizer-requests/:id
 * Одобрить или отклонить заявку на роль организатора.
 * Body: { decision: 'APPROVE' | 'REJECT' }
 */
router.patch('/organizer-requests/:id', async (req, res, next) => {
  try {
    const { decision } = req.body;
    if (!decision) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Укажите решение (APPROVE или REJECT)' });
    }
    await adminService.reviewOrganizerRequest(req.params.id, decision, req.user.id);
    res.json({ message: 'Заявка рассмотрена' });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/admin/withdrawals
 * Список заявок на вывод со статусом PENDING.
 */
router.get('/withdrawals', async (req, res, next) => {
  try {
    const withdrawals = await adminService.getPendingWithdrawals();
    res.json(withdrawals);
  } catch (err) { next(err); }
});

/**
 * PATCH /api/admin/withdrawals/:id
 * Обработать заявку: { decision: 'APPROVE' | 'REJECT' }
 */
router.patch('/withdrawals/:id', async (req, res, next) => {
  try {
    const { decision } = req.body;
    const result = await adminService.processWithdrawal(req.params.id, decision, req.user.id);
    res.json(result);
  } catch (err) { next(err); }
});

/**
 * GET /api/admin/matches
 * Получить все матчи (включая приватные) с пагинацией.
 * Query: status, cursor, limit
 */
router.get('/matches', async (req, res, next) => {
  try {
    const { status, cursor, limit } = req.query;
    const result = await adminService.getAllMatches({
      status: status || undefined,
      cursor: cursor || undefined,
      limit: limit ? parseInt(limit, 10) : 20,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/admin/matches/:id
 * Удалить матч. Возвращает взносы если матч активен.
 */
router.delete('/matches/:id', async (req, res, next) => {
  try {
    await adminService.deleteMatch(req.params.id, req.user.id);
    res.json({ message: 'Матч удалён' });
  } catch (err) {
    next(err);
  }
});

/**
 * PATCH /api/admin/matches/:id — изменить матч
 */
router.patch('/matches/:id', async (req, res, next) => {
  try {
    const match = await adminService.adminUpdateMatch(req.params.id, req.body);
    res.json(match);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/admin/tournaments
 * Получить все турниры с пагинацией.
 * Query: status, cursor, limit
 */
router.get('/tournaments', async (req, res, next) => {
  try {
    const { status, cursor, limit } = req.query;
    const result = await adminService.getAllTournaments({
      status: status || undefined,
      cursor: cursor || undefined,
      limit: limit ? parseInt(limit, 10) : 20,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/admin/tournaments/:id
 * Удалить турнир. Возвращает взносы если турнир активен.
 */
router.delete('/tournaments/:id', async (req, res, next) => {
  try {
    await adminService.deleteTournament(req.params.id, req.user.id);
    res.json({ message: 'Турнир удалён' });
  } catch (err) {
    next(err);
  }
});

/**
 * PATCH /api/admin/tournaments/:id — изменить турнир
 */
router.patch('/tournaments/:id', async (req, res, next) => {
  try {
    const tournament = await adminService.adminUpdateTournament(req.params.id, req.body);
    res.json(tournament);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
