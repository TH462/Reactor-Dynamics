/* verify_alarm_flash.js — the alarm flashes keep their rhythm whatever the app's paint rate (owner 2026-12-15: "Some of
 * the gauge flicker went away when I acknowledged the alarms."). On his software-rendered machine (4.6 paints/s, flow
 * mode 'paint') StdPipe.tickAnimations paused every CSS animation and stepped it from the paint, so the 0.9 s critical
 * tile flash and the 0.6 s gauge flash aliased (104 ms .. >1 s phases), and layoutAlarms re-parenting the tiles
 * restarted every flash. Here: the inside steam break's unacknowledged critical tiles, paint mode forced, CPU throttled
 * x8; for 6 s every alarm flash animation must be RUNNING (not stepped), on the timeline origin (startTime 0, the one
 * flasher) and so at a constant phase against the document clock, the tile's own background clear with the tint on its
 * opacity overlay (compositor-run), through at least one re-parent of the tiles.
 * INJECTIONS (each run and seen red 2026-12-15, lane/boardfix): from source, tickAnimations without its ALARM_FLASH
 * branch -> "running" and "phase" red; syncFlash without the startTime anchor -> "one flasher" red.
 * LOAD (2026-12-15): 4/6 twice in 8 parallel copies ("one flasher" and "phase", 2 samples) — a re-parented tile sat off
 * the origin until the next paint's sync. app.js's watchAlarmFlashes now re-syncs in the microtask after the DOM
 * change: 10/10 and 12/12 parallel copies 6/6; both injections above still red.
 * SIMPLIFIED PWR (2026-12-17, owner: "a lot of strobing of the indications in the simplified plant ... usually it strobes with
 * alarms but sometimes without"): its REACTOR TRIP button flash (sbdTripFlash) was off the ALARM_FLASH list and animated
 * box-shadow/background: MEASURED before the fix, paint mode + CPU x8, 120/120 samples paused, 7 phases. Here: feed cut to 0
 * for 240 plant-s (trip limit crossed, critical tiles in), the same 6 s sample over every alarm flash on that page. And one
 * flasher means one rate: every alarm flash's period must be equal (the gauge flash was 0.6 s beside 0.9 s tiles).
 * INJECTIONS (run and seen red 2026-12-17): sbdTripFlash removed from ALARM_FLASH -> "Simplified: trip flash running" and
 * "on the one flasher" red; gauge-alarm-flash back to .6s -> "one rate" red.
 * SINCE 2026-12-23 (#972) THE CHECKS ABOVE GRADE CLOCK MODE (StdPipe._holdClock): a compositor-run flash made a software-drawn
 * window draw 59 times a second and blank whole bands (verify_paint_strobe has it), so in paint mode there is no flash
 * animation at all and one class on the root blinks every flash in step. Graded here: no flash animation live, the tile and
 * the trip button really blink, each phase 0.25 to 1 s. INJECTIONS: the setInterval in enterPaint removed -> both "blinks"
 * checks red; `animation:none` dropped from its rules -> both red.
 * Run: node test/verify_alarm_flash.js */
