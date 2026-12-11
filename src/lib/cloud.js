// "Cloud" adapters. The app talks to one interface:
//
//   health()            -> { ok, kind, epoch }
//   push(ops)           -> { accepted, epoch }        (idempotent by op id)
//   pull(cursor, epoch) -> { ops, cursor, epoch, reset }
//   reset(seedOps)      -> { epoch }
//   subscribe(fn)       -> unsubscribe                (instant change hint)
//
// 1. LocalCloud: a shared demo store in this browser (localStorage), so a
//    patient tab and a clinic tab on one computer talk to each other with no
//    server at all. This is what keeps the demo working anywhere.
// 2. HttpCloud: the optional FastAPI + SQLite server in /server. Use it to
//    sync real devices (phone + laptop) over a network.

const KEY = 'careflow.cloud.v1';

const uid = () => (globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`);

export class LocalCloud {
  constructor() {
    this.kind = 'demo-cloud';
    this.listeners = new Set();
    this.channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('careflow-cloud') : null;
    if (this.channel) this.channel.onmessage = () => this.listeners.forEach((fn) => fn());
    if (typeof window !== 'undefined') {
      window.addEventListener('storage', (e) => { if (e.key === KEY) this.listeners.forEach((fn) => fn()); });
    }
  }

  _read() {
    try { return JSON.parse(localStorage.getItem(KEY)) || { epoch: null, seq: 0, ops: [] }; } catch { return { epoch: null, seq: 0, ops: [] }; }
  }

  _write(data) {
    localStorage.setItem(KEY, JSON.stringify(data));
    this.channel?.postMessage('changed');
  }

  async health() { const d = this._read(); return { ok: true, kind: this.kind, epoch: d.epoch, empty: d.ops.length === 0 }; }

  async push(ops) {
    const d = this._read();
    if (!d.epoch) d.epoch = uid();
    const have = new Set(d.ops.map((o) => o.id));
    let accepted = 0;
    for (const op of ops) {
      if (have.has(op.id)) continue;
      d.seq += 1;
      const { synced, ...clean } = op;
      d.ops.push({ ...clean, seq: d.seq });
      accepted += 1;
    }
    this._write(d);
    return { accepted, epoch: d.epoch };
  }

  async pull(cursor = 0, epoch = null) {
    const d = this._read();
    const reset = Boolean(epoch) && d.epoch !== epoch;
    const from = reset ? 0 : cursor;
    return { ops: d.ops.filter((o) => o.seq > from), cursor: d.seq, epoch: d.epoch, reset };
  }

  async reset(seedOps) {
    const d = { epoch: uid(), seq: 0, ops: [] };
    for (const op of seedOps) {
      d.seq += 1;
      const { synced, ...clean } = op;
      d.ops.push({ ...clean, seq: d.seq });
    }
    this._write(d);
    return { epoch: d.epoch };
  }

  subscribe(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
}

export class HttpCloud {
  constructor(base) { this.base = base.replace(/\/$/, ''); this.kind = 'server'; this.listeners = new Set(); }

  async _json(path, options, timeoutMs = 6000) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(this.base + path, {
        ...options, signal: ctrl.signal,
        headers: { 'Content-Type': 'application/json', ...(options?.headers || {}) },
      });
      if (!res.ok) throw new Error(`Server answered ${res.status}`);
      return await res.json();
    } finally { clearTimeout(timer); }
  }

  health() { return this._json('/api/health', undefined, 2500); }
  push(ops) { return this._json('/api/ops', { method: 'POST', body: JSON.stringify({ ops: ops.map(({ synced, ...o }) => o) }) }); }
  pull(cursor = 0, epoch = null) {
    const q = new URLSearchParams({ cursor: String(cursor) });
    if (epoch) q.set('epoch', epoch);
    return this._json(`/api/ops?${q}`);
  }
  reset(seedOps) { return this._json('/api/reset', { method: 'POST', body: JSON.stringify({ ops: seedOps.map(({ synced, ...o }) => o) }) }); }
  subscribe(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
}

// The shared demo cloud lives in this browser unless a CareFlow server is
// configured on purpose. This keeps the static demo free of failing network
// calls. Opt in with VITE_API_URL at build time, or open the app once with
// ?api=http://SERVER:8000 (remembered on this device; ?api=off clears it).
function configuredApi() {
  try {
    const q = new URLSearchParams(globalThis.location?.search || '').get('api');
    if (q === 'off') { localStorage.removeItem('careflow.api'); return ''; }
    if (q) { localStorage.setItem('careflow.api', q); return q; }
    const saved = localStorage.getItem('careflow.api');
    if (saved) return saved;
  } catch { /* ignore */ }
  return (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_URL) || '';
}

export async function chooseCloud() {
  const base = configuredApi();
  if (base) {
    try {
      const c = new HttpCloud(base === '/' ? '' : base);
      const h = await c.health();
      if (h && h.ok === true && h.service === 'careflow') return c;
    } catch { /* fall back to the demo cloud */ }
  }
  return new LocalCloud();
}
