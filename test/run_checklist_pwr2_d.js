/* run_checklist_pwr2_d.js — part D of the checklist gate (CI run 49688200078, 2026-12-16: part A alone
 * took 1957.5 s, over the 1890 s shard bound). The #882 RED BY INJECTION pair (two cooldown replays) that
 * used to close section 1 of part A. The suite and the split's rationale live in run_checklist_pwr2.js.
 *
 *   node test/run_checklist_pwr2_d.js          part D (this file)
 *   node test/run_checklist_pwr2.js --all      the unsplit whole, for local debugging
 */
'use strict';
globalThis.__PWR2_CHECKLIST_PART = 3;
require('./run_checklist_pwr2.js');
