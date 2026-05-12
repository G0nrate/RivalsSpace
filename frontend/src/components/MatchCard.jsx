import { Link } from 'react-router-dom';

const FORMAT_LABELS = {
  FIVE_A_SIDE: '5×5', SIX_A_SIDE: '6×6',
  SEVEN_A_SIDE: '7×7', ELEVEN_A_SIDE: '11×11',
};
const TYPE_LABELS = { FRIENDLY: 'Товарищеский', COMPETITIVE: 'Рейтинговый', TOURNAMENT: 'Турнирный' };
const STATUS = {
  OPEN: { label: 'Набор', color: '#22c55e', bg: '#22c55e22' },
  IN_PROGRESS: { label: 'Идёт', color: '#f59e0b', bg: '#f59e0b22' },
  FINISHED: { label: 'Завершён', color: '#888', bg: '#88888822' },
  CANCELLED: { label: 'Отменён', color: '#f44336', bg: '#f4433622' },
  FULL: { label: 'Заполнен', color: '#a78bfa', bg: '#a78bfa22' },
};
const MAX_PLAYERS = { FIVE_A_SIDE: 10, SIX_A_SIDE: 12, SEVEN_A_SIDE: 14, ELEVEN_A_SIDE: 22 };

export default function MatchCard({ match }) {
  const st = STATUS[match.status] || STATUS.OPEN;
  const max = MAX_PLAYERS[match.format] || 10;
  const current = match._count?.participants ?? 0;
  const fillPct = Math.min(100, Math.round((current / max) * 100));
  const dateStr = match.dateTime ? new Date(match.dateTime).toLocaleString('ru-RU', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';

  return (
    <Link to={`/matches/${match.id}`} style={{ textDecoration: 'none' }}>
      <div style={{
        background: 'linear-gradient(180deg, var(--surface) 0%, var(--surface-inset) 100%)',
        border: '1px solid var(--border-default)',
        borderRadius: 14,
        padding: 18,
        minHeight: 146,
        display: 'flex',
        flexDirection: 'column',
        gap: 14,
        transition: 'border-color 0.2s, transform 0.15s, box-shadow 0.2s',
        cursor: 'pointer',
      }}
        onMouseEnter={e => {
          e.currentTarget.style.borderColor = 'var(--primary-strong)';
          e.currentTarget.style.transform = 'translateY(-2px)';
          e.currentTarget.style.boxShadow = '0 8px 24px rgba(6, 10, 26, 0.35)';
        }}
        onMouseLeave={e => {
          e.currentTarget.style.borderColor = 'var(--border-default)';
          e.currentTarget.style.transform = 'none';
          e.currentTarget.style.boxShadow = 'none';
        }}
      >
        {/* Шапка */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
          <h3 style={{ color: 'var(--text)', margin: 0, fontSize: 17, fontWeight: 800, lineHeight: 1.25, flex: 1 }}>{match.title}</h3>
          <span style={{ background: st.bg, color: st.color, fontSize: 11, padding: '4px 9px', borderRadius: 7, fontWeight: 700, flexShrink: 0 }}>
            {st.label}
          </span>
        </div>

        {/* Мета */}
        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 12, color: 'var(--muted)' }}>
          <span>📅 {dateStr}</span>
          <span>⚽ {FORMAT_LABELS[match.format] || match.format}</span>
          {match.city && <span>📍 {match.city.name}</span>}
          <span style={{ color: match.type === 'COMPETITIVE' ? 'var(--link-bright)' : 'var(--muted)' }}>
            {TYPE_LABELS[match.type] || match.type}
          </span>
        </div>

        {/* Взнос */}
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          background: 'var(--surface-inset)',
          border: '1px solid var(--border-default)',
          borderRadius: 10,
          padding: '8px 10px',
        }}>
          <span style={{ color: match.entryFee > 0 ? '#f59e0b' : '#22c55e', fontSize: 13, fontWeight: 700 }}>
            {match.entryFee > 0 ? `💰 ${match.entryFee} BYN` : '🆓 Бесплатно'}
          </span>
          {match.prizePool > 0 && (
            <span style={{ color: '#a78bfa', fontSize: 12, fontWeight: 600 }}>🏆 {match.prizePool} BYN</span>
          )}
        </div>

        {/* Прогресс участников */}
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--muted)', marginBottom: 5 }}>
            <span>Участники</span>
            <span style={{ color: current >= max ? '#f44336' : 'var(--muted)', fontWeight: 600 }}>{current}/{max}</span>
          </div>
          <div style={{ background: 'var(--surface-inset)', borderRadius: 5, height: 5, overflow: 'hidden' }}>
            <div style={{
              width: `${fillPct}%`, height: '100%', borderRadius: 4,
              background: fillPct >= 100 ? '#f44336' : fillPct > 70 ? '#f59e0b' : '#22c55e',
              transition: 'width 0.3s',
            }} />
          </div>
        </div>
      </div>
    </Link>
  );
}
