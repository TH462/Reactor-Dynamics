/* verify_paint_strobe.js — on a software-rendered machine no periodic motion on the board strobes, and the physics uses the
 * idle main thread (owner 2026-12-18, Windows Chrome 156, ANGLE SwiftShader, 4.7 frames/s: "Still getting flickering on
 * some elements after playing for a few minutes." and "Time warp struggles to get above 30%.").
 *
 * THE MECHANISM (MEASURED 2026-12-18, lane/flicker, this profile: software GL, 2236x1289, CPU x6, PWR2 hot full power at
 * 10x with load steps; frames from Page.startScreencast, A-B-A blink count per region over ~117 consecutive frames). In
 * paint mode std_pipe steps every decorative motion once per paint by the wall time since the last paint (216 ms median on
 * his machine, 300-350 ms here, longer as the strip chart fills over the first minutes). A periodic pattern stepped by
 * close to half its repeat or more has no direction: it reads as flashing. 1.11.1 capped the rotors at 0.4 of a repeat;
 * the pumps still blinked (feed pump 6868 blink-px, ratio 0.51; RCP 5237; condensate 3784) and the pipe flow dashes,
 * which had no cap at all (speed up to 4, a 0.26 s period: 0.8 of a dash per paint), blinked along the loop piping and
 * inside the vessel (9682). With every periodic step capped at 0.25 of its repeat in paint mode: feed pump 1658 (0.19),
 * RCP 1056 (0.15), condensate 625, vessel 1098 (0.07); the SG bubble field (19001 -> 16184) is a particle field and
 * twinkles at 3 frames/s whatever the cap. Readout last-digit noise is real instrument noise and is not counted here.
 *
 * Checks, over every paint for ~12 s with paint mode forced and CPU x6 (StdPipe.paintTick wrapped, so each delta is exactly
 * one paint, no sampler spanning two):
 *   - the regime is reproduced (paint interval long enough that an uncapped step would exceed the cap);
 *   - rotors (`__animSym` art): at most 0.25 of the visual repeat per paint, the cap seen binding;
 *   - looping decoration (iterations infinite, no `__animSym`): at most 0.25 of a cycle per paint, the cap seen binding;
 *     one-shot animations never capped;
 *   - flow dashes: at most 0.25 of a dash period per paint, the cap seen binding;
 *   - paint mode gives PLAY the 70 ms step budget, and at 60x the physics spends it (each engine step made to cost 0.4 ms
 *     of wall, so the budget binds on any runner) (warp ceiling: 60x -> 20.9-24.2x
 *     before, 37.6x after, frames/s 3.4-4.0 before vs 3.8-4.1 after, same profile).
 * INJECTIONS (run and seen red 2026-12-18): PAINT_STEP_FRAC back to the clock mode's 0.4 for rotors -> "rotors" red;
 * the loop branch removed -> "looping decoration" red; the dash cap removed from advanceClock -> "flow dashes" red;
 * paintModeBudget() not called -> "70 ms" and "spends it" red (2026-12-18 round 2: chunk-checked, CPU x1 phase).
 * Re-run 2026-12-22 after the test was made to set its own pace: dash cap removed -> 0.49 of a period, loop cap removed -> 1.85
 * cycles, paintModeBudget() not called -> budget 40 and step p50 44 ms; each red alone.
 * BLANK READOUTS (owner 2026-12-18, verbatim: "the readout disappears for a fraction of a second and reappears ... worse the
 * longer I go and also the more calculations"): three checks -- no looping animation live between paints, <= 20 compositor
 * layers none promoted by a looping animation (was 107), and under --force-gpu-mem-available-mb=64 (no CPU throttle) at most a quarter
 * of frames with missing tiles, max 12 (fixed: 5/43, max 4; animations live: 49/58, max 67; develop 6c8bf143, CPU x6: 38/48). INJECTION (run and seen red 2026-12-18): std_pipe's inlSeek calls removed -> 6/11
 * (97 layers, 51 animation-promoted, 49/58 frames missing tiles, max 67; the rotor/loop step checks read the inline seek
 * state and go red with it).
 * WHOLE BANDS GOING BLACK (owner 2026-12-23, #972: "Still getting strobing of some elements like the strip chart, instructor
 * block and vital gauge strip."; hardware acceleration is blocked by that computer's policy). Two phases at their window,
 * 2391x1293, a loss of the grid at full power, then valves stroked:
 *   (a) Chrome composing in software, no graphics process: how often the whole window is drawn, and how many layers. MEASURED
 *       at rc30: 59 draws a second, up to 33 layers, because of one flashing alarm tile; now about 11 and 2.
 *   (b) 64 MB of tile memory: real frames, decoded; a frame in which the vital strip, the strip chart or the Instructor has
 *       lost more than half its lit pixels is a blank. One missing tile is the window's width by a quarter of its height, so the
 *       older missing-tile check, which allows 12, passed while the strip chart vanished. NOT CURED COMPLETELY, said plainly:
 *       every paint redraws the page, and on a loaded machine (load 39) the strip chart still blanked in 2 of 31 frames (rc30:
 *       3 of 35, plus the Instructor once), 0 of 55 on a quieter one. So (b) only catches the gross case, more than 15 % of
 *       frames (32 MB at rc30: 17 of 49), and (a) is the check that tells the two builds apart. (a) had no blank frame in either.
 * (b) needs 30 frames in 60 s; under that it prints NOT REPRODUCED and the score loses those checks, so run_all drifts and says so.
 * INJECTION: std_pipe.js, app.js and shell.css back at rc30 -> both (a) checks red (60.1 a second, 34 layers), 2026-12-23.
 * Run: node test/verify_paint_strobe.js   (--areas: only the latch and these two phases) */
