/* run_pwr2_board_b.js — part B of the board-driver gate (CI run 49688200078, 2026-12-16: the bare
 * runner alone took 1914.7 s, over the 1890 s shard bound). The suite, the mutation table and the
 * split's rationale all live in run_pwr2_board.js — this file only selects the second half of the
 * mutation table (the counted clean pass, with every check, stays in part A).
 *
 *   node test/run_pwr2_board_b.js          mutations [70, end)
 *   node test/run_pwr2_board.js --all      the unsplit whole, for local debugging
 */
'use strict';
globalThis.__PWR2_BOARD_PART = 1;
require('./run_pwr2_board.js');
