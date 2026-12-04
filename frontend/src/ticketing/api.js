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
