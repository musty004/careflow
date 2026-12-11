// Demo SMS/USSD flow. A pure state machine: input in, screen out.
// No real SMS or USSD is sent. A telecom gateway adapter would call the
// same step() function with a real phone number and send the screen text.

import { CLINICS, CLINIC_IDS, SERVICES, SERVICE_IDS, PRIORITIES, APP, APPROACHING_AHEAD } from './config.js';
import { queueInfo, formatWait, nextTicketForPhone } from './queue.js';
import { samePhone } from './phone.js';

const PRIORITY_MENU = ['standard', 'pregnant', 'elderly', 'child', 'disability', 'urgent'];
const PRIORITY_SHORT = {
  standard: 'Standard visit', pregnant: 'Pregnant', elderly: 'Elderly',
  child: 'Child', disability: 'Person with disability', urgent: 'Urgent concern',
};

const menu = (title, items, back = true) =>
  [title, ...items.map((t, i) => `${i + 1} ${t}`), back ? '0 Back' : ''].filter(Boolean).join('\n');

export function startSession(phone) {
  return { phone, step: 'main', data: {} };
}

export function mainScreen() {
  return ['CareFlow', 'Less waiting. Better care.', '1 Join clinic queue', '2 Check my position', '3 How it works', '0 Exit'].join('\n');
}

const SCREENS = {
  main: mainScreen,
  clinic: () => menu('Choose clinic', CLINIC_IDS.map((id) => CLINICS[id].name)),
  service: (s) => menu(CLINICS[s.data.clinicId].name, SERVICE_IDS.map((id) => SERVICES[id].label)),
  priority: () => menu('Who is this visit for?', PRIORITY_MENU.map((p) => PRIORITY_SHORT[p])),
  name: () => 'Enter first name or nickname (letters only)\n0 Back',
  confirm: (s) => [
    'Confirm your place',
    `${CLINICS[s.data.clinicId].name}`,
    `${SERVICES[s.data.service].short}, ${PRIORITY_SHORT[s.data.priority]}`,
    `Name: ${s.data.name}`,
    '1 Confirm', '2 Cancel',
  ].join('\n'),
};

const urgentNote = 'If this is an emergency, tell clinic staff now or call your local emergency number.';

export function render(session) { return SCREENS[session.step](session); }

