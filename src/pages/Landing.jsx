import { Link } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import TicketView from '../components/TicketView.jsx';
import { APP } from '../lib/config.js';
import { fmtTime } from '../lib/time.js';

function HowItWorks() {
  // A plain picture of the idea: phones -> a line of tickets -> the clinic door.
  const people = [0, 1, 2, 3, 4];
  return (
    <svg className="how" viewBox="0 0 900 290" role="img" aria-labelledby="how-t how-d">
      <title id="how-t">How the queue works</title>
      <desc id="how-d">A patient joins from a phone, waits wherever they are while their ticket moves forward, and is called when it is their turn at the clinic.</desc>
      <rect x="0" y="0" width="900" height="290" rx="20" fill="#e9f1ef" />
      {/* phones */}
      <g transform="translate(40 40)">
        <rect x="0" y="12" width="70" height="140" rx="12" fill="#0e2a47" />
        <rect x="8" y="26" width="54" height="86" rx="6" fill="#dfe9d9" />
        <text x="35" y="58" textAnchor="middle" fontSize="11" fill="#16241a" fontFamily="monospace">1 Join</text>
        <text x="35" y="76" textAnchor="middle" fontSize="11" fill="#16241a" fontFamily="monospace">2 Check</text>
        <circle cx="35" cy="132" r="8" fill="#22364b" />
        <rect x="100" y="0" width="76" height="152" rx="14" fill="#173b63" />
        <rect x="108" y="12" width="60" height="120" rx="8" fill="#fff" />
        <rect x="116" y="22" width="44" height="30" rx="5" fill="#0f766e" />
        <text x="138" y="43" textAnchor="middle" fontSize="16" fontWeight="800" fill="#fff" fontFamily="'Big Shoulders Display', Impact, sans-serif">G-014</text>
        <rect x="116" y="62" width="44" height="6" rx="3" fill="#d3dde4" />
        <rect x="116" y="76" width="34" height="6" rx="3" fill="#d3dde4" />
        <text x="88" y="214" textAnchor="middle" fontSize="15" fontWeight="700" fill="#0e2a47">Join from any phone</text>
      </g>
      {/* the line */}
      <g transform="translate(300 40)">
        <line x1="0" y1="110" x2="330" y2="110" stroke="#9fb6c6" strokeWidth="3" strokeDasharray="2 10" strokeLinecap="round" />
        {people.map((i) => (
          <g key={i} transform={`translate(${i * 70} 40)`}>
            <circle cx="22" cy="22" r="16" fill={i === 0 ? '#f2a93b' : '#2c6ea5'} />
            <rect x="4" y="42" width="36" height="46" rx="16" fill={i === 0 ? '#f2a93b' : '#2c6ea5'} opacity={i === 0 ? 1 : 0.85 - i * 0.1} />
            <text x="22" y="108" textAnchor="middle" fontSize="13" fontWeight="800" fill="#0e2a47" fontFamily="'Big Shoulders Display', Impact, sans-serif">{`G-0${14 + i}`}</text>
          </g>
        ))}
        <text x="165" y="176" textAnchor="middle" fontSize="15" fontWeight="700" fill="#0e2a47">Wait where you are. Know when to arrive.</text>
      </g>
      {/* clinic */}
      <g transform="translate(700 42)">
        <rect x="0" y="40" width="150" height="110" rx="8" fill="#0e2a47" />
        <rect x="0" y="28" width="150" height="20" rx="6" fill="#0f766e" />
        <rect x="56" y="88" width="38" height="62" rx="4" fill="#f2a93b" />
        <rect x="14" y="62" width="28" height="22" rx="3" fill="#dfe9d9" />
        <rect x="108" y="62" width="28" height="22" rx="3" fill="#dfe9d9" />
        <rect x="22" y="2" width="106" height="30" rx="6" fill="#fff" stroke="#0e2a47" strokeWidth="2" />
        <text x="75" y="22" textAnchor="middle" fontSize="15" fontWeight="800" fill="#0e2a47" fontFamily="'Big Shoulders Display', Impact, sans-serif">NOW G-013</text>
        <text x="75" y="214" textAnchor="middle" fontSize="15" fontWeight="700" fill="#0e2a47">Come when called</text>
      </g>
    </svg>
  );
}

