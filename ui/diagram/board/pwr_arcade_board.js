/* pwr_arcade_board.js — RD.PwrArcadeBoard, the ARCADE PWR board (ui/arcade.html; 2026-12-17).
 *
 * DESIGN: inbox/arcade_design/design.md revision 3 (owner-adopted 2026-12-17) and its prototype. The diagram is
 * the full board's own renderer (RD.PwrBoard) fed a cut-down copy of the full board's document (makeDoc); every
 * other part of the screen is a card in ui/arcade.html, filed into the desktop columns or the phone tabs.
 *
 * HR5: every control goes out as a service command (cmd -> SimulationService.handleCommand), in the forms the
 *      arcade engine accepts (pwr_arcade_engine.js commandInner; PWR2's `value` forms also work there).
 * HR1: every gauge, readout, lamp and diagram value reads snap.instruments (the engine's lagged gauges plus the
 *      shell's boardReadings, pwr_arcade_shell.js). Control POSITIONS (a slider's thumb) read control_state: the
 *      operator's own demand, as on the Simplified board. Nothing here reads true_state.
 * STROBING (owner reports 2026-12-15..17): nothing is re-created per paint. Every card is built once per layout
 *      and patched (textContent, a style property, an attribute) only when its value changes; the chart's lines
 *      are built once and get a new `points` attribute; alarm rows are created on first appearance and then
 *      only shown or hidden. test/verify_arcade_board_ui.js counts DOM insertions under paint lock + CPU x8.
 * RULED PLANT FACTS shown here (Blueprint/pwr_arcade_engine_spec.md §9): boron fixed (read-only on the
 *      reactivity card); fast rods (25 s stroke); the plant never trips itself — REACTOR TRIP goes red while
 *      `would_trip` lists anything and green again when it empties; xenon shown by its rod-step effect.
 */
