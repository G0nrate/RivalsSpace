/**
 * Маршруты для управления турнирами.
 */
const { Router } = require('express');
const { authenticate } = require('../middleware/auth.middleware');
const { requireOrganizer } = require('../middleware/role.middleware');
const tournamentService = require('../services/tournament.service');
const matchService = require('../services/match.service');

const router = Router();

/**
 * POST /api/tournaments
 * Создание нового турнира. Требует роль организатора.
 * Тело: { name, cityId, matchFormat, tournamentFormat, teamCount, startDate, endDate, entryFee?, prizePool? }
 */
router.post('/', authenticate, requireOrganizer, async (req, res, next) => {
  try {
    const tournament = await tournamentService.createTournament(req.user.id, req.body);
    res.status(201).json(tournament);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/tournaments
 * Список турниров с фильтрацией и пагинацией. Публичный.
 * Query: cityId?, status?, cursor?, limit?
 */
router.get('/', async (req, res, next) => {
  try {
    const { cityId, status, cursor, limit, search } = req.query;
    const result = await tournamentService.getTournaments({
      cityId,
      status,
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
 * GET /api/tournaments/:id
 * Детали турнира. Публичный.
 */
router.get('/:id', async (req, res, next) => {
  try {
    const tournament = await tournamentService.getTournamentById(req.params.id);
    res.json(tournament);
  } catch (err) {
    next(err);
  }
});

/**
 * PATCH /api/tournaments/:id — обновление турнира (организатор / админ)
 */
router.patch('/:id', authenticate, requireOrganizer, async (req, res, next) => {
  try {
    const tournament = await tournamentService.updateTournament(req.params.id, req.user.id, req.body, {
      isAdmin: !!req.user.isAdmin,
    });
    res.json(tournament);
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/tournaments/:id/register
 * Регистрация команды на турнир. Требует авторизации.
 * Тело: { teamId }
 */
router.post('/:id/register', authenticate, async (req, res, next) => {
  try {
    const { teamId } = req.body;
    if (!teamId) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'teamId обязателен' });
    }
    const participant = await tournamentService.registerTeam(req.params.id, teamId, req.user.id);
    res.status(201).json(participant);
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/tournaments/:id/bracket
 * Генерация турнирной сетки. Требует роль организатора.
 */
router.post('/:id/bracket', authenticate, requireOrganizer, async (req, res, next) => {
  try {
    const matches = await tournamentService.generateBracket(req.params.id, req.user.id);
    res.status(201).json(matches);
  } catch (err) {
    next(err);
  }
});

/**
 * PATCH /api/tournaments/:id/matches/:matchId
 * Обновить результат матча в турнире. Требует роль организатора.
 * Тело: { team1Score, team2Score }
 */
/** Результат турнирного матча: :tournamentMatchId — id записи TournamentMatch (или id самого Match) */
router.patch('/:id/matches/:tournamentMatchId', authenticate, requireOrganizer, async (req, res, next) => {
  try {
    const { team1Score, team2Score } = req.body;
    if (typeof team1Score !== 'number' || typeof team2Score !== 'number') {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Счёт обязателен' });
    }
    const result = await tournamentService.updateTournamentMatchResult(
      req.params.tournamentMatchId,
      { team1Score, team2Score },
      req.user.id
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
});

/**
 * PATCH /api/tournaments/:id/matches/:tournamentMatchId/schedule
 * Назначить дату и время турнирного матча.
 * Тело: { dateTime }
 */
router.patch('/:id/matches/:tournamentMatchId/schedule', authenticate, requireOrganizer, async (req, res, next) => {
  try {
    const { dateTime } = req.body;
    if (!dateTime) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'dateTime обязателен' });
    }
    const tm = await tournamentService.setTournamentMatchSchedule(
      req.params.id,
      req.params.tournamentMatchId,
      req.user.id,
      dateTime
    );
    res.json(tm);
  } catch (err) {
    next(err);
  }
});

/** POST /api/tournaments/:id/matches/sync-participants — обновить составы во всех активных матчах турнира */
router.post('/:id/matches/sync-participants', authenticate, requireOrganizer, async (req, res, next) => {
  try {
    const tournament = await tournamentService.syncAllTournamentMatchParticipants(req.params.id, req.user.id);
    res.json(tournament);
  } catch (err) {
    next(err);
  }
});

/** POST /api/tournaments/:id/matches/:tournamentMatchId/participants/sync — один матч */
router.post('/:id/matches/:tournamentMatchId/participants/sync', authenticate, requireOrganizer, async (req, res, next) => {
  try {
    const tm = await tournamentService.syncTournamentMatchParticipants(
      req.params.id,
      req.params.tournamentMatchId,
      req.user.id
    );
    res.json(tm);
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/tournaments/:id/matches/:tournamentMatchId/events
 * Добавить событие в турнирный матч (гол, ассист и т.д.). Требует роль организатора.
 * Тело: { type, playerId, minute, relatedPlayerId? }
 */
router.post('/:id/matches/:tournamentMatchId/events', authenticate, requireOrganizer, async (req, res, next) => {
  try {
    const tm = await tournamentService.getTournamentMatchByIdOrMatchId(req.params.tournamentMatchId);
    if (tm.tournamentId !== req.params.id) {
      return res.status(404).json({ error: 'NOT_FOUND', message: 'Матч не относится к турниру' });
    }

    const event = await matchService.addEvent(tm.matchId, req.body, req.user.id);
    res.status(201).json(event);
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/tournaments/:id/matches/:tournamentMatchId/events/:eventId
 * Удалить событие из турнирного матча. Требует роль организатора.
 */
router.delete('/:id/matches/:tournamentMatchId/events/:eventId', authenticate, requireOrganizer, async (req, res, next) => {
  try {
    const tm = await tournamentService.getTournamentMatchByIdOrMatchId(req.params.tournamentMatchId);
    if (tm.tournamentId !== req.params.id) {
      return res.status(404).json({ error: 'NOT_FOUND', message: 'Матч не относится к турниру' });
    }

    await matchService.deleteEvent(tm.matchId, req.params.eventId, req.user.id);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/tournaments/:id/finish
 * Завершить турнир и распределить призовой фонд. Требует роль организатора.
 */
router.post('/:id/finish', authenticate, requireOrganizer, async (req, res, next) => {
  try {
    const result = await tournamentService.distributePrizes(req.params.id, req.user.id);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
