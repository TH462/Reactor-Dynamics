/* RETURNING PLAYERS on the Analytics page (owner, 2026-12-15: "Add the returning players to the
 * analytics").
 *
 * WHAT IS READ: `session_start` carries `returning` (doubles[12], SQL double13: 1 this device had
 * been here before, 0 first visit, -1 not reported) and `days_since_last` (doubles[13], SQL
 * double14: whole days since the previous visit, capped at 365) since #816 (Alpha 1.8.1). Both
 * are computed from two device-local dates that are never sent; there is no identifier.
 *
 * NOT IN THE ROLLUP, ON PURPOSE: usage_daily keys session_start on `initial_state` (index.js
 * KEY_OF) and keeps no doubles, so these live only in Analytics Engine (3-month retention). The
 * page's longest window preset is 90 days, so nothing it offers is lost; changing session_start's
 * key would break every reader that matches blob5 against an initial-state id (guided starts).
 *
 * THE SINCE-EDGE: a session_start written before the Worker carried the pair reads 0 ("first
 * visit"), not -1, so rows older than RETURNING_SINCE are excluded by time AND `double13 >= 0`.
 * MEASURED 2026-12-15 against the live store: the last row the old Worker wrote is 2026-10-01
 * 19:04:27 UTC, the new Worker's first (-1 sentinel) 19:06:16, and the FIRST PUBLIC session_start
 * carrying `returning` 21:04:53 (the 1.8.1 PR merged 20:51). Rows between read -1 and are excluded
 * by `double13 >= 0` anyway; the edge is the first real report.
 *
 * Simulator sessions only by construction (session_start is filed by the simulator, never by a
 * site page); dev rows and bot sessions excluded the same way as Feature usage and Sessions. */
import { sql, DATASET } from './cfapi.js';
import { botFilter, botNote } from './filters.js';
import { channelSql } from './report_site.js';
import { etDayStartMs, esc, table, pctBar } from './render.js';
import { priorRange, nextDay, dayRange } from './stats.js';

export const RETURNING_SINCE_TS = '2026-10-01 21:04:53';
export const RETURNING_SINCE_DAY = '2026-10-01';
const SINCE_SQL = `toDateTime('${RETURNING_SINCE_TS}')`;
const CAP = 20000;

export const BUCKETS = [
  { label: 'came back the same day', test: (d) => d === 0 },
  { label: 'came back after 1–7 days', test: (d) => d >= 1 && d <= 7 },
  { label: 'came back after 8–30 days', test: (d) => d >= 8 && d <= 30 },
  { label: 'came back after more than 30 days', test: (d) => d > 30 },
];

const isoAt = (ms) => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');
export function windowClause(from, to) {
  return `timestamp >= toDateTime('${isoAt(etDayStartMs(from))}')`
    + ` AND timestamp < toDateTime('${isoAt(etDayStartMs(nextDay(to)))}')`;
}

// -> { total, ret, first, buckets: [n,n,n,n], capped, bots }
// `botList`: a botFilter answer that already covers the window, so a page reads it once.
export async function readReturning(apiToken, from, to, botList, site) {
  const since = windowClause(from, to);
  const bots = botList || await botFilter(apiToken, since, site);
  // double13 is named only once a row is known to exist: a double no row carries is a 422 (usage.js).
  const any = await sql(apiToken, `SELECT count() AS n FROM ${DATASET} WHERE blob1 = 'session_start'
      AND ${channelSql(site)} AND ${since}${bots.where} AND timestamp >= ${SINCE_SQL}`);
  const rows = !Number(any[0] && any[0].n) ? [] : await sql(apiToken, `SELECT blob4 AS s, max(double13) AS r, max(double14) AS d
      FROM ${DATASET} WHERE blob1 = 'session_start' AND ${channelSql(site)} AND double13 >= 0
        AND ${since} AND timestamp >= ${SINCE_SQL}${bots.where}
      GROUP BY s LIMIT ${CAP + 1}`);
  const use = rows.slice(0, CAP);
  const out = { total: use.length, ret: 0, first: 0, buckets: BUCKETS.map(() => 0), capped: rows.length > CAP, bots };
  for (const row of use) {
    if (Number(row.r) === 1) {
      out.ret++;
      const d = Number(row.d);
      const i = BUCKETS.findIndex((b) => b.test(d));
      if (i >= 0) out.buckets[i]++;
    } else out.first++;
  }
  return out;
}

