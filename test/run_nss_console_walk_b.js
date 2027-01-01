/* run_nss_console_walk_b.js -- run_nss_console_walk.js, the board suite: every check, and part 2 of 3 of the faults. Its header says what is checked. In parts since 2027-01-01:
 * in one piece the full run on GitHub would not have finished it. */
process.env.NSS_PART = '2/3';
require('./run_nss_console_walk.js');   // it loads the browser: require('playwright-core')
