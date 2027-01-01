/* health.js — GET /dashboard?view=health: can the numbers be trusted, and is the site fast (OWNER, 2026-12-23:
 * "Need better charts and organization"). Three questions: is data arriving, which days are missing, how fast are the pages.
 *
 * FIXED WINDOWS, no range buttons: the last 30 days for gaps, 24 hours for throttling, 7 days for speed. `traffic_daily`
 * stores no percentiles, so speed cannot become a trend, and Cloudflare rounds anything older than 7 days.
 *
 * SPEED IS JUDGED AT THE 75TH PERCENTILE by Google's published limits (web.dev/articles/vitals: LCP 2.5 s and 4 s, INP
 * 200 ms and 500 ms, CLS 0.1 and 0.25). A value over the first limit is fair, over the second poor. The RAW value is
 * judged, never the rounded one that is printed. */
import { html, PAGE_HEAD, nav, siteBar, readSite, datesOf, table, dayLabel, etDay, windowStartMs, RUM_FULL_RES_DAYS, esc } from './render.js';
import { gql, sql, ACCOUNT, SITE_TAG, DATASET } from './cfapi.js';
import { SIM_ROWS, botFilter, botNote } from './filters.js';
import { windowClause } from './returning.js';
import { channelSql, UNMARKED, NO_TRAFFIC } from './report_site.js';
import { dailyTotals, dayRange, rollupHealth } from './stats.js';
import { fold, CHART_CSS } from './charts.js';
import { attempt, failed, back, shortDate } from './range.js';
import { pageName } from './names.js';

const num = (v) => (v == null || v === '' ? 0 : Number(v));
const GAP_DAYS = 30;
const READ = 500, RANKED = 10, MIN_LOADS = 10;     // the busiest groups read; slowest shown; fewer measurements than this are not ranked


/* WEB VITALS — an entire dataset that was never queried (#604), and until this change never
 * queried for the number the section's own title claimed: `count` on this dataset is a
 * SAMPLE COUNT, not a p75. The `quantiles { …P75 }` block is what actually answers "how bad
 * was the worst-affecting-most-visits page", and it exists on this dataset — confirmed by
 * GraphQL introspection against the live account 2026-09-18 (`__type(name:
 * "AccountRumWebVitalsEventsAdaptiveGroups")`), not assumed:
 *
 *   quantiles { largestContentfulPaintP75 interactionToNextPaintP75 cumulativeLayoutShiftP75 }
 *
 * LCP and INP come back in MICROSECONDS (measured live: largestContentfulPaintP75 1316000 on
 * "/" — 1316 ms, a normal LCP), so both are divided by 1000 before they reach the page. CLS
 * is already the unitless score (measured 0.909 on "/ui/shell", which is POOR — matching the
 * render-bound history this section exists to catch) and is never scaled.
 */
function vitalsGroup(dims, order, limit, from, to, quantileField, total) {
  return `{ viewer { accounts(filter: {accountTag: "${ACCOUNT}"}) {
    rumWebVitalsEventsAdaptiveGroups(limit: ${limit},
      filter: {datetime_geq: "${from}", datetime_leq: "${to}", siteTag: "${SITE_TAG}"},
      orderBy: [${order}]) {
      count
      avg { sampleInterval }
      sum { ${total} }
      quantiles { ${quantileField} }
      dimensions { ${dims} }
    } } } }`;
}

/* A sample count and a p75, never a raw average: an average is dragged by the tail exactly where a Core Web Vital cares
 * about the tail. THE COUNT IS THE METRIC'S OWN TOTAL, not `count`: a load that reported no such value is in `count`
 * (MEASURED 2026-12-23: a page with 5 loads and no reaction time answered count 5, total 0, p75 -1). `si`: Cloudflare may
 * answer from its rounded copy, where ONE load reads as 10 (MEASURED the same day, every count a multiple of 10), so a
 * sample is judged on total / si. */
function vitalsRows(group, map, quantileField, total, key) {
  return (group[key || 'rumWebVitalsEventsAdaptiveGroups'] || []).map((r) => {
    const q = (r.quantiles || {})[quantileField];
    return Object.assign(map(r.dimensions || {}), {
      samples: num((r.sum || {})[total]), si: Math.max(1, num((r.avg || {}).sampleInterval)),
      p75: q == null ? null : Number(q),
    });
  });
}


