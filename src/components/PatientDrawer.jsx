import { useMemo, useState } from 'react';
import { Dialog, ConfirmDialog } from './Dialog.jsx';
import { PriorityBadge, StatusBadge, SyncBadge } from './Badges.jsx';
import Icon from './Icon.jsx';
import { CLINICS, SERVICES, PRIORITIES, PRIORITY_IDS } from '../lib/config.js';
import { queueInfo, formatWait, isBoosted, applyOp } from '../lib/queue.js';
import { fmtTime } from '../lib/time.js';
import { maskPhone } from '../lib/phone.js';

const REASONS = [
  'Staff assessment at the front desk',
  'Patient or family reported a change',
  'Referred by a nurse or clinician',
  'Entered by mistake',
  'Other (staff decision)',
];

function PriorityDialog({ open, ticket, state, now, onCancel, onConfirm, busy }) {
  const [to, setTo] = useState('');
  const [reason, setReason] = useState('');
  const choices = PRIORITY_IDS.filter((p) => p !== ticket.priority);
  const target = to || choices[0];

  const preview = useMemo(() => {
    if (!open) return null;
    const copy = structuredClone(state);
    applyOp(copy, { id: '__p', ts: now, type: 'priority', payload: { ticketId: ticket.id, to: target, reason: 'preview' } });
    return { before: queueInfo(state, ticket.id, now), after: queueInfo(copy, ticket.id, now) };
  }, [open, state, ticket.id, target, now]);

  return (
    <ConfirmDialog open={open} title="Change priority?" confirmLabel="Change priority" busy={busy} disabled={!reason}
      onCancel={onCancel} onConfirm={() => onConfirm(target, reason)}>
      <p style={{ margin: 0 }} className="muted">Priority is staff-assisted guidance. You make the final decision. This change is recorded in the activity log with your reason.</p>
      <div className="field" style={{ margin: 0 }}>
        <label className="lbl" htmlFor="pri-to">New priority for {ticket.number} ({ticket.name})</label>
        <select id="pri-to" value={target} onChange={(e) => setTo(e.target.value)}>
          {choices.map((p) => <option key={p} value={p}>{PRIORITIES[p].label}</option>)}
        </select>
      </div>
      <div className="field" style={{ margin: 0 }}>
        <label className="lbl" htmlFor="pri-reason">Reason (required)</label>
        <select id="pri-reason" value={reason} onChange={(e) => setReason(e.target.value)}>
          <option value="">Choose a reason</option>
          {REASONS.map((r) => <option key={r}>{r}</option>)}
        </select>
      </div>
      {preview && ticket.status === 'waiting' && preview.before.position && preview.after.position && (
        <div className="notice info" role="status"><Icon name="info" /><p>The queue is recalculated. Position changes from <strong>{preview.before.position}</strong> to <strong>{preview.after.position}</strong>.</p></div>
      )}
      {target === 'urgent' && <div className="notice urgent"><Icon name="alert" /><p>Marking urgent puts this patient first. Please check on them in person.</p></div>}
    </ConfirmDialog>
  );
}

