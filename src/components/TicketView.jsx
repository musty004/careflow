import { PriorityBadge } from './Badges.jsx';

// The paper ticket. Used live on the patient page and as an example on the landing page.
export default function TicketView({ clinic, number, service, priority, facts, onNavy, children, label }) {
  return (
    <article className={`ticket ${onNavy ? 'on-navy' : ''}`} aria-label={label || `Queue ticket ${number}`}>
      <div className="t-main">
        <p className="t-clinic">{clinic}</p>
        <div className="t-number" aria-label={`Ticket number ${number}`}>{number}</div>
        <div className="t-row">
          <span className="badge neutral">{service}</span>
          {priority && <PriorityBadge priority={priority} />}
          {children}
        </div>
      </div>
      <div className="t-stub">
        <dl className="t-facts">
          {facts.map((f) => (
            <div key={f.k}>
              <dt>{f.k}</dt>
              <dd>{f.v}{f.sub && <small>{f.sub}</small>}</dd>
            </div>
          ))}
        </dl>
      </div>
    </article>
  );
}
