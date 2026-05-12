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
const row = { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 };

export default function DepositModal({ onClose }) {
  const { user, setUser } = useAuthStore();
  const [step, setStep] = useState(1); // 1=форма карты, 2=код
  const [form, setForm] = useState({ amount: '', cardNumber: '', cardExpiry: '', cardCvv: '' });
  const [code, setCode] = useState('');
  const [info, setInfo] = useState(null); // { cardLast4 }
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleChange = (e) => {
    let { name, value } = e.target;
    if (name === 'cardNumber') value = value.replace(/\D/g, '').slice(0, 16).replace(/(.{4})/g, '$1 ').trim();
    if (name === 'cardExpiry') {
      value = value.replace(/\D/g, '').slice(0, 4);
      if (value.length > 2) value = value.slice(0, 2) + '/' + value.slice(2);
    }
    if (name === 'cardCvv') value = value.replace(/\D/g, '').slice(0, 4);
    setForm(f => ({ ...f, [name]: value }));
  };

  const submitCard = async (e) => {
    e.preventDefault();
    setError(''); setLoading(true);
    try {
      const res = await api.post('/users/me/balance/deposit', {
        amount: parseFloat(form.amount),
        cardNumber: form.cardNumber.replace(/\s/g, ''),
        cardExpiry: form.cardExpiry,
        cardCvv: form.cardCvv,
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
      const res = await api.post('/users/me/balance/deposit/confirm', { code });
      // Обновляем баланс в store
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
          <h2 style={{ color: 'var(--text)', margin: 0, fontSize: 18 }}>💳 Пополнение баланса</h2>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--text-dim)', fontSize: 20, cursor: 'pointer' }}>×</button>
        </div>

        {step === 1 && (
          <form onSubmit={submitCard}>
            <label style={label}>Сумма пополнения (BYN)</label>
            <input style={inp} name="amount" type="number" min="1" step="0.01"
              placeholder="50.00" value={form.amount} onChange={handleChange} required />

            <label style={label}>Номер карты</label>
            <input style={inp} name="cardNumber" placeholder="0000 0000 0000 0000"
              value={form.cardNumber} onChange={handleChange} required />

            <div style={row}>
              <div>
                <label style={label}>Срок действия</label>
                <input style={inp} name="cardExpiry" placeholder="MM/YY"
                  value={form.cardExpiry} onChange={handleChange} required />
              </div>
              <div>
                <label style={label}>CVV</label>
                <input style={inp} name="cardCvv" placeholder="•••" type="password"
                  value={form.cardCvv} onChange={handleChange} required />
              </div>
            </div>

            {error && <div style={err}>{error}</div>}
            <button style={btn()} type="submit" disabled={loading}>
              {loading ? 'Отправка...' : 'Получить код подтверждения'}
            </button>
            <p style={{ color: 'var(--text-dim)', fontSize: 11, textAlign: 'center', margin: 0 }}>
              Имитация платёжной системы. Реального списания нет.
            </p>
          </form>
        )}

        {step === 2 && (
          <form onSubmit={submitCode}>
            <p style={{ color: 'var(--muted)', fontSize: 14, marginBottom: 20 }}>
              Код отправлен на ваш email. Введите его для подтверждения пополнения на <b style={{ color: 'var(--text)' }}>{form.amount} BYN</b>.
            </p>
            <label style={label}>6-значный код</label>
            <input style={{ ...inp, fontSize: 24, letterSpacing: 8, textAlign: 'center' }}
              value={code} onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="000000" required />
            {error && <div style={err}>{error}</div>}
            <button style={btn('#22c55e')} type="submit" disabled={loading || code.length !== 6}>
              {loading ? 'Проверка...' : 'Подтвердить'}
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
