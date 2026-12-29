/* run_ckl_put_right.js: the public build has no Instructor rules, so the card alone has to lead back from a wrong press (gauntlet of 1.12.0-rc7, 2026-12-28). Full stack, no browser.
 *   1 THE SHUTDOWN RODS (RD.CKL_SD). One tap on INSERT under SHUTDOWN in Startup Part 3 step 4 sent them in on their own; the card asked for WITHDRAW and boron, and the reactor tripped 33 plant-minutes later. The player here
 *     reads only the closed line and does it 1 or 10 plant-minutes after the tap: no trip, no other line before it, Continue dark, the clock down to 10x once, until they are back out; and the walkthrough is finished.
 *   2 The word beside the Continuous action is "Out of range" whenever the reading is.
 *   3 Load typed 15 plant-minutes late in step 4: the card alone leads on. "The plant lowered Load" is said only when the plant did.
 * Every check has its defect put back. node test/run_ckl_put_right.js */
var PL = require('./run_ckl_phone_line.js'), RD = globalThis.RD, S = RD.CklShort, IP = RD.InstructorLayer.prototype, pass = 0, fail = 0, P = function (id) { return RD.MANUAL_PROCEDURES.pwr2.filter(function (p) { return p.id === id; })[0]; };
function ck(n, ok, d) { if (ok) pass++; else fail++; console.log((ok ? '  PASS  ' : '  FAIL  ') + n + (d == null ? '' : '\n        ' + (typeof d === 'string' ? d : JSON.stringify(d)))); }
var sdRods = function (s) { return s.control_state.rod_groups.filter(function (g) { return g.id === 'shutdown_rods'; })[0]; }, dref = function (s) { var v = s.instruments.tavg_tref_dev; return (v && typeof v === 'object' ? v.value : v) * 1.8; };

/* one tap on shutdown INSERT in `step`: at its start, `mid` plant-minutes in, or 3 s after Continue has lit ('end'); WITHDRAW `react` plant-minutes later, if the line asks for it */
function tapped(leg, ic, step, at, react) {
  var v = PL.boot(ic), real = v.handleCommand, now = 0, stepT = null, litT = null, tapT = null, obey = null, o = { low: 627, lit: 0, left: 0, fast: 0, other: [], lines: [] };
  var tap = function () { tapT = now; real.call(v, { action: 'rod_start', group_id: 'shutdown_rods', direction: -1 }); };
  v.handleCommand = function (c) {
    if (c.action === 'rod_nudge' && c.group_id === 'shutdown_rods' && tapT != null) { if (now - tapT < react * 60 || obey != null) return; obey = now; return real.call(v, { action: 'rod_start', group_id: 'shutdown_rods', direction: 1 }); }
    if (c.action === 'checklist_check' && at === 'end' && tapT == null && c.index === step - 1) { if (litT == null) litT = now; if (now - litT >= 3) tap(); return; }
    return real.call(v, c); };
  var r = PL.play(v, leg, { react_s: 3, max_min: 150, watch: function (s, out, i) {
    now = s.metadata.sim_time; var c = s.instructor.checklist, st = P(leg).steps[i], g = sdRods(s);
    if (i === step - 1 && tapT == null) { if (stepT == null) stepT = now; if (at === 'start' && now - stepT > 2 || typeof at === 'number' && now - stepT > at * 60) tap(); return; }
    if (tapT == null) return; o.low = Math.min(o.low, g.steps); if (now <= tapT + 1) return;
    if (g.moving || g.steps < 626.5) { var l = S.lineAct(st, S.nextRow(st, c.accs), c), k = /^Reactor tab: Shutdown rods are (going in|not all|going back)/.exec(l); if (c.awaiting_ack || c.acc_met) o.lit++; if (i !== step - 1) o.left++; if (now > tapT + 70 && s.metadata.time_acceleration > 10) o.fast++;
      if (k) { if (o.lines.indexOf(k[1]) < 0) o.lines.push(k[1]); } else if (o.other.indexOf(l) < 0) o.other.push(l); }
    else if (obey != null && o.back == null) o.back = Math.round((now - tapT) / 6) / 10; } });
  o.end = r.end; o.min = r.min; o.circle = r.circ.bad || null; o.good = r.end === 'complete' && !r.unknown.length && !r.circ.bad && tapT != null && o.back != null && !o.lit && !o.left && !o.fast && !o.other.length && o.lines.join() === 'going in,going back'; return o;
}
/* where the lines are: from the step the rods have to be out in, last in `do`, for every row, and nowhere else */
var WHERE = { pwr_heatup: [3, 14], pwr_startup: [1, 17], pwr_raise_power: [1, 5], pwr_hold_power: [1, 5], pwr_grid_day: [1, 7], pwr_pressure_control: [1, 6], pwr_sg_level: [1, 6], pwr_lower_power: [1, 5] };
function where() { var b = []; RD.MANUAL_PROCEDURES.pwr2.forEach(function (p) { p.steps.forEach(function (st, i) { var w = WHERE[p.id], want = w && i + 1 >= w[0] && i + 1 <= w[1] ? 3 : 0, sd = (st.do || []).filter(function (d) { return d.sd; });
  if (sd.length !== want || sd.some(function (d) { return d.rows.length !== st.accs.length; }) || (want && !st.do.slice(-3).every(function (d) { return d.sd; }))) b.push(p.id + '-' + (i + 1)); }); }); return b; }
