/* run_ckl_short.js — the short form of a walkthrough step (`do`, RD.CklShort; owner, 2026-12-24). Static: reads the pool, no plant.
 *   1 the face (goal, actions) is within the word limit;  2 every graded row belongs to an action and has a tick, and carries no `ask`;
 *   3 the numbers on the face and in the ticks are the numbers the grading uses;  4 no order and no limit is only behind More.
 * How 4 is tested: every sentence behind More that gives an order (Type, Tap, Press, Set, Leave ...) or that has a limit word (trip, never, avoid, must,
 * stop, turn, reduce, hold, faster than, more than, under, above, below ...) with a number or a name in capitals is reported, whatever the face says. The ones the
 * player does not need are listed whole in `known`, by step, in test/ckl_short/<procedure id>.js, each with the reason and the words the face must hold for the reason to be true.
 *   5 every reading a step names is one the layer can read (a live plant);  6 an action that covers a kept limit names its control, and the one line says the limit;
 *   7 the taps on the face are the taps the walkthrough route was measured with;  8 no field the form does not draw;  9 the list of expected alarms: real ids, no name typed anywhere, a reason for each;
 *   10 every action fits the closed line of a phone;  11 of the actions a row marks together, the first is the one that does the job;
 *   12 a `more_if` line stays once shown, until a new step or a Rewind;
 *   R the rules (`when`): the number said is the number read, off a gauge or a control the player sees; the phone line says the press, how many and how long to wait;
 *   lit while they apply, one at a time, steady on a noisy gauge, right after a Rewind, a new step and a loaded game.   Each check is run again on a broken copy and must red. */
var path = require('path'), ROOT = path.join(__dirname, '..');
require('../engines/load_mode.js'); require('./load_pwr2.js');
['layers/control/control_kernel.js', 'layers/instructor_layer.js', 'layers/simulation_service.js', 'ui/manual_procedures.js'].forEach(function (f) { require(path.join(ROOT, f)); });
var RD = globalThis.RD, S = RD.CklShort, LIMIT = 70, FIX_LIMIT = 25,   /* 20 until 2026-12-26: the reason the plant lowered Load stands with what to do (owner: "content before length") */
   pass = 0, fail = 0;
/* Per walkthrough, so that eight can be converted at once: test/ckl_short/<procedure id>.js holds `over`, `known`, `name`, `exempt`, `breaks`. */
var V = require('./ckl_short_view.js'), X = {}; function ex(id) { return X[id] || (X[id] = V.extras(id)); }
function ck(n, ok, note) { if (ok) pass++; else fail++; console.log((ok ? '  PASS  ' : '  FAIL  ') + n + (note ? '\n        ' + note : '')); }
function pool() { var o = []; RD.MANUAL_PROCEDURES.pwr2.forEach(function (p) { p.steps.forEach(function (s, i) { if (S.is(s)) o.push({ k: p.id + '-' + (i + 1), p: p, i: i, s: JSON.parse(JSON.stringify(s)), prev: p.steps[i - 1] }); }); }); return o; }
var F = V.F;
var under = function (c) { return Math.ceil(c * 9 / 5 + 32 + 0.49); };   // the lowest whole degree the tile can show with the row not met
/* what each reading is called on the board, and how the tile prints the graded number */
var NAME = { mwe_output: ['Output', Number], tavg_c: ['Coolant temp', F], power_pct: ['Reactor power', Number], load_rate_mwe_min: ['Load rate', Math.floor], tavg_rate_ind_c_per_hr: ['Cooldown rate', function (c) { return Math.round(c * 9 / 5); }] };
function words(L) { var b = L.filter(function (x) { return S.words(S.face(x.s)) > (ex(x.p.id).over[x.i + 1] || LIMIT); }).map(function (x) { return x.k + ' has ' + S.words(S.face(x.s)); });
  L.forEach(function (x) { x.s.do.forEach(function (d) { if (d.fix && (S.words(d.t) > FIX_LIMIT || !(d.until || d.when))) b.push(x.k + ' a fix is long or has no `until` and no `when`: ' + d.t); }); }); return b; }
function rows(L) { var b = []; L.forEach(function (x) { x.s.accs.forEach(function (e, k) {
  if (!e.tick) b.push(x.k + ' row ' + k + ' has no tick'); if (e.ask) b.push(x.k + ' row ' + k + ' has an ask');
  if (!S.live(x.s, k).length) b.push(x.k + ' row ' + k + ' belongs to no action');
  if (e.tick && (S.words(e.tick) > 9 || /^(Type|Tap|Press|Check|Wait|Insert|Set)\b/.test(e.tick))) b.push(x.k + ' row ' + k + ' is long or an order: ' + e.tick); }); }); return b; }
function numbers(L) { var b = []; L.forEach(function (x) {
  var f = S.face(x.s), all = S.face(x.s, true) + ' ' + x.s.accs.map(function (e) { return e.tick; }).join(' '), has = function (t, why) { if (all.indexOf(t) < 0) b.push(x.k + ' does not say "' + t + '" (' + why + ')'); };
  var cut = x.s.accs.some(function (e) { return e.p === 'mwe_output' && e.op === '~'; }) && !x.s.accs.some(function (e) { return e.p === 'tavg_tref_dev_c'; });   /* a load cut: the INSERT rule on the face is what brings the temperature row in. Steered on ΔREF, or held at one load, it is not */
  x.s.accs.forEach(function (e, k) {
    if (e.op === 'stopped' && e.p !== 'load_target_mwe') return; if (e.op === 'stopped') return has('Load left alone for ' + e.v / 60 + ' plant-minutes', 'row ' + k);
    if (e.op === '~' && e.p === 'tavg_tref_dev_c') { var d1 = function (c, up) { var t = Math.round(c * 18 + up) / 10; return (t === 0 ? '' : c < 0 ? '−' : '+') + Math.abs(t).toFixed(1); }, dl = d1(e.v - e.tol, 0.5), dh = d1(e.v + e.tol, -0.5)   /* the tenths the tile shows inside the band, each limit rounded into it */, same = dl.slice(1) === dh.slice(1); if (e.tick.indexOf(same ? '±' + dh.slice(1) : dl + ' to ' + dh) < 0) b.push(x.k + ' row ' + k + ' ΔREF ' + dl + ' to ' + dh + ': ' + e.tick); }
    var fl = (ex(x.p.id).floor || {})[e.p], fw = fl && (e.op === '>' || e.op === '>=') ? fl(e.v) : ''; if (fw && e.tick.indexOf(fw) < 0) b.push(x.k + ' row ' + k + ' grades "' + fw + '", the tick says: ' + e.tick);   /* a row that must rise to a number */
    var n = ex(x.p.id).name[e.p] || NAME[e.p]; if (!n || e.op === 'moves') return;
    if (e.op === '<') { var v = e.p === 'tavg_c' && !ex(x.p.id).name.tavg_c ? under(e.v) : n[1](e.v); if (!new RegExp(n[0] + ' (below )?' + v + '\\b').test(e.tick) && !(e.p === 'tavg_c' && e.tick.indexOf(n[0] + ' ' + (v - 1) + ' °F or below') >= 0)) b.push(x.k + ' row ' + k + ' grades ' + v + ', the tick says: ' + e.tick);
      var m = /(?:Bring Coolant temp below|Keep Coolant temp between \d+ and) (\d+)/.exec(f); if (e.p === 'tavg_c' && m && +m[1] !== v) b.push(x.k + ' the face says below ' + m[1] + ', graded ' + v); }
    if (e.op === '~' && e.p === 'mwe_output') { if (!new RegExp('Output (still )?near ' + e.v + ' MW').test(e.tick)) b.push(x.k + ' row ' + k + ' grades ' + e.v + ': ' + e.tick); has('Type ' + e.v + ' in Load', 'row ' + k); }
    if (e.op === '~' && e.p === 'tavg_c') { var lo = String(Math.ceil((e.v - e.tol) * 9 / 5 + 32 - 0.49)), hi = String(Math.floor((e.v + e.tol) * 9 / 5 + 32 + 0.49));   /* the whole degrees the tile shows inside the band */ if (e.tick.indexOf(lo) < 0 || (cut && f.indexOf('below ' + lo) < 0)) b.push(x.k + ' row ' + k + ' floor ' + lo); if (!cut && e.tick.indexOf(hi) < 0) b.push(x.k + ' row ' + k + ' top ' + hi); if (!cut && !/WITHDRAW/.test(f) && f.indexOf(lo + ' to ' + hi) < 0) b.push(x.k + ' row ' + k + ' face without ' + lo + ' to ' + hi); }
    if (e.p === 'tavg_rate_ind_c_per_hr') { var w = String(Math.round(e.tol * 9 / 5)); if (e.tick.indexOf('−' + w + ' and +' + w) < 0 || f.indexOf('below −' + w) < 0) b.push(x.k + ' row ' + k + ' band ' + w); } });
  /* a dose off the player's own box (`num` on the box itself): the words name the step down, and the row asks for no more than that */
  var ds = x.s.do.filter(function (d) { return d.num && d.num.p === d.num.box; })[0], dr = ds && x.s.accs[ds.rows.filter(function (r) { return x.s.accs[r].drop; })[0]];
  if (ds) { if (!dr || !(dr.drop.by <= -ds.num.plus) || [ds.t, ds.t_num, dr.tick].some(function (w) { return w.indexOf(' ' + -ds.num.plus + ' ppm') < 0; })) b.push(x.k + ' the dose is ' + ds.num.plus + ' ppm: ' + ds.t + ' / ' + ds.t_num + ' / ' + (dr && dr.tick)); }
  else if (x.s.cmd && x.s.cmd.value) !new RegExp('type ' + x.s.cmd.value + ' ', 'i').test(all) && b.push(x.k + ' does not say "type ' + x.s.cmd.value + '" (the replay\'s own press)');
  if (x.s.cmd && x.s.cmd.mwe_per_min) has('Load rate ', 'rate'), /Load rate and|in Load rate|Load rate at/.test(f) && f.indexOf(x.s.cmd.mwe_per_min + ' in Load rate') < 0 && f.indexOf('Load rate at ' + x.s.cmd.mwe_per_min) < 0 && b.push(x.k + ' Load rate');
  /* INSERT starts no higher than one degree-band under the row's own limit: a player who follows the action reaches the row */
  var ins = /reads (\d+) °F or more, tap INSERT/.exec(f), lim = x.s.accs.filter(function (e) { return e.p === 'tavg_c' && e.op === '<'; })[0];
  if (cut && lim && ex(x.p.id).no_rods.indexOf(x.i + 1) < 0 && (!ins || +ins[1] > under(lim.v) || under(lim.v) - ins[1] > 2)) b.push(x.k + ' inserts at ' + (ins && ins[1]) + ', the row needs below ' + under(lim.v));
  x.s.do.forEach(function (d) { var m = /(?:Type|tab: type) (\d+) in/.exec(d.t); /* `name` in the walkthrough's file gives the board's number for a reading kept in other units (psi, gpm); such a row at its own target ("~") serves as well as an `until` */
    var own = ex(x.p.id).name, says = function (q) { return !!q && (Math.floor(q.v) === +m[1] || !!(own[q.p] && own[q.p][1](q.v) === +m[1])); };
    if (m && !(d.fix && /^(?:Primary tab: )?(OFF is lit|Spray is OFF|Cooler flow reads above 30)/.test(d.t)) /* any opening ends it */ && !(x.s.cmd && x.s.cmd.value === +m[1]) && !says(d.until) && ![].concat(d.when || []).some(function (q) { return q.p === 'load_cmd_mwe' && !(q.op.charAt(0) === '<' ? +m[1] < q.v : +m[1] > q.v); /* typing the number ends the rule */ }) && !d.rows.some(function (r) { var e = x.s.accs[r]; return e && e.op === '~' && own[e.p] && says(e); })) b.push(x.k + ' "Type ' + m[1] + '" needs an `until` at ' + m[1] + ': ' + d.t); }); }); return b; }
/* the readings are printed in small letters since the new board (2026-12-25): their names come off that board */
var BOARD = require('./board_names.js').reading;
var ORDER = /(^|[,:] )(then )?(type|tap|press|set|leave|open|close|insert|withdraw|check|wait|keep|raise|lower|do not)\b/i, WHAT = new RegExp('\\d|\\b[A-Z]{2,}\\b|' + BOARD.source),
  BOUND = /\b(trips?|never|avoid|must|stop|turn|reduce|hold|do not|faster than|more than|less than|no more|at most|at least|under|above|below|over|exceed|limit)\b/i;
var LEARN = require('./fixtures/learn_reviewed.json');
function hidden(L) { var b = []; L.forEach(function (x) { var f = S.face(x.s, true), known = ex(x.p.id).known[x.i + 1] || [], used = {}, rv = LEARN.reviewed[x.k] || [];
  (LEARN.face[x.k] || []).forEach(function (w) { if (f.toLowerCase().indexOf(w.toLowerCase()) < 0) b.push(x.k + ' the face no longer says "' + w + '"'); });
  rv.forEach(function (t) { if ((x.s.learn || '').indexOf(t) < 0) b.push(x.k + ' learn_reviewed.json lists a sentence that is gone: ' + t); });
  [x.s.learn, x.s.note].concat(x.s.accs.map(function (e) { return e.note; })).filter(Boolean).join(' ').split(/(?<=[.!?])(?<!\b(?:gen|Interm)\.)\s+/).forEach(function (t) {
    if ((!ORDER.test(t) && !(BOUND.test(t) && WHAT.test(t))) || rv.indexOf(t) >= 0) return;
    var q = known.filter(function (q) { return q[0] === t; })[0]; if (!q) return b.push(x.k + ' only behind More: ' + t);
    used[t] = 1; [].concat(q[2]).forEach(function (w) { if (f.toLowerCase().indexOf(w.toLowerCase()) < 0) b.push(x.k + ' the face no longer says "' + w + '", the reason for: ' + t); }); });
  known.forEach(function (q) { if (!used[q[0]]) b.push(x.k + ' KNOWN lists a sentence that is gone: ' + q[0]); }); }); return b; }
