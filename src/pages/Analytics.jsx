import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useCare, useClinicChoice } from '../hooks/useCare.jsx';
import { CLINICS, CLINIC_IDS, SERVICES, SERVICE_IDS, DEFAULT_CLINIC } from '../lib/config.js';
import { clinicStats, waitingTrend } from '../lib/queue.js';
import { fmtTime } from '../lib/time.js';

function useWidth(ref) {
  const [w, setW] = useState(640);
  useEffect(() => {
    if (!ref.current) return undefined;
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, [ref]);
  return w;
}

function TrendChart({ points, clinicName }) {
  const box = useRef(null);
  const W = useWidth(box);
  const H = 280;
  const small = W < 520;
  const m = { l: small ? 30 : 38, r: 16, t: 20, b: 32 };
  const [hover, setHover] = useState(null);
  const max = Math.max(4, ...points.map((p) => p.n));
  const top = Math.ceil(max / 4) * 4;
  const x = (i) => m.l + (i * (W - m.l - m.r)) / Math.max(1, points.length - 1);
  const y = (v) => H - m.b - (v / top) * (H - m.t - m.b);
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.n).toFixed(1)}`).join('');
  const area = `${line}L${x(points.length - 1)} ${y(0)}L${x(0)} ${y(0)}Z`;
  const ticks = [0, top / 4, top / 2, (top * 3) / 4, top];
  const last = points.length - 1;

  function move(e) {
    const r = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - r.left;
    const i = Math.round(((px - m.l) / (W - m.l - m.r)) * last);
    setHover(Math.max(0, Math.min(last, i)));
  }

  return (
    <div className="figwrap" ref={box}>
      <svg className="fig" width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Line chart of patients waiting at ${clinicName} over the last 8 hours. Now: ${points[last].n} waiting. Use the table view for exact numbers.`}
        onPointerMove={move} onPointerLeave={() => setHover(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={m.l} x2={W - m.r} y1={y(t)} y2={y(t)} stroke="#e1e8ed" strokeWidth="1" />
            <text x={m.l - 8} y={y(t) + 4} textAnchor="end" fontSize="12" fill="#51647a">{Math.round(t)}</text>
          </g>
        ))}
        {points.map((p, i) => (i % (small ? 4 : 2) === 0) && (
          <text key={p.t} x={x(i)} y={H - 10} textAnchor="middle" fontSize="12" fill="#51647a">{fmtTime(p.t)}</text>
        ))}
        <path d={area} fill="#0f766e" opacity="0.12" />
        <path d={line} fill="none" stroke="#0f766e" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={x(last)} cy={y(points[last].n)} r="5" fill="#0f766e" stroke="#fff" strokeWidth="2" />
        <text x={x(last) - 10} y={y(points[last].n) - 12} textAnchor="end" fontSize="13" fontWeight="700" fill="#0e2a47">Now: {points[last].n}</text>
        {hover !== null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={m.t} y2={y(0)} stroke="#0e2a47" strokeWidth="1" strokeDasharray="3 3" />
            <circle cx={x(hover)} cy={y(points[hover].n)} r="5" fill="#0e2a47" stroke="#fff" strokeWidth="2" />
          </g>
        )}
      </svg>
      {hover !== null && (
        <div className="tooltip" style={{ left: Math.min(Math.max(x(hover), 60), W - 60), top: y(points[hover].n) }}>
          {fmtTime(points[hover].t)}: {points[hover].n} waiting
        </div>
      )}
    </div>
  );
}

