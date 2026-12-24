/*
 * run_chart_math.js — THE HELD-AXIS POLICY GATE (#393).
 *
 *   node test/run_chart_math.js
 *
 * WHY IT EXISTS
 * -------------
 * The 1-2-5 ladder and the held-band dwell were duplicated in ui/app.js `drawChart()` and
 * in ui/diagram/board/components/comp_indicator_panel.js `paint()`, the second behind a
 * "KEEP IN SYNC WITH ui/app.js" comment — a comment doing a function's job. The two
 * surfaces sit 12 px apart showing the same six quantities, so a divergence reads directly
 * as "the tile jumped and the chart did not". They now share ui/chart_math.js.
 *
 * A refactor's only claim is "nothing changed", and the way that claim fails is that the
 * new code is subtly kinder in some case nobody drives. So the ORIGINAL implementations are
 * PINNED HERE VERBATIM and replayed against the extracted one frame by frame. They are
 * deliberately dead code: their whole job is to remember what the behaviour was, and a
 * check that only exercised the new function would agree with whatever it does.
 *
 * The last block covers the two behaviours the original file's own comments record as
 * having cost real bugs: the clamp beating the data (which drew a trace outside its card,
 * owner screenshot 2026-08-06) and the dwell snapping on a single quiet frame.
 *
 * LAYER: static/pure. No DOM, no plant — chart_math.js is a pure module, which is most of
 * the reason it is worth extracting.
 */
'use strict';
require(require('path').join(__dirname, '..', 'ui', 'chart_math.js'));
var CM = globalThis.RD.ChartMath;

var pass = 0, fail = 0;
function ck(name, ok, detail) {
  if (ok) { pass++; console.log('  PASS  ' + name); }
  else { fail++; console.log('  FAIL  ' + name + (detail ? '  ' + detail : '')); }
}

// ---- the ORIGINAL implementations, copied verbatim from the two files ----------
function oldNiceStepApp(raw) {                       // ui/app.js
  if (!(raw > 0) || !isFinite(raw)) return 1;
  var e = Math.pow(10, Math.floor(Math.log10(raw))), m = raw / e;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * e;
}
function oldNiceStepTile(raw) {                      // comp_indicator_panel.js
  if (!(raw > 0) || !isFinite(raw)) return 1;
  var e = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10)), f = raw / e;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * e;
}
// The tile's held-axis block, verbatim, as a function of its own state.
function oldTileHold(held, shrinkFor, lo, hi, floorSpan, stMin, stMax, SHRINK_FRAMES) {
  var dLo = lo, dHi = hi;
  var fits = held && lo >= held.lo && hi <= held.hi;
  if (fits) {
    var small = (hi - lo) * 1.6 < (held.hi - held.lo);
    shrinkFor = small ? shrinkFor + 1 : 0;
    if (shrinkFor < SHRINK_FRAMES) { lo = held.lo; hi = held.hi; }
    else { held = null; shrinkFor = 0; }
  } else { held = null; shrinkFor = 0; }
  if (!held) {
    var need = Math.max(hi - lo, floorSpan) * 1.3;
    var step = oldNiceStepTile(need / 4);
    var c = (hi + lo) / 2;
    lo = Math.floor((c - need / 2) / step) * step;
    hi = Math.ceil((c + need / 2) / step) * step;
    if (lo < stMin) { hi += (stMin - lo); lo = stMin; }
    if (hi > stMax) { lo -= (hi - stMax); hi = stMax; if (lo < stMin) lo = stMin; }
    if (dLo < lo) lo = dLo;
    if (dHi > hi) hi = dHi;
    held = { lo: lo, hi: hi };
  }
  return { lo: lo, hi: hi, held: held, shrinkFor: shrinkFor };
}

// ---- niceStep over four decades, both old forms ----------------------------------
(function () {
  var bad = [];
  for (var e = -4; e <= 6; e++) {
    for (var m = 1; m < 10; m += 0.13) {
      var raw = m * Math.pow(10, e);
      var got = CM.niceStep(raw);
      if (got !== oldNiceStepApp(raw) || got !== oldNiceStepTile(raw)) bad.push(raw);
    }
  }
  ck('niceStep matches BOTH old forms across 1e-4..1e6 (' + (11 * 70) + ' inputs)', bad.length === 0,
     bad.slice(0, 3).join(', '));
  ck('niceStep guards non-positive and non-finite',
     CM.niceStep(0) === 1 && CM.niceStep(-5) === 1 && CM.niceStep(NaN) === 1 && CM.niceStep(Infinity) === 1);
}());

