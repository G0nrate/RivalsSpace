const { Router } = require('express');
const prisma = require('../utils/prisma');
const router = Router();

router.get('/', async (req, res, next) => {
  try {
    const cities = await prisma.city.findMany({ orderBy: { name: 'asc' } });
    res.json(cities);
  } catch (err) { next(err); }
});

module.exports = router;
