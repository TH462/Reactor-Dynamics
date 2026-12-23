/*
 * run_dashboard_time.js — the ops dashboard reads EASTERN, everywhere.
 *
 * OWNER DIRECTIVE, 2026-08-13: "I need all dates in times in my telemetry site to be in
 * eastern time." The first pass at this (2026-08-12) converted the point-in-time stamps
 * and deliberately left the traffic table's day buckets on UTC, because relabelling a
 * bucket without re-grouping its query is a lie about what the row contains. This gate
 * covers the finished job: the conversion itself, AND the two ways it silently rots.
 *
 * WHY A GATE AT ALL — three failure modes, none of which throws or looks wrong:
 *
 *   1. DST. A fixed -5 (or -4) offset is right for half the year and drifts an hour in
 *      March. Worse, the "obviously safe" fix — sample the zone offset at NOON, away
 *      from the 02:00 switch — is wrong on exactly the two days a year this is about,
 *      in OPPOSITE directions: it puts 2026-03-08 an hour early and 2026-11-01 an hour
 *      late. That was the first implementation here and it passed every test written
 *      against an ordinary day. All four cases are pinned below.
 *   2. A RE-GROUP QUIETLY BECOMING A RELABEL. The by-day table is correct only because
 *      analytics.js asks RUM for `datetimeHour` and sums the hours into Eastern days
 *      here-side. Someone simplifying that back to the API's own `date` dimension gets
 *      a page that still says "Date (ET)" and is wrong by four or five hours in every
 *      row. Nothing about the output would look off. Pinned statically.
 *   3. A NEW VIEW PRINTING A RAW TIMESTAMP. Analytics Engine hands back UTC strings that
 *      are already shaped "YYYY-MM-DD HH:MM:SS"; dropping one straight into a cell reads
 *      as a perfectly good time and is four hours out.
 *
 * The static half STRIPS COMMENTS FIRST. Every comment in these files discusses UTC at
 * length — it has to, that is where the reasoning lives — so a scan that does not strip
 * them fails green on prose (the trap CLAUDE.md records against the Indications tab).
 *
 * STORAGE AND QUERIES STAY UTC and this gate does not object to them: Analytics Engine
 * stores UTC, the SQL windows are relative (NOW() - INTERVAL), the GraphQL filter is sent
 * as UTC because that is all it accepts, and the R2 bundle keys are UTC day prefixes.
 * Only what is DISPLAYED is converted. Checks that would forbid UTC in the query layer
 * would be forbidding the correct thing.
 *
 *   node test/run_dashboard_time.js
 */
'use strict';
var fs = require('fs');
var path = require('path');
function read(p) { return fs.readFileSync(path.join(__dirname, '..', p), 'utf8'); }

// ---------------------------------------------------------------- harness
var T = [];
function test(name, fn) {
  var checks = [];
  var ck = function (desc, pass, detail) { checks.push({ desc: desc, pass: !!pass, detail: detail }); };
  try { fn(ck); } catch (e) { ck('threw: ' + (e && e.message), false, String((e && e.stack) || e)); }
  T.push({ name: name, pass: checks.every(function (c) { return c.pass; }), checks: checks });
}
function eq(ck, desc, got, want) {
  ck(desc, String(got) === String(want), 'got ' + got + ', want ' + want);
}

/* Comments out, string literals left alone. Order matters: strings are masked FIRST so a
 * `//` inside a URL or a regex-looking literal cannot open a fake comment, then the
 * comments are removed from the masked copy and the strings restored. Doing it the other
 * way round eats half of `'https://x'`. */
function stripComments(src) {
  var strings = [];
  var masked = src.replace(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`/g, function (m) {
    strings.push(m);
    return '' + (strings.length - 1) + '';
  });
  masked = masked.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/[^\n]*/g, ' ');
  return masked.replace(/(\d+)/g, function (_, i) { return strings[+i]; });
}

// Every quoted literal in a source file, unescaped enough to test for a word.
function literals(src) {
  return (stripComments(src)
    .match(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`/g) || []);
}

/* VIEWS = the pages that RENDER AN INSTANT, which is what the Eastern sweep below is
 * about. `usage.js` (#674) is deliberately NOT one: every figure on it is a count, a
 * percentage or a duration, so it has no instant to convert and an ET import there would
 * be an unused symbol added to satisfy a gate. It is read anyway — it now owns the
 * Analytics Engine queries — and carries its own tripwire further down. */
var VIEWS = ['worker/src/dashboard.js', 'worker/src/analytics.js',
             'worker/src/sessions.js', 'worker/src/features.js'];
var SRC = {};
['worker/src/render.js', 'worker/src/usage.js'].concat(VIEWS)
  .forEach(function (p) { SRC[p] = read(p); });
var CODE = {};
Object.keys(SRC).forEach(function (p) { CODE[p] = stripComments(SRC[p]); });

