/* ONE RANGE FOR EVERY PAGE (OWNER, 2026-12-23): 7, 30, 90 days, all, or two dates under a fold, in whole Eastern days.
 * The menu carries it, because a range picked on one page and dropped by the next is read as that page's numbers.
 * Older addresses still work: ?days=14 and ?from=&to= are read, they just light no button. */
import { esc, etDay, readSite, siteQs } from './render.js';
import { parseDay, prevDay, dayRange } from './stats.js';

export const RANGES = [['7', '7 days'], ['30', '30 days'], ['90', '90 days'], ['all', 'All']];
export const KEPT_DAYS = 90;      // how long Analytics Engine keeps the simulator's rows
export const back = (day, n) => { let d = day; for (let i = 0; i < n; i++) d = prevDay(d); return d; };

/* More days than the simulator keeps are asked for: the oldest recorded day has to be read first. ?days=400 opens as All. */
export const wantsAll = (url) => { const d = url ? url.searchParams.get('days') : null; return d === 'all' || Number(d) > KEPT_DAYS; };

/* The range, with the site beside it (render.js, readSite). `dates` is the range alone; `qs` is both, and is what a link carries.
 * first: the oldest day "All" can reach on this page (the daily store reaches further back than the simulator's rows). */
export function readRange(url, today, first) {
  const r = readDates(url, today, first), site = readSite(url);
  return { ...r, site, dates: r.qs, qs: r.qs + siteQs(site) };
}
function readDates(url, today, first) {
  const q = (k) => (url ? url.searchParams.get(k) : null);
  const oldest = back(today, KEPT_DAYS - 1);
  const all = first && first < oldest ? first : oldest;
  if (q('from') || q('to')) {
    const from = parseDay(q('from')), asked = q('to') ? parseDay(q('to')) : today;
    const to = asked && asked > today ? today : asked;
    let error = !from || !to ? 'Both dates have to be real dates.' : from > to ? 'The range ends before it begins.' : '';
    if (!error) try { dayRange(from, to); } catch (e) { error = e.message; }
    if (!error) return { key: '', from, to, label: shortDate(from, today) + ' to ' + shortDate(to, today), qs: '&amp;from=' + from + (q('to') ? '&amp;to=' + to : '') };
    return { ...readDates(null, today, first), error };
  }
  const raw = q('days') || '30', n = Math.floor(Number(raw));
  if (raw === 'all' || n > KEPT_DAYS) return { key: 'all', from: all, to: today, label: 'all days kept', qs: '&amp;days=all' };
  const days = n >= 1 ? n : 30;
  return { key: String(days), from: back(today, days - 1), to: today, label: 'the last ' + days + ' days', qs: '&amp;days=' + days };
}

/* The range as a page's own form fields and link parameters. */
export const rangeParams = (r) => r.qs.split('&amp;').slice(1).map((x) => x.split('='));
export const rangeFields = (r) => rangeParams(r).map(([k, v]) => '<input type="hidden" name="' + k + '" value="' + v + '">').join('');

const siteField = (site) => siteQs(site).replace(/^&amp;(\w+)=(\w+)$/, '<input type="hidden" name="$1" value="$2">');
export function rangeBar(view, r, today, keep) {
  const more = Object.keys(keep || {}).filter((k) => keep[k]);
  const at = (days) => '/dashboard?' + (view ? 'view=' + view + '&amp;' : '') + 'days=' + days + siteQs(r.site)
    + more.map((k) => '&amp;' + k + '=' + encodeURIComponent(keep[k])).join('');
  const hid = (k, v) => '<input type="hidden" name="' + k + '" value="' + esc(v) + '">';
  /* A picked end date of today is not sent, so a saved link keeps moving with the days. */
  return '<div class="rng" role="group" aria-label="Range">' + RANGES.map(([k, name]) => '<a class="pbtn' + (r.key === k ? ' on" aria-current="true' : '')
      + '" href="' + at(k) + '">' + name + '</a>').join('')
    + '<details' + (r.key ? '' : ' open') + '><summary>Dates</summary><form method="get" action="/dashboard" onsubmit="var t=this.elements.to;if(t.value===t.max)t.disabled=true">'
    + (view ? hid('view', view) : '') + siteField(r.site) + more.map((k) => hid(k, keep[k])).join('')
    + ['from', 'to'].map((k) => '<label>' + (k === 'from' ? 'From' : 'To') + ' <input type="date" name="' + k + '" value="' + r[k] + '" max="' + today + '"></label> ').join('')
    + '<button type="submit">Show</button></form></details></div>'
    + (r.error ? '<p class="err">' + esc(r.error) + ' Showing ' + esc(r.label) + '.</p>' : '');
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/* "Dec 18"; the year only when the day is not within the last eleven months, where it would be ambiguous. */
export function shortDate(day, today) {
  if (!parseDay(day)) return '';
  const far = Math.abs(Date.parse(today || etDay(Date.now())) - Date.parse(day)) > 330 * 86400000;
  return MONTHS[Number(day.slice(5, 7)) - 1] + ' ' + Number(day.slice(8, 10)) + (far ? ', ' + day.slice(0, 4) : '');
}

/* For the pages that read only the simulator's rows: a range that reaches past what is kept says so. */
export const keptNote = (r, today) => {
  const first = back(today, KEPT_DAYS - 1);
  return r.from >= first ? '' : '<p class="warn">Simulator data is kept for ' + KEPT_DAYS + ' days, so nothing before ' + shortDate(first, today) + ' is shown.</p>';
};

/* EVERY READ IN PARALLEL, EACH WITH ITS OWN LIMIT: one slow answer costs its own box, never the page. */
const WAIT_MS = 8000;
export async function attempt(fn) {
  let timer;
  const late = new Promise((_, no) => {
    timer = setTimeout(() => no(new Error('It took too long: no answer in ' + WAIT_MS / 1000 + ' seconds.')), WAIT_MS);
  });
  try { return { v: await Promise.race([fn(), late]) }; }
  catch (e) { return { err: String((e && e.message) || e).slice(0, 200) }; }
  finally { clearTimeout(timer); }
}
export const failed = (what, r) => '<p class="err">' + esc(what) + ' could not be read. This is not a zero. '
  + '<span class="mono">' + esc(r.err) + '</span></p>';
