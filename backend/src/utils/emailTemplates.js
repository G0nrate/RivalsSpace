/**
 * HTML-шаблоны писем для RivalsSpace.
 */

const BASE = (content) => `
<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>RivalsSpace</title>
</head>
<body style="margin:0;padding:0;background:#0d0d1a;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#0d0d1a;padding:40px 20px;">
    <tr><td align="center">
      <table width="560" cellpadding="0" cellspacing="0" style="background:#1a1a2e;border-radius:16px;overflow:hidden;border:1px solid #2a2a4a;">
        <!-- Header -->
        <tr>
          <td style="background:linear-gradient(135deg,#0f3460,#1a1a2e);padding:32px 40px;text-align:center;">
            <div style="font-size:40px;margin-bottom:8px;">⚽</div>
            <div style="color:#fff;font-size:24px;font-weight:800;letter-spacing:1px;">RivalsSpace</div>
            <div style="color:#4a6fa5;font-size:13px;margin-top:4px;">Платформа для футбольных событий</div>
          </td>
        </tr>
        <!-- Content -->
        <tr><td style="padding:36px 40px;">${content}</td></tr>
        <!-- Footer -->
        <tr>
          <td style="background:#0d0d1a;padding:20px 40px;text-align:center;border-top:1px solid #2a2a4a;">
            <p style="color:#444;font-size:12px;margin:0;">© 2026 RivalsSpace. Все права защищены.</p>
            <p style="color:#333;font-size:11px;margin:6px 0 0;">Если вы не запрашивали это письмо — просто проигнорируйте его.</p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;

const CODE_BLOCK = (code) => `
  <div style="text-align:center;margin:28px 0;">
    <div style="display:inline-block;background:#0d0d1a;border:2px solid #0f3460;border-radius:12px;padding:20px 40px;">
      <div style="color:#4a6fa5;font-size:12px;letter-spacing:2px;text-transform:uppercase;margin-bottom:8px;">Код подтверждения</div>
      <div style="color:#fff;font-size:36px;font-weight:800;letter-spacing:12px;font-family:monospace;">${code}</div>
      <div style="color:#555;font-size:12px;margin-top:8px;">Действителен 10 минут</div>
    </div>
  </div>`;

const H1 = (text) => `<h1 style="color:#fff;font-size:20px;font-weight:700;margin:0 0 16px;">${text}</h1>`;
const P = (text) => `<p style="color:#aaa;font-size:15px;line-height:1.6;margin:0 0 12px;">${text}</p>`;
const HIGHLIGHT = (text) => `<span style="color:#fff;font-weight:600;">${text}</span>`;
const ROW = (label, value, color = '#fff') =>
  `<tr>
    <td style="color:#888;font-size:13px;padding:8px 0;border-bottom:1px solid #2a2a4a;">${label}</td>
    <td style="color:${color};font-size:13px;font-weight:600;padding:8px 0;border-bottom:1px solid #2a2a4a;text-align:right;">${value}</td>
  </tr>`;

/** Письмо с кодом подтверждения депозита */
function depositCode(amount, cardLast4, code) {
  return BASE(`
    ${H1('Подтверждение пополнения баланса')}
    ${P(`Вы запросили пополнение баланса на ${HIGHLIGHT(amount + ' BYN')} с карты ${HIGHLIGHT('*' + cardLast4)}.`)}
    ${CODE_BLOCK(code)}
    <table width="100%" cellpadding="0" cellspacing="0" style="margin-top:8px;">
      ${ROW('Сумма пополнения', amount + ' BYN', '#22c55e')}
      ${ROW('Карта', '*' + cardLast4)}
      ${ROW('Платёжная система', 'Имитация (bePaid)')}
    </table>
    ${P('<br>Введите этот код на сайте для завершения операции.')}
  `);
}

/** Письмо с кодом подтверждения вывода */
function withdrawalCode(amount, commission, totalDeducted, cardLast4, code) {
  return BASE(`
    ${H1('Подтверждение вывода средств')}
    ${P(`Вы запросили вывод ${HIGHLIGHT(amount + ' BYN')} на карту ${HIGHLIGHT('*' + cardLast4)}.`)}
    ${CODE_BLOCK(code)}
    <table width="100%" cellpadding="0" cellspacing="0" style="margin-top:8px;">
      ${ROW('Сумма вывода', amount + ' BYN')}
      ${ROW('Комиссия платформы (8%)', '-' + commission + ' BYN', '#f59e0b')}
      ${ROW('Итого будет списано', totalDeducted + ' BYN', '#f44336')}
      ${ROW('Карта получателя', '*' + cardLast4)}
      ${ROW('Статус', 'Ожидает обработки', '#f59e0b')}
    </table>
    ${P('<br>Введите этот код на сайте для подтверждения заявки.')}
  `);
}

/** Письмо об одобрении заявки организатора */
function organizerApproved(nickname) {
  return BASE(`
    ${H1('🎉 Заявка одобрена!')}
    ${P(`Привет, ${HIGHLIGHT(nickname)}!`)}
    ${P('Ваша заявка на роль <b style="color:#fff">Организатора</b> была одобрена администратором.')}
    <div style="background:#0d0d1a;border-left:4px solid #22c55e;border-radius:8px;padding:16px 20px;margin:20px 0;">
      <p style="color:#22c55e;font-weight:700;margin:0 0 8px;">Теперь вы можете:</p>
      <ul style="color:#aaa;font-size:14px;margin:0;padding-left:20px;line-height:1.8;">
        <li>Создавать матчи и турниры</li>
        <li>Управлять жизненным циклом событий</li>
        <li>Вести протокол матчей в реальном времени</li>
        <li>Формировать призовой фонд</li>
      </ul>
    </div>
    ${P('Войдите на сайт чтобы начать создавать события!')}
  `);
}

/** Письмо об отклонении заявки организатора */
function organizerRejected(nickname) {
  return BASE(`
    ${H1('Заявка отклонена')}
    ${P(`Привет, ${HIGHLIGHT(nickname)}!`)}
    ${P('К сожалению, ваша заявка на роль Организатора была отклонена администратором.')}
    ${P('Вы можете подать новую заявку позже. Если у вас есть вопросы — свяжитесь с поддержкой.')}
  `);
}

/** Письмо о смене email — код подтверждения */
function emailChangeCode(newEmail, code) {
  return BASE(`
    ${H1('Подтверждение смены email')}
    ${P(`Вы запросили смену email на ${HIGHLIGHT(newEmail)}.`)}
    ${CODE_BLOCK(code)}
    ${P('Если вы не запрашивали смену email — немедленно смените пароль.')}
  `);
}

module.exports = { BASE, depositCode, withdrawalCode, organizerApproved, organizerRejected, emailChangeCode };
