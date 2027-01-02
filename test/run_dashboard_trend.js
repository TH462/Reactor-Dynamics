/*
 * run_dashboard_trend.js — the Visitors page (worker/src/analytics.js) and the Health page (health.js), rendered over a
 * fake store and a fake Cloudflare. Rewritten 2026-12-23 with the pages: the old bar and line charts of render.js are
 * gone (charts.js draws now, run_dashboard_home.js checks it), so their geometry checks went with them. What the old
 * file proved about the NUMBERS is asked again here: closed days from the store, today live and unfinished, a missing
 * day never a zero, a rounded count marked with its own step, no comparison against a period that is not whole, bots
 * out, caps and failures said.
 *
 * node test/run_dashboard_trend.js [--inject=<name>] [--list-injections]
 */
'use strict';
var path = require('path');
var fs = require('fs');

var BOLD = '\x1b[1m', RED = '\x1b[31m', GREEN = '\x1b[32m', RST = '\x1b[0m';
var nPass = 0, nFail = 0;
function ck(name, cond, note) {
  var ok = !!cond;
  if (ok) nPass++; else nFail++;
  console.log((ok ? '  ' + GREEN + 'PASS' + RST + '  ' : '  ' + RED + 'FAIL' + RST + '  ') + name +
    (note ? '  -- ' + note : ''));
  return ok;
}
function head(s) { console.log('\n' + BOLD + s + RST); }

// ---------------------------------------------------------------- the D1 stub
// Identical shape to run_dashboard_stats.js's stub (prepare/bind/all over an interpreter
// that understands exactly the statements stats.js issues). Not shared code — each gate in
// this repo is self-contained — but deliberately the SAME interpreter, so a divergence here
// would itself be a defect worth finding.
function makeDb() {
  var tables = { traffic_daily: [], usage_daily: [], rollup_runs: [] };

  function lit(tok, args, i) {
    if (tok === '?') return { v: args[i.n++] };
    var m = /^'(.*)'$/.exec(tok);
    if (m) return { v: m[1] };
    if (/^-?\d+$/.test(tok)) return { v: Number(tok) };
    throw new Error('D1 stub: unparseable value ' + tok);
  }
  function parse(sql) {
    var s = String(sql).replace(/\s+/g, ' ').trim();
    var m = /^SELECT (.+?) FROM (\w+)(.*)$/i.exec(s);
    if (!m) throw new Error('D1 stub understands SELECT only: ' + s.slice(0, 60));
    var rest = m[3] || '';
    var mw = / WHERE (.+?)(?= GROUP BY | ORDER BY | LIMIT |$)/i.exec(rest);
    var mg = / GROUP BY (.+?)(?= ORDER BY | LIMIT |$)/i.exec(rest);
    var mo = / ORDER BY (\w+) (ASC|DESC)/i.exec(rest);
    var ml = / LIMIT (\?|\d+)/i.exec(rest);
    return {
      sel: m[1].split(',').map(function (x) { return x.trim(); }),
      table: m[2],
      where: mw ? mw[1].split(/ AND /i).map(function (x) { return x.trim(); }) : [],
      group: mg ? mg[1].split(',').map(function (x) { return x.trim(); }) : null,
      order: mo ? { col: mo[1], dir: mo[2].toUpperCase() } : null,
      limit: ml ? ml[1] : null,
    };
  }
  function run(sql, args) {
    var q = parse(sql);
    var rows = tables[q.table];
    if (!rows) throw new Error('D1 stub: no such table ' + q.table);
    var i = { n: 0 };
    q.where.forEach(function (c) {
      var mc = /^(\w+) (>=|<=|=|<|>) (.+)$/.exec(c);
      if (!mc) throw new Error('D1 stub: unparseable WHERE ' + c);
      var col = mc[1], op = mc[2], val = lit(mc[3], args, i).v;
      rows = rows.filter(function (r) {
        var a = r[col];
        if (op === '=') return String(a) === String(val);
        if (op === '>=') return String(a) >= String(val);
        if (op === '<=') return String(a) <= String(val);
        if (op === '>') return String(a) > String(val);
        return String(a) < String(val);
      });
    });
    var items = q.sel.map(function (x) {
      var ma = /^(MIN|MAX|SUM)\((\w+)\) AS (\w+)$/i.exec(x);
      if (ma) return { fn: ma[1].toUpperCase(), col: ma[2], as: ma[3] };
      var mp = /^(\w+) AS (\w+)$/.exec(x);
      if (mp) return { fn: null, col: mp[1], as: mp[2] };
      throw new Error('D1 stub: unparseable select item ' + x);
    });
    var hasAgg = items.some(function (it) { return it.fn; });
    function fold(group) {
      var out = {};
      items.forEach(function (it) {
        if (!it.fn) { out[it.as] = group.length ? group[0][it.col] : null; return; }
        var vals = group.map(function (r) { return r[it.col]; })
          .filter(function (v) { return v != null && v !== ''; });
        if (!vals.length) { out[it.as] = null; return; }
        if (it.fn === 'SUM') out[it.as] = vals.reduce(function (a, b) { return a + Number(b); }, 0);
        else if (it.fn === 'MIN') out[it.as] = vals.slice().sort()[0];
        else out[it.as] = vals.slice().sort(function (a, b) {
          return (Number(a) - Number(b)) || String(a).localeCompare(String(b)); }).pop();
      });
      return out;
    }
    var res;
    if (q.group) {
      var buckets = new Map();
      rows.forEach(function (r) {
        var k = q.group.map(function (c) { return String(r[c]); }).join('|#|');
        if (!buckets.has(k)) buckets.set(k, []);
        buckets.get(k).push(r);
      });
      res = Array.from(buckets.values()).map(fold);
    } else if (hasAgg) {
      res = [fold(rows)];
    } else {
      res = rows.map(function (r) { return fold([r]); });
    }
    if (q.order) {
      var d = q.order.dir === 'DESC' ? -1 : 1;
      res.sort(function (a, b) { return d * ((Number(a[q.order.col]) || 0) - (Number(b[q.order.col]) || 0)); });
    } else {
      res.sort(function (a, b) { return String(a.day) < String(b.day) ? -1 : 1; });
    }
    if (q.limit != null) {
      var lim = q.limit === '?' ? Number(args[i.n++]) : Number(q.limit);
      res = res.slice(0, lim);
    }
    return { results: res };
  }
  return {
    prepare: function (sql) {
      function mk(args) {
        return {
          bind: function () { return mk(Array.prototype.slice.call(arguments)); },
          all: function () { return Promise.resolve(run(sql, args)); },
        };
      }
      return mk([]);
    },
    _ins: function (t, row) { tables[t].push(row); return this; },
  };
}
function traffic(db, day, country, pageloads, visits, si, bot) {
  db._ins('traffic_daily', {
    day: day, country: country, referrer_host: '', referrer_kind: 'direct', path: '/',
    device: 'desktop', browser: 'Chrome', os: 'Windows', nav_type: 'navigate',
    bot: bot ? 1 : 0, pageloads: pageloads, visits: visits, sample_interval: si,
  });
}
function ran(db, day, rows, coarse, note) {
  db._ins('rollup_runs', { day: day, ran_at: day + 'T05:10:00Z', traffic_rows: rows,
    usage_rows: 0, coarse: coarse, note: note || '' });
}

/* THE FIXTURE. "Today" is pinned at 2026-09-18 (below), so the store — 2026-08-25 through
 * 2026-09-17 — always ends YESTERDAY relative to it, the same shape run_dashboard_stats.js
 * seeds, shifted seven days earlier so the two fixtures can be read side by side. One of
 * each kind of day, placed where each check needs it:
 *
 *   2026-08-25         clean, 10 pageloads / 6 visits          (the store's first day)
 *   2026-08-26         clean, 8/5 (+ an excluded bot day)
 *   2026-08-27         REAL ZERO — ran, nobody came
 *   2026-08-28         COARSE — France, rounded to the nearest 10 (sample_interval 10)
 *   2026-08-29         clean, US 9/4 + France 3/1
 *   2026-08-30         UNCAPTURED — no rollup_runs row at all (the cron never fired)
 *   2026-08-31         MISSING — ran, but recorded a traffic failure
 *   2026-09-01..09-07  clean, 4 landing visits / day (8 pageloads)          — week A
 *   2026-09-08..09-14  clean, 7 landing visits / day (14 pageloads)        — week B
 *   2026-09-15..09-17  REAL ZERO — ran, dead
 *   2026-09-18         TODAY — no rollup row; comes live from Cloudflare (11 pageloads,
 *                      7 visits, from TODAY_LIVE below)
 */
function seed() {
  var db = makeDb();
  traffic(db, '2026-08-25', 'United States', 10, 6, 1, 0); ran(db, '2026-08-25', 1, 1);
  traffic(db, '2026-08-26', 'United States', 8, 5, 1, 0);
  traffic(db, '2026-08-26', 'United States', 500, 400, 1, 1);
  ran(db, '2026-08-26', 2, 1);
  ran(db, '2026-08-27', 0, 1);
  traffic(db, '2026-08-28', 'France', 20, 10, 10, 0);
  ran(db, '2026-08-28', 1, 10, 'coarse:10');
  traffic(db, '2026-08-29', 'United States', 9, 4, 1, 0);
  traffic(db, '2026-08-29', 'France', 3, 1, 1, 0);
  ran(db, '2026-08-29', 2, 1);
  ran(db, '2026-08-31', 0, 1, 'traffic failed: upstream 500');
  for (var i = 1; i <= 14; i++) {
    var day = '2026-09-' + (i < 10 ? '0' + i : i);
    var v = i <= 7 ? 4 : 7;
    traffic(db, day, 'United States', v * 2, v, 1, 0);
    ran(db, day, 1, 1);
  }
  ran(db, '2026-09-15', 0, 1); ran(db, '2026-09-16', 0, 1); ran(db, '2026-09-17', 0, 1);
  /* THE STORED-KIND CASE (#764 final round): a referrer that recomputing from the host
   * ALONE gets wrong. `referrerKind('preview.example.net', null)` returns 'external' — it
   * matches neither the reactordynamics.com nor the *.pages.dev suffix rule — but the
   * STORED kind, computed at rollup time with the real requestHost in hand, is 'internal'
   * (a preview deployment referring to itself). Country 'Canada' so this row cannot be
   * mistaken for the plain United-States traffic other checks total exactly. */
  db._ins('traffic_daily', { day: '2026-09-03', country: 'Canada', referrer_host: 'preview.example.net',
    referrer_kind: 'internal', path: '/preview', device: 'desktop', browser: 'Chrome',
    os: 'Windows', nav_type: 'navigate', bot: 0, pageloads: 5, visits: 2, sample_interval: 1 });
  return db;
}

