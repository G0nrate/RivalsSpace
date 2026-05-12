import { useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../services/api';
import { refreshSessionUser } from '../../services/refreshSessionUser';
import RsHero from '../../components/RsHero';

// Типы событий матча
const EVENT_TYPES = ['GOAL', 'ASSIST', 'YELLOW_CARD', 'RED_CARD'];

/**
 * Страница протокола матча — только для организатора.
 * Позволяет добавлять события и завершить матч с указанием счёта.
 */
export default function MatchProtocolPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  // Загружаем данные матча с участниками
  const { data: match, isLoading, isError } = useQuery({
    queryKey: ['match', id],
    queryFn: async () => {
      const { data } = await api.get(`/matches/${id}`);
      return data;
    },
  });

  // Форма добавления события
  const [eventForm, setEventForm] = useState({
    type: 'GOAL',
    playerId: '',
    minute: '',
  });

  // Форма завершения матча
  const [finishForm, setFinishForm] = useState({ team1Score: 0, team2Score: 0 });
  const [finishError, setFinishError] = useState('');
  const [eventError, setEventError] = useState('');

  // Мутация: добавить событие
  const addEventMutation = useMutation({
    mutationFn: (payload) => api.post(`/matches/${id}/events`, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['match', id] });
      setEventForm({ type: 'GOAL', playerId: '', minute: '' });
      setEventError('');
    },
    onError: (err) => {
      setEventError(err.response?.data?.message ?? 'Ошибка добавления события');
    },
  });

  // Мутация: завершить матч
  const finishMutation = useMutation({
    mutationFn: (payload) => api.post(`/matches/${id}/finish`, payload),
    onSuccess: async () => {
      queryClient.invalidateQueries({ queryKey: ['match', id] });
      await refreshSessionUser();
      navigate(`/matches/${id}`);
    },
    onError: (err) => {
      setFinishError(err.response?.data?.message ?? 'Ошибка завершения матча');
    },
  });

  // Мутация: удалить событие
  const deleteEventMutation = useMutation({
    mutationFn: (eventId) => api.delete(`/matches/${id}/events/${eventId}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['match', id] });
    },
    onError: (err) => {
      alert(err.response?.data?.message ?? 'Ошибка удаления события');
    },
  });

  const handleDeleteEvent = (eventId) => {
    if (window.confirm('Удалить это событие?')) {
      deleteEventMutation.mutate(eventId);
    }
  };

  const handleEventChange = (e) => {
    const { name, value } = e.target;
    setEventForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleEventSubmit = (e) => {
    e.preventDefault();
    setEventError('');
    addEventMutation.mutate({
      type: eventForm.type,
      playerId: eventForm.playerId,
      minute: Number(eventForm.minute),
    });
  };

  const handleFinish = (e) => {
    e.preventDefault();
    setFinishError('');
    finishMutation.mutate({
      team1Score: Number(finishForm.team1Score),
      team2Score: Number(finishForm.team2Score),
    });
  };

  if (isLoading) return <p style={{ padding: '1rem' }}>Загрузка...</p>;
  if (isError || !match) return <p style={{ padding: '1rem', color: 'red' }}>Матч не найден</p>;

  const participants = match.participants ?? [];
  const events = match.events ?? [];

  const inputStyle = {
    padding: '8px 12px',
    borderRadius: 10,
    border: '1px solid var(--input-border)',
    background: 'var(--input-bg)',
    color: 'var(--text)',
    outline: 'none',
  };

  return (
    <div className="rs-page" style={{ maxWidth: 720, color: 'var(--text)' }}>
      <Link to={`/matches/${id}`} className="rs-page-link">← Назад к матчу</Link>
      <RsHero
        eyebrow="Организатор"
        title={`Протокол`}
        subtitle={match.title}
      />

      {/* Форма добавления события */}
      <section className="rs-panel" style={{ marginBottom: 20, padding: 22 }}>
        <h2 className="rs-section-title" style={{ marginBottom: 16 }}>Добавить событие</h2>
        <form onSubmit={handleEventSubmit} style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'flex-end' }}>
          {/* Тип события */}
          <div>
            <label style={{ display: 'block', fontSize: '0.85rem', marginBottom: 4 }}>Тип</label>
            <select name="type" value={eventForm.type} onChange={handleEventChange} style={inputStyle}>
              {EVENT_TYPES.map((t) => (
                <option key={t} value={t}>{eventTypeLabel(t)}</option>
              ))}
            </select>
          </div>

          {/* Игрок */}
          <div>
            <label style={{ display: 'block', fontSize: '0.85rem', marginBottom: 4 }}>Игрок</label>
            <select
              name="playerId"
              value={eventForm.playerId}
              onChange={handleEventChange}
              required
              style={{ ...inputStyle, minWidth: 160 }}
            >
              <option value="">— выберите —</option>
              {participants.map((p) => (
                <option key={p.userId} value={p.userId}>
                  {p.user?.nickname ?? p.userId}
                </option>
              ))}
            </select>
          </div>

          {/* Минута */}
          <div>
            <label style={{ display: 'block', fontSize: '0.85rem', marginBottom: 4 }}>Минута</label>
            <input
              type="number"
              name="minute"
              value={eventForm.minute}
              onChange={handleEventChange}
              required
              min={0}
              max={120}
              placeholder="0"
              style={{ ...inputStyle, width: 70 }}
            />
          </div>

          <button
            type="submit"
            disabled={addEventMutation.isPending}
            className="rs-btn-primary"
            style={{ border: 'none', cursor: addEventMutation.isPending ? 'not-allowed' : 'pointer', opacity: addEventMutation.isPending ? 0.7 : 1 }}
          >
            {addEventMutation.isPending ? '...' : 'Добавить'}
          </button>
        </form>
        {eventError && <p style={{ color: 'red', marginTop: 8 }}>{eventError}</p>}
      </section>

      {/* Список событий */}
      <section className="rs-panel" style={{ marginBottom: 20, padding: 22 }}>
        <h2 className="rs-section-title" style={{ marginBottom: 16 }}>События матча</h2>
        {events.length === 0 ? (
          <p style={{ color: 'var(--text-dim)' }}>Событий пока нет</p>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
            <thead>
              <tr style={{ borderBottom: '2px solid rgba(89,111,171,0.35)', textAlign: 'left' }}>
                <th style={{ padding: '8px', color: '#98a5cf' }}>Мин.</th>
                <th style={{ padding: '8px', color: '#98a5cf' }}>Тип</th>
                <th style={{ padding: '8px', color: '#98a5cf' }}>Игрок</th>
                <th style={{ padding: '8px', textAlign: 'right', color: '#98a5cf' }}>Действия</th>
              </tr>
            </thead>
            <tbody>
              {events.map((ev) => (
                <tr key={ev.id} style={{ borderBottom: '1px solid rgba(89,111,171,0.22)' }}>
                  <td style={{ padding: '0.4rem' }}>{ev.minute ?? '—'}&apos;</td>
                  <td style={{ padding: '0.4rem' }}>
                    <EventIcon type={ev.type} /> {eventTypeLabel(ev.type)}
                  </td>
                  <td style={{ padding: '0.4rem' }}>{ev.player?.nickname ?? ev.playerId ?? '—'}</td>
                  <td style={{ padding: '0.4rem', textAlign: 'right' }}>
                    <button
                      onClick={() => handleDeleteEvent(ev.id)}
                      style={{
                        background: 'transparent',
                        border: '1px solid #f44336',
                        color: '#f44336',
                        borderRadius: 4,
                        padding: '2px 8px',
                        fontSize: '0.8rem',
                        cursor: 'pointer',
                      }}
                      title="Удалить событие"
                    >
                      ✕
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {/* Завершение матча */}
      {match.status === 'IN_PROGRESS' && (
        <section className="rs-panel" style={{ padding: 22 }}>
          <h2 className="rs-section-title" style={{ marginBottom: 16 }}>Завершить матч</h2>
          <form onSubmit={handleFinish} style={{ display: 'flex', gap: '0.75rem', alignItems: 'flex-end', flexWrap: 'wrap' }}>
            <p style={{ width: '100%', margin: '0 0 8px', fontSize: 12, color: 'var(--text-dim)', lineHeight: 1.45 }}>
              Счёт как на поле: первое число — <b style={{ color: 'var(--text)' }}>команда 1</b> (сторона «1» в сетке),
              второе — <b style={{ color: 'var(--text)' }}>команда 2</b>. При 0:1 победа у команды 2; деньги получают только игроки победившей стороны.
            </p>
            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', marginBottom: 4 }}>Счёт команды 1</label>
              <input
                type="number"
                value={finishForm.team1Score}
                onChange={(e) => setFinishForm((p) => ({ ...p, team1Score: e.target.value }))}
                min={0}
                style={{ ...inputStyle, width: 70 }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', marginBottom: 4 }}>Счёт команды 2</label>
              <input
                type="number"
                value={finishForm.team2Score}
                onChange={(e) => setFinishForm((p) => ({ ...p, team2Score: e.target.value }))}
                min={0}
                style={{ ...inputStyle, width: 70 }}
              />
            </div>
            <button
              type="submit"
              disabled={finishMutation.isPending}
              className="rs-btn-primary"
              style={{ border: 'none', cursor: finishMutation.isPending ? 'not-allowed' : 'pointer', opacity: finishMutation.isPending ? 0.7 : 1, background: 'linear-gradient(135deg, #22c55e, #16a34a)' }}
            >
              {finishMutation.isPending ? 'Завершение...' : 'Завершить матч'}
            </button>
          </form>
          {finishError && <p style={{ color: 'red', marginTop: 8 }}>{finishError}</p>}
        </section>
      )}
    </div>
  );
}

function eventTypeLabel(type) {
  const map = { GOAL: 'Гол', ASSIST: 'Ассист', YELLOW_CARD: 'Жёлтая карточка', RED_CARD: 'Красная карточка' };
  return map[type] ?? type;
}

function EventIcon({ type }) {
  const icons = { GOAL: '⚽', ASSIST: '🅰️', YELLOW_CARD: '🟨', RED_CARD: '🟥' };
  return <span>{icons[type] ?? '•'}</span>;
}
