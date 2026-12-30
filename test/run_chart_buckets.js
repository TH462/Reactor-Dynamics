/*
 * run_chart_buckets.js — THE STRIP CHART'S KEPT BUCKETS DRAW WHAT THE PER-PAINT LOOP DREW (lane/chartperf, 2026-12-18).
 *
 *   node test/run_chart_buckets.js
 *
 * drawChart used to average every visible row into one time bucket per plot pixel on every paint, so its cost grew
 * with the row count. MEASURED (headless SwiftShader, CPU x6, PWR2 hot_full_power, 60x): drawChart 10 -> 45 ms p50 as
 * visible rows climbed 2.6k -> 8-9k; render 30 -> 58 ms; warp 22.6x -> ~17.5x. RD.ChartMath.bucketMeans keeps each
 * finished bucket's sum, count and extremes and reads them back.
 *
 * A REFACTOR'S ONLY CLAIM IS "NOTHING CHANGED". The ORIGINAL loop (window-start scan from row 0 + the per-paint
 * bucket loop, ui/app.js drawChart before lane/chartperf) is PINNED HERE VERBATIM and replayed against the kept form
 * paint by paint on buffers built by a copy of the app's own push / retention-shift / thinning / rewind-pop code.
 * Every bucket's t, v, lo and hi must be Object.is-equal — bit for bit, not within a tolerance — across: the 1x and
 * 60x cadences (fine rows with lo/hi extremes, broadcast rows without), NaN gaps, both sides, a window change, the
 * rewind-pick framing (t0 before the buffer, a new bucket width every paint), a rewind pop then new rows, a series
 * switched on mid-run, a reset, thinning over the row budget, and a window wider than retention (rows shifted off
 * the front of a visible bucket).
 *
 * COST: paint work (row visits + bucket visits) at ~2k vs ~9k visible rows must be within 1.3x. The pinned loop's
 * ratio is printed beside it.
 *
 * INJECTIONS ARE RUN HERE, every time: each mutation below is applied to the chart_math.js source, the module is
 * re-evaluated in a fresh context, and the named check must go red. A mutation that stays green fails the runner.
 *
 * LAYER: static/pure — chart_math.js has no DOM. What this does NOT cover: the SVG drawChart builds from the bucket
 * list (unchanged code downstream of it) — the in-browser A/B is in the lane/chartperf commit message.
 */
'use strict';
var fs = require('fs'), path = require('path'), vm = require('vm');
var SRC = fs.readFileSync(path.join(__dirname, '..', 'ui', 'chart_math.js'), 'utf8');
function load(src) { var ctx = { console: console }; ctx.globalThis = ctx; vm.runInNewContext(src, ctx); return ctx.RD.ChartMath; }

// ---- the ORIGINAL per-paint loop, verbatim from ui/app.js drawChart (develop 4d4ff520), minus smoothing ----
function oldMeans(chartBuf, t0, NB, secPerBucket, bOrigin, seriesVal, seriesExt, ser, side, ops) {
  var startI = 0;
  while (startI < chartBuf.length - 1 && chartBuf[startI].t < t0) startI++;
  var sum = {}, cnt = {}, blo = {}, bhi = {};   // sparse per-bucket accumulators
  for (var j = startI; j < chartBuf.length; j++) {
    if (ops) ops.n++;
    var val = seriesVal(ser, chartBuf[j], side);
    if (val == null || !isFinite(val)) continue;
    var bk = Math.floor(chartBuf[j].t / secPerBucket) - bOrigin;
    if (bk < 0) bk = 0; else if (bk >= NB) bk = NB - 1;
    if (cnt[bk] === undefined) { sum[bk] = 0; cnt[bk] = 0; blo[bk] = Infinity; bhi[bk] = -Infinity; }
    sum[bk] += val; cnt[bk] += 1;
    var ex = seriesExt(ser, chartBuf[j], val, side);
    if (ex[0] < blo[bk]) blo[bk] = ex[0];
    if (ex[1] > bhi[bk]) bhi[bk] = ex[1];
  }
  var means = [];
  for (var bk2 = 0; bk2 < NB; bk2++) {
    if (ops) ops.n++;
    if (cnt[bk2] === undefined) continue;
    means.push({ t: (bOrigin + bk2 + 0.5) * secPerBucket, v: sum[bk2] / cnt[bk2],
                 lo: blo[bk2], hi: bhi[bk2] });
  }
  return { means: means, startI: startI };
}
// seriesVal / seriesExt, verbatim in effect (a series is its column here)
function seriesVal(ser, sample, side) {
  var src = (side === 'phys') ? sample.tv : sample.v;
  var v = src ? src[ser] : null;
  return (v == null || !isFinite(v)) ? null : v;
}
function seriesExt(ser, sample, val, side) {
  var t = side === 'phys';
  var l = t ? sample.tlo : sample.lo, h = t ? sample.thi : sample.hi;
  var a = l ? l[ser] : null, b = h ? h[ser] : null;
  return [(a == null || !isFinite(a)) ? val : a, (b == null || !isFinite(b)) ? val : b];
}

