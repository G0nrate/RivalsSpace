/**
 * Сервис матчей.
 * Полный жизненный цикл: создание, управление участниками, протокол, завершение.
 */
const { v4: uuidv4 } = require('uuid');
const { z } = require('zod');
const prisma = require('../utils/prisma');
const { AppError } = require('../middleware/error.middleware');
const transactionService = require('./transaction.service');
const { createLogger } = require('../utils/logger');

const logger = createLogger('MatchService');

// --- Максимальное количество игроков по формату ---
const MAX_PLAYERS = {
  FIVE_A_SIDE: 10,
  SIX_A_SIDE: 12,
  SEVEN_A_SIDE: 14,
  ELEVEN_A_SIDE: 22,
};

// --- Zod-схема создания матча ---
/** Сборные матчи (`INDIVIDUAL` в данных) — только бесплатно, без призового фонда. */
function assertIndividualMatchNoMoney(participationType, entryFee, prizePool) {
  if (participationType !== 'INDIVIDUAL') return;
  if (Number(entryFee) > 0 || Number(prizePool) > 0) {
    throw new AppError(
      'Сборный матч (индивидуальная запись игроков) возможен только без взноса и без призового фонда.',
      'VALIDATION_ERROR'
    );
  }
}

/** Товарищеские матчи — всегда без взноса и без призового фонда (платность только у соревновательных). */
function assertFriendlyMatchNoMoney(type, entryFee, prizePool) {
  if (type !== 'FRIENDLY') return;
  if (Number(entryFee) > 0 || Number(prizePool) > 0) {
    throw new AppError(
      'Товарищеский матч возможен только без взноса и без призового фонда.',
      'VALIDATION_ERROR'
    );
  }
}

const createMatchSchema = z.object({
  title: z.string().min(3).max(100),
  cityId: z.string(),
  venueId: z.string().optional(),
  format: z.enum(['FIVE_A_SIDE', 'SIX_A_SIDE', 'SEVEN_A_SIDE', 'ELEVEN_A_SIDE']),
  type: z.enum(['FRIENDLY', 'COMPETITIVE', 'TOURNAMENT']),
  dateTime: z.string().datetime(),
  entryFee: z.number().min(0).default(0),
  prizePool: z.number().min(0).default(0),
  isPrivate: z.boolean().default(false),
  participationType: z.enum(['INDIVIDUAL', 'TEAM']).default('INDIVIDUAL'),
});

// --- Ленивая загрузка сервисов для избежания circular dependency ---
function getNotificationService() {
  try { return require('./notification.service'); } catch { return null; }
}
function getEloService() {
  try { return require('./elo.service'); } catch { return null; }
}
function getReputationService() {
  try { return require('./reputation.service'); } catch { return null; }
}

/**
 * Отправить broadcast-уведомление участникам матча.
 * @param {string} matchId
 * @param {object} payload
 */
function broadcastToMatch(matchId, payload) {
  const ns = getNotificationService();
  if (ns) ns.broadcastToMatch(matchId, payload);
}

/** Целые неотрицательные голы для сравнения победителя (избегаем NaN, дробных, лишних строк). */
function coerceMatchScore(raw) {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.trunc(n);
}

function normalizeParticipantSide(side) {
  const s = String(side ?? '').trim();
  return s === '1' || s === '2' ? s : '';
}

/** Один платёж на userId даже если в данных есть дубликаты строк участника */
function uniqParticipantsByUser(parts) {
  const m = new Map();
  for (const p of parts) {
    if (!m.has(p.userId)) m.set(p.userId, p);
  }
  return [...m.values()];
}

/** Подписи к полям «Счёт команды 1/2» в протоколе (side 1 / side 2 в БД). */
function protocolScoreCaption(team1Score, team2Score) {
  return `в протоколе «Команда 1» : «Команда 2» = ${team1Score}:${team2Score}`;
}

/**
 * Только для сборников (INDIVIDUAL): если у обоих игроков side пустой — проставить 1 и 2.
 * Для командных матчей не вызывать: там много игроков, и эта ветка ошибочно давала VALIDATION_ERROR.
 */
async function repairTwoPlayerSidesIfAllMissing(matchId, participants, resultType, matchType) {
  if (resultType === 'DRAW' || matchType === 'TOURNAMENT') return participants;
  const missing = participants.filter((p) => !normalizeParticipantSide(p.side));
  if (missing.length === 0) return participants;
  if (participants.length !== 2 || missing.length !== 2) {
    throw new AppError(
      'У части игроков не указана команда (сторона 1 или 2). Откройте матч, встаньте на свою половину поля и сохраните состав, затем завершите снова.',
      'VALIDATION_ERROR'
    );
  }
  const sorted = [...participants].sort((a, b) => a.userId.localeCompare(b.userId));
  await prisma.$transaction([
    prisma.matchParticipant.update({ where: { id: sorted[0].id }, data: { side: '1' } }),
    prisma.matchParticipant.update({ where: { id: sorted[1].id }, data: { side: '2' } }),
  ]);
  return prisma.matchParticipant.findMany({ where: { matchId } });
}

/**
 * Создать новый матч.
 * @param {string} organizerId - ID организатора
 * @param {object} data - Данные матча
 * @returns {Promise<object>} Созданный матч с relations
 */
