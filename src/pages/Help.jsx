import { Link } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { PRIORITIES, PRIORITY_IDS, FAIRNESS_AFTER_MIN } from '../lib/config.js';

export default function Help() {
  return (
    <div className="wrap page">
      <div className="page-head"><div><h1>Help and about</h1><p>What CareFlow does, what it does not do, and how it works offline.</p></div></div>
      <div className="twocol">
        <section className="card prose">
          <h2 style={{ marginTop: 0 }}>What CareFlow does</h2>
          <p>CareFlow helps patients know when to arrive and helps clinics manage queues fairly, even with unreliable internet.</p>
          <ul>
            <li>Patients join a clinic queue on the web or through a simple text-menu flow, and get a ticket with an estimated wait.</li>
            <li>Staff see everyone in one simple list, call the next patient, and complete, skip or mark patients absent.</li>
            <li>Staff-assisted priority guidance puts urgent cases, pregnant patients, children, elderly patients and people with disability ahead of standard visits. Staff can always override it.</li>
            <li>The clinic keeps working when the internet drops, then syncs when it returns.</li>
          </ul>
        </section>
        <section className="card prose">
          <h2 style={{ marginTop: 0 }}>What CareFlow does not do</h2>
          <div className="notice urgent" style={{ marginBottom: 12 }}><Icon name="alert" /><p><strong>It does not diagnose anyone.</strong> It is not an electronic medical record and it cannot replace a health worker. In an emergency, tell clinic staff or call your local emergency number.</p></div>
          <ul>
            <li>It does not give medical advice. The operations assistant only answers questions about queue numbers.</li>
            <li>Priority groups are guidance for ordering a queue. <strong>Staff remain responsible for every clinical decision.</strong></li>
            <li>Wait times are estimates, not promises. They change as the queue moves.</li>
            <li>It stores no diagnoses, medicines, ID numbers or bank details. Only a first name or nickname, a phone number, and queue details.</li>
            <li>This is a prototype with fictional demo data. It has not been tested in a real clinic.</li>
          </ul>
        </section>
        <section className="card prose">
          <h2 style={{ marginTop: 0 }}>How offline sync works</h2>
          <ol>
            <li>Every change (a patient joining, a call, a priority change) is saved first on the device, in its built-in database.</li>
            <li>If the connection is down, you see <strong>Offline</strong> and changes are marked <strong>Awaiting sync</strong>. Nothing is lost on refresh.</li>
            <li>When the connection returns, CareFlow sends the saved changes, fetches what other devices did, and shows <strong>All changes synced</strong>.</li>
            <li>If two devices changed the same patient, both records are kept in order. Any update that no longer makes sense (for example calling someone already completed) is not applied, and the activity feed says so.</li>
          </ol>
          <p className="small muted">To try it: open Demo tools and turn on Simulate offline, or use your browser&rsquo;s offline mode.</p>
        </section>
        <section className="card prose">
          <h2 style={{ marginTop: 0 }}>Connecting real SMS or USSD later</h2>
          <p>The simulator uses the same step-by-step menu logic a real service would. To go live, a telecom or SMS provider (for example through an aggregator) forwards each phone&rsquo;s input to that logic and sends the reply text back. Only a small adapter is needed. No real messages are sent in this demo.</p>
          <p className="small muted" style={{ margin: 0 }}>Real USSD needs a short code and an agreement with a mobile operator, which is outside this prototype.</p>
        </section>
        <section className="card prose" style={{ gridColumn: '1 / -1' }}>
          <h2 style={{ marginTop: 0 }}>How the queue is ordered</h2>
          <p>Staff-assisted priority guidance, applied the same way every time. Within a group, first come, first served.</p>
          <ol>{PRIORITY_IDS.map((p) => <li key={p}><strong>{PRIORITIES[p].label}.</strong> {PRIORITIES[p].rule}</li>)}</ol>
          <p>Fairness step: after {FAIRNESS_AFTER_MIN} minutes of waiting, a patient moves up one group, so standard visits are not stuck behind a steady flow of higher groups. Urgent cases are never created by this step.</p>
          <p>Estimated wait = patients ahead × average visit time for that service ÷ staff on duty, rounded to 5 minutes.</p>
          <div className="btn-row"><Link className="btn" to="/join">Join a queue</Link><Link className="btn secondary" to="/clinic">Open clinic dashboard</Link></div>
        </section>
      </div>
    </div>
  );
}
