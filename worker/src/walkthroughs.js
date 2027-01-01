/* walkthroughs.js — ?view=walkthroughs: how far people get, and what got worse in the newest version.
 *
 * (OWNER, 2026-12-23, asked why only 22 % finished Raise power in 1.11.2. The answer was one step
 * that went from about 3 to 14 minutes. compare() is here so that the site says it by itself.)
 *
 * THE PUBLIC SITE ONLY, unless the test site is picked; no bots. The unit is a visit. `walkthrough_step` is sent when a step is
 * checked off, 0-based on the wire and printed from 1; its double1 is the wall time on that step.
 *
 * THE COMPARISON IS NEWEST AGAINST ALL EARLIER VERSIONS IN THE RANGE TOGETHER, per walkthrough, by exact tests that share
 * one bar across everything the page compares (odds.js), so that a page with nothing wrong rarely shows a warning.
 * STEPS ARE COMPARED ONLY WITH VERSIONS OF THE SAME NUMBER OF STEPS: the wire carries a
 * position, not an identity, so after a step is added or removed "step 5" is another step. */
import { esc, html, PAGE_HEAD, nav, siteBar, dur, etDay } from './render.js';
import { sql, DATASET } from './cfapi.js';
import { SIM_ROWS, botFilter, botNote } from './filters.js';
import { channelSql } from './report_site.js';
import { fetchReleaseMarkers } from './analytics.js';
import { walkthroughName, WALKTHROUGHS, LESSONS } from './names.js';
import { windowClause } from './returning.js';
import { GUIDED_STARTS, quantile } from './usage.js';
import { readRange, rangeBar, shortDate, attempt, failed, keptNote } from './range.js';
import { readDetails, walkthroughDetails, stepNote, walkthroughFold, scenarioFold, lessonFold } from './details.js';
import { WALKTHROUGH_STEPS } from './walkthrough_steps.js';
import { rankBars, fold, CHART_CSS } from './charts.js';
import { fisherLower, fisherBest, rankUpper, worst } from './odds.js';

export const MIN_STARTS = 8;       // fewer starts than this, in the newest version or in all earlier ones: no judgement
/* The chance of a false warning anywhere on a page with nothing wrong: at most 6 % from finishing, which matters
 * more, and 3.5 % from step times. The exact tests come out lower:
 * MEASURED by test/run_dashboard_odds.js. 6 % was 5 % until 2026-12-23, raised after seeing that the live 30-day page
 * missed Raise power at p = 0.0136: do not move it again to make a case fit. */
export const ALPHA_FINISH = 0.06, ALPHA_STEP = 0.035;
const MIN_AT_STEP = 3;             // a step time needs this many visits in the newest version, MIN_STARTS in the others
export const MIN_DROP = 0.15;      // past chance is not enough: a finish rate also has to fall by this much
export const MIN_SLOWER = 2;       // a step has to take this many times as long, and MIN_SLOWER_S more
export const MIN_SLOWER_S = 60;
const FEW = 5;                     // fewer starts than this: the step list is folded
const num = (v) => Number(v) || 0;
const STEP_CAP = 50000;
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

// The value in the middle; of two, the lower one.
const middle = (list) => { const a = list.slice().sort((x, y) => x - y); return a.length ? a[Math.floor((a.length - 1) / 2)] : 0; };

/* Several versions of one walkthrough added together. */
function pool(by, rels) {
  const o = { started: 0, finished: 0, steps: 0, at: new Map(), rels };
  const all = new Map();
  rels.forEach((r) => {
    const x = by.get(r);
    o.started += x.started; o.finished += x.finished; o.steps = Math.max(o.steps, x.steps);
    x.at.forEach((s, i) => all.set(i, (all.get(i) || []).concat(s.times)));
  });
  all.forEach((times, i) => o.at.set(i, { n: times.length, med: middle(times), times }));
  return o;
}

/* runs: Map id -> Map release -> { started, finished, steps, at: Map step -> { n, med, times } }
 * order: releases, newest first. -> { worse: [{ id, was, wasSteps, cur, found }], few: [ids], same: [ids], alone: [ids] } */