/* DEEP-LINK LANDINGS FIXTURES (#795 follow-up) — their OWN, ISOLATED databases, not rows
 * added to the shared `seed()` store above. Every day in that store is already load-
 * bearing for an exact sum somewhere in this file (checks 1-2's period-over-period delta
 * alone spans 2026-09-05..2026-09-18 — the "prior 7 days" plus the default window — and
 * combined with checks 1/10/13/20a's 2026-09-01..2026-09-07 and check 20c's
 * 2026-08-25..2026-08-31, there is no day left that is not part of some exact total).
 * Same idiom check 19 already uses for the empty-store case: a fresh `makeDb()` and a
 * direct `A.analyticsPage()` call rather than the shared `renderPage()` helper. */
function seedDeepLinkClosed() {
  var d = makeDb();
  // One DIRECT non-home landing (the bookmark case — must count) and one EXTERNAL one
  // (search discovery of a subpage — must NOT), on a day that never reaches "today".
  d._ins('traffic_daily', { day: '2026-09-09', country: 'Australia', referrer_host: '',
    referrer_kind: 'direct', path: '/ui/shell', device: 'desktop', browser: 'Chrome',
    os: 'Windows', nav_type: 'navigate', bot: 0, pageloads: 6, visits: 5, sample_interval: 1 });
  d._ins('traffic_daily', { day: '2026-09-09', country: 'Australia', referrer_host: 'www.google.com',
    referrer_kind: 'external', path: '/about', device: 'desktop', browser: 'Chrome',
    os: 'Windows', nav_type: 'navigate', bot: 0, pageloads: 1, visits: 1, sample_interval: 1 });
  d._ins('rollup_runs', { day: '2026-09-09', ran_at: '2026-09-09T05:10:00Z', traffic_rows: 2,
    usage_rows: 0, coarse: 0, note: '' });
  return d;
}
// A window that DOES reach "today" (2026-09-18, per FAKE_NOW below), so the closed side
// combines with `DEEPLINK_LIVE`'s canned Cloudflare batch (a direct home row, a direct
// non-home row, and an external non-home row) through the SAME merge.
function seedDeepLinkLive() {
  var d = makeDb();
  d._ins('traffic_daily', { day: '2026-09-17', country: 'United States', referrer_host: '',
    referrer_kind: 'direct', path: '/', device: 'desktop', browser: 'Chrome', os: 'Windows',
    nav_type: 'navigate', bot: 0, pageloads: 14, visits: 7, sample_interval: 1 });
  d._ins('rollup_runs', { day: '2026-09-17', ran_at: '2026-09-17T05:10:00Z', traffic_rows: 1,
    usage_rows: 0, coarse: 0, note: '' });
  return d;
}

/* DEEP-LINK LANDINGS, PLOTTED PER DAY (owner, 2026-09-20: "show that per day and plot it on
 * the main plot"). An isolated fixture, own dates, well clear of "today" (2026-09-18) so
 * every day here is CLOSED and the assertions do not have to reason about a live merge —
 * that half is already proven by check 23b above. One of each kind of day this new reader
 * has to tell apart, same convention section 3/4's `dailyTotals` fixture uses:
 *   day 1  2 deep-link landings (plus a same-day home landing that must not count)
 *   day 2  a REAL ZERO for deep-link landings — every landing that day is the homepage
 *   day 3  exactly 1 deep-link landing — the "must still read at a value of 1" case
 *   day 4  UNCAPTURED — no rollup_runs row at all
 *   day 5..n  filler clean days (no deep-link landings), so a >14-day request has real
 *             content past the boundary without inventing more deep-link cases than above */
function seedDeepLinkByDay(nDays) {
  var d = makeDb();
  traffic(d, '2026-09-01', 'United States', 4, 2, 1, 0);
  d._ins('traffic_daily', { day: '2026-09-01', country: 'United States', referrer_host: '',
    referrer_kind: 'direct', path: '/ui/shell', device: 'desktop', browser: 'Chrome',
    os: 'Windows', nav_type: 'navigate', bot: 0, pageloads: 4, visits: 2, sample_interval: 1 });
  ran(d, '2026-09-01', 2, 1);
  traffic(d, '2026-09-02', 'United States', 10, 6, 1, 0);
  ran(d, '2026-09-02', 1, 1);
  d._ins('traffic_daily', { day: '2026-09-03', country: 'United States', referrer_host: '',
    referrer_kind: 'direct', path: '/ui/shell', device: 'desktop', browser: 'Chrome',
    os: 'Windows', nav_type: 'navigate', bot: 0, pageloads: 2, visits: 1, sample_interval: 1 });
  ran(d, '2026-09-03', 1, 1);
  // day 4: no rollup_runs row at all -- UNCAPTURED.
  for (var i = 5; i <= (nDays || 4); i++) {
    var day = '2026-09-' + (i < 10 ? '0' + i : i);
    traffic(d, day, 'United States', 4, 2, 1, 0);
    ran(d, day, 1, 1);
  }
  return d;
}

/* RELEASE MARKERS (#797 item 5) — its OWN isolated fixture, 20 clean consecutive days
 * (2026-08-20..2026-09-08, all well before "today" 2026-09-18, so every day is closed and
 * no check here has to reason about a live merge). Long enough that ONE fixture serves both
 * chart forms: a 7-day slice of it draws the bar chart, the whole 20 days draws the line
 * chart (the >14-day threshold, check 'line-threshold-wrong' pins the number). */
function seedReleaseMarkers() {
  var d = makeDb();
  var months = { 8: 31 };
  var day = 20, mon = 8;
  for (var i = 0; i < 20; i++) {
    var ds = '2026-' + (mon < 10 ? '0' + mon : mon) + '-' + (day < 10 ? '0' + day : day);
    traffic(d, ds, 'United States', 4, 2, 1, 0);
    ran(d, ds, 1, 1);
    day++;
    if (day > (months[mon] || 30)) { day = 1; mon++; }
  }
  return d;
}

// ---------------------------------------------------------------- the fake Cloudflare upstream
var TODAY_LIVE = { rumPageloadEventsAdaptiveGroups: [
  { count: 8, avg: { sampleInterval: 1 }, sum: { visits: 5 }, dimensions: { bot: false } },
  { count: 3, avg: { sampleInterval: 1 }, sum: { visits: 2 }, dimensions: { bot: false } },
  /* A BOT ROW baked into the SAME live batch as the two human rows above. Proves bots are
   * excluded from the "today" by-day figure — the defect was that today's live queries
   * carried no bot exclusion at all, while every closed-day figure is bot-excluded. If it
   * ever leaks back in, the totals checks 1 and 2 assert (53/28) jump to (153/78). */
  { count: 100, avg: { sampleInterval: 1 }, sum: { visits: 50 }, dimensions: { bot: true } },
] };   // 11 pageloads, 7 visits (human only) — the bot row must never be summed in
/* TODAY's live slice for "Country × referrer × day" — no `datetimeHour` dimension any more
 * (#791 follow-up): the section only ever fetches ONE day live (today), so there is nothing
 * left to bucket by hour. Two rows in the SAME batch, one exact and one coarse, so a check
 * can prove the per-row (not batch-wide) coarse marking the way `GENERIC_BREAKDOWN` already
 * does for the single-dimension sections. `news.ycombinator.com` matches neither the
 * reactordynamics.com nor the *.pages.dev suffix rule, so it classifies EXTERNAL. */
var THREE_DIM = { rumPageloadEventsAdaptiveGroups: [
  { count: 5, avg: { sampleInterval: 1 }, sum: { visits: 2 }, dimensions: {
    countryName: 'United States', refererHost: '', requestHost: 'reactordynamics.com' } },
  { count: 3, avg: { sampleInterval: 10 }, sum: { visits: 1 }, dimensions: {
    countryName: 'Germany', refererHost: 'news.ycombinator.com', requestHost: 'reactordynamics.com' } },
] };
/* TWO ROWS in the same live batch, same key in every dimension EXCEPT country and the
 * sample interval — France... no, "Germany" is a country that never appears in the seeded
 * D1 store, so its merged row is entirely the live half. Germany's row is COARSE
 * (sampleInterval 10); the United States row in the same batch is EXACT (sampleInterval 1).
 * Proves the per-KEY merge marks coarseness off the ROW'S OWN `si`, not the batch-wide
 * `g.coarse` — the defect was `if (g.coarse > 1) cur.coarse = true` inside the per-row
 * forEach, which taints every key in the batch once ANY row in it is coarse. */
var GENERIC_BREAKDOWN = { rumPageloadEventsAdaptiveGroups: [
  { count: 6, avg: { sampleInterval: 1 }, sum: { visits: 3 }, dimensions: {
    requestPath: '/', countryName: 'United States', refererHost: '',
    requestHost: 'reactordynamics.com', deviceType: 'desktop', userAgentBrowser: 'Chrome',
    userAgentOS: 'Windows', navigationType: 'navigate', bot: 0 } },
  { count: 3, avg: { sampleInterval: 10 }, sum: { visits: 1 }, dimensions: {
    requestPath: '/', countryName: 'Germany', refererHost: '',
    requestHost: 'reactordynamics.com', deviceType: 'desktop', userAgentBrowser: 'Chrome',
    userAgentOS: 'Windows', navigationType: 'navigate', bot: 0 } } ] };
