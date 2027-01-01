/* usage.js — ?view=usage, "Playing": what a visit to the simulator does. (#674; rebuilt 2026-12-23,
 * OWNER: "Need better charts and organization".) By question: how do they start, what do they use,
 * how long do they stay, what goes wrong. How far people get in each walkthrough, scenario and
 * lesson is on the Walkthroughs page (walkthroughs.js, details.js).
 *
 * ONE SOURCE, Analytics Engine, and its sampling rules bind every number here:
 *   ⚠ count() IS RAW STORED ROWS, AN UNDERCOUNT; events are sum(_sample_interval). A visit is
 *     count(DISTINCT blob4), which nothing can weight back: a visit whose every row was dropped is
 *     gone, so visits are A FLOOR. A visit is a browser session, not a person.
 *   Dev builds, bots and visits that only saw the website are left out of every query (filters.js).
 *
 * TWO CLOCKS (#791, #797). A visit's length is from its first simulator event to its last, the longer of the write
 * times and of double6, t_session, which survives a reload (max minus min: it can have started before the range); double5, t_page, restarts at every reload and is
 * right only for "the first 60 seconds", which is about the page. EVERY visit is in the length, not
 * only those that sent session_end: reading only those gave a middle of 1.9 minutes that was wrong.
 * A length of 0 means that all its events came in one write; it has its own row, never "under a minute".
 *
 * ALL READS START TOGETHER, each through attempt(): a slow or failed one costs its own box and says
 * so, never a zero. The version comes from the address and is used as it is, so nothing waits for the
 * version list; an unknown one shows nothing and says so, and never widens to all versions. */
import { esc, html, PAGE_HEAD, nav, siteBar, table, dur, etDay } from './render.js';
import { readRange, rangeBar, rangeFields, attempt, failed, shortDate, keptNote } from './range.js';
import { channelSql } from './report_site.js';
import { windowClause } from './returning.js';
import { SIM_ROWS, botFilter, botNote, notSavannah, HER_ROWS } from './filters.js';
import { sql, DATASET, COLUMNS_SINCE } from './cfapi.js';
import { trend, rankBars, fold, CHART_CSS, CHART_JS } from './charts.js';
import { readPlayDays } from './daily.js';
import { dayRange } from './stats.js';
import { fetchReleaseMarkers, markersByDay } from './analytics.js';
import { controlName, panelName, startName, modeName, saveName, newsName } from './controls.js';
import { cameWith, jumps, PART_KEY, CLOCK_COLUMNS, clockSpan } from './states.js';

const PLAYED = "('command', 'walkthrough_start', 'guided_start', 'mission_start', 'failure_inject')";
const CAP = 20000;
const SHOWN = 8;
const SMALL_SAMPLE = 10;      // fewer visits than this: counts only, no percentages
const DAY_MIN = 5;            // fewer visits than this in a day: no middle length for that day
const num = (v) => Number(v) || 0;
const count = (n) => Math.round(n).toLocaleString('en-US');
const visits = (n) => count(n) + (n === 1 ? ' visit' : ' visits');
const sqlStr = (s) => "'" + String(s == null ? '' : s).replace(/'/g, "''") + "'";
const utc = (s) => Date.parse(String(s || '').trim().replace(' ', 'T') + 'Z');

export function quantile(sorted, q) {
  if (!sorted.length) return 0;
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(q * sorted.length) - 1))];
}

const LENGTHS = [
  { max: 60, label: 'Under 1 minute' }, { max: 120, label: '1 to 2 minutes' }, { max: 300, label: '2 to 5 minutes' },
  { max: 600, label: '5 to 10 minutes' }, { max: 1800, label: '10 to 30 minutes' }, { max: 3600, label: '30 to 60 minutes' },
  { max: 10800, label: '1 to 3 hours' }, { max: Infinity, label: '3 hours or more' },
];

/* The releases in the window, newest first BY LAST EVENT, never by the version string: "1.7.10"
 * sorts below "1.7.9" as text. */
const optKey = (r) => r.release + '|' + r.channel;
async function releaseOptions(t, where) {
  const rows = await sql(t, `SELECT blob3 AS release, blob2 AS channel, max(timestamp) AS last_seen, count(DISTINCT blob4) AS sessions
    FROM ${DATASET} WHERE ${where} GROUP BY release, channel`);
  return rows.map((r) => ({ release: String(r.release || ''), channel: String(r.channel || ''), n: num(r.sessions), at: utc(r.last_seen) || 0 }))
    .sort((a, b) => b.at - a.at);
}

/* Every visit once: [{ day, end, secs }]. */
async function readLengths(t, where) {
  const rows = await sql(t, `SELECT blob4 AS session, min(timestamp) AS first_seen, max(timestamp) AS last_seen, ${CLOCK_COLUMNS}
    FROM ${DATASET} WHERE ${where} GROUP BY session LIMIT ${CAP}`);
  return rows.map((r) => {
    const a = utc(r.first_seen), b = utc(r.last_seen);
    return { day: etDay(a), end: b, secs: Math.max((b - a) / 1000 || 0, clockSpan(r.t_first, r.t_last)) };
  });
}

