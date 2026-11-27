import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Icon from '../components/Icons.jsx';
import { AuditChip, AvailChip, Chip, Modal, Field, Empty, Initials, Search } from '../components/ui.jsx';
import AuditForm from '../components/AuditForm.jsx';
import { useApp, isPartner, myAuditIds, teamOf } from '../lib/useApp.js';
import { fmt, diffDays, todayISO } from '../lib/dates.js';
import { personOn, fitForPeriod } from '../lib/availability.js';
import { addAssignment, updateAssignment, releaseAssignment, removeAssignment, confirmTentative, updateAudit, deleteAudit, createEmployee, findEmployee, getDb } from '../lib/store.js';

export default function AuditDetail() {
  const { id } = useParams();
  const { db, ctx, user, today } = useApp();
  const navigate = useNavigate();
  const audit = db.audits.find((a) => a.id === Number(id));
  const [modal, setModal] = useState(null);
  const partner = isPartner(user);

  if (!audit) return <div className="card"><Empty title="Audit not found"><Link to="/audits">Back to register</Link></Empty></div>;
  if (!partner && !myAuditIds(db, user).has(audit.id)) return <div className="card"><Empty title="You are not on this audit" /></div>;
  const isLeaderHere = user.role === 'leader' && db.assignments.some((x) => x.audit_id === audit.id && x.employee_id === user.employee_id && x.role === 'leader');

  const team = teamOf(db, audit.id);
  const end = audit.extended_end || audit.end_date;
  const hasDates = audit.start_date && end;
  const total = hasDates ? diffDays(audit.start_date, end) + 1 : 0;
  const done = hasDates ? Math.min(total, Math.max(0, diffDays(audit.start_date, today) + 1)) : 0;
  const tentative = team.leaders.concat(team.articles).filter((x) => x.status === 'tentative');
  const history = db.history.filter((h) => h.entity === 'audit' && h.entityId === audit.id).slice().reverse();
  const activities = db.activities.filter((a) => a.audit_id === audit.id).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 12);
  const req = audit.articles_required;
  const diff = req == null ? null : team.articles.length - req;

  return (
    <>
      <nav className="small muted">
        <Link to="/audits">{partner ? 'Audit Register' : 'My Audits'}</Link> / {audit.client_name}
      </nav>
      <div className="page-head">
        <div className="stack">
          <h1>{audit.client_name}</h1>
          <div className="row">
            <AuditChip status={audit.status} />
            {audit.listed && <Chip>{audit.listed}</Chip>}
            {audit.industry && <Chip>{audit.industry}</Chip>}
            {audit.priority && <Chip tone={audit.priority === 'High' ? 'red' : 'grey'}>{audit.priority} priority</Chip>}
            {audit.recurring && <Chip tone="amber">{audit.date_note || 'Recurring'}</Chip>}
            {audit.status_note && audit.status_note !== audit.status && <span className="muted small">“{audit.status_note}”</span>}
          </div>
        </div>
        <div className="actions">
          {partner && (
            <>
              <button className="btn" onClick={() => setModal({ type: 'edit' })}><Icon name="edit" /> Edit details</button>
              <button className="btn" onClick={() => setModal({ type: 'extend' })}>Extend timeline</button>
              {audit.status !== 'Completed' && <button className="btn green" onClick={() => setModal({ type: 'complete' })}><Icon name="check" /> Mark completed</button>}
            </>
          )}
          {isLeaderHere && <button className="btn primary" onClick={() => setModal({ type: 'progress' })}>Update progress / dates</button>}
        </div>
      </div>

      {tentative.length > 0 && (
        <div className="alert green">
          <Icon name="check" size={22} />
          <div style={{ flex: 1 }}>
            <strong>{tentative.length} reserved (not yet confirmed)</strong>
            {tentative.map((x) => x.emp.name).join(', ')}. Reserved people show as “Reserved for Upcoming Audit”.
          </div>
          {partner && <button className="btn green" onClick={() => confirmTentative(user, audit.id)}>Confirm allocation</button>}
        </div>
      )}

      <div className="grid g3" style={{ alignItems: 'start' }}>
        <div className="stack span2" style={{ gap: 16 }}>
          <section className="card">
            <h2>Timeline · planned vs actual</h2>
            <div className="grid g5">
              <Info label="Planned start" value={audit.start_date ? fmt(audit.start_date) : audit.recurring ? audit.date_note || 'Recurring' : 'Not set'} />
              <Info label="Planned end" value={audit.end_date ? fmt(audit.end_date) : audit.recurring ? audit.date_note || 'Recurring' : 'Not set'} />
              <Info label="Extended to" value={audit.extended_end ? fmt(audit.extended_end) : 'No extension'} muted={!audit.extended_end} />
              <Info label="Actual start" value={audit.actual_start ? fmt(audit.actual_start) : 'Not recorded'} muted={!audit.actual_start} />
              <Info label="Actual completion" value={audit.actual_end ? fmt(audit.actual_end) : 'Not recorded'} muted={!audit.actual_end} />
            </div>
            {hasDates && audit.status !== 'Completed' && (
              <div className="stack" style={{ gap: 6 }}>
                <div className="row between small muted">
                  <span>{today < audit.start_date ? `Starts in ${diffDays(today, audit.start_date)} days` : `Day ${done} of ${total}`}</span>
                  <span>{end < today ? `${diffDays(end, today)} days past end date` : `${diffDays(today, end)} days left`}</span>
                </div>
                <div className="meter"><div style={{ width: `${(done / total) * 100}%`, background: end < today ? 'var(--red)' : 'var(--blue)' }} /></div>
              </div>
            )}
            {audit.progress_note && (
              <div className="alert blue"><div><strong>Latest progress update</strong><span className="pre">{audit.progress_note}</span></div></div>
            )}
          </section>

          <section className="card">
            <div className="card-head">
              <h2>Team</h2>
              {partner && (
                <div className="row">
                  <button className="btn soft sm" onClick={() => setModal({ type: 'add', role: 'leader' })}>+ Leader</button>
                  <button className="btn soft sm" onClick={() => setModal({ type: 'add', role: 'article' })}>+ Article</button>
                </div>
              )}
            </div>
            <TeamList title={`Leaders · ${team.leaders.length}${audit.leaders_required ? ` of ${audit.leaders_required} required` : ''}`} list={team.leaders} ctx={ctx} today={today} audit={audit} partner={partner} user={user} setModal={setModal} />
            <div className="row between" style={{ marginTop: 6 }}>
              <span className="small bold muted" style={{ textTransform: 'uppercase', letterSpacing: '.5px' }}>
                Articles · {team.articles.length} allocated{req != null ? ` of ${req} required` : ''}
              </span>
              {diff !== null && diff < 0 && <Chip tone="red">Short by {-diff}</Chip>}
              {diff !== null && diff > 0 && <Chip tone="amber">{diff} more than required</Chip>}
              {diff === 0 && <Chip tone="green">Fully staffed</Chip>}
            </div>
            <TeamList list={team.articles} ctx={ctx} today={today} audit={audit} partner={partner} user={user} setModal={setModal} />
          </section>

          <section className="card">
            <div className="card-head">
              <h2>Daily activity on this audit</h2>
              <Link to={`/activity?audit=${audit.id}`} className="small">Open Daily Activity →</Link>
            </div>
            {activities.length ? (
              <div className="table-wrap">
                <table className="tbl" style={{ minWidth: 700 }}>
                  <thead><tr><th>Date</th><th>Person</th><th>Activities</th><th>Pending</th><th>Hours</th><th>Status</th></tr></thead>
                  <tbody>
                    {activities.map((a) => (
                      <tr key={a.id}>
                        <td className="nowrap">{fmt(a.date)}</td>
                        <td>{db.employees.find((e) => e.id === a.employee_id)?.name}</td>
                        <td className="wrap pre">{a.activities}</td>
                        <td className="wrap pre">{a.pending || '—'}</td>
                        <td>{a.hours || '—'}</td>
                        <td>{a.status === 'submitted' ? <Chip tone="green">Submitted</Chip> : <Chip tone="amber">Draft</Chip>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <span className="muted">No activity reports for this audit yet.</span>
            )}
          </section>
        </div>

        <div className="stack" style={{ gap: 16 }}>
          <section className="card">
            <h2>Engagement details</h2>
            <dl className="kv">
              <dt>Location / Branch</dt><dd>{audit.location || '—'}</dd>
              <dt>Engagement type</dt><dd>{audit.engagement_type || '—'}</dd>
              <dt>Priority</dt><dd>{audit.priority || '—'}</dd>
              <dt>Leaders required</dt><dd>{audit.leaders_required ?? '—'}</dd>
              <dt>Articles required</dt><dd>{audit.articles_required ?? '—'}</dd>
            </dl>
          </section>
          <section className="card">
            <h2>Remarks</h2>
            <p className="pre" style={{ margin: 0 }}>{audit.remarks || <span className="muted">None</span>}</p>
            {audit.articles_note && (
              <>
                <strong className="small">Article note from Excel</strong>
                <p className="pre small muted" style={{ margin: 0 }}>{audit.articles_note}</p>
              </>
            )}
          </section>
          <section className="card">
            <h2>Allocation history</h2>
            <div className="history" style={{ maxHeight: 460, overflow: 'auto' }}>
              {history.map((h) => (
                <div className="h-item" key={h.id}>
                  <span className="h-dot" />
                  <div className="stack" style={{ gap: 2 }}>
                    <strong>{h.action}</strong>
                    {h.details && <span className="small">{h.details}</span>}
                    <span className="small muted">{h.at} · {h.user}</span>
                  </div>
                </div>
              ))}
              {!history.length && <span className="muted">No changes recorded yet.</span>}
            </div>
          </section>
          {partner && (
            <button
              className="btn danger"
              onClick={() => {
                if (confirm(`Delete ${audit.client_name}? Its team allocation is removed. Activity reports are kept.`)) {
                  deleteAudit(user, audit.id);
                  navigate('/audits');
                }
              }}
            >
              <Icon name="trash" /> Delete audit
            </button>
          )}
        </div>
      </div>

      {modal?.type === 'edit' && <AuditForm audit={audit} actor={user} onClose={() => setModal(null)} />}
      {modal?.type === 'progress' && <AuditForm audit={audit} actor={user} limited onClose={() => setModal(null)} />}
      {modal?.type === 'extend' && <ExtendModal audit={audit} user={user} onClose={() => setModal(null)} />}
      {modal?.type === 'complete' && <CompleteModal audit={audit} user={user} onClose={() => setModal(null)} />}
      {modal?.type === 'add' && <AddPersonModal audit={audit} role={modal.role} user={user} ctx={ctx} db={db} today={today} onClose={() => setModal(null)} />}
      {modal?.type === 'release' && <ReleaseModal as={modal.as} user={user} onClose={() => setModal(null)} />}
      {modal?.type === 'editAs' && <EditAssignmentModal as={modal.as} user={user} onClose={() => setModal(null)} />}
    </>
  );
}

function Info({ label, value, muted }) {
  return (
    <div className="stack" style={{ gap: 4 }}>
      <span className="small muted">{label}</span>
      <strong style={{ fontWeight: muted ? 400 : 700, color: muted ? 'var(--muted)' : undefined }}>{value}</strong>
    </div>
  );
}

function TeamList({ title, list, ctx, today, audit, partner, user, setModal }) {
  return (
    <div>
      {title && <div className="small bold muted" style={{ textTransform: 'uppercase', letterSpacing: '.5px' }}>{title}</div>}
      {!list.length && <div className="muted" style={{ padding: '8px 0' }}>No one allocated yet.</div>}
      {list.map((x) => {
        const st = personOn(ctx, x.employee_id, today);
        const others = st.all.filter((o) => o.audit_id !== audit.id && !o.inactive && o.audit.status !== 'Completed').map((o) => o.audit.client_name);
        const eff = st.all.find((o) => o.audit_id === audit.id);
        return (
          <div className="person" key={x.id}>
            <Initials name={x.emp.name} tone={x.role === 'article' ? 'green' : ''} />
            <div className="p-main">
              <Link to={`/people/${x.emp.id}`}>{x.emp.name}</Link>
              <span className="small muted">
                {eff?.recurring ? audit.date_note || 'Recurring' : eff?.start ? `${fmt(eff.start, false)} – ${fmt(eff.end, false)}` : 'Dates not set'}
                {x.start_date || x.end_date ? ' (own dates)' : ''}
                {others.length ? ` · also on ${others.join(', ')}` : ''}
              </span>
            </div>
            {x.status === 'tentative' && <Chip tone="purple">Reserved</Chip>}
            {x.actual_release ? <Chip tone="green">Released {fmt(x.actual_release, false)}</Chip> : <AvailChip status={st.status} />}
            {partner && (
              <div className="row" style={{ gap: 6 }}>
                {!x.actual_release && <button className="btn sm" onClick={() => setModal({ type: 'release', as: x })}>Release</button>}
                <button className="btn sm" onClick={() => setModal({ type: 'editAs', as: x })} aria-label={`Edit allocation of ${x.emp.name}`}><Icon name="edit" size={15} /></button>
                <button className="btn sm danger" aria-label={`Remove ${x.emp.name}`} onClick={() => confirm(`Remove ${x.emp.name} from ${audit.client_name}?`) && removeAssignment(user, x.id)}><Icon name="trash" size={15} /></button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function ExtendModal({ audit, user, onClose }) {
  const [date, setDate] = useState(audit.extended_end || audit.end_date || '');
  const [reason, setReason] = useState('');
  const save = () => {
    if (!date) return;
    updateAudit(user, audit.id, { extended_end: date }, `Audit extended${reason ? ': ' + reason : ''}`);
    onClose();
  };
  return (
    <Modal title={`Extend ${audit.client_name}`} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" onClick={save}>Save extension</button></>}>
      <p className="muted" style={{ margin: 0 }}>Planned end: {fmt(audit.end_date)}. Team allocations without their own dates move with the audit.</p>
      <div className="grid g2">
        <Field label="New end date"><input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label="Reason (saved in history)"><input className="input" value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
      </div>
    </Modal>
  );
}

function CompleteModal({ audit, user, onClose }) {
  const [date, setDate] = useState(todayISO());
  return (
    <Modal title={`Complete ${audit.client_name}`} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn green" onClick={() => { updateAudit(user, audit.id, { status: 'Completed', actual_end: date }, 'Audit completed'); onClose(); }}>Mark completed</button></>}>
      <p className="muted" style={{ margin: 0 }}>The whole team becomes available from the day after the actual completion date.</p>
      <Field label="Actual completion date"><input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
    </Modal>
  );
}

function ReleaseModal({ as, user, onClose }) {
  const [date, setDate] = useState(todayISO());
  return (
    <Modal title={`Release ${as.emp.name}`} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" onClick={() => { releaseAssignment(user, as.id, date); onClose(); }}>Confirm release</button></>}>
      <p className="muted" style={{ margin: 0 }}>Records the actual release date. {as.emp.name} becomes available from the next day.</p>
      <Field label="Actual release date"><input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
    </Modal>
  );
}

function EditAssignmentModal({ as, user, onClose }) {
  const [f, setF] = useState({ start_date: as.start_date || '', end_date: as.end_date || '', status: as.status, actual_release: as.actual_release || '', notes: as.notes || '' });
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const save = () => {
    updateAssignment(user, as.id, { start_date: f.start_date || null, end_date: f.end_date || null, status: f.status, actual_release: f.actual_release || null, notes: f.notes });
    onClose();
  };
  return (
    <Modal title={`Allocation · ${as.emp.name}`} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" onClick={save}>Save</button></>}>
      <p className="muted" style={{ margin: 0 }}>Leave dates empty to follow the audit’s dates. Use own dates if this person joins late or leaves early.</p>
      <div className="grid g2">
        <Field label="From (own date)"><input className="input" type="date" value={f.start_date} onChange={set('start_date')} /></Field>
        <Field label="To (own date)"><input className="input" type="date" value={f.end_date} onChange={set('end_date')} /></Field>
        <Field label="Allocation status">
          <select className="input" value={f.status} onChange={set('status')}>
            <option value="confirmed">Confirmed</option>
            <option value="tentative">Tentative (reserved)</option>
          </select>
        </Field>
        <Field label="Actual release date"><input className="input" type="date" value={f.actual_release} onChange={set('actual_release')} /></Field>
        <Field label="Notes" style={{ gridColumn: '1 / -1' }}><input className="input" value={f.notes} onChange={set('notes')} /></Field>
      </div>
    </Modal>
  );
}

function AddPersonModal({ audit, role, user, ctx, db, today, onClose }) {
  const [q, setQ] = useState('');
  const [status, setStatus] = useState(audit.status === 'Planned' ? 'tentative' : 'confirmed');
  const [newName, setNewName] = useState('');
  const [err, setErr] = useState('');
  const on = new Set(db.assignments.filter((x) => x.audit_id === audit.id).map((x) => x.employee_id));
  const start = audit.start_date && audit.start_date > today ? audit.start_date : today;
  const end = audit.extended_end || audit.end_date;
  const people = useMemo(
    () =>
      db.employees
        .filter((e) => e.category === role && e.active !== false && !on.has(e.id))
        .map((e) => {
          if (end && end >= start) {
            const f = fitForPeriod(ctx, e.id, start, end);
            return { e, rank: f.rank, label: f.label, tone: ['green', 'amber', 'amber', 'blue', 'grey'][f.rank] };
          }
          const s = personOn(ctx, e.id, today);
          return { e, rank: s.status === 'Available' ? 0 : 3, label: `${s.status} today`, tone: s.status === 'Available' ? 'green' : 'blue' };
        })
        .sort((a, b) => a.rank - b.rank || a.e.name.localeCompare(b.e.name)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db, ctx, role, audit.id]
  );
  const add = (empId) => {
    try {
      addAssignment(user, { audit_id: audit.id, employee_id: empId, role, status });
    } catch (e) {
      setErr(e.message);
    }
  };
  const addNew = () => {
    setErr('');
    try {
      const existing = findEmployee(getDb(), newName, role);
      const emp = existing || createEmployee(user, { name: newName, category: role });
      add(emp.id);
      setNewName('');
    } catch (e) {
      setErr(e.message);
    }
  };
  const shown = people.filter((p) => p.e.name.toLowerCase().includes(q.toLowerCase()));
  return (
    <Modal title={`Add ${role === 'leader' ? 'Leader' : 'Article'} to ${audit.client_name}`} onClose={onClose} wide footer={<button className="btn primary" onClick={onClose}>Done</button>}>
      <p className="muted" style={{ margin: 0 }}>
        {end ? `Sorted by availability for ${fmt(start)} – ${fmt(end)}.` : 'This audit has no end date yet, so people are sorted by availability today.'} One person can be on more than one audit.
      </p>
      <div className="toolbar">
        <Search value={q} onChange={setQ} placeholder="Search name" />
        <select className="input" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Allocation status">
          <option value="confirmed">Add as confirmed</option>
          <option value="tentative">Add as tentative (reserve)</option>
        </select>
      </div>
      {err && <div className="err">{err}</div>}
      <div style={{ maxHeight: 380, overflow: 'auto' }}>
        {shown.map(({ e, label, tone }) => (
          <div className="person" key={e.id}>
            <Initials name={e.name} tone={role === 'article' ? 'green' : ''} />
            <div className="p-main"><strong>{e.name}</strong><span className="small"><Chip tone={tone}>{label}</Chip></span></div>
            <button className="btn soft sm" onClick={() => add(e.id)}>Add</button>
          </div>
        ))}
        {!shown.length && <span className="muted">No one else found.</span>}
      </div>
      <div className="row" style={{ borderTop: '1px solid var(--line-l)', paddingTop: 12 }}>
        <input className="input" style={{ flex: 1 }} placeholder={`New ${role === 'leader' ? 'Leader' : 'Article'} name`} value={newName} onChange={(e) => setNewName(e.target.value)} />
        <button className="btn" disabled={!newName.trim()} onClick={addNew}>Create &amp; add</button>
      </div>
    </Modal>
  );
}
