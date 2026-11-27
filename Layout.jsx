import { NavLink, Outlet, Navigate, useNavigate } from 'react-router-dom';
import Icon from './Icons.jsx';
import { Initials } from './ui.jsx';
import { logout, viewAs } from '../lib/store.js';
import { useApp } from '../lib/useApp.js';
import { fmtLong } from '../lib/dates.js';

const NAV = {
  partner: [
    ['Overview', [['/', 'dashboard', 'Partner Dashboard'], ['/audits', 'register', 'Audit Register']]],
    ['Resources', [['/leaders', 'leaders', 'Leaders'], ['/articles', 'articles', 'Articles'], ['/availability', 'calendar', 'Availability & Calendar'], ['/planning', 'planning', 'Future Planning']]],
    ['Work', [['/activity', 'activity', 'Daily Activity'], ['/reports', 'reports', 'Partner Reports']]],
    ['Admin', [['/users', 'users', 'Users & Logins'], ['/data', 'data', 'Import & Data']]]
  ],
  leader: [
    ['My work', [['/', 'dashboard', 'My Dashboard'], ['/audits', 'register', 'My Audits'], ['/articles', 'articles', 'My Articles'], ['/activity', 'activity', 'Daily Activity']]]
  ],
  article: [['My work', [['/', 'dashboard', 'My Dashboard'], ['/audits', 'register', 'My Audits'], ['/activity', 'activity', 'Daily Activity']]]]
};

export default function Layout() {
  const { user, today } = useApp();
  const navigate = useNavigate();
  if (!user) return <Navigate to="/login" replace />;
  const groups = NAV[user.role] || [];
  const roleLabel = user.role === 'partner' ? 'Partner · Administrator' : user.role === 'leader' ? 'Audit Leader' : 'Article Assistant';

  return (
    <>
      <header className="topbar">
        <div className="brand">
          <Icon name="sparkle" size={22} style={{ color: '#3B82F6' }} />
          <span className="brand-text">Audit Resource Hub</span>
        </div>
        <div className="top-right">
          <span className="top-date">{fmtLong(today)}</span>
          <Initials name={user.name} tone={user.role === 'article' ? 'green' : ''} />
          <div className="who">
            <strong>{user.name}</strong>
            <small>{roleLabel}</small>
          </div>
        </div>
      </header>
      {user.viewingAs && (
        <div className="viewas-bar">
          <Icon name="eye" />
          <span>
            Demo: you are seeing the app as <strong>{user.name}</strong> ({roleLabel}).
          </span>
          <button
            className="btn sm"
            onClick={() => {
              viewAs(null);
              navigate('/');
            }}
          >
            Back to Partner view
          </button>
        </div>
      )}
      <div className="shell">
        <nav className="sidebar" aria-label="Main menu">
          {groups.map(([label, items]) => (
            <div key={label} style={{ display: 'contents' }}>
              <div className="nav-label">{label}</div>
              {items.map(([to, icon, text]) => (
                <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
                  <Icon name={icon} size={19} stroke={1.8} />
                  <span>{text}</span>
                </NavLink>
              ))}
            </div>
          ))}
          <div className="nav-logout">
            <button
              onClick={() => {
                logout();
                navigate('/login');
              }}
            >
              <Icon name="logout" size={19} stroke={1.8} /> Logout
            </button>
          </div>
        </nav>
        <main className="main">
          <Outlet />
        </main>
      </div>
    </>
  );
}

export function PartnerOnly({ children }) {
  const { user } = useApp();
  if (user?.role !== 'partner') return <Navigate to="/" replace />;
  return children;
}