/* THE RATE-LIMITER THROTTLE LINE (#797) — a pure function of the SQL rows, isolated from
 * the query itself precisely so it can be executed and proven directly (test/
 * run_telemetry.js lifts this function the same way worker/src/index.js's hostOf/
 * edgeCountry/botClass are lifted and run). `rows` is `[{route, n}]`; `route` is
 * 'events' | 'bundle' (blobs[4] on a 'rate_limited' row — see worker/src/index.js
 * recordThrottle) and `n` is the corrected count (`sum(_sample_interval)`, never the raw
 * `count()` — see the file header's Analytics Engine vs Web Analytics warning).
 *
 * ZERO ROWS -> EMPTY STRING, deliberately: printing "0 requests rate-limited" every time
 * would make the ALARM look like routine status text, exactly the drift `.warn` (render.js)
 * exists to prevent elsewhere on this page. Any non-zero total gets `.warn` — the amber
 * that means "look at this", not the tiles' neutral styling. */
function renderThrottleLine(rows) {
  let throttled = 0;
  const byRoute = rows.map((r) => {
    const n = Math.round(Number(r.n) || 0);
    throttled += n;
    return (r.route || '?') + ': ' + n;
  }).join(', ');
  if (!throttled) return '';
  return '<p class="warn"><b>' + throttled + '</b> request'
    + (throttled === 1 ? ' was' : 's were') + ' rate-limited in the last 24h ('
    + esc(byRoute) + ') — that telemetry was dropped, not delayed.</p>';
}

/* PIPELINE HEALTH LINE (#797 item 2) — same idiom as `renderThrottleLine` just above: a PURE
 * function of `stats.rollupHealth`'s rows plus the current instant, isolated from the query
 * so it can be executed and proven directly. It reads `rollup_runs` in D1, never Analytics
 * Engine, so it needs no new entry in this file's header exception list — the one exception
 * recorded there is the throttle count above, a control-plane total pulled LIVE from
 * Analytics Engine; this is an ordinary D1 read through `stats.js`, the same table
 * `dailyTotals` already reads for its own `missing`/`coarse` flags.
 *
 * THE STALENESS THRESHOLD. The cron is `10 5 * * *` — once a day, 05:10 UTC, which is
 * 00:10 EST / 01:10 EDT: just after Eastern midnight, on purpose (rollup.js's own header —
 * the SAME Eastern day asked for while still inside Cloudflare's 7-day exact window stays
 * exact forever, so being on time each night is the entire mechanism). A healthy pipeline
 * therefore writes one `rollup_runs` row roughly every 24 h.
 *
 *   STALE_HOURS = 30 = the 24 h cadence + 6 h grace.
 *
 * 6 h is enough that a Workers cron trigger running late by minutes or a couple of hours —
 * which happens, and per the task brief is "not yet news" — never trips this, while a
 * genuinely missed day trips it once the NEXT scheduled run is itself 6 h overdue, rather
 * than waiting a further 24 h for a second miss to be sure ("one that missed a day is
 * [news]"). Nothing in this codebase measures actual cron jitter, so 6 h is a margin, not a
 * fitted number — declared as one rather than dressed up as a measurement (HR12).
 */
const STALE_HOURS = 30;

