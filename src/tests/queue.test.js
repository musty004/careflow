import { describe, it, expect } from 'vitest';
import {
  buildState, nextToCall, queueInfo, listTickets, clinicStats, effectiveRank, formatWait,
  waitingTrend, compareOps,
} from '../lib/queue.js';
import { buildSeedOps } from '../lib/seed.js';

const MIN = 60000;
const T0 = new Date('2026-06-10T09:00:00').getTime();
let n = 0;
const join = (ts, ticketId, priority = 'standard', service = 'general', clinicId = 'sunrise') => ({
  id: `o${++n}`, ts, type: 'join', payload: { ticketId, clinicId, service, name: ticketId, phone: '0800000000', priority },
});
const act = (ts, type, ticketId, extra = {}) => ({ id: `o${++n}`, ts, type, payload: { ticketId, ...extra } });

describe('queue ordering', () => {
  it('orders by priority rank then arrival', () => {
    const ops = [
      join(T0, 'a', 'standard'),
      join(T0 + MIN, 'b', 'elderly'),
      join(T0 + 2 * MIN, 'c', 'pregnant'),
      join(T0 + 3 * MIN, 'd', 'urgent'),
      join(T0 + 4 * MIN, 'e', 'child'),
      join(T0 + 5 * MIN, 'f', 'disability'),
      join(T0 + 6 * MIN, 'g', 'standard'),
    ];
    const s = buildState(ops);
    const order = [];
    let cur = s;
    const now = T0 + 10 * MIN;
    for (let i = 0; i < 7; i++) {
      const next = nextToCall(cur, 'sunrise', 'general', now);
      order.push(next.id);
      cur.tickets[next.id].status = 'completed';
    }
    expect(order).toEqual(['d', 'c', 'e', 'b', 'f', 'a', 'g']);
  });

  it('assigns per-service ticket numbers', () => {
    const s = buildState([join(T0, 'a'), join(T0 + 1, 'b'), join(T0 + 2, 'p', 'standard', 'pharmacy')]);
    expect(s.tickets.a.number).toBe('G-001');
    expect(s.tickets.b.number).toBe('G-002');
    expect(s.tickets.p.number).toBe('P-001');
  });

  it('fairness guard lifts long waits one step, never into urgent', () => {
    const s = buildState([join(T0, 'a', 'standard'), join(T0 + 70 * MIN, 'b', 'disability')]);
    const now = T0 + 75 * MIN;
    // a waited 75 min: standard (6) -> 5; b waited 5 min: disability stays 5. Arrival breaks the tie.
    expect(effectiveRank(s.tickets.a, now)).toBe(5);
    expect(nextToCall(s, 'sunrise', 'general', now).id).toBe('a');
    const s2 = buildState([join(T0, 'p', 'pregnant')]);
    expect(effectiveRank(s2.tickets.p, T0 + 200 * MIN)).toBe(2);
  });
});

describe('estimates', () => {
  it('estimates minutes from patients ahead, average time and staff', () => {
    // sunrise general: 12 min avg, 2 staff
    const ops = ['a', 'b', 'c', 'd', 'e'].map((id, i) => join(T0 + i * MIN, id));
    const s = buildState(ops);
    const now = T0 + 10 * MIN;
    const info = queueInfo(s, 'e', now);
    expect(info.position).toBe(5);
    // 4 ahead * 12 = 48 / 2 staff = 24 -> rounds to 25
    expect(info.waitMin).toBe(25);
    expect(queueInfo(s, 'a', now).position).toBe(1);
    expect(queueInfo(s, 'a', now).waitMin).toBe(0);
  });

  it('counts people currently in consultation', () => {
    const s = buildState([
      join(T0, 'a'), join(T0 + MIN, 'b'),
      act(T0 + 2 * MIN, 'call', 'a'), act(T0 + 3 * MIN, 'start', 'a'),
    ]);
    const info = queueInfo(s, 'b', T0 + 5 * MIN);
    expect(info.position).toBe(1);
    expect(info.waitMin).toBeGreaterThan(0);
  });

  it('formats waits honestly', () => {
    expect(formatWait(0)).toBe('Less than 5 min');
    expect(formatWait(25)).toBe('About 25 min');
    expect(formatWait(95)).toBe('About 1 h 35 min');
  });
});

