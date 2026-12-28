/* run_ckl_put_right_e.js: part e of run_ckl_put_right_c.js: Hold Full Power. */
var T = require('./ckl_rod_tap.js'), RD = globalThis.RD, pass = 0, fail = 0;
function ck(n, ok, d) { if (ok) pass++; else fail++; console.log((ok ? '  PASS  ' : '  FAIL  ') + n + (d == null ? '' : '\n        ' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 1500))); }
T.every(ck, ['pwr_hold_power']);
console.log('\n  run_ckl_put_right_e: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
