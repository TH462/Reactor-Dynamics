/* verify_grid_day_ui.js -- what the newcomer of 2026-12-28 met on the new desktop board in A Day on the Grid (#529), in a real page:
 *   SPEED: step 6, the reading leaves its range and is brought back: the speed the step asks for comes back and "Slowed to 10x... Do the line marked Now." goes; with Auto warp off, and after a speed the player pressed, that speed is left alone.
 *   SCANNER: every caption and figure of the diagram, the round gauges and the control panel shows the text of its own item (the table SAYS), none keeps the text shown before.
 *   CHART: step 7 shows the whole run; a span the player picks after that wins; the span of before comes back when the walkthrough ends. The names on the chart are the names on the gauges.
 *   HEATUP: the word before the rate follows the direction.   Each is run again on a broken copy of its source and must go red.   Run: node test/verify_grid_day_ui.js [speed | scanner | heat | chart: one part only] */
'use strict';
var path = require('path'), fs = require('fs'), ROOT = path.join(__dirname, '..'), pass = 0, fail = 0;
function ck(n, ok, d) { ok ? pass++ : fail++; console.log((ok ? 'PASS' : 'FAIL') + '  ' + n + (d != null ? '   (' + JSON.stringify(d).slice(0, 700) + ')' : '')); }
/* a save at the start of a step, made in Node on the full stack */
function saveAt(step) {
  var Q = require('./run_ckl_phone_line.js'), v = Q.boot('hot_full_power'), i; v.running = true; v.attentionStops = false; for (i = 0; i < 2; i++) v.tick();
  v.handleCommand({ action: 'start_checklist', procedure_id: 'pwr_grid_day' }); for (i = 0; i < 3; i++) v.tick(); v.instructor.checklist.idx = step; v.instructor.checklist.accsState = null; for (i = 0; i < 2; i++) v.tick(); return JSON.stringify(v.saveState());
}
/* caption on the board > how the title of its scanner text begins */
var SAYS = { 'Reactor power': 'Reactor power', 'Coolant temp': 'Coolant temp|Steam dump' /* also what the dump holds */, 'Pressurizer level': 'Pressurizer level', 'Primary pressure': 'Primary pressure', 'Subcooling': 'Subcooling', 'Steam gen. level': 'Steam gen. level', 'Boric acid': 'Boric Acid Tank', 'Volume control tank': 'Volume Control Tank',
  'Hot leg': 'Hot leg', 'Cold leg': 'Cold leg', 'Coolant flow': 'Coolant flow', 'Water': 'Pressurizer Temperature', 'Heaters': 'Heaters', 'Relief tank': 'Relief tank', 'Safety valves': 'Safety valves', 'Relief valve': 'Relief valve', 'Relief pipe': 'Relief pipe', 'Steam flow': 'Steam flow', 'To air': 'Steam to air',
  'Dump': 'Steam dump', 'Feed flow': 'Feed flow', 'Polisher': 'Polisher', 'Auxiliary feed': 'Auxiliary feed', 'Pump pressure': 'Auxiliary feed', 'Governor': 'Governor', 'Speed': 'Turbine Speed', 'Vacuum': 'Condenser Vacuum', 'Charging': 'Charging Flow', 'Seal water': 'Seal water', 'Letdown': 'Letdown Flow',
  'Injection': 'Injection', 'Water left': 'Accumulator', 'Containment': 'Containment Pressure', 'Boron': 'Boron in the coolant', 'Output': 'Output', '\u0394REF': '\u0394REF', 'Startup rate': 'Startup rate', '\u0394T': 'Core temperature rise', 'Source': 'Source range', 'Interm.': 'Intermediate range', 'Control': 'Control rods',
  'Shutdown': 'Shutdown rods', 'To trip': 'Margin to trip', 'Air': 'Containment air', 'Fans': 'Containment fans', 'Block valve': 'Block valve', 'Turbine steam': 'Steam to the turbine', 'Cooldown': 'Cooldown Pump', 'Cooldown rate': 'Heatup or cooldown rate', 'Cooler': 'Cooldown Cooler',
  'CONTROL': 'Control rods', 'LOAD': 'Load', 'BORON': 'Boron', 'RATE': 'Load rate', 'OUTSIDE WATER': 'Cooling water', 'SPRAY': 'Spray by hand', 'HEATER': 'Power by hand (heaters)', 'LETDOWN': 'Letdown status' };
