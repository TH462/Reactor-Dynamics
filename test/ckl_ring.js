/* ckl_ring.js -- THE OUTLINE AND THE MARKED LINE (2026-12-26), for run_ckl_short.js. The board's own functions, cut out of ui/app.js, are asked for the ring in every state a short step can be in:
 * each check open, and each of its actions done or not, due or not. A line that orders a control must have the ring on it and on nothing else; a line that waits for something must have no ring before its cue. */
var fs = require('fs'), path = require('path');
function cut(src, n) { var a = src.indexOf('\n  function ' + n + '('), b = src.indexOf('\n  }\n', a); if (a < 0) throw new Error('ui/app.js has no ' + n); return src.slice(a, b + 5); }
/* the ring for a step and a checklist snapshot; `cue()` answers for `hl_when` */
exports.rings = function (RD, cue, src) {
  src = src || fs.readFileSync(path.join(__dirname, '..', 'ui', 'app.js'), 'utf8');
  return new Function('RD', 'CUE', ['cklMarked', 'stepAsksForPress', 'stepControlLabel', 'cklActiveAccsHead', 'cklSubstepHl', 'stepHlLabels'].map(function (n) { return cut(src, n); }).join('') +
    'function cklBeatRow() { return -1; } function cklHlWhenMet(st, ck, head) { return CUE(st, ck, head); } return function (st, ck) { return stepHlLabels(st, ck) || []; };')(RD, cue);
};
/* the control a line names, by the board's words */
var C = exports.CONTROLS = [[/WITHDRAW under SHUTDOWN/, 'Shutdown Bank — Withdraw'], [/INSERT under SHUTDOWN/, 'Shutdown Bank — Insert'], [/(tap|hold) (CONTROL )?WITHDRAW/i, 'Withdraw'], [/(tap|hold) INSERT/i, 'Insert'], [/press SLOW|at SLOW/i, 'Rod Speed — Slow'], [/press MED/i, 'Rod Speed — Normal'], [/press FAST/i, 'Rod Speed — Fast'],
  [/press TRIP BLOCKS|BLOCK on/i, 'Trip Blocks'], [/Plot point/, 'Plot point'], [/1\/M PLOT(?! window)/, '1/M Plot Tool'], [/in (the )?SG FEED/, 'SG Feed Rate'], [/AUTO on the SG FEED|SG FEED card\. (If not|Press AUTO)/, 'SG Feed AUTO'], [/MAN on the SG FEED/, 'SG Feed MAN'], [/STOP on the AUX/, 'AFW — Stop'],
  [/AUTO on the AUX|on the AUX FEED WATER card\. If not/, 'AFW — Auto'], [/LATCH/, 'Turbine — Latch'], [/in LOAD/, 'Load Setpoint'], [/in RATE/, 'Load Rate'], [/BORON box|a BORON number|the BORON target by|Type BORON/, 'Boron Target'], [/AUTO on the STEAM DUMP|STEAM DUMP card\. If not|press its AUTO|AUTO turns yellow/, 'Steam Dump — Auto'],
  [/CLOSE on the STEAM|press CLOSE/, 'Steam Dump — Close'], [/in DUMP SETPOINT|1020 psi\. Type/, 'Dump Setpoint'], [/in SET PZR|2235 psi\. Type/, 'Pressure SP'], [/OFF under HEATER/, 'Pressurizer Heater — Off'], [/AUTO under HEATER|under HEATER\. (If not|Press it)/, 'Pressurizer Heater — Auto'],
  [/MANUAL under HEATER|under HEATER, press Enter, then MANUAL/, 'Pressurizer Heater — Manual'], [/OFF under SPRAY|lit under SPRAY, press/, 'Pressurizer Spray — Off'], [/AUTO under SPRAY|AUTO is not lit under SPRAY/, 'Pressurizer Spray — Auto'], [/MANUAL (\()?under SPRAY|in the SPRAY box, press/, 'Pressurizer Spray — Manual'],
  [/in HX SPLIT|0 %\. Type 0|30 %\. Type|HX SPLIT number/, 'RHR — HX Split'], [/ALIGN on/, 'RHR — Align'], [/ON beside the reactor/, 'RCP — On'], [/Press OFF beside the reactor/, 'RCP — Off'], [/Press the accumulator valve/, 'Accumulator valve'], [/OPEN on the LETDOWN|Press OPEN/, 'Letdown — OPEN'],
  [/ECCS.*If not/, 'ECCS — Auto'], [/STOP on the ECCS/, 'ECCS — Stop'], [/SCRAM twice|PRESS TO RESET|SCRAMMED\. Press/, 'SCRAM']];
function named(t) { return C.filter(function (c) { return c[0].test(t); }).map(function (c) { return c[1]; }); }
/* a line that waits, and one whose condition is that its own check is still open ("Check AUTO is lit. If not, press it"): that ring may stand at once */
var WAITS = /^(If|When|Wait|Check|Leave|Keep|Raise ΔREF|Watch|Follow|Then|A plant|Compare|Read|Do not)/, OPEN = /^Check .*If (not|AUTO or MAN)|^If .*(does not read|is not lit|is not 0|PRESS TO RESET)|315 to 330 psi/;
/* L: [{ p, i, k, s }], the pool of run_ckl_short. Returns [walkthrough-step row, line, ring, what is wrong] for each state; all: the right ones too */
exports.sweep = function (RD, L, src, all) {
  var S = RD.CklShort, on = true, ring = exports.rings(RD, function () { return on; }, src), out = [];
  L.forEach(function (x) { var st = x.s, seen = {}; st.accs.forEach(function (e, row) { if (e.hidden) return; var l = S.live(st, row);
    for (var m = 0; m < 1 << l.length; m++) {
      var dm = st.do.map(function () { return false; }), wo = dm.slice(), ok = true;
      l.forEach(function (i, k) { var d = st.do[i], b = !!(m >> k & 1); if (d.when && !d.until) wo[i] = b; else if (d.until) { dm[i] = b; if (d.when) wo[i] = !b; } else if (b) ok = false; }); if (!ok) continue;
      var c = { procedure_id: x.p.id, step_index: x.i, accs: st.accs.map(function (q, j) { return { met: j < row }; }), do_met: dm, when_on: wo }, now = S.now(st, row, dm, wo, null), i = now.length ? now[0] : -1, d = st.do[i], bad = [];
      on = true; var lit = ring(st, c); on = false; var early = ring(st, c); on = true;
      var t = d ? d.t : '', want = named(t), may = named(now.map(function (q) { return st.do[q].t + ' ' + (st.do[q].t_1m || ''); }).join(' ')), rule = !!(d && S.isRule(d)), waits = WAITS.test(t) && !rule;
      if (d && d.t_1m) want = named(d.t_1m).concat(want).filter(function (q, j, a) { return a.indexOf(q) === j; });
      lit.forEach(function (q) { if (may.indexOf(q) < 0) bad.push('rings ' + q); });
      if (!waits || d.hl_when) want.forEach(function (q) { if (lit.indexOf(q) < 0) bad.push('does not ring ' + q); });
      if (waits && !OPEN.test(t) && early.length) bad.push('rings ' + early.join() + ' before its cue');
      var key = i + lit + early + bad; if (seen[key]) continue; seen[key] = 1;
      if (all || bad.length) out.push([x.k + ' row ' + row, t || '(nothing marked)', lit.join(', ') || 'none', String(lit) === String(early) ? '' : 'after the cue', bad.join('; ')]);
    } }); });
  return out;
};
/* A CUE DOES NOT OUTLIVE ITS MOMENT: Pressure Control 2 on made-up readings. [before 2200 psi, at it, after it, Rewind to before it, after an earlier save was loaded, OFF too early and MANUAL again]: is OFF ringed */
exports.cue = function (RD, st, src) {
  src = src || fs.readFileSync(path.join(__dirname, '..', 'ui', 'app.js'), 'utf8'); var IL = RD.InstructorLayer, psi = 145.038;
  var X = new Function('RD', "var cklSnap = null, cklWhenLatch = Object.create(null), cklWhenAt = ''; function cklBeatRow() { return -1; }" + ['cklMarked', 'stepAsksForPress', 'stepControlLabel', 'cklActiveAccsHead', 'cklSubstepHl', 'stepHlLabels', 'cklCue', 'cklHlWhenMet', 'cklCueClock', 'cklHlWhenKey'].map(function (n) { return cut(src, n); }).join('') +
    'return { draw: function (s, st, ck) { cklCueClock(s); cklSnap = s; cklHlWhenKey({ steps: [st] }, ck); return stepHlLabels(st, ck) || []; }, load: function () { cklCueClock(null); } };')(RD);
  var at = function (t, p, off) { var v = p / psi, hi = v > 15.206; return X.draw({ metadata: { sim_time: t }, instruments: { primary_pressure: v }, true_state: { pressure_mpa: v }, control_state: {} }, st,
    { procedure_id: 'x', step_index: 0, accs: [{ met: true }, { met: false }, { met: false }, { met: false }], do_met: [!off, !off, false, false, false], when_on: [hi, false, false, false, false] }).join(); };
  var o = [at(10, 2220), at(20, 2199), at(21, 2203), at(5, 2203)]; at(20, 2199); X.load(); o.push(at(30, 2203)); at(40, 2199); o.push(at(50, 2215, true), at(60, 2215)); return o;
};
