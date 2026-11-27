import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AvailChip, ExportButtons, Initials } from '../components/ui.jsx';
import { useApp } from '../lib/useApp.js';
import { peopleOn, STATUS } from '../lib/availability.js';
import { addDays, diffDays, fmt, fmtLong, parseISO, toISO, isValidISO } from '../lib/dates.js';
import { exportExcel, exportPdf } from '../lib/exporters.js';

const GROUPS = [
  [STATUS.AVAILABLE, 'Available'],
  [STATUS.PARTIAL, 'Partially available (recurring work only)'],
  [STATUS.RESERVED, 'Reserved for an upcoming audit'],
  [STATUS.LEAVE, 'On leave / training'],
  [STATUS.ALLOCATED, 'Allocated']
];

function describe(p, date) {
  if (p.status === STATUS.ALLOCATED) return `On ${p.hard.map((x) => x.audit.client_name).join(', ')} · free from ${fmt(p.freeFrom)}`;
  if (p.status === STATUS.LEAVE) return `${p.leave.kind} till ${fmt(p.leave.to_date)}${p.leave.note ? ' · ' + p.leave.note : ''}`;
  if (p.status === STATUS.PARTIAL) return `Recurring: ${p.current.map((x) => `${x.audit.client_name} (${x.audit.date_note || 'recurring'})`).join(', ')}`;
  if (p.status === STATUS.RESERVED) return `Reserved for ${p.current.map((x) => x.audit.client_name).join(', ')}`;
  const next = p.upcoming.find((x) => x.start && x.start > date);
  const undated = p.upcoming.filter((x) => !x.start).map((x) => x.audit.client_name);
  const parts = [];
  if (next) parts.push(`Free till ${fmt(addDays(next.start, -1))} · next: ${next.audit.client_name}${next.status === 'tentative' ? ' (reserved)' : ''}`);
  else parts.push('No dated commitments after this');
  if (undated.length) parts.push(`dates not set: ${undated.join(', ')}`);
  return parts.join(' · ');
}

