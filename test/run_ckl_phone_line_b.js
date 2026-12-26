/* run_ckl_phone_line_b.js -- the player of run_ckl_phone_line.js, who reads only the closed phone line, on Startup and on the way down (2026-12-24): Startup from its own
 * start; Lower Power, Shutdown and Cooldown one after the other on the plant that ran at full power; Cooldown from its own start. The rules of Lower Power 2 to 5, Startup 10
 * and 11 and Cooldown 11 are what these rides are for. Finished, every line understood, no reactor trip but the one the player makes, and no alarm lights that the step
 * does not name. The three rides ran as the player acts on the words, so a rule that hides a press the row needs (SPRAY in Cooldown 11) or comes too early fails here.
 *   node test/run_ckl_phone_line_b.js [--log] [--seed=N] */
var Q = require('./run_ckl_phone_line.js'), RD = globalThis.RD, S = RD.CklShort, pass = 0, fail = 0;
var SRC = require('fs').readFileSync(require('path').join(__dirname, 'run_walkthrough_routes.js'), 'utf8');
var named = new Function(SRC.slice(SRC.indexOf('function alarmKind('), SRC.indexOf('\n}', SRC.indexOf('function faceAlarm(')) + 2) + ' return faceAlarm;')();
function ck(n, ok, note) { if (ok) pass++; else fail++; console.log((ok ? '  PASS  ' : '  FAIL  ') + n + (note ? '\n        ' + note : '')); }
function P(id) { return RD.MANUAL_PROCEDURES.pwr2.filter(function (p) { return p.id === id; })[0]; }
function ride(v, id, o) {
  var was = null, at = -1, un = [], st = P(id).steps, seen = 0;
  var r = Q.play(v, id, Object.assign({ react_s: 3, max_min: 900, watch: function (s, out, step, t) {
    var on = {}; (s.alarms || []).forEach(function (a) { if (a.state && a.state !== 'clear' && a.priority !== 'status') on[a.id] = a; });
    if (was) Object.keys(on).forEach(function (k) { if (was[k] || !st[step]) return; seen++; var q = st[step], ok = (q.predicts_alarms || []).concat(q.expect_alarms || []).indexOf(k) >= 0 || named(q.alarm, on[k].label || on[k].text || ''); if (!ok) un.push((step + 1) + ': ' + k + ' at ' + (t / 60).toFixed(1) + ' min'); });
    was = on; at = step; } }, o || {}));
  r.unnamed = un; r.lit = seen; return r;
}
function tell(r) { return Q.say(r) + (r.hx ? '; Cooler flow ' + r.hx.join(', ') : '') + '; ' + r.lit + ' alarms lit' + (r.unnamed.length ? ', not named: ' + r.unnamed.join(' | ') : '') + (r.unknown.length ? '\n        not understood: ' + r.unknown.join(' | ') : ''); }
function good(r) { return r.end === 'complete' && !r.unknown.length && !r.unnamed.length && !r.again && r.worst <= 6; }

var a = ride(Q.boot('hot_zero_power'), 'pwr_startup'); ck('Startup by the closed phone line alone: finished, every line understood, every alarm named, WITHDRAW not held again once let go', good(a), tell(a));
var v = Q.boot('hot_full_power'), l = ride(v, 'pwr_lower_power'); ck('Lower Power', good(l) && l.min < 55 && l.taps > 30, tell(l));
var d = ride(v, 'pwr_shutdown', { scrammed: true }); ck('...then Shutdown on the same plant', good(d), tell(d));
var c = ride(v, 'pwr_cooldown', { scrammed: true }); ck('...then Cooldown on the same plant: the Cooler flow is raised, no sooner than 10 plant-minutes into step 11', good(c) && c.hx && c.hx.length >= 4 && parseInt(c.hx[0], 10) >= 10, tell(c));
var e = ride(Q.boot('hot_zero_power'), 'pwr_cooldown'); ck('Cooldown from its own start', good(e), tell(e));
/* SCRAM in Cooldown 1: the reactor is shut down already, so the walkthrough goes on, to its END (critic, 2026-12-24) */
var cv = Q.boot('hot_zero_power'), hit = 0, box = 0, scram = function (v, o) { hit = box = 0; var st0 = Object.assign({ react_s: 3, max_min: 900, scrammed: true, watch: function (s, out, step, t) { if (!hit && t > 3) { hit = 1; v.handleCommand({ action: 'scram' }); } if (s.instructor.checklist.trip_notice) box = 1; } }, o || {}); return Q.play(v, 'pwr_cooldown', st0); }, sc = scram(cv);
ck('SCRAM in Cooldown 1: no box that it cannot carry on, and it is finished', hit && !box && sc.end === 'complete' && sc.steps.length === 13, Q.say(sc) + '; box ' + box + (sc.unknown.length ? '; not understood: ' + sc.unknown.join(' | ') : ''));
P('pwr_cooldown').trip_ok = false; sc = scram(Q.boot('hot_zero_power'), { max_min: 20 }); P('pwr_cooldown').trip_ok = true; ck('   red when broken: Cooldown stops at a trip', box && sc.steps.length === 0, Q.say(sc));
/* broken forms, each on the shortest ride that shows it */
function broken(name, id, ic, step, breakIt, o, bad) { var st = P(id).steps[step - 1], keep = JSON.stringify(st.do); breakIt(st); var r = ride(Q.boot(ic), id, o); st.do = JSON.parse(keep); ck('   red when broken: ' + name, bad ? bad(r) : !good(r), tell(r)); }
var keep = S.now; S.now = function (st, row, dm) { return keep(st, row, dm, null); };
var x = ride(Q.boot('hot_full_power'), 'pwr_lower_power', { max_min: 90 }); S.now = keep; ck('   red when broken: Lower Power, the rules never reach the line (the boron alone cools the water, in twice the time)', x.min > 1.5 * l.min, tell(x));
/* `worst` = lines in the busiest plant-minute. Judged by good()'s own limit of 6 until 2026-12-26: seed 123 was blind before #863 (8, 8, 6 on seeds 42, 7, 123), seed 42 after it. MEASURED, seeds 42, 7, 123, 3, 11: healthy 3 on every one, broken 5, 6, 5, 6, 25. */
broken('Startup 10, the hold is not done for good once +0.5 was read', 'pwr_startup', 'hot_zero_power', 10, function (st) { delete st.do[1].until.latch; }, { to_step: 10, max_min: 150 }, function (r) { return r.worst > 4; });
broken('Cooldown 11, the rules speak from the first minute, before Cooldown rate can tell', 'pwr_cooldown', 'hot_zero_power', 11, function (st) { st.do.forEach(function (q) { delete q.after_s; }); }, {}, function (r) { return !good(r) || parseInt((r.hx || ['99'])[0], 10) < 10; });
console.log('\n  run_ckl_phone_line_b: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