(function () {
  'use strict';
  var RD = window.RD = window.RD || {};
  function $(id) { return document.getElementById(id); }
  var mqPhone = window.matchMedia ? window.matchMedia('(max-width: 700px)') : { matches: false, addEventListener: function () {} };
  var NS = null, CFG = null, PSI = 145.0377;
  var svc = null, last = null, reg = 'learn', booted = false, rafPending = false;
  function F(c) { return c * 9 / 5 + 32; }
  function fin(v) { return typeof v === 'number' && isFinite(v); }
  function IN(s) { return (s && s.instruments) || {}; }
  function CS(s) { return (s && s.control_state) || {}; }
  /* patch the one text node in place: `textContent =` replaces the node even when the text is the same (a re-created
   * label, the strobing class) */
  function setText(el, t) {
    if (!el) return; var f = el.firstChild;
    if (f && f.nodeType === 3 && !f.nextSibling) { if (f.nodeValue !== t) f.nodeValue = t; }
    else if (el.textContent !== t) el.textContent = t;
  }
  function setStyle(el, k, v) { if (el && el.style.getPropertyValue(k) !== v) el.style.setProperty(k, v); }
  function setCls(el, c) { if (el && el.className !== c) el.className = c; }
  function setAttr(el, k, v) { if (el && el.getAttribute(k) !== v) el.setAttribute(k, v); }
  function clock(t) { t = Math.max(0, Math.floor(t || 0)); var h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, x = t % 60; return 'T+' + (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m + ':' + (x < 10 ? '0' : '') + x; }
  function heaterCap() { return CFG.heater_prop_kW + CFG.heater_backup_kW; }

  function cmd(c) {
    var r = svc ? svc.handleCommand(c) : null;
    if (r && (r.type === 'error' || r.type === 'blocked')) scan(r.message || 'The plant did not take that command.');
    return r;
  }
  function scan(t) { setText($('scanText'), t); }

  // ------------------------------------------------------------------ the gauges
  /* Bands: trip limits are the engine's own would_trip setpoints (CFG.trip, spec §4); normal and alarm bands are
   * board display bands (this plant has no alarm table): the prototype's, centred on the engine's anchors. */
  var TILES = null;
  /* one line per gauge: what it measures (Fable taste pass 2026-12-17) */
  var HELP = { power: 'REACTOR POWER is the heat the core is making, as a percent of full.',
    tavg: 'COOLANT TEMPERATURE is the average temperature of the water going through the core.',
    press: 'COOLANT PRESSURE is the pressure of the whole coolant loop, held high so the water cannot boil.',
    pzr: 'PRESSURIZER LEVEL is how full of water the pressurizer is; the rest is steam.',
    sg: 'STEAM GENERATOR LEVEL is how much water is left in the steam generator to boil.',
    out: 'ELECTRIC OUTPUT is the electricity the generator is sending out.' };
  function tiles() {
    var T = CFG.trip, P0 = CFG.p_setpoint_mpa * PSI, Ta = F(CFG.Tavg0_c);
    return [
      { k: 'power', learn: 'REACTOR POWER', ind: 'REACTOR POWER', short: 'POWER', unit: '%', dec: 1, min: 0, max: 126, normLo: 0, normHi: 100, alarmLo: 0, alarmHi: 108, tripLo: -1, tripHi: 100 * T.hi_flux_frac,
        read: function (i) { return i.power_pct; } },
      { k: 'tavg', learn: 'COOLANT TEMPERATURE', ind: 'AVG COOLANT TEMPERATURE', short: 'COOLANT TEMP', unit: '°F', dec: 0, min: Math.round(Ta - 45), max: Math.round(Ta + 60), normLo: Math.round(Ta - 5), normHi: Math.round(Ta + 5), alarmLo: Math.round(Ta - 30), alarmHi: Math.round(Ta + 14), tripLo: -1e9, tripHi: 1e9,
        read: function (i) { return fin(i.tavg_c) ? F(i.tavg_c) : null; } },
      { k: 'press', learn: 'COOLANT PRESSURE', ind: 'PRIMARY PRESSURE', short: 'PRESSURE', unit: 'psia', dec: 0, min: 1700, max: 2420, normLo: Math.round(P0 - 25), normHi: Math.round(P0 + 25), alarmLo: Math.round(P0 - 85), alarmHi: Math.round(P0 + 65), tripLo: Math.round(T.lo_pzr_press_mpa * PSI), tripHi: Math.round(T.hi_pzr_press_mpa * PSI),
        read: function (i) { return fin(i.pressure_mpa) ? i.pressure_mpa * PSI : null; } },
      { k: 'pzr', learn: 'PRESSURIZER LEVEL', ind: 'PRESSURIZER LEVEL', short: 'PRESSURIZER', unit: '%', dec: 0, min: 0, max: 100, normLo: 57, normHi: 67, alarmLo: 42, alarmHi: 72, tripLo: -1, tripHi: 100 * T.hi_pzr_level_frac,
        read: function (i) { return i.pzr_level_pct; } },
      { k: 'sg', learn: 'STEAM GENERATOR LEVEL', ind: 'SG LEVEL (NARROW RANGE)', short: 'STEAM GEN', unit: '%', dec: 0, min: 0, max: 100, normLo: 55, normHi: 75, alarmLo: 30, alarmHi: 85, tripLo: 100 * T.sg_lolo_frac, tripHi: 101,
        read: function (i) { return i.sg_level_pct; } },
      { k: 'out', learn: 'ELECTRIC OUTPUT', ind: 'GENERATOR OUTPUT', short: 'OUTPUT', unit: 'MWe', dec: 0, min: 0, max: 110, normLo: 0, normHi: 100, alarmLo: -1, alarmHi: 104, tripLo: -1, tripHi: 1e9,
        read: function (i) { return i.mwe_output; } }
    ];
  }
  /* would_trip id -> the gauge it marks and its plain words (spec §4) */
  var TRIPS = {
    hi_pzr_press: { tile: 'press', learn: 'Coolant pressure is above 2,350 psi.', ind: 'PZR pressure high, 2,350 psia' },
    lo_pzr_press: { tile: 'press', learn: 'Coolant pressure is below 1,775 psi.', ind: 'PZR pressure low, 1,775 psia' },
    hi_flux_hi: { tile: 'power', learn: 'Reactor power is above 115 %.', ind: 'Power range high flux, 115 %' },
    lo_flow: { tile: null, learn: 'Coolant flow is below 87 %. The coolant pump is off.', ind: 'RCS low flow, 87 %' },
    hi_pzr_level: { tile: 'pzr', learn: 'Pressurizer level is above 87 %.', ind: 'PZR level high, 87 %' },
    sg_lolo_level: { tile: 'sg', learn: 'Steam generator level is below 17 %.', ind: 'SG level low-low, 17 %' },
    ot_delta_t: { tile: 'tavg', learn: 'The coolant is heating up too much across the core for this pressure and temperature.', ind: 'Overtemperature ΔT' },
    op_delta_t: { tile: 'power', learn: 'The coolant is heating up across the core by more than 115 % of normal.', ind: 'Overpower ΔT' },
    /* SI rows stay red (TRIP LIMIT): a safety injection signal trips the reactor. Ginna UFSAR ch. 6 (ADAMS ML20339A065):
     * "The low steam-line pressure setpoint is reached starting safety injection (SI) and causing a reactor trip."
     * WTSM ML11223A218 lists "c. Safety injection reactor trip" among the reactor trips. */
    si_lo_pzr_press: { tile: 'press', learn: 'Coolant pressure is below 1,715 psi, where a real plant starts emergency cooling.', ind: 'SI demand: PZR pressure low, 1,715 psia' },
    si_lo_steam_press: { tile: null, learn: 'Steam pressure is low enough that a real plant starts emergency cooling.', ind: 'SI demand: steam line pressure low' }
  };
  function tripWords(id) { var t = TRIPS[id]; return t ? t[reg === 'ind' ? 'ind' : 'learn'] : id; }

  var tileInst = {};
  function env() { return { h: RD.BoardH.h, uid: RD.BoardH.uid, StdPipe: window.StdPipe, onControl: function () {} }; }
  function buildGauges() {
    var host = $('gauges'); host.innerHTML = ''; tileInst = {};
    var phone = mqPhone.matches;
    TILES.forEach(function (t) {
      var box = document.createElement('div'); box.className = 'g-tile'; box.setAttribute('data-k', t.k);
      host.appendChild(box);
      var cfg = { id: 'g_' + t.k, label: phone ? t.short : t[reg], unit: t.unit === 'psia' && reg !== 'ind' ? 'psi' : t.unit, digits: t.dec, min: t.min, max: t.max, value: t.min, showControls: true };
      if (phone) { cfg.valueSize = 19; cfg.labelSize = 9.5; cfg.padX = 5; cfg.padY = 4; cfg.gap = 2; }
      else { cfg.valueSize = 26; cfg.labelSize = 11.5; }
      var inst = RD.BoardComps['Indicator Panel'].build(cfg, env());
      box.appendChild(inst.el); tileInst[t.k] = inst;
      box.addEventListener('click', function () { var trips = t.tripHi < 1e8 || t.tripLo > -1e8 && t.tripLo > t.min; scan((reg === 'ind' ? t.ind + '.' : HELP[t.k]) + ' On the band, green is normal, gray is off normal but fine, yellow is an alarm' + (trips ? ', red is where a real plant would trip.' : '.')); });
    });
  }
  function paintGauges(s, marks) {
    var i = IN(s), t = (s.metadata && s.metadata.sim_time) || 0, phone = mqPhone.matches;
    TILES.forEach(function (d) {
      var inst = tileInst[d.k]; if (!inst) return;
      var v = d.read(i), lim = marks[d.k];
      inst.update({ value: fin(v) ? v : d.min, unit: d.unit === '%' ? null : (d.unit === 'psia' && reg !== 'ind' ? 'psi' : d.unit), decimals: d.dec, t: t, speed: 1, fine: null, unitKey: 'US',
        min: d.min, max: d.max, normLo: d.normLo, normHi: d.normHi, alarmLo: d.alarmLo, alarmHi: d.alarmHi, tripLo: d.tripLo, tripHi: d.tripHi,
        note: lim ? (phone ? 'TRIP' : 'TRIP LIMIT') : '', noteKind: 'trip' });
    });
  }

  // ------------------------------------------------------------------ the diagram
  var KEEP = ['reactorVessel', 'pressurizer', 'steamGenerator', 'imrobpq4a70', 'turbineGenerator', 'imrr45syy4v', 'imrprmm4u5q',
    'condenser', 'coolingTower', 'imrobph7xrq', 'ims2kt7fu64', 'imsgu024ehh'];   // ONE feed pump (owner, 2026-12-17)
  var SPRAY_TEE = 'sprayTee', FULL = null, FEED_C = 219;   // the feed pipe's temperature, and the feed ring's
  function makeDoc(phone) {
    var byId = {}; FULL.items.forEach(function (it) { byId[it.id] = it; });
    var items = KEEP.map(function (id) {
      var it = JSON.parse(JSON.stringify(byId[id]));
      if (it.comp === 'Pump') it.showControls = false;
      if (id === 'turbineGenerator') it.top = 203;   // its steam inlet on the main steam line (y 230), as on the full board
      // the shaft is the tile's centre; the outlet leaves along the casing's edge (comp_pump.js): the feed pump's off the bottom,
      // the coolant pump's off the top, on the cold leg's line. The coolant pump's inlet faces the steam generator, as on the full board.
      if (id === 'imrobph7xrq') { it.left = 1287; it.top = 435; it.width = 60; it.height = 60; it.suctionAngle = 270; it.dischargeAngle = 180; }
      if (id === 'imrobpq4a70') { it.left = 930; it.top = 564; it.width = 80; it.height = 52; it.suctionAngle = 0; it.dischargeAngle = 180; it.mirror = true; }
      return it;
    });
    var tee = JSON.parse(JSON.stringify(byId.ims2kt7fu64));     // the surge tee's art, re-used for the spray take-off
    tee.id = SPRAY_TEE; tee.left = 780; tee.top = 560; tee.branchSize = 'small'; tee.temp = 288; tee.legA = 'out'; tee.legB = 'in'; tee.legC = 'out';
    items.push(tee);
    var fs = phone ? 30 : 13, vs = phone ? 34 : 16;
    function text(id, x, y, learn, ind, o) { items.push(Object.assign({ id: id, kind: 'text', left: x, top: y, text: reg === 'ind' ? ind : learn, color: '#7f96a8', fontSize: fs, weight: 600 }, o || {})); }
    function value(id, xRight, y, unit, col) { items.push({ id: id, kind: 'value', left: xRight, top: y, value: '0', unit: unit, color: col || '#5aad7c', fontSize: vs, rAnchor: true }); }
    if (!phone) {
      text('t_rx', 575, 733, 'REACTOR', 'REACTOR VESSEL');
      text('t_pzr', 795, 166, 'PRESSURIZER', 'PRESSURIZER');
      text('t_sg', 962, 166, 'STEAM GENERATOR', 'STEAM GENERATOR');
      text('t_tg', 1292, 166, 'TURBINE + GENERATOR', 'TURBINE-GENERATOR');
      text('t_cd', 1200, 302, 'CONDENSER', 'CONDENSER');
      text('t_fp', 1270, 516, 'FEED PUMP', 'MAIN FEED PUMP');
      /* the hot reading stands left of the spray pipe (x 795), its name above it; the pipe ran through its digits */
      text('t_hot', 734, 480, 'hot', 'T-hot', { color: '#d47622' });
      text('t_cold', 722, 596, 'cold', 'T-cold', { color: '#38a84e' });
      text('t_du', 1108, 262, 'STEAM\nDUMP', 'STEAM\nDUMP', { fontSize: 11 });
      text('t_stp', reg === 'ind' ? 1076 : 1096, 196, 'steam', 'SG press', { fontSize: 11 });
      value('v_hot', 786, 497, '°F', '#c7d6e0'); value('v_cold', 822, 593, '°F', '#c7d6e0');
      value('v_dump', 1156, 296, '%'); value('v_stp', 1218, 193, reg === 'ind' ? 'psia' : 'psi', '#c7d6e0');
      value('v_sub', 716, 733, '°F', '#c7d6e0'); text('t_sub', 716, 733, 'to boiling', 'subcooled', { color: '#55636e' });
    } else {
      text('t_du', 1070, 300, 'DUMP', 'DUMP', { fontSize: 24 }); value('v_dump', 1150, 328, '%');
    }
    var W = 'water', S = 'steam';
    function pipe(id, from, to, phase, temp, size, wp, dir) { return { id: id, from: from, to: to, phase: phase, temp: temp, size: size, waypoints: wp || [], flowDir: dir }; }
    var pipes = [
      pipe('p_hot1', 'ims2kt7fu64/a', 'reactorVessel/hot-out', W, 321, 'large', [], 'rev'),
      pipe('p_hot2', 'steamGenerator/hot-in', 'ims2kt7fu64/b', W, 321, 'large'),
      pipe('p_surge', 'ims2kt7fu64/c', 'pressurizer/surge', W, 330, 'medium'),
      pipe('p_cold1', 'steamGenerator/cold-out', 'imrobpq4a70/suction', W, 288, 'large', [[1071, 590]]),
      pipe('p_cold2', 'imrobpq4a70/discharge', SPRAY_TEE + '/b', W, 288, 'large'),
      pipe('p_cold3', SPRAY_TEE + '/a', 'reactorVessel/cold-in', W, 288, 'large'),
      pipe('p_spray', 'pressurizer/spray-in', SPRAY_TEE + '/c', W, 288, 'small', [[795, 295]]),
      pipe('p_st1', 'steamGenerator/steam-out', 'imsgu024ehh/a', S, 272, 'medium', [[1045, 230]]),
      pipe('p_st2', 'imsgu024ehh/b', 'imrr45syy4v/a', S, 272, 'medium'),
      pipe('p_st3', 'imrr45syy4v/b', 'turbineGenerator/steam-in', S, 220, 'medium'),
      pipe('p_du1', 'imsgu024ehh/c', 'imrprmm4u5q/a', S, 272, 'medium'),
      pipe('p_du2', 'imrprmm4u5q/b', 'condenser/bypass-in', S, 272, 'medium', [[1190, 355]]),
      pipe('p_ex', 'turbineGenerator/exhaust-out', 'condenser/steam-in', S, 60, 'medium', [[1364, 300], [1343, 300]]),
      pipe('p_cd1', 'condenser/condensate-out', 'imrobph7xrq/suction', W, 45, 'medium'),
      pipe('p_fw', 'imrobph7xrq/discharge', 'steamGenerator/fw-in', W, FEED_C, 'medium', [[1190, 483], [1190, 395]]),
      pipe('p_cw1', 'condenser/cw-supply', 'coolingTower/cold-out', W, 30, 'small'),
      pipe('p_cw2', 'condenser/cw-return', 'coolingTower/hot-in', W, 42, 'small')
    ];
    return { grid: FULL.grid, items: items, pipes: pipes };
  }

  function tsatP(mpa) { return NS.water && fin(mpa) && mpa > 0.1 ? NS.water.tsatPri(mpa, 340) : 344; }
  function tsatS(mpa) { return NS.water && fin(mpa) && mpa > 0.1 ? NS.water.tsatSec(mpa) : 280; }
  function rodGroup(s, id) { var g = CS(s).rod_groups || []; for (var k = 0; k < g.length; k++) if (g[k].id === id) return g[k]; return null; }
  /* steam in the hot leg, as drawn. The arcade plant publishes no steam fraction, only how much of the core is covered: the hot
   * leg leaves above the core, so it empties as the core starts to show. ONE number for the vessel's outlet, the hot-leg and surge
   * pipes and the steam generator, eased as the full board's is (std_pipe easer). */
  var steamSeen = { snap: null, t: null, v: 0, ease: null };
  function loopSteam(s) {
    if (steamSeen.snap === s) return steamSeen.v;
    var lv = IN(s).core_level_pct, t = (s.metadata && s.metadata.sim_time) || 0, first = !steamSeen.ease;
    if (first) steamSeen.ease = window.StdPipe.easer();
    steamSeen.v = steamSeen.ease('hot', fin(lv) ? Math.max(0, Math.min(1, (100 - lv) / 10)) : 0, first || t < steamSeen.t);
    steamSeen.snap = s; steamSeen.t = t;
    return steamSeen.v;
  }
  /* the component props the full board's components take, built from instruments only (HR1) */
  // the pipes that run together (std_pipe setFlowSpeed), named as on the full board: the steam and turbine lines' wisps are the stronger ones
  var PIPE_SYS = { p_hot1: 'primary', p_hot2: 'primary', p_surge: 'surge', p_cold1: 'primary', p_cold2: 'primary', p_cold3: 'primary', p_spray: 'spray',
    p_st1: 'steam', p_st2: 'turbine', p_st3: 'turbine', p_ex: 'exhaust', p_du1: 'dump', p_du2: 'dump', p_cd1: 'feed', p_fw: 'feed', p_cw1: 'circ', p_cw2: 'circ' };
  // how far the loop has settled: the full board's own 15 % and 5 % of flow
  function loopStill(i) { return fin(i.flow_pct) ? Math.max(0, Math.min(1, (15 - i.flow_pct) / 10)) : 0; }
  var DRIVER = {
    suppressBuiltInControls: function () { return true; },
    compProps: function (item, s) {
      var i = IN(s), pw = fin(i.power_pct) ? i.power_pct : 0, flow = fin(i.flow_pct) ? i.flow_pct : 100;
      var thot = i.thot_c, tcold = i.tcold_c, tst = tsatS(i.steam_pressure_mpa), mwe = i.mwe_output || 0, dump = i.dump_pct || 0;
      var cs = i.core_state || 'covered', sd = rodGroup(s, 'shutdown');
      switch (item.id) {
        case 'reactorVessel': return { regFrac: (i.rod_steps || 0) / 627, shutFrac: sd ? sd.position_steps / sd.max_steps : 1, power: pw / 100,
          coreInv: fin(i.core_level_pct) ? i.core_level_pct : 100, boil: 0, tcold: tcold, thot: thot, glow: pw > 2, showFlow: true, cladC: thot, oxFrac: 0,
          damaged: cs === 'damaged' || cs === 'melted', melted: cs === 'melted', froth: false, hotVoid: loopSteam(s), speed: Math.max(0.05, flow / 100) };
        case 'pressurizer': { var hk = fin(i.heater_kw) ? i.heater_kw : 0;
          return { level: i.pzr_level_pct, normLo: 57, normHi: 67, heaterPower: 100 * hk / heaterCap(), heaterElevPct: [5, 15], heaterOn: hk > 0.5,
            spray: (i.spray_valve_pct || 0) > 0.5, temp: tsatP(i.pressure_mpa), sprayTemp: tcold, glow: true, showFlow: true }; }
        case 'steamGenerator': return { power: i.core_heat_pct, level: (i.sg_level_pct || 0) * 0.91, narrowLevel: i.sg_level_pct, boil: Math.min(100, (i.steam_flow_pct || 0) * 0.85),
          temp: tst, thot: thot, tcold: tcold, showFlow: true, glow: true, hotVoid: loopSteam(s), coldVoid: 0, strat: loopStill(i), feedC: FEED_C };
        case 'imrobpq4a70': return { running: i.rcp_running === true, speed: i.rcp_running ? 1 : Math.max(0, flow / 100 - 0.2), temp: tcold, cavitating: false, shake: 0, contents: 'water' };
        case 'imrr45syy4v': return { openFrac: (i.governor_pct || 0) / 100, contents: 'steam', temp: tst, flow: mwe > 0.5, disabled: false, speed: mwe / 100, sys: 'turbine' };
        case 'imrprmm4u5q': return { openFrac: dump / 100, contents: 'steam', temp: tst, flow: dump > 0.5, disabled: false, speed: dump > 0.5 ? 0.3 + dump / 100 : 0, sys: 'dump' };
        case 'turbineGenerator': return { flowFrac: mwe / 100, rpmFrac: mwe > 0.5 ? 1 : 0.3 };
        case 'condenser': return { steamLoad: i.steam_flow_pct || 0, hotwellLevel: 50, coolingFlow: 80, temp: 45, vacuumInHg: 27.8 };
        case 'coolingTower': return { heatFrac: Math.min(1, (i.steam_flow_pct || 0) / 100), coolingFlow: 80 };
        case 'imrobph7xrq': { var fsp = (i.feed_flow_pct || 0) / 100; return { running: fsp > 0.005, speed: fsp, temp: 219 }; }
        case 'ims2kt7fu64': return { temp: thot, contents: 'water', flowing: true, speed: 1 };
        case 'imsgu024ehh': return { temp: tst, contents: 'steam', flowing: true, speed: 1, legB: 'out', legC: dump > 0.5 ? 'out' : 'off' };
        case SPRAY_TEE: return { temp: tcold, contents: 'water', flowing: true, speed: 1, legC: (i.spray_valve_pct || 0) > 0.5 ? 'out' : 'off' };
      }
      return null;
    },
    valueFor: function (item, s) {
      var i = IN(s);
      switch (item.id) {
        case 'v_hot': return fin(i.thot_c) ? String(Math.round(F(i.thot_c))) : '—';
        case 'v_cold': return fin(i.tcold_c) ? String(Math.round(F(i.tcold_c))) : '—';
        case 'v_dump': { var d = Math.round(i.dump_pct || 0); return { text: String(d), color: d > 0 ? '#ffd166' : '#5aad7c' }; }
        case 'v_stp': return fin(i.steam_pressure_mpa) ? String(Math.round(i.steam_pressure_mpa * PSI)) : '—';
        case 'v_sub': { var m = i.subcool_margin_c; return fin(m) ? { text: String(Math.round(m * 9 / 5)), color: m * 9 / 5 < 20 ? '#ff6a4d' : '#c7d6e0' } : '—'; }   // a difference: x9/5, no offset
      }
      return null;
    },
    pipeFlow: function (id, s) {
      var i = IN(s), st = i.steam_flow_pct || 0, du = (i.dump_pct || 0) * CFG.dump_capacity, tu = Math.max(0, st - du);
      var f = { p_st2: tu, p_st3: tu, p_ex: tu, p_du1: du, p_du2: du, p_fw: i.feed_flow_pct || 0, p_cd1: i.feed_flow_pct || 0, p_st1: st,
        p_spray: i.spray_valve_pct || 0 }[id];
      if (f == null) f = fin(i.flow_pct) ? i.flow_pct : 100;
      var hot = id === 'p_hot1' || id === 'p_hot2' || id === 'p_surge';
      return { active: f > 0.5, speed: Math.max(0.05, f / 100), dir: 1, sys: PIPE_SYS[id], v: hot ? loopSteam(s) : 0, strat: hot ? loopStill(i) : 0 };
    },
    pipeTemp: function (id, s) {
      var i = IN(s);
      return { p_hot1: i.thot_c, p_hot2: i.thot_c, p_surge: i.thot_c, p_cold1: i.tcold_c, p_cold2: i.tcold_c, p_cold3: i.tcold_c, p_spray: i.tcold_c }[id] ||
        (/^p_(st|du)/.test(id) ? tsatS(i.steam_pressure_mpa) : null);
    }
  };
  function mountBoard() {
    RD.PwrBoardDriver = DRIVER; steamSeen.ease = null;
    window.RD_PWR_BOARD_DOC = makeDoc(mqPhone.matches);
    RD.PwrBoard.mount($('boardHost'), {});
    if (last) RD.PwrBoard.render(last);
    setTimeout(placeOverlay, 300);
  }

  /* In-diagram cards (desktop): pinned to world coordinates beside their component, drawn at screen size. */
  var PINS = { 'card-pzr': { x: 536, y: 186, w: 248 }, 'card-rcp': { x: 850, y: 628, w: 270 } };
  function placeOverlay() {
    var st = document.querySelector('#boardHost .pwr-board-stage'); if (!st) return;
    var m = /translate\(([-\d.]+)px,\s*([-\d.]+)px\)\s*scale\(([-\d.]+)\)/.exec(st.style.transform || ''); if (!m) return;
    var ox = +m[1], oy = +m[2], sc = +m[3];
    Object.keys(PINS).forEach(function (id) {
      var el = $(id), p = PINS[id]; if (!el || el.parentNode !== $('dgOverlay')) return;
      el.style.left = (ox + p.x * sc) + 'px'; el.style.top = (oy + p.y * sc) + 'px'; el.style.width = Math.max(214, p.w * sc) + 'px';
    });
  }

  // ------------------------------------------------------------------ layout
  var HOME = {
    desk: { colL: ['card-trip', 'card-rods', 'card-xenon', 'card-react'], dgOverlay: ['card-pzr', 'card-rcp'], colR: ['card-load', 'card-heat', 'card-feed', 'card-alarms'], bottom: ['card-chart'] },
    phone: { 'tab-reactor': ['card-rods', 'card-xenon'], 'tab-coolant': ['card-pzr', 'card-rcp'], 'tab-steam': ['card-load', 'card-heat', 'card-feed'], 'tab-trend': ['card-chart', 'card-react', 'card-alarms'], dockTrip: ['card-trip'] }
  };
  function fileCards() {
    var map = mqPhone.matches ? HOME.phone : HOME.desk;
    Object.keys(map).forEach(function (host) { map[host].forEach(function (id) { var el = $(id); el.style.left = el.style.top = el.style.width = ''; $(host).appendChild(el); }); });
  }
  function pickTab(t) {
    Array.prototype.forEach.call(document.querySelectorAll('#tabs button, #dgZones button'), function (b) { b.classList.toggle('on', b.getAttribute('data-tab') === t); });
    Array.prototype.forEach.call(document.querySelectorAll('.tabpane'), function (p) { p.classList.toggle('on', p.id === 'tab-' + t); });
  }

  // ------------------------------------------------------------------ sliders
  /* One slider rule everywhere: the thumb is what you asked for (control_state), the green tick is what the plant
   * is doing (an instrument). Drag or tap to set: sent ON RELEASE; arrow keys step and send each press. A sent value
   * holds the thumb until control_state agrees (or 2.5 s), so the thumb never jumps back while the command lands. */
  var SL = {
    rods:  { id: 'slRods', step: 1, big: 10, tol: 0.5,
             get: function (s) { var g = rodGroup(s, 'control'); return g ? g.target_steps : null; },
             tick: function (s) { return IN(s).rod_steps; },
             send: function (v) { cmd({ action: 'set_rod_target', group_id: 'control', steps: v }); } },
    load:  { id: 'slLoad', step: 1, big: 10, tol: 0.5,
             get: function (s) { return CS(s).load_target_mwe; }, tick: function (s) { return IN(s).mwe_output; },
             send: function (v) { cmd({ action: 'set_load_target', mwe: v }); } },
    heat:  { id: 'slHeat', step: 1, big: 10, tol: 0.5,
             get: function (s) { var c = CS(s); return c.heater_auto ? 100 * (IN(s).heater_kw || 0) / heaterCap() : c.heater_pct; },
             tick: function (s) { return 100 * (IN(s).heater_kw || 0) / heaterCap(); },
             send: function (v) { cmd({ action: 'set_heater', power_pct: v }); } },
    spray: { id: 'slSpray', step: 1, big: 10, tol: 0.5,
             get: function (s) { var c = CS(s); return c.spray_auto ? IN(s).spray_valve_pct : c.spray_pct; }, tick: null,
             send: function (v) { cmd({ action: 'set_spray', pct: v }); } },
    feed:  { id: 'slFeed', step: 1, big: 10, tol: 0.5,
             get: function (s) { var c = CS(s); return c.feed_auto ? IN(s).feed_flow_pct : c.feed_pct; }, tick: function (s) { return IN(s).steam_flow_pct; },
             auto: function (s) { return CS(s).feed_auto === true; },
             send: function (v) { cmd({ action: 'set_feedwater_flow', pct: v }); } }
  };
  var sliders = {};
  function buildSlider(key) {
    var sp = SL[key], el = $(sp.id), tr = el.querySelector('.sl-track'), out = $(el.getAttribute('data-out'));
    var min = +el.getAttribute('data-min'), max = +el.getAttribute('data-max'), drag = null, held = null, cur = null, lastV = null, lastT = null;
    function clamp(v) { return Math.max(min, Math.min(max, Math.round(v / sp.step) * sp.step)); }
    function draw(v) { if (v === lastV) return; lastV = v; setStyle(el, '--v', ((v - min) / (max - min) * 100).toFixed(2) + '%'); setText(out, String(Math.round(v))); setAttr(tr, 'aria-valuenow', String(Math.round(v))); }
    function at(e) { var r = tr.getBoundingClientRect(); return clamp(min + (max - min) * Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(1, r.width)))); }
    function commit(v) { held = { v: v, t: Date.now() }; draw(v); sp.send(v); }
    tr.addEventListener('pointerdown', function (e) { e.preventDefault(); try { tr.setPointerCapture(e.pointerId); } catch (x) { /* synthetic */ } drag = at(e); draw(drag); });
    tr.addEventListener('pointermove', function (e) { if (drag == null) return; drag = at(e); draw(drag); });
    function end() { if (drag == null) return; var v = drag; drag = null; commit(v); }
    tr.addEventListener('pointerup', end); tr.addEventListener('pointercancel', end);
    tr.addEventListener('keydown', function (e) {
      var base = held ? held.v : (cur != null ? cur : min), k = e.key;
      var v = k === 'ArrowRight' || k === 'ArrowUp' ? base + sp.step : k === 'ArrowLeft' || k === 'ArrowDown' ? base - sp.step : k === 'PageUp' ? base + sp.big : k === 'PageDown' ? base - sp.big : null;
      if (v == null) return; e.preventDefault(); commit(clamp(v));
    });
    return {
      update: function (s) {
        var v = sp.get(s); cur = fin(v) ? v : null;
        if (held && ((cur != null && Math.abs(cur - held.v) <= sp.tol) || Date.now() - held.t > 2500)) held = null;
        if (drag == null) draw(held ? held.v : (cur != null ? Math.round(cur) : min));
        if (sp.tick) { var t = sp.tick(s); if (fin(t)) { t = Math.max(min, Math.min(max, t)); if (lastT == null || Math.abs(t - lastT) > (max - min) * 0.001) { lastT = t; setStyle(el, '--t', ((t - min) / (max - min) * 100).toFixed(2) + '%'); } } }
        if (sp.auto) el.classList.toggle('auto', sp.auto(s));
      },
      set: function (v) { commit(clamp(v)); }   // test seam: the same commit path a player's release takes
    };
  }

  // ------------------------------------------------------------------ cards
  function paintTrip(s, wt) {
    var i = IN(s), tripped = i.rps_scrammed === true, lit = wt.length > 0 && !tripped, b = $('tripBtn');
    var was = b.className;
    setCls(b, 'bd-scram ' + (tripped ? 'fired' : lit ? 'limit' : 'idle'));
    if (b.className !== was && window.StdPipe && window.StdPipe.syncAlarmFlashes) Promise.resolve().then(window.StdPipe.syncAlarmFlashes);   // a new flash joins the one flasher
    setAttr(b, 'data-would-trip', wt.join(','));
    setText(b.querySelector('.t-main'), tripped ? 'TRIPPED' : 'REACTOR TRIP');
    setText(b.querySelector('.t-sub'), tripped ? 'PRESS TO RESET' : lit ? 'PAST A TRIP LIMIT' : 'WITHIN TRIP LIMITS');
    var why = lit ? tripWords(wt[0]) + (wt.length > 1 ? ' (+' + (wt.length - 1) + ' more)' : '') + (reg === 'ind' ? '' : ' A real plant would have tripped.') : '';
    setText($('tripWhy'), why);
    if (lit && mqPhone.matches && why !== lastWhy) scan(why);
    lastWhy = why;
    $('reliefLamp').classList.toggle('on', i.relief_open === true);
  }
  var lastWhy = '';

  function paintXenon(s) {
    var i = IN(s), x = i.xenon_effect; if (!x) return;
    var st = x.rod_steps_equiv, n = Math.round(Math.abs(st)), ind = reg === 'ind';
    var lead = n < 1 ? 'no pull on power right now' : (st < 0 ? 'holding back ' : 'giving back ') + n + ' rod step' + (n === 1 ? '' : 's') + (x.rod_steps_clamped ? ' or more' : '');
    if (ind) lead += ' (' + (x.xenon_change_pcm > 0 ? '+' : x.xenon_change_pcm < 0 ? '−' : '') + Math.abs(Math.round(x.xenon_change_pcm)) + ' pcm)';
    setText($('xeLead'), lead);
    var pm = x.rod_steps_per_min, apm = Math.abs(pm), cue, cls;
    if (apm < 0.5) { cue = 'steady'; cls = 'xe-steady'; }
    else if (x.rate_pcm_s < 0) { cue = '▲ building, about ' + Math.round(apm) + ' step' + (Math.round(apm) === 1 ? '' : 's') + ' a minute'; cls = 'xe-build'; }
    else { cue = '▼ burning out, about ' + Math.round(apm) + ' step' + (Math.round(apm) === 1 ? '' : 's') + ' a minute'; cls = 'xe-burn'; }
    setText($('xeCue'), cue); setCls($('xeCue'), cls);
    setText($('xePcm'), ind ? (x.rate_pcm_s >= 0 ? '+' : '−') + Math.abs(x.rate_pcm_s * 60).toFixed(0) + ' pcm/min' : '');
    setText($('xeHint'), 'rod steps');
    setAttr($('card-xenon'), 'title', 'Xenon is at ' + Math.round(i.xenon_pct_eq || 0) + ' % of its steady full-power amount.');
    // forecast, as the change from the last steady state; the curve runs to the peak and past it
    var fc = x.forecast_pcm || [], ref = x.xenon_ref_pcm, mx = 20, k;
    for (k = 0; k < fc.length; k++) mx = Math.max(mx, Math.abs(fc[k] - ref));
    var pts = [], W = 200, H = 36, N = Math.max(1, fc.length - 1);
    for (k = 0; k < fc.length; k++) pts.push((k / N * W).toFixed(1) + ',' + (H / 2 - (fc[k] - ref) / mx * (H / 2 - 2) * -1).toFixed(1));
    setAttr($('xeLine'), 'points', pts.join(' '));
    var span = (x.forecast_dt_s || 0) * N, pk = x.forecast_peak_s, ahead = pk > 0 && pk < span * 0.98 && fc.length > 0 && Math.abs(x.forecast_peak_pcm - fc[0]) > 2;   // a real peak, not rounding on a flat line
    setAttr($('xePeak'), 'cx', ahead ? (pk / span * W).toFixed(1) : '-10');
    setAttr($('xePeak'), 'cy', ahead ? (H / 2 + (x.forecast_peak_pcm - ref) / mx * (H / 2 - 2)).toFixed(1) : '-10');
    /* PLANT minutes (sim_time): equal to wall minutes at 1x, a tenth of them at 10x. Xenon runs 60x, so a plant minute is a real-plant hour */
    setText($('xePeakTxt'), ahead ? 'peak in about ' + Math.max(1, Math.round(pk / 60)) + ' min' : '');
    setText($('xeEnd'), '+' + Math.round(span / 60) + ' min');
  }

  var RX = [['rods', 'Rods', 'Rods'], ['xenon', 'Xenon', 'Xenon'], ['moderator', 'Coolant temp', 'Moderator'], ['doppler', 'Fuel temp', 'Doppler'], ['net', 'All together', 'Net']];
  var rxRows = null, rxMark = null, rxMarkT = null;
  function buildRx() {
    var host = $('rx'); host.innerHTML = ''; rxRows = {};
    RX.forEach(function (r) {
      var row = document.createElement('div'); row.className = 'rx-row' + (r[0] === 'net' ? ' rx-net' : '');
      row.innerHTML = '<span></span><div class="rx-bar"><i></i></div><b>0</b>';
      host.appendChild(row);
      rxRows[r[0]] = { row: row, name: row.firstChild, bar: row.querySelector('i'), val: row.querySelector('b') };
      setText(rxRows[r[0]].name, r[reg === 'ind' ? 2 : 1]);
    });
  }
  function paintRx(s) {
    var i = IN(s), t = i.reactivity_terms_pcm, x = i.xenon_effect; if (!t || !rxRows) return;
    /* "since the plant was last steady": the engine's own steady detector re-latches the xenon reference while the
     * plant is steady; the board takes its mark at the same instants */
    var refT = x ? x.xenon_ref_t : 0;
    if (!rxMark || refT !== rxMarkT) { rxMark = { rods: t.rods, xenon: t.xenon, moderator: t.moderator, doppler: t.doppler }; rxMarkT = refT; }
    var net = 0, d = {};
    ['rods', 'xenon', 'moderator', 'doppler'].forEach(function (k) { d[k] = (t[k] || 0) - (rxMark[k] || 0); net += d[k]; });
    d.net = net;
    var mx = 0; Object.keys(d).forEach(function (k) { mx = Math.max(mx, Math.abs(d[k])); });
    var FS = mx <= 50 ? 50 : mx <= 120 ? 120 : mx <= 250 ? 250 : mx <= 500 ? 500 : Math.ceil(mx / 1000) * 1000;
    RX.forEach(function (r) {
      var v = d[r[0]], q = rxRows[r[0]], rv = Math.round(v);
      setCls(q.bar, v >= 0 ? 'up' : 'dn');
      setStyle(q.bar, 'width', Math.min(50, Math.abs(v) / FS * 50).toFixed(1) + '%');
      setText(q.val, (rv > 0 ? '+' : rv < 0 ? '−' : '') + Math.abs(rv));
    });
    setText($('boronVal'), fin(i.boron_ppm) ? Math.round(i.boron_ppm) + ' ppm' : '—');
  }

  function paintHeat(s) {
    var i = IN(s), rx = Math.max(0, i.core_heat_pct || 0), st = Math.max(0, i.steam_flow_pct || 0), du = Math.max(0, (i.dump_pct || 0) * CFG.dump_capacity), tu = Math.max(0, st - du), net = rx - st;
    setStyle($('hbRx'), 'width', Math.min(100, rx / 1.2).toFixed(1) + '%'); setStyle($('hbTu'), 'width', Math.min(100, tu / 1.2).toFixed(1) + '%'); setStyle($('hbDu'), 'width', Math.min(100, du / 1.2).toFixed(1) + '%');
    setText($('hvRx'), String(Math.round(rx))); setText($('hvSt'), String(Math.round(st))); setText($('hvTu'), String(Math.round(tu))); setText($('hvDu'), String(Math.round(du)));
    var n = $('heatNet'); setCls(n, 'heat-net' + (net > 1.5 ? ' hot' : net < -1.5 ? ' cold' : ''));
    setText(n, net > 1.5 ? 'coolant heating up' : net < -1.5 ? 'coolant cooling down' : 'in balance');
  }

  function paintSegs(s) {
    var i = IN(s), c = CS(s);
    Array.prototype.forEach.call(document.querySelectorAll('#segRcp button'), function (b) { b.classList.toggle('bd-active', (b.getAttribute('data-rcp') === 'on') === (i.rcp_running === true)); });
    Array.prototype.forEach.call(document.querySelectorAll('#segFeed button'), function (b) { b.classList.toggle('bd-active', (b.getAttribute('data-feed') === 'auto') === (c.feed_auto === true)); });
    setText($('steamVal'), String(Math.round(i.steam_flow_pct || 0)));
  }

  // ---- alarms: gauge alarm bands (yellow) and standing trip demands (red); rows built once, then shown/hidden
  var alarmEls = {};
  function sentence(u) { u = u.toLowerCase(); return u.charAt(0).toUpperCase() + u.slice(1); }
  function alarmRow(key, cls, text) {
    var a = alarmEls[key];
    if (!a) { a = document.createElement('div'); a.className = 'alarm ' + cls; a.setAttribute('data-alarm', key); $('alarms').appendChild(a); alarmEls[key] = a; }
    setText(a, text); a.hidden = false; return a;
  }
  function paintAlarms(s, wt) {
    var i = IN(s), on = {}, ind = reg === 'ind';
    wt.forEach(function (id) { on['t_' + id] = 1; alarmRow('t_' + id, 'crit', (ind ? 'TRIP DEMAND: ' : 'TRIP LIMIT: ') + tripWords(id)); });
    TILES.forEach(function (d) {
      var v = d.read(i); if (!fin(v)) return;
      if (v > d.alarmHi) { on['h_' + d.k] = 1; alarmRow('h_' + d.k, 'warn', ind ? d.ind + ' HIGH' : sentence(d.learn) + ' is high'); }
      else if (v < d.alarmLo) { on['l_' + d.k] = 1; alarmRow('l_' + d.k, 'warn', ind ? d.ind + ' LOW' : sentence(d.learn) + ' is low'); }
    });
    if (fin(i.core_level_pct) && i.core_level_pct < 99.5) { on.core = 1; alarmRow('core', 'crit', ind ? 'VESSEL LEVEL: CORE UNCOVERED' : 'The top of the core is out of the water'); }   // the core_level_pct instrument
    if (i.pzr_solid) { on.solid = 1; alarmRow('solid', 'warn', ind ? 'PZR SOLID' : 'The pressurizer is completely full of water'); }
    var n = 0;
    Object.keys(alarmEls).forEach(function (k) { var vis = !!on[k]; if (alarmEls[k].hidden === vis) alarmEls[k].hidden = !vis; if (vis) n++; });
    $('alarmNone').hidden = n > 0;
    setText($('alarmCount'), String(n));
  }

  // ---- strip chart: one ring of instrument samples; lines built once, points patched
  var LINES = [['power', '#74dc9c', 'Power'], ['tavg', '#fb923c', 'Coolant temp'], ['press', '#67e8f9', 'Pressure'], ['sg', '#c9d15a', 'SG level'], ['out', '#9fb3c4', 'Output']];
  var chartBuf = [], chartWin = 300, chartLines = null, chartDrawnAt = 0;
  function buildChart() {
    var svg = $('chart'), NSV = 'http://www.w3.org/2000/svg', lane = 120 / LINES.length;
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    chartLines = LINES.map(function (L, li) {
      var g = document.createElementNS(NSV, 'line');
      g.setAttribute('x1', '0'); g.setAttribute('x2', '800'); g.setAttribute('y1', String((li + 1) * lane)); g.setAttribute('y2', String((li + 1) * lane));
      g.setAttribute('stroke', '#1c2a35'); g.setAttribute('vector-effect', 'non-scaling-stroke'); svg.appendChild(g);
      var p = document.createElementNS(NSV, 'polyline');
      p.setAttribute('fill', 'none'); p.setAttribute('stroke', L[1]); p.setAttribute('stroke-width', '1.5'); p.setAttribute('vector-effect', 'non-scaling-stroke');
      p.setAttribute('data-line', L[0]); svg.appendChild(p); return p;
    });
    $('chartKey').innerHTML = LINES.map(function (L) { return '<span><i style="background:' + L[1] + '"></i>' + L[2] + '</span>'; }).join('');
  }
  function sampleChart(s) {
    var t = (s.metadata && s.metadata.sim_time) || 0, i = IN(s);
    while (chartBuf.length && chartBuf[chartBuf.length - 1][0] > t) chartBuf.pop();     // a rewind or TRY AGAIN: that future did not happen
    if (chartBuf.length && t - chartBuf[chartBuf.length - 1][0] < 0.5) return;
    chartBuf.push([t].concat(TILES.map(function (d) { var v = d.read(i); return fin(v) ? v : NaN; })));
    while (chartBuf.length && chartBuf[0][0] < t - 1800) chartBuf.shift();
  }
  function drawChart(force) {
    var now = Date.now(); if (!force && now - chartDrawnAt < 500) return; chartDrawnAt = now;
    if (!chartLines || !chartBuf.length) return;
    var tEnd = chartBuf[chartBuf.length - 1][0], t0 = tEnd - chartWin, lane = 120 / LINES.length;
    var from = 0; while (from < chartBuf.length - 1 && chartBuf[from][0] < t0) from++;
    var stride = Math.max(1, Math.floor((chartBuf.length - from) / 400));
    LINES.forEach(function (L, li) {
      var col = 1 + TILES.map(function (d) { return d.k; }).indexOf(L[0]), lo = Infinity, hi = -Infinity, k, v;
      for (k = from; k < chartBuf.length; k++) { v = chartBuf[k][col]; if (v < lo) lo = v; if (v > hi) hi = v; }
      var d = TILES[col - 1], pad = Math.max((hi - lo) * 0.25, (d.max - d.min) * 0.02); lo -= pad; hi += pad;
      var pts = [];
      for (k = from; k < chartBuf.length; k += stride) { v = chartBuf[k][col]; if (!fin(v)) continue;
        pts.push(((chartBuf[k][0] - t0) / chartWin * 800).toFixed(1) + ',' + ((li + 1) * lane - 3 - (lane - 6) * Math.max(0, Math.min(1, (v - lo) / (hi - lo)))).toFixed(1)); }
      setAttr(chartLines[li], 'points', pts.join(' '));
    });
  }

  // ---- end state: core damage and melt
  function paintEnd(s) {
    var cs = IN(s).core_state, end = cs === 'damaged' || cs === 'melted', ban = $('endban');
    if (ban.hidden === end) ban.hidden = !end;
    if (!end) return;
    setText($('endbanHead'), cs === 'melted' ? 'CORE MELTED' : 'CORE DAMAGED');
    setText($('endbanBody'), cs === 'melted'
      ? 'The fuel got hot enough to melt. TRY AGAIN puts the plant back to the last moment it was steady and inside every limit.'
      : (reg === 'ind' ? 'The fuel cladding got hotter than 2,200 °F (1,204 °C) and has started to fail.' : 'The metal tubes that hold the fuel got hotter than 2,200 °F and have started to fail.') + ' TRY AGAIN puts the plant back to the last moment it was steady and inside every limit.');
  }

  // ---- header
  function paintTop(s) {
    var m = s.metadata || {}, run = m.running !== false, acc = m.time_acceleration || 1;
    setText($('clock'), clock(m.sim_time));
    if (RD.WarpFrame) RD.WarpFrame.set(run ? acc : 0);   // the dashed frame (owner, 2026-12-22); the lit button above it says the speed
    Array.prototype.forEach.call(document.querySelectorAll('#warp button'), function (b) {
      var w = +b.getAttribute('data-w'); b.classList.toggle('bd-active', run ? w === acc : w === 0);
    });
  }

  /* TRY AGAIN's mark (design: "back to where it was last steady"). THE BOARD OWNS "STEADY" (critic round 1 H1): the
   * engine's xenon steady detector latches once and ignores trip limits (it latched with ot_delta_t and hi_pzr_level
   * standing, MEASURED by the critic). Evaluated on every BROADCAST, in plant time, never on paints. Steady =
   * no trip demand from the engine, core covered, not tripped, pressure / pressurizer level / SG level / Tavg inside
   * their gauges' green bands, feed and core heat within 5 points of steam flow, and over the last 30 plant-s pressure moved < 10 psi and Tavg < 1 °F (a 100 -> 80 MWe
   * cut settles to 0.4 °F per 30 s of xenon drift, MEASURED 2026-12-17). Then a mark every 5 plant-s. */
  var markT = -1e9, hist = [], STEADY_S = 30, STEADY_DP_PSI = 10, STEADY_DT_F = 1.0, MARK_EVERY_S = 5;
  function isSteady(s) {
    var i = IN(s), t = (s.metadata && s.metadata.sim_time) || 0;
    while (hist.length && hist[hist.length - 1][0] > t) hist.pop();          // a rewind or TRY AGAIN
    var P = fin(i.pressure_mpa) ? i.pressure_mpa * PSI : NaN, Ta = fin(i.tavg_c) ? F(i.tavg_c) : NaN;
    if (!hist.length || t > hist[hist.length - 1][0]) hist.push([t, P, Ta]);
    while (hist.length > 2 && hist[1][0] <= t - STEADY_S) hist.shift();
    if ((i.would_trip || []).length) return false;
    if (i.core_state !== 'covered' || i.rps_scrammed) return false;
    /* and in balance: feed matches steam and core heat matches steam within 5 points, so a mark is never laid in the
     * seconds after a feed cut, before the bands have noticed */
    if (!(Math.abs((i.feed_flow_pct || 0) - (i.steam_flow_pct || 0)) < 5 && Math.abs((i.core_heat_pct || 0) - (i.steam_flow_pct || 0)) < 5)) return false;
    var band = { press: P, tavg: Ta, pzr: i.pzr_level_pct, sg: i.sg_level_pct }, ok = true;
    TILES.forEach(function (d) { if (band[d.k] === undefined) return; var v = band[d.k]; if (!(v >= d.normLo && v <= d.normHi)) ok = false; });
    if (!ok || !hist.length || t - hist[0][0] < STEADY_S - 1e-6) return false;
    var pl = Infinity, ph = -Infinity, tl = Infinity, th = -Infinity;
    hist.forEach(function (h) { pl = Math.min(pl, h[1]); ph = Math.max(ph, h[1]); tl = Math.min(tl, h[2]); th = Math.max(th, h[2]); });
    return ph - pl < STEADY_DP_PSI && th - tl < STEADY_DT_F;
  }
  function layMark(s) {
    var t = (s.metadata && s.metadata.sim_time) || 0;
    if (t < markT) markT = -1e9;
    if (isSteady(s) && t - markT >= MARK_EVERY_S) { markT = t; svc.handleCommand({ action: 'set_retry_mark' }); }
  }

  /* TRIP-LAMP HOLD (critic round 1 L2): an entry the engine drops stays shown until it has been absent for its own arm
   * delay (CFG.trip.delay, 0.5-2.0 plant-s), so a reading hovering on a limit cannot flicker the lamp. A declared
   * reading of the 2026-12-17 ruling "clears the moment none stands": the clear is late by at most 2 plant-s. */
  var wtSeen = {}, wtShown = [], wtT = -1e9;
  function holdTrips(s) {
    var t = (s.metadata && s.metadata.sim_time) || 0, now = IN(s).would_trip || [], D = CFG.trip.delay || {};
    if (t < wtT) wtSeen = {};
    wtT = t;
    now.forEach(function (id) { wtSeen[id] = t; });
    wtShown = Object.keys(wtSeen).filter(function (id) {
      if (now.indexOf(id) >= 0) return true;
      if (IN(s).rps_scrammed) { delete wtSeen[id]; return false; }
      var keep = t - wtSeen[id] < (D[id] || 2); if (!keep) delete wtSeen[id]; return keep;
    });
  }

  // ------------------------------------------------------------------ paint
  function paint() {
    rafPending = false;
    var s = last; if (!s) return;
    /* a slow machine: std_pipe has latched 'paint' mode and steps its motion from the app's paint (ui/app.js does
     * the same); its tick also holds every ALARM_FLASH animation, the trip flash included, on the one flasher */
    if (window.StdPipe && window.StdPipe.paintTick) { try { window.StdPipe.paintTick(); } catch (e) { /* motion only */ } }
    var wt = wtShown.slice(), marks = {};
    wt.forEach(function (id) { var t = TRIPS[id]; if (t && t.tile) marks[t.tile] = 1; });
    paintTop(s); paintGauges(s, marks);
    RD.PwrBoard.render(s);
    Object.keys(sliders).forEach(function (k) { sliders[k].update(s); });
    var c = CS(s), man = c.heater_auto === false || c.spray_auto === false;
    if ($('pzrAuto').hidden === man) $('pzrAuto').hidden = !man;
    paintTrip(s, wt); paintXenon(s); paintRx(s); paintHeat(s); paintSegs(s); paintAlarms(s, wt); paintEnd(s);
    drawChart(false);
  }
  function onSnap(s) {
    if (!s || s.type !== 'state') return;
    last = s;
    holdTrips(s); layMark(s);   // plant time: every broadcast, never on paints
    sampleChart(s);   // every broadcast, not every paint: a dropped paint must not drop a chart sample
    if (!rafPending) { rafPending = true; (window.requestAnimationFrame || setTimeout)(paint); }
  }

  // ------------------------------------------------------------------ wiring
  function applyRegister() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-learn]'), function (el) { var t = el.getAttribute(reg === 'ind' ? 'data-ind' : 'data-learn'); if (el.textContent !== t) el.textContent = t; });
    Array.prototype.forEach.call(document.querySelectorAll('[data-reg]'), function (b) { b.classList.toggle('bd-active', b.getAttribute('data-reg') === reg); });
    if (rxRows) RX.forEach(function (r) { setText(rxRows[r[0]].name, r[reg === 'ind' ? 2 : 1]); });
    Object.keys(alarmEls).forEach(function (k) { alarmEls[k].hidden = true; });
  }
  function setReg(r) { if (r === reg) return; reg = r; applyRegister(); buildGauges(); mountBoard(); if (last) paint(); }
  var HOWTO_KEY = 'rd_arcade_howto_seen';
  function showHowto(on) { $('howto').hidden = !on; }
  function menu(open) { $('menu').classList.toggle('open', open); $('menuBtn').classList.toggle('bd-active', open); }
  function openFeedback() {
    menu(false); $('fbov').hidden = false; setText($('fbStatus'), '');
    var T = RD.Telemetry; $('fbSend').disabled = !(T && T.enabled && T.enabled());
    if ($('fbSend').disabled) setText($('fbStatus'), 'Sending is not set up on this copy. Please email instead.');
  }
  function tryAgain() { var r = cmd({ action: 'try_again' }); if (r && r.type === 'state') scan('Back to the last moment the plant was steady and inside every limit.'); }

  function wire() {
    Object.keys(SL).forEach(function (k) { sliders[k] = buildSlider(k); });
    /* back to AUTO (critic round 1 M1, coordinator's call): the plant starts with heaters and spray in AUTO; the first
     * drag takes manual, and this chip, shown only while either is manual, returns both */
    $('pzrAuto').addEventListener('click', function () { cmd({ action: 'set_heater', auto: true }); cmd({ action: 'set_spray', auto: true }); });
    $('tripBtn').addEventListener('keydown', function (e) { if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault(); });   // a held key is one press, or it trips and then resets
    $('tripBtn').addEventListener('click', function () {   // one press (owner, 2026-12-17); tripped, the same button resets
      var tripped = last && IN(last).rps_scrammed === true;
      cmd({ action: tripped ? 'reset_rps' : 'scram' });
    });
    Array.prototype.forEach.call(document.querySelectorAll('#segRcp button'), function (b) {
      b.addEventListener('click', function () { cmd({ action: 'set_rcp', running: b.getAttribute('data-rcp') === 'on' }); });
    });
    Array.prototype.forEach.call(document.querySelectorAll('#segFeed button'), function (b) {
      b.addEventListener('click', function () {
        if (b.getAttribute('data-feed') === 'auto') cmd({ action: 'set_feed_coupled', coupled: true });
        else cmd({ action: 'set_feedwater_flow', pct: Math.round((last && IN(last).feed_flow_pct) || 100) });   // bumpless: today's flow
      });
    });
    Array.prototype.forEach.call(document.querySelectorAll('#warp button'), function (b) {
      b.addEventListener('click', function () {
        var w = +b.getAttribute('data-w'), m = (last && last.metadata) || {};
        if (mqPhone.matches && w !== 0 && b.classList.contains('bd-active')) w = w === 1 ? 10 : w === 10 ? 60 : 1;   // phone: tap the chip to step the ladder
        if (w === 0 && b.classList.contains('bd-active')) { cmd({ action: 'set_speed', value: 1 }); cmd({ action: 'play' }); }   // II again resumes: on the phone it is the only chip left showing
        else if (w === 0) { cmd({ action: 'pause' }); }
        else { cmd({ action: 'set_speed', value: w }); if (m.running === false || !svc.running) cmd({ action: 'play' }); }
        last = svc.assembleSnapshot ? svc.assembleSnapshot() : last; paint();
      });
    });
    Array.prototype.forEach.call(document.querySelectorAll('#segWin button'), function (b) {
      b.addEventListener('click', function () {
        chartWin = +b.getAttribute('data-win');
        Array.prototype.forEach.call(document.querySelectorAll('#segWin button'), function (x) { x.classList.toggle('bd-active', x === b); });
        drawChart(true);
      });
    });
    $('reliefLamp').addEventListener('click', function () { scan($('reliefLamp').getAttribute('title')); });   /* the title is hover-only: a tap says it on a phone */
    $('rewindBtn').addEventListener('click', function () { var t0 = svc.simTime, r = cmd({ action: 'rewind', steps: 1 }); if (r && r.type === 'state') scan('Rewound ' + Math.max(1, Math.round(t0 - svc.simTime)) + ' seconds along the chart.'); });
    $('tryAgain').addEventListener('click', tryAgain); $('menuTry').addEventListener('click', function () { menu(false); tryAgain(); });
    $('endbanTry').addEventListener('click', tryAgain);
    Array.prototype.forEach.call(document.querySelectorAll('[data-reg]'), function (b) { b.addEventListener('click', function () { setReg(b.getAttribute('data-reg')); }); });
    Array.prototype.forEach.call(document.querySelectorAll('#tabs button, #dgZones button'), function (b) { b.addEventListener('click', function () { pickTab(b.getAttribute('data-tab')); }); });
    Array.prototype.forEach.call(document.querySelectorAll('.card[data-scan-learn]'), function (c) {
      var say = function () { scan(c.getAttribute(reg === 'ind' ? 'data-scan-ind' : 'data-scan-learn')); };
      c.addEventListener('mouseenter', say); c.addEventListener('pointerdown', say);
    });
    $('menuBtn').addEventListener('click', function () { menu(!$('menu').classList.contains('open')); });
    $('menuClose').addEventListener('click', function () { menu(false); });
    $('fbBtn').addEventListener('click', openFeedback); $('menuFb').addEventListener('click', openFeedback);
    $('fbClose').addEventListener('click', function () { $('fbov').hidden = true; });
    $('fbSend').addEventListener('click', function () {
      var T = RD.Telemetry, note = ($('fbNote').value || '').trim(); if (!note) { setText($('fbStatus'), 'Write a message first.'); return; }
      $('fbSend').disabled = true; setText($('fbStatus'), 'Sending…');
      var bundle = { kind: 'reactor_dynamics_note_only', plant_id: 'pwr_arcade', sim_time: last && last.metadata ? last.metadata.sim_time : null };
      T.sendBundle(bundle, note).then(function (r) { $('fbSend').disabled = false; setText($('fbStatus'), T.sendResultMessage(r)); if (r && r.ok) $('fbNote').value = ''; },
        function (e) { $('fbSend').disabled = false; setText($('fbStatus'), T.sendResultMessage({ ok: false, network: true, reason: String(e) })); });
    });
    $('menuHelp').addEventListener('click', function () { menu(false); showHowto(true); });
    $('menuFull').addEventListener('click', function () { menu(false); var d = document.documentElement; if (d.requestFullscreen) d.requestFullscreen().catch(function () {}); });
    $('howtoOk').addEventListener('click', function () { showHowto(false); try { localStorage.setItem(HOWTO_KEY, '1'); } catch (e) { /* private mode */ } });
    window.addEventListener('resize', function () { setTimeout(placeOverlay, 60); });
    if (window.ResizeObserver) new ResizeObserver(function () { setTimeout(placeOverlay, 30); }).observe($('dg'));
    mqPhone.addEventListener('change', function () { fileCards(); buildGauges(); mountBoard(); });
  }

  function boot(service) {
    if (booted) return; booted = true;
    svc = service; NS = RD.pwr_arcade; CFG = NS.CONFIG; PSI = CFG.PSI || PSI; TILES = tiles();
    FULL = JSON.parse(JSON.stringify(window.RD_PWR_BOARD_DOC));
    Array.prototype.forEach.call(document.querySelectorAll('.howto-list'), function (ol) { if (!ol.children.length) ol.innerHTML = document.querySelector('.menu-how .howto-list').innerHTML; });
    fileCards(); wire(); buildRx(); buildChart(); applyRegister(); buildGauges(); mountBoard();
    svc.subscribe(onSnap);
    svc.selectPlant('pwr_arcade', 'hot_full_power', null);
    last = svc.assembleSnapshot(); holdTrips(last); paint();
    var seen = false; try { seen = localStorage.getItem(HOWTO_KEY) === '1'; } catch (e) { /* private mode */ }
    if (!seen && !/[?&]nohowto=1/.test(location.search)) showHowto(true);
    svc.start();
  }

  RD.PwrArcadeBoard = {
    boot: boot,
    doc: function () { if (!FULL) FULL = JSON.parse(JSON.stringify(window.RD_PWR_BOARD_DOC)); return makeDoc(false); },   // test seam: where things stand (run_pwr2_board_art)
    shownTrips: function () { return wtShown.slice(); },   // test seam: the held trip list the lamp draws
    lastSnapshot: function () { return last; },
    slider: function (k) { return sliders[k] || null; },   // test seam (verify_arcade_board_ui)
    paintNow: function () { if (svc) { last = svc.assembleSnapshot(); sampleChart(last); paint(); drawChart(true); } },
    /* a fresh plant exactly as the page boots one (the test's starting point; also Main Menu's reset, later) */
    restart: function () { svc.selectPlant('pwr_arcade', 'hot_full_power', null); chartBuf.length = 0; rxMark = null; markT = -1e9; hist = []; wtSeen = {}; wtShown = []; last = svc.assembleSnapshot(); paint(); },
    TRIPS: TRIPS
  };
})();