async function createMatch(organizerId, data) {
  // Валидация входных данных
  const parsed = createMatchSchema.safeParse(data);
  if (!parsed.success) {
    logger.error('Ошибка валидации при создании матча', { errors: parsed.error.errors });
    throw new AppError(parsed.error.errors[0].message, 'VALIDATION_ERROR');
  }

  const matchData = parsed.data;

  assertIndividualMatchNoMoney(matchData.participationType, matchData.entryFee, matchData.prizePool);
  assertFriendlyMatchNoMoney(matchData.type, matchData.entryFee, matchData.prizePool);

  // Проверка: дата матча должна быть в будущем
  if (new Date(matchData.dateTime) <= new Date()) {
    logger.error('Попытка создать матч с прошедшей датой', { dateTime: matchData.dateTime });
    throw new AppError('Дата матча должна быть в будущем', 'VALIDATION_ERROR');
  }

  // Генерация inviteCode для приватных матчей
  const inviteCode = matchData.isPrivate ? uuidv4() : null;

  try {
    const match = await prisma.match.create({
      data: {
        title: matchData.title,
        cityId: matchData.cityId,
        venueId: matchData.venueId || null,
        organizerId,
        format: matchData.format,
        type: matchData.type,
        status: 'OPEN',
        dateTime: new Date(matchData.dateTime),
        entryFee: matchData.entryFee,
        prizePool: matchData.prizePool,
        isPrivate: matchData.isPrivate,
        inviteCode,
        participationType: matchData.participationType,
      },
      include: {
        city: true,
        venue: true,
        organizer: {
          select: {
            id: true,
            nickname: true,
            fullName: true,
            avatarUrl: true,
            rating: true,
            isOrganizer: true,
          },
        },
      },
    });

    logger.info('Создан новый матч', {
      id: match.id,
      title: match.title,
      organizerId,
      format: match.format,
      dateTime: match.dateTime,
    });

    return match;
  } catch (error) {
    logger.error('Ошибка при создании матча', {
      organizerId,
      data: matchData,
      error: error.message,
      stack: error.stack,
    });
    throw error;
  }
}

/**
 * Получить список публичных матчей с фильтрацией и курсорной пагинацией.
 * @param {object} filters - Фильтры: cityId, status, format, type, dateTimeFrom, inviteCode, cursor, limit
 * @returns {Promise<{matches: object[], nextCursor: string|null}>}
 */
async function getMatches(filters = {}) {
  const {
    cityId,
    status,
    format,
    type,
    dateTimeFrom,
    inviteCode,
    cursor,
    limit = 20,
    search,
  } = filters;

  const where = {};

  // Если указан inviteCode, ищем приватный матч по коду
  if (inviteCode) {
    where.inviteCode = inviteCode;
    // Для поиска по inviteCode показываем и приватные матчи
  } else {
    // Иначе показываем только публичные матчи
    where.isPrivate = false;
  }

  if (cityId) where.cityId = cityId;
  if (status) where.status = status;
  if (format) where.format = format;
  if (type) where.type = type;
  if (dateTimeFrom) where.dateTime = { gte: new Date(dateTimeFrom) };
  if (search) {
    where.title = {
      contains: search,
      mode: 'insensitive',
    };
  }

  // Курсорная пагинация
  const queryOptions = {
    where,
    take: limit + 1, // Берём на 1 больше для определения nextCursor
    orderBy: { dateTime: 'asc' },
    include: {
      city: true,
      venue: true,
      organizer: {
        select: {
          id: true,
          nickname: true,
          avatarUrl: true,
        },
      },
      _count: { select: { participants: true } },
    },
  };

  if (cursor) {
    queryOptions.cursor = { id: cursor };
    queryOptions.skip = 1; // Пропускаем сам курсор
  }

  const matches = await prisma.match.findMany(queryOptions);

  let nextCursor = null;
  if (matches.length > limit) {
    const lastMatch = matches.pop(); // Убираем лишний элемент
    nextCursor = lastMatch.id;
  }

  return { matches, nextCursor };
}

/**
 * Получить матч по ID.
 * Если матч приватный — проверяем, является ли userId участником.
 * @param {string} matchId
 * @param {string} [userId] - ID текущего пользователя (опционально)
 * @returns {Promise<object>} Матч с полными данными
 */
async function getMatchById(matchId, userId) {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    include: {
      city: true,
      venue: true,
      organizer: {
        select: {
          id: true,
          nickname: true,
          fullName: true,
          avatarUrl: true,
          rating: true,
          isOrganizer: true,
        },
      },
      participants: {
        include: {
          user: {
            select: {
              id: true,
              nickname: true,
              avatarUrl: true,
            },
          },
        },
      },
      events: {
        include: {
          player: {
            select: { id: true, nickname: true, avatarUrl: true },
          },
          relatedPlayer: {
            select: { id: true, nickname: true, avatarUrl: true },
          },
        },
        orderBy: { minute: 'asc' },
      },
      result: true,
    },
  });

  if (!match) {
    throw new AppError('Матч не найден', 'NOT_FOUND');
  }

  // Приватный матч: доступен только участникам
  if (match.isPrivate) {
    const isParticipant =
      userId &&
      match.participants.some((p) => p.userId === userId);
    const isOrganizer = userId && match.organizerId === userId;

    if (!isParticipant && !isOrganizer) {
      throw new AppError('Матч не найден', 'NOT_FOUND');
    }
  }

  return match;
}

