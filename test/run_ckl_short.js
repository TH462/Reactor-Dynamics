/* run_ckl_short.js — the short form of a walkthrough step (`do`, RD.CklShort; owner, 2026-12-24). Static: reads the pool, no plant.
 *   1 the face (goal, actions, alarm line) is within the word limit;  2 every graded row belongs to an action and has a tick, and carries no `ask`;
 *   3 the numbers on the face and in the ticks are the numbers the grading uses;  4 no order and no limit is only behind More.
 * How 4 is tested: every sentence behind More that gives an order (Type, Tap, Press, Set, Leave ...) or that has a limit word (trip, never, avoid, must,
 * stop, turn, reduce, hold, faster than, more than, under, above, below ...) with a number or a name in capitals is reported, whatever the face says. The ones the
 * player does not need are listed whole in KNOWN, by step, each with the reason and the words the face must hold for the reason to be true.
 *   5 every reading a step names is one the layer can read (a live plant);  6 an action that covers a kept limit names its control, and the one line says the limit;
 *   7 the taps on the face are the taps the walkthrough route was measured with.   Each check is run again on a broken copy and must red. */
var path = require('path'), ROOT = path.join(__dirname, '..');
require('../engines/load_mode.js'); require('./load_pwr2.js');
['layers/control/control_kernel.js', 'layers/instructor_layer.js', 'layers/simulation_service.js', 'ui/manual_procedures.js'].forEach(function (f) { require(path.join(ROOT, f)); });
var RD = globalThis.RD, S = RD.CklShort, LIMIT = 70, FIX_LIMIT = 15, pass = 0, fail = 0;
/* steps over the limit, each with the reason it cannot be shorter */
var OVER = { 'pwr_lower_power-5': 78 };   // four actions with nine numbers and limits the player must keep to
/* the sentences behind More that hold an order or a limit the player does not need: { step: [[the sentence, why it may stay there, what the face must say]] } */
var KNOWN = {
  'pwr_lower_power-2': [
    ['INSERT is in the CONTROL column.', 'where a button is; the face says it too', '(CONTROL column)'],
    ['The inserts keep AVG COOLANT TEMPERATURE under about 593 °F.', 'what the inserts do, not a limit to act on', '577 °F or more, tap INSERT 3 times'],
    ['You may see three alarms as OUTPUT nears 75 MW: Pressurizer Level Above Program, Pressurizer Level High and Coolant Temperature Above Program.', 'the names of the alarms on the alarm line', 'high pressurizer level'],
    ['If you insert faster, PRIMARY PRESSURE falls toward 1775 psi, where low pressure trips the reactor.', 'why the pace matters; the face sets the pace', 'Once a plant-minute'],
    ['Press Continue when the last check ticks: the boron keeps cooling the water.', 'Continue lights and the card says Press Continue', ''],
    ['If the load falls faster than 5 MW/min, the plant takes it for a lost load and makes the steam dump ready to open (Industry: C-7, the loss-of-load arming signal).', 'the reason for the RATE limit, which is a check and an action while RATE is above it', 'Type 5 in RATE']],
  'pwr_lower_power-3': [
    ['COOLDOWN RATE (in the RHR column) reads below zero for most of steps 3 to 5, down to about −95 °F/hr, because the inserts are cooling the water on purpose, from 580 °F toward about 550 °F.', 'what the player sees', 'tap INSERT 5 times'],
    ['The inserts keep AVG COOLANT TEMPERATURE under about 582 °F.', 'what the inserts do, not a limit to act on', '569 °F or more, tap INSERT 5 times'],
    ['If AVG COOLANT TEMPERATURE reads below 559 °F, leave the rods: the boron is still cooling the water, and the next load drop warms it.', 'the face inserts only at 569 °F or more', '569 °F or more, tap INSERT']],
  'pwr_lower_power-4': [
    ['The inserts keep AVG COOLANT TEMPERATURE under about 570 °F.', 'what the inserts do, not a limit to act on', '562 °F or more, tap INSERT 5 times'],
    ['If AVG COOLANT TEMPERATURE reads below 552 °F, leave the rods: the boron is still cooling the water, and the next load drop warms it.', 'the face inserts only at 562 °F or more', '562 °F or more, tap INSERT']],
  'pwr_lower_power-5': [
    ['15 MW, about 11 to 16 % power, is where the shutdown walkthrough trips the reactor.', 'the next walkthrough', '15 MW'],
    ['The inserts keep AVG COOLANT TEMPERATURE under about 562 °F.', 'what the inserts do, not a limit to act on', '555 °F or more, tap INSERT 4 times'],
    ['If COOLDOWN RATE reads below −30 °F/hr here, the last inserts left REACTOR POWER below what 15 MW of load needs.', 'the reason for the WITHDRAW action', 'below −30 °F/hr, tap WITHDRAW 5 times'],
    ['If the load is cut faster than 5 MW/min, the steam dump becomes ready to open (ARMED) and stays that way until AUTO resets it.', 'the reason for the AUTO action', 'When AUTO turns yellow, press it']] };
