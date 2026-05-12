import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useAuthStore } from '../../store/auth.store';
import MatchCard from '../../components/MatchCard';
import api from '../../services/api';
import RsHero from '../../components/RsHero';

const STATUSES = [
  { value: '', label: 'Все статусы' },
  { value: 'OPEN', label: '🟢 Набор' },
  { value: 'IN_PROGRESS', label: '🟡 Идут' },
  { value: 'FINISHED', label: '⚫ Завершены' },
];

const FORMATS = [
  { value: '', label: 'Все форматы' },
  { value: 'FIVE_A_SIDE', label: '5×5' },
  { value: 'SIX_A_SIDE', label: '6×6' },
  { value: 'SEVEN_A_SIDE', label: '7×7' },
  { value: 'ELEVEN_A_SIDE', label: '11×11' },
];

const sel = {
  padding: '8px 14px', background: 'var(--surface)', border: '1px solid var(--border-default)',
  borderRadius: 8, color: 'var(--text)', fontSize: 13, outline: 'none', cursor: 'pointer',
};

export default function MatchesPage() {
  const { user } = useAuthStore();
  const [cityId, setCityId] = useState('');
  const [status, setStatus] = useState('');
  const [format, setFormat] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const { data: cities = [] } = useQuery({
    queryKey: ['cities'],
    queryFn: () => api.get('/cities').then(r => r.data),
  });

  const filters = { 
    cityId: cityId || undefined, 
    status: status || undefined, 
    format: format || undefined,
    search: searchQuery || undefined
  };

  const { data, fetchNextPage, hasNextPage, isFetchingNextPage, isLoading } = useInfiniteQuery({
    queryKey: ['matches', filters],
    queryFn: ({ pageParam }) => api.get('/matches', { params: { ...filters, cursor: pageParam, limit: 12 } }).then(r => r.data),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });

  const matches = data?.pages.flatMap(p => p.matches ?? []) ?? [];

  return (
    <div className="rs-page">

      <RsHero
        eyebrow="Игры"
        title="⚽ Матчи"
        subtitle="Найдите игру в своём городе: фильтры по статусу, формату и названию."
        right={
          user?.isOrganizer ? (
            <Link to="/matches/create" className="rs-btn-primary">
              + Создать матч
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
            placeholder="🔍 Поиск матчей по названию..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            style={{ ...sel, width: '100%' }}
            className="rs-input"
          />
        </div>
        
        <select style={{ ...sel }} className="rs-input" value={cityId} onChange={e => setCityId(e.target.value)}>
          <option value="">🏙️ Все города</option>
          {cities.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select style={{ ...sel }} className="rs-input" value={status} onChange={e => setStatus(e.target.value)}>
          {STATUSES.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>
        <select style={{ ...sel }} className="rs-input" value={format} onChange={e => setFormat(e.target.value)}>
          {FORMATS.map(f => <option key={f.value} value={f.value}>{f.label}</option>)}
        </select>
        {(cityId || status || format || searchQuery) && (
          <button onClick={() => { setCityId(''); setStatus(''); setFormat(''); setSearchQuery(''); }}
            className="rs-btn-muted"
            style={{ ...sel, background: 'transparent' }}>
            ✕ Сбросить
          </button>
        )}
      </div>

      {/* Загрузка */}
      {isLoading && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 14 }}>
          {[...Array(6)].map((_, i) => (
            <div key={i} style={{ background: 'var(--surface)', borderRadius: 14, height: 160, animation: 'pulse 1.5s infinite' }} />
          ))}
        </div>
      )}

      {/* Список */}
      {!isLoading && matches.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 14 }}>
          {matches.map(m => <MatchCard key={m.id} match={m} />)}
        </div>
      )}

      {/* Пусто */}
      {!isLoading && matches.length === 0 && (
        <div className="rs-panel rs-empty">
          <div style={{ fontSize: 64, marginBottom: 16 }}>⚽</div>
          <h2 style={{ color: 'var(--text)', margin: '0 0 8px' }}>Матчей не найдено</h2>
          <p style={{ color: 'var(--text-dim)', margin: '0 0 24px' }}>Попробуй изменить фильтры или создай свой матч</p>
          {user?.isOrganizer && (
            <Link to="/matches/create" className="rs-btn-primary">
              Создать матч
            </Link>
          )}
        </div>
      )}

      {/* Пагинация */}
      {hasNextPage && (
        <div style={{ textAlign: 'center', marginTop: 32 }}>
          <button onClick={() => fetchNextPage()} disabled={isFetchingNextPage}
            style={{ background: 'var(--surface)', border: '1px solid var(--border-default)', color: 'var(--text)', padding: '12px 32px', borderRadius: 10, fontSize: 14, fontWeight: 600, cursor: 'pointer' }}>
            {isFetchingNextPage ? 'Загрузка...' : 'Загрузить ещё'}
          </button>
        </div>
      )}
    </div>
  );
}
