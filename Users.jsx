import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Icon from '../components/Icons.jsx';
import { Chip, Modal, Field, DataTable } from '../components/ui.jsx';
import { useApp } from '../lib/useApp.js';
import { createUser, resetPassword, setUserActive, viewAs, nameKey, getDb } from '../lib/store.js';

const ROLE = { partner: 'Partner / Admin', leader: 'Audit Leader', article: 'Article' };

export default function Users() {
  const { db, user } = useApp();
  const navigate = useNavigate();
  const [modal, setModal] = useState(null);
  const rows = db.users.map((u) => ({ ...u, person: db.employees.find((e) => e.id === u.employee_id)?.name || '' }));
  const withoutLogin = db.employees.filter((e) => e.active !== false && !db.users.some((u) => u.employee_id === e.id));

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Users &amp; Logins</h1>
          <div className="sub">Partner sees everything. Leaders see their audits and Articles. Articles see their own work.</div>
        </div>
        <div className="actions">
          {withoutLogin.length > 0 && <button className="btn" onClick={() => setModal({ type: 'bulk' })}>Create logins for {withoutLogin.length} people</button>}
          <button className="btn primary" onClick={() => setModal({ type: 'new' })}><Icon name="plus" /> New login</button>
        </div>
      </div>

      <section className="card">
        <DataTable
          minWidth={900}
          rows={rows}
          initialSort={{ key: 'role', dir: 'desc' }}
          columns={[
            { key: 'username', label: 'Username', render: (r) => <strong>{r.username}</strong> },
            { key: 'name', label: 'Name' },
            { key: 'role', label: 'Role', render: (r) => <Chip tone={r.role === 'partner' ? 'purple' : r.role === 'leader' ? 'blue' : 'green'}>{ROLE[r.role]}</Chip> },
            { key: 'person', label: 'Linked to', render: (r) => r.person || <span className="muted">—</span> },
            { key: 'active', label: 'Status', render: (r) => (r.active ? <Chip tone="green">Active</Chip> : <Chip>Disabled</Chip>) },
            { key: 'created_at', label: 'Created' },
            {
              key: 'act', label: '', sortable: false,
              render: (r) => (
                <div className="row" style={{ gap: 6 }}>
                  <button className="btn sm" onClick={() => setModal({ type: 'pw', u: r })}>Change password</button>
                  {r.id !== user.id && <button className="btn sm" onClick={() => setUserActive(user, r.id, !r.active)}>{r.active ? 'Disable' : 'Enable'}</button>}
                  {r.employee_id && <button className="btn sm soft" onClick={() => { viewAs(r.employee_id); navigate('/'); }}><Icon name="eye" size={15} /> View as</button>}
                </div>
              )
            }
          ]}
        />
        <div className="alert blue small">
          <div>
            <strong>For the demo</strong>
            Use “View as” to show your partner exactly what a Leader or Article sees, without logging out. This version keeps data in this browser. Logins work on this computer and browser only.
          </div>
        </div>
      </section>

      {modal?.type === 'new' && <NewUser db={db} actor={user} onClose={() => setModal(null)} />}
      {modal?.type === 'pw' && <PasswordModal u={modal.u} actor={user} onClose={() => setModal(null)} />}
      {modal?.type === 'bulk' && <BulkModal people={withoutLogin} actor={user} onClose={() => setModal(null)} />}
    </>
  );
}

const suggest = (name) => nameKey(name).replace(/[^a-z0-9]+/g, '.').replace(/^\.|\.$/g, '');

