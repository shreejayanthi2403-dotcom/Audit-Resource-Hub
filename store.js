// Central data store. Data is kept in the browser's localStorage so it survives refresh
// and reopening. Every change goes through a function here and is written to the
// history (audit trail) with date, time and user.
import { useSyncExternalStore } from 'react';
import { nowStamp, todayISO } from './dates.js';

const KEY = 'audit-resource-hub:data:v1';
const SESSION_KEY = 'audit-resource-hub:session:v1';

function emptyDb() {
  return {
    version: 1,
    seq: 1,
    meta: { createdAt: nowStamp(), lastImport: null },
    users: [],
    employees: [],
    audits: [],
    assignments: [],
    leaves: [],
    activities: [],
    history: []
  };
}

function loadDb() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...emptyDb(), ...JSON.parse(raw) };
  } catch (e) {
    console.error('Could not read saved data', e);
  }
  return emptyDb();
}

let db = loadDb();
const listeners = new Set();

function commit(next) {
  db = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
  } catch (e) {
    alert('Could not save data in this browser (storage full or blocked).');
  }
  listeners.forEach((l) => l());
}

function subscribe(l) {
  listeners.add(l);
  return () => listeners.delete(l);
}

window.addEventListener('storage', (e) => {
  if (e.key === KEY) {
    db = loadDb();
    listeners.forEach((l) => l());
  }
});

export function useDb() {
  return useSyncExternalStore(subscribe, () => db);
}

export function getDb() {
  return db;
}

// ---------- helpers ----------
function nextId(d) {
  const id = d.seq;
  d.seq += 1;
  return id;
}

function clone() {
  return {
    ...db,
    meta: { ...db.meta },
    users: [...db.users],
    employees: [...db.employees],
    audits: [...db.audits],
    assignments: [...db.assignments],
    leaves: [...db.leaves],
    activities: [...db.activities],
    history: [...db.history]
  };
}

function pushHistory(d, actor, entity, entityId, action, details) {
  d.history.push({
    id: nextId(d),
    at: nowStamp(),
    user: actor?.name || 'System',
    userId: actor?.id || null,
    entity,
    entityId,
    action,
    details: details || ''
  });
}

import { normName, nameKey } from './text.js';
export { normName, nameKey };

const ASSIGN_LABEL = { confirmed: 'confirmed', tentative: 'tentative (reserved)' };

function employeeName(d, id) {
  return d.employees.find((e) => e.id === id)?.name || `#${id}`;
}
function auditName(d, id) {
  return d.audits.find((a) => a.id === id)?.client_name || `#${id}`;
}

// ---------- password hashing (demo-level, browser only) ----------
export async function hashPassword(username, password) {
  const data = new TextEncoder().encode(`arh:${nameKey(username)}:${password}`);
  const buf = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function ensureDefaultPartner() {
  if (db.users.length) return;
  const d = clone();
  d.users.push({
    id: nextId(d),
    username: 'partner',
    name: 'Partner',
    role: 'partner',
    employee_id: null,
    password_hash: await hashPassword('partner', 'partner123'),
    active: true,
    created_at: nowStamp()
  });
  pushHistory(d, null, 'user', null, 'Created default Partner login', 'Username: partner');
  commit(d);
}

// ---------- session ----------
let session = (() => {
  try {
    return JSON.parse(localStorage.getItem(SESSION_KEY)) || null;
  } catch {
    return null;
  }
})();
const sessionListeners = new Set();
function setSession(s) {
  session = s;
  if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s));
  else localStorage.removeItem(SESSION_KEY);
  sessionListeners.forEach((l) => l());
}
export function useSession() {
  return useSyncExternalStore(
    (l) => {
      sessionListeners.add(l);
      return () => sessionListeners.delete(l);
    },
    () => session
  );
}

/** Returns the effective user: the logged-in user, or the person the Partner is viewing as. */
export function resolveUser(d, s) {
  if (!s) return null;
  const real = d.users.find((u) => u.id === s.userId && u.active);
  if (!real) return null;
  if (real.role === 'partner' && s.viewAs) {
    const emp = d.employees.find((e) => e.id === s.viewAs);
    if (emp) {
      return { id: real.id, name: emp.name, role: emp.category, employee_id: emp.id, viewingAs: true, realName: real.name };
    }
  }
  return { id: real.id, name: real.name, role: real.role, employee_id: real.employee_id, username: real.username };
}

