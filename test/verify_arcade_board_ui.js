/* verify_arcade_board_ui.js — the ARCADE PWR board (ui/arcade.html, ui/diagram/board/pwr_arcade_board.js; 2026-12-17),
 * driven in a real browser the way a player drives it. Design: inbox/arcade_design/design.md rev 3 (owner-adopted
 * 2026-12-17). Plant: engines/pwr_arcade (Blueprint/pwr_arcade_engine_spec.md §9).
 *
 *   1. the gate: on the public channel the page builds NOTHING (no service, no board) and the landing row is hidden;
 *      on preview the row links ui/arcade.html and the board loads, every gauge on an instrument;
 *   2. every control moves the plant, through the player's own path (a pointer on a slider track, a button click):
 *      rods, turbine load, feedwater AUTO/MANUAL + slider, coolant pumps OFF/ON, heaters, spray, trip and reset;
 *   3. REACTOR TRIP goes red while would_trip lists anything and green again once back inside (owner, 2026-12-17);
 *   4. the xenon card leads with rod steps (owner ruling 2026-12-17);
 *   5. core damage brings the end-state banner, TRY AGAIN clears it;
 *   6. phone, 390 x 844: no horizontal overflow, every control target >= 40 px on every tab;
 *   7. no console errors or page errors anywhere above;
 *   8. paint lock (StdPipe 'paint' mode) + CPU x8: no text node or element is re-created per paint (the owner's
 *      strobing reports), and the trip flash runs on the compositor (never stepped, on the one flasher).
 *
 * Plant numbers are MEASURED here and printed with each check (HR12). The service is stopped and stepped with
 * advanceCycles for every plant check, so the numbers do not depend on the machine's speed; section 8 runs live.
 *
 * INJECTIONS: INJECT=<name> runs the page from a shadow tree with one file patched (as verify_simple_board_ui.js).
 * Every check has at least one; `node test/verify_arcade_board_ui.js --injections` lists them with the check each
 * must redden. SHOTS=<dir> writes desktop and phone screenshots.
 * Run: node test/verify_arcade_board_ui.js
 */
'use strict';
var path = require('path'), fs = require('fs'), os = require('os');
var ROOT = path.join(__dirname, '..'), INJ = process.env.INJECT || '', SHOTS = process.env.SHOTS || '';
var pass = 0, fail = 0, results = {};
function ck(id, name, ok, note) { results[id] = !!ok; ok ? pass++ : fail++; console.log((ok ? 'PASS  ' : 'FAIL  ') + id + '. ' + name + (note != null ? '   (' + note + ')' : '')); }

