import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useCare, useToast, myTicketIds } from '../hooks/useCare.jsx';
import { CLINICS, SERVICES, ARRIVAL_BUFFER_MIN } from '../lib/config.js';
import { queueInfo, formatWait, openTicketsForPhone } from '../lib/queue.js';
import { fmtTime } from '../lib/time.js';
import { isValidPhone } from '../lib/phone.js';
import TicketView from '../components/TicketView.jsx';
import { StatusBadge, SyncBadge } from '../components/Badges.jsx';
import Icon from '../components/Icon.jsx';

const STEPS = [
  ['waiting', 'Waiting', 'Your ticket is in the queue'],
  ['called', 'Called', 'Go to the consulting room'],
  ['in_consultation', 'In consultation', 'You are being seen'],
  ['completed', 'Completed', 'Visit finished'],
];

function Lookup() {
  const c = useCare();
  const nav = useNavigate();
  const [phone, setPhone] = useState('');
  const [msg, setMsg] = useState(null);
  const mine = myTicketIds().map((id) => c.state.tickets[id]).filter(Boolean);

  function find(e) {
    e.preventDefault();
    if (!isValidPhone(phone)) { setMsg('Enter the phone number you used to join, with 7 to 15 digits.'); return; }
    const found = openTicketsForPhone(c.state, phone);
    if (!found.length) { setMsg('No active ticket was found for that number on this device. If you joined by text message, dial the code and choose "Check my position".'); return; }
    nav(`/ticket/${found[found.length - 1].id}`);
  }

  return (
    <div className="wrap page" style={{ maxWidth: 640 }}>
      <div className="page-head"><div><h1>Find my ticket</h1><p>Enter the phone number you joined with.</p></div></div>
      {mine.length > 0 && (
        <div className="card" style={{ marginBottom: 20 }}>
          <h3>Tickets on this device</h3>
          <ul style={{ margin: 0, paddingLeft: 20 }}>
            {mine.map((t) => <li key={t.id}><Link to={`/ticket/${t.id}`}>{t.number}</Link> at {CLINICS[t.clinicId].name} ({t.status.replace('_', ' ')})</li>)}
          </ul>
        </div>
      )}
      <form className="card" onSubmit={find} noValidate>
        <label className="lbl" htmlFor="lookup-phone">Phone number</label>
        <input id="lookup-phone" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} aria-invalid={msg ? 'true' : undefined} aria-describedby={msg ? 'lookup-msg' : undefined} />
        {msg && <p id="lookup-msg" className="error-text" role="alert"><Icon name="alert" />{msg}</p>}
        <div className="btn-row" style={{ marginTop: 16 }}>
          <button className="btn" type="submit">Find my ticket</button>
          <Link className="btn secondary" to="/join">Join a queue instead</Link>
        </div>
      </form>
    </div>
  );
}

function nextStep(t, info, now) {
  if (t.status === 'called') return { tone: 'warn', title: 'It is your turn', text: `Go to the consulting room at ${CLINICS[t.clinicId].name} and show ticket ${t.number} to the staff.` };
  if (t.status === 'in_consultation') return { tone: 'ok', title: 'You are being seen', text: 'Thank you for waiting.' };
  if (t.status === 'completed') return { tone: 'ok', title: 'Your visit is complete', text: 'Thank you for visiting. You do not need to do anything else.' };
  if (t.status === 'skipped' || t.status === 'absent') return { tone: 'warn', title: `Your ticket was marked ${t.status}`, text: 'Please speak to staff at the clinic desk. They can return you to the queue.' };
  if (info.position <= 3) return { tone: 'warn', title: 'Please come to the clinic now', text: `Your turn is close. Tell the desk your ticket number, ${t.number}, when you arrive.` };
  const at = fmtTime(now + info.arriveByMin * 60000);
  return { tone: 'info', title: 'You do not need to wait at the clinic yet', text: `Plan to arrive around ${at}. We text you when your turn is near. Keep this page or your ticket number ${t.number} handy.` };
}

