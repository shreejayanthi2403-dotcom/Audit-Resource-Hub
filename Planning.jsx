import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Icon from '../components/Icons.jsx';
import { Chip, Field, Initials } from '../components/ui.jsx';
import { useApp } from '../lib/useApp.js';
import { fitForPeriod } from '../lib/availability.js';
import { diffDays, fmt } from '../lib/dates.js';
import { reserveForNewAudit, ENGAGEMENT_TYPES, PRIORITIES } from '../lib/store.js';

const TONE = { full: 'green', partial: 'amber', later: 'blue', none: 'grey' };
const TITLE = { full: 'Free for the whole period', partial: 'Partly free', later: 'Free later in the period', none: 'Busy for the whole period' };

export default function Planning() {
  const { db, ctx, user } = useApp();
  const navigate = useNavigate();
  const [f, setF] = useState({ client_name: '', industry: '', listed: 'Unlisted', engagement_type: '', location: '', priority: '', start_date: '', end_date: '', leaders_required: 1, articles_required: 2, remarks: '' });
  const [pick, setPick] = useState({ leader: new Set(), article: new Set() });
  const [showBusy, setShowBusy] = useState(false);
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const ready = f.start_date && f.end_date && f.end_date >= f.start_date;

  const ranked = useMemo(() => {
    if (!ready) return null;
    const ind = f.industry.trim().toLowerCase();
    const make = (category) =>
      db.employees
        .filter((e) => e.category === category && e.active !== false)
        .map((e) => {
          const fit = fitForPeriod(ctx, e.id, f.start_date, f.end_date);
          const handled = ind && (ctx.byEmp.get(e.id) || []).some((x) => (x.audit.industry || '').toLowerCase().includes(ind));
          const expert = ind && (e.expertise || '').toLowerCase().includes(ind);
          return { e, fit, match: handled || expert };
        })
        .sort((a, b) => a.fit.rank - b.fit.rank || Number(b.match) - Number(a.match) || a.e.name.localeCompare(b.e.name));
    return { leader: make('leader'), article: make('article') };
  }, [db, ctx, ready, f.start_date, f.end_date, f.industry]);

  const toggle = (cat, id) =>
    setPick((p) => {
      const s = new Set(p[cat]);
      s.has(id) ? s.delete(id) : s.add(id);
      return { ...p, [cat]: s };
    });

  const reserve = () => {
    setErr('');
    try {
      if (!f.client_name.trim()) throw new Error('Enter the client name');
      if (!ready) throw new Error('Enter valid expected dates');
      const a = reserveForNewAudit(
        user,
        {
          client_name: f.client_name, industry: f.industry, listed: f.listed, engagement_type: f.engagement_type, location: f.location, priority: f.priority,
          start_date: f.start_date, end_date: f.end_date, leaders_required: Number(f.leaders_required) || null, articles_required: Number(f.articles_required) || null,
          remarks: f.remarks, status_note: 'New audit · resources reserved'
        },
        [...pick.leader],
        [...pick.article]
      );
      navigate(`/audits/${a.id}`);
    } catch (e) {
      setErr(e.message);
    }
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Future Audit Planning</h1>
          <div className="sub">Enter a new audit to see who is free, then reserve people tentatively. Confirm the allocation later from the audit page.</div>
        </div>
      </div>

      <section className="card">
        <h2>New audit</h2>
        <div className="grid g4">
          <Field label="Client name *"><input className="input" value={f.client_name} onChange={set('client_name')} /></Field>
          <Field label="Industry" hint="Matching experience is highlighted"><input className="input" value={f.industry} onChange={set('industry')} /></Field>
          <Field label="Expected commencement *"><input className="input" type="date" value={f.start_date} onChange={set('start_date')} /></Field>
          <Field label="Expected completion *"><input className="input" type="date" value={f.end_date} onChange={set('end_date')} /></Field>
          <Field label="Leaders required"><input className="input" type="number" min="0" value={f.leaders_required} onChange={set('leaders_required')} /></Field>
          <Field label="Articles required"><input className="input" type="number" min="0" value={f.articles_required} onChange={set('articles_required')} /></Field>
          <Field label="Listed / Unlisted">
            <select className="input" value={f.listed} onChange={set('listed')}><option>Listed</option><option>Unlisted</option></select>
          </Field>
          <Field label="Engagement type">
            <select className="input" value={f.engagement_type} onChange={set('engagement_type')}><option value="">Not set</option>{ENGAGEMENT_TYPES.map((x) => <option key={x}>{x}</option>)}</select>
          </Field>
          <Field label="Location / Branch"><input className="input" value={f.location} onChange={set('location')} /></Field>
          <Field label="Priority">
            <select className="input" value={f.priority} onChange={set('priority')}><option value="">Not set</option>{PRIORITIES.map((x) => <option key={x}>{x}</option>)}</select>
          </Field>
          <Field label="Remarks" style={{ gridColumn: 'span 2' }}><input className="input" value={f.remarks} onChange={set('remarks')} /></Field>
        </div>
        {f.start_date && f.end_date && f.end_date < f.start_date && <div className="err">Completion date is before commencement.</div>}
        {ready && <span className="muted">Period: {fmt(f.start_date)} – {fmt(f.end_date)} ({diffDays(f.start_date, f.end_date) + 1} days)</span>}
      </section>

      {!ready ? (
        <section className="card">
          <div className="empty"><strong>Enter the expected dates</strong>Available Leaders and Articles appear here.</div>
        </section>
      ) : (
        <>
          <div className="row between">
            <label className="checkbox"><input type="checkbox" checked={showBusy} onChange={(e) => setShowBusy(e.target.checked)} /> Also show people who are busy for the whole period</label>
            <div className="row">
              <Chip tone={pick.leader.size >= Number(f.leaders_required || 0) ? 'green' : 'amber'}>Leaders {pick.leader.size} / {f.leaders_required || 0}</Chip>
              <Chip tone={pick.article.size >= Number(f.articles_required || 0) ? 'green' : 'amber'}>Articles {pick.article.size} / {f.articles_required || 0}</Chip>
              <button className="btn primary" onClick={reserve} disabled={!pick.leader.size && !pick.article.size}><Icon name="check" /> Reserve tentatively</button>
            </div>
          </div>
          {err && <div className="err">{err}</div>}
          <div className="grid g2" style={{ alignItems: 'start' }}>
            {[['leader', 'Leaders', ''], ['article', 'Articles', 'green']].map(([cat, label, tone]) => {
              const list = ranked[cat].filter((x) => showBusy || x.fit.fit !== 'none');
              const groups = ['full', 'partial', 'later', 'none'];
              return (
                <section className="card" key={cat}>
                  <h2>{label} · {ranked[cat].filter((x) => x.fit.fit === 'full').length} free for the whole period</h2>
                  {groups.map((g) => {
                    const items = list.filter((x) => x.fit.fit === g);
                    if (!items.length) return null;
                    return (
                      <div key={g}>
                        <div className="small bold muted" style={{ textTransform: 'uppercase', letterSpacing: '.5px', marginTop: 6 }}>{TITLE[g]} · {items.length}</div>
                        {items.map(({ e, fit, match }) => (
                          <label className="person" key={e.id} style={{ cursor: 'pointer' }}>
                            <input type="checkbox" checked={pick[cat].has(e.id)} onChange={() => toggle(cat, e.id)} style={{ width: 20, height: 20 }} aria-label={`Select ${e.name}`} />
                            <Initials name={e.name} tone={tone} />
                            <div className="p-main">
                              <span className="row" style={{ gap: 6 }}>
                                <Link to={`/people/${e.id}`} onClick={(ev) => ev.stopPropagation()}>{e.name}</Link>
                                {match && <Chip tone="blue">{f.industry} experience</Chip>}
                              </span>
                              <span className="small muted">{fit.label}</span>
                            </div>
                            <Chip tone={TONE[g]}>{g === 'full' ? 'Free' : g === 'none' ? 'Busy' : 'Partly'}</Chip>
                          </label>
                        ))}
                      </div>
                    );
                  })}
                  {!list.length && <span className="muted">No one free in this period.</span>}
                </section>
              );
            })}
          </div>
        </>
      )}
    </>
  );
}
