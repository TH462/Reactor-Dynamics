/* verify_grid_day_ui.js -- what the newcomer of 2026-12-28 met on the new desktop board in A Day on the Grid (#529), in a real page:
 *   SPEED: step 6, the reading leaves its range and is brought back: the speed the step asks for comes back and "Slowed to 10x... Do the line marked Now." goes; with Auto warp off, and after a speed the player pressed, that speed is left alone.
 *   SCANNER: every caption and figure of the diagram, the round gauges and the control panel (all four tabs) shows the text of its own item (the table SAYS), none keeps the text shown before.
 *   CHART: step 7 shows the whole run; a span the player picks after that wins; the span of before comes back when the walkthrough ends. The names on the chart are the names on the gauges.
 *   LOAD: a save loaded by the player's own Load button keeps the walkthrough's lines on the chart and the speed he pressed; a watch takes the clock down with its reason in words. WORDS: the text names the chart's lines as the chart does, the head says the name once. (1.12.2's, on this board; its "Load typed too early in step 1" has no place here: step 1 IS Load 50.)
 *   HEATUP: the word before the rate follows the direction.   Each is run again on a broken copy of its source and must go red.   Run: node test/verify_grid_day_ui.js [speed | scanner | heat | chart | load | words: one part only] */
'use strict';
var path = require('path'), fs = require('fs'), ROOT = path.join(__dirname, '..'), pass = 0, fail = 0;
function ck(n, ok, d) { ok ? pass++ : fail++; console.log((ok ? 'PASS' : 'FAIL') + '  ' + n + (d != null ? '   (' + JSON.stringify(d).slice(0, 700) + ')' : '')); }
/* a save at the start of a step, made in Node on the full stack */
function saveAt(step) {
  var Q = require('./run_ckl_phone_line.js'), v = Q.boot('hot_full_power'), i; v.running = true; v.attentionStops = false; for (i = 0; i < 2; i++) v.tick();
  v.handleCommand({ action: 'start_checklist', procedure_id: 'pwr_grid_day' }); for (i = 0; i < 3; i++) v.tick(); v.instructor.checklist.idx = step; v.instructor.checklist.accsState = null; for (i = 0; i < 2; i++) v.tick(); return JSON.stringify(v.saveState());
}
/* caption on the board > how the title of its scanner text begins */
/* Source stands only while its range is in use (535deb6c), not at full power */
var SAYS = { 'Reactor power': 'Reactor power', 'Coolant temp': 'Coolant temp|Steam dump' /* also what the dump holds */, 'Pressurizer level': 'Pressurizer level', 'Primary pressure': 'Primary pressure', 'Subcooling': 'Subcooling', 'Steam gen. level': 'Steam gen. level', 'Boric acid': 'Boric Acid Tank', 'Volume control tank': 'Volume Control Tank',
  'Hot leg': 'Hot leg', 'Cold leg': 'Cold leg', 'Coolant flow': 'Coolant flow', 'Water': 'Pressurizer Temperature', 'Heaters': 'Heaters', 'Relief tank': 'Relief tank', 'Safety valves': 'Safety valves', 'Relief valve': 'Relief valve', 'Relief pipe': 'Relief pipe', 'Steam flow': 'Steam flow', 'To air': 'Steam to air',
  'Steam dump': 'Steam dump', 'Feed flow': 'Feed flow', 'Polisher': 'Polisher', 'Auxiliary feed': 'Auxiliary feed', 'Auxiliary pump': 'Auxiliary feed', 'Control valve': 'Control valve', 'Speed': 'Turbine Speed', 'Vacuum': 'Condenser Vacuum', 'Charging': 'Charging Flow', 'Seal water': 'Seal water', 'Letdown': 'Letdown Flow',
  'Injection': 'Injection', 'Water left': 'Accumulator', 'Containment pressure': 'Containment Pressure', 'Hydrogen': 'Hydrogen', 'Rods to limit': 'Rods to limit', 'Boron': 'Boron in the coolant', 'Output': 'Output', '\u0394REF': '\u0394REF', 'Startup rate': 'Startup rate', '\u0394T': 'Core temperature rise', 'Interm.': 'Intermediate range', 'Control': 'Control rods',
  'Shutdown': 'Shutdown rods', 'To trip': 'Margin to trip', 'Air': 'Containment air', 'Fans': 'Containment fans', 'Cooldown': 'Cooldown Pump', 'Cooldown rate': 'Heatup or cooldown rate', 'Cooler': 'Cooldown Cooler',
  'CONTROL': 'Control rods', 'LOAD': 'Load', 'BORON': 'Boron', 'RATE': 'Load rate', 'OUTSIDE WATER': 'Cooling water', 'SPRAY': 'Spray by hand', 'HEATER': 'Power by hand (heaters)', 'LETDOWN': 'Letdown status',
  'PORV': 'Relief valve', 'BLOCK VALVE': 'Block valve', 'AUX VALVE': 'Auxiliary feed valve', 'MSIV': 'Main steam valve', 'ACCUMULATORS': 'Accumulator' };   // each of the five valves is named on the panel, with its state under the name; the drawing writes neither since 408a737b
