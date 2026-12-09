import React, { useEffect, useState } from 'react';
import {
  Sparkles,
  BookPlus,
  Edit3,
  Globe,
  Users,
  GitBranch,
  FileText,
  ShieldAlert,
  Film,
  BarChart3,
  Save,
  CheckCircle2,
  Plus,
  Calendar,
} from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { useApp } from '../context/AppContext.jsx';

const COVER_PRESETS = [
  { label: 'Астральный фиолет', value: 'linear-gradient(135deg, #312e81 0%, #7c3aed 55%, #db2777 100%)' },
  { label: 'Неон Киберпанк', value: 'linear-gradient(135deg, #0f172a 0%, #0369a1 52%, #06b6d4 100%)' },
  { label: 'Изумрудный Квест', value: 'linear-gradient(135deg, #064e3b 0%, #059669 52%, #eab308 100%)' },
  { label: 'Янтарная Эпоха', value: 'linear-gradient(135deg, #451a03 0%, #9a3412 52%, #d97706 100%)' },
];

const ANIM_STYLES = [
  'Аниме',
  '2D-анимация',
  '3D',
  'Стилизованное фэнтези',
  'Комикс',
  'Визуальная новелла',
  'Кинематографическая анимация',
  'Мультяшный стиль',
];

export default function AuthorStudioPage() {
  const { user, genres, showToast, setAuthModalOpen, switchDemo, openBook } = useApp();
  const [studioTab, setStudioTab] = useState('ai'); // books | editor | ai | animation | analytics
  const [myBooks, setMyBooks] = useState([]);
  const [selectedBookId, setSelectedBookId] = useState('');
  const [bookDetail, setBookDetail] = useState(null);
  const [aiStatus, setAiStatus] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [jobs, setJobs] = useState([]);

  // New book form
  const [newTitle, setNewTitle] = useState('');
  const [newUniverse, setNewUniverse] = useState('');
  const [newSynopsis, setNewSynopsis] = useState('');
  const [newAge, setNewAge] = useState('12+');
  const [newPriceEbook, setNewPriceEbook] = useState(0);
  const [newPricePrint, setNewPricePrint] = useState(990);
  const [newPrintAvail, setNewPrintAvail] = useState(true);
  const [newCover, setNewCover] = useState(COVER_PRESETS[0].value);
  const [newGenreIds, setNewGenreIds] = useState([]);
  const [licenseCfg, setLicenseCfg] = useState({
    allow_fan_branches: true,
    allow_char_redesign: true,
    allow_fan_animation: false,
    require_completion_to_fork: true,
    allow_commercial_fan_works: true,
    original_author_share_pct: 50,
  });

  // Chapter editor state
  const [editingChapterId, setEditingChapterId] = useState('new');
  const [chTitle, setChTitle] = useState('');
  const [chContent, setChContent] = useState('');
  const [chSummary, setChSummary] = useState('');
  const [chStatus, setChStatus] = useState('published');
  const [chScheduledAt, setChScheduledAt] = useState('');
  const [autoSaveMsg, setAutoSaveMsg] = useState('');

  // 6-Stage AI Co-Writer State
  const [aiStage, setAiStage] = useState(1);
  const [aiBusy, setAiBusy] = useState(false);
  // Stage 1
  const [ideaForm, setIdeaForm] = useState({
    genre: 'Фэнтези + Стимпанк',
    mood: 'Эпическое',
    setting: 'Летающий архипелаг над облачным океаном',
    era: 'Эпоха паровых маяков',
    ageRating: '12+',
    style: 'Кинематографическая проза',
    volume: 'Роман (12 глав)',
    seedIdea: '',
  });
  const [concepts, setConcepts] = useState([]);
  const [chosenConcept, setChosenConcept] = useState(null);
  // Stage 2
  const [generatedWorld, setGeneratedWorld] = useState([]);
  // Stage 3
  const [generatedChars, setGeneratedChars] = useState([]);
  // Stage 4
  const [plotSituation, setPlotSituation] = useState('Герой получает секретную карту, но на след уже вышли преследователи.');
  const [customPlotDir, setCustomPlotDir] = useState('');
  const [plotOptions, setPlotOptions] = useState([]);
  const [selectedPlotChoice, setSelectedPlotChoice] = useState('');
  // Stage 5
  const [aiChapterTitle, setAiChapterTitle] = useState('Глава: Точка невозврата');
  const [aiCustomNote, setAiCustomNote] = useState('');
  const [chapterDraft, setChapterDraft] = useState(null);
  // Stage 6
  const [consistencyText, setConsistencyText] = useState('');
  const [consistencyResult, setConsistencyResult] = useState(null);

  // Animation Studio state
  const [animChapterId, setAnimChapterId] = useState('');
  const [animStyle, setAnimStyle] = useState('Аниме');
  const [generatedStoryboard, setGeneratedStoryboard] = useState(null);

  const loadStudioData = async () => {
    if (!user) return;
    try {
      const [booksRes, statusRes, analyticsRes, jobsRes] = await Promise.all([
        apiRequest(`/books?authorId=${user.id}`),
        apiRequest('/ai/status'),
        apiRequest('/studio/analytics'),
        apiRequest('/ai/jobs'),
      ]);
      const list = booksRes.books || [];
      setMyBooks(list);
      setAiStatus(statusRes.provider);
      setAnalytics(analyticsRes);
      setJobs(jobsRes.jobs || []);
      if (list.length && !selectedBookId) {
        setSelectedBookId(String(list[0].id));
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadStudioData();
  }, [user?.id]);

  const loadBookDetail = async (id) => {
    if (!id) {
      setBookDetail(null);
      return;
    }
    try {
      const res = await apiRequest(`/books/${id}`);
      setBookDetail(res);
      if (res.chapters?.length && !animChapterId) {
        setAnimChapterId(String(res.chapters[0].id));
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (selectedBookId) loadBookDetail(selectedBookId);
  }, [selectedBookId]);

  // Auto-save for existing chapter
  useEffect(() => {
    if (editingChapterId === 'new' || !chContent.trim() || !user) return;
    const t = setTimeout(async () => {
      try {
        await apiRequest(`/chapters/${editingChapterId}`, {
          method: 'PATCH',
          body: { title: chTitle, content: chContent, summary: chSummary, status: chStatus, scheduled_at: chScheduledAt || null },
        });
        setAutoSaveMsg(`Автосохранено в ${new Date().toLocaleTimeString('ru-RU')}`);
      } catch {
        // ignore
      }
    }, 1800);
    return () => clearTimeout(t);
  }, [chTitle, chContent, chSummary, chStatus]);

  if (!user) {
    return (
      <div className="card" style={{ textAlign: 'center', padding: 48 }}>
        <Sparkles size={34} color="var(--accent)" style={{ marginBottom: 12 }} />
        <h1 style={{ fontSize: '1.5rem', fontWeight: 800, marginBottom: 8 }}>Студия автора StoryVerse</h1>
        <p className="muted" style={{ maxWidth: 520, margin: '0 auto 20px' }}>
          Войдите или зарегистрируйтесь, чтобы создавать собственные книги, работать с 6-этапным ИИ-соавтором, Библией мира и Анимационной студией.
        </p>
        <div className="row" style={{ justifyContent: 'center' }}>
          <button className="btn btn-primary" onClick={() => setAuthModalOpen(true)}>Войти / Зарегистрироваться</button>
          <button className="btn btn-secondary" onClick={() => switchDemo('elena_author')}>Открыть как писатель Елена</button>
        </div>
      </div>
    );
  }

  const handleCreateBook = async (e) => {
    e.preventDefault();
    try {
      const res = await apiRequest('/books', {
        method: 'POST',
        body: {
          title: newTitle,
          universe_name: newUniverse || newTitle,
          synopsis: newSynopsis,
          age_rating: newAge,
          price_ebook: Number(newPriceEbook) || 0,
          price_print: Number(newPricePrint) || 0,
          print_available: newPrintAvail,
          cover_gradient: newCover,
          genre_ids: newGenreIds.length ? newGenreIds : genres.slice(0, 2).map((g) => g.id),
          ai_assisted: true,
          license: licenseCfg,
        },
      });
      showToast(`Книга «${res.book.title}» создана!`, 'success');
      setNewTitle('');
      setNewSynopsis('');
      setNewUniverse('');
      await loadStudioData();
      setSelectedBookId(String(res.book.id));
      setStudioTab('editor');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleSelectChapterForEdit = (id) => {
    setEditingChapterId(id);
    setAutoSaveMsg('');
    if (id === 'new') {
      setChTitle('');
      setChContent('');
      setChSummary('');
      setChStatus('published');
      setChScheduledAt('');
    } else {
      const found = bookDetail?.chapters?.find((c) => String(c.id) === String(id));
      if (found) {
        setChTitle(found.title);
        setChContent(found.content);
        setChSummary(found.summary || '');
        setChStatus(found.status);
        setChScheduledAt(found.scheduled_at || '');
      }
    }
  };

  const handleSaveChapter = async (e) => {
    e.preventDefault();
    if (!selectedBookId) return showToast('Сначала выберите или создайте книгу.', 'error');
    try {
      if (editingChapterId === 'new') {
        const res = await apiRequest(`/books/${selectedBookId}/chapters`, {
          method: 'POST',
          body: { title: chTitle, content: chContent, summary: chSummary, status: chStatus, scheduled_at: chScheduledAt || null },
        });
        showToast('Новая глава сохранена!', 'success');
        await loadBookDetail(selectedBookId);
        setEditingChapterId(String(res.chapter.id));
      } else {
        await apiRequest(`/chapters/${editingChapterId}`, {
          method: 'PATCH',
          body: { title: chTitle, content: chContent, summary: chSummary, status: chStatus, scheduled_at: chScheduledAt || null },
        });
        showToast('Изменения в главе сохранены!', 'success');
        await loadBookDetail(selectedBookId);
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  // --- AI HANDLERS ---
  const runStage1 = async () => {
    setAiBusy(true);
    try {
      const res = await apiRequest('/ai/stage/idea', { method: 'POST', body: ideaForm });
      setConcepts(res.concepts || []);
      showToast('ИИ предложил 3 концепции произведения!', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setAiBusy(false);
    }
  };

  const runStage2 = async () => {
    setAiBusy(true);
    try {
      const res = await apiRequest('/ai/stage/world', {
        method: 'POST',
        body: {
          bookTitle: bookDetail?.book?.title || chosenConcept?.title || 'Новая книга',
          genre: ideaForm.genre,
          setting: ideaForm.setting,
          concept: chosenConcept?.synopsis || bookDetail?.book?.synopsis || '',
        },
      });
      setGeneratedWorld(res.entries || []);
      showToast('Элементы мира сгенерированы! Вы можете отредактировать и сохранить их в Библию мира.', 'success');
    } finally {
      setAiBusy(false);
    }
  };

  const saveWorldEntry = async (entry) => {
    if (!selectedBookId) return showToast('Выберите книгу вверху Студии, чтобы сохранить запись в её Библию мира.', 'error');
    await apiRequest(`/books/${selectedBookId}/world-bible`, { method: 'POST', body: entry });
    await loadBookDetail(selectedBookId);
    showToast(`Запись «${entry.title}» закреплена в Библии мира!`, 'success');
  };

  const runStage3 = async () => {
    setAiBusy(true);
    try {
      const res = await apiRequest('/ai/stage/characters', {
        method: 'POST',
        body: {
          bookTitle: bookDetail?.book?.title || chosenConcept?.title || 'Новая книга',
          genre: ideaForm.genre,
          worldSummary: (bookDetail?.worldBible || []).map((w) => w.title).join(', '),
        },
      });
      setGeneratedChars(res.characters || []);
      showToast('Карточки персонажей созданы!', 'success');
    } finally {
      setAiBusy(false);
    }
  };

  const saveCharacter = async (char) => {
    if (!selectedBookId) return showToast('Выберите книгу вверху Студии.', 'error');
    await apiRequest(`/books/${selectedBookId}/characters`, { method: 'POST', body: char });
    await loadBookDetail(selectedBookId);
    showToast(`Персонаж «${char.name}» утверждён в канон!`, 'success');
  };

  const runStage4 = async () => {
    setAiBusy(true);
    try {
      const res = await apiRequest('/ai/stage/plot-options', {
        method: 'POST',
        body: {
          bookTitle: bookDetail?.book?.title || chosenConcept?.title || 'Новая история',
          currentSituation: plotSituation,
          charactersSummary: (bookDetail?.characters || []).map((c) => c.name).join(', '),
          customDirection: customPlotDir,
        },
      });
      setPlotOptions(res.options || []);
      showToast('Сгенерированы варианты сюжетных развилок!', 'success');
    } finally {
      setAiBusy(false);
    }
  };

  const addPlotNode = async (title, content, label) => {
    if (!selectedBookId) return showToast('Выберите книгу, чтобы сохранить ветку в дерево сюжета.', 'error');
    const parentId = bookDetail?.storyNodes?.length ? bookDetail.storyNodes[bookDetail.storyNodes.length - 1].id : null;
    await apiRequest(`/books/${selectedBookId}/story-nodes`, {
      method: 'POST',
      body: { parent_node_id: parentId, branch_label: label, title, content },
    });
    setSelectedPlotChoice(title);
    await loadBookDetail(selectedBookId);
    showToast('Развилка добавлена в дерево сюжета!', 'success');
  };

  const runStage5 = async () => {
    setAiBusy(true);
    try {
      const res = await apiRequest('/ai/stage/chapter', {
        method: 'POST',
        body: {
          bookId: selectedBookId || null,
          bookTitle: bookDetail?.book?.title || chosenConcept?.title || 'Новая книга',
          chapterTitle: aiChapterTitle,
          plotChoice: selectedPlotChoice || customPlotDir || 'Спасти союзника и раскрыть правду',
          customNote: aiCustomNote,
        },
      });
      setChapterDraft(res);
      setConsistencyText(res.fullText || '');
      showToast('План, сцены и черновик главы готовы!', 'success');
    } finally {
      setAiBusy(false);
    }
  };

  const publishDraftAsChapter = async () => {
    if (!selectedBookId || !chapterDraft) return showToast('Сначала выберите книгу и сгенерируйте черновик.', 'error');
    const combined = chapterDraft.scenes?.map((s) => s.draftText).join('\n\n***\n\n') || chapterDraft.fullText;
    await apiRequest(`/books/${selectedBookId}/chapters`, {
      method: 'POST',
      body: {
        title: aiChapterTitle,
        content: combined,
        summary: chapterDraft.outline?.[0] || '',
        status: 'published',
        ai_generated: true,
      },
    });
    await loadBookDetail(selectedBookId);
    showToast('Глава опубликована в книге с маркировкой ИИ!', 'success');
  };

  const runStage6Consistency = async () => {
    setAiBusy(true);
    try {
      const res = await apiRequest('/ai/check-consistency', {
        method: 'POST',
        body: { bookId: selectedBookId || null, draftText: consistencyText },
      });
      setConsistencyResult(res);
    } finally {
      setAiBusy(false);
    }
  };

  const runAnimationStoryboard = async () => {
    if (!selectedBookId || !animChapterId) return showToast('Выберите книгу и главу для раскадровки.', 'error');
    setAiBusy(true);
    try {
      const res = await apiRequest('/ai/animation/storyboard', {
        method: 'POST',
        body: { bookId: Number(selectedBookId), chapterId: Number(animChapterId), style: animStyle },
      });
      setGeneratedStoryboard(res.storyboard);
      await loadStudioData();
      await loadBookDetail(selectedBookId);
      showToast('Раскадровка сгенерирована и прикреплена к главе!', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setAiBusy(false);
    }
  };

  const handleApproveBranch = async (branchId) => {
    const res = await apiRequest(`/branches/${branchId}/approve`, { method: 'POST' });
    await loadStudioData();
    showToast(res.approval_status === 'approved_canon' ? 'Фанатская ветка одобрена в официальный канон!' : 'Статус возвращён в сообщество', 'success');
  };

  return (
    <div>
      <div className="section-header">
        <div>
          <div className="badges" style={{ marginBottom: 6 }}>
            <span className="badge badge-accent"><Sparkles size={12} /> Профессиональный режим</span>
            {aiStatus && <span className="badge badge-cyan">{aiStatus.label}</span>}
          </div>
          <h1 className="section-title">Студия автора</h1>
          <p className="section-sub">Редактор книг, 6-этапный ИИ-помощник, Библия мира, Анимационная студия и управление правами</p>
        </div>

        <div className="row">
          {myBooks.length > 0 ? (
            <select
              className="select"
              style={{ width: 'auto', minWidth: 250 }}
              value={selectedBookId}
              onChange={(e) => {
                setSelectedBookId(e.target.value);
                setEditingChapterId('new');
              }}
            >
              {myBooks.map((b) => (
                <option key={b.id} value={b.id}>
                  Проект: {b.title}
                </option>
              ))}
            </select>
          ) : (
            <button className="btn btn-sm btn-secondary" onClick={() => switchDemo('elena_author')}>
              Демо: переключиться на автора Елену
            </button>
          )}
          <button className="btn btn-primary btn-sm" onClick={() => setStudioTab('books')}>
            <BookPlus size={15} /> Новая книга
          </button>
        </div>
      </div>

      <div className="tabs">
        <button className={`tab-btn ${studioTab === 'ai' ? 'active' : ''}`} onClick={() => setStudioTab('ai')}>
          <Sparkles size={15} /> ИИ-помощник (6 этапов)
        </button>
        <button className={`tab-btn ${studioTab === 'editor' ? 'active' : ''}`} onClick={() => setStudioTab('editor')}>
          <Edit3 size={15} /> Редактор глав
        </button>
        <button className={`tab-btn ${studioTab === 'books' ? 'active' : ''}`} onClick={() => setStudioTab('books')}>
          <BookPlus size={15} /> Создать книгу и лицензию
        </button>
        <button className={`tab-btn ${studioTab === 'animation' ? 'active' : ''}`} onClick={() => setStudioTab('animation')}>
          <Film size={15} /> Анимационная студия (V3)
        </button>
        <button className={`tab-btn ${studioTab === 'analytics' ? 'active' : ''}`} onClick={() => setStudioTab('analytics')}>
          <BarChart3 size={15} /> Аналитика и одобрение веток
        </button>
      </div>

      {/* TAB 1: 6-STAGE AI CO-WRITER */}
      {studioTab === 'ai' && (
        <div>
          <div className="row" style={{ marginBottom: 18 }}>
            {[
              [1, '1. Идея', Sparkles],
              [2, '2. Мир', Globe],
              [3, '3. Персонажи', Users],
              [4, '4. Дерево сюжета', GitBranch],
              [5, '5. Глава', FileText],
              [6, '6. Библия мира', ShieldAlert],
            ].map(([num, label, Icon]) => (
              <button
                key={num}
                className={`chip ${aiStage === num ? 'selected' : ''}`}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                onClick={() => setAiStage(num)}
              >
                <Icon size={14} /> {label}
              </button>
            ))}
          </div>

          {aiStage === 1 && (
            <div className="card">
              <h2 style={{ marginBottom: 6 }}>Этап 1. Создание идеи произведения</h2>
              <p className="muted" style={{ fontSize: '0.88rem', marginBottom: 16 }}>
                Задайте параметры истории — ИИ предложит 3 концепции на выбор, или введите свою задумку.
              </p>
              <div className="grid-3">
                <div className="field">
                  <label>Жанр / сочетание жанров</label>
                  <input className="input" value={ideaForm.genre} onChange={(e) => setIdeaForm({ ...ideaForm, genre: e.target.value })} />
                </div>
                <div className="field">
                  <label>Настроение</label>
                  <select className="select" value={ideaForm.mood} onChange={(e) => setIdeaForm({ ...ideaForm, mood: e.target.value })}>
                    <option>Эпическое</option>
                    <option>Мрачное</option>
                    <option>Напряжённое</option>
                    <option>Атмосферное</option>
                    <option>Романтичное</option>
                    <option>Ироничное</option>
                  </select>
                </div>
                <div className="field">
                  <label>Эпоха</label>
                  <input className="input" value={ideaForm.era} onChange={(e) => setIdeaForm({ ...ideaForm, era: e.target.value })} />
                </div>
                <div className="field">
                  <label>Сеттинг</label>
                  <input className="input" value={ideaForm.setting} onChange={(e) => setIdeaForm({ ...ideaForm, setting: e.target.value })} />
                </div>
                <div className="field">
                  <label>Стиль повествования</label>
                  <input className="input" value={ideaForm.style} onChange={(e) => setIdeaForm({ ...ideaForm, style: e.target.value })} />
                </div>
                <div className="field">
                  <label>Объём и возраст</label>
                  <input className="input" value={ideaForm.volume} onChange={(e) => setIdeaForm({ ...ideaForm, volume: e.target.value })} />
                </div>
              </div>
              <div className="field">
                <label>Ваша исходная задумка (необязательно)</label>
                <textarea className="textarea" style={{ minHeight: 70 }} value={ideaForm.seedIdea} onChange={(e) => setIdeaForm({ ...ideaForm, seedIdea: e.target.value })} placeholder="Например: архивариус находит карту исчезнувшего континента…" />
              </div>
              <button className="btn btn-primary" onClick={runStage1} disabled={aiBusy}>
                <Sparkles size={15} /> {aiBusy ? 'Генерируем концепции…' : 'Сгенерировать 3 концепции'}
              </button>

              {concepts.length > 0 && (
                <div className="grid-3" style={{ marginTop: 20 }}>
                  {concepts.map((c, i) => (
                    <div key={i} className="stat-card" style={{ borderColor: chosenConcept?.title === c.title ? 'var(--accent)' : 'var(--border)' }}>
                      <h3 style={{ fontSize: '1.02rem', marginBottom: 6 }}>{c.title}</h3>
                      <p style={{ fontSize: '0.84rem', marginBottom: 8 }}><strong>Крючок:</strong> {c.hook}</p>
                      <p className="muted" style={{ fontSize: '0.82rem', marginBottom: 8 }}>{c.synopsis}</p>
                      <p className="muted" style={{ fontSize: '0.8rem', marginBottom: 12 }}><strong>Поворот:</strong> {c.uniqueTwist}</p>
                      <div className="row">
                        <button
                          className="btn btn-sm btn-primary"
                          onClick={() => {
                            setChosenConcept(c);
                            setNewTitle(c.title);
                            setNewSynopsis(c.synopsis);
                            showToast(`Выбрана концепция «${c.title}». Можно перейти к Этапу 2 или создать книгу!`, 'success');
                          }}
                        >
                          Выбрать концепцию
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {aiStage === 2 && (
            <div className="card">
              <div className="between" style={{ marginBottom: 14 }}>
                <div>
                  <h2>Этап 2. Создание мира и законов вселенной</h2>
                  <p className="muted" style={{ fontSize: '0.86rem' }}>
                    ИИ разработает географию, систему магии/технологий, фракции, законы и исторические события. Утверждённые факты закрепляются в «Библии мира».
                  </p>
                </div>
                <button className="btn btn-primary" onClick={runStage2} disabled={aiBusy}>
                  <Globe size={15} /> {aiBusy ? 'Проектируем мир…' : 'Сгенерировать элементы мира'}
                </button>
              </div>

              {generatedWorld.length > 0 && (
                <div className="grid-2" style={{ marginBottom: 20 }}>
                  {generatedWorld.map((entry, idx) => (
                    <div key={idx} className="stat-card">
                      <div className="between" style={{ marginBottom: 8 }}>
                        <span className="badge badge-accent">{entry.category}</span>
                        <button className="btn btn-sm btn-success" onClick={() => saveWorldEntry(entry)}>
                          <Plus size={13} /> В Библию мира
                        </button>
                      </div>
                      <input
                        className="input"
                        style={{ marginBottom: 8, fontWeight: 700 }}
                        value={entry.title}
                        onChange={(e) => setGeneratedWorld((arr) => arr.map((x, j) => (j === idx ? { ...x, title: e.target.value } : x)))}
                      />
                      <textarea
                        className="textarea"
                        style={{ minHeight: 80 }}
                        value={entry.content}
                        onChange={(e) => setGeneratedWorld((arr) => arr.map((x, j) => (j === idx ? { ...x, content: e.target.value } : x)))}
                      />
                    </div>
                  ))}
                </div>
              )}

              {bookDetail?.worldBible?.length > 0 && (
                <div>
                  <h3 style={{ marginBottom: 10 }}>Закреплено в Библии мира проекта «{bookDetail.book.title}» ({bookDetail.worldBible.length})</h3>
                  <div className="grid-2">
                    {bookDetail.worldBible.map((w) => (
                      <div key={w.id} className="stat-card">
                        <div className="between">
                          <strong>{w.title}</strong>
                          <span className="badge badge-success">Канон закреплён</span>
                        </div>
                        <p className="muted" style={{ fontSize: '0.84rem', marginTop: 6 }}>{w.content}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {aiStage === 3 && (
            <div className="card">
              <div className="between" style={{ marginBottom: 14 }}>
                <div>
                  <h2>Этап 3. Создание персонажей и визуальных паспортов</h2>
                  <p className="muted" style={{ fontSize: '0.86rem' }}>
                    Биографии, внешность, характер, цели, слабости и <code>visual_seed</code> для консистентности в анимации.
                  </p>
                </div>
                <button className="btn btn-primary" onClick={runStage3} disabled={aiBusy}>
                  <Users size={15} /> {aiBusy ? 'Создаём героев…' : 'Сгенерировать персонажей'}
                </button>
              </div>

              {generatedChars.length > 0 && (
                <div className="grid-3" style={{ marginBottom: 20 }}>
                  {generatedChars.map((ch, idx) => (
                    <div key={idx} className="stat-card">
                      <div className="between" style={{ marginBottom: 8 }}>
                        <strong>{ch.name}</strong>
                        <span className="badge badge-cyan">{ch.role}</span>
                      </div>
                      <p style={{ fontSize: '0.83rem', marginBottom: 6 }}>{ch.bio}</p>
                      <p className="muted" style={{ fontSize: '0.8rem', marginBottom: 6 }}><strong>Внешность:</strong> {ch.appearance}</p>
                      <p className="muted" style={{ fontSize: '0.8rem', marginBottom: 6 }}><strong>Цели:</strong> {ch.goals}</p>
                      <p className="muted" style={{ fontSize: '0.8rem', marginBottom: 10 }}><strong>Слабости:</strong> {ch.weaknesses}</p>
                      <button className="btn btn-sm btn-success" onClick={() => saveCharacter(ch)}>
                        <CheckCircle2 size={13} /> Утвердить в книгу
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {bookDetail?.characters?.length > 0 && (
                <div>
                  <h3 style={{ marginBottom: 10 }}>Утверждённые персонажи ({bookDetail.characters.length})</h3>
                  <div className="grid-3">
                    {bookDetail.characters.map((c) => (
                      <div key={c.id} className="stat-card">
                        <strong>{c.name}</strong> <span className="badge">{c.role}</span>
                        <p className="muted" style={{ fontSize: '0.82rem', marginTop: 6 }}>{c.appearance}</p>
                        <div className="muted" style={{ fontSize: '0.76rem', marginTop: 6 }}>Seed: <code>{c.visual_seed}</code></div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {aiStage === 4 && (
            <div className="card">
              <h2 style={{ marginBottom: 6 }}>Этап 4. Интерактивное дерево сюжета и развилок</h2>
              <p className="muted" style={{ fontSize: '0.86rem', marginBottom: 14 }}>
                Опишите текущую точку истории — ИИ предложит 3 контрастных выбора (А / Б / В), или введите свой вариант Г. Выбранная линия сохраняется в дерево решений.
              </p>
              <div className="field">
                <label>Текущая ситуация перед выбором героя</label>
                <textarea className="textarea" style={{ minHeight: 72 }} value={plotSituation} onChange={(e) => setPlotSituation(e.target.value)} />
              </div>
              <div className="row" style={{ marginBottom: 16 }}>
                <button className="btn btn-primary" onClick={runStage4} disabled={aiBusy}>
                  <GitBranch size={15} /> {aiBusy ? 'Просчитываем развилки…' : 'Предложить варианты А / Б / В'}
                </button>
              </div>

              {plotOptions.length > 0 && (
                <div className="grid-3" style={{ marginBottom: 18 }}>
                  {plotOptions.map((opt) => (
                    <div key={opt.code} className="stat-card">
                      <span className="badge badge-accent">Вариант {opt.code}</span>
                      <h3 style={{ fontSize: '0.98rem', margin: '8px 0 6px' }}>{opt.title}</h3>
                      <p style={{ fontSize: '0.84rem', marginBottom: 6 }}>{opt.description}</p>
                      <p className="muted" style={{ fontSize: '0.8rem', marginBottom: 12 }}><strong>Последствие:</strong> {opt.consequence}</p>
                      <button className="btn btn-sm btn-primary" onClick={() => addPlotNode(opt.title, `${opt.description} ${opt.consequence}`, `Вариант ${opt.code}`)}>
                        Выбрать и добавить в дерево
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="stat-card" style={{ marginBottom: 18 }}>
                <label style={{ fontWeight: 700, fontSize: '0.88rem', display: 'block', marginBottom: 8 }}>Вариант Г: собственный поворот автора</label>
                <div className="row">
                  <input
                    className="input"
                    style={{ flex: 1 }}
                    placeholder="Опишите собственное неожиданное решение героя…"
                    value={customPlotDir}
                    onChange={(e) => setCustomPlotDir(e.target.value)}
                  />
                  <button
                    className="btn btn-secondary"
                    onClick={() => customPlotDir.trim() && addPlotNode(`Авторский поворот: ${customPlotDir.slice(0, 40)}`, customPlotDir, 'Вариант Г (Автор)')}
                  >
                    Добавить в дерево
                  </button>
                </div>
              </div>

              {bookDetail?.storyNodes?.length > 0 && (
                <div>
                  <h3 style={{ marginBottom: 10 }}>Дерево решений книги ({bookDetail.storyNodes.length} узлов)</h3>
                  <div className="grid-2">
                    {bookDetail.storyNodes.map((n) => (
                      <div key={n.id} className="stat-card" style={{ borderLeft: '3px solid var(--accent)' }}>
                        <div className="between">
                          <span className="badge badge-cyan">{n.branch_label}</span>
                          {n.is_ending && <span className="badge badge-warning">Концовка</span>}
                        </div>
                        <div style={{ fontWeight: 700, marginTop: 6 }}>{n.title}</div>
                        <p className="muted" style={{ fontSize: '0.83rem', marginTop: 4 }}>{n.content}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {aiStage === 5 && (
            <div className="card">
              <h2 style={{ marginBottom: 6 }}>Этап 5. Пошаговое написание главы (План → Сцены → Текст)</h2>
              <p className="muted" style={{ fontSize: '0.86rem', marginBottom: 14 }}>
                ИИ учитывает Библию мира, персонажей и выбранную ветку сюжета. Вы можете отредактировать любую отдельную сцену до публикации.
              </p>
              <div className="grid-2">
                <div className="field">
                  <label>Название новой главы</label>
                  <input className="input" value={aiChapterTitle} onChange={(e) => setAiChapterTitle(e.target.value)} />
                </div>
                <div className="field">
                  <label>Особое пожелание к сценам или диалогу</label>
                  <input className="input" value={aiCustomNote} onChange={(e) => setAiCustomNote(e.target.value)} placeholder="Например: добавь напряжённый диалог в конце…" />
                </div>
              </div>
              <button className="btn btn-primary" onClick={runStage5} disabled={aiBusy}>
                <FileText size={15} /> {aiBusy ? 'Пишем план и сцены…' : 'Сгенерировать план и сцены главы'}
              </button>

              {chapterDraft && (
                <div style={{ marginTop: 20 }}>
                  <div className="stat-card" style={{ marginBottom: 14 }}>
                    <strong>План главы:</strong>
                    <ol style={{ paddingLeft: 20, marginTop: 6, fontSize: '0.88rem' }}>
                      {chapterDraft.outline?.map((item, i) => <li key={i} style={{ marginBottom: 4 }}>{item}</li>)}
                    </ol>
                  </div>

                  {chapterDraft.scenes?.map((sc, idx) => (
                    <div key={sc.sceneNumber} className="stat-card" style={{ marginBottom: 12 }}>
                      <div className="between" style={{ marginBottom: 6 }}>
                        <strong>Сцена {sc.sceneNumber}: {sc.title}</strong>
                        <span className="muted" style={{ fontSize: '0.8rem' }}>{sc.setting}</span>
                      </div>
                      <textarea
                        className="textarea"
                        value={sc.draftText}
                        onChange={(e) =>
                          setChapterDraft((prev) => ({
                            ...prev,
                            scenes: prev.scenes.map((x, j) => (j === idx ? { ...x, draftText: e.target.value } : x)),
                          }))
                        }
                      />
                    </div>
                  ))}

                  <div className="row">
                    <button className="btn btn-success" onClick={publishDraftAsChapter}>
                      <Save size={15} /> Опубликовать черновик как главу книги
                    </button>
                    <button className="btn btn-secondary" onClick={() => setAiStage(6)}>
                      Проверить по Библии мира →
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {aiStage === 6 && (
            <div className="card">
              <h2 style={{ marginBottom: 6 }}>Этап 6. Память вселенной и проверка противоречий</h2>
              <p className="muted" style={{ fontSize: '0.86rem', marginBottom: 14 }}>
                Вставьте фрагмент новой главы — система проверит соответствие закреплённым законам мира и карточкам персонажей. Попробуйте написать «Лира погибла» или «бесплатная магия без цены», чтобы увидеть детектор в действии!
              </p>
              <textarea
                className="textarea"
                style={{ minHeight: 140, marginBottom: 12 }}
                value={consistencyText}
                onChange={(e) => setConsistencyText(e.target.value)}
                placeholder="Вставьте текст черновика для сверки с Библией мира…"
              />
              <button className="btn btn-primary" onClick={runStage6Consistency} disabled={aiBusy}>
                <ShieldAlert size={15} /> Проверить противоречия с каноном
              </button>

              {consistencyResult && (
                <div className="stat-card" style={{ marginTop: 16 }}>
                  <div className="between" style={{ marginBottom: 10 }}>
                    <strong>Индекс согласованности с Библией мира: {consistencyResult.score}/100</strong>
                    <span className={`badge ${consistencyResult.status === 'consistent' ? 'badge-success' : 'badge-danger'}`}>
                      {consistencyResult.status === 'consistent' ? 'Противоречий не найдено' : 'Обнаружен конфликт с каноном'}
                    </span>
                  </div>
                  {consistencyResult.warnings?.map((w, i) => (
                    <div key={i} style={{ padding: '8px 10px', borderRadius: 8, background: w.severity === 'critical' ? 'rgba(239,68,68,0.14)' : 'rgba(245,158,11,0.12)', marginBottom: 8, fontSize: '0.86rem' }}>
                      <strong>[{w.entity}]</strong> {w.message}
                    </div>
                  ))}
                  {consistencyResult.verifiedFacts?.map((f, i) => (
                    <div key={i} style={{ fontSize: '0.84rem', color: 'var(--success)', marginTop: 4 }}>
                      ✓ {f}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: CHAPTER EDITOR */}
      {studioTab === 'editor' && (
        <div className="grid-2" style={{ gridTemplateColumns: '0.45fr 1fr' }}>
          <div className="card">
            <div className="between" style={{ marginBottom: 12 }}>
              <strong>Главы книги</strong>
              <button className="btn btn-sm btn-primary" onClick={() => handleSelectChapterForEdit('new')}>
                <Plus size={14} /> Новая
              </button>
            </div>
            {!bookDetail ? (
              <p className="muted" style={{ fontSize: '0.86rem' }}>Создайте книгу, чтобы добавлять главы.</p>
            ) : (
              bookDetail.chapters.map((ch) => (
                <button
                  key={ch.id}
                  className={`btn btn-sm ${String(editingChapterId) === String(ch.id) ? 'btn-primary' : ''}`}
                  style={{ width: '100%', justifyContent: 'space-between', marginBottom: 8 }}
                  onClick={() => handleSelectChapterForEdit(String(ch.id))}
                >
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{ch.title}</span>
                  <span style={{ opacity: 0.75, fontSize: '0.75rem' }}>{ch.status === 'scheduled' ? '⏰' : `${ch.word_count} сл.`}</span>
                </button>
              ))
            )}
          </div>

          <form className="card" onSubmit={handleSaveChapter}>
            <div className="between" style={{ marginBottom: 14 }}>
              <h2>{editingChapterId === 'new' ? 'Новая глава' : 'Редактирование главы'}</h2>
              {autoSaveMsg && <span className="badge badge-success">{autoSaveMsg}</span>}
            </div>
            <div className="field">
              <label>Название главы</label>
              <input className="input" value={chTitle} onChange={(e) => setChTitle(e.target.value)} placeholder="Глава 3. Запретный горизонт" required />
            </div>
            <div className="field">
              <label>Краткое содержание (для памяти ИИ и оглавления)</label>
              <input className="input" value={chSummary} onChange={(e) => setChSummary(e.target.value)} placeholder="Ключевое событие этой главы…" />
            </div>
            <div className="field">
              <label>Текст главы</label>
              <textarea className="textarea" style={{ minHeight: 260, fontFamily: 'Merriweather, serif', lineHeight: 1.75 }} value={chContent} onChange={(e) => setChContent(e.target.value)} required />
            </div>
            <div className="grid-2">
              <div className="field">
                <label>Статус публикации</label>
                <select className="select" value={chStatus} onChange={(e) => setChStatus(e.target.value)}>
                  <option value="published">Опубликовать сразу</option>
                  <option value="draft">Черновик (скрыт от читателей)</option>
                  <option value="scheduled">По расписанию</option>
                </select>
              </div>
              <div className="field">
                <label className="row"><Calendar size={13} /> Дата публикации по расписанию</label>
                <input className="input" type="datetime-local" value={chScheduledAt} onChange={(e) => setChScheduledAt(e.target.value)} />
              </div>
            </div>
            <div className="row">
              <button className="btn btn-primary"><Save size={15} /> Сохранить главу</button>
              {selectedBookId && (
                <button type="button" className="btn" onClick={() => openBook(Number(selectedBookId))}>
                  Открыть книгу как читатель
                </button>
              )}
            </div>
          </form>
        </div>
      )}

      {/* TAB 3: CREATE BOOK + LICENSE MATRIX */}
      {studioTab === 'books' && (
        <form className="card" onSubmit={handleCreateBook}>
          <h2 style={{ marginBottom: 14 }}>Создание нового произведения и настройка авторской лицензии</h2>
          <div className="grid-2">
            <div>
              <div className="field">
                <label>Название книги</label>
                <input className="input" value={newTitle} onChange={(e) => setNewTitle(e.target.value)} required placeholder="Например: Песнь Серебряных Башен" />
              </div>
              <div className="field">
                <label>Литературная вселенная / цикл</label>
                <input className="input" value={newUniverse} onChange={(e) => setNewUniverse(e.target.value)} placeholder="Общее название мира" />
              </div>
              <div className="field">
                <label>Аннотация</label>
                <textarea className="textarea" value={newSynopsis} onChange={(e) => setNewSynopsis(e.target.value)} required placeholder="О чём эта история?" />
              </div>
              <div className="grid-2">
                <div className="field">
                  <label>Возрастное ограничение</label>
                  <select className="select" value={newAge} onChange={(e) => setNewAge(e.target.value)}>
                    <option>0+</option>
                    <option>12+</option>
                    <option>16+</option>
                    <option>18+</option>
                  </select>
                </div>
                <div className="field">
                  <label>Обложка</label>
                  <select className="select" value={newCover} onChange={(e) => setNewCover(e.target.value)}>
                    {COVER_PRESETS.map((p) => (
                      <option key={p.label} value={p.value}>{p.label}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid-2">
                <div className="field">
                  <label>Цена электронной книги (₽, 0 = бесплатно)</label>
                  <input className="input" type="number" min="0" value={newPriceEbook} onChange={(e) => setNewPriceEbook(e.target.value)} />
                </div>
                <div className="field">
                  <label>Цена печатного издания (₽)</label>
                  <input className="input" type="number" min="0" value={newPricePrint} onChange={(e) => setNewPricePrint(e.target.value)} />
                </div>
              </div>
              <label className="row" style={{ fontSize: '0.88rem', marginBottom: 14 }}>
                <input type="checkbox" checked={newPrintAvail} onChange={(e) => setNewPrintAvail(e.target.checked)} />
                Предложить предзаказ печатной версии (Print-on-Demand)
              </label>
            </div>

            <div>
              <div className="field">
                <label>Жанры (выберите один или несколько)</label>
                <div className="badges" style={{ maxHeight: 160, overflowY: 'auto', padding: 8, borderRadius: 10, background: 'var(--bg-input)', border: '1px solid var(--border)' }}>
                  {genres.map((g) => {
                    const active = newGenreIds.includes(g.id);
                    return (
                      <button
                        type="button"
                        key={g.id}
                        className={`chip ${active ? 'selected' : ''}`}
                        onClick={() => setNewGenreIds((prev) => (active ? prev.filter((id) => id !== g.id) : [...prev, g.id]))}
                      >
                        {g.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="stat-card" style={{ marginTop: 12 }}>
                <h3 style={{ fontSize: '1rem', marginBottom: 10 }}>Матрица авторских прав и фанатских лицензий</h3>
                <p className="muted" style={{ fontSize: '0.8rem', marginBottom: 12 }}>
                  Вы сохраняете 100% прав на оригинал и решаете, что разрешено фанатам после подтверждённого прохождения.
                </p>
                {[
                  ['allow_fan_branches', 'Разрешить фанатские сюжетные развилки и альтернативные концовки'],
                  ['allow_char_redesign', 'Разрешить перерисовку персонажей (с сохранением сюжета)'],
                  ['allow_fan_animation', 'Разрешить фанатские анимационные адаптации'],
                  ['require_completion_to_fork', 'Обязательно требовать подтверждённое прохождение оригинала'],
                  ['allow_commercial_fan_works', 'Разрешить монетизацию одобренных фанатских веток (сплит роялти)'],
                ].map(([key, label]) => (
                  <label key={key} className="row" style={{ marginBottom: 9, fontSize: '0.86rem', alignItems: 'flex-start' }}>
                    <input
                      type="checkbox"
                      checked={Boolean(licenseCfg[key])}
                      onChange={(e) => setLicenseCfg({ ...licenseCfg, [key]: e.target.checked })}
                      style={{ marginTop: 4 }}
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>
          <button className="btn btn-primary" style={{ marginTop: 14 }}>
            <BookPlus size={16} /> Создать книгу и открыть редактор
          </button>
        </form>
      )}

      {/* TAB 4: ANIMATION STUDIO (V3 PREVIEW) */}
      {studioTab === 'animation' && (
        <div className="card">
          <div className="between" style={{ marginBottom: 12 }}>
            <div>
              <span className="badge badge-warning" style={{ marginBottom: 6 }}>Версия 3 · Интерактивный прототип конвейера</span>
              <h2>Автоматическая Анимационная Студия</h2>
              <p className="muted" style={{ fontSize: '0.86rem' }}>
                Выберите главу и стиль — ИИ проанализирует текст, закрепит <code>visual_seed</code> персонажей, сформирует покадровую раскадровку и поставит задачу в очередь.
              </p>
            </div>
          </div>

          <div className="grid-3" style={{ marginBottom: 16 }}>
            <div className="field">
              <label>Глава для экранизации</label>
              <select className="select" value={animChapterId} onChange={(e) => setAnimChapterId(e.target.value)}>
                {(bookDetail?.chapters || []).map((c) => (
                  <option key={c.id} value={c.id}>{c.title}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>Стиль анимации</label>
              <select className="select" value={animStyle} onChange={(e) => setAnimStyle(e.target.value)}>
                {ANIM_STYLES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div className="field" style={{ justifyContent: 'flex-end' }}>
              <button className="btn btn-primary" onClick={runAnimationStoryboard} disabled={aiBusy || !animChapterId}>
                <Film size={15} /> {aiBusy ? 'Генерируем раскадровку…' : 'Сгенерировать раскадровку сцен'}
              </button>
            </div>
          </div>

          {generatedStoryboard && (
            <div style={{ marginBottom: 20 }}>
              <div className="between" style={{ marginBottom: 10 }}>
                <strong>Готовая раскадровка: {generatedStoryboard.scenes.length} сцен (~{generatedStoryboard.totalDurationSec} сек.) · Оценка: {generatedStoryboard.estimatedCredits} ИИ-кредитов</strong>
                <button className="btn btn-sm btn-success" onClick={() => openBook(Number(selectedBookId))}>
                  Смотреть в Анимационном плеере →
                </button>
              </div>
              <p className="muted" style={{ fontSize: '0.82rem', marginBottom: 12 }}>{generatedStoryboard.renderPipelineNote}</p>
              <div className="grid-2">
                {generatedStoryboard.scenes.map((sc) => (
                  <div key={sc.sceneIndex} className="stat-card" style={{ borderTop: `3px solid ${sc.palette?.[1] || '#8b5cf6'}` }}>
                    <div className="between">
                      <strong>Сцена {sc.sceneIndex} ({sc.durationSec}с)</strong>
                      <span className="badge">{sc.camera}</span>
                    </div>
                    <div className="muted" style={{ fontSize: '0.8rem', margin: '6px 0' }}>
                      Свет: {sc.lighting} · SFX: {sc.sfx}
                    </div>
                    <p style={{ fontSize: '0.86rem' }}>«{sc.voiceover}»</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          <h3 style={{ marginBottom: 10 }}>Очередь заданий Анимационной Студии ({jobs.length})</h3>
          {jobs.length === 0 ? (
            <p className="muted" style={{ fontSize: '0.86rem' }}>Заданий пока нет. Запустите генерацию раскадровки выше.</p>
          ) : (
            jobs.map((j) => (
              <div key={j.id} className="between" style={{ padding: '10px 0', borderBottom: '1px solid var(--border)', fontSize: '0.86rem' }}>
                <div>
                  <strong>{j.book_title}</strong> — {j.chapter_title} ({j.style})
                </div>
                <div className="row">
                  <span className="badge badge-cyan">{j.estimated_cost_credits} кред.</span>
                  <span className="badge badge-success">Готово ({j.progress_pct}%)</span>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 5: ANALYTICS & CANON APPROVAL */}
      {studioTab === 'analytics' && analytics && (
        <div>
          <div className="grid-3" style={{ marginBottom: 20 }}>
            <div className="stat-card">
              <div className="muted">Прочтений / Аудио / Анимация</div>
              <div className="stat-value">
                {analytics.totals.reads} / {analytics.totals.listens} / {analytics.totals.watches}
              </div>
            </div>
            <div className="stat-card">
              <div className="muted">Доход от продаж и донатов</div>
              <div className="stat-value">{analytics.totals.revenue_rub} ₽</div>
              <div className="muted" style={{ fontSize: '0.8rem' }}>Заказов: {analytics.totals.orders_count}</div>
            </div>
            <div className="stat-card">
              <div className="muted">Добровольная рекламная поддержка</div>
              <div className="stat-value">{analytics.totals.ad_support_rub} ₽</div>
              <div className="muted" style={{ fontSize: '0.8rem' }}>Просмотров роликов: {analytics.totals.ad_support_views}</div>
            </div>
          </div>

          <div className="card">
            <h2 style={{ marginBottom: 12 }}>Фанатские развилки по вашим книгам ({analytics.fan_branches.length})</h2>
            {analytics.fan_branches.length === 0 ? (
              <p className="muted">Пока нет фанатских развилок по вашим книгам.</p>
            ) : (
              analytics.fan_branches.map((br) => (
                <div key={br.id} className="stat-card" style={{ marginBottom: 10 }}>
                  <div className="between">
                    <div>
                      <strong>{br.title}</strong>
                      <div className="muted" style={{ fontSize: '0.82rem' }}>
                        Книга: {br.book_title} · Фанат: {br.fan_name} · Подтверждение: <code>{br.verified_completion_proof}</code>
                      </div>
                    </div>
                    <div className="row">
                      <span className={`badge ${br.approval_status === 'approved_canon' ? 'badge-success' : 'badge-cyan'}`}>
                        {br.approval_status === 'approved_canon' ? 'Официально одобрено' : 'Фанатская ветка'}
                      </span>
                      <button className="btn btn-sm btn-primary" onClick={() => handleApproveBranch(br.id)}>
                        {br.approval_status === 'approved_canon' ? 'Снять канон' : 'Одобрить в канон'}
                      </button>
                    </div>
                  </div>
                  <p style={{ fontSize: '0.88rem', marginTop: 8 }}>{br.premise}</p>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
