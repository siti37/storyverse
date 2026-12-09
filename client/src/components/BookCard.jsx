import React from 'react';
import { Star, BookOpen, Headphones, Film, Sparkles, GitBranch, Heart } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';

export default function BookCard({ book, onFavoriteToggle }) {
  const { openBook } = useApp();

  return (
    <article className="book-card">
      <div
        className="book-cover"
        style={{ background: book.cover_gradient }}
        onClick={() => openBook(book.id)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => e.key === 'Enter' && openBook(book.id)}
      >
        <div className="between">
          <span className="badge" style={{ background: 'rgba(0,0,0,0.42)', color: '#fff', borderColor: 'rgba(255,255,255,0.2)' }}>
            {book.age_rating}
          </span>
          <div className="row" style={{ gap: 6 }}>
            {book.ai_assisted && (
              <span className="badge" style={{ background: 'rgba(139,92,246,0.72)', color: '#fff', border: 'none' }}>
                <Sparkles size={11} /> ИИ
              </span>
            )}
            {book.user_progress?.is_book_completed && (
              <span className="badge" style={{ background: 'rgba(16,185,129,0.85)', color: '#fff', border: 'none' }}>
                Пройдено
              </span>
            )}
          </div>
        </div>

        <div className="between" style={{ alignItems: 'flex-end' }}>
          <span className="book-cover-emoji" aria-hidden="true">{book.cover_emoji}</span>
          <span className="badge" style={{ background: 'rgba(0,0,0,0.45)', color: '#fff', borderColor: 'rgba(255,255,255,0.2)' }}>
            {book.price_ebook > 0 ? `${book.price_ebook} ₽` : 'Бесплатно'}
          </span>
        </div>
      </div>

      <div className="book-body">
        <div>
          <div className="muted" style={{ fontSize: '0.78rem', fontWeight: 600 }}>
            {book.universe_name || book.series_name || 'Литературная вселенная'}
          </div>
          <h3 className="book-title" onClick={() => openBook(book.id)}>
            {book.title}
          </h3>
          <div className="muted" style={{ fontSize: '0.82rem', marginTop: 2 }}>
            Автор: <strong>{book.author?.display_name}</strong>
          </div>
        </div>

        <p className="book-synopsis">{book.synopsis}</p>

        <div className="badges">
          {(book.genres || []).slice(0, 3).map((g) => (
            <span key={g.id} className="badge badge-accent">
              {g.name}
            </span>
          ))}
          {book.license?.allow_fan_branches && (
            <span className="badge badge-cyan" title="Автор разрешил фанатские развилки после прохождения">
              <GitBranch size={11} /> Развилки открыты
            </span>
          )}
        </div>

        <div className="between" style={{ marginTop: 'auto', paddingTop: 8, borderTop: '1px solid var(--border)' }}>
          <div className="row muted" style={{ fontSize: '0.78rem', gap: 10 }}>
            <span className="row" style={{ gap: 3 }}>
              <Star size={13} color="#fbbf24" fill="#fbbf24" /> {book.rating_avg || '—'}
            </span>
            <span className="row" style={{ gap: 3 }} title="Прочтения">
              <BookOpen size={13} /> {book.reads_count}
            </span>
            <span className="row" style={{ gap: 3 }} title="Аудио">
              <Headphones size={13} /> {book.listens_count}
            </span>
            <span className="row" style={{ gap: 3 }} title="Анимация">
              <Film size={13} /> {book.watches_count}
            </span>
          </div>

          <div className="row" style={{ gap: 6 }}>
            {onFavoriteToggle && (
              <button
                className="icon-btn"
                style={{ width: 32, height: 32 }}
                onClick={() => onFavoriteToggle(book.id)}
                title={book.is_favorite ? 'Убрать из избранного' : 'В избранное'}
              >
                <Heart size={15} color={book.is_favorite ? '#ec4899' : 'currentColor'} fill={book.is_favorite ? '#ec4899' : 'none'} />
              </button>
            )}
            <button className="btn btn-primary btn-sm" onClick={() => openBook(book.id)}>
              Открыть
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
