import pg from 'pg';

const { Pool } = pg;

const connectionString =
  process.env.DATABASE_URL || 'postgresql://storyverse:storyverse_secret@localhost:5432/storyverse';

const useSsl =
  process.env.PGSSLMODE === 'require' ||
  /neon\.tech|supabase\.co|render\.com|railway\.app|amazonaws\.com/i.test(connectionString);

export const pool = new Pool({
  connectionString,
  ssl: useSsl ? { rejectUnauthorized: false } : false,
  max: 15,
  idleTimeoutMillis: 30000,
});

export async function query(text, params = []) {
  return pool.query(text, params);
}

export async function queryOne(text, params = []) {
  const res = await pool.query(text, params);
  return res.rows[0] || null;
}

export async function queryAll(text, params = []) {
  const res = await pool.query(text, params);
  return res.rows;
}

export async function initSchema() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      email_hash TEXT UNIQUE NOT NULL,
      email_enc TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'reader',
      display_name TEXT NOT NULL,
      bio_enc TEXT NOT NULL DEFAULT '',
      avatar_color TEXT NOT NULL DEFAULT '#6366f1',
      voluntary_ad_daily_limit INTEGER NOT NULL DEFAULT 3,
      age_filter TEXT NOT NULL DEFAULT '18+',
      preferred_theme TEXT NOT NULL DEFAULT 'dark',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS user_sessions (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT UNIQUE NOT NULL,
      device_label TEXT NOT NULL DEFAULT 'Web Browser',
      ip_hash TEXT DEFAULT '',
      revoked BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS user_audit_logs (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      action TEXT NOT NULL,
      details TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS genres (
      id SERIAL PRIMARY KEY,
      slug TEXT UNIQUE NOT NULL,
      name TEXT UNIQUE NOT NULL,
      category TEXT NOT NULL DEFAULT 'main',
      description TEXT DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS books (
      id SERIAL PRIMARY KEY,
      author_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      universe_name TEXT DEFAULT '',
      series_name TEXT DEFAULT '',
      title TEXT NOT NULL,
      synopsis TEXT NOT NULL,
      cover_gradient TEXT NOT NULL DEFAULT 'linear-gradient(135deg, #312e81, #7c3aed)',
      cover_emoji TEXT NOT NULL DEFAULT '📖',
      language TEXT NOT NULL DEFAULT 'ru',
      age_rating TEXT NOT NULL DEFAULT '12+',
      mood TEXT NOT NULL DEFAULT 'Эпическое',
      status TEXT NOT NULL DEFAULT 'ongoing',
      price_ebook INTEGER NOT NULL DEFAULT 0,
      price_print INTEGER NOT NULL DEFAULT 0,
      print_available BOOLEAN NOT NULL DEFAULT FALSE,
      print_edition_info TEXT DEFAULT '',
      license_json JSONB NOT NULL DEFAULT '{}'::jsonb,
      ai_assisted BOOLEAN NOT NULL DEFAULT FALSE,
      reads_count INTEGER NOT NULL DEFAULT 0,
      listens_count INTEGER NOT NULL DEFAULT 0,
      watches_count INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS book_genres (
      book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
      genre_id INTEGER NOT NULL REFERENCES genres(id) ON DELETE CASCADE,
      PRIMARY KEY (book_id, genre_id)
    );

    CREATE TABLE IF NOT EXISTS chapters (
      id SERIAL PRIMARY KEY,
      book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
      volume_number INTEGER NOT NULL DEFAULT 1,
      part_title TEXT DEFAULT 'Часть I',
      chapter_number INTEGER NOT NULL DEFAULT 1,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      summary TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'published',
      scheduled_at TIMESTAMPTZ DEFAULT NULL,
      published_at TIMESTAMPTZ DEFAULT NOW(),
      word_count INTEGER NOT NULL DEFAULT 0,
      audio_duration_sec INTEGER NOT NULL DEFAULT 180,
      animation_status TEXT NOT NULL DEFAULT 'storyboard_ready',
      storyboard_json JSONB DEFAULT NULL,
      ai_generated BOOLEAN NOT NULL DEFAULT FALSE,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS world_bible_entries (
      id SERIAL PRIMARY KEY,
      book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
      category TEXT NOT NULL,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      canonical_locked BOOLEAN NOT NULL DEFAULT TRUE,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS characters (
      id SERIAL PRIMARY KEY,
      book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'Главный герой',
      bio TEXT DEFAULT '',
      appearance TEXT DEFAULT '',
      personality TEXT DEFAULT '',
      goals TEXT DEFAULT '',
      abilities TEXT DEFAULT '',
      weaknesses TEXT DEFAULT '',
      relationships TEXT DEFAULT '',
      visual_seed TEXT DEFAULT '',
      locked_canon BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS story_nodes (
      id SERIAL PRIMARY KEY,
      book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
      parent_node_id INTEGER DEFAULT NULL,
      branch_label TEXT DEFAULT 'Начало',
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      is_ending BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS reading_progress (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
      last_chapter_id INTEGER DEFAULT NULL,
      last_mode TEXT NOT NULL DEFAULT 'read',
      chapter_progress_json JSONB NOT NULL DEFAULT '{}'::jsonb,
      completed_chapters_count INTEGER NOT NULL DEFAULT 0,
      is_book_completed BOOLEAN NOT NULL DEFAULT FALSE,
      completed_via TEXT DEFAULT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE(user_id, book_id)
    );

    CREATE TABLE IF NOT EXISTS story_branches (
      id SERIAL PRIMARY KEY,
      book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
      parent_chapter_id INTEGER DEFAULT NULL,
      author_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      branch_type TEXT NOT NULL DEFAULT 'fan_branch',
      title TEXT NOT NULL,
      premise TEXT NOT NULL,
      content TEXT NOT NULL,
      character_changes_json JSONB DEFAULT NULL,
      approval_status TEXT NOT NULL DEFAULT 'community',
      verified_completion_proof TEXT DEFAULT '',
      votes_count INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS branch_votes (
      branch_id INTEGER NOT NULL REFERENCES story_branches(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      PRIMARY KEY (branch_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS favorites (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (user_id, book_id)
    );

    CREATE TABLE IF NOT EXISTS bookmarks (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
      chapter_id INTEGER NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
      note_enc TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS subscriptions (
      follower_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      author_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (follower_id, author_id)
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id SERIAL PRIMARY KEY,
      book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      rating INTEGER NOT NULL CHECK(rating >= 1 AND rating <= 5),
      text TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE(book_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS comments (
      id SERIAL PRIMARY KEY,
      chapter_id INTEGER NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      text TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS community_polls (
      id SERIAL PRIMARY KEY,
      book_id INTEGER REFERENCES books(id) ON DELETE SET NULL,
      author_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      question TEXT NOT NULL,
      options_json JSONB NOT NULL,
      note TEXT DEFAULT 'Итоговое решение о каноническом сюжете остаётся за автором',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS poll_votes (
      poll_id INTEGER NOT NULL REFERENCES community_polls(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      option_index INTEGER NOT NULL,
      PRIMARY KEY (poll_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS orders (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      book_id INTEGER REFERENCES books(id) ON DELETE SET NULL,
      author_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      order_type TEXT NOT NULL,
      amount_rub INTEGER NOT NULL,
      platform_fee_rub INTEGER NOT NULL,
      print_cost_rub INTEGER NOT NULL DEFAULT 0,
      author_payout_rub INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'completed_demo',
      shipping_address_enc TEXT NOT NULL DEFAULT '',
      receipt_code TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS ad_support_logs (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      author_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      book_id INTEGER DEFAULT NULL,
      ad_campaign_title TEXT NOT NULL,
      estimated_author_credit_rub REAL NOT NULL DEFAULT 2.5,
      watched_date TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS ai_jobs (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
      chapter_id INTEGER DEFAULT NULL,
      job_type TEXT NOT NULL,
      style TEXT DEFAULT 'Аниме',
      status TEXT NOT NULL DEFAULT 'completed',
      progress_pct INTEGER NOT NULL DEFAULT 100,
      estimated_cost_credits INTEGER NOT NULL DEFAULT 10,
      result_json JSONB DEFAULT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS moderation_reports (
      id SERIAL PRIMARY KEY,
      reporter_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      target_type TEXT NOT NULL,
      target_id INTEGER NOT NULL,
      reason TEXT NOT NULL,
      details TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
}
