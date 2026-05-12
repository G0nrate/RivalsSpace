import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '../../store/auth.store';
import api from '../../services/api';
import DepositModal from '../../components/DepositModal';
import WithdrawModal from '../../components/WithdrawModal';
import RsHero from '../../components/RsHero';

function PromoInput({ onSuccess }) {
  const { setUser, user } = useAuthStore();
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState('');
  const [loading, setLoading] = useState(false);

  const apply = async () => {
    if (!code.trim()) return;
    setLoading(true); setMsg('');
    try {
      const res = await api.post('/promo/apply', { code: code.trim() });
      setUser({ ...user, balance: res.data.balance });
      setMsg('✅ ' + res.data.message);
      setCode('');
      onSuccess(res.data.balance);
    } catch (err) {
      setMsg('❌ ' + (err.response?.data?.message || 'Ошибка'));
    } finally { setLoading(false); }
  };

  return (
    <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
      <input
        style={{ flex: 1, minWidth: 160, padding: '10px 14px', background: 'var(--surface-inset)', border: '1px solid var(--border-default)', borderRadius: 8, color: 'var(--text)', fontSize: 14, outline: 'none', textTransform: 'uppercase', letterSpacing: 2 }}
        placeholder="ВВЕДИТЕ КОД"
        value={code}
        onChange={e => setCode(e.target.value.toUpperCase())}
        onKeyDown={e => e.key === 'Enter' && apply()}
      />
      <button onClick={apply} disabled={loading || !code.trim()}
        style={{ padding: '10px 20px', background: '#7c3aed', color: 'var(--text)', border: 'none', borderRadius: 8, fontWeight: 700, cursor: 'pointer', fontSize: 14 }}>
        {loading ? '...' : 'Применить'}
      </button>
      {msg && <span style={{ fontSize: 13, color: msg.startsWith('✅') ? '#22c55e' : '#f44336', width: '100%' }}>{msg}</span>}
    </div>
  );
}

const s = {
  page: { maxWidth: 860, margin: '0 auto', padding: '28px 16px 36px', color: 'var(--text)' },
  card: {
    background: 'var(--panel-deep-gradient-soft)',
    border: '1px solid rgba(89, 111, 171, 0.35)',
    borderRadius: 14,
    padding: 24,
    marginBottom: 20,
    boxShadow: '0 10px 24px rgba(7, 11, 24, 0.24)',
  },
  label: { color: 'var(--muted)', fontSize: 12, marginBottom: 4, display: 'block' },
  inp: {
    width: '100%', padding: '10px 14px', background: 'var(--input-bg)',
    border: '1px solid var(--input-border)', borderRadius: 10, color: 'var(--text)',
    fontSize: 14, outline: 'none', boxSizing: 'border-box', marginBottom: 12,
  },
  btn: (color = 'var(--accent-solid)') => ({
    padding: '10px 20px', background: color === 'var(--accent-solid)' ? 'linear-gradient(135deg, #4778f3, #7c3aed)' : color, color: 'var(--on-primary)',
    border: 'none', borderRadius: 10, fontSize: 14, fontWeight: 700,
    cursor: 'pointer',
  }),
  stat: { textAlign: 'center', padding: '12px 8px' },
  statNum: { fontSize: 24, fontWeight: 700, color: 'var(--text)' },
  statLabel: { fontSize: 11, color: 'var(--text-dim)', marginTop: 2 },
};

const TX_LABELS = {
  DEPOSIT: { label: 'Пополнение', color: '#22c55e' },
  WITHDRAWAL: { label: 'Вывод', color: '#f44336' },
  TOURNAMENT_RESERVE: { label: 'Резерв призового фонда (турнир)', color: '#fb923c' },
  ENTRY_FEE: { label: 'Взнос', color: '#f59e0b' },
  PRIZE: { label: 'Приз', color: '#22c55e' },
  REFUND: { label: 'Возврат', color: '#22c55e' },
  PLATFORM_FEE: { label: 'Комиссия', color: 'var(--text-dim)' },
  PROMO: { label: 'Промо', color: '#a78bfa' },
  MATCH_ESCROW: { label: 'Эскроу (матч)', color: '#94a3b8' },
};

function txBalanceDelta(tx) {
  const a = Number(tx.balanceAfter);
  const b = Number(tx.balanceBefore);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return a - b;
}

