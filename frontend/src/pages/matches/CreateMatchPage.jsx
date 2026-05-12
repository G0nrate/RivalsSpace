import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import api from '../../services/api';
import RsHero from '../../components/RsHero';

// Опции форматов
const FORMATS = [
  { value: 'FIVE_A_SIDE', label: '5×5', desc: '10 игроков', icon: '⚽' },
  { value: 'SIX_A_SIDE', label: '6×6', desc: '12 игроков', icon: '⚽' },
  { value: 'SEVEN_A_SIDE', label: '7×7', desc: '14 игроков', icon: '⚽' },
  { value: 'ELEVEN_A_SIDE', label: '11×11', desc: '22 игрока', icon: '🏟️' },
];

const TYPES = [
  { value: 'FRIENDLY', label: 'Товарищеский', desc: 'ELO ×0.5', icon: '🤝', color: '#0f766e' },
  { value: 'COMPETITIVE', label: 'Рейтинговый', desc: 'ELO ×1.0', icon: '🏆', color: 'var(--accent-solid)' },
];

const PARTICIPATION = [
  { value: 'INDIVIDUAL', label: 'Сборные', desc: 'Игроки записываются сами', icon: '👤' },
  { value: 'TEAM', label: 'Командный', desc: 'Команды целиком', icon: '👥' },
];

const ACCESS = [
  { value: 'false', label: 'Открытый', desc: 'Любой может записаться', icon: '🌐' },
  { value: 'true', label: 'По приглашению', desc: 'Только по ссылке', icon: '🔒' },
];

const inp = {
  width: '100%', padding: '11px 14px', background: 'var(--surface-inset)',
  border: '1px solid var(--border-default)', borderRadius: 8, color: 'var(--text)',
  fontSize: 14, outline: 'none', boxSizing: 'border-box',
};

const label = { display: 'block', color: 'var(--text-soft)', fontSize: 12, marginBottom: 6, fontWeight: 500 };

function Section({ title, children }) {
  return (
    <div style={{ background: 'var(--surface)', border: '1px solid var(--border-muted)', borderRadius: 12, padding: 24, marginBottom: 16 }}>
      <h3 style={{ color: 'var(--text)', margin: '0 0 20px', fontSize: 15, fontWeight: 700 }}>{title}</h3>
      {children}
    </div>
  );
}

function OptionCard({ option, selected, onSelect }) {
  return (
    <div
      onClick={() => onSelect(option.value)}
      style={{
        border: `2px solid ${selected ? option.color || 'var(--accent-solid)' : 'var(--border-default)'}`,
        borderRadius: 10, padding: '14px 16px', cursor: 'pointer',
        background: selected ? (option.color || 'var(--accent-solid)') + '22' : 'var(--surface-inset)',
        transition: 'all 0.15s',
        display: 'flex', alignItems: 'center', gap: 12,
      }}
    >
      <span style={{ fontSize: 22 }}>{option.icon}</span>
      <div>
        <div style={{ color: 'var(--text)', fontWeight: 700, fontSize: 14 }}>{option.label}</div>
        {option.desc && <div style={{ color: 'var(--text-dim)', fontSize: 12, marginTop: 2 }}>{option.desc}</div>}
      </div>
      {selected && <div style={{ marginLeft: 'auto', color: option.color || 'var(--accent-solid)', fontSize: 18 }}>✓</div>}
    </div>
  );
}

