/* run_ckl_now.js -- A TICK MEANS IT IS TRUE NOW, AND A WRONG NUMBER IS NOT THE ACTION (play-test of rc36, 2026-12-24). Fast: rows are graded on made-up readings, plus a few plant-minutes of the real plant.
 *   1 every one-sided reading of the nine walkthroughs is in RD.CKL_NOW: true, a number to let go at (on the far side of the row's own), or the reason why it stays;
 *   2 each of them goes off again, or stays, as the table says; noise between the two numbers changes nothing;  3 a tick in an older save stands while it is true and goes when it is not;
 *   4 Shutdown Part 3 step 3 on the plant: BLOCK pressed again puts Continue out;  5 the automatic time warp waits for every number that is typed (all nine);
 *   6 Plot point pressed three times at one rod position leaves the prediction;  7 HX SPLIT 100 % is not 11 %;  8 a Plot point pressed a moment before its turn counts, if the rods have not moved.   Each check is run again on a broken copy and must red. */
var Q = require('./run_ckl_phone_line.js'), RD = globalThis.RD, S = RD.CklShort, IL = RD.InstructorLayer, N = RD.CKL_NOW, pass = 0, fail = 0;
function ck(n, ok, note) { if (ok) pass++; else fail++; console.log((ok ? '  PASS  ' : '  FAIL  ') + n + (note ? '\n        ' + note : '')); }
function P(id) { return RD.MANUAL_PROCEDURES.pwr2.filter(function (p) { return p.id === id; })[0]; }
var IDS = Object.keys(N).filter(function (k) { return k !== 'of'; });
function each(f) { IDS.forEach(function (id) { P(id).steps.forEach(function (st, i) { (st.accs || []).forEach(function (e, k) { f(id, i, st, e, k); }); }); }); }
function red(n, change, back, test) { change(); var b; try { b = test(); } finally { back(); } ck('   red when broken: ' + n, b.length > 0, b[0]); }

function table() { var b = []; each(function (id, i, st, e, k) { var w = N.of(id, i, e); if (w === null) return; var at = id + ' ' + (i + 1) + ' row ' + k + ' ' + (e.p || e.drop.p);
  if (w === undefined) b.push(at + ' is not in RD.CKL_NOW'); else if (typeof w === 'number' && !(/>/.test(e.op) ? w < e.v : w > e.v)) b.push(at + ' lets go at ' + w + ', on the wrong side of ' + e.v); }); return b; }
ck('every one-sided reading of the nine walkthroughs says whether it must stay true', IDS.length === 9 && !table().length, table().join(' | '));
var was = N.pwr_cooldown[1]; red('a reading that nobody decided about', function () { N.pwr_cooldown[1] = {}; }, function () { N.pwr_cooldown[1] = was; }, table);

/* one row alone, on made-up readings */
function rider(e, met0) { var L = Object.create(IL.prototype), h = { accsState: met0 ? [{ streak: 0, met: true, obs: null, graded_by: null, bag: null }] : null, idx: 0 }, val = null, t = 0;
  L._grade = function (sn, p) { return { met: this._predMet ? this._predMet(val, p) : false, value: val, graded_by: 'x' }; }; L._predVoided = function () { return null; };
  var row = Object.assign({}, e); ['cmd', 'overtaken', 'strand', 'mean_s', 'still_s', 'hold_s', 'reach_1m'].forEach(function (k) { delete row[k]; });
  return function (v, n) { val = v; for (var i = 0; i < n; i++) L._gradeAccs(h, { accs: [row] }, { metadata: { sim_time: t += 0.05 } }); return h.accsState[0].met; }; }
