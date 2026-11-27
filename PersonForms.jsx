import { useState } from 'react';
import { Modal, Field } from './ui.jsx';
import { createEmployee, updateEmployee, addLeave } from '../lib/store.js';
import { todayISO } from '../lib/dates.js';

export function PersonModal({ person, category, db, actor, onClose }) {
  const cat = person?.category || category;
  const [f, setF] = useState({ name: '', designation: '', expertise: '', reporting_leader_id: '', email: '', phone: '', notes: '', ...(person || {}) });
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const leaders = db.employees.filter((e) => e.category === 'leader' && e.active !== false).sort((a, b) => a.name.localeCompare(b.name));
  const save = () => {
    try {
      const data = { name: f.name, designation: f.designation, expertise: f.expertise, email: f.email, phone: f.phone, notes: f.notes, reporting_leader_id: f.reporting_leader_id ? Number(f.reporting_leader_id) : null };
      if (person) updateEmployee(actor, person.id, data);
      else createEmployee(actor, { ...data, category: cat });
      onClose();
    } catch (e) {
      setErr(e.message);
    }
  };
  return (
    <Modal title={person ? `Edit ${person.name}` : `Add ${cat === 'leader' ? 'Leader' : 'Article'}`} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" onClick={save}>Save</button></>}>
      {err && <div className="err">{err}</div>}
      <div className="grid g2">
        <Field label="Name *"><input className="input" value={f.name} onChange={set('name')} /></Field>
        <Field label="Designation"><input className="input" value={f.designation} onChange={set('designation')} placeholder={cat === 'leader' ? 'e.g. Manager, Senior' : 'e.g. 2nd year article'} /></Field>
        {cat === 'leader' ? (
          <Field label="Industry expertise" style={{ gridColumn: '1 / -1' }}><input className="input" value={f.expertise} onChange={set('expertise')} placeholder="e.g. Hotels, FMCG, NBFC" /></Field>
        ) : (
          <Field label="Reporting Leader">
            <select className="input" value={f.reporting_leader_id || ''} onChange={set('reporting_leader_id')}>
              <option value="">Not set</option>
              {leaders.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
          </Field>
        )}
        <Field label="Email"><input className="input" value={f.email} onChange={set('email')} /></Field>
        <Field label="Phone"><input className="input" value={f.phone} onChange={set('phone')} /></Field>
        <Field label="Notes" style={{ gridColumn: '1 / -1' }}><textarea className="input" value={f.notes} onChange={set('notes')} /></Field>
      </div>
      {person && (
        <label className="checkbox">
          <input type="checkbox" checked={person.active !== false} onChange={(e) => { updateEmployee(actor, person.id, { active: e.target.checked }); onClose(); }} />
          Active (untick when the person leaves the firm)
        </label>
      )}
    </Modal>
  );
}

export function LeaveModal({ db, actor, employeeId, onClose }) {
  const [f, setF] = useState({ employee_id: employeeId || '', kind: 'Leave', from_date: todayISO(), to_date: todayISO(), note: '' });
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const people = db.employees.filter((e) => e.active !== false).sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
  const save = () => {
    try {
      if (!f.employee_id) throw new Error('Choose a person');
      addLeave(actor, { ...f, employee_id: Number(f.employee_id) });
      onClose();
    } catch (e) {
      setErr(e.message);
    }
  };
  return (
    <Modal title="Record leave / training" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" onClick={save}>Save</button></>}>
      {err && <div className="err">{err}</div>}
      <div className="grid g2">
        <Field label="Person">
          <select className="input" value={f.employee_id} onChange={set('employee_id')} disabled={!!employeeId}>
            <option value="">Choose…</option>
            {people.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.category === 'leader' ? 'Leader' : 'Article'})</option>)}
          </select>
        </Field>
        <Field label="Type">
          <select className="input" value={f.kind} onChange={set('kind')}>
            <option>Leave</option>
            <option>Training</option>
            <option>Exam leave</option>
            <option>Other</option>
          </select>
        </Field>
        <Field label="From"><input className="input" type="date" value={f.from_date} onChange={set('from_date')} /></Field>
        <Field label="To"><input className="input" type="date" value={f.to_date} onChange={set('to_date')} /></Field>
        <Field label="Note" style={{ gridColumn: '1 / -1' }}><input className="input" value={f.note} onChange={set('note')} /></Field>
      </div>
    </Modal>
  );
}