export default function Landing() {
  const arrive = fmtTime(Date.now() + 20 * 60000);
  return (
    <>
      <section className="hero on-dark" aria-labelledby="hero-title">
        <div className="wrap">
          <div>
            <h1 id="hero-title">{APP.tagline}</h1>
            <p className="lead"><strong>No smartphone. No constant internet. No unnecessary waiting.</strong></p>
            <p className="support">{APP.support}</p>
            <div className="btn-row">
              <Link className="btn light big" to="/join">Join a queue</Link>
              <Link className="btn outline-light big" to="/clinic">Open clinic dashboard</Link>
              <Link className="btn outline-light big" to="/simulator">Try SMS/USSD simulator</Link>
            </div>
            <p className="message"><Icon name="signal" />Built for communities with unreliable internet</p>
          </div>
          <div className="hero-ticket">
            <TicketView
              onNavy clinic="Sunrise Community Clinic" number="G-014" service="General consultation"
              label="Example queue ticket"
              facts={[
                { k: 'Position in line', v: '5', sub: 'Estimate' },
                { k: 'Estimated wait', v: '35 min', sub: 'Estimates can change' },
                { k: 'Plan to arrive', v: `around ${arrive}`, sub: '15 minutes before your turn' },
                { k: 'Status', v: 'Waiting', sub: 'We will text you when it is near' },
              ]}
            ><span className="badge standard">Example ticket</span></TicketView>
          </div>
        </div>
      </section>

      <section className="band" aria-labelledby="impact-title">
        <div className="wrap">
          <h2 id="impact-title">Fewer hours in the waiting room</h2>
          <div className="impact">
            <div className="card">
              <div className="glyph" style={{ background: 'var(--amber-tint)', color: 'var(--amber-d)' }}><Icon name="clock" className="" /></div>
              <h3>Fewer hours lost waiting</h3>
              <p>Patients get a ticket number and a realistic estimate, so they can plan when to arrive instead of sitting at the clinic all day.</p>
            </div>
            <div className="card">
              <div className="glyph" style={{ background: 'var(--blue-tint)', color: 'var(--blue-d)' }}><Icon name="basicphone" className="" /></div>
              <h3>Works with basic phones</h3>
              <p>Join and check your place by simple text menus, no smartphone and no data plan needed. The demo includes a clearly labelled simulator.</p>
            </div>
            <div className="card">
              <div className="glyph" style={{ background: 'var(--teal-tint)', color: 'var(--teal-d)' }}><Icon name="cloudoff" className="" /></div>
              <h3>Keeps working offline</h3>
              <p>If the clinic&rsquo;s internet drops, staff keep managing the queue. Changes are saved on the device and sync when the connection returns.</p>
            </div>
          </div>
          <p className="small muted" style={{ marginTop: 16 }}>These describe what CareFlow is designed to do. This prototype has not been tested in a live clinic, and we do not claim measured results.</p>
        </div>
      </section>

      <section className="band white" aria-labelledby="how-title">
        <div className="wrap">
          <h2 id="how-title">How the queue works</h2>
          <HowItWorks />
          <div className="how-steps">
            <div><h3>Join in a minute</h3><p>Use the web form, or dial a short code from any phone. Pick a clinic and a service. That is all.</p></div>
            <div><h3>See where you stand</h3><p>Your ticket shows your position and an estimated wait. Staff-assisted priority guidance keeps it fair, and staff can always override.</p></div>
            <div><h3>Come when it is near</h3><p>A text tells you when your turn is close. Staff see everyone in one simple list, online or not.</p></div>
          </div>
        </div>
      </section>

      <section className="band">
        <div className="wrap">
          <div className="community"><Icon name="signal" className="icon" />Built for communities with unreliable internet. Everything on this site keeps working when the connection does not.</div>
          <div className="btn-row" style={{ marginTop: 24 }}>
            <Link className="btn" to="/join">Join a queue</Link>
            <Link className="btn secondary" to="/ticket">Find my ticket</Link>
            <Link className="btn secondary" to="/help">How CareFlow works</Link>
          </div>
        </div>
      </section>
    </>
  );
}
