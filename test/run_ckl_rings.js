/*
 * run_ckl_rings.js: the ring stands on the control the marked line names, and not before its cue (critic, 2026-12-26: Startup 11 and Hold Full Power 4 said "tap WITHDRAW" with INSERT ringed; Startup 13 ringed the feed
 * box before its 1.5 %). Every step of every short walkthrough, every row, every action in turn, every rule and every needed `fix`, with the card's own functions (RD.CklShort.now / .ring). Static: no plant is stepped.
 * Each check also runs with its defect put back (INJECTED). Run: node test/run_ckl_rings.js [list]
 */
'use strict';
var path = require('path'), ROOT = process.env.TREE || path.join(__dirname, '..'); require(path.join(ROOT, 'ui/manual_procedures.js'));
var RD = globalThis.RD, S = RD.CklShort, POOL = RD.MANUAL_PROCEDURES.pwr2, pass = 0, fail = 0;
function ck(n, ok, d) { ok ? pass++ : fail++; console.log((ok ? 'PASS' : 'FAIL') + '  ' + n + (ok || d == null ? '' : '\n      ' + [].concat(d).slice(0, 60).join('\n      '))); }
/* the controls a sentence asks the player to work, by the board's names (HIGHLIGHT labels) */
var UNDER = { Heaters: 'Pressurizer Heater', Spray: 'Pressurizer Spray', 'Main feed': 'SG Feed', 'Auxiliary feed': 'AFW', 'Steam dump': 'Steam Dump', 'Safety injection': 'ECCS', 'Reactor coolant pump': 'RCP', Letdown: 'Letdown' };
var WORD = { AUTO: 'Auto', OFF: 'Off', ON: 'On', MANUAL: 'Manual', STOP: 'Stop', CLOSE: 'Close', OPEN: 'OPEN' };
var BOX = { 'Load rate': 'Load Rate', Load: 'Load Setpoint', 'Boron target': 'Boron Target', 'Feed by hand': 'SG Feed Rate', 'Pressure setting': 'Pressure SP', 'Dump setting': 'Dump Setpoint', 'Cooler flow': 'RHR — HX Split' };
function named(t) {
  var o = [], add = function (x) { if (o.indexOf(x) < 0) o.push(x); }, m, sd = /WITHDRAW under Shutdown|INSERT under Shutdown/.test(t);
  if (/\b(tap|hold|Hold|Tap|press|Press)\b[^.]*\bWITHDRAW\b/.test(t)) add(sd ? 'Shutdown Bank — Withdraw' : 'Withdraw'); if (/\b(tap|hold|Tap|Hold|press|Press)\b[^.]*\bINSERT\b/.test(t)) add(sd ? 'Shutdown Bank — Insert' : 'Insert');
  [['FAST', 'Fast'], ['MED', 'Normal'], ['SLOW', 'Slow']].forEach(function (q) { if (new RegExp('\\b(press|Press|at) ' + q[0] + '\\b').test(t)) add('Rod Speed — ' + q[1]); });
  Object.keys(UNDER).forEach(function (c) { var re = new RegExp('\\b(AUTO|OFF|ON|MANUAL|MAN|STOP|CLOSE|OPEN)\\b(?: is (?:not )?lit)? under ' + c, 'g'); while ((m = re.exec(t))) { if (/press/i.test(t)) add(c === 'Main feed' ? 'SG Feed ' + m[1] : UNDER[c] + ' — ' + WORD[m[1]]); } });
  if (/Holds under Steam dump/.test(t) || /Steam dump reads ARMED|AUTO under Steam dump turns/.test(t)) add('Steam Dump — Auto');
  Object.keys(BOX).forEach(function (b) { if (new RegExp('\\b(?:in|lower|Lower) ' + b + '\\b(?! rate)').test(t) || (/ in it\b|Type that/.test(t) && new RegExp('^(?:[A-Z][a-z]+ tab: )?' + b + '\\b(?! rate)').test(t))) add(BOX[b]); });
  if (/then press MANUAL\./.test(t)) add('Pressurizer Spray — Manual'); if (/LATCH/.test(t)) add('Turbine — Latch'); if (/SCRAM/.test(t)) add('SCRAM'); if (/TRIP BLOCKS|press BLOCK|Press BLOCK/.test(t)) add('Trip Blocks'); if (/1\/M PLOT/.test(t)) { add('1/M Plot Tool'); add('Plot point'); } if (/Plot point/.test(t)) add('Plot point');
  if (/UNLOAD/.test(t)) add('Turbine — Unload'); if (/under Accumulator/.test(t)) add('Accumulator valve'); if (/ALIGN/.test(t)) add('RHR — Align'); return o;
}
var WAITS = /^(?:[A-Z][a-z]+ tab: )?(Wait|Check|Watch|Leave|Read|Compare|Do not|Then wait|Follow)\b/, CUE = /^(When|Wait for)\b.*(, |then )(press|type)/;
/* every state the card can be in: row r next, the first k of its once-only actions done, no rule, or one rule or `fix` lit */
function states(st) {
  var o = []; st.accs.forEach(function (e, r) {
    if (e.hidden) return; var accs = st.accs.map(function (x, i) { return { met: i < r }; }), live = S.live(st, r), once = live.filter(function (i) { return st.do[i].until && !st.do[i].fix; });
    for (var k = 0; k <= once.length; k++) {
      var met = st.do.map(function (d, i) { return !!d.until && (d.fix || live.indexOf(i) < 0 || once.indexOf(i) < k && once.indexOf(i) >= 0); });
      [null].concat(live.filter(function (i) { return st.do[i].when || st.do[i].fix; })).forEach(function (w) {
        var m = met.slice(), on = st.do.map(function (d, i) { return i === w; }); if (w != null && st.do[w].fix) m[w] = false;
        o.push({ r: r, w: w, ck: { accs: accs, do_met: m, when_on: on, do_wait: null, do_tap: null } });
      });
    } }); return o;
}
function look(pool, ringOf) {
  var bad = [], seen = {}, n = 0;
  pool.forEach(function (p) { p.steps.forEach(function (st, i) {
    if (!S.is(st) || !st.accs) return;
    states(st).forEach(function (q) {
      var now = S.now(st, q.r, q.ck.do_met, q.ck.when_on, null), a = now.length ? st.do[now[0]] : null, t = a ? a.t : 'Wait for this check', row = st.accs[q.r];
      var cueRow = false, R = ringOf(st, q.ck, function () { return true; }), L = R ? R.hl : row.hl === undefined && row.hl_watch === undefined ? st.hl || [] : (cueRow = !!row.hl_when, row.hl || []);
      var key = p.id + ' ' + (i + 1) + ' "' + t.slice(0, 74) + '"', k2 = key + L; if (seen[k2]) return; seen[k2] = 1; n++;
      var N = named(t), M = [].concat.apply([], now.map(function (x) { return named(st.do[x].t); })), say = function (w) { bad.push(key + ' ' + w + ': rings [' + L.join(', ') + ']'); };
      if (!a && row.keep) return;   // "Still needed: Load rate 2 MW/min": the row's own key
      if (/^Wait/.test(t) && !named(t.split('. ')[0]).length) N = [];   // "If it settles lower, tap WITHDRAW": not yet
      if (!N.length || /^(?:[A-Z][a-z]+ tab: )?(Leave|Do not|Check TRIP)/.test(t)) { if (L.length && (WAITS.test(t) || !a)) say('rings while the line asks for no press'); return; }
      if (!L.length) { if (!/^(?:[A-Z][a-z]+ tab: )?(Check|Follow|If)/.test(t) || q.w != null) say('names [' + N.join(', ') + '], rings nothing'); return; }
      if (!L.some(function (l) { return N.indexOf(l) >= 0; })) say('is on another control than [' + N.join(', ') + ']');
      var x = L.filter(function (l) { return (q.w != null || a.until ? N : M).indexOf(l) < 0; }); if (x.length) say('also rings what no lit line names (' + x.join(', ') + ')');
      if (CUE.test(t) && !(R ? a.hl_when : cueRow)) say('rings before its cue');
    }); }); });
  return { bad: bad, n: n };
}
var r = look(POOL, S.ring); if (process.argv[2] === 'list') { console.log(r.bad.join('\n')); console.log(r.n, r.bad.length); process.exit(0); }
ck('every ring stands on the control its line names, and not before its cue (' + r.n + ' lines)', r.n > 200 && !r.bad.length, r.bad);
var has = function (b, re) { return b.some(function (x) { return re.test(x); }); };
/* INJECTED: the defects of 2026-12-26 put back, one at a time */
r = look(POOL, function () { return null; });
ck('INJECTED no ring of its own for the marked action (the row\'s list always): Startup 11 and Hold Full Power 4 are on the other key again', has(r.bad, /pwr_startup 11 "If Startup rate reads below.*another control/) && has(r.bad, /pwr_hold_power 4 "If Coolant temp reads below.*another control/), r.bad.length + ' lines');
function without(id, step, re, f) { var d = POOL.filter(function (p) { return p.id === id; })[0].steps[step - 1].do.filter(function (d) { return re.test(d.t); })[0], w = d.hl, c = d.hl_when; f(d); var b = look(POOL, S.ring).bad; d.hl = w; if (c) d.hl_when = c; else delete d.hl_when; return b; }
r = without('pwr_startup', 13, /1\.5 % or more/, function (d) { delete d.hl_when; }); ck('INJECTED Startup 13 without its cue: the feed box is ringed before 1.5 %', r.length === 1 && has(r, /pwr_startup 13 .*before its cue/), r);
r = without('pwr_pressure_control', 2, /press OFF under Spray/, function (d) { delete d.hl_when; }); ck('INJECTED Pressure Control 2 without its cue: OFF is ringed before 2200 psi', has(r, /pwr_pressure_control 2 .*before its cue/), r);
r = without('pwr_startup', 11, /tap WITHDRAW once/, function (d) { d.hl = ['Insert']; }); ck('INJECTED one rule on the wrong key', has(r, /pwr_startup 11 .*another control/), r);
/* the set of taps, and a count that runs */
var st = POOL.filter(function (p) { return p.id === 'pwr_startup'; })[0].steps[10], C = { accs: [{ met: true }, {}, {}], do_met: [false, true], when_on: [false, false, false, false, true] }, yes = function () { return true; };
var q = S.ring(st, C, yes); ck('Startup 11, rate below -0.02: WITHDRAW alone', q && q.hl.join() === 'Withdraw', q);
C.do_tap = { i: 4, n: 3, done: 1, dir: 1 }; q = S.ring(st, C, yes); ck('a set of taps under way rings its own direction', q && q.hl.join() === 'Withdraw', q);
C.do_tap = null; C.when_on = []; q = S.ring(st, C, yes); ck('no rule applies: nothing is ringed', q && !q.hl.length, q);
/* THE LIVE FUNCTION: ui/app.js's own cklSubstepHl, not only RD.CklShort.ring it should ask (critic, 2026-12-26: with its line deleted everything here stayed green) */
var AP = require('fs').readFileSync(path.join(ROOT, 'ui/app.js'), 'utf8'), LIVE = AP.slice(AP.indexOf('  function cklSubstepHl('), AP.indexOf('  /* Graded the way the ROW would be')), LINE = '    if (act) return { head: act.head,';
function live(src, w) { var f = new Function('RD', 'cklBeatRow', 'cklActiveAccsHead', 'cklCue', 'cklHlWhenMet', src + '\nreturn cklSubstepHl;')(RD, function () { return -1; }, function (st, ck) { return S.nextRow(st, ck.accs); }, yes, yes), r = f(st, { accs: [{ met: true }, {}, {}], do_met: [false, true], when_on: [false, false, false, w === 3, w === 4] }); return r.hl.join(); }
ck('live, Startup 11: the rule to withdraw rings WITHDRAW, the rule to insert rings INSERT, no rule rings nothing', live(LIVE, 4) === 'Withdraw' && live(LIVE, 3) === 'Insert' && live(LIVE, null) === '', [live(LIVE, 4), live(LIVE, 3), live(LIVE, null)]);
ck('INJECTED the line that uses the ring deleted from ui/app.js: WITHDRAW is not what is ringed', LIVE.split(LINE).length === 2 && live(LIVE.replace(LINE, '    if (0) return { head: act.head,'), 4) !== 'Withdraw', live(LIVE.replace(LINE, '    if (0) return { head: act.head,'), 4));
/* THE CUE AND THE PLANT'S OWN TIME: ui/app.js's own lines, run alone. Pressure Control 2, OFF from 2200 psi (15.17 MPa) on: `play` gives the plant one reading after another */
require(path.join(ROOT, 'engines/load_mode.js')); require(path.join(ROOT, 'layers/instructor_layer.js'));
var APP = require('fs').readFileSync(path.join(ROOT, 'ui/app.js'), 'utf8'), A0 = APP.indexOf('  var cklSnap = null;'), A1 = APP.indexOf('  function cklHlWhenKey(');
ck('ui/app.js still holds the cue between those two lines, and the card gives it every snapshot', A0 > 0 && A1 > A0 && /cklSnap = s; cklWhenTime\(s\);/.test(APP));
function play(src, list) { var f = new Function('RD', src + '\nreturn function (s, ck, i, w) { cklSnap = s; cklWhenTime(s); return cklCue(ck, i, w); };')(RD); return list.map(function (x) { return f({ metadata: { sim_time: x[0], timeline_epoch: x[1] }, instruments: { primary_pressure: x[2] / 145.0377, pressurizer_pressure: x[2] / 145.0377 }, true_state: { pressure_mpa: x[2] / 145.0377 }, control_state: {} }, { procedure_id: 'pwr_pressure_control', step_index: 1 }, 1, { p: 'pressure_mpa', op: '<', v: 15.172 }) ? 'on' : 'off'; }).join(' '); }
var LAMP = new Function('RD', APP.slice(A0, A1) + '\nreturn function (on) { cklSnap = { metadata: {}, control_state: { steam_dump_off_normal: on } }; return cklCue({ procedure_id: "x", step_index: 14 }, 3, { lamp: "steam_dump_off_normal" }); };')(RD); ck('Startup 15 and Lower Power 5: AUTO under Steam dump is ringed only while it is yellow', LAMP(false) === false && LAMP(true) === true && LAMP(false) === false && ['pwr_startup', 'pwr_lower_power'].every(function (id) { return POOL.filter(function (p) { return p.id === id; })[0].steps.some(function (s) { return S.is(s) && s.do.some(function (d) { return /turns yellow/.test(d.t) && d.hl_when && d.hl_when.lamp; }); }); }));
var CUE_SRC = APP.slice(A0, A1), REW = [[100, 1, 2226], [160, 1, 2198], [165, 1, 2203], [101, 1, 2226]], LOAD = [[100, 1, 2226], [160, 1, 2198], [200, 2, 2226]], NOTIME = CUE_SRC.replace(/if \(cklWhenAt && [^\n]*\n/, '\n');
ck('OFF comes at 2198 psi, stays at 2203, and is dark again after Rewind step', play(CUE_SRC, REW) === 'off on on off', play(CUE_SRC, REW)); ck('...and after a save is loaded, also one from later on', play(CUE_SRC, LOAD) === 'off on off', play(CUE_SRC, LOAD));
ck('INJECTED the cue remembered over the jump: OFF ringed at 2226 psi', NOTIME !== CUE_SRC && play(NOTIME, REW) === 'off on on on' && play(NOTIME, LOAD) === 'off on on', play(NOTIME, REW));
console.log('\n  run_ckl_rings: ' + pass + ' passed, ' + fail + ' failed  (' + (pass + fail) + ' checks)\n'); process.exit(fail ? 1 : 0);
