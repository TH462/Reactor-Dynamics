/* run_pwr2_simplified_b.js — part B of the Simplified PWR gate (2026-12-17), on the run_pwr2_engine_b precedent. The
 * suite, the mutation table and the split's rationale live in run_pwr2_simplified.js; this file only selects the other
 * half of the mutations (odd indices). Every check runs in both parts.
 *
 *   node test/run_pwr2_simplified_b.js     part B
 *   node test/run_pwr2_simplified.js --all the unsplit whole, for local debugging
 */
'use strict';
globalThis.__SIMP_PART = 1;
require('./run_pwr2_simplified.js');
