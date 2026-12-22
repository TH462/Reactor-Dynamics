/* run_walkthrough_routes_i.js — part I of the walkthrough-routes gate (#878, 2026-12-22). Owns the two standalone at-power control
 * legs, their routes and their injections. The suite, the groups and the split's rationale all live in
 * run_walkthrough_routes.js — this file only selects that partition.
 *
 *   node test/run_walkthrough_routes_i.js          part I (this file)
 *   node test/run_walkthrough_routes.js --all      the unsplit whole, for local debugging
 */
'use strict';
globalThis.__WR_PART = 8;
/* ONE CHILD AT A TIME, so this part is an ordinary runner (`lanes` 1 in run_all). It would be the twelfth multi-process runner
 * (9 routes parts + 3 run_pwr2_simplified parts) over 11 CI shards, and two of them must then share a 4-core machine. */
if (!process.env.RD_FORK_JOBS) process.env.RD_FORK_JOBS = '1';
require('./run_walkthrough_routes.js');
