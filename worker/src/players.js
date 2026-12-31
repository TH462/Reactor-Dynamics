/* players.js — people who come back: what the simulator's own counters say (owner, 2026-12-31: "how many
 * minutes or hours players rack up", "what kind of people are ... returning").
 *
 * NO PLAYER IS IDENTIFIED. A browser adds up its own days and minutes and sends the totals
 * (site/telemetry.js, THE PLAY COUNTERS; columns in index.js). COUNTS OF PLAYERS ARE EXACT ALL THE
 * SAME, because a browser says ONCE that it passed a mark: `d5` on the first report of its 5th day,
 * `t60` on the first after an hour in all, `new` on its first ever. Adding the marks up counts
 * browsers, and nothing has to link two visits. A mark whose report never arrived is missing.
 *
 * TWO STORES. Analytics Engine keeps rows about three months; players_daily (D1, rollup.js) keeps DAILY
 * TOTALS for two years, never a row per player. The page reads the rows for the days that are kept
 * and the totals only for the days before them, so a missed night costs nothing for three months.
 *
 * PUBLIC SITE ONLY: the test site is mostly the owner. Every import here must stay clear of rollup.js,
 * which imports this file. */
import { DATASET } from './cfapi.js';
import { etDay } from './render.js';

export const DAY_MARKS = [2, 3, 5, 10, 20, 30];
export const MINUTE_MARKS = [10, 30, 60, 180, 600];
export const CAP = 20000;
const num = (v) => (v == null || v === '' ? 0 : Number(v));

const FROM = (names) => `FROM ${DATASET} WHERE blob1 IN (${names.map((n) => "'" + n + "'").join(', ')})
    AND blob2 = 'public' AND blob4 <> '' AND double11 < 1 AND `;

/* A column no stored row carries is an error in this SQL, not an empty answer (cfapi.js). Until the first
 * 1.12.5 visit that is what naming the counters gives; any other failure is a failure. */
const absent = (e) => /unable to find type of column/i.test(String((e && e.message) || e));

/* run: (query) -> rows. win: the window as SQL. -> { visits: Map id -> visit, ends, capped, counted }
 * A visit is one session id. It can start several times (another starting condition): the first row stands. */
export async function readVisits(run, win) {
  const lim = ` LIMIT ${CAP + 1}`;
  const [starts, counters, used, refs] = await Promise.all([
    run(`SELECT blob4 AS s, timestamp AS t, blob11 AS country, blob13 AS device, blob14 AS browser, double13 AS back
      ${FROM(['session_start'])}double13 >= 0 AND ${win} ORDER BY t${lim}`),
    run(`SELECT blob4 AS s, timestamp AS t, blob1 AS e, double18 AS days, double19 AS minutes, blob16 AS kind, blob17 AS done, blob18 AS passed
      ${FROM(['session_start', 'session_end'])}blob18 <> '' AND ${win} ORDER BY t${lim}`).catch((e) => { if (absent(e)) return []; throw e; }),
    run(`SELECT blob4 AS s, blob1 AS e, blob8 AS id, min(timestamp) AS t ${FROM(['walkthrough_start', 'guided_start', 'command'])}(blob1 <> 'command'
      OR blob5 NOT IN ('start_checklist', 'start_follow', 'start_scenario', 'begin_start_script', 'set_speed')) AND ${win} GROUP BY s, e, id ORDER BY t${lim}`),
    run(`SELECT blob4 AS s, blob9 AS host, blob10 AS kind ${FROM(['page_view', 'session_start'])}blob10 <> 'internal' AND ${win} GROUP BY s, host, kind${lim}`),
  ]);
  const visits = new Map(), marks = new Map();
  starts.forEach((r) => {
    if (visits.has(r.s)) return;
    visits.set(r.s, { s: r.s, t: r.t, day: etDay(r.t), back: num(r.back) === 1, country: r.country || '', device: r.device || 'unknown',
      browser: r.browser || 'unknown', from: '', began: 'none', used: [], count: null, active: 0 });
  });
  counters.forEach((r) => {
    /* A mark counts once in a visit, whichever of its rows says it. */
    String(r.passed || '').split('.').forEach((m) => { if (m && m !== 'none') marks.set(r.s + ' ' + m, { day: etDay(r.t), mark: m }); });
    const v = visits.get(r.s);
    if (!v) return;
    if (r.e === 'session_end') v.active = Math.max(v.active, num(r.minutes));
    else if (!v.count && num(r.days) > 0) v.count = { days: num(r.days), minutes: Math.max(0, num(r.minutes)), kind: r.kind || 'none', done: num(r.done) };
  });
  used.forEach((r) => {
    const v = visits.get(r.s), kind = r.e === 'command' ? 'free_play' : r.e === 'guided_start' ? 'scenario' : 'walkthrough';
    if (!v) return;
    if (v.began === 'none') v.began = kind;
    if (r.id && r.e !== 'command') v.used.push(kind + ':' + r.id);
  });
  /* The simulator itself is nearly always opened from a page of this site; the page before it knows where they came from. */
  refs.forEach((r) => { const v = visits.get(r.s); if (v && (r.host || !v.from)) v.from = r.host || (r.kind === 'direct' ? 'direct' : v.from); });
  return { visits, marks: [...marks.values()], capped: [starts, counters, used, refs].some((r) => r.length > CAP) };
}

