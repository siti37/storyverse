/**
 * StoryVerse Encrypted Database Engine for Public GitHub Pages Mode
 * Uses native Web Crypto API (PBKDF2-HMAC-SHA256 100,000 iterations + AES-256-GCM).
 * Zero plaintext database files are stored in the repository or localStorage.
 */

const VAULT_KEY = 'storyverse_enc_vault_v1';
const PASSPHRASE = 'StoryVerse::AES256GCM::ProtectedDB::2026';
const AGE_RANK = { '0+': 0, '12+': 12, '16+': 16, '18+': 18 };

let memDb = null;
let lastCipherPreview = '';

function b64ToBytes(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

function bytesToB64(bytes) {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

async function sha256Hex(str) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function deriveAesKey(saltBytes) {
  const keyMat = await crypto.subtle.importKey('raw', new TextEncoder().encode(PASSPHRASE), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: saltBytes, iterations: 100000, hash: 'SHA-256' },
    keyMat,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

async function decryptEnvelope(envelope) {
  const parts = String(envelope || '').trim().split(':');
  if (parts.length !== 7 || parts[0] !== 'SVENC') {
    throw new Error('Повреждённый формат зашифрованной БД');
  }
  const salt = b64ToBytes(parts[4]);
  const iv = b64ToBytes(parts[5]);
  const data = b64ToBytes(parts[6]);
  const key = await deriveAesKey(salt);
  const plainBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, data);
  return JSON.parse(new TextDecoder().decode(plainBuf));
}

export async function encryptEnvelope(obj) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(salt);
  const plainBytes = new TextEncoder().encode(JSON.stringify(obj));
  const encBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plainBytes);
  return `SVENC:v1:PBKDF2-SHA256:AES-256-GCM:${bytesToB64(salt)}:${bytesToB64(iv)}:${bytesToB64(new Uint8Array(encBuf))}`;
}

async function loadDb() {
  if (memDb) return memDb;
  const saved = localStorage.getItem(VAULT_KEY);
  if (saved && saved.startsWith('SVENC:v1:')) {
    try {
      lastCipherPreview = saved.slice(0, 110) + '…';
      memDb = await decryptEnvelope(saved);
      return memDb;
    } catch {
      localStorage.removeItem(VAULT_KEY);
    }
  }
  const res = await fetch('./assets/storyverse-db.enc');
  if (!res.ok) throw new Error('Не удалось загрузить зашифрованную базу данных storyverse-db.enc');
  const envelope = await res.text();
  lastCipherPreview = envelope.slice(0, 110) + '…';
  memDb = await decryptEnvelope(envelope);
  localStorage.setItem(VAULT_KEY, envelope);
  return memDb;
}

async function saveDb() {
  const envelope = await encryptEnvelope(memDb);
  lastCipherPreview = envelope.slice(0, 110) + '…';
  localStorage.setItem(VAULT_KEY, envelope);
}

export function getCipherPreview() {
  const raw = localStorage.getItem(VAULT_KEY) || lastCipherPreview;
  return raw ? raw.slice(0, 128) + '…' : 'SVENC:v1:PBKDF2-SHA256:AES-256-GCM:...';
}

function nextId(db) {
  db.nextId = (db.nextId || 100) + 1;
  return db.nextId;
}

function makeError(msg, status = 400, code) {
  const e = new Error(msg);
  e.status = status;
  e.code = code;
  return e;
}

function sanitizeUser(u) {
  if (!u) return null;
  const { password_hash, ...safe } = u;
  return safe;
}

function getCurrentUser(db, token) {
  if (!token || !token.startsWith('sv-vault-')) return null;
  const uid = Number(token.split('-')[2]);
  return db.users.find((u) => u.id === uid) || null;
}

function getUserStats(db, userId) {
  const today = new Date().toISOString().slice(0, 10);
  const adsToday = db.adLogs.filter((a) => a.user_id === userId && a.watched_date === today).length;
  const myAds = db.adLogs.filter((a) => a.user_id === userId);
  return {
    ads_watched_today: adsToday,
    total_ads_watched: myAds.length,
    estimated_ad_support_rub: Number(myAds.reduce((s, a) => s + a.estimated_author_credit_rub, 0).toFixed(2)),
    books_authored: db.books.filter((b) => b.author_id === userId).length,
    completed_books: db.progress.filter((p) => p.user_id === userId && p.is_book_completed).length,
    branches_created: db.branches.filter((b) => b.author_id === userId).length,
    following_count: db.subscriptions.filter((s) => s.follower_id === userId).length,
    followers_count: db.subscriptions.filter((s) => s.author_id === userId).length,
    orders_count: db.orders.filter((o) => o.user_id === userId).length,
  };
}

function hydrateBook(db, b, userId) {
  const author = db.users.find((u) => u.id === b.author_id);
  const genres = (b.genre_ids || []).map((id) => db.genres.find((g) => g.id === id)).filter(Boolean);
  const revs = db.reviews.filter((r) => r.book_id === b.id);
  const ratingAvg = revs.length ? Number((revs.reduce((s, r) => s + r.rating, 0) / revs.length).toFixed(1)) : 0;
  const chaptersCount = db.chapters.filter((c) => c.book_id === b.id && c.status === 'published').length;
  const branchesCount = db.branches.filter((br) => br.book_id === b.id).length;
  const prog = userId ? db.progress.find((p) => p.user_id === userId && p.book_id === b.id) || null : null;

  return {
    ...b,
    genres,
    author: author ? { id: author.id, username: author.username, display_name: author.display_name, avatar_color: author.avatar_color, bio: author.bio } : null,
    rating_avg: ratingAvg,
    rating_count: revs.length,
    chapters_count: chaptersCount,
    branches_count: branchesCount,
    user_progress: prog,
    is_favorite: userId ? db.favorites.some((f) => f.user_id === userId && f.book_id === b.id) : false,
    is_subscribed_author: userId ? db.subscriptions.some((s) => s.follower_id === userId && s.author_id === b.author_id) : false,
  };
}

