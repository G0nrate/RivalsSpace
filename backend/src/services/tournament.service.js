const { z } = require('zod');
const prisma = require('../utils/prisma');
const { AppError } = require('../middleware/error.middleware');
const transactionService = require('./transaction.service');
const matchService = require('./match.service');
const { createLogger } = require('../utils/logger');

const logger = createLogger('TournamentService');

const createTournamentSchema = z.object({
  name: z.string().min(3).max(100),
  cityId: z.string(),
  matchFormat: z.enum(['FIVE_A_SIDE', 'SIX_A_SIDE', 'SEVEN_A_SIDE', 'ELEVEN_A_SIDE']),
  tournamentFormat: z.enum(['SINGLE_ELIMINATION', 'DOUBLE_ELIMINATION', 'ROUND_ROBIN']),
  teamCount: z.number().int().refine((n) => [4, 8, 16, 32].includes(n), {
    message: 'Количество команд должно быть 4, 8, 16 или 32',
  }),
  startDate: z.string().datetime(),
  endDate: z.string().datetime(),
  entryFee: z.number().min(0).default(0),
  prizePool: z.number().min(0).default(0),
});

/**
 * Алгоритм перемешивания Фишера-Йейтса.
 * @param {Array} array - Массив для перемешивания
 * @returns {Array} Перемешанный массив (мутирует оригинал)
 */
function fisherYatesShuffle(array) {
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
  return array;
}

function assertTournamentOrganizer(tournament, organizerId) {
  if (tournament.organizerId !== organizerId) {
    throw new AppError('Недостаточно прав', 'FORBIDDEN');
  }
}

function getRoundName(round, totalRounds) {
  if (round === totalRounds) return 'Финал';
  if (round === totalRounds - 1) return 'Полуфинал';
  if (round === totalRounds - 2) return 'Четвертьфинал';
  return `Раунд ${round}`;
}

/**
 * Матч финала сетки (grand final или финал верхней сетки в одиночной олимпийке).
 * Не путать с полуфиналами: берём единственный слот максимального раунда UPPER, либо phase FINAL.
 */
function pickBracketFinalMatch(tournament) {
  const matches = tournament.matches || [];
  const finals = matches.filter((m) => m.phase === 'FINAL');
  if (finals.length) {
    return finals.sort((a, b) => b.roundNumber - a.roundNumber || b.slotNumber - a.slotNumber)[0];
  }
  const upper = matches.filter((m) => m.phase === 'UPPER');
  if (!upper.length) return null;
  const maxR = Math.max(...upper.map((m) => m.roundNumber));
  const topRound = upper.filter((m) => m.roundNumber === maxR);
  if (topRound.length !== 1) return null;
  return topRound[0];
}

async function createMatchEntity(tx, tournament, organizerId, title, dateTime) {
  return tx.match.create({
    data: {
      title,
      cityId: tournament.cityId,
      organizerId,
      format: tournament.matchFormat,
      type: 'TOURNAMENT',
      status: 'OPEN',
      dateTime,
      entryFee: 0,
      prizePool: 0,
      isPrivate: false,
      participationType: 'TEAM',
    },
  });
}

const MAX_PLAYERS_BY_FORMAT = {
  FIVE_A_SIDE: 10,
  SIX_A_SIDE: 12,
  SEVEN_A_SIDE: 14,
  ELEVEN_A_SIDE: 22,
};

function maxRosterPerSide(matchFormat) {
  const total = MAX_PLAYERS_BY_FORMAT[matchFormat] || 22;
  return Math.max(1, Math.floor(total / 2));
}

/** Добавляет в матч участников команд (игроков из состава + капитан), ограничение по формату матча */
async function attachTeamParticipants(tx, matchId, homeTeam, awayTeam, matchFormat) {
  const cap = maxRosterPerSide(matchFormat);
  const payload = [];

  const collectUserIdsForTeam = async (team) => {
    const ordered = [];
    const pushUnique = (uid) => {
      if (!uid || ordered.includes(uid)) return;
      ordered.push(uid);
    };
    pushUnique(team?.captainId);
    const members = team
      ? await tx.teamMember.findMany({
        where: { teamId: team.id },
        select: { userId: true },
        orderBy: { id: 'asc' },
      })
      : [];
    for (const m of members) {
      pushUnique(m.userId);
    }
    return ordered.slice(0, cap);
  };

  const addSide = async (team, side) => {
    if (!team) return;
    const userIds = await collectUserIdsForTeam(team);
    for (const userId of userIds) {
      payload.push({
        matchId,
        userId,
        teamId: team.id,
        side,
      });
    }
  };

  await addSide(homeTeam, '1');
  await addSide(awayTeam, '2');

  if (!payload.length) return;

  // Дубликат одного пользователя на обе стороны (редкий случай общего капитана) —
  // оставляем первую позицию, остальное отбрасываем под (matchId, userId).
  const uniqueByUser = [];
  const seenUsers = new Set();
  for (const row of payload) {
    if (seenUsers.has(row.userId)) {
      logger.warn('Пропуск дублирующегося пользователя в матче турнира', {
        matchId,
        userId: row.userId,
        teamId: row.teamId,
      });
      continue;
    }
    seenUsers.add(row.userId);
    uniqueByUser.push(row);
  }

  if (uniqueByUser.length) {
    await tx.matchParticipant.createMany({
      data: uniqueByUser,
      skipDuplicates: true,
    });
  }
}

function buildSingleEliminationStructure(teams) {
  const rounds = [];
  let current = teams.map((team, index) => ({
    homeTeam: index % 2 === 0 ? team : null,
    awayTeam: index % 2 === 1 ? team : null,
  }));
  let roundNumber = 1;
  while (current.length > 0) {
    const matches = [];
    for (let i = 0; i < current.length; i += 2) {
      const left = current[i];
      const right = current[i + 1];
      if (!right) {
        matches.push({
          homeTeam: left?.homeTeam || left?.awayTeam || null,
          awayTeam: null,
        });
      } else {
        matches.push({
          homeTeam: left?.homeTeam || left?.awayTeam || null,
          awayTeam: right?.homeTeam || right?.awayTeam || null,
        });
      }
    }
    rounds.push({ roundNumber, matches });
    if (matches.length === 1) break;
    current = new Array(matches.length).fill(null).map(() => ({ homeTeam: null, awayTeam: null }));
    roundNumber += 1;
  }
  return rounds;
}