/* WHICH `rollup_runs.note` TOKENS ARE WORTH AN AMBER LINE, AND WHICH ARE ROUTINE. Read
 * against every note `rollup.js` (worker/src/rollup.js, `runRollup`) can push — this file
 * may not edit that one, so the classification lives here instead, next to the render
 * function it feeds, and is done once rather than re-derived per call.
 *
 *  WARN — the pipeline could not do (some of) its job that day:
 *   'no CF_ANALYTICS_TOKEN'  the run had no credential at all — nothing was fetched, for
 *                            traffic, usage, or own-traffic.
 *   'limit-hit'              the traffic query came back AT Cloudflare's 10,000-row
 *                            ceiling: the day is stored SHORT, silently, for ever. This is
 *                            `stats.dailyTotals`' `truncated` flag's own source token — that
 *                            flag has existed since #764 and nothing on this page has ever
 *                            rendered it (verified by source scan of this file).
 *   'traffic failed: …'     the one exact-tier snapshot that only exists SAME-DAY was
 *                            missed — the loss #797 exists to catch, permanent after
 *                            Cloudflare's 7-day window closes over it.
 *   'usage failed: …'       the in-sim usage fetch threw.
 *   'own traffic failed: …' the own-telemetry fetch threw — an actual exception, distinct
 *                            from the EXPECTED, caught 'own-columns-absent' below.
 *
 *  QUIET — expected, or already shown elsewhere on this page, so repeating it here would be
 *  the same fact twice rather than a second fact:
 *   'coarse:N'               the traffic capture WAS made, just from the rounded tier; every
 *                            by-day chart point and breakdown-table row already carries its
 *                            own coarse (±N) badge (`anyCoarse` etc., below).
 *   'own-columns-absent'    the own-traffic columns are not live yet on this account — a
 *                            deploy gap rollup.js's own header says is EXPECTED, and is
 *                            every run before `OWN_COLUMNS_SINCE`. `own_traffic_daily` is
 *                            not read anywhere on this page.
 *   'own-predating:N'       rows dropped for predating one of the two own-traffic column
 *                            sets; same table, same reasoning.
 *   'own:N'                 a bare row count, pushed unconditionally every run — never a
 *                            failure signal by itself.
 *   'players-sampled:N'     the store kept only some of that day's reports, one of them for N; the
 *                            Visitors page says how much of its counts comes from such reports.
 *   'players-refilled:N'    N earlier days of players_daily were made up for: the repair, not
 *                            the failure, which had its own note on its own night.
 *
 * A token that matches NEITHER list warns, by default: a note this classifier has never
 * seen is exactly the silent-failure shape #797 exists to catch, and a health line that
 * stays quiet on an unrecognised note would be that bug recurring one layer up. */
const QUIET_NOTE = /^(coarse:\d+|own-columns-absent|own-predating:\d+|own:\d+|players-sampled:\d+|players-refilled:\d+)$/;
function classifyNote(note) {
  const tokens = String(note || '').split(';').map((t) => t.trim()).filter(Boolean);
  return { tokens, warn: tokens.filter((t) => !QUIET_NOTE.test(t)) };
}

/* THE LINE ITSELF. `health` is `stats.rollupHealth(db)`'s return; `nowMs` decides
 * staleness. Three independent reasons to draw anything — the tail is stale, the LAST run's
 * own note is bad, or a day inside the recorded span has no run row at all — and NOTHING
 * rendered when none apply: the same "silence is the healthy state" rule `renderThrottleLine`
 * uses just above, for the same reason (a banner shown every time it is checked stops being
 * read). When it does draw, it also names the last CLEAN run in Eastern, so "nothing is
 * actually wrong beyond this one note" stays legible at a glance rather than requiring a
 * second lookup. */
function renderPipelineHealthLine(health, nowMs) {
  const rows = (health && health.rows) || [];
  const gaps = (health && health.gaps) || [];
  if (!rows.length) {
    return '<p class="warn"><b>The nightly rollup has never recorded a run</b> — '
      + '<span class="mono">rollup_runs</span> is empty. Nothing below this page’s '
      + 'first-party numbers can be trusted as complete history until it has.</p>';
  }

  const last = rows.reduce((a, b) => (Date.parse(b.ranAt) > Date.parse(a.ranAt) ? b : a));
  const hoursSince = (nowMs - Date.parse(last.ranAt)) / 3600000;
  const stale = Number.isFinite(hoursSince) && hoursSince > STALE_HOURS;
  const lastNote = classifyNote(last.note);

  const goodRows = rows.filter((r) => classifyNote(r.note).warn.length === 0);
  const lastGood = goodRows.length ? goodRows[goodRows.length - 1] : null;

  const problems = [];
  if (stale) {
    problems.push('the last recorded run was <b>' + Math.round(hoursSince) + ' h</b> ago '
      + '(the cron is daily; more than ' + STALE_HOURS + ' h means at least one day was missed).');
  }
  if (lastNote.warn.length) {
    problems.push('the last run (' + esc(dayLabel(last.day, null)) + ') recorded: <b>'
      + esc(lastNote.warn.join('; ')) + '</b>.');
  }
  if (gaps.length) {
    const shown = gaps.slice(0, 5).map((d) => dayLabel(d, null));
    problems.push(gaps.length + ' day' + (gaps.length === 1 ? '' : 's') + ' inside the '
      + 'recorded span has no run row at all: ' + esc(shown.join(', '))
      + (gaps.length > shown.length ? ', …' : '') + '.');
  }
  if (!problems.length) return '';

  return '<p class="warn"><b>Data pipeline:</b> ' + problems.join(' ')
    + (lastGood ? ' Last clean run: <b>' + esc(dayLabel(lastGood.day, null)) + '</b>.' : '')
    + '</p>';
}