/* DEEP-LINK LANDINGS' OWN LIVE BATCH (#795 follow-up) — a THIRD dimension combination
 * (`requestPath refererHost requestHost bot`) distinct from both `GENERIC_BREAKDOWN`'s
 * ("requestPath bot", used by Top pages/Countries/Devices/Browser/OS) and the referrer
 * sections' ("refererHost requestHost bot"), so this fixture answers ONLY the Deep-link
 * Landings live query and cannot silently change any other section's total. One DIRECT
 * home row (so the window still has ordinary traffic), one DIRECT non-home row (must
 * count), one EXTERNAL non-home row (must NOT count — the exact narrowing being proven). */
var DEEPLINK_LIVE = { rumPageloadEventsAdaptiveGroups: [
  { count: 8, avg: { sampleInterval: 1 }, sum: { visits: 4 }, dimensions: {
    requestPath: '/', refererHost: '', requestHost: 'reactordynamics.com', bot: 0 } },
  { count: 6, avg: { sampleInterval: 1 }, sum: { visits: 5 }, dimensions: {
    requestPath: '/ui/shell', refererHost: '', requestHost: 'reactordynamics.com', bot: 0 } },
  { count: 2, avg: { sampleInterval: 1 }, sum: { visits: 1 }, dimensions: {
    requestPath: '/about', refererHost: 'www.google.com', requestHost: 'reactordynamics.com', bot: 0 } },
] };
var VITALS_LCP = { rumWebVitalsEventsAdaptiveGroups: [
  // By count, as Cloudflare sends them: the busiest is quick; then a slow one, one with no address, one with no value and one with 3 loads.
  { count: 60, sum: { lcpTotal: 40 }, quantiles: { largestContentfulPaintP75: 1500000 }, dimensions: { largestContentfulPaintPath: '/' } },
  { count: 30, sum: { lcpTotal: 25 }, quantiles: { largestContentfulPaintP75: 3900000 }, dimensions: { largestContentfulPaintPath: '/lab/' } },
  { count: 12, sum: { lcpTotal: 12 }, quantiles: { largestContentfulPaintP75: 700000 }, dimensions: { largestContentfulPaintPath: '' } },
  { count: 9, sum: { lcpTotal: 0 }, quantiles: { largestContentfulPaintP75: -1 }, dimensions: { largestContentfulPaintPath: '/roadmap' } },
  { count: 20, avg: { sampleInterval: 10 }, sum: { lcpTotal: 20 }, quantiles: { largestContentfulPaintP75: 8800000 }, dimensions: { largestContentfulPaintPath: '/legal' } },   // rounded: 2 loads
  { count: 4, sum: { lcpTotal: 3 }, quantiles: { largestContentfulPaintP75: 9900000 }, dimensions: { largestContentfulPaintPath: '/about' } } ] };
var VITALS_INP = { rumWebVitalsEventsAdaptiveGroups: [
  { count: 12, sum: { inpTotal: 12 }, quantiles: { interactionToNextPaintP75: 220000 },
    dimensions: { interactionToNextPaintPath: '/ui/shell', interactionToNextPaintElement: 'button.scram' } } ] };
var VITALS_CLS = { rumWebVitalsEventsAdaptiveGroups: [
  { count: 8, sum: { clsTotal: 8 }, quantiles: { cumulativeLayoutShiftP75: 0.02 },
    dimensions: { cumulativeLayoutShiftPath: '/', cumulativeLayoutShiftElement: 'img.hero' } } ] };

// Set true for exactly one render (check 18) to simulate the live referrer fetch failing —
// everything else must keep working normally around it.
var FAIL_REFERRER = false;

/* Set to a batch for exactly one render (check 28) to stand in for TODAY_LIVE — a full
 * 25-hour Eastern day with every hour touched by a bot, which is the shape that makes the
 * group LIMIT load-bearing. Null everywhere else, so no other check's totals move. */
var HOURLY_WIDE = null;

/* THE LIMIT IS PART OF THE ANSWER, so the fake honours it. Cloudflare truncates a group
 * query at `limit:` and says nothing — the rows simply stop, which reads as a quiet
 * evening rather than as a truncation. A fake that returns its whole canned batch
 * regardless can never show that, so every check in this file was blind to an undersized
 * limit however the number had been derived. TODAY_LIVE is 3 rows against a limit of 50,
 * so this changes nothing for any other check; only a fixture deliberately wider than the
 * limit can see it. */
function limited(batch, s) {
  var m = /limit: (\d+)/.exec(s);
  if (!m) return batch;
  return { rumPageloadEventsAdaptiveGroups:
    (batch.rumPageloadEventsAdaptiveGroups || []).slice(0, +m[1]) };
}

// Dispatch on the query TEXT, most specific first — a fake that matched loosely would be
// answering the wrong question and never notice.
function dispatchGql(q) {
  var s = String(q).replace(/\s+/g, ' ');
  function has(x) { return s.indexOf(x) !== -1; }
  if (has('sum { lcpTotal inpTotal')) return { rumWebVitalsEventsAdaptiveGroups: [{ count: 60, sum: { lcpTotal: SITE_VITALS_N, inpTotal: SITE_VITALS_N, clsTotal: SITE_VITALS_N },
    quantiles: { largestContentfulPaintP75: 1500000, interactionToNextPaintP75: 220000, cumulativeLayoutShiftP75: 0.02 } }] };
  if (has('rumWebVitalsEventsAdaptiveGroups')) {
    if (has('largestContentfulPaintP75')) return VITALS_LCP;
    if (has('interactionToNextPaintP75')) return VITALS_INP;
    if (has('cumulativeLayoutShiftP75')) return VITALS_CLS;
    throw new Error('fakeGql: vitals query with no recognised quantile field: ' + s.slice(0, 150));
  }
  // `dimensions { … bot }` -- analytics.js's `rumGroup` always appends `bot` to the
  // requested dimensions now, so it can filter bot rows out of the returned rows
  // (`rumRows`' `excludeBots` option) without an unconfirmed GraphQL filter term.
  if (has('dimensions { datetimeHour bot }')) return limited(HOURLY_WIDE || TODAY_LIVE, s);
  if (has('dimensions { countryName refererHost requestHost bot }')) return THREE_DIM;
  if (has('dimensions { requestPath refererHost requestHost bot }')) return DEEPLINK_LIVE;
  if (has('dimensions { refererHost requestHost bot }')) {
    if (FAIL_REFERRER) throw new Error('fakeGql: simulated referrer upstream failure');
    return GENERIC_BREAKDOWN;
  }
  if (has('rumPageloadEventsAdaptiveGroups')) return GENERIC_BREAKDOWN;
  throw new Error('fakeGql: unrecognised query: ' + s.slice(0, 150));
}
var SEEN = [];
function fakeGql(token, q) {
  SEEN.push(q);
  try { return Promise.resolve(dispatchGql(q)); } catch (e) { return Promise.reject(e); }
}

/* THE `sql()` (Analytics Engine SQL API, not GraphQL) UPSTREAM — used by the throttle line
 * (unchanged) and, since #797 item 5, by `fetchReleaseMarkers`. Dispatches on query text like
 * `dispatchGql` above; anything unrecognised still rejects with the same message the old
 * unconditional stub carried, so the throttle line's own try/catch keeps swallowing it exactly
 * as before and no existing check's behaviour moves. */
var RELEASE_ROWS = [], SIM_HOURS = [], SITE_VITALS_N = 40;
var SQL_FAIL = false, THROTTLE_FAIL = false;
function dispatchSql(q) {
  var s = String(q).replace(/\s+/g, ' ');
  if (s.indexOf('blob3 AS release') !== -1) {
    if (SQL_FAIL) throw new Error('run_dashboard_trend: simulated sql() upstream failure');
    return RELEASE_ROWS.slice();
  }
  // Returning players (2026-12-15): the bot probe and the session_start read; detail in run_dashboard_players.
  if (s.indexOf('WHERE double11 = 1') !== -1) return [];
  if (s.indexOf('max(double13) AS r FROM') !== -1 && / GROUP BY s, h /.test(s)) return [{ s: 'a', h: '2026-09-17 15:00:00', r: 1 }];
  // Players who come back (2026-12-31): the four reads of players.js; detail in run_players.js.
  if (/ORDER BY t LIMIT 20001/.test(s) || /blob10 <> 'internal'/.test(s)) return [];
  if (s.indexOf('AS h, max(timestamp) AS b') !== -1) return SIM_HOURS.slice();
  if (s.indexOf("blob1 IN ('feedback_open'") !== -1) return [];
  if (s.indexOf("blob1 = 'session_start' AND blob2 = 'public' AND double13 >= 0") !== -1) return RETURNING_ROWS.slice();
  if (s.indexOf("SELECT count() AS n") === 0 && s.indexOf("blob1 = 'session_start'") !== -1) return [{ n: String(RETURNING_ROWS.length) }];
  // The rate-limit probe (review 2026-12-15: its failure is now SHOWN, so the fake answers it).
  if (s.indexOf("blob1 = 'rate_limited'") !== -1) {
    if (THROTTLE_FAIL) throw new Error('run_dashboard_trend: simulated throttle probe failure');
    return [];
  }
  throw new Error('run_dashboard_trend: unexpected sql() call: ' + s.slice(0, 150));
}
var SEEN_SQL = [];
var FAKE_BUNDLES = { list: function () { return Promise.resolve({ objects: [], truncated: false }); } };
var RETURNING_ROWS = [{ s: 'a', r: 1, d: 3 }, { s: 'b', r: 0, d: 0 }];
function fakeSql(token, q) {
  SEEN_SQL.push(q);
  try { return Promise.resolve(dispatchSql(q)); } catch (e) { return Promise.reject(e); }
}
function fakeCfapi() {
  return 'export const DATASET = "reactor_dynamics_usage";\n'
    + 'export const sql = globalThis.__RD_FAKE_SQL;\n'
    + 'export const gql = globalThis.__RD_FAKE_GQL;\n'
    + 'export const ACCOUNT = "acct"; export const SITE_TAG = "tag";\n';
}
globalThis.__RD_FAKE_GQL = fakeGql;
globalThis.__RD_FAKE_SQL = fakeSql;

