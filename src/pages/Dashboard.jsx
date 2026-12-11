import { Fragment, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useCare, useToast, useClinicChoice } from '../hooks/useCare.jsx';
import { CLINICS, CLINIC_IDS, SERVICES, SERVICE_IDS, PRIORITIES, PRIORITY_IDS, DEFAULT_CLINIC, FAIRNESS_AFTER_MIN } from '../lib/config.js';
import { clinicStats, listTickets, nextToCall, queueInfo, formatWait, staffOnDuty, isBoosted } from '../lib/queue.js';
import { fmtTime, ago } from '../lib/time.js';
import { maskPhone, normalizePhone, isValidPhone } from '../lib/phone.js';
import { PriorityBadge, StatusBadge, SyncBadge } from '../components/Badges.jsx';
import PatientDrawer from '../components/PatientDrawer.jsx';
import AssistantPanel from '../components/AssistantPanel.jsx';
import { Dialog } from '../components/Dialog.jsx';
import Icon from '../components/Icon.jsx';

const VERB = {
  call: 'Called', start: 'Started consultation for', complete: 'Completed', skip: 'Skipped',
  absent: 'Marked absent:', requeue: 'Returned to queue:', priority: 'Changed priority for', review: 'Reviewed priority for',
};
const QUICK = { waiting: ['call', 'Call'], called: ['start', 'Start'], in_consultation: ['complete', 'Complete'], skipped: ['requeue', 'Return'], absent: ['requeue', 'Return'] };

function NowServing({ tickets }) {
  return (
    <div className="board" role="list" aria-label="Now serving">
      {SERVICE_IDS.map((s) => {
        const cur = tickets.find((t) => t.service === s && (t.status === 'in_consultation' || t.status === 'called'));
        return (
          <div key={s} role="listitem" className={`slot ${cur ? '' : 'empty'}`}>
            <span className="svc">{SERVICES[s].short}</span>
            <span className="big">{cur ? cur.number : 'None'}</span>
            <span className="who">{cur ? `${cur.name} · ${cur.status === 'called' ? 'called' : 'in consultation'}` : 'No one being seen'}</span>
          </div>
        );
      })}
    </div>
  );
}

function WalkIn({ open, onClose, clinicId, onCreate }) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [service, setService] = useState('general');
  const [priority, setPriority] = useState('standard');
  const [err, setErr] = useState('');
  async function submit(e) {
    e.preventDefault();
    if (name.trim().length < 2) { setErr('Enter a first name or nickname.'); return; }
    if (phone.trim() && !isValidPhone(phone)) { setErr('Phone number needs 7 to 15 digits, or leave it blank.'); return; }
    setErr('');
    await onCreate({ name: name.trim(), phone: phone.trim() ? normalizePhone(phone) : '', service, priority });
    setName(''); setPhone(''); setPriority('standard'); onClose();
  }
  return (
    <Dialog open={open} onClose={onClose} title="Add walk-in patient" id="walkin">
      <form onSubmit={submit} noValidate style={{ display: 'grid', gap: 14 }}>
        <p className="muted" style={{ margin: 0 }}>For someone at the front desk. Works offline and syncs later. Joining {CLINICS[clinicId].name}.</p>
        <div><label className="lbl" htmlFor="w-name">First name or nickname</label><input id="w-name" type="text" value={name} onChange={(e) => setName(e.target.value)} aria-invalid={err && !name.trim() ? 'true' : undefined} /></div>
        <div><label className="lbl" htmlFor="w-phone">Phone number (optional)</label><input id="w-phone" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
        <div><label className="lbl" htmlFor="w-service">Service</label>
          <select id="w-service" value={service} onChange={(e) => setService(e.target.value)}>{SERVICE_IDS.map((s) => <option key={s} value={s}>{SERVICES[s].label}</option>)}</select></div>
        <div><label className="lbl" htmlFor="w-pri">Priority group</label>
          <select id="w-pri" value={priority} onChange={(e) => setPriority(e.target.value)}>{PRIORITY_IDS.map((p) => <option key={p} value={p}>{PRIORITIES[p].label}</option>)}</select></div>
        {err && <p className="error-text" role="alert"><Icon name="alert" />{err}</p>}
        <div className="dlg-actions"><button type="button" className="btn secondary" onClick={onClose}>Cancel</button><button type="submit" className="btn" data-testid="walkin-submit">Add to queue</button></div>
      </form>
    </Dialog>
  );
}

