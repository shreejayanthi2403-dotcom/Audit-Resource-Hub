import { useMemo } from 'react';
import { useDb, useSession, resolveUser } from './store.js';
import { buildContext } from './availability.js';
import { todayISO } from './dates.js';

export function useApp() {
  const db = useDb();
  const session = useSession();
  const user = useMemo(() => resolveUser(db, session), [db, session]);
  const ctx = useMemo(() => buildContext(db), [db]);
  const today = todayISO();
  return { db, user, ctx, today, session };
}

export const isPartner = (u) => u?.role === 'partner';

/** Audit ids the user works on (confirmed or reserved). */
export function myAuditIds(db, user) {
  if (!user?.employee_id) return new Set();
  return new Set(db.assignments.filter((x) => x.employee_id === user.employee_id).map((x) => x.audit_id));
}

export function visibleAudits(db, user) {
  if (isPartner(user)) return db.audits;
  const ids = myAuditIds(db, user);
  return db.audits.filter((a) => ids.has(a.id));
}

/** People a user may see: Partner all; Leader themself + Articles on their audits; Article themself. */
export function visibleEmployees(db, user) {
  if (isPartner(user)) return db.employees;
  if (!user?.employee_id) return [];
  if (user.role === 'leader') {
    const ids = myAuditIds(db, user);
    const team = new Set(db.assignments.filter((x) => ids.has(x.audit_id) && x.role === 'article').map((x) => x.employee_id));
    db.employees.forEach((e) => e.category === 'article' && e.reporting_leader_id === user.employee_id && team.add(e.id));
    return db.employees.filter((e) => e.id === user.employee_id || team.has(e.id));
  }
  return db.employees.filter((e) => e.id === user.employee_id);
}

export function teamOf(db, auditId) {
  const people = db.assignments
    .filter((x) => x.audit_id === auditId)
    .map((x) => ({ ...x, emp: db.employees.find((e) => e.id === x.employee_id) }))
    .filter((x) => x.emp);
  return {
    leaders: people.filter((x) => x.role === 'leader'),
    articles: people.filter((x) => x.role === 'article')
  };
}