// ---------------------------------------------------------------- injections
var ARG = process.argv.slice(2).join(' ');
var INJECT = (/--inject=([\w-]+)/.exec(ARG) || [])[1] || null;

/* Each is a real defect this runner claims to catch, applied to the module SOURCE before
 * it is loaded — "the check can go red" is a command anyone can re-run, not a sentence in
 * a report. `[file, anchor, replacement]`; the anchor must be a SINGLE PHYSICAL LINE (both
 * files are CRLF — a multi-line `\n` anchor matches nothing and the injection never fires,
 * which is worse than no injection). */
var INJECTIONS = {
  'closed-days-blind': ['analytics.js', 'closed(() => dailyTotals(db, from, closedTo), [])', 'closed(() => [], [])'],
  'today-not-live': ['analytics.js', 'const live = (dims, order, limit, map, opts) => (includesToday', 'const live = (dims, order, limit, map, opts) => (false'],
  'live-always': ['analytics.js', 'const live = (dims, order, limit, map, opts) => (includesToday', 'const live = (dims, order, limit, map, opts) => (true'],
  'utc-midnight': ['analytics.js', 'new Date(etDayStartMs(today))', "new Date(today + 'T00:00:00Z')"],
  'hourly-limit-26': ['analytics.js', "'datetimeHour_ASC', 50,", "'datetimeHour_ASC', 26,"],
  'today-bots-included': ['analytics.js', 'opts || { excludeBots: true }', 'opts || { excludeBots: false }'],
  'breakdown-today-dropped': ['analytics.js', 'draw(merge(a.v, b.v, keyOf))', 'draw(merge(a.v, null, keyOf))'],
  'batch-rounding-taints': ['analytics.js', 'if (r.si > 1) cur.coarse = true;', 'cur.coarse = true;'],
  'rounded-step-hardcoded': ['analytics.js', '(r.si > 1 ? Math.round(r.si * 10) / 10 : 10)', '10'],
  'missing-is-zero': ['analytics.js', 'v: r.missing ? [null, null] :', 'v: false ? [null, null] :'],
  'missing-table-zero': ['analytics.js', "pageloads: r.missing ? '–' : r.pageloads", 'pageloads: r.pageloads'],
  'short-total-unsaid': ['analytics.js', "siteFail || !gone.length ? ''", "true ? ''"],
  'compare-with-today': ['analytics.js', 'rows.filter((r) => !r.partial);', 'rows;'],
  'refusal-hidden': ['analytics.js', 'if (!d.ok) return', 'if (false) return'],
  'reason-in-a-hover': ['analytics.js', "return 'Not compared: ' + esc(d.short);", "return '<span title=\"Not compared: ' + esc(d.short) + '\">No earlier period</span>';"],
  'reason-swapped': ['stats.js', "nDays(pCoarse.length, 'earlier')", "nDays(pCoarse.length, 'later')"],
  'browser-in-devices': ['analytics.js', "dim('device', 'deviceType'", "dim('browser', 'deviceType'"],
  'device-in-browsers': ['analytics.js', "simple('Browsers', browser,", "simple('Browsers', device,"],
  'browser-in-systems': ['analytics.js', "simple('Operating systems', os,", "simple('Operating systems', browser,"],
  'bot-human-swapped': ['analytics.js', "Number(r.key) === 1 ? 'Bot' : 'Human'", "Number(r.key) === 1 ? 'Human' : 'Bot'"],
  'labels-crowded': ['charts.js', 'Math.floor(pw / 52)', 'Math.floor(pw / 40)'],
  'last-label-shifted': ['charts.js', "text-anchor=\"middle\" class=\"dl\">'", "text-anchor=\"' + (i === days.length - 1 ? 'end' : 'middle') + '\" class=\"dl\">'"],
  'days-14-refused': ['range.js', 'const days = n >= 1 ? n : 30;', 'const days = [7, 30, 90].indexOf(n) >= 0 ? n : 30;'],
  'to-always-sent': ['range.js', 'if(t.value===t.max)t.disabled=true', ''],
  'to-never-sent': ['range.js', 'if(t.value===t.max)t.disabled=true', 't.disabled=true'],
  'key-always': ['charts.js', "(days.some((d) => d.rel && d.rel.length) ? '<span", "(true ? '<span"],
  'lone-point-lost': ['charts.js', 'const alone = !open &&', 'const alone = false &&'],
  'rounded-unmarked': ['charts.js', 'if (d.rough) s +=', 'if (false) s +='],
  'rounded-unread': ['charts.js', "(d.rough ? ' (rounded, '", "(false ? ' (rounded, '"],
  'before-store-drawn': ['analytics.js', "w.key === '' && w.to < store0", 'false'],
  'start-not-moved': ['analytics.js', "if (store0 && w.key === '' && w.from < store0) w.from = store0;", ''],
  'start-move-unsaid': ['analytics.js', "(asked < from ? '<p", "(false ? '<p"],
  'days-400-is-30': ['range.js', "if (raw === 'all' || n > KEPT_DAYS) return", "if (raw === 'all') return"],
  'days-400-store-unread': ['range.js', "return d === 'all' || Number(d) > KEPT_DAYS;", "return d === 'all';"],
  'busiest-as-slowest': ['health.js', '.sort((a, b) => b.p75 - a.p75 || b.samples - a.samples)', ''],
  'ten-read': ['health.js', "'count_DESC', READ,", "'count_DESC', 10,"],
  'small-sample-ranked': ['health.js', 'MIN_LOADS = 10;', 'MIN_LOADS = 1;'],
  'empty-answer-as-none': ['health.js', 'speed.v && speed.v[l.key].n ?', 'false ?'],
  'rounded-as-measured': ['health.js', 'x.samples / x.si >= MIN_LOADS', 'x.samples >= MIN_LOADS'],
  'no-value-listed': ['health.js', 'r.p75 >= 0 && r.samples > 0', 'true'],
  'blank-page-unnamed': ['names.js', "if (!p) return { name: 'Page not reported', small: '' };", ''],
  'pages-by-address': ['names.js', 'return hit ? { name: PAGES[hit], small: p }', 'return false ? {}'],
  'spelled-raw': ['names.js', 'own(SPELLED, k) ? SPELLED[k]', 'false ? 0'],
  'bots-unfolded': ['analytics.js', "fold('Bots, and how the page was opened', '", "('Bots, and how the page was opened' + '"],
  'default-7': ['range.js', "q('days') || '30'", "q('days') || '7'"],
  'all-past-floor': ['analytics.js', 'early.v.first < floor ? floor : early.v.first', 'early.v.first'],
  'internal-visits-shown': ['analytics.js', "visits: r.kind === 'internal' ? '–' : r.visits", 'visits: r.visits'],
  'internal-as-referrer': ['analytics.js', "rs.filter((r) => r.kind !== 'internal')", 'rs.slice()'],
  'deep-home-counted': ['analytics.js', "r.path !== '/' && r.referrerKind", 'r.referrerKind'],
  'deep-external-counted': ['analytics.js', "r.path !== '/' && r.referrerKind === 'direct'", "r.path !== '/'"],
  'cap-silent': ['analytics.js', "return (capped ? '<p", "return (false ? '<p"],
  'today-failure-silent': ['analytics.js', '(b.err ? \'<p class="warn">Today is missing', '(false ? \'<p class="warn">Today is missing'],
  'store-failure-silent': ['analytics.js', 'const siteFail = totals.err ? totals : null;', 'const siteFail = null;'],
  'marks-failure-silent': ['analytics.js', "(marks.err ? failed('New versions', marks) : '')", "''"],
  'marks-not-public': ['analytics.js', "const mine = channelSql(site);", "const mine = \"blob2 <> 'dev'\";"],
  'marks-out-of-range': ['analytics.js', 'if (!day || !inWindow.has(day)) return;', "if (!day) return; if (!inWindow.has(day)) { by.set(days[0], [version]); return; }"],
  'six-bars': ['analytics.js', 'const SHOWN = 5,', 'const SHOWN = 6,'],
  'bots-unsaid': ['analytics.js', 'Only this box includes bots.', ''],
  'reload-against-server': ['analytics.js', 'if(n&&n>n0)location.reload();', 'if(n&&n>"2026-09-18")location.reload();'],
  'reload-never': ['analytics.js', 'if(n&&n>n0)location.reload();', ''],
  'reload-pinned': ['analytics.js', 'if(/[?&]to=\\\\d/.test(location.search))return;', ''],
  'to-stays-disabled': ['analytics.js', 'if(t)t.disabled=false;', ''],
  'health-note-inverted': ['health.js', 'tokens.filter((t) => !QUIET_NOTE.test(t))', 'tokens.filter((t) => QUIET_NOTE.test(t))'],
  'health-stale-never': ['health.js', 'hoursSince > STALE_HOURS', 'false'],
  'health-gap-silent': ['health.js', '  if (gaps.length) {', '  if (false) {'],
  'strip-missing-filled': ['health.js', "d.missing ? 'gone'", "false ? 'gone'"],
  'strip-sim-blind': ['health.js', "simDays.has(day) ? 'ok' : 'gone'", "'ok'"],
  'silence-unflagged': ['health.js', 'nowMs - lastMs > QUIET_HOURS * 3600000', 'false'],
  'limit-moved': ['health.js', 'good: 200, poor: 500', 'good: 300, poor: 500'],
  'limit-exclusive': ['health.js', 'Number(v) <= l.good', 'Number(v) < l.good'],
  'no-samples-perfect': ['health.js', 'v == null || !num(n) ? null', 'v == null ? null'],
  'throttle-failure-silent': ['health.js', "throttle.err ? '<p class=\"err\">", "false ? '<p class=\"err\">"],
  'token-leak': ['render.js', "'?view=' + view + d", "'?token=x&view=' + view + d"],
};

