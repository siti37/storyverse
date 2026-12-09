import crypto from 'node:crypto';
import { query, queryOne } from '../db/postgres.js';
import { decryptField, hashLookup } from './cryptoService.js';

const TOKEN_SECRET = process.env.STORYVERSE_SECRET || 'storyverse-mvp-local-secret-key-2026';

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password, storedHash) {
  const [salt, key] = String(storedHash || '').split(':');
  if (!salt || !key) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(key, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function signToken(payload) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(
    JSON.stringify({
      ...payload,
      jti: crypto.randomBytes(8).toString('hex'),
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 14,
    })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(`${header}.${body}`).digest('base64url');
  return `${header}.${body}.${sig}`;
}

export function verifyToken(token) {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, body, sig] = parts;
  const expected = crypto.createHmac('sha256', TOKEN_SECRET).update(`${header}.${body}`).digest('base64url');
  if (sig !== expected) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

export function sanitizeUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    email: decryptField(row.email_enc),
    role: row.role,
    display_name: row.display_name,
    bio: decryptField(row.bio_enc),
    avatar_color: row.avatar_color,
    voluntary_ad_daily_limit: row.voluntary_ad_daily_limit,
    age_filter: row.age_filter,
    preferred_theme: row.preferred_theme,
    created_at: row.created_at,
  };
}

export async function recordSession(userId, token, req) {
  const tokenHash = hashLookup(token);
  const ua = String(req?.headers?.['user-agent'] || 'Web Browser').slice(0, 80);
  const ipHash = hashLookup(req?.ip || 'local');
  await query(
    `INSERT INTO user_sessions (user_id, token_hash, device_label, ip_hash)
     VALUES ($1, $2, $3, $4) ON CONFLICT (token_hash) DO NOTHING`,
    [userId, tokenHash, ua, ipHash]
  );
}

export async function logAudit(userId, action, details = '') {
  await query('INSERT INTO user_audit_logs (user_id, action, details) VALUES ($1, $2, $3)', [userId, action, details]);
}

export async function getUserFromReq(req) {
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : null;
  const payload = verifyToken(token);
  if (!payload?.userId) return null;

  const tokenHash = hashLookup(token);
  const sess = await queryOne('SELECT revoked FROM user_sessions WHERE token_hash = $1', [tokenHash]);
  if (sess && sess.revoked) return null;

  const row = await queryOne('SELECT * FROM users WHERE id = $1', [payload.userId]);
  if (!row) return null;
  req.tokenHash = tokenHash;
  return sanitizeUser(row);
}

export async function optionalAuth(req, _res, next) {
  try {
    req.user = await getUserFromReq(req);
    next();
  } catch (err) {
    next(err);
  }
}

export async function requireAuth(req, res, next) {
  try {
    req.user = await getUserFromReq(req);
    if (!req.user) {
      return res.status(401).json({ error: 'Требуется авторизация. Войдите в личный кабинет или зарегистрируйтесь.' });
    }
    next();
  } catch (err) {
    next(err);
  }
}
