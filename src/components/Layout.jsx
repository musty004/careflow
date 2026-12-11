import { useEffect, useState } from 'react';
import { NavLink, Outlet, Link, useLocation } from 'react-router-dom';
import { useCare, useToast } from '../hooks/useCare.jsx';
import { Dialog, ConfirmDialog } from './Dialog.jsx';
import Icon from './Icon.jsx';
import Logo from './Logo.jsx';
import { APP } from '../lib/config.js';

export function ConnectionPill() {
  const c = useCare();
  let cls = 'ok'; let short = 'Online'; let long = 'All changes synced';
  if (!c.online) {
    cls = 'off'; short = 'Offline';
    long = c.pendingCount ? `Saved on this device, ${c.pendingCount} waiting to sync` : 'Saved on this device';
  } else if (c.syncing || c.pendingCount) {
    cls = 'sync'; short = 'Syncing'; long = c.pendingCount ? `${c.pendingCount} to sync` : 'checking for updates';
  }
  return (
    <div className="pill-slot">
      <span className={`pill ${cls}`} role="status" aria-live="polite" data-testid="connection-pill">
        <span className="dot" aria-hidden="true" />
        <span>{short}<span className="long"> &middot; {long}</span></span>
      </span>
    </div>
  );
}

function OfflineBanner() {
  const c = useCare();
  if (c.online) return null;
  const why = { manual: 'You turned on Simulate offline for this tab.', browser: 'This device has no internet connection.', server: 'CareFlow cannot reach the shared record right now.' }[c.offlineReason];
  return (
    <div className="offline-banner" data-testid="offline-banner">
      <div className="wrap">
        <Icon name="offline" />
        <p><strong>You are offline.</strong> {why} Keep working. Every change is saved on this device and will sync automatically when the connection returns.{c.pendingCount ? ` ${c.pendingCount} change${c.pendingCount === 1 ? ' is' : 's are'} waiting to sync.` : ''}</p>
      </div>
    </div>
  );
}

function DemoTools({ open, onClose }) {
  const c = useCare();
  const toast = useToast();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);

  async function doReset() {
    setBusy(true);
    try {
      const r = await c.store.resetDemo();
      toast(r.shared
        ? { title: 'Demo data reset', text: 'Fresh demo clinics are loaded on every open tab.' }
        : { tone: 'warn', title: 'Reset on this device only', text: 'The shared record could not be reached, so only this device was reset.' });
      setConfirm(false); onClose();
    } catch (e) {
      toast({ tone: 'error', title: 'Reset failed', text: e.message });
    } finally { setBusy(false); }
  }

  return (
    <>
      <Dialog open={open && !confirm} onClose={onClose} title="Demo tools" id="demo"
        actions={<button type="button" className="btn secondary" onClick={onClose}>Done</button>}>
        <p className="muted" style={{ margin: 0 }}>CareFlow is running in demo mode with fictional clinics and patients. Nothing here is real patient data.</p>
        <label className="choice" style={{ alignItems: 'center' }}>
          <input type="checkbox" checked={!c.online && c.offlineReason === 'manual'} onChange={(e) => c.store.setSimulatedOffline(e.target.checked)} data-testid="simulate-offline" />
          <span className="mark" aria-hidden="true" style={{ borderRadius: 6 }} />
          <span className="body">
            <span className="title">Simulate offline on this tab</span>
            <span className="sub">Pauses syncing so you can show the offline flow. You can also use your browser&rsquo;s own offline mode.</span>
          </span>
        </label>
        <div>
          <button type="button" className="btn secondary" onClick={() => setConfirm(true)} data-testid="reset-demo">Reset demo data</button>
          <p className="hint" style={{ marginTop: 8 }}>Restores the three demo clinics and clears anything you added. Use this before judging.</p>
        </div>
        <p className="small muted" style={{ margin: 0 }}>Shared record: {c.cloudKind === 'server' ? 'CareFlow demo server' : 'this browser (demo cloud)'}. Saved on this device with {c.storageMode === 'indexeddb' ? 'IndexedDB' : c.storageMode}.</p>
      </Dialog>
      <ConfirmDialog open={confirm} title="Reset all demo data?" confirmLabel="Reset demo data" tone="danger" busy={busy}
        onConfirm={doReset} onCancel={() => setConfirm(false)}>
        <p style={{ margin: 0 }}>This removes every ticket you added and restores the starting demo queue on all open tabs. Unsynced changes on this device will be lost.</p>
      </ConfirmDialog>
    </>
  );
}

const NAV = [
  ['/join', 'Join a queue'],
  ['/clinic', 'Clinic dashboard'],
  ['/clinic/analytics', 'Analytics'],
  ['/simulator', 'SMS/USSD demo'],
  ['/help', 'Help'],
];

export default function Layout() {
  const [tools, setTools] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); document.getElementById('main')?.focus({ preventScroll: true }); }, [pathname]);
  const c = useCare();
  const toast = useToast();

  useEffect(() => c.store.onEvent((e) => {
    if (e.type === 'synced') toast({ title: 'All changes synced', text: `${e.count} change${e.count === 1 ? '' : 's'} saved to the shared record.` });
    if (e.type === 'conflicts') toast({ tone: 'warn', title: 'Some updates were not applied', text: 'Another device changed the same patient first. Check the activity feed.' });
    if (e.type === 'reset') toast({ tone: 'warn', title: 'Demo data was reset', text: e.droppedPending ? 'Unsynced changes on this device were discarded.' : 'Loaded the fresh demo queue.' });
  }), [c.store, toast]);

  return (
    <>
      <a className="skip-link" href="#main">Skip to main content</a>
      <aside className="demobar" aria-label="Demo notice">
        <div className="wrap">
          <span><strong>Demo environment.</strong> Fictional clinics and patients. Not for real patient care.</span>
          <button type="button" onClick={() => setTools(true)} data-testid="demo-tools">Demo tools</button>
        </div>
      </aside>
      <header className="header">
        <div className="wrap">
          <Link to="/" className="brand"><Logo />{APP.name}</Link>
          <ConnectionPill />
          <nav className="nav" aria-label="Main">
            {NAV.map(([to, label]) => (
              <NavLink key={to} to={to} end={to === '/clinic'}>{label}</NavLink>
            ))}
          </nav>
        </div>
      </header>
      <OfflineBanner />
      <main id="main" tabIndex={-1}><Outlet /></main>
      <footer className="footer">
        <div className="wrap">
          <p><strong style={{ color: '#fff' }}>{APP.name}</strong>. {APP.tagline} A queue-management prototype, not a medical record and not a diagnostic tool. Staff remain responsible for every clinical decision.</p>
          <p><Link to="/help">How CareFlow works</Link> &middot; Built for Zura Hack: Beta Edition</p>
        </div>
      </footer>
      <DemoTools open={tools} onClose={() => setTools(false)} />
    </>
  );
}