// ---- holdRange vs the tile's original block, replayed over a synthetic transient ---
(function () {
  var SF = 40, stMin = 0, stMax = 100, floorSpan = (stMax - stMin) * 0.15;
  // A ramp up, an excursion outside the band, then a long quiet spell — the sequence the
  // dwell exists for. Plus a stretch OUTSIDE the declared scale, which is the case where
  // the clamp used to draw the trace off the card.
  var series = [];
  var i;
  for (i = 0; i < 60; i++) series.push([50 + i * 0.1, 52 + i * 0.1]);       // slow drift
  for (i = 0; i < 15; i++) series.push([20 - i, 90 + i]);                    // excursion
  for (i = 0; i < 120; i++) series.push([55, 56]);                           // quiet: dwell fires
  for (i = 0; i < 20; i++) series.push([-30 - i, -10]);                      // BELOW the scale
  for (i = 0; i < 20; i++) series.push([120, 160 + i]);                      // ABOVE the scale

  var oldH = null, oldS = 0, newH = null, newS = 0, diffs = [], refits = 0;
  for (i = 0; i < series.length; i++) {
    var lo = series[i][0], hi = series[i][1];
    var o = oldTileHold(oldH, oldS, lo, hi, floorSpan, stMin, stMax, SF);
    var n = CM.holdRange(newH, lo, hi, { minSpan: floorSpan, shrinkFrames: SF, shrinkFor: newS,
                                         clampLo: stMin, clampHi: stMax });
    oldH = o.held; oldS = o.shrinkFor; newH = n.held; newS = n.shrinkFor;
    if (n.refit) refits++;
    if (Math.abs(o.lo - n.lo) > 1e-9 || Math.abs(o.hi - n.hi) > 1e-9 || o.shrinkFor !== n.shrinkFor) {
      diffs.push('frame ' + i + ': old [' + o.lo + ',' + o.hi + '] s=' + o.shrinkFor +
                 '  new [' + n.lo + ',' + n.hi + '] s=' + n.shrinkFor);
    }
  }
  ck('holdRange reproduces the tile block frame-for-frame over ' + series.length + ' frames',
     diffs.length === 0, diffs.slice(0, 3).join(' | '));
  ck('…and the replay actually exercised re-fits (' + refits + ')', refits > 3);
}());

// ---- the two behaviours the comments say cost real bugs ---------------------------
(function () {
  var o = CM.holdRange(null, -40, -10, { minSpan: 15, clampLo: 0, clampHi: 100 });
  ck('the clamp NEVER beats the data (trace below the declared scale stays inside the band)',
     o.lo <= -40 && o.hi >= -10, 'got [' + o.lo + ',' + o.hi + ']');
  var held = { lo: 0, hi: 100 }, s = 0, res;
  for (var i = 0; i < 39; i++) { res = CM.holdRange(held, 49, 51, { minSpan: 1, shrinkFrames: 40, shrinkFor: s }); held = res.held; s = res.shrinkFor; }
  ck('one quiet spell short of the dwell does NOT re-fit', res.lo === 0 && res.hi === 100 && !res.refit,
     'got [' + res.lo + ',' + res.hi + '] refit=' + res.refit);
  res = CM.holdRange(held, 49, 51, { minSpan: 1, shrinkFrames: 40, shrinkFor: s });
  ck('…and the frame that completes it does', res.refit && res.hi - res.lo < 100);
  res = CM.holdRange({ lo: 0, hi: 100 }, 40, 140, { minSpan: 1, shrinkFrames: 40, shrinkFor: 0 });
  ck('leaving the band re-fits IMMEDIATELY (never clipped)', res.refit && res.hi >= 140);
}());