function undo() { var b = []; each(function (id, i, st, e, k) { if (!e.p || e.drop) return; var w = N.of(id, i, e); if (w === null || w === undefined) return; var at = id + ' ' + (i + 1) + ' row ' + k + ' ' + e.p, up = /</.test(e.op) ? -1 : 1, far = Math.max(1, Math.abs(e.v)) * 0.5;
  var r = rider(e), good = e.v + up * far, bad = e.v - up * far; if (typeof w === 'number') bad = w - up * far;
  if (!r(good, 6)) return b.push(at + ' never ticks');
  if (typeof w === 'number' && !r((w + e.v) / 2, 12)) b.push(at + ' goes off between its own number and the one it lets go at');
  var on = r(bad, 6); if (typeof w === 'string' ? !on : on) b.push(at + (on ? ' keeps its tick' : ' loses its tick')); }); return b; }
var u = undo(); ck('a check on what the player sets, or on a level, goes off with it; the others stay', !u.length, u.slice(0, 4).join(' | '));
var e3 = P('pwr_cooldown').steps[2].accs[0]; red('BLOCKED stays ticked when it is pressed off', function () { e3.now = false; }, function () { e3.now = true; }, undo);
function old() { var b = [], r = rider(e3, true); if (!r(1, 1)) b.push('a tick from an older save goes out while it is true'); if (r(0, 6)) b.push('a tick from an older save stands though it is not true'); return b; }
ck('a tick in an older save: stands while it is true, goes when it is not', !old().length, old().join(' | '));
red('an older save keeps every tick', function () { e3.now = false; }, function () { e3.now = true; }, old);

/* the plant: from the start, pressure lowered by hand, step 3 */
function blocks() { var v = Q.boot('hot_zero_power'), s, b = [], run = function (n) { for (var i = 0; i < n; i++) s = v.tick() || s; }, C = function (c) { v.handleCommand(c); };
  C({ action: 'start_checklist', procedure_id: 'pwr_cooldown' }); v.running = true; C({ action: 'set_speed', value: 10 }); C({ action: 'set_pressure_setpoint', mpa: 13.1 });
  run(3); v.instructor.checklist.idx = 2; v.instructor.checklist.accsState = null; for (var i = 0; i < 400 && s.instruments.primary_pressure > 13.45; i++) run(1);
  ['lo_press', 'si_trip'].forEach(function (t) { C({ action: 'set_trip_block', trip_id: t, blocked: true }); }); C({ action: 'set_hpi', active: false }); run(8); if (!s.instructor.checklist.awaiting_ack) b.push('Continue never lights');
  C({ action: 'set_trip_block', trip_id: 'lo_press', blocked: false }); run(8); if (s.instructor.checklist.awaiting_ack) b.push('Continue stays lit with PZR PRESS LO-LO let go'); return b; }
ck('Shutdown Part 3 step 3: a second press on BLOCK puts Continue out', !blocks().length, blocks().join(' | '));
red('the tick stands', function () { e3.now = false; }, function () { e3.now = true; }, blocks);

/* 4a: Shutdown Part 3 step 6, Continue not pressed until the pressurizer is full and takes no spray (MEASURED on the whole walkthrough: 14 plant-minutes, flow 0, box still at 50 %). Here the flow gauge is held at 0, which reads the same on the board */
function full() { var v = Q.boot('hot_zero_power'), s, b = [], C = function (c) { v.handleCommand(c); }, run = function (n) { for (var i = 0; i < n; i++) s = v.tick() || s; }, G = function (p) { return v.instructor._grade(s, { p: p, op: '>', v: 0 }).value; };
  C({ action: 'start_checklist', procedure_id: 'pwr_cooldown' }); v.running = true; run(3); v.instructor.checklist.idx = 5; v.instructor.checklist.accsState = null; C({ action: 'set_speed', value: 10 });
  ['lo_press', 'si_trip'].forEach(function (t) { C({ action: 'set_trip_block', trip_id: t, blocked: true }); }); C({ action: 'set_hpi', active: false }); C({ action: 'set_heater', power_pct: 0 }); run(8); C({ action: 'set_spray', open: true, pct: 50 });
  for (var i = 0, lit = 0; i < 4000 && !lit; i++) { run(1); lit = s.instructor.checklist.awaiting_ack; } if (!lit) return ['Continue never lights'];
  C({ action: 'set_instrument_failure', instrument_id: 'pzr_spray_flow', mode: 'stuck', value: 0 }); run(40); full.at = 'flow ' + G('spray_flow_pct').toFixed(0) + ' %, box ' + G('spray_demand_pct').toFixed(0) + ' %';
  if (G('spray_flow_pct') >= 1) b.push('the flow still reads: this check says nothing'); if (!s.instructor.checklist.awaiting_ack) b.push('Continue is dark, ' + full.at); return b; }