/** Подпись строки: приоритет описания с бэка, иначе тип; знак/сумма — по фактическому движению баланса */
function txRowTitle(tx) {
  if (tx.description && String(tx.description).trim()) return String(tx.description).trim();
  return (TX_LABELS[tx.type] || { label: tx.type }).label;
}

export default function ProfilePage() {
  const navigate = useNavigate();
  const { user, logout, setUser } = useAuthStore();
  const queryClient = useQueryClient();

  const [form, setForm] = useState({
    nickname: user?.nickname || '',
    fullName: user?.fullName || '',
    age: user?.age || '',
    position: user?.position || '',
    cityId: user?.cityId || '',
    height: user?.height || '',
    weight: user?.weight || '',
  });
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState('');
  const [showDeposit, setShowDeposit] = useState(false);
  const [showWithdraw, setShowWithdraw] = useState(false);
  const [toast, setToast] = useState('');
  const [showSecurity, setShowSecurity] = useState(false);
  const [secForm, setSecForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '', newEmail: '', emailPassword: '' });
  const [secError, setSecError] = useState('');
  const [secLoading, setSecLoading] = useState(false);

  const { data: transactions = [] } = useQuery({
    queryKey: ['transactions'],
    queryFn: () => api.get('/users/me/transactions').then(r => r.data),
  });

  const { data: stats } = useQuery({
    queryKey: ['myStats'],
    queryFn: () => api.get('/users/me').then(r => r.data.playerStats),
  });

  const { data: reputation, isLoading: repLoading } = useQuery({
    queryKey: ['myReputation'],
    queryFn: () => api.get('/users/me/reputation').then((r) => r.data),
    enabled: !!user,
  });

  const { data: cities = [] } = useQuery({
    queryKey: ['cities'],
    queryFn: () => api.get('/cities').then(r => r.data),
  });

  const {
    data: dashboard,
    isLoading: dashboardLoading,
    isError: dashboardError,
    error: dashboardErr,
    refetch: refetchDashboard,
  } = useQuery({
    queryKey: ['myDashboard'],
    queryFn: () => api.get('/users/me/dashboard').then((r) => r.data),
    enabled: !!user,
  });

  const handleChange = (e) => setForm(f => ({ ...f, [e.target.name]: e.target.value }));

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true); setSaveMsg('');
    try {
      const res = await api.patch('/users/me', {
        ...form,
        age: form.age ? parseInt(form.age) : null,
        position: form.position || null,
      });
      setUser(res.data);
      setSaveMsg('Сохранено ✓');
      setTimeout(() => setSaveMsg(''), 2000);
    } catch (err) {
      setSaveMsg(err.response?.data?.message || 'Ошибка');
    } finally { setSaving(false); }
  };

  const handleAvatarChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const res = await api.post('/users/me/avatar', { fileData: reader.result });
        setUser(res.data);
      } catch (error) {
        console.error('Ошибка при загрузке аватара:', error);
        alert(`Ошибка: ${error.response?.data?.message || error.message || 'Не удалось загрузить аватар'}`);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleOrgRequest = async () => {
    try {
      await api.post('/users/me/organizer-request');
      showToast('Заявка отправлена на рассмотрение');
    } catch (err) {
      showToast(err.response?.data?.message || 'Ошибка');
    }
  };

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  const handleDepositClose = (amount) => {
    setShowDeposit(false);
    if (amount) {
      showToast(`✅ Баланс пополнен на ${amount} BYN`);
      queryClient.invalidateQueries(['transactions']);
    }
  };

  const handleWithdrawClose = (amount) => {
    setShowWithdraw(false);
    if (amount) {
      showToast(`📤 Заявка на вывод ${amount} BYN создана`);
      queryClient.invalidateQueries(['transactions']);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setSecError('');
    if (secForm.newPassword !== secForm.confirmPassword) {
      setSecError('Пароли не совпадают'); return;
    }
    setSecLoading(true);
    try {
      await api.patch('/users/me/password', {
        currentPassword: secForm.currentPassword,
        newPassword: secForm.newPassword,
      });
      showToast('✅ Пароль изменён');
      setSecForm(f => ({ ...f, currentPassword: '', newPassword: '', confirmPassword: '' }));
    } catch (err) {
      setSecError(err.response?.data?.message || 'Ошибка');
    } finally { setSecLoading(false); }
  };

  const handleChangeEmail = async (e) => {
    e.preventDefault();
    setSecError('');
    setSecLoading(true);
    try {
      const res = await api.patch('/users/me/email', {
        newEmail: secForm.newEmail,
        password: secForm.emailPassword,
      });
      setUser(res.data);
      showToast('✅ Email изменён');
      setSecForm(f => ({ ...f, newEmail: '', emailPassword: '' }));
    } catch (err) {
      setSecError(err.response?.data?.message || 'Ошибка');
    } finally { setSecLoading(false); }
  };

  return (
    <div className="rs-page">
      {/* Toast */}
      {toast && (
        <div style={{
          position: 'fixed', top: 88, right: 20, background: 'rgba(17,24,46,0.96)',
          border: '1px solid rgba(89,111,171,0.42)', borderRadius: 10, padding: '12px 20px',
          color: 'var(--text)', zIndex: 999, fontSize: 14,
        }}>{toast}</div>
      )}

      {showDeposit && <DepositModal onClose={handleDepositClose} />}
      {showWithdraw && <WithdrawModal onClose={handleWithdrawClose} />}

      <RsHero
        eyebrow="Аккаунт"
        title="Личный кабинет"
        subtitle="Баланс, статистика, команды, турниры и матчи — в одном месте."
      />

      <MyActivityPanel
        data={dashboard}
        loading={dashboardLoading}
        error={dashboardError ? dashboardErr : null}
        onRetry={() => refetchDashboard()}
      />

      {/* Шапка профиля */}
      <div style={{ ...s.card, display: 'flex', gap: 20, alignItems: 'flex-start' }}>
        <div style={{ position: 'relative', flexShrink: 0 }}>
          <div style={{
            width: 80, height: 80, borderRadius: '50%', overflow: 'hidden',
            background: 'var(--accent-solid)', display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            {user?.avatarUrl
              ? <img src={user.avatarUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              : <span style={{ fontSize: 32, color: 'var(--text)' }}>{(user?.nickname || '?')[0].toUpperCase()}</span>
            }
          </div>
          <label style={{
            position: 'absolute', bottom: 0, right: 0,
            background: 'var(--accent-solid)', borderRadius: '50%', width: 24, height: 24,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            cursor: 'pointer', fontSize: 12,
          }}>
            ✏️
            <input type="file" accept="image/*" onChange={handleAvatarChange} style={{ display: 'none' }} />
          </label>
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h1 style={{ color: 'var(--text)', margin: 0, fontSize: 22 }}>{user?.nickname}</h1>
            {user?.isAdmin && <span style={{ background: '#7c3aed', color: 'var(--text)', fontSize: 11, padding: '2px 8px', borderRadius: 10 }}>Админ</span>}
            {user?.isOrganizer && <span style={{ background: 'var(--accent-solid)', color: 'var(--text)', fontSize: 11, padding: '2px 8px', borderRadius: 10 }}>Организатор</span>}
          </div>
          <p style={{ color: 'var(--text-dim)', margin: '4px 0 0', fontSize: 14 }}>{user?.fullName}</p>
          <p style={{ color: 'var(--text-dim)', margin: '2px 0 0', fontSize: 13 }}>{user?.email}</p>
        </div>
        <button onClick={() => { logout(); navigate('/login'); }} style={s.btn('#374151')}>
          Выйти
        </button>
      </div>

      {/* Баланс */}
      <div style={{ ...s.card }}>
        <h2 style={{ color: 'var(--text)', margin: '0 0 16px', fontSize: 16 }}>💰 Баланс</h2>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 16 }}>
          <div style={{ background: 'var(--surface-inset)', borderRadius: 8, padding: 16 }}>
            <div style={{ color: 'var(--text-dim)', fontSize: 12 }}>Доступно</div>
            <div style={{ color: '#22c55e', fontSize: 28, fontWeight: 700 }}>{(user?.balance || 0).toFixed(2)} <span style={{ fontSize: 14 }}>BYN</span></div>
          </div>
          <div style={{ background: 'var(--surface-inset)', borderRadius: 8, padding: 16 }}>
            <div style={{ color: 'var(--text-dim)', fontSize: 12 }}>Заморожено</div>
            <div style={{ color: '#f59e0b', fontSize: 28, fontWeight: 700 }}>{(user?.frozenBalance || 0).toFixed(2)} <span style={{ fontSize: 14 }}>BYN</span></div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 12 }}>
          <button style={s.btn('#22c55e')} onClick={() => setShowDeposit(true)}>+ Пополнить</button>
          <button style={s.btn('#374151')} onClick={() => setShowWithdraw(true)}>Вывести</button>
        </div>
      </div>

      {/* Репутация */}
      {user && (
        <div style={s.card}>
          <h2 style={{ color: 'var(--text)', margin: '0 0 12px', fontSize: 16 }}>⭐ Репутация и достижения</h2>
          {repLoading && <p style={{ color: 'var(--text-dim)', fontSize: 13 }}>Загрузка…</p>}
          {!repLoading && reputation && (
            <>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, marginBottom: 14 }}>
                <div style={{ background: 'var(--surface-inset)', borderRadius: 10, padding: '14px 18px', minWidth: 120 }}>
                  <div style={{ color: 'var(--text-dim)', fontSize: 11 }}>Уровень</div>
                  <div style={{ color: '#fcd34d', fontSize: 26, fontWeight: 800 }}>{reputation.level}</div>
                </div>
                <div style={{ background: 'var(--surface-inset)', borderRadius: 10, padding: '14px 18px', flex: 1, minWidth: 200 }}>
                  <div style={{ color: 'var(--text-dim)', fontSize: 11, marginBottom: 6 }}>Прогресс до следующего уровня</div>
                  <div style={{ color: '#a5b4fc', fontSize: 13, marginBottom: 6 }}>
                    {reputation.xp} / {reputation.nextLevelXp} XP
                  </div>
                  <div style={{ background: 'var(--border-muted)', borderRadius: 6, height: 8, overflow: 'hidden' }}>
                    <div style={{
                      width: `${Math.min(100, Math.round((reputation.xp / Math.max(1, reputation.nextLevelXp)) * 100))}%`,
                      height: '100%',
                      background: 'linear-gradient(90deg, #7c3aed, #4778f3)',
                      borderRadius: 6,
                      transition: 'width 0.4s',
                    }} />
                  </div>
                </div>
                <div style={{ background: 'var(--surface-inset)', borderRadius: 10, padding: '14px 18px', minWidth: 120 }}>
                  <div style={{ color: 'var(--text-dim)', fontSize: 11 }}>Серия дней</div>
                  <div style={{ color: '#34d399', fontSize: 26, fontWeight: 800 }}>{reputation.streakDays ?? 0}</div>
                </div>
              </div>
              {reputation.achievements?.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <span style={{ color: 'var(--text-soft)', fontSize: 12 }}>Последние достижения</span>
                  {reputation.achievements.map((a) => (
                    <div
                      key={`${a.code}-${a.earnedAt}`}
                      style={{
                        background: 'var(--surface-inset)',
                        border: '1px solid var(--border-default)',
                        borderRadius: 10,
                        padding: '10px 14px',
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: 12,
                        flexWrap: 'wrap',
                      }}
                    >
                      <div>
                        <div style={{ color: 'var(--text)', fontWeight: 700, fontSize: 14 }}>{a.title}</div>
                        {a.description && <div style={{ color: 'var(--text-dim)', fontSize: 12, marginTop: 2 }}>{a.description}</div>}
                      </div>
                      <span style={{ color: '#666', fontSize: 11 }}>
                        {a.earnedAt ? new Date(a.earnedAt).toLocaleDateString('ru-RU') : ''}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p style={{ color: '#666', fontSize: 13, margin: 0 }}>Играйте матчи и зарабатывайте XP — здесь появятся бейджи.</p>
              )}
            </>
          )}
        </div>
      )}

      {/* Статистика */}
      {stats && (
        <div style={s.card}>
          <h2 style={{ color: 'var(--text)', margin: '0 0 16px', fontSize: 16 }}>📊 Статистика</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(80px, 1fr))', gap: 8 }}>
            {[
              { num: stats.matchesPlayed, label: 'Матчей' },
              { num: stats.wins, label: 'Побед', color: '#22c55e' },
              { num: stats.losses, label: 'Поражений', color: '#f44336' },
              { num: stats.draws, label: 'Ничьих', color: '#f59e0b' },
              { num: stats.goals, label: 'Голов', color: 'var(--link-bright)' },
              { num: stats.assists, label: 'Ассистов', color: '#a78bfa' },
              { num: stats.yellowCards, label: 'ЖК', color: '#fbbf24' },
              { num: stats.redCards, label: 'КК', color: '#ef4444' },
            ].map(({ num, label, color }) => (
              <div key={label} style={{ ...s.stat, background: 'var(--surface-inset)', borderRadius: 8 }}>
                <div style={{ ...s.statNum, color: color || 'var(--text)' }}>{num}</div>
                <div style={s.statLabel}>{label}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Редактирование профиля */}
      <div style={s.card}>
        <h2 style={{ color: 'var(--text)', margin: '0 0 16px', fontSize: 16 }}>✏️ Редактировать профиль</h2>
        <form onSubmit={handleSave}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={s.label}>Никнейм</label>
              <input style={s.inp} name="nickname" value={form.nickname} onChange={handleChange} />
            </div>
            <div>
              <label style={s.label}>Полное имя</label>
              <input style={s.inp} name="fullName" value={form.fullName} onChange={handleChange} />
            </div>
            <div>
              <label style={s.label}>Возраст</label>
              <input style={s.inp} name="age" type="number" min="10" max="100" value={form.age} onChange={handleChange} />
            </div>
            <div>
              <label style={s.label}>Город</label>
              <select style={s.inp} name="cityId" value={form.cityId || ''} onChange={handleChange}>
                <option value="">— не указан —</option>
                {cities.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label style={s.label}>Рост (см)</label>
              <input style={s.inp} name="height" type="number" min="140" max="220" placeholder="175" value={form.height} onChange={handleChange} />
            </div>
            <div>
              <label style={s.label}>Вес (кг)</label>
              <input style={s.inp} name="weight" type="number" min="40" max="150" placeholder="70" value={form.weight} onChange={handleChange} />
            </div>
            <div>
              <label style={s.label}>Позиция</label>
              <select style={s.inp} name="position" value={form.position} onChange={handleChange}>
                <option value="">— не указана —</option>
                <option value="GOALKEEPER">Вратарь (GK)</option>
                <option value="DEFENDER">Защитник (DEF)</option>
                <option value="MIDFIELDER">Полузащитник (MID)</option>
                <option value="FORWARD">Нападающий (FWD)</option>
              </select>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 4 }}>
            <button style={s.btn()} type="submit" disabled={saving}>
              {saving ? 'Сохранение...' : 'Сохранить'}
            </button>
            {saveMsg && <span style={{ color: saveMsg.includes('✓') ? '#22c55e' : '#f44336', fontSize: 13 }}>{saveMsg}</span>}
          </div>
        </form>
      </div>

      {/* Заявка на организатора */}
      {!user?.isOrganizer && (
        <div style={s.card}>
          <h2 style={{ color: 'var(--text)', margin: '0 0 8px', fontSize: 16 }}>🏟️ Стать организатором</h2>
          <p style={{ color: 'var(--text-dim)', fontSize: 13, margin: '0 0 16px' }}>
            Организаторы могут создавать матчи и турниры. Заявка рассматривается администратором.
          </p>
          <button style={s.btn('#7c3aed')} onClick={handleOrgRequest}>Подать заявку</button>
        </div>
      )}

      {/* Промокод */}
      <div style={s.card}>
        <h2 style={{ color: 'var(--text)', margin: '0 0 12px', fontSize: 16 }}>🎁 Промокод</h2>
        <PromoInput onSuccess={(amount) => { showToast(`✅ Начислено ${amount} BYN`); queryClient.invalidateQueries(['transactions']); }} />
      </div>

      {/* Безопасность */}
      <div style={s.card}>
        <div
          style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }}
          onClick={() => setShowSecurity(v => !v)}
        >
          <h2 style={{ color: 'var(--text)', margin: 0, fontSize: 16 }}>🔒 Безопасность</h2>
          <span style={{ color: 'var(--text-dim)' }}>{showSecurity ? '▲' : '▼'}</span>
        </div>

        {showSecurity && (
          <div style={{ marginTop: 20 }}>
            {secError && <div style={{ color: '#f44336', fontSize: 13, marginBottom: 12 }}>{secError}</div>}

            {/* Смена пароля */}
            <h3 style={{ color: 'var(--text-soft)', fontSize: 14, margin: '0 0 12px' }}>Сменить пароль</h3>
            <form onSubmit={handleChangePassword}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12, marginBottom: 12 }}>
                <div>
                  <label style={s.label}>Текущий пароль</label>
                  <input style={s.inp} type="password" placeholder="••••••"
                    value={secForm.currentPassword}
                    onChange={e => setSecForm(f => ({ ...f, currentPassword: e.target.value }))} />
                </div>
                <div>
                  <label style={s.label}>Новый пароль</label>
                  <input style={s.inp} type="password" placeholder="Мин. 6 символов"
                    value={secForm.newPassword}
                    onChange={e => setSecForm(f => ({ ...f, newPassword: e.target.value }))} required />
                </div>
                <div>
                  <label style={s.label}>Повторите пароль</label>
                  <input style={s.inp} type="password" placeholder="••••••"
                    value={secForm.confirmPassword}
                    onChange={e => setSecForm(f => ({ ...f, confirmPassword: e.target.value }))} required />
                </div>
              </div>
              <button style={s.btn()} type="submit" disabled={secLoading}>
                {secLoading ? 'Сохранение...' : 'Сменить пароль'}
              </button>
            </form>

            <div style={{ borderTop: '1px solid var(--border-default)', margin: '20px 0' }} />

            {/* Смена email */}
            <h3 style={{ color: 'var(--text-soft)', fontSize: 14, margin: '0 0 12px' }}>Сменить email</h3>
            <p style={{ color: 'var(--text-dim)', fontSize: 12, margin: '0 0 12px' }}>Текущий: {user?.email}</p>
            <form onSubmit={handleChangeEmail}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}>
                <div>
                  <label style={s.label}>Новый email</label>
                  <input style={s.inp} type="email" placeholder="new@example.com"
                    value={secForm.newEmail}
                    onChange={e => setSecForm(f => ({ ...f, newEmail: e.target.value }))} required />
                </div>
                <div>
                  <label style={s.label}>Пароль для подтверждения</label>
                  <input style={s.inp} type="password" placeholder="••••••"
                    value={secForm.emailPassword}
                    onChange={e => setSecForm(f => ({ ...f, emailPassword: e.target.value }))} />
                </div>
              </div>
              <button style={s.btn()} type="submit" disabled={secLoading}>
                {secLoading ? 'Сохранение...' : 'Сменить email'}
              </button>
            </form>
          </div>
        )}
      </div>

      <MatchHistory userId={user?.id} />

      {/* История транзакций */}
      <div style={s.card}>
        <h2 style={{ color: 'var(--text)', margin: '0 0 16px', fontSize: 16 }}>📋 История транзакций</h2>
        {transactions.length === 0 ? (
          <p style={{ color: 'var(--text-dim)', fontSize: 13 }}>Транзакций пока нет</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {transactions.slice(0, 20).map(tx => {
              const meta = TX_LABELS[tx.type] || { label: tx.type, color: 'var(--text-dim)' };
              const delta = txBalanceDelta(tx);
              const hasDelta = delta !== null && Math.abs(delta) > 1e-6;
              const typeCredit = ['DEPOSIT', 'PRIZE', 'REFUND', 'PROMO'].includes(tx.type);
              const isEscrowOnly = tx.type === 'MATCH_ESCROW';
              const isCredit = isEscrowOnly ? null : hasDelta ? delta > 0 : typeCredit;
              const displayAmount = hasDelta ? Math.abs(delta) : Math.abs(Number(tx.amount) || 0);
              const typeHint = tx.description?.trim() ? (
                <span style={{ color: 'var(--text-dim)', fontSize: 11, marginLeft: 6 }}>({meta.label})</span>
              ) : null;
              return (
                <div key={tx.id} style={{
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                  background: 'var(--surface-inset)', borderRadius: 8, padding: '10px 14px',
                }}>
                  <div>
                    <span style={{ color: meta.color, fontSize: 13, fontWeight: 600 }}>{txRowTitle(tx)}</span>
                    {typeHint}
                    <div style={{ color: 'var(--text-dim)', fontSize: 11, marginTop: 2 }}>
                      {new Date(tx.createdAt).toLocaleString('ru-RU')}
                      {tx.status === 'PENDING' && <span style={{ color: '#f59e0b', marginLeft: 8 }}>● PENDING</span>}
                      {hasDelta && (
                        <span style={{ marginLeft: 8 }}>
                          баланс: {Number(tx.balanceBefore).toFixed(2)} → {Number(tx.balanceAfter).toFixed(2)}
                        </span>
                      )}
                    </div>
                  </div>
                  <span style={{
                    color: isEscrowOnly ? 'var(--text-dim)' : isCredit ? '#22c55e' : '#f44336',
                    fontWeight: 700,
                    fontSize: 15,
                  }}>
                    {isEscrowOnly ? '' : isCredit ? '+' : '-'}{displayAmount.toFixed(2)} BYN
                    {isEscrowOnly && <span style={{ fontSize: 11, fontWeight: 600, marginLeft: 4 }}>· эскроу</span>}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function MyActivityPanel({ data, loading, error, onRetry }) {
  const teams = data?.teams || [];
  const tournaments = data?.tournaments || [];
  const matches = data?.matches || [];
  const c = data?.counts;
  const teamCount = c?.teams ?? teams.length;
  const tournamentCount = c?.tournaments ?? tournaments.length;
  const matchCount = c?.matches ?? matches.length;

  const statusLabels = {
    REGISTRATION: 'Регистрация',
    IN_PROGRESS: 'Идет',
    FINISHED: 'Завершен',
    CANCELLED: 'Отменен',
    OPEN: 'Открыт',
  };

  return (
    <div className="rs-panel" style={{ padding: 24, marginBottom: 20 }}>
      <h2 className="rs-section-title" style={{ marginBottom: 16 }}>📌 Мои команды, турниры и матчи</h2>
      {error && (
        <div style={{ marginBottom: 12, padding: 12, borderRadius: 10, background: 'rgba(248,113,113,0.08)', border: '1px solid rgba(248,113,113,0.35)' }}>
          <p style={{ color: '#fecaca', fontSize: 13, margin: '0 0 8px' }}>
            Не удалось загрузить обзор: {error.response?.data?.message || error.message || 'ошибка сети'}
          </p>
          <button type="button" className="rs-btn-muted" style={{ cursor: 'pointer', border: 'none' }} onClick={onRetry}>
            Повторить запрос
          </button>
        </div>
      )}
      {loading && <p style={{ color: 'var(--text-dim)', fontSize: 13 }}>Загрузка...</p>}
      {!loading && !error && (
        <div style={{ display: 'grid', gap: 14 }}>
          <div style={{ display: 'grid', gap: 8 }}>
            <div style={{ color: '#a5b4fc', fontWeight: 700, fontSize: 13 }}>Мои команды ({teamCount})</div>
            {teams.length === 0 ? (
              <div style={{ color: '#666', fontSize: 12 }}>Вы пока не состоите в командах</div>
            ) : (
              teams.slice(0, 6).map((team) => (
                <Link key={team.id} to={`/teams/${team.id}`} style={{ textDecoration: 'none' }}>
                  <div style={{ background: 'var(--surface-inset)', border: '1px solid var(--border-default)', borderRadius: 8, padding: '8px 10px', color: 'var(--muted)', fontSize: 13 }}>
                    {team.name} · {team.city?.name || '—'} · игроков: {team._count?.members || 0}
                  </div>
                </Link>
              ))
            )}
          </div>

          <div style={{ display: 'grid', gap: 8 }}>
            <div style={{ color: '#a5b4fc', fontWeight: 700, fontSize: 13 }}>
              Мои турниры ({tournamentCount}
              {tournaments.length < tournamentCount ? `, показано ${tournaments.length}` : ''})
            </div>
            {tournaments.length === 0 ? (
              <div style={{ color: '#666', fontSize: 12 }}>Пока нет ваших турниров</div>
            ) : (
              tournaments.slice(0, 6).map((t) => (
                <Link key={t.id} to={`/tournaments/${t.id}`} style={{ textDecoration: 'none' }}>
                  <div style={{ background: 'var(--surface-inset)', border: '1px solid var(--border-default)', borderRadius: 8, padding: '8px 10px', color: 'var(--muted)', fontSize: 13, display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                    <span>{t.name}</span>
                    <span style={{ color: '#8ca0c9' }}>{statusLabels[t.status] || t.status}</span>
                  </div>
                </Link>
              ))
            )}
          </div>

          <div style={{ display: 'grid', gap: 8 }}>
            <div style={{ color: '#a5b4fc', fontWeight: 700, fontSize: 13 }}>
              Мои матчи ({matchCount}
              {matches.length < matchCount ? `, показано ${matches.length}` : ''})
            </div>
            {matches.length === 0 ? (
              <div style={{ color: '#666', fontSize: 12 }}>Пока нет матчей</div>
            ) : (
              matches.slice(0, 8).map((m) => (
                <Link key={m.id} to={`/matches/${m.id}`} style={{ textDecoration: 'none' }}>
                  <div style={{ background: 'var(--surface-inset)', border: '1px solid var(--border-default)', borderRadius: 8, padding: '8px 10px', color: 'var(--muted)', fontSize: 13, display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                    <span>{m.title}</span>
                    <span style={{ color: '#8ca0c9' }}>
                      {m.result ? `${m.result.team1Score}:${m.result.team2Score}` : (statusLabels[m.status] || m.status)}
                    </span>
                  </div>
                </Link>
              ))
            )}
          </div>
          <div style={{ marginTop: 14, display: 'flex', gap: 16, flexWrap: 'wrap', borderTop: '1px solid rgba(89,111,171,0.25)', paddingTop: 14 }}>
            <Link to="/teams" className="rs-page-link">Все команды →</Link>
            <Link to="/tournaments" className="rs-page-link">Все турниры →</Link>
            <Link to="/matches" className="rs-page-link">Все матчи →</Link>
          </div>
        </div>
      )}
    </div>
  );
}

/** Компонент истории матчей пользователя */
function MatchHistory() {
  const { data: matches = [], isLoading } = useQuery({
    queryKey: ['myMatches'],
    queryFn: () => api.get('/users/me/matches').then(r => r.data),
  });

  const STATUS_STYLE = {
    FINISHED: { label: 'Завершён', color: '#22c55e' },
    CANCELLED: { label: 'Отменён', color: '#f44336' },
    IN_PROGRESS: { label: 'Идёт', color: '#f59e0b' },
    OPEN: { label: 'Открыт', color: 'var(--link-bright)' },
  };

  const FORMAT_LABELS = {
    FIVE_A_SIDE: '5×5', SIX_A_SIDE: '6×6', SEVEN_A_SIDE: '7×7', ELEVEN_A_SIDE: '11×11',
  };

  return (
    <div className="rs-panel" style={{ padding: 24, marginBottom: 20 }}>
      <h2 className="rs-section-title" style={{ marginBottom: 16 }}>⚽ История матчей</h2>
      {isLoading && <p style={{ color: 'var(--text-dim)', fontSize: 13 }}>Загрузка...</p>}
      {!isLoading && matches.length === 0 && (
        <p style={{ color: 'var(--text-dim)', fontSize: 13 }}>Вы ещё не участвовали в матчах</p>
      )}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {matches.slice(0, 10).map(match => {
          const st = STATUS_STYLE[match.status] || STATUS_STYLE.FINISHED;
          const result = match.result;
          const dateStr = match.dateTime ? new Date(match.dateTime).toLocaleDateString('ru-RU', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
          return (
            <Link key={match.id} to={`/matches/${match.id}`} style={{ textDecoration: 'none' }}>
              <div style={{
                background: 'var(--surface-inset)', borderRadius: 8, padding: '12px 14px',
                display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                border: '1px solid #1e1e3a', transition: 'border-color 0.2s',
              }}
                onMouseEnter={e => e.currentTarget.style.borderColor = 'var(--accent-solid)'}
                onMouseLeave={e => e.currentTarget.style.borderColor = '#1e1e3a'}
              >
                <div>
                  <div style={{ color: 'var(--muted)', fontSize: 14, fontWeight: 500 }}>{match.title}</div>
                  <div style={{ color: 'var(--text-dim)', fontSize: 12, marginTop: 3 }}>
                    {dateStr} · {FORMAT_LABELS[match.format] || match.format}
                    {match.city && ` · ${match.city.name}`}
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  {result && (
                    <span style={{ color: 'var(--text)', fontWeight: 700, fontSize: 16 }}>
                      {result.team1Score} : {result.team2Score}
                    </span>
                  )}
                  <span style={{ color: st.color, fontSize: 11, fontWeight: 600 }}>{st.label}</span>
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
