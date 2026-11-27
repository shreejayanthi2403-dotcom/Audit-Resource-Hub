import { useEffect, useMemo, useState } from 'react';
import Icon from './Icons.jsx';
import { STATUS_TONE } from '../lib/availability.js';

export function Chip({ tone = 'grey', children, title }) {
  return (
    <span className={`chip ${tone}`} title={title}>
      {children}
    </span>
  );
}

export function AvailChip({ status }) {
  return <Chip tone={STATUS_TONE[status] || 'grey'}>{status}</Chip>;
}

const AUDIT_TONE = { Ongoing: 'blue', Planned: 'amber', Completed: 'green', 'On Hold': 'grey' };
export function AuditChip({ status }) {
  return <Chip tone={AUDIT_TONE[status] || 'grey'}>{status}</Chip>;
}

export function Modal({ title, onClose, children, footer, wide }) {
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <Icon name="close" />
          </button>
        </div>
        {children}
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function Field({ label, hint, children, style }) {
  return (
    <label className="field" style={style}>
      <span>{label}</span>
      {children}
      {hint && <span className="hint">{hint}</span>}
    </label>
  );
}

export function Kpi({ label, value, note, color, onClick, on }) {
  const inner = (
    <>
      <span className="k-label">{label}</span>
      <span className="k-value" style={{ color }}>
        {value}
      </span>
      {note && <span className="k-note">{note}</span>}
    </>
  );
  if (onClick)
    return (
      <button type="button" className={`kpi ${on ? 'on' : ''}`} onClick={onClick}>
        {inner}
      </button>
    );
  return <div className="kpi">{inner}</div>;
}

export function Empty({ title, children }) {
  return (
    <div className="empty">
      <strong>{title}</strong>
      {children}
    </div>
  );
}

export function Initials({ name, tone }) {
  const ini = String(name || '?')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');
  return <div className={`avatar ${tone || ''}`}>{ini}</div>;
}

export function Search({ value, onChange, placeholder }) {
  return (
    <label className="search">
      <Icon name="search" />
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
    </label>
  );
}

/** Generic sortable table. columns: [{ key, label, render?, sort?: (row)=>value, className? }] */
export function DataTable({ columns, rows, onRowClick, empty, initialSort, minWidth = 900, rowKey = 'id' }) {
  const [sort, setSort] = useState(initialSort || null);
  const sorted = useMemo(() => {
    if (!sort) return rows;
    const col = columns.find((c) => c.key === sort.key);
    if (!col) return rows;
    const val = col.sort || ((r) => r[col.key]);
    return [...rows].sort((a, b) => {
      const x = val(a), y = val(b);
      const c = x === y ? 0 : x === null || x === undefined || x === '' ? 1 : y === null || y === undefined || y === '' ? -1 : typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y));
      return sort.dir === 'asc' ? c : -c;
    });
  }, [rows, sort, columns]);
  const click = (c) => {
    if (c.sortable === false) return;
    setSort((s) => (s && s.key === c.key ? { key: c.key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key: c.key, dir: 'asc' }));
  };
  if (!rows.length) return empty || <Empty title="Nothing to show">Try changing the filters.</Empty>;
  return (
    <div className="table-wrap">
      <table className="tbl" style={{ minWidth }}>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key} className={c.sortable === false ? '' : 'sortable'} onClick={() => click(c)} aria-sort={sort?.key === c.key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}>
                {c.label}
                {sort?.key === c.key ? (sort.dir === 'asc' ? ' ▲' : ' ▼') : ''}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map((r) => (
            <tr key={r[rowKey]} className={onRowClick ? 'click' : ''} onClick={onRowClick ? () => onRowClick(r) : undefined}>
              {columns.map((c) => (
                <td key={c.key} className={c.className}>
                  {c.render ? c.render(r) : r[c.key] ?? '—'}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ExportButtons({ onExcel, onPdf }) {
  const [busy, setBusy] = useState('');
  const run = async (kind, fn) => {
    setBusy(kind);
    try {
      await fn();
    } catch (e) {
      alert('Export failed: ' + e.message);
    } finally {
      setBusy('');
    }
  };
  return (
    <>
      {onExcel && (
        <button className="btn" onClick={() => run('x', onExcel)} disabled={!!busy}>
          <Icon name="download" /> {busy === 'x' ? 'Preparing…' : 'Excel'}
        </button>
      )}
      {onPdf && (
        <button className="btn" onClick={() => run('p', onPdf)} disabled={!!busy}>
          <Icon name="download" /> {busy === 'p' ? 'Preparing…' : 'PDF'}
        </button>
      )}
    </>
  );
}

export function BarList({ items, max, colors = ['#3B82F6', '#93C5FD'], labelWidth }) {
  const m = max || Math.max(1, ...items.map((i) => i.values.reduce((a, b) => a + b, 0)));
  return (
    <div className="stack">
      {items.map((it) => (
        <div className="bar-row" key={it.label} title={it.title}>
          <span className="b-label" style={labelWidth ? { width: labelWidth } : undefined}>
            {it.label}
          </span>
          <div className="bar-track">
            {it.values.map((v, i) => (v > 0 ? <span key={i} className="bar-seg" style={{ width: `${(v / m) * 100}%`, background: colors[i] }} /> : null))}
          </div>
          <span className="b-val">{it.values.reduce((a, b) => a + b, 0)}</span>
        </div>
      ))}
    </div>
  );
}