export async function login(username, password) {
  const u = db.users.find((x) => nameKey(x.username) === nameKey(username) && x.active);
  if (!u) throw new Error('Unknown username');
  const h = await hashPassword(u.username, password);
  if (h !== u.password_hash) throw new Error('Wrong password');
  setSession({ userId: u.id, viewAs: null });
  const d = clone();
  pushHistory(d, u, 'user', u.id, 'Logged in', '');
  commit(d);
}

export function logout() {
  setSession(null);
}

export function viewAs(employeeId) {
  if (!session) return;
  setSession({ ...session, viewAs: employeeId || null });
}

// ---------- users ----------
export async function createUser(actor, { username, name, role, employee_id, password }) {
  if (!normName(username) || !password) throw new Error('Username and password are required');
  if (db.users.some((u) => nameKey(u.username) === nameKey(username))) throw new Error('Username already exists');
  const d = clone();
  const id = nextId(d);
  d.users.push({
    id,
    username: normName(username),
    name: normName(name) || normName(username),
    role,
    employee_id: employee_id || null,
    password_hash: await hashPassword(username, password),
    active: true,
    created_at: nowStamp()
  });
  pushHistory(d, actor, 'user', id, 'Created login', `${normName(username)} (${role})`);
  commit(d);
}

export async function resetPassword(actor, userId, password) {
  const d = clone();
  const i = d.users.findIndex((u) => u.id === userId);
  if (i < 0) return;
  d.users[i] = { ...d.users[i], password_hash: await hashPassword(d.users[i].username, password) };
  pushHistory(d, actor, 'user', userId, 'Changed password', d.users[i].username);
  commit(d);
}

export function setUserActive(actor, userId, active) {
  const d = clone();
  const i = d.users.findIndex((u) => u.id === userId);
  if (i < 0) return;
  d.users[i] = { ...d.users[i], active };
  pushHistory(d, actor, 'user', userId, active ? 'Enabled login' : 'Disabled login', d.users[i].username);
  commit(d);
}

// ---------- employees ----------
export function findEmployee(d, name, category) {
  return d.employees.find((e) => e.category === category && nameKey(e.name) === nameKey(name));
}

function addEmployeeTo(d, actor, data) {
  const id = nextId(d);
  const emp = {
    id,
    name: normName(data.name),
    category: data.category,
    designation: data.designation || '',
    expertise: data.expertise || '',
    reporting_leader_id: data.reporting_leader_id || null,
    email: data.email || '',
    phone: data.phone || '',
    active: true,
    notes: data.notes || '',
    created_at: nowStamp()
  };
  d.employees.push(emp);
  pushHistory(d, actor, 'employee', id, `Added ${data.category === 'leader' ? 'Leader' : 'Article'}`, emp.name);
  return emp;
}

export function createEmployee(actor, data) {
  if (!normName(data.name)) throw new Error('Name is required');
  if (findEmployee(db, data.name, data.category)) throw new Error('This person already exists');
  const d = clone();
  const emp = addEmployeeTo(d, actor, data);
  commit(d);
  return emp;
}

export function updateEmployee(actor, id, patch) {
  const d = clone();
  const i = d.employees.findIndex((e) => e.id === id);
  if (i < 0) return;
  const before = d.employees[i];
  d.employees[i] = { ...before, ...patch, name: normName(patch.name ?? before.name) };
  const changed = Object.keys(patch).filter((k) => String(patch[k] ?? '') !== String(before[k] ?? ''));
  if (changed.length) pushHistory(d, actor, 'employee', id, 'Updated details', `${before.name}: ${changed.join(', ')}`);
  commit(d);
}

// ---------- leave / training ----------
export function addLeave(actor, { employee_id, kind, from_date, to_date, note }) {
  if (!from_date || !to_date || to_date < from_date) throw new Error('Enter a valid date range');
  const d = clone();
  const id = nextId(d);
  d.leaves.push({ id, employee_id, kind, from_date, to_date, note: note || '', created_at: nowStamp() });
  pushHistory(d, actor, 'employee', employee_id, `Recorded ${kind}`, `${employeeName(d, employee_id)}: ${from_date} to ${to_date}`);
  commit(d);
}

