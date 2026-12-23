/* Reactor Dynamics — the FEATURE USAGE page of the ops dashboard. (#674)
 *
 *   GET /dashboard?view=usage
 *
 * *(OWNER, 2026-09-09: "I need to update my telemetry site for tracking usage of the
 * walk-throughs. I'd like to be able to figure out if people get stuck on one or how far
 * they go and get bored. Can you create a page to track usage of these features and move
 * some of the feature tracking from the statistics page on the tracking site to this new
 * feature tracking page.")*
 *
 * Everything here reads ONE source, Analytics Engine over the SQL API — no Web Analytics,
 * no GraphQL. That is the whole difference from `analytics.js`, which mixes two APIs with
 * OPPOSITE sampling conventions; this page has one convention and it is the awkward one:
 *
 *   ⚠ `count()` IS RAW STORED ROWS, AN UNDERCOUNT. The true figure is
 *     `sum(_sample_interval)`. Every headline below uses it. `count(DISTINCT blob4)` is
 *     used for SESSION counts and there is no weighting that repairs it — a session whose
 *     every row was sampled away is simply gone — so every session figure on this page is
 *     a FLOOR and is labelled one.
 *
 * ------------------------------------------------------------------ what this can answer
 * The walkthroughs emitted NOTHING until this change: `start_checklist` went to the
 * service and no event followed it, so a leg nobody finishes and a leg everybody finishes
 * were the same page. Four events now report a run — see `site/telemetry.js` — and the
 * five walkthrough sections below are the questions the owner asked, in order:
 *
 *   how far do they go   -> "Drop-off by step", sessions completing each step
 *   where do they stick  -> "Time on step" (p90 over median) and the `overtaken` /
 *                           `caught_up` counts in "How steps checked off"
 *   what did they get wrong -> "Rewinds by step"
 *
 * ------------------------------------------------ ⚠ WHAT SURVIVES, AND WHAT DOES NOT
 * Analytics Engine retention is a FIXED THREE MONTHS. The daily rollup (rollup.js) is the
 * only thing that outlives it, and `usage_daily` keys on
 * [day, channel, release, event, key_str, plant] with NO NUMERIC COLUMNS. So:
 *
 *   SURVIVES  the step funnel and the completion rate — they are encoded in the KEY
 *             (`pwr_tmi2_incident:07:overtaken`, `pwr_tmi2_incident:complete`), which is
 *             exactly why the key is composite (worker/src/index.js, KEY_OF).
 *   DOES NOT  time-on-step. It is `double1`, and a double is not in the rollup key. Three
 *             months and it is gone.
 *
 * The page SAYS so under the time section rather than letting a reader assume the
 * durations go back for ever — the same honesty the coarse-tier warnings carry on the
 * analytics page.
 *
 * ------------------------------------------------------------- Analytics Engine SQL traps
 * All four cost a 422 at least once (RD_Ops/runbook.md):
 *
 *   - No subqueries.
 *   - COLUMNS ARE TYPED PER RESULT SET. Naming `double9` in a query no row matches is
 *     "unable to find type of column", not an empty table — which is why every walkthrough
 *     section is behind ONE cheap probe that names no doubles. Before the first release
 *     that emits these events, that probe returns 0 and the sections say so instead of
 *     rendering five identical error blocks.
 *   - `ORDER BY` resolves against the SELECT PROJECTION, so it may only name an alias that
 *     is actually selected. Most ordering here is done in JavaScript for that reason.
 *   - `max()` REJECTS A STRING COLUMN outright, and there is no `any()`/`argMax()`.
 *
 * ------------------------------------------------------------------- the RELEASE filter
 * `GET /dashboard?view=usage&version=<release>|<channel>` (#800, owner: "Feature usage
 * needs to correlate to version... i should be able to filter by version with a drop
 * down. default should be the latest."). `blob3` is the release string on every event and
 * `blob2` is its channel (public/preview/dev) — both have existed since the first row, so
 * neither needs a `COLUMNS_SINCE` guard the way double5-8 do.
 *
 * `max()` REJECTS A STRING, so "latest" cannot come from `max(blob3)` even if version
 * strings sorted correctly — and they do not: "Alpha 1.7.10" sorts BELOW "Alpha 1.7.9"
 * lexically, and this project was at 1.7.6 and climbing the day this was written, so a
 * lexical pick breaks within months. "Latest" is instead `max(timestamp)` per
 * (release, channel), computed once in `releaseOptions()` and reused for the default,
 * the dropdown order and the "how many sessions" label — see the comment there.
 *
 * A release can appear under more than one CHANNEL (a preview/RC build and its eventual
 * public release both write real rows). Rather than guess which one the owner wants,
 * (release, channel) is the selectable UNIT — each dropdown option names both, so no
 * label is ambiguous about what it includes, and "All versions" is the only option that
 * spans channels (still under the existing `blob2 <> 'dev'` exclusion below).
 */

import { esc, html, PAGE_HEAD, nav, table, dur, section, pctBar, windowBar, caveats } from './render.js';
import { SIM_ROWS, botFilter, botNote } from './filters.js';
import { walkthroughName } from './names.js';
import { sql, DATASET, COLUMNS_SINCE } from './cfapi.js';

const num = (v) => (v == null || v === '' ? 0 : Number(v));

/* THE COMPOSITE KEY, taken apart. `blob5` is `id`, `id:step:by` or `id:reason` depending
 * on the event (KEY_OF in index.js). Parsed HERE and never in SQL: this dialect has no
 * string splitting worth depending on, and a query that guessed wrong would return
 * plausible rows rather than an error. */
function keyParts(k) {
  const p = String(k == null ? '' : k).split(':');
  return { id: p[0] || '', b: p[1] == null ? '' : p[1], c: p[2] == null ? '' : p[2] };
}

/* Median and p90 over a plain array, computed in JAVASCRIPT rather than in the query.
 *
 * Two reasons, and the second is the one that decides it. Analytics Engine SQL is a
 * documented subset and no quantile function is among the calls this project has ever
 * proven against it, so a `quantile(0.9)` would be a 422 discovered in production. And at
 * this site's volume the raw rows are a few hundred, which is nothing to pull.
 *
 * ⚠ UNWEIGHTED, over rows AS STORED. If sampling ever kicks in these are quantiles of the
 * sample, not of the population — which is honest for a shape question ("does the p90
 * tower over the median") and would be wrong for a total. Nothing here totals them.
 */
function quantile(sorted, q) {
  if (!sorted.length) return 0;
  const i = Math.min(sorted.length - 1, Math.max(0, Math.ceil(q * sorted.length) - 1));
  return sorted[i];
}

/* THE DURATION HISTOGRAM'S BUCKETS (#797 item 6). Chosen to bracket the landmarks
 * MEASURED on the live store rather than picked for round numbers: p50 ~3.0min falls
 * inside 2-5m, p75 ~21.8min inside 10-30m, p95 ~125.3min (2.09h) inside 1-3h, and the
 * observed max (336min, 5.6h) inside 3h+ — so every one of those four figures lands in
 * a DIFFERENT bucket, which is what "reveals the shape" means operationally: a coarser
 * grid would flatten two of them into one bar. Finer near the middle of the
 * distribution (five buckets under 30 minutes, where most sessions are) and coarser in
 * the tail (three buckets from 30 minutes to 3h+, where few are and precision buys
 * nothing).
 *
 * ZERO IS NOT A BUCKET HERE — it is handled separately by the caller. A session whose
 * every event landed in one write batch reads back a span of EXACTLY 0, which is a
 * floor artefact ("all events arrived in the same batch"), not evidence the visit was
 * instantaneous, and folding it into "<1m" would say something the data does not know.
 */
const DURATION_BUCKETS = [
  { max: 60, label: '<1m' },
  { max: 120, label: '1-2m' },
  { max: 300, label: '2-5m' },
  { max: 600, label: '5-10m' },
  { max: 1800, label: '10-30m' },
  { max: 3600, label: '30-60m' },
  { max: 10800, label: '1-3h' },
  { max: Infinity, label: '3h+' },
];

// -1 for the zero-span sentinel (the caller's own bucket, drawn first and separately —
// see DURATION_BUCKETS' header), otherwise the index of the first bucket whose `max`
// the value is strictly under.
function bucketDurationIdx(secs) {
  if (secs <= 0) return -1;
  for (let i = 0; i < DURATION_BUCKETS.length; i++) if (secs < DURATION_BUCKETS[i].max) return i;
  return DURATION_BUCKETS.length - 1;
}

/* A GENERIC "n of total, as a bar" table row, shared by the duration histogram and the
 * first-60-seconds touch-count histogram below — one row shape, one place that decides
 * how a count becomes a percentage, so the two histograms cannot silently disagree on
 * what they normalise against. `total` is the population (ALL sessions, per HR9's
 * "denominator is the starters" convention this page already uses for the step funnel),
 * never the sum of the rows themselves — a bucket table's rows may undercount `total`
 * (a session with no rows in ANY bucket, e.g. zero touches) and must not be hidden by a
 * denominator that only ever saw the rows that showed up. */
function bucketRow(label, n, total) {
  const pct = total ? (n / total) * 100 : 0;
  return { bucket: label, sessions: n, bar: pctBar(pct, n + ' / ' + total) };
}

/* Quotes a value for interpolation into an AE SQL string literal. `cfapi.js` has no
 * parameter binding (its own header says so), so anything built from a URL parameter has
 * to be escaped here rather than trusted — even though a release is normally "Alpha
 * 1.7.6" and a channel is public/preview/dev, neither of which contains a quote today. */
