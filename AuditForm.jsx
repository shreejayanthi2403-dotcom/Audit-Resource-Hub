import { useState } from 'react';
import { Modal, Field } from './ui.jsx';
import { AUDIT_STATUSES, PRIORITIES, ENGAGEMENT_TYPES, createAudit, updateAudit } from '../lib/store.js';

const numOrNull = (v) => (v === '' || v === null || v === undefined ? null : Number(v));

/** Create or edit an audit. `limited` = Leader editing their own audit (progress + expected completion only). */
export default function AuditForm({ audit, actor, onClose, onSaved, limited }) {
  const [f, setF] = useState(() => ({
    client_name: '', listed: 'Unlisted', industry: '', status: 'Planned', status_note: '',
    start_date: '', end_date: '', date_note: '', recurring: false, articles_required: '', leaders_required: '',
    location: '', priority: '', engagement_type: '', remarks: '', articles_note: '',
    actual_start: '', actual_end: '', extended_end: '', progress_note: '',
    ...Object.fromEntries(Object.entries(audit || {}).map(([k, v]) => [k, v ?? '']))
  }));
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

  const save = () => {
    setErr('');
    try {
      if (!limited && !String(f.client_name).trim()) throw new Error('Client name is required');
      const end = f.extended_end || f.end_date;
      if (f.start_date && end && end < f.start_date) throw new Error('End date cannot be before start date');
      const data = limited
        ? { progress_note: f.progress_note, extended_end: f.extended_end || null, actual_start: f.actual_start || null }
        : {
            client_name: f.client_name, listed: f.listed, industry: f.industry, status: f.status, status_note: f.status_note,
            start_date: f.start_date || null, end_date: f.end_date || null, date_note: f.date_note, recurring: !!f.recurring,
            articles_required: numOrNull(f.articles_required), leaders_required: numOrNull(f.leaders_required),
            location: f.location, priority: f.priority, engagement_type: f.engagement_type, remarks: f.remarks, articles_note: f.articles_note,
            actual_start: f.actual_start || null, actual_end: f.actual_end || null, extended_end: f.extended_end || null, progress_note: f.progress_note
          };
      let id = audit?.id;
      if (id) updateAudit(actor, id, data, limited ? 'Progress updated by Leader' : 'Audit updated');
      else id = createAudit(actor, data).id;
      onClose();
      onSaved?.(id);
    } catch (e) {
      setErr(e.message);
    }
  };

  return (
    <Modal
      title={audit?.id ? (limited ? `Update progress · ${audit.client_name}` : `Edit audit · ${audit.client_name}`) : 'Add audit'}
      onClose={onClose}
      wide
      footer={
        <>
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn primary" onClick={save}>Save</button>
        </>
      }
    >
      {err && <div className="err">{err}</div>}
      {limited ? (
        <div className="grid g3">
          <Field label="Actual start date">
            <input className="input" type="date" value={f.actual_start} onChange={set('actual_start')} />
          </Field>
          <Field label="Expected completion (extension)" hint={`Planned end: ${audit.end_date || 'not set'}`}>
            <input className="input" type="date" value={f.extended_end} onChange={set('extended_end')} />
          </Field>
          <div />
          <Field label="Progress update" style={{ gridColumn: '1 / -1' }}>
            <textarea className="input" value={f.progress_note} onChange={set('progress_note')} placeholder="Where the audit stands, what is left" />
          </Field>
        </div>
      ) : (
        <>
          <div className="grid g3">
            <Field label="Audit / Client name *">
              <input className="input" value={f.client_name} onChange={set('client_name')} />
            </Field>
            <Field label="Listed / Unlisted">
              <select className="input" value={f.listed} onChange={set('listed')}>
                {['Listed', 'Unlisted', 'Listed ?', 'Unlisted ?', ''].map((x) => <option key={x} value={x}>{x || 'Not set'}</option>)}
              </select>
            </Field>
            <Field label="Industry">
              <input className="input" value={f.industry} onChange={set('industry')} />
            </Field>
            <Field label="Status">
              <select className="input" value={f.status} onChange={set('status')}>
                {AUDIT_STATUSES.map((x) => <option key={x}>{x}</option>)}
              </select>
            </Field>
            <Field label="Status note" hint='e.g. "To be planned in Dec"'>
              <input className="input" value={f.status_note} onChange={set('status_note')} />
            </Field>
            <Field label="Priority">
              <select className="input" value={f.priority} onChange={set('priority')}>
                <option value="">Not set</option>
                {PRIORITIES.map((x) => <option key={x}>{x}</option>)}
              </select>
            </Field>
            <Field label="Planned start date">
              <input className="input" type="date" value={f.start_date} onChange={set('start_date')} />
            </Field>
            <Field label="Planned end date">
              <input className="input" type="date" value={f.end_date} onChange={set('end_date')} />
            </Field>
            <Field label="Extended to (audit extension)">
              <input className="input" type="date" value={f.extended_end} onChange={set('extended_end')} />
            </Field>
            <Field label="Actual start date">
              <input className="input" type="date" value={f.actual_start} onChange={set('actual_start')} />
            </Field>
            <Field label="Actual completion date">
              <input className="input" type="date" value={f.actual_end} onChange={set('actual_end')} />
            </Field>
            <Field label="Recurring / date note" hint='e.g. "Monthly"'>
              <div className="row" style={{ flexWrap: 'nowrap' }}>
                <input className="input" value={f.date_note} onChange={set('date_note')} />
                <label className="checkbox nowrap">
                  <input type="checkbox" checked={!!f.recurring} onChange={set('recurring')} /> Recurring
                </label>
              </div>
            </Field>
            <Field label="Leaders required">
              <input className="input" type="number" min="0" value={f.leaders_required} onChange={set('leaders_required')} />
            </Field>
            <Field label="Articles required">
              <input className="input" type="number" min="0" value={f.articles_required} onChange={set('articles_required')} />
            </Field>
            <Field label="Location / Branch">
              <input className="input" value={f.location} onChange={set('location')} />
            </Field>
            <Field label="Engagement type">
              <select className="input" value={f.engagement_type} onChange={set('engagement_type')}>
                <option value="">Not set</option>
                {ENGAGEMENT_TYPES.map((x) => <option key={x}>{x}</option>)}
              </select>
            </Field>
          </div>
          <div className="grid g2">
            <Field label="Remarks">
              <textarea className="input" value={f.remarks} onChange={set('remarks')} />
            </Field>
            <Field label="Article note (text from Excel)">
              <textarea className="input" value={f.articles_note} onChange={set('articles_note')} />
            </Field>
          </div>
          <p className="muted small" style={{ margin: 0 }}>
            Leaders and Articles are added on the audit page after saving.
          </p>
        </>
      )}
    </Modal>
  );
}
