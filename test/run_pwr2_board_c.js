/* run_pwr2_board_c.js — part C of the board-driver gate (CI run 51422223339, 2026-12-23: part A alone took 2178 s, over
 * the 1890 s shard bound). It replays mutations [30, 70), which part A used to; the split's rationale is in
 * run_pwr2_board.js.
 *
 *   node test/run_pwr2_board_c.js */
'use strict';
globalThis.__PWR2_BOARD_PART = 2;
require('./run_pwr2_board.js');
