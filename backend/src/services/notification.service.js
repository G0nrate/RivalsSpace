/**
 * Сервис уведомлений: WebSocket broadcast + email + сохранение в БД.
 */
const prisma = require('../utils/prisma');
const { sendEmail } = require('../utils/mailer');
const wsServer = require('../websocket/ws.server');
const { AppError } = require('../middleware/error.middleware');

const NOTIFICATION_TYPES = new Set([
  'MATCH_INVITE',
  'TEAM_INVITE',
  'MATCH_UPDATE',
  'ORGANIZER_REQUEST',
  'SYSTEM',
  'MATCH_REMINDER',
  'ACHIEVEMENT',
  'SOCIAL',
]);

/**
 * Разослать WebSocket-уведомление всем участникам матча.
 * @param {string} matchId
 * @param {object} payload
 */
function broadcastToMatch(matchId, payload) {
  wsServer.broadcastToMatch(matchId, payload);
}

/**
 * Отправить уведомление конкретному пользователю (сохранить в БД + WebSocket).
 * @param {string} userId
 * @param {{ type: string, message: string }} notification
 */
async function sendToUser(userId, notification) {
  // Сохраняем в БД
  const saved = await prisma.notification.create({
    data: {
      userId,
      type: notification.type,
      message: notification.message,
    },
  });

  // Отправляем через WebSocket если пользователь подключён
  wsServer.sendToUser(userId, {
    type: 'NOTIFICATION',
    notification: saved,
  });

  return saved;
}

/**
 * Отправить email-уведомление.
 * @param {string} to - Email получателя
 * @param {string} subject - Тема
 * @param {string} html - HTML-содержимое
 */
async function sendEmailNotification(to, subject, html) {
  try {
    await sendEmail(to, subject, html);
  } catch (err) {
    // Логируем ошибку, но не прерываем основной поток
    console.error('[NotificationService] Ошибка отправки email:', err.message);
  }
}

/**
 * Пометить уведомление как прочитанное.
 * @param {string} notificationId
 * @param {string} userId - Для проверки владельца
 */
async function markAsRead(notificationId, userId) {
  return prisma.notification.updateMany({
    where: { id: notificationId, userId },
    data: { isRead: true },
  });
}

/**
 * Получить список уведомлений пользователя (новые первыми).
 * @param {string} userId
 * @returns {Promise<object[]>}
 */
async function getUserNotifications(userId) {
  return prisma.notification.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
  });
}

/**
 * Массовая рассылка уведомлений в приложение (БД + WebSocket для онлайн-пользователей).
 * @param {{ message: string, type?: string, onlyActiveUsers?: boolean }} opts
 * @returns {Promise<{ recipientCount: number, created: number }>}
 */
async function notifyAllUsersInApp(opts) {
  const { message, type: rawType, onlyActiveUsers = true } = opts;
  if (!message || typeof message !== 'string' || !message.trim()) {
    throw new AppError('Текст уведомления обязателен', 'VALIDATION_ERROR');
  }
  const type = NOTIFICATION_TYPES.has(rawType) ? rawType : 'SYSTEM';

  const users = await prisma.user.findMany({
    where: onlyActiveUsers ? { isBlocked: false } : {},
    select: { id: true },
  });

  const BATCH = 40;
  let created = 0;
  for (let i = 0; i < users.length; i += BATCH) {
    const chunk = users.slice(i, i + BATCH);
    const rows = await prisma.$transaction(
      chunk.map((u) =>
        prisma.notification.create({
          data: { userId: u.id, type, message: message.trim() },
        })
      )
    );
    created += rows.length;
    for (const row of rows) {
      wsServer.sendToUser(row.userId, {
        type: 'NOTIFICATION',
        notification: row,
      });
    }
  }

  return { recipientCount: users.length, created };
}

module.exports = {
  broadcastToMatch,
  sendToUser,
  sendEmailNotification,
  markAsRead,
  getUserNotifications,
  notifyAllUsersInApp,
};
