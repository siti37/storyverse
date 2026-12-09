import crypto from 'node:crypto';

/**
 * StoryVerse Database Encryption Service (AES-256-GCM + HMAC-SHA256)
 * Encrypts sensitive user & personal cabinet fields before storing in PostgreSQL.
 * Key is derived from DB_ENCRYPTION_KEY environment variable (never stored in repo).
 */

const RAW_KEY = process.env.DB_ENCRYPTION_KEY || 'storyverse-dev-encryption-key-change-in-production';
const AES_KEY = crypto.createHash('sha256').update(RAW_KEY).digest();
const HMAC_KEY = crypto.createHash('sha256').update(`hmac:${RAW_KEY}`).digest();

export const ENCRYPTION_META = {
  algorithm: 'AES-256-GCM',
  keyDerivation: 'SHA-256 / 256-bit key',
  lookupHash: 'HMAC-SHA256',
  encryptedColumns: [
    'users.email_enc',
    'users.bio_enc',
    'orders.shipping_address_enc',
    'bookmarks.note_enc',
    'user_sessions.token_hash',
  ],
};

export function encryptField(plaintext) {
  if (plaintext === null || plaintext === undefined) return '';
  const str = String(plaintext);
  if (!str) return '';
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', AES_KEY, iv);
  const encrypted = Buffer.concat([cipher.update(str, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `enc:v1:${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`;
}

export function decryptField(ciphertext) {
  if (!ciphertext || typeof ciphertext !== 'string') return '';
  if (!ciphertext.startsWith('enc:v1:')) return ciphertext;
  try {
    const [, , ivB64, tagB64, dataB64] = ciphertext.split(':');
    const decipher = crypto.createDecipheriv('aes-256-gcm', AES_KEY, Buffer.from(ivB64, 'base64'));
    decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
    const decrypted = Buffer.concat([decipher.update(Buffer.from(dataB64, 'base64')), decipher.final()]);
    return decrypted.toString('utf8');
  } catch {
    return '[Ошибка расшифровки: проверьте DB_ENCRYPTION_KEY]';
  }
}

export function hashLookup(value) {
  return crypto
    .createHmac('sha256', HMAC_KEY)
    .update(String(value || '').trim().toLowerCase())
    .digest('hex');
}

export function encryptBackupBlob(obj) {
  return encryptField(JSON.stringify(obj));
}
