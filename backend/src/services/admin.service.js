/**
 * Сервис администратора.
 * Управление пользователями, заявками организаторов, матчами и турнирами.
 */
const prisma = require('../utils/prisma');
const { AppError } = require('../middleware/error.middleware');
const notificationService = require('./notification.service');
const transactionService = require('./transaction.service');
const templates = require('../utils/emailTemplates');
const matchService = require('./match.service');
const tournamentService = require('./tournament.service');
const { sendEmail: mailerSend } = require('../utils/mailer');

const BROADCAST_EMAIL_BATCH = 8;

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Получить список пользователей с курсорной пагинацией и фильтрацией.
 *
 * @param {{ search?: string, isBlocked?: boolean, isOrganizer?: boolean, cursor?: string, limit?: number }} filters
 * @returns {Promise<{ users: object[], nextCursor: string|null }>}
 */
async function getUsers(filters = {}) {
  const { search, isBlocked, isOrganizer, cursor, limit = 20 } = filters;

  const where = {};

  // Фильтр по статусу блокировки
  if (isBlocked !== undefined) {
    where.isBlocked = isBlocked;
  }

  // Фильтр по роли организатора
  if (isOrganizer !== undefined) {
    where.isOrganizer = isOrganizer;
  }

  // Поиск по nickname или email
  if (search) {
    where.OR = [
      { nickname: { contains: search, mode: 'insensitive' } },
      { email: { contains: search, mode: 'insensitive' } },
    ];
  }

  // Курсорная пагинация
  const queryOptions = {
    where,
    take: limit + 1,
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      email: true,
      nickname: true,
      fullName: true,
      avatarUrl: true,
      isOrganizer: true,
      isAdmin: true,
      isBlocked: true,
      balance: true,
      createdAt: true,
    },
  };

  if (cursor) {
    queryOptions.cursor = { id: cursor };
    queryOptions.skip = 1;
  }

  const users = await prisma.user.findMany(queryOptions);

  let nextCursor = null;
  if (users.length > limit) {
    const lastUser = users.pop();
    nextCursor = lastUser.id;
  }

  return { users, nextCursor };
}

/**
 * Заблокировать пользователя.
 * Нельзя заблокировать другого администратора.
 *
 * @param {string} userId - ID блокируемого пользователя
 * @param {string} reason - Причина блокировки
 * @param {string} adminId - ID администратора, выполняющего действие
 * @returns {Promise<void>}
 */
async function blockUser(userId, reason, adminId) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    throw new AppError('Пользователь не найден', 'NOT_FOUND');
  }

  // Нельзя заблокировать другого администратора
  if (user.isAdmin) {
    throw new AppError('Невозможно заблокировать администратора', 'FORBIDDEN');
  }

  await prisma.user.update({
    where: { id: userId },
    data: { isBlocked: true },
  });

  // Отправляем уведомление пользователю о блокировке
  await notificationService.sendToUser(userId, {
    type: 'SYSTEM',
    message: `Ваш аккаунт заблокирован. Причина: ${reason}`,
  });
}

/**
 * Разблокировать пользователя.
 *
 * @param {string} userId - ID разблокируемого пользователя
 * @param {string} adminId - ID администратора, выполняющего действие
 * @returns {Promise<void>}
 */
async function unblockUser(userId, adminId) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    throw new AppError('Пользователь не найден', 'NOT_FOUND');
  }

  await prisma.user.update({
    where: { id: userId },
    data: { isBlocked: false },
  });
}

/**
 * Получить список заявок на роль организатора со статусом PENDING.
 *
 * @returns {Promise<object[]>}
 */
async function getOrganizerRequests() {
  return prisma.organizerRequest.findMany({
    where: { status: 'PENDING' },
    include: {
      user: {
        select: {
          id: true,
          nickname: true,
          email: true,
          avatarUrl: true,
        },
      },
    },
    orderBy: { createdAt: 'asc' },
  });
}

/**
 * Рассмотреть заявку на роль организатора.
 *
 * @param {string} requestId - ID заявки
 * @param {'APPROVE'|'REJECT'} decision - Решение
 * @param {string} adminId - ID администратора
 * @returns {Promise<void>}
 */
