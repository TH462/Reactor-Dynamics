/* run_walkthrough_routes_h.js — part H of the walkthrough-routes gate (run_ci_shards, 2026-12-20: CI run 50647229384 put
 * parts B and F alone over the 1890 s shard line). Owns the pwr_hold_power leg (split off part F, 2026-12-20). The suite, the groups and the split's
 * rationale all live in run_walkthrough_routes.js — this file only selects that partition.
 *
 *   node test/run_walkthrough_routes_h.js          part H (this file)
 *   node test/run_walkthrough_routes.js --all      the unsplit whole, for local debugging
 */
'use strict';
globalThis.__WR_PART = 7;
require('./run_walkthrough_routes.js');
