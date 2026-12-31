/*
 * verify_all_readings_ui.js: with Readings on All no text of the 1.13 desktop board lies on another text, a pipe or a machine, in any state of the plant (told to the owner 2026-12-28: "Source" stood on "Shutdown", words at the injection line cut by the edge).
 * verify_reading_boxes_ui.js measures the boxes at full power; here every TEXT, letter by letter box, in STATES x WINDOWS: full power, cold shutdown, startup, a large break (early and late), after a trip; in small windows also with the steam dump open and at 100 %, US and SI. Measured on the picture: with the texts
 * hidden, every pixel that is not the ground is a drawn thing. And every text stands whole inside the diagram, says by itself what it is (no two alike), and the readings of #920 come as soon as they matter.
 * Run: node test/verify_all_readings_ui.js [-w 1863] [-s break] [--shots=dir] [-v]     wide fonts: NODE_OPTIONS="--require <repo>/test/wide_font.js" RD_WIDE_FONT=1
 */
'use strict';
var path = require('path'), fs = require('fs'), URL = 'file://' + path.join(__dirname, '..', 'ui', 'shell.html') + '?engine=pwr2&board=new&dev=1&init=', A = process.argv, V = A.indexOf('-v') > 0, pass = 0, fail = 0;
var arg = function (k) { return A.indexOf(k) > 0 ? A[A.indexOf(k) + 1] : null; }, SHOTS = (A.filter(function (a) { return /^--shots=/.test(a); })[0] || '').slice(8);
var WINDOWS = [[1863, 998], [1366, 768], [1600, 1000], [2391, 1293], [2560, 1200]], HFP = 'hot_full_power';
var STATES = { power: [HFP, [], 3], cold: ['cold_shutdown', [], 3], startup: ['hot_zero_power', [], 3], trip: [HFP, [{ action: 'scram' }], 60], early: [HFP, [{ action: 'inject_failure', failure_id: 'large_loca', severity: 1 }], 25], late: [HFP, [{ action: 'inject_failure', failure_id: 'large_loca', severity: 1 }], 700],
  steamline: [HFP, [{ action: 'inject_failure', failure_id: 'steam_line_break_upstream', severity: 1 }], 6] };
function ck(n, ok, d) { ok ? pass++ : fail++; console.log((ok ? 'PASS' : 'FAIL') + '  ' + n + (d ? '   (' + d + ')' : '')); }
/* in the page: every text that is seen, its letters' box in screen pixels; g: the reading it belongs to (its own name and figure may stand close) ; own: it stands on its own ground (a gauge, a tank's name, a scale in a vessel) */
function texts() {
  var st = document.querySelector('.pwr-board-stage:not(.pp-col)'), L = [], w = document.createTreeWalker(st, NodeFilter.SHOW_TEXT), n;
  while ((n = w.nextNode())) {
    var t = n.nodeValue.trim(), e = n.parentElement; if (!t || e.closest('defs, style, title, [hidden], .cc-store, .cc-gone, .pp-note, .cd-far')) continue; if (!e.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
    var d = document.createRange(); d.selectNodeContents(n); var r = d.getBoundingClientRect(); if (r.width < 1) continue; var svg = !!e.ownerSVGElement, h = r.height * (svg ? 0.2 : 0.2), g = e.closest('.cc-tag, .pp-li, .pp-ri, .cc-tank, .pp-read, .bg-gauge, .bd-tile, .pp-w');
    if (svg && e.hasAttribute('stroke') && !e.hasAttribute('fill')) continue;
    var id = !g ? '' : g.getAttribute('data-tag') || g.getAttribute('data-li') || g.getAttribute('data-item') || g.className; L.push({ t: t, g: id || t, svg: svg, head: !!e.closest('.bg-gauge, .pp-head'), own: svg || !!e.closest('.bg-gauge, .pp-head, .cc-tank:not(.cc-from), .pp-in, .pp-read, .pp-cl, [data-item="imrpk4pjcpd"]'), r: [r.left, r.top + h, r.right, r.bottom - h] });
  }
  var v = document.getElementById('viewArea').getBoundingClientRect(), s = st.getBoundingClientRect().width / st.offsetWidth; return { L: L, view: [v.left, v.top, v.right, v.bottom], z: s, small: st.classList.contains('cc-small') };
}
function bare(on) { var e = document.getElementById('varBare'); if (e) e.remove(); if (on) { e = document.createElement('style'); e.id = 'varBare'; e.textContent = '.pwr-board-stage :is(.cc-tag, .pp-list, .pp-li, .cc-leads, .pp-rx, .pp-ri, .cc-tank) { visibility: hidden !important; } .cc-drops, .cc-sump { visibility: hidden !important; } .cc-bldg, .cc-wash { fill: none !important; } *, *::before { animation: none !important; transition: none !important; }'; document.head.appendChild(e); } }
/* in the page: distance of each box to the nearest drawn pixel, up to 6 */
async function pixels(a) {
  var im = new Image(); im.src = 'data:image/png;base64,' + a.png; await im.decode(); var c = document.createElement('canvas'); c.width = im.width; c.height = im.height; var g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); var D = g.getImageData(0, 0, c.width, c.height).data, W = c.width, H = {}, best = 0, o, k;
  for (var i = 0; i < W * Math.round(c.height * 0.65) * 4; i += 44) { if ((i / 4) % W > W * 0.5) continue; k = D[i] + ',' + D[i + 1] + ',' + D[i + 2]; H[k] = (H[k] || 0) + 1; if (H[k] > best) { best = H[k]; o = k; } } o = o.split(',').map(Number);
  return a.box.map(function (r) { var m = [9, 0, 0], F = 6; for (var y = Math.floor(r[1] - F); y < r[3] + F; y++) for (var x = Math.floor(r[0] - F); x < r[2] + F; x++) { if (x < 0 || y < 0 || x >= W || y >= c.height) continue; var j = (y * W + x) * 4; if (Math.abs(D[j] - o[0]) + Math.abs(D[j + 1] - o[1]) + Math.abs(D[j + 2] - o[2]) < 40) continue; var d = Math.hypot(Math.max(r[0] - x - 1, x - r[2], 0), Math.max(r[1] - y - 1, y - r[3], 0)); if (d < m[0]) m = [d, x, y]; } return m; });
}
function gap(a, b) { var x = Math.max(a[0] - b[2], b[0] - a[2]), y = Math.max(a[1] - b[3], b[1] - a[3]); return x > 0 && y > 0 ? Math.hypot(x, y) : Math.max(x, y); }