function buildRoundRobinSchedule(teams) {
  const pool = [...teams];
  if (pool.length % 2 === 1) pool.push(null);
  const rounds = [];
  const totalRounds = pool.length - 1;
  const half = pool.length / 2;
  let arr = [...pool];
  for (let round = 1; round <= totalRounds; round += 1) {
    const matches = [];
    for (let i = 0; i < half; i += 1) {
      const a = arr[i];
      const b = arr[arr.length - 1 - i];
      if (a && b) {
        matches.push({ homeTeam: a, awayTeam: b });
      }
    }
    rounds.push({ roundNumber: round, matches });
    const fixed = arr[0];
    const rotate = arr.slice(1);
    rotate.unshift(rotate.pop());
    arr = [fixed, ...rotate];
  }
  return rounds;
}

async function createStandings(tx, tournamentId, teams) {
  await tx.tournamentStanding.createMany({
    data: teams.map((team) => ({
      tournamentId,
      teamId: team.id,
    })),
    skipDuplicates: true,
  });
}

async function appendTeamToTournamentMatch(tx, tournamentMatch, teamId, side) {
  const team = await tx.team.findUnique({ where: { id: teamId } });
  if (!team) return;
  const exists = await tx.matchParticipant.findFirst({
    where: {
      matchId: tournamentMatch.matchId,
      teamId,
    },
  });
  if (!exists) {
    await tx.matchParticipant.create({
      data: {
        matchId: tournamentMatch.matchId,
        userId: team.captainId,
        teamId,
        side: side === 'HOME' ? '1' : '2',
      },
    });
  }
}

async function loadTournamentForRead(tournamentId) {
  const tournament = await prisma.tournament.findUnique({
    where: { id: tournamentId },
    include: {
      city: true,
      organizer: {
        select: {
          id: true,
          nickname: true,
          fullName: true,
          avatarUrl: true,
          isOrganizer: true,
        },
      },
      participants: {
        include: {
          team: true,
        },
      },
      standings: {
        include: { team: true },
        orderBy: [{ points: 'desc' }, { goalDiff: 'desc' }, { goalsFor: 'desc' }],
      },
      matches: {
        include: {
          match: {
            include: {
              result: true,
              participants: {
                include: {
                  team: {
                    select: { id: true, name: true, logoUrl: true },
                  },
                  user: {
                    select: { id: true, nickname: true, avatarUrl: true },
                  },
                },
              },
              events: {
                include: {
                  player: { select: { id: true, nickname: true, avatarUrl: true } },
                  relatedPlayer: { select: { id: true, nickname: true, avatarUrl: true } },
                },
                orderBy: { minute: 'asc' },
              },
            },
          },
          homeTeam: { select: { id: true, name: true, logoUrl: true } },
          awayTeam: { select: { id: true, name: true, logoUrl: true } },
          winnerTeam: { select: { id: true, name: true, logoUrl: true } },
          loserTeam: { select: { id: true, name: true, logoUrl: true } },
        },
        orderBy: [{ phase: 'asc' }, { roundNumber: 'asc' }, { slotNumber: 'asc' }],
      },
    },
  });

  if (!tournament) {
    throw new AppError('Турнир не найден', 'NOT_FOUND');
  }
  return tournament;
}

/**
 * Создать новый турнир.
 * @param {string} organizerId - ID организатора
 * @param {object} data - Данные турнира
 * @returns {Promise<object>} Созданный турнир с city и organizer
 */
async function createTournament(organizerId, data) {
  const parsed = createTournamentSchema.safeParse(data);
  if (!parsed.success) {
    throw new AppError(parsed.error.errors[0].message, 'VALIDATION_ERROR');
  }

  const d = parsed.data;
  const prizePoolNum = Number(d.prizePool) || 0;

  return prisma.$transaction(async (tx) => {
    const tournament = await tx.tournament.create({
      data: {
        name: d.name,
        cityId: d.cityId,
        organizerId,
        matchFormat: d.matchFormat,
        tournamentFormat: d.tournamentFormat,
        teamCount: d.teamCount,
        startDate: new Date(d.startDate),
        endDate: new Date(d.endDate),
        entryFee: d.entryFee,
        prizePool: prizePoolNum,
        status: 'REGISTRATION',
      },
      include: {
        city: true,
        organizer: {
          select: {
            id: true,
            nickname: true,
            fullName: true,
            avatarUrl: true,
            isOrganizer: true,
          },
        },
      },
    });

    if (prizePoolNum > 0) {
      await transactionService.processTransaction(organizerId, 'TOURNAMENT_RESERVE', prizePoolNum, tx, {
        relatedTournamentId: tournament.id,
        description: `Резерв призового фонда турнира «${tournament.name}»`,
      });
    }

    return tournament;
  });
}

async function getTournaments(filters = {}) {
  const { cityId, status, cursor, limit = 20, search } = filters;

  const where = {};
  if (cityId) where.cityId = cityId;
  if (status) where.status = status;
  if (search) {
    where.name = {
      contains: search,
      mode: 'insensitive',
    };
  }

  const queryOptions = {
    where,
    take: limit + 1,
    orderBy: { startDate: 'asc' },
    include: {
      city: true,
      organizer: {
        select: { id: true, nickname: true, avatarUrl: true },
      },
      _count: { select: { participants: true } },
    },
  };

  if (cursor) {
    queryOptions.cursor = { id: cursor };
    queryOptions.skip = 1;
  }

  const tournaments = await prisma.tournament.findMany(queryOptions);

  let nextCursor = null;
  if (tournaments.length > limit) {
    const last = tournaments.pop();
    nextCursor = last.id;
  }

  return { tournaments, nextCursor };
}

async function getTournamentById(tournamentId) {
  return loadTournamentForRead(tournamentId);
}

