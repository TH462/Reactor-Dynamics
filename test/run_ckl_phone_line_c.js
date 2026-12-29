/* run_ckl_phone_line_c.js -- THE SAME PLAYER TYPES A NUMBER WRONG, ONCE, IN EACH WALKTHROUGH (2026-12-24): a digit missing, a digit too many, or the number of the step before. The board takes it, the
 * player looks at the line again a moment later, and the line has to send the player back to the box soon enough to finish. MEASURED before: Raise Power with LOAD 12, 20, 40 or 60 for 15, 30, 50 or 75
 * waited for an OUTPUT that never came and tripped 37 to 98 plant-minutes on; 98 for 100 never finished; Lower Power with BORON 920 for 680 tripped after 64.
 * Red by injection, each ride: the action counts any number as typed (or the check does), which is the old form. Shutdown has no box to type in (2026-12-26). Pressure Control, Heatup and Cooldown have one action for the box and a check on the number itself:
 * there the injection takes the action off the card.
 *   node test/run_ckl_phone_line_c.js [--only=pwr_raise_power] [--times] */
var Q = require('./run_ckl_phone_line.js'), RD = globalThis.RD, pass = 0, fail = 0, A = process.argv, ONLY = (A.filter(function (a) { return /^--only=/.test(a); })[0] || '').slice(7);
function ck(n, ok, note) { if (ok) pass++; else fail++; console.log((ok ? '  PASS  ' : '  FAIL  ') + n + (note ? '\n        ' + note : '')); }
function steps(id) { return RD.MANUAL_PROCEDURES.pwr2.filter(function (p) { return p.id === id; })[0].steps; }
function acts(id, n, w) { var d = steps(id)[n - 1].do.filter(function (q) { return q.t.toLowerCase().indexOf(w.toLowerCase()) >= 0; }); if (!d.length) throw new Error(id + ' ' + n + ' has no action "' + w + '"'); return d; }
var ANY = { p: 'load_cmd_mwe', op: '>=', v: -1 };   // done whatever is typed
/* any(id, step, words): the action takes any number; none(...): the action is not on the card. Both give back a function that puts the pool right */
function any(id, n, w) { return function () { var d = acts(id, n, w), was = d.map(function (q) { return q.until; }); d.forEach(function (q) { q.until = ANY; }); return function () { d.forEach(function (q, i) { q.until = was[i]; }); }; }; }
function none(id, n, w) { return function () { var st = steps(id)[n - 1], was = st.do; acts(id, n, w); st.do = was.filter(function (q) { return q.t.toLowerCase().indexOf(w.toLowerCase()) < 0; }); return function () { st.do = was; }; }; }
function rowAny(id, n, k) { return function () { var e = steps(id)[n - 1].accs[k]; if (!e.exact) throw new Error(id + ' ' + n + ' row ' + k + ' is not `exact`'); e.exact = false; return function () { e.exact = true; }; }; }
/* ...and with every tick kept once it is there: a check that must be true now (RD.CKL_NOW, 2026-12-24) sends the player back by itself, so the old form is broken only without it too */
function sticky(id, f) { return function () { var L = []; steps(id).forEach(function (st) { (st.accs || []).forEach(function (e) { if (e.now) { e.now = false; L.push(e); } }); }); var back = f(); return function () { back(); L.forEach(function (e) { e.now = true; }); }; }; }
function T(step, box, was, put, look) { return { step: step, box: box, was: was, put: put, look_s: look || 30 }; }
/* walkthrough, start, ride to the end of this step (0 = to its end), most plant-minutes, the slips, the old form */
var RIDES = [
  /* five steps since 2026-12-24: one LOAD, so its slips are a boron number with a digit missing and LOAD 10 */
  ['pwr_raise_power', 'low_power', 0, 80, [T(2, 'Boron', 900, 90), T(3, 'Load', 90, 9)], any('pwr_raise_power', 3, 'Type 90 in Load')],
  ['pwr_hold_power', 'full_power_fresh', 0, 420, [T(1, 'Boron', null, 84), T(4, 'Boron', null, 82), T(5, 'Boron', null, 8050)], none('pwr_hold_power', 4, 'over 50 ppm')],
  ['pwr_grid_day', 'hot_full_power', 0, 900, [T(1, 'Load', 50, 5), T(3, 'Boron', 533, 53), T(5, 'Load', 100, 10), T(6, 'Boron', 573, 57)], any('pwr_grid_day', 3, 'Type 533 in Boron')],
  ['pwr_lower_power', 'hot_full_power', 0, 90, [T(1, 'Boron', null, 920), T(2, 'Load', 75, 7), T(3, 'Load', 50, 500), T(4, 'Load', 30, 50), T(5, 'Load', 15, 1)], function () { var b = [2, 3, 4, 5].map(function (n) { return none('pwr_lower_power', n, 'over 50 ppm')(); }); return function () { b.forEach(function (f) { f(); }); }; }],
  ['pwr_startup', 'hot_zero_power', 0, 200, [T(2, 'Boron', 920, 92), T(13, 'Main feed', 50, 5), T(15, 'Load', 10, 1)], any('pwr_startup', 15, 'Type 10 in Load')],
  ['pwr_heatup', 'cold_shutdown', 0, 700, [T(13, 'Pressure setting', 2235, 223)], none('pwr_heatup', 13, 'Type 2235 in Pressure setting')],
  ['pwr_cooldown', 'hot_zero_power', 0, 700, [T(1, 'Boron', 938, 93), T(2, 'Pressure setting', 1900, 190), T(9, 'Cooler flow', 7, 70), T(11, 'Cooler flow', 11, 1)], none('pwr_cooldown', 1, 'Type 938 in Boron')],
  ['pwr_pressure_control', 'hot_full_power', 0, 60, [T(5, 'Pressure setting', 2180, 218, 10), T(6, 'Pressure setting', 2235, 22350)], none('pwr_pressure_control', 5, 'Type 2180 in Pressure setting')],
  ['pwr_sg_level', '50_percent', 0, 40, [T(1, 'Main feed', 500, 50, 10), T(2, 'Main feed', 450, 4500, 10), T(3, 'Main feed', 550, 55, 10), T(4, 'Load', 60, 6), T(6, 'Load', 50, 5)], any('pwr_sg_level', 1, 'Type 500 in Feed by hand')]];
RIDES.forEach(function (r) {
  if (ONLY && r[0] !== ONLY) return;
  var ride = function () { return Q.play(Q.boot(r[1]), r[0], { react_s: 3, max_min: r[3], to_step: r[2] || undefined, scrammed: /shutdown|cooldown/.test(r[0]), typo: JSON.parse(JSON.stringify(r[4])) }); };
  var t0 = Date.now(), a = ride(), name = r[0] + ', ' + r[4].map(function (y) { return y.box + ' ' + y.put + (y.was == null ? '' : ' for ' + y.was); }).join(', ');
  ck(name + ': the line sends the player back, and the walkthrough is finished' + (r[2] ? ' to step ' + r[2] : ''), a.end === 'complete' && a.typos === r[4].length && !a.unknown.length, Q.say(a) + '; slips ' + a.typos + (a.unknown.length ? '; not understood: ' + a.unknown.join(' | ') : ''));
  var back = r[5](), x = ride(); back(); ck('   red when broken', x.end !== 'complete', x.end + (A.indexOf('--times') >= 0 ? '  [' + ((Date.now() - t0) / 1000).toFixed(0) + ' s]' : ''));
});
console.log('\n  run_ckl_phone_line_c: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
