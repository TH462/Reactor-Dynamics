/* run_checklist_pwr2_f.js — part F of the checklist gate: section-2 group 2i moved out of part B, whose CI wall
 * (2076 s) exceeded the 1890 s shard bound (2026-12-19); 2o, 2am and 2p moved on to part G (2026-12-20). The split's rationale and measured per-group times live in
 * run_checklist_pwr2.js.
 *
 *   node test/run_checklist_pwr2_f.js          part F (this file)
 *   node test/run_checklist_pwr2.js --all      the unsplit whole, for local debugging
 */
'use strict';
globalThis.__PWR2_CHECKLIST_PART = 5;
require('./run_checklist_pwr2.js');