/**
 * Зарегистрировать команду на турнир.
 * Только капитан команды может зарегистрировать её.
 * @param {string} tournamentId - ID турнира
 * @param {string} teamId - ID команды
 * @param {string} captainId - ID капитана (инициатор)
 * @returns {Promise<object>} Созданный TournamentParticipant
 */
async function registerTeam(tournamentId, teamId, captainId) {
  const tournament = await prisma.tournament.findUnique({
    where: { id: tournamentId },
    include: { _count: { select: { participants: true } } },
  });

  if (!tournament) {
    throw new AppError('Турнир не найден', 'NOT_FOUND');
  }

  if (tournament.status !== 'REGISTRATION') {
    throw new AppError('Регистрация на турнир закрыта', 'VALIDATION_ERROR');
  }

  const team = await prisma.team.findUnique({ where: { id: teamId } });
  if (!team) {
    throw new AppError('Команда не найдена', 'NOT_FOUND');
  }

  if (team.isArchived) {
    throw new AppError('Нельзя зарегистрировать архивную команду', 'VALIDATION_ERROR');
  }

  if (team.captainId !== captainId) {
    throw new AppError('Только капитан команды может зарегистрировать её на турнир', 'FORBIDDEN');
  }

  const sameCaptainAlreadyRegistered = await prisma.tournamentParticipant.findFirst({
    where: {
      tournamentId,
      team: {
        captainId,
      },
    },
  });
  if (sameCaptainAlreadyRegistered) {
    throw new AppError('Капитан уже зарегистрировал другую команду в этом турнире', 'VALIDATION_ERROR');
  }

  if (tournament._count.participants >= tournament.teamCount) {
    throw new AppError('Все места в турнире заняты', 'VALIDATION_ERROR');
  }

  const existing = await prisma.tournamentParticipant.findUnique({
    where: { tournamentId_teamId: { tournamentId, teamId } },
  });

  if (existing) {
    throw new AppError('Команда уже зарегистрирована в этом турнире', 'VALIDATION_ERROR');
  }

  const fee = Number(tournament.entryFee) || 0;
  const { participant, newCount } = await prisma.$transaction(async (tx) => {
    if (fee > 0) {
      await transactionService.freezeBalance(captainId, fee, tx, {
        relatedTournamentId: tournamentId,
        description: `Взнос за турнир «${tournament.name}»`,
      });
    }
    const created = await tx.tournamentParticipant.create({
      data: { tournamentId, teamId },
      include: { team: true },
    });
    return { participant: created, newCount: tournament._count.participants + 1 };
  });

  // Автожеребьёвка: как только турнир полностью укомплектован, сразу создаём сетку.
  if (newCount === tournament.teamCount) {
    logger.info('Автожеребьевка: турнир заполнен, запускаем генерацию сетки', {
      tournamentId,
      organizerId: tournament.organizerId,
      teamCount: tournament.teamCount,
    });
    await generateBracket(tournamentId, tournament.organizerId);
  }

  return participant;
}

