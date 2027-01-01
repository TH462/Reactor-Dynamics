/* Shared presentation helpers for the ops dashboard (dashboard.js, analytics.js).
 *
 * Everything user-visible goes through esc() — the reports view renders a player's
 * typed note, which is untrusted input displayed in a real browser.
 */

export function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[c]);
}

/* Day-of-week initial, appended to every date the dashboard prints. Th/Sa/Su are two
 * letters on purpose — T and S alone are ambiguous, which defeats the point.
 *
 * Everything in this dataset is UTC: Analytics Engine returns "YYYY-MM-DD HH:MM:SS"
 * with a space, which `new Date()` is NOT required to parse and which V8 treats as
 * LOCAL time when it does. Both would silently shift the day near midnight, so the
 * string is normalised to explicit ISO-Z first rather than trusted.
 */
const DOW = ['Su', 'M', 'T', 'W', 'Th', 'F', 'Sa'];

export function dow(s) {
  if (!s) return '';
  let iso = String(s).trim().replace(' ', 'T');
  if (!/[zZ]|[+-]\d\d:?\d\d$/.test(iso)) iso += 'Z';
  const d = new Date(iso);
  return isFinite(d.getTime()) ? DOW[d.getUTCDay()] : '';
}

// A date with its weekday: "2026-08-09 Su". Suffixed rather than prefixed so the dates
// stay left-aligned in a column.
//
// ZONE-FREE, and takes a BARE CALENDAR DAY. "2026-08-09" is a label, not an instant, so
// there is nothing here to convert — the weekday of that date is the same in every zone.
// Its callers are the ones that decide which zone the day was computed in: the traffic
// table now hands it `etDay()` output (Eastern), and the reports view hands it an R2 key's
// UTC day prefix when an id carries no parseable stamp. Point-in-time stamps must use
// `etWithDow` instead; see the note there for why the two must not be swapped.
export function withDow(s) {
  const w = dow(s);
  return w ? String(s) + ' ' + w : String(s == null ? '' : s);
}

/* ---------------------------------------------------------------- Eastern time
 *
 * The dashboard reads EASTERN, because a person reads it (owner request, 2026-08-12) —
 * every date and time on every view, since 2026-08-13. STORAGE AND QUERIES STAY UTC and
 * must: Analytics Engine stores UTC, the SQL windows are relative (NOW() - INTERVAL), the
 * GraphQL filter accepts nothing but UTC, and the R2 bundle keys are UTC day prefixes.
 * Only what is DISPLAYED is converted — where a window BOUNDARY is now chosen in Eastern
 * (`etDayStartMs`), it is still sent over the wire as UTC.
 *
 * A BUCKET IS NOT AN INSTANT, AND RELABELLING ONE IS A LIE. The traffic table's rows are
 * day buckets. The row the upstream API marks 2026-08-11 holds UTC 00:00–24:00, which in
 * Eastern is 20:00 on the 10th through 20:00 on the 11th — so stamping "ET" on that label
 * without re-grouping the underlying query moves four or five hours of every day's counts
 * into the neighbouring row while looking entirely correct. That is why the first pass at
 * this (2026-08-12) left the column UTC and said so in its header.
 *
 * The fix is to re-group, not to relabel: `analytics.js` now asks RUM for `datetimeHour`
 * and sums the hours into Eastern days here-side, via `etDay()`. Measured 2026-08-13 on
 * the live dataset before the change landed — hourly and daily grouping return IDENTICAL
 * totals over 7/30/90 days (67/51, 50/40, 50/40 pageloads/visits) at the same
 * sampleInterval, so the finer grouping neither loses rows nor drops to a coarser
 * sampling tier. Without that measurement the re-group would be trading a labelling error
 * for an accuracy one.
 *
 * DST IS HANDLED BY THE ZONE, NOT BY ARITHMETIC — `America/New_York`, so EST and EDT
 * switch themselves. A fixed −5 (or −4) offset would be right for half the year, which
 * is the failure mode worth naming: it reads correct in testing and drifts an hour in
 * March. `Intl` is available in Workers; nothing extra is loaded. Asking the zone is
 * necessary but not sufficient — WHEN you ask it also matters, and `etDayStartMs` below
 * carries the case where the obvious sampling instant gives the wrong answer.
 *
 * The abbreviation is carried in the COLUMN HEADER ("ET") rather than on every row,
 * because these columns are scanned. Single headline values print it in full.
 */
