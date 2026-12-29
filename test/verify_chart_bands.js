/* verify_chart_bands.js — the strip chart on the full PWR, three owner reports in one bundle (2026-12-17, build 7c932b7,
 * hot_full_power, a load cut 100 -> 80 MWe and back, Windows Chrome with software GL at 4.6 paints/s):
 *   "1. in the strip charts, some of the y axis bands are too wide to see the subtle changes for things like dropping load
 *    from 100 to 80%. for example reactivity and tavg. Power % in some instances too.
 *    2. Add load setting to the strip chart options
 *    3. I'm still getting flashing of some indications. This time is was the strip chart numbers and words."
 *
 * 1 BAND FIT. A 100 -> 80 MWe cut on the default 300 s window, one plant-second per animation frame and five chart draws
 *   per plant-second (the owner's ~4.6 paints/s at 1x). 120 plant-s after the cut every lane's excursion must fill
 *   >= 40 % of its held band. MEASURED before the fix: reactivity 18.7 pcm in a 200 pcm band (9 %), Tavg 3.6 °F (2.0 °C)
 *   in 18 °F (10 °C) (20 %); after: 47 % and 67 %. Power 75 % and Output 50 % both before and after.
 * 2 LOAD SETTING. `load_sp` is offered, reads `control_state.load_cmd_mwe` (the dial), and on a raise 80 -> 100 MWe it
 *   reads the new setting at once while the reference (`load_tgt`, ramped at 5 %/min) is still on its way — the check
 *   that it is the dial and not a recomputed or ramped value. It goes in the CSV export with the other traces.
 * 3 NO LABEL FLICKER. Paint lock forced, CPU x8, 6 s: the lane-name and range nodes must survive every chart paint (the
 *   layer used to be rebuilt by innerHTML each paint: MEASURED 80 of 80 paints replaced every label while their text
 *   changed on 0), and a range label may change only when its band does.
 * INJECTIONS (each run and seen red 2026-12-17, lane/chart): reactivity's `minSpan: 10` removed -> "reactivity fills"
 *   red (9 %); load_sp's ctl reading `load_target_mwe` -> "reads the dial at once" red; drawLanes rebuilding the
 *   layer by innerHTML every paint (the pre-fix form) -> "lane labels survive every paint" red.
 * 4 THE INDICATION BY DEFAULT (owner, 2026-12-23: "If the plant has indications for it we should default the stirp chart to show them.") AND NO
 *   SHADING ROUND A STEADY LINE ("whey do they often have shaded areas around the line?"). On the old code (00b6dda9) all four are
 *   red, the steady and trip checks partly because it lacks the `chartMeans` hook they read. INJECTIONS on the new code: see below.
 * 5 NOISE IS KNOWN, NOT GUESSED (critic, 2026-12-23): the noise width comes from the instrument (PWRInstruments.noiseOf). Taken from the window, a
 *   repeating swing was noise. The relief-valve-cycling check is red on 9defc69f. INJECTIONS, run 2026-12-23: SWING 6 -> 1 -> both steady checks
 *   red; SWING 6 -> 500 -> the trip check red; tavg_tref_dev's DERIVED_NOISE 0.17 -> 0.05 -> the width check red.
 * Run: node test/verify_chart_bands.js */
