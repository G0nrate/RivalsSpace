import { useParams, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import api from '../services/api';
import RsHero from '../components/RsHero';

const POSITION_LABELS = {
  GOALKEEPER: '🧤 Вратарь',
  DEFENDER: '🛡️ Защитник',
  MIDFIELDER: '⚙️ Полузащитник',
  FORWARD: '⚽ Нападающий',
};

export default function PlayerPage() {
  const { id } = useParams();

  const { data: player, isLoading, isError } = useQuery({
    queryKey: ['player', id],
    queryFn: () => api.get(`/users/${id}`).then(r => r.data),
  });

  if (isLoading) return <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-dim)' }}>Загрузка...</div>;
  if (isError || !player) return <div style={{ padding: 40, textAlign: 'center', color: '#f44336' }}>Игрок не найден</div>;

  const stats = player.playerStats;
  const winRate = stats?.matchesPlayed > 0 ? Math.round((stats.wins / stats.matchesPlayed) * 100) : 0;

  const metaBits = [
    player.city?.name ? `📍 ${player.city.name}` : null,
    player.position ? POSITION_LABELS[player.position] : null,
    player.age ? `🎂 ${player.age} лет` : null,
  ].filter(Boolean);

  return (
    <div className="rs-page" style={{ maxWidth: 800, color: 'var(--text)' }}>

      <RsHero
        eyebrow="Игрок"
        title={player.nickname}
        subtitle={[player.fullName, metaBits.join(' · ')].filter(Boolean).join(' — ') || 'Профиль участника'}
        right={(
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'flex-end' }}>
            {player.isOrganizer && (
              <span style={{ background: 'rgba(71,120,243,0.22)', color: '#93c5fd', fontSize: 11, padding: '6px 12px', borderRadius: 8, fontWeight: 800, alignSelf: 'flex-start' }}>
                ОРГАНИЗАТОР
              </span>
            )}
            <div style={{ textAlign: 'center', minWidth: 72 }}>
              <div style={{ color: 'var(--link-bright)', fontSize: 28, fontWeight: 900, lineHeight: 1 }}>{Math.round(player.rating || 0)}</div>
              <div className="rs-muted" style={{ fontSize: 11, marginTop: 4 }}>ELO</div>
            </div>
            {player.reputation && (
              <div style={{
                textAlign: 'center',
                background: 'rgba(124,58,237,0.12)',
                border: '1px solid rgba(167,139,250,0.35)',
                borderRadius: 12,
                padding: '12px 16px',
                minWidth: 100,
              }}
              >
                <div style={{ color: '#c4b5fd', fontSize: 22, fontWeight: 800 }}>Lv.{player.reputation.level}</div>
                <div style={{ color: 'var(--text-dim)', fontSize: 10, marginTop: 2 }}>репутация</div>
                <div style={{ color: '#94a3b8', fontSize: 11, marginTop: 6 }}>
                  {player.reputation.xp} XP · 🔥 {player.reputation.streakDays ?? 0} дн.
                </div>
              </div>
            )}
          </div>
        )}
      />

      <div className="rs-panel" style={{ padding: 22, marginBottom: 20, display: 'flex', gap: 20, alignItems: 'center' }}>
        <div style={{ width: 88, height: 88, borderRadius: 16, overflow: 'hidden', background: 'var(--accent-solid)', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          {player.avatarUrl
            ? <img src={player.avatarUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            : <span style={{ fontSize: 36, color: 'var(--text)', fontWeight: 700 }}>{player.nickname[0].toUpperCase()}</span>
          }
        </div>
        <p className="rs-muted" style={{ margin: 0, fontSize: 13, lineHeight: 1.55 }}>
          Статистика ниже отражает обычные и рейтинговые игры на платформе.
        </p>
      </div>

      {/* Статистика */}
      {stats && (
        <div className="rs-panel" style={{ padding: 24, marginBottom: 20 }}>
          <h2 style={{ color: 'var(--text)', margin: '0 0 20px', fontSize: 16, fontWeight: 700 }}>📊 Статистика</h2>

          {/* Прогресс-бар побед */}
          <div style={{ marginBottom: 20 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6, fontSize: 13 }}>
              <span style={{ color: 'var(--text-soft)' }}>Процент побед</span>
              <span style={{ color: '#22c55e', fontWeight: 700 }}>{winRate}%</span>
            </div>
            <div style={{ background: 'var(--surface-inset)', borderRadius: 4, height: 8, overflow: 'hidden' }}>
              <div style={{ width: `${winRate}%`, height: '100%', background: 'linear-gradient(90deg, #22c55e, #16a34a)', borderRadius: 4, transition: 'width 0.5s' }} />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(90px, 1fr))', gap: 10 }}>
            {[
              { num: stats.matchesPlayed, label: 'Матчей', color: 'var(--text)' },
              { num: stats.wins, label: 'Побед', color: '#22c55e' },
              { num: stats.losses, label: 'Поражений', color: '#f44336' },
              { num: stats.draws, label: 'Ничьих', color: '#f59e0b' },
              { num: stats.goals, label: 'Голов', color: 'var(--link-bright)' },
              { num: stats.assists, label: 'Ассистов', color: '#a78bfa' },
              { num: stats.saves || 0, label: 'Сейвов', color: '#34d399' },
              { num: stats.yellowCards, label: 'ЖК', color: '#fbbf24' },
              { num: stats.redCards, label: 'КК', color: '#ef4444' },
            ].map(({ num, label, color }) => (
              <div key={label} style={{ background: 'var(--surface-inset)', borderRadius: 8, padding: '12px 8px', textAlign: 'center' }}>
                <div style={{ color, fontSize: 22, fontWeight: 700 }}>{num}</div>
                <div style={{ color: 'var(--text-dim)', fontSize: 11, marginTop: 2 }}>{label}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Ссылка на лидерборд */}
      <div style={{ textAlign: 'center' }}>
        <Link to="/leaderboard" className="rs-page-link">
          ← Вернуться к рейтингу
        </Link>
      </div>
    </div>
  );
}
