/* run_pwr2_endurance_stack_c.js — #883: a plant-day at the full stack (hot_shutdown, cold_shutdown).
 * Suite, bands and injections: test/endurance_stack_lib.js.   node test/run_pwr2_endurance_stack_c.js */
'use strict';
require('./endurance_stack_lib.js').run('run_pwr2_endurance_stack_c', ['hot_shutdown', 'cold_shutdown'], false);