function ck(n, ok, note) { if (ok) pass++; else fail++; console.log((ok ? '  PASS  ' : '  FAIL  ') + n + (note ? '\n        ' + note : '')); }
function pool() { var o = []; RD.MANUAL_PROCEDURES.pwr2.forEach(function (p) { p.steps.forEach(function (s, i) { if (S.is(s)) o.push({ k: p.id + '-' + (i + 1), p: p, i: i, s: JSON.parse(JSON.stringify(s)), prev: p.steps[i - 1] }); }); }); return o; }
var F = function (c) { return Math.round(c * 9 / 5 + 32); };
var under = function (c) { return F(c) + 1; };   // the lowest whole degree the tile can show with the row not met
/* what each reading is called on the board, and how the tile prints the graded number */
var NAME = { mwe_output: ['OUTPUT', Number], tavg_c: ['AVG COOLANT TEMPERATURE', F], power_pct: ['REACTOR POWER', Number], load_rate_mwe_min: ['RATE', Math.floor], tavg_rate_ind_c_per_hr: ['COOLDOWN RATE', function (c) { return Math.round(c * 9 / 5); }] };
function words(L) { var b = L.filter(function (x) { return S.words(S.face(x.s)) > (OVER[x.k] || LIMIT); }).map(function (x) { return x.k + ' has ' + S.words(S.face(x.s)); });
  L.forEach(function (x) { x.s.do.forEach(function (d) { if (d.fix && (S.words(d.t) > FIX_LIMIT || !d.until)) b.push(x.k + ' a fix is long or has no `until`: ' + d.t); }); }); return b; }
function rows(L) { var b = []; L.forEach(function (x) { x.s.accs.forEach(function (e, k) {
  if (!e.tick) b.push(x.k + ' row ' + k + ' has no tick'); if (e.ask) b.push(x.k + ' row ' + k + ' has an ask');
  if (!S.live(x.s, k).length) b.push(x.k + ' row ' + k + ' belongs to no action');
  if (e.tick && (S.words(e.tick) > 9 || /^(Type|Tap|Press|Check|Wait|Insert|Set)\b/.test(e.tick))) b.push(x.k + ' row ' + k + ' is long or an order: ' + e.tick); }); }); return b; }