async function generateBracket(tournamentId, organizerId) {
  logger.info('Запуск генерации сетки', { tournamentId, organizerId });

  const tournament = await prisma.tournament.findUnique({
    where: { id: tournamentId },
    include: {
      participants: { include: { team: true } },
    },
  });

  if (!tournament) {
    throw new AppError('Турнир не найден', 'NOT_FOUND');
  }

  assertTournamentOrganizer(tournament, organizerId);

  if (tournament.status !== 'REGISTRATION') {
    throw new AppError('Генерация сетки возможна только в статусе REGISTRATION', 'VALIDATION_ERROR');
  }

  if (tournament.participants.length !== tournament.teamCount) {
    throw new AppError(
      `Для генерации сетки необходимо ровно ${tournament.teamCount} команд, зарегистрировано: ${tournament.participants.length}`,
      'VALIDATION_ERROR'
    );
  }

  const shuffledTeams = fisherYatesShuffle([...tournament.participants]).map((p) => p.team);
  const totalRounds = Math.log2(shuffledTeams.length);
  const singleRounds = buildSingleEliminationStructure(shuffledTeams);
  const roundRobinRounds = buildRoundRobinSchedule(shuffledTeams);

  const createdMatches = await prisma.$transaction(async (tx) => {
    const createdMatchesInRound1 = [];
    const createdTournamentMatches = [];

    const persistTournamentMatch = async ({
      phase,
      round,
      slot,
      title,
      dateTime,
      homeTeam,
      awayTeam,
      feedHomeType = null,
      feedHomeRef = null,
      feedAwayType = null,
      feedAwayRef = null,
    }) => {
      const match = await createMatchEntity(tx, tournament, organizerId, title, dateTime);
      await attachTeamParticipants(tx, match.id, homeTeam, awayTeam, tournament.matchFormat);
      const tm = await tx.tournamentMatch.create({
        data: {
          matchId: match.id,
          tournamentId,
          round,
          bracketSlot: slot,
          phase,
          roundNumber: round,
          slotNumber: slot,
          homeTeamId: homeTeam?.id || null,
          awayTeamId: awayTeam?.id || null,
          feedHomeType,
          feedHomeRef,
          feedAwayType,
          feedAwayRef,
          matchDateTime: dateTime,
        },
      });
      if (round === 1 && phase !== 'LOWER') {
        createdMatchesInRound1.push(match);
      }
      createdTournamentMatches.push(tm);
      return tm;
    };

    if (tournament.tournamentFormat === 'ROUND_ROBIN') {
      await createStandings(tx, tournamentId, shuffledTeams);
      for (const round of roundRobinRounds) {
        for (let slot = 0; slot < round.matches.length; slot += 1) {
          const pair = round.matches[slot];
          await persistTournamentMatch({
            phase: 'GROUP',
            round: round.roundNumber,
            slot,
            title: `${tournament.name} — Тур ${round.roundNumber}: ${pair.homeTeam.name} vs ${pair.awayTeam.name}`,
            dateTime: tournament.startDate,
            homeTeam: pair.homeTeam,
            awayTeam: pair.awayTeam,
            feedHomeType: 'TEAM',
            feedHomeRef: pair.homeTeam.id,
            feedAwayType: 'TEAM',
            feedAwayRef: pair.awayTeam.id,
          });
        }
      }
    } else {
      const upperMatchIdsByRound = new Map();
      for (const round of singleRounds) {
        const ids = [];
        for (let slot = 0; slot < round.matches.length; slot += 1) {
          const pair = round.matches[slot];
          const title = `${tournament.name} — ${getRoundName(round.roundNumber, totalRounds)} (${round.roundNumber}.${slot + 1})`;
          const tm = await persistTournamentMatch({
            phase: 'UPPER',
            round: round.roundNumber,
            slot,
            title,
            dateTime: round.roundNumber === 1 ? tournament.startDate : tournament.endDate,
            homeTeam: pair.homeTeam,
            awayTeam: pair.awayTeam,
            feedHomeType: pair.homeTeam ? 'TEAM' : 'WINNER',
            feedHomeRef: pair.homeTeam ? pair.homeTeam.id : null,
            feedAwayType: pair.awayTeam ? 'TEAM' : 'WINNER',
            feedAwayRef: pair.awayTeam ? pair.awayTeam.id : null,
          });
          ids.push(tm.id);
        }
        upperMatchIdsByRound.set(round.roundNumber, ids);
      }

      for (const round of singleRounds) {
        if (round.roundNumber >= singleRounds.length) break;
        const curr = upperMatchIdsByRound.get(round.roundNumber);
        const next = upperMatchIdsByRound.get(round.roundNumber + 1);
        for (let slot = 0; slot < curr.length; slot += 1) {
          const nextSlot = Math.floor(slot / 2);
          await tx.tournamentMatch.update({
            where: { id: curr[slot] },
            data: {
              nextWinMatchId: next[nextSlot],
              nextWinSide: slot % 2 === 0 ? 'HOME' : 'AWAY',
            },
          });
        }
      }

      if (tournament.tournamentFormat === 'DOUBLE_ELIMINATION') {
        // Базовая рабочая lower/final схема для double elimination.
        const lowerRound1 = [];
        const upperR1 = upperMatchIdsByRound.get(1) || [];
        for (let i = 0; i < upperR1.length / 2; i += 1) {
          const tm = await persistTournamentMatch({
            phase: 'LOWER',
            round: 1,
            slot: i,
            title: `${tournament.name} — Lower R1 (${i + 1})`,
            dateTime: tournament.endDate,
            homeTeam: null,
            awayTeam: null,
            feedHomeType: 'LOSER',
            feedHomeRef: upperR1[i * 2],
            feedAwayType: 'LOSER',
            feedAwayRef: upperR1[i * 2 + 1],
          });
          lowerRound1.push(tm.id);
          await tx.tournamentMatch.update({
            where: { id: upperR1[i * 2] },
            data: {
              nextLoseMatchId: tm.id,
              nextLoseSide: 'HOME',
            },
          });
          await tx.tournamentMatch.update({
            where: { id: upperR1[i * 2 + 1] },
            data: {
              nextLoseMatchId: tm.id,
              nextLoseSide: 'AWAY',
            },
          });
        }

        const upperFinal = (upperMatchIdsByRound.get(singleRounds.length) || [])[0];
        let lowerFinal = lowerRound1[0] || null;
        if (lowerRound1.length > 1) {
          const lf = await persistTournamentMatch({
            phase: 'LOWER',
            round: 2,
            slot: 0,
            title: `${tournament.name} — Lower Final`,
            dateTime: tournament.endDate,
            homeTeam: null,
            awayTeam: null,
            feedHomeType: 'WINNER',
            feedHomeRef: lowerRound1[0],
            feedAwayType: 'WINNER',
            feedAwayRef: lowerRound1[1],
          });
          lowerFinal = lf.id;
          await tx.tournamentMatch.update({
            where: { id: lowerRound1[0] },
            data: { nextWinMatchId: lf.id, nextWinSide: 'HOME' },
          });
          await tx.tournamentMatch.update({
            where: { id: lowerRound1[1] },
            data: { nextWinMatchId: lf.id, nextWinSide: 'AWAY' },
          });
        }

        if (upperFinal && lowerFinal) {
          const grandFinal = await persistTournamentMatch({
            phase: 'FINAL',
            round: 1,
            slot: 0,
            title: `${tournament.name} — Grand Final`,
            dateTime: tournament.endDate,
            homeTeam: null,
            awayTeam: null,
            feedHomeType: 'WINNER',
            feedHomeRef: upperFinal,
            feedAwayType: 'WINNER',
            feedAwayRef: lowerFinal,
          });
          await tx.tournamentMatch.update({
            where: { id: upperFinal },
            data: { nextWinMatchId: grandFinal.id, nextWinSide: 'HOME' },
          });
          await tx.tournamentMatch.update({
            where: { id: lowerFinal },
            data: { nextWinMatchId: grandFinal.id, nextWinSide: 'AWAY' },
          });
        }
      }
    }

    await tx.tournament.update({
      where: { id: tournamentId },
      data: { status: 'IN_PROGRESS' },
    });

    return createdMatchesInRound1;
  });

  logger.info('Сетка турнира сгенерирована', {
    tournamentId,
    organizerId,
    createdMatches: createdMatches.length,
  });

  return createdMatches;
}

/**
 * Обновить результат матча в турнире.
 * Для SINGLE_ELIMINATION — добавляет победителя в следующий раунд.
 * @param {string} tournamentMatchId - ID TournamentMatch
 * @param {object} result - { team1Score, team2Score }
 * @param {string} organizerId - ID организатора
 * @returns {Promise<object>} Обновлённый TournamentMatch
 */