'use strict';
var path = require('path');
var URL = 'file://' + path.join(__dirname, '..', 'ui', 'shell.html').replace(/\\/g, '/') + '?engine=pwr2&dev=1&mmode=free';
var pass = 0, fail = 0;
function ck(name, ok, note) { ok ? pass++ : fail++; console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (note != null ? '   (' + note + ')' : '')); }
(async function () {
  var b = await require('playwright').chromium.launch({ headless: true });
  var p = await b.newPage({ viewport: { width: 1440, height: 900 } }), errs = [];
  p.on('pageerror', function (e) { errs.push(e.message); });
  await p.goto(URL); await p.waitForSelector('#mainMenuBtn'); await p.waitForTimeout(1500);
  await p.evaluate(function () { RD.__dev.switchEngine('pwr2', 'hot_full_power'); });
  await p.keyboard.press('Escape'); await p.waitForTimeout(800);
  var IDS = ['power', 'rho', 'tavg', 'mwe', 'load_sp', 'load_tgt'];
  await p.evaluate(function (ids) { var d = RD.__dev, s = d.service(); s.stop(); s.attentionStops = false;
    d.chart().series.forEach(function (k) { d.setSeries(k, false); }); ids.forEach(function (k) { d.setSeries(k, true); }); }, IDS);
  async function sec(n) { for (var i = 0; i < n; i++) await p.evaluate(function () { return new Promise(function (res) { var d = RD.__dev;
    d.service().advanceCycles(10); requestAnimationFrame(function () { for (var j = 1; j < 5; j++) d.drawChart(); res(); }); }); }); }
  await sec(60);
  await p.evaluate(function () { RD.__dev.cmd({ action: 'set_load_rate', mwe_per_min: 200 }); RD.__dev.cmd({ action: 'set_load_target', mwe: 80 }); });   /* #959: the cut walks at RATE; 200 %/min keeps this a cut, not a 4-minute ramp */
  await sec(120);
  // ---- 1 band fit
  var bands = await p.evaluate(function () { return { b: RD.__dev.chartBands(), win: RD.__dev.chart().window }; });
  var F = 1.8;
  [['power', 'Power', 1, '%'], ['rho', 'reactivity', 1, ' pcm'], ['tavg', 'Tavg', F, ' °F'], ['mwe', 'Output (with the load setting and target on its scale)', 1, ' MWe']].forEach(function (c) {
    var x = bands.b[c[0]]; if (!x) { ck(c[1] + ' fills >= 40 % of its band', false, 'no band'); return; }
    var exc = x.vmax - x.vmin, band = x.hi - x.lo, f = exc / band;
    ck(c[1] + ' fills >= 40 % of its band 120 s after a 100 -> 80 MWe cut (' + bands.win + ' s window)', f >= 0.4,
       (exc * c[2]).toFixed(1) + c[3] + ' in ' + (band * c[2]).toFixed(1) + c[3] + ' = ' + (100 * f).toFixed(0) + ' %');
  });
  // ---- 2 the load setting
  var ls = await p.evaluate(function () {
    var row = document.querySelector('#chartFloats .lane-chrome[data-ser="load_sp"]'), num = document.querySelector('#chartFloats .lane-num[data-ser="load_sp"]');
    var v = row ? row.nextElementSibling.querySelector('.lv-n').textContent : num ? num.querySelector('.lv-n').textContent : null;
    return { lane: !!(row || num), trace: !!row, val: v, cmd: RD.__dev.service().assembleSnapshot().control_state.load_cmd_mwe };
  });
  ck('the Load Setting is a chart option and is drawn (a trace lane, or a numeric row when the stack is full)', ls.lane, JSON.stringify(ls));
  ck('its lane reads control_state.load_cmd_mwe (80 MWe after the cut)', ls.val === Math.round(ls.cmd) + ' MWe' && Math.round(ls.cmd) === 80, ls.val + ' vs ' + ls.cmd);
  await p.evaluate(function () { RD.__dev.cmd({ action: 'set_load_rate', mwe_per_min: 5 }); RD.__dev.cmd({ action: 'set_load_target', mwe: 100 }); });   /* #959: back to the default RATE so the reference lags the dial */
  await sec(10);
  var up = await p.evaluate(function () {
    function lane(id) { var r = document.querySelector('#chartFloats .lane-chrome[data-ser="' + id + '"]'), n = document.querySelector('#chartFloats .lane-num[data-ser="' + id + '"]');
      return r ? r.nextElementSibling.querySelector('.lv-n').textContent : n ? n.querySelector('.lv-n').textContent : null; }
    var c = RD.__dev.service().assembleSnapshot().control_state;
    var csv = RD.__dev.buildCsv().split('\n'), head = csv[0].split(','), last = csv[csv.length - 1].split(',');
    var i = head.indexOf('load_sp (MWe)'), j = head.indexOf('load_tgt (MWe)');
    return { sp: lane('load_sp'), tgt: lane('load_tgt'), cmd: c.load_cmd_mwe, ref: c.load_target_mwe, csvSp: i < 0 ? null : +last[i], csvTgt: j < 0 ? null : +last[j] };
  });
  // A full stack can drop load_sp to a numeric row; with room it must be a trace lane, on Output's scale.
  await p.evaluate(function () {
    RD.__dev.chart().series.forEach(function (k) { RD.__dev.setSeries(k, false); });
    ['mwe', 'load_sp', 'load_tgt'].forEach(function (k) { RD.__dev.setSeries(k, true); });
  });
  await sec(2);
  var tr = await p.evaluate(function () {
    var row = document.querySelector('#chartFloats .lane-chrome[data-ser="load_sp"]');
    return { trace: !!row, lanes: [].map.call(document.querySelectorAll('#chartFloats .lane-chrome'), function (c) { return c.getAttribute('data-ser'); }),
             val: row ? row.nextElementSibling.querySelector('.lv-n').textContent : null, cmd: RD.__dev.service().assembleSnapshot().control_state.load_cmd_mwe };
  });
  ck('with room on the stack, load_sp is drawn as a trace lane reading the dial', tr.trace && tr.val === Math.round(tr.cmd) + ' MWe', JSON.stringify(tr));
  await p.evaluate(function (ids) { RD.__dev.chart().series.forEach(function (k) { RD.__dev.setSeries(k, false); }); ids.forEach(function (k) { RD.__dev.setSeries(k, true); }); }, IDS);
  ck('10 s into a raise to 100 MWe it reads the dial at once while the ramped reference lags', up.sp === '100 MWe' && up.ref < 99, JSON.stringify(up));
  ck('the CSV export carries load_sp, equal to the dial', up.csvSp != null && Math.abs(up.csvSp - up.cmd) < 1e-3, 'load_sp ' + up.csvSp + ', dial ' + up.cmd);
  /* ---- 2b THE NAME STANDS ON ITS VALUE (owner, 2026-12-23: "the strip chart labels should be to the right of the chart"), the range stays
   * left, and the four longest names fit their lanes at 1366 x 768. INJECTIONS: the name back in `.lane-chrome` -> red; the wrap off -> red. */
  await p.setViewportSize({ width: 1366, height: 768 });
  await p.evaluate(function () { RD.__dev.chart().series.forEach(function (k) { RD.__dev.setSeries(k, false); });
    ['adv_valve', 'ir_amps', 'pzr_dev', 'accum_vol'].forEach(function (k) { RD.__dev.setSeries(k, true); }); });
  await sec(2); await p.waitForTimeout(400);
  var nm = await p.evaluate(function () {
    var cv = document.getElementById('chartCanvas').getBoundingClientRect(), edge = cv.left + 0.86 * cv.width;
    var L = [].map.call(document.querySelectorAll('#chartFloats .lane-value'), function (v) {
      var n = v.querySelector('.lane-name'), a = n && n.getBoundingClientRect(), b = v.querySelector('.lv-n').getBoundingClientRect(), r = v.previousElementSibling.querySelector('.lane-rng').getBoundingClientRect(), vb = v.getBoundingClientRect();
      return { t: n && n.textContent, right: !!n && a.left >= edge - 1, above: !!n && a.bottom <= b.top + 2 && b.top - a.bottom < 8, whole: !!n && n.scrollWidth <= n.clientWidth + 1 && n.scrollHeight <= n.clientHeight + 1 && a.right <= cv.right + 1,
               rng: r.left < cv.left + 0.1 * cv.width, top: vb.top, bot: vb.bottom }; });
    var clear = L.every(function (x, i) { return i === 0 ? x.top >= cv.top - 3 : x.top >= L[i - 1].bot; });
    return { L: L, clear: clear };
  });
  ck('each lane name stands on its own value at the right, the range at the left', nm.L.length >= 3 && nm.L.every(function (x) { return x.right && x.above && x.rng; }), JSON.stringify(nm.L));
  ck('at 1366 x 768 the longest names are whole and no lane touches the next', nm.L.every(function (x) { return x.whole; }) && nm.clear, JSON.stringify(nm.L.map(function (x) { return x.t + (x.whole ? '' : ' CUT') + ' ' + Math.round(x.top) + '-' + Math.round(x.bot); })));
  /* ---- 2b2 THE SAME IN A WIDE FONT (GitHub's Linux fonts, rc30 run 51362041077: "Atmospheric Dump (ADV)" cut). A second page, wide from its first
   * paint, with the six names that were cut in it at 1366 x 768. INJECTION: the fitLaneNames call out of drawLanes -> red. */
  var wide = require('./wide_font.js'), q = await b.newPage({ viewport: { width: 1366, height: 768 } });
  q.on('pageerror', function (e) { errs.push(e.message); });
  await wide.add(q); await q.goto(URL); await q.waitForSelector('#mainMenuBtn'); await q.waitForTimeout(1500); await q.keyboard.press('Escape');
  var fw = await wide.width(q), cut = [], seen = 0;
  for (var ids of [['adv_valve', 'ir_amps', 'pzr_dev', 'accum_vol'], ['relief_act', 'ctmt_recomb', 'sg_wide', 'demand']]) {
    var got = await q.evaluate(function (ids) { var d = RD.__dev; d.chart().series.forEach(function (k) { d.setSeries(k, false); }); ids.forEach(function (k) { d.setSeries(k, true); }); d.drawChart();
      return new Promise(function (r) { requestAnimationFrame(function () { requestAnimationFrame(function () { r([].map.call(document.querySelectorAll('#chartFloats .lane-value'), function (v) { var n = v.querySelector('.lane-name'), a = n.getBoundingClientRect(), b = v.querySelector('.lv-n').getBoundingClientRect();
        return { t: n.textContent, ok: n.scrollHeight <= n.clientHeight + 1 && n.scrollWidth <= n.clientWidth + 1 && a.bottom <= b.top + 2, px: getComputedStyle(n).fontSize }; })); }); }); }); }, ids);
    seen += got.length; got.forEach(function (x) { if (!x.ok) cut.push(x.t + ' at ' + x.px); });
  }
  await q.close();
  ck('the longest names are whole at 1366 x 768 in a wide font too', fw > 460 && seen === 8 && !cut.length, seen + ' names, sample text ' + fw.toFixed(0) + ' px (407 in the Mac\'s font); cut: ' + (cut.join(', ') || 'none'));
  /* ---- 2c narrow windows and two readings (critic, 2026-12-23): the longest numbers end inside the chart at 1024 and 390, and a channel
   * showing the instrument AND physics fits its lane at 1366. INJECTIONS: `width: 13.6%` back on .lane-value -> 1024 and 390 red;
   * the .paired rules off -> the lane row red. */
  async function lanes(ids, w, h, side) {
    await p.setViewportSize({ width: w, height: h });
    await p.evaluate(function (a) { RD.__dev.chart().series.forEach(function (k) { RD.__dev.setSeries(k, false); }); a[0].forEach(function (k) { RD.__dev.setSeries(k, true, a[1]); }); }, [ids, side]);
    await sec(2); await p.waitForTimeout(400);
    return p.evaluate(function () { var cv = document.getElementById('chartCanvas').getBoundingClientRect();
      var L = [].map.call(document.querySelectorAll('#chartFloats .lane-value'), function (v) { var n = v.querySelector('.lv-n').getBoundingClientRect(), b = v.getBoundingClientRect();
        return { t: v.querySelector('.lv-n').textContent, over: Math.round(n.right - cv.right), top: b.top, bot: b.bottom }; });
      return { L: L, pitch: cv.height / L.length, tall: Math.max.apply(null, L.map(function (x) { return x.bot - x.top; })), two: document.querySelectorAll('#chartFloats .lane-value .lane-value-phys').length, gap: Math.min.apply(null, L.slice(1).map(function (x, i) { return +(x.top - L[i].bot).toFixed(1); })) }; });
  }
  for (var W of [[1024, 768, ['sr_cps', 'pressure', 'mwe', 'tavg']], [390, 844, ['sr_cps', 'pressure']]]) {   /* a phone draws two lanes */
    var nr = await lanes(W[2], W[0], W[1]);
    ck('at ' + W[0] + ' x ' + W[1] + ' the longest numbers end inside the chart', nr.L.length === W[2].length && nr.L.some(function (x) { return /cps/.test(x.t); }) && nr.L.every(function (x) { return x.over <= 0; }), JSON.stringify(nr.L.map(function (x) { return x.t + ' ' + x.over; })));
  }
  var pr = await lanes(['core_exit', 'tavg', 'pressure', 'power'], 1366, 768, 'both');
  ck('at 1366 x 768 a label with two readings and a two-line name fits its lane (four lanes)', pr.L.length === 4 && pr.two === 4 && pr.gap >= 0 && pr.tall <= pr.pitch, 'tallest ' + pr.tall.toFixed(1) + ' px in ' + pr.pitch.toFixed(1) + ', smallest gap ' + pr.gap + ' px, ' + pr.two + ' with two readings');
  await p.evaluate(function () { ['core_exit', 'tavg', 'pressure', 'power'].forEach(function (k) { RD.__dev.setSeries(k, false, 'ind'); }); });
  await p.setViewportSize({ width: 1366, height: 768 });
  await p.evaluate(function (ids) { RD.__dev.chart().series.forEach(function (k) { RD.__dev.setSeries(k, false); }); ids.forEach(function (k) { RD.__dev.setSeries(k, true); }); }, IDS);
  await sec(1);
  // ---- 4 the indication by default, a calm line, and shading only for a hidden swing (header, 4)
  await p.evaluate(function () { var d = RD.__dev; d.switchEngine('pwr2', 'hot_full_power'); }); await p.waitForTimeout(600);
  await p.evaluate(function () { var d = RD.__dev, s = d.service(); s.stop(); s.attentionStops = false; d.chart().series.forEach(function (k) { d.setSeries(k, false); });
    ['power', 'tavg', 'pressure', 'porv', 'decay', 'load_sp', 'pzr_level', 'steam_p', 'thot'].forEach(function (k) { d.setSeries(k, true); }); });
  async function run(n, sp) { await p.evaluate(async function (a) { var s = RD.__dev.service(); for (var i = 0; i < a[0]; i++) { s.timeAcceleration = a[1]; s.advanceCycles(1); await new Promise(requestAnimationFrame); } }, [n, sp]); }
  await run(1100, 10);   /* 1100 plant-s: the first minutes of a start are still settling */
  var df = await p.evaluate(function () { var s = RD.__dev.service().assembleSnapshot(), csv = RD.__dev.buildCsv().split('\n'), h = csv[0].split(','), l = csv[csv.length - 1].split(',');
    function c(re) { var i = h.findIndex(function (x) { return re.test(x); }); return i < 0 ? null : +l[i]; }
    return { pow: c(/^power\b/), ind: s.instruments.power_range, tru: s.true_state.power_pct, prs: c(/^pressure\b/), pind: s.instruments.primary_pressure * 145.0377, dec: c(/^decay\b/), dtru: s.true_state.decay_heat_pct, two: h.filter(function (x) { return /_(ind|phys)/.test(x); }).length }; });
  ck('with nothing chosen, a channel with an instrument traces the instrument and one without traces the physics', Math.abs(df.pow - df.ind) < 1e-3 && Math.abs(df.pow - df.tru) > 1e-3 && Math.abs(df.prs - df.pind) < 0.02 && Math.abs(df.dec - df.dtru) < 2e-3 && !df.two, JSON.stringify(df));
  async function shades(w) { return p.evaluate(function (w) { var d = RD.__dev; if (w && d.setWindow) d.setWindow(w); d.drawChart(); var M = d.chartMeans ? d.chartMeans() : {}, B = d.chartBands();
    function pp(k) { var v = (M[k] || []).map(function (x) { return x.v; }); return v.length ? (Math.max.apply(null, v) - Math.min.apply(null, v)) / (B[k].hi - B[k].lo) : 1; }
    return { n: document.querySelectorAll('#chartCanvas polygon').length, on: Object.keys(M).filter(function (k) { return M[k].some(function (x) { return x.swing; }); }), noisy: (M.tavg || []).filter(function (x) { return x.hi > x.lo; }).length, power: +pp('power').toFixed(2), tavg: +pp('tavg').toFixed(2), thot: +pp('thot').toFixed(2) }; }, w); }
  for (var sw of [60, 300]) { var q0 = await shades(sw);
    ck('steady at full power, ' + sw + ' s window: no shading round any line, and the line stays inside a fifth of its lane', q0.n === 0 && !q0.on.length && q0.noisy > 100 && Math.max(q0.power, q0.tavg, q0.thot) < 0.2, JSON.stringify(q0)); }
  await run(5, 600); await p.evaluate(function () { RD.__dev.cmd({ action: 'trip_turbine' }); }); await run(6, 600);
  await p.evaluate(function () { var d = RD.__dev; d.chart().series.forEach(function (k) { d.setSeries(k, false); }); ['pressure', 'porv'].forEach(function (k) { d.setSeries(k, true); }); });   /* both as traces */
  var q1 = await shades(1800);
  ck('a turbine trip at 600x: the pressure spike and the relief lift inside a column are shaded', q1.n >= 2 && q1.on.indexOf('pressure') >= 0 && q1.on.indexOf('porv') >= 0, JSON.stringify(q1));
  // a swing that repeats: spray shut, heaters full by hand, the relief valve cycles every 15 to 20 s; 600x, 30 minutes
  await p.evaluate(function () { var d = RD.__dev; d.switchEngine('pwr2', 'hot_full_power'); }); await p.waitForTimeout(600);
  await p.evaluate(function () { var d = RD.__dev, s = d.service(); s.stop(); s.attentionStops = false; d.chart().series.forEach(function (k) { d.setSeries(k, false); }); ['pressure', 'porv'].forEach(function (k) { d.setSeries(k, true); }); });
  await run(5, 60); await p.evaluate(function () { RD.__dev.cmd({ action: 'set_spray', pct: 0 }); RD.__dev.cmd({ action: 'set_heater', power_pct: 100 }); }); await run(50, 600);
  var cy = await p.evaluate(function () { var d = RD.__dev; d.setWindow(1800); d.drawChart(); var M = d.chartMeans().pressure, e = M[M.length - 1].t, o = [];
    for (var m = 25; m > 0; m -= 5) { var lo = Infinity, hi = -Infinity, gl = Infinity, gh = -Infinity; M.forEach(function (x) { if (x.t < e - m * 60 || x.t >= e - m * 60 + 300) return; lo = Math.min(lo, x.swing ? x.lo : x.v); hi = Math.max(hi, x.swing ? x.hi : x.v); gl = Math.min(gl, x.lo); gh = Math.max(gh, x.hi); });
      o.push({ gauge: +((gh - gl) * 145.0377).toFixed(1), seen: +((hi - lo) * 145.0377).toFixed(1) }); } return o; });
  ck('a relief valve cycling at 600x: each 5 minutes shows at least half of the pressure gauge\'s swing, drawn or shaded', cy.length === 5 && cy.every(function (x) { return x.gauge > 8 && x.seen > 0.5 * x.gauge; }), JSON.stringify(cy));
  // the noise widths the chart uses, against the instruments themselves: every series, every plant step for 70 s at 1x (10x and up may take longer steps)
  await p.evaluate(function (ids) { RD.__dev.switchEngine('pwr2', 'hot_full_power'); }, IDS); await p.waitForTimeout(600);
  var nw = await p.evaluate(function () { var d = RD.__dev, s = d.service(), P = s.engine.instruments, u = P.update, L = d.seriesNoise(), R = L.map(function () { return []; }), on = false, bad = [], n = 0; s.stop();
    P.update = function () { var r = u.apply(this, arguments); if (on) L.forEach(function (q, i) { R[i].push(+q.get(P.reading)); }); return r; };
    try { s.timeAcceleration = 10; for (var i = 0; i < 400; i++) s.advanceCycles(1); s.timeAcceleration = 1; on = true; for (i = 0; i < 700; i++) s.advanceCycles(1); } finally { P.update = u; }
    L.forEach(function (q, i) { var a = R[i], W = 25, run = 0, e = 0, c = 0; for (var j = 0; j < a.length; j++) { run += a[j]; if (j > 2 * W) run -= a[j - 2 * W - 1]; if (j >= 2 * W) { var x = a[j - W] - run / (2 * W + 1); e += x * x; c++; } }
      var m = Math.sqrt(e / c), w = Math.max(q.sd ? q.sd(a[a.length - 1]) : 0, q.wander / 2); if (w) n++; if (m > 1.35 * w + 0.004 * (Math.abs(a[a.length - 1]) + 1)) bad.push(q.id + ' measured ' + m.toPrecision(2) + ', declared ' + w.toPrecision(2)); }); return { bad: bad, with: n, of: L.length, steps: R[0].length }; });
  ck('every instrument\'s noise is no wider than the chart is told', !nw.bad.length && nw.with > 15 && nw.steps > 500, JSON.stringify(nw));
  await p.evaluate(function () { RD.__dev.switchEngine('pwr2', 'hot_full_power'); }); await p.waitForTimeout(600);
  await p.evaluate(function (ids) { var d = RD.__dev; d.service().stop(); d.service().attentionStops = false; d.chart().series.forEach(function (k) { d.setSeries(k, false); }); ids.forEach(function (k) { d.setSeries(k, true); }); }, IDS);
  await sec(20);
  // ---- 3 no label flicker under paint lock
  await p.evaluate(function () { var s = RD.__dev.service(); s.timeAcceleration = 5; s.start(); window.StdPipe._forcePaintLock(); });
  var cdp = await p.context().newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 8 });
  await p.waitForTimeout(1500);
  var fl = await p.evaluate(function () { return new Promise(function (res) {
    var host = document.getElementById('chartFloats'), ids = new WeakMap(), nid = 0;
    function id(n) { if (!n) return 0; if (!ids.has(n)) ids.set(n, ++nid); return ids.get(n); }
    function snap() { var bb = RD.__dev.chartBands();
      return { svg: document.getElementById('chartCanvas').innerHTML.length + ':' + RD.__dev.service().simTime,
        L: [].slice.call(host.querySelectorAll('.lane-chrome')).map(function (c) { var k = c.getAttribute('data-ser'), x = bb[k];
          return { k: k, n: id(c.nextElementSibling.querySelector('.lane-name')), r: id(c.querySelector('.lane-rng')), rt: c.querySelector('.lane-rng').textContent, band: x ? x.lo + ',' + x.hi : '' }; }) }; }
    var prev = snap(), t0 = performance.now(), o = { frames: 0, paints: 0, replaced: 0, rngNoBand: 0, empty: 0 };
    (function tick() {
      var s = snap(); o.frames++;
      if (!s.L.length) o.empty++;
      if (s.svg !== prev.svg) o.paints++;
      s.L.forEach(function (l, i) { var q = prev.L[i]; if (!q || q.k !== l.k) return;
        if (q.n !== l.n || q.r !== l.r) o.replaced++;
        if (q.rt !== l.rt && q.band === l.band) o.rngNoBand++; });
      prev = s;
      if (performance.now() - t0 < 6000) requestAnimationFrame(tick); else res(o);
    })();
  }); });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  ck('the chart painted under paint lock + CPU x8', fl.paints >= 10 && fl.empty === 0, JSON.stringify(fl));
  ck('lane labels survive every paint (no node re-created)', fl.replaced === 0, fl.replaced + ' label replacements over ' + fl.paints + ' paints');
  ck('a range label changes only with its band', fl.rngNoBand === 0, fl.rngNoBand + ' changes with the band held');
  /* ---- 6 THE CSV FILE KEEPS A SPIKE (2026-12-28): `_low` and `_high` columns after all the others. A spike put on a row that the thinning takes away is still in `_high`; the value column has lost it. INJECTIONS, run and seen red:
   * the fold() call on a dropped row out of chartThin -> "still in the file" red; `cols.concat(ext)` out of buildCsv -> all three red; `ext.concat(cols)` -> "after all the others" red. */
  var cv = await p.evaluate(function () {
    var d = RD.__dev; d.chart().series.forEach(function (k) { d.setSeries(k, false); }); ['pressure', 'tavg'].forEach(function (k) { d.setSeries(k, true, 'ind'); });
    var read = function () { var L = d.buildCsv().trim().split('\n').map(function (l) { return l.split(','); }), h = L.shift(), at = function (n) { return h.findIndex(function (x) { return x.indexOf(n + ' (') === 0; }); };
      var c = [at('pressure'), at('pressure_low'), at('pressure_high')], mx = function (i) { return L.reduce(function (m, r) { return Math.max(m, +r[i]); }, 0); };
      return { h: h, rows: L.length, v: mx(c[0]), hi: mx(c[2]), ok: c[1] > 0 && c[2] > 0 && L.every(function (r) { return +r[c[1]] <= +r[c[0]] && +r[c[0]] <= +r[c[2]]; }) }; };
    d.chartRow(1).v[d.serCol('pressure')] = 17; var a = read(), n = d.thinChart(), b = read();
    /* a gauge without a reading at the row's own moment: what it reached in the stretch still stands in the file (critic, 2026-12-28). INJECTION, run and seen red: `v != null &&` before `c.k != null` in buildCsv */
    var q = d.serCol('pressure'), i = 0; while (!(d.chartRow(i).hi && d.chartRow(i).hi[q] > 16.9)) i++; d.chartRow(i).v[q] = NaN; var h = d.buildCsv().trim().split('\n').map(function (l) { return l.split(','); }), at = function (n) { return h[0].findIndex(function (x) { return x.indexOf(n + ' (') === 0; }); }, g = [h[i + 1][at('pressure')], h[i + 1][at('pressure_low')], h[i + 1][at('pressure_high')]];
    return { a: a, b: b, n: n, g: g };
  });
  ck('CSV: low and high columns, the value between them in every row', cv.a.ok && cv.b.ok, cv.a.h.join('|') + ', ' + cv.a.rows + ' rows');
  ck('CSV: they stand after all the others, whose names and order stay', cv.a.h.length > 4 && cv.a.h.slice(0, 3).join('|').replace(/ \([^|]*\)/g, '') === 'sim_time|tavg|pressure' && cv.a.h.slice(3).every(function (x) { return /_(low|high) \(/.test(x); }), cv.a.h.join('|'));
  ck('CSV: a spike on a row that thinning takes away is still in the file', cv.a.v > 2400 && cv.b.rows < cv.a.rows && cv.b.v < 2400 && Math.abs(cv.b.hi - 17 * 145.038) < 1, 'before ' + cv.a.v + ', after thinning to ' + cv.b.rows + ' rows: value ' + cv.b.v + ', high ' + cv.b.hi);
  ck('CSV: a row without its own reading still gives the lowest and the highest of its stretch', cv.g[0] === '' && +cv.g[1] > 2000 && Math.abs(+cv.g[2] - 17 * 145.038) < 1, cv.g.join('|'));
  ck('no page errors', !errs.length, errs[0]);
  await b.close();
  console.log('\n' + pass + '/' + (pass + fail) + ' passed');
  process.exit(fail ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(1); });