export default function CreateMatchPage() {
  const navigate = useNavigate();
  const [error, setError] = useState('');

  const [form, setForm] = useState({
    title: '',
    cityId: '',
    format: 'FIVE_A_SIDE',
    type: 'FRIENDLY',
    participationType: 'INDIVIDUAL',
    isPrivate: 'false',
    dateTime: '',
    entryFee: 0,
    prizePool: 0,
  });

  const { data: cities = [] } = useQuery({
    queryKey: ['cities'],
    queryFn: () => api.get('/cities').then(r => r.data),
  });

  const { data: venues = [] } = useQuery({
    queryKey: ['venues', form.cityId],
    queryFn: () => api.get('/venues', { params: { cityId: form.cityId } }).then(r => r.data),
    enabled: !!form.cityId,
  });

  const mutation = useMutation({
    mutationFn: (data) => api.post('/matches', data),
    onSuccess: (res) => navigate(`/matches/${res.data.id}`),
    onError: (err) => setError(err.response?.data?.message || 'Ошибка создания матча'),
  });

  const set = (key, val) => setForm(f => ({ ...f, [key]: val }));

  const pickup = form.participationType === 'INDIVIDUAL';

  const handleSubmit = (e) => {
    e.preventDefault();
    setError('');
    mutation.mutate({
      ...form,
      isPrivate: form.isPrivate === 'true',
      entryFee: pickup ? 0 : parseFloat(form.entryFee) || 0,
      prizePool: pickup ? 0 : parseFloat(form.prizePool) || 0,
      dateTime: form.dateTime ? new Date(form.dateTime).toISOString() : undefined,
    });
  };

  const totalPrize = pickup
    ? 'Сборный матч — только без взноса и призового фонда'
    : form.entryFee > 0
    ? `Призовой фонд = взносы всех участников`
    : 'Бесплатный матч';

  return (
    <div className="rs-page" style={{ maxWidth: 680, color: 'var(--text)' }}>
      <Link to="/matches" className="rs-page-link">← Все матчи</Link>
      <RsHero
        eyebrow="Матч"
        title="⚽ Создать матч"
        subtitle="Название, время, формат, тип и доступ — дальше игроки смогут записаться или вы дадите инвайт."
      />

      <form onSubmit={handleSubmit}>

        {/* Основное */}
        <Section title="📋 Основная информация">
          <label style={label}>Название матча *</label>
          <input style={{ ...inp, marginBottom: 16 }} placeholder="Например: Вечерний матч на Динамо"
            value={form.title} onChange={e => set('title', e.target.value)} required />

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={label}>Город *</label>
              <select style={inp} value={form.cityId} onChange={e => set('cityId', e.target.value)} required>
                <option value="">— выберите —</option>
                {cities.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label style={label}>Дата и время *</label>
              <input style={inp} type="datetime-local" value={form.dateTime}
                onChange={e => set('dateTime', e.target.value)} required />
            </div>
          </div>
        </Section>

        {/* Формат */}
        <Section title="⚽ Формат матча">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10 }}>
            {FORMATS.map(f => (
              <OptionCard key={f.value} option={f} selected={form.format === f.value} onSelect={v => set('format', v)} />
            ))}
          </div>
        </Section>

        {/* Тип */}
        <Section title="🏆 Тип матча">
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            {TYPES.map(t => (
              <OptionCard key={t.value} option={t} selected={form.type === t.value} onSelect={v => set('type', v)} />
            ))}
          </div>
        </Section>

        {/* Участие */}
        <Section title="👥 Тип участия">
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            {PARTICIPATION.map(p => (
              <OptionCard
                key={p.value}
                option={p}
                selected={form.participationType === p.value}
                onSelect={(v) =>
                  setForm((f) => ({
                    ...f,
                    participationType: v,
                    ...(v === 'INDIVIDUAL' ? { entryFee: 0, prizePool: 0 } : {}),
                  }))
                }
              />
            ))}
          </div>
        </Section>

        {/* Доступ */}
        <Section title="🔐 Доступ">
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            {ACCESS.map(a => (
              <OptionCard key={a.value} option={a} selected={form.isPrivate === a.value} onSelect={v => set('isPrivate', v)} />
            ))}
          </div>
        </Section>

        {/* Финансы */}
        <Section title="💰 Взнос и призовой фонд">
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}>
            <div>
              <label style={label}>Взнос с игрока (BYN){pickup ? ' — не задаётся' : ''}</label>
              <input
                style={{ ...inp, opacity: pickup ? 0.6 : 1 }}
                type="number"
                min="0"
                step="0.5"
                placeholder="0 = бесплатно"
                disabled={pickup}
                value={form.entryFee}
                onChange={(e) => set('entryFee', e.target.value)}
              />
            </div>
            <div>
              <label style={label}>Доп. призовой фонд (BYN){pickup ? ' — не задаётся' : ''}</label>
              <input
                style={{ ...inp, opacity: pickup ? 0.6 : 1 }}
                type="number"
                min="0"
                step="0.5"
                placeholder="0"
                disabled={pickup}
                value={form.prizePool}
                onChange={(e) => set('prizePool', e.target.value)}
              />
            </div>
          </div>
          <div style={{ background: 'var(--surface-inset)', borderRadius: 8, padding: '10px 14px', fontSize: 13, color: 'var(--text-dim)' }}>
            💡 {totalPrize}. Комиссия платформы 10%.
          </div>
        </Section>

        {error && (
          <div style={{ background: '#f4433622', border: '1px solid #f44336', borderRadius: 8, padding: '12px 16px', color: '#f44336', fontSize: 14, marginBottom: 16 }}>
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={mutation.isPending}
          style={{
            width: '100%', padding: 16,
            background: mutation.isPending ? 'var(--border-default)' : 'linear-gradient(135deg, var(--accent-solid), #1a4a8a)',
            color: 'var(--on-primary)', border: 'none', borderRadius: 10,
            fontSize: 16, fontWeight: 700, cursor: mutation.isPending ? 'not-allowed' : 'pointer',
          }}
        >
          {mutation.isPending ? 'Создание...' : '⚽ Создать матч'}
        </button>
      </form>
    </div>
  );
}
