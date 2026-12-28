/* run_warp_tier_c.js — part C of the warp-tier gate (run_ci_shards, 2026-12-20: run_warp_tier.js alone 2069 s CI). Runs the same fidelity
 * legs and clean-run guard and mutations 16-23 of 24; the split's rationale lives in run_warp_tier.js.
 *
 *   node test/run_warp_tier_c.js
 */
'use strict';
globalThis.__WT_PART = 2;
require('./run_warp_tier.js');
