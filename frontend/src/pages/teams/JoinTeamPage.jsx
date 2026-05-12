import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuthStore } from '../../store/auth.store';
import api from '../../services/api';
import RsHero from '../../components/RsHero';

export default function JoinTeamPage() {
  const { inviteCode } = useParams();
  const { user } = useAuthStore();
  const navigate = useNavigate();
  const [status, setStatus] = useState('loading'); // loading | auth_required | joining | success | error
  const [teamName, setTeamName] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    sessionStorage.setItem('pendingTeamInviteCode', inviteCode);
    setStatus(user ? 'joining' : 'auth_required');
  }, [inviteCode, user]);

  useEffect(() => {
    if (status !== 'joining' || !user) return;

    api.post(`/teams/join/${inviteCode}`)
      .then((res) => {
        const teamId = res.data?.teamId || res.data?.team?.id;
        setTeamName(res.data?.team?.name || 'команду');
        sessionStorage.removeItem('pendingTeamInviteCode');
        setStatus('success');
        if (teamId) {
          setTimeout(() => navigate(`/teams/${teamId}`), 1800);
        }
      })
      .catch((err) => {
        setError(err.response?.data?.message || 'Не удалось вступить в команду');
        setStatus('error');
      });
  }, [status, user, inviteCode, navigate]);

  const handleLoginRedirect = () => {
    sessionStorage.setItem('redirectAfterLogin', `/teams/join/${inviteCode}`);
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
        <RsHero eyebrow="Команда" title="Приглашение" subtitle="Присоединение к команде по секретной ссылке." />
        <div className="rs-panel" style={{ padding: '36px 32px', textAlign: 'center' }}>
        {status === 'loading' && <p style={{ color: 'var(--text-dim)' }}>Проверяем приглашение...</p>}

        {status === 'auth_required' && (
          <>
            <div style={{ fontSize: 46, marginBottom: 14 }}>👥</div>
            <h2 style={{ color: 'var(--text)', margin: '0 0 8px' }}>Приглашение в команду</h2>
            <p style={{ color: 'var(--text-dim)', fontSize: 14, margin: '0 0 22px' }}>
              Войдите в аккаунт, чтобы принять приглашение.
            </p>
            <button onClick={handleLoginRedirect} style={{
              width: '100%',
              padding: 12,
              background: 'linear-gradient(135deg, var(--accent-solid), #1a4a8a)',
              color: 'var(--on-primary)',
              border: 'none',
              borderRadius: 8,
              fontSize: 15,
              fontWeight: 700,
              cursor: 'pointer',
            }}>
              Войти / Зарегистрироваться
            </button>
          </>
        )}

        {status === 'joining' && <p style={{ color: 'var(--text-soft)' }}>Вступаем в команду...</p>}

        {status === 'success' && (
          <>
            <div style={{ fontSize: 46, marginBottom: 14 }}>✅</div>
            <h2 style={{ color: '#22c55e', margin: '0 0 8px' }}>Готово!</h2>
            <p style={{ color: 'var(--text-dim)', fontSize: 14 }}>
              Вы успешно вступили в {teamName}. Переходим на страницу команды...
            </p>
          </>
        )}

        {status === 'error' && (
          <>
            <div style={{ fontSize: 46, marginBottom: 14 }}>❌</div>
            <h2 style={{ color: '#f44336', margin: '0 0 8px' }}>Ошибка</h2>
            <p style={{ color: 'var(--text-dim)', fontSize: 14, margin: '0 0 20px' }}>
              {error}
            </p>
            <Link to="/teams" style={{
              display: 'inline-block',
              background: 'var(--accent-solid)',
              color: 'var(--on-primary)',
              padding: '10px 22px',
              borderRadius: 8,
              textDecoration: 'none',
              fontWeight: 600,
            }}>
              К списку команд
            </Link>
          </>
        )}
        </div>
      </div>
    </div>
  );
}
