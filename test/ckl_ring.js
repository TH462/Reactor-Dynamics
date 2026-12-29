/* ckl_ring.js -- THE OUTLINE AND THE MARKED LINE (2026-12-26), for run_ckl_short.js. The board's own functions, cut out of ui/app.js, are asked for the ring in every state a short step can be in:
 * each check open, and each of its actions done or not, due or not. A line that orders a control must have the ring on it and on nothing else; a line that waits for something must have no ring before its cue. */
var fs = require('fs'), path = require('path');
function cut(src, n) { var a = src.indexOf('\n  function ' + n + '('), b = src.indexOf('\n  }\n', a); if (a < 0) throw new Error('ui/app.js has no ' + n); return src.slice(a, b + 5); }
/* the ring for a step and a checklist snapshot; `cue()` answers for `hl_when` */
exports.rings = function (RD, cue, src) {
  src = src || fs.readFileSync(path.join(__dirname, '..', 'ui', 'app.js'), 'utf8');
  return new Function('RD', 'CUE', ['cklMarked', 'stepAsksForPress', 'stepControlLabel', 'cklActiveAccsHead', 'cklSubstepHl', 'cklDueLabels', 'stepHlLabels'].map(function (n) { return cut(src, n); }).join('') +
    'function cklBeatRow() { return -1; } function cklHlWhenMet(st, ck, head) { return CUE(st, ck, head); } return function (st, ck) { return stepHlLabels(st, ck) || []; };')(RD, cue);
};
/* the gauges marked for watching, for a step and a snapshot */
exports.watch = function (RD, src) {
  return new Function('RD', ['cklMarked', 'cklActiveAccsHead', 'cklSubstepHl'].map(function (n) { return cut(src, n); }).join('') +
    'function cklBeatRow() { return -1; } function cklHlWhenMet() { return true; } return function (st, ck) { return (cklSubstepHl(st, ck) || st).hl_watch || []; };')(RD);
};
/* the control a line names, by the board's words */
var C = exports.CONTROLS = [[/WITHDRAW under Shutdown/, 'Shutdown Bank — Withdraw'], [/INSERT under Shutdown/, 'Shutdown Bank — Insert'], [/(tap|hold) (CONTROL )?WITHDRAW(?! under Shutdown)/i, 'Withdraw'], [/(tap|hold) INSERT(?! under Shutdown)/i, 'Insert'], [/press SLOW|at SLOW/i, 'Rod Speed — Slow'], [/press MED/i, 'Rod Speed — Normal'], [/press FAST/i, 'Rod Speed — Fast'],
  [/press TRIP BLOCKS|BLOCK on/i, 'Trip Blocks'], [/Plot point/, 'Plot point'], [/1\/M PLOT(?! window)/, '1/M Plot Tool'], [/in Feed by hand/, 'SG Feed Rate'], [/AUTO (?:is (?:not )?lit )?under Main feed/, 'SG Feed AUTO'], [/MAN(?:UAL)? under Main feed/, 'SG Feed MAN'], [/STOP under Auxiliary feed/, 'AFW — Stop'],
  [/AUTO (?:is (?:not )?lit )?under Auxiliary feed/, 'AFW — Auto'], [/LATCH/, 'Turbine — Latch'], [/in Load\b(?! rate)/, 'Load Setpoint'], [/in Load rate|^(?:[A-Z][a-z]+(?: pressure| inventory)? tab: )?Load rate\b.* in it/, 'Load Rate'], [/in Boron target|(?:[Ll]ower|[Rr]aise) Boron target by|[Ll]ower Boron target|Type that reading minus|^Boron target.* in it/, 'Boron Target'], [/AUTO (?:is (?:not )?lit )?under Steam dump|Holds under Steam dump|AUTO turns yellow/, 'Steam Dump — Auto'],
  [/CLOSE (?:is (?:not )?lit )?under Steam dump/, 'Steam Dump — Close'], [/in Dump setting|1020 psi\. Type/, 'Dump Setpoint'], [/in Pressure setting|2235 psi\. Type/, 'Pressure SP'], [/OFF under Heaters/, 'Pressurizer Heater — Off'], [/AUTO (?:is (?:not )?lit )?under Heaters/, 'Pressurizer Heater — Auto'],
  [/MANUAL under Heaters/, 'Pressurizer Heater — Manual'], [/(?:[Pp]ress OFF|OFF is not lit) under Spray/, 'Pressurizer Spray — Off'], [/AUTO (?:is (?:not )?lit )?under Spray/, 'Pressurizer Spray — Auto'], [/MANUAL under Spray|in Spray by hand/, 'Pressurizer Spray — Manual'],
  [/in Cooler flow|^Cooler flow\b.* in it|(?:raise|lower) Cooler flow/i, 'RHR — HX Split'], [/ALIGN/, 'RHR — Align'], [/ON under Reactor coolant pump/, 'RCP — On'], [/OFF under Reactor coolant pump/, 'RCP — Off'], [/under Accumulator/, 'Accumulator valve'], [/OPEN (?:is (?:not )?lit )?under Letdown/, 'Letdown — OPEN'],
  [/AUTO (?:is (?:not )?lit )?under Safety injection/, 'ECCS — Auto'], [/STOP under Safety injection/, 'ECCS — Stop'], [/SCRAM twice|SCRAMMED\. Press|PRESS TO RESET/, 'SCRAM']];
