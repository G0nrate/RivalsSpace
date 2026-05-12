/**
 * Социальный слой: комментарии, реакции, подписки, лента.
 */
const prisma = require('../utils/prisma');
const { AppError } = require('../middleware/error.middleware');

const TARGET_MATCH = 'MATCH';
const TARGET_TOURNAMENT = 'TOURNAMENT';
const TARGET_COMMENT = 'COMMENT';

async function listComments({ matchId, tournamentId, cursor, limit = 30 }) {
  if (!matchId && !tournamentId) {
    throw new AppError('Укажите matchId или tournamentId', 'VALIDATION_ERROR');
  }
  if (matchId && tournamentId) {
    throw new AppError('Только один из matchId / tournamentId', 'VALIDATION_ERROR');
  }

  const where = matchId ? { matchId } : { tournamentId };
  const query = {
    where,
    take: limit + 1,
    orderBy: { createdAt: 'desc' },
    include: {
      user: { select: { id: true, nickname: true, avatarUrl: true } },
    },
  };
  if (cursor) {
    query.cursor = { id: cursor };
    query.skip = 1;
  }

  const rows = await prisma.activityComment.findMany(query);
  let nextCursor = null;
  if (rows.length > limit) {
    const last = rows.pop();
    nextCursor = last.id;
  }
  return { comments: rows, nextCursor };
}

async function addComment(userId, { matchId, tournamentId, body }) {
  const text = (body || '').trim();
  if (text.length < 1 || text.length > 2000) {
    throw new AppError('Комментарий от 1 до 2000 символов', 'VALIDATION_ERROR');
  }
  if (!matchId && !tournamentId) {
    throw new AppError('Укажите матч или турнир', 'VALIDATION_ERROR');
  }
  if (matchId && tournamentId) {
    throw new AppError('Только один контекст', 'VALIDATION_ERROR');
  }

  if (matchId) {
    const m = await prisma.match.findUnique({ where: { id: matchId } });
    if (!m) throw new AppError('Матч не найден', 'NOT_FOUND');
  }
  if (tournamentId) {
    const t = await prisma.tournament.findUnique({ where: { id: tournamentId } });
    if (!t) throw new AppError('Турнир не найден', 'NOT_FOUND');
  }

  return prisma.activityComment.create({
    data: {
      userId,
      matchId: matchId || null,
      tournamentId: tournamentId || null,
      body: text,
    },
    include: {
      user: { select: { id: true, nickname: true, avatarUrl: true } },
    },
  });
}

async function deleteComment(commentId, userId, isAdmin = false) {
  const c = await prisma.activityComment.findUnique({ where: { id: commentId } });
  if (!c) throw new AppError('Комментарий не найден', 'NOT_FOUND');
  if (!isAdmin && c.userId !== userId) {
    throw new AppError('Недостаточно прав', 'FORBIDDEN');
  }
  await prisma.activityReaction.deleteMany({ where: { targetKind: TARGET_COMMENT, targetId: commentId } });
  await prisma.activityComment.delete({ where: { id: commentId } });
}

async function getReactionSummary(userId, targetKind, targetId) {
  const rows = await prisma.activityReaction.groupBy({
    by: ['type'],
    where: { targetKind, targetId },
    _count: { type: true },
  });
  const counts = {};
  for (const r of rows) {
    counts[r.type] = r._count.type;
  }
  let mine = [];
  if (userId) {
    const mineRows = await prisma.activityReaction.findMany({
      where: { userId, targetKind, targetId },
      select: { type: true },
    });
    mine = mineRows.map((m) => m.type);
  }
  return { counts, mine };
}

async function toggleReaction(userId, { targetKind, targetId, type }) {
  if (![TARGET_MATCH, TARGET_TOURNAMENT, TARGET_COMMENT].includes(targetKind)) {
    throw new AppError('Неверный targetKind', 'VALIDATION_ERROR');
  }
  const existing = await prisma.activityReaction.findFirst({
    where: { userId, targetKind, targetId, type },
  });
  if (existing) {
    await prisma.activityReaction.delete({ where: { id: existing.id } });
    return { active: false };
  }
  await prisma.activityReaction.create({
    data: { userId, targetKind, targetId, type },
  });
  return { active: true };
}

async function followUser(followerId, followingUserId) {
  if (followerId === followingUserId) {
    throw new AppError('Нельзя подписаться на себя', 'VALIDATION_ERROR');
  }
  const u = await prisma.user.findUnique({ where: { id: followingUserId } });
  if (!u) throw new AppError('Пользователь не найден', 'NOT_FOUND');
  await prisma.userFollow.upsert({
    where: {
      followerId_followingUserId: { followerId, followingUserId },
    },
    create: { followerId, followingUserId },
    update: {},
  });
  return { ok: true };
}

async function unfollowUser(followerId, followingUserId) {
  await prisma.userFollow.deleteMany({
    where: { followerId, followingUserId },
  });
  return { ok: true };
}

async function followTeam(followerId, followingTeamId) {
  const t = await prisma.team.findUnique({ where: { id: followingTeamId } });
  if (!t || t.isArchived) throw new AppError('Команда не найдена', 'NOT_FOUND');
  await prisma.userFollow.upsert({
    where: {
      followerId_followingTeamId: { followerId, followingTeamId },
    },
    create: { followerId, followingTeamId },
    update: {},
  });
  return { ok: true };
}

async function unfollowTeam(followerId, followingTeamId) {
  await prisma.userFollow.deleteMany({
    where: { followerId, followingTeamId },
  });
  return { ok: true };
}

async function listFollowing(followerId) {
  const rows = await prisma.userFollow.findMany({
    where: { followerId },
    include: {
      followingUser: {
        select: { id: true, nickname: true, avatarUrl: true, isOrganizer: true },
      },
      followingTeam: {
        select: { id: true, name: true, logoUrl: true, rating: true },
      },
    },
    orderBy: { createdAt: 'desc' },
  });
  return rows.map((r) => ({
    id: r.id,
    user: r.followingUser,
    team: r.followingTeam,
    createdAt: r.createdAt,
  }));
}

/**
 * Лента: недавние матчи организаторов и обновления команд, на которые подписан пользователь.
 */
async function getFeed(followerId, limit = 25) {
  const follows = await prisma.userFollow.findMany({
    where: { followerId },
  });
  const userIds = follows.map((f) => f.followingUserId).filter(Boolean);
  const teamIds = follows.map((f) => f.followingTeamId).filter(Boolean);

  if (userIds.length === 0 && teamIds.length === 0) {
    return { items: [] };
  }

  const or = [];
  if (userIds.length) {
    or.push({ organizerId: { in: userIds } });
  }
  if (teamIds.length) {
    or.push({
      participants: {
        some: { teamId: { in: teamIds } },
      },
    });
  }

  const matches = await prisma.match.findMany({
    where: {
      OR: or,
      status: { in: ['OPEN', 'IN_PROGRESS'] },
    },
    take: limit,
    orderBy: { dateTime: 'asc' },
    include: {
      city: true,
      organizer: { select: { id: true, nickname: true, avatarUrl: true } },
      _count: { select: { participants: true } },
    },
  });

  return {
    items: matches.map((m) => ({
      kind: 'match',
      match: m,
    })),
  };
}

module.exports = {
  listComments,
  addComment,
  deleteComment,
  getReactionSummary,
  toggleReaction,
  followUser,
  unfollowUser,
  followTeam,
  unfollowTeam,
  listFollowing,
  getFeed,
  TARGET_MATCH,
  TARGET_TOURNAMENT,
  TARGET_COMMENT,
};
