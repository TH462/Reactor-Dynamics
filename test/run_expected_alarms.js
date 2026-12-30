/* run_expected_alarms.js -- "EXPECTED" IS NEVER SAID OF TROUBLE (2026-12-26). A step's `alarms` names an alarm, and a trip or a fault can raise the same one.
 * Found by a critic: Cooldown from its own start, step 2, Pressure setting typed 1700 psi instead of 1900: the reactor trips on low pressure, and the card said
 * "because you shut the reactor down with SCRAM". The verdict is InstructorLayer._trackAlarms (`alarms_ok`, `alarms_not`); ui/app.js draws the word and the lines from it.
 * Full stack, no browser: mistakes and injected faults, each with what must still read Expected, then the same with the rule broken. The rides of the slips are
 * graded by run_walkthrough_routes (`expected_real`). */
var Q = require('./run_ckl_phone_line.js'), RD = globalThis.RD, IL = RD.InstructorLayer.prototype, pass = 0, fail = 0;
function ck(n, ok, note) { if (ok) pass++; else fail++; console.log((ok ? '  PASS  ' : '  FAIL  ') + n + (ok || !note ? '' : ': ' + note)); }
function psi(x) { return x / 145.0377; }
function type(p) { return { action: 'set_pressure_setpoint', mpa: psi(p) }; }
function fault(id, sev) { return { action: 'inject_failure', failure_id: id, severity: sev }; }
function go(v, s, f) { v.running = true; for (var t = v.simTime; v.simTime - t < s;) { v.tick(); if (f) f(v); } v.running = false; }
function start(v, leg, n) { v.attentionStops = false; v.handleCommand({ action: 'start_checklist', procedure_id: leg }); go(v, 8); if (n > 1) { v.instructor.checklist.idx = n - 1; go(v, 1); } return v; }
function at(ic, leg, n) { return start(Q.boot(ic), leg, n); }
function now(v) { var s = v._assembleWithInstructor(), c = s.instructor.checklist; return { ok: c.alarms_ok, not: c.alarms_not, on: s.alarms.filter(function (a) { return a.state !== 'clear' && a.priority !== 'status'; }).map(function (a) { return a.id; }), trip: s.rps_state.scrammed && s.rps_state.last_trip_reason, p: s.instruments.primary_pressure * 145.0377 }; }
/* every id that was Expected at any moment of `s` seconds; `pre`: on and not Expected while nothing had tripped yet (there the reading alone tells) */
function watch(v, s) { var o = { ok: {}, on: {}, pre: {} }; go(v, s, function () { var n = now(v); n.ok.forEach(function (i) { o.ok[i] = 1; }); n.on.forEach(function (i) { o.on[i] = 1; }); if (!n.trip && !v._assembleWithInstructor().control_state.si_actuated) n.not.forEach(function (i) { o.pre[i] = 1; }); }); return Object.assign(o, { end: now(v) }); }
function has(l, id) { return l.indexOf(id) >= 0; }