export function compare(runs, order) {
  const few = [], same = [], alone = [], seen = [], finish = [], slow = [];
  const newest = order[0];
  runs.forEach((by, id) => {
    const cur = by.get(newest);
    if (!cur) return;
    if (cur.started < MIN_STARTS) { few.push(id); return; }
    const old = order.slice(1).filter((r) => by.has(r) && by.get(r).started), was = pool(by, old);
    if (was.started < MIN_STARTS) { alone.push(id); return; }
    const alike = old.filter((r) => by.get(r).steps === cur.steps), wasSteps = pool(by, alike);
    const w = { id, was, wasSteps, cur, found: [], moved: !alike.length };
    seen.push(w);
    // The finish rate and the start count are read apart, and sampling can lose a start: never more finishes than starts.
    const a = Math.min(was.finished, was.started), b = Math.min(cur.finished, cur.started);
    finish.push({ w, kind: 'finish', p: fisherLower(a, was.started, b, cur.started), best: fisherBest(a, was.started, b, cur.started),
      big: a / was.started - b / cur.started >= MIN_DROP });
    cur.at.forEach((s, i) => {
      const o = wasSteps.at.get(i);
      if (!o || o.n < MIN_STARTS || s.n < MIN_AT_STEP) return;
      slow.push({ w, kind: 'slow', step: i, was: o, now: s, ...rankUpper(o.times, s.times), big: s.med >= MIN_SLOWER * o.med && s.med - o.med >= MIN_SLOWER_S });
    });
  });
  const f = worst(finish, ALPHA_FINISH), t = worst(slow, ALPHA_STEP);
  f.hit.concat(t.hit).filter((x) => x.big).forEach((x) => x.w.found.push(x));
  const blind = new Set(f.blind.map((x) => x.w));
  const worse = seen.filter((w) => w.found.length);
  seen.filter((w) => !w.found.length).forEach((w) => (blind.has(w) ? few : same).push(w.id));
  return { worse, few, same, alone };
}