export function removeLeave(actor, id) {
  const d = clone();
  const l = d.leaves.find((x) => x.id === id);
  d.leaves = d.leaves.filter((x) => x.id !== id);
  if (l) pushHistory(d, actor, 'employee', l.employee_id, `Removed ${l.kind}`, `${employeeName(d, l.employee_id)}: ${l.from_date} to ${l.to_date}`);
  commit(d);
}

// ---------- audits ----------
export const AUDIT_STATUSES = ['Planned', 'Ongoing', 'Completed', 'On Hold'];
export const PRIORITIES = ['High', 'Medium', 'Low'];
export const ENGAGEMENT_TYPES = ['Statutory Audit', 'Internal Audit', 'Tax Audit', 'Limited Review', 'ICFR', 'Special Audit', 'Other'];

const AUDIT_FIELDS = {
  client_name: 'Client name',
  listed: 'Listed / Unlisted',
  industry: 'Industry',
  status: 'Status',
  status_note: 'Status note',
  start_date: 'Start date',
  end_date: 'End date',
  date_note: 'Date note',
  recurring: 'Recurring',
  articles_required: 'Articles required',
  leaders_required: 'Leaders required',
  articles_note: 'Article note',
  remarks: 'Remarks',
  actual_start: 'Actual start',
  actual_end: 'Actual completion',
  extended_end: 'Extended to',
  location: 'Location / Branch',
  priority: 'Priority',
  engagement_type: 'Engagement type',
  progress_note: 'Progress update'
};

function blankAudit() {
  return {
    client_name: '', listed: '', industry: '', status: 'Planned', status_note: '',
    start_date: null, end_date: null, date_note: '', recurring: false,
    articles_required: null, leaders_required: null, articles_note: '', remarks: '',
    actual_start: null, actual_end: null, extended_end: null,
    location: '', priority: '', engagement_type: '', progress_note: ''
  };
}

function addAuditTo(d, actor, data) {
  const id = nextId(d);
  const a = { ...blankAudit(), ...data, id, client_name: normName(data.client_name), created_at: nowStamp(), updated_at: nowStamp() };
  d.audits.push(a);
  pushHistory(d, actor, 'audit', id, 'Audit created', a.client_name);
  return a;
}

export function createAudit(actor, data) {
  if (!normName(data.client_name)) throw new Error('Client name is required');
  const d = clone();
  const a = addAuditTo(d, actor, data);
  commit(d);
  return a;
}

export function updateAudit(actor, id, patch, actionLabel) {
  const d = clone();
  const i = d.audits.findIndex((a) => a.id === id);
  if (i < 0) return;
  const before = d.audits[i];
  const after = { ...before, ...patch, updated_at: nowStamp() };
  if (patch.client_name !== undefined) after.client_name = normName(patch.client_name);
  d.audits[i] = after;
  const changes = Object.keys(patch)
    .filter((k) => AUDIT_FIELDS[k] && String(patch[k] ?? '') !== String(before[k] ?? ''))
    .map((k) => `${AUDIT_FIELDS[k]}: ${before[k] ?? '—'} → ${after[k] ?? '—'}`);
  if (changes.length) pushHistory(d, actor, 'audit', id, actionLabel || 'Audit updated', changes.join('; '));
  commit(d);
}

export function deleteAudit(actor, id) {
  const d = clone();
  const name = auditName(d, id);
  d.audits = d.audits.filter((a) => a.id !== id);
  d.assignments = d.assignments.filter((x) => x.audit_id !== id);
  pushHistory(d, actor, 'audit', id, 'Audit deleted', name);
  commit(d);
}

// ---------- assignments (team allocation) ----------
function addAssignmentTo(d, actor, { audit_id, employee_id, role, status = 'confirmed', start_date = null, end_date = null, notes = '' }) {
  if (d.assignments.some((x) => x.audit_id === audit_id && x.employee_id === employee_id)) return null;
  const id = nextId(d);
  const as = { id, audit_id, employee_id, role, status, start_date, end_date, actual_release: null, notes, created_at: nowStamp() };
  d.assignments.push(as);
  pushHistory(d, actor, 'audit', audit_id, `${role === 'leader' ? 'Leader' : 'Article'} allocated`, `${employeeName(d, employee_id)} (${ASSIGN_LABEL[status]})`);
  return as;
}

