/* savannah.js — ?view=savannah: what visitors do with the NS Savannah (owner, 2027-01-01: "The analytics site will need its own Savannah tab(s)").
 *
 * HER ROWS SAY SO THEMSELVES: session_start carries plant 'nss' (blob6), and every control, failure, panel and milestone of hers has 'nss:' in
 * front of its name (ui/app.js, tag()). So a visit that opened both plants is split by row, here and on the Playing page (filters.js,
 * notSavannah). A visit counts as hers when at least one of its stored rows is. Sampling can drop rows, so every count of visits is a low one.
 *
 * SHE IS ON THE TEST SITE ONLY until version 1.13 or 1.14, so the public side with no use of hers says that and offers the test side.
 *
 * What the numbers mean, the two clocks and the sampling rule: usage.js. Each box reads by itself and says so when it cannot. */
import { esc, html, PAGE_HEAD, nav, siteBar, siteQs, table, dur, etDay } from './render.js';
import { readRange, rangeBar, attempt, failed, shortDate, keptNote } from './range.js';
import { channelSql } from './report_site.js';
import { windowClause } from './returning.js';
import { SIM_ROWS, HER_ROWS, botFilter, botNote } from './filters.js';
import { sql, DATASET, COLUMNS_SINCE } from './cfapi.js';
import { trend, rankBars, fold, CHART_CSS, CHART_JS } from './charts.js';
import { dayRange } from './stats.js';
import { CLOCK_COLUMNS, clockSpan } from './states.js';
import { quantile } from './usage.js';
import { controlName, panelName } from './controls.js';
import { shipControl, shipStart, shipFailure } from './ship_names.js';

const CAP = 20000, SHOWN = 10, SMALL_SAMPLE = 10;
const num = (v) => Number(v) || 0;
const count = (n) => Math.round(n).toLocaleString('en-US');
const visits = (n) => count(n) + (n === 1 ? ' visit' : ' visits');
const utc = (s) => Date.parse(String(s || '').trim().replace(' ', 'T') + 'Z');
const sub = (s) => '<p class="sub">' + s + '</p>';

/* Every visit with a row of hers: when, how long, whether a control of hers was pressed, whether the SLS-100 was opened too. Hers come first, so the cap
 * can only cut visits that are not hers. */
async function readShip(t, where) {
  const rows = await sql(t, `SELECT blob4 AS session, min(timestamp) AS first_seen, max(timestamp) AS last_seen, sum(if(${HER_ROWS}, 1, 0)) AS hers,
      sum(if(blob1 = 'command' AND blob5 LIKE 'nss:%', 1, 0)) AS pressed, sum(if(blob1 = 'session_start' AND blob6 <> 'nss', 1, 0)) AS other, ${CLOCK_COLUMNS}
    FROM ${DATASET} WHERE ${where} GROUP BY session ORDER BY hers DESC LIMIT ${CAP}`);
  return rows.filter((r) => num(r.hers) > 0).map((r) => ({ day: etDay(utc(r.first_seen)), pressed: num(r.pressed) > 0, other: num(r.other) > 0,
    secs: Math.max((utc(r.last_seen) - utc(r.first_seen)) / 1000 || 0, clockSpan(r.t_first, r.t_last)) }));
}

const byKey = (t, where, ev, label) => sql(t, `SELECT blob5 AS k, count(DISTINCT blob4) AS sessions, sum(_sample_interval) AS n
    FROM ${DATASET} WHERE blob1 = '${ev}' AND ${HER_ROWS} AND ${where} GROUP BY k LIMIT 500`)
  .then((rows) => {
    /* two keys can have one name: their presses add up, their visits cannot, so the larger one stands */
    const by = new Map();
    rows.forEach((r) => { const k = label(String(r.k || '')), o = by.get(k) || { name: k, n: 0, uses: 0 }; o.n = Math.max(o.n, num(r.sessions)); o.uses += num(r.n); by.set(k, o); });
    return [...by.values()].sort((a, b) => b.n - a.n || b.uses - a.uses);
  });

