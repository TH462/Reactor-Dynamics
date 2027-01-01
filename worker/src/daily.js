/* daily.js — visits by Eastern day, for the charts over time.
 *
 * ONE ROW PER VISIT AND HOUR is read and counted here, because Analytics Engine has no time zone:
 * its own day is UTC, up to five hours off. A visit that runs past midnight counts on both days,
 * so the days do not add up to the week's count.
 *
 * null = NO DATA, not zero: a day before the first simulator event, or a day on which no simulator
 * event of any kind arrived. */
import { sql, DATASET } from './cfapi.js';
import { etDay } from './render.js';
import { SIM_ROWS } from './filters.js';
import { windowClause, RETURNING_SINCE_TS, RETURNING_SINCE_DAY } from './returning.js';
import { channelSql } from './report_site.js';
import { dailyTotals, dayRange, prevDay } from './stats.js';

const CAP = 20000;
const dayOf = (h) => etDay(Date.parse(String(h).replace(' ', 'T') + 'Z'));

// -> { by: Map day -> { opened, played }, capped }
export async function readPlayDays(token, from, to, played, botsWhere, site) {
  const rows = await sql(token, `SELECT blob4 AS s, toStartOfInterval(timestamp, INTERVAL '1' HOUR) AS h,
      sum(if(blob1 = 'session_start', 1, 0)) AS o, sum(if(blob1 IN ${played}, 1, 0)) AS p
    FROM ${DATASET} WHERE ${channelSql(site)}${SIM_ROWS} AND ${windowClause(from, to)}${botsWhere}
    GROUP BY s, h LIMIT ${CAP}`);
  const by = new Map();
  for (const r of rows) {
    const d = dayOf(r.h);
    if (!by.has(d)) by.set(d, { o: new Set(), p: new Set() });
    if (Number(r.o) > 0) by.get(d).o.add(r.s);
    if (Number(r.p) > 0) by.get(d).p.add(r.s);
  }
  by.forEach((v, d) => by.set(d, { opened: v.o.size, played: v.p.size }));
  return { by, capped: rows.length >= CAP };
}

// -> { by: Map day -> { ret, first }, capped }. double13 is named only once a row carries it (returning.js).
export async function readReturnDays(token, from, to, botsWhere, site) {
  const where = `blob1 = 'session_start' AND ${channelSql(site)} AND blob4 <> '' AND ${windowClause(from, to)}
      AND timestamp >= toDateTime('${RETURNING_SINCE_TS}')${botsWhere}`;
  const any = await sql(token, `SELECT count() AS n FROM ${DATASET} WHERE ${where}`);
  const rows = !Number(any[0] && any[0].n) ? [] : await sql(token, `SELECT blob4 AS s, toStartOfInterval(timestamp, INTERVAL '1' HOUR) AS h,
      max(double13) AS r FROM ${DATASET} WHERE ${where} AND double13 >= 0 GROUP BY s, h LIMIT ${CAP}`);
  const by = new Map();
  for (const r of rows) {
    const d = dayOf(r.h);
    if (!by.has(d)) by.set(d, { r: new Set(), f: new Set() });
    by.get(d)[Number(r.r) === 1 ? 'r' : 'f'].add(r.s);
  }
  by.forEach((v, d) => { v.r.forEach((s) => v.f.delete(s)); by.set(d, { ret: v.r.size, first: v.f.size }); });
  return { by, capped: rows.length >= CAP };
}

export async function readSiteDays(db, from, last, today) {
  if (!db) throw new Error('no STATS binding');
  const to = last === today ? prevDay(today) : last;
  const rows = from <= to ? await dailyTotals(db, from, to) : [];
  return new Map(rows.filter((r) => !r.missing).map((r) => [r.day, r.visits]));
}

/* The rows trend() draws. `site`, `play` and `ret` are null when that read failed: the line is then
 * missing everywhere, and the page says why. */
export function visitDays(from, to, today, site, play, rel) {
  return dayRange(from, to).map((day) => {
    const p = play && play.by.get(day);
    const s = site ? site.get(day) : null;
    return { day, partial: day === today, rel: rel ? rel.get(day) || null : null,
      v: [s == null ? null : s, p ? p.opened : null, p ? p.played : null] };
  });
}
export function returnDays(from, to, today, ret) {
  return dayRange(from, to).map((day) => {
    const r = day >= RETURNING_SINCE_DAY ? ret.by.get(day) : null;
    return { day, partial: day === today, v: [r ? r.first : null, r ? r.ret : null] };
  });
}
