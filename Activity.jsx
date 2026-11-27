import { Fragment, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Icon from '../components/Icons.jsx';
import { Chip, Modal, Field, Empty, ExportButtons, Search, Kpi } from '../components/ui.jsx';
import { useApp, isPartner, myAuditIds, visibleEmployees } from '../lib/useApp.js';
import { saveActivity, deleteActivity, ACTIVITY_FIELDS } from '../lib/store.js';
import { addDays, fmt, fmtLong, startOfMonth } from '../lib/dates.js';
import { exportExcel, exportPdf } from '../lib/exporters.js';

export const ACTIVITY_EXPORT_COLS = [
  { header: 'Date', key: 'dateT', width: 12 },
  { header: 'Employee', key: 'emp', width: 18 },
  { header: 'Category', key: 'cat', width: 9 },
  { header: 'Audit / Client', key: 'audit_name', width: 18 },
  ...ACTIVITY_FIELDS.map(([k, l]) => ({ header: l, key: k, width: 26 })),
  { header: 'Hours', key: 'hours', width: 7 },
  { header: 'Status', key: 'status', width: 10 }
];

export function activityRows(db, list) {
  return list.map((a) => {
    const e = db.employees.find((x) => x.id === a.employee_id);
    return { ...a, dateT: fmt(a.date), emp: e?.name || '—', cat: e?.category === 'leader' ? 'Leader' : 'Article' };
  });
}

export default function Activity() {
  const { user } = useApp();
  const partner = isPartner(user);
  const [params] = useSearchParams();
  const [tab, setTab] = useState(partner ? 'status' : 'mine');
  const tabs = partner
    ? [['status', 'Daily status'], ['records', 'All records'], ['pending', 'Pending items']]
    : user.role === 'leader'
      ? [['mine', 'My activity'], ['status', 'My team today'], ['records', 'History']]
      : [['mine', 'My activity'], ['records', 'My history']];
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Daily Work Activity</h1>
          <div className="sub">{partner ? 'What every Leader and Article worked on, day by day. Records are kept for history and reports.' : 'Record what you did today. You can add several entries a day for different audits.'}</div>
        </div>
      </div>
      <div className="tabs">
        {tabs.map(([k, l]) => (
          <button key={k} className={`tab ${tab === k ? 'on' : ''}`} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>
      {tab === 'mine' && <MyActivity openNew={params.get('new') === '1'} />}
      {tab === 'status' && <DailyStatus />}
      {tab === 'records' && <Records auditFilter={params.get('audit')} />}
      {tab === 'pending' && <Pending />}
    </>
  );
}

function MyActivity({ openNew }) {
  const { db, user, today } = useApp();
  const [date, setDate] = useState(today);
  const [edit, setEdit] = useState(openNew ? {} : null);
  const me = db.employees.find((e) => e.id === user.employee_id);
  if (!me) return <div className="card"><Empty title="Your login is not linked to a Leader or Article" /></div>;
  const mine = db.activities.filter((a) => a.employee_id === me.id && a.date === date);
  const hours = mine.reduce((s, a) => s + (Number(a.hours) || 0), 0);
  const recent = db.activities.filter((a) => a.employee_id === me.id && a.date !== date).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);

  return (
    <>
      <section className="card">
        <div className="card-head">
          <div className="row">
            <button className="btn sm" onClick={() => setDate(addDays(date, -1))} aria-label="Previous day">‹</button>
            <input className="input" type="date" value={date} max={today} onChange={(e) => setDate(e.target.value || today)} style={{ width: 170 }} />
            <button className="btn sm" onClick={() => setDate(addDays(date, 1))} disabled={date >= today} aria-label="Next day">›</button>
            <strong>{fmtLong(date)}</strong>
            {mine.some((a) => a.status === 'submitted') ? <Chip tone="green">Submitted</Chip> : mine.length ? <Chip tone="amber">Draft only</Chip> : <Chip tone="red">Nothing recorded</Chip>}
            {hours > 0 && <Chip>{hours} hours</Chip>}
          </div>
          <button className="btn primary" onClick={() => setEdit({ date })}><Icon name="plus" /> Add entry</button>
        </div>
        {mine.length ? mine.map((a) => <ActivityCard key={a.id} a={a} onEdit={() => setEdit(a)} canEdit />) : <Empty title="No entries for this day">Add one entry per audit you worked on.</Empty>}
      </section>
      {recent.length > 0 && (
        <section className="card">
          <h2>Recent days</h2>
          {recent.map((a) => <ActivityCard key={a.id} a={a} onEdit={() => setEdit(a)} canEdit />)}
        </section>
      )}
      {edit && <ActivityForm entry={edit} me={me} onClose={() => setEdit(null)} />}
    </>
  );
}

function ActivityCard({ a, onEdit, canEdit, showName, db }) {
  const { user } = useApp();
  return (
    <div className="activity-card">
      <div className="row between">
        <strong>{showName ? `${db.employees.find((e) => e.id === a.employee_id)?.name} · ` : ''}{a.audit_name || 'General / Office'} · {fmt(a.date)}</strong>
        <span className="row">
          {a.hours ? <Chip>{a.hours} h</Chip> : null}
          {a.status === 'submitted' ? <Chip tone="green">Submitted {a.submitted_at ? a.submitted_at.slice(11) : ''}</Chip> : <Chip tone="amber">Draft</Chip>}
          {canEdit && <button className="btn sm" onClick={onEdit}><Icon name="edit" size={15} /> Edit</button>}
          {canEdit && a.status !== 'submitted' && <button className="btn sm danger" aria-label="Delete draft" onClick={() => confirm('Delete this draft?') && deleteActivity(user, a.id)}><Icon name="trash" size={15} /></button>}
        </span>
      </div>
      <dl className="kv">
        {ACTIVITY_FIELDS.filter(([k]) => a[k]).map(([k, l]) => (
          <Fragment key={k}><dt>{l}</dt><dd>{a[k]}</dd></Fragment>
        ))}
      </dl>
    </div>
  );
}

function ActivityForm({ entry, me, onClose }) {
  const { db, user, today } = useApp();
  const ids = myAuditIds(db, { employee_id: me.id });
  const audits = db.audits.filter((a) => ids.has(a.id) && a.status !== 'Completed').sort((a, b) => a.client_name.localeCompare(b.client_name));
  const [f, setF] = useState({ date: today, audit_id: audits.length === 1 ? audits[0].id : '', hours: '', ...Object.fromEntries(ACTIVITY_FIELDS.map(([k]) => [k, ''])), ...entry, employee_id: me.id });
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const save = (submit) => {
    setErr('');
    if (!f.activities.trim()) return setErr('Please fill in “Activities performed”.');
    const audit = db.audits.find((a) => a.id === Number(f.audit_id));
    saveActivity(user, { ...f, audit_id: audit ? audit.id : null, audit_name: audit ? audit.client_name : 'General / Office', hours: f.hours === '' ? null : Number(f.hours) }, submit);
    onClose();
  };
  return (
    <Modal title={entry.id ? 'Edit activity' : 'Add activity'} onClose={onClose} wide
      footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn" onClick={() => save(false)}>Save draft</button><button className="btn primary" onClick={() => save(true)}>Submit</button></>}>
      {err && <div className="err">{err}</div>}
      <div className="grid g4">
        <Field label="Date"><input className="input" type="date" value={f.date} max={today} onChange={set('date')} /></Field>
        <Field label="Audit / Client" style={{ gridColumn: 'span 2' }}>
          <select className="input" value={f.audit_id || ''} onChange={set('audit_id')}>
            <option value="">General / Office work</option>
            {audits.map((a) => <option key={a.id} value={a.id}>{a.client_name}</option>)}
          </select>
        </Field>
        <Field label="Hours spent"><input className="input" type="number" min="0" max="24" step="0.5" value={f.hours ?? ''} onChange={set('hours')} /></Field>
      </div>
      <div className="grid g2">
        {ACTIVITY_FIELDS.map(([k, l]) => (
          <Field key={k} label={l + (k === 'activities' ? ' *' : '')}>
            <textarea className="input" value={f[k] || ''} onChange={set(k)} />
          </Field>
        ))}
      </div>
      <span className="muted small">Employee: {me.name} ({me.category === 'leader' ? 'Leader' : 'Article'}). Drafts are visible to you only as “Draft”; the Partner sees submitted reports as final.</span>
    </Modal>
  );
}

function DailyStatus() {
  const { db, user, today } = useApp();
  const [date, setDate] = useState(today);
  const [cat, setCat] = useState('all');
  const [open, setOpen] = useState(null);
  const partner = isPartner(user);
  const people = visibleEmployees(db, user)
    .filter((e) => e.active !== false && (partner || e.id !== user.employee_id) && (cat === 'all' || e.category === cat))
    .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
  const rows = people.map((e) => {
    const list = db.activities.filter((a) => a.employee_id === e.id && a.date === date);
    const st = list.some((a) => a.status === 'submitted') ? 'Submitted' : list.length ? 'Draft' : 'Not submitted';
    return { e, list, st, hours: list.reduce((s, a) => s + (Number(a.hours) || 0), 0) };
  });
  const sub = rows.filter((r) => r.st === 'Submitted').length;
  const exportR = activityRows(db, rows.flatMap((r) => r.list.filter((a) => a.status === 'submitted')));
  return (
    <>
      <section className="card">
        <div className="card-head">
          <div className="row">
            <button className="btn sm" onClick={() => setDate(addDays(date, -1))} aria-label="Previous day">‹</button>
            <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value || today)} style={{ width: 170 }} />
            <button className="btn sm" onClick={() => setDate(addDays(date, 1))} aria-label="Next day">›</button>
            <strong>{fmtLong(date)}</strong>
          </div>
          <div className="row">
            {partner && (
              <div className="tabs">
                {[['all', 'Everyone'], ['leader', 'Leaders'], ['article', 'Articles']].map(([k, l]) => <button key={k} className={`tab ${cat === k ? 'on' : ''}`} onClick={() => setCat(k)}>{l}</button>)}
              </div>
            )}
            <ExportButtons
              onExcel={() => exportExcel(`Daily report ${date}`, [{ name: 'Daily report', title: `Daily consolidated report · ${fmtLong(date)}`, columns: ACTIVITY_EXPORT_COLS, rows: exportR }])}
              onPdf={() => exportPdf(`Daily report ${date}`, `Daily consolidated report · ${fmtLong(date)}`, `${sub} of ${rows.length} submitted`, [{ columns: ACTIVITY_EXPORT_COLS.filter((c) => !['cat', 'remarks', 'issues'].includes(c.key)), rows: exportR }])}
            />
          </div>
        </div>
        <div className="grid g3">
          <Kpi label="Submitted" value={sub} color="#16A34A" />
          <Kpi label="Draft only" value={rows.filter((r) => r.st === 'Draft').length} color="#B45309" />
          <Kpi label="Not submitted" value={rows.filter((r) => r.st === 'Not submitted').length} color="#B91C1C" />
        </div>
        <div className="table-wrap">
          <table className="tbl" style={{ minWidth: 800 }}>
            <thead><tr><th>Name</th><th>Category</th><th>Status</th><th>Audits worked on</th><th>Hours</th><th /></tr></thead>
            <tbody>
              {rows.map((r) => (
                <Fragment key={r.e.id}>
                  <tr className={r.list.length ? 'click' : ''} onClick={() => r.list.length && setOpen(open === r.e.id ? null : r.e.id)}>
                    <td className="bold"><Link to={`/people/${r.e.id}`} onClick={(ev) => ev.stopPropagation()} style={{ textDecoration: 'none' }}>{r.e.name}</Link></td>
                    <td>{r.e.category === 'leader' ? 'Leader' : 'Article'}</td>
                    <td><Chip tone={r.st === 'Submitted' ? 'green' : r.st === 'Draft' ? 'amber' : 'red'}>{r.st}</Chip></td>
                    <td>{r.list.map((a) => a.audit_name).join(', ') || '—'}</td>
                    <td>{r.hours || '—'}</td>
                    <td className="small muted">{r.list.length ? (open === r.e.id ? 'Hide ▲' : 'View ▼') : ''}</td>
                  </tr>
                  {open === r.e.id && (
                    <tr><td colSpan={6} style={{ background: '#f8fafc' }}>{r.list.map((a) => <ActivityCard key={a.id} a={a} />)}</td></tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
        {!rows.length && <Empty title="No people to show" />}
      </section>
    </>
  );
}

function Records({ auditFilter }) {
  const { db, user, today } = useApp();
  const partner = isPartner(user);
  const [from, setFrom] = useState(startOfMonth(today));
  const [to, setTo] = useState(today);
  const [cat, setCat] = useState('');
  const [emp, setEmp] = useState('');
  const [audit, setAudit] = useState(auditFilter || '');
  const [status, setStatus] = useState('submitted');
  const [q, setQ] = useState('');
  const people = visibleEmployees(db, user);
  const allowed = new Set(people.map((e) => e.id));
  const list = useMemo(
    () =>
      db.activities
        .filter((a) => allowed.has(a.employee_id))
        .filter((a) => (!from || a.date >= from) && (!to || a.date <= to))
        .filter((a) => !emp || a.employee_id === Number(emp))
        .filter((a) => !cat || db.employees.find((e) => e.id === a.employee_id)?.category === cat)
        .filter((a) => !audit || String(a.audit_id) === String(audit))
        .filter((a) => !status || a.status === status)
        .filter((a) => !q || ACTIVITY_FIELDS.some(([k]) => (a[k] || '').toLowerCase().includes(q.toLowerCase())))
        .sort((a, b) => b.date.localeCompare(a.date) || a.employee_id - b.employee_id),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db, from, to, emp, cat, audit, status, q, user]
  );
  const audits = db.audits.filter((a) => partner || myAuditIds(db, user).has(a.id)).sort((a, b) => a.client_name.localeCompare(b.client_name));
  const rows = activityRows(db, list);
  const title = `Activity records ${fmt(from)} – ${fmt(to)}`;
  return (
    <section className="card">
      <div className="toolbar">
        <label className="row small muted" style={{ gap: 6 }}>From <input className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} style={{ width: 160 }} /></label>
        <label className="row small muted" style={{ gap: 6 }}>To <input className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} style={{ width: 160 }} /></label>
        {partner && (
          <select className="input" value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Category">
            <option value="">Leaders & Articles</option><option value="leader">Leaders</option><option value="article">Articles</option>
          </select>
        )}
        {people.length > 1 && (
          <select className="input" value={emp} onChange={(e) => setEmp(e.target.value)} aria-label="Employee">
            <option value="">Everyone</option>
            {people.filter((e) => !cat || e.category === cat).sort((a, b) => a.name.localeCompare(b.name)).map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
          </select>
        )}
        <select className="input" value={audit} onChange={(e) => setAudit(e.target.value)} aria-label="Audit">
          <option value="">All audits</option>
          {audits.map((a) => <option key={a.id} value={a.id}>{a.client_name}</option>)}
        </select>
        <select className="input" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
          <option value="submitted">Submitted</option><option value="draft">Drafts</option><option value="">All</option>
        </select>
        <Search value={q} onChange={setQ} placeholder="Search text in reports" />
        <ExportButtons
          onExcel={() => exportExcel(title, [{ name: 'Activities', title, columns: ACTIVITY_EXPORT_COLS, rows }])}
          onPdf={() => exportPdf(title, title, `${rows.length} entries`, [{ columns: ACTIVITY_EXPORT_COLS.filter((c) => !['cat', 'remarks', 'issues', 'review_activities'].includes(c.key)), rows }])}
        />
      </div>
      {rows.length ? (
        <div className="table-wrap">
          <table className="tbl" style={{ minWidth: 1300 }}>
            <thead><tr><th>Date</th><th>Name</th><th>Audit</th><th>Activities</th><th>Tasks completed</th><th>Deliverables</th><th>Pending</th><th>Issues</th><th>Hours</th><th>Status</th></tr></thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.id}>
                  <td className="nowrap">{a.dateT}</td>
                  <td className="nowrap"><Link to={`/people/${a.employee_id}`}>{a.emp}</Link><div className="sub">{a.cat}</div></td>
                  <td>{a.audit_name}</td>
                  <td className="wrap pre">{a.activities}</td>
                  <td className="wrap pre">{a.tasks_completed || '—'}</td>
                  <td className="wrap pre">{a.deliverables || '—'}</td>
                  <td className="wrap pre">{a.pending || '—'}</td>
                  <td className="wrap pre">{a.issues || '—'}</td>
                  <td>{a.hours ?? '—'}</td>
                  <td>{a.status === 'submitted' ? <Chip tone="green">Submitted</Chip> : <Chip tone="amber">Draft</Chip>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty title="No activity records for these filters" />
      )}
    </section>
  );
}

function Pending() {
  const { db } = useApp();
  // latest submitted report per person + audit that still lists pending work
  const latest = new Map();
  db.activities
    .filter((a) => a.status === 'submitted')
    .forEach((a) => {
      const k = `${a.employee_id}:${a.audit_id || 0}`;
      if (!latest.has(k) || latest.get(k).date < a.date) latest.set(k, a);
    });
  const rows = activityRows(db, [...latest.values()].filter((a) => (a.pending || '').trim())).sort((a, b) => a.audit_name.localeCompare(b.audit_name));
  return (
    <section className="card">
      <div className="card-head">
        <h2>Open pending items</h2>
        <ExportButtons onExcel={() => exportExcel('Pending items', [{ name: 'Pending', title: 'Open pending items (latest report per person and audit)', columns: [{ header: 'Audit', key: 'audit_name', width: 20 }, { header: 'Name', key: 'emp', width: 18 }, { header: 'Reported on', key: 'dateT', width: 12 }, { header: 'Pending', key: 'pending', width: 50 }, { header: "Next day's plan", key: 'next_day_plan', width: 40 }], rows }])} />
      </div>
      <span className="muted small">From each person's latest submitted report for each audit.</span>
      {rows.length ? (
        <div className="table-wrap">
          <table className="tbl" style={{ minWidth: 900 }}>
            <thead><tr><th>Audit</th><th>Name</th><th>Reported on</th><th>Pending</th><th>Next day's plan</th><th>Issues</th></tr></thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.id}>
                  <td className="bold">{a.audit_name}</td>
                  <td><Link to={`/people/${a.employee_id}`}>{a.emp}</Link></td>
                  <td className="nowrap">{a.dateT}</td>
                  <td className="wrap pre">{a.pending}</td>
                  <td className="wrap pre">{a.next_day_plan || '—'}</td>
                  <td className="wrap pre">{a.issues || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty title="No pending items reported" />
      )}
    </section>
  );
}
