/* run_walkthrough_routes_d.js — part D of the walkthrough-routes gate (2026-12-23): pwr_cooldown's own MUTATIONS, split off
 * part C, which took 2053 s in CI run 51422223339. The suite, the groups and the split's rationale all live in
 * run_walkthrough_routes.js — this file only selects that partition.
 *
 *   node test/run_walkthrough_routes_d.js          part D (this file)
 *   node test/run_walkthrough_routes.js --all      the unsplit whole, for local debugging
 */
'use strict';
globalThis.__WR_PART = 3;
require('./run_walkthrough_routes.js');
