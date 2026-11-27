import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../components/Icons.jsx';
import { Chip, DataTable, ExportButtons, Search } from '../components/ui.jsx';
import { useApp } from '../lib/useApp.js';
import { parseTracker } from '../lib/importExcel.js';
import { applyImport, exportBackup, restoreBackup, resetAll } from '../lib/store.js';
import { downloadText, exportExcel } from '../lib/exporters.js';
import { fmt } from '../lib/dates.js';

export default function DataPage() {
  const { db, user, today } = useApp();
  const fileRef = useRef();
  const backupRef = useRef();
  const [parsed, setParsed] = useState(null);
  const [fileName, setFileName] = useState('');
  const [result, setResult] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState('');

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErr('');
    setResult(null);
    setBusy(true);
    try {
      const p = await parseTracker(file);
      setParsed(p);
      setFileName(file.name);
    } catch (ex) {
      setErr(ex.message);
    } finally {
      setBusy(false);
    }
  };

  const apply = () => {
    const r = applyImport(user, parsed, fileName);
    setResult(r);
    setParsed(null);
  };

  const onBackup = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      if (!confirm('Replace ALL current data with this backup?')) return;
      restoreBackup(user, await file.text());
      alert('Backup restored.');
    } catch (ex) {
      alert(ex.message);
    }
  };

  const history = db.history.slice().reverse().filter((h) => !q || [h.action, h.details, h.user, h.entity].join(' ').toLowerCase().includes(q.toLowerCase()));
  const existing = new Set(db.audits.map((a) => a.client_name.toLowerCase()));

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Import &amp; Data</h1>
          <div className="sub">Load the allocation Excel, back up or restore all data, and see the full audit trail.</div>
        </div>
      </div>

      <section className="card">
        <div className="card-head">
          <h2>Import the allocation Excel tracker</h2>
          <button className="btn primary" onClick={() => fileRef.current.click()} disabled={busy}>
            <Icon name="upload" /> {busy ? 'Reading…' : 'Choose .xlsx file'}
          </button>
          <input ref={fileRef} type="file" accept=".xlsx" hidden onChange={onFile} />
        </div>
        <p className="muted" style={{ margin: 0 }}>
          Columns read: Audits · Listed/Unlisted · Industry · Leaders · Ongoing/New Audit · Start Date · End date · No of Articles · Articles required · Remarks.
          Names are split on commas, “&amp;” and “and”. Nothing is invented: unclear text is kept in the audit’s “Article note” and listed below for you to check.
          Importing again updates audits with the same name and adds new people. It never deletes anything.
        </p>
        {db.meta.lastImport && <span className="small muted">Last import: {db.meta.lastImport.fileName} · {db.meta.lastImport.at} · {db.meta.lastImport.by}</span>}
        {err && <div className="err">{err}</div>}
        {result && (
          <div className="alert green">
            <Icon name="check" size={22} />
            <div>
              <strong>Import complete</strong>
              {result.created} new audits, {result.updated} updated, {result.people} new people, {result.links} allocations. <Link to="/">Open the dashboard →</Link>
            </div>
          </div>
        )}
        {parsed && (
          <>
            <div className="alert blue">
              <div style={{ flex: 1 }}>
                <strong>Preview · {fileName} (sheet “{parsed.sheet}”)</strong>
                {parsed.rows.length} audits found · {new Set(parsed.rows.flatMap((r) => r.leaders.map((x) => x.toLowerCase()))).size} Leaders · {new Set(parsed.rows.flatMap((r) => r.articles.map((x) => x.toLowerCase()))).size} Articles. Check the table, then import.
              </div>
              <button className="btn" onClick={() => setParsed(null)}>Cancel</button>
              <button className="btn primary" onClick={apply}>Import {parsed.rows.length} audits</button>
            </div>
            <div className="table-wrap" style={{ maxHeight: 520, overflow: 'auto' }}>
              <table className="tbl" style={{ minWidth: 1100 }}>
                <thead><tr><th>Row</th><th>Audit</th><th /><th>Status</th><th>Dates</th><th>Leaders</th><th>Articles (req.)</th><th>Check</th></tr></thead>
                <tbody>
                  {parsed.rows.map((r) => {
                    const rev = parsed.review.find((x) => x.row === r.row);
                    return (
                      <tr key={r.row}>
                        <td>{r.row}</td>
                        <td className="bold">{r.audit.client_name}</td>
                        <td>{existing.has(r.audit.client_name.toLowerCase()) ? <Chip tone="amber">Update</Chip> : <Chip tone="green">New</Chip>}</td>
                        <td>{r.audit.status}<div className="sub">{r.audit.status_note}</div></td>
                        <td className="nowrap">{r.audit.recurring ? r.audit.date_note : r.audit.start_date ? `${fmt(r.audit.start_date)} – ${fmt(r.audit.end_date)}` : 'Not set'}</td>
                        <td>{r.leaders.join(', ') || '—'}</td>
                        <td className="wrap">{r.articles.join(', ') || '—'} {r.audit.articles_required != null && <span className="muted">({r.audit.articles_required})</span>}</td>
                        <td className="wrap small">{rev ? rev.notes.map((n) => <div key={n} style={{ color: 'var(--amber-d)' }}>• {n}</div>) : <span className="muted">OK</span>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      <section className="grid g2">
        <div className="card">
          <h2>Backup &amp; restore</h2>
          <p className="muted" style={{ margin: 0 }}>All data is saved in this browser. Download a backup to keep a copy or to move the data to another computer.</p>
          <div className="row">
            <button className="btn" onClick={() => downloadText(`audit-resource-hub-backup-${today}.json`, exportBackup())}><Icon name="download" /> Download backup</button>
            <button className="btn" onClick={() => backupRef.current.click()}><Icon name="upload" /> Restore backup</button>
            <input ref={backupRef} type="file" accept=".json" hidden onChange={onBackup} />
          </div>
        </div>
        <div className="card">
          <h2>Start over</h2>
          <p className="muted" style={{ margin: 0 }}>Deletes all audits, people, activity and logins in this browser. The default Partner login (partner / partner123) is created again.</p>
          <div className="row">
            <button className="btn danger" onClick={async () => { if (confirm('Delete ALL data in this browser? Download a backup first if you need it.') && confirm('Are you sure? This cannot be undone.')) { await resetAll(); location.hash = '#/login'; } }}>
              <Icon name="trash" /> Delete all data
            </button>
          </div>
        </div>
      </section>

      <section className="card">
        <div className="card-head">
          <h2>Audit trail · every change with date and user</h2>
          <div className="row">
            <Search value={q} onChange={setQ} placeholder="Search history" />
            <ExportButtons onExcel={() => exportExcel(`Audit trail ${today}`, [{ name: 'Audit trail', title: 'Audit trail', columns: [{ header: 'When', key: 'at', width: 17 }, { header: 'User', key: 'user', width: 16 }, { header: 'Area', key: 'entity', width: 10 }, { header: 'Action', key: 'action', width: 28 }, { header: 'Details', key: 'details', width: 70 }], rows: history }])} />
          </div>
        </div>
        <DataTable
          minWidth={900}
          rows={history.slice(0, 500)}
          columns={[
            { key: 'at', label: 'When', className: 'nowrap' },
            { key: 'user', label: 'User' },
            { key: 'entity', label: 'Area', render: (r) => <Chip>{r.entity}</Chip> },
            { key: 'action', label: 'Action', render: (r) => <strong>{r.action}</strong> },
            { key: 'details', label: 'Details', className: 'wrap', render: (r) => <span className="small">{r.details || '—'}</span> }
          ]}
        />
        {history.length > 500 && <span className="muted small">Showing latest 500 of {history.length}. Download Excel for all.</span>}
      </section>
    </>
  );
}