if (/--list-injections/.test(ARG)) {
  Object.keys(INJECTIONS).forEach(function (k) { console.log(k); });
  process.exit(0);
}

function injectSrc(rel, src) {
  if (!INJECT) return src;
  var spec = INJECTIONS[INJECT];
  if (!spec) throw new Error('unknown injection: ' + INJECT);
  if (spec[0] !== rel) return src;
  if (src.indexOf(spec[1]) < 0) {
    throw new Error('injection "' + INJECT + '" did not match its anchor in ' + rel
      + ' — the source moved and the injection is blind, which is worse than no injection');
  }
  return src.split(spec[1]).join(spec[2]);
}

// ---------------------------------------------------------------- the ESM loader
// run_rollup.js's idiom (base64 data: URLs, graph resolved bottom-up), with a STUB map
// (run_usage_page.js's extension) so cfapi.js can be swapped for the fake wholesale.
function loadEsm(ROOT, entry, stubs) {
  var built = {};
  function build(rel) {
    if (built[rel]) return built[rel];
    var src = (stubs && Object.prototype.hasOwnProperty.call(stubs, rel))
      ? stubs[rel]
      : injectSrc(rel, fs.readFileSync(path.join(ROOT, 'worker', 'src', rel), 'utf8'));
    src = src.replace(/from\s+'\.\/([\w.]+\.js)'/g, function (_, dep) {
      return "from '" + build(dep) + "'";
    });
    built[rel] = 'data:text/javascript;base64,' + Buffer.from(src, 'utf8').toString('base64');
    return built[rel];
  }
  return import(build(entry));
}

async function threwAsync(fn) {
  try { await fn(); return null; } catch (e) { return String(e && e.message || e); }
}

