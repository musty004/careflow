import { useEffect, useMemo, useRef, useState } from 'react';
import { useGateway, useToast } from '../hooks/useCare.jsx';
import { APP } from '../lib/config.js';
import { startSession, step, render, smsConfirmation, notificationsFor, ticketLine } from '../lib/ussd.js';
import { queueInfo, nextToCall, nextTicketForPhone } from '../lib/queue.js';
import { isValidPhone, normalizePhone } from '../lib/phone.js';
import { fmtTime } from '../lib/time.js';
import Icon from '../components/Icon.jsx';

const KEY = 'careflow.sms.v1';
const load = () => { try { return JSON.parse(sessionStorage.getItem(KEY)) || { messages: [], sent: [] }; } catch { return { messages: [], sent: [] }; } };

export default function Simulator() {
  const gw = useGateway();
  const toast = useToast();
  const [phone, setPhone] = useState('0800 555 0101');
  const [phoneErr, setPhoneErr] = useState('');
  const [session, setSession] = useState(null);
  const [screen, setScreen] = useState('');
  const [input, setInput] = useState('');
  const [tab, setTab] = useState('ussd');
  const [store, setStore] = useState(load);
  const [busy, setBusy] = useState(false);
  const inboxEnd = useRef(null);
  const state = gw.getState();
  const now = gw.now();

  const sent = useMemo(() => new Set(store.sent), [store.sent]);
  const myPhone = normalizePhone(phone);

  const persist = (next) => { setStore(next); try { sessionStorage.setItem(KEY, JSON.stringify(next)); } catch { /* ignore */ } };
  const addSms = (list) => persist({
    messages: [...store.messages, ...list.map((m) => ({ text: m.text, ts: Date.now(), to: myPhone }))],
    sent: [...store.sent, ...list.map((m) => m.key)],
  });

  // Turn queue changes into the SMS notices a real phone would get.
  useEffect(() => {
    if (!isValidPhone(phone)) return;
    const fresh = notificationsFor(state, myPhone, sent, now);
    if (fresh.length) { addSms(fresh); if (fresh.some((f) => f.kind === 'approaching' || f.kind === 'called')) setTab('sms'); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, phone]);

  useEffect(() => { inboxEnd.current?.scrollIntoView?.({ block: 'nearest' }); }, [store.messages.length, tab]);

  function dial(e) {
    e?.preventDefault();
    if (!isValidPhone(phone)) { setPhoneErr('Enter a phone number with 7 to 15 digits.'); return; }
    setPhoneErr('');
    const s = startSession(myPhone);
    setSession(s); setScreen(render(s)); setInput(''); setTab('ussd');
  }

  async function send(e) {
    e?.preventDefault();
    if (!session || session.step === 'end' || busy) return;
    const ctx = { state: gw.getState(), now: Date.now(), newTicketId: `t-sms-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}` };
    const r = step(session, input, ctx);
    setInput('');
    if (r.effect) {
      setBusy(true); setScreen('Saving your place...');
      try {
        await gw.send('join', r.effect.payload, 'SMS gateway (demo)');
        const st = gw.getState();
        const t = st.tickets[r.effect.ticketId];
        const info = queueInfo(st, t.id, Date.now());
        const text = smsConfirmation(t, info);
        const next = {
          messages: [...store.messages, { text, ts: Date.now(), to: myPhone }],
          sent: [...store.sent, `${t.id}:joined`],
        };
        persist(next);
        setSession(r.session);
        setScreen(`Ticket ${t.number} created.\nPosition ${info.position}. About ${info.waitMin} min (estimate).\nA confirmation SMS was sent.`);
      } catch (err) {
        setScreen('Could not reach CareFlow. You are not in the queue. Please try again.');
        toast({ tone: 'error', title: 'Join failed', text: 'The simulated gateway could not save your place.' });
      } finally { setBusy(false); }
      return;
    }
    setSession(r.session); setScreen(r.screen);
  }

  const mine = isValidPhone(phone) ? nextTicketForPhone(state, myPhone) : null;

  // Demo only: play the clinic staff so a judge can see the notices arrive.
  async function advance() {
    if (!mine) return;
    setBusy(true);
    try {
      const st = gw.getState();
      const t = st.tickets[mine.id];
      if (t.status === 'called') { await gw.send('start', { ticketId: t.id }); await gw.send('complete', { ticketId: t.id }); return; }
      if (t.status === 'in_consultation') { await gw.send('complete', { ticketId: t.id }); return; }
      const active = Object.values(st.tickets).find((x) => x.clinicId === t.clinicId && x.service === t.service && x.id !== t.id && (x.status === 'called' || x.status === 'in_consultation'));
      if (active) {
        if (active.status === 'called') await gw.send('start', { ticketId: active.id });
        await gw.send('complete', { ticketId: active.id });
        return;
      }
      const n = nextToCall(st, t.clinicId, t.service, Date.now());
      if (n && n.id !== t.id) { await gw.send('call', { ticketId: n.id }); await gw.send('start', { ticketId: n.id }); return; }
      await gw.send('call', { ticketId: t.id });
    } catch { toast({ tone: 'error', title: 'Demo step failed', text: 'Could not reach the simulated gateway.' }); } finally { setBusy(false); }
  }

  const mineInfo = mine ? queueInfo(state, mine.id, now) : null;
  const ended = !session || session.step === 'end';

  return (
    <div className="wrap page">
      <div className="page-head">
        <div>
          <h1>SMS/USSD simulator</h1>
          <p>See how someone with a basic phone joins a queue. No smartphone, no data plan.</p>
        </div>
        <span className="sim-label"><Icon name="info" />Demo SMS/USSD Simulator. No real messages are sent.</span>
      </div>

      <div className="sim">
        <div className="stack-gap prose">
          <div className="card">
            <h2 style={{ fontSize: '1.3rem' }}>Try it in four steps</h2>
            <ol>
              <li>Enter a phone number (a demo number is filled in) and press <strong>Dial {APP.ussdCode}</strong>.</li>
              <li>Press <strong>1</strong> to join, then pick a clinic, a service and a priority group, and type a first name.</li>
              <li>Check the <strong>SMS inbox</strong> tab for your confirmation. Dial again and press <strong>2</strong> to check your position.</li>
              <li>Use <strong>Demo: play the clinic</strong> below. As patients ahead are served, you get the &ldquo;your turn is near&rdquo; text.</li>
            </ol>
            <p className="small muted" style={{ margin: 0 }}>The phone talks to a simulated SMS gateway, not to the clinic computer. If the clinic is offline, patients can still join by text. They appear on the dashboard when it reconnects.</p>
          </div>

          <div className="card" aria-labelledby="demo-ctl">
            <h2 id="demo-ctl" style={{ fontSize: '1.3rem' }}>Demo: play the clinic</h2>
            {mine ? (
              <>
                <p>Your ticket <strong>{mine.number}</strong> is {mine.status === 'waiting' ? <>position <strong>{mineInfo.position}</strong>, about <strong>{mineInfo.waitMin} min</strong> (estimate)</> : mine.status === 'called' ? 'called' : 'in consultation'}.</p>
                <button type="button" className="btn" onClick={advance} disabled={busy} data-testid="advance">
                  {mine.status === 'waiting' ? 'Serve the next patient ahead of me' : mine.status === 'called' ? 'Start and complete my visit' : 'Complete my visit'}
                </button>
                <p className="small muted" style={{ margin: '10px 0 0' }}>Stands in for clinic staff so you can see the notifications. In real use, staff do this from the dashboard.</p>
              </>
            ) : <p className="muted" style={{ margin: 0 }}>Join a queue first. Your ticket appears here with controls to move the queue along.</p>}
          </div>
        </div>

        <div>
          <div className="phone" data-testid="phone">
            <div className="earpiece" aria-hidden="true" />
            <div className="tabs" role="tablist" aria-label="Phone view">
              <button type="button" role="tab" aria-selected={tab === 'ussd'} onClick={() => setTab('ussd')} id="tab-ussd" aria-controls="panel-ussd">USSD menu</button>
              <button type="button" role="tab" aria-selected={tab === 'sms'} onClick={() => setTab('sms')} id="tab-sms" aria-controls="panel-sms" data-testid="tab-sms">SMS inbox{store.messages.length ? ` (${store.messages.length})` : ''}</button>
            </div>

            {tab === 'ussd' ? (
              <div id="panel-ussd" role="tabpanel" aria-labelledby="tab-ussd">
                {!session ? (
                  <form onSubmit={dial}>
                    <div className="screen" aria-live="polite">{`Demo phone\n\nEnter your number, then dial ${APP.ussdCode}`}</div>
                    <div style={{ marginTop: 12 }}>
                      <label htmlFor="sim-phone" style={{ color: '#cfe0ee', fontWeight: 700, display: 'block', marginBottom: 6 }}>Your phone number</label>
                      <input id="sim-phone" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} aria-invalid={phoneErr ? 'true' : undefined} aria-describedby={phoneErr ? 'sim-err' : undefined} />
                      {phoneErr && <p id="sim-err" className="error-text" style={{ color: '#ffb4a8' }} role="alert">{phoneErr}</p>}
                    </div>
                    <button type="submit" className="btn" style={{ width: '100%', marginTop: 12 }} data-testid="dial">Dial {APP.ussdCode}</button>
                  </form>
                ) : (
                  <form onSubmit={send}>
                    <div className="screen" aria-live="polite" data-testid="ussd-screen">{screen}</div>
                    {!ended && (
                      <>
                        <div className="entry">
                          <label className="sr-only" htmlFor="ussd-in">Your reply</label>
                          <input id="ussd-in" type="text" inputMode="text" autoComplete="off" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Type reply" data-testid="ussd-input" autoFocus />
                          <button type="submit" className="btn" disabled={busy} data-testid="ussd-send">Send</button>
                        </div>
                        <div className="keys" aria-label="Number keys">
                          {['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'].map((k) => (
                            <button type="button" key={k} onClick={() => setInput((v) => v + k)} aria-label={`Key ${k}`} style={k === '0' ? { gridColumn: '2' } : undefined}>{k}</button>
                          ))}
                        </div>
                      </>
                    )}
                    {ended && <button type="button" className="btn" style={{ width: '100%', marginTop: 12 }} onClick={dial} data-testid="dial-again">Dial {APP.ussdCode} again</button>}
                    {!ended && <button type="button" className="btn ghost" style={{ width: '100%', marginTop: 8, color: '#cfe0ee' }} onClick={() => { setSession(null); }}>End session</button>}
                  </form>
                )}
              </div>
            ) : (
              <div id="panel-sms" role="tabpanel" aria-labelledby="tab-sms">
                <div className="screen sms" style={{ minHeight: 280, padding: 10 }}>
                  {store.messages.length === 0 ? <p className="muted" style={{ margin: 0 }}>No messages yet. Join a queue to receive a confirmation.</p> : (
                    <div className="sms-list" data-testid="sms-list">
                      {store.messages.map((m, i) => <div key={i} className="sms-msg" data-testid="sms-msg">{m.text}<time>{fmtTime(m.ts)}, demo message</time></div>)}
                      <div ref={inboxEnd} />
                    </div>
                  )}
                </div>
                {store.messages.length > 0 && <button type="button" className="btn ghost small" style={{ marginTop: 8, color: '#cfe0ee' }} onClick={() => persist({ messages: [], sent: [] })}>Clear inbox</button>}
              </div>
            )}
          </div>
          <p className="small muted" style={{ textAlign: 'center', marginTop: 14 }}>Simulated screens. {mine ? `Current ticket: ${ticketLine(mine, mineInfo).split('\n')[0]}` : ''}</p>
        </div>
      </div>
    </div>
  );
}
