/* verify_grid_day_ui.js -- A Day on the Grid (#529) in a real page, on the board players have (no ?board=new).
 *   SPEED: step 7, the reading leaves its range and is brought back: the speed the step asks for comes back and "Slowed to 10x... Do the line marked Now." goes; with Auto warp off, and after a speed the player pressed, that speed is left alone.
 *   CHART: step 8 shows 12 hours, so the whole run; a span the player picks after that wins, and the span of before comes back when the walkthrough ends.
 *   WORDS: steps 3 and 7 name the chart's lines as the chart does (Xenon, Tavg); the tick on the load says LOAD, as the box does; the card's head says its name once; More information of step 7 stands in two paragraphs.
 *   LOAD: a save loaded while the walkthrough runs keeps its lines on the chart; a Load typed too early in step 1 takes the clock down with the reason in words, on the toast and on the tab; the speed the player pressed comes back after the rods, also when a save was loaded in between, and the card then offers no other.
 * Each is run again on a broken copy of its source and must go red.   Run: node test/verify_grid_day_ui.js [speed | chart | words | load: one part only] */
'use strict';
var path = require('path'), fs = require('fs'), ROOT = path.join(__dirname, '..'), pass = 0, fail = 0;
function ck(n, ok, d) { ok ? pass++ : fail++; console.log((ok ? 'PASS' : 'FAIL') + '  ' + n + (d != null ? '   (' + JSON.stringify(d).slice(0, 700) + ')' : '')); }
/* a save at the start of a step, made in Node on the full stack */
function saveAt(step) {
  var Q = require('./run_ckl_phone_line.js'), v = Q.boot('hot_full_power'), i; v.running = true; v.attentionStops = false; for (i = 0; i < 2; i++) v.tick();
  v.handleCommand({ action: 'start_checklist', procedure_id: 'pwr_grid_day' }); for (i = 0; i < 3; i++) v.tick(); v.instructor.checklist.idx = step; v.instructor.checklist.accsState = null; for (i = 0; i < 2; i++) v.tick(); return JSON.stringify(v.saveState());
}
(async function () {
  var pw = require('playwright'), b = await pw.chromium.launch({ headless: true, args: ['--mute-audio'] }), p, S3 = saveAt(2), S7 = saveAt(6), only = process.argv[2] || '';
  /* GitHub's machines run the plant at 9x where 60x is asked (run 52674669011): the same waits, longer there. They end as soon as what they wait for is seen. RD_SLOW=8 gives this machine that speed */
  var SLOW = process.env.CI || process.env.RD_SLOW ? 6 : 1;
  async function open(breaks, off) {
    if (p) await p.context().close(); var c = await b.newContext({ viewport: { width: 1600, height: 1000 } }); p = await c.newPage(); if (+process.env.RD_SLOW) await (await c.newCDPSession(p)).send('Emulation.setCPUThrottlingRate', { rate: +process.env.RD_SLOW }); p.errs = []; if (off) await p.addInitScript(function () { localStorage.setItem('rd_ckl_auto_warp', '0'); }); p.on('pageerror', function (e) { p.errs.push(e.message); });
    var by = {}; (breaks || []).forEach(function (q) { (by[q[0]] = by[q[0]] || []).push(q); });
    for (var f of Object.keys(by)) { var src = fs.readFileSync(path.join(ROOT, f), 'utf8'); by[f].forEach(function (q) { if (src.split(q[1]).length !== 2) throw new Error('the injection does not fit ' + f + ': ' + q[1]); src = src.replace(q[1], function () { return q[2]; }); });
      (function (body, name) { p.route(function (u) { return u.pathname.slice(-name.length) === name; }, function (r) { r.fulfill({ contentType: 'text/javascript', body: body }); }); })(src, '/' + f); }
    await p.goto('file://' + path.join(ROOT, 'ui/shell.html') + '?engine=pwr2&dev=1&start=hot_full_power'); await p.waitForTimeout(2500);
  }
  async function start() {   /* by the menu, as a player */
    if (!await p.locator('[data-mmode="walkthroughs"]').isVisible()) await p.click('#mainMenuBtn'); await p.click('[data-mmode="walkthroughs"]'); await p.waitForTimeout(300); await p.click('.wt-row:has([data-wtstart="pwr_grid_day"])'); await p.waitForTimeout(300); await p.click('[data-wtstart="pwr_grid_day"]'); await p.waitForTimeout(1500);
  }
  var load = function (s) { return p.evaluate(function (s) { var v = RD.__dev.service(); v.stop(); v.running = false; v.loadState(JSON.parse(s)); v.start(); }, s); };
  var rate = function () { return p.evaluate(function () { return RD.__dev.service().timeAcceleration; }); }, note = function () { return p.evaluate(function () { return document.querySelector('#warpInfo').textContent; }); };
  async function until(f, ms) { var t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await p.waitForTimeout(100); } return false; }
  var dref = function () { return p.evaluate(function () { return RD.__dev.service().assembleSnapshot().instruments.tavg_tref_dev * 1.8; }); };
  var rods = function (a, dir) { return p.evaluate(function (q) { RD.__dev.service().handleCommand(q); }, dir ? { action: a, group_id: 'control', direction: dir, speed: 'normal' } : { action: a, group_id: 'control' }); };
  /* step 7: out of range on the cold side by an INSERT, back by a WITHDRAW. mode: off (Auto warp off), hand (10x pressed by the player) */
  async function speed(breaks, mode) {
    await open(breaks, mode === 'off'); await start(); await load(S7); await p.waitForTimeout(800); var o = {};
    if (mode) await p.click('[data-speed="' + (mode === 'off' ? 60 : 10) + '"]');
    o.open = await until(async function () { return await rate() === (mode === 'hand' ? 10 : 60); }, 12000) ? await rate() : 'x' + await rate();
    await rods('rod_start', -1); await until(async function () { return await dref() < -5.6; }, 40000 * SLOW); await rods('rod_stop'); await until(async function () { return await rate() === 10; }, 700 * SLOW); await until(async function () { return /Slowed to/.test(await note()); }, mode === 'hand' ? 700 : 5000 * SLOW); o.out = [await rate(), /Slowed to/.test(await note())];
    await rods('rod_start', 1); await until(async function () { return await dref() > -2.6; }, 40000 * SLOW); await rods('rod_stop'); await until(async function () { return await rate() === 60 && !/Slowed to/.test(await note()); }, 7000 * SLOW); o.back = [await rate(), /Slowed to/.test(await note())]; return o;
  }
  var A = 'ui/app.js', M = 'ui/manual_procedures.js', W = 'ui/board_words.js', noteRule = [A, 'else if (slowedByStep(warpNote.reason) && !cklSlowStands(s)) warpNote = null;', ''], r;
  var good = function (o) { return o.open === 60 && o.out[0] === 10 && o.out[1] && o.back[0] === 60 && !o.back[1]; };
  if (!only || only === 'speed') {
    r = await speed(); ck('SPEED: step 7 runs at 60x, 10x while the reading is out, 60x again after it, and the line about 10x is gone', good(r) && !p.errs.length, [r, p.errs]);
    r = await speed([[M, 'hold: 5400, wait_first: true,', 'hold: 5400,']]); ck('INJECTED the first row is not a wait -> SPEED goes red', !good(r), r);
    r = await speed(null, 'hand'); ck('SPEED: 10x pressed by the player stays 10x, and the line is gone', r.back[0] === 10 && !r.back[1], r);
    r = await speed(null, 'off'); ck('SPEED: with Auto warp off no line about 10x stays', r.back[1] === false, r);
    r = await speed([noteRule], 'off'); ck('INJECTED the line is not taken away -> it stands on', r.back[1] === true, r);
  }
  /* eight plant-hours, then step 8 */
  async function chart(breaks) {
    await open(breaks); await start(); var o = {}; await p.evaluate(function () { var s = RD.__dev.service(); s.stop(); s.running = true; s.attentionStops = false; s.timeAcceleration = 600; while (s.simTime < 28800) { s.timeAcceleration = 600; s.advanceCycles(1); } s.instructor.checklist.idx = 7; s.instructor.checklist.accsState = null; s.timeAcceleration = 1; s.advanceCycles(5); }); await p.waitForTimeout(1200);
    var span = function () { return p.evaluate(function () { return Math.round(RD.__dev.chartSpan() / 360) / 10; }); };
    o.step8 = await span(); o.names = await p.evaluate(function () { return [].map.call(document.querySelectorAll('.lane-name'), function (e) { return e.textContent; }); });
    await p.evaluate(function () { document.querySelector('#graphWindow [data-win="1800"]').click(); }); await p.waitForTimeout(400); o.picked = await span(); await p.evaluate(function () { RD.__dev.cmd({ action: 'stop_checklist' }); RD.__dev.service().advanceCycles(2); }); await p.waitForTimeout(600); o.after = await span(); return o;
  }
  var whole = function (o) { return o.step8 === 12 && o.picked === 0.5 && o.after <= 0.5; };
  if (!only || only === 'chart') {
    r = await chart(); ck('CHART: step 8 shows 12 hours, the whole run, and a span picked after that wins', whole(r) && !p.errs.length, [r, p.errs]); ck('CHART: the first two lines are Xenon and Tavg', /^Xenon/.test(r.names[0]) && /^Tavg/.test(r.names[1]), r.names);
    r = await chart([[A, "if (win === 'all') win = 43200;", '']]); ck("INJECTED the page does not know 'all' -> CHART goes red", !whole(r), r);
  }
  /* the player's own Settings, Load */
  var file = async function (txt) { await p.setInputFiles('#loadFile', { name: 'a.json', mimeType: 'application/json', buffer: Buffer.from(txt) }); await p.waitForTimeout(1200); if (!await p.evaluate(function () { return RD.__dev.service().running; })) await p.click('#playBtn'); await p.waitForTimeout(800); };
  var lines = function () { return p.evaluate(function () { return [].map.call(document.querySelectorAll('.lane-name'), function (e) { return e.textContent; }).join(); }); };
  async function again(breaks) { await open(breaks); await start(); await file(S3); var o = [await lines()]; await file(S3); o.push(await lines()); return o; }
  async function reason(breaks) { await open(breaks); await start(); var o = {}; await p.click('[data-speed="10"]'); await p.evaluate(function () { window.TABS = {}; setInterval(function () { var t = document.querySelector('#warpTab'); if (t && !t.hidden) TABS[document.querySelector('#warpTabText').textContent] = 1; }, 50); RD.__dev.cmd({ action: 'set_load_target', mwe: 50 }); });
    await until(async function () { return await rate() === 1; }, 9000); await p.waitForTimeout(500); o.toast = await p.evaluate(function () { return document.querySelector('#appToast').textContent; }); o.tab = await p.evaluate(function () { return Object.keys(TABS).filter(function (x) { return /^Back to/.test(x); })[0]; }); return o; }
  /* step 7 asks for 60x. The player's speed, the reading out (10x), a save and its load, the reading back */
  async function hand(breaks, x, slow) { await open(breaks); await start(); await load(S7); await p.waitForTimeout(600); var o = {}; if (slow) await p.evaluate(function () { var t = 0.01; Object.defineProperty(RD.__dev.service().pacing, 'stepBudgetMs', { get: function () { return t; }, set: function () {} }); }); await p.click('[data-speed="' + x + '"]'); await p.waitForTimeout(500); o.set = await rate();
    await rods('rod_start', -1); await until(async function () { return await dref() < -5.6; }, 40000 * SLOW); await rods('rod_stop'); await until(async function () { return await rate() === 10; }, 8000 * SLOW); o.out = await rate(); await file(await p.evaluate(function () { return JSON.stringify(RD.__dev.service().saveState()); }));
    await rods('rod_start', 1); await until(async function () { return await dref() > -2.6; }, 40000 * SLOW); await rods('rod_stop'); await until(async function () { return await rate() === x; }, 6000 * SLOW); await p.waitForTimeout(300); o.back = await rate(); o.offer = await p.evaluate(function () { var g = document.querySelector('[data-ckl-warp]'); return g && g.getClientRects().length ? g.textContent : ''; }); o.badge = await p.evaluate(function () { return document.querySelector('#ffRate').textContent; }); return o; }
  if (!only || only === 'load') {
    r = await again(); var keeps = function (o) { return /^Xenon,Tavg/.test(o[0]) && o[1] === o[0]; }; ck('LOAD: a save loaded while the walkthrough runs keeps its lines on the chart', keeps(r) && !p.errs.length, r);
    r = await again([[A, 'cklChart.key = null;   // a walkthrough', '// a walkthrough']]); ck('INJECTED the lines are not put on again -> LOAD goes red', !keeps(r), r);
    var told = function (o) { return /^Dropped to real time: LOAD reads less than 100 MW\.$/.test(o.toast) && /^Back to 1×\. LOAD reads less than 100 MW\. \d+ s of plant time passed\.$/.test(o.tab); };
    r = await reason(); ck('LOAD: a Load typed too early: the toast and the tab say why the clock came down', told(r), r);
    r = await reason([[A, '(?:—|:) $/.test(base)', '— $/.test(base)']]); ck('INJECTED the reason is left out -> goes red', !told(r), r);
    r = await hand(null, 60); ck('LOAD: 60x pressed by the player is back after the rods and a load, and no other speed is offered', r.set === 60 && r.out === 10 && r.back === 60 && !r.offer && /60×/.test(r.badge), r);
    /* a slow machine, every time: the step budget is spent at once, so a broadcast ends before the walkthrough is graded inside it (1.12.3 lost the 60x there) */
    var ask = ['layers/instructor_layer.js', '    if (this.checklist) this._shortWhen();', ''], own = [A, 'if (want === RD.CklShort.SLOW_MOST && want < cur && !moved && cklAuto.over && RD.CklShort.most10(a.st, a.ck)) { cklAuto.look = cur; cklAuto.was = want; }', ''], kept = function (o) { return o.set === 60 && o.out === 10 && o.back === 60 && !o.offer; };
    r = await hand(null, 60, true); ck('LOAD: ...on a slow machine too', kept(r) && !p.errs.length, r);
    r = await hand([ask], 60, true); ck('LOAD: ...and when the page takes the clock down itself', kept(r), r);
    /* 60x pressed, a wrong Load typed (1x), the right one again: no jump from 1x to 60x without the warning */
    async function jump(breaks) { await open(breaks); await start(); await load(S7); await p.waitForTimeout(600); var o = {}, put = function (n) { return p.evaluate(function (n) { RD.__dev.service().handleCommand({ action: 'set_load_target', mwe: n }); }, n); }; await p.click('[data-speed="60"]'); await p.waitForTimeout(500); o.set = await rate();
      await put(90); await until(async function () { return await rate() === 1; }, 9000 * SLOW); o.wrong = await rate(); await p.waitForTimeout(700); await put(100); await p.waitForTimeout(1200); o.right = await rate(); return o; }
    var calm = function (o) { return o.set === 60 && o.wrong === 1 && o.right === 1; }, wide = [A, 'want === RD.CklShort.SLOW_MOST && want < cur && !moved && cklAuto.over && RD.CklShort.most10(a.st, a.ck)', 'want < cur && !moved && cklAuto.over'];
    r = await jump(); ck('LOAD: a wrong number put right: no jump from 1x to 60x without the warning', calm(r) && !p.errs.length, r);
    r = await jump([wide]); ck('INJECTED every drop is put back -> goes red', !calm(r) && r.wrong === 1, r);
    r = await hand([ask, own], 60, true); ck('INJECTED neither keeps the speed -> goes red', !kept(r), r);
    r = await hand([[A, 'cklAuto.look = pc.look || 0;', '']], 60); ck('INJECTED the save does not say which speed to go back to -> goes red', r.back !== 60 || !!r.offer, r);
  }
  /* the card as drawn */
  async function words(breaks) {
    await open(breaks); await start(); var o = {}, text = function () { return p.evaluate(function () { return document.querySelector('#cklLog').innerText.replace(/\s+/g, ' '); }); };
    await load(S3); await p.waitForTimeout(1200); o.head = await p.evaluate(function () { return document.querySelector('.ckl-head b').textContent; }); var t3 = await text(); o.three = (/On the chart,[^.]*\./.exec(t3) || [''])[0]; o.tick = await p.evaluate(function () { return RD.MANUAL_PROCEDURES.pwr2.filter(function (q) { return q.id === 'pwr_grid_day'; })[0].steps[2].accs[0].label; });
    await load(S7); await p.waitForTimeout(1200); o.seven = (/On the chart,[^.]*\./.exec(await text()) || [''])[0];
    await p.evaluate(function () { var t = document.querySelector('.ckl-why-tog'); if (t && t.getAttribute('aria-expanded') !== 'true') t.click(); }); await p.waitForTimeout(400);
    o.paras = await p.evaluate(function () { return [].map.call(document.querySelectorAll('.ckl-more-box .ckl-why-body p'), function (e) { var q = e.getBoundingClientRect(); return [Math.round(q.top), Math.round(q.bottom)]; }); }); return o;
  }
  var chartNames = function (o) { return /Xenon rises and Tavg,/.test(o.three) && /Xenon falls and Tavg,/.test(o.seven); }, tick = function (o) { return /^LOAD left at 50 MW/.test(o.tick); }, once = function (o) { return o.head === 'A Day on the Grid \u2014 Mode 1, At Power'; }, two = function (o) { return o.paras.length === 2 && o.paras[1][0] - o.paras[0][1] >= 5; };
  if (!only || only === 'words') {
    r = await words(); ck('WORDS: steps 3 and 7 name the lines of the chart as the chart does', chartNames(r) && !p.errs.length, [r.three, r.seven, p.errs]); ck('WORDS: the check on the load says LOAD', tick(r), r.tick); ck('WORDS: the card\'s head says the name once', once(r), r.head); ck('WORDS: More information of step 7 stands in two paragraphs', two(r), r.paras);
    r = await words([[W, 'On the chart, Xenon (rises|falls)', 'On the graph, Xenon (rises|falls)'], [W, '|left at \\d|', '|'], [A, 'mesc(legHead(ui.engineKey, pr))', "mesc(legName(ui.engineKey, pr) + ' \u2014 ' + pr.title)"], [A, "split('\\n\\n')", "split('#')"]]);
    ck('INJECTED the gauge\'s name for the chart\'s line -> red', !chartNames(r), r.three); ck('INJECTED "Load left at" is left as it is -> red', !tick(r), r.tick); ck('INJECTED the head is name and title -> red', !once(r), r.head); ck('INJECTED one paragraph -> red', !two(r), r.paras);
  }
  await b.close(); console.log('\n' + pass + '/' + (pass + fail) + ' passed'); process.exit(fail ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(1); });
