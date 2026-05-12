import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '../store/auth.store';
import { useTheme } from '../context/ThemeContext';
import api from '../services/api';

export default function Header() {
  const { theme, toggleTheme } = useTheme();
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();
  const location = useLocation();

  const { data: notifications = [] } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => api.get('/notifications').then(r => r.data),
    enabled: !!user,
    refetchInterval: 30000,
  });
  const unreadCount = notifications.filter(n => !n.isRead).length;

  const handleLogout = () => { logout(); navigate('/login'); };
  const isActive = (path) => location.pathname === path || location.pathname.startsWith(path + '/');

  return (
    <header style={{
      background: 'var(--header-bg)',
      backdropFilter: 'blur(20px)',
      WebkitBackdropFilter: 'blur(20px)',
      borderBottom: '1px solid var(--header-border)',
      boxShadow: 'var(--header-shadow)',
      padding: '0 28px',
      height: 64,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      position: 'sticky',
      top: 0,
      zIndex: 110,
    }}>

      {/* Логотип */}
      <Link to="/" style={{ textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
        <div style={{
          width: 34,
          height: 34,
          borderRadius: 9,
          background: 'linear-gradient(135deg, #4778f3 0%, #7c3aed 100%)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 16,
          boxShadow: '0 0 16px rgba(71,120,243,0.5), 0 4px 12px rgba(0,0,0,0.3)',
          flexShrink: 0,
        }}>⚽</div>
        <span style={{ color: 'var(--header-text-strong)', fontWeight: 800, fontSize: 16, letterSpacing: 0.3, whiteSpace: 'nowrap' }}>
          Rivals<span style={{ background: 'linear-gradient(90deg, #79a7ff, #a78bfa)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>Space</span>
        </span>
      </Link>

      {/* Навигация */}
      <nav style={{
        display: 'flex',
        gap: 2,
        alignItems: 'center',
        background: 'var(--header-nav-bg)',
        border: '1px solid var(--header-nav-border)',
        borderRadius: 12,
        padding: '4px',
      }}>
        <NavLink to="/matches" active={isActive('/matches')}>Матчи</NavLink>
        <NavLink to="/tournaments" active={isActive('/tournaments')}>Турниры</NavLink>
        <NavLink to="/teams" active={isActive('/teams')}>Команды</NavLink>
        <NavLink to="/venues" active={isActive('/venues')}>Площадки</NavLink>
        <NavLink to="/leaderboard" active={isActive('/leaderboard')}>Рейтинг</NavLink>
        {user && (
          <NavLink to="/feed" active={isActive('/feed')}>Лента</NavLink>
        )}
        {user?.isOrganizer && (
          <NavLink to="/matches/create" active={isActive('/matches/create')} accent>
            <span style={{ marginRight: 4, fontSize: 12 }}>＋</span>Матч
          </NavLink>
        )}
        {user?.isAdmin && <NavLink to="/admin" active={isActive('/admin')} admin>Админ</NavLink>}
      </nav>

      {/* Правая часть */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
        <button
          type="button"
          className="app-theme-toggle"
          title={theme === 'dark' ? 'Светлая тема' : 'Тёмная тема'}
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему'}
        >
          {theme === 'dark' ? '☀️' : '🌙'}
        </button>
        {user ? (
          <>
            {/* Уведомления */}
            <Link to="/notifications" style={{
              position: 'relative',
              textDecoration: 'none',
              background: 'var(--header-chip-bg)',
              border: '1px solid var(--header-chip-border)',
              borderRadius: 10,
              width: 36,
              height: 36,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 15,
              transition: 'background 0.15s',
            }}>
              🔔
              {unreadCount > 0 && (
                <span style={{
                  position: 'absolute',
                  top: -3,
                  right: -3,
                  background: 'linear-gradient(135deg, #ff5f6d, #f44336)',
                  color: '#fff',
                  fontSize: 9,
                  width: 16,
                  height: 16,
                  borderRadius: '50%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 800,
                  boxShadow: '0 0 8px rgba(244,67,54,0.6)',
                  border: '1.5px solid var(--header-badge-border)',
                }}>
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </Link>

            {/* Баланс: доступные средства; заморозка — только в подсказке (freezeBalance уже вычитает из balance на сервере) */}
            <Link
              to="/profile"
              title={
                (Number(user.frozenBalance) || 0) > 0
                  ? `Доступно: ${(Number(user.balance) || 0).toFixed(2)} BYN · заморожено под матчи/турниры: ${(Number(user.frozenBalance) || 0).toFixed(2)} BYN`
                  : `Доступно: ${(Number(user.balance) || 0).toFixed(2)} BYN`
              }
              style={{
              textDecoration: 'none',
              background: 'var(--header-balance-bg)',
              border: '1px solid var(--header-balance-border)',
              borderRadius: 10,
              padding: '0 12px',
              height: 36,
              display: 'flex',
              alignItems: 'center',
              gap: 5,
            }}>
              <span style={{ color: 'var(--header-balance-text)', fontSize: 13, fontWeight: 800, letterSpacing: 0.3 }}>
                {(Number(user.balance) || 0).toFixed(2)}
              </span>
              <span style={{ color: 'var(--header-balance-label)', fontSize: 11, fontWeight: 600 }}>BYN</span>
            </Link>

            {/* Профиль */}
            <Link to="/profile" style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              textDecoration: 'none',
              background: 'var(--header-chip-bg)',
              border: '1px solid var(--header-chip-border)',
              borderRadius: 10,
              padding: '4px 10px 4px 4px',
              height: 36,
            }}>
              <div style={{
                width: 28,
                height: 28,
                borderRadius: 7,
                overflow: 'hidden',
                background: 'linear-gradient(135deg, #4778f3, #7c3aed)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                boxShadow: '0 0 10px rgba(71,120,243,0.4)',
              }}>
                {user.avatarUrl
                  ? <img src={user.avatarUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  : <span style={{ color: '#fff', fontSize: 12, fontWeight: 700 }}>{(user.nickname || '?')[0].toUpperCase()}</span>
                }
              </div>
              <span style={{ color: 'var(--header-profile-text)', fontSize: 13, fontWeight: 600, maxWidth: 100, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {user.nickname}
              </span>
              {user.isAdmin && (
                <span style={{
                  background: 'linear-gradient(135deg, #7c3aed, #5b21b6)',
                  color: '#e9d5ff',
                  fontSize: 9,
                  padding: '2px 6px',
                  borderRadius: 5,
                  fontWeight: 700,
                  letterSpacing: 0.5,
                  boxShadow: '0 0 8px rgba(124,58,237,0.4)',
                }}>ADMIN</span>
              )}
              {user.isOrganizer && !user.isAdmin && (
                <span style={{
                  background: 'linear-gradient(135deg, #2b5ed6, #1d4ed8)',
                  color: '#bfdbfe',
                  fontSize: 9,
                  padding: '2px 6px',
                  borderRadius: 5,
                  fontWeight: 700,
                  letterSpacing: 0.5,
                }}>ORG</span>
              )}
            </Link>

            {/* Выход */}
            <button
              onClick={handleLogout}
              title="Выйти"
              style={{
                background: 'var(--header-chip-bg)',
                border: '1px solid var(--header-chip-border)',
                color: 'var(--header-logout)',
                width: 36,
                height: 36,
                borderRadius: 10,
                cursor: 'pointer',
                fontSize: 15,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                transition: 'all 0.15s',
                flexShrink: 0,
              }}
              onMouseEnter={e => { e.currentTarget.style.background = 'rgba(244,67,54,0.1)'; e.currentTarget.style.borderColor = 'rgba(244,67,54,0.3)'; e.currentTarget.style.color = '#f87171'; }}
              onMouseLeave={e => { e.currentTarget.style.background = 'var(--header-chip-bg)'; e.currentTarget.style.borderColor = 'var(--header-chip-border)'; e.currentTarget.style.color = 'var(--header-logout)'; }}
            >↩</button>
          </>
        ) : (
          <Link to="/login" style={{
            background: 'linear-gradient(135deg, #4778f3, #7c3aed)',
            color: '#fff',
            padding: '0 20px',
            height: 36,
            borderRadius: 10,
            textDecoration: 'none',
            fontSize: 13,
            fontWeight: 700,
            display: 'flex',
            alignItems: 'center',
            boxShadow: '0 4px 16px rgba(71,120,243,0.4)',
            letterSpacing: 0.3,
          }}>
            Войти
          </Link>
        )}
      </div>
    </header>
  );
}

function NavLink({ to, active, children, accent, admin }) {
  return (
    <Link to={to} style={{
      textDecoration: 'none',
      padding: '6px 13px',
      borderRadius: 8,
      fontSize: 13,
      fontWeight: active ? 600 : 500,
      whiteSpace: 'nowrap',
      display: 'flex',
      alignItems: 'center',
      transition: 'all 0.15s',
      background: active
        ? 'linear-gradient(135deg, rgba(71,120,243,0.25), rgba(124,58,237,0.18))'
        : admin
          ? 'rgba(124,58,237,0.1)'
          : accent
            ? 'rgba(71,120,243,0.1)'
            : 'transparent',
      border: active
        ? '1px solid rgba(110,168,255,0.35)'
        : admin
          ? '1px solid rgba(124,58,237,0.3)'
          : accent
            ? '1px solid rgba(110,168,255,0.25)'
            : '1px solid transparent',
      color: active
        ? 'var(--header-link-active)'
        : admin
          ? '#c4b5fd'
          : accent
            ? '#93b8ff'
            : 'var(--header-muted)',
      boxShadow: active ? '0 0 12px rgba(71,120,243,0.15)' : 'none',
    }}>
      {children}
    </Link>
  );
}