var B = 'ui/diagram/board/pwr_arcade_board.js', H = 'ui/arcade.html', C = 'ui/diagram/board/pwr_arcade_board.css';
/* name: [file, anchor, replacement, the check ids it must redden] */
var PATCH = {
  hot_leg_never_empties: [B, "v: hot ? loopSteam(s) : 0", "v: 0", ['9a']],
  bowl_and_tubes_never_settle: [B, "strat: loopStill(i), feedC", "strat: 0, feedC", ['9c']],
  hot_leg_not_eased: [B, "first || t < steamSeen.t)", "true)", ['9a']],
  gate_open:        [H, "if (!RD.Flags.on('pwr_arcade') || !RD.pwr_arcade || !RD.pwr_arcade.available()) {", "if (false) {", ['1a']],
  row_ungated:      ['index.html', '<div class="row" data-flag="pwr_arcade">', '<div class="row">', ['1a']],
  row_wrong_link:   ['index.html', '<a href="ui/arcade.html">Open the Arcade PWR</a>', '<a href="test_pwr_arcade.html">Open the Arcade PWR</a>', ['1b']],
  gauge_truth:      [B, "read: function (i) { return i.power_pct; } },", "read: function (i) { return last.true_state.power_pct + 7; } },", ['1c']],
  feed_ring_grey:   [B, 'strat: loopStill(i), feedC: FEED_C };', 'strat: loopStill(i) };', ['1d']],
  slider_no_send:   [B, 'function commit(v) { held = { v: v, t: Date.now() }; draw(v); sp.send(v); }', 'function commit(v) { held = { v: v, t: Date.now() }; draw(v); }', ['2a', '2b', '2e', '2f']],
  feed_man_dead:    [B, "else cmd({ action: 'set_feedwater_flow', pct: Math.round((last && IN(last).feed_flow_pct) || 100) });", 'else {}', ['2c']],
  feed_auto_dead:   [B, "if (b.getAttribute('data-feed') === 'auto') cmd({ action: 'set_feed_coupled', coupled: true });", "if (b.getAttribute('data-feed') === 'auto') {}", ['2c']],
  rcp_dead:         [B, "b.addEventListener('click', function () { cmd({ action: 'set_rcp', running: b.getAttribute('data-rcp') === 'on' }); });", "b.addEventListener('click', function () {});", ['2d']],
  held_key_repeats: [B, "$('tripBtn').addEventListener('keydown', function (e) { if (e.repeat", "$('tripBtn').addEventListener('keydown', function (e) { if (0", ['2i']],
  no_reset:         [B, "cmd({ action: tripped ? 'reset_rps' : 'scram' });", "cmd({ action: 'scram' });", ['2g']],
  no_flash:         [B, 'var i = IN(s), tripped = i.rps_scrammed === true, lit = wt.length > 0 && !tripped, b = $(\'tripBtn\');', 'var i = IN(s), tripped = i.rps_scrammed === true, lit = false, b = $(\'tripBtn\');', ['3a', '8c']],
  flash_sticks:     [B, "setCls(b, 'bd-scram ' + (tripped ? 'fired' : lit ? 'limit' : 'idle'));", "setCls(b, 'bd-scram ' + (tripped ? 'fired' : (lit || / limit/.test(b.className)) ? 'limit' : 'idle'));", ['3b']],
  xenon_pcm_lead:   [B, "var lead = n < 1 ? 'no pull on power right now' : (st < 0 ? 'holding back ' : 'giving back ') + n + ' rod step' + (n === 1 ? '' : 's') + (x.rod_steps_clamped ? ' or more' : '');",
                        "var lead = Math.round(x.xenon_change_pcm) + ' pcm';", ['4a']],
  banner_never:     [B, "var cs = IN(s).core_state, end = cs === 'damaged' || cs === 'melted', ban = $('endban');", "var cs = IN(s).core_state, end = false, ban = $('endban');", ['5a']],
  banner_try_dead:  [B, "$('endbanTry').addEventListener('click', tryAgain);", '', ['5b', '5c']],
  no_marks:         [B, "if (isSteady(s) && t - markT >= MARK_EVERY_S) {", "if (false) {", ['5c', '5d']],
  steady_no_band:   [B, "if (!(v >= d.normLo && v <= d.normHi)) ok = false;", '', ['5e']],
  steady_no_rate:   [B, "    return ph - pl < STEADY_DP_PSI && th - tl < STEADY_DT_F;", '    return true;', ['5f']],
  pzr_chip_small:   [C, '@media (max-width: 700px) { .card .bd-btn.pzr-auto { height: 40px; min-width: 60px; } }', '', ['6c']],
  rewind_toast_fixed: [B, "scan('Rewound ' + Math.max(1, Math.round(t0 - svc.simTime)) + ' seconds along the chart.');", "scan('Rewound 20 seconds along the chart.');", ['7b']],
  relief_tap_dead:  [B, "scan($('reliefLamp').getAttribute('title'));", '', ['7b']],
  steady_ignores_trip: [B, "    if ((i.would_trip || []).length) return false;\n", '', ['5d']],
  pzr_auto_dead:    [B, "$('pzrAuto').addEventListener('click', function () { cmd({ action: 'set_heater', auto: true }); cmd({ action: 'set_spray', auto: true }); });", '', ['2h']],
  pzr_starts_manual:[B, "restart: function () { svc.selectPlant('pwr_arcade', 'hot_full_power', null);", "restart: function () { svc.selectPlant('pwr_arcade', 'hot_full_power', null); svc.handleCommand({ action: 'set_heater', power_pct: 10.4 }); svc.handleCommand({ action: 'set_spray', pct: 0 });", ['2i']],
  no_trip_hold:     [B, "var keep = t - wtSeen[id] < (D[id] || 2);", "var keep = false;", ['3c']],
  phone_overflow:   [C, '.app { height: 100%;', '.app { min-width: 430px; height: 100%;', ['6a']],
  phone_small:      [C, '  .top .bd-btn { height: 40px; min-width: 40px; padding: 0 8px; font-size: 11px; }', '  .top .bd-btn { height: 30px; min-width: 30px; padding: 0 8px; font-size: 11px; }', ['6b']],
  console_error:    [B, '    drawChart(false);\n  }', "    drawChart(false);\n    if (!window.__injErr) { window.__injErr = 1; console.error('injected'); }\n  }", ['7a']],
  recreate_text:    [B, '    if (!el) return; var f = el.firstChild;', "    if (el) { el.innerHTML = '<span>' + t + '</span>'; return; } var f = null;", ['8a']],
  flash_stepped:    ['ui/diagram/board/std_pipe.js', ", '.bd-scram.limit::after'];", '];', ['8b']]
};
if (process.argv.indexOf('--injections') >= 0) { Object.keys(PATCH).forEach(function (k) { console.log(k + ' -> ' + PATCH[k][3].join(',')); }); process.exit(0); }

function shadowRoot() {
  if (!INJ) return ROOT;
  var pt = PATCH[INJ]; if (!pt) throw new Error('unknown INJECT ' + INJ);
  var src = fs.readFileSync(path.join(ROOT, pt[0]), 'utf8');
  if (src.split(pt[1]).length !== 2) throw new Error('INJECT ' + INJ + ' anchor not found exactly once: the source moved');
  src = src.replace(pt[1], pt[2]);
  var dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rd_arc_'));
  var parts = pt[0].split('/'), from = ROOT, to = dir;
  for (var i = 0; i < parts.length; i++) {
    fs.readdirSync(from).forEach(function (n) { if (n !== parts[i]) fs.symlinkSync(path.join(from, n), path.join(to, n)); });
    from = path.join(from, parts[i]); to = path.join(to, parts[i]);
    if (i < parts.length - 1) fs.mkdirSync(to);
  }
  fs.writeFileSync(to, src);
  return dir;
}

/* in-page helpers, installed after load */
function helpers() {
  window.__T = {
    svc: function () { return RD.__dev.service(); },
    I: function () { return RD.__dev.service().assembleSnapshot().instruments; },
    CS: function () { return RD.__dev.service().assembleSnapshot().control_state; },
    fresh: function () { var s = RD.__dev.service(); s.stop(); RD.PwrArcadeBoard.restart(); s.timeAcceleration = 1; },
    adv: function (sec) { var s = RD.__dev.service(), t1 = s.simTime + sec; s.timeAcceleration = 10; while (s.simTime < t1 - 1e-9) s.advanceCycles(1); s.timeAcceleration = 1; RD.PwrArcadeBoard.paintNow(); },
    advUntil: function (fnSrc, maxSec) { var f = new Function('I', 'return ' + fnSrc), s = RD.__dev.service(), t0 = s.simTime; s.timeAcceleration = 10;
      while (s.simTime - t0 < maxSec && !f(s.assembleSnapshot().instruments)) s.advanceCycles(1); s.timeAcceleration = 1; RD.PwrArcadeBoard.paintNow(); return s.simTime - t0; }
  };
}

