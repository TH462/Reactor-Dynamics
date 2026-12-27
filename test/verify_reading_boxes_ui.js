/*
 * verify_reading_boxes_ui.js: the box round a main reading of the 1.13 desktop board touches nothing (owner, 2026-12-26: "We just have to make sure the box doesn't intercept other objects.").
 * Measured on the picture, not on tables: with the readings hidden, every pixel that differs from the empty ground is a drawn thing (pipe, machine, vessel, the containment's line, the switch, the gauges). Each box keeps 4 px free
 * to those, to every other reading, name and box, in three windows, with Main and with All; no line of a reading runs through a box that is not its own; the box has room for the longest value.
 * The plate inside the steam generator is no such box. INJECTED: a box pushed onto a pipe -> red.
 * Run: node test/verify_reading_boxes_ui.js [-v: every box and what is nearest to it]
 */
'use strict';
var path = require('path'), URL = 'file://' + path.join(__dirname, '..', 'ui', 'shell.html') + '?engine=pwr2&init=hot_full_power&dev=1', V = process.argv.indexOf('-v') > 0, pass = 0, fail = 0, MIN = 4, LESS = 2.5;
function ck(n, ok, d) { ok ? pass++ : fail++; console.log((ok ? 'PASS' : 'FAIL') + '  ' + n + (d != null ? '   (' + d + ')' : '')); }
/* in the page: the boxes, the other texts, the lines; screen pixels */
function shapes() {
  var st = document.querySelector('.pwr-board-stage:not(.pp-col)'), z = st.getBoundingClientRect().width / 2400, R = function (e) { var r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }, seen = function (e) { var r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width > 0 && c.visibility !== 'hidden' && c.display !== 'none'; };
  var box = [], text = [], line = []; [].forEach.call(st.querySelectorAll('.cc-tag'), function (t) {
    if (!seen(t)) return; var id = t.getAttribute('data-tag'), n = t.getAttribute('title') || id, b = getComputedStyle(t, '::before'), r = R(t);
    if (b.content !== 'none' && (!t.classList.contains('pp-more') || t.classList.contains('vrb'))) { var l = parseFloat(b.left) * z, u = parseFloat(b.top) * z; box.push({ id: id, n: n, r: [r[0] + l, r[1] + u, r[2] - parseFloat(b.right) * z, r[3] - parseFloat(b.bottom) * z], full: [].filter.call(t.children, seen).map(R).every(function (q) { return q[0] >= r[0] - 1 && q[2] <= r[2] + 1; }) }); }
    else [].forEach.call(t.children, function (c) { text.push({ id: id, n: n, r: R(c), gauge: t.classList.contains('pp-in') }); });
  });
  /* the gauges over the reactor have no frame: each scale and each of their texts is a box of its own. Texts of the group keep clear of each other too; a scale may hold its own figure */
  var cl = st.querySelector('.pp-cl'); if (cl) [].forEach.call(cl.querySelectorAll('.pp-ri > *, .pp-w, [data-gauge]'), function (e) { if (!seen(e) || e.textContent === '' && !e.hasAttribute('data-gauge')) return; var g = e.hasAttribute('data-gauge'), r = R(e), h = g ? 0 : (r[3] - r[1]) * 0.18, d = document.createRange(); if (!g) { d.selectNodeContents(e); r = R(d); } box.push({ id: 'rx', rx: g ? 'scale' : 'text', n: 'reactor gauges, ' + (g ? e.getAttribute('data-gauge') : e.textContent), r: [r[0], r[1] + h, r[2], r[3] - h], full: true }); });
  var rx = st.querySelector('.pp-rx:not(.pp-cl)'); if (rx) { var q0 = R(rx); box.push({ id: 'rx', n: 'the reactor group', r: q0, full: [].filter.call(rx.querySelectorAll('.pp-ri > *'), seen).map(R).every(function (q) { return q[0] >= q0[0] && q[2] <= q0[2] && q[1] >= q0[1] - 1 && q[3] <= q0[3] + 1; }) }); }
  [].forEach.call(st.querySelectorAll('.pp-li > *, .cc-tank, .pp-read, .bd-ip-val'), function (e) { if (seen(e) && seen(e.parentNode)) text.push({ n: e.textContent, r: R(e), gauge: !e.closest('.pp-li') || !!e.closest('.pp-head') }); });
  [].forEach.call(st.querySelectorAll('.cc-leads [data-line]'), function (g) { if (getComputedStyle(g).display === 'none') return; var p = g.querySelector('polyline'), m = p.getScreenCTM(), a = p.getAttribute('points').trim().split(/\s+/).map(function (q) { q = q.split(',').map(Number); return [q[0] * m.a + m.e, q[1] * m.d + m.f]; }); line.push({ id: g.getAttribute('data-line'), a: a }); });
  return { box: box, text: text, line: line, z: z, view: R(document.getElementById('viewArea')) };
}
function bare(on) { var e = document.getElementById('vrbBare'); if (e) e.remove(); if (on) { e = document.createElement('style'); e.id = 'vrbBare'; e.textContent = '.pwr-board-stage .cc-tag, .pwr-board-stage .pp-list, .pwr-board-stage .cc-leads, .pwr-board-stage .pp-rx, .pwr-board-stage .cc-tank, .bd-stray-none { visibility: hidden !important; } .pwr-board-stage .pp-li { visibility: hidden !important; } .cc-bldg, .cc-wash { fill: none !important; } *, *::before { animation: none !important; transition: none !important; }'; document.head.appendChild(e); } }
/* in the page: how far each box is from the nearest drawn pixel, up to 14 */
async function pixels(a) {
  var im = new Image(); im.src = 'data:image/png;base64,' + a.png; await im.decode(); var c = document.createElement('canvas'); c.width = im.width; c.height = im.height; var g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); var D = g.getImageData(0, 0, c.width, c.height).data, W = c.width, k = a.k, o = a.ground;
  return a.box.map(function (b) {
    var r = b.map(function (v) { return v * k; }), F = 14 * k, best = [99, 0, 0]; for (var y = Math.floor(r[1] - F); y < r[3] + F; y++) for (var x = Math.floor(r[0] - F); x < r[2] + F; x++) {
      if (x < 0 || y < 0 || x >= W || y >= c.height) continue; var i = (y * W + x) * 4; if (Math.abs(D[i] - o[0]) + Math.abs(D[i + 1] - o[1]) + Math.abs(D[i + 2] - o[2]) < 40) continue;
      var dx = Math.max(r[0] - x - 1, x - r[2], 0), dy = Math.max(r[1] - y - 1, y - r[3], 0), d = Math.hypot(dx, dy) / k; if (d < best[0]) best = [d, Math.round(x / k), Math.round(y / k)]; } return best; });
}
function gap(a, b) { var x = Math.max(a[0] - b[2], b[0] - a[2]), y = Math.max(a[1] - b[3], b[1] - a[3]); return x > 0 && y > 0 ? Math.hypot(x, y) : Math.max(x, y); }
function cuts(p, q, r) { for (var i = 0; i <= 60; i++) { var x = p[0] + (q[0] - p[0]) * i / 60, y = p[1] + (q[1] - p[1]) * i / 60; if (x > r[0] && x < r[2] && y > r[1] && y < r[3]) return true; } return false; }
var J = function (x) { return Math.round(x * 10) / 10; };
(async function () {
  var pw; try { pw = require('playwright'); } catch (e) { console.log('SKIP: playwright is not installed'); process.exit(1); } var b = await pw.chromium.launch({ headless: true, args: ['--mute-audio'] }), low = [99, ''], ONLY = process.argv[process.argv.indexOf('-w') + 1];
  async function look(p, more) {
    var S = await p.evaluate(shapes); await p.evaluate(bare, true); var png = (await p.screenshot()).toString('base64'); var px = await p.evaluate(pixels, { png: png, box: S.box.map(function (q) { return q.r; }), k: 2, ground: await p.evaluate(ground, png) }); await p.evaluate(bare, false);
    return S.box.map(function (q, i) {
      var d = px[i][0], n = 'drawing at ' + px[i].slice(1); S.text.concat(S.box).forEach(function (t) { if (t === q || t.id === q.id && !(q.rx === 'text' && t.rx === 'text')) return; var g = gap(q.r, t.r); if (q.rx && t.rx) g = g < 1 ? g : 99; if (g < d) { d = g; n = t.n; } });
      S.line.forEach(function (l) { for (var j = 1; l.id !== q.id && j < l.a.length; j++) if (cuts(l.a[j - 1], l.a[j], q.r)) { d = -1; n = 'line of ' + l.id; } }); var own = !q.rx && S.line.filter(function (l) { return l.id === q.id; })[0], s = own && own.a[0], at = s && Math.max(q.r[0] - s[0], s[0] - q.r[2], q.r[1] - s[1], s[1] - q.r[3]);
      return { id: q.id, n: q.n, d: d, by: n, full: q.full, foot: !own || Math.abs(at) < 1.5, w: q.r };
    });
  }
  /* the texts themselves against the drawing and each other; a text's rect without the air over and under its letters */
  async function words(p) {
    var S = await p.evaluate(shapes), T = S.text.filter(function (t) { return t.r[2] - t.r[0] > 2 && !t.gauge; }).map(function (t) { var h = t.r[3] - t.r[1]; return { n: t.n, id: t.id, r: [t.r[0], t.r[1] + h * 0.2, t.r[2], t.r[3] - h * 0.2] }; }); await p.evaluate(bare, true); var png = (await p.screenshot()).toString('base64'), px = await p.evaluate(pixels, { png: png, box: T.map(function (q) { return q.r; }), k: 2, ground: await p.evaluate(ground, png) }); await p.evaluate(bare, false);
    return T.map(function (q, i) { var d = px[i][0], at = px[i].slice(1).join(); T.forEach(function (t, j) { if (j === i) return; var g = gap(q.r, t.r); if (g < d) { d = g; at = t.n; } }); return { n: q.n, id: q.id, d: d, at: at }; }).sort(function (a, b) { return a.d - b.d; });
  }
  function ground(png) { return new Promise(function (ok) { var im = new Image(); im.onload = function () { var c = document.createElement('canvas'); c.width = im.width; c.height = im.height; var g = c.getContext('2d'); g.drawImage(im, 0, 0); var D = g.getImageData(0, 0, im.width, Math.round(im.height * 0.7)).data, H = {}, best = 0, col; for (var i = 0; i < D.length; i += 44) { if ((i / 4) % im.width > im.width * 0.55) continue; var k = D[i] + ',' + D[i + 1] + ',' + D[i + 2]; H[k] = (H[k] || 0) + 1; if (H[k] > best) { best = H[k]; col = k; } } ok(col.split(',').map(Number)); }; im.src = 'data:image/png;base64,' + png; }); }
  for (var w of [[1863, 998], [1366, 768], [2560, 1300]]) {
    if (process.argv.indexOf('-w') > 0 && +ONLY !== w[0]) continue;
    var c = await b.newContext({ viewport: { width: w[0], height: w[1] }, deviceScaleFactor: 2 }), p = await c.newPage(), nm = w.join('x'); await p.goto(URL); await p.waitForTimeout(1500);
    await p.evaluate(async function () { [].forEach.call(document.querySelectorAll('.mission-overlay'), function (o) { o.hidden = true; }); var s = RD.__dev.service(); s.stop(); s.attentionStops = false; s._broadcast(s._assembleWithInstructor()); }); await p.waitForTimeout(500);
    for (var m of [0, 1]) {
      if (m && await p.evaluate(function () { return document.querySelectorAll('.pp-read button')[1].getAttribute('aria-disabled') === 'true'; })) continue;
      await p.evaluate(function (i) { document.querySelectorAll('.pp-read button')[i].click(); }, m); await p.waitForTimeout(250); var L = await look(p), k = nm + (m ? ' All' : ' Main'); L.sort(function (a, q) { return a.d - q.d; }); L.forEach(function (q) { if (q.d < low[0]) low = [q.d, k + ', ' + q.n]; if (V) console.log('      ' + J(q.d) + '  ' + q.n + '  <- ' + q.by + '  ' + q.w.map(Math.round)); });
      ck(k + ': every box has ' + MIN + ' px free', L.length > 7 && L.every(function (q) { return q.d >= MIN - 0.05; }), L.filter(function (q) { return q.d < MIN - 0.05; }).map(function (q) { return q.n + ' ' + J(q.d) + ' ' + q.by; }).join('; ') || L.length + ' boxes, least ' + J(L[0].d) + ', ' + L[0].n);
      ck(k + ': each line starts at its own box, and its text stands inside', L.every(function (q) { return q.foot && q.full; }), L.filter(function (q) { return !q.foot || !q.full; }).map(function (q) { return q.n; }).join(', '));
    }
    /* A SECONDARY READING OUT OF ITS RANGE has a box too: each in turn, with all the others drawn, and with Main where All is not offered. And no secondary text lies on a pipe or a machine */
    var ids = await p.evaluate(function () { return [].filter.call(document.querySelectorAll('.pwr-board-stage:not(.pp-col) .cc-tag.pp-more:not(.pp-in)'), function (t) { return t.getBoundingClientRect().width > 0; }).map(function (t) { return t.getAttribute('data-tag'); }); }), odd = [];
    for (var id of ids) { await p.evaluate(function (i) { document.querySelectorAll('.pp-more.vrb').forEach(function (e) { e.classList.remove('vrb', 'pp-odd'); }); document.querySelector('.pp-more[data-tag="' + i + '"]').classList.add('vrb', 'pp-odd'); }, id); var q0 = (await look(p, true)).filter(function (q) { return q.id === id; })[0]; if (q0) odd.push(q0); }
    if (ids.length) { odd.sort(function (a, q) { return a.d - q.d; }); if (V) odd.forEach(function (q) { console.log('   ~  ' + J(q.d) + '  ' + q.n + '  <- ' + q.by + '  ' + q.w.map(Math.round)); });
      ck(nm + ': the box of each secondary reading has ' + LESS + ' px free', odd.length === ids.length && odd.every(function (q) { return q.d >= LESS - 0.05; }), odd.filter(function (q) { return q.d < LESS - 0.05; }).map(function (q) { return q.n + ' ' + J(q.d) + ' ' + q.by; }).join('; ') || odd.length + ' boxes, least ' + J(odd[0].d) + ', ' + odd[0].n);
      await p.evaluate(function () { document.querySelectorAll('.pp-more.vrb').forEach(function (e) { e.classList.remove('vrb', 'pp-odd'); }); }); var X = await words(p); if (V) X.slice(0, 12).forEach(function (q) { console.log('   t  ' + J(q.d) + '  ' + q.n + ' at ' + q.at); });
      ck(nm + ': no secondary text lies on a pipe, a machine or another text', X.length > 20 && X[0].d >= 1, X.filter(function (q) { return q.d < 1; }).map(function (q) { return q.n + ' ' + J(q.d) + ' at ' + q.at; }).join('; ') || X.length + ' texts, least ' + J(X[0].d) + ', ' + X[0].n); }
    if (w[0] !== 1366) {   // the word of a control that is not in its ordinary state stands with Main too, in the box of its reading, and that has room as well
      var word = await p.evaluate(async function () { document.querySelectorAll('.pp-read button')[0].click(); ['imro900yzeq', 'imro96ei9hd', 'imrprbi6ui1', 'bdAdvMan', 'imrmtin8wm3', 'imrmssoa137'].forEach(function (i) { document.querySelector('[data-item="' + i + '"] button').click(); }); var s = RD.__dev.service(); for (var i = 0; i < 20; i++) s.advanceCycles(1); s._broadcast(s._assembleWithInstructor()); await new Promise(function (ok) { setTimeout(ok, 400); });
        var L = [].filter.call(document.querySelectorAll('.pp-more.pp-odd'), function (e) { return e.getBoundingClientRect().width > 0; }); L.forEach(function (e) { e.classList.add('vrb'); }); return L.map(function (e) { return e.textContent; }); });
      var Lw = (await look(p)).sort(function (a, q) { return a.d - q.d; }); ck(nm + ' Main: six controls out of AUTO, each with its word at its reading, and room round each box', ['Spray', 'Heaters', 'Charging', 'To air', 'Letdown', 'Auxiliary feed'].every(function (n) { return word.some(function (t) { return t.indexOf(n) === 0 && /(MAN|SHUT|SECURED)$/.test(t); }); }) && Lw[0].d >= LESS - 0.05, word.join('; ') + '; least ' + J(Lw[0].d) + ' ' + Lw[0].n + ' ' + Lw[0].by);
      if (w[0] === 1863) { await p.evaluate(function () { document.querySelector('[data-tag="imsgt6qmdgx"] .pp-st .cc-n').textContent = 'MANUAL BY HAND'; }); var Iw = (await look(p)).filter(function (q) { return q.id === 'imsgt6qmdgx'; })[0]; ck('INJECTED: a longer word at the spray runs into the steam generator and is found', Iw.d < LESS, J(Iw.d)); }
      await p.goto(URL); await p.waitForTimeout(1500); await p.evaluate(async function () { [].forEach.call(document.querySelectorAll('.mission-overlay'), function (o) { o.hidden = true; }); var s = RD.__dev.service(); s.stop(); s._broadcast(s._assembleWithInstructor()); document.querySelectorAll('.pp-read button')[1].click(); }); await p.waitForTimeout(400);
    }
    if (w[0] === 1863) { await p.evaluate(function () { var t = document.querySelector('[data-tag="imsgti1p0rm"]'); t.classList.add('vrb', 'pp-odd'); t.style.top = parseFloat(t.style.top) - 6 + 'px'; }); var K = (await look(p)).filter(function (q) { return q.id === 'imsgti1p0rm'; })[0]; await p.evaluate(function () { var t = document.querySelector('[data-tag="imsgti1p0rm"]'); t.classList.remove('vrb', 'pp-odd'); });
      var Kw = (await words(p)).filter(function (q) { return q.id === 'imsgti1p0rm'; }); ck('INJECTED: Charging, a secondary reading, pushed up onto its pipe is found, its box and its text', !!K && K.d < LESS && Kw.some(function (q) { return q.d < 1; }), [K && J(K.d), Kw.map(function (q) { return J(q.d); })]); }
    if (w[0] === 1863) { await p.evaluate(function () { document.querySelector('.pp-rod-c').style.left = '40px'; }); var Rr = (await look(p)).filter(function (q) { return q.id === 'rx' && q.d < MIN; }); await p.evaluate(function () { document.querySelector('.pp-rod-c').style.left = '4px'; }); ck('INJECTED: the number of the control rods moved over the one of the shutdown rods is found', Rr.length > 0, Rr.map(function (q) { return q.n; }).join(', ')); }
    if (w[0] === 1863) { await p.evaluate(function () { var t = document.querySelector('[data-tag="imrr4g29a7c"]'); t.style.top = parseFloat(t.style.top) - 14 + 'px'; }); var I = (await look(p)).filter(function (q) { return q.id === 'imrr4g29a7c'; })[0]; ck('INJECTED: the Cold leg box pushed up onto its pipe is found', !!I && I.d < MIN, J(I.d)); }
    await c.close();
  }
  await b.close(); console.log('least gap ' + J(low[0]) + ' px, ' + low[1]); console.log('RESULT: ' + pass + '/' + (pass + fail) + ' passed'); process.exit(fail ? 1 : 0);
})().catch(function (e) { console.log('FAIL  ' + e.stack); process.exit(1); });