/* What each visit did in the first 60 seconds after the page loaded. */
async function readFirstMinute(t, where) {
  const rows = await sql(t, `SELECT blob1 AS ev, blob4 AS session, blob5 AS k, double5 AS t FROM ${DATASET}
    WHERE blob1 IN ('command', 'panel_open') AND blob5 <> 'rod_stop' AND ${where} AND timestamp >= ${COLUMNS_SINCE}
      AND double5 >= 0 AND double5 <= 60 LIMIT ${CAP}`);
  const first = { command: new Map(), panel_open: new Map() }, touched = new Map();
  rows.forEach((r) => {
    const s = String(r.session), m = first[r.ev];
    if (!m) return;
    if (!m.has(s) || num(r.t) < m.get(s).t) m.set(s, { t: num(r.t), k: String(r.k || '') });
    touched.set(s, (touched.get(s) || 0) + 1);
  });
  const tally = (m, name) => {
    const by = new Map();
    m.forEach((v) => by.set(name(v.k), (by.get(name(v.k)) || 0) + 1));
    return [...by.entries()].map(([k, n]) => ({ name: k, n })).sort((a, b) => b.n - a.n);
  };
  return { command: tally(first.command, (k) => (RODS.indexOf(k) < 0 ? controlName(k) : ROD_NAME)), panel: tally(first.panel_open, panelName), touched, capped: rows.length >= CAP };
}

// One key, its visits and its events, most visits first.
const byKey = (t, where, ev, key, name) => sql(t, `SELECT ${key} AS k, count(DISTINCT blob4) AS sessions, sum(_sample_interval) AS n
    FROM ${DATASET} WHERE blob1 = '${ev}' AND ${where} GROUP BY k LIMIT 500`)
  .then((rows) => rows.map((r) => ({ id: r.k, name: name(r.k), n: num(r.sessions), uses: num(r.n) })).sort((a, b) => b.n - a.n || b.uses - a.uses));

/* The presses in the Announcements: `cta_click` rows, whose key is name:touch:width. SIM_ROWS drops them from every other read here. */
async function readNews(t, where) {
  const rows = await sql(t, `SELECT blob5 AS k, sum(_sample_interval) AS n FROM ${DATASET} WHERE blob1 = 'cta_click' AND blob5 LIKE 'news_%' AND ${where} GROUP BY k LIMIT 500`);
  const by = new Map();
  rows.forEach((r) => { const k = String(r.k || '').split(':')[0]; by.set(k, (by.get(k) || 0) + num(r.n)); });
  return [...by.entries()].map(([k, n]) => ({ name: newsName(k), n })).sort((a, b) => b.n - a.n);
}

/* The rods are one control with three ids: hold to move, let go, one step. Letting go is not a press, but a visit whose
 * only rod row is that one did move them. */
const RODS = ['rod_start', 'rod_nudge', 'rod_stop'], ROD_NAME = 'Control rods';
const inRods = "blob5 IN ('" + RODS.join("', '") + "')";
async function readControls(t, where) {
  const ask = (key, more) => sql(t, `SELECT ${key} AS k, count(DISTINCT blob4) AS sessions, sumIf(_sample_interval, blob5 <> 'rod_stop') AS n
    FROM ${DATASET} WHERE blob1 = 'command' AND ${where}${more} GROUP BY k LIMIT 500`);
  const [all, rods] = await Promise.all([ask(`if(${inRods}, 'rods', blob5)`, ''), ask('blob5', " AND blob5 IN ('rod_start', 'rod_nudge')")]);
  const list = (rows, name) => rows.map((r) => ({ id: r.k, name: name(r.k), n: num(r.sessions), uses: num(r.n) })).sort((a, b) => b.n - a.n || b.uses - a.uses);
  return { all: list(all, (k) => (k === 'rods' ? ROD_NAME : controlName(k))), rods: list(rods, (k) => (k === 'rod_start' ? 'Button held down' : 'One step at a time')) };
}

/* Modes, grid, trips and core damage: what the player brought about, apart from what was loaded (states.js).
 * -> { modes: [{ id, name, n }], grid, gridLoaded, trips, tripsLoaded, pressed, damaged, capped } */