(async function () {
  var pw = require('playwright'), b = await pw.chromium.launch({ headless: true, args: ['--mute-audio'] }), p, S6 = saveAt(5), only = process.argv[2] || '';
  async function open(breaks, off, size) {
    if (p) await p.context().close(); var c = await b.newContext({ viewport: size || { width: 1600, height: 1000 } }); p = await c.newPage(); p.errs = []; if (off) await p.addInitScript(function () { localStorage.setItem('rd_ckl_auto_warp', '0'); }); p.on('pageerror', function (e) { p.errs.push(e.message); });
    var by = {}; (breaks || []).forEach(function (q) { (by[q[0]] = by[q[0]] || []).push(q); });
    for (var f of Object.keys(by)) { var src = fs.readFileSync(path.join(ROOT, f), 'utf8'); by[f].forEach(function (q) { if (src.split(q[1]).length !== 2) throw new Error('the injection does not fit ' + f + ': ' + q[1]); src = src.replace(q[1], function () { return q[2]; }); });
      (function (body, name) { p.route(function (u) { return u.pathname.slice(-name.length) === name; }, function (r) { r.fulfill({ contentType: 'text/javascript', body: body }); }); })(src, '/' + f); }
    await p.goto('file://' + path.join(ROOT, 'ui/shell.html') + '?engine=pwr2&dev=1&board=new&start=hot_full_power'); await p.waitForTimeout(2500);
  }
  async function start() {   /* by the menu, as a player */
    if (!await p.locator('[data-mmode="walkthroughs"]').isVisible()) await p.click('#mainMenuBtn'); await p.click('[data-mmode="walkthroughs"]'); await p.waitForTimeout(300); await p.click('.wt-row:has([data-wtstart="pwr_grid_day"])'); await p.waitForTimeout(300); await p.click('[data-wtstart="pwr_grid_day"]'); await p.waitForTimeout(1500);
  }
  var rate = function () { return p.evaluate(function () { return RD.__dev.service().timeAcceleration; }); }, note = function () { return p.evaluate(function () { return document.querySelector('#warpInfo').textContent; }); };
  async function until(f, ms) { var t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await p.waitForTimeout(100); } return false; }
  var dref = function () { return p.evaluate(function () { return RD.__dev.service().assembleSnapshot().instruments.tavg_tref_dev * 1.8; }); };
  var rods = function (a, dir) { return p.evaluate(function (q) { RD.__dev.service().handleCommand(q); }, dir ? { action: a, group_id: 'control', direction: dir, speed: 'normal' } : { action: a, group_id: 'control' }); };
  /* step 6: out of range on the cold side by an INSERT, back by a WITHDRAW. mode: auto, off (Auto warp off), hand (10x pressed by the player) */
  async function speed(breaks, mode) {
    await open(breaks, mode === 'off'); await start(); await p.evaluate(function (s) { var v = RD.__dev.service(); v.stop(); v.running = false; v.loadState(JSON.parse(s)); v.start(); }, S6); await p.waitForTimeout(800); var o = {};
    if (mode) await p.click('[data-speed="' + (mode === 'off' ? 60 : 10) + '"]');
    o.open = await until(async function () { return await rate() === (mode === 'hand' ? 10 : 60); }, 12000) ? await rate() : 'x' + await rate();
    await rods('rod_start', -1); await until(async function () { return await dref() < -5.6; }, 40000); await rods('rod_stop'); await p.waitForTimeout(700); o.out = [await rate(), /Slowed to/.test(await note())];
    await rods('rod_start', 1); await until(async function () { return await dref() > -2.6; }, 40000); await rods('rod_stop'); await until(async function () { return await rate() === 60 && !/Slowed to/.test(await note()); }, 7000); o.back = [await rate(), /Slowed to/.test(await note())]; return o;
  }
  var A = 'ui/app.js', M = 'ui/manual_procedures.js', noteRule = [A, 'else if (slowedByStep(warpNote.reason) && !cklSlowStands(s)) warpNote = null;', ''], r;
  var good = function (o) { return o.open === 60 && o.out[0] === 10 && o.out[1] && o.back[0] === 60 && !o.back[1]; };
  if (!only || only === 'speed') {
  r = await speed(); ck('SPEED: step 6 runs at 60x, 10x while the reading is out, 60x again after it, and the line about 10x is gone', good(r) && !p.errs.length, [r, p.errs]);
  r = await speed([[M, 'hold: 5400, wait_first: true,', 'hold: 5400,']]); ck('INJECTED the first row is not a wait -> SPEED goes red', !good(r), r);
  r = await speed([noteRule], 'off'); ck('INJECTED the line is not taken away -> it stands on', r.back[1] === true, r);
  r = await speed(null, 'hand'); ck('SPEED: 10x pressed by the player stays 10x, and the line is gone', r.back[0] === 10 && !r.back[1], r);

  r = await speed(null, 'off'); ck('SPEED: with Auto warp off the clock is the player\'s, and no line about 10x stays', r.back[1] === false, r);

  }
  /* SCANNER: SCRAM is pointed at before each one, so a text that stays is seen */
  async function scanner() {
    await p.click('.pp-read button'); await p.waitForTimeout(300);
    var L = await p.evaluate(function (says) { var o = []; [].forEach.call(document.querySelectorAll('.pwr-board-stage *'), function (e) { var t = [].filter.call(e.childNodes, function (n) { return n.nodeType === 3; }).map(function (n) { return n.textContent; }).join('').trim(), r = e.getBoundingClientRect(); if (!t || r.width < 4 || r.height < 4 || getComputedStyle(e).visibility === 'hidden') return;
      var rd = !!e.closest('[data-rd]'); if (!says[t] && !rd) return; o.push([r.left + r.width / 2, r.top + r.height / 2, t, says[t] || '']); }); return o; }, SAYS);
    var sc = await p.evaluate(function () { var e = [].filter.call(document.querySelectorAll('.pwr-board-stage *'), function (x) { return x.textContent.trim() === 'SCRAM' && x.getClientRects().length; }).pop().getBoundingClientRect(); return [e.left + e.width / 2, e.top + e.height / 2]; });
    var bad = [], seen = {}, title = function () { return p.evaluate(function () { return document.querySelector('#scannerPanel').innerText.replace(/\s+/g, ' ').replace(/^SCANNER ?/i, ''); }); };
    for (var q of L) { await p.mouse.move(sc[0], sc[1]); await p.waitForTimeout(15); await p.mouse.move(q[0], q[1]); await p.waitForTimeout(30); var t = await title(); if (q[3]) seen[q[2]] = 1; if (/^SCRAM/.test(t)) bad.push(q[2] + ': no text'); else if (q[3] && !q[3].split('|').some(function (w) { return t.indexOf(w) === 0; })) bad.push(q[2] + ': ' + t.slice(0, 30)); }
    return { n: L.length, bad: bad, miss: Object.keys(SAYS).filter(function (k) { return !seen[k]; }) };
  }
  if (!only || only === 'scanner') {
  await open(); await start(); r = await scanner(); ck('SCANNER: every caption and figure shows the text of its own item', r.n > 90 && !r.bad.length && !r.miss.length, r);
  await open([[A, 'id = RD.BoardSystems.sayAt(t, e.clientX, e.clientY);', 'id = null;']]); await start(); r = await scanner(); ck('INJECTED places on the hidden board tell which item it is -> SCANNER goes red', r.bad.length > 10, r);
  await open([['ui/board_systems.js', "ARC = { dref: 'bdTrefDev'", "ARC = { dref: 'imro6qsncb9'"], ['ui/board_systems.js', "'=tref': { title: 'TREF'", "'=trefx': { title: 'TREF'"], ['ui/diagram/board/pwr_board_inspect.js', "bdRhrCooldownRate: e('Heatup or cooldown rate'", "bdRhrCooldownRate: e('Cooldown rate'"]]); await start(); r = await scanner(); ck('INJECTED TREF has no text, and the rate its old title -> SCANNER goes red for both', r.bad.some(function (x) { return /^580/.test(x); }) && r.bad.some(function (x) { return /^Cooldown rate: Cooldown rate/.test(x); }), r);

  }
  /* HEATUP: a load cut warms the water, a load rise cools it */
  async function heat() {
    var o = [], lab = function () { return p.evaluate(function () { var e = [].filter.call(document.querySelectorAll('.pwr-board-stage .cc-lab'), function (x) { return /^(Heatup|Cooldown) rate$/.test(x.textContent) && x.getClientRects().length; })[0]; return e ? e.parentNode.textContent.replace(/\s+/g, ' ') : ''; }); };
    for (var mw of [50, 100]) { var t = '', want = mw === 50 ? /rate ?[1-9]/ : /rate ?[-\u2212][1-9]/;
      await p.evaluate(function (mw) { var s = RD.__dev.service(); s.stop(); s.running = true; s.attentionStops = false; s.handleCommand({ action: 'set_load_rate', mwe_per_min: 30 }); s.handleCommand({ action: 'set_load_target', mwe: mw }); }, mw);
      for (var i = 0; i < 60 && !want.test(t); i++) { await p.evaluate(function () { var s = RD.__dev.service(); s.timeAcceleration = 10; s.advanceCycles(10); }); await p.waitForTimeout(120); t = await lab(); } o.push(t); } return o;
  }
  var hot = function (o) { return /^Heatup rate ?[1-9]/.test(o[0]) && /^Cooldown rate ?[-\u2212][1-9]/.test(o[1]); };
  if (!only || only === 'heat') {
  await open(); await start(); await p.click('.pp-read button'); r = await heat(); ck('HEATUP: "Heatup rate" while the water warms, "Cooldown rate" while it cools', hot(r), r);
  await open([['ui/board_ctl.js', "hv > 0 ? 'Heatup rate' : 'Cooldown rate'", "'Cooldown rate'"]]); await start(); await p.click('.pp-read button'); r = await heat(); ck('INJECTED one word for both -> HEATUP goes red', !hot(r), r);

  }
  /* CHART: eight plant-hours, then step 7 */
  async function chart(breaks, size) {
    await open(breaks, false, size); await start(); var o = {}; await p.evaluate(function () { var s = RD.__dev.service(); s.stop(); s.running = true; s.attentionStops = false; s.timeAcceleration = 600; while (s.simTime < 28800) { s.timeAcceleration = 600; s.advanceCycles(1); } s.instructor.checklist.idx = 6; s.instructor.checklist.accsState = null; s.timeAcceleration = 1; s.advanceCycles(5); }); await p.waitForTimeout(1200);
    var span = function () { return p.evaluate(function () { return Math.round(RD.__dev.chartSpan() / 360) / 10; }); };
    o.step7 = await span(); var ends = function () { return p.evaluate(function () { return ['.lc-panel .chart-xaxis', '#chartXAxis'].map(function (q) { return [].map.call(document.querySelectorAll(q + ' span'), function (e) { return e.textContent; }).join(); }); }); }; o.axes = await ends(); o.names = await p.evaluate(function () { return [].map.call(document.querySelectorAll('.lane-name'), function (e) { return e.textContent.replace(/\u2011/g, '-'); }); });
    await p.evaluate(function () { document.querySelector('#graphWindow [data-win="1800"]').click(); }); await p.waitForTimeout(400); o.picked = await span(); o.axes2 = await ends(); await p.evaluate(function () { RD.__dev.cmd({ action: 'stop_checklist' }); RD.__dev.service().advanceCycles(2); }); await p.waitForTimeout(600); o.after = await span(); return o;
  }
  var whole = function (o) { return o.step7 >= 7.9 && o.step7 <= 8.3 && o.picked === 0.5 && o.after < 0.5; };
  if (!only || only === 'chart') {
  r = await chart(); ck('CHART: step 7 shows the whole run, and a span picked after that wins', whole(r), r); ck('CHART: the names are those of the gauges', r.names.indexOf('Coolant temp') >= 0 && !/Tavg|Tref/.test(r.names.join()), r.names);
  r = await chart([[M, "pair: ['xenon', 'tavg'], window: 'all',", "pair: ['xenon', 'tavg'],"], [A, "!oldBoard() && !engSimp() && BOARD_NAME[s.id] ||", '']]); ck('INJECTED no span in step 7 -> 6 hours', !whole(r), r); ck('INJECTED the names of the old board -> Tavg', /Tavg/.test(r.names.join()), r.names);
  }
  if (!only || only === 'chart') {
  var WIDE = { width: 2560, height: 1200 }, one = function (o) { return o.axes[0].length > 8 && o.axes[0] === o.axes[1] && o.axes2[0] === o.axes2[1] && o.axes2[0] !== o.axes[0] && whole(o); };
  r = await chart(null, WIDE); ck('CHART: at 2560x1200 the charts left of the diagram and the strip chart begin at the same time in step 7, and after a span the player picks', one(r), [r.axes, r.axes2]);
  r = await chart([[A, 'cklChart = { whole: was[6].whole };', 'cklChart = {};']], WIDE); ck('INJECTED the left charts do not know the whole day -> two beginnings', !one(r) && r.axes[0] !== r.axes[1], r.axes);
  /* More information of step 6: two paragraphs */
  var paras = async function (breaks) { await open(breaks); await start(); await p.evaluate(function (s) { var v = RD.__dev.service(); v.stop(); v.running = false; v.loadState(JSON.parse(s)); v.start(); }, S6); await p.waitForTimeout(900); await p.evaluate(function () { var t = document.querySelector('#cklLog .ckl-why-tog, .ckl-why-tog'); if (t && t.getAttribute('aria-expanded') !== 'true') t.click(); }); await p.waitForTimeout(500);
    return p.evaluate(function () { return [].map.call(document.querySelectorAll('.ckl-more-box .ckl-why-body p'), function (e) { var q = e.getBoundingClientRect(); return [Math.round(q.top), Math.round(q.bottom), e.textContent.slice(0, 24)]; }); }); }, two = function (q) { return q.length === 2 && q[1][0] - q[0][1] >= 5; };
  r = await paras(); ck('MORE: the text of step 6 stands in two paragraphs', two(r), r);
  r = await paras([[A, "split('\\n\\n')", "split('#')"]]); ck('INJECTED one paragraph -> MORE goes red', !two(r), r);
  }
  await b.close(); console.log('\n' + pass + '/' + (pass + fail) + ' passed'); process.exit(fail ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(1); });
