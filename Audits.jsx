import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import Icon from '../components/Icons.jsx';
import { AuditChip, Chip, DataTable, ExportButtons, Search, Empty } from '../components/ui.jsx';
import AuditForm from '../components/AuditForm.jsx';
import { useApp, isPartner, visibleAudits, teamOf } from '../lib/useApp.js';
import { fmt } from '../lib/dates.js';
import { exportExcel, exportPdf } from '../lib/exporters.js';
import { AUDIT_STATUSES } from '../lib/store.js';

const dateText = (a, which) => {
  if (a.recurring && !a[which]) return a.date_note || 'Recurring';
  if (!a[which]) return 'Not set';
  return fmt(a[which]);
};

export default function Audits() {
  const { db, user, today } = useApp();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState('');
  const [industry, setIndustry] = useState('');
  const [leader, setLeader] = useState('');
  const [listed, setListed] = useState('');
  const [showForm, setShowForm] = useState(params.get('new') === '1');
  const status = params.get('status') || 'All';
  const partner = isPartner(user);

  const rows = useMemo(
    () =>
      visibleAudits(db, user).map((a) => {
        const t = teamOf(db, a.id);
        const end = a.extended_end || a.end_date;
        return {
          ...a,
          leaders: t.leaders.map((x) => x.emp.name + (x.status === 'tentative' ? ' (reserved)' : '')).join(', '),
          articles: t.articles.map((x) => x.emp.name + (x.status === 'tentative' ? ' (reserved)' : '')).join(', '),
          leaderIds: t.leaders.map((x) => x.employee_id),
          nArticles: t.articles.length,
          effEnd: end,
          overdue: a.status === 'Ongoing' && !a.recurring && end && end < today
        };
      }),
    [db, user, today]
  );

  const industries = [...new Set(rows.map((r) => r.industry).filter(Boolean))].sort();
  const leaders = db.employees.filter((e) => e.category === 'leader').sort((a, b) => a.name.localeCompare(b.name));
  const ql = q.toLowerCase();
  const filtered = rows.filter(
    (r) =>
      (status === 'All' || r.status === status) &&
      (!industry || r.industry === industry) &&
      (!leader || r.leaderIds.includes(Number(leader))) &&
      (!listed || (r.listed || '').toLowerCase().startsWith(listed.toLowerCase())) &&
      (!ql || [r.client_name, r.industry, r.leaders, r.articles, r.remarks, r.location].join(' ').toLowerCase().includes(ql))
  );

  const columns = [
    { key: 'client_name', label: 'Audit / Client', render: (r) => <Link to={`/audits/${r.id}`} className="bold" style={{ textDecoration: 'none' }} onClick={(e) => e.stopPropagation()}>{r.client_name}</Link> },
    { key: 'listed', label: 'Listed', render: (r) => r.listed || '—' },
    { key: 'industry', label: 'Industry', render: (r) => r.industry || '—' },
    { key: 'leaders', label: 'Leader(s)', className: 'wrap', render: (r) => r.leaders || <span className="muted">None</span> },
    {
      key: 'status', label: 'Status',
      render: (r) => (
        <div className="stack" style={{ gap: 4, alignItems: 'flex-start' }}>
          <AuditChip status={r.status} />
          {r.overdue && <Chip tone="red">Past end date</Chip>}
          {r.status_note && r.status_note !== r.status && <span className="sub">{r.status_note}</span>}
        </div>
      )
    },
    { key: 'start_date', label: 'Start', className: 'nowrap', render: (r) => dateText(r, 'start_date') },
    {
      key: 'effEnd', label: 'End', className: 'nowrap',
      render: (r) => (
        <div className="stack" style={{ gap: 2 }}>
          <span style={{ color: r.overdue ? 'var(--red-d)' : undefined, fontWeight: r.overdue ? 700 : 400 }}>{r.extended_end ? fmt(r.extended_end) : dateText(r, 'end_date')}</span>
          {r.extended_end && <span className="sub">Extended (was {fmt(r.end_date)})</span>}
        </div>
      )
    },
    {
      key: 'nArticles', label: 'Articles', className: 'nowrap',
      render: (r) => {
        const req = r.articles_required;
        const d = req == null ? 0 : r.nArticles - req;
        return (
          <span className="row" style={{ gap: 6 }}>
            <strong>{r.nArticles}{req != null ? ` / ${req}` : ''}</strong>
            {d < 0 && <Chip tone="red">short {-d}</Chip>}
            {d > 0 && <Chip tone="amber">+{d}</Chip>}
          </span>
        );
      }
    },
    { key: 'articles', label: 'Articles allocated', className: 'wrap', render: (r) => r.articles || <span className="muted">None</span> },
    { key: 'remarks', label: 'Remarks', className: 'wrap', render: (r) => <span className="small muted pre">{r.remarks || '—'}</span> }
  ];

  const exportCols = [
    { header: 'Audit / Client', key: 'client_name', width: 22 },
    { header: 'Listed / Unlisted', key: 'listed', width: 12 },
    { header: 'Industry', key: 'industry', width: 18 },
    { header: 'Leader(s)', key: 'leaders', width: 26 },
    { header: 'Status', key: 'status', width: 11 },
    { header: 'Status note', key: 'status_note', width: 18 },
    { header: 'Start', key: 'startText', width: 12 },
    { header: 'End', key: 'endText', width: 12 },
    { header: 'Extended to', key: 'extText', width: 12 },
    { header: 'Articles required', key: 'articles_required', width: 10 },
    { header: 'Articles allocated (no.)', key: 'nArticles', width: 10 },
    { header: 'Articles allocated', key: 'articles', width: 40 },
    { header: 'Location', key: 'location', width: 14 },
    { header: 'Priority', key: 'priority', width: 10 },
    { header: 'Engagement type', key: 'engagement_type', width: 16 },
    { header: 'Remarks', key: 'remarks', width: 40 }
  ];
  const exportRows = filtered.map((r) => ({ ...r, startText: dateText(r, 'start_date'), endText: dateText(r, 'end_date'), extText: r.extended_end ? fmt(r.extended_end) : '' }));
  const counts = Object.fromEntries(['All', ...AUDIT_STATUSES].map((s) => [s, s === 'All' ? rows.length : rows.filter((r) => r.status === s).length]));

  return (
    <>
      <div className="page-head">
        <div>
          <h1>{partner ? 'Audit Allocation Register' : 'My Audits'}</h1>
          <div className="sub">{partner ? 'All audits with team, dates and staffing · every change is recorded in the history' : 'Audits you are allocated to'}</div>
        </div>
        <div className="actions">
          {partner && (
            <Link className="btn" to="/data">
              <Icon name="upload" /> Import Excel
            </Link>
          )}
          <ExportButtons
            onExcel={() => exportExcel(`Audit register ${today}`, [{ name: 'Audit register', title: 'Audit Allocation Register', subtitle: status === 'All' ? 'All audits' : status, columns: exportCols, rows: exportRows }])}
            onPdf={() => exportPdf(`Audit register ${today}`, 'Audit Allocation Register', status === 'All' ? 'All audits' : status, [{ columns: exportCols.filter((c) => !['location', 'priority', 'engagement_type', 'status_note', 'extText', 'nArticles'].includes(c.key)), rows: exportRows }])}
          />
          {partner && (
            <button className="btn primary" onClick={() => setShowForm(true)}>
              <Icon name="plus" /> Add audit
            </button>
          )}
        </div>
      </div>

      <section className="card">
        <div className="tabs" role="tablist">
          {['All', ...AUDIT_STATUSES].map((s) => (
            <button key={s} role="tab" aria-selected={status === s} className={`tab ${status === s ? 'on' : ''}`} onClick={() => setParams(s === 'All' ? {} : { status: s })}>
              {s} · {counts[s]}
            </button>
          ))}
        </div>
        <div className="toolbar">
          <Search value={q} onChange={setQ} placeholder="Search client, leader, article or remark" />
          <select className="input" value={industry} onChange={(e) => setIndustry(e.target.value)} aria-label="Industry">
            <option value="">All industries</option>
            {industries.map((x) => <option key={x}>{x}</option>)}
          </select>
          {partner && (
            <select className="input" value={leader} onChange={(e) => setLeader(e.target.value)} aria-label="Leader">
              <option value="">All Leaders</option>
              {leaders.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
          )}
          <select className="input" value={listed} onChange={(e) => setListed(e.target.value)} aria-label="Listed or unlisted">
            <option value="">Listed & Unlisted</option>
            <option value="Listed">Listed</option>
            <option value="Unlisted">Unlisted</option>
          </select>
        </div>
        <DataTable
          columns={columns}
          rows={filtered}
          minWidth={1300}
          onRowClick={(r) => navigate(`/audits/${r.id}`)}
          empty={<Empty title={rows.length ? 'No audits match these filters' : 'No audits yet'}>{partner && !rows.length && <Link to="/data">Import your Excel tracker</Link>}</Empty>}
        />
        <span className="muted small">Showing {filtered.length} of {rows.length} · click a column title to sort · click a row to open the audit</span>
      </section>

      {showForm && (
        <AuditForm
          actor={user}
          onClose={() => {
            setShowForm(false);
            if (params.get('new')) setParams({});
          }}
          onSaved={(id) => navigate(`/audits/${id}`)}
        />
      )}
    </>
  );
}
