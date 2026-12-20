/* run_checklist_pwr2_g.js — part G of the checklist gate: section-2 groups 2o, 2am and 2p, split off part F (2026-12-20: part F alone 2152 s CI, over
 * the 1890 s shard bound). The split's rationale and measured per-group times live in
 * run_checklist_pwr2.js.
 *
 *   node test/run_checklist_pwr2_g.js          part G (this file)
 *   node test/run_checklist_pwr2.js --all      the unsplit whole, for local debugging
 */
'use strict';
globalThis.__PWR2_CHECKLIST_PART = 6;
require('./run_checklist_pwr2.js');
