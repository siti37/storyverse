import { Router } from 'express';
import { query, queryOne, queryAll } from '../db/postgres.js';
import { optionalAuth, requireAuth } from '../services/authService.js';

const router = Router();

router.post('/progress', requireAuth, async (req, res, next) => {
  try {
    const { book_id, chapter_id, mode = 'read', percent = 0, dwell_seconds = 0 } = req.body || {};
    if (!book_id || !chapter_id) return res.status(400).json({ error: 'Требуются book_id и chapter_id.' });

    const chapter = await queryOne('SELECT * FROM chapters WHERE id = $1 AND book_id = $2', [chapter_id, book_id]);
    if (!chapter) return res.status(404).json({ error: 'Глава не найдена.' });

    const publishedChapters = await queryAll(
      "SELECT id, word_count FROM chapters WHERE book_id = $1 AND status = 'published'",
      [book_id]
    );
    const existing = await queryOne('SELECT * FROM reading_progress WHERE user_id = $1 AND book_id = $2', [
      req.user.id,
      book_id,
    ]);

    const map = existing?.chapter_progress_json ? { ...existing.chapter_progress_json } : {};
    const chKey = String(chapter_id);
    const prev = map[chKey] || { read_pct: 0, dwell_sec: 0, listen_pct: 0, watch_pct: 0, verified_completed: false };

    const clampedPct = Math.min(100, Math.max(0, Number(percent) || 0));
    const clampedDwell = Math.max(0, Number(dwell_seconds) || 0);

    if (mode === 'read') {
      prev.read_pct = Math.max(prev.read_pct, clampedPct);
      prev.dwell_sec = Math.max(prev.dwell_sec, clampedDwell);
    } else if (mode === 'listen') {
      prev.listen_pct = Math.max(prev.listen_pct, clampedPct);
    } else if (mode === 'watch') {
      prev.watch_pct = Math.max(prev.watch_pct, clampedPct);
    }

    const minReadDwellSec = Math.max(6, Math.min(20, Math.round((chapter.word_count || 80) / 18)));
    const passedRead = prev.read_pct >= 85 && prev.dwell_sec >= minReadDwellSec;
    const passedListen = prev.listen_pct >= 85;
    const passedWatch = prev.watch_pct >= 85;

    const justVerified = !prev.verified_completed && (passedRead || passedListen || passedWatch);
    if (passedRead || passedListen || passedWatch) {
      prev.verified_completed = true;
      prev.completed_via = passedRead ? 'read' : passedListen ? 'listen' : 'watch';
    }
    map[chKey] = prev;

    const completedCount = publishedChapters.filter((c) => map[String(c.id)]?.verified_completed).length;
    const isBookCompleted = publishedChapters.length > 0 && completedCount >= publishedChapters.length;
    const completedVia = isBookCompleted ? prev.completed_via || existing?.completed_via || mode : null;

    if (justVerified) {
      if (mode === 'read') await query('UPDATE books SET reads_count = reads_count + 1 WHERE id = $1', [book_id]);
      if (mode === 'listen') await query('UPDATE books SET listens_count = listens_count + 1 WHERE id = $1', [book_id]);
      if (mode === 'watch') await query('UPDATE books SET watches_count = watches_count + 1 WHERE id = $1', [book_id]);
    }

    await query(
      `INSERT INTO reading_progress (user_id, book_id, last_chapter_id, last_mode, chapter_progress_json, completed_chapters_count, is_book_completed, completed_via, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,NOW())
       ON CONFLICT(user_id, book_id) DO UPDATE SET
         last_chapter_id = EXCLUDED.last_chapter_id,
         last_mode = EXCLUDED.last_mode,
         chapter_progress_json = EXCLUDED.chapter_progress_json,
         completed_chapters_count = EXCLUDED.completed_chapters_count,
         is_book_completed = EXCLUDED.is_book_completed,
         completed_via = COALESCE(EXCLUDED.completed_via, reading_progress.completed_via),
         updated_at = NOW()`,
      [req.user.id, book_id, chapter_id, mode, JSON.stringify(map), completedCount, isBookCompleted, completedVia]
    );

    res.json({
      chapter_progress: prev,
      min_read_dwell_sec: minReadDwellSec,
      completed_chapters_count: completedCount,
      total_published_chapters: publishedChapters.length,
      is_book_completed: isBookCompleted,
      completed_via: completedVia,
      fan_creation_unlocked: isBookCompleted,
      message: isBookCompleted
        ? 'Прохождение оригинала подтверждено! Фанатские развилки разблокированы.'
        : prev.verified_completed
        ? `Глава засчитана (${completedCount}/${publishedChapters.length}).`
        : mode === 'read' && prev.read_pct >= 85 && prev.dwell_sec < minReadDwellSec
        ? `Вы дошли до конца главы, но для защиты от накрутки нужно провести за чтением ещё ${minReadDwellSec - prev.dwell_sec} сек.`
        : 'Прогресс синхронизирован.',
    });
  } catch (err) {
    next(err);
  }
});

