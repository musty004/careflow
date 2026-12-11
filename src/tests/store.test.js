import 'fake-indexeddb/auto';
import { describe, it, expect, afterEach } from 'vitest';
import { createStore } from '../lib/store.js';
import { openStorage } from '../lib/storage.js';
import { queueInfo } from '../lib/queue.js';

// A controllable in-memory cloud with the same interface as LocalCloud/HttpCloud.
class FakeCloud {
  constructor() { this.kind = 'fake'; this.d = { epoch: 'E1', seq: 0, ops: [] }; this.down = false; this.subs = new Set(); }
  guard() { if (this.down) throw new Error('network down'); }
  async health() { this.guard(); return { ok: true, kind: 'fake', epoch: this.d.epoch, empty: this.d.ops.length === 0 }; }
  async push(ops) {
    this.guard();
    const have = new Set(this.d.ops.map((o) => o.id));
    ops.forEach((o) => { if (!have.has(o.id)) { this.d.seq += 1; const { synced, ...c } = o; this.d.ops.push({ ...c, seq: this.d.seq }); } });
    return { accepted: ops.length, epoch: this.d.epoch };
  }
  async pull(cursor = 0, epoch = null) {
    this.guard();
    const reset = Boolean(epoch) && epoch !== this.d.epoch;
    return { ops: this.d.ops.filter((o) => o.seq > (reset ? 0 : cursor)), cursor: this.d.seq, epoch: this.d.epoch, reset };
  }
  async reset(seed) { this.guard(); this.d = { epoch: `E${Math.random()}`, seq: 0, ops: [] }; seed.forEach((o) => { this.d.seq += 1; const { synced, ...c } = o; this.d.ops.push({ ...c, seq: this.d.seq }); }); return { epoch: this.d.epoch }; }
  subscribe(fn) { this.subs.add(fn); return () => this.subs.delete(fn); }
}

const session = () => { const m = {}; return { getItem: (k) => m[k] ?? null, setItem: (k, v) => { m[k] = v; } }; };
const memStorage = () => {
  let ops = new Map(); const meta = {};
  return { mode: 'memory', loadOps: async () => [...ops.values()], putOps: async (l) => l.forEach((o) => ops.set(o.id, o)), clearOps: async () => { ops = new Map(); }, getMeta: async (k) => meta[k], setMeta: async (k, v) => { meta[k] = v; } };
};

const stores = [];
async function device(cloud, storage = memStorage(), clock = () => Date.now()) {
  const s = createStore({ storage, cloud, clock, env: { window: null, session: session() } });
  stores.push(s);
  await s.init();
  return s;
}
afterEach(() => { stores.splice(0).forEach((s) => s.destroy()); });