// ---------------------------------------------------------------- the page
export const LIMITS = {
  lcp: { name: 'Time until the main content shows', good: 2500, poor: 4000, say: (v) => (v / 1000).toFixed(1) + ' seconds', goal: '2.5 seconds or less' },
  inp: { name: 'Time to react to a click', good: 200, poor: 500, say: (v) => Math.round(v) + ' ms', goal: '200 ms or less' },
  cls: { name: 'How much the page jumps while loading', good: 0.1, poor: 0.25, say: (v) => v.toFixed(2), goal: '0.10 or less' },
};
export function verdict(key, v) {
  if (v == null || !Number.isFinite(Number(v))) return null;
  const l = LIMITS[key];
  return Number(v) <= l.good ? 'good' : Number(v) <= l.poor ? 'fair' : 'poor';
}

/* The whole site in one row. Cloudflare sends LCP and INP in microseconds, CLS as its own score. */
async function readSpeed(token, from, to) {
  const g = await gql(token, `{ viewer { accounts(filter: {accountTag: "${ACCOUNT}"}) {
    rumWebVitalsEventsAdaptiveGroups(limit: 1, filter: {datetime_geq: "${from}", datetime_leq: "${to}", siteTag: "${SITE_TAG}"}) {
      count
      sum { lcpTotal inpTotal clsTotal }
      quantiles { largestContentfulPaintP75 interactionToNextPaintP75 cumulativeLayoutShiftP75 }
    } } } }`);
  const r = (g.rumWebVitalsEventsAdaptiveGroups || [])[0] || {}, q = r.quantiles || {}, s = r.sum || {};
  const one = (v, n, k) => ({ v: v == null || !num(n) ? null : Number(v) / k, n: num(n) });     // no samples: no value, never a perfect 0
  return { lcp: one(q.largestContentfulPaintP75, s.lcpTotal, 1000), inp: one(q.interactionToNextPaintP75, s.inpTotal, 1000),
    cls: one(q.cumulativeLayoutShiftP75, s.clsTotal, 1) };
}

const MARK = { good: '✓', fair: '△', poor: '✕' };
export function speedLines(v) {
  return Object.keys(LIMITS).map((k) => {
    const l = LIMITS[k], x = v[k], how = verdict(k, x.v);
    return '<div class="sp"><span>' + l.name + '</span><span>' + (how ? l.say(x.v) + ' <b class="v ' + how + '">' + MARK[how] + ' ' + how + '</b>'
      : 'no measurements in 7 days') + '</span><small>Good is ' + l.goal + '.' + (how ? ' Measured on ' + x.n.toLocaleString('en-US') + ' page loads.' : '') + '</small></div>';
  }).join('');
}

/* One cell per day: filled, rounded or missing. The missing days are also named in words. */
export function dayStrip(days, today, what) {
  const word = { ok: 'recorded', coarse: 'recorded, but rounded', gone: 'no data' };
  const gone = days.filter((d) => d.state === 'gone'), coarse = days.filter((d) => d.state === 'coarse');
  return '<div class="strip" role="img" aria-label="' + esc(what) + ': ' + (days.length - gone.length) + ' of ' + days.length + ' days recorded">'
    + days.map((d) => '<i class="' + d.state + '" title="' + esc(shortDate(d.day, today) + ': ' + word[d.state]) + '"></i>').join('') + '</div>'
    + '<p class="sub">' + esc(what) + ': ' + (gone.length ? '<b>no data on ' + gone.length + ' of ' + days.length + ' days</b> (' + gone.map((d) => esc(shortDate(d.day, today))).join(', ') + ').'
      : 'every one of the ' + days.length + ' days was recorded.')
    + (coarse.length ? ' Rounded counts on ' + coarse.map((d) => esc(shortDate(d.day, today))).join(', ') + '.' : '') + '</p>';
}

