import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../services/api';
import { refreshSessionUser } from '../services/refreshSessionUser';

const EVENT_TYPES = [
  { value: 'GOAL', label: 'Гол' },
  { value: 'ASSIST', label: 'Ассист' },
  { value: 'YELLOW_CARD', label: 'Жёлтая карточка' },
  { value: 'RED_CARD', label: 'Красная карточка' },
  { value: 'SUBSTITUTION', label: 'Замена' },
];

export default function TournamentScoreModal({
  tournamentId,
  tournamentMatchId,
  matchTitle,
  matchParticipants = [],
  onClose,
}) {
  const [s1, setS1] = useState('');
  const [s2, setS2] = useState('');
  const [events, setEvents] = useState([]);
  const [localError, setLocalError] = useState('');
  const queryClient = useQueryClient();
  const players = matchParticipants
    .filter((p) => p?.user?.id)
    .map((p) => ({
      id: p.user.id,
      label: p.user.nickname || p.team?.name || p.user.id,
    }));
  const canProtocol = players.length > 0;

  const mutation = useMutation({
    mutationFn: async () => {
      const team1Score = Number(s1);
      const team2Score = Number(s2);
      const totalGoals = team1Score + team2Score;

      if (canProtocol && totalGoals > 0 && events.length === 0) {
        throw new Error('Добавьте хотя бы одно событие протокола перед сохранением счёта');
      }

      if (canProtocol) {
        for (const ev of events) {
          if (!ev.playerId || ev.minute === '' || ev.minute == null) {
            throw new Error('Для каждого события укажите игрока и минуту');
          }
          await api.post(`/tournaments/${tournamentId}/matches/${tournamentMatchId}/events`, {
            type: ev.type,
            playerId: ev.playerId,
            minute: Number(ev.minute),
            relatedPlayerId: ev.relatedPlayerId || undefined,
          });
        }
      }

      return api.patch(`/tournaments/${tournamentId}/matches/${tournamentMatchId}`, {
        team1Score,
        team2Score,
      });
    },
    onSuccess: async () => {
      queryClient.invalidateQueries({ queryKey: ['tournament', tournamentId] });
      await refreshSessionUser();
      onClose();
    },
    onError: (err) => {
      setLocalError(err?.message || err?.response?.data?.message || 'Ошибка сохранения');
    },
  });

  const addEvent = () => {
    setEvents((prev) => [
      ...prev,
      {
        type: 'GOAL',
        playerId: players[0]?.id || '',
        minute: '',
        relatedPlayerId: '',
      },
    ]);
  };

  const updateEvent = (idx, patch) => {
    setEvents((prev) => prev.map((ev, i) => (i === idx ? { ...ev, ...patch } : ev)));
  };

  const removeEvent = (idx) => {
    setEvents((prev) => prev.filter((_, i) => i !== idx));
  };

  return (
    <div className="rs-modal-backdrop" onClick={onClose}>
      <div className="rs-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 720 }}>
        <h3 className="rs-modal-title">Внести счёт</h3>
        <p className="rs-muted" style={{ fontSize: 13, marginBottom: 14 }}>{matchTitle}</p>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 16 }}>
          <input
            className="rs-input"
            type="number"
            min={0}
            placeholder="К1"
            value={s1}
            onChange={(e) => setS1(e.target.value)}
          />
          <span style={{ color: '#8896c4' }}>:</span>
          <input
            className="rs-input"
            type="number"
            min={0}
            placeholder="К2"
            value={s2}
            onChange={(e) => {
              setS2(e.target.value);
              setLocalError('');
            }}
          />
        </div>
        {!canProtocol && (
          <p style={{ color: '#fcd34d', fontSize: 12, marginBottom: 12, lineHeight: 1.45 }}>
            В матче нет заявленных игроков (только после пополнения состава команд матч узнаёт участников для протокола). Можно сохранить только счёт или обновите сетку после того, как в команды вступят игроки.
          </p>
        )}
        <div style={{ marginBottom: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <strong style={{ color: '#dbeafe', fontSize: 13 }}>Протокол матча</strong>
          {canProtocol && (
            <button type="button" className="rs-btn-muted" onClick={addEvent}>+ Добавить событие</button>
          )}
        </div>
        <div style={{ maxHeight: 220, overflow: 'auto', display: 'grid', gap: 8, marginBottom: 12 }}>
          {canProtocol && events.length === 0 && (
            <div style={{ color: '#8da2d0', fontSize: 12 }}>
              Добавьте события (голы, карточки, ассисты). Сохранение счёта без протокола при голах запрещено.
            </div>
          )}
          {events.map((ev, idx) => (
            <div key={`event-${idx}`} style={{ border: '1px solid #2d3f66', borderRadius: 8, padding: 8, display: 'grid', gridTemplateColumns: '1.3fr 1fr .7fr auto', gap: 8, alignItems: 'center' }}>
              <select
                className="rs-input"
                value={ev.type}
                onChange={(e) => updateEvent(idx, { type: e.target.value })}
              >
                {EVENT_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
              <select
                className="rs-input"
                value={ev.playerId}
                onChange={(e) => updateEvent(idx, { playerId: e.target.value })}
              >
                <option value="">Игрок</option>
                {players.map((p) => (
                  <option key={p.id} value={p.id}>{p.label}</option>
                ))}
              </select>
              <input
                className="rs-input"
                type="number"
                min={0}
                placeholder="мин"
                value={ev.minute}
                onChange={(e) => updateEvent(idx, { minute: e.target.value })}
              />
              <button type="button" className="rs-btn-muted" onClick={() => removeEvent(idx)}>✕</button>
            </div>
          ))}
        </div>
        {(mutation.isError || localError) && (
          <p style={{ color: '#f87171', fontSize: 13, marginBottom: 8 }}>
            {localError || mutation.error?.response?.data?.message || 'Ошибка'}
          </p>
        )}
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
          <button type="button" className="rs-btn-muted" onClick={onClose}>Отмена</button>
          <button
            type="button"
            className="rs-btn-primary"
            disabled={mutation.isPending || s1 === '' || s2 === ''}
            onClick={() => mutation.mutate()}
          >
            Сохранить
          </button>
        </div>
      </div>
    </div>
  );
}
