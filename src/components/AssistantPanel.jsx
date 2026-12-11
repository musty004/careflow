import { useState } from 'react';
import { answer, SUGGESTIONS } from '../lib/assistant.js';
import Icon from './Icon.jsx';

export default function AssistantPanel({ state, clinicId, now, snapshot }) {
  const [q, setQ] = useState('');
  const [log, setLog] = useState(null);

  function ask(text) {
    const res = answer(text, { state, clinicId, now, snapshot, pendingOps: snapshot.pendingOps });
    setLog({ q: text, ...res });
  }

  return (
    <section className="card assistant" aria-labelledby="ai-title">
      <div className="btn-row" style={{ alignItems: 'center', gap: 8, marginBottom: 6 }}>
        <h2 id="ai-title" style={{ fontSize: '1.15rem', margin: 0 }}>Operations assistant</h2>
        <span className="badge ok">AI assistant</span>
      </div>
      <p className="small muted" style={{ margin: 0 }}>Answers only from this clinic&rsquo;s queue data on this device. It never gives medical advice and says when it does not know.</p>
      <div className="chips" role="group" aria-label="Suggested questions">
        {SUGGESTIONS.slice(0, 4).map((s) => <button key={s} type="button" className="chip" onClick={() => { setQ(s); ask(s); }}>{s}</button>)}
      </div>
      <form onSubmit={(e) => { e.preventDefault(); if (q.trim()) ask(q); }} aria-label="Ask the assistant">
        <label className="sr-only" htmlFor="ai-q">Ask a question about the queue</label>
        <input id="ai-q" type="text" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask about today's queue" />
        <button className="btn" type="submit">Ask</button>
      </form>
      {log && (
        <div style={{ marginTop: 14 }} aria-live="polite" data-testid="ai-answer">
          <p className="small muted" style={{ margin: '0 0 6px' }}><Icon name="user" className="icon" /> {log.q}</p>
          <div className={`answer ${log.kind || ''}`}>{log.answer}</div>
          <p className="src"><strong>How this was worked out:</strong> {log.source}</p>
        </div>
      )}
    </section>
  );
}
