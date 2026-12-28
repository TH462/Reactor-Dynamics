/* run_grid_day.js -- A Day on the Grid (#529), full stack: what the route rides of run_walkthrough_routes_k.js do not see.
 *   1 "Load left alone for 3½ plant-hours" keeps its count over a save and a load, and after a Rewind to the moment of the load (any other Rewind goes to the start of a step, where the count is 0); an older save (no `accs_still`) begins again; a Load typed in between begins again.
 *   2 at 600x the clock comes down to 10x in the broadcast in which ΔREF leaves its range, (a load cut, too cool, too warm). 3 the message says what is wrong first, not "Something from step 2 has come undone".
 * Each check is run again on a broken copy and must go red. */
var Q = require('./run_ckl_phone_line.js'), RD = globalThis.RD, IL = RD.InstructorLayer, pass = 0, fail = 0;
function ck(n, bad, note) { if (!bad.length) pass++; else fail++; console.log((bad.length ? '  FAIL  ' : '  PASS  ') + n + (bad.length || note ? '\n        ' + (bad.join(' | ') || note) : '')); }
function red(n, change, test) { var back = change(), b; try { b = test(); } finally { back(); } if (b.length) pass++; else fail++; console.log((b.length ? '  PASS  ' : '  FAIL  ') + '   red when broken: ' + n + '\n        ' + (b[0] || 'nothing went red')); }
var P = RD.MANUAL_PROCEDURES.pwr2.filter(function (p) { return p.id === 'pwr_grid_day'; })[0], NIGHT = 4;
function rig(step, speed) { var v = Q.boot('hot_full_power'), r = { v: v, s: null, C: function (c) { return v.handleCommand(c); }, t: function () { return v.simTime; }, run: function (n) { for (var i = 0; i < n; i++) r.s = v.tick() || r.s; }, ck: function () { return v.instructor.checklist; } };
  v.running = true; v.attentionStops = false; r.run(2); r.C({ action: 'start_checklist', procedure_id: P.id }); r.run(3); r.ck().idx = step; r.ck().accsState = null; r.run(2); r.C({ action: 'set_speed', value: speed || 1 }); r.run(2); return r; }
function still(r) { var x = r.ck().accsState[0], b = x.bag; return x.met ? 'met' : b && b.since != null ? r.t() - b.since : null; }

/* 1. The rods are not the subject: the load stays at 100 MW, which the count does not read */
var gap = null;
function kept(way) { return function () { var b = [], r = rig(NIGHT, 600), i = 0; while (r.t() < 3000 && i++ < 5000) { r.run(1); r.C({ action: 'set_speed', value: 600 }); } var at = still(r); if (!(at > 2000)) return ['the count did not run before the save (' + at + '), this check says nothing'];
  var sv = JSON.parse(JSON.stringify(r.v.saveState())); if (way === 'old') delete sv.instructor.checklist.accs_still;
  var w = rig(NIGHT, 1); w.v.loadState(sv); w.v.running = true; w.C({ action: 'set_speed', value: 1 }); w.run(4); if (way === 'rewind') { w.C({ action: 'set_speed', value: 60 }); var t1 = w.t(); while (w.t() < t1 + 900) w.run(1); var a = w.C({ action: 'rewind', steps: 1, scope: 'full', exact: true }); if (a && a.type === 'error') return ['Rewind refused: ' + a.message]; w.v.running = true; if (!w.ck() || w.t() > t1 + 60) return ['the Rewind did not go back to the load, this check says nothing']; w.run(4); }
  var now = still(w); gap = Math.round(at) + ' s, after the load ' + Math.round(now) + ' s';
  if (way === 'old' ? !(now < 60) : Math.abs(now - at) > 60) b.push('the count reads ' + gap);
  if (way === 'typed') { w.C({ action: 'set_load_target', mwe: 90 }); w.run(6); now = still(w); if (!(now < 60)) b.push('Load typed, and the count goes on at ' + Math.round(now) + ' s'); } return b; }; }
ck('the night\'s count goes on after a save and a load', kept('load')(), gap); ck('...and after a Rewind to the moment of the load', kept('rewind')(), gap); ck('a save from before it begins again', kept('old')(), gap); ck('a Load typed after the load begins it again', kept('typed')());
function noStill() { var s = IL.prototype.serialize ? 'serialize' : 'saveState', o = IL.prototype[s]; IL.prototype[s] = function () { var q = o.apply(this, arguments); if (q && q.checklist) q.checklist.accs_still = null; return q; }; return function () { IL.prototype[s] = o; }; }
red('the count is not saved (load)', noStill, kept('load')); red('the count is not saved (Rewind)', noStill, kept('rewind'));

/* 2. A reading that goes out at 600x. The rods are moved with the clock at 1x, then the clock is turned up: the next broadcasts have to take it down */
function drops() { var b = []; drops.at = ''; [['step 2, Load 50', 1, { action: 'set_load_target', mwe: 50 }], ['step 7, boron raised', 6, { action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 693 }], ['step 7, boron lowered', 6, { action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 533 }]].forEach(function (q) {
    var r = rig(q[1], 1), outT = null, slowT = null, end = r.t() + 9000; r.C(q[2]); r.run(5); r.C({ action: 'set_speed', value: 600 }); r.run(1); if (r.v.timeAcceleration !== 600) return b.push(q[0] + ': the clock does not take 600x, this check says nothing');
    while (slowT == null && r.t() < end && !(outT != null && r.t() - outT > 1200)) { r.run(1); var d = r.s.instruments.tavg_tref_dev; d = d && typeof d === 'object' ? d.value : d; if (outT == null && Math.abs(d) > 2.805) outT = r.t(); if (r.v.timeAcceleration <= 10) slowT = r.t(); }
    var far = outT == null || slowT == null ? null : Math.round(slowT - outT); drops.at += q[0] + ': ' + (far == null ? 'never' : far + ' s') + '  '; if (far == null || far > 180 || far < -180) b.push(q[0] + ': ' + (outT == null ? 'slow at ' + slowT + ' s with ΔREF in range' : slowT == null ? 'the clock was still fast 20 plant-minutes after' : 'the clock came down ' + far + ' s after')); }); return b; }
ck('at 600x the clock comes down to 10x within three broadcasts of ΔREF leaving its range: a load cut, too cool, too warm', drops(), drops.at);
red('no clock watches for the hand', function () { var o = IL.prototype._lookNow; IL.prototype._lookNow = function () {}; return function () { IL.prototype._lookNow = o; }; }, drops);

/* 3 */
function words() { var b = []; IL.watchList(P).forEach(function (x) { var w = x.w, t = IL.watchParts(w, { state: 'broken', step: x.idx + 1, more: 0 }); ['learning', 'industry'].forEach(function (g) { if (t[g].text.indexOf(w.lead) !== 0 || /come undone|condition lost/.test(t[g].text)) b.push(w.id + ' begins: ' + t[g].text.slice(0, 60)); }); if (t.learning.text.indexOf('Fix: ' + w.fix) < 0) b.push(w.id + ' does not say what to do'); }); return IL.watchList(P).length === 6 ? b : ['6 messages, not ' + IL.watchList(P).length]; }
ck('the six messages begin with what is wrong and say what to do', words()); red('a message without its own first sentence', function () { var w = P.steps[2].watch[0], o = w.lead; w.lead = undefined; return function () { w.lead = o; }; }, words);
console.log('\n  run_grid_day: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
