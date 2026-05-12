import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import api from '../../services/api';
import RsHero from '../../components/RsHero';

const FORMATS = [
  { value: 'FIVE_A_SIDE', label: '5×5', desc: '10 игроков', icon: '⚽' },
  { value: 'SEVEN_A_SIDE', label: '7×7', desc: '14 игроков', icon: '⚽' },
  { value: 'ELEVEN_A_SIDE', label: '11×11', desc: '22 игрока', icon: '🏟️' },
];

const TOURNAMENT_FORMATS = [
  { value: 'SINGLE_ELIMINATION', label: 'Олимпийская система', desc: 'Плей-офф, на выбывание', icon: '🏆' },
  { value: 'ROUND_ROBIN', label: 'Лига', desc: 'Все играют со всеми', icon: '🔄' },
  { value: 'DOUBLE_ELIMINATION', label: 'Двойное выбывание', desc: 'Два шанса', icon: '⚡' },
];

const TEAM_COUNTS = [4, 8, 16, 32];

function OptionCard({ option, selected, onSelect }) {
  return (
    <div onClick={() => onSelect(option.value)} style={{
      border: `2px solid ${selected ? 'var(--accent-solid)' : 'var(--border-default)'}`,
      borderRadius: 10, padding: '14px 16px', cursor: 'pointer',
      background: selected ? '#0f346022' : 'var(--surface-inset)',
      display: 'flex', alignItems: 'center', gap: 12, transition: 'all 0.15s',
    }}>
      <span style={{ fontSize: 22 }}>{option.icon}</span>
      <div style={{ flex: 1 }}>
        <div style={{ color: 'var(--text)', fontWeight: 700, fontSize: 14 }}>{option.label}</div>
        {option.desc && <div style={{ color: 'var(--text-dim)', fontSize: 12, marginTop: 2 }}>{option.desc}</div>}
      </div>
      {selected && <div style={{ color: 'var(--accent-solid)', fontSize: 18 }}>✓</div>}
    </div>
  );
}

function Section({ title, children }) {
  return (
    <div style={{ background: 'var(--surface)', border: '1px solid var(--border-muted)', borderRadius: 12, padding: 24, marginBottom: 16 }}>
      <h3 style={{ color: 'var(--text)', margin: '0 0 20px', fontSize: 15, fontWeight: 700 }}>{title}</h3>
      {children}
    </div>
  );
}

const inp = {
  width: '100%', padding: '11px 14px', background: 'var(--surface-inset)',
  border: '1px solid var(--border-default)', borderRadius: 8, color: 'var(--text)',
  fontSize: 14, outline: 'none', boxSizing: 'border-box',
};
const lbl = { display: 'block', color: 'var(--text-soft)', fontSize: 12, marginBottom: 6, fontWeight: 500 };

