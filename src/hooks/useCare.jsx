import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';

const CareContext = createContext(null);

export function CareProvider({ boot, children }) {
  const value = useMemo(() => boot, [boot]);
  return <CareContext.Provider value={value}>{children}</CareContext.Provider>;
}

export function useCareServices() { return useContext(CareContext); }

export function useCare() {
  const { store } = useContext(CareContext);
  const snap = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  return { ...snap, store };
}

export function useGateway() {
  const { gateway } = useContext(CareContext);
  const [, force] = useState(0);
  useEffect(() => gateway.subscribe(() => force((n) => n + 1)), [gateway]);
  return gateway;
}

// ---- toasts ----
const ToastContext = createContext(() => {});
export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const idRef = useRef(0);
  const dismiss = useCallback((id) => setItems((xs) => xs.filter((x) => x.id !== id)), []);
  const push = useCallback((toast) => {
    const id = ++idRef.current;
    setItems((xs) => [...xs.slice(-3), { id, tone: 'ok', ...toast }]);
    setTimeout(() => dismiss(id), toast.tone === 'error' ? 9000 : 5500);
  }, [dismiss]);
  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="toasts" role="region" aria-label="Notifications" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={`toast ${t.tone}`} role={t.tone === 'error' ? 'alert' : 'status'}>
            <div><strong>{t.title}</strong>{t.text && <span>{t.text}</span>}</div>
            <button type="button" aria-label="Dismiss notification" onClick={() => dismiss(t.id)}>&times;</button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
export function useToast() { return useContext(ToastContext); }

// ---- selected clinic (shared by dashboard and analytics) ----
const CLINIC_KEY = 'careflow.clinic';
const clinicListeners = new Set();
let clinicValue = (() => { try { return localStorage.getItem(CLINIC_KEY); } catch { return null; } })();
export function useClinicChoice(fallback) {
  const value = useSyncExternalStore(
    (fn) => { clinicListeners.add(fn); return () => clinicListeners.delete(fn); },
    () => clinicValue,
  );
  const set = useCallback((id) => {
    clinicValue = id;
    try { localStorage.setItem(CLINIC_KEY, id); } catch { /* ignore */ }
    clinicListeners.forEach((fn) => fn());
  }, []);
  return [value || fallback, set];
}

// ---- tickets created on this device (so patients can find theirs) ----
const MINE_KEY = 'careflow.myTickets';
export function rememberTicket(id) {
  try {
    const list = JSON.parse(localStorage.getItem(MINE_KEY) || '[]');
    localStorage.setItem(MINE_KEY, JSON.stringify([id, ...list.filter((x) => x !== id)].slice(0, 5)));
  } catch { /* ignore */ }
}
export function myTicketIds() {
  try { return JSON.parse(localStorage.getItem(MINE_KEY) || '[]'); } catch { return []; }
}