export default function TicketPage() {
  const { id } = useParams();
  const c = useCare();
  const toast = useToast();
  const [checkedAt, setCheckedAt] = useState(null);
  const [checking, setChecking] = useState(false);
  if (!id) return <Lookup />;

  const t = c.state.tickets[id];
  if (!t) {
    return (
      <div className="wrap page" style={{ maxWidth: 640 }}>
        <div className="card empty" role="alert">
          <h1 style={{ fontSize: '1.7rem' }}>We could not find that ticket</h1>
          <p>It may belong to another device, or the demo data was reset. Try finding it with your phone number.</p>
          <div className="btn-row" style={{ justifyContent: 'center' }}><Link className="btn" to="/ticket">Find my ticket</Link><Link className="btn secondary" to="/join">Join a queue</Link></div>
        </div>
      </div>
    );
  }

  const info = queueInfo(c.state, t.id, c.now);
  const pending = c.pendingTickets.has(t.id);
  const step = nextStep(t, info, c.now);
  const idx = STEPS.findIndex(([k]) => k === t.status);
  const closedNoVisit = t.status === 'skipped' || t.status === 'absent';

  async function check() {
    setChecking(true);
    await c.store.sync();
    setChecking(false);
    const when = fmtTime(Date.now());
    setCheckedAt(when);
    if (!c.store.getSnapshot().online) toast({ tone: 'warn', title: 'You are offline', text: `Showing the last status saved on this device. It may be out of date.` });
    else toast({ title: 'Status updated', text: `Checked at ${when}.` });
  }

  const facts = t.status === 'waiting' ? [
    { k: 'Position in line', v: info.position === 1 ? 'You are next' : info.position, sub: `${info.ahead} ahead of you` },
    { k: 'Estimated wait', v: formatWait(info.waitMin).replace('About ', '~'), sub: 'An estimate, not a promise' },
    { k: 'Plan to arrive', v: info.waitMin > ARRIVAL_BUFFER_MIN ? `around ${fmtTime(c.now + info.arriveByMin * 60000)}` : 'Now', sub: `${ARRIVAL_BUFFER_MIN} minutes before your turn` },
    { k: 'Status', v: 'Waiting', sub: `Joined at ${fmtTime(t.arrivedAt)}` },
  ] : [
    { k: 'Status', v: t.status === 'called' ? 'Your turn' : t.status === 'in_consultation' ? 'In consultation' : t.status === 'completed' ? 'Completed' : t.status === 'skipped' ? 'Skipped' : 'Absent', sub: `Joined at ${fmtTime(t.arrivedAt)}` },
    { k: 'Service', v: SERVICES[t.service].short, sub: CLINICS[t.clinicId].name },
  ];

  return (
    <div className="wrap page" style={{ maxWidth: 760 }}>
      <div className="page-head"><div><h1>Your queue ticket</h1><p>{CLINICS[t.clinicId].name}</p></div><StatusBadge status={t.status} /></div>

      {pending && (
        <div className="notice warn" style={{ marginBottom: 16 }} role="status" data-testid="pending-notice">
          <Icon name="offline" />
          <p><strong>Saved on this device. Waiting to sync.</strong> Your ticket number and position are provisional until the connection returns.</p>
        </div>
      )}

      <TicketView clinic={CLINICS[t.clinicId].name} number={t.number} service={SERVICES[t.service].label} priority={t.priority} facts={facts}>
        <SyncBadge pending={pending} />
      </TicketView>

      <div className={`notice ${step.tone}`} style={{ marginTop: 20 }}>
        <Icon name={step.tone === 'ok' ? 'check' : step.tone === 'warn' ? 'bell' : 'info'} />
        <div><p><strong>What to do next: {step.title}</strong></p><p>{step.text}</p></div>
      </div>

      <div className="btn-row" style={{ margin: '20px 0' }}>
        <button type="button" className="btn" onClick={check} disabled={checking} data-testid="check-status"><Icon name="refresh" />{checking ? 'Checking...' : 'Check status'}</button>
        <Link className="btn secondary" to="/join">Join another queue</Link>
      </div>
      {checkedAt && <p className="small muted" role="status">Last checked at {checkedAt}.</p>}

      <div className="card" style={{ marginTop: 8 }}>
        <h2 style={{ fontSize: '1.3rem' }}>Progress</h2>
        {closedNoVisit ? (
          <p className="muted" style={{ margin: 0 }}>This ticket is {t.status}. See the note above for what to do.</p>
        ) : (
          <ol className="timeline" aria-label="Ticket progress">
            {STEPS.map(([k, title, sub], i) => {
              const state = i < idx ? 'done' : i === idx ? 'now' : 'todo';
              return (
                <li key={k} className={state} aria-current={state === 'now' ? 'step' : undefined}>
                  <span className="node" aria-hidden="true">{state === 'done' && <Icon name="check" className="" />}</span>
                  <span><span className="tl-title">{title}{state === 'done' ? ' (done)' : state === 'now' ? ' (now)' : ''}</span><span className="tl-sub">{sub}</span></span>
                </li>
              );
            })}
          </ol>
        )}
      </div>

      <p className="small muted" style={{ marginTop: 20 }}>
        Wait times are estimates based on the average visit length and the staff on duty. If you feel worse or have an emergency, tell clinic staff straight away or call your local emergency number.
      </p>
    </div>
  );
}