// ---- a buffer driven by a copy of the app's record path (push, retention shift, thinning, rewind pop) ----
var COLS = 4, SAMPLE = 0.2;
var chartThin = (function () { var a = require('fs').readFileSync(require('path').join(__dirname, '..', 'ui', 'app.js'), 'utf8'), i = a.indexOf('\n  function chartThin('); return new Function(a.slice(i, a.indexOf('\n  }\n', i) + 5) + ' return chartThin;')(); })();
function mkRng(seed) { var s = seed >>> 0; return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
function Plant(seed) {
  var rnd = mkRng(seed), p = { buf: [], sim: 0, rec: 1800, budget: 9000 };
  function reading(t) {
    var v = new Float64Array(COLS), tv = new Float64Array(COLS); v.fill(NaN); tv.fill(NaN);
    v[0] = 550 + 3 * Math.sin(t / 37) + (rnd() - 0.5) * 0.4; tv[0] = 550 + 3 * Math.sin(t / 37);
    if (Math.floor(t / 23) % 5 !== 2) v[1] = 15.5 + (rnd() - 0.5) * 0.05;          // a gap every fifth 23 s
    tv[2] = Math.floor(t / 11) % 2 ? 100 : 98.25 + rnd();                            // a truth-only, stepping
    v[3] = rnd() < 0.02 ? -0 : (rnd() < 0.5 ? 0 : rnd());                            // signed zeros and ties
    return { v: v, tv: tv };
  }
  p.broadcast = function (simPer, nFine) {
    var t1 = p.sim + simPer, fine = [];
    for (var k = 1; k <= nFine; k++) {
      var tt = p.sim + simPer * k / (nFine + 1), r = reading(tt);
      var lo = new Float64Array(COLS), hi = new Float64Array(COLS), tlo = new Float64Array(COLS), thi = new Float64Array(COLS);
      for (var c = 0; c < COLS; c++) { var w = rnd() * 0.6; lo[c] = r.v[c] - w; hi[c] = r.v[c] + w * 0.5; tlo[c] = r.tv[c] - w / 3; thi[c] = r.tv[c] + w; }
      fine.push({ t: tt, v: r.v, tv: r.tv, lo: lo, hi: hi, tlo: tlo, thi: thi });
    }
    p.sim = t1;
    var chartBuf = p.buf;
    // verbatim in effect from ui/app.js's record path
    var gridT = Math.floor(p.sim / SAMPLE) * SAMPLE;
    var lastT = chartBuf.length ? chartBuf[chartBuf.length - 1].t : null;
    if (lastT != null && gridT - lastT < SAMPLE - 1e-9) return false;
    for (var fi = 0; fi < fine.length; fi++) {
      var fg = Math.floor(fine[fi].t / SAMPLE) * SAMPLE;
      var fLast = chartBuf.length ? chartBuf[chartBuf.length - 1].t : null;
      if (fLast != null && fg - fLast < SAMPLE - 1e-9) continue;
      if (fg >= gridT) continue;
      var fr = fine[fi];
      chartBuf.push({ t: fg, at: fr.t, v: fr.v, tv: fr.tv, lo: fr.lo, hi: fr.hi, tlo: fr.tlo, thi: fr.thi });
    }
    var one = reading(p.sim);
    chartBuf.push({ t: gridT, at: p.sim, v: one.v, tv: one.tv });
    var cutoff = gridT - p.rec;
    while (chartBuf.length > 2 && chartBuf[0].t < cutoff) chartBuf.shift();
    if (chartBuf.length > p.budget) chartBuf = chartThin(chartBuf);   // the app's own, cut out of ui/app.js (2026-12-28, #529)
    p.buf = chartBuf;
    return true;
  };
  p.rewindTo = function (t) {   // dropChartFuture, verbatim in effect
    while (p.buf.length && p.buf[p.buf.length - 1].at > t + 1e-9) p.buf.pop();
    p.sim = t;
  };
  return p;
}

// One paint: every active (column, side) through both forms; returns mismatches and the work each did.
var NB = 344;
function paint(CM, P, stores, active, win, pickT0, opsNew, opsOld) {
  var buf = P.buf; if (buf.length < 2) return 0;
  var t1 = buf[buf.length - 1].t, t0 = pickT0 != null ? pickT0 : t1 - win;
  if (t1 - t0 < 1e-6) t0 = t1 - 1;
  var span = t1 - t0, spb = span / NB, bOrigin = Math.floor(t0 / spb), bad = 0;
  var startI = CM.windowStart(buf, t0);
  active.forEach(function (a) {
    var key = a.col + '|' + a.side;
    var o = oldMeans(buf, t0, NB, spb, bOrigin, seriesVal, seriesExt, a.col, a.side, opsOld);
    if (o.startI !== startI) { bad++; return; }
    var r = CM.bucketMeans(stores[key], buf, startI, NB, spb, bOrigin,
      function (row) { return seriesVal(a.col, row, a.side); },
      function (row, val) { return seriesExt(a.col, row, val, a.side); }, opsNew);
    stores[key] = r.store;
    if (opsNew) opsNew.n += NB;   // the assembly loop visits every bucket
    var n = r.means, m = o.means;
    if (n.length !== m.length) { bad++; return; }
    for (var i = 0; i < n.length; i++)
      if (!Object.is(n[i].t, m[i].t) || !Object.is(n[i].v, m[i].v) || !Object.is(n[i].lo, m[i].lo) || !Object.is(n[i].hi, m[i].hi)) { bad++; return; }
  });
  return bad;
}

// ---- the cases ----
function scenarios(CM, only) {
  var res = {};
  function run(name, seed, fn) { if (only && name.indexOf(only) !== 0) return; var P = Plant(seed), st = { stores: {}, bad: 0, paints: 0, maxLen: 0 }; fn(P, st); res[name] = st; }
  function track(st) { for (var k in st.stores) if (st.stores[k] && st.stores[k].cnt.length > st.maxLen) st.maxLen = st.stores[k].cnt.length; }
  var A = [{ col: 0, side: 'ind' }, { col: 0, side: 'phys' }, { col: 1, side: 'ind' }, { col: 3, side: 'ind' }];
  function go(P, st, act, win, n, simPer, nFine, pick) {
    for (var i = 0; i < n; i++) {
      P.broadcast(simPer, nFine);
      st.bad += paint(CM, P, st.stores, act, win, pick ? pick(P) : null); st.paints++; track(st);
    }
  }
  run('1x cadence, 300 s window, NaN gaps, both sides', 1, function (P, st) { go(P, st, A, 300, 7000, 0.1, 1); });
  run('60x cadence, fine rows with extremes, thinning over a 2,000-row budget', 2, function (P, st) {
    P.rec = 43200; P.budget = 2000; go(P, st, A, 900, 600, 6, 29);
  });
  run('window change 300 -> 900 -> 60 s mid-run', 3, function (P, st) {
    go(P, st, A, 300, 800, 0.5, 2); go(P, st, A, 900, 800, 0.5, 2); go(P, st, A, 60, 400, 0.5, 2);
  });
  run('rewind-pick framing: t0 before the buffer, new bucket width every paint', 4, function (P, st) {
    go(P, st, A, 300, 600, 0.5, 2, function (Pp) { return Pp.buf[0].t - 40; });
  });
  run('rewind pop into folded buckets, then new rows', 5, function (P, st) {
    go(P, st, A, 300, 1500, 0.5, 2); P.rewindTo(P.sim - 120); go(P, st, A, 300, 600, 0.5, 2);
    P.rewindTo(P.sim - 0.7); go(P, st, A, 300, 300, 0.5, 2);
  });
  run('series switched on mid-run (truth-only column)', 6, function (P, st) {
    go(P, st, A, 300, 800, 0.5, 2); go(P, st, A.concat([{ col: 2, side: 'phys' }]), 300, 800, 0.5, 2);
  });
  run('reset to an empty buffer, then refill', 7, function (P, st) {
    go(P, st, A, 300, 800, 0.5, 2); P.buf = []; go(P, st, A, 300, 800, 0.5, 2);
  });
  /* The left edge moving BACK while the store's last folded row survives: right after a prune
   * (fromG = bOrigin + 1), pop every row of the newest bucket — t1 falls back one bucket, so does
   * bOrigin, and the bucket now at bk = 1 is older than the store holds. The `fromG <= bOrigin + 1`
   * guard must rebuild; without it that bucket would draw empty. */
  run('left edge moves back after a prune, last folded row survives', 10, function (P, st) {
    st.events = 0;
    for (var i = 0; i < 4000; i++) {
      P.broadcast(0.5, 2); st.bad += paint(CM, P, st.stores, A, 300, null); st.paints++; track(st);
      var buf = P.buf, t1 = buf[buf.length - 1].t, t0 = t1 - 300, spb = 300 / NB, bO = Math.floor(t0 / spb), sto = st.stores['0|ind'];
      if (i < 1200 || i - (st.lastEv || 0) < 40 || !sto || sto.fromG !== bO + 1 || !sto.last) continue;   // warm (buffer > window), and spaced out
      var gL = Math.floor(t1 / spb), k = buf.length - 1;
      while (k > 0 && Math.floor(buf[k].t / spb) >= gL) k--;
      if (buf[k] !== sto.last || Math.floor((buf[k].t - 300) / spb) >= bO) continue;   // must move the left edge back
      P.rewindTo(buf[k].at); st.bad += paint(CM, P, st.stores, A, 300, null); st.paints++; st.events++; st.lastEv = i;
    }
    if (!st.events) st.bad++;   // the case never arose: the check would be hollow
  });
  run('window wider than retention: rows shifted off a visible bucket', 8, function (P, st) {
    P.rec = 300; go(P, st, A, 600, 2500, 0.5, 2);
  });
  return res;
}
// Paint work at ~2k vs ~9k visible rows, 1x cadence, steady state (stores warm, between thinnings).
function cost(CM) {
  function at(win) {
    var P = Plant(9); P.rec = 1e9; P.budget = 1e9; var st = {}, A = [{ col: 0, side: 'ind' }];
    for (var i = 0; i < Math.round(win / 0.1) + 40; i++) { P.broadcast(0.1, 1); paint(CM, P, st, A, win, null); }
    var on = { n: 0 }, oo = { n: 0 }, rows = 0;
    for (var k = 0; k < 200; k++) { P.broadcast(0.1, 1); paint(CM, P, st, A, win, null, on, oo); }
    rows = P.buf.length;
    return { newOps: on.n / 200, oldOps: oo.n / 200, rows: rows };
  }
  var a = at(400), b = at(1800);   // 0.2 s rows: 2,000 and 9,000 visible
  return { a: a, b: b, ratio: b.newOps / a.newOps, oldRatio: b.oldOps / a.oldOps };
}

function checks(CM, only) {
  var out = [], sc = scenarios(CM, only && only.indexOf('identical: ') === 0 ? only.slice(11) : (only ? '\u0000' : null));
  Object.keys(sc).forEach(function (k) { out.push({ name: 'identical: ' + k, ok: sc[k].bad === 0 && sc[k].paints > 0, note: sc[k].bad + ' mismatched series-paints of ' + sc[k].paints + ' paints' + (sc[k].events != null ? ', ' + sc[k].events + ' edge-back events' : '') }); });
  if (!only || only.indexOf('store size') === 0) {
    var mx = 0, sc2 = only ? scenarios(CM, '1x cadence') : sc; Object.keys(sc2).forEach(function (k) { if (sc2[k].maxLen > mx) mx = sc2[k].maxLen; });
    out.push({ name: 'store size: at most 2 x plot width buckets per series', ok: mx > 0 && mx <= 2 * NB, note: 'largest ' + mx + ', bound ' + (2 * NB) });
  }
  if (only && only.indexOf('cost:') !== 0) return out;
  var c = cost(CM);
  out.push({ name: 'cost: paint work at 9k vs 2k visible rows within 1.3x', ok: c.ratio <= 1.3,
    note: 'kept ' + c.a.newOps.toFixed(0) + ' -> ' + c.b.newOps.toFixed(0) + ' ops (x' + c.ratio.toFixed(2) + '); per-paint loop ' +
          c.a.oldOps.toFixed(0) + ' -> ' + c.b.oldOps.toFixed(0) + ' (x' + c.oldRatio.toFixed(2) + '); rows ' + c.a.rows + ' / ' + c.b.rows });
  return out;
}

/* ---- THE STORE'S PREMISES, CHECKED IN THE SOURCE (critic round 1, M1) ----
 * bucketMeans assumes ui/app.js changes chartBuf ONLY by: pushing new rows at the end (strictly later t), popping
 * off the end (a rewind), shifting off the front (retention), and building a NEW array (thinning, every reset);
 * never a write into a stored row. Every write site in app.js is collected and must match this allowlist exactly.
 * Row-method writes (.set, .fill, ...), nested brackets and Object.assign are caught by a second pattern (critic round 2). Blind spot: a write through an alias (`var r = chartBuf[k]; r.v[0] = …`) — none today; grep before adding one. */
var APP = fs.readFileSync(path.join(__dirname, '..', 'ui', 'app.js'), 'utf8');
var ALLOW = { 'var chartBuf = []': 1, 'chartBuf.pop(': 1, 'chartBuf.push({ t: fg,': 1, 'chartBuf.push({ t: gridT,': 1,
              'chartBuf.shift(': 1, 'chartBuf = chartThin': 1, 'chartBuf = []': 3 };
function writeSites(src) {
  var re = /(var\s+)?chartBuf(\s*=(?!=)\s*[\w\[\]]+|\.(push|pop|shift|unshift|splice|sort|reverse|fill|copyWithin)\s*\((\{\s*t:\s*\w+,)?|(\[[^\]]*\])+(\.\w+|\[[^\]]*\])*\s*(=(?!=)|[-+*\/|&]=|\+\+|--)|\.length\s*=(?!=))/g, m, got = {};
  while ((m = re.exec(src))) { var k = m[0].replace(/\s+/g, ' ').replace(/\(\{ t: (\w+),$/, '({ t: $1,'); got[k] = (got[k] || 0) + 1; }
  /* critic round 2 LOW-1: in-place writes made through a METHOD on a stored row (or its arrays), nested brackets, and
   * Object.assign onto chartBuf or a row. None is allowed, so any hit is reported as an unexpected site. */
  var re2 = /chartBuf\[(?:[^\[\]]|\[[^\]]*\])*\](?:\.\w+|\[(?:[^\[\]]|\[[^\]]*\])*\])*\.(set|fill|copyWithin|sort|reverse|splice|push|pop|shift|unshift)\s*\(|chartBuf\[[^\]]*\[[^\]]*\][^\]]*\]\s*(?:\.\w+|\[[^\]]*\])*\s*(?:=(?!=)|[-+*\/|&]=|\+\+|--)|Object\.assign\(\s*chartBuf/g;
  while ((m = re2.exec(src))) { var k2 = 'ROW-METHOD ' + m[0].replace(/\s+/g, ' '); got[k2] = (got[k2] || 0) + 1; }
  return got;
}
function siteCheck(src) {
  var got = writeSites(src), extra = [], missing = [];
  Object.keys(got).forEach(function (k) { if (ALLOW[k] !== got[k]) extra.push(k + ' x' + got[k]); });
  Object.keys(ALLOW).forEach(function (k) { if (!got[k]) missing.push(k); });
  return { ok: !extra.length && !missing.length, note: extra.length || missing.length ? 'unexpected: ' + extra.join('; ') + (missing.length ? ' | missing: ' + missing.join('; ') : '') : Object.keys(got).length + ' write patterns, all allowed' };
}
var pass = 0, fail = 0;
function ck(name, ok, note) { ok ? pass++ : fail++; console.log((ok ? '  PASS  ' : '  FAIL  ') + name + (note ? '   (' + note + ')' : '')); }
var base = checks(load(SRC));
base.forEach(function (c) { ck(c.name, c.ok, c.note); });
var sc0 = siteCheck(APP); ck('app.js writes chartBuf only at the allowed sites', sc0.ok, sc0.note);
[['a write into a stored row', 'chartBuf[chartBuf.length - 1].v[0] = 0;'], ['an in-place sort', 'chartBuf.sort(function (a, b) { return a.t - b.t; });'],
 ['a splice into the middle', 'chartBuf.splice(3, 1);'], ['a second place that thins', 'chartBuf = chartThin(chartBuf);'],
 ['a typed-array .set into a stored row', 'chartBuf[chartBuf.length - 1].v.set(x);'], ['a .fill on a stored row', 'chartBuf[0].v.fill(NaN);'],
 ['Object.assign onto a stored row', 'Object.assign(chartBuf[k], o);'], ['a nested-bracket row write', 'chartBuf[a[i]].v[0] = 1;']].forEach(function (inj) {
  var planted = APP.replace('function drawChart() {', 'function drawChart() { ' + inj[1]);
  ck('injection red: ' + inj[0] + ' in app.js', planted !== APP && !siteCheck(planted).ok, 'watches "app.js writes chartBuf"');
});

