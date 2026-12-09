import { Router } from 'express';
import { query, queryOne, queryAll } from '../db/postgres.js';
import {
  hashPassword,
  verifyPassword,
  signToken,
  sanitizeUser,
  requireAuth,
  recordSession,
  logAudit,
} from '../services/authService.js';
import { encryptField, decryptField, hashLookup, ENCRYPTION_META, encryptBackupBlob } from '../services/cryptoService.js';

const router = Router();

async function getUserStats(userId) {
  const today = new Date().toISOString().slice(0, 10);
  const [adsToday, totalAds, booksAuthored, completedBooks, branchesCreated, followingCount, followersCount, ordersCount] =
    await Promise.all([
      queryOne('SELECT COUNT(*)::int AS c FROM ad_support_logs WHERE user_id = $1 AND watched_date = $2', [userId, today]),
      queryOne('SELECT COUNT(*)::int AS c, COALESCE(SUM(estimated_author_credit_rub), 0)::float AS sum FROM ad_support_logs WHERE user_id = $1', [userId]),
      queryOne('SELECT COUNT(*)::int AS c FROM books WHERE author_id = $1', [userId]),
      queryOne('SELECT COUNT(*)::int AS c FROM reading_progress WHERE user_id = $1 AND is_book_completed = TRUE', [userId]),
      queryOne('SELECT COUNT(*)::int AS c FROM story_branches WHERE author_id = $1', [userId]),
      queryOne('SELECT COUNT(*)::int AS c FROM subscriptions WHERE follower_id = $1', [userId]),
      queryOne('SELECT COUNT(*)::int AS c FROM subscriptions WHERE author_id = $1', [userId]),
      queryOne('SELECT COUNT(*)::int AS c FROM orders WHERE user_id = $1', [userId]),
    ]);

  return {
    ads_watched_today: adsToday.c,
    total_ads_watched: totalAds.c,
    estimated_ad_support_rub: Number((totalAds.sum || 0).toFixed(2)),
    books_authored: booksAuthored.c,
    completed_books: completedBooks.c,
    branches_created: branchesCreated.c,
    following_count: followingCount.c,
    followers_count: followersCount.c,
    orders_count: ordersCount.c,
  };
}