/**
 * Изменить статус матча.
 * Допустимые переходы: OPEN→IN_PROGRESS, IN_PROGRESS→FINISHED, OPEN→CANCELLED, IN_PROGRESS→CANCELLED.
 * При CANCELLED — возвращает взносы всем участникам.
 * @param {string} matchId
 * @param {string} newStatus
 * @param {string} organizerId
 * @returns {Promise<object>} Обновлённый матч
 */
async function updateStatus(matchId, newStatus, organizerId) {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    include: { participants: true },
  });

  if (!match) {
    throw new AppError('Матч не найден', 'NOT_FOUND');
  }

  // Проверка прав организатора
  if (match.organizerId !== organizerId) {
    throw new AppError('Недостаточно прав', 'FORBIDDEN');
  }

  // Валидация переходов статусов
  const validTransitions = {
    OPEN: ['IN_PROGRESS', 'CANCELLED'],
    IN_PROGRESS: ['FINISHED', 'CANCELLED'],
  };

  const allowed = validTransitions[match.status];
  if (!allowed || !allowed.includes(newStatus)) {
    throw new AppError(
      `Недопустимый переход статуса: ${match.status} → ${newStatus}`,
      'VALIDATION_ERROR'
    );
  }

  let updatedMatch;

  const entryFeeForMatch = match.type === 'TOURNAMENT' ? 0 : match.entryFee;

  if (newStatus === 'CANCELLED' && entryFeeForMatch > 0) {
    // Атомарно возвращаем взносы всем участникам
    updatedMatch = await prisma.$transaction(async (tx) => {
      for (const participant of match.participants) {
        await transactionService.refundEntryFee(participant.userId, entryFeeForMatch, tx);
      }

      return tx.match.update({
        where: { id: matchId },
        data: { status: newStatus },
      });
    });
  } else {
    updatedMatch = await prisma.match.update({
      where: { id: matchId },
      data: { status: newStatus },
    });
  }

  // Broadcast уведомление
  broadcastToMatch(matchId, { type: 'MATCH_STATUS_CHANGED', status: newStatus });

  return updatedMatch;
}

const updateMatchSchema = z
  .object({
    title: z.string().min(3).max(100).optional(),
    cityId: z.string().optional(),
    venueId: z.string().nullable().optional(),
    format: z.enum(['FIVE_A_SIDE', 'SIX_A_SIDE', 'SEVEN_A_SIDE', 'ELEVEN_A_SIDE']).optional(),
    type: z.enum(['FRIENDLY', 'COMPETITIVE', 'TOURNAMENT']).optional(),
    dateTime: z.string().datetime().optional(),
    entryFee: z.number().min(0).optional(),
    prizePool: z.number().min(0).optional(),
    isPrivate: z.boolean().optional(),
    participationType: z.enum(['INDIVIDUAL', 'TEAM']).optional(),
  })
  .strict();

/**
 * Обновить параметры матча (организатор или админ).
 * @param {string} matchId
 * @param {string} actorId
 * @param {object} raw
 * @param {{ isAdmin?: boolean }} opts
 */
async function updateMatch(matchId, actorId, raw, opts = {}) {
  const { isAdmin = false } = opts;
  const parsed = updateMatchSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AppError(parsed.error.errors[0].message, 'VALIDATION_ERROR');
  }

  const match = await prisma.match.findUnique({
    where: { id: matchId },
    include: { tournamentMatch: true },
  });

  if (!match) {
    throw new AppError('Матч не найден', 'NOT_FOUND');
  }

  if (!isAdmin && match.organizerId !== actorId) {
    throw new AppError('Недостаточно прав', 'FORBIDDEN');
  }

  if (!isAdmin) {
    if (match.status !== 'OPEN') {
      throw new AppError('Редактирование доступно только для матча в статусе OPEN', 'VALIDATION_ERROR');
    }
    if (match.tournamentMatch) {
      throw new AppError('Турнирный матч настраивается через турнир', 'VALIDATION_ERROR');
    }
  } else if (match.status === 'FINISHED' || match.status === 'CANCELLED') {
    throw new AppError('Нельзя редактировать завершённый или отменённый матч', 'VALIDATION_ERROR');
  }

  const d = parsed.data;
  const data = {};

  if (d.title !== undefined) data.title = d.title;
  if (d.cityId !== undefined) {
    const city = await prisma.city.findUnique({ where: { id: d.cityId } });
    if (!city) throw new AppError('Город не найден', 'NOT_FOUND');
    data.cityId = d.cityId;
  }
  if (d.venueId !== undefined) {
    if (d.venueId) {
      const venue = await prisma.venue.findUnique({ where: { id: d.venueId } });
      if (!venue) throw new AppError('Площадка не найдена', 'NOT_FOUND');
    }
    data.venueId = d.venueId;
  }
  if (d.format !== undefined) data.format = d.format;
  if (d.type !== undefined) data.type = d.type;
  if (d.dateTime !== undefined) {
    const dt = new Date(d.dateTime);
    if (dt <= new Date() && match.status === 'OPEN') {
      throw new AppError('Дата матча должна быть в будущем', 'VALIDATION_ERROR');
    }
    data.dateTime = dt;
  }
  if (d.entryFee !== undefined) data.entryFee = d.entryFee;
  if (d.prizePool !== undefined) data.prizePool = d.prizePool;
  if (d.isPrivate !== undefined) {
    data.isPrivate = d.isPrivate;
    if (d.isPrivate && !match.inviteCode) {
      data.inviteCode = uuidv4();
    }
    if (!d.isPrivate) {
      data.inviteCode = null;
    }
  }
  if (d.participationType !== undefined) data.participationType = d.participationType;

  const participationAfter = data.participationType ?? match.participationType;
  if (participationAfter === 'INDIVIDUAL') {
    data.entryFee = 0;
    data.prizePool = 0;
  }

  const typeAfter = data.type ?? match.type;
  const entryAfter =
    participationAfter === 'INDIVIDUAL'
      ? 0
      : data.entryFee !== undefined
        ? data.entryFee
        : Number(match.entryFee) || 0;
  const prizeAfter =
    participationAfter === 'INDIVIDUAL'
      ? 0
      : data.prizePool !== undefined
        ? data.prizePool
        : Number(match.prizePool) || 0;
  assertFriendlyMatchNoMoney(typeAfter, entryAfter, prizeAfter);

  if (Object.keys(data).length === 0) {
    return getMatchById(matchId);
  }

  await prisma.match.update({
    where: { id: matchId },
    data,
  });

  return getMatchById(matchId);
}

