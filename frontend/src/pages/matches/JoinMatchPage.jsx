import { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useAuthStore } from '../../store/auth.store';
import api from '../../services/api';
import { refreshSessionUser } from '../../services/refreshSessionUser';
import RsHero from '../../components/RsHero';

/**
 * Страница входа по ссылке-приглашению на матч.
 * Если не авторизован — показывает кнопку входа с сохранением инвайта.
 * Если авторизован — автоматически записывает на матч.
 */
export default function JoinMatchPage() {
  const { inviteCode } = useParams();
  const { user } = useAuthStore();
  const navigate = useNavigate();
  const [status, setStatus] = useState('loading'); // loading | joining | success | error | auth_required
  const [match, setMatch] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    // Сохраняем инвайт-код в sessionStorage для использования после логина
    sessionStorage.setItem('pendingInviteCode', inviteCode);

    // Загружаем информацию о матче по инвайт-коду
    api.get('/matches', { params: { inviteCode } })
      .then(res => {
        const matches = res.data.matches ?? [];
        if (matches.length > 0) {
          setMatch(matches[0]);
          setStatus(user ? 'joining' : 'auth_required');
        } else {
          setStatus('error');
        }
      })
      .catch(() => setStatus('error'));
  }, [inviteCode, user]); // Добавляем user в зависимости

  useEffect(() => {
    if (status === 'joining' && user) {
      // Автоматически записываемся
      api.post(`/matches/${match?.id || ''}/join`, { inviteCode })
        .then(async () => {
          sessionStorage.removeItem('pendingInviteCode');
          await refreshSessionUser();
          setStatus('success');
          setTimeout(() => navigate(`/matches/${match?.id}`), 2000);
        })
        .catch(err => {
          setError(err.response?.data?.message || 'Ошибка записи');
          setStatus('error');
        });
    }
  }, [status, user]);

  const handleLoginRedirect = () => {
    // Сохраняем куда вернуться после логина
    sessionStorage.setItem('redirectAfterLogin', `/matches/join/${inviteCode}`);
    navigate('/login');
  };

  return (
    <div
      className="rs-page"
      style={{
        minHeight: 'calc(100vh - 68px)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        paddingBottom: 32,
      }}
    >
      <div style={{ width: '100%', maxWidth: 480 }}>
        <RsHero eyebrow="Матч" title="Приглашение" subtitle="Запись на матч по персональной ссылке организатора." />
        <div className="rs-panel" style={{ padding: '36px 32px', textAlign: 'center' }}>
        {status === 'loading' && (
          <>
            <div style={{ fontSize: 48, marginBottom: 16 }}>⚽</div>
            <p style={{ color: 'var(--text-dim)' }}>Загрузка информации о матче...</p>
          </>
        )}

        {status === 'auth_required' && (
          <>
            <div style={{ fontSize: 48, marginBottom: 16 }}>🔗</div>
            <h2 style={{ color: 'var(--text)', margin: '0 0 8px' }}>Приглашение на матч</h2>
            {match && (
              <div style={{ background: 'var(--surface-inset)', borderRadius: 10, padding: '14px 18px', margin: '16px 0', textAlign: 'left' }}>
                <div style={{ color: 'var(--text)', fontWeight: 700, marginBottom: 4 }}>{match.title}</div>
                <div style={{ color: 'var(--text-dim)', fontSize: 13 }}>
                  📅 {match.dateTime ? new Date(match.dateTime).toLocaleString('ru-RU') : '—'}
                </div>
              </div>
            )}
            <p style={{ color: 'var(--text-dim)', fontSize: 14, margin: '0 0 24px' }}>
              Войдите чтобы записаться на матч
            </p>
            <button onClick={handleLoginRedirect} style={{
              width: '100%', padding: 13, background: 'linear-gradient(135deg, var(--accent-solid), #1a4a8a)',
              color: 'var(--on-primary)', border: 'none', borderRadius: 8, fontSize: 15, fontWeight: 700, cursor: 'pointer',
            }}>
              Войти / Зарегистрироваться
            </button>
          </>
        )}

        {status === 'joining' && (
          <>
            <div style={{ fontSize: 48, marginBottom: 16 }}>⏳</div>
            <p style={{ color: 'var(--text-soft)' }}>Записываемся на матч...</p>
          </>
        )}

        {status === 'success' && (
          <>
            <div style={{ fontSize: 48, marginBottom: 16 }}>✅</div>
            <h2 style={{ color: '#22c55e', margin: '0 0 8px' }}>Вы записаны!</h2>
            <p style={{ color: 'var(--text-dim)', fontSize: 14 }}>Перенаправляем на страницу матча...</p>
          </>
        )}

        {status === 'error' && (
          <>
            <div style={{ fontSize: 48, marginBottom: 16 }}>❌</div>
            <h2 style={{ color: '#f44336', margin: '0 0 8px' }}>Ошибка</h2>
            <p style={{ color: 'var(--text-dim)', fontSize: 14, margin: '0 0 24px' }}>
              {error || 'Неверная или устаревшая ссылка-приглашение'}
            </p>
            <Link to="/matches" style={{
              display: 'inline-block', background: 'var(--accent-solid)', color: 'var(--on-primary)',
              padding: '10px 24px', borderRadius: 8, textDecoration: 'none', fontWeight: 600,
            }}>
              К списку матчей
            </Link>
          </>
        )}
        </div>
      </div>
    </div>
  );
}
