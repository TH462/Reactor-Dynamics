/* RD.PhoneView: the PWR board on a phone held upright (owner, 2026-12-23).
 *
 * ONE BOARD, TWO ARRANGEMENTS. This file never draws a control and never decides a rule. It hands pwr_board.js a second
 * document made from the desktop one (same items, other coordinates), and after the mount it MOVES the finished control
 * tiles into sheets. Every press, colour, disabled state, confirm press and rod hold is therefore the board's own code.
 * A desktop control that no sheet names lands in the sheet "More" (homes()), and verify_phone_ui.js fails on it.
 *
 * Free play only: a walkthrough, a scenario, a scripted start or a lesson keeps the older stacked layout until it gets a phone design.
 * tick() runs at the end of the paint (app.js), never as its own subscriber: it reads what the paint wrote (#432). */
(function () {
  'use strict';
  var RD = window.RD = window.RD || {};
  var BOUNDS = { x: 483, y: -152, w: 697, h: 902 };   // the diagram's own area with the same margin (14) left and right, board units
  var DX = -480, DY = -335;                           // the turbine side moves up and left over the reactor side

  /* ------------------------------------------------------------------ the sheets: where every control lives */
  function r(label, ids, cols) { return { label: label, ids: ids, cols: cols || ids.length }; }
  var SHEETS = {
    rods: { title: 'Control rods', rows: [
      r('Control rods', ['imrpk4pjcpd'], 1), r('', ['imrpk6qzjq8', 'imrpk79mwng']), r('Rod speed', ['imrpk8169ds', 'imrpk8grvcz', 'imrpk8kjsjs']),
      r('Shutdown rods', ['imrpnzfsfcx'], 1), r('', ['imrpnyaxsb3', 'imrpnyf37ju']),
      r('\u0394REF, coolant against its program', ['bdTrefDev'], 1), r('Core temperature rise', ['imro6qpci2d'], 1), r('Rod drive power', ['bdRodMg'], 1)] },
    nuclear: { title: 'Nuclear instruments', rows: [
      r('Startup rate', ['imro6qsncb9'], 1), r('Source range', ['imro6qutiht'], 1), r('Intermediate range', ['imro6rctcgm'], 1),
      r('Margin to the power trip', ['bdDtMargin'], 1), r('', ['imrsk4xz2dm', 'bdOneOverM'])] },
    boron: { title: 'Boron', rows: [
      r('Last sample', ['ims2jva1ff5'], 1), r('Now', ['ims3wy5oym4'], 1), r('Target', ['imrpq29jo7t', 'imrqp6avzkw'], 1)] },
    pressurizer: { title: 'Pressurizer', rows: [
      r('Water temperature', ['ims5gq44zgr'], 1), r('Pressure setting', ['imrsg8b7b9o']),
      r('Heaters', ['ims5gprvl7n'], 1), r('', ['imro969lnex', 'imro96ei9hd', 'imro96h8lip']), r('Heater power by hand', ['imro96mj15p']),
      r('Spray', ['imsgt6qmdgx'], 1), r('', ['imro8zestdm', 'imro900yzeq', 'imro901sddd']), r('Spray by hand', ['imro929i738'])] },
    relief: { title: 'Relief valves', rows: [
      r('Relief valve (PORV)', ['ims2jf7fv7m'], 1), r('', ['bdVlvPorv'], 1), r('Block valve', ['bdVlvBlock'], 1), r('Safety valves', ['bdSafetyStatus'], 1),
      r('Pipe after the valves', ['imrsgch20pv'], 1), r('Relief tank', ['bdPrtPress'], 1)] },
    pumps: { title: 'Coolant pumps', rows: [
      r('Flow', ['imsgteavgid'], 1), r('', ['imrsjy1m9g', 'imrsjy59pnu']), r('Seal injection', ['bdSealInjection'], 1), r('Hot leg', ['imrr4fnxhlc'], 1), r('Cold leg', ['imrr4g29a7c'], 1)] },
    charging: { title: 'Charging and letdown', rows: [
      r('Charging', ['imsgti1p0rm'], 1), r('', ['imrmtg3r8ez', 'imrprbi6ui1', 'imrqn630s3b']), r('Charging flow', ['imrpq48hn3t']),
      r('Letdown', ['imsgti0gnpf', 'bdLetdownStatus']), r('', ['imrmtimyxef', 'imrmtin8wm3'])] },
    injection: { title: 'Emergency injection', rows: [
      r('Mode', ['ims3w61jjbi'], 1), r('Flow', ['ims3w1cb6jc'], 1), r('Pump pressure', ['ims3w1lj7n6'], 1), r('', ['imrldymb837', 'imrldz0wqds', 'imrle1mc0lk']),
      r('Accumulators', ['imrppztrng1', 'imrpq0n2ujv', 'imrppyp0wfo']), r('Accumulator valve', ['bdVlvAccum'], 1)] },
    cooldown: { title: 'Cooldown system (RHR)', rows: [
      r('', ['ims3wg27iif', 'ims3xfeye1q']), r('Share through the cooler', ['ims3xu86zm5']), r('', ['bdRhrCooldownRate'], 1)] },
    containment: { title: 'Containment', rows: [r('Pressure', ['bdCtmtPress'], 1)] },
    sg: { title: 'Steam generator', rows: [
      r('Steam pressure', ['imrr1gwi93j'], 1), r('Steam temperature', ['imsgt98wjjc'], 1), r('Steam flow', ['ims3wm0d0bu'], 1), r('Feed flow', ['imrsgkz4lq0'], 1), r('Feed', ['ims89lnqmip'], 1),
      r('', ['imrsgjmrjfg', 'imrsgjuh7l0', 'imrsgjwq1q0']), r('Feed rate', ['imro8xhy2me', 'bdMfwRestore']), r('Condensate polisher', ['imrqrouhrdr'], 1)] },
    aux: { title: 'Auxiliary feed', rows: [
      r('Flow', ['imrmstovyli'], 1), r('Pump pressure', ['imrmsu1bl4r'], 1), r('Pumps', ['ims3xw3vue6'], 1), r('', ['imrmssr9ihq', 'imrmssoa137']), r('Auxiliary feed valve', ['bdVlvAfw'], 1)] },
    turbine: { title: 'Turbine and generator', rows: [
      r('Output', ['imrppeh5hkb'], 1), r('Governor valve', ['imrppej8ulo'], 1), r('Speed', ['bdTurbRpm'], 1), r('Load', ['imro8rmka2y']), r('Load rate', ['bdLoadRate']),
      r('', ['imro8ktzs3u', 'imro8lddxi', 'imro8len0oi'])] },
    steam: { title: 'Steam valves', rows: [
      r('Main steam valve (MSIV)', ['bdVlvMsiv'], 1), r('Steam dump', ['imsgunuyvon', 'imrppq5r7kw']), r('', ['imrppqg6mcc', 'imrppquqg16', 'imrppqxggbj']),
      r('Dump setting', ['ims31tq7mgc']), r('Atmospheric dump', ['bdAdvPct'], 1), r('', ['bdAdvAuto', 'bdAdvMan', 'bdAdvClose']), r('', ['bdAdvSp'])] },
    condenser: { title: 'Condenser and cooling', rows: [
      r('Vacuum', ['ims3xp168iy'], 1), r('Cooling water temperature', ['ims3v42jghn'])] },
    g_power: { title: 'Reactor power', rows: [r('', ['imrzl4b7g9m'], 1)] }, g_tavg: { title: 'Coolant temperature', rows: [r('', ['ims2immk7ks'], 1)] },
    g_sub: { title: 'Subcooling', rows: [r('', ['ims2immxl2s'], 1)] }, g_press: { title: 'Coolant pressure', rows: [r('', ['ims2immsvn6'], 1)] },
    g_pzr: { title: 'Pressurizer level', rows: [r('', ['ims2immon9z'], 1)] }, g_sg: { title: 'Steam generator level', rows: [r('', ['ims2imn1nny'], 1)] }
  };
  /* Desktop controls that are the same command drawn a second way: the valve pictures (their OPEN/CLOSE keys carry them) and
   * SCRAM, which is on the bottom bar. */
  var ELSEWHERE = { imrqr8ecji6: 'bar', imrpp2g2m8k: 'bdVlvAfw', imrpp99kx2y: 'bdVlvMsiv', imrppb3kuav: 'bdVlvBlock', imrppxt2aqd: 'bdVlvAccum', porv: 'bdVlvPorv' };

  var GAUGES = [['g_power', 'imrzl4b7g9m', 'Power'], ['g_tavg', 'ims2immk7ks', 'Coolant temp'], ['g_sub', 'ims2immxl2s', 'Subcooling'],
    ['g_press', 'ims2immsvn6', 'Pressure'], ['g_pzr', 'ims2immon9z', 'Pressurizer'], ['g_sg', 'ims2imn1nny', 'Steam gen']];

  var SHORT = { 'Coolant temp': 'Coolant<span> temp</span>', 'Subcooling': 'Subcool<span>ing</span>' };   // the span goes on a short screen

  /* Readings on the diagram: value id, name, board x, y, how it hangs there ('s' = name over value, 'c' = centred). The steam
   * pressure stands with the steam line's flow: inside the vessel, four digits ran over the level scale and the walls. */
  var READS = [
    ['imrpk4pjcpd', 'Rods', 500, 379], ['bdTrefDev', 'ΔREF', 690, 379, 's', 'whole'], ['imrr4fnxhlc', 'Hot', 706, 449, 's'], ['imrr4g29a7c', 'Cold', 732, 602], ['imsgteavgid', 'Flow', 958, 611],
    ['imsgt98wjjc', '', 1043, 284, 'c'],
    ['imrsgch20pv', 'Relief', 954, 186, 's'], ['imsgt6qmdgx', 'Spray', 890, 300, 's'], ['ims5gq44zgr', 'Temp', 890, 378, 's'], ['ims5gprvl7n', 'Heaters', 890, 452, 's'],
    ['imrppeh5hkb', 'Output', 973, -138], ['bdTurbRpm', '', 973, -108], ['imrppej8ulo', 'Governor', 749, -63, 's'],
    ['ims3xp168iy', 'Vacuum', 973, -38], ['ims3v42jghn', 'Water', 973, 34, '', 'number'],
    ['imsgunuyvon', 'Dump', 613, -62, 's'], ['ims3wm0d0bu', 'Steam', 612, 70, 's'], ['imrr1gwi93j', '', 612, 70, '', '', 29], ['imrsgkz4lq0', 'Feed', 916, 113]];

  /* Thin lines from a reading to the part it belongs to (owner, 2026-12-24: "it's not clear what they are referring to in the
   * diagram to a new player", then "add leaders ... to most other indications"): value id, the drawing it ends on ('' = a pipe),
   * board points, the last one on the part. ΔREF is calculated and has no part; the steam temperature stands inside its vessel. */
  var LEADS = [
    ['imrsgch20pv', '', [952, 248], [903, 248]], ['imsgt6qmdgx', 'pressurizer', [887, 307], [850, 307], [847, 301]],
    ['ims5gq44zgr', 'pressurizer', [887, 386], [863, 386]], ['ims5gprvl7n', 'pressurizer', [887, 460], [863, 460]],
    ['imrpk4pjcpd', 'reactorVessel', [591, 409], [591, 417]], ['imrr4fnxhlc', '', [718, 503], [718, 529]], ['imrr4g29a7c', '', [742, 602], [742, 578]],
    ['imsgteavgid', 'imrobpq4a70', [969, 612], [969, 599]], ['imrppeh5hkb', 'turbineGenerator', [970, -126], [952, -126], [952, -112]],
    ['imrppej8ulo', 'imrr45syy4v', [756, -64], [756, -93]], ['ims3xp168iy', 'condenser', [970, -22], [868, -22], [868, 2]],
    ['ims3v42jghn', 'coolingTower', [970, 46], [958, 46], [958, 68]], ['imsgunuyvon', 'imrprmm4u5q', [680, -53], [693, -53]],
    ['ims3wm0d0bu', '', [610, 80], [598, 80]], ['imrsgkz4lq0', '', [913, 125], [906, 125], [906, 147]]];

  /* Labels that show only while their system runs, each in a place nothing else uses: name lines, board x, y, when, value. */
  var TAGS = [
    [['Accumulators'], 732, 634, function (s) { return !!(s.instruments || {}).accumulators_discharging; }],
    [['Steam', 'to air'], 503, 40, function (s) { return (s.instruments || {}).adv_valve >= 0.5; }, 'bdAdvPct']];

  /* Status cards: sheet, name, reading, board x, board y, width in board units. */
  var CARDS = [
    ['containment', 'Containment', 'bdCtmtPress', 497, 190, 150], ['cooldown', 'Cooldown', rhrWord, 652, 190, 136],
    ['boron', 'Boron', 'ims2jva1ff5', 497, 281, 150], ['nuclear', 'Startup', surWord, 652, 281, 136],
    ['injection', 'Safety injection', injWord, 706, 660, 180], ['charging', 'Charging', 'imsgti1p0rm', 891, 660, 135], ['aux', 'Aux feed', 'imrmstovyli', 1031, 660, 135]];

  /* Where a finger opens what: sheet, name, x, y, w, h in board units (a zone is grown to 44 px if the screen is small). */
  var ZONES = [
    ['rods', 'Control rods', 540, 405, 165, 340], ['pressurizer', 'Pressurizer', 805, 262, 175, 240], ['relief', 'Relief valves', 805, 176, 175, 86],
    ['pumps', 'Coolant pumps', 860, 552, 170, 90], ['sg', 'Steam generator and feed', 985, 190, 122, 350], ['sg', 'Feed pump', 795, 95, 330, 72],
    ['turbine', 'Turbine and generator', 795, -150, 370, 92], ['steam', 'Steam valves', 612, -150, 178, 160], ['condenser', 'Condenser and cooling', 718, 12, 447, 82]];

  /* The pipes from the three supply cards to the loop: reading, x, y at the pipe they join, y at the card. Gray while nothing
   * flows, blue while their system delivers. */
  var LINES = [['ims3w1cb6jc', 720, 581, 661], ['imsgti1p0rm', 912, 581, 661], ['imrmstovyli', 1132, 395, 661]];

  var hook = null, on = false, prepared = false, ctx = null, el = {}, sheets = {}, open = null, panel = null, lastRunning = null, obs = null, ro = null, by = {}, builtW = 0, from0 = null, left0 = false, setKey = null, comp = null, tray = null;
  /* ?phone=a: every reading on the drawing. ?phone=overview: a prototype (owner, 2026-12-24: "Should this screen just give an overview of the
   * most important data and component screens give more detail"). Both take ui/phone_layout.js in place of the tables above. */
  var lay = null, which = (/[?&]phone=(a|overview)\b/.exec(location.search) || [])[1], over = which === 'overview', fit = null;
  function pickLayout() {
    if (!which || !RD.PhoneLayout) return;
    var L = RD.PhoneLayout, w = window.innerWidth, probe = mk('div'); probe.style.cssText = 'position:fixed;visibility:hidden;padding:env(safe-area-inset-top) 0 env(safe-area-inset-bottom)'; document.body.appendChild(probe);
    var safe = probe.offsetHeight; document.body.removeChild(probe);
    var at = w + 'x' + window.innerHeight, h = fit && fit.at === at ? fit.h : (window.innerHeight - safe - 157) / (w / L.width);   // 157: the clock's row, the gauges and the bottom bar
    lay = L.build(h); BOUNDS = lay.bounds; READS = lay.reads; LEADS = lay.leads; ZONES = lay.zones; TAGS = []; CARDS = []; LINES = []; drawExtra();
    READS.forEach(function (q) { q.key = q[0]; if (WORDS[q[0]]) q[0] = WORDS[q[0]]; });
  }
  /* The height above is worked out before the page is there. If the diagram got another (a safe area the browser named late), build once more for it. */
  function refit(w, h) {
    var L = RD.PhoneLayout, H = h / (w / L.width), at = w + 'x' + window.innerHeight;
    if (open || panel || (fit && fit.at === at) || Math.abs(Math.max(L.minH, H) - BOUNDS.h) < 12 || /INPUT|TEXTAREA/.test((document.activeElement || {}).tagName)) return;
    fit = { at: at, h: H }; setTimeout(function () { if (on) hook.rebuild(); }, 0);
  }
  function layDoc(D) {
    var by = {}, items = [], s = sheetIds(), like = RD.PhoneLayout.EXTRA.like;
    D.items.forEach(function (i) { by[i.id] = i; });
    lay.items.forEach(function (q) { var o = Object.assign(cp(by[q[0]] || by[like[q[0]]] || {}), { id: q[0], clickable: false }, q[1]); items.push(o); });
    controlIds(D).concat(Object.keys(s)).forEach(function (i) { if (by[i] && (s[i] || !ELSEWHERE[i] || i === 'imrqr8ecji6') && !items.some(function (o) { return o.id === i; })) items.push(cp(by[i])); });
    var pipes = lay.pipes.map(function (q) {
      var o = D.pipes.filter(function (z) { return z.id === (like[q[0]] || q[0]); })[0]; o = cp(o);
      o.id = q[0]; o.from = q[1]; o.to = q[2]; o.phase = q[3]; o.size = q[4]; o.waypoints = q[5]; o.flowDir = q[6]; return o;
    });
    return { grid: D.grid, items: items, pipes: pipes };
  }
  /* The phone's own parts answer the board's three questions here (EXTRA); everything else is the driver's. The injection pump turns for
   * injection only, because the cooldown system has its own pump on this drawing. */
  function drawExtra() {
    var d = drv(), X = RD.PhoneLayout.EXTRA, f0 = d.pipeFlow, t0 = d.pipeTemp, c0 = d.compProps; if (d.__pv) return; d.__pv = true;
    var was = { pipeFlow: function (i, s) { return f0.call(d, i, s); }, pipeTemp: function (i, s) { return t0.call(d, i, s); }, buttonActive: function (i, s) { return d.buttonActive(i, s); } };
    d.pipeFlow = function (id, s) { return X.pipes[id] ? { speed: 1, active: X.runs(s), phase: null, dir: 1, sys: 'eccs', v: null, strat: 0 } : f0.call(d, id, s); };
    d.pipeTemp = function (id, s) { return X.pipes[id] ? X.pipes[id](was, s) : t0.call(d, id, s); };
    d.compProps = function (item, s) {
      var p = X.part(item.id, was, s) || c0.call(d, item, s);
      if (on && lay && item.id === 'imrobnzlha1' && p && !((s.instruments || {}).hpi_flow > 1e-4)) { p.running = false; p.speed = 0; }
      return p;
    };
  }
  function opened(id) {   // the word is what the drawing beside it is given
    return function (s) { var p = drv().compProps({ id: id }, s), o = p && p.openFrac; if (o == null) return null; return { text: o >= 0.98 ? 'Open' : o <= 0.02 ? 'Shut' : Math.round(o * 100) + '%', color: o <= 0.02 ? '#9db0be' : '' }; };
  }
  var WORDS = { block: opened('imrppb3kuav'), adv: opened('imsgu6qi776'),
    surWord: function (s) { return surWord(s); }, injWord: function (s) { return injWord(s); }, rhrWord: function (s) { return rhrWord(s); },
    acc: function (s) { var o = reading('imrpq0n2ujv', s); return o && { text: o.text, unit: '%', color: o.color }; },
    letdown: function (s) { return reading('imsgti0gnpf', s); } };
  /* the tile whose alarm mark such a reading takes */
  var MARK = { surWord: 'imro6qsncb9', injWord: 'ims3w1cb6jc', acc: 'imrpq0n2ujv', letdown: 'imsgti0gnpf', adv: 'bdAdvPct', block: 'bdVlvBlock' };
  function $(id) { return document.getElementById(id); }
  function app() { return document.querySelector('.app'); }
  function drv() { return RD.PwrBoardDriver; }
  function mk(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function put(node, t) { if (node.nodeValue !== t) node.nodeValue = t; }
  function cp(o) { return JSON.parse(JSON.stringify(o)); }

  function wanted() {
    if (!hook || !hook.isPwr() || hook.guided() || !window.matchMedia) return false;
    if (!window.matchMedia('(max-width: 700px)').matches) return false;
    if (window.matchMedia('(orientation: portrait)').matches) return true;
    /* An on-screen keyboard can leave less height than width. Turning the phone changes the width; a keyboard does not. */
    return on && window.innerWidth === builtW;
  }

  /* ------------------------------------------------------------------ the document */
  function desktopDoc() {
    var D = window.RD_PWR_BOARD_DOC, d = drv();
    if (d.docPatches) d.docPatches(D);
    var have = {}; D.items.forEach(function (i) { have[i.id] = 1; });
    (d.extraItems() || []).forEach(function (i) { if (!have[i.id]) D.items.push(i); });
    return D;
  }
  function controlIds(D) {
    var d = drv(), out = {};
    d.pressableIds().concat(d.actionableIds()).forEach(function (i) { out[i] = 1; });
    D.items.forEach(function (i) { if (i.kind === 'button' || i.kind === 'number' || i.kind === 'scram') out[i.id] = 1; });
    return Object.keys(out);
  }
  function sheetIds() { var o = {}; Object.keys(SHEETS).forEach(function (k) { SHEETS[k].rows.forEach(function (w) { w.ids.forEach(function (i) { o[i] = k; }); }); }); return o; }
  /* control id -> where it is on the phone (a sheet, or the bar), null when it has no home */
  function homes() {
    var s = sheetIds(), o = {};
    controlIds(desktopDoc()).forEach(function (i) { var e = ELSEWHERE[i]; o[i] = s[i] || (e === 'bar' ? 'bar' : e ? s[e] : null) || null; });
    return o;
  }
  function phoneDoc() {
    if (lay) return layDoc(desktopDoc());
    var D = desktopDoc(), by = {}, items = [], s = sheetIds();
    D.items.forEach(function (i) { by[i.id] = i; });
    function add(id, o) { if (!by[id]) return; var q = cp(by[id]); for (var k in (o || {})) q[k] = o[k]; items.push(q); return q; }
    function up(id, o) { var q = add(id, o); if (q) { q.left += DX; q.top += DY; } }
    ['reactorVessel', 'pressurizer', 'steamGenerator', 'ims2kt7fu64', 'porv', 'imrppb3kuav', 'imrsi2svtgn', 'bdSprayTee'].forEach(function (i) { add(i); });
    add('imrobpq4a70', { showControls: false });
    ['imrpp99kx2y', 'imrr45syy4v', 'imrprmm4u5q', 'imsgu024ehh', 'turbineGenerator', 'condenser', 'coolingTower'].forEach(function (i) { up(i); });
    add('imrobph7xrq', { left: 1287 + DX, top: 437 + DY, width: 60, height: 60, suctionAngle: 270, dischargeAngle: 0, showControls: false });
    add('imrqr8ecji6');
    Object.keys(s).forEach(function (i) { add(i); });
    controlIds(D).forEach(function (i) { if (!s[i] && !ELSEWHERE[i]) { add(i); } });
    function P(id, from, to, ph, size, wp) { var o = D.pipes.filter(function (q) { return q.id === id; })[0]; if (!o) return null; o = cp(o); o.from = from; o.to = to; o.phase = ph; o.size = size; o.waypoints = wp || []; return o; }
    var pipes = [
      P('pms2ktktnan', 'ims2kt7fu64/a', 'reactorVessel/hot-out', 'water', 'large'), P('pms2ktjq4ma', 'steamGenerator/hot-in', 'ims2kt7fu64/b', 'water', 'large'),
      P('pms2kupl3b2', 'ims2kt7fu64/c', 'pressurizer/surge', 'water', 'medium'), P('pms2kovvgnh', 'steamGenerator/cold-out', 'imrobpq4a70/suction', 'water', 'large', [[1071, 590]]),
      P('pms2kp1148p', 'imrobpq4a70/discharge', 'bdSprayTee/b', 'water', 'large'), P('pms3x37ze9p', 'bdSprayTee/a', 'reactorVessel/cold-in', 'water', 'large'),
      P('pms3ytzwwqw', 'pressurizer/spray-in', 'bdSprayTee/c', 'water', 'small', [[795, 295]]),
      P('pms3tcop5ni', 'porv/in', 'imrppb3kuav/a', 'water', 'small', [[830, 220]]), P('pms3tda86bw', 'imrppb3kuav/b', 'pressurizer/pressure-tap', 'steam', 'small'),
      P('pms3tdwi5n9', 'porv/out', 'imrsi2svtgn/in', 'water', 'small'),
      P('pmsgu7y5cn4', 'steamGenerator/steam-out', 'imrpp99kx2y/a', 'steam', 'medium', [[1045, 172], [600, 172], [600, 228 + DY]]),
      P('pmsgu7mar1c', 'imrpp99kx2y/b', 'imsgu024ehh/a', 'steam', 'medium'), P('pmsgu156z57', 'imsgu024ehh/b', 'imrr45syy4v/a', 'steam', 'medium'),
      P('pmrr499yfkb', 'imrr45syy4v/b', 'turbineGenerator/steam-in', 'steam', 'medium'), P('pmsgu16h63l', 'imsgu024ehh/c', 'imrprmm4u5q/a', 'steam', 'medium'),
      P('pmrr0u9nib3', 'imrprmm4u5q/b', 'condenser/bypass-in', 'steam', 'medium', [[1190 + DX, 355 + DY]]),
      P('pmrr14xbt2h', 'turbineGenerator/exhaust-out', 'condenser/steam-in', 'steam', 'medium', [[1364 + DX, 300 + DY], [1341 + DX, 300 + DY]]),
      P('pms2ihy5skm', 'condenser/condensate-out', 'imrobph7xrq/suction', 'water', 'medium'),
      P('pmrr0uryodr', 'imrobph7xrq/discharge', 'steamGenerator/fw-in', 'water', 'medium', [[1132, 149], [1132, 395]]),
      P('pms3l83etan', 'condenser/cw-supply', 'coolingTower/cold-out', 'water', 'small'), P('pms3l89l83h', 'condenser/cw-return', 'coolingTower/hot-in', 'water', 'small')
    ].filter(Boolean);
    return { grid: D.grid, items: items, pipes: pipes };
  }

  /* ------------------------------------------------------------------ building, once per mount */
  function btn(cls, text, fn, label) { var b = mk('button', cls, text); b.type = 'button'; if (label) b.setAttribute('aria-label', label); b.addEventListener('click', fn); return b; }
  function release() { if (RD.PwrBoard && RD.PwrBoard.releaseHeld) RD.PwrBoard.releaseHeld(); }   // a held rod button lets go
  function teardown() {
    if (on) release();
    if (obs) { obs.disconnect(); obs = null; }
    if (ro) { ro.disconnect(); ro = null; }
    Object.keys(el).forEach(function (k) { if (el[k] && el[k].parentNode && el[k].nodeType === 1) el[k].parentNode.removeChild(el[k]); });
    el = {}; sheets = {}; open = null; from0 = null; setPanel(null);
    /* what was last drawn belongs to the elements that just went: kept, a red pressure came back green after a rotation */
    READS.concat(CARDS, GAUGES).forEach(function (q) { q.c = null; }); LINES.forEach(function (l) { l.run = null; }); TAGS.forEach(function (t) { t.on = null; });
  }
  function prepare(c, main) {
    var was = on; teardown(); hideSet();
    on = main && wanted(); left0 = !on && (left0 || was); prepared = true; ctx = c; if (on) builtW = window.innerWidth;
    document.documentElement.classList.toggle('pv-on', on);
    app().classList.toggle('pv', on);
    viewport(on);
    app().classList.toggle('pv-trial', on && !!which); app().classList.toggle('pv-ov', on && over);
    if (!on) return;
    pickLayout();
    el.sheet = mk('div', 'pv-sheet bd-cards'); el.sheet.setAttribute('role', 'dialog');
    by = {}; c.doc = phoneDoc(); c.doc.items.forEach(function (i) { by[i.id] = i; }); c.bounds = BOUNDS; c.keyHosts = [el.sheet]; c.popHost = el.sheet;
  }
  /* The safe areas read 0 until the page asks to draw behind them; asked for on this layout only. */
  var vp0 = null;
  function viewport(yes) {
    var m = document.querySelector('meta[name="viewport"]'); if (!m) return;
    if (vp0 === null) vp0 = m.getAttribute('content');
    var c = yes ? vp0 + ', viewport-fit=cover' : vp0; if (m.getAttribute('content') !== c) m.setAttribute('content', c);
  }
  function tile(id) { return document.querySelector('.pwr-board-stage [data-item="' + id + '"]'); }

  function mounted() {
    if (!on) return;
    var a = app(), wrap = document.querySelector('.pwr-board-wrap');
    /* top */
    el.top = mk('div', 'pv-top');
    el.play = btn('pv-key', '', function () { $('playBtn').click(); }, 'Pause');
    el.clock = mk('b', 'pv-clock'); el.clock.appendChild(document.createTextNode(''));
    el.speed = btn('pv-key pv-speed', '1×', function () { togglePanel('speed'); }, 'Speed');
    el.menu = btn('pv-key', '☰', function () { togglePanel('menu'); }, 'Menu');
    var time = mk('div', 'pv-time'); time.appendChild(el.clock); el.note = mk('span', 'pv-note'); el.note.appendChild(document.createTextNode('')); time.appendChild(el.note);
    [el.play, time, el.speed, el.menu].forEach(function (x) { el.top.appendChild(x); });
    el.gauges = mk('div', 'pv-gauges');
    GAUGES.forEach(function (g) {
      var b = btn('pv-g', null, function () { toggleSheet(g[0]); }, g[2]);
      var nm = mk('i', '', g[2]); if (SHORT[g[2]]) nm.innerHTML = SHORT[g[2]]; b.appendChild(nm);
      var v = mk('b'); v.appendChild(document.createTextNode('')); b.appendChild(v);
      var u = mk('u'); u.appendChild(document.createTextNode('')); b.appendChild(u);
      g.v = v; g.u = u; g.src = tile(g[1]).querySelector('.bd-ip-val'); g.unit = g.src.nextElementSibling;
      el.gauges.appendChild(b);
    });
    a.insertBefore(el.gauges, a.firstChild); a.insertBefore(el.top, a.firstChild);
    /* bottom bar: the board's own SCRAM button, then the panels */
    el.bar = mk('div', 'pv-bar');
    var sc = tile('imrqr8ecji6'); sc.classList.add('pv-scram'); el.bar.appendChild(sc);
    el.alarms = btn('pv-key', 'Alarms 0', function () { togglePanel('alarms'); });
    el.chart = btn('pv-key', 'Chart', function () { togglePanel('chart'); });
    el.instr = btn('pv-key', 'Instructor', function () { togglePanel('instructor'); });
    if (over) { el.ctl = btn('pv-key', 'Controls', function () { if (tray && !open && !panel) hideTray(); else { setPanel(null); closeSheet(); showTray(tray || last); } }); el.bar.appendChild(el.ctl); }
    [el.alarms, el.chart, el.instr].forEach(function (x) { el.bar.appendChild(x); });
    a.appendChild(el.bar);
    /* over the diagram */
    el.over = mk('div', 'pv-over');
    LINES.forEach(function (l) { l.el = mk('div', 'pv-line'); el.over.appendChild(l.el); });
    var NS = 'http://www.w3.org/2000/svg'; el.leads = document.createElementNS(NS, 'svg'); el.leads.setAttribute('class', 'pv-leads'); el.leads.setAttribute('aria-hidden', 'true');
    LEADS.forEach(function (p) { var l = document.createElementNS(NS, 'polyline'); l.setAttribute('data-of', p[0]); l.setAttribute('data-part', p[1]); el.leads.appendChild(l); var c = el.leads.appendChild(document.createElementNS(NS, 'circle')); if (over) c.setAttribute('data-of', p[0]); }); el.over.appendChild(el.leads);
    READS.forEach(function (q) {
      q.el = mk('div', 'pv-read' + (q[4] ? ' pv-' + q[4].split(' ').join(' pv-') : '')); q.el.setAttribute('data-of', q.key || q[0]);
      if (q[1]) q.el.appendChild(mk('i', '', q[1]));
      q.v = mk('b'); q.v.appendChild(document.createTextNode('')); q.el.appendChild(q.v); if (lay) { q.un = document.createTextNode(''); q.v.appendChild(mk('u')).appendChild(q.un); }
      el.over.appendChild(q.el);
    });
    TAGS.forEach(function (t) {
      t.el = mk('div', 'pv-tag'); t[0].forEach(function (n) { t.el.appendChild(mk('i', '', n)); });
      if (t[4]) { t.v = mk('b'); t.v.appendChild(document.createTextNode('')); t.el.appendChild(t.v); }
      el.over.appendChild(t.el);
    });
    ZONES.forEach(function (z) { z.el = btn('pv-zone', null, function () { toggleSheet(z[0], z.el); }, z[1]); el.over.appendChild(z.el); });
    CARDS.forEach(function (c) {
      c.el = btn('pv-card', null, function () { toggleSheet(c[0], c.el); });
      c.el.appendChild(mk('i', '', c[1])); c.v = mk('b'); c.v.appendChild(document.createTextNode('')); c.el.appendChild(c.v);
      el.over.appendChild(c.el);
    });
    wrap.appendChild(el.over);
    buildSheets(); a.appendChild(el.sheet);
    READS.forEach(function (q) { q.src = el.sheet.querySelector('[data-item="' + (MARK[q.key] || q.key || q[0]) + '"]'); });
    CARDS.forEach(function (c) { c.src = el.sheet.querySelector('[data-item="' + (c[2] === surWord ? 'imro6qsncb9' : c[2] === injWord ? 'ims3w1cb6jc' : c[2] === rhrWord ? '' : c[2]) + '"]'); });
    el.panelHead = mk('div', 'pv-phead'); el.ptitle = mk('b'); el.panelHead.appendChild(el.ptitle); el.panelHead.appendChild(btn('pv-key', 'Close', function () { setPanel(null); }));
    a.appendChild(el.panelHead);
    obs = new MutationObserver(playState); obs.observe($('playBtn'), { attributes: true, attributeFilter: ['class'] });
    if (over) { buildComp(); buildTray(); }
    lastRunning = null; playState();
    ro = new ResizeObserver(place); ro.observe(wrap); place();
  }

  /* ------------------------------------------------------------------ the overview (?phone=overview)
   * Nine readings always stand on the drawing. Every other one keeps its place, hidden, and shows by itself while it matters: the board
   * colours it as abnormal (the alarm mark on its tile, or the driver's own amber or red), its system is in use, or a step points at its
   * tile. Once shown it stays for HOLD ms and until it no longer matters. */
  var ALWAYS = ['imrppeh5hkb', 'imrr1gwi93j', 'imrsgkz4lq0', 'imrpk4pjcpd', 'bdTrefDev', 'ims2jva1ff5', 'imrr4fnxhlc', 'imrr4g29a7c', 'imsgteavgid', 'imsgsup'], HOLD = 60000;
  function some(id) { return function (s) { var o = typeof id === 'function' ? id(s) : reading(id, s); return !!o && Math.abs(parseFloat(o.text)) > 0; }; }
  var USED = {
    injWord: some(injWord), rhrWord: function (s) { return rhrWord(s).text === 'In use'; }, imrmstovyli: some('imrmstovyli'), imsgt6qmdgx: some('imsgt6qmdgx'), imsgunuyvon: some('imsgunuyvon'),
    adv: function (s) { return WORDS.adv(s).text !== 'Shut'; }, block: function (s) { return WORDS.block(s).text !== 'Open'; }, acc: function (s) { return !!(s.instruments || {}).accumulators_discharging; },
    surWord: function (s) { var m = (s.instruments || {}).plant_mode; return m === 2 || (m === 3 && some('imrpk4pjcpd')(s)); }   // Mode 2, Startup; or Mode 3 with the control rods coming out
  };
  /* 0 normal, 1 amber, 2 red: the board's own answer, by the mark on the tile and then by the hue the driver gave the figure */
  function badness(q, o) {
    var m = q.src && /ro-alarm-(caution|alarm)/.exec(q.src.className); if (m) return m[1] === 'alarm' ? 2 : 1;
    var c = /^#(..)(..)(..)$/.exec((o && o.color) || ''); if (!c) return 0; var r = parseInt(c[1], 16), g = parseInt(c[2], 16), b = parseInt(c[3], 16);
    return r > 150 && r > g * 1.15 && g > b * 0.9 ? (g < r * 0.55 ? 2 : 1) : 0;
  }
  function pointed(q) { return !!q.src && (/ckl-(step|watch|check)-glow/.test(q.src.className) || !!q.src.querySelector('[class*="-glow"]')); }
  function valueOf(q, s) { return typeof q[0] === 'function' ? q[0](s) : q[5] === 'plain' ? plain(reading(q[0], s)) : reading(q[0], s, q[5]); }
  function home(q) { var k = sheetIds()[MARK[q.key] || q.key]; return screenOf(k) || k; }
  function reveals(s) {
    var now = Date.now(), away = [], cover = tray && !open && !panel ? el.sheet.getBoundingClientRect().top : null;
    READS.forEach(function (q) {
      if (q.key === 'imsgsup') return;
      var b = badness(q, valueOf(q, s)); if (b) { q.badAt = now; q.bad = b; } else if (q.badAt && now - q.badAt >= HOLD) q.badAt = q.bad = 0;
      if (b || (USED[q.key] && USED[q.key](s)) || pointed(q)) q.at = now;
      var see = ALWAYS.indexOf(q.key) >= 0 || (q.at && now - q.at < HOLD); if (see !== q.see) { q.see = see; q.el.classList.toggle('pv-off', !see); [].forEach.call(el.leads.querySelectorAll('[data-of="' + q.key + '"]'), function (l) { l.classList.toggle('pv-off', !see); }); }
      if (cover !== null) { if (see && ALWAYS.indexOf(q.key) < 0 && q.el.getBoundingClientRect().bottom > cover) away.push(q); }   // under the tray: running is enough
      else if (q.bad && home(q) && home(q) !== (comp || open)) away.push(q);
    });
    READS.forEach(function (q) {   // a reading the tray cuts through is hidden whole; its marker stands for it
      var u = cover !== null && q.el.getBoundingClientRect().bottom > cover; if (u === !!q.under) return; q.under = u;
      [q.el].concat([].slice.call(el.leads.querySelectorAll('[data-of="' + q.key + '"]'))).forEach(function (x) { x.classList.toggle('pv-under', u); });
    });
    if (comp) el.compReads.forEach(function (q) { if (q.g != null) { var g = GAUGES[q.g]; put(q.v.firstChild, g.v.textContent); put(q.un, (/^[a-z]/i.test(g.u.textContent) ? ' ' : '') + g.u.textContent); q.v.style.color = g.v.style.color; } });
    /* on a component's screen, a sheet or a panel: which other component has something abnormal, the worst and newest first */
    var hid = cover === null && !(comp || open || panel), names = []; if (!hid) { away.sort(function (x, y) { return (y.bad || 0) - (x.bad || 0) || (y.badAt || 0) - (x.badAt || 0); }); away.forEach(function (q) { if (names.indexOf(home(q)) < 0) names.push(home(q)); }); }
    el.marks.forEach(function (m) {
      var t = names.length ? (cover === null ? SHEETS[names[0]].title : away[0][1]) + (names.length > 1 ? ' +' + (names.length - 1) : '') : ''; m.hidden = !t || (m === el.trayMark) !== (cover !== null); m.to = names[0]; put(m.firstChild, t); m.classList.toggle('pv-red', !!t && away[0].bad === 2); m.classList.toggle('pv-run', !!t && !away[0].bad);
    });
  }
  /* The control tray (owner, 2026-12-24: "show the whole plant with certain controls so the user can see the affects. Things like gen output, rod
   * and boron control"): one row of keys over the bottom strip of the drawing, which does not move. The player opens, switches and closes it;
   * a component's screen, a sheet or a panel stands over it and gives it back. The tiles are the sheets' own. */
  var TRAY = { turbine: 'Turbine', rods: 'Rods', boron: 'Boron' }, last = 'rods';
  function buildTray() {
    var h = mk('div', 'pv-tabs'); el.tabs = {};
    Object.keys(TRAY).forEach(function (k) { h.appendChild(el.tabs[k] = btn('pv-key', TRAY[k], function () { showTray(k); })); });
    h.appendChild(btn('pv-key pv-more', 'More', function () { toggle1(tray); }, 'All controls and readings of this part')); h.appendChild(btn('pv-key pv-x', '✕', hideTray, 'Close the controls'));
    el.sheet.insertBefore(h, el.sheet.firstChild);
    [['imro8rmka2y', 'Load'], ['bdLoadRate', 'Rate'], ['imrpk6qzjq8', 'Control rods'], ['imrpk8169ds', 'Speed'], ['imrpq29jo7t', 'Boron target']].forEach(function (x) {
      var w = el.sheet.querySelector('[data-item="' + x[0] + '"]').closest('.pv-row'), l = w.querySelector('.pv-lab'); w.classList.add('pv-t'); if (!l) { l = w.insertBefore(mk('div', 'pv-lab pv-tonly', x[1]), w.firstChild); } w.setAttribute('data-t', x[1]);
    });
    var tile = el.sheet.querySelector('[data-item="imrpk6qzjq8"]').closest('.pv-row'), held = null;   // the rod keys: a finger that slides off lets go
    tile.addEventListener('pointerdown', function (e) { held = e.target.closest('button'); }); tile.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    tile.addEventListener('pointermove', function (e) { if (!held) return; var r = held.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) { held = null; release(); } });
    ['pointerup', 'pointercancel'].forEach(function (n) { tile.addEventListener(n, function () { held = null; }); });
    el.trayMark = marker(); el.trayMark.classList.add('pv-tmark'); app().appendChild(el.trayMark); if (tray) showTray(tray);
  }
  function showTray(k) {
    if (tray !== k) release(); tray = last = k; Object.keys(sheets).forEach(function (n) { sheets[n].el.hidden = n !== k; }); el.sheet.classList.add('on', 'pv-tray');
    Object.keys(TRAY).forEach(function (n) { el.tabs[n].classList.toggle('pv-here', n === k); el.tabs[n].setAttribute('aria-pressed', String(n === k)); }); el.ctl.classList.add('pv-here');
  }
  function hideTray() { release(); tray = null; el.sheet.classList.remove('on', 'pv-tray'); el.ctl.classList.remove('pv-here'); if (RD.PwrBoard.lastSnapshot()) reveals(RD.PwrBoard.lastSnapshot()); }
  function marker() { var m = btn('pv-key pv-mark', ' ', function () { var k = m.to; setPanel(null); closeSheet(); if (screenOf(k)) openComp(screenOf(k)); else openSheet(k); }); m.hidden = true; el.marks.push(m); return m; }

  /* A component's own screen: the drawing itself is enlarged on that part and everything else on it is hidden, so the art, its water and its
   * moving parts are the board's. Its readings stand round it; its keys are the sheet's, below. Built for the pressurizer. */
  function screenOf(k) { return lay && lay.screens && lay.screens[k] ? lay.screens[k].name : null; }
  function buildComp() {
    el.marks = []; el.sheet.querySelector('.pv-shead').insertBefore(marker(), el.sheet.querySelector('.pv-shead .pv-key')); el.panelHead.insertBefore(marker(), el.panelHead.lastChild);
    var c = lay.screens.pressurizer; el.comp = mk('div', 'pv-comp'); el.comp.hidden = true;
    var h = mk('div', 'pv-chead'); h.appendChild(btn('pv-key pv-back', '‹ Plant', function () { closeSheet(); })); h.appendChild(mk('b', '', 'Pressurizer')); h.appendChild(marker()); el.comp.appendChild(h);
    var NS = 'http://www.w3.org/2000/svg'; el.compLeads = document.createElementNS(NS, 'svg'); el.compLeads.setAttribute('class', 'pv-leads'); el.comp.appendChild(el.compLeads);
    el.compReads = c.reads.map(function (d) {
      var q = [WORDS[d.id] || d.id, d.name, 0, 0, '', d.how || '']; q.key = d.id; q.d = d; if (d.gauge) GAUGES.forEach(function (g, i) { if (g[0] === d.gauge) q.g = i; });
      q.src = el.sheet.querySelector('[data-item="' + (MARK[d.id] || d.id) + '"]'); q.el = mk('div', 'pv-read pv-s' + (d.side === 'l' ? ' pv-r' : '')); q.el.setAttribute('data-of', 'c-' + d.id); q.el.appendChild(mk('i', '', d.name)); q.v = mk('b'); q.v.appendChild(document.createTextNode('')); q.un = document.createTextNode(''); q.v.appendChild(mk('u')).appendChild(q.un); q.el.appendChild(q.v); el.comp.appendChild(q.el);
      el.compLeads.appendChild(document.createElementNS(NS, 'polyline')); el.compLeads.appendChild(document.createElementNS(NS, 'circle')); return q;
    });
    app().appendChild(el.comp);
    /* the relief valves' keys join the pressurizer's; each row says what it works */
    var g = sheets.pressurizer.el, two = mk('div', 'pv-two');
    [['imrsg8b7b9o', 'Pressure setting'], ['imro969lnex', 'Heaters'], ['imro96mj15p', 'Heaters by hand'], ['imro8zestdm', 'Spray'], ['imro929i738', 'Spray by hand']].forEach(function (x) { row(x[0], x[1], g); });
    row('bdVlvPorv', 'Relief valve', two); row('bdVlvBlock', 'Block valve', two); g.appendChild(two);
    function row(id, name, to) { var r = el.sheet.querySelector('[data-item="' + id + '"]').closest('.pv-row'), l = r.querySelector('.pv-lab') || r.insertBefore(mk('div', 'pv-lab'), r.firstChild); l.textContent = name; r.classList.add('pv-ctl'); to.appendChild(r); }
  }
  function openComp(k) {
    setPanel(null); openSheet(k); comp = k; app().classList.add('pv-incomp'); el.comp.hidden = false; var c = lay.screens[k], st = document.querySelector('.pwr-board-stage');
    [].forEach.call(st.querySelectorAll('[data-item],[data-pipe]'), function (e) { e.classList.toggle('pv-keep', c.keep.indexOf(e.getAttribute('data-item') || e.getAttribute('data-pipe')) >= 0); });
    placeComp(); if (RD.PwrBoard.lastSnapshot()) tick(RD.PwrBoard.lastSnapshot());
  }
  function shutComp() {
    comp = null; app().classList.remove('pv-incomp'); el.comp.hidden = true; el.sheet.style.top = ''; var w = document.querySelector('.pwr-board-wrap'); w.style.transform = w.style.clipPath = w.style.transformOrigin = '';
  }
  function placeComp() {
    var wrap = document.querySelector('.pwr-board-wrap'), c = lay.screens[comp], w = wrap.clientWidth, h = wrap.clientHeight, k = Math.min(w / BOUNDS.w, h / BOUNDS.h), ox = (w - BOUNDS.w * k) / 2, oy = (h - BOUNDS.h * k) / 2;
    wrap.style.transform = ''; var top = wrap.getBoundingClientRect().top, B = c.box, ctl = 6 * 50 + 14, H = Math.max(230, h - 48 - ctl), z = Math.min((H - 12) / (B[3] * k), w * 0.42 / (B[2] * k)), y0 = 48 + (H - B[3] * k * z) / 2, x0 = (w - B[2] * k * z) / 2;
    function X(x) { return x0 + (x - B[0]) * k * z; } function Y(y) { return y0 + (y - B[1]) * k * z; }
    var l = ox + B[0] * k, t = oy + B[1] * k; wrap.style.transformOrigin = '0 0'; wrap.style.transform = 'translate(' + (x0 - l * z).toFixed(1) + 'px,' + (y0 - t * z).toFixed(1) + 'px) scale(' + z.toFixed(4) + ')';
    wrap.style.clipPath = 'inset(' + t.toFixed(1) + 'px ' + (w - l - B[2] * k).toFixed(1) + 'px ' + (h - t - B[3] * k).toFixed(1) + 'px ' + l.toFixed(1) + 'px)';
    el.comp.style.top = top + 'px'; el.comp.style.height = (48 + H) + 'px'; el.sheet.style.top = (top + 48 + H) + 'px';
    /* readings down each side beside their parts, never closer than one reading's height */
    ['l', 'r'].forEach(function (side) {
      var L = el.compReads.filter(function (q) { return q.d.side === side; }), step = Math.min(44, (H - 8) / L.length), y = 50;
      var Q = L.map(function (q) { return Y(q.d.to[1]) - 9; }); for (var i = 0; i < Q.length; i++) { Q[i] = Math.max(Q[i], i ? Q[i - 1] + step : y); } for (i = Q.length - 1; i >= 0; i--) Q[i] = Math.min(Q[i], (i === Q.length - 1 ? 48 + H - 34 : Q[i + 1] - step));
      L.forEach(function (q, i) {
        var x = side === 'l' ? x0 - 22 : x0 + B[2] * k * z + 22, n = el.compReads.indexOf(q), ly = Q[i] + 8, sx = side === 'l' ? x + 3 : x - 3, bend = side === 'l' ? x + 14 : x - 14;
        q.el.style.left = x.toFixed(1) + 'px'; q.el.style.top = Q[i].toFixed(1) + 'px';
        var via = (q.d.via || []).map(function (v) { return [X(v[0]), Y(v[1])]; }), pts = [[sx, ly], [bend, ly]].concat(via, [[X(q.d.to[0]), Y(q.d.to[1])]]), ch = el.compLeads.childNodes;
        ch[2 * n].setAttribute('points', pts.map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' ')); ch[2 * n + 1].setAttribute('cx', pts[pts.length - 1][0]); ch[2 * n + 1].setAttribute('cy', pts[pts.length - 1][1]); ch[2 * n + 1].setAttribute('r', 2.5);
      });
    });
  }

  function buildSheets() {
    var head = mk('div', 'pv-shead'); el.stitle = mk('b'); head.appendChild(el.stitle);
    head.appendChild(btn('pv-key', 'Close', function () { closeSheet(); }, 'Close')); el.sheet.appendChild(head);
    var body = mk('div', 'pv-sbody'); el.sheet.appendChild(body);
    var h = homes(), left = Object.keys(h).filter(function (i) { return !h[i]; });
    var all = {}; Object.keys(SHEETS).forEach(function (k) { all[k] = SHEETS[k]; });
    if (left.length) all.more = { title: 'More', rows: [r('', left, 2)] };
    Object.keys(all).forEach(function (k) {
      var g = mk('div', 'pv-group'); g.hidden = true;
      all[k].rows.forEach(function (w) {
        var row = mk('div', 'pv-row'); if (w.label) row.appendChild(mk('div', 'pv-lab', w.label));
        var cells = mk('div', 'pv-cells'); cells.style.gridTemplateColumns = 'repeat(' + w.cols + ', minmax(0, 1fr))';
        w.ids.forEach(function (i) { var t = tile(i); if (t) { t.classList.add('pv-tile'); if (k.indexOf('g_') === 0) t.classList.add('pv-trend'); cells.appendChild(t); numberBox(t); } });
        var onlyReads = w.ids.every(function (i) { var t = cells.querySelector('[data-item="' + i + '"]'); return !t || t.classList.contains('bd-value'); });
        if (w.label && onlyReads) row.classList.add('pv-inline');
        row.appendChild(cells); g.appendChild(row);
      });
      body.appendChild(g); sheets[k] = { el: g, title: all[k].title };
    });
  }

  /* Select now and once more after the tap: Safari's engine puts the caret back when the tap ends, and "700" went in as 700613 (2026-12-24). */
  function all(i) { i.select(); setTimeout(function () { if (document.activeElement === i) i.select(); }, 0); }
  function setButton(box) {
    var b = btn('pv-key pv-set', 'Set', function () { var i = box(); if (i && document.activeElement === i) i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' })); });
    b.addEventListener('mousedown', function (e) { e.preventDefault(); });   // the box keeps the focus until Set is pressed
    return b;
  }
  /* The older small board, which walkthroughs still use on a phone: its boxes are too small for a key inside, so one Set key stands
   * beside the box being typed in. Nothing is built on a wider screen or without a touch screen. */
  var OLD = '(max-width: 700px) and (pointer: coarse)', setBox = null;
  function hideSet() { setBox = null; if (setKey && setKey.parentNode) setKey.parentNode.removeChild(setKey); }
  function pick(e) { all(e.target); }
  function showSet(e) {
    var i = e.target, f = i.closest && i.closest('.pwr-board-stage .bd-num-frame'), wrap = f && f.closest('.pwr-board-wrap');
    if (on || !f || i.tagName !== 'INPUT' || !window.matchMedia(OLD).matches) return;
    if (!setKey) { setKey = setButton(function () { return setBox; }); setKey.classList.add('pv-set-old'); }
    setBox = i; wrap.appendChild(setKey); i.select(); i.addEventListener('click', pick, { once: true });   // typing replaces the old number, as in the sheets
    var r = f.getBoundingClientRect(), w = wrap.getBoundingClientRect(), x = r.right - w.left + 6, y = r.top - w.top + r.height / 2 - 22;
    if (x + 60 > w.width) x = r.left - w.left - 62;
    setKey.style.left = Math.max(0, x).toFixed(0) + 'px'; setKey.style.top = Math.max(0, Math.min(w.height - 44, y)).toFixed(0) + 'px';
  }

  /* A number box on a phone: a tap selects the old number, so typing replaces it, and a Set key stands beside it, because a
   * phone's number pad may have no Enter. Set presses the board's own Enter; a box left any other way behaves as on the desktop. */
  function numberBox(t) {
    var f = t.querySelector('.bd-num-frame'), i = f && f.querySelector('input'); if (!i) return;
    t.style.gridColumn = '1 / -1';
    var fresh = false, set = setButton(function () { return i; }); set.disabled = true;
    i.addEventListener('focus', function () { fresh = true; set.disabled = false; i.select(); });
    i.addEventListener('click', function () { if (fresh) all(i); fresh = false; });
    i.addEventListener('blur', function () { set.disabled = true; });
    f.appendChild(set);
  }

  /* ------------------------------------------------------------------ placing, on a size change only */
  function place() {
    var wrap = document.querySelector('.pwr-board-wrap'); if (!on || !wrap) return;
    var w = wrap.clientWidth, h = wrap.clientHeight, k = Math.min(w / BOUNDS.w, h / BOUNDS.h);
    var ox = (w - BOUNDS.w * k) / 2 - BOUNDS.x * k, oy = (h - BOUNDS.h * k) / 2 - BOUNDS.y * k;
    function at(e, x, y) { e.style.left = (ox + x * k).toFixed(1) + 'px'; e.style.top = (oy + y * k).toFixed(1) + 'px'; }
    READS.forEach(function (q) { at(q.el, q[2], q[3] + (q[6] || 0) * (lay && w <= 400 ? 0.9 : 1) / k); });   // q[6]: px below, a second line under the reading above
    CARDS.forEach(function (c) { at(c.el, c[3], c[4]); c.el.style.width = (c[5] * k).toFixed(1) + 'px'; });
    LINES.forEach(function (l) { at(l.el, l[1], l[2]); l.el.style.height = ((l[3] - l[2]) * k).toFixed(1) + 'px'; l.el.style.width = (12 * k).toFixed(1) + 'px'; });
    TAGS.forEach(function (t) { at(t.el, t[1], t[2]); });
    at(el.leads, 0, 0);
    LEADS.forEach(function (p, i) {
      var q = p.slice(2).map(function (c) { return [(c[0] * k).toFixed(1), (c[1] * k).toFixed(1)]; }), e = q[q.length - 1], n = el.leads.childNodes;
      n[2 * i].setAttribute('points', q.join(' ')); n[2 * i + 1].setAttribute('cx', e[0]); n[2 * i + 1].setAttribute('cy', e[1]); n[2 * i + 1].setAttribute('r', 2);
    });
    ZONES.forEach(function (z) {
      var zw = Math.max(44, z[4] * k), zh = Math.max(44, z[5] * k);
      at(z.el, z[2] - (zw / k - z[4]) / 2, z[3] - (zh / k - z[5]) / 2); z.el.style.width = zw.toFixed(1) + 'px'; z.el.style.height = zh.toFixed(1) + 'px';
    });
    if (comp) placeComp(); else if (open) reveal(); else if (lay) refit(w, h);
  }

  /* ------------------------------------------------------------------ sheets and panels */
  function toggleSheet(k, from) { if (over && TRAY[k] && !open) return showTray(k); if (over && screenOf(k)) return comp === screenOf(k) ? closeSheet() : openComp(screenOf(k)); toggle1(k, from); }
  function toggle1(k, from) { if (open === k) closeSheet(); else openSheet(k, from); }
  function openSheet(k, from) {
    if (comp) closeSheet();
    el.sheet.classList.remove('pv-tray');
    var s = sheets[k]; if (!s) return;
    setPanel(null);
    Object.keys(sheets).forEach(function (n) { sheets[n].el.hidden = n !== k; });
    el.stitle.textContent = s.title; open = k; el.sheet.classList.add('on');
    el.sheet.querySelector('.pv-sbody').scrollTop = 0;
    from0 = from || null; reveal();
  }
  /* The machine you tapped stays in view: the sheet is no taller than the room the machine leaves, and the diagram moves up once,
   * just far enough that the machine is not under the sheet. */
  function reveal() {
    var wrap = document.querySelector('.pwr-board-wrap'), y = 0;
    el.sheet.style.maxHeight = '';
    if (from0) {
      wrap.style.transform = '';
      var f = from0.getBoundingClientRect(), a = wrap.getBoundingClientRect().top;
      el.sheet.style.maxHeight = 'min(56dvh, ' + Math.max(200, el.bar.getBoundingClientRect().top - a - f.height - 8).toFixed(0) + 'px)';
      y = Math.max(0, Math.min(f.bottom + 5 - el.sheet.offsetTop, f.top - a - 2));
    }
    wrap.style.transform = y > 0 ? 'translateY(' + (-y).toFixed(0) + 'px)' : '';
  }
  function closeSheet() {
    if (comp) shutComp();
    if (!open) return; open = null; from0 = null; el.sheet.classList.remove('on'); if (tray) showTray(tray);
    var wrap = document.querySelector('.pwr-board-wrap'); if (wrap) wrap.style.transform = '';
  }
  var PANELS = { alarms: 'Alarms', chart: 'Chart', instructor: 'Instructor', menu: 'Menu', speed: 'Speed' };
  function togglePanel(p) { if (panel === p) setPanel(null); else { closeSheet(); setPanel(p); } }
  function setPanel(p) {
    var a = app(); if (!a) return;
    if (panel) a.classList.remove('pv-p', 'pv-p-' + panel);
    panel = p; if (!p || !on) { panel = null; return; }
    a.classList.add('pv-p', 'pv-p-' + p); el.ptitle.textContent = PANELS[p];
    if (p === 'instructor') hook.selectTab('instructor');
    if (p === 'chart') { window.dispatchEvent(new Event('resize')); hook.drawChart(); }
  }
  function playState() {
    var run = !$('playBtn').classList.contains('paused'); if (run === lastRunning || !el.play) return;
    lastRunning = run; el.play.textContent = run ? '❚❚' : '▶'; el.play.classList.toggle('pv-paused', !run); el.play.setAttribute('aria-label', run ? 'Pause' : 'Play');
    clock();
  }
  /* The line under the clock, always there so nothing moves: paused, why the clock slowed, or the plant time a fast clock has passed.
   * It and the speed key are written together from one answer (hook.clock), so they cannot disagree. */
  function clock() {
    var c = hook.clock(); put(el.clock.firstChild, $('clock').textContent); put(el.speed.firstChild, c.rate + '×'); put(el.note.firstChild, c.text);
    if (el.note.className !== 'pv-note' + c.cls) el.note.className = 'pv-note' + c.cls;
  }

  /* ------------------------------------------------------------------ every snapshot: text and colour, only when they change */
  function reading(id, s, how) {
    var d = drv();
    if (how === 'number') { var n = d.numberFor({ id: id }, s); return n == null ? null : { text: String(Math.round(n)), unit: d.numberUnit({ id: id, unit: '°F' }) || '°F' }; }
    var it = by[id] || { id: id }, o = d.valueFor(it, s);
    if (how === 'whole' && o && Math.abs(parseFloat(o.text)) >= 9.95) o = { text: (parseFloat(o.text) > 0 ? '+' : '') + Math.round(parseFloat(o.text)), color: o.color, unit: o.unit };   // no room for a decimal there
    return o && o.unit == null ? { text: o.text, color: o.color, unit: it.unit } : o;   // the authored unit where the formatter names none
  }
  function word(o) { return o == null ? '—' : String(o.text).trim() + (o.unit && !/^[%°\/]/.test(o.unit) ? ' ' : '') + (o.unit || ''); }
  /* A reading past its alarm is amber or red on the board (a class the board puts on the tile); the figure on the diagram follows its tile. */
  var CUE = { caution: '#ffd166', alarm: '#ff6a4d' };
  function show(node, rec, o) {
    var cue = rec.src && /ro-alarm-(caution|alarm)/.exec(rec.src.className);
    var w = word(o), u = rec.un ? /^(.*\d)( ?[^\d.]+)$/.exec(w) : null; put(node.firstChild, u ? u[1] : w); if (rec.un) put(rec.un, u ? u[2] : ''); var c = cue ? CUE[cue[1]] : (o && o.color) || '';
    if (rec.c !== c) { node.style.color = c; rec.c = c; }
  }
  function surWord(s) { var o = reading('imro6qsncb9', s); return o && { text: o.text, color: o.color }; }   // decades a minute; the sheet has the unit
  function rhrWord(s) { return { text: drv().buttonActive({ id: 'ims3wg27iif' }, s) ? 'In use' : 'Isolated' }; }
  function plain(o) { return o && /^[A-Z ]{4,}$/.test(o.text) ? { text: o.text.charAt(0) + o.text.slice(1).toLowerCase(), color: o.color } : o; }   // STANDBY -> Standby, as the other cards write it; RHR stays
  function injWord(s) {
    var f = reading('ims3w1cb6jc', s), m = reading('ims3w61jjbi', s);
    return f && parseFloat(f.text) > 0 ? { text: f.text, unit: f.unit, color: m && m.color } : plain(m);
  }
  function tick(s) {
    if (!hook || !s) return;
    var moved = prepared && wanted() !== on; if (moved) hook.rebuild();
    /* The player just started something guided: the older layout opens at its text. Asked here, not where the layout changes, because a
     * start that changes the plant rebuilds the board by itself (prepare) before this is reached. */
    if (left0) { left0 = false; if (hook.guided()) hook.showGuide(); }
    if (moved) return;
    if (!on || !el.over) return;
    READS.concat(comp ? el.compReads : []).forEach(function (q) { if (q.key === 'imsgsup' || q.g != null) return; show(q.v, q, typeof q[0] === 'function' ? q[0](s) : q[5] === 'plain' ? plain(reading(q[0], s)) : reading(q[0], s, q[5])); });
    CARDS.forEach(function (c) { show(c.v, c, typeof c[2] === 'function' ? c[2](s) : reading(c[2], s)); });
    LINES.forEach(function (l) { var o = reading(l[0], s), run = !!o && parseFloat(o.text) > 0; if (l.run !== run) { l.el.classList.toggle('on', run); l.run = run; } });
    GAUGES.forEach(function (g) {
      put(g.v.firstChild, g.src.textContent); put(g.u.firstChild, g.unit ? g.unit.textContent : '');
      var c = g.src.style.color + g.src.className;   // the board reddens a reading past its alarm by a class
      if (g.c !== c) { g.v.style.color = getComputedStyle(g.src).color; g.c = c; }
    });
    TAGS.forEach(function (t) {
      var run = t[3](s); if (t.on !== run) { t.el.classList.toggle('on', run); t.on = run; }
      if (run && t.v) put(t.v.firstChild, word(reading(t[4], s)));
    });
    if (over) reveals(s);
    clock();
    var act = 0, fresh = 0; (s.alarms || []).forEach(function (a) { if (a.state !== 'clear') act++; if (a.state === 'active_unacknowledged') fresh++; });
    put(el.alarms.firstChild, 'Alarms ' + act);
    if (el.alarms._new !== !!fresh) { el.alarms.classList.toggle('pv-new', !!fresh); el.alarms._new = !!fresh; }
    if (el.alarms._act !== !!act) { el.alarms.classList.toggle('pv-act', !!act); el.alarms._act = !!act; }
  }

  function check() { if (hook && prepared && wanted() !== on) { hook.rebuild(); left0 = false; } }   // the phone was turned: nothing was started
  function init(h) {
    hook = h;
    document.addEventListener('focusin', showSet); document.addEventListener('focusout', function (e) { if (e.target === setBox) hideSet(); });
    window.addEventListener('resize', check); window.addEventListener('orientationchange', check);
    /* a rod button held while the page goes away never gets its finger-up */
    window.addEventListener('pagehide', function () { if (on) release(); }); document.addEventListener('touchcancel', function () { if (on) release(); });
    window.addEventListener('blur', function () { if (on) release(); });
    document.addEventListener('visibilitychange', function () { if (on && document.hidden) release(); });
    if (prepared && wanted() !== on) hook.rebuild();
  }

  RD.PhoneView = { init: init, prepare: prepare, mounted: mounted, tick: tick, active: function () { return on; },
    homes: homes, open: function () { return open; }, openSheet: openSheet, layout: function () { return lay; }, closeSheet: closeSheet, panel: function () { return panel; }, sheets: function () { return Object.keys(sheets); } };
})();
