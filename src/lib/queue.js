// Deterministic queue engine.
//
// The whole app state is a pure function of an ordered list of operations
// ("ops"). Every device keeps the same kind of log, so merging after an
// offline period is just: union the ops, sort them, fold them again.
// No hidden randomness, no clocks read inside the reducer.

import {
  CLINICS, SERVICES, PRIORITIES, PRIORITY_IDS, FAIRNESS_AFTER_MIN, ARRIVAL_BUFFER_MIN,
} from './config.js';

const MIN = 60 * 1000;

export function compareOps(a, b) {
  if (a.ts !== b.ts) return a.ts - b.ts;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

export function emptyState() {
  return {
    tickets: {},
    order: [],            // ticket ids in creation order
    staff: {},            // `${clinicId}:${service}` -> number on duty (overrides config)
    activity: [],         // newest last
    counters: {},         // `${clinicId}:${service}` -> last sequence number
    skipped: [],          // ops that could not be applied (conflicts)
  };
}

function staffKey(clinicId, service) { return `${clinicId}:${service}`; }

function log(state, ts, text, extra = {}) {
  state.activity.push({ ts, text, ...extra });
}

function audit(ticket, ts, text, actor = 'Staff') {
  ticket.audit.push({ ts, actor, text });
}

function label(t) { return `${t.number} (${t.name})`; }

const TRANSITIONS = {
  call: { from: ['waiting'], to: 'called', stamp: 'calledAt', text: 'Called to the consulting room' },
  start: { from: ['waiting', 'called'], to: 'in_consultation', stamp: 'startedAt', text: 'Consultation started' },
  complete: { from: ['called', 'in_consultation'], to: 'completed', stamp: 'closedAt', text: 'Marked completed' },
  skip: { from: ['waiting', 'called'], to: 'skipped', stamp: 'closedAt', text: 'Skipped' },
  absent: { from: ['waiting', 'called'], to: 'absent', stamp: 'closedAt', text: 'Marked absent' },
  requeue: { from: ['skipped', 'absent'], to: 'waiting', stamp: null, text: 'Returned to the queue' },
};

export function applyOp(state, op) {
  const p = op.payload || {};
  switch (op.type) {
    case 'join': {
      if (state.tickets[p.ticketId]) return state; // idempotent
      const clinic = CLINICS[p.clinicId];
      const service = SERVICES[p.service];
      if (!clinic || !service) return reject(state, op, 'Unknown clinic or service');
      const key = staffKey(p.clinicId, p.service);
      const seq = (state.counters[key] || 0) + 1;
      state.counters[key] = seq;
      const priority = PRIORITIES[p.priority] ? p.priority : 'standard';
      const t = {
        id: p.ticketId,
        clinicId: p.clinicId,
        service: p.service,
        name: String(p.name || 'Patient').slice(0, 24),
        phone: p.phone || '',
        number: `${service.prefix}-${String(seq).padStart(3, '0')}`,
        priority,
        reportedPriority: priority,
        reviewed: priority === 'standard' || p.source === 'staff',
        status: 'waiting',
        arrivedAt: op.ts,
        queuedAt: op.ts,
        calledAt: null, startedAt: null, closedAt: null,
        source: p.source || 'web',
        audit: [],
      };
      audit(t, op.ts, `Joined the queue by ${sourceLabel(t.source)}`, 'Patient');
      state.tickets[t.id] = t;
      state.order.push(t.id);
      log(state, op.ts, `${label(t)} joined ${service.short} at ${clinic.name}`, { ticketId: t.id, kind: 'join' });
      return state;
    }
    case 'call': case 'start': case 'complete': case 'skip': case 'absent': case 'requeue': {
      const t = state.tickets[p.ticketId];
      if (!t) return reject(state, op, 'Ticket not found');
      const rule = TRANSITIONS[op.type];
      if (!rule.from.includes(t.status)) {
        return reject(state, op, `${label(t)} is already ${t.status.replace('_', ' ')}, so "${rule.text.toLowerCase()}" was not applied`, t.id);
      }
      t.status = rule.to;
      if (rule.stamp) t[rule.stamp] = op.ts;
      if (op.type === 'start' && !t.calledAt) t.calledAt = op.ts;
      if (op.type === 'requeue') { t.queuedAt = op.ts; t.closedAt = null; }
      audit(t, op.ts, rule.text, p.by || 'Staff');
      log(state, op.ts, `${label(t)}: ${rule.text.toLowerCase()}`, { ticketId: t.id, kind: op.type });
      return state;
    }
    case 'priority': {
      const t = state.tickets[p.ticketId];
      if (!t) return reject(state, op, 'Ticket not found');
      if (!PRIORITIES[p.to]) return reject(state, op, 'Unknown priority');
      if (t.status === 'completed') return reject(state, op, `${label(t)} is already completed`, t.id);
      const from = t.priority;
      t.priority = p.to;
      t.reviewed = true;
      audit(t, op.ts, `Priority changed from ${PRIORITIES[from].label} to ${PRIORITIES[p.to].label}. Reason: ${p.reason || 'not given'}`, p.by || 'Staff');
      log(state, op.ts, `${label(t)}: priority ${PRIORITIES[from].label} to ${PRIORITIES[p.to].label} (${p.reason || 'no reason given'})`, { ticketId: t.id, kind: 'priority' });
      return state;
    }
    case 'review': {
      const t = state.tickets[p.ticketId];
      if (!t) return reject(state, op, 'Ticket not found');
      t.reviewed = true;
      audit(t, op.ts, `Priority reviewed and kept as ${PRIORITIES[t.priority].label}`, p.by || 'Staff');
      log(state, op.ts, `${label(t)}: staff reviewed priority and kept ${PRIORITIES[t.priority].label}`, { ticketId: t.id, kind: 'review' });
      return state;
    }
    case 'staff': {
      const key = staffKey(p.clinicId, p.service);
      const n = Math.max(1, Math.min(8, Math.round(Number(p.count) || 1)));
      state.staff[key] = n;
      log(state, op.ts, `${CLINICS[p.clinicId]?.name || 'Clinic'}: ${SERVICES[p.service]?.short || 'service'} staff on duty set to ${n}`, { kind: 'staff' });
      return state;
    }
    default:
      return reject(state, op, `Unknown operation ${op.type}`);
  }
}

function reject(state, op, reason, ticketId) {
  state.skipped.push({ ts: op.ts, reason, opId: op.id });
  log(state, op.ts, `Update not applied: ${reason}`, { kind: 'conflict', ticketId });
  return state;
}

function sourceLabel(s) {
  return s === 'sms' ? 'SMS/USSD (demo)' : s === 'staff' ? 'front desk' : 'web';
}

export function buildState(ops) {
  const state = emptyState();
  const sorted = [...ops].sort(compareOps);
  for (const op of sorted) applyOp(state, op);
  return state;
}

// ---------- Queue ordering and estimates ----------

export function staffOnDuty(state, clinicId, service) {
  const override = state.staff[staffKey(clinicId, service)];
  return override || CLINICS[clinicId]?.services[service]?.staff || 1;
}

// Effective rank, with the fairness guard applied.
export function effectiveRank(ticket, now) {
  const base = PRIORITIES[ticket.priority].rank;
  const waited = (now - ticket.queuedAt) / MIN;
  if (ticket.status === 'waiting' && waited >= FAIRNESS_AFTER_MIN && base > 2) {
    return base - 1; // one step up, never reaching "urgent"
  }
  return base;
}

export function isBoosted(ticket, now) {
  return ticket.status === 'waiting'
    && effectiveRank(ticket, now) < PRIORITIES[ticket.priority].rank;
}

function waitingSorted(state, clinicId, service, now) {
  return state.order
    .map((id) => state.tickets[id])
    .filter((t) => t.clinicId === clinicId && t.status === 'waiting' && (!service || t.service === service))
    .sort((a, b) => {
      const r = effectiveRank(a, now) - effectiveRank(b, now);
      if (r !== 0) return r;
      if (a.queuedAt !== b.queuedAt) return a.queuedAt - b.queuedAt;
      return a.number < b.number ? -1 : 1;
    });
}

// Which patient would be called next (optionally for one service).
export function nextToCall(state, clinicId, service, now) {
  return waitingSorted(state, clinicId, service, now)[0] || null;
}

// Position (1 = next), patients ahead, and estimated minutes.
export function queueInfo(state, ticketId, now) {
  const t = state.tickets[ticketId];
  if (!t) return null;
  const cfg = CLINICS[t.clinicId].services[t.service];
  const staff = staffOnDuty(state, t.clinicId, t.service);
  const base = { ticket: t, avgMin: cfg.avgMin, staff };
  if (t.status === 'called') return { ...base, position: 0, ahead: 0, waitMin: 0, label: 'Your turn' };
  if (t.status === 'in_consultation') return { ...base, position: 0, ahead: 0, waitMin: 0, label: 'In consultation' };
  if (t.status !== 'waiting') return { ...base, position: null, ahead: null, waitMin: null, label: t.status };

  const sameService = state.order.map((id) => state.tickets[id])
    .filter((x) => x.clinicId === t.clinicId && x.service === t.service);
  const waiting = waitingSorted(state, t.clinicId, t.service, now);
  const idx = waiting.findIndex((x) => x.id === t.id);
  const aheadWaiting = idx;
  let minutes = aheadWaiting * cfg.avgMin;
  for (const x of sameService) {
    if (x.status === 'called') minutes += cfg.avgMin;
    if (x.status === 'in_consultation') {
      const elapsed = (now - (x.startedAt || now)) / MIN;
      minutes += Math.max(2, cfg.avgMin - elapsed);
    }
  }
  const activeAhead = sameService.filter((x) => x.status === 'called' || x.status === 'in_consultation').length;
  // With several staff, work is shared, so divide by the number on duty.
  const waitMin = roundTo5(minutes / staff);
  return {
    ...base,
    position: idx + 1,
    ahead: aheadWaiting + activeAhead,
    waitMin,
    arriveByMin: Math.max(0, waitMin - ARRIVAL_BUFFER_MIN),
    label: idx === 0 ? 'You are next' : `${idx + 1}`,
  };
}

function roundTo5(m) { return Math.max(0, Math.round(m / 5) * 5); }

export function formatWait(min) {
  if (min == null) return 'Not available';
  if (min < 5) return 'Less than 5 min';
  if (min >= 90) {
    const h = Math.floor(min / 60); const m = min % 60;
    return m ? `About ${h} h ${m} min` : `About ${h} h`;
  }
  return `About ${min} min`;
}

// ---------- Listing ----------

export function listTickets(state, clinicId, now) {
  const all = state.order.map((id) => state.tickets[id]).filter((t) => t.clinicId === clinicId);
  const waiting = waitingSorted(state, clinicId, null, now);
  const rankOf = new Map(waiting.map((t, i) => [t.id, i]));
  const sectionOrder = { in_consultation: 0, called: 1, waiting: 2, skipped: 3, absent: 4, completed: 5 };
  return all.sort((a, b) => {
    const s = sectionOrder[a.status] - sectionOrder[b.status];
    if (s !== 0) return s;
    if (a.status === 'waiting') return rankOf.get(a.id) - rankOf.get(b.id);
    return (b.closedAt || b.queuedAt) - (a.closedAt || a.queuedAt);
  });
}

// ---------- Statistics ----------

export function startOfDay(now) {
  const d = new Date(now); d.setHours(0, 0, 0, 0); return d.getTime();
}

export function clinicStats(state, clinicId, now) {
  const day0 = startOfDay(now);
  const today = state.order.map((id) => state.tickets[id]).filter((t) => t.clinicId === clinicId && t.arrivedAt >= day0);
  const waiting = today.filter((t) => t.status === 'waiting');
  const active = today.filter((t) => ['called', 'in_consultation'].includes(t.status));
  const completed = today.filter((t) => t.status === 'completed');
  const urgent = today.filter((t) => t.priority === 'urgent' && ['waiting', 'called', 'in_consultation'].includes(t.status));
  const waitedMins = today
    .filter((t) => t.startedAt || t.calledAt)
    .map((t) => ((t.calledAt || t.startedAt) - t.arrivedAt) / MIN)
    .filter((m) => m >= 0);
  const avgWait = waitedMins.length ? Math.round(waitedMins.reduce((a, b) => a + b, 0) / waitedMins.length) : null;

  const byService = {};
  for (const id of Object.keys(SERVICES)) {
    byService[id] = {
      total: today.filter((t) => t.service === id).length,
      waiting: waiting.filter((t) => t.service === id).length,
      completed: completed.filter((t) => t.service === id).length,
    };
  }
  // Arrivals per hour
  const hours = {};
  for (const t of today) {
    const h = new Date(t.arrivedAt).getHours();
    hours[h] = (hours[h] || 0) + 1;
  }
  let peakHour = null;
  for (const [h, n] of Object.entries(hours)) {
    if (peakHour === null || n > hours[peakHour]) peakHour = Number(h);
  }
  return {
    total: today.length, waiting: waiting.length, active: active.length,
    completed: completed.length, urgent: urgent.length,
    skipped: today.filter((t) => t.status === 'skipped').length,
    absent: today.filter((t) => t.status === 'absent').length,
    avgWait, byService, hours, peakHour,
    peakCount: peakHour === null ? 0 : hours[peakHour],
  };
}

// Number of people waiting at each 30-minute mark, for the trend chart.
export function waitingTrend(state, clinicId, now, stepMin = 30, spanMin = 8 * 60) {
  const tickets = state.order.map((id) => state.tickets[id]).filter((t) => t.clinicId === clinicId);
  const end = Math.floor(now / (stepMin * MIN)) * stepMin * MIN;
  const points = [];
  for (let t = end - spanMin * MIN; t <= end; t += stepMin * MIN) {
    let n = 0;
    for (const x of tickets) {
      const left = x.calledAt || x.closedAt || Infinity;
      if (x.arrivedAt <= t && left > t) n += 1;
    }
    points.push({ t, n });
  }
  return points;
}

export function nextTicketForPhone(state, phone) {
  const digits = String(phone).replace(/\D/g, '');
  const mine = state.order.map((id) => state.tickets[id])
    .filter((t) => t.phone && t.phone.replace(/\D/g, '') === digits);
  const open = mine.filter((t) => ['waiting', 'called', 'in_consultation'].includes(t.status));
  return open[open.length - 1] || null;
}

export { PRIORITY_IDS };

// What would a new patient see if they joined now? Used by the join form
// to show honest estimates before the ticket exists. Does not change state.
export function previewNewTicket(state, { clinicId, service, priority }, now) {
  const copy = structuredClone(state);
  const id = '__preview__';
  applyOp(copy, {
    id, ts: now, type: 'join',
    payload: { ticketId: id, clinicId, service, name: 'Preview', phone: '', priority, source: 'web' },
  });
  return queueInfo(copy, id, now);
}

export function openTicketsForPhone(state, phone) {
  const digits = String(phone).replace(/\D/g, '');
  if (digits.length < 7) return [];
  return state.order.map((id) => state.tickets[id])
    .filter((t) => t.phone && t.phone.replace(/\D/g, '').slice(-9) === digits.slice(-9)
      && ['waiting', 'called', 'in_consultation'].includes(t.status));
}