var fu = full(); ck('Shutdown Part 3 step 6: Continue stays lit when the full pressurizer takes no more spray', !fu.length, fu.join() || full.at);
var e6 = P('pwr_cooldown').steps[5].accs[1]; red('the check reads the flow', function () { e6.p = 'spray_flow_pct'; }, function () { e6.p = 'spray_demand_pct'; }, full);

/* 4b: A SAVE KEEPS WHAT "LOWERED BY" STARTED FROM (review, 2026-12-24). Hold Power 1, 4 and 5: BORON typed, ticked, saved, loaded. An older save has no start value: its tick stands, and goes when the number is raised. The same way in a Rewind */
function saved(old) { var b = []; [[1, 10], [4, 20], [5, 20]].forEach(function (z) { var st = P('pwr_hold_power').steps[z[0] - 1], k = st.accs.map(function (e) { return !!e.drop; }).indexOf(true), v = Q.boot('hot_full_power'), at = 'Hold Power ' + z[0], s, run = function (x, n) { for (var i = 0; i < n; i++) s = x.tick() || s; };
  var B = function (x) { return Math.round(x.instructor._grade(s, { p: 'boron_target_ppm', op: '>', v: 0 }).value); }, set = function (x, n) { x.handleCommand({ action: 'set_auto_setpoint', channel_id: 'boron_conc', value: n }); run(x, 20); }, met = function (x) { return x.instructor.checklist.accsState[k].met; };
  v.handleCommand({ action: 'start_checklist', procedure_id: 'pwr_hold_power' }); v.running = true; run(v, 2); v.instructor.checklist.idx = z[0] - 1; v.instructor.checklist.accsState = null; v.handleCommand({ action: 'set_speed', value: 10 }); run(v, 20);
  var b0 = B(v), from = v.instructor.checklist.accsState[k].open; set(v, b0 - z[1]); if (!met(v)) return b.push(at + ' never ticks');
  var sv = JSON.parse(JSON.stringify(v.saveState())), c = sv.instructor.checklist; if (old) delete c.accs_open; var w = Q.boot('hot_full_power'); w.loadState(sv); w.running = true; run(w, 20);
  if (!met(w)) b.push(at + ' loses its tick in a save and a load'); if (!old && w.instructor.checklist.accsState[k].open !== from) b.push(at + ' starts from ' + w.instructor.checklist.accsState[k].open + ', not ' + from);
  set(w, b0); if (met(w)) b.push(at + ' keeps its tick with the number back up'); }); return b; }
ck('a save and a load keep the tick of a lowered Boron number, and it still goes when the number is raised', !saved().length, saved().join(' | '));
ck('...and an older save, which has no start value', !saved(true).length, saved(true).join(' | '));
var ld = IL.prototype.loadState;
red('the start value is not in the save, and the tick is judged from the lowered number', function () { IL.prototype.loadState = function (q) { ld.apply(this, arguments); var a = this.checklist && this.checklist.accsState; if (a) a.forEach(function (x) { if (x.open != null) x.open -= 20; }); }; }, function () { IL.prototype.loadState = ld; }, saved);

