import React, { useState } from 'react';
import { X, Sparkles } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';

export default function AuthModal() {
  const { authModalOpen, setAuthModalOpen, login, register, switchDemo } = useApp();
  const [mode, setMode] = useState('login');
  const [loginStr, setLoginStr] = useState('elena_author');
  const [password, setPassword] = useState('demo123');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState('author');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (!authModalOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (mode === 'login') {
        await login(loginStr, password);
      } else {
        await register({ username, email, password, display_name: displayName || username, role });
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={() => setAuthModalOpen(false)}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="between" style={{ marginBottom: 16 }}>
          <h2 style={{ fontSize: '1.25rem', fontWeight: 800 }}>
            {mode === 'login' ? 'Вход в StoryVerse' : 'Регистрация в StoryVerse'}
          </h2>
          <button className="icon-btn" onClick={() => setAuthModalOpen(false)} aria-label="Закрыть">
            <X size={18} />
          </button>
        </div>

        <div className="tabs" style={{ marginBottom: 16 }}>
          <button className={`tab-btn ${mode === 'login' ? 'active' : ''}`} onClick={() => setMode('login')}>
            Войти
          </button>
          <button className={`tab-btn ${mode === 'register' ? 'active' : ''}`} onClick={() => setMode('register')}>
            Создать аккаунт
          </button>
        </div>

        {error && (
          <div className="card" style={{ background: 'rgba(239,68,68,0.12)', borderColor: 'var(--danger)', padding: 12, marginBottom: 14, color: '#fca5a5' }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          {mode === 'login' ? (
            <>
              <div className="field">
                <label>Логин или Email</label>
                <input className="input" value={loginStr} onChange={(e) => setLoginStr(e.target.value)} required />
              </div>
              <div className="field">
                <label>Пароль</label>
                <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
              </div>
            </>
          ) : (
            <>
              <div className="field">
                <label>Отображаемое имя</label>
                <input className="input" value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="Например, Анна Светлова" required />
              </div>
              <div className="field">
                <label>Логин</label>
                <input className="input" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="anna_writer" required />
              </div>
              <div className="field">
                <label>Email</label>
                <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="anna@example.com" required />
              </div>
              <div className="field">
                <label>Пароль (минимум 4 символа)</label>
                <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
              </div>
              <div className="field">
                <label>Роль на платформе</label>
                <select className="select" value={role} onChange={(e) => setRole(e.target.value)}>
                  <option value="author">Писатель и читатель (полный доступ к Студии автора)</option>
                  <option value="reader">Читатель (стать автором можно в любой момент)</option>
                </select>
              </div>
            </>
          )}

          <button className="btn btn-primary" style={{ width: '100%' }} disabled={busy}>
            {busy ? 'Загрузка…' : mode === 'login' ? 'Войти' : 'Зарегистрироваться'}
          </button>
        </form>

        <div className="divider" />
        <div className="muted" style={{ fontSize: '0.82rem', marginBottom: 10 }}>
          Быстрое переключение на демо-аккаунты (пароль <code>demo123</code>):
        </div>
        <div className="row">
          <button
            className="btn btn-sm btn-secondary"
            onClick={() => {
              switchDemo('alex_reader');
              setAuthModalOpen(false);
            }}
          >
            Алексей (Читатель / Фанат)
          </button>
          <button
            className="btn btn-sm"
            onClick={() => {
              switchDemo('elena_author');
              setAuthModalOpen(false);
            }}
          >
            <Sparkles size={13} /> Елена (Писатель)
          </button>
          <button
            className="btn btn-sm"
            onClick={() => {
              switchDemo('maxim_scifi');
              setAuthModalOpen(false);
            }}
          >
            Максим (Писатель Sci-Fi)
          </button>
        </div>
      </div>
    </div>
  );
}