export function addAssignment(actor, data) {
  const d = clone();
  const r = addAssignmentTo(d, actor, data);
  if (!r) throw new Error('This person is already on this audit');
  commit(d);
}

export function updateAssignment(actor, id, patch) {
  const d = clone();
  const i = d.assignments.findIndex((x) => x.id === id);
  if (i < 0) return;
  const before = d.assignments[i];
  d.assignments[i] = { ...before, ...patch };
  const parts = Object.keys(patch)
    .filter((k) => String(patch[k] ?? '') !== String(before[k] ?? ''))
    .map((k) => `${k.replace('_', ' ')}: ${before[k] ?? '—'} → ${patch[k] ?? '—'}`);
  if (parts.length) pushHistory(d, actor, 'audit', before.audit_id, 'Allocation changed', `${employeeName(d, before.employee_id)} · ${parts.join('; ')}`);
  commit(d);
}

export function releaseAssignment(actor, id, date) {
  const d = clone();
  const i = d.assignments.findIndex((x) => x.id === id);
  if (i < 0) return;
  d.assignments[i] = { ...d.assignments[i], actual_release: date };
  pushHistory(d, actor, 'audit', d.assignments[i].audit_id, 'Released from audit', `${employeeName(d, d.assignments[i].employee_id)} on ${date}`);
  commit(d);
}

export function removeAssignment(actor, id) {
  const d = clone();
  const x = d.assignments.find((a) => a.id === id);
  d.assignments = d.assignments.filter((a) => a.id !== id);
  if (x) pushHistory(d, actor, 'audit', x.audit_id, 'Removed from team', employeeName(d, x.employee_id));
  commit(d);
}

export function confirmTentative(actor, auditId) {
  const d = clone();
  const names = [];
  d.assignments = d.assignments.map((x) => {
    if (x.audit_id === auditId && x.status === 'tentative') {
      names.push(employeeName(d, x.employee_id));
      return { ...x, status: 'confirmed' };
    }
    return x;
  });
  if (names.length) pushHistory(d, actor, 'audit', auditId, 'Reservation confirmed', names.join(', '));
  commit(d);
}

/** Future planning: create a Planned audit and tentatively reserve the chosen people. */
export function reserveForNewAudit(actor, auditData, leaderIds, articleIds) {
  if (!normName(auditData.client_name)) throw new Error('Client name is required');
  const d = clone();
  const a = addAuditTo(d, actor, { ...auditData, status: 'Planned' });
  leaderIds.forEach((eid) => addAssignmentTo(d, actor, { audit_id: a.id, employee_id: eid, role: 'leader', status: 'tentative' }));
  articleIds.forEach((eid) => addAssignmentTo(d, actor, { audit_id: a.id, employee_id: eid, role: 'article', status: 'tentative' }));
  commit(d);
  return a;
}

// ---------- daily activities ----------
export const ACTIVITY_FIELDS = [
  ['activities', 'Activities performed'],
  ['tasks_completed', 'Specific tasks completed'],
  ['review_activities', 'Review activities'],
  ['client_meetings', 'Client meetings'],
  ['deliverables', 'Deliverables completed'],
  ['pending', 'Pending activities'],
  ['issues', 'Issues / Challenges'],
  ['next_day_plan', "Next day's plan"],
  ['remarks', 'Remarks']
];

export function saveActivity(actor, entry, submit) {
  const d = clone();
  const now = nowStamp();
  const status = submit ? 'submitted' : entry.status || 'draft';
  if (entry.id) {
    const i = d.activities.findIndex((x) => x.id === entry.id);
    if (i < 0) return;
    d.activities[i] = { ...d.activities[i], ...entry, status, updated_at: now, submitted_at: submit ? now : d.activities[i].submitted_at };
    pushHistory(d, actor, 'activity', entry.id, submit ? 'Activity submitted' : 'Activity edited', `${employeeName(d, entry.employee_id)} · ${entry.date}`);
  } else {
    const id = nextId(d);
    d.activities.push({
      ...entry,
      id,
      audit_name: entry.audit_id ? auditName(d, entry.audit_id) : entry.audit_name || 'General / Office',
      status,
      created_at: now,
      updated_at: now,
      submitted_at: submit ? now : null
    });
    pushHistory(d, actor, 'activity', id, submit ? 'Activity submitted' : 'Activity saved as draft', `${employeeName(d, entry.employee_id)} · ${entry.date}`);
  }
  commit(d);
}

