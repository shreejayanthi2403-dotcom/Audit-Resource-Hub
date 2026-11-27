import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import './styles.css';
import { ensureDefaultPartner } from './lib/store.js';
import Layout, { PartnerOnly } from './components/Layout.jsx';
import Login from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Audits from './pages/Audits.jsx';
import AuditDetail from './pages/AuditDetail.jsx';
import People from './pages/People.jsx';
import PersonDetail from './pages/PersonDetail.jsx';
import Availability from './pages/Availability.jsx';
import Planning from './pages/Planning.jsx';
import Activity from './pages/Activity.jsx';
import Reports from './pages/Reports.jsx';
import Users from './pages/Users.jsx';
import DataPage from './pages/DataPage.jsx';

function App() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    ensureDefaultPartner().then(() => setReady(true));
  }, []);
  if (!ready) return null;
  return (
    // HashRouter keeps page refreshes working on GitHub Pages
    <HashRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route element={<Layout />}>
          <Route index element={<Dashboard />} />
          <Route path="audits" element={<Audits />} />
          <Route path="audits/:id" element={<AuditDetail />} />
          <Route path="leaders" element={<PartnerOnly><People category="leader" /></PartnerOnly>} />
          <Route path="articles" element={<People category="article" />} />
          <Route path="people/:id" element={<PersonDetail />} />
          <Route path="availability" element={<PartnerOnly><Availability /></PartnerOnly>} />
          <Route path="planning" element={<PartnerOnly><Planning /></PartnerOnly>} />
          <Route path="activity" element={<Activity />} />
          <Route path="reports" element={<PartnerOnly><Reports /></PartnerOnly>} />
          <Route path="users" element={<PartnerOnly><Users /></PartnerOnly>} />
          <Route path="data" element={<PartnerOnly><DataPage /></PartnerOnly>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </HashRouter>
  );
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);
