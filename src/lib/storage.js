// Device storage. IndexedDB first; localStorage fallback so the app still
// keeps data if IndexedDB is blocked (private windows, some old phones).

const DB_NAME = 'careflow';
const DB_VERSION = 1;

function openIDB() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('IndexedDB not available'));
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('ops')) db.createObjectStore('ops', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
    req.onblocked = () => reject(new Error('IndexedDB blocked'));
  });
}

function tx(db, store, mode, fn) {
  return new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const s = t.objectStore(store);
    let result;
    Promise.resolve(fn(s)).then((r) => { result = r; }, reject);
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error || new Error('Transaction aborted'));
  });
}

const reqP = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

function idbStorage(db) {
  return {
    mode: 'indexeddb',
    loadOps: () => tx(db, 'ops', 'readonly', (s) => reqP(s.getAll())),
    putOps: (ops) => tx(db, 'ops', 'readwrite', (s) => { ops.forEach((o) => s.put(o)); }),
    clearOps: () => tx(db, 'ops', 'readwrite', (s) => { s.clear(); }),
    getMeta: (k) => tx(db, 'meta', 'readonly', (s) => reqP(s.get(k))),
    setMeta: (k, v) => tx(db, 'meta', 'readwrite', (s) => { s.put(v, k); }),
  };
}

function lsStorage() {
  const OPS = 'careflow.ops.v1';
  const META = 'careflow.meta.v1';
  const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  return {
    mode: 'localstorage',
    loadOps: async () => read(OPS, []),
    putOps: async (ops) => {
      const map = new Map(read(OPS, []).map((o) => [o.id, o]));
      ops.forEach((o) => map.set(o.id, o));
      write(OPS, [...map.values()]);
    },
    clearOps: async () => write(OPS, []),
    getMeta: async (k) => read(META, {})[k],
    setMeta: async (k, v) => write(META, { ...read(META, {}), [k]: v }),
  };
}

function memoryStorage() {
  let ops = new Map(); const meta = {};
  return {
    mode: 'memory',
    loadOps: async () => [...ops.values()],
    putOps: async (list) => { list.forEach((o) => ops.set(o.id, o)); },
    clearOps: async () => { ops = new Map(); },
    getMeta: async (k) => meta[k],
    setMeta: async (k, v) => { meta[k] = v; },
  };
}

export async function openStorage() {
  try { return idbStorage(await openIDB()); } catch { /* fall through */ }
  try { localStorage.setItem('careflow.probe', '1'); localStorage.removeItem('careflow.probe'); return lsStorage(); } catch { /* fall through */ }
  return memoryStorage();
}