function sqlStr(s) { return "'" + String(s == null ? '' : s).replace(/'/g, "''") + "'"; }

/* Below this many sessions, one session moves any percentage on this page by MORE than
 * the ten points its bars are drawn to (`pctBar` rounds to one decimal, but a reader
 * scans bars, not decimals) — 1/9 is already an 11-point swing. The newest release will
 * routinely sit under this for days after a push, which is exactly the case #800 exists
 * to surface, not to hide. */
const SMALL_SAMPLE = 10;

/* The (release, channel) combinations present in the window, newest FIRST BY LAST EVENT
 * — never by sorting the version string. "Alpha 1.7.10" sorts below "Alpha 1.7.9"
 * lexically (character 8 is '1' vs '9'), so a lexical pick silently regresses the moment
 * a two-digit patch number ships, which for this project is soon. `max(timestamp)` per
 * combination is the only thing that reads "latest" the same way a human would.
 *
 * `blob2 <> 'dev'` matches the exclusion every other query in this file already carries.
 * `count(DISTINCT blob4)` is the same FLOOR every session figure on this page already is
 * — see the file header — so the number shown per option is labelled the same way. */
async function releaseOptions(apiToken, since) {
  const rows = await sql(apiToken, `SELECT blob3 AS release, blob2 AS channel,
          max(timestamp) AS last_seen, count(DISTINCT blob4) AS sessions
     FROM ${DATASET} WHERE blob2 <> 'dev' AND ${since}
     GROUP BY release, channel`);
  const lastMs = (s) => {
    const t = Date.parse(String(s || '').trim().replace(' ', 'T') + 'Z');
    return isFinite(t) ? t : 0;
  };
  /* THE RAW VALUES ARE THE FILTER, the labels are for show (review 2026-12-15): a release
   * written with a blank channel ("Alpha 1.9.2") used to become the string '(none)', and
   * filtering on blob2 = '(none)' matched nothing, so it read all zeros. */
  return rows.map((r) => ({
    release: String(r.release == null ? '' : r.release),
    channel: String(r.channel == null ? '' : r.channel),
    sessions: num(r.sessions),
    lastMs: lastMs(r.last_seen),
  })).sort((a, b) => b.lastMs - a.lastMs);
}

const optKey = (r) => r.release + '|' + r.channel;

// ---------------------------------------------------------------- the page
export async function usagePage(env, url) {
  const apiToken = env.CF_ANALYTICS_TOKEN;
  const days = Math.max(1, Math.min(90, Number(url.searchParams.get('days')) || 30));
  const since = `timestamp > NOW() - INTERVAL '${days}' DAY`;

  const head = '<!doctype html><html><head>' + PAGE_HEAD
    + '<title>Feature usage — Reactor Dynamics</title></head><body>' + nav('usage', days);

  if (!apiToken) {
    return html(head
      + '<h1>Feature usage</h1>'
      + '<p class="warn">No <span class="mono">CF_ANALYTICS_TOKEN</span> secret is set on this Worker, '
      + 'so in-sim usage cannot be read.</p>'
      + '<pre>cd worker\nwrangler secret put CF_ANALYTICS_TOKEN   # Account Analytics / Read\nwrangler deploy</pre>'
      + '</body></html>');
  }

  /* -------------------------------------------------------------- the version filter
   * See the file header. `releaseOptions` is queried unconditionally — it names no
   * doubles, so it is safe on a dataset with no walkthrough rows at all — and its
   * result decides everything below: the dropdown, the default selection, and the
   * WHERE-clause fragment every other query in this file now carries. */
  /* SIMULATOR SESSIONS, NO BOTS (review 2026-12-15) — filters.js. `popWhere` rides every query
   * below through `versionWhere`, and the version list and its counts too. */
  const bots = await botFilter(apiToken, since);
  const popWhere = SIM_ROWS + bots.where;
  let releases = [], releasesErr = '', allDistinct = 0;
  try {
    [releases, allDistinct] = await Promise.all([
      releaseOptions(apiToken, since + popWhere),
      /* "All versions" is DISTINCT sessions, not the per-release sum: a session that ran two
       * builds (a reload across a deploy) is one session (1249 summed vs 1225 distinct). */
      sql(apiToken, `SELECT count(DISTINCT blob4) AS n FROM ${DATASET}
          WHERE blob2 <> 'dev' AND ${since}${popWhere}`).then((r) => num(r[0] && r[0].n)).catch(() => 0),
    ]);
  } catch (e) { releasesErr = e.message; }
  const relLabel = (v) => (v === '' ? '(none)' : v);

  const rawVer = url.searchParams.get('version');
  let verParam = 'all';
  if (rawVer !== 'all') {
    const match = releases.find((r) => optKey(r) === rawVer);
    // No match — either this is the first load (no `version` param at all) or a stale/
    // hostile one naming a combination not in the current window. Either way the right
    // fallback is the SAME one requirement 2 asks for: the latest by last event, never
    // "all" — an unrecognised param must not silently widen the scope.
    verParam = match ? optKey(match) : (releases[0] ? optKey(releases[0]) : 'all');
  }
  const selected = verParam === 'all' ? null : releases.find((r) => optKey(r) === verParam);
  // Only ever built from a value that came out of `releases` itself (never straight off
  // the URL), so `sqlStr` here is a second layer of defence, not the only one.
  const versionWhere = (selected
    ? ` AND blob3 = ${sqlStr(selected.release)} AND blob2 = ${sqlStr(selected.channel)}`
    : '') + popWhere;
  const summed = releases.reduce((a, r) => a + r.sessions, 0);
  const allSessions = allDistinct > 0 ? allDistinct : summed;
  const sampleSessions = selected ? selected.sessions : allSessions;
  const sampleLabel = selected ? (relLabel(selected.release) + ' — ' + relLabel(selected.channel)) : 'All versions';

  const versionForm = releases.length ? ('<form method="GET" style="margin:8px 0">'
    + '<input type="hidden" name="view" value="usage">'
    /* THE DAYS PARAMETER, CARRIED AS A HIDDEN FIELD — the trap named in the brief: a
     * `<button formaction="?...">` inside a GET form has its action's query string
     * DISCARDED by the browser, which then submits only the form's own fields (measured
     * in headless Edge against this exact dashboard, `render.js`'s `a.pbtn` comment).
     * The fix here is the same one render.js landed on for the preset links: never rely
     * on the browser preserving a query string it does not own. A hidden field IS one of
     * the form's own fields, so it survives. */
    + '<input type="hidden" name="days" value="' + days + '">'
    + '<select name="version">'
    + '<option value="all"' + (verParam === 'all' ? ' selected' : '') + '>All versions ('
    + allSessions + ' sessions)</option>'
    + releases.map((r) => '<option value="' + esc(optKey(r)) + '"'
        + (optKey(r) === verParam ? ' selected' : '') + '>' + esc(relLabel(r.release)) + ' — '
        + esc(relLabel(r.channel)) + ' (' + r.sessions + ')</option>').join('')
    + '</select> <button type="submit">Go</button>'
    + '</form>') : '';

  const sampleWarn = sampleSessions < SMALL_SAMPLE
    ? ('<p class="warn">⚠ Only ' + sampleSessions + ' session'
      + (sampleSessions === 1 ? '' : 's') + ' in this window for <b>' + esc(sampleLabel)
      + '</b> — below ' + SMALL_SAMPLE + ', one session moves any percentage on this page '
      + 'by more than the bars below are drawn to. Read this as a few examples, not a '
      + 'trend.</p>')
    : '';

  /* THE PROBE. Names no doubles and no blob8, so it is safe on an empty dataset, and it is
   * what stops the five walkthrough sections from each rendering the same 422 in the
   * window between deploying this Worker and shipping the client that feeds it. Scoped
   * by the version filter too, so it answers "no walkthrough events for THIS release",
   * not just "none anywhere" — the per-query error catching inside walkthroughSections
   * already covers the case where an OLDER release predates an event this page reads,
   * so this probe only needs to save the common case, not prove every one. */
  let haveWt = 0, probeErr = '';
  try {
    const r = await sql(apiToken, `SELECT sum(_sample_interval) AS n FROM ${DATASET}
        WHERE blob1 LIKE 'walkthrough_%' AND blob2 <> 'dev' AND ${since}${versionWhere}`);
    haveWt = num(r[0] && r[0].n);
  } catch (e) { probeErr = e.message; }

  const wt = haveWt > 0 ? await walkthroughSections(apiToken, since, versionWhere) : [];
  /* Same guard for the openers: names no doubles, so it is safe on a window with none. */
  let haveOp = 0, opProbeErr = '';
  try {
    const r = await sql(apiToken, `SELECT sum(_sample_interval) AS n FROM ${DATASET}
        WHERE (blob1 = 'opener_beat' OR (blob1 LIKE 'mission_%' AND blob5 LIKE 'opener_%'))
          AND blob2 <> 'dev' AND ${since}${versionWhere}`);
    haveOp = num(r[0] && r[0].n);
  } catch (e) { opProbeErr = e.message; }
  const op = haveOp > 0 ? await openerSections(apiToken, since, versionWhere) : [];
  /* Same guard for the guided scenarios: names no doubles, so it is safe on a window with none. */
  let haveGd = 0, gdProbeErr = '';
  try {
    const r = await sql(apiToken, `SELECT sum(_sample_interval) AS n FROM ${DATASET}
        WHERE blob1 LIKE 'guided_%' AND blob2 <> 'dev' AND ${since}${versionWhere}`);
    haveGd = num(r[0] && r[0].n);
  } catch (e) { gdProbeErr = e.message; }
  const gd = haveGd > 0 ? await guidedSections(apiToken, since, versionWhere) : [];
  const noGd = '<p class="muted">No guided-scenario runs in this window'
    + (selected ? ' for <b>' + esc(sampleLabel) + '</b>' : '') + '. The '
    + '<span class="mono">guided_*</span> events ship with the client release after 2026-12-15.'
    + (gdProbeErr ? ' The probe itself errored: <span class="mono">' + esc(gdProbeErr) + '</span>' : '')
    + '</p>';
  const failures = await failureSection(apiToken, since, versionWhere);
  const noOp = '<p class="muted">No opener sessions in this window'
    + (selected ? ' for <b>' + esc(sampleLabel) + '</b>' : '') + '. Openers are public from '
    + 'Alpha 1.8.0 on.'
    + (opProbeErr ? ' The probe itself errored: <span class="mono">' + esc(opProbeErr) + '</span>' : '')
    + '</p>';
  // Unconditional, unlike the walkthrough sections above: a first command or panel is
  // ordinary command/panel_open traffic, not a walkthrough event, so it needs no probe
  // gated on `haveWt` — see firstMinuteSection's own header for why it names no
  // walkthrough-only column and is therefore safe on a dataset with none of those rows.
  const firstMinute = await firstMinuteSection(apiToken, since, versionWhere);
  const migrated = await simSections(apiToken, since, versionWhere);

  const noData = '<p class="muted">No walkthrough events in this window'
    + (selected ? ' for <b>' + esc(sampleLabel) + '</b>' : '') + '. These four events '
    + '(<span class="mono">walkthrough_start</span>, <span class="mono">_step</span>, '
    + '<span class="mono">_rewind</span>, <span class="mono">_end</span>) ship with the '
    + 'client release that follows this Worker deploy, so an empty window here before that '
    + 'release is the expected reading and not a fault.'
    + (probeErr ? ' The probe itself errored: <span class="mono">' + esc(probeErr) + '</span>' : '')
    + '</p>';

  return html(head
    + '<h1>Feature usage <span class="muted">— last ' + days + ' days</span></h1>'
    + windowBar('usage', days, { keep: { version: verParam } })
    + '<p class="muted">Simulator sessions only (bots and site-page-only visits excluded). '
    + 'Traffic and page performance are on <a href="?view=analytics&amp;days=' + days + '">Analytics</a>.</p>'
    + botNote(bots, esc)
    + versionForm
    + (releasesErr ? '<p class="err">version list query failed: ' + esc(releasesErr) + '</p>' : '')
    /* THE SAMPLE SIZE, STATED PROMINENTLY (#800) — every table and figure below is scoped
     * to exactly this selection, and this line is the whole reason the filter exists: a
     * fresh release routinely has a handful of sessions, and a funnel drawn from 2 reads
     * identically to one drawn from 33 unless something on the page says otherwise. */
    + '<p class="mono"><b>' + esc(sampleLabel) + ' · ' + sampleSessions + ' session'
    + (sampleSessions === 1 ? '' : 's') + '</b></p>'
    + sampleWarn
    /* The source line every view now carries instead of an `Exact` column (#764). This
     * page is not Web Analytics and has no coarse tier — it is the sampled Analytics
     * Engine dataset, whose grain is the IN-SIM SESSION, so it says so rather than
     * borrowing the traffic page's wording. */
    + caveats('Source: <b>Cloudflare Analytics Engine</b>, sampled; session counts are a floor; 3-month retention.',
      '<p class="muted">Session counts are a <b>FLOOR</b>: this dataset is sampled, whole '
      + 'rows are dropped, and no weighting recovers a session that vanished entirely. '
      + 'Event counts use <span class="mono">sum(_sample_interval)</span>, which does correct '
      + 'for sampling. Durations are <b>wall time</b>, not plant time — a step can burn a '
      + 'minute of someone’s life and an hour of the clock at 600×.</p>')
    + '<h2>Walkthroughs <span class="muted">— how far people get, and where they stall</span></h2>'
    + '<p class="muted">Steps count from 0 here: step 0 is the step the simulator and the Dashboard call step 1.</p>'
    + (haveWt > 0 ? wt.join('') : noData)
    + '<h2>Guided openers <span class="muted">— the five-minute instructor chat</span></h2>'
    + (haveOp > 0 ? op.join('') : noOp)
    + '<h2>Guided scenarios <span class="muted">— how far people get in each</span></h2>'
    + (haveGd > 0 ? gd.join('') : noGd)
    + '<h2>The first 60 seconds <span class="muted">— what a new visitor does before they decide to stay</span></h2>'
    + firstMinute.join('')
    + '<h2>In the simulator <span class="muted">— everything else the sim reports</span></h2>'
    + migrated.join('')
    + failures
    + '</body></html>');
}

// ============================================================ the walkthrough sections
async function walkthroughSections(apiToken, since, versionWhere) {
  versionWhere = versionWhere || '';
  /* Four queries, run once and shared. Each section below is a rendering of these rather
   * than its own round trip — the same rows answer several questions, and a section that
   * re-asked would be a second chance to ask differently. */
  /* A FAILED QUERY IS REPORTED, NOT SWALLOWED. `Promise.all` rejects on the first
   * failure, which would take the whole page down for one bad query — but returning []
   * instead renders an EMPTY SECTION, and an empty section is indistinguishable from
   * "nothing happened", which is the exact failure this file's header warns about and
   * #485 shipped. So each query's error is CAUGHT AND KEPT, and named on the page. */
  const failed = [];
  const errRows = (what) => (e) => {
    failed.push(what + ': ' + String((e && e.message) || e).slice(0, 200));
    return [];
  };
  /* `blob2 <> 'dev'` on every query below — see the identical guard and its own comment
   * in simSections's "Controls people try but cannot use" further down. It never reaches
   * a matching-column 422 (blob2/channel is populated on every row, not a column added
   * later), so it needs no COLUMNS_SINCE-style probe. */
  const [starts, ends, mix, funnel, rewinds, dwell] = await Promise.all([
    sql(apiToken, `SELECT blob8 AS wt, count(DISTINCT blob4) AS sessions,
            sum(_sample_interval) AS n, max(double10) AS steps
       FROM ${DATASET} WHERE blob1 = 'walkthrough_start' AND blob2 <> 'dev' AND ${since}${versionWhere}
       GROUP BY wt`).catch(errRows('starts')),
    sql(apiToken, `SELECT blob5 AS k, count(DISTINCT blob4) AS sessions, sum(_sample_interval) AS n
       FROM ${DATASET} WHERE blob1 = 'walkthrough_end' AND blob2 <> 'dev' AND ${since}${versionWhere}
       GROUP BY k`).catch(errRows('ends')),
    // The by-mix comes off the COMPOSITE key, which is the copy that survives the rollup.
    sql(apiToken, `SELECT blob5 AS k, sum(_sample_interval) AS n
       FROM ${DATASET} WHERE blob1 = 'walkthrough_step' AND blob2 <> 'dev' AND ${since}${versionWhere}
       GROUP BY k`).catch(errRows('step mix')),
    /* …and the funnel comes off the COLUMNS, because `count(DISTINCT session)` per
     * (walkthrough, step) has to group on the step alone. Summing the by-mix rows instead
     * would double-count any session that checked one step off twice under two different
     * verdicts — which a rewind-and-redo produces, and which is precisely the case this
     * page exists to find. */
    sql(apiToken, `SELECT blob8 AS wt, double9 AS step, count(DISTINCT blob4) AS sessions,
            sum(_sample_interval) AS n
       FROM ${DATASET} WHERE blob1 = 'walkthrough_step' AND blob2 <> 'dev' AND ${since}${versionWhere}
       GROUP BY wt, step`).catch(errRows('funnel')),
    sql(apiToken, `SELECT blob8 AS wt, double9 AS step, count(DISTINCT blob4) AS sessions,
            sum(_sample_interval) AS n
       FROM ${DATASET} WHERE blob1 = 'walkthrough_rewind' AND blob2 <> 'dev' AND ${since}${versionWhere}
       GROUP BY wt, step`).catch(errRows('rewinds')),
    // Raw durations. Quantiles are computed here, not in SQL — see `quantile`.
    sql(apiToken, `SELECT blob8 AS wt, double9 AS step, double1 AS seconds
       FROM ${DATASET} WHERE blob1 = 'walkthrough_step' AND blob2 <> 'dev' AND ${since}${versionWhere}
       LIMIT 20000`).catch(errRows('time on step')),
  ]);

  // starters[id] -> {sessions, n, steps}
  const starters = new Map();
  starts.forEach((r) => starters.set(String(r.wt || ''), {
    sessions: num(r.sessions), n: num(r.n), steps: num(r.steps),
  }));
  const startedOf = (id) => (starters.get(id) || { sessions: 0 }).sessions;

  // ---- 1. started / finished / abandoned -----------------------------------
  const byId = new Map();
  const bucket = (id) => {
    if (!byId.has(id)) byId.set(id, { complete: 0, stopped: 0, switched: 0, left: 0 });
    return byId.get(id);
  };
  ends.forEach((r) => {
    const k = keyParts(r.k);
    const b = bucket(k.id);
    if (Object.prototype.hasOwnProperty.call(b, k.b)) b[k.b] += num(r.sessions);
  });

  const overview = [...new Set([...starters.keys(), ...byId.keys()])].sort().map((id) => {
    const s = starters.get(id) || { sessions: 0, steps: 0 };
    const b = bucket(id);
    const rate = s.sessions ? Math.round((b.complete / s.sessions) * 100) : null;
    return {
      wt: walkthroughName(id),
      steps: s.steps > 0 ? s.steps : '—',
      started: s.sessions,
      complete: b.complete,
      stopped: b.stopped,
      switched: b.switched,
      left: b.left,
      rate: rate == null ? '—' : pctBar(rate, rate + '%'),
      _sort: s.sessions,
    };
  }).sort((a, b) => b._sort - a._sort);

  // ---- 2. drop-off by step -------------------------------------------------
  const funnelRows = [];
  const perWt = new Map();
  funnel.forEach((r) => {
    const id = String(r.wt || '');
    if (!perWt.has(id)) perWt.set(id, []);
    perWt.get(id).push({ step: num(r.step), sessions: num(r.sessions), n: num(r.n) });
  });
  [...perWt.keys()].sort().forEach((id) => {
    const started = startedOf(id);
    perWt.get(id).sort((a, b) => a.step - b.step).forEach((r) => {
      /* THE DENOMINATOR IS THE STARTERS, not the first step — a walkthrough people open
       * and abandon before checking anything off is the sharpest possible finding, and
       * normalising on step 0 would hide it by definition. */
      const pct = started ? (r.sessions / started) * 100 : 0;
      funnelRows.push({
        wt: walkthroughName(id), step: r.step,
        bar: started ? pctBar(pct, r.sessions + ' / ' + started) : pctBar(0, String(r.sessions)),
        checkoffs: r.n,
      });
    });
  });

  // ---- 3. time on step -----------------------------------------------------
  const dwellBy = new Map();
  dwell.forEach((r) => {
    /* '|' SEPARATES the two parts of the map key, and it is chosen rather than
     * defaulted: a walkthrough id comes off the wire through site/telemetry.js's enum
     * guard, whose charset is [A-Za-z0-9_.:-], so '|' cannot appear inside one and the
     * split below cannot be fooled by an id. (A space held this job for one commit and
     * was written as a literal NUL by accident — invisible in the source, and it made the
     * whole file read as binary to grep.) */
    const k = String(r.wt || '') + '|' + num(r.step);
    if (!dwellBy.has(k)) dwellBy.set(k, []);
    dwellBy.get(k).push(num(r.seconds));
  });
  const dwellRows = [...dwellBy.keys()].sort().map((k) => {
    const [id, step] = k.split('|');
    const v = dwellBy.get(k).sort((a, b) => a - b);
    const med = quantile(v, 0.5), p90 = quantile(v, 0.9);
    return {
      wt: walkthroughName(id), step: Number(step),
      median: dur(med), p90: dur(p90),
      /* THE RATIO IS THE SIGNAL, not either figure on its own. A step whose p90 towers
       * over its median is a step MOST people walk straight through and SOME cannot
       * finish — which is a different defect from a step that is slow for everyone, and
       * the two are indistinguishable from a mean. */
      spread: med > 0 ? (p90 / med).toFixed(1) + '×' : (p90 > 0 ? 'p90 only' : '—'),
      samples: v.length,
      _s: id + ':' + String(Number(step)).padStart(3, '0'),
    };
  }).sort((a, b) => (a._s < b._s ? -1 : 1));

  // ---- 4. how steps checked off -------------------------------------------
  const mixRows = mix.map((r) => {
    const k = keyParts(r.k);
    return { wt: walkthroughName(k.id), step: Number(k.b), by: k.c || '—', n: num(r.n),
             _s: k.id + ':' + k.b + ':' + k.c };
  }).sort((a, b) => (a._s < b._s ? -1 : 1));
  const stuck = mixRows.filter((r) => r.by === 'overtaken' || r.by === 'caught_up')
    .reduce((a, r) => a + r.n, 0);

  // ---- 5. rewinds ----------------------------------------------------------
  const rewindRows = rewinds.map((r) => ({
    wt: walkthroughName(r.wt), step: num(r.step),
    sessions: num(r.sessions), rewinds: num(r.n),
    _s: String(r.wt || '') + ':' + String(num(r.step)).padStart(3, '0'),
  })).sort((a, b) => b.rewinds - a.rewinds);

  /* Named ONCE, above the sections, rather than five times inside them: the probe has
   * already established that there IS data, so a failure here is a query fault and the
   * reader needs to know which sections below are therefore short. */
  const errNote = failed.length
    ? '<p class="err">' + failed.length + ' of the 6 walkthrough queries failed, so the '
      + 'sections below are incomplete — this is NOT "no activity": '
      + failed.map((f) => '<span class="mono">' + esc(f) + '</span>').join(' · ') + '</p>'
    : '';

  return [
    errNote,
    await section('Walkthroughs started, finished, abandoned', async () =>
      table(overview, [
        { key: 'wt', label: 'Walkthrough' }, { key: 'steps', label: 'Steps', num: true },
        { key: 'started', label: 'Started', num: true },
        { key: 'complete', label: 'Finished', num: true },
        { key: 'stopped', label: 'Stopped', num: true },
        { key: 'switched', label: 'Switched', num: true },
        { key: 'left', label: 'Left', num: true },
        { key: 'rate', label: 'Completion', raw: true }])
      + '<p class="muted"><b>Stopped</b> is the player closing the walkthrough, '
      + '<b>switched</b> is them leaving it for another one, and <b>left</b> is the tab '
      + 'going away mid-leg. Started and the three endings are counted in SESSIONS, so a '
      + 'session that opened one walkthrough twice counts once — and the four endings need '
      + 'not sum to the starts, because a run still open when the window closes has no '
      + 'ending row yet.</p>'),

    await section('Drop-off by step — how far do they go', async () =>
      table(funnelRows, [
        { key: 'wt', label: 'Walkthrough' }, { key: 'step', label: 'Step', num: true },
        { key: 'bar', label: 'Sessions completing it, of those who started', raw: true },
        { key: 'checkoffs', label: 'Check-offs', num: true }])
      + '<p class="muted">A row is a step <b>checked off</b>, so "step 6" means they '
      + 'finished step 6 and moved to step 7. The bar is against everyone who STARTED that '
      + 'walkthrough, not against step 0 — a walkthrough people open and abandon before '
      + 'checking anything off would be invisible if it were. <b>Check-offs</b> exceeding '
      + 'sessions is a step done more than once, which is a rewind-and-redo.</p>'),

    await section('Time on step — where do they get stuck', async () =>
      table(dwellRows, [
        { key: 'wt', label: 'Walkthrough' }, { key: 'step', label: 'Step', num: true },
        { key: 'median', label: 'Median', num: true }, { key: 'p90', label: 'p90', num: true },
        { key: 'spread', label: 'p90 ÷ median', num: true },
        { key: 'samples', label: 'Samples', num: true }])
      + '<p class="muted">Wall time on that one step. <b>Read the spread, not the median</b>: '
      + 'a step whose p90 towers over its median is one most people walk through and some '
      + 'cannot finish, which is a different defect from a step that is slow for everyone. '
      + 'A median of 0s is a step the plant already satisfied on arrival.</p>'
      + '<p class="warn">⚠ These durations are <b>Analytics Engine only</b> and retention '
      + 'there is a fixed three months. They are numeric columns, and the daily rollup that '
      + 'preserves the rest of this page keeps only the key string — so unlike the funnel '
      + 'and the completion rate above, <b>this table does not go back further than three '
      + 'months and never will</b>.</p>'),

    await section('How steps checked off', async () =>
      '<p class="muted">The instructor’s own verdict on each check-off. '
      + '<b><span class="mono">overtaken</span></b> means the plant moved past a step the '
      + 'player could no longer satisfy and <b><span class="mono">caught_up</span></b> means '
      + 'the step was already true when they reached it — <b>both are direct stuck-signals</b> '
      + 'and neither is visible in a count of check-offs. '
      + (stuck > 0
          ? '<b class="warn">' + stuck + ' of the check-offs in this window are one of those two.</b>'
          : 'None in this window.')
      + '</p>'
      + table(mixRows, [
        { key: 'wt', label: 'Walkthrough' }, { key: 'step', label: 'Step', num: true },
        { key: 'by', label: 'Checked off by' }, { key: 'n', label: 'Check-offs', num: true }])),

    await section('Rewinds by step — what did they get wrong', async () =>
      table(rewindRows, [
        { key: 'wt', label: 'Walkthrough' }, { key: 'step', label: 'Step', num: true },
        { key: 'rewinds', label: 'Rewinds', num: true },
        { key: 'sessions', label: 'Sessions', num: true }])
      + '<p class="muted">The step the player was ON when they pressed the walkthrough’s '
      + 'own Rewind — a step people back into is a step they got wrong. The checkpoint '
      + 'picker is a decision about the plant and is not counted here.</p>'),
  ];
}

// ============================================================ the openers
/* THE GUIDED OPENERS (#811) — the five-minute instructor chat on the idle Instructor tab.
 * An opener runs as a mission, so start/finish/abandon are `mission_*` rows keyed by the
 * opener's id (blob5 = id); its progress is `opener_beat`, keyed `id:NN` with NN the beat's
 * index in the authored `beats` list. `mission_abandon.beat` is NOT read: a pagehide abandon
 * files beat 0 whatever beat the player was on (see "where they stopped" below).
 *
 * THE BEAT NAMES are copied here because the Worker cannot load scenarios/. A copy can rot,
 * so `test/run_usage_page.js` compares it to `RD.OPENERS[id].beats` and reddens on drift.
 * An index past the list (an opener re-authored after the row was written) prints bare. */
export const OPENER_BEATS = {
  opener_pwr2_hfp: ['o0_hello', 'o1_load', 'o1_help', 'o2_watch', 'o3_small', 'o3_dump',
    'o4_rods', 'o4_wrong', 'o4_help', 'o5_rods_watch', 'o5_settled', 'o6_spray', 'o6_help',
    'o7_spray_watch', 'o8_late', 'o8_auto', 'o8_help', 'o9_heaters', 'o10_scram', 'o10_help',
    'o11_trip', 'o12_settle', 'o13_end', 'ox_trip_early', 'ox_trip_explain', 'o4_help_more'],
};
const beatName = (id, i) => {
  const n = (OPENER_BEATS[id] || [])[i];
  return n ? i + ' · ' + n : String(i);
};

async function openerSections(apiToken, since, versionWhere) {
  versionWhere = versionWhere || '';
  const failed = [];
  const errRows = (what) => (e) => {
    failed.push(what + ': ' + String((e && e.message) || e).slice(0, 200));
    return [];
  };
  const isOpener = "blob5 LIKE 'opener_%'";
  const [ends, funnel, beatRows, finishers, times] = await Promise.all([
    sql(apiToken, `SELECT blob1 AS ev, blob5 AS id, count(DISTINCT blob4) AS sessions
       FROM ${DATASET} WHERE blob1 IN ('mission_start', 'mission_complete', 'mission_abandon')
         AND ${isOpener} AND blob2 <> 'dev' AND ${since}${versionWhere}
       GROUP BY ev, id`).catch(errRows('starts/ends')),
    // Off the KEY, not double4: the key is the part the daily rollup keeps (index.js KEY_OF).
    sql(apiToken, `SELECT blob5 AS k, count(DISTINCT blob4) AS sessions
       FROM ${DATASET} WHERE blob1 = 'opener_beat' AND blob2 <> 'dev' AND ${since}${versionWhere}
       GROUP BY k`).catch(errRows('beats reached')),
    /* WHERE THEY STOPPED comes from each session's LAST beat row, not from
     * mission_abandon.beat: a tab closed mid-opener files its abandon from pagehide with
     * beat 0 (app.js `end`), which would read as "left at the hello". */
    sql(apiToken, `SELECT blob4 AS s, blob5 AS k, timestamp AS t
       FROM ${DATASET} WHERE blob1 = 'opener_beat' AND blob2 <> 'dev' AND ${since}${versionWhere}
       LIMIT 20000`).catch(errRows('where they stopped')),
    sql(apiToken, `SELECT blob4 AS s FROM ${DATASET} WHERE blob1 = 'mission_complete'
         AND ${isOpener} AND blob2 <> 'dev' AND ${since}${versionWhere}
       GROUP BY s`).catch(errRows('finishers')),
    sql(apiToken, `SELECT blob1 AS ev, blob5 AS id, double1 AS seconds
       FROM ${DATASET} WHERE blob1 IN ('mission_complete', 'mission_abandon') AND ${isOpener}
         AND blob2 <> 'dev' AND ${since}${versionWhere}
       LIMIT 20000`).catch(errRows('time')),
  ]);

  // ---- 1. started / finished / ended early, plus wall time ----------------
  const by = new Map();
  const get = (id) => {
    if (!by.has(id)) by.set(id, { started: 0, finished: 0, ended: 0, tDone: [], tQuit: [] });
    return by.get(id);
  };
  ends.forEach((r) => {
    const b = get(String(r.id || ''));
    if (r.ev === 'mission_start') b.started += num(r.sessions);
    else if (r.ev === 'mission_complete') b.finished += num(r.sessions);
    else if (r.ev === 'mission_abandon') b.ended += num(r.sessions);
  });
  times.forEach((r) => {
    const b = get(String(r.id || ''));
    (r.ev === 'mission_complete' ? b.tDone : b.tQuit).push(num(r.seconds));
  });
  const med = (v) => (v.length ? dur(quantile(v.slice().sort((a, b) => a - b), 0.5)) : '—');
  const overview = [...by.keys()].sort().map((id) => {
    const b = by.get(id);
    const rate = b.started ? Math.round((b.finished / b.started) * 100) : null;
    return {
      id, started: b.started, finished: b.finished, ended: b.ended,
      rate: rate == null ? '—' : pctBar(rate, rate + '%'),
      tDone: med(b.tDone), tQuit: med(b.tQuit),
    };
  });
  const startedOf = (id) => (by.get(id) || { started: 0 }).started;

  // ---- 2. beats reached ------------------------------------------------------
  /* Against the STARTERS, the walkthrough funnel's rule: an opener closed before its first
   * beat is the sharpest finding there is, and normalising on beat 0 would hide it. */
  const funnelRows = funnel.map((r) => {
    const k = keyParts(r.k), i = Number(k.b), s = num(r.sessions), st = startedOf(k.id);
    return { id: k.id, i, beat: beatName(k.id, i), s, st };
  }).sort((a, b) => (a.id === b.id ? a.i - b.i : (a.id < b.id ? -1 : 1)))
    .map((r) => ({ id: r.id, beat: r.beat,
      bar: r.st ? pctBar((r.s / r.st) * 100, r.s + ' / ' + r.st) : pctBar(0, String(r.s)) }));

  // ---- 3. where the unfinished ones stopped --------------------------------
  const done = new Set(finishers.map((r) => String(r.s)));
  const last = new Map();
  beatRows.forEach((r) => {
    const s = String(r.s);
    if (done.has(s)) return;
    /* TIES ARE THE COMMON CASE: the client batches, so every beat in one send carries the
     * same second (measured 2026-09-30 on the live dataset — beats 3 and 6 at 19:59:27).
     * A tie goes to the HIGHER index, which is script order for every beat but the
     * early-trip branch (index 23), the only one authored out of sequence. */
    const t = String(r.t || ''), k = keyParts(r.k);
    const cur = last.get(s);
    if (!cur || t > cur.t || (t === cur.t && Number(k.b) > Number(cur.k.b))) last.set(s, { t, k });
  });
  const stopBy = new Map();
  last.forEach((v) => {
    const key = v.k.id + '|' + Number(v.k.b);
    stopBy.set(key, (stopBy.get(key) || 0) + 1);
  });
  const quitRows = [...stopBy.entries()].map(([key, n]) => {
    const [id, i] = key.split('|');
    return { id, i: Number(i), sessions: n };
  }).sort((a, b) => b.sessions - a.sessions || a.i - b.i)
    .map((r) => ({ id: r.id, beat: beatName(r.id, r.i), sessions: r.sessions }));

  const errNote = failed.length
    ? '<p class="err">' + failed.length + ' of the 5 opener queries failed, so the sections '
      + 'below are incomplete — this is NOT "no activity": '
      + failed.map((f) => '<span class="mono">' + esc(f) + '</span>').join(' · ') + '</p>'
    : '';
  // The two raw-row queries stop at 20,000 rows; past that their tables are short, and say so.
  const capped = beatRows.length >= 20000 || times.length >= 20000;
  const capNote = capped
    ? '<p class="warn">⚠ A raw-row query hit its 20,000-row cap: the median times and '
      + '"where they stopped" are drawn from part of this window. Narrow the window.</p>'
    : '';

  return [
    errNote + capNote,
    await section('Openers started, finished, ended early', async () =>
      table(overview, [
        { key: 'id', label: 'Opener' },
        { key: 'started', label: 'Started', num: true },
        { key: 'finished', label: 'Finished', num: true },
        { key: 'ended', label: 'Ended early', num: true },
        { key: 'rate', label: 'Completion', raw: true },
        { key: 'tDone', label: 'Median time, finished', num: true },
        { key: 'tQuit', label: 'Median time, ended early', num: true }])
      + '<p class="muted">Counts are SESSIONS. <b>Ended early</b> is End pressed or the tab '
      + 'closed mid-opener. Starting another scenario over an opener files no ending row, so '
      + 'Finished + Ended early can fall short of Started. Times are per run, <b>wall time</b> '
      + 'from the opener’s start, including any time the tab sat idle. The opener is written '
      + 'to take about five minutes.</p>'),
    await section('Beats reached — how far do they go', async () =>
      table(funnelRows, [
        { key: 'id', label: 'Opener' }, { key: 'beat', label: 'Beat' },
        { key: 'bar', label: 'Sessions reaching it, of those who started', raw: true }])
      + '<p class="muted">Beat = its position in the opener’s script, then its name. '
      + '<span class="mono">_help</span> and <span class="mono">_wrong</span> beats are '
      + 'side branches (the instructor stepping in, or a move in the wrong direction), so '
      + 'a low count there is good news. A beat entered and left inside one update is not '
      + 'recorded.</p>'),
    await section('Where the unfinished ones stopped', async () =>
      table(quitRows, [
        { key: 'id', label: 'Opener' }, { key: 'beat', label: 'Beat' },
        { key: 'sessions', label: 'Sessions', num: true }])
      + '<p class="muted">Each unfinished session’s LAST beat — where they were when they '
      + 'left, or where they are now if the session is still open.</p>'),
  ];
}

// ============================================================ the guided scenarios
/* THE GUIDED SCENARIOS (owner, 2026-12-15: "Are you also going to include a section for the
 * scenarios some can see how far people get in them?"). A guided start (scenarios/start_*.js,
 * RD.FREE_PLAY_STARTS) files `guided_start` when the start button is pressed, `guided_row` the
 * first time each row of its list checks in that run (key `id:NN`, NN the row's number down the
 * whole list), and `guided_complete` once every row has checked. OPENED is the session_start
 * that loaded it (key = initial_state = the start id). All four counts come off blob5, the key,
 * so the funnel survives the daily rollup (index.js KEY_OF).
 *
 * THE TITLES AND ROW TEXT are copied because the Worker cannot load scenarios/. A copy can rot,
 * so `test/run_usage_page.js` compares it to RD.FREE_PLAY_STARTS and reddens on drift. A row
 * number past the list (a start re-authored after the row was written) prints bare. */
export const GUIDED_STARTS = {
  davis_besse: { title: "Davis-Besse, 1977", rows: [
    "The feed is lost: SG FEED (steam generator feed) reads NO FLOW.",
    "The MSIV (main steam isolation valve) shuts by itself.",
    "The relief valve (PORV) opens by itself and sticks.",
    "The reactor trips on low pressure.",
    "ECCS (emergency cooling) starts by itself.",
    "Press STOP on the ECCS card.",
    "The water boils.",
    "PRESSURIZER LEVEL climbs to 100 %.",
    "Close the PORV block valve:",
    "PRESSURIZER LEVEL drops to 99 %, then falls about 2 points an hour.",
    "When PRESSURIZER LEVEL is below 95 %, press ECCS START.",
    "When PRESSURIZER LEVEL is back at 100 %, press ECCS STOP.",
  ] },
  small_break_loca: { title: "Small-break LOCA", rows: [
    "A small pipe breaks in the coolant loop.",
    "Plant pressure and pressurizer level fall.",
    "The reactor trips; safety injection starts.",
    "The AFW (auxiliary feedwater) pumps start.",
    "The water boils.",
    "Press OFF on the RCP (reactor coolant pump) card.",
    "Steam dump card: press AUTO, type 135 in DUMP SETPOINT.",
    "Plant pressure follows steam pressure down.",
    "The accumulators inject.",
    "Plant pressure holds near 600 psi; steam pressure keeps falling.",
    "Subcooling and level return briefly.",
  ] },
  steam_break_inside: { title: "Steam break inside containment", rows: [
    "A 6-inch steam pipe breaks inside containment.",
    "The reactor trips; safety injection actuates.",
    "Click the MSIV (main steam isolation valve) on the steam line, then CONFIRM?.",
    "Spray starts (30 psig signal).",
    "Containment keeps rising with the MSIV shut.",
    "Leave AFW (auxiliary feed) running.",
    "Containment peaks near 49 psig.",
    "Containment falls under 45 psig.",
    "The PORV (relief valve) opens and stays open.",
    "Containment under 35 psig, falling.",
  ] },
  steam_break_outside: { title: "Steam break outside containment", rows: [
    "A 6-inch steam pipe breaks outside containment.",
    "REACTOR POWER nears 115 %; the reactor trips by itself.",
    "The turbine takes 0 % steam, yet STEAM FLOW stays near 300 gpm.",
    "Click the MSIV (main steam isolation valve) on the steam line, then CONFIRM? beside it within 3 s.",
    "STEAM FLOW drops under 100 gpm.",
    "If LETDOWN reads ISOLATED, press OPEN once PRESSURIZER LEVEL is above 20 %.",
    "SG PRESS rises; the ADV (atmospheric dump valve) opens by itself.",
    "AUX FEED WATER holds STEAM GENERATOR LEVEL near 35 %.",
    "PRIMARY PRESSURE is back at 2,200 psi; the plant is stable.",
  ] },
  three_mile_island: { title: "Three Mile Island", rows: [
    "The CONDENSATE POLISHER trips.",
    "PRIMARY PRESSURE spikes; the relief valve (PORV) opens by itself.",
    "The reactor trips by itself.",
    "ECCS (emergency cooling) starts by itself.",
    "Click the yellow tag above AFW FLOW, then the valve.",
    "Press STOP on the ECCS card.",
    "Water boils; pumps shake (cavitation).",
    "Press OFF on the RCP FLOW card.",
    "The core uncovers.",
    "The fuel is damaged.",
    "Close the PORV block valve:",
    "Press START on the ECCS card.",
    "PRESSURIZER LEVEL full, over 1,300 psi: press STOP.",
    "SUBCOOLING MARGIN falls to 0: press START.",
    "Open the PORV block valve.",
    "Margin over 50 °F, block valve open: press ON (RCP).",
    "CTMT H2 HI lit, or RCP on: close the block valve.",
    "Press AUTO under HEATER.",
    "Margin over 50 °F, level over 5 %: press STOP.",
    "Press ON on the RCP FLOW card.",
    "LETDOWN shut, level over 25 %: press OPEN.",
  ] },
};
const rowName = (id, i) => {
  const t = ((GUIDED_STARTS[id] || {}).rows || [])[i];
  return t ? i + ' · ' + t : String(i);
};

async function guidedSections(apiToken, since, versionWhere) {
  versionWhere = versionWhere || '';
  const failed = [];
  const errRows = (what) => (e) => {
    failed.push(what + ': ' + String((e && e.message) || e).slice(0, 200));
    return [];
  };
  const ids = Object.keys(GUIDED_STARTS).map(sqlStr).join(', ');
  const [opened, counts, funnel, perSession] = await Promise.all([
    sql(apiToken, `SELECT blob5 AS id, count(DISTINCT blob4) AS sessions
       FROM ${DATASET} WHERE blob1 = 'session_start' AND blob5 IN (${ids})
         AND blob2 <> 'dev' AND ${since}${versionWhere}
       GROUP BY id`).catch(errRows('opened')),
    sql(apiToken, `SELECT blob1 AS ev, blob5 AS id, count(DISTINCT blob4) AS sessions
       FROM ${DATASET} WHERE blob1 IN ('guided_start', 'guided_complete')
         AND blob2 <> 'dev' AND ${since}${versionWhere}
       GROUP BY ev, id`).catch(errRows('started/finished')),
    sql(apiToken, `SELECT blob5 AS k, count(DISTINCT blob4) AS sessions
       FROM ${DATASET} WHERE blob1 = 'guided_row' AND blob2 <> 'dev' AND ${since}${versionWhere}
       GROUP BY k`).catch(errRows('rows reached')),
    /* FURTHEST ROW, per session (critic 2026-12-15): the first rows tick on plant timing with no
     * player input (rows 0-2 inside 42 s on the outside break) and read near 100 % in the funnel,
     * so "how far did they get" is each session's HIGHEST row. Raw rows, max taken here. */
    sql(apiToken, `SELECT blob4 AS s, blob5 AS k
       FROM ${DATASET} WHERE blob1 = 'guided_row' AND blob2 <> 'dev' AND ${since}${versionWhere}
       LIMIT 20000`).catch(errRows('furthest row')),
  ]);

  const by = new Map();
  const get = (id) => {
    if (!by.has(id)) by.set(id, { opened: 0, started: 0, finished: 0, rows: new Map() });
    return by.get(id);
  };
  opened.forEach((r) => { get(String(r.id || '')).opened += num(r.sessions); });
  counts.forEach((r) => {
    const b = get(String(r.id || ''));
    if (r.ev === 'guided_start') b.started += num(r.sessions);
    else if (r.ev === 'guided_complete') b.finished += num(r.sessions);
  });
  funnel.forEach((r) => {
    const k = keyParts(r.k), i = Number(k.b);
    if (!isFinite(i)) return;
    get(k.id).rows.set(i, num(r.sessions));
  });
  const title = (id) => (GUIDED_STARTS[id] ? GUIDED_STARTS[id].title : id);
  const order = [...by.keys()].filter((id) => {
    const b = by.get(id);
    return b.opened || b.started || b.finished || b.rows.size;
  }).sort((a, b) => by.get(b).started - by.get(a).started || (title(a) < title(b) ? -1 : 1));

  const overview = order.map((id) => {
    const b = by.get(id);
    const rate = b.started ? Math.round((b.finished / b.started) * 100) : null;
    return { name: title(id), opened: b.opened, started: b.started, finished: b.finished,
      rate: rate == null ? '—' : pctBar(rate, rate + '%') };
  });
  /* EVERY AUTHORED ROW IS LISTED, reached or not: a row nobody reaches is the finding, and a
   * funnel that printed only the rows someone reached would hide it. Against the STARTERS, the
   * walkthrough funnel's rule. */
  const funnelRows = [];
  order.forEach((id) => {
    const b = by.get(id), n = ((GUIDED_STARTS[id] || {}).rows || []).length;
    const idx = new Set([...Array(n).keys(), ...b.rows.keys()]);
    [...idx].sort((x, y) => x - y).forEach((i) => {
      const s = b.rows.get(i) || 0;
      funnelRows.push({ name: title(id), row: rowName(id, i),
        bar: b.started ? pctBar((s / b.started) * 100, s + ' / ' + b.started) : pctBar(0, String(s)) });
    });
  });

  // ---- furthest row: each session's highest row in each scenario --------------
  const best = new Map();   // id -> Map(session -> highest row)
  perSession.forEach((r) => {
    const k = keyParts(r.k), i = Number(k.b);
    if (!isFinite(i)) return;
    if (!best.has(k.id)) best.set(k.id, new Map());
    const m = best.get(k.id), sid = String(r.s);
    if (!m.has(sid) || i > m.get(sid)) m.set(sid, i);
  });
  const furthestRows = [];
  order.forEach((id) => {
    const b = by.get(id), m = best.get(id) || new Map(), cnt = new Map();
    m.forEach((i) => cnt.set(i, (cnt.get(i) || 0) + 1));
    const none = Math.max(0, b.started - m.size);
    const cell = (n) => (b.started ? pctBar((n / b.started) * 100, n + ' / ' + b.started) : pctBar(0, String(n)));
    if (b.started) furthestRows.push({ name: title(id), row: 'no row checked', bar: cell(none) });
    [...cnt.keys()].sort((x, y) => x - y).forEach((i) => furthestRows.push({ name: title(id), row: rowName(id, i), bar: cell(cnt.get(i)) }));
  });

  const errNote = failed.length
    ? '<p class="err">' + failed.length + ' of the 4 guided-scenario queries failed, so the '
      + 'sections below are incomplete — this is NOT "no activity": '
      + failed.map((f) => '<span class="mono">' + esc(f) + '</span>').join(' · ') + '</p>'
    : '';
  return [
    errNote,
    await section('Guided scenarios opened, started, finished', async () =>
      table(overview, [
        { key: 'name', label: 'Scenario' },
        { key: 'opened', label: 'Opened', num: true },
        { key: 'started', label: 'Started', num: true },
        { key: 'finished', label: 'Finished', num: true },
        { key: 'rate', label: 'Finished, of started', raw: true }])
      + '<p class="muted">Counts are SESSIONS. <b>Opened</b> is the scenario loaded from Main '
      + 'Menu &gt; Scenarios; <b>Started</b> is its start button pressed; <b>Finished</b> is every '
      + 'row of its list checked at least once in one run.</p>'),
    await section('Rows reached — how far people get', async () =>
      table(funnelRows, [
        { key: 'name', label: 'Scenario' }, { key: 'row', label: 'Row' },
        { key: 'bar', label: 'Sessions reaching it, of those who started', raw: true }])
      + '<p class="muted">Row = its number down the scenario’s list, then its text. A row '
      + 'counts the first time the plant checks it in a run. The rows are not a strict sequence: '
      + 'some check on the plant’s own timing whatever the player does.</p>'),
    await section('Furthest row reached — where each run got to', async () =>
      table(furthestRows, [
        { key: 'name', label: 'Scenario' }, { key: 'row', label: 'Highest row checked' },
        { key: 'bar', label: 'Sessions, of those who started', raw: true }])
      + '<p class="muted">Each session counted once, at the HIGHEST-numbered row it checked. The '
      + 'opening rows check on the plant’s own timing, so this, not the table above, is how far '
      + 'people get. A session that ran a scenario twice counts at its best run.'
      + (perSession.length >= 20000 ? ' <span class="warn">⚠ Hit the 20,000-row cap: drawn from part of the window.</span>' : '')
      + '</p>'),
  ];
}

// ============================================================ failures injected
/* FAILURES THE PLAYER INJECTED (owner, 2026-12-15: "Add the failures injected table."), from the
 * Inject Failure tab only: a failure a guided start or a walkthrough fires is not a
 * `failure_inject` row (ui/app.js TEL.failureInject). Sessions off blob8 (the id column), so a
 * session that injected one failure three times counts once there and three times under
 * Injections. Names no double, so it is safe on a window with no rows.
 *
 * THE PLAIN NAMES are the Inject Failure tab's own (`display`, layers/control/pwr_control.js),
 * copied because the Worker cannot load layers/; `test/run_usage_page.js` reddens on drift. An
 * id not in the copy prints raw. */
export const FAILURE_NAMES = {
  stuck_porv_open: "PORV Stuck Open",
  porv_indicator_stuck_closed: "PORV Indicator Stuck Closed",
  loss_of_feedwater: "Loss of Main Feedwater",
  turbine_trip: "Turbine Trip",
  loss_of_offsite_power: "Loss of Offsite Power",
  station_blackout: "Station Blackout",
  sgtr: "Steam Generator Tube Rupture",
  rcp_seal_leak: "Reactor Coolant Pump Seal Leak",
  rcp_trip: "RCP Trip",
  loss_of_condenser_vacuum: "Loss of Circulating Water",
  degraded_hpi: "Degraded HPI",
  afw_failure: "Auxiliary Feedwater Failure",
  failure_to_scram: "Failure to Scram (ATWS)",
  condenser_air_leak: "Condenser Air Leak",
  cold_water_injection: "Cold Water Injection",
  stuck_open_spray: "Pressurizer Spray Stuck Open",
  failed_pzr_heaters: "Pressurizer Heaters Failed",
  sg_overfeed: "SG Overfeed / Overcooling",
  large_loca: "Small-break LOCA (cold leg)",
  continuous_rod_withdrawal: "Continuous Rod Withdrawal",
  stuck_rod_on_scram: "Control Rod Stuck on Scram",
  steam_line_break: "Main Steam Line Break (Downstream — MSIV Isolable)",
  steam_line_break_upstream: "Main Steam Line Break (Upstream of MSIV — Not Isolable)",
  tavg_sensor_failure: "Tavg Sensor Drifting",
  pzr_level_sensor_stuck: "Pressurizer Level Sensor Stuck",
  pzr_level_sensor_low: "Pressurizer Level Sensor Failed Low",
};

/* An Advanced instrument failure (coordinator, 2026-12-15: player-chosen, so counted) arrives as
 * `instr.<mode>.<instrument id>` (ui/app.js advFailAction). The instrument id prints as sent: the
 * Worker has no copy of the instrument labels. */
function failureName(id) {
  const m = /^instr\.([a-z]+)\.(.+)$/.exec(id);
  if (m) return 'Instrument failure: ' + m[2] + ' (' + m[1] + ')';
  return FAILURE_NAMES[id] || id || '(none)';
}

async function failureSection(apiToken, since, versionWhere) {
  versionWhere = versionWhere || '';
  return section('Failures injected', async () => {
    const rows = await sql(apiToken, `SELECT blob8 AS id, count(DISTINCT blob4) AS sessions,
            sum(_sample_interval) AS n
       FROM ${DATASET} WHERE blob1 = 'failure_inject' AND blob2 <> 'dev' AND ${since}${versionWhere}
       GROUP BY id`);
    const out = rows.map((r) => {
      const id = String(r.id || '');
      return { name: failureName(id), sessions: num(r.sessions), n: num(r.n) };
    }).sort((a, b) => b.sessions - a.sessions || b.n - a.n || (a.name < b.name ? -1 : 1));
    return (out.length ? table(out, [
      { key: 'name', label: 'Failure' },
      { key: 'sessions', label: 'Sessions', num: true },
      { key: 'n', label: 'Injections', num: true }])
      : '<p class="muted">No failures injected in this window.</p>')
      + '<p class="muted">From the Inject Failure tab only, its Advanced instrument failure panel '
      + 'included; a failure a guided scenario or a '
      + 'walkthrough fires is not counted. Moving a slider on a failure already active is not '
      + 'a new injection. Most-tried first.</p>';
  });
}

// ============================================================ the first 60 seconds
/* "THE FIRST 60 SECONDS" (#797 item 7). Half of all sessions are short (item 6's
 * histogram above), so the opening minute is the closest thing on this page to an
 * onboarding diagnostic: what a visitor touches first, and how far they get before they
 * decide whether to stay.
 *
 * THE CLOCK: double5 (t_page), not double6 (t_session). The two agree inside the first
 * minute unless the visitor reloaded within it — rare, and not what this section is
 * trying to catch. The deciding fact is HISTORY, not correctness: double5/t_page has
 * been on the wire since COLUMNS_SINCE (2026-08-11); double6/t_session — the
 * technically better clock, because it survives a reload — has accrued only about a
 * day of rows as of this writing (2026-09-21; the client-side path that populates it
 * reliably reached production long after the column itself was added, per index.js's
 * column map). Built on t_session today, this section would report on one day of
 * traffic for months. `historyNote` below says so on the page rather than leaving a
 * reader to assume otherwise.
 *
 * Guarded exactly as every other double5/6/7 query on this page already is:
 * `timestamp >= COLUMNS_SINCE` (a pre-column row reads back 0, not absent — cfapi.js's
 * header) and `double5 >= 0` (the -1 "not reported" sentinel). Also restricted to
 * `double5 <= 60`: nothing past the first minute answers "what happens in the first 60
 * seconds", and narrowing in SQL keeps row volume down without a LIMIT that could
 * silently truncate a busy window the way the time-on-step query's LIMIT 20000 could.
 *
 * SUB-SECOND ORDERING IS NOT AVAILABLE — double5 is stored to the nearest second, so
 * two events in the same second are unordered here, and "first" among a tie is
 * whichever row the result happens to return first. Nothing below depends on which. */
async function firstMinuteSection(apiToken, since, versionWhere) {
  versionWhere = versionWhere || '';
  const failed = [];
  const errRows = (what) => (e) => {
    failed.push(what + ': ' + String((e && e.message) || e).slice(0, 200));
    return [];
  };

  const [totalRows, cmdRows, panelRows] = await Promise.all([
    sql(apiToken, `SELECT count(DISTINCT blob4) AS sessions
        FROM ${DATASET} WHERE blob2 <> 'dev' AND ${since}${versionWhere} AND timestamp >= ${COLUMNS_SINCE}`)
      .catch(errRows('total sessions')),
    sql(apiToken, `SELECT blob4 AS session, blob5 AS action, double5 AS t
        FROM ${DATASET} WHERE blob1 = 'command' AND blob2 <> 'dev' AND ${since}${versionWhere}
          AND timestamp >= ${COLUMNS_SINCE} AND double5 >= 0 AND double5 <= 60
        LIMIT 20000`)
      .catch(errRows('first-minute commands')),
    sql(apiToken, `SELECT blob4 AS session, blob5 AS panel, double5 AS t
        FROM ${DATASET} WHERE blob1 = 'panel_open' AND blob2 <> 'dev' AND ${since}${versionWhere}
          AND timestamp >= ${COLUMNS_SINCE} AND double5 >= 0 AND double5 <= 60
        LIMIT 20000`)
      .catch(errRows('first-minute panels')),
  ]);

  const totalSessions = num(totalRows[0] && totalRows[0].sessions);

  // The earliest row per session — "first wins, a same-second tie is whichever the
  // result returns first", exactly the limit the header above states plainly.
  function firstBySession(rows, labelKey) {
    const best = new Map();
    rows.forEach((r) => {
      const s = String(r.session || '');
      const t = num(r.t);
      const cur = best.get(s);
      if (!cur || t < cur.t) best.set(s, { t, label: String(r[labelKey] || '(none)') });
    });
    return best;
  }
  // Same {n of total, as a bar} shape as `bucketRow` above, but the label is the thing
  // itself (an action/panel name) rather than a span bucket, and kept as a separate
  // function so renaming one column never reshapes the other's.
  function namedRow(label, n, total) {
    const pct = total ? (n / total) * 100 : 0;
    return { name: label, sessions: n, bar: pctBar(pct, n + ' / ' + total) };
  }
  function rankRows(best, total) {
    const tally = new Map();
    best.forEach((v) => tally.set(v.label, (tally.get(v.label) || 0) + 1));
    return [...tally.keys()].sort((a, b) => tally.get(b) - tally.get(a))
      .map((label) => namedRow(label, tally.get(label), total));
  }

  const cmdRankRows = rankRows(firstBySession(cmdRows, 'action'), totalSessions);
  const panelRankRows = rankRows(firstBySession(panelRows, 'panel'), totalSessions);

  /* HOW FAR — touches (commands + panel opens) inside the first 60 seconds, per
   * session. A session that touched NOTHING is a real category and stays visible as
   * bucket 0: `totalSessions` (every session in the window, from the COLUMNS_SINCE-
   * guarded count above) is the denominator throughout, and `touched.size` is
   * SUBTRACTED from it for bucket 0 rather than the rest of the table assuming a
   * smaller population — same "denominator is everyone who started" convention the
   * step funnel above already uses. */
  const touched = new Map();
  const addTouch = (s) => touched.set(s, (touched.get(s) || 0) + 1);
  cmdRows.forEach((r) => addTouch(String(r.session || '')));
  panelRows.forEach((r) => addTouch(String(r.session || '')));
  const TOUCH_BUCKETS = [
    { min: 1, max: 1, label: '1' }, { min: 2, max: 3, label: '2-3' },
    { min: 4, max: 7, label: '4-7' }, { min: 8, max: Infinity, label: '8+' },
  ];
  const touchCounts = TOUCH_BUCKETS.map(() => 0);
  touched.forEach((n) => {
    const i = TOUCH_BUCKETS.findIndex((b) => n >= b.min && n <= b.max);
    if (i >= 0) touchCounts[i]++;
  });
  const zeroTouch = Math.max(0, totalSessions - touched.size);
  const farRows = [bucketRow('0 — touched nothing', zeroTouch, totalSessions)]
    .concat(TOUCH_BUCKETS.map((b, i) => bucketRow(b.label, touchCounts[i], totalSessions)));

  const errNote = failed.length
    ? '<p class="err">' + failed.length + ' of the 3 first-minute queries failed: '
      + failed.map((f) => '<span class="mono">' + esc(f) + '</span>').join(' · ') + '</p>'
    : '';

  const historyNote = '<p class="muted">Clock: <span class="mono">t_page</span> (seconds '
    + 'since page load), 1-second resolution, no sub-second ordering, sessions back to '
    + '2026-08-11. The reload-safe alternative (<span class="mono">t_session</span>) has '
    + 'only about a day of history behind it as of this writing and would show almost '
    + 'nothing over the windows above — this section moves to it once that changes.</p>';

  return [
    errNote,
    await section('First control touched — the first 60 seconds', async () => table(cmdRankRows,
      [{ key: 'name', label: 'Action' }, { key: 'sessions', label: 'Sessions', num: true },
       { key: 'bar', label: 'Share of all sessions in this window', raw: true }])
      + '<p class="muted">The first <span class="mono">command</span> event each session '
      + 'sent, inside its first 60 seconds — against everyone in this window, not only '
      + 'those who touched something.</p>' + historyNote),
    await section('First panel opened — the first 60 seconds', async () => table(panelRankRows,
      [{ key: 'name', label: 'Panel' }, { key: 'sessions', label: 'Sessions', num: true },
       { key: 'bar', label: 'Share of all sessions in this window', raw: true }])
      + '<p class="muted">The first panel each session opened, inside its first 60 '
      + 'seconds.</p>'),
    await section('How far in 60 seconds', async () => table(farRows,
      [{ key: 'bucket', label: 'Touches' }, { key: 'sessions', label: 'Sessions', num: true },
       { key: 'bar', label: 'Share of all sessions in this window', raw: true }])
      + '<p class="muted">Controls pressed plus panels opened, summed, inside the first '
      + '60 seconds of the session. <b>0 is a real category</b> — a session that never '
      + 'touched anything in its first minute, not a session this query missed.</p>'),
  ];
}

// =============================================== the sections moved from analytics.js
// Moved VERBATIM (#674, owner: "move some of the feature tracking from the statistics
// page ... to this new feature tracking page"). Their comments came with them, because
// each one records a trap that is still true.
async function simSections(apiToken, since, versionWhere) {
  versionWhere = versionWhere || '';
  return Promise.all([
    /* TIME PER SESSION. Reported as a MEDIAN first and a mean second, because the mean
     * here is close to meaningless: the live data contains a tab left open 11h 34m, and
     * one of those drags an average across a handful of real sessions into nonsense.
     *
     * Every figure is a FLOOR built from two independent lower bounds per session — the
     * span of write times, and the client's own clock at its last event. Neither can
     * overstate: the write span misses everything inside a single batch (measured: two
     * real sessions of 6 and 4 events span 00:00 while the player was there at least
     * 6 s), and the client clock restarts at 0 on a reload. The larger of the two is
     * the best available lower bound, and it measures a tab being OPEN, not play.
     */
    /* THE POPULATION IS ALREADY EVERY SESSION, NOT ONLY ENDED ONES (#797 item 6). This
     * query groups on blob4 over the WHOLE event stream — no `blob1 = 'session_end'`
     * filter — so a tab left open (which never writes an end row) still contributes its
     * write span. That matters because `tools/site_report.js`'s separate `usage_length`
     * query DOES filter to `session_end` only, and reporting THAT figure as "time per
     * session" is what produced the wrong p50 1.9min the owner had to be corrected on —
     * the biased-short population is a real, already-happened mistake, just not one that
     * lived on this page. Named here so the next person does not "fix" this query to
     * match that one. */
    section('Time per session', async () => {
      const spans = await sql(apiToken, `SELECT blob4 AS session,
              min(timestamp) AS first_seen, max(timestamp) AS last_seen
         FROM ${DATASET} WHERE blob2 <> 'dev' AND ${since}${versionWhere} GROUP BY session`);
      if (!spans.length) return '<p class="muted">(none)</p>';

      // The client clock is a separate query and only exists post-column; absent, the
      // write span stands alone. Naming double5 with no qualifying row is a 422.
      let lastBy = {};
      try {
        const probe = await sql(apiToken, `SELECT count() AS n FROM ${DATASET}
            WHERE ${since} AND timestamp >= ${COLUMNS_SINCE}${versionWhere}`);
        if (num(probe[0] && probe[0].n) > 0) {
          // double6 is t_session — seconds since the session id was MINTED, which
          // survives a reload. double5/t_page is seconds since PAGE LOAD and resets on
          // every reload, making it a weaker floor than the design intends (#same bug
          // as sessions.js's detail query, which already reads double6 correctly).
          (await sql(apiToken, `SELECT blob4 AS session, max(double6) AS t_last
              FROM ${DATASET} WHERE blob2 <> 'dev' AND ${since}
                AND timestamp >= ${COLUMNS_SINCE}${versionWhere} GROUP BY session`))
            .forEach((r) => { lastBy[r.session] = num(r.t_last); });
        }
      } catch (e) { lastBy = {}; }

      const secs = spans.map((r) => {
        const t = (s) => Date.parse(String(s || '').trim().replace(' ', 'T') + 'Z');
        const write = (t(r.last_seen) - t(r.first_seen)) / 1000;
        return Math.max(isFinite(write) && write > 0 ? write : 0, lastBy[r.session] || 0);
      }).sort((a, b) => a - b);

      /* PERCENTILES, RESTATED (#797 item 6 defect 1's fix): p50/p75/p95/max off the SAME
       * `quantile()` this page already uses for time-on-step, over the SAME `secs`
       * population the histogram below reads — one array, two views of it, so the two
       * can never silently disagree on what they are counting. Mean is dropped rather
       * than kept alongside: the comment this replaced already called it "close to
       * meaningless" (one long-open tab drags it), and the histogram below shows the
       * shape a single mean could never have. */
      const p50 = quantile(secs, 0.5), p75 = quantile(secs, 0.75), p95 = quantile(secs, 0.95);
      const tiles = '<div class="tiles">'
        + '<div class="tile"><div class="v">' + esc(dur(p50)) + '</div><div class="k">p50</div></div>'
        + '<div class="tile"><div class="v">' + esc(dur(p75)) + '</div><div class="k">p75</div></div>'
        + '<div class="tile"><div class="v">' + esc(dur(p95)) + '</div><div class="k">p95</div></div>'
        + '<div class="tile"><div class="v">' + esc(dur(secs[secs.length - 1])) + '</div><div class="k">Max</div></div>'
        + '<div class="tile"><div class="v">' + secs.length + '</div><div class="k">Sessions</div></div>'
        + '</div>';

      /* THE HISTOGRAM (#797 item 6 defect 2's fix). Percentiles alone hid a BIMODAL
       * shape — a cluster of sessions whose every event landed in one write batch
       * (span exactly 0) sitting beside a long tail out to hours — and p50 over that mix
       * reads as one typical session when there is no such thing. The zero-span row is
       * drawn FIRST and separately from DURATION_BUCKETS (see its header): it is a floor
       * artefact ("all events arrived in one batch"), not proof of an instant visit, and
       * folding it into "<1m" would claim precision the data does not have. */
      const zeroCount = secs.filter((s) => s <= 0).length;
      const bucketCounts = DURATION_BUCKETS.map(() => 0);
      secs.forEach((s) => { const i = bucketDurationIdx(s); if (i >= 0) bucketCounts[i]++; });
      const histRows = [bucketRow('0s (single batch)', zeroCount, secs.length)]
        .concat(DURATION_BUCKETS.map((b, i) => bucketRow(b.label, bucketCounts[i], secs.length)));

      return tiles
        + table(histRows, [
          { key: 'bucket', label: 'Span' }, { key: 'sessions', label: 'Sessions', num: true },
          { key: 'bar', label: 'Share of sessions in this window', raw: true }])
        + '<p class="muted">A FLOOR, and time a TAB WAS OPEN rather than time spent '
        + 'playing — the tail is usually a tab someone left. <b>A span of 0 means every '
        + 'event this session sent landed in the same write batch</b> — a gap in what the '
        + 'floor can measure, not evidence the visit was instantaneous. Trust the shape '
        + 'over any single figure: this distribution is not one typical session, it is '
        + 'two populations (a batch-floor cluster and a long tail) that a mean or a '
        + 'lone median would blend into a number neither describes.</p>';
    }),
    section('Sessions by starting condition', async () => table(
      (await sql(apiToken, `SELECT blob5 AS initial_state, count(DISTINCT blob4) AS sessions
         FROM ${DATASET} WHERE blob1 = 'session_start' AND blob2 <> 'dev' AND ${since}${versionWhere}
         GROUP BY initial_state ORDER BY sessions DESC`))
        .map((r) => ({ initial_state: r.initial_state || '(none)', sessions: num(r.sessions) })),
      [{ key: 'initial_state', label: 'Starting condition' },
       { key: 'sessions', label: 'Sessions', num: true }])),
    section('How far through a startup they get', async () => table(
      (await sql(apiToken, `SELECT double3 AS mode, count(DISTINCT blob4) AS sessions
         FROM ${DATASET} WHERE blob1 = 'plant_mode' AND blob2 <> 'dev' AND ${since}${versionWhere}
         GROUP BY mode ORDER BY mode DESC`))
        .map((r) => ({ mode: 'Mode ' + num(r.mode), sessions: num(r.sessions) })),
      [{ key: 'mode', label: 'Reached' }, { key: 'sessions', label: 'Sessions', num: true }])),
    section('Most-used controls', async () => table(
      (await sql(apiToken, `SELECT blob5 AS action, sum(_sample_interval) AS uses,
              count(DISTINCT blob4) AS sessions
         FROM ${DATASET} WHERE blob1 = 'command' AND blob2 <> 'dev' AND ${since}${versionWhere}
         GROUP BY action ORDER BY uses DESC LIMIT 20`))
        .map((r) => ({ action: r.action || '(none)', uses: num(r.uses), sessions: num(r.sessions) })),
      [{ key: 'action', label: 'Action' }, { key: 'uses', label: 'Uses', num: true },
       { key: 'sessions', label: 'Sessions', num: true }])),
    /* Controls the plant REFUSED. TWO guards, and neither is optional: `double7 >= 0`
     * drops clients that had no opinion, and `timestamp >= COLUMNS_SINCE` drops rows
     * written before the column existed — those read back as 0, not -1, so the sentinel
     * cannot see them and they would be counted as "allowed" (see cfapi.js). The rate
     * matters more than the count — 40 refusals out of 41 presses is a control nobody
     * can use, 40 out of 4000 is an interlock doing its job — so the denominator comes
     * from the same query rather than by eye, and both guards apply to it too.
     *
     * DENOMINATOR CAVEAT, stated on the page: this counts presses that went through the
     * command dispatcher. `play`, `reset`, `start_scenario` and the URL-bootstrap paths
     * call service.handleCommand directly and emit nothing, so they are in neither column. */
    section('Controls people try but cannot use', async () => {
      /* `blob2 <> 'dev'` excludes hand-made probes. The dev channel never reaches this
       * dataset from a real visitor — a local checkout has no endpoint and sends
       * nothing — so a dev row is always someone testing the pipeline by hand. It is
       * filtered HERE and not in the sections above because this view reports a RATE:
       * one synthetic row among hundreds cannot move a ranking, but it can and did read
       * as "rod_nudge, 100 % refused, a control nobody can use". */
      const rows = await sql(apiToken, `SELECT blob5 AS action, blob7 AS code,
              sum(_sample_interval) AS presses,
              sumIf(_sample_interval, double7 = 1) AS refused,
              count(DISTINCT blob4) AS sessions
         FROM ${DATASET} WHERE blob1 = 'command' AND double7 >= 0
              AND blob2 <> 'dev'
              AND timestamp >= ${COLUMNS_SINCE} AND ${since}${versionWhere}
         GROUP BY action, code ORDER BY refused DESC LIMIT 25`);
      const shown = rows.filter((r) => num(r.refused) > 0).map((r) => ({
        action: r.action || '(none)',
        code: r.code || '—',
        refused: num(r.refused),
        presses: num(r.presses),
        rate: num(r.presses) ? Math.round((num(r.refused) / num(r.presses)) * 100) + '%' : '—',
        sessions: num(r.sessions),
      }));
      return table(shown, [
        { key: 'action', label: 'Action' }, { key: 'code', label: 'Why' },
        { key: 'refused', label: 'Refused', num: true }, { key: 'presses', label: 'Presses', num: true },
        { key: 'rate', label: 'Rate', num: true }, { key: 'sessions', label: 'Sessions', num: true }])
        + '<p class="muted">Of presses that went through the command dispatcher — '
        + '<span class="mono">play</span>, <span class="mono">reset</span> and scenario '
        + 'starts bypass it and are in neither column. Rows from clients older than the '
        + 'column are excluded rather than counted as “not refused”.</p>';
    }),
    section('Panels opened', async () => table(
      (await sql(apiToken, `SELECT blob5 AS panel, sum(_sample_interval) AS opens,
              count(DISTINCT blob4) AS sessions
         FROM ${DATASET} WHERE blob1 = 'panel_open' AND blob2 <> 'dev' AND ${since}${versionWhere}
         GROUP BY panel ORDER BY opens DESC LIMIT 20`))
        .map((r) => ({ panel: r.panel || '(none)', opens: num(r.opens), sessions: num(r.sessions) })),
      [{ key: 'panel', label: 'Panel' }, { key: 'opens', label: 'Opens', num: true },
       { key: 'sessions', label: 'Sessions', num: true }])),
  ]);
}
