/**
 * Маршруты для управления матчами.
 */
const { Router } = require('express');
const { authenticate } = require('../middleware/auth.middleware');
const { requireOrganizer } = require('../middleware/role.middleware');
const matchService = require('../services/match.service');
const reminderService = require('../services/reminder.service');

const router = Router();

/**
 * POST /api/matches
 * Создание нового матча. Требует роль организатора.
 * Тело: { title, cityId, venueId?, format, type, dateTime, entryFee?, prizePool?, isPrivate?, participationType? }
 */
router.post('/', authenticate, requireOrganizer, async (req, res, next) => {
  try {
    const match = await matchService.createMatch(req.user.id, req.body);
    res.status(201).json(match);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/matches
 * Список публичных матчей с фильтрацией и пагинацией.
 * Query: cityId?, status?, format?, type?, dateTimeFrom?, inviteCode?, cursor?, limit?
 */
router.get('/', async (req, res, next) => {
  try {
    const { cityId, status, format, type, dateTimeFrom, inviteCode, cursor, limit, search } = req.query;
    const result = await matchService.getMatches({
      cityId,
      status,
      format,
      type,
      dateTimeFrom,
      inviteCode,
      cursor,
      search,
      limit: limit ? parseInt(limit, 10) : 20,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/matches/:id
 * Детали матча. Публичный, но приватные матчи доступны только участникам.
 */
router.get('/:id', async (req, res, next) => {
  try {
    // Пытаемся получить userId из токена (если передан)
    let userId;
    const authHeader = req.headers['authorization'];
    if (authHeader && authHeader.startsWith('Bearer ')) {
      try {
        const jwt = require('jsonwebtoken');
        const payload = jwt.verify(authHeader.slice(7), process.env.JWT_SECRET);
        userId = payload.userId;
      } catch {
        // Токен невалиден — продолжаем без userId
      }
    }

    const match = await matchService.getMatchById(req.params.id, userId);
    res.json(match);
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/matches/:id/join
 * Записаться на матч. Требует авторизации.
 * Тело: { inviteCode? } — для приватных матчей
 */
router.post('/:id/join', authenticate, async (req, res, next) => {
  try {
    const { inviteCode, position, side } = req.body;
    const participant = await matchService.joinMatch(req.user.id, req.params.id, inviteCode, position, side);
    res.status(201).json(participant);
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/matches/:id/leave
 * Покинуть матч. Требует авторизации.
 */
router.delete('/:id/leave', authenticate, async (req, res, next) => {
  try {
    await matchService.leaveMatch(req.user.id, req.params.id);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

/**
 * PATCH /api/matches/:id/status
 * Изменить статус матча. Требует роль организатора.
 * Тело: { status: 'IN_PROGRESS' | 'FINISHED' | 'CANCELLED' }
 */
router.patch('/:id/status', authenticate, requireOrganizer, async (req, res, next) => {
  try {
    const { status } = req.body;
    if (!status) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Статус обязателен' });
    }
    const match = await matchService.updateStatus(req.params.id, status, req.user.id);
    res.json(match);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/matches/:id/invite
 * Получить ссылку-приглашение для приватного матча. Требует роль организатора.
 */
router.get('/:id/invite', authenticate, requireOrganizer, async (req, res, next) => {
  try {
    const result = await matchService.generateInviteLink(req.params.id, req.user.id);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/matches/:id/events
 * Добавить событие матча (гол, карточка и т.д.). Требует роль организатора.
 * Тело: { type, playerId, minute, relatedPlayerId? }
 */
router.post('/:id/events', authenticate, requireOrganizer, async (req, res, next) => {
  try {
    const event = await matchService.addEvent(req.params.id, req.body, req.user.id);
    res.status(201).json(event);
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/matches/:id/events/:eventId
 * Удалить событие матча. Требует роль организатора.
 */
router.delete('/:id/events/:eventId', authenticate, requireOrganizer, async (req, res, next) => {
  try {
    await matchService.deleteEvent(req.params.id, req.params.eventId, req.user.id);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/matches/:id/finish
 * Завершить матч и распределить призы. Требует роль организатора.
 * Тело: { team1Score, team2Score }
 */
router.post('/:id/finish', authenticate, requireOrganizer, async (req, res, next) => {
  try {
    const { team1Score, team2Score } = req.body;
    if (typeof team1Score !== 'number' || typeof team2Score !== 'number') {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Счёт обязателен' });
    }
    const result = await matchService.finishMatch(req.params.id, { team1Score, team2Score }, req.user.id);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

/** GET /api/matches/:id/calendar.ics */
router.get('/:id/calendar.ics', async (req, res, next) => {
  try {
    const ics = await reminderService.getIcs(req.params.id);
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="match-${req.params.id}.ics"`);
    res.send(ics);
  } catch (err) {
    next(err);
  }
});

/** PATCH /api/matches/:id — редактирование (организатор) */
router.patch('/:id', authenticate, requireOrganizer, async (req, res, next) => {
  try {
    const match = await matchService.updateMatch(req.params.id, req.user.id, req.body, {
      isAdmin: !!req.user.isAdmin,
    });
    res.json(match);
  } catch (err) {
    next(err);
  }
});

/** POST /api/matches/:id/reminders/subscribe */
router.post('/:id/reminders/subscribe', authenticate, async (req, res, next) => {
  try {
    const result = await reminderService.subscribe(req.user.id, req.params.id);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

/** DELETE /api/matches/:id/reminders/subscribe */
router.delete('/:id/reminders/subscribe', authenticate, async (req, res, next) => {
  try {
    const result = await reminderService.unsubscribe(req.user.id, req.params.id);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