function numbers(L) { var b = []; L.forEach(function (x) {
  var f = S.face(x.s), all = S.face(x.s, true) + ' ' + x.s.accs.map(function (e) { return e.tick; }).join(' '), has = function (t, why) { if (all.indexOf(t) < 0) b.push(x.k + ' does not say "' + t + '" (' + why + ')'); };
  x.s.accs.forEach(function (e, k) {
    if (e.op === 'stopped') return has('LOAD left alone for ' + e.v / 60 + ' plant-minutes', 'row ' + k);
    var n = NAME[e.p]; if (!n || e.op === 'moves') return;
    if (e.op === '<') { var v = e.p === 'tavg_c' ? under(e.v) : n[1](e.v); if (!new RegExp(n[0] + ' (below )?' + v + '\\b').test(e.tick)) b.push(x.k + ' row ' + k + ' grades ' + v + ', the tick says: ' + e.tick);
      var m = /the temperature is below (\d+)/.exec(f); if (e.p === 'tavg_c' && m && +m[1] !== v) b.push(x.k + ' the face says below ' + m[1] + ', graded ' + v); }
    if (e.op === '~' && e.p === 'mwe_output') { if (!new RegExp('OUTPUT (still )?near ' + e.v + ' MW').test(e.tick)) b.push(x.k + ' row ' + k + ' grades ' + e.v + ': ' + e.tick); has('Type ' + e.v + ' in LOAD', 'row ' + k); }
    if (e.op === '~' && e.p === 'tavg_c') { var lo = String(F(e.v - e.tol)); if (e.tick.indexOf(lo) < 0 || f.indexOf('below ' + lo) < 0) b.push(x.k + ' row ' + k + ' floor ' + lo); }
    if (e.p === 'tavg_rate_ind_c_per_hr') { var w = String(Math.round(e.tol * 9 / 5)); if (e.tick.indexOf('−' + w + ' and +' + w) < 0 || f.indexOf('below −' + w) < 0) b.push(x.k + ' row ' + k + ' band ' + w); } });
  if (x.s.cmd && x.s.cmd.value) has('type ' + x.s.cmd.value + ' ', 'the replay\'s own press');
  if (x.s.cmd && x.s.cmd.mwe_per_min) has('RATE ', 'rate'), /RATE and|in RATE|RATE at/.test(f) && f.indexOf(x.s.cmd.mwe_per_min + ' in RATE') < 0 && f.indexOf('RATE at ' + x.s.cmd.mwe_per_min) < 0 && b.push(x.k + ' RATE');
  /* INSERT starts no higher than one degree-band under the row's own limit: a player who follows the action reaches the row */
  var ins = /reads (\d+) °F or more, tap INSERT/.exec(f), lim = x.s.accs.filter(function (e) { return e.p === 'tavg_c' && e.op === '<'; })[0];
  if (lim && (!ins || +ins[1] > under(lim.v) || under(lim.v) - ins[1] > 2)) b.push(x.k + ' inserts at ' + (ins && ins[1]) + ', the row needs below ' + under(lim.v));
  x.s.do.forEach(function (d) { var m = /Type (\d+) in/.exec(d.t); if (m && (!d.until || Math.floor(d.until.v) !== +m[1])) b.push(x.k + ' until: ' + d.t); }); }); return b; }
var ORDER = /(^|[,:] )(then )?(type|tap|press|set|leave|open|close|insert|withdraw|check|wait|keep|raise|lower|do not)\b/i, WHAT = /\d|\b[A-Z]{2,}\b/,
  BOUND = /\b(trips?|never|avoid|must|stop|turn|reduce|hold|do not|faster than|more than|less than|no more|at most|at least|under|above|below|over|exceed|limit)\b/i;
function hidden(L) { var b = []; L.forEach(function (x) { var f = S.face(x.s, true), known = KNOWN[x.k] || [], used = {};
  [x.s.aim, x.s.note, x.s.why].concat(x.s.accs.map(function (e) { return e.note; })).filter(Boolean).join(' ').split(/(?<=[.!?])\s+/).forEach(function (t) {
    if (!ORDER.test(t) && !(BOUND.test(t) && WHAT.test(t))) return;
    var q = known.filter(function (q) { return q[0] === t; })[0]; if (!q) return b.push(x.k + ' only behind More: ' + t);
    used[t] = 1; if (f.indexOf(q[2]) < 0) b.push(x.k + ' the face no longer says "' + q[2] + '", the reason for: ' + t); });
  known.forEach(function (q) { if (!used[q[0]]) b.push(x.k + ' KNOWN lists a sentence that is gone: ' + q[0]); }); }); return b; }
