/**
 * Маршруты площадок (Venues).
 */
const { Router } = require('express');
const prisma = require('../utils/prisma');
const { authenticate } = require('../middleware/auth.middleware');
const { requireOrganizer, requireAdmin } = require('../middleware/role.middleware');
const { AppError } = require('../middleware/error.middleware');

const router = Router();

/** GET /api/venues — список площадок с фильтром по городу */
router.get('/', async (req, res, next) => {
  try {
    const { cityId } = req.query;
    const where = {};
    if (cityId) where.cityId = cityId;

    const venues = await prisma.venue.findMany({
      where,
      include: { city: true },
      orderBy: { name: 'asc' },
    });
    res.json(venues);
  } catch (err) { next(err); }
});

/** GET /api/venues/:id — детали площадки */
router.get('/:id', async (req, res, next) => {
  try {
    const venue = await prisma.venue.findUnique({
      where: { id: req.params.id },
      include: { city: true },
    });
    if (!venue) throw new AppError('Площадка не найдена', 'NOT_FOUND');
    res.json(venue);
  } catch (err) { next(err); }
});

/** POST /api/venues — создать площадку (организатор или админ) */
router.post('/', authenticate, requireOrganizer, async (req, res, next) => {
  try {
    const { name, address, cityId, type, capacity, hourlyRate } = req.body;
    if (!name || !cityId) throw new AppError('name и cityId обязательны', 'VALIDATION_ERROR');

    const venue = await prisma.venue.create({
      data: { name, address: address || '', cityId, type: type || 'ARTIFICIAL', capacity: capacity ? parseInt(capacity) : null },
      include: { city: true },
    });
    res.status(201).json(venue);
  } catch (err) { next(err); }
});

/** DELETE /api/venues/:id — удалить (только админ) */
router.delete('/:id', authenticate, requireAdmin, async (req, res, next) => {
  try {
    await prisma.venue.delete({ where: { id: req.params.id } });
    res.json({ message: 'Площадка удалена' });
  } catch (err) { next(err); }
});

module.exports = router;
