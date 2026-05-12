import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../store/auth.store';
import api from '../../services/api';

// Обработка OAuth callback — читает токен из URL, загружает профиль, сохраняет в store
export default function CallbackPage() {
  const navigate = useNavigate();
  const { login } = useAuthStore();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get('token');

    console.log('CallbackPage: URL =', window.location.href);
    console.log('CallbackPage: token =', token ? token.slice(0, 20) + '...' : 'НЕТ');

    if (!token) {
      console.log('CallbackPage: токен не найден, редирект на /login');
      navigate('/login');
      return;
    }

    api.get('/users/me', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => {
        console.log('CallbackPage: пользователь загружен', res.data.email);
        login(res.data, token);
        const redirectPath = sessionStorage.getItem('redirectAfterLogin');
        if (redirectPath) {
          sessionStorage.removeItem('redirectAfterLogin');
          navigate(redirectPath);
        } else {
          navigate('/matches');
        }
      })
      .catch((err) => {
        console.error('CallbackPage: ошибка загрузки профиля', err.response?.data || err.message);
        navigate('/login');
      });
  }, []);

  return (
    <div
      className="rs-page"
      style={{
        minHeight: 'calc(100vh - 68px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <div className="rs-panel" style={{ padding: '32px 40px', textAlign: 'center' }}>
        <div style={{ fontSize: 40, marginBottom: 12 }}>⏳</div>
        <p style={{ color: 'var(--text)', fontWeight: 700, margin: '0 0 8px' }}>Вход через Google…</p>
        <p className="rs-muted" style={{ margin: 0, fontSize: 14 }}>Загрузка профиля, подождите</p>
      </div>
    </div>
  );
}
