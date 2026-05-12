/**
 * Сервис ELO-рейтинга для RivalsSpace.
 * Базовые изменения + модификаторы за события + тип матча.
 */
const prisma = require('../utils/prisma');

// Базовые изменения ELO
const ELO = {
  WIN: 25, LOSS: -25, DRAW_WIN: 5, DRAW_LOSS: -5,
  NO_SHOW: -30, TECH_WIN: 15,
  GOAL: 3, ASSIST: 2, SAVE: 2, CLEAN_SHEET_GK: 10, MVP: 10,
  YELLOW_CARD: -3, RED_CARD: -8,
};

// Множители по типу матча
const TYPE_MULTIPLIER = {
  FRIENDLY: 0.5,
  COMPETITIVE: 1.0,
  TOURNAMENT: 1.5,
};

/**
 * Рассчитывает и применяет изменения ELO после завершения матча.
 * @param {string} matchId
 * @param {string} resultType - 'TEAM_1' | 'TEAM_2' | 'DRAW'
 * @param {string} matchType - 'FRIENDLY' | 'COMPETITIVE' | 'TOURNAMENT'
 * @param {string|null} mvpUserId - ID MVP матча
 */
async function applyMatchElo(matchId, resultType, matchType, mvpUserId = null) {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    include: {
      participants: { include: { user: true } },
      events: true,
    },
  });

  if (!match) return;

  const multiplier = TYPE_MULTIPLIER[matchType] || 1.0;
  const team1 = match.participants.filter(p => p.side === '1');
  const team2 = match.participants.filter(p => p.side === '2');

  // Определяем победителей/проигравших
  let winners = [], losers = [], isDraw = false;
  if (resultType === 'TEAM_1') { winners = team1; losers = team2; }
  else if (resultType === 'TEAM_2') { winners = team2; losers = team1; }
  else { isDraw = true; winners = [...team1, ...team2]; }

  // Считаем события для каждого игрока
  const eventsByPlayer = {};
  for (const ev of match.events) {
    if (!eventsByPlayer[ev.playerId]) eventsByPlayer[ev.playerId] = [];
    eventsByPlayer[ev.playerId].push(ev);
  }

  // Проверяем сухой матч для вратарей
  const goalsAgainstTeam1 = match.events.filter(e => e.type === 'GOAL' && team2.some(p => p.userId === e.playerId)).length;
  const goalsAgainstTeam2 = match.events.filter(e => e.type === 'GOAL' && team1.some(p => p.userId === e.playerId)).length;

  const updates = [];

  const calcDelta = (participant, baseElo) => {
    let delta = baseElo;
    const events = eventsByPlayer[participant.userId] || [];

    for (const ev of events) {
      if (ev.type === 'GOAL') delta += ELO.GOAL;
      else if (ev.type === 'ASSIST') delta += ELO.ASSIST;
      else if (ev.type === 'YELLOW_CARD') delta += ELO.YELLOW_CARD;
      else if (ev.type === 'RED_CARD') delta += ELO.RED_CARD;
      else if (ev.type === 'SUBSTITUTION') delta += ELO.SAVE; // сейв
    }

    // Сухой матч для вратаря
    if (participant.user?.position === 'GOALKEEPER') {
      const isTeam1 = team1.some(p => p.userId === participant.userId);
      const goalsAgainst = isTeam1 ? goalsAgainstTeam1 : goalsAgainstTeam2;
      if (goalsAgainst === 0) delta += ELO.CLEAN_SHEET_GK;
    }

    // MVP
    if (participant.userId === mvpUserId) delta += ELO.MVP;

    return Math.round(delta * multiplier);
  };

  for (const p of winners) {
    const base = isDraw ? ELO.DRAW_WIN : ELO.WIN;
    updates.push({ userId: p.userId, delta: calcDelta(p, base) });
  }
  for (const p of losers) {
    const base = isDraw ? ELO.DRAW_LOSS : ELO.LOSS;
    updates.push({ userId: p.userId, delta: calcDelta(p, base) });
  }

  // Применяем изменения
  await prisma.$transaction(
    updates.map(({ userId, delta }) =>
      prisma.user.update({
        where: { id: userId },
        data: { rating: { increment: delta } },
      })
    )
  );

  return updates;
}

/**
 * Применяет ELO за неявку.
 * @param {string} noShowUserId - кто не явился
 * @param {string[]} showedUpUserIds - кто явился
 */
async function applyNoShowElo(noShowUserId, showedUpUserIds) {
  const updates = [
    prisma.user.update({ where: { id: noShowUserId }, data: { rating: { increment: ELO.NO_SHOW } } }),
    ...showedUpUserIds.map(id =>
      prisma.user.update({ where: { id }, data: { rating: { increment: ELO.TECH_WIN } } })
    ),
  ];
  await prisma.$transaction(updates);
}

/**
 * Получить топ игроков по рейтингу.
 */
async function getLeaderboard({ cityId, position, limit = 20 } = {}) {
  const where = {};
  if (cityId) where.cityId = cityId;
  if (position) where.position = position;

  return prisma.user.findMany({
    where,
    orderBy: { rating: 'desc' },
    take: limit,
    select: {
      id: true, nickname: true, fullName: true, avatarUrl: true,
      rating: true, position: true, city: true,
      playerStats: { select: { matchesPlayed: true, wins: true, goals: true } },
    },
  });
}

module.exports = { applyMatchElo, applyNoShowElo, getLeaderboard };
