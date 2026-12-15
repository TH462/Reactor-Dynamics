/* run_walkthrough_routes_b.js — part B of the walkthrough-routes gate (CI shard timeout,
 * 2026-09-27, CI run 36319512542), on the run_pwr2_engine_b.js precedent (#637). Owns
 * the pwr_raise_power leg whole (2026-12-15: cooldown routes, hold, lower, heatup and shutdown moved to part E). The suite, the groups and the split's rationale all live in
 * run_walkthrough_routes.js — this file only selects that partition.
 *
 *   node test/run_walkthrough_routes_b.js          part B (this file)
 *   node test/run_walkthrough_routes.js --all      the unsplit whole, for local debugging
 */
'use strict';
globalThis.__WR_PART = 1;
require('./run_walkthrough_routes.js');