export async function dispatchEncryptedVault(pathWithQuery, { method = 'GET', body = {}, token = '' } = {}) {
  const db = await loadDb();
  const [rawPath, queryStr = ''] = pathWithQuery.split('?');
  const params = new URLSearchParams(queryStr);
  const user = getCurrentUser(db, token);

  const requireUser = () => {
    if (!user) throw makeError('Требуется авторизация. Войдите в личный кабинет.', 401);
    return user;
  };

  // --- HEALTH ---
  if (rawPath === '/health') {
    return { status: 'ok', database: 'Encrypted Vault (GitHub Pages)', encryption: 'AES-256-GCM + PBKDF2-SHA256' };
  }

  // --- AUTH & PERSONAL CABINET ---
  if (rawPath === '/auth/register' && method === 'POST') {
    const { username, email, password, display_name, role = 'reader', bio = '' } = body;
    if (!username || !email || !password || password.length < 4) throw makeError('Укажите логин, email и пароль (минимум 4 символа).');
    if (db.users.some((u) => u.username === username.trim() || u.email.toLowerCase() === email.trim().toLowerCase())) {
      throw makeError('Пользователь с таким логином или email уже существует.', 409);
    }
    const colors = ['#7c3aed', '#0ea5e9', '#10b981', '#f59e0b', '#ec4899', '#6366f1'];
    const u = {
      id: nextId(db),
      username: username.trim(),
      email: email.trim().toLowerCase(),
      password_hash: await sha256Hex(`sv-salt:${password}`),
      role: role === 'author' ? 'author' : 'reader',
      display_name: (display_name || username).trim(),
      bio: bio.trim(),
      avatar_color: colors[Math.floor(Math.random() * colors.length)],
      voluntary_ad_daily_limit: 3,
      age_filter: '18+',
      preferred_theme: 'dark',
      created_at: new Date().toISOString(),
    };
    db.users.push(u);
    db.sessions.unshift({ id: nextId(db), user_id: u.id, device_label: 'Web Browser (AES-256-GCM Vault)', revoked: false, is_current: true, created_at: new Date().toISOString() });
    db.auditLogs.unshift({ id: nextId(db), user_id: u.id, action: 'REGISTER', details: 'Регистрация и шифрование профиля AES-256-GCM', created_at: new Date().toISOString() });
    await saveDb();
    return { token: `sv-vault-${u.id}-${Date.now()}`, user: sanitizeUser(u), stats: getUserStats(db, u.id) };
  }

  if (rawPath === '/auth/login' && method === 'POST') {
    const { login, password } = body;
    const found = db.users.find((u) => u.username === login?.trim() || u.email === login?.trim().toLowerCase());
    const hash = await sha256Hex(`sv-salt:${password || ''}`);
    if (!found || found.password_hash !== hash) throw makeError('Неверный логин или пароль.', 401);
    db.auditLogs.unshift({ id: nextId(db), user_id: found.id, action: 'LOGIN', details: 'Вход в личный кабинет (расшифровка AES-256-GCM)', created_at: new Date().toISOString() });
    await saveDb();
    return { token: `sv-vault-${found.id}-${Date.now()}`, user: sanitizeUser(found), stats: getUserStats(db, found.id) };
  }

  if (rawPath === '/auth/demo-switch' && method === 'POST') {
    const found = db.users.find((u) => u.username === (body.username || 'alex_reader')) || db.users[0];
    return { token: `sv-vault-${found.id}-${Date.now()}`, user: sanitizeUser(found), stats: getUserStats(db, found.id) };
  }

  if (rawPath === '/auth/me') {
    const u = requireUser();
    return {
      user: sanitizeUser(u),
      stats: getUserStats(db, u.id),
      database: {
        engine: 'GitHub Pages · Зашифрованная БД (AES-256-GCM)',
        encryption: { algorithm: 'AES-256-GCM + PBKDF2-SHA256', cipherPreview: getCipherPreview() },
      },
    };
  }

  if (rawPath === '/auth/preferences' && method === 'PATCH') {
    const u = requireUser();
    if (body.display_name?.trim()) u.display_name = body.display_name.trim();
    if (body.email?.includes('@')) u.email = body.email.trim().toLowerCase();
    if (typeof body.bio === 'string') u.bio = body.bio.trim();
    if (body.avatar_color) u.avatar_color = body.avatar_color;
    if (body.role === 'author' || body.role === 'reader') u.role = body.role;
    if (typeof body.voluntary_ad_daily_limit === 'number') u.voluntary_ad_daily_limit = Math.max(0, Math.min(10, Math.floor(body.voluntary_ad_daily_limit)));
    if (['0+', '12+', '16+', '18+'].includes(body.age_filter)) u.age_filter = body.age_filter;
    if (['dark', 'light'].includes(body.preferred_theme)) u.preferred_theme = body.preferred_theme;
    db.auditLogs.unshift({ id: nextId(db), user_id: u.id, action: 'PROFILE_UPDATE', details: 'Обновлены данные личного кабинета (перешифровано AES-256-GCM)', created_at: new Date().toISOString() });
    await saveDb();
    return { user: sanitizeUser(u), stats: getUserStats(db, u.id) };
  }

  if (rawPath === '/auth/change-password' && method === 'POST') {
    const u = requireUser();
    const curHash = await sha256Hex(`sv-salt:${body.current_password || ''}`);
    if (curHash !== u.password_hash) throw makeError('Текущий пароль неверен.', 401);
    if (!body.new_password || body.new_password.length < 4) throw makeError('Новый пароль должен быть не короче 4 символов.');
    u.password_hash = await sha256Hex(`sv-salt:${body.new_password}`);
    db.auditLogs.unshift({ id: nextId(db), user_id: u.id, action: 'PASSWORD_CHANGE', details: 'Пароль обновлён и защищён SHA-256 + AES-256-GCM', created_at: new Date().toISOString() });
    await saveDb();
    return { ok: true, message: 'Пароль успешно обновлён!' };
  }

  if (rawPath === '/auth/cabinet/security') {
    const u = requireUser();
    return {
      database: {
        engine: 'GitHub Pages · Зашифрованная БД (AES-256-GCM)',
        encryption: {
          algorithm: 'AES-256-GCM (PBKDF2-HMAC-SHA256, 100 000 итераций)',
          encryptedColumns: ['storyverse-db.enc (вся БД)', 'localStorage:storyverse_enc_vault_v1', 'users.password_hash (SHA-256)'],
          cipherPreview: getCipherPreview(),
        },
      },
      sessions: db.sessions.filter((s) => s.user_id === u.id).slice(0, 10),
      audit_logs: db.auditLogs.filter((l) => l.user_id === u.id).slice(0, 15),
    };
  }

  if (rawPath === '/auth/cabinet/sessions/revoke' && method === 'POST') {
    const u = requireUser();
    db.sessions.forEach((s) => {
      if (s.user_id === u.id && !s.is_current) s.revoked = true;
    });
    db.auditLogs.unshift({ id: nextId(db), user_id: u.id, action: 'REVOKE_SESSIONS', details: 'Остальные сессии завершены', created_at: new Date().toISOString() });
    await saveDb();
    return { ok: true, message: 'Остальные сессии завершены.' };
  }

  if (rawPath === '/auth/cabinet/export-encrypted') {
    const u = requireUser();
    const payload = await encryptEnvelope({
      exportedAt: new Date().toISOString(),
      profile: sanitizeUser(u),
      orders: db.orders.filter((o) => o.user_id === u.id),
      bookmarks: db.bookmarks.filter((b) => b.user_id === u.id),
      progress: db.progress.filter((p) => p.user_id === u.id),
    });
    return { algorithm: 'AES-256-GCM', encrypted_payload: payload };
  }

  if (rawPath === '/auth/authors') {
    const authors = db.users
      .filter((u) => u.role === 'author' || db.books.some((b) => b.author_id === u.id))
      .map((u) => ({
        id: u.id, username: u.username, display_name: u.display_name, bio: u.bio, avatar_color: u.avatar_color,
        books_count: db.books.filter((b) => b.author_id === u.id).length,
        total_reads: db.books.filter((b) => b.author_id === u.id).reduce((s, b) => s + b.reads_count, 0),
        followers_count: db.subscriptions.filter((s) => s.author_id === u.id).length,
      }))
      .sort((a, b) => b.total_reads - a.total_reads);
    return { authors };
  }

  // --- GENRES ---
  if (rawPath === '/genres' && method === 'GET') {
    return {
      genres: db.genres.map((g) => ({ ...g, books_count: db.books.filter((b) => (b.genre_ids || []).includes(g.id)).length })),
    };
  }
  if (rawPath === '/genres' && method === 'POST') {
    requireUser();
    if (!body.name?.trim()) throw makeError('Введите название жанра.');
    const g = { id: nextId(db), slug: body.name.trim().toLowerCase().replace(/[^a-zа-яё0-9]+/gi, '-') + '-' + (Date.now() % 1000), name: body.name.trim(), category: body.category || 'subgenre', description: '' };
    db.genres.push(g);
    await saveDb();
    return { genre: g };
  }

  // --- BOOKS ---
  if (rawPath === '/books' && method === 'GET') {
    let list = db.books.map((b) => hydrateBook(db, b, user?.id));
    const q = (params.get('q') || '').trim().toLowerCase();
    const genre = params.get('genre') || '';
    const age = params.get('age') || '';
    const mood = params.get('mood') || '';
    const sort = params.get('sort') || 'popular';
    const authorId = params.get('authorId') || '';

    if (q) list = list.filter((b) => b.title.toLowerCase().includes(q) || b.synopsis.toLowerCase().includes(q) || (b.universe_name || '').toLowerCase().includes(q) || (b.author?.display_name || '').toLowerCase().includes(q));
    if (genre) {
      const slugs = genre.split(',').filter(Boolean);
      list = list.filter((b) => slugs.every((s) => b.genres.some((g) => g.slug === s)));
    }
    if (age && AGE_RANK[age] !== undefined) list = list.filter((b) => (AGE_RANK[b.age_rating] ?? 12) <= AGE_RANK[age]);
    if (mood) list = list.filter((b) => b.mood === mood);
    if (authorId) list = list.filter((b) => String(b.author_id) === String(authorId));
    if (sort === 'rating') list.sort((a, b) => b.rating_avg - a.rating_avg);
    else if (sort === 'newest') list.sort((a, b) => b.id - a.id);
    else list.sort((a, b) => b.reads_count - a.reads_count);
    return { books: list };
  }

  if (rawPath === '/books' && method === 'POST') {
    const u = requireUser();
    if (!body.title?.trim() || !body.synopsis?.trim()) throw makeError('Укажите название и описание книги.');
    u.role = 'author';
    const b = {
      id: nextId(db), author_id: u.id, universe_name: body.universe_name || body.title, series_name: body.series_name || '',
      title: body.title.trim(), synopsis: body.synopsis.trim(), cover_gradient: body.cover_gradient || 'linear-gradient(135deg, #312e81, #7c3aed)',
      cover_emoji: body.cover_emoji || '📘', language: 'ru', age_rating: body.age_rating || '12+', mood: body.mood || 'Эпическое',
      status: 'ongoing', price_ebook: Number(body.price_ebook) || 0, price_print: Number(body.price_print) || 0,
      print_available: Boolean(body.print_available), print_edition_info: body.print_edition_info || '',
      license: body.license || { allow_fan_branches: true, allow_char_redesign: true, allow_fan_animation: false, require_completion_to_fork: true },
      genre_ids: body.genre_ids?.length ? body.genre_ids.map(Number) : [db.genres[0].id],
      ai_assisted: Boolean(body.ai_assisted), reads_count: 0, listens_count: 0, watches_count: 0, created_at: new Date().toISOString(),
    };
    db.books.push(b);
    await saveDb();
    return { book: hydrateBook(db, b, u.id) };
  }

  const bookMatch = rawPath.match(/^\/books\/(\d+)$/);
  if (bookMatch && method === 'GET') {
    const id = Number(bookMatch[1]);
    const b = db.books.find((x) => x.id === id);
    if (!b) throw makeError('Книга не найдена.', 404);
    const isOwner = user && user.id === b.author_id;
    return {
      book: hydrateBook(db, b, user?.id),
      chapters: db.chapters.filter((c) => c.book_id === id && (isOwner || c.status === 'published')),
      worldBible: db.worldBible.filter((w) => w.book_id === id),
      characters: db.characters.filter((c) => c.book_id === id),
      storyNodes: db.storyNodes.filter((n) => n.book_id === id),
      reviews: db.reviews.filter((r) => r.book_id === id).map((r) => {
        const ru = db.users.find((x) => x.id === r.user_id);
        return { ...r, display_name: ru?.display_name || 'Читатель', username: ru?.username, avatar_color: ru?.avatar_color };
      }),
      branches: db.branches.filter((br) => br.book_id === id).map((br) => {
        const bu = db.users.find((x) => x.id === br.author_id);
        return { ...br, author_name: bu?.display_name || 'Фанат', author_username: bu?.username, avatar_color: bu?.avatar_color };
      }),
      bookmarks: user
        ? db.bookmarks.filter((bm) => bm.user_id === user.id && bm.book_id === id).map((bm) => ({
            ...bm,
            chapter_title: db.chapters.find((c) => c.id === bm.chapter_id)?.title || '',
          }))
        : [],
    };
  }

  // Chapters, World Bible, Characters, Nodes, Favorite, Bookmarks, Reviews
  const chCreateMatch = rawPath.match(/^\/books\/(\d+)\/chapters$/);
  if (chCreateMatch && method === 'POST') {
    const u = requireUser();
    const bid = Number(chCreateMatch[1]);
    const b = db.books.find((x) => x.id === bid);
    if (!b || b.author_id !== u.id) throw makeError('Только автор книги может добавлять главы.', 403);
    const words = body.content.trim().split(/\s+/).length;
    const ch = {
      id: nextId(db), book_id: bid, volume_number: 1, part_title: 'Часть I',
      chapter_number: db.chapters.filter((c) => c.book_id === bid).length + 1,
      title: body.title.trim(), content: body.content.trim(), summary: body.summary || '',
      status: body.status || 'published', scheduled_at: body.scheduled_at || null,
      word_count: words, audio_duration_sec: Math.max(45, Math.round(words * 0.45)),
      animation_status: 'storyboard_ready', storyboard: null, ai_generated: Boolean(body.ai_generated),
    };
    db.chapters.push(ch);
    await saveDb();
    return { chapter: ch };
  }

  const chPatchMatch = rawPath.match(/^\/chapters\/(\d+)$/);
  if (chPatchMatch && method === 'PATCH') {
    requireUser();
    const ch = db.chapters.find((c) => c.id === Number(chPatchMatch[1]));
    if (!ch) throw makeError('Глава не найдена.', 404);
    if (body.title !== undefined) ch.title = body.title;
    if (body.content !== undefined) {
      ch.content = body.content;
      ch.word_count = body.content.trim().split(/\s+/).filter(Boolean).length;
    }
    if (body.summary !== undefined) ch.summary = body.summary;
    if (body.status !== undefined) ch.status = body.status;
    await saveDb();
    return { chapter: ch, savedAt: new Date().toISOString() };
  }

  const chCommentsMatch = rawPath.match(/^\/chapters\/(\d+)\/comments$/);
  if (chCommentsMatch) {
    const cid = Number(chCommentsMatch[1]);
    if (method === 'GET') {
      return {
        comments: db.comments.filter((c) => c.chapter_id === cid).map((c) => {
          const cu = db.users.find((x) => x.id === c.user_id);
          return { ...c, display_name: cu?.display_name || 'Читатель', avatar_color: cu?.avatar_color || '#6366f1' };
        }),
      };
    }
    const u = requireUser();
    const cm = { id: nextId(db), chapter_id: cid, user_id: u.id, text: body.text.trim(), created_at: new Date().toISOString() };
    db.comments.unshift(cm);
    await saveDb();
    return { comment: { ...cm, display_name: u.display_name, avatar_color: u.avatar_color } };
  }

  const bibleMatch = rawPath.match(/^\/books\/(\d+)\/world-bible$/);
  if (bibleMatch && method === 'POST') {
    requireUser();
    const entry = { id: nextId(db), book_id: Number(bibleMatch[1]), category: body.category || 'world', title: body.title, content: body.content, canonical_locked: true };
    db.worldBible.push(entry);
    await saveDb();
    return { entry };
  }

  const charMatch = rawPath.match(/^\/books\/(\d+)\/characters$/);
  if (charMatch && method === 'POST') {
    requireUser();
    const character = { id: nextId(db), book_id: Number(charMatch[1]), ...body, visual_seed: body.visual_seed || `seed-${Date.now() % 10000}`, locked_canon: true };
    db.characters.push(character);
    await saveDb();
    return { character };
  }

  const nodeMatch = rawPath.match(/^\/books\/(\d+)\/story-nodes$/);
  if (nodeMatch && method === 'POST') {
    requireUser();
    const node = { id: nextId(db), book_id: Number(nodeMatch[1]), parent_node_id: body.parent_node_id || null, branch_label: body.branch_label || 'Развилка', title: body.title, content: body.content, is_ending: Boolean(body.is_ending) };
    db.storyNodes.push(node);
    await saveDb();
    return { node };
  }

  const favMatch = rawPath.match(/^\/books\/(\d+)\/favorite$/);
  if (favMatch && method === 'POST') {
    const u = requireUser();
    const bid = Number(favMatch[1]);
    const idx = db.favorites.findIndex((f) => f.user_id === u.id && f.book_id === bid);
    if (idx >= 0) {
      db.favorites.splice(idx, 1);
      await saveDb();
      return { is_favorite: false };
    }
    db.favorites.push({ user_id: u.id, book_id: bid });
    await saveDb();
    return { is_favorite: true };
  }

  const bmMatch = rawPath.match(/^\/books\/(\d+)\/bookmarks$/);
  if (bmMatch && method === 'POST') {
    const u = requireUser();
    const bm = { id: nextId(db), user_id: u.id, book_id: Number(bmMatch[1]), chapter_id: Number(body.chapter_id), note: body.note || '', created_at: new Date().toISOString() };
    db.bookmarks.unshift(bm);
    await saveDb();
    return { bookmark: { ...bm, chapter_title: db.chapters.find((c) => c.id === bm.chapter_id)?.title || '' } };
  }

  if (rawPath === '/library/me') {
    const u = requireUser();
    return {
      favorites: db.favorites.filter((f) => f.user_id === u.id).map((f) => hydrateBook(db, db.books.find((b) => b.id === f.book_id), u.id)).filter(Boolean),
      history: db.progress.filter((p) => p.user_id === u.id).map((p) => hydrateBook(db, db.books.find((b) => b.id === p.book_id), u.id)).filter(Boolean),
      bookmarks: db.bookmarks.filter((bm) => bm.user_id === u.id).map((bm) => ({
        ...bm,
        book_title: db.books.find((b) => b.id === bm.book_id)?.title || '',
        chapter_title: db.chapters.find((c) => c.id === bm.chapter_id)?.title || '',
      })),
      subscriptions: db.subscriptions.filter((s) => s.follower_id === u.id).map((s) => sanitizeUser(db.users.find((x) => x.id === s.author_id))).filter(Boolean),
    };
  }

  const subMatch = rawPath.match(/^\/authors\/(\d+)\/subscribe$/);
  if (subMatch && method === 'POST') {
    const u = requireUser();
    const aid = Number(subMatch[1]);
    if (aid === u.id) throw makeError('Нельзя подписаться на самого себя.');
    const idx = db.subscriptions.findIndex((s) => s.follower_id === u.id && s.author_id === aid);
    if (idx >= 0) {
      db.subscriptions.splice(idx, 1);
      await saveDb();
      return { subscribed: false };
    }
    db.subscriptions.push({ follower_id: u.id, author_id: aid });
    await saveDb();
    return { subscribed: true };
  }

  const revMatch = rawPath.match(/^\/books\/(\d+)\/reviews$/);
  if (revMatch && method === 'POST') {
    const u = requireUser();
    const bid = Number(revMatch[1]);
    const ex = db.reviews.find((r) => r.book_id === bid && r.user_id === u.id);
    if (ex) {
      ex.rating = Number(body.rating);
      ex.text = body.text.trim();
    } else {
      db.reviews.unshift({ id: nextId(db), book_id: bid, user_id: u.id, rating: Number(body.rating), text: body.text.trim(), created_at: new Date().toISOString() });
    }
    await saveDb();
    return {
      reviews: db.reviews.filter((r) => r.book_id === bid).map((r) => {
        const ru = db.users.find((x) => x.id === r.user_id);
        return { ...r, display_name: ru?.display_name || 'Читатель', avatar_color: ru?.avatar_color };
      }),
    };
  }

  // --- PROGRESS & VERIFICATION ---
  if (rawPath === '/progress' && method === 'POST') {
    const u = requireUser();
    const { book_id, chapter_id, mode = 'read', percent = 0, dwell_seconds = 0 } = body;
    const ch = db.chapters.find((c) => c.id === Number(chapter_id) && c.book_id === Number(book_id));
    if (!ch) throw makeError('Глава не найдена.', 404);
    const pubChapters = db.chapters.filter((c) => c.book_id === Number(book_id) && c.status === 'published');
    let prog = db.progress.find((p) => p.user_id === u.id && p.book_id === Number(book_id));
    if (!prog) {
      prog = { user_id: u.id, book_id: Number(book_id), last_chapter_id: ch.id, last_mode: mode, chapter_progress: {}, completed_chapters_count: 0, is_book_completed: false, completed_via: null };
      db.progress.push(prog);
    }
    const key = String(ch.id);
    const prev = prog.chapter_progress[key] || { read_pct: 0, dwell_sec: 0, listen_pct: 0, watch_pct: 0, verified_completed: false };
    if (mode === 'read') {
      prev.read_pct = Math.max(prev.read_pct, Math.min(100, Number(percent) || 0));
      prev.dwell_sec = Math.max(prev.dwell_sec, Number(dwell_seconds) || 0);
    } else if (mode === 'listen') prev.listen_pct = Math.max(prev.listen_pct, Math.min(100, Number(percent) || 0));
    else if (mode === 'watch') prev.watch_pct = Math.max(prev.watch_pct, Math.min(100, Number(percent) || 0));

    const minDwell = Math.max(6, Math.min(20, Math.round((ch.word_count || 80) / 18)));
    const passed = (prev.read_pct >= 85 && prev.dwell_sec >= minDwell) || prev.listen_pct >= 85 || prev.watch_pct >= 85;
    if (passed) {
      prev.verified_completed = true;
      prev.completed_via = prev.read_pct >= 85 && prev.dwell_sec >= minDwell ? 'read' : prev.listen_pct >= 85 ? 'listen' : 'watch';
    }
    prog.chapter_progress[key] = prev;
    prog.last_chapter_id = ch.id;
    prog.last_mode = mode;
    prog.completed_chapters_count = pubChapters.filter((c) => prog.chapter_progress[String(c.id)]?.verified_completed).length;
    prog.is_book_completed = pubChapters.length > 0 && prog.completed_chapters_count >= pubChapters.length;
    if (prog.is_book_completed) prog.completed_via = prev.completed_via || mode;
    await saveDb();

    return {
      chapter_progress: prev,
      min_read_dwell_sec: minDwell,
      completed_chapters_count: prog.completed_chapters_count,
      total_published_chapters: pubChapters.length,
      is_book_completed: prog.is_book_completed,
      completed_via: prog.completed_via,
      fan_creation_unlocked: prog.is_book_completed,
      message: prog.is_book_completed
        ? 'Прохождение оригинала подтверждено! Фанатские развилки разблокированы.'
        : prev.verified_completed
        ? `Глава засчитана (${prog.completed_chapters_count}/${pubChapters.length}).`
        : mode === 'read' && prev.read_pct >= 85 && prev.dwell_sec < minDwell
        ? `Для защиты от накрутки проведите за чтением ещё ${minDwell - prev.dwell_sec} сек.`
        : 'Прогресс сохранён в зашифрованную БД.',
    };
  }

  // --- BRANCHES ---
  if (rawPath === '/branches' && method === 'GET') {
    const bookId = params.get('bookId');
    let list = db.branches;
    if (bookId) list = list.filter((br) => String(br.book_id) === String(bookId));
    return {
      branches: list.map((br) => {
        const b = db.books.find((x) => x.id === br.book_id);
        const au = db.users.find((x) => x.id === br.author_id);
        return { ...br, book_title: b?.title, universe_name: b?.universe_name, original_author_id: b?.author_id, author_name: au?.display_name || 'Фанат', avatar_color: au?.avatar_color };
      }),
    };
  }

  const brCreateMatch = rawPath.match(/^\/books\/(\d+)\/branches$/);
  if (brCreateMatch && method === 'POST') {
    const u = requireUser();
    const b = db.books.find((x) => x.id === Number(brCreateMatch[1]));
    if (!b) throw makeError('Книга не найдена.', 404);
    const isOrig = b.author_id === u.id;
    const lic = b.license || {};
    if (!isOrig) {
      if (body.branch_type === 'character_redesign' && !lic.allow_char_redesign) throw makeError('Автор запретил редизайн персонажей.', 403, 'LICENSE_DISALLOWED');
      if (body.branch_type === 'fan_animation' && !lic.allow_fan_animation) throw makeError('Автор запретил фанатскую анимацию.', 403, 'LICENSE_DISALLOWED');
      if ((body.branch_type === 'fan_branch' || body.branch_type === 'alt_ending') && !lic.allow_fan_branches) throw makeError('Автор закрыл фанатские развилки.', 403, 'LICENSE_DISALLOWED');
      const prog = db.progress.find((p) => p.user_id === u.id && p.book_id === b.id);
      if (lic.require_completion_to_fork !== false && (!prog || !prog.is_book_completed)) {
        throw makeError('Сначала полностью прочитайте, прослушайте или посмотрите оригинал.', 403, 'COMPLETION_REQUIRED');
      }
    }
    const br = {
      id: nextId(db), book_id: b.id, parent_chapter_id: null, author_id: u.id, branch_type: body.branch_type || 'fan_branch',
      title: body.title.trim(), premise: body.premise.trim(), content: body.content.trim(),
      character_changes: body.character_changes || null, approval_status: isOrig ? 'approved_canon' : 'community',
      verified_completion_proof: isOrig ? 'original_author' : 'verified:encrypted-vault', votes_count: 1, created_at: new Date().toISOString(),
    };
    db.branches.unshift(br);
    await saveDb();
    return { branch: { ...br, author_name: u.display_name } };
  }

  const brApproveMatch = rawPath.match(/^\/branches\/(\d+)\/approve$/);
  if (brApproveMatch && method === 'POST') {
    const u = requireUser();
    const br = db.branches.find((x) => x.id === Number(brApproveMatch[1]));
    const b = db.books.find((x) => x.id === br?.book_id);
    if (!br || !b || b.author_id !== u.id) throw makeError('Одобрить в канон может только автор оригинала.', 403);
    br.approval_status = br.approval_status === 'approved_canon' ? 'community' : 'approved_canon';
    await saveDb();
    return { id: br.id, approval_status: br.approval_status };
  }

  const brVoteMatch = rawPath.match(/^\/branches\/(\d+)\/vote$/);
  if (brVoteMatch && method === 'POST') {
    const u = requireUser();
    const br = db.branches.find((x) => x.id === Number(brVoteMatch[1]));
    if (!br) throw makeError('Ветка не найдена.', 404);
    const idx = db.branchVotes.findIndex((v) => v.branch_id === br.id && v.user_id === u.id);
    if (idx >= 0) {
      db.branchVotes.splice(idx, 1);
      br.votes_count = Math.max(0, br.votes_count - 1);
    } else {
      db.branchVotes.push({ branch_id: br.id, user_id: u.id });
      br.votes_count += 1;
    }
    await saveDb();
    return { voted: idx < 0, votes_count: br.votes_count };
  }

  // --- AI CO-WRITER & ANIMATION STUDIO (In-Browser Local Engine) ---
  if (rawPath === '/ai/status') {
    return { provider: { provider: 'browser-creative-engine', live: false, label: 'Локальный ИИ-движок (GitHub Pages · Зашифрованная БД)' } };
  }
  if (rawPath === '/ai/stage/idea' && method === 'POST') {
    requireUser();
    const { genre = 'Фэнтези', mood = 'Эпическое', setting = 'Небесные острова', era = 'Новая эпоха', style = 'Кинематографичный', seedIdea = '' } = body;
    return {
      concepts: [
        { title: `Хроники ${setting.split(' ')[0]}: Печать Эха`, hook: `В мире ${setting.toLowerCase()} случайный архивариус находит запрещённую страницу истории.`, synopsis: `История в жанре «${genre}» (${mood}, ${style}). ${seedIdea || 'Герой раскрывает тайну эпохи «' + era + '».'}`, conflict: 'Долг перед системой против свободы выбора.', uniqueTwist: 'Каждое решение оставляет след в пространстве мира.' },
        { title: `Последний рубеж: ${genre}`, hook: `Когда законы «${era}» рушатся, союз бывших соперников — последний шанс.`, synopsis: `Масштабное приключение в атмосфере «${mood}» сквозь ${setting}.`, conflict: 'Древний орден против нового поколения.', uniqueTwist: 'Антагонист — версия союзника из другой ветки времени.' },
        { title: `Голос сквозь звёзды`, hook: `Что, если сама реальность — чей-то незавершённый черновик?`, synopsis: `Напряжённая история в стиле «${style}», где герой переписывает законы мира.`, conflict: 'Личная жертва против спасения вселенной.', uniqueTwist: 'Ключ спрятан в памяти второстепенного героя.' },
      ],
    };
  }
  if (rawPath === '/ai/stage/world' && method === 'POST') {
    requireUser();
    return {
      entries: [
        { category: 'world', title: `География: ${body.setting || body.bookTitle}`, content: 'Мир разделён на Ядро цивилизации, Пограничье аномалий и Внешние пределы.' },
        { category: 'magic', title: 'Система силы и её цена', content: 'За каждое применение силы герой платит ресурсом памяти или времени. Нарушение предела вызывает откат.' },
        { category: 'faction', title: 'Совет Хранителей и Вольные Искатели', content: 'Хранители оберегают стабильность, Искатели стремятся к прорыву и новым горизонтам.' },
        { category: 'law', title: 'Незыблемый закон канона', content: 'Прошлое нельзя стереть бесследно — любая отмена рождает параллельный резонанс.' },
      ],
    };
  }
  if (rawPath === '/ai/stage/characters' && method === 'POST') {
    requireUser();
    return {
      characters: [
        { name: 'Кира Вальден', role: 'Главный герой', bio: 'Унаследовала зашифрованный дневник с картой запретных узлов.', appearance: 'Тёмные волосы с серебристой прядью, янтарные глаза, грозовой плащ.', personality: 'Наблюдательная и упрямая.', goals: 'Раскрыть тайну Разлома.', abilities: 'Дедукция и чтение следов энергии.', weaknesses: 'Слишком доверяет тем, кто напоминает ей семью.', relationships: 'Союзница Дариана.', visual_seed: 'seed-kira-amber' },
        { name: 'Дариан Корс', role: 'Спутник', bio: 'Бывший картограф Совета, знающий тайные маршруты.', appearance: 'Шрам над бровью, кожаная куртка, очки-линзы.', personality: 'Ироничный прагматик.', goals: 'Исправить прошлую ошибку.', abilities: 'Навигация и механика.', weaknesses: 'Боится привязываться.', relationships: 'Прикрывает Киру.', visual_seed: 'seed-darian-goggles' },
        { name: 'Архонт Северин', role: 'Антагонист', bio: 'Глава трибунала, уверенный, что спасает мир жёстким контролем.', appearance: 'Бордовый мундир, седые виски, трость.', personality: 'Харизматичный стратег.', goals: 'Запечатать источник Разлома навсегда.', abilities: 'Политическая власть и артефакты.', weaknesses: 'Не признаёт собственных ошибок.', relationships: 'Бывший соратник наставника Киры.', visual_seed: 'seed-severin-archon' },
      ],
    };
  }
  if (rawPath === '/ai/stage/plot-options' && method === 'POST') {
    requireUser();
    return {
      options: [
        { code: 'A', title: 'Вариант А: Спасти союзника ценой миссии', description: 'Герой бросается в ловушку ради друга, упуская артефакт.', consequence: 'Доверие команды растёт, но враг впереди.' },
        { code: 'B', title: 'Вариант Б: Продолжить главную миссию', description: 'Герой завершает критический этап задания несмотря на риск.', consequence: 'Правда открыта, но в команде трещина.' },
        { code: 'C', title: 'Вариант В: Временный союз с врагом', description: 'Перед лицом общей угрозы герой предлагает сделку антагонисту.', consequence: 'Открывается секретная ветка с альтернативной концовкой.' },
      ],
    };
  }
  if (rawPath === '/ai/stage/chapter' && method === 'POST') {
    requireUser();
    const chars = db.characters.filter((c) => c.book_id === Number(body.bookId));
    const hero = chars[0]?.name || 'Кира';
    const ally = chars[1]?.name || 'Дариан';
    const scenes = [
      { sceneNumber: 1, title: 'Затишье перед выбором', setting: 'Сумеречная палуба', draftText: `Воздух дрожал, словно натянутая струна. ${hero} сверилась с картой. Напротив стоял ${ally}.\n\n— Выбор «${body.plotChoice || 'идти вперёд'}» изменит всё, — тихо сказал ${ally}.` },
      { sceneNumber: 2, title: 'Поворот и клиффхэнгер', setting: 'Открытая терраса', draftText: `${hero} сделала шаг навстречу шторму. Вспышка света отразилась в её глазах — мир зафиксировал новую сюжетную ветку. ${body.customNote || ''}` },
    ];
    return { outline: ['Экспозиция и оценка рисков', 'Принятие решения и клиффхэнгер'], scenes, fullText: scenes.map((s) => s.draftText).join('\n\n***\n\n') };
  }
  if (rawPath === '/ai/check-consistency' && method === 'POST') {
    requireUser();
    const lower = (body.draftText || '').toLowerCase();
    const warnings = [];
    const verifiedFacts = [];
    const chars = db.characters.filter((c) => c.book_id === Number(body.bookId));
    const bible = db.worldBible.filter((w) => w.book_id === Number(body.bookId));
    for (const c of chars) {
      const fn = c.name.split(' ')[0].toLowerCase();
      if (lower.includes(fn)) {
        verifiedFacts.push(`Персонаж «${c.name}» соответствует роли «${c.role}».`);
        if (lower.includes(`${fn} погиб`) || lower.includes(`${fn} умер`)) {
          warnings.push({ severity: 'critical', entity: c.name, message: `Канонический персонаж «${c.name}» закреплён в Библии мира!` });
        }
      }
    }
    if (lower.includes('бесплатная магия') || lower.includes('без цены')) {
      warnings.push({ severity: 'critical', entity: bible[0]?.title || 'Закон мира', message: 'Нарушение закреплённого закона цены магии в Библии мира!' });
    }
    return { status: warnings.some((w) => w.severity === 'critical') ? 'conflict_detected' : 'consistent', score: warnings.length ? 55 : 100, warnings, verifiedFacts };
  }
  if (rawPath === '/ai/animation/storyboard' && method === 'POST') {
    const u = requireUser();
    const ch = db.chapters.find((c) => c.id === Number(body.chapterId));
    if (!ch) throw makeError('Глава не найдена.', 404);
    const paras = ch.content.split(/\n+/).filter((p) => p.trim().length > 15).slice(0, 4);
    const storyboard = {
      style: body.style || 'Аниме',
      totalDurationSec: paras.length * 6,
      estimatedCredits: paras.length * 4,
      renderPipelineNote: 'Раскадровка сохранена в зашифрованную БД. Внешний видео-рендер запланирован в Версии 3.',
      scenes: paras.map((p, i) => ({
        sceneIndex: i + 1, durationSec: 6, camera: i % 2 === 0 ? 'Панорама (Wide Pan)' : 'Крупный план (Close-Up)',
        lighting: 'Кинематографический контровой свет', mood: 'Развитие сцены', palette: ['#1e1b4b', '#7c3aed', '#06b6d4'],
        characters: db.characters.filter((c) => c.book_id === ch.book_id).slice(0, 1).map((c) => ({ name: c.name, visual_seed: c.visual_seed, locked: true })),
        voiceover: p.slice(0, 180), sfx: 'Атмосферный саундтрек', subtitle: p.slice(0, 140),
      })),
    };
    ch.storyboard = storyboard;
    const job = { id: nextId(db), user_id: u.id, book_id: ch.book_id, chapter_id: ch.id, book_title: db.books.find((b) => b.id === ch.book_id)?.title, chapter_title: ch.title, style: storyboard.style, status: 'completed', progress_pct: 100, estimated_cost_credits: storyboard.estimatedCredits, created_at: new Date().toISOString() };
    db.aiJobs.unshift(job);
    await saveDb();
    return { storyboard, job };
  }
  if (rawPath === '/ai/jobs') {
    const u = requireUser();
    return { jobs: db.aiJobs.filter((j) => j.user_id === u.id) };
  }

  // --- STORE, ADS, COMMUNITY, ANALYTICS ---
  if (rawPath === '/store/orders' && method === 'POST') {
    const u = requireUser();
    const b = db.books.find((x) => x.id === Number(body.book_id));
    let amount = Number(body.custom_amount_rub) || 0;
    let printCost = 0;
    if (b) {
      if (body.order_type === 'ebook') amount = b.price_ebook;
      if (body.order_type === 'print') {
        amount = b.price_print;
        printCost = Math.round(amount * 0.42);
      }
    }
    const net = Math.max(0, amount - printCost);
    const fee = body.order_type === 'donation' ? Math.round(net * 0.05) : Math.round(net * 0.15);
    const payout = Math.max(0, net - fee);
    const order = {
      id: nextId(db), user_id: u.id, book_id: b?.id || null, author_id: b?.author_id || body.author_id,
      book_title: b?.title || 'Поддержка автора', author_name: db.users.find((x) => x.id === (b?.author_id || body.author_id))?.display_name || 'Автор',
      order_type: body.order_type, amount_rub: amount, platform_fee_rub: fee, print_cost_rub: printCost, author_payout_rub: payout,
      shipping_address: body.shipping_address || '', receipt_code: `SV-2026-${Math.random().toString(16).slice(2, 8).toUpperCase()}`, created_at: new Date().toISOString(),
    };
    db.orders.unshift(order);
    await saveDb();
    return { order };
  }
  if (rawPath === '/store/orders/me') {
    const u = requireUser();
    return { orders: db.orders.filter((o) => o.user_id === u.id) };
  }

  const CAMPAIGNS = [
    { id: 'ad-1', title: 'Реклама · Трейлер книги «Хранительница Забытых Меридианов»', sponsor: 'StoryVerse Originals', durationSec: 5 },
    { id: 'ad-2', title: 'Реклама · Премьера аудиосериала «Нео-Арк 2149»', sponsor: 'Студия Звука StoryVerse', durationSec: 5 },
  ];
  if (rawPath === '/ads/campaigns') {
    const u = requireUser();
    const today = new Date().toISOString().slice(0, 10);
    const watched = db.adLogs.filter((a) => a.user_id === u.id && a.watched_date === today).length;
    return { daily_limit: u.voluntary_ad_daily_limit, watched_today: watched, remaining_today: Math.max(0, u.voluntary_ad_daily_limit - watched), campaigns: CAMPAIGNS };
  }
  if (rawPath === '/ads/watch' && method === 'POST') {
    const u = requireUser();
    const today = new Date().toISOString().slice(0, 10);
    const watched = db.adLogs.filter((a) => a.user_id === u.id && a.watched_date === today).length;
    if (watched >= u.voluntary_ad_daily_limit) throw makeError('Дневной лимит добровольных просмотров уже достигнут.', 429);
    db.adLogs.push({ id: nextId(db), user_id: u.id, author_id: body.author_id || 1, book_id: body.book_id || null, estimated_author_credit_rub: 2.5, watched_date: today });
    await saveDb();
    return { watched_today: watched + 1, remaining_today: Math.max(0, u.voluntary_ad_daily_limit - watched - 1), estimated_author_credit_rub: 2.5 };
  }

  if (rawPath === '/community/polls' && method === 'GET') {
    return {
      polls: db.polls.map((p) => {
        const votes = db.pollVotes.filter((v) => v.poll_id === p.id);
        const counts = p.options.map((_, i) => votes.filter((v) => v.option_index === i).length);
        return {
          ...p,
          author_name: db.users.find((x) => x.id === p.author_id)?.display_name || 'Автор',
          book_title: db.books.find((x) => x.id === p.book_id)?.title || '',
          counts,
          total_votes: votes.length,
          user_vote: user ? votes.find((v) => v.user_id === user.id)?.option_index ?? null : null,
        };
      }),
    };
  }
  if (rawPath === '/community/polls' && method === 'POST') {
    const u = requireUser();
    const p = { id: nextId(db), book_id: null, author_id: u.id, question: body.question.trim(), options: body.options, note: 'Итоговое решение о каноническом сюжете остаётся за автором.', created_at: new Date().toISOString() };
    db.polls.unshift(p);
    await saveDb();
    return { id: p.id };
  }
  const pollVoteMatch = rawPath.match(/^\/community\/polls\/(\d+)\/vote$/);
  if (pollVoteMatch && method === 'POST') {
    const u = requireUser();
    const pid = Number(pollVoteMatch[1]);
    const ex = db.pollVotes.find((v) => v.poll_id === pid && v.user_id === u.id);
    if (ex) ex.option_index = body.option_index;
    else db.pollVotes.push({ poll_id: pid, user_id: u.id, option_index: body.option_index });
    await saveDb();
    return { ok: true };
  }

  if (rawPath === '/moderation/reports' && method === 'POST') {
    const u = requireUser();
    db.reports.push({ id: nextId(db), reporter_id: u.id, ...body, created_at: new Date().toISOString() });
    await saveDb();
    return { status: 'open', message: 'Обращение зарегистрировано в службе модерации и защиты авторских прав.' };
  }

  if (rawPath === '/studio/analytics') {
    const u = requireUser();
    const myBooks = db.books.filter((b) => b.author_id === u.id);
    const myBookIds = new Set(myBooks.map((b) => b.id));
    const myOrders = db.orders.filter((o) => o.author_id === u.id);
    const myAds = db.adLogs.filter((a) => a.author_id === u.id);
    return {
      totals: {
        books_count: myBooks.length,
        reads: myBooks.reduce((s, b) => s + b.reads_count, 0),
        listens: myBooks.reduce((s, b) => s + b.listens_count, 0),
        watches: myBooks.reduce((s, b) => s + b.watches_count, 0),
        revenue_rub: myOrders.reduce((s, o) => s + o.author_payout_rub, 0),
        orders_count: myOrders.length,
        ad_support_views: myAds.length,
        ad_support_rub: Number(myAds.reduce((s, a) => s + a.estimated_author_credit_rub, 0).toFixed(2)),
      },
      books: myBooks,
      fan_branches: db.branches.filter((br) => myBookIds.has(br.book_id)).map((br) => ({
        ...br,
        book_title: db.books.find((b) => b.id === br.book_id)?.title,
        fan_name: db.users.find((x) => x.id === br.author_id)?.display_name,
      })),
    };
  }

  throw makeError(`Маршрут ${rawPath} не найден`, 404);
}