var CASES = {
  'Cooldown 2 as written: the relief valve and the low pressure are Expected, and nothing trips': function () { var v = at('hot_zero_power', 'pwr_cooldown', 2); v.handleCommand(type(1900)); var w = watch(v, 300);
    return !w.end.trip && w.ok.porv_open && w.ok.pzr_pressure_low && has(w.end.ok, 'pzr_pressure_low') && has(w.end.ok, 'turbine_trip') || JSON.stringify(w); },
  'Cooldown 2, 1700 typed for 1900: the trip is not Expected, nor after Continue, a save and a load, or a rewind': function () { var v = at('hot_zero_power', 'pwr_cooldown', 2), bad = []; v.handleCommand(type(1700)); var w = watch(v, 300);
    if (!w.end.trip || !w.on.reactor_trip) return 'no trip: ' + JSON.stringify(w); if (w.ok.reactor_trip) bad.push('in the step');
    v.instructor.checklist.idx = 2; if (watch(v, 20).ok.reactor_trip) bad.push('after Continue');
    var st = JSON.parse(JSON.stringify(v.saveState())), q = Q.boot('hot_zero_power'); q.attentionStops = false; q.loadState(st); if (watch(q, 20).ok.reactor_trip) bad.push('after a load');
    v.handleCommand({ action: 'rewind', steps: 1, scope: 'full', exact: true }); w = watch(v, 90); if (w.ok.reactor_trip) bad.push('after a rewind');
    return !bad.length || bad.join(', '); },
  'Cooldown 2 with a relief valve stuck open: no trip is Expected, and the low pressure only until it falls away from the setting': function () { var v = at('hot_zero_power', 'pwr_cooldown', 2); v.handleCommand(fault('stuck_porv_open')); v.handleCommand(type(1900)); var w = watch(v, 400);
    return w.end.trip && !w.ok.reactor_trip && w.pre.pzr_pressure_low && has(w.end.not, 'pzr_pressure_low') || JSON.stringify(w); },
  'Raise Power 3 with a small leak: the low pressure is not called Expected once it is lower than the step makes it': function () { var v = at('low_power', 'pwr_raise_power', 3); v.handleCommand(fault('large_loca', 0.02)); var w = watch(v, 900);
    return w.on.pzr_pressure_low && w.pre.pzr_pressure_low && has(w.end.not, 'pzr_pressure_low') && !w.ok.reactor_trip || JSON.stringify(w); },
  'Startup 1 with a relief valve stuck open on a hot plant: no trip and no low pressure is Expected': function () { var v = at('hot_zero_power', 'pwr_startup', 1); v.handleCommand(fault('stuck_porv_open')); v.handleCommand({ action: 'open_porv_manual' }); var w = watch(v, 300);
    return w.on.pzr_pressure_low && !w.ok.reactor_trip && !w.ok.pzr_pressure_low || JSON.stringify(w); },
  'Shutdown 1: SCRAM is Expected, a trip by a fault is not': function () { var v = at('low_power', 'pwr_shutdown', 1); v.handleCommand({ action: 'scram' }); var a = watch(v, 60); v = at('low_power', 'pwr_shutdown', 1); v.handleCommand(fault('stuck_porv_open')); v.handleCommand({ action: 'open_porv_manual' }); var w = watch(v, 400);
    return a.ok.reactor_trip && a.ok.turbine_trip && w.end.trip && !w.ok.reactor_trip && !w.ok.turbine_trip || JSON.stringify([a, w]); },
  'Cooldown after a SCRAM: that trip stays Expected through a save and a load; an old save, or a second trip, does not get the word': function () { var v = at('low_power', 'pwr_shutdown', 1), bad = []; v.handleCommand({ action: 'scram' }); go(v, 120); start(v, 'pwr_cooldown', 2); if (!has(now(v).ok, 'reactor_trip')) bad.push('not Expected at the start');
    var st = JSON.parse(JSON.stringify(v.saveState())), load = function (x) { var q = Q.boot('hot_zero_power'); q.attentionStops = false; q.loadState(x); go(q, 5); return now(q); }; if (!has(load(st).ok, 'reactor_trip')) bad.push('lost in a load');
    var old = JSON.parse(JSON.stringify(st)), hit = 0; (function cut(o) { if (o && typeof o === 'object') Object.keys(o).forEach(function (k) { if (k === 'alarm_st') { delete o[k]; hit++; } else cut(o[k]); }); })(old); var n = load(old); if (!hit || !has(n.on, 'reactor_trip') || has(n.ok, 'reactor_trip')) bad.push('an old save reads Expected');
    v.handleCommand({ action: 'reset_rps' }); go(v, 10); if (has(now(v).on, 'reactor_trip')) return 'the trip did not reset'; v.handleCommand({ action: 'scram' }); go(v, 10); n = now(v); if (!has(n.on, 'reactor_trip') || has(n.ok, 'reactor_trip')) bad.push('a second trip reads Expected');
    return !bad.length || bad.join(', '); },
  'Cooldown 2, 1700 typed for 1900: from the trip on no alarm is Expected, also after Continue, a save and a load; it is again after a rewind and after a new start': function () { var v = at('hot_zero_power', 'pwr_cooldown', 2), bad = [], n; go(v, 60); v.handleCommand(type(1700)); var w = watch(v, 300); n = now(v);
    if (!n.trip || !w.ok.pzr_pressure_low || !has(n.on, 'pzr_pressure_low')) return 'not the case: ' + JSON.stringify([w, n]); if (n.ok.length) bad.push('after the trip ' + n.ok);
    v.instructor.checklist.idx = 2; n = watch(v, 20); if (Object.keys(n.ok).length) bad.push('after Continue ' + Object.keys(n.ok)); v.instructor.checklist.idx = 1;
    var q = Q.boot('hot_zero_power'); q.attentionStops = false; q.loadState(JSON.parse(JSON.stringify(v.saveState())));   // then an alarm that step 6 lists, and that had not come yet
    q.instructor.checklist.idx = 5; q.handleCommand({ action: 'set_heater', power_pct: 0 }); q.handleCommand({ action: 'set_spray', pct: 50 }); n = watch(q, 200); if (!n.on.accum_aligned) return 'the step 6 alarm did not come: ' + JSON.stringify(n.end); if (Object.keys(n.ok).length) bad.push('after a load ' + Object.keys(n.ok));
    var u = Q.boot('hot_zero_power'); u.attentionStops = false; u.loadState(JSON.parse(JSON.stringify(v.saveState()))); start(u, 'pwr_cooldown', 2); if (!has(now(u).ok, 'turbine_trip')) bad.push('nothing Expected after a new start');
    for (var i = 0; i < 40 && now(v).trip; i++) v.handleCommand({ action: 'rewind', steps: 1, scope: 'full', exact: true }); go(v, 1); n = now(v); if (n.trip || !has(n.ok, 'turbine_trip')) bad.push('after a rewind ' + JSON.stringify(n));
    return !bad.length || bad.join('; '); },
  'Safety injection by a leak, the reactor shut down before it: Expected until it comes, nothing after': function () { var v = at('low_power', 'pwr_shutdown', 1); v.handleCommand({ action: 'scram' }); go(v, 120); start(v, 'pwr_cooldown', 1); var a = now(v), si = function () { return !!v._assembleWithInstructor().control_state.si_actuated; }; if (si()) return 'injection before the leak';
    v.handleCommand(fault('large_loca', 0.05)); for (var i = 0; i < 600 && !si(); i++) go(v, 2); var on = si(); go(v, 5); var n = now(v); return on && has(a.ok, 'reactor_trip') && has(n.on, 'reactor_trip') && !n.ok.length || JSON.stringify([on, a, n]); },
  'Heatup 13 with a leak that brings safety injection: nothing is Expected after it': function () { var v = at('hot_zero_power', 'pwr_heatup', 13), a = now(v), si = false; v.handleCommand(fault('large_loca', 0.05)); for (var i = 0; i < 600 && !si; i++) { go(v, 2); si = !!v._assembleWithInstructor().control_state.si_actuated; } go(v, 60); var n = now(v);
    return si && a.ok.length > 0 && !n.ok.length && n.on.length > 0 || JSON.stringify([si, a, n]); },
  /* INJECTION: `clears_above` left out in pwr_control.js -> red */
  'The low pressure alarms go out once when the reading wavers past their limit, and come in at the limit': function () { var v = at('hot_zero_power', 'pwr_heatup', 13), c = v.layer, i = v._assembleWithInstructor().instruments, bad = [];
    [['pzr_pressure_lolo', 12.41], ['pzr_pressure_low', 14.82]].forEach(function (a) { var st = function (off, s) { var x = Object.assign({}, i, { primary_pressure: a[1] + psi(off) }); for (var t = 0; t < s; t += 0.1) c._evalAlarms(x, 0.1); return c.alarmStates[a[0]] !== 'clear'; };
      if (st(20, 5)) bad.push(a[0] + ' on at 20 psi over'); if (st(1, 5)) bad.push(a[0] + ' comes in over its limit'); if (!st(-1, 0.1)) bad.push(a[0] + ' does not come in at its limit');
      if (!st(3, 3)) bad.push(a[0] + ' goes out 3 psi over, one waver of the gauge'); if (st(12, 3)) bad.push(a[0] + ' stays in 12 psi over'); });
    return !bad.length || bad.join('; '); },
  /* [the row, its limit, one waver of its gauge back over the limit (measured, pwr_control.js "RESET BANDS"), past its band]. INJECTION: that row's `clears_above` / `clears_below` left out -> red */
  'The coolant, subcooling and level alarms go out once when the reading wavers past their limit, and come in at the limit': function () { var bad = [];
    [['high_tavg', 'tavg', 312.2, -0.4, -0.7], ['subcooling_low', 'subcooling_margin', 11.1, 0.8, 1.3], ['pzr_level_high', 'pzr_level', 75, -1.2, -1.7], ['pzr_level_cutoff', 'pzr_level', 17, 1.2, 1.7], ['pzr_level_lolo', 'pzr_level', 12, 1.2, 1.7],
     ['pzr_level_low', 'pzr_level_dev', -20, 1.2, 1.7], ['pzr_level_dev_low', 'pzr_level_dev', -10, 1.2, 1.7], ['pzr_level_dev_high', 'pzr_level_dev', 10, -1.2, -1.7],
     ['sg_level_hihi', 'sg_level', 88, -1.2, -1.7], ['sg_level_high', 'sg_level', 75, -1.2, -1.7], ['sg_level_low', 'sg_level', 30, 1.2, 1.7], ['sg_level_lolo', 'sg_level', 17, 1.2, 1.7]].forEach(function (a) {
      var v = Q.boot('hot_full_power'); v.attentionStops = false; go(v, 1); var c = v.layer, i = v._assembleWithInstructor().instruments, d = a[3] > 0 ? 1 : -1, n = 0, was = false;
      var st = function (off, s) { var x = Object.assign({}, i); x[a[1]] = a[2] + off; for (var t = 0; t < s; t += 0.1) { c._evalAlarms(x, 0.1); var on = c.alarmStates[a[0]] !== 'clear'; if (on && !was) n++; was = on; } return was; };
      if (st(3 * d, 5)) bad.push(a[0] + ' on far from its limit'); n = 0; if (st(0.05 * d, 5)) bad.push(a[0] + ' comes in before its limit'); if (!st(-0.05 * d, 0.1)) bad.push(a[0] + ' does not come in at its limit');
      for (var k = 0; k < 5; k++) { st(a[3], 3); st(-0.05 * d, 1); } if (n !== 1) bad.push(a[0] + ' comes in ' + n + ' times while its gauge wavers'); if (st(a[4], 3)) bad.push(a[0] + ' stays in past its band'); });
    return !bad.length || bad.join('; '); },
  /* 2026-12-28: out for 0.5 to 2.5 s at 1800 psi, MEASURED on the chained Heatup. The third raise is 20 s after the second: a new one. */
  'Heatup 13, an alarm that the gauge noise puts out for a moment: still Expected; out for 20 s it is a new raise, and one that was not Expected gets no word by it': function () {
    var pr = RD.MANUAL_PROCEDURES.pwr2.filter(function (p) { return p.id === 'pwr_heatup'; })[0], L = { checklist: { proc: pr, idx: 12 } }, id = 'pzr_pressure_lolo', say = [];
    [[0, 1], [100, 1], [100.5, 0], [103, 1], [110, 0], [130, 1], [140, 0], [142, 1]].forEach(function (x) { IL._trackAlarms.call(L, { metadata: { sim_time: x[0] }, instruments: {}, rps_state: {}, alarms: [{ id: id, state: x[1] ? 'active_unacknowledged' : 'clear', priority: 'critical' }] }); var A = L.checklist.alarmSt.on[id]; say.push(A ? (A.ok ? 'yes' : 'no') : '-'); });
    return say.join(' ') === 'yes yes - yes - no - no' || say.join(' '); },
  /* the word is kept for noise only (critic, 2026-12-28): the reactor coolant falls to 1030 psi and neither trip nor injection comes, both are blocked */
  'Heatup 13, a tube rupture just as the low pressure alarm goes out: Expected for the 8 s that noise lasts, then a new raise': function () {
    var v = Q.boot('hot_zero_power'), id = 'pzr_pressure_lolo', i, P = function () { return v._assembleWithInstructor().instruments.primary_pressure * 145.0377; }; v.attentionStops = false;
    v.handleCommand({ action: 'set_heater', power_pct: 0 }); v.handleCommand({ action: 'set_spray', pct: 40 }); for (i = 0; i < 900 && P() > 1840; i++) go(v, 2);
    ['lo_press', 'si_trip'].forEach(function (b) { v.handleCommand({ action: 'set_trip_block', trip_id: b, blocked: true }); }); for (i = 0; i < 900 && P() > 1785; i++) go(v, 1);
    v.handleCommand({ action: 'set_spray', pct: 0 }); go(v, 5); start(v, 'pwr_heatup', 13); if (!has(now(v).ok, id)) return 'not Expected at the start'; v.handleCommand({ action: 'set_heater', power_pct: 100 });
    for (i = 0; i < 3000 && has(now(v).on, id); i++) go(v, 0.2); if (has(now(v).on, id)) return 'the alarm never went out'; v.handleCommand(fault('sgtr')); for (i = 0; i < 40 && !has(now(v).on, id); i++) go(v, 0.2);
    var a = now(v); go(v, 10); var b = now(v), w = watch(v, 200); return has(a.ok, id) && has(b.on, id) && has(b.not, id) && !w.ok[id] && !w.end.trip && w.end.p < 1100 || JSON.stringify([a, b, w]); },
  'Heatup 13, back and then staying on: the 8 s run on through a save and a load, and through a rewind; a save from before the rule still loads': function () {
    var pr = RD.MANUAL_PROCEDURES.pwr2.filter(function (p) { return p.id === 'pwr_heatup'; })[0], id = 'pzr_pressure_lolo', L = { checklist: { proc: pr, idx: 12 } }, bad = [], copy = function (x) { return JSON.parse(JSON.stringify(x)); };
    function at1(M, T, on) { M.checklist.alarmSt || T === 0 || bad.push('no state'); IL._trackAlarms.call(M, { metadata: { sim_time: T }, instruments: {}, rps_state: {}, alarms: [{ id: id, state: on ? 'active_unacknowledged' : 'clear', priority: 'critical' }] }); var A = M.checklist.alarmSt.on[id]; return A ? (A.ok ? 'yes' : 'no') : '-'; }
    function is(n, x, want) { if (x !== want) bad.push(n + ' ' + x); }
    at1(L, 0, 1); at1(L, 100, 1); at1(L, 100.5, 0); at1(L, 103, 1); is('at 107', at1(L, 107, 1), 'yes'); var st = copy(L.checklist.alarmSt); is('at 111.5', at1(L, 111.5, 1), 'no'); is('at 300', at1(L, 300, 1), 'no'); is('out and back at 302', (at1(L, 301, 0), at1(L, 302, 1)), 'no');
    var q = { checklist: { proc: pr, idx: 12, alarmSt: copy(st) } }; is('loaded, at 110', at1(q, 110, 1), 'yes'); is('loaded, at 112', at1(q, 112, 1), 'no');
    q.checklist.alarmSt = copy(st); is('rewound to 107', at1(q, 107.1, 1), 'yes'); is('rewound, at 112', at1(q, 112, 1), 'no');
    var o = copy(st); delete o.on[id].back; delete o.gone; q.checklist.alarmSt = o; is('older save, at 112', at1(q, 112, 1), 'yes'); is('older save, out 20 s', (at1(q, 113, 0), at1(q, 133, 1)), 'no');
    return !bad.length || bad.join('; '); }
};
function run() { var o = {}; Object.keys(CASES).forEach(function (k) { o[k] = CASES[k](); }); return o; }
var R = run(); Object.keys(R).forEach(function (k) { ck(k, R[k] === true, R[k]); });