/**
 * Сгенерировать ссылку-приглашение для приватного матча.
 * @param {string} matchId
 * @param {string} organizerId
 * @returns {Promise<{inviteUrl: string}>}
 */
async function generateInviteLink(matchId, organizerId) {
  const match = await prisma.match.findUnique({ where: { id: matchId } });

  if (!match) {
    throw new AppError('Матч не найден', 'NOT_FOUND');
  }

  if (match.organizerId !== organizerId) {
    throw new AppError('Недостаточно прав', 'FORBIDDEN');
  }

  let { inviteCode } = match;

  // Генерируем inviteCode если его нет
  if (!inviteCode) {
    inviteCode = uuidv4();
    await prisma.match.update({
      where: { id: matchId },
      data: { inviteCode },
    });
  }

  const inviteUrl = `${process.env.FRONTEND_URL}/matches/join/${inviteCode}`;
  return { inviteUrl };
}

/**
 * Записаться на матч.
 * @param {string} userId
 * @param {string} matchId
 * @param {string} [inviteCode] - Код приглашения для приватных матчей
 * @param {string|null} [side] - Сторона/команда на поле ("1" или "2")
 * @returns {Promise<object>} Созданный MatchParticipant
 */
async function joinMatch(userId, matchId, inviteCode, position = null, side = null) {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    include: { _count: { select: { participants: true } } },
  });

  if (!match) {
    throw new AppError('Матч не найден', 'NOT_FOUND');
  }

  // Проверка статуса матча
  if (match.status !== 'OPEN') {
    throw new AppError('Запись на матч закрыта', 'VALIDATION_ERROR');
  }

  // Проверка: пользователь уже записан
  const existing = await prisma.matchParticipant.findUnique({
    where: { matchId_userId: { matchId, userId } },
  });
  if (existing) {
    throw new AppError('Вы уже записаны на этот матч', 'VALIDATION_ERROR');
  }

  // Проверка inviteCode для приватных матчей
  if (match.isPrivate) {
    if (!inviteCode || inviteCode !== match.inviteCode) {
      throw new AppError('Неверный код приглашения', 'FORBIDDEN');
    }
  }

  // Проверка вместимости
  const maxPlayers = MAX_PLAYERS[match.format];
  if (match._count.participants >= maxPlayers) {
    throw new AppError('Все места заняты', 'MATCH_FULL');
  }

  const entryFeeForMatch = match.type === 'TOURNAMENT' ? 0 : match.entryFee;

  // Всегда назначаем сторону, если не пришла явно: иначе при завершении все без side → в статистике у всех «поражение».
  let finalSide = side;
  if (!finalSide) {
    const participantsBySide = await prisma.matchParticipant.groupBy({
      by: ['side'],
      where: { matchId },
      _count: true,
    });

    const team1Count = participantsBySide.find((p) => p.side === '1')?._count || 0;
    const team2Count = participantsBySide.find((p) => p.side === '2')?._count || 0;

    finalSide = team1Count <= team2Count ? '1' : '2';
  }

  let participant;
  if (entryFeeForMatch > 0) {
    // Атомарно замораживаем взнос и создаём участника
    participant = await prisma.$transaction(async (tx) => {
      await transactionService.freezeBalance(userId, entryFeeForMatch, tx, {
        relatedMatchId: matchId,
        description: `Взнос за матч «${match.title}»`,
      });
      return tx.matchParticipant.create({
        data: { matchId, userId, position, side: finalSide },
      });
    });
  } else {
    participant = await prisma.matchParticipant.create({
      data: { matchId, userId, position, side: finalSide },
    });
  }

  // Broadcast уведомление
  broadcastToMatch(matchId, { type: 'PLAYER_JOINED', userId });

  return participant;
}

