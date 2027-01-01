/* details.js — what the Walkthroughs page folds under each walkthrough, scenario and lesson: how
 * steps were checked off, rewinds, how visits ended, scenario rows and lesson parts. Moved here from
 * the Playing page (2026-12-23). THE PUBLIC SITE unless the test site is picked, like the page. Every position is 0-based on the
 * wire and printed from 1. blob5 is a composite key: id:step:by, id:reason, id:row.
 *
 * Steps and rewinds are one query on purpose: naming double9 when no row carries it is a 422, and a
 * window can hold steps and no rewinds. */
import { esc, dur } from './render.js';
import { sql, DATASET } from './cfapi.js';
import { channelSql } from './report_site.js';
import { rankBars, fold } from './charts.js';
import { GUIDED_STARTS, OPENER_BEATS, quantile } from './usage.js';

const CAP = 20000;
const num = (v) => Number(v) || 0;
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const sub = (s) => '<p class="sub">' + s + '</p>';
const BY = { auto: 'by the plant itself', manual: 'by hand', observed: 'by the instructor watching',
  caught_up: 'already true on arrival', overtaken: 'the plant had moved past it' };
export const byName = (k) => (own(BY, k) ? BY[k] : k || 'not recorded');

export async function readDetails(t, where, site) {
  const pub = `${channelSql(site, "blob2 = 'public'")} AND ${where}`;
  const [steps, ends, rows, beats] = await Promise.all([
    sql(t, `SELECT blob1 AS ev, blob3 AS rel, blob5 AS k, double9 AS step, count(DISTINCT blob4) AS s, sum(_sample_interval) AS n
      FROM ${DATASET} WHERE blob1 IN ('walkthrough_step', 'walkthrough_rewind') AND ${pub} GROUP BY ev, rel, k, step LIMIT ${CAP}`),
    sql(t, `SELECT blob3 AS rel, blob5 AS k, count(DISTINCT blob4) AS s FROM ${DATASET}
      WHERE blob1 = 'walkthrough_end' AND ${pub} GROUP BY rel, k LIMIT 5000`),
    sql(t, `SELECT blob3 AS rel, blob4 AS s, blob5 AS k FROM ${DATASET} WHERE blob1 = 'guided_row' AND ${pub} LIMIT ${CAP}`),
    sql(t, `SELECT blob1 AS ev, blob3 AS rel, blob4 AS s, blob5 AS k, double1 AS seconds, timestamp AS t FROM ${DATASET}
      WHERE blob1 IN ('opener_beat', 'mission_complete', 'mission_abandon') AND blob5 LIKE 'opener_%' AND ${pub} LIMIT ${CAP}`),
  ]);
  return { steps, ends, rows, beats, capped: rows.length >= CAP || beats.length >= CAP };
}

/* -> { at: Map step -> { by: [[verdict, n]], rewinds, rewound }, ends: { stopped, switched, left } } */
export function walkthroughDetails(d, id, rel) {
  const at = new Map(), ends = { stopped: 0, switched: 0, left: 0 };
  d.steps.forEach((r) => {
    const p = String(r.k).split(':'), i = num(r.step);
    if (p[0] !== id || String(r.rel) !== rel) return;
    if (!at.has(i)) at.set(i, { by: [], rewinds: 0, rewound: 0 });
    if (r.ev === 'walkthrough_rewind') { at.get(i).rewinds += num(r.n); at.get(i).rewound += num(r.s); } else at.get(i).by.push([p[2] || '', num(r.n)]);
  });
  at.forEach((v) => v.by.sort((a, b) => b[1] - a[1]));
  d.ends.forEach((r) => { const p = String(r.k).split(':'); if (p[0] === id && String(r.rel) === rel && own(ends, p[1])) ends[p[1]] += num(r.s); });
  return { at, ends };
}
export function stepNote(o) {
  if (!o) return '';
  return (o.by.length ? sub('Checked off: ' + o.by.map((b) => esc(byName(b[0])) + ' ' + b[1]).join(', ') + '.') : '')
    + (o.rewinds ? sub('Rewound here ' + o.rewinds + (o.rewinds === 1 ? ' time' : ' times') + ', in ' + o.rewound + (o.rewound === 1 ? ' visit.' : ' visits.')) : '');
}
export function walkthroughFold(w) {
  const all = [...w.at.entries()], back = all.filter((x) => x[1].rewinds).sort((a, b) => b[1].rewinds - a[1].rewinds);
  const by = new Map();
  all.forEach((x) => x[1].by.forEach((b) => by.set(b[0], (by.get(b[0]) || 0) + b[1])));
  return fold('Rewinds, check-offs and how visits ended', '<h3>Rewinds, by the step they were on</h3>'
    + rankBars(back.map((x) => ({ name: 'Step ' + (x[0] + 1), n: x[1].rewinds })), { none: 'Nobody rewound.' })
    + '<h3>How steps were checked off</h3>' + rankBars([...by.entries()].sort((a, b) => b[1] - a[1]).map((b) => ({ name: byName(b[0]).replace(/^./, (c) => c.toUpperCase()), n: b[1] })), { none: 'No step was checked off.' })
    + (!by.has('caught_up') && !by.has('overtaken') ? '' : sub('“Already true on arrival” and “the plant had moved past it” are signs of a step that does not fit what people do.'))
    + '<h3>How the unfinished visits ended</h3>' + rankBars([['Closed the walkthrough', w.ends.stopped], ['Switched to another one', w.ends.switched], ['Left the page', w.ends.left]].map((x) => ({ name: x[0], n: x[1] })))
    + sub('A visit still open, or one that opened it twice, makes these differ from the starts.'));
}