/* THE LISTS: what a player's mistake or a fault pushes past a limit is on no step's list, except where the step itself does it on purpose or the reading says which it is */
var LIMITS = ['heatup_rate_high', 'cooldown_rate_high', 'subcooling_low', 'subcooling_lost', 'sur_high', 'sr_high_flux', 'pzr_level_high', 'pzr_level_low', 'sg_level_low', 'sg_level_high', 'sg_press_high', 'tavg_dev_low', 'tavg_dev_high', 'hpi_active'];
function lists(pool) { var b = []; pool.forEach(function (p) { p.steps.forEach(function (s, i) { (s.alarms || []).forEach(function (e) { var w = p.id + ' ' + (i + 1) + ' ' + e.id;
  if (LIMITS.indexOf(e.id) >= 0) b.push(w + ': a limit'); if (e.id === 'reactor_trip' && !e.by_scram) b.push(w + ': no by_scram');
  if (e.id === 'pzr_pressure_low' && p.id !== 'pwr_heatup' && !e.while) b.push(w + ': no reading that tells it from a leak'); }); }); }); return b; }
var P = RD.MANUAL_PROCEDURES.pwr2, copy = JSON.parse(JSON.stringify(P)), b = lists(P); ck('no list holds a limit, and a trip or a low pressure says what tells it from a fault', !b.length, b.join('; '));
copy.filter(function (p) { return p.id === 'pwr_raise_power'; })[0].steps[2].alarms.push({ id: 'heatup_rate_high', why: 'x.' }); ck('   red when broken: a limit on a list', lists(copy).length === 1);