/**
 * Покинуть матч.
 * @param {string} userId
 * @param {string} matchId
 * @returns {Promise<void>}
 */
async function leaveMatch(userId, matchId) {
  const participant = await prisma.matchParticipant.findUnique({
    where: { matchId_userId: { matchId, userId } },
  });

  if (!participant) {
    throw new AppError('Вы не являетесь участником этого матча', 'NOT_FOUND');
  }

  const match = await prisma.match.findUnique({ where: { id: matchId } });

  if (!match) {
    throw new AppError('Матч не найден', 'NOT_FOUND');
  }

  // Выход возможен только из открытого матча
  if (match.status !== 'OPEN') {
    throw new AppError('Нельзя покинуть матч в текущем статусе', 'VALIDATION_ERROR');
  }

  const entryFeeForMatch = match.type === 'TOURNAMENT' ? 0 : match.entryFee;

  if (entryFeeForMatch > 0) {
    // Атомарно удаляем участника и возвращаем взнос
    await prisma.$transaction(async (tx) => {
      await tx.matchParticipant.delete({
        where: { matchId_userId: { matchId, userId } },
      });
      await transactionService.refundEntryFee(userId, entryFeeForMatch, tx);
    });
  } else {
    await prisma.matchParticipant.delete({
      where: { matchId_userId: { matchId, userId } },
    });
  }
}

/**
 * Добавить событие матча (гол, карточка и т.д.).
 * @param {string} matchId
 * @param {object} eventData - { type, playerId, minute, relatedPlayerId? }
 * @param {string} organizerId
 * @returns {Promise<object>} Созданное событие
 */
async function addEvent(matchId, eventData, organizerId) {
  const { type, playerId, minute, relatedPlayerId } = eventData;

  const match = await prisma.match.findUnique({
    where: { id: matchId },
    include: { participants: true },
  });

  if (!match) {
    throw new AppError('Матч не найден', 'NOT_FOUND');
  }

  // Для турнирных протоколов разрешаем события и в OPEN, и в IN_PROGRESS.
  if (match.status !== 'IN_PROGRESS' && match.status !== 'OPEN') {
    throw new AppError('События можно вносить только для открытого или идущего матча', 'VALIDATION_ERROR');
  }

  // Проверка прав организатора
  if (match.organizerId !== organizerId) {
    throw new AppError('Недостаточно прав', 'FORBIDDEN');
  }

  // Проверка: игрок является участником матча
  const isParticipant = match.participants.some((p) => p.userId === playerId);
  if (!isParticipant) {
    throw new AppError('Игрок не является участником матча', 'VALIDATION_ERROR');
  }

  // Проверка минуты
  if (typeof minute !== 'number' || minute < 0) {
    throw new AppError('Минута должна быть неотрицательным числом', 'VALIDATION_ERROR');
  }

  // Получаем информацию о стороне игрока
  const participant = match.participants.find(p => p.userId === playerId);
  const playerSide = participant?.side || null;

  // Создаём событие и обновляем статистику
  const event = await prisma.$transaction(async (tx) => {
    const createdEvent = await tx.matchEvent.create({
      data: {
        matchId,
        type,
        playerId,
        minute,
        relatedPlayerId: relatedPlayerId || null,
      },
      include: {
        player: { select: { id: true, nickname: true, avatarUrl: true } },
        relatedPlayer: { select: { id: true, nickname: true, avatarUrl: true } },
      },
    });

    // Обновляем live счёт матча при голе
    if (type === 'GOAL' && playerSide) {
      const scoreUpdate = {};
      if (playerSide === '1') {
        scoreUpdate.team1Score = { increment: 1 };
      } else if (playerSide === '2') {
        scoreUpdate.team2Score = { increment: 1 };
      }
      
      if (Object.keys(scoreUpdate).length > 0) {
        await tx.match.update({
          where: { id: matchId },
          data: scoreUpdate,
        });
      }
    }

    // Обновляем статистику игрока
    const statsUpdate = {};
    if (type === 'GOAL') statsUpdate.goals = { increment: 1 };
    else if (type === 'ASSIST') statsUpdate.assists = { increment: 1 };
    else if (type === 'YELLOW_CARD') statsUpdate.yellowCards = { increment: 1 };
    else if (type === 'RED_CARD') statsUpdate.redCards = { increment: 1 };

    if (Object.keys(statsUpdate).length > 0) {
      // Для create нужно начальные значения, а не инкременты
      const createData = { userId: playerId };
      if (type === 'GOAL') createData.goals = 1;
      else if (type === 'ASSIST') createData.assists = 1;
      else if (type === 'YELLOW_CARD') createData.yellowCards = 1;
      else if (type === 'RED_CARD') createData.redCards = 1;
      
      await tx.playerStats.upsert({
        where: { userId: playerId },
        update: statsUpdate,
        create: createData,
      });
    }

    return { ...createdEvent, side: playerSide };
  });

  // Получаем обновлённый матч с актуальным счётом
  const updatedMatch = await prisma.match.findUnique({
    where: { id: matchId },
    select: { team1Score: true, team2Score: true }
  });

  // Broadcast событие матча с обновлённым счётом
  broadcastToMatch(matchId, { 
    type: 'MATCH_EVENT', 
    event,
    score: {
      team1: updatedMatch?.team1Score || 0,
      team2: updatedMatch?.team2Score || 0
    }
  });

  const reputationService = getReputationService();
  if (reputationService) {
    reputationService.onMatchEvent(playerId, type).catch((err) =>
      console.error('[Reputation] onMatchEvent:', err.message)
    );
  }

  return event;
}