function named(t) { return C.filter(function (c) { return c[0].test(t); }).map(function (c) { return c[1]; }); }
/* a line that waits, and one whose condition is that its own check is still open ("Check AUTO is lit. If not, press it"): that ring may stand at once */
var WAITS = /^(If|When|Wait|Check|Leave|Keep|Raise ΔREF|Watch|Follow|Then|After|A plant|Compare|Read|Do not)/, OPEN = /^Check .*If (not|AUTO or MAN)|^If .*(do(?:es)? not read|is not lit|is not 0|PRESS TO RESET)/;
/* L: [{ p, i, k, s }], the pool of run_ckl_short. Returns [walkthrough-step row, line, ring, what is wrong] for each state; all: the right ones too */
exports.sweep = function (RD, L, src, all) {
  var S = RD.CklShort, on = true, ring = exports.rings(RD, function () { return on; }, src), out = [];
  L.forEach(function (x) { var st = x.s, seen = {}; st.accs.forEach(function (e, row) { if (e.hidden) return; var l = S.live(st, row);
    for (var m = 0; m < 2 << l.length; m++) {   /* the last bit: what is not done now was done earlier in the step, or never (another number was typed) */
      var dm = st.do.map(function () { return false; }), wo = dm.slice(), ok = true;
      l.forEach(function (i, k) { var d = st.do[i], b = !!(m >> k & 1); if (d.when && !d.until) wo[i] = b; else if (d.until) { dm[i] = b; if (d.when) wo[i] = !b; } else if (b) ok = false; }); if (!ok) continue;
      var c = { procedure_id: x.p.id, step_index: x.i, accs: st.accs.map(function (q, j) { return { met: j < row }; }), do_met: dm, do_ever: m >> l.length & 1 ? dm.map(function () { return true; }) : dm, when_on: wo }, now = S.marked(st, c, row), i = now.length && now[0] >= 0 ? now[0] : -1, d = st.do[i], bad = [];
      on = true; var lit = ring(st, c); on = false; var early = ring(st, c); on = true;
      var t = d ? d.t.replace(/^[A-Z][a-z]+(?: pressure| inventory)? tab: (.)/, function (q, c) { return c.toUpperCase(); }) : '', want = named(t), may = named(now.map(function (q) { return st.do[q].t + ' ' + (st.do[q].t_1m || '') + ' ' + (st.do[q].line || ''); }).join(' ')), rule = !!(d && S.isRule(d)), waits = WAITS.test(t) && !rule;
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
  var at = function (t, p, off, ep) { var v = p / psi, hi = v > 15.206; return X.draw({ metadata: { sim_time: t, timeline_epoch: ep || 0 }, instruments: { primary_pressure: v }, true_state: { pressure_mpa: v }, control_state: {} }, st,
    { procedure_id: 'x', step_index: 0, accs: [{ met: true }, { met: false }, { met: false }, { met: false }], do_met: [!off, !off, false, false, false], when_on: [hi, false, false, false, false] }).join(); };
  var o = [at(10, 2220), at(20, 2199), at(21, 2203), at(5, 2203)]; at(20, 2199); X.load(); o.push(at(30, 2203)); at(40, 2199); o.push(at(50, 2215, true), at(60, 2215)); at(70, 2199); o.push(at(90, 2203, false, 1)); return o;
};