async function reviewOrganizerRequest(requestId, decision, adminId) {
  const request = await prisma.organizerRequest.findUnique({
    where: { id: requestId },
    include: {
      user: { select: { id: true, email: true, nickname: true } },
    },
  });

  if (!request) {
    throw new AppError('Заявка не найдена', 'NOT_FOUND');
  }

  if (request.status !== 'PENDING') {
    throw new AppError('Заявка уже рассмотрена', 'VALIDATION_ERROR');
  }

  if (decision === 'APPROVE') {
    // Одобряем: выдаём роль организатора и обновляем статус заявки
    await prisma.$transaction([
      prisma.user.update({
        where: { id: request.userId },
        data: { isOrganizer: true },
      }),
      prisma.organizerRequest.update({
        where: { id: requestId },
        data: { status: 'APPROVED', reviewedAt: new Date() },
      }),
    ]);

    // Отправляем email-уведомление об одобрении
    await notificationService.sendEmailNotification(
      request.user.email,
      '🎉 Заявка на роль организатора одобрена — RivalsSpace',
      templates.organizerApproved(request.user.nickname)
    );
  } else if (decision === 'REJECT') {
    // Отклоняем заявку
    await prisma.organizerRequest.update({
      where: { id: requestId },
      data: { status: 'REJECTED', reviewedAt: new Date() },
    });

    // Отправляем email-уведомление об отклонении
    await notificationService.sendEmailNotification(
      request.user.email,
      'Заявка на роль организатора отклонена — RivalsSpace',
      templates.organizerRejected(request.user.nickname)
    );
  } else {
    throw new AppError('Недопустимое решение. Используйте APPROVE или REJECT', 'VALIDATION_ERROR');
  }
}

/**
 * Удалить матч. Если матч OPEN или IN_PROGRESS — вернуть взносы участникам.
 *
 * @param {string} matchId - ID матча
 * @param {string} adminId - ID администратора
 * @returns {Promise<void>}
 */
async function deleteMatch(matchId, adminId) {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    include: { participants: true },
  });

  if (!match) {
    throw new AppError('Матч не найден', 'NOT_FOUND');
  }

  // Возвращаем взносы если матч активен (кроме турнирных — эскроу на турнир, не на матч).
  const entryFeeForRefund = match.type === 'TOURNAMENT' ? 0 : match.entryFee;
  if ((match.status === 'OPEN' || match.status === 'IN_PROGRESS') && entryFeeForRefund > 0) {
    await prisma.$transaction(async (tx) => {
      for (const participant of match.participants) {
        await transactionService.refundEntryFee(participant.userId, entryFeeForRefund, tx);
      }
    });
  }

  // Удаляем матч (каскадно удалятся participants, events, result)
  await prisma.match.delete({ where: { id: matchId } });
}

/**
 * Удалить турнир. Если турнир REGISTRATION или IN_PROGRESS — вернуть взносы командам.
 *
 * @param {string} tournamentId - ID турнира
 * @param {string} adminId - ID администратора
 * @returns {Promise<void>}
 */
async function deleteTournament(tournamentId, adminId) {
  const tournament = await prisma.tournament.findUnique({
    where: { id: tournamentId },
    include: {
      participants: {
        include: {
          team: {
            include: {
              members: { select: { userId: true } },
            },
          },
        },
      },
    },
  });

  if (!tournament) {
    throw new AppError('Турнир не найден', 'NOT_FOUND');
  }

  // Возвращаем взносы и зарезервированный призовой фонд, если турнир ещё не завершён
  if (tournament.status === 'REGISTRATION' || tournament.status === 'IN_PROGRESS') {
    const entry = Number(tournament.entryFee) || 0;
    const prize = Number(tournament.prizePool) || 0;
    if (entry > 0 || prize > 0) {
      await prisma.$transaction(async (tx) => {
        if (entry > 0) {
          for (const participant of tournament.participants) {
            await transactionService.refundFrozenEscrow(
              participant.team.captainId,
              entry,
              tx,
              {
                relatedTournamentId: tournamentId,
                description: 'Возврат взноса за турнир (удаление админом)',
              }
            );
          }
        }
        const netPrizeFunded = await tournamentService.getOrganizerTournamentPrizePoolNetFunded(
          tx,
          tournament.organizerId,
          tournamentId
        );
        if (netPrizeFunded > 0.01) {
          await transactionService.processTransaction(tournament.organizerId, 'DEPOSIT', netPrizeFunded, tx, {
            relatedTournamentId: tournamentId,
            description: 'Возврат призового фонда турнира (удаление админом)',
          });
        }
      });
    }
  }

  // Удаляем турнир (каскадно удалятся участники и матчи)
  await prisma.tournament.delete({ where: { id: tournamentId } });
}

/**
 * Получить все заявки на вывод со статусом PENDING.
 */
