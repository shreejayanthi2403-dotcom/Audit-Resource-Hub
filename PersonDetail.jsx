import { Fragment, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Icon from '../components/Icons.jsx';
import { AvailChip, AuditChip, Chip, Empty, Initials } from '../components/ui.jsx';
import { PersonModal, LeaveModal } from '../components/PersonForms.jsx';
import { useApp, isPartner, visibleEmployees, teamOf } from '../lib/useApp.js';
import { personOn } from '../lib/availability.js';
import { fmt } from '../lib/dates.js';
import { removeLeave, viewAs, ACTIVITY_FIELDS } from '../lib/store.js';

export default function PersonDetail() {
  const { id } = useParams();
  const { db, ctx, user, today } = useApp();
  const navigate = useNavigate();
  const [modal, setModal] = useState(null);
  const [month, setMonth] = useState('');
  const emp = db.employees.find((e) => e.id === Number(id));
  const partner = isPartner(user);
  if (!emp) return <div className="card"><Empty title="Person not found" /></div>;
  if (!visibleEmployees(db, user).some((e) => e.id === emp.id)) return <div className="card"><Empty title="You don't have access to this person" /></div>;

  const s = personOn(ctx, emp.id, today);
  const assignments = [...s.all].sort((a, b) => (b.start || '9999').localeCompare(a.start || '9999'));
  const leaves = (ctx.leavesByEmp.get(emp.id) || []).slice().sort((a, b) => b.from_date.localeCompare(a.from_date));
  const acts = db.activities.filter((a) => a.employee_id === emp.id && (!month || a.date.startsWith(month))).sort((a, b) => b.date.localeCompare(a.date));
  const reporting = db.employees.find((e) => e.id === emp.reporting_leader_id);
  const isLeader = emp.category === 'leader';
  const team = isLeader
    ? [...new Map(s.all.filter((x) => x.audit.status !== 'Completed').flatMap((x) => teamOf(db, x.audit_id).articles).map((x) => [x.emp.id, x.emp])).values()]
    : [];
  const history = db.history.filter((h) => h.entity === 'employee' && h.entityId === emp.id).slice().reverse();
  const loginExists = db.users.some((u) => u.employee_id === emp.id);

  return (
    <>
      <nav className="small muted">
        <Link to={isLeader ? '/leaders' : '/articles'}>{isLeader ? 'Leaders' : 'Articles'}</Link> / {emp.name}
      </nav>
      <div className="page-head">
        <div className="row" style={{ gap: 16 }}>
          <Initials name={emp.name} tone={isLeader ? '' : 'green'} />
          <div className="stack" style={{ gap: 4 }}>
            <h1>{emp.name}</h1>
            <div className="row">
              <Chip tone={isLeader ? 'blue' : 'green'}>{isLeader ? 'Audit Leader' : 'Article Assistant'}</Chip>
              {emp.designation && <Chip>{emp.designation}</Chip>}
              {emp.active === false ? <Chip>Inactive</Chip> : <AvailChip status={s.status} />}
              {!isLeader && reporting && <span className="small muted">Reports to {reporting.name}</span>}
            </div>
          </div>
        </div>
        {partner && (
          <div className="actions">
            <button className="btn" onClick={() => setModal('edit')}><Icon name="edit" /> Edit</button>
            <button className="btn" onClick={() => setModal('leave')}>Record leave / training</button>
            <button className="btn soft" onClick={() => { viewAs(emp.id); navigate('/'); }} title="Demo: see the app as this person">
              <Icon name="eye" /> View app as {emp.name.split(' ')[0]}
            </button>
          </div>
        )}
      </div>

      <section className="grid g4">
        <div className="kpi"><span className="k-label">Status today</span><span style={{ marginTop: 6 }}><AvailChip status={s.status} /></span><span className="k-note">{s.leave ? `${s.leave.kind} till ${fmt(s.leave.to_date)}` : `${s.current.length} current audit${s.current.length === 1 ? '' : 's'}`}</span></div>
        <div className="kpi"><span className="k-label">Expected release</span><span className="k-value" style={{ fontSize: 24 }}>{s.expectedRelease ? fmt(s.expectedRelease) : '—'}</span><span className="k-note">From planned end dates</span></div>
        <div className="kpi"><span className="k-label">Free from</span><span className="k-value" style={{ fontSize: 24, color: '#16A34A' }}>{s.freeFrom === today ? 'Today' : fmt(s.freeFrom)}</span><span className="k-note">{s.actualRelease ? `Last actual release ${fmt(s.actualRelease)}` : 'No release recorded yet'}</span></div>
        <div className="kpi"><span className="k-label">Activity reports</span><span className="k-value" style={{ fontSize: 24 }}>{db.activities.filter((a) => a.employee_id === emp.id && a.status === 'submitted').length}</span><span className="k-note">{loginExists ? 'Has a login' : partner ? <Link to="/users">No login yet · create one</Link> : 'Submitted in total'}</span></div>
      </section>

      <div className="grid g3" style={{ alignItems: 'start' }}>
        <section className="card span2">
          <h2>Audit assignments</h2>
          {assignments.length ? (
            <div className="table-wrap">
              <table className="tbl" style={{ minWidth: 700 }}>
                <thead><tr><th>Audit</th><th>Audit status</th><th>From</th><th>To</th><th>Allocation</th><th>Actual release</th></tr></thead>
                <tbody>
                  {assignments.map((x) => (
                    <tr key={x.id} className="click" onClick={() => navigate(`/audits/${x.audit_id}`)}>
                      <td className="bold">{x.audit.client_name}</td>
                      <td><AuditChip status={x.audit.status} /></td>
                      <td className="nowrap">{x.recurring ? x.audit.date_note || 'Recurring' : x.start ? fmt(x.start) : 'Not set'}</td>
                      <td className="nowrap">{x.recurring ? '—' : x.end ? fmt(x.end) : 'Not set'}</td>
                      <td>{x.status === 'tentative' ? <Chip tone="purple">Reserved</Chip> : <Chip tone="blue">Confirmed</Chip>}</td>
                      <td>{x.actual_release ? fmt(x.actual_release) : <span className="muted">—</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <span className="muted">Not on any audit.</span>
          )}
        </section>
        <div className="stack" style={{ gap: 16 }}>
          <section className="card">
            <h2>Leave &amp; training</h2>
            {leaves.map((l) => (
              <div className="person" key={l.id}>
                <div className="p-main"><strong>{l.kind}</strong><span className="small muted">{fmt(l.from_date)} – {fmt(l.to_date)}{l.note ? ` · ${l.note}` : ''}</span></div>
                {partner && <button className="btn sm danger" onClick={() => removeLeave(user, l.id)} aria-label="Remove"><Icon name="trash" size={15} /></button>}
              </div>
            ))}
            {!leaves.length && <span className="muted">None recorded.</span>}
          </section>
          {isLeader && (
            <section className="card">
              <h2>Articles on {emp.name.split(' ')[0]}'s audits</h2>
              {team.length ? team.map((t) => (
                <div className="person" key={t.id}>
                  <Initials name={t.name} tone="green" />
                  <div className="p-main"><Link to={`/people/${t.id}`}>{t.name}</Link><span className="small muted">Free from {fmt(personOn(ctx, t.id, today).freeFrom)}</span></div>
                </div>
              )) : <span className="muted">None.</span>}
            </section>
          )}
          {(emp.expertise || emp.email || emp.phone || emp.notes) && (
            <section className="card">
              <h2>Details</h2>
              <dl className="kv">
                {emp.expertise && (<><dt>Industry expertise</dt><dd>{emp.expertise}</dd></>)}
                {emp.email && (<><dt>Email</dt><dd>{emp.email}</dd></>)}
                {emp.phone && (<><dt>Phone</dt><dd>{emp.phone}</dd></>)}
                {emp.notes && (<><dt>Notes</dt><dd>{emp.notes}</dd></>)}
              </dl>
            </section>
          )}
        </div>
      </div>

      <section className="card">
        <div className="card-head">
          <h2>Daily activity history</h2>
          <label className="row small muted" style={{ gap: 6 }}>
            Month <input className="input" type="month" value={month} onChange={(e) => setMonth(e.target.value)} style={{ width: 170 }} />
            {month && <button className="btn sm" onClick={() => setMonth('')}>All</button>}
          </label>
        </div>
        {acts.length ? (
          <div className="stack" style={{ gap: 10 }}>
            {acts.map((a) => (
              <div className="activity-card" key={a.id}>
                <div className="row between">
                  <strong>{fmt(a.date)} · {a.audit_name || 'General / Office'}</strong>
                  <span className="row">{a.hours ? <Chip>{a.hours} h</Chip> : null}{a.status === 'submitted' ? <Chip tone="green">Submitted</Chip> : <Chip tone="amber">Draft</Chip>}</span>
                </div>
                <dl className="kv">
                  {ACTIVITY_FIELDS.filter(([k]) => a[k]).map(([k, l]) => (<Fragment key={k}><dt>{l}</dt><dd>{a[k]}</dd></Fragment>))}
                </dl>
              </div>
            ))}
          </div>
        ) : (
          <span className="muted">No activity reports{month ? ' in this month' : ''}.</span>
        )}
      </section>

      {partner && history.length > 0 && (
        <section className="card">
          <h2>Change history</h2>
          <div className="history">
            {history.slice(0, 30).map((h) => (
              <div className="h-item" key={h.id}><span className="h-dot" /><div className="stack" style={{ gap: 2 }}><strong>{h.action}</strong><span className="small">{h.details}</span><span className="small muted">{h.at} · {h.user}</span></div></div>
            ))}
          </div>
        </section>
      )}

      {modal === 'edit' && <PersonModal person={emp} db={db} actor={user} onClose={() => setModal(null)} />}
      {modal === 'leave' && <LeaveModal db={db} actor={user} employeeId={emp.id} onClose={() => setModal(null)} />}
    </>
  );
}
