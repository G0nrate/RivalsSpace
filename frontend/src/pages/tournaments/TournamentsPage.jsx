import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '../../store/auth.store';
import api from '../../services/api';
import RsHero from '../../components/RsHero';

const STATUS = {
  REGISTRATION: { label: 'Регистрация', color: '#22c55e', bg: '#22c55e22' },
  IN_PROGRESS: { label: 'Идёт', color: '#f59e0b', bg: '#f59e0b22' },
  FINISHED: { label: 'Завершён', color: 'var(--text-dim)', bg: '#88888822' },
  CANCELLED: { label: 'Отменён', color: '#f44336', bg: '#f4433622' },
};

const FORMAT_LABELS = {
  SINGLE_ELIMINATION: 'Олимпийская', ROUND_ROBIN: 'Лига', DOUBLE_ELIMINATION: 'Двойное выбывание',
};

const sel = {
  padding: '8px 14px', background: 'var(--surface)', border: '1px solid var(--border-default)',
  borderRadius: 8, color: 'var(--text)', fontSize: 13, outline: 'none',
};

export default function TournamentsPage() {
  const { user } = useAuthStore();
  const [cityId, setCityId] = useState('');
  const [status, setStatus] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const { data: cities = [] } = useQuery({
    queryKey: ['cities'],
    queryFn: () => api.get('/cities').then(r => r.data),
  });

  const { data, isLoading } = useQuery({
    queryKey: ['tournaments', cityId, status, searchQuery],
    queryFn: () => api.get('/tournaments', { 
      params: { 
        cityId: cityId || undefined, 
        status: status || undefined, 
        search: searchQuery || undefined,
        limit: 50 
      } 
    }).then(r => r.data),
  });

  const tournaments = data?.tournaments ?? [];

  return (
    <div className="rs-page">
      <RsHero
        eyebrow="Соревнования"
        title="🏆 Турниры"
        subtitle="Командные турниры в вашем городе: лига, олимпийская система и двойное выбывание."
        right={
          user?.isOrganizer ? (
            <Link to="/tournaments/create" className="rs-btn-primary" style={{ whiteSpace: 'nowrap' }}>
              + Создать турнир
            </Link>
          ) : null
        }
      />

      {/* Фильтры */}
      <div style={{
        display: 'flex',
        gap: '16px',
        flexWrap: 'wrap',
        padding: '20px',
        marginBottom: '24px',
        background: 'var(--card-hero-gradient)',
        borderRadius: '16px',
        border: '1px solid rgba(124, 58, 237, 0.3)',
        boxShadow: '0 8px 24px rgba(0, 0, 0, 0.2)'
      }}>
        {/* Поиск по названию */}
        <div style={{ flex: 1, minWidth: '300px' }}>
          <input
            type="text"
            placeholder="🔍 Поиск турниров по названию..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            style={{
              width: '100%',
              padding: '12px 18px',
              borderRadius: '10px',
              border: '1px solid rgba(124, 58, 237, 0.4)',
              background: 'var(--input-bg)',
              color: 'var(--text)',
              fontSize: '14px',
              outline: 'none',
              fontWeight: 600,
              transition: 'all 0.2s'
            }}
            onFocus={e => e.currentTarget.style.borderColor = '#a78bfa'}
            onBlur={e => e.currentTarget.style.borderColor = 'rgba(124, 58, 237, 0.4)'}
          />
        </div>
        
        <select 
          style={{
            padding: '12px 18px',
            borderRadius: '10px',
            border: '1px solid rgba(124, 58, 237, 0.4)',
            background: 'var(--input-bg)',
            color: 'var(--text)',
            fontSize: '14px',
            outline: 'none',
            minWidth: '200px',
            fontWeight: 600,
            transition: 'all 0.2s'
          }}
          value={cityId} 
          onChange={e => setCityId(e.target.value)}
          onFocus={e => e.currentTarget.style.borderColor = '#a78bfa'}
          onBlur={e => e.currentTarget.style.borderColor = 'rgba(124, 58, 237, 0.4)'}
        >
          <option value="">🏙️ Все города</option>
          {cities.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select 
          style={{
            padding: '12px 18px',
            borderRadius: '10px',
            border: '1px solid rgba(124, 58, 237, 0.4)',
            background: 'var(--input-bg)',
            color: 'var(--text)',
            fontSize: '14px',
            outline: 'none',
            minWidth: '200px',
            fontWeight: 600,
            transition: 'all 0.2s'
          }}
          value={status} 
          onChange={e => setStatus(e.target.value)}
          onFocus={e => e.currentTarget.style.borderColor = '#a78bfa'}
          onBlur={e => e.currentTarget.style.borderColor = 'rgba(124, 58, 237, 0.4)'}
        >
          <option value="">📊 Все статусы</option>
          <option value="REGISTRATION">✅ Регистрация</option>
          <option value="IN_PROGRESS">⚡ Идут</option>
          <option value="FINISHED">🏁 Завершены</option>
        </select>
      </div>

      {isLoading && <p style={{ color: 'var(--text-dim)' }}>Загрузка...</p>}

      {!isLoading && tournaments.length === 0 && (
        <div style={{
          textAlign: 'center', 
          padding: '80px 32px',
          background: 'var(--card-hero-gradient)', 
          borderRadius: 20,
          border: '2px dashed rgba(124, 58, 237, 0.4)',
          boxShadow: '0 16px 40px rgba(0, 0, 0, 0.3)',
          position: 'relative',
          overflow: 'hidden'
        }}>
          {/* Декоративные элементы */}
          <div style={{
            position: 'absolute',
            top: -60,
            right: -60,
            width: 120,
            height: 120,
            borderRadius: '50%',
            background: 'radial-gradient(circle, rgba(124, 58, 237, 0.15) 0%, transparent 70%)',
            zIndex: 0
          }} />
          <div style={{
            position: 'absolute',
            bottom: -40,
            left: -40,
            width: 100,
            height: 100,
            borderRadius: '50%',
            background: 'radial-gradient(circle, rgba(59, 130, 246, 0.15) 0%, transparent 70%)',
            zIndex: 0
          }} />
          
          <div style={{ 
            fontSize: 72, 
            marginBottom: 24,
            background: 'linear-gradient(135deg, #7c3aed, #5b21b6)',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            display: 'inline-block',
            zIndex: 1,
            position: 'relative'
          }}>🏆</div>
          
          <h2 style={{ 
            color: 'var(--text)', 
            fontSize: 24, 
            fontWeight: 800,
            margin: '0 0 12px',
            zIndex: 1,
            position: 'relative'
          }}>
            Турниров не найдено
          </h2>
          
          <p style={{ 
            color: 'var(--text-soft)', 
            fontSize: 16, 
            maxWidth: 400,
            margin: '0 auto 20px',
            lineHeight: 1.5,
            zIndex: 1,
            position: 'relative'
          }}>
            Пока нет активных турниров по выбранным фильтрам
          </p>
          
          <p style={{ 
            color: 'var(--text-dim)', 
            fontSize: 14, 
            maxWidth: 400,
            margin: '0 auto 32px',
            lineHeight: 1.4,
            zIndex: 1,
            position: 'relative'
          }}>
            Будьте первым организатором и создайте свой турнир!
          </p>
          
          {user?.isOrganizer && (
            <Link 
              to="/tournaments/create" 
              style={{
                background: 'linear-gradient(135deg, #7c3aed, #5b21b6)',
                color: 'var(--on-primary)',
                textDecoration: 'none',
                border: 'none',
                borderRadius: 12,
                padding: '14px 28px',
                fontWeight: 800,
                fontSize: 15,
                boxShadow: '0 12px 28px rgba(124, 58, 237, 0.3)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '10px',
                transition: 'all 0.3s ease',
                zIndex: 1,
                position: 'relative'
              }}
              onMouseEnter={e => {
                e.currentTarget.style.transform = 'translateY(-2px)';
                e.currentTarget.style.boxShadow = '0 16px 32px rgba(124, 58, 237, 0.4)';
              }}
              onMouseLeave={e => {
                e.currentTarget.style.transform = 'none';
                e.currentTarget.style.boxShadow = '0 12px 28px rgba(124, 58, 237, 0.3)';
              }}
            >
              <span style={{ fontSize: 18 }}>+</span>
              Создать турнир
            </Link>
          )}
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 16 }}>
        {tournaments.map(t => {
          const st = STATUS[t.status] || STATUS.REGISTRATION;
          const registered = t._count?.participants ?? 0;
          const fillPct = Math.min(100, Math.round((registered / t.teamCount) * 100));
          const startDate = t.startDate ? new Date(t.startDate).toLocaleDateString('ru-RU', { day: '2-digit', month: 'short' }) : '—';
          const isRegistration = t.status === 'REGISTRATION';
          const isInProgress = t.status === 'IN_PROGRESS';
          const isFinished = t.status === 'FINISHED';

          return (
            <Link key={t.id} to={`/tournaments/${t.id}`} style={{ textDecoration: 'none' }}>
              <div style={{
                background: isRegistration ? 'var(--card-hero-gradient)' :
                         isInProgress ? 'var(--card-hero-gradient-alt)' :
                         'var(--card-hero-gradient-soft)',
                border: isRegistration ? '1px solid rgba(124, 58, 237, 0.4)' : 
                        isInProgress ? '1px solid rgba(245, 158, 11, 0.4)' : 
                        '1px solid rgba(107, 114, 128, 0.4)',
                borderRadius: 16,
                padding: 20,
                display: 'flex',
                flexDirection: 'column',
                gap: 14,
                transition: 'all 0.3s ease',
                position: 'relative',
                overflow: 'hidden'
              }}
                onMouseEnter={e => {
                  e.currentTarget.style.transform = 'translateY(-4px)';
                  e.currentTarget.style.boxShadow = isRegistration ? '0 16px 32px rgba(124, 58, 237, 0.2)' : 
                                                   isInProgress ? '0 16px 32px rgba(245, 158, 11, 0.2)' : 
                                                   '0 16px 32px rgba(0, 0, 0, 0.3)';
                }}
                onMouseLeave={e => {
                  e.currentTarget.style.transform = 'none';
                  e.currentTarget.style.boxShadow = 'none';
                }}
              >
                {/* Декоративный элемент в углу */}
                <div style={{
                  position: 'absolute',
                  top: 0,
                  right: 0,
                  width: 0,
                  height: 0,
                  borderStyle: 'solid',
                  borderWidth: '0 40px 40px 0',
                  borderColor: 'transparent ' + 
                    (isRegistration ? 'rgba(124, 58, 237, 0.2)' : 
                     isInProgress ? 'rgba(245, 158, 11, 0.2)' : 
                     'rgba(107, 114, 128, 0.2)') + ' transparent transparent',
                  zIndex: 1
                }} />
                
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 14, zIndex: 2 }}>
                  <div style={{ flex: 1 }}>
                    <h3 style={{ 
                      color: 'var(--text)', 
                      margin: '0 0 6px', 
                      fontSize: 16, 
                      fontWeight: 800,
                      lineHeight: 1.3
                    }}>
                      {t.name}
                    </h3>
                    
                    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', fontSize: 12, color: 'var(--text-soft)' }}>
                      <span style={{ 
                        display: 'flex', 
                        alignItems: 'center', 
                        gap: '4px',
                        background: 'rgba(124, 58, 237, 0.1)',
                        padding: '4px 8px',
                        borderRadius: '6px',
                        border: '1px solid rgba(124, 58, 237, 0.2)'
                      }}>
                        <span style={{ fontSize: 12 }}>📅</span>
                        {startDate}
                      </span>
                      <span style={{ 
                        display: 'flex', 
                        alignItems: 'center', 
                        gap: '4px',
                        background: 'rgba(59, 130, 246, 0.1)',
                        padding: '4px 8px',
                        borderRadius: '6px',
                        border: '1px solid rgba(59, 130, 246, 0.2)'
                      }}>
                        <span style={{ fontSize: 12 }}>🏆</span>
                        {FORMAT_LABELS[t.tournamentFormat] || t.tournamentFormat}
                      </span>
                      {t.city && (
                        <span style={{ 
                          display: 'flex', 
                          alignItems: 'center', 
                          gap: '4px',
                          background: 'rgba(34, 197, 94, 0.1)',
                          padding: '4px 8px',
                          borderRadius: '6px',
                          border: '1px solid rgba(34, 197, 94, 0.2)'
                        }}>
                          <span style={{ fontSize: 12 }}>📍</span>
                          {t.city.name}
                        </span>
                      )}
                    </div>
                  </div>
                  
                  <span style={{ 
                    background: st.bg, 
                    color: st.color, 
                    fontSize: 11, 
                    padding: '6px 12px', 
                    borderRadius: 8, 
                    fontWeight: 800, 
                    flexShrink: 0,
                    textTransform: 'uppercase',
                    letterSpacing: '0.5px',
                    border: `1px solid ${st.color}40`,
                    zIndex: 2
                  }}>
                    {st.label}
                  </span>
                </div>

                <div style={{ 
                  display: 'flex', 
                  justifyContent: 'space-between', 
                  alignItems: 'center',
                  fontSize: 13, 
                  flexWrap: 'wrap', 
                  gap: 12,
                  zIndex: 2
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ 
                      color: t.entryFee > 0 ? '#f59e0b' : '#22c55e', 
                      fontWeight: 700,
                      fontSize: 14,
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px'
                    }}>
                      {t.entryFee > 0 ? (
                        <>
                          <span style={{ fontSize: 16 }}>💰</span>
                          {t.entryFee} BYN
                        </>
                      ) : (
                        <>
                          <span style={{ fontSize: 16 }}>🆓</span>
                          Бесплатно
                        </>
                      )}
                    </span>
                    {t.prizePool > 0 && (
                      <span style={{ 
                        color: '#a78bfa', 
                        fontSize: 13,
                        fontWeight: 700,
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        background: 'rgba(124, 58, 237, 0.1)',
                        padding: '6px 10px',
                        borderRadius: '8px',
                        border: '1px solid rgba(124, 58, 237, 0.3)'
                      }}>
                        <span style={{ fontSize: 14 }}>🏆</span>
                        {t.prizePool} BYN
                      </span>
                    )}
                  </div>
                  
                  <div style={{ 
                    display: 'flex', 
                    alignItems: 'center', 
                    gap: '8px',
                    fontSize: 12,
                    color: 'var(--text-soft)'
                  }}>
                    <span style={{ fontSize: 14 }}>👥</span>
                    <span style={{ fontWeight: 600 }}>{registered}/{t.teamCount}</span>
                  </div>
                </div>

                {/* Прогресс команд */}
                <div style={{ zIndex: 2 }}>
                  <div style={{ 
                    display: 'flex', 
                    justifyContent: 'space-between', 
                    fontSize: 12, 
                    color: 'var(--text-dim)', 
                    marginBottom: 6 
                  }}>
                    <span>Заполнение команд</span>
                    <span style={{ fontWeight: 600, color: 'var(--muted)' }}>{Math.round(fillPct)}%</span>
                  </div>
                  <div style={{ 
                    background: 'var(--surface-inset)', 
                    borderRadius: 6, 
                    height: 6, 
                    overflow: 'hidden',
                    border: '1px solid rgba(124, 58, 237, 0.2)'
                  }}>
                    <div style={{ 
                      width: `${fillPct}%`, 
                      height: '100%', 
                      background: isRegistration ? 'linear-gradient(90deg, #7c3aed, #5b21b6)' : 
                               isInProgress ? 'linear-gradient(90deg, #f59e0b, #d97706)' : 
                               'linear-gradient(90deg, #6b7280, #4b5563)',
                      borderRadius: 6,
                      transition: 'width 0.5s ease'
                    }} />
                  </div>
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
