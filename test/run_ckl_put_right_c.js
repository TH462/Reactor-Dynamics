/* run_ckl_put_right_c.js: the shutdown rods in and out again in EVERY step of Startup Part 2, Steam Generator Level, Pressure Control and Shutdown Part 1 (critic, 2026-12-28; the ride is ckl_rod_tap.js). Part d has Startup Part 1, part e Hold Full Power, part b Startup Part 3 and the injections. */
var T = require('./ckl_rod_tap.js'), RD = globalThis.RD, pass = 0, fail = 0;
function ck(n, ok, d) { if (ok) pass++; else fail++; console.log((ok ? '  PASS  ' : '  FAIL  ') + n + (d == null ? '' : '\n        ' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 1500))); }
T.every(ck, ['pwr_startup', 'pwr_sg_level', 'pwr_pressure_control', 'pwr_lower_power']);
console.log('\n  run_ckl_put_right_c: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
