/* Reactor Dynamics — the analytics half of the ops dashboard.
 *
 * #764 UNIT 2b REWRITE. Two owner requirements drove this: an ARBITRARY date-range window
 * instead of fixed 7/14/30 presets, and a TREND graph that shows growth or drop. Both are
 * only possible because Unit 2a (`stats.js`) gave this file a first-party reader for
 * `traffic_daily` — before that, every table here queried Cloudflare, which is exact for
 * 7 days and rounds to the nearest 10 after.
 *
 * THE SPLIT THIS FILE NOW MAKES (final round, all nine `stats.js` dimensions migrated):
 *   - The BY-DAY headline (tiles, chart, table, trailing mean, period-over-period) reads
 *     `stats.js` for every CLOSED Eastern day in the selected range, and Cloudflare RUM for
 *     TODAY only (the nightly rollup captures yesterday, so today has no first-party row).
 *     Today is drawn HOLLOW and labelled partial — see `barChart`'s header for why a
 *     half-finished day must never look like a finished one.
 *   - NINE breakdown sections — top pages, countries, devices, browser, OS, how the page was
 *     reached, bots, and the internal/external referrer split (via `stats.referrerBreakdown`,
 *     never a client-side recomputation of the kind — see `hybridReferrer`'s header) — read
 *     the SAME split: closed days from `stats.js`, today folded in live from Cloudflare, each
 *     printing its own source note and its own literal span so a section cannot silently
 *     drift onto a different window than the one the picker shows.
 *   - "Country × referrer × day" reads the SAME split as the nine breakdowns above it since
 *     the coordinator follow-up: `stats.dayCountryReferrer` is a dedicated four-column GROUP
 *     BY (day, country, referrer host, referrer kind), the same shape `referrerBreakdown`
 *     already used for two of those columns — `stats.groupBy` itself stays single-dimension
 *     only, but this section never needed it to be anything else.
 *   - Web Vitals is Cloudflare-only, fixed to a trailing 7 days, and says so — `traffic_daily`
 *     stores no percentiles, so it can never become a trend (#764 Unit 2b, section E).
 *
 * ⚠ IF YOU ADD AN ANALYTICS ENGINE SECTION HERE, you are re-mixing two opposite sampling
 * conventions. Put it on the usage page (`usage.js`), whose header carries the
 * `sum(_sample_interval)` rule:
 *
 *   Analytics Engine   `count()` is the RAW stored rows, an UNDERCOUNT.
 *                      The true number is `sum(_sample_interval)`.   (-> usage.js)
 *   Web Analytics RUM  `count` is ALREADY sample-adjusted. DO NOT multiply it.
 *
 * The transport lives in `cfapi.js`; the first-party reader is `stats.js` — both carry the
 * detailed traps (Eastern-day arithmetic, the non-additive `usage_daily.sessions` column,
 * why every day string is strictly parsed). This file does not repeat them.
 *
 * ONE DELIBERATE EXCEPTION (#797): the rate-limiter throttle count near the top of the
 * page, below. It is a single control-plane total shown apart from every RUM/D1 number
 * here — never folded into a tile, chart or breakdown table next to one — so there is
 * nothing on screen a reader could misapply the wrong sampling rule to. It stays here
 * rather than on the usage page because it is a health signal for THIS page's own data
 * pipeline (lost events mean the numbers above it are undercounts), not a feature-usage
 * breakdown.
 */

import { html, PAGE_HEAD, nav, table, errBlock, dayLabel, etDay, etDayStartMs,
         windowStartMs, RUM_FULL_RES_DAYS, barChart, bucketDays, lineChart, lineLabelStride,
         section, esc, windowBar, WINDOW_DAYS, caveats } from './render.js';
import { gql, sql, ACCOUNT, SITE_TAG, DATASET } from './cfapi.js';
import { returningSection } from './returning.js';
import { feedbackSection } from './feedback.js';
import { referrerKind, RETAIN_DAYS } from './rollup.js';
import { parseDay, storeRange, dailyTotals, groupBy, referrerBreakdown, dayCountryReferrer,
         deepLinkLandings, deepLinkLandingsByDay, periodDelta, priorRange, dayRange, prevDay,
         nextDay, rollupHealth } from './stats.js';

// ---------------------------------------------------------------- RUM helpers
const num = (v) => (v == null || v === '' ? 0 : Number(v));

/* `dims` always carries `bot`, even when the caller did not ask for it — the dashboard's
 * closed-day figures (`stats.js`) are `bot = 0` for every traffic figure they return, with
 * one deliberate exemption for `groupBy('bot', …)` (see that function's header). The live
 * "today" half of every RUM query here used to carry NO bot filter at all, so a window
 * reaching today silently mixed bot-included live rows into bot-excluded closed-day totals
 * — the page's own Bots section says it is the ONLY section including bot traffic, which
 * was false for the live half of every other one.
 *
 * The exclusion happens HERE-side, on the RETURNED rows (`rumRows`' `excludeBots` option),
 * rather than as a GraphQL filter term. This file's own Web Vitals introspection note is
 * the only confirmed schema check this account has done, and it was for the quantile
 * fields, not a `bot:` filter clause on this dataset — writing an unconfirmed filter key
 * would be exactly the guess `stats.js`'s header warns against. Deduped so a caller that
 * already names `bot` itself (the dedicated Bots section) does not select it twice. */
function rumGroup(dims, order, limit, from, to) {
  const fullDims = /\bbot\b/.test(dims) ? dims : (dims ? dims + ' bot' : 'bot');
  return `{ viewer { accounts(filter: {accountTag: "${ACCOUNT}"}) {
    rumPageloadEventsAdaptiveGroups(limit: ${limit},
      filter: {datetime_geq: "${from}", datetime_leq: "${to}", siteTag: "${SITE_TAG}"},
      orderBy: [${order}]) {
      count
      avg { sampleInterval }
      sum { visits }
      dimensions { ${fullDims} }
    } } } }`;
}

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
function vitalsGroup(dims, order, limit, from, to, quantileField) {
  return `{ viewer { accounts(filter: {accountTag: "${ACCOUNT}"}) {
    rumWebVitalsEventsAdaptiveGroups(limit: ${limit},
      filter: {datetime_geq: "${from}", datetime_leq: "${to}", siteTag: "${SITE_TAG}"},
      orderBy: [${order}]) {
      count
      avg { sampleInterval }
      ${quantileField ? 'quantiles { ' + quantileField + ' }' : ''}
      dimensions { ${dims} }
    } } } }`;
}

// Returns {rows, coarse} — `coarse` is the largest sampleInterval seen, i.e. how rounded
// these numbers are. 1 means exact. `si` is the row's own interval as a NUMBER, needed here
// even though it is no longer rendered as a per-row column (#764 Unit 1 killed that) — the
// by-day view combines intervals across a bucket and reading "±10" back out of a display
// string would be reading a rendering as data.
// `opts.excludeBots` drops bot rows before summing — every call site sets it true except
// the dedicated Bots section, which needs the bot flag intact to split on. `rumGroup`
// always requests the `bot` dimension so there is something here to filter on.
function rumRows(group, map, key, opts) {
  let coarse = 0;
  const excludeBots = !!(opts && opts.excludeBots);
  const raw = group[key || 'rumPageloadEventsAdaptiveGroups'] || [];
  const filtered = excludeBots ? raw.filter((r) => !((r.dimensions || {}).bot)) : raw;
  const rows = filtered.map((r) => {
    const si = num((r.avg || {}).sampleInterval) || 1;
    if (si > coarse) coarse = si;
    return Object.assign(map(r.dimensions || {}), {
      pageloads: num(r.count),
      visits: num((r.sum || {}).visits),
      si,
    });
  });
  return { rows, coarse: coarse || 1 };
}

// Same shape, for the Web Vitals dataset: a sample count and a p75, never a raw average —
// an average is dragged by the tail exactly where a Core Web Vital cares about the tail.
function vitalsRows(group, map, quantileField, key) {
  return (group[key || 'rumWebVitalsEventsAdaptiveGroups'] || []).map((r) => {
    const q = (r.quantiles || {})[quantileField];
    return Object.assign(map(r.dimensions || {}), {
      samples: num(r.count),
      p75: q == null ? null : Number(q),
    });
  });
}

/* D1 "LANDING VISITS", NOT "VISITS" (#764). A Web Analytics visit is attributed to the
 * page a session STARTED on, so an internal hop from the homepage into the control room
 * is a pageload with ZERO visits. Labelled "Visits", that produced a false reading the
 * owner acted on — "almost nobody enters the sim", which was really "almost nobody LANDS
 * on the shell". The column is the same number; the label now says what it counts. */
