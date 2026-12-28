/* run_pwr2_endurance_stack.js — #883: a plant-day at the full stack (full power, and load follow).
 * One condition per runner since 2026-12-22: two took 955-1246 s on CI, and part C timed its shard out (run 50964638680).
 * Suite, bands and injections: test/endurance_stack_lib.js.   node test/run_pwr2_endurance_stack.js */
'use strict';
require('./endurance_stack_lib.js').run('run_pwr2_endurance_stack', ['hot_full_power'], true);