router.post('/register', async (req, res, next) => {
  try {
    const { username, email, password, display_name, role = 'reader', bio = '' } = req.body || {};
    if (!username || !email || !password || password.length < 4) {
      return res.status(400).json({ error: 'Укажите логин, email и пароль (минимум 4 символа).' });
    }
    const cleanRole = role === 'author' ? 'author' : 'reader';
    const colors = ['#7c3aed', '#0ea5e9', '#10b981', '#f59e0b', '#ec4899', '#6366f1'];
    const avatarColor = colors[Math.floor(Math.random() * colors.length)];

    const row = await queryOne(
      `INSERT INTO users (username, email_hash, email_enc, password_hash, role, display_name, bio_enc, avatar_color)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
      [
        username.trim(),
        hashLookup(email),
        encryptField(email.trim().toLowerCase()),
        hashPassword(password),
        cleanRole,
        (display_name || username).trim(),
        encryptField(bio.trim()),
        avatarColor,
      ]
    );

    const user = sanitizeUser(row);
    const token = signToken({ userId: user.id, role: user.role });
    await recordSession(user.id, token, req);
    await logAudit(user.id, 'REGISTER', 'Создан личный кабинет (данные зашифрованы AES-256-GCM в PostgreSQL)');
    res.status(201).json({ token, user, stats: await getUserStats(user.id) });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'Пользователь с таким логином или email уже существует.' });
    }
    next(err);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const { login, password } = req.body || {};
    if (!login || !password) return res.status(400).json({ error: 'Введите логин/email и пароль.' });
    const row = await queryOne('SELECT * FROM users WHERE username = $1 OR email_hash = $2', [
      login.trim(),
      hashLookup(login),
    ]);
    if (!row || !verifyPassword(password, row.password_hash)) {
      return res.status(401).json({ error: 'Неверный логин или пароль.' });
    }
    const user = sanitizeUser(row);
    const token = signToken({ userId: user.id, role: user.role });
    await recordSession(user.id, token, req);
    await logAudit(user.id, 'LOGIN', 'Вход в личный кабинет');
    res.json({ token, user, stats: await getUserStats(user.id) });
  } catch (err) {
    next(err);
  }
});

router.post('/demo-switch', async (req, res, next) => {
  try {
    const { username } = req.body || {};
    const row = await queryOne('SELECT * FROM users WHERE username = $1', [username || 'alex_reader']);
    if (!row) return res.status(404).json({ error: 'Демо-аккаунт не найден.' });
    const user = sanitizeUser(row);
    const token = signToken({ userId: user.id, role: user.role });
    await recordSession(user.id, token, req);
    res.json({ token, user, stats: await getUserStats(user.id) });
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireAuth, async (req, res, next) => {
  try {
    res.json({
      user: req.user,
      stats: await getUserStats(req.user.id),
      database: { engine: 'PostgreSQL', encryption: ENCRYPTION_META },
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/preferences', requireAuth, async (req, res, next) => {
  try {
    const { display_name, email, bio, avatar_color, role, voluntary_ad_daily_limit, age_filter, preferred_theme } = req.body || {};
    const sets = [];
    const vals = [];
    let idx = 1;

    if (typeof display_name === 'string' && display_name.trim()) {
      sets.push(`display_name = $${idx++}`);
      vals.push(display_name.trim());
    }
    if (typeof email === 'string' && email.includes('@')) {
      sets.push(`email_hash = $${idx++}`, `email_enc = $${idx++}`);
      vals.push(hashLookup(email), encryptField(email.trim().toLowerCase()));
    }
    if (typeof bio === 'string') {
      sets.push(`bio_enc = $${idx++}`);
      vals.push(encryptField(bio.trim()));
    }
    if (typeof avatar_color === 'string' && /^#[0-9a-fA-F]{6}$/.test(avatar_color)) {
      sets.push(`avatar_color = $${idx++}`);
      vals.push(avatar_color);
    }
    if (role === 'author' || role === 'reader') {
      sets.push(`role = $${idx++}`);
      vals.push(role);
    }
    if (typeof voluntary_ad_daily_limit === 'number' && voluntary_ad_daily_limit >= 0 && voluntary_ad_daily_limit <= 10) {
      sets.push(`voluntary_ad_daily_limit = $${idx++}`);
      vals.push(Math.floor(voluntary_ad_daily_limit));
    }
    if (['0+', '12+', '16+', '18+'].includes(age_filter)) {
      sets.push(`age_filter = $${idx++}`);
      vals.push(age_filter);
    }
    if (['dark', 'light'].includes(preferred_theme)) {
      sets.push(`preferred_theme = $${idx++}`);
      vals.push(preferred_theme);
    }

    if (sets.length) {
      sets.push('updated_at = NOW()');
      vals.push(req.user.id);
      await query(`UPDATE users SET ${sets.join(', ')} WHERE id = $${idx}`, vals);
      await logAudit(req.user.id, 'PROFILE_UPDATE', 'Обновлены данные личного кабинета (AES-256-GCM)');
    }

    const fresh = sanitizeUser(await queryOne('SELECT * FROM users WHERE id = $1', [req.user.id]));
    res.json({ user: fresh, stats: await getUserStats(fresh.id) });
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'Этот email уже занят другим аккаунтом.' });
    next(err);
  }
});

router.post('/change-password', requireAuth, async (req, res, next) => {
  try {
    const { current_password, new_password } = req.body || {};
    if (!current_password || !new_password || new_password.length < 4) {
      return res.status(400).json({ error: 'Укажите текущий пароль и новый пароль (от 4 символов).' });
    }
    const row = await queryOne('SELECT password_hash FROM users WHERE id = $1', [req.user.id]);
    if (!verifyPassword(current_password, row.password_hash)) {
      return res.status(401).json({ error: 'Текущий пароль неверен.' });
    }
    await query('UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2', [
      hashPassword(new_password),
      req.user.id,
    ]);
    await logAudit(req.user.id, 'PASSWORD_CHANGE', 'Пароль успешно обновлён (scrypt)');
    res.json({ ok: true, message: 'Пароль обновлён!' });
  } catch (err) {
    next(err);
  }
});

// --- PERSONAL CABINET (PostgreSQL + AES-256-GCM Security & Export) ---
router.get('/cabinet/security', requireAuth, async (req, res, next) => {
  try {
    const [sessions, logs] = await Promise.all([
      queryAll(
        'SELECT id, device_label, revoked, created_at, last_seen_at, (token_hash = $2) AS is_current FROM user_sessions WHERE user_id = $1 ORDER BY created_at DESC LIMIT 10',
        [req.user.id, req.tokenHash || '']
      ),
      queryAll('SELECT id, action, details, created_at FROM user_audit_logs WHERE user_id = $1 ORDER BY created_at DESC LIMIT 15', [
        req.user.id,
      ]),
    ]);
    res.json({
      database: { engine: 'PostgreSQL', encryption: ENCRYPTION_META },
      sessions,
      audit_logs: logs,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/cabinet/sessions/revoke', requireAuth, async (req, res, next) => {
  try {
    await query('UPDATE user_sessions SET revoked = TRUE WHERE user_id = $1 AND token_hash <> $2', [
      req.user.id,
      req.tokenHash || '',
    ]);
    await logAudit(req.user.id, 'REVOKE_SESSIONS', 'Завершены все остальные активные сессии');
    res.json({ ok: true, message: 'Все остальные сессии завершены.' });
  } catch (err) {
    next(err);
  }
});

router.get('/cabinet/export-encrypted', requireAuth, async (req, res, next) => {
  try {
    const [orders, bookmarks, progress] = await Promise.all([
      queryAll('SELECT order_type, amount_rub, receipt_code, shipping_address_enc, created_at FROM orders WHERE user_id = $1', [req.user.id]),
      queryAll('SELECT book_id, chapter_id, note_enc, created_at FROM bookmarks WHERE user_id = $1', [req.user.id]),
      queryAll('SELECT book_id, completed_chapters_count, is_book_completed, completed_via FROM reading_progress WHERE user_id = $1', [req.user.id]),
    ]);

    const snapshot = {
      exportedAt: new Date().toISOString(),
      engine: 'PostgreSQL',
      profile: req.user,
      orders: orders.map((o) => ({ ...o, shipping_address: decryptField(o.shipping_address_enc) })),
      bookmarks: bookmarks.map((b) => ({ ...b, note: decryptField(b.note_enc) })),
      progress,
    };

    res.json({
      algorithm: 'AES-256-GCM',
      encrypted_payload: encryptBackupBlob(snapshot),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/authors', async (_req, res, next) => {
  try {
    const authors = await queryAll(`
      SELECT u.id, u.username, u.display_name, u.bio_enc, u.avatar_color,
        (SELECT COUNT(*)::int FROM books b WHERE b.author_id = u.id) AS books_count,
        (SELECT COALESCE(SUM(b.reads_count), 0)::int FROM books b WHERE b.author_id = u.id) AS total_reads,
        (SELECT COUNT(*)::int FROM subscriptions s WHERE s.author_id = u.id) AS followers_count
      FROM users u
      WHERE u.role = 'author' OR EXISTS (SELECT 1 FROM books b WHERE b.author_id = u.id)
      ORDER BY total_reads DESC
    `);
    res.json({
      authors: authors.map((a) => ({
        id: a.id,
        username: a.username,
        display_name: a.display_name,
        bio: decryptField(a.bio_enc),
        avatar_color: a.avatar_color,
        books_count: a.books_count,
        total_reads: a.total_reads,
        followers_count: a.followers_count,
      })),
    });
  } catch (err) {
    next(err);
  }
});

export default router;