export default function CreateTournamentPage() {
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    name: '', description: '', cityId: '',
    matchFormat: 'FIVE_A_SIDE', tournamentFormat: 'SINGLE_ELIMINATION',
    teamCount: 8, startDate: '', endDate: '', entryFee: 0, prizePool: 0,
  });

  const { data: cities = [] } = useQuery({
    queryKey: ['cities'],
    queryFn: () => api.get('/cities').then(r => r.data),
  });

  const mutation = useMutation({
    mutationFn: (data) => api.post('/tournaments', data),
    onSuccess: (res) => navigate(`/tournaments/${res.data.id}`),
    onError: (err) => setError(err.response?.data?.message || 'Ошибка'),
  });

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const handleSubmit = (e) => {
    e.preventDefault();
    setError('');
    mutation.mutate({
      ...form,
      teamCount: parseInt(form.teamCount),
      entryFee: parseFloat(form.entryFee) || 0,
      prizePool: parseFloat(form.prizePool) || 0,
      startDate: form.startDate ? new Date(form.startDate).toISOString() : undefined,
      endDate: form.endDate ? new Date(form.endDate).toISOString() : undefined,
    });
  };

  return (
    <div className="rs-page" style={{ maxWidth: 680, color: 'var(--text)' }}>
      <Link to="/tournaments" className="rs-page-link">← Все турниры</Link>
      <RsHero
        eyebrow="Турнир"
        title="🏆 Создать турнир"
        subtitle="Формат сетки, число команд, даты и город — после создания можно открыть регистрацию и сгенерировать расписание."
      />

      <form onSubmit={handleSubmit}>
        <Section title="📋 Основная информация">
          <label style={lbl}>Название турнира *</label>
          <input style={{ ...inp, marginBottom: 16 }} placeholder="Кубок Минска 2026"
            value={form.name} onChange={e => set('name', e.target.value)} required />

          <label style={lbl}>Описание</label>
          <textarea style={{ ...inp, height: 80, resize: 'vertical', marginBottom: 16 }}
            placeholder="Расскажите о турнире..."
            value={form.description} onChange={e => set('description', e.target.value)} />

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={lbl}>Город *</label>
              <select style={inp} value={form.cityId} onChange={e => set('cityId', e.target.value)} required>
                <option value="">— выберите —</option>
                {cities.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label style={lbl}>Взнос за команду (BYN)</label>
              <input style={inp} type="number" min="0" step="0.5" placeholder="0"
                value={form.entryFee} onChange={e => set('entryFee', e.target.value)} />
            </div>
          </div>
          <div style={{ marginTop: 12 }}>
            <label style={lbl}>Призовой фонд (BYN)</label>
            <input style={inp} type="number" min="0" step="0.5" placeholder="0"
              value={form.prizePool} onChange={e => set('prizePool', e.target.value)} />
          </div>
        </Section>

        <Section title="📅 Даты проведения">
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={lbl}>Дата начала *</label>
              <input style={inp} type="datetime-local" value={form.startDate} onChange={e => set('startDate', e.target.value)} required />
            </div>
            <div>
              <label style={lbl}>Дата окончания *</label>
              <input style={inp} type="datetime-local" value={form.endDate} onChange={e => set('endDate', e.target.value)} required />
            </div>
          </div>
        </Section>

        <Section title="⚽ Формат матчей">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
            {FORMATS.map(f => <OptionCard key={f.value} option={f} selected={form.matchFormat === f.value} onSelect={v => set('matchFormat', v)} />)}
          </div>
        </Section>

        <Section title="🏆 Формат турнира">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {TOURNAMENT_FORMATS.map(f => <OptionCard key={f.value} option={f} selected={form.tournamentFormat === f.value} onSelect={v => set('tournamentFormat', v)} />)}
          </div>
        </Section>

        <Section title="👥 Количество команд">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10 }}>
            {TEAM_COUNTS.map(n => (
              <div key={n} onClick={() => set('teamCount', n)} style={{
                border: `2px solid ${form.teamCount === n ? '#7c3aed' : 'var(--border-default)'}`,
                borderRadius: 10, padding: '16px 8px', cursor: 'pointer',
                background: form.teamCount === n ? '#7c3aed22' : 'var(--surface-inset)',
                textAlign: 'center', transition: 'all 0.15s',
              }}>
                <div style={{ color: 'var(--text)', fontSize: 24, fontWeight: 800 }}>{n}</div>
                <div style={{ color: 'var(--text-dim)', fontSize: 11, marginTop: 2 }}>команд</div>
              </div>
            ))}
          </div>
        </Section>

        {error && (
          <div style={{ background: '#f4433622', border: '1px solid #f44336', borderRadius: 8, padding: '12px 16px', color: '#f44336', fontSize: 14, marginBottom: 16 }}>
            {error}
          </div>
        )}

        <button type="submit" disabled={mutation.isPending} style={{
          width: '100%', padding: 16,
          background: mutation.isPending ? 'var(--border-default)' : 'linear-gradient(135deg, #7c3aed, #5b21b6)',
          color: 'var(--on-primary)', border: 'none', borderRadius: 10,
          fontSize: 16, fontWeight: 700, cursor: mutation.isPending ? 'not-allowed' : 'pointer',
        }}>
          {mutation.isPending ? 'Создание...' : '🏆 Создать турнир'}
        </button>
      </form>
    </div>
  );
}
