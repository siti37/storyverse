import { Router } from 'express';
import { query, queryOne, queryAll } from '../db/postgres.js';
import { optionalAuth, requireAuth } from '../services/authService.js';
import { encryptField, decryptField } from '../services/cryptoService.js';

const router = Router();
const AGE_RANK = { '0+': 0, '12+': 12, '16+': 16, '18+': 18 };

async function hydrateBook(row, userId = null) {
  if (!row) return null;
  const [genres, authorRow, rating, chaptersCount, branchesCount] = await Promise.all([
    queryAll(
      `SELECT g.id, g.slug, g.name, g.category
       FROM genres g JOIN book_genres bg ON bg.genre_id = g.id WHERE bg.book_id = $1`,
      [row.id]
    ),
    queryOne('SELECT id, username, display_name, avatar_color, bio_enc FROM users WHERE id = $1', [row.author_id]),
    queryOne('SELECT COUNT(*)::int AS count, COALESCE(AVG(rating), 0)::float AS avg FROM reviews WHERE book_id = $1', [row.id]),
    queryOne("SELECT COUNT(*)::int AS c FROM chapters WHERE book_id = $1 AND status = 'published'", [row.id]),
    queryOne('SELECT COUNT(*)::int AS c FROM story_branches WHERE book_id = $1', [row.id]),
  ]);

  let userProgress = null;
  let isFavorite = false;
  let isSubscribedAuthor = false;

  if (userId) {
    const [prog, fav, sub] = await Promise.all([
      queryOne('SELECT * FROM reading_progress WHERE user_id = $1 AND book_id = $2', [userId, row.id]),
      queryOne('SELECT 1 FROM favorites WHERE user_id = $1 AND book_id = $2', [userId, row.id]),
      queryOne('SELECT 1 FROM subscriptions WHERE follower_id = $1 AND author_id = $2', [userId, row.author_id]),
    ]);
    if (prog) {
      userProgress = {
        ...prog,
        chapter_progress: prog.chapter_progress_json || {},
        is_book_completed: Boolean(prog.is_book_completed),
      };
    }
    isFavorite = Boolean(fav);
    isSubscribedAuthor = Boolean(sub);
  }

  return {
    ...row,
    ai_assisted: Boolean(row.ai_assisted),
    print_available: Boolean(row.print_available),
    license: row.license_json || {},
    genres,
    author: authorRow
      ? {
          id: authorRow.id,
          username: authorRow.username,
          display_name: authorRow.display_name,
          avatar_color: authorRow.avatar_color,
          bio: decryptField(authorRow.bio_enc),
        }
      : null,
    rating_avg: Number((rating.avg || 0).toFixed(1)),
    rating_count: rating.count,
    chapters_count: chaptersCount.c,
    branches_count: branchesCount.c,
    user_progress: userProgress,
    is_favorite: isFavorite,
    is_subscribed_author: isSubscribedAuthor,
  };
}

router.get('/genres', async (_req, res, next) => {
  try {
    const genres = await queryAll(`
      SELECT g.*, (SELECT COUNT(*)::int FROM book_genres bg WHERE bg.genre_id = g.id) AS books_count
      FROM genres g ORDER BY books_count DESC, g.name ASC
    `);
    res.json({ genres });
  } catch (err) {
    next(err);
  }
});

router.post('/genres', requireAuth, async (req, res, next) => {
  try {
    const { name, category = 'subgenre', description = '' } = req.body || {};
    if (!name || name.trim().length < 2) {
      return res.status(400).json({ error: 'Введите название жанра или тега (от 2 символов).' });
    }
    const slug =
      name
        .trim()
        .toLowerCase()
        .replace(/[^a-zа-яё0-9]+/gi, '-')
        .replace(/^-|-$/g, '') +
      '-' +
      (Date.now() % 1000);

    const genre = await queryOne(
      'INSERT INTO genres (slug, name, category, description) VALUES ($1, $2, $3, $4) RETURNING *',
      [slug, name.trim(), category, description.trim()]
    );
    res.status(201).json({ genre });
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'Такой жанр уже существует в каталоге.' });
    next(err);
  }
});

