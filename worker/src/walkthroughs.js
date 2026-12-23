/* walkthroughs.js — ?view=walkthroughs: how far people get, and what got worse in the newest version.
 *
 * (OWNER, 2026-12-23, asked why only 22 % finished Raise power in 1.11.2. The answer was one step
 * that went from about 3 to 14 minutes. compare() is here so that the site says it by itself.)
 *
 * PUBLIC VERSIONS ONLY, no bots. The unit is a visit. `walkthrough_step` is sent when a step is
 * checked off, 0-based on the wire and printed from 1; its double1 is the wall time on that step.
 *
 * THE COMPARISON IS NEWEST AGAINST THE LAST VERSION THAT HAS ENOUGH STARTS, per walkthrough.
 * STEPS ARE COMPARED ONLY WHEN BOTH VERSIONS HAVE THE SAME NUMBER OF STEPS: the wire carries a
 * position, not an identity, so after a step is added or removed "step 5" is another step. */
import { esc, html, PAGE_HEAD, nav, dur, etDay } from './render.js';
import { sql, DATASET } from './cfapi.js';
import { SIM_ROWS, botFilter, botNote } from './filters.js';
import { fetchReleaseMarkers } from './analytics.js';
import { walkthroughName, WALKTHROUGHS, LESSONS } from './names.js';
import { windowClause } from './returning.js';
import { GUIDED_STARTS } from './usage.js';
import { readRange, rangeBar, shortDate, attempt, failed, keptNote } from './range.js';
import { readDetails, walkthroughDetails, stepNote, walkthroughFold, scenarioFold, lessonFold } from './details.js';
import { WALKTHROUGH_STEPS } from './walkthrough_steps.js';
import { rankBars, fold, CHART_CSS } from './charts.js';

export const MIN_STARTS = 8;       // fewer starts than this in either version: no judgement
export const MIN_DROP = 0.15;      // a finish rate has to fall by this much, and past chance (Z)
export const MIN_SLOWER = 2;       // a step has to take this many times as long, and MIN_SLOWER_S more
export const MIN_SLOWER_S = 60;
const Z = 1.64;
const FEW = 5;                     // fewer starts than this: the step list is folded
const num = (v) => Number(v) || 0;
const short = (r) => String(r).replace(/^Alpha /, '');
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const SCENARIO = 'scenario:', LESSON = 'lesson:';      // the map holds all three kinds; a walkthrough's key is its bare id
export function nameOf(k) {
  const id = k.slice(k.indexOf(':') + 1);
  return k.startsWith(SCENARIO) ? (own(GUIDED_STARTS, id) ? GUIDED_STARTS[id].title : id)
    : k.startsWith(LESSON) ? (own(LESSONS, id) ? LESSONS[id] : id) : walkthroughName(k);
}
const isPart = (k) => k.startsWith(SCENARIO) || k.startsWith(LESSON);
const stepText = (id, i) => ((own(WALKTHROUGH_STEPS, id) ? WALKTHROUGH_STEPS[id] : [])[i] || '');


// How sure a fall from a/n to b/m is: the two-proportion z.
export function fallZ(a, n, b, m) {
  const p = (a + b) / (n + m), se = Math.sqrt(p * (1 - p) * (1 / n + 1 / m));
  return se > 0 ? (a / n - b / m) / se : 0;
}

/* How many visits got past each step: the most seen at this step or ANY LATER ONE. A row can be lost
 * to sampling, and a step can be passed without its own check-off, so the raw count dips and comes
 * back (MEASURED 2026-12-23: Start up the reactor 1.11.2, step 4 had 8, step 5 had 12); read as
 * drop-off, that dip is people who never left. */
export function reached(o) {
  const n = Math.max(o.steps, ...[...o.at.keys()].map((k) => k + 1)), out = [];
  let most = o.finished;
  for (let i = n - 1; i >= 0; i--) { most = Math.max(most, o.at.has(i) ? o.at.get(i).n : 0); out[i] = most; }
  return out;
}
export function biggestLoss(o) {
  let prev = o.started, worst = null;
  reached(o).forEach((n, i) => { if (prev - n > 0 && (!worst || prev - n > worst.lost)) worst = { i, lost: prev - n, of: prev }; prev = n; });
  return worst;
}

