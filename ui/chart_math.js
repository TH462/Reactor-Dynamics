/* ui/chart_math.js — the held-axis policy, once (#393).
 *
 * The strip chart at the bottom of the board and the six vital tiles at the top show the
 * SAME quantities, 12 px apart on screen, and both auto-range with a 1-2-5 ladder held by
 * a dwell counter. That policy existed TWICE — `drawChart()` in ui/app.js and `paint()` in
 * ui/diagram/board/components/comp_indicator_panel.js, the second behind a
 * "KEEP IN SYNC WITH ui/app.js" marker, which is a comment where a function should be. A
 * divergence between them is not subtle: it reads as "the tile jumped and the chart did
 * not", on two surfaces the eye crosses in one movement.
 *
 * POLICY HERE, PLACEMENT AT THE CALLER. `holdRange` decides what the band should be and
 * whether this frame re-fitted; what the caller does with that is its own business — the
 * strip chart slides the band onto a lane, the tile does nothing, and #440's lane stack
 * will ask for a rung instead. That split is what lets one function serve all of them
 * without any caller inheriting another's geometry.
 *
 * PURE. No `document`, no DOM at load or at call time, so a Node runner can require() it
 * and drive it directly — which is the point of extracting it rather than leaving two
 * copies that only a browser can exercise.
 */