async function readStates(t, where) {
  const rows = await sql(t, `SELECT blob4 AS s, blob1 AS event, blob5 AS key, double3 AS mode, double2 AS sim, double6 AS t FROM ${DATASET}
    WHERE (blob1 IN ('plant_mode', 'milestone', 'walkthrough_start') OR (blob1 = 'command' AND blob5 IN ('scram', 'rewind', 'rewind_to_step', 'start_checklist')))
      AND ${where} LIMIT ${CAP}`);
  const by = new Map(), modes = new Map(), got = { on_grid: new Set(), scram: new Set(), core_damage: new Set() }, came = { on_grid: new Set(), scram: new Set(), core_damage: new Set() };
  const press = new Set();
  rows.forEach((r) => { const s = String(r.s); if (!by.has(s)) by.set(s, []); by.get(s).push(r); });
  by.forEach((list, s) => {
    const near = jumps(list);
    list.forEach((r) => {
      if (r.event === 'command' && r.key === 'scram') press.add(s);
      if (r.event === 'plant_mode' && !cameWith(r, near)) { const m = num(r.mode); if (!modes.has(m)) modes.set(m, new Set()); modes.get(m).add(s); }
      if (r.event === 'milestone' && got[r.key]) (cameWith(r, near) ? came : got)[r.key].add(s);
    });
  });
  const only = (k) => [...came[k]].filter((s) => !got[k].has(s)).length;
  return { modes: [...modes.entries()].sort((a, b) => a[0] - b[0]).map(([m, v]) => ({ id: m, name: modeName(m), n: v.size })),
    grid: got.on_grid.size, gridLoaded: only('on_grid'), trips: got.scram.size, tripsLoaded: only('scram'), damaged: got.core_damage.size,
    pressed: [...got.scram].filter((s) => press.has(s)).length, capped: rows.length >= CAP };
}

/* sumIf over double7: 1 refused, 0 accepted, -1 a client too old to say, which is in neither. */
async function readRefused(t, where) {
  const rows = await sql(t, `SELECT blob5 AS action, blob7 AS code, sum(_sample_interval) AS presses,
      sumIf(_sample_interval, double7 = 1) AS refused, count(DISTINCT blob4) AS sessions
    FROM ${DATASET} WHERE blob1 = 'command' AND double7 >= 0 AND timestamp >= ${COLUMNS_SINCE} AND ${where}
    GROUP BY action, code LIMIT 1000`);
  const by = new Map();
  rows.forEach((r) => {
    const k = String(r.action || ''), o = by.get(k) || { name: controlName(k), refused: 0, presses: 0, why: new Map() };
    o.refused += num(r.refused); o.presses += num(r.presses);
    if (num(r.refused) && r.code) o.why.set(String(r.code), (o.why.get(String(r.code)) || 0) + num(r.refused));
    by.set(k, o);
  });
  return [...by.values()].filter((o) => o.refused > 0).sort((a, b) => b.refused - a.refused);
}

/* THE GUIDED OPENERS (#811) — the five-minute instructor chat on the idle Instructor tab.
 * An opener runs as a mission, so start/finish/abandon are `mission_*` rows keyed by the
 * opener's id (blob5 = id); its progress is `opener_beat`, keyed `id:NN` with NN the beat's
 * index in the authored `beats` list. `mission_abandon.beat` is NOT read: a pagehide abandon
 * files beat 0 whatever beat the player was on (see "where they stopped" below).
 *
 * THE BEAT NAMES. The lesson left the simulator in 1.12.1 and this list is all that is left of it: it
 * names the parts in rows players already sent. So it never changes, and `test/run_usage_page.js` holds
 * it to the 26 names, in the order the rows were filed. An index past the list prints bare. */
export const OPENER_BEATS = {
  opener_pwr2_hfp: ['o0_hello', 'o1_load', 'o1_help', 'o2_watch', 'o3_small', 'o3_dump',
    'o4_rods', 'o4_wrong', 'o4_help', 'o5_rods_watch', 'o5_settled', 'o6_spray', 'o6_help',
    'o7_spray_watch', 'o8_late', 'o8_auto', 'o8_help', 'o9_heaters', 'o10_scram', 'o10_help',
    'o11_trip', 'o12_settle', 'o13_end', 'ox_trip_early', 'ox_trip_explain', 'o4_help_more'],
};

/* THE GUIDED SCENARIOS (owner, 2026-12-15: "Are you also going to include a section for the
 * scenarios some can see how far people get in them?"). A guided start (scenarios/start_*.js,
 * RD.FREE_PLAY_STARTS) files `guided_start` when the start button is pressed, `guided_row` the
 * first time each row of its list checks in that run (key `id:NN`, NN the row's number down the
 * whole list; a side step, hidden unless it is needed, has none and is not sent), and `guided_complete` once every row has checked. OPENED is the session_start
 * that loaded it (key = initial_state = the start id). All four counts come off blob5, the key,
 * so the funnel survives the daily rollup (index.js KEY_OF).
 *
 * THE TITLES AND ROW TEXT are copied because the Worker cannot load scenarios/. A copy can rot,
 * so `test/run_usage_page.js` compares it to RD.FREE_PLAY_STARTS and reddens on drift. A row
 * number past the list (a start re-authored after the row was written) prints bare. */
