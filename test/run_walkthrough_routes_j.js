/* run_walkthrough_routes_j.js — part J of the walkthrough-routes gate (2026-12-23): raise power ridden on the plant the
 * startup leaves (chains reader, reader_slow, pause_4, pause_6, up) and their injections, split off part G. The suite, the
 * groups and the split's rationale all live in run_walkthrough_routes.js — this file only selects that partition.
 *
 *   node test/run_walkthrough_routes_j.js          part J (this file)
 *   node test/run_walkthrough_routes.js --all      the unsplit whole, for local debugging
 */
'use strict';
globalThis.__WR_PART = 9;
require('./run_walkthrough_routes.js');