/* 5: a live plant at the start condition of each walkthrough; every `until` and `more_if` must give a number (a name the layer cannot read is never met and never says so) */
var SNAP = {};
function plant(p) { if (SNAP[p.id]) return SNAP[p.id]; var v = new RD.SimulationService({ seed: 42 }); v.handleCommand({ action: 'reset', plant_id: 'pwr2', initial_state: p.from }); v.handleCommand({ action: 'start_checklist', procedure_id: p.id });
  v.running = true; for (var k = 0; k < 20; k++) v.tick(); return SNAP[p.id] = v.instructor; }
function readable(L) { var b = []; L.forEach(function (x) { var il = plant(x.p); (x.s.more_if || []).concat(x.s.do.map(function (d) { return d.until; }).filter(Boolean)).forEach(function (q) {
  var v = il._grade(il._lastSnapshot, q).value; if (typeof v !== 'number' || !isFinite(v)) b.push(x.k + ' ' + q.p + ' reads ' + v); }); }); return b; }
/* 6: when a kept limit is all that holds Continue, the marked action names what the check names, and the closed line shows the check */
function kept(L) { var b = []; L.forEach(function (x) { x.s.accs.forEach(function (e, k) { if (!e.keep) return;
  var dm = x.s.do.map(function (d) { return !!d.until && d.rows.indexOf(k) < 0; }), names = e.tick.match(/\b[A-Z]{4,}\b/g) || [], act = S.now(x.s, k, dm).map(function (i) { return x.s.do[i].t; }).join(' ');
  if (!names.some(function (n) { return act.indexOf(n) >= 0; })) b.push(x.k + ' "' + e.tick + '" holds Continue, the marked action says: ' + act);
  var ln = S.line({ steps: [x.s] }, { step_index: 0, do_met: dm, accs: x.s.accs.map(function (o, i) { return { met: i !== k }; }) }); if (ln.indexOf(e.tick) < 0) b.push(x.k + ' the one line does not say "' + e.tick + '"'); }); }); return b; }
/* 7: `faceSpec` and the typical route's own numbers, read out of the route runner (it forks when loaded) */
var SRC = require('fs').readFileSync(path.join(__dirname, 'run_walkthrough_routes.js'), 'utf8');
var faceSpec = new Function('globalThis', SRC.slice(SRC.indexOf('function faceSpec('), SRC.indexOf('/* the alarm line of a short step')) + '; return faceSpec;')(globalThis);
function routeSpec(x) { var a = SRC.indexOf('\n  ' + x.p.id + ': {'), st = SRC.indexOf('\n    steps: {', a), m = a < 0 || st < 0 ? null : new RegExp("\\n      '#" + (x.i + 1) + "': (\\{ policy: .*\\}),?[ \\t]*(//.*|/\\*.*)?\\n").exec(SRC.slice(st, SRC.indexOf('\n    mistakes:', st)));
  return m ? new Function('return ' + m[1])() : null; }
function taps(L) { var b = []; L.forEach(function (x) { if (!/tap (INSERT|WITHDRAW) \d+/.test(S.face(x.s, true))) return; var sp = routeSpec(x);
  if (!sp || sp.policy !== 'load_stair') return b.push(x.k + ' has taps on its face and no route that reads them (faceSpec)'); try { faceSpec(x.s, sp); } catch (e) { b.push(x.k + ' ' + e.message); } }); return b; }
