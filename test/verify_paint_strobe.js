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
 * Run: node test/verify_paint_strobe.js */
'use strict';
var path = require('path');
var URL = 'file://' + path.join(__dirname, '..', 'ui', 'shell.html').replace(/\\/g, '/') + '?engine=pwr2&dev=1&init=hot_full_power&run=1';
var CAP = 0.25, EPS = 0.01;
var pass = 0, fail = 0;
function ck(name, ok, note) { ok ? pass++ : fail++; console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (note != null ? '   (' + note + ')' : '')); }
(async function () {
  var b = await require('playwright').chromium.launch({ headless: true, args: ['--use-angle=swiftshader', '--use-gl=angle', '--enable-unsafe-swiftshader'] });
  var p = await b.newPage({ viewport: { width: 2236, height: 1289 } }), errs = [];
  p.on('pageerror', function (e) { errs.push(e.message); });
  await p.goto(URL); await p.waitForSelector('#mainMenuBtn'); await p.waitForTimeout(1500);
  if (!(await p.evaluate(function () { return document.getElementById('missionOverlay').hidden; }))) await p.keyboard.press('Escape');
  await p.evaluate(function () { window.StdPipe._forcePaintLock(); var s = RD.__dev.service(); s.timeAcceleration = 10; RD.__dev.cmd({ action: 'set_load_target', mwe: 70 }); });
  var cdp = await p.context().newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  await p.waitForTimeout(3000);
  var r = await p.evaluate(function (CAP) { return new Promise(function (res) {
    var FLASH = { alarmCritFlash: 1, 'gauge-alarm-flash': 1, bdActuatedFlash: 1, bdMsgFlash: 1, sbdTripFlash: 1, arcTripFlash: 1 };
    var prevA = new Map(), prevD = new Map(), lastT = 0, iv = [], o = {
      rot: { n: 0, mx: 0, bound: 0, ex: '' }, loop: { n: 0, mx: 0, bound: 0, ex: '' }, dash: { n: 0, mx: 0, bound: 0, ex: '' }, once: { n: 0, capped: 0 } };
    function rec(k, frac, raw, ex) { var e = o[k]; e.n++; if (frac > e.mx) { e.mx = frac; e.ex = ex; } if (raw > CAP + 0.01) e.bound++; }
    var orig = StdPipe.paintTick;
    StdPipe.paintTick = function () {
      orig.apply(this, arguments);
      var now = performance.now(), dt = lastT ? now - lastT : 0; if (lastT) iv.push(dt); lastT = now;
      document.getAnimations().forEach(function (a) {
        if (a.constructor.name === 'CSSTransition' || FLASH[a.animationName]) return;
        var el = a.effect && a.effect.target, tm = a.effect.getTiming(), dur = +tm.duration || 0, ct = +a.currentTime || 0, p0 = prevA.get(a);
        prevA.set(a, ct);
        if (p0 === undefined || !dt || !(dur > 0) || a.playState === 'finished' || (el && el.style && el.style.animationPlayState === 'paused')) return;
        var d = ct - p0, raw = dt * ((el && el.__animRate) || 1);
        if (el && el.__animSym) rec('rot', d / (dur / el.__animSym), raw / (dur / el.__animSym), a.animationName);
        else if (tm.iterations === Infinity) rec('loop', d / dur, raw / dur, a.animationName + ' ' + dur + 'ms');
        else { o.once.n++; if (d < raw - 1) o.once.capped++; }
      });
      document.querySelectorAll('polyline[data-dash-sys]').forEach(function (el) {
        if (el.style.display === 'none' || el.style.animationPlayState === 'paused') return;
        var off = parseFloat(el.getAttribute('stroke-dashoffset')) || 0, q = prevD.get(el), sign = parseFloat(el.getAttribute('data-dash-sign')) || 1;
        var cyc = parseFloat(el.getAttribute('data-dash-cyc')) || 1.04;
        prevD.set(el, { off: off, sign: sign });
        if (q === undefined || !dt) return;
        if (q.sign !== sign) { o.reversals = (o.reversals || 0) + 1; return; }   // a flow reversal re-phases the line once (setFlowSpeed); not a per-paint step
        var p0 = q.off, d = ((((sign > 0 ? p0 - off : off - p0) / 25) % 1) + 1) % 1;
        rec('dash', d, dt / 1000 / cyc, el.getAttribute('data-dash-sys') + ' cyc ' + cyc);
      });
    };
    setTimeout(function () { StdPipe.paintTick = orig; iv.sort(function (x, y) { return x - y; });
      o.paints = iv.length; o.intervalP50 = Math.round(iv[Math.floor(iv.length / 2)] || 0); res(o); }, 12000);
  }); }, CAP);
  ck('the software-rendered regime is reproduced (paint mode, >= 15 paints, paint interval p50 >= 150 ms)', r.paints >= 15 && r.intervalP50 >= 150, r.paints + ' paints, p50 ' + r.intervalP50 + ' ms');
  ck('rotors (impellers, turbine blades) step at most 0.25 of their visual repeat per paint, and the cap binds', r.rot.n >= 10 && r.rot.bound > 0 && r.rot.mx <= CAP + EPS, JSON.stringify(r.rot));
  ck('looping decoration (bubbles, plumes, sprays, vents) steps at most 0.25 of a cycle per paint, the cap binds, one-shot animations are never capped', r.loop.n >= 10 && r.loop.bound > 0 && r.loop.mx <= CAP + EPS && r.once.capped === 0, JSON.stringify(r.loop) + ', one-shot ' + JSON.stringify(r.once));
  ck('flow dashes step at most 0.25 of a dash period per paint, and the cap binds', r.dash.n >= 10 && r.dash.bound > 0 && r.dash.mx <= CAP + EPS, JSON.stringify(r.dash) + ', reversals ' + (r.reversals || 0));
  // ---- the warp ceiling: paint mode spends the idle main thread on the physics
  /* CPU x1 for this phase (paint mode is already latched): the loop reads its clock only every 25 steps
   * (simulation_service BUDGET_CHECK_EVERY), so it stops on whole 25-step chunks. Throttled, a chunk was ~30 ms and a
   * slower runner put budget 40 past any fixed bar; unthrottled with the 0.4 ms busy-wait a chunk is ~11-13 ms. */
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  var w = await p.evaluate(function () { return new Promise(function (res) {
    /* EVERY STEP COSTS 0.4 ms of wall (busy-wait on the engine step), so 300 steps at 60x need ~120 ms on any runner and
     * the budget always binds: 40 ms stops near 44 ms p50, 70 near 75. */
    var s = RD.__dev.service(), eng = s.engine, st0 = eng.step;
    eng.step = function () { var e = performance.now() + 0.4; while (performance.now() < e) {} return st0.apply(this, arguments); };
    s.timeAcceleration = 60; var ms = [], t0 = Date.now();
    var iv = setInterval(function () { if (s._perfStepMs != null) ms.push(s._perfStepMs);
      if (Date.now() - t0 > 6000) { clearInterval(iv); eng.step = st0; ms.sort(function (x, y) { return x - y; });
        res({ budget: s.pacing.stepBudgetMs, tier: s._tier, stepP50: Math.round(ms[Math.floor(ms.length / 2)] || 0), steps: s._perfSteps, req: s._perfStepsRequested }); } }, 100); }); });
  ck('paint mode gives PLAY the 70 ms step budget', w.budget === 70 && w.tier === 'play', JSON.stringify(w));
  var chunk = w.steps > 0 ? w.stepP50 / w.steps * 25 : Infinity;
  ck('the warp regime is reproduced (a 25-step budget chunk <= 28 ms, so budget 40 cannot reach 70)', chunk <= 28, 'chunk ' + chunk.toFixed(1) + ' ms');
  ck('at 60x the physics spends it (step p50 >= 70 ms with the budget cutting the steps; 70 cannot stop under 70)', w.stepP50 >= 70 && w.steps > 0 && w.steps < w.req, JSON.stringify(w));
  ck('no page errors', !errs.length, errs[0]);
  await b.close();
  console.log('\n' + pass + '/' + (pass + fail));
  process.exit(fail ? 1 : 0);
})();
