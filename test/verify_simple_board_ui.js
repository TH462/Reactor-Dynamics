/* verify_simple_board_ui.js — the Simplified PWR board (#950 Phase 1b, layout A), in the real control room.
 *
 * OWNER, 2026-12-16 (Blueprint/RULINGS.md, #950): no automatic trip, the Reactor Trip button flashes where
 * the full plant would trip; feedwater manual (AUTO offered); every setpoint a slider; control rods stay
 * hold-to-move buttons with a position bar; layout A.
 *
 * WHAT IT ASSERTS (each the claim, through the player's own hands — mouse on the board, the plant stepped
 * through the real service with svc.tick(), never svc.start()):
 *   1. the home-page card exists, is hidden on the public channel (flag simple_pwr, preview) and shown on
 *      preview, and clicking it boots a SIMPLIFIED plant on the simplified board, with feed and the
 *      pressurizer in MANUAL;
 *   2. a 2000 gpm leak does not trip the plant, and the Reactor Trip button flashes while it stands;
 *   3. each control moves its plant quantity through the service: rods OUT/IN (hold), boron target,
 *      turbine load, heaters, spray, feed AUTO/MAN and the feed slider;
 *   4. feed to 0 by the slider: the trip button flashes by ~47 s naming the low-low SG level, the clock
 *      drops from 60x to 1x with reason trip_limit on the same edge, and a press of the button trips;
 *      tripped, the same button sends reset_rps, held (and captioned) while the trip function stands;
 *   5. the reactivity strip: ZERO zeroes every bar; a load cut 100 -> 80 MWe shows the moderator term
 *      negative and Doppler positive after 2 min;
 *   4h. the RELIEF OPEN lamp: dark at power, lit with the MSIV shut and the SG safeties lifting;
 *   6. switching to the full PWR gives a non-simplified plant on the full board; a switch to another
 *      plant_id never carries the profile (critic L5).
 * INJECT=<name> replays one planted defect (PATCH below); each must turn a check red.
 *
 *   node test/verify_simple_board_ui.js            (NODE_PATH must reach playwright)
 */
'use strict';
var path = require('path'), fs = require('fs'), os = require('os');
var ROOT = path.join(__dirname, '..'), INJ = process.env.INJECT || '', SHOTS = process.env.SHOTS || '';
var pass = 0, fail = 0;
function ck(name, ok, note) { ok ? pass++ : fail++; console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (note != null ? '   (' + note + ')' : '')); }

var B = 'ui/diagram/board/pwr_simple_board.js', A = 'ui/app.js', S = 'layers/simulation_service.js';
var PATCH = {
  card_not_simplified: [A, "function engSimp(key) { var e = ENGINES[key || ui.engineKey]; return !!(e && e.simplified); }", "function engSimp(key) { return false; }"],
  no_flash:            [B, 'var lit = wt.length > 0 && !tripped;', 'var lit = false;'],
  no_speed_drop:       [S, "    if (wtRose && this._simplified === true && !this._snapScrammed(snap)) return 'trip_limit';", "    if (false) return 'trip_limit';"],
  drop_after_trip:     [S, "if (wtRose && this._simplified === true && !this._snapScrammed(snap))", "if (wtRose && this._simplified === true)"],
  load_full_board:     [A, ": (pid === 'pwr2' && service._simplified === true) ? 'pwr_simple' : pid;", ": pid;"],
  opener_offered:      [A, "if (!openerDoor() || !flagOn('openers') || !service || engSimp()) return null;", "if (!flagOn('openers') || !service) return null;"],
  walkthroughs_bar:    [A, "if (!flagOn('checklists') || engSimp()) return '';", "if (!flagOn('checklists')) return '';"],
  idle_full_text:      [A, "(engSimp() ? IDLE_INSTR_SIMPLE_HTML : IDLE_INSTR_HTML)", "IDLE_INSTR_HTML"],
  no_shed_word:        [B, "warn: function (s) { return CS(s).heaters_shed === true ? 'SHED' : null; },", ""],
  thumb_is_delivery:   [B, "return fin(c.heater_demand_pct) ? c.heater_demand_pct : c.heater_power_pct;", "return c.heater_power_pct;"],
  arrows_ignored:      [A, "e.preventDefault(); if (!e.repeat) RD.PwrSimpleBoard.rodStart(e.key === 'ArrowUp' ? 1 : -1); return;", "return;"],
  profile_carries:     [S, ": (this._simplified === true && plantId === this.activePlantId);", ": this._simplified === true;"],
  zero_ignored:        [B, "addEventListener('click', function () { if (last) setMark(last);", "addEventListener('click', function () { if (0) setMark(last);"],
  rx_sign_flipped:     [B, "d[x.key] = (t[x.key] || 0) - (mark[x.key] || 0);", "d[x.key] = (mark[x.key] || 0) - (t[x.key] || 0);"],
  slider_no_send:      [B, 'function commit(v) { held = { v: v, t: Date.now() }; draw(v); sp.send(v); }', 'function commit(v) { held = { v: v, t: Date.now() }; draw(v); }'],
  rod_no_stop:         [B, "heldRod = 0; cmd({ action: 'rod_stop', group_id: heldGid });", 'heldRod = 0;'],
  switch_keeps_profile:[A, ", simplified: engSimp(key) });\n    simpleLineup();", " });\n    simpleLineup();"],
  feed_auto_wrong:     [B, "ba.addEventListener('click', function () { cmd({ action: 'set_feed_coupled', active: true }); });", "ba.addEventListener('click', function () { cmd({ action: 'set_feedwater_flow', pct: 50 }); });"],
  held_key_repeats:    [B, "t.addEventListener('keydown', function (e) { if (e.repeat", "t.addEventListener('keydown', function (e) { if (0"],
  no_reset_path:       [B, "cmd({ action: isTripped ? 'reset_rps' : 'scram' });", "cmd({ action: 'scram' });"],
  failures_tab_shown:  [A, "!!ui.opener || !!ui.scenario || lessonOn() ||\n      /* the Simplified PWR has no failures (#950, owner 2026-12-16) — see buildFailures */\n      engSimp();", "!!ui.opener || !!ui.scenario || lessonOn();"],
  tools_tab_kept:      [A, "    if (busy && lastToolsTab === 'failures') lastToolsTab = 'indications';\n", ''],
  /* #950 arcade, Try again (coordinator proposal 2026-12-16) */
  retry_ignored:       [B, "mark = null; cmd({ action: 'try_again' });", "mark = null;"],
  zero_no_mark:        [B, "if (last) api.update(last); cmd({ action: 'set_retry_mark' }); });", "if (last) api.update(last); });"],

  relief_lamp_dark:    [B, "w.className = 'sbd-lamp' + (on.length ? ' lit' : '');", "w.className = 'sbd-lamp';"],
  relief_no_porv:      [B, "if (i.porv_indicator === 'open') on.push('porv');", ''],
  relief_no_pzr_safety:[B, "if (i.safety_relief_active === true) on.push('pzr_safety');", ''],
  relief_no_sg_safety: [B, "if (i.sg_safety_open === true) on.push('sg_safety');", ''],
  relief_no_adv:       [B, "if (fin(i.adv_valve) && i.adv_valve > 1) on.push('adv');", ''],
  relief_lamp_stuck:   [B, "w.className = 'sbd-lamp' + (on.length ? ' lit' : '');", "w.className = 'sbd-lamp lit';"],
  rcp_send_dead:       [B, "function (on) { cmd({ action: 'set_rcp', running: on }); });", "function (on) {});"],
  rcp_label_rotor:     [B, "function (s) { return IN(s).rcp_running === true; },", "function (s) { return (IN(s).rcs_flow || 0) > 2; },"],
  autofill_send_dead:  [B, "function (on) { cmd({ action: 'set_primary_auto_fill', on: on }); });", "function (on) {});"],
  autofill_lamp_stuck: [B, "function (s) { return CS(s).primary_auto_fill !== false; },", "function (s) { return true; },"],
  /* #950 arcade, owner ruling 2026-12-16: Reset pulls the shutdown rods; the trip button warns */
  sd_warn_hidden:      [B, "var warn = CS(s).sd_pull_warning || '';", "var warn = '';"],
  panel_back:          ['ui/diagram/board/pwr_simple_board_data.js', "      { id: 'boron', title: 'BORON',", "      { id: 'sdrods', title: 'SHUTDOWN RODS', x: 320, y: 400, w: 200, h: 100, rows: [ { kind: 'rodbtns', y: 30, group: 'shutdown_rods' } ] },\n      { id: 'boron', title: 'BORON',"],
  halt_words_full:     [A, "    haltWording(why);\n", ''],
  halt_retry_dead:     [A, "      try { service.handleCommand({ action: 'try_again' }); } catch (e) { /* the button stays */ }\n", ''],
  no_lineup:           [A, "    RD.PwrSimpleBoard.lineup(function (c) { service.handleCommand(c); }, service.assembleSnapshot());\n", ''],
};
/* A shadow tree: every path a symlink back to ROOT except the one patched file. */
function shadowRoot() {
  if (!INJ) return ROOT;
  var pt = PATCH[INJ]; if (!pt) throw new Error('unknown INJECT ' + INJ);
  var src = fs.readFileSync(path.join(ROOT, pt[0]), 'utf8');
  if (src.split(pt[1]).length !== 2) throw new Error('INJECT ' + INJ + ' anchor not found exactly once: the source moved');
  src = src.replace(pt[1], pt[2]);
  var dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rd_sb_'));
  var parts = pt[0].split('/'), from = ROOT, to = dir;
  for (var i = 0; i < parts.length; i++) {
    fs.readdirSync(from).forEach(function (n) { if (n !== parts[i]) fs.symlinkSync(path.join(from, n), path.join(to, n)); });
    from = path.join(from, parts[i]); to = path.join(to, parts[i]);
    if (i < parts.length - 1) fs.mkdirSync(to);
  }
  fs.writeFileSync(to, src);
  return dir;
}