async function readRefused(t, where) {
  const rows = await sql(t, `SELECT blob5 AS k, sum(_sample_interval) AS presses, sumIf(_sample_interval, double7 = 1) AS refused
    FROM ${DATASET} WHERE blob1 = 'command' AND blob5 LIKE 'nss:%' AND double7 >= 0 AND timestamp >= ${COLUMNS_SINCE} AND ${where} GROUP BY k LIMIT 500`);
  const by = new Map();      // two keys can have one name, and here both numbers are presses, so they add up
  rows.forEach((r) => { const k = controlName(r.k), o = by.get(k) || { name: k, n: 0, of: 0 }; o.n += num(r.refused); o.of += num(r.presses); by.set(k, o); });
  return [...by.values()].filter((o) => o.n > 0).map((o) => ({ ...o, note: count(o.n) + ' of ' + count(o.of) + ' presses' })).sort((a, b) => b.n - a.n);
}

const pct = (n, of) => (of >= SMALL_SAMPLE ? ' (' + (n && n / of < 0.01 ? '<1' : Math.round((100 * n) / of)) + ' %)' : '');
function top(rows, of, none) {
  const all = rows.map((r) => ({ name: r.name, n: r.n, note: r.note || count(r.n) + (of ? pct(r.n, of) : '') })), max = Math.max(1, ...all.map((r) => r.n)), rest = all.slice(SHOWN);
  return rankBars(all.slice(0, SHOWN), { max, none }) + (rest.length ? fold(rest.length + ' more', rankBars(rest, { max })) : '');
}
const asTable = (rows, what, unit) => (rows.length ? fold('As a table', table(rows, [{ key: 'name', label: what }, { key: 'n', label: 'Visits', num: true }, { key: 'uses', label: unit, num: true }])) : '');
const box = (title, r, draw) => '<div class="box"><h2>' + title + '</h2>' + (r.err ? failed(title, r) : draw(r.v)) + '</div>';

const STYLE = `<style>
  .sv { max-width:1680px; margin:0 auto; font-size:15px; } .sv h1 { font-size:22px; } .sv > h2 { font-size:18px; color:#d7e0e8; text-transform:none; margin:22px 0 0; }
  .sv .box h2 { font-size:16px; color:#d7e0e8; text-transform:none; margin:0 0 8px; } .sv .sub { color:#8fa2b3; font-size:13px; } .sv p { margin:6px 0; }
  .sv .box { background:#111823; border:1px solid #1c2531; border-radius:8px; padding:12px 14px; min-width:0; overflow-wrap:anywhere; } .sv .n { font-size:28px; } .sv .n small { font-size:15px; }
  .sv1 { margin-top:10px; } .sg { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,400px),1fr)); gap:10px; margin-top:10px; align-items:start; }
</style>`;

