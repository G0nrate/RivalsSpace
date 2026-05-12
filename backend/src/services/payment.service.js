/**
 * Сервис финансовых операций с имитацией платёжной системы.
 * Коды подтверждения хранятся в памяти (Map) с TTL 10 минут.
 */
const prisma = require('../utils/prisma');
const { sendEmail, ensureMailConfigured } = require('../utils/mailer');
const { AppError } = require('../middleware/error.middleware');
const templates = require('../utils/emailTemplates');

// Map: userId -> { code, type, payload, expiresAt }
const pendingCodes = new Map();

const CODE_TTL_MS = 10 * 60 * 1000; // 10 минут
const PLATFORM_FEE = 0.08; // 8% комиссия при выводе
const MIN_WITHDRAWAL = 5; // минимум вывода в BYN

/** Генерирует 6-значный код */
function generateCode() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

/**
 * Шаг 1 депозита: валидация карты на сервере + отправка кода на email.
 * Реального списания нет — имитация для учебного проекта.
 */
async function initiateDeposit(userId, { amount, cardNumber, cardExpiry, cardCvv }) {
  if (!amount || amount <= 0) throw new AppError('Сумма должна быть больше 0', 'VALIDATION_ERROR');
  if (!cardNumber || !cardExpiry || !cardCvv) throw new AppError('Заполните данные карты', 'VALIDATION_ERROR');

  // Базовая валидация карты
  const digits = cardNumber.replace(/\s/g, '');
  if (!/^\d{16}$/.test(digits)) throw new AppError('Неверный номер карты', 'VALIDATION_ERROR');
  if (!/^\d{3,4}$/.test(cardCvv)) throw new AppError('Неверный CVV', 'VALIDATION_ERROR');

  // Проверка срока действия
  const [mm, yy] = cardExpiry.split('/');
  const expiry = new Date(2000 + parseInt(yy), parseInt(mm) - 1, 1);
  if (expiry < new Date()) throw new AppError('Карта просрочена', 'VALIDATION_ERROR');

  // Алгоритм Луна
  if (!luhnCheck(digits)) throw new AppError('Неверный номер карты (алгоритм Луна)', 'VALIDATION_ERROR');

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new AppError('Пользователь не найден', 'NOT_FOUND');

  const code = generateCode();
  pendingCodes.set(userId + ':DEPOSIT', {
    code,
    payload: { amount, cardLast4: digits.slice(-4) },
    expiresAt: Date.now() + CODE_TTL_MS,
  });

  try {
    await sendEmail(
      user.email,
      '🔐 Код подтверждения пополнения — RivalsSpace',
      templates.depositCode(amount, digits.slice(-4), code)
    );
  } catch (emailErr) {
    console.log(`[DEV] Код подтверждения депозита для ${user.email}: ${code}`);
  }

  return { message: 'Код отправлен на email', cardLast4: digits.slice(-4) };
}

/**
 * Шаг 2 депозита: проверка кода и зачисление средств.
 */
async function confirmDeposit(userId, code) {
  const key = userId + ':DEPOSIT';
  const pending = pendingCodes.get(key);

  if (!pending) throw new AppError('Нет активного запроса на пополнение', 'VALIDATION_ERROR');
  if (Date.now() > pending.expiresAt) {
    pendingCodes.delete(key);
    throw new AppError('Код истёк. Начните заново', 'VALIDATION_ERROR');
  }
  if (pending.code !== code) throw new AppError('Неверный код', 'VALIDATION_ERROR');

  pendingCodes.delete(key);

  const { amount } = pending.payload;

  // Зачисляем баланс атомарно
  const user = await prisma.user.findUnique({ where: { id: userId } });
  const balanceBefore = user.balance;
  const balanceAfter = balanceBefore + amount;

  await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { balance: balanceAfter } }),
    prisma.transaction.create({
      data: {
        userId,
        type: 'DEPOSIT',
        amount,
        balanceBefore,
        balanceAfter,
        status: 'COMPLETED',
        description: `Пополнение с карты *${pending.payload.cardLast4}`,
      },
    }),
  ]);

  return { balance: balanceAfter, amount };
}