async function updateTournamentMatchResult(tournamentMatchIdOrMatchId, result, organizerId) {
  const { team1Score, team2Score } = result;
  logger.info('Обновление результата турнирного матча', {
    tournamentMatchIdOrMatchId,
    organizerId,
    team1Score,
    team2Score,
  });

  let tournamentMatch = await prisma.tournamentMatch.findUnique({
    where: { id: tournamentMatchIdOrMatchId },
    include: { match: { include: { participants: true } }, tournament: true },
  });
  if (!tournamentMatch) {
    tournamentMatch = await prisma.tournamentMatch.findFirst({
      where: { matchId: tournamentMatchIdOrMatchId },
      include: { match: { include: { participants: true } }, tournament: true },
    });
  }

  if (!tournamentMatch) {
    throw new AppError('Матч турнира не найден', 'NOT_FOUND');
  }

  assertTournamentOrganizer(tournamentMatch.tournament, organizerId);

  if (tournamentMatch.match.status === 'OPEN') {
    await matchService.updateStatus(tournamentMatch.matchId, 'IN_PROGRESS', organizerId);
  }

  if (tournamentMatch.match.status === 'FINISHED' || tournamentMatch.match.status === 'CANCELLED') {
    throw new AppError('Матч уже завершён или отменён', 'VALIDATION_ERROR');
  }

  const refreshed = await prisma.match.findUnique({ where: { id: tournamentMatch.matchId } });
  if (refreshed.status !== 'IN_PROGRESS') {
    throw new AppError('Матч должен быть в процессе для ввода счёта', 'VALIDATION_ERROR');
  }

  await matchService.finishMatch(tournamentMatch.matchId, { team1Score, team2Score }, organizerId);

  const finished = await prisma.matchResult.findUnique({ where: { matchId: tournamentMatch.matchId } });
  const participants = await prisma.matchParticipant.findMany({
    where: { matchId: tournamentMatch.matchId },
  });
  const homeTeamId = participants.find((p) => p.side === '1')?.teamId || null;
  const awayTeamId = participants.find((p) => p.side === '2')?.teamId || null;
  let winnerTeamId = null;
  let loserTeamId = null;
  if (finished?.resultType === 'TEAM_1') {
    winnerTeamId = homeTeamId;
    loserTeamId = awayTeamId;
  } else if (finished?.resultType === 'TEAM_2') {
    winnerTeamId = awayTeamId;
    loserTeamId = homeTeamId;
  }

  await prisma.$transaction(async (tx) => {
    await tx.tournamentMatch.update({
      where: { id: tournamentMatch.id },
      data: {
        homeTeamId,
        awayTeamId,
        winnerTeamId,
        loserTeamId,
      },
    });

    if (winnerTeamId && tournamentMatch.nextWinMatchId) {
      const nextWinMatch = await tx.tournamentMatch.findUnique({
        where: { id: tournamentMatch.nextWinMatchId },
      });
      if (nextWinMatch) {
        await tx.tournamentMatch.update({
          where: { id: nextWinMatch.id },
          data: tournamentMatch.nextWinSide === 'AWAY'
            ? { awayTeamId: winnerTeamId }
            : { homeTeamId: winnerTeamId },
        });
        await appendTeamToTournamentMatch(tx, nextWinMatch, winnerTeamId, tournamentMatch.nextWinSide || 'HOME');
      }
    }

    if (loserTeamId && tournamentMatch.nextLoseMatchId) {
      const nextLoseMatch = await tx.tournamentMatch.findUnique({
        where: { id: tournamentMatch.nextLoseMatchId },
      });
      if (nextLoseMatch) {
        await tx.tournamentMatch.update({
          where: { id: nextLoseMatch.id },
          data: tournamentMatch.nextLoseSide === 'AWAY'
            ? { awayTeamId: loserTeamId }
            : { homeTeamId: loserTeamId },
        });
        await appendTeamToTournamentMatch(tx, nextLoseMatch, loserTeamId, tournamentMatch.nextLoseSide || 'HOME');
      }
    }

    if (tournamentMatch.tournament.tournamentFormat === 'ROUND_ROBIN') {
      const homeStanding = await tx.tournamentStanding.findUnique({
        where: {
          tournamentId_teamId: {
            tournamentId: tournamentMatch.tournamentId,
            teamId: homeTeamId,
          },
        },
      });
      const awayStanding = await tx.tournamentStanding.findUnique({
        where: {
          tournamentId_teamId: {
            tournamentId: tournamentMatch.tournamentId,
            teamId: awayTeamId,
          },
        },
      });

      if (homeStanding && awayStanding && finished) {
        const updateHome = {
          played: { increment: 1 },
          goalsFor: { increment: finished.team1Score },
          goalsAgainst: { increment: finished.team2Score },
          goalDiff: { increment: finished.team1Score - finished.team2Score },
        };
        const updateAway = {
          played: { increment: 1 },
          goalsFor: { increment: finished.team2Score },
          goalsAgainst: { increment: finished.team1Score },
          goalDiff: { increment: finished.team2Score - finished.team1Score },
        };
        if (finished.resultType === 'TEAM_1') {
          updateHome.wins = { increment: 1 };
          updateHome.points = { increment: 3 };
          updateAway.losses = { increment: 1 };
        } else if (finished.resultType === 'TEAM_2') {
          updateAway.wins = { increment: 1 };
          updateAway.points = { increment: 3 };
          updateHome.losses = { increment: 1 };
        } else {
          updateHome.draws = { increment: 1 };
          updateAway.draws = { increment: 1 };
          updateHome.points = { increment: 1 };
          updateAway.points = { increment: 1 };
        }
        await tx.tournamentStanding.update({ where: { id: homeStanding.id }, data: updateHome });
        await tx.tournamentStanding.update({ where: { id: awayStanding.id }, data: updateAway });
      }
    }
  });

  const allMatches = await prisma.tournamentMatch.findMany({
    where: { tournamentId: tournamentMatch.tournamentId },
    include: { match: true },
  });
  const unfinished = allMatches.filter((m) => m.match.status !== 'FINISHED' && m.match.status !== 'CANCELLED');
  if (unfinished.length === 0) {
    // Раньше здесь ставили status FINISHED без выплат — тогда distributePrizes навсегда отказывалась
    // («уже распределены»), а взносы капитанов оставались в frozenBalance.
    await distributePrizes(tournamentMatch.tournamentId, tournamentMatch.tournament.organizerId);
  }

  return getTournamentMatchByIdOrMatchId(tournamentMatch.id);
}

