import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../store/auth.store';
import api from '../../services/api';
import RsHero from '../../components/RsHero';

const s = {
  tabs: { display: 'flex', marginBottom: 28, background: 'var(--surface-inset)', borderRadius: 10, padding: 4, border: '1px solid var(--stroke)' },
  tab: (active) => ({
    flex: 1, padding: '8px 0', border: 'none', borderRadius: 6, cursor: 'pointer',
    fontWeight: 600, fontSize: 14,
    background: active ? 'linear-gradient(135deg, #4778f3, #7c3aed)' : 'transparent',
    color: active ? 'var(--on-primary)' : 'var(--muted)',
    transition: 'all 0.15s',
  }),
  label: { display: 'block', color: 'var(--muted)', fontSize: 13, marginBottom: 6 },
  input: {
    width: '100%', padding: '11px 14px', background: 'var(--input-bg)',
    border: '1px solid var(--input-border)', borderRadius: 10, color: 'var(--text)',
    fontSize: 14, outline: 'none', boxSizing: 'border-box', marginBottom: 16,
  },
  btn: {
    width: '100%', padding: 13, background: 'linear-gradient(135deg, #4778f3, #7c3aed)', color: 'var(--on-primary)',
    border: 'none', borderRadius: 10, fontSize: 15, fontWeight: 700,
    cursor: 'pointer', marginBottom: 16,
    boxShadow: '0 10px 24px rgba(71, 120, 243, 0.28)',
  },
  divider: { display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 },
  divLine: { flex: 1, height: 1, background: 'var(--border-default)' },
  divText: { color: 'var(--text-dim)', fontSize: 12 },
  googleBtn: {
    width: '100%', padding: 12, background: 'var(--surface)', color: 'var(--text)',
    border: '1px solid var(--border-default)', borderRadius: 8, fontSize: 14, fontWeight: 600,
    cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
  },
  error: { color: '#f44336', fontSize: 13, marginBottom: 12, textAlign: 'center' },
};

export default function LoginPage() {
  const [tab, setTab] = useState('login'); // 'login' | 'register'
  const [form, setForm] = useState({ email: '', password: '', nickname: '', fullName: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login } = useAuthStore();
  const navigate = useNavigate();

  const handleChange = (e) => setForm(f => ({ ...f, [e.target.name]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const endpoint = tab === 'login' ? '/auth/login' : '/auth/register';
      const payload = tab === 'login'
        ? { email: form.email, password: form.password }
        : { email: form.email, password: form.password, nickname: form.nickname, fullName: form.fullName };

      const res = await api.post(endpoint, payload);
      login(res.data.user, res.data.accessToken);
      const redirectPath = sessionStorage.getItem('redirectAfterLogin');
      if (redirectPath) {
        sessionStorage.removeItem('redirectAfterLogin');
        navigate(redirectPath);
      } else {
        navigate('/matches');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Ошибка. Попробуй снова.');
    } finally {
      setLoading(false);
    }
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
        maxWidth: '100%',
      }}
    >
      <div style={{ width: '100%', maxWidth: 440 }}>
        <RsHero
          eyebrow="RivalsSpace"
          title="⚽ Вход и регистрация"
          subtitle="Организуй матчи, турниры и команды — тот же стиль, что и в разделе «Турниры»."
        />
        <div className="rs-panel" style={{ padding: '32px 28px', marginTop: 0 }}>

        {/* Вкладки */}
        <div style={s.tabs}>
          <button style={s.tab(tab === 'login')} onClick={() => { setTab('login'); setError(''); }}>
            Войти
          </button>
          <button style={s.tab(tab === 'register')} onClick={() => { setTab('register'); setError(''); }}>
            Регистрация
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          {tab === 'register' && (
            <>
              <label style={s.label}>Никнейм *</label>
              <input
                style={s.input} name="nickname" placeholder="coolplayer"
                value={form.nickname} onChange={handleChange} required
              />
              <label style={s.label}>Имя</label>
              <input
                style={s.input} name="fullName" placeholder="Иван Иванов"
                value={form.fullName} onChange={handleChange}
              />
            </>
          )}
          <label style={s.label}>Email *</label>
          <input
            style={s.input} name="email" type="email" placeholder="you@example.com"
            value={form.email} onChange={handleChange} required
          />
          <label style={s.label}>Пароль *</label>
          <input
            style={s.input} name="password" type="password"
            placeholder={tab === 'register' ? 'Минимум 6 символов' : '••••••••'}
            value={form.password} onChange={handleChange} required
          />

          {error && <div style={s.error}>{error}</div>}

          <button style={s.btn} type="submit" disabled={loading}>
            {loading ? 'Загрузка...' : tab === 'login' ? 'Войти' : 'Создать аккаунт'}
          </button>
        </form>

        <div style={s.divider}>
          <div style={s.divLine} />
          <span style={s.divText}>или</span>
          <div style={s.divLine} />
        </div>

        <button style={s.googleBtn} onClick={() => { window.location.href = '/api/auth/google'; }}>
          <svg width="18" height="18" viewBox="0 0 48 48">
            <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
            <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
            <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
            <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.18 1.48-4.97 2.29-8.16 2.29-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
          </svg>
          Войти через Google
        </button>
        </div>
      </div>
    </div>
  );
}
