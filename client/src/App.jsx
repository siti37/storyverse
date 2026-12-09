import React, { useEffect, useState } from 'react';
import {
  Home,
  Library,
  Sparkles,
  GitBranch,
  ShoppingBag,
  Users,
  User,
  Sun,
  Moon,
  BookMarked,
  Download,
  Smartphone,
  X,
} from 'lucide-react';
import { useApp } from './context/AppContext.jsx';
import AuthModal from './components/AuthModal.jsx';
import HomePage from './pages/HomePage.jsx';
import LibraryPage from './pages/LibraryPage.jsx';
import AuthorStudioPage from './pages/AuthorStudioPage.jsx';
import UniversesPage from './pages/UniversesPage.jsx';
import StorePage from './pages/StorePage.jsx';
import CommunityPage from './pages/CommunityPage.jsx';
import ProfilePage from './pages/ProfilePage.jsx';
import BookReaderPage from './pages/BookReaderPage.jsx';

const NAV_ITEMS = [
  { id: 'home', label: 'Главная', icon: Home },
  { id: 'library', label: 'Библиотека', icon: Library },
  { id: 'studio', label: 'Создать', icon: Sparkles },
  { id: 'universes', label: 'Вселенные', icon: GitBranch },
  { id: 'store', label: 'Магазин', icon: ShoppingBag },
  { id: 'community', label: 'Сообщество', icon: Users },
  { id: 'profile', label: 'Кабинет', icon: User },
];

export default function App() {
  const { user, theme, toggleTheme, activeTab, selectedBookId, navigate, setAuthModalOpen, toast, showToast } = useApp();
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [installHelpOpen, setInstallHelpOpen] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia?.('(display-mode: standalone)').matches ||
      window.navigator.standalone === true ||
      Boolean(window.Capacitor) ||
      Boolean(window.storyverseDesktop?.isDesktop);
    setIsStandalone(standalone);

    const onPrompt = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        showToast('StoryVerse устанавливается как приложение!', 'success');
      }
      setDeferredPrompt(null);
    } else {
      setInstallHelpOpen(true);
    }
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <button className="brand" onClick={() => navigate('home')}>
            <span className="brand-mark">
              <BookMarked size={19} />
            </span>
            <span>StoryVerse</span>
          </button>

          <nav className="nav-links" aria-label="Главная навигация">
            {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                className={`nav-btn ${activeTab === id ? 'active' : ''}`}
                onClick={() => navigate(id)}
              >
                <Icon size={16} />
                {label}
              </button>
            ))}
          </nav>

          <div className="topbar-actions">
            {!isStandalone && (
              <button className="btn btn-sm btn-secondary" onClick={handleInstallClick} title="Установить приложение StoryVerse">
                <Download size={14} /> <span className="hide-xs">Приложение</span>
              </button>
            )}
            <button className="icon-btn" onClick={toggleTheme} title="Сменить тему" aria-label="Сменить тему">
              {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
            </button>
            {user ? (
              <button className="btn btn-sm" onClick={() => navigate('profile')} style={{ paddingLeft: 6 }}>
                <span className="avatar" style={{ width: 24, height: 24, fontSize: '0.72rem', background: user.avatar_color }}>
                  {user.display_name.slice(0, 1).toUpperCase()}
                </span>
                <span style={{ maxWidth: 110, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {user.display_name.split(' ')[0]}
                </span>
              </button>
            ) : (
              <button className="btn btn-primary btn-sm" onClick={() => setAuthModalOpen(true)}>
                Войти
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="main-content">
        {activeTab === 'book' && selectedBookId ? (
          <BookReaderPage bookId={selectedBookId} />
        ) : activeTab === 'library' ? (
          <LibraryPage />
        ) : activeTab === 'studio' ? (
          <AuthorStudioPage />
        ) : activeTab === 'universes' ? (
          <UniversesPage />
        ) : activeTab === 'store' ? (
          <StorePage />
        ) : activeTab === 'community' ? (
          <CommunityPage />
        ) : activeTab === 'profile' ? (
          <ProfilePage />
        ) : (
          <HomePage />
        )}
      </main>

      <nav className="mobile-nav" aria-label="Мобильная навигация">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
          <button key={id} className={activeTab === id ? 'active' : ''} onClick={() => navigate(id)}>
            <Icon size={19} />
            <span>{label}</span>
          </button>
        ))}
      </nav>

      <AuthModal />

      {installHelpOpen && (
        <div className="modal-backdrop" onClick={() => setInstallHelpOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="between" style={{ marginBottom: 14 }}>
              <h2 className="row" style={{ fontSize: '1.2rem', fontWeight: 800 }}>
                <Smartphone size={20} color="var(--accent)" /> Установить StoryVerse как приложение
              </h2>
              <button className="icon-btn" onClick={() => setInstallHelpOpen(false)} aria-label="Закрыть">
                <X size={18} />
              </button>
            </div>
            <div className="stat-card" style={{ marginBottom: 12 }}>
              <strong>iPhone / iPad (Safari):</strong>
              <p className="muted" style={{ fontSize: '0.86rem', marginTop: 4 }}>
                Нажмите кнопку <strong>«Поделиться»</strong> внизу экрана → выберите <strong>«На экран „Домой“»</strong>. Иконка StoryVerse появится на рабочем столе и будет работать оффлайн.
              </p>
            </div>
            <div className="stat-card" style={{ marginBottom: 12 }}>
              <strong>Android (Chrome) и ПК (Chrome / Edge):</strong>
              <p className="muted" style={{ fontSize: '0.86rem', marginTop: 4 }}>
                Откройте меню браузера (⋮) → <strong>«Установить приложение»</strong>, либо скачайте нативный <strong>Android APK / macOS / Windows</strong> релиз из вкладки Actions в репозитории GitHub.
              </p>
            </div>
            <button className="btn btn-primary" style={{ width: '100%' }} onClick={() => setInstallHelpOpen(false)}>
              Понятно
            </button>
          </div>
        </div>
      )}

      {toast && (
        <div className={`toast ${toast.type}`} role="status">
          {toast.message}
        </div>
      )}
    </div>
  );
}
