export function fmtTime(ts) {
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
}
export function minutesAgo(ts, now) {
  return Math.max(0, Math.round((now - ts) / 60000));
}
export function ago(ts, now) {
  const m = minutesAgo(ts, now);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  return `${h} h ${m % 60} min ago`;
}
export function addMinutes(ts, min) { return ts + min * 60000; }