/**
 * Удалить событие матча.
 * @param {string} matchId
 * @param {string} eventId
 * @param {string} organizerId
 * @returns {Promise<void>}
 */
async function deleteEvent(matchId, eventId, organizerId) {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
  });

  if (!match) {
    throw new AppError('Матч не найден', 'NOT_FOUND');
  }

  // Для турнирных протоколов разрешаем редактировать события и в OPEN, и в IN_PROGRESS.
  if (match.status !== 'IN_PROGRESS' && match.status !== 'OPEN') {
    throw new AppError('События можно редактировать только для открытого или идущего матча', 'VALIDATION_ERROR');
  }

  // Проверка прав организатора
  if (match.organizerId !== organizerId) {
    throw new AppError('Недостаточно прав', 'FORBIDDEN');
  }

  const event = await prisma.matchEvent.findUnique({
    where: { id: eventId },
    include: { player: true },
  });

  if (!event || event.matchId !== matchId) {
    throw new AppError('Событие не найдено', 'NOT_FOUND');
  }

  await prisma.$transaction(async (tx) => {
    // Удаляем событие
    await tx.matchEvent.delete({
      where: { id: eventId },
    });

    // Уменьшаем live счёт матча при удалении гола
    if (event.type === 'GOAL') {
      // Нужно определить сторону игрока
      const participant = await tx.matchParticipant.findFirst({
        where: { 
          matchId,
          userId: event.playerId 
        },
      });
      
      if (participant?.side) {
        const scoreUpdate = {};
        if (participant.side === '1') {
          scoreUpdate.team1Score = { decrement: 1 };
        } else if (participant.side === '2') {
          scoreUpdate.team2Score = { decrement: 1 };
        }
        
        if (Object.keys(scoreUpdate).length > 0) {
          await tx.match.update({
            where: { id: matchId },
            data: scoreUpdate,
          });
        }
      }
    }

    // Обновляем статистику игрока (уменьшаем счётчики)
    const statsUpdate = {};
    if (event.type === 'GOAL') statsUpdate.goals = { decrement: 1 };
    else if (event.type === 'ASSIST') statsUpdate.assists = { decrement: 1 };
    else if (event.type === 'YELLOW_CARD') statsUpdate.yellowCards = { decrement: 1 };
    else if (event.type === 'RED_CARD') statsUpdate.redCards = { decrement: 1 };

    if (Object.keys(statsUpdate).length > 0) {
      await tx.playerStats.update({
        where: { userId: event.playerId },
        data: statsUpdate,
      });
    }
  });

  // Получаем обновлённый матч с актуальным счётом
  const updatedMatch = await prisma.match.findUnique({
    where: { id: matchId },
    select: { team1Score: true, team2Score: true }
  });

  // Broadcast удаление события с обновлённым счётом
  broadcastToMatch(matchId, { 
    type: 'MATCH_EVENT_DELETED', 
    eventId,
    score: {
      team1: updatedMatch?.team1Score || 0,
      team2: updatedMatch?.team2Score || 0
    }
  });
}

/**
 * Завершить матч и распределить призовой фонд.
 * @param {string} matchId
 * @param {object} result - { team1Score, team2Score } (опционально, если не передано - используется текущий live счёт)
 * @param {string} organizerId
 * @returns {Promise<object>} Результат матча
 */
