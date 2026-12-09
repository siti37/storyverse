import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { apiRequest, getToken, setToken } from '../api/client.js';

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [user, setUser] = useState(null);
  const [stats, setStats] = useState(null);
  const [theme, setTheme] = useState(() => localStorage.getItem('storyverse_theme') || 'dark');
  const [activeTab, setActiveTab] = useState('home');
  const [selectedBookId, setSelectedBookId] = useState(null);
  const [genres, setGenres] = useState([]);
  const [toast, setToast] = useState(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const showToast = useCallback((message, type = 'info') => {
    setToast({ message, type, id: Date.now() });
    setTimeout(() => {
      setToast((prev) => (prev && Date.now() - prev.id >= 3600 ? null : prev));
    }, 3800);
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('storyverse_theme', theme);
  }, [theme]);

  const refreshMe = useCallback(async () => {
    if (!getToken()) {
      setUser(null);
      setStats(null);
      return;
    }
    try {
      const data = await apiRequest('/auth/me');
      setUser(data.user);
      setStats(data.stats);
      if (data.user?.preferred_theme) setTheme(data.user.preferred_theme);
    } catch {
      setToken('');
      setUser(null);
      setStats(null);
    }
  }, []);

  const refreshGenres = useCallback(async () => {
    try {
      const data = await apiRequest('/genres');
      setGenres(data.genres || []);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    refreshGenres();
    // Auto-login demo reader on first visit for frictionless exploration (user can switch or logout anytime)
    const init = async () => {
      if (getToken()) {
        await refreshMe();
      } else if (!localStorage.getItem('storyverse_logged_out')) {
        try {
          const data = await apiRequest('/auth/demo-switch', { method: 'POST', body: { username: 'alex_reader' } });
          setToken(data.token);
          setUser(data.user);
          setStats(data.stats);
        } catch {
          // ignore
        }
      }
    };
    init();
  }, [refreshGenres, refreshMe]);

  const login = async (loginStr, password) => {
    const data = await apiRequest('/auth/login', { method: 'POST', body: { login: loginStr, password } });
    localStorage.removeItem('storyverse_logged_out');
    setToken(data.token);
    setUser(data.user);
    setStats(data.stats);
    setAuthModalOpen(false);
    showToast(`Добро пожаловать, ${data.user.display_name}!`, 'success');
  };

  const register = async (payload) => {
    const data = await apiRequest('/auth/register', { method: 'POST', body: payload });
    localStorage.removeItem('storyverse_logged_out');
    setToken(data.token);
    setUser(data.user);
    setStats(data.stats);
    setAuthModalOpen(false);
    showToast(`Аккаунт создан! Добро пожаловать, ${data.user.display_name}!`, 'success');
  };

  const switchDemo = async (username) => {
    const data = await apiRequest('/auth/demo-switch', { method: 'POST', body: { username } });
    localStorage.removeItem('storyverse_logged_out');
    setToken(data.token);
    setUser(data.user);
    setStats(data.stats);
    showToast(`Переключён аккаунт: ${data.user.display_name} (${data.user.role === 'author' ? 'Писатель' : 'Читатель'})`, 'success');
  };

  const logout = () => {
    localStorage.setItem('storyverse_logged_out', '1');
    setToken('');
    setUser(null);
    setStats(null);
    showToast('Вы вышли из аккаунта', 'info');
  };

  const toggleTheme = async () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    if (user) {
      try {
        await apiRequest('/auth/preferences', { method: 'PATCH', body: { preferred_theme: next } });
      } catch {
        // ignore
      }
    }
  };

  const openBook = (bookId) => {
    setSelectedBookId(bookId);
    setActiveTab('book');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigate = (tab) => {
    setSelectedBookId(null);
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <AppContext.Provider
      value={{
        user,
        stats,
        theme,
        activeTab,
        selectedBookId,
        genres,
        toast,
        authModalOpen,
        setAuthModalOpen,
        showToast,
        refreshMe,
        refreshGenres,
        login,
        register,
        switchDemo,
        logout,
        toggleTheme,
        openBook,
        navigate,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  return useContext(AppContext);
}