const RUM_COLS = [
  { key: 'pageloads', label: 'Pageloads', num: true },
  { key: 'visits', label: 'Landing visits', num: true },
];

/* RELEASE MARKERS ON THE BY-DAY CHART (#797 item 5 — the owner asked "why did traffic spike
 * on 2026-09-19?" and nothing on the page could answer it).
 *
 * SOURCED FROM THE DATA, NOT THE REPO. Every telemetry event carries the release in blob3
 * (worker/src/index.js's own column map), so `MIN(timestamp) GROUP BY blob3` is the moment
 * each release first reached a real user — it needs no coupling between this Worker and the
 * repo, it cannot go stale, and it marks when users actually GOT the release rather than when
 * it was tagged.
 *
 * PUBLIC CHANNEL ONLY (`blob2 = 'public'`), not merely `<> 'dev'` (the standing ruling this
 * page's other queries follow). This chart's traffic IS Cloudflare Web Analytics RUM for
 * reactordynamics.com — a preview build reaching the tester site
 * (develop.reactor-dynamics.pages.dev) is a different domain and contributes NONE of the
 * traffic being graphed here, so a preview marker would sit on the chart explaining nothing
 * about a spike in the series underneath it. Only a public release is a candidate cause of a
 * spike a reader can see on THIS chart, so only public releases are drawn.
 *
 * SPLIT FROM THE QUERY on purpose, same idiom as `renderThrottleLine` above: `markersByDay`
 * is a pure function of the SQL rows and the day range, testable with no fake transport. */
export function markersByDay(releaseRows, days) {
  const inWindow = new Set(days);
  const by = new Map();
  (releaseRows || []).forEach((r) => {
    const version = String((r && r.release) || '').trim();
    if (!version) return;
    const day = etDay(r.first_seen);
    if (!day || !inWindow.has(day)) return;
    if (!by.has(day)) by.set(day, []);
    by.get(day).push(version);
  });
  return by;
}

export async function fetchReleaseMarkers(apiToken) {
  return sql(apiToken, `SELECT blob3 AS release, min(timestamp) AS first_seen
     FROM ${DATASET} WHERE blob2 = 'public' AND blob3 <> '' GROUP BY release`);
}

/* ONE LINE PER VIEW, saying where the figures came from and how exact they are. Three forms:
 * the two Cloudflare ones (unchanged), and the new first-party one for the by-day headline,
 * which since #764 Unit 2b is genuinely produced (closed Eastern days come from
 * `traffic_daily`, which is exact for ever once a day is captured inside the window). */
function sourceNote(coarse) {
  return '<p class="muted">Source: ' + (coarse > 1
    ? '<b>Cloudflare coarse</b> — rounded to the nearest ' + coarse
    : '<b>Cloudflare exact</b> — 7 days or fewer') + '.</p>';
}

function sourceNoteFirstParty(anyCoarse, anyMissing) {
  return '<p class="muted">Source: <b>first-party exact</b> for every closed day'
    + (anyCoarse ? ' (a day marked <b>coarse</b> below was captured late and is Cloudflare-'
        + 'rounded, not first-party)' : '')
    + (anyMissing ? ', <b>no data captured</b> marks a day the nightly job never ran for'
        + ' (not the same as a real zero)' : '')
    + '; <b>today</b> is Cloudflare, live, and partial.</p>';
}

/* THREE GRAINS, THREE NAMES, PRINTED WHERE THE NUMBERS ARE. Every confusion this page has
 * caused was someone reading one grain's number as another's. */
const GLOSSARY = '<div class="muted" style="margin:0 0 16px">'
  + '<div><b>Landing visit</b> — the page a session started on</div>'
  + '<div><b>Pageload</b> — any load, including moving around inside the app</div>'
  + '<div><b>In-sim session</b> — the Usage/Sessions grain (sampled, a floor)</div></div>';

// `n` Eastern days before `day` — used to build both the default window and the preset
// buttons. Small `n` always (<=90 in this file), so a day-by-day walk costs nothing; it is
// the same walk `stats.dayRange` already does internally.
function stepBack(day, n) {
  let d = day;
  for (let i = 0; i < n; i++) d = prevDay(d);
  return d;
}

/* Resolve the requested window into an inclusive Eastern [from, to], or an error string.
 * Three sources, checked in order: an explicit ?from=&to= (the new, arbitrary picker), a
 * legacy ?days=N (translated so a bookmark from before this change keeps resolving instead
 * of 404ing or silently drawing the wrong span), or the default — the last 7 days.
 *
 * NEITHER an <input type="date"> NOR a `days` query param is trusted as typed: both go
 * through `stats.parseDay` / a numeric clamp before touching anything, because the result
 * becomes half of a SQL range one call later. */