// ---- injections: each must turn its named check red ----
var MUT = [
  ['left-edge bucket read from the store', "if (bk === 0) { raw(startI, bOrigin);", "if (false) { raw(startI, bOrigin);", 'identical: 1x cadence'],
  ['right-edge bucket read from the store', "else if (bk === NB - 1) {", "else if (false) {", 'identical: 1x cadence'],
  ['oldest retained bucket read from the store', "else if (gb > gFirst && gb < gLive) {", "else if (gb >= gFirst && gb < gLive) {", 'identical: window wider than retention'],
  ['no row-identity check after a rewind pop', "if (k >= 0) from = k + 1; else store = null;", "from = k >= 0 ? k + 1 : lowerG(rows, store.fromG, spb);", 'identical: rewind pop'],
  ['no array-identity check (thinning, reset)', "store && store.rows === rows && store.spb", "store && store.spb", 'identical: 60x cadence'],
  ['no bucket-width check (window change, pick framing)', "store.rows === rows && store.spb === spb &&", "store.rows === rows &&", 'identical: window change'],
  ['no left-edge guard (edge moved back after a prune)', "store.spb === spb && store.fromG <= bOrigin + 1)", "store.spb === spb)", 'identical: left edge moves back'],
  ['no pruning of scrolled-off buckets', "if (dead > 0 && dead * 2 > store.cnt.length) {", "if (false) {", 'store size'],
  ['store rebuilt every paint (the old cost)', "var from = -1;", "var from = -1; store = null;", 'cost:'],
];
MUT.forEach(function (m) {
  var src = SRC.replace(m[1], m[2]);
  if (src === SRC) { ck('injection anchor present: ' + m[0], false, 'anchor not found'); return; }
  var red;
  try { red = checks(load(src), m[3]).filter(function (c) { return c.name.indexOf(m[3]) === 0 && !c.ok; }).length > 0; }
  catch (e) { red = true; }
  ck('injection red: ' + m[0], red, 'watches "' + m[3] + '"');
});
console.log(pass + ' passed / ' + fail + ' failed');
process.exit(fail ? 1 : 0);