/* BROKEN: each form must turn its cases red */
var track = IL._trackAlarms, names = Object.keys(CASES);
function broken(what, mk, want) { IL._trackAlarms = mk; var bad = want.filter(function (i) { return CASES[names[i]]() === true; }); IL._trackAlarms = track; ck('   red when broken: ' + what, !bad.length, 'still green: ' + bad.map(function (i) { return names[i]; }).join('; ')); }
broken('any alarm on a list is Expected (as it was)', function (s) { track.call(this, s); var A = this.checklist.alarmSt.on; Object.keys(A).forEach(function (k) { A[k].ok = true; }); }, [1, 2, 3, 5, 6]);
broken('Continue lets the step in hand take what is on', function (s) { var c = this.checklist; if (c.seenIdx !== c.idx) { c.seenIdx = c.idx; c.alarmSt = null; } track.call(this, s); (c.alarmSt.on.reactor_trip || {}).ok = true; }, [1]);
broken('the readings (`while`) are not looked at', function (s) { var L = (this.checklist.proc.steps[this.checklist.idx] || {}).alarms || [], w = L.map(function (e) { var x = e.while; delete e.while; return x; }); track.call(this, s); L.forEach(function (e, i) { if (w[i]) e.while = w[i]; }); }, [2, 3]);
broken('a trip or an injection the step does not list ends nothing (as it was)', function (s) { if (this.checklist.alarmSt) this.checklist.alarmSt.was = null; track.call(this, s); }, [7, 8, 9]);
broken('injection alone is not looked at', function (s) { track.call(this, Object.assign({}, s, { control_state: Object.assign({}, s.control_state, { si_actuated: false }) })); }, [8]);
broken('the end is forgotten in a save', function (s) { var M = this.checklist.alarmSt; if (M) M.off = false; track.call(this, s); }, [7]);
/* A CRITICAL ALARM THAT COMES BACK (2026-12-27): within 5 plant-minutes of its last arrival it leaves the clock alone. The real service at 10x, the alarm list put in by hand; S = the clock fell to 1x. MEASURED on the plant
 * (small break, the list's route, 100 to 111 min): 12 stops before, 2 after. */