/* A scenario's rows: how many visits saw each one checked, and the furthest row of each visit. */
export function scenarioFold(d, id, rel, started) {
  const seen = new Map(), best = new Map();
  d.rows.forEach((r) => {
    const p = String(r.k).split(':'), i = Number(p[1]), s = String(r.s);
    if (p[0] !== id || String(r.rel) !== rel || !isFinite(i)) return;
    if (!seen.has(i)) seen.set(i, new Set());
    seen.get(i).add(s); if (!best.has(s) || i > best.get(s)) best.set(s, i);
  });
  const text = own(GUIDED_STARTS, id) ? GUIDED_STARTS[id].rows : [], max = Math.max(1, started);
  const name = (i) => (i + 1) + '. ' + (text[i] || ''), far = new Map();
  best.forEach((i) => far.set(i, (far.get(i) || 0) + 1));
  const note = (n) => n + ' of ' + started;
  return fold('Row by row (' + started + (started === 1 ? ' start)' : ' starts)'), '<h3>Where each visit got to</h3>'
    + rankBars([{ name: 'No row checked', n: Math.max(0, started - best.size) }].concat([...far.keys()].sort((a, b) => a - b).map((i) => ({ name: name(i), n: far.get(i) }))).map((r) => ({ ...r, note: note(r.n) })), { max })
    + '<h3>Visits that saw each row checked</h3>' + rankBars([...new Set([...text.keys(), ...seen.keys()])].sort((a, b) => a - b).map((i) => { const n = seen.has(i) ? seen.get(i).size : 0; return { name: name(i), n, note: note(n) }; }), { max })
    + sub('Some rows are checked by the plant’s own timing, whatever the player does, so the first list says more.'));
}

/* A lesson's parts. The last part of an unfinished visit is its latest row; a tie in one write goes to the later part. */
export function lessonFold(d, id, rel, started) {
  const seen = new Map(), last = new Map(), done = new Set(), time = { mission_complete: [], mission_abandon: [] };
  const mine = d.beats.filter((r) => String(r.rel) === rel && String(r.k).split(':')[0] === id);
  mine.forEach((r) => { if (r.ev !== 'opener_beat') { time[r.ev].push(num(r.seconds)); if (r.ev === 'mission_complete') done.add(String(r.s)); } });
  mine.forEach((r) => {
    if (r.ev !== 'opener_beat') return;
    const i = num(String(r.k).split(':')[1]), s = String(r.s), at = String(r.t), c = last.get(s);
    if (!seen.has(i)) seen.set(i, new Set());
    seen.get(i).add(s);
    if (!done.has(s) && (!c || at > c.at || (at === c.at && i > c.i))) last.set(s, { at, i });
  });
  const ids = own(OPENER_BEATS, id) ? OPENER_BEATS[id] : [], name = (i) => 'Part ' + (i + 1) + (ids[i] ? ' (' + ids[i] + ')' : ''), stop = new Map();
  last.forEach((v) => stop.set(v.i, (stop.get(v.i) || 0) + 1));
  const mid = (v) => (v.length ? esc(dur(quantile(v.slice().sort((a, b) => a - b), 0.5))) + ' (' + v.length + (v.length === 1 ? ' run)' : ' runs)') : 'none');
  return fold('Part by part (' + started + (started === 1 ? ' start)' : ' starts)'), sub('Middle time of a finished run: ' + mid(time.mission_complete) + '. Of one that ended early: ' + mid(time.mission_abandon) + '.')
    + '<h3>Where the unfinished visits stopped</h3>' + rankBars([...stop.entries()].sort((a, b) => b[1] - a[1]).map((x) => ({ name: name(x[0]), n: x[1] })))
    + '<h3>Visits that reached each part</h3>' + rankBars([...seen.keys()].sort((a, b) => a - b).map((i) => ({ name: name(i), n: seen.get(i).size, note: seen.get(i).size + ' of ' + started })), { max: Math.max(1, started) })
    + sub('Parts named help or wrong are side branches, so a low count there is good.'));
}
