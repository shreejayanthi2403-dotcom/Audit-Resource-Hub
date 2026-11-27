// Reads the existing audit allocation tracker (.xlsx) in the browser.
// Expected columns (header names are matched loosely, order does not matter):
// Audits | Listed/ unlisted | Industry | Leaders | Ongoing/New Audit | Start Date | End date |
// No of Articles | Articles required | Remarks
//
// Nothing is invented: names are only taken when they clearly look like names. Anything
// unclear is kept word-for-word in the audit's "Article note" and listed for review.
import { normName, nameKey } from './text.js';
import { toISO } from './dates.js';

const STOP = new Set(['team', 'teams', 'audit', 'ppl', 'people', 'location', 'weeks', 'week', 'cost', 'corporate', 'insurance', 'article', 'articles', 'buffer', 'senior', 'fresher', 'from', 'can', 'go', 'for', 'with', 'tbd', 'na', 'nil', 'others', 'other']);

function cellText(v) {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return toISO(new Date(v.getUTCFullYear(), v.getUTCMonth(), v.getUTCDate()));
  if (typeof v === 'object') {
    if (Array.isArray(v.richText)) return v.richText.map((r) => r.text).join('');
    if (v.text !== undefined) return String(v.text);
    if (v.result !== undefined) return cellText(v.result);
  }
  return String(v);
}

function cellDate(v) {
  if (v instanceof Date) return { date: toISO(new Date(v.getUTCFullYear(), v.getUTCMonth(), v.getUTCDate())), note: '' };
  if (v && typeof v === 'object' && v.result instanceof Date) return cellDate(v.result);
  const t = normName(cellText(v));
  if (!t) return { date: null, note: '' };
  let m = t.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/); // dd-mm-yyyy
  if (m) return { date: `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`, note: '' };
  m = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return { date: `${m[1]}-${m[2]}-${m[3]}`, note: '' };
  if (typeof v === 'number' && v > 20000 && v < 80000) {
    const d = new Date(Date.UTC(1899, 11, 30) + v * 86400000);
    return { date: toISO(new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())), note: '' };
  }
  return { date: null, note: t };
}