export default function Availability() {
  const { ctx, today, db } = useApp();
  const [params, setParams] = useSearchParams();
  const date = isValidISO(params.get('date')) ? params.get('date') : today;
  const setDate = (d) => setParams(d && d !== today ? { date: d } : {});
  const [showAllocated, setShowAllocated] = useState(false);

  const leaders = useMemo(() => peopleOn(ctx, 'leader', date), [ctx, date]);
  const articles = useMemo(() => peopleOn(ctx, 'article', date), [ctx, date]);
  const n = (list, s) => list.filter((p) => p.status === s).length;

  const exportRows = (list, cat) => list.map((p) => ({ cat, name: p.emp.name, status: p.status, detail: describe(p, date), freeFrom: fmt(p.freeFrom) }));
  const cols = [
    { header: 'Category', key: 'cat', width: 10 },
    { header: 'Name', key: 'name', width: 22 },
    { header: 'Status', key: 'status', width: 22 },
    { header: 'Free from', key: 'freeFrom', width: 13 },
    { header: 'Details', key: 'detail', width: 60 }
  ];
  const allRows = [...exportRows(leaders, 'Leader'), ...exportRows(articles, 'Article')];

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Availability &amp; Calendar</h1>
          <div className="sub">Pick any date to see which Leaders and Articles are free on that day.</div>
        </div>
        <div className="actions">
          <ExportButtons
            onExcel={() => exportExcel(`Availability ${date}`, [{ name: 'Availability', title: `Availability on ${fmtLong(date)}`, columns: cols, rows: allRows }])}
            onPdf={() => exportPdf(`Availability ${date}`, `Availability on ${fmtLong(date)}`, '', [
              { title: 'Leaders', columns: cols.slice(1), rows: exportRows(leaders, 'Leader') },
              { title: 'Articles', columns: cols.slice(1), rows: exportRows(articles, 'Article') }
            ])}
          />
        </div>
      </div>

      <section className="card" style={{ background: 'linear-gradient(135deg,#eff6ff,#f0fdf4)' }}>
        <div className="row" style={{ gap: 16, alignItems: 'flex-end' }}>
          <label className="field" style={{ fontSize: 14 }}>
            Select a date
            <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value || today)} style={{ fontSize: 18, fontWeight: 700, minHeight: 50, width: 220 }} />
          </label>
          <div className="row">
            {[['Today', 0], ['+7 days', 7], ['+15 days', 15], ['+30 days', 30], ['+60 days', 60]].map(([l, d]) => (
              <button key={l} className={`tab ${date === addDays(today, d) ? 'on' : ''}`} onClick={() => setDate(addDays(today, d))}>{l}</button>
            ))}
          </div>
          <div style={{ marginLeft: 'auto' }} className="stack">
            <strong style={{ fontSize: 18 }}>{fmtLong(date)}</strong>
            <span className="muted small">{date === today ? 'Today' : date > today ? `${diffDays(today, date)} days from today` : `${diffDays(date, today)} days ago`}</span>
          </div>
        </div>
        <div className="grid g4">
          <div className="kpi"><span className="k-label">Leaders available</span><span className="k-value" style={{ color: '#16A34A' }}>{n(leaders, STATUS.AVAILABLE)}</span><span className="k-note">of {leaders.length} · {n(leaders, STATUS.PARTIAL)} partially</span></div>
          <div className="kpi"><span className="k-label">Articles available</span><span className="k-value" style={{ color: '#16A34A' }}>{n(articles, STATUS.AVAILABLE)}</span><span className="k-note">of {articles.length} · {n(articles, STATUS.PARTIAL)} partially</span></div>
          <div className="kpi"><span className="k-label">Reserved / on leave</span><span className="k-value" style={{ color: '#6D28D9' }}>{n(leaders, STATUS.RESERVED) + n(articles, STATUS.RESERVED)} / {n(leaders, STATUS.LEAVE) + n(articles, STATUS.LEAVE)}</span><span className="k-note">Leaders + Articles</span></div>
          <div className="kpi"><span className="k-label">Allocated on this date</span><span className="k-value" style={{ color: '#2563EB' }}>{n(leaders, STATUS.ALLOCATED) + n(articles, STATUS.ALLOCATED)}</span><span className="k-note">{n(leaders, STATUS.ALLOCATED)} Leaders · {n(articles, STATUS.ALLOCATED)} Articles</span></div>
        </div>
      </section>

      <div className="grid g2" style={{ alignItems: 'start' }}>
        {[['Leaders', leaders, ''], ['Articles', articles, 'green']].map(([label, list, tone]) => (
          <section className="card" key={label}>
            <div className="card-head">
              <h2>{label} on {fmt(date, false)}</h2>
              <label className="checkbox small"><input type="checkbox" checked={showAllocated} onChange={(e) => setShowAllocated(e.target.checked)} /> Show allocated too</label>
            </div>
            {GROUPS.filter(([s]) => showAllocated || s !== STATUS.ALLOCATED).map(([s, title]) => {
              const g = list.filter((p) => p.status === s);
              if (!g.length && s !== STATUS.AVAILABLE) return null;
              return (
                <div key={s}>
                  <div className="row between" style={{ marginTop: 6 }}>
                    <span className="small bold muted" style={{ textTransform: 'uppercase', letterSpacing: '.5px' }}>{title} · {g.length}</span>
                  </div>
                  {g.map((p) => (
                    <div className="person" key={p.emp.id}>
                      <Initials name={p.emp.name} tone={tone} />
                      <div className="p-main">
                        <Link to={`/people/${p.emp.id}`}>{p.emp.name}</Link>
                        <span className="small muted">{describe(p, date)}</span>
                      </div>
                      <AvailChip status={p.status} />
                    </div>
                  ))}
                  {!g.length && <div className="muted" style={{ padding: '8px 0' }}>No one is fully free on this date. Tick “Show allocated too” to see when people free up.</div>}
                </div>
              );
            })}
          </section>
        ))}
      </div>

      <Gantt db={db} ctx={ctx} today={today} date={date} onPick={setDate} />
    </>
  );
}

