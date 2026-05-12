import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '../store/auth.store';
import api from '../services/api';

const REACTION_TYPES = [
  { type: 'LIKE', icon: '❤️', label: 'Лайк' },
  { type: 'CLAP', icon: '👏', label: 'Аплодисменты' },
  { type: 'FIRE', icon: '🔥', label: 'Огонь' },
];

/**
 * Комментарии и реакции для матча или турнира.
 */
export default function SocialPanel({ matchId, tournamentId }) {
  const { user } = useAuthStore();
  const queryClient = useQueryClient();
  const [body, setBody] = useState('');

  const targetKind = matchId ? 'MATCH' : 'TOURNAMENT';
  const targetId = matchId || tournamentId;

  const commentParams = matchId ? { matchId } : { tournamentId };

  const { data: commentsData, isLoading: commentsLoading } = useQuery({
    queryKey: ['social-comments', matchId || tournamentId],
    queryFn: () => api.get('/social/comments', { params: { ...commentParams, limit: 40 } }).then((r) => r.data),
  });

  const { data: reactionData } = useQuery({
    queryKey: ['social-reactions', targetKind, targetId],
    queryFn: () => api.get('/social/reactions', { params: { targetKind, targetId } }).then((r) => r.data),
  });

  const toggleReaction = useMutation({
    mutationFn: (type) => api.post('/social/reactions/toggle', { targetKind, targetId, type }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['social-reactions', targetKind, targetId] });
    },
  });

  const addComment = useMutation({
    mutationFn: () => api.post('/social/comments', { ...commentParams, body }),
    onSuccess: () => {
      setBody('');
      queryClient.invalidateQueries({ queryKey: ['social-comments', matchId || tournamentId] });
    },
  });

  const deleteComment = useMutation({
    mutationFn: (id) => api.delete(`/social/comments/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['social-comments', matchId || tournamentId] });
    },
  });

  const comments = commentsData?.comments ?? [];
  const counts = reactionData?.counts ?? {};
  const mine = new Set(reactionData?.mine ?? []);

  return (
    <div className="rs-panel" style={{ padding: 22, marginTop: 20 }}>
      <h2 className="rs-section-title">💬 Обсуждение</h2>
      <p className="rs-muted" style={{ marginTop: 4, marginBottom: 16, fontSize: 13 }}>
        Реакции и комментарии видны всем игрокам.
      </p>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginBottom: 18 }}>
        {REACTION_TYPES.map(({ type, icon, label }) => {
          const active = mine.has(type);
          const n = counts[type] || 0;
          return (
            <button
              key={type}
              type="button"
              disabled={!user || toggleReaction.isPending}
              onClick={() => user && toggleReaction.mutate(type)}
              className={`rs-chip ${active ? 'rs-chip-active' : ''}`}
              title={label}
            >
              <span>{icon}</span>
              <span style={{ fontSize: 12, fontWeight: 700 }}>{n}</span>
            </button>
          );
        })}
      </div>

      {user && (
        <div style={{ marginBottom: 18 }}>
          <textarea
            className="rs-input rs-textarea"
            rows={3}
            placeholder="Написать комментарий..."
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
          <button
            type="button"
            className="rs-btn-primary"
            style={{ marginTop: 10 }}
            disabled={!body.trim() || addComment.isPending}
            onClick={() => addComment.mutate()}
          >
            Отправить
          </button>
        </div>
      )}

      {commentsLoading && <p className="rs-muted">Загрузка комментариев…</p>}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {comments.map((c) => (
          <div key={c.id} className="rs-panel-soft" style={{ padding: '12px 14px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
              <div>
                <span style={{ fontWeight: 700, color: '#dbe4ff' }}>{c.user?.nickname || 'Игрок'}</span>
                <span className="rs-muted" style={{ marginLeft: 8, fontSize: 11 }}>
                  {new Date(c.createdAt).toLocaleString('ru-RU')}
                </span>
              </div>
              {user && (user.id === c.userId || user.isAdmin) && (
                <button
                  type="button"
                  className="rs-btn-ghost"
                  onClick={() => deleteComment.mutate(c.id)}
                >
                  Удалить
                </button>
              )}
            </div>
            <p style={{ margin: '8px 0 0', color: '#b8c4e8', fontSize: 14, lineHeight: 1.45, whiteSpace: 'pre-wrap' }}>
              {c.body}
            </p>
          </div>
        ))}
      </div>
      {!commentsLoading && comments.length === 0 && (
        <p className="rs-muted" style={{ textAlign: 'center', padding: '20px 0' }}>Пока нет комментариев — будьте первым!</p>
      )}
    </div>
  );
}
