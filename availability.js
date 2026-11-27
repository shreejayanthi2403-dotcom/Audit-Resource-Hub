// Availability rules
// - An allocation covers the dates from its start to its end. Start/end default to the
//   audit's dates; an extension moves the end; an actual release date ends it early.
// - Recurring (e.g. "Monthly") audits keep a person Partially Available, not Allocated.
// - Audits without dates are shown as upcoming commitments but do not block a date.
// - On Hold audits do not block anyone. Completed audits stop at their actual completion.
// - Leave / training always makes a person On Leave for those dates.
// - Tentative reservations (Future Planning) show as "Reserved for Upcoming Audit".
// - Planned end dates are NOT treated as confirmed releases: "Actual release" stays empty
//   until a release is recorded.
// Leaders and Articles are calculated independently with the same rules.
import { addDays, minISO, fmt } from './dates.js';

export const STATUS = {
  AVAILABLE: 'Available',
  ALLOCATED: 'Allocated',
  PARTIAL: 'Partially Available',
  LEAVE: 'On Leave',
  RESERVED: 'Reserved for Upcoming Audit'
};

export const STATUS_TONE = {
  [STATUS.AVAILABLE]: 'green',
  [STATUS.ALLOCATED]: 'blue',
  [STATUS.PARTIAL]: 'amber',
  [STATUS.LEAVE]: 'grey',
  [STATUS.RESERVED]: 'purple'
};

export function effective(as, audit) {
  const recurring = !!audit.recurring && !as.start_date;
  let start = as.start_date || audit.start_date || null;
  let end = as.end_date || audit.extended_end || audit.end_date || null;
  if (audit.status === 'Completed' && audit.actual_end) end = minISO(end, audit.actual_end) || audit.actual_end;
  if (as.actual_release) end = minISO(end, as.actual_release) || as.actual_release;
  const undated = !recurring && (!start || !end);
  const inactive = audit.status === 'On Hold' || (audit.status === 'Completed' && !end);
  return { ...as, audit, start, end, recurring, undated, inactive };
}

function covers(e, date) {
  if (e.inactive) return false;
  if (e.recurring) {
    if (e.actual_release && e.actual_release < date) return false;
    if (e.audit.status === 'Completed') return false;
    return true;
  }
  if (e.undated) return false;
  return e.start <= date && date <= e.end;
}

/** Build lookups once per render. */
export function buildContext(db) {
  const auditsById = new Map(db.audits.map((a) => [a.id, a]));
  const byEmp = new Map();
  for (const as of db.assignments) {
    const audit = auditsById.get(as.audit_id);
    if (!audit) continue;
    if (!byEmp.has(as.employee_id)) byEmp.set(as.employee_id, []);
    byEmp.get(as.employee_id).push(effective(as, audit));
  }
  const leavesByEmp = new Map();
  for (const l of db.leaves) {
    if (!leavesByEmp.has(l.employee_id)) leavesByEmp.set(l.employee_id, []);
    leavesByEmp.get(l.employee_id).push(l);
  }
  return { auditsById, byEmp, leavesByEmp, employees: db.employees };
}

/** Status of one person on one date. */
export function personOn(ctx, empId, date) {
  const list = ctx.byEmp.get(empId) || [];
  const leaves = ctx.leavesByEmp.get(empId) || [];
  const leave = leaves.find((l) => l.from_date <= date && date <= l.to_date);
  const confirmed = list.filter((x) => x.status === 'confirmed' && covers(x, date));
  const hard = confirmed.filter((x) => !x.recurring);
  const tentative = list.filter((x) => x.status === 'tentative' && covers(x, date));

  let status = STATUS.AVAILABLE;
  if (leave) status = STATUS.LEAVE;
  else if (hard.length) status = STATUS.ALLOCATED;
  else if (confirmed.length) status = STATUS.PARTIAL;
  else if (tentative.length) status = STATUS.RESERVED;

  // first date from `date` onwards with no dated confirmed allocation and no leave
  let freeFrom = date;
  for (let guard = 0; guard < 200; guard += 1) {
    const blockA = list.find((x) => x.status === 'confirmed' && !x.recurring && covers(x, freeFrom));
    const blockL = leaves.find((l) => l.from_date <= freeFrom && freeFrom <= l.to_date);
    if (!blockA && !blockL) break;
    freeFrom = addDays(blockA ? blockA.end : blockL.to_date, 1);
  }

  const upcoming = list
    .filter((x) => !x.inactive && x.audit.status !== 'Completed' && ((x.start && x.start > date) || x.undated))
    .sort((a, b) => (a.start || '9999').localeCompare(b.start || '9999'));

  const releases = list.map((x) => x.actual_release).filter(Boolean).sort();

  return {
    status,
    current: [...confirmed, ...tentative],
    hard,
    upcoming,
    leave,
    freeFrom,
    expectedRelease: hard.length ? addDays(freeFrom, -1) : null,
    actualRelease: releases.length ? releases[releases.length - 1] : null,
    all: list
  };
}

/** Everyone of a category on a date. */
export function peopleOn(ctx, category, date) {
  return ctx.employees
    .filter((e) => e.category === category && e.active !== false)
    .map((e) => ({ emp: e, ...personOn(ctx, e.id, date) }))
    .sort((a, b) => a.emp.name.localeCompare(b.emp.name));
}

/** For Future Planning: how well a person fits a period. */
export function fitForPeriod(ctx, empId, start, end) {
  const list = (ctx.byEmp.get(empId) || []).filter((x) => !x.inactive && !x.recurring && !x.undated);
  const leaves = ctx.leavesByEmp.get(empId) || [];
  const blocks = [
    ...list.filter((x) => x.start <= end && x.end >= start).map((x) => ({ from: x.start, to: x.end, why: x.audit.client_name + (x.status === 'tentative' ? ' (reserved)' : '') })),
    ...leaves.filter((l) => l.from_date <= end && l.to_date >= start).map((l) => ({ from: l.from_date, to: l.to_date, why: l.kind }))
  ].sort((a, b) => a.from.localeCompare(b.from));
  const recurring = (ctx.byEmp.get(empId) || []).filter((x) => x.recurring && !x.inactive && x.audit.status !== 'Completed');

  if (!blocks.length) {
    return {
      fit: recurring.length ? 'partial' : 'full',
      rank: recurring.length ? 1 : 0,
      label: recurring.length ? `Free for the whole period · also on ${recurring.map((r) => r.audit.client_name).join(', ')} (recurring)` : 'Free for the whole period',
      blocks
    };
  }
  // free on start date?
  const busyAtStart = blocks.some((b) => b.from <= start && start <= b.to);
  if (!busyAtStart) {
    return { fit: 'partial', rank: 2, label: `Free on start date · busy from ${fmt(blocks[0].from)} (${blocks[0].why})`, blocks };
  }
  let d = start;
  for (let g = 0; g < 200; g += 1) {
    const b = blocks.find((x) => x.from <= d && d <= x.to);
    if (!b) break;
    d = addDays(b.to, 1);
  }
  if (d <= end) return { fit: 'later', rank: 3, label: `Busy at start · free from ${fmt(d)}`, freeFrom: d, blocks };
  return { fit: 'none', rank: 4, label: `Busy for the whole period (${blocks.map((b) => b.why).join(', ')})`, blocks };
}