export default function PatientDrawer({ ticket, state, now, pending, onClose, onAction }) {
  const [confirm, setConfirm] = useState(null); // 'skip' | 'absent'
  const [prio, setPrio] = useState(false);
  const [busy, setBusy] = useState(false);
  const open = Boolean(ticket);
  const t = ticket;

  async function run(type, extra) {
    setBusy(true);
    try { await onAction(type, t, extra); } finally { setBusy(false); }
  }

  const info = t ? queueInfo(state, t.id, now) : null;
  const status = t?.status;
  const actions = [];
  if (t) {
    if (status === 'waiting') actions.push(['call', 'Call patient', true], ['start', 'Start consultation']);
    if (status === 'called') actions.push(['start', 'Start consultation', true]);
    if (status === 'called' || status === 'in_consultation') actions.push(['complete', 'Complete visit', status === 'in_consultation']);
    if (status === 'skipped' || status === 'absent') actions.push(['requeue', 'Return to queue', true]);
  }

  return (
    <>
      <Dialog open={open && !confirm && !prio} onClose={onClose} variant="drawer" title={t ? `${t.number} · ${t.name}` : ''} id="drawer">
        {t && (
          <>
            <div className="btn-row" style={{ gap: 8 }}>
              <StatusBadge status={t.status} /><PriorityBadge priority={t.priority} /><SyncBadge pending={pending} />
              {isBoosted(t, now) && <span className="badge ok" title="Waited 60 minutes or more">Fairness step applied</span>}
            </div>

            {!t.reviewed && t.priority !== 'standard' && ['waiting', 'called'].includes(t.status) && (
              <div className={`notice ${t.priority === 'urgent' ? 'urgent' : 'warn'}`}>
                <Icon name="flag" />
                <div>
                  <p><strong>Priority reported by the patient: {PRIORITIES[t.reportedPriority].label}.</strong> Staff have not reviewed it yet.</p>
                  <div className="btn-row" style={{ marginTop: 8 }}>
                    <button type="button" className="btn secondary small" onClick={() => run('review')} data-testid="review-priority">Review and keep</button>
                    <button type="button" className="btn secondary small" onClick={() => setPrio(true)}>Change priority</button>
                  </div>
                </div>
              </div>
            )}

            <dl className="dl">
              <dt>Queue number</dt><dd>{t.number}</dd>
              <dt>Patient</dt><dd>{t.name}</dd>
              <dt>Service</dt><dd>{SERVICES[t.service].label}</dd>
              <dt>Priority</dt><dd>{PRIORITIES[t.priority].label}</dd>
              <dt>Arrived</dt><dd>{fmtTime(t.arrivedAt)}</dd>
              <dt>Status</dt><dd>{t.status.replace('_', ' ')}</dd>
              {t.status === 'waiting' && <><dt>Position</dt><dd>{info.position} <span className="muted" style={{ fontWeight: 400 }}>({formatWait(info.waitMin)}, estimate)</span></dd></>}
              <dt>Phone</dt><dd>{maskPhone(t.phone)}</dd>
              <dt>Joined by</dt><dd>{t.source === 'sms' ? 'SMS/USSD (demo)' : t.source === 'staff' ? 'Front desk' : 'Web'}</dd>
              <dt>Clinic</dt><dd>{CLINICS[t.clinicId].name}</dd>
            </dl>

            <div>
              <h3 style={{ fontSize: '1.05rem' }}>Staff actions</h3>
              {actions.length === 0 && t.status === 'completed' && <p className="muted" style={{ margin: 0 }}>This visit is completed. No further actions.</p>}
              <div className="action-grid">
                {actions.map(([type, label, primary]) => (
                  <button key={type} type="button" className={`btn ${primary ? '' : 'secondary'}`} disabled={busy} onClick={() => run(type)} data-testid={`drawer-${type}`}>{label}</button>
                ))}
                {(status === 'waiting' || status === 'called') && <button type="button" className="btn secondary" onClick={() => setConfirm('skip')} data-testid="drawer-skip">Skip patient</button>}
                {(status === 'waiting' || status === 'called') && <button type="button" className="btn secondary" onClick={() => setConfirm('absent')} data-testid="drawer-absent">Mark absent</button>}
                {status !== 'completed' && <button type="button" className="btn secondary" onClick={() => setPrio(true)} data-testid="drawer-priority">Change priority</button>}
              </div>
            </div>

            <div>
              <h3 style={{ fontSize: '1.05rem' }}>Audit history</h3>
              <ul className="audit" data-testid="audit">
                {[...t.audit].reverse().map((a, i) => (
                  <li key={i}><time>{fmtTime(a.ts)}</time><span><strong>{a.actor}:</strong> {a.text}</span></li>
                ))}
              </ul>
            </div>

            <p className="small muted" style={{ margin: 0 }}>
              <Icon name="shield" className="icon" /> Privacy: CareFlow shows only a name, queue details and the last 4 phone digits. It holds no diagnosis, medication or ID data. Demo data only.
            </p>
          </>
        )}
      </Dialog>

      {t && (
        <>
          <ConfirmDialog open={confirm === 'skip'} title="Skip this patient?" confirmLabel="Skip patient" tone="danger"
            onCancel={() => setConfirm(null)} onConfirm={async () => { await run('skip'); setConfirm(null); onClose(); }}>
            <p style={{ margin: 0 }}>{t.number} ({t.name}) moves out of the active queue. You can return them later from the &ldquo;Skipped or absent&rdquo; list. This is recorded in the activity log.</p>
          </ConfirmDialog>
          <ConfirmDialog open={confirm === 'absent'} title="Mark as absent?" confirmLabel="Mark absent" tone="danger"
            onCancel={() => setConfirm(null)} onConfirm={async () => { await run('absent'); setConfirm(null); onClose(); }}>
            <p style={{ margin: 0 }}>Use this when {t.name} did not come when called. They can be returned to the back of their priority group if they arrive. This is recorded in the activity log.</p>
          </ConfirmDialog>
          <PriorityDialog open={prio} ticket={t} state={state} now={now} busy={busy}
            onCancel={() => setPrio(false)}
            onConfirm={async (to, reason) => { await run('priority', { to, reason }); setPrio(false); }} />
        </>
      )}
    </>
  );
}