export async function savannahPage(env, url) {
  const t = env.CF_ANALYTICS_TOKEN, today = etDay(Date.now()), range = readRange(url, today);
  const page = (body) => html('<!doctype html><html lang="en"><head><meta charset="utf-8">' + PAGE_HEAD + CHART_CSS + STYLE
    + '<title>Savannah — Reactor Dynamics</title></head><body>' + nav('savannah', range) + '<div class="sv"><h1>NS Savannah</h1>' + body + '</div>' + CHART_JS + '</body></html>');
  if (!t) return page('<p class="warn">The simulator’s data cannot be read: no <span class="mono">CF_ANALYTICS_TOKEN</span> secret is set.</p>');
  const since = windowClause(range.from, range.to), site = range.site, botRead = await attempt(() => botFilter(t, since, site)), bots = botRead.v || { where: '', err: botRead.err };
  const where = `${channelSql(site)} AND ${since}${SIM_ROWS}${bots.where}`;
  const [ship, starts, controls, refused, failures, panels, trips] = await Promise.all([
    attempt(() => readShip(t, where)), attempt(() => byKey(t, where, 'session_start', shipStart)), attempt(() => byKey(t, where, 'command', controlName)), attempt(() => readRefused(t, where)),
    attempt(() => byKey(t, where, 'failure_inject', (k) => shipFailure(k.split(':')[1] || ''))), attempt(() => byKey(t, where, 'panel_open', panelName)),
    attempt(() => sql(t, `SELECT count(DISTINCT blob4) AS n FROM ${DATASET} WHERE blob1 = 'milestone' AND blob5 = 'nss:scram' AND ${where}`)),
  ]);
  const head = siteBar('savannah', site, range.dates, { mixed: 'Visits to the public site and to the test site are counted together here.' }) + rangeBar('savannah', range, today) + keptNote(range, today) + botNote(bots, esc);
  const list = ship.v, total = list ? list.length : null;
  if (total === 0 && site === 'public') return page(head + '<p>Nobody has opened the NS Savannah on the public site in ' + esc(range.label) + '. She is only on the test site until version 1.13 or 1.14. <a href="?view=savannah' + range.dates + siteQs('test') + '">Show the test site</a></p>');
  if (total === 0) return page(head + '<p>Nobody has opened the NS Savannah ' + (site ? 'on the test site ' : '') + 'in ' + esc(range.label) + '.</p>' + sub('Visits are counted from the first version of the simulator that has her in it.'));

  const say = (d) => shortDate(d, today), of = total == null || total < SMALL_SAMPLE ? '' : sub('% of the ' + visits(total) + ' counted here.');
  const days = list ? dayRange(range.from, range.to).map((day) => ({ day, partial: day === today, v: [list.filter((x) => x.day === day).length, list.filter((x) => x.day === day && x.pressed).length] })) : [];
  const pressed = list ? list.filter((x) => x.pressed).length : 0, both = list ? list.filter((x) => x.other).length : 0;
  const alone = list ? list.filter((x) => !x.other).map((x) => x.secs).sort((a, b) => a - b) : [];
  return page(head + (total != null && total < SMALL_SAMPLE ? '<p class="warn">Only ' + visits(total) + ' here. Read this as a few examples, not a trend.</p>' : '')
    + '<h2>Who opens her?</h2><div class="sv1">' + box('Visits per day', ship, () => trend(days, ['Opened her', 'Pressed a control'], { dayText: say, label: 'Visits to the NS Savannah, per day' }) + (range.to === today ? sub('Today is unfinished (hollow point).') : '')) + '</div><div class="sg">'
    + box('Visits', ship, () => '<p class="n">' + count(total) + ' <small>' + (total === 1 ? 'visit' : 'visits') + ' opened her</small></p><p>' + count(pressed) + pct(pressed, total) + ' pressed one of her controls.</p><p>' + count(both) + pct(both, total)
      + ' opened the SLS-100 too.</p>' + (alone.length ? '<p>The middle visit with only her open lasted ' + esc(dur(quantile(alone, 0.5))) + '.</p>' + sub('That is how long the tab was open, not how long they played.') : ''))
    + box('Starting condition', starts, (v) => top(v, total, 'None recorded.') + of + sub('She opens at sea, so that row also holds everyone who changed nothing. A visit that loaded two is in both.'))
    + '</div><h2>What do they use?</h2><div class="sg">'
    + box('Controls', controls, (v) => top(v, total, 'No control was pressed.') + of + asTable(v, 'Control', 'Presses') + sub('Quick repeats of one control count as one press. Where a control was set to is not recorded.'))
    + box('Failures they injected', failures, (v) => top(v, 0, 'Nobody injected a failure.') + asTable(v, 'Failure', 'Times injected'))
    + box('Panels', panels, (v) => top(v, total, 'No panel was opened.') + of)
    + '</div><h2>What goes wrong?</h2><div class="sg">'
    + box('Commands she refused', refused, (v) => top(v, 0, 'She refused nothing.') + sub('A control high on this list may need a clearer label or a better message.'))
    + box('Scrams', trips, (v) => '<p class="n">' + count(num(v[0] && v[0].n)) + pct(num(v[0] && v[0].n), total) + ' <small>of the visits had a scram</small></p>' + sub('Pressed or automatic. One that the ship was started or loaded with is not counted.'))
    + '</div>' + sub('To follow one visit from start to end, see <a href="?view=sessions' + range.qs + '">Visits one by one</a>.'));
}
