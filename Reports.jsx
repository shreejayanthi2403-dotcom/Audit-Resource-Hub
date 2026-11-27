import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AvailChip, Chip, DataTable, ExportButtons, Empty } from '../components/ui.jsx';
import { useApp, teamOf } from '../lib/useApp.js';
import { personOn, STATUS } from '../lib/availability.js';
import { fmt, fmtLong, startOfMonth, endOfMonth, startOfWeek, addDays, diffDays } from '../lib/dates.js';
import { exportExcel, exportPdf } from '../lib/exporters.js';
import { ACTIVITY_EXPORT_COLS, activityRows } from './Activity.jsx';

const TABS = [['leaders', 'A · Leader-wise'], ['articles', 'B · Article-wise'], ['daily', 'C · Daily consolidated'], ['period', 'D · Weekly / Monthly']];

export default function Reports() {
  const { db, ctx, today } = useApp();
  const [tab, setTab] = useState('leaders');
  const [from, setFrom] = useState(startOfMonth(today));
  const [to, setTo] = useState(today);
  const [emp, setEmp] = useState('');
  const [audit, setAudit] = useState('');
  const [industry, setIndustry] = useState('');
  const [leader, setLeader] = useState('');
  const [avail, setAvail] = useState('');
  const [day, setDay] = useState(today);
  const [periodType, setPeriodType] = useState('week');

  const industries = [...new Set(db.audits.map((a) => a.industry).filter(Boolean))].sort();
  const leaders = db.employees.filter((e) => e.category === 'leader').sort((a, b) => a.name.localeCompare(b.name));
  const auditsSorted = [...db.audits].sort((a, b) => a.client_name.localeCompare(b.client_name));

  /** people matching the filters (category given) */
  const peopleFor = (category) => {
    let list = db.employees.filter((e) => e.category === category && e.active !== false);
    if (emp) list = list.filter((e) => e.id === Number(emp));
    const onAudit = (e, pred) => (ctx.byEmp.get(e.id) || []).some((x) => pred(x.audit));
    if (audit) list = list.filter((e) => onAudit(e, (a) => a.id === Number(audit)));
    if (industry) list = list.filter((e) => onAudit(e, (a) => a.industry === industry));
    if (leader) {
      const lid = Number(leader);
      const leaderAudits = new Set((ctx.byEmp.get(lid) || []).map((x) => x.audit_id));
      list = list.filter((e) => e.id === lid || (category === 'article' && ((ctx.byEmp.get(e.id) || []).some((x) => leaderAudits.has(x.audit_id)) || e.reporting_leader_id === lid)));
    }
    if (avail) list = list.filter((e) => personOn(ctx, e.id, today).status === avail);
    return list.sort((a, b) => a.name.localeCompare(b.name));
  };
  const actsOf = (empId, f = from, t = to) => db.activities.filter((a) => a.employee_id === empId && a.status === 'submitted' && a.date >= f && a.date <= t && (!audit || String(a.audit_id) === audit));

  const leaderRows = useMemo(() => {
    if (tab !== 'leaders') return [];
    return peopleFor('leader').map((e) => {
      const s = personOn(ctx, e.id, today);
      const live = s.all.filter((x) => x.audit.status === 'Ongoing');
      const planned = s.all.filter((x) => x.audit.status === 'Planned');
      const team = new Set(live.flatMap((x) => teamOf(db, x.audit_id).articles.map((a) => a.employee_id)));
      const acts = actsOf(e.id);
      return {
        id: e.id, name: e.name, status: s.status,
        audits: s.all.filter((x) => x.audit.status !== 'Completed').map((x) => x.audit.client_name).join(', '),
        completedAudits: s.all.filter((x) => x.audit.status === 'Completed').length,
        reports: new Set(acts.map((a) => a.date)).size,
        reviews: acts.filter((a) => (a.review_activities || '').trim()).length,
        deliverables: acts.filter((a) => (a.deliverables || '').trim()).length,
        hours: acts.reduce((t, a) => t + (Number(a.hours) || 0), 0),
        pendingAssignments: planned.length,
        team: team.size,
        workload: live.length,
        expected: s.expectedRelease ? fmt(s.expectedRelease) : '—',
        freeFrom: fmt(s.freeFrom),
        upcoming: s.upcoming.map((x) => `${x.audit.client_name} (${x.start ? fmt(x.start, false) : 'no dates'})`).join(', '),
        lastActivity: acts.sort((a, b) => b.date.localeCompare(a.date))[0]?.activities || ''
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, db, ctx, from, to, emp, audit, industry, leader, avail]);

  const articleRows = useMemo(() => {
    if (tab !== 'articles') return [];
    return peopleFor('article').map((e) => {
      const s = personOn(ctx, e.id, today);
      const acts = actsOf(e.id).sort((a, b) => b.date.localeCompare(a.date));
      const rep = db.employees.find((x) => x.id === e.reporting_leader_id);
      return {
        id: e.id, name: e.name, status: s.status,
        audits: s.all.filter((x) => x.audit.status !== 'Completed').map((x) => x.audit.client_name).join(', '),
        reporting: rep?.name || [...new Set(s.current.flatMap((x) => teamOf(db, x.audit_id).leaders.map((l) => l.emp.name)))].join(', '),
        current: s.current.map((x) => x.audit.client_name).join(', '),
        reports: new Set(acts.map((a) => a.date)).size,
        tasks: acts.filter((a) => (a.tasks_completed || '').trim()).length,
        hours: acts.reduce((t, a) => t + (Number(a.hours) || 0), 0),
        pending: acts.find((a) => (a.pending || '').trim())?.pending || '',
        lastActivity: acts[0]?.activities || '',
        expected: s.expectedRelease ? fmt(s.expectedRelease) : '—',
        freeFrom: fmt(s.freeFrom)
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, db, ctx, from, to, emp, audit, industry, leader, avail]);

  const statusCol = { key: 'status', label: 'Availability', render: (r) => <AvailChip status={r.status} /> };
  const nameCol = { key: 'name', label: 'Name', render: (r) => <Link to={`/people/${r.id}`} className="bold" style={{ textDecoration: 'none' }}>{r.name}</Link> };
  const leaderCols = [
    nameCol,
    { key: 'audits', label: 'Audits handled', className: 'wrap' },
    { key: 'workload', label: 'Ongoing' },
    { key: 'team', label: 'Team size' },
    { key: 'reports', label: 'Days reported' },
    { key: 'reviews', label: 'Reviews' },
    { key: 'deliverables', label: 'Deliverables' },
    { key: 'hours', label: 'Hours' },
    { key: 'pendingAssignments', label: 'Pending (planned) audits' },
    statusCol,
    { key: 'expected', label: 'Expected release', className: 'nowrap' },
    { key: 'upcoming', label: 'Upcoming commitments', className: 'wrap' }
  ];
  const articleCols = [
    nameCol,
    { key: 'reporting', label: 'Reporting Leader', className: 'wrap' },
    { key: 'audits', label: 'Audit assignments', className: 'wrap' },
    { key: 'reports', label: 'Days reported' },
    { key: 'tasks', label: 'Entries with work completed' },
    { key: 'hours', label: 'Hours' },
    { key: 'pending', label: 'Latest pending tasks', className: 'wrap', render: (r) => <span className="pre small">{r.pending || '—'}</span> },
    statusCol,
    { key: 'expected', label: 'Expected release', className: 'nowrap' },
    { key: 'freeFrom', label: 'Free from', className: 'nowrap' }
  ];
  const toExport = (cols) => cols.map((c) => ({ header: c.label, key: c.key, width: c.className === 'wrap' ? 30 : 13 }));
  const filterText = [`${fmt(from)} – ${fmt(to)}`, emp && db.employees.find((e) => e.id === Number(emp))?.name, audit && db.audits.find((a) => a.id === Number(audit))?.client_name, industry, leader && `Leader ${db.employees.find((e) => e.id === Number(leader))?.name}`, avail].filter(Boolean).join(' · ');

  // daily consolidated
  const dailyRows = useMemo(() => {
    if (tab !== 'daily') return [];
    return [...peopleFor('leader'), ...peopleFor('article')].map((e) => {
      const acts = db.activities.filter((a) => a.employee_id === e.id && a.date === day && a.status === 'submitted' && (!audit || String(a.audit_id) === audit));
      return {
        id: e.id, name: e.name, cat: e.category === 'leader' ? 'Leader' : 'Article',
        audits: acts.map((a) => a.audit_name).join(', '),
        work: acts.map((a) => (acts.length > 1 ? `[${a.audit_name}] ` : '') + a.activities).join('\n'),
        deliverables: acts.map((a) => a.deliverables).filter(Boolean).join('\n'),
        pending: acts.map((a) => a.pending).filter(Boolean).join('\n'),
        hours: acts.reduce((t, a) => t + (Number(a.hours) || 0), 0) || '',
        submitted: acts.length ? 'Yes' : 'No'
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, db, ctx, day, emp, audit, industry, leader, avail]);

  // weekly / monthly
  const pStart = periodType === 'week' ? startOfWeek(day) : startOfMonth(day);
  const pEnd = periodType === 'week' ? addDays(pStart, 6) : endOfMonth(day);
  const periodRows = useMemo(() => {
    if (tab !== 'period') return [];
    const workDays = Math.min(diffDays(pStart, pEnd) + 1, diffDays(pStart, today) + 1);
    return [...peopleFor('leader'), ...peopleFor('article')].map((e) => {
      const acts = actsOf(e.id, pStart, pEnd);
      const days = new Set(acts.map((a) => a.date)).size;
      return {
        id: e.id, name: e.name, cat: e.category === 'leader' ? 'Leader' : 'Article',
        days, missing: Math.max(0, workDays - days), hours: acts.reduce((t, a) => t + (Number(a.hours) || 0), 0),
        audits: [...new Set(acts.map((a) => a.audit_name))].join(', '),
        deliverables: acts.map((a) => a.deliverables).filter(Boolean).join('\n'),
        pending: acts.sort((a, b) => b.date.localeCompare(a.date)).find((a) => a.pending)?.pending || ''
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, db, ctx, day, periodType, emp, audit, industry, leader, avail]);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Partner MIS &amp; Reports</h1>
          <div className="sub">Based on the latest allocation and submitted activity reports. Download any report as Excel or PDF.</div>
        </div>
      </div>
      <div className="tabs">{TABS.map(([k, l]) => <button key={k} className={`tab ${tab === k ? 'on' : ''}`} onClick={() => setTab(k)}>{l}</button>)}</div>

      <section className="card">
        <div className="toolbar">
          {(tab === 'leaders' || tab === 'articles') && (
            <>
              <label className="row small muted" style={{ gap: 6 }}>From <input className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} style={{ width: 155 }} /></label>
              <label className="row small muted" style={{ gap: 6 }}>To <input className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} style={{ width: 155 }} /></label>
            </>
          )}
          {tab === 'daily' && <label className="row small muted" style={{ gap: 6 }}>Date <input className="input" type="date" value={day} onChange={(e) => setDay(e.target.value || today)} style={{ width: 160 }} /></label>}
          {tab === 'period' && (
            <>
              <select className="input" value={periodType} onChange={(e) => setPeriodType(e.target.value)} aria-label="Period"><option value="week">Weekly</option><option value="month">Monthly</option></select>
              <label className="row small muted" style={{ gap: 6 }}>{periodType === 'week' ? 'Week of' : 'Month of'} <input className="input" type="date" value={day} onChange={(e) => setDay(e.target.value || today)} style={{ width: 160 }} /></label>
              <strong>{fmt(pStart)} – {fmt(pEnd)}</strong>
            </>
          )}
          <select className="input" value={emp} onChange={(e) => setEmp(e.target.value)} aria-label="Employee">
            <option value="">All employees</option>
            {db.employees.filter((e) => tab === 'leaders' ? e.category === 'leader' : tab === 'articles' ? e.category === 'article' : true).sort((a, b) => a.name.localeCompare(b.name)).map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
          </select>
          <select className="input" value={audit} onChange={(e) => setAudit(e.target.value)} aria-label="Audit"><option value="">All audits / clients</option>{auditsSorted.map((a) => <option key={a.id} value={a.id}>{a.client_name}</option>)}</select>
          <select className="input" value={industry} onChange={(e) => setIndustry(e.target.value)} aria-label="Industry"><option value="">All industries</option>{industries.map((x) => <option key={x}>{x}</option>)}</select>
          {tab !== 'leaders' && <select className="input" value={leader} onChange={(e) => setLeader(e.target.value)} aria-label="Leader"><option value="">All Leaders</option>{leaders.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select>}
          <select className="input" value={avail} onChange={(e) => setAvail(e.target.value)} aria-label="Availability status"><option value="">Any availability</option>{Object.values(STATUS).map((s) => <option key={s}>{s}</option>)}</select>
        </div>

        {tab === 'leaders' && (
          <>
            <div className="row between">
              <span className="muted small">Activity counts use submitted reports from {fmt(from)} to {fmt(to)}. Availability is as of today.</span>
              <ExportButtons
                onExcel={() => exportExcel(`Leader-wise report ${today}`, [{ name: 'Leader-wise', title: 'Leader-wise report', subtitle: filterText, columns: toExport(leaderCols), rows: leaderRows }, { name: 'Activities', title: 'Leader daily activities', subtitle: filterText, columns: ACTIVITY_EXPORT_COLS, rows: activityRows(db, leaderRows.flatMap((r) => actsOf(r.id))) }])}
                onPdf={() => exportPdf(`Leader-wise report ${today}`, 'Leader-wise report', filterText, [{ columns: toExport(leaderCols), rows: leaderRows }])}
              />
            </div>
            <DataTable columns={leaderCols} rows={leaderRows} minWidth={1400} initialSort={{ key: 'name', dir: 'asc' }} />
          </>
        )}
        {tab === 'articles' && (
          <>
            <div className="row between">
              <span className="muted small">Activity counts use submitted reports from {fmt(from)} to {fmt(to)}. Availability is as of today.</span>
              <ExportButtons
                onExcel={() => exportExcel(`Article-wise report ${today}`, [{ name: 'Article-wise', title: 'Article-wise report', subtitle: filterText, columns: toExport(articleCols), rows: articleRows }, { name: 'Activities', title: 'Article daily activities', subtitle: filterText, columns: ACTIVITY_EXPORT_COLS, rows: activityRows(db, articleRows.flatMap((r) => actsOf(r.id))) }])}
                onPdf={() => exportPdf(`Article-wise report ${today}`, 'Article-wise report', filterText, [{ columns: toExport(articleCols), rows: articleRows }])}
              />
            </div>
            <DataTable columns={articleCols} rows={articleRows} minWidth={1300} initialSort={{ key: 'name', dir: 'asc' }} />
          </>
        )}
        {tab === 'daily' && (
          <>
            <div className="row between">
              <span><strong>{fmtLong(day)}</strong> · <Chip tone="green">{dailyRows.filter((r) => r.submitted === 'Yes').length} submitted</Chip> <Chip tone="red">{dailyRows.filter((r) => r.submitted === 'No').length} not submitted</Chip></span>
              <ExportButtons
                onExcel={() => exportExcel(`Daily consolidated ${day}`, [{ name: 'Daily', title: `Daily consolidated report · ${fmtLong(day)}`, subtitle: filterText.split(' · ').slice(1).join(' · '), columns: [{ header: 'Name', key: 'name', width: 18 }, { header: 'Category', key: 'cat', width: 9 }, { header: 'Submitted', key: 'submitted', width: 9 }, { header: 'Audits', key: 'audits', width: 20 }, { header: 'Worked on', key: 'work', width: 50 }, { header: 'Deliverables', key: 'deliverables', width: 30 }, { header: 'Pending', key: 'pending', width: 30 }, { header: 'Hours', key: 'hours', width: 7 }], rows: dailyRows }])}
                onPdf={() => exportPdf(`Daily consolidated ${day}`, `Daily consolidated report · ${fmtLong(day)}`, '', [{ columns: [{ header: 'Name', key: 'name' }, { header: 'Category', key: 'cat' }, { header: 'Audits', key: 'audits' }, { header: 'Worked on', key: 'work' }, { header: 'Deliverables', key: 'deliverables' }, { header: 'Pending', key: 'pending' }, { header: 'Hours', key: 'hours' }], rows: dailyRows }])}
              />
            </div>
            {dailyRows.length ? (
              <div className="table-wrap">
                <table className="tbl" style={{ minWidth: 1100 }}>
                  <thead><tr><th>Name</th><th>Category</th><th>Audits</th><th>What they worked on</th><th>Deliverables</th><th>Pending</th><th>Hours</th></tr></thead>
                  <tbody>
                    {dailyRows.map((r) => (
                      <tr key={r.id}>
                        <td className="bold nowrap"><Link to={`/people/${r.id}`} style={{ textDecoration: 'none' }}>{r.name}</Link></td>
                        <td>{r.cat}</td>
                        <td>{r.audits || '—'}</td>
                        <td className="wrap pre">{r.work || <Chip tone="red">No report</Chip>}</td>
                        <td className="wrap pre">{r.deliverables || '—'}</td>
                        <td className="wrap pre">{r.pending || '—'}</td>
                        <td>{r.hours || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <Empty title="No people match these filters" />}
          </>
        )}
        {tab === 'period' && (
          <>
            <div className="row between">
              <span className="muted small">Days reported counts days with at least one submitted report. Missing days count calendar days up to today, including weekends.</span>
              <ExportButtons
                onExcel={() => exportExcel(`${periodType === 'week' ? 'Weekly' : 'Monthly'} report ${pStart}`, [
                  { name: 'Summary', title: `${periodType === 'week' ? 'Weekly' : 'Monthly'} report · ${fmt(pStart)} – ${fmt(pEnd)}`, subtitle: filterText.split(' · ').slice(1).join(' · '), columns: [{ header: 'Name', key: 'name', width: 18 }, { header: 'Category', key: 'cat', width: 9 }, { header: 'Days reported', key: 'days', width: 10 }, { header: 'Days missing', key: 'missing', width: 10 }, { header: 'Hours', key: 'hours', width: 8 }, { header: 'Audits worked on', key: 'audits', width: 30 }, { header: 'Deliverables', key: 'deliverables', width: 40 }, { header: 'Latest pending', key: 'pending', width: 40 }], rows: periodRows },
                  { name: 'All entries', title: 'All submitted entries', columns: ACTIVITY_EXPORT_COLS, rows: activityRows(db, periodRows.flatMap((r) => actsOf(r.id, pStart, pEnd))) }
                ])}
                onPdf={() => exportPdf(`${periodType === 'week' ? 'Weekly' : 'Monthly'} report ${pStart}`, `${periodType === 'week' ? 'Weekly' : 'Monthly'} report · ${fmt(pStart)} – ${fmt(pEnd)}`, '', [{ columns: [{ header: 'Name', key: 'name' }, { header: 'Category', key: 'cat' }, { header: 'Days reported', key: 'days' }, { header: 'Hours', key: 'hours' }, { header: 'Audits worked on', key: 'audits' }, { header: 'Deliverables', key: 'deliverables' }, { header: 'Latest pending', key: 'pending' }], rows: periodRows }])}
              />
            </div>
            <DataTable
              minWidth={1100}
              rows={periodRows}
              initialSort={{ key: 'name', dir: 'asc' }}
              columns={[
                { key: 'name', label: 'Name', render: (r) => <Link to={`/people/${r.id}`} className="bold" style={{ textDecoration: 'none' }}>{r.name}</Link> },
                { key: 'cat', label: 'Category' },
                { key: 'days', label: 'Days reported' },
                { key: 'missing', label: 'Days missing', render: (r) => (r.missing ? <Chip tone="amber">{r.missing}</Chip> : <Chip tone="green">0</Chip>) },
                { key: 'hours', label: 'Hours' },
                { key: 'audits', label: 'Audits worked on', className: 'wrap', render: (r) => r.audits || '—' },
                { key: 'deliverables', label: 'Deliverables', className: 'wrap', render: (r) => <span className="pre small">{r.deliverables || '—'}</span> },
                { key: 'pending', label: 'Latest pending', className: 'wrap', render: (r) => <span className="pre small">{r.pending || '—'}</span> }
              ]}
            />
          </>
        )}
      </section>
    </>
  );
}
