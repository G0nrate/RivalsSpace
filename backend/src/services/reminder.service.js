/**
 * Подписки на напоминания о матчах.
 */
const prisma = require('../utils/prisma');
const { AppError } = require('../middleware/error.middleware');
const { buildMatchIcs } = require('../utils/ics');

async function subscribe(userId, matchId) {
  const match = await prisma.match.findUnique({ where: { id: matchId } });
  if (!match) throw new AppError('Матч не найден', 'NOT_FOUND');
  if (match.status !== 'OPEN') {
    throw new AppError('Подписка доступна только для матчей в наборе', 'VALIDATION_ERROR');
  }
  await prisma.matchReminderSubscription.upsert({
    where: {
      userId_matchId: { userId, matchId },
    },
    create: { userId, matchId },
    update: {},
  });
  return { ok: true };
}

async function unsubscribe(userId, matchId) {
  await prisma.matchReminderSubscription.deleteMany({
    where: { userId, matchId },
  });
  return { ok: true };
}

async function getIcs(matchId) {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    include: { city: true, venue: true },
  });
  if (!match) throw new AppError('Матч не найден', 'NOT_FOUND');
  const fe = process.env.FRONTEND_URL || 'http://localhost';
  return buildMatchIcs(match, fe);
}

module.exports = { subscribe, unsubscribe, getIcs };