// ================================================================= behaviour
// The helpers are an ES module and this runner is CommonJS, so they are imported through
// a data: URL rather than re-implemented here. Re-implementing would test the copy.
function behaviour(M) {
  test('the zone does the work, not arithmetic', function (ck) {
    ck('render.js names America/New_York', /America\/New_York/.test(CODE['worker/src/render.js']));
    // A hand-rolled offset is the failure this whole file exists to prevent, and it is
    // invisible for half the year. 4/5 hours in ms or in seconds, in either sign.
    var arith = /[-+]?\s*(?:4|5)\s*\*\s*(?:60|3600|3_600)/.test(CODE['worker/src/render.js'])
      || /1[48]000000|144e5|18e6/.test(CODE['worker/src/render.js']);
    ck('no fixed 4h/5h offset arithmetic anywhere in render.js', !arith);
    ck('Intl formatting lives ONLY in render.js', VIEWS.every(function (p) {
      return !/Intl\.DateTimeFormat/.test(CODE[p]);
    }));
  });

  test('an instant converts to the Eastern wall clock', function (ck) {
    // EDT, -4. Analytics Engine's own wire format, which carries no zone marker at all.
    eq(ck, 'AE string, EDT', M.et('2026-08-11 18:30:00'), '2026-08-11 14:30:00');
    // EST, -5. Same input shape, an hour further back — the pair a fixed offset passes
    // only one of.
    eq(ck, 'AE string, EST', M.et('2026-01-15 18:30:00'), '2026-01-15 13:30:00');
    eq(ck, 'explicit ISO-Z', M.et('2026-08-11T18:30:00Z'), '2026-08-11 14:30:00');
    eq(ck, 'epoch ms', M.et(Date.UTC(2026, 7, 11, 18, 30, 0)), '2026-08-11 14:30:00');
    eq(ck, 'a Date object', M.et(new Date(Date.UTC(2026, 7, 11, 18, 30, 0))), '2026-08-11 14:30:00');
  });

  test('the weekday follows the Eastern date, not the UTC one', function (ck) {
    // 02:00 Wednesday UTC is 22:00 TUESDAY in Eastern. Computing the letter off the UTC
    // date prints the wrong one for every evening's traffic, which is most of it.
    eq(ck, 'evening rolls the day back', M.etWithDow('2026-08-12 02:00:00'), '2026-08-11 22:00:00 T');
    eq(ck, 'daytime is unaffected', M.etWithDow('2026-08-11 18:30:00'), '2026-08-11 14:30:00 T');
    eq(ck, 'zone spelled out, EDT', M.etFull('2026-08-11 18:30:00'), '2026-08-11 14:30:00 T EDT');
    eq(ck, 'zone spelled out, EST', M.etFull('2026-01-15 18:30:00'), '2026-01-15 13:30:00 Th EST');
  });

  test('a bare date is a DAY and is never converted', function (ck) {
    /* The reports view falls back to the R2 key's day prefix when an id carries no
     * parseable stamp. Treating that as midnight UTC and converting prints the PREVIOUS
     * day at 20:00 — a report filed on the 11th listed under the 10th, which is worse
     * than a date with no time. */
    eq(ck, 'et passes it through', M.et('2026-08-12'), '2026-08-12');
    eq(ck, 'etDay passes it through', M.etDay('2026-08-12'), '2026-08-12');
    eq(ck, 'etWithDow gives it a weekday', M.etWithDow('2026-08-12'), '2026-08-12 W');
    eq(ck, 'etFull does not invent a zone for it', M.etFull('2026-08-12'), '2026-08-12 W');
    eq(ck, 'withDow is zone-free', M.withDow('2026-08-12'), '2026-08-12 W');
    /* #797 — THE MEMBER OF THE GROUP THAT WAS MISSING, and the only one whose answer is a
     * QUERY BOUNDARY rather than a label. The five above were all guarded; this one was
     * not, so a bare day parsed as midnight UTC and came back as the PREVIOUS Eastern day,
     * 24 h early. Its two live call sites (analytics.js) pass `etDay(nowMs)` — a day
     * string — so the "today" window opened yesterday and swept 48 hours. A wrong caption
     * is a wrong caption; a wrong boundary double-counts a day into every section.
     *
     * All four measured on the defect: 2026-09-20 -> 9/19, 2026-01-15 -> 1/14,
     * 2026-03-08 -> 3/07, 2026-11-01 -> 10/31. Both DST regimes and both switch days. */
    var isoOf = function (x) { return new Date(M.etDayStartMs(x)).toISOString(); };
    eq(ck, 'etDayStartMs takes a bare day as THAT day (EDT)', isoOf('2026-09-20'),
      '2026-09-20T04:00:00.000Z');
    eq(ck, '...and in EST', isoOf('2026-01-15'), '2026-01-15T05:00:00.000Z');
    eq(ck, '...on spring-forward, where the day is 23 h long', isoOf('2026-03-08'),
      '2026-03-08T05:00:00.000Z');
    eq(ck, '...and on fall-back, where it is 25 h', isoOf('2026-11-01'),
      '2026-11-01T04:00:00.000Z');
    // The guard must not swallow garbage: a non-day string is still null, not a day.
    eq(ck, 'etDayStartMs still returns null for something that is not a date',
      M.etDayStartMs('not a date'), 'null');
    /* A DATE-SHAPED STRING THAT IS NOT A DAY. Measured on the code before #797:
     * `etDayStartMs('2026-02-30')` returned 2026-03-01T05:00Z, not null — V8 parses it
     * leniently, so the roll-over predates the guard, and `Date.UTC` would have kept
     * rolling it. The round-trip check in the helper refuses it. ("2026-13-45" was already
     * null and still is; it is here so the pair cannot drift apart.) */
    eq(ck, '...for a date-shaped string that is not a real day', M.etDayStartMs('2026-02-30'),
      'null');
    eq(ck, '...and for one that is not even a month', M.etDayStartMs('2026-13-45'), 'null');
  });

  test('an instant lands in the right Eastern DAY', function (ck) {
    // The bucketing key for the traffic table. 02:00Z belongs to the previous ET day;
    // 04:00Z (EDT midnight) is the first hour of the new one, and 03:59Z is not.
    eq(ck, '02:00Z is the previous day', M.etDay('2026-08-12T02:00:00Z'), '2026-08-11');
    eq(ck, '03:59Z is still the previous day', M.etDay('2026-08-11T03:59:00Z'), '2026-08-10');
    eq(ck, '04:00Z opens the day (EDT)', M.etDay('2026-08-11T04:00:00Z'), '2026-08-11');
    eq(ck, '04:30Z is still the previous day (EST)', M.etDay('2026-01-15T04:30:00Z'), '2026-01-14');
    eq(ck, '05:00Z opens the day (EST)', M.etDay('2026-01-15T05:00:00Z'), '2026-01-15');
  });

  /* EVERY INPUT IN THIS SUITE IS AN INSTANT, and that is why it stayed green through #797.
   * `etDayStartMs` was missing the `DATE_ONLY` guard its four siblings carry, so a bare
   * "YYYY-MM-DD" fell through to `etFields` and came back a day early — and nothing here,
   * not the four switch-day cases and not the 365-day sweep below, ever handed it a day
   * STRING. The string half is now covered in 'a bare date is a DAY', and the invariant
   * that binds the two together is at the end of this suite. Adding an instant case here
   * does not widen the coverage; adding a string one does. */
  test('a day BEGINS at the right instant, including both DST switches', function (ck) {
    var iso = function (x) { return new Date(M.etDayStartMs(x)).toISOString(); };
    eq(ck, 'ordinary EDT day', iso('2026-08-11 15:00:00'), '2026-08-11T04:00:00.000Z');
    eq(ck, 'ordinary EST day', iso('2026-01-15 15:00:00'), '2026-01-15T05:00:00.000Z');
    /* THE TWO THAT CAUGHT THE FIRST IMPLEMENTATION. Noon on the spring-forward day is
     * already EDT, so an offset sampled there dates the day's start an hour EARLY, into
     * the 7th; noon on the fall-back day is already EST, so it dates it an hour LATE and
     * loses the day's first hour. Neither is visible on any other day of the year. */
    eq(ck, 'spring forward — the day still starts at 00:00 EST', iso('2026-03-08 15:00:00'),
      '2026-03-08T05:00:00.000Z');
    eq(ck, 'the day after it starts at 00:00 EDT', iso('2026-03-09 15:00:00'),
      '2026-03-09T04:00:00.000Z');
    eq(ck, 'fall back — the day still starts at 00:00 EDT', iso('2026-11-01 15:00:00'),
      '2026-11-01T04:00:00.000Z');
    eq(ck, 'the day after it starts at 00:00 EST', iso('2026-11-02 15:00:00'),
      '2026-11-02T05:00:00.000Z');
    eq(ck, 'accepts epoch ms', iso(Date.UTC(2026, 7, 11, 15)), '2026-08-11T04:00:00.000Z');
    eq(ck, 'accepts a Date', iso(new Date(Date.UTC(2026, 7, 11, 15))), '2026-08-11T04:00:00.000Z');

    /* A FULL YEAR, both directions. Two spot cases can be satisfied by a lookup that is
     * wrong everywhere else, so every day of 2026 is asserted to be its own container:
     * the returned instant must fall inside the day it was asked about, and one
     * millisecond earlier must not. That is the property a window boundary needs, and it
     * is the one an off-by-an-hour offset breaks. */
    var bad = [];
    for (var t = Date.UTC(2026, 0, 1, 12); t < Date.UTC(2027, 0, 1, 12); t += 864e5) {
      var s = M.etDayStartMs(t);
      if (M.etDay(s) !== M.etDay(t) || M.etDay(s - 1) === M.etDay(s)) bad.push(M.etDay(t));
    }
    ck('365 days each contain their own start, and not the instant before it',
      bad.length === 0, bad.slice(0, 5).join(', '));

    /* #797 — THE INVARIANT THE LIVE CALL SITES ACTUALLY RELY ON, asserted behaviourally.
     *
     * analytics.js opens its live "today" window at `etDayStartMs(today)` where `today` is
     * `etDay(nowMs)` — a DAY STRING. So the property the page needs is that routing an
     * instant through its day name changes nothing:
     *
     *     etDayStartMs(etDay(t)) === etDayStartMs(t)
     *
     * THE CHECK THAT USED TO STAND HERE WAS A REGEX OVER analytics.js's SOURCE asserting
     * the spelling `new Date(etDayStartMs(today))`. The spelling was never wrong. The
     * helper was, for both call sites, for as long as they existed — and the regex was
     * green the entire time, on the very line it is named after. A source scan cannot
     * express a round trip; this can, and this is what would have caught it.
     *
     * A YEAR OF INSTANTS at four hours apart, so the sweep crosses both switch days inside
     * the switch hour rather than stepping over it: 2,190 samples. On the defect every
     * single one was 24 h out (measured: 2,190 of 2,190 before the fix, 0 after). */
    var drift = [];
    for (var u = Date.UTC(2026, 0, 1, 0); u < Date.UTC(2027, 0, 1, 0); u += 4 * 3600e3) {
      if (M.etDayStartMs(M.etDay(u)) !== M.etDayStartMs(u)) drift.push(M.et(u));
    }
    ck('a day string and an instant inside that day open the SAME window, all year',
      drift.length === 0, drift.length + ' of 2190 disagree; first: ' + drift.slice(0, 3).join(', '));
    // The two switch days named outright, so a failure says WHICH regime broke rather than
    // only how many samples did.
    eq(ck, 'spring forward — the day name and 15:00 that day agree',
      M.etDayStartMs('2026-03-08'), M.etDayStartMs(Date.UTC(2026, 2, 8, 19)));
    eq(ck, 'fall back — the day name and 15:00 that day agree',
      M.etDayStartMs('2026-11-01'), M.etDayStartMs(Date.UTC(2026, 10, 1, 19)));
  });

  test('the 7d window never reaches past the full-resolution edge', function (ck) {
    /* THE COST OF THE EASTERN ALIGNMENT, and it took three days to surface because it is
     * only wrong for four hours out of every twenty-four.
     *
     * RUM holds full resolution behind a fixed edge at 00:00 UTC of (today - 7). It is a
     * cliff, measured on the live dataset 2026-08-17 one second either side:
     * datetime_geq 2026-08-09T23:59:59Z answered at sampleInterval 10 (50 pageloads),
     * 2026-08-10T00:00:00Z at sampleInterval 1 (67). Cross it and EVERY table on the page
     * is rounded to +/-10 — the by-day rows, top pages, referrers, countries, devices,
     * because they all share one window start. Nothing errors and no row is missing.
     *
     * `now - 7*24h` between 00:00 and 04:00 UTC — 8pm to midnight Eastern — is already in
     * the previous Eastern day, so its midnight lands 20 hours the wrong side. The old
     * UTC-midnight expression sat exactly ON the edge at every hour of the day, which is
     * why nobody had ever seen the 7d view round before.
     *
     * A YEAR OF HOURS, not a handful of spot checks: the defect is a function of the
     * hour-of-day, so a test that samples one hour proves nothing about the other 23. */
    var DAY = 864e5;
    var edgeOf = function (now) { return now - (now % DAY) - 7 * DAY; };
    var iso = function (x) { return new Date(x).toISOString(); };

    var past = [], notMidnight = [], short = [];
    for (var t = Date.UTC(2026, 0, 1); t < Date.UTC(2027, 0, 1); t += 36e5) {
      var f = M.windowStartMs(t, 7);
      if (f < edgeOf(t)) past.push(iso(t));
      // Unclamped, it must still be a true Eastern midnight — the clamp is allowed to
      // shorten the window, never to leave it on some arbitrary instant.
      if (f > edgeOf(t) && f !== M.etDayStartMs(f)) notMidnight.push(iso(t));
      // And it must still be a WEEK. A clamp that silently returned `now` would satisfy
      // every check above while showing a day of traffic under a 7d heading.
      if (t - f < 6.5 * DAY) short.push(iso(t) + ' -> ' + iso(f));
    }
    ck('8760 hours: never earlier than the edge', past.length === 0,
      past.length + ' bad, first: ' + past.slice(0, 3).join(', '));
    ck('8760 hours: an unclamped start is an Eastern midnight', notMidnight.length === 0,
      notMidnight.length + ' bad, first: ' + notMidnight.slice(0, 3).join(', '));
    ck('8760 hours: the window is still at least 6.5 days wide', short.length === 0,
      short.length + ' bad, first: ' + short.slice(0, 3).join(', '));

    /* The two instants that separate the fix from the defect. 01:39Z is 21:39 Eastern —
     * the reading that found this in the wild. Both name the SAME calendar day back, and
     * the unclamped form answers 20 hours apart for them. */
    eq(ck, 'evening (21:39 ET) clamps to the edge',
      iso(M.windowStartMs(Date.UTC(2026, 7, 17, 1, 39), 7)), '2026-08-10T00:00:00.000Z');
    eq(ck, 'daytime (14:00 ET) keeps the Eastern midnight',
      iso(M.windowStartMs(Date.UTC(2026, 7, 17, 18, 0), 7)), '2026-08-10T04:00:00.000Z');
    eq(ck, 'the unclamped answer for that evening, for the record',
      iso(M.etDayStartMs(Date.UTC(2026, 7, 17, 1, 39) - 7 * DAY)), '2026-08-09T04:00:00.000Z');

    /* WIDER WINDOWS ARE LEFT ALONE. Past the edge the coarse tier is unavoidable, so
     * clamping would buy nothing and silently shorten the window that was asked for —
     * a 30d heading over 7 days of traffic is a worse lie than a rounded number. */
    eq(ck, '30d is not clamped',
      iso(M.windowStartMs(Date.UTC(2026, 7, 17, 1, 39), 30)), '2026-07-17T04:00:00.000Z');
    eq(ck, '90d is not clamped',
      iso(M.windowStartMs(Date.UTC(2026, 7, 17, 1, 39), 90)), '2026-05-18T04:00:00.000Z');
    eq(ck, '14d is not clamped',
      iso(M.windowStartMs(Date.UTC(2026, 7, 17, 1, 39), 14)), '2026-08-02T04:00:00.000Z');
    // A 1d window is nowhere near the edge and must be untouched by any of this.
    eq(ck, '1d is an Eastern midnight, unclamped',
      iso(M.windowStartMs(Date.UTC(2026, 7, 17, 1, 39), 1)), '2026-08-15T04:00:00.000Z');

    // EST, the other half of the year: the edge is zone-free, the alignment is not.
    eq(ck, 'winter evening clamps to the edge',
      iso(M.windowStartMs(Date.UTC(2026, 0, 15, 2, 30), 7)), '2026-01-08T00:00:00.000Z');
    eq(ck, 'winter daytime keeps the Eastern midnight',
      iso(M.windowStartMs(Date.UTC(2026, 0, 15, 18, 0), 7)), '2026-01-08T05:00:00.000Z');
  });

  test('a short oldest bucket says so on the row', function (ck) {
    /* The clamp above buys exact counts by opening the window partway into the oldest
     * Eastern day. That row is then a few hours of traffic under a full day's date, and a
     * trimmed bucket and a genuinely quiet day are the SAME ROW without the word — which
     * is the misreading the Eastern alignment was built to remove in the first place.
     *
     * Checked here rather than by scanning analytics.js because the scan cannot do it: a
     * regex for "(partial)" passes on `(false ? ' (partial)' : '')`, measured on the first
     * injection run of this very check. The literal being present is not the claim. */
    eq(ck, 'the partial day is marked', M.dayLabel('2026-08-09', '2026-08-09'), '2026-08-09 Su (partial)');
    eq(ck, 'every other day is not', M.dayLabel('2026-08-10', '2026-08-09'), '2026-08-10 M');
    eq(ck, 'no partial day, no marks', M.dayLabel('2026-08-09', null), '2026-08-09 Su');
    // The unclamped case passes null, and `withDow(null)` is ''. Two nulls must not match
    // each other into a phantom marked row.
    eq(ck, 'null does not mark itself', M.dayLabel(null, null), '');
  });

  test('unparseable input degrades to the input, never to a wrong time', function (ck) {
    eq(ck, 'empty string', M.et(''), '');
    eq(ck, 'null', M.et(null), '');
    eq(ck, 'garbage survives as itself', M.et('not a date'), 'not a date');
    eq(ck, 'etDay of garbage', M.etDay('not a date'), 'not a date');
    ck('etDayStartMs of garbage is null', M.etDayStartMs('not a date') === null);
  });
}

