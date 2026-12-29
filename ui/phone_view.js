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
      r('Heaters', ['ims5gprvl7n'], 1), r('', ['imro969lnex', 'imro96ei9hd', 'imro96h8lip']), r('Heaters by hand', ['imro96mj15p']),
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
      r('Mode', ['ims3w61jjbi'], 1), r('Flow', ['ims3w1cb6jc'], 1), r('Injection pressure', ['ims3w1lj7n6'], 1), r('', ['imrldymb837', 'imrldz0wqds', 'imrle1mc0lk']),
      r('Accumulators', ['imrppztrng1', 'imrpq0n2ujv', 'imrppyp0wfo']), r('Accumulator valve', ['bdVlvAccum'], 1)] },
    cooldown: { title: 'Cooldown system (RHR)', rows: [
      r('', ['ims3wg27iif', 'ims3xfeye1q']), r('Cooler flow', ['ims3xu86zm5']), r('', ['bdRhrCooldownRate'], 1)] },
    containment: { title: 'Containment', rows: [r('Pressure', ['bdCtmtPress'], 1)] },
    sg: { title: 'Steam generator', rows: [
      r('Steam pressure', ['imrr1gwi93j'], 1), r('Steam temperature', ['imsgt98wjjc'], 1), r('Steam flow', ['ims3wm0d0bu'], 1), r('Feed flow', ['imrsgkz4lq0'], 1), r('Feed', ['ims89lnqmip'], 1),
      r('', ['imrsgjmrjfg', 'imrsgjuh7l0', 'imrsgjwq1q0']), r('Feed by hand', ['imro8xhy2me', 'bdMfwRestore']), r('Condensate polisher', ['imrqrouhrdr'], 1)] },
    aux: { title: 'Auxiliary feed', rows: [
      r('Flow', ['imrmstovyli'], 1), r('Auxiliary pump', ['imrmsu1bl4r'], 1), r('Pumps', ['ims3xw3vue6'], 1), r('', ['imrmssr9ihq', 'imrmssoa137']), r('Auxiliary feed valve', ['bdVlvAfw'], 1)] },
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

  /* The pipes from the three supply cards to the loop: reading, x, y at the pipe they join, y at the card, the board's own pipe.
   * Gray while nothing flows, blue while their system delivers: the plant's own flow when the drawing is a cutaway (wiring DR), else the reading. */
  var LINES = [['ims3w1cb6jc', 720, 581, 661, 'pms3ytv6lm2'], ['imsgti1p0rm', 912, 581, 661, 'pms3l178g39'], ['imrmstovyli', 1132, 395, 661, 'pms31ro0qi0']];

  var hook = null, on = false, prepared = false, ctx = null, el = {}, sheets = {}, open = null, panel = null, lastRunning = null, obs = null, ro = null, by = {}, builtW = 0, from0 = null, left0 = false, setKey = null, comp = null, tray = null, comps = {}, since = {}, reads4 = {};
  /* ?phone=a: every reading on the drawing. ?phone=overview: a prototype (owner, 2026-12-24: "Should this screen just give an overview of the
   * most important data and component screens give more detail"). Both take ui/phone_layout.js in place of the tables above. */
  var lay = null, which = (/[?&]phone=(a|overview)\b/.exec(location.search) || [])[1], over = which === 'overview', fit = null;
  function guess(w) {   // the diagram's height in board units, before the page is there
    var probe = mk('div'); probe.style.cssText = 'position:fixed;visibility:hidden;padding:env(safe-area-inset-top) 0 env(safe-area-inset-bottom)'; document.body.appendChild(probe);
    var safe = probe.offsetHeight; document.body.removeChild(probe);
    return (window.innerHeight - safe - 157) / (w / RD.PhoneLayout.width);   // 157: the clock's row, the gauges and the bottom bar
  }
  function pickLayout() {
    if (!which || !RD.PhoneLayout) return;
    var L = RD.PhoneLayout, w = window.innerWidth, at = w + 'x' + window.innerHeight, h = fit && fit.at === at ? fit.h : guess(w);
    lay = L.build(h, over, w / L.width); BOUNDS = lay.bounds; READS = lay.reads; LEADS = lay.leads; ZONES = lay.zones; TAGS = []; CARDS = []; LINES = []; drawExtra();
    READS.forEach(function (q) { q.key = q[0]; if (WORDS[q[0]]) q[0] = WORDS[q[0]]; });
  }
  /* The height above is worked out before the page is there. If the diagram got another (a safe area the browser named late), build once more for it. */
  function refit(w, h) {
    var L = RD.PhoneLayout, H = h / (w / L.width), at = w + 'x' + window.innerHeight;
    if (open || panel || (fit && fit.at === at) || (Math.abs(Math.max(L.minH, H) - BOUNDS.h) < 12 && window.innerWidth === builtW) || /INPUT|TEXTAREA/.test((document.activeElement || {}).tagName)) return;
    var g = guess(window.innerWidth); fit = { at: at, h: Math.abs(g - H) < 12 ? g : H };   // near enough, the first guess: the plant stands as on a page opened at this size
    setTimeout(function () { if (on) hook.rebuild(); }, 0);
  }
  /* A size that changed under an open screen, sheet or panel is fitted once that is closed, and not while another opens in its place. */
  function settle() { if (lay) setTimeout(function () { var w = document.querySelector('.pwr-board-wrap'); if (on && lay && w && w.clientHeight) refit(w.clientWidth, w.clientHeight); }, 0); }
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
  var WORDS = { block: opened('imrppb3kuav'), adv: opened('imsgu6qi776'), msiv: opened('imrpp99kx2y'), trip: function (s) { var o = reading('bdDtMargin', s); return o && { text: o.text.replace(' MGN', ''), unit: o.unit, color: o.color }; },
    surWord: function (s) { return surWord(s); }, injWord: function (s) { return injWord(s); }, rhrWord: function (s) { return rhrWord(s); },
    acc: function (s) { var o = reading('imrpq0n2ujv', s); return o && { text: o.text, unit: '%', color: o.color }; },
    letdown: function (s) { return reading('imsgti0gnpf', s); } };
  /* the tile whose alarm mark such a reading takes */
  var MARK = { surWord: 'imro6qsncb9', injWord: 'ims3w1cb6jc', acc: 'imrpq0n2ujv', letdown: 'imsgti0gnpf', adv: 'bdAdvPct', block: 'bdVlvBlock', msiv: 'bdVlvMsiv', trip: 'bdDtMargin', rhrWord: 'ims3wg27iif' };
  function $(id) { return document.getElementById(id); }
  function app() { return document.querySelector('.app'); }
  function drv() { return RD.PwrBoardDriver; }
  function mk(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function put(node, t) { if (node.nodeValue !== t) node.nodeValue = t; }
  function cp(o) { return JSON.parse(JSON.stringify(o)); }

  function wanted() {
    if (RD.BoardPhone && RD.BoardPhone.asked) return false;   // the new board has its own page for a phone; this one is the classic board's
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
    if (comp) shutComp();   // kept, it hid every part of the next drawing: a phone turned on its side was empty (2026-12-25)
    if (obs) { obs.disconnect(); obs = null; }
    if (ro) { ro.disconnect(); ro = null; }
    Object.keys(el).forEach(function (k) { if (el[k] && el[k].parentNode && el[k].nodeType === 1) el[k].parentNode.removeChild(el[k]); });
    el = {}; sheets = {}; comps = {}; reads4 = {}; open = null; from0 = null; setPanel(null);
    /* what was last drawn belongs to the elements that just went: kept, a red pressure came back green after a rotation */
    READS.concat(CARDS, GAUGES).forEach(function (q) { q.c = null; }); LINES.forEach(function (l) { l.run = null; }); TAGS.forEach(function (t) { t.on = null; });
  }
  function prepare(c, main) {
    if (RD.BoardPhone && RD.BoardPhone.asked && !on) { RD.BoardPhone.prepare(main); return; }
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
    el.alarms = btn('pv-key', 'Alarms 0', function () { togglePanel('alarms'); }); el.alarms.setAttribute('data-alarms-key', '');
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
    injWord: some(injWord), rhrWord: function (s) { return rhrWord(s).text !== 'Isolated'; }, imrmstovyli: some('imrmstovyli'), imsgt6qmdgx: some('imsgt6qmdgx'), imsgunuyvon: some('imsgunuyvon'),
    adv: function (s) { return WORDS.adv(s).text !== 'Shut'; }, block: function (s) { return WORDS.block(s).text !== 'Open'; }, acc: function (s) { return !!(s.instruments || {}).accumulators_discharging; },
    surWord: function (s) { var m = (s.instruments || {}).plant_mode; return m === 2 || (m === 3 && some('imrpk4pjcpd')(s)); }   // Mode 2, Startup; or Mode 3 with the control rods coming out
  };
  /* 0 normal, 1 amber, 2 red: the board's own answer, by the mark on the tile and then by the hue the driver gave the figure */
  function badness(q, o) {
    var m = q.src && /ro-alarm-(caution|alarm)/.exec(q.src.className); if (m) return m[1] === 'alarm' ? 2 : 1;
    var c = /^#(..)(..)(..)$/.exec((o && o.color) || ''); if (!c) return 0; var r = parseInt(c[1], 16), g = parseInt(c[2], 16), b = parseInt(c[3], 16);
    return r > 150 && r > g * 1.15 && g > b * 0.9 ? (g < r * 0.55 ? 2 : 1) : 0;
  }
  /* WHAT NEEDS ATTENTION FIRST. (1) The alarm table's own priority: critical, warning, caution; a figure the board reddens with no alarm of its
   * own counts as a warning, an amber one as a caution. (2) Of two alike, the one on a quantity that trips the reactor or starts safety
   * injection (the running plant's published trip list) in the direction of its alarm. (3) Of two still alike, the newer. An alarm belongs to
   * the readings that show its instrument (the board's own answer, readoutDeps), a station blackout to what was moving the coolant: the cooldown system if lined up, else the coolant pumps; one whose instrument no reading shows, or not in every
   * state of the plant, is placed here: on a reading, or with @ on a sheet. verify_phone_ui.js (o_homes) goes through the plant's whole alarm table. */
  var PRIO = { critical: 3, warning: 2, caution: 1 }, PLACE = { rcp_trip: 'imsgteavgid', rcp_cavitation: 'imsgteavgid', pzr_heaters_shed: 'ims5gprvl7n', pzr_level_low: 'ims2immon9z', pzr_level_dev_low: 'ims2immon9z',
    pzr_level_dev_high: 'ims2immon9z', rod_limit_approach: 'imrpk4pjcpd', rod_limit: 'imrpk4pjcpd', rod_max_travel: 'imrpk4pjcpd', ctmt_h2_hi: 'bdCtmtPress', ctmt_h2_burn: 'bdCtmtPress', prt_temp_hi: 'imrsgch20pv',
    otdt_approach: 'bdDtMargin', opdt_approach: 'bdDtMargin', sr_high_flux: 'imro6qutiht', hi_flux_shutdown: 'imro6qutiht', msiv_closed: 'bdVlvMsiv', rhr_not_aligned: 'rhrWord', hpi_active: 'injWord', accum_aligned: 'imrpq0n2ujv',
    turbine_trip: 'imrppeh5hkb', load_imbalance: 'ims2imn1nny', hotwell_lvl_lo: '@condenser', hotwell_lvl_hi: '@condenser', cst_lvl_lo: '@aux' };
  var GHOME = { ims2immsvn6: 'pressurizer', ims2immon9z: 'pressurizer', ims2imn1nny: 'sg', imrzl4b7g9m: 'rods', ims2immk7ks: 'rods' };   // a gauge's alarm, and where its quantity is controlled
  function troubles(s) {   // reading id -> [priority, protects, since]
    var P = ctx.protection && ctx.protection(), rows = {}, trips = ((s.rps_state || {}).trip_setpoints) || [], out = {}, live = {}, mode = (s.instruments || {}).plant_mode;
    ((P && P.alarms) || []).forEach(function (a) { rows[a.id] = a; });
    (s.alarms || []).forEach(function (a) {
      var w = rows[a.id], p = a.state !== 'clear' && PRIO[a.priority]; if (!p || !w || w.instrument === 'tavg_rate') return;   // the rate alarms name no one part
      live[a.id] = since[a.id] = since[a.id] || Date.now(); var k = w.instrument + mode, own = a.id === 'sbo' ? (s.instruments.rhr_valve_open ? 'rhrWord' : 'imsgteavgid') : PLACE[a.id], ids = own ? [own] : reads4[k] || drv().readoutDeps(w.instrument, s); if (ids.length) reads4[k] = own ? reads4[k] : ids;   // an empty answer is asked again: a reading can be blank when its alarm comes in
     
      var r = [p, trips.some(function (x) { return x.instrument === w.instrument && x.direction === w.direction; }) ? 1 : 0, since[a.id]]; ids.forEach(function (i) { if (!out[i] || worse(r, out[i]) < 0) out[i] = r; });
    });
    Object.keys(since).forEach(function (i) { if (!live[i]) delete since[i]; }); return out;
  }
  function worse(a, b) { return b[0] - a[0] || b[1] - a[1] || b[2] - a[2]; }
  function pointed(q) { return !!q.src && (/ckl-(step|watch|check)-glow/.test(q.src.className) || !!q.src.querySelector('[class*="-glow"]')); }
  function valueOf(q, s) { return typeof q[0] === 'function' ? q[0](s) : q[5] === 'plain' ? plain(reading(q[0], s)) : reading(q[0], s, q[5]); }
  function placeOf(id) { var k = id.charAt(0) === '@' ? id.slice(1) : GHOME[id] || sheetIds()[id]; return !k || /^g_/.test(k) ? null : screenOf(k) || k; }   // an alarm's home where no reading on the drawing has it
  function home(q) { var k = sheetIds()[MARK[q.key] || q.key]; return screenOf(k) || k; }
  function reveals(s) {
    var now = Date.now(), away = [], cover = tray && !open && !panel ? el.sheet.getBoundingClientRect().top : null, T = troubles(s);
    READS.forEach(function (q) {
      if (q.key === 'imsgsup') return;
      var b = badness(q, valueOf(q, s)), t = T[q.key] || T[MARK[q.key]]; if (t) b = Math.max(b, t[0] === 3 ? 2 : 1);
      if (b) { if (!q.bad) q.from = now; q.badAt = now; q.bad = b; q.rank = t || [b, 0, q.from]; } else if (q.badAt) { q.rank = [0, 0, q.from]; if (now - q.badAt >= HOLD) q.badAt = q.bad = 0; }
      if (b || (USED[q.key] && USED[q.key](s)) || pointed(q)) q.at = now;
      var see = ALWAYS.indexOf(q.key) >= 0 || (q.at && now - q.at < HOLD); if (see !== q.see) { q.see = see; q.el.classList.toggle('pv-off', !see); [].forEach.call(el.leads.querySelectorAll('[data-of="' + q.key + '"]'), function (l) { l.classList.toggle('pv-off', !see); }); }
      var it = { home: home(q), name: q[1], bad: q.bad || 0, rank: q.bad ? q.rank : [0, 0, q.at || 0] };
      if (cover !== null) { if (see && (q.bad || ALWAYS.indexOf(q.key) < 0) && q.el.getBoundingClientRect().bottom > cover) away.push(it); }   // under the tray: running is enough, unless it always stands there
      else if (q.bad && it.home && it.home !== (comp || open)) away.push(it);
    });
    if (cover === null) Object.keys(T).forEach(function (g) { var t = T[g], h = placeOf(g); if (h && h !== (comp || open)) away.push({ home: h, bad: t[0] === 3 ? 2 : 1, rank: t }); });
    READS.forEach(function (q) {   // a reading the tray cuts through is hidden whole; its marker stands for it
      var u = cover !== null && q.el.getBoundingClientRect().bottom > cover; if (u === !!q.under) return; q.under = u;
      [q.el].concat([].slice.call(el.leads.querySelectorAll('[data-of="' + q.key + '"]'))).forEach(function (x) { x.classList.toggle('pv-under', u); });
    });
    if (comp) comps[comp].reads.forEach(function (q) { if (q.g != null) { var g = GAUGES[q.g]; put(q.v.firstChild, g.v.textContent); put(q.un, (/^[a-z]/i.test(g.u.textContent) ? ' ' : '') + g.u.textContent); q.v.style.color = g.v.style.color; } });
    /* on a component's screen, a sheet or a panel: which other component has something abnormal, the most important first */
    var hid = cover === null && !(comp || open || panel), names = []; if (!hid) { away.sort(function (x, y) { return worse(x.rank, y.rank); }); away.forEach(function (a) { if (names.indexOf(a.home) < 0) names.push(a.home); }); }
    el.marks.forEach(function (m) {
      var t = names.length ? (cover === null ? titleOf(names[0]) : away[0].name) + (names.length > 1 ? ' +' + (names.length - 1) : '') : ''; m.hidden = !t || (m === el.trayMark) !== (cover !== null); m.to = names[0]; put(m.firstChild, t); m.classList.toggle('pv-red', !!t && away[0].bad === 2); m.classList.toggle('pv-run', !!t && !away[0].bad);
    });
  }
  /* The control tray (owner, 2026-12-24: "show the whole plant with certain controls so the user can see the affects. Things like gen output, rod
   * and boron control"): one row of keys over the bottom strip of the drawing, which does not move. The player opens, switches and closes it;
   * a component's screen, a sheet or a panel stands over it and gives it back. The tiles are the sheets' own. */
  var TRAY = { turbine: 'Turbine', rods: 'Rods', boron: 'Boron' }, last = 'rods';
  var TROWS = [['imro8rmka2y', 'Load'], ['bdLoadRate', 'Rate'], ['imrpk6qzjq8', 'Control rods'], ['imrpk8169ds', 'Speed'], ['imrpq29jo7t', 'Boron target']], INTRAY = TROWS.map(function (x) { return '[data-item="' + x[0] + '"]'; }).join();
  function buildTray() {
    var h = mk('div', 'pv-tabs'); el.tabs = {};
    Object.keys(TRAY).forEach(function (k) { h.appendChild(el.tabs[k] = btn('pv-key', TRAY[k], function () { showTray(k); })); });
    h.appendChild(btn('pv-key pv-more', 'More', function () { if (screenOf(tray)) openComp(screenOf(tray)); else toggle1(tray); }, 'All controls and readings of this part')); h.appendChild(btn('pv-key pv-x', '✕', hideTray, 'Close the controls'));
    el.sheet.insertBefore(h, el.sheet.firstChild);
    TROWS.forEach(function (x) {
      var w = el.sheet.querySelector('[data-item="' + x[0] + '"]').closest('.pv-row'), l = w.querySelector('.pv-lab'); w.classList.add('pv-t'); if (!l) { l = w.insertBefore(mk('div', 'pv-lab pv-tonly', x[1]), w.firstChild); } w.setAttribute('data-t', x[1]);
    });
    /* Every key that acts while it is held (the rods, and the steps of a number box, which the board speeds up): a finger that slides off lets go. Each finger has its own key: a second one resting on the tray does not take the first one's place. */
    var held = {}; el.sheet.addEventListener('pointerdown', function (e) { held[e.pointerId] = e.target.closest('.bd-num-steps button, [data-item="imrpk6qzjq8"] button, [data-item="imrpk79mwng"] button, [data-item="imrpnyaxsb3"] button, [data-item="imrpnyf37ju"] button'); }, true);
    el.sheet.addEventListener('contextmenu', function (e) { if (e.target.closest('button')) e.preventDefault(); });
    el.sheet.addEventListener('pointermove', function (e) { var k = held[e.pointerId]; if (!k) return; var r = k.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) { held = {}; release(); } });
    ['pointerup', 'pointercancel'].forEach(function (n) { el.sheet.addEventListener(n, function (e) { delete held[e.pointerId]; }); });
    el.trayMark = marker(); el.trayMark.classList.add('pv-tmark'); app().appendChild(el.trayMark); if (tray) showTray(tray);
  }
  function showTray(k) {
    if (tray !== k) release(); tray = last = k; Object.keys(sheets).forEach(function (n) { sheets[n].el.hidden = n !== k; }); el.sheet.classList.add('on', 'pv-tray');
    Object.keys(TRAY).forEach(function (n) { el.tabs[n].classList.toggle('pv-here', n === k); el.tabs[n].setAttribute('aria-pressed', String(n === k)); }); el.ctl.classList.add('pv-here'); again();
  }
  function hideTray() { release(); tray = null; el.sheet.classList.remove('on', 'pv-tray'); el.ctl.classList.remove('pv-here'); again(); }
  /* While the clock stands no snapshot comes, so what is covered and what needs attention are worked out again at every open and close. */
  function again() { var s = RD.PwrBoard.lastSnapshot(); if (on && over && el.marks && s) reveals(s); }
  function marker() { var m = btn('pv-key pv-mark', ' ', function () { var k = m.to; setPanel(null); closeSheet(); if (screenOf(k)) openComp(screenOf(k)); else openSheet(k); }); m.hidden = true; el.marks.push(m); return m; }

  /* A component's own screen: the drawing itself is enlarged on that part and everything else on it is hidden, so the art, its water and its
   * moving parts are the board's. Its readings stand round it; its keys are the sheet's, below. Every part has one but the
   * containment, which is not drawn on a phone, and the boron, whose keys are in the tray; those two keep a sheet. */
  function bare() { return { text: '' }; }
  function screenOf(k) { return over && lay && lay.screens && lay.screens[k] ? lay.screens[k].name : null; }
  function titleOf(k) { return screenOf(k) ? lay.screens[k].title : SHEETS[k].title; }
  function buildComp() {
    el.marks = []; el.sheet.querySelector('.pv-shead').insertBefore(marker(), el.sheet.querySelector('.pv-shead .pv-key')); el.panelHead.insertBefore(marker(), el.panelHead.lastChild);
    var NS = 'http://www.w3.org/2000/svg';
    Object.keys(lay.screens).forEach(function (k) {
      var c = lay.screens[k]; if (comps[c.name]) return; var root = el['comp_' + c.name] = mk('div', 'pv-comp'), C = comps[c.name] = { root: root }; root.hidden = true;
      var h = mk('div', 'pv-chead'); h.appendChild(btn('pv-key pv-back', '‹ Plant', function () { closeSheet(); })); h.appendChild(mk('b', '', c.title)); h.appendChild(marker()); root.appendChild(h);
      C.leads = document.createElementNS(NS, 'svg'); C.leads.setAttribute('class', 'pv-leads'); root.appendChild(C.leads);
      C.reads = c.reads.map(function (d) {
        var q = [d.bare ? bare : WORDS[d.id] || d.id, d.name, 0, 0, '', d.how || '']; q.key = d.id; q.d = d; if (d.gauge) GAUGES.forEach(function (g, i) { if (g[0] === d.gauge) q.g = i; });
        q.src = el.sheet.querySelector('[data-item="' + (MARK[d.id] || d.id) + '"]'); q.el = mk('div', 'pv-read pv-s' + (d.side === 'l' ? ' pv-r' : '')); q.el.setAttribute('data-of', 'c-' + d.id); if (d.bare) q.el.classList.add('pv-bare'); q.el.appendChild(mk('i', '', d.name)); q.v = mk('b'); q.v.appendChild(document.createTextNode('')); q.un = document.createTextNode(''); q.v.appendChild(mk('u')).appendChild(q.un); q.el.appendChild(q.v); root.appendChild(q.el);
        q.line = document.createElementNS(NS, 'polyline'); q.dot = document.createElementNS(NS, 'circle'); [q.line, q.dot].forEach(function (x) { x.setAttribute('data-of', 'c-' + d.id); C.leads.appendChild(x); }); return q;
      });
      app().appendChild(root);
    });
    /* the keys, two columns side by side so that the drawing gets the height */
    Object.keys(comps).forEach(function (k) {
      var C = comps[k], g = mk('div', 'pv-cgrid'); C.loans = []; C.modes = []; sheets[k].el.appendChild(g);
      lay.screens[k].keys.forEach(function (c) { if (typeof c[0] === 'string') return cell(C, g, c); var two = g.appendChild(mk('div', 'pv-two')); c.forEach(function (x) { cell(C, two, x); }); });
    });
    el.sheet.querySelector('.pv-sbody').addEventListener('scroll', below);
    function cell(C, to, d) {
      var c = mk('div', 'pv-cc'), z = mk('div', 'pv-cells'), l = d[0] && c.appendChild(mk('div', 'pv-lab', d[0])); z.style.gridTemplateColumns = 'repeat(' + d[1].length + ', minmax(0, 1fr))'; c.appendChild(z); to.appendChild(c);
      if (d[3]) C.modes.push([l.firstChild, d]);
      if (d[2]) l.appendChild(el.sheet.querySelector('[data-item="' + d[2] + '"]'));   // a controller's own word: HOLDING, MANUAL, OFF, ISOLATED
      d[1].forEach(function (i) {
        var t = el.sheet.querySelector('[data-item="' + i + '"]'), old = t.closest('.pv-row');
        if (old.querySelector(INTRAY)) { C.loans.push([t, z, t.parentNode]); return; }   // a key of the control tray comes over while its screen is open (lend)
        z.appendChild(t); if (!old.querySelector('.pv-tile')) old.parentNode.removeChild(old);
      });
    }
  }
  function lend(k, out) { comps[k].loans.forEach(function (x) { x[out ? 1 : 2].appendChild(x[0]); }); }
  /* Keys that do not all fit scroll, and a line at the bottom says so until the last one is in sight. */
  function below() { var b = el.sheet.querySelector('.pv-sbody'); el.sheet.classList.toggle('pv-below', !!comp && b.scrollHeight - b.clientHeight - b.scrollTop > 4); }
  function openComp(k) {
    setPanel(null); openSheet(k); comp = k; lend(k, true); app().classList.add('pv-incomp'); comps[k].root.hidden = false;
    if (RD.PwrBoard.lastSnapshot()) tick(RD.PwrBoard.lastSnapshot()); placeComp();
  }
  /* What stays of the drawing: the screen's own parts and pipes, and of the flanges, which the board draws beside the pipes with no name, those that
   * stand on one of these parts. The board may draw its pipes anew at any size, so this is asked at each placing. */
  function keepParts(c) {
    var st = document.querySelector('.pwr-board-stage'), K = c.keep.map(tile).filter(Boolean).map(function (e) { return e.getBoundingClientRect(); }), under = st.querySelector('[data-pipe]').parentNode;
    [].forEach.call(st.querySelectorAll('[data-item],[data-pipe]'), function (e) { e.classList.toggle('pv-keep', c.keep.indexOf(e.getAttribute('data-item') || e.getAttribute('data-pipe')) >= 0); e.classList.toggle('pv-plain', !!c.plain && e.getAttribute('data-item') === c.plain); });
    [].forEach.call(under.childNodes, function (e) {
      if (!e.querySelector || e.hasAttribute('data-pipe') || !e.querySelector('[data-role="flange"]')) return; var r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      e.classList.add('pv-fl'); e.classList.toggle('pv-keep', K.some(function (q) { return x > q.left - 3 && x < q.right + 3 && y > q.top - 3 && y < q.bottom + 3; }));
    });
  }
  function shutComp() {
    if (comps[comp]) { release(); comps[comp].root.hidden = true; lend(comp); } comp = null; app().classList.remove('pv-incomp'); el.sheet.style.top = ''; el.sheet.classList.remove('pv-below'); zoom('', '', '');
  }
  /* The zoom stands on the drawing (.pwr-board-stage) in the CSS properties translate and scale, which come before the board's own transform there and
   * leave it alone. On the box round it (.pwr-board-wrap) it changed what the board measures: a new screen size then fitted the drawing to the
   * enlarged box, and it stayed wrong. At a teardown both can be gone already. */
  function zoom(at, by, clip) {
    var w = document.querySelector('.pwr-board-wrap'), g = w && w.querySelector('.pwr-board-stage'); if (w) w.style.clipPath = clip; if (g) { g.style.translate = at; g.style.scale = by; }
  }
  /* The part's piece of the drawing as large as the room above the keys and between the two columns of readings lets it be. Each reading stands
   * level with its point on the drawing, so its line runs straight; where two would touch, they move apart and a line takes one square step. */
  function placeComp() {
    var wrap = document.querySelector('.pwr-board-wrap'), c = lay.screens[comp], C = comps[comp], w = wrap.clientWidth, h = wrap.clientHeight, k = Math.min(w / BOUNDS.w, h / BOUNDS.h), ox = (w - BOUNDS.w * k) / 2, oy = (h - BOUNDS.h * k) / 2, GAP = 14;
    wrap.style.transform = ''; keepParts(c); var top = wrap.getBoundingClientRect().top, B = c.box, H = Math.max(c.least || 150, h - 48 - c.ctl), side = { l: 0, r: 0 }, hh = C.reads[0].el.offsetHeight, ROW = hh + 14;
    C.reads.forEach(function (q) { if (!q.d.pos) side[q.d.side] = Math.max(62, side[q.d.side], q.el.firstChild.offsetWidth, q.d.wide || 0); });
    if (!side.l && !side.r) GAP = 0;
    var room = w - 12 - side.l - side.r - 2 * GAP, z = Math.min((H - 6) / (B[3] * k), room / (B[2] * k)), zr = Math.min((H - 6 - 2 * ROW) / (B[3] * k), (w - 12) / (B[2] * k)), rows = zr > z && C.reads.every(function (q) { return q.d.row; });
    if (rows) z = zr; var dw = B[2] * k * z, dh = B[3] * k * z, gap = GAP + Math.max(0, Math.min(12, (room - dw) / 2)), y0 = 48 + (H - dh) / 2, x0 = rows ? (w - dw) / 2 : (w - dw - side.l - side.r - 2 * gap) / 2 + side.l + gap;
    var l = ox + B[0] * k, t = oy + B[1] * k; zoom((x0 - l * z).toFixed(1) + 'px ' + (y0 - t * z).toFixed(1) + 'px', z.toFixed(4), 'inset(' + [y0, w - x0 - dw, h - y0 - dh, x0].map(function (v) { return v.toFixed(1) + 'px'; }).join(' ') + ')');
    C.root.style.top = top + 'px'; C.root.style.height = (48 + H) + 'px'; el.sheet.style.top = (top + 48 + H) + 'px'; below();
    function rect(id) { return tile(id).getBoundingClientRect(); }
    function inside(id, v) { var g = tile(id).querySelector('svg[viewBox]'), m = g.getScreenCTM(); return [m.a * v[0] + m.e, m.d * v[1] + m.f - top]; }
    C.reads.forEach(function (q) {   // the points on the drawing, from the drawing as it now stands
      var d = q.d, r = rect(d.at[0]), b = d.role && tile(d.at[0]).querySelector('[data-role="' + d.role + '"]'); b = b && b.getBoundingClientRect();
      q.to = d.v ? inside(d.at[0], d.v) : [r.left + d.at[1] * r.width, r.top + d.at[2] * r.height - top]; if (b && b.height) q.to[1] = b.top + b.height / 2 - top; q.y = q.to[1]; q.up = null;
      if (d.under) { var u = rect(d.under[0]); q.y = u.bottom - top + 5; q.up = (u.left + inside(d.under[1], [160, 0])[0]) / 2; }
    });
    /* they push each other apart along their column or row until none touches its neighbour: o[i] = where the middle of each wants to be, half[i] = half its size */
    function spread(Q, want, half, lo, hi, air) {
      var at = Q.map(want), n = Q.length, m, i, o; function need(i) { return half(Q[i]) + half(Q[i - 1]) + air; }
      for (m = 0; m < 200; m++) { at[0] = Math.max(lo + half(Q[0]), at[0]); at[n - 1] = Math.min(hi - half(Q[n - 1]), at[n - 1]); for (i = 1; i < n; i++) { o = need(i) - (at[i] - at[i - 1]); if (o > 0) { at[i] += o / 2; at[i - 1] -= o / 2; } } }
      return at;
    }
    function draw(q, x, y, p) {
      q.el.style.left = x.toFixed(1) + 'px'; q.el.style.top = y.toFixed(1) + 'px';
      q.line.setAttribute('points', p.map(function (v) { return v[0].toFixed(1) + ',' + v[1].toFixed(1); }).join(' ')); q.dot.setAttribute('cx', q.to[0].toFixed(1)); q.dot.setAttribute('cy', q.to[1].toFixed(1)); q.dot.setAttribute('r', p.length ? 2.5 : 0);
    }
    C.reads.forEach(function (q) { q.el.classList.toggle('pv-mid', rows || q.d.side === 'c'); q.el.classList.toggle('pv-r', !rows && q.d.side === 'l'); });
    if (rows) ['t', 'b'].forEach(function (s) {   // over and under the drawing, each line upright
      var Q = C.reads.filter(function (q) { return q.d.row === s; }).sort(function (a, b) { return a.to[0] - b.to[0]; }); if (!Q.length) return;
      var wide = function (q) { return q.half; }; Q.forEach(function (q) { q.half = q.el.offsetWidth / 2; }); var X = spread(Q, function (q) { return q.to[0]; }, wide, 3, w - 3, 9), ty = s === 't' ? y0 - ROW : y0 + dh + ROW - hh, sy = s === 't' ? ty + hh + 1 : ty - 1, by = s === 't' ? sy + 6 : sy - 6;
      Q.forEach(function (q, i) { var lx = Math.max(X[i] - q.half + 5, Math.min(X[i] + q.half - 5, q.to[0])), p = [[lx, sy]]; if (Math.abs(lx - q.to[0]) > 0.5) p.push([lx, by], [q.to[0], by]); p.push(q.to); draw(q, X[i], ty, p); });
    });
    else ['l', 'r'].forEach(function (s) {   // beside it, each line level
      var Q = C.reads.filter(function (q) { return q.d.side === s && !q.d.pos; }).sort(function (a, b) { return a.y - b.y; }); if (!Q.length) return; var Y = spread(Q, function (q) { return q.y; }, function () { return hh / 2; }, 48, 48 + H, Math.min(3, H / Q.length - hh));
      Q.forEach(function (q, i) { beside(q, s === 'l' ? x0 - gap : x0 + dw + gap, Y[i]); });
    });
    C.reads.forEach(function (q) {   // in a free place of the drawing itself
      var d = q.d; if (!d.pos) return; var x = x0 + (d.pos[0] - B[0]) * k * z, y = y0 + (d.pos[1] - B[1]) * k * z; if (d.side === 'c') draw(q, x, y - q.el.offsetHeight / 2, []); else beside(q, x, y);
    });
    function beside(q, x, mid) {
      var half = q.el.offsetHeight / 2, dir = q.d.side === 'l' ? 1 : -1, ly = Math.max(mid - half + 5, Math.min(mid + half - 5, q.y)), bend = x + 9 * dir, p = [[x + 3 * dir, ly]];
      if (Math.abs(ly - q.y) > 0.5) p.push([bend, ly], [bend, q.y]); if (q.up !== null) p.push([q.up, q.y], [q.up, q.to[1]]); p.push(q.to); draw(q, x, mid - half, p);
    }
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
      if (g.querySelector('[data-item="imrsg8b7b9o"]')) wires(g);
      body.appendChild(g); sheets[k] = { el: g, title: all[k].title };
    });
  }

  /* Select now and once more after the tap: Safari's engine puts the caret back when the tap ends, and "700" went in as 700613 (2026-12-24). */
  function all(i) { var v = i.value; i.select(); setTimeout(function () { if (document.activeElement === i && i.value === v) i.select(); }, 0); }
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
  function toggleSheet(k, from) { if (over && TRAY[k] && !open && !screenOf(k)) return showTray(k); if (over && screenOf(k)) return comp === screenOf(k) ? closeSheet() : openComp(screenOf(k)); toggle1(k, from); }
  function toggle1(k, from) { if (open === k) closeSheet(); else openSheet(k, from); }
  function openSheet(k, from) {
    if (comp) closeSheet();
    el.sheet.classList.remove('pv-tray');
    var s = sheets[k]; if (!s) return;
    setPanel(null);
    Object.keys(sheets).forEach(function (n) { sheets[n].el.hidden = n !== k; });
    el.stitle.textContent = s.title; open = k; el.sheet.classList.add('on');
    el.sheet.querySelector('.pv-sbody').scrollTop = 0;
    from0 = from || null; reveal(); again();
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
    var wrap = document.querySelector('.pwr-board-wrap'); if (wrap) wrap.style.transform = ''; again(); settle();
  }
  var PANELS = { alarms: 'Alarms', chart: 'Chart', instructor: 'Instructor', menu: 'Menu', speed: 'Speed' };
  function sideName() { return RD.SideWord ? RD.SideWord() : 'Instructor'; }   // the first tab's name: Walkthrough, Scenario or Instructor
  function togglePanel(p) { if (panel === p) setPanel(null); else { closeSheet(); setPanel(p); } again(); }
  function setPanel(p) {
    var a = app(); if (!a) return;
    if (panel) a.classList.remove('pv-p', 'pv-p-' + panel);
    panel = p; if (!p || !on) { panel = null; settle(); return; }
    a.classList.add('pv-p', 'pv-p-' + p); el.ptitle.textContent = p === 'instructor' ? sideName() : PANELS[p];
    if (p === 'instructor') hook.selectTab('instructor');
    if (p === 'chart') { window.dispatchEvent(new Event('resize')); hook.drawChart(); }
  }
  function nameKey() { var n = sideName(); if (el.instr && el.instr.textContent !== n) el.instr.textContent = n; if (panel === 'instructor' && el.ptitle.textContent !== n) el.ptitle.textContent = n; }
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
  /* Lined up with its pump stopped (a blackout): the board's own words for a feed system in that state, NO FLOW. */
  function rhrWord(s) {
    if (!drv().buttonActive({ id: 'ims3wg27iif' }, s)) return { text: 'Isolated' };
    return (s.instruments || {}).rhr_running === false ? { text: 'No flow', color: CUE.alarm } : { text: 'In use' };
  }
  function plain(o) { return o && /^[A-Z ]{4,}$/.test(o.text) ? { text: o.text.charAt(0) + o.text.slice(1).toLowerCase(), color: o.color } : o; }   // STANDBY -> Standby, as the other cards write it; RHR stays
  function injWord(s) {
    var f = reading('ims3w1cb6jc', s), m = reading('ims3w61jjbi', s);
    return f && parseFloat(f.text) > 0 ? { text: f.text, unit: f.unit, color: m && m.color } : plain(m);
  }
  /* Lines on the pressurizer sheet: AUTO of the heaters and of the spray to the pressure setting they hold, MANUAL to its own percent box
   * (owner, 2026-12-28: "Connect the manual with the % box and auto with psi"). The mode in use lights its line and its box. */
  var PZ = [['imro969lnex', 'imro96ei9hd', 'imro96mj15p'], ['imro8zestdm', 'imro900yzeq', 'imro929i738']], PSI = 'imrsg8b7b9o';   // AUTO, MANUAL, percent box
  function wires(g) {
    var v = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); v.setAttribute('class', 'pv-wires'); v.setAttribute('aria-hidden', 'true');
    g.classList.add('pv-wired'); g.appendChild(v); var W = el.wires = { g: g, svg: v, key: '' };
    if (window.ResizeObserver) new ResizeObserver(function () { requestAnimationFrame(function () { if (el.wires === W && W.on) drawWires(W.on); }); }).observe(g);
  }
  function drawWires(on) {   // on: [heaters AUTO, heaters MANUAL, spray AUTO, spray MANUAL]
    var W = el.wires, g = W.g.getBoundingClientRect(); W.on = on; if (!g.width) return;
    var part = function (i, q) { var t = W.g.querySelector('[data-item="' + i + '"]'), e = t && (t.querySelector(q) || t); if (!e) return null; var b = e.getBoundingClientRect(); return { x: b.left - g.left, y: b.top - g.top, w: b.width, h: b.height, t: t }; };
    var psi = part(PSI, '.bd-num-frame'), X = comp ? 2 : 5, off = [], lit = [], from = psi && psi.y + psi.h / 2;
    function line(d, c, use) { (use ? lit : off).push('<path class="' + (use ? c : '') + '" d="' + d + '"/>'); }
    PZ.forEach(function (z, n) {
      var a = part(z[0], '.bd-btn'), m = part(z[1], '.bd-btn'), b = part(z[2], '.bd-num-frame'); if (!psi || !a || !m || !b) return;
      var beside = a.x > psi.x + psi.w;   // the overview's two columns: the spray's keys stand right of the setting, so its line leaves there and not behind the heaters' keys
      line('M' + (beside ? psi.x + psi.w : psi.x) + ' ' + from + 'H' + (beside ? (psi.x + psi.w + a.x) / 2 : X) + 'V' + (a.y + a.h / 2) + 'H' + a.x, 'pv-auto', on[2 * n]);
      line('M' + (m.x + m.w / 2) + ' ' + (m.y + m.h) + 'V' + b.y, 'pv-man', on[2 * n + 1]);
      b.t.classList.toggle('pv-man', on[2 * n + 1]);
    });
    if (psi) psi.t.classList.toggle('pv-auto', on[0] || on[2]);
    W.svg.innerHTML = off.concat(lit).join('');
  }
  function wireState(s) {
    if (!el.wires || !(s.control_state) || s.control_state.heater_auto === undefined) return;
    var d = drv(), on = []; PZ.forEach(function (z) { on.push(!!d.buttonActive({ id: z[0] }, s), !!d.buttonActive({ id: z[1] }, s)); });
    var k = on.join(); if (k !== el.wires.key) { el.wires.key = k; drawWires(on); }
  }
  function tick(s) {
    upright();
    if (!hook || !s) return;
    var moved = prepared && wanted() !== on; if (moved) hook.rebuild();
    /* The player just started something guided: the older layout opens at its text. Asked here, not where the layout changes, because a
     * start that changes the plant rebuilds the board by itself (prepare) before this is reached. */
    if (left0) { left0 = false; if (hook.guided()) hook.showGuide(); }
    if (moved) return;
    if (!on || !el.over) return;
    wireState(s);
    nameKey();
    READS.concat(comp ? comps[comp].reads : []).forEach(function (q) { if (q.key === 'imsgsup' || q.g != null) return; show(q.v, q, typeof q[0] === 'function' ? q[0](s) : q[5] === 'plain' ? plain(reading(q[0], s)) : reading(q[0], s, q[5])); });
    CARDS.forEach(function (c) { show(c.v, c, typeof c[2] === 'function' ? c[2](s) : reading(c[2], s)); });
    LINES.forEach(function (l) { var d = drv(), o = reading(l[0], s), run = d.cutaway && d.cutaway() ? !!(d.pipeFlow(l[4], s) || {}).active : !!o && parseFloat(o.text) > 0; if (l.run !== run) { l.el.classList.toggle('on', run); l.run = run; } });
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
    if (comp) comps[comp].modes.forEach(function (m) { put(m[0], drv().numberUnit({ id: m[1][1][0], unit: '' }) === '%' ? m[1][3] : m[1][0]); });   // a box that sets a pressure in AUTO and a position in MAN
    clock();
    var act = 0, fresh = 0; (s.alarms || []).forEach(function (a) { if (a.state !== 'clear') act++; if (a.state === 'active_unacknowledged') fresh++; });
    put(el.alarms.firstChild, 'Alarms ' + act);
    if (el.alarms._new !== !!fresh) { el.alarms.classList.toggle('pv-new', !!fresh); el.alarms._new = !!fresh; }
    if (el.alarms._act !== !!act) { el.alarms.classList.toggle('pv-act', !!act); el.alarms._act = !!act; }
  }

  /* A PHONE HELD SIDEWAYS IN FREE PLAY draws the whole board as a small picture (play-test, 2026-12-27: its buttons 7 by 2 px). The page for a phone comes when it is held upright, so one line says that, until it is
   * dismissed. Not in a walkthrough, a scenario or a lesson: those keep the older layout both ways. The new board has a page of its own for this */
  var up = null, upNo = false;
  function upright() {
    var want = !upNo && !on && !!hook && prepared && !(RD.BoardPhone && RD.BoardPhone.asked) && hook.isPwr() && !hook.guided() && !!window.matchMedia && window.matchMedia('(orientation: landscape) and (max-height: 499px) and (pointer: coarse)').matches;
    if (!want) { if (up) { up.remove(); up = null; } return; }
    if (up) return; up = mk('div', 'pv-upright'); up.setAttribute('role', 'status'); up.appendChild(mk('span', '', 'Hold the phone upright for controls you can press.'));
    var x = mk('button', '', '✕'); x.type = 'button'; x.setAttribute('aria-label', 'Dismiss'); x.addEventListener('click', function () { upNo = true; upright(); }); up.appendChild(x); document.body.insertBefore(up, app());
  }
  function check() { upright(); if (hook && prepared && wanted() !== on) { hook.rebuild(); left0 = false; } }   // the phone was turned: nothing was started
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

  RD.PhoneView = { init: init, prepare: prepare, mounted: mounted, tick: tick, active: function () { return on || !!(RD.BoardPhone && RD.BoardPhone.active()); },
    hook: function () { return hook; }, homes: homes, sheetIds: sheetIds, open: function () { return open; }, openSheet: function (k) { if (screenOf(k)) openComp(screenOf(k)); else openSheet(k); }, layout: function () { return lay; }, closeSheet: closeSheet, panel: function () { return panel; }, sheets: function () { return Object.keys(sheets); } };
})();
