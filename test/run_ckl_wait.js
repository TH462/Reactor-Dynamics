/* run_ckl_wait.js -- A PLAYER WHO DOES NOT PRESS CONTINUE AT ONCE (review of 1.12.0-rc1, 2026-12-24). For every step of the nine walkthroughs: Continue is lit, the player waits and touches nothing, and after
 * 5, 30 and 60 plant-minutes Continue must still be lit, or the orders on the card must bring it back within BACK_MIN plant-minutes (the player of run_ckl_phone_line.js follows them). MEASURED before: Lower Power 1 took
 * BORON 890 as told, went dark after 5 plant-minutes and asked for 890 with 890 in the box; Raise Power 3 went dark after 80 and asked for WITHDRAW with the rods at the top.
 * Full stack, no browser. The wait is made on a copy (a save made when Continue lit, loaded again); the ride itself goes on without waiting. A mark that finds Continue dark is followed on a copy too.
 *   node test/run_ckl_wait.js      Startup, Shutdown Parts 1 and 2, and the red forms        _b  Raise Power, Hold Power        _c  Heatup, Pressure Control, SG Level        _d  Cooldown
 *   --only=pwr_startup  --steps=1,2 (which steps are waited in)  --log                       measurement knobs */
var Q = require('./run_ckl_phone_line.js'), RD = globalThis.RD, MARKS = [5, 30, 60], BACK_MIN = 120, A = process.argv;
var arg = function (k) { return (A.filter(function (a) { return a.indexOf('--' + k + '=') === 0; })[0] || '').slice(k.length + 3); };
/* a wait that ends in a trip, known and accepted: the player has just set the plant moving on purpose, the card says to go on, and Rewind is offered. One that holds again must leave the list */
var ACCEPTED = {
  pwr_startup: { 10: 'the reactor is critical and nobody stops the rise; step 11 does. The card says to press Continue within 5 plant-minutes', 12: 'power rises until the feedwater of step 13 comes. The card says to press Continue within 5 plant-minutes' },
  pwr_sg_level: { 2: 'the feed is 50 gpm short on purpose, and the level falls until step 3 feeds more. The card says to press Continue at once', 4: 'the load is raised with the feed left alone on purpose, and the level falls until step 5. The card says to press Continue at once' } };
var FROM = { pwr_startup: ['hot_zero_power', 200], pwr_raise_power: ['low_power', 120], pwr_hold_power: ['full_power_fresh', 420], pwr_grid_day: ['hot_full_power', 900], pwr_lower_power: ['hot_full_power', 120], pwr_shutdown: ['full_power_fresh', 60],
  pwr_heatup: ['cold_shutdown', 700], pwr_cooldown: ['hot_zero_power', 700], pwr_pressure_control: ['hot_full_power', 60], pwr_sg_level: ['50_percent', 60] };
function tripped(s) { var x = s.instruments.rps_scrammed; return !!((x && typeof x === 'object' ? x.value : x) || (s.true_state || {}).scrammed || (s.rps_state || {}).scrammed); }
function copy(svc, ic) { var w = Q.boot(ic), s; w.loadState(JSON.parse(JSON.stringify(svc.saveState()))); w.running = true; s = w.tick(); return { svc: w, s: w.tick() || s }; }
/* Continue counts as dark from plant-minute 3: a check that needs a stretch of readings ("LOAD left alone for 2 plant-minutes") earns it again after a load.
 * -> { ride, steps: [{ step, dark: first plant-minute Continue was dark, marks: ['lit' | 'back after 12' | 'NOT BACK: ...'] }] } */
