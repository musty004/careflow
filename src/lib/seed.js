// Demo seed data. Every name is fictional and every phone number is a
// non-working demo number. Times are relative to "now" so the dashboard
// always looks like a clinic in the middle of its day.

import { startOfDay } from './queue.js';

const MIN = 60 * 1000;

// [name, service, priority, minutes after opening, outcome]
// outcome: done | waiting | called | consult | skipped | absent
const SUNRISE = [
  ['Ada', 'general', 'standard', 0, 'done'],
  ['Musa', 'general', 'elderly', 4, 'done'],
  ['Zanele', 'maternal', 'pregnant', 7, 'done'],
  ['Tunde', 'pharmacy', 'standard', 10, 'done'],
  ['Grace', 'general', 'child', 16, 'done'],
  ['Kofi', 'general', 'standard', 22, 'done'],
  ['Halima', 'maternal', 'pregnant', 26, 'done'],
  ['Peter', 'pharmacy', 'standard', 31, 'done'],
  ['Amara', 'general', 'standard', 38, 'done'],
  ['Joseph', 'general', 'disability', 44, 'done'],
  ['Ngozi', 'pharmacy', 'standard', 52, 'done'],
  ['Samuel', 'general', 'standard', 60, 'done'],
  ['Efua', 'maternal', 'standard', 66, 'done'],
  ['Baraka', 'general', 'standard', 74, 'absent'],
  ['Lindiwe', 'general', 'elderly', 82, 'done'],
  ['Yusuf', 'pharmacy', 'standard', 88, 'done'],
  ['Chidi', 'general', 'standard', 96, 'done'],
  ['Fatima', 'general', 'child', 104, 'consult'],
  ['Kwame', 'general', 'standard', 109, 'called'],
  ['Thandi', 'maternal', 'pregnant', 112, 'consult'],
  ['Ibrahim', 'general', 'standard', 118, 'waiting'],
  ['Mercy', 'general', 'elderly', 123, 'waiting'],
  ['Obi', 'pharmacy', 'standard', 126, 'waiting'],
  ['Sipho', 'general', 'standard', 131, 'waiting'],
  ['Abena', 'maternal', 'standard', 133, 'waiting'],
  ['Wanjiru', 'general', 'urgent', 136, 'waiting'],
  ['Dayo', 'general', 'standard', 139, 'waiting'],
  ['Nia', 'general', 'disability', 141, 'waiting'],
  ['Emeka', 'pharmacy', 'standard', 143, 'waiting'],
  ['Hawa', 'general', 'standard', 146, 'waiting'],
];

const NEWDAWN = [
  ['Ruth', 'general', 'standard', 0, 'done'],
  ['Tendai', 'maternal', 'pregnant', 12, 'done'],
  ['Kemi', 'general', 'elderly', 30, 'done'],
  ['Moses', 'pharmacy', 'standard', 55, 'done'],
  ['Amina', 'general', 'child', 80, 'done'],
  ['Juma', 'general', 'standard', 100, 'consult'],
  ['Lerato', 'general', 'standard', 115, 'waiting'],
  ['Bola', 'maternal', 'pregnant', 120, 'waiting'],
  ['Femi', 'pharmacy', 'standard', 128, 'waiting'],
  ['Rose', 'general', 'elderly', 135, 'waiting'],
];

const HOPEWELL = [
  ['Esi', 'general', 'standard', 5, 'done'],
  ['Kagiso', 'general', 'standard', 40, 'done'],
  ['Nneka', 'pharmacy', 'standard', 70, 'done'],
  ['Sade', 'general', 'child', 105, 'waiting'],
  ['Tariq', 'general', 'standard', 125, 'waiting'],
];

const SETS = { sunrise: SUNRISE, newdawn: NEWDAWN, hopewell: HOPEWELL };
const AVG = { general: 12, maternal: 18, pharmacy: 6 };

export function buildSeedOps(now = Date.now()) {
  const ops = [];
  const day0 = startOfDay(now);
  // Clinic "opening" is chosen so the last arrival was ~3 minutes ago and
  // the window never crosses midnight.
  let phoneSeq = 0;
  let n = 0;
  const id = (p) => `seed-${p}-${String(++n).padStart(3, '0')}`;

  for (const [clinicId, rows] of Object.entries(SETS)) {
    const last = rows[rows.length - 1][3];
    let open = now - (last + 3) * MIN;
    if (open < day0 + MIN) open = day0 + MIN; // keep everything "today"
    const squeeze = (now - 3 * MIN - open) / Math.max(1, last); // compress if clamped
    const t0 = (m) => open + Math.round(m * Math.min(1, squeeze) * MIN);

    const counters = {};
    for (const [name, service, priority, offset, outcome] of rows) {
      const ticketId = `seed-t-${clinicId}-${name.toLowerCase()}`;
      const arrive = t0(offset);
      phoneSeq += 1;
      const phone = `0800${String(100000 + phoneSeq * 7919).slice(-6)}`;
      ops.push({
        id: id('j'), ts: arrive, clientId: 'seed', synced: true,
        type: 'join',
        payload: { ticketId, clinicId, service, name, phone, priority, source: phoneSeq % 4 === 0 ? 'sms' : 'web' },
      });
      counters[service] = (counters[service] || 0) + 1;
      const avg = AVG[service];
      const sc = Math.min(1, squeeze);
      // Deterministic, believable wait: 8 to 31 minutes, scaled if the day is young.
      const wait = (8 + (hash(name) % 24)) * sc;
      const after = (ts, floor) => Math.max(Math.round(ts), floor);
      if (outcome === 'done') {
        const called = after(arrive + wait * MIN, arrive + 20000);
        const started = called + 20000;
        const finished = after(Math.min(started + avg * sc * MIN, now - 20000), started + 20000);
        ops.push(op(id, called, 'call', ticketId));
        ops.push(op(id, started, 'start', ticketId));
        ops.push(op(id, finished, 'complete', ticketId));
      } else if (outcome === 'absent') {
        ops.push(op(id, arrive + Math.round(30 * sc * MIN) + 20000, 'absent', ticketId));
      } else if (outcome === 'skipped') {
        ops.push(op(id, arrive + Math.round(30 * sc * MIN) + 20000, 'skip', ticketId));
      } else if (outcome === 'consult') {
        const called = after(now - 7 * MIN, arrive + 20000);
        ops.push(op(id, called, 'call', ticketId));
        ops.push(op(id, called + 20000, 'start', ticketId));
      } else if (outcome === 'called') {
        ops.push(op(id, after(now - 2 * MIN, arrive + 20000), 'call', ticketId));
      }
    }
  }
  return ops.sort((a, b) => a.ts - b.ts);
}

function hash(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
  return h;
}

function op(id, ts, type, ticketId) {
  return { id: id('o'), ts, clientId: 'seed', synced: true, type, payload: { ticketId, by: 'Staff' } };
}