var w = where(); ck('the shutdown rods have their lines in every step that needs them out, and in no other', !w.length, w);
var cut = P('pwr_sg_level').steps[2], keep = cut.do; cut.do = keep.slice(0, -1); w = where(); cut.do = keep; ck('   red when broken: one step without its last line', w.join() === 'pwr_sg_level-3', w);

[['start', 1], [4, 1], ['end', 1], ['start', 10]].forEach(function (q) { var r = tapped('pwr_raise_power', 'low_power', 4, q[0], q[1]); ck('Startup Part 3 step 4, INSERT under SHUTDOWN tapped ' + (q[0] === 'end' ? 'with Continue lit' : q[0] === 'start' ? 'at the start' : q[0] + ' plant-minutes in') + ', WITHDRAW ' + q[1] + ' plant-minute(s) later: finished, no trip', r.good, r); });
var r = tapped('pwr_pressure_control', 'hot_full_power', 3, 1, 1); ck('Pressure Control step 3, the same (no Continuous action there, so the clock is held by this line alone)', r.good, r);
var on = IP._sdOn; IP._sdOn = function () { return false; }; r = tapped('pwr_raise_power', 'low_power', 4, 'end', 1); IP._sdOn = on; ck('   red when broken: Continue does not ask after the shutdown rods, and the player goes on to step 5 with them on their way in', r.left > 0, r);
var sdn = S.sdNow; S.sdNow = function () { return -1; }; r = tapped('pwr_raise_power', 'low_power', 4, 'start', 10); S.sdNow = sdn; ck('   red when broken: the line does not go first', !r.good && r.other.length > 0, r);

/* Startup Part 1: from its step 3 on, with the Instructor's limit, 614; on their way out above it nothing is asked for. A scram is no such case */
function heat(what) { var v = PL.boot('cold_shutdown'), s; v.handleCommand({ action: 'start_checklist', procedure_id: 'pwr_heatup' }); v.running = true; v.tick(); v.instructor.checklist.idx = 4; v.instructor.checklist.accsState = null;
  v.handleCommand({ action: 'set_speed', value: 10 }); v.handleCommand({ action: 'reset_rps' }); v.handleCommand({ action: 'rod_nudge', group_id: 'shutdown_rods', steps: 627, speed: 'fast' }); var seen = {}, t = 0, say = function () { var c = s.instructor.checklist, st = P('pwr_heatup').steps[4], i = S.sd(st, c.when_on), g = sdRods(s); seen[(g.steps >= 614.5 ? 'over' : 'under') + (g.moving ? g.direction > 0 ? ' out' : ' in' : ' still')] = i < 0 ? '-' : st.do[i].sd + (st.do[i].when[0].v === 2 ? ' short' : ''); };
  var run = function (n) { while (n--) { s = v.tick() || s; say(); } }; run(700); if (sdRods(s).steps !== 627) return 'the rods stand at ' + sdRods(s).steps; v.handleCommand({ action: 'rod_start', group_id: 'shutdown_rods', direction: -1, speed: 'fast' }); run(30); v.handleCommand({ action: 'rod_stop', group_id: 'shutdown_rods' }); run(5);
  if (what === 'scram') { v.handleCommand({ action: 'scram' }); run(50); seen = {}; run(20); } return Object.keys(seen).sort().map(function (k) { return k + ': ' + seen[k]; }).join(', '); }
var h = heat(); ck('Startup Part 1 step 5: going in is said at once, short of 614 too, and the last steps on the way out are not', h === 'over in: in, over out: -, over still: -, under in: in, under out: out, under still: in short', h);
h = heat('scram'); ck('...and after a scram nothing is said of the shutdown rods', h === 'under still: -', h);

