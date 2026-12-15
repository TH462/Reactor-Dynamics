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
  await p.evaluate(function () { window.StdPipe._forcePaintLock(); });
  var cdp = await p.context().newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 8 });
  await p.waitForTimeout(2000);
  var r = await p.evaluate(function () { return new Promise(function (res) {
    var t0 = performance.now(), n = 0, notRun = 0, off0 = 0, phase = {}, nodes = new Set(), anims = 0, bg = 0, ovl = 0;
    var iv = setInterval(function () {
      var list = document.getAnimations().filter(function (a) { return a.animationName === 'alarmCritFlash' || a.animationName === 'gauge-alarm-flash'; });
      list.forEach(function (a) { anims++; if (a.playState !== 'running') notRun++; if (a.startTime !== 0) off0++;
        var per = a.animationName === 'alarmCritFlash' ? 900 : 600, d = (((a.currentTime - document.timeline.currentTime) % per) + per) % per;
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
  ck('no page errors', !errs.length, errs[0]);
  await b.close();
  console.log('\n' + pass + '/' + (pass + fail));
  process.exit(fail ? 1 : 0);
})();