/**
 * Получить связку TournamentMatch по id TournamentMatch или id Match.
 * @param {string} tournamentMatchIdOrMatchId
 * @returns {Promise<object>}
 */
async function getTournamentMatchByIdOrMatchId(tournamentMatchIdOrMatchId) {
  let tournamentMatch = await prisma.tournamentMatch.findUnique({
    where: { id: tournamentMatchIdOrMatchId },
    include: {
      match: {
        include: {
          result: true,
          participants: {
            include: {
              team: { select: { id: true, name: true, logoUrl: true } },
              user: { select: { id: true, nickname: true, avatarUrl: true } },
            },
          },
          events: {
            include: {
              player: { select: { id: true, nickname: true, avatarUrl: true } },
              relatedPlayer: { select: { id: true, nickname: true, avatarUrl: true } },
            },
            orderBy: { minute: 'asc' },
          },
        },
      },
      tournament: true,
    },
  });

  if (!tournamentMatch) {
    tournamentMatch = await prisma.tournamentMatch.findFirst({
      where: { matchId: tournamentMatchIdOrMatchId },
      include: {
        match: {
          include: {
            result: true,
            participants: {
              include: {
                team: { select: { id: true, name: true, logoUrl: true } },
                user: { select: { id: true, nickname: true, avatarUrl: true } },
              },
            },
            events: {
              include: {
                player: { select: { id: true, nickname: true, avatarUrl: true } },
                relatedPlayer: { select: { id: true, nickname: true, avatarUrl: true } },
              },
              orderBy: { minute: 'asc' },
            },
          },
        },
        tournament: true,
      },
    });
  }

  if (!tournamentMatch) {
    throw new AppError('Матч турнира не найден', 'NOT_FOUND');
  }

  return tournamentMatch;
}

/**
 * Пересобрать участников матча из текущих составов команд (протокол, круговые турниры).
 * Не трогает завершённые и отменённые матчи.
 */
async function syncTournamentMatchParticipants(tournamentId, tournamentMatchId, organizerId) {
  const tm = await getTournamentMatchByIdOrMatchId(tournamentMatchId);
  if (tm.tournamentId !== tournamentId) {
    throw new AppError('Матч не относится к турниру', 'NOT_FOUND');
  }
  assertTournamentOrganizer(tm.tournament, organizerId);
  if (!tm.homeTeamId || !tm.awayTeamId) {
    throw new AppError('В матче не заданы команды', 'VALIDATION_ERROR');
  }
  if (tm.match.status === 'FINISHED' || tm.match.status === 'CANCELLED') {
    throw new AppError('Нельзя обновить состав завершённого или отменённого матча', 'VALIDATION_ERROR');
  }

  const tournament = await prisma.tournament.findUnique({
    where: { id: tournamentId },
    select: { matchFormat: true },
  });
  const homeTeam = await prisma.team.findUnique({ where: { id: tm.homeTeamId } });
  const awayTeam = await prisma.team.findUnique({ where: { id: tm.awayTeamId } });

  await prisma.$transaction(async (tx) => {
    await tx.matchParticipant.deleteMany({ where: { matchId: tm.matchId } });
    await attachTeamParticipants(tx, tm.matchId, homeTeam, awayTeam, tournament.matchFormat);
  });

  return getTournamentMatchByIdOrMatchId(tm.id);
}

/**
 * Обновить участников во всех незавершённых матчах турнира (по составам команд).
 */
async function syncAllTournamentMatchParticipants(tournamentId, organizerId) {
  const tournament = await prisma.tournament.findUnique({
    where: { id: tournamentId },
    include: {
      matches: {
        include: {
          match: { select: { id: true, status: true } },
        },
      },
    },
  });
  if (!tournament) {
    throw new AppError('Турнир не найден', 'NOT_FOUND');
  }
  assertTournamentOrganizer(tournament, organizerId);

  for (const tm of tournament.matches) {
    if (!tm.homeTeamId || !tm.awayTeamId) continue;
    if (tm.match.status === 'FINISHED' || tm.match.status === 'CANCELLED') continue;
    const homeTeam = await prisma.team.findUnique({ where: { id: tm.homeTeamId } });
    const awayTeam = await prisma.team.findUnique({ where: { id: tm.awayTeamId } });
    await prisma.$transaction(async (tx) => {
      await tx.matchParticipant.deleteMany({ where: { matchId: tm.matchId } });
      await attachTeamParticipants(tx, tm.matchId, homeTeam, awayTeam, tournament.matchFormat);
    });
  }

  return getTournamentById(tournamentId);
}

async function setTournamentMatchSchedule(tournamentId, tournamentMatchId, organizerId, dateTimeRaw) {
  const dt = new Date(dateTimeRaw);
  if (Number.isNaN(dt.getTime())) {
    throw new AppError('Некорректная дата матча', 'VALIDATION_ERROR');
  }

  const tm = await getTournamentMatchByIdOrMatchId(tournamentMatchId);
  if (tm.tournamentId !== tournamentId) {
    throw new AppError('Матч не относится к турниру', 'NOT_FOUND');
  }
  assertTournamentOrganizer(tm.tournament, organizerId);

  await prisma.$transaction(async (tx) => {
    await tx.match.update({
      where: { id: tm.matchId },
      data: { dateTime: dt },
    });
    await tx.tournamentMatch.update({
      where: { id: tm.id },
      data: { matchDateTime: dt },
    });
  });

  return getTournamentMatchByIdOrMatchId(tm.id);
}

/**
 * Сколько средств организатор реально внёс в призовой фонд турнира:
 * сумма TOURNAMENT_RESERVE + устаревшие WITHDRAWAL с префиксами резерва/увеличения/досписания
 * минус сумма DEPOSIT при уменьшении призового фонда.
 *
 * @param {object} tx - клиент Prisma внутри $transaction (или prisma)
 * @param {string} organizerId
 * @param {string} tournamentId
 * @returns {Promise<number>}
 */
