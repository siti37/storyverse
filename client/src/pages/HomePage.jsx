import React, { useEffect, useState } from 'react';
import { Sparkles, BookOpen, Headphones, Film, GitBranch, ArrowRight, Flame, Award } from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { useApp } from '../context/AppContext.jsx';
import BookCard from '../components/BookCard.jsx';

export default function HomePage() {
  const { user, openBook, navigate, showToast, setAuthModalOpen } = useApp();
  const [books, setBooks] = useState([]);
  const [authors, setAuthors] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    try {
      const [bData, aData] = await Promise.all([apiRequest('/books?sort=popular'), apiRequest('/auth/authors')]);
      setBooks(bData.books || []);
      setAuthors(aData.authors || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [user?.id]);

  const handleFavorite = async (bookId) => {
    if (!user) return setAuthModalOpen(true);
    const res = await apiRequest(`/books/${bookId}/favorite`, { method: 'POST' });
    setBooks((prev) => prev.map((b) => (b.id === bookId ? { ...b, is_favorite: res.is_favorite } : b)));
    showToast(res.is_favorite ? 'Добавлено в избранное' : 'Убрано из избранного', 'info');
  };

  const featured = books[0];
  const inProgress = books.find((b) => b.user_progress && !b.user_progress.is_book_completed);

  return (
    <div>
      <section className="hero">
        <div>
          <span className="badge badge-accent">
            <Sparkles size={13} /> Новая форма литературы · Версия 1 MVP
          </span>
          <h1>Книги, аудиокниги, анимационные главы и живые вселенные</h1>
          <p>
            Создавайте миры с 6-этапным ИИ-соавтором и «Библией мира», публикуйте главы, управляйте авторской лицензией и позволяйте читателям открывать фанатские развилки после настоящего прохождения истории.
          </p>
          <div className="row">
            <button className="btn btn-primary" onClick={() => navigate('studio')}>
              <Sparkles size={16} /> Открыть Студию автора
            </button>
            <button className="btn" onClick={() => navigate('library')}>
              <BookOpen size={16} /> Каталог жанров
            </button>
            <button className="btn btn-secondary" onClick={() => navigate('universes')}>
              <GitBranch size={16} /> Фанатские вселенные
            </button>
          </div>
        </div>

        {featured && (
          <div className="card" style={{ background: featured.cover_gradient, color: '#fff', border: 'none' }}>
            <div className="between" style={{ marginBottom: 10 }}>
              <span className="badge" style={{ background: 'rgba(0,0,0,0.45)', color: '#fff', border: 'none' }}>
                <Flame size={12} /> Выбор редакции
              </span>
              <span style={{ fontSize: '2rem' }}>{featured.cover_emoji}</span>
            </div>
            <div style={{ fontSize: '0.82rem', opacity: 0.85 }}>{featured.universe_name}</div>
            <h2 style={{ fontSize: '1.35rem', fontWeight: 800, margin: '4px 0 10px' }}>{featured.title}</h2>
            <p style={{ fontSize: '0.88rem', opacity: 0.92, marginBottom: 16 }}>{featured.synopsis}</p>
            <div className="row" style={{ gap: 8 }}>
              <button className="btn btn-sm" style={{ background: '#fff', color: '#111827', border: 'none' }} onClick={() => openBook(featured.id)}>
                Читать / Слушать / Смотреть <ArrowRight size={14} />
              </button>
            </div>
          </div>
        )}
      </section>

      {inProgress && (
        <section className="card" style={{ marginBottom: 26, borderColor: 'var(--accent)' }}>
          <div className="between">
            <div>
              <span className="badge badge-cyan" style={{ marginBottom: 6 }}>Продолжить знакомство</span>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 700 }}>{inProgress.title}</h3>
              <p className="muted" style={{ fontSize: '0.86rem' }}>
                Пройдено глав: {inProgress.user_progress.completed_chapters_count} из {inProgress.chapters_count}. Завершите оригинал в любом формате (текст, аудио или анимация), чтобы разблокировать фанатские развилки!
              </p>
            </div>
            <button className="btn btn-primary" onClick={() => openBook(inProgress.id)}>
              Продолжить <ArrowRight size={15} />
            </button>
          </div>
        </section>
      )}

      {/* Three format pillars */}
      <section className="grid-3" style={{ marginBottom: 30 }}>
        <div className="stat-card">
          <div className="row" style={{ color: 'var(--accent)' }}>
            <BookOpen size={20} /> <strong>1. Чтение</strong>
          </div>
          <p className="muted" style={{ fontSize: '0.85rem', marginTop: 6 }}>
            Настраиваемая читалка (шрифты, сепия/тёмная тема), закладки и верифицированный прогресс без накруток.
          </p>
        </div>
        <div className="stat-card">
          <div className="row" style={{ color: 'var(--accent-2)' }}>
            <Headphones size={20} /> <strong>2. Прослушивание</strong>
          </div>
          <p className="muted" style={{ fontSize: '0.85rem', marginTop: 6 }}>
            Аудиокнига с регулировкой скорости, таймером сна и синхронизацией прогресса между главами.
          </p>
        </div>
        <div className="stat-card">
          <div className="row" style={{ color: '#ec4899' }}>
            <Film size={20} /> <strong>3. Анимационные главы</strong>
          </div>
          <p className="muted" style={{ fontSize: '0.85rem', marginTop: 6 }}>
            ИИ-раскадровка с закреплением внешности героев и интерактивный плеер (полный видео-рендер — в V3).
          </p>
        </div>
      </section>

      <section style={{ marginBottom: 34 }}>
        <div className="section-header">
          <div>
            <h2 className="section-title">Популярные истории и новинки</h2>
            <p className="section-sub">Рекомендации на основе жанров, рейтингов и активности вселенных</p>
          </div>
          <button className="btn btn-sm" onClick={() => navigate('library')}>
            Все книги <ArrowRight size={14} />
          </button>
        </div>

        {loading ? (
          <div className="card muted">Загрузка каталога…</div>
        ) : (
          <div className="grid-books">
            {books.map((book) => (
              <BookCard key={book.id} book={book} onFavoriteToggle={handleFavorite} />
            ))}
          </div>
        )}
      </section>

      <section>
        <div className="section-header">
          <div>
            <h2 className="section-title">Перспективные и популярные авторы</h2>
            <p className="section-sub">Подписывайтесь на создателей миров и следите за выходом новых глав</p>
          </div>
        </div>
        <div className="grid-3">
          {authors.map((a) => (
            <div key={a.id} className="card">
              <div className="row" style={{ marginBottom: 10 }}>
                <div className="avatar" style={{ background: a.avatar_color }}>
                  {a.display_name.slice(0, 1).toUpperCase()}
                </div>
                <div>
                  <div style={{ fontWeight: 700 }}>{a.display_name}</div>
                  <div className="muted" style={{ fontSize: '0.78rem' }}>@{a.username}</div>
                </div>
              </div>
              <p className="muted" style={{ fontSize: '0.85rem', marginBottom: 12 }}>{a.bio || 'Писатель StoryVerse'}</p>
              <div className="between" style={{ fontSize: '0.8rem' }}>
                <span className="badge"><Award size={12} /> Книг: {a.books_count}</span>
                <span className="muted">Прочтений: {a.total_reads}</span>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
