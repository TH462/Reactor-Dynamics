/* run_rod_hold.js -- THE HAND ON THE ROD BUTTON, full stack (service, control layer, PWR2 shell, engine). Written from the review of 11ed6490 (2026-12-25).
 *   1 a button held under a rod stop is `held` while the bank stands still, for the flux stop and the delta-T stop; 2 letting go is never refused, also while a continuous withdrawal runs;
 *   3 a trip, a drive fault, a load and a Rewind let go of the rods; 4 a save made in mid-hold does not move the rods after the load; 5 the simplified plant has no rod stop, and the hold ends at the release;
 *   6 another rod speed pressed under a held button takes effect at once; 7 a walkthrough step that asks for SLOW takes the clock to 10x when another speed is lit, and a watchdog notice in the same broadcast wins.
 * Each check is run again on a broken copy and must go red. */
var Q = require('./run_ckl_phone_line.js'), RD = globalThis.RD, EN = RD.pwr2.engine, IL = RD.InstructorLayer, S = RD.CklShort, pass = 0, fail = 0;
function ck(n, bad, note) { if (!bad.length) pass++; else fail++; console.log((bad.length ? '  FAIL  ' : '  PASS  ') + n + (bad.length || note ? '\n        ' + (bad.join(' | ') || note) : '')); }
function red(n, change, test) { var back = change(), b; try { b = test(); } finally { back(); } if (b.length) pass++; else fail++; console.log((b.length ? '  PASS  ' : '  FAIL  ') + '   red when broken: ' + n + '\n        ' + (b[0] || 'nothing went red')); }
function rig(ic, speed) { var v = Q.boot(ic), r = { v: v, s: null, C: function (c) { return v.handleCommand(c); }, run: function (n) { for (var i = 0; i < n; i++) r.s = v.tick() || r.s; }, g: function () { return r.s.control_state.rod_groups.filter(function (x) { return x.function === 'control'; })[0]; },
  e: function () { return v.engine.eng; } }; v.running = true; r.run(2); r.C({ action: 'set_speed', value: speed || 1 }); r.run(2); return r; }
function down(r, d, sp) { r.C({ action: 'rod_start', group_id: 'control_rods', direction: d, speed: sp || 'slow' }); }
function up(r) { r.C({ action: 'rod_stop', group_id: 'control_rods' }); }

/* 1 */
function stop(set, name, why) { return function () { var b = [], r = rig('hot_full_power', 1), e = r.e(); up(r); down(r, -1, 'fast'); r.run(150); up(r); r.run(5); var real = EN.step;
  set(e, true); down(r, 1, 'normal'); r.run(30); var at = r.g().steps, m = r.g().moving, h = r.g().held; if (r.g().withdraw_block !== why) b.push(name + ': the board names ' + r.g().withdraw_block); r.run(30);
  if (Math.abs(r.g().steps - at) > 0.01) b.push(name + ': the bank moves out under the stop'); if (m) b.push(name + ': `moving` with the bank standing still'); if (!h) b.push(name + ': `held` is false with the button down');
  set(e, false); r.run(40); if (!(r.g().steps > at + 1)) b.push(name + ': the bank does not go on when the stop clears'); up(r); r.run(3); at = r.g().steps; r.run(30); if (r.g().steps !== at || r.g().held) b.push(name + ': still moving after the release'); return b; }; }
/* the stop itself is made by moving its own line in the protection data, not by writing the signal */
var RS = RD.pwr2.protection.ROD_STOP, pr0 = RS.pr_frac, AP = RD.pwr2.protection.DT_APPROACH, ap0 = JSON.stringify(AP);
var flux = stop(function (e, on) { RS.pr_frac = on ? 0.5 : pr0; }, 'flux stop', 'pr_high_flux'), dt = stop(function (e, on) { if (on) { AP.assert_frac = 0.9; AP.clear_frac = 0.95; } else Object.assign(AP, JSON.parse(ap0)); }, 'delta-T stop', 'delta_t');
ck('a button held under the 103 % stop: `held` stays true, the bank waits, goes on, and stops at the release', flux()); ck('...the same under the delta-T stop', dt());
/* 2, 3 */
function runaway() { var b = [], r = rig('hot_full_power', 1), e = r.e(); down(r, -1, 'fast'); r.run(200); up(r); r.run(3); down(r, 1, 'slow'); r.run(5); r.C({ action: 'inject_failure', failure_id: 'continuous_rod_withdrawal', severity: 0.5 }); r.run(5);
  if (!e.runaway) return ['the failure did not start, this check says nothing']; if (e.rodHeld) b.push('a hand on the button still counts with the drive faulted'); var res = r.C({ action: 'rod_stop', group_id: 'control_rods' }); r.run(3); if (e.rodHeld) b.push('the release is refused during a continuous withdrawal: ' + JSON.stringify(res));
  r.C({ action: 'clear_failure', failure_id: 'continuous_rod_withdrawal' }); r.run(2); var at = r.g().steps; r.run(30); if (r.g().steps !== at) b.push('the bank goes on by itself after the fault is cleared'); return b; }