describe('transitions and conflicts', () => {
  it('walks a patient through the whole flow', () => {
    const s = buildState([
      join(T0, 'a'), act(T0 + MIN, 'call', 'a'), act(T0 + 2 * MIN, 'start', 'a'), act(T0 + 3 * MIN, 'complete', 'a'),
    ]);
    expect(s.tickets.a.status).toBe('completed');
    expect(s.tickets.a.audit.map((x) => x.text)).toContain('Marked completed');
  });

  it('records an audit trail for priority changes and keeps the reason', () => {
    const s = buildState([
      join(T0, 'a'),
      act(T0 + MIN, 'priority', 'a', { to: 'urgent', reason: 'Chest pain reported at desk', by: 'Nurse A' }),
    ]);
    expect(s.tickets.a.priority).toBe('urgent');
    expect(s.tickets.a.reportedPriority).toBe('standard');
    const last = s.tickets.a.audit.at(-1);
    expect(last.text).toMatch(/Standard to Urgent concern/);
    expect(last.text).toMatch(/Chest pain/);
    expect(last.actor).toBe('Nurse A');
    expect(s.activity.at(-1).kind).toBe('priority');
  });

  it('does not apply impossible transitions and says so', () => {
    const s = buildState([
      join(T0, 'a'), act(T0 + MIN, 'call', 'a'), act(T0 + 2 * MIN, 'start', 'a'), act(T0 + 3 * MIN, 'complete', 'a'),
      act(T0 + 4 * MIN, 'skip', 'a'),
    ]);
    expect(s.tickets.a.status).toBe('completed');
    expect(s.skipped).toHaveLength(1);
    expect(s.activity.at(-1).kind).toBe('conflict');
  });

  it('skipped and absent patients can return to the back of their group', () => {
    const s = buildState([
      join(T0, 'a'), join(T0 + MIN, 'b'), act(T0 + 2 * MIN, 'skip', 'a'), act(T0 + 10 * MIN, 'requeue', 'a'),
    ]);
    expect(s.tickets.a.status).toBe('waiting');
    expect(nextToCall(s, 'sunrise', 'general', T0 + 11 * MIN).id).toBe('b');
  });

  it('merging is order independent and idempotent', () => {
    const ops = [
      join(T0, 'a'), join(T0 + MIN, 'b'), act(T0 + 2 * MIN, 'call', 'a'),
      act(T0 + 3 * MIN, 'priority', 'b', { to: 'urgent', reason: 'x' }),
    ];
    const shuffled = [ops[3], ops[1], ops[0], ops[2], ops[1]]; // duplicate op, scrambled
    const uniq = [...new Map(shuffled.map((o) => [o.id, o])).values()];
    expect(JSON.stringify(buildState(uniq))).toBe(JSON.stringify(buildState(ops)));
    expect([...ops].sort(compareOps)[0].id).toBe(ops[0].id);
  });
});

describe('seed data', () => {
  it('applies cleanly with no rejected operations at any hour', () => {
    for (const hour of [0, 1, 3, 9, 14, 23]) {
      const now = new Date(2026, 5, 10, hour, 20).getTime();
      const s = buildState(buildSeedOps(now));
      expect(s.skipped, `hour ${hour}`).toEqual([]);
      const stats = clinicStats(s, 'sunrise', now);
      expect(stats.waiting).toBeGreaterThan(5);
      expect(stats.completed).toBeGreaterThan(5);
      expect(stats.avgWait).not.toBeNull();
    }
  });

  it('contains all three demo clinics with fictional data only', () => {
    const now = new Date(2026, 5, 10, 11, 0).getTime();
    const s = buildState(buildSeedOps(now));
    const clinics = new Set(Object.values(s.tickets).map((t) => t.clinicId));
    expect(clinics).toEqual(new Set(['sunrise', 'newdawn', 'hopewell']));
    expect(listTickets(s, 'sunrise', now)[0].status).toBe('in_consultation');
    expect(waitingTrend(s, 'sunrise', now).length).toBeGreaterThan(10);
  });
});
