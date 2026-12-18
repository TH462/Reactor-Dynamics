/* run_tavg_dev_b.js — part B of the TAVG DEV gate (#754): the mutation table only. The suite, the mutations and the
 * split's rationale live in run_tavg_dev.js; this file only selects the second partition.
 *   node test/run_tavg_dev_b.js        the six mutations
 *   node test/run_tavg_dev.js --all    the unsplit whole, for local debugging */
'use strict';
globalThis.__TAVG_DEV_PART = 'b';
require('./run_tavg_dev.js');
