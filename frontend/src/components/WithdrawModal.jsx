import { useState } from 'react';
import api from '../services/api';
import { useAuthStore } from '../store/auth.store';

const overlay = {
  position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)',
  display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000,
};
const card = {
  background: 'var(--surface)', border: '1px solid var(--border-default)', borderRadius: 16,
  padding: '32px 28px', width: '100%', maxWidth: 420,
};
const inp = {
  width: '100%', padding: '11px 14px', background: 'var(--input-bg)',
  border: '1px solid var(--border-default)', borderRadius: 8, color: 'var(--text)',
  fontSize: 14, outline: 'none', boxSizing: 'border-box', marginBottom: 14,
};
const btn = (color = 'var(--accent-solid)') => ({
  width: '100%', padding: 12, background: color, color: 'var(--on-primary)',
  border: 'none', borderRadius: 8, fontSize: 14, fontWeight: 700,
  cursor: 'pointer', marginBottom: 8,
});
const label = { display: 'block', color: 'var(--muted)', fontSize: 12, marginBottom: 5 };
const err = { color: '#f44336', fontSize: 13, marginBottom: 10, textAlign: 'center' };

export default function WithdrawModal({ onClose }) {
  const { user, setUser } = useAuthStore();
  const [step, setStep] = useState(1);
  const [form, setForm] = useState({ amount: '', cardNumber: '' });
  const [code, setCode] = useState('');
  const [info, setInfo] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleChange = (e) => {
    let { name, value } = e.target;
    if (name === 'cardNumber') value = value.replace(/\D/g, '').slice(0, 16).replace(/(.{4})/g, '$1 ').trim();
    setForm(f => ({ ...f, [name]: value }));
  };

  const submitForm = async (e) => {
    e.preventDefault();
    setError(''); setLoading(true);
    try {
      const res = await api.post('/users/me/balance/withdraw', {
        amount: parseFloat(form.amount),
        cardNumber: form.cardNumber.replace(/\s/g, ''),
      });
      setInfo(res.data);
      setStep(2);
    } catch (e) {
      setError(e.response?.data?.message || 'Ошибка');
    } finally { setLoading(false); }
  };

  const submitCode = async (e) => {
    e.preventDefault();
    setError(''); setLoading(true);
    try {
      const res = await api.post('/users/me/balance/withdraw/confirm', { code });
      setUser({ ...user, balance: res.data.balance });
      onClose(res.data.amount);
    } catch (e) {
      setError(e.response?.data?.message || 'Неверный код');
    } finally { setLoading(false); }
  };

  return (
    <div style={overlay} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div style={card}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <h2 style={{ color: 'var(--text)', margin: 0, fontSize: 18 }}>📤 Вывод средств</h2>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--text-dim)', fontSize: 20, cursor: 'pointer' }}>×</button>
        </div>

        <div style={{ background: 'var(--surface-inset)', borderRadius: 8, padding: '10px 14px', marginBottom: 16 }}>
          <span style={{ color: 'var(--text-dim)', fontSize: 13 }}>Доступный баланс: </span>
          <span style={{ color: '#22c55e', fontWeight: 700 }}>{user?.balance?.toFixed(2)} BYN</span>
        </div>

        {step === 1 && (
          <form onSubmit={submitForm}>
            <label style={label}>Сумма вывода (BYN, мин. 5)</label>
            <input style={inp} name="amount" type="number" min="5" step="0.01"
              placeholder="50.00" value={form.amount} onChange={handleChange} required />

            <label style={label}>Номер карты для зачисления</label>
            <input style={inp} name="cardNumber" placeholder="0000 0000 0000 0000"
              value={form.cardNumber} onChange={handleChange} required />

            {form.amount && (
              <div style={{ background: 'var(--surface-inset)', borderRadius: 8, padding: '10px 14px', marginBottom: 14, fontSize: 13 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--muted)' }}>
                  <span>Сумма вывода</span><span style={{ color: 'var(--text)' }}>{parseFloat(form.amount || 0).toFixed(2)} BYN</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--muted)', marginTop: 4 }}>
                  <span>Комиссия 8%</span>
                  <span style={{ color: '#f59e0b' }}>-{(parseFloat(form.amount || 0) * 0.08).toFixed(2)} BYN</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--border-default)', marginTop: 8, paddingTop: 8 }}>
                  <span style={{ color: 'var(--text)', fontWeight: 600 }}>Итого спишется</span>
                  <span style={{ color: '#f44336', fontWeight: 700 }}>{(parseFloat(form.amount || 0) * 1.08).toFixed(2)} BYN</span>
                </div>
              </div>
            )}

            {error && <div style={err}>{error}</div>}
            <button style={btn()} type="submit" disabled={loading}>
              {loading ? 'Отправка...' : 'Получить код подтверждения'}
            </button>
          </form>
        )}

        {step === 2 && (
          <form onSubmit={submitCode}>
            <p style={{ color: 'var(--muted)', fontSize: 14, marginBottom: 8 }}>
              Код отправлен на ваш email.
            </p>
            <div style={{ background: 'var(--surface-inset)', borderRadius: 8, padding: '10px 14px', marginBottom: 16, fontSize: 13 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--muted)' }}>
                <span>Вывод</span><span style={{ color: 'var(--text)' }}>{form.amount} BYN</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--muted)', marginTop: 4 }}>
                <span>Комиссия</span><span style={{ color: '#f59e0b' }}>{info?.commission} BYN</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--muted)', marginTop: 4 }}>
                <span>Статус</span><span style={{ color: '#f59e0b' }}>PENDING (обработка администратором)</span>
              </div>
            </div>
            <label style={label}>6-значный код</label>
            <input style={{ ...inp, fontSize: 24, letterSpacing: 8, textAlign: 'center' }}
              value={code} onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="000000" required />
            {error && <div style={err}>{error}</div>}
            <button style={btn('#22c55e')} type="submit" disabled={loading || code.length !== 6}>
              {loading ? 'Проверка...' : 'Подтвердить вывод'}
            </button>
            <button type="button" style={btn('#374151')} onClick={() => { setStep(1); setError(''); }}>
              Назад
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
