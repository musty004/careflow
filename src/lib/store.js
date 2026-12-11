// CareFlow local-first store.
//
// 1. Every change is an operation saved to this device FIRST (IndexedDB).
// 2. When connected, pending operations are pushed to the cloud and new
//    operations from other devices are pulled and merged.
// 3. State is always rebuilt from the full list of operations, so merging
//    after being offline is safe and the result is the same on every device.

import { buildState, compareOps } from './queue.js';
import { buildSeedOps } from './seed.js';

const OFFLINE_KEY = 'careflow.simulateOffline';
const POLL_MS = 3000;
const TICK_MS = 15000;

let counter = 0;
const rand = () => (globalThis.crypto?.randomUUID?.().slice(0, 8) || Math.random().toString(36).slice(2, 10));

export function makeOpId(ts, clientId) {
  counter += 1;
  return `${ts.toString(36).padStart(9, '0')}-${String(counter).padStart(4, '0')}-${clientId}`;
}

export function createStore({ storage, cloud, clock = Date.now, env = {} }) {
  const win = env.window ?? (typeof window !== 'undefined' ? window : null);
  const session = env.session ?? (typeof sessionStorage !== 'undefined' ? sessionStorage : null);

  const ops = new Map();
  const listeners = new Set();
  const eventListeners = new Set();
  let meta = { clientId: null, cursor: 0, epoch: null };
  let forcedOffline = false;
  let browserOnline = win?.navigator ? win.navigator.onLine : true;
  let serverReachable = true;
  let syncing = false;
  let lastSyncedAt = null;
  let lastPushCount = 0;
  let ready = false;
  let fatal = null;
  let timers = [];
  let stateCache = null;
  let stateVersion = -1;
  let opsVersion = 0;
  let snap = null;

  const isOnline = () => !forcedOffline && browserOnline && serverReachable;

  function offlineReason() {
    if (forcedOffline) return 'manual';
    if (!browserOnline) return 'browser';
    if (!serverReachable) return 'server';
    return null;
  }

  function appState() {
    if (stateVersion !== opsVersion) {
      stateCache = buildState([...ops.values()]);
      stateVersion = opsVersion;
    }
    return stateCache;
  }

  function buildSnapshot() {
    const pending = [...ops.values()].filter((o) => !o.synced);
    const pendingTickets = new Set(pending.map((o) => o.payload?.ticketId).filter(Boolean));
    return {
      ready, fatal,
      state: appState(),
      now: clock(),
      online: isOnline(),
      offlineReason: offlineReason(),
      syncing,
      pendingCount: pending.length,
      pendingOps: pending.sort(compareOps),
      pendingTickets,
      lastSyncedAt,
      lastPushCount,
      cloudKind: cloud?.kind || 'none',
      storageMode: storage?.mode || 'none',
      clientId: meta.clientId,
      opCount: ops.size,
    };
  }

  function emit() {
    snap = buildSnapshot();
    listeners.forEach((fn) => fn());
  }

  function event(e) { eventListeners.forEach((fn) => fn(e)); }

  async function persistMeta() {
    await storage.setMeta('meta', meta);
  }

  async function replaceLocal(remoteOps) {
    ops.clear();
    await storage.clearOps();
    const rows = remoteOps.map((o) => ({ ...o, synced: true }));
    rows.forEach((o) => ops.set(o.id, o));
    await storage.putOps(rows);
    opsVersion += 1;
  }

  async function mergeRemote(remoteOps) {
    const fresh = [];
    for (const o of remoteOps) {
      const mine = ops.get(o.id);
      if (mine) {
        if (!mine.synced) { ops.set(o.id, { ...mine, synced: true, seq: o.seq }); fresh.push(ops.get(o.id)); }
        continue;
      }
      const row = { ...o, synced: true };
      ops.set(o.id, row);
      fresh.push(row);
    }
    if (fresh.length) { await storage.putOps(fresh); opsVersion += 1; }
    return fresh.length;
  }

  async function pullOnce() {
    const res = await cloud.pull(meta.cursor, meta.epoch);
    if (res.reset) {
      const hadPending = [...ops.values()].some((o) => !o.synced);
      await replaceLocal(res.ops);
      meta = { ...meta, epoch: res.epoch, cursor: res.cursor };
      await persistMeta();
      event({ type: 'reset', droppedPending: hadPending });
      return { changed: true };
    }
    const before = appState().skipped.length;
    const n = await mergeRemote(res.ops);
    meta = { ...meta, epoch: res.epoch ?? meta.epoch, cursor: res.cursor ?? meta.cursor };
    await persistMeta();
    if (n) {
      const after = appState().skipped.length;
      if (after > before) event({ type: 'conflicts', count: after - before });
    }
    return { changed: n > 0 };
  }

  async function sync() {
    if (!ready || syncing || forcedOffline || !browserOnline) return;
    syncing = true; emit();
    try {
      await pullOnce();
      const pending = [...ops.values()].filter((o) => !o.synced).sort(compareOps);
      if (pending.length) {
        const res = await cloud.push(pending);
        for (const o of pending) ops.set(o.id, { ...o, synced: true });
        await storage.putOps(pending.map((o) => ({ ...o, synced: true })));
        meta = { ...meta, epoch: res.epoch ?? meta.epoch };
        opsVersion += 1;
        await pullOnce();
        lastPushCount = pending.length;
        lastSyncedAt = clock();
        event({ type: 'synced', count: pending.length });
      }
      serverReachable = true;
    } catch (err) {
      serverReachable = false;
    } finally {
      syncing = false; emit();
    }
  }

  async function init() {
    try {
      const wasOffline = session?.getItem(OFFLINE_KEY) === '1';
      forcedOffline = wasOffline;
      const saved = await storage.getMeta('meta');
      meta = { clientId: saved?.clientId || `d${rand()}`, cursor: saved?.cursor || 0, epoch: saved?.epoch || null };
      (await storage.loadOps()).forEach((o) => ops.set(o.id, o));
      opsVersion += 1;
      await persistMeta();

      // Is there already shared data? If neither side has any, seed the demo.
      let health = null;
      try { health = await cloud.health(); } catch { serverReachable = false; }
      if (health && health.ok) {
        const cloudEmpty = health.empty ?? ((await cloud.pull(0, null)).ops.length === 0);
        if (cloudEmpty && ops.size === 0 && !forcedOffline) {
          const seed = buildSeedOps(clock());
          const r = await cloud.reset(seed);
          meta = { ...meta, epoch: r.epoch, cursor: 0 };
          const full = await cloud.pull(0, null);
          await replaceLocal(full.ops);
          meta = { ...meta, epoch: full.epoch, cursor: full.cursor };
          await persistMeta();
        }
      } else if (ops.size === 0) {
        // No cloud at all on first run: seed on this device only.
        const seed = buildSeedOps(clock()).map((o) => ({ ...o, synced: false }));
        seed.forEach((o) => ops.set(o.id, o));
        await storage.putOps(seed);
        opsVersion += 1;
      }
    } catch (err) {
      fatal = err?.message || 'Could not open storage on this device.';
    }
    ready = true;
    emit();

    if (win) {
      win.addEventListener('online', () => { browserOnline = true; emit(); sync(); });
      win.addEventListener('offline', () => { browserOnline = false; emit(); });
    }
    cloud?.subscribe?.(() => { sync(); });
    timers.push(setInterval(() => { if (!forcedOffline && browserOnline) sync(); }, POLL_MS));
    timers.push(setInterval(emit, TICK_MS));
    sync();
  }

  async function dispatch(type, payload, extra = {}) {
    if (!ready) throw new Error('CareFlow is still loading');
    const ts = clock();
    const op = {
      id: makeOpId(ts, meta.clientId),
      ts, clientId: meta.clientId, type, payload: { ...payload, ...(extra.by ? { by: extra.by } : {}) },
      synced: false,
    };
    ops.set(op.id, op);
    opsVersion += 1;
    try {
      await storage.putOps([op]);
    } catch (err) {
      ops.delete(op.id); opsVersion += 1; emit();
      throw new Error('Could not save on this device. Your change was not recorded.');
    }
    emit();
    if (isOnline()) sync();
    return op;
  }

  function setSimulatedOffline(value) {
    forcedOffline = Boolean(value);
    try { session?.setItem(OFFLINE_KEY, forcedOffline ? '1' : '0'); } catch { /* ignore */ }
    emit();
    if (!forcedOffline) sync();
  }

  async function resetDemo() {
    forcedOffline = false;
    try { session?.setItem(OFFLINE_KEY, '0'); } catch { /* ignore */ }
    const seed = buildSeedOps(clock());
    try {
      const r = await cloud.reset(seed);
      const full = await cloud.pull(0, null);
      await replaceLocal(full.ops);
      meta = { ...meta, epoch: r.epoch ?? full.epoch, cursor: full.cursor };
      await persistMeta();
      serverReachable = true;
      emit();
      return { shared: true };
    } catch {
      // Cloud unreachable: reset this device only and say so.
      await replaceLocal(seed);
      meta = { ...meta, epoch: null, cursor: 0 };
      await persistMeta();
      serverReachable = false;
      emit();
      return { shared: false };
    }
  }

  function destroy() { timers.forEach(clearInterval); timers = []; }

  snap = buildSnapshot();
  return {
    init, dispatch, sync, resetDemo, setSimulatedOffline, destroy,
    getSnapshot: () => snap,
    subscribe: (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
    onEvent: (fn) => { eventListeners.add(fn); return () => eventListeners.delete(fn); },
    getClientId: () => meta.clientId,
  };
}

// ---------------------------------------------------------------------
// Gateway: how the SMS/USSD simulator reaches the system. A real telecom
// gateway talks to the server, not to the clinic's computer, so it keeps
// working while the clinic is offline. The simulator mirrors that.
// ---------------------------------------------------------------------
export function createGateway({ cloud, clock = Date.now }) {
  let ops = [];
  let state = buildState([]);
  let ok = true;
  const listeners = new Set();
  let timer = null;
  let clientId = `sms-${rand()}`;

  async function refresh() {
    try {
      const res = await cloud.pull(0, null);
      ops = res.ops;
      state = buildState(ops);
      ok = true;
    } catch { ok = false; }
    listeners.forEach((fn) => fn());
  }

  async function send(type, payload, by = 'Demo') {
    const ts = clock();
    const op = { id: makeOpId(ts, clientId), ts, clientId, type, payload: { ...payload, by } };
    await cloud.push([op]);
    await refresh();
    return op;
  }

  return {
    start() { refresh(); cloud.subscribe?.(refresh); timer = setInterval(refresh, 1500); },
    stop() { clearInterval(timer); },
    refresh, send,
    getState: () => state,
    isOk: () => ok,
    now: clock,
    subscribe: (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
  };
}
