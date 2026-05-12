/**
 * Конфигурация Nodemailer для отправки email через Gmail SMTP.
 */
const nodemailer = require('nodemailer');
const { AppError } = require('../middleware/error.middleware');
const { createLogger } = require('./logger');

const logger = createLogger('Mailer');

function getCredentials() {
  const user = (process.env.GMAIL_USER || '').trim();
  const pass = (process.env.GMAIL_APP_PASSWORD || '').trim();
  return { user, pass };
}

function isMailConfigured() {
  const { user, pass } = getCredentials();
  return Boolean(user && pass);
}

let transporter;

function getTransporter() {
  const { user, pass } = getCredentials();
  if (!user || !pass) {
    return null;
  }
  if (!transporter) {
    transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: { user, pass },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
    });
  }
  return transporter;
}

/** Прокинуть в платежи и health-check без попытки sendMail */
function ensureMailConfigured() {
  if (isMailConfigured()) return;
  throw new AppError(
    'Почта не настроена: задайте GMAIL_USER и GMAIL_APP_PASSWORD (пароль приложения Google).',
    'MAIL_NOT_CONFIGURED',
    503
  );
}

/**
 * Отправить email.
 * @param {string} to - Адрес получателя
 * @param {string} subject - Тема письма
 * @param {string} html - HTML-содержимое письма
 */
async function sendEmail(to, subject, html) {
  ensureMailConfigured();
  const t = getTransporter();
  try {
    const { user } = getCredentials();
    await t.sendMail({
      from: `"Football Events" <${user}>`,
      to,
      subject,
      html,
    });
  } catch (err) {
    logger.error('SMTP отправка не удалась', {
      message: err.message,
      code: err.code,
      command: err.command,
      responseCode: err.responseCode,
      to,
    });
    throw new AppError(
      'Не удалось отправить письмо. Проверьте Gmail (пароль приложения), лимиты Google и данные аккаунта.',
      'SMTP_ERROR',
      503
    );
  }
}

/**
 * Пробное подключение к SMTP при старте (не блокируем запуск при сбое).
 */
async function verifyMailConnectionOptional() {
  if (!isMailConfigured()) {
    logger.warn(
      'Почта выключена: нет GMAIL_USER или GMAIL_APP_PASSWORD — коды пополнения/вывода не уйдут на email.'
    );
    return;
  }
  const t = getTransporter();
  try {
    await t.verify();
    logger.info('SMTP (Gmail) подключение успешно проверено');
  } catch (err) {
    logger.error('SMTP verify не прошёл — письма могут не доставляться', {
      message: err.message,
      code: err.code,
    });
  }
}

module.exports = { sendEmail, isMailConfigured, ensureMailConfigured, verifyMailConnectionOptional };