var EDGE = 3;   // px of the screen between a text and the diagram's edge
var J = function (x) { return Math.round(x * 10) / 10; };
async function measure(p) {
  await p.evaluate(function () { if (!document.getElementById('varStill')) { var e = document.createElement('style'); e.id = 'varStill'; e.textContent = '*, *::before { transition: none !important; }'; document.head.appendChild(e); } });
  var S = await p.evaluate(texts), bad = [], L = S.L; await p.evaluate(bare, true); var png = (await p.screenshot()).toString('base64'), px = await p.evaluate(pixels, { png: png, box: L.map(function (q) { return q.r; }) }); await p.evaluate(bare, false);
  L.forEach(function (q, i) {
    if (!q.own && px[i][0] < 1) bad.push('"' + q.t + '" (' + q.g + ') on the drawing at ' + px[i].slice(1));
    if (q.r[0] < S.view[0] + EDGE || q.r[1] < S.view[1] + EDGE || q.r[2] > S.view[2] - EDGE || q.r[3] > S.view[3] - EDGE) bad.push('"' + q.t + '" (' + q.g + ') is cut by the edge');
    for (var j = i + 1; j < L.length; j++) { var t = L[j]; /* one reading's own texts stand close, never on each other: "20 %" was printed on AUTO under Steam dump after every trip in a small window, and this test skipped the pair (review, 2026-12-31) */ if (t.g === q.g && !q.svg && !t.svg && Math.min(q.r[2], t.r[2]) - Math.max(q.r[0], t.r[0]) > 0.5 && Math.min(q.r[3], t.r[3]) - Math.max(q.r[1], t.r[1]) > 0.5) bad.push('"' + q.t + '" on "' + t.t + '", both of ' + q.g); if (t.g === q.g && !(q.svg && t.svg && !q.head) || q.head && t.head) continue; var d = gap(q.r, t.r); if (d < 2) bad.push('"' + q.t + '" (' + q.g + ') on "' + t.t + '" (' + t.g + ') ' + J(d)); }
  });
  /* ONE NAME, ONE READING: two readings that are called the same leave the player guessing which part each belongs to; and a name says more than what kind of part it is */
  var names = await p.evaluate(function () { return [].filter.call(document.querySelectorAll('.pwr-board-stage:not(.pp-col) :is(.cc-tag, .pp-li, .pp-ri) .cc-lab'), function (e) { return e.checkVisibility({ visibilityProperty: true }) && e.getClientRects().length; }).map(function (e) { return e.textContent.replace(/\s+/g, ' ').trim(); }); }), seen = {};
  names.forEach(function (n) { if (seen[n]) bad.push('two readings are called "' + n + '"'); seen[n] = 1; if (!n || /^(Valve|Pressure|State|Pump|Temperature)$/.test(n)) bad.push('a reading is only called "' + n + '"'); });
  return { bad: bad, n: L.length, small: S.small, L: L, names: names };
}
async function open(b, w, st, ch, wide) {   // ch: [file, what stands in it, what stands there instead]: a defect put in
  var p = await b.newPage({ viewport: { width: w[0], height: w[1] } }), s = STATES[st]; p.changed = 0; if (wide) await require('./wide_font.js').add(p);
  if (ch) await p.route('**/' + ch[0] + '*', function (g) { var t = fs.readFileSync(path.join(__dirname, '..', 'ui', ch[0]), 'utf8'), n = t.split(ch[1]).join(ch[2]); p.changed = t.split(ch[1]).length - 1; g.fulfill({ body: n, contentType: 'text/javascript' }); });
  await p.goto(URL + s[0]); await p.waitForTimeout(1300);
  await p.evaluate(async function (s) { [].forEach.call(document.querySelectorAll('.mission-overlay'), function (o) { o.hidden = true; }); var v = RD.__dev.service(); v.stop(); v.attentionStops = false; s[1].forEach(function (c) { v.handleCommand(c); }); v.advanceCycles(Math.round(s[2] * 10)); v._broadcast(v._assembleWithInstructor()); await new Promise(function (d) { setTimeout(d, 500); }); }, s);
  return p;
}
async function all(p, on) { await p.evaluate(async function (on) { var e = document.querySelector('.pp-read'), b = e.querySelector('button'); if ((e.getAttribute('data-on') === 'all') !== on) b.click(); await new Promise(function (d) { setTimeout(d, 300); }); }, on); }
(async function () {
  var pw; try { pw = require('playwright'); } catch (e) { console.log('SKIP: playwright is not installed'); process.exit(1); } var b = await pw.chromium.launch({ headless: true, args: ['--mute-audio'] });
  for (var w of WINDOWS) for (var st of Object.keys(STATES)) {
    if (arg('-w') && +arg('-w') !== w[0] || arg('-s') && arg('-s') !== st) continue;
    var p = await open(b, w, st);
    for (var on of [false, true]) {
      if (on && await p.evaluate(function () { return document.querySelector('.cc').classList.contains('cc-small'); })) continue; await all(p, on); var M = await measure(p), k = w.join('x') + ' ' + st + (on ? ' All' : ' Main');
      ck(k + ': no text lies on another one or on the drawing, none is cut', M.n > 40 && !M.bad.length, M.bad.join('; ') || M.n + ' texts'); if (SHOTS) await p.screenshot({ path: path.join(SHOTS, k.replace(/ /g, '_') + '.png') });
    }
    await p.close();
  }
  /* THE DUMP OPEN in a small window, after a trip and at 100 % after a turbine trip, US and SI: figure and AUTO share one line (2026-12-31) */
  var dump = function () { return document.querySelector('.cc-tag[data-tag="imsgunuyvon"]').innerText.replace(/\s+/g, ' ').trim(); }, unit = function (u) { document.querySelector('[data-units="' + u + '"]').click(); return new Promise(function (d) { setTimeout(d, 300); }); };
  /* the frame round it: how far from the nearest drawn thing, the condenser on the right, the feed pipe below */
  var room = async function (p) { var f = await p.evaluate(function () { var e = document.querySelector('.cc-tag[data-tag="imsgunuyvon"]'), q = e.getBoundingClientRect(), k = q.width / e.offsetWidth, c = getComputedStyle(e, '::before'), n = parseFloat; return c.content === 'none' ? null : [q.left + n(c.left) * k, q.top + n(c.top) * k, q.right - n(c.right) * k, q.bottom - n(c.bottom) * k]; }); if (!f) return -1; await p.evaluate(bare, true); var g = (await p.screenshot()).toString('base64'), x = await p.evaluate(pixels, { png: g, box: [f] }); await p.evaluate(bare, false); return x[0][0]; };
  STATES.open = [HFP, [{ action: 'scram' }], 20]; STATES.full = [HFP, [{ action: 'trip_turbine' }], 10];
  if (!arg('-w') && !arg('-s')) for (var y of [[1280, 720], [1366, 768]]) for (st of ['open', 'full']) {
    p = await open(b, y, st); var D = [], T = ''; for (var u of ['US', 'SI']) { await p.evaluate(unit, u); M = await measure(p); T = await p.evaluate(dump); D = D.concat(M.bad); if (!M.small || !(st === 'full' ? /100 ?% ?AUTO/ : /[1-9]\d? ?% ?AUTO/).test(T)) D.push('Steam dump reads ' + T); }
    var rm = await room(p); if (rm < 0.3) D.push('the frame of Steam dump stands ' + J(rm) + ' from the drawing');
    ck(y.join('x') + ' dump ' + (st === 'full' ? 'at 100 %' : 'open') + ', US and SI: no text lies on another one or on the drawing, none is cut, its frame touches nothing', !D.length, D.join('; ') || T + ', frame ' + J(rm) + ' px free');
    if (y[0] === 1280 && st === 'full') { await p.addStyleTag({ content: '.cc.pp.cc-small .cc-tag[data-tag="imsgunuyvon"][data-tag][data-tag][data-tag][data-tag] { margin-left: 8px !important; }' }); rm = await room(p); ck('INJECTED Steam dump further right, its frame on the condenser: red', rm >= 0 && rm < 0.3, J(rm)); }
    if (y[0] === 1366 && st === 'open') { await p.addStyleTag({ content: '.cc.pp.cc-small .cc-tag[data-tag="imsgunuyvon"][data-tag][data-tag][data-tag][data-tag] > .cc-copy:not(.pp-st) { grid-area: 2 / 1 / 3 / 5 !important; justify-self: center !important; }' }); M = await measure(p); ck('INJECTED the figure on AUTO, as it was: red', M.bad.some(function (q) { return /AUTO.*both of imsgunuyvon/.test(q); }), M.bad[0]); }
    await p.close();
  }
  /* on a machine with much wider letters (DejaVu, GitHub's Linux) the readings close up: board_ctl.js letters() */
  if (!arg('-w') && !arg('-s')) for (var x of [[[1863, 998], 'late'], [[1366, 768], 'trip'], [[1863, 998], 'late', ['board_ctl.js', ".width > 440;", ".width > 4400;"]]]) {
    p = await open(b, x[0], x[1], x[2], true); await all(p, !(await p.evaluate(function () { return document.querySelector('.cc').classList.contains('cc-small'); }))); M = await measure(p);
    if (x[2]) ck('INJECTED wide letters that do not close up: red', p.changed === 1 && M.bad.length > 0, M.bad[0]); else ck(x[0].join('x') + ' ' + x[1] + ', wide letters: no text lies on another one or on the drawing, none is cut', M.n > 40 && !M.bad.length, M.bad.join('; ') || M.n + ' texts'); await p.close();
  }
  /* each kind of defect is seen, and by the words that say it */
  if (!arg('-w') && !arg('-s')) for (var q of [
    ['the relief tank\'s reading 40 to the right, on the steam generator', ['board_layout.js', 'bdPrtPress: [951.2, 273.2,', 'bdPrtPress: [992.6, 273.2,'], /\(bdPrtPress\) on the drawing/],
    ['the steam of a break before the steam valve level again, over Relief tank', ['board_layout.js', 'lean: -32, L: 74', 'lean: 0, L: 82'], /\(bdPrtPress\) on the drawing/, 'steamline'],
    ['Hydrogen on the line of Containment pressure', ['board_ctl.js', "[802, 237, '', 'containment', [['Hydrogen'", "[802, 222, '', 'containment', [['Hydrogen'"], /\(bdCtmtPress\) on "|on "Containment pressure"/],
    ['Injection pressure at the lower edge', ['board_layout.js', 'ims3w1lj7n6: [1087.5, 765.8,', 'ims3w1lj7n6: [1200, 788,'], /cut by the edge/],
    ['the accumulator\'s valve called only Valve', ['board_ctl.js', "[['Accumulator valve',", "[['Valve',"], /only called "Valve"|two readings are called "Valve"/],
    ['two readings with one name', ['board_ctl.js', "[['Hydrogen',", "[['Air',"], /two readings are called "Air"/]]) {
    p = await open(b, [1863, 998], q[3] || 'power', q[1]); await all(p, true); M = await measure(p); var hit = M.bad.filter(function (x) { return q[2].test(x); }); ck('INJECTED ' + q[0] + ': red', p.changed === 1 && hit.length > 0, p.changed ? hit[0] : 'nothing changed'); await p.close();
  }
  await b.close(); console.log('\nverify_all_readings_ui: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch(function (e) { console.log('FAIL  ' + (e && e.stack || e)); process.exit(1); });