export async function readRuns(t, where, site) {
  const pub = `${channelSql(site, "blob2 = 'public'")} AND ${where}`;
  const [starts, ends, steps, parts] = await Promise.all([
    sql(t, `SELECT blob3 AS rel, blob5 AS id, count(DISTINCT blob4) AS n, max(double10) AS steps FROM ${DATASET}
      WHERE blob1 = 'walkthrough_start' AND ${pub} GROUP BY rel, id LIMIT 5000`),
    sql(t, `SELECT blob3 AS rel, blob5 AS id, count(DISTINCT blob4) AS n FROM ${DATASET}
      WHERE blob1 = 'walkthrough_end' AND blob5 LIKE '%:complete' AND ${pub} GROUP BY rel, id LIMIT 5000`),
    // One row per visit and step: the rank test needs every time, not only the middle one.
    sql(t, `SELECT blob3 AS rel, blob8 AS id, double9 AS step, blob4 AS s, max(double1) AS sec FROM ${DATASET}
      WHERE blob1 = 'walkthrough_step' AND ${pub} GROUP BY rel, id, step, s LIMIT ${STEP_CAP}`),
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
  steps.forEach((r) => {
    const at = get(String(r.id), String(r.rel)).at, i = num(r.step);
    if (!at.has(i)) at.set(i, { n: 0, med: 0, times: [] });
    at.get(i).times.push(num(r.sec));
  });
  runs.forEach((by) => by.forEach((o) => o.at.forEach((s) => { s.n = s.times.length; s.med = middle(s.times); s.p90 = quantile(s.times.slice().sort((a, b) => a - b), 0.9); })));
  runs.capped = steps.length >= STEP_CAP;
  parts.forEach((r) => {
    const ev = String(r.ev), id = String(r.id || '');
    if (/^mission/.test(ev) && !/^opener_/.test(id)) return;       // the campaign's missions are not a lesson
    get((/^guided/.test(ev) ? SCENARIO : LESSON) + id, String(r.rel))[/_start$/.test(ev) ? 'started' : 'finished'] = num(r.n);
  });
  return runs;
}

// The versions compared with, in words.
const before = (o) => (o.rels.length === 1 ? esc(short(o.rels[0]))
  : 'the ' + o.rels.length + ' versions before (' + esc(short(o.rels[o.rels.length - 1])) + ' to ' + esc(short(o.rels[0])) + ')');
// The same versions a second time.
const again = (w) => (w.wasSteps.rels.length === w.was.rels.length ? 'before' : 'in ' + before(w.wasSteps));
// Where the finishers went: a pointer with its counts, not a verdict, so it needs no sample size.
function where(w) {
  const l = biggestLoss(w.cur);
  if (!l) return '';
  const now = w.cur.at.get(l.i), was = w.wasSteps.at.get(l.i);
  return ' The most stopped at step ' + (l.i + 1) + ' (' + l.lost + ' of the ' + l.of + ' who reached it).'
    + (now ? ' Those who got past it needed ' + dur(now.med) + ' (' + now.n + ' visits)' + (was ? ', against ' + dur(was.med) + ' (' + was.n + ' visits) ' + again(w) : '') + '.' : '')
    + (stepText(w.id, l.i) ? ' <span class="sub">“' + esc(stepText(w.id, l.i)) + '”</span>' : '');
}
const share = (o) => (o.started ? Math.round((100 * o.finished) / o.started) + ' % (' + o.finished + ' of ' + o.started + ')' : o.finished + ' finished');
const names = (ids) => ids.map(nameOf).join(', ');

const itemsOf = (c, newest, brief) => {
  const v = esc(short(newest));
  const item = (w) => '<li><b>' + esc(nameOf(w.id)) + '</b>: ' + w.found.map((f) => (f.kind === 'finish'
    ? 'Fewer people finish it. ' + share(w.cur) + ' in ' + v + ', ' + share(w.was) + ' in ' + before(w.was) + '.' + (brief ? '' : where(w))
    : 'Step ' + (f.step + 1) + ' takes much longer. The middle visit needed ' + dur(f.now.med) + ' (' + f.now.n + ' visits), up from ' + dur(f.was.med)
      + ' (' + f.was.n + ' visits) ' + (w.found[0].kind === 'finish' ? again(w) : 'in ' + before(w.wasSteps)) + '.' + (!brief && stepText(w.id, f.step) && !(w.found[0].kind === 'finish' && biggestLoss(w.cur).i === f.step) ? ' <span class="sub">“' + esc(stepText(w.id, f.step)) + '”</span>' : ''))).join(' ')
    + (w.moved && !brief ? ' <span class="sub">No earlier version has the same number of steps, so its steps are not compared.</span>' : '') + '</li>';
  return c.worse.length ? '<ul>' + c.worse.map(item).join('') + '</ul><p class="sub">How sure this is: if nothing had really changed, fewer than 1 page in 10 would show any warning here.</p>' : '';
};
/* Newest first, by NUMBER: an old copy still open in a tab, or a late first event, must not become the newest version.
 * With or without "Alpha " in front; a release candidate comes before its release. */
const parts = (r) => { const m = /(\d+)\.(\d+)(?:\.(\d+))?(?:-rc(\d+))?/.exec(r); return m ? [m[1], m[2], m[3] || 0, m[4] == null ? Infinity : m[4]].map(Number) : [-1, 0, 0, 0]; };
export function versionOrder(runs) {
  const seen = new Set();
  runs.forEach((by) => by.forEach((_, r) => seen.add(r)));
  return [...seen].sort((x, y) => {
    const a = parts(x), b = parts(y), i = a.findIndex((v, k) => v !== b[k]);
    return i >= 0 ? (a[i] < b[i] ? 1 : -1) : x < y ? 1 : -1;
  });
}
/* For the Overview: only what got worse, or nothing. */
export function worseNow(runs) {
  const order = versionOrder(runs);
  return order.length ? { version: esc(short(order[0])), items: itemsOf(compare(runs, order), order[0], true) } : { items: '' };
}

function changedBox(c, newest) {
  const v = esc(short(newest));
  return '<div class="box' + (c.worse.length ? ' bad' : '') + '"><h2>What got worse in ' + v + '</h2>'
    + (itemsOf(c, newest) || '<p>' + (c.same.length ? '✓ Nothing got clearly worse. A small change can still be hidden: only a large one stands out from chance.' : 'Not enough visits yet to judge this version.') + '</p>')
    + (c.few.length ? '<p class="sub">Too few visits in ' + v + ' to judge how many finish: ' + esc(names(c.few)) + '.</p>' : '')
    + (c.alone.length ? '<p class="sub">Too few visits in earlier versions to compare: ' + esc(names(c.alone)) + '.</p>' : '')
    + fold('What counts as worse', '<p class="sub">Each walkthrough, scenario and lesson is compared with all earlier versions in the chosen days together, if both sides have at least ' + MIN_STARTS + ' starts. '
      + 'The share that finishes has to fall by ' + MIN_DROP * 100 + ' points or more. A step has to take at least ' + MIN_SLOWER + ' times as long and ' + MIN_SLOWER_S + ' seconds more, with ' + MIN_AT_STEP + ' visits or more in ' + v + '. '
      + 'Both also have to be too large for chance, and the more things the page compares, the larger that is. The tests are Fisher’s exact test for finishing and a rank test for step times.</p>') + '</div>';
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
  .fun summary { display:grid; grid-template-columns:24px 1fr 34px 34px 88px; gap:8px; align-items:center; padding:5px 0; cursor:pointer; font-variant-numeric:tabular-nums; }
  .fun summary::-webkit-details-marker { display:none; } .fun summary span { text-align:right; white-space:nowrap; }
  .fun i { height:12px; background:#1d3350; border-radius:0 4px 4px 0; } .fun u { display:block; height:12px; background:#3987e5; border-radius:0 4px 4px 0; }
  .fun .w summary { background:#2a2114; }
</style>`;

export async function walkthroughsPage(env, url) {
  const today = etDay(Date.now()), range = readRange(url, today);
  const t = env.CF_ANALYTICS_TOKEN, since = windowClause(range.from, range.to), site = range.site;
  const top = '<!doctype html><html lang="en"><head><meta charset="utf-8">' + PAGE_HEAD + CHART_CSS + STYLE + '<title>Walkthroughs — Reactor Dynamics</title></head><body>'
    + nav('walkthroughs', range) + '<div class="wt"><h1>Walkthroughs</h1>' + siteBar('walkthroughs', site, range.dates);
  const fail = (e) => html(top + '<p class="err">The walkthroughs could not be read. This is not a zero. <span class="mono">' + esc(e) + '</span></p></div></body></html>');
  if (!t) return fail('no CF_ANALYTICS_TOKEN secret is set');
  const bots = (await attempt(() => botFilter(t, since, site)));
  const b = bots.v || { where: '', err: bots.err };
  const [runsR, relR, detR] = await Promise.all([attempt(() => readRuns(t, since + SIM_ROWS + b.where, site)), attempt(() => fetchReleaseMarkers(t, site)),
    attempt(() => readDetails(t, since + SIM_ROWS + b.where, site))]);
  if (runsR.err) return fail(runsR.err);
  const runs = runsR.v, order = versionOrder(runs);
  const first = new Map((relR.v || []).map((r) => [String(r.release), String(r.first_seen)]));
  const bar = rangeBar('walkthroughs', range, today, { v: url.searchParams.get('v') }) + keptNote(range, today);
  if (!order.length) return html(top + bar + '<p>Nobody started a walkthrough in ' + esc(range.label) + (site === 'test' ? ' on the test site' : '') + '.</p></div></body></html>');
  const rel = order.find((r) => short(r) === short(url.searchParams.get('v') || '')) || order[0];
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
    + '<p class="sub">Tap a step to read it. The wording is from the newest version.' + (first.has(order[0]) ? ' ' + esc(short(order[0])) + ' was first seen ' + esc(shortDate(etDay(first.get(order[0])), today)) + '.' : '') + '</p>'
    + (relR.err ? '<p class="warn">When ' + esc(short(order[0])) + ' came out could not be read. <span class="mono">' + esc(relR.err) + '</span></p>' : '')
    + (runs.capped ? '<p class="warn">Too many rows to read; the step counts and times are short.</p>' : '')
    + (detR.err ? failed('Rewinds, check-offs, scenario rows and lesson parts', detR) : detR.v.capped ? '<p class="warn">Too many rows to read; the scenario rows and lesson parts are short.</p>' : '')
    + draw(live)
    + [['Scenarios', SCENARIO], ['Lessons', LESSON]].map(([h, k]) => (kind(k).length ? '<h1>' + h + '</h1>' + draw(kind(k)) : '')).join('') + (gone.length ? fold('Walkthroughs that were removed (' + gone.length + ')', draw(gone)) : '')
    + fold('How these are counted', '<p class="sub">These are visits, not people, and only real visitors on ' + (site === 'test' ? 'the test site' : 'public versions') + '. The data store drops a small share of the rows, '
      + 'so a visit seen at a later step is counted as past the earlier ones.</p>') + '</div></body></html>');
}