const isCleanName = (s) => {
  const t = normName(s).replace(/\.+$/, '');
  if (!t || t.length > 30 || !/^[A-Za-z][A-Za-z.' ]*$/.test(t)) return false;
  const words = t.toLowerCase().split(' ');
  return words.length <= 3 && !words.some((w) => STOP.has(w));
};

const tidy = (s) => {
  const t = normName(s).replace(/\.+$/, '');
  return t.charAt(0).toUpperCase() + t.slice(1);
};

/** Split a cell of names. Returns { names, interpreted, unclear }. */
export function splitNames(text) {
  const names = [];
  const interpreted = [];
  const unclear = [];
  const seen = new Set();
  const add = (n) => {
    const k = nameKey(n);
    if (seen.has(k)) return;
    seen.add(k);
    names.push(tidy(n));
  };
  const chunks = String(text || '')
    .split(/\n|,|&|\band\b/i)
    .map((c) => normName(c))
    .filter((c) => c && c.replace(/[.\s]/g, ''));
  for (const c of chunks) {
    if (isCleanName(c)) {
      add(c);
      continue;
    }
    if (c.includes(' - ')) {
      const segs = c.split(' - ').map(normName);
      const last = segs[segs.length - 1];
      const first = segs[0];
      const restIsNotes = (xs) => xs.every((x) => x.toLowerCase().split(' ').every((w) => STOP.has(w)));
      if (isCleanName(last) && segs.length > 1) {
        add(last);
        interpreted.push(`"${c}" → ${tidy(last)}`);
        continue;
      }
      if (isCleanName(first) && restIsNotes(segs.slice(1))) {
        add(first);
        interpreted.push(`"${c}" → ${tidy(first)}`);
        continue;
      }
    }
    unclear.push(c);
  }
  return { names, interpreted, unclear };
}

function mapStatus(t) {
  const s = t.toLowerCase();
  if (!s) return 'Planned';
  if (s.includes('complete') || s.includes('closed') || s.includes('done')) return 'Completed';
  if (s.includes('hold')) return 'On Hold';
  if (s.includes('ongoing') || s.includes('in progress') || s.includes('wip')) return 'Ongoing';
  return 'Planned';
}

function mapListed(t) {
  const s = normName(t);
  if (!s) return '';
  if (/unlisted/i.test(s)) return s.includes('?') ? 'Unlisted ?' : 'Unlisted';
  if (/listed/i.test(s)) return s.includes('?') ? 'Listed ?' : 'Listed';
  return s;
}

function findColumns(headerRow) {
  const cols = {};
  headerRow.forEach((h, i) => {
    const t = normName(h).toLowerCase();
    if (!t) return;
    if (cols.client === undefined && /(audit|client)/.test(t) && !/new|ongoing/.test(t)) cols.client = i;
    else if (cols.listed === undefined && /listed/.test(t)) cols.listed = i;
    else if (cols.industry === undefined && /industr/.test(t)) cols.industry = i;
    else if (cols.leaders === undefined && /leader/.test(t)) cols.leaders = i;
    else if (cols.status === undefined && /(ongoing|new|status)/.test(t)) cols.status = i;
    else if (cols.start === undefined && /start/.test(t)) cols.start = i;
    else if (cols.end === undefined && /end/.test(t)) cols.end = i;
    else if (cols.required === undefined && /(no\.? of|number|count|required no)/.test(t)) cols.required = i;
    else if (cols.articles === undefined && /article/.test(t)) cols.articles = i;
    else if (cols.remarks === undefined && /remark|comment|note/.test(t)) cols.remarks = i;
  });
  return cols;
}

export async function parseTracker(file) {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await file.arrayBuffer());
  const ws = wb.worksheets[0];
  if (!ws) throw new Error('The file has no sheets');

  const grid = [];
  ws.eachRow({ includeEmpty: false }, (row, n) => {
    const vals = [];
    row.eachCell({ includeEmpty: true }, (cell, c) => {
      vals[c - 1] = cell.value;
    });
    grid.push({ n, vals });
  });
  const headerIdx = grid.findIndex((r) => r.vals.some((v) => /audit|client/i.test(cellText(v))));
  if (headerIdx < 0) throw new Error('Could not find the header row (a column named "Audits" or "Client")');
  const cols = findColumns(grid[headerIdx].vals.map(cellText));
  if (cols.client === undefined) throw new Error('Could not find the "Audits" column');

  const get = (vals, key) => (cols[key] === undefined ? undefined : vals[cols[key]]);
  const rows = [];
  const review = [];
  for (const r of grid.slice(headerIdx + 1)) {
    const client = normName(cellText(get(r.vals, 'client')));
    if (!client) continue;
    const statusText = normName(cellText(get(r.vals, 'status')));
    const s = cellDate(get(r.vals, 'start'));
    const e = cellDate(get(r.vals, 'end'));
    const recurring = /month|quarter|recurring|weekly/i.test(`${s.note} ${e.note}`);
    const reqRaw = normName(cellText(get(r.vals, 'required')));
    const required = /^\d+$/.test(reqRaw) ? Number(reqRaw) : null;
    const leaderSplit = splitNames(cellText(get(r.vals, 'leaders')));
    const articleText = cellText(get(r.vals, 'articles')).trim();
    const articleSplit = splitNames(articleText);
    const status = mapStatus(statusText);
    const audit = {
      client_name: client,
      listed: mapListed(cellText(get(r.vals, 'listed'))),
      industry: normName(cellText(get(r.vals, 'industry'))),
      status,
      status_note: statusText,
      start_date: s.date,
      end_date: e.date,
      date_note: [s.note, e.note].filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).join(' / '),
      recurring,
      articles_required: required,
      articles_note: articleText,
      remarks: cellText(get(r.vals, 'remarks')).trim()
    };
    const notes = [];
    if (articleSplit.interpreted.length) notes.push(`Names read from notes: ${articleSplit.interpreted.join('; ')}`);
    if (articleSplit.unclear.length) notes.push(`Not taken as names (kept in Article note): ${articleSplit.unclear.map((x) => `"${x}"`).join(', ')}`);
    if (leaderSplit.unclear.length) notes.push(`Leader text not understood: ${leaderSplit.unclear.join(', ')}`);
    const dupes = articleText.split(/,|&|\n/).map(nameKey).filter(Boolean);
    if (dupes.length !== new Set(dupes).size) notes.push('A name appears twice in the Articles cell (added once)');
    if (s.date && e.date && s.date > e.date) notes.push('Start date is after end date');
    if (s.date && e.date && status !== 'Completed' && (new Date(e.date) - new Date(s.date)) / 86400000 > 300) notes.push(`Start ${s.date} is far from end ${e.date} – please check the year`);
    if (!s.date && !recurring && status !== 'Completed') notes.push('No dates yet');
    if (notes.length) review.push({ row: r.n, client, notes });
    rows.push({ row: r.n, audit, leaders: leaderSplit.names, articles: articleSplit.names });
  }
  return { rows, review, sheet: ws.name };
}