// ================================================================= source
test('no view prints a UTC label to the reader', function (ck) {
  /* Comments are stripped first — every one of these files argues about UTC at length,
   * because that is where the reasoning has to live. A scan that reads the prose passes
   * green on the very sentence explaining the bug. */
  VIEWS.concat(['worker/src/render.js']).forEach(function (p) {
    var hits = literals(SRC[p]).filter(function (s) { return /UTC/.test(s); });
    ck(p.replace('worker/src/', '') + ' has no UTC in a rendered string', hits.length === 0,
      hits.join(' | '));
  });
  // The positive half: the pages SAY which zone they are in, or the reader has to guess.
  ck('the reports view states the zone', /Times are Eastern/.test(SRC['worker/src/dashboard.js']));
  ck('the analytics view states the zone', /<b>Eastern<\/b>/.test(SRC['worker/src/analytics.js']));
  ck('the sessions view states the zone', /<b>Eastern<\/b>/.test(SRC['worker/src/sessions.js']));
});

test('the traffic table is RE-GROUPED into Eastern days, not relabelled', function (ck) {
  var a = CODE['worker/src/analytics.js'];
  /* This is the check with the most consequence in the file. Asking RUM for `date` gets
   * UTC calendar days; the row marked 2026-08-11 holds 20:00 on the 10th through 20:00
   * on the 11th Eastern. A page built on that dimension and headed "Date (ET)" is wrong
   * by four or five hours in every row and looks entirely correct. */
  ck('the by-day query groups by datetimeHour', /rumGroup\(\s*'datetimeHour'/.test(a));
  ck("no query asks for the API's own UTC `date` dimension", !/rumGroup\(\s*'date'/.test(a));
  /* WAS `/etDay\(d\.datetimeHour\)/` -- hour rows summed into Eastern days after the fetch.
   * Country x referrer x day stopped hour-bucketing on 2026-09-20: closed days come from the
   * first-party store already keyed by Eastern day, and only TODAY is fetched live, so there
   * is one day and nothing to bucket. THE PROPERTY IS UNCHANGED and now holds at the QUERY
   * rather than after it -- the live window STARTS at Eastern midnight. That is strictly
   * harder to get wrong, so the check follows the mechanism instead of the old literal. */
  /* WAS `the live "today" window opens at EASTERN midnight, not UTC`, asserting exactly
   * this spelling as if the spelling were the property. It was not. #797: `etDayStartMs`
   * had no `DATE_ONLY` guard, `today` is a day STRING, and the window opened at Eastern
   * midnight YESTERDAY — 48 hours, double-counting a day into the hollow chart point, all
   * nine breakdown sections and both referrer views. This regex was green throughout, on
   * the line it was named after, because the call site was never what was wrong.
   *
   * THE PROPERTY MOVED, it was not dropped: 'a day string and an instant inside that day
   * open the SAME window, all year' in the behaviour half asserts the round trip these two
   * call sites rely on. What is left here is a DELETION TRIPWIRE and is labelled as one —
   * it can tell you the helper stopped being called; it cannot tell you it is right. */
  ck('the live "today" window is still DERIVED from the helper (deletion tripwire only)',
    /todayFromIso\s*=\s*new Date\(etDayStartMs\(today\)\)/.test(a)
    && /todayFrom\s*=\s*new Date\(etDayStartMs\(today\)\)/.test(a));
  ck('...and the by-day headline still buckets its hours with etDay()',
    /etDay\(\s*d\.datetimeHour\s*\)/.test(a) || /dailyTotals\(/.test(a));
  ck('the column says ET', /label:\s*'Date \(ET\)'/.test(a));
  /* The limit must cover every hour in the window or the tail is dropped silently — the
   * rows simply stop, which reads as a quiet week rather than as a truncation. Rewritten
   * for #764 Unit 2b's arbitrary window: the window length is `allDays.length`, not a
   * `days` parameter — there is no longer a fixed preset count to name. */
  /* WAS `/allDays\.length \* 24/` -- the hourly limit had to cover every hour in the window.
   * The harm it guarded is SILENT TRUNCATION: rows simply stop, which reads as a quiet week.
   * Since 2026-09-20 the closed days come from D1, where no Cloudflare row limit applies at
   * all, and the live fetch is a SINGLE Eastern day -- so a window-scaled limit is not just
   * obsolete, it would now be wrong. The property is asserted against what protects it now:
   * the live fetch is one day, and the floor under its limit is generous for one day's
   * country x referrer cardinality. (Neither form DETECTS truncation -- that gap is real and
   * is tracked separately; this check has never closed it.) */
  ck('the country x referrer live fetch is scoped to today alone',
    /* `[\s\S]{0,140}?` and not `[^)]*`: the call spans two physical lines AND contains
     * `Math.max(limit, 500)`, whose own `)` ends a negated-class match early. */
    /rumGroup\('countryName refererHost requestHost'[\s\S]{0,140}?todayFromIso, todayToIso\)/.test(a));
  ck('...and its row limit has a floor rather than riding on the window length',
    /hybridCountryReferrerDay\(500\)/.test(a) && /Math\.max\(limit, 500\)/.test(a));
});

/* #764 UNIT 2b REWROTE THE WINDOW ENTIRELY — arbitrary [from,to] read from the first-party
 * store for closed days, replacing the fixed `windowStartMs(nowMs, days)` preset this suite
 * used to pin. `windowStartMs` still exists and is still called (see render.js's own header:
 * "Do not delete it... scope it"), just for the one place that is STILL a fixed trailing
 * window — Web Vitals, which can never become a trend because `traffic_daily` stores no
 * percentiles. These checks were rewritten alongside that change, not merely relaxed:
 * each still asserts the property it protects, against the new mechanism that protects it. */
test('the arbitrary window: whole Eastern days by construction, and CLAMPED to the store', function (ck) {
  var a = CODE['worker/src/analytics.js'];
  /* windowStartMs's coarse-tier-edge clamp still guards the one FIXED, trailing-window
   * Cloudflare query left on the page — Web Vitals — scoped exactly as render.js's header
   * requires ("still governs the live Cloudflare half"). */
  ck('Web Vitals still uses windowStartMs, scoped to its own fixed 7-day query',
    /const vFrom = new Date\(windowStartMs\(nowMs, RUM_FULL_RES_DAYS\)\)\.toISOString\(\)/.test(a));
  /* The old form: `new Date(...).toISOString().slice(0, 11) + '00:00:00Z'` — a UTC
   * midnight. It leaves the oldest row holding the last 19 or 20 hours of its Eastern
   * day, which reads as a quiet morning rather than as a partial bucket. */
  ck('no UTC-midnight string surgery survives', !/toISOString\(\)\.slice\(0,\s*11\)/.test(a));

  /* The OLD clamp shortened the oldest bucket of a `now - N*24h` window and needed a
   * `partialDay` concept to say so. The NEW picker cannot produce that case at all — `from`
   * is always a whole Eastern day (`stats.parseDay` accepts nothing else), so the only
   * "partial" day left is TODAY, which has no first-party row yet and is fetched live. */
  ck('a picked start before the store is CLAMPED to the store’s first day',
    /if \(sr && from < sr\.first\) \{/.test(a));
  ck('today, and only today, is marked partial', /partial: true/.test(a) && /if \(day === today\)/.test(a));
  // The labelling itself is pinned behaviourally above; this is only that the by-day
  // table routes through it and hands it the row it actually computed.
  ck('the by-day rows are titled by dayLabel', /dateLabel: dayLabel\(r\.day, r\.partial \? r\.day : null\)/.test(a));
  ck('and the marker is explained inline, next to the row it marks',
    /today, live/.test(a) && /today, live and partial/.test(a));

  /* The old warning opened "Window > 7 days:" — a claim about the window rather than
   * about the answer, and false for every one of the four hours a day the 7d view was
   * rounding. It named the wrong cause to the one person who could have caught it. */
  ck('the coarse warning does not attribute itself to the window size',
    !/Window &gt; 7 days/.test(a));
  // The breakdown sections' source note still names the actual rounding factor it got,
  // not just "rounded" with no number — `breakdownCoarse` is this file's renamed `g.coarse`.
  /* STRENGTHENED 2026-09-20, after this check caught a real regression. The migration to the
   * first-party store replaced `'rounded to the nearest ' + breakdownCoarse` -- the interval
   * Cloudflare actually returned -- with a HARD-CODED 'coarse (+/-10)'. Right today, and a
   * confidently wrong number the moment Cloudflare's coarse tier is not 10. The fix carries
   * MAX(sample_interval) out of stats.dayCountryReferrer and prints it, so the check now
   * asserts the ABSENCE of the literal as well as the presence of the measured value.
   * FIVE OTHER SITES on the page still print the '+/-10' literal; they are the same latent
   * defect, deliberately not fixed in that change, and this check does not cover them. */
  ck('the section reports the interval it MEASURED, not a hard-coded 10',
    /coarse \(±' \+ r\.si \+ '\)/.test(a)
      && /rounded to the nearest ' \+ \(worstSi/.test(a));
  ck('...and that section no longer hard-codes the interval anywhere',
    !/countryReferrerDayNote[\s\S]{0,400}coarse \(±10\)/.test(a));
});

test('every view routes its instants through the Eastern helpers', function (ck) {
  var ET = /\b(et|etWithDow|etFull|etDay)\b/;
  VIEWS.forEach(function (p) {
    var imports = (/import\s*\{([^}]*)\}\s*from\s*'\.\/render\.js'/.exec(CODE[p]) || [, ''])[1];
    ck(p.replace('worker/src/', '') + ' imports an ET helper', ET.test(imports), imports.trim());
  });
  /* An Analytics Engine timestamp is already shaped "YYYY-MM-DD HH:MM:SS", so a raw one
   * in a cell looks like a perfectly good time and is four hours out. The columns that
   * carry one are named here; each must be wrapped where it is rendered. */
  var s = CODE['worker/src/sessions.js'];
  ck('sessions: the written time is converted', /etWithDow\(r\.timestamp\)/.test(s));
  ck('sessions: first_seen is converted', /whenText\(v\.first_seen, today\)/.test(s) && /function whenText\(ts, today\) \{\s*const e = et\(ts\)/.test(s));
  var d = CODE['worker/src/dashboard.js'];
  ck('reports: the list is converted', /etWithDow\(when\)/.test(d));
  ck('reports: the detail heading is converted', /etFull\(when\)/.test(d));
  ck('features: the KV stamp is converted', /etFull\(updated\)/.test(CODE['worker/src/features.js']));
  /* THE USAGE PAGE'S TRIPWIRE. It is exempt from the import sweep above because it prints
   * no instant — so the thing worth pinning is that it still does not. An Analytics Engine
   * timestamp is already shaped "YYYY-MM-DD HH:MM:SS", so the first one rendered there
   * would look like a perfectly good time and be four hours out, with no ET helper in the
   * file to have been forgotten. The day a column below is legitimately wanted, import
   * `etWithDow` and wrap it — do not delete this check. */
  var u = CODE['worker/src/usage.js'];
  var stamps = /\{\s*key:\s*'(timestamp|first_seen|last_seen|when|day|date|ran_at)'/.exec(u);
  ck('usage: no raw Analytics Engine timestamp is rendered', !stamps,
    stamps ? 'column ' + stamps[1] + ' needs an ET helper' : '');
});

test('storage and queries stay UTC — deliberately', function (ck) {
  /* The other direction, and it matters as much: converting a STORED value would shift
   * the R2 key space and break every existing bundle's prefix, and the GraphQL filter
   * only accepts UTC. These pin the boundary so a later "make it all Eastern" pass does
   * not walk past the display layer. */
  ck('bundle keys are still minted from a UTC day',
    /toISOString\(\)\.slice\(0, 10\)/.test(CODE['worker/src/index.js'] = stripComments(read('worker/src/index.js'))));
  ck('the KV stamp is still written in UTC',
    /updated: new Date\(\)\.toISOString\(\)/.test(CODE['worker/src/features.js']));
  /* MOVED TO usage.js (#674) — the in-sim block left the analytics page, and with it every
   * Analytics Engine query in the tree. This check followed the CODE rather than staying
   * pointed at a file that no longer runs one; left where it was it would have gone green
   * over a page with nothing to assert about. */
  ck('the SQL window is the shared Eastern-day clause, sent as UTC instants',
    /windowClause\(range\.from, range\.to\)/.test(CODE['worker/src/usage.js']));
  ck('the GraphQL filter is still sent as UTC ISO',
    /toISOString\(\)/.test(CODE['worker/src/analytics.js']));
});

// ================================================================= report
(async function main() {
  var src = read('worker/src/render.js');
  var M;
  try {
    M = await import('data:text/javascript;base64,' + Buffer.from(src, 'utf8').toString('base64'));
  } catch (e) {
    // render.js is an ES module and this runner is CommonJS. A data: URL is the only way
    // to execute it here without a package.json declaring module type for the whole repo.
    T.push({ name: 'import worker/src/render.js', pass: false,
      checks: [{ desc: 'data: URL import failed: ' + e.message, pass: false }] });
    M = null;
  }
  if (M) behaviour(M);

  var C = { red: '[31m', green: '[32m', dim: '[2m', bold: '[1m', off: '[0m' };
  var passS = 0, failS = 0, passC = 0, failC = 0;
  T.forEach(function (t) {
    t.pass ? passS++ : failS++;
    t.checks.forEach(function (c) { c.pass ? passC++ : failC++; });
    console.log((t.pass ? C.green + 'PASS' : C.red + 'FAIL') + C.off + '  ' + t.name +
      C.dim + '  (' + t.checks.filter(function (c) { return c.pass; }).length + '/' + t.checks.length + ')' + C.off);
    t.checks.filter(function (c) { return !c.pass; }).forEach(function (c) {
      console.log('   ' + C.red + '✗' + C.off + ' ' + c.desc + (c.detail ? C.dim + '  — ' + c.detail + C.off : ''));
    });
  });
  console.log('\n' + C.bold + '─'.repeat(42) + C.off);
  console.log(C.bold + (failS ? C.red + 'DASHBOARD TIME: FAIL' : C.green + 'DASHBOARD TIME: OK') + C.off +
    '   Suites: ' + passS + '/' + (passS + failS) + '   Checks: ' + passC + '/' + (passC + failC));
  process.exit(failS ? 1 : 0);
})();
