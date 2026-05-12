/**
 * Маршруты для управления командами.
 */
const { Router } = require('express');
const { authenticate } = require('../middleware/auth.middleware');
const teamService = require('../services/team.service');

const router = Router();

/**
 * POST /api/teams
 * Создание новой команды. Требует авторизации.
 * Тело: { name, logoUrl?, cityId? }
 */
router.post('/', authenticate, async (req, res, next) => {
  try {
    const team = await teamService.createTeam(req.user.id, req.body);
    res.status(201).json(team);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/teams
 * Список команд с фильтрацией и пагинацией. Публичный.
 * Query: cityId?, cursor?, limit?
 */
router.get('/', async (req, res, next) => {
  try {
    const { cityId, cursor, limit, includeArchived, search } = req.query;
    const result = await teamService.getTeams({
      cityId,
      cursor,
      search,
      limit: limit ? parseInt(limit, 10) : 20,
      includeArchived: includeArchived === 'true',
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/teams/my
 * Получить команды текущего пользователя. Требует авторизации.
 */
router.get('/my', authenticate, async (req, res, next) => {
  try {
    const teams = await teamService.getUserTeams(req.user.id);
    res.json(teams);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/teams/:id
 * Информация о команде. Публичный.
 */
router.get('/:id', async (req, res, next) => {
  try {
    const team = await teamService.getTeam(req.params.id);
    res.json(team);
  } catch (err) {
    next(err);
  }
});

/**
 * PATCH /api/teams/:id — обновление команды (капитан)
 */
router.patch('/:id', authenticate, async (req, res, next) => {
  try {
    const team = await teamService.updateTeam(req.params.id, req.user.id, req.body);
    res.json(team);
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/teams/:id/archive — архивировать команду (капитан)
 */
router.post('/:id/archive', authenticate, async (req, res, next) => {
  try {
    await teamService.archiveTeam(req.params.id, req.user.id);
    res.json({ message: 'Команда архивирована' });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/teams/:id/invite
 * Получить ссылку-приглашение. Требует авторизации (только капитан).
 */
router.get('/:id/invite', authenticate, async (req, res, next) => {
  try {
    const result = await teamService.generateInviteLink(req.params.id, req.user.id, {
      isAdmin: !!req.user.isAdmin,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/teams/join/:inviteCode
 * Вступить в команду по коду приглашения. Требует авторизации.
 */
router.post('/join/:inviteCode', authenticate, async (req, res, next) => {
  try {
    const member = await teamService.joinByInvite(req.user.id, req.params.inviteCode);
    res.status(201).json(member);
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/teams/:id/members/:userId
 * Удалить участника из команды. Требует авторизации (только капитан).
 */
router.delete('/:id/members/:userId', authenticate, async (req, res, next) => {
  try {
    await teamService.removeMember(req.params.id, req.params.userId, req.user.id);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

module.exports = router;
