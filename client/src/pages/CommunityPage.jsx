import React, { useEffect, useState } from 'react';
import { MessageCircle, Vote, ShieldAlert, Plus, CheckCircle2, Users } from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { useApp } from '../context/AppContext.jsx';

export default function CommunityPage() {
  const { user, showToast, setAuthModalOpen } = useApp();
  const [polls, setPolls] = useState([]);
  const [authors, setAuthors] = useState([]);
  const [question, setQuestion] = useState('');
  const [opt1, setOpt1] = useState('');
  const [opt2, setOpt2] = useState('');
  const [opt3, setOpt3] = useState('');

  // Moderation / Copyright form
  const [reportReason, setReportReason] = useState('copyright_dmca');
  const [reportDetails, setReportDetails] = useState('');

  const load = async () => {
    const [pRes, aRes] = await Promise.all([apiRequest('/community/polls'), apiRequest('/auth/authors')]);
    setPolls(pRes.polls || []);
    setAuthors(aRes.authors || []);
  };

  useEffect(() => {
    load();
  }, [user?.id]);

  const handleVote = async (pollId, optionIndex) => {
    if (!user) return setAuthModalOpen(true);
    await apiRequest(`/community/polls/${pollId}/vote`, { method: 'POST', body: { option_index: optionIndex } });
    showToast('Ваш голос учтён!', 'success');
    load();
  };

  const handleCreatePoll = async (e) => {
    e.preventDefault();
    if (!user) return setAuthModalOpen(true);
    try {
      await apiRequest('/community/polls', {
        method: 'POST',
        body: { question, options: [opt1, opt2, opt3].filter((o) => o.trim()) },
      });
      setQuestion('');
      setOpt1('');
      setOpt2('');
      setOpt3('');
      showToast('Голосование опубликовано в сообществе!', 'success');
      load();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleSubscribe = async (authorId) => {
    if (!user) return setAuthModalOpen(true);
    try {
      const res = await apiRequest(`/authors/${authorId}/subscribe`, { method: 'POST' });
      showToast(res.subscribed ? 'Подписка оформлена!' : 'Подписка отменена', 'success');
      load();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleReport = async (e) => {
    e.preventDefault();
    if (!user) return setAuthModalOpen(true);
    try {
      const res = await apiRequest('/moderation/reports', {
        method: 'POST',
        body: { target_type: 'platform', target_id: 0, reason: reportReason, details: reportDetails },
      });
      setReportDetails('');
      showToast(res.message, 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  return (
    <div>
      <div className="section-header">
        <div>
          <h1 className="section-title">Сообщество авторов и читателей</h1>
          <p className="section-sub">Голосования за развитие сюжета, книжные клубы, подписки на писателей и центр защиты авторских прав</p>
        </div>
      </div>

      <div className="grid-2" style={{ marginBottom: 24 }}>
        {/* Active Story Polls */}
        <div>
          <h2 className="row" style={{ marginBottom: 14, fontSize: '1.2rem' }}>
            <Vote size={19} color="var(--accent)" /> Голосования за развитие сюжета ({polls.length})
          </h2>
          {polls.map((p) => (
            <div key={p.id} className="card" style={{ marginBottom: 14 }}>
              <div className="between" style={{ marginBottom: 8 }}>
                <span className="badge badge-accent">{p.author_name}</span>
                {p.book_title && <span className="muted" style={{ fontSize: '0.8rem' }}>{p.book_title}</span>}
              </div>
              <h3 style={{ fontSize: '1.02rem', marginBottom: 12 }}>{p.question}</h3>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {p.options.map((opt, idx) => {
                  const count = p.counts[idx] || 0;
                  const pct = p.total_votes > 0 ? Math.round((count / p.total_votes) * 100) : 0;
                  const chosen = p.user_vote === idx;
                  return (
                    <button
                      key={idx}
                      className="stat-card"
                      style={{
                        textAlign: 'left',
                        cursor: 'pointer',
                        borderColor: chosen ? 'var(--accent)' : 'var(--border)',
                        padding: '10px 12px',
                      }}
                      onClick={() => handleVote(p.id, idx)}
                    >
                      <div className="between" style={{ fontSize: '0.88rem', marginBottom: 6 }}>
                        <span className="row" style={{ gap: 6 }}>
                          {chosen && <CheckCircle2 size={14} color="var(--accent)" />} {opt}
                        </span>
                        <strong>{pct}% ({count})</strong>
                      </div>
                      <div className="progress-track">
                        <div className="progress-fill" style={{ width: `${pct}%` }} />
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="muted" style={{ fontSize: '0.76rem', marginTop: 10 }}>
                Всего голосов: {p.total_votes} · <em>{p.note}</em>
              </div>
            </div>
          ))}
        </div>

        {/* Create Poll + Moderation Center */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <form className="card" onSubmit={handleCreatePoll}>
            <h2 className="row" style={{ marginBottom: 12, fontSize: '1.15rem' }}>
              <Plus size={18} color="var(--accent-2)" /> Создать опрос для читателей
            </h2>
            <div className="field">
              <label>Вопрос читателям или книжному клубу</label>
              <input className="input" value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Какую ветку раскрыть следующей?" required />
            </div>
            <div className="field">
              <label>Вариант 1</label>
              <input className="input" value={opt1} onChange={(e) => setOpt1(e.target.value)} required />
            </div>
            <div className="field">
              <label>Вариант 2</label>
              <input className="input" value={opt2} onChange={(e) => setOpt2(e.target.value)} required />
            </div>
            <div className="field">
              <label>Вариант 3 (необязательно)</label>
              <input className="input" value={opt3} onChange={(e) => setOpt3(e.target.value)} />
            </div>
            <button className="btn btn-primary btn-sm">Опубликовать голосование</button>
          </form>

          <form className="card" onSubmit={handleReport}>
            <h2 className="row" style={{ marginBottom: 10, fontSize: '1.15rem' }}>
              <ShieldAlert size={18} color="var(--warning)" /> Безопасность, DMCA и модерация
            </h2>
            <p className="muted" style={{ fontSize: '0.82rem', marginBottom: 12 }}>
              Сообщите о плагиате, нарушении фанатской лицензии, клонировании голосов без согласия, неверном возрастном рейтинге или немаркированном ИИ-контенте.
            </p>
            <div className="field">
              <label>Причина обращения</label>
              <select className="select" value={reportReason} onChange={(e) => setReportReason(e.target.value)}>
                <option value="copyright_dmca">Нарушение авторских прав / DMCA</option>
                <option value="plagiarism">Плагиат и незаконное копирование</option>
                <option value="unmarked_ai">Немаркированный ИИ-контент / голос</option>
                <option value="age_violation">Нарушение возрастных ограничений (защита детей)</option>
                <option value="abuse">Нарушение правил сообщества</option>
              </select>
            </div>
            <div className="field">
              <label>Подробности и ссылки</label>
              <textarea className="textarea" style={{ minHeight: 80 }} value={reportDetails} onChange={(e) => setReportDetails(e.target.value)} required placeholder="Укажите название книги или пользователя и суть нарушения…" />
            </div>
            <button className="btn btn-sm btn-danger">Отправить в службу модерации</button>
          </form>
        </div>
      </div>

      {/* Authors Directory */}
      <section className="card">
        <h2 className="row" style={{ marginBottom: 14, fontSize: '1.18rem' }}>
          <Users size={18} color="var(--accent)" /> Авторы и создатели вселенных
        </h2>
        <div className="grid-3">
          {authors.map((a) => (
            <div key={a.id} className="stat-card">
              <div className="row" style={{ marginBottom: 8 }}>
                <div className="avatar" style={{ background: a.avatar_color }}>{a.display_name.slice(0, 1)}</div>
                <div>
                  <strong>{a.display_name}</strong>
                  <div className="muted" style={{ fontSize: '0.78rem' }}>Подписчиков: {a.followers_count} · Книг: {a.books_count}</div>
                </div>
              </div>
              <p className="muted" style={{ fontSize: '0.82rem', marginBottom: 10 }}>{a.bio}</p>
              {user?.id !== a.id && (
                <button className="btn btn-sm btn-secondary" onClick={() => handleSubscribe(a.id)}>
                  <MessageCircle size={13} /> Подписаться / Отписаться
                </button>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
