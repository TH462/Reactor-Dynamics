/* run_pwr2_endurance_stack.js — #883: a plant-day at the full stack (hot_full_power, 50_percent, load follow).
 * Suite, bands and injections: test/endurance_stack_lib.js.   node test/run_pwr2_endurance_stack.js */
'use strict';
require('./endurance_stack_lib.js').run('run_pwr2_endurance_stack', ['hot_full_power', '50_percent'], true);