(async function () {
  var R = shadowRoot();
  var br = await require('playwright').chromium.launch({ headless: true });
  var errs = [];
  var url = function (q) { return 'file://' + path.join(R, H).replace(/\\/g, '/') + q; };
  var idx = 'file://' + path.join(R, 'index.html').replace(/\\/g, '/');
  function watch(p) {
    p.on('pageerror', function (e) { errs.push('pageerror: ' + e.message); });
    p.on('console', function (m) { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  }

  /* ---- 1. the gate ---- */
  var ctx = await br.newContext({ viewport: { width: 1440, height: 900 } });
  var lp = await ctx.newPage(); watch(lp);
  await lp.goto(idx + '?channel=public');
  var rowPub = await lp.evaluate(function () { var r = document.querySelector('h3'); r = Array.prototype.filter.call(document.querySelectorAll('.row'), function (x) { return /Arcade PWR/.test(x.textContent); })[0]; return r ? !r.hidden && r.offsetParent !== null : null; });
  await lp.goto(url('?channel=public&dev=1'));
  await lp.waitForTimeout(800);
  var pub = await lp.evaluate(function () { return { soon: !document.getElementById('soon').hidden && document.getElementById('soonText').textContent.length > 10,
    app: !document.getElementById('app').hidden, stage: !!document.querySelector('.pwr-board-stage'), snap: !!(RD.PwrArcadeBoard && RD.PwrArcadeBoard.lastSnapshot()), dev: !!RD.__dev }; });
  ck('1a', 'public channel: the landing row is hidden and the page builds nothing (no board, no plant, the soon text shown)',
     rowPub === false && pub.soon && !pub.app && !pub.stage && !pub.snap && !pub.dev, 'row visible ' + rowPub + ', ' + JSON.stringify(pub));
  await lp.goto(idx + '?channel=preview');
  var link = await lp.evaluate(function () { var r = document.querySelector('[data-flag="pwr_arcade"]'); var a = r && r.querySelector('a'); return r && !r.hidden && r.offsetParent !== null && a ? a.getAttribute('href') : null; });
  await lp.close();
  var p = await ctx.newPage(); watch(p);
  await p.goto(url('?channel=preview&dev=1&nohowto=1'));
  await p.waitForSelector('.pwr-board-stage'); await p.waitForTimeout(1500);
  await p.evaluate(helpers);
  var pre = await p.evaluate(function () { var s = RD.PwrArcadeBoard.lastSnapshot();
    return { tiles: document.querySelectorAll('#gauges .g-tile').length, plant: s && s.metadata.plant_id, t: s && s.metadata.sim_time, comps: document.querySelectorAll('#boardHost [data-comp], #boardHost .pwr-board-stage > *').length }; });
  ck('1b', 'preview: the landing row links ui/arcade.html; the board loads with six gauges on plant pwr_arcade and the clock running',
     link === 'ui/arcade.html' && pre.tiles === 6 && pre.plant === 'pwr_arcade' && pre.t > 0.5 && pre.comps > 5, 'link ' + link + ', ' + JSON.stringify(pre));
  var fr = await p.evaluate(function () {
    var ring = document.querySelector('[data-item="steamGenerator"] [data-role="sg-feed-ring"]').getAttribute('fill'), q = document.querySelector('[data-item="steamGenerator"] [data-port="fw-in"]').getBoundingClientRect();
    var at = [].filter.call(document.querySelectorAll('.pwr-board-stage > svg polyline'), function (e) { var r = e.getBoundingClientRect(); return !e.hasAttribute('data-dash-cyc') && q.x > r.left - 14 && q.x < r.right + 14 && q.y > r.top - 6 && q.y < r.bottom + 6; }).map(function (e) { return e.getAttribute('stroke'); });
    return { ring: ring, pipe: at, plate: !!document.querySelector('[data-role="sg-plate"]') }; });
  ck('1d', 'the steam generator\'s feed ring is the colour of the feed pipe that joins it, and no empty reading plate stands in the dome',
     fr.pipe.indexOf(fr.ring) >= 0 && !fr.plate, JSON.stringify(fr));
  /* HR1: the power gauge shows the INSTRUMENT. Bias the instrument by +5 % in the engine's own instrument path and
   * the tile must follow; truth stays at 100 %. */
  var hr1 = await p.evaluate(function () { __T.fresh(); __T.adv(2); var s = __T.svc(), E = s.engine.E;
    s.engine._sync = (function (orig) { return function () { orig.call(this); this.instruments.reading.power_pct += 5; }; })(s.engine._sync);
    s.engine._sync(); RD.PwrArcadeBoard.paintNow();
    var txt = document.querySelector('#gauges .g-tile[data-k="power"]').textContent;
    var m = /(\d+\.\d)/.exec(txt); delete s.engine._sync; s.engine._sync(); RD.PwrArcadeBoard.paintNow();
    return { tile: m ? +m[1] : null, inst: s.assembleSnapshot().instruments.power_pct, truth: s.assembleSnapshot().true_state.power_pct }; });
  ck('1c', 'HR1: the power gauge draws the instrument, not the true state (instrument biased +5 %, the tile follows it)',
     hr1.tile != null && Math.abs(hr1.tile - (hr1.truth + 5)) < 0.15, 'tile ' + hr1.tile + ' with the instrument at truth ' + (hr1.truth != null ? hr1.truth.toFixed(2) : '?') + ' + 5');

  /* ---- 2. every control moves the plant (player path: pointer on the track, button clicks) ---- */
  async function slide(id, frac) {
    var bb = await p.locator('#' + id + ' .sl-track').boundingBox();
    var fx = Math.max(0.0005, Math.min(0.9995, frac));   // the track's own edge pixel is outside it
    await p.mouse.move(bb.x + bb.width * fx, bb.y + bb.height / 2); await p.mouse.down(); await p.mouse.up();
  }
  async function fresh() { await p.evaluate(function () { __T.fresh(); __T.adv(1); }); }
  await fresh();
  var r0 = await p.evaluate(function () { return __T.I(); });
  await slide('slRods', 400 / 627);
  var rods = await p.evaluate(function () { var a = __T.CS().rod_groups[0].target_steps; __T.adv(3); var i = __T.I(); return { tgt: a, steps: i.rod_steps, power: i.power_pct }; });
  ck('2a', 'CONTROL RODS slider to ~400 steps: the bank drives out and power rises', rods.tgt > 380 && rods.tgt < 420 && rods.steps > 330 && rods.power > r0.power_pct + 3,
     'target ' + rods.tgt + ', at 3 s ' + rods.steps.toFixed(0) + ' steps, power ' + r0.power_pct.toFixed(1) + ' -> ' + rods.power.toFixed(1) + ' %');
  await fresh();
  await slide('slLoad', 0.5);
  var ld = await p.evaluate(function () { var a = __T.CS().load_target_mwe, i0 = __T.I(), c0 = __T.CS(); __T.adv(20); var i = __T.I(); var pk = 0, rel = false, s = __T.svc(), t1 = s.simTime + 100;
    s.timeAcceleration = 10; while (s.simTime < t1) { s.advanceCycles(1); var k = s.assembleSnapshot().instruments; pk = Math.max(pk, k.pressure_mpa); rel = rel || k.relief_open; }
    return { tgt: a, mwe: i.mwe_output, ta0: i0.tavg_c, ta: i.tavg_c, p0: i0.pressure_mpa, p: i.pressure_mpa, auto: c0.heater_auto && c0.spray_auto, pk: pk, rel: rel }; });
  ck('2i', 'the pressurizer starts in AUTO and a hands-off cut to 50 MWe never lifts a relief valve', ld.auto === true && ld.rel === false,
     'heaters+spray AUTO ' + ld.auto + ', peak ' + (ld.pk * 145.04).toFixed(0) + ' psia over 120 s, relief ' + ld.rel);
  ck('2b', 'TURBINE LOAD slider to 50 MWe: output falls, coolant temperature and pressure rise', Math.abs(ld.tgt - 50) <= 1 && ld.mwe < 60 && ld.ta > ld.ta0 + 0.3 && ld.p > ld.p0,
     'demand ' + ld.tgt + ', output ' + ld.mwe.toFixed(1) + ' MWe at 20 s, Tavg +' + ((ld.ta - ld.ta0) * 1.8).toFixed(2) + ' °F, pressure +' + ((ld.p - ld.p0) * 145.04).toFixed(1) + ' psi');
  await fresh();
  await p.click('#segFeed [data-feed="man"]');
  var fm = await p.evaluate(function () { return __T.CS().feed_auto; });
  await slide('slFeed', 70 / 120);
  var fd = await p.evaluate(function () { var c = __T.CS(), i0 = __T.I(); __T.adv(60); return { auto: c.feed_auto, pct: c.feed_pct, sg0: i0.sg_level_pct, sg: __T.I().sg_level_pct }; });
  await p.click('#segFeed [data-feed="auto"]');
  var fa = await p.evaluate(function () { return __T.CS().feed_auto; });
  ck('2c', 'FEEDWATER: MANUAL takes the feed, the slider at 70 % drains the steam generator, AUTO hands it back', fm === false && Math.abs(fd.pct - 70) <= 1 && fd.sg < fd.sg0 - 5 && fa === true,
     'manual ' + (fm === false) + ', demand ' + fd.pct + ' %, SG level ' + fd.sg0.toFixed(1) + ' -> ' + fd.sg.toFixed(1) + ' % in 60 s, auto ' + fa);
  await fresh();
  await p.click('#segRcp [data-rcp="off"]');
  var rc = await p.evaluate(function () { var i0 = __T.I(); __T.adv(5); var i = __T.I(); return { run: i.rcp_running, f0: i0.flow_pct, f: i.flow_pct, cls: document.querySelector('#segRcp [data-rcp="off"]').className }; });
  await p.click('#segRcp [data-rcp="on"]');
  var rc2 = await p.evaluate(function () { __T.adv(1); return __T.I().rcp_running; });
  ck('2d', 'COOLANT PUMPS OFF: breaker off and flow coasts down; ON restarts', rc.run === false && rc.f < rc.f0 - 10 && /bd-active/.test(rc.cls) && rc2 === true,
     'flow ' + rc.f0.toFixed(0) + ' -> ' + rc.f.toFixed(0) + ' % at 5 s, restarted ' + rc2);
  await fresh();
  await slide('slHeat', 1.0);
  var ht = await p.evaluate(function () { var c = __T.CS(), i0 = __T.I(); __T.adv(60); return { auto: c.heater_auto, pct: c.heater_pct, p0: i0.pressure_mpa, p: __T.I().pressure_mpa }; });
  ck('2e', 'HEATERS slider to 100 %: pressure rises', ht.auto === false && ht.pct > 98 && ht.p > ht.p0 + 0.05 / 145.04,
     'demand ' + ht.pct + ' %, pressure +' + ((ht.p - ht.p0) * 145.04).toFixed(1) + ' psi in 60 s');
  await p.waitForTimeout(150);
  var ch = await p.evaluate(function () { RD.PwrArcadeBoard.paintNow(); return !document.getElementById('pzrAuto').hidden; });
  if (await p.isVisible('#pzrAuto')) await p.click('#pzrAuto');
  var ch2 = await p.evaluate(function () { __T.adv(1); var c = __T.CS(); return { h: c.heater_auto, s: c.spray_auto, hid: document.getElementById('pzrAuto').hidden }; });
  ck('2h', 'the AUTO chip shows while a pressurizer slider is manual and hands heaters and spray back to AUTO', ch && ch2.h === true && ch2.s === true && ch2.hid,
     'shown ' + ch + ', after press ' + JSON.stringify(ch2));
  await fresh();
  await slide('slSpray', 1.0);
  var sp = await p.evaluate(function () { var c = __T.CS(), i0 = __T.I(); __T.adv(10); return { pct: c.spray_pct, p0: i0.pressure_mpa, p: __T.I().pressure_mpa }; });
  ck('2f', 'SPRAY slider to 100 %: pressure falls', sp.pct > 98 && sp.p < sp.p0 - 5 / 145.04,
     'demand ' + sp.pct + ' %, pressure ' + ((sp.p - sp.p0) * 145.04).toFixed(1) + ' psi in 10 s');
  await fresh();
  await p.evaluate(function () { var b = document.getElementById('tripBtn'); window.__held = 0; b.focus(); b.addEventListener('click', function () { window.__held++; }); });
  for (var hk = 0; hk < 12; hk++) await p.keyboard.down('Enter'); await p.keyboard.up('Enter');
  var held = await p.evaluate(function () { return window.__held; });
  ck('2i', 'REACTOR TRIP: Enter held down is one press, so it never trips and then resets', held === 1, held + ' presses');
  var tr = await p.evaluate(function () { __T.adv(5); var i = __T.I(); RD.PwrArcadeBoard.paintNow(); return { scr: i.rps_scrammed, power: i.power_pct, rods: i.rod_steps, cap: document.getElementById('tripBtn').textContent }; });
  await p.click('#tripBtn');
  var rs = await p.evaluate(function () { __T.adv(1); RD.PwrArcadeBoard.paintNow(); return { scr: __T.I().rps_scrammed, cap: document.getElementById('tripBtn').textContent }; });
  ck('2g', 'REACTOR TRIP: one press trips (rods in, power down); the same button, pressed again, resets', tr.scr === true && tr.power < 10 && tr.rods < 5 && /PRESS TO RESET/.test(tr.cap) && rs.scr === false && /WITHIN/.test(rs.cap),
     'tripped ' + tr.scr + ', power ' + tr.power.toFixed(1) + ' %, rods ' + tr.rods.toFixed(0) + ' at 5 s; reset ' + (rs.scr === false));

  /* ---- 3. trip button red, then green (feed 0 manual -> low-low SG level listed; feed back -> clears) ---- */
  await fresh();
  await p.click('#segFeed [data-feed="man"]'); await slide('slFeed', 0);
  var t3 = await p.evaluate(function () { var t = __T.advUntil("(I.would_trip||[]).length > 0", 300); var b = document.getElementById('tripBtn');
    return { t: t, wt: __T.I().would_trip.join(','), cls: b.className, why: document.getElementById('tripWhy').textContent,
      note: (document.querySelector('#gauges .g-tile[data-k="sg"]') || {}).textContent }; });
  ck('3a', 'feed cut to 0: REACTOR TRIP turns red (flashing) with the reason in plain words, the SG gauge marked', /\blimit\b/.test(t3.cls) && /steam generator/i.test(t3.why) && /TRIP/.test(t3.note || ''),
     'listed at ' + t3.t.toFixed(1) + ' s: ' + t3.wt + '; "' + t3.why + '"');
  await slide('slFeed', 1.0);
  var t3b = await p.evaluate(function () { var t = __T.advUntil("(I.would_trip||[]).length === 0", 300); __T.adv(2.5);   /* the lamp's hold: the entry's own 2.0 s arm delay (L2) */ return { t: t, cls: document.getElementById('tripBtn').className, scr: __T.I().rps_scrammed, sg: __T.I().sg_level_pct }; });
  ck('3b', 'feed back to 120 %: the list empties and, after its 2 s hold, the button is green again, untripped (the plant never trips itself)', /\bidle\b/.test(t3b.cls) && t3b.scr === false,
     'cleared ' + t3b.t.toFixed(1) + ' s later at SG level ' + t3b.sg.toFixed(1) + ' %; ' + t3b.cls);

  /* 3c. hysteresis: a trip demand toggling every 1.5 plant-s (a reading hovering on its limit, planted in the
   * instrument path) must not flicker the lamp: at most one change per 5 plant-s. Run at 10x (1 plant-s per broadcast). */
  await fresh();
  var hv = await p.evaluate(function () { var s = __T.svc(), E = s.engine, t0 = s.simTime;
    E._sync = function () { Object.getPrototypeOf(this)._sync.call(this); var on = Math.floor((s.simTime - t0) / 1.5) % 2 === 0; this.instruments.reading.would_trip = on ? ['hi_pzr_press'] : []; };
    s.timeAcceleration = 10; var prev = null, n = 0, raw = 0, rprev = null;
    while (s.simTime - t0 < 30) { s.advanceCycles(1); var lit = RD.PwrArcadeBoard.shownTrips().length > 0, r = s.assembleSnapshot().instruments.would_trip.length > 0;
      if (prev !== null && lit !== prev) n++; if (rprev !== null && r !== rprev) raw++; prev = lit; rprev = r; }
    delete E._sync; E._sync(); s.timeAcceleration = 1; return { changes: n, rawChanges: raw }; });
  ck('3c', 'a trip demand hovering on its limit (toggling every 1.5 plant-s for 30 s) changes the lamp at most once per 5 plant-s', hv.changes <= 6 && hv.rawChanges >= 10,
     hv.changes + ' lamp changes against ' + hv.rawChanges + ' in the planted list');

  /* ---- 4. xenon in rod steps (load cut to 50 MWe; slow processes run 60x) ---- */
  await fresh();
  await slide('slLoad', 0.5);
  var xe = await p.evaluate(function () { __T.adv(120); var x = __T.I().xenon_effect; return { lead: document.getElementById('xeLead').textContent, cue: document.getElementById('xeCue').textContent, steps: x.rod_steps_equiv, pcm: x.xenon_change_pcm }; });
  var mN = /holding back (\d+) rod steps?/.exec(xe.lead);
  ck('4a', 'XENON card leads with rod steps: 120 s after a cut to 50 MWe it reads "holding back N rod steps" and the rate', !!mN && Math.abs(+mN[1] - Math.abs(Math.round(xe.steps))) <= 1 && /step/.test(xe.cue),
     '"' + xe.lead + '", "' + xe.cue + '"; engine ' + xe.steps.toFixed(1) + ' steps, ' + xe.pcm.toFixed(1) + ' pcm');

  /* ---- 5. TRY AGAIN to the last steady moment (critic round 1 M2): cut to 80 MWe, settle 600 plant-s (the board
   * lays marks), then feed cut to 0 and left (nothing trips: the PORV vents, the core uncovers; spec §9 item 12) ---- */
  await fresh();
  await slide('slLoad', 0.8);
  var cut = await p.evaluate(function () { var t = __T.svc().simTime; __T.adv(600); return t; });
  await p.click('#segFeed [data-feed="man"]'); await slide('slFeed', 0);
  var d5 = await p.evaluate(function () { var t = __T.advUntil("I.core_state === 'damaged' || I.core_state === 'melted'", 7200);
    return { t: t, cs: __T.I().core_state, ban: !document.getElementById('endban').hidden, head: document.getElementById('endbanHead').textContent }; });
  ck('5a', 'feed cut to 0 and left: the core is damaged and the end-state banner says so', d5.ban && /CORE (DAMAGED|MELTED)/.test(d5.head),
     d5.cs + ' ' + d5.t.toFixed(0) + ' s after the feed cut; banner ' + d5.ban + ' "' + d5.head + '"');
  if (await p.isVisible('#endbanTry')) await p.click('#endbanTry');   // absent banner: 5b reds below rather than timing out
  var d5b = await p.evaluate(function () { var s = __T.svc(), snap = s.assembleSnapshot(), i = snap.instruments, c = snap.control_state;
    var r = { t: s.simTime, cs: i.core_state, wt: i.would_trip.slice(), load: c.load_target_mwe, feedAuto: c.feed_auto, p: i.pressure_mpa * 145.04, pzr: i.pzr_level_pct, sg: i.sg_level_pct };
    __T.adv(1); r.ban = !document.getElementById('endban').hidden; return r; });
  ck('5b', 'TRY AGAIN on the banner restores a covered core and clears the banner', d5b.cs === 'covered' && !d5b.ban, d5b.cs + ', banner ' + d5b.ban);
  ck('5c', 'TRY AGAIN lands on the last steady moment: after the cut, at 80 MWe with feed in AUTO, inside every limit', d5b.t > cut + 30 && d5b.load === 80 && d5b.feedAuto === true && d5b.wt.length === 0 && d5b.p > 2200 && d5b.p < 2270,
     'restored to ' + d5b.t.toFixed(0) + ' s (cut at ' + cut.toFixed(0) + ' s), load ' + d5b.load + ' MWe, feed auto ' + d5b.feedAuto + ', ' + d5b.p.toFixed(0) + ' psia, pzr ' + d5b.pzr.toFixed(1) + ' %, SG ' + d5b.sg.toFixed(1) + ' %, would_trip [' + d5b.wt + ']');
  /* 5d. a standing trip demand is never "steady": steady full power lays marks; the same plant with a planted
   * hi_flux_hi demand in the instrument path lays none */
  await fresh();
  var d5d = await p.evaluate(function () { var s = __T.svc(), E = s.engine, n = 0, h = s.handleCommand;
    s.handleCommand = function (c) { if (c && c.action === 'set_retry_mark') n++; return h.apply(this, arguments); };
    __T.adv(60); var clean = n; n = 0;
    E._sync = function () { Object.getPrototypeOf(this)._sync.call(this); this.instruments.reading.would_trip = ['hi_flux_hi']; };
    __T.adv(60); var withTrip = n; n = 0;
    /* out of band: the Tavg INSTRUMENT read 10 °F high (green band Tavg0 ± 5 °F), still and steady */
    E._sync = function () { Object.getPrototypeOf(this)._sync.call(this); this.instruments.reading.tavg_c += 10 / 1.8; };
    __T.adv(60); var outBand = n; n = 0;
    /* in band but moving: the pressure instrument swinging ± 8 psi over 20 plant-s (a 16 psi range against the 10 psi rule) */
    E._sync = function () { Object.getPrototypeOf(this)._sync.call(this); this.instruments.reading.pressure_mpa += 8 / 145.04 * Math.sin(2 * Math.PI * s.simTime / 20); };
    __T.adv(90); var moving = n;
    delete E._sync; E._sync(); s.handleCommand = h; return { clean: clean, withTrip: withTrip, outBand: outBand, moving: moving }; });
  ck('5d', 'marks: steady full power lays them every 5 plant-s; with a trip demand standing, none', d5d.clean >= 5 && d5d.withTrip === 0,
     d5d.clean + ' marks in 60 s steady, ' + d5d.withTrip + ' with hi_flux_hi standing');
  ck('5e', 'marks: none while a gauge sits outside its green band (Tavg instrument +10 °F, still)', d5d.outBand === 0, d5d.outBand + ' marks in 60 s');
  ck('5f', 'marks: none while pressure is still moving (± 8 psi swing over 20 s, inside the band)', d5d.moving === 0, d5d.moving + ' marks in 90 s');
  if (SHOTS) { await p.evaluate(function () { __T.fresh(); var s = __T.svc(); s.timeAcceleration = 10; s.start(); }); await p.waitForTimeout(3000);
    await slide('slLoad', 0.8); await p.waitForTimeout(6000); await p.evaluate(function () { __T.svc().stop(); });
    fs.mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: path.join(SHOTS, 'desktop.png') }); }

  /* ---- 6. phone ---- */
  var ph = await br.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  var q = await ph.newPage(); watch(q);
  await q.goto(url('?channel=preview&dev=1&nohowto=1')); await q.waitForSelector('.pwr-board-stage'); await q.waitForTimeout(1200);
  /* a pressurizer slider in manual, so the AUTO chip is on screen on the COOLANT tab and measured with the rest */
  await q.evaluate(function () { RD.__dev.service().handleCommand({ action: 'set_heater', power_pct: 20 }); RD.PwrArcadeBoard.paintNow(); });
  await q.click('#tabs [data-tab="coolant"]'); await q.waitForTimeout(200);
  var chip = await q.evaluate(function () { var e = document.getElementById('pzrAuto'), r = e.getBoundingClientRect(); return e.hidden ? null : [Math.round(r.width), Math.round(r.height)]; });
  ck('6c', 'phone: the pressurizer AUTO chip, shown while a slider is manual, is at least 40 px each way', !!chip && chip[0] >= 40 && chip[1] >= 40, chip ? chip.join('x') : 'not shown');
  var tabs = ['reactor', 'coolant', 'steam', 'trend'], small = [], over = [];
  for (var ti = 0; ti < tabs.length; ti++) {
    await q.click('#tabs [data-tab="' + tabs[ti] + '"]'); await q.waitForTimeout(200);
    var m6 = await q.evaluate(function () {
      var de = document.documentElement, sm = [];
      Array.prototype.forEach.call(document.querySelectorAll('button, a.menu-row, .sl-track'), function (e) {
        var r = e.getBoundingClientRect(); if (!r.width || !r.height || e.closest('[hidden]') || e.closest('.menu:not(.open)') || e.closest('#dgZones')) return;
        var cs = getComputedStyle(e); if (cs.visibility === 'hidden' || cs.display === 'none') return;
        if (r.bottom < 0 || r.top > innerHeight) return;
        if (r.height < 39.5 || r.width < 39.5) sm.push((e.id || e.getAttribute('data-tab') || e.getAttribute('data-w') || e.textContent.trim().slice(0, 12) || e.className) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height));
      });
      return { sw: de.scrollWidth, cw: de.clientWidth, bw: document.body.scrollWidth, small: sm };
    });
    if (m6.sw > m6.cw + 0.5 || m6.bw > m6.cw + 0.5) over.push(tabs[ti] + ' ' + m6.sw + '/' + m6.bw + '>' + m6.cw);
    m6.small.forEach(function (x) { if (small.indexOf(x) < 0) small.push(x); });
  }
  if (SHOTS) { await q.click('#tabs [data-tab="steam"]'); await q.screenshot({ path: path.join(SHOTS, 'phone.png') });
    await q.click('#tabs [data-tab="reactor"]'); await q.screenshot({ path: path.join(SHOTS, 'phone_reactor.png') }); }
  ck('6a', 'phone 390 x 844: no horizontal overflow on any tab', over.length === 0, over.join('; ') || 'none');
  ck('6b', 'phone 390 x 844: every visible control target is at least 40 px each way (top row, tabs, sliders, buttons, trip)', small.length === 0, small.slice(0, 8).join(', ') || 'none');
  await ph.close();

  /* ---- 8. paint lock + CPU x8: nothing re-created per paint; the trip flash on the compositor ---- */
  await p.evaluate(function () { __T.fresh(); });
  await p.click('#segFeed [data-feed="man"]'); await slide('slFeed', 0);
  await p.evaluate(function () { __T.advUntil("(I.would_trip||[]).length > 0", 300); __T.adv(2); var s = __T.svc(); s.timeAcceleration = 1; s.start(); window.StdPipe._forcePaintLock(); });
  var cdp = await p.context().newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 8 });
  await p.waitForTimeout(2500);
  var m8 = await p.evaluate(function () { return new Promise(function (res) {
    var added = 0, where = {}, paints0 = 0, n = 0, notRun = 0, samples = 0;
    /* RE-CREATED = an ELEMENT carrying text inserted, or a text node replaced by one with the SAME text (a label rebuilt
     * though nothing changed). A text node replaced by a different value is a reading changing, and not counted. */
    var mo = new MutationObserver(function (list) { list.forEach(function (m) {
      var rem = Array.prototype.map.call(m.removedNodes, function (r) { return r.nodeType === 3 ? r.nodeValue : ''; }).join('');
      Array.prototype.forEach.call(m.addedNodes, function (a) {
        var txt = a.nodeType === 3 ? a.nodeValue : (a.textContent || ''); if (!txt.trim()) return;
        if (a.nodeType === 3 && txt !== rem) return;
        added++; var k = (m.target.id || m.target.className && String(m.target.className.baseVal != null ? m.target.className.baseVal : m.target.className) || m.target.nodeName).slice(0, 30) + ':' + (a.nodeName || '') + ':' + txt.slice(0, 12); where[k] = (where[k] || 0) + 1; }); }); });
    mo.observe(document.body, { childList: true, subtree: true });
    var t0 = performance.now(), c0 = (RD.PwrArcadeBoard.lastSnapshot().metadata.sim_time);
    var lastO = null, turns = 0;
    var iv = setInterval(function () {
      samples++; document.getAnimations().forEach(function (a) { if (a.animationName === 'arcTripFlash') notRun++; });   // #972: none may be live in paint mode
      var o = getComputedStyle(document.getElementById('tripBtn'), '::after').opacity; if (lastO !== null && o !== lastO) turns++; lastO = o;
      if (performance.now() - t0 > 5000) { clearInterval(iv); mo.disconnect();
        res({ added: added, where: where, simAdvanced: RD.PwrArcadeBoard.lastSnapshot().metadata.sim_time - c0, samples: samples, live: notRun, turns: turns, cls: document.getElementById('tripBtn').className }); }
    }, 50); }); });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  ck('8a', 'paint lock + CPU x8, 5 s live with a trip limit standing: no label is re-created per paint (no text-bearing element inserted, no text node replaced by the same text)', m8.added === 0 && m8.simAdvanced > 1,
     m8.added + ' insertions ' + JSON.stringify(m8.where) + ', plant advanced ' + m8.simAdvanced.toFixed(1) + ' s');
  ck('8b', 'paint lock + CPU x8: the trip button blinks by the root class (std_pipe enterPaint), 4 to 12 changes in 5 s, no flash animation live (#972)', m8.samples > 10 && m8.live === 0 && m8.turns >= 4 && m8.turns <= 12,
     m8.samples + ' samples, ' + m8.live + ' with a live flash, ' + m8.turns + ' changes; ' + m8.cls);
  ck('8c', 'paint lock: the button is lit (the flash being sampled exists)', /\blimit\b/.test(m8.cls), m8.cls);

  /* ---- 7b. taste pass copy that states a number or a route (Fable 2026-12-17): the REWIND toast names the real
   * distance, and the RELIEF OPEN lamp's text reaches a tap (its title is hover-only) ---- */
  await fresh();
  var r7 = await p.evaluate(function () { var sv = RD.__dev.service(); __T.adv(30); sv._pushCheckpoint(); __T.adv(45); return sv.simTime; });
  await p.click('#rewindBtn');
  var r7b = await p.evaluate(function () { return { t: RD.__dev.service().simTime, txt: document.getElementById('scanText').textContent }; });
  await p.click('#reliefLamp', { force: true });
  var r7c = await p.evaluate(function () { return document.getElementById('scanText').textContent; });
  var drop = Math.round(r7 - r7b.t), said = +((/Rewound (\d+) seconds/.exec(r7b.txt) || [])[1]);
  ck('7b', 'REWIND says how far it went (the plant-time drop), and a tap on RELIEF OPEN says that REWIND or TRY AGAIN restores the coolant',
     drop > 0 && said === drop && /REWIND or TRY AGAIN/.test(r7c), 'dropped ' + drop + ' s, toast "' + r7b.txt + '"; tap "' + r7c.slice(0, 60) + '"');

  /* ---- 9. steam in the hot leg (owner's brief, 2026-12-22): one number for the hot pipes, the surge line, the vessel's outlet and
   * the steam generator's bowl, from how much of the core is covered; eased; the cold leg stays water ---- */
  await fresh();
  var st9 = await p.evaluate(function () {
    var base = RD.PwrArcadeBoard.lastSnapshot() || __T.svc().assembleSnapshot(), t = (base.metadata.sim_time || 0) + 1, out = [];
    function show(cov) { var s = JSON.parse(JSON.stringify(base)); s.metadata.sim_time = ++t; s.instruments.core_level_pct = cov; RD.PwrBoard.render(s);
      var js = RD.PwrBoard.pipeJoints(), of = function (id) { return (js.filter(function (j) { return j.pipe === id; })[0] || {}).pipeDraws; };
      out.push({ cov: cov, n: js.length, bad: js.filter(function (j) { return j.pipeDraws !== j.legDraws; }).length, hot: of('p_hot1'), hot2: of('p_hot2'), surge: of('p_surge'), cold: of('p_cold1') }); }
    show(100); for (var i = 0; i < 12; i++) show(60); return out; });
  var v9 = st9.map(function (q) { return +(/water ([\d.]+)/.exec(q.hot) || [])[1]; });
  ck('9a', 'an uncovered core empties the hot leg: water at first, steam within 12 paints, no step over 20 points, the cold leg water throughout',
     v9[0] === 0 && v9[12] === 1 && v9.every(function (v, i) { return !i || v - v9[i - 1] <= 0.21 && v >= v9[i - 1]; }) && st9.every(function (q) { return / water 0\.00 /.test(q.cold); }), v9.join(' '));
  ck('9b', 'every joint shows what its pipe shows, all the way', st9.every(function (q) { return q.n >= 20 && !q.bad; }), st9[0].n + ' joints, bad ' + st9.map(function (q) { return q.bad; }).join(''));

  // 9c: the pump stopped. The hot side of the generator shows steam over water, the cold side and the pump stay water
  await fresh();
  var st9c = await p.evaluate(function () {
    var base = RD.PwrArcadeBoard.lastSnapshot() || __T.svc().assembleSnapshot(), t = (base.metadata.sim_time || 0) + 1, out = [];
    [100, 2].forEach(function (fl) { for (var i = 0; i < 4; i++) { var s = JSON.parse(JSON.stringify(base)); s.metadata.sim_time = ++t; s.instruments.core_level_pct = i || fl < 50 ? 60 : 100; s.instruments.flow_pct = fl; RD.PwrBoard.render(s); }
      var on = function (sel) { return [].map.call(document.querySelectorAll(sel), function (g) { return g.style.display === 'none' ? 0 : 1; }).join(''); };
      var tb = document.querySelector('[data-role="sg-tubes-settled"]'), st = tb.querySelectorAll('linearGradient')[1].children;
      out.push([on('[data-role="sg-bowl"] [data-role="settled"]'), on('[data-role="sg-tubes-settled"]'), +st[0].getAttribute('stop-opacity') > 0.5 ? 1 : 0, +st[1].getAttribute('stop-opacity') > 0 ? 1 : 0].join(' ')); });
    return out; });
  ck('9c', 'with little flow the hot side of the generator bowl and tubes shows a layer of steam, the cold side none; with flow there is no layer', st9c.join(' / ') === '00 0 0 0 / 10 1 1 0', st9c.join(' / '));

  /* ---- 7. no console errors anywhere above ---- */
  ck('7a', 'no console errors and no page errors on any page above', errs.length === 0, errs.slice(0, 3).join(' | ') || 'none');

  await br.close();
  if (INJ) { var want = PATCH[INJ][3], red = want.filter(function (id) { return results[id] === false; });
    console.log('\nINJECTION ' + INJ + ': ' + red.length + '/' + want.length + ' target checks red (' + want.join(',') + ')'); }
  console.log('\n' + pass + '/' + (pass + fail));
  process.exit(fail ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(2); });
