import { PRIORITIES, STATUSES } from '../lib/config.js';
import Icon from './Icon.jsx';

export function PriorityBadge({ priority }) {
  const p = PRIORITIES[priority];
  return <span className={`badge ${p.tone}`}>{p.label}</span>;
}

export function StatusBadge({ status }) {
  const tone = { waiting: 'neutral', called: 'high', in_consultation: 'ok', completed: 'ok', skipped: 'neutral', absent: 'neutral' }[status];
  return <span className={`badge ${tone}`}>{STATUSES[status].label}</span>;
}

export function SyncBadge({ pending }) {
  if (!pending) return null;
  return <span className="badge sync" title="Saved on this device. Waiting to sync."><Icon name="offline" className="icon" />Awaiting sync</span>;
}
