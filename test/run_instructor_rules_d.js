/* run_instructor_rules_d.js — part D of the Instructor rules gate. The checks, the cases and the split live in run_instructor_rules_a.js;
 * this file only picks the runs whose place in the list has remainder 3. The guard that every run is in exactly one part runs in every part. */
'use strict';
globalThis.__IR_PART = 3;
require('./run_instructor_rules_a.js');
