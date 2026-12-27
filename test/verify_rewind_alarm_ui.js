/*
 * verify_rewind_alarm_ui.js: two finds of the newcomers' play test of 1.12.0-rc4, on the page (Chromium). ALARM: after a rewind to before an alarm went out, the alarm shows the time it lit, not the moment
 * of the rewind (Reactor Trip read 05:30:44 for 00:42:28). CLOCK: Startup step 13, "When REACTOR POWER reads 1.5 % or more, type 100", runs at 10× while it waits for the reading; it stood at 1×.
 * Each also runs with its part taken out (INJECTED). Run: node test/verify_rewind_alarm_ui.js
 */
'use strict';
var path = require('path'), fs = require('fs'), UI = path.join(__dirname, '..', 'ui'), pass = 0, fail = 0, b;
function ck(n, ok, d) { ok ? pass++ : fail++; console.log((ok ? 'PASS' : 'FAIL') + '  ' + n + (d != null ? '   (' + JSON.stringify(d).slice(0, 400) + ')' : '')); }
async function open(ic, cut) {
  var p = await b.newPage({ viewport: { width: 1600, height: 1000 } });
  if (cut) await p.route('**/ui/app.js*', function (r) { var t = fs.readFileSync(path.join(UI, 'app.js'), 'utf8'), u = t.split(cut[0]).join(cut[1]); if (u === t) throw new Error('nothing to break'); return r.fulfill({ body: u, contentType: 'text/javascript' }); });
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
async function clock(cut) {
  var p = await open('hot_zero_power', cut); await p.evaluate(function () { var v = RD.__dev.service(); v.attentionStops = false; v.handleCommand({ action: 'start_checklist', procedure_id: 'pwr_startup' }); v.instructor.checklist.idx = 12; v.instructor.checklist.accsState = null; if (!v.running) document.querySelector('#playBtn').click(); });
  await p.waitForTimeout(700); var o = {}, at = function () { return p.evaluate(function () { return RD.__dev.service().timeAcceleration; }); }; o.before50 = await at(); await p.evaluate(function () { RD.__dev.service().handleCommand({ action: 'set_feed_pump_speed', pct: 5 }); });
  await p.waitForTimeout(6000); o.waiting = await at(); await p.close(); return o;
}
(async function () {
  b = await require('playwright').chromium.launch({ headless: true, args: ['--mute-audio'] });
  var good = function (r) { return !!r.lit && r.later === r.lit && r.out === null && r.rewound === r.lit; }, r = await alarm(); ck('ALARM: after the rewind Reactor Trip shows the time it lit', good(r), r);
  r = await alarm(['alarmSeen[a.id] = alarmWas(a.id, a.priority, now)', 'alarmSeen[a.id] = now']); ck('INJECTED: the moment of the rewind', !good(r) && !!r.rewound, r);
  r = await clock(); ck('CLOCK: Startup 13 waits for 1.5 % at 10×, and at 1× for the number before it', r.before50 === 1 && r.waiting === 10, r);
  r = await clock([' && !(m && m.i >= 0 && m.when && !cklHlWhenMet(a.st, a.ck, cklActiveAccsHead(a.st, a.ck)))', '']); ck('INJECTED: the wait counts as a number not typed yet', r.waiting === 1, r);
  console.log('\n' + pass + ' passed, ' + fail + ' failed'); await b.close(); process.exit(fail ? 1 : 0);
})().catch(function (e) { console.log('FAIL  ' + (e && e.stack || e)); process.exit(1); });