var SP = RD.SimulationService.prototype;
function again() {
  var al = function (id, pr) { return { id: id, state: 'active_unacknowledged', priority: pr || 'critical', tile_label: id }; }, L = [], hook = function (v) { v.attentionStops = true; v.running = true; v.layer.getAlarms = function () { return L; }; return v; };
  var put = function (v, l, wait) { L = l; v.simTime += wait || 0; v.timeAcceleration = 10; v.tick(); return v.timeAcceleration === 1 ? 'S' : '-'; }, back = function (v, a, wait) { put(v, []); return put(v, [a], wait); }, load = function (st) { var q = Q.boot('hot_full_power'); q.loadState(JSON.parse(JSON.stringify(st))); return hook(q); };
  var A = al('one'), B = al('two'), W = al('three', 'warning'), v = hook(Q.boot('hot_full_power')), o = {}; put(v, []); put(v, []); var before = JSON.parse(JSON.stringify(v.saveState()));
  o.first = back(v, A, 5); o.again = back(v, A, 60); o.other = back(v, B, 5); o.rolling = back(v, A, 280); var st = JSON.parse(JSON.stringify(v.saveState())); o.late = back(v, A, 320); o.warning = back(v, W, 5) + back(v, W, 60);
  put(v, []); v._watchAt = v.simTime + 10; o.warp = v._droppingAlarm([B, A], [{ id: 'two', state: 'active_unacknowledged' }]) ? 'S' : '-'; v._watchAt = v.simTime + 400; o.warp_late = v._newAlarmOfPriority([A], [], false) ? 'S' : '-'; v._watchAt = null;
  var q = load(st); put(q, [A]); o.loaded = back(q, A, 60); q = load(before); put(q, []); o.rewound = back(q, A, 5); delete st.metadata.crit_at; q = load(st); put(q, [A]); o.old_save = back(q, A, 60);
  v.handleCommand({ action: 'reset', plant_id: 'pwr2', initial_state: 'hot_full_power' }); hook(v); put(v, []); o.reset = back(v, A, 5); back(v, A, 5); put(v, []); v.handleCommand({ action: 'scram' }); o.scram = put(v, [A], 5);
  return Object.keys(o).map(function (k) { return k + ' ' + o[k]; }).join(', '); }
