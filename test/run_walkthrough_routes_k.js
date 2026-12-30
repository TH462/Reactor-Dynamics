/* run_walkthrough_routes_k.js — part K of the walkthrough-routes gate (#529, 2026-12-28). Owns A Day on the Grid, its routes and its
 * injections. The suite, the groups and the split's rationale all live in
 * run_walkthrough_routes.js — this file only selects that partition.
 *
 *   node test/run_walkthrough_routes_k.js          part K (this file)
 *   node test/run_walkthrough_routes.js --all      the unsplit whole, for local debugging
 */
'use strict';
globalThis.__WR_PART = 10;
/* TWO CHILDREN: a ride is ten plant-hours. */
if (!process.env.RD_FORK_JOBS) process.env.RD_FORK_JOBS = '2';
require('./run_walkthrough_routes.js');
