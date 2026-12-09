import React, { useEffect, useState } from 'react';
import {
  User,
  LogOut,
  Sun,
  Moon,
  Shield,
  Sparkles,
  Sliders,
  Database,
  Lock,
  KeyRound,
  Download,
  BookOpen,
  Receipt,
  CheckCircle2,
  Server,
  Bookmark,
  Heart,
} from 'lucide-react';
import { apiRequest, getCustomApiUrl, setCustomApiUrl, isStaticEncryptedMode } from '../api/client.js';
import { useApp } from '../context/AppContext.jsx';

const AVATAR_COLORS = ['#7c3aed', '#0ea5e9', '#10b981', '#f59e0b', '#ec4899', '#6366f1', '#ef4444'];

export default function ProfilePage() {
  const { user, stats, theme, toggleTheme, switchDemo, logout, setAuthModalOpen, refreshMe, showToast, navigate, openBook } = useApp();
  const [tab, setTab] = useState('profile'); // profile | library | orders | security

  // Profile fields
  const [displayName, setDisplayName] = useState(user?.display_name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [avatarColor, setAvatarColor] = useState(user?.avatar_color || '#7c3aed');
  const [ageFilter, setAgeFilter] = useState(user?.age_filter || '18+');
  const [adLimit, setAdLimit] = useState(user?.voluntary_ad_daily_limit ?? 3);
  const [saving, setSaving] = useState(false);

  // Cabinet extra data
  const [libraryData, setLibraryData] = useState({ favorites: [], history: [], bookmarks: [], subscriptions: [] });
  const [orders, setOrders] = useState([]);
  const [security, setSecurity] = useState(null);

  // Password change
  const [curPass, setCurPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [passBusy, setPassBusy] = useState(false);

  // Custom PostgreSQL backend URL
  const [apiUrlInput, setApiUrlInput] = useState(() => getCustomApiUrl());

  useEffect(() => {
    if (!user) return;
    setDisplayName(user.display_name || '');
    setEmail(user.email || '');
    setBio(user.bio || '');
    setAvatarColor(user.avatar_color || '#7c3aed');
    setAgeFilter(user.age_filter || '18+');
    setAdLimit(user.voluntary_ad_daily_limit ?? 3);
  }, [user?.id, user?.display_name, user?.email, user?.bio, user?.avatar_color, user?.age_filter, user?.voluntary_ad_daily_limit]);

  const loadCabinetData = async () => {
    if (!user) return;
    try {
      const [lib, ord, sec] = await Promise.all([
        apiRequest('/library/me'),
        apiRequest('/store/orders/me'),
        apiRequest('/auth/cabinet/security'),
      ]);
      setLibraryData(lib);
      setOrders(ord.orders || []);
      setSecurity(sec);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadCabinetData();
  }, [user?.id, tab]);

  if (!user) {
    return (
      <div className="card" style={{ textAlign: 'center', padding: 48 }}>
        <User size={38} color="var(--accent)" style={{ marginBottom: 12 }} />
        <h1 style={{ fontSize: '1.55rem', fontWeight: 800, marginBottom: 8 }}>Личный кабинет StoryVerse</h1>
        <p className="muted" style={{ maxWidth: 520, margin: '0 auto 20px' }}>
          Войдите или зарегистрируйтесь. Персональные данные защищены шифрованием <strong>AES-256-GCM</strong> (PostgreSQL на сервере и зашифрованное хранилище в GitHub Pages).
        </p>
        <div className="row" style={{ justifyContent: 'center' }}>
          <button className="btn btn-primary" onClick={() => setAuthModalOpen(true)}>Войти / Регистрация</button>
          <button className="btn btn-secondary" onClick={() => switchDemo('alex_reader')}>Демо: Читатель Алексей</button>
          <button className="btn" onClick={() => switchDemo('elena_author')}>Демо: Писатель Елена</button>
        </div>
      </div>
    );
  }

  const saveSettings = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/auth/preferences', {
        method: 'PATCH',
        body: {
          display_name: displayName,
          email,
          bio,
          avatar_color: avatarColor,
          age_filter: ageFilter,
          voluntary_ad_daily_limit: Number(adLimit),
        },
      });
      await refreshMe();
      await loadCabinetData();
      showToast('Личный кабинет обновлён и зашифрован AES-256-GCM!', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPassBusy(true);
    try {
      const res = await apiRequest('/auth/change-password', {
        method: 'POST',
        body: { current_password: curPass, new_password: newPass },
      });
      setCurPass('');
      setNewPass('');
      showToast(res.message, 'success');
      loadCabinetData();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setPassBusy(false);
    }
  };

  const handleRevokeSessions = async () => {
    const res = await apiRequest('/auth/cabinet/sessions/revoke', { method: 'POST' });
    showToast(res.message, 'success');
    loadCabinetData();
  };

  const handleExportEncrypted = async () => {
    try {
      const res = await apiRequest('/auth/cabinet/export-encrypted');
      const blob = new Blob([res.encrypted_payload], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `storyverse-cabinet-${user.username}.enc`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Зашифрованный бэкап личного кабинета (.enc) скачан!', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleConnectPostgresUrl = (e) => {
    e.preventDefault();
    setCustomApiUrl(apiUrlInput);
    localStorage.removeItem('storyverse_force_vault');
    localStorage.removeItem('storyverse_token');
    showToast(apiUrlInput ? 'Подключён сервер PostgreSQL! Перезагружаем…' : 'Включён режим зашифрованной БД GitHub Pages.', 'success');
    setTimeout(() => window.location.reload(), 700);
  };

  const becomeAuthor = async () => {
    await apiRequest('/auth/preferences', { method: 'PATCH', body: { role: 'author' } });
    await refreshMe();
    showToast('Поздравляем! Статус писателя активирован.', 'success');
    navigate('studio');
  };

  const dbEngineLabel = security?.database?.engine || (isStaticEncryptedMode() ? 'GitHub Pages · Зашифрованная БД (AES-256-GCM)' : 'PostgreSQL (AES-256-GCM)');

  return (
    <div>
      {/* Cabinet Header */}
      <div className="card" style={{ marginBottom: 20 }}>
        <div className="between">
          <div className="row" style={{ gap: 16 }}>
            <div className="avatar" style={{ width: 66, height: 66, fontSize: '1.55rem', background: user.avatar_color }}>
              {user.display_name.slice(0, 1).toUpperCase()}
            </div>
            <div>
              <div className="badges" style={{ marginBottom: 6 }}>
                <span className="badge badge-accent">{user.role === 'author' ? 'Статус: Писатель' : 'Статус: Читатель'}</span>
                <span className="badge badge-success">
                  <Lock size={11} /> {dbEngineLabel}
                </span>
                <span className="badge">Возраст: {user.age_filter}</span>
              </div>
              <h1 style={{ fontSize: '1.5rem', fontWeight: 800 }}>{user.display_name}</h1>
              <div className="muted" style={{ fontSize: '0.86rem' }}>@{user.username} · {user.email}</div>
            </div>
          </div>

          <div className="row">
            {user.role !== 'author' && (
              <button className="btn btn-primary btn-sm" onClick={becomeAuthor}>
                <Sparkles size={14} /> Стать писателем
              </button>
            )}
            <button className="btn btn-sm" onClick={toggleTheme}>
              {theme === 'dark' ? <><Sun size={14} /> Светлая</> : <><Moon size={14} /> Тёмная</>}
            </button>
            <button className="btn btn-sm btn-danger" onClick={logout}>
              <LogOut size={14} /> Выйти
            </button>
          </div>
        </div>
      </div>

      {/* Key Metrics */}
      {stats && (
        <div className="grid-3" style={{ marginBottom: 20 }}>
          <div className="stat-card">
            <div className="muted">Пройдено книг / Фанатских веток</div>
            <div className="stat-value">{stats.completed_books} / {stats.branches_created}</div>
          </div>
          <div className="stat-card">
            <div className="muted">Опубликовано книг / Подписчиков</div>
            <div className="stat-value">{stats.books_authored} / {stats.followers_count}</div>
          </div>
          <div className="stat-card">
            <div className="muted">Добровольная реклама сегодня</div>
            <div className="stat-value">{stats.ads_watched_today} / {user.voluntary_ad_daily_limit}</div>
            <div className="muted" style={{ fontSize: '0.78rem' }}>Вклад авторам: ~{stats.estimated_ad_support_rub} ₽</div>
          </div>
        </div>
      )}

      {/* Cabinet Tabs */}
      <div className="tabs">
        <button className={`tab-btn ${tab === 'profile' ? 'active' : ''}`} onClick={() => setTab('profile')}>
          <Sliders size={15} /> Профиль и настройки
        </button>
        <button className={`tab-btn ${tab === 'library' ? 'active' : ''}`} onClick={() => setTab('library')}>
          <BookOpen size={15} /> Прогресс, избранное и закладки
        </button>
        <button className={`tab-btn ${tab === 'orders' ? 'active' : ''}`} onClick={() => setTab('orders')}>
          <Receipt size={15} /> Покупки и чеки ({orders.length})
        </button>
        <button className={`tab-btn ${tab === 'security' ? 'active' : ''}`} onClick={() => setTab('security')}>
          <Database size={15} /> Безопасность и БД PostgreSQL
        </button>
      </div>

      {/* TAB 1: PROFILE */}
      {tab === 'profile' && (
        <div className="grid-2">
          <form className="card" onSubmit={saveSettings}>
            <h2 className="row" style={{ marginBottom: 14, fontSize: '1.15rem' }}>
              <User size={18} color="var(--accent)" /> Личные данные (хранятся зашифрованно)
            </h2>
            <div className="field">
              <label>Отображаемое имя</label>
              <input className="input" value={displayName} onChange={(e) => setDisplayName(e.target.value)} required />
            </div>
            <div className="field">
              <label>Email (шифруется AES-256-GCM в PostgreSQL)</label>
              <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>
            <div className="field">
              <label>О себе (шифруется AES-256-GCM)</label>
              <textarea className="textarea" style={{ minHeight: 80 }} value={bio} onChange={(e) => setBio(e.target.value)} />
            </div>
            <div className="field">
              <label>Цвет аватара</label>
              <div className="row">
                {AVATAR_COLORS.map((c) => (
                  <button
                    type="button"
                    key={c}
                    onClick={() => setAvatarColor(c)}
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: 999,
                      background: c,
                      border: avatarColor === c ? '3px solid var(--text)' : '2px solid transparent',
                    }}
                    aria-label={c}
                  />
                ))}
              </div>
            </div>
            <div className="grid-2">
              <div className="field">
                <label className="row"><Shield size={13} /> Возрастной фильтр</label>
                <select className="select" value={ageFilter} onChange={(e) => setAgeFilter(e.target.value)}>
                  <option value="0+">0+ (детский)</option>
                  <option value="12+">12+</option>
                  <option value="16+">16+</option>
                  <option value="18+">18+ (все)</option>
                </select>
              </div>
              <div className="field">
                <label>Лимит рекламы (0–10/день)</label>
                <input className="input" type="number" min="0" max="10" value={adLimit} onChange={(e) => setAdLimit(e.target.value)} />
              </div>
            </div>
            <button className="btn btn-primary btn-sm" disabled={saving}>
              {saving ? 'Шифрование и сохранение…' : 'Сохранить изменения'}
            </button>
          </form>

          <div className="card">
            <h2 style={{ fontSize: '1.15rem', marginBottom: 10 }}>Быстрое переключение демо-аккаунтов</h2>
            <p className="muted" style={{ fontSize: '0.86rem', marginBottom: 14 }}>
              Вы можете зарегистрировать собственный аккаунт (кнопка «Выйти» → «Войти») либо переключиться между готовыми ролями (пароль <code>demo123</code>):
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <button className="btn btn-secondary" onClick={() => switchDemo('alex_reader')}>
                Алексей Волков — Читатель и фанат-творец
              </button>
              <button className="btn" onClick={() => switchDemo('elena_author')}>
                Елена Соколова — Писатель (Фэнтези / Стимпанк)
              </button>
              <button className="btn" onClick={() => switchDemo('maxim_scifi')}>
                Максим Орлов — Писатель (Киберпанк / ЛитРПГ)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: LIBRARY & PROGRESS */}
      {tab === 'library' && (
        <div className="grid-2">
          <div className="card">
            <h2 className="row" style={{ marginBottom: 12, fontSize: '1.12rem' }}>
              <BookOpen size={18} color="var(--accent)" /> Прогресс и разблокировка фанатских веток
            </h2>
            {libraryData.history.length === 0 ? (
              <p className="muted">Вы ещё не начинали чтение. Откройте любую книгу в Библиотеке.</p>
            ) : (
              libraryData.history.map((b) => {
                const pct = b.chapters_count ? Math.round(((b.user_progress?.completed_chapters_count || 0) / b.chapters_count) * 100) : 0;
                return (
                  <div key={b.id} className="stat-card" style={{ marginBottom: 10 }}>
                    <div className="between" style={{ marginBottom: 6 }}>
                      <strong>{b.title}</strong>
                      <span className={`badge ${b.user_progress?.is_book_completed ? 'badge-success' : 'badge-warning'}`}>
                        {b.user_progress?.is_book_completed ? 'Пройдено · Развилки открыты' : `${pct}%`}
                      </span>
                    </div>
                    <div className="progress-track" style={{ marginBottom: 8 }}>
                      <div className="progress-fill" style={{ width: `${pct}%` }} />
                    </div>
                    <button className="btn btn-sm" onClick={() => openBook(b.id)}>Открыть книгу</button>
                  </div>
                );
              })
            )}
          </div>

          <div className="card">
            <h2 className="row" style={{ marginBottom: 12, fontSize: '1.12rem' }}>
              <Heart size={17} color="#ec4899" /> Избранное ({libraryData.favorites.length}) и <Bookmark size={17} color="var(--warning)" /> Закладки ({libraryData.bookmarks.length})
            </h2>
            {libraryData.favorites.map((b) => (
              <div key={b.id} className="between" style={{ padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
                <span>{b.cover_emoji} <strong>{b.title}</strong></span>
                <button className="btn btn-sm" onClick={() => openBook(b.id)}>Читать</button>
              </div>
            ))}
            <div className="divider" />
            {libraryData.bookmarks.length === 0 ? (
              <p className="muted" style={{ fontSize: '0.86rem' }}>Закладок пока нет.</p>
            ) : (
              libraryData.bookmarks.map((bm) => (
                <div key={bm.id} className="between" style={{ padding: '8px 0', borderBottom: '1px solid var(--border)', fontSize: '0.86rem' }}>
                  <div>
                    <strong>{bm.book_title}</strong> — {bm.chapter_title}
                    {bm.note && <div className="muted">«{bm.note}»</div>}
                  </div>
                  <button className="btn btn-sm" onClick={() => openBook(bm.book_id)}>Перейти</button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 3: ORDERS */}
      {tab === 'orders' && (
        <div className="card">
          <h2 className="row" style={{ marginBottom: 14, fontSize: '1.15rem' }}>
            <Receipt size={18} color="var(--accent)" /> История заказов и электронных чеков
          </h2>
          {orders.length === 0 ? (
            <div className="between">
              <p className="muted">У вас пока нет покупок или донатов.</p>
              <button className="btn btn-primary btn-sm" onClick={() => navigate('store')}>Перейти в магазин</button>
            </div>
          ) : (
            orders.map((o) => (
              <div key={o.id} className="between" style={{ padding: '12px 0', borderBottom: '1px solid var(--border)' }}>
                <div>
                  <strong>{o.book_title}</strong> <span className="badge badge-accent">{o.order_type}</span>
                  <div className="muted" style={{ fontSize: '0.8rem', marginTop: 3 }}>
                    Чек: <code>{o.receipt_code}</code> · Автору: {o.author_payout_rub} ₽ · Комиссия: {o.platform_fee_rub} ₽
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <strong>{o.amount_rub} ₽</strong>
                  <div><span className="badge badge-success"><CheckCircle2 size={11} /> Оплачено</span></div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 4: SECURITY, POSTGRESQL & ENCRYPTED DB */}
      {tab === 'security' && (
        <div className="grid-2">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div className="card" style={{ borderColor: 'var(--success)' }}>
              <h2 className="row" style={{ marginBottom: 10, fontSize: '1.12rem' }}>
                <Lock size={18} color="var(--success)" /> Статус шифрования базы данных
              </h2>
              <div className="stat-card" style={{ marginBottom: 12 }}>
                <div style={{ fontSize: '0.88rem' }}><strong>Движок БД:</strong> {dbEngineLabel}</div>
                <div style={{ fontSize: '0.84rem', marginTop: 4 }}>
                  <strong>Алгоритм:</strong> {security?.database?.encryption?.algorithm || 'AES-256-GCM'}
                </div>
                {security?.database?.encryption?.cipherPreview && (
                  <div style={{ marginTop: 8 }}>
                    <div className="muted" style={{ fontSize: '0.76rem', marginBottom: 4 }}>
                      Фрагмент реального шифротекста в хранилище (открытого JSON нет):
                    </div>
                    <code style={{ display: 'block', fontSize: '0.72rem', wordBreak: 'break-all', padding: 8, borderRadius: 8, background: 'var(--bg-input)', color: '#34d399' }}>
                      {security.database.encryption.cipherPreview}
                    </code>
                  </div>
                )}
              </div>

              <button className="btn btn-secondary btn-sm" onClick={handleExportEncrypted}>
                <Download size={14} /> Скачать зашифрованный бэкап кабинета (.enc)
              </button>
            </div>

            <form className="card" onSubmit={handleChangePassword}>
              <h2 className="row" style={{ marginBottom: 12, fontSize: '1.12rem' }}>
                <KeyRound size={18} color="var(--accent)" /> Смена пароля
              </h2>
              <div className="field">
                <label>Текущий пароль</label>
                <input className="input" type="password" value={curPass} onChange={(e) => setCurPass(e.target.value)} required />
              </div>
              <div className="field">
                <label>Новый пароль (минимум 4 символа)</label>
                <input className="input" type="password" value={newPass} onChange={(e) => setNewPass(e.target.value)} required />
              </div>
              <button className="btn btn-primary btn-sm" disabled={passBusy}>
                {passBusy ? 'Обновление…' : 'Обновить пароль'}
              </button>
            </form>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <form className="card" onSubmit={handleConnectPostgresUrl}>
              <h2 className="row" style={{ marginBottom: 8, fontSize: '1.12rem' }}>
                <Server size={18} color="var(--accent-2)" /> Подключение сервера PostgreSQL
              </h2>
              <p className="muted" style={{ fontSize: '0.82rem', marginBottom: 12 }}>
                На GitHub Pages сайт работает публично через зашифрованную БД <code>storyverse-db.enc</code> (AES-256-GCM). Чтобы подключить свой развёрнутый сервер <strong>Node.js + PostgreSQL</strong> (Render / Railway / VPS), укажите его адрес ниже:
              </p>
              <div className="field">
                <label>URL бэкенда PostgreSQL (оставьте пустым для GitHub Pages)</label>
                <input
                  className="input"
                  value={apiUrlInput}
                  onChange={(e) => setApiUrlInput(e.target.value)}
                  placeholder="https://your-storyverse-api.onrender.com"
                />
              </div>
              <button className="btn btn-sm btn-primary">Применить подключение</button>
            </form>

            <div className="card">
              <div className="between" style={{ marginBottom: 10 }}>
                <h2 style={{ fontSize: '1.08rem' }}>Сессии и журнал безопасности</h2>
                <button className="btn btn-sm btn-danger" onClick={handleRevokeSessions}>Завершить другие</button>
              </div>
              {(security?.sessions || []).map((s) => (
                <div key={s.id} className="between" style={{ padding: '7px 0', borderBottom: '1px solid var(--border)', fontSize: '0.82rem' }}>
                  <span>{s.device_label}</span>
                  <span className={`badge ${s.revoked ? 'badge-danger' : 'badge-success'}`}>
                    {s.revoked ? 'Завершена' : s.is_current ? 'Текущая' : 'Активна'}
                  </span>
                </div>
              ))}
              <div className="divider" />
              <div className="muted" style={{ fontSize: '0.8rem', fontWeight: 700, marginBottom: 6 }}>Последние события:</div>
              {(security?.audit_logs || []).slice(0, 6).map((l) => (
                <div key={l.id} style={{ fontSize: '0.78rem', padding: '5px 0', borderBottom: '1px solid var(--border)' }}>
                  <span className="badge badge-accent" style={{ marginRight: 6 }}>{l.action}</span>
                  <span className="muted">{l.details}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