var WANT = 'first S, again -, other S, rolling -, late S, warning SS, warp -, warp_late S, loaded -, rewound S, old_save S, reset S, scram S', got = again();
ck('a critical alarm back within 5 plant-minutes leaves the clock alone; a first one, another one, a warning and a scram stop it; reset, load and rewind keep the right memory', got === WANT, got);
[['no memory', '_critAgain', function () { return false; }], ['the memory not cleared by a reset or a load', 'loadState', function (s) { var m = this._critAt, r = SP0.apply(this, arguments); this._critAt = Object.assign({}, m, { one: s.metadata.sim_time }); return r; }],
 ['any priority is let through', '_critAgain', function (a) { return this.simTime - (this._w = this._w || {})[a.id] < 300 || (this._w[a.id] = this.simTime, false); }], ['the time inside a WARP broadcast not looked at', '_critAgain', function (a) { var w = this._watchAt; this._watchAt = null; var r = CA0.call(this, a); this._watchAt = w; return r; }]].forEach(function (q) {
  var keep = SP[q[1]]; if (q[1] === 'loadState') SP0 = keep; else CA0 = keep; SP[q[1]] = q[2]; var g = again(); SP[q[1]] = keep; ck('   red when broken: ' + q[0], g !== WANT, g); });
var SP0, CA0;
/* ...the same through one whole broadcast at 3600x, 360 plant-seconds long: the watch in the loop judges the return, and the end of the broadcast, more than 5 minutes after the last arrival, must not judge it again. L = the speed the clock is left at */
function warp() { return [[1, 10], [1, 55], [1, 200], [0, 10]].map(function (q) {
  var A = { id: 'one', state: 'active_unacknowledged', priority: 'critical', tile_label: 'one' }, on = Infinity, v = Q.boot('hot_full_power'); v.attentionStops = true; v.running = true; v.configurePacing({ warp: true });
  v.layer.getAlarms = function () { var t = (v._watchAt != null ? v._watchAt : v.simTime) - on; return t >= 0 && t < 30 ? [A] : []; }; for (var i = 0; i < 5; i++) v.tick();
  if (q[0]) { on = 0; v.tick(); on = Infinity; for (i = 0; i < 5; i++) v.tick(); }
  v.timeAcceleration = 3600; v._applyTier(); var t = v.simTime; on = t + q[1]; v.tick(); return q.join('+') + ' ' + v.timeAcceleration + (q[0] && v.simTime - t < 301 ? ' (short: ' + (v.simTime - t).toFixed(0) + ' s)' : ''); }).join(', '); }