(async function main() {
  var ROOT = path.join(__dirname, '..');
  var A = await loadEsm(ROOT, 'analytics.js', { 'cfapi.js': fakeCfapi() });
  var H = await loadEsm(ROOT, 'health.js', { 'cfapi.js': fakeCfapi() });
  var R = await loadEsm(ROOT, 'render.js', {}), C = await loadEsm(ROOT, 'charts.js', {});
  var db = seed();

  /* "TODAY" IS PINNED so the fixture above is a known shape rather than a moving target.
   * 2026-09-18T15:00:00Z is 11:00 EDT — the 18th in Eastern, nowhere near a day boundary. */
  var FAKE_NOW = Date.UTC(2026, 8, 18, 15, 0, 0);
  var realNow = Date.now;
  Date.now = function () { return FAKE_NOW; };

  var ALL_HTML = [];
  async function renderPage(qs) {
    SEEN.length = 0;
    SEEN_SQL.length = 0;
    var url = new URL('https://example.invalid/dashboard?view=analytics' + (qs || ''));
    /* A THROWING PAGE IS A COUNTED RED, not a dead runner (critic, 2026-12-15): the run goes on. */
    var res;
    try { res = await A.analyticsPage({ STATS: db, CF_ANALYTICS_TOKEN: 'tok', BUNDLES: FAKE_BUNDLES }, url); }
    catch (e) { ck('the page rendered without throwing (' + (qs || 'default') + ')', false, String(e && e.message || e).slice(0, 160)); return ''; }
    var body = await res.text();
    ALL_HTML.push(body);
    return body;
  }
  // Same as `renderPage`, against a CALLER-SUPPLIED database rather than the shared
  // `seed()` store — for a fixture that needs to be isolated from every other check's
  // exact totals (see `seedDeepLinkClosed`/`seedDeepLinkLive`'s own header).
  async function renderPageOn(db2, qs) {
    SEEN.length = 0;
    SEEN_SQL.length = 0;
    var url = new URL('https://example.invalid/dashboard?view=analytics' + (qs || ''));
    /* A THROWING PAGE IS A COUNTED RED, not a dead runner (critic, 2026-12-15): the run goes on. */
    var res;
    try { res = await A.analyticsPage({ STATS: db2, CF_ANALYTICS_TOKEN: 'tok', BUNDLES: FAKE_BUNDLES }, url); }
    catch (e) { ck('the page rendered without throwing (' + (qs || 'default') + ')', false, String(e && e.message || e).slice(0, 160)); return ''; }
    var body = await res.text();
    ALL_HTML.push(body);
    return body;
  }

  console.log(BOLD + '\nVisitors and Health' + RST + (INJECT ? RED + '   [INJECTED: ' + INJECT + ']' + RST : ''));
  var text = function (h) { return h.replace(/<style>[\s\S]*?<\/style>|<script>[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '); };
  // The box under one heading, from its <h2> to the next one.
  var boxOf = function (h, title) { var i = h.indexOf('<h2>' + title + '</h2>'); if (i < 0) return ''; var j = h.indexOf('<h2>', i + 5); return h.slice(i, j < 0 ? h.length : j); };
  var rowsOf = function (h) { return (h.match(/<tr>[\s\S]*?<\/tr>/g) || []).map(function (r) { return (r.match(/<td[^>]*>[\s\S]*?<\/td>/g) || []).map(function (c) { return c.replace(/<[^>]+>/g, ''); }); }).filter(function (r) { return r.length; }); };
  var dayRows = function (h) { return rowsOf(boxOf(h, 'Visits over time')); };
  var tileOf = function (h, name) { return (new RegExp('<h2>' + name + '</h2><div class="n">([^<]*)<').exec(h) || [])[1]; };
  var row = function (rows, k) { return (rows.filter(function (r) { return r[0] === k; })[0] || []).join('|'); };

  try {
    head('1. closed days come from the store, today from Cloudflare');
    var p1 = await renderPage('&from=2026-09-01&to=2026-09-07');
    ck('a range that ends before today makes no Cloudflare query at all', SEEN.length === 0, SEEN.length + ' queries');
    ck('...and its totals are the store’s: 30 visits, 61 page views', tileOf(p1, 'Website visits') === '30' && tileOf(p1, 'Page views') === '61',
       tileOf(p1, 'Website visits') + ' / ' + tileOf(p1, 'Page views'));
    ck('countries are the store’s too, bots left out: United States 28', row(rowsOf(boxOf(p1, 'Countries')), 'United States') === 'United States|56|28|', row(rowsOf(boxOf(p1, 'Countries')), 'United States'));
    var p2 = await renderPage('&days=7');
    ck('a range that reaches today reads it live', SEEN.length > 0 && row(dayRows(p2), 'Sep 18 (so far)').indexOf('Sep 18 (so far)|11|7|5|') === 0, row(dayRows(p2), 'Sep 18 (so far)'));
    ck('the live window opens at Eastern midnight today', SEEN.length > 0 && SEEN.every(function (q) { return q.indexOf('2026-09-18T04:00:00.000Z') >= 0; }));
    ck('today is a hollow point', (boxOf(p2, 'Visits over time').match(/data-partial="1"/g) || []).length === 4);
    ck('countries add today to the closed days (3 days of 14 and 7, plus 6 and 3)', row(rowsOf(boxOf(p2, 'Countries')), 'United States') === 'United States|48|24|', row(rowsOf(boxOf(p2, 'Countries')), 'United States'));
    ck('a rounded row is marked with its own step, and does not mark the exact one beside it', row(rowsOf(boxOf(p2, 'Countries')), 'Germany') === 'Germany|3|1|±10', row(rowsOf(boxOf(p2, 'Countries')), 'Germany'));
    ck('the bots box counts bots and says it is the only one', /Only this box includes bots/.test(boxOf(p2, 'Bots')));
    ck('all reads run at once: every live query was sent before the first answer was used', SEEN.length === 11, SEEN.length + ' queries');

    head('2. the range');
    var pd = await renderPage('');
    ck('the default is 30 days', /Aug 20 to Sep 18, today included/.test(text(pd)) && /class="pbtn on" aria-current="true" href="\/dashboard\?view=analytics&amp;days=30"/.test(pd));
    var pa = await renderPage('&days=all');
    ck('All opens on the 90 days the simulator keeps when the store is younger', /Jun 21 to Sep 18/.test(text(pa)), (/[A-Z][a-z]{2} \d+ to Sep 18/.exec(text(pa)) || [])[0]);
    ck('days before the first recorded one are said, never zeros', /No data for \d+ of 90 days, so these totals are short\. The site’s own count begins Aug 25/.test(text(pa)));
    var bad = await renderPage('&from=2026-13-40&to=2026-09-05'), rev = await renderPage('&from=2026-09-10&to=2026-09-01'), inj = await renderPage("&from=2026-09-01' OR '1'='1&to=2026-09-05"), huge = await renderPage('&from=2020-01-01&to=2026-09-18');
    ck('an impossible, reversed, injected or absurdly long range is refused and says what is shown instead', [bad, rev, inj, huge].every(function (h) { return /class="err"[^>]*>[^<]+ Showing the last 30 days/.test(h); }) && !/OR '1'/.test(inj));
    var oldDb = makeDb(); traffic(oldDb, '2024-07-08', 'France', 2, 1, 1, 0); ran(oldDb, '2024-07-08', 1, 1); ran(oldDb, '2026-09-17', 0, 1);
    var po = await renderPageOn(oldDb, '&days=all');
    ck('All stops at the retention floor instead of failing', /class="kpis"/.test(po) && !/could not be read/.test(text(po)) && /Sep 19, 2024 to Sep 18/.test(text(po)), (/.{60}could not be read.{120}/.exec(text(po)) || [])[0]);

    ck('days=14 still opens 14 days', /Sep 5 to Sep 18, today included/.test(text(await renderPage('&days=14'))));
    var p400 = await renderPageOn(oldDb, '&days=400');
    ck('days=400 opens as All, from the first recorded day', /Sep 19, 2024 to Sep 18/.test(text(p400)) && /aria-current="true" href="[^"]*days=all"/.test(p400));
    var onsub = (/onsubmit="([^"]*)"/.exec(p2) || ['', ''])[1], sent = function (v) { var t = { value: v, max: '2026-09-18', disabled: false }; new Function(onsub).call({ elements: { to: t } }); return !t.disabled; };
    ck('the Dates form leaves out an end date of today, so a saved link moves on; an earlier one is sent', /name="to" value="2026-09-18" max="2026-09-18"/.test(p2) && sent('2026-09-18') === false && sent('2026-09-10') === true);
    var pn = await renderPage('&from=2026-01-01&to=2026-02-01'), pq = SEEN.length, ps = await renderPage('&from=2026-08-01&to=2026-09-07');
    ck('a range wholly before the first recorded day has nothing to show, and says from when', /There is nothing to show for these dates\. The site’s own count begins Aug 25/.test(text(pn)) && !/class="kpis"|class="tc/.test(pn) && pq === 0);
    ck('a start before it moves to it, and says so', /You picked Aug 1\. The site’s own count begins Aug 25, so this page starts there/.test(text(ps)) && /Aug 25 to Sep 7/.test(text(ps)) && row(dayRows(ps), 'Aug 24') === '');

    head('3. a day without data is not a zero');
    var p3 = await renderPage('&from=2026-08-25&to=2026-08-31');
    var d3 = dayRows(p3);
    ck('no run, and a run whose traffic failed, both read "no data"', /^Aug 30\|–\|–\|–\|no data$/.test(row(d3, 'Aug 30')) && /^Aug 31\|–\|–\|–\|no data$/.test(row(d3, 'Aug 31')), row(d3, 'Aug 30') + '  ' + row(d3, 'Aug 31'));
    ck('a real zero reads 0', row(d3, 'Aug 27') === 'Aug 27|0|0|0|', row(d3, 'Aug 27'));
    ck('the rounded day says so with its measured step', row(d3, 'Aug 28') === 'Aug 28|20|10|0|rounded ±10', row(d3, 'Aug 28'));
    ck('the line breaks: 2 gap ticks in each drawing', (boxOf(p3, 'Visits over time').match(/class="gap"/g) || []).length === 4);
    ck('the total says it is short, with a way to Health', /No data for 2 of 7 days, so these totals are short.*Health/.test(text(p3)));
    ck('the day-by-day country table names the missing days', /No data for Aug 30, Aug 31; that is not a zero/.test(text(p3)));
    var msi = makeDb(); traffic(msi, '2026-08-21', 'France', 50, 25, 25, 0); ran(msi, '2026-08-21', 1, 25, 'coarse:25');
    var pm = await renderPageOn(msi, '&from=2026-08-21&to=2026-08-21');
    ck('a measured step of 25 is printed everywhere, 10 nowhere', !/±10/.test(pm) && (pm.match(/±25/g) || []).length >= 9, (pm.match(/±25/g) || []).length + ' times');

    var c3 = boxOf(p3, 'Visits over time'), reads3 = JSON.parse(c3.split('data-reads="')[1].split('"')[0].replace(/&quot;/g, '"'));
    ck('the rounded day is marked on the chart, in the key and in the reading line', (c3.match(/class="rough"/g) || []).length === 4 && /rounded day/.test(c3) && /Aug 28 \(rounded, ±10\): Visits 10/.test(reads3[3]) && !/rounded/.test(reads3[2]) && !/rounded day/.test(boxOf(p1, 'Visits over time')), reads3[3]);

    head('4. the change from the period before');
    ck('closed days only: down 41.7% over 6 days, today left out', /▼ down 41.7% from the 6 days before/.test(text(p2)), (/. (up|down) [\d.]+%[^.]{0,30}/.exec(text(p2)) || [])[0]);
    ck('a period before the store began is refused, with no percentage', /Not compared: the days before go back past the first recorded day/.test(text(p3)) && !/(up|down) [\d.]+%/.test(text(p3)));
    var why = async function (d, qs) { return (/Not compared: ([^▲▼]*?) (Page views|Returning)/.exec(text(await renderPageOn(d, qs))) || [])[1]; }, dld = seedDeepLinkByDay(12);
    var reasons = [await why(db, '&from=2026-08-29&to=2026-08-29'), await why(dld, '&from=2026-09-05&to=2026-09-06'), await why(dld, '&from=2026-09-03&to=2026-09-04')];
    ck('the reason is printed under the number: a rounded day before, a missing day before, a missing day in the range', reasons.join('|') === '1 earlier day is rounded|1 earlier day has no data|1 day in this range has no data', reasons.join('|'));
    var pt = await renderPage('&from=2026-09-18&to=2026-09-18');
    ck('today alone is not compared', /Today only: nothing to compare yet/.test(pt));

    head('5. where they come from');
    var one = makeDb(), hit5 = function (p, b, n, v) { one._ins('traffic_daily', { day: '2026-09-05', country: 'US', referrer_host: '', referrer_kind: 'direct', path: p, device: 'mobile', browser: b, os: 'MacOSX', nav_type: 'reload', bot: 0, pageloads: n, visits: v, sample_interval: 1 }); };
    hit5('/ui/shell', 'MobileSafari', 9, 4); hit5('/new-page', 'NewBrowserMobile', 2, 1); ran(one, '2026-09-05', 2, 1);
    var p5 = await renderPageOn(one, '&from=2026-09-05&to=2026-09-05'), of5 = function (t) { return rowsOf(boxOf(p5, t)).map(function (r) { return r.slice(0, 3).join('|'); }).join(' '); };
    ck('devices, browsers and systems are each filled from their own column, in ordinary spelling', of5('Devices') === 'Phone|11|5' && of5('Browsers') === 'Safari on an iPhone or iPad|9|4 New Browser Mobile|2|1' && of5('Operating systems') === 'macOS|11|5' && of5('How the page was opened') === 'Reloaded|11|5',
      [of5('Devices'), of5('Browsers'), of5('Operating systems'), of5('How the page was opened')].join(' / '));
    ck('a page has a plain name with its address small beside it; an unknown one keeps its address', of5('Pages') === 'Simulator /ui/shell|9|4 /new-page|2|1' && /<span>Simulator <small>\/ui\/shell<\/small><\/span>/.test(p5), of5('Pages'));
    ck('human and bot traffic are not swapped', rowsOf(boxOf(p3, 'Bots')).map(function (r) { return r.slice(0, 3).join('|'); }).sort().join(' ') === 'Bot|500|400 Human|50|26', rowsOf(boxOf(p3, 'Bots')).join(' '));
    ck('bots and how the page was opened fold away together, last on the page', /<details class="fold"><summary>Bots, and how the page was opened<\/summary><div class="vg"><div class="box"><h2>Bots<\/h2>[\s\S]*<h2>How the page was opened<\/h2>/.test(p5) && p5.indexOf('<h2>Bots</h2>') > p5.indexOf('<h2>Every row</h2>'));
    ck('an outside referrer keeps its own row and a stored inside one never becomes a referrer', !/preview\.example/.test(boxOf(p1, 'Referrers').split('Moving around inside')[0]) && /preview\.example/.test(boxOf(p1, 'Referrers').split('Moving around inside')[1] || ''));
    var cross = rowsOf(boxOf(p1, 'Every row'));
    ck('an inside row shows no visit count: a visit belongs to the page that started it', cross.some(function (r) { return r.join('|') === 'Sep 3|Canada|preview.example.net|5|–|'; }), cross.filter(function (r) { return r[1] === 'Canada'; }).join());
    var pc = await renderPageOn(seedDeepLinkClosed(), '&from=2026-09-09&to=2026-09-09');
    ck('straight to an inner page: 5 of 6 (83.3%); an inner page reached from a search is not one', /5 of 6 visits \(83\.3%\)/.test(text(pc)) && !/\/about/.test(boxOf(pc, 'Came straight to an inner page')));
    var pv = await renderPageOn(seedDeepLinkLive(), '&from=2026-09-17&to=2026-09-18');
    ck('...and today counts too: 5 of 17 (29.4%), the home page never', /5 of 17 visits \(29\.4%\)/.test(text(pv)));
    var p0 = await renderPage('&from=2026-08-27&to=2026-08-27');
    ck('no visits at all prints no percentage', /0 of 0 visits opened/.test(text(p0)));
    var cap = makeDb(); for (var ci = 0; ci < 1100; ci++) traffic(cap, '2026-09-05', 'Country ' + ci, 1, 1, 1, 0); ran(cap, '2026-09-05', 1100, 1);
    var pcap = await renderPageOn(cap, '&from=2026-09-05&to=2026-09-05');
    ck('a table past its cap says so, and one that is not says nothing', /Capped: showing 500 rows of more than 1000/.test(text(pcap)) && !/Capped/.test(p1));
    ck('five bars, the rest behind a fold', (boxOf(pcap, 'Countries').match(/class="rk"/g) || []).length === 5 && /<details class="fold"><summary>All 1000 countries/.test(pcap));

    head('6. failures are said, one box each');
    FAIL_REFERRER = true;
    var pf = await renderPage('&days=7'); FAIL_REFERRER = false;
    ck('today’s referrers failing marks that box only', /Today is missing here/.test(boxOf(pf, 'Referrers')) && !/Today is missing here/.test(boxOf(pf, 'Countries')) && tileOf(pf, 'Website visits') === tileOf(p2, 'Website visits'));
    var down = { prepare: function () { throw new Error('d1 down'); } };
    var pdn = await renderPageOn(down, '&from=2026-09-01&to=2026-09-07');
    ck('the store down: no number is printed, and it is said not to be a zero', /Website visits could not be read\. This is not a zero/.test(pdn) && tileOf(pdn, 'Website visits') === undefined);
    SQL_FAIL = true; RELEASE_ROWS = [];
    var pr0 = await renderPage('&days=7'); SQL_FAIL = false;
    ck('release marks failing leaves the chart', /New versions could not be read/.test(pr0) && /class="tc wide"/.test(pr0));

    head('7. release marks');
    RELEASE_ROWS = [{ release: 'Alpha 1.7.6', first_seen: '2026-08-22 13:00:00' }, { release: 'Alpha 1.7.7', first_seen: '2026-08-22 19:00:00' }, { release: 'Alpha 1.6.0', first_seen: '2026-07-01 12:00:00' }];
    var prel = await renderPageOn(seedReleaseMarkers(), '&from=2026-08-20&to=2026-08-26');
    ck('two versions on one day are one line that names both; one outside the range is not drawn', (prel.match(/class="rel"/g) || []).length === 2 && /Alpha 1\.7\.6, Alpha 1\.7\.7/.test(prel) && !/1\.6\.0/.test(prel));
    ck('only versions real users got are read, by their first event', SEEN_SQL.some(function (q) { return /min\(timestamp\) AS first_seen/.test(q) && /blob2 = 'public'/.test(q); }));
    RELEASE_ROWS = [];

    ck('"new version" stands in the key only when one is in the range', /new version<\/span>/.test(boxOf(prel, 'Visits over time')) && !/new version<\/span>/.test(boxOf(p1, 'Visits over time')));
    var mkDays = function (n, v) { var o = [], d = Date.UTC(2026, 11, 23) - (n - 1) * 864e5; for (var i = 0; i < n; i++) o.push({ day: new Date(d + i * 864e5).toISOString().slice(0, 10), v: [v ? v(i) : i] }); return o; }, plain = { dayText: function (d) { return d; }, label: 'x' };
    var tight = [Infinity, 0];
    for (var nd = 2; nd <= 400; nd++) C.trend(mkDays(nd), ['A'], plain).split('<svg').slice(1).forEach(function (svg) {
      var w = Number(/viewBox="0 0 (\d+)/.exec(svg)[1]), xs = (svg.match(/<text x="[\d.]+"[^>]*class="dl">/g) || []).map(function (t) { return Number(/x="([\d.]+)"/.exec(t)[1]) - (/anchor="end"/.test(t) ? 18 : 0); });
      xs.sort(function (a, b) { return a - b; });
      // The phone drawing is 360 units on about 338 px.
      for (var i = 1; i < xs.length; i++) { var g = (xs[i] - xs[i - 1]) * (w === 360 ? 338 / 360 : 1); if (g < tight[0]) tight = [g, nd]; }
    });
    ck('2 to 400 days: no two date labels closer than 44 px, on the phone or the desktop drawing', tight[0] >= 44 && tight[0] < 60, tight[0].toFixed(1) + ' px at ' + tight[1] + ' days');
    var lone = C.trend(mkDays(40, function (i) { return i === 19 || i === 21 ? null : 5; }), ['A'], plain);
    ck('a single day between two gaps keeps its point', (lone.match(/<circle/g) || []).length === 2, (lone.match(/<circle/g) || []).length + ' points in two drawings');

    head('8. today’s hours are never cut short');
    HOURLY_WIDE = { rumPageloadEventsAdaptiveGroups: [] };
    for (var h28 = 0; h28 < 25; h28++) [true, false].forEach(function (b) { HOURLY_WIDE.rumPageloadEventsAdaptiveGroups.push({ count: 1, avg: { sampleInterval: 1 }, sum: { visits: 1 }, dimensions: { bot: b } }); });
    var ph = await renderPage('&from=2026-09-18&to=2026-09-18'); HOURLY_WIDE = null;
    ck('25 hours by bot or not: all 25 human hours count, the bots do not', tileOf(ph, 'Page views') === '25', tileOf(ph, 'Page views'));

    head('9. the page keeps up with the date');
    var p19 = p2;
    /* THE RELOAD SCRIPT IS RUN, NOT GREPPED (critic, 2026-12-16): a substring check passed a
     * script that compared the browser clock with the SERVER's day and so reloaded on every
     * load whenever the browser ran a minute fast. Here the page's own script runs in a vm with
     * a fake clock, document, location and listeners. */
    var sc19 = ((p19.match(/<script>([\s\S]*?)<\/script>/) || [])[1]) || '';
    function runReloadScript(src, opts) {
      var vm = require('vm');
      var clock = { iso: opts.startEt };           // the browser's Eastern date, YYYY-MM-DD
      function FakeDate() {}
      FakeDate.prototype.toLocaleDateString = function () { return clock.iso; };
      var L = {}, reloads = 0, toInput = { disabled: !!opts.toDisabled };
      var ctx = {
        Date: FakeDate,
        location: { search: opts.search || '?view=analytics', reload: function () { reloads++; } },
        document: { visibilityState: 'visible', addEventListener: function (k, f) { L[k] = f; },
                    querySelector: function () { return toInput; } },
        window: { addEventListener: function (k, f) { L[k] = f; } },
      };
      vm.runInNewContext(src, ctx);
      if (L.pageshow) L.pageshow();               // fires on every first load, by the standard
      var afterLoad = reloads;
      if (opts.advanceTo) { clock.iso = opts.advanceTo; if (L.visibilitychange) L.visibilitychange(); }
      return { afterLoad: afterLoad, total: reloads, toDisabled: toInput.disabled };
    }
    var rsSkew = sc19 ? runReloadScript(sc19, { startEt: '2026-09-19' }) : null;   // browser a day ahead of the render day 2026-09-18
    var rsNext = sc19 ? runReloadScript(sc19, { startEt: '2026-09-18', advanceTo: '2026-09-19' }) : null;
    var rsSame = sc19 ? runReloadScript(sc19, { startEt: '2026-09-18', advanceTo: '2026-09-18' }) : null;
    var rsPin  = sc19 ? runReloadScript(sc19, { startEt: '2026-09-18', advanceTo: '2026-09-19',
                                                search: '?view=analytics&from=2026-09-01&to=2026-09-10' }) : null;
    var rsBack = sc19 ? runReloadScript(sc19, { startEt: '2026-09-18', toDisabled: true }) : null;
    ck('a fresh load never reloads, even with the browser clock ahead of the server (no loop)',
       !!rsSkew && rsSkew.total === 0, rsSkew ? 'reloads ' + rsSkew.total : '(no script on the page)');
    ck('a tab shown again on a later Eastern day reloads once; the same day, never',
       !!rsNext && rsNext.afterLoad === 0 && rsNext.total === 1 && !!rsSame && rsSame.total === 0,
       rsNext ? 'later day ' + rsNext.total + ', same day ' + rsSame.total : '(no script on the page)');
    ck('...unless the address pins an end date',
       !!rsPin && rsPin.total === 0, rsPin ? 'reloads ' + rsPin.total : '(no script on the page)');
    ck('a page restored after a submit gets its To field back (enabled)',
       !!rsBack && rsBack.toDisabled === false, rsBack ? 'disabled ' + rsBack.toDisabled : '(no script on the page)');

    head('10. Health: the pipeline line');
    var asrc26 = injectSrc('health.js', fs.readFileSync(path.join(ROOT, 'worker', 'src', 'health.js'), 'utf8'));
    var startMark = 'const STALE_HOURS = 30;';
    var endMark = '// ---------------------------------------------------------------- the page';
    var i0 = asrc26.indexOf(startMark), i1 = asrc26.indexOf(endMark);
    ck('classifyNote / renderPipelineHealthLine were found at their expected anchors',
       i0 >= 0 && i1 > i0, 'i0=' + i0 + ' i1=' + i1);
    var blob26 = asrc26.slice(i0, i1);
    var lifted26 = new Function('esc', 'dayLabel', blob26
      + '; return { classifyNote: classifyNote, renderPipelineHealthLine: renderPipelineHealthLine };')
      (R.esc, R.dayLabel);
    var classifyNote = lifted26.classifyNote, renderLine26 = lifted26.renderPipelineHealthLine;

    /* ---- classifyNote: which rollup_runs.note tokens warn, which stay quiet ------------- */
    ck('an empty note is clean -- nothing to warn about',
       classifyNote('').warn.length === 0, JSON.stringify(classifyNote('')));
    ck('the always-present own:N counter is QUIET, never a warning by itself',
       classifyNote('own:0').warn.length === 0, JSON.stringify(classifyNote('own:0')));
    ck('a coarse capture is QUIET -- already shown per-row everywhere else on this page',
       classifyNote('coarse:10').warn.length === 0, JSON.stringify(classifyNote('coarse:10')));
    ck('the two EXPECTED own-traffic deploy-gap notes are QUIET',
       classifyNote('own-columns-absent').warn.length === 0
       && classifyNote('own-predating:3').warn.length === 0,
       JSON.stringify([classifyNote('own-columns-absent').warn, classifyNote('own-predating:3').warn]));
    ck('a missing token IS a warning',
       classifyNote('no CF_ANALYTICS_TOKEN').warn.length === 1,
       JSON.stringify(classifyNote('no CF_ANALYTICS_TOKEN')));
    ck('a truncated day (limit-hit) IS a warning -- the only place this ever surfaces at all '
     + '(stats.dailyTotals’ own `truncated` flag has never been rendered anywhere on this page)',
       classifyNote('limit-hit').warn.length === 1, JSON.stringify(classifyNote('limit-hit')));
    ck('each of the three fetch-exception notes IS a warning',
       classifyNote('traffic failed: upstream 500').warn.length === 1
       && classifyNote('usage failed: boom').warn.length === 1
       && classifyNote('own traffic failed: boom').warn.length === 1,
       JSON.stringify([classifyNote('traffic failed: upstream 500').warn,
                        classifyNote('usage failed: boom').warn,
                        classifyNote('own traffic failed: boom').warn]));
    ck('a MIX of quiet and warn tokens on one note keeps only the warn half',
       JSON.stringify(classifyNote('coarse:10; own:4; traffic failed: x').warn) === '["traffic failed: x"]',
       JSON.stringify(classifyNote('coarse:10; own:4; traffic failed: x')));
    ck('an unrecognised token defaults to WARN, not silence -- an unseen note is exactly the '
     + 'silent-failure shape #797 exists to catch',
       classifyNote('some-future-note:7').warn.length === 1, JSON.stringify(classifyNote('some-future-note:7')));

    /* ---- renderPipelineHealthLine: the three independent reasons to draw anything ------- */
    var HOUR26 = 3600e3;
    var lastClean = { day: '2026-09-17', ranAt: '2026-09-17T05:10:00Z', note: '' };
    ck('a healthy pipeline (fresh, clean, no gaps) renders NOTHING',
       renderLine26({ rows: [lastClean], gaps: [] }, Date.parse(lastClean.ranAt) + 10 * HOUR26) === '',
       'expected empty string');
    ck('...and still nothing when the last run’s note is merely QUIET (coarse/own-*)',
       renderLine26({ rows: [{ day: '2026-09-17', ranAt: '2026-09-17T05:10:00Z', note: 'coarse:10; own:4' }], gaps: [] },
         Date.parse(lastClean.ranAt) + 10 * HOUR26) === '', 'expected empty string');
    var staleLine = renderLine26({ rows: [lastClean], gaps: [] }, Date.parse(lastClean.ranAt) + 31 * HOUR26);
    ck('past the staleness threshold (31h > 30h) the line warns and names the hour count',
       /class="warn"/.test(staleLine) && /31 h/.test(staleLine), staleLine);
    var freshLine = renderLine26({ rows: [lastClean], gaps: [] }, Date.parse(lastClean.ranAt) + 29 * HOUR26);
    ck('...but 29h (under the threshold) stays quiet -- "a few hours late is not yet news"',
       freshLine === '', JSON.stringify(freshLine));
    var notedLine = renderLine26({ rows: [
      { day: '2026-09-16', ranAt: '2026-09-16T05:10:00Z', note: '' },
      { day: '2026-09-17', ranAt: '2026-09-17T05:10:00Z', note: 'traffic failed: upstream 500' }], gaps: [] },
      Date.parse('2026-09-17T05:10:00Z') + 1 * HOUR26);
    ck('a BAD note on a FRESH run still warns -- staleness is not the only trigger',
       /class="warn"/.test(notedLine) && /traffic failed: upstream 500/.test(notedLine), notedLine);
    ck('when it warns, the last CLEAN run (09-16, the one before the bad note) is named in '
     + 'Eastern, so "nothing else is wrong" stays legible at a glance',
       /Last clean run.*09-16/.test(notedLine), notedLine);
    var gapLine = renderLine26({ rows: [
      { day: '2026-09-01', ranAt: '2026-09-01T05:10:00Z', note: '' },
      { day: '2026-09-03', ranAt: '2026-09-03T05:10:00Z', note: '' }], gaps: ['2026-09-02'] },
      Date.parse('2026-09-03T05:10:00Z') + 1 * HOUR26);
    ck('a gap INSIDE the recorded span warns even though the tail is fresh and its note is clean',
       /class="warn"/.test(gapLine) && /09-02/.test(gapLine), gapLine);
    var neverLine = renderLine26({ rows: [], gaps: [] }, Date.now());
    ck('a rollup that has never recorded a run warns outright, rather than computing NaN hours',
       /class="warn"/.test(neverLine) && /never recorded a run/.test(neverLine), neverLine);


    head('11. Health: the page');
    var renderHealth = async function (db2) { SEEN.length = 0; SEEN_SQL.length = 0; var r = await H.healthPage({ STATS: db2, CF_ANALYTICS_TOKEN: 'tok' }, new URL('https://example.invalid/dashboard?view=health&days=7')); var b = await r.text(); ALL_HTML.push(b); return b; };
    SIM_HOURS = [{ h: '2026-09-18 13:00:00', b: '2026-09-18 13:00:00' }, { h: '2026-09-17 13:00:00', b: '2026-09-17 13:59:00' }];
    var h1 = await renderHealth(db);
    var fresh = makeDb(); fresh._ins('rollup_runs', { day: '2026-09-17', ran_at: '2026-09-18T05:10:00Z', traffic_rows: 0, usage_rows: 0, coarse: 1, note: '' });
    ck('the nightly count on time is said', /The nightly count of website visits ran on time/.test(text(await renderHealth(fresh))));
    var stale = await renderHealth(seedDeepLinkClosed());
    ck('a nightly count that stopped warns here', /Data pipeline: the last recorded run was \d+ h ago/.test(text(stale)) && !/ran on time/.test(text(stale)));
    ck('days without data are counted and named (30 and 31 Aug, and the ones before the store began)', /no data on 8 of 30 days/.test(text(h1)) && /Aug 30, Aug 31/.test(text(h1)), (/no data on [^(]*/.exec(text(h1)) || [])[0]);
    ck('...drawn as empty cells, and the rounded day as a third kind', (h1.match(/<i class="gone"/g) || []).length === 8 + 29 && (h1.match(/<i class="coarse"/g) || []).length === 1, (h1.match(/<i class="gone"/g) || []).length + ' gone');
    ck('the last simulator event is timed', /The last event came 2 hours ago/.test(text(h1)));
    ck('speed by Google’s limits: 1.5 s good, 220 ms fair, 0.02 good', /1\.5 seconds ✓ good.*220 ms △ fair.*0\.02 ✓ good/.test(text(h1)), (/1\.5 sec.{0,200}/.exec(text(h1)) || [])[0]);
    ck('the limits themselves: at the first good, past it fair, past the second poor', H.verdict('lcp', 2500) === 'good' && H.verdict('lcp', 2501) === 'fair' && H.verdict('lcp', 4001) === 'poor' && H.verdict('inp', 201) === 'fair' && H.verdict('inp', 501) === 'poor' && H.verdict('cls', 0.1) === 'good' && H.verdict('cls', 0.2501) === 'poor' && H.verdict('cls', null) === null);
    ck('the by-page tables are kept, folded', /<details class="fold"><summary>Slowest to react to a click<\/summary>[\s\S]*button\.scram/.test(h1));
    var slowRows = rowsOf((/<summary>Slowest to show the main content<\/summary>([\s\S]*?)<summary>Slowest to react/.exec(h1) || ['', ''])[1]).map(function (r) { return r.join('|'); });
    ck('slowest first by the 75th percentile, not busiest first; 3 loads are kept apart, and so are 2 that Cloudflare rounded to 20; a page with no value is not listed', slowRows.join(' ') === 'Lab /lab/|3900|25 Home page /|1500|40 Page not reported|700|12 About /about|9900|3 Legal terms /legal|8800|20', slowRows.join(' '));
    ck('...from the 500 busiest, with the small samples behind their own fold', SEEN.filter(function (q) { return /rumWebVitals[^(]*\(limit: 500/.test(q); }).length === 3 && /<summary>2 with fewer than 10 measurements, too few to trust/.test(h1));
    ck('speed is read over the last 7 days', SEEN.filter(function (q) { return /WebVitals/.test(q); }).length === 4 && SEEN.every(function (q) { return q.indexOf('2026-09-1') > 0; }));
    var lcpWas = VITALS_LCP; VITALS_LCP = { rumWebVitalsEventsAdaptiveGroups: [] }; var hE = text(await renderHealth(db)); VITALS_LCP = lcpWas;
    ck('no rows by page while the site has loads is a missing answer, not "no measurements"', /Slowest to show the main content Cloudflare sent no pages this time/.test(hE));
    SITE_VITALS_N = 0; var h0 = await renderHealth(db); SITE_VITALS_N = 40;
    ck('no measurements is said, never a perfect 0', (text(h0).match(/no measurements in 7 days/g) || []).length === 3);
    SIM_HOURS = [{ h: '2026-09-16 13:00:00', b: '2026-09-16 15:00:00' }]; THROTTLE_FAIL = true;
    var h2 = await renderHealth(db); THROTTLE_FAIL = false;
    ck('a day of silence is flagged as a possible fault', /No simulator event for 48 hours/.test(text(h2)));
    ck('a failed rate-limit check is said, not read as nothing refused', /rate-limit check failed/.test(h2) && !/No data was refused/.test(h2));

    head('12. no page carries a credential in a href');
    var leaked = ALL_HTML.filter(function (h) { return /token=/.test(h); });
    ck('across all ' + ALL_HTML.length + ' pages rendered this run, none contains "token="',
       leaked.length === 0, leaked.length ? leaked.length + ' page(s) leaked it' : 'clean');

  } finally {
    Date.now = realNow;
  }

  tally();
})().catch(function (e) {
  ck('the run completed without an unhandled exception', false, String(e && e.message || e).slice(0, 160));
  console.log(RED + (e && e.stack ? String(e.stack).split('\n').slice(0, 4).join('\n') : '') + RST);
  tally();
});

function tally() {
  console.log('\n' + BOLD + (nFail === 0 ? GREEN + 'PASS' : RED + 'FAIL') + RST +
    '  ' + nPass + ' passed, ' + nFail + ' failed, ' + (nPass + nFail) + ' checks');
  if (INJECT) {
    var caught = nFail > 0;
    console.log((caught ? GREEN + 'INJECTION CAUGHT' : RED + 'INJECTION MISSED') + RST +
      ' — "' + INJECT + '" reddened ' + nFail + ' check(s).' + (caught ? '' : ' THE GATE IS HOLLOW HERE.'));
    process.exit(caught ? 0 : 1);
  }
  process.exit(nFail === 0 ? 0 : 1);
}