/* runs: Map id -> Map release -> { started, finished, steps, at: Map step -> { n, med } }
 * order: releases, newest first. -> { worse: [...], few: [ids], same: [ids], alone: [ids] } */
export function compare(runs, order) {
  const worse = [], few = [], same = [], alone = [];
  const newest = order[0];
  runs.forEach((by, id) => {
    const cur = by.get(newest);
    if (!cur || cur.started < MIN_STARTS) { if (cur) few.push(id); return; }
    const old = order.slice(1).find((r) => by.has(r) && by.get(r).started >= MIN_STARTS);
    if (!old) { alone.push(id); return; }
    const was = by.get(old), found = [];
    const a = was.finished / was.started, b = cur.finished / cur.started;
    if (a - b >= MIN_DROP && fallZ(was.finished, was.started, cur.finished, cur.started) >= Z) found.push({ kind: 'finish' });
    if (was.steps === cur.steps) {
      cur.at.forEach((s, i) => {
        const w = was.at.get(i);
        if (w && w.n >= MIN_STARTS && s.n >= MIN_STARTS && s.med >= MIN_SLOWER * w.med && s.med - w.med >= MIN_SLOWER_S) found.push({ kind: 'slow', step: i, was: w, now: s });
      });
    }
    if (found.length) worse.push({ id, old, was, cur, found, moved: was.steps !== cur.steps }); else same.push(id);
  });
  return { worse, few, same, alone };
}

export async function readRuns(t, where) {
  const pub = `blob2 = 'public' AND ${where}`;
  const [starts, ends, steps, parts] = await Promise.all([
    sql(t, `SELECT blob3 AS rel, blob5 AS id, count(DISTINCT blob4) AS n, max(double10) AS steps FROM ${DATASET}
      WHERE blob1 = 'walkthrough_start' AND ${pub} GROUP BY rel, id LIMIT 5000`),
    sql(t, `SELECT blob3 AS rel, blob5 AS id, count(DISTINCT blob4) AS n FROM ${DATASET}
      WHERE blob1 = 'walkthrough_end' AND blob5 LIKE '%:complete' AND ${pub} GROUP BY rel, id LIMIT 5000`),
    sql(t, `SELECT blob3 AS rel, blob8 AS id, double9 AS step, count(DISTINCT blob4) AS n,
        quantileExactWeighted(0.5)(double1, _sample_interval) AS med,
        quantileExactWeighted(0.9)(double1, _sample_interval) AS p90 FROM ${DATASET}
      WHERE blob1 = 'walkthrough_step' AND ${pub} GROUP BY rel, id, step LIMIT 10000`),
    sql(t, `SELECT blob1 AS ev, blob3 AS rel, blob5 AS id, count(DISTINCT blob4) AS n FROM ${DATASET}
      WHERE blob1 IN ('guided_start', 'guided_complete', 'mission_start', 'mission_complete') AND ${pub} GROUP BY ev, rel, id LIMIT 5000`),
  ]);
  const runs = new Map();
  const get = (id, rel) => {
    if (!runs.has(id)) runs.set(id, new Map());
    const by = runs.get(id);
    if (!by.has(rel)) by.set(rel, { started: 0, finished: 0, steps: 0, at: new Map() });
    return by.get(rel);
  };
  starts.forEach((r) => { const o = get(String(r.id), String(r.rel)); o.started = num(r.n); o.steps = num(r.steps); });
  ends.forEach((r) => { get(String(r.id).split(':')[0], String(r.rel)).finished = num(r.n); });
  steps.forEach((r) => { get(String(r.id), String(r.rel)).at.set(num(r.step), { n: num(r.n), med: num(r.med), p90: num(r.p90) }); });
  parts.forEach((r) => {
    const ev = String(r.ev), id = String(r.id || '');
    if (/^mission/.test(ev) && !/^opener_/.test(id)) return;       // the campaign's missions are not a lesson
    get((/^guided/.test(ev) ? SCENARIO : LESSON) + id, String(r.rel))[/_start$/.test(ev) ? 'started' : 'finished'] = num(r.n);
  });
  return runs;
}