export const GUIDED_STARTS = {
  davis_besse: { title: "Davis-Besse, 1977", rows: [
    "SG FEED reads NO FLOW.",
    "The main steam valve (MSIV) shuts by itself.",
    "The relief valve (PORV) opens and sticks open.",
    "The reactor trips at about 1,760 psi.",
    "Safety injection (ECCS) starts at about 1,700 psi.",
    "Press STOP on the ECCS card. If it reads CONFIRM?, press it again within 3 s.",
    "SUBCOOLING MARGIN reads 0: the water boils.",
    "PRESSURIZER LEVEL climbs to 100 %.",
    "Close the PORV block valve (left of the PORV).",
    "SUBCOOLING MARGIN stays near 0: the water still boils.",
    "Press START on the ECCS card if SUBCOOLING MARGIN still reads near 0.",
    "Press STOP on the ECCS card when PRESSURIZER LEVEL is back at 100 % and SUBCOOLING MARGIN is over 30 °F.",
    "Press AUTO under HEATER.",
  ] },
  small_break_loca: { title: "Small-break LOCA", rows: [
    "A small coolant pipe breaks.",
    "PRIMARY PRESSURE and PRESSURIZER LEVEL fall.",
    "The reactor trips, then safety injection (ECCS) starts.",
    "The auxiliary feed pumps start.",
    "Press OFF beside the reactor coolant pump when safety injection is running and PRIMARY PRESSURE is less than 210 psi above SG PRESS.",
    "SUBCOOLING MARGIN reads 0: the water boils.",
    "Press AUTO on the STEAM DUMP card, even if lit, then type 135 (psi) in DUMP SETPOINT and press Enter.",
    "PRIMARY PRESSURE follows SG PRESS down.",
    "The accumulators inject at about 665 psi.",
    "PRIMARY PRESSURE reads about 150 psi and settles near 120 psi.",
    "SUBCOOLING MARGIN rises over 20 °F for a few minutes. Do not press STOP on the ECCS card.",
  ] },
  steam_break_inside: { title: "Steam break inside containment", rows: [
    "A 6-inch steam pipe breaks inside containment.",
    "The reactor trips, and safety injection (ECCS) starts.",
    "Press CLOSE at the main steam isolation valve, then press CONFIRM? there within 3 s.",
    "CONTAINMENT PRESSURE passes 30 psig, and containment spray starts.",
    "CONTAINMENT PRESSURE keeps rising.",
    "Leave auxiliary feed running: do not press STOP on the AUX FEED WATER card.",
    "CONTAINMENT PRESSURE peaks near 49 psig.",
    "CONTAINMENT PRESSURE falls under 45 psig.",
    "The relief valve (PORV) opens, as designed, and stays open.",
    "CONTAINMENT PRESSURE is under 35 psig and falling.",
  ] },
  steam_break_outside: { title: "Steam break outside containment", rows: [
    "A 6-inch steam pipe breaks outside containment.",
    "REACTOR POWER rises to about 115 %, and the reactor trips.",
    "Steam to the turbine reads 0 %, yet STEAM FLOW stays near 300 gpm.",
    "Press CLOSE at the main steam isolation valve, then press CONFIRM? there within 3 s.",
    "STEAM FLOW drops under 100 gpm.",
    "If LETDOWN reads ISOLATED or SHUT, press OPEN on the LETDOWN card once PRESSURIZER LEVEL is over 20 %.",
    "SG PRESS rises, and ATMOS DUMP opens by itself.",
    "Auxiliary feed holds STEAM GENERATOR LEVEL near 35 %.",
    "PRIMARY PRESSURE is back at 2,200 psi, and the plant is stable.",
  ] },
  three_mile_island: { title: "Three Mile Island", rows: [
    "The CONDENSATE POLISHER trips.",
    "The relief valve (PORV) opens and sticks open.",
    "The reactor trips by itself.",
    "Safety injection (ECCS) starts at about 1,700 psi.",
    "Click the yellow tag above AFW FLOW, then the valve.",
    "Press STOP on the ECCS card. If it reads CONFIRM?, press it again within 3 s.",
    "SUBCOOLING MARGIN reads 0: the water boils.",
    "Press OFF beside the reactor coolant pump.",
    "The water falls below the top of the fuel.",
    "The fuel is damaged, and hydrogen gas forms.",
    "Close the PORV block valve (left of the PORV).",
    "Press START on the ECCS card.",
    "Press STOP on the ECCS card when PRESSURIZER LEVEL reads 100 % and PRIMARY PRESSURE is over 1,300 psi.",
    "Press START on the ECCS card when SUBCOOLING MARGIN falls to 0.",
    "Open the PORV block valve (left of the PORV) at 7 h 30 min, or earlier if PRIMARY PRESSURE is over 2,000 psi.",
    "Close the PORV block valve (left of the PORV) when the alarm Containment Hydrogen Above Flammability Limit is on, or the coolant pump is on.",
    "Press AUTO under HEATER.",
    "Press STOP on the ECCS card when SUBCOOLING MARGIN is over 50 °F and PRESSURIZER LEVEL is over 5 %.",
    "Press ON beside the reactor coolant pump if it is off.",
  ] },
};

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
  stuck_pzr_heaters: "Pressurizer Heaters Stuck On",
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

/* The one wording of a failure, for every page. */
export function failureName(id) {
  const m = /^instr\.([a-z_]+)\.(.+)$/.exec(id);
  if (m) return 'Instrument failure: ' + m[2].replace(/_/g, ' ') + ' (' + m[1].replace(/_/g, ' ') + ')';
  return FAILURE_NAMES[id] || id || '(none)';
}

