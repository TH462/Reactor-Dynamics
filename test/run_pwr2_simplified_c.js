/* run_pwr2_simplified_c.js — part C of the Simplified PWR gate (2026-12-20), on the run_pwr2_engine_b precedent. The
 * suite, the mutation table and the split's rationale live in run_pwr2_simplified.js; this file only selects mutations
 * with index % 3 === 2 (three parts since 2026-12-20). Every check runs in all three parts.
 *
 *   node test/run_pwr2_simplified_b.js     part B
 *   node test/run_pwr2_simplified_c.js     part C (index % 3 === 2)
 *   node test/run_pwr2_simplified.js --all the unsplit whole, for local debugging
 */
'use strict';
globalThis.__SIMP_PART = 2;
require('./run_pwr2_simplified.js');
