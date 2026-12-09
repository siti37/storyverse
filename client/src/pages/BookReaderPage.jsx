import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Headphones,
  Film,
  Bookmark,
  Heart,
  Star,
  MessageSquare,
  ShieldCheck,
  Lock,
  Unlock,
  Play,
  Pause,
  Square,
  Volume2,
  Sparkles,
  UserPlus,
  Flag,
  CheckCircle2,
  GitBranch,
} from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { useApp } from '../context/AppContext.jsx';

export default function BookReaderPage({ bookId }) {
  const { user, navigate, showToast, setAuthModalOpen } = useApp();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState('read'); // read | listen | watch
  const [activeChapterIdx, setActiveChapterIdx] = useState(0);

  // Reader settings
  const [paperTheme, setPaperTheme] = useState('paper-dark');
  const [fontSize, setFontSize] = useState(17);
  const [serif, setSerif] = useState(true);

  // Genuine reading verification state
  const [dwellSec, setDwellSec] = useState(0);
  const [scrollPct, setScrollPct] = useState(0);
  const [progressMsg, setProgressMsg] = useState('');
  const readerRef = useRef(null);

  // Audio player state (Web Speech API)
  const [audioPlaying, setAudioPlaying] = useState(false);
  const [audioRate, setAudioRate] = useState(1.0);
  const [audioPct, setAudioPct] = useState(0);
  const [sleepMin, setSleepMin] = useState(0);
  const audioTimerRef = useRef(null);

  // Animation storyboard player state
  const [animPlaying, setAnimPlaying] = useState(false);
  const [sceneIdx, setSceneIdx] = useState(0);
  const [showSubtitles, setShowSubtitles] = useState(true);
  const [animQuality, setAnimQuality] = useState('1080p HD (Аниматик)');
  const [animVoice, setAnimVoice] = useState('Рассказчик RU');

  // Comments, bookmarks, reviews, lore tab
  const [comments, setComments] = useState([]);
  const [commentText, setCommentText] = useState('');
  const [bookmarkNote, setBookmarkNote] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewText, setReviewText] = useState('');
  const [infoTab, setInfoTab] = useState('comments'); // comments | lore | reviews | branches

  const loadBook = async () => {
    setLoading(true);
    try {
      const res = await apiRequest(`/books/${bookId}`);
      setData(res);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBook();
    return () => {
      window.speechSynthesis?.cancel();
      if (audioTimerRef.current) clearInterval(audioTimerRef.current);
    };
  }, [bookId, user?.id]);

  const chapters = data?.chapters || [];
  const activeChapter = chapters[activeChapterIdx] || null;

  // Load chapter comments
  useEffect(() => {
    if (!activeChapter) return;
    setDwellSec(0);
    setScrollPct(0);
    setSceneIdx(0);
    setAnimPlaying(false);
    setAudioPlaying(false);
    setAudioPct(0);
    window.speechSynthesis?.cancel();

    apiRequest(`/chapters/${activeChapter.id}/comments`)
      .then((res) => setComments(res.comments || []))
      .catch(() => {});
  }, [activeChapter?.id]);

  // Dwell timer in Read mode (anti-cheat reading time tracker)
  useEffect(() => {
    if (mode !== 'read' || !activeChapter || !user) return;
    const t = setInterval(() => {
      setDwellSec((s) => s + 1);
    }, 1000);
    return () => clearInterval(t);
  }, [mode, activeChapter?.id, user?.id]);

  // Sync reading progress periodically & when reaching bottom
  const syncProgress = async (targetMode, pct, dwell = 0) => {
    if (!user || !activeChapter) return;
    try {
      const res = await apiRequest('/progress', {
        method: 'POST',
        body: {
          book_id: bookId,
          chapter_id: activeChapter.id,
          mode: targetMode,
          percent: Math.round(pct),
          dwell_seconds: Math.round(dwell),
        },
      });
      setProgressMsg(res.message);
      setData((prev) => {
        if (!prev) return prev;
        const oldMap = prev.book.user_progress?.chapter_progress || {};
        return {
          ...prev,
          book: {
            ...prev.book,
            user_progress: {
              ...(prev.book.user_progress || {}),
              chapter_progress: { ...oldMap, [String(activeChapter.id)]: res.chapter_progress },
              completed_chapters_count: res.completed_chapters_count,
              is_book_completed: res.is_book_completed,
              completed_via: res.completed_via,
            },
          },
        };
      });
    } catch {
      // ignore background sync errors
    }
  };

  useEffect(() => {
    if (mode === 'read' && user && activeChapter && dwellSec > 0 && dwellSec % 4 === 0) {
      // Also check if content fits without scroll
      const el = readerRef.current;
      let pct = scrollPct;
      if (el && el.scrollHeight <= el.clientHeight + 40) {
        pct = 100;
        setScrollPct(100);
      }
      syncProgress('read', pct, dwellSec);
    }
  }, [dwellSec]);

  const handleReaderScroll = () => {
    const el = readerRef.current;
    if (!el) return;
    const maxScroll = Math.max(1, el.scrollHeight - el.clientHeight);
    const pct = Math.min(100, Math.round((el.scrollTop / maxScroll) * 100));
    if (pct > scrollPct) setScrollPct(pct);
    if (pct >= 88) {
      syncProgress('read', pct, dwellSec);
    }
  };

  // Audiobook playback (Web Speech API)
  const startAudio = () => {
    if (!activeChapter) return;
    window.speechSynthesis?.cancel();
    if (audioTimerRef.current) clearInterval(audioTimerRef.current);

    if ('speechSynthesis' in window) {
      const utter = new SpeechSynthesisUtterance(`${activeChapter.title}. ${activeChapter.content}`);
      utter.lang = 'ru-RU';
      utter.rate = audioRate;
      utter.onend = () => {
        setAudioPlaying(false);
        setAudioPct(100);
        syncProgress('listen', 100, 0);
      };
      window.speechSynthesis.speak(utter);
    }

    setAudioPlaying(true);
    const estSeconds = Math.max(12, Math.round((activeChapter.word_count || 100) / (3.2 * audioRate)));
    audioTimerRef.current = setInterval(() => {
      setAudioPct((p) => {
        const next = Math.min(100, p + 100 / estSeconds);
        if (next >= 90) syncProgress('listen', next, 0);
        if (next >= 100) {
          clearInterval(audioTimerRef.current);
          setAudioPlaying(false);
        }
        return next;
      });
    }, 1000);
  };

  const stopAudio = () => {
    window.speechSynthesis?.cancel();
    if (audioTimerRef.current) clearInterval(audioTimerRef.current);
    setAudioPlaying(false);
  };

  // Animation storyboard player auto-advance
  const scenes = activeChapter?.storyboard?.scenes || [
    {
      sceneIndex: 1,
      durationSec: 6,
      camera: 'Панорамный старт',
      lighting: 'Кинематографический свет',
      mood: 'Погружение',
      palette: ['#312e81', '#7c3aed', '#06b6d4'],
      characters: [],
      voiceover: activeChapter?.summary || activeChapter?.title || '',
      sfx: 'Атмосферный эмбиент',
      subtitle: activeChapter?.summary || 'Раскадровка главы готова к генерации в Студии автора.',
    },
  ];

  useEffect(() => {
    if (!animPlaying || mode !== 'watch') return;
    const currentScene = scenes[sceneIdx];
    const t = setTimeout(() => {
      if (sceneIdx + 1 < scenes.length) {
        const nextIdx = sceneIdx + 1;
        setSceneIdx(nextIdx);
        const pct = Math.round(((nextIdx + 1) / scenes.length) * 100);
        syncProgress('watch', pct, 0);
      } else {
        setAnimPlaying(false);
        syncProgress('watch', 100, 0);
      }
    }, Math.min(4500, (currentScene?.durationSec || 5) * 650));
    return () => clearTimeout(t);
  }, [animPlaying, sceneIdx, mode, scenes.length]);

  const handleSubscribe = async () => {
    if (!user) return setAuthModalOpen(true);
    const res = await apiRequest(`/authors/${data.book.author.id}/subscribe`, { method: 'POST' });
    setData((prev) => ({ ...prev, book: { ...prev.book, is_subscribed_author: res.subscribed } }));
    showToast(res.subscribed ? 'Вы подписались на автора!' : 'Подписка отменена', 'success');
  };

  const handleFavorite = async () => {
    if (!user) return setAuthModalOpen(true);
    const res = await apiRequest(`/books/${bookId}/favorite`, { method: 'POST' });
    setData((prev) => ({ ...prev, book: { ...prev.book, is_favorite: res.is_favorite } }));
    showToast(res.is_favorite ? 'Книга добавлена в избранное' : 'Убрано из избранного', 'info');
  };

  const handleBookmark = async () => {
    if (!user) return setAuthModalOpen(true);
    if (!activeChapter) return;
    const res = await apiRequest(`/books/${bookId}/bookmarks`, {
      method: 'POST',
      body: { chapter_id: activeChapter.id, note: bookmarkNote || `Остановился на «${activeChapter.title}»` },
    });
    setBookmarkNote('');
    setData((prev) => ({ ...prev, bookmarks: [res.bookmark, ...(prev.bookmarks || [])] }));
    showToast('Закладка сохранена!', 'success');
  };

  const handleAddComment = async (e) => {
    e.preventDefault();
    if (!user) return setAuthModalOpen(true);
    if (!commentText.trim() || !activeChapter) return;
    const res = await apiRequest(`/chapters/${activeChapter.id}/comments`, { method: 'POST', body: { text: commentText } });
    setComments((prev) => [res.comment, ...prev]);
    setCommentText('');
    showToast('Комментарий опубликован', 'success');
  };

  const handleAddReview = async (e) => {
    e.preventDefault();
    if (!user) return setAuthModalOpen(true);
    if (!reviewText.trim()) return;
    const res = await apiRequest(`/books/${bookId}/reviews`, {
      method: 'POST',
      body: { rating: reviewRating, text: reviewText },
    });
    setData((prev) => ({ ...prev, reviews: res.reviews }));
    setReviewText('');
    showToast('Спасибо за отзыв!', 'success');
  };

  const handleReport = async () => {
    if (!user) return setAuthModalOpen(true);
    const details = window.prompt('Опишите жалобу (плагиат, нарушение авторских прав DMCA, возрастной рейтинг):');
    if (!details?.trim()) return;
    try {
      const res = await apiRequest('/moderation/reports', {
        method: 'POST',
        body: { target_type: 'book', target_id: bookId, reason: 'copyright_dmca', details },
      });
      showToast(res.message, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  if (loading || !data) {
    return <div className="card muted">Загружаем произведение…</div>;
  }

  const { book, worldBible, characters, reviews, branches } = data;
  const chProg = book.user_progress?.chapter_progress?.[String(activeChapter?.id)];
  const currentScene = scenes[sceneIdx] || scenes[0];

  return (
    <div>
      <button className="btn btn-sm" style={{ marginBottom: 16 }} onClick={() => navigate('library')}>
        <ArrowLeft size={15} /> Назад в библиотеку
      </button>

      {/* Book Header */}
      <div className="card" style={{ marginBottom: 20 }}>
        <div className="between" style={{ alignItems: 'flex-start' }}>
          <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', flex: 1 }}>
            <div
              style={{
                width: 112,
                height: 152,
                borderRadius: 14,
                background: book.cover_gradient,
                display: 'grid',
                placeItems: 'center',
                fontSize: '3rem',
                flexShrink: 0,
              }}
            >
              {book.cover_emoji}
            </div>
            <div style={{ flex: 1, minWidth: 240 }}>
              <div className="badges" style={{ marginBottom: 8 }}>
                <span className="badge badge-accent">{book.age_rating}</span>
                {book.universe_name && <span className="badge badge-cyan">Вселенная: {book.universe_name}</span>}
                {book.ai_assisted && (
                  <span className="badge badge-warning">
                    <Sparkles size={11} /> Создано с помощью ИИ
                  </span>
                )}
              </div>
              <h1 style={{ fontSize: '1.6rem', fontWeight: 800, lineHeight: 1.2 }}>{book.title}</h1>
              <div className="row muted" style={{ marginTop: 6, fontSize: '0.9rem' }}>
                <span>Автор: <strong>{book.author?.display_name}</strong></span>
                <span>·</span>
                <span className="row" style={{ gap: 4 }}>
                  <Star size={14} color="#fbbf24" fill="#fbbf24" /> {book.rating_avg || '—'} ({book.rating_count})
                </span>
              </div>
              <p style={{ marginTop: 10, color: 'var(--text-soft)', fontSize: '0.92rem' }}>{book.synopsis}</p>
              <div className="badges" style={{ marginTop: 12 }}>
                {book.genres.map((g) => (
                  <span key={g.id} className="badge">{g.name}</span>
                ))}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 210 }}>
            <button className={`btn btn-sm ${book.is_subscribed_author ? 'btn-success' : 'btn-primary'}`} onClick={handleSubscribe}>
              <UserPlus size={14} /> {book.is_subscribed_author ? 'Вы подписаны на автора' : 'Подписаться на автора'}
            </button>
            <button className="btn btn-sm" onClick={handleFavorite}>
              <Heart size={14} color={book.is_favorite ? '#ec4899' : 'currentColor'} fill={book.is_favorite ? '#ec4899' : 'none'} />
              {book.is_favorite ? 'В избранном' : 'В избранное'}
            </button>
            <button className="btn btn-sm btn-secondary" onClick={() => navigate('store')}>
              Купить / Поддержать ({book.price_ebook > 0 ? `${book.price_ebook} ₽` : 'Донат'})
            </button>
            <button className="btn btn-sm" onClick={handleReport} style={{ color: 'var(--text-muted)' }}>
              <Flag size={13} /> Пожаловаться / DMCA
            </button>
          </div>
        </div>

        {/* Author License & Verified Completion Banner */}
        <div className="divider" />
        <div className="between" style={{ fontSize: '0.84rem' }}>
          <div className="row">
            <ShieldCheck size={17} color="var(--success)" />
            <span>
              <strong>Лицензия автора:</strong>{' '}
              {book.license?.allow_fan_branches ? 'Фанатские развилки разрешены' : 'Фанатские развилки запрещены'} ·{' '}
              {book.license?.allow_char_redesign ? 'Редизайн героев разрешён' : 'Редизайн запрещён'} ·{' '}
              {book.license?.allow_fan_animation ? 'Фан-анимация разрешена' : 'Фан-анимация запрещена'}
            </span>
          </div>

          {book.user_progress?.is_book_completed ? (
            <button className="btn btn-sm btn-success" onClick={() => navigate('universes')}>
              <Unlock size={14} /> Оригинал пройден — можно создать развилку!
            </button>
          ) : (
            <span className="badge badge-warning">
              <Lock size={12} /> Пройдено глав: {book.user_progress?.completed_chapters_count || 0}/{chapters.length} (завершите для развилок)
            </span>
          )}
        </div>
      </div>

      {/* Chapter Selector + 3-Format Switcher */}
      <div className="card" style={{ marginBottom: 20 }}>
        <div className="between" style={{ marginBottom: 16 }}>
          <div className="row">
            <label style={{ fontWeight: 700, fontSize: '0.9rem' }}>Глава:</label>
            <select
              className="select"
              style={{ width: 'auto', minWidth: 260 }}
              value={activeChapterIdx}
              onChange={(e) => setActiveChapterIdx(Number(e.target.value))}
            >
              {chapters.map((ch, idx) => {
                const done = book.user_progress?.chapter_progress?.[String(ch.id)]?.verified_completed;
                return (
                  <option key={ch.id} value={idx}>
                    {done ? '✓ ' : ''}{ch.title} ({ch.word_count} слов)
                  </option>
                );
              })}
            </select>
          </div>

          <div className="row" role="tablist" aria-label="Формат знакомства">
            <button className={`tab-btn ${mode === 'read' ? 'active' : ''}`} onClick={() => { stopAudio(); setAnimPlaying(false); setMode('read'); }}>
              <BookOpen size={15} /> Чтение
            </button>
            <button className={`tab-btn ${mode === 'listen' ? 'active' : ''}`} onClick={() => { setAnimPlaying(false); setMode('listen'); }}>
              <Headphones size={15} /> Аудиокнига
            </button>
            <button className={`tab-btn ${mode === 'watch' ? 'active' : ''}`} onClick={() => { stopAudio(); setMode('watch'); }}>
              <Film size={15} /> Анимация
            </button>
          </div>
        </div>

        {!activeChapter ? (
          <div className="muted" style={{ padding: 24, textAlign: 'center' }}>У этой книги пока нет опубликованных глав.</div>
        ) : mode === 'read' ? (
          <div>
            {/* Reader Controls */}
            <div className="between" style={{ marginBottom: 12, padding: '10px 14px', borderRadius: 12, background: 'var(--bg-elevated)', border: '1px solid var(--border)' }}>
              <div className="row">
                <button className={`btn btn-sm ${paperTheme === 'paper-dark' ? 'btn-primary' : ''}`} onClick={() => setPaperTheme('paper-dark')}>Тёмная</button>
                <button className={`btn btn-sm ${paperTheme === 'paper-sepia' ? 'btn-primary' : ''}`} onClick={() => setPaperTheme('paper-sepia')}>Сепия</button>
                <button className={`btn btn-sm ${paperTheme === 'paper-light' ? 'btn-primary' : ''}`} onClick={() => setPaperTheme('paper-light')}>Светлая</button>
                <button className="btn btn-sm" onClick={() => setSerif((s) => !s)}>{serif ? 'Шрифт: Serif' : 'Шрифт: Sans'}</button>
                <button className="btn btn-sm" onClick={() => setFontSize((f) => Math.max(14, f - 1))}>A-</button>
                <span className="muted" style={{ fontSize: '0.82rem' }}>{fontSize}px</span>
                <button className="btn btn-sm" onClick={() => setFontSize((f) => Math.min(24, f + 1))}>A+</button>
              </div>
              <div className="row">
                <input
                  className="input"
                  style={{ width: 170, padding: '5px 10px', fontSize: '0.82rem' }}
                  placeholder="Заметка к закладке…"
                  value={bookmarkNote}
                  onChange={(e) => setBookmarkNote(e.target.value)}
                />
                <button className="btn btn-sm btn-secondary" onClick={handleBookmark}>
                  <Bookmark size={14} /> Закладка
                </button>
              </div>
            </div>

            {/* Verified reading progress bar */}
            <div style={{ marginBottom: 14 }}>
              <div className="between" style={{ fontSize: '0.8rem', marginBottom: 5 }}>
                <span className="muted">
                  Верификация чтения главы (защита от накрутки): прокрутка <strong>{Math.max(scrollPct, chProg?.read_pct || 0)}%</strong> · время <strong>{Math.max(dwellSec, chProg?.dwell_sec || 0)} сек.</strong>
                </span>
                {chProg?.verified_completed ? (
                  <span className="badge badge-success"><CheckCircle2 size={12} /> Глава засчитана!</span>
                ) : (
                  <button className="btn btn-sm" onClick={() => syncProgress('read', Math.max(scrollPct, 100), Math.max(dwellSec, 1))}>
                    Синхронизировать прогресс
                  </button>
                )}
              </div>
              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${chProg?.verified_completed ? 100 : Math.max(scrollPct, chProg?.read_pct || 0)}%` }} />
              </div>
              {progressMsg && <div className="muted" style={{ fontSize: '0.78rem', marginTop: 4 }}>{progressMsg}</div>}
            </div>

            {/* Prose Container */}
            <div ref={readerRef} onScroll={handleReaderScroll} className={`reader-surface ${paperTheme}`}>
              <h2 style={{ maxWidth: '72ch', margin: '0 auto 18px', fontSize: '1.35rem', fontWeight: 800 }}>
                {activeChapter.title}
              </h2>
              <div className={`reader-prose ${serif ? 'serif' : ''}`} style={{ fontSize }}>
                {activeChapter.content}
              </div>
              <div style={{ maxWidth: '72ch', margin: '28px auto 0', paddingTop: 18, borderTop: '1px solid rgba(148,163,184,0.2)' }} className="between">
                <button className="btn btn-sm" disabled={activeChapterIdx === 0} onClick={() => setActiveChapterIdx((i) => i - 1)}>
                  ← Предыдущая глава
                </button>
                <button
                  className="btn btn-sm btn-primary"
                  disabled={activeChapterIdx + 1 >= chapters.length}
                  onClick={() => {
                    syncProgress('read', 100, dwellSec);
                    setActiveChapterIdx((i) => i + 1);
                  }}
                >
                  Следующая глава →
                </button>
              </div>
            </div>
          </div>
        ) : mode === 'listen' ? (
          <div className="card" style={{ background: 'var(--bg-elevated)' }}>
            <div className="between" style={{ marginBottom: 14 }}>
              <div>
                <span className="badge badge-cyan">Аудиокнига · Синтез речи браузера (Нейро-озвучка по ролям — Версия 2)</span>
                <h3 style={{ fontSize: '1.2rem', fontWeight: 800, marginTop: 6 }}>{activeChapter.title}</h3>
              </div>
              <Volume2 size={26} color="var(--accent-2)" />
            </div>

            <div className="progress-track" style={{ marginBottom: 10 }}>
              <div className="progress-fill" style={{ width: `${Math.round(audioPct)}%` }} />
            </div>
            <div className="between muted" style={{ fontSize: '0.82rem', marginBottom: 18 }}>
              <span>Прослушано: {Math.round(audioPct)}%</span>
              <span>Оценка длительности: ~{Math.round(activeChapter.audio_duration_sec / 60)} мин.</span>
            </div>

            <div className="between">
              <div className="row">
                {!audioPlaying ? (
                  <button className="btn btn-primary" onClick={startAudio}>
                    <Play size={16} /> Слушать главу
                  </button>
                ) : (
                  <button className="btn btn-danger" onClick={stopAudio}>
                    <Square size={15} /> Остановить
                  </button>
                )}

                <label className="row" style={{ fontSize: '0.85rem' }}>
                  Скорость:
                  <select className="select" style={{ width: 'auto' }} value={audioRate} onChange={(e) => setAudioRate(Number(e.target.value))}>
                    {[0.75, 1, 1.25, 1.5, 2].map((r) => (
                      <option key={r} value={r}>{r}x</option>
                    ))}
                  </select>
                </label>

                <label className="row" style={{ fontSize: '0.85rem' }}>
                  Таймер сна:
                  <select className="select" style={{ width: 'auto' }} value={sleepMin} onChange={(e) => setSleepMin(Number(e.target.value))}>
                    <option value={0}>Выкл</option>
                    <option value={5}>5 мин</option>
                    <option value={15}>15 мин</option>
                    <option value={30}>30 мин</option>
                  </select>
                </label>
              </div>

              {chProg?.verified_completed && <span className="badge badge-success">Прослушивание засчитано!</span>}
            </div>
          </div>
        ) : (
          /* Watch Mode: Animation Chapter Player */
          <div>
            <div
              className="anim-stage"
              style={{
                background: `linear-gradient(135deg, ${currentScene.palette?.[0] || '#1e1b4b'}, ${currentScene.palette?.[1] || '#6d28d9'}, ${currentScene.palette?.[2] || '#06b6d4'})`,
              }}
            >
              <div className="between">
                <div className="badges">
                  <span className="badge" style={{ background: 'rgba(0,0,0,0.55)', color: '#fff', border: 'none' }}>
                    <Film size={12} /> Сцена {currentScene.sceneIndex} из {scenes.length}
                  </span>
                  <span className="badge" style={{ background: 'rgba(0,0,0,0.55)', color: '#fff', border: 'none' }}>
                    Стиль: {activeChapter.storyboard?.style || 'Аниме'}
                  </span>
                  <span className="badge" style={{ background: 'rgba(245,158,11,0.85)', color: '#111', border: 'none' }}>
                    Превью V3 · Интерактивный аниматик
                  </span>
                </div>
                <span className="badge" style={{ background: 'rgba(0,0,0,0.55)', color: '#fff', border: 'none' }}>
                  Камера: {currentScene.camera}
                </span>
              </div>

              <div style={{ textAlign: 'center', padding: '24px 0' }}>
                <div style={{ fontSize: '0.85rem', opacity: 0.85, marginBottom: 6 }}>
                  Освещение: {currentScene.lighting} · SFX: {currentScene.sfx}
                </div>
                <div style={{ fontSize: '1.3rem', fontWeight: 800, maxWidth: 680, margin: '0 auto' }}>
                  {currentScene.mood}
                </div>
                {currentScene.characters?.length > 0 && (
                  <div className="badges" style={{ justifyContent: 'center', marginTop: 12 }}>
                    {currentScene.characters.map((c, idx) => (
                      <span key={idx} className="badge" style={{ background: 'rgba(0,0,0,0.5)', color: '#fff' }}>
                        Персонаж закреплён: {c.name} ({c.visual_seed})
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {showSubtitles && (
                <div className="anim-subtitle">
                  <strong>[{animVoice}]:</strong> {currentScene.voiceover || currentScene.subtitle}
                </div>
              )}
            </div>

            <div className="between" style={{ marginTop: 14 }}>
              <div className="row">
                <button className="btn btn-primary btn-sm" onClick={() => setAnimPlaying((p) => !p)}>
                  {animPlaying ? <><Pause size={14} /> Пауза</> : <><Play size={14} /> Воспроизвести сцены</>}
                </button>
                <button className="btn btn-sm" disabled={sceneIdx === 0} onClick={() => setSceneIdx((i) => i - 1)}>
                  ← Кадр
                </button>
                <button
                  className="btn btn-sm"
                  disabled={sceneIdx + 1 >= scenes.length}
                  onClick={() => {
                    const next = sceneIdx + 1;
                    setSceneIdx(next);
                    syncProgress('watch', Math.round(((next + 1) / scenes.length) * 100), 0);
                  }}
                >
                  Кадр →
                </button>
                <button className="btn btn-sm" onClick={() => setShowSubtitles((s) => !s)}>
                  Субтитры: {showSubtitles ? 'ВКЛ' : 'ВЫКЛ'}
                </button>
              </div>
              <div className="row">
                <select className="select" style={{ width: 'auto', padding: '5px 10px', fontSize: '0.82rem' }} value={animVoice} onChange={(e) => setAnimVoice(e.target.value)}>
                  <option>Рассказчик RU</option>
                  <option>Многоголосая (V3 план)</option>
                </select>
                <select className="select" style={{ width: 'auto', padding: '5px 10px', fontSize: '0.82rem' }} value={animQuality} onChange={(e) => setAnimQuality(e.target.value)}>
                  <option>1080p HD (Аниматик)</option>
                  <option>720p</option>
                </select>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Tabs: Comments, World Bible & Characters, Reviews, Fan Branches */}
      <div className="card">
        <div className="tabs">
          <button className={`tab-btn ${infoTab === 'comments' ? 'active' : ''}`} onClick={() => setInfoTab('comments')}>
            <MessageSquare size={15} /> Комментарии к главе ({comments.length})
          </button>
          <button className={`tab-btn ${infoTab === 'lore' ? 'active' : ''}`} onClick={() => setInfoTab('lore')}>
            <Sparkles size={15} /> Библия мира и персонажи ({worldBible.length + characters.length})
          </button>
          <button className={`tab-btn ${infoTab === 'reviews' ? 'active' : ''}`} onClick={() => setInfoTab('reviews')}>
            <Star size={15} /> Отзывы ({reviews.length})
          </button>
          <button className={`tab-btn ${infoTab === 'branches' ? 'active' : ''}`} onClick={() => setInfoTab('branches')}>
            <GitBranch size={15} /> Фанатские ветки ({branches.length})
          </button>
        </div>

        {infoTab === 'comments' && (
          <div>
            <form onSubmit={handleAddComment} className="row" style={{ marginBottom: 16 }}>
              <input
                className="input"
                style={{ flex: 1 }}
                placeholder="Обсудить события этой главы…"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
              />
              <button className="btn btn-primary">Отправить</button>
            </form>
            {comments.length === 0 ? (
              <p className="muted">Пока нет комментариев к этой главе.</p>
            ) : (
              comments.map((cm) => (
                <div key={cm.id} style={{ padding: '12px 0', borderBottom: '1px solid var(--border)' }}>
                  <div className="row" style={{ marginBottom: 4 }}>
                    <div className="avatar" style={{ width: 26, height: 26, fontSize: '0.72rem', background: cm.avatar_color }}>
                      {cm.display_name.slice(0, 1)}
                    </div>
                    <strong>{cm.display_name}</strong>
                    <span className="muted" style={{ fontSize: '0.75rem' }}>{cm.created_at}</span>
                  </div>
                  <p style={{ fontSize: '0.92rem' }}>{cm.text}</p>
                </div>
              ))
            )}
          </div>
        )}

        {infoTab === 'lore' && (
          <div className="grid-2">
            <div>
              <h3 style={{ marginBottom: 10 }}>Библия мира (утверждённый канон)</h3>
              {worldBible.map((e) => (
                <div key={e.id} className="stat-card" style={{ marginBottom: 10 }}>
                  <div className="between">
                    <strong>{e.title}</strong>
                    <span className="badge badge-accent">{e.category}</span>
                  </div>
                  <p className="muted" style={{ fontSize: '0.86rem', marginTop: 6 }}>{e.content}</p>
                </div>
              ))}
            </div>
            <div>
              <h3 style={{ marginBottom: 10 }}>Персонажи и визуальные паспорта</h3>
              {characters.map((c) => (
                <div key={c.id} className="stat-card" style={{ marginBottom: 10 }}>
                  <div className="between">
                    <strong>{c.name}</strong>
                    <span className="badge badge-cyan">{c.role}</span>
                  </div>
                  <p style={{ fontSize: '0.85rem', marginTop: 6 }}>{c.bio}</p>
                  <div className="muted" style={{ fontSize: '0.8rem', marginTop: 6 }}>
                    <strong>Внешность:</strong> {c.appearance} · <strong>Seed:</strong> <code>{c.visual_seed}</code>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {infoTab === 'reviews' && (
          <div>
            <form onSubmit={handleAddReview} className="card" style={{ background: 'var(--bg-elevated)', marginBottom: 16 }}>
              <div className="between" style={{ marginBottom: 10 }}>
                <strong>Оставить рецензию</strong>
                <div className="row">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button key={n} type="button" className="icon-btn" style={{ width: 30, height: 30 }} onClick={() => setReviewRating(n)}>
                      <Star size={14} color={n <= reviewRating ? '#fbbf24' : 'var(--text-muted)'} fill={n <= reviewRating ? '#fbbf24' : 'none'} />
                    </button>
                  ))}
                </div>
              </div>
              <textarea className="textarea" style={{ minHeight: 74, marginBottom: 10 }} placeholder="Поделитесь впечатлениями о книге…" value={reviewText} onChange={(e) => setReviewText(e.target.value)} />
              <button className="btn btn-primary btn-sm">Опубликовать отзыв</button>
            </form>
            {reviews.map((r) => (
              <div key={r.id} style={{ padding: '12px 0', borderBottom: '1px solid var(--border)' }}>
                <div className="between">
                  <strong>{r.display_name}</strong>
                  <span className="badge badge-warning">★ {r.rating}/5</span>
                </div>
                <p style={{ marginTop: 6, fontSize: '0.9rem' }}>{r.text}</p>
              </div>
            ))}
          </div>
        )}

        {infoTab === 'branches' && (
          <div>
            <div className="between" style={{ marginBottom: 14 }}>
              <p className="muted" style={{ fontSize: '0.88rem' }}>
                Альтернативные сюжетные линии и редизайны, созданные читателями после прохождения оригинала.
              </p>
              <button className="btn btn-primary btn-sm" onClick={() => navigate('universes')}>
                <GitBranch size={14} /> Перейти во Вселенные / Создать ветку
              </button>
            </div>
            {branches.length === 0 ? (
              <p className="muted">Пока нет фанатских развилок для этой книги.</p>
            ) : (
              branches.map((br) => (
                <div key={br.id} className="stat-card" style={{ marginBottom: 10 }}>
                  <div className="between">
                    <strong>{br.title}</strong>
                    <span className={`badge ${br.approval_status === 'approved_canon' ? 'badge-success' : 'badge-cyan'}`}>
                      {br.approval_status === 'approved_canon' ? 'Официально одобрено автором' : br.branch_type === 'character_redesign' ? 'Редизайн персонажей' : 'Фанатская развилка'}
                    </span>
                  </div>
                  <p className="muted" style={{ fontSize: '0.86rem', marginTop: 4 }}>{br.premise}</p>
                  <p style={{ fontSize: '0.9rem', marginTop: 8, whiteSpace: 'pre-wrap' }}>{br.content}</p>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
