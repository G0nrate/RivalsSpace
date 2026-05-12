/**
 * Планировщик задач для автоматического управления матчами и напоминаний.
 */
const cron = require('node-cron');
const prisma = require('../utils/prisma');
const transactionService = require('../services/transaction.service');
const { sendEmail } = require('../utils/mailer');
const templates = require('../utils/emailTemplates');
const notificationService = require('../services/notification.service');

/** Отменяет матчи OPEN у которых dateTime < now() */
async function cancelExpiredMatches() {
  const expiredMatches = await prisma.match.findMany({
    where: { status: 'OPEN', dateTime: { lt: new Date() } },
    include: { participants: true },
  });

  for (const match of expiredMatches) {
    try {
      await prisma.$transaction(async (tx) => {
        // Турнирные матчи: взнос заморожен при записи на турнир (капитан), не при join матча.
        const entryFeeForRefund = match.type === 'TOURNAMENT' ? 0 : match.entryFee;
        if (entryFeeForRefund > 0) {
          for (const p of match.participants) {
            await transactionService.refundEntryFee(p.userId, entryFeeForRefund, tx);
          }
        }
        await tx.match.update({ where: { id: match.id }, data: { status: 'CANCELLED' } });
      });
      console.log(`[MatchJobs] Матч ${match.id} автоматически отменён`);
    } catch (err) {
      console.error(`[MatchJobs] Ошибка отмены матча ${match.id}:`, err.message);
    }
  }
}

const REMINDER_KINDS = [
  { kind: '24h', hours: 24, windowMin: 5 },
  { kind: '2h', hours: 2, windowMin: 5 },
  { kind: '30m', hours: 0.5, windowMin: 5 },
];

/**
 * Напоминания: участники + подписчики; email + in-app; дедупликация MatchReminderSent.
 */
async function sendMatchReminders() {
  const now = new Date();

  for (const { kind, hours, windowMin } of REMINDER_KINDS) {
    const target = new Date(now.getTime() + hours * 60 * 60 * 1000);
    const winStart = new Date(target.getTime() - windowMin * 60 * 1000);
    const winEnd = new Date(target.getTime() + windowMin * 60 * 1000);

    const matches = await prisma.match.findMany({
      where: {
        status: 'OPEN',
        dateTime: { gte: winStart, lte: winEnd },
      },
      include: {
        participants: { include: { user: { select: { id: true, email: true, nickname: true } } } },
        city: true,
        reminderSubs: { include: { user: { select: { id: true, email: true, nickname: true } } } },
      },
    });

    for (const match of matches) {
      const userMap = new Map();
      for (const p of match.participants) {
        if (p.user) userMap.set(p.user.id, p.user);
      }
      for (const sub of match.reminderSubs) {
        if (sub.user) userMap.set(sub.user.id, sub.user);
      }

      const dateStr = match.dateTime.toLocaleString('ru-RU', {
        day: '2-digit',
        month: 'long',
        hour: '2-digit',
        minute: '2-digit',
      });

      const timeLabel = kind === '24h' ? '24 часа' : kind === '2h' ? '2 часа' : '30 минут';

      for (const user of userMap.values()) {
        const existing = await prisma.matchReminderSent.findUnique({
          where: {
            userId_matchId_kind: { userId: user.id, matchId: match.id, kind },
          },
        });
        if (existing) continue;

        try {
          await prisma.matchReminderSent.create({
            data: { userId: user.id, matchId: match.id, kind },
          });
        } catch {
          continue;
        }

        try {
          await notificationService.sendToUser(user.id, {
            type: 'MATCH_REMINDER',
            message: `⏰ «${match.title}» через ${timeLabel} (${dateStr}${match.city ? `, ${match.city.name}` : ''})`,
          });
        } catch {
          /* ignore */
        }

        if (user.email) {
          try {
            await sendEmail(
              user.email,
              `⏰ Матч через ${timeLabel} — RivalsSpace`,
              templates.BASE(`
            <h1 style="color:#fff;font-size:20px;margin:0 0 16px">⏰ Матч через ${timeLabel}!</h1>
            <p style="color:#aaa;font-size:15px;margin:0 0 20px">Привет, <b style="color:#fff">${user.nickname}</b>!</p>
            <div style="background:#0d0d1a;border-radius:10px;padding:20px;margin-bottom:20px">
              <div style="color:#fff;font-size:18px;font-weight:700;margin-bottom:8px">${match.title}</div>
              <div style="color:#888;font-size:14px">📅 ${dateStr}</div>
              ${match.city ? `<div style="color:#888;font-size:14px;margin-top:4px">📍 ${match.city.name}</div>` : ''}
            </div>
            <p style="color:#aaa;font-size:14px">Удачи на поле ⚽</p>
          `)
            );
          } catch {
            /* smtp optional */
          }
        }
      }
    }
  }
}

function initMatchJobs() {
  cron.schedule('*/5 * * * *', async () => {
    await cancelExpiredMatches();
  });

  cron.schedule('*/5 * * * *', async () => {
    await sendMatchReminders();
  });

  console.log('[MatchJobs] Планировщик задач инициализирован');
}

module.exports = { initMatchJobs, cancelExpiredMatches, sendMatchReminders };
