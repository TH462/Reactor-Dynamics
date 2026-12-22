/* run_walkthrough_routes_i.js — part I of the walkthrough-routes gate (#878, 2026-12-22). Owns the two standalone at-power control
 * legs, their routes and their injections. The suite, the groups and the split's rationale all live in
 * run_walkthrough_routes.js — this file only selects that partition.
 *
 *   node test/run_walkthrough_routes_i.js          part I (this file)
 *   node test/run_walkthrough_routes.js --all      the unsplit whole, for local debugging
 */
'use strict';
globalThis.__WR_PART = 8;
require('./run_walkthrough_routes.js');
