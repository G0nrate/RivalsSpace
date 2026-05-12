/**
 * Маршруты лидерборда / рейтинга игроков.
 */
const { Router } = require('express');
const { getLeaderboard } = require('../services/elo.service');
const prisma = require('../utils/prisma');

const router = Router();

/** GET /api/leaderboard/players — топ игроков */
router.get('/players', async (req, res, next) => {
  try {
    const { cityId, position, limit } = req.query;
    const players = await getLeaderboard({
      cityId: cityId || undefined,
      position: position || undefined,
      limit: limit ? parseInt(limit) : 20,
    });
    res.json(players);
  } catch (err) { next(err); }
});

/** GET /api/leaderboard/teams — топ команд */
router.get('/teams', async (req, res, next) => {
  try {
    const { cityId, limit } = req.query;
    const where = {};
    if (cityId) where.cityId = cityId;

    const teams = await prisma.team.findMany({
      where,
      orderBy: { rating: 'desc' },
      take: limit ? parseInt(limit) : 20,
      include: {
        city: true,
        captain: { select: { id: true, nickname: true, avatarUrl: true } },
        _count: { select: { members: true } },
      },
    });
    res.json(teams);
  } catch (err) { next(err); }
});

/** GET /api/cities — список городов */
router.get('/cities', async (req, res, next) => {
  try {
    const cities = await prisma.city.findMany({ orderBy: { name: 'asc' } });
    res.json(cities);
  } catch (err) { next(err); }
});

module.exports = router;
