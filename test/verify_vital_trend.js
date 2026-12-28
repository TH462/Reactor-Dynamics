/* verify_vital_trend.js: the line in the six vital gauges shows the last ten minutes of plant time, on the board players have and on the new one.
 *
 * Owner, 2026-12-27: "I think the vital gauge strip charts should show 10 minutes." It was 180 s. A plant younger than that: the first three minutes fill from the right, then the line is as long as the run.
 * The checks feed the page snapshots whose clock and pressure are written here, with one spike at a known second, and read where the DRAWN line puts it. Nothing is asked of the gauge's own list.
 * Each is run again with its part taken out of the source (INJECTED).   Run: node test/verify_vital_trend.js   (NODE_PATH must reach playwright.) */
'use strict';
var path = require('path'), fs = require('fs'), ROOT = path.join(__dirname, '..'), pass = 0, fail = 0, only = process.argv[2];
function ck(n, ok, d) { ok ? pass++ : fail++; console.log((ok ? 'PASS' : 'FAIL') + '  ' + n + (d != null ? '   (' + JSON.stringify(d).slice(0, 420) + ')' : '')); }
function boot() {
  var s = RD.__dev.service(); s.stop(); s.attentionStops = false; [].forEach.call(document.querySelectorAll('.mission-overlay'), function (o) { o.hidden = true; });
  var ID = 'ims2immsvn6', T = window.T = { epoch: 500, base: null };
  /* one picture at plant second t; `spike` is the second at which pressure stands 0.8 MPa higher */
  T.at = function (t, spike) { var n = s.assembleSnapshot(); n.metadata.running = true; n.metadata.sim_time = t; n.metadata.timeline_epoch = T.epoch; n.instruments.primary_pressure = 15.41 + (spike != null && Math.abs(t - spike) < 1.6 ? 0.8 : 0); RD.ChartFine = null; RD.PwrBoard.render(n); };
  T.ride = function (a, b, step, spike) { for (var t = a; t <= b + 1e-9; t += step) T.at(t, spike); };
  T.line = function () {   // the drawn points of the gauge, x as a share of its width: 0 left, 1 now
    var e = document.querySelector('[data-item="' + ID + '"]'), nw = e.querySelector('.bg-line'), x0 = 5, x1 = 235, P = [];
    if (nw) { var g = e.querySelector('.bg-gauge > svg > rect + rect') || e.querySelector('svg rect[fill="#0a1118"]'); g = e.querySelector('svg rect[fill="#0a1118"]'); x0 = +g.getAttribute('x'); var d = e.querySelector('.bg-dot'); x1 = d && d.getAttribute('cx') ? +d.getAttribute('cx') : x0 + +g.getAttribute('width') - 4; }   // now: the dot at the line's end; the figure of the nearest limit stands right of it
    [].forEach.call(nw ? [nw] : e.querySelectorAll('polyline'), function (l) { (l.getAttribute('points') || '').split(' ').forEach(function (q) { q = q.split(','); if (q.length === 2) P.push({ f: (q[0] - x0) / (x1 - x0), y: +q[1] }); }); });
    return P;
  };
  T.read = function () { var P = T.line(), top = P.reduce(function (a, q) { return q.y < a.y ? q : a; }, { y: 1e9 }), low = P.reduce(function (a, q) { return Math.max(a, q.y); }, -1e9); return { n: P.length, left: +Math.min.apply(0, P.map(function (q) { return q.f; })).toFixed(3), spike: low - top.y > 4 ? +top.f.toFixed(3) : null }; };
}
(async function () {
  var b = await require('playwright').chromium.launch({ args: ['--mute-audio'] }), p, hit;
  async function open(board, ch) {
    var c = await b.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 }); p = await c.newPage(); p.errs = []; hit = 0; p.on('pageerror', function (e) { p.errs.push(e.message); });
    if (ch) await p.route('**/' + ch[0] + '*', function (g) { var t = fs.readFileSync(path.join(ROOT, 'ui', ch[3] || '', ch[0]), 'utf8'); hit = t.split(ch[1]).length - 1; return g.fulfill({ contentType: 'text/javascript', body: t.split(ch[1]).join(ch[2]) }); });
    await p.goto('file://' + path.join(ROOT, 'ui/shell.html') + '?engine=pwr2&dev=1&init=hot_full_power' + (board === 'new' ? '&board=new' : '')); await p.waitForFunction(function () { return window.RD && RD.__dev && RD.__dev.service() && RD.PwrBoard; }, null, { timeout: 30000 }); if (await p.isVisible('#missionOverlay')) await p.click('#missionClose'); await p.waitForTimeout(400); await p.evaluate(boot);
  }
  async function shut() { await p.context().close(); }
  var near = function (a, b) { return a != null && Math.abs(a - b) <= 0.025; };
  /* the whole story of one board; returns the names of what is wrong */
  async function story(board, ch) {
    await open(board, ch);
    var r = await p.evaluate(function () {
      var o = {}; T.ride(0, 60, 1, 30); o.at60 = T.read(); T.ride(61, 300, 1, 30); o.at300 = T.read(); T.ride(301, 570, 1, 30); o.at570 = T.read(); T.ride(571, 700, 1, 30); o.at700 = T.read();
      T.epoch++; T.ride(0, 1500, 6, 900); o.warp = T.read();            // 60x, one picture each six seconds: 600 s after the spike it stands at the left edge
      T.epoch++; T.ride(0, 900, 1, 500); o.before = T.read(); T.at(700); o.rewind = T.read(); T.ride(701, 760, 1); o.on = T.read(); T.at(450); o.further = T.read();
      T.epoch++; T.at(1000); T.at(1001); o.other = T.read();
      return o;
    }), bad = [];
    if (!near(r.at60.left, 1 - 60 / 180) || !near(r.at60.spike, 1 - 30 / 180)) bad.push('the first minute is not the right third');
    if (!(r.at300.left <= 0.02) || !near(r.at300.spike, 0.1)) bad.push('at five minutes the line does not fill the gauge');
    if (!near(r.at570.spike, 1 - 540 / 570) || r.at700.spike != null || !(r.at700.left <= 0.02)) bad.push('it is not ten minutes long');
    if (!(r.warp.spike <= 0.025 && r.warp.spike != null)) bad.push('at 60x it is not ten minutes long');
    /* a rewind of 200 s leaves the 400 s that were remembered, and the line is as long as they are */
    if (Math.max(r.at700.n, r.before.n) > (board === 'new' ? 150 : 215)) bad.push('too many points');
    if (!near(r.before.spike, 1 - 400 / 600) || !near(r.rewind.spike, 1 - 200 / 400) || !near(r.on.spike, 1 - 260 / 460)) bad.push('a rewind loses what came before it');
    if (r.further.spike != null) bad.push('a rewind keeps what has not happened');
    if (!(r.other.left > 0.97)) bad.push('another run begins with the old one behind it');
    r.bad = bad; r.errs = p.errs; return r;
  }
  for (var bd of ['old', 'new']) {
    var r = await story(bd); ck(bd + ' board: three minutes fill from the right, then the run, then ten minutes; the same at 60x; Rewind keeps what came before, another run nothing', !r.bad.length && !r.errs.length, r.bad.length || r.errs.length ? r : [r.at60, r.at300, r.at570, r.at700, r.warp]);
    /* cost at 1x, off the plant's own noisy readings: how often a line is written in ten seconds, all six gauges together */
    var cost = function () { return p.evaluate(function () { var s = RD.__dev.service(), n = 0, i, el = [].slice.call(document.querySelectorAll('.bd-tile')).filter(function (e) { return e.querySelector('.bd-ip-val'); }), M = new MutationObserver(function (l) { n += l.filter(function (m) { return m.target.tagName === 'polyline'; }).length; });
      s.timeAcceleration = 1; function go(k) { for (i = 0; i < k; i++) { s.advanceCycles(1); var q = s.assembleSnapshot(); q.metadata.running = true; q.metadata.timeline_epoch = 900; RD.PwrBoard.render(q); } } go(50); el.forEach(function (e) { M.observe(e, { subtree: true, attributes: true, attributeFilter: ['points'] }); }); go(100); n += M.takeRecords().filter(function (m) { return m.target.tagName === 'polyline'; }).length; return [n, el.length]; }); };
    r = await cost(); ck(bd + ' board: at 1x the six lines are written about once a second, not with every picture', r[1] === 6 && r[0] >= 60 && r[0] <= 200, r);
    r = await p.evaluate(function () { var s = RD.__dev.service(), e = document.querySelector('[data-item="ims2immsvn6"] .bd-ip-val'), a, q; function paint() { var n = s.assembleSnapshot(); n.metadata.running = true; RD.PwrBoard.render(n); }
      s.timeAcceleration = 60; for (var i = 0; i < 80; i++) { s.advanceCycles(1); paint(); } s.handleCommand({ action: 'set_pressure_setpoint', mpa: 15.0 }); for (i = 0; i < 30; i++) { s.advanceCycles(1); paint(); } a = T.line(); document.querySelector('[data-units="SI"]').click(); s.timeAcceleration = 1; s.advanceCycles(1); paint(); q = [T.line(), e.textContent]; document.querySelector('[data-units="US"]').click();
      var sh = function (P) { var y = P.map(function (o) { return o.y; }), lo = Math.min.apply(0, y), hi = Math.max.apply(0, y); return P.map(function (o) { return (o.y - lo) / (hi - lo); }); }, A = sh(a), B = sh(q[0]), d = 0; for (i = 0; i < Math.min(A.length, B.length); i += 5) d = Math.max(d, Math.abs(A[i] - B[i])); return { n: [a.length, q[0].length], v: q[1], off: +d.toFixed(3) }; });
    ck(bd + ' board: changing the units keeps the line and its shape', r.n[1] > 60 && Math.abs(r.n[0] - r.n[1]) <= 8 && r.off < 0.1 && /^1[45]\.\d/.test(r.v), r);
    r = await p.evaluate(function () { return ['imrzl4b7g9m', 'ims2immk7ks', 'ims2immxl2s', 'ims2immsvn6', 'ims2immon9z', 'ims2imn1nny'].filter(function (id) { var e = document.querySelector('[data-item="' + id + '"]'); (e.querySelector('.bg-gauge') || e).dispatchEvent(new MouseEvent('mouseover', { bubbles: true })); return document.body.innerText.indexOf('The line shows the last 10 minutes') < 0; }); }); ck(bd + ' board: pointing at each gauge says how long its line is', !r.length, r); await shut();
  }
  var OLD = 'comp_indicator_panel.js', D = 'diagram/board/components', NEW = 'board_gauges.js';
  for (var m of [['old', OLD, 'WINDOW_S = 600', 'WINDOW_S = 180', 'ten minutes', /ten minutes/], ['old', OLD, 'LEAST_S = 180', 'LEAST_S = 600', 'an empty tile for ten minutes', /first minute|fill/], ['old', OLD, 'props.epoch !== epoch)', 'false)', 'another run', /another run/], ['old', OLD, 'p.k != null && p.k < kB', 'false', 'a rewind that drops all', /loses/], ['old', OLD, 'p.k != null && p.k < kB', 'p.k != null', 'a rewind that keeps the future', /not happened|loses/], ['old', OLD, 'STEP_S = 3;', 'STEP_S = 1;', 'three times the points', /too many/],
    ['new', NEW, 'Math.min(HIST, t - mem.b[0].k * STEP)', 'Math.min(WIN, t - mem.b[0].k * STEP)', 'new board, ten minutes', /ten minutes/], ['new', NEW, 'Math.max(WIN, Math.min(HIST', 'Math.max(HIST, Math.min(HIST', 'new board, an empty gauge for ten minutes', /first minute|fill/]]) {
    r = await story(m[0], [m[1], m[2], m[3], m[1] === OLD ? D : '']); ck('INJECTED ' + m[4] + ' -> red', hit === 1 && m[5].test(r.bad.join('|')), [hit, r.bad]); await shut(); }
  await open('old', [OLD, 'tNow - drawn.t >= 1', 'true', D]); r = await cost(); ck('INJECTED a line drawn with every picture -> the count goes red', hit === 1 && r[0] > 200, r); await shut();
  await b.close(); console.log('\n' + pass + '/' + (pass + fail) + ' passed'); process.exit(fail ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(1); });