/**
 * Шаг 1 вывода: проверка баланса + отправка кода.
 */
async function initiateWithdrawal(userId, { amount, cardNumber }) {
  if (!amount || amount < MIN_WITHDRAWAL) {
    throw new AppError(`Минимальная сумма вывода: ${MIN_WITHDRAWAL} BYN`, 'VALIDATION_ERROR');
  }

  const digits = (cardNumber || '').replace(/\s/g, '');
  if (!/^\d{16}$/.test(digits)) throw new AppError('Неверный номер карты', 'VALIDATION_ERROR');

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new AppError('Пользователь не найден', 'NOT_FOUND');

  const commission = Math.round(amount * PLATFORM_FEE * 100) / 100;
  const totalDeducted = amount + commission;

  if (user.balance < totalDeducted) {
    throw new AppError(
      `Недостаточно средств. Нужно ${totalDeducted} BYN (сумма + комиссия ${commission} BYN)`,
      'INSUFFICIENT_BALANCE'
    );
  }

  ensureMailConfigured();

  const code = generateCode();
  pendingCodes.set(userId + ':WITHDRAWAL', {
    code,
    payload: { amount, commission, totalDeducted, cardLast4: digits.slice(-4) },
    expiresAt: Date.now() + CODE_TTL_MS,
  });

  await sendEmail(
    user.email,
    '🔐 Код подтверждения вывода — RivalsSpace',
    templates.withdrawalCode(amount, commission, totalDeducted, digits.slice(-4), code)
  );

  return { message: 'Код отправлен на email', commission, totalDeducted };
}

/**
 * Шаг 2 вывода: проверка кода и создание заявки PENDING.
 */
async function confirmWithdrawal(userId, code) {
  const key = userId + ':WITHDRAWAL';
  const pending = pendingCodes.get(key);

  if (!pending) throw new AppError('Нет активного запроса на вывод', 'VALIDATION_ERROR');
  if (Date.now() > pending.expiresAt) {
    pendingCodes.delete(key);
    throw new AppError('Код истёк. Начните заново', 'VALIDATION_ERROR');
  }
  if (pending.code !== code) throw new AppError('Неверный код', 'VALIDATION_ERROR');

  pendingCodes.delete(key);

  const { amount, commission, totalDeducted, cardLast4 } = pending.payload;

  const user = await prisma.user.findUnique({ where: { id: userId } });
  const balanceBefore = user.balance;
  const balanceAfter = balanceBefore - totalDeducted;

  if (balanceAfter < 0) throw new AppError('Недостаточно средств', 'INSUFFICIENT_BALANCE');

  await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { balance: balanceAfter } }),
    prisma.transaction.create({
      data: {
        userId, type: 'WITHDRAWAL', amount,
        balanceBefore, balanceAfter,
        status: 'PENDING',
        description: `Вывод на карту *${cardLast4} (комиссия ${commission} BYN)`,
      },
    }),
    prisma.transaction.create({
      data: {
        userId, type: 'PLATFORM_FEE', amount: commission,
        balanceBefore: balanceBefore - amount,
        balanceAfter,
        status: 'COMPLETED',
        description: 'Комиссия платформы 8%',
      },
    }),
  ]);

  return { balance: balanceAfter, amount, status: 'PENDING' };
}

/** Алгоритм Луна для валидации номера карты */
function luhnCheck(num) {
  let sum = 0;
  let isEven = false;
  for (let i = num.length - 1; i >= 0; i--) {
    let digit = parseInt(num[i]);
    if (isEven) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    isEven = !isEven;
  }
  return sum % 10 === 0;
}

module.exports = { initiateDeposit, confirmDeposit, initiateWithdrawal, confirmWithdrawal };
