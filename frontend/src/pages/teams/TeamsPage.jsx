import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '../../store/auth.store';
import api from '../../services/api';
import RsHero from '../../components/RsHero';

export default function TeamsPage() {
  const { user } = useAuthStore();
  const [cityId, setCityId] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const { data: cities = [] } = useQuery({
    queryKey: ['cities'],
    queryFn: () => api.get('/cities').then(r => r.data),
  });

  const { data, isLoading } = useQuery({
    queryKey: ['teams', cityId, searchQuery],
    queryFn: () => api.get('/teams', { 
      params: { 
        cityId: cityId || undefined, 
        search: searchQuery || undefined,
        limit: 50 
      } 
    }).then(r => r.data),
  });

  const teams = data?.teams ?? [];

  return (
    <div className="rs-page" style={{ maxWidth: 980, color: 'var(--text)' }}>
      <RsHero
        eyebrow="Сообщество"
        title="👥 Команды"
        subtitle="Найдите соперника или соберите свой состав для матчей и турниров."
        right={
          user ? (
            <Link to="/teams/create" className="rs-btn-primary">
              + Создать команду
            </Link>
          ) : null
        }
      />

      {/* Фильтры */}
      <div className="rs-panel rs-filterbar" style={{ display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
        {/* Поиск по названию */}
        <div style={{ flex: 1, minWidth: '300px' }}>
          <input
            type="text"
            placeholder="🔍 Поиск команд по названию..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="rs-input"
            style={{ width: '100%' }}
          />
        </div>
        
        <select
          value={cityId}
          onChange={e => setCityId(e.target.value)}
          className="rs-input"
          style={{ minWidth: 220 }}
        >
          <option value="">🏙️ Все города</option>
          {cities.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>

      {isLoading && <p style={{ color: 'var(--text-dim)' }}>Загрузка...</p>}

      {!isLoading && teams.length === 0 && (
        <div className="rs-panel rs-empty">
          <div style={{ fontSize: 48, marginBottom: 16 }}>👥</div>
          <p style={{ color: 'var(--text-dim)', marginBottom: 20 }}>Команд пока нет</p>
          {user && (
            <Link to="/teams/create" className="rs-btn-primary">
              Создать первую команду
            </Link>
          )}
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 14 }}>
        {teams.map(team => (
          <Link key={team.id} to={`/teams/${team.id}`} style={{ textDecoration: 'none' }}>
            <div style={{
              background: 'var(--panel-deep-gradient)',
              border: '1px solid rgba(89, 111, 171, 0.35)', borderRadius: 14,
              padding: 18, transition: 'border-color 0.2s, transform 0.2s, box-shadow 0.2s',
            }}
              onMouseEnter={e => {
                e.currentTarget.style.borderColor = '#5a82e8';
                e.currentTarget.style.transform = 'translateY(-2px)';
                e.currentTarget.style.boxShadow = '0 10px 24px rgba(9, 13, 27, 0.35)';
              }}
              onMouseLeave={e => {
                e.currentTarget.style.borderColor = 'rgba(89, 111, 171, 0.35)';
                e.currentTarget.style.transform = 'none';
                e.currentTarget.style.boxShadow = 'none';
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 14 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                <div style={{
                  width: 44, height: 44, borderRadius: 10, background: 'var(--accent-solid)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: 20, flexShrink: 0,
                }}>
                  {team.logoUrl
                    ? <img src={team.logoUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 10 }} />
                    : '🛡️'
                  }
                </div>
                <div>
                  <div style={{ color: 'var(--text)', fontWeight: 700, fontSize: 15 }}>{team.name}</div>
                  <div style={{ color: '#9ba5ca', fontSize: 12 }}>{team.city?.name || '—'}</div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                <span style={{ background: 'rgba(17,24,46,0.88)', border: '1px solid rgba(89,111,171,0.34)', color: '#b7c3ea', borderRadius: 8, padding: '5px 8px', fontSize: 12 }}>
                  👥 {team._count?.members || 0} игроков
                </span>
                <span style={{ background: 'rgba(17,24,46,0.88)', border: '1px solid rgba(89,111,171,0.34)', color: '#7fb0ff', borderRadius: 8, padding: '5px 8px', fontSize: 12, fontWeight: 700 }}>
                  ⭐ {Math.round(team.rating || 0)}
                </span>
              </div>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
