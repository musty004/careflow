// CareFlow Operations Assistant.
//
// A deliberately small, rule-based assistant. It answers questions about the
// queue by reading the data on this device and shows the calculation behind
// each answer. It never gives medical advice and never guesses.
// (No language model is called: nothing leaves the device.)

import { CLINICS, SERVICES, PRIORITIES } from './config.js';
import { clinicStats, listTickets, nextToCall, staffOnDuty } from './queue.js';

const MEDICAL = /(diagnos|medicin|medicat|dose|dosage|symptom|treat|cure|pain|fever|prescri|drug|tablet|sick|disease|infection|pregnan\w* (advice|safe)|what should i take)/i;

export const SUGGESTIONS = [
  'How many patients are waiting?',
  'Which service has the longest queue?',
  'What is the average wait time today?',
  'How many patients were completed today?',
  'What changed while the clinic was offline?',
  'Who is next to be called?',
];

function describeOp(op, state) {
  const p = op.payload || {};
  const t = state.tickets[p.ticketId];
  const who = t ? `${t.number} (${t.name})` : p.name ? `${p.name}` : 'a patient';
  switch (op.type) {
    case 'join': return `${who} joined the queue`;
    case 'call': return `${who} was called`;
    case 'start': return `Consultation started for ${who}`;
    case 'complete': return `${who} was marked completed`;
    case 'skip': return `${who} was skipped`;
    case 'absent': return `${who} was marked absent`;
    case 'requeue': return `${who} returned to the queue`;
    case 'priority': return `${who} priority changed to ${PRIORITIES[p.to]?.label || 'another level'}`;
    case 'review': return `${who} priority was reviewed`;
    case 'staff': return `Staff on duty changed to ${p.count}`;
    default: return op.type;
  }
}

export function pendingChanges(snapshot) {
  // Only used for the "what changed while offline" answer.
  return snapshot.pendingOps || [];
}

export function answer(question, { state, clinicId, now, snapshot, pendingOps = [] }) {
  const q = String(question || '').trim();
  const clinic = CLINICS[clinicId];
  if (!q) return null;

  if (MEDICAL.test(q)) {
    return {
      answer: 'I can only answer questions about the queue. I cannot give medical advice, diagnose, or suggest treatment. Please ask a clinician.',
      source: 'Safety rule: the assistant never gives medical advice.',
      kind: 'refusal',
    };
  }

  const stats = clinicStats(state, clinicId, now);
  const lower = q.toLowerCase();

  if (/(offline|while.*(away|disconnected)|changed|sync|pending)/.test(lower)) {
    if (!pendingOps.length) {
      return {
        answer: snapshot?.online === false
          ? 'You are offline, and there are no unsynced changes on this device yet.'
          : 'Nothing is waiting to sync. Every change on this device has reached the shared record.',
        source: `Counted operations on this device not yet confirmed by the cloud: ${pendingOps.length}.`,
      };
    }
    const lines = pendingOps.slice(-6).map((o) => `• ${describeOp(o, state)}`).join('\n');
    return {
      answer: `${pendingOps.length} change${pendingOps.length === 1 ? ' is' : 's are'} saved on this device and waiting to sync:\n${lines}`,
      source: 'Listed from the unsynced operation log stored on this device (most recent shown).',
    };
  }

  if (/(longest|busiest|biggest).*(queue|line|service)|which service/.test(lower)) {
    const rows = Object.entries(stats.byService).sort((a, b) => b[1].waiting - a[1].waiting);
    const [id, v] = rows[0];
    if (v.waiting === 0) return { answer: 'No one is waiting in any service right now.', source: `Counted tickets with status "waiting" at ${clinic.name}.` };
    const detail = rows.map(([k, x]) => `${SERVICES[k].short}: ${x.waiting}`).join(', ');
    return { answer: `${SERVICES[id].label} has the longest queue with ${v.waiting} waiting.`, source: `Waiting counts at ${clinic.name}: ${detail}.` };
  }

  if (/(average|avg|mean).*(wait)|how long.*(wait)/.test(lower)) {
    if (stats.avgWait === null) return { answer: 'I do not have enough completed visits yet to work out an average wait.', source: 'Needs at least one patient who has been called today.' };
    return {
      answer: `The average wait today is about ${stats.avgWait} minutes.`,
      source: `Mean of (time called minus time arrived) for patients called today at ${clinic.name}. Actual times, not estimates.`,
    };
  }

  if (/(completed|finished|served|seen).*(today)?|how many.*(seen|served)/.test(lower) && !/waiting/.test(lower)) {
    return { answer: `${stats.completed} patient${stats.completed === 1 ? ' was' : 's were'} completed today.`, source: `Counted tickets with status "completed" at ${clinic.name}.` };
  }

  if (/(waiting|in the queue|in line|queue count|how many)/.test(lower)) {
    return {
      answer: `${stats.waiting} patient${stats.waiting === 1 ? ' is' : 's are'} waiting${stats.active ? `, and ${stats.active} ${stats.active === 1 ? 'is' : 'are'} being called or seen` : ''}.`,
      source: `Counted tickets with status "waiting" (and "called" or "in consultation") at ${clinic.name}.`,
    };
  }

  if (/urgent/.test(lower)) {
    return { answer: `${stats.urgent} urgent case${stats.urgent === 1 ? ' is' : 's are'} open right now. Staff should check each one in person.`, source: 'Counted open tickets whose priority is "Urgent concern".' };
  }

  if (/(next|who).*(call|up|turn)/.test(lower)) {
    const n = nextToCall(state, clinicId, null, now);
    if (!n) return { answer: 'No one is waiting.', source: 'No tickets with status "waiting".' };
    return {
      answer: `${n.number} (${n.name}), ${SERVICES[n.service].short}, ${PRIORITIES[n.priority].label}, would be called next.`,
      source: 'Ordered by priority group, then arrival time, with the 60-minute fairness step. Staff can always choose someone else.',
    };
  }

  if (/(peak|busiest hour|busy)/.test(lower)) {
    if (stats.peakHour === null) return { answer: 'No arrivals yet today.', source: 'Arrival times of today\'s tickets.' };
    const h = stats.peakHour;
    return { answer: `The busiest hour so far is ${String(h).padStart(2, '0')}:00 with ${stats.peakCount} arrivals.`, source: 'Arrivals grouped by clock hour.' };
  }

  if (/(staff|on duty)/.test(lower)) {
    const parts = Object.keys(SERVICES).map((s) => `${SERVICES[s].short}: ${staffOnDuty(state, clinicId, s)}`).join(', ');
    return { answer: `Staff on duty (used in wait estimates) at ${clinic.name}: ${parts}.`, source: 'Staff counts set in the dashboard, or clinic defaults.' };
  }

  if (/(how many|total).*(today|registered|joined)/.test(lower)) {
    return { answer: `${stats.total} patients have joined today.`, source: `Counted tickets created today at ${clinic.name}.` };
  }

  return {
    answer: 'I do not know how to answer that from the dashboard data. Try one of the suggested questions.',
    source: 'No matching calculation. I will not guess.',
    kind: 'unknown',
  };
}

export { describeOp, listTickets };