const STYLE = `<style>
  .hp { max-width:1500px; margin:0 auto; font-size:15px; } .hp h1 { font-size:22px; margin:0 0 8px; } .hp p { margin:6px 0; }
  .hp h2 { font-size:16px; color:#d7e0e8; text-transform:none; margin:0 0 8px; } .hp .sub { color:#8fa2b3; font-size:13px; }
  .hg { display:grid; grid-template-columns:1fr 1fr; gap:10px; align-items:start; }
  .box { background:#111823; border:1px solid #1c2531; border-radius:8px; padding:12px 14px; min-width:0; overflow-wrap:anywhere; }
  .box table { display:block; overflow-x:auto; max-width:100%; } .box th, .box td.num { overflow-wrap:normal; white-space:nowrap; } .box td:first-child { overflow-wrap:normal; }
  .state { margin:0 0 6px; } .state b { font-weight:600; }
  .sp { display:flex; flex-wrap:wrap; justify-content:space-between; gap:0 10px; padding:7px 0; border-top:1px solid #1c2531; } .sp:first-of-type { border-top:0; }
  .sp small { flex-basis:100%; color:#8fa2b3; font-size:13px; }
  b.v { display:inline-block; padding:0 8px; border-radius:9px; border:1px solid; font-weight:600; }
  b.good { color:#4fc963; } b.fair { color:#fbb315; } b.poor { color:#ff8a80; }
  .strip { display:flex; gap:2px; } .strip i { flex:1; height:22px; border-radius:2px; background:#3987e5; }
  .strip i.coarse { background:#1f4f8a; } .strip i.gone { background:none; border:1px dashed #fbb315; box-sizing:border-box; }
  @media (max-width:900px) { .hg { grid-template-columns:1fr; } .hp { font-size:16px; } }
</style>`;

