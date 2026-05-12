import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import api from '../services/api';
import RsHero from '../components/RsHero';

export default function FeedPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['social-feed'],
    queryFn: () => api.get('/social/feed').then((r) => r.data),
  });

  const items = data?.items ?? [];

  return (
    <div className="rs-page">
      <RsHero
        eyebrow="Подписки"
        title="Лента"
        subtitle="Матчи организаторов и команд, на которые вы подписаны."
        right={<Link to="/" className="rs-btn-muted">← На главную</Link>}
      />

      <div className="rs-panel" style={{ padding: 20 }}>
        <p className="rs-muted" style={{ fontSize: 13, marginBottom: 16 }}>
          Подпишитесь на организаторов или команды в карточках матчей и команд — здесь появятся их ближайшие игры.
        </p>
        {isLoading && <p className="rs-muted">Загрузка…</p>}
        {!isLoading && items.length === 0 && (
          <div className="rs-empty">
            <div style={{ fontSize: 48, marginBottom: 12 }}>📭</div>
            <p className="rs-muted">Пока пусто. Добавьте подписки или загляните в раздел матчей.</p>
            <Link to="/matches" className="rs-btn-primary" style={{ display: 'inline-block', marginTop: 16 }}>Матчи</Link>
          </div>
        )}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {items.map(({ match }) => (
            <Link key={match.id} to={`/matches/${match.id}`} style={{ textDecoration: 'none' }}>
              <div className="rs-panel-soft" style={{
                padding: 16,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 12,
                transition: 'border-color 0.2s, transform 0.15s',
              }}>
                <div>
                  <div style={{ color: 'var(--text)', fontWeight: 700, fontSize: 15 }}>{match.title}</div>
                  <div className="rs-muted" style={{ fontSize: 12, marginTop: 4 }}>
                    {new Date(match.dateTime).toLocaleString('ru-RU')}
                    {match.city?.name ? ` · ${match.city.name}` : ''}
                    {' · '}{match.organizer?.nickname}
                  </div>
                </div>
                <span style={{
                  fontSize: 11,
                  fontWeight: 800,
                  padding: '4px 10px',
                  borderRadius: 8,
                  background: match.status === 'IN_PROGRESS' ? 'rgba(245,158,11,0.2)' : 'rgba(34,197,94,0.15)',
                  color: match.status === 'IN_PROGRESS' ? '#fbbf24' : '#4ade80',
                }}>
                  {match.status === 'IN_PROGRESS' ? 'LIVE' : 'Набор'}
                </span>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