// Where the finishers went: a pointer with its counts, not a verdict, so it needs no sample size.
function where(w) {
  const l = biggestLoss(w.cur);
  if (!l) return '';
  const now = w.cur.at.get(l.i), was = w.moved ? null : w.was.at.get(l.i);
  return ' The most stopped at step ' + (l.i + 1) + ' (' + l.lost + ' of the ' + l.of + ' who reached it).'
    + (now ? ' Those who got past it needed ' + dur(now.med) + ' (' + now.n + ' visits)' + (was ? ', against ' + dur(was.med) + ' (' + was.n + ' visits) in ' + esc(short(w.old)) : '') + '.' : '')
    + (stepText(w.id, l.i) ? ' <span class="sub">“' + esc(stepText(w.id, l.i)) + '”</span>' : '');
}
const share = (o) => (o.started ? Math.round((100 * o.finished) / o.started) + ' % (' + o.finished + ' of ' + o.started + ')' : o.finished + ' finished');
const names = (ids) => ids.map(nameOf).join(', ');

const itemsOf = (c, newest, brief) => {
  const v = esc(short(newest));
  const item = (w) => '<li><b>' + esc(nameOf(w.id)) + '</b>: ' + w.found.map((f) => (f.kind === 'finish'
    ? 'fewer people finish it. ' + share(w.cur) + ' in ' + v + ', ' + share(w.was) + ' in ' + esc(short(w.old)) + '.' + (brief ? '' : where(w))
    : 'step ' + (f.step + 1) + ' takes much longer. The middle visit needed ' + dur(f.now.med) + ' (' + f.now.n + ' visits), up from ' + dur(f.was.med)
      + ' (' + f.was.n + ' visits) in ' + esc(short(w.old)) + '.' + (!brief && stepText(w.id, f.step) && !(w.found[0].kind === 'finish' && biggestLoss(w.cur).i === f.step) ? ' <span class="sub">“' + esc(stepText(w.id, f.step)) + '”</span>' : ''))).join(' ')
    + (w.moved && !brief ? ' <span class="sub">Its number of steps changed between the two versions, so its steps are not compared.</span>' : '') + '</li>';
  return c.worse.length ? '<ul>' + c.worse.map(item).join('') + '</ul>' : '';
};
/* Newest first, by the first event each version sent. */
export function versionOrder(runs, marks) {
  const seen = new Set(), first = new Map(marks.map((r) => [String(r.release), String(r.first_seen)]));
  runs.forEach((by) => by.forEach((_, r) => seen.add(r)));
  return [...seen].sort((x, y) => (String(first.get(x) || '') < String(first.get(y) || '') ? 1 : -1));
}
/* For the Overview: only what got worse, or nothing. */
export function worseNow(runs, marks) {
  const order = versionOrder(runs, marks);
  return order.length ? { version: esc(short(order[0])), items: itemsOf(compare(runs, order), order[0], true) } : { items: '' };
}

function changedBox(c, newest) {
  const v = esc(short(newest));
  return '<div class="box' + (c.worse.length ? ' bad' : '') + '"><h2>What got worse in ' + v + '</h2>'
    + (itemsOf(c, newest) || '<p>' + (c.same.length ? '✓ Nothing got clearly worse.' : 'Not enough visits yet to judge this version.') + '</p>')
    + (c.few.length ? '<p class="sub">Fewer than ' + MIN_STARTS + ' starts in ' + v + ', so not judged: ' + esc(names(c.few)) + '.</p>' : '')
    + (c.alone.length ? '<p class="sub">No earlier version with enough starts to compare: ' + esc(names(c.alone)) + '.</p>' : '')
    + fold('What counts as worse', '<p class="sub">Each walkthrough, scenario and lesson is compared with the last version that at least ' + MIN_STARTS + ' visits started. '
      + 'The share that finishes has to fall by ' + MIN_DROP * 100 + ' points or more, by more than chance explains. '
      + 'A step has to take at least ' + MIN_SLOWER + ' times as long and ' + MIN_SLOWER_S + ' seconds more, with ' + MIN_STARTS + ' visits in both versions.</p>') + '</div>';
}

const TENTH_MIN = 10;              // fewer visits than this at a step: no slowest tenth
const tenth = (s) => (!s ? '' : '<p class="sub">' + (s.n >= TENTH_MIN ? 'The slowest tenth of ' + s.n + ' visits needed ' + dur(s.p90) + ' or more.'
  : s.n + (s.n === 1 ? ' visit' : ' visits') + ', too few for a slowest tenth.') + '</p>');

