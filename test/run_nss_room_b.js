/* run_nss_room_b.js -- run_nss_room.js, the control room suite: every check, and part 2 of 2 of the faults. Its header says what is checked. In parts since 2027-01-01:
 * in one piece the full run on GitHub would not have finished it. */
process.env.NSS_PART = '2/2';
require('./run_nss_room.js');   // it loads the browser: require('playwright-core')
