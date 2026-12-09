import React, { useEffect, useState } from 'react';
import { GitBranch, Lock, Unlock, ThumbsUp, Award, Palette, Sparkles, BookOpen, ShieldCheck } from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { useApp } from '../context/AppContext.jsx';

export default function UniversesPage() {
  const { user, openBook, showToast, setAuthModalOpen } = useApp();
  const [books, setBooks] = useState([]);
  const [branches, setBranches] = useState([]);
  const [filterBookId, setFilterBookId] = useState('');

  // Create fan branch form
  const [targetBookId, setTargetBookId] = useState('');
  const [branchType, setBranchType] = useState('fan_branch');
  const [title, setTitle] = useState('');
  const [premise, setPremise] = useState('');
  const [content, setContent] = useState('');
  const [charRedesignNote, setCharRedesignNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const load = async () => {
    const [bRes, brRes] = await Promise.all([
      apiRequest('/books'),
      apiRequest(filterBookId ? `/branches?bookId=${filterBookId}` : '/branches'),
    ]);
    const list = bRes.books || [];
    setBooks(list);
    setBranches(brRes.branches || []);
    if (list.length && !targetBookId) setTargetBookId(String(list[0].id));
  };

  useEffect(() => {
    load();
  }, [user?.id, filterBookId]);

  const targetBook = books.find((b) => String(b.id) === String(targetBookId));
  const isOwner = user && targetBook && targetBook.author_id === user.id;
  const isCompleted = Boolean(targetBook?.user_progress?.is_book_completed);
  const licenseAllows =
    targetBook &&
    (isOwner ||
      (branchType === 'character_redesign'
        ? targetBook.license?.allow_char_redesign
        : branchType === 'fan_animation'
        ? targetBook.license?.allow_fan_animation
        : targetBook.license?.allow_fan_branches));
  const canCreate = Boolean(user && targetBook && licenseAllows && (isOwner || isCompleted || targetBook.license?.require_completion_to_fork === false));

  const handleCreateBranch = async (e) => {
    e.preventDefault();
    if (!user) return setAuthModalOpen(true);
    setSubmitting(true);
    try {
      await apiRequest(`/books/${targetBookId}/branches`, {
        method: 'POST',
        body: {
          branch_type: branchType,
          title,
          premise,
          content,
          character_changes: branchType === 'character_redesign' && charRedesignNote.trim() ? { 'Визуальная концепция': charRedesignNote.trim() } : null,
        },
      });
      setTitle('');
      setPremise('');
      setContent('');
      setCharRedesignNote('');
      showToast('Ваша альтернативная ветка опубликована во вселенной!', 'success');
      load();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVote = async (branchId) => {
    if (!user) return setAuthModalOpen(true);
    const res = await apiRequest(`/branches/${branchId}/vote`, { method: 'POST' });
    setBranches((prev) => prev.map((b) => (b.id === branchId ? { ...b, votes_count: res.votes_count } : b)));
  };

  const handleApprove = async (branchId) => {
    try {
      const res = await apiRequest(`/branches/${branchId}/approve`, { method: 'POST' });
      showToast(res.approval_status === 'approved_canon' ? 'Одобрено в официальный канон!' : 'Статус изменён', 'success');
      load();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  return (
    <div>
      <div className="section-header">
        <div>
          <h1 className="section-title">Вселенные и фанатские развилки</h1>
          <p className="section-sub">
            Создавайте альтернативные сюжеты, концовки и редизайны персонажей в рамках авторских лицензий — только после подтверждённого прохождения оригинала!
          </p>
        </div>
      </div>

      {/* Create Fan Branch Card with Live Gate Inspector */}
      <div className="card" style={{ marginBottom: 24 }}>
        <div className="between" style={{ marginBottom: 14 }}>
          <h2 className="row"><GitBranch size={19} color="var(--accent)" /> Создать альтернативную сюжетную линию или редизайн</h2>
          <span className="badge badge-accent"><ShieldCheck size={12} /> Защита канона и прав автора</span>
        </div>

        <div className="grid-2" style={{ marginBottom: 14 }}>
          <div className="field">
            <label>Выберите оригинальное произведение</label>
            <select className="select" value={targetBookId} onChange={(e) => setTargetBookId(e.target.value)}>
              {books.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.title} ({b.universe_name}) — {b.user_progress?.is_book_completed ? '✓ Пройдено' : 'Не пройдено'}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Формат фанатского творчества</label>
            <select className="select" value={branchType} onChange={(e) => setBranchType(e.target.value)}>
              <option value="fan_branch">Альтернативное развитие событий / развилка</option>
              <option value="alt_ending">Альтернативная концовка</option>
              <option value="character_redesign">Перерисовка персонажей (с сохранением сюжета)</option>
              <option value="fan_animation">Фанатская анимационная адаптация (концепт V3)</option>
            </select>
          </div>
        </div>

        {/* Gate status visual banner */}
        {targetBook && (
          <div
            className="stat-card"
            style={{
              marginBottom: 16,
              borderColor: canCreate ? 'var(--success)' : 'var(--warning)',
              background: canCreate ? 'rgba(16,185,129,0.08)' : 'rgba(245,158,11,0.08)',
            }}
          >
            <div className="between">
              <div>
                <div className="row" style={{ fontWeight: 700, marginBottom: 4 }}>
                  {canCreate ? (
                    <><Unlock size={16} color="var(--success)" /> Доступ к созданию развилки открыт!</>
                  ) : (
                    <><Lock size={16} color="var(--warning)" /> Создание развилки заблокировано</>
                  )}
                </div>
                <div className="muted" style={{ fontSize: '0.84rem' }}>
                  {!user
                    ? 'Войдите в аккаунт для проверки прогресса.'
                    : !licenseAllows
                    ? `Лицензия автора «${targetBook.author?.display_name}» запрещает этот тип фанатского контента для книги «${targetBook.title}».`
                    : !isOwner && !isCompleted
                    ? `Вы прошли ${targetBook.user_progress?.completed_chapters_count || 0} из ${targetBook.chapters_count} глав. Завершите оригинал в режиме Чтения, Аудиокниги или Анимации (простое открытие не засчитывается).`
                    : isOwner
                    ? 'Вы — автор оригинала и можете публиковать канонические альтернативные ветки.'
                    : `Подтверждено прохождение оригинала (формат: ${targetBook.user_progress?.completed_via || 'read'}). Лицензия автора соблюдена!`}
                </div>
              </div>
              {!isCompleted && !isOwner && (
                <button className="btn btn-sm btn-primary" onClick={() => openBook(targetBook.id)}>
                  <BookOpen size={14} /> Пройти оригинал
                </button>
              )}
            </div>
          </div>
        )}

        <form onSubmit={handleCreateBranch}>
          <div className="field">
            <label>Название вашей ветки или редизайна</label>
            <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Например: Что, если главный герой отказался от сделки?" required />
          </div>
          <div className="field">
            <label>Точка расхождения с оригиналом (завязка)</label>
            <input className="input" value={premise} onChange={(e) => setPremise(e.target.value)} placeholder="После какой сцены сюжет идёт иначе или что меняется во внешности героев?" required />
          </div>
          {branchType === 'character_redesign' && (
            <div className="field">
              <label className="row"><Palette size={14} /> Описание нового визуального стиля персонажей (оригинальный сюжет сохраняется)</label>
              <input className="input" value={charRedesignNote} onChange={(e) => setCharRedesignNote(e.target.value)} placeholder="Например: стиль готического аниме, смена палитры костюмов…" />
            </div>
          )}
          <div className="field">
            <label>Текст альтернативной главы / описания</label>
            <textarea className="textarea" value={content} onChange={(e) => setContent(e.target.value)} placeholder="Напишите развитие альтернативной ветки…" required />
          </div>
          <button className="btn btn-primary" disabled={submitting || !canCreate}>
            <Sparkles size={15} /> {submitting ? 'Публикация…' : 'Опубликовать фанатскую ветку'}
          </button>
        </form>
      </div>

      {/* Branches Feed */}
      <div className="between" style={{ marginBottom: 14 }}>
        <h2 style={{ fontSize: '1.25rem', fontWeight: 800 }}>Лента веток и альтернативных версий ({branches.length})</h2>
        <select className="select" style={{ width: 'auto', minWidth: 240 }} value={filterBookId} onChange={(e) => setFilterBookId(e.target.value)}>
          <option value="">Все литературные вселенные</option>
          {books.map((b) => (
            <option key={b.id} value={b.id}>{b.title}</option>
          ))}
        </select>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {branches.map((br) => (
          <article key={br.id} className="card">
            <div className="between" style={{ marginBottom: 8 }}>
              <div className="badges">
                {br.approval_status === 'approved_canon' ? (
                  <span className="badge badge-success"><Award size={12} /> Официально одобрено автором</span>
                ) : br.branch_type === 'character_redesign' ? (
                  <span className="badge badge-accent"><Palette size={12} /> Редизайн персонажей</span>
                ) : (
                  <span className="badge badge-cyan"><GitBranch size={12} /> Фанатская развилка</span>
                )}
                <span className="badge">Вселенная: {br.universe_name || br.book_title}</span>
                {br.verified_completion_proof && (
                  <span className="badge" title="Серверное подтверждение прохождения оригинала">
                    ✓ Прохождение подтверждено
                  </span>
                )}
              </div>

              <div className="row">
                <button className="btn btn-sm" onClick={() => handleVote(br.id)}>
                  <ThumbsUp size={13} /> {br.votes_count}
                </button>
                {user && user.id === br.original_author_id && (
                  <button className="btn btn-sm btn-success" onClick={() => handleApprove(br.id)}>
                    {br.approval_status === 'approved_canon' ? 'Убрать из канона' : 'Одобрить в канон'}
                  </button>
                )}
              </div>
            </div>

            <h3 style={{ fontSize: '1.12rem', fontWeight: 800 }}>{br.title}</h3>
            <div className="muted" style={{ fontSize: '0.82rem', marginBottom: 8 }}>
              Оригинал: <button style={{ background: 'none', border: 'none', color: 'var(--accent)', fontWeight: 700 }} onClick={() => openBook(br.book_id)}>{br.book_title}</button> · Создатель ветки: <strong>{br.author_name}</strong>
            </div>
            <p className="muted" style={{ fontSize: '0.88rem', marginBottom: 10 }}><em>{br.premise}</em></p>
            <p style={{ fontSize: '0.92rem', whiteSpace: 'pre-wrap' }}>{br.content}</p>

            {br.character_changes && (
              <div className="stat-card" style={{ marginTop: 12 }}>
                <strong style={{ fontSize: '0.84rem' }}>Изменения образов персонажей:</strong>
                {Object.entries(br.character_changes).map(([k, v]) => (
                  <div key={k} className="muted" style={{ fontSize: '0.83rem', marginTop: 4 }}>
                    <strong>{k}:</strong> {v}
                  </div>
                ))}
              </div>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}
