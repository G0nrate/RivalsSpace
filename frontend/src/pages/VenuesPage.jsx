import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '../store/auth.store';
import api from '../services/api';
import RsHero from '../components/RsHero';

const SURFACE_LABELS = {
  GRASS: '🌿 Газон',
  ARTIFICIAL: '🟩 Искусственное',
  INDOOR: '🏠 Зал',
  DIRT: '🟤 Грунт',
};

const inp = {
  width: '100%', padding: '10px 14px', background: 'var(--surface-inset)',
  border: '1px solid var(--border-default)', borderRadius: 8, color: 'var(--text)',
  fontSize: 14, outline: 'none', boxSizing: 'border-box', marginBottom: 12,
};

export default function VenuesPage() {
  const { user } = useAuthStore();
  const queryClient = useQueryClient();
  const [cityId, setCityId] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: '', address: '', cityId: '', type: 'ARTIFICIAL', capacity: '' });

  const { data: cities = [] } = useQuery({
    queryKey: ['cities'],
    queryFn: () => api.get('/cities').then(r => r.data),
  });

  const { data: venues = [], isLoading } = useQuery({
    queryKey: ['venues', cityId],
    queryFn: () => api.get('/venues', { params: { cityId: cityId || undefined } }).then(r => r.data),
  });

  const createMutation = useMutation({
    mutationFn: (data) => api.post('/venues', data),
    onSuccess: () => { queryClient.invalidateQueries(['venues']); setShowForm(false); setForm({ name: '', address: '', cityId: '', type: 'ARTIFICIAL', capacity: '' }); },
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => api.delete(`/venues/${id}`),
    onSuccess: () => queryClient.invalidateQueries(['venues']),
  });

  return (
    <div className="rs-page" style={{ maxWidth: 960, color: 'var(--text)' }}>
      <RsHero
        eyebrow="Инфраструктура"
        title="🏟️ Площадки"
        subtitle="Где играют команды и проходят матчи в вашем городе."
        right={
          (user?.isOrganizer || user?.isAdmin) ? (
            <button type="button" onClick={() => setShowForm((v) => !v)} className="rs-btn-primary" style={{ border: 'none', cursor: 'pointer' }}>
              {showForm ? 'Отмена' : '+ Добавить площадку'}
            </button>
          ) : null
        }
      />

      {/* Форма добавления */}
      {showForm && (
        <div style={{ background: 'var(--surface)', border: '1px solid var(--border-default)', borderRadius: 12, padding: 24, marginBottom: 20 }}>
          <h3 style={{ color: 'var(--text)', margin: '0 0 16px', fontSize: 15 }}>Новая площадка</h3>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <input style={inp} placeholder="Название *" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />
              <input style={inp} placeholder="Адрес" value={form.address} onChange={e => setForm(f => ({ ...f, address: e.target.value }))} />
            </div>
            <div>
              <select style={inp} value={form.cityId} onChange={e => setForm(f => ({ ...f, cityId: e.target.value }))}>
                <option value="">— Город *</option>
                {cities.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <select style={inp} value={form.type} onChange={e => setForm(f => ({ ...f, type: e.target.value }))}>
                <option value="ARTIFICIAL">Искусственное</option>
                <option value="GRASS">Газон</option>
                <option value="INDOOR">Зал</option>
                <option value="DIRT">Грунт</option>
              </select>
            </div>
          </div>
          <input style={{ ...inp, width: 200 }} type="number" placeholder="Вместимость" value={form.capacity} onChange={e => setForm(f => ({ ...f, capacity: e.target.value }))} />
          <button
            onClick={() => createMutation.mutate(form)}
            disabled={createMutation.isPending || !form.name || !form.cityId}
            style={{ background: '#22c55e', color: 'var(--text)', border: 'none', borderRadius: 8, padding: '10px 24px', fontWeight: 700, cursor: 'pointer' }}
          >
            {createMutation.isPending ? 'Создание...' : 'Создать'}
          </button>
        </div>
      )}

      {/* Фильтр */}
      <div style={{ marginBottom: 20 }}>
        <select value={cityId} onChange={e => setCityId(e.target.value)} style={{
          padding: '8px 14px', background: 'var(--surface)', border: '1px solid var(--border-default)',
          borderRadius: 8, color: 'var(--text)', fontSize: 13, outline: 'none',
        }}>
          <option value="">Все города</option>
          {cities.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>

      {isLoading && <p style={{ color: 'var(--text-dim)' }}>Загрузка...</p>}

      {!isLoading && venues.length === 0 && (
        <div style={{ textAlign: 'center', padding: '60px 24px', background: 'var(--surface)', border: '1px solid var(--border-muted)', borderRadius: 12 }}>
          <div style={{ fontSize: 48, marginBottom: 12 }}>🏟️</div>
          <p style={{ color: 'var(--text-dim)' }}>Площадок пока нет</p>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 16 }}>
        {venues.map(v => (
          <div key={v.id} style={{ background: 'var(--surface)', border: '1px solid var(--border-muted)', borderRadius: 12, padding: 20 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <h3 style={{ color: 'var(--text)', margin: '0 0 4px', fontSize: 15, fontWeight: 700 }}>{v.name}</h3>
                {v.address && <p style={{ color: 'var(--text-dim)', margin: '0 0 8px', fontSize: 13 }}>📍 {v.address}</p>}
              </div>
              {user?.isAdmin && (
                <button onClick={() => window.confirm('Удалить площадку?') && deleteMutation.mutate(v.id)}
                  style={{ background: 'none', border: 'none', color: '#f44336', cursor: 'pointer', fontSize: 16 }}>✕</button>
              )}
            </div>
            <div style={{ display: 'flex', gap: 12, fontSize: 12, color: 'var(--text-dim)', flexWrap: 'wrap' }}>
              <span>{SURFACE_LABELS[v.type] || v.type}</span>
              {v.capacity && <span>👥 {v.capacity} мест</span>}
              {v.city && <span>🏙️ {v.city.name}</span>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