// ---- what a column hides, and the indicated line's smoothing (owner, 2026-12-23: "whey do they often have shaded areas around the line?") ----
// INJECTIONS, each seen red 2026-12-23: SWING 6 -> 1 (noise shaded) and -> 500 (the spike not); EDGE 7 -> 1e9 (the step smeared, the
// sawtooth flat). The sawtooth check is red on 9defc69f, which took the noise from the window.
(function () {
  if (!CM.markSwings || !CM.smooth) { ck('markSwings and smooth exist', false, 'missing'); return; }
  var seed = 7; function g() { var a = 0; for (var i = 0; i < 12; i++) { seed = (seed * 16807) % 2147483647; a += seed / 2147483647; } return a - 6; }
  function cols(n, f, sd, per) { var o = []; for (var i = 0; i < n; i++) { var s = 0, lo = Infinity, hi = -Infinity; for (var q = 0; q < per; q++) { var v = f(i + (q + 0.5) / per) + sd * g(); s += v; if (v < lo) lo = v; if (v > hi) hi = v; } o.push({ t: i, v: s / per, lo: lo, hi: hi, n: per }); } return o; }
  function n(m) { return m.filter(function (x) { return x.swing; }).length; }
  function pp(m) { var v = m.map(function (x) { return x.v; }); return Math.max.apply(null, v) - Math.min.apply(null, v); }
  var flat = function () { return 100; }, out = [], SD = function () { return 0.4; }, col = function (v, n) { return 0.4 / Math.sqrt(n || 1); };
  [1, 4, 9, 50].forEach(function (per) { var m = CM.smooth(cols(344, flat, 0.4, per), 8, col); CM.markSwings(m, 0.1, SD); out.push(n(m)); });
  ck('a steady noisy channel has no shaded column, at 1, 4, 9 and 50 samples a column', out.join() === '0,0,0,0', out.join());
  var ramp = cols(344, function (x) { return x * 0.5; }, 0, 9); CM.markSwings(ramp, 0.01);
  ck('a plain ramp hides nothing', n(ramp) === 0, n(ramp));
  var sp = cols(344, flat, 0.4, 28); sp[200].hi = 108; sp = CM.smooth(sp, 8, col); CM.markSwings(sp, 0.1, SD);
  ck('one column whose top stands far above the line is shaded, and only that one', n(sp) === 1 && sp[200].swing, n(sp));
  var quiet = cols(344, flat, 0, 4); quiet[100].hi = 100.05; CM.markSwings(quiet, 0.1); var a = n(quiet); quiet[100].hi = 103; CM.markSwings(quiet, 0.1);
  ck('a channel with no noise is shaded only past what the lane can show', a === 0 && n(quiet) === 1, a + ' ' + n(quiet));
  var raw = cols(344, function (x) { return x < 170 ? 100 : 0; }, 0.4, 4), sm = CM.smooth(raw, 8, col), un = raw.slice(0, 160), cl = sm.slice(0, 160);
  ck('smoothing cuts the jitter by more than half and keeps a trip a step', pp(cl) < 0.5 * pp(un) && sm[169].v > 98 && sm[170].v < 2, pp(un).toFixed(2) + ' -> ' + pp(cl).toFixed(2) + ', ' + sm[169].v.toFixed(1) + ' / ' + sm[170].v.toFixed(1));
  var st = cols(344, function (x) { return x < 170 ? 0 : 1; }, 0, 4);
  ck('a channel with no noise of its own is not smoothed', CM.smooth(st, 8, null) === st);
  /* a swing that repeats every few columns (a relief valve cycling) is a swing, not noise: drawn or shaded at each length, at 1, 4 and 9 readings a column */
  var saw = []; [2, 4, 6, 8, 20].forEach(function (T) { [1, 4, 9].forEach(function (per) {
    var m = CM.smooth(cols(344, function (x) { return 100 + 10 * ((x / T) % 1); }, 0.4, per), 8, col); CM.markSwings(m, 0.1, SD);
    var top = -Infinity, bot = Infinity; m.slice(20, 320).forEach(function (x) { top = Math.max(top, x.swing ? x.hi : x.v); bot = Math.min(bot, x.swing ? x.lo : x.v); }); saw.push(T + '/' + per + ':' + (top - bot).toFixed(1)); }); });
  ck('a sawtooth 10 high, 2 to 20 columns long, is drawn or shaded at 7 or more', saw.every(function (x) { return +x.split(':')[1] >= 7; }), saw.join(' '));
}());

console.log('\n' + pass + ' passed / ' + fail + ' failed');
process.exit(fail ? 1 : 0);
