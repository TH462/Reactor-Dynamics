/* states.js — did the player bring the plant there, or was it loaded there? And which rows say that a visit used a
 * walkthrough, a scenario, a lesson or a failure. Shared by Playing, Visits one by one and one visit.
 *
 * THE SIMULATOR SENDS plant_mode AND on_grid WHENEVER THE STATE DIFFERS FROM THE LAST ONE IT SAW, and a load, a reset or a
 * rewind changes it too. MEASURED 2026-12-23: most on_grid and Mode 5 rows carry plant time 0. Nothing carries 1 second,
 * and the rows at 2 to 5 seconds are real: a SCRAM pressed at once. So the limit is one second, not five.
 * A trip has no row at time 0 (loading a plant with its rods in sends none). But a plant that is restored after it tripped
 * sends one, with its own late clock: that is seen only in the first seconds of the visit, where the plant's clock is
 * ahead of the visit's. A saved plant opened later in a visit cannot be told apart from one that was played there. */
const num = (v) => Number(v) || 0;
export const LOAD_S = 1;           // plant seconds: at or under this the state came with the load
const AHEAD_S = 15, OPEN_S = 5;    // a plant clock this far ahead in the first seconds of a visit is a restored plant
const AFTER_S = 3;                 // seconds after a rewind or the start of a walkthrough, which loads its own plant
const REWINDS = ['rewind', 'rewind_to_step'];

/* rows of ONE visit: { event, key, sim, t }, t the visit clock or -1. -> [{ t, how }] for cameWith. */
export const jumps = (rows) => rows.filter((r) => num(r.t) >= 0 && r.t != null).map((r) => ({ t: num(r.t),
  how: r.event === 'command' && REWINDS.indexOf(r.key) >= 0 ? 'rewind' : r.event === 'walkthrough_start' || (r.event === 'command' && r.key === 'start_checklist') ? 'load' : '' })).filter((x) => x.how);

/* -> 'load' | 'rewind' | '' (the plant got there while it ran). */
export function cameWith(r, near) {
  const t = r.t == null ? -1 : Number(r.t), sim = num(r.sim);
  if (r.event === 'plant_mode' || r.key === 'on_grid') {
    if (sim <= LOAD_S) return 'load';
    const j = t < 0 ? null : near.find((x) => t >= x.t && t - x.t <= AFTER_S);
    if (j) return j.how;
  }
  return t >= 0 && t <= OPEN_S && sim > t + AHEAD_S ? 'load' : '';
}
/* The same for a trip, inside a query that counts per visit. */
export const REAL_TRIP = `blob1 = 'milestone' AND blob5 IN ('scram', 'nss:scram') AND NOT (double6 >= 0 AND double6 <= ${OPEN_S} AND double2 > double6 + ${AHEAD_S})`;

/* The rows that say a visit used a part. guided_start and failure_inject exist only since 1.11.0 (2026-12-15); the commands
 * behind them are older. A start row can be lost to sampling, so a step, a row or a lesson part counts too. */
export const USED = {
  walkthrough: "blob1 IN ('walkthrough_start', 'walkthrough_step')",
  scenario: "(blob1 IN ('guided_start', 'guided_row') OR (blob1 = 'command' AND blob5 = 'begin_start_script'))",
  lesson: "blob1 IN ('mission_start', 'opener_beat')",
  failure: "(blob1 = 'failure_inject' OR (blob1 = 'command' AND blob5 IN ('inject_failure', 'set_instrument_failure')))",
  rewind: "blob1 = 'walkthrough_rewind'", feedback: "blob1 = 'feedback_open'", rating: "blob1 = 'rating'", save: "blob1 = 'save_use'",
};
export const PART_KEY = Object.keys(USED).reduceRight((rest, k) => `if(${USED[k]}, '${k}', ${rest})`, "''");

/* The length of a visit, in one query: first to last simulator event, by the write times and by the visit's own clock, which
 * can have started long before (a tab opened on the website, or before this range). -1 is "not reported". The odd form is
 * measured: this SQL has no minIf, and a plain large number (1000000000000, with or without .0) is a type error there. */
export const CLOCK_COLUMNS = 'min(if(double6 >= 0, double6, double6 + 1000000000)) AS t_first, max(double6) AS t_last';
export const clockSpan = (first, last) => Math.max(0, num(last) - num(first));