(async function () {
  var R = shadowRoot();
  var br = await require('playwright').chromium.launch({ headless: true });
  var errs = [];
  var ctx = await br.newContext({ viewport: { width: 1440, height: 900 } });

  /* ---- 1. the card ---- */
  var idx = 'file://' + path.join(R, 'index.html').replace(/\\/g, '/');
  var lp = await ctx.newPage();
  await lp.goto(idx + '?channel=public');
  var pubVis = await lp.evaluate(function () { var r = document.querySelector('[data-flag="simple_pwr"]'); return r ? !r.hidden && r.offsetParent !== null : null; });
  ck('1a. the Simplified PWR card is hidden on the public channel (preview flag)', pubVis === false, String(pubVis));
  await lp.goto(idx + '?channel=preview');
  var link = await lp.evaluate(function () { var r = document.querySelector('[data-flag="simple_pwr"]'); var a = r && r.querySelector('a'); return r && !r.hidden && r.offsetParent !== null && a ? a.getAttribute('href') : null; });
  ck('1b. ...and shown on preview, linking ui/shell.html?engine=pwr_simple', link === 'ui/shell.html?engine=pwr_simple', String(link));
  await lp.close();

  var p = await ctx.newPage();
  p.on('pageerror', function (e) { errs.push(e.message); });
  await p.goto(idx + '?channel=preview');
  await Promise.all([p.waitForNavigation(), p.click('[data-flag="simple_pwr"] a')]);
  await p.waitForSelector('#mainMenuBtn');
  await p.goto(p.url() + '&dev=1&opener=1'); await p.waitForSelector('#mainMenuBtn');   // neither is on the card's link: the test hook, and the old lesson's door (6a2)
  await p.waitForTimeout(800);
  if (await p.isVisible('#missionOverlay')) { await p.keyboard.press('Escape'); await p.waitForTimeout(300); }
  await p.evaluate(function () {
    var svc = RD.__dev.service(); svc.stop();
    window.__cmds = [];
    var h = svc.handleCommand; svc.handleCommand = function (c) { window.__cmds.push(c && c.action); return h.apply(this, arguments); };
  });
  var st = await p.evaluate(function () { var svc = RD.__dev.service(), s = svc.assembleSnapshot();
    return { url: location.search, simp: !!(svc.engine.eng && svc.engine.eng.simplified), sb: RD.PwrSimpleBoard.isMounted(), fb: RD.PwrBoard.isMounted(),
             fc: s.control_state.feed_coupled, ha: s.control_state.heater_auto, sa: s.control_state.spray_auto }; });
  ck('1c. the card boots a SIMPLIFIED plant (eng.simplified) on the simplified board, the full board unmounted', st.simp === true && st.sb && !st.fb, JSON.stringify(st));
  ck('1d. ...with feedwater and the pressurizer in MANUAL at the start', st.fc === false && st.ha === false && st.sa === false, JSON.stringify(st));
  var ins = await p.evaluate(function () { var t = (document.getElementById('instrCurrent') || document.body).innerText;
    return { opener: !!document.querySelector('[data-opener-start]'), bar: !!document.querySelector('[data-open-ckl]'), walk: /Walkthroughs/.test(t), simpleText: /Simplified PWR/.test(t) }; });
  ck('1e. no full-PWR opener is offered on this plant (critic H2)', ins.opener === false, JSON.stringify(ins));
  ck('1f. ...nor the walkthroughs bar, and the idle help is the Simplified PWR\'s own', ins.bar === false && ins.walk === false && ins.simpleText === true, JSON.stringify(ins));
  /* #950 (owner 2026-12-16, "we won't have any failures"): no Inject Failure tab on this plant */
  var ft = await p.evaluate(function () { var b = document.querySelector('#tabbar [data-tab="failures"]'); return b ? (b.hidden || b.offsetParent === null) : null; });
  ck('1g. ...and no Inject Failure tab (the failure catalog is hidden on the simplified plant)', ft === true, String(ft));

  // helpers --------------------------------------------------------------
  /* rearm: a player who presses the speed back up after every other drop (an alarm drops it too) —
   * so the would-trip edge meets an accelerated clock and its own drop can be seen. */
  async function ride(sec, acc, rearm) {
    var r = await p.evaluate(function (a) {
      var svc = RD.__dev.service(); svc.running = true; svc.attentionStops = true;
      svc.handleCommand({ action: 'set_speed', value: a.acc });
      svc.timeAcceleration = a.acc;
      var t0 = svc.simTime, n = 0, snaps = [], firstWt = null, dropAt = null, dropWhy = null;
      while (svc.simTime < t0 + a.sec && n++ < 100000) {
        var s = svc.tick(); if (!s) continue;
        var wt = (s.rps_state && s.rps_state.would_trip) || [];
        if (firstWt == null && wt.length) firstWt = { t: svc.simTime, ids: wt.slice(), acc: s.metadata.time_acceleration };
        var sn = s.metadata.speed_snap;
        if (sn && (dropAt == null || (a.rearm && dropWhy !== 'trip_limit'))) { dropAt = svc.simTime; dropWhy = sn.reason; }
        if (a.rearm && sn && sn.reason !== 'trip_limit') { svc.handleCommand({ action: 'set_speed', value: a.acc }); }
      }
      svc.running = false;
      return { t: svc.simTime, firstWt: firstWt, dropAt: dropAt, dropWhy: dropWhy, accNow: svc.timeAcceleration };
    }, { sec: sec, acc: acc, rearm: !!rearm });
    await p.waitForTimeout(150);
    return r;
  }
  function snap() { return p.evaluate(function () { var s = RD.__dev.service().assembleSnapshot(); return { i: s.instruments, c: s.control_state, t: s.true_state, a: s.automation, r: s.rps_state }; }); }
  async function sliderTo(key, frac) {
    var box = await p.evaluate(function (k) { var e = document.querySelector('[data-sb-slider="' + k + '"] .trk').getBoundingClientRect(); return { x: e.left, y: e.top, w: e.width, h: e.height }; }, key);
    await p.mouse.click(box.x + box.w * frac, box.y + box.h / 2);
    await p.waitForTimeout(80);
  }
  async function fresh(init) {
    await p.evaluate(function (i) { RD.__dev.switchEngine('pwr_simple', i); RD.__dev.service().stop(); window.__cmds = []; }, init || 'hot_full_power');
    await p.waitForTimeout(200);
    if (await p.isVisible('#missionOverlay')) { await p.keyboard.press('Escape'); await p.waitForTimeout(200); }
  }
  function cmds() { return p.evaluate(function () { return window.__cmds.slice(); }); }

  /* ---- 2. a 2000 gpm leak ---- */
  await p.evaluate(function () { RD.__dev.service().handleCommand({ action: 'primary_leak', gpm: 2000 }); });
  var rl = await ride(30, 10);
  var sl = await snap();
  var tripCls = await p.evaluate(function () { return document.getElementById('sbTrip').className; });
  ck('2a. a 2000 gpm leak does not trip the simplified plant (30 s)', sl.t.scrammed !== true && sl.i.rps_scrammed !== true, 'would_trip ' + JSON.stringify(sl.r.would_trip) + ' first at ' + (rl.firstWt && rl.firstWt.t.toFixed(1)));
  ck('2b. ...and the Reactor Trip button flashes while a trip function stands', /\blit\b/.test(tripCls) && (sl.r.would_trip || []).length > 0, tripCls);

  /* ---- 3. each control through the service ---- */
  await fresh();
  var s0 = await snap();
  var outBox = await p.evaluate(function () { var e = document.querySelector('[data-sb-rod="out"]').getBoundingClientRect(); return { x: e.left + e.width / 2, y: e.top + e.height / 2 }; });
  // rods: OUT from 606 steps has room to 627
  await p.mouse.move(outBox.x, outBox.y); await p.mouse.down();
  await ride(8, 1); await p.mouse.up(); await p.waitForTimeout(100);
  var s1 = await snap(), g0 = s0.c.rod_groups[0].steps, g1 = s1.c.rod_groups[0].steps, c1 = await cmds();
  await ride(3, 1); var g1b = (await snap()).c.rod_groups[0].steps;
  ck('3a. holding OUT drives the rods out (rod_start), letting go stops them (rod_stop)', g1 > g0 && c1.indexOf('rod_start') >= 0 && c1.indexOf('rod_stop') >= 0 && g1b === g1, g0 + ' -> ' + g1 + ' -> ' + g1b + ' after release; ' + c1.join(','));
  var inBox = await p.evaluate(function () { var e = document.querySelector('[data-sb-rod="in"]').getBoundingClientRect(); return { x: e.left + e.width / 2, y: e.top + e.height / 2 }; });
  await p.mouse.move(inBox.x, inBox.y); await p.mouse.down(); await ride(8, 1); await p.mouse.up(); await p.waitForTimeout(100);
  var g2 = (await snap()).c.rod_groups[0].steps;
  var bar = await p.evaluate(function () { return document.querySelector('.sbd-rodbar .val b').textContent; });
  ck('3b. holding IN drives them in, and the position bar reads the plant', g2 < g1 && bar === String(g2), g1 + ' -> ' + g2 + ', bar ' + bar);

  await p.evaluate(function () { document.activeElement && document.activeElement.blur(); });
  await p.keyboard.down('ArrowUp'); await ride(6, 1); await p.keyboard.up('ArrowUp'); await p.waitForTimeout(80);
  var g3 = (await snap()).c.rod_groups[0].steps; await ride(2, 1); var g3b = (await snap()).c.rod_groups[0].steps;
  ck('3b2. the Up arrow drives the rods out, release stops them (critic L1)', g3 > g2 && g3b === g3, g2 + ' -> ' + g3 + ' -> ' + g3b);
  /* 3h. no shutdown-rod control on the board (owner ruling 2026-12-16, item 3) */
  function sdNow() { return p.evaluate(function () { var e = RD.__dev.service().engine.eng, b = document.getElementById('sbTrip');
    return { sd: e.sdSteps, ctrl: e.rodSteps, warn: b.getAttribute('data-sd-warn'), sub: b.querySelector('.sub').textContent }; }); }
  var nPanel = await p.evaluate(function () { return document.querySelectorAll('[data-sb-panel="sdrods"], [data-sb-sd]').length; });
  ck('3h. the board has no shutdown-rod panel or buttons (owner, 2026-12-16)', nPanel === 0, String(nPanel));
  await p.evaluate(function () { window.__cmds = []; });
  await sliderTo('boron', 0.8);
  var sb = await snap(), ch = (sb.a.channels || []).filter(function (c) { return c.id === 'boron_conc'; })[0];
  ck('3c. the boron slider sets the target through the service', ch && Math.abs(ch.setpoint - 1600) <= 10 && (await cmds()).indexOf('set_auto_setpoint') >= 0, ch && ch.setpoint);
  var b0 = sb.i.boron_analyzer; await ride(300, 10); var b1 = (await snap()).i.boron_analyzer;
  ck('3d. ...and the coolant boron climbs toward it (5 min)', b1 > b0 + 5, b0.toFixed(0) + ' -> ' + b1.toFixed(0) + ' ppm');

  await fresh();
  await sliderTo('heaters', 1.0);
  var h0 = await snap(); await ride(60, 10); var h1 = await snap();
  ck('3e. the heater slider sets 100 % and pressure rises (1 min)', Math.abs(h1.c.heater_power_pct - 100) < 0.5 && h1.i.primary_pressure > h0.i.primary_pressure + 0.03,
     h0.c.heater_power_pct.toFixed(0) + ' -> ' + h1.c.heater_power_pct.toFixed(0) + ' %, ' + (h0.i.primary_pressure * 145.038).toFixed(0) + ' -> ' + (h1.i.primary_pressure * 145.038).toFixed(0) + ' psi');
  var hv = await p.evaluate(function () { return document.querySelector('[data-sb-slider="heaters"] .val b').textContent; });
  await p.evaluate(function () { RD.__dev.service().engine.eng.pz.shedLatch = true; });   // PLANTED: the heater shed latch
  await ride(2, 1);
  var sh = await snap(), shw = await p.evaluate(function () { var e = document.querySelector('[data-sb-slider="heaters"]'); return { warn: e.getAttribute('data-warn'), thumb: e.querySelector('.val b').textContent, lbl: e.querySelector('.lbl').textContent }; });
  ck('3e2. a planted heater shed: delivery 0, the thumb keeps the 100 % demand, the label says SHED (critic M1)',
     sh.c.heaters_shed === true && sh.c.heater_power_pct < 1 && sh.c.heater_demand_pct === 100 && shw.thumb === '100' && shw.warn === 'SHED' && hv === '100',
     'delivered ' + sh.c.heater_power_pct.toFixed(1) + ', demand ' + sh.c.heater_demand_pct + ', ' + JSON.stringify(shw));
  await sliderTo('heaters', 0); await sliderTo('spray', 1.0);
  var p0 = await snap(); await ride(30, 10); var p1 = await snap();
  ck('3f. the spray slider opens spray and pressure falls (30 s)', p1.c.spray_demand_pct > 95 && p1.c.spray_valve_pct > 50 && p1.i.primary_pressure < p0.i.primary_pressure - 0.03,
     'demand ' + p1.c.spray_demand_pct + ', valve ' + p1.c.spray_valve_pct.toFixed(0) + ' %, ' + (p0.i.primary_pressure * 145.038).toFixed(0) + ' -> ' + (p1.i.primary_pressure * 145.038).toFixed(0) + ' psi');

  await fresh();
  await p.click('[data-sb-feed="auto"]'); await p.waitForTimeout(80);
  var fa = (await snap()).c.feed_coupled, offCls = await p.evaluate(function () { return document.querySelector('[data-sb-slider="feed"]').className; });
  await p.click('[data-sb-feed="man"]'); await p.waitForTimeout(80);
  var fm = await snap();
  ck('3g. feed AUTO engages the feed controller (slider greyed), MAN returns it at today\'s flow', fa === true && /\boff\b/.test(offCls) && fm.c.feed_coupled === false && Math.abs(fm.c.feed_asked_pct - 100) < 3,
     'auto ' + fa + ' [' + offCls + '], man ' + fm.c.feed_coupled + ' at ' + fm.c.feed_asked_pct);

  /* ---- 5. the reactivity strip (before section 4 trips this plant) ---- */
  await ride(5, 1);
  await p.click('#sbRxZero'); await p.waitForTimeout(80);
  var zs = await p.evaluate(function () { return [].map.call(document.querySelectorAll('#sbRx [data-rx]'), function (c) { return Math.abs(+c.getAttribute('data-v')); }); });
  var zMark = await p.evaluate(function () { var svc = RD.__dev.service(); return { h: JSON.stringify(svc.saveState().engine), t: svc.simTime }; });
  ck('5a. ZERO sets every reactivity bar to 0', zs.length === 7 && Math.max.apply(null, zs) < 1e-9, zs.map(function (v) { return v.toFixed(3); }).join(' '));
  await p.click('[data-sb-feed="auto"]');   // keep the SG in hand through the cut; the strip is the subject
  await sliderTo('load', 80 / 120);
  var lc = await snap();
  await ride(120, 10);
  var rv = await p.evaluate(function () { var o = {}; [].forEach.call(document.querySelectorAll('#sbRx [data-rx]'), function (c) { o[c.getAttribute('data-rx')] = +c.getAttribute('data-v'); }); return o; });
  var lc2 = await snap();
  ck('5b. a load cut 100 -> 80 MWe: the moderator term goes negative, Doppler positive (2 min)', Math.abs(lc.c.load_cmd_mwe - 80) < 0.6 && rv.moderator < -2 && rv.doppler > 2,
     'load ' + lc.c.load_cmd_mwe + ', MWe ' + lc2.i.mwe_output.toFixed(1) + ', mod ' + rv.moderator.toFixed(1) + ', dop ' + rv.doppler.toFixed(1) + ', net ' + rv.net.toFixed(1) + ' pcm');
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'simple_board_loadcut.png') });
  /* 5c. TRY AGAIN (#950 arcade): back to the ZERO mark through the service, and the strip starts over */
  await p.click('#sbRxRetry'); await p.waitForTimeout(150);
  var ta = await p.evaluate(function () { var svc = RD.__dev.service(); return { h: JSON.stringify(svc.saveState().engine), t: svc.simTime, cmds: window.__cmds.slice(),
    v: [].map.call(document.querySelectorAll('#sbRx [data-rx]'), function (c) { return Math.abs(+c.getAttribute('data-v')); }) }; });
  ck('5c. TRY AGAIN returns the plant to the ZERO mark bit for bit (engine save equal), through the service', ta.h === zMark.h && ta.t === zMark.t && ta.cmds.indexOf('try_again') >= 0 && ta.cmds.indexOf('set_retry_mark') >= 0,
     'equal ' + (ta.h === zMark.h) + ', t ' + ta.t + ' vs ' + zMark.t + ', load cut undone: MWe target ' + (await snap()).c.load_cmd_mwe);
  ck('5d. ...and the reactivity strip reads 0 again', ta.v.length === 7 && Math.max.apply(null, ta.v) < 1e-6, ta.v.map(function (v) { return v.toFixed(3); }).join(' '));

  /* 3i. the restart path from the board alone, from a menu start (critic round 2 L2): low power, trip, then Reset pulls the shutdown rods */
  await fresh('low_power');
  await p.click('#sbTrip'); await ride(3, 1); var r0 = await sdNow(); await p.click('#sbTrip'); await ride(4, 1); var r1 = await sdNow();
  ck('3i. board-only restart: trip, then the Reset press pulls the shutdown rods fully out in ~3 s (no warning when safe)', r0.sd === 0 && r0.ctrl === 0 && !r0.warn && r1.sd === 627 && r1.ctrl === 0 && !r1.warn, JSON.stringify([r0, r1]));
  /* 3j. the warning: trip from hot full power, PLANT -250 ppm once the rods are in -> the button warns, Reset still pulls */
  await fresh();
  await p.click('#sbTrip'); await ride(3, 1);
  await p.evaluate(function () { RD.__dev.service().engine.eng.cv.boron_ppm -= 250; });
  await ride(1, 1); var w0 = await sdNow(); await p.click('#sbTrip'); await ride(1, 1); var w1 = await sdNow(); await ride(3, 1); var w2 = await sdNow();
  ck('3j. boron too low: the trip button warns before and during the pull, and Reset pulls the shutdown rods anyway',
     /^Boron too low: pulling the shutdown rods can make power jump in a fraction of a second/.test(w0.warn || '') && /Boron too low/.test(w0.sub) && /Boron too low/.test(w1.sub) && w1.sd > 0 && w2.sd === 627,
     JSON.stringify([w0, w1.sd, w1.sub, w2.sd]));

  /* 3k. the halt dialog on the simplified plant (critic round 3): names the real cause in plain words and offers TRY AGAIN,
   * which recovers. The held state is PLANTED (the 5,000 % screen no longer halts the board route, run_pwr2_simplified 11d) —
   * the dialog is the unit under test. */
  await fresh();
  await ride(2, 1);
  await p.evaluate(function () { var e = RD.__dev.service().engine.eng; e._dead = true; e._deadWhy = 'screen: power 6123.4, fuel 1100, P 15.5'; });
  await ride(1, 1);
  var h0 = await p.evaluate(function () { var o = document.getElementById('haltOverlay'), r = document.getElementById('haltRetry');
    return { open: !o.hidden, txt: o.innerText.replace(/\s+/g, ' '), retry: !!r && !r.hidden }; });
  if (h0.retry) await p.click('#haltRetry');
  await ride(2, 1, true);
  var h1 = await p.evaluate(function () { var s = RD.__dev.service(), o = document.getElementById('haltOverlay');
    return { open: !o.hidden, dead: !!s.engine.eng._dead, held: s.assembleSnapshot().true_state.model_held === true }; });
  ck('3k. halt dialog: says power ran away faster than the model can follow (not a loss of coolant), offers Try again, and Try again recovers',
     h0.open && /power ran away faster than the model can follow/.test(h0.txt) && !/loss of coolant/.test(h0.txt) && !/cannot be continued/.test(h0.txt) &&
     h0.retry && !h1.open && !h1.dead && !h1.held,
     JSON.stringify({ open: h0.open, retry: h0.retry, after: h1, txt: h0.txt.slice(0, 160) }));

  /* ---- 4. feed to 0: the flash, the clock, the manual trip ---- */
  await fresh();
  await sliderTo('feed', 0);
  var f0 = await snap();
  var rf = await ride(55, 60, true);
  var f1 = await snap();
  var tc = await p.evaluate(function () { var b = document.getElementById('sbTrip'); return { cls: b.className, wt: b.getAttribute('data-would-trip'), title: b.title, sub: b.querySelector('.sub').textContent }; });
  ck('4a. the feed slider to 0 stops the feed through the service', f0.c.feed_asked_pct === 0 && f1.i.fw_flow < 0.05, f0.c.feed_asked_pct + ' %, fw_flow ' + f1.i.fw_flow.toFixed(3));
  ck('4b. the trip button flashes by ~47 s, naming the low-low SG level', /\blit\b/.test(tc.cls) && rf.firstWt && rf.firstWt.t < 52 && /sg_lolo_level/.test(tc.wt) && /steam generator/i.test(tc.title),
     (rf.firstWt ? rf.firstWt.t.toFixed(1) + ' s ' + rf.firstWt.ids.join(',') : 'never') + ' | ' + tc.sub);
  ck('4c. the clock drops 60x -> 1x on that edge, reason trip_limit', rf.dropWhy === 'trip_limit' && rf.firstWt && Math.abs(rf.dropAt - rf.firstWt.t) < 0.6 && rf.accNow === 1,
     rf.dropWhy + ' at ' + (rf.dropAt && rf.dropAt.toFixed(1)) + ', now ' + rf.accNow + 'x');
  ck('4d. ...and still no automatic trip', f1.t.scrammed !== true, String(f1.t.scrammed));
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'simple_board_flash.png') });
  await p.evaluate(function () { var b = document.getElementById('sbTrip'); window.__held = 0; b.focus(); b.addEventListener('click', function () { window.__held++; }); });
  for (var hk = 0; hk < 12; hk++) await p.keyboard.down('Enter'); await p.keyboard.up('Enter');
  var held = await p.evaluate(function () { return window.__held; });
  ck('4-key. Enter held down on REACTOR TRIP is one press, so it never trips and then resets', held === 1, held + ' presses');
  await ride(2, 1);
  var ft = await snap(), tcls = await p.evaluate(function () { return document.getElementById('sbTrip').className; });
  ck('4e. a press of the Reactor Trip button trips the reactor', ft.t.scrammed === true && /tripped/.test(tcls), ft.t.scrammed + ' ' + tcls);
  await p.evaluate(function () { window.__cmds = []; });
  await p.click('#sbTrip'); await ride(1, 1);
  var rs = await p.evaluate(function () { var b = document.getElementById('sbTrip'); return { big: b.querySelector('.big').textContent, sub: b.querySelector('.sub').textContent, cmds: window.__cmds.slice(), scr: RD.__dev.service().assembleSnapshot().true_state.scrammed, wt: RD.__dev.service().assembleSnapshot().rps_state.would_trip }; });
  ck('4f. tripped, the button reads RESET TRIP and sends reset_rps; with low-low SG level standing the reset is held and the caption says why', rs.big === 'RESET TRIP' && rs.cmds.indexOf('reset_rps') >= 0 && rs.scr === true && /RESET BLOCKED/.test(rs.sub) && /STEAM GENERATOR/.test(rs.sub),
     JSON.stringify(rs));

  /* L4: once tripped, a new would-trip edge does not drop the clock */
  await fresh();
  await p.click('#sbTrip'); await ride(3, 1);
  await p.evaluate(function () { RD.__dev.service().handleCommand({ action: 'primary_leak', gpm: 2000 }); });
  var r4 = await ride(60, 60, true);
  ck('4g. tripped first, a later would-trip edge does not drop the clock (critic L4)', r4.firstWt && r4.dropWhy !== 'trip_limit',
     (r4.firstWt ? 'first would-trip ' + r4.firstWt.t.toFixed(1) + ' s ' + r4.firstWt.ids.join(',') : 'no would-trip edge') + ', drop ' + r4.dropWhy);

  /* ---- 4h. the RELIEF OPEN lamp (#950 vent plus instant makeup — coordinator proposal 2026-12-16 on the
   * owner's words). Dark at power; the MSIV shut through the service lifts the SG safeties and the lamp
   * lights, naming the path it read from the instruments (HR1). ---- */
  await fresh();
  await ride(5, 10);
  var rl0 = await p.evaluate(function () { var e = document.getElementById('sbRelief'); return e ? { cls: e.className, on: e.getAttribute('data-relief') } : null; });
  await p.evaluate(function () { RD.__dev.service().handleCommand({ action: 'close_msiv' }); });
  await ride(40, 10);
  var rl1 = await p.evaluate(function () { var e = document.getElementById('sbRelief'), s = RD.__dev.service().assembleSnapshot();
    return e ? { cls: e.className, on: e.getAttribute('data-relief'), sgs: s.instruments.sg_safety_open, txt: e.textContent } : null; });
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'simple_board_relief.png') });
  ck('4h. the RELIEF OPEN lamp is dark at power', rl0 && !/\blit\b/.test(rl0.cls) && rl0.on === '', JSON.stringify(rl0));
  ck('4i. ...and lights when the MSIV is shut and the SG safeties lift (read from the instruments)', rl1 && /\blit\b/.test(rl1.cls) && /sg_safety/.test(rl1.on) && rl1.sgs === true && /RELIEF OPEN/.test(rl1.txt), JSON.stringify(rl1));

  /* 4j (critic L1): each of the four instrument keys ALONE lights the lamp's law; none lit, nothing */
  var law = await p.evaluate(function () {
    var f = RD.PwrSimpleBoard.reliefOpen, base = { porv_indicator: 'closed', safety_relief_active: false, sg_safety_open: false, adv_valve: 0 };
    function one(k, v) { var i = Object.assign({}, base); i[k] = v; return f({ instruments: i }).join(','); }
    return { none: f({ instruments: base }).join(','), porv: one('porv_indicator', 'open'), pzr: one('safety_relief_active', true),
             sg: one('sg_safety_open', true), adv: one('adv_valve', 5), advCrack: one('adv_valve', 0.5) };
  });
  ck('4j. the lamp lights on each relief channel alone (PORV indicator, PZR safety, SG safety, ADV above 1 %) and on none without one',
     law.none === '' && law.porv === 'porv' && law.pzr === 'pzr_safety' && law.sg === 'sg_safety' && law.adv === 'adv' && law.advCrack === '', JSON.stringify(law));

  /* ---- 4k. COOLANT PUMPS ON/OFF on the board (owner 2026-12-16: "The coolant pumps should have the on/off
   * controls"): OFF sends set_rcp through the service; the pump stops and loop flow coasts down rather than
   * vanishing; the panel reads the BREAKER, so it says OFF during the coastdown, and ON restarts (critic M2). ---- */
  await fresh();
  await ride(3, 10);
  var p0 = await snap();
  await p.click('[data-sb-rcp="off"]'); await p.waitForTimeout(100);
  var pc = await cmds();
  await ride(2, 1); var p2 = await snap();
  var lab2 = await p.evaluate(function () { var e = document.getElementById('sbPumps'); return e ? e.getAttribute('data-rcp') + '|' + document.querySelector('[data-sb-rcp="off"]').classList.contains('bd-active') + '|' + e.title : null; });
  await ride(60, 10); var p60 = await snap();
  ck('4k. COOLANT PUMPS OFF sends set_rcp through the service; the pump stops and loop flow coasts (2 s, then 60 s)',
     pc.indexOf('set_rcp') >= 0 && p2.i.rcp_running === false && p2.i.rcs_flow > 30 && p60.i.rcs_flow < p2.i.rcs_flow - 20,
     JSON.stringify({ cmds: pc, flow0: p0.i.rcs_flow, flow2: p2.i.rcs_flow, flow60: p60.i.rcs_flow, run: p2.i.rcp_running }));
  await p.click('[data-sb-rcp="on"]'); await ride(1, 1); var pOn = await snap();
  ck('4k2. the panel reads the breaker: OFF while the rotor still turns (2 s), with the hover; ON restarts the pump',
     /^off\|true\|Reactor coolant pumps — click to stop \/ start$/.test(lab2 || '') && p2.i.rcs_flow > 30 && pOn.i.rcp_running === true,
     JSON.stringify({ label: lab2, flow2: p2.i.rcs_flow, restarted: pOn.i.rcp_running }));

  /* ---- 4l. PRIMARY AUTO-FILL (coordinator proposal 2026-12-16 on the owner's words): OFF and ON through
   * the service; the switch reads control_state, and OFF takes the level controller out of AUTO. ---- */
  await fresh();
  await ride(2, 10);
  var af0 = await p.evaluate(function () { var e = document.getElementById('sbAutoFill'); return e ? e.getAttribute('data-autofill') + '|' + e.title.length : null; });
  await p.click('[data-sb-autofill="off"]'); await ride(1, 1);
  var afOff = await snap(), afOffD = await p.evaluate(function () { return document.getElementById('sbAutoFill').getAttribute('data-autofill'); });
  await p.click('[data-sb-autofill="on"]'); await ride(1, 1);
  var afOn = await snap(), afOnD = await p.evaluate(function () { return document.getElementById('sbAutoFill').getAttribute('data-autofill'); }), afc = await cmds();
  ck('4l. PRIMARY AUTO-FILL reads ON at start; OFF and ON go through the service; OFF takes charging out of AUTO, ON puts it back',
     /^on\|\d{2,}/.test(af0 || '') && afOff.c.primary_auto_fill === false && afOff.c.cvcs_auto === false && afOffD === 'off' &&
     afOn.c.primary_auto_fill === true && afOn.c.cvcs_auto === true && afOnD === 'on' && afc.filter(function (x) { return x === 'set_primary_auto_fill'; }).length === 2,
     JSON.stringify({ start: af0, off: [afOff.c.primary_auto_fill, afOff.c.cvcs_auto, afOffD], on: [afOn.c.primary_auto_fill, afOn.c.cvcs_auto, afOnD] }));

  /* ---- 6. the full PWR, and the profile across a plant switch ---- */
  await p.evaluate(function () { RD.__dev.switchEngine('pwr2'); RD.__dev.service().stop(); });
  await p.waitForTimeout(250);
  var fu = await p.evaluate(function () { var svc = RD.__dev.service(); return { simp: !!(svc.engine.eng && svc.engine.eng.simplified), sb: RD.PwrSimpleBoard.isMounted(), fb: RD.PwrBoard.isMounted(), dom: !!document.getElementById('simpleBoard') }; });
  ck('6a. switching to the full PWR gives a non-simplified plant on the full board', fu.simp === false && !fu.sb && fu.fb && !fu.dom, JSON.stringify(fu));
  var fo = await p.evaluate(function () { return !!document.querySelector('[data-opener-start]') && !!document.querySelector('[data-open-ckl]'); });
  ck('6a2. ...where the opener and the walkthroughs bar are offered again', fo === true, String(fo));
  var ft6 = await p.evaluate(function () { var b = document.querySelector('#tabbar [data-tab="failures"]'); return b ? (!b.hidden && b.offsetParent !== null) : null; });
  ck('6a3. ...and the Inject Failure tab is back', ft6 === true, String(ft6));
  /* 6a4 (critic round 2 LOW A): Inject Failure open on the full PWR, switch to the simplified plant, then
   * the instructor header's toggle twice (to the Instructor and back to "the tools") — the hidden pane
   * must never come back through lastToolsTab */
  await p.evaluate(function () { document.querySelector('#tabbar [data-tab="failures"]').click(); });
  await p.evaluate(function () { RD.__dev.switchEngine('pwr_simple'); }); await p.waitForTimeout(800);
  var reach = [];
  for (var ti = 0; ti < 2; ti++) {
    await p.evaluate(function () { var c = document.getElementById('instructorCard'); (c.querySelector('.persona') || c.firstElementChild).click(); });
    await p.waitForTimeout(300);
    reach.push(await p.evaluate(function () { var on = document.querySelector('#tabbar button.on'), pane = document.querySelector('.tabpane[data-pane="failures"]');
      return (on ? on.getAttribute('data-tab') : '-') + (pane.classList.contains('on') ? '+failpane' : ''); }));
  }
  ck('6a4. Inject Failure open on the full PWR, then the simplified plant: the instructor toggle never reopens it (critic round 2)',
     /* the second press must land on a real tools tab: a refused selectTab that strands the card on the
      * Instructor is the same defect wearing a different face */
     reach.indexOf('indications') >= 0 && reach.every(function (r) { return r.indexOf('failures') < 0 && r.indexOf('failpane') < 0; }), reach.join(' -> '));
  await p.evaluate(function () { RD.__dev.switchEngine('pwr2'); }); await p.waitForTimeout(800);
  var l5 = await p.evaluate(function () {
    var svc = RD.__dev.service(), Real = RD.pwr2.shell.PWR2Engine, seen = [];
    RD.BWREngine = function (o) { seen.push(o.simplified === true); return new Real(o); };
    svc.selectPlant('pwr2', 'hot_full_power', null, { simplified: true });
    var a = svc.engine.eng.simplified === true;
    svc.selectPlant('bwr', 'hot_full_power', null);           // another plant_id, no profile given
    var b = seen[0], c = svc._simplified;
    svc.selectPlant('pwr2', 'hot_full_power', null);          // and back, no profile given
    var d = svc.engine.eng.simplified === true;
    delete RD.BWREngine;
    return { a: a, bwrGotSimp: b, svcSimp: c, back: d };
  });
  ck('6b. a switch to another plant_id never carries the profile (critic L5)', l5.a === true && l5.bwrGotSimp === false && l5.svcSimp === false && l5.back === false, JSON.stringify(l5));

  /* ---- 6c. the trip button goes back to green (owner 2026-12-17: "it never goes back to green when out of that danger
   * zone. It should.") — green within limits, red past one, green again once the plant is back inside ---- */
  await fresh();
  var tb = function () { return p.evaluate(function () { var b = document.getElementById('sbTrip'), cs = getComputedStyle(b); var m = cs.backgroundColor.match(/\d+/g).map(Number);
    return { cls: b.className, sub: b.querySelector('.sub').textContent, green: m[1] > m[0] && m[1] > m[2], red: m[0] > m[1] }; }); };
  var g0 = await tb();
  await p.evaluate(function () { RD.__dev.service().handleCommand({ action: 'set_feedwater_flow', pct: 0 }); });
  await ride(55, 60, true); var g1 = await tb();
  await p.evaluate(function () { RD.__dev.service().handleCommand({ action: 'set_feedwater_flow', pct: 110 }); });
  var gWt = null; for (var gi = 0; gi < 20; gi++) { await ride(20, 10, true); gWt = (await snap()).r.would_trip || []; if (!gWt.length) break; }
  var g2 = await tb();
  ck('6c. the trip button is green within limits, red past one, and green again once the plant is back inside (feed cut, then restored)',
     /\bidle\b/.test(g0.cls) && g0.green && /within trip limits/i.test(g0.sub) && /\blit\b/.test(g1.cls) && g1.red && gWt.length === 0 && /\bidle\b/.test(g2.cls) && g2.green && /within trip limits/i.test(g2.sub),
     JSON.stringify({ start: g0, crossed: g1, after: g2, wt: gWt }));

  /* ---- 6d. the loop shows its steam, as the full board does (owner's brief, 2026-12-22) ---- */
  var g = await ctx.newPage(); g.on('pageerror', function (e) { errs.push(e.message); });
  await g.goto('file://' + path.join(R, 'ui', 'shell.html').replace(/\\/g, '/') + '?engine=pwr_simple&dev=1'); await g.waitForSelector('#mainMenuBtn'); await g.waitForTimeout(600);
  var lp6 = await g.evaluate(function () {
    var svc = RD.__dev.service(); svc.stop(); var base = svc.assembleSnapshot(), out = [], first = null;
    [0, 0.3, 0.56, 0.8, 1].forEach(function (v) {
      var s = JSON.parse(JSON.stringify(base)); s.metadata.running = false; s.true_state.primary_void_fraction = v; s.true_state.cold_leg_void_fraction = v / 2; RD.PwrSimpleBoard.render(s);
      var q = function (r) { return document.querySelector('[data-role="' + r + '"]').getAttribute('fill'); }, want = function (x, t) { return StdPipe.fluidAt('water', Math.round(t / 5) * 5, x).bore; };
      var pl = [].filter.call(document.querySelectorAll('polyline[data-dash-cyc]'), function (e) { return /^water/.test(e.__drawn || ''); }), hot = pl.filter(function (e) { return e.__drawn.indexOf('water ' + v.toFixed(2)) === 0; });
      if (!first) first = pl[0];
      out.push({ v: v, outlet: q('hot-outlet') === want(v, s.instruments.thot), inlet: q('cold-inlet') === want(v / 2, s.instruments.tcold), lines: hot.length, kept: first.isConnected });
    });
    return out; });
  var lp6e = await g.evaluate(function () {
    var base = RD.__dev.service().assembleSnapshot();
    return [100, 3].map(function (fl) { var s = JSON.parse(JSON.stringify(base)); s.metadata.running = false; s.true_state.primary_void_fraction = 0.6; s.true_state.cold_leg_void_fraction = 0.4; s.instruments.rcs_flow = fl; RD.PwrSimpleBoard.render(s);
      return [].map.call(document.querySelectorAll('[data-role="settled"], [data-role="sg-tubes-settled"]'), function (e) { return e.style.display === 'none' ? 0 : 1; }).join('') + ' ' + [].filter.call(document.querySelectorAll('[data-role="pump-mixture"] polyline[data-dash-cyc]'), function (e) { return e.__dress; }).length; }); });
  await g.close();
  ck('6e. the coolant pump, the generator bowl and its tubes show their steam: mixed with flow, in layers without it', /^0+ 1$/.test(lp6e[0]) && (lp6e[1].match(/1/g) || []).length >= 5, JSON.stringify(lp6e));
  ck('6d. the hot and cold legs, the vessel nozzles and the pipes show the same steam at 0, 30, 56, 80 and 100 %, and the pipes are not redrawn', lp6.every(function (o) { return o.outlet && o.inlet && o.lines >= 3 && o.kept; }), JSON.stringify(lp6));

  /* ---- 7. save, reload, Continue (critic H1) ---- */
  /* close the first page: it shares this context's localStorage, was switched to pwr2 in section 6, and its own 30 s
   * autosave timer overwrote q's pagehide save on a slow CI runner (run 50071967642: "saved as pwr2", t 0). */
  await p.close();
  var q = await ctx.newPage();
  q.on('pageerror', function (e) { errs.push(e.message); });
  var SURL = 'file://' + path.join(R, 'ui', 'shell.html').replace(/\\/g, '/') + '?engine=pwr_simple&dev=1';
  await q.goto(SURL); await q.waitForSelector('#mainMenuBtn'); await q.waitForTimeout(600);
  if (await q.isVisible('#missionOverlay')) { await q.keyboard.press('Escape'); await q.waitForTimeout(200); }
  await q.evaluate(function () { var svc = RD.__dev.service(); svc.stop(); svc.running = true; svc.timeAcceleration = 10; while (svc.simTime < 30) svc.tick(); svc.running = false; });
  await q.reload(); await q.waitForSelector('#mainMenuBtn'); await q.waitForTimeout(600);   // pagehide -> autosave
  var a1 = await q.evaluate(function () { try { return JSON.parse(localStorage.getItem('rd_autosave')).engine; } catch (e) { return null; } });
  await q.waitForSelector('[data-mcontinue]', { timeout: 5000 }).catch(function () {});
  var hasCont = await q.isVisible('[data-mcontinue]');
  if (hasCont) { await q.click('[data-mcontinue]'); await q.waitForTimeout(500); }
  var c1 = await q.evaluate(function () { var svc = RD.__dev.service(); return { simp: !!(svc.engine.eng && svc.engine.eng.simplified), sb: RD.PwrSimpleBoard.isMounted(), fb: RD.PwrBoard.isMounted(), t: svc.simTime }; });
  ck('7a. Continue on a saved simplified game mounts the simplified board on a simplified plant', a1 === 'pwr_simple' && hasCont && c1.simp && c1.sb && !c1.fb && c1.t >= 29, 'saved as ' + a1 + ', continue ' + hasCont + ', ' + JSON.stringify(c1));
  await q.evaluate(function () { var svc = RD.__dev.service(); svc.stop(); svc.running = true; svc.timeAcceleration = 10; var t0 = svc.simTime; while (svc.simTime < t0 + 20) svc.tick(); svc.running = false; });
  await q.reload(); await q.waitForSelector('#mainMenuBtn');
  var a2 = await q.evaluate(function () { try { return JSON.parse(localStorage.getItem('rd_autosave')).engine; } catch (e) { return null; } });
  ck('7b. ...and the next autosave still stores engine pwr_simple', a2 === 'pwr_simple', String(a2));
  await q.close();

  ck('page errors: none', errs.length === 0, errs.slice(0, 3).join(' | '));
  await br.close();
  console.log('\n' + pass + '/' + (pass + fail) + (INJ ? '  [INJECT=' + INJ + ']' : ''));
  process.exit(fail ? 1 : 0);
})().catch(function (e) {   // a throw still reports a tally: the crash counts as one failed check (critic L5)
  console.error(e); fail++; console.log('\n' + pass + '/' + (pass + fail) + (INJ ? '  [INJECT=' + INJ + ']' : '') + '  (aborted)'); process.exit(1);
});