var L = pool();
ck('there are short steps to read', L.length >= 5, L.map(function (x) { return x.k + ': ' + S.words(S.face(x.s)); }).join(', '));
var SHOULD = ['If you insert more than 40 steps in a row, low pressure trips the reactor.', 'You must hold SG PRESS under 1035 psi.', 'Never tap INSERT more than 5 times in one minute.', 'Then turn RATE down to 1.',
  'Avoid AVG COOLANT TEMPERATURE below 540 °F.', 'To finish, reduce RATE to 1 MW/min.', 'Stop INSERT when PRIMARY PRESSURE reads 1900 psi.', 'If AVG COOLANT TEMPERATURE reads 577 °F or more, tap INSERT 3 times and hold LOAD at 75.'];
[['the face of every short step is within ' + LIMIT + ' words (or its listed allowance)', words, function (x) { x[1].s.do[1].t += ' and then read the whole of this extra sentence as well, please'; }],
 ['every row has a short tick, an action, and no hidden ask', rows, function (x) { x[2].s.accs[1].ask = 'Leave LOAD alone.'; }],
 ['...a row no action covers is noticed', rows, function (x) { x[1].s.do[0].rows.pop(); }],
 ['the numbers the player reads are the numbers the grading uses', numbers, function (x) { x[1].s.do[3].t = x[1].s.do[3].t.replace('577', '587'); }],
 ['...a moved threshold is noticed', numbers, function (x) { x[2].s.accs[2].v += 1; }],
 ['...a moved LOAD is noticed', numbers, function (x) { x[3].s.do[1].t = x[3].s.do[1].t.replace('30', '35'); }],
 ['no order and no limit is only behind More', hidden, function (x) { x[1].s.accs[0].note += ' Tap INSERT 9 times if CONTROL ROD POSITION reads above 600.'; }],
 ['...an action moved off the face is noticed', hidden, function (x) { x[4].s.why += ' If the card reads ARMED, press AUTO.'; x[4].s.do.pop(); }],
 ['...a listed sentence whose number changed is noticed', hidden, function (x) { x[1].s.accs[3].note = x[1].s.accs[3].note.replace('1775', '1875'); }],
 ['...a pace taken off the face is noticed', hidden, function (x) { x[1].s.do[2].t = x[1].s.do[2].t.replace('Once a plant-minute, if', 'If'); }],
 ['every reading an action or a More line watches is one the layer can read', readable, function (x) { x[3].s.more_if[1].p = 'sg_pressure_mpa'; }],
 ['...and an unreadable `until` is noticed', readable, function (x) { x[3].s.do[1].until.p = 'load_typed_mwe'; }],
 ['a kept limit that holds Continue is named by the marked action and by the one line', kept, function (x) { x[1].s.do.shift(); x[1].s.do[2].rows.push(6); }],
 ['the taps on the face are the taps of the measured route', taps, function (x) { x[1].s.do[2].t = x[1].s.do[2].t.replace('3 times', '30 times'); }],
 ['...the WITHDRAW taps too', taps, function (x) { x[4].s.do[3].t = x[4].s.do[3].t.replace('5 times', '15 times'); }]].forEach(function (c) {
  var bad = c[1](L); ck(c[0], !bad.length, bad.join(' | ')); var m = pool(), red = []; try { c[2](m); red = c[1](m); } catch (e) { red = []; } ck('   red when broken', red.length > 0, red[0]); });
