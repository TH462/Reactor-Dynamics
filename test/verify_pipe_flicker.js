/* verify_pipe_flicker.js: the pipes do not flash in Safari (owner, 2026-12-26, Safari 27.2, 1863x998, 1.12.0-rc2: "I am getting a
 * lot of strobing /flashing on most of the pipes. seems to go away when time warping. comes back at 1x.").
 *
 * THE MECHANISM (MEASURED 2026-12-25, WebKit 26.5 of Playwright, real frames at 25 a second). WebKit strokes a <polyline> of exactly
 * two points by a short cut that can lose the stroke's colour when only part of the page is redrawn: a straight pipe's water shows
 * the gray of its steel or its sheen for a frame or more. The colours in the page never change, a still screenshot is right, and
 * Chromium draws it right, so none of the older checks could see it. 45 to 60 of 100 frames at 1x; 0 with a third point on the line.
 * Hiding the sheen, the marks or the hidden dash line, or fixing colours and widths as style, changed nothing. At 5x, 10x and 60x it was 0 because of what
 * the warp itself draws over the board (its frame, its tab, the trend arrows): with those hidden, 55 of 99 frames at 10x.
 *
 * TWO PARTS.
 *   1. Any browser, scored: no straight line on the board is written with two points only (StdPipe.pointsAttr adds the middle one), at
 *      full power, with a boiling loop, after a resize, and on the arcade board; and the middle point is on the line.
 *   2. On a machine with Playwright's WebKit and its recorder (a Mac here; CI has Chromium only): real frames at 1x and again after 10x, the
 *      colour of every coloured pipe at its middle; a flash is a frame far from that point's own median. NOT SCORED, because CI cannot run
 *      it: it prints FLICKER with its numbers, or NOT RUN with the reason; a flash fails the run.
 * INJECTION: INJECT=two_points (pointsAttr back to two points) -> part 1 red (4 of its 6) and part 2 red, 77 of 90 frames; seen 2026-12-25. The code before the fix: 5 of 6 red, 76 of 90.
 * Run: node test/verify_pipe_flicker.js   (--no-webkit: part 1 alone) */
'use strict';
var path = require('path'), fs = require('fs'), os = require('os'), zlib = require('zlib'), cp = require('child_process'), pw = require('playwright');
var ROOT = 'file://' + path.join(__dirname, '..').replace(/\\/g, '/'), URL = ROOT + '/ui/shell.html?engine=pwr2&dev=1&init=hot_full_power&run=1';
var INJ = process.env.INJECT === 'two_points', n = 0, bad = 0, flash = 0;
function ck(name, ok, note) { n++; if (!ok) bad++; console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (note ? '   (' + note + ')' : '')); }
/* the injection: the old writer, put in place the moment the pipe kit exists */
function inject() { var k; Object.defineProperty(window, 'StdPipe', { configurable: true, get: function () { return k; }, set: function (v) { k = v; } });
  var f = Element.prototype.setAttribute; Element.prototype.setAttribute = function (a, v) { if (a === 'points') { var q = String(v).split(' '); if (q.length === 3) { var p = q.map(function (s) { return s.split(',').map(Number); }); if (Math.abs(p[0][0] + p[2][0] - 2 * p[1][0]) < 0.03 && Math.abs(p[0][1] + p[2][1] - 2 * p[1][1]) < 0.03) v = q[0] + ' ' + q[2]; } } return f.call(this, a, v); }; }
