import { Router } from 'express';
import { query, queryOne, queryAll } from '../db/postgres.js';
import { requireAuth } from '../services/authService.js';
import {
  getProviderInfo,
  generateIdeas,
  generateWorld,
  generateCharacters,
  generatePlotOptions,
  generateChapterDraft,
  checkWorldConsistency,
  generateAnimationStoryboard,
} from '../services/aiProvider.js';

const router = Router();

router.get('/status', (_req, res) => {
  res.json({ provider: getProviderInfo() });
});

router.post('/stage/idea', requireAuth, async (req, res, next) => {
  try {
    res.json(await generateIdeas(req.body || {}));
  } catch (err) {
    next(err);
  }
});

router.post('/stage/world', requireAuth, async (req, res, next) => {
  try {
    res.json(await generateWorld(req.body || {}));
  } catch (err) {
    next(err);
  }
});

router.post('/stage/characters', requireAuth, async (req, res, next) => {
  try {
    res.json(await generateCharacters(req.body || {}));
  } catch (err) {
    next(err);
  }
});

router.post('/stage/plot-options', requireAuth, async (req, res, next) => {
  try {
    res.json(await generatePlotOptions(req.body || {}));
  } catch (err) {
    next(err);
  }
});

router.post('/stage/chapter', requireAuth, async (req, res, next) => {
  try {
    const { bookId, chapterTitle, plotChoice, customNote } = req.body || {};
    let worldBible = [];
    let characters = [];
    let bookTitle = req.body?.bookTitle || 'Новая история';

    if (bookId) {
      const book = await queryOne('SELECT * FROM books WHERE id = $1', [bookId]);
      if (book) {
        bookTitle = book.title;
        [worldBible, characters] = await Promise.all([
          queryAll('SELECT * FROM world_bible_entries WHERE book_id = $1', [bookId]),
          queryAll('SELECT * FROM characters WHERE book_id = $1', [bookId]),
        ]);
      }
    }
    res.json(await generateChapterDraft({ bookTitle, chapterTitle: chapterTitle || 'Новая глава', plotChoice, worldBible, characters, customNote }));
  } catch (err) {
    next(err);
  }
});

router.post('/check-consistency', requireAuth, async (req, res, next) => {
  try {
    const { bookId, draftText } = req.body || {};
    const [worldBible, characters] = bookId
      ? await Promise.all([
          queryAll('SELECT * FROM world_bible_entries WHERE book_id = $1', [bookId]),
          queryAll('SELECT * FROM characters WHERE book_id = $1', [bookId]),
        ])
      : [[], []];
    res.json(await checkWorldConsistency({ draftText, worldBible, characters }));
  } catch (err) {
    next(err);
  }
});

router.post('/animation/storyboard', requireAuth, async (req, res, next) => {
  try {
    const { bookId, chapterId, style = 'Аниме' } = req.body || {};
    const book = await queryOne('SELECT * FROM books WHERE id = $1', [bookId]);
    if (!book) return res.status(404).json({ error: 'Книга не найдена.' });

    const license = book.license_json || {};
    if (book.author_id !== req.user.id && !license.allow_fan_animation) {
      return res.status(403).json({
        error: 'Защита авторских прав: генерация анимации по чужому произведению без разрешения автора заблокирована.',
      });
    }

    const chapter = await queryOne('SELECT * FROM chapters WHERE id = $1 AND book_id = $2', [chapterId, bookId]);
    if (!chapter) return res.status(404).json({ error: 'Глава не найдена.' });

    const characters = await queryAll('SELECT * FROM characters WHERE book_id = $1', [bookId]);
    const storyboard = await generateAnimationStoryboard({ chapterTitle: chapter.title, chapterText: chapter.content, style, characters });

    await query("UPDATE chapters SET storyboard_json = $1, animation_status = 'storyboard_ready' WHERE id = $2", [
      JSON.stringify(storyboard),
      chapter.id,
    ]);

    const job = await queryOne(
      `INSERT INTO ai_jobs (user_id, book_id, chapter_id, job_type, style, status, progress_pct, estimated_cost_credits, result_json)
       VALUES ($1,$2,$3,'storyboard',$4,'completed',100,$5,$6) RETURNING *`,
      [req.user.id, book.id, chapter.id, style, storyboard.estimatedCredits, JSON.stringify({ scenes_count: storyboard.scenes.length })]
    );
    res.status(201).json({ storyboard, job });
  } catch (err) {
    next(err);
  }
});

router.get('/jobs', requireAuth, async (req, res, next) => {
  try {
    const jobs = await queryAll(
      `SELECT j.*, b.title AS book_title, c.title AS chapter_title
       FROM ai_jobs j JOIN books b ON b.id = j.book_id LEFT JOIN chapters c ON c.id = j.chapter_id
       WHERE j.user_id = $1 ORDER BY j.created_at DESC LIMIT 20`,
      [req.user.id]
    );
    res.json({ jobs });
  } catch (err) {
    next(err);
  }
});

export default router;