function NewUser({ db, actor, onClose }) {
  const [f, setF] = useState({ role: 'leader', employee_id: '', username: '', name: '', password: '' });
  const [err, setErr] = useState('');
  const people = db.employees.filter((e) => e.category === f.role && !db.users.some((u) => u.employee_id === e.id)).sort((a, b) => a.name.localeCompare(b.name));
  const set = (k) => (e) => {
    const v = e.target.value;
    setF((x) => {
      const n = { ...x, [k]: v };
      if (k === 'employee_id') {
        const p = db.employees.find((p2) => p2.id === Number(v));
        if (p) { n.username = suggest(p.name); n.name = p.name; }
      }
      if (k === 'role') n.employee_id = '';
      return n;
    });
  };
  const save = async () => {
    try {
      if (f.role !== 'partner' && !f.employee_id) throw new Error('Choose the Leader or Article this login belongs to');
      if (f.password.length < 6) throw new Error('Password must be at least 6 characters');
      await createUser(actor, { ...f, employee_id: f.employee_id ? Number(f.employee_id) : null });
      onClose();
    } catch (e) {
      setErr(e.message);
    }
  };
  return (
    <Modal title="New login" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" onClick={save}>Create login</button></>}>
      {err && <div className="err">{err}</div>}
      <div className="grid g2">
        <Field label="Role">
          <select className="input" value={f.role} onChange={set('role')}>
            <option value="leader">Audit Leader</option><option value="article">Article</option><option value="partner">Partner / Admin</option>
          </select>
        </Field>
        {f.role !== 'partner' ? (
          <Field label="Person">
            <select className="input" value={f.employee_id} onChange={set('employee_id')}>
              <option value="">Choose…</option>
              {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </Field>
        ) : (
          <Field label="Name"><input className="input" value={f.name} onChange={set('name')} /></Field>
        )}
        <Field label="Username"><input className="input" value={f.username} onChange={set('username')} /></Field>
        <Field label="Password" hint="At least 6 characters"><input className="input" type="password" value={f.password} onChange={set('password')} /></Field>
      </div>
    </Modal>
  );
}

function PasswordModal({ u, actor, onClose }) {
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  return (
    <Modal title={`Change password · ${u.username}`} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" onClick={async () => { if (pw.length < 6) return setErr('At least 6 characters'); await resetPassword(actor, u.id, pw); onClose(); }}>Save</button></>}>
      {err && <div className="err">{err}</div>}
      <Field label="New password"><input className="input" type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoFocus /></Field>
    </Modal>
  );
}

function BulkModal({ people, actor, onClose }) {
  const [pw, setPw] = useState('');
  const [done, setDone] = useState(null);
  const [err, setErr] = useState('');
  const run = async () => {
    if (pw.length < 6) return setErr('At least 6 characters');
    const made = [];
    for (const p of people) {
      let base = suggest(p.name) || `user${p.id}`;
      let name = base;
      let i = 2;
      while (getDb().users.some((u) => nameKey(u.username) === name)) name = `${base}${i++}`;
      try {
        await createUser(actor, { username: name, name: p.name, role: p.category, employee_id: p.id, password: pw });
        made.push({ name: p.name, username: name, role: p.category });
      } catch (e) {
        setErr(e.message);
      }
    }
    setDone(made);
  };
  return (
    <Modal title="Create logins in bulk" onClose={onClose} wide footer={done ? <button className="btn primary" onClick={onClose}>Done</button> : <><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" onClick={run}>Create {people.length} logins</button></>}>
      {err && <div className="err">{err}</div>}
      {!done ? (
        <>
          <p className="muted" style={{ margin: 0 }}>Each person gets a username from their name (e.g. “shree.jayanthi”) and this starting password. They can be changed any time.</p>
          <Field label="Starting password"><input className="input" type="password" value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
        </>
      ) : (
        <div className="table-wrap" style={{ maxHeight: 400 }}>
          <table className="tbl">
            <thead><tr><th>Name</th><th>Role</th><th>Username</th></tr></thead>
            <tbody>{done.map((d) => <tr key={d.username}><td>{d.name}</td><td>{ROLE[d.role]}</td><td><strong>{d.username}</strong></td></tr>)}</tbody>
          </table>
        </div>
      )}
    </Modal>
  );
}
