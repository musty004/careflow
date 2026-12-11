import { Routes, Route, Navigate, Link } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import Landing from './pages/Landing.jsx';
import Join from './pages/Join.jsx';
import TicketPage from './pages/TicketPage.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Analytics from './pages/Analytics.jsx';
import Simulator from './pages/Simulator.jsx';
import Help from './pages/Help.jsx';

function NotFound() {
  return (
    <div className="wrap page">
      <div className="empty card">
        <h1 style={{ fontSize: '1.8rem' }}>This page does not exist</h1>
        <p>The link may be old or mistyped.</p>
        <Link className="btn" to="/">Go to the CareFlow home page</Link>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Landing />} />
        <Route path="join" element={<Join />} />
        <Route path="ticket" element={<TicketPage />} />
        <Route path="ticket/:id" element={<TicketPage />} />
        <Route path="clinic" element={<Dashboard />} />
        <Route path="clinic/analytics" element={<Analytics />} />
        <Route path="analytics" element={<Navigate to="/clinic/analytics" replace />} />
        <Route path="simulator" element={<Simulator />} />
        <Route path="help" element={<Help />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
