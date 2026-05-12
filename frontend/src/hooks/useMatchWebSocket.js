import { useEffect, useRef, useState } from 'react';
import { useAuthStore } from '../store/auth.store';
import api from '../services/api';
import { refreshSessionUser } from '../services/refreshSessionUser';

/**
 * Хук для подключения к WebSocket и подписки на события матча.
 * @param {string} matchId - ID матча
 * @returns {{ events: object[], score: { team1: number, team2: number }, participants: object[] }}
 */
export default function useMatchWebSocket(matchId) {
  const { token } = useAuthStore();
  const wsRef = useRef(null);
  const [events, setEvents] = useState([]);
  const [score, setScore] = useState({ team1: 0, team2: 0 });
  const [participants, setParticipants] = useState([]);

  // Загружаем начальные данные матча при монтировании
  useEffect(() => {
    if (!matchId) return;

    const loadMatchData = async () => {
      try {
        const response = await api.get(`/matches/${matchId}`);
        const match = response.data;
        
        // Устанавливаем начальный счет из результата матча или live счёта
        if (match.result) {
          setScore({
            team1: match.result.team1Score || 0,
            team2: match.result.team2Score || 0,
          });
        } else {
          // Используем live счёт матча, если результат ещё не создан
          setScore({
            team1: match.team1Score || 0,
            team2: match.team2Score || 0,
          });
        }
        
        // Устанавливаем начальные события
        if (match.events) {
          setEvents(match.events);
        }
        
        // Устанавливаем начальных участников
        if (match.participants) {
          setParticipants(match.participants.map(p => p.userId));
        }
      } catch (error) {
        console.error('Ошибка при загрузке данных матча:', error);
      }
    };

    loadMatchData();
  }, [matchId]);

  useEffect(() => {
    if (!matchId) return;

    const wsUrl = `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.host}/ws${token ? `?token=${token}` : ''}`;
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      // Подписываемся на матч
      ws.send(JSON.stringify({ type: 'JOIN_MATCH', matchId }));
    };

    ws.onmessage = (e) => {
      try {
        const message = JSON.parse(e.data);

        if (message.type === 'MATCH_EVENT') {
          // Проверяем, нет ли уже такого события в списке (по id или по комбинации playerId + minute + type)
          setEvents((prev) => {
            // Проверяем, есть ли уже такое событие
            const isDuplicate = prev.some(ev => 
              ev.id === message.event.id || 
              (ev.playerId === message.event.playerId && 
               ev.minute === message.event.minute && 
               ev.type === message.event.type)
            );
            if (isDuplicate) {
              return prev; // Не добавляем дубликат
            }
            return [...prev, message.event];
          });
          // Обновляем счёт из сообщения, если оно есть
          if (message.score) {
            setScore({
              team1: message.score.team1 || 0,
              team2: message.score.team2 || 0,
            });
          } else {
            // Для обратной совместимости: обновляем счёт при голе
            if (message.event.type === 'GOAL') {
              // Проверяем, есть ли side у события
              if (message.event.side === '1' || message.event.side === '2') {
                setScore((prev) => ({
                  ...prev,
                  [message.event.side === '1' ? 'team1' : 'team2']:
                    (prev[message.event.side === '1' ? 'team1' : 'team2'] || 0) + 1,
                }));
              } else {
                console.warn('Гол без указания стороны, требуется перезагрузка данных');
              }
            }
          }
        }

        if (message.type === 'MATCH_EVENT_DELETED') {
          // Удаляем событие из списка
          setEvents((prev) => prev.filter(ev => ev.id !== message.eventId));
          // Обновляем счёт из сообщения, если оно есть
          if (message.score) {
            setScore({
              team1: message.score.team1 || 0,
              team2: message.score.team2 || 0,
            });
          } else {
            console.warn('Событие удалено, требуется перезагрузка данных для обновления счёта');
          }
        }

        if (message.type === 'PLAYER_JOINED') {
          setParticipants((prev) => [...prev, message.userId]);
        }

        if (message.type === 'MATCH_FINISHED') {
          setScore({
            team1: message.result.team1Score || 0,
            team2: message.result.team2Score || 0,
          });
          refreshSessionUser();
        }

        if (message.type === 'MATCH_STATUS_CHANGED' && message.status === 'CANCELLED') {
          refreshSessionUser();
        }
      } catch {
        // Игнорируем невалидные сообщения
      }
    };

    return () => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'LEAVE_MATCH', matchId }));
        ws.close();
      }
    };
  }, [matchId, token]);

  return { events, score, participants };
}
