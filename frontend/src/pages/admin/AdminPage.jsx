import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../../services/api';
import RsHero from '../../components/RsHero';

// Названия вкладок панели администратора
const TABS = ['Пользователи', 'Выводы средств', 'Матчи', 'Турниры', 'Заявки организаторов', 'Промокоды', 'Уведомления', 'Статистика'];

// Главная страница панели администратора с 4 вкладками
export default function AdminPage() {
  const [activeTab, setActiveTab] = useState(0);

  return (
    <div className="rs-page" style={{ maxWidth: 1120, color: 'var(--text)' }}>
      <RsHero
        eyebrow="Администрирование"
        title="Панель администратора"
        subtitle="Пользователи, матчи, турниры, финансы, массовые уведомления в приложении и сводная аналитика."
      />

      <div style={{
        display: 'flex',
        gap: 8,
        marginBottom: 22,
        flexWrap: 'wrap',
        borderBottom: '1px solid rgba(89,111,171,0.35)',
        paddingBottom: 10,
      }}
      >
        {TABS.map((tab, i) => (
          <button
            key={tab}
            type="button"
            onClick={() => setActiveTab(i)}
            className={`rs-chip ${activeTab === i ? 'rs-chip-active' : ''}`}
            style={{
              cursor: 'pointer',
              border: activeTab === i ? undefined : '1px solid rgba(89,111,171,0.38)',
              background: activeTab === i ? undefined : 'rgba(17,24,46,0.82)',
              color: activeTab === i ? undefined : '#b6c0e6',
              fontWeight: activeTab === i ? 800 : 600,
            }}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Содержимое активной вкладки */}
      {activeTab === 0 && <UsersTab />}
      {activeTab === 1 && <WithdrawalsTab />}
      {activeTab === 2 && <MatchesTab />}
      {activeTab === 3 && <TournamentsTab />}
      {activeTab === 4 && <OrganizerRequestsTab />}
      {activeTab === 5 && <PromoTab />}
      {activeTab === 6 && <NotificationBroadcastTab />}
      {activeTab === 7 && <StatsTab />}
    </div>
  );
}

// Вкладка заявок на вывод средств
function WithdrawalsTab() {
  const queryClient = useQueryClient();

  const { data, isLoading, error } = useQuery({
    queryKey: ['admin-withdrawals'],
    queryFn: () => api.get('/admin/withdrawals').then(r => r.data),
  });

  const processMutation = useMutation({
    mutationFn: ({ id, decision }) => api.patch(`/admin/withdrawals/${id}`, { decision }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin-withdrawals'] }),
  });

  return (
    <div>
      {isLoading && <p style={{ color: 'var(--text-dim)' }}>Загрузка...</p>}
      {error && <p style={{ color: '#f44336' }}>Ошибка загрузки</p>}

      {data && data.length === 0 && (
        <div style={{ textAlign: 'center', padding: '40px 0', color: 'var(--text-dim)' }}>
          <div style={{ fontSize: 40, marginBottom: 12 }}>✅</div>
          <p>Нет заявок на вывод</p>
        </div>
      )}

      {data && data.length > 0 && (
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: 'var(--border-muted)' }}>
              <th style={thStyle}>Пользователь</th>
              <th style={thStyle}>Сумма</th>
              <th style={thStyle}>Описание</th>
              <th style={thStyle}>Дата</th>
              <th style={thStyle}>Действия</th>
            </tr>
          </thead>
          <tbody>
            {data.map(tx => (
              <tr key={tx.id} style={{ borderBottom: '1px solid var(--surface)' }}>
                <td style={tdStyle}>
                  <div style={{ fontWeight: 600, color: 'var(--text)' }}>{tx.user?.nickname}</div>
                  <div style={{ color: 'var(--text-dim)', fontSize: 12 }}>{tx.user?.email}</div>
                </td>
                <td style={tdStyle}>
                  <span style={{ color: '#f44336', fontWeight: 700 }}>{tx.amount.toFixed(2)} BYN</span>
                </td>
                <td style={{ ...tdStyle, color: 'var(--text-dim)', fontSize: 12 }}>{tx.description || '—'}</td>
                <td style={{ ...tdStyle, color: 'var(--text-dim)', fontSize: 12 }}>
                  {new Date(tx.createdAt).toLocaleString('ru-RU')}
                </td>
                <td style={tdStyle}>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      onClick={() => processMutation.mutate({ id: tx.id, decision: 'APPROVE' })}
                      disabled={processMutation.isPending}
                      style={btnStyle('#22c55e')}
                    >
                      ✓ Одобрить
                    </button>
                    <button
                      onClick={() => {
                        if (window.confirm(`Отклонить вывод ${tx.amount} BYN? Средства вернутся пользователю.`)) {
                          processMutation.mutate({ id: tx.id, decision: 'REJECT' });
                        }
                      }}
                      disabled={processMutation.isPending}
                      style={btnStyle('#f44336')}
                    >
                      ✗ Отклонить
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

// Вкладка управления пользователями
function UsersTab() {
  const [search, setSearch] = useState('');
  const queryClient = useQueryClient();

  // Загрузка списка пользователей с фильтрацией по поиску
  const { data, isLoading, error } = useQuery({
    queryKey: ['admin-users', search],
    queryFn: async () => {
      const d = await api.get('/admin/users', { params: { search } }).then((r) => r.data);
      if (Array.isArray(d)) return d;
      if (Array.isArray(d?.users)) return d.users;
      return [];
    },
  });

  // Мутация блокировки пользователя
  const blockMutation = useMutation({
    mutationFn: ({ id, reason }) => api.patch(`/admin/users/${id}/block`, { reason }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin-users'] }),
  });

  // Мутация разблокировки пользователя
  const unblockMutation = useMutation({
    mutationFn: (id) => api.patch(`/admin/users/${id}/unblock`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin-users'] }),
  });

  // Обработчик блокировки — запрашивает причину через prompt
  const handleBlock = (user) => {
    const reason = window.prompt(`Укажите причину блокировки пользователя "${user.nickname}":`);
    if (reason !== null && reason.trim()) {
      blockMutation.mutate({ id: user.id, reason: reason.trim() });
    }
  };

  return (
    <div>
      {/* Поле поиска по nickname/email */}
      <input
        type="text"
        placeholder="Поиск по никнейму или email..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        style={{
          width: '100%', padding: '0.5rem', marginBottom: '1rem',
          boxSizing: 'border-box', background: 'var(--surface-inset)', border: '1px solid var(--border-default)',
          borderRadius: 6, color: 'var(--text)', fontSize: 14,
        }}
      />

      {isLoading && <p>Загрузка...</p>}
      {error && <p style={{ color: 'red' }}>Ошибка загрузки пользователей</p>}

      {/* Таблица пользователей */}
      {data && (
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: 'var(--border-muted)' }}>
              <th style={thStyle}>Никнейм</th>
              <th style={thStyle}>Email</th>
              <th style={thStyle}>Организатор</th>
              <th style={thStyle}>Статус</th>
              <th style={thStyle}>Действия</th>
            </tr>
          </thead>
          <tbody>
            {data.map((user) => (
              <tr key={user.id} style={{ borderBottom: '1px solid var(--surface)' }}>
                <td style={tdStyle}>{user.nickname}</td>
                <td style={tdStyle}>{user.email}</td>
                <td style={tdStyle}>{user.isOrganizer ? '✓' : '—'}</td>
                <td style={tdStyle}>
                  <span style={{ color: user.isBlocked ? 'red' : 'green' }}>
                    {user.isBlocked ? 'Заблокирован' : 'Активен'}
                  </span>
                </td>
                <td style={tdStyle}>
                  {user.isBlocked ? (
                    <button
                      onClick={() => unblockMutation.mutate(user.id)}
                      disabled={unblockMutation.isPending}
                      style={btnStyle('#4caf50')}
                    >
                      Разблокировать
                    </button>
                  ) : (
                    <button
                      onClick={() => handleBlock(user)}
                      disabled={blockMutation.isPending}
                      style={btnStyle('#f44336')}
                    >
                      Заблокировать
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

// Вкладка управления матчами
function MatchesTab() {
  const queryClient = useQueryClient();

  // Загрузка всех матчей
  const { data, isLoading, error } = useQuery({
    queryKey: ['admin-matches'],
    queryFn: async () => {
      const d = await api.get('/admin/matches').then((r) => r.data);
      if (Array.isArray(d)) return d;
      if (Array.isArray(d?.matches)) return d.matches;
      return [];
    },
  });

  // Мутация удаления матча
  const deleteMutation = useMutation({
    mutationFn: (id) => api.delete(`/admin/matches/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin-matches'] }),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, body }) => api.patch(`/admin/matches/${id}`, body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin-matches'] }),
  });

  // Обработчик удаления с подтверждением
  const handleDelete = (match) => {
    if (window.confirm(`Удалить матч "${match.title}"? Это действие необратимо.`)) {
      deleteMutation.mutate(match.id);
    }
  };

  const handleEditMatch = (match) => {
    const title = window.prompt('Название матча (мин. 3 символа)', match.title);
    if (title === null) return;
    const iso = window.prompt('Дата/время в ISO 8601 (пусто — не менять)\nПример: 2026-06-01T18:00:00.000Z', '');
    if (iso === null) return;
    const body = {};
    if (title.trim().length >= 3) body.title = title.trim();
    if (iso.trim()) body.dateTime = iso.trim();
    if (Object.keys(body).length === 0) return;
    updateMutation.mutate({ id: match.id, body });
  };

  return (
    <div>
      {isLoading && <p>Загрузка...</p>}
      {error && <p style={{ color: 'red' }}>Ошибка загрузки матчей</p>}

      {/* Таблица матчей */}
      {data && (
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: 'var(--border-muted)' }}>
              <th style={thStyle}>Название</th>
              <th style={thStyle}>Статус</th>
              <th style={thStyle}>Дата и время</th>
              <th style={thStyle}>Организатор</th>
              <th style={thStyle}>Действия</th>
            </tr>
          </thead>
          <tbody>
            {data.map((match) => (
              <tr key={match.id} style={{ borderBottom: '1px solid var(--surface)' }}>
                <td style={tdStyle}>{match.title}</td>
                <td style={tdStyle}>{match.status}</td>
                <td style={tdStyle}>{new Date(match.dateTime).toLocaleString('ru-RU')}</td>
                <td style={tdStyle}>{match.organizer?.nickname ?? '—'}</td>
                <td style={tdStyle}>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      onClick={() => handleEditMatch(match)}
                      disabled={updateMutation.isPending || match.status === 'FINISHED' || match.status === 'CANCELLED'}
                      style={btnStyle('var(--accent-solid)')}
                    >
                      Изменить
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(match)}
                      disabled={deleteMutation.isPending}
                      style={btnStyle('#f44336')}
                    >
                      Удалить
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

// Вкладка управления турнирами
function TournamentsTab() {
  const queryClient = useQueryClient();

  // Загрузка всех турниров
  const { data, isLoading, error } = useQuery({
    queryKey: ['admin-tournaments'],
    queryFn: async () => {
      const d = await api.get('/admin/tournaments').then((r) => r.data);
      if (Array.isArray(d)) return d;
      if (Array.isArray(d?.tournaments)) return d.tournaments;
      return [];
    },
  });

  // Мутация удаления турнира
  const deleteMutation = useMutation({
    mutationFn: (id) => api.delete(`/admin/tournaments/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin-tournaments'] }),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, body }) => api.patch(`/admin/tournaments/${id}`, body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin-tournaments'] }),
  });

  // Обработчик удаления с подтверждением
  const handleDelete = (tournament) => {
    if (window.confirm(`Удалить турнир "${tournament.name}"? Это действие необратимо.`)) {
      deleteMutation.mutate(tournament.id);
    }
  };

  const handleEditTournament = (tournament) => {
    const name = window.prompt('Название турнира', tournament.name);
    if (name === null) return;
    const start = window.prompt('Старт (ISO, пусто — не менять)', tournament.startDate || '');
    if (start === null) return;
    const end = window.prompt('Окончание (ISO, пусто — не менять)', tournament.endDate || '');
    if (end === null) return;
    const body = {};
    if (name.trim().length >= 3) body.name = name.trim();
    if (start.trim()) body.startDate = start.trim();
    if (end.trim()) body.endDate = end.trim();
    if (Object.keys(body).length === 0) return;
    updateMutation.mutate({ id: tournament.id, body });
  };

  return (
    <div>
      {isLoading && <p>Загрузка...</p>}
      {error && <p style={{ color: 'red' }}>Ошибка загрузки турниров</p>}

      {/* Таблица турниров */}
      {data && (
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: 'var(--border-muted)' }}>
              <th style={thStyle}>Название</th>
              <th style={thStyle}>Статус</th>
              <th style={thStyle}>Команд</th>
              <th style={thStyle}>Действия</th>
            </tr>
          </thead>
          <tbody>
            {data.map((tournament) => (
              <tr key={tournament.id} style={{ borderBottom: '1px solid var(--surface)' }}>
                <td style={tdStyle}>{tournament.name}</td>
                <td style={tdStyle}>{tournament.status}</td>
                <td style={tdStyle}>{tournament.teamCount}</td>
                <td style={tdStyle}>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      onClick={() => handleEditTournament(tournament)}
                      disabled={updateMutation.isPending || tournament.status === 'FINISHED' || tournament.status === 'CANCELLED'}
                      style={btnStyle('var(--accent-solid)')}
                    >
                      Изменить
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(tournament)}
                      disabled={deleteMutation.isPending}
                      style={btnStyle('#f44336')}
                    >
                      Удалить
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

// Вкладка заявок на роль организатора
function OrganizerRequestsTab() {
  const queryClient = useQueryClient();

  // Загрузка PENDING заявок организаторов
  const { data, isLoading, error } = useQuery({
    queryKey: ['admin-organizer-requests'],
    queryFn: () => api.get('/admin/organizer-requests').then((r) => r.data),
  });

  // Мутация одобрения или отклонения заявки
  const reviewMutation = useMutation({
    mutationFn: ({ id, decision }) =>
      api.patch(`/admin/organizer-requests/${id}`, { decision }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin-organizer-requests'] }),
  });

  return (
    <div>
      {isLoading && <p>Загрузка...</p>}
      {error && <p style={{ color: 'red' }}>Ошибка загрузки заявок</p>}

      {/* Таблица заявок */}
      {data && data.length === 0 && <p>Нет ожидающих заявок</p>}
      {data && data.length > 0 && (
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ background: 'var(--border-muted)' }}>
              <th style={thStyle}>Никнейм</th>
              <th style={thStyle}>Email</th>
              <th style={thStyle}>Дата подачи</th>
              <th style={thStyle}>Действия</th>
            </tr>
          </thead>
          <tbody>
            {data.map((req) => (
              <tr key={req.id} style={{ borderBottom: '1px solid var(--surface)' }}>
                <td style={tdStyle}>{req.user?.nickname ?? '—'}</td>
                <td style={tdStyle}>{req.user?.email ?? '—'}</td>
                <td style={tdStyle}>{new Date(req.createdAt).toLocaleString('ru-RU')}</td>
                <td style={tdStyle}>
                  {/* Кнопка одобрения заявки */}
                  <button
                    onClick={() => reviewMutation.mutate({ id: req.id, decision: 'APPROVE' })}
                    disabled={reviewMutation.isPending}
                    style={{ ...btnStyle('#4caf50'), marginRight: '0.5rem' }}
                  >
                    Одобрить
                  </button>
                  {/* Кнопка отклонения заявки */}
                  <button
                    onClick={() => reviewMutation.mutate({ id: req.id, decision: 'REJECT' })}
                    disabled={reviewMutation.isPending}
                    style={btnStyle('#f44336')}
                  >
                    Отклонить
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

const NOTIF_TYPE_OPTIONS = [
  { value: 'SYSTEM', label: 'Системное (рекомендуется)' },
  { value: 'MATCH_UPDATE', label: 'Обновление матча' },
  { value: 'SOCIAL', label: 'Сообщество' },
];

// Массовая рассылка уведомлений в приложение (+ опционально email)
function NotificationBroadcastTab() {
  const [form, setForm] = useState({
    title: '',
    message: '',
    notificationType: 'SYSTEM',
    sendEmail: false,
    emailSubject: '',
  });
  const [result, setResult] = useState('');
  const [loading, setLoading] = useState(false);

  const inp = {
    width: '100%', padding: '10px 14px', background: 'rgba(16,22,42,0.92)',
    border: '1px solid rgba(89,111,171,0.42)', borderRadius: 10, color: 'var(--text)', fontSize: 14, outline: 'none', boxSizing: 'border-box',
  };

  const send = async () => {
    if (!form.message?.trim()) return;
    setLoading(true); setResult('');
    try {
      const payload = {
        message: form.message.trim(),
        title: form.title?.trim() || undefined,
        notificationType: form.notificationType,
        sendEmail: form.sendEmail,
        emailSubject: form.sendEmail ? (form.emailSubject?.trim() || 'Сообщение от RivalsSpace') : undefined,
      };
      const res = await api.post('/admin/broadcast', payload);
      const n = res.data?.notifications;
      const e = res.data?.email;
      let txt = `✅ Уведомления в приложении: создано ${n?.created ?? 0} записей для ${n?.recipients ?? 0} пользователей.`;
      if (e) {
        txt += ` Email: отправлено ${e.sent}/${e.total}, ошибок ${e.failed}.`;
        if (e.error) txt += ` (${e.error})`;
      }
      setResult(txt);
      setForm((f) => ({ ...f, title: '', message: '', emailSubject: '' }));
    } catch (err) {
      setResult('❌ ' + (err.response?.data?.message || err.message || 'Ошибка'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="rs-panel" style={{ padding: 24, maxWidth: 640 }}>
      <h3 className="rs-section-title" style={{ marginBottom: 8 }}>🔔 Рассылка уведомлений</h3>
      <p className="rs-muted" style={{ margin: '0 0 18px', fontSize: 13, lineHeight: 1.5 }}>
        Каждый активный пользователь получит запись в разделе «Уведомления» в приложении. Онлайн-пользователи также получат событие по WebSocket.
        При необходимости можно дублировать текст на email (медленнее, зависит от SMTP).
      </p>

      <div style={{ marginBottom: 12 }}>
        <div className="rs-muted" style={{ fontSize: 12, marginBottom: 4 }}>Заголовок (необязательно)</div>
        <input style={inp} placeholder="Например: Обновление правил турниров"
          value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} />
      </div>

      <div style={{ marginBottom: 12 }}>
        <div className="rs-muted" style={{ fontSize: 12, marginBottom: 4 }}>Текст уведомления *</div>
        <textarea style={{ ...inp, height: 130, resize: 'vertical' }}
          placeholder="Текст, который увидят пользователи в колокольчике..."
          value={form.message} onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))} />
      </div>

      <div style={{ marginBottom: 16 }}>
        <div className="rs-muted" style={{ fontSize: 12, marginBottom: 4 }}>Тип уведомления</div>
        <select style={inp} value={form.notificationType}
          onChange={(e) => setForm((f) => ({ ...f, notificationType: e.target.value }))}>
          {NOTIF_TYPE_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </div>

      <label style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12, cursor: 'pointer', color: '#c7d2fe', fontSize: 14 }}>
        <input type="checkbox" checked={form.sendEmail}
          onChange={(e) => setForm((f) => ({ ...f, sendEmail: e.target.checked }))} />
        Дублировать на email (тема ниже)
      </label>

      {form.sendEmail && (
        <div style={{ marginBottom: 16 }}>
          <div className="rs-muted" style={{ fontSize: 12, marginBottom: 4 }}>Тема письма</div>
          <input style={inp} placeholder="Тема для почты"
            value={form.emailSubject} onChange={(e) => setForm((f) => ({ ...f, emailSubject: e.target.value }))} />
        </div>
      )}

      <button type="button" onClick={send} disabled={loading || !form.message.trim()} className="rs-btn-primary" style={{ border: 'none', cursor: 'pointer' }}>
        {loading ? 'Отправка...' : 'Разослать уведомления'}
      </button>
      {result && (
        <p style={{ color: result.startsWith('✅') ? '#86efac' : '#fca5a5', marginTop: 14, fontSize: 13, lineHeight: 1.45 }}>
          {result}
        </p>
      )}
    </div>
  );
}

// Вкладка промокодов
function PromoTab() {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({ code: '', amount: '', maxUses: '1' });
  const [msg, setMsg] = useState('');

  const { data: promos = [] } = useQuery({
    queryKey: ['admin-promos'],
    queryFn: () => api.get('/promo/list').then(r => r.data),
  });

  const createMutation = useMutation({
    mutationFn: (data) => api.post('/promo/create', data),
    onSuccess: (res) => { setMsg(res.data.message); queryClient.invalidateQueries(['admin-promos']); setForm({ code: '', amount: '', maxUses: '1' }); },
    onError: (err) => setMsg(err.response?.data?.message || 'Ошибка'),
  });

  const deleteMutation = useMutation({
    mutationFn: (code) => api.delete(`/promo/${code}`),
    onSuccess: () => queryClient.invalidateQueries(['admin-promos']),
  });

  return (
    <div>
      <div style={{ background: 'var(--surface-inset)', borderRadius: 10, padding: 20, marginBottom: 20 }}>
        <h3 style={{ color: 'var(--text)', margin: '0 0 16px', fontSize: 14 }}>Создать промокод</h3>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div>
            <div style={{ color: 'var(--text-dim)', fontSize: 12, marginBottom: 4 }}>Код</div>
            <input style={{ padding: '8px 12px', background: 'var(--surface)', border: '1px solid var(--border-default)', borderRadius: 6, color: 'var(--text)', fontSize: 13, outline: 'none', textTransform: 'uppercase' }}
              placeholder="PROMO2026" value={form.code} onChange={e => setForm(f => ({ ...f, code: e.target.value.toUpperCase() }))} />
          </div>
          <div>
            <div style={{ color: 'var(--text-dim)', fontSize: 12, marginBottom: 4 }}>Сумма (BYN)</div>
            <input type="number" style={{ padding: '8px 12px', background: 'var(--surface)', border: '1px solid var(--border-default)', borderRadius: 6, color: 'var(--text)', fontSize: 13, outline: 'none', width: 100 }}
              placeholder="50" value={form.amount} onChange={e => setForm(f => ({ ...f, amount: e.target.value }))} />
          </div>
          <div>
            <div style={{ color: 'var(--text-dim)', fontSize: 12, marginBottom: 4 }}>Макс. использований</div>
            <input type="number" style={{ padding: '8px 12px', background: 'var(--surface)', border: '1px solid var(--border-default)', borderRadius: 6, color: 'var(--text)', fontSize: 13, outline: 'none', width: 80 }}
              value={form.maxUses} onChange={e => setForm(f => ({ ...f, maxUses: e.target.value }))} />
          </div>
          <button onClick={() => createMutation.mutate(form)} disabled={createMutation.isPending}
            style={btnStyle('#22c55e')}>Создать</button>
        </div>
        {msg && <p style={{ color: '#22c55e', fontSize: 13, marginTop: 8 }}>{msg}</p>}
      </div>

      {promos.length === 0 ? <p style={{ color: 'var(--text-dim)' }}>Промокодов нет</p> : (
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead><tr style={{ background: 'var(--border-muted)' }}>
            <th style={thStyle}>Код</th>
            <th style={thStyle}>Сумма</th>
            <th style={thStyle}>Использований</th>
            <th style={thStyle}>Создан</th>
            <th style={thStyle}>Действия</th>
          </tr></thead>
          <tbody>
            {promos.map(p => (
              <tr key={p.code} style={{ borderBottom: '1px solid var(--surface)' }}>
                <td style={{ ...tdStyle, fontFamily: 'monospace', color: 'var(--link-bright)', fontWeight: 700 }}>{p.code}</td>
                <td style={{ ...tdStyle, color: '#22c55e', fontWeight: 700 }}>{p.amount} BYN</td>
                <td style={tdStyle}>{p.uses} / {p.maxUses}</td>
                <td style={{ ...tdStyle, color: 'var(--text-dim)', fontSize: 12 }}>{new Date(p.createdAt).toLocaleString('ru-RU')}</td>
                <td style={tdStyle}>
                  <button onClick={() => window.confirm(`Удалить промокод ${p.code}?`) && deleteMutation.mutate(p.code)}
                    style={btnStyle('#f44336')}>Удалить</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

const TX_TYPE_RU = {
  DEPOSIT: 'Пополнение',
  WITHDRAWAL: 'Вывод',
  TOURNAMENT_RESERVE: 'Резерв призового (турнир)',
  ENTRY_FEE: 'Взнос',
  PRIZE: 'Приз',
  REFUND: 'Возврат',
  PLATFORM_FEE: 'Комиссия платформы',
  PROMO: 'Промокод',
  MATCH_ESCROW: 'Эскроу (матч)',
};

const TX_STATUS_RU = {
  PENDING: 'В ожидании',
  COMPLETED: 'Завершена',
  FAILED: 'Неуспешна',
};

const MATCH_STATUS_RU = {
  OPEN: 'Набор',
  IN_PROGRESS: 'Идёт',
  FINISHED: 'Завершён',
  CANCELLED: 'Отменён',
};

const MATCH_TYPE_RU = {
  FRIENDLY: 'Товарищеский',
  COMPETITIVE: 'Рейтинговый',
  TOURNAMENT: 'Турнирный',
};

const TOUR_STATUS_RU = {
  REGISTRATION: 'Регистрация',
  IN_PROGRESS: 'Идёт',
  FINISHED: 'Завершён',
  CANCELLED: 'Отменён',
};

function money(n) {
  if (n == null || Number.isNaN(Number(n))) return '0.00 BYN';
  return `${Number(n).toFixed(2)} BYN`;
}

function StatsTab() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['platform-stats'],
    queryFn: () => api.get('/admin/stats').then((r) => r.data),
  });

  if (isLoading) {
    return <p className="rs-muted">Загрузка сводной статистики…</p>;
  }
  if (error) {
    return (
      <p style={{ color: '#fca5a5' }}>
        Не удалось загрузить статистику: {error.response?.data?.message || error.message}
      </p>
    );
  }
  if (!data) return null;

  const cardStyle = {
    background: 'var(--panel-deep-gradient)',
    border: '1px solid rgba(89, 111, 171, 0.35)',
    borderRadius: 14,
    padding: 20,
  };

  const StatGrid = ({ items }) => (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: 12 }}>
      {items.map((it) => (
        <div key={it.label} style={{ background: 'var(--surface-inset)', borderRadius: 10, padding: '12px 14px' }}>
          <div className="rs-muted" style={{ fontSize: 11, marginBottom: 4 }}>{it.label}</div>
          <div style={{ color: it.color || 'var(--text)', fontSize: 22, fontWeight: 800 }}>{it.value}</div>
        </div>
      ))}
    </div>
  );

  const u = data.users || {};
  const fin = data.finance || {};
  const m = data.matches || {};
  const t = data.tournaments || {};
  const op = data.operations || {};
  const eng = data.engagement || {};

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <p className="rs-muted" style={{ fontSize: 12, margin: 0 }}>
        Снимок на: {data.generatedAt ? new Date(data.generatedAt).toLocaleString('ru-RU') : '—'}
      </p>

      <div style={cardStyle}>
        <h4 className="rs-section-title" style={{ marginBottom: 14 }}>👤 Пользователи</h4>
        <StatGrid items={[
          { label: 'Всего', value: u.total ?? '—' },
          { label: 'Активных (не заблокировано)', value: u.active ?? '—', color: '#86efac' },
          { label: 'Заблокировано', value: u.blocked ?? '—', color: '#fca5a5' },
          { label: 'Организаторов', value: u.organizers ?? '—' },
          { label: 'Админов', value: u.admins ?? '—' },
          { label: 'Регистраций за 7 дней', value: u.newLast7Days ?? '—', color: '#93c5fd' },
          { label: 'Регистраций за 30 дней', value: u.newLast30Days ?? '—', color: '#93c5fd' },
        ]}
        />
      </div>

      <div style={cardStyle}>
        <h4 className="rs-section-title" style={{ marginBottom: 14 }}>💰 Финансы платформы (по транзакциям и балансам)</h4>
        <StatGrid items={[
          { label: 'Всего пополнили (DEPOSIT, успешно)', value: money(fin.depositsCompletedTotal), color: '#4ade80' },
          { label: 'Выплачено на вывод (WITHDRAWAL, завершено)', value: money(fin.withdrawalsCompletedTotal), color: '#fb923c' },
          { label: 'Сумма в ожидающих выводах', value: money(fin.withdrawalsPendingAmount), color: '#fcd34d' },
          { label: 'Взносы (ENTRY_FEE)', value: money(fin.entryFeesCompletedTotal) },
          { label: 'Комиссия платформы', value: money(fin.platformFeesCompletedTotal), color: '#a78bfa' },
          { label: 'Призы игрокам', value: money(fin.prizesCompletedTotal) },
          { label: 'Возвраты', value: money(fin.refundsCompletedTotal) },
          { label: 'Промо-начисления', value: money(fin.promoCompletedTotal) },
          { label: 'Сумма балансов пользователей', value: money(fin.userBalancesSum), color: '#38bdf8' },
          { label: 'Заморожено на балансах', value: money(fin.userFrozenBalancesSum), color: '#fde047' },
        ]}
        />
        <p className="rs-muted" style={{ fontSize: 12, marginTop: 12, lineHeight: 1.45 }}>
          «Заработали» в смысле комиссий смотрите в «Комиссия платформы». Пополнения и выводы — отдельные потоки;
          сравнение с суммой балансов показывает, сколько средств сейчас на кошельках в системе.
        </p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16 }}>
        <div style={cardStyle}>
          <h4 className="rs-section-title" style={{ marginBottom: 12 }}>⚽ Матчи</h4>
          <StatGrid items={[
            { label: 'Всего', value: m.total ?? '—' },
            { label: 'Завершено', value: m.finished ?? '—' },
          ]}
          />
          <div style={{ marginTop: 12 }}>
            <div className="rs-muted" style={{ fontSize: 11, marginBottom: 6 }}>По статусу</div>
            {Object.entries(m.byStatus || {}).map(([k, v]) => (
              <div key={k} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, padding: '4px 0', borderBottom: '1px solid rgba(89,111,171,0.2)' }}>
                <span>{MATCH_STATUS_RU[k] || k}</span>
                <span style={{ fontWeight: 700 }}>{v}</span>
              </div>
            ))}
          </div>
          <div style={{ marginTop: 12 }}>
            <div className="rs-muted" style={{ fontSize: 11, marginBottom: 6 }}>По типу</div>
            {Object.entries(m.byType || {}).map(([k, v]) => (
              <div key={k} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, padding: '4px 0', borderBottom: '1px solid rgba(89,111,171,0.2)' }}>
                <span>{MATCH_TYPE_RU[k] || k}</span>
                <span style={{ fontWeight: 700 }}>{v}</span>
              </div>
            ))}
          </div>
        </div>

        <div style={cardStyle}>
          <h4 className="rs-section-title" style={{ marginBottom: 12 }}>🏆 Турниры и прочее</h4>
          <StatGrid items={[
            { label: 'Турниров всего', value: t.total ?? '—' },
            { label: 'Команд в базе', value: (data.teams?.total) ?? '—' },
            { label: 'Архивных команд', value: (data.teams?.archived) ?? '—' },
            { label: 'Площадок', value: (data.venues?.total) ?? '—' },
            { label: 'Заявок организаторов (ожид.)', value: op.organizerRequestsPending ?? '—' },
            { label: 'Заявок на вывод (ожид.)', value: op.withdrawalsPendingCount ?? '—' },
            { label: 'Записей участников в матчах', value: eng.matchParticipantRecords ?? '—' },
            { label: 'Уведомлений в БД', value: eng.notificationsStored ?? '—' },
          ]}
          />
          <div style={{ marginTop: 12 }}>
            <div className="rs-muted" style={{ fontSize: 11, marginBottom: 6 }}>Турниры по статусу</div>
            {Object.entries(t.byStatus || {}).map(([k, v]) => (
              <div key={k} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, padding: '4px 0', borderBottom: '1px solid rgba(89,111,171,0.2)' }}>
                <span>{TOUR_STATUS_RU[k] || k}</span>
                <span style={{ fontWeight: 700 }}>{v}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div style={cardStyle}>
        <h4 className="rs-section-title" style={{ marginBottom: 12 }}>📑 Все типы транзакций (тип × статус)</h4>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ borderBottom: '1px solid rgba(89,111,171,0.35)' }}>
                <th style={{ textAlign: 'left', padding: 8, color: '#98a5cf' }}>Тип</th>
                <th style={{ textAlign: 'left', padding: 8, color: '#98a5cf' }}>Статус</th>
                <th style={{ textAlign: 'right', padding: 8, color: '#98a5cf' }}>Шт.</th>
                <th style={{ textAlign: 'right', padding: 8, color: '#98a5cf' }}>Сумма</th>
              </tr>
            </thead>
            <tbody>
              {(data.transactionsBreakdown || []).map((row, idx) => (
                <tr key={`${row.type}-${row.status}-${idx}`} style={{ borderBottom: '1px solid rgba(89,111,171,0.15)' }}>
                  <td style={{ padding: 8 }}>{TX_TYPE_RU[row.type] || row.type}</td>
                  <td style={{ padding: 8 }}>{TX_STATUS_RU[row.status] || row.status}</td>
                  <td style={{ padding: 8, textAlign: 'right' }}>{row.count}</td>
                  <td style={{ padding: 8, textAlign: 'right', fontWeight: 600 }}>{money(row.amountSum)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// Вспомогательные стили для таблиц
const thStyle = {
  padding: '0.5rem 0.75rem',
  textAlign: 'left',
  fontWeight: 600,
  borderBottom: '2px solid var(--border-default)',
  color: 'var(--text-soft)',
  fontSize: 13,
};

const tdStyle = {
  padding: '0.5rem 0.75rem',
  verticalAlign: 'middle',
  borderBottom: '1px solid var(--surface)',
  color: 'var(--muted)',
  fontSize: 13,
};

// Генератор стиля кнопки по цвету
const btnStyle = (color) => ({
  padding: '0.3rem 0.75rem',
  background: color,
  color: 'var(--text)',
  border: 'none',
  borderRadius: 4,
  cursor: 'pointer',
  fontSize: '0.85rem',
});