async function finishMatch(matchId, result, organizerId) {
  // Если результат не передан, используем текущий live счёт матча
  let team1Score, team2Score;
  if (result && result.team1Score !== undefined && result.team2Score !== undefined) {
    team1Score = result.team1Score;
    team2Score = result.team2Score;
  }

  logger.info('Завершение матча', {
    matchId,
    organizerId,
    team1Score,
    team2Score,
  });

  const match = await prisma.match.findUnique({
    where: { id: matchId },
    include: { participants: true },
  });

  if (!match) {
    logger.error('Матч не найден', { matchId });
    throw new AppError('Матч не найден', 'NOT_FOUND');
  }

  // Матч должен быть в процессе
  if (match.status !== 'IN_PROGRESS') {
    logger.error('Попытка завершить матч не в процессе', {
      matchId,
      currentStatus: match.status,
      expectedStatus: 'IN_PROGRESS',
    });
    throw new AppError('Матч не в процессе', 'VALIDATION_ERROR');
  }

  // Проверка прав организатора
  if (match.organizerId !== organizerId) {
    logger.error('Недостаточно прав для завершения матча', {
      matchId,
      organizerId,
      matchOrganizerId: match.organizerId,
    });
    throw new AppError('Недостаточно прав', 'FORBIDDEN');
  }

  // Если счёт не передан, используем текущий live счёт матча
  if (team1Score === undefined || team2Score === undefined) {
    team1Score = match.team1Score ?? 0;
    team2Score = match.team2Score ?? 0;
    logger.info('Используется текущий live счёт матча', {
      matchId,
      team1Score,
      team2Score,
    });
  }

  team1Score = coerceMatchScore(team1Score);
  team2Score = coerceMatchScore(team2Score);

  let resultType;
  if (team1Score > team2Score) {
    resultType = 'TEAM_1';
  } else if (team2Score > team1Score) {
    resultType = 'TEAM_2';
  } else {
    resultType = 'DRAW';
  }

  if (match.type === 'TOURNAMENT' && resultType === 'DRAW') {
    throw new AppError(
      'В турнирном матче нельзя зафиксировать ничью. Введите счёт с победителем (овертайм, серия пенальти — в одной цифре счёта).',
      'VALIDATION_ERROR'
    );
  }

  let participants = match.participants;
  if (match.type !== 'TOURNAMENT' && match.participationType === 'INDIVIDUAL') {
    participants = await repairTwoPlayerSidesIfAllMissing(matchId, participants, resultType, match.type);
  }

  const entryFeeNum = Number(match.entryFee) || 0;
  const prizePoolNum = Number(match.prizePool) || 0;
  const monetizedRegular = match.type !== 'TOURNAMENT' && (entryFeeNum > 0 || prizePoolNum > 0);

  // Платный лиговой матч без стороны — нельзя честно поделить пул / ничья (раздача «всем» даст ошибку продукта)
  if (monetizedRegular && participants.length > 0) {
    const ambiguous = participants.filter((p) => !normalizeParticipantSide(p.side));
    if (ambiguous.length > 0) {
      throw new AppError(
        'У части игроков не указана сторона матча (1 или 2). Завершение с призами отменено: исправьте состав и стороны.',
        'VALIDATION_ERROR'
      );
    }
  }

  const totalPool = prizePoolNum + participants.length * entryFeeNum;

  // Определяем победителей и проигравших по side (после trim)
  const team1Participants = participants.filter((p) => normalizeParticipantSide(p.side) === '1');
  const team2Participants = participants.filter((p) => normalizeParticipantSide(p.side) === '2');

  let winners = [];
  let losers = [];

  if (resultType === 'TEAM_1') {
    winners = team1Participants;
    losers = team2Participants;
  } else if (resultType === 'TEAM_2') {
    winners = team2Participants;
    losers = team1Participants;
  } else {
    winners = participants; // При ничьей всем платёж как в финансовой раздаче DRAW
  }

  logger.info('Результат матча', {
    matchId,
    resultType,
    team1Participants: team1Participants.length,
    team2Participants: team2Participants.length,
    winners: winners.length,
    losers: losers.length,
    totalPool,
  });

  const matchResult = await prisma.$transaction(async (tx) => {
    const already = await tx.matchResult.findUnique({ where: { matchId } });
    if (already) {
      throw new AppError('Матч уже завершён', 'VALIDATION_ERROR');
    }

    // Создаём результат матча
    const createdResult = await tx.matchResult.create({
      data: {
        matchId,
        team1Score,
        team2Score,
        resultType,
      },
    });

    // Турнирные матчи: взнос собирается при регистрации команды на турнир, приз — через distributePrizes.
    // Здесь только статистика, без движения денег по матчу.
    const isTournamentMatch = match.type === 'TOURNAMENT';

    if (!isTournamentMatch && resultType === 'DRAW') {
      // Ничья: всем уникальным участникам — возврат взноса + доля пула
      const drawRecipients = uniqParticipantsByUser(participants);
      const prizePerPlayer = drawRecipients.length > 0 ? totalPool / drawRecipients.length : 0;

      logger.info('Ничья, распределение призов', {
        matchId,
        participantsUnique: drawRecipients.length,
        prizePerPlayer,
      });

      const drawMetaBase = {
        relatedMatchId: matchId,
        description: `Ничья в матче «${match.title}»`,
      };
      for (const participant of drawRecipients) {
        if (entryFeeNum > 0) {
          await transactionService.refundEntryFee(participant.userId, entryFeeNum, tx, drawMetaBase);
        }
        if (prizePerPlayer > 0) {
          await transactionService.awardPrize(participant.userId, prizePerPlayer, tx, drawMetaBase);
        }
      }
    } else if (!isTournamentMatch) {
      const winnersPay = uniqParticipantsByUser(winners);
      const losersPay = uniqParticipantsByUser(losers);

      if (monetizedRegular && winnersPay.length === 0 && participants.length > 0) {
        throw new AppError(
          'Нет записанных игроков на победившей стороне — выплата призов отменена. Проверьте счёт и стороны участников.',
          'VALIDATION_ERROR'
        );
      }

      // Победа: каждый на победившей стороне получает поровню весь списанный у всех участников пул (+ приз)
      const prizePerWinner = winnersPay.length > 0 ? totalPool / winnersPay.length : 0;

      logger.info('Победитель, распределение призов', {
        matchId,
        winnersPay: winnersPay.length,
        prizePerWinner,
        team1Score,
        team2Score,
      });

      const winningSideHuman = resultType === 'TEAM_1' ? 'команда 1' : 'команда 2';
      const losingSideHuman = resultType === 'TEAM_1' ? 'команда 2' : 'команда 1';
      const scoreCap = protocolScoreCaption(team1Score, team2Score);

      const winMeta = {
        relatedMatchId: matchId,
        description:
          entryFeeNum > 0
            ? `Победа (${winningSideHuman}) в «${match.title}», ${scoreCap}: доля пула и снятие своего взноса с заморозки`
            : `Победа (${winningSideHuman}) в «${match.title}», ${scoreCap}`,
      };

      for (const participant of winnersPay) {
        await transactionService.settleMatchWinnerPayout(participant.userId, prizePerWinner, entryFeeNum, tx, winMeta);
      }

      // Проигравшим: взнос снимается с заморозки (учтён в пуле победителей)
      for (const participant of losersPay) {
        if (entryFeeNum > 0) {
          await transactionService.unfreezeBalance(participant.userId, entryFeeNum, tx);
          await transactionService.recordMatchEscrowReleased(participant.userId, entryFeeNum, tx, {
            relatedMatchId: matchId,
            description: `Проигрыш (${losingSideHuman}) в «${match.title}», ${scoreCap}: взнос снят с заморозки (ушёл победителям), доступный баланс не менялся`,
          });
        }
      }
    }

    // Обновляем статистику всех участников
    for (const participant of participants) {
      const statsUpdate = { matchesPlayed: { increment: 1 } };

      if (resultType === 'DRAW') {
        statsUpdate.draws = { increment: 1 };
      } else if (
        (resultType === 'TEAM_1' && team1Participants.some((p) => p.userId === participant.userId)) ||
        (resultType === 'TEAM_2' && team2Participants.some((p) => p.userId === participant.userId))
      ) {
        statsUpdate.wins = { increment: 1 };
      } else {
        statsUpdate.losses = { increment: 1 };
      }

      // Для create нужно начальные значения
      const createData = { 
        userId: participant.userId,
        matchesPlayed: 1
      };
      
      if (resultType === 'DRAW') {
        createData.draws = 1;
        createData.wins = 0;
        createData.losses = 0;
      } else if (
        (resultType === 'TEAM_1' && team1Participants.some((p) => p.userId === participant.userId)) ||
        (resultType === 'TEAM_2' && team2Participants.some((p) => p.userId === participant.userId))
      ) {
        createData.wins = 1;
        createData.draws = 0;
        createData.losses = 0;
      } else {
        createData.losses = 1;
        createData.wins = 0;
        createData.draws = 0;
      }

      await tx.playerStats.upsert({
        where: { userId: participant.userId },
        update: statsUpdate,
        create: createData,
      });
    }

    // Устанавливаем статус FINISHED
    await tx.match.update({
      where: { id: matchId },
      data: { status: 'FINISHED' },
    });

    return createdResult;
  });

  // Broadcast завершение матча
  broadcastToMatch(matchId, {
    type: 'MATCH_FINISHED',
    result: { team1Score, team2Score, resultType },
  });

  logger.info('Матч успешно завершен', {
    matchId,
    resultType,
    team1Score,
    team2Score,
  });

  // Применяем ELO-изменения
  const eloService = getEloService();
  if (eloService) {
    eloService.applyMatchElo(matchId, resultType, match.type).catch(err =>
      console.error('[ELO] Ошибка применения ELO:', err.message)
    );
  }

  const reputationService = getReputationService();
  if (reputationService) {
    reputationService.onMatchFinished(participants, resultType, match.type).catch((err) =>
      console.error('[Reputation] onMatchFinished:', err.message)
    );
  }

  return matchResult;
}