// det: the answer of readDetails, or null when it could not be read (the page says so once).
function oneWalkthrough(id, by, order, rel, slow, det) {
  const cur = by.get(rel), more = det && !isPart(id) ? walkthroughDetails(det, id, rel) : null, bare = id.slice(id.indexOf(':') + 1);
  const versions = order.filter((r) => by.has(r) && by.get(r).started);
  const bars = (vs) => rankBars(vs.map((r) => ({ name: short(r),
    n: Math.min(100, (100 * by.get(r).finished) / by.get(r).started), note: share(by.get(r)) })), { max: 100 });
  let body = '<h3>Finished, by version</h3>' + bars(versions.slice(0, 5)) + '<p class="sub">% of the visits that started it.</p>' + (versions.length > 5 ? fold((versions.length - 5) + ' older', bars(versions.slice(5))) : '');
  if (isPart(id)) { if (det && cur && cur.started) body += (id.startsWith(SCENARIO) ? scenarioFold : lessonFold)(det, bare, rel, cur.started); } else if (cur && cur.started) {
    const worst = biggestLoss(cur), r0 = reached(cur);
    const rows = r0.map((n, i) => ({ i, n, lost: (i ? r0[i - 1] : cur.started) - n, med: cur.at.has(i) ? cur.at.get(i).med : null }));
    const list = '<p class="sub">Visits that got past each step, and how many stopped there, of ' + cur.started + ' that started. Time is the middle visit’s.</p>'
      + '<ol class="fun">' + rows.map((r) => '<li' + (worst && worst.i === r.i && cur.started >= MIN_STARTS ? ' class="w"' : '') + '><details><summary><span>' + (r.i + 1) + '</span><i><u style="width:'
        + Math.min(100, (100 * r.n) / cur.started).toFixed(1) + '%"></u></i><span>' + r.n + '</span><span>' + (r.lost > 0 ? '−' + r.lost : '') + '</span><span'
        + (slow.has(r.i) ? ' class="warn">▲ ' : '>') + (r.med == null ? '' : dur(r.med)) + '</span></summary><p class="sub">' + esc(stepText(id, r.i) || 'No wording kept for this step.')
        + '</p>' + tenth(cur.at.get(r.i)) + (more ? stepNote(more.at.get(r.i)) : '') + '</details></li>').join('') + '</ol>'
      + (worst ? '<p class="sub">Biggest loss: step ' + (worst.i + 1) + ', where ' + worst.lost + ' stopped.</p>' : '');
    const head = 'Step by step in ' + short(rel);
    body += cur.started < FEW ? fold(head + ' (' + cur.started + (cur.started === 1 ? ' start)' : ' starts)'), list) : '<h3>' + esc(head) + '</h3>' + list;
  } else body += '<p>Nobody started it in ' + esc(short(rel)) + '.</p>';
  if (more && cur && cur.started) body += walkthroughFold(more);
  return '<div class="box"><h2>' + esc(nameOf(id)) + '</h2>' + body + '</div>';
}

const STYLE = `<style>
  .wt { max-width:1680px; margin:0 auto; font-size:15px; } .wt h1 { font-size:22px; } .wt h2 { font-size:16px; color:#d7e0e8; text-transform:none; }
  .wt h3 { font-size:13px; color:#8fa2b3; margin:12px 0 6px; } .wt .sub { color:#8fa2b3; font-size:13px; } .wt p { margin:6px 0; }
  .wt .box { background:#111823; border:1px solid #1c2531; border-radius:8px; padding:12px 14px; min-width:0; overflow-wrap:anywhere; }
  .wt .bad { border-left:3px solid #fbb315; } .wt ul { margin:6px 0; padding-left:18px; } .wt ul li { margin:6px 0; }
  .wg { display:grid; grid-template-columns:repeat(auto-fill,minmax(min(100%,440px),1fr)); gap:10px; margin-top:10px; align-items:start; }
  .fun { list-style:none; margin:0; padding:0; }
  .fun summary { display:grid; grid-template-columns:24px 1fr 34px 34px 74px; gap:8px; align-items:center; padding:5px 0; cursor:pointer; font-variant-numeric:tabular-nums; }
  .fun summary::-webkit-details-marker { display:none; } .fun summary span { text-align:right; }
  .fun i { height:12px; background:#1d3350; border-radius:0 4px 4px 0; } .fun u { display:block; height:12px; background:#3987e5; border-radius:0 4px 4px 0; }
  .fun .w summary { background:#2a2114; }
</style>`;

