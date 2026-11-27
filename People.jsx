import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Icon from '../components/Icons.jsx';
import { Kpi, AvailChip, Chip, DataTable, ExportButtons, Search } from '../components/ui.jsx';
import { PersonModal, LeaveModal } from '../components/PersonForms.jsx';
import { useApp, isPartner, visibleEmployees, teamOf } from '../lib/useApp.js';
import { personOn, STATUS } from '../lib/availability.js';
import { fmt } from '../lib/dates.js';
import { exportExcel, exportPdf } from '../lib/exporters.js';

export default function People({ category }) {
  const { db, ctx, user, today } = useApp();
  const navigate = useNavigate();
  const partner = isPartner(user);
  const [date, setDate] = useState(today);
  const [tab, setTab] = useState('All');
  const [q, setQ] = useState('');
  const [modal, setModal] = useState(null);
  const isLeader = category === 'leader';
  const label = isLeader ? 'Leaders' : 'Articles';

  const rows = useMemo(() => {
    const allowed = new Set(visibleEmployees(db, user).map((e) => e.id));
    return db.employees
      .filter((e) => e.category === category && allowed.has(e.id) && (partner || e.id !== user.employee_id))
      .map((e) => {
        const s = personOn(ctx, e.id, date);
        const industries = [...new Set(s.all.map((x) => x.audit.industry).filter(Boolean))];
        const since = s.hard.map((x) => x.start).filter(Boolean).sort()[0];
        const reporting = db.employees.find((x) => x.id === e.reporting_leader_id);
        const leadersOfCurrent = [...new Set(s.current.flatMap((x) => teamOf(db, x.audit_id).leaders.map((l) => l.emp.name)))];
        return {
          id: e.id, e, name: e.name, inactive: e.active === false,
          designation: e.designation, expertise: e.expertise || industries.join(', '),
          reporting: reporting?.name || leadersOfCurrent.join(', '),
          status: e.active === false ? 'Inactive' : s.status,
          current: s.current.map((x) => x.audit.client_name + (x.status === 'tentative' ? ' (reserved)' : x.recurring ? ` (${x.audit.date_note || 'recurring'})` : '')).join(', '),
          nCurrent: s.current.length,
          since: since || null,
          expectedRelease: s.expectedRelease,
          freeFrom: s.freeFrom,
          actualRelease: s.actualRelease,
          upcoming: s.upcoming.map((x) => `${x.audit.client_name} · ${x.start ? fmt(x.start, false) : 'dates not set'}${x.status === 'tentative' ? ' (reserved)' : ''}`).join('\n'),
          leave: s.leave ? `${s.leave.kind} till ${fmt(s.leave.to_date, false)}` : ''
        };
      });
  }, [db, ctx, user, category, date, partner]);

  const active = rows.filter((r) => !r.inactive);
  const TABS = ['All', STATUS.AVAILABLE, STATUS.PARTIAL, STATUS.ALLOCATED, STATUS.RESERVED, STATUS.LEAVE, 'Inactive'];
  const count = (t) => (t === 'All' ? active.length : rows.filter((r) => r.status === t).length);
  const ql = q.toLowerCase();
  const filtered = rows.filter((r) => (tab === 'All' ? !r.inactive : r.status === tab) && (!ql || [r.name, r.current, r.reporting, r.expertise, r.designation].join(' ').toLowerCase().includes(ql)));

  const staffing = useMemo(() => {
    if (isLeader || !partner) return null;
    const list = db.audits
      .filter((a) => (a.status === 'Ongoing' || a.status === 'Planned') && a.articles_required != null)
      .map((a) => ({ a, n: teamOf(db, a.id).articles.length }))
      .map((x) => ({ ...x, d: x.n - x.a.articles_required }));
    return { short: list.filter((x) => x.d < 0), excess: list.filter((x) => x.d > 0) };
  }, [db, isLeader, partner]);

  const columns = [
    { key: 'name', label: isLeader ? 'Leader' : 'Article', render: (r) => (
      <div className="stack" style={{ gap: 2 }}>
        <Link to={`/people/${r.id}`} className="bold" style={{ textDecoration: 'none' }} onClick={(ev) => ev.stopPropagation()}>{r.name}</Link>
        {isLeader && r.expertise && <span className="sub">{r.expertise}</span>}
      </div>
    ) },
    { key: 'designation', label: 'Designation', render: (r) => r.designation || <span className="muted">—</span> },
    ...(isLeader ? [] : [{ key: 'reporting', label: 'Reporting Leader', className: 'wrap', render: (r) => r.reporting || '—' }]),
    { key: 'current', label: `Current audits${date !== today ? ` on ${fmt(date, false)}` : ''}`, className: 'wrap', render: (r) => r.current || <span className="muted">None</span> },
    { key: 'since', label: 'Since', className: 'nowrap', render: (r) => (r.since ? fmt(r.since) : '—') },
    { key: 'expectedRelease', label: 'Expected release', className: 'nowrap', render: (r) => (r.expectedRelease ? <strong>{fmt(r.expectedRelease)}</strong> : '—') },
    { key: 'actualRelease', label: 'Actual release', className: 'nowrap', render: (r) => (r.actualRelease ? fmt(r.actualRelease) : <span className="muted">—</span>) },
    { key: 'status', label: 'Status', render: (r) => (
      <div className="stack" style={{ gap: 4, alignItems: 'flex-start' }}>
        {r.status === 'Inactive' ? <Chip>Inactive</Chip> : <AvailChip status={r.status} />}
        {r.leave && <span className="sub">{r.leave}</span>}
        {r.nCurrent > 1 && <span className="sub">On {r.nCurrent} audits</span>}
      </div>
    ) },
    { key: 'freeFrom', label: 'Free from', className: 'nowrap', render: (r) => <span style={{ color: 'var(--green-d)', fontWeight: 700 }}>{r.freeFrom === date ? (date === today ? 'Today' : fmt(date, false)) : fmt(r.freeFrom)}</span> },
    { key: 'upcoming', label: 'Upcoming', className: 'wrap', render: (r) => <span className="small pre">{r.upcoming || '—'}</span> }
  ];

  const exportCols = [
    { header: isLeader ? 'Leader' : 'Article', key: 'name', width: 20 },
    { header: 'Designation', key: 'designation', width: 14 },
    ...(isLeader ? [{ header: 'Industry expertise', key: 'expertise', width: 24 }] : [{ header: 'Reporting Leader', key: 'reporting', width: 22 }]),
    { header: 'Current audits', key: 'current', width: 32 },
    { header: 'Since', key: 'sinceT', width: 12 },
    { header: 'Expected release', key: 'relT', width: 14 },
    { header: 'Actual release', key: 'actT', width: 14 },
    { header: 'Status', key: 'status', width: 20 },
    { header: 'Free from', key: 'freeT', width: 12 },
    { header: 'Upcoming', key: 'upcoming', width: 36 }
  ];
  const exportRows = filtered.map((r) => ({ ...r, sinceT: r.since ? fmt(r.since) : '', relT: r.expectedRelease ? fmt(r.expectedRelease) : '', actT: r.actualRelease ? fmt(r.actualRelease) : '', freeT: fmt(r.freeFrom) }));
  const title = `${label} availability as on ${fmt(date)}`;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>{partner ? `${isLeader ? 'Leader' : 'Article'} Resources` : 'My Articles'}</h1>
          <div className="sub">
            {partner ? `Availability is worked out from each person's audits, dates, leave and training. ${isLeader ? 'Leaders' : 'Articles'} are calculated on their own.` : 'Articles on your audits and when they become free'}
          </div>
        </div>
        <div className="actions">
          <label className="row small muted" style={{ gap: 6 }}>
            Status as on
            <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value || today)} style={{ width: 160 }} />
          </label>
          <ExportButtons
            onExcel={() => exportExcel(`${label} ${date}`, [{ name: label, title, columns: exportCols, rows: exportRows }])}
            onPdf={() => exportPdf(`${label} ${date}`, title, tab === 'All' ? '' : tab, [{ columns: exportCols, rows: exportRows }])}
          />
          {partner && (
            <>
              <button className="btn" onClick={() => setModal({ type: 'leave' })}>Record leave / training</button>
              <button className="btn primary" onClick={() => setModal({ type: 'person' })}><Icon name="plus" /> Add {isLeader ? 'Leader' : 'Article'}</button>
            </>
          )}
        </div>
      </div>

      {partner && (
        <div className="grid g6">
          {TABS.slice(0, 6).map((t) => (
            <Kpi key={t} label={t === 'All' ? `All ${label}` : t} value={count(t)} on={tab === t} onClick={() => setTab(t)}
              color={{ [STATUS.AVAILABLE]: '#16A34A', [STATUS.PARTIAL]: '#B45309', [STATUS.ALLOCATED]: '#2563EB', [STATUS.RESERVED]: '#6D28D9', [STATUS.LEAVE]: '#475569' }[t]} />
          ))}
        </div>
      )}

      {staffing && (staffing.short.length > 0 || staffing.excess.length > 0) && (
        <section className="grid g2">
          <div className="card">
            <h2 style={{ color: 'var(--red-d)' }}>Needs more Articles · allocated / required</h2>
            <div className="row">
              {staffing.short.map((x) => <Link key={x.a.id} to={`/audits/${x.a.id}`} className="chip red" style={{ fontSize: 13, padding: '6px 12px', textDecoration: 'none' }}>{x.a.client_name} {x.n} / {x.a.articles_required}</Link>)}
              {!staffing.short.length && <span className="muted">None</span>}
            </div>
          </div>
          <div className="card">
            <h2 style={{ color: 'var(--amber-d)' }}>More Articles than required</h2>
            <div className="row">
              {staffing.excess.map((x) => <Link key={x.a.id} to={`/audits/${x.a.id}`} className="chip amber" style={{ fontSize: 13, padding: '6px 12px', textDecoration: 'none' }}>{x.a.client_name} {x.n} / {x.a.articles_required}</Link>)}
              {!staffing.excess.length && <span className="muted">None</span>}
            </div>
          </div>
        </section>
      )}

      <section className="card">
        <div className="toolbar">
          <Search value={q} onChange={setQ} placeholder={`Search ${label.toLowerCase()}, audits${isLeader ? ', expertise' : ', reporting leader'}`} />
          {partner && count('Inactive') > 0 && (
            <button className={`tab ${tab === 'Inactive' ? 'on' : ''}`} onClick={() => setTab(tab === 'Inactive' ? 'All' : 'Inactive')}>Inactive · {count('Inactive')}</button>
          )}
        </div>
        <DataTable columns={columns} rows={filtered} minWidth={1200} onRowClick={(r) => navigate(`/people/${r.id}`)} initialSort={{ key: 'name', dir: 'asc' }} />
        <span className="muted small">“Expected release” comes from planned end dates. “Actual release” is filled only when a release is recorded on the audit.</span>
      </section>

      {modal?.type === 'person' && <PersonModal category={category} db={db} actor={user} onClose={() => setModal(null)} />}
      {modal?.type === 'leave' && <LeaveModal db={db} actor={user} onClose={() => setModal(null)} />}
    </>
  );
}