/**
 * Получить историю матчей пользователя.
 * @param {string} userId
 * @returns {Promise<object[]>} Список завершённых/отменённых матчей
 */
async function getMatchHistory(userId) {
  const userTeams = await prisma.team.findMany({
    where: {
      OR: [{ captainId: userId }, { members: { some: { userId } } }],
    },
    select: { id: true },
  });
  const teamIds = userTeams.map((t) => t.id);

  const where = {
    status: { in: ['FINISHED', 'CANCELLED'] },
    OR: [
      { participants: { some: { userId } } },
      ...(teamIds.length
        ? [
            { participants: { some: { teamId: { in: teamIds } } } },
            {
              tournamentMatch: {
                OR: [
                  { homeTeamId: { in: teamIds } },
                  { awayTeamId: { in: teamIds } },
                ],
              },
            },
          ]
        : []),
      { organizerId: userId },
    ],
  };

  const matches = await prisma.match.findMany({
    where,
    include: {
      city: true,
      venue: true,
      organizer: {
        select: {
          id: true,
          nickname: true,
          avatarUrl: true,
        },
      },
      result: true,
      _count: { select: { participants: true } },
    },
    orderBy: { dateTime: 'desc' },
    take: 100,
  });

  return matches;
}

module.exports = {
  createMatch,
  getMatches,
  getMatchById,
  updateStatus,
  updateMatch,
  generateInviteLink,
  joinMatch,
  leaveMatch,
  addEvent,
  deleteEvent,
  finishMatch,
  getMatchHistory,
};