(async function () {
  var pw = require('playwright'), b = await pw.chromium.launch({ headless: true, args: ['--mute-audio'] }), p, S6 = saveAt(5), only = process.argv[2] || '';
  /* GitHub's machines run the plant at 9x where 60x is asked (run 52674669011): the same waits, longer there. They end as soon as what they wait for is seen. RD_SLOW=8 gives this machine that speed */
  var SLOW = process.env.CI || process.env.RD_SLOW ? 6 : 1;
  async function open(breaks, off, size) {
    if (p) await p.context().close(); var c = await b.newContext({ viewport: size || { width: 1600, height: 1000 } }); p = await c.newPage(); if (+process.env.RD_SLOW) await (await c.newCDPSession(p)).send('Emulation.setCPUThrottlingRate', { rate: +process.env.RD_SLOW }); p.errs = []; if (off) await p.addInitScript(function () { localStorage.setItem('rd_ckl_auto_warp', '0'); }); p.on('pageerror', function (e) { p.errs.push(e.message); });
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
    await rods('rod_start', -1); await until(async function () { return await dref() < -5.6; }, 40000 * SLOW); await rods('rod_stop'); await until(async function () { return await rate() === 10; }, 700 * SLOW); await until(async function () { return /Slowed to/.test(await note()); }, mode === 'hand' ? 700 : 5000 * SLOW); o.out = [await rate(), /Slowed to/.test(await note())];
    await rods('rod_start', 1); await until(async function () { return await dref() > -2.6; }, 40000 * SLOW); await rods('rod_stop'); await until(async function () { return await rate() === 60 && !/Slowed to/.test(await note()); }, 7000 * SLOW); o.back = [await rate(), /Slowed to/.test(await note())]; return o;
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
    var sum = { n: 0, bad: [], seen: {} }; for (var tb of ['reactor', 'coolant', 'steam', 'emergency']) { await p.evaluate(function (k) { RD.BoardCards.show(k); }, tb); await p.waitForTimeout(150); await one(sum, tb !== 'reactor'); }   // the diagram once, the panel on each of its four tabs
    return { n: sum.n, bad: sum.bad, miss: Object.keys(SAYS).filter(function (k) { return !sum.seen[k]; }) };
  }
  async function one(sum, slot) {
    var L = await p.evaluate(function (q) { var o = [], says = q[0]; [].forEach.call(document.querySelectorAll(q[1] ? '.cc-slot *' : '.pwr-board-stage *'), function (e) { var t = [].filter.call(e.childNodes, function (n) { return n.nodeType === 3; }).map(function (n) { return n.textContent; }).join('').trim(), r = e.getBoundingClientRect(); if (!t || r.width < 4 || r.height < 4 || getComputedStyle(e).visibility === 'hidden') return;
      var rd = !!e.closest('[data-rd]'); if (!says[t] && !rd) return; o.push([r.left + r.width / 2, r.top + r.height / 2, t, says[t] || '']); }); return o; }, [SAYS, slot]);
    var sc = await p.evaluate(function () { var e = [].filter.call(document.querySelectorAll('.pwr-board-stage *'), function (x) { return x.textContent.trim() === 'SCRAM' && x.getClientRects().length; }).pop().getBoundingClientRect(); return [e.left + e.width / 2, e.top + e.height / 2]; });
    var bad = sum.bad, seen = sum.seen, title = function () { return p.evaluate(function () { return document.querySelector('#scannerPanel').innerText.replace(/\s+/g, ' ').replace(/^SCANNER ?/i, ''); }); };
    for (var q of L) { await p.mouse.move(sc[0], sc[1]); await p.waitForTimeout(15); await p.mouse.move(q[0], q[1]); await p.waitForTimeout(30); var t = await title(); if (q[3]) seen[q[2]] = 1; if (/^SCRAM/.test(t)) bad.push(q[2] + ': no text'); else if (q[3] && !q[3].split('|').some(function (w) { return t.indexOf(w) === 0; })) bad.push(q[2] + ': ' + t.slice(0, 30)); }
    sum.n += L.length;
  }
  if (!only || only === 'scanner') {
  await open(); await start(); r = await scanner(); ck('SCANNER: every caption and figure shows the text of its own item', r.n > 90 && !r.bad.length && !r.miss.length, r);
  await open([[A, 'id = RD.BoardSystems.sayAt(t, e.clientX, e.clientY);', 'id = null;']]); await start(); r = await scanner(); ck('INJECTED places on the hidden board tell which item it is -> SCANNER goes red', r.bad.length > 10, r);
  await open([['ui/board_systems.js', 'i.replace(/^=(?:v:)?/', 'i.replace(/^=/']]); await start(); r = await scanner(); ck('INJECTED a valve and its state have no text on the panel -> SCANNER goes red', ['PORV', 'BLOCK VALVE', 'AUX VALVE', 'MSIV', 'ACCUMULATORS', 'ARMED'].every(function (n) { return r.bad.indexOf(n + ': no text') >= 0; }), r);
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
  var load = function (s) { return p.evaluate(function (s) { var v = RD.__dev.service(); v.stop(); v.running = false; v.loadState(JSON.parse(s)); v.start(); }, s); };
  /* the player's own Settings, Load */
  var file = async function (txt) { await p.setInputFiles('#loadFile', { name: 'a.json', mimeType: 'application/json', buffer: Buffer.from(txt) }); await p.waitForTimeout(1200); if (!await p.evaluate(function () { return RD.__dev.service().running; })) await p.click('#playBtn'); await p.waitForTimeout(800); };
  var lines = function () { return p.evaluate(function () { return [].map.call(document.querySelectorAll('.lane-name'), function (e) { return e.textContent; }).join(); }); }, S3 = saveAt(2);
  async function again(breaks) { await open(breaks); await start(); await file(S3); var o = [await lines()]; await file(S3); o.push(await lines()); return o; }
  async function reason(breaks) { await open(breaks); await start(); await load(S3); await p.waitForTimeout(600); var o = {}; await p.click('[data-speed="10"]'); await p.evaluate(function () { window.TABS = {}; setInterval(function () { var t = document.querySelector('#warpTab'); if (t && !t.hidden) TABS[document.querySelector('#warpTabText').textContent] = 1; }, 50); RD.__dev.cmd({ action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 650 }); });
    await until(async function () { return await rate() === 1; }, 9000); await p.waitForTimeout(500); o.toast = await p.evaluate(function () { return document.querySelector('#appToast').textContent; }); o.tab = await p.evaluate(function () { return Object.keys(TABS).filter(function (x) { return /^Back to/.test(x); })[0] || ''; }); return o; }
  /* step 6 asks for 60x. The player's speed, the reading out (10x), a save and its load, the reading back */
  async function hand(breaks, x) { await open(breaks); await start(); await load(S6); await p.waitForTimeout(600); var o = {}; await p.click('[data-speed="' + x + '"]'); await p.waitForTimeout(500); o.set = await rate();
    await rods('rod_start', -1); await until(async function () { return await dref() < -5.6; }, 40000 * SLOW); await rods('rod_stop'); await until(async function () { return await rate() === 10; }, 8000 * SLOW); o.out = await rate(); await file(await p.evaluate(function () { return JSON.stringify(RD.__dev.service().saveState()); }));
    await rods('rod_start', 1); await until(async function () { return await dref() > -2.6; }, 40000 * SLOW); await rods('rod_stop'); await until(async function () { return await rate() === x; }, 6000 * SLOW); await p.waitForTimeout(300); o.back = await rate(); o.offer = await p.evaluate(function () { var g = document.querySelector('[data-ckl-warp]'); return g && g.getClientRects().length ? g.textContent : ''; }); o.badge = await p.evaluate(function () { return document.querySelector('#ffRate').textContent; }); return o; }
  if (!only || only === 'load') {
  var keeps = function (o) { return /^Xenon,Coolant temp/.test(o[0]) && o[1] === o[0]; }, told = function (o) { return /^Dropped to real time: BORON is higher than before, not lower\.$/.test(o.toast) && /^Back to 1×\. BORON is higher than before, not lower\. \d+ s of plant time passed\.$/.test(o.tab); }, kept = function (o) { return o.set === 60 && o.out === 10 && o.back === 60 && !o.offer; };
  r = await again(); ck('LOAD: a save loaded while the walkthrough runs keeps its lines on the chart', keeps(r) && !p.errs.length, r);
  r = await again([[A, 'cklChart.key = null;   // a walkthrough', '// a walkthrough']]); ck('INJECTED the lines are not put on again -> LOAD goes red', !keeps(r), r);
  r = await reason(); ck('LOAD: the boron the wrong way: the toast and the tab say why the clock came down', told(r), r);
  r = await reason([[A, '(?:—|:) $/.test(base)', '— $/.test(base)']]); ck('INJECTED the reason is left out -> goes red', !told(r), r);
  r = await hand(null, 60); ck('LOAD: 60x pressed by the player is back after the rods and a load, and no other speed is offered', kept(r), r);
  r = await hand([[A, 'cklAuto.look = pc.look || 0;', '']], 60); ck('INJECTED the save does not say which speed to go back to -> goes red', !kept(r), r);
  }
  /* the card as drawn */
  async function words(breaks) { await open(breaks); await start(); var o = {}; await load(saveAt(1)); await p.waitForTimeout(1200); o.head = await p.evaluate(function () { return document.querySelector('.ckl-head b').textContent; });
    var said = async function () { var t = await p.evaluate(function () { return document.querySelector('#cklLog').innerText.replace(/\s+/g, ' '); }); return (/On the chart, Xenon[^.]*\./.exec(t) || [''])[0]; }; o.lines = await lines(); o.night = await said(); await load(S6); await p.waitForTimeout(1200); o.day = await said(); return o; }
  if (!only || only === 'words') {
  var named = function (o) { return /Xenon rises and Coolant temp /.test(o.night) && /Xenon falls and Coolant temp /.test(o.day) && /^Xenon,Coolant temp/.test(o.lines); }, once = function (o) { return o.head === 'A Day on the Grid \u2014 Mode 1, At Power'; };
  r = await words(); ck('WORDS: the text names the lines of the chart as the chart does', named(r) && !p.errs.length, [r, p.errs]); ck('WORDS: the card\'s head says the name once', once(r), r.head);
  r = await words([[M, 'On the chart, Xenon rises and Coolant temp', 'On the chart, Xenon rises and Tavg'], [A, 'legHead(ui.engineKey, pr))', "legName(ui.engineKey, pr) + ' \u2014 ' + pr.title)"]]); ck('INJECTED the old name -> WORDS goes red', !named(r), r.night); ck('INJECTED the name before the title again -> goes red', !once(r), r.head);
  }
  await b.close(); console.log('\n' + pass + '/' + (pass + fail) + ' passed'); process.exit(fail ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(1); });