const ET_ZONE = 'America/New_York';
const ET_PARTS = new Intl.DateTimeFormat('en-CA', {
  timeZone: ET_ZONE, hour12: false,
  year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit',
  weekday: 'short', timeZoneName: 'short',
});
const EN_DOW = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

/* Accepts epoch MILLISECONDS or an Analytics Engine "YYYY-MM-DD HH:MM:SS" string.
 *
 * That string has no zone marker and `new Date()` is NOT required to parse it — V8
 * treats it as LOCAL time when it does, which on a UTC Worker is harmless and on any
 * other machine is a silent hours-long shift. It is normalised to explicit ISO-Z first,
 * exactly as `dow()` above already does. Same trap, same fix, one place each. */
function toDate(input) {
  if (input == null || input === '') return null;
  // A Date falls through to the string branch otherwise, where "Mon Aug 11 2026 …" parses
  // as nothing and the caller silently gets null — which is how `etDayStartMs` threw on
  // its own output the first time it was run.
  if (input instanceof Date) return Number.isFinite(input.getTime()) ? input : null;
  if (typeof input === 'number') return Number.isFinite(input) ? new Date(input) : null;
  let iso = String(input).trim().replace(' ', 'T');
  if (!/[zZ]|[+-]\d\d:?\d\d$/.test(iso)) iso += 'Z';
  const d = new Date(iso);
  return Number.isFinite(d.getTime()) ? d : null;
}

/* A BARE "YYYY-MM-DD" IS A DAY, NOT AN INSTANT, and must not be converted.
 *
 * The reports view falls back to the R2 key's day prefix when an id carries no parseable
 * timestamp. Treating that as midnight UTC and converting would print the PREVIOUS DAY at
 * 20:00 — a report filed on the 11th listed under the 10th, which is worse than showing a
 * date with no time. Date-only input passes through and gets its UTC weekday, exactly as
 * `withDow` would give it. */
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

function etFields(input) {
  const d = toDate(input);
  if (!d) return null;
  const p = {};
  for (const part of ET_PARTS.formatToParts(d)) p[part.type] = part.value;
  return p;
}

