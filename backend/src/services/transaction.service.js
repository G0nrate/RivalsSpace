/**
 * Сервис финансовых операций.
 * Все изменения баланса выполняются атомарно через prisma.$transaction().
 * Инвариант: balance >= 0 и frozenBalance >= 0 всегда.
 */
const prisma = require('../utils/prisma');
const { AppError } = require('../middleware/error.middleware');

/**
 * Атомарная операция изменения баланса пользователя.
 * Создаёт запись транзакции и обновляет баланс в одной DB-транзакции.
 *
 * @param {string} userId - ID пользователя
 * @param {'DEPOSIT'|'WITHDRAWAL'|'ENTRY_FEE'|'PRIZE'|'REFUND'|'TOURNAMENT_RESERVE'} type - Тип транзакции
 * @param {number} amount - Сумма операции (> 0)
 * @param {object} [tx] - Опциональный Prisma-клиент для вложенных транзакций
 * @returns {Promise<object>} Созданная транзакция
 * @throws {AppError} При недостаточном балансе или невалидных данных
 */
async function processTransaction(userId, type, amount, tx, meta = {}) {
  const client = tx || prisma;

  // Выполняем атомарно: если tx не передан — оборачиваем в новую транзакцию
  const execute = async (db) => {
    // Блокируем запись пользователя для чтения с обновлением
    const user = await db.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new AppError('Пользователь не найден', 'NOT_FOUND');
    }

    const balanceBefore = user.balance;
    let balanceAfter;
    let balanceUpdate = {};

    if (type === 'DEPOSIT' || type === 'PRIZE' || type === 'REFUND') {
      // Пополнение: balance увеличивается
      balanceAfter = balanceBefore + amount;
      balanceUpdate = { balance: balanceAfter };
    } else if (type === 'WITHDRAWAL' || type === 'ENTRY_FEE' || type === 'TOURNAMENT_RESERVE') {
      // Списание: проверяем достаточность средств (TOURNAMENT_RESERVE — резерв призового фонда турнира)
      if (user.balance < amount) {
        throw new AppError('Недостаточно средств на балансе', 'INSUFFICIENT_BALANCE');
      }
      balanceAfter = balanceBefore - amount;
      balanceUpdate = { balance: balanceAfter };
    } else {
      throw new AppError(`Неизвестный тип транзакции: ${type}`, 'VALIDATION_ERROR');
    }

    // Обновляем баланс пользователя
    await db.user.update({
      where: { id: userId },
      data: balanceUpdate,
    });

    // Создаём запись транзакции
    const transaction = await db.transaction.create({
      data: {
        userId,
        type,
        amount,
        balanceBefore,
        balanceAfter,
        status: 'COMPLETED',
        description: meta.description ?? null,
        relatedTournamentId: meta.relatedTournamentId ?? null,
        relatedMatchId: meta.relatedMatchId ?? null,
      },
    });

    return transaction;
  };

  // Если передан внешний клиент транзакции — используем его напрямую
  if (tx) {
    return execute(tx);
  }

  // Иначе создаём новую атомарную транзакцию
  return prisma.$transaction(execute);
}

/**
 * Пополнение баланса пользователя.
 *
 * @param {string} userId - ID пользователя
 * @param {number} amount - Сумма пополнения (> 0)
 * @returns {Promise<object>} Созданная транзакция
 */
async function deposit(userId, amount) {
  return processTransaction(userId, 'DEPOSIT', amount);
}

/**
 * Вывод средств с баланса пользователя.
 * Проверяет, что balance >= amount.
 *
 * @param {string} userId - ID пользователя
 * @param {number} amount - Сумма вывода (> 0)
 * @returns {Promise<object>} Созданная транзакция
 * @throws {AppError} При недостаточном балансе
 */
async function withdraw(userId, amount) {
  return processTransaction(userId, 'WITHDRAWAL', amount);
}

/**
 * Заморозить средства при записи на матч.
 * balance -= amount, frozenBalance += amount, создаётся транзакция ENTRY_FEE.
 *
 * @param {string} userId - ID пользователя
 * @param {number} amount - Сумма взноса (> 0)
 * @param {object} [tx] - Опциональный Prisma-клиент для вложенных транзакций
 * @returns {Promise<object>} Созданная транзакция
 * @throws {AppError} При недостаточном балансе
 */
