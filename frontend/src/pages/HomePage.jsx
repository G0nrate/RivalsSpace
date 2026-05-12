import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '../store/auth.store';
import api from '../services/api';

export default function HomePage() {
  const { user } = useAuthStore();

  return (
    <div className="rs-page" style={{ minHeight: 'calc(100vh - 68px)', background: 'transparent', maxWidth: 1280 }}>
      {/* Hero — градиент как в разделе «Турниры» */}
      <div style={{
        padding: '20px 8px 24px',
        margin: '0 auto',
      }}>
        <div className="home-hero-card">
        {/* Декоративные элементы */}
        <div style={{
          position: 'absolute',
          left: '54%',
          top: '50%',
          transform: 'translate(-50%, -50%)',
          width: 620,
          height: 620,
          borderRadius: '50%',
          border: '1px solid rgba(118, 151, 228, 0.14)',
          boxShadow: 'inset 0 0 120px rgba(59,130,246,0.12)',
          pointerEvents: 'none',
        }} />
        <div style={{
          position: 'absolute',
          right: 70,
          top: 90,
          width: 220,
          height: 220,
          borderRadius: 20,
          border: '1px solid rgba(118, 151, 228, 0.25)',
          background: 'var(--home-decor-square)',
          transform: 'rotate(12deg)',
          boxShadow: 'var(--home-decor-shadow)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'var(--text)',
          fontSize: 76,
        }}>⚽</div>
        <div style={{
          position: 'absolute',
          inset: 0,
          background: 'radial-gradient(500px 220px at 20% 70%, rgba(34,197,94,0.12), transparent 70%)',
          pointerEvents: 'none',
        }} />

        <div style={{ position: 'relative', zIndex: 2, padding: '62px 56px 46px', maxWidth: 760 }}>
          <div className="home-hero-label">
            <span aria-hidden="true">⚽</span>
            <span>Футбольная платформа нового уровня</span>
          </div>
          <h1 className="home-hero-title">
            Твой путь в мир
            <br />
            футбольных матчей
          </h1>
          <p style={{ color: 'var(--muted)', fontSize: 20, maxWidth: 640, margin: '18px 0 34px', lineHeight: 1.55 }}>
            Играй с друзьями на реальных полях, вступай в команды, выигрывай турниры и поднимай свой рейтинг.
          </p>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <Link to="/matches" style={{
              background: 'linear-gradient(135deg, #3f75ef, #2666ff)',
              color: 'var(--on-primary)', padding: '13px 28px',
              borderRadius: 11, textDecoration: 'none', fontWeight: 800, fontSize: 15,
              border: '1px solid rgba(130, 161, 236, 0.5)',
              boxShadow: '0 12px 28px rgba(38, 102, 255, 0.32)',
            }}>
              Найти матч сейчас
            </Link>
            {!user && (
              <Link to="/login" style={{
                background: 'var(--surface-glass)',
                color: 'var(--text)',
                padding: '13px 26px',
                borderRadius: 11,
                textDecoration: 'none',
                fontWeight: 700,
                fontSize: 15,
                border: '1px solid var(--stroke)',
              }}>
                Продолжить без входа
              </Link>
            )}
          </div>
        </div>
        <div className="home-hero-stat-row" style={{
          padding: '18px 24px',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: 12,
          position: 'relative',
          zIndex: 2,
        }}>
          {[
            { n: '12 400+', t: 'игроков у нас', icon: '👤' },
            { n: '28 700+', t: 'матчей сыграно', icon: '⚽' },
            { n: '94 000 BYN', t: 'выплачено призовых', icon: '🏆' },
          ].map(item => (
            <div key={item.t} style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              padding: '6px 8px',
            }}>
              <span style={{ fontSize: 22 }}>{item.icon}</span>
              <div>
                <div style={{ color: 'var(--text)', fontSize: 'clamp(24px, 3.4vw, 34px)', fontWeight: 900, lineHeight: 1 }}>{item.n}</div>
                <div style={{ color: 'var(--muted)', fontSize: 13, textTransform: 'uppercase', letterSpacing: 1 }}>{item.t}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
      </div>

      {user && <HomeFeedTeaser />}

      {/* Фичи */}
      <div style={{ maxWidth: 1080, margin: '0 auto', padding: '56px 24px 40px' }}>
        <h2 style={{ color: 'var(--text)', textAlign: 'center', fontSize: 28, fontWeight: 800, marginBottom: 10 }}>
          Всё для футбола в одном месте
        </h2>
        <p style={{ color: 'var(--muted)', textAlign: 'center', fontSize: 15, marginBottom: 28 }}>
          От поиска матча до турнирной сетки и призовых выплат.
        </p>

        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
          gap: 16,
          marginBottom: 22,
        }}>
          {[
            { icon: '🏟️', title: 'Матчи', desc: 'Открытые и приватные матчи. Запись, взносы и live-статус.', link: '/matches' },
            { icon: '🏆', title: 'Турниры', desc: 'Командные турниры: регистрация, сетка, результаты.', link: '/tournaments' },
            { icon: '👥', title: 'Команды', desc: 'Создание состава, приглашения по ссылке и управление.', link: '/teams' },
            { icon: '📰', title: 'Лента', desc: 'Ближайшие игры организаторов и команд, на которых вы подписаны.', link: '/feed' },
          ].map(({ icon, title, desc, link }) => (
            <Link key={title} to={link} style={{ textDecoration: 'none' }}>
              <div style={{
                background: 'var(--home-feature-card)',
                border: '1px solid var(--stroke)',
                borderRadius: 14,
                padding: 18,
                minHeight: 144,
              }}>
                <div style={{ fontSize: 24, marginBottom: 10 }}>{icon}</div>
                <h3 style={{ color: 'var(--text)', margin: '0 0 8px', fontSize: 17, fontWeight: 700 }}>{title}</h3>
                <p style={{ color: 'var(--muted)', margin: 0, fontSize: 14, lineHeight: 1.5 }}>{desc}</p>
              </div>
            </Link>
          ))}
        </div>

        <div style={{
          background: 'var(--home-band)',
          border: '1px solid var(--stroke)',
          borderRadius: 16,
          padding: '22px 20px',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: 12,
        }}>
          {[
            { k: 'Средний матч', v: '90 мин', d: 'Полный футбольный формат' },
            { k: 'Подтверждение', v: '< 30 сек', d: 'Быстрый вход по приглашению' },
            { k: 'Активность', v: 'Ежедневно', d: 'Новые матчи и турниры' },
            { k: 'Города', v: '15+', d: 'Площадки по всей стране' },
          ].map((item) => (
            <div key={item.k} style={{ background: 'var(--home-inner-stat)', border: '1px solid var(--border-default)', borderRadius: 12, padding: '12px 14px' }}>
              <div style={{ color: 'var(--link-bright)', fontSize: 12, textTransform: 'uppercase', letterSpacing: 1 }}>{item.k}</div>
              <div style={{ color: 'var(--text)', fontSize: 24, fontWeight: 800, margin: '4px 0' }}>{item.v}</div>
              <div style={{ color: 'var(--muted)', fontSize: 13 }}>{item.d}</div>
            </div>
          ))}
        </div>
      </div>

      {/* CTA для незарегистрированных */}
      {!user && (
        <div style={{
          background: 'var(--home-cta)',
          border: '1px solid var(--stroke)',
          borderRadius: 18,
          maxWidth: 760,
          margin: '0 auto 68px',
          padding: '34px 32px',
          textAlign: 'center',
          boxShadow: '0 16px 38px rgba(6, 10, 22, 0.34)',
        }}>
          <h2 style={{ color: 'var(--text)', fontSize: 22, fontWeight: 700, margin: '0 0 12px' }}>
            Готов играть?
          </h2>
          <p style={{ color: 'var(--muted)', fontSize: 15, margin: '0 0 24px' }}>
            Зарегистрируйся за 30 секунд и собери свою команду уже сегодня.
          </p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
            <Link to="/login" style={{
              background: 'linear-gradient(135deg, #4778f3, #7c3aed)',
              color: 'var(--on-primary)', padding: '12px 26px',
              borderRadius: 10, textDecoration: 'none', fontWeight: 700, fontSize: 15,
              boxShadow: '0 12px 26px rgba(71, 120, 243, 0.28)',
            }}>
              Начать бесплатно
            </Link>
            <Link to="/matches" style={{
              background: 'var(--surface-glass)',
              color: 'var(--text)',
              border: '1px solid var(--stroke)',
              padding: '12px 22px',
              borderRadius: 10,
              textDecoration: 'none',
              fontWeight: 600,
              fontSize: 15,
            }}>
              Смотреть матчи
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

function HomeFeedTeaser() {
  const { data, isLoading } = useQuery({
    queryKey: ['social-feed'],
    queryFn: () => api.get('/social/feed').then((r) => r.data),
  });
  const items = (data?.items ?? []).slice(0, 4);

  return (
    <div style={{ maxWidth: 1080, margin: '0 auto', padding: '8px 24px 0' }}>
      <div className="rs-panel" style={{ padding: 22 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 14 }}>
          <div>
            <h2 className="rs-section-title" style={{ fontSize: 18 }}>Ваша лента</h2>
            <p style={{ color: 'var(--muted)', margin: '6px 0 0', fontSize: 13 }}>Матчи подписок — не пропустите игру</p>
          </div>
          <Link to="/feed" className="rs-btn-muted" style={{ fontSize: 13 }}>Открыть ленту →</Link>
        </div>
        {isLoading && <p style={{ color: 'var(--text-dim)', fontSize: 13 }}>Загрузка…</p>}
        {!isLoading && items.length === 0 && (
          <p style={{ color: 'var(--muted)', fontSize: 13, margin: 0 }}>
            Подпишитесь на организаторов или команды в карточках матчей — здесь появятся их ближайшие матчи.
          </p>
        )}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {items.map(({ match }) => (
            <Link key={match.id} to={`/matches/${match.id}`} style={{ textDecoration: 'none' }}>
              <div className="rs-panel-soft" style={{ padding: 14, display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center' }}>
                <div>
                  <div style={{ color: 'var(--text)', fontWeight: 700, fontSize: 14 }}>{match.title}</div>
                  <div style={{ color: 'var(--muted)', fontSize: 12, marginTop: 4 }}>
                    {new Date(match.dateTime).toLocaleString('ru-RU')}
                    {match.city?.name ? ` · ${match.city.name}` : ''}
                  </div>
                </div>
                <span style={{ fontSize: 11, fontWeight: 800, color: '#4ade80' }}>Открыть</span>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
