/* run_walkthrough_routes_f.js — part F of the walkthrough-routes gate (CI shard timeout,
 * 2026-12-17, CI run 49982904617: part E took 2167 s once #952 added two plant-hours-long
 * pwr_heatup routes). Owns the pwr_heatup leg, which left part E, and (2026-12-19, part E 1915 s on CI) the pwr_hold_power leg. The suite, the groups and the
 * split's rationale all live in run_walkthrough_routes.js — this file only selects that partition.
 *
 *   node test/run_walkthrough_routes_f.js          part F (this file)
 *   node test/run_walkthrough_routes.js --all      the unsplit whole, for local debugging
 */
'use strict';
globalThis.__WR_PART = 5;
require('./run_walkthrough_routes.js');
