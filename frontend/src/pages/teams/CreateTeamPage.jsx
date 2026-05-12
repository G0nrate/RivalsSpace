import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import api from '../../services/api';
import RsHero from '../../components/RsHero';

const s = {
  label: { display: 'block', color: 'var(--text-soft)', fontSize: 12, marginBottom: 5 },
  inp: {
    width: '100%', padding: '11px 14px', background: 'var(--surface-inset)',
    border: '1px solid var(--border-default)', borderRadius: 8, color: 'var(--text)',
    fontSize: 14, outline: 'none', boxSizing: 'border-box', marginBottom: 16,
  },
};

export default function CreateTeamPage() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', cityId: '', description: '' });
  const [error, setError] = useState('');

  const { data: cities = [] } = useQuery({
    queryKey: ['cities'],
    queryFn: () => api.get('/cities').then(r => r.data),
  });

  const mutation = useMutation({
    mutationFn: (data) => api.post('/teams', data),
    onSuccess: (res) => navigate(`/teams/${res.data.id}`),
    onError: (err) => setError(err.response?.data?.message || 'Ошибка'),
  });

  const handleChange = (e) => setForm(f => ({ ...f, [e.target.name]: e.target.value }));

  const handleSubmit = (e) => {
    e.preventDefault();
    setError('');
    mutation.mutate(form);
  };

  return (
    <div className="rs-page" style={{ maxWidth: 560, color: 'var(--text)' }}>
      <Link to="/teams" className="rs-page-link">← Все команды</Link>
      <RsHero
        eyebrow="Команда"
        title="👥 Создать команду"
        subtitle="Название, город и описание — затем можно пригласить игроков по ссылке."
      />

      <div className="rs-panel" style={{ padding: 28 }}>
        <form onSubmit={handleSubmit}>
          <label style={s.label}>Название команды *</label>
          <input style={s.inp} name="name" placeholder="FC Rivals" value={form.name} onChange={handleChange} required />

          <label style={s.label}>Город</label>
          <select style={s.inp} name="cityId" value={form.cityId} onChange={handleChange}>
            <option value="">— выберите город —</option>
            {cities.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>

          <label style={s.label}>Описание</label>
          <textarea style={{ ...s.inp, height: 80, resize: 'vertical' }}
            name="description" placeholder="Расскажите о команде..."
            value={form.description} onChange={handleChange} />

          {error && <div style={{ color: '#f44336', fontSize: 13, marginBottom: 12 }}>{error}</div>}

          <button className="rs-btn-primary" type="submit" disabled={mutation.isPending} style={{ border: 'none', cursor: mutation.isPending ? 'not-allowed' : 'pointer', opacity: mutation.isPending ? 0.7 : 1 }}>
            {mutation.isPending ? 'Создание...' : 'Создать команду'}
          </button>
        </form>
      </div>
    </div>
  );
}