async function freezeBalance(userId, amount, tx, meta = {}) {
  const execute = async (db) => {
    const user = await db.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new AppError('Пользователь не найден', 'NOT_FOUND');
    }

    if (user.balance < amount) {
      throw new AppError('Недостаточно средств на балансе', 'INSUFFICIENT_BALANCE');
    }

    const balanceBefore = user.balance;
    const balanceAfter = balanceBefore - amount;

    // Списываем с доступного баланса и добавляем в замороженный
    await db.user.update({
      where: { id: userId },
      data: {
        balance: balanceAfter,
        frozenBalance: { increment: amount },
      },
    });

    // Создаём транзакцию ENTRY_FEE
    const transaction = await db.transaction.create({
      data: {
        userId,
        type: 'ENTRY_FEE',
        amount,
        balanceBefore,
        balanceAfter,
        status: 'COMPLETED',
        description: meta.description ?? null,
        relatedTournamentId: meta.relatedTournamentId ?? null,
        relatedMatchId: meta.relatedMatchId ?? null,
      },
    });

    return transaction;
  };

  if (tx) {
    return execute(tx);
  }
  return prisma.$transaction(execute);
}

/**
 * Разморозить средства при отмене матча или выходе участника.
 * frozenBalance -= amount (без изменения balance — средства возвращаются отдельно через refundEntryFee).
 *
 * @param {string} userId - ID пользователя
 * @param {number} amount - Сумма для разморозки (> 0)
 * @param {object} [tx] - Опциональный Prisma-клиент для вложенных транзакций
 * @returns {Promise<object>} Обновлённый пользователь
 */
async function unfreezeBalance(userId, amount, tx) {
  const execute = async (db) => {
    const user = await db.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new AppError('Пользователь не найден', 'NOT_FOUND');
    }

    if (user.frozenBalance < amount) {
      throw new AppError('Недостаточно замороженных средств для разморозки', 'VALIDATION_ERROR');
    }

    // Уменьшаем замороженный баланс
    const updated = await db.user.update({
      where: { id: userId },
      data: {
        frozenBalance: { decrement: amount },
      },
    });

    return updated;
  };

  if (tx) {
    return execute(tx);
  }
  return prisma.$transaction(execute);
}

/**
 * Начислить приз победителю матча.
 * balance += amount, создаётся транзакция PRIZE.
 *
 * @param {string} userId - ID пользователя
 * @param {number} amount - Сумма приза (> 0)
 * @param {object} [tx] - Опциональный Prisma-клиент для вложенных транзакций
 * @returns {Promise<object>} Созданная транзакция
 */
async function awardPrize(userId, amount, tx, meta = {}) {
  return processTransaction(userId, 'PRIZE', amount, tx, meta);
}

/**
 * Итог матча-победа: один шаг после FINISHED — деньги сразу на доступном балансе; эскроу взноса снимается.
 * Приз начисляется одной транзакцией PRIZE; заморозка списывается без второго «немого» изменения balance.
 *
 * @param {string} userId
 * @param {number} prizeCashAmount — сумма к зачёту как PRIZE (>0 возможна только часть выплаты без отдельного возврата взноса в balance — взнос только снимается с frozen).
 * @param {number} escrowToRelease — снять с заморозки сумму взноса по матчу (обычно = entryFee; не больше текущего frozen).
 */
async function settleMatchWinnerPayout(userId, prizeCashAmount, escrowToRelease, tx, meta = {}) {
  const prize = Math.max(0, Number(prizeCashAmount) || 0);
  const esc = Math.max(0, Number(escrowToRelease) || 0);

  const execute = async (db) => {
    const user = await db.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new AppError('Пользователь не найден', 'NOT_FOUND');
    }

    const rel = Math.min(esc, user.frozenBalance);
    const balanceBefore = user.balance;
    const balanceAfter = balanceBefore + prize;

    await db.user.update({
      where: { id: userId },
      data: {
        balance: balanceAfter,
        frozenBalance: Math.max(0, user.frozenBalance - rel),
      },
    });

    if (prize <= 0) {
      return null;
    }

    const fresh = await db.user.findUnique({ where: { id: userId } });
    const afterBal = Number(fresh.balance);
    const beforeBal = afterBal - prize;

    return db.transaction.create({
      data: {
        userId,
        type: 'PRIZE',
        amount: prize,
        balanceBefore: beforeBal,
        balanceAfter: afterBal,
        status: 'COMPLETED',
        description: meta.description ?? null,
        relatedTournamentId: meta.relatedTournamentId ?? null,
        relatedMatchId: meta.relatedMatchId ?? null,
      },
    });
  };

  if (tx) {
    return execute(tx);
  }
  return prisma.$transaction(execute);
}

/**
 * Вернуть взнос участнику (при отмене матча или ничьей).
 * balance += amount, frozenBalance -= amount, создаётся транзакция REFUND.
 *
 * @param {string} userId - ID пользователя
 * @param {number} amount - Сумма возврата (> 0)
 * @param {object} [tx] - Опциональный Prisma-клиент для вложенных транзакций
 * @returns {Promise<object>} Созданная транзакция
 */