var WW = '1+10 3600, 1+55 3600, 1+200 3600, 0+10 1', wg = warp(); ck('at 3600x a return of 30 s, 10, 55 or 200 s into a broadcast rides on, a first arrival stops', wg === WW, wg);
CA0 = SP._critAgain; SP._critAgain = function (a) { if (this._watchAt == null) this._critNoted = null; return CA0.call(this, a); }; wg = warp(); SP._critAgain = CA0; ck('   red when broken: the end of the broadcast judges the return again', wg !== WW, wg);
broken('a moment out is a new raise (as it was)', function (s) { var M = this.checklist.alarmSt; if (M) M.gone = {}; track.call(this, s); }, [12]);
broken('the word is kept for as long as the alarm then stays on (as it was)', function (s) { var A = (this.checklist.alarmSt || {}).on || {}; Object.keys(A).forEach(function (k) { delete A[k].back; }); track.call(this, s); }, [13, 14]);
/* ...BUT A RETURN THAT STAYS STOPS THE CLOCK (2026-12-28, review of 1.12.1-rc1): lit for 60 plant-seconds, once, as a first arrival does. Read each way: plant-seconds from the return to the stop, the speed left, and the stops in the 5 minutes after it.
 * `lit(t)`: the alarm list as a function of plant time, so an alarm out for a second inside a broadcast is out for the service as well. */