/* 2 and 3: Boron 860 typed 20 plant-minutes late in step 3, so that the boron is still falling, and Load `min` late in step 4 (the gauntlet's ride: ΔREF +12) */
function late(min, back, watch) { var v = PL.boot('low_power'), real = v.handleCommand, now = 0, at = null, b0 = null, o = { top: -99, green: 0, out: 0, power: 0 }, sent = false;
  v.handleCommand = function (c) { if (c.value === 860) { if (b0 == null) b0 = now; if (now - b0 < 1200) return; }
    if (c.action === 'set_load_target' && c.mwe === 100 && !o.typed) { if (at == null) at = now; if (now - at < min * 60) return; o.typed = now; } return real.call(v, c); };
  var r = PL.play(v, 'pwr_raise_power', { react_s: 3, max_min: 200, watch: function (s, out, i) { now = s.metadata.sim_time; if (watch) watch(s, i, v, real); var c = s.instructor.checklist, st = P('pwr_raise_power').steps[i], D = dref(s); if (i === 3) { o.power = Math.max(o.power, s.instruments.power_range && s.instruments.power_range.value || s.instruments.power_range || 0);
    if (!o.typed) { o.top = Math.max(o.top, D); if (D > 8 && !c.awaiting_ack) { var q = S.standState(st, c); o[S.standWord(st, c, q) === 'Out of range' ? 'out' : 'green']++; var l = S.lineAct(st, S.nextRow(st, c.accs), c); if (at != null && !/in Load/.test(l)) o.line = l; } } } } });
  o.end = r.end; o.min = r.min; o.bank = r.bank; o.ins = r.ins || 0; o.top = +o.top.toFixed(1); o.unknown = r.unknown; return o; }
var L = late(15); ck('Load 100 typed 15 plant-minutes late in step 4: the line asks for the Load all the while, and the walkthrough is finished with no trip', L.end === 'complete' && !L.line && !L.unknown.length && L.top > 8, L);
ck('...and the word beside the Continuous action is "Out of range" over +8.0, but for the seconds the reading takes to cross it (the word waits 2 s, WHEN_HOLD_S)', L.out > 1000 && L.green <= 20, L);
var sn = IP._standNow; IP._standNow = function (st, s, w2, t) { sn.call(this, st, s, w2, t); if (w2.stand && w2.stand.s === 'out' && !w2.out) w2.stand = { s: 'in' }; }; L = late(15); IP._standNow = sn; ck('   red when broken: the upper limit has no word before Load is typed', L.green > 1000, L);

/* the player puts Load back from 100 to 90 in step 4, with ΔREF over +7 made by hand; then the same cut by the plant */
function cutBy(who, broken) { var v = PL.boot('low_power'), il = v.instructor, s; v.handleCommand({ action: 'start_checklist', procedure_id: 'pwr_raise_power' }); v.running = true; v.tick(); il.checklist.idx = 3; il.checklist.accsState = null; var run = function (n) { while (n--) s = v.tick() || s; };
  v.handleCommand({ action: 'rod_speed', speed: 'slow' }); v.handleCommand({ action: 'set_load_rate', mwe_per_min: 1 }); run(5); v.handleCommand({ action: 'set_load_target', mwe: 100 }); run(20);
  if (who === 'player') v.handleCommand({ action: 'set_load_target', mwe: 90 }); else { v.handleCommand({ action: 'set_load_target', mwe: 90 }); il.checklist.loadSaid = 100; }   // the plant's own cut: the box goes down and nobody typed
  if (who === 'loaded') { var sv = JSON.parse(JSON.stringify(v.saveState())); v.loadState(sv); v.running = true; }
  var rp = IP._snapSeen, g0 = s.instruments; run(3); var st = P('pwr_raise_power').steps[3], c, d = il._shortWhenRead; void rp; void g0;
  /* the reading itself is put at +12 °F */
  var tick = v.tick; for (var k = 0; k < 60; k++) { s = tick.call(v) || s; } il._lastSnapshot = JSON.parse(JSON.stringify(s)); var q = il._lastSnapshot, put = function (o2) { if (o2 && 'tavg_tref_dev' in o2) { if (o2.tavg_tref_dev && typeof o2.tavg_tref_dev === 'object') o2.tavg_tref_dev.value = 6.67; else o2.tavg_tref_dev = 6.67; } }; put(q.instruments); if (q.true_state && 'tavg_tref_dev_c' in q.true_state) q.true_state.tavg_tref_dev_c = 6.67;
  if (broken) il._loadLowered = function () { return false; }; for (k = 0; k < 80; k++) { q.metadata.sim_time += 1; c = d.call(il); } return st.do.filter(function (x, i) { return c[i]; }).map(function (x) { return /plant lowered/.test(x.t) ? 'plant' : /INSERT/.test(x.t) ? 'INSERT' : x.t.slice(0, 30); }).join(); }
var a = cutBy('player'), b = cutBy('plant'); ck('Load put back from 100 to 90 by the player: the number is asked for, not "The plant lowered Load"; cut by the plant, that line', a === '' && /^plant/.test(b), [a, b]);
a = cutBy('player', true); ck('   red when broken: nobody asks who lowered it', /plant/.test(a), a);
console.log('\n  run_ckl_put_right: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
