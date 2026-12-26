/*
 * verify_board_panels_ui.js: closing the panels of the new desktop board and the step line (ui/board_panels.js), the zones behind an older stretch of a gauge's line (ui/board_gauges.js), the
 * words of its Scanner, and the ring on the tabs. Each check is also run on a page with its part taken out of the source (INJECTED).
 * HOLD: with only the side panel closed nothing of the board moves. GROW: all closed, the plant is larger. ALARM: opens nothing, moves nothing. SAME: the step line says what the panel says.
 * Run: node test/verify_board_panels_ui.js
 */
'use strict';
var path = require('path'), fs = require('fs'), ROOT = path.join(__dirname, '..'), pass = 0, fail = 0;
function ck(n, ok, d) { ok ? pass++ : fail++; console.log((ok ? 'PASS' : 'FAIL') + '  ' + n + (d != null ? '   (' + JSON.stringify(d).slice(0, 500) + ')' : '')); }
function boot() {
  var s = RD.__dev.service(); s.stop(); s.attentionStops = false; window.T = { s: s, step: function (n, a) { s.timeAcceleration = a || 10; for (var i = 0; i < n; i++) s.advanceCycles(1); }, box: function (q) { var e = document.querySelector(q); if (!e) return null; var b = e.getBoundingClientRect(); return [b.left, b.top, b.width, b.height].map(function (v) { return Math.round(v * 10) / 10; }); },
    where: function () { return JSON.stringify(['.cc-panel', '.cc-bldg', '.bg-gauge'].map(T.box)); }, plant: function () { return T.box('.cc-panel')[0] - T.box('.bg-gauge')[0]; }, wait: function (m) { return new Promise(function (d) { setTimeout(d, m || 450); }); },
    paint: function () { var n = s.assembleSnapshot(); n.metadata.running = true; RD.PwrBoard.render(n); RD.BoardCards.tick(n); RD.BoardPanels.tick(n); return n; }, start: function (id) { var b = document.createElement('button'); b.setAttribute('data-ckl-start', id); document.body.appendChild(b); b.click(); b.remove(); } };
}
(async function () {
  var b = await require('playwright').chromium.launch({ headless: true, args: ['--mute-audio'] }), p, r, ctx;
  async function page(c, inj) {
    p = await c.newPage(); p.errs = []; p.on('pageerror', function (e) { p.errs.push(e.message); }); p.hit = inj ? 0 : 1;
    if (inj) await p.route('**/' + inj[0] + '*', function (g) { var t = fs.readFileSync(path.join(ROOT, 'ui', inj[0]), 'utf8'); p.hit = t.split(inj[1]).length - 1; return g.fulfill({ contentType: /css/.test(inj[0]) ? 'text/css' : 'text/javascript', body: t.replace(inj[1], function () { return inj[2]; }) }); });
    await p.goto('file://' + path.join(ROOT, 'ui', 'shell.html') + '?engine=pwr2&dev=1&init=hot_full_power' + (c.qs == null ? '&board=cards' : c.qs)); await p.waitForSelector('#mainMenuBtn', { state: 'attached' }); if (await p.isVisible('#missionOverlay')) await p.click('#missionClose'); await p.waitForTimeout(700); await p.evaluate(boot); return p;
  }
  async function open(w, h, inj, o) { ctx = await b.newContext(Object.assign({ viewport: { width: w, height: h } }, o || {})); ctx.qs = o && o.qs; return page(ctx, inj); }
  async function shut() { await ctx.close(); }

  /* HOLD, GROW, BAR */
  async function sizes(w, h, inj) {
    await open(w, h, inj); return p.evaluate(async function () {
      var o = {}, P = RD.BoardPanels, seen = function () { return ['.right-col', '.strip-chart', '.alarm-panel'].map(function (q) { return T.box(q)[2] > 0 ? 1 : 0; }).join(''); }; o.first = seen() + document.querySelectorAll('.cp-key:not([hidden])').length;
      o.a = T.where(); o.p0 = T.plant(); document.getElementById('cpClose-side').click(); await T.wait(700); o.b = T.where(); o.side = seen(); o.focus = [document.activeElement.id];
      document.getElementById('cpClose-chart').click(); await T.wait(); o.chart = seen(); o.focus.push(document.activeElement.id); document.getElementById('cpClose-alarms').click(); await T.wait(700); o.all = seen(); o.focus.push(document.activeElement.id); o.p1 = T.plant();
      var K = [].slice.call(document.querySelectorAll('.cp-bar > *, .cp-keys > *, .cp-bar .speed button')).filter(function (e) { return e.getClientRects().length && !e.classList.contains('cp-keys'); }).map(function (e) { var q = e.getBoundingClientRect(); return [e.id || e.className || e.textContent, q.left, q.right, q.top, q.bottom, e]; }); o.bad = [];
      K.forEach(function (x, i) { if (x[2] > innerWidth || x[4] > innerHeight || x[5].scrollWidth > x[5].clientWidth + 1 && x[5].tagName === 'BUTTON') o.bad.push(x[0] + ' cut'); K.forEach(function (y, j) { if (j > i && !x[5].contains(y[5]) && !y[5].contains(x[5]) && Math.min(x[2], y[2]) - Math.max(x[1], y[1]) > 0.5) o.bad.push(x[0] + ' / ' + y[0]); }); });
      o.words = [].filter.call(document.querySelectorAll('.cp-key'), function (e) { return !e.hidden; }).map(function (e) { return e.innerText.replace(/\s+/g, ' ').trim(); }); o.clock = T.box('#clock')[2] > 0 && T.box('#playBtn')[2] > 0 && T.box('[data-speed="3600"]')[2] > 0; o.board = T.box('.cc-panel')[0] + T.box('.cc-panel')[2] <= innerWidth && T.box('.cc-panel')[1] + T.box('.cc-panel')[3] <= T.box('.cp-bar')[1];
      ['side', 'chart', 'alarms'].forEach(function (k) { document.getElementById('cpKey-' + k).click(); }); await T.wait(700); o.last = document.activeElement.id; o.c = T.where(); o.end = seen() + document.querySelectorAll('.cp-key:not([hidden])').length; return o;
    });
  }
  for (var z of [[1366, 768], [1440, 900], [1600, 1000], [1920, 1080], [2391, 1293]]) {
    r = await sizes(z[0], z[1]); z = z.join('x') + ' ';
    ck(z + 'HOLD: everything open at first; the side panel closed moves neither controls nor plant', r.first === '1110' && r.side === '011' && r.a === r.b, [r.a, r.b]);
    ck(z + 'GROW: all three closed, the plant with its gauges is at least 15 % wider; open again, all is where it was', r.all === '000' && r.p1 > r.p0 * 1.15 && r.end === '1110' && r.a === r.c, [r.p0, r.p1, r.a, r.c]);
    ck(z + 'BAR: clock, speeds, Scanner and four named buttons, none cut or on another', !r.bad.length && r.clock && r.board && r.words.join() === 'Alarms None,Chart,Instructor,Main Menu', [r.bad.slice(0, 4), r.words]);
    ck(z + 'FOCUS: Close hands it to the button that opens again, that one to Close', r.focus.join() === 'cpKey-side,cpKey-chart,cpKey-alarms' && r.last === 'cpClose-alarms' && !p.errs.length, [r.focus, r.last, p.errs]); await shut();
  }
  r = await sizes(1600, 1000, ['board_panels.css', '.app.cp.cp-hold .view-stack { margin-right: calc(var(--simcol-w, 360px) + 8px); }', '']); ck('INJECTED the diagram is centered in the wider place -> HOLD goes red', p.hit === 1 && r.a !== r.b, p.hit); await shut();
  r = await sizes(1600, 1000, ['board_panels.css', ', .app.cp.cp-nochart.cp-noalarms .bottom-row,', ',']); ck('INJECTED the empty row stays -> GROW goes red', p.hit === 1 && !(r.p1 > r.p0 * 1.15), [r.p0, r.p1]); await shut();
  r = await sizes(1366, 768, ['board_panels.css', '.cp-bar > .scanline { flex: 1 1 0; min-width: 0;', '.cp-bar > .scanline { flex: 1 0 700px;']); ck('INJECTED the Scanner takes its full width -> BAR goes red', p.hit === 1 && r.bad.length > 0, r.bad.slice(0, 2)); await shut();
  r = await sizes(1600, 1000, ['board_panels.js', 'if (focus && live())', 'if (false)']); ck('INJECTED the focus is left on the hidden button -> FOCUS goes red', p.hit === 1 && r.focus.join() !== 'cpKey-side,cpKey-chart,cpKey-alarms', r.focus); await shut();

  /* MEMORY and ALARM, keyboard */
  async function memory(inj) {
    await open(1600, 1000, inj, { reducedMotion: 'reduce' }); await p.focus('#cpClose-side'); await p.keyboard.press('Enter'); await p.focus('#cpClose-chart'); await p.keyboard.press('Space'); await p.click('#cpClose-alarms'); await p.waitForTimeout(500); var w = await p.evaluate(function () { return T.where(); }), hit = p.hit; await p.close(); await page(ctx, inj); await p.waitForTimeout(500);
    return Object.assign(await p.evaluate(function () { return { shut: RD.BoardPanels.closed(), at: T.where(), col: T.box('.right-col')[2] }; }), { was: w, hit: hit });
  }
  r = await memory(); ck('MEMORY: closed by keyboard and pointer, a reload brings the same window back', r.shut.side && r.shut.chart && r.shut.alarms && !r.col && r.at === r.was, r);
  await p.keyboard.press('Escape'); await p.waitForTimeout(300); r = await p.evaluate(function () { return RD.BoardPanels.closed(); }); ck('ESCAPE opens and closes no panel', r.side && r.chart && r.alarms, r);
  async function alarm() {
    return p.evaluate(async function () {
      var o = {}, k = document.getElementById('cpKey-alarms'), tone = function () { return [k.getAttribute('data-tone'), k.getAttribute('data-new'), k.innerText.replace(/\s+/g, ' ').trim(), getComputedStyle(k).backgroundColor]; }; o.calm = tone(); o.at = T.where() + T.box('#cpKey-alarms') + T.box('#scannerPanel');
      T.s.handleCommand({ action: 'inject_failure', failure_id: 'large_loca', severity: 0.02 }); var i = 0; while (i++ < 200 && !T.s.assembleSnapshot().alarms.some(function (a) { return a.state !== 'clear' && a.priority !== 'status'; })) T.step(1, 10); T.paint(); await T.wait(300); o.yellow = tone(); o.at1 = T.where() + T.box('#cpKey-alarms') + T.box('#scannerPanel');
      T.s.handleCommand({ action: 'acknowledge_all_alarms' }); T.step(1, 1); T.paint(); o.ack = tone(); T.s.handleCommand({ action: 'inject_failure', failure_id: 'large_loca', severity: 1 }); T.step(40, 10); var n = T.paint(); await T.wait(300); o.red = tone(); o.n = n.alarms.filter(function (a) { return a.state !== 'clear' && a.priority !== 'status'; }).length; o.label = n.alarms.map(function (a) { return a.tile_label; }).some(function (l) { return l && o.red[2].indexOf(l) > 0; });
      o.at2 = T.where() + T.box('#cpKey-alarms') + T.box('#scannerPanel'); o.shut = RD.BoardPanels.closed(); return o; });
  }
  r = await alarm(); var good = function (r) { return r.calm[2] === 'Alarms None' && !r.calm[0] && r.yellow[0] === 'y' && r.yellow[1] === 'yes' && /^Alarms \d+ \w/.test(r.yellow[2]) && r.ack[1] == null && r.ack[0] && r.red[0] === 'r' && r.red[2].indexOf('Alarms ' + r.n + ' ') === 0 && r.label && r.at === r.at1 && r.at === r.at2 && r.shut.alarms && r.shut.side; };
  ck('ALARM while closed: the button turns yellow, then red, counts and names the newest, is filled until acknowledged; nothing opens or moves', good(r) && !p.errs.length, [r.calm[2], r.yellow[2], r.red[2], r.n, r.at, r.at2, p.errs]); await shut();
  r = await memory(['board_panels.js', 'closed[k] = !!shut; save();', 'closed[k] = !!shut;']); ck('INJECTED nothing is stored -> MEMORY goes red', r.hit === 1 && !r.shut.side, r.shut); await shut();
  for (var m of [['board_panels.css', '#cpKey-alarms { width: 236px;', '#cpKey-alarms {', 'the button is as wide as its words'], ['board_panels.js', "if (live() && closed.alarms) alarms(s);", "if (live() && closed.alarms) { alarms(s); if (el.keys.alarms.getAttribute('data-tone') === 'r') set('alarms', false); }", 'a critical alarm opens the list']]) { await memory(m.slice(0, 3)); r = await alarm(); ck('INJECTED ' + m[3] + ' -> ALARM goes red', p.hit === 1 && !good(r), [r.at === r.at1, r.shut]); await shut(); }

  /* the step line */
  async function line(w, h, inj) {
    await open(w, h, inj); return p.evaluate(async function () {
      var o = { bad: [] }, P = RD.BoardPanels, $ = function (q) { return document.querySelector(q); }, off = function (e) { return e.hasAttribute('aria-disabled'); }; P.set('side', true); P.set('chart', true); P.set('alarms', true); await T.wait(600); o.none = !!T.box('.cp-step')[2]; T.start('pwr_lower_power'); await T.wait(900); o.opened = T.box('.right-col')[2] > 0 && !T.box('.cp-step')[2]; P.set('side', true); await T.wait(900);
      o.ring = [].map.call(document.querySelectorAll('.ckl-step-glow'), function (e) { var t = e.closest('[data-item]'); return t && t.getClientRects().length && t.getAttribute('data-item'); }).filter(Boolean); o.box = T.box('.cp-step'); o.at = T.where();
      var same = function (tag) { var R = $('#cklRun'), l = R.querySelector('.ckl-line-act'), t = [].filter.call(R.querySelectorAll('.ckl-active .ckl-crit'), function (x) { return /\u25cb/.test(x.textContent); }), g = R.querySelector('[data-ckl-check]'), w = R.querySelector('[data-wt-rewind]');
        if (!l || $('.cp-act').textContent !== l.textContent) o.bad.push(tag + ' action'); if (!!t.length !== !!$('.cp-need').textContent || t.length && $('.cp-need').textContent.indexOf(t[0].textContent.replace(/^\s*\u25cb\s*/, '')) < 0) o.bad.push(tag + ' checks'); if (off($('.cp-go')) !== g.disabled || off($('.cp-back')) !== w.disabled) o.bad.push(tag + ' keys'); return $('.cp-step').innerText.replace(/\s+/g, ' '); };
      o.t1 = same('start'); T.s.handleCommand({ action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 680 }); T.step(30, 1); await T.wait(500); o.t2 = same('done'); o.go = !off($('.cp-go')); $('.cp-go').focus(); $('.cp-go').click(); T.step(5, 1); await T.wait(500); o.t3 = same('second'); o.held = document.activeElement.className; o.at3 = T.where(); o.box3 = T.box('.cp-step');
      $('.cp-act').textContent = 'A long action. '.repeat(40); $('.cp-need').textContent = 'A long check '.repeat(20); o.box4 = T.box('.cp-step'); o.at4 = T.where(); o.over = [].some.call(document.querySelectorAll('.cp-step > *'), function (e, i, L) { var q = e.getBoundingClientRect(), n = L[i + 1] && L[i + 1].getBoundingClientRect(); return n && q.right > n.left + 0.5; }); T.s.handleCommand({ action: 'stop_checklist' }); T.step(1, 1); await T.wait(700); o.gone = T.box('.cp-step')[2]; return o; });
  }
  var ok = function (r) { return !r.none && r.opened && r.ring.length > 0 && !r.bad.length && /^Step 1 of 5/.test(r.t1) && /Step done/.test(r.t2) && r.go && /^Step 2 of 5/.test(r.t3) && /cp-go/.test(r.held) && r.at === r.at3 && r.at === r.at4 && r.box[3] === 48 && String(r.box) === String(r.box4) && !r.over && !r.gone; };
  for (z of [[1600, 1000], [1366, 768], [2391, 1293]]) { r = await line(z[0], z[1]); ck(z.join('x') + ' STEP LINE: only with a walkthrough and the Instructor closed; says and does what the panel does; the ring stays on its key; a long text moves nothing', ok(r) && !p.errs.length, [r, p.errs]); await shut(); }
  for (m of [['board_panels.js', 'if (el.lineKey !== k) {', 'if (!el.lineKey) {', 'the line keeps its first words'], ['app.js', 'render(latest); cklRefreshStepGlow(); }', 'render(latest); }', 'the ring is not put on the new keys'], ['board_panels.css', '.cp-step { flex: 0 0 auto; height: 48px;', '.cp-step { flex: 0 0 auto;', 'the line is as high as its text'], ['app.js', "    if (RD.BoardPanels) RD.BoardPanels.open('side');   // a walkthrough", '    // a walkthrough', 'a walkthrough starts behind a closed panel']]) {
    r = await line(1600, 1000, m.slice(0, 3)); ck('INJECTED ' + m[3] + ' -> STEP LINE goes red', p.hit === 1 && !ok(r), [p.hit, r.bad, r.ring, r.opened]); await shut();
  }

  /* the zones of their time */
  async function past(inj) {
    await open(1600, 1000, inj); return p.evaluate(function () {
      var o = {}, G = RD.BoardGauges, w = 0; G.tune({ now: function () { return w; } }); var run = function (sec) { for (var t = T.s.simTime + sec; T.s.simTime < t;) { T.s.timeAcceleration = 10; T.s.advanceCycles(1); w += 0.1; T.paint(); } }; var at = function (id, x) { var e = G.made[id].el, L = e.querySelector('.bg-line').getAttribute('points').split(' ').map(function (q) { return q.split(',').map(Number); }), x0 = L[0][0], x1 = L[L.length - 1][0], q = L.reduce(function (a, b) { return Math.abs(b[0] - x0 - x * (x1 - x0)) < Math.abs(a[0] - x0 - x * (x1 - x0)) ? b : a; });
        return [].filter.call(e.querySelectorAll('.bg-back rect'), function (r) { var a = +r.getAttribute('x'), b = +r.getAttribute('y'); return q[0] >= a - 0.1 && q[0] <= a + +r.getAttribute('width') + 0.1 && q[1] >= b - 1.3 && q[1] <= b + +r.getAttribute('height') + 1.3; }).map(function (r) { return r.getAttribute('data-zone'); }).join(); };
      run(150); T.s.handleCommand({ action: 'scram' }); T.s.handleCommand({ action: 'scram' }); run(60); var P = 'imrzl4b7g9m', f = G.made[P].state(); o.trip = Math.round(f.frame.th); o.old = at(P, 0.2); o.now = at(P, 1); o.dot = f.zone;
      /* a trip blocked by hand, a program that moved: the older stretch keeps what was in force. Each gauge in turn: what stood behind the line when it was drawn */
      var H = {}; o.bad = []; for (var i = 0; i < 40; i++) { run(3); if (i === 20) break; } Object.keys(G.made).forEach(function (id) { var s = G.made[id].state(), z = at(id, 1); if (z.split(',').indexOf(s.zone) < 0) o.bad.push(id + ' ' + z + ' ' + s.zone); }); G.made[P].el.click(); T.paint(); var L = document.querySelector('.bg-large'); o.large = [].filter.call(L.querySelectorAll('svg > g:nth-of-type(1) rect'), function (r) { return r.getAttribute('data-zone') === 'trip'; }).map(function (r) { return +r.getAttribute('x') > 60; }); run(160); o.later = at(P, 0.02); return o; });
  }
  r = await past(); ck('TIME: after a trip the stretch at full power stands on the zones it was drawn in, the present one on those of now, small and large', r.trip === 35 && /best/.test(r.old) && !/trip/.test(r.old) && r.large.length && r.large.every(Boolean) && !r.bad.length && r.now.indexOf(r.dot) >= 0 && !p.errs.length, [r, p.errs]); await shut();
  r = await past(['board_gauges.js', 'past = Lm.last(t, WIN, F, Z); }', '}']); ck('INJECTED the zones of now behind every stretch -> TIME goes red', p.hit === 1 && /trip/.test(r.old), [p.hit, r.old]); await shut();

  /* the words of the Scanner; the tab ring; the older board */
  await open(1600, 1000); r = await p.evaluate(function () { var I = RD.PwrBoardInspect, S = JSON.stringify(I, function (k, v) { return typeof v === 'function' ? undefined : v; }) || '', n = 0, bad = []; [].forEach.call(document.querySelectorAll('.pwr-board-stage [data-item], [data-scanner-detail], [data-scanner-hint]'), function (e) { var id = e.getAttribute('data-item'), q = id && (I.entry ? I.entry(id) : I.get ? I.get(id) : I.lookup ? I.lookup(id) : null), t = id ? JSON.stringify(q || '') : (e.getAttribute('data-scanner-hint') || '') + (e.getAttribute('data-scanner-detail') || ''); if (t.length > 4) n++; var m; if (!id) t = RD.BoardPanels.words(e.getAttribute('data-scanner-hint') || '') + RD.BoardPanels.words(e.getAttribute('data-scanner-detail') || ''); t = t.replace('the steam lies', ''); m = /can lie|\blies\b|\blying|decei|mislead|LO TRIP BLKD/i.exec(t); if (m) bad.push([id || e.id || e.className, m[0]]); }); return { n: n, bad: bad, keys: Object.keys(I) }; });
  ck('WORDS: no Scanner text of the new board speaks of a gauge that lies, none names the old BLKD word', r.n > 60 && !r.bad.length, r);
  await p.hover('.chart-plot'); await p.click('#scannerToggle'); await p.hover('.chart-plot'); await p.waitForTimeout(400); r = await p.evaluate(function () { return document.getElementById('scanner').textContent; }); ck('WORDS: the chart\'s text in the Scanner is the new one', /also when a sensor has failed/.test(r) && !/ lies /.test(r), r.length);
  var ring = async function () { var P = RD.MANUAL_PROCEDURES.pwr2.filter(function (q) { return q.id === 'pwr_lower_power'; })[0], five = P.steps[4]; P.steps[0].hl = five.hl; P.steps[0].hl_watch = five.hl_watch; P.steps[0].accs = five.accs; P.steps[0].do = five.do; T.start('pwr_lower_power'); await T.wait(900); T.paint(); return [[].map.call(document.querySelectorAll('.cc-tab.cc-want'), function (e) { return e.textContent; }), [].map.call(document.querySelectorAll('.ckl-step-glow'), function (e) { return e.getAttribute('data-ckl-hl'); })]; };
  r = await p.evaluate(ring);
  ck('RING: Lower Power 5 rings Load and the rods at its start, no tab before its key is due', !r[0].length && r[1].indexOf('Load Setpoint') >= 0 && r[1].indexOf('Steam Dump — Auto') < 0, r); await shut();
  await open(1600, 1000, ['app.js', 'return cklDueLabels(st, ck);', 'return st.hl;']); r = await p.evaluate(ring); ck('INJECTED every key of the step is ringed at once -> RING goes red', p.hit === 1 && r[0].length > 0, r[0]); await shut();
  ctx = await b.newContext({ viewport: { width: 1600, height: 1000 } }); ctx.qs = ''; await page(ctx); r = await p.evaluate(function () { return [document.querySelectorAll('.cp-close, .cp-bar, .cp-step').length, T && document.getElementById('demoBtn').getClientRects().length, /can lie/.test(JSON.stringify(document.title))]; }).catch(function (e) { return [String(e)]; }); ck('OLD: today\'s board has its focus button and none of this', r[0] === 0 && r[1] === 1, r); await shut();
  await b.close(); console.log('\n' + pass + '/' + (pass + fail) + ' passed'); process.exit(fail ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(1); });
