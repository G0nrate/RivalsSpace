/**
 * Генерация простого iCalendar (.ics) для матча.
 */
function escapeText(s) {
  return String(s || '')
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function formatUtc(dt) {
  const d = new Date(dt);
  return d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
}

/**
 * @param {object} match — матч с city, venue
 * @param {string} frontendUrl
 */
function buildMatchIcs(match, frontendUrl = '') {
  const uid = `${match.id}@rivalsspace`;
  const start = formatUtc(match.dateTime);
  const end = formatUtc(new Date(new Date(match.dateTime).getTime() + 2 * 60 * 60 * 1000));
  const loc = [match.venue?.name, match.city?.name].filter(Boolean).join(', ');
  const url = frontendUrl ? `${frontendUrl.replace(/\/$/, '')}/matches/${match.id}` : '';
  const desc = [match.title, url].filter(Boolean).join('\\n');

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//RivalsSpace//Match//RU',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${formatUtc(new Date())}`,
    `DTSTART:${start}`,
    `DTEND:${end}`,
    `SUMMARY:${escapeText(match.title)}`,
    loc ? `LOCATION:${escapeText(loc)}` : '',
    `DESCRIPTION:${escapeText(desc)}`,
    url ? `URL:${url}` : '',
    'END:VEVENT',
    'END:VCALENDAR',
  ]
    .filter(Boolean)
    .join('\r\n');
}

module.exports = { buildMatchIcs };