async function getPendingWithdrawals() {
  return prisma.transaction.findMany({
    where: { type: 'WITHDRAWAL', status: 'PENDING' },
    include: {
      user: { select: { id: true, nickname: true, email: true, avatarUrl: true } },
    },
    orderBy: { createdAt: 'asc' },
  });
}

/**
 * Обработать заявку на вывод: APPROVED → PROCESSED или REJECTED.
 * При REJECTED — возвращаем средства на баланс.
 */
async function processWithdrawal(transactionId, decision, adminId) {
  const tx = await prisma.transaction.findUnique({
    where: { id: transactionId },
    include: { user: true },
  });

  if (!tx) throw new AppError('Транзакция не найдена', 'NOT_FOUND');
  if (tx.type !== 'WITHDRAWAL') throw new AppError('Это не заявка на вывод', 'VALIDATION_ERROR');
  if (tx.status !== 'PENDING') throw new AppError('Заявка уже обработана', 'VALIDATION_ERROR');

  if (decision === 'APPROVE') {
    await prisma.transaction.update({
      where: { id: transactionId },
      data: { status: 'COMPLETED' },
    });
    return { message: 'Вывод подтверждён' };
  }

  if (decision === 'REJECT') {
    // Возвращаем деньги на баланс
    await prisma.$transaction([
      prisma.transaction.update({
        where: { id: transactionId },
        data: { status: 'FAILED' },
      }),
      prisma.user.update({
        where: { id: tx.userId },
        data: { balance: { increment: tx.amount } },
      }),
      prisma.transaction.create({
        data: {
          userId: tx.userId,
          type: 'REFUND',
          amount: tx.amount,
          balanceBefore: tx.balanceAfter,
          balanceAfter: tx.balanceAfter + tx.amount,
          status: 'COMPLETED',
          description: 'Возврат отклонённой заявки на вывод',
        },
      }),
    ]);
    return { message: 'Вывод отклонён, средства возвращены' };
  }

  throw new AppError('Неверное решение. APPROVE или REJECT', 'VALIDATION_ERROR');
}

/**
 * Получить все матчи (включая приватные) с курсорной пагинацией.
 *
 * @param {{ status?: string, cursor?: string, limit?: number }} filters
 * @returns {Promise<{ matches: object[], nextCursor: string|null }>}
 */
async function getAllMatches(filters = {}) {
  const { status, cursor, limit = 20 } = filters;

  const where = {};
  if (status) {
    where.status = status;
  }

  const queryOptions = {
    where,
    take: limit + 1,
    orderBy: { createdAt: 'desc' },
    include: {
      organizer: { select: { id: true, nickname: true, avatarUrl: true } },
      city: { select: { id: true, name: true } },
      _count: { select: { participants: true } },
    },
  };

  if (cursor) {
    queryOptions.cursor = { id: cursor };
    queryOptions.skip = 1;
  }

  const matches = await prisma.match.findMany(queryOptions);

  let nextCursor = null;
  if (matches.length > limit) {
    const lastMatch = matches.pop();
    nextCursor = lastMatch.id;
  }

  return { matches, nextCursor };
}

/**
 * Получить все турниры с курсорной пагинацией.
 *
 * @param {{ status?: string, cursor?: string, limit?: number }} filters
 * @returns {Promise<{ tournaments: object[], nextCursor: string|null }>}
 */