const join = (s, id, name = id, priority = 'standard') => s.dispatch('join', { ticketId: id, clinicId: 'sunrise', service: 'general', name, phone: '0800123456', priority, source: 'web' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

describe('offline-first store', () => {
  it('seeds the demo on first run and syncs to the cloud', async () => {
    const cloud = new FakeCloud();
    const a = await device(cloud);
    const snap = a.getSnapshot();
    expect(snap.ready).toBe(true);
    expect(Object.keys(snap.state.tickets).length).toBeGreaterThan(20);
    expect(snap.pendingCount).toBe(0);
    expect(cloud.d.ops.length).toBe(snap.opCount);
  });

  it('keeps working offline, marks changes as waiting to sync, then syncs', async () => {
    const cloud = new FakeCloud();
    const a = await device(cloud);
    const events = []; a.onEvent((e) => events.push(e));
    a.setSimulatedOffline(true);
    const before = cloud.d.ops.length;
    await join(a, 'offline-1', 'Lola', 'pregnant');
    const snap = a.getSnapshot();
    expect(snap.online).toBe(false);
    expect(snap.offlineReason).toBe('manual');
    expect(snap.pendingCount).toBe(1);
    expect(snap.pendingTickets.has('offline-1')).toBe(true);
    expect(snap.state.tickets['offline-1'].number).toMatch(/^G-/);
    expect(cloud.d.ops.length).toBe(before); // nothing leaked while offline
    a.setSimulatedOffline(false);
    await wait(60);
    expect(a.getSnapshot().pendingCount).toBe(0);
    expect(cloud.d.ops.length).toBe(before + 1);
    expect(events.find((e) => e.type === 'synced').count).toBe(1);
  });

  it('survives a refresh: pending changes are still on the device', async () => {
    const cloud = new FakeCloud();
    const storage = memStorage();
    const a = await device(cloud, storage);
    a.setSimulatedOffline(true);
    await join(a, 'persist-1', 'Zola');
    a.destroy();
    const b = createStore({ storage, cloud, env: { window: null, session: { getItem: () => '1', setItem() {} } } });
    stores.push(b);
    await b.init();
    expect(b.getSnapshot().state.tickets['persist-1']).toBeTruthy();
    expect(b.getSnapshot().pendingCount).toBe(1);
  });

  it('works with real IndexedDB storage too', async () => {
    const storage = await openStorage();
    expect(storage.mode).toBe('indexeddb');
    const a = await device(new FakeCloud(), storage);
    await join(a, 'idb-1', 'Ife');
    const stored = await storage.loadOps();
    expect(stored.some((o) => o.payload.ticketId === 'idb-1')).toBe(true);
  });

  it('two devices that both worked offline converge to identical state', async () => {
    const cloud = new FakeCloud();
    const a = await device(cloud);
    const b = await device(cloud);
    await wait(30);
    a.setSimulatedOffline(true); b.setSimulatedOffline(true);
    await join(a, 'a-1', 'Anan', 'elderly');
    await join(b, 'b-1', 'Bisi', 'urgent');
    const t = Object.values(a.getSnapshot().state.tickets).find((x) => x.clinicId === 'sunrise' && x.status === 'waiting');
    await a.dispatch('call', { ticketId: t.id }, { by: 'Nurse A' });
    await b.dispatch('call', { ticketId: t.id }, { by: 'Nurse B' }); // same patient called on both
    a.setSimulatedOffline(false); b.setSimulatedOffline(false);
    await wait(120); await a.sync(); await b.sync(); await wait(30);
    const sa = a.getSnapshot().state; const sb = b.getSnapshot().state;
    expect(Object.keys(sa.tickets).sort()).toEqual(Object.keys(sb.tickets).sort());
    expect(sa.tickets['a-1']).toBeTruthy(); expect(sa.tickets['b-1']).toBeTruthy();
    expect(JSON.stringify(sa.tickets)).toBe(JSON.stringify(sb.tickets));
    // The duplicate call was reported, not silently dropped.
    expect(sa.skipped.length).toBe(1);
    expect(sa.activity.some((x) => x.kind === 'conflict')).toBe(true);
  });

  it('treats an unreachable server as offline and recovers', async () => {
    const cloud = new FakeCloud();
    const a = await device(cloud);
    cloud.down = true;
    await join(a, 'down-1');
    await wait(40); // the join triggers its own sync attempt, which fails
    expect(a.getSnapshot().online).toBe(false);
    expect(a.getSnapshot().offlineReason).toBe('server');
    expect(a.getSnapshot().pendingCount).toBe(1);
    cloud.down = false;
    await a.sync();
    await wait(20);
    expect(a.getSnapshot().online).toBe(true);
    expect(a.getSnapshot().pendingCount).toBe(0);
  });

  it('never fakes success when the device cannot save', async () => {
    const storage = memStorage();
    const a = await device(new FakeCloud(), storage);
    storage.putOps = async () => { throw new Error('quota'); };
    const count = a.getSnapshot().opCount;
    await expect(join(a, 'fail-1')).rejects.toThrow(/not recorded/);
    expect(a.getSnapshot().opCount).toBe(count);
    expect(a.getSnapshot().state.tickets['fail-1']).toBeUndefined();
  });

  it('a demo reset on one device resets the other', async () => {
    const cloud = new FakeCloud();
    const a = await device(cloud); const b = await device(cloud);
    await join(a, 'gone-1'); await wait(50); await b.sync();
    expect(b.getSnapshot().state.tickets['gone-1']).toBeTruthy();
    await a.resetDemo(); await b.sync();
    expect(b.getSnapshot().state.tickets['gone-1']).toBeUndefined();
  });

  it('wait estimates update when staff on duty changes', async () => {
    const a = await device(new FakeCloud());
    const waiting = Object.values(a.getSnapshot().state.tickets).filter((t) => t.clinicId === 'sunrise' && t.service === 'general' && t.status === 'waiting');
    const last = waiting.sort((x, y) => x.arrivedAt - y.arrivedAt).at(-1);
    const now = a.getSnapshot().now;
    const before = queueInfo(a.getSnapshot().state, last.id, now).waitMin;
    await a.dispatch('staff', { clinicId: 'sunrise', service: 'general', count: 4 });
    const after = queueInfo(a.getSnapshot().state, last.id, now).waitMin;
    expect(after).toBeLessThan(before);
  });
});