export default function Dashboard() {
  const c = useCare();
  const toast = useToast();
  const [clinicId, setClinic] = useClinicChoice(DEFAULT_CLINIC);
  const [svc, setSvc] = useState('all');
  const [pri, setPri] = useState('all');
  const [q, setQ] = useState('');
  const [showDone, setShowDone] = useState(false);
  const [openId, setOpenId] = useState(null);
  const [walk, setWalk] = useState(false);
  const { state, now } = c;

  const stats = useMemo(() => clinicStats(state, clinicId, now), [state, clinicId, now]);
  const all = useMemo(() => listTickets(state, clinicId, now), [state, clinicId, now]);
  const next = nextToCall(state, clinicId, svc === 'all' ? null : svc, now);

  const filtered = all.filter((t) => {
    if (svc !== 'all' && t.service !== svc) return false;
    if (pri !== 'all' && t.priority !== pri) return false;
    if (q.trim()) {
      const s = q.trim().toLowerCase();
      if (!(`${t.number} ${t.name}`.toLowerCase().includes(s) || t.phone.replace(/\D/g, '').endsWith(s.replace(/\D/g, '') || '\u0000'))) return false;
    }
    return true;
  });
  const active = filtered.filter((t) => t.status === 'in_consultation' || t.status === 'called');
  const waiting = filtered.filter((t) => t.status === 'waiting');
  const away = filtered.filter((t) => t.status === 'skipped' || t.status === 'absent');
  const done = filtered.filter((t) => t.status === 'completed');
  const groups = [['Being seen or called', active], ['Waiting', waiting], ['Skipped or absent', away], ...(showDone ? [['Completed today', done]] : [])].filter(([, l]) => l.length);

  async function act(type, t, extra = {}) {
    try {
      await c.store.dispatch(type, { ticketId: t.id, ...extra }, { by: 'Staff' });
      const online = c.store.getSnapshot().online;
      toast({ title: `${VERB[type]} ${t.number} (${t.name})`, text: online ? undefined : 'Saved on this device. Waiting to sync.' });
    } catch (e) {
      toast({ tone: 'error', title: 'That change was not saved', text: e.message });
    }
  }

  async function callNext() {
    if (!next) return;
    await act('call', next);
  }

  async function addWalkIn(p) {
    try {
      const ticketId = `t-${globalThis.crypto?.randomUUID?.() || Date.now().toString(36)}`;
      await c.store.dispatch('join', { ticketId, clinicId, ...p, source: 'staff' }, { by: 'Front desk' });
      toast({ title: `${p.name} added to the queue`, text: c.store.getSnapshot().online ? undefined : 'Saved on this device. Waiting to sync.' });
    } catch (e) { toast({ tone: 'error', title: 'Patient was not added', text: e.message }); }
  }

  const drawerTicket = openId ? state.tickets[openId] : null;
  const feed = state.activity.filter((a) => !a.ticketId || state.tickets[a.ticketId]?.clinicId === clinicId || a.kind === 'conflict' || a.kind === 'staff').slice(-12).reverse();

  function rowCells(t) {
    const info = queueInfo(state, t.id, now);
    const est = t.status === 'waiting' ? formatWait(info.waitMin).replace('About ', '~') : t.status === 'called' ? 'Called' : t.status === 'in_consultation' ? 'Now' : '—';
    return { info, est };
  }
  const tone = (t) => PRIORITIES[t.priority].tone;
  const needsReview = (t) => !t.reviewed && t.priority !== 'standard' && ['waiting', 'called'].includes(t.status);

  return (
    <div className="wrap page">
      <div className="page-head">
        <div>
          <h1>Clinic dashboard</h1>
          <p>{CLINICS[clinicId].name}. Everyone in one list, online or offline.</p>
        </div>
        <div className="btn-row">
          <div>
            <label className="sr-only" htmlFor="clinic-select">Clinic</label>
            <select id="clinic-select" value={clinicId} onChange={(e) => setClinic(e.target.value)} data-testid="clinic-select">
              {CLINIC_IDS.map((id) => <option key={id} value={id}>{CLINICS[id].name}</option>)}
            </select>
          </div>
          <button type="button" className="btn secondary" onClick={() => setWalk(true)} data-testid="add-walkin"><Icon name="plus" />Add walk-in</button>
          <Link className="btn secondary" to="/clinic/analytics">Analytics</Link>
        </div>
      </div>

      <NowServing tickets={all} />

      <div className="stats" role="group" aria-label="Today at a glance">
        <div className="stat"><div className="v num" data-testid="stat-waiting">{stats.waiting}</div><div className="k">In queue now</div></div>
        <div className="stat"><div className="v num">{stats.avgWait === null ? '—' : `${stats.avgWait} min`}</div><div className="k">Average wait today</div></div>
        <div className="stat"><div className="v num" data-testid="stat-completed">{stats.completed}</div><div className="k">Completed today</div></div>
        <div className={`stat ${stats.urgent ? 'urgent' : ''}`}><div className="v num">{stats.urgent}</div><div className="k">Urgent cases open</div></div>
      </div>

      <div className="toolbar">
        <button type="button" className="btn big" onClick={callNext} disabled={!next} data-testid="call-next"
          title={next ? `Next: ${next.number} ${next.name}` : 'No one is waiting'}>
          <Icon name="bell" />Call next patient
        </button>
        <div className="filters">
          <div className="chips" role="group" aria-label="Filter by service">
            {[['all', 'All services'], ...SERVICE_IDS.map((s) => [s, SERVICES[s].short])].map(([k, label]) => (
              <button key={k} type="button" className="chip" aria-pressed={svc === k} onClick={() => setSvc(k)}>{label}</button>
            ))}
          </div>
          <div>
            <label className="sr-only" htmlFor="pri-filter">Filter by priority</label>
            <select id="pri-filter" value={pri} onChange={(e) => setPri(e.target.value)}>
              <option value="all">All priorities</option>
              {PRIORITY_IDS.map((p) => <option key={p} value={p}>{PRIORITIES[p].label}</option>)}
            </select>
          </div>
          <div className="search">
            <Icon name="search" />
            <label className="sr-only" htmlFor="q">Search by queue number, name or last digits of phone</label>
            <input id="q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search number or name" />
          </div>
        </div>
      </div>
      <p className="small muted" style={{ margin: '-6px 0 16px' }} aria-live="polite" data-testid="next-hint">
        {next ? <>Next to call{svc === 'all' ? '' : ` in ${SERVICES[svc].short}`}: <strong>{next.number} {next.name}</strong> ({PRIORITIES[next.priority].label}). Staff can open any patient and choose someone else.</> : 'No one is waiting.'}
      </p>

      <div className="dash-grid">
        <section aria-label="Queue">
          <div className="card" style={{ padding: 0 }}>
            {groups.length === 0 ? (
              <div className="empty" data-testid="empty">
                <h3>{all.length === 0 ? 'No one has joined this queue yet' : 'No patients match these filters'}</h3>
                <p>{all.length === 0 ? 'Patients who join online, by text or at the desk appear here.' : 'Try clearing the search or choosing All services.'}</p>
                {all.length > 0 && <button type="button" className="btn secondary" onClick={() => { setQ(''); setSvc('all'); setPri('all'); }}>Clear filters</button>}
              </div>
            ) : (
              <>
                <div className="tablewrap" style={{ overflowX: 'auto' }}>
                  <table className="queue" data-testid="queue-table">
                    <thead><tr><th scope="col">No.</th><th scope="col">Patient</th><th scope="col">Service</th><th scope="col">Priority</th><th scope="col">Est. wait</th><th scope="col">Status</th><th scope="col"><span className="sr-only">Quick action</span></th></tr></thead>
                    <tbody>
                      {groups.map(([title, list]) => (
                        <Fragment key={title}>
                          <tr className="sep"><td colSpan={7}>{title} ({list.length})</td></tr>
                          {list.map((t) => {
                            const { est } = rowCells(t);
                            const quick = QUICK[t.status];
                            return (
                              <tr key={t.id} className={`row ${tone(t) === 'urgent' ? 'urgent-row' : tone(t) === 'high' ? 'high-row' : ''}`}
                                tabIndex={0} onClick={() => setOpenId(t.id)} data-testid={`row-${t.number}`}
                                onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) { e.preventDefault(); setOpenId(t.id); } }}
                                aria-label={`${t.number} ${t.name}, ${PRIORITIES[t.priority].label}, ${t.status.replace('_', ' ')}. Press Enter for details.`}>
                                <td><span className="qnum">{t.number}</span></td>
                                <td><strong>{t.name}</strong><div className="small muted">Arrived {fmtTime(t.arrivedAt)} · {maskPhone(t.phone)}{needsReview(t) && <> · <strong style={{ color: 'var(--amber-d)' }}>Needs review</strong></>}</div></td>
                                <td>{SERVICES[t.service].short}</td>
                                <td><PriorityBadge priority={t.priority} />{isBoosted(t, now) && <div className="small muted">Fairness step</div>}</td>
                                                                <td className="num">{est}</td>
                                <td><StatusBadge status={t.status} /> <SyncBadge pending={c.pendingTickets.has(t.id)} /></td>
                                <td>{quick && <button type="button" className="btn small secondary" onClick={(e) => { e.stopPropagation(); act(quick[0], t); }} data-testid={`quick-${t.number}`}>{quick[1]}</button>}</td>
                              </tr>
                            );
                          })}
                        </Fragment>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="qcards" style={{ padding: 12 }}>
                  {groups.map(([title, list]) => (
                    <div key={title} style={{ display: 'grid', gap: 10 }}>
                      <div className="sep-card">{title} ({list.length})</div>
                      {list.map((t) => {
                        const { est } = rowCells(t);
                        return (
                          <button key={t.id} type="button" className={`qcard ${tone(t)}`} onClick={() => setOpenId(t.id)} data-testid={`card-${t.number}`}>
                            <span className="qnum">{t.number}</span>
                            <span className="meta"><span className="name">{t.name}</span><PriorityBadge priority={t.priority} /><StatusBadge status={t.status} /><SyncBadge pending={c.pendingTickets.has(t.id)} /></span>
                            <span className="sub">{SERVICES[t.service].short} · arrived {fmtTime(t.arrivedAt)} · est. {est}{needsReview(t) ? ' · needs review' : ''}</span>
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
          <label style={{ display: 'inline-flex', gap: 10, alignItems: 'center', marginTop: 12, minHeight: 44 }}>
            <input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} style={{ width: 22, height: 22 }} /> Show completed visits ({stats.completed})
          </label>
        </section>

        <aside className="stack-gap" aria-label="Clinic tools">
          <section className="card" aria-labelledby="act-title">
            <h2 id="act-title" style={{ fontSize: '1.15rem' }}>Recent activity</h2>
            {feed.length === 0 ? <p className="muted">Nothing has happened yet.</p> : (
              <ul className="feed" data-testid="feed" tabIndex={0} aria-label="Recent activity list">
                {feed.map((a, i) => <li key={`${a.ts}-${i}`} className={a.kind === 'conflict' ? 'conflict' : ''}><time>{fmtTime(a.ts)}</time><span>{a.text}</span></li>)}
              </ul>
            )}
            <p className="small muted" style={{ margin: '12px 0 0' }}>{c.pendingCount ? `${c.pendingCount} change${c.pendingCount === 1 ? '' : 's'} saved on this device, waiting to sync.` : c.lastSyncedAt ? `Last sync ${ago(c.lastSyncedAt, now)}.` : 'Everything is synced.'}</p>
          </section>

          <section className="card" aria-labelledby="staff-title">
            <h2 id="staff-title" style={{ fontSize: '1.15rem' }}>Staff on duty</h2>
            <p className="small muted">Used in wait estimates. Update it when staffing changes.</p>
            {SERVICE_IDS.map((s) => {
              const n = staffOnDuty(state, clinicId, s);
              const set = (v) => c.store.dispatch('staff', { clinicId, service: s, count: v }, { by: 'Staff' }).catch((e) => toast({ tone: 'error', title: 'Not saved', text: e.message }));
              return (
                <div key={s} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 8 }}>
                  <span id={`staff-${s}`}>{SERVICES[s].short}</span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }} role="group" aria-labelledby={`staff-${s}`}>
                    <button type="button" className="icon-btn" style={{ border: '2px solid var(--line-strong)' }} aria-label={`Fewer staff for ${SERVICES[s].short}`} onClick={() => set(n - 1)} disabled={n <= 1}>&minus;</button>
                    <strong className="num" style={{ minWidth: 24, textAlign: 'center' }} aria-live="polite">{n}</strong>
                    <button type="button" className="icon-btn" style={{ border: '2px solid var(--line-strong)' }} aria-label={`More staff for ${SERVICES[s].short}`} onClick={() => set(n + 1)} disabled={n >= 8}>+</button>
                  </span>
                </div>
              );
            })}
          </section>

          <AssistantPanel state={state} clinicId={clinicId} now={now} snapshot={c} />

          <details className="card" style={{ padding: '14px 20px' }}>
            <summary style={{ cursor: 'pointer', fontWeight: 700, minHeight: 32 }}>How the queue is ordered</summary>
            <p className="small muted" style={{ marginTop: 10 }}>Staff-assisted priority guidance, not a medical assessment. Staff can override anything.</p>
            <ol style={{ paddingLeft: 20, margin: '0 0 8px' }}>
              {PRIORITY_IDS.map((p) => <li key={p}><strong>{PRIORITIES[p].label}.</strong> <span className="muted">{PRIORITIES[p].rule}</span></li>)}
            </ol>
            <p className="small muted" style={{ margin: 0 }}>Fairness step: after {FAIRNESS_AFTER_MIN} minutes of waiting, a patient moves up one group (never into urgent). Wait estimate = patients ahead × average visit time ÷ staff on duty.</p>
          </details>
        </aside>
      </div>

      <PatientDrawer ticket={drawerTicket} state={state} now={now} pending={drawerTicket ? c.pendingTickets.has(drawerTicket.id) : false}
        onClose={() => setOpenId(null)} onAction={act} />
      <WalkIn open={walk} onClose={() => setWalk(false)} clinicId={clinicId} onCreate={addWalkIn} />
    </div>
  );
}
