/*
 * verify_left_charts_ui.js: the new desktop board's diagram stands against the control panel, and strip charts fill the free width at its left (owner, 2026-12-27). ui/left_charts.js, ui/app.js drawLeftChart(), ui/diagram/board/pwr_board.js layout().
 * ANCHOR: six windows. ROOM: the panel is there by the free width alone. HYST: it comes and goes at two different widths. STILL: a trip with its alarms moves nothing. OWN: the strip chart's series are not repeated, and changing them changes
 * nothing here. SHUT: Close and the way back; the diagram keeps its place; remembered. PICK: its own settings, remembered. UNITS, LIMITS, HOVER, TIME. OLD: the classic board and the phone draw as without this file.
 * Each check is also run with its part taken out of the source (INJECTED).
 * Run: node test/verify_left_charts_ui.js
 */
'use strict';
var path = require('path'), fs = require('fs'), ROOT = path.join(__dirname, '..'), pass = 0, fail = 0;
function ck(n, ok, d) { ok ? pass++ : fail++; console.log((ok ? 'PASS' : 'FAIL') + '  ' + n + (d != null ? '   (' + JSON.stringify(d).slice(0, 420) + ')' : '')); }
function lib() {
  var s = RD.__dev.service(); s.stop(); s.attentionStops = false;
  window.go = function (sec, a) { var e = s.simTime + sec, n = 0; s.timeAcceleration = a || 10; s.running = true; while (s.simTime < e && n++ < 3000) s.tick(); };
  window.wait = function (m) { return new Promise(function (d) { setTimeout(d, m); }); };
  window.R = function (q) { var e = typeof q === 'string' ? document.querySelector(q) : q, b = e.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom].map(function (x) { return Math.round(x * 10) / 10; }); };
  window.lanes = function (q) { return [].map.call(document.querySelectorAll((q || '.lc-plot') + ' .lane-value'), function (e) { return e.getAttribute('data-ser'); }); };
  window.val = function (id) { return document.querySelector('.lc-plot .lane-value[data-ser="' + id + '"] .lv-n').textContent; };
  window.stage = function () { return document.querySelector('.pwr-board-stage:not(.pp-col)').style.transform; };
}
(async function () {
  var B = await require('playwright').chromium.launch({ headless: true, args: ['--mute-audio'] }), p, ctx;
  async function open(w, h, inj, qs, keep) {
    ctx = keep || await B.newContext({ viewport: { width: w, height: h } }); p = await ctx.newPage(); p.errs = []; p.hit = inj ? 0 : 1; p.on('pageerror', function (e) { p.errs.push(e.message); });
    if (inj) await p.route('**/' + inj[0] + '*', function (g) { var f = inj[0] === 'pwr_board.js' ? 'diagram/board/pwr_board.js' : inj[0], t = fs.readFileSync(path.join(ROOT, 'ui', f), 'utf8'); p.hit = inj[1] ? t.split(inj[1]).length - 1 : 1; return g.fulfill({ contentType: /css$/.test(f) ? 'text/css' : 'text/javascript', body: inj[1] ? t.split(inj[1]).join(inj[2]) : '' }); });
    await p.goto('file://' + path.join(ROOT, 'ui', 'shell.html') + '?engine=pwr2&dev=1' + (qs || '&board=new&init=hot_full_power')); await p.waitForSelector('#mainMenuBtn', { state: 'attached' }); if (await p.isVisible('#missionOverlay')) await p.click('#missionClose').catch(function () {});
    await p.waitForTimeout(500); await p.evaluate(lib); await p.evaluate(function () { go(60); return wait(120); });
  }
  var C = {};
  C.anchor = function () { return p.evaluate(function () { var w = R('.pwr-board-wrap'), g = R('.pwr-board-stage [data-item="ims2imn1nny"]'), f = R('.pwr-board-stage [data-item="imrzl4b7g9m"]'), s = RD.LeftCharts.state(), a = document.getElementById('leftCharts'), q = s.shown ? R(a) : null;
    return { right: Math.round(w[2] - g[2]), left: Math.round(f[0] - w[0]), free: Math.round(s.free), shown: s.shown, w: q && Math.round(q[2] - q[0]), clear: !q || q[2] <= f[0] - 6, full: !q || Math.abs(q[1] - w[1]) < 1.5 && Math.abs(q[3] - w[3]) < 1.5, n: lanes().length }; }); };
  C.anchor.ok = function (r) { return r.right >= 0 && r.right <= 30 && r.left >= r.free - 12 && r.clear && r.full && r.shown === r.free >= 290 && (!r.shown || r.w >= 260 && r.n >= 4); };
  C.hyst = async function () {
    var o = { w: [] }, st = function () { return p.evaluate(async function () { await wait(90); var s = RD.LeftCharts.state(); return [Math.round(s.free), s.shown]; }); }, at = async function (w) { await p.setViewportSize({ width: w, height: 1200 }); return st(); }, w = 2560, a = await at(w), b;
    while (a[1] && w > 2200) { w -= 9; a = await at(w); } o.off = a[0]; b = await at(w + 14); o.held = [b[0], b[1]]; while (!b[1] && w < 2700) { w += 9; b = await at(w); } o.on = b[0]; return o; };
  C.hyst.ok = function (r) { return r.off < 262 && r.off > 235 && r.held[1] === false && r.on >= 290 && r.on < 320; };
  C.still = function () { return p.evaluate(async function () { var look = function () { return JSON.stringify([R('#leftCharts'), stage(), lanes(), [].map.call(document.querySelectorAll('.lc-plot .lane-value'), function (e) { return R(e).join(); }), R('.pwr-board-wrap')]); }, a = look(), seen = 0, s = RD.__dev.service(), n = 0; RD.__dev.cmd({ action: 'scram' });
    for (var i = 0; i < 12; i++) { go(15); await wait(20); if (look() !== a) seen++; } var S = s.assembleSnapshot(); return { moved: seen, trip: !!S.instruments.rps_scrammed, alarms: (S.alarms || []).filter(function (x) { return x.state !== 'clear'; }).length, was: a.slice(0, 80) }; }); };
  C.still.ok = function (r) { return r.moved === 0 && r.trip && r.alarms > 2; };
  async function pick(btn, off, on) { await p.click(btn); await p.waitForSelector('#chartOverlay:not([hidden])'); await p.evaluate(function (a) { a.forEach(function (x) { if (!x) return; var b = document.querySelector('.cs-row[data-cs="' + x + '"] [data-cs-side="ind"]'); b.click(); }); }, [off, on]); await p.click('#chartOptsClose'); await p.evaluate(function () { RD.__dev.service().stop(); go(4); return wait(80); }); return p.evaluate(function () { return { left: lanes(), low: lanes('#chartFloats'), stored: (JSON.parse(localStorage.getItem('RD_LEFT_CHARTS') || '{}').series) || null }; }); }
  C.own = async function () { var a = await p.evaluate(function () { return { left: lanes(), low: lanes('#chartFloats') }; }), b = await pick('#chartOptsBtn', 'power', 'pressure'); return { a: a, b: b }; };
  C.own.ok = function (r) { return r.a.left.join() === 'pressure,pzr_level,sg_level,subcool,steam_p,rcs_flow' && r.a.low.length === 4 && !r.a.left.some(function (x) { return r.a.low.indexOf(x) >= 0; }) && r.b.low.indexOf('pressure') >= 0 && r.b.left.join() === r.a.left.join(); };
  /* the strip chart shows pressure from the start on: not here as well */
  C.twice = async function () { await p.reload(); await p.waitForTimeout(900); if (!await p.isVisible('#missionOverlay')) await p.click('#mainMenuBtn'); await p.click('[data-mmode="accidents"]'); await p.click('[data-mscenario="davis_besse"]'); await p.waitForSelector('.start-list', { state: 'attached' }); await p.waitForTimeout(900); await p.evaluate(lib); return p.evaluate(function () { return { left: lanes(), low: lanes('#chartFloats') }; }); };
  C.twice.ok = function (r) { return r.low.indexOf('pressure') >= 0 && r.left.length >= 4 && r.left.indexOf('pressure') < 0; };
  C.pick = async function () { var low = await p.evaluate(function () { return lanes('#chartFloats').join(); }), a = await pick('.lc-head [aria-label="Choose the readings"]', 'steam_p', 'boron'); a.same = a.low.join() === low; await p.close(); await open(0, 0, C.inj, null, ctx); a.again = await p.evaluate(function () { return lanes(); }); return a; };
  C.pick.ok = function (r) { return r.left.indexOf('steam_p') < 0 && r.left.indexOf('boron') >= 0 && r.same && r.again.join() === r.left.join(); };
  C.shut = async function () { var o = {}, see = function () { return p.evaluate(function () { return { at: stage(), on: !document.getElementById('leftCharts').hidden, key: document.getElementById('cpKey-left').getClientRects().length > 0, alarms: getComputedStyle(document.getElementById('cpKey-alarms')).display }; }); }; o.a = await see(); await p.click('#leftCharts .cp-close'); o.b = await see();
    await p.close(); await open(0, 0, C.inj, null, ctx); o.c = await see(); o.back = o.c.key; if (o.c.key) await p.click('#cpKey-left'); o.d = await see(); return o; };
  C.shut.ok = function (r) { return r.a.on && !r.a.key && !r.b.on && r.b.key && r.b.alarms === 'none' && r.b.at === r.a.at && !r.c.on && r.c.key && r.c.at === r.a.at && r.d.on && !r.d.key && r.d.at === r.a.at; };
  C.units = function () { return p.evaluate(async function () { var L = lanes(), o = { us: L.map(val) }; RD.__dev.setUnits ? RD.__dev.setUnits('SI') : (function () { var e = document.querySelector('[data-units="SI"], #unitsSI, [data-unit="SI"]'); if (e) e.click(); }()); await wait(60); go(4); await wait(60); o.si = L.map(val);
    o.ends = [].map.call(document.querySelectorAll('.lc-plot .lane-chrome'), function (e) { return e.querySelector('.lane-rng').textContent + '|' + e.getAttribute('data-lo'); }); return o; }); };
  C.units.ok = function (r) { return /psi/.test(r.us[0]) && /F/.test(r.us[3]) && /gpm/.test(r.us[5]) && /\.\d\d MPa/.test(r.si[0]) && /C/.test(r.si[3]) && !/gpm/.test(r.si[5]) && r.ends.every(function (x) { return /\d.*\|.*\d/.test(x); }); };
  C.limits = function () { return p.evaluate(async function () { var s = RD.__dev.service(); RD.__dev.cmd({ action: 'scram' }); for (var i = 0; i < 8; i++) { go(20); await wait(20); } var snap = s.assembleSnapshot(), G = RD.BoardGauges, L = G.limits('ims2immsvn6', snap, G.rows()), l = [].map.call(document.querySelectorAll('.lc-plot .lc-limit'), function (e) { return [e.getAttribute('class').slice(12), +e.getAttribute('data-v')]; }); return { lines: l, al: L.al, tl: L.tl, ah: L.ah }; }); };
  C.limits.ok = function (r) { return r.lines.length > 0 && r.lines.some(function (x) { return x[1] === r.al || x[1] === r.tl || x[1] === r.ah; }); };
  C.hover = async function () { var b = await p.locator('.lc-plot').boundingBox(), lit = function () { return p.evaluate(function () { return { lit: document.querySelectorAll('.pwr-board-stage:not(.pp-col) :is(.hl-glow, .hl-pin)').length, line: [].map.call(document.querySelectorAll('.lc-plot .cursor-line, #chartCanvas .cursor-line'), function (e) { return +e.getAttribute('x1'); }), cur: document.querySelectorAll('.lc-plot .at-cursor').length }; }); }; await p.mouse.move(b.x + b.width * 0.98, b.y + 40); await p.waitForTimeout(150); var o = await lit(); await p.mouse.move(5, 5); await p.waitForTimeout(150); o.after = await lit(); return o; };
  C.hover.ok = function (r) { return r.lit > 0 && r.line.length === 2 && Math.abs(r.line[1] / r.line[0] - 0.86) < 0.01 + 0.86 * 0 && r.cur > 0 && r.after.lit === 0 && !r.after.line.length; };
  C.time = async function () { var ends = function () { return p.evaluate(function () { return ['.lc-panel .chart-xaxis', '#chartXAxis'].map(function (q) { return [].map.call(document.querySelectorAll(q + ' span'), function (e) { return e.textContent; }).join(); }); }); }, a = await ends(); await p.evaluate(function () { document.querySelectorAll('#graphWindow [data-win]')[1].click(); }); var b = await ends(); return { a: a, b: b }; };
  C.time.ok = function (r) { return r.a[0] === r.a[1] && r.b[0] === r.b[1] && r.a[0] !== r.b[0] && r.a[0].length > 8; };
  async function run(name, key, w, h, inj, qs) { if (process.env.ONLY && process.env.ONLY.split(',').indexOf(key) < 0) return; await open(w, h, null, qs); C.inj = null; var r = await C[key](), good = C[key].ok(r) && !p.errs.length; ck(name, good, p.errs.length ? p.errs : r); await ctx.close(); if (!inj) return;
    await open(w, h, inj, qs); C.inj = inj; try { r = await C[key](); } catch (e) { r = null; } ck('INJECTED ' + name, good && p.hit === 1 && (!r || !C[key].ok(r)), p.hit === 1 ? undefined : { hit: p.hit }); await ctx.close(); C.inj = null; }

  var mid = ['pwr_board.js', 'if (side != null) ox =', 'if (false) ox ='], sizes = [[1366, 768], [1863, 998], [2391, 1293], [2560, 1200], [2560, 1440], [3440, 1440]];
  for (var z of sizes) await run('ANCHOR ' + z.join('x'), 'anchor', z[0], z[1], z[0] === 2391 || z[1] === 1200 ? mid : null);
  await run('ROOM: no panel where the free width is small', 'anchor', 2391, 1293, ['left_charts.js', 'var ON = 290, OFF = 262;', 'var ON = 60, OFF = 40;']);
  await run('HYST: comes at 290 px, goes under 262, holds between', 'hyst', 2560, 1200, ['left_charts.js', 'OFF = 262;', 'OFF = 290;']);
  await run('STILL: a trip with its alarms moves nothing', 'still', 2560, 1200, ['app.js', "    if (!RD.LeftCharts || !RD.LeftCharts.shown()) return;", "    if (!RD.LeftCharts || !RD.LeftCharts.shown()) return; if (latest && latest.instruments.rps_scrammed) RD.LeftCharts.el().panel.style.width = '300px';"]);
  await run('OWN: other series than the strip chart, and they stay', 'own', 2560, 1200, ['app.js', 'if (!leftCh.def || chartBuf.length < 2 || leftCh.start !== startChart.id) leftCh.def', 'leftCh.def']);
  await run('TWICE: what the strip chart starts with is not repeated', 'twice', 2560, 1200, ['app.js', 'return !ui.series[id] && seriesById(id);', 'return seriesById(id);'], '&board=new&channel=public');
  await run('PICK: its own settings, remembered', 'pick', 2560, 1200, ['app.js', 'csLeft = left === true;', 'csLeft = false;']);
  await run('SHUT: Close, the key, remembered, the diagram in its place', 'shut', 2560, 1200, ['left_charts.js', 'st.closed = x; save();', 'st.closed = x;']);
  await run('SHUT: the diagram keeps its place', 'shut', 2560, 1200, ['left_charts.js', 'apply(); return x;', 'apply(); return shown ? x : x - 20;']);
  await run('UNITS: US and SI, and the two ends of each scale', 'units', 2560, 1200, ['app.js', "setTxt(d.val, L.val == null", "if (!chartAt || !d.val.__t) setTxt(d.val, L.val == null"]);
  await run('LIMITS: the gauges\' alarm and trip points as lines', 'limits', 2560, 1200, ['app.js', 'if (chartAt) html += limitLines(ser, lo, hi, yOf, W);', '']);
  await run('HOVER: lights the reading, one cursor in both charts', 'hover', 2560, 1200, ['app.js', 'if (id) RD.Highlight.enter(RD.Highlight.forSeries(id)); else', 'if (!id)']);
  await run('TIME: the axis and the buttons of the strip chart', 'time', 2560, 1200, ['app.js', "ch$('chartXAxis'), axHtml", "ch$('chartXAxis'), chartAt ? ch$('chartXAxis').innerHTML || axHtml : axHtml"]);
  /* the older board and the phone, drawn with and without this file */
  for (var q of [['classic board 2560x1200', 2560, 1200, '&board=classic&init=hot_full_power'], ['phone 390x844', 390, 844, '&board=new&init=hot_full_power']]) {
    var see = function () { return p.evaluate(function () { return JSON.stringify([stage(), R('.pwr-board-wrap'), getComputedStyle(document.querySelector('.app')).gridTemplateColumns, !!document.getElementById('leftCharts')]); }); };
    await open(q[1], q[2], null, q[3]); var a = await see(); await ctx.close(); await open(q[1], q[2], ['left_charts.js', '', ''], q[3]); var b = await see(); await ctx.close(); ck('OLD: ' + q[0] + ' as without it', a === b && /translate/.test(a) && /false\]$/.test(a), a);
    await open(q[1], q[2], ['left_charts.js', 'if (!yes) {', 'if (false) {'], q[3]); a = await see(); ck('INJECTED OLD: ' + q[0], p.hit === 1 && a !== b); await ctx.close();
  }
  await B.close(); console.log('\n' + pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0);
})().catch(function (e) { console.log('FAIL  ' + e.stack); process.exit(1); });