async function getOrganizerTournamentPrizePoolNetFunded(tx, organizerId, tournamentId) {
  const client = tx || prisma;
  const [reserveSum, legacyWithdrawals, poolIn] = await Promise.all([
    client.transaction.aggregate({
      where: {
        userId: organizerId,
        relatedTournamentId: tournamentId,
        type: 'TOURNAMENT_RESERVE',
        status: 'COMPLETED',
      },
      _sum: { amount: true },
    }),
    client.transaction.aggregate({
      where: {
        userId: organizerId,
        relatedTournamentId: tournamentId,
        type: 'WITHDRAWAL',
        status: 'COMPLETED',
        OR: [
          { description: { startsWith: 'Резерв призового фонда' } },
          { description: { startsWith: 'Увеличение призового фонда' } },
          { description: { startsWith: 'Досписание резерва призового фонда' } },
        ],
      },
      _sum: { amount: true },
    }),
    client.transaction.aggregate({
      where: {
        userId: organizerId,
        relatedTournamentId: tournamentId,
        type: 'DEPOSIT',
        status: 'COMPLETED',
        description: { startsWith: 'Уменьшение призового фонда' },
      },
      _sum: { amount: true },
    }),
  ]);
  const out =
    (Number(reserveSum._sum.amount) || 0) +
    (Number(legacyWithdrawals._sum.amount) || 0);
  return out - (Number(poolIn._sum.amount) || 0);
}

/**
 * Распределить призовой фонд турнира и при необходимости передать организатору собранные взносы.
 * Призовой фонд заранее списан с баланса организатора при создании/увеличении (TOURNAMENT_RESERVE); перед выплатой призёрам
 * проверяется, что внесённая сумма не меньше текущего prizePool — иначе выполняется досписание (устраняет «деньги из воздуха»).
 * При призовом фонде > 0: 1 место — 50%, 2 — 30%, 3 — 20%. Не выданный остаток (нет команды на место) возвращается организатору (DEPOSIT).
 * При prizePool === 0 призовые суммы не начисляются, но замороженные взносы снимаются и зачисляются организатору (как при финале турнира).
 * @param {string} tournamentId - ID турнира
 * @param {string} organizerId - ID организатора
 * @returns {Promise<object[]>} Созданные транзакции
 */
async function distributePrizes(tournamentId, organizerId) {
  const tournament = await prisma.tournament.findUnique({
    where: { id: tournamentId },
    include: {
      standings: true,
      participants: { include: { team: { select: { id: true, captainId: true, name: true } } } },
      matches: {
        include: {
          match: {
            include: {
              result: true,
              participants: true,
            },
          },
        },
        orderBy: [{ phase: 'asc' }, { roundNumber: 'desc' }, { slotNumber: 'desc' }],
      },
    },
  });

  if (!tournament) {
    throw new AppError('Турнир не найден', 'NOT_FOUND');
  }

  assertTournamentOrganizer(tournament, organizerId);

  if (tournament.status === 'FINISHED') {
    throw new AppError('Призы турнира уже распределены', 'VALIDATION_ERROR');
  }

  const placements = [];
  if (tournament.tournamentFormat === 'ROUND_ROBIN') {
    const sorted = [...tournament.standings].sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      if (b.goalDiff !== a.goalDiff) return b.goalDiff - a.goalDiff;
      return b.goalsFor - a.goalsFor;
    });
    placements.push(sorted[0]?.teamId || null, sorted[1]?.teamId || null, sorted[2]?.teamId || null);
  } else {
    const finalMatch = pickBracketFinalMatch(tournament);
    if (!finalMatch?.match?.result) {
      throw new AppError('Финальный матч ещё не завершён', 'VALIDATION_ERROR');
    }
    const participants = finalMatch.match.participants;
    const team1 = participants.find((p) => p.side === '1')?.teamId || null;
    const team2 = participants.find((p) => p.side === '2')?.teamId || null;
    if (finalMatch.match.result.resultType === 'TEAM_1') {
      placements.push(team1, team2);
    } else if (finalMatch.match.result.resultType === 'TEAM_2') {
      placements.push(team2, team1);
    } else {
      placements.push(team1, team2);
    }
    const semis = tournament.matches
      .filter((m) => m.phase === 'UPPER')
      .sort((a, b) => b.roundNumber - a.roundNumber)[1];
    placements.push(semis?.loserTeamId || null);
  }

  const [firstTeamId, secondTeamId, thirdTeamId] = placements;
  const payouts = [
    { teamId: firstTeamId, share: 0.5 },
    { teamId: secondTeamId, share: 0.3 },
    { teamId: thirdTeamId, share: 0.2 },
  ];
  const txs = [];
  const entryFee = Number(tournament.entryFee) || 0;

  const prizePoolNum = Number(tournament.prizePool) || 0;

  await prisma.$transaction(async (tx) => {
    if (prizePoolNum > 0) {
      const netFunded = await getOrganizerTournamentPrizePoolNetFunded(tx, tournament.organizerId, tournamentId);
      const gap = prizePoolNum - netFunded;
      if (gap > 0.01) {
        await transactionService.processTransaction(tournament.organizerId, 'TOURNAMENT_RESERVE', gap, tx, {
          relatedTournamentId: tournamentId,
          description: `Досписание резерва призового фонда турнира «${tournament.name}» перед выплатой призёрам`,
        });
      } else if (gap < -0.01) {
        const excess = -gap;
        await transactionService.processTransaction(tournament.organizerId, 'DEPOSIT', excess, tx, {
          relatedTournamentId: tournamentId,
          description: `Возврат избыточного резерва призового фонда турнира «${tournament.name}»`,
        });
      }
    }

    let totalPrizePaidOut = 0;
    for (const payout of payouts) {
      if (!payout.teamId) continue;
      const team = await tx.team.findUnique({ where: { id: payout.teamId } });
      if (!team) continue;
      const shareAmount = prizePoolNum * payout.share;
      if (shareAmount <= 0) continue;
      const transaction = await transactionService.awardPrize(team.captainId, shareAmount, tx, {
        description: `Приз за место в турнире «${tournament.name}»`,
        relatedTournamentId: tournamentId,
      });
      txs.push(transaction);
      totalPrizePaidOut += shareAmount;
    }

    const prizeRemainder = Math.max(0, prizePoolNum - totalPrizePaidOut);
    if (prizeRemainder > 0.001) {
      await transactionService.processTransaction(tournament.organizerId, 'DEPOSIT', prizeRemainder, tx, {
        relatedTournamentId: tournamentId,
        description: `Остаток призового фонда турнира «${tournament.name}» (места не заполнены)`,
      });
    }

    // Взносы команд: снимаем эскроу с капитанов и зачисляем организатору (как итог турнира).
    if (entryFee > 0 && tournament.participants?.length) {
      let totalToOrganizer = 0;
      for (const p of tournament.participants) {
        const captainId = p.team?.captainId;
        if (!captainId) continue;
        const released = await transactionService.unfreezeBalanceUpTo(captainId, entryFee, tx);
        totalToOrganizer += released;
      }
      if (totalToOrganizer > 0) {
        await transactionService.processTransaction(tournament.organizerId, 'DEPOSIT', totalToOrganizer, tx, {
          description: `Взносы команд турнира «${tournament.name}»`,
          relatedTournamentId: tournamentId,
        });
      }
    }

    await tx.tournament.update({
      where: { id: tournamentId },
      data: { status: 'FINISHED' },
    });
  });
  return txs;
}