(function (G) {
  'use strict';
  var RD = G.RD = G.RD || {};

  /* A "nice" axis step — 1, 2, 5 or 10 times a power of ten. Axis numbers land on values a
   * human reads without decoding, and the same input always gives the same step, so a band
   * does not shift by a pixel because the data moved by a hair. */
  function niceStep(raw) {
    if (!(raw > 0) || !isFinite(raw)) return 1;
    var e = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10)), m = raw / e;
    return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * e;
  }

  /* Hold a vertical band across frames, expanding at once and shrinking only after a dwell.
   *
   * `held` is the caller's own state object (or null for "fit fresh"); it is returned in the
   * result and the caller stores it back. Passing it in rather than keeping it here is what
   * lets one module serve many independent axes — six tiles and N chart series — with no
   * registry and no keys to collide.
   *
   *   vmin/vmax  the data's extent this frame
   *   opts.minSpan     never fit tighter than this (a flat trace still gets a readable band)
   *   opts.headroom    multiplier on the needed span; 1.3 = 30 % air (default)
   *   opts.shrinkFrames  consecutive quiet frames before zooming back in
   *   opts.shrinkFactor  how much smaller the data must be to count as quiet (default 1.6)
   *   opts.clampLo/clampHi  the instrument's own scale — a PREFERENCE, never a clip
   *
   * Returns { lo, hi, held, shrinkFor, refit, small }.
   *
   * THE EXPAND IS IMMEDIATE AND THE SHRINK IS NOT, deliberately and asymmetrically: a trace
   * leaving the band is the event you are watching for and must never be clipped, while a
   * band that snaps tighter the moment a transient passes throws the shape of what just
   * happened away. Symmetry here would be a bug, not a tidiness.
   *
   * THE CLAMP IS A PREFERENCE THAT MUST NEVER WIN. Preferring the instrument's own scale
   * keeps a level axis from running to −50 %, which reads as a broken gauge — but if the
   * data is outside that scale, the data wins. When the clamp could win, the trace drew
   * OUTSIDE its card (owner screenshot, 2026-08-06: a cold-shutdown plant at 355 °F against
   * an at-power Tavg band, the sparkline running down across the board beneath it).
   */
  function holdRange(held, vmin, vmax, opts) {
    opts = opts || {};
    var minSpan = opts.minSpan || 0;
    var headroom = opts.headroom || 1.3;
    var shrinkFrames = opts.shrinkFrames == null ? 40 : opts.shrinkFrames;
    var shrinkFactor = opts.shrinkFactor || 1.6;
    var shrinkFor = opts.shrinkFor || 0;
    var dLo = vmin, dHi = vmax;
    var lo = vmin, hi = vmax, small = false, refit = false;

    var fits = held && lo >= held.lo && hi <= held.hi;
    if (fits) {
      small = (hi - lo) * shrinkFactor < (held.hi - held.lo);
      shrinkFor = small ? shrinkFor + 1 : 0;
      if (shrinkFor < shrinkFrames) { lo = held.lo; hi = held.hi; }
      else { held = null; shrinkFor = 0; }
    } else { held = null; shrinkFor = 0; }

    if (!held) {
      refit = true;
      var need = Math.max(hi - lo, minSpan) * headroom;
      var step = niceStep(need / 4);
      var c = (hi + lo) / 2;
      lo = Math.floor((c - need / 2) / step) * step;
      hi = Math.ceil((c + need / 2) / step) * step;
      if (opts.clampLo != null && lo < opts.clampLo) { hi += (opts.clampLo - lo); lo = opts.clampLo; }
      if (opts.clampHi != null && hi > opts.clampHi) {
        lo -= (hi - opts.clampHi); hi = opts.clampHi;
        if (opts.clampLo != null && lo < opts.clampLo) lo = opts.clampLo;
      }
      if (dLo < lo) lo = dLo;          // the preference never beats the data — see above
      if (dHi > hi) hi = dHi;
      held = { lo: lo, hi: hi };
    }
    return { lo: lo, hi: hi, held: held, shrinkFor: shrinkFor, refit: refit, small: small };
  }

  /* ---- THE STRIP CHART'S PIXEL BUCKETS, KEPT AS ROWS ARRIVE (lane/chartperf, 2026-12-18) ----
   * drawChart averaged every VISIBLE row into one time bucket per plot pixel on every paint, so
   * its cost grew with the row count, not the plot. MEASURED (headless SwiftShader, CPU x6, PWR2
   * hot_full_power, 60x): drawChart 10 -> 45 ms p50 as visible rows climbed 2.6k -> 8-9k, render
   * 30 -> 58 ms, warp 22.6x -> ~17.5x. The bucket grid is anchored in ABSOLUTE time (see the
   * grid note in drawChart), so a bucket every one of whose rows has arrived never changes: its
   * sum, count and extremes are folded ONCE and read back on every later paint.
   *
   * EQUIVALENCE IS BIT-FOR-BIT, not "close". The draw-time answer for each bucket is the one the
   * old per-paint loop produced: same membership (floor(t / spb) - bOrigin, clamped into
   * [0, NB-1]), same summation order (row order, from 0), same extremes. Three kinds of bucket
   * cannot come from the store and are recomputed from rows on every paint, all of them a
   * bucket's worth of rows: the LEFT EDGE (rows before t0 are excluded, so it is partial), the
   * RIGHT EDGE (rows past the grid clamp into it, and a float sum of two parts differs from one
   * running sum), and the bucket the newest row is in (still filling). A bucket at or before the
   * oldest retained row is also recomputed — rows may have been shifted off its front.
   * test/run_chart_buckets.js pins the old loop verbatim and compares field by field.
   *
   * SELF-VALIDATING, so no mutation site in app.js has to remember to call it. The store is
   * dropped when the buffer is a different ARRAY (thinning and every reset build a new one),
   * when the bucket width changes (window, zoom, rewind-pick framing), when the left edge moves
   * before the oldest folded bucket, or when the last folded ROW is no longer where it was
   * (a rewind popped into folded territory — pops come off the end, so the last folded row
   * goes first). Rows shifted off the FRONT are harmless: those buckets are recomputed raw.
   *
   * `val(row)` -> number|null; `ext(row, val)` -> [lo, hi]. Returns the bucket list drawChart
   * smooths and draws: [{ t, v, lo, hi }] for every non-empty bucket, left to right. */
  function bucketOf(t, spb) { return Math.floor(t / spb); }
  // First index whose bucket is >= g (rows are strictly increasing in t).
  function lowerG(rows, g, spb) {
    var a = 0, b = rows.length;
    while (a < b) { var m = (a + b) >> 1; if (bucketOf(rows[m].t, spb) < g) a = m + 1; else b = m; }
    return a;
  }
  // drawChart's startI: the first row at or after t0, but never past the last row.
  function windowStart(rows, t0) {
    var a = 0, b = rows.length - 1;
    while (a < b) { var m = (a + b) >> 1; if (rows[m].t < t0) a = m + 1; else b = m; }
    return a < 0 ? 0 : a;
  }
  function findRow(rows, row) {
    var a = 0, b = rows.length - 1, t = row.t;
    while (a <= b) { var m = (a + b) >> 1, x = rows[m].t; if (x < t) a = m + 1; else if (x > t) b = m - 1; else return rows[m] === row ? m : -1; }
    return -1;
  }
  function freshStore(rows, spb, fromG) {
    return { rows: rows, spb: spb, fromG: fromG, last: null, sum: [], cnt: [], lo: [], hi: [] };
  }
  function bucketMeans(store, rows, startI, NB, spb, bOrigin, val, ext, ops) {
    var n = rows.length, out = [];
    if (!n) return { means: out, store: store };
    var gLive = bucketOf(rows[n - 1].t, spb), gFirst = bucketOf(rows[0].t, spb);
    // ---- validate, then fold every row of a now-finished bucket that has not been folded ----
    var from = -1;
    if (store && store.rows === rows && store.spb === spb && store.fromG <= bOrigin + 1) {
      if (store.last) { var k = findRow(rows, store.last); if (k >= 0) from = k + 1; else store = null; }
      else from = lowerG(rows, store.fromG, spb);
    } else store = null;
    if (!store) { store = freshStore(rows, spb, bOrigin + 1); from = lowerG(rows, store.fromG, spb); }
    // Drop buckets that have scrolled off the left edge, once they are half the store.
    var dead = bOrigin + 1 - store.fromG;
    if (dead > 0 && dead * 2 > store.cnt.length) {
      store.sum.splice(0, dead); store.cnt.splice(0, dead); store.lo.splice(0, dead); store.hi.splice(0, dead);
      store.fromG += dead;
    }
    for (var j = from; j < n; j++) {
      var r = rows[j], g = bucketOf(r.t, spb);
      if (g >= gLive) break;
      store.last = r;
      if (ops) ops.n++;
      var v = val(r);
      if (v == null || !isFinite(v)) continue;
      var i = g - store.fromG;
      if (i < 0) continue;                                    // older than the store; never read from it
      while (store.cnt.length <= i) { store.sum.push(0); store.cnt.push(0); store.lo.push(Infinity); store.hi.push(-Infinity); }
      store.sum[i] += v; store.cnt[i] += 1;
      var e = ext(r, v);
      if (e[0] < store.lo[i]) store.lo[i] = e[0];
      if (e[1] > store.hi[i]) store.hi[i] = e[1];
    }
    // ---- assemble, left to right ----
    var acc = { s: 0, c: 0, lo: Infinity, hi: -Infinity };
    function raw(a, stopG) {                                 // rows a.. while bucket <= stopG
      acc.s = 0; acc.c = 0; acc.lo = Infinity; acc.hi = -Infinity;
      for (var q = a; q < n; q++) {
        var rr = rows[q];
        if (stopG != null && bucketOf(rr.t, spb) > stopG) break;
        if (ops) ops.n++;
        var vv = val(rr);
        if (vv == null || !isFinite(vv)) continue;
        acc.s += vv; acc.c += 1;
        var ee = ext(rr, vv);
        if (ee[0] < acc.lo) acc.lo = ee[0];
        if (ee[1] > acc.hi) acc.hi = ee[1];
      }
    }
    for (var bk = 0; bk < NB; bk++) {
      var gb = bOrigin + bk, s, c, lo, hi;
      if (bk === 0) { raw(startI, bOrigin); s = acc.s; c = acc.c; lo = acc.lo; hi = acc.hi; }
      else if (bk === NB - 1) { raw(lowerG(rows, gb, spb), null); s = acc.s; c = acc.c; lo = acc.lo; hi = acc.hi; }
      else if (gb > gFirst && gb < gLive) {
        var ix = gb - store.fromG;
        if (ix < 0 || ix >= store.cnt.length || !store.cnt[ix]) continue;
        s = store.sum[ix]; c = store.cnt[ix]; lo = store.lo[ix]; hi = store.hi[ix];
      } else {
        if (gb < gFirst || gb > gLive) continue;            // no row can be in it
        raw(lowerG(rows, gb, spb), gb); s = acc.s; c = acc.c; lo = acc.lo; hi = acc.hi;
      }
      if (!c) continue;
      // the bucket's OWN time, not the mean of its members — see the grid note in drawChart
      out.push({ t: (bOrigin + bk + 0.5) * spb, v: s / c, lo: lo, hi: hi });
    }
    return { means: out, store: store };
  }

  /* ---- WHAT A COLUMN HIDES (owner, 2026-12-23: "whey do they often have shaded areas around the line?") ----
   * A column's extremes are worth drawing only where they stand outside the line AND outside the channel's own noise.
   *   outside the line: past the line's own values in this column and its two neighbours, so a plain ramp hides nothing;
   *   the noise: what four columns in five stay under, over the window. It calibrates itself to the channel, the window and the speed.
   *   `floor`: the least that can be seen in the lane, for a channel with next to no noise.
   * SWING is measured, not chosen (2026-12-23, all 110 instrument channels at steady full power, 1x, 10x and 600x, windows of 1, 5 and
   * 30 minutes): the widest column of a steady channel stands 3.7 times its noise out; a turbine trip's pressure spike, a 5 s
   * relief lift and a 40 s rod insertion seen in a long window stand 6 and more. */
  var SWING = 5;
  function quantile(a, q) { if (!a.length) return 0; a.sort(function (x, y) { return x - y; }); return a[Math.min(a.length - 1, Math.floor(a.length * q))]; }
  function markSwings(means, floor) {
    var n = means.length, d = new Array(n), some = [], i;
    for (i = 0; i < n; i++) {
      var m = means[i], p = i ? means[i - 1].v : null, q = i < n - 1 ? means[i + 1].v : null;
      if (p == null) p = q == null ? m.v : 2 * m.v - q;   // at either end, the line carried on
      if (q == null) q = 2 * m.v - p;
      d[i] = Math.max(0, m.hi - Math.max(m.v, p, q), Math.min(m.v, p, q) - m.lo) || 0;
      some.push(d[i]);
    }
    var noise = quantile(some, 0.8);
    for (i = 0; i < n; i++) means[i].swing = d[i] > SWING * noise && d[i] > (floor || 0) && d[i] > 0;
    return noise;
  }
  /* ---- THE INDICATED LINE'S SMOOTHING ---- a centred average over k columns each side that leaves edges alone: a neighbour joins
   * only while it lies within EDGE noise widths of the column itself, so jitter goes and a trip, a valve or a one-column spike keeps
   * its shape. The noise width is the median step from column to column; a channel that stands still between its changes (a status, a rod
   * position) has none, and is not touched. */
  var EDGE = 6;
  function smooth(means, k) {
    var n = means.length, st = [], out = new Array(n), i;
    for (i = 1; i < n; i++) st.push(Math.abs(means[i].v - means[i - 1].v));
    var tol = EDGE * quantile(st, 0.5);
    if (!(k > 0) || !(tol > 0)) return means;
    for (i = 0; i < n; i++) {
      var m = means[i], s = m.v, c = 1;
      for (var q = 1; q <= k; q++) {
        var a = i - q >= 0 ? means[i - q].v : null, b = i + q < n ? means[i + q].v : null;
        if (a != null && Math.abs(a - m.v) > tol || b != null && Math.abs(b - m.v) > tol) break;   // both or neither: a one-sided average would lean
        if (a != null) { s += a; c++; } if (b != null) { s += b; c++; }
      }
      out[i] = { t: m.t, v: s / c, lo: m.lo, hi: m.hi };
    }
    return out;
  }

  RD.ChartMath = { markSwings: markSwings, smooth: smooth, niceStep: niceStep, holdRange: holdRange, bucketMeans: bucketMeans, windowStart: windowStart };
}(typeof globalThis !== 'undefined' ? globalThis : this));