const QUIET_HOURS = 24;
const NO_SPEED = 'Not measured for the test site. Cloudflare measures the speed, and it measures the public site only.';
export async function healthPage(env, url) {
  const nowMs = Date.now(), today = etDay(nowMs), t = env.CF_ANALYTICS_TOKEN, db = env.STATS, site = readSite(url), test = site === 'test';
  const first = back(today, GAP_DAYS), last = back(today, 1);
  const ask = (fn) => attempt(async () => { if (!t) throw new Error('no CF_ANALYTICS_TOKEN secret is set'); return fn(); });
  const store = (fn) => attempt(async () => { if (!db) throw new Error('no STATS binding'); return fn(); });
  const vFrom = new Date(windowStartMs(nowMs, RUM_FULL_RES_DAYS)).toISOString(), vTo = new Date(nowMs).toISOString();
  /* READ BY COUNT, SORTED HERE BY THE p75: the 10 busiest are not the 10 slowest. */
  /* Cloudflare measures the public site alone, so its questions are not asked on the test side. */
  const cloud = (fn) => (test ? Promise.resolve({ v: null }) : fn());
  const byPage = (dims, field, total, map) => cloud(() => ask(async () => vitalsRows(await gql(t, vitalsGroup(dims, 'count_DESC', READ, vFrom, vTo, field, total)), map, field, total)
    .filter((r) => r.p75 != null && r.p75 >= 0 && r.samples > 0).sort((a, b) => b.p75 - a.p75 || b.samples - a.samples)));
  const [bots, pipe, days, throttle, speed, lcp, inp, cls] = await Promise.all([
    ask(() => botFilter(t, windowClause(first, today), site)),
    store(() => rollupHealth(db)), cloud(() => store(() => dailyTotals(db, first, last))),
    ask(() => sql(t, `SELECT blob5 AS route, sum(_sample_interval) AS n
        FROM ${DATASET} WHERE blob1 = 'rate_limited' AND timestamp > NOW() - INTERVAL '1' DAY
        GROUP BY route`)),
    cloud(() => ask(() => readSpeed(t, vFrom, vTo))),
    byPage('largestContentfulPaintPath', 'largestContentfulPaintP75', 'lcpTotal', (d) => ({ path: d.largestContentfulPaintPath || '' })),
    byPage('interactionToNextPaintPath interactionToNextPaintElement', 'interactionToNextPaintP75', 'inpTotal',
      (d) => ({ path: d.interactionToNextPaintPath || '', element: d.interactionToNextPaintElement || 'not reported' })),
    byPage('cumulativeLayoutShiftPath cumulativeLayoutShiftElement', 'cumulativeLayoutShiftP75', 'clsTotal',
      (d) => ({ path: d.cumulativeLayoutShiftPath || '', element: d.cumulativeLayoutShiftElement || 'not reported' })),
  ]);
  const bot = bots.v || { where: '', err: bots.err };
  /* SIMULATOR ROWS ONLY, no bots: website page views keep coming while the simulator sends nothing. */
  const [sim, unmarked] = await Promise.all([ask(() => sql(t, `SELECT toStartOfInterval(timestamp, INTERVAL '1' HOUR) AS h, max(timestamp) AS b FROM ${DATASET}
      WHERE ${channelSql(site)}${SIM_ROWS} AND ${windowClause(first, today)}${bot.where} GROUP BY h LIMIT 1000`)),
    ask(async () => {
      const b = site ? await botFilter(t, windowClause(first, today)) : bot;       // the bots of one side are not the bots of these rows
      return sql(t, `SELECT count(DISTINCT blob4) AS n FROM ${DATASET} WHERE ${UNMARKED}${SIM_ROWS} AND ${windowClause(first, today)}${b.where}`);
    })]);
  const noMark = unmarked.err ? failed('How many visits do not say their site', unmarked) : !num((unmarked.v[0] || {}).n) ? ''
    : '<p class="sub">' + num(unmarked.v[0].n).toLocaleString('en-US') + ' visits in the last ' + GAP_DAYS + ' days do not say which site they came from. They are counted only where both sites are counted together.</p>';

  const at = (s) => Date.parse(String(s).replace(' ', 'T') + 'Z');
  const lastMs = sim.v ? sim.v.reduce((m, r) => Math.max(m, at(r.b) || 0), 0) : 0;
  const hours = Math.round((nowMs - lastMs) / 3600000);
  const simLine = sim.err ? failed('Whether the simulator is sending data', sim)
    : !lastMs ? '<p class="warn">⚠ No simulator event' + (site ? ' from the ' + site + ' site' : '') + ' in the last ' + GAP_DAYS + ' days.</p>'
      : nowMs - lastMs > QUIET_HOURS * 3600000 ? '<p class="warn">⚠ No simulator event for ' + hours + ' hours. ' + (test ? 'Few people use the test site, so that can be normal.' : 'That may be a fault.') + '</p>'
        : '<p class="state">✓ The simulator is sending data. The last event came ' + (hours < 1 ? 'less than an hour' : hours === 1 ? 'an hour' : hours + ' hours') + ' ago.</p>';
  const pipeLine = pipe.err ? failed('The nightly count', pipe) : (renderPipelineHealthLine(pipe.v, nowMs)
    || '<p class="state">✓ The nightly count of website visits ran on time.</p>');
  const throttleLine = throttle.err ? '<p class="err">The rate-limit check failed, so throttled telemetry (if any) is not shown: <span class="mono">' + esc(throttle.err) + '</span></p>'
    : (renderThrottleLine(throttle.v) || '<p class="state">✓ No data was refused in the last 24 hours.</p>');

  const simDays = new Set((sim.v || []).map((r) => etDay(at(r.h))));
  const siteDays = (days.v || []).map((d) => ({ day: d.day, state: d.missing ? 'gone' : d.coarse ? 'coarse' : 'ok' }));
  const cols = (l) => [{ key: 'page', label: 'Page', raw: true }, ...(l.el ? [{ key: 'element', label: 'Part of the page' }] : []),
    { key: 'p75', label: l.unit, num: true }, { key: 'samples', label: 'Measured', num: true }];
  const cell = (x) => { const p = pageName(x.path); return esc(p.name) + (p.small ? ' <small>' + esc(p.small) + '</small>' : ''); };
  /* Now and then Cloudflare answers a by-page question with no rows while the whole site has hundreds of loads (SEEN
   * 2026-12-23): that is a missing answer, not a missing measurement. */
  const detail = (name, r, k, l) => fold(name, r.err ? failed(name, r) : !r.v.length ? '<p>' + (speed.v && speed.v[l.key].n ? 'Cloudflare sent no pages this time. Reload to ask again.' : 'No measurements in 7 days.') + '</p>' : (() => {
    const draw = (rs) => table(rs.map((x) => ({ ...x, page: cell(x), p75: k(x.p75) })), cols(l));
    const enough = r.v.filter((x) => x.samples / x.si >= MIN_LOADS), few = r.v.filter((x) => x.samples / x.si < MIN_LOADS), what = l.el ? 'parts' : 'pages';
    return (enough.length ? '<p class="sub">' + (l.unit === 'ms' ? 'Slowest first. Three out of four were at least this fast.' : 'Worst first. Three out of four were at least this steady.') + '</p>' + draw(enough.slice(0, RANKED))
      + (enough.length > RANKED ? '<p class="sub">' + (enough.length - RANKED) + ' more ' + what + ' did better than these.</p>' : '') : '<p>Nothing has ' + MIN_LOADS + ' measurements yet.</p>')
      + (few.length ? fold(few.length + ' with fewer than ' + MIN_LOADS + ' measurements, too few to trust', draw(few.slice(0, 50)) + (few.length > 50 ? '<p class="sub">The first 50 are listed.</p>' : '')) : '');
  })());
  return html('<!doctype html><html lang="en"><head><meta charset="utf-8">' + PAGE_HEAD + STYLE + CHART_CSS
    + '<title>Health — Reactor Dynamics</title></head><body>' + nav('health', url) + '<div class="hp"><h1>Health</h1>'
    + siteBar('health', site, datesOf(url), { mixed: 'Whether the simulator sends data is judged from both sites together here. Website visits and page speed are the public site’s alone.',
      test: 'The simulator’s own data here comes from the test site alone. What cannot be split by site says so.' }) + '<div class="hg">'
    + '<div class="box"><h2>Is data arriving?</h2>' + simLine + (test ? '<p class="sub">The next two lines are about both sites together: they cannot be split.</p>' : '') + pipeLine + throttleLine + noMark + botNote(bot, esc) + '</div>'
    + '<div class="box"><h2>Page speed, last 7 days</h2>' + (test ? '<p>' + NO_SPEED + '</p></div>' : (speed.err ? failed('Page speed', speed) : speedLines(speed.v))
    + fold('How this is judged', '<p class="sub">Three out of four page loads were at least this fast. The limits are the ones Google publishes: good, then fair, then poor above 4 seconds, 500 ms or 0.25. '
      + 'The numbers come from real visitors through Cloudflare, which some browsers block. No history is kept, so this is always the last 7 days.</p>') + '</div>')
    + '<div class="box"><h2>Days recorded, last ' + GAP_DAYS + ' days</h2>'
    + (test ? '<p class="sub">Website visits: ' + NO_TRAFFIC.charAt(0).toLowerCase() + NO_TRAFFIC.slice(1) + '</p>' : days.err ? failed('Website visits by day', days) : dayStrip(siteDays, today, 'Website visits'))
    + (sim.err ? failed('Simulator visits by day', sim) : dayStrip(dayRange(first, last).map((day) => ({ day, state: simDays.has(day) ? 'ok' : 'gone' })), today, 'Simulator visits'))
    + '<p class="sub">' + shortDate(first, today) + ' to ' + shortDate(last, today) + ', Eastern days. A day without data is not a day without visitors.</p></div>'
    + (test ? '' : '<div class="box"><h2>Speed by page</h2>'
    + detail('Slowest to show the main content', lcp, (v) => Math.round(v / 1000), { key: 'lcp', unit: 'ms' })
    + detail('Slowest to react to a click', inp, (v) => Math.round(v / 1000), { key: 'inp', unit: 'ms', el: true })
    + detail('Jumps the most while loading', cls, (v) => Math.round(v * 1000) / 1000, { key: 'cls', unit: 'Score', el: true })
    + '</div>') + '</div></div></body></html>');
}