const updateTournamentSchema = z
  .object({
    name: z.string().min(3).max(100).optional(),
    cityId: z.string().optional(),
    startDate: z.string().datetime().optional(),
    endDate: z.string().datetime().optional(),
    entryFee: z.number().min(0).optional(),
    prizePool: z.number().min(0).optional(),
  })
  .strict();

/**
 * Редактирование турнира организатором.
 * В REGISTRATION — почти все поля; в IN_PROGRESS — только название и даты окончания/приз.
 */
async function updateTournament(tournamentId, organizerId, raw, opts = {}) {
  const { isAdmin = false } = opts;
  const parsed = updateTournamentSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AppError(parsed.error.errors[0].message, 'VALIDATION_ERROR');
  }

  const tournament = await prisma.tournament.findUnique({ where: { id: tournamentId } });
  if (!tournament) throw new AppError('Турнир не найден', 'NOT_FOUND');
  if (!isAdmin && tournament.organizerId !== organizerId) {
    throw new AppError('Недостаточно прав', 'FORBIDDEN');
  }
  if (tournament.status === 'FINISHED' || tournament.status === 'CANCELLED') {
    throw new AppError('Нельзя редактировать завершённый турнир', 'VALIDATION_ERROR');
  }

  const d = parsed.data;
  const data = {};

  if (isAdmin && tournament.status !== 'FINISHED' && tournament.status !== 'CANCELLED') {
    if (d.name !== undefined) data.name = d.name;
    if (d.cityId !== undefined) {
      const city = await prisma.city.findUnique({ where: { id: d.cityId } });
      if (!city) throw new AppError('Город не найден', 'NOT_FOUND');
      data.cityId = d.cityId;
    }
    if (d.startDate !== undefined) data.startDate = new Date(d.startDate);
    if (d.endDate !== undefined) data.endDate = new Date(d.endDate);
    if (d.entryFee !== undefined) data.entryFee = d.entryFee;
    if (d.prizePool !== undefined) data.prizePool = Number(d.prizePool) || 0;
  } else if (tournament.status === 'REGISTRATION') {
    if (d.name !== undefined) data.name = d.name;
    if (d.cityId !== undefined) {
      const city = await prisma.city.findUnique({ where: { id: d.cityId } });
      if (!city) throw new AppError('Город не найден', 'NOT_FOUND');
      data.cityId = d.cityId;
    }
    if (d.startDate !== undefined) data.startDate = new Date(d.startDate);
    if (d.endDate !== undefined) data.endDate = new Date(d.endDate);
    if (d.entryFee !== undefined) data.entryFee = d.entryFee;
    if (d.prizePool !== undefined) data.prizePool = Number(d.prizePool) || 0;
  } else if (tournament.status === 'IN_PROGRESS') {
    if (d.name !== undefined) data.name = d.name;
    if (d.endDate !== undefined) data.endDate = new Date(d.endDate);
    if (d.prizePool !== undefined) data.prizePool = Number(d.prizePool) || 0;
    if (d.cityId !== undefined || d.startDate !== undefined || d.entryFee !== undefined) {
      throw new AppError('В процессе турнира можно менять только название, дату окончания и приз', 'VALIDATION_ERROR');
    }
  }

  const ownerId = tournament.organizerId;
  const prizeDelta =
    d.prizePool !== undefined
      ? (Number(d.prizePool) || 0) - (Number(tournament.prizePool) || 0)
      : 0;

  if (Object.keys(data).length === 0 && prizeDelta === 0) {
    return getTournamentById(tournamentId);
  }

  await prisma.$transaction(async (tx) => {
    if (prizeDelta > 0) {
      await transactionService.processTransaction(ownerId, 'TOURNAMENT_RESERVE', prizeDelta, tx, {
        relatedTournamentId: tournamentId,
        description: `Увеличение призового фонда турнира «${tournament.name}»`,
      });
    } else if (prizeDelta < 0) {
      await transactionService.processTransaction(ownerId, 'DEPOSIT', -prizeDelta, tx, {
        relatedTournamentId: tournamentId,
        description: `Уменьшение призового фонда турнира «${tournament.name}»`,
      });
    }
    if (Object.keys(data).length > 0) {
      await tx.tournament.update({
        where: { id: tournamentId },
        data,
      });
    }
  });

  return getTournamentById(tournamentId);
}

module.exports = {
  createTournament,
  getTournaments,
  getTournamentById,
  registerTeam,
  generateBracket,
  updateTournamentMatchResult,
  distributePrizes,
  getOrganizerTournamentPrizePoolNetFunded,
  updateTournament,
  getTournamentMatchByIdOrMatchId,
  setTournamentMatchSchedule,
  syncTournamentMatchParticipants,
  syncAllTournamentMatchParticipants,
};