async function start(p, url) {
  if (INJ) await p.addInitScript(inject);
  await p.goto(url); await p.waitForSelector('.pwr-board-stage [data-pipe], [data-role="pipe-wall"]', { state: 'attached' }); await p.waitForTimeout(2000);
  if (await p.evaluate(function () { var m = document.getElementById('missionOverlay'); return !!m && !m.hidden; })) await p.keyboard.press('Escape');
}
function census() {
  var o = { all: 0, two: 0, eg: '' };
  document.querySelectorAll('svg polyline').forEach(function (e) {
    if (!e.closest('.pwr-board-stage') && !e.closest('svg').querySelector('[data-role="pipe-wall"]')) return;   // the board, not the strip chart
    var q = (e.getAttribute('points') || '').trim().split(/\s+/).map(function (s) { return s.split(',').map(Number); });
    if (q.length < 2) return;
    o.all++;
    if (q.length === 2) { o.two++; o.eg = o.eg || (e.getAttribute('data-role') || e.parentNode.getAttribute('data-role') || 'line') + ' ' + e.getAttribute('points'); }
  });
  return o;
}
function png(buf) {   // 8-bit RGB(A), not interlaced
  var p = 8, w, h, ct, id = [];
  while (p < buf.length) { var m = buf.readUInt32BE(p), t = buf.toString('latin1', p + 4, p + 8); if (t === 'IHDR') { w = buf.readUInt32BE(p + 8); h = buf.readUInt32BE(p + 12); ct = buf[p + 17]; } else if (t === 'IDAT') id.push(buf.subarray(p + 8, p + 8 + m)); p += 12 + m; }
  var bpp = ct === 6 ? 4 : 3, raw = zlib.inflateSync(Buffer.concat(id)), st = w * bpp, out = Buffer.alloc(st * h);
  for (var y = 0; y < h; y++) for (var f = raw[y * (st + 1)], o = y * (st + 1) + 1, x = 0; x < st; x++) {
    var a = x >= bpp ? out[y * st + x - bpp] : 0, b = y ? out[(y - 1) * st + x] : 0, c = x >= bpp && y ? out[(y - 1) * st + x - bpp] : 0, q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c);
    out[y * st + x] = raw[o + x] + (f === 0 ? 0 : f === 1 ? a : f === 2 ? b : f === 3 ? (a + b) >> 1 : pa <= pb && pa <= pc ? a : pb <= pc ? b : c); }
  return { w: w, bpp: bpp, d: out };
}
function recorder(exe) {   // Playwright's own ffmpeg, in the folder its browsers are in
  for (var d = path.dirname(exe); d !== path.dirname(d); d = path.dirname(d)) {
    var f = fs.readdirSync(d).filter(function (q) { return /^ffmpeg-\d+$/.test(q); })[0];
    if (f) { var g = fs.readdirSync(path.join(d, f)).filter(function (q) { return /^ffmpeg-/.test(q); })[0]; return g ? path.join(d, f, g) : null; }
  }
  return null;
}
async function flicker() {
  var exe = pw.webkit.executablePath(), ff = fs.existsSync(exe) ? recorder(exe) : null;
  if (!ff) { console.log('NOT RUN  the pipes in WebKit, frame by frame: Playwright\'s WebKit is not installed on this machine'); return; }
  var tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rd_pipes_')), size = { width: 1863, height: 998 };
  var b = await pw.webkit.launch({ headless: true }), c = await b.newContext({ viewport: size, recordVideo: { dir: tmp, size: size } }), p = await c.newPage(), t0 = Date.now(), at = [];
  await start(p, URL); await p.waitForTimeout(3000);
  var P = await p.evaluate(function () {   // the middle of each coloured pipe that nothing else covers
    var out = [];
    document.querySelectorAll('.pwr-board-stage [data-pipe]').forEach(function (g) {
      var e = g.children[1], m = e.getScreenCTM(), l = e.getTotalLength(), c = (e.getAttribute('stroke') || '').match(/[0-9a-f]{2}/gi).map(function (x) { return parseInt(x, 16); });
      if (l * m.a < 24 || Math.max.apply(null, c) - Math.min.apply(null, c) < 60) return;
      [0.3, 0.5, 0.7].forEach(function (f) { var q = e.getPointAtLength(l * f).matrixTransform(m); out.push({ id: g.getAttribute('data-pipe'), x: Math.round(q.x), y: Math.round(q.y) }); });
    });
    return out;
  });
  async function speed(v) { await p.evaluate(function (q) { RD.__dev.cmd({ action: 'set_speed', value: q }); }, v); }
  at.push(['1x', (Date.now() - t0) / 1000]); await p.waitForTimeout(4500);
  await speed(10); await p.waitForTimeout(2500); await speed(1); await p.waitForTimeout(3500);
  at.push(['1x again after 10x', (Date.now() - t0) / 1000]); await p.waitForTimeout(4500);
  var vid = p.video(); await c.close(); var file = await vid.path(); await b.close();
  at.forEach(function (w, k) {
    var d = path.join(tmp, 'f' + k); fs.mkdirSync(d);
    cp.execFileSync(ff, ['-loglevel', 'error', '-ss', String(w[1] + 0.3), '-i', file, '-t', '3.6', path.join(d, '%04d.png')]);
    var V = P.map(function () { return []; }), N = 0;
    fs.readdirSync(d).sort().forEach(function (q) { var F = png(fs.readFileSync(path.join(d, q))); N++; P.forEach(function (o, i) { var s = [0, 0, 0]; for (var y = -1; y < 2; y++) for (var x = -1; x < 2; x++) for (var j = 0; j < 3; j++) s[j] += F.d[((o.y + y) * F.w + o.x + x) * F.bpp + j] / 9; V[i].push(s); }); });
    var hit = new Set(), pipes = new Set();
    V.forEach(function (v, i) {   // GRAY where the pipe has a colour: a streak or a reading passing by keeps the hue
      var sp = v.map(function (s) { return Math.max.apply(null, s) - Math.min.apply(null, s); }), top = sp.slice().sort(function (a, z) { return z - a; })[sp.length >> 3];
      if (top < 60) return;
      sp.forEach(function (q, f) { if (q < top * 0.4) { hit.add(f); pipes.add(P[i].id); } });
    });
    var ok = N >= 40 && P.length >= 20 && hit.size === 0; if (!ok) flash++;
    console.log((ok ? 'FLICKER ok    ' : 'FLICKER FAIL  ') + 'WebKit, ' + w[0] + ': ' + hit.size + ' of ' + N + ' frames show a pipe without its colour, ' + pipes.size + ' pipes, ' + P.length + ' points watched');
  });
  fs.rmSync(tmp, { recursive: true, force: true });
}
(async function () {
  var b = await pw.chromium.launch({ headless: true }), p = await b.newPage({ viewport: { width: 1863, height: 998 } }), o;
  function two(name, q, least) { ck(name + ': no straight line of two points', q.all >= least && q.two === 0, q.all + ' lines, ' + q.two + ' of two points' + (q.eg ? ', e.g. ' + q.eg : '')); }
  await start(p, URL); o = await p.evaluate(census);
  two('full power', o, 300);
  var w = await p.evaluate(function () { return !StdPipe.pointsAttr ? ['not there'] : [StdPipe.pointsAttr([[0, 0], [10, 4]]), StdPipe.pointsAttr([[0, 0], [9, 4], [9, 8]], 1)]; });
  ck('the added point is the middle; a line with a bend is left as it is', w[0] === '0,0 5,2 10,4' && w[1] === '0.0,0.0 9.0,4.0 9.0,8.0', w.join(' | '));
  await p.setViewportSize({ width: 1280, height: 760 }); await p.waitForTimeout(1200); two('after a resize, when the machines are drawn again', await p.evaluate(census), 300);
  await p.evaluate(function () { RD.ChartFine = null; RD.__dev.cmd({ action: 'set_speed', value: 10 }); var r = RD.PwrBoard.render; RD.PwrBoard.render = function (s) { if (s && s.true_state) { s.true_state.primary_void_fraction = 0.3; s.true_state.cold_leg_void_fraction = 0.3; }
    if (s && s.instruments) s.instruments.primary_pressure = Math.floor(s.metadata.sim_time / 3) % 2 ? 15.4 : 12;   /* and a gauge that changes color every 3 plant-seconds, about one point of its trace (read from the broadcasts alone, at 10x): the trace had a line of two points for each (GitHub run 52184001699 met one by chance) */
    return r.apply(this, arguments); }; });
  await p.waitForTimeout(3000); o = await p.evaluate(census); var mix = await p.evaluate(function () { return [].filter.call(document.querySelectorAll('.pwr-board-stage polyline'), function (e) { return / 0\.[1-9]/.test(e.__drawn || ''); }).length; });
  two('a boiling loop', o, 300); ck('the loop is drawn boiling', mix > 3, mix + ' lines with steam in the water');
  await p.close(); p = await b.newPage({ viewport: { width: 1400, height: 900 } }); await start(p, ROOT + '/ui/arcade.html?channel=preview&dev=1&nohowto=1'); two('the arcade board', await p.evaluate(census), 20);
  await b.close();
  if (process.argv.indexOf('--no-webkit') < 0) await flicker();
  console.log('\nPIPE FLICKER: ' + (bad || flash ? 'FAIL' : 'PASS') + '   ' + (n - bad) + '/' + n + ' checks');
  process.exit(bad || flash ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(1); });
