/* verify_warp_back_ui.js: the way back to the time warp in a walkthrough (owner, 2026-12-26: "it dropped me out of time warp and if I didn't notice would have been annoying because I would have been stuck trying to do it in
 * real time"). Startup Part 3 step 4 on the page: ALARM: a new alarm takes the clock to 1x, the card says so at the workstep with one button, and the button goes back to the speed the step runs at. PICK: never faster than the
 * speed the player pressed. OWN: a player who presses 1x is offered nothing. HELD: WITHDRAW held at once at 1x with SLOW lit goes up to 10x and no further; with MED lit it stays. RULE: after the 10x of a rod rule the
 * player's own speed is put back. STILL: the button moves nothing in the card. Each with its part taken out (INJECTED).   Run: node test/verify_warp_back_ui.js */
'use strict';
var path = require('path'), fs = require('fs'), ROOT = path.join(__dirname, '..'), pass = 0, fail = 0, b, p;
function ck(n, ok, d) { ok ? pass++ : fail++; console.log((ok ? 'PASS' : 'FAIL') + '  ' + n + (ok && !/INJ/.test(n) || d == null ? '' : '   (' + JSON.stringify(d).slice(0, 400) + ')')); }
/* step 4, everything typed, ΔREF held at `dref` °F by its instrument; the service is stepped by hand, a tenth of a second of the wall in each picture */
async function open(dref, ch) {
  var c = await b.newContext({ viewport: { width: 1600, height: 1000 } }); p = await c.newPage(); p.errs = []; p.hit = 0; p.on('pageerror', function (e) { p.errs.push(e.message); });
  if (ch) await p.route('**/ui/app.js*', function (g) { var t = fs.readFileSync(path.join(ROOT, 'ui', 'app.js'), 'utf8'); p.hit = t.split(ch[0]).length - 1; return g.fulfill({ contentType: 'text/javascript', body: t.replace(ch[0], function () { return ch[1]; }) }); });
  await p.goto('file://' + path.join(ROOT, 'ui', 'shell.html') + '?engine=pwr2&dev=1&init=low_power'); await p.waitForSelector('#mainMenuBtn', { state: 'attached' }); if (await p.isVisible('#missionOverlay')) await p.click('#missionClose'); await p.waitForTimeout(400);
  await p.evaluate(function (dref) {
    var s = RD.__dev.service(), C = function (q) { return s.handleCommand(q); }, now = Date.now(); s.stop(); Date.now = function () { return now; };
    window.T = { s: s, C: C, ref: function (f) { C({ action: 'set_instrument_failure', instrument_id: 'tavg_tref_dev', mode: 'stuck', value: f / 1.8 }); }, step: function (n) { for (var i = 0; i < (n || 1); i++) { now += 100; s.running = true; s.advanceCycles(1); } },
      at: function () { return s.timeAcceleration; }, drawn: function () { return new Promise(function (d) { requestAnimationFrame(function () { requestAnimationFrame(function () { setTimeout(d, 30); }); }); }); }, btn: function () { var e = document.querySelector('[data-ckl-warp]'); return e && e.getBoundingClientRect().width ? e.textContent : ''; } };
    var go = document.createElement('button'); go.setAttribute('data-ckl-start', 'pwr_raise_power'); document.body.appendChild(go); go.click(); go.remove(); T.step(2); var k = s.instructor.checklist; k.idx = 3; k.accsState = null;
    [{ action: 'rod_speed', speed: 'slow' }, { action: 'set_load_rate', mwe_per_min: 1 }, { action: 'set_load_target', mwe: 100 }, { action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 860 }].forEach(C); T.ref(dref); T.step(5);
  }, dref);
}
async function shut() { await p.context().close(); }
/* a failure takes the clock to 1x the way a new alarm does: the same stop, the one the service never takes back */
var ALARM = async function (pick) { var o = {}, S = T, box = function () { return [].map.call(document.querySelectorAll('.ckl-do li, .ckl-chk-h, .wt-continue'), function (e) { var r = e.getBoundingClientRect(); return Math.round(r.top) + ',' + Math.round(r.height); }).join(); };
  S.step(60); await S.drawn(); o.run = S.at(); if (pick) { document.querySelector('[data-speed="' + pick + '"]').click(); S.step(5); o.picked = S.at(); } await S.drawn(); o.before = S.btn(); var h = box(); S.C({ action: 'inject_failure', failure_id: 'rcp_seal_leak', severity: 0.05 }); S.step(3); o.drop = S.at(); S.step(80); o.stays = S.at(); await S.drawn();
  o.btn = S.btn(); o.why = document.querySelector('#warpInfo').textContent; o.moved = box() !== h; if (window.__shot) return o; var e = document.querySelector('[data-ckl-warp]'); if (e) e.click(); S.step(2); o.back = S.at(); S.step(40); o.later = S.at(); await S.drawn(); o.gone = S.btn(); return o; };
