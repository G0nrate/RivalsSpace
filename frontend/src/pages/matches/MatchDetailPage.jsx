import { useParams, Link, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '../../store/auth.store';
import useMatchWebSocket from '../../hooks/useMatchWebSocket';
import api from '../../services/api';
import { refreshSessionUser } from '../../services/refreshSessionUser';
import MatchLineup from '../../components/MatchLineup';
import SocialPanel from '../../components/SocialPanel';
import RsHero from '../../components/RsHero';

const FORMAT_LABELS = { FIVE_A_SIDE: '5×5', SIX_A_SIDE: '6×6', SEVEN_A_SIDE: '7×7', ELEVEN_A_SIDE: '11×11' };
const TYPE_LABELS = { FRIENDLY: 'Товарищеский', COMPETITIVE: 'Рейтинговый', TOURNAMENT: 'Турнирный' };
const TYPE_COLORS = { FRIENDLY: '#0f766e', COMPETITIVE: 'var(--accent-solid)', TOURNAMENT: '#7c3aed' };
const STATUS = {
  OPEN: { label: 'Набор', color: '#22c55e', bg: '#22c55e22' },
  IN_PROGRESS: { label: '● LIVE', color: '#f59e0b', bg: '#f59e0b22' },
  FINISHED: { label: 'Завершён', color: 'var(--text-dim)', bg: '#88888822' },
  CANCELLED: { label: 'Отменён', color: '#f44336', bg: '#f4433622' },
};
const EVENT_ICONS = { GOAL: '⚽', ASSIST: '🅰️', YELLOW_CARD: '🟨', RED_CARD: '🟥', SUBSTITUTION: '🔄', SAVE: '🧤' };
const EVENT_LABELS = { GOAL: 'Гол', ASSIST: 'Ассист', YELLOW_CARD: 'Жёлтая', RED_CARD: 'Красная', SUBSTITUTION: 'Замена', SAVE: 'Сейв' };

const MAX_PLAYERS = { FIVE_A_SIDE: 10, SIX_A_SIDE: 12, SEVEN_A_SIDE: 14, ELEVEN_A_SIDE: 22 };

export default function MatchDetailPage() {
  const { id } = useParams();
  const { user } = useAuthStore();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [copied, setCopied] = useState(false);

  const { data: match, isLoading, isError } = useQuery({
    queryKey: ['match', id],
    queryFn: () => api.get(`/matches/${id}`).then(r => r.data),
  });

  const { events: wsEvents, score } = useMatchWebSocket(id);

  const statusMutation = useMutation({
    mutationFn: (status) => api.patch(`/matches/${id}/status`, { status }),
    onSuccess: async (_, status) => {
      queryClient.invalidateQueries({ queryKey: ['match', id] });
      if (status === 'CANCELLED') await refreshSessionUser();
    },
  });

  const subscribeReminder = useMutation({
    mutationFn: () => api.post(`/matches/${id}/reminders/subscribe`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['match', id] }),
  });

  const followOrganizerMut = useMutation({
    mutationFn: () => {
      const oid = match?.organizerId;
      if (!oid) return Promise.reject(new Error('Нет организатора'));
      return api.post(`/social/follow/user/${oid}`);
    },
  });

  if (isLoading) return (
    <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-dim)' }}>Загрузка...</div>
  );
  if (isError || !match) return (
    <div style={{ padding: 40, textAlign: 'center', color: '#f44336' }}>Матч не найден</div>
  );

  const isOrganizer = user?.id === match.organizerId || user?.isAdmin;
  const participants = match.participants ?? [];
  // Используем события из WebSocket хука, так как он уже загружает начальные события
  // и проверяет дубликаты. Если WebSocket ещё не загрузил события, используем события из данных матча
  const allEvents = wsEvents.length > 0 ? wsEvents : (match.events ?? []);
  const st = STATUS[match.status] || STATUS.OPEN;
  const maxPlayers = MAX_PLAYERS[match.format] || 10;
  const fillPct = Math.min(100, Math.round((participants.length / maxPlayers) * 100));

  const dateStr = match.dateTime
    ? new Date(match.dateTime).toLocaleString('ru-RU', { weekday: 'short', day: '2-digit', month: 'long', hour: '2-digit', minute: '2-digit' })
    : '—';

  const copyInvite = async () => {
    try {
      const res = await api.get(`/matches/${id}/invite`);
      await navigator.clipboard.writeText(res.data.inviteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      console.error('Ошибка при получении ссылки-приглашения:', error);
      alert(`Ошибка: ${error.response?.data?.message || error.message || 'Неизвестная ошибка'}`);
    }
  };

  const heroSubtitle = [dateStr, match.city?.name ? `📍 ${match.city.name}` : null].filter(Boolean).join(' · ');

  const scoreBlock = (match.status === 'IN_PROGRESS' || match.status === 'FINISHED') && (
    <div style={{ textAlign: 'center', background: 'rgba(13, 13, 26, 0.9)', borderRadius: 12, padding: '12px 24px', border: '1px solid rgba(89,111,171,0.3)' }}>
      <div style={{ color: 'var(--text)', fontSize: 32, fontWeight: 900, letterSpacing: 3 }}>
        {match.result ? match.result.team1Score : score.team1} : {match.result ? match.result.team2Score : score.team2}
      </div>
      {match.status === 'IN_PROGRESS' && (
        <div style={{ color: '#f59e0b', fontSize: 11, fontWeight: 700, marginTop: 4 }}>● LIVE</div>
      )}
    </div>
  );

  const badgeRow = (
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
      <span style={{ background: st.bg, color: st.color, padding: '4px 12px', borderRadius: 6, fontSize: 12, fontWeight: 700 }}>
        {st.label}
      </span>
      <span style={{ background: (TYPE_COLORS[match.type] || 'var(--accent-solid)') + '33', color: 'var(--text-soft)', padding: '4px 12px', borderRadius: 6, fontSize: 12 }}>
        {TYPE_LABELS[match.type] || match.type}
      </span>
      <span style={{ background: 'var(--surface-inset)', color: 'var(--text-dim)', padding: '4px 12px', borderRadius: 6, fontSize: 12 }}>
        {FORMAT_LABELS[match.format] || match.format}
      </span>
    </div>
  );

  return (
    <div className="rs-page" style={{ maxWidth: 960, color: 'var(--text)' }}>
      <Link to="/matches" className="rs-page-link">← Все матчи</Link>

      <RsHero
        eyebrow="Матч"
        title={match.title}
        subtitle={heroSubtitle}
        right={(
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 10 }}>
            {scoreBlock}
            {badgeRow}
          </div>
        )}
      />

      {/* Детали */}
      <div className="rs-panel" style={{ padding: 24, marginBottom: 20 }}>
        {/* Мета-информация */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12, marginTop: 4 }}>
          <MetaItem icon="📅" label="Дата и время" value={dateStr} />
          {match.city && <MetaItem icon="📍" label="Город" value={match.city.name} />}
          {match.venue && <MetaItem icon="🏟️" label="Площадка" value={match.venue.name} />}
          <MetaItem icon="👤" label="Организатор" value={match.organizer?.nickname || '—'} />
          <MetaItem
            icon="💰"
            label="Взнос"
            value={match.entryFee > 0 ? `${match.entryFee} BYN` : 'Бесплатно'}
            valueColor={match.entryFee > 0 ? '#f59e0b' : '#22c55e'}
          />
          {match.prizePool > 0 && (
            <MetaItem icon="🏆" label="Призовой фонд" value={`${match.prizePool} BYN`} valueColor="#a78bfa" />
          )}
        </div>

        {/* Прогресс заполненности */}
        <div style={{ marginTop: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--text-dim)', marginBottom: 6 }}>
            <span>Участники</span>
            <span style={{ color: fillPct >= 100 ? '#f44336' : 'var(--text-soft)', fontWeight: 600 }}>
              {participants.length} / {maxPlayers}
            </span>
          </div>
          <div style={{ background: 'var(--surface-inset)', borderRadius: 4, height: 5, overflow: 'hidden' }}>
            <div style={{
              width: `${fillPct}%`, height: '100%', borderRadius: 4,
              background: fillPct >= 100 ? '#f44336' : fillPct > 70 ? '#f59e0b' : '#22c55e',
              transition: 'width 0.5s',
            }} />
          </div>
        </div>

        {user && match.status === 'OPEN' && (
          <div style={{ marginTop: 18, display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
            <button
              type="button"
              onClick={() => subscribeReminder.mutate()}
              disabled={subscribeReminder.isPending}
              style={{
                padding: '8px 14px',
                borderRadius: 10,
                border: '1px solid rgba(245,158,11,0.45)',
                background: 'rgba(245,158,11,0.12)',
                color: '#fcd34d',
                fontWeight: 700,
                fontSize: 12,
                cursor: 'pointer',
              }}
            >
              {subscribeReminder.isSuccess ? '✓ Напоминания включены' : '🔔 Напоминания в приложении'}
            </button>
            <a
              href={`/api/matches/${id}/calendar.ics`}
              download
              className="rs-btn-muted"
              style={{ display: 'inline-block', fontSize: 12 }}
            >
              📅 Экспорт .ics
            </a>
            {user.id !== match.organizerId && (
              <button
                type="button"
                onClick={() => followOrganizerMut.mutate()}
                disabled={followOrganizerMut.isPending}
                style={{
                  padding: '8px 14px',
                  borderRadius: 10,
                  border: '1px solid rgba(110,168,255,0.45)',
                  background: 'rgba(71,120,243,0.15)',
                  color: '#bfdbfe',
                  fontWeight: 700,
                  fontSize: 12,
                  cursor: 'pointer',
                }}
              >
                {followOrganizerMut.isSuccess ? '✓ Подписка на организатора' : '➕ Подписаться на организатора'}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Управление для организатора */}
      {isOrganizer && (
        <div className="rs-panel" style={{ padding: '16px 20px', marginBottom: 20 }}>
          <div style={{ color: 'var(--text-dim)', fontSize: 11, fontWeight: 700, letterSpacing: 1, textTransform: 'uppercase', marginBottom: 12 }}>
            🎛️ Управление матчем
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {match.status === 'OPEN' && (
              <button onClick={() => window.confirm('Начать матч?') && statusMutation.mutate('IN_PROGRESS')}
                disabled={statusMutation.isPending}
                style={{ padding: '9px 18px', background: '#f59e0b', color: '#000', border: 'none', borderRadius: 8, cursor: 'pointer', fontWeight: 700, fontSize: 13 }}>
                ▶ Начать матч
              </button>
            )}
            {match.status === 'IN_PROGRESS' && (
              <button onClick={() => navigate(`/matches/${id}/protocol`)}
                style={{ padding: '9px 18px', background: '#22c55e', color: 'var(--text)', border: 'none', borderRadius: 8, cursor: 'pointer', fontWeight: 700, fontSize: 13 }}>
                📋 Протокол
              </button>
            )}
            {(match.status === 'OPEN' || match.status === 'IN_PROGRESS') && (
              <button onClick={() => window.confirm('Отменить матч? Взносы вернутся.') && statusMutation.mutate('CANCELLED')}
                disabled={statusMutation.isPending}
                style={{ padding: '9px 18px', background: 'transparent', color: 'var(--text-dim)', border: '1px solid #374151', borderRadius: 8, cursor: 'pointer', fontWeight: 600, fontSize: 13 }}>
                ✕ Отменить
              </button>
            )}
            {match.isPrivate && (
              <button onClick={copyInvite}
                style={{ padding: '9px 18px', background: copied ? '#22c55e22' : '#0f346022', color: copied ? '#22c55e' : 'var(--link-bright)', border: `1px solid ${copied ? '#22c55e44' : '#0f346044'}`, borderRadius: 8, cursor: 'pointer', fontWeight: 600, fontSize: 13 }}>
                {copied ? '✓ Скопировано!' : '🔗 Ссылка-приглашение'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Визуальный состав / поле */}
      <div style={{ marginBottom: 20 }}>
        <h2 style={{ color: 'var(--text)', margin: '0 0 14px', fontSize: 16, fontWeight: 700 }}>
          {match.type === 'FRIENDLY' ? '👥 Участники' : '🏟️ Состав на поле'}
        </h2>
        <MatchLineup
          match={match}
          participants={participants}
          onRefresh={() => queryClient.invalidateQueries(['match', id])}
        />
      </div>

      {/* Лента событий */}
      <SocialPanel matchId={id} />

      {allEvents.length > 0 && (
        <div className="rs-panel" style={{ padding: 20 }}>
          <h2 style={{ color: 'var(--text)', margin: '0 0 14px', fontSize: 16, fontWeight: 700 }}>📋 Протокол</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {allEvents.map((ev, i) => (
              <div key={i} style={{
                display: 'flex', alignItems: 'center', gap: 12,
                background: 'var(--surface-inset)', borderRadius: 8, padding: '9px 14px',
              }}>
                <span style={{ color: 'var(--text-dim)', fontSize: 12, fontWeight: 700, minWidth: 28, textAlign: 'right' }}>
                  {ev.minute ?? '?'}'
                </span>
                <span style={{ fontSize: 16 }}>{EVENT_ICONS[ev.type] || '•'}</span>
                <span style={{ color: 'var(--text-soft)', fontSize: 13 }}>{EVENT_LABELS[ev.type] || ev.type}</span>
                <span style={{ color: 'var(--muted)', fontSize: 13, fontWeight: 500 }}>
                  {ev.player?.nickname || ev.playerId || '—'}
                </span>
                {ev.relatedPlayer && (
                  <span style={{ color: 'var(--text-dim)', fontSize: 12 }}>← {ev.relatedPlayer.nickname}</span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function MetaItem({ icon, label, value, valueColor }) {
  return (
    <div style={{ background: 'var(--surface-inset)', borderRadius: 8, padding: '10px 14px' }}>
      <div style={{ color: 'var(--text-dim)', fontSize: 11, marginBottom: 3 }}>{icon} {label}</div>
      <div style={{ color: valueColor || 'var(--muted)', fontSize: 14, fontWeight: 500 }}>{value}</div>
    </div>
  );
}