// "2026-08-11 21:34:07" in Eastern. Same shape as the UTC strings it replaces, so
// columns and CSVs do not change width or sort order within a zone.
export function et(input) {
  if (typeof input === 'string' && DATE_ONLY.test(input.trim())) return input.trim();
  const p = etFields(input);
  if (!p) return String(input == null ? '' : input);
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}:${p.second}`;
}

// …with the weekday initial, in the house DOW convention: "2026-08-11 21:34:07 T".
// The weekday is taken in EASTERN too — computing it from the UTC date would print the
// wrong letter for anything after 19:00 ET, which is most of an evening's traffic.
export function etWithDow(input) {
  if (typeof input === 'string' && DATE_ONLY.test(input.trim())) return withDow(input.trim());
  const p = etFields(input);
  if (!p) return String(input == null ? '' : input);
  const w = DOW[EN_DOW[p.weekday]] || '';
  return et(input) + (w ? ' ' + w : '');
}

// …and with the zone spelled out: "2026-08-11 21:34:07 T EDT". For single headline
// values, where there is room and the EST/EDT distinction is worth stating outright.
export function etFull(input) {
  if (typeof input === 'string' && DATE_ONLY.test(input.trim())) return withDow(input.trim());
  const p = etFields(input);
  if (!p) return String(input == null ? '' : input);
  return etWithDow(input) + (p.timeZoneName ? ' ' + p.timeZoneName : '');
}

// Which EASTERN calendar day an instant fell on: "2026-08-11". The bucketing key for the
// traffic table — an hour stamped 2026-08-12T02:00Z belongs to the 11th here, and that
// shift is the entire reason the table is grouped hourly and re-summed rather than read
// off the API's own day buckets.
export function etDay(input) {
  if (typeof input === 'string' && DATE_ONLY.test(input.trim())) return input.trim();
  const p = etFields(input);
  if (!p) return String(input == null ? '' : input);
  return `${p.year}-${p.month}-${p.day}`;
}

// How far the Eastern wall clock sits from UTC at a given instant, in ms. Negative west
// of Greenwich: -4h in EDT, -5h in EST. Read off the zone, never assumed.
function etOffsetMs(ms) {
  const q = etFields(ms);
  return Date.UTC(+q.year, +q.month - 1, +q.day, +q.hour, +q.minute, +q.second)
    - Math.floor(ms / 1000) * 1000;
}

/* The UTC instant at which the Eastern calendar day containing `input` BEGAN — used to
 * align the query window, so the oldest row in the table is a whole Eastern day rather
 * than the last 19 or 20 hours of one.
 *
 * TWO PASSES, AND THE SECOND IS NOT OPTIONAL. An offset is a property of an instant, not
 * of a day, so finding the instant needs the offset and finding the offset needs the
 * instant. The fix is to guess with the offset at the same wall time read as UTC, then
 * re-read the offset AT THE GUESS and re-solve; one iteration is exact because the guess
 * is already within an hour of the answer and DST moves by an hour at 02:00, not at 00:00.
 *
 * The obvious alternative — sample the offset at NOON, safely away from the switch — is
 * what this was written as first, and it is wrong on precisely the two days a year the
 * whole exercise is about, in OPPOSITE directions. Noon on 2026-03-08 is already EDT, so
 * it puts that day's start at 04:00Z when 00:00 EST is 05:00Z (an hour early, into the
 * 7th); noon on 2026-11-01 is already EST, so it puts that day's start at 05:00Z when
 * 00:00 EDT is 04:00Z (an hour late, dropping the day's first hour). Both were measured;
 * `test/run_dashboard_time.js` pins all four cases so it cannot be "simplified" back.
 *
 * A BARE "YYYY-MM-DD" IS ALREADY THE ANSWER'S DAY, and it gets the same `DATE_ONLY` guard
 * `et`, `etDay`, `etWithDow` and `etFull` carry — this one is the only member of the group
 * whose answer is a QUERY BOUNDARY rather than a label, so it is the only one where the
 * missing guard moved a number instead of a caption. Without it the string went to
 * `etFields`, parsed as midnight UTC, and came back as 19:00 or 20:00 the PREVIOUS Eastern
 * day: measured on the defect, `etDayStartMs('2026-09-20')` was 2026-09-19T04:00Z against
 * the correct 2026-09-20T04:00Z, a full 24 h early, and the same 24 h in EST
 * (2026-01-15), on spring-forward (2026-03-08) and on fall-back (2026-11-01). The two
 * live call sites in analytics.js pass `etDay(nowMs)`, so the "today" window opened
 * yesterday and swept 48 hours. Anything that is not a day and not a parseable instant
 * still returns null.
 */
export function etDayStartMs(input) {
  const s = typeof input === 'string' ? input.trim() : '';
  const p = DATE_ONLY.test(s)
    ? { year: s.slice(0, 4), month: s.slice(5, 7), day: s.slice(8, 10) }
    : etFields(input);
  if (!p) return null;
  const wall = Date.UTC(+p.year, +p.month - 1, +p.day, 0, 0, 0);
  /* "2026-02-30" has the SHAPE and is not a day, and `Date.UTC` rolls it rather than
   * refusing. MEASURED on the code as it stood before the guard above: it returned
   * 2026-03-01T05:00Z — V8 parses the string leniently, so this hole predates #797 and the
   * guard would only have widened it ("2026-13-45" was, and stays, null). A window that
   * opens in the wrong MONTH is the same class of defect as one that opens a day early, so
   * the round trip refuses it outright. An instant can never fail the round trip — its
   * fields come from the formatter, which cannot emit a date that does not exist. */
  if (new Date(wall).toISOString().slice(0, 10) !== `${p.year}-${p.month}-${p.day}`) return null;
  const guess = wall - etOffsetMs(wall);
  return wall - etOffsetMs(guess);
}

/* How many days of RUM the upstream API holds at FULL RESOLUTION. Not a preference and
 * not a guess — it is a property of Cloudflare's adaptive tiers, measured on the live
 * dataset (the numbers are in analytics.js, at the only place that consumes this). */
export const RUM_FULL_RES_DAYS = 7;

/* How a by-day row is titled: the Eastern day, its weekday letter, and — for the one row
 * a clamped window opens partway into — the word that stops it being read as a real drop
 * in traffic. A short bucket and a quiet day are the same row without it.
 *
 * A function, and exported, for one reason: written inline at the call site the only
 * available check is a regex for "(partial)", and that regex passes on
 * `(false ? ' (partial)' : '')`. Measured — it did, on the first injection run. */
export function dayLabel(day, partialDay) {
  return withDow(day) + (day != null && day === partialDay ? ' (partial)' : '');
}

/* WHERE A QUERY WINDOW MAY START: the Eastern midnight `days` back, but never earlier
 * than the full-resolution edge.
 *
 * Aligning the start to an Eastern midnight (2026-08-13) is right for the TABLE — it is
 * what makes the oldest row a whole day — and for four hours out of every twenty-four it
 * is fatal to the NUMBERS. `now - days*24h` taken between 00:00 and 04:00 UTC, which is
 * 8pm to midnight Eastern, has already rolled into the previous Eastern day, so its
 * midnight sits twenty hours the wrong side of the edge and the whole page drops to the
 * coarse tier. Nothing errors; the counts just quietly become approximations.
 *
 * Clamping trades that for a short oldest row, which the caller labels. Only inside the
 * full-resolution window: at 14/30/90 days the coarse tier is unavoidable, and trimming
 * the start there would silently shorten the window that was actually asked for.
 *
 * IT LIVES HERE, next to the helper it corrects, because this file is the one
 * `test/run_dashboard_time.js` imports — so the rule is exercised across a year of real
 * instants rather than pattern-matched out of the source. A copy in analytics.js could
 * only be tested by regex, and a regex cannot tell 8pm from 8am.
 */
export function windowStartMs(nowMs, days) {
  const want = etDayStartMs(nowMs - days * 864e5);
  if (days > RUM_FULL_RES_DAYS) return want;
  // 00:00 of (today - RUM_FULL_RES_DAYS), by arithmetic: an epoch day is exactly 864e5 ms,
  // and this edge is not a wall-clock date in any zone, so no offset belongs in it.
  const edge = nowMs - (nowMs % 864e5) - RUM_FULL_RES_DAYS * 864e5;
  return Math.max(want, edge);
}

// Whole seconds -> "45s" / "3m 12s" / "11h 34m". Never a bare decimal: these are read
// at a glance and "0.05 h" is not a glance.
export function dur(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  if (s < 60) return s + 's';
  if (s < 3600) return Math.floor(s / 60) + 'm ' + (s % 60) + 's';
  return Math.floor(s / 3600) + 'h ' + Math.round((s % 3600) / 60) + 'm';
}

/* CARDS — for RECORD lists, where `table()` is for comparisons (owner request, 2026-08-12:
 * "put the data on cards instead of infinitely expandable rows … when the screen is
 * stretched the rows become very long left to right with the data far from each other.
 * lots of wasted space").
 *
 * THE PROBLEM IS HORIZONTAL, not vertical. A wide table spends its extra width pushing
 * cells APART, so a session's id and its row count end up a screen apart and the eye has to
 * track across empty space to keep them associated — while the page shows only nine rows.
 * Extra width should buy MORE RECORDS, not more gap.
 *
 * That is what the grid does: `repeat(auto-fill, minmax(320px, 1fr))` turns a wider screen
 * into more cards per row, each one a fixed, scannable width with its fields stacked close
 * together. One column on a phone, four on a monitor, no breakpoint to maintain. The page
 * max-width in PAGE_HEAD is the other half of the same fix.
 *
 * Aggregate tables (top pages, actions, refusals, by-day) stay TABLES on purpose: those are
 * columns of numbers meant to be compared down the column, and cards would destroy exactly
 * the alignment that makes them readable. They get `width:auto` instead, so they size to
 * their content rather than to the window.
 *
 * `item` shape — every field optional except title:
 *   { title, titleHtml, href, hrefLabel, meta: [{k, v, mono}], body }
 * `titleHtml` bypasses escaping for a pre-built link; everything else is escaped here.
 */
export function cards(items) {
  if (!items || !items.length) return '<p class="muted">(none)</p>';
  return '<div class="cards">' + items.map((it) => {
    const title = it.titleHtml || esc(it.title == null ? '' : it.title);
    const meta = (it.meta || []).filter((m) => m && m.v !== '' && m.v != null).map((m) =>
      '<div class="k">' + esc(m.k) + '</div>'
      + '<div class="v' + (m.mono ? ' mono' : '') + '">' + esc(m.v) + '</div>').join('');
    return '<div class="card">'
      + '<div class="card-h">' + title + '</div>'
      + (meta ? '<div class="kv">' + meta + '</div>' : '')
      + (it.body ? '<div class="card-note">' + esc(it.body) + '</div>' : '')
      + (it.href ? '<div class="card-f"><a href="' + esc(it.href) + '">'
          + esc(it.hrefLabel || 'view') + '</a></div>' : '')
      + '</div>';
  }).join('') + '</div>';
}

/* Renders one titled section, and turns a FAILED QUERY into a visible message rather than
 * an empty frame — a silent zero is indistinguishable from "nothing happened". Lived in
 * analytics.js until the usage page (#674) needed the identical thing; two copies would
 * have been two error conventions. `fn` is async and may throw. */
export async function section(title, fn) {
  let inner;
  try { inner = await fn(); }
  catch (e) { inner = errBlock(e.message); }
  return '<section><h2>' + esc(title) + '</h2>' + inner + '</section>';
}

/* A ONE-BAR-PER-ROW MAGNITUDE CELL, for a funnel read down a table column (#674).
 *
 * NOT `barChart`: that draws a grouped column chart for a TIME SERIES, and a drop-off
 * funnel is not one — it is an ordered list where the only question is "how much shorter
 * is this row than the one above it", which the eye answers from left-aligned bars in a
 * column and cannot answer from a row of labelled columns.
 *
 * THE NUMBER STAYS IN THE CELL, not in a tooltip. A bar's length reads as a precision it
 * does not have at this site's volume, where one session can be a fifth of the bar; the
 * bar carries the shape and the printed figure carries the fact. `pct` is 0-100 and is
 * clamped, so a row somehow over its own denominator draws a full bar instead of
 * overflowing its cell. */
export function pctBar(pct, label) {
  const w = Math.max(0, Math.min(100, Number(pct) || 0));
  return '<div class="bar"><i style="width:' + w.toFixed(1) + '%"></i>'
    + '<b>' + esc(label == null ? Math.round(w) + '%' : label) + '</b></div>';
}

/* EVERY dashboard page goes out through here, which is the only reason the two privacy
 * headers below can be relied on: set them per view and the one view that forgets is the
 * one holding a player's bug-report note in a shared-device browser cache (#764).
 *
 *   Cache-Control: no-store    the bug list is other people's words; a back-button
 *                              rehydration of it on a borrowed laptop is a real leak.
 *   Referrer-Policy: no-referrer   the dashboard links OUT (a report's origin URL, the
 *                              site itself). Nothing of ours belongs in someone else's
 *                              access log, and this survived the token leaving the query
 *                              string precisely because it was never only about the token.
 *
 * `extra` is for the per-response headers a single view owns — Set-Cookie on login and
 * logout, X-Robots-Tag on the login page. It can override the two above; nothing does. */
export function html(body, status, extra) {
  const headers = {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
  };
  if (extra) for (const k of Object.keys(extra)) headers[k] = extra[k];
  return new Response(body, { status: status || 200, headers });
}

export const PAGE_HEAD = `<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
  /* WIDTH IS CAPPED AND THE PAGE IS CENTRED (2026-08-12, owner: "when the screen is
     stretched the rows become very long left to right with the data far from each other").
     Everything here used to be full-bleed — body had no max-width and every table was
     width:100% — so on a wide monitor a four-column table put its first and last cell a
     screen apart and the eye lost the row. Reading distance, not screen width, is what a
     line length should be set by. */
  body { background:#0b0f14; color:#d7e0e8; font:14px/1.5 -apple-system,Segoe UI,sans-serif;
         margin:0 auto; padding:24px 32px; max-width:1680px; }
  a { color:#5fb3d9; }
  h1 { font-size:18px; margin:0 0 16px; }
  h2 { font-size:14px; color:#8fa2b3; text-transform:uppercase; margin:0 0 8px; }
  /* width:auto, so a table is as wide as its CONTENT and no wider. The cap stops a long
     free-text cell from re-introducing the stretch on its own. */
  table { border-collapse:collapse; width:auto; max-width:100%; }
  td, th { text-align:left; padding:6px 10px; border-bottom:1px solid #1c2531; vertical-align:top; }
  th { color:#8fa2b3; font-weight:600; font-size:12px; text-transform:uppercase; }
  tr:hover td { background:#111823; }
  .note { max-width:520px; white-space:pre-wrap; }
  .mono { font-family:ui-monospace,Consolas,monospace; }
  .muted { color:#8fa2b3; }
  .num { text-align:right; font-family:ui-monospace,Consolas,monospace; }
  pre { background:#111823; padding:12px; border-radius:6px; overflow:auto; white-space:pre-wrap; }
  section { margin-bottom:24px; }
  .backlink { display:inline-block; margin-bottom:16px; }
  /* WRAPS on a phone (critic, 2026-12-15): one row pushed Sign out to 402 px on a 390 px screen. */
  nav { display:flex; flex-wrap:wrap; align-items:baseline; gap:6px 16px; margin-bottom:20px; padding-bottom:12px; border-bottom:1px solid #1c2531; }
  nav a { margin-right:0; white-space:nowrap; }
  nav a.on { color:#d7e0e8; font-weight:600; text-decoration:none; }
  .tiles { display:flex; gap:12px; flex-wrap:wrap; margin-bottom:24px; }
  .tile { background:#111823; border-radius:6px; padding:12px 18px; min-width:120px; }
  .tile .v { font-size:24px; font-family:ui-monospace,Consolas,monospace; }
  .tile .k { font-size:11px; color:#8fa2b3; text-transform:uppercase; }
  .warn { color:#d9a85f; }
  .err { color:#d97a7a; }
  /* Funnel bar (#674). A track wide enough to read a shape off, the fill left-aligned so
     the eye compares LEFT EDGES down the column, and the figure printed on top of it —
     the bar is the shape, the number is the fact. The fill colour is the chart's own
     categorical blue (see barChart's palette note), not a status colour: a bar wearing
     .warn's amber would claim a condition it does not have. */
  .bar { position:relative; min-width:180px; height:18px; background:#111823; border-radius:3px; }
  .bar i { position:absolute; inset:0 auto 0 0; background:#3987e5; border-radius:3px; }
  .bar b { position:relative; padding:0 6px; font:12px/18px ui-monospace,Consolas,monospace;
           color:#d7e0e8; font-weight:600; }
  /* Record cards. auto-fill/minmax means one column on a phone and as many as fit on a
     desktop, with no breakpoint to maintain. */
  .cards { display:grid; grid-template-columns:repeat(auto-fill,minmax(min(100%,320px),1fr)); gap:12px; }
  .card { background:#111823; border:1px solid #1c2531; border-radius:8px; padding:14px 16px; min-width:0;
          display:flex; flex-direction:column; gap:10px; }
  .card:hover { border-color:#2a3646; }
  .card-h { font-family:ui-monospace,Consolas,monospace; font-size:13px; color:#d7e0e8;
            display:flex; justify-content:space-between; gap:10px; align-items:baseline; }
  .card .kv { display:grid; grid-template-columns:auto 1fr; gap:2px 12px; font-size:12px; }
  .card .kv .k { color:#8fa2b3; text-transform:uppercase; font-size:11px; white-space:nowrap; }
  .card .kv .v { color:#d7e0e8; }
  /* THE CLAMP IS THE POINT — a long note must not make its card taller than the screen.
     line-clamp degrades to plain overflow hiding where it is unsupported, which is still
     bounded; the full text lives on the detail page. */
  /* 7.5em is 5 lines x the 1.5 line-height, and the two MUST agree: at 6.5em the height cap
     cut into line five and sliced the glyphs in half horizontally — visible only in a
     screenshot, invisible in the markup. max-height is the fallback for engines without
     line-clamp; where line-clamp works it ends the text on a whole line with an ellipsis. */
  .card-note { white-space:pre-wrap; overflow-wrap:anywhere; color:#c3cedb; font-size:13px; max-height:7.5em;
               overflow:hidden; display:-webkit-box; -webkit-line-clamp:5; -webkit-box-orient:vertical; }
  .card-f { margin-top:auto; font-size:12px; }
  /* PRESET RANGE LINKS. These are anchors rather than submit buttons, and that is the whole
     fix for #<n>: on a GET submission the browser DISCARDS the action URL's query string and
     replaces it with the form's own fields, so a per-button action carrying from/to sent the
     date inputs' CURRENT values instead -- every preset redrew the window already on screen.
     Measured in headless Edge 2026-09-20: clicking a 14d button whose own action asked for
     from=2026-09-07 navigated to from=2026-09-14, the value in the input. A preset is
     NAVIGATION, not submission; an anchor cannot have the defect. */
  a.pbtn { display:inline-block; padding:2px 10px; margin-right:4px; border-radius:4px;
           background:#111823; border:1px solid #1c2531; color:#d7e0e8; font-size:12px;
           text-decoration:none; }
  a.pbtn:hover { border-color:#2a3646; color:#5fb3d9; }
  a.pbtn.on { border-color:#5fb3d9; color:#5fb3d9; font-weight:600; }
  nav form { display:inline; margin:0 0 0 auto; }
  nav button.signout { background:none; border:0; padding:0; color:#5fb3d9; font:inherit; cursor:pointer;
                       text-decoration:underline; }
  .rng { margin:0 0 8px; } .rng a.pbtn { padding:7px 12px; font-size:14px; margin:0 6px 6px 0; }
  .rng details { display:inline-block; vertical-align:top; } .rng details[open] { display:block; } .rng summary { cursor:pointer; color:#8fa2b3; padding:7px 4px; font-size:14px; }
  .msite { color:#8fa2b3; font-size:13px; margin:0 0 8px; } .tsite { margin:0 0 10px; padding:8px 12px; border-radius:6px; background:#2a2114; border-left:3px solid #fbb315; }
  details.caveats { margin:0 0 16px; }
  details.caveats summary { cursor:pointer; color:#8fa2b3; }
  details.caveats > *:not(summary) { margin-left:16px; }
  td.nw, .nw { white-space:nowrap; }
  /* A PHONE (dashboard review 2026-12-15): at 390 px the page scrolled sideways to 764 px. A
     wide table scrolls inside its own box instead of dragging the page, a chart keeps a
     readable height, and the page padding shrinks. */
  @media (max-width: 720px) {
    body { padding:12px; }
    nav { gap:2px 11px; margin-bottom:10px; padding-bottom:6px; font-size:13.5px; }
    nav a, nav button.signout { padding:5px 0; }
    .rng a.pbtn { padding:7px 9px; margin-right:3px; }
    table { display:block; overflow-x:auto; max-width:100%; }
    svg { min-height:180px; max-width:100%; }
    .cards { grid-template-columns:1fr; }
    .bar { min-width:120px; }
    pre { max-width:100%; }
    form { max-width:100%; }
    input, select { max-width:100%; }
  }
</style>`;

/* NO CREDENTIAL IN A HREF (#764). The nav used to rewrite the shared secret onto every
 * internal link, which put it in browser history, in the address bar of every screenshot,
 * and one outbound click away from someone else's access log. Authentication is the
 * `rd_dash` cookie now; a link carries only what it is FOR — view, sid, key, raw, days. */
/* PUBLIC SITE OR TEST SITE (owner, 2027-01-01: "Add the public/test switch so I can turn it on when ready"). One choice for every page, kept in the
 * address as `site=public` or `site=test` and carried like the range. A row says its site in blob2 (report_site.js, channelSql).
 *
 * NO MARK IN THE ADDRESS IS THE PAGE AS IT WAS BEFORE THE SWITCH, to the number. Most pages then count both sites together, so neither button is lit
 * and the line under them says so; the pages that always counted the public site alone light it. To make "no mark" mean the public site alone, set
 * DEFAULT_SITE to 'public': `site=both` is then the address of both together. `release` and `preview` are the Feedback page's words of 2026-12-28. */
export const SITES = [['public', 'Public site'], ['test', 'Test site']];
export const DEFAULT_SITE = '';
const OLD_SITE = { release: 'public', preview: 'test' };
export function readSite(url) {
  const s = url ? url.searchParams.get('site') : null;
  if (s === 'both') return '';
  return SITES.some((x) => x[0] === s) ? s : Object.prototype.hasOwnProperty.call(OLD_SITE, s) ? OLD_SITE[s] : DEFAULT_SITE;
}
export const siteQs = (site) => (site === DEFAULT_SITE ? '' : '&amp;site=' + (site || 'both'));
/* The range of an address, as it stands there. */
export const datesOf = (url) => ['days', 'from', 'to'].map((k) => (/^[\w-]{1,10}$/.test(url.searchParams.get(k) || '') ? '&amp;' + k + '=' + url.searchParams.get(k) : '')).join('');

/* The switch. more: the other parts of the address to keep. mixed: what this page counts from both sites when none is picked; left out on a page that
 * counts the public site alone. test: the page's own words for the test side. counts: a number behind each name. */
export function siteBar(view, site, more, o) {
  const { mixed, test, counts } = o || {}, lit = site || (mixed ? '' : 'public');
  const at = (s) => '/dashboard' + ((view ? '&amp;view=' + view : '') + more + siteQs(s)).replace('&amp;', '?');
  const both = mixed ? ' <a href="' + at('') + '">Both sites together</a>' : '';
  return '<div class="rng" role="group" aria-label="Site">' + SITES.map(([k, name]) => '<a class="pbtn' + (lit === k ? ' on" aria-current="true' : '') + '" href="' + at(k) + '">'
      + name + (counts ? ' (' + counts[k] + ')' : '') + '</a>').join('') + '</div>'
    + (site === 'test' ? '<p class="tsite"><b>This is the test site.</b> ' + (test || 'Every number here comes from the test site, none from the public site.') + both + '</p>'
      : site ? (both ? '<p class="msite">Only the public site is counted here.' + both + '</p>' : '')
        : mixed ? '<p class="msite">' + mixed + ' Pick a site to see it alone.</p>' : '');
}

/* THE WINDOW RIDES THE NAV (review 2026-12-15): `days`, when given, is carried onto the three
 * windowed views so moving between Analytics, Usage and Sessions keeps the window picked. A
 * window, never a credential (see the note above). */
export function nav(current, range) {
  /* `range`: a readRange() answer, a number of days, or the page's URL, whose range and site are passed on untouched. */
  const d = !range ? '' : range.searchParams ? datesOf(range) + siteQs(readSite(range)) : range.qs != null ? range.qs : '&amp;days=' + Number(range);
  const link = (view, label) => {
    const href = view ? '?view=' + view + d : '/dashboard' + d.replace('&amp;', '?');
    return '<a class="' + (current === view ? 'on' : '') + '" href="' + href + '">' + label + '</a>';
  };
  /* `usage` is the FEATURE USAGE page (#674) and `features` is the feature FLAGS page.
   * Two different things with confusingly close names, and the flags view had the good
   * name first — renaming it would break every bookmark the owner holds. */
  /* ONE ENTRY PER QUESTION (OWNER, 2026-12-23): who comes, what they do, how far they get, what they say. */
  return '<nav>' + link('', 'Overview') + link('analytics', 'Visitors') + link('usage', 'Playing') + link('savannah', 'Savannah') + link('walkthroughs', 'Walkthroughs')
    + link('reports', 'Feedback') + link('health', 'Health') + link('sessions', 'Visits one by one') + link('pending', 'Pending') + link('features', 'Features')
    + '<form method="post" action="/dashboard"><input type="hidden" name="action" value="logout">'
    + '<button type="submit" class="signout">Sign out</button></form></nav>';
}

/* THE CAVEATS FOLD (review 2026-12-15): one line stays on the page, the paragraphs behind it. */
export function caveats(summary, bodyHtml) {
  return '<details class="caveats"><summary>' + summary + '</summary>' + bodyHtml + '</details>';
}

/* A table that does not lie about an empty result — "(none)" rather than a blank frame.
 * `cols` entries are {key, label, num?, raw?}; rows are plain objects.
 *
 * ⚠ `raw` SUPPRESSES ESCAPING for that column and exists for ONE thing: a cell whose value
 * this file BUILT, such as `pctBar()`. Never mark a column raw because its value happens to
 * be a string today — every value on this page ultimately came off the wire, and the only
 * reason a bar is safe is that its markup is assembled here from a clamped number. */
export function table(rows, cols) {
  if (!rows || !rows.length) return '<p class="muted">(none)</p>';
  const head = cols.map((c) => '<th' + (c.num ? ' class="num"' : '') + '>' + esc(c.label) + '</th>').join('');
  const body = rows.map((r) =>
    '<tr>' + cols.map((c) =>
      '<td' + (c.num ? ' class="num"' : '') + '>'
      + (c.raw ? (r[c.key] == null ? '' : String(r[c.key])) : esc(r[c.key])) + '</td>').join('') + '</tr>'
  ).join('');
  return '<table><tr>' + head + '</tr>' + body + '</table>';
}

export function errBlock(message) {
  return '<p class="err">query failed: ' + esc(message) + '</p>';
}