export default function Analytics() {
  const c = useCare();
  const [clinicId, setClinic] = useClinicChoice(DEFAULT_CLINIC);
  const [table, setTable] = useState(false);
  const { state, now } = c;
  const stats = useMemo(() => clinicStats(state, clinicId, now), [state, clinicId, now]);
  const trend = useMemo(() => waitingTrend(state, clinicId, now), [state, clinicId, now]);
  const maxSvc = Math.max(1, ...SERVICE_IDS.map((s) => stats.byService[s].total));
  const open = stats.waiting + stats.active;
  const total = Math.max(1, stats.completed + open + stats.skipped + stats.absent);

  const hourly = useMemo(() => {
    const rows = {};
    for (const id of state.order) {
      const t = state.tickets[id];
      if (t.clinicId !== clinicId) continue;
      const h = new Date(t.arrivedAt).getHours();
      rows[h] = rows[h] || { arrivals: 0, waits: [] };
      rows[h].arrivals += 1;
      if (t.calledAt) rows[h].waits.push((t.calledAt - t.arrivedAt) / 60000);
    }
    return Object.entries(rows).sort((a, b) => a[0] - b[0]).map(([h, r]) => ({ h: Number(h), arrivals: r.arrivals, avg: r.waits.length ? Math.round(r.waits.reduce((a, b) => a + b, 0) / r.waits.length) : null }));
  }, [state, clinicId]);

  return (
    <div className="wrap page">
      <div className="page-head">
        <div><h1>Analytics</h1><p>{CLINICS[clinicId].name}. Simple numbers a clinic manager can act on.</p></div>
        <div className="btn-row">
          <label className="sr-only" htmlFor="a-clinic">Clinic</label>
          <select id="a-clinic" value={clinicId} onChange={(e) => setClinic(e.target.value)}>{CLINIC_IDS.map((id) => <option key={id} value={id}>{CLINICS[id].name}</option>)}</select>
          <Link className="btn secondary" to="/clinic">Back to dashboard</Link>
        </div>
      </div>

      <div className="stats" role="group" aria-label="Key numbers">
        <div className="stat"><div className="v num" data-testid="an-served">{stats.completed}</div><div className="k">Patients served today</div></div>
        <div className="stat"><div className="v num">{stats.avgWait === null ? '—' : `${stats.avgWait} min`}</div><div className="k">Average waiting time</div></div>
        <div className="stat"><div className="v num">{stats.peakHour === null ? '—' : `${String(stats.peakHour).padStart(2, '0')}:00`}</div><div className="k">Peak period{stats.peakHour !== null ? ` (${stats.peakCount} arrivals)` : ''}</div></div>
        <div className="stat"><div className="v num">{stats.total}</div><div className="k">Patients joined today</div></div>
      </div>

      <div className="grid" style={{ gridTemplateColumns: 'minmax(0, 1fr)' }}>
        <section className="card" aria-labelledby="trend-t">
          <div className="page-head" style={{ marginBottom: 8 }}>
            <div><h2 id="trend-t" style={{ fontSize: '1.3rem', margin: 0 }}>{table ? 'Hourly arrivals and waits' : 'Patients waiting over the day'}</h2>
              <p className="small">{table ? 'Average wait is the time from arriving to being called.' : 'Counted every 30 minutes for the last 8 hours.'}</p></div>
            <button type="button" className="btn secondary small" onClick={() => setTable(!table)} aria-pressed={table}>{table ? 'View as chart' : 'View as table'}</button>
          </div>
          {table ? (
            <div style={{ overflowX: 'auto' }}>
              <table className="plain" data-testid="trend-table">
                <thead><tr><th>Hour</th><th className="r">Arrivals</th><th className="r">Average wait</th></tr></thead>
                <tbody>{hourly.map((r) => <tr key={r.h}><td>{String(r.h).padStart(2, '0')}:00</td><td className="r num">{r.arrivals}</td><td className="r num">{r.avg === null ? 'No visits yet' : `${r.avg} min`}</td></tr>)}</tbody>
              </table>
            </div>
          ) : <TrendChart points={trend} clinicName={CLINICS[clinicId].name} />}
        </section>

        <div className="grid cols-2">
          <section className="card" aria-labelledby="cw-t">
            <h2 id="cw-t" style={{ fontSize: '1.3rem' }}>Completed versus waiting</h2>
            <div className="split" role="img" aria-label={`${stats.completed} completed, ${open} waiting or being seen, ${stats.skipped + stats.absent} skipped or absent`}>
              <span style={{ width: `${(stats.completed / total) * 100}%`, background: '#0f766e' }} />
              <span style={{ width: `${(open / total) * 100}%`, background: '#2c6ea5' }} />
              <span style={{ width: `${((stats.skipped + stats.absent) / total) * 100}%`, background: '#9fb0be' }} />
            </div>
            <ul style={{ listStyle: 'none', padding: 0, margin: '14px 0 0', display: 'grid', gap: 6 }}>
              <li><span className="badge ok">Completed</span> <strong className="num">{stats.completed}</strong></li>
              <li><span className="badge standard">Waiting or being seen</span> <strong className="num">{open}</strong></li>
              <li><span className="badge neutral">Skipped or absent</span> <strong className="num">{stats.skipped + stats.absent}</strong></li>
            </ul>
          </section>
          <section className="card" aria-labelledby="sd-t">
            <h2 id="sd-t" style={{ fontSize: '1.3rem' }}>Service distribution</h2>
            {SERVICE_IDS.map((s) => (
              <div className="bar-row" key={s}>
                <span>{SERVICES[s].short}</span>
                <span className="bar-track" role="img" aria-label={`${SERVICES[s].short}: ${stats.byService[s].total} patients`}><span className="bar-fill" style={{ display: 'block', width: `${(stats.byService[s].total / maxSvc) * 100}%` }} /></span>
                <strong className="num">{stats.byService[s].total}</strong>
              </div>
            ))}
            <p className="small muted" style={{ margin: 0 }}>Patients who joined today, by service.</p>
          </section>
        </div>
      </div>
      <p className="small muted" style={{ marginTop: 20 }}>These numbers are calculated from the demo data on this device. They are not measured results from a real clinic.</p>
    </div>
  );
}