'use strict';
var path = require('path');
var URL = 'file://' + path.join(__dirname, '..', 'ui', 'shell.html').replace(/\\/g, '/') + '?engine=pwr2&dev=1&channel=public';
var pass = 0, fail = 0;
function ck(name, ok, note) { ok ? pass++ : fail++; console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (note != null ? '   (' + note + ')' : '')); }
(async function () {
  var b = await require('playwright').chromium.launch({ headless: true });
  var p = await b.newPage({ viewport: { width: 1440, height: 900 } }), errs = [];
  p.on('pageerror', function (e) { errs.push(e.message); });
  await p.goto(URL); await p.waitForSelector('#mainMenuBtn');
  if (!await p.isVisible('#missionOverlay')) await p.click('#mainMenuBtn');
  await p.click('[data-mmode="accidents"]'); await p.click('[data-mscenario="steam_break_inside"]');
  await p.waitForSelector('.start-list'); await p.waitForTimeout(500);
  if (await p.evaluate(function () { return document.getElementById('playBtn').classList.contains('paused'); })) await p.click('#playBtn');
  await p.click('[data-sl-start]');
  await p.waitForFunction(function () { return !document.querySelector('.sl-start'); }, null, { timeout: 15000 }).catch(function () {});
  await p.evaluate(function () { var s = RD.__dev.service(); s.stop(); s.attentionStops = false;
    var at = s.assembleSnapshot().metadata.start_script.starts_at; while (s.simTime < at + 30) s.advanceCycles(1); s.timeAcceleration = 1; s.start(); });
  await p.evaluate(function () { window.StdPipe._holdClock(); });
  var cdp = await p.context().newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 8 });
  await p.waitForTimeout(2000);
  var r = await p.evaluate(function () { return new Promise(function (res) {
    var t0 = performance.now(), n = 0, notRun = 0, off0 = 0, phase = {}, nodes = new Set(), anims = 0, bg = 0, ovl = 0;
    var iv = setInterval(function () {
      var list = document.getAnimations().filter(function (a) { return a.animationName === 'alarmCritFlash' || a.animationName === 'gauge-alarm-flash'; });
      list.forEach(function (a) { anims++; if (a.playState !== 'running') notRun++; if (a.startTime !== 0) off0++;
        var per = a.effect.getTiming().duration, d = (((a.currentTime - document.timeline.currentTime) % per) + per) % per;
        phase[a.animationName + Math.round(d)] = 1; });
      document.querySelectorAll('.alarm-tile.unack.crit').forEach(function (t) { nodes.add(t);
        if (getComputedStyle(t).backgroundColor !== 'rgba(0, 0, 0, 0)') bg++;
        if (getComputedStyle(t, '::after').willChange !== 'opacity') ovl++; });
      if (n === 20) { var st = document.getElementById('alarmStack'); [].slice.call(st.querySelectorAll('.alarm-tile')).forEach(function (t) { t.parentNode.appendChild(t); }); window.dispatchEvent(new Event('resize')); }
      if (++n >= 120 || performance.now() - t0 > 6000) { clearInterval(iv);
        res({ samples: n, anims: anims, notRunning: notRun, notOnOrigin: off0, phases: Object.keys(phase).length, tiles: nodes.size, tileBg: bg, noOverlay: ovl }); }
    }, 50); }); });
  ck('there are unacknowledged critical tiles flashing', r.tiles > 0 && r.anims > 0, JSON.stringify(r));
  ck('every alarm flash is running, never stepped from the paint', r.notRunning === 0, r.notRunning + ' of ' + r.anims + ' samples paused');
  ck('every alarm flash sits on the one flasher (startTime 0), re-parented tiles included', r.notOnOrigin === 0, r.notOnOrigin + ' samples off the origin');
  ck('the phase against the document clock is constant (one value per flash kind)', r.phases <= 2, r.phases + ' distinct phases');
  ck('the tile stays clear; the tint is the compositor-run opacity overlay', r.tileBg === 0 && r.noOverlay === 0, 'bg ' + r.tileBg + ', no overlay ' + r.noOverlay);
  /* what is DRAWN in paint mode: the opacity of the flashing part, read every frame for 6 s */
  function blinks(sel, pseudo) { return new Promise(function (res) {
    window.StdPipe._forcePaintLock();
    var t0 = performance.now(), last = null, at = 0, ph = [], live = 0;
    setTimeout(function () { (function f() { var now = performance.now(), e = document.querySelector(sel);
      live = Math.max(live, document.getAnimations().filter(function (a) { return /Flash|gauge-alarm-flash/.test(a.animationName || '') && a.animationName !== 'bdRefusedFlash'; }).length);
      var o = e ? getComputedStyle(e, pseudo).opacity : null;
      if (last !== null && o !== last) { if (at) ph.push(Math.round(now - at)); at = now; } last = o;
      if (now - t0 > 7000) res({ live: live, n: ph.length, min: Math.min.apply(null, ph), max: Math.max.apply(null, ph), phases: ph.join(',') }); else requestAnimationFrame(f); })(); }, 1000); }); }
  function blinkOk(x) { return x.live === 0 && x.n >= 5 && x.min >= 200 && x.max <= 1100; }
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 2 });
  var pb = await p.evaluate('(' + blinks + ')(".alarm-tile.unack.crit", "::after")');
  ck('paint mode: the critical tile blinks by the root class, no flash animation live, each phase 0.2 to 1.1 s', blinkOk(pb), JSON.stringify(pb));
  ck('no page errors', !errs.length, errs[0]);
  // ---- one rate: every alarm flash's declared period, read from the stylesheets themselves (a file:// page cannot read
  // its own cssRules). Every `animation: <name> <dur>` use of an alarm flash keyframe must carry the same duration.
  var fs = require('fs'), rates = {};
  ['ui/shell.css', 'ui/diagram/board/pwr_simple_board.css'].forEach(function (f) {
    var src = fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), re = /animation:\s*(alarmCritFlash|gauge-alarm-flash|sbdTripFlash)\s+([\d.]+m?s)/g, m;
    while ((m = re.exec(src))) { var ms = /ms$/.test(m[2]) ? parseFloat(m[2]) : parseFloat(m[2]) * 1000; (rates[m[1]] = rates[m[1]] || []).push(ms); }
  });
  rates = Object.keys(rates).reduce(function (o, k) { o[k] = rates[k].join('/'); return o; }, {});
  var rv = Object.keys(rates).map(function (k) { return rates[k]; });
  ck('one flasher, one rate: the tile, gauge and Simplified trip flashes (shell.css, pwr_simple_board.css) share one period; the full board\'s bdActuatedFlash 1.1 s / bdMsgFlash 1.0 s are not covered', Object.keys(rates).length >= 2 && Object.keys(rates).length === 3 && rv.join('/').split('/').every(function (x) { return +x === +rv[0].split('/')[0]; }), JSON.stringify(rates));
  // ---- the Simplified PWR: trip button flash + critical tiles, paint mode forced, CPU x8
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  var q = await b.newPage({ viewport: { width: 1600, height: 1000 } }), errs2 = [];
  q.on('pageerror', function (e) { errs2.push(e.message); });
  await q.goto(URL.replace('engine=pwr2', 'engine=pwr_simple').replace('channel=public', 'mmode=free')); await q.waitForSelector('#mainMenuBtn'); await q.waitForTimeout(1500);
  for (var c = 0; c < 3; c++) { var cl = q.getByRole('button', { name: 'Close' }); if (await cl.count() && await cl.first().isVisible()) { await cl.first().click(); await q.waitForTimeout(300); } }
  await q.evaluate(function () { var d = RD.__dev, s = d.service(); s.stop(); s.attentionStops = false; d.cmd({ action: 'set_feedwater_flow', pct: 0 });
    while (s.simTime < 240) s.advanceCycles(1); s.timeAcceleration = 1; s.start(); });
  await q.evaluate(function () { window.StdPipe._holdClock(); });
  var cdp2 = await q.context().newCDPSession(q); await cdp2.send('Emulation.setCPUThrottlingRate', { rate: 8 });
  await q.waitForTimeout(2000);
  var t = await q.evaluate(function () { return new Promise(function (res) {
    var n = 0, k = {}, t0 = performance.now();
    var iv = setInterval(function () {
      document.getAnimations().forEach(function (a) { var nm = a.animationName;
        if (nm !== 'sbdTripFlash' && nm !== 'alarmCritFlash' && nm !== 'gauge-alarm-flash') return;
        var o = k[nm] || (k[nm] = { samples: 0, notRunning: 0, offOrigin: 0 });
        o.samples++; if (a.playState !== 'running') o.notRunning++; if (a.startTime !== 0) o.offOrigin++; });
      if (++n >= 120 || performance.now() - t0 > 6000) { clearInterval(iv); res({ n: n, k: k, trip: (document.querySelector('#simpleBoard .sbd-trip') || {}).className }); }
    }, 50); }); });
  var tf = t.k.sbdTripFlash || { samples: 0, notRunning: 0, offOrigin: 0 };
  ck('Simplified: the trip button is lit and flashing (feed cut, a trip limit crossed)', /\blit\b/.test(t.trip || '') && tf.samples > 0, (t.trip || 'no button') + '; ' + JSON.stringify(t.k));
  ck('Simplified: the trip flash is running, never stepped from the paint', tf.samples > 0 && tf.notRunning === 0, tf.notRunning + ' of ' + tf.samples + ' samples paused');
  ck('Simplified: every alarm flash on the page sits on the one flasher (startTime 0)', Object.keys(t.k).every(function (x) { return t.k[x].offOrigin === 0; }) && tf.samples > 0, JSON.stringify(t.k));
  await cdp2.send('Emulation.setCPUThrottlingRate', { rate: 2 });
  var qb = await q.evaluate('(' + blinks + ')("#simpleBoard .sbd-trip.lit", "::after")');
  ck('Simplified, paint mode: the trip button blinks by the root class, no flash animation live, each phase 0.2 to 1.1 s', blinkOk(qb), JSON.stringify(qb));
  await cdp2.send('Emulation.setCPUThrottlingRate', { rate: 8 });
  /* NO WAGON WHEEL (strobe probe 2026-12-17, the owner's "all of the indications ... flash sometimes" with no alarm): a
   * stepped rotor may advance at most 0.4 of what the eye sees repeat per paint (std_pipe STEP_MAX_FRAC; impeller 6 vanes).
   * MEASURED before the cap, paint lock + CPU x8: rcpSpin 1.7 visual periods per paint, tgScrollBlade 0.67. */
  var wh = await q.evaluate(function () { return new Promise(function (res) {
    var prev = new Map(), mx = { rcpSpin: 0, tgScrollBlade: 0 }, n = { rcpSpin: 0, tgScrollBlade: 0 }, t0 = performance.now();
    var iv = setInterval(function () {
      /* paint mode draws looping art from inline style between paints (std_pipe INL_CLASS, 2026-12-18): the seek time is on el.__rdInl */
      document.querySelectorAll('.rd-anim-inl').forEach(function (el) { var st = el.__rdInl; if (!st) return; Object.keys(st.t).forEach(function (nm) { if (!(nm in mx)) return;
        var sym = nm === 'rcpSpin' ? 6 : 2, per = (st.dur[nm] || 0) / sym, ct = st.t[nm], key = el.__rdKey || (el.__rdKey = {}), p0 = prev.get(key);
        if (p0 !== undefined && ct !== p0 && per > 0) { var d = ((ct - p0) % (per * sym) + per * sym) % (per * sym) / per; mx[nm] = Math.max(mx[nm], d); n[nm]++; }
        prev.set(key, ct); }); });
      if (performance.now() - t0 > 3000) { clearInterval(iv); res({ mx: mx, n: n }); }
    }, 10); }); });
  /* 0.45 against the 0.4 cap: a 10 ms sampler delayed under CPU x8 can span two paints and read high (a false red only) */
  ck('Simplified, paint mode: no rotor steps more than 0.4 of its visual repeat per paint (impeller, turbine blades: no wagon-wheel flicker)',
     wh.n.rcpSpin > 3 && wh.n.tgScrollBlade > 3 && wh.mx.rcpSpin <= 0.45 && wh.mx.tgScrollBlade <= 0.45, JSON.stringify(wh));
  await cdp2.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  await q.emulateMedia({ reducedMotion: 'reduce' }); await q.waitForTimeout(300);
  var rm = await q.evaluate(function () { var e = document.querySelector('#simpleBoard .sbd-trip.lit'); if (!e) return null; var c = getComputedStyle(e, '::after'); return { anim: c.animationName, opacity: c.opacity }; });
  ck('Simplified, reduced motion: the trip overlay is steady (no animation, fully on)', rm && rm.anim === 'none' && rm.opacity === '1', JSON.stringify(rm));
  ck('Simplified: no page errors', !errs2.length, errs2[0]);
  await b.close();
  console.log('\n' + pass + '/' + (pass + fail));
  process.exit(fail ? 1 : 0);
})();
