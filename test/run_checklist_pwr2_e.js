/* run_checklist_pwr2_e.js — part E of the checklist gate: three section-1 replay legs (heatup, startup,
 * lower_power) moved out of part A, whose CI wall (1947 s) exceeded the 1890 s shard bound (2026-12-18). The
 * split's rationale and measured per-leg times live in run_checklist_pwr2.js.
 *
 *   node test/run_checklist_pwr2_e.js          part E (this file)
 *   node test/run_checklist_pwr2.js --all      the unsplit whole, for local debugging
 */
'use strict';
globalThis.__PWR2_CHECKLIST_PART = 4;
require('./run_checklist_pwr2.js');