function resolveWindow(url, today) {
  const qFrom = url.searchParams.get('from');
  const qTo = url.searchParams.get('to');
  const qDays = url.searchParams.get('days');
  let from, to;
  if (qFrom != null || qTo != null) {
    from = parseDay(qFrom);
    /* NO `to` MEANS "THROUGH TODAY" (owner, 2026-12-16: "the date range it shows is fixed and
     * doesn't shift with time"). A From/To pick ending today, and the All preset, used to write
     * `to=<that day>` into the address, so the window froze there and every later day was
     * missing from a reload or a restored tab. The picker now drops `to` when it is today. */
    to = (qTo == null || qTo === '') ? today : parseDay(qTo);
    if (!from || !to) return { error: 'from/to must both be dates in the form YYYY-MM-DD.' };
    if (from > to) return { error: 'the range ends (' + to + ') before it begins (' + from + ').' };
  } else if (qDays != null) {
    const n = Math.max(1, Math.min(90, Math.floor(Number(qDays)) || 7));
    to = today;
    from = stepBack(to, n - 1);
  } else {
    to = today;
    from = stepBack(to, 6);
  }
  // Nobody can select the future; a `to` past today is silently pulled back rather than
  // rejected, since it usually means "today" landed here from a clock a few minutes fast.
  if (to > today) to = today;
  try { dayRange(from, to); }         // throws on an absurd span; the reversed case is caught above
  catch (e) { return { error: e.message }; }
  return { from, to };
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
 *
 * A token that matches NEITHER list warns, by default: a note this classifier has never
 * seen is exactly the silent-failure shape #797 exists to catch, and a health line that
 * stays quiet on an unrecognised note would be that bug recurring one layer up. */
const QUIET_NOTE = /^(coarse:\d+|own-columns-absent|own-predating:\d+|own:\d+)$/;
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
export async function analyticsPage(env, url) {
  const apiToken = env.CF_ANALYTICS_TOKEN;
  const db = env.STATS;
  const nowMs = Date.now();
  const today = etDay(nowMs);

  const head = '<!doctype html><html><head>' + PAGE_HEAD
    + '<title>Analytics — Reactor Dynamics</title></head><body>'
    /* A TAB LEFT OPEN OR RESTORED ON A LATER DAY REDRAWS (owner, 2026-12-16): a phone or browser
     * can show this page as it was last drawn, days later, without asking the server. When it
     * comes back into view on a later Eastern day than it was drawn on, and the address does
     * not pin an end date, it reloads. The browser compares its clock ONLY WITH ITSELF (`n0`,
     * the Eastern date when the script first ran): against the server's render day, a clock a
     * minute fast reloaded on every load around midnight, forever on a wrongly-set device
     * (critic, 2026-12-16). `pageshow` also re-enables To, which a submit disabled, in case
     * the page comes back from the back/forward cache. */
    + '<script>(function(){function e(){try{return new Date().toLocaleDateString("en-CA",{timeZone:"America/New_York"});}catch(x){return null;}}'
    + 'var n0=e();function c(){var t=document.querySelector(\'input[name="to"]\');if(t)t.disabled=false;'
    + 'if(document.visibilityState!=="visible"||!n0)return;if(/[?&]to=\\d/.test(location.search))return;'
    + 'var n=e();if(n&&n>n0)location.reload();}document.addEventListener("visibilitychange",c);window.addEventListener("pageshow",c);})();</script>'
    // the window the nav carries to Usage/Sessions: the days asked for, or the 7-day default
    + nav('analytics', ['from', 'to', 'days'].some((k) => url.searchParams.get(k)) ? url : 7);

  if (!db) {
    return html(head + '<h1>Analytics</h1>'
      + '<p class="warn">No <span class="mono">STATS</span> D1 binding is configured on this '
      + 'Worker, so the first-party daily store cannot be read. The nightly rollup writes it; '
      + 'nothing here can show more than a live Cloudflare snapshot of today without it.</p>'
      + '</body></html>');
  }
  if (!apiToken) {
    // The nightly rollup uses this SAME secret, so its own runs are worth showing here too
    // — a missing token today is very likely why recent `rollup_runs` rows say so as well.
    const pipelineLineNoToken = renderPipelineHealthLine(await rollupHealth(db), nowMs);
    return html(head
      + '<h1>Analytics</h1>'
      + pipelineLineNoToken
      + '<p class="warn">No <span class="mono">CF_ANALYTICS_TOKEN</span> secret is set on this Worker, '
      + 'so today’s live figures and Web Vitals cannot be read (closed-day history would still '
      + 'come from the first-party store).</p>'
      + '<pre>cd worker\nwrangler secret put CF_ANALYTICS_TOKEN   # Account Analytics / Read\nwrangler deploy</pre>'
      + '</body></html>');
  }

  const w = resolveWindow(url, today);
  /* A STORE FAILURE DEGRADES, IT DOES NOT REPLACE THE PAGE (review 2026-12-15): a throw from the
   * first-party store used to take the whole Analytics view down (locally, a stack trace). Each
   * read falls back to "nothing recorded" and the failure is named once at the top in the same
   * error block section() draws; the live and Cloudflare-only parts still render. */
  const storeErrs = [];
  const safeStore = async (what, fn, fallback) => {
    try { return await fn(); }
    catch (e) { storeErrs.push(what + ': ' + String((e && e.message) || e).slice(0, 200)); return fallback; }
  };
  const sr = await safeStore('history range', () => storeRange(db), null);   // { first, last } | null — clamps the picker
  const pipelineLine = renderPipelineHealthLine(await safeStore('rollup health', () => rollupHealth(db), []), nowMs);

  const pickerMin = sr ? sr.first : null;
  /* "ALL" (owner request, 2026-09-20) opens on the first day the store has, reusing
   * `storeRange`'s own `first` rather than re-querying. Clamped to the retention window so
   * a store someday older than the 800-day span `stats.dayRange` accepts could never hand
   * the picker a window the page then rejects — today's first recorded day (2026-08-25) is
   * nowhere near that ceiling, but the clamp is what keeps that true rather than assuming
   * it forever. */
  const allFloor = sr ? stepBack(today, RETAIN_DAYS - 1) : null;
  const allFrom = sr ? (sr.first < allFloor ? allFloor : sr.first) : null;
  const picker = (fromV, toV) => '<form method="get" style="margin:0 0 8px"'
    + ' onsubmit="var t=this.elements.to;if(t&amp;&amp;t.value===t.max)t.disabled=true">'
    + '<input type="hidden" name="view" value="analytics">'
    + '<label>From <input type="date" name="from" value="' + esc(fromV) + '"'
      + (pickerMin ? ' min="' + esc(pickerMin) + '"' : '') + ' max="' + esc(today) + '"></label> '
    + '<label>To <input type="date" name="to" value="' + esc(toV) + '"'
      + (pickerMin ? ' min="' + esc(pickerMin) + '"' : '') + ' max="' + esc(today) + '"></label> '
    + '<button type="submit">Go</button> '
    + '</form>'
    /* THE SHARED WINDOW CONTROL (review 2026-12-15) — render.js windowBar, the same 7/14/30/90
     * anchors Usage and Sessions draw (anchors for the `a.pbtn` reason), plus this page's All,
     * which reaches back through the first-party store. */
    + windowBar('analytics', presetDays(fromV, toV), { allHref: sr ? '?view=analytics&amp;from=' + allFrom
        : null, allOn: !!sr && fromV === allFrom && toV === today })
    + '<p class="muted">' + (sr
      ? 'Recorded history begins <b>' + esc(sr.first) + '</b>.'
      : 'No first-party history recorded yet — every figure below is Cloudflare-only.') + '</p>';

  // The preset a window IS, if any (it ends today and spans 7/14/30/90 days) — for the bar and the nav.
  const presetDays = (f, t) => (t === today ? WINDOW_DAYS.find((n) => stepBack(today, n - 1) === f) || null : null);
  if (w.error) {
    return html(head + '<h1>Analytics</h1>' + picker(today, today) + pipelineLine
      + errBlock(w.error) + '</body></html>');
  }

  let { from, to } = w;
  if (url.searchParams.get('days') === 'all' && allFrom) from = allFrom;
  // The WHOLE selection predates recorded history: clamping `from` alone here would leave
  // `from > to`, which every day-arithmetic call downstream treats as a reversed range and
  // throws on — and even if it did not throw, showing a window that opens AFTER it closes
  // is worse than saying plainly there is nothing to show yet.
  if (sr && to < sr.first) {
    return html(head + '<h1>Analytics</h1>' + picker(from, to) + pipelineLine
      + '<p class="warn">The selected range (' + esc(from) + ' to ' + esc(to) + ') ends '
      + 'before the recorded history begins (' + esc(sr.first) + ') — there is nothing to '
      + 'show yet.</p>' + '</body></html>');
  }
  let clampNote = '';
  if (sr && from < sr.first) {
    clampNote = '<p class="warn">The picked start (' + esc(from) + ') is before the recorded '
      + 'history begins (' + esc(sr.first) + '); the window opens there instead — an earlier '
      + 'start would return zero rows, which reads as zero traffic rather than as no data.</p>';
    from = sr.first;
  }

  const includesToday = to === today;
  const closedTo = includesToday ? prevDay(today) : to;
  const closedRows = from <= closedTo ? await safeStore('daily totals', () => dailyTotals(db, from, closedTo), []) : [];
  const closedByDay = new Map(closedRows.map((r) => [r.day, r]));
  // DEEP-LINK LANDINGS, PER DAY (owner, 2026-09-20: "show that per day and plot it") — same
  // closed/live split as everything else on this page, merged into the SAME by-day rows
  // below rather than a parallel array, so the chart and table read one source of truth.
  const closedDeepLink = from <= closedTo ? await safeStore('deep-link landings', () => deepLinkLandingsByDay(db, from, closedTo), []) : [];
  const closedDeepLinkByDay = new Map(closedDeepLink.map((r) => [r.day, r]));

  const priorR = priorRange(from, to);
  const prevDays = await safeStore('prior period', () => dailyTotals(db, priorR.from, priorR.to), []);   // same length as [from,to]

  // ---- today, live (only when the window reaches it) ------------------------------------
  let liveToday = { pageloads: 0, visits: 0, coarse: false, deepLink: 0, si: 1 };
  let liveErr = null;
  if (includesToday) {
    try {
      const todayFrom = new Date(etDayStartMs(today)).toISOString();
      const todayTo = new Date(nowMs).toISOString();
      /* THE LIMIT IS SIZED OFF THE ACTUAL GROUPING, WHICH IS NOT THE DIMENSION ASKED FOR.
       * `rumGroup` appends `bot` unconditionally, so this groups hour x bot, not hour. The
       * count: the window is [Eastern midnight, now], at most ONE Eastern day; the longest
       * Eastern day is 25 hours (fall-back); an Eastern midnight is always on an exact UTC
       * hour boundary, so that span touches at most 25 `datetimeHour` buckets; `bot` takes
       * two values. 25 x 2 = 50, exact, no slack needed.
       *
       * It was 26 (24 hours + the 25th + one spare), sized for the dimension asked for
       * rather than the one grouped on. Ordered `datetimeHour_ASC`, so once bots touched
       * ~13 hours of the day the limit fell inside the window and the EVENING was dropped
       * — silently, and UNDER-counting today. Nothing errors when a limit truncates. */
      const g = rumRows(await gql(apiToken, rumGroup('datetimeHour', 'datetimeHour_ASC', 50,
        todayFrom, todayTo)), (d) => ({}), undefined, { excludeBots: true });
      // Same query shape `hybridDeepLink` uses for its own live slice below — same two
      // conditions (not `/`, referrer `direct`), just summed here rather than kept by path.
      const dl = rumRows(await gql(apiToken, rumGroup('requestPath refererHost requestHost',
        'count_DESC', 1000, todayFrom, todayTo)),
        (d) => ({ path: d.requestPath || '', referrerKind: referrerKind(d.refererHost || '', d.requestHost) }),
        undefined, { excludeBots: true });
      liveToday = {
        pageloads: g.rows.reduce((s, r) => s + r.pageloads, 0),
        visits: g.rows.reduce((s, r) => s + r.visits, 0),
        coarse: g.coarse > 1,
        // `g.coarse` IS the largest sample interval seen today, not just a boolean (see
        // `rumRows`'s own header) — the interval the by-day chart and table actually got (#797).
        si: g.coarse,
        deepLink: dl.rows.filter((r) => r.path !== '/' && r.referrerKind === 'direct')
          .reduce((s, r) => s + r.visits, 0),
      };
    } catch (e) { liveErr = e.message; }
  }

  // ---- the display rows: one per Eastern day in [from, to], today live and hollow -------
  const allDays = dayRange(from, to);
  const rows = allDays.map((day, i) => {
    const ghostSrc = prevDays[i];
    const ghost = (ghostSrc && !ghostSrc.missing && !ghostSrc.coarse) ? ghostSrc.visits : null;
    if (day === today) {
      return { day, pageloads: liveToday.pageloads, visits: liveToday.visits,
               coarse: liveToday.coarse, missing: false, partial: true, ghost,
               deepLink: liveToday.deepLink, si: liveToday.si || 1 };
    }
    const c = closedByDay.get(day) || { pageloads: 0, visits: 0, coarse: false, missing: true, si: 1 };
    const dl = closedDeepLinkByDay.get(day) || { deepLink: 0, coarse: false, missing: true, si: 1 };
    // The worst of the two sources feeding this day (#797) — the day-level counts and the
    // deep-link counts are two separate GROUP BYs and either can be the one that was coarse.
    return { day, pageloads: c.pageloads, visits: c.visits, coarse: c.coarse || dl.coarse,
             missing: c.missing || dl.missing, partial: false, ghost, deepLink: dl.deepLink,
             si: Math.max(c.si || 1, dl.si || 1) };
  });

  const curTotalVisits = rows.reduce((s, r) => s + r.visits, 0);
  const curTotalPageloads = rows.reduce((s, r) => s + r.pageloads, 0);
  /* LIKE WITH LIKE (dashboard review 2026-12-15): the comparison runs over CLOSED days only. With
   * today in the window it compared a partial day against whole prior days — 12-12..12-15 read
   * "down 73.6 %" with 14 visits so far today. Today stays on the chart and in the tiles; the
   * percentage is the closed days against the same number of days before them, and says so. */
  const cmpRows = rows.filter((r) => !r.partial);
  let delta, cmpR = null;
  if (!cmpRows.length) {
    delta = { ok: false, reason: 'the window is today alone, which is still partial' };
  } else {
    cmpR = priorRange(cmpRows[0].day, cmpRows[cmpRows.length - 1].day);
    const cmpPrev = includesToday ? await safeStore('prior period', () => dailyTotals(db, cmpR.from, cmpR.to), []) : prevDays;
    delta = periodDelta(cmpRows.reduce((s, r) => s + r.visits, 0), cmpPrev, cmpRows,
      { storeFirst: sr && sr.first, metric: 'visits' });
  }

  const anyCoarse = rows.some((r) => r.coarse);
  const anyMissing = rows.some((r) => r.missing);

  const tiles = '<div class="tiles">'
    + '<div class="tile"><div class="v">' + curTotalPageloads + '</div><div class="k">Pageloads</div></div>'
    + '<div class="tile"><div class="v">' + curTotalVisits + '</div><div class="k">Landing visits</div></div>'
    + '<div class="tile"><div class="v">' + allDays.length + '</div><div class="k">Days</div></div>'
    + '</div>';

  /* RATE-LIMITER THROTTLE COUNT (#797), last 24h. Zero is the expected value: the limiter
   * refusing anything at all means site/telemetry.js discarded that batch for good
   * (flush() never inspects the response — see worker/src/index.js recordThrottle), so
   * the line is OMITTED entirely at zero rather than printing a reassuring "0", and
   * carries `.warn` (render.js) when it is not — a "look at this" line, not a tile.
   *
   * blob1 = 'rate_limited' always exists once any row has ever been written with that
   * indexes[0]/blobs[0] — unlike the walkthrough columns in usage.js this needs no
   * COLUMNS_SINCE probe, because nothing here names a double or blob that could be
   * absent from every row: an empty result set is a real zero, not a schema-typing 422.
   *
   * SPLIT FROM THE QUERY ON PURPOSE (`renderThrottleLine` below): a pure function of the
   * rows is what test/run_telemetry.js executes to prove the zero-is-omitted / non-zero-
   * is-`.warn` behaviour without also having to stand up a fake D1 store and a fake RUM
   * feed just to reach this one line. */
  let throttleLine = '';
  try {
    const tRows = await sql(apiToken, `SELECT blob5 AS route, sum(_sample_interval) AS n
       FROM ${DATASET} WHERE blob1 = 'rate_limited' AND timestamp > NOW() - INTERVAL '1' DAY
       GROUP BY route`);
    throttleLine = renderThrottleLine(tRows);
  } catch (e) {
    // Best-effort, but never SILENT (review 2026-12-15): a failed probe reads as "nothing throttled".
    throttleLine = '<p class="err">The rate-limit check failed, so throttled telemetry (if any) is not shown: '
      + '<span class="mono">' + esc(String((e && e.message) || e).slice(0, 200)) + '</span></p>';
  }

  /* RETURNING PLAYERS (owner, 2026-12-15: "Add the returning players to the analytics"),
   * session_start's device-local pair, simulator sessions only — returning.js. */
  const returningHtml = await section('Returning players', () => returningSection(apiToken, from, to));
  /* FEEDBACK (owner, 2026-12-15: "Has anybody actually clicked on the feedback button and seen that
   * screen?") — the form's funnel and the reports received — feedback.js. */
  const feedbackHtml = await section('Feedback', async () => '<a id="feedback"></a>' + await feedbackSection(apiToken, env, from, to));

  const cmpN = cmpRows.length, todayOut = includesToday ? ', today left out because it is partial' : '';
  const deltaLine = '<p>' + (delta.ok
    ? (delta.direction === 'flat'
        ? 'Flat: the ' + cmpN + ' closed day(s) versus the ' + cmpN + ' before them' + todayOut
        : '<b>' + delta.direction + ' ' + Math.abs(delta.pct) + '%</b>: the ' + cmpN
          + ' closed day(s) against the ' + cmpN + ' before them (' + esc(cmpR.from) + ' to '
          + esc(cmpR.to) + ', ' + delta.prevTotal + ' landing visits then vs ' + delta.curTotal
          + ' now' + todayOut + ')')
    : '<span class="muted">No comparable prior period — ' + esc(delta.reason) + '.</span>')
    + '</p>';

  /* CHART SHAPE (2026-09-20, owner: "for the 30 day and all can you make them a line graph
   * and show data from every day not the weekly average"). 14 days or fewer draws the
   * unchanged bar chart; anything longer draws `lineChart` — one point per day, no
   * bucketing at any length — instead of folding into weekly/monthly bars. `rows.length`,
   * not the picked `days`/`from`/`to`, decides: it is the actual number of days on screen,
   * which is what a hand-picked range or a store-clamped window can shorten without the
   * caller's own day count changing.
   *
   * TWO MORE CHANGES TO THE SAME CHART (2026-09-20, owner: "The new landing visits going
   * other than the home page. Can you show that per day and plot it on the main plot? Get
   * rid of the weekly average on that plot."): a third series, deep-link landings per day
   * (`closedDeepLinkByDay`/`liveToday.deepLink` above, `r.deepLink` on every row) — and the
   * 7-day trailing mean is GONE, in both the chart and the by-day table. The ghost
   * (prior-period) line is untouched; it is a different thing, not asked to go. */
  const isLongWindow = rows.length > 14;
  /* `labelC` is the SHORT form on purpose. These are direct labels drawn in the chart's
   * right-hand gutter (PADR = 96 px in render.js) and 'Deep-link landings' does not fit:
   * it rendered CLIPPED as "Deep-link landing:" in both the bar and line charts. Found by
   * screenshotting, invisible to every markup assertion -- the SVG was perfectly valid with
   * the text running past the viewport. The legend and the day table both carry the full
   * name, as do the SVG tooltips, which have no width limit and keep the FULL label --
   * only the gutter text is shortened. A geometry check bounds every direct label
   * against PADR so the next long one cannot clip silently. */
  /* RELEASE MARKERS (#797 item 5) — best-effort, same convention as the throttle line just
   * above: a failed probe must not take the whole page down, it just means no markers draw
   * this render. `releaseAt` is positional against `rows`, which `bucketDays` preserves 1:1
   * (one bar per day, always, since the 2026-09-20 rewrite — see its own header), so the same
   * array indexes correctly into either chart's row shape. */
  let releaseAt = rows.map(() => null), releaseErr = '';
  try {
    const releaseRows = await fetchReleaseMarkers(apiToken);
    const releasesByDay = markersByDay(releaseRows, allDays);
    releaseAt = rows.map((r) => releasesByDay.get(r.day) || null);
  } catch (e) {
    // Best-effort, but said (review 2026-12-15): no markers must not read as "no releases".
    releaseErr = '<p class="err">Release markers could not be read, so none are drawn: <span class="mono">'
      + esc(String((e && e.message) || e).slice(0, 200)) + '</span></p>';
  }
  const anyRelease = releaseAt.some((a) => a && a.length);

  const chartOpts = { labelA: 'Pageloads', labelB: 'Landing visits',
    labelC: 'Deep-link landings', labelCShort: 'Deep-link',
                       labelGhost: 'prior period', releaseAt };
  const chart = isLongWindow ? lineChart(rows, chartOpts) : barChart(bucketDays(rows).rows, { ...chartOpts, bucket: 'day' });
  // THE WORST INTERVAL IN THE WINDOW (#797), same convention `countryReferrerDayNote` below
  // uses — a legend describing every faded point/bar in the chart must not understate the
  // roundest one shown. Falls back to 10 (Cloudflare's tier at the time of writing) only when
  // nothing coarse is actually in view, i.e. the number is never read against a real point.
  const worstSi = rows.reduce((m, r) => Math.max(m, r.coarse ? (r.si || 1) : 1), 1);
  // A GOLD DASHED RULE, PUBLIC RELEASES ONLY — see `markersByDay`'s header for why preview
  // is excluded. Only mentioned when at least one actually drew (`anyRelease`), same rule
  // the throttle line above follows for its own line: a clause describing a mark that is
  // not on screen this render would be explaining something the reader cannot see.
  const releaseNote = anyRelease
    ? ' · <span style="color:#e0c451">┆</span> version label = a release reaching real users'
      + ' that day (preview/dev builds excluded)' : '';
  const legend = !chart ? '' : isLongWindow
    ? '<p class="muted">Hollow point = today, live and partial · faded point = Cloudflare-'
      + 'coarse (±' + (worstSi > 1 ? worstSi : 10) + ') · a break in the line, marked with a '
      + 'dashed tick at the baseline = no data captured that day (never drawn as a drop to '
      + 'zero) · dashed muted line = the prior, equal-length period · dates are labelled '
      + 'every ' + lineLabelStride(rows.length) + ' day(s)' + releaseNote + '.</p>'
    : '<p class="muted">Hollow bar = today, live and partial · faded bar = Cloudflare-coarse '
      + '(±' + (worstSi > 1 ? worstSi : 10) + ') · dashed tick at the baseline = no data '
      + 'captured that day · dashed muted line = the prior, equal-length period' + releaseNote + '.</p>';

  const dayTable = table(rows.map((r) => ({
    dateLabel: dayLabel(r.day, r.partial ? r.day : null),
    pageloads: r.pageloads,
    visits: r.visits,
    deepLink: r.deepLink,
    // The interval it actually got (#797), plain "coarse" when no numeric interval was
    // carried for this day (the `rollup_runs` flag alone, no row to measure it from).
    status: r.missing ? 'no data captured' : r.coarse ? (r.si > 1 ? 'coarse (±' + r.si + ')' : 'coarse') : r.partial ? 'today, live' : '',
  })), [{ key: 'dateLabel', label: 'Date (ET)' }, ...RUM_COLS,
        { key: 'deepLink', label: 'Deep-link landings', num: true },
        { key: 'status', label: 'Note' }]);

  /* ---- the breakdown sections, MIGRATED (coordinator follow-up, item 1): closed days from
   * the first-party store, today folded in live — the SAME split as the by-day headline
   * above, and deliberately reusing `from`/`closedTo`/`today` rather than re-deriving them,
   * so a section cannot quietly drift onto a different window from the one the picker shows
   * (coordinator's item 2). `stats.groupBy` supports exactly seven dimensions; five map
   * straight onto a section (path/country/device/browser/os) and two more (referrer_host,
   * referrer_kind) combine into the two referrer views. Three sections below have NO first-
   * party equivalent — `nav_type` and `bot` are stored in `traffic_daily` but are not in
   * `stats.js`'s exposed `DIMENSIONS` allowlist, and the three-way country/referrer/day cut
   * has no single-dimension `groupBy` at all — so they stay on Cloudflare, each saying so
   * itself rather than inheriting a page-level claim.
   *
   * Before this, a 30-day pick drew an EXACT chart directly above tables still rounded to
   * the nearest 10 (Cloudflare's coarse tier past 7 days) — the two halves disagreed and
   * nothing on screen said why. */
  const todayFromIso = new Date(etDayStartMs(today)).toISOString();
  const todayToIso = new Date(nowMs).toISOString();

  /* One D1 dimension (`stats.groupBy`), merged with today's live Cloudflare slice for the
   * matching RUM field. Per-KEY coarseness survives the merge unchanged — `stats.groupBy`'s
   * own definition: a key whose only appearance in the window is a rounded day is a rounded
   * ROW, not a rounded table, so one noisy country does not paint the whole section coarse. */
  async function hybridBreakdown(dim, cfDims, cfKey, limit) {
    const closed = from <= closedTo ? await groupBy(db, dim, from, closedTo, Math.max(limit, 200)) : [];
    const by = new Map(closed.map((r) => [r.key, { key: r.key, pageloads: r.pageloads, visits: r.visits, coarse: r.coarse, si: r.si || 1 }]));
    if (includesToday) {
      // `dim !== 'bot'` is the exemption: grouping by bot status and excluding bots would
      // return exactly one row, always Human.
      const g = rumRows(await gql(apiToken, rumGroup(cfDims, 'count_DESC', Math.max(limit, 200), todayFromIso, todayToIso)),
        (d) => ({ key: cfKey(d) }), undefined, { excludeBots: dim !== 'bot' });
      // "Today" sits inside Cloudflare's 7-day full-resolution edge in practice, but that is
      // measured elsewhere, never assumed here — a coarse live slice still marks its rows.
      // The per-row sample interval, not the batch-wide `g.coarse`, decides which MERGED
      // key gets marked — a rounded row must not taint every other row in the same batch.
      g.rows.forEach((r) => {
        const cur = by.get(r.key) || { key: r.key, pageloads: 0, visits: 0, coarse: false, si: 1 };
        cur.pageloads += r.pageloads; cur.visits += r.visits;
        if (r.si > 1) cur.coarse = true;
        // The interval it actually got, not the literal "10" the note used to hard-code
        // (#797) — carried the same way `dayCountryReferrer`'s merge does.
        cur.si = Math.max(cur.si || 1, r.si || 1);
        by.set(r.key, cur);
      });
    }
    const rows = [...by.values()].sort((a, b2) => b2.pageloads - a.pageloads).slice(0, limit);
    return { rows, anyCoarse: rows.some((r) => r.coarse) };
  }

  /* DEEP-LINK LANDINGS — a returning-visitor PROXY that needs no identifier at all
   * (cross-visit tracking was considered and declined, 2026-09-20: nothing persistent is
   * stored on a visitor's device, and privacy.html's promise that two visits cannot be
   * linked stands). A landing visit whose landing page is NOT the homepage `/` AND whose
   * referrer is NONE AT ALL (`direct`) — NARROWED 2026-09-20 (#795 follow-up): a non-home
   * landing referred by a search engine is DISCOVERY, not a return, so it is excluded by
   * the same rule that includes the bookmark/typed-URL case. See `stats.deepLinkLandings`'s
   * header for the measured example (`/about`, `/download` were external; only `/ui/shell`
   * was direct) and why `internal` needs no separate exclusion.
   *
   * Same hybrid split as `hybridBreakdown` above: closed days from `stats.deepLinkLandings`
   * (a dedicated two-column reader — `groupBy` is single-dimension only and cannot express
   * "path AND referrer_kind"), today folded in live from Cloudflare. Keyed on path AND kind
   * together, not path alone, so the live merge can tell a direct `/ui/shell` landing from
   * an external one the same way the closed store already does. */
  async function hybridDeepLink() {
    const closed = from <= closedTo ? await deepLinkLandings(db, from, closedTo, 1000) : { total: 0, deepLink: 0, coarse: false, byPath: [] };
    const keyOf = (p, k) => p + '\u0000' + k;
    const by = new Map(closed.byPath.map((r) => [keyOf(r.path, r.referrerKind),
      { path: r.path, referrerKind: r.referrerKind, pageloads: r.pageloads, visits: r.visits, coarse: r.coarse, si: r.si || 1 }]));
    if (includesToday) {
      const g = rumRows(await gql(apiToken,
        rumGroup('requestPath refererHost requestHost', 'count_DESC', 1000, todayFromIso, todayToIso)),
        (d) => ({ path: d.requestPath || '', referrerKind: referrerKind(d.refererHost || '', d.requestHost) }),
        undefined, { excludeBots: true });
      g.rows.forEach((r) => {
        const k = keyOf(r.path, r.referrerKind);
        const cur = by.get(k) || { path: r.path, referrerKind: r.referrerKind, pageloads: 0, visits: 0, coarse: false, si: 1 };
        cur.pageloads += r.pageloads; cur.visits += r.visits;
        // Per-row sample interval, not the batch-wide flag — the same rule every other
        // hybrid* merge in this file follows, so one rounded key cannot taint another.
        if (r.si > 1) cur.coarse = true;
        // The interval it actually got (#797) — same carry as `hybridBreakdown` above.
        cur.si = Math.max(cur.si || 1, r.si || 1);
        by.set(k, cur);
      });
    }
    const rows = [...by.values()].sort((a, b2) => b2.visits - a.visits);
    const total = rows.reduce((s, r) => s + r.visits, 0);
    // THE TWO CONDITIONS THE METRIC IS: not the homepage, AND no referrer at all — an
    // externally-referred subpage landing is search discovery, the opposite of a return.
    const deepRows = rows.filter((r) => r.path !== '/' && r.referrerKind === 'direct');
    const deepLink = deepRows.reduce((s, r) => s + r.visits, 0);
    return { rows, deepRows, total, deepLink, anyCoarse: rows.some((r) => r.coarse) };
  }

  /* THE SPAN, PRINTED LITERALLY, on every migrated section — the coordinator's item 2. If a
   * future edit makes one section derive its own window instead of reusing `from`/`closedTo`,
   * the mismatch is readable on the page, not just theoretically possible. */
  /* ONE SPAN, PRINTED ONCE (review 2026-12-15: twelve repeated "Source: first-party exact…" lines).
   * The span every migrated section reads is printed in the Traffic breakdown heading, built from
   * the SAME `from`/`closedTo` the sections use (#764 item 2's drift guard, now in one place). A
   * section prints a line of its own only when it has something to warn about. */
  function hybridSourceNote(anyCoarse) {
    return anyCoarse ? '<p class="muted">A row marked <b>coarse</b> below was captured late and is Cloudflare-rounded.</p>' : '';
  }
  const breakdownSpan = 'first-party exact (' + esc(from) + ' to ' + esc(closedTo) + ')'
    + (includesToday ? ', plus today (' + esc(today) + ') live from Cloudflare' : '');
  function breakdownTable(rows, keyLabel, emptyLabel) {
    return table(rows.map((r) => ({
      key: r.key === '' || r.key == null ? (emptyLabel || '(unknown)') : r.key,
      pageloads: r.pageloads, visits: r.visits,
      // The interval it actually got (#797), not a hard-coded 10 — `r.si` is only meaningful
      // when `coarse` is true; a row marked coarse with no numeric interval behind it (the
      // `rollup_runs` flag alone, nothing in `traffic_daily` to measure) prints plain "coarse"
      // rather than inventing a figure it was never handed.
      note: r.coarse ? (r.si > 1 ? 'coarse (±' + r.si + ')' : 'coarse') : '',
    })), [{ key: 'key', label: keyLabel }, ...RUM_COLS, { key: 'note', label: 'Note' }]);
  }

  const migrated = await Promise.all([
    section('Top pages', async () => {
      const h = await hybridBreakdown('path', 'requestPath', (d) => d.requestPath || '', 15);
      return hybridSourceNote(h.anyCoarse) + breakdownTable(h.rows, 'Path');
    }),
    /* DEEP-LINK LANDINGS (owner, 2026-09-20): "does anyone come back?", answered without
     * storing or reading any visitor identifier — see `hybridDeepLink` above and
     * `stats.deepLinkLandings`'s own header for why this needs none. */
    section('Deep-link landings', async () => {
      const h = await hybridDeepLink();
      const share = h.total > 0 ? Math.round((h.deepLink / h.total) * 1000) / 10 : null;
      const deepRows = h.deepRows.map((r) => ({ key: r.path, pageloads: r.pageloads, visits: r.visits, coarse: r.coarse, si: r.si }));
      return hybridSourceNote(h.anyCoarse)
        + '<p class="muted">A <b>deep-link landing</b> is a landing visit whose landing page '
        + 'is not the homepage <span class="mono">/</span> AND has NO REFERRER at all — a '
        + 'session that started at, say, <span class="mono">/ui/shell</span> with nothing '
        + 'sending it there did not discover the site through a link, which in practice '
        + 'means a bookmark or a remembered URL. A non-home page reached FROM somewhere '
        + '(a search engine, another site) is excluded on purpose: that is discovery, the '
        + 'opposite of a return, not the thing this counts. No visitor identifier is stored '
        + 'or read for this. (The simulator separately reports whether a device had visited before, '
        + 'from two device-local timestamps it never sends (#816): that is the '
        + '<span class="mono">returning</span> flag on session_start, counted under Returning players above.)</p>'
        + '<p class="warn">This is a FLOOR on returning visitors, not a count of them — a '
        + 'returning visitor who lands on the homepage first is invisible to it, and a '
        + 'first-time visitor sent a bare deep link (no referrer) by a friend is counted '
        + 'wrongly as one. Read it as a lower bound, never as "this many people came back".</p>'
        + '<p><b>' + h.deepLink + ' of ' + h.total + ' landing visits</b> ('
        + (share == null ? 'no landing visits in this window' : share + '%')
        + ') landed somewhere other than the homepage with no referrer.</p>'
        + (deepRows.length ? breakdownTable(deepRows, 'Path')
            : '<p class="muted">No deep-link landings in this window.</p>');
    }),
    section('Countries', async () => {
      const h = await hybridBreakdown('country', 'countryName', (d) => d.countryName || '', 15);
      return hybridSourceNote(h.anyCoarse) + breakdownTable(h.rows, 'Country');
    }),
    section('Devices', async () => {
      const h = await hybridBreakdown('device', 'deviceType', (d) => d.deviceType || '', 10);
      return hybridSourceNote(h.anyCoarse) + breakdownTable(h.rows, 'Device');
    }),
    section('Browser', async () => {
      const h = await hybridBreakdown('browser', 'userAgentBrowser', (d) => d.userAgentBrowser || '', 10);
      return hybridSourceNote(h.anyCoarse) + breakdownTable(h.rows, 'Browser');
    }),
    section('Operating system', async () => {
      const h = await hybridBreakdown('os', 'userAgentOS', (d) => d.userAgentOS || '', 10);
      return hybridSourceNote(h.anyCoarse) + breakdownTable(h.rows, 'OS');
    }),
    // `nav_type` and `bot` were added to `stats.js`'s allowlist in the follow-up round —
    // the last two sections that had no first-party equivalent, now migrated too.
    section('How the page was reached', async () => {
      const h = await hybridBreakdown('nav_type', 'navigationType', (d) => d.navigationType || '', 10);
      return hybridSourceNote(h.anyCoarse) + breakdownTable(h.rows, 'Navigation');
    }),
    /* BOTS — the one section on the page that INCLUDES bot traffic. `stats.groupBy('bot', …)`
     * cannot filter bots out and group by that same column (it would return exactly one
     * row), so it does neither — every OTHER section here is bots-excluded and this one is
     * not, and its totals are not comparable with any other section's. Said on the page
     * itself, not just in this comment (coordinator item 3). The key is the INTEGER 0 or 1;
     * `stats.js` deliberately does not name the rows, so the label is written here. */
    section('Bots', async () => {
      const h = await hybridBreakdown('bot', 'bot', (d) => (d.bot ? 1 : 0), 10);
      return hybridSourceNote(h.anyCoarse)
        + '<p class="warn">Unlike every other section on this page, THIS ONE INCLUDES BOT '
        + 'TRAFFIC — grouping by bot status cannot also filter it out. Do not compare these '
        + 'totals against Top pages, Countries, or any other section above.</p>'
        + table(h.rows.map((r) => ({
            who: r.key === 1 ? 'Bot' : 'Human', pageloads: r.pageloads, visits: r.visits,
            // Same rule as `breakdownTable` (#797): the interval it actually got, plain
            // "coarse" when no numeric interval was carried for this row.
            note: r.coarse ? (r.si > 1 ? 'coarse (±' + r.si + ')' : 'coarse') : '',
          })), [{ key: 'who', label: 'Traffic' }, ...RUM_COLS, { key: 'note', label: 'Note' }]);
    }),
  ]);

  /* THE REFERRER SPLIT — `stats.referrerBreakdown` reads host AND kind together for closed
   * days, so the kind is the STORED value (computed at rollup time with the real
   * requestHost), never recomputed from the host alone. Recomputing it was tried in the
   * prior round and retired: `referrerKind(host, null)` loses the exact-host-match rule and
   * classifies a host referring to itself under a name neither suffix rule covers as
   * EXTERNAL — the #604 finding inverted, own navigation read as discovery. Fetched ONCE and
   * classified into the two views below, rather than two independent round trips. */
  async function hybridReferrer(limit) {
    const closed = from <= closedTo ? await referrerBreakdown(db, from, closedTo, 1000) : [];
    const by = new Map(closed.map((r) => [r.host, { host: r.host, kind: r.kind,
      pageloads: r.pageloads, visits: r.visits, coarse: r.coarse, si: r.si || 1 }]));
    if (includesToday) {
      // TODAY has no stored kind yet — it is classified here, but WITH the real requestHost
      // this live row actually carries, which is the accurate half of `referrerKind`, not
      // the lossy host-alone call this section used to make on already-aggregated data.
      const g = rumRows(await gql(apiToken, rumGroup('refererHost requestHost', 'count_DESC',
        1000, todayFromIso, todayToIso)),
        (d) => ({ host: d.refererHost || '', kind: referrerKind(d.refererHost, d.requestHost) }),
        undefined, { excludeBots: true });
      g.rows.forEach((r) => {
        // A host the store already has keeps its STORED kind; only a host today introduces
        // for the first time falls back to today's own (still fully-informed) classification.
        const cur = by.get(r.host) || { host: r.host, kind: r.kind, pageloads: 0, visits: 0, coarse: false, si: 1 };
        cur.pageloads += r.pageloads; cur.visits += r.visits;
        // Per-row sample interval, not the batch-wide `g.coarse` — one rounded host must
        // not mark every other host in the same live batch.
        if (r.si > 1) cur.coarse = true;
        // The interval it actually got (#797) — same carry as `hybridBreakdown` above.
        cur.si = Math.max(cur.si || 1, r.si || 1);
        by.set(r.host, cur);
      });
    }
    const rows = [...by.values()].sort((a, b2) => b2.pageloads - a.pageloads).slice(0, limit);
    return { rows, anyCoarse: rows.some((r) => r.coarse) };
  }
  // The fetch is made ONCE here, outside `section()`, and shared by the two sections below
  // — it used to be `await`ed at the top level of `analyticsPage`, outside every section's
  // try/catch, so one bad GraphQL call 500'd the whole page instead of degrading just the
  // two sections that read it. Caught here and turned into a stored error so each section
  // below can still render its own errBlock through `section()`, same as every other
  // breakdown on this page.
  let referrerRows = [];
  let referrerErr = null;
  try {
    referrerRows = (await hybridReferrer(1000)).rows;
  } catch (e) { referrerErr = e.message; }
  const referrerTable = (rows, label) => table(rows.map((r) => ({
    referer: r.host || '(direct)', kind: r.kind, pageloads: r.pageloads, visits: r.visits,
    // Same rule as `breakdownTable` (#797): the interval it actually got, plain "coarse"
    // when no numeric interval was carried for this row.
    note: r.coarse ? (r.si > 1 ? 'coarse (±' + r.si + ')' : 'coarse') : '',
  })), [{ key: 'referer', label: label }, { key: 'kind', label: 'Kind' }, ...RUM_COLS,
        { key: 'note', label: 'Note' }]);

  const referrerSections = await Promise.all([
    /* HOW PEOPLE ARRIVE — external referrers and direct, which is the question this
     * section is for; it excludes our own pages linking to each other (measured 2026-09-02:
     * 6 of 12 rows over 30 days were `reactordynamics.com` referring itself). */
    section('How people arrive', async () => {
      if (referrerErr) throw new Error(referrerErr);
      const ext = referrerRows.filter((r) => r.kind !== 'internal').slice(0, 40);
      // `ext.length > 0 &&` guards a VACUOUS TRUTH: `[].every(...)` is true on an empty
      // array, so a day the nightly rollup never captured used to print "nothing external
      // referred anyone" as a finding, when there was no data to draw that conclusion from
      // at all. The sentence may only appear when there is positive evidence for it.
      return hybridSourceNote(ext.some((r) => r.coarse)) + referrerTable(ext, 'Referrer')
        + (ext.length > 0 && ext.every((r) => r.kind === 'direct')
            ? '<p class="muted">Every arrival in this window is direct or internal — nothing '
              + 'external referred anyone. That is a finding, not a gap in the data.</p>' : '');
    }),
    section('Internal navigation', async () => {
      if (referrerErr) throw new Error(referrerErr);
      const inter = referrerRows.filter((r) => r.kind === 'internal').slice(0, 40);
      return hybridSourceNote(inter.some((r) => r.coarse)) + referrerTable(inter, 'From');
    }),
  ]);

  /* ---- "Country × referrer × day" — MIGRATED (coordinator follow-up on #791). It used to
   * stay Cloudflare-only for the whole picked window because `stats.groupBy` is
   * single-dimension only; `stats.dayCountryReferrer` is a dedicated four-column GROUP BY
   * instead, so closed days now come from the store exactly like every other breakdown, and
   * only TODAY is still fetched live. Reuses `from`/`closedTo`/`today` for the same reason
   * `hybridBreakdown` does — a section deriving its own span is how one silently drifts onto
   * a different window than the picker shows. */
  async function hybridCountryReferrerDay(limit) {
    /* ASKED FOR MORE THAN IT SHOWS (review 2026-12-15): a 500-row cap dropped rows at 14+ days with
     * no word. The store is asked for its 1000-row maximum and the page shows `limit`; past either,
     * `capped` says so on the page. */
    const closed = from <= closedTo ? await dayCountryReferrer(db, from, closedTo, 1000) : [];
    const by = new Map();
    closed.forEach((r) => {
      const k = [r.day, r.country, r.host].join('\u0001');
      by.set(k, { day: r.day, country: r.country, host: r.host, kind: r.kind,
                  pageloads: r.pageloads, visits: r.visits, coarse: r.coarse,
                  si: r.si || 1 });
    });
    // Only TODAY is ever read live here — a window that never reaches today must issue NO
    // Cloudflare query for this dimension combination at all (closed days come from D1 alone).
    const fetchCountryDayLive = includesToday;
    if (fetchCountryDayLive) {
      const g = rumRows(await gql(apiToken,
        rumGroup('countryName refererHost requestHost', 'count_DESC', Math.max(limit, 500),
                 todayFromIso, todayToIso)),
        (d) => ({ country: d.countryName || '', host: d.refererHost || '',
                  kind: referrerKind(d.refererHost, d.requestHost) }),
        undefined, { excludeBots: true });
      g.rows.forEach((r) => {
        const k = [today, r.country, r.host].join('\u0001');
        const cur = by.get(k) || { day: today, country: r.country, host: r.host, kind: r.kind,
                                    pageloads: 0, visits: 0, coarse: false, si: 1 };
        cur.pageloads += r.pageloads; cur.visits += r.visits;
        // Per-row sample interval, not a batch-wide flag — one rounded key must not taint
        // every other key merged from the same live batch (the same trap `hybridBreakdown`
        // and `hybridReferrer` already guard against).
        if (r.si > 1) { cur.coarse = true; cur.si = Math.max(cur.si || 1, r.si); }
        by.set(k, cur);
      });
    }
    const rows = [...by.values()]
      .sort((a, b2) => (a.day === b2.day ? b2.pageloads - a.pageloads : (a.day < b2.day ? 1 : -1)))
      .slice(0, limit);
    return { rows, anyCoarse: rows.some((r) => r.coarse), capped: closed.length >= 1000 || by.size > limit, total: by.size };
  }
  /* Same span-naming rule as `hybridSourceNote`, plus the one thing this table cannot say by
   * itself: a day this table has NO ROWS for could be a real zero or a day the nightly job
   * never captured, and those must not read the same. `closedByDay` already carries that flag
   * per day (built for the by-day headline above) — reused here rather than re-querying. */
  /* INTERNAL ROWS CANNOT CARRY A LANDING VISIT (#797 item 8) — a visit is credited only to
   * the page load that STARTS a session, and an internal row is someone already on the site.
   * MEASURED on the live dataset: of 128 rows, all 64 `referrer_kind: internal` rows show 0
   * and no direct or external row ever does — the rule is EXACT, not a heuristic, so the 0
   * itself is correct. What the owner read as missing data was the PRESENTATION: an
   * unexplained 0 reads the same as "no data captured", which this page already uses
   * elsewhere for a day the nightly rollup never ran. This renders an internal row's visits
   * as an em dash with a one-line reason INSTEAD of the number — the number stays exactly
   * what it was everywhere else `visits` is read; only this cell's markup changes.
   *
   * `raw: true` on the column below is `table()`'s own convention (see its header): safe
   * only because the markup here is assembled from a KIND flag and a clamped integer, never
   * from anything that came off the wire — the title attribute is a fixed string, not esc()d. */
  function landingVisitsCell(kind, visits) {
    if (kind !== 'internal') return String(Number(visits) || 0);
    return '<span class="muted" title="An internal row cannot carry a landing visit — a visit '
      + 'is only ever credited to the page load that STARTS a session, and an internal '
      + 'referrer means the visitor was already on the site.">—</span>';
  }
  function countryReferrerDayNote(anyCoarse, missingDays, worstSi) {
    return (anyCoarse ? '<p class="muted">A row marked <b>coarse</b> below was captured late and is'
          + ' Cloudflare-rounded to the nearest ' + (worstSi || 10) + '.</p>' : '')
      + (missingDays.length ? '<p class="warn"><b>No data captured</b> for ' + missingDays.map(esc).join(', ')
          + ' — absent from the table below, which is NOT the same as a zero.</p>' : '');
  }
  const countryReferrerDaySection = await Promise.all([
    section('Country × referrer × day', async () => {
      const h = await hybridCountryReferrerDay(500);
      const missingDays = allDays.filter((d) => d <= closedTo && (closedByDay.get(d) || { missing: true }).missing);
      // The WORST interval in the window, so the note cannot understate what a row shows.
      const worstSi = h.rows.reduce((m, r) => Math.max(m, r.coarse ? (r.si || 1) : 1), 1);
      const capNote = h.capped
        ? '<p class="warn">⚠ Capped: showing the ' + h.rows.length + ' busiest rows of '
          + (h.total > h.rows.length ? h.total : 'at least ' + h.rows.length) + (h.total >= 1000 ? '+' : '')
          + ' (by pageloads). Smaller rows are missing, not zero. Narrow the window to see them all.</p>' : '';
      return countryReferrerDayNote(h.anyCoarse, missingDays, worstSi) + capNote + table(h.rows.map((r) => ({
        day: r.day, country: r.country === '' ? '(unknown)' : r.country,
        referer: r.host || '(direct)', kind: r.kind, pageloads: r.pageloads,
        visits: landingVisitsCell(r.kind, r.visits),
        /* THE INTERVAL IT ACTUALLY GOT, not a hard-coded 10 -- see stats.dayCountryReferrer.
         * The five other sites on this page still print the literal; they are the same
         * latent defect and are not fixed here. */
        note: r.coarse ? 'coarse (±' + r.si + ')' : '',
      })), [{ key: 'day', label: 'Date (ET)' }, { key: 'country', label: 'Country' },
        { key: 'referer', label: 'Referrer' }, { key: 'kind', label: 'Kind' },
        { key: 'pageloads', label: 'Pageloads', num: true },
        { key: 'visits', label: 'Landing visits', num: true, raw: true },
        { key: 'note', label: 'Note' }]);
    }),
  ]);

  /* ---- Web Vitals — Cloudflare-only, fixed 7 days, never a trend (section E). The picker
   * above never touches this: `traffic_daily` stores no percentiles, so a longer or older
   * window would not make these more historical, only more likely to be a stale cache of
   * "the last 7 days" quietly relabelled. `windowStartMs` is the reason this stays exact —
   * it is the helper this file used to compute EVERY window with, kept here for the one
   * window that still needs its coarse-tier-edge clamp (see render.js's header). */
  const vFrom = new Date(windowStartMs(nowMs, RUM_FULL_RES_DAYS)).toISOString();
  const vTo = new Date(nowMs).toISOString();
  const vitals = await Promise.all([
    section('Slowest paint, by page — Largest Contentful Paint (LCP)', async () => {
      const rows2 = vitalsRows(await gql(apiToken,
        vitalsGroup('largestContentfulPaintPath', 'count_DESC', 10, vFrom, vTo, 'largestContentfulPaintP75')),
        (d) => ({ page: d.largestContentfulPaintPath || '(none reported)' }),
        'largestContentfulPaintP75').filter((r) => r.p75 != null)
        .map((r) => ({ page: r.page, p75: Math.round(r.p75 / 1000), samples: r.samples }));
      if (!rows2.length) return '<p class="muted">No LCP p75 samples in the last 7 days.</p>';
      return table(rows2, [{ key: 'page', label: 'Page' }, { key: 'p75', label: 'p75 (ms)', num: true },
        { key: 'samples', label: 'Samples', num: true }]);
    }),
    /* INP is the one that would have shown #596 — a page that responds slowly to a click
     * is a page whose frame loop is saturated, which is what "4.7 fps" means from the
     * outside. The ELEMENT is the payload: it names the control that felt slow. */
    section('Slowest response to an interaction — Interaction to Next Paint (INP)', async () => {
      const rows2 = vitalsRows(await gql(apiToken,
        vitalsGroup('interactionToNextPaintPath interactionToNextPaintElement', 'count_DESC', 10, vFrom, vTo,
          'interactionToNextPaintP75')),
        (d) => ({ page: d.interactionToNextPaintPath || '(none reported)',
                  element: d.interactionToNextPaintElement || '' }),
        'interactionToNextPaintP75').filter((r) => r.p75 != null)
        .map((r) => ({ page: r.page, element: r.element, p75: Math.round(r.p75 / 1000), samples: r.samples }));
      if (!rows2.length) return '<p class="muted">No INP p75 samples in the last 7 days.</p>';
      return table(rows2, [{ key: 'page', label: 'Page' }, { key: 'element', label: 'Element' },
        { key: 'p75', label: 'p75 (ms)', num: true }, { key: 'samples', label: 'Samples', num: true }]);
    }),
    section('Layout shift, by element — Cumulative Layout Shift (CLS)', async () => {
      const rows2 = vitalsRows(await gql(apiToken,
        vitalsGroup('cumulativeLayoutShiftPath cumulativeLayoutShiftElement', 'count_DESC', 10, vFrom, vTo,
          'cumulativeLayoutShiftP75')),
        (d) => ({ page: d.cumulativeLayoutShiftPath || '(none reported)',
                  element: d.cumulativeLayoutShiftElement || '' }),
        'cumulativeLayoutShiftP75').filter((r) => r.p75 != null)
        .map((r) => ({ page: r.page, element: r.element, p75: Math.round(r.p75 * 1000) / 1000, samples: r.samples }));
      if (!rows2.length) return '<p class="muted">No CLS p75 samples in the last 7 days.</p>';
      return table(rows2, [{ key: 'page', label: 'Page' }, { key: 'element', label: 'Element' },
        { key: 'p75', label: 'p75 (score)', num: true }, { key: 'samples', label: 'Samples', num: true }]);
    }),
  ]);

  return html(head
    + '<h1>Analytics <span class="muted">— ' + esc(from) + ' to ' + esc(to)
      + ' ET, ' + allDays.length + ' day' + (allDays.length === 1 ? '' : 's')
      + ', ' + rows.length + ' row' + (rows.length === 1 ? '' : 's') + '</span></h1>'
    + '<p class="muted">Every date and time on this page is <b>Eastern</b>, measured '
    + 'midnight to midnight.</p>'
    + picker(from, to) + clampNote
    + (storeErrs.length ? errBlock('The first-party store failed, so closed days below read as not captured — ' + storeErrs.join(' · ')) : '')
    + pipelineLine
    + tiles + deltaLine + throttleLine
    /* ONE SOURCE LINE, the terms and caveats behind it (review 2026-12-15). */
    + caveats('Source: <b>first-party exact</b> for closed days; today is Cloudflare, live and partial. '
      + '<span class="mono">Terms and caveats</span>', GLOSSARY + sourceNoteFirstParty(anyCoarse, anyMissing))
    + (liveErr ? '<p class="warn">Today’s live figure failed to load: ' + esc(liveErr) + '</p>' : '')
    + returningHtml
    + feedbackHtml
    + '<h2>By day</h2>' + chart + legend + releaseErr + dayTable
    + '<h2>Traffic breakdown <span class="muted">— ' + breakdownSpan + '</span></h2>'
    + migrated.join('') + referrerSections.join('') + countryReferrerDaySection.join('')
    + '<h2>Performance <span class="muted">— real visitors, last 7 days, Cloudflare-only</span></h2>'
    + '<p class="muted">Core Web Vitals from real page loads, at the 75th percentile — the '
    + 'figure Google’s own ranking uses, and the one that would have shown #596 (the control '
    + 'room render-bound at 4.7 fps) before a player had to say so. <span class="warn">'
    + '`traffic_daily` stores no percentiles, so this section cannot become a trend and does '
    + 'not follow the picker above</span> — it is always the trailing 7 days.</p>'
    + vitals.join('')
    + '<p class="muted">In-sim usage — what people do once inside the sim, and how the '
    + 'walkthroughs go — is on <a href="?view=usage">Feature usage</a>.</p>'
    + '</body></html>');
}
