import { dispatchEncryptedVault } from './encryptedVault.js';

const BUILD_API_URL = typeof __STORYVERSE_API_URL__ !== 'undefined' ? __STORYVERSE_API_URL__ : '';

export function getCustomApiUrl() {
  return localStorage.getItem('storyverse_api_url') || BUILD_API_URL || '';
}

export function setCustomApiUrl(url) {
  const clean = String(url || '').trim().replace(/\/+$/, '');
  if (clean) localStorage.setItem('storyverse_api_url', clean);
  else localStorage.removeItem('storyverse_api_url');
}

export function isStaticEncryptedMode() {
  if (getCustomApiUrl()) return false;
  const host = window.location.hostname;
  if (host.endsWith('github.io')) return true;
  if (window.location.protocol === 'file:' || window.location.protocol === 'capacitor:') return true;
  if (window.Capacitor || window.storyverseDesktop?.isDesktop) return true;
  return localStorage.getItem('storyverse_force_vault') === '1';
}

export function getToken() {
  return localStorage.getItem('storyverse_token') || '';
}

export function setToken(token) {
  if (token) localStorage.setItem('storyverse_token', token);
  else localStorage.removeItem('storyverse_token');
}

export async function apiRequest(path, { method = 'GET', body, headers = {} } = {}) {
  const token = getToken();

  if (isStaticEncryptedMode()) {
    return dispatchEncryptedVault(path, { method, body, token });
  }

  const base = getCustomApiUrl() ? `${getCustomApiUrl()}/api` : '/api';
  try {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });

    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json') && !getCustomApiUrl()) {
      // Static host without backend — seamlessly activate AES-256-GCM Encrypted Vault
      localStorage.setItem('storyverse_force_vault', '1');
      return dispatchEncryptedVault(path, { method, body, token });
    }

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || `Ошибка запроса (${res.status})`);
      err.status = res.status;
      err.code = data.code;
      throw err;
    }
    return data;
  } catch (err) {
    if (err.status) throw err;
    if (!getCustomApiUrl()) {
      localStorage.setItem('storyverse_force_vault', '1');
      return dispatchEncryptedVault(path, { method, body, token });
    }
    throw new Error(`Не удалось подключиться к PostgreSQL API (${base}): ${err.message}`);
  }
}
