import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import api from '../services/api';
import RsHero from '../components/RsHero';

const s = {
  card: { background: 'var(--surface)', border: '1px solid var(--border-muted)', borderRadius: 12, padding: 20, marginBottom: 20 },
  tab: (active) => ({
    padding: '8px 20px', border: 'none', borderRadius: 8, cursor: 'pointer',
    fontWeight: 600, fontSize: 14,
    background: active ? 'var(--accent-solid)' : 'var(--surface-inset)',
    color: active ? 'var(--text)' : 'var(--text-dim)',
  }),
  select: {
    padding: '8px 12px', background: 'var(--surface-inset)', border: '1px solid var(--border-default)',
    borderRadius: 8, color: 'var(--text)', fontSize: 13, outline: 'none',
  },
};

const POSITIONS = [
  { value: '', label: 'Все позиции' },
  { value: 'GOALKEEPER', label: '🧤 Вратарь' },
  { value: 'DEFENDER', label: '🛡️ Защитник' },
  { value: 'MIDFIELDER', label: '⚙️ Полузащитник' },
  { value: 'FORWARD', label: '⚽ Нападающий' },
];

export default function LeaderboardPage() {
  const [tab, setTab] = useState('players');
  const [cityId, setCityId] = useState('');
  const [position, setPosition] = useState('');

  const { data: cities = [] } = useQuery({
    queryKey: ['cities'],
    queryFn: () => api.get('/cities').then(r => r.data),
  });

  const { data: players = [], isLoading: playersLoading } = useQuery({
    queryKey: ['leaderboard-players', cityId, position],
    queryFn: () => api.get('/leaderboard/players', { params: { cityId: cityId || undefined, position: position || undefined } }).then(r => r.data),
    enabled: tab === 'players',
  });

  const { data: teams = [], isLoading: teamsLoading } = useQuery({
    queryKey: ['leaderboard-teams', cityId],
    queryFn: () => api.get('/leaderboard/teams', { params: { cityId: cityId || undefined } }).then(r => r.data),
    enabled: tab === 'teams',
  });

  return (
    <div className="rs-page" style={{ maxWidth: 960, color: 'var(--text)' }}>
      <RsHero
        eyebrow="Соревнование"
        title="🏆 Рейтинг"
        subtitle="Игроки и команды по активности и результатам."
      />

      {/* Вкладки + фильтры */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 20, flexWrap: 'wrap', alignItems: 'center' }}>
        <button style={s.tab(tab === 'players')} onClick={() => setTab('players')}>Игроки</button>
        <button style={s.tab(tab === 'teams')} onClick={() => setTab('teams')}>Команды</button>
        <div style={{ flex: 1 }} />
        <select style={s.select} value={cityId} onChange={e => setCityId(e.target.value)}>
          <option value="">Все города</option>
          {cities.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        {tab === 'players' && (
          <select style={s.select} value={position} onChange={e => setPosition(e.target.value)}>
            {POSITIONS.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
          </select>
        )}
      </div>

      {/* Игроки */}
      {tab === 'players' && (
        <div style={s.card}>
          {playersLoading ? <p style={{ color: 'var(--text-dim)' }}>Загрузка...</p> : (
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ borderBottom: '2px solid var(--border-default)' }}>
                  <th style={{ color: 'var(--text-dim)', fontSize: 12, padding: '8px 12px', textAlign: 'left' }}>#</th>
                  <th style={{ color: 'var(--text-dim)', fontSize: 12, padding: '8px 12px', textAlign: 'left' }}>Игрок</th>
                  <th style={{ color: 'var(--text-dim)', fontSize: 12, padding: '8px 12px', textAlign: 'center' }}>ELO</th>
                  <th style={{ color: 'var(--text-dim)', fontSize: 12, padding: '8px 12px', textAlign: 'center' }}>Матчей</th>
                  <th style={{ color: 'var(--text-dim)', fontSize: 12, padding: '8px 12px', textAlign: 'center' }}>Голов</th>
                  <th style={{ color: 'var(--text-dim)', fontSize: 12, padding: '8px 12px', textAlign: 'left' }}>Город</th>
                </tr>
              </thead>
              <tbody>
                {players.map((p, i) => (
                  <tr key={p.id} style={{ borderBottom: '1px solid var(--border-muted)' }}>
                    <td style={{ padding: '10px 12px', color: i < 3 ? ['#ffd700', '#c0c0c0', '#cd7f32'][i] : 'var(--text-dim)', fontWeight: 700 }}>
                      {i < 3 ? ['🥇', '🥈', '🥉'][i] : i + 1}
                    </td>
                    <td style={{ padding: '10px 12px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div style={{ width: 32, height: 32, borderRadius: '50%', overflow: 'hidden', background: 'var(--accent-solid)', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          {p.avatarUrl
                            ? <img src={p.avatarUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                            : <span style={{ color: 'var(--text)', fontSize: 13, fontWeight: 700 }}>{p.nickname[0].toUpperCase()}</span>
                          }
                        </div>
                        <div>
                          <Link to={`/players/${p.id}`} style={{ color: 'var(--text)', textDecoration: 'none', fontWeight: 600, fontSize: 14 }}>{p.nickname}</Link>
                          {p.position && <div style={{ color: 'var(--text-dim)', fontSize: 11 }}>{p.position}</div>}
                        </div>
                      </div>
                    </td>
                    <td style={{ padding: '10px 12px', textAlign: 'center', color: 'var(--link-bright)', fontWeight: 700 }}>{Math.round(p.rating)}</td>
                    <td style={{ padding: '10px 12px', textAlign: 'center', color: 'var(--text-soft)' }}>{p.playerStats?.matchesPlayed || 0}</td>
                    <td style={{ padding: '10px 12px', textAlign: 'center', color: 'var(--text-soft)' }}>{p.playerStats?.goals || 0}</td>
                    <td style={{ padding: '10px 12px', color: 'var(--text-dim)', fontSize: 13 }}>{p.city?.name || '—'}</td>
                  </tr>
                ))}
                {players.length === 0 && (
                  <tr><td colSpan={6} style={{ padding: 24, textAlign: 'center', color: 'var(--text-dim)' }}>Нет данных</td></tr>
                )}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Команды */}
      {tab === 'teams' && (
        <div style={s.card}>
          {teamsLoading ? <p style={{ color: 'var(--text-dim)' }}>Загрузка...</p> : (
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ borderBottom: '2px solid var(--border-default)' }}>
                  <th style={{ color: 'var(--text-dim)', fontSize: 12, padding: '8px 12px', textAlign: 'left' }}>#</th>
                  <th style={{ color: 'var(--text-dim)', fontSize: 12, padding: '8px 12px', textAlign: 'left' }}>Команда</th>
                  <th style={{ color: 'var(--text-dim)', fontSize: 12, padding: '8px 12px', textAlign: 'center' }}>Рейтинг</th>
                  <th style={{ color: 'var(--text-dim)', fontSize: 12, padding: '8px 12px', textAlign: 'center' }}>Игроков</th>
                  <th style={{ color: 'var(--text-dim)', fontSize: 12, padding: '8px 12px', textAlign: 'left' }}>Город</th>
                </tr>
              </thead>
              <tbody>
                {teams.map((t, i) => (
                  <tr key={t.id} style={{ borderBottom: '1px solid var(--border-muted)' }}>
                    <td style={{ padding: '10px 12px', color: i < 3 ? ['#ffd700', '#c0c0c0', '#cd7f32'][i] : 'var(--text-dim)', fontWeight: 700 }}>
                      {i < 3 ? ['🥇', '🥈', '🥉'][i] : i + 1}
                    </td>
                    <td style={{ padding: '10px 12px' }}>
                      <Link to={`/teams/${t.id}`} style={{ color: 'var(--text)', textDecoration: 'none', fontWeight: 600, fontSize: 14 }}>{t.name}</Link>
                      <div style={{ color: 'var(--text-dim)', fontSize: 11 }}>Капитан: {t.captain?.nickname}</div>
                    </td>
                    <td style={{ padding: '10px 12px', textAlign: 'center', color: 'var(--link-bright)', fontWeight: 700 }}>{Math.round(t.rating)}</td>
                    <td style={{ padding: '10px 12px', textAlign: 'center', color: 'var(--text-soft)' }}>{t._count?.members || 0}</td>
                    <td style={{ padding: '10px 12px', color: 'var(--text-dim)', fontSize: 13 }}>{t.city?.name || '—'}</td>
                  </tr>
                ))}
                {teams.length === 0 && (
                  <tr><td colSpan={5} style={{ padding: 24, textAlign: 'center', color: 'var(--text-dim)' }}>Нет данных</td></tr>
                )}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
