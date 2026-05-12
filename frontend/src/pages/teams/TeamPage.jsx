import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '../../store/auth.store';
import api from '../../services/api';
import RsHero from '../../components/RsHero';

/**
 * Загружает данные команды по ID.
 */
async function fetchTeam(id) {
  const { data } = await api.get(`/teams/${id}`);
  return data;
}

/**
 * Страница команды: состав, управление участниками, приглашения.
 */
export default function TeamPage() {
  const { id } = useParams();
  const { user } = useAuthStore();
  const queryClient = useQueryClient();

  // Состояние для отображения ссылки-приглашения
  const [inviteUrl, setInviteUrl] = useState(null);
  const [inviteLoading, setInviteLoading] = useState(false);
  const [editName, setEditName] = useState('');
  const [editOpen, setEditOpen] = useState(false);

  // Загружаем команду
  const { data: team, isLoading, isError } = useQuery({
    queryKey: ['team', id],
    queryFn: () => fetchTeam(id),
  });

  // Мутация: удалить участника
  const removeMutation = useMutation({
    mutationFn: (userId) => api.delete(`/teams/${id}/members/${userId}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['team', id] }),
  });

  const updateTeamMut = useMutation({
    mutationFn: (name) => api.patch(`/teams/${id}`, { name }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['team', id] });
      setEditOpen(false);
    },
  });

  const archiveTeamMut = useMutation({
    mutationFn: () => api.post(`/teams/${id}/archive`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['team', id] }),
  });

  const followTeamMut = useMutation({
    mutationFn: () => api.post(`/social/follow/team/${id}`),
  });

  // Получить ссылку-приглашение (только для капитана)
  async function handleGetInvite() {
    setInviteLoading(true);
    try {
      const { data } = await api.get(`/teams/${id}/invite`);
      // Формируем полный URL из кода приглашения
      const url = data.inviteUrl ?? `${window.location.origin}/teams/join/${data.inviteCode}`;
      setInviteUrl(url);
    } catch (error) {
      console.error('Ошибка при получении ссылки-приглашения команды:', error);
      alert(`Ошибка: ${error.response?.data?.message || error.message || 'Не удалось получить ссылку-приглашение'}`);
    } finally {
      setInviteLoading(false);
    }
  }

  if (isLoading) return <p style={{ padding: '1rem' }}>Загрузка...</p>;
  if (isError || !team) return <p style={{ padding: '1rem', color: 'red' }}>Команда не найдена</p>;

  // Определяем права на действия в команде.
  const isCaptain = user?.id === team.captainId;
  const members = team.members ?? [];
  const isTeamMember = !!user && members.some((m) => m.userId === user.id);
  const canGetInvite = isCaptain || isTeamMember;

  const archived = !!team.isArchived;

  const heroSubtitle = [team.city?.name, archived ? 'Архивная команда' : null].filter(Boolean).join(' · ');

  return (
    <div className="rs-page" style={{ maxWidth: 920 }}>
      <Link to="/teams" className="rs-page-link">← Все команды</Link>

      <RsHero
        eyebrow="Команда"
        title={team.name}
        subtitle={heroSubtitle || 'Карточка команды и состав'}
        right={(
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end' }}>
            {archived && (
              <span style={{
                display: 'inline-block',
                padding: '6px 12px',
                borderRadius: 10,
                background: 'rgba(244,67,54,0.15)',
                color: '#f87171',
                fontSize: 12,
                fontWeight: 800,
              }}
              >
                Архив
              </span>
            )}
            {team.rating != null && (
              <span style={{ padding: '6px 12px', borderRadius: 10, background: 'rgba(71,120,243,0.2)', color: '#93c5fd', fontSize: 13, fontWeight: 700 }}>
                Рейтинг: {team.rating}
              </span>
            )}
          </div>
        )}
      />

      {/* Основная информация */}
      <div className="rs-panel" style={{ marginTop: 20, padding: 20, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
        {team.city && <InfoRow label="Город" value={team.city.name ?? team.city} />}
        {team.captain && <InfoRow label="Капитан" value={team.captain.nickname ?? team.captainId} />}
        <InfoRow label="Участников" value={members.length} />
      </div>

      <div style={{ marginTop: 16, display: 'flex', flexWrap: 'wrap', gap: 10 }}>
        {user && !isCaptain && !archived && (
          <button
            type="button"
            onClick={() => followTeamMut.mutate()}
            disabled={followTeamMut.isPending}
            className="rs-btn-muted"
            style={{ cursor: 'pointer', border: 'none' }}
          >
            {followTeamMut.isSuccess ? '✓ Подписка на команду' : '➕ Подписаться на команду'}
          </button>
        )}
        {isCaptain && !archived && (
          <>
            <button
              type="button"
              onClick={() => { setEditName(team.name); setEditOpen(true); }}
              className="rs-btn-muted"
              style={{ cursor: 'pointer', border: 'none' }}
            >
              ✏️ Редактировать название
            </button>
            <button
              type="button"
              onClick={() => window.confirm('Архивировать команду? Она скроется из списков.') && archiveTeamMut.mutate()}
              disabled={archiveTeamMut.isPending}
              style={{
                padding: '10px 16px',
                borderRadius: 10,
                border: '1px solid rgba(248,113,113,0.45)',
                background: 'rgba(248,113,113,0.12)',
                color: '#fecaca',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              📦 В архив
            </button>
          </>
        )}
      </div>

      {editOpen && (
        <div className="rs-modal-backdrop" onClick={() => setEditOpen(false)}>
          <div className="rs-modal" onClick={(e) => e.stopPropagation()}>
            <h3 className="rs-modal-title">Название команды</h3>
            <input
              className="rs-input"
              style={{ width: '100%', marginBottom: 14, boxSizing: 'border-box' }}
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
            />
            {updateTeamMut.isError && (
              <p style={{ color: '#f87171', fontSize: 13 }}>{updateTeamMut.error?.response?.data?.message || 'Ошибка'}</p>
            )}
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button type="button" className="rs-btn-muted" onClick={() => setEditOpen(false)}>Отмена</button>
              <button
                type="button"
                className="rs-btn-primary"
                disabled={updateTeamMut.isPending || editName.trim().length < 2}
                onClick={() => updateTeamMut.mutate(editName.trim())}
              >
                Сохранить
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Кнопка получения ссылки-приглашения — только для капитана */}
      {canGetInvite && !archived && (
        <div className="rs-panel" style={{ marginTop: 18, padding: 18 }}>
          <button
            onClick={handleGetInvite}
            disabled={inviteLoading}
            className="rs-btn-primary"
            style={{ cursor: 'pointer', border: 'none' }}
          >
            {inviteLoading ? 'Загрузка...' : 'Получить ссылку-приглашение'}
          </button>

          {inviteUrl && (
            <div style={{ marginTop: 12, padding: 12, background: 'rgba(13,18,34,0.92)', borderRadius: 10, wordBreak: 'break-all', border: '1px solid rgba(89,111,171,0.35)' }}>
              <span style={{ fontSize: 12, color: '#98a5cf' }}>Ссылка для вступления: </span>
              <a href={inviteUrl} target="_blank" rel="noreferrer" style={{ fontSize: 13, color: '#93c5fd' }}>
                {inviteUrl}
              </a>
            </div>
          )}
        </div>
      )}

      {/* Список участников */}
      <section className="rs-panel" style={{ marginTop: 24, padding: 20 }}>
        <h2 style={{ color: 'var(--text)', margin: '0 0 16px', fontSize: 17 }}>Состав команды</h2>
        {members.length === 0 ? (
          <p style={{ color: 'var(--text-dim)' }}>Нет участников</p>
        ) : (
          <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {members.map((member) => {
              // Капитана не удаляем
              const isThisCaptain = member.userId === team.captainId;
              return (
                <li
                  key={member.userId}
                  style={{
                    padding: '12px 0',
                    borderBottom: '1px solid rgba(42,42,74,0.9)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <div>
                    <span style={{ fontWeight: isThisCaptain ? 600 : 400, color: 'var(--text)' }}>
                      {member.user?.nickname ?? member.userId}
                    </span>
                    {member.role && (
                      <span style={{ marginLeft: 8, fontSize: '0.8rem', color: 'var(--text-dim)' }}>
                        {roleLabel(member.role)}
                      </span>
                    )}
                    {isThisCaptain && (
                      <span style={{ marginLeft: 8, fontSize: '0.75rem', background: '#ff9800', color: 'var(--text)', padding: '0.1rem 0.4rem', borderRadius: 8 }}>
                        Капитан
                      </span>
                    )}
                  </div>

                  {/* Кнопка удаления — только для капитана и не для самого капитана */}
                  {isCaptain && !isThisCaptain && !archived && (
                    <button
                      onClick={() => {
                        if (window.confirm(`Удалить ${member.user?.nickname ?? member.userId} из команды?`)) {
                          removeMutation.mutate(member.userId);
                        }
                      }}
                      disabled={removeMutation.isPending}
                      style={{
                        padding: '6px 12px',
                        background: 'rgba(244,67,54,0.2)',
                        color: '#fecaca',
                        border: '1px solid rgba(248,113,113,0.45)',
                        borderRadius: 8,
                        cursor: 'pointer',
                        fontSize: 12,
                        fontWeight: 600,
                      }}
                    >
                      Удалить
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Ошибка удаления */}
      {removeMutation.isError && (
        <p style={{ color: '#f87171', marginTop: 12 }}>
          {removeMutation.error?.response?.data?.message ?? 'Ошибка удаления участника'}
        </p>
      )}
      {archiveTeamMut.isError && (
        <p style={{ color: '#f87171', marginTop: 12 }}>
          {archiveTeamMut.error?.response?.data?.message ?? 'Ошибка архивации'}
        </p>
      )}
    </div>
  );
}

/**
 * Строка с меткой и значением.
 */
function InfoRow({ label, value }) {
  return (
    <div>
      <span style={{ color: '#98a5cf', fontSize: 12 }}>{label}</span>
      <div style={{ color: 'var(--text)', fontSize: 15, fontWeight: 600, marginTop: 4 }}>{value}</div>
    </div>
  );
}

/**
 * Человекочитаемое название роли участника команды.
 */
function roleLabel(role) {
  const map = {
    PLAYER: 'Игрок',
    GOALKEEPER: 'Вратарь',
    DEFENDER: 'Защитник',
    MIDFIELDER: 'Полузащитник',
    FORWARD: 'Нападающий',
  };
  return map[role] ?? role;
}
