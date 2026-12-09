import { Router } from 'express';
import crypto from 'node:crypto';
import { query, queryOne, queryAll } from '../db/postgres.js';
import { optionalAuth, requireAuth } from '../services/authService.js';
import { encryptField, decryptField } from '../services/cryptoService.js';

const router = Router();

router.post('/store/orders', requireAuth, async (req, res, next) => {
  try {
    const { book_id, author_id, order_type = 'ebook', custom_amount_rub = 0, shipping_address = '' } = req.body || {};
    let targetAuthorId = author_id;
    let amount = Number(custom_amount_rub) || 0;
    let printCost = 0;

    if (book_id) {
      const book = await queryOne('SELECT * FROM books WHERE id = $1', [book_id]);
      if (!book) return res.status(404).json({ error: 'Книга не найдена.' });
      targetAuthorId = book.author_id;
      if (order_type === 'ebook') amount = Math.max(0, book.price_ebook);
      else if (order_type === 'print' || order_type === 'collector') {
        if (!book.print_available) return res.status(400).json({ error: 'Печатная версия пока недоступна.' });
        amount = order_type === 'collector' ? Math.round(book.price_print * 1.4) : book.price_print;
        printCost = Math.round(amount * 0.42);
        if (!shipping_address.trim()) return res.status(400).json({ error: 'Укажите адрес доставки.' });
      }
    }

    if (!targetAuthorId) return res.status(400).json({ error: 'Не указан получатель платежа.' });
    if (order_type === 'donation' && amount < 50) return res.status(400).json({ error: 'Минимальная сумма доната — 50 ₽.' });

    const netAfterPrint = Math.max(0, amount - printCost);
    const platformFee = order_type === 'donation' ? Math.round(netAfterPrint * 0.05) : Math.round(netAfterPrint * 0.15);
    const authorPayout = Math.max(0, netAfterPrint - platformFee);
    const receiptCode = `SV-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    const inserted = await queryOne(
      `INSERT INTO orders (user_id, book_id, author_id, order_type, amount_rub, platform_fee_rub, print_cost_rub, author_payout_rub, status, shipping_address_enc, receipt_code)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'completed_demo',$9,$10) RETURNING id`,
      [req.user.id, book_id || null, targetAuthorId, order_type, amount, platformFee, printCost, authorPayout, encryptField(shipping_address.trim()), receiptCode]
    );

    const order = await queryOne(
      `SELECT o.*, b.title AS book_title, u.display_name AS author_name
       FROM orders o LEFT JOIN books b ON b.id = o.book_id JOIN users u ON u.id = o.author_id WHERE o.id = $1`,
      [inserted.id]
    );
    res.status(201).json({ order: { ...order, shipping_address: decryptField(order.shipping_address_enc) } });
  } catch (err) {
    next(err);
  }
});

router.get('/store/orders/me', requireAuth, async (req, res, next) => {
  try {
    const orders = await queryAll(
      `SELECT o.*, b.title AS book_title, u.display_name AS author_name
       FROM orders o LEFT JOIN books b ON b.id = o.book_id JOIN users u ON u.id = o.author_id
       WHERE o.user_id = $1 ORDER BY o.created_at DESC`,
      [req.user.id]
    );
    res.json({ orders: orders.map((o) => ({ ...o, shipping_address: decryptField(o.shipping_address_enc) })) });
  } catch (err) {
    next(err);
  }
});

const SAMPLE_AD_CAMPAIGNS = [
  { id: 'ad-1', title: 'Реклама · Трейлер книги «Хранительница Забытых Меридианов»', sponsor: 'StoryVerse Originals', durationSec: 5 },
  { id: 'ad-2', title: 'Реклама · Премьера аудиосериала «Нео-Арк 2149»', sponsor: 'Студия Звука StoryVerse', durationSec: 5 },
  { id: 'ad-3', title: 'Реклама · Конкурс молодых авторов фэнтези и ЛитРПГ', sponsor: 'Книжное Сообщество', durationSec: 5 },
];

router.get('/ads/campaigns', requireAuth, async (req, res, next) => {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const watchedToday = (
      await queryOne('SELECT COUNT(*)::int AS c FROM ad_support_logs WHERE user_id = $1 AND watched_date = $2', [req.user.id, today])
    ).c;
    res.json({
      daily_limit: req.user.voluntary_ad_daily_limit,
      watched_today: watchedToday,
      remaining_today: Math.max(0, req.user.voluntary_ad_daily_limit - watchedToday),
      campaigns: SAMPLE_AD_CAMPAIGNS,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/ads/watch', requireAuth, async (req, res, next) => {
  try {
    const { author_id, book_id = null, campaign_title } = req.body || {};
    const today = new Date().toISOString().slice(0, 10);
    const limit = req.user.voluntary_ad_daily_limit;
    if (limit === 0) return res.status(400).json({ error: 'В настройках выбран режим «0 роликов в день».' });

    const watchedToday = (
      await queryOne('SELECT COUNT(*)::int AS c FROM ad_support_logs WHERE user_id = $1 AND watched_date = $2', [req.user.id, today])
    ).c;
    if (watchedToday >= limit) return res.status(429).json({ error: `Дневной лимит (${limit}) уже достигнут.` });

    const targetAuthor = author_id || (book_id ? (await queryOne('SELECT author_id FROM books WHERE id = $1', [book_id]))?.author_id : null);
    if (!targetAuthor) return res.status(400).json({ error: 'Выберите автора или книгу для поддержки.' });

    const estimatedCredit = 2.5;
    await query(
      `INSERT INTO ad_support_logs (user_id, author_id, book_id, ad_campaign_title, estimated_author_credit_rub, watched_date)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [req.user.id, targetAuthor, book_id, campaign_title || SAMPLE_AD_CAMPAIGNS[0].title, estimatedCredit, today]
    );
    res.status(201).json({
      watched_today: watchedToday + 1,
      remaining_today: Math.max(0, limit - (watchedToday + 1)),
      estimated_author_credit_rub: estimatedCredit,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/community/polls', optionalAuth, async (req, res, next) => {
  try {
    const rows = await queryAll(
      `SELECT p.*, u.display_name AS author_name, u.avatar_color, b.title AS book_title
       FROM community_polls p JOIN users u ON u.id = p.author_id LEFT JOIN books b ON b.id = p.book_id
       ORDER BY p.created_at DESC`
    );
    const polls = await Promise.all(
      rows.map(async (p) => {
        const options = Array.isArray(p.options_json) ? p.options_json : [];
        const voteRows = await queryAll(
          'SELECT option_index, COUNT(*)::int AS count FROM poll_votes WHERE poll_id = $1 GROUP BY option_index',
          [p.id]
        );
        const counts = options.map((_, i) => voteRows.find((v) => v.option_index === i)?.count || 0);
        const totalVotes = counts.reduce((a, b) => a + b, 0);
        const userVote = req.user
          ? (await queryOne('SELECT option_index FROM poll_votes WHERE poll_id = $1 AND user_id = $2', [p.id, req.user.id]))?.option_index ?? null
          : null;
        return { ...p, options, counts, total_votes: totalVotes, user_vote: userVote };
      })
    );
    res.json({ polls });
  } catch (err) {
    next(err);
  }
});

router.post('/community/polls', requireAuth, async (req, res, next) => {
  try {
    const { book_id = null, question, options = [] } = req.body || {};
    const cleanOptions = options.map((o) => String(o).trim()).filter(Boolean);
    if (!question?.trim() || cleanOptions.length < 2) {
      return res.status(400).json({ error: 'Введите вопрос и минимум 2 варианта ответа.' });
    }
    const inserted = await queryOne(
      'INSERT INTO community_polls (book_id, author_id, question, options_json) VALUES ($1,$2,$3,$4) RETURNING id',
      [book_id || null, req.user.id, question.trim(), JSON.stringify(cleanOptions)]
    );
    res.status(201).json({ id: inserted.id });
  } catch (err) {
    next(err);
  }
});

router.post('/community/polls/:id/vote', requireAuth, async (req, res, next) => {
  try {
    const { option_index } = req.body || {};
    const poll = await queryOne('SELECT * FROM community_polls WHERE id = $1', [req.params.id]);
    if (!poll) return res.status(404).json({ error: 'Голосование не найдено.' });
    const options = Array.isArray(poll.options_json) ? poll.options_json : [];
    if (typeof option_index !== 'number' || option_index < 0 || option_index >= options.length) {
      return res.status(400).json({ error: 'Некорректный вариант ответа.' });
    }
    await query(
      `INSERT INTO poll_votes (poll_id, user_id, option_index) VALUES ($1,$2,$3)
       ON CONFLICT(poll_id, user_id) DO UPDATE SET option_index = EXCLUDED.option_index`,
      [poll.id, req.user.id, option_index]
    );
    res.json({ ok: true, option_index });
  } catch (err) {
    next(err);
  }
});

router.post('/moderation/reports', requireAuth, async (req, res, next) => {
  try {
    const { target_type = 'book', target_id = 0, reason = 'copyright_dmca', details = '' } = req.body || {};
    if (!details.trim()) return res.status(400).json({ error: 'Опишите суть нарушения или жалобы.' });
    const inserted = await queryOne(
      'INSERT INTO moderation_reports (reporter_id, target_type, target_id, reason, details) VALUES ($1,$2,$3,$4,$5) RETURNING id',
      [req.user.id, target_type, Number(target_id) || 0, reason, details.trim()]
    );
    res.status(201).json({ id: inserted.id, status: 'open', message: 'Обращение зарегистрировано в службе модерации.' });
  } catch (err) {
    next(err);
  }
});

router.get('/studio/analytics', requireAuth, async (req, res, next) => {
  try {
    const [myBooks, revenue, adSupport, pendingBranches] = await Promise.all([
      queryAll('SELECT * FROM books WHERE author_id = $1 ORDER BY created_at DESC', [req.user.id]),
      queryOne('SELECT COALESCE(SUM(author_payout_rub), 0)::int AS total, COUNT(*)::int AS orders_count FROM orders WHERE author_id = $1', [req.user.id]),
      queryOne('SELECT COUNT(*)::int AS views, COALESCE(SUM(estimated_author_credit_rub), 0)::float AS credit FROM ad_support_logs WHERE author_id = $1', [req.user.id]),
      queryAll(
        `SELECT sb.*, b.title AS book_title, u.display_name AS fan_name
         FROM story_branches sb JOIN books b ON b.id = sb.book_id JOIN users u ON u.id = sb.author_id
         WHERE b.author_id = $1 ORDER BY sb.created_at DESC`,
        [req.user.id]
      ),
    ]);

    res.json({
      totals: {
        books_count: myBooks.length,
        reads: myBooks.reduce((a, b) => a + b.reads_count, 0),
        listens: myBooks.reduce((a, b) => a + b.listens_count, 0),
        watches: myBooks.reduce((a, b) => a + b.watches_count, 0),
        revenue_rub: revenue.total,
        orders_count: revenue.orders_count,
        ad_support_views: adSupport.views,
        ad_support_rub: Number((adSupport.credit || 0).toFixed(2)),
      },
      books: myBooks,
      fan_branches: pendingBranches,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