// Returns { session, screen, ended?, effect? }
// effect = { type: 'join', payload } when the caller must record a join.
export function step(session, rawInput, ctx) {
  const input = String(rawInput ?? '').trim();
  const s = { ...session, data: { ...session.data } };
  const again = (note) => ({ session: s, screen: `${note}\n\n${render(s)}` });

  if (s.step === 'end') return { session: s, screen: 'Session ended.', ended: true };

  if (s.step === 'main') {
    if (input === '0') return end(s, 'Thank you. Dial again any time.');
    if (input === '1') { s.step = 'clinic'; return { session: s, screen: render(s) }; }
    if (input === '2') return checkPosition(s, ctx);
    if (input === '3') {
      return { session: s, screen: `CareFlow lets you join a clinic queue from any phone.\nWait times are estimates.\nNot for emergencies.\n\n${mainScreen()}` };
    }
    return again('Choose 1, 2, 3 or 0.');
  }

  if (input === '0') {
    const back = { name: 'priority', priority: 'service', service: 'clinic', clinic: 'main', confirm: 'name' };
    s.step = back[s.step] || 'main';
    return { session: s, screen: render(s) };
  }

  if (s.step === 'clinic') {
    const i = Number(input) - 1;
    if (!Number.isInteger(i) || i < 0 || i >= CLINIC_IDS.length) return again('Choose a clinic number.');
    s.data.clinicId = CLINIC_IDS[i]; s.step = 'service';
    return { session: s, screen: render(s) };
  }

  if (s.step === 'service') {
    const i = Number(input) - 1;
    if (!Number.isInteger(i) || i < 0 || i >= SERVICE_IDS.length) return again('Choose a service number.');
    s.data.service = SERVICE_IDS[i]; s.step = 'priority';
    return { session: s, screen: render(s) };
  }

  if (s.step === 'priority') {
    const i = Number(input) - 1;
    if (!Number.isInteger(i) || i < 0 || i >= PRIORITY_MENU.length) return again('Choose a number from the list.');
    s.data.priority = PRIORITY_MENU[i]; s.step = 'name';
    const extra = s.data.priority === 'urgent' ? `\n${urgentNote}` : '';
    return { session: s, screen: render(s) + extra };
  }

  if (s.step === 'name') {
    const name = input.replace(/\s+/g, ' ');
    if (!/^[\p{L}][\p{L} '-]{1,23}$/u.test(name)) return again('Use 2 to 24 letters.');
    s.data.name = name; s.step = 'confirm';
    return { session: s, screen: render(s) };
  }

  if (s.step === 'confirm') {
    if (input === '2') return end(s, 'Cancelled. You are not in the queue.');
    if (input !== '1') return again('Choose 1 to confirm or 2 to cancel.');
    const existing = nextTicketForPhone(ctx.state, s.phone);
    if (existing && existing.clinicId === s.data.clinicId && existing.service === s.data.service) {
      return end(s, `You already have ticket ${existing.number} here.\nDial and choose 2 to check it.`);
    }
    const ticketId = ctx.newTicketId;
    s.step = 'end';
    return {
      session: s, screen: 'Saving your place...', ended: false,
      effect: {
        type: 'join', ticketId,
        payload: {
          ticketId, clinicId: s.data.clinicId, service: s.data.service,
          name: s.data.name, phone: s.phone, priority: s.data.priority, source: 'sms',
        },
      },
    };
  }
  return end(s, 'Session ended.');
}

function end(s, text) { return { session: { ...s, step: 'end' }, screen: text, ended: true }; }

function checkPosition(s, ctx) {
  const t = nextTicketForPhone(ctx.state, s.phone);
  if (!t) return end(s, 'No active ticket for this number.\nDial and choose 1 to join.');
  const info = queueInfo(ctx.state, t.id, ctx.now);
  return end(s, ticketLine(t, info));
}

export function ticketLine(t, info) {
  const clinic = CLINICS[t.clinicId].name;
  if (t.status === 'called') return `Ticket ${t.number}: your turn. Please go to the consulting room at ${clinic}.`;
  if (t.status === 'in_consultation') return `Ticket ${t.number}: you are being seen now.`;
  const pos = info.position === 1 ? 'You are next' : `Position ${info.position}`;
  return `Ticket ${t.number}, ${clinic}.\n${pos}. Estimated wait: ${formatWait(info.waitMin).toLowerCase()}.\nEstimates can change.`;
}

// ----- SMS messages (shown in the simulator inbox) -----

export function smsConfirmation(t, info) {
  const clinic = CLINICS[t.clinicId].name;
  const arrive = info.waitMin > 15 ? ` Plan to arrive in about ${info.arriveByMin} min.` : ' Please head to the clinic now.';
  const urgent = t.priority === 'urgent' ? ` ${urgentNote}` : '';
  return `CareFlow: Hi ${t.name}. Ticket ${t.number} at ${clinic}. Position ${info.position}. ${formatWait(info.waitMin)} (estimate).${arrive}${urgent}`;
}

export function smsApproaching(t, info) {
  return `CareFlow: Ticket ${t.number}. Your turn is near, ${info.position - 1} waiting ahead of you. Please be at ${CLINICS[t.clinicId].name} now.`;
}

export function smsCalled(t) {
  return `CareFlow: Ticket ${t.number}. It is your turn. Please go to the consulting room at ${CLINICS[t.clinicId].name}.`;
}

export function smsDone(t) {
  return `CareFlow: Ticket ${t.number} is complete. Thank you for visiting ${CLINICS[t.clinicId].name}.`;
}

// Works out which new SMS notices a phone should receive, given what it was
// already told. Pure: the simulator stores `sent` and passes it back in.
export function notificationsFor(state, phone, sent, now) {
  const out = [];
  const mine = state.order.map((id) => state.tickets[id]).filter((t) => samePhone(t.phone, phone));
  for (const t of mine) {
    const info = queueInfo(state, t.id, now);
    const key = (k) => `${t.id}:${k}`;
    if (t.status === 'waiting' && info.position - 1 <= APPROACHING_AHEAD && !sent.has(key('near')) && sent.has(key('joined'))) {
      out.push({ key: key('near'), text: smsApproaching(t, info), kind: 'approaching' });
    }
    if (t.status === 'called' && !sent.has(key('called')) && sent.has(key('joined'))) {
      out.push({ key: key('called'), text: smsCalled(t), kind: 'called' });
    }
    if (t.status === 'completed' && !sent.has(key('done')) && sent.has(key('joined'))) {
      out.push({ key: key('done'), text: smsDone(t), kind: 'done' });
    }
  }
  return out;
}

export { APP };