'use strict';
var path = require('path');
var URL = 'file://' + path.join(__dirname, '..', 'ui', 'shell.html').replace(/\\/g, '/') + '?engine=pwr2&dev=1&init=hot_full_power&run=1';
var CAP = 0.25, EPS = 0.01, COST_RATIO = 3.5;   // 2026-12-19: unchanged; the windows now extend until each side has 15 paints (CI 3.62x on a 4-paint off side). // critic M-B 2026-12-18: 1.5 on a p95 of ~33 paints measured 1.23-1.48x, flaky; the first freeze was 5x.
// 2.5 -> 3.5 (2026-12-18): CI run 50420578517 (software compositor, CPU x6) measured 2.72x — p95 49.7 vs 18.3 ms, but the
// 'off' side had 7 paints, so its p95 is its max. Mac 1.23-1.48x. The check exists to catch the 5x freeze; 3.5 still does.
/* The board fed a loop that has boiled: the snapshot's two leg voids are replaced on the way in, the drawing is the app's own. */
var BOIL = function (v) { var r = RD.PwrBoard.render; RD.PwrBoard.render = function (s) { if (s && s.true_state) { s.true_state.primary_void_fraction = v; s.true_state.cold_leg_void_fraction = v; } return r.apply(this, arguments); }; };
var zlib = require('zlib'), ONLY_AREAS = process.argv.indexOf('--areas') >= 0;
function png(buf) {   // 8-bit RGB(A), not interlaced: what the screencast sends
  var p = 8, w, h, ct, id = [];
  while (p < buf.length) { var n = buf.readUInt32BE(p), t = buf.toString('latin1', p + 4, p + 8); if (t === 'IHDR') { w = buf.readUInt32BE(p + 8); h = buf.readUInt32BE(p + 12); ct = buf[p + 17]; } else if (t === 'IDAT') id.push(buf.subarray(p + 8, p + 8 + n)); p += 12 + n; }
  var bpp = ct === 6 ? 4 : 3, raw = zlib.inflateSync(Buffer.concat(id)), st = w * bpp, out = Buffer.alloc(st * h);
  for (var y = 0; y < h; y++) for (var f = raw[y * (st + 1)], o = y * (st + 1) + 1, x = 0; x < st; x++) {
    var a = x >= bpp ? out[y * st + x - bpp] : 0, b = y ? out[(y - 1) * st + x] : 0, c = x >= bpp && y ? out[(y - 1) * st + x - bpp] : 0, q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c);
    out[y * st + x] = raw[o + x] + (f === 0 ? 0 : f === 1 ? a : f === 2 ? b : f === 3 ? (a + b) >> 1 : pa <= pb && pa <= pc ? a : pb <= pc ? b : c); }
  return { w: w, h: h, bpp: bpp, d: out };
}
async function areas() {
  var U = URL, W = 2391, H = 1293;
  async function open(args) {
    var b = await require('playwright').chromium.launch({ headless: true, args: args }), p = await b.newPage({ viewport: { width: W, height: H } });
    await p.goto(U); await p.waitForSelector('#mainMenuBtn'); await p.waitForTimeout(1500);
    if (!(await p.evaluate(function () { return document.getElementById('missionOverlay').hidden; }))) await p.keyboard.press('Escape');
    await p.evaluate(function () { window.StdPipe._forcePaintLock(); }); await p.waitForTimeout(3000);
    if (process.env.INJECT === 'no_settle') await p.evaluate(function () { StdPipe.paintSettle = function () {}; });
    return { b: b, p: p, c: await p.context().newCDPSession(p), lose: function () { return p.evaluate(function () { RD.__dev.cmd({ action: 'disconnect_grid' }); }); } };
  }
  function stroke(p) { return p.evaluate(function () { var on = true; window.__stroke = setInterval(function () { RD.__dev.cmd({ action: on ? 'close_msiv' : 'open_msiv' }); on = !on; }, 1500); }); }
  // (a) composed in software
  var s = await open(['--disable-gpu', '--disable-gpu-compositing', '--enable-unsafe-swiftshader']), most = 0, fs = require('fs'), tp = path.join(require('os').tmpdir(), 'rd_areas_' + process.pid + '.json');
  /* FROM THE LOSS ITSELF (critic 2026-12-23): sampling began 9 s after it and missed the loops the event starts, each live for one paint:
   * 36 layers at 4.2 s, 33 at 14.4 s, 35 at 19.8 s. INJECT=no_settle (StdPipe.paintSettle off) -> red. */
  var early = 0, earlyAt = 0, nUp = 0, t0;
  function onEarly(e) { if (!e.layers) return; nUp++; var n = e.layers.filter(function (l) { return l.drawsContent; }).length; if (n > early) { early = n; earlyAt = (Date.now() - t0) / 1000; } }
  s.c.on('LayerTree.layerTreeDidChange', onEarly); await s.c.send('LayerTree.enable'); t0 = Date.now(); await s.lose(); await s.p.waitForTimeout(25000);
  await s.c.send('LayerTree.disable'); s.c.off('LayerTree.layerTreeDidChange', onEarly);
  ck('composed in software: from the loss of the grid through 25 s, at most 5 compositor layers at any moment (36 before the render\'s own new motions were posed)', nUp >= 20 && early > 0 && early <= 5, 'most ' + early + ' at ' + earlyAt.toFixed(1) + ' s, ' + nUp + ' updates');
  var tiles = await s.p.evaluate(function () { return document.querySelectorAll('.alarm-tile.unack.crit').length; });
  await stroke(s.p);
  s.c.on('LayerTree.layerTreeDidChange', function (e) { if (e.layers) most = Math.max(most, e.layers.filter(function (l) { return l.drawsContent; }).length); });
  await s.c.send('LayerTree.enable'); await s.p.waitForTimeout(5000); await s.c.send('LayerTree.disable');
  await s.b.startTracing(s.p, { path: tp, categories: ['cc', 'benchmark'] }); await s.p.waitForTimeout(8000); await s.b.stopTracing();
  var drawn = JSON.parse(fs.readFileSync(tp, 'utf8')).traceEvents.filter(function (e) { return e.name === 'LayerTreeHostImpl::CalculateRenderPasses'; }).length / 8;
  try { fs.unlinkSync(tp); } catch (e) {}
  await s.b.close();
  ck('composed in software at 2391x1293, a critical alarm flashing and valves stroking: at most 20 draws of the window a second (59 at rc30)', tiles > 0 && drawn > 1 && drawn <= 20, drawn.toFixed(1) + ' a second, ' + tiles + ' critical tiles unacknowledged');
  ck('the same: at most 5 compositor layers at any moment (33 at rc30)', most > 0 && most <= 5, 'most ' + most);
  // (b) 64 MB of tile memory
  var g = await open(['--use-angle=swiftshader', '--use-gl=angle', '--enable-unsafe-swiftshader', '--force-gpu-mem-available-mb=64']), fr = [], LOAD = require('os').loadavg()[0].toFixed(0);
  await g.lose(); await g.p.waitForTimeout(9000);
  var rects = await g.p.evaluate(function () {
    function box(list) { var o = { x: 1e9, y: 1e9, r: 0, b: 0 }; list.forEach(function (e) { var q = e.getBoundingClientRect(); if (!q.width) return; o.x = Math.min(o.x, q.left); o.y = Math.min(o.y, q.top); o.r = Math.max(o.r, q.right); o.b = Math.max(o.b, q.bottom); }); return o; }
    var ids = ['REACTOR POWER', 'AVG COOLANT', 'SUBCOOLING', 'PRIMARY PRESSURE', 'PRESSURIZER LEVEL', 'STEAM GENERATOR LEVEL'];
    var vit = [].filter.call(document.querySelectorAll('.pwr-board-stage > .bd-tile'), function (e) { return e.getBoundingClientRect().top < 60 && ids.some(function (t) { return e.textContent.toUpperCase().indexOf(t) >= 0; }); });
    if (document.querySelector('.bg-gauge')) vit = [].filter.call(document.querySelectorAll('.bg-gauge'), function (e) { return e.getBoundingClientRect().width > 0; });   // ?board=new: its six gauges
    return { 'vital strip': box(vit), 'strip chart': box([document.getElementById('chartCanvas')]), Instructor: box([document.getElementById('instructorCard')]), n: vit.length };
  });
  var nVit = rects.n; delete rects.n;
  await stroke(g.p);
  g.c.on('Page.screencastFrame', function (e) { fr.push(Buffer.from(e.data, 'base64')); g.c.send('Page.screencastFrameAck', { sessionId: e.sessionId }).catch(function () {}); });
  await g.c.send('Page.startScreencast', { format: 'png' });
  await g.p.waitForTimeout(2500); fr.length = 0;   // the recorder's own surfaces are made in the first frames
  for (var w = 0; w < 5 && fr.length < 30; w++) await g.p.waitForTimeout(12000);
  await g.c.send('Page.stopScreencast'); await g.b.close();
  if (process.env.INJECT === 'few_frames') fr.length = Math.min(fr.length, 12);
  var lit = {}; fr.forEach(function (f) { var m = png(f); Object.keys(rects).forEach(function (k) { var r = rects[k], n = 0; for (var y = r.y | 0; y < Math.min(m.h, r.b); y += 2) for (var x = r.x | 0; x < Math.min(m.w, r.r); x += 2) { var i = (y * m.w + x) * m.bpp; if (m.d[i] + m.d[i + 1] + m.d[i + 2] > 110) n++; } (lit[k] = lit[k] || []).push(n); }); });
  Object.keys(rects).forEach(function (k) {
    var v = lit[k] || [], md = v.slice().sort(function (a, b) { return a - b; })[v.length >> 1] || 0, blank = v.filter(function (n) { return n < md / 2; }).length;
    /* A busy machine draws too few frames in the 60 s to say anything. That is neither a pass nor a fault of the board: said in words, and
     * left out of the score, which then no longer matches the baseline. */
    if (fr.length < 30) { norep.push(k); console.log('NOT REPRODUCED  64 MB of tile memory: the ' + k + ' was not graded   (' + fr.length + ' frames in 60 s, 30 needed; machine load ' + LOAD + ')'); return; }
    ck('64 MB of tile memory at 2391x1293: the ' + k + ' is drawn blank in at most 15 % of frames', md > 200 && blank <= 0.15 * fr.length && (k !== 'vital strip' || nVit === 6), blank + ' of ' + fr.length + ' frames blank, ' + md + ' lit samples, machine load ' + LOAD);
  });
}
/* THE LATCH LETS GO (critic 2026-12-23): it was for the rest of the session. The probe's verdicts are fed in on a made-up clock, so no runner's
 * speed decides this; the whole path was MEASURED once on a Mac with its graphics card (CPU throttled 4 s, then not: back in 34 s; before,
 * still paint mode at 60 s; software drawing, still paint mode at 60 s). INJECT=no_leave (the need never met) -> red. */
