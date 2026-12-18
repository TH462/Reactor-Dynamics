/* run_tavg_dev_c.js — part C of the TAVG DEV gate (#754). The suite, the mutations and the partition (PARTS) live in
 * run_tavg_dev.js; this file only selects its part.  `node test/run_tavg_dev.js --all` runs the unsplit whole. */
'use strict';
globalThis.__TAVG_DEV_PART = 'c';
require('./run_tavg_dev.js');
