/* verify_warp_frame.js: the time warp frame, its tab, and the walkthrough's two-second warning, read off the rendered page.
 *
 *   Owner, 2026-12-22: "it's not obvious when the plant is in time warp, especially during a walk-through and that it could be a little
 *   disconcerting when the plant automatically fast forwards"; "it could be dashed and the dashes could get bigger and move faster the faster
 *   the time warp is going"; "could you make them gray so that they don't distract quite as much?"
 *
 * The frame is graded against the approved table (typed here, from the approved demo) and against the service's own clock. The walkthrough
 * checks run fixture steps through the real checklist, and the last one plays pwr_cooldown step 1 with the BORON box.
 *
 * Run: node test/verify_warp_frame.js [--inject=<name>]     An injection run exits 0 only when the gate CAUGHT it.
 * (NODE_PATH must reach playwright.) */
'use strict';
/* 5 px outside on every side; on the new board the left side begins inside, at the drawing (owner, 2026-12-27; where exactly: verify_left_charts_ui WARP) */
function gapOk(g) { return /^(5|-\d+),5,5,5$/.test(g); }
var path = require('path'), http = require('http'), fs = require('fs');
var ROOT = path.join(__dirname, '..');
var INJ = (process.argv.filter(function (a) { return a.indexOf('--inject=') === 0; })[0] || '').slice(9);
var A = '/ui/app.js', F = '/ui/warp_frame.js', C = '/ui/warp_frame.css', H = '/ui/shell.css', AR = '/ui/diagram/board/pwr_arcade_board.js';
var INJECTS = {
  levels:   { file: F, from: '600: [4, 72, 112, 0.86]', to: '600: [4, 36, 64, 1.0]' },
  colour:   { file: C, from: '90deg, #73828f 0', to: '90deg, #dfe9f0 0' },
  reverse:  { file: C, from: '.wf-b { bottom: 0; animation: wfX var(--wf-s) linear infinite reverse; }', to: '.wf-b { bottom: 0; animation: wfX var(--wf-s) linear infinite; }' },
  layout:   { file: C, from: '@keyframes wfX { to { transform: translateX(var(--wf-p)); } }', to: '@keyframes wfX { to { margin-left: var(--wf-p); } }' },
  twonums:  { file: A, from: "? 'Running at ' + _badgeRate.toLocaleString()", to: "? 'Running at ' + budgetShownRate(_badgeRate)" },
  slow:     { file: F, from: "el.classList.toggle('wf-still'", to: "el.classList.toggle('wf-none'" },
  toponly:  { file: C, from: '.warp-frame.wf-still i { animation: none;', to: '.warp-frame.wf-still .wf-r, .warp-frame.wf-still .wf-b, .warp-frame.wf-still .wf-l { display: none; } .warp-frame.wf-still i { animation: none;' },
  behind:   { file: C, from: '.warp-frame.wf-still { z-index: auto;', to: '.warp-frame.wf-still { z-index: -1;' },
  screen:   { file: C, from: '.warp-frame { position: absolute; inset: -5px;', to: '.warp-frame { position: fixed; inset: 0;' },
  over:     { file: C, from: 'position: absolute; inset: -5px;', to: 'position: absolute; inset: 0;' },
  still:    { file: C, from: '.warp-frame, .warp-frame i { animation: none; }', to: '' },
  clicks:   { file: C, from: 'pointer-events: none; overflow', to: 'overflow' },
  paused:   { file: A, from: 'RD.WarpFrame.set(0); warpTab(null); return;', to: '' },
  tall:     { file: H, from: 'padding: 0 16px; height: 16px; line-height: 16px;\n  background: #73828f', to: 'padding: 0 16px; height: 24px; line-height: 24px;\n  background: #73828f' },
  nowarn:   { file: A, from: 'WARP_ASK_MS = 2000', to: 'WARP_ASK_MS = 0' },
  stay:     { file: A, from: 'if (warpStay && want > cur) return;', to: '' },
  stayall:  { file: A, from: 'if (warpStay && !warpSame(warpStay, s)) warpStay = null;', to: '' },
  askstale: { file: A, from: 'cklAutoSpeed(s, warpSame(was, s) ? was : null);', to: 'warpAsk = was; cklAutoSpeed(s, was); if (was) warpAsk = was;' },
  askpause: { file: A, from: 'if (idle) { cklAuto.key = null; return; }', to: 'if (idle) { cklAuto.key = null; warpAsk = asked; return; }' },
  reading:  { file: A, from: 'return id ? s.instruments[id]', to: 'return id ? s.true_state[e.p]' },
  anyrow:   { file: A, from: ' || e.cmd || e.hold_s || e.still_s) return null;', to: ') return null;' },
  until:    { file: A, from: 'out.ends = !!accs[h].act_first', to: 'out.ends = true || !!accs[h].act_first' },
  dip:      { file: A, from: 'ach = nowW - _rate.t0 < 4000 ? req : _rate.avg;', to: '' },
  claim:    { file: A, from: "return _shownReq === rate && _badgeRate < rate ? 'Running at '", to: "return false ? 'Running at '" },
  cardkey:  { file: A, from: "warpAsk ? 'ask' + warpAsk.want : '',", to: '' },
  staywatch: { file: A, from: '!otherStop && !warpStay && want', to: '!otherStop && want' },
  early:    { file: A, from: 'wdFast.fast && !warpAsk && p.lead_fast', to: 'wdFast.fast && p.lead_fast' },
  noraise:  { file: A, from: 'if (was && !warpAsk && service.timeAcceleration === 1) wdFast.fast = false;', to: '' },
  mean:     { file: A, from: 'if (e.mean_s) return out;', to: '' },
  cut:      { file: F, from: 'if (now && !easing) ease(); return;', to: 'if (now) off(); return;' },
  askwhy:   { file: A, from: "(warpAsk.why || '') + 'Speeding", to: "'Speeding" },
  why:      { file: A, from: 'warpWhy = warpNote.text;', to: '' },
  rewound:  { file: A, from: 'if (back) { warpRun = null; warpEnd = null; RD.WarpFrame.set(0); }', to: '' },
  wide:     { file: A, from: '* 1.03 <= room', to: '* 0 <= room' },
  chatter:  { file: A, from: "say = 'Time warp ' + rate + '×';", to: 'say = forms[0];' },
  askpress: { file: A, from: 'cklAuto.over = cklAutoKey(latest);', to: 'cklAuto.over = cklAutoKey(latest); var keyWas = cklAuto.key; setTimeout(function () { cklAuto.key = keyWas; }, 0);' },
  overrate: { file: A, from: 'if (shown > req) shown = req;', to: '' },
  staleover: { file: A, from: 'cklAuto.key = null; cklAuto.over = null; cklAuto.back = 0; cklAuto.drop = null; }', to: '}' },
  nomix:    { file: F, from: 'MIX_MS = 500', to: 'MIX_MS = 0' },
  mixstay:  { file: F, from: 'mix.push(setTimeout(clear, ms));', to: '' },
  mixcalm:  { file: F, from: "|| (g.matchMedia && g.matchMedia('(prefers-reduced-motion: reduce)').matches)", to: '' },
  arcade:   { file: AR, from: 'if (RD.WarpFrame) RD.WarpFrame.set(run ? acc : 0);', to: '' }
};
var J = INJ ? INJECTS[INJ] : null;
if (INJ && (!J || fs.readFileSync(path.join(ROOT, J.file), 'utf8').indexOf(J.from) < 0)) { console.error('--inject=' + INJ + ': unknown, or its anchor is gone. Re-point it.'); process.exit(2); }
var nPass = 0, nFail = 0;
function ck(name, ok, note) { if (ok) nPass++; else nFail++; console.log((ok ? '  PASS  ' : '  FAIL  ') + name + (note != null ? '  : ' + (typeof note === 'string' ? note : JSON.stringify(note)) : '')); }
var MIME = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json' };
function serve() {
  return new Promise(function (res) {
    var s = http.createServer(function (q, r) {
      var u = decodeURIComponent(q.url.split('?')[0]), fp = path.join(ROOT, u);
      if (!fp.startsWith(ROOT) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { r.writeHead(404); r.end(); return; }
      r.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' });
      r.end(J && u === J.file ? fs.readFileSync(fp, 'utf8').replace(J.from, J.to) : fs.readFileSync(fp));
    });
    s.listen(0, '127.0.0.1', function () { res(s); });
  });
}
/* the approved demo's table: speed -> thickness / dash / period / seconds a period */
var WANT = { 5: '2px/14px/36px/1.8s', 10: '2px/18px/42px/1.3s', 60: '3px/36px/64px/1s', 600: '4px/72px/112px/0.86s', 3600: '5px/130px/180px/0.69s' };
var KIT = function () {
  function g(i) { return document.getElementById(i); }
  window.__w = {
    svc: function () { return RD.__dev.service(); },
    read: function () {
      var s = RD.__dev.service(), f = g('warpFrame'), t = g('warpTab'), r = t.getBoundingClientRect(), v = g('viewArea').getBoundingClientRect(), i = f.querySelector('.wf-t');
      return { rate: s.timeAcceleration, run: s.running, sim: s.simTime, wall: performance.now(),
        frame: f.hidden ? null : ['w', 'd', 'p', 's'].map(function (k) { return i.style.getPropertyValue('--wf-' + k); }).join('/'),
        gap: f.hidden ? null : (function () { var q = f.getBoundingClientRect(); return [v.left - q.left, v.top - q.top, q.right - v.right, q.bottom - v.bottom].map(function (n) { return +n.toFixed(1); }).join(); })(),
        px: f.hidden ? 0 : i.getBoundingClientRect().height, tab: t.hidden ? null : g('warpTabText').textContent, btn: !t.hidden && !g('warpStay').hidden,
        say: g('warpSay').textContent, info: g('warpInfo').textContent, bottom: r.bottom, inside: t.hidden || (r.left >= v.left - 0.5 && r.right <= v.right + 0.5) };
    },
    tile: function (id) { return document.querySelector('[data-item="' + id + '"]').innerText.replace(/\s+/g, ' '); },
    play: function (steps) {
      var P = RD.MANUAL_PROCEDURES.pwr2.filter(function (x) { return x.id !== 'zz_warp'; }); RD.MANUAL_PROCEDURES.pwr2 = P;
      P.push({ id: 'zz_warp', category: 'control', manual_ref: 'ZZ-20', title: 'Warp probe', purpose: 'Fixture.', from: 'hot_full_power', steps: RD.BoardWords.walk([{ steps: steps }])[0].steps });   /* a fixture is written in the texts' names and turned, as the shipped ones are, to those of the board drawn */
      RD.__dev.service().handleCommand({ action: 'set_speed', value: 1 });
      RD.__dev.service().handleCommand({ action: 'start_checklist', procedure_id: 'zz_warp' });
    },
    meet: function (i) { RD.__dev.service().instructor.checklist.accsState[i].met = true; },
    hits: function () {
      var f = g('warpFrame'), t = g('warpTab').getBoundingClientRect(), out = [], W = f.getBoundingClientRect(), vw = g('viewArea').getBoundingClientRect(), w = f.hidden ? 0 : f.querySelector('.wf-t').getBoundingClientRect().height;
      var bars = f.hidden ? [] : [[W.left, W.top, W.right, W.top + w], [W.right - w, W.top, W.right, W.bottom], [W.left, W.bottom - w, W.right, W.bottom], [W.left, W.top, W.left + w, W.bottom]];
      [].forEach.call(document.querySelectorAll('[data-item], .sbd-tile, #scannerPanel, .strip-chart, .alarm-panel, .sim-controls, #viewArea button, .app button, .app input, .alarm-tile, #clock, #ffRate, #instructorCard'), function (e) {
        var q = e.getBoundingClientRect(), n = e.getAttribute('data-item') || e.id || e.className; if (!q.width || !q.height || e.closest('#warpTab') || q.top >= innerHeight || q.left >= innerWidth) return;
        if (q.left < t.right && q.right > t.left && q.top < t.bottom && q.bottom > t.top) hitIn(e, q, 'tab/' + n);
        var c = e.closest('#viewArea') ? { left: Math.max(q.left, vw.left), top: Math.max(q.top, vw.top), right: Math.min(q.right, vw.right), bottom: Math.min(q.bottom, vw.bottom) } : q;   /* the board clips what runs off it */
        if (bars.some(function (b) { return c.left < b[2] - 0.5 && c.right > b[0] + 0.5 && c.top < b[3] - 0.5 && c.bottom > b[1] + 0.5; })) hitIn(e, q, 'edge/' + n);
      });
      function hitIn(e, q, n) { var o = e.closest('#viewArea'); if (o) { var v = o.getBoundingClientRect(); if (q.top < v.top || q.left < v.left || q.right > v.right) return; } out.push(n); }   /* the board clips what runs off it */
      return out;
    }
  };
};
/* the share of each side of the frame painted in the dash gray, off a screenshot: top, right, bottom, left */
async function sides(page) {
  var shot = (await page.screenshot()).toString('base64');
  return page.evaluate(async function (b64) {
    var f = document.getElementById('warpFrame'), q = f.getBoundingClientRect(), im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode();
    var c = document.createElement('canvas'); c.width = im.width; c.height = im.height; var x = c.getContext('2d'); x.drawImage(im, 0, 0);
    function gray(l, t, w, h) { var d = x.getImageData(Math.round(l), Math.round(t), Math.round(w), Math.round(h)).data, n = 0; for (var i = 0; i < d.length; i += 4) if (Math.abs(d[i] - 0x73) < 9 && Math.abs(d[i + 1] - 0x82) < 9 && Math.abs(d[i + 2] - 0x8f) < 9) n++; return Math.round(400 * n / d.length); }
    var t = f.querySelector('.wf-t');
    return { d: t.style.getPropertyValue('--wf-d'), live: f.getAnimations({ subtree: true }).length, layer: getComputedStyle(t).willChange, gray: [gray(q.left, q.top, q.width, 1), gray(q.right - 1, q.top, 1, q.height), gray(q.left, q.bottom - 1, q.width, 1), gray(q.left, q.top, 1, q.height)] };
  }, shot);
}
/* moving dashes: the mean of four pictures. A dash is up to 130 px long, so one picture of a short side holds one more or one less: 87 against 86 on GitHub (2026-12-30), 63 to 80 on the Mac. A side that is not drawn stays 0 */
async function sidesMoving(page) { var a = []; for (var i = 0; i < 4; i++) { a.push(await sides(page)); await page.waitForTimeout(130); } return Object.assign(a[0], { gray: a[0].gray.map(function (_, j) { return Math.round(a.reduce(function (n, s) { return n + s.gray[j]; }, 0) / 4); }) }); }
function near(a, b, tol) { return Math.abs(a - b) <= tol; }
(async function () {
  var server = await serve(), root = 'http://127.0.0.1:' + server.address().port + '/ui/', base = root + 'shell.html?engine=pwr2&dev=1';
  var browser = await require('playwright').chromium.launch({ headless: true });
  var page, errs = [];
  async function open(opts, url) {
    var ctx = await browser.newContext(Object.assign({ viewport: { width: 1600, height: 1000 } }, opts || {}));
    page = await ctx.newPage(); page.on('pageerror', function (e) { errs.push(e.message); });
    await page.goto(url || base); await page.waitForSelector('#mainMenuBtn', { state: 'attached' }); await page.waitForTimeout(700);   // on an upright phone the button is in the Menu panel
    if (await page.isVisible('#missionOverlay')) await page.click('#missionClose');
    await page.evaluate(KIT); return ctx;
  }
  function read() { return page.evaluate(function () { return window.__w.read(); }); }
  function wait(ms) { return page.waitForTimeout(ms); }
  function press(v) { return page.evaluate(function (v) { document.querySelector('#speed [data-speed="' + v + '"]').click(); }, v); }
  /* the first reading that passes, or the last one taken */
  async function until(fn, ms) { var t0 = Date.now(), r; do { r = await read(); if (fn(r)) return r; await wait(40); } while (Date.now() - t0 < ms); return Object.assign(r, { timeout: true }); }
  /* Continue lights a paint after the step is met */
  async function cont() { await page.waitForSelector('#cklRun [data-ckl-check]:not([disabled])', { state: 'attached', timeout: 8000 }); await page.evaluate(function () { document.querySelector('#cklRun [data-ckl-check]').click(); }); }
  function play(steps) { return page.evaluate(function (s) { window.__w.play(s); }, steps); }
  function step(accs, more) { return Object.assign({ text: 'Wait.', control: '(observe)', hold: 600, wait_first: true, wait_hint: false, cmd: { action: 'set_pressure_setpoint', mpa: 15.41 }, accs: accs }, more || {}); }
  var P2400 = { p: 'pressure_mpa', op: '>', v: 16.55, label: 'Primary pressure above 2400 psi', wait_speed: 600 };
  var T500 = { p: 'tavg_c', op: '<', v: 260, label: 'Coolant temp below 500 °F (260 °C), then wait', wait_speed: 600 };
  var ASK = 'Speeding up to 600× until PRIMARY PRESSURE is above 2400 psi';
  try {
    /* ================ the frame */
    for (var vp of [[1600, 1000], [1366, 768], [2391, 1293]]) {
      var at = vp.join('x') + ': ', ctx = await open({ viewport: { width: vp[0], height: vp[1] } }), got = {}, hits = [], idle = await read();
      ck(at + 'at 1× there is no frame and no tab', idle.rate === 1 && idle.run && !idle.frame && idle.tab == null, [idle.frame, idle.tab]);
      for (var v of [5, 10, 60, 600, 3600]) {
        await press(v); var r = await until(function (x) { return x.rate === v && x.frame === WANT[v]; }, 2500); await wait(150);
        got[v] = [r.rate, r.frame, r.px, (await read()).tab]; hits = hits.concat(await page.evaluate(function () { return window.__w.hits(); }));
        if (v === 3600) hits = hits.concat(await page.evaluate(function () { var q = document.getElementById('warpFrame').getBoundingClientRect(); return [[q.left + 2, 300], [q.right - 2, 300], [300, q.top + 2], [300, q.bottom - 2]].filter(function (p) { var e = document.elementFromPoint(p[0], p[1]); return e && e.closest('.warp-frame, .warp-tab'); }).map(function (p) { return 'click ' + p; }); }));
      }
      ck(at + 'each speed draws the approved thickness, dash, period and pace', [5, 10, 60, 600, 3600].every(function (v) { return got[v][0] === v && got[v][1] === WANT[v] && got[v][2] === parseFloat(WANT[v]); }), got);
      ck(at + 'the tab gives the speed and the plant time passed at every speed', [5, 10, 60, 600, 3600].every(function (v) { return new RegExp('^(' + v + '×|Running at [\\d,]+× \\(' + v + '× asked\\)) · [\\dh min]+s? of plant time passed$').test(got[v][3]); }), [got[5][3], got[3600][3]]);
      ck(at + 'frame and tab cover no reading, control or alarm and take no clicks', hits.length === 0, hits.slice(0, 5));
      await wait(500); var sd = await sidesMoving(page), r3 = await read();
      ck(at + 'the frame lies 5 px outside the diagram, and all four sides are drawn (owner, 2026-12-23: "only visible on the top")', gapOk(r3.gap) && sd.gray.every(function (g) { return near(g, 72, 14); }), [r3.gap, sd.gray]);
      if (vp[0] === 1366) {   /* the bottom strip dragged larger, by its own bar */
        var bar = await page.evaluate(function () { var q = document.querySelector('.bd-split-h').getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]; }), v0 = await page.evaluate(function () { return document.getElementById('viewArea').offsetHeight; });
        await page.mouse.move(bar[0], bar[1]); await page.mouse.down(); await page.mouse.move(bar[0], bar[1] - 90, { steps: 6 }); await page.mouse.up(); await wait(500);
        var v1 = await page.evaluate(function () { return document.getElementById('viewArea').offsetHeight; }), dr = await sidesMoving(page), r4 = await read(), hh = await page.evaluate(function () { return window.__w.hits(); });
        ck(at + 'the bottom strip dragged larger by its bar: the frame follows the diagram, four sides, covering nothing', v1 < v0 - 50 && gapOk(r4.gap) && dr.gray.every(function (g) { return near(g, 72, 16); }) && !hh.length, [v0, v1, r4.gap, dr.gray, hh.slice(0, 4)]);
      }
      if (vp[0] === 1600) {
        var mv = await page.evaluate(function () {
          var f = document.getElementById('warpFrame'), o = {}, st = [].slice.call(f.children); st.forEach(function (i) { i.style.setProperty('--wf-s', '1000s'); });   /* slow enough that two readings never straddle the loop */
          function pos() { var q = {}; ['t', 'r', 'b', 'l'].forEach(function (k) { var b = f.querySelector('.wf-' + k).getBoundingClientRect(); q[k] = k === 't' || k === 'b' ? b.left : b.top; }); return q; }
          return new Promise(function (res) { setTimeout(function () { var a = pos(); setTimeout(function () { var b = pos(); ['t', 'r', 'b', 'l'].forEach(function (k) { o[k] = b[k] - a[k]; });
            o.props = [].concat.apply([], [].map.call(f.querySelectorAll('i'), function (i) { return i.getAnimations().map(function (n) { return Object.keys(n.effect.getKeyframes()[1]).filter(function (k) { return !/offset|easing|composite/i.test(k); }).join(); }); })).join('|');
            o.bg = getComputedStyle(f.querySelector('.wf-t')).backgroundImage; st.forEach(function (i) { i.style.setProperty('--wf-s', '.69s'); }); res(o); }, 600); }, 60); });
        });
        ck('the dashes run clockwise, by transform alone, in gray', mv.t > 0 && mv.r > 0 && mv.b < 0 && mv.l < 0 && mv.props === 'transform|transform|transform|transform' && /rgb\(115, 130, 143\)/.test(mv.bg), [mv.t, mv.r, mv.b, mv.l, mv.props]);
      }
      /* the end: the clock at once, the drawing over a second, the words for three more */
      var b0 = await read(); await press(1);
      var e0 = await until(function (x) { return x.rate === 1 && /^Back/.test(x.tab || ''); }, 1500), seen = [], rates = [], x;
      do { x = await read(); seen.push(x.frame); rates.push(x.rate); await wait(30); } while (x.wall - e0.wall < 1500);
      var steps = seen.filter(function (f, i) { return f && f !== seen[i - 1]; }), dash = steps.map(function (f) { return parseFloat(f.split('/')[1]); });
      var lastF = seen.lastIndexOf(seen.filter(Boolean).pop()) * 1500 / seen.length, gone = await until(function (y) { return y.tab == null; }, 4000);
      ck(at + 'back to 1×: the clock drops at once and only the drawing eases, shorter each time, for about a second', rates.every(function (q) { return q === 1; }) && steps.length >= 3 && dash.every(function (d, i) { return !i || d < dash[i - 1]; }) && lastF > 600 && lastF < 1300, [steps.length, dash, Math.round(lastF)]);
      ck(at + 'then the tab says so for three seconds more', /^Back to 1×\. (\d+ h( \d+ min)?|\d+ min|\d+ s) of plant time passed\.$/.test(e0.tab) && !gone.timeout && near(gone.wall - e0.wall, 4000, 500), [e0.tab, Math.round(gone.wall - e0.wall)]);
      ck(at + 'the plant time it gives is the time the clock ran', (function () { var h = /(\d+) h/.exec(e0.tab), m = /(\d+) min/.exec(e0.tab), c = /(\d+) s of/.exec(e0.tab);   // seconds: a slow machine gets less than two minutes (rc31 on GitHub: 96 s)
        return near((h ? +h[1] * 60 : 0) + (m ? +m[1] : 0) + (c ? c[1] / 60 : 0), (e0.sim - idle.sim) / 60, 2); })(), [e0.tab, Math.round((e0.sim - idle.sim) / 60)]);
      /* a pause */
      await press(600); await until(function (y) { return y.frame; }, 2000); await page.click('#playBtn'); await wait(60);
      var pz = await read(); await page.click('#playBtn'); await wait(400); var rz = await read();
      ck(at + 'a pause takes frame and tab away at once; playing on at 1× brings neither back', !pz.run && !pz.frame && pz.tab == null && rz.rate === 1 && !rz.frame && rz.tab == null, [pz.frame, pz.tab, rz.tab]);
      /* the plant stops it */
      await press(600); await until(function (y) { return y.frame; }, 2000); await wait(300);
      await page.evaluate(function () { window.__w.svc().handleCommand({ action: 'scram' }); });
      var sc = await until(function (y) { return y.rate === 1 && /^Back/.test(y.tab || ''); }, 8000);
      ck(at + 'a reactor trip names itself on the tab, the same reason as the line under the speed buttons', /^Back to 1×\. Reactor trip\. [\dhmins ]+ of plant time passed\.$/.test(sc.tab) && /reactor trip/.test(sc.info), [sc.tab, sc.info]);
      await ctx.close();
    }
    /* ================ from one speed to the next (owner, 2026-12-27: "Can we add smooth transitions between the warp speeds when changing?") */
    function change(a, z) { return page.evaluate(function (q) { return new Promise(function (res) {
      function hit(v) { document.querySelector('#speed [data-speed="' + v + '"]').click(); } hit(q[0]);
      setTimeout(function () { var f = document.getElementById('warpFrame'), box = function () { var r = document.getElementById('viewArea').getBoundingClientRect(), w = f.getBoundingClientRect(); return [r.left, r.top, r.width, r.height, w.left, w.top, w.width, w.height].map(Math.round).join(); }, b0 = box(), o = { first: f.children.length, both: 0, mid: 0, dash: {}, box: 1, end: null, clock: null }, pos = [{}, {}], t0 = performance.now(); hit(q[1]); o.clock = RD.__dev.service().timeAcceleration;
        (function tick() { var t = performance.now() - t0, L = [].slice.call(f.querySelectorAll('.wf-t')), A = L.map(function (e) { return +getComputedStyle(e).opacity; }); o.dash[Math.round(parseFloat(L[0].style.getPropertyValue('--wf-d')))] = 1; if (box() !== b0) o.box = 0;
          if (L.length > 1) { o.both++; pos[0][getComputedStyle(L[0]).transform] = pos[1][getComputedStyle(L[1]).transform] = 1; } if (L.length === 2 && A.every(function (n) { return n > 0.15 && n < 0.85; }) && Math.abs(A[0] + A[1] - 1) < 0.08) o.mid++;
          if (L.length === 1 && o.both && o.end == null) o.end = Math.round(t); if (t < 1100) requestAnimationFrame(tick); else { o.left = f.children.length; o.moved = pos.map(function (p) { return Object.keys(p).length; }); o.fades = f.getAnimations({ subtree: true }).filter(function (n) { return n.animationName !== 'wfX' && n.animationName !== 'wfY'; }).length; o.dash = Object.keys(o.dash).map(Number); res(o); } })(); }, 900); }); }, [a, z]); }
    ctx = await open(); var c10 = await change(10, 600), c60 = await change(600, 60);
    ck('from 10× to 600× and back to 60×: the clock at once, the old dashes fade into the new ones for half a second, both moving, nothing else moves, nothing stays behind', [c10, c60].every(function (c, i) { return c.clock === [600, 60][i] && c.first === 4 && c.mid >= 2 && c.moved.every(function (n) { return n > 3; }) && c.end > 350 && c.end < 800 && c.box && c.left === 4 && c.fades === 0; }), [c10, c60]);
    await page.evaluate(function () { StdPipe._forcePaintLock(); }); var cs = await change(60, 600); ck('...on a slow machine the dashes lengthen in steps instead, with no second set and no fade', cs.left === 4 && !cs.both && cs.dash.length >= 3 && cs.dash.every(function (d) { return d >= 36 && d <= 72; }) && cs.dash.indexOf(72) >= 0, cs); await ctx.close();
    ctx = await open({ reducedMotion: 'reduce' }); var cr = await change(10, 600); ck('...with reduced motion it changes at once', cr.dash.join() === '18,72' && cr.left === 4 && !cr.both && !cr.mid, cr); await ctx.close();

    /* ================ the walkthrough's warning */
    ctx = await open();
    await play([step([P2400]), step([Object.assign({}, T500, { wait_speed: 60 })])]);
    var a0 = await until(function (y) { return y.btn; }, 2500), a1 = null, y;
    do { y = await read(); if (y.rate === 1) a1 = y; await wait(30); } while (y.rate === 1 && y.wall - a0.wall < 5000);
    a1 = a1 || y;
    ck('the walkthrough says what it is about to do, for about two seconds, the plant running on at 1×', a0.tab === ASK && a0.say === ASK && !a0.frame && a1.tab === ASK && a1.btn && y.rate === 600 && near(y.wall - a0.wall, 2000, 450) && near(a1.sim - a0.sim, (a1.wall - a0.wall) / 1000, 0.5), [a0.tab, Math.round(y.wall - a0.wall), +(a1.sim - a0.sim).toFixed(2)]);
    await wait(700);
    var fast = await page.evaluate(function () { var r = window.__w.read(); r.tile = window.__w.tile('ims2immsvn6'); r.says = 0; var last = r.say, tabs = {}; return new Promise(function (res) { var n = 0, i = setInterval(function () { var q = window.__w.read(); if (q.say !== last) { r.says++; last = q.say; } tabs[q.tab] = 1; if (++n === 25) { clearInterval(i); r.tabs = Object.keys(tabs).length; res(r); } }, 40); }); });
    ck('while fast it gives the time passed and the row\'s own reading, as its tile draws it', /· Waiting for PRIMARY PRESSURE above 2400 psi, now \d+ psi$/.test(fast.tab) && !fast.btn && near(+/now (\d+)/.exec(fast.tab)[1], +/(\d+)/.exec(fast.tile)[1], 2), [fast.tab, fast.tile]);
    ck('a screen reader is told the speed once, not every reading', fast.say === 'Time warp 600×' && fast.says === 0 && fast.tabs > 1, [fast.say, fast.says, fast.tabs]);
    /* the instrument, never the truth (Hard Rule 1) */
    var hr = await page.evaluate(function () { return new Promise(function (res) { var s = window.__w.svc(), o = s._assembleWithInstructor || s.assembleSnapshot, k = s._assembleWithInstructor ? '_assembleWithInstructor' : 'assembleSnapshot';
      s[k] = function () { var n = o.apply(s, arguments); n.instruments.primary_pressure = 14; return n; }; setTimeout(function () { var r = window.__w.read(); delete s[k]; res(r.tab); }, 700); }); });
    ck('the reading is the instrument\'s', /now 203\d psi$/.test(hr || ''), hr);
    /* a new step while the last ending message shows */
    await page.evaluate(function () { window.__w.meet(0); }); var m0 = await until(function (q) { return /^Back/.test(q.tab || ''); }, 3000);
    await cont(); var m1 = await until(function (q) { return q.btn; }, 1500);
    ck('a new step during the ending message: the warning takes the tab at once', m0.rate === 1 && !m1.timeout && m1.wall - m0.wall < 2500 && m1.tab === 'Speeding up to 60× until AVG COOLANT TEMPERATURE is below 500 °F' && m1.rate === 1, [m0.tab, m1.tab]);
    /* Rewind during it */
    var rw = await page.evaluate(function () { var b = document.querySelector('[data-wt-rewind]'); if (!b || b.disabled) return 'no rewind'; b.click(); return 'ok'; }); await wait(250); var r1 = await read();
    ck('Rewind step during the warning: it is that step\'s own warning, from the start, at 1×', rw === 'ok' && r1.rate === 1 && (r1.tab === ASK || r1.tab == null) && r1.sim < m0.sim, [rw, r1.tab, r1.rate]);
    var r2 = await until(function (q) { return q.rate === 600; }, 4000);
    ck('...and it runs its full two seconds', !r2.timeout && r2.wall - r1.wall > 1500, Math.round(r2.wall - r1.wall));
    await ctx.close();

    /* a trip on a step that still wants a fast clock */
    ctx = await open(); await play([step([P2400])]); await until(function (q) { return q.rate === 600; }, 5000); await wait(400);
    await page.evaluate(function () { window.__w.svc().handleCommand({ action: 'scram' }); });
    var tr = await until(function (q) { return q.btn; }, 8000);
    ck('a trip mid-step: the next warning keeps the reason in front', !tr.timeout && tr.rate === 1 && /^Reactor trip\. Speeding up to (60|600)× until /.test(tr.tab), tr.tab);
    await ctx.close();

    /* the button */
    ctx = await open();
    await play([step([P2400, Object.assign({ ask: 'Then this.' }, T500)]), step([T500])]);
    var q0 = await until(function (q) { return q.btn; }, 2500);
    ck('a step that stays fast after this row does not say "until"', q0.tab === 'Speeding up to 600×. Waiting for PRIMARY PRESSURE above 2400 psi', q0.tab);
    await page.click('#warpStay'); await wait(150); var s0 = await read(); await wait(3200); var s1 = await read();
    await page.evaluate(function () { window.__w.meet(0); }); await wait(2800); var s2 = await read();
    ck('"Stay at 1×" keeps 1× for the whole step, its later rows too', s0.tab === 'Staying at 1× for this step.' && s1.rate === 1 && s1.tab == null && s2.rate === 1 && !s2.btn, [s0.tab, s1.rate, s2.rate]);
    await press(60); await wait(500); var s3 = await read();
    ck('...and the speed buttons still work on it, with no warning', s3.rate === 60 && s3.frame === WANT[60] && !s3.btn, [s3.rate, s3.tab]);
    await page.evaluate(function () { window.__w.meet(1); }); await until(function (q) { return q.rate === 1; }, 3000);
    await cont();
    var s4 = await until(function (q) { return q.btn; }, 2500); await page.evaluate(function () { document.activeElement && document.activeElement.blur(); window.getSelection().removeAllRanges(); });
    ck('the next step warns again', !s4.timeout && s4.rate === 1, s4.tab);
    await page.evaluate(function () { document.body.tabIndex = -1; document.body.focus(); }); await page.keyboard.press('Tab');
    var foc = await page.evaluate(function () { return document.activeElement.id; }); await page.keyboard.press('Enter'); await wait(2600); var s5 = await read();
    ck('the button is reached and pressed from the keyboard', foc === 'warpStay' && s5.rate === 1 && !s5.btn, [foc, s5.rate]);
    await ctx.close();

    /* the card's wait line and the line under the speed buttons, through the warning (critic round 1: the card kept "speeding up") */
    function lines() { return page.evaluate(function () { var c = document.querySelector('#cklRun .ckl-wait'), t = function (e) { return e ? e.textContent.replace(/^.* — /, '') : null; }; return [t(c), t(document.getElementById('warpInfo')), window.__w.svc().timeAcceleration]; }); }
    var two = [];
    for (var how of ['stay', '1x']) {
      ctx = await open(); await play([step([P2400], { wait_hint: undefined })]); await until(function (q) { return q.btn; }, 2500); await wait(400);
      two.push(await lines()); if (how === 'stay') await page.click('#warpStay'); else await press(1);
      await wait(6000); two.push(await lines()); await ctx.close();
    }
    ck('the card and the line under the speed buttons say the same: during the warning, after Stay, after 1× pressed', [0, 2].every(function (k) { return two[k][0] === 'speeding up to 600×.' && two[k][1] === two[k][0]; }) && [1, 3].every(function (k) { return two[k][0] === 'set the speed control to 600×.' && two[k][1] === two[k][0] && two[k][2] === 1; }), two);
    /* a watch breaks and recovers: "the clock is back at this step's speed" only when it is */
    function watch(state) { return page.evaluate(function (state) {
      var ins = window.__w.svc().instructor, IL = RD.InstructorLayer, once = state === 'broken';
      ins.consumeWatchDrop = function () { if (!once) return null; once = false; return { id: 'zz.w', detail: 'The zz watch has come undone.' }; };
      ins._watchNotice = function () { return { id: 'zz.w', state: state, kind: 'fixable', step: 1, more: 0, fix: null, hl: [], rewind_ok: false, resume_step: 1, expect: [], text: IL.watchParts({ id: 'zz.w', kind: 'fixable', say: {} }, { state: state, resume_step: 1 }) }; };
    }, state); }
    function fixed() { return page.evaluate(function () { var e = document.querySelector('[data-wd]'); return [e ? e.textContent : '', window.__w.svc().timeAcceleration]; }); }
    var PLAIN = 'Fixed. Carry on with step 1.', BACK = "Fixed. Carry on with step 1; the clock is back at this step's speed.";
    ctx = await open(); await play([step([P2400])]); await until(function (q) { return q.btn; }, 2500); await page.click('#warpStay'); await wait(300);
    await watch('broken'); await wait(900); await watch('fixed'); await wait(900); var w0 = await fixed(); await wait(2500); var w1 = await fixed(); await ctx.close();
    ck('Stay at 1×, then a watch breaks and recovers: the clock stays at 1× and the card does not say it is back', [w0, w1].every(function (q) { return q[0] === PLAIN && q[1] === 1; }), [w0, w1]);
    var rec = [];
    for (how of ['raise', '1x']) {
      ctx = await open(); await play([step([P2400])]); await until(function (q) { return q.rate === 600; }, 5000); await watch('broken'); await until(function (q) { return q.rate === 1; }, 3000); await wait(500);
      await watch('fixed'); await until(function (q) { return q.btn; }, 2500); await wait(500); rec.push(await fixed());
      if (how === '1x') await press(1); await wait(2600); rec.push(await fixed()); await ctx.close();
    }
    ck('a recovery that raises the clock: the plain line during the warning, "back at this step\'s speed" once it is; 1× pressed instead keeps it plain', JSON.stringify(rec) === JSON.stringify([[PLAIN, 1], [BACK, 600], [PLAIN, 1], [PLAIN, 1]]), rec);

    /* paused, met, or switched off during the warning; the Main Menu */
    ctx = await open(); await play([step([P2400])]);
    await until(function (q) { return q.btn; }, 2500); await wait(900); await page.click('#playBtn'); await wait(100); var p0 = await read(); await wait(2200); await page.click('#playBtn');
    var p1 = await until(function (q) { return q.btn; }, 1500), p2 = await until(function (q) { return q.rate === 600; }, 4000);
    ck('a pause during the warning takes it away; playing on gives a full new one', !p0.run && p0.tab == null && !p0.btn && p1.btn && p1.rate === 1 && p2.wall - p1.wall > 1550, [p0.tab, p1.tab, Math.round(p2.wall - p1.wall)]);
    await play([step([P2400])]); await until(function (q) { return q.btn; }, 2500);
    await page.click('#mainMenuBtn'); await wait(300); var mm = await page.evaluate(function () { var r = window.__w.read(); r.open = !document.getElementById('missionOverlay').hidden; return r; }); await page.click('#missionClose'); await wait(300);
    ck('the Main Menu open: nothing is drawn over it', mm.open && !mm.run && mm.tab == null && !mm.frame, [mm.open, mm.run, mm.tab]);
    await play([step([P2400])]); await until(function (q) { return q.btn; }, 2500); await page.evaluate(function () { window.__w.meet(0); }); var hi = 1;
    for (var i = 0; i < 28; i++) { y = await read(); hi = Math.max(hi, y.rate); await wait(100); }
    ck('a step met during the warning never speeds up, and the warning goes', hi === 1 && y.tab == null && !y.btn, [hi, y.tab]);
    await play([step([P2400])]); await until(function (q) { return q.btn; }, 2500); await page.evaluate(function () { document.getElementById('cklWarpPrefBox').click(); }); await wait(300); var o1 = await read(); await wait(2600); var o2 = await read();
    await play([step([P2400])]); await wait(1200); var o3 = await read();
    ck('"Auto warp" off: no warning and no raise, during one or on a new step', o1.tab == null && o2.rate === 1 && o3.tab == null && o3.rate === 1, [o1.tab, o2.rate, o3.tab]);
    await page.evaluate(function () { document.getElementById('cklWarpPrefBox').click(); }); await until(function (q) { return q.btn; }, 1500); await press(5); await wait(2700); var o4 = await read();
    ck('a speed the player presses during the warning stands', o4.rate === 5 && !o4.btn && o4.frame === WANT[5], [o4.rate, o4.tab]);
    /* a row that is not one reading against one number */
    await ctx.close(); ctx = await open();   /* the 5× pressed above is the most the walkthrough may take on that step, whatever the next fixture puts there (2026-12-27) */
    await play([step([{ p: 'tavg_tref_dev_c', op: '~', v: 9, tol: 1, hold_s: 120, label: 'ΔREF held within ±1.5 °F for 2 plant-minutes', wait_speed: 60 }])]);
    var h0 = await until(function (q) { return q.btn; }, 2500); await until(function (q) { return q.rate === 60; }, 4000); await wait(300); var h1 = await read();
    ck('a row with no single reading is left out, not described', h0.tab === 'Speeding up to 60×' && /plant time passed$/.test(h1.tab), [h0.tab, h1.tab]);
    /* a row graded on an average: the reading now is not what is waited for */
    await ctx.close(); ctx = await open();   /* the speed pressed above is remembered against that step */
    await play([step([Object.assign({}, P2400, { mean_s: 60 })])]); await until(function (q) { return q.rate === 600; }, 5000); await wait(300); var mn = await read();
    ck('a row graded on an average gives its target and no reading now', /· Waiting for PRIMARY PRESSURE above 2400 psi$/.test(mn.tab), mn.tab);
    await ctx.close(); ctx = await open();
    /* a clock that cannot keep up */
    await page.evaluate(function () { var s = window.__w.svc(); Object.defineProperty(s, '_achieved', { get: function () { return 240; }, set: function () {}, configurable: true }); });
    await play([step([P2400])]); await until(function (q) { return q.rate === 600; }, 5000); await wait(5200); var c1 = await read();
    ck('a clock short of the speed asked says the speed it runs at', /^Running at 240× \(600× asked\) · /.test(c1.tab), c1.tab);
    /* the achieved rate wanders over 200 to 620: whatever the badge says, the tab says (read together, every frame, 9 s; the figure is an average of the last seconds) */
    var same = await page.evaluate(function () { return new Promise(function (res) {
      var s = window.__w.svc(), t0 = performance.now(), o = { n: 0, bad: [], nums: {} };
      Object.defineProperty(s, '_achieved', { get: function () { return 410 + 210 * Math.sin((performance.now() - t0) / 1500); }, set: function () {}, configurable: true });
      (function tick() {
        var b = (document.getElementById('ffRate').textContent.match(/[\d,]+(?=×)/) || [])[0], t = (document.getElementById('warpTabText').textContent.match(/^(?:Running at )?([\d,]+)×/) || [])[1];
        o.n++; o.nums[b] = 1; if (b !== t && o.bad.length < 5) o.bad.push([b, t]);
        if (performance.now() - t0 < 9000) requestAnimationFrame(tick); else { o.nums = Object.keys(o.nums).length; res(o); }
      })();
    }); });
    ck('the tab and the speed badge give the same number while the speed reached wanders', same.n > 20 && same.nums >= 5 && !same.bad.length, same);
    /* a late tick is not a rate (owner, 2026-12-28: "sometimes for a split second it says something much longer") */
    var dip = await page.evaluate(function () { return new Promise(function (res) {
      var s = window.__w.svc(), t0 = performance.now(), o = { n: 0, low: 0, said: {} };
      Object.defineProperty(s, '_achieved', { get: function () { var d = (performance.now() - t0) % 2500 < 250; if (d) o.low++; return d ? 480 : 600; }, set: function () {}, configurable: true });
      (function tick() {
        var t = performance.now() - t0; if (t > 18000) { o.n++; o.said[document.getElementById('warpTabText').textContent.split(' · ')[0] + ' | ' + document.getElementById('ffRate').textContent] = 1; }
        if (t < 28000) requestAnimationFrame(tick); else { o.said = Object.keys(o.said); res(o); }
      })();
    }); });
    ck('a late tick now and then does not change the speed the tab and the badge give', dip.n > 20 && dip.low > 3 && dip.said.length === 1 && dip.said[0] === '600× | actual 600×', dip);
    /* a loaded save and a Rewind have passed no time */
    var sv = await page.evaluate(function () { var s = window.__w.svc(); delete s._achieved; var st = JSON.parse(JSON.stringify(s.saveState())); return new Promise(function (res) { setTimeout(function () { s.handleCommand({ action: 'set_speed', value: 1 }); s.loadState(st); s.handleCommand({ action: 'set_speed', value: 1 }); setTimeout(function () { res(window.__w.read()); }, 250); }, 600); }); }).catch(function (e) { return { tab: String(e) }; });
    ck('loading a save while fast: the frame goes and no time is said to have passed', sv.rate === 1 && !sv.frame && !/passed/.test(sv.tab || ''), [sv.frame, sv.tab]);
    await ctx.close();

    /* ================ narrow windows and the phone, reduced motion, the other boards */
    var nar = [];
    for (vp of [[1000, 700], [760, 900], [390, 844]]) {
      ctx = await open({ viewport: { width: vp[0], height: vp[1] } }, undefined); await play([step([P2400])]);
      var n0 = await until(function (q) { return q.btn; }, 2500); await page.evaluate(function () { document.body.scrollTop = 0; });   // a phone opens a walkthrough scrolled to its text; this is about the board
      var h2 = await page.evaluate(function () { return window.__w.hits(); });
      await until(function (q) { return q.rate === 600; }, 4000); await wait(400); var n1 = await read();
      nar.push([vp[0], n0.tab, n0.inside && n0.btn, n1.tab, n1.inside, n1.bottom, h2.length, h2.join(), await page.evaluate(function () { return scrollY; })]); await ctx.close();
    }
    ck('narrow windows: the tab stays inside the board, 16 px high, keeps its button and drops words to fit', nar.every(function (n) { return /^Speeding up to 600×/.test(n[1]) && n[2] && /600×/.test(n[3]) && n[4] && n[5] === 16 && !n[6]; }), nar);
    /* the new phone board (?board=new) has the frame and no tab: the line under its clock says the speed */
    ctx = await open({ viewport: { width: 390, height: 844 } }, base + '&board=new'); await page.evaluate(function () { Object.defineProperty(window.__w.svc(), '_achieved', { get: function () { return 240; }, set: function () {}, configurable: true }); }); await press(600); await wait(5500);
    var pl = await page.evaluate(function () { var f = document.getElementById('warpFrame'), t = f && f.querySelector('.wf-t'), r = t && t.getBoundingClientRect(), top = document.querySelector('.bp-play').parentNode; return { on: RD.BoardPhone.active(), tab: !!document.getElementById('warpTab').getBoundingClientRect().height, says: /At 240× /.test(top.parentNode.textContent), top: top.parentNode.textContent.slice(0, 120) }; });
    ck('the phone board: no tab over the plant, and the line under the clock says the speed', pl.on && !pl.tab && pl.says, pl); await ctx.close();
    ctx = await open({ reducedMotion: 'reduce' }); var red = [];
    for (v of [5, 60, 3600]) { await press(v); await until(function (q) { return q.frame === WANT[v]; }, 2000); red.push(await page.evaluate(function () { var f = document.getElementById('warpFrame'); return [f.querySelector('.wf-t').style.getPropertyValue('--wf-d'), f.getAnimations({ subtree: true }).length]; })); }
    ck('reduced motion: the dashes stand still and still lengthen', red.map(String).join(' ') === '14px,0 36px,0 130px,0', red); await ctx.close();
    /* a slow machine: std_pipe.js's paint mode. Still, painted with the page (no layer of its own), on all four sides: the pixels, not the style */
    ctx = await open({ viewport: { width: 2391, height: 1293 } }); await page.evaluate(function () { StdPipe._forcePaintLock(); }); var slow = [];
    for (v of [60, 3600]) {
      await press(v); await until(function (q) { return q.frame === WANT[v]; }, 4000); await wait(600);
      slow.push(await sides(page));
    }
    ck('a slow machine: the dashes stand still, lengthen, take no layer of their own, and show on all four sides, at the owner\'s 2391x1293', slow.map(function (o) { return o.d; }).join() === '36px,130px' && slow.every(function (o, i) { return o.live === 0 && o.layer === 'auto' && o.gray.every(function (g) { return Math.abs(g - [56, 72][i]) <= 14; }); }), slow); await ctx.close();
    ctx = await open({}, base.replace('engine=pwr2', 'engine=pwr_simple') + '&channel=preview'); await page.waitForSelector('#simpleBoard .sbd-tile'); await press(600);
    var si = await until(function (q) { return q.frame === WANT[600]; }, 2500), sh = await page.evaluate(function () { return window.__w.hits(); });
    ck('Simplified board: frame and tab, covering no tile', !si.timeout && /600×/.test(si.tab) && sh.length === 0, [si.tab, sh.slice(0, 4)]); await ctx.close();
    page = await browser.newPage(); page.on('pageerror', function (e) { errs.push(e.message); });
    await page.goto(root + 'arcade.html?channel=preview&dev=1&nohowto=1'); await page.waitForSelector('#warp button'); await page.waitForTimeout(900);
    var ar = await page.evaluate(function () {
      function f() { var e = document.getElementById('warpFrame'); return !e || e.hidden ? null : ['w', 'd', 'p', 's'].map(function (k) { return e.querySelector('.wf-t').style.getPropertyValue('--wf-' + k); }).join('/'); }
      function go(w, ms) { document.querySelector('#warp [data-w="' + w + '"]').click(); return new Promise(function (r) { setTimeout(function () { r(f()); }, ms); }); }
      return go(1, 200).then(function (a) { return go(60, 400).then(function (b) { return go(0, 200).then(function (c) { return go(10, 400).then(function (d) { return go(1, 1500).then(function (e) { return [a, b, c, d, e]; }); }); }); }); });
    });
    var arG = await page.evaluate(function () { document.querySelector('#warp [data-w="60"]').click(); return new Promise(function (res) { setTimeout(function () { var q = document.getElementById('warpFrame').getBoundingClientRect(), d = document.getElementById('dg').getBoundingClientRect(); res([d.left - q.left, d.top - q.top, q.right - d.right, q.bottom - d.bottom].map(Math.round).join()); }, 400); }); }), arS = await sides(page);
    ck('arcade board: the frame is round its diagram too, four sides', arG === '5,5,5,5' && arS.gray.every(function (g) { return g > 35; }), [arG, arS.gray]);
    ck('arcade board: the same frame at 10× and 60×, none at 1× or paused', ar.join('|') === ['', WANT[60], '', WANT[10], ''].join('|'), ar); await page.close();

    /* ...and one a little ahead of it says the speed set, never "6× (5× asked)" (layman 2026-12-22) */
    ctx = await open(); await page.evaluate(function () { var s = window.__w.svc(); Object.defineProperty(s, '_achieved', { get: function () { return 5.6; }, set: function () {}, configurable: true }); });
    await play([step([Object.assign({}, P2400, { wait_speed: 5 })])]); await until(function (q) { return q.rate === 5; }, 6000); await wait(1700); var ov = await read(), ovB = await page.evaluate(function () { return document.getElementById('ffRate').textContent; });
    ck('a clock a little ahead of the speed set shows the speed set, on the tab and the badge', /^5× · /.test(ov.tab) && ovB === 'actual 5×', [ov.tab, ovB]); await ctx.close();

    /* a speed pressed before a Rewind does not hold the clock after it (2026-12-22, chained layman S-3: 19 plant-minutes at 10×) */
    ctx = await open(); await play([step([Object.assign({}, P2400, { wait_speed: 5 })]), step([Object.assign({}, P2400, { wait_speed: 10 }), Object.assign({}, P2400, { wait_speed: 60 })], { accs_ordered: true })]);
    var toB = async function () {   // step 1 done, then step 2's first row: the speed at its 10× row, and at its 60× row
      await until(function (q) { return q.rate === 5; }, 6000); await page.evaluate(function () { window.__w.meet(0); }); await cont();
      var x = await until(function (q) { return q.rate === 10; }, 6000); await page.evaluate(function () { window.__w.meet(0); });
      return [x.rate, (await until(function (q) { return q.rate === 60; }, 6000)).rate]; };
    var w1 = await toB(); await press(5); await press(60); await wait(300);
    var w2 = await page.evaluate(function () { var b = document.querySelector('[data-wt-rewind]'); if (!b || b.disabled) return 'no rewind'; b.click(); return 'ok'; }); await wait(400);
    var w3 = await toB();
    ck('a speed pressed before a Rewind: the walkthrough sets the step\'s speeds again after it', w1.join() === '10,60' && w2 === 'ok' && w3.join() === '10,60', [w1, w2, w3]);
    await ctx.close();

    /* ================ shipped content: pwr_cooldown step 1, played with the BORON box */
    ctx = await open(); await page.evaluate(function () { window.__w.svc().handleCommand({ action: 'start_checklist', procedure_id: 'pwr_cooldown' }); }); await wait(2600);
    var k0 = await read(); await page.fill('[data-item="imrpq29jo7t"] input', '938'); await page.keyboard.press('Enter');
    var k1 = await until(function (q) { return q.btn; }, 4000), k2 = await until(function (q) { return q.rate === 600; }, 4000); await wait(500); k2 = await read();
    ck('pwr_cooldown step 1: 1× until the target is set, then the warning and the reading in the card\'s words', k0.rate === 1 && k0.tab == null && /^Speeding up to 600× until BORON CHEM is 880 ppm or more$/.test(k1.tab) && /Waiting for BORON CHEM 880 ppm or more, now \d+ ppm$/.test(k2.tab), [k0.tab, k1.tab, k2.tab]);
    await ctx.close();
    /* a speed pressed during the warning still ends with the step (layman 2026-12-22, cooldown 1: 600× ran on 46 plant-minutes past a met
     * step). The step opens at 1× on its own action, so the latch holds a 1× key before the warning. The speed is the STEP's, as on cooldown 1: a row's own speed gives the met step a different key, and the defect hides. */
    ctx = await open(); await play([step([Object.assign({}, P2400, { wait_speed: undefined })], { wait_first: false, wait_speed: 600, cmd: { action: 'set_pressure_setpoint', mpa: 15.5 } })]); await wait(1200); var p0 = await read();
    await page.evaluate(function () { window.__w.svc().handleCommand({ action: 'set_pressure_setpoint', mpa: 15.5 }); }); var p1 = await until(function (q) { return q.btn; }, 4000);
    await press(600); await wait(500); var p2 = await read(); await page.evaluate(function () { window.__w.meet(0); }); await wait(1200);
    var p3 = await read(), p4 = await page.evaluate(function () { return !!window.__w.svc().instructor.checklist.awaitingAck; });
    ck('600× pressed during the warning goes back to 1× when the step is met', p0.rate === 1 && !p0.btn && p1.btn && p2.rate === 600 && p4 && p3.rate === 1, [p0.rate, p1.btn, p2.rate, p4, p3.rate]);
    await ctx.close();
    ck('no page errors', errs.length === 0, errs.slice(0, 2));
  } finally { await browser.close(); server.close(); }
  console.log('\n' + nPass + ' passed, ' + nFail + ' failed');
  if (INJ) { console.log(nFail ? 'inject=' + INJ + ' CAUGHT' : 'inject=' + INJ + ' NOT CAUGHT'); process.exit(nFail ? 0 : 1); }
  process.exit(nFail ? 1 : 0);
})().catch(function (e) {
  console.error(e);
  if (INJ && nFail) { console.log('inject=' + INJ + ' CAUGHT, then the run could not go on'); process.exit(0); }
  process.exit(2);
});
