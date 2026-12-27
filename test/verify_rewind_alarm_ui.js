/*
 * verify_rewind_alarm_ui.js: two finds of the newcomers' play test of 1.12.0-rc4, on the page (Chromium). ALARM: after a rewind to before an alarm went out, the alarm shows the time it lit, not the moment
 * of the rewind (Reactor Trip read 05:30:44 for 00:42:28). CLOCK: Startup step 13, "When REACTOR POWER reads 1.5 % or more, type 100", runs at 10× while it waits for the reading; it stood at 1×.
 * AGAIN (reviewer, same day): trip, rewind, trip again: the second trip has its own time (it read the first's, 00:00:21 for 00:00:45); a second rewind to between and one to before both. LOAD: a save made earlier or later in the run shows the times it was made with.
 * Each also runs with its part taken out (INJECTED). Run: node test/verify_rewind_alarm_ui.js
 */
'use strict';
var path = require('path'), fs = require('fs'), UI = path.join(__dirname, '..', 'ui'), pass = 0, fail = 0, b;
function ck(n, ok, d) { ok ? pass++ : fail++; console.log((ok ? 'PASS' : 'FAIL') + '  ' + n + (d != null ? '   (' + JSON.stringify(d).slice(0, 400) + ')' : '')); }
async function open(ic, cut) {
  var p = await b.newPage({ viewport: { width: 1600, height: 1000 } });
  /* cut: [from, to, file] or a list of them */
  for (let c of cut ? (Array.isArray(cut[0]) ? cut : [cut]) : []) await p.route('**/' + (c[2] || 'ui/app.js') + '*', function (r) { var t = fs.readFileSync(path.join(UI, '..', c[2] || 'ui/app.js'), 'utf8'), u = t.split(c[0]).join(c[1]); if (u === t) throw new Error('nothing to break'); return r.fulfill({ body: u, contentType: 'text/javascript' }); });
  await p.goto('file://' + path.join(UI, 'shell.html') + '?engine=pwr2&dev=1&init=' + ic); await p.waitForTimeout(1500); await p.keyboard.press('Escape'); await p.waitForTimeout(300); return p;
}
async function alarm(cut) {
  var p = await open('hot_full_power', cut), r = await p.evaluate(async function () {
    var v = RD.__dev.service(), wait = function (n) { return new Promise(function (d) { setTimeout(d, n); }); }, adv = function (n) { v.running = true; for (var i = 0; i < n; i++) v.tick(); v.stop(); v._broadcast(v._assembleWithInstructor()); };
    var at = function () { var m = /(\d\d:\d\d:\d\d)Reactor Trip/.exec(document.querySelector('#alarmStack').textContent); return m ? m[1] : null; }, o = {}; v.attentionStops = false; v.stop();
    adv(20); v.handleCommand({ action: 'scram' }); adv(3); await wait(200); o.lit = at(); v.handleCommand({ action: 'set_speed', value: 10 }); adv(1500); v.handleCommand({ action: 'start_checklist', procedure_id: 'pwr_cooldown' }); adv(3); await wait(200); o.later = at();
    v.handleCommand({ action: 'reset_rps' }); adv(100); await wait(300); o.out = at(); v.handleCommand({ action: 'rewind', steps: 1, exact: true }); await wait(400); o.rewound = at(); o.now = Math.round(v.simTime); o.cps = v.checkpoints.map(function (c) { return Math.round(c.metadata.sim_time); }).join(); return o;
  }); await p.close(); return r;
}
/* what the board shows for Reactor Trip beside the moment it was pressed, through trips, rewinds and loads */
async function again(cut) {
  var p = await open('hot_full_power', cut), r = await p.evaluate(async function () {
    var v = RD.__dev.service(), wait = function () { return new Promise(function (d) { setTimeout(d, 200); }); }, adv = function (n) { v.running = true; for (var i = 0; i < n; i++) v.tick(); v.stop(); v._broadcast(v._assembleWithInstructor()); };
    var sec = async function () { await wait(); var m = /(\d\d):(\d\d):(\d\d)Reactor Trip/.exec(document.querySelector('#alarmStack').textContent); return m ? m[1] * 3600 + m[2] * 60 + +m[3] : null; };
    var trip = async function () { var t = v.simTime; v.handleCommand({ action: 'scram' }); adv(3); var s = await sec(); return s != null && Math.abs(s - t) <= 1.5; }, back = function (n) { v.handleCommand({ action: 'rewind', steps: n, exact: true }); }, o = {}, t2, a, b;
    v.attentionStops = false; v.stop(); adv(5); v.checkpoints = []; v._pushCheckpoint(); adv(200); o.first = await trip(); adv(50); a = JSON.parse(JSON.stringify(v.saveState())); o.t1 = await sec(); adv(600);
    back(1); o.gone = await sec(); adv(450); o.second = await trip(); t2 = await sec(); o.apart = t2 - o.t1; adv(50); v._pushCheckpoint(); adv(50); v.handleCommand({ action: 'reset_rps' }); adv(100); o.out = await sec();
    back(1); o.between = (await sec()) === t2; b = JSON.parse(JSON.stringify(v.saveState())); o.points = v.checkpoints.length; back(2); if (v.simTime > 5) back(1); o.at = Math.round(v.simTime); o.before = await sec(); adv(700); o.third = await trip();
    v.loadState(a); o.early = (await sec()) === o.t1; adv(20); o.stays = (await sec()) === o.t1; v.loadState(b); o.late = (await sec()) === t2; delete a.metadata.alarm_times; v.loadState(a); o.old = (await sec()) != null; return o;
  }); await p.close(); return r;
}
async function clock(cut) {
  var p = await open('hot_zero_power', cut); await p.evaluate(function () { var v = RD.__dev.service(); v.attentionStops = false; v.handleCommand({ action: 'start_checklist', procedure_id: 'pwr_startup' }); v.instructor.checklist.idx = 12; v.instructor.checklist.accsState = null; if (!v.running) document.querySelector('#playBtn').click(); });
  await p.waitForTimeout(700); var o = {}, at = function () { return p.evaluate(function () { return RD.__dev.service().timeAcceleration; }); }; o.before50 = await at(); await p.evaluate(function () { RD.__dev.service().handleCommand({ action: 'set_feed_pump_speed', pct: 5 }); });
  await p.waitForTimeout(6000); o.waiting = await at(); await p.close(); return o;
}
(async function () {
  b = await require('playwright').chromium.launch({ headless: true, args: ['--mute-audio'] });
  var good = function (r) { return !!r.lit && r.later === r.lit && r.out === null && r.rewound === r.lit; }, r = await alarm(); ck('ALARM: after the rewind Reactor Trip shows the time it lit', good(r), r);
  r = await alarm(['this.alarmTimes = m.alarm_times ? JSON.parse(JSON.stringify(m.alarm_times)) : {};', '', 'layers/simulation_service.js']); ck('INJECTED: the moment of the rewind', !good(r) && !!r.rewound, r);
  var ag = function (r) { return r.first && r.gone === null && r.second && r.apart > 20 && r.out === null && r.between && r.before === null && r.third; }, ld = function (r) { return r.early && r.stays && r.late && r.old; };
  r = await again(); ck('AGAIN: trip, rewind, trip again: each trip has its own time, also after a second and a third rewind', ag(r), r); ck('LOAD: a save made before or after shows the times it was made with, one without the field loads', ld(r), r);
  r = await again([['if (!liveIds[id]) delete times[id];', ''], ['this.alarmTimes = m.alarm_times ? JSON.parse(JSON.stringify(m.alarm_times)) : {};', '', 'layers/simulation_service.js']]); ck('INJECTED: the time of the trip that was rewound away is kept', !ag(r) && !r.second, r);
  r = await again(['this.alarmTimes = m.alarm_times ? JSON.parse(JSON.stringify(m.alarm_times)) : {};', '', 'layers/simulation_service.js']); ck('INJECTED: the save does not give the times back', !ld(r) && !r.between && !r.early, r);
  r = await clock(); ck('CLOCK: Startup 13 waits for 1.5 % at 10×, and at 1× for the number before it', r.before50 === 1 && r.waiting === 10, r);
  r = await clock([' && !(m && m.i >= 0 && m.when && !cklHlWhenMet(a.st, a.ck, cklActiveAccsHead(a.st, a.ck)))', '']); ck('INJECTED: the wait counts as a number not typed yet', r.waiting === 1, r);
  console.log('\n' + pass + ' passed, ' + fail + ' failed'); await b.close(); process.exit(fail ? 1 : 0);
})().catch(function (e) { console.log('FAIL  ' + (e && e.stack || e)); process.exit(1); });
