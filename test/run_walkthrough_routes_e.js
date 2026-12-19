/* run_walkthrough_routes_e.js — part E of the walkthrough-routes gate (CI shard timeout,
 * 2026-12-15, CI run 49558371823: part B alone took 2691 s). Owns pwr_cooldown's ROUTES plus the
 * pwr_lower_power / pwr_shutdown legs, which left part B (pwr_heatup moved on to part F, 2026-12-17; pwr_hold_power too, 2026-12-19). The suite, the groups and the split's rationale all live in
 * run_walkthrough_routes.js — this file only selects that partition.
 *
 *   node test/run_walkthrough_routes_e.js          part E (this file)
 *   node test/run_walkthrough_routes.js --all      the unsplit whole, for local debugging
 */
'use strict';
globalThis.__WR_PART = 4;
require('./run_walkthrough_routes.js');