/* 5: in each step with a number to type, for each row that asks for it: the number not there, a rung above 1x to come */
function warp() { var b = [], n = 0; IDS.forEach(function (id) { P(id).steps.forEach(function (st, i) { st.do.forEach(function (d, j) { if (!/\btype \d/i.test(d.t) || !(d.until || (d.fix && d.when))) return;
  d.rows.forEach(function (r) { var ck2 = { accs: st.accs.map(function (e, k) { return { met: k < r }; }), do_met: st.do.map(function (q, k) { return k !== j; }), when_on: st.do.map(function (q, k) { return !!d.when && k === j; }) }; n++;
    if (!S.typing(st, ck2)) b.push(id + ' ' + (i + 1) + ' runs fast with the wrong number: ' + d.t); if (d.until) { ck2.do_met[j] = true; if (S.typing(st, ck2)) b.push(id + ' ' + (i + 1) + ' holds 1x with the right number: ' + d.t); } }); }); }); }); if (n < 60) b.push('only ' + n + ' cases'); return b; }
ck('the time warp waits until the number on the board is the number asked for', !warp().length, warp().slice(0, 4).join(' | '));
/* THE COUNT OF STARTUP 14 (newcomer, 2026-12-27): its actions have no `until`, so what step 13 had shown done stood on as its own, and "tap twice" was neither counted nor followed by the wait. Tapped on a live plant */
function count14(stale) { var v = Q.boot('hot_zero_power'); v.handleCommand({ action: 'start_checklist', procedure_id: 'pwr_startup' }); v.running = true; v.tick(); var c = v.instructor.checklist; c.idx = 13; c.accsState = null; c.waitOn = null;
  var old = { idx: 12, on: [true, true, false], ever: [true, true, false], from: [] }, s, f = v.instructor._didTick; c.didOn = old; if (stale) v.instructor._didTick = function () { f.call(this); this.checklist.didOn = old; };
  for (var i = 0; i < 80; i++) { s = v.tick() || s; if (i === 5 || i === 8) v.handleCommand({ action: 'rod_nudge', group_id: 'control_rods', steps: 1, speed: 'slow' }); } var w = s.instructor.checklist.do_wait; return w ? w.k + ' ' + w.need : 'none'; }