router.get('/books', optionalAuth, async (req, res, next) => {
  try {
    const { q = '', genre = '', age = '', mood = '', sort = 'popular', authorId = '', favoritesOnly = '' } = req.query;
    const rows = await queryAll('SELECT * FROM books');
    const userId = req.user?.id || null;
    let books = await Promise.all(rows.map((r) => hydrateBook(r, userId)));

    if (q.trim()) {
      const needle = q.trim().toLowerCase();
      books = books.filter(
        (b) =>
          b.title.toLowerCase().includes(needle) ||
          b.synopsis.toLowerCase().includes(needle) ||
          (b.universe_name || '').toLowerCase().includes(needle) ||
          (b.author?.display_name || '').toLowerCase().includes(needle) ||
          b.genres.some((g) => g.name.toLowerCase().includes(needle))
      );
    }
    if (genre) {
      const slugs = String(genre).split(',').map((s) => s.trim()).filter(Boolean);
      if (slugs.length) {
        books = books.filter((b) => slugs.every((s) => b.genres.some((g) => g.slug === s || String(g.id) === s)));
      }
    }
    if (age && AGE_RANK[age] !== undefined) {
      const maxAge = AGE_RANK[age];
      books = books.filter((b) => (AGE_RANK[b.age_rating] ?? 12) <= maxAge);
    }
    if (mood) books = books.filter((b) => b.mood === mood);
    if (authorId) books = books.filter((b) => String(b.author_id) === String(authorId));
    if (favoritesOnly === 'true' && userId) books = books.filter((b) => b.is_favorite);

    if (sort === 'rating') books.sort((a, b) => b.rating_avg - a.rating_avg || b.reads_count - a.reads_count);
    else if (sort === 'newest') books.sort((a, b) => b.id - a.id);
    else books.sort((a, b) => b.reads_count - a.reads_count);

    res.json({ books });
  } catch (err) {
    next(err);
  }
});