/* ------------------------------------------------------------------------------ drawing */
const pct = (n, of) => (of >= SMALL_SAMPLE ? ' (' + (n && n / of < 0.01 ? '<1' : Math.round((100 * n) / of)) + ' %)' : '');
/* Eight bars, the rest folded on the same scale. `of`: the visits the share is of, null when unknown. */
function top(rows, of, opts) {
  const o = opts || {}, all = rows.map((r) => ({ name: r.name, n: r.n, note: r.note || count(r.n) + (of ? pct(r.n, of) : '') }));
  const max = o.max || Math.max(1, ...all.map((r) => r.n)), rest = all.slice(o.shown || SHOWN);
  return rankBars(all.slice(0, o.shown || SHOWN), { max, none: o.none }) + (rest.length ? fold(rest.length + ' more', rankBars(rest, { max })) : '');
}
const asTable = (rows, cols) => (rows.length ? fold('As a table', table(rows, cols)) : '');
const col = (key, label, text) => ({ key, label, num: !text });
const box = (title, r, what, draw) => '<div class="box"><h2>' + title + '</h2>' + (r.err ? failed(what, r) : draw(r.v)) + '</div>';
const sub = (s) => '<p class="sub">' + s + '</p>';
const uses = (rows, what, unit) => asTable(rows, [col('name', what, 1), col('n', 'Visits'), col('uses', unit)]);

function lengthDays(range, today, list, rel) {
  const by = new Map();
  list.forEach((x) => { if (!by.has(x.day)) by.set(x.day, []); by.get(x.day).push(x.secs); });
  return dayRange(range.from, range.to).map((day) => {
    const v = (by.get(day) || []).sort((a, b) => a - b);
    return { day, partial: day === today, few: v.length, rel: rel ? rel.get(day) || null : null, v: [v.length >= DAY_MIN ? quantile(v, 0.5) / 60 : null] };
  });
}

function lengthBox(list) {
  const secs = list.map((x) => x.secs).sort((a, b) => a - b), at = (q) => esc(dur(quantile(secs, q)));
  const known = secs.filter((s) => s > 0), rows = [{ name: 'No length recorded', n: secs.length - known.length }]
    .concat(LENGTHS.map((b, i) => ({ name: b.label, n: known.filter((s) => s < b.max && (!i || s >= LENGTHS[i - 1].max)).length })));
  return '<p class="n">' + at(0.5) + ' <small>is the middle visit</small></p>'
    + (secs.length >= SMALL_SAMPLE ? '<p>One in four stayed ' + at(0.75) + ' or longer, one in twenty ' + at(0.95) + ' or longer.</p>' : '')
    + top(rows, secs.length, { shown: rows.length }) + (secs.length >= SMALL_SAMPLE ? sub('% of the ' + visits(secs.length) + ' counted here.') : '')
    + sub('This is how long the tab was open, not how long they played. The longest are usually forgotten tabs.')
    + fold('How the length is measured', sub('From the visit’s first event in the simulator to its last one, within the chosen dates, so it is a low count. Time on the website before that is not in it. “No length recorded” means that all its events arrived at once: '
      + 'the visit was short, but how short is not known. The longest was ' + at(1) + '. The visits are two groups, many very short ones and a long tail, so the middle visit describes neither well.'))
    + (list.length >= CAP ? '<p class="warn">Too many visits to read; the newest or oldest may be missing.</p>' : '');
}

const STYLE = `<style>
  .pl { max-width:1680px; margin:0 auto; font-size:15px; } .pl h1 { font-size:22px; } .pl > h2 { font-size:18px; color:#d7e0e8; text-transform:none; margin:22px 0 0; }
  .pl .box h2 { font-size:16px; color:#d7e0e8; text-transform:none; margin:0 0 8px; } .pl h3 { font-size:13px; color:#8fa2b3; margin:14px 0 6px; }
  .pl .sub { color:#8fa2b3; font-size:13px; } .pl p { margin:6px 0; } .pl .n { font-size:28px; } .pl .n small { font-size:15px; }
  .pl .box { background:#111823; border:1px solid #1c2531; border-radius:8px; padding:12px 14px; min-width:0; overflow-wrap:anywhere; }
  .pg { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,400px),1fr)); gap:10px; margin-top:10px; align-items:start; }
  .pg.wide2 { grid-template-columns:repeat(auto-fit,minmax(min(100%,640px),1fr)); }
  .pl select { max-width:100%; }
</style>`;