function waits(id, only, marks) {
  var ic = FROM[id][0], trip0 = /shutdown|cooldown/.test(id), out = [];
  var back = function (svc) { return Q.play(svc, id, { react_s: 3, max_min: BACK_MIN, resume: true, until_lit: true, scrammed: trip0 }); };
  var ride = Q.play(Q.boot(ic), id, { react_s: 3, max_min: FROM[id][1], scrammed: trip0, branch: function (svc, step, s0) {
    var r = { step: step + 1, dark: null, marks: [] }, K = marks || MARKS;
    if (!only || only.indexOf(step + 1) >= 0) { var w = copy(svc, ic), s = w.s, t0 = s0.metadata.sim_time, was = tripped(s0); svc = w.svc; svc.handleCommand({ action: 'set_speed', value: 10 });
      for (var k = 0; k < K.length; k++) {
        while ((s.metadata.sim_time - t0) / 60 < K[k]) { s = svc.tick() || s; if (r.dark == null && s.metadata.sim_time - t0 > 180 && !(s.instructor.checklist || {}).awaiting_ack) { r.dark = +((s.metadata.sim_time - t0) / 60).toFixed(1); r.open = ((s.instructor.checklist || {}).accs || []).map(function (a, i) { return a.met ? '' : RD.MANUAL_PROCEDURES.pwr2.filter(function (p) { return p.id === id; })[0].steps[step].accs[i].tick; }).filter(Boolean).join(' + '); } }
        var c = s.instructor.checklist || {}; if (!was && tripped(s)) { r.marks.push('NOT BACK: the reactor tripped'); break; }
        if (c.awaiting_ack || c.complete) { r.marks.push('lit'); continue; }
        var b = back(copy(svc, ic).svc); r.marks.push(b.end === 'lit' ? 'back after ' + b.min : 'NOT BACK: ' + b.end); }
      out.push(r); if (A.indexOf('--log') >= 0) console.log('    ' + id + ' ' + r.step + ': ' + r.marks.join(', ') + (r.dark == null ? '' : '; dark at ' + r.dark + ', open: ' + r.open)); } } });
  return { ride: ride, steps: out };
}
/* an accepted wait may end in one way only: the reactor trips, and not before the 30-minute mark. A trip at 5 plant-minutes, or a card that does not bring Continue back, is red on an accepted step too */
function known(r) { return r.marks.every(function (m, i) { return !/^NOT/.test(m) || (m === 'NOT BACK: the reactor tripped' && MARKS[i] >= 30); }); }
/* the longest a player who follows the card waited for Continue to light again */
function longest(w) { var t = 0, n = 0; w.steps.forEach(function (r) { r.marks.forEach(function (m) { var q = /^back after ([\d.]+)/.exec(m); if (q && +q[1] > t) { t = +q[1]; n = r.step; } }); }); return t ? ', the longest way back ' + t + ' plant-minutes (step ' + n + ')' : ', never dark at a mark'; }
function bad(w) { return w.steps.filter(function (r) { return r.marks.some(function (m) { return /^NOT/.test(m); }); }); }
var pass = 0, fail = 0;
function ck(n, ok, note) { if (ok) pass++; else fail++; console.log((ok ? '  PASS  ' : '  FAIL  ') + n + (note ? '\n        ' + note : '')); }
function say(r) { return r.step + ' (' + r.marks.map(function (m, i) { return MARKS[i] + ' min: ' + m; }).join('; ') + (r.dark == null ? '' : '; dark at ' + r.dark + ', open: ' + r.open) + ')'; }
function part(ids, name, more) {
  if (arg('only')) ids = arg('only').split(',');
  ids.forEach(function (id) { var t = Date.now(), only = arg('steps') ? arg('steps').split(',').map(Number) : null, w = waits(id, only), n = RD.MANUAL_PROCEDURES.pwr2.filter(function (p) { return p.id === id; })[0].steps.length, b = bad(w), a = ACCEPTED[id] || {};
    var no = b.filter(function (r) { return !a[r.step] || !known(r); }), gone = Object.keys(a).filter(function (k) { return (!only || only.indexOf(+k) >= 0) && !b.some(function (r) { return r.step === +k; }); });
    ck(id + ': after a wait of 5, 30 or 60 plant-minutes on every step Continue is lit, or the card brings it back', w.ride.end === 'complete' && (only || w.steps.length === n + 1 - w.steps[0].step) && !no.length && !gone.length,
      (w.ride.end === 'complete' ? '' : 'the ride itself: ' + Q.say(w.ride) + ' | ') + w.steps.length + ' of ' + n + ' steps' + (w.steps[0].step > 1 ? ' (this start opens on step ' + w.steps[0].step + ')' : '') + longest(w) + (no.length ? ' | NOT BACK: ' + no.map(say).join(' | ') : '') + (gone.length ? ' | accepted, but now it holds: ' + gone.join() : '') +
      w.steps.filter(function (r) { return r.dark != null && no.indexOf(r) < 0; }).map(function (r) { return '\n        ' + (a[r.step] ? 'accepted, ' + a[r.step] + ': ' : 'dark for a time: ') + say(r); }).join('') + '  [' + ((Date.now() - t) / 1000).toFixed(0) + ' s]'); });
  if (more && !arg('only')) more();
  console.log('\n  ' + name + ': ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
}
module.exports = { part: part, waits: waits, bad: bad, ck: ck, say: say };
if (require.main !== module) return;
part(['pwr_startup', 'pwr_lower_power', 'pwr_shutdown'], 'run_ckl_wait', function () {
  var T = 'NOT BACK: the reactor tripped'; ck('an accepted step is accepted for a trip at the 30-minute mark or later, and for nothing else', known({ marks: ['lit', T] }) && !known({ marks: [T] }) && !known({ marks: ['lit', 'NOT BACK: not finished after 120 plant-minutes'] }));
  var P = function (id) { return RD.MANUAL_PROCEDURES.pwr2.filter(function (p) { return p.id === id; })[0]; }, e = P('pwr_lower_power').steps[0].accs[0], b, s1 = P('pwr_lower_power').steps[0], new1 = [s1.do, s1.accs];
  /* THE CARD OF 1.11 AND 1.12: a number worked out from a reading that moves. Since 2026-12-28 Lower Power 1 counts from the box itself and no walkthrough has this form; the layer still
   * reads it for the next one, so its checks ride the old first step here, and the step goes back at the end */
  s1.do = [{ t: 'Type 680 in Boron target, or "In the coolant" plus 30 if that is more. Press Enter.', t_num: 'Type {num} in Boron target and press Enter.', num: { p: 'boron_ppm', from: 650, plus: 30, else: 680, box: 'boron_target_ppm', tol: 10, again: 15 }, rows: [0] }];
  s1.accs = [e = { cmd: { action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 680 }, p: 'boron_target_descent_err_ppm', op: '<', v: 0.5, exact: true, num: true, now: true, hl: ['Boron Target'], tick: 'Boron target set', label: 'Boron target set' }];
  e.num = false; try { b = bad(waits('pwr_lower_power', [1], [5, 30])); } finally { e.num = true; }
  ck('   red when broken: Lower Power 1 is checked against the Boron reading, not against the number on the card', b.length === 1, b.map(say).join());
  /* the start after Hold Power or the climb: BORON CHEM near 860, so the card works the number out (890). MEASURED before: dark after 5 plant-minutes, "Type 890" with 890 in the box */
  var hot = function (old) { var v = Q.boot('full_power_fresh'), s, n = 0; v.handleCommand({ action: 'start_checklist', procedure_id: 'pwr_lower_power' }); v.running = true; for (var i = 0; i < 8; i++) s = v.tick() || s;
    var num = s.instructor.checklist.do_num[0]; v.handleCommand({ action: 'set_auto_setpoint', channel_id: 'boron_conc', value: num }); v.handleCommand({ action: 'set_speed', value: 10 }); var t0 = s.metadata.sim_time, lit = 0;
    while (s.metadata.sim_time - t0 < 3600) { s = v.tick() || s; var c = s.instructor.checklist; if (c.awaiting_ack) lit = 1; else if (lit && !n) n = (s.metadata.sim_time - t0) / 60;
      if (old && lit === 1 && s.metadata.sim_time - t0 > 600) { lit = 2; var w = Q.boot('full_power_fresh'); var sv = JSON.parse(JSON.stringify(v.saveState())); if (old === 'older') delete sv.instructor.checklist.do_num; w.loadState(sv); w.running = true; v = w; } if (lit === 2 && c.do_num && c.do_num[0] !== num) return 'the card says ' + c.do_num[0] + ' after a load, not ' + num; }
    return num < 850 ? 'the start does not ask for a sum: ' + num : !lit ? 'Continue never lights' : n ? 'dark after ' + n.toFixed(1) + ' plant-minutes with ' + num + ' in the box' : ''; };
  ck('Lower Power 1 from the Boron reading near 860: the number typed as told keeps its tick for a plant-hour', !hot(), hot()); ck('...and through a save and a load', !hot('load'), hot('load'));
  ck('...and in a save of an older version, which has no number: the one in the box counts', !hot('older'), hot('older'));
  /* the number is worked out again only while the box does not have it and BORON CHEM has moved by 15 ppm */
  var num = function (box, chem) { var v = Q.boot('full_power_fresh'), I = v.instructor, s; v.handleCommand({ action: 'start_checklist', procedure_id: 'pwr_lower_power' }); v.running = true; for (var i = 0; i < 8; i++) s = v.tick() || s;
    var set = function (c, x) { var q = JSON.parse(JSON.stringify(s)); q.instruments.boron_analyzer = c; q.automation.channels.forEach(function (ch) { if (ch.id === 'boron_conc') ch.setpoint = x; }); I._lastSnapshot = q; return I._doNum()[0]; }; I._numSt = null; return set(860, 860) + ',' + set(chem, box); }, q = [num(890, 885), num(860, 870), num(920, 885)].join(' ');
  ck('the number stands while it is in the box or the Boron reading has hardly moved, and is worked out again when neither is so', q === '890,890 890,890 890,915', q);
  e.num = false; b = hot(); e.num = true; ck('   red when broken: checked against the Boron reading', /^dark/.test(b), b); s1.do = new1[0]; s1.accs = new1[1];
});