const pct = (a, b) => (b > 0 ? Math.round((1000 * a) / b) / 10 : null);

export async function returningSection(apiToken, from, to, botList, site) {
  if (to < RETURNING_SINCE_DAY) {
    return '<p class="muted">Not recorded for this window: the simulator started reporting returning '
      + 'players on ' + RETURNING_SINCE_DAY + ' (Alpha 1.8.1).</p>';
  }
  const prior = priorRange(from, to);
  const [cur, prev] = await Promise.all([readReturning(apiToken, from, to, botList, site),
    prior.from <= RETURNING_SINCE_DAY ? null : readReturning(apiToken, prior.from, prior.to, botList, site)]);
  const n = dayRange(from, to).length;
  let cmp;
  if (prior.from <= RETURNING_SINCE_DAY) {
    cmp = '<span class="muted">No earlier period to compare: the ' + n + ' day(s) before this window ('
      + esc(prior.from) + ' to ' + esc(prior.to) + ') reach back to or before ' + RETURNING_SINCE_DAY
      + ', when this was first recorded.</span>';
  } else {
    const a = pct(cur.ret, cur.total), b = pct(prev.ret, prev.total);
    cmp = a == null || b == null
      ? '<span class="muted">No comparison: ' + (a == null ? 'this window has no simulator sessions'
        : 'the earlier ' + n + ' day(s) (' + esc(prior.from) + ' to ' + esc(prior.to) + ') had no simulator sessions') + '.</span>'
      : 'Previous ' + n + ' day(s) (' + esc(prior.from) + ' to ' + esc(prior.to) + '): <b>' + b + '% returning</b> ('
        + prev.ret + ' of ' + prev.total + ' sessions), so ' + (a === b ? 'no change'
          : (a > b ? 'up ' : 'down ') + Math.abs(Math.round((a - b) * 10) / 10) + ' points') + '.';
  }
  const share = pct(cur.ret, cur.total);
  const tiles = '<div class="tiles">'
    + '<div class="tile"><div class="v">' + cur.total + '</div><div class="k">Simulator sessions</div></div>'
    + '<div class="tile"><div class="v">' + cur.first + '</div><div class="k">First-visit sessions</div></div>'
    + '<div class="tile"><div class="v">' + cur.ret + '</div><div class="k">Returning sessions</div></div>'
    + '<div class="tile"><div class="v">' + (share == null ? '—' : share + '%') + '</div><div class="k">Returning</div></div>'
    + '</div>';
  const rows = BUCKETS.map((b, i) => ({
    when: b.label, n: cur.buckets[i],
    bar: pctBar(pct(cur.buckets[i], cur.ret) || 0, cur.ret ? (pct(cur.buckets[i], cur.ret) + '%') : '—'),
  }));
  const edge = from < nextDay(RETURNING_SINCE_DAY)
    ? '<p class="muted">Counted from ' + RETURNING_SINCE_DAY + ' (Alpha 1.8.1), when the simulator started '
      + 'reporting it; sessions earlier in this window are not counted.</p>' : '';
  return tiles + '<p>' + cmp + '</p>' + edge + botNote(cur.bots, esc)
    + (cur.capped ? '<p class="warn">⚠ Counted from the first ' + CAP + ' visits only.</p>' : '')
    + (cur.ret ? table(rows, [{ key: 'when', label: 'Returning visits that…' },
      { key: 'n', label: 'Sessions', num: true }, { key: 'bar', label: 'Share of returning', raw: true }])
      : '<p class="muted">No returning visits in this range.</p>')
    + '<p class="muted">One count per simulator session (a browser visit), not per person: the device '
    + 'remembers the date of its last visit locally and sends only "been here before" and the days since. '
    + 'Bots and copies on a developer’s own computer are left out.</p>';
}