ck('letting go during a continuous withdrawal is never refused, and nothing moves when the fault clears', runaway());
function trip() { var b = [], r = rig('hot_full_power', 1), e = r.e(); down(r, -1, 'slow'); r.run(10); r.C({ action: 'scram' }); r.run(2); if (e.rodHeld) b.push('a hand still counts while the rods fall'); up(r); r.run(200); if (r.g().steps > 1) b.push('the bank stopped at ' + r.g().steps + ' in place of falling to 0'); return b; }
ck('a trip under a held button: the rods fall to the bottom, also when the button is let go on the way', trip());
/* 4 */
function saved() { var b = [], r = rig('hot_full_power', 1); down(r, -1, 'fast'); r.run(200); up(r); r.run(3); down(r, 1, 'fast'); r.run(20); if (!r.g().held) return ['not held, this check says nothing']; var sv = JSON.parse(JSON.stringify(r.v.saveState())), at = r.g().steps;
  up(r); var w = rig('hot_full_power', 1); w.v.loadState(sv); w.v.running = true; w.run(40); if (Math.abs(w.g().steps - at) > 0.6) b.push('a save made in mid-hold moves the rods ' + (w.g().steps - at).toFixed(1) + ' steps after the load'); if (w.g().held) b.push('the loaded game has a hand on the button');
  down(w, 1, 'fast'); w.run(5); w.v.loadState(sv); if (w.e().rodHeld) b.push('a load leaves the hand on the button'); return b; }
ck('a save made in mid-hold: the rods stand still in the loaded game', saved());
/* 5 */
function simple() { var b = [], r = rig('hot_full_power', 1), e = r.e(); down(r, -1, 'fast'); r.run(150); up(r); r.run(3); e.simplified = true; RS.pr_frac = 0.5; try { down(r, 1, 'normal'); r.run(5); var at = r.g().steps; r.run(20); if (!(r.g().steps > at + 1)) b.push('the simplified plant stops the rods'); if (r.g().withdraw_block) b.push('it names a rod stop it does not have'); up(r); r.run(2); at = r.g().steps; r.run(20); if (r.g().steps !== at) b.push('still moving after the release'); } finally { RS.pr_frac = pr0; } return b; }
ck('the simplified plant has no rod stop, and the bank stops at the release', simple());
/* 6 */
function speed() { var b = [], r = rig('hot_full_power', 1); down(r, -1, 'slow'); r.run(10); var a = r.g().steps; r.run(50); var slow = a - r.g().steps; r.C({ action: 'rod_speed', speed: 'fast' }); r.run(5); a = r.g().steps; r.run(50); var fast = a - r.g().steps; up(r); if (!(slow > 0 && fast > slow * 3)) b.push('SLOW ' + slow.toFixed(2) + ' steps, then FAST ' + fast.toFixed(2) + ' in the same time'); if (r.g().speed !== 'fast') b.push('the board reads ' + r.g().speed); speed.at = slow.toFixed(2) + ' steps at SLOW, ' + fast.toFixed(2) + ' at FAST'; return b; }
ck('another rod speed pressed under a held button takes effect at once', speed(), speed.at);
/* 7 */
function clock(wd) { var b = [], r = rig('low_power', 1), snaps = []; r.C({ action: 'start_checklist', procedure_id: 'pwr_raise_power' }); r.run(3); var c = r.v.instructor.checklist; c.idx = 2; c.accsState = null; r.C({ action: 'rod_speed', speed: 'slow' }); [['set_load_rate', 'mwe_per_min', 2], ['set_load_target', 'mwe', 90]].forEach(function (z) { var q = { action: z[0] }; q[z[1]] = z[2]; r.C(q); }); r.C({ action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 860 }); r.run(10);
  var t = function (n) { for (var i = 0; i < n; i++) { r.run(1); if (r.s.metadata.speed_snap) snaps.push(r.s.metadata.speed_snap); } }; r.C({ action: 'set_speed', value: 60 }); t(5); if (r.v.timeAcceleration !== 60) b.push('SLOW lit and the clock is at ' + r.v.timeAcceleration);
  if (wd) { var sl = IL.prototype._slowRods, sp = IL.prototype.stepWatches; r.v.instructor._slowRods = function (on) { var had = this._watchDrop; sl.call(this, on); if (this._watchDrop !== had || wd === 'first') { var x = { id: 'test_watch', detail: 'A pump stopped.' }; if (wd === 'first' && !clock.done) { this._watchDrop = x; clock.done = 1; sl.call(this, on); } else if (wd === 'after') this._watchDrop = x; } }; clock.done = 0; }
  r.C({ action: 'rod_speed', speed: 'normal' }); t(6); var want = wd ? 1 : 10; if (r.v.timeAcceleration !== want) b.push('MED pressed at 60x and the clock is at ' + r.v.timeAcceleration + ', not ' + want); if (!snaps.length || snaps[0].reason !== (wd ? 'watchdog' : 'slow_rods')) b.push('the notice reads ' + JSON.stringify(snaps[0] || null)); if (wd) return b;
  r.C({ action: 'set_speed', value: 60 }); t(3); if (r.v.timeAcceleration !== 60) b.push('the player cannot turn the clock up with the rods still'); down(r, 1, 'normal'); t(3); if (r.v.timeAcceleration !== 10) b.push('rods moved at MED with the clock at ' + r.v.timeAcceleration); up(r); return b; }