router.get('/books/:id', optionalAuth, async (req, res, next) => {
  try {
    const row = await queryOne('SELECT * FROM books WHERE id = $1', [req.params.id]);
    if (!row) return res.status(404).json({ error: 'Книга не найдена.' });

    const userId = req.user?.id || null;
    const book = await hydrateBook(row, userId);
    const isOwner = userId && userId === row.author_id;

    const [chapters, worldBible, characters, storyNodes, reviews, branches, bookmarksRaw] = await Promise.all([
      queryAll(
        isOwner
          ? 'SELECT * FROM chapters WHERE book_id = $1 ORDER BY volume_number ASC, chapter_number ASC, id ASC'
          : "SELECT * FROM chapters WHERE book_id = $1 AND status = 'published' ORDER BY volume_number ASC, chapter_number ASC, id ASC",
        [row.id]
      ),
      queryAll('SELECT * FROM world_bible_entries WHERE book_id = $1 ORDER BY id ASC', [row.id]),
      queryAll('SELECT * FROM characters WHERE book_id = $1 ORDER BY id ASC', [row.id]),
      queryAll('SELECT * FROM story_nodes WHERE book_id = $1 ORDER BY id ASC', [row.id]),
      queryAll(
        `SELECT r.*, u.display_name, u.username, u.avatar_color
         FROM reviews r JOIN users u ON u.id = r.user_id WHERE r.book_id = $1 ORDER BY r.created_at DESC`,
        [row.id]
      ),
      queryAll(
        `SELECT sb.*, u.display_name AS author_name, u.username AS author_username, u.avatar_color
         FROM story_branches sb JOIN users u ON u.id = sb.author_id
         WHERE sb.book_id = $1 ORDER BY CASE WHEN sb.approval_status = 'approved_canon' THEN 0 ELSE 1 END, sb.votes_count DESC`,
        [row.id]
      ),
      userId
        ? queryAll(
            `SELECT bm.*, c.title AS chapter_title FROM bookmarks bm JOIN chapters c ON c.id = bm.chapter_id
             WHERE bm.user_id = $1 AND bm.book_id = $2 ORDER BY bm.created_at DESC`,
            [userId, row.id]
          )
        : Promise.resolve([]),
    ]);

    res.json({
      book,
      chapters: chapters.map((ch) => ({ ...ch, storyboard: ch.storyboard_json || null })),
      worldBible,
      characters,
      storyNodes,
      reviews,
      branches: branches.map((b) => ({ ...b, character_changes: b.character_changes_json || null })),
      bookmarks: bookmarksRaw.map((bm) => ({ ...bm, note: decryptField(bm.note_enc) })),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/books', requireAuth, async (req, res, next) => {
  try {
    const {
      title, synopsis, universe_name = '', series_name = '',
      cover_gradient = 'linear-gradient(135deg, #312e81 0%, #7c3aed 100%)',
      cover_emoji = '📘', age_rating = '12+', mood = 'Эпическое',
      price_ebook = 0, price_print = 0, print_available = false,
      print_edition_info = '', genre_ids = [], ai_assisted = false, license = {},
    } = req.body || {};

    if (!title?.trim() || !synopsis?.trim()) {
      return res.status(400).json({ error: 'Укажите название и описание книги.' });
    }
    if (req.user.role === 'reader') {
      await query("UPDATE users SET role = 'author' WHERE id = $1", [req.user.id]);
    }

    const normalizedLicense = {
      allow_fan_branches: Boolean(license.allow_fan_branches ?? true),
      allow_char_redesign: Boolean(license.allow_char_redesign ?? true),
      allow_fan_animation: Boolean(license.allow_fan_animation ?? false),
      require_completion_to_fork: Boolean(license.require_completion_to_fork ?? true),
      allow_commercial_fan_works: Boolean(license.allow_commercial_fan_works ?? false),
      original_author_share_pct: Number(license.original_author_share_pct ?? 50),
      fan_creator_share_pct: Number(license.fan_creator_share_pct ?? 35),
      platform_share_pct: 15,
    };

    const row = await queryOne(
      `INSERT INTO books (
        author_id, universe_name, series_name, title, synopsis, cover_gradient, cover_emoji,
        age_rating, mood, price_ebook, price_print, print_available, print_edition_info, license_json, ai_assisted
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING *`,
      [
        req.user.id, universe_name.trim() || title.trim(), series_name.trim(), title.trim(), synopsis.trim(),
        cover_gradient, cover_emoji, age_rating, mood, Math.max(0, Number(price_ebook) || 0),
        Math.max(0, Number(price_print) || 0), Boolean(print_available), print_edition_info.trim(),
        JSON.stringify(normalizedLicense), Boolean(ai_assisted),
      ]
    );

    if (Array.isArray(genre_ids) && genre_ids.length) {
      for (const gid of genre_ids) {
        await query('INSERT INTO book_genres (book_id, genre_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [row.id, Number(gid)]);
      }
    } else {
      const firstGenre = await queryOne('SELECT id FROM genres LIMIT 1');
      if (firstGenre) await query('INSERT INTO book_genres (book_id, genre_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [row.id, firstGenre.id]);
    }

    res.status(201).json({ book: await hydrateBook(row, req.user.id) });
  } catch (err) {
    next(err);
  }
});

router.post('/books/:id/chapters', requireAuth, async (req, res, next) => {
  try {
    const book = await queryOne('SELECT * FROM books WHERE id = $1', [req.params.id]);
    if (!book) return res.status(404).json({ error: 'Книга не найдена.' });
    if (book.author_id !== req.user.id) return res.status(403).json({ error: 'Только автор книги может добавлять главы.' });

    const { title, content, summary = '', volume_number = 1, part_title = 'Часть I', status = 'published', scheduled_at = null, ai_generated = false } = req.body || {};
    if (!title?.trim() || !content?.trim()) return res.status(400).json({ error: 'Укажите название и текст главы.' });

    const nextNum = (await queryOne('SELECT COALESCE(MAX(chapter_number), 0)::int + 1 AS next FROM chapters WHERE book_id = $1', [book.id])).next;
    const words = content.trim().split(/\s+/).length;
    const chapter = await queryOne(
      `INSERT INTO chapters (book_id, volume_number, part_title, chapter_number, title, content, summary, status, scheduled_at, word_count, audio_duration_sec, ai_generated)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *`,
      [book.id, Number(volume_number), part_title, nextNum, title.trim(), content.trim(), summary.trim(), status, scheduled_at || null, words, Math.max(45, Math.round(words * 0.45)), Boolean(ai_generated)]
    );
    res.status(201).json({ chapter });
  } catch (err) {
    next(err);
  }
});

router.patch('/chapters/:id', requireAuth, async (req, res, next) => {
  try {
    const ch = await queryOne('SELECT c.*, b.author_id FROM chapters c JOIN books b ON b.id = c.book_id WHERE c.id = $1', [req.params.id]);
    if (!ch) return res.status(404).json({ error: 'Глава не найдена.' });
    if (ch.author_id !== req.user.id) return res.status(403).json({ error: 'Нет прав на редактирование главы.' });

    const { title, content, summary, status, scheduled_at } = req.body || {};
    const newContent = content !== undefined ? content : ch.content;
    const words = newContent.trim().split(/\s+/).filter(Boolean).length;
    const updated = await queryOne(
      `UPDATE chapters SET title = COALESCE($1, title), content = $2, summary = COALESCE($3, summary),
        status = COALESCE($4, status), scheduled_at = COALESCE($5, scheduled_at), word_count = $6,
        audio_duration_sec = $7, updated_at = NOW() WHERE id = $8 RETURNING *`,
      [title ?? null, newContent, summary ?? null, status ?? null, scheduled_at || null, words, Math.max(45, Math.round(words * 0.45)), ch.id]
    );
    res.json({ chapter: updated, savedAt: new Date().toISOString() });
  } catch (err) {
    next(err);
  }
});

router.get('/chapters/:id/comments', async (req, res, next) => {
  try {
    const comments = await queryAll(
      `SELECT cm.*, u.display_name, u.username, u.avatar_color
       FROM comments cm JOIN users u ON u.id = cm.user_id WHERE cm.chapter_id = $1 ORDER BY cm.created_at DESC`,
      [req.params.id]
    );
    res.json({ comments });
  } catch (err) {
    next(err);
  }
});

router.post('/chapters/:id/comments', requireAuth, async (req, res, next) => {
  try {
    const { text } = req.body || {};
    if (!text?.trim()) return res.status(400).json({ error: 'Введите текст комментария.' });
    const inserted = await queryOne('INSERT INTO comments (chapter_id, user_id, text) VALUES ($1, $2, $3) RETURNING id', [req.params.id, req.user.id, text.trim()]);
    const comment = await queryOne(
      `SELECT cm.*, u.display_name, u.username, u.avatar_color FROM comments cm JOIN users u ON u.id = cm.user_id WHERE cm.id = $1`,
      [inserted.id]
    );
    res.status(201).json({ comment });
  } catch (err) {
    next(err);
  }
});

router.post('/books/:id/world-bible', requireAuth, async (req, res, next) => {
  try {
    const book = await queryOne('SELECT * FROM books WHERE id = $1', [req.params.id]);
    if (!book || book.author_id !== req.user.id) return res.status(403).json({ error: 'Доступно только автору книги.' });
    const { category = 'world', title, content, canonical_locked = true } = req.body || {};
    if (!title?.trim() || !content?.trim()) return res.status(400).json({ error: 'Укажите заголовок и описание записи Библии мира.' });
    const entry = await queryOne(
      'INSERT INTO world_bible_entries (book_id, category, title, content, canonical_locked) VALUES ($1,$2,$3,$4,$5) RETURNING *',
      [book.id, category, title.trim(), content.trim(), Boolean(canonical_locked)]
    );
    res.status(201).json({ entry });
  } catch (err) {
    next(err);
  }
});

router.post('/books/:id/characters', requireAuth, async (req, res, next) => {
  try {
    const book = await queryOne('SELECT * FROM books WHERE id = $1', [req.params.id]);
    if (!book || book.author_id !== req.user.id) return res.status(403).json({ error: 'Доступно только автору книги.' });
    const { name, role = 'Персонаж', bio = '', appearance = '', personality = '', goals = '', abilities = '', weaknesses = '', relationships = '', visual_seed = '' } = req.body || {};
    if (!name?.trim()) return res.status(400).json({ error: 'Укажите имя персонажа.' });
    const character = await queryOne(
      `INSERT INTO characters (book_id, name, role, bio, appearance, personality, goals, abilities, weaknesses, relationships, visual_seed, locked_canon)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,TRUE) RETURNING *`,
      [book.id, name.trim(), role, bio, appearance, personality, goals, abilities, weaknesses, relationships, visual_seed || `seed-${Date.now() % 100000}`]
    );
    res.status(201).json({ character });
  } catch (err) {
    next(err);
  }
});

router.post('/books/:id/story-nodes', requireAuth, async (req, res, next) => {
  try {
    const book = await queryOne('SELECT * FROM books WHERE id = $1', [req.params.id]);
    if (!book || book.author_id !== req.user.id) return res.status(403).json({ error: 'Доступно только автору книги.' });
    const { parent_node_id = null, branch_label = 'Развилка', title, content, is_ending = false } = req.body || {};
    if (!title?.trim() || !content?.trim()) return res.status(400).json({ error: 'Заполните заголовок и описание узла.' });
    const node = await queryOne(
      'INSERT INTO story_nodes (book_id, parent_node_id, branch_label, title, content, is_ending) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *',
      [book.id, parent_node_id, branch_label, title.trim(), content.trim(), Boolean(is_ending)]
    );
    res.status(201).json({ node });
  } catch (err) {
    next(err);
  }
});

router.post('/books/:id/favorite', requireAuth, async (req, res, next) => {
  try {
    const exists = await queryOne('SELECT 1 FROM favorites WHERE user_id = $1 AND book_id = $2', [req.user.id, req.params.id]);
    if (exists) {
      await query('DELETE FROM favorites WHERE user_id = $1 AND book_id = $2', [req.user.id, req.params.id]);
      return res.json({ is_favorite: false });
    }
    await query('INSERT INTO favorites (user_id, book_id) VALUES ($1, $2)', [req.user.id, req.params.id]);
    res.json({ is_favorite: true });
  } catch (err) {
    next(err);
  }
});

router.post('/books/:id/bookmarks', requireAuth, async (req, res, next) => {
  try {
    const { chapter_id, note = '' } = req.body || {};
    if (!chapter_id) return res.status(400).json({ error: 'Укажите главу для закладки.' });
    const inserted = await queryOne(
      'INSERT INTO bookmarks (user_id, book_id, chapter_id, note_enc) VALUES ($1, $2, $3, $4) RETURNING id',
      [req.user.id, req.params.id, Number(chapter_id), encryptField(note.trim())]
    );
    const bm = await queryOne(
      'SELECT bm.*, c.title AS chapter_title FROM bookmarks bm JOIN chapters c ON c.id = bm.chapter_id WHERE bm.id = $1',
      [inserted.id]
    );
    res.status(201).json({ bookmark: { ...bm, note: decryptField(bm.note_enc) } });
  } catch (err) {
    next(err);
  }
});

router.get('/library/me', requireAuth, async (req, res, next) => {
  try {
    const [favRows, progRows, bookmarksRaw, subscriptions] = await Promise.all([
      queryAll('SELECT b.* FROM books b JOIN favorites f ON f.book_id = b.id WHERE f.user_id = $1 ORDER BY f.created_at DESC', [req.user.id]),
      queryAll('SELECT b.* FROM books b JOIN reading_progress rp ON rp.book_id = b.id WHERE rp.user_id = $1 ORDER BY rp.updated_at DESC', [req.user.id]),
      queryAll(
        `SELECT bm.*, b.title AS book_title, c.title AS chapter_title
         FROM bookmarks bm JOIN books b ON b.id = bm.book_id JOIN chapters c ON c.id = bm.chapter_id
         WHERE bm.user_id = $1 ORDER BY bm.created_at DESC`,
        [req.user.id]
      ),
      queryAll(
        `SELECT u.id, u.username, u.display_name, u.avatar_color, u.bio_enc
         FROM subscriptions s JOIN users u ON u.id = s.author_id WHERE s.follower_id = $1`,
        [req.user.id]
      ),
    ]);

    res.json({
      favorites: await Promise.all(favRows.map((r) => hydrateBook(r, req.user.id))),
      history: await Promise.all(progRows.map((r) => hydrateBook(r, req.user.id))),
      bookmarks: bookmarksRaw.map((bm) => ({ ...bm, note: decryptField(bm.note_enc) })),
      subscriptions: subscriptions.map((s) => ({ ...s, bio: decryptField(s.bio_enc) })),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/authors/:id/subscribe', requireAuth, async (req, res, next) => {
  try {
    const authorId = Number(req.params.id);
    if (authorId === req.user.id) return res.status(400).json({ error: 'Нельзя подписаться на самого себя.' });
    const exists = await queryOne('SELECT 1 FROM subscriptions WHERE follower_id = $1 AND author_id = $2', [req.user.id, authorId]);
    if (exists) {
      await query('DELETE FROM subscriptions WHERE follower_id = $1 AND author_id = $2', [req.user.id, authorId]);
      return res.json({ subscribed: false });
    }
    await query('INSERT INTO subscriptions (follower_id, author_id) VALUES ($1, $2)', [req.user.id, authorId]);
    res.json({ subscribed: true });
  } catch (err) {
    next(err);
  }
});

router.post('/books/:id/reviews', requireAuth, async (req, res, next) => {
  try {
    const { rating, text } = req.body || {};
    const numRating = Number(rating);
    if (!numRating || numRating < 1 || numRating > 5 || !text?.trim()) {
      return res.status(400).json({ error: 'Поставьте оценку от 1 до 5 и напишите отзыв.' });
    }
    await query(
      `INSERT INTO reviews (book_id, user_id, rating, text) VALUES ($1, $2, $3, $4)
       ON CONFLICT(book_id, user_id) DO UPDATE SET rating = EXCLUDED.rating, text = EXCLUDED.text, created_at = NOW()`,
      [req.params.id, req.user.id, numRating, text.trim()]
    );
    const reviews = await queryAll(
      `SELECT r.*, u.display_name, u.username, u.avatar_color FROM reviews r JOIN users u ON u.id = r.user_id WHERE r.book_id = $1 ORDER BY r.created_at DESC`,
      [req.params.id]
    );
    res.json({ reviews });
  } catch (err) {
    next(err);
  }
});

export default router;
