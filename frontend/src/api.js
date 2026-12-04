const API_BASE = import.meta.env.VITE_API_BASE || 'http://localhost:8000';

export async function request(path, { method = 'GET', body, admin } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (admin) headers['X-Admin-Token'] = admin;
  const res = await fetch(`${API_BASE}${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = Array.isArray(data.detail) ? data.detail.map((d) => d.msg).join('; ') : data.detail;
    throw new Error(detail || res.statusText);
  }
  return data;
}

// The API stores times as naive UTC.
export const parseUtc = (s) => (s ? new Date(s.endsWith('Z') ? s : `${s}Z`) : null);

export const mwk = (n) => `MWK ${Number(n).toLocaleString('en-US')}`;

export const adminToken = () => sessionStorage.getItem('vyn-admin') || '';
export const admin = (path, opts = {}) => request(path, { ...opts, admin: adminToken() });

export function formatDate(s, opts = { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) {
  const d = s instanceof Date ? s : parseUtc(s);
  return d.toLocaleString('en-GB', opts);
}

// <input type="datetime-local"> works in local time; the API stores naive UTC.
export const utcToLocalInput = (s) => {
  if (!s) return '';
  const d = parseUtc(s);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
export const localInputToUtc = (v) => (v ? new Date(v).toISOString().slice(0, 19) : null);