/* OWNER, 2026-12-26: "More should be for background information and the why the player is doing this step"; "for one it repeats what alarms to expect" */
var ALARMS = (function () { var o = {}, m, r = /label_learning: '([A-Z][^'(—]{8,})/g, t = require('fs').readFileSync(path.join(ROOT, 'layers/control/pwr_control.js'), 'utf8'); while ((m = r.exec(t))) o[m[1].trim()] = 1; return Object.keys(o); })();
function runs(t) { var w = t.toLowerCase().replace(/[^a-z0-9.%°+−\/ ]/g, ' ').split(/\s+/).filter(Boolean), o = {}; for (var i = 0; i + 6 <= w.length; i++) o[w.slice(i, i + 6).join(' ').replace(/\.$/, '')] = 1; return o; }
function repeats(L) { var b = []; L.forEach(function (x) { var t = x.s.learn; if (!t) return b.push(x.k + ' has no `learn`');
  var r = runs(t); x.s.do.forEach(function (d) { var q = Object.keys(runs(d.t)).filter(function (q) { return r[q]; })[0]; if (q) b.push(x.k + ' repeats an action: ' + q); });
  x.s.accs.forEach(function (e) { if (e.tick && S.words(e.tick) > 3 && t.indexOf(e.tick) >= 0) b.push(x.k + ' repeats a check: ' + e.tick); });
  if (/\balarms?\b/i.test(t)) b.push(x.k + ' speaks of an alarm'); ALARMS.forEach(function (a) { if (a.indexOf(' ') > 0 && t.indexOf(a) >= 0) b.push(x.k + ' names an alarm: ' + a); });
  if (times(x.s, t)) b.push(x.k + ' says the time beside the checks: ' + S.takes(x.s));
  t.split(/(?<=[.!?])\s+/).forEach(function (q) { if (/^(Type|Tap|Press|Set|Leave|Open|Close|Insert|Withdraw|Check|Wait|Keep|Raise|Lower|Watch|Do not|Don't|Go on) (?!pressure|boron|to critical)/.test(q)) b.push(x.k + ' gives an order: ' + q); }); }); return b; }
function times(s, t) { return [].concat(s.takes || []).some(function (n) { return new RegExp('\\b' + n + ' plant-minute').test(t); }); }
function timed(L) { var b = []; L.forEach(function (x) { x.s.do.forEach(function (d) { if (!d.fix && !d.when && !d.pace && !d.wait_s && times(x.s, d.t) && !/Go on within|stays? lower|for \d+ plant-minutes more/.test(d.t)) b.push(x.k + ' says its time in an action: ' + d.t); }); }); return b; }
/* 5: a live plant at the start condition of each walkthrough; every `until` and `more_if` must give a number (a name the layer cannot read is never met and never says so) */
var SNAP = {};
function plant(p) { if (SNAP[p.id]) return SNAP[p.id]; var v = new RD.SimulationService({ seed: 42 }); v.handleCommand({ action: 'reset', plant_id: 'pwr2', initial_state: p.from }); v.handleCommand({ action: 'start_checklist', procedure_id: p.id });
  v.running = true; for (var k = 0; k < 20; k++) v.tick(); return SNAP[p.id] = v.instructor; }
function readable(L) { var b = []; L.forEach(function (x) { var il = plant(x.p); (x.s.more_if || []).concat(x.s.do.map(function (d) { return d.until; }).filter(function (q) { return q && !q.turn; }), [].concat.apply([], x.s.do.map(function (d) { return d.when || []; }))).forEach(function (q) {
  var v = il._grade(il._lastSnapshot, q).value; if (typeof v !== 'boolean' && (typeof v !== 'number' || !isFinite(v))) b.push(x.k + ' ' + q.p + ' reads ' + v); }); }); return b; }
/* 6: when a kept limit is all that holds Continue, the marked action names what the check names, and the closed line shows the check */
function kept(L) { var b = []; L.forEach(function (x) { x.s.accs.forEach(function (e, k) { if (!e.keep) return;
  var dm = x.s.do.map(function (d) { return !!d.until && d.rows.indexOf(k) < 0; }), names = e.tick.match(new RegExp(BOARD.source, 'g')) || e.tick.match(/\b[A-Z]{4,}\b/g) || [], on = x.s.do.map(function (d) { return !!d.when && d.rows.indexOf(k) >= 0; }), act = S.now(x.s, k, dm, on).map(function (i) { return x.s.do[i].t; }).join(' ');
  if (!names.some(function (n) { return act.indexOf(n) >= 0; })) b.push(x.k + ' "' + e.tick + '" holds Continue, the marked action says: ' + act);
  var ln = S.line({ steps: [x.s] }, { step_index: 0, do_met: dm, when_on: on, accs: x.s.accs.map(function (o, i) { return { met: i !== k }; }) }); if (!x.s.do.some(function (d) { return d.fix && d.rows.indexOf(k) >= 0; }) && ln.indexOf('Still needed: ' + e.tick) < 0) b.push(x.k + ' the one line does not say "' + e.tick + '"');
  /* with an action of its own that is not done, the line is that action */
  x.s.do.forEach(function (d, i) { if (!d.fix || d.rows.indexOf(k) < 0) return; var dm2 = x.s.do.map(function (q, j) { return j !== i; }), l2 = S.lineAct(x.s, k, { do_met: dm2, when_on: on, accs: [] }); if (l2 !== (d.line || d.t)) b.push(x.k + ' the one line says "' + l2 + '", not the action "' + d.t + '"'); }); }); }); return b; }
/* 7: `faceSpec` and the typical route's own numbers, read out of the route runner (it forks when loaded) */
var SRC = require('fs').readFileSync(path.join(__dirname, 'run_walkthrough_routes.js'), 'utf8');
var faceSpec = new Function('globalThis', SRC.slice(SRC.indexOf('\nvar FACE = {'), SRC.indexOf('\n/* (above the child')) + SRC.slice(SRC.indexOf('function faceSpec('), SRC.indexOf('function namedAlarms(')) + '; return { spec: faceSpec, FACE: FACE };')(globalThis);
/* the route tables themselves; names defined elsewhere in that file are stand-ins (functions and lists this file never calls) */
var ROUTES = (function () { var a = SRC.indexOf('\nvar ROUTES = {'), stub = new Proxy(function () {}, { apply: function () { return stub; }, get: function (t, k) { return k === Symbol.iterator ? function () { return [][Symbol.iterator](); } : typeof k === 'symbol' ? undefined : stub; } }), env = new Proxy({}, { has: function (t, k) { return typeof k === 'string' && k !== 'ROUTES' && !(k in globalThis); }, get: function (t, k) { return typeof k === 'symbol' ? undefined : stub; } });
  return new Function('env', 'with (env) { ' + SRC.slice(a, SRC.indexOf('\n};', a) + 3) + ' return ROUTES; }')(env); })();
var resolveKey = new Function(SRC.slice(SRC.indexOf('function cmdAction('), SRC.indexOf('\n}', SRC.indexOf('function cmdAction(')) + 2) + SRC.slice(SRC.indexOf('function resolveKey('), SRC.indexOf('\n}', SRC.indexOf('function resolveKey(')) + 2) + ' return resolveKey;')();
function routeSpec(x) { var R = ROUTES[x.p.id], r = null; Object.keys((R && R.steps) || {}).forEach(function (k) { if (resolveKey(x.p, k) === x.i) r = R.steps[k]; }); return r; }
function taps(L) { var b = []; L.forEach(function (x) { var sp = routeSpec(x) || { policy: 'default' }; try { faceSpec.spec(x.s, sp); } catch (e) { b.push(x.k + ' ' + e.message); } }); return b; }
/* 8: a field the short form does not draw is text the player loses. Every field a short step may carry is listed: drawn, or not text for the card. */
var STEP_OK = 'text tab do rules alarms more_if learn takes takes_or wait_speed speed_text accs control target cmd hold hl hl_watch press_expected accs_ordered accs_from watch trend window pair overtaken moving_speed replay_then wait_est_s wait_first ramp past saw'.split(' ');
var ROW_OK = 'now num release p op v tol tick keep wait_speed speed_text label cont hidden hl hl_when hl_watch cmd strand dir window with mean_s latch reach_1m below_1m show_1m still_s release_tol hold_s press_expected overtaken act_first exact drop'.split(' ');
function lost(L) { var b = []; L.forEach(function (x) {
  Object.keys(x.s).forEach(function (k) { if (STEP_OK.indexOf(k) < 0 && !(k === 'wait_hint' && x.s[k] === false)) b.push(x.k + ' carries `' + k + '`, which a short step does not draw'); });
  if (x.s.moving_speed && typeof x.s.speed_text !== 'string') b.push(x.k + ' changes speed while the rods move and has no `speed_text` that says so');
  x.s.accs.forEach(function (e, j) { Object.keys(e).forEach(function (k) { if (ROW_OK.indexOf(k) < 0) b.push(x.k + ' row ' + j + ' carries `' + k + '`, which a short step does not draw' + (k === 'ask_1m' ? ': put it on the action as `t_1m`' : '')); });
    if ((e.reach_1m != null || e.show_1m) && !x.s.do.some(function (d) { return d.t_1m && d.rows.indexOf(j) >= 0; })) b.push(x.k + ' row ' + j + ' has a 1/M prediction and no action says it (`t_1m`)'); });
  (x.s.more_if || []).forEach(function (m) { if (!/^If /.test(m.say)) b.push(x.k + ' a `more_if` line stays to the end of the step, so it must begin with "If": ' + m.say); });
  x.s.do.forEach(function (d) { Object.keys(d).forEach(function (k) { if (['t', 't_1m', 'rows', 'until', 'fix', 'when', 'line', 'pace', 'after_s', 'after_done', 'still_s', 'n', 'deg', 'hx', 'wait_s', 't_num', 'num', 'turn', 'band', 'hl', 'hl_when', 'hold', 'slow', 'read', 'out'].indexOf(k) < 0) b.push(x.k + ' an action carries `' + k + '`'); });
    if (d.t_1m && !d.rows.some(function (r) { var e = x.s.accs[r] || {}; return e.show_1m || e.reach_1m != null; })) b.push(x.k + ' `t_1m` on an action with no 1/M row');
    if (d.t_1m && /\{stop\}/.test(d.t_1m) && !d.rows.some(function (r) { return (x.s.accs[r] || {}).reach_1m != null; })) b.push(x.k + ' {stop} needs a row with `reach_1m`'); }); }); return b; }
/* 9: the expected alarms (`alarms`). `named_alarms` in run_walkthrough_routes holds the list to the rides; this holds its form. A name typed in a step's text is a second
 * source, so none is, but where the text tells the player's own mistake or what to do about it (`typed`, by step, in test/ckl_short/<procedure id>.js) */
function alarmList(L) { var b = [], A = {}; RD.PWR_PROTECTION.alarms.forEach(function (a) { A[a.id] = a; }); L.forEach(function (x) { var seen = {}, typed = ex(x.p.id).typed[x.i + 1] || [];
  (x.s.alarms || []).forEach(function (e, k) { var a = A[e.id], shares = k > 0 && !e.why; if (!a) return b.push(x.k + ' lists "' + e.id + '", no alarm of the board'); if (seen[e.id]) b.push(x.k + ' lists ' + e.id + ' twice'); seen[e.id] = 1;
    Object.keys(e).forEach(function (f) { if (['id', 'why', 'when', 'own', 'maybe', 'held', 'if_on', 'by_scram', 'while', 'keeps_speed'].indexOf(f) < 0) b.push(x.k + ' ' + e.id + ' has a field the section does not draw: ' + f); });
    if (shares ? e.when : !e.why || !/^[a-z].*\.$/.test(e.why) || (e.when && !/^[a-z].*[^.]$/.test(e.when)) || (e.own && !/^[A-Z].*\.$/.test(e.own))) b.push(x.k + ' ' + e.id + ' has no reason, or one that does not read on from its time');
    if (e.keeps_speed && ['critical', 'warning'].indexOf(a.priority) < 0) b.push(x.k + ' ' + e.id + ' is a ' + a.priority + ': it never drops the clock, so keeps_speed says nothing'); });
  if (x.s.alarms && !x.s.alarms.length) b.push(x.k + ' has an empty list');
  var t = [S.face(x.s, true), x.s.aim, x.s.learn, x.s.why].concat((x.s.alarms || []).map(function (e) { return [e.when, e.why, e.own].filter(Boolean).join(' '); })).filter(Boolean).join(' ');
  Object.keys(A).forEach(function (id) { var n = A[id].label_learning.split(' — ')[0].replace(/\s*\([^)]*\)\s*$/, ''), has = new RegExp('\\b' + n.replace(/[/]/g, '\\/') + '(?!-)\\b(?! (?:Low|High|—))').test(t); if (id === 'reactor_trip') return;
    if (has && typed.indexOf(id) < 0) b.push(x.k + ' types the name "' + n + '" in its text'); if (!has && typed.indexOf(id) >= 0) b.push(x.k + ' TYPED lists a name that is gone: ' + id); }); }); return b; }
/* 10: on a phone the closed line shows the action to do now, and nothing cut off: at most three lines at 360 px (two until 2026-12-26; the strip of the new board has room for the words, measured by verify_phone_step_line_ui), and the key that enters a number is in the action that types it */
function twoLines(L) { var b = []; L.forEach(function (x) { x.s.do.forEach(function (d) {
  [d.line || d.t].concat(d.t_1m ? d.t_1m.split('{pred}').join('211').split('{stop}').join('208') : []).forEach(function (t) { var n = V.phoneLines(t); if (n > 3) b.push(x.k + ' takes ' + n + ' lines at 360 px, split it or shorten it: ' + t); });
  if (d.line && (d.t_1m || d.t_num)) b.push(x.k + ' its phone line hides the number the card works out (`t_1m`, `t_num`): ' + d.line);
  if (/^(Then )?press Enter\.?$/i.test(d.t)) b.push(x.k + ' "Press Enter." is an action of its own: put it in the one that types'); });
  x.s.accs.forEach(function (e) { if (e.keep && V.phoneLines('Still needed: ' + e.tick + '.') > 2) b.push(x.k + ' "Still needed: ' + e.tick + '." takes more than two lines'); }); }); return b; }
/* 11: the closed line of a phone shows the first of the actions marked together, for as long as the row is open. It must not be only "check", "read", "close" or "press SLOW" while
 * the press the row waits for stands second. "Check AUTO is lit. If not, press it." does the job: it has the press. A `fix` and a rule are not in the group: a rule has a line of its own, shown while it applies. */
var IDLE = /^(?:[A-Z][a-z]+ tab: )?(?:(?:Every|Once|Each) [^,:]*[,:] )?(?:check|close|read|watch|look|compare|leave)\b/i, SPEED = /^(?:[A-Z][a-z]+ tab: )?[Pp]ress (?:SLOW|MED|FAST)(?:\.|$| and check)/, DOES = /\b(?:type|tap|press|hold|insert|withdraw|raise|lower|set)\b/i;
function first(L) { var b = [], said = {}; L.forEach(function (x) { x.s.accs.forEach(function (e, k) {
  var g = S.live(x.s, k).map(function (i) { return x.s.do[i]; }).filter(function (d) { return !d.fix && !S.isRule(d); }); if (g.length < 2 || g.some(function (d) { return d.until; })) return;
  var t = g[0].t, idle = SPEED.test(t) || (IDLE.test(t) && !/If not, press|\bpress (?:it|OPEN|CLOSE|AUTO)\b/.test(t)), other = g.slice(1).filter(function (d) { return !IDLE.test(d.t) && DOES.test(d.t.replace(/do not \w+/ig, '')); })[0];
  if (idle && other && !said[x.k + t]) { said[x.k + t] = 1; b.push(x.k + ' the closed line stays on "' + t + '" while the player has to: ' + other.t); } }); }); return b; }
/* R1: what a rule says is what the layer reads. The first number after "below" or "above" on the face is the lowest or highest reading the tile draws outside the rule */
var SHOWN = { tavg_tref_dev_c: function (c) { return Math.round(c * 18) / 10; }, tavg_c: function (c) { return Math.round(c * 9 / 5 + 32); }, power_pct: function (c) { return Math.round(c * 10) / 10; }, control_bank_steps: Math.round, load_cmd_mwe: Math.round, pzr_level_pct: Math.round,
  startup_rate_dpm: function (r) { return Math.round(r * 100) / 100; }, tavg_rate_ind_c_per_hr: function (c) { return Math.round(c * 9 / 5); } };
var SAID = { tavg_tref_dev_c: /ΔREF (?:is|reads)(?: still)? (below|above) ([+−]?\d+\.\d)|^(Above|Below) ([+−]?\d+\.\d)/, tavg_c: /(?:Coolant temp (?:reads|is)|water is) (below|above) (\d{3}) °F/, startup_rate_dpm: /Startup rate (?:reads|is) (below|above) ([+−]\d\.\d+)|^(Above|Below) ([+−]\d\.\d+)/, tavg_rate_ind_c_per_hr: /Cooldown rate (?:reads |is )?(below|above) (−\d+) °F\/hr/, power_pct: /(?:Reactor power (?:reads )?|power is )(below|above) (\d+\.\d) %/, pzr_level_pct: /Pressurizer level (?:reads )?(below|above) (\d+) %/ };
/* "577 °F or more" and "0 to −50 °F/hr" name the last reading INSIDE the rule, at its lower edge; "below" and "above" the first one outside */
var INSIDE = { tavg_c: /(?:reads|is) (\d{3}) °F (or more)/ };
function ruleWords(L) { var b = []; L.forEach(function (x) { x.s.do.forEach(function (d) {
  if (d.pace && !x.s.do.some(function (q) { return q.when && !q.fix; })) b.push(x.k + ' has a pace and no rule: ' + d.t);
  if (d.still_s && !new RegExp('still ' + d.still_s / 60 + ' plant-minutes').test(S.ruleHead(x.s))) b.push(x.k + ' a rule waits for still rods and the words over the rules do not say so');
  if (d.after_s && S.ruleHead(x.s).indexOf(d.after_s / 60 + ' plant-minutes') < 0) b.push(x.k + ' a rule waits ' + d.after_s / 60 + ' plant-minutes and the words over the rules do not say so');
  
  if (!d.when) return; var qs = [].concat(d.when), hit = 0;
  qs.forEach(function (q) { var r = plant(x.p)._grade(plant(x.p)._lastSnapshot, q).graded_by; if (r === 'true_state' && q.p !== 'turbine_tripped' && q.p !== 'scrammed' /* the turbine card's TRIP lamp, the SCRAM button's words */) b.push(x.k + ' `when` reads the true state, not a gauge: ' + q.p);
    if (!SAID[q.p]) return; [d.t, d.line].filter(Boolean).forEach(function (t) { if (d.fix) t = t.replace(/ until [^.]*(?:\.\d[^.]*)?/, ''); /* where a fix stops is not where it lights */ var m = SAID[q.p].exec(t), w = INSIDE[q.p] && INSIDE[q.p].exec(t); if (m && !m[1]) m = [m[0], m[3], m[4]]; if (w && !m) m = [w[0], w[2], w[1]]; if (!m) return; hit++;
      var inside = /or more/.test(m[1]), up = inside || /above/i.test(m[1]), n = +m[2].replace('−', '-').replace('+', ''), step = { tavg_tref_dev_c: 0.1 / 1.8, power_pct: 0.1, pzr_level_pct: 1, startup_rate_dpm: 0.01 }[q.p] || 5 / 9;
      if (up !== /^>/.test(q.op)) { if (!(q.op === '<=' && up)) b.push(x.k + ' says ' + m[1] + ', reads ' + q.op + ': ' + t); return; }
      if (inside ? SHOWN[q.p](q.v + step * 0.1) !== n || SHOWN[q.p](q.v - step * 0.1) === n : SHOWN[q.p](q.v - (up ? 1 : -1) * step * 0.55) !== n || SHOWN[q.p](q.v + (up ? 1 : -1) * step * 0.55) === n) b.push(x.k + ' says ' + m[1] + ' ' + n + ', the layer turns at ' + q.v + ': ' + t); }); });
  if (d.fix) return; if (!hit) b.push(x.k + ' a rule says no number the layer reads: ' + d.t);
  /* R2: the phone line stands alone */
  /* a `hold` rule ends at a reading: the face and the phone line both say which, and to let go; nothing is counted and nothing waited for (2026-12-25) */
  var w = /\b(INSERT|WITHDRAW|(?:raise|lower) Cooler flow by \d+)\b/i, l = d.line || '', nm = function (t) { return w.exec(t)[1].toLowerCase().replace(/ the| number/g, ''); }; if (!w.test(d.t) || !w.test(l) || nm(d.t) !== nm(l)) b.push(x.k + ' the phone line names another button than the rule: ' + l);
  if (d.hold) { /* it ends inside its range, at the reading the layer keeps the rule lit to (`off`), and both wordings say that number (critic, 2026-12-26) */
    var hu = /hold (?:WITHDRAW|INSERT) until it reads (?:above |below )?([+−]?\d+(?:\.\d)?)(?: °F)?, then let go\.$/i, h1 = hu.exec(d.t), h2 = hu.exec(l), lim = /(?:below|above) ([+−]?\d+(?:\.\d)?)/.exec(d.t), q1 = [].concat(d.when)[0], up = q1.op === '<', num = function (z) { return +z[1].replace('−', '-'); }, dT = q1.p === 'tavg_tref_dev_c', edge = h1 && (dT ? num(h1) + (up ? 0.05 : -0.05) : num(h1) + (up ? -0.5 : 0.5)), got = q1.off * 1.8 + (dT ? 0 : 32), inn = h1 && lim && (num(h1) - num(lim)) * (up ? 1 : -1);
    if (!h1 || !h2 || h1[1] !== h2[1] || !lim || !(Math.abs(edge - got) < 0.06) || !(inn >= 1 && inn <= 4)) b.push(x.k + ' a `hold` rule that does not end 1 to 4 °F inside its range, at the reading the layer uses, in both wordings: ' + d.t + ' / ' + l); return; }
  if (!/(once for each degree .*at most \d+|Cooler flow by \d+|\d+ times|for \d+ steps|\bonce\b)/.test(l)) b.push(x.k + ' the phone line does not say how many: ' + l);
  if (!/wait (a|\d+) plant-minutes?/i.test(l)) b.push(x.k + ' the phone line does not say how long to wait: ' + l);
  var pc = x.s.do.filter(function (q) { return q.pace; })[0], mins = function (t) { var m = /wait (a|\d+) plant-minute/i.exec(t || ''); return m && m[1]; }, cap = function (t) { var m = /at most (\d+)/.exec(t || ''); return m && m[1]; };
  if (pc && d.pace !== false && ((pc.wait_s === 60 ? 'a' : String(pc.wait_s / 60)) !== mins(l) || cap(pc.t) !== cap(l))) b.push(x.k + ' the phone line and the pace differ: ' + l + ' / ' + pc.t); }); }); return b; }
/* W: the wait after a set (`wait_s`, `n`, `deg`, `hx`): what the layer counts is what the card says, and every rule for the rods or HX SPLIT has it */
function waits(L) { var b = [], IL = RD.InstructorLayer; L.forEach(function (x) { x.s.do.forEach(function (d, i) { var t = d.t + ' ' + (d.line || ''), move = /\b(INSERT|WITHDRAW)\b|(?:raise|lower) Cooler flow/i.exec(d.t);
  if (d.when && !d.fix && move && !d.hold && d.n == null && d.deg == null) b.push(x.k + ' a rule moves something and has no `n` and no `deg`: ' + d.t);
  if (d.n != null) { var m = /(\d+) times|for (\d+) steps|Cooler flow by (\d+)|\b(once|twice)\b/.exec(d.t), k = m && +(m[1] || m[2] || m[3] || { once: 1, twice: 2 }[m[4]]); if (k !== Math.abs(d.n) || /INSERT|lower Cooler flow/.test(d.t) !== d.n < 0) b.push(x.k + ' counts ' + d.n + ', says: ' + d.t); }
  if (d.deg != null && !(d.deg ? t.indexOf('+' + d.deg.toFixed(1)) >= 0 : /above 0|below 0/.test(t))) b.push(x.k + ' counts from ' + d.deg + ', says: ' + t);
  if ((d.n != null || d.deg != null) && !x.s.do[i].still_s) { var w = IL.waitOf(x.s, i); if (x.s.do.indexOf(w) < 0) b.push(x.k + ' nothing counts the wait after: ' + d.t); }
  if (d.wait_s) { var q = /[Ww]ait (a|one|\d+) plant-minutes?/.exec(t), l = q || /(once a plant-minute)/.exec(t), s = q ? (/^\d/.test(q[1]) ? 60 * q[1] : 60) : 60; if (l && s !== d.wait_s) b.push(x.k + ' counts ' + d.wait_s + ' plant-seconds, says: ' + t); } }); }); return b; }
/* R: the outline stands on the control the marked line names, and not before its cue (test/ckl_ring.js). The first two are what a player saw before 2026-12-26 */
function ring(L) { return require('./ckl_ring.js').sweep(RD, L).map(function (r) { return r[0] + ' ' + r[4] + ': ' + r[1]; }); }
var L = pool();
function at(l, id, n) { var x = l.filter(function (q) { return q.p.id === id && q.i === n - 1; })[0]; if (!x) throw new Error('no short step ' + id + ' ' + n); return x; }
function LP(l, n) { return at(l, 'pwr_lower_power', n); }
function act(x, words) { var d = x.s.do.filter(function (q) { return q.t.indexOf(words) >= 0; })[0]; if (!d) throw new Error(x.k + ' has no action "' + words + '"'); return d; }
ck('there are short steps to read', L.length >= 5, L.map(function (x) { return x.k + ': ' + S.words(S.face(x.s)); }).join(', '));
var SHOULD = ['If you insert more than 40 steps in a row, low pressure trips the reactor.', 'You must hold Steam pressure under 1035 psi.', 'Never tap INSERT more than 5 times in one minute.', 'Then turn Load rate down to 1.',
  'Avoid Coolant temp below 540 °F.', 'To finish, reduce Load rate to 1 MW/min.', 'Stop INSERT when Primary pressure reads 1900 psi.', 'If Coolant temp reads 577 °F or more, tap INSERT 3 times and hold Load at 75.'];
(function () { var b = ring(L); ck('the outline stands on the control the marked line names, and not before its cue', !b.length, b.slice(0, 6).join(' | '));
  var red = function (n, id, step, words, f) { var m = pool(), x = at(m, id, step); f(x, x.s.do.filter(function (d) { return d.t.indexOf(words) >= 0; })[0]); var r = ring(m); ck('   red when broken: ' + n, r.length > 0, r[0]); };
  red('Startup 11 asks for WITHDRAW, INSERT is ringed', 'pwr_startup', 11, 'tap WITHDRAW once', function (x, d) { delete d.hl; });
  red('Pressure Control 2 rings OFF while it asks for MANUAL', 'pwr_pressure_control', 2, 'The spray is off', function (x, d) { delete d.hl; });
  red('Pressure Control 2 rings OFF before 2200 psi', 'pwr_pressure_control', 2, 'The spray is off', function (x) { delete x.s.accs[1].hl_when; });
  red('Startup 13 rings Feed by hand before 1.5 %', 'pwr_startup', 13, '1.5 %', function (x, d) { delete d.hl_when; });
  var pc = at(L, 'pwr_pressure_control', 2).s, OFF = 'Pressurizer Spray — Off', MAN = 'Pressurizer Spray — Manual', want = ['', OFF, OFF, '', '', MAN, '', ''].join('|'), R = require('./ckl_ring.js'), src = require('fs').readFileSync(path.join(__dirname, '..', 'ui', 'app.js'), 'utf8');
  var got = R.cue(RD, pc).join('|'), calls = function (s) { return /function renderChecklist\(s, ck\) \{\n    cklCueClock\(s\);/.test(s) && /function applySave[\s\S]{0,900}cklCueClock\(null\);/.test(s); };
  ck('Pressure Control 2: OFF is ringed at 2200 psi, and not after a Rewind, a loaded save or a second MANUAL until 2200 comes again', got === want && calls(src), got);
  [['the cue outlives a Rewind and a save', 'cklSnap.metadata.timeline_epoch))) cklWhenLatch', 'cklSnap.metadata.timeline_epoch))) var none'],
   ['a save from later on keeps the cue', ' || s.metadata.timeline_epoch !== cklSnap.metadata.timeline_epoch', ''], ['the cue outlives the line it belongs to', "if (at !== cklWhenAt) {", "if (false) {"]].forEach(function (q) { var s2 = src.replace(q[1], q[2]); if (s2 === src) throw new Error('the injection changes nothing'); var r = R.cue(RD, pc, s2).join('|'); ck('   red when broken: ' + q[0], r !== want, r); });
  var ta = at(L, 'pwr_startup', 11).s, tk = { procedure_id: 'x', step_index: 0, accs: [{ met: true }, {}, {}], do_met: [false, true], when_on: ta.do.map(function (d) { return /tap WITHDRAW once/.test(d.t); }) }, ti = tk.when_on.indexOf(true); tk.do_tap = { i: ti, n: 3, done: 1, dir: -1 };
  ck('a set of taps under way rings its own direction', R.rings(RD, function () { return true; })(ta, tk).join() === 'Insert');
  /* critic of 1.12.0-rc3: at the peak the rate reads exactly 0, and the line went on asking for WITHDRAW with the rods at 627 */
  var out = at(L, 'pwr_hold_power', 3).s.accs.filter(function (q) { return q.overtaken; })[0].overtaken, down = function (o, rate) { var v = { control_bank_steps: 627, tavg_c: 302, tavg_rate_ind_c_per_hr: rate }; return [o].concat(o.and).every(function (w) { var x = v[w.p]; return w.op === '>=' ? x >= w.v : w.op === '<=' ? x <= w.v : w.op === '<' ? x < w.v : x > w.v; }); };
  ck('Hold Full Power 3 stands down with the rods out and the water at its peak, not while it still warms', down(out, 0) && down(out, -1) && !down(out, 1));
  red('Startup 15 rings AUTO before it is yellow', 'pwr_startup', 15, 'turns yellow', function (x, d) { delete d.hl_when; });
})();
var SEEN = [];
[['the face of every short step is within ' + LIMIT + ' words (or its listed allowance)', words, function (x) { LP(x, 2).s.do[1].t += ' and then read the whole of this extra sentence as well, please, and after it one more that says nothing the player needs'; }],
 ['every row has a short tick, an action, and no hidden ask', rows, function (x) { LP(x, 3).s.accs[1].ask = 'Leave Load alone.'; }],
 ['...a row no action covers is noticed', rows, function (x) { LP(x, 2).s.do[0].rows.pop(); }],
 ['the numbers the player reads are the numbers the grading uses', numbers, function (x) { var d = act(LP(x, 2), 'Bring Coolant temp'); d.t = d.t.replace('577', '587'); }],
 ['...a moved threshold is noticed', numbers, function (x) { LP(x, 3).s.accs[2].v += 1; }],
 ['...a moved Load is noticed', numbers, function (x) { LP(x, 4).s.do[1].t = LP(x, 4).s.do[1].t.replace('30', '35'); }],
 ['no order and no limit is only behind More', hidden, function (x) { LP(x, 2).s.learn += ' Tap INSERT 9 times if Control rods read above 600.'; }],
 ['...an action moved off the face is noticed', hidden, function (x) { LP(x, 5).s.learn += ' If the card reads ARMED, press AUTO.'; LP(x, 5).s.do.pop(); }],
 ['...a listed sentence whose number changed is noticed', hidden, function (x) { LP(x, 3).s.learn = LP(x, 3).s.learn.replace('1775', '1875'); }],
 ['every step has its text for "More information", and it repeats no action, check, alarm or waiting time', repeats, function (x) { LP(x, 2).s.learn += ' ' + LP(x, 2).s.do[1].t; }],
 ['...a check', repeats, function (x) { LP(x, 3).s.learn += ' You see ' + LP(x, 3).s.accs[0].tick + ' and ' + LP(x, 3).s.accs[1].tick + '.'; }],
 ['...an alarm name', repeats, function (x) { LP(x, 3).s.learn += ' Pressurizer Pressure Low may come.'; }],
 ['...the time the step takes', repeats, function (x) { LP(x, 3).s.learn += ' All of it needs about 7 plant-minutes.'; }],
 ['...an order', repeats, function (x) { LP(x, 3).s.learn += ' Watch the water.'; }],
 ['...a step without the text', repeats, function (x) { delete LP(x, 3).s.learn; }],
 ['no action says the time that stands beside the checks', timed, function (x) { LP(x, 3).s.do[0].t += ' It takes about 7 plant-minutes.'; }],
 ['...a pace taken off the face is noticed', hidden, function (x) { var d = act(LP(x, 2), 'tap INSERT'); d.t = d.t.replace(' 3 times', ''); d.line = ''; LP(x, 2).s.do.pop(); }],
 ['every reading an action or a More line watches is one the layer can read', readable, function (x) { LP(x, 4).s.more_if[1].p = 'sg_pressure_mpa'; }],
 ['...and an unreadable `until` is noticed', readable, function (x) { LP(x, 4).s.do[1].until.p = 'load_typed_mwe'; }],
 ['a kept limit that holds Continue is named by the marked action and by the one line', kept, function (x) { LP(x, 2).s.do.shift(); LP(x, 2).s.do[2].rows.push(6); }],
 ['the taps on the face are the taps of the measured route', taps, function (x) { var d = act(LP(x, 2), 'tap INSERT'); d.t = d.t.replace('3 times', '30 times'); }],
 ['no short step carries a field the form does not draw', lost, function (x) { LP(x, 2).s.accs[2].ask_1m = 'Hold until {stop}.'; }],
 ['...a new step field is noticed', lost, function (x) { LP(x, 3).s.story = { did: 'x' }; }],
 ['...a speed change while the rods move with no line saying so', lost, function (x) { LP(x, 3).s.moving_speed = 5; }],
 ['the expected alarms are alarms of the board, each once, with a reason that reads on from its time', alarmList, function (x) { LP(x, 3).s.alarms[0].id = 'tea_high'; }],
 ['...an alarm with no reason is noticed', alarmList, function (x) { delete LP(x, 3).s.alarms[0].why; }],
 ['...a caution marked keeps_speed is noticed: it never drops the clock', alarmList, function (x) { at(x, 'pwr_heatup', 9).s.alarms.filter(function (e) { return e.id === 'accum_aligned'; })[0].keeps_speed = true; }],
 ['...an alarm named in a note is noticed', alarmList, function (x) { LP(x, 2).s.learn += ' You may see an alarm: Pressurizer Pressure Low.'; }],
 ['every action fits the three lines of a phone 360 px wide, and no action is only "Press Enter."', twoLines, function (x) { LP(x, 2).s.do[1].t = 'Once a plant-minute, if Coolant temp still reads 577 °F or more after that, tap INSERT 3 times, wait until the rods stand still and Startup rate reads 0, and then read Coolant temp again.'; }],
 ['..."Press Enter." on its own is noticed', twoLines, function (x) { LP(x, 1).s.do.push({ t: 'Press Enter.', rows: [0] }); }],
 ['the first of the actions marked together does the job of the row', first, function (x) { at(x, 'pwr_startup', 8).s.do.unshift({ t: 'Check SLOW is lit.', rows: [0] }); }],
 ['..."close the window" ahead of the rods is noticed', first, function (x) { var d = at(x, 'pwr_startup', 12).s.do; d.unshift(d.filter(function (q) { return /^Close/.test(q.t); })[0]); }],
 ['...a More line that says what was true only when it appeared', lost, function (x) { LP(x, 4).s.more_if[1].say = 'Steam pressure is high. More says why.'; }],
 ['a rule says the number the layer reads, off a gauge or a control, and its phone line says how many taps and how long to wait', ruleWords, function (x) { act(at(x, 'pwr_raise_power', 3), 'hold WITHDRAW').when.v = -1.111; }],
 ['...a `hold` rule that lets go at another number than its own', ruleWords, function (x) { var d = act(at(x, 'pwr_raise_power', 4), 'hold WITHDRAW'); d.t = d.t.replace('reads above +2.0', 'reads above +3.0'); }],
 [ '...a `hold` rule that lets go at the number that starts it', ruleWords, function (x) { var d = act(at(x, 'pwr_raise_power', 4), 'hold WITHDRAW'); ['t', 'line'].forEach(function (k) { d[k] = d[k].replace('reads above +2.0', 'reads above 0.0'); }); d.when.off = 0.05 / 1.8; }],
 ['the wait after a set counts what the card says', waits, function (x) { at(x, 'pwr_startup', 11).s.do.filter(function (d) { return d.wait_s; })[0].wait_s = 300; }],
 ['...a rule with another number of taps than it says', waits, function (x) { act(LP(x, 3), 'tap INSERT').n = -3; }],
 ['...a rule that starts no wait', waits, function (x) { delete act(at(x, 'pwr_raise_power', 4), 'hold WITHDRAW').hold; }],
 ['...a rule on the true state is noticed', ruleWords, function (x) { act(at(x, 'pwr_raise_power', 3), 'hold WITHDRAW').when.p = 'boron_mixed_ppm'; }],
 ['...a phone line that does not say to let go is noticed', ruleWords, function (x) { var d = act(at(x, 'pwr_raise_power', 4), 'hold WITHDRAW'); d.line = d.line.replace(/, then let go\./, '.'); }],
 ['...a phone line without the reading to stop at is noticed', ruleWords, function (x) { var d = act(at(x, 'pwr_raise_power', 4), 'hold WITHDRAW'); d.line = d.line.replace(/ until .*$/, '.'); }],
 ['...a phone line with the other button is noticed', ruleWords, function (x) { var d = act(at(x, 'pwr_hold_power', 2), 'hold INSERT'); d.line = d.line.replace('INSERT', 'WITHDRAW'); }],
 ['...the WITHDRAW taps too', taps, function (x) { var d = act(LP(x, 5), 'Cooldown rate'); d.t = d.t.replace('5 times', '15 times'); }],
 ['...a pace taken off the face stops the route that plays it', taps, function (x) { LP(x, 2).s.do = LP(x, 2).s.do.filter(function (d) { return !d.pace; }); }],
 ['...Coolant temp: a rule that turns a degree off its words is noticed', ruleWords, function (x) { act(LP(x, 3), 'tap INSERT').when[0].v -= 5 / 9; }],
 ['...Startup rate too', ruleWords, function (x) { act(at(x, 'pwr_startup', 11), 'tap INSERT').when.v = 0.035; }],
 ['...a rule that waits longer than its heading says is noticed', ruleWords, function (x) { act(at(x, 'pwr_startup', 11), 'tap INSERT').still_s = 300; }],
 ['...Cooldown rate "below" too', ruleWords, function (x) { act(at(x, 'pwr_cooldown', 11), 'lower Cooler flow').when.v = -47.5; }],
 ['...and Cooldown rate "above"', ruleWords, function (x) { act(at(x, 'pwr_cooldown', 11), 'raise Cooler flow').when.v = -28.5; }]].forEach(function (c) {
  var bad = c[1](L), first = SEEN.indexOf(c[1]) < 0; SEEN.push(c[1]); if (first) ck(c[0], !bad.length, bad.join('\n        '));
  /* red means a complaint the clean pool does not have: a step still being written must not make every injection look noticed */
  var m = pool(), red = []; try { c[2](m); red = c[1](m).filter(function (q) { return bad.indexOf(q) < 0; }); } catch (e) { red = []; console.log('        the injection stopped: ' + e.message); } ck('   red when broken: ' + c[0].replace(/^\.\.\./, ''), red.length > 0, red[0]); });
var missed = SHOULD.filter(function (t) { var m = pool(); LP(m, 2).s.learn += ' ' + t; return !hidden(m).some(function (q) { return q.indexOf(t) >= 0; }); }); ck('eight limits written behind More are each reported', !missed.length, missed.join(' | '));
/* the SG PRESS line shows when the board reads high and not when it reads normal */
(function () { var st = LP(L, 4).s, il = plant(LP(L, 4).p), sn = JSON.parse(JSON.stringify(il._lastSnapshot)), q = st.more_if.filter(function (m) { return /Steam pressure/.test(m.say); })[0], a = il._grade(sn, q).met; sn.instruments.steam_pressure = 7.3; ck('"Steam pressure is high" shows at 1059 psi (7.30 MPa) and not at the start', !a && il._grade(sn, q).met === true); })();
/* 12: on a live plant at startup 8, SOURCE RANGE put at 2.1e4 for a moment and back at 1.0e4 */
(function () {
  var run = function (br) {
    var v = new RD.SimulationService({ seed: 42 }), o = {}; v.handleCommand({ action: 'reset', plant_id: 'pwr2', initial_state: 'hot_zero_power' }); v.handleCommand({ action: 'start_checklist', procedure_id: 'pwr_startup' }); v.running = true;
    var il = v.instructor, go = function (n) { for (var k = 0; k < n; k++) v.tick(); }, on = function () { return !!(il.getSnapshotBlock().checklist.more_on || [])[0]; }, sr = function (x) { v.handleCommand({ action: 'set_instrument_failure', instrument_id: 'source_range', mode: x ? 'stuck' : 'none', value: x }); go(3); };
    if (br) br(il); go(5); il.checklist.idx = 7; il.checklist.accsState = null; go(3); v._pushCheckpoint(); o.before = on(); sr(21000); o.shown = on(); sr(10000); o.kept = on();
    var sv = JSON.parse(JSON.stringify(il.saveState())); il.loadState(sv); o.loaded = on(); delete sv.checklist.more_on; il.loadState(sv); o.old = on(); sr(21000); sr(10000);
    v._rewind(1, 'full', true); go(2); o.rewound = on(); sr(21000); sr(10000); il._checklistCheckOff ? il._checklistCheckOff('manual') : (o.no = 1); go(2); o.next = on(); return o; };
  var good = function (o) { return !o.before && o.shown && o.kept && o.loaded && !o.old && !o.rewound && !o.next && !o.no; }, a = run();
  ck('a `more_if` line, once shown, stays when the gauge falls back and through a save; an old save, a Rewind and a new step start without it', good(a), JSON.stringify(a));
  [['the line follows the gauge', function (il) { il._moreShown = function () { return this._shortReads('more_if', null); }; }], ['nothing takes it down', function (il) { var up = false, f = il._moreShown; il._moreShown = function () { var r = f.call(this); up = up || !!(r && r[0]); return [up]; }; }]].forEach(function (q) {
    var o = run(q[1]); ck('   red when broken: ' + q[0], !good(o), JSON.stringify(o)); }); })();
/* ...and a route's player reads the line only while it is drawn */
(function () { var p = JSON.parse(JSON.stringify(LP(L, 4).p)), up = false; V.apply(p, function (i, j) { return up && i === 3 && j === 1; }); var r = p.steps[3].accs[0], a = r.note; up = true; var b = r.note, says = function (t) { return /If Steam pressure/.test(t); };
  ck('a route reads a More line only while it is drawn', !says(a) && says(b) && !/Steam dump card/.test(b), a + ' | ' + b); })();
/* THE PLANT LOWERED THE LOAD (Raise Power 3 and 4): the line comes only when the number had been typed in this step and is gone, and it is the one marked action then */
(function () { var P = L.filter(function (x) { return x.p.id === 'pwr_raise_power'; })[0].p, find = function (i) { return P.steps[i].do.findIndex(function (d) { return /The plant lowered Load/.test(d.t); }); };
  var run = function (i, mw, brk) { var il = plant(P), c = il.checklist, keep = [c.idx, c.didOn, il._whenSt, il._lastSnapshot], sn = JSON.parse(JSON.stringify(il._lastSnapshot)), k = find(i), d = P.steps[i].do[k], a = d.after_done, r = [];
    c.idx = i; il._lastSnapshot = sn; if (brk) delete d.after_done;
    [[mw - 10, false], [mw, true], [mw - 5, true], [mw, true], [0, true]].forEach(function (q) { sn.control_state.load_cmd_mwe = q[0]; c.didOn = { idx: i, ever: P.steps[i].do.map(function (x) { return q[1] && !!x.until && x.until.p === 'load_cmd_mwe'; }) }; il._whenSt = null; r.push(il._shortWhenRead()[k] ? 1 : 0); });
    c.idx = keep[0]; c.didOn = keep[1]; il._whenSt = keep[2]; il._lastSnapshot = keep[3]; if (brk) d.after_done = a; return r.join(''); };
  var a = run(2, 90) + ' ' + run(3, 100), on = P.steps[3].do.map(function (d, i) { return i === find(3) || /^If ΔREF.*hold INSERT/.test(d.t); });
  ck('"The plant lowered Load" shows after the typed number is gone, never before it was typed, nor after a turbine trip (Load 0)', a === '00100 00100', a);
  ck('   red when broken: without `after_done`', run(3, 100, true) !== '00100', run(3, 100, true));
  ck('...and it is then the marked action, before "Type 100 in Load"', S.now(P.steps[3], 2, P.steps[3].do.map(function () { return false; }).map(function (x, i) { return i < 3; }), on).join() === String(find(3)), S.now(P.steps[3], 2, [true, true, true], on).join()); })();
/* CONTINUE IS NEVER DARK WITHOUT A ROW THAT SAYS WHY: every combination of rows met and rows the board reads right now (4 to the power of the rows) */
function dark(L, ticks) { var b = [], n = 0; L.forEach(function (x) { var N = x.s.accs.length;
  for (var m = 0; m < 1 << N; m++) for (var w = 0; w < 1 << N; w++) { n++;
    var avs = x.s.accs.map(function (e, i) { return { met: !!(m >> i & 1) }; }), now = x.s.accs.map(function (e, i) { return !!(w >> i & 1); }), t = ticks(x.s, avs, now), k = S.nextRow(x.s, avs);
    if (t.length > 4) b.push(x.k + ' draws ' + t.length); if (k < 0) { if (t.some(function (y) { return !y.met; })) b.push(x.k + ' all met, one drawn open'); continue; }
    if (!t.some(function (y) { return !y.met && !y.wait && (x.s.accs[y.row].tick === x.s.accs[k].tick); })) b.push(x.k + ' met ' + m.toString(2) + ' now ' + w.toString(2) + ': row ' + k + ' holds Continue, not drawn');
    x.s.accs.forEach(function (e, i) { if (e.keep && t.some(function (y) { return y.row === i; }) && (avs[i].met || (now[i] && i !== k))) b.push(x.k + ' draws the kept limit ' + i + ' while it is met'); });
    if (b.length > 3) return; } }); dark.n = n; return b; }
var t0 = S.ticks(LP(L, 2).s, [], []).map(function (y) { return LP(L, 2).s.accs[y.row].tick; }); ck('step 2 opens with four rows that name Output once', t0.length === 4 && t0.filter(function (t) { return /Output/.test(t); }).length === 1, t0.join(' | '));
var dk = dark(L, S.ticks); ck('Continue is never dark without a drawn row saying why, and at most four rows are drawn', !dk.length, dk[0] || dark.n + ' combinations');
[['a kept limit hidden whenever the board meets it', function (s, a, w) { return S.ticks(s, a, w).filter(function (y) { return !(s.accs[y.row].keep && w[y.row]); }); }],
 ['the first four rows, whatever holds Continue', function (s, a, w) { return S.ticks(s, a, w, 99).slice(0, 4); }], ['no cap', function (s, a, w) { return S.ticks(s, a, w, 99); }]].forEach(function (q) {
  var r = dark(pool(), q[1]); ck('   red when broken: ' + q[0], r.length > 0, r[0]); });
/* THE TEN-STEP RAISE POWER, FROZEN (2026-12-24: the shipped card has five steps). The checks below set readings by hand against its numbers, its rows and its `turn` rule, to test how the layer counts taps,
 * waits and steadies a gauge. The shipped card has its own checks under "THE SHIPPED RAISE POWER". `withTen(fn)` runs fn with the frozen card in the pool, for a live service that opens it by id */
var TEN = require('./fixtures/raise_power_ten_steps.json');
function withTen(fn) { var P = RD.MANUAL_PROCEDURES.pwr2, i = P.findIndex(function (p) { return p.id === 'pwr_raise_power'; }), was = P[i]; P[i] = TEN; delete SNAP.pwr_raise_power; try { fn(); } finally { P[i] = was; delete SNAP.pwr_raise_power; } }
/* PLAY-TEST OF RC36 (2026-12-24), on the live layer, the readings set by hand: a rule that waits for ΔREF to turn, a set counted by its taps, a boron number that must go down */
(function () {
  var pr = TEN, now5 = RD.MANUAL_PROCEDURES.pwr2.filter(function (p) { return p.id === 'pwr_raise_power'; })[0], hp = RD.MANUAL_PROCEDURES.pwr2.filter(function (p) { return p.id === 'pwr_hold_power'; })[0], base = JSON.stringify(plant(pr)._lastSnapshot), IP = RD.InstructorLayer.prototype, st = pr.steps[3], ALL = st.do.map(function () { return true; });
  var W = st.do.map(function (d, i) { return d.turn ? i : -1; }).filter(function (i) { return i >= 0; })[0];
  function snap(t, D, bank) { var s = JSON.parse(base); s.metadata.sim_time = t; s.metadata.time_acceleration = 1; s.instruments.tavg_tref_dev = D / 1.8; s.control_state.load_cmd_mwe = s.control_state.load_target_mwe = 15; s.control_state.rod_groups.forEach(function (g) { if (g.id === 'control_rods') g.steps = bank; }); return s; }
  function layer() { var il = Object.create(IP); il.checklist = { proc: pr, procedure_id: pr.id, idx: 3, complete: false, accsState: st.accs.map(function (e, i) { return { met: i < 5 }; }) }; return il; }
  function pass1(il, t, D, bank) { var s = il._lastSnapshot = snap(t, D, bank || 507); il._waitTick(s); var on = il._shortWhen(), w = il._doWait(), tp = il._doTap(); return { on: on, tap: tp, line: S.lineAct(st, 5, { when_on: on, do_met: ALL, accs: [], do_wait: w, do_tap: tp }) }; }
  /* ΔREF as measured hands off: down to −14.8 °F at 200 s, back in the band at 420 s, with the gauge's noise */
  var seed = 7; function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; } function noise() { return 0.31 * Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd()); }
  function lit() { var il = layer(), at = null; for (var t = 0; t < 420 && at == null; t++) if (pass1(il, t, (t < 200 ? -14.8 * t / 200 : -14.8 + (t - 200) * 0.065) + noise()).on[W]) at = t; return at; }
  var a = lit(); ck('ΔREF falling to −14.8 °F, on a noisy gauge: the WITHDRAW rule is dark until ΔREF has turned', a >= 200 && a < 240, 'lit at ' + a + ' s, lowest at 200 s');
  var k = IP._turned; IP._turned = function () { return true; }; a = lit(); IP._turned = k; ck('   red when broken: the rule does not wait for the turn', !(a >= 200), 'lit at ' + a + ' s');
  var flat = layer(), f = null; for (var t = 0; t < 200 && f == null; t++) if (pass1(flat, t, -6 + noise()).on[W]) f = t; ck('ΔREF that settles low and does not come back by itself is asked for within two plant-minutes', f != null && f <= 120, 'lit at ' + f + ' s');
  /* the taps, while the clock is paused, so before a rod has moved */
  function set() { var il = layer(), o = []; for (var t = 0; t < 140; t++) var p = pass1(il, t, -4); o.push(p.line); for (var n = 0; n < 4; n++) { il._tapSeen({ action: 'rod_nudge', group_id: 'control_rods', steps: 1 }); o.push(pass1(il, 139, -4).line); }
    for (t = 140; t < 150; t++) p = pass1(il, t, -4, 507 + Math.min(4, (t - 139) / 2)); o.push(p.line); return o; }
  var T4 = function (n) { return 'Tap WITHDRAW 4 times: ' + n + ' of 4.'; }, ok = function (o) { return o.slice(0, 4).join() === [0, 1, 2, 3].map(T4).join() && /^Wait a plant-minute/.test(o[4]) && /^Wait a plant-minute/.test(o[5]); };
  var o = set(); ck('the lit order says its number, counts each tap before the rods have moved, and goes out with the last', ok(o), o.join(' | ')); k = IP._tapSeen; IP._tapSeen = function () {}; o = set(); IP._tapSeen = k; ck('   red when broken: the taps are not counted', !ok(o), o.join(' | '));
  /* a layer with one line of it changed, for the checks that must fail without that line */
  function with_(from, to, fn) { var fs = require('fs'), src = fs.readFileSync(require('path').join(__dirname, '../layers/instructor_layer.js'), 'utf8'), keep = Object.assign({}, RD), was = IP, r; if (src.split(from).length !== 2) throw new Error('not once in the layer: ' + from);
    require('vm').runInThisContext(src.replace(from, function () { return to; })); IP = RD.InstructorLayer.prototype; try { r = fn(); } finally { IP = was; Object.assign(RD, keep); } return r; }
  /* cold for 150 s before LOAD is typed: the low of that time says nothing about the fall after it (critic, 2026-12-24: WITHDRAW lit at −5.3 °F, ΔREF went on to −9.1) */
  function early() { var il = layer(), at = null; for (var t = 0; t < 420 && at == null; t++) { var s = il._lastSnapshot = snap(t, (t < 150 ? -3 : t < 350 ? -3 - 11.8 * (t - 150) / 200 : -14.8 + (t - 350) * 0.065) + noise(), 507); if (t < 150) s.control_state.load_cmd_mwe = s.control_state.load_target_mwe = 10; il._waitTick(s); if (il._shortWhen()[W] && t >= 155) at = t; } return at; }
  a = early(); ck('cold before Load is typed: the WITHDRAW rule still waits for the turn after it', a >= 350 && a < 390, 'lit at ' + a + ' s, lowest at 350 s'); a = with_('L && L.ld != null && L.ld !== ld', 'false', early); ck('   red when broken: the low from before the load counts', !(a >= 350), 'lit at ' + a + ' s');
  /* the count is over and ΔREF gets to the band by itself within a plant-minute: no second set, and the line says what it waits for */
  function water() { var il = layer(), o = [], n; for (var t = 0; t < 140; t++) pass1(il, t, -4); for (n = 0; n < 4; n++) il._tapSeen({ action: 'rod_nudge', group_id: 'control_rods', steps: 1 }); for (; t < 300; t++) { var l = pass1(il, t, -4 + (t - 140) * 0.022, 507 + Math.min(4, (t - 139) / 2)).line; if (l !== o[o.length - 1]) o.push(l); } return o; }
  var MORE = 'ΔREF is still moving the right way. Leave the rods alone for now.', wok = function (o) { return o.indexOf(MORE) > 0 && !o.some(function (l) { return /^Tap /.test(l); }); }, o2 = water(), tail = function (o) { return o.slice(-3).join(' | '); };
  ck('after the count, ΔREF on its way back by itself: no second set, and the line says so', wok(o2), tail(o2)); o2 = with_('if (t - W.m >= need && t - W.m < 3 * need && W.on && off0 > 0 && pace0 * 60 >= off0) return;', '', water); ck('   red when broken: the water is not waited for', o2.some(function (l) { return /^Tap /.test(l); }), tail(o2));
  o2 = with_('more: W.t - W.m >= e.wait_s', 'more: false', water); ck('   red when broken: the count stands at 60 of 60', !wok(o2), tail(o2));
  /* a held button sends one command and the rods travel: the set is counted by the steps they move */
  function held() { var il = layer(), o = []; for (var t = 0; t < 140; t++) pass1(il, t, -4); for (; t < 150; t++) { var l = pass1(il, t, -4, 507 + Math.min(4, t - 139)).line; if (l !== o[o.length - 1]) o.push(l); } return o; }
  var hok = function (o) { return o.slice(0, 3).join() === [1, 2, 3].map(T4).join() && /^Wait a plant-minute/.test(o[3]); }; o2 = held(); ck('WITHDRAW held: the set is counted by the steps the rods move', hok(o2), o2.slice(0, 5).join(' | '));
  o2 = with_('if (W.tap && !d.hx) W.tap.done = Math.max(', 'if (false) W.tap.done = Math.max(', held); ck('   red when broken: the travel is not counted', !hok(o2), o2.slice(0, 5).join(' | '));
  /* the climb of the shipped card: every step with a rod rule says when to leave the rods alone, and none waits for ΔREF to turn. The words and the flag agree */
  var words = function () { return now5.steps.slice(2, 5).map(function (s) { var r = s.do.filter(function (d) { return /hold WITHDRAW/.test(d.t); })[0], all = s.do.map(function (d) { return d.t; }).join(' '); return !!r && !r.turn && !/no longer falling/.test(r.t) && /(?:[Kk]eep|keep it) (?:ΔREF )?between [−+]?\d\.0 and \+\d\.0/.test(all) && /leave the rods alone/i.test(S.BAND.in); }).join(); };
  a = words(); ck('Raise Power 3 to 5 say when to leave the rods alone', a === 'true,true,true', a); var pc = now5.steps[3].do.filter(function (d) { return d.band; })[0], pt = pc.t; pc.t = 'Wait for OUTPUT.'; a = words(); pc.t = pt; ck('   red when broken: a step without that line', a === 'true,false,true', a);
  /* lowered means lowered */
  function boron(drop) { var L2 = []; [['set_auto_setpoint', 867], ['set_auto_setpoint', 845]].forEach(function (q) { var v = new RD.SimulationService({ seed: 42 }); v.handleCommand({ action: 'reset', plant_id: 'pwr2', initial_state: hp.from }); v.handleCommand({ action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 857 }); v.handleCommand({ action: 'start_checklist', procedure_id: hp.id }); v.running = true;
    var c = v.instructor.checklist, i = hp.steps[0].accs.length - 1, e = c.proc.steps[0].accs[i], was = e.drop; if (!drop) delete e.drop; for (var j = 0; j < 10; j++) v.tick(); v.handleCommand({ action: q[0], channel_id: 'boron_conc', value: q[1] }); for (j = 0; j < 20; j++) v.tick(); L2.push(!!c.accsState[i].met || c.idx > 0); e.drop = was; }); return L2.join(); }
  a = boron(true); ck('Hold Power 1: the Boron number raised does not tick "lowered 10 ppm", lowered does', a === 'false,true', a); a = boron(false); ck('   red when broken: any press of the box ticks it', a !== 'false,true', a);
  /* ...and the number it started from is saved: typed while paused, saved, loaded. An older save has no such number and still loads */
  function saved(how) { var v = new RD.SimulationService({ seed: 42 }), i = hp.steps[0].accs.length - 1; v.handleCommand({ action: 'reset', plant_id: 'pwr2', initial_state: hp.from }); v.handleCommand({ action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 857 }); v.handleCommand({ action: 'start_checklist', procedure_id: hp.id }); v.running = true; for (var j = 0; j < 10; j++) v.tick();
    v.running = false; v.handleCommand({ action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 845 }); if (v.instructor.checklist.accsState[i].met) throw new Error('met before the save'); var sv = JSON.parse(JSON.stringify(v.saveState())), c = sv.instructor_state || sv.instructor; if (how === 'old') delete c.checklist.accs_open; var w = v;
    if (how === 'rewind') { v._pushCheckpoint(); v.handleCommand({ action: 'rewind', steps: 1, exact: true }); } else { w = new RD.SimulationService({ seed: 42 }); w.handleCommand({ action: 'reset', plant_id: 'pwr2', initial_state: hp.from }); w.loadState(sv); }
    w.running = true; for (j = 0; j < 20; j++) w.tick(); return !!(w.instructor.checklist.idx > 0 || w.instructor.checklist.accsState[i].met); }
  a = [saved('load'), saved('rewind'), saved('old')].join(); ck('Hold Power 1: Boron lowered while paused, then saved and loaded, or rewound: the check is met; an older save still loads', a === 'true,true,false', a);
  a = with_('a.open = cs.accs_open[i];', ';', function () { return [saved('load'), saved('rewind')].join(); }); ck('   red when broken: the starting number is not restored', a === 'false,false', a);
  var bad = function () { var b = []; RD.MANUAL_PROCEDURES.pwr2.forEach(function (p) { p.steps.forEach(function (s, i) { (s.accs || []).forEach(function (e) { if (/\b(?:lowered|raised) \d/.test(e.tick || '') && !e.drop) b.push(p.id + '-' + (i + 1) + ' ' + e.tick); }); }); }); return b; };
  a = bad(); ck('every tick that says "lowered" or "raised" checks the direction', !a.length, a.join(' | ')); var e2 = hp.steps[2].accs, w2 = JSON.stringify(e2), dr = e2.map(function (e) { var d = e.drop; delete e.drop; return d; }), any = bad().length; e2.forEach(function (e, i) { if (dr[i]) e.drop = dr[i]; }); hp.steps[0].accs.forEach(function (e) { if (e.drop) { var d = e.drop; delete e.drop; any = any || bad().length; e.drop = d; } }); ck('   red when broken: a row without its direction', any > 0);
  var pairs = function (L) { var b = []; L.forEach(function (x) { x.s.accs.forEach(function (e, r) { var g = S.live(x.s, r).map(function (i) { return x.s.do[i]; }).filter(function (d) { return !d.fix && !S.isRule(d); }); if (g.length > 1 && !g.some(function (d) { return d.until; }) && g.some(function (d) { return /^If /.test(d.t); })) b.push(x.k + ': ' + g.map(function (d) { return d.t; }).join(' + ')); }); }); return b; };
  var mine = pool().filter(function (x) { return /raise_power|sg_level/.test(x.k); }); a = pairs(mine); ck('Raise Power and Steam Generator Level never mark an "If" beside another action', !a.length, a.join(' | ')); mine[mine.length - 1].s.do.push({ t: 'If the level stays low, press AUTO.', rows: [1] }); ck('   red when broken: an "If" beside the wait', pairs(mine).length > 0);
})();
/* THE RULES ON A LIVE LAYER: the readings are set by hand, a plant-second a pass. `ride(f)` gives which rules were lit, how often that changed, and the line */
withTen(function () {
  var pr = TEN, il0 = plant(pr), base = JSON.stringify(il0._lastSnapshot), seed = 7;
  pr = JSON.parse(JSON.stringify(pr)); pr.steps.forEach(function (q) { (q.do || []).forEach(function (d) { delete d.turn; }); });   /* these checks are on the steadying; `turn` has its own below */
  function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; } function gauss() { return Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd()); }
  function layer(idx) { var il = Object.create(RD.InstructorLayer.prototype); il.checklist = { proc: pr, procedure_id: pr.id, idx: idx, complete: false }; return il; }
  function put(il, t, D, more) { var s = JSON.parse(base); s.metadata.sim_time = t; s.instruments.tavg_tref_dev = D / 1.8; if (il.checklist.idx === 4) more = Object.assign({ load: 30 }, more); Object.keys(more || {}).forEach(function (k) { if (k === 'load') s.control_state.load_cmd_mwe = s.control_state.load_target_mwe = more[k]; else if (k === 'walked') s.control_state.load_target_mwe = more[k]; else if (k === 'bank') s.control_state.rod_groups.forEach(function (g) { if (g.id === 'control_rods') g.steps = more[k]; }); else s.instruments[k] = more[k]; }); il._lastSnapshot = s; return il._shortWhen(); }
  function line(st, row, on, dm) { return S.lineAct(st, row, { when_on: on, do_met: dm || st.do.map(function (d) { return !!d.until; }), accs: [] }); }
  function count(f, secs, dt) { var il = layer(4), was = null, n = 0; for (var t = 0; t < secs; t += dt) { var on = put(il, t, f(t)).join(); if (was !== null && on !== was) n++; was = on; } return n; }
  var st = pr.steps[4], ALL = [true, true], il = layer(4), a = put(il, 10, -5), b2, keepB = RD.InstructorLayer.prototype._shortWhen;
  ck('ΔREF at −5.0: the WITHDRAW rule and the pace are marked, and the closed line is that rule in full', S.now(st, 1, ALL, a).join() === '2,4' && line(st, 1, a) === st.do[2].line, line(st, 1, a));
  a = put(layer(4), 10, 6.2); ck('ΔREF at +6.2 and the load is where it goes: INSERT, not WITHDRAW, whichever check is open', S.now(st, 2, ALL, a).join() === '3,4' && line(st, 2, a) === st.do[3].line && line(st, 1, a) === st.do[3].line, line(st, 2, a));
  a = put(layer(4), 10, 6.2, { walked: 22 }); ck('...while the load is still on its way up, neither: the climb itself cools the water', !S.now(st, 1, ALL, a).length, line(st, 1, a));
  /* a wrong number in LOAD: the line sends the player back to the box, before any rule, though the row for the press is ticked */
  a = put(layer(4), 10, -5, { load: 20 }); b2 = st.do.map(function (d) { return !d.until || d.fix; }); ck('Load 20 typed for 30: the line asks for 30, not for the rods, with Output and with ΔREF open', line(st, 1, a, b2) === st.do[1].t && line(st, 2, a, b2) === st.do[1].t, line(st, 1, a, b2));
  a = put(layer(4), 10, 1); ck('ΔREF in range: no rule is marked, and the line says what is waited for', !S.now(st, 1, ALL, a).length && line(st, 1, a) === 'Wait for this check: OUTPUT 30 MW.' && line(st, 0, a, [false, false]) === st.do[1].t, line(st, 1, a));
  [[0.1, 600], [1, 3600], [3, 3600], [6, 7200]].forEach(function (q) { var w = 0; [-0.5, -0.25, 0, 0.25, 0.5].forEach(function (o) { w = Math.max(w, count(function () { return -1.5 + o + 0.31 * gauss(); }, q[1], q[0]) / (q[1] / 60)); });
    ck('a gauge that sits on the edge with its own noise, read every ' + q[0] + ' plant-seconds: at most one change a plant-minute', w <= 1, w.toFixed(2) + ' a plant-minute'); });
  RD.InstructorLayer.prototype._shortWhen = function () { var s = this._lastSnapshot, self = this; return pr.steps[4].do.map(function (d) { return !!d.when && [].concat(d.when).every(function (q) { return self._grade(s, q).met; }); }); };
  var bare = count(function () { return -1.5 + 0.31 * gauss(); }, 600, 1) / 10; RD.InstructorLayer.prototype._shortWhen = keepB; ck('   red when broken: the bare reading flickers', bare > 1, bare.toFixed(1) + ' a plant-minute');
  il = layer(4); put(il, 100, -5); a = put(il, 101, 3)[2]; put(il, 111, 3); b2 = put(il, 115, 3)[2]; ck('the rule holds through one odd reading and goes when the gauge stays back', a === true && b2 === false);
  il = layer(4); put(il, 100, -5); a = put(il, 40, 1)[2]; ck('a Rewind to an earlier moment starts from the gauge of that moment', a === false);
  il = layer(4); put(il, 100, -5); il.checklist.idx = 9; put(il, 101, 0); il.checklist.idx = 4; a = put(il, 102, 0)[2]; ck('a new step starts from the gauge, not from the last step', a === false);
  var v = new RD.SimulationService({ seed: 42 }); v.handleCommand({ action: 'reset', plant_id: 'pwr2', initial_state: pr.from }); v.handleCommand({ action: 'start_checklist', procedure_id: pr.id }); v.instructor.checklist.idx = 4; v.running = true; v.handleCommand({ action: 'set_speed', value: 10 }); v.handleCommand({ action: 'set_load_target', mwe: 30 });
  var sn; for (var k = 0; k < 4000 && !(sn && sn.instructor.checklist.when_on[2]); k++) sn = v.tick() || sn; var sv = JSON.stringify(v.saveState()), v2 = new RD.SimulationService({ seed: 1 }); v2.loadState(JSON.parse(sv)); v2.running = true; var s2 = v2.tick() || v2.tick();
  ck('a loaded game lights the rule the gauge asks for at once, and the save carries nothing new', !!sn.instructor.checklist.when_on[2] && s2.instructor.checklist.step_index === 4 && s2.instructor.checklist.when_on[2] === true && sv.indexOf('when_on') < 0);
  /* THE WAIT AFTER A SET, on the live layer, 10× (three real seconds are 30 plant-seconds): rods in steps of one, two plant-seconds a tap */
  (function () {
    var run = function (br, taps, gap, after) { var il = layer(4), t = 100, bank = 520, o = { lines: [] }; il._unwait = br;
      var go = function (D) { put(il, t, D, { bank: bank }); var c = il._lastSnapshot; c.metadata.time_acceleration = 10; if (!br) il._waitTick(c); var on = il._shortWhen(); if (!br) on = il._shortWhen(); var w = br ? null : il._doWait(), l = S.lineAct(st, 1, { when_on: on, do_met: ALL, accs: [], do_wait: w }); o.lines.push([t, l]); t += 1; return l; };
      il.checklist.accsState = [{ met: true }, { met: false }]; go(-4); go(-4); o.lit = go(-4);
      for (var k = 0; k < taps; k++) { bank++; var l = go(-4); if (k < taps - 1) for (var g = 1; g < gap; g++) l = go(-4); o.mid = (o.mid || '') + (/^Wait a/.test(l) ? 'w' : 'o'); }
      o.done = go(-4); for (var j = 0; j < 35; j++) l = go(-4); o.min = l; il.checklist.waitOn = il.checklist.waitOn && JSON.parse(JSON.stringify(il.checklist.waitOn)); il._whenSt = null; o.loaded = go(-4);
      for (; j < 70; j++) l = go(after); o.end = l; o.il = il; o.go = go; return o; };
    var isW = function (l) { return /^Wait a plant-minute: \d+ of 60 plant-seconds\.$/.test(l); }, order = st.do[2].line;
    var a = run(false, 4, 2, -3), good = function (a) { return a.lit === order && a.mid === 'ooow' && isW(a.done) && isW(a.min) && isW(a.loaded) && a.end === order; }, tell = function (a) { return [a.mid, a.done, a.min, a.loaded, a.end].join(' | '); };
    ck('after the four taps ΔREF −4.0 asks for, no order is lit: the line counts the plant-minute, also through a save, and then the rule is judged again', good(a), tell(a));
    a = run(false, 4, 2, 0.5); ck('...and with ΔREF back in range nothing is ordered after the count', a.end === 'Wait for this check: OUTPUT 30 MW.', a.end);
    a = run(false, 2, 2, -3); ck('two taps of the four: the order stands for three real seconds, then the count is up', a.mid === 'oo' && a.done === order && isW(a.min), tell(a));
    a = run(false, 4, 25, -3); ck('a player who takes two and a half real seconds a tap is not cut short', a.mid === 'ooow', a.mid);
    var il = a.il; il.checklist.idx = 5; il.checklist.accsState = null; a.go(-4); ck('a new step starts without the wait', !il._doWait()); il.checklist.idx = 4; a = run(false, 4, 2, -3); il = a.il; il.checklist.waitOn.t = 1e6; a.go(-4); ck('...and so does a Rewind to an earlier moment', !il._doWait());
    a = run(true, 4, 2, -3); ck('   red when broken: the order stays lit through the minute', !good(a), tell(a));
    var rows = S.now(st, 1, ALL, [], { i: 2, k: 4, el: 5, need: 60 }); ck('...on the card the count takes the place of the pace, and a needed `fix` still comes first', rows.join() === '4' && S.now(st, 1, ALL, [true], { i: 2, k: 4 }).join() === '0' && S.now(st, 0, [true, false], [], { i: 2, k: 4 }).join() === '1', rows.join());
    /* what five breaks once left green (critic, 2026-12-24), each on its own: a save, HX SPLIT, a tap the wrong way, the fresh judgement, the margin of ΔREF; then L1 and L2 */
    var svc = function (ic, id, idx) { var v = new RD.SimulationService({ seed: 42 }); v.handleCommand({ action: 'reset', plant_id: 'pwr2', initial_state: ic }); v.handleCommand({ action: 'start_checklist', procedure_id: id }); v.running = true; v.instructor.checklist.idx = idx; for (var i = 0; i < 20; i++) v.tick(); return v; }, tk = function (v, n) { var r; for (var i = 0; i < n; i++) r = v.tick() || r; return r.instructor.checklist; };
    var v1 = svc('low_power', 'pwr_raise_power', 4), W1 = v1.instructor.checklist.waitOn; Object.assign(W1, { i: 2, from: W1.v[0] - 4, dir: 1, ask: 4, m: W1.t - 20, on: true }); var v2 = new RD.SimulationService({ seed: 42 }); v2.loadState(JSON.parse(JSON.stringify(v1.saveState()))); v2.running = true; var w2 = tk(v2, 3).do_wait;
    ck('a saved game carries the count: saved at 20 plant-seconds, it goes on from there', !!w2 && w2.i === 2 && w2.el >= 20 && w2.el <= 30, JSON.stringify(w2));
    var v3 = svc('hot_zero_power', 'pwr_cooldown', 10), hx = RD.MANUAL_PROCEDURES.pwr2.filter(function (p) { return p.id === 'pwr_cooldown'; })[0].steps[10].do.map(function (d) { return /raise Cooler flow/.test(d.t); }).indexOf(true); v3.handleCommand({ action: 'set_rhr_hx', pct: 11 }); tk(v3, 4); var sw = v3.instructor._shortWhen; v3.instructor._shortWhen = function () { var r = sw.call(this); if (r) r[hx] = this._whenSt.on[hx] = true; return r; }; tk(v3, 4); v3.handleCommand({ action: 'set_rhr_hx', pct: 14 }); var w3 = tk(v3, 60).do_wait;
    ck('Cooler flow raised by 3 starts the count of 10 plant-minutes', !!w3 && w3.i === hx && w3.need === 600, JSON.stringify(w3));
    var walk = function (f, secs, up) { var il = layer(4), t = 100, bank = 520, l; il.checklist.accsState = [{ met: true }, { met: false }]; for (var k = 0; k < secs; k++) { if (up && up[k]) bank += up[k]; put(il, t++, f(k), { bank: bank }); il._waitTick(il._lastSnapshot); l = S.lineAct(st, 1, { when_on: il._shortWhen(), do_met: ALL, accs: [], do_wait: il._doWait() }); } return l; };
    var bw = walk(function () { return -4; }, 30, { 20: -1, 21: -1, 22: -1, 23: -1 }); ck('INSERT tapped while WITHDRAW is asked for starts no count', bw === order, bw);
    var fr = walk(function (k) { return k < 24 ? -4 : -1.4; }, 100, { 20: 1, 21: 1, 22: 1, 23: 1 }); ck('after the count the rule is judged afresh: at −1.4 it is out, though it was lit before', fr === 'Wait for this check: OUTPUT 30 MW.', fr);
    var mg = walk(function (k) { return k < 20 ? -4 : -1.2; }, 100); ck('ΔREF at −1.2 for a plant-minute: "below −1.5" is out (with a margin of 0.5 °F it stayed lit)', mg === 'Wait for this check: OUTPUT 30 MW.', mg);
    /* L1: Raise Power 9, the water too hot while the WITHDRAW wait runs: three INSERT taps are that order's set */
    var l1 = layer(8), d9 = pr.steps[8].do, iw = d9.map(function (d) { return d.deg === 7; }).indexOf(true), bk = 560, tt = 100, hot, ih = d9.map(function (d) { return /too hot/.test(d.t); }).indexOf(true);
    l1.checklist.accsState = [{ met: true }, { met: true }, { met: false }]; hot = function (b, on) { put(l1, tt++, 4, { load: 95, bank: b }); l1._whenSt.on[ih] = !!on; l1._lastSnapshot.metadata.time_acceleration = 1; l1._waitTick(l1._lastSnapshot); return l1._doWait(); };
    hot(bk); hot(bk); hot(++bk); hot(++bk); var w4 = hot(++bk); hot(bk, 1); hot(--bk, 1); var w5 = hot(--bk, 1), w6 = hot(--bk, 1);
    ck('Raise Power 9: three INSERT taps for water that is too hot, during the WITHDRAW wait, are counted as that order', !!w4 && w4.i === iw && !w5 && !!w6 && w6.i === ih, JSON.stringify([w4, w5, w6]));
    /* L2: Startup 11 asks 2 plant-minutes after a tap, not 4 */
    var ps = RD.MANUAL_PROCEDURES.pwr2.filter(function (p) { return p.id === 'pwr_startup'; })[0], s11 = ps.steps[10], l2 = Object.create(RD.InstructorLayer.prototype), ii = s11.do.map(function (d) { return /tap INSERT once/.test(d.t); }).indexOf(true), b11 = JSON.stringify(plant(ps)._lastSnapshot), bnk = 500, off = null, again = null;
    l2.checklist = { proc: ps, procedure_id: ps.id, idx: 10, complete: false, accsState: [{ met: true }, { met: false }], enterT: 0 };
    for (var q = 0; q < 700 && again == null; q++) { var sx = JSON.parse(b11); sx.metadata.sim_time = 100 + q; sx.instruments.startup_rate = 0.09; sx.control_state.rod_groups.forEach(function (g) { if (/^control/.test(g.id)) g.steps = bnk; }); l2._lastSnapshot = sx; l2._waitTick(sx); var on11 = l2._shortWhen()[ii]; if (on11 && off == null) { off = q; bnk--; } else if (off != null && on11 && !l2._doWait() && q > off + 5) again = q - off; }
    ck('Startup 11: the rule speaks again 2 plant-minutes after the tap, not 4', again != null && again >= 115 && again <= 135, 'lit at ' + off + ' s, again after ' + again + ' s');
  })();
  /* what the player sets has no wait: at 619 with ΔREF low the line asks for LOAD 95, then at once for the boron */
  var s10 = pr.steps[9]; il = layer(9); a = put(il, 10, -3, { load: 100, bank: 619, power_range: 99 }); b2 = put(il, 10, -3, { load: 95, bank: 619, power_range: 99 });
  ck('Raise Power 10 at the top of the rods: Load 95 first, and the moment it is typed the boron', /Type 95 in Load/.test(line(s10, 2, a)) && /lower Boron by 20 ppm once/.test(line(s10, 2, b2)), line(s10, 2, b2));
  var s9 = pr.steps[8]; a = put(layer(8), 10, 4, { load: 95, bank: 623 }); ck('Raise Power 9 with the rods over 619: the INSERT action is for the last check only, so nothing asks for it at 95 MW', S.lineAct(s9, 2, { when_on: a, do_met: [], accs: [] }).indexOf('INSERT') < 0 && /At 100 MW, tap INSERT/.test(S.lineAct(s9, 6, { when_on: a, do_met: [], accs: [] })));
  a = put(layer(9), 10, -3, { load: 100, bank: 600, power_range: 101.2 }); ck('...above 100.5 % the rule that says one tap is the one marked, without the pace', S.now(s10, 2, [], a).join() === '2' && /Tap WITHDRAW once, then/.test(line(s10, 2, a)), line(s10, 2, a));
  var n0 = S.now; S.now = function (s, r, d) { return n0(s, r, d, null); }; ck('   red when broken: rules that never reach the line', line(st, 1, put(layer(4), 10, -5)) !== st.do[2].line); S.now = n0;
});
/* THE SHIPPED RAISE POWER (five steps, 2026-12-24), the readings set by hand: a hold until the reading, INSERT, the line under the range, the boron at the top of the rods, a wrong RATE */
(function () {
  var pr = RD.MANUAL_PROCEDURES.pwr2.filter(function (p) { return p.id === 'pwr_raise_power'; })[0], base = JSON.stringify(plant(pr)._lastSnapshot), T = 0;
  function layer(n, met) { var il = Object.create(RD.InstructorLayer.prototype); il.checklist = { proc: pr, procedure_id: pr.id, idx: n - 1, complete: false, accsState: pr.steps[n - 1].accs.map(function (e, i) { return { met: i < met }; }) }; il._m = met; return il; }
  function put(il, D, q) { q = q || {}; var s = JSON.parse(base), st = pr.steps[il.checklist.idx], c = s.control_state; s.metadata.sim_time = T++; s.metadata.time_acceleration = 1; s.instruments.tavg_tref_dev = D / 1.8; c.load_cmd_mwe = c.load_target_mwe = il.checklist.idx === 2 ? 90 : 100; c.load_rate_mwe_min = q.rate || (il.checklist.idx === 3 ? 1 : 2);
    c.rod_groups.forEach(function (g) { if (g.id === 'control_rods') { g.steps = q.bank || 520; g.speed = q.speed || 'slow'; } }); if (q.trip) s.true_state.turbine_tripped = c.turbine_tripped = true; il._lastSnapshot = s; il._waitTick(s); var on = il._shortWhen(), dm = il._doMet(); dm = st.do.map(function (d, i) { return !d.until || (/Load rate/.test(d.t) ? dm[i] : true); });
    var ck2 = { when_on: on, do_met: dm, accs: st.accs.map(function (e, i) { return { met: i < il._m }; }), do_wait: il._doWait(), do_tap: il._doTap(), when_was: il._whenWas(), band_out: il._bandOut() }; if (q.state) return S.bandState(st, ck2);
    return S.lineAct(st, il._m, ck2); }
  var a, sees = function (n, met, D, q) { var il = layer(n, met), o; for (var i = 0; i < 40; i++) o = put(il, D, q); return o; };
  a = [sees(3, 3, -8), sees(3, 3, 8)]; ck('Raise Power 3, ΔREF −8.0 and +8.0: hold until it is well inside the range, −3.0 or +5.0, then let go', /^Reactor tab: ΔREF is low\. Hold WITHDRAW until it reads above −3\.0, then let go\.$/.test(a[0]) && /^Reactor tab: ΔREF is high\. Hold INSERT until it reads below \+5\.0, then let go\.$/.test(a[1]), a.join(' | '));
  a = sees(3, 3, -8, { speed: 'normal' }); ck('...with MED lit the line asks for SLOW first', a === 'SLOW is not lit. Reactor tab: press SLOW under Control rods.', a);
  /* the line under the range says what the reading is, also while a `fix` puts the rod rules out (critic, 2026-12-25: "in range" at −9 with Load rate 5, at −8 with the rods at 621, at +12 with the turbine tripped) */
  var bands = function () { return [sees(3, 3, 0, { state: 1 }), sees(3, 3, -9, { state: 1 }), sees(3, 3, -9, { rate: 5, state: 1 }), sees(5, 2, -8, { bank: 621, state: 1 }), sees(5, 2, 12, { trip: 1, state: 1 }), sees(3, 3, -9, { speed: 'normal', state: 1 })].join(); };
  a = bands(); ck('the line under the range: in, out, and "first" while another line is marked', a === 'in,out,first,first,first,first', a);
  var bo = RD.InstructorLayer.prototype._bandOut, ro = S.ruleOn; RD.InstructorLayer.prototype._bandOut = function () { return false; }; S.ruleOn = function (st, c) { return S.due(st, c).length > 0; }; a = bands(); RD.InstructorLayer.prototype._bandOut = bo; S.ruleOn = ro; ck('   red when broken: the line reads the lit rules only', /^in,(?:out|end),(?:in|back),in,in,(?:in|back)$/.test(a), a);
  a = put(layer(3, 3), -6.5); ck('...ΔREF −6.5: the rods are left alone and the line says what it waits for', a === 'Wait for this check: Output 50 MW.' || /^Reactor tab: keep ΔREF between −7\.0 and \+7\.0/.test(a), a);
  a = put(layer(3, 3), -8, { rate: 5 }); ck('...Load rate 5: the line asks for Load rate 2 before the rods', /^Load rate on the Turbine tab does not read 2\./.test(a), a);
  a = [put(layer(4, 3), -0.5), put(layer(4, 3), 3), put(layer(5, 0), -3.5), put(layer(5, 0), -3.5, { bank: 619 }), put(layer(5, 0), -2)]; ck('Raise Power 4 asks for the rods below 0.0; 5 below −5.0 only, and never lowers the boron before the rods are up', /WITHDRAW until it reads above \+2\.0/.test(a[0]) && !/WITHDRAW/.test(a[1]) && !/WITHDRAW|Boron target/.test(a.slice(2).join()), a.join(' | '));
  a = [put(layer(5, 0), -6), put(layer(5, 0), -6, { bank: 619 })]; ck('...at −6.0 it is the rods at step 520 and 50 ppm of boron at step 619', /WITHDRAW until it reads above −3\.0/.test(a[0]) && /^Rods at 619\. Reactor tab: lower Boron target by 50 ppm/.test(a[1]), a.join(' | '));
})();
/* THE OTHER RULES' GAUGES, each set by hand on its own edge with its own noise (MEASURED sigma: AVG COOLANT TEMPERATURE 0.17 °C, STARTUP RATE 0.004, COOLDOWN RATE 0.69 °C/hr) */
(function () {
  var seed = 11; function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; } function gauss() { return Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd()); }
  function lay(id, n) { var pr = RD.MANUAL_PROCEDURES.pwr2.filter(function (p) { return p.id === id; })[0], il0 = plant(pr), il = Object.create(RD.InstructorLayer.prototype); il._snap = JSON.stringify(il0._lastSnapshot); il.checklist = { proc: pr, procedure_id: id, idx: n - 1, complete: false, enterT: -1e4 }; return il; }
  function put(il, t, set) { var s = JSON.parse(il._snap); s.metadata.sim_time = t; set(s); il._lastSnapshot = s; return il; }
  function rate(id, n, find, inst, edge, sigma, more, bare) { var worst = 0, k = RD.MANUAL_PROCEDURES.pwr2.filter(function (p) { return p.id === id; })[0].steps[n - 1].do.findIndex(function (d) { return d.when && find.test(d.t); });
    [-1, 0, 1].forEach(function (o) { var il = lay(id, n), was = null, c = 0; for (var t = 0; t < 3800; t++) { put(il, t, function (s) { s.instruments[inst] = edge + o * sigma + sigma * gauss(); if (more) more(s); });
      var on = bare ? [].concat(il.checklist.proc.steps[n - 1].do[k].when).every(function (q) { return il._grade(il._lastSnapshot, q).met; }) : il._shortWhen()[k]; if (t > 200) { if (was !== null && on !== was) c++; was = on; } } worst = Math.max(worst, c / 60); }); return worst; }
  var load = function (mw) { return function (s) { s.control_state.load_cmd_mwe = mw; }; };
  [['Lower Power 2, INSERT at 577 °F', 'pwr_lower_power', 2, /INSERT/, 'tavg', 302.5, 0.17, load(75)], ['Lower Power 5, WITHDRAW on Cooldown rate', 'pwr_lower_power', 5, /Cooldown/, 'tavg_rate', -16.94, 0.69], ['Lower Power 5, WITHDRAW below 547 °F', 'pwr_lower_power', 5, /below 547/, 'tavg', 285.83, 0.17],
   ['Startup 10, INSERT above +1.0', 'pwr_startup', 10, /INSERT/, 'startup_rate', 1.005, 0.004], ['Startup 11, INSERT above +0.02', 'pwr_startup', 11, /above/, 'startup_rate', 0.025, 0.004], ['Startup 11, WITHDRAW below −0.02', 'pwr_startup', 11, /below −0/, 'startup_rate', -0.025, 0.004],
   ['Cooldown 11, Cooler flow higher', 'pwr_cooldown', 11, /raise/, 'tavg_rate', -27.5, 0.69], ['Cooldown 11, Cooler flow lower', 'pwr_cooldown', 11, /lower/, 'tavg_rate', -50.28, 0.69]].forEach(function (q) {
    var a = rate(q[1], q[2], q[3], q[4], q[5], q[6], q[7]), b = rate(q[1], q[2], q[3], q[4], q[5], q[6], q[7], true); ck(q[0] + ': a gauge on the edge changes the light at most once a plant-minute; read bare it flickers', a <= 1 && b > 3, a.toFixed(2) + ' a plant-minute, bare ' + b.toFixed(1)); });
  /* an action done for good (`until.latch`): startup 10's hold, and startup 11's insertion with and without a 1/M prediction */
  var il = lay('pwr_startup', 10), at = function (t, sur, bank) { put(il, t, function (s) { s.instruments.startup_rate = sur; s.control_state.rod_groups.forEach(function (g) { if (g.id === 'control_rods' || g.id === 'control') g.steps = bank; }); }); il._didTick(); return il._doMet()[1]; };
  il.checklist.accsState = [{ met: false }, { met: false }]; var a = at(1, 0.6, 480); il.checklist.accsState[0].met = true; var b = at(2, 0.4, 489), c = at(3, 0.5, 505), d = at(4, 0.44, 505); il.checklist.didOn = JSON.parse(JSON.stringify(il.checklist.didOn)); var e = at(5, 0.2, 505); il.checklist.idx = 9; il.checklist.didOn = null; var f = at(6, 0.44, 505);
  ck('Startup 10: the hold is done once +0.5 is read with its own check open, stays done when the rate falls back, and starts again on a new step', !a && !b && c && d && e && !f, [a, b, c, d, e, f].join());
  [[null, 491], [493, 493]].forEach(function (q) { il = lay('pwr_startup', 11); il._oneOverMPredSteps = function () { return q[0]; }; il.checklist.accsState = [{ met: true }, { met: false }, { met: false }]; var x = [at(1, 0.44, 507), at(2, 0.1, q[1] + 3), at(3, 0, q[1]), at(4, 0, q[1] + 2)];
    ck('Startup 11: the insertion is done at step ' + q[1] + (q[0] ? ', the 1/M prediction' : ', 16 steps in, with no prediction') + ', not when the rate dips', x.join() === 'false,false,true,true', x.join()); });
  var st = lay('pwr_startup', 11).checklist.proc.steps[10], k = st.do.findIndex(function (z) { return /above/.test(z.t); }), on = st.do.map(function (z, i) { return i === k; });
  ck('...and no rule outranks the insertion before it is done', S.now(st, 1, [], on)[0] === 1 && S.now(st, 1, [false, true], on)[0] === k);
})();
/* the pure functions on a step that is not short: nothing changes */
var old = JSON.parse(JSON.stringify(RD.MANUAL_PROCEDURES.pwr2[0])); old.steps.forEach(function (s) { delete s.do; s.accs.forEach(function (e) { e.ask = 'Press ON.'; }); });   /* a copy in the old form: every walkthrough is being converted */
ck('an old step is not short, and its one line shows its own ask', !S.is(old.steps[1]) && S.line(old, { step_index: 1, accs: [] }).indexOf('ckl-line') > 0);
var lp = RD.MANUAL_PROCEDURES.pwr2.filter(function (p) { return p.id === 'pwr_lower_power'; })[0];
ck('the one line moves from Load to INSERT once the board shows 75 typed', /Type 75/.test(S.line(lp, { step_index: 1, accs: [], do_met: [true, false, false, false] })) && /[Tt]ap INSERT/.test(S.line(lp, { step_index: 1, accs: [], do_met: [true, true], when_on: [false, false, false, true] })) && /Bring Coolant temp below 577 °F and keep it there\./.test(S.line(lp, { step_index: 1, accs: [], do_met: [true, true], when_on: [] })));
ck('with Load rate above 5 on arrival, the one line asks for Load rate first; without readings it does not', /Load rate on the Turbine tab does not read 5\. Type 5 in it/.test(S.line(lp, { step_index: 1, accs: [], do_met: [false, false, false, false] })) && /Type 75/.test(S.line(lp, { step_index: 1, accs: [] })));
ck('the one line says whether it is open', /aria-expanded="false"/.test(S.line(lp, { step_index: 1, accs: [] })) && /aria-expanded="true"/.test(S.line(lp, { step_index: 1, accs: [] }, true)));
/* THE FORM ON FIXTURES, for the steps still to convert: speeds per row, the 1/M words, a promised alarm, each route policy */
(function () {
  var st = { text: 'Raise the load.', do: [{ t: 'Type 15 in Load.', rows: [0] }, { t: 'Wait.', rows: [1, 2, 3] }], wait_speed: 5, accs: [{ wait_speed: 1, tick: 'a' }, { wait_speed: 10, tick: 'b' }, { cont: true, tick: 'c' }, { tick: 'd', speed_text: '60×. 10 plant-minutes take 10 seconds.' }, { tick: 'e' }] };
  var w = [0, 1, 2, 3, 4, -1].map(function (k) { return S.warp(st, k); });
  ck('the suggested time warp follows the row: its own, its first row\'s, its written line, the step\'s, and none at 1×', w.join('|') === '|Suggested time warp: 10×.|Suggested time warp: 10×.|Suggested time warp: 60×. 10 plant-minutes take 10 seconds.|Suggested time warp: 5×.|', w.join(' | '));
  ck('...a step at 1× throughout has none, a written step line stands on every row', S.warp({ wait_speed: 1, speed_text: true, accs: [{}] }, 0) === '' && S.warp({ wait_speed: 10, speed_text: '5× while the rods move, then 10×.', accs: [{}, {}] }, 1) === 'Suggested time warp: 5× while the rods move, then 10×.');
  ck('...and the longest of them is in the word count', /10 plant-minutes take 10 seconds/.test(S.face(st)));
  var m = { text: 'Go critical.', do: [{ t: 'Press SLOW, then hold WITHDRAW to 3 steps short of the predicted position.', t_1m: 'Press SLOW, then hold WITHDRAW until Control rods read {stop}. The 1/M plot predicts {pred}.', rows: [0] }], accs: [{ reach_1m: 3.9, tick: 'a' }] };
  ck('the predicted rod stop is in the action when the plot has one, on the card and the one line, and the plain words when not',
    S.say(m, 0, [{ pred_1m: 211 }]) === 'Press SLOW, then hold WITHDRAW until Control rods read 208. The 1/M plot predicts 211.' && S.lineAct(m, 0, { accs: [{ pred_1m: 211 }] }).indexOf('read 208') > 0 && S.say(m, 0, [{ pred_1m: null }]) === m.do[0].t && S.say(m, 0, null) === m.do[0].t);
  ck('a number keeps to the line of its unit when it is drawn, "plant-minute" keeps whole, and other words may part', S.nb('Spray at 60 % for 2 plant-minutes, 577 °F, tap 3 times, step 2 of 5, 75 MW and 5 MW/min, 1.0e-8 A') === 'Spray at 60 % for 2 plant‑minutes, 577 °F, tap 3 times, step 2 of 5, 75 MW and 5 MW/min, 1.0e‑8 A' && L.every(function (x) { return !/[\u00a0\u2011]/.test(S.face(x.s, true)); }));
  var NA = new Function('CAUT_LEGS', SRC.slice(SRC.indexOf('function namedAlarms('), SRC.indexOf('\n}', SRC.indexOf('function namedAlarms(')) + 2) + ' return namedAlarms;')({ x: 1 }), run = function (o) { return NA({ leg: 'x', steps: [Object.assign({ n: 8, named: ['pzr_pressure_low'], named_req: ['pzr_pressure_low'], standing: [], raised: [] }, o)] }).ok; };
  ck('a listed alarm that never comes fails the route, unless it is "possible"', run({ raised: ['pzr_pressure_low@20'] }) === true && run({ standing: ['pzr_pressure_low'] }) === true && run({}) === false && run({ named_req: [] }) === true);
  ck('an alarm that comes, or stands, and is not listed fails the route', run({ raised: ['pzr_pressure_low@20', 'high_tavg@20'] }) === false && run({ standing: ['pzr_pressure_low', 'high_tavg'] }) === false && run({ named: undefined, named_req: undefined, raised: ['high_tavg@20'] }) === false);
  /* one good and one bad face per policy that reads the card */
  var P = { hold_count: ['Press SLOW, then hold WITHDRAW until Source range reads 3.0e3 or more.', 'Hold WITHDRAW until Source range reads 3.0e3.'], approach: ['Press SLOW, then hold WITHDRAW.', 'Raise the rods.'], level: ['Press MED, hold INSERT about 16 steps.', 'Lower the rods.'],
    tap_until: ['Tap WITHDRAW once.', 'Raise the rods.'], pulses: ['Tap WITHDRAW once.', 'Raise the rods.'], feed_fill: ['Set Main feed to 30.', 'Fill it.'], block_when: ['Press BLOCK on IR HIGH FLUX.', 'Turn the trip off.'], hold: ['If ΔREF is below −1.5 °F, tap WITHDRAW.', 'Steady it.'],
    to_band: ['If ΔREF is above +5.0 °F, tap INSERT: one tap per degree off, up to 8 in one go.', 'Steer it.'], pull_plot: ['Hold WITHDRAW.', 'Raise the rods.'], pull_count: ['Hold WITHDRAW.', 'Raise the rods.'], hold_until: ['Hold WITHDRAW.', 'Raise the rods.'],
    seq: ['Tap INSERT.', 'Tap INSERT 8 times.'], when: ['Press OPEN.', 'Then tap INSERT 8 times.'], 'final': ['Wait.', 'Tap INSERT 8 times.'], 'default': ['Wait.', 'Tap INSERT 8 times.'], observe: ['Wait.', 'Tap INSERT 8 times.'], card: ['Type 860 in Boron and press Enter.', 'Lower the boron.'] };
  var f1 = function (t, sp, note) { try { faceSpec.spec({ text: 'Fixture.', do: [{ t: t.replace(/^Tap (?=INSERT \d)/, 'tap '), rows: [0] }], accs: [{ tick: 'x', note: note }] }, sp); return ''; } catch (e) { return e.message; } };
  var used = {}, bad = []; Object.keys(ROUTES).forEach(function (id) { ['steps', 'chain_steps'].forEach(function (q) { Object.keys(ROUTES[id][q] || {}).forEach(function (k) { used[ROUTES[id][q][k].policy || 'default'] = 1; }); }); });
  Object.keys(used).concat(Object.keys(faceSpec.FACE)).forEach(function (p) { if (p === 'load_stair') return; if (!P[p]) return bad.push(p + ' has no fixture'); var g = f1(P[p][0], { policy: p }), r = f1(P[p][1], { policy: p }); if (g) bad.push(g); if (r.indexOf('"' + p + '"') < 0) bad.push(p + ' passes a face it cannot play: ' + P[p][1]); });
  ck('every route policy has a branch and a fixture, and a face it cannot play stops it by name', !bad.length && Object.keys(used).length > 10, bad.join(' | ') || Object.keys(used).sort().join(', '));
  ck('...an unknown policy, a number only behind More and a missing `from_text` too', /"glide" has no branch/.test(f1('Wait.', { policy: 'glide' })) && /only the text behind More/.test(f1('If ΔREF is above +5.0 °F, tap INSERT.', { policy: 'to_band' }, 'One go: up to 8 in one go.')) && /where the route takes its number/.test(f1('Wait.', { policy: 'when', when: [{ from_text: /below (\d+) °F/ }] })));
})();
/* WHAT PUTS A THING RIGHT, on the shipped readers with the gauges set by hand (newcomers, 2026-12-24): [walkthrough, step, words of the action, readings that must show it, readings that must not] */
(function () {
  var T = [['pwr_pressure_control', 3, 'Pressure is too low', { p: 2100 }, { p: 2170 }], ['pwr_raise_power', 5, 'The rods are at 619', { d: -6, bank: 619 }, { d: -6, bank: 600 }], ['pwr_lower_power', 5, 'above 561 °F', { t: 562 }, { t: 560 }],
    ['pwr_raise_power', 3, 'Press LATCH', { trip: true }, { trip: true, scram: true }],   /* after a reactor trip LATCH is refused */
    ['pwr_raise_power', 3, 'above +7.0, hold INSERT', { d: 8, load: 50 }, { d: 8, load: 50, trip: true }], ['pwr_cooldown', 11, 'reads above −50', { r: 8 }, { r: -60 }], ['pwr_cooldown', 11, 'reads above −50', { r: -48 }, { r: -52 }]];
  function see(q, g) { var pr = RD.MANUAL_PROCEDURES.pwr2.filter(function (p) { return p.id === q[0]; })[0], d = pr.steps[q[1] - 1].do.filter(function (d) { return d.t.indexOf(q[2]) >= 0; })[0], il = plant(pr), s = JSON.parse(JSON.stringify(il._lastSnapshot));
    s.true_state.scrammed = !!g.scram; if (s.rps_state) s.rps_state.scrammed = !!g.scram; if (!d) return 'no action says "' + q[2] + '"'; if (g.p) s.instruments.primary_pressure = s.true_state.pressure_mpa = g.p / 145.038; if (g.t) s.instruments.tavg = s.true_state.tavg_c = (g.t - 32) / 1.8; if (g.d) s.instruments.tavg_tref_dev = g.d / 1.8; if (g.bank) s.control_state.rod_groups.forEach(function (r) { if (r.id === 'control_rods') r.steps = g.bank; }); if (g.load) s.control_state.load_cmd_mwe = s.control_state.load_target_mwe = g.load; if (g.trip) s.true_state.turbine_tripped = s.control_state.turbine_tripped = true; else s.true_state.turbine_tripped = s.control_state.turbine_tripped = false;
    return [].concat(d.when).every(function (w) { if (w.p === 'tavg_rate_ind_c_per_hr' && g.r != null) return w.op === '>' ? g.r / 1.8 > w.v : g.r / 1.8 < w.v; return il._grade(s, w).met; }); }
  function all() { return T.map(function (q) { var a = see(q, q[3]), b = see(q, q[4]); return a === true && b === false ? '' : q[0] + ' ' + q[1] + ' "' + q[2] + '": ' + a + ', ' + b; }).filter(Boolean); }
  var bad = all(); ck('the action that puts a thing right shows past its number and not before it', !bad.length, bad.join(' | '));
  var w0 = RD.MANUAL_PROCEDURES.pwr2.filter(function (p) { return p.id === 'pwr_raise_power'; })[0].steps[2].do.filter(function (d) { return /^If ΔREF.*hold INSERT/.test(d.t); })[0], k = w0.when; w0.when = k.slice(0, 1); bad = all(); w0.when = k; ck('   red when broken: the INSERT rule with the turbine tripped', bad.length === 1, bad.join(' | '));
  var lp = RD.MANUAL_PROCEDURES.pwr2.filter(function (p) { return p.id === 'pwr_lower_power'; })[0], num = function (b) { var il = plant(lp); il.checklist = { proc: lp, procedure_id: lp.id, idx: 0, complete: false }; il._lastSnapshot.instruments.boron_analyzer = b; return S.say(lp.steps[0], 0, [], il._doNum()); };
  ck('Lower Power 1 does the sum itself: The Boron reading 612 asks for 680, 861 for 890', /Type 680 in/.test(num(612)) && /Type 890 in/.test(num(861)), num(612) + ' | ' + num(861));
  /* a condition a walkthrough starts from always has a player's name on the Main Menu */
  var src = require('fs').readFileSync(path.join(__dirname, '..', 'ui', 'app.js'), 'utf8'), names = /var START_NAMES = (\{[^}]*\})/.exec(src), nm = new Function('return ' + names[1])(), ids = Object.keys(RD.MANUAL_PROCEDURES.pwr2.reduce(function (o, p) { o[p.from] = 1; return o; }, { '50_percent': 1 })), un = function (nm) { return ids.filter(function (k) { return !nm[k] && src.indexOf("['" + k + "', '") < 0; }); };
  ck('every starting condition has a name for the player on the Main Menu', ids.length > 3 && !un(nm).length && un({}).length > 0, un(nm).join() + ' of ' + ids.length);
})();
/* each walkthrough's own injections: { name, check, step, run(step) } in its file; one line here, so the count does not move */
(function () { var C = { words: words, rows: rows, numbers: numbers, hidden: hidden, readable: readable, kept: kept, taps: taps, lost: lost, alarmList: alarmList, twoLines: twoLines, first: first, waits: waits, ring: ring }, bad = [], n = 0;
  V.files().forEach(function (id) { if (!RD.MANUAL_PROCEDURES.pwr2.some(function (p) { return p.id === id; })) bad.push('test/ckl_short/' + id + '.js names no walkthrough'); ex(id).breaks.forEach(function (q) { n++; var m = pool(), was = C[q.check](L); try { q.run(at(m, id, q.step)); if (!C[q.check](m).some(function (y) { return was.indexOf(y) < 0; })) bad.push(id + ' ' + q.name + ' is not noticed'); } catch (e) { bad.push(id + ' ' + q.name + ': ' + e.message); } }); });
  ck('each walkthrough\'s own injections go red', !bad.length, bad.join(' | ') || n + ' of them'); })();
console.log('\n  run_ckl_short: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