router.get('/branches', optionalAuth, async (req, res, next) => {
  try {
    const { bookId = '' } = req.query;
    const rows = bookId
      ? await queryAll(
          `SELECT sb.*, b.title AS book_title, b.universe_name, b.author_id AS original_author_id, b.cover_gradient,
                  u.display_name AS author_name, u.username AS author_username, u.avatar_color
           FROM story_branches sb JOIN books b ON b.id = sb.book_id JOIN users u ON u.id = sb.author_id
           WHERE sb.book_id = $1
           ORDER BY CASE WHEN sb.approval_status = 'approved_canon' THEN 0 ELSE 1 END, sb.votes_count DESC, sb.created_at DESC`,
          [bookId]
        )
      : await queryAll(
          `SELECT sb.*, b.title AS book_title, b.universe_name, b.author_id AS original_author_id, b.cover_gradient,
                  u.display_name AS author_name, u.username AS author_username, u.avatar_color
           FROM story_branches sb JOIN books b ON b.id = sb.book_id JOIN users u ON u.id = sb.author_id
           ORDER BY CASE WHEN sb.approval_status = 'approved_canon' THEN 0 ELSE 1 END, sb.votes_count DESC, sb.created_at DESC`
        );

    res.json({ branches: rows.map((r) => ({ ...r, character_changes: r.character_changes_json || null })) });
  } catch (err) {
    next(err);
  }
});

router.post('/books/:id/branches', requireAuth, async (req, res, next) => {
  try {
    const book = await queryOne('SELECT * FROM books WHERE id = $1', [req.params.id]);
    if (!book) return res.status(404).json({ error: 'Оригинальная книга не найдена.' });

    const license = book.license_json || {};
    const { branch_type = 'fan_branch', parent_chapter_id = null, title, premise, content, character_changes = null } = req.body || {};
    if (!title?.trim() || !premise?.trim() || !content?.trim()) {
      return res.status(400).json({ error: 'Заполните название, завязку и текст вашей альтернативной ветки.' });
    }

    const isOriginalAuthor = book.author_id === req.user.id;
    if (!isOriginalAuthor) {
      if (branch_type === 'character_redesign' && !license.allow_char_redesign) {
        return res.status(403).json({ error: 'Автор оригинала запретил редизайн персонажей.', code: 'LICENSE_DISALLOWED' });
      }
      if (branch_type === 'fan_animation' && !license.allow_fan_animation) {
        return res.status(403).json({ error: 'Автор оригинала запретил фанатские анимационные адаптации.', code: 'LICENSE_DISALLOWED' });
      }
      if ((branch_type === 'fan_branch' || branch_type === 'alt_ending') && !license.allow_fan_branches) {
        return res.status(403).json({ error: 'Автор оригинала закрыл создание фанатских развилок.', code: 'LICENSE_DISALLOWED' });
      }
      if (license.require_completion_to_fork !== false) {
        const prog = await queryOne('SELECT * FROM reading_progress WHERE user_id = $1 AND book_id = $2', [req.user.id, book.id]);
        if (!prog || !prog.is_book_completed) {
          return res.status(403).json({
            error: 'Сначала полностью прочитайте, прослушайте или посмотрите оригинальную историю.',
            code: 'COMPLETION_REQUIRED',
          });
        }
      }
    }

    const prog = await queryOne('SELECT * FROM reading_progress WHERE user_id = $1 AND book_id = $2', [req.user.id, book.id]);
    const proof = isOriginalAuthor ? 'original_author' : `verified:${prog?.completed_via || 'read'}:${prog?.completed_chapters_count || 0}`;

    const inserted = await queryOne(
      `INSERT INTO story_branches (book_id, parent_chapter_id, author_id, branch_type, title, premise, content, character_changes_json, approval_status, verified_completion_proof)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
      [book.id, parent_chapter_id, req.user.id, branch_type, title.trim(), premise.trim(), content.trim(), character_changes ? JSON.stringify(character_changes) : null, isOriginalAuthor ? 'approved_canon' : 'community', proof]
    );
    const created = await queryOne(
      `SELECT sb.*, u.display_name AS author_name, u.username AS author_username, u.avatar_color
       FROM story_branches sb JOIN users u ON u.id = sb.author_id WHERE sb.id = $1`,
      [inserted.id]
    );
    res.status(201).json({ branch: { ...created, character_changes: created.character_changes_json || null } });
  } catch (err) {
    next(err);
  }
});

router.post('/branches/:id/approve', requireAuth, async (req, res, next) => {
  try {
    const branch = await queryOne(
      'SELECT sb.*, b.author_id AS original_author_id FROM story_branches sb JOIN books b ON b.id = sb.book_id WHERE sb.id = $1',
      [req.params.id]
    );
    if (!branch) return res.status(404).json({ error: 'Развилка не найдена.' });
    if (branch.original_author_id !== req.user.id) {
      return res.status(403).json({ error: 'Одобрить ветку в канон может только автор оригинальной книги.' });
    }
    const nextStatus = branch.approval_status === 'approved_canon' ? 'community' : 'approved_canon';
    await query('UPDATE story_branches SET approval_status = $1 WHERE id = $2', [nextStatus, branch.id]);
    res.json({ id: branch.id, approval_status: nextStatus });
  } catch (err) {
    next(err);
  }
});

router.post('/branches/:id/vote', requireAuth, async (req, res, next) => {
  try {
    const exists = await queryOne('SELECT 1 FROM branch_votes WHERE branch_id = $1 AND user_id = $2', [req.params.id, req.user.id]);
    if (exists) {
      await query('DELETE FROM branch_votes WHERE branch_id = $1 AND user_id = $2', [req.params.id, req.user.id]);
      await query('UPDATE story_branches SET votes_count = GREATEST(0, votes_count - 1) WHERE id = $1', [req.params.id]);
    } else {
      await query('INSERT INTO branch_votes (branch_id, user_id) VALUES ($1, $2)', [req.params.id, req.user.id]);
      await query('UPDATE story_branches SET votes_count = votes_count + 1 WHERE id = $1', [req.params.id]);
    }
    const updated = await queryOne('SELECT votes_count FROM story_branches WHERE id = $1', [req.params.id]);
    res.json({ voted: !exists, votes_count: updated?.votes_count ?? 0 });
  } catch (err) {
    next(err);
  }
});

export default router;
