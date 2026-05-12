import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../services/api';
import RsHero from '../components/RsHero';

const TYPE_ICONS = {
  MATCH_INVITE: '⚽',
  TEAM_INVITE: '👥',
  MATCH_UPDATE: '🔔',
  MATCH_REMINDER: '⏰',
  ACHIEVEMENT: '🏅',
  SOCIAL: '💬',
  ORGANIZER_REQUEST: '🏟️',
  SYSTEM: '⚙️',
};

export default function NotificationsPage() {
  const queryClient = useQueryClient();

  const { data: notifications = [], isLoading } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => api.get('/notifications').then(r => r.data),
  });

  const readMutation = useMutation({
    mutationFn: (id) => api.patch(`/notifications/${id}/read`),
    onSuccess: () => queryClient.invalidateQueries(['notifications']),
  });

  const readAll = async () => {
    const unread = notifications.filter(n => !n.isRead);
    await Promise.all(unread.map(n => api.patch(`/notifications/${n.id}/read`)));
    queryClient.invalidateQueries(['notifications']);
  };

  const unreadCount = notifications.filter(n => !n.isRead).length;

  const titleEl = unreadCount > 0 ? (
    <>
      🔔 Уведомления{' '}
      <span style={{ background: '#f44336', color: 'var(--text)', fontSize: 12, padding: '4px 10px', borderRadius: 10, marginLeft: 8, fontWeight: 800, verticalAlign: 'middle' }}>
        {unreadCount}
      </span>
    </>
  )
    : '🔔 Уведомления';

  return (
    <div className="rs-page" style={{ maxWidth: 720, color: 'var(--text)' }}>
      <RsHero
        eyebrow="Активность"
        title={titleEl}
        subtitle="Приглашения, напоминания и сообщения платформы."
        right={
          unreadCount > 0 ? (
            <button type="button" className="rs-btn-muted" style={{ cursor: 'pointer', borderStyle: 'solid' }} onClick={readAll}>
              Прочитать все
            </button>
          ) : null
        }
      />

      {isLoading && <p style={{ color: 'var(--text-dim)' }}>Загрузка...</p>}

      {!isLoading && notifications.length === 0 && (
        <div style={{ textAlign: 'center', padding: '60px 24px', background: 'var(--surface)', border: '1px solid var(--border-muted)', borderRadius: 16 }}>
          <div style={{ fontSize: 48, marginBottom: 12 }}>🔔</div>
          <p style={{ color: 'var(--text-dim)' }}>Уведомлений пока нет</p>
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {notifications.map(n => (
          <div
            key={n.id}
            onClick={() => !n.isRead && readMutation.mutate(n.id)}
            style={{
              background: n.isRead ? 'var(--surface)' : 'var(--surface)',
              border: `1px solid ${n.isRead ? 'var(--border-muted)' : 'var(--accent-solid)'}`,
              borderRadius: 12, padding: '14px 18px',
              display: 'flex', gap: 14, alignItems: 'flex-start',
              cursor: n.isRead ? 'default' : 'pointer',
              transition: 'border-color 0.2s',
            }}
          >
            <div style={{
              width: 40, height: 40, borderRadius: 10, flexShrink: 0,
              background: n.isRead ? 'var(--surface-inset)' : '#0f346033',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 18,
            }}>
              {TYPE_ICONS[n.type] || '🔔'}
            </div>
            <div style={{ flex: 1 }}>
              <p style={{ color: n.isRead ? 'var(--text-soft)' : 'var(--text)', margin: '0 0 4px', fontSize: 14, lineHeight: 1.4 }}>
                {n.message}
              </p>
              <span style={{ color: 'var(--text-dim)', fontSize: 12 }}>
                {new Date(n.createdAt).toLocaleString('ru-RU')}
              </span>
            </div>
            {!n.isRead && (
              <div style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--accent-solid)', flexShrink: 0, marginTop: 6 }} />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
