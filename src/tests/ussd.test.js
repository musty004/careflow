import { describe, it, expect } from 'vitest';
import { startSession, step, render, smsConfirmation, notificationsFor } from '../lib/ussd.js';
import { answer } from '../lib/assistant.js';
import { buildState, queueInfo } from '../lib/queue.js';
import { buildSeedOps } from '../lib/seed.js';
import { isValidPhone, maskPhone, samePhone } from '../lib/phone.js';

const now = new Date(2026, 5, 10, 11, 0).getTime();
const base = () => buildState(buildSeedOps(now));

function run(inputs, state = base(), phone = '08001234567') {
  let s = startSession(phone);
  let last = { screen: render(s), session: s };
  let effect = null;
  for (const i of inputs) {
    last = step(last.session, i, { state, now, newTicketId: 'sim-1' });
    if (last.effect) effect = last.effect;
  }
  return { ...last, effect, state };
}

describe('USSD flow', () => {
  it('joins a queue in six short steps', () => {
    const r = run(['1', '1', '1', '1', 'Amina', '1']);
    expect(r.effect.type).toBe('join');
    expect(r.effect.payload).toMatchObject({ clinicId: 'sunrise', service: 'general', priority: 'standard', name: 'Amina', phone: '08001234567', source: 'sms' });
  });
  it('keeps every screen within the 182 character USSD limit', () => {
    let s = startSession('0800'); const state = base();
    const lens = [render(s).length];
    for (const i of ['1', '1', '1', '1', 'Amina']) { const r = step(s, i, { state, now }); s = r.session; lens.push(r.screen.length); }
    expect(Math.max(...lens)).toBeLessThanOrEqual(182);
  });
  it('rejects bad input and shows the menu again', () => {
    const r = run(['9']);
    expect(r.screen).toMatch(/Choose 1, 2, 3 or 0/);
    const bad = run(['1', '1', '1', '1', '7']);
    expect(bad.screen).toMatch(/Use 2 to 24 letters/);
  });
  it('lets people go back and cancel', () => {
    expect(run(['1', '0']).screen).toMatch(/Join clinic queue/);
    expect(run(['1', '1', '1', '1', 'Amina', '2']).screen).toMatch(/not in the queue/);
  });
  it('warns about urgent concerns', () => {
    const r = run(['1', '1', '1', '6']);
    expect(r.screen).toMatch(/emergency/);
  });
  it('checks position for a known phone and says so for an unknown one', () => {
    const state = base();
    const known = Object.values(state.tickets).find((t) => t.status === 'waiting' && t.clinicId === 'sunrise');
    expect(run(['2'], state, known.phone).screen).toMatch(/Position|next/);
    expect(run(['2'], state, '08009999999').screen).toMatch(/No active ticket/);
  });
  it('builds an honest SMS and fires an approaching notice once', () => {
    let state = base();
    const sent = new Set();
    const phone = '08005550101';
    const ops = [{ id: 'z1', ts: now, type: 'join', payload: { ticketId: 'sim-1', clinicId: 'sunrise', service: 'general', name: 'Amina', phone, priority: 'standard', source: 'sms' } }];
    state = buildState([...buildSeedOps(now), ...ops]);
    const t = state.tickets['sim-1'];
    expect(smsConfirmation(t, queueInfo(state, 'sim-1', now))).toMatch(/estimate/);
    sent.add('sim-1:joined');
    expect(notificationsFor(state, phone, sent, now).filter((n) => n.kind === 'approaching')).toHaveLength(0);
    // Everyone ahead gets served
    const ahead = Object.values(state.tickets).filter((x) => x.clinicId === 'sunrise' && x.service === 'general' && x.status === 'waiting' && x.id !== 'sim-1');
    const more = ahead.slice(0, ahead.length - 1).flatMap((x, i) => [
      { id: `c${i}`, ts: now + 1000 + i * 3, type: 'call', payload: { ticketId: x.id } },
      { id: `d${i}`, ts: now + 1001 + i * 3, type: 'start', payload: { ticketId: x.id } },
      { id: `e${i}`, ts: now + 1002 + i * 3, type: 'complete', payload: { ticketId: x.id } },
    ]);
    state = buildState([...buildSeedOps(now), ...ops, ...more]);
    const n = notificationsFor(state, phone, sent, now + 5000);
    expect(n.filter((x) => x.kind === 'approaching')).toHaveLength(1);
    sent.add(n[0].key);
    expect(notificationsFor(state, phone, sent, now + 5000).filter((x) => x.kind === 'approaching')).toHaveLength(0);
  });
});

describe('phone helpers', () => {
  it('validates and masks', () => {
    expect(isValidPhone('0701 234 5678')).toBe(true);
    expect(isValidPhone('123')).toBe(false);
    expect(maskPhone('08001234567')).toMatch(/4567$/);
    expect(maskPhone('08001234567')).not.toMatch(/0800123/);
    expect(samePhone('+2347012345678', '07012345678')).toBe(true);
  });
});

describe('operations assistant', () => {
  const ctx = (extra = {}) => ({ state: base(), clinicId: 'sunrise', now, snapshot: { online: true }, ...extra });
  it('answers from data and shows the calculation', () => {
    const r = answer('How many patients are waiting?', ctx());
    expect(r.answer).toMatch(/\d+ patients? (is|are) waiting/);
    expect(r.source).toMatch(/Counted tickets/);
  });
  it('finds the longest queue', () => {
    expect(answer('Which service has the longest queue?', ctx()).answer).toMatch(/General consultation/);
  });
  it('refuses medical questions', () => {
    const r = answer('What medicine should I take for fever?', ctx());
    expect(r.kind).toBe('refusal');
  });
  it('says when it does not know', () => {
    expect(answer('What is the meaning of life?', ctx()).kind).toBe('unknown');
  });
  it('lists unsynced changes', () => {
    const pendingOps = [{ id: 'p1', ts: now, type: 'call', payload: { ticketId: Object.keys(base().tickets)[0] } }];
    const r = answer('What changed while the clinic was offline?', ctx({ pendingOps, snapshot: { online: false } }));
    expect(r.answer).toMatch(/waiting to sync/);
  });
});