function stays() {
  var mk = function (speed, lit, st) { var v = Q.boot('hot_full_power'); if (st) v.loadState(JSON.parse(JSON.stringify(st))); v.attentionStops = true; v.running = true; v.configurePacing({ warp: true });
    v.layer.getAlarms = function () { var s = lit(v._watchAt != null ? v._watchAt : v.simTime); return s ? [{ id: 'one', state: s === 2 ? 'active_acknowledged' : 'active_unacknowledged', priority: 'critical', tile_label: 'One' }] : []; }; if (!st) v.tick(); v.timeAcceleration = speed; v._applyTier(); return v; };
  /* first arrival at 20 s (its own stop, the player presses the speed again), out at 40, back at `back` */
  var ride = function (speed, lit, o) { o = o || {}; var v = mk(speed, lit), stops = [], back = null, sn, sp; if (o.expect) v._stepExpectsAlarm = function () { return v.simTime > 45; };
    while (v.simTime < (o.end || 460)) { sn = v.tick(); sp = sn.metadata.speed_snap; if (o.take && v.simTime >= o.take) { o.st = v.saveState(); o.take = null; } if (o.save && v.simTime >= o.save) { v = mk(speed, lit, o.st || v.saveState()); o.save = null; }
      if (sp) stops.push(v.simTime.toFixed(0) + (/^(alarm|transient)$/.test(sp.reason) && sp.detail === 'new alarm: One' && sp.alarm === 'one' ? '' : ' ' + JSON.stringify(sp)) + '>' + v.timeAcceleration); if (v.timeAcceleration < speed) { v.timeAcceleration = speed; v._applyTier(); } }
    return stops.slice(1).join(' ') || '-'; };
  var L = function (back, f) { return function (t) { return t >= 20 && t < 40 || t >= back && (!f || f(t - back)); }; }, o = {};
  o.stays10 = ride(10, L(50)); o.stays60 = ride(60, L(50)); o.stays600 = ride(600, L(50)); o.stays3600 = ride(3600, L(50));
  o.surges = ride(60, L(50, function (d) { return d % 33 < 30; })); o.surges3600 = ride(3600, L(50, function (d) { return d % 33 < 30; }));
  o.late3600 = ride(3600, function (t) { return t >= 20 && t < 400 || t >= 405 && (t - 405) % 33 < 30; }, { end: 700 });   // on for 6 minutes, out and in again inside one broadcast: that arrival stops, the surges after it ride
  o.blink = ride(60, L(50, function (d) { return d % 30 < 26 || d % 30 >= 28; }));   // out for 2 s in every 30, between two broadcasts
  o.seen = ride(10, function (t) { return t >= 20 && t < 40 ? 1 : t >= 50 ? t >= 90 ? 2 : 1 : 0; }); o.expected = ride(10, L(50), { expect: 1 });
  o.saved = ride(10, L(50), { save: 80 }); o.rewound = ride(10, L(50), { take: 70, save: 95 }); return Object.keys(o).map(function (k) { return k + ' ' + o[k]; }).join(', '); }
var STAY = 'stays10 111>1, stays60 114>1, stays600 110>1, stays3600 110>1, surges -, surges3600 -, late3600 405>60, blink -, seen -, expected -, saved 111>1, rewound 111>1', sg = stays();
ck('a critical alarm that comes back and stays on 60 plant-seconds stops the clock once, at 10x to 3600x, saved and loaded or rewound in the middle; 30 s surges, one the player acknowledged and one the step expects ride', sg === STAY, sg);
[['a return that stays never stops it (1.12.1-rc1)', '_critStayed', function () { return null; }], ['the alarm looked at once a broadcast', '_critLook', function (now, at) { if (now && this._watchAt == null) return K0.call(this, now, at); }],
 ['not kept in a save', 'saveState', function () { var r = K0.apply(this, arguments); delete r.metadata.crit_back; return r; }], ['it stops again and again', '_noteCriticals', function () { var b = Object.assign({}, this._critBack); K0.apply(this, arguments); this._critBack = b; }],
 ['a drop inside a WARP broadcast is not remembered', '_critAgain', function (a) { var r = K0.call(this, a); if (!r && this._watchAt != null) { delete this._critAt[a.id]; delete this._critNoted[a.id]; } return r; }]].forEach(function (q) {
  K0 = SP[q[1]]; SP[q[1]] = q[2]; var g = stays(); SP[q[1]] = K0; ck('   red when broken: ' + q[0], g !== STAY, g); });
var K0;
console.log('\n  run_expected_alarms: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