/* The visits as totals: rows { day, what, key_str, who, n }. what 'mark' has no `who`; the others say 'new' or 'back'. */
export const KINDS = ['visit', 'country', 'device', 'browser', 'from', 'first', 'used'];
export function tally(read) {
  const by = new Map();
  const add = (day, what, key, who) => {
    const k = [day, what, key, who].join('\u0001'), r = by.get(k) || { day, what, key_str: key, who, n: 0 };
    r.n++; by.set(k, r);
  };
  read.marks.forEach((m) => add(m.day, 'mark', m.mark, ''));
  read.visits.forEach((v) => {
    const who = v.back ? 'back' : 'new';
    add(v.day, 'visit', '', who);
    add(v.day, 'country', v.country, who); add(v.day, 'device', v.device, who); add(v.day, 'browser', v.browser, who);
    add(v.day, 'from', v.from, who);
    /* A first visit has begun nothing when it opens: what it went on to do says it. A later one carries it. */
    if (!v.back) add(v.day, 'first', v.began, who); else if (v.count) add(v.day, 'first', v.count.kind, who);
    new Set(v.used).forEach((u) => add(v.day, 'used', u, who));
  });
  return [...by.values()];
}

/* WHICH VISITS ARE PROBABLY ONE PLAYER. A GUESS, and the page says so: same country, device and browser, the
 * same beginning, and days and minutes that go on where an earlier visit stopped. Of several that fit, the
 * closest one. A visit whose start is 'none' may go on to any beginning, never back. */
export function guessPlayers(visits) {
  const players = [];
  const day = (t) => Date.parse(String(t).replace(' ', 'T') + 'Z') / 86400000;
  [...visits].filter((v) => v.count).sort((a, b) => (a.t < b.t ? -1 : a.t > b.t ? 1 : 0)).forEach((v) => {
    const c = v.count;
    const fits = players.filter((p) => p.country === v.country && p.device === v.device && p.browser === v.browser
      && (p.kind === c.kind || p.kind === 'none') && c.days >= p.days && c.days - p.days <= day(v.t) - day(p.t) + 1
      && c.minutes >= p.minutes - 1 && c.done >= p.done);
    const p = fits.sort((a, b) => (c.minutes - a.minutes) - (c.minutes - b.minutes) || (c.days - a.days) - (c.days - b.days))[0];
    const next = { country: v.country, device: v.device, browser: v.browser, kind: c.kind, days: c.days, done: c.done,
      minutes: c.minutes + v.active, t: v.t, day: v.day, visits: (p ? p.visits : 0) + 1 };
    if (p) Object.assign(p, next); else players.push(next);
  });
  return players.sort((a, b) => b.minutes - a.minutes || b.days - a.days);
}