var OWN = async function () { T.step(60); await T.drawn(); document.querySelector('[data-speed="1"]').click(); T.step(60); await T.drawn(); return { at: T.at(), btn: T.btn() }; };
var HELD = function (sp) { var o = { seen: {} }; T.C({ action: 'set_speed', value: 1 }); if (sp !== 'slow') T.C({ action: 'rod_speed', speed: sp }); T.step(1); o.start = T.at(); T.C({ action: 'rod_start', group_id: 'control_rods', direction: 1, speed: sp }); for (var i = 0; i < 120; i++) { T.step(1); o.seen[T.at()] = 1; if (i === 10) o.first = T.at(); } o.end = T.at(); T.C({ action: 'rod_stop', group_id: 'control_rods' }); return o; };
var RULE = function () { var o = {}; T.step(60); document.querySelector('[data-speed="60"]').click(); T.step(5); o.a = T.at(); T.ref(-3); T.step(60); o.low = T.at(); T.ref(4); T.step(60); o.back = T.at(); return o; };
(async function () {
  b = await require('playwright').chromium.launch({ headless: true, args: ['--mute-audio'] }); var r;
  var al = function (r) { return r.run === 60 && !r.before && r.drop === 1 && r.stays === 1 && r.btn === 'Go back to 60×' && /real time/.test(r.why) && !r.moved && r.back === 60 && r.later === 60 && !r.gone; };
  await open(3); r = await p.evaluate(ALARM); ck('ALARM: the clock drops to 1x and stays, the reason stands, "Go back to 60×" is on the card, one press goes back, nothing in the card moves', al(r) && !p.errs.length, [r, p.errs]); await shut();
  await open(3, ['var to = cklStepSpeed(s, a);', 'var to = 0;']); r = await p.evaluate(ALARM); ck('INJECTED no offer -> ALARM goes red', p.hit === 1 && !al(r), r); await shut();
  await open(3); r = await p.evaluate(ALARM, 10); ck('PICK: a player who ran at 10x is offered 10x, and stays there', r.picked === 10 && r.btn === 'Go back to 10×' && r.back === 10 && r.later === 10, r); await shut();
  await open(3, ['to = Math.min(to, cklAuto.top);', '']); r = await p.evaluate(ALARM, 10); ck('INJECTED the step\'s own speed is offered -> PICK goes red', p.hit === 1 && r.btn !== 'Go back to 10×', r.btn); await shut();
  await open(3); r = await p.evaluate(OWN); ck('OWN: 1x pressed by the player stays, with no offer', r.at === 1 && !r.btn, r); await shut();
  await open(3, ['if (cklHand && cklHand.step === cklNoteStepKey(s) && cklHand.v === cur) return 0;', '']); r = await p.evaluate(OWN); ck('INJECTED the press is forgotten -> OWN goes red', p.hit === 1 && !!r.btn, r); await shut();
  var hd = function (r) { return r.start === 1 && r.first === 1 && r.end === 10 && Object.keys(r.seen).join() === '1,10'; };
  await open(-6); r = await p.evaluate(HELD, 'slow'); ck('HELD: WITHDRAW held at 1x with SLOW lit: 10x after the two-second warning, never more', hd(r) && !p.errs.length, [r, p.errs]); await shut();
  await open(-6, ["return at <= 1 && !met && !press && !RD.CklShort.capped(a.st, a.ck) ? Math.min(rung.speed, RD.CklShort.SLOW_MOST) : at;", 'return at;']); r = await p.evaluate(HELD, 'slow'); ck('INJECTED the clock never changes under a held button -> HELD goes red', p.hit === 1 && !hd(r), r); await shut();
  await open(-6); r = await p.evaluate(HELD, 'normal'); ck('HELD: with MED lit the clock stays at 1x', r.end === 1 && Object.keys(r.seen).join() === '1', r); await shut();
  await open(3); r = await p.evaluate(RULE); ck('RULE: 60x pressed, 10x while the rods are asked for, 60x again when ΔREF is back', r.a === 60 && r.low === 10 && r.back === 60, r); await shut();
  await open(3, ['cklAuto.look = cklAuto.was || 0;', 'cklAuto.look = 0;']); r = await p.evaluate(RULE); ck('INJECTED it is not put back -> RULE goes red', p.hit === 1 && r.back !== 60, r); await shut();
  await b.close(); console.log('\n' + pass + '/' + (pass + fail) + ' passed'); process.exit(fail ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(1); });
