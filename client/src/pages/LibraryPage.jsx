import React, { useEffect, useState } from 'react';
import { Search, Plus, Bookmark, Heart, Clock, Users } from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { useApp } from '../context/AppContext.jsx';
import BookCard from '../components/BookCard.jsx';

const MOODS = ['', 'Эпическое', 'Напряжённое', 'Динамичное', 'Атмосферное', 'Мрачное', 'Романтичное'];

export default function LibraryPage() {
  const { user, genres, refreshGenres, openBook, showToast, setAuthModalOpen } = useApp();
  const [subTab, setSubTab] = useState('catalog');
  const [q, setQ] = useState('');
  const [selectedGenres, setSelectedGenres] = useState([]);
  const [age, setAge] = useState(user?.age_filter || '18+');
  const [mood, setMood] = useState('');
  const [sort, setSort] = useState('popular');
  const [books, setBooks] = useState([]);
  const [personal, setPersonal] = useState({ favorites: [], history: [], bookmarks: [], subscriptions: [] });
  const [newGenreName, setNewGenreName] = useState('');
  const [addingGenre, setAddingGenre] = useState(false);

  const loadBooks = async () => {
    const params = new URLSearchParams();
    if (q.trim()) params.set('q', q.trim());
    if (selectedGenres.length) params.set('genre', selectedGenres.join(','));
    if (age) params.set('age', age);
    if (mood) params.set('mood', mood);
    params.set('sort', sort);
    const data = await apiRequest(`/books?${params.toString()}`);
    setBooks(data.books || []);
  };

  const loadPersonal = async () => {
    if (!user) return;
    const data = await apiRequest('/library/me');
    setPersonal(data);
  };

  useEffect(() => {
    loadBooks();
  }, [q, selectedGenres.join(','), age, mood, sort, user?.id]);

  useEffect(() => {
    if (subTab === 'personal') loadPersonal();
  }, [subTab, user?.id]);

  const toggleGenre = (slug) => {
    setSelectedGenres((prev) => (prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug]));
  };

  const handleAddGenre = async (e) => {
    e.preventDefault();
    if (!user) return setAuthModalOpen(true);
    if (!newGenreName.trim()) return;
    setAddingGenre(true);
    try {
      await apiRequest('/genres', { method: 'POST', body: { name: newGenreName.trim(), category: 'subgenre' } });
      setNewGenreName('');
      await refreshGenres();
      showToast('Новый жанр/тег добавлен в расширяемый каталог!', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setAddingGenre(false);
    }
  };

  const handleFavorite = async (bookId) => {
    if (!user) return setAuthModalOpen(true);
    const res = await apiRequest(`/books/${bookId}/favorite`, { method: 'POST' });
    setBooks((prev) => prev.map((b) => (b.id === bookId ? { ...b, is_favorite: res.is_favorite } : b)));
    if (subTab === 'personal') loadPersonal();
    showToast(res.is_favorite ? 'Сохранено в избранное' : 'Убрано из избранного', 'info');
  };

  return (
    <div>
      <div className="section-header">
        <div>
          <h1 className="section-title">Библиотека и каталог жанров</h1>
          <p className="section-sub">Мульти-жанровый поиск, возрастная фильтрация, подборки по настроению и личная полка</p>
        </div>
      </div>

      <div className="tabs">
        <button className={`tab-btn ${subTab === 'catalog' ? 'active' : ''}`} onClick={() => setSubTab('catalog')}>
          Весь каталог ({books.length})
        </button>
        <button className={`tab-btn ${subTab === 'personal' ? 'active' : ''}`} onClick={() => setSubTab('personal')}>
          <Heart size={15} /> Моя библиотека
        </button>
      </div>

      {subTab === 'catalog' ? (
        <>
          <div className="card" style={{ marginBottom: 20 }}>
            <div className="grid-3" style={{ marginBottom: 14 }}>
              <div style={{ position: 'relative' }}>
                <Search size={16} style={{ position: 'absolute', left: 12, top: 13, color: 'var(--text-muted)' }} />
                <input
                  className="input"
                  style={{ paddingLeft: 36 }}
                  placeholder="Поиск по названию, автору, вселенной или жанру…"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                />
              </div>

              <div className="row" style={{ gap: 8 }}>
                <select className="select" value={age} onChange={(e) => setAge(e.target.value)} aria-label="Возрастной фильтр">
                  <option value="18+">Возраст: до 18+ (все)</option>
                  <option value="16+">Возраст: до 16+</option>
                  <option value="12+">Возраст: до 12+</option>
                  <option value="0+">Возраст: только 0+</option>
                </select>
                <select className="select" value={mood} onChange={(e) => setMood(e.target.value)} aria-label="Настроение">
                  {MOODS.map((m) => (
                    <option key={m || 'all'} value={m}>
                      {m ? `Настроение: ${m}` : 'Любое настроение'}
                    </option>
                  ))}
                </select>
              </div>

              <select className="select" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Сортировка">
                <option value="popular">Сначала популярные</option>
                <option value="rating">По высокому рейтингу</option>
                <option value="newest">Сначала новинки</option>
              </select>
            </div>

            <div style={{ marginBottom: 12 }}>
              <div className="between" style={{ marginBottom: 8 }}>
                <span className="muted" style={{ fontSize: '0.82rem', fontWeight: 600 }}>
                  Расширяемый каталог жанров ({genres.length}) — можно выбрать несколько одновременно:
                </span>
                {selectedGenres.length > 0 && (
                  <button className="btn btn-sm" onClick={() => setSelectedGenres([])}>
                    Сбросить жанры ({selectedGenres.length})
                  </button>
                )}
              </div>
              <div className="badges" style={{ gap: 7 }}>
                {genres.map((g) => (
                  <button
                    key={g.id}
                    className={`chip ${selectedGenres.includes(g.slug) ? 'selected' : ''}`}
                    onClick={() => toggleGenre(g.slug)}
                  >
                    {g.name} {g.books_count > 0 ? `(${g.books_count})` : ''}
                  </button>
                ))}
              </div>
            </div>

            <form className="row" onSubmit={handleAddGenre} style={{ paddingTop: 12, borderTop: '1px solid var(--border)' }}>
              <input
                className="input"
                style={{ maxWidth: 320 }}
                placeholder="Добавить новый поджанр или тег в каталог…"
                value={newGenreName}
                onChange={(e) => setNewGenreName(e.target.value)}
              />
              <button className="btn btn-sm btn-secondary" disabled={addingGenre}>
                <Plus size={14} /> Расширить жанры
              </button>
            </form>
          </div>

          {books.length === 0 ? (
            <div className="card muted" style={{ textAlign: 'center', padding: 40 }}>
              По выбранным фильтрам книги не найдены. Попробуйте снять часть жанров или изменить поисковый запрос.
            </div>
          ) : (
            <div className="grid-books">
              {books.map((book) => (
                <BookCard key={book.id} book={book} onFavoriteToggle={handleFavorite} />
              ))}
            </div>
          )}
        </>
      ) : !user ? (
        <div className="card" style={{ textAlign: 'center', padding: 40 }}>
          <p className="muted" style={{ marginBottom: 14 }}>Войдите, чтобы видеть избранное, закладки, историю чтения и подписки.</p>
          <button className="btn btn-primary" onClick={() => setAuthModalOpen(true)}>Войти в аккаунт</button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
          <div>
            <h2 style={{ fontSize: '1.15rem', fontWeight: 700, marginBottom: 12 }} className="row">
              <Heart size={18} color="#ec4899" /> Избранные книги ({personal.favorites.length})
            </h2>
            {personal.favorites.length === 0 ? (
              <div className="card muted">Пока пусто. Нажмите на сердечко у любой книги в каталоге.</div>
            ) : (
              <div className="grid-books">
                {personal.favorites.map((b) => (
                  <BookCard key={b.id} book={b} onFavoriteToggle={handleFavorite} />
                ))}
              </div>
            )}
          </div>

          <div className="grid-2">
            <div className="card">
              <h3 className="row" style={{ marginBottom: 12 }}>
                <Clock size={17} color="var(--accent-2)" /> История чтения и прогресс ({personal.history.length})
              </h3>
              {personal.history.length === 0 ? (
                <p className="muted">Вы ещё не открывали книги.</p>
              ) : (
                personal.history.map((b) => (
                  <div key={b.id} className="between" style={{ padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
                    <div>
                      <div style={{ fontWeight: 600 }}>{b.title}</div>
                      <div className="muted" style={{ fontSize: '0.8rem' }}>
                        Пройдено глав: {b.user_progress?.completed_chapters_count || 0}/{b.chapters_count} ·{' '}
                        {b.user_progress?.is_book_completed ? 'Оригинал завершён' : 'В процессе'}
                      </div>
                    </div>
                    <button className="btn btn-sm" onClick={() => openBook(b.id)}>Открыть</button>
                  </div>
                ))
              )}
            </div>

            <div className="card">
              <h3 className="row" style={{ marginBottom: 12 }}>
                <Bookmark size={17} color="var(--warning)" /> Закладки ({personal.bookmarks.length}) & Подписки ({personal.subscriptions.length})
              </h3>
              {personal.bookmarks.map((bm) => (
                <div key={bm.id} className="between" style={{ padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{bm.book_title} — {bm.chapter_title}</div>
                    {bm.note && <div className="muted" style={{ fontSize: '0.8rem' }}>«{bm.note}»</div>}
                  </div>
                  <button className="btn btn-sm" onClick={() => openBook(bm.book_id)}>Перейти</button>
                </div>
              ))}
              {personal.subscriptions.length > 0 && (
                <div style={{ marginTop: 14 }}>
                  <div className="row muted" style={{ fontSize: '0.82rem', marginBottom: 8 }}>
                    <Users size={14} /> Ваши подписки на авторов:
                  </div>
                  <div className="badges">
                    {personal.subscriptions.map((s) => (
                      <span key={s.id} className="badge badge-accent">{s.display_name}</span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