ck('Startup 14 counts the plant-minute after two taps', count14() === '1 60', count14()); ck('   red when broken: what the step before had done stands on', count14(true) === 'none', count14(true));
var ty = S.typing; red('any number starts it', function () { S.typing = function () { return false; }; }, function () { S.typing = ty; }, warp);
/* every typed number has a reading to compare with, or its own row grades it exactly at 1x */
var loose = []; IDS.forEach(function (id) { P(id).steps.forEach(function (st, i) { st.do.forEach(function (d) { if (/^Type \d/.test(d.t) && !d.until && !d.when && d.rows.some(function (r) { return (+st.accs[r].wait_speed || +st.wait_speed || 1) > 1; })) loose.push(id + ' ' + (i + 1) + ': ' + d.t); }); }); });
ck('no number is typed in a fast step without a reading to compare it with', !loose.length, loose.join(' | '));
var app = require('fs').readFileSync(require('path').join(__dirname, '../ui/app.js'), 'utf8'); ck('the clock asks (cklActionPending, ui/app.js)', /function cklActionPending\(a\) \{[^}]*RD\.CklShort\.typing\(a\.st, a\.ck\) && !\(m && m\.i >= 0 && m\.when && !cklHlWhenMet/.test(app));

function plot() { var C = RD.OneOverMCore, x = [0, 383, 436, 470, 484, 484, 484], y = [1, 0.6855, 0.3537, 0.1465, 0.0581, 0.0583, 0.0579], v = C.predictSteps(x.map(function (q, i) { return { x: q / 627, y: y[i] }; }), 627); return v > 484 && v < 510 ? [] : ['prediction ' + v]; }
ck('Plot point pressed three times at one position: the prediction stays', !plot().length, plot().join());
/* PLOT POINT PRESSED A MOMENT EARLY (gauntlet on 1.12.0-rc1, 2026-12-25): the count is there, STARTUP RATE is +0.03 or less, the 30-second average ticks 14 plant-seconds later. The press used to be lost and Continue stayed dark. Startup Part 2 steps 5 to 7 on made-up readings */
function early(o) { var b = []; [4, 5, 6].forEach(function (i) { var st = P('pwr_startup').steps[i], n = 'Startup Part 2 step ' + (i + 1), L = Object.create(IL.prototype), h = { accsState: null, idx: i }, v = st.accs[0].v, t = 0, rate = o.rate, sr = v - 60, bank = 385;
  function run(k) { for (var j = 0; j < k; j++) { L._lastSnapshot = { metadata: { plant_id: 'pwr2', sim_time: t += 1 }, instruments: { source_range: sr, sr_energized: true, startup_rate: rate }, control_state: { rod_groups: [{ id: 'control_rods', function: 'control', steps: bank, position_pct: bank / 6.27, max_steps: 627 }] }, active_failures: [] }; L._gradeAccs(h, st, L._lastSnapshot); } }
  L._predVoided = L._doMet = function () { return null; }; run(40); L._accsCmdWatch(h, st, { action: 'plot_1m_point' }); if (h.accsState[1].met) b.push(n + ' ticks before its turn'); if (o.back) { t -= 30; run(1); } if (o.move) { bank += 5; run(1); } sr = v + 40; run(60);
  if (!h.accsState[0].met) b.push(n + ': the count never ticks, this check says nothing'); if (h.accsState[1].met !== o.want) b.push(n + (o.want ? ' loses the point' : ' keeps a point it should not')); }); return b; }
[['is kept', { rate: 0.03, want: true }], ['is not kept while the count still climbs', { rate: 0.2, want: false }], ['is not kept when the rods have moved since', { rate: 0.03, move: true, want: false }], ['is not kept when the clock went back', { rate: 0.03, back: true, want: false }]].forEach(function (z) {
  var r = early(z[1]); ck('a Plot point pressed just before its turn ' + z[0], !r.length, r.join(' | ')); });
var cl = { mode: 'free', oneOverM: null, follow: null, checklist: { idx: 4, proc: P('pwr_startup'), accsState: [{ early: null }, { early: { bank: 385, t: 1 } }] } }; IL.prototype.handleCommand.call(Object.assign(Object.create(IL.prototype), cl), { action: 'plot_1m_clear' });
ck('Clear on the 1/M plot forgets it too', cl.checklist.accsState[1].early === null);
var aw = IL.prototype._accsCmdWatch; red('the early press is forgotten', function () { IL.prototype._accsCmdWatch = function (h) { aw.apply(this, arguments); h.accsState.forEach(function (a) { a.early = null; }); }; }, function () { IL.prototype._accsCmdWatch = aw; }, function () { return early({ rate: 0.03, want: true }); });
var hx = P('pwr_cooldown').steps[10].accs[0]; function split() { var b = []; if (rider(hx)(1, 8)) b.push('100 % ticks ' + hx.tick); var r = rider(hx); if (!r(0.11, 8)) b.push('11 % does not tick'); if (!r(0.32, 8)) b.push('a later 32 % loses the tick'); if (r(1, 8)) b.push('a later 100 % keeps the tick'); return b; }
ck('Cooler flow: 11 ticks and stays while it is raised by 3, 100 does not tick', !split().length, split().join(' | '));
red('no upper limit', function () { hx.op = '>='; hx.v = 0.105; }, function () { hx.op = '~'; hx.v = 0.11; }, split);
var L17 = P('pwr_startup').steps[16].accs; ck('Startup Part 2 step 17 asks for Load 10, and Output inside a band', L17.some(function (e) { return e.p === 'load_cmd_mwe' && e.op === '~' && e.v === 10; }) && L17.some(function (e) { return e.p === 'mwe_output' && e.op === '~'; }));
console.log('\n  run_ckl_now: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