export function deleteActivity(actor, id) {
  const d = clone();
  const x = d.activities.find((a) => a.id === id);
  d.activities = d.activities.filter((a) => a.id !== id);
  if (x) pushHistory(d, actor, 'activity', id, 'Activity deleted', `${employeeName(d, x.employee_id)} · ${x.date}`);
  commit(d);
}

// ---------- Excel import ----------
/**
 * Apply a parsed tracker (see importExcel.js). Audits are matched by client name.
 * Existing audits are updated only where the Excel has a value; people are added,
 * never removed.
 */
export function applyImport(actor, parsed, fileName) {
  const d = clone();
  let created = 0, updated = 0, people = 0, links = 0;
  const ensurePerson = (name, category) => {
    let e = findEmployee(d, name, category);
    if (!e) {
      e = addEmployeeTo(d, actor, { name, category });
      people += 1;
    }
    return e;
  };
  for (const row of parsed.rows) {
    let audit = d.audits.find((a) => nameKey(a.client_name) === nameKey(row.audit.client_name));
    if (!audit) {
      audit = addAuditTo(d, actor, row.audit);
      created += 1;
    } else {
      const patch = {};
      Object.entries(row.audit).forEach(([k, v]) => {
        if (v !== null && v !== '' && v !== undefined && String(audit[k] ?? '') !== String(v)) patch[k] = v;
      });
      if (Object.keys(patch).length) {
        const i = d.audits.findIndex((a) => a.id === audit.id);
        d.audits[i] = { ...audit, ...patch, updated_at: nowStamp() };
        pushHistory(d, actor, 'audit', audit.id, 'Updated from Excel', Object.keys(patch).map((k) => AUDIT_FIELDS[k] || k).join(', '));
        updated += 1;
      }
    }
    for (const n of row.leaders) {
      const e = ensurePerson(n, 'leader');
      if (addAssignmentTo(d, actor, { audit_id: audit.id, employee_id: e.id, role: 'leader' })) links += 1;
    }
    for (const n of row.articles) {
      const e = ensurePerson(n, 'article');
      if (addAssignmentTo(d, actor, { audit_id: audit.id, employee_id: e.id, role: 'article' })) links += 1;
    }
  }
  // reporting leader for articles that have none: first leader of their first audit
  d.employees = d.employees.map((e) => {
    if (e.category !== 'article' || e.reporting_leader_id) return e;
    const first = d.assignments.find((x) => x.employee_id === e.id);
    if (!first) return e;
    const lead = d.assignments.find((x) => x.audit_id === first.audit_id && x.role === 'leader');
    return lead ? { ...e, reporting_leader_id: lead.employee_id } : e;
  });
  d.meta = { ...d.meta, lastImport: { fileName, at: nowStamp(), by: actor?.name } };
  pushHistory(d, actor, 'import', null, 'Excel imported', `${fileName}: ${created} new audits, ${updated} updated, ${people} new people, ${links} allocations`);
  commit(d);
  return { created, updated, people, links };
}

// ---------- backup ----------
export function exportBackup() {
  return JSON.stringify(db, null, 1);
}

export function restoreBackup(actor, json) {
  const obj = JSON.parse(json);
  if (!obj || !Array.isArray(obj.audits) || !Array.isArray(obj.users)) throw new Error('This is not a backup file from this app');
  const d = { ...emptyDb(), ...obj, history: [...(obj.history || [])] };
  pushHistory(d, actor, 'backup', null, 'Data restored from backup', '');
  commit(d);
}

export async function resetAll() {
  localStorage.removeItem(KEY);
  db = emptyDb();
  setSession(null);
  await ensureDefaultPartner();
}

export { todayISO };
