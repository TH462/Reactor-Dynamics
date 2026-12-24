/* verify_phone_ui.js: the PWR board on a phone held upright (ui/phone_view.js), real browser, emulated touch.
 * node test/verify_phone_ui.js              the gate
 * node test/verify_phone_ui.js --break=ID   the same run with one defect put into the served source: ID's check must go red
 * node test/verify_phone_ui.js --injections every defect in turn; each must redden the check it names */
'use strict';
var http = require('http'), fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..');
var BREAKS = {   // id: [file, from, to]
  home: ['ui/phone_view.js', "['imrsjy1m9g', 'imrsjy59pnu']", "['imrsjy1m9g']"],
  overlap: ['ui/phone_view.js', "'Pump', 958, 611", "'Pump', 740, 602"],
  sheet: ['ui/phone_view.js', "el.sheet.classList.add('on');", ''],
  touch: ['ui/phone_view.css', '.pv-sheet .bd-btn { width: 100%; height: 46px;', '.pv-sheet .bd-btn { width: 100%; height: 30px;'],
  scram: ['ui/phone_view.js', "var sc = tile('imrqr8ecji6');", "var sc = tile('bdRodMg');"],
  hold: ['ui/diagram/board/pwr_board_wiring.js', "onButtonUp: function () { endHoldRod(); }", 'onButtonUp: function () {}'],
  number: ['ui/phone_view.css', '.pv-sheet .bd-num-steps button { width: 44px !important;', '.pv-sheet .bd-num-steps button { width: 12px !important;'],
  alarms: ['ui/phone_view.js', "classList.toggle('pv-new', !!fresh)", "classList.toggle('pv-new', false)"],
  chart: ['ui/phone_view.css', '.app.pv.pv-p-chart .bottom-row { display: flex;', '.app.pv.pv-p-chart .bottomrow { display: flex;'],
  strobe: ['ui/phone_view.js', 'if (node.nodeValue !== t) node.nodeValue = t;', 'if (node.nodeValue !== t) { node.parentNode.appendChild(document.createElement("s")).remove(); node.nodeValue = t; }'],
  shift: ['ui/phone_view.js', "wrap.style.transform = y > 0 ?", "wrap.style.transform = y > 1e9 ?"],
  desktop: ['ui/phone_view.js', "if (!window.matchMedia('(max-width: 700px)').matches) return false;", ''],
  guided: ['ui/phone_view.js', '|| hook.guided()', '']
};
var arg = process.argv.slice(2).join(' '), brk = (/--break=(\w+)/.exec(arg) || [])[1];
if (/--injections/.test(arg)) {
  var bad = 0; Object.keys(BREAKS).forEach(function (k) {
    var r = require('child_process').spawnSync(process.execPath, [__filename, '--break=' + k], { encoding: 'utf8' });
    var red = new RegExp('FAIL ' + k + ':').test(r.stdout); if (!red) bad++;
    console.log((red ? 'red as it should be  ' : 'NOT NOTICED          ') + k);
  }); process.exit(bad ? 1 : 0);
}
var pass = 0, fail = 0;
function ok(id, good, what) { if (good) pass++; else fail++; console.log((good ? 'PASS ' : 'FAIL ') + id + ': ' + what); }
var MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
var srv = http.createServer(function (q, a) {
  var f = decodeURIComponent(q.url.split('?')[0]).slice(1), full = path.join(ROOT, f);
  if (full.indexOf(ROOT) !== 0 || !fs.existsSync(full) || fs.statSync(full).isDirectory()) { a.writeHead(404); return a.end(); }
  var body = fs.readFileSync(full), b = brk && BREAKS[brk];
  if (b && b[0] === f) { var t = String(body); if (t.indexOf(b[1]) < 0) { console.log('BREAK TEXT NOT FOUND ' + brk); process.exit(2); } body = t.replace(b[1], b[2]); }
  a.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); a.end(body);
});
(async function () {
  await new Promise(function (r) { srv.listen(0, '127.0.0.1', r); });
  var url = 'http://127.0.0.1:' + srv.address().port + '/ui/shell.html?engine=pwr2&dev=1';
  var browser = await require('playwright').chromium.launch({ headless: true }), errs = [];
  async function open(w, h, phone) {
    var c = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: phone ? 3 : 1, isMobile: !!phone, hasTouch: !!phone }), p = await c.newPage();
    p.on('pageerror', function (e) { errs.push(e.message); }); p.setDefaultTimeout(5000);
    await p.goto(url); await p.waitForFunction(function () { return window.RD && RD.__dev && RD.PwrBoard.isMounted(); }, null, { timeout: 30000 }); await p.waitForTimeout(1200);
    await p.evaluate(function () { var m = document.getElementById('missionClose'); if (m) m.click(); }); await p.waitForTimeout(300); return p;
  }
  function measure() {   // legible, on screen, nothing over anything
    var T = [].slice.call(document.querySelectorAll('.pv-read,.pv-card,.pv-g,.pv-bar button,.pv-top button')), out = [];
    function n(e) { return e.textContent.slice(0, 20); }
    T.forEach(function (e, i) {
      var a = e.getBoundingClientRect(); if (a.left < 0 || a.right > innerWidth + .5 || a.bottom > innerHeight + .5) out.push('off screen ' + n(e));
      if (e.scrollWidth > e.clientWidth + 1) out.push('clipped ' + n(e));
      [].forEach.call(e.querySelectorAll('i,b,u'), function (t) { var f = parseFloat(getComputedStyle(t).fontSize); if (f < (t.tagName === 'B' ? 14 : 12)) out.push('small ' + n(e) + ' ' + f); });
      T.slice(i + 1).forEach(function (o) { var q = o.getBoundingClientRect(); if (Math.min(a.right, q.right) - Math.max(a.left, q.left) > 1 && Math.min(a.bottom, q.bottom) - Math.max(a.top, q.top) > 1) out.push(n(e) + ' over ' + n(o)); });
    }); return out;
  }
  function cmd(p, c) { return p.evaluate(function (c) { return RD.__dev.service().handleCommand(c); }, c); }
  function rods(p) { return p.evaluate(function () { return RD.PwrBoard.lastSnapshot().control_state.rod_groups.filter(function (g) { return (g.id || g.group_id) === 'control_rods'; })[0].steps; }); }
  try {
    var SIZES = [[393, 760], [393, 660], [360, 640], [430, 830]], p, i, m = [];
    for (i = 0; i < SIZES.length; i++) {
      p = await open(SIZES[i][0], SIZES[i][1], true); m = m.concat((await p.evaluate(measure)).map(function (x) { return SIZES[i].join('x') + ' ' + x; }));
      if (i < 3) await p.context().close();
    }
    await p.context().close(); p = await open(360, 640, true);
    var h = await p.evaluate(function () { return RD.PhoneView.homes(); }), lost = Object.keys(h).filter(function (k) { return !h[k]; });
    ok('home', lost.length === 0 && Object.keys(h).length >= 60, 'every desktop control has a sheet (' + Object.keys(h).length + ' controls; without one: ' + (lost.join(' ') || 'none') + ')');
    /* every sheet: open, controls inside it reachable and big enough */
    var S = await p.evaluate(function () {
      var out = { small: [], num: [], wide: [], n: 0 };
      RD.PhoneView.sheets().forEach(function (k) {
        RD.PhoneView.openSheet(k); var sh = document.querySelector('.pv-sheet').getBoundingClientRect();
        [].forEach.call(document.querySelectorAll('.pv-group:not([hidden]) button, .pv-group:not([hidden]) input'), function (b) {
          var r = b.getBoundingClientRect(); if (!r.width) return; out.n++;
          if (b.closest('.bd-num-steps')) { if (r.width < 43.5 || r.height < 43) out.num.push(k); } else if (b.tagName === 'BUTTON' && r.height < 44) out.small.push(k + ' ' + b.textContent);
          if (r.left < sh.left || r.right > sh.right + .5) out.wide.push(k + ' ' + b.textContent);
        });
      }); RD.PhoneView.closeSheet(); return out;
    });
    ok('touch', S.n > 60 && !S.small.length && !S.wide.length, S.n + ' controls in sheets, 44 px or more: ' + (S.small.concat(S.wide).join('; ') || 'all'));
    ok('number', !S.num.length, 'number arrows 44 px wide: ' + (S.num.join(' ') || 'all'));
    /* tap the reactor: its sheet opens and the machine stays in view */
    await p.locator('.pv-zone[aria-label="Coolant pumps"]').tap(); await p.waitForTimeout(400);
    var v = await p.evaluate(function () { var s = document.querySelector('.pv-sheet'), z = document.querySelector('.pv-zone[aria-label="Coolant pumps"]').getBoundingClientRect(); return { vis: getComputedStyle(s).visibility, z: z.bottom, s: s.getBoundingClientRect().top, sc: scrollY }; });
    ok('sheet', v.vis === 'visible' && v.sc === 0, 'a tap on the coolant pump opens its sheet'); ok('shift', v.z <= v.s, 'the pump stays above the sheet (' + v.z.toFixed(0) + ' / ' + v.s.toFixed(0) + ')');
    await p.evaluate(function () { RD.PhoneView.closeSheet(); });
    /* rods: hold drives, release stops */
    await p.locator('.pv-zone[aria-label="Control rods"]').tap(); await p.waitForTimeout(400);
    var r0 = await rods(p), bx = (await p.evaluate(function () { var r = document.querySelector('[data-item="imrpk79mwng"] button').getBoundingClientRect(); return [r.left + 20, r.top + 20]; })), cdp = await p.context().newCDPSession(p);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: bx[0], y: bx[1] }] }); await p.waitForTimeout(2500);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await p.waitForTimeout(500);
    var r1 = await rods(p); await p.waitForTimeout(1500); var r2 = await rods(p);
    ok('hold', r1 < r0 - 1 && r2 === r1, 'holding Insert drives the rods and letting go stops them (' + [r0, r1, r2].join(' > ') + ')');
    await p.evaluate(function () { RD.PhoneView.closeSheet(); });
    /* nothing is inserted while the plant runs */
    var ins = await p.evaluate(function () { return new Promise(function (d) { var n = 0, o = new MutationObserver(function (l) { l.forEach(function (x) { [].forEach.call(x.addedNodes, function (q) { if (q.nodeType === 1) n++; }); }); }); ['.pv-top', '.pv-gauges', '.pv-over', '.pv-bar', '.pv-sheet'].forEach(function (q) { o.observe(document.querySelector(q), { childList: true, subtree: true }); }); setTimeout(function () { o.disconnect(); d(n); }, 3000); }); });
    ok('strobe', ins === 0, 'elements inserted in 3 s of running: ' + ins);
    /* panels */
    async function bar(t) { await p.locator('.pv-bar .pv-key', { hasText: t }).tap(); await p.waitForTimeout(500); }
    await bar('Chart'); var ch = await p.evaluate(function () { var c = document.querySelector('.strip-chart .chart-plot'); var r = c ? c.getBoundingClientRect() : { width: 0, height: 0 }; return [r.width, r.height]; });
    ok('chart', ch[0] > 280 && ch[1] > 150, 'the chart opens at ' + ch.map(Math.round).join('x')); await bar('Chart');
    /* SCRAM takes two presses, then the alarms key goes red */
    await p.locator('.pv-bar .bd-scram').tap(); await p.waitForTimeout(600); var f1 = await p.evaluate(function () { return !!RD.PwrBoard.lastSnapshot().instruments.rps_scrammed; });
    await p.locator('.pv-bar .bd-scram').tap(); await p.waitForTimeout(2500); var f2 = await p.evaluate(function () { return !!RD.PwrBoard.lastSnapshot().instruments.rps_scrammed; });
    ok('scram', !f1 && f2, 'SCRAM: first press arms (' + f1 + '), second trips (' + f2 + ')');
    var al = await p.evaluate(function () { var b = [].filter.call(document.querySelectorAll('.pv-bar .pv-key'), function (x) { return /^Alarms/.test(x.textContent); })[0], s = RD.PwrBoard.lastSnapshot(); return { red: b.classList.contains('pv-new'), t: b.textContent, n: s.alarms.filter(function (a) { return a.state !== 'clear'; }).length }; });
    ok('alarms', al.red && al.n > 0 && al.t === 'Alarms ' + al.n, 'the alarm key counts and turns red (' + al.t + ')');
    m = m.concat((await p.evaluate(measure)).map(function (x) { return 'after SCRAM ' + x; }));
    var ST = [['leak with injection', { action: 'inject_failure', failure_id: 'large_loca', severity: 0.1 }, 'hot_full_power'], ['stuck relief valve', { action: 'inject_failure', failure_id: 'stuck_porv_open', severity: 1 }, 'hot_full_power'], ['cold shutdown', null, 'cold_shutdown']];
    for (i = 0; i < ST.length; i++) {
      await p.evaluate(function (k) { RD.__dev.switchEngine('pwr2', k); }, ST[i][2]); await p.waitForTimeout(800); if (ST[i][1]) { var er = await cmd(p, ST[i][1]); if (er && er.type === 'error') m.push('could not inject ' + ST[i][0]); }
      if (/relief/.test(ST[i][0])) { await cmd(p, { action: 'open_porv_manual' }); }
      for (var j = 0; j < 12; j++) { await p.evaluate(function () { document.querySelector('[data-speed="60"]').click(); }); await p.waitForTimeout(500); }
      if (process.env.PHONE_SHOTS) await p.screenshot({ path: process.env.PHONE_SHOTS + '/a_' + ['leak_injection', 'stuck_relief', 'cold'][i] + '_360x640.png' });
      m = m.concat((await p.evaluate(measure)).map(function (x) { return ST[i][0] + ' ' + x; }));
      console.log('     ' + ST[i][0] + ': ' + await p.evaluate(function () { var q = RD.PwrBoard.lastSnapshot().instruments; return Math.round(q.primary_pressure * 145.038) + ' psi, injection ' + document.querySelectorAll('.pv-card')[4].textContent; }));
    }
    ok('overlap', !m.length, 'no overlap, clipping or small text, four sizes and four more plant states: ' + (m.slice(0, 6).join('; ') || 'none'));
    /* a walkthrough keeps the older layout; the desktop never gets this one */
    await p.evaluate(function () { RD.LessonView.active = function () { return true; }; }); await p.waitForTimeout(900);
    ok('guided', await p.evaluate(function () { return !RD.PhoneView.active() && !document.querySelector('.pv-top') && RD.PwrBoard.isMounted(); }), 'a lesson running puts the older layout back');
    await p.context().close(); var off = [], W = [[1440, 900], [844, 390], [820, 1180]];   // a desktop, a phone on its side, an upright tablet
    for (i = 0; i < W.length; i++) { p = await open(W[i][0], W[i][1], i > 0); if (await p.evaluate(function () { return RD.PhoneView.active() || !!document.querySelector('.app.pv'); })) off.push(W[i].join('x')); await p.context().close(); }
    ok('desktop', !off.length, 'desktop, sideways phone and tablet keep their layout: ' + (off.join(' ') || 'all three'));
  } catch (e) { ok('run', false, e.message.split('\n')[0]); }
  ok('errors', !errs.length, 'page errors: ' + (errs[0] || 'none'));
  await browser.close(); srv.close(); console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})();