var missed = SHOULD.filter(function (t) { var m = pool(); m[1].s.accs[0].note += ' ' + t; return !hidden(m).some(function (q) { return q.indexOf(t) >= 0; }); }); ck('eight limits written behind More are each reported', !missed.length, missed.join(' | '));
/* the SG PRESS line shows when the board reads high and not when it reads normal */
(function () { var st = L[3].s, il = plant(L[3].p), sn = JSON.parse(JSON.stringify(il._lastSnapshot)), q = st.more_if.filter(function (m) { return /SG PRESS/.test(m.say); })[0], a = il._grade(sn, q).met; sn.instruments.steam_pressure = 7.3; ck('"SG PRESS is high" shows at 1059 psi (7.30 MPa) and not at the start', !a && il._grade(sn, q).met === true); })();
/* CONTINUE IS NEVER DARK WITHOUT A ROW THAT SAYS WHY: every combination of rows met and rows the board reads right now (4 to the power of the rows) */
function dark(L, ticks) { var b = [], n = 0; L.forEach(function (x) { var N = x.s.accs.length;
  for (var m = 0; m < 1 << N; m++) for (var w = 0; w < 1 << N; w++) { n++;
    var avs = x.s.accs.map(function (e, i) { return { met: !!(m >> i & 1) }; }), now = x.s.accs.map(function (e, i) { return !!(w >> i & 1); }), t = ticks(x.s, avs, now), k = S.nextRow(x.s, avs);
    if (t.length > 4) b.push(x.k + ' draws ' + t.length); if (k < 0) { if (t.some(function (y) { return !y.met; })) b.push(x.k + ' all met, one drawn open'); continue; }
    if (!t.some(function (y) { return !y.met && !y.wait && (x.s.accs[y.row].tick === x.s.accs[k].tick); })) b.push(x.k + ' met ' + m.toString(2) + ' now ' + w.toString(2) + ': row ' + k + ' holds Continue, not drawn');
    x.s.accs.forEach(function (e, i) { if (e.keep && t.some(function (y) { return y.row === i; }) && (avs[i].met || (now[i] && i !== k))) b.push(x.k + ' draws the kept limit ' + i + ' while it is met'); });
    if (b.length > 3) return; } }); dark.n = n; return b; }
var t0 = S.ticks(L[1].s, [], []).map(function (y) { return L[1].s.accs[y.row].tick; }); ck('step 2 opens with four rows that name OUTPUT once', t0.length === 4 && t0.filter(function (t) { return /OUTPUT/.test(t); }).length === 1, t0.join(' | '));
var dk = dark(L, S.ticks); ck('Continue is never dark without a drawn row saying why, and at most four rows are drawn', !dk.length, dk[0] || dark.n + ' combinations');
[['a kept limit hidden whenever the board meets it', function (s, a, w) { return S.ticks(s, a, w).filter(function (y) { return !(s.accs[y.row].keep && w[y.row]); }); }],
 ['the first four rows, whatever holds Continue', function (s, a, w) { return S.ticks(s, a, w, 99).slice(0, 4); }], ['no cap', function (s, a, w) { return S.ticks(s, a, w, 99); }]].forEach(function (q) {
  var r = dark(pool(), q[1]); ck('   red when broken: ' + q[0], r.length > 0, r[0]); });
/* the pure functions on a step that is not short: nothing changes */
var old = RD.MANUAL_PROCEDURES.pwr2.filter(function (p) { return p.id === 'pwr_raise_power'; })[0];
ck('an old step is not short, and its one line shows its own ask', !S.is(old.steps[1]) && S.line(old, { step_index: 1, accs: [] }).indexOf('ckl-line') > 0);
var lp = RD.MANUAL_PROCEDURES.pwr2.filter(function (p) { return p.id === 'pwr_lower_power'; })[0];
ck('the one line moves from LOAD to INSERT once the board shows 75 typed', /Type 75/.test(S.line(lp, { step_index: 1, accs: [], do_met: [true, false, false, false] })) && /tap INSERT/.test(S.line(lp, { step_index: 1, accs: [], do_met: [true, true, false, false] })));
ck('with RATE above 5 on arrival, the one line asks for RATE first; without readings it does not', /Type 5 in RATE/.test(S.line(lp, { step_index: 1, accs: [], do_met: [false, false, false, false] })) && /Type 75/.test(S.line(lp, { step_index: 1, accs: [] })));
ck('the one line says whether it is open', /aria-expanded="false"/.test(S.line(lp, { step_index: 1, accs: [] })) && /aria-expanded="true"/.test(S.line(lp, { step_index: 1, accs: [] }, true)));
console.log('\n  run_ckl_short: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
