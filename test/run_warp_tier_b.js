/* run_warp_tier_b.js — part B of the warp-tier gate (run_ci_shards, 2026-12-20: run_warp_tier.js alone 2069 s CI). Runs the same fidelity
 * legs and clean-run guard and mutations 8-15 of 24; the split's rationale lives in run_warp_tier.js.
 *
 *   node test/run_warp_tier_b.js
 */
'use strict';
globalThis.__WT_PART = 1;
require('./run_warp_tier.js');
