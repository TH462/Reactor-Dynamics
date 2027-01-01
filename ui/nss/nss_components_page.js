/* nss_components_page.js: the list of part kinds shown on components.html, each in its states. The panels use the same functions. */
(function (root) {
  'use strict';
  var NSS = root.RD.nss, P = NSS.parts, D = NSS.DEMO = [];
  var PSIG = function (a, b, s, m) { return { min: a, max: b, step: s, minor: m }; };
  function kind(id, name, note, w, h, states, sc) { D.push({ id: id, name: name, note: note, w: w, h: h, sc: sc || 1, states: states }); }
  function S(cap, svg, w, h) { return { cap: cap, svg: svg, w: w, h: h }; }

  var rod = function (v) { return P.rod(96, 96, { v: v }); };
  kind('rod', 'Round rod dial', 'Panel 1, one for each of the 21 control rods, and the larger group dials on the desk. The pointer shows inches out.', 96, 96, [S('0 in, fully in', rod(0)), S('35 in, half way', rod(35)), S('58 in, fully out', rod(58))], 1.7);
  var lampset = function (i) { var c = ['a', 'b', 'r'], t = P.plate(96, 24, { cols: [[0.2, [' IN ', '']], [0.47, ['OUT', 'E-1']], [0.76, ['DIS-', 'ENGAGE']]] }); return [0, 1, 2].map(function (k) { return P.util.g(P.button(22, 22, { k: 'dome', c: c[k], on: k === i }), 'translate(' + (6 + k * 31) + ' 0)'); }).join('') + P.util.g(t, 'translate(0 30)'); };
  kind('rodlamps', 'Rod lamps and plate', 'Three jewel lamps over each rod dial: in, out, disengaged.', 96, 56, [S('All dark', lampset(-1)), S('In, amber', lampset(0)), S('Out, blue', lampset(1)), S('Disengaged, red', lampset(2))], 1.7);
  var amp = function (v) { return P.ge(98, 98, { omit: [100], sc: { min: 0, max: 600, step: 100, minor: 10, curve: P.AMPS }, v: v, half: 122, num: 0.12, red: { min: 0, max: 150, step: 30 }, unit: ['A-C', 'AMPERES'], tag: ['2', '10'] }); };
  kind('amps', 'Pump current meter', 'Panel 3, one for each primary pump. Black figures are for the high speed winding, red for the low.', 98, 98, [S('Stopped', amp(0)), S('Full speed, 321 A', amp(321)), S('Top of scale', amp(600))], 1.7);
  var cnt = function (v) { return P.ge(92, 92, { sc: { min: 1, max: 1e5, log: true }, v: v, half: 120, title: ['COUNTING RATE'], unit: ['COUNTS', 'PER SEC'], num: 0.105 }); };
  kind('count', 'Counting rate meter', 'Panel 3, channels 1 to 4. The scale is logarithmic: each figure is ten times the one before.', 92, 92, [S('1 count a second', cnt(1)), S('300', cnt(300)), S('100000', cnt(1e5))], 1.7);
  var ir = function (v) { return P.ge(92, 92, { sc: { min: 1e-10, max: 1e-4, log: true }, powers: 1, v: v, half: 120, title: ['INTERMEDIATE', 'RANGE LEVEL'], unit: ['AMPERES', 'POWERS OF TEN'], num: 0.13 }); };
  kind('interm', 'Intermediate range meter', 'Panel 3, channels 5 to 7. The printed figures are powers of ten.', 92, 92, [S('Low', ir(1e-10)), S('Middle', ir(1e-7)), S('High', ir(1e-4))], 1.7);
  var kw = function (v) { return P.ge(92, 92, { sc: PSIG(0, 3000, 500, 100), v: v, half: 122, unit: ['A-C', 'KILOWATTS'], tag: ['', '100'], num: 0.125, rn: 0.68 }); };
  kind('kw', 'Generator load meter', 'Panel 5, one for each generator.', 92, 92, [S('Off', kw(0)), S('1200 kW', kw(1200)), S('3000 kW', kw(3000))], 1.7);
  var pw = function (v) { return P.wh(96, 96, { sc: PSIG(0, 150, 25, 5), v: v, half: 124, top: 'POWER RANGE', unit: ['%', 'FULL POWER'], arc: [118, 150], skip0: 1 }); };
  kind('power', 'Power range meter', 'Panel 3, channels 8 to 10, a Westinghouse meter. The dark arc starts near 118 percent.', 96, 96, [S('0 %', pw(0)), S('80 %', pw(80)), S('130 %', pw(130))], 1.7);
  var su = function (v) { return P.wh(118, 88, { sc: { min: -0.4, max: 4, step: 1, minor: 0.1, at: [-0.4, 0, 1, 2, 3, 4] }, v: v, top: 'START UP RATE', unit: ['DECADES PER MINUTE'] }); };
  kind('rate', 'Startup rate meter', 'Panel 3 desk. How fast the neutron count is growing, in factors of ten a minute.', 118, 88, [S('Steady', su(0)), S('1 a minute', su(1)), S('4 a minute', su(4))], 1.5);
  kind('steam', 'Steam pressure gauge', 'Panel 4, the largest gauge on the console.', 194, 194, [0, 480, 1000].map(function (v) { return S(v + ' psig', P.big(194, 194, { sc: PSIG(0, 1000, 200, 20), v: v, unit: ['STEAM PRESSURE', 'PSIG'] })); }), 1);
  kind('dump', 'Upright small meter', 'Steam dump valve position on panel 4. The throttle meters on the desk use the same case.', 86, 100, [0, 50, 100].map(function (v) { return S(v + ' % open', P.half(86, 100, { sc: PSIG(0, 100, 50, 5), v: v, ends: ['CLOSED', 'OPEN'], top: ['VALVE', 'POSITION'] })); }), 1.5);
  var clk = function (h, m, s) { return P.clock(172, 172, { hh: h, mm: m, ss: s }); };
  kind('clock', 'Clock', 'Panel 5, shown only in part in one photo from service. The figures and hands are our estimate.', 172, 172, [S('10:09', clk(10, 9, 30)), S('4:40', clk(4, 40, 5))], 1);

  var one = function (v) { return P.strip(50, 134, { g: [{ sc: { min: 0, max: 160, step: 40, minor: 5 }, name: 'BLR STEAM FLOW', unit: 'LB/HR', mul: 1000, v: v, tag: '5' }] }); };
  kind('strip1', 'Strip gauge, one pointer', 'Made by the Bailey Meter Company. A black wedge rides up a tall scale behind a moulded glass.', 50, 134, [S('Low', one(0)), S('Middle', one(80)), S('High', one(155))], 1.6);
  var two = function (v) { return P.strip(80, 122, { g: [{ sc: { min: 140, max: 240, step: 20, minor: 2.5 }, name: 'PRESSURE', unit: 'PSI', v: 140 + v * 100, tag: '50' }, { sc: PSIG(0, 600, 200, 50), name: 'TEMPERATURE', unit: '\u00B0F', v: 600 * v, tag: '50' }] }); };
  kind('strip2', 'Strip gauge, two pointers', '', 80, 122, [S('Low', two(0.05)), S('High', two(0.8))], 1.6);
  var three = function (v) { return P.strip(108, 122, { g: ['LEVEL', 'LEVEL', 'LEVEL'].map(function (t, i) { return { sc: PSIG(0, 100, 25, 5), name: t, unit: 'IN', v: 100 * v[i], tag: '5' }; }) }); };
  kind('strip3', 'Strip gauge, three pointers', '', 108, 122, [S('Mixed', three([0.2, 0.55, 0.9]))], 1.6);
  var four = function (v) { return P.strip(142, 122, { g: [{ sc: PSIG(0, 75, 25, 5), name: 'LEVEL', unit: 'IN. H2O', v: 75 * v, tag: '5' }, { sc: PSIG(140, 240, 20, 5), name: 'PRESSURE', unit: '\u00D710', v: 140 + 100 * v, tag: '50' }, { sc: PSIG(165, 185, 5, 1), name: 'PRESSURE', unit: 'PSI \u00D710', v: 165 + 20 * v, tag: '5' }, { sc: PSIG(0, 600, 200, 50), name: 'TEMPERATURE', unit: '\u00B0F', v: 600 * v, tag: '50' }] }); };
  kind('strip4', 'Strip gauge, four pointers', 'The pressurizer gauge on panel 3: level, two pressures and temperature.', 142, 122, [S('Low', four(0)), S('Normal', four(0.55))], 1.6);

  var trio = function (i, k) { return [['STOP', 'w'], ['HALF', 'a'], ['FULL', 'g']].map(function (b, j) { return P.util.g(P.button(27, 36, { t: b[0], c: b[1], tab: 'plate', on: i === j }), 'translate(' + j * 40 + ' 0)'); }).join(''); };
  kind('button', 'Push button with lamp', 'The cap is both the button and its lamp. Chrome collar, black holder, engraved tab.', 107, 38, [S('All dark', trio(-1)), S('Stopped', trio(0)), S('Half', trio(1)), S('Full', trio(2))], 1.6);
  var valveset = function (i) { return [['CLOSED', 'a', ''], ['STOP', 'w', 'push'], ['OPEN', 'g', '']].map(function (b, j) { return P.util.g(P.button(27, 36, { t: b[0], c: b[1], k: b[2], on: i === j }), 'translate(' + j * 40 + ' 0)'); }).join(''); };
  kind('push', 'Valve buttons', 'The center button is a wide flat cap without a lamp.', 107, 38, [S('Closed', valveset(0)), S('Open', valveset(2))], 1.6);
  var pr = function (i) { return P.util.g(P.button(30, 30, { k: 'dome', c: 'r', on: i }), 'translate(10 0)') + P.util.g(P.button(30, 30, { k: 'dome', c: 'r', on: i }), 'translate(56 0)') + P.util.g(P.plate(76, 20, { t: ['THROTTLE', 'WRONG DIRECTION'] }), 'translate(10 38)'); };
  kind('lamp', 'Jewel lamp pair and plate', 'Panel 4, over the telegraph.', 96, 60, [S('Dark', pr(0)), S('Lit', pr(1))], 1.6);
  kind('scram', 'Scram button', 'A pale button sunk inside a red collar, so that a sleeve or an elbow cannot press it.', 40, 40, [S('Ready', P.guard(40, 40, { k: 'scram' })), S('Pressed', P.guard(40, 40, { k: 'scram', on: 1 }))], 2.2);
  kind('fast', 'Fast insert, general alarm', 'Fast insert has a taller collar with a knurled foot. General alarm is a plain red cylinder.', 40, 40, [S('Fast insert', P.guard(40, 40, { k: 'fast' })), S('General alarm', P.guard(40, 40, { k: 'alarm' }))], 2.2);
  kind('bridge', 'Bridge order to scram', 'The lamp under the Scram button: the bridge asks for a scram, and the operator presses. Red arrows on the plate point at it.', 96, 76, [0, 1].map(function (i) { return S(i ? 'Bridge calls' : 'Dark', P.plate(96, 26, { t: ['BRIDGE ORDER TO', 'SCRAM'], arrows: 1 }) + P.util.g(P.button(42, 42, { c: 'r', k: 'jewel', on: i }), 'translate(27 32)')); }), 1.6);
  kind('legend', 'Legend lamp', 'Two words in one small case. Seen only in later photographs, under the reactor.', 66, 50, [S('Dark', P.legend(66, 50, { t: ['PLANT TAVE', 'SYSTEM TEST'], c: ['b', 'r'] })), S('Plant T avg', P.legend(66, 50, { t: ['PLANT TAVE', 'SYSTEM TEST'], c: ['b', 'r'], on: 0 }))], 1.8);
  var sr = function (i) { return P.util.g(P.pistol(62, 70, { pos: ['START', 'RUN'], at: [-42, 0], i: i }), 'translate(14 0)'); };
  kind('pistol', 'Pistol grip switch', 'Start-Run. The short nose of the handle points at the position; the grip hangs the other way.', 90, 92, [S('Start', sr(0)), S('Run', sr(1))], 1.5);
  var rc = function (c, i) { return P.util.g(P.pistol(62, 70, { pos: ['IN', 'OFF', 'OUT'], i: i, grip: c }), 'translate(14 0)'); };
  kind('rodctl', 'Rod control switches', 'Same casting, painted grips: green at the left, red brown at the right.', 90, 92, [S('Left, in', rc('g', 0)), S('Left, off', rc('g', 1)), S('Right, in', rc('r', 0)), S('Right, out', rc('r', 2))], 1.5);
  var kr = function (i) { return P.knob(96, 92, { k: 'round', t: 'TAVG SELECT.', pos: ['NO. 1', 'NO. 2'], i: i }); };
  kind('round', 'Mushroom knob', 'Selects a signal or transfers a controller. Bailey pattern, on a hex nut.', 96, 92, [S('No. 1', kr(0)), S('No. 2', kr(1))], 1.4);
  var ov = function (i) { return P.knob(88, 88, { k: 'egg', pos: ['OFF', 'LOW', 'HIGH'], i: i, cy: 0.61 }); };
  kind('tablamp', 'Channel lamps', 'Small square holders over the counting meters. A is the higher channel. Dark glass when off.', 26, 34, [S('Off', P.button(26, 34, { k: 'tab', t: '3', lamp: 1 })), S('Lit', P.button(26, 34, { k: 'tab', t: 'A', lamp: 1, on: 1 }))], 2.2);
  kind('pads', 'CLOSE button and white pads', 'Desk 4, beside the throttle levers. The three pads carry no words; what they were for is not known.', 92, 94, [S('Ready', P.pads(92, 94, { t: 'CLOSE' })), S('Pressed', P.pads(92, 94, { t: 'CLOSE', on: 1 }))], 1.4);
  kind('fclose', 'Fast close knob', 'Chrome collar with a raised bar, black for ahead and red for astern. No switch plate.', 142, 54, [S('Normal', P.fclose(142, 54, { c: 'k', pos: ['NORMAL', 'FAST CLOSE'], i: 0 })), S('Fast close', P.fclose(142, 54, { c: 'r', pos: ['NORMAL', 'FAST CLOSE'], i: 1 }))], 1.3);
  kind('mush', 'Small desk knob', 'Two of them stand on desk 5 without a plate. Their use is not known.', 32, 32, [S('', P.mush(32, 32))], 2.2);
  kind('oval', 'Egg knob', 'Average temperature selector and pump current selectors, on a plate painted like the frames. The pump ones pick what the meter reads, not what the pump does.', 88, 88, [S('Off', ov(0)), S('High', ov(2))], 1.4);
  var br = function (i) { return P.knob(96, 102, { k: 'bar', t: ['PRESSURIZER', 'LEVEL SELECTOR'], pos: ['1', '2'], i: i }); };
  kind('bar', 'Pointer knob, Bailey plate', '', 96, 102, [S('1', br(0)), S('2', br(1))], 1.4);
  var RODS = ['OFF', 'A1', 'A2', 'A3', 'A4', 'B1', 'B2', 'B3', 'B4', 'C1', 'C2', 'C3', 'C4', 'D1', 'D2', 'D3', 'D4', 'E1', 'E2', 'E3', 'E4', 'X'], RAT = RODS.map(function (_, i) { return -88 - i * 360 / 22; });
  var fl = function (i) { return P.knob(150, 140, { k: 'flute', pos: RODS, at: RAT, i: i, cy: 0.5, rl: 0.445, pz: 8.4 }); };
  kind('flute', 'Rod selector', 'Twenty two places: every rod, and off.', 150, 140, [S('Off', fl(0)), S('A1', fl(1)), S('D1', fl(13))], 1.1);
  var fan = function (i) { return P.knob(110, 110, { k: 'plain', pos: ['OFF', 'P-1 RUN', 'P-2 RUN', 'P-2 RUN P-1 STAND BY', 'P-1 P-2 RUN', 'P-1 RUN P-2 STAND BY'], at: [0, -58, 58, 100, 180, -100], i: i, cy: 0.54, rl: 0.385, z: 4, pz: 4.6 }); };
  kind('plain', 'Rotary switch on a black plate', 'Reactor space exhaust fans on panel 6. The volt meter switches on panel 5 are smaller.', 110, 110, [S('Off', fan(0)), S('P-2 run', fan(2))], 1.4);

  var sta = function (i, l, r, d) { return P.station(124, 176, { t: 'INTERMED PRESSURE', i: i, l: l, r: r, dem: d }); };
  kind('station', 'Hand and automatic station', 'Left scale: what the loop reads. Right scale: what goes to the valve. Top knob picks hand or automatic, the large knob sets the valve by hand.', 124, 176, [S('Hand, low', sta(0, 20, 10, 10)), S('Automatic', sta(1, 62, 48, 48))], 1.3);
  var ld = function (v) { return P.loader(74, 176, { t: ['RELIEF', 'BACK UP'], l: v, dem: v }); };
  kind('loader', 'Loader', 'A station without automatic: one scale, one knob.', 74, 176, [S('Shut', ld(0)), S('Half', ld(50)), S('Open', ld(100))], 1.3);
  var lv = function (c, t, v) { return P.lever(120, 130, { c: c, t: t, v: v, on: v < 0.05 ? 0 : v > 0.95 ? 1 : -1 }); };
  kind('lever', 'Throttle levers', 'As the operator sees them from the chair. Astern has a red ball and stands behind the ahead lever.', 120, 130, [S('Astern, closed', lv('r', 'ASTERN', 0)), S('Ahead, half', lv('k', 'AHEAD', 0.4)), S('Ahead, open', lv('k', 'AHEAD', 1))], 1.2);
  var tg = function (i, o) { return P.telegraph(220, 250, { i: i, order: o }); };
  kind('telegraph', 'Engine order telegraph', 'The black pointer is the order from the bridge. The loop handle is the answer.', 220, 250, [S('Finished with engine', tg(3, 3)), S('Order half ahead, not answered', tg(4, 7)), S('Full astern', tg(0, 0))], 1);
  kind('disc', 'Station selectors', 'Cast bronze. The inner dial turns with the handle and brings the words under the arrow.', 172, 172, [S('Main control console', P.disc(172, 172, { t2: 'STATION IN CONTROL', pos: ['MAIN CONTROL CONSOLE', 'LOCAL THROT.'], i: 0 })), S('Forward bridge', P.disc(172, 172, { t2: 'TRANSMITTER', pos: ['FWD. BRIDGE', 'DOCKING BRIDGE'], i: 0 }))], 1);
  kind('shaft', 'Shaft speed gauge', 'Ahead to the right, astern to the left, with a revolution counter.', 220, 250, [S('Stopped', P.shaft(220, 250, { v: 0, revs: 34112996 })), S('107 ahead', P.shaft(220, 250, { v: 107, revs: 1204377 })), S('60 astern', P.shaft(220, 250, { v: -60, revs: 1204377 }))], 1);

  kind('westronics', 'Reactor power recorder', 'Panel 3, two pens, 0 to 150 megawatts.', 220, 206, [S('69 MW', P.westronics(220, 206, { v: [69, 75], now: 600, span: 1368, ink: [[[0, 0.3], [200, 0.3], [400, 0.46], [600, 0.46]], [[0, 0.33], [220, 0.33], [420, 0.5], [600, 0.5]]] })), S('0 MW', P.westronics(220, 206, { v: [2, 0], now: 600, span: 1368, ink: [[[0, 0.46], [500, 0.46], [501, 0.03], [600, 0.013]], [[0, 0.5], [500, 0.5], [520, 0], [600, 0]]] }))], 1.2);
  kind('honeywell', 'Startup recorder', 'Panel 6.', 490, 396, [S('Running', P.honeywell(490, 396, { v: [3.2, 6.1], now: 1200, span: 2283, ink: [[[0, 0.1], [1200, 0.32]], [[0, 0.42], [1200, 0.61]]] }))], 1);
  var wn = function (on) { return P.util.g(P.window(76, 80, { no: '103', tag: '15 PSIG', t: 'LOW OIL PRESS AUX DIESEL GENERATOR NO. 1', on: on }), '') + P.util.g(P.window(76, 80, { no: '68', tag: '', t: 'SCRAM', red: 1, on: on }), 'translate(76 0)'); };
  kind('window', 'Alarm window', 'Number and set point on the black strip below the glass.', 152, 80, [S('Dark', wn(0)), S('Lit', wn(1))], 1.6);
  kind('plate', 'Name plates', 'Black plastic, engraved so that the pale core shows. Red plates mark the detector places and the start card.', 150, 96, [S('Kinds', P.plate(96, 24, { t: 'START-RUN' }) + P.util.g(P.plate(130, 26, { t: ['LOW PRESS. AUXILIARY', 'STEAM GEN. LEVEL CONTROL'] }), 'translate(0 34)') + P.util.g(P.plate(40, 17, { t: 'CH.6', red: 1, screws: false }), 'translate(108 2)')), S('Card', P.card(84, 90, { lines: ['TO GO TO START', '1. PUT TO START', '2. PUMPS TO HALF', '', 'TO GO TO RUN', '1. PUMPS TO FULL', '2. PUT TO RUN'] }))], 1.6);

  var RED = '#b5322a', PUR = '#33304a', ORG = '#d4641f', BLU = '#22427c', OCH = '#a07028';
  kind('mimic', 'Pipe lines and signs', 'Raised painted strips with square fittings. Valve signs carry their number.', 190, 120, [
    S('Primary water', P.run([[0, 40], [140, 40], [140, 104], [190, 104]], RED, 8, { arrow: 1 }) + P.util.g(P.valve(46, 44, { c: RED, t: 'PS-5V' }), 'translate(36 8)')), S('Seal water pump', P.run([[0, 72], [40, 72]], ORG, 7) + P.util.g(P.pump(84, 62, { c: ORG }), 'translate(34 38)') + P.run([[116, 46], [160, 46], [160, 0]], ORG, 7)), S('Check valve, breaker', P.run([[40, 0], [40, 36]], BLU, 7) + P.util.g(P.check(34, 38, { c: BLU }), 'translate(23 36)') + P.run([[40, 74], [40, 120]], BLU, 7) + P.run([[130, 0], [130, 34]], OCH, 8) + P.util.g(P.breaker(54, 44, { on: 1 }), 'translate(103 36)') + P.run([[130, 78], [130, 104]], OCH, 8) + P.run([[84, 106], [180, 106]], OCH, 12))], 1.4);
  kind('vessels', 'Boiler, pressurizer, reactor', 'Flat painted shapes on panel 3.', 330, 290, [S('Boiler', P.util.g(P.boiler(270, 259, { t: ['STBD BOILER', 'PS-E2'] }), 'translate(0 8)') + P.util.g(P.strip(62, 90, { g: [{ sc: { min: -15, max: 15, step: 5, minor: 1 }, name: 'DRUM LEVEL', unit: 'IN', v: 0, tag: '1' }, { sc: PSIG(0, 1000, 200, 50), name: 'PRESSURE', unit: 'PSIG', v: 480, tag: '50' }] }), 'translate(104 22)')), S('Pressurizer, heater banks 1 and 2 on', P.util.g(P.pressurizer(210, 260, { on: [0, 0, 0, 1, 1] }), 'translate(20 10)') + P.util.g(four(0.55), 'translate(54 12)')), S('Reactor block', P.util.g(P.reactor(240, 270), 'translate(20 10)') + P.util.g(P.westronics(196, 184, { v: [69, 75] }), 'translate(42 56)'))], 0.8);
  kind('display', 'Desk display of 1965', 'Fitted in the first years and gone since. Only one small photo shows it, so the layout is our inference and the slots stay dark.', 340, 150, [S('', P.display(340, 150, {}))], 1.4);
  kind('front', 'Desk edge', 'Stainless hand rail on brackets, painted doors with round latches.', 330, 220, [S('With door', P.front(330, 220)), S('Panel 2, with the chrome dome', P.front(330, 220, { dome: 1 }))], 1);

  NSS.svg = function (s, w, h, k, label) { k = k || 1; var m = 6; return '<svg role="img" aria-label="' + P.util.esc(label || '') + '" viewBox="' + -m + ' ' + -m + ' ' + (w + 2 * m) + ' ' + (h + 2 * m) + '" width="' + Math.round((w + 2 * m) * k) + '" height="' + Math.round((h + 2 * m) * k) + '">' + s + '</svg>'; };
  NSS.showParts = function (el, z) { el.innerHTML = D.map(function (d) { return '<section id="' + d.id + '"><h2>' + d.name + '</h2><p>' + d.note + '</p><div class="row">' + d.states.map(function (s) { return '<figure>' + NSS.svg(s.svg, s.w || d.w, s.h || d.h, d.sc * z, d.name + ', ' + s.cap) + '<figcaption>' + s.cap + '</figcaption></figure>'; }).join('') + '</div></section>'; }).join(''); };
})(typeof globalThis !== 'undefined' ? globalThis : this);