export async function usagePage(env, url) {
  const t = env.CF_ANALYTICS_TOKEN, today = etDay(Date.now()), range = readRange(url, today);
  const page = (body) => html('<!doctype html><html lang="en"><head><meta charset="utf-8">' + PAGE_HEAD + CHART_CSS + STYLE
    + '<title>Playing — Reactor Dynamics</title></head><body>' + nav('usage', range) + '<div class="pl"><h1>Playing</h1>' + body + '</div>' + CHART_JS + '</body></html>');
  if (!t) return page('<p class="warn">The simulator’s data cannot be read: no <span class="mono">CF_ANALYTICS_TOKEN</span> secret is set.</p>');

  const site = range.site, since = windowClause(range.from, range.to), asked = url.searchParams.get('version') || 'all', cut = asked.lastIndexOf('|');
  const picked = asked === 'all' ? null : { release: cut < 0 ? asked : asked.slice(0, cut), channel: cut < 0 ? (site === 'test' ? 'preview' : 'public') : asked.slice(cut + 1) };
  const botRead = await attempt(() => botFilter(t, since, site)), bots = botRead.v || { where: '', err: botRead.err };
  const sim = `${channelSql(site)} AND ${since}${SIM_ROWS}${bots.where}`, shipRead = await attempt(() => notSavannah(t, sim)), ship = shipRead.v || { where: ` AND NOT ${HER_ROWS}` };
  const everyone = sim + ship.where;
  const mine = picked ? ` AND blob3 = ${sqlStr(picked.release)} AND blob2 = ${sqlStr(picked.channel)}` : '';
  const where = everyone + mine, ask = (fn) => attempt(fn);

  const [releases, lengths, plays, marks, starts, minute, controls, panels, parts, failures, states, refused, firsts, named, saves, news] = await Promise.all([
    ask(() => releaseOptions(t, everyone)), ask(() => readLengths(t, where)),
    ask(() => readPlayDays(t, range.from, range.to, PLAYED, bots.where + ship.where + mine, site)), ask(() => fetchReleaseMarkers(t, site)),
    ask(() => byKey(t, where, 'session_start', 'blob5', (k) => (Object.prototype.hasOwnProperty.call(GUIDED_STARTS, k) ? GUIDED_STARTS[k].title + ' (scenario)' : startName(k)))),
    ask(() => readFirstMinute(t, where)),
    ask(() => readControls(t, where)),
    ask(() => byKey(t, where, 'panel_open', 'blob5', panelName)),
    ask(() => sql(t, `SELECT ${PART_KEY} AS part, count(DISTINCT blob4) AS n FROM ${DATASET} WHERE ${where} GROUP BY part`)),
    ask(() => byKey(t, where, 'failure_inject', 'blob8', (k) => failureName(String(k || '')))),
    ask(() => readStates(t, where)), ask(() => readRefused(t, where)),
    /* The first row ever kept of each part, whatever the range or the version: before it nobody COULD be counted. */
    ask(() => sql(t, `SELECT ${PART_KEY} AS part, min(timestamp) AS first_seen FROM ${DATASET} WHERE ${channelSql(site)}${SIM_ROWS} GROUP BY part`)),
    ask(() => sql(t, `SELECT min(timestamp) AS first_seen FROM ${DATASET} WHERE blob1 = 'failure_inject' AND ${channelSql(site)}`)),
    ask(() => byKey(t, where, 'save_use', 'blob5', saveName)),
    ask(() => readNews(t, where.replace(SIM_ROWS, " AND blob4 <> ''"))),
  ]);

  const total = lengths.v ? lengths.v.length : null, rel = marks.v ? markersByDay(marks.v, dayRange(range.from, range.to)) : null;
  const label = picked ? (picked.release || '(none)').replace(/^Alpha /, '') + (picked.channel === 'public' ? '' : ' ' + picked.channel) : 'all versions';
  const opt = (v, name) => '<option value="' + esc(v) + '"' + (v === (picked ? optKey(picked) : 'all') ? ' selected' : '') + '>' + esc(name) + '</option>';
  const known = releases.v && (!picked || releases.v.some((r) => optKey(r) === optKey(picked)));
  const form = releases.err ? failed('The list of versions', releases) : '<form method="get" action="/dashboard"><input type="hidden" name="view" value="usage">' + rangeFields(range)
    + '<label>Version <select name="version" onchange="this.form.submit()">' + opt('all', 'All versions') + (known ? '' : opt(optKey(picked), label))
    + releases.v.map((r) => opt(optKey(r), (r.release || '(none)').replace(/^Alpha /, '') + (r.channel === 'public' ? '' : ' ' + r.channel) + ' (' + visits(r.n) + ')')).join('')
    + '</select></label> <button type="submit">Show</button></form>';
  /* The switch drops the version: the other site has its own. */
  const top0 = siteBar('usage', site, range.dates, { mixed: 'Visits to the public site and to the test site are counted together here.' }) + rangeBar('usage', range, today, { version: picked ? optKey(picked) : '' }) + keptNote(range, today) + form + botNote(bots, esc)
    + (shipRead.err ? failed('Which visits opened only the NS Savannah', shipRead) : ship.capped ? '<p class="warn">More than ' + ship.n + ' visits opened only the NS Savannah; the rest of them are counted here.</p>' : '')
    + sub('The NS Savannah is not in these numbers. She has <a href="?view=savannah' + range.qs + '">a page of her own</a>.');
  if (total === 0) return page(top0 + '<p>No visits to the simulator ' + (site ? 'on the ' + site + ' site ' : '') + 'in ' + esc(range.label) + (picked ? ' on version ' + esc(label) : '') + '.</p>');

  const say = (d) => shortDate(d, today), gap = (r) => (d) => (r.err ? 'could not be read' : 'no data');
  const playDays = dayRange(range.from, range.to).map((day) => {
    const p = plays.v && plays.v.by.get(day);
    return { day, partial: day === today, rel: rel ? rel.get(day) || null : null, v: [p ? p.played : null] };
  });
  const few = total != null && total < SMALL_SAMPLE ? '<p class="warn">Only ' + visits(total) + ' here. Read this as a few examples, not a trend.</p>' : '';

  const minuteBox = (v) => {
    const touched = [...v.touched.values()], inRange = (a, b) => touched.filter((n) => n >= a && n <= b).length;
    const rows = [['1', 1, 1], ['2 or 3', 2, 3], ['4 to 7', 4, 7], ['8 or more', 8, Infinity]].map((b) => ({ name: b[0], n: inRange(b[1], b[2]) }));
    if (total != null) rows.unshift({ name: 'Nothing recorded', n: Math.max(0, total - v.touched.size) });
    return top(rows, total) + ofAll
      + sub('Pressing Play is not recorded, so “Nothing recorded” also holds the people who only started the plant and watched.')
      + '<h3>The first panel they opened</h3>' + top(v.panel, total, { none: 'Nobody opened a panel in the first minute.' })
      + (v.capped ? '<p class="warn">Too many rows to read; these counts are short.</p>' : '')
      + fold('How the first minute is counted', sub('The 60 seconds start when the page loads, and start again after a reload. Letting go of a held rod button is not a touch of its own.'));
  };
  const PART = { walkthrough: 'Started a walkthrough', scenario: 'Started a scenario', lesson: 'Started a lesson', failure: 'Injected a failure',
    rewind: 'Rewound a walkthrough', feedback: 'Opened the feedback form', rating: 'Rated a part' };
  /* A part that is newer than the oldest visit here is a share of the visits that were still open when its first row came. */
  const sinceNote = (n, part) => {
    const f = (firsts.v || []).find((x) => x.part === part), at = f ? utc(f.first_seen) : 0;
    const of = lengths.v ? lengths.v.filter((x) => x.end >= at).length : null;
    return count(n) + (!firsts.v || of == null ? '' : of < total ? (of >= SMALL_SAMPLE ? pct(n, of).replace(')', ' of ' + count(of) + ' since ' + say(etDay(at)) + ')') : ' since ' + say(etDay(at))) : pct(n, of));
  };
  const partRows = (v) => v.filter((r) => PART[r.part]).map((r) => {
    const n = num(r.n);
    return { name: PART[r.part], n, note: sinceNote(n, r.part) };
  }).sort((a, b) => b.n - a.n);
  const ofAll = total == null || total < SMALL_SAMPLE ? '' : sub('% of the ' + visits(total) + ' counted here.');
  const cut0 = (v) => (v.capped ? '<p class="warn">Too many rows to read; these counts are short.</p>' : '');
  const bad = (v) => [{ name: 'The reactor tripped', n: v.trips }, { name: 'The core was damaged', n: v.damaged }];
  const grid = (v) => sub('At least ' + visits(v.grid) + ' connected the generator to the grid.')
    + fold('Why “at least”', sub('The simulator reports the grid once per visit. In ' + visits(v.gridLoaded) + ' that one report came from a plant that was loaded, reset or rewound with the generator already connected. '
      + 'They are left out, though some of them may have connected it themselves later.'));

  /* MEASURED 2026-12-23: most visits with a trip have no press of SCRAM, so "many are on purpose" was wrong. The page counts it
   * instead of saying it. A press is matched to a visit, not to the trip, hence the wording. */
  const pressedTrip = (v) => (!v.trips ? '' : sub('Of the ' + visits(v.trips) + ' with a trip, ' + count(v.pressed) + ' also pressed SCRAM.' + (v.pressed < v.trips ? ' In the others no such press is recorded.' : '')))
    + (v.tripsLoaded ? sub(visits(v.tripsLoaded) + ' began with a saved plant that had already tripped. They are not counted. A saved plant opened later in a visit cannot be told apart.') : '');
  const which = named.v && named.v[0] && utc(named.v[0].first_seen) > utc(range.from + ' 00:00:00') ? ' Which failure it was is recorded since ' + say(etDay(utc(named.v[0].first_seen))) + ', so earlier ones are missing here.' : '';

  return page(top0 + few
    + (total == null ? '' : '<p><b>' + visits(total) + '</b> opened the simulator in ' + esc(range.label) + ', ' + esc(label) + '.</p>')
    + '<div class="pg wide2">'
    + box('Visits that played', plays, 'Visits that played', (v) => trend(playDays, ['Visits that played'], { dayText: say, gapText: gap(plays), label: 'Visits that played, per day' })
      + (v.capped ? '<p class="warn">Too many rows to read; this line is short.</p>' : ''))
    + box('Middle visit length, in minutes', lengths, 'Visit lengths', (v) => trend(lengthDays(range, today, v, rel), ['Minutes'], { dayText: say, digits: 1, label: 'Middle visit length per day, in minutes',
      gapText: (d) => (d.few ? 'only ' + visits(d.few) + ', too few' : 'no data') }))
    + '</div>' + (marks.err ? failed('The release dates', marks) : '')
    + sub((range.to === today ? 'Today is unfinished (hollow point). ' : '') + 'A break in a line is a day without data or, for the length, with fewer than ' + DAY_MIN + ' visits.')

    + '<h2>How do they start?</h2><div class="pg">'
    + box('Starting condition', starts, 'Starting conditions', (v) => top(v, total) + ofAll + uses(v, 'Starting condition', 'Starts')
      + sub('The simulator opens at full power, so that row also holds everyone who changed nothing. A visit that loaded two is in both.'))
    + box('Controls and panels touched in the first 60 seconds', minute, 'The first 60 seconds', minuteBox)
    + box('The first control they pressed', minute, 'The first control', (v) => top(v.command, total, { none: 'Nobody pressed a control in the first minute.' }) + ofAll + sub('In the first 60 seconds.'))

    + '</div><h2>What do they use?</h2><div class="pg">'
    + box('Controls', controls, 'Controls', (v) => top(v.all, total, { none: 'No control was pressed.' }) + ofAll
      + (v.rods.length ? fold('Control rods: held down or step by step', top(v.rods, total) + sub('A visit that did both is in both.')) : '') + uses(v.all, 'Control', 'Presses')
      + sub('Only what people pressed: what a walkthrough or a scenario does by itself is not in here. The exception is a lesson: it sets the simulation speed itself, and its Show me button can press SCRAM. Quick repeats of one control count as one press.'))
    + '<div>' + box('Parts and features', parts, 'Parts and features', (v) => top(partRows(v), total, { none: 'None of them was used.' }) + ofAll + sub('A part that is newer than the first of these visits is a share of the visits since then.') + '<p class="sub"><a href="?view=walkthroughs' + range.qs + '">How far they get in each one</a></p>') + '<div style="height:10px"></div>'
    + box('Panels', panels, 'Panels', (v) => top(v, total, { none: 'No panel was opened.' }) + ofAll + uses(v, 'Panel', 'Times opened')) + '<div style="height:10px"></div>'
    + box('Saving, loading and Continue', saves, 'Saves', (v) => top(v.map((r) => ({ ...r, note: sinceNote(r.n, 'save') })), total, { none: 'Nobody saved, loaded or pressed Continue.' }) + uses(v, 'What happened', 'Times')
      + sub('A share of the visits since the first one of these was recorded. Automatic saves are not counted; one that could not be read is.')) + '<div style="height:10px"></div>'
    + box('Announcements in the Main Menu', news, 'Announcements', (v) => top(v, 0, { none: 'Nobody pressed anything there.' }) + sub('Presses, not visits.'))
    + '</div><div>' + box('Failures they injected', failures, 'Failures', (v) => top(v, 0, { none: 'Nobody injected a failure.' }) + uses(v, 'Failure', 'Times injected')
      + sub('Visits per failure, only those chosen on the Inject Failure tab.' + which)) + '</div>'

    + '</div><h2>How long do they stay?</h2><div class="pg wide2">'
    + box('Visit length', lengths, 'Visit lengths', lengthBox)
    + box('Plant modes they reached', states, 'Plant modes', (v) => top(v.modes, total, { none: 'None recorded.' }) + ofAll + cut0(v)
      + sub('A mode counts when the plant changes into it while it runs. A mode that came with a loaded, reset or rewound plant is left out. A reactor trip at power puts the plant in Mode 3.'))

    + '</div><h2>What goes wrong?</h2><div class="pg wide2">'
    + box('Trips and core damage', states, 'Trips', (v) => top(bad(v), total, { max: total || undefined }) + ofAll + cut0(v) + pressedTrip(v) + grid(v))
    + box('Commands the plant refused', refused, 'Refused commands', (v) => top(v.map((r) => ({ name: r.name, n: r.refused, note: count(r.refused) + ' of ' + count(r.presses) + ' presses' })), 0, { none: 'No command was refused.' })
      + asTable(v.map((r) => ({ name: r.name, refused: r.refused, presses: r.presses, share: Math.round((100 * r.refused) / r.presses) + ' %',
        why: [...r.why.entries()].map(([k, n]) => k + ' ' + n).join(', ') || 'not recorded' })), [col('name', 'Control', 1), col('refused', 'Refused'), col('presses', 'Presses'), col('share', 'Refused, % of presses'), col('why', 'Reason', 1)])
      + fold('What is not in here', sub('Play, reset and starting a scenario do not go through this check. Presses from versions too old to report a refusal are left out, not counted as accepted.')))
    + '</div>' + fold('How these are counted', sub('These are visits, not people. The data store drops a small share of the rows, so visits are a low count, while presses are corrected for it. Quick repeats of one control, less than a quarter of a second apart, are one press. '
      + 'Bots, copies on a developer’s own computer and visits that only saw the website are left out.')) );
}
