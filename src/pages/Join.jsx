import { useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useCare, useToast, rememberTicket, useClinicChoice } from '../hooks/useCare.jsx';
import { CLINICS, CLINIC_IDS, SERVICES, SERVICE_IDS, PRIORITIES, PRIORITY_IDS, DEFAULT_CLINIC } from '../lib/config.js';
import { previewNewTicket, formatWait, clinicStats, openTicketsForPhone } from '../lib/queue.js';
import { isValidPhone, normalizePhone } from '../lib/phone.js';
import Icon from '../components/Icon.jsx';

export default function Join() {
  const c = useCare();
  const toast = useToast();
  const nav = useNavigate();
  const [clinicId, setClinic] = useClinicChoice(DEFAULT_CLINIC);
  const [service, setService] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [priority, setPriority] = useState('standard');
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const summaryRef = useRef(null);

  const { state, now } = c;
  const clinicLive = useMemo(() => Object.fromEntries(CLINIC_IDS.map((id) => [id, clinicStats(state, id, now)])), [state, now]);
  const preview = (svc) => previewNewTicket(state, { clinicId, service: svc, priority }, now);

  function validate() {
    const e = {};
    if (!service) e.service = 'Choose a service.';
    const n = name.trim();
    if (n.length < 2) e.name = 'Enter a first name or nickname (at least 2 letters).';
    else if (n.length > 24) e.name = 'Use 24 letters or fewer.';
    if (!phone.trim()) e.phone = 'Enter your phone number so we can send queue updates.';
    else if (!isValidPhone(phone)) e.phone = 'Enter a phone number with 7 to 15 digits, for example 0800 123 4567.';
    return e;
  }

  const dupes = service && isValidPhone(phone) ? openTicketsForPhone(state, phone).filter((t) => t.clinicId === clinicId && t.service === service) : [];

  async function submit(ev) {
    ev.preventDefault();
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) { setTimeout(() => summaryRef.current?.focus(), 0); return; }
    if (dupes.length) return;
    setBusy(true);
    try {
      const ticketId = `t-${(globalThis.crypto?.randomUUID?.() || Date.now().toString(36))}`;
      await c.store.dispatch('join', { ticketId, clinicId, service, name: name.trim(), phone: normalizePhone(phone), priority, source: 'web' }, { by: 'Patient' });
      rememberTicket(ticketId);
      nav(`/ticket/${ticketId}`);
    } catch (err) {
      toast({ tone: 'error', title: 'Your ticket was not created', text: err.message });
    } finally { setBusy(false); }
  }

  const errList = Object.entries(errors);

  return (
    <div className="wrap page" style={{ maxWidth: 760 }}>
      <div className="page-head">
        <div>
          <h1>Join a queue</h1>
          <p>Get a ticket and an estimated wait. It takes about a minute.</p>
        </div>
        <Link className="btn secondary small" to="/ticket">Find my ticket</Link>
      </div>

      <form onSubmit={submit} noValidate aria-describedby={errList.length ? 'error-summary' : undefined}>
        {errList.length > 0 && (
          <div id="error-summary" ref={summaryRef} tabIndex={-1} role="alert" className="notice urgent" style={{ marginBottom: 20 }}>
            <Icon name="alert" />
            <div>
              <strong>Please fix {errList.length === 1 ? 'one thing' : `${errList.length} things`} to continue:</strong>
              <ul style={{ margin: '4px 0 0', paddingLeft: 20 }}>{errList.map(([k, m]) => <li key={k}><a href={`#f-${k}`}>{m}</a></li>)}</ul>
            </div>
          </div>
        )}

        <fieldset>
          <legend className="legend">Which clinic?</legend>
          <div className="choice-list">
            {CLINIC_IDS.map((id) => {
              const live = clinicLive[id];
              return (
                <label key={id} className="choice">
                  <input type="radio" name="clinic" value={id} checked={clinicId === id} onChange={() => setClinic(id)} />
                  <span className="mark" aria-hidden="true" />
                  <span className="body"><span className="title">{CLINICS[id].name}</span><span className="sub">{CLINICS[id].area}. Open {CLINICS[id].hours}.</span></span>
                  <span className="side">{live.waiting} waiting</span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <fieldset id="f-service" aria-describedby={errors.service ? 'e-service' : undefined}>
          <legend className="legend">What do you need?</legend>
          <div className="choice-list">
            {SERVICE_IDS.map((id) => {
              const p = preview(id);
              return (
                <label key={id} className="choice">
                  <input type="radio" name="service" value={id} checked={service === id} onChange={() => setService(id)} />
                  <span className="mark" aria-hidden="true" />
                  <span className="body"><span className="title">{SERVICES[id].label}</span><span className="sub">{p.position === 1 ? 'No one waiting ahead' : `${p.position - 1} waiting ahead`}</span></span>
                  <span className="side">{formatWait(p.waitMin)}<br />(estimate)</span>
                </label>
              );
            })}
          </div>
          {errors.service && <p id="e-service" className="error-text"><Icon name="alert" />{errors.service}</p>}
        </fieldset>

        <div className="field">
          <label className="lbl" htmlFor="f-name">First name or nickname</label>
          <p className="hint">Staff will call this name. You do not need your full name.</p>
          <input id="f-name" type="text" autoComplete="given-name" value={name} onChange={(e) => setName(e.target.value)}
            aria-invalid={errors.name ? 'true' : undefined} aria-describedby={errors.name ? 'e-name' : undefined} maxLength={40} />
          {errors.name && <p id="e-name" className="error-text"><Icon name="alert" />{errors.name}</p>}
        </div>

        <div className="field">
          <label className="lbl" htmlFor="f-phone">Phone number</label>
          <p className="hint">We only use it to text you queue updates. Staff see only the last 4 digits.</p>
          <input id="f-phone" type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)}
            aria-invalid={errors.phone ? 'true' : undefined} aria-describedby={errors.phone ? 'e-phone' : undefined} placeholder="0800 123 4567" />
          {errors.phone && <p id="e-phone" className="error-text"><Icon name="alert" />{errors.phone}</p>}
        </div>

        <fieldset>
          <legend className="legend">Priority group</legend>
          <p className="hint">Staff-assisted priority guidance. Choose the group that fits. Clinic staff review it and make the final decision.</p>
          <div className="choice-list">
            {PRIORITY_IDS.map((id) => (
              <label key={id} className={`choice ${id === 'urgent' ? 'urgent' : ''}`}>
                <input type="radio" name="priority" value={id} checked={priority === id} onChange={() => setPriority(id)} />
                <span className="mark" aria-hidden="true" />
                <span className="body"><span className="title">{PRIORITIES[id].label}</span><span className="sub">{PRIORITIES[id].help}</span></span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="notice urgent" role="note" style={{ marginBottom: 20 }}>
          <Icon name="alert" />
          <p><strong>Is this an emergency?</strong> Do not wait for a ticket. Tell clinic staff straight away or call your local emergency number. CareFlow is a queue tool. It does not assess your health and cannot replace a health worker.</p>
        </div>

        {dupes.length > 0 && (
          <div className="notice warn" role="alert" style={{ marginBottom: 20 }}>
            <Icon name="info" />
            <p>This phone number already has ticket <strong>{dupes[0].number}</strong> for this service. <Link to={`/ticket/${dupes[0].id}`}>View that ticket</Link> instead of joining twice.</p>
          </div>
        )}

        {!c.online && (
          <div className="notice warn" style={{ marginBottom: 20 }}>
            <Icon name="offline" />
            <p>You are offline. Your ticket will be saved on this device and confirmed when the connection returns.</p>
          </div>
        )}

        <p className="small muted">Privacy: we keep only your first name or nickname, your phone number, and your clinic and service. No medical details, no ID numbers. This is a demo with fictional data.</p>
        <button type="submit" className="btn big" disabled={busy || dupes.length > 0} style={{ width: '100%' }}>{busy ? 'Creating your ticket...' : 'Get my ticket'}</button>
      </form>
    </div>
  );
}
