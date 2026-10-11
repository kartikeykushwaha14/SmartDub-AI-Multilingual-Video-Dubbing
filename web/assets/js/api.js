// Thin client for the backend. Same-origin; the server serves this UI.
// If the server requires an API key (OMNIVOICE_API_KEY, non-local access), a 401
// opens the login dialog and the key is exchanged for an HttpOnly cookie session.

let authHandler = null;
export const onAuthRequired = (fn) => { authHandler = fn; };

export class ApiError extends Error {
  constructor(message, status, body) { super(message); this.status = status; this.body = body; }
}

function messageFrom(body, status) {
  const d = body && (body.detail ?? body.error ?? body.message);
  if (typeof d === 'string') return d;
  if (Array.isArray(d)) return d.map((x) => x.msg || JSON.stringify(x)).join('; ');
  if (d && typeof d === 'object') return d.message || d.detail || JSON.stringify(d);
  return `Request failed (${status})`;
}

const CSRF = { 'X-SmartDub-CSRF': '1' };

export async function request(path, opts = {}, retried = false) {
  const headers = { ...(opts.method && opts.method !== 'GET' ? CSRF : {}), ...(opts.headers || {}) };
  let body = opts.body;
  if (body && !(body instanceof FormData) && typeof body !== 'string') {
    body = JSON.stringify(body);
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(path, { ...opts, headers, body, credentials: 'same-origin' });
  if (res.status === 401 && authHandler && !retried) {
    if (await authHandler()) return request(path, opts, true);
  }
  return res;
}

export async function json(path, opts) {
  const res = await request(path, opts);
  let data = null;
  const text = await res.text();
  if (text) { try { data = JSON.parse(text); } catch { data = text; } }
  if (!res.ok) throw new ApiError(messageFrom(data, res.status), res.status, data);
  return data;
}

export async function login(key) {
  const res = await fetch('/api/auth/session', {
    method: 'POST', credentials: 'same-origin',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', ...CSRF },
    body: JSON.stringify({ transport: 'cookie' }),
  });
  return res.ok;
}

/**
 * Read a server-sent-event stream. `onEvent(evt)` returns true to finish.
 * Resolves when finished; rejects if the stream ends without a terminal event.
 */
export async function stream(path, onEvent, signal) {
  const res = await request(path, { signal });
  if (!res.ok) {
    let b = null; try { b = await res.json(); } catch { /* not json */ }
    throw new ApiError(messageFrom(b, res.status), res.status, b);
  }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '', name = '', data = [], finished = false;
  const flush = () => {
    if (!data.length) { name = ''; return false; }
    let obj; try { obj = JSON.parse(data.join('\n')); } catch { obj = null; }
    const evName = name; data = []; name = '';
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return false;
    return !!onEvent({ ...obj, type: evName || obj.type || 'message' });
  };
  try {
    while (!finished) {
      const { value, done } = await reader.read();
      buf += dec.decode(value || new Uint8Array(), { stream: !done });
      if (done && buf) buf += '\n\n';
      const lines = buf.split('\n'); buf = lines.pop();
      for (const raw of lines) {
        const line = raw.endsWith('\r') ? raw.slice(0, -1) : raw;
        if (!line) { if (flush()) { finished = true; break; } }
        else if (line.startsWith('event:')) name = line.slice(6).trim();
        else if (line.startsWith('data:')) data.push(line.slice(5).trimStart());
      }
      if (done) { if (!finished) finished = flush(); break; }
    }
  } finally { try { await reader.cancel(); } catch { /* closed */ } }
  if (!finished) throw new Error('The connection ended before the task finished. Please try again.');
}
