/**
 * Репутация: XP, уровни, streak, достижения.
 */
const prisma = require('../utils/prisma');

function xpThresholdForLevel(level) {
  if (level < 1) return 100;
  return Math.min(5000, Math.floor(80 * level ** 1.45));
}

async function ensureReputation(userId, tx = prisma) {
  return tx.userReputation.upsert({
    where: { userId },
    create: { userId },
    update: {},
  });
}

/**
 * Начислить XP и повысить уровень при необходимости.
 */
async function addXp(userId, amount, tx = prisma) {
  if (amount <= 0) return null;
  await ensureReputation(userId, tx);
  let rep = await tx.userReputation.findUnique({ where: { userId } });
  let { xp, level } = rep;
  xp += amount;
  let guard = 0;
  while (xp >= xpThresholdForLevel(level) && guard < 200) {
    xp -= xpThresholdForLevel(level);
    level += 1;
    guard += 1;
  }
  return tx.userReputation.update({
    where: { userId },
    data: { xp, level },
  });
}

/**
 * Обновить streak (один раз в сутки по UTC).
 */
async function touchStreak(userId, tx = prisma) {
  await ensureReputation(userId, tx);
  const rep = await tx.userReputation.findUnique({ where: { userId } });
  const now = new Date();
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  if (!rep.lastStreakAt) {
    return tx.userReputation.update({
      where: { userId },
      data: { streakDays: 1, lastStreakAt: today },
    });
  }
  const last = new Date(rep.lastStreakAt);
  const lastDay = new Date(Date.UTC(last.getUTCFullYear(), last.getUTCMonth(), last.getUTCDate()));
  const diffDays = Math.round((today - lastDay) / 86400000);
  if (diffDays === 0) return rep;
  if (diffDays === 1) {
    return tx.userReputation.update({
      where: { userId },
      data: { streakDays: rep.streakDays + 1, lastStreakAt: today },
    });
  }
  return tx.userReputation.update({
    where: { userId },
    data: { streakDays: 1, lastStreakAt: today },
  });
}

async function grantAchievementByCode(userId, code, tx = prisma) {
  const ach = await tx.achievement.findUnique({ where: { code } });
  if (!ach) return null;
  const existing = await tx.userAchievement.findFirst({
    where: { userId, achievementId: ach.id },
  });
  if (existing) return null;
  await tx.userAchievement.create({
    data: { userId, achievementId: ach.id },
  });
  await addXp(userId, ach.xpReward, tx);

  try {
    const notificationService = require('./notification.service');
    await notificationService.sendToUser(userId, {
      type: 'ACHIEVEMENT',
      message: `Достижение: ${ach.title} (+${ach.xpReward} XP)`,
    });
  } catch {
    /* ignore */
  }

  return ach;
}

/**
 * После завершения матча — XP участникам и проверка достижений.
 */
async function onMatchFinished(participants, resultType, matchType) {
  const team1Ids = new Set(participants.filter((p) => p.side === '1').map((p) => p.userId));
  const team2Ids = new Set(participants.filter((p) => p.side === '2').map((p) => p.userId));

  for (const p of participants) {
    const uid = p.userId;
    await prisma.$transaction(async (tx) => {
      await touchStreak(uid, tx);
      await addXp(uid, 12, tx); // участие

      let won = false;
      if (resultType === 'DRAW') {
        await addXp(uid, 8, tx);
      } else if (resultType === 'TEAM_1' && team1Ids.has(uid)) {
        won = true;
      } else if (resultType === 'TEAM_2' && team2Ids.has(uid)) {
        won = true;
      }

      if (won) {
        await addXp(uid, matchType === 'COMPETITIVE' ? 35 : 20, tx);
      }

      const stats = await tx.playerStats.findUnique({ where: { userId: uid } });
      if (stats) {
        if (stats.matchesPlayed === 1) {
          await grantAchievementByCode(uid, 'FIRST_MATCH', tx);
        }
        if (stats.matchesPlayed >= 10) {
          await grantAchievementByCode(uid, 'MATCHES_10', tx);
        }
        if (won && stats.wins === 1) {
          await grantAchievementByCode(uid, 'FIRST_WIN', tx);
        }
      }
    });
  }
}

/**
 * XP за событие матча (гол и т.д.).
 */
async function onMatchEvent(playerId, eventType) {
  await prisma.$transaction(async (tx) => {
    await touchStreak(playerId, tx);
    if (eventType === 'GOAL') await addXp(playerId, 6, tx);
    if (eventType === 'ASSIST') await addXp(playerId, 4, tx);
    const stats = await tx.playerStats.findUnique({ where: { userId: playerId } });
    if (stats && stats.goals >= 5) {
      await grantAchievementByCode(playerId, 'GOALS_5', tx);
    }
  });
}

async function getReputationProfile(userId) {
  await ensureReputation(userId);
  const rep = await prisma.userReputation.findUnique({ where: { userId } });
  const achievements = await prisma.userAchievement.findMany({
    where: { userId },
    include: { achievement: true },
    orderBy: { earnedAt: 'desc' },
    take: 20,
  });
  const nextLevelXp = xpThresholdForLevel(rep.level);
  return {
    ...rep,
    nextLevelXp,
    achievements: achievements.map((a) => ({
      code: a.achievement.code,
      title: a.achievement.title,
      description: a.achievement.description,
      earnedAt: a.earnedAt,
    })),
  };
}

module.exports = {
  ensureReputation,
  addXp,
  touchStreak,
  grantAchievementByCode,
  onMatchFinished,
  onMatchEvent,
  getReputationProfile,
  xpThresholdForLevel,
};
