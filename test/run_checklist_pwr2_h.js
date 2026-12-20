/* run_checklist_pwr2_h.js — part H of the checklist gate: section-2 group 2i_f2 (2i's F2 fall, SI armed, 263.5 s of part F's 447 s local), split off
 * part F (2026-12-20: F alone 2467 s CI of the 2700 s step budget). The split's rationale and measured per-group times live in
 * run_checklist_pwr2.js.
 *
 *   node test/run_checklist_pwr2_h.js          part H (this file)
 *   node test/run_checklist_pwr2.js --all      the unsplit whole, for local debugging
 */
'use strict';
globalThis.__PWR2_CHECKLIST_PART = 7;
require('./run_checklist_pwr2.js');