function Gantt({ db, ctx, today, date, onPick }) {
  const [category, setCategory] = useState('leader');
  const [from, setFrom] = useState(() => addDays(date < today ? date : today, -14));
  const [weeks, setWeeks] = useState(12);
  const to = addDays(from, weeks * 7 - 1);
  const span = diffDays(from, to) + 1;
  const pos = (d) => (Math.max(0, Math.min(span, diffDays(from, d))) / span) * 100;

  const months = [];
  let m = parseISO(from);
  m = new Date(m.getFullYear(), m.getMonth(), 1);
  while (toISO(m) <= to) {
    const iso = toISO(m);
    if (iso >= from) months.push(iso);
    m = new Date(m.getFullYear(), m.getMonth() + 1, 1);
  }
  const people = db.employees.filter((e) => e.category === category && e.active !== false).sort((a, b) => a.name.localeCompare(b.name));

  const pickFromClick = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const frac = (e.clientX - r.left) / r.width;
    onPick(addDays(from, Math.floor(frac * span)));
  };

  return (
    <section className="card">
      <div className="card-head">
        <h2>Resource calendar (Gantt)</h2>
        <div className="toolbar">
          <div className="tabs">
            <button className={`tab ${category === 'leader' ? 'on' : ''}`} onClick={() => setCategory('leader')}>Leaders</button>
            <button className={`tab ${category === 'article' ? 'on' : ''}`} onClick={() => setCategory('article')}>Articles</button>
          </div>
          <label className="row small muted" style={{ gap: 6 }}>From <input className="input" type="date" value={from} onChange={(e) => e.target.value && setFrom(e.target.value)} style={{ width: 160 }} /></label>
          <select className="input" value={weeks} onChange={(e) => setWeeks(Number(e.target.value))} aria-label="Weeks shown">
            {[4, 8, 12, 16, 26].map((w) => <option key={w} value={w}>{w} weeks</option>)}
          </select>
          <button className="btn sm" onClick={() => setFrom(addDays(from, -28))}>‹ 4 weeks</button>
          <button className="btn sm" onClick={() => setFrom(addDays(from, 28))}>4 weeks ›</button>
        </div>
      </div>
      <div className="legend">
        <span><i style={{ background: '#3B82F6' }} />Confirmed</span>
        <span><i style={{ background: '#FBBF24' }} />Recurring (monthly)</span>
        <span><i style={{ border: '2px dashed #7c3aed', background: '#fff' }} />Reserved</span>
        <span><i style={{ background: '#94A3B8' }} />Leave / training</span>
        <span><i style={{ background: '#86EFAC' }} />Completed</span>
        <span><i style={{ background: '#DC2626', width: 3 }} />Today</span>
        <span><i style={{ background: '#16A34A', width: 3 }} />Selected date (click the chart to change)</span>
      </div>
      <div className="table-wrap">
        <div className="gantt">
          <div className="g-row head">
            <div />
            <div className="g-track" style={{ height: 30 }}>
              {months.map((mm) => <div key={mm} className="g-month" style={{ left: `${pos(mm)}%` }}>{fmt(mm).slice(3)}</div>)}
            </div>
          </div>
          {people.map((e) => {
            const list = (ctx.byEmp.get(e.id) || []).filter((x) => !x.inactive);
            const leaves = ctx.leavesByEmp.get(e.id) || [];
            const undated = list.filter((x) => x.undated && x.audit.status !== 'Completed');
            const bars = [
              ...list.map((x) => {
                const s = x.recurring ? from : x.start;
                const en = x.recurring ? to : x.end;
                if (!s || !en || en < from || s > to) return null;
                const cls = x.status === 'tentative' ? 'tentative' : x.recurring ? 'recurring' : x.audit.status === 'Completed' ? 'completed' : 'confirmed';
                return { key: 'a' + x.id, s, en, cls, label: x.audit.client_name, title: `${x.audit.client_name}: ${x.recurring ? x.audit.date_note || 'recurring' : `${fmt(x.start)} – ${fmt(x.end)}`}${x.status === 'tentative' ? ' (reserved)' : ''}` };
              }),
              ...leaves.filter((l) => l.to_date >= from && l.from_date <= to).map((l) => ({ key: 'l' + l.id, s: l.from_date, en: l.to_date, cls: 'leave', label: l.kind, title: `${l.kind}: ${fmt(l.from_date)} – ${fmt(l.to_date)}` }))
            ].filter(Boolean).sort((a, b) => a.s.localeCompare(b.s));
            const laneEnds = [];
            bars.forEach((b) => {
              let i = laneEnds.findIndex((e) => e < b.s);
              if (i < 0) { i = laneEnds.length; laneEnds.push(b.en); } else laneEnds[i] = b.en;
              b.lane = i;
            });
            const h = Math.max(1, laneEnds.length) * 26 + 12;
            return (
              <div className="g-row" key={e.id}>
                <div className="g-name" title={undated.length ? `Dates not set: ${undated.map((x) => x.audit.client_name).join(', ')}` : e.name}>
                  <Link to={`/people/${e.id}`} style={{ textDecoration: 'none', color: 'inherit' }}>{e.name}</Link>
                  {undated.length > 0 && <span className="muted small"> +{undated.length} undated</span>}
                </div>
                <div className="g-track" onClick={pickFromClick} style={{ cursor: 'crosshair', height: h }}>
                  {months.map((mm) => <div key={mm} className="g-month" style={{ left: `${pos(mm)}%` }} />)}
                  {bars.map((b) => (
                    <div key={b.key} className={`g-bar ${b.cls}`} style={{ top: 6 + b.lane * 26, left: `${pos(b.s)}%`, width: `${Math.max(0.8, pos(addDays(b.en, 1)) - pos(b.s))}%` }} title={b.title}>
                      {b.label}
                    </div>
                  ))}
                  {today >= from && today <= to && <div className="g-today" style={{ left: `${pos(today)}%` }} />}
                  {date >= from && date <= to && <div className="g-pick" style={{ left: `${pos(date)}%` }} />}
                </div>
              </div>
            );
          })}
          {!people.length && <div className="muted" style={{ padding: 16 }}>No {category === 'leader' ? 'Leaders' : 'Articles'} yet.</div>}
        </div>
      </div>
      <span className="muted small">Stacked bars on one row mean the person is on more than one audit at the same time. Hover a bar for exact dates.</span>
    </section>
  );
}

