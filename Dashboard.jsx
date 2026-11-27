import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Icon from '../components/Icons.jsx';
import { Kpi, Chip, AvailChip, AuditChip, BarList, Empty, Initials } from '../components/ui.jsx';
import { useApp, isPartner, visibleAudits, teamOf } from '../lib/useApp.js';
import { peopleOn, personOn, STATUS } from '../lib/availability.js';
import { addDays, diffDays, fmt } from '../lib/dates.js';

const greet = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

export default function Dashboard() {
  const { user } = useApp();
  return isPartner(user) ? <PartnerDashboard /> : <MyDashboard />;
}

function PartnerDashboard() {
  const { db, ctx, today, user } = useApp();
  const navigate = useNavigate();
  const [allArticles, setAllArticles] = useState(false);

  const m = useMemo(() => {
    const audits = db.audits;
    const count = (s) => audits.filter((a) => a.status === s).length;
    const leaders = peopleOn(ctx, 'leader', today);
    const articles = peopleOn(ctx, 'article', today);
    const soon = (list, n) => list.filter((p) => (p.status === STATUS.ALLOCATED || p.status === STATUS.LEAVE) && p.freeFrom <= addDays(today, n));
    const endOf = (a) => a.extended_end || a.end_date;
    const overdue = audits.filter((a) => a.status === 'Ongoing' && !a.recurring && endOf(a) && endOf(a) < today);
    const ending = audits
      .filter((a) => a.status === 'Ongoing' && endOf(a) && endOf(a) >= today && endOf(a) <= addDays(today, 15))
      .sort((a, b) => endOf(a).localeCompare(endOf(b)));
    const undated = audits.filter((a) => a.status === 'Planned' && !a.start_date && !a.recurring);
    const tentativeAudits = [...new Set(db.assignments.filter((x) => x.status === 'tentative').map((x) => x.audit_id))];

    const perPerson = (category) =>
      db.employees
        .filter((e) => e.category === category && e.active !== false)
        .map((e) => {
          const list = ctx.byEmp.get(e.id) || [];
          const live = list.filter((x) => x.audit.status === 'Ongoing');
          const planned = list.filter((x) => x.audit.status === 'Planned');
          return { label: e.name, id: e.id, values: [live.length, planned.length] };
        })
        .filter((x) => x.values[0] + x.values[1] > 0)
        .sort((a, b) => b.values[0] + b.values[1] - (a.values[0] + a.values[1]) || a.label.localeCompare(b.label));

    const industries = {};
    audits.forEach((a) => {
      const k = a.industry || 'Not set';
      industries[k] = (industries[k] || 0) + 1;
    });
    const industryList = Object.entries(industries)
      .map(([label, n]) => ({ label, values: [n] }))
      .sort((a, b) => b.values[0] - a.values[0] || a.label.localeCompare(b.label));

    const submittedToday = new Set(db.activities.filter((x) => x.date === today && x.status === 'submitted').map((x) => x.employee_id));
    const activePeople = db.employees.filter((e) => e.active !== false);

    // releases in the next 30 days, grouped by date
    const releases = {};
    [...leaders, ...articles].forEach((p) => {
      if (p.status === STATUS.ALLOCATED && p.freeFrom <= addDays(today, 30)) {
        (releases[p.freeFrom] ||= []).push(p.emp);
      }
    });
    const releaseList = Object.entries(releases).sort(([a], [b]) => a.localeCompare(b));

    return {
      total: audits.length, ongoing: count('Ongoing'), planned: count('Planned'), completed: count('Completed'), hold: count('On Hold'),
      leaders, articles, soon, overdue, ending, undated, tentativeAudits,
      leaderBars: perPerson('leader'), articleBars: perPerson('article'), industryList,
      submitted: submittedToday.size, pending: Math.max(0, activePeople.length - submittedToday.size), releaseList
    };
  }, [db, ctx, today]);

  const cnt = (list, s) => list.filter((p) => p.status === s).length;
  const busy = (list) => list.filter((p) => p.status === STATUS.ALLOCATED || p.status === STATUS.PARTIAL).length;

  return (
    <>
      <div className="page-head hero">
        <div>
          <span className="pill-tag">Partner view · all audits</span>
          <h1>
            {greet()}, <span>{user.name}</span>
          </h1>
          <div className="sub">
            Status as of {fmt(today)}
            {db.meta.lastImport ? ` · last Excel import ${db.meta.lastImport.at} (${db.meta.lastImport.fileName})` : ''}
          </div>
        </div>
        <div className="actions">
          <Link className="btn" to="/availability">
            <Icon name="calendar" /> Who is free on a date?
          </Link>
          <Link className="btn" to="/planning">
            Plan a new audit
          </Link>
          <Link className="btn primary" to="/audits?new=1">
            <Icon name="plus" /> Add audit
          </Link>
        </div>
      </div>

      {!db.audits.length && (
        <div className="card">
          <Empty title="No audits yet">
            <p>Import your allocation Excel to load audits, Leaders and Articles, or add audits one by one.</p>
            <Link className="btn primary" to="/data">
              <Icon name="upload" /> Import Excel tracker
            </Link>
          </Empty>
        </div>
      )}

      {(m.overdue.length > 0 || m.ending.length > 0 || m.undated.length > 0 || m.tentativeAudits.length > 0) && (
        <section className="grid g3">
          {m.overdue.length > 0 && (
            <Link className="alert amber" to="/audits?status=Ongoing">
              <Icon name="clock" size={22} />
              <div>
                <strong>{m.overdue.length} ongoing audit{m.overdue.length > 1 ? 's are' : ' is'} past the end date</strong>
                {m.overdue.map((a) => `${a.client_name} (${fmt(a.extended_end || a.end_date)})`).join(', ')}. Mark completed or extend.
              </div>
            </Link>
          )}
          {m.ending.length > 0 && (
            <Link className="alert blue" to="/audits?status=Ongoing">
              <Icon name="calendar" size={22} />
              <div>
                <strong>{m.ending.length} audit{m.ending.length > 1 ? 's' : ''} ending in the next 15 days</strong>
                {m.ending.slice(0, 4).map((a) => `${a.client_name} (${fmt(a.extended_end || a.end_date, false)})`).join(', ')}
                {m.ending.length > 4 ? '…' : ''}
              </div>
            </Link>
          )}
          {m.undated.length > 0 && (
            <Link className="alert amber" to="/audits?status=Planned">
              <Icon name="alert" size={22} />
              <div>
                <strong>{m.undated.length} planned audit{m.undated.length > 1 ? 's have' : ' has'} no dates</strong>
                {m.undated.map((a) => a.client_name).join(', ')}
              </div>
            </Link>
          )}
          {m.tentativeAudits.length > 0 && (
            <Link className="alert green" to={`/audits/${m.tentativeAudits[0]}`}>
              <Icon name="check" size={22} />
              <div>
                <strong>{m.tentativeAudits.length} audit{m.tentativeAudits.length > 1 ? 's have' : ' has'} reserved people to confirm</strong>
                {m.tentativeAudits.map((id) => ctx.auditsById.get(id)?.client_name).join(', ')}
              </div>
            </Link>
          )}
        </section>
      )}

      <section className="grid g4">
        <Kpi label="Total audits" value={m.total} note={m.hold ? `${m.hold} on hold` : 'In the register'} onClick={() => navigate('/audits')} />
        <Kpi label="Ongoing" value={m.ongoing} color="#2563EB" note={m.overdue.length ? `${m.overdue.length} past end date` : 'In progress'} onClick={() => navigate('/audits?status=Ongoing')} />
        <Kpi label="Planned" value={m.planned} color="#B45309" note={`${m.undated.length} without dates`} onClick={() => navigate('/audits?status=Planned')} />
        <Kpi label="Completed" value={m.completed} color="#16A34A" note="Closed audits" onClick={() => navigate('/audits?status=Completed')} />
        <Kpi label="Audit Leaders" value={m.leaders.length} note={`${busy(m.leaders)} working on audits today`} onClick={() => navigate('/leaders')} />
        <Kpi label="Articles" value={m.articles.length} note={`${busy(m.articles)} working on audits today`} onClick={() => navigate('/articles')} />
        <Kpi label="Leaders available today" value={cnt(m.leaders, STATUS.AVAILABLE)} color="#16A34A" note={`${cnt(m.leaders, STATUS.PARTIAL)} partially · ${cnt(m.leaders, STATUS.RESERVED)} reserved · ${cnt(m.leaders, STATUS.LEAVE)} on leave`} onClick={() => navigate('/availability')} />
        <Kpi label="Articles available today" value={cnt(m.articles, STATUS.AVAILABLE)} color="#16A34A" note={`${cnt(m.articles, STATUS.PARTIAL)} partially · ${cnt(m.articles, STATUS.RESERVED)} reserved · ${cnt(m.articles, STATUS.LEAVE)} on leave`} onClick={() => navigate('/availability')} />
      </section>

      <section className="grid g3">
        <div className="card span2">
          <div className="card-head">
            <h2>Leader-wise audit allocation</h2>
            <div className="legend">
              <span><i style={{ background: '#3B82F6' }} />Ongoing</span>
              <span><i style={{ background: '#93C5FD' }} />Planned</span>
            </div>
          </div>
          {m.leaderBars.length ? (
            <div className="grid g2" style={{ gap: '8px 32px' }}>
              <BarList items={m.leaderBars.slice(0, Math.ceil(m.leaderBars.length / 2))} max={Math.max(...m.leaderBars.map((x) => x.values[0] + x.values[1]))} />
              <BarList items={m.leaderBars.slice(Math.ceil(m.leaderBars.length / 2))} max={Math.max(...m.leaderBars.map((x) => x.values[0] + x.values[1]))} />
            </div>
          ) : (
            <span className="muted">No Leaders allocated yet.</span>
          )}
        </div>
        <div className="card">
          <h2>Becoming available</h2>
          <span className="muted small">From planned end dates of current audits (not yet confirmed releases)</span>
          <table className="tbl">
            <thead>
              <tr>
                <th />
                <th>7 days</th>
                <th>15 days</th>
                <th>30 days</th>
              </tr>
            </thead>
            <tbody>
              {[['Leaders', m.leaders, 'blue'], ['Articles', m.articles, 'green']].map(([label, list, tone]) => (
                <tr key={label}>
                  <td className="bold">{label}</td>
                  {[7, 15, 30].map((n) => (
                    <td key={n}>
                      <Chip tone={tone}>{m.soon(list, n).length}</Chip>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <div className="stack small" style={{ maxHeight: 220, overflow: 'auto' }}>
            {m.releaseList.slice(0, 8).map(([date, people]) => (
              <div key={date}>
                <strong>Free from {fmt(date, false)}</strong> · <span className="muted">{people.map((p) => p.name).join(', ')}</span>
              </div>
            ))}
            {!m.releaseList.length && <span className="muted">No releases in the next 30 days.</span>}
          </div>
          <Link to="/availability" className="small">Open availability &amp; calendar →</Link>
        </div>
      </section>

      <section className="grid g3">
        <div className="card">
          <h2>Resource utilisation · today</h2>
          {[['Leaders on an audit', busy(m.leaders), m.leaders.length, '#3B82F6'], ['Articles on an audit', busy(m.articles), m.articles.length, '#16A34A']].map(([label, n, t, c]) => (
            <div className="stack" key={label} style={{ gap: 6 }}>
              <div className="row between">
                <span>{label}</span>
                <strong>
                  {n} / {t} {t ? `(${Math.round((n / t) * 100)}%)` : ''}
                </strong>
              </div>
              <div className="meter">
                <div style={{ width: `${t ? (n / t) * 100 : 0}%`, background: c }} />
              </div>
            </div>
          ))}
          <div className="stack" style={{ borderTop: '1px solid var(--line-l)', paddingTop: 12 }}>
            <strong>Daily activity reports · today</strong>
            <div className="grid g2" style={{ gap: 10 }}>
              <div className="alert green" style={{ flexDirection: 'column', gap: 0 }}>
                <span style={{ fontSize: 26, fontWeight: 900 }}>{m.submitted}</span>Submitted
              </div>
              <div className="alert amber" style={{ flexDirection: 'column', gap: 0 }}>
                <span style={{ fontSize: 26, fontWeight: 900 }}>{m.pending}</span>Pending
              </div>
            </div>
            <Link to="/activity" className="small">Open daily activity →</Link>
          </div>
        </div>
        <div className="card">
          <h2>Industry-wise audits</h2>
          <BarList items={m.industryList.slice(0, 10)} colors={['#16A34A']} />
          {m.industryList.length > 10 && <span className="muted small">+ {m.industryList.length - 10} more industries</span>}
        </div>
        <div className="card">
          <div className="card-head">
            <h2>Article-wise allocation</h2>
            <div className="legend">
              <span><i style={{ background: '#16A34A' }} />Ongoing</span>
              <span><i style={{ background: '#86EFAC' }} />Planned</span>
            </div>
          </div>
          <BarList items={allArticles ? m.articleBars : m.articleBars.slice(0, 10)} colors={['#16A34A', '#86EFAC']} labelWidth={120} />
          {m.articleBars.length > 10 && (
            <button className="btn sm" onClick={() => setAllArticles((v) => !v)}>
              {allArticles ? 'Show top 10' : `Show all ${m.articleBars.length}`}
            </button>
          )}
        </div>
      </section>

      <section className="card">
        <div className="card-head">
          <h2>Audits approaching end date</h2>
          <Link to="/audits" className="small">View register →</Link>
        </div>
        {[...m.overdue, ...m.ending].length ? (
          <div className="table-wrap">
            <table className="tbl" style={{ minWidth: 760 }}>
              <thead>
                <tr>
                  <th>Audit</th>
                  <th>Leaders</th>
                  <th>Articles</th>
                  <th>Planned end</th>
                  <th>Due</th>
                </tr>
              </thead>
              <tbody>
                {[...m.overdue, ...m.ending].map((a) => {
                  const t = teamOf(db, a.id);
                  const end = a.extended_end || a.end_date;
                  const d = diffDays(today, end);
                  return (
                    <tr key={a.id} className="click" onClick={() => navigate(`/audits/${a.id}`)}>
                      <td className="bold">{a.client_name}</td>
                      <td>{t.leaders.map((x) => x.emp.name).join(', ') || '—'}</td>
                      <td>{t.articles.map((x) => x.emp.name).join(', ') || '—'}</td>
                      <td className="nowrap">{fmt(end)}</td>
                      <td>{d < 0 ? <Chip tone="red">Overdue {-d} days</Chip> : d === 0 ? <Chip tone="amber">Today</Chip> : <Chip tone={d <= 7 ? 'amber' : 'blue'}>In {d} days</Chip>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <span className="muted">No ongoing audits end in the next 15 days.</span>
        )}
      </section>
    </>
  );
}

function MyDashboard() {
  const { db, ctx, today, user } = useApp();
  const navigate = useNavigate();
  const me = db.employees.find((e) => e.id === user.employee_id);
  if (!me) {
    return (
      <div className="card">
        <Empty title="Your login is not linked to a Leader or Article yet">Ask the Partner to link your login under Users &amp; Logins.</Empty>
      </div>
    );
  }
  const st = personOn(ctx, me.id, today);
  const audits = visibleAudits(db, user).filter((a) => a.status !== 'Completed');
  const mine = db.activities.filter((x) => x.employee_id === me.id && x.date === today);
  const submitted = mine.some((x) => x.status === 'submitted');
  const team = user.role === 'leader'
    ? [...new Map(audits.flatMap((a) => teamOf(db, a.id).articles).map((x) => [x.emp.id, x.emp])).values()]
    : [];

  return (
    <>
      <div className="page-head hero">
        <div>
          <span className="pill-tag">{user.role === 'leader' ? 'Audit Leader' : 'Article Assistant'}</span>
          <h1>
            {greet()}, <span>{me.name}</span>
          </h1>
          <div className="sub">{fmt(today)}</div>
        </div>
        <div className="actions">
          <Link className="btn primary" to="/activity?new=1">
            <Icon name="plus" /> Add today's activity
          </Link>
        </div>
      </div>
      <section className="grid g4">
        <div className="kpi">
          <span className="k-label">My status today</span>
          <span style={{ marginTop: 6 }}>
            <AvailChip status={st.status} />
          </span>
          <span className="k-note">{st.expectedRelease ? `Expected release ${fmt(st.expectedRelease)}` : 'Not on a dated audit today'}</span>
        </div>
        <Kpi label="My active audits" value={audits.length} />
        <Kpi label="Free from" value={fmt(st.freeFrom, false)} note="Based on planned end dates" color="#16A34A" />
        <div className="kpi">
          <span className="k-label">Today's activity report</span>
          <span style={{ marginTop: 6 }}>{submitted ? <Chip tone="green">Submitted</Chip> : mine.length ? <Chip tone="amber">Draft saved</Chip> : <Chip tone="red">Not submitted</Chip>}</span>
          <Link to="/activity" className="k-note">Open daily activity →</Link>
        </div>
      </section>
      <section className="grid g2">
        <div className="card">
          <h2>My audits</h2>
          {audits.length ? (
            audits.map((a) => {
              const t = teamOf(db, a.id);
              return (
                <div className="person" key={a.id} style={{ cursor: 'pointer' }} onClick={() => navigate(`/audits/${a.id}`)}>
                  <div className="p-main">
                    <Link to={`/audits/${a.id}`}>{a.client_name}</Link>
                    <span className="small muted">
                      {a.recurring ? a.date_note || 'Recurring' : `${fmt(a.start_date)} – ${fmt(a.extended_end || a.end_date)}`} · Leaders: {t.leaders.map((x) => x.emp.name).join(', ') || '—'}
                    </span>
                  </div>
                  <AuditChip status={a.status} />
                </div>
              );
            })
          ) : (
            <span className="muted">No audits assigned.</span>
          )}
        </div>
        {user.role === 'leader' ? (
          <div className="card">
            <h2>My Articles</h2>
            {team.length ? (
              team.map((e) => {
                const s = personOn(ctx, e.id, today);
                const did = db.activities.some((x) => x.employee_id === e.id && x.date === today && x.status === 'submitted');
                return (
                  <div className="person" key={e.id}>
                    <Initials name={e.name} tone="green" />
                    <div className="p-main">
                      <Link to={`/people/${e.id}`}>{e.name}</Link>
                      <span className="small muted">Free from {fmt(s.freeFrom)}</span>
                    </div>
                    {did ? <Chip tone="green">Report in</Chip> : <Chip tone="amber">No report today</Chip>}
                  </div>
                );
              })
            ) : (
              <span className="muted">No Articles on your audits.</span>
            )}
          </div>
        ) : (
          <div className="card">
            <h2>Upcoming</h2>
            {st.upcoming.length ? (
              st.upcoming.map((x) => (
                <div className="person" key={x.id}>
                  <div className="p-main">
                    <strong>{x.audit.client_name}</strong>
                    <span className="small muted">{x.start ? `Starts ${fmt(x.start)}` : 'Dates not set yet'}</span>
                  </div>
                  {x.status === 'tentative' && <Chip tone="purple">Reserved</Chip>}
                </div>
              ))
            ) : (
              <span className="muted">Nothing upcoming.</span>
            )}
          </div>
        )}
      </section>
    </>
  );
}