ck('MED lit in a step that asks for SLOW: the clock goes to 10x at the press, and again when the rods move', clock()); ck('...and a watchdog notice of the same broadcast wins, with its own words', clock('first'));

/* 8: the page's own reader (ui/app.js, taken from its text): seven clock changes in one hold were measured when it read `moving` alone */
var SRC = require('fs').readFileSync(require('path').join(__dirname, '../ui/app.js'), 'utf8'), RM = /function cklRodsMoving\(s\) \{[\s\S]*?\n  \}/.exec(SRC)[0];
function reader() { var f = new Function('return (' + RM + ')')(), q = function (m, h) { return f({ control_state: { rod_groups: [{ function: 'control', moving: m, held: h }] } }); }, b = []; if (!q(false, true)) b.push('a held button under a rod stop reads as still rods'); if (!q(true, false)) b.push('moving rods read as still'); if (q(false, false)) b.push('still rods read as moving'); return b; }
ck('the automatic time warp sees a held button under a rod stop as moving rods', reader());

/* the broken copies */
function wrapCmd(f) { var c = EN.command; EN.command = function (e, k, v) { return f(c, e, k, v); }; return function () { EN.command = c; }; }
function wrapStep(f) { var c = EN.step; EN.step = function (e, d) { return f(c, e, d); }; return function () { EN.step = c; }; }
red('the stop ends the held pull', function () { return wrapStep(function (c, e, d) { if (e._rodStopSig) e.rodHeld = false; return c(e, d); }); }, flux);
red('...the delta-T stop', function () { return wrapStep(function (c, e, d) { if (e._rodStopSig) e.rodHeld = false; return c(e, d); }); }, dt);
red('the release is refused while the drive runs away, and the hand stays', function () { var a = wrapStep(function (c, e, d) { var h = e.rodHeld, r = c(e, d); if (e.runaway && h) e.rodHeld = true; return r; }), b = wrapCmd(function (c, e, k, v) { if (k === 'rod_release' && e.runaway) return; return c(e, k, v); }); return function () { b(); a(); }; }, runaway);
red('a release in the fall stops the rods', function () { return wrapCmd(function (c, e, k, v) { if (k === 'rod_release') { e.rodHeld = false; e.rodTarget = e.rodSteps; e._scramT = null; return; } return c(e, k, v); }); }, trip);
red('the save keeps the end of travel as the demand', function () { var P = RD.SimulationService.prototype, o = P.saveState; P.saveState = function () { var s = o.apply(this, arguments), n = 0; (function f(x) { if (!x || typeof x !== 'object') return; if (typeof x.rodTarget === 'number' && typeof x.rodSteps === 'number') { x.rodTarget = 627; n++; return; } Object.keys(x).forEach(function (k) { f(x[k]); }); })(s); if (!n) throw new Error('no rodTarget in the save'); return s; }; return function () { P.saveState = o; }; }, saved);
red('the simplified plant is stopped', function () { return wrapStep(function (c, e, d) { var s = e.simplified; e.simplified = false; var r = c(e, d); e.simplified = s; return r; }); }, simple);
red('the speed is read at the press only', function () { return wrapCmd(function (c, e, k, v) { if (k === 'rod_speed' && e.rodHeld) return; return c(e, k, v); }); }, speed);
red('nothing takes the clock down', function () { var o = IL.prototype._slowRods; IL.prototype._slowRods = function () {}; return function () { IL.prototype._slowRods = o; }; }, clock);
red('the slow drop overwrites the watchdog', function () { var o = IL.prototype._slowRods; IL.prototype._slowRods = function (on) { var w = this._watchDrop; this._watchDrop = null; this._slowSt = null; o.call(this, on); if (!this._watchDrop) this._watchDrop = w; }; return function () { IL.prototype._slowRods = o; }; }, function () { return clock('first'); });
red('the page reads `moving` alone', function () { var o = RM; RM = RM.replace(' || g.held', ''); return function () { RM = o; }; }, reader);
console.log('\n  run_rod_hold: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
