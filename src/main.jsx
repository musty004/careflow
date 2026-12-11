import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import './styles.css';
import App from './App.jsx';
import { bootstrap } from './lib/instance.js';
import { CareProvider, ToastProvider } from './hooks/useCare.jsx';
import { registerSW } from 'virtual:pwa-register';

registerSW({ immediate: true });

function Root() {
  const [boot, setBoot] = useState(null);
  const [failed, setFailed] = useState(null);
  useEffect(() => { bootstrap().then(setBoot, (e) => setFailed(e)); }, []);
  if (failed) {
    return <div className="wrap page"><div className="notice urgent" role="alert"><p><strong>CareFlow could not start.</strong> {failed.message}. Reload the page, or try a different browser.</p></div></div>;
  }
  if (!boot) {
    return <div className="loading" role="status"><div className="spinner" aria-hidden="true" /><span>Loading CareFlow&hellip;</span></div>;
  }
  return (
    <CareProvider boot={boot}>
      <ToastProvider>
        <HashRouter><App /></HashRouter>
      </ToastProvider>
    </CareProvider>
  );
}

createRoot(document.getElementById('root')).render(<StrictMode><Root /></StrictMode>);