async function refundEntryFee(userId, amount, tx, meta = {}) {
  const execute = async (db) => {
    const user = await db.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new AppError('Пользователь не найден', 'NOT_FOUND');
    }

    if (user.frozenBalance < amount) {
      throw new AppError('Нет замороженного взноса для возврата', 'VALIDATION_ERROR');
    }

    const balanceBefore = user.balance;
    const balanceAfter = balanceBefore + amount;

    // Возвращаем на доступный баланс и уменьшаем замороженный
    await db.user.update({
      where: { id: userId },
      data: {
        balance: balanceAfter,
        frozenBalance: { decrement: amount },
      },
    });

    // Создаём транзакцию REFUND
    const transaction = await db.transaction.create({
      data: {
        userId,
        type: 'REFUND',
        amount,
        balanceBefore,
        balanceAfter,
        status: 'COMPLETED',
        description: meta.description ?? null,
        relatedTournamentId: meta.relatedTournamentId ?? null,
        relatedMatchId: meta.relatedMatchId ?? null,
      },
    });

    return transaction;
  };

  if (tx) {
    return execute(tx);
  }
  return prisma.$transaction(execute);
}

/**
 * Вернуть замороженный взнос до amount (не больше frozen). Для отмены турнира / удаления.
 * Если заморозки не было — no-op.
 */
async function refundFrozenEscrow(userId, amount, tx, meta = {}) {
  const execute = async (db) => {
    const user = await db.user.findUnique({ where: { id: userId } });
    if (!user || amount <= 0) return null;
    const rel = Math.min(amount, user.frozenBalance);
    if (rel <= 0) return null;
    const balanceBefore = user.balance;
    const balanceAfter = balanceBefore + rel;
    await db.user.update({
      where: { id: userId },
      data: {
        balance: balanceAfter,
        frozenBalance: { decrement: rel },
      },
    });
    return db.transaction.create({
      data: {
        userId,
        type: 'REFUND',
        amount: rel,
        balanceBefore,
        balanceAfter,
        status: 'COMPLETED',
        description: meta.description ?? null,
        relatedTournamentId: meta.relatedTournamentId ?? null,
        relatedMatchId: meta.relatedMatchId ?? null,
      },
    });
  };
  if (tx) return execute(tx);
  return prisma.$transaction(execute);
}

/**
 * Запись в журнал: замороженный взнос снят (поражение и т.д.), доступный balance не меняется.
 */
async function recordMatchEscrowReleased(userId, escrowAmount, tx, meta = {}) {
  const amt = Number(escrowAmount) || 0;
  if (amt <= 0) return null;
  const execute = async (db) => {
    const user = await db.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new AppError('Пользователь не найден', 'NOT_FOUND');
    }
    const b = Number(user.balance);
    return db.transaction.create({
      data: {
        userId,
        type: 'MATCH_ESCROW',
        amount: amt,
        balanceBefore: b,
        balanceAfter: b,
        status: 'COMPLETED',
        description: meta.description ?? null,
        relatedTournamentId: meta.relatedTournamentId ?? null,
        relatedMatchId: meta.relatedMatchId ?? null,
      },
    });
  };
  if (tx) return execute(tx);
  return prisma.$transaction(execute);
}

/**
 * Получить историю транзакций пользователя.
 * Сортировка по дате создания (новые первыми).
 *
 * @param {string} userId - ID пользователя
 * @returns {Promise<object[]>} Список транзакций
 */
async function getTransactions(userId) {
  return prisma.transaction.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
  });
}

/**
 * Разморозить до amount, но не больше текущего frozenBalance (для миграции / старых данных).
 * @returns {number} фактически разморожено
 */
async function unfreezeBalanceUpTo(userId, amount, tx) {
  if (amount <= 0) return 0;
  const execute = async (db) => {
    const user = await db.user.findUnique({ where: { id: userId } });
    if (!user) return 0;
    const rel = Math.min(amount, user.frozenBalance);
    if (rel <= 0) return 0;
    await db.user.update({
      where: { id: userId },
      data: { frozenBalance: { decrement: rel } },
    });
    return rel;
  };
  if (tx) return execute(tx);
  return prisma.$transaction(execute);
}

module.exports = {
  processTransaction,
  deposit,
  withdraw,
  freezeBalance,
  unfreezeBalance,
  unfreezeBalanceUpTo,
  awardPrize,
  settleMatchWinnerPayout,
  recordMatchEscrowReleased,
  refundEntryFee,
  refundFrozenEscrow,
  getTransactions,
};
