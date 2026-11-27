import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import Icon from '../components/Icons.jsx';
import { login } from '../lib/store.js';
import { useApp } from '../lib/useApp.js';

export default function Login() {
  const { user, db } = useApp();
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  if (user) return <Navigate to="/" replace />;
  const onlyDefault = db.users.length === 1 && db.users[0].username === 'partner';

  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    try {
      await login(username, password);
      navigate('/');
    } catch (ex) {
      setErr(ex.message);
    }
  };

  return (
    <div className="login-page">
      <section className="login-art">
        <span className="pill-tag">
          <Icon name="sparkle" size={14} /> Audit Resource Hub
        </span>
        <h1>
          Every audit, every Leader,
          <br />
          <span style={{ color: '#2563EB' }}>every Article</span> — <span style={{ color: '#16A34A' }}>in one place.</span>
        </h1>
        <p>Audit allocation, resource availability, daily work activity and Partner reports — replacing the allocation Excel tracker.</p>
      </section>
      <section className="login-form">
        <form onSubmit={submit}>
          <h2 style={{ fontSize: 26, fontWeight: 900 }}>Sign in</h2>
          <p className="muted" style={{ margin: 0 }}>
            Partner, Audit Leader or Article — your access depends on your role.
          </p>
          <label className="field">
            Username
            <input className="input" value={username} onChange={(e) => setUsername(e.target.value)} autoFocus autoComplete="username" />
          </label>
          <label className="field">
            Password
            <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
          </label>
          {err && <div className="err">{err}</div>}
          <button className="btn primary" type="submit" style={{ minHeight: 48 }}>
            Sign in
          </button>
          {onlyDefault && (
            <div className="alert blue small">
              <div>
                <strong>First time here?</strong>
                Sign in with username <b>partner</b> and password <b>partner123</b>, then change it under Users &amp; Logins.
              </div>
            </div>
          )}
        </form>
      </section>
    </div>
  );
}