async function getAllTournaments(filters = {}) {
  const { status, cursor, limit = 20 } = filters;

  const where = {};
  if (status) {
    where.status = status;
  }

  const queryOptions = {
    where,
    take: limit + 1,
    orderBy: { createdAt: 'desc' },
    include: {
      organizer: { select: { id: true, nickname: true, avatarUrl: true } },
      city: { select: { id: true, name: true } },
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
    const lastTournament = tournaments.pop();
    nextCursor = lastTournament.id;
  }

  return { tournaments, nextCursor };
}

/**
 * Админ: обновить матч (в т.ч. турнирный).
 */
async function adminUpdateMatch(matchId, body) {
  const match = await prisma.match.findUnique({ where: { id: matchId } });
  if (!match) {
    throw new AppError('Матч не найден', 'NOT_FOUND');
  }
  return matchService.updateMatch(matchId, match.organizerId, body, { isAdmin: true });
}

/**
 * Админ: обновить турнир.
 */
async function adminUpdateTournament(tournamentId, body) {
  const t = await prisma.tournament.findUnique({ where: { id: tournamentId } });
  if (!t) {
    throw new AppError('Турнир не найден', 'NOT_FOUND');
  }
  return tournamentService.updateTournament(tournamentId, t.organizerId, body, { isAdmin: true });
}

/**
 * Рассылка: уведомления в приложении всем активным пользователям; опционально дубль по email.
 * @param {{ title?: string, message: string, sendEmail?: boolean, emailSubject?: string, notificationType?: string }} opts
 */
async function broadcastPlatformMessage(opts) {
  const { title, message, sendEmail: alsoEmail = false, emailSubject, notificationType } = opts;
  if (!message || typeof message !== 'string' || !message.trim()) {
    throw new AppError('Введите текст уведомления', 'VALIDATION_ERROR');
  }
  const fullMessage = title && String(title).trim()
    ? `📢 ${String(title).trim()}\n\n${message.trim()}`
    : message.trim();

  const notifResult = await notificationService.notifyAllUsersInApp({
    message: fullMessage,
    type: notificationType,
    onlyActiveUsers: true,
  });

  let email = null;
  if (alsoEmail) {
    const subj = (emailSubject && String(emailSubject).trim()) || 'Сообщение от RivalsSpace';
    const users = await prisma.user.findMany({
      where: { isBlocked: false },
      select: { email: true, nickname: true },
    });
    const recipients = users.filter((u) => typeof u.email === 'string' && u.email.trim());
    const html = templates.BASE(`
      <h2 style="color:#fff;margin:0 0 16px">${escapeHtml(subj)}</h2>
      <p style="color:#aaa;font-size:15px;line-height:1.6;white-space:pre-wrap">${escapeHtml(fullMessage)}</p>
    `);
    let sent = 0;
    let failed = 0;
    let firstError = null;
    for (let i = 0; i < recipients.length; i += BROADCAST_EMAIL_BATCH) {
      const chunk = recipients.slice(i, i + BROADCAST_EMAIL_BATCH);
      const results = await Promise.allSettled(chunk.map((u) => mailerSend(u.email, subj, html)));
      for (const result of results) {
        if (result.status === 'fulfilled') {
          sent++;
        } else {
          failed++;
          if (!firstError) firstError = result.reason?.message || 'Ошибка SMTP';
        }
      }
    }
    email = { total: recipients.length, sent, failed, error: firstError };
  }

  return {
    notifications: notifResult,
    email,
  };
}

/**
 * Агрегированная статистика платформы для админ-панели.
 */
async function getPlatformStatistics() {
  const day7 = new Date(Date.now() - 7 * 86400000);
  const day30 = new Date(Date.now() - 30 * 86400000);

  const [
    usersTotal,
    usersBlocked,
    usersOrganizers,
    usersAdmins,
    usersNew7d,
    usersNew30d,
    teamsTotal,
    teamsArchived,
    venuesTotal,
    matchesTotal,
    matchesFinished,
    matchesByStatus,
    matchesByType,
    tournamentsTotal,
    tournamentsByStatus,
    organizerRequestsPending,
    withdrawalsPendingCount,
    txByTypeStatus,
    depositsSum,
    withdrawalsCompletedSum,
    withdrawalsPendingSum,
    entryFeeSum,
    platformFeeSum,
    prizeSum,
    refundSum,
    promoSum,
    balanceSum,
    frozenSum,
    notificationsCount,
    matchParticipantsRows,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { isBlocked: true } }),
    prisma.user.count({ where: { isOrganizer: true } }),
    prisma.user.count({ where: { isAdmin: true } }),
    prisma.user.count({ where: { createdAt: { gte: day7 } } }),
    prisma.user.count({ where: { createdAt: { gte: day30 } } }),
    prisma.team.count(),
    prisma.team.count({ where: { isArchived: true } }),
    prisma.venue.count(),
    prisma.match.count(),
    prisma.match.count({ where: { status: 'FINISHED' } }),
    prisma.match.groupBy({ by: ['status'], _count: true }),
    prisma.match.groupBy({ by: ['type'], _count: true }),
    prisma.tournament.count(),
    prisma.tournament.groupBy({ by: ['status'], _count: true }),
    prisma.organizerRequest.count({ where: { status: 'PENDING' } }),
    prisma.transaction.count({ where: { type: 'WITHDRAWAL', status: 'PENDING' } }),
    prisma.transaction.groupBy({
      by: ['type', 'status'],
      _sum: { amount: true },
      _count: true,
    }),
    prisma.transaction.aggregate({
      where: { type: 'DEPOSIT', status: 'COMPLETED' },
      _sum: { amount: true },
    }),
    prisma.transaction.aggregate({
      where: { type: 'WITHDRAWAL', status: 'COMPLETED' },
      _sum: { amount: true },
    }),
    prisma.transaction.aggregate({
      where: { type: 'WITHDRAWAL', status: 'PENDING' },
      _sum: { amount: true },
    }),
    prisma.transaction.aggregate({
      where: { type: 'ENTRY_FEE', status: 'COMPLETED' },
      _sum: { amount: true },
    }),
    prisma.transaction.aggregate({
      where: { type: 'PLATFORM_FEE', status: 'COMPLETED' },
      _sum: { amount: true },
    }),
    prisma.transaction.aggregate({
      where: { type: 'PRIZE', status: 'COMPLETED' },
      _sum: { amount: true },
    }),
    prisma.transaction.aggregate({
      where: { type: 'REFUND', status: 'COMPLETED' },
      _sum: { amount: true },
    }),
    prisma.transaction.aggregate({
      where: { type: 'PROMO', status: 'COMPLETED' },
      _sum: { amount: true },
    }),
    prisma.user.aggregate({ _sum: { balance: true } }),
    prisma.user.aggregate({ _sum: { frozenBalance: true } }),
    prisma.notification.count(),
    prisma.matchParticipant.count(),
  ]);

  const matchStatusMap = Object.fromEntries(
    matchesByStatus.map((r) => [r.status, r._count])
  );
  const matchTypeMap = Object.fromEntries(matchesByType.map((r) => [r.type, r._count]));
  const tournamentStatusMap = Object.fromEntries(
    tournamentsByStatus.map((r) => [r.status, r._count])
  );

  const num = (v) => (v == null ? 0 : Number(v));

  return {
    generatedAt: new Date().toISOString(),
    users: {
      total: usersTotal,
      blocked: usersBlocked,
      active: usersTotal - usersBlocked,
      organizers: usersOrganizers,
      admins: usersAdmins,
      newLast7Days: usersNew7d,
      newLast30Days: usersNew30d,
    },
    teams: {
      total: teamsTotal,
      active: teamsTotal - teamsArchived,
      archived: teamsArchived,
    },
    venues: { total: venuesTotal },
    matches: {
      total: matchesTotal,
      finished: matchesFinished,
      byStatus: matchStatusMap,
      byType: matchTypeMap,
    },
    tournaments: {
      total: tournamentsTotal,
      byStatus: tournamentStatusMap,
    },
    engagement: {
      matchParticipantRecords: matchParticipantsRows,
      notificationsStored: notificationsCount,
    },
    operations: {
      organizerRequestsPending,
      withdrawalsPendingCount,
    },
    finance: {
      /** Сколько пользователи пополнили (успешные депозиты) */
      depositsCompletedTotal: num(depositsSum._sum.amount),
      /** Сколько одобрено к выплате (завершённые выводы) */
      withdrawalsCompletedTotal: num(withdrawalsCompletedSum._sum.amount),
      /** Сумма в зависших заявках на вывод */
      withdrawalsPendingAmount: num(withdrawalsPendingSum._sum.amount),
      /** Взносы за матчи/турниры (списания с баланса пользователей) */
      entryFeesCompletedTotal: num(entryFeeSum._sum.amount),
      /** Комиссия платформы (учёт в транзакциях) */
      platformFeesCompletedTotal: num(platformFeeSum._sum.amount),
      /** Выплаты призов */
      prizesCompletedTotal: num(prizeSum._sum.amount),
      /** Возвраты */
      refundsCompletedTotal: num(refundSum._sum.amount),
      /** Промо-начисления */
      promoCompletedTotal: num(promoSum._sum.amount),
      /** Сумма доступных балансов на кошельках пользователей */
      userBalancesSum: num(balanceSum._sum.balance),
      /** Заморожено (взносы в ожидании и т.п.) */
      userFrozenBalancesSum: num(frozenSum._sum.frozenBalance),
    },
    transactionsBreakdown: txByTypeStatus.map((row) => ({
      type: row.type,
      status: row.status,
      count: row._count,
      amountSum: num(row._sum.amount),
    })),
  };
}

module.exports = {
  getUsers,
  blockUser,
  unblockUser,
  getOrganizerRequests,
  reviewOrganizerRequest,
  deleteMatch,
  deleteTournament,
  getAllMatches,
  getAllTournaments,
  getPendingWithdrawals,
  processWithdrawal,
  adminUpdateMatch,
  adminUpdateTournament,
  broadcastPlatformMessage,
  getPlatformStatistics,
};