export async function walkthroughsPage(env, url) {
  const today = etDay(Date.now()), range = readRange(url, today);
  const t = env.CF_ANALYTICS_TOKEN, since = windowClause(range.from, range.to);
  const top = '<!doctype html><html lang="en"><head><meta charset="utf-8">' + PAGE_HEAD + CHART_CSS + STYLE + '<title>Walkthroughs — Reactor Dynamics</title></head><body>'
    + nav('walkthroughs', range) + '<div class="wt"><h1>Walkthroughs</h1>';
  const fail = (e) => html(top + '<p class="err">The walkthroughs could not be read. This is not a zero. <span class="mono">' + esc(e) + '</span></p></div></body></html>');
  if (!t) return fail('no CF_ANALYTICS_TOKEN secret is set');
  const bots = (await attempt(() => botFilter(t, since)));
  const b = bots.v || { where: '', err: bots.err };
  const [runsR, relR, detR] = await Promise.all([attempt(() => readRuns(t, since + SIM_ROWS + b.where)), attempt(() => fetchReleaseMarkers(t)),
    attempt(() => readDetails(t, since + SIM_ROWS + b.where))]);
  if (runsR.err || relR.err) return fail(runsR.err || relR.err);
  const runs = runsR.v, order = versionOrder(runs, relR.v);
  const first = new Map(relR.v.map((r) => [String(r.release), String(r.first_seen)]));
  const bar = rangeBar('walkthroughs', range, today, { v: url.searchParams.get('v') }) + keptNote(range, today);
  if (!order.length) return html(top + bar + '<p>Nobody started a walkthrough in ' + esc(range.label) + '.</p></div></body></html>');
  const asked = 'Alpha ' + (url.searchParams.get('v') || ''), rel = order.indexOf(asked) >= 0 ? asked : order[0];
  const c = compare(runs, order);
  const slow = (id) => new Set(rel !== order[0] ? [] : c.worse.filter((w) => w.id === id).flatMap((w) => w.found.filter((f) => f.kind === 'slow').map((f) => f.step)));
  const list = [...runs.keys()].filter((id) => [...runs.get(id).values()].some((o) => o.started));
  const live = Object.keys(WALKTHROUGHS).filter((id) => list.indexOf(id) >= 0), gone = list.filter((id) => !isPart(id) && live.indexOf(id) < 0);
  const most = (id) => [...runs.get(id).values()].reduce((a, o) => a + o.started, 0);
  const kind = (k) => list.filter((id) => id.startsWith(k)).sort((a, b) => most(b) - most(a) || (a < b ? -1 : 1));
  const draw = (ids) => '<div class="wg">' + ids.map((id) => oneWalkthrough(id, runs.get(id), order, rel, slow(id), detR.v || null)).join('') + '</div>';
  return html(top + bar + botNote(b, esc) + changedBox(c, order[0])
    + '<p>Steps shown for version: ' + order.map((r) => '<a class="pbtn' + (r === rel ? ' on' : '') + '" href="?view=walkthroughs' + range.qs + '&amp;v='
      + encodeURIComponent(short(r)) + '">' + esc(short(r)) + '</a>').join(' ') + '</p>'
    + '<p class="sub">Tap a step to read it. The wording is from the newest version. Newest version first seen ' + esc(shortDate(etDay(first.get(order[0]) || ''), today) || 'unknown') + '.</p>'
    + (detR.err ? failed('Rewinds, check-offs, scenario rows and lesson parts', detR) : detR.v.capped ? '<p class="warn">Too many rows to read; the scenario rows and lesson parts are short.</p>' : '')
    + draw(live)
    + [['Scenarios', SCENARIO], ['Lessons', LESSON]].map(([h, k]) => (kind(k).length ? '<h1>' + h + '</h1>' + draw(kind(k)) : '')).join('') + (gone.length ? fold('Walkthroughs that were removed (' + gone.length + ')', draw(gone)) : '')
    + fold('How these are counted', '<p class="sub">These are visits, not people, and only real visitors on public versions. The data store drops a small share of the rows, '
      + 'so a visit seen at a later step is counted as past the earlier ones.</p>') + '</div></body></html>');
}
