/* run_pwr2_board_d.js — part D of the board-driver gate (CI run 51560118400, 2026-12-24: part B alone took 2374 s, over
 * the 1890 s shard bound). It replays mutations [114, end), which part B used to; the split's rationale is in
 * run_pwr2_board.js.
 *
 *   node test/run_pwr2_board_d.js */
'use strict';
globalThis.__PWR2_BOARD_PART = 3;
require('./run_pwr2_board.js');