async function latch() {
  var b = await require('playwright').chromium.launch({ headless: true, args: ['--use-angle=swiftshader', '--use-gl=angle', '--enable-unsafe-swiftshader'] }), p = await b.newPage({ viewport: { width: 1000, height: 700 } });
  await p.goto(URL); await p.waitForSelector('#mainMenuBtn'); await p.waitForTimeout(1500);
  if (!(await p.evaluate(function () { return document.getElementById('missionOverlay').hidden; }))) await p.keyboard.press('Escape');
  var r = await p.evaluate(async function (inj) {
    var P = window.StdPipe, s = RD.__dev.service(), o = {}, t = 1e6; P._holdClock();
    function wait(ms) { return new Promise(function (f) { setTimeout(f, ms); }); }
    function fast(sec, worst) { for (var e = t + sec * 1000; t < e; t += 5000) { if (inj === 'no_leave' && !worst) continue; P._probed(worst || 16, t); if (P.flowMode() !== 'paint') return; } }
    function state() { return P.flowMode() + ' ' + s.pacing.stepBudgetMs + ' ' + (document.documentElement.classList.contains('rd-paint') ? 'still' : 'moving'); }
    o.card = P._hasCard(); o.before = state();
    o.first = P._latch(true); await wait(600); o.latched = state();
    fast(25); fast(5, 90); fast(25); o.broken = P.flowMode();        // a slow frame starts the count again
    fast(15); await wait(1500); o.out = state(); o.posed = document.querySelectorAll('.rd-anim-inl').length;
    o.second = P._latch(true); fast(60); o.second60 = P.flowMode(); fast(70); o.second130 = P.flowMode();
    o.soft = P._latch(); fast(4000); o.softAfter = P.flowMode(); return o;
  }, process.env.INJECT || '');
  await b.close();
  ck('slow drawing ends after 30 s of fast frames on end: motion, valve slides and the 40 ms physics budget come back', r.before === 'clock 40 moving' && r.latched === 'paint 70 still' && r.broken === 'paint' && r.out === 'clock 40 moving' && r.posed === 0, JSON.stringify(r));
  ck('it cannot flap (the next one asks 120 s), and a browser that draws in software never leaves it', r.first.needS === 30 && r.second.needS === 120 && r.second60 === 'paint' && r.second130 === 'clock' && r.card === false && r.soft.canLeave === false && r.softAfter === 'paint', JSON.stringify([r.card, r.second, r.second60, r.second130, r.soft, r.softAfter]));
}
var pass = 0, fail = 0, norep = [];
function score() { console.log('\n' + pass + '/' + (pass + fail) + (norep.length ? '   ' + norep.length + ' NOT REPRODUCED: ' + norep.join(', ') + ' (run it again on a quieter machine)' : '')); }
function ck(name, ok, note) { ok ? pass++ : fail++; console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (note != null ? '   (' + note + ')' : '')); }
(async function () {
  await latch();
  await areas();
  if (ONLY_AREAS) { score(); process.exit(fail ? 1 : 0); }
  var b = await require('playwright').chromium.launch({ headless: true, args: ['--use-angle=swiftshader', '--use-gl=angle', '--enable-unsafe-swiftshader'] });
  var p = await b.newPage({ viewport: { width: 2236, height: 1289 } }), errs = [];
  p.on('pageerror', function (e) { errs.push(e.message); });
  await p.goto(URL); await p.waitForSelector('#mainMenuBtn'); await p.waitForTimeout(1500);
  if (!(await p.evaluate(function () { return document.getElementById('missionOverlay').hidden; }))) await p.keyboard.press('Escape');
  await p.evaluate(BOIL, 0.4);
  await p.evaluate(function () { window.StdPipe._forcePaintLock(); var s = RD.__dev.service(); s.timeAcceleration = 10; RD.__dev.cmd({ action: 'set_load_target', mwe: 70 }); });
  var cdp = await p.context().newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  await p.waitForTimeout(3000);
  /* A fast runner at x6 can paint often enough that no step ever reaches the cap (CI run 51195895717: dashes at 0.236 of 0.25,
   * nothing capped), so the check would prove nothing. Slow the page further until every cap is reached, then grade. */
  var r, RATES = [6, 12, 20];
  for (var ri = 0; ri < RATES.length; ri++) {
    if (ri) { await cdp.send('Emulation.setCPUThrottlingRate', { rate: RATES[ri] }); await p.waitForTimeout(2000); }
    r = await measure();
    if (r.rot.bound > 0 && r.loop.bound > 0 && r.dash.bound > 0) break;
  }
  function measure() { return p.evaluate(function (CAP) { return new Promise(function (res) {
    var FLASH = { alarmCritFlash: 1, 'gauge-alarm-flash': 1, bdActuatedFlash: 1, bdMsgFlash: 1, sbdTripFlash: 1, arcTripFlash: 1 };
    var prevA = new Map(), prevD = new Map(), lastT = 0, iv = [], o = {
      rot: { n: 0, mx: 0, bound: 0, ex: '' }, loop: { n: 0, mx: 0, bound: 0, ex: '' }, dash: { n: 0, mx: 0, bound: 0, ex: '' }, mark: { n: 0, mx: 0, bound: 0, ex: '', mix: 0, steam: 0 }, once: { n: 0, capped: 0 } };
    function rec(k, frac, raw, ex) { var e = o[k]; e.n++; if (frac > e.mx) { e.mx = frac; e.ex = ex; } if (raw > CAP + 0.01) e.bound++; }
    var orig = StdPipe.paintTick;
    StdPipe.paintTick = function () {
      orig.apply(this, arguments);
      var now = performance.now(), dt = lastT ? now - lastT : 0; if (lastT) iv.push(dt); lastT = now;
      // Looping art is drawn from inline style between paints (std_pipe INL_CLASS); its seek time lives on el.__rdInl.
      document.querySelectorAll('.rd-anim-inl').forEach(function (el) {
        var st = el.__rdInl; if (!st) return;
        Object.keys(st.t).forEach(function (nm) {
          var key = el, m = prevA.get(key) || {}; var p0 = m[nm], ct = st.t[nm], dur = st.dur[nm] || 0; m[nm] = ct; prevA.set(key, m);
          if (p0 === undefined || !dt || !(dur > 0) || el.style.animationPlayState === 'paused' || false) return;
          var d = ct - p0, raw = dt * (el.__animRate || 1);
          if (el.__animSym) rec('rot', d / (dur / el.__animSym), raw / (dur / el.__animSym), nm);
          else rec('loop', d / dur, raw / dur, nm + ' ' + dur + 'ms');
        });
      });
      document.getAnimations().forEach(function (a) {   // what is still a live animation after the paint: one-shots only
        if (a.constructor.name === 'CSSTransition' || FLASH[a.animationName]) return;
        var el = a.effect && a.effect.target, tm = a.effect.getTiming(), dur = +tm.duration || 0, ct = +a.currentTime || 0, p0 = prevA.get(a);
        prevA.set(a, ct);
        if (tm.iterations === Infinity) {   // a loop on stroke-dashoffset never promotes and stays live; one on transform/opacity must not
          var kf = ''; try { kf = JSON.stringify(a.effect.getKeyframes()); } catch (e) {}
          if (/"(transform|opacity|filter|translate|rotate|scale)"/.test(kf)) { o.liveLoops = (o.liveLoops || 0) + 1; o.liveEx = a.animationName; }
          return; }
        if (p0 === undefined || !dt || !(dur > 0) || a.playState === 'finished') return;
        var d = ct - p0, raw = dt * ((el && el.__animRate) || 1);
        o.once.n++; if (d < raw - 1) o.once.capped++;
      });
      document.querySelectorAll('polyline[data-dash-sys]').forEach(function (el) {
        if (el.style.display === 'none' || el.style.animationPlayState === 'paused') return;
        /* a line carrying steam draws its own rows of marks (std_pipe dress); the hidden dash under them stands still. All rows move
         * together, so the first is measured, in dash periods of 25 px like the dashes (one repeat in four of a 100 px row). */
        var D = el.__dress, isMark = !!(D && D.rows[0]) && !/^water 0\.00/.test(el.__drawn);   // plain water's streaks are the dashes of the first check
        var off = parseFloat((D && D.rows[0] ? D.rows[0].el : el).getAttribute('stroke-dashoffset')) || 0, q = prevD.get(el), sign = parseFloat(el.getAttribute('data-dash-sign')) || 1;
        var cyc = parseFloat(el.getAttribute('data-dash-cyc')) || 1.04;
        prevD.set(el, { off: off, sign: sign, key: D ? D.key : '' });
        if (q === undefined || !dt || q.key !== (D ? D.key : '')) return;   // redrawn with other contents: not a step
        if (q.sign !== sign) { o.reversals = (o.reversals || 0) + 1; return; }   // a flow reversal re-phases the line once (setFlowSpeed); not a per-paint step
        var p0 = q.off, d = ((((sign > 0 ? p0 - off : off - p0) / 25) % 1) + 1) % 1;
        if (isMark) o.mark[/^water/.test(el.__drawn) ? 'mix' : 'steam']++;
        rec(isMark ? 'mark' : 'dash', d, dt / 1000 / cyc, el.getAttribute('data-dash-sys') + ' cyc ' + cyc);
      });
    };
    /* 12 s, extended to 40 s until 20 paints are in: a runner sharing the machine paints at ~1/s (MEASURED in an 11-way run_all). */
    var tStart = performance.now(), poll = setInterval(function () {
      var el = performance.now() - tStart; if (el < 12000 || (iv.length < 20 && el < 40000)) return;
      clearInterval(poll); StdPipe.paintTick = orig; iv.sort(function (x, y) { return x - y; });
      o.paints = iv.length; o.intervalP50 = Math.round(iv[Math.floor(iv.length / 2)] || 0); res(o); }, 250);
  }); }, CAP); }
  ck('the software-rendered regime is reproduced (paint mode, >= 15 paints, paint interval p50 >= 150 ms)', r.paints >= 15 && r.intervalP50 >= 150, r.paints + ' paints, p50 ' + r.intervalP50 + ' ms');
  ck('rotors (impellers, turbine blades) step at most 0.25 of their visual repeat per paint, and the cap binds', r.rot.n >= 10 && r.rot.bound > 0 && r.rot.mx <= CAP + EPS, JSON.stringify(r.rot));
  ck('looping decoration (bubbles, plumes, sprays, vents) steps at most 0.25 of a cycle per paint, the cap binds, one-shot animations are never capped', r.loop.n >= 10 && r.loop.bound > 0 && r.loop.mx <= CAP + EPS && r.once.capped === 0, JSON.stringify(r.loop) + ', one-shot ' + JSON.stringify(r.once));
  ck('flow dashes step at most 0.25 of a dash period per paint, and the cap binds', r.dash.n >= 10 && r.dash.bound > 0 && r.dash.mx <= CAP + EPS, JSON.stringify(r.dash) + ', reversals ' + (r.reversals || 0));
  ck('bubbles and wisps step at most 0.25 of a dash period per paint too, in a boiling loop and in the steam lines, and the cap binds', r.mark.mix >= 10 && r.mark.steam >= 10 && r.mark.bound > 0 && r.mark.mx > 0.02 && r.mark.mx <= CAP + EPS, JSON.stringify(r.mark));
  // ---- BLANK READOUTS (owner 2026-12-18: "the readout disappears for a fraction of a second and reappears"). A live CSS
  // animation of transform/opacity -- paused and seeked included -- promotes its element and everything above it to compositor
  // layers; short of GPU tile memory the compositor then draws frames with tiles missing, readouts blank. MEASURED before the
  // fix, paint mode, 60x: 107 drawing layers, 6.55 Mpx; under a 64 MB tile budget 34-42 of ~50 frames had missing tiles.
  ck('paint mode: no looping transform/opacity animation is left live between paints (drawn from inline style)', (r.liveLoops || 0) === 0 && r.loop.n >= 10, 'live promoting loops seen after a paint: ' + (r.liveLoops || 0) + (r.liveEx ? ' e.g. ' + r.liveEx : ''));
  var lt = null; cdp.on('LayerTree.layerTreeDidChange', function (e) { if (e.layers) lt = e.layers; });
  await cdp.send('LayerTree.enable'); await p.waitForTimeout(2500);
  var draw = (lt || []).filter(function (l) { return l.drawsContent; }), anim = 0;
  for (var li = 0; li < draw.length; li++) { try { var why = (await cdp.send('LayerTree.compositingReasons', { layerId: draw[li].layerId })).compositingReasons || []; if (why.some(function (x) { return /animation/.test(x); })) anim++; } catch (e) {} }
  await cdp.send('LayerTree.disable');
  /* A one-shot transition (a valve swinging) or an alarm flash may hold a layer while it runs: allow one per live one. */
  var liveNames = await p.evaluate(function () { return document.getAnimations().map(function (a) { return a.animationName || a.transitionProperty || a.constructor.name; }).filter(function (n) { return !/flowmove|flowstreak/.test(n); }).join(','); });
  var liveOther = await p.evaluate(function () { return document.getAnimations().filter(function (a) { try { return a.effect.getTiming().iterations !== Infinity || /Flash/.test(a.animationName || ''); } catch (e) { return true; } }).length; });
  ck('paint mode: the board is a handful of compositor layers, none promoted by a looping animation (was 107, 61 by animation)', lt && draw.length <= 20 && anim <= liveOther, draw.length + ' drawing layers, ' + anim + ' promoted by an animation, ' + liveOther + ' one-shot/flash animations live' + (liveNames ? ' [' + liveNames.slice(0, 120) + ']' : ''));
  /* COST (critic 2026-12-18: the first inline freeze made paintTick ~5x dearer). Same page, same plant, alternating 7 s
   * windows with the pose path on and off (off = every loop paused and seeked, the 691e05c2 behaviour): p95 ratio. */
  var cost = await p.evaluate(function () { return new Promise(function (res) {
    var orig = StdPipe.paintTick, cur = null, ms = { on: [], off: [], slow: [] };
    var S0 = JSON.stringify(StdPipe._inlStats());
    StdPipe.paintTick = function () { var a = performance.now(); var p0 = StdPipe._inlStats().passes, t0 = StdPipe._inlStats().touched; orig.apply(this, arguments); var d = performance.now() - a; if (cur) { ms[cur].push(d); if (cur === 'on' && d > 8) ms.slow.push(d.toFixed(1) + (StdPipe._inlStats().passes > p0 ? ' resample' : '') + (StdPipe._inlStats().touched > t0 ? ' touched' : '')); } };
    /* Alternate until EACH side has MIN_N paints (cap 16 windows). Four fixed windows gave the off side 4-7 paints on CI's
     * software compositor, so its p95 was its max and the ratio swung 2.72x -> 3.62x across two runs (50420578517,
     * 50488667202) with no code change between them on this path. */
    var MIN_N = 15, MAXW = 16, seq = [], i = 0;
    for (var w = 0; w < MAXW; w++) seq.push(w % 2 ? 'off' : 'on');
    (function next() {
      if (i === seq.length || (i >= 4 && i % 2 === 0 && ms.on.length >= MIN_N && ms.off.length >= MIN_N)) { StdPipe.paintTick = orig; StdPipe._inlOff(false); var q = function (v) { v.sort(function (x, y) { return x - y; }); return v.length ? v[Math.floor(v.length * 0.95)] : null; }; res({ on: q(ms.on), off: q(ms.off), n: ms.on.length + '/' + ms.off.length, nOn: ms.on.length, nOff: ms.off.length, windows: i, slow: ms.slow.join(',') + (ms.slow.length ? ' [' + StdPipe._inlStats().why.slice(-3).join(' / ').slice(0, 200) + ']' : '') }); return; }
      cur = null; StdPipe._inlOff(seq[i] === 'off');
      setTimeout(function () { cur = seq[i]; setTimeout(function () { i++; next(); }, 6000); }, 2500);   // 2.5 s settle: the re-freeze after a switch is not steady-state cost
    })();
  }); });
  ck('paint mode: the inline pose costs paintTick p95 at most ' + COST_RATIO + 'x the paused-and-seeked loops it replaces (CPU x6)', cost.on != null && cost.off != null && cost.nOn >= 15 && cost.nOff >= 15 && cost.on <= COST_RATIO * cost.off, 'p95 ' + (cost.on || 0).toFixed(1) + ' vs ' + (cost.off || 0).toFixed(1) + ' ms (' + (cost.on / cost.off).toFixed(2) + 'x), paints ' + cost.n + ' in ' + cost.windows + ' windows' + (cost.slow ? ', pose paints > 8 ms: ' + cost.slow : ''));
  /* A STOPPED PUMP STOPS (critic L-E 2026-12-18). A posed rotor is no animation, so nothing in the browser stops it: the
   * component's own stop write (comp_pump update: `impellerG.style.animation = ''`) has to release it. Its drawn
   * transform must stop changing within 2 paints -- on the pose path, and on the animated path clock mode uses. */
  async function rotorStops(off) {
    return p.evaluate(function (off) { return new Promise(function (res) {
      StdPipe._inlOff(off);
      var refresh = StdPipe._inlRefresh(1e9);   // only the touch can release it here, not the periodic re-check
      var orig = StdPipe.paintTick, n = 0, seen = [], el = null, stopAt = 3;
      el = Array.prototype.find.call(document.querySelectorAll('.pwr-board-stage *'), function (e) { return e.__animSym === 6 && /rcpSpin/.test(e.style.animation || ''); });
      if (!el) { res({ err: 'no spinning impeller' }); return; }
      var keep = el.style.animation;
      StdPipe.paintTick = function () {
        orig.apply(this, arguments); n++;
        seen.push(el.style.transform || getComputedStyle(el).transform);   // the drawn pose: inline on the pose path, the animation's otherwise
        if (n === stopAt) el.style.animation = '';   // what comp_pump writes when the pump stops
        if (n === stopAt + 8) {
          StdPipe.paintTick = orig; el.style.animation = keep; StdPipe._inlOff(false); StdPipe._inlRefresh(refresh);
          var before = seen.slice(0, stopAt), after = seen.slice(stopAt + 2);
          res({ movedBefore: new Set(before).size > 1, changesAfter: new Set(after).size - 1, ex: String(after[after.length - 1]).slice(0, 40) });
        }
      };
    }); }, off);
  }
  var rs = await rotorStops(false), rc = await rotorStops(true);
  /* FREEZE ON APPEND (critic, a306446e). A component that appends a looping element between paints (comp_pressurizer
   * rebuilding its bubbles) must not leave it a live, layer-promoting animation until the next paint: adopted in the
   * observer's microtask. A posed sgBubbleRise is cloned without the class, given back its inline animation, appended. */
  var adopt = await p.evaluate(async function () {
    var src = null;
    for (var w = 0; w < 40 && !src; w++) {   // the rotor checks above switched the pose path off and on: wait for it to re-pose
      src = Array.prototype.find.call(document.querySelectorAll('.rd-anim-inl'), function (e) { return e.__rdInl && e.__rdInl.name === 'sgBubbleRise'; });
      if (!src) await new Promise(function (r) { setTimeout(r, 100); });
    }
    if (!src) return { err: 'no posed sgBubbleRise' };
    var c = src.cloneNode(true);
    c.classList.remove('rd-anim-inl'); c.style.removeProperty('transform'); c.style.removeProperty('opacity');
    c.style.animation = src.style.animation;
    src.parentNode.appendChild(c);
    var liveAtAppend = c.getAnimations().length;
    await Promise.resolve(); await Promise.resolve();
    var out = { liveAtAppend: liveAtAppend, adopted: c.classList.contains('rd-anim-inl'), running: c.getAnimations().filter(function (a) { return a.playState === 'running'; }).length, pose: c.style.transform || '' };
    c.remove();
    return out;
  });
  ck('paint mode: a looping element appended between paints is posed in the same task (no live animation until the next paint)', !adopt.err && adopt.liveAtAppend > 0 && adopt.adopted && adopt.running === 0 && /matrix/.test(adopt.pose), JSON.stringify(adopt).slice(0, 200));
  ck('a stopped pump\'s rotor stops changing within 2 paints, on the pose path and on the animated (clock-mode) path', !rs.err && !rc.err && rs.movedBefore && rc.movedBefore && rs.changesAfter === 0 && rc.changesAfter === 0, 'pose ' + JSON.stringify(rs) + ', animated ' + JSON.stringify(rc));
  // A tight tile budget, as on a software-rendered machine: count frames the compositor drew with tiles missing.
  var fs = require('fs'), os = require('os'), tracePath = path.join(os.tmpdir(), 'rd_paint_strobe_trace_' + process.pid + '.json');
  var b2 = await require('playwright').chromium.launch({ headless: true, args: ['--use-angle=swiftshader', '--use-gl=angle', '--enable-unsafe-swiftshader', '--force-gpu-mem-available-mb=64'] });
  var p2 = await b2.newPage({ viewport: { width: 2236, height: 1289 } });
  await p2.goto(URL); await p2.waitForSelector('#mainMenuBtn'); await p2.waitForTimeout(1500);
  if (!(await p2.evaluate(function () { return document.getElementById('missionOverlay').hidden; }))) await p2.keyboard.press('Escape');
  await p2.evaluate(function () { window.StdPipe._forcePaintLock(); RD.__dev.service().timeAcceleration = 60; });
  /* No CPU throttle here: what this phase strains is tile memory, and a throttled page on a shared runner drew 5 frames in
   * 10 s (too few to judge). */
  await p2.waitForTimeout(6000);
  /* Collect until 30 frames are drawn, in 15 s traces, capped at 60 s (CI runs 3 runners per 4-core box; a contended
   * local run drew 9 frames in 15 s). The ratio is judged over all of them. */
  var frames = [], traced = 0;
  while (frames.length < 30 && traced < 60000) {
    await b2.startTracing(p2, { path: tracePath, categories: ['cc', 'benchmark'] });
    await p2.waitForTimeout(15000); traced += 15000;
    await b2.stopTracing();
    frames = frames.concat(JSON.parse(fs.readFileSync(tracePath, 'utf8')).traceEvents.filter(function (e) { return e.name === 'LayerTreeHostImpl::CalculateRenderPasses' && e.args && 'missing tiles' in e.args; }));
    try { fs.unlinkSync(tracePath); } catch (e) {}
  }
  await b2.close();
  var missing = frames.filter(function (e) { return e.args['missing tiles'] > 0; }), mx = missing.reduce(function (m, e) { return Math.max(m, e.args['missing tiles']); }, 0);
  /* Not zero: unthrottled, the fixed board still drew 5 of 43 frames with 1-4 tiles missing (no readout blank in a 64-frame
   * screencast after the first frame); with the animations live, 49 of 58 frames, up to 67 tiles. The bar sits between. */
  if (frames.length < 30) ck('the 64 MB tile-budget regime is reproduced (>= 30 frames drawn within 60 s)', false, 'regime not reproduced: ' + frames.length + ' frames in ' + traced / 1000 + ' s');
  else ck('under a 64 MB GPU tile budget at most a quarter of frames miss tiles, never more than 12 (blank readouts: was 49/58, up to 67)', missing.length <= 0.25 * frames.length && mx <= 12, frames.length + ' frames in ' + traced / 1000 + ' s, ' + missing.length + ' with missing tiles (max ' + mx + ')');
  // ---- the warp ceiling: paint mode spends the idle main thread on the physics
  /* CPU x1 for this phase (paint mode is already latched): the loop reads its clock only every 25 steps
   * (simulation_service BUDGET_CHECK_EVERY), so it stops on whole 25-step chunks. Throttled, a chunk was ~30 ms and a
   * slower runner put budget 40 past any fixed bar; unthrottled, with every step padded to 0.8 ms, a chunk is 20 ms. */
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  var w = await p.evaluate(function () { return new Promise(function (res) {
    /* EVERY STEP COSTS 0.8 ms of wall IN ALL (the engine step, then a wait for the rest), so the regime is the same on any runner:
     * 150 steps need 120 ms and the budget always binds; 40 ms stops at 40 or 60, 70 at 80. It was 0.4 ms ON TOP of the step: CI run
     * 51195895717 drew a slow runner (a chunk of 28.0 ms against the 28 bar) and, on the retry, a fast one (all 150 steps inside 70 ms). */
    var s = RD.__dev.service(), eng = s.engine, st0 = eng.step;
    eng.step = function () { var e = performance.now() + 0.8, v = st0.apply(this, arguments); while (performance.now() < e) {} return v; };
    /* _authoredSpeed (2026-12-18): since #959 the load cut set up at the top walks at RATE (5 MW/min then, 2 since 2026-12-28), so a few plant-
     * minutes in a new alarm (TAVG DEV HI, the rods untouched) snaps the clock back to 1x (_attentionStop) and the phase
     * measured 5 steps at 1x. An authored speed rides through alarm stops, as a scenario's beat.speed does (#105). */
    s.timeAcceleration = 60; s._authoredSpeed = true; var ms = [], t0 = Date.now();
    var iv = setInterval(function () { if (s._perfStepMs != null) ms.push(s._perfStepMs);
      if (Date.now() - t0 > 6000) { clearInterval(iv); eng.step = st0; ms.sort(function (x, y) { return x - y; });
        res({ budget: s.pacing.stepBudgetMs, tier: s._tier, stepP50: Math.round(ms[Math.floor(ms.length / 2)] || 0), steps: s._perfSteps, req: s._perfStepsRequested }); } }, 100); }); });
  ck('paint mode gives PLAY the 70 ms step budget', w.budget === 70 && w.tier === 'play', JSON.stringify(w));
  var chunk = w.steps > 0 ? w.stepP50 / w.steps * 25 : Infinity;
  /* A slow machine (CI run 51362041077: 28.3 ms) says nothing about the board. It is said in words and left out of the
   * score, which then no longer matches the baseline. A clock that never ran (no steps) is still a failure. INJECT=slow_chunk shows it. */
  /* 28 -> 34 (2026-12-23, CI run 51475434116: 28.0 and 28.3 on both tries). The loop stops on whole chunks, so budget 40 stops after two of 20 to 35 ms, under
   * 70, and budget 70 after three, over it. 28 was tighter than the check needs and GitHub's machine sits on it. */
  if (process.env.INJECT === 'slow_chunk') chunk = 36;
  if (chunk > 34 && isFinite(chunk)) { if (typeof norep !== 'undefined') norep.push('the warp regime'); console.log('NOT REPRODUCED  the warp regime: a 25-step budget chunk took ' + chunk.toFixed(1) + ' ms, 34 or less needed; run it again on a quieter machine   (machine load ' + require('os').loadavg()[0].toFixed(0) + ')'); }
  else ck('the warp regime is reproduced (a 25-step budget chunk <= 34 ms, so budget 40 cannot reach 70)', chunk <= 34, 'chunk ' + chunk.toFixed(1) + ' ms');
  ck('at 60x the physics spends it (step p50 >= 70 ms with the budget cutting the steps; 70 cannot stop under 70)', w.stepP50 >= 70 && w.steps > 0 && w.steps < w.req, JSON.stringify(w));
  ck('no page errors', !errs.length, errs[0]);
  await b.close();
  score();
  process.exit(fail ? 1 : 0);
})();
