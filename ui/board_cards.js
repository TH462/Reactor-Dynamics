/* RD.BoardCards: a prototype of a calmer desktop board, ?board=cards (owner, 2026-12-24: "a new desktop board with hidden controls for the
 * less used controls"; 2026-12-25: "The fixed panel design is best." and "I was thinking we put a panel behind each system and that's what you
 * click on for the relevant control panel ... It could fit the diagram outline. We could also draw the containment behind the parts in the
 * containment."). Without the parameter nothing here runs.
 *
 * CONTROLS are hidden, never the place of a measurement. Every reading of the plant has its own reserved place on the diagram (TAGS): some
 * always stand there, the rest while their system is open or while they read abnormal. Nothing on the diagram moves when a system opens.
 *
 * It draws no control and decides no rule: after the board's own mount it MOVES the finished tiles into groups, as the phone does
 * (ui/phone_view.js). A reading that stands twice, on the diagram and in the panel, is copied from the one finished tile (src), so the two
 * cannot differ in figure, unit, name or colour. A control that no group names lands in "Other controls" on the Reactor startup card. */
(function () {
  'use strict';
  var RD = window.RD = window.RD || {}, NS = 'http://www.w3.org/2000/svg';
  var which = /[?&]board=cards(?=&|$)/.test(location.search || '');
  var TOP = -6, Y0 = 118, Y1 = 792, small = false, PANEL, BOUNDS, GW;
  /* A small window (1366x768) draws the same diagram at about 0.55: type that is 11 px there is 20 px here. The width such a window has to
   * spare goes to the panel, in two columns. Decided once, when the board is mounted: it never changes by itself. */
  function size() {
    small = window.innerHeight < 860 || window.innerWidth < 1440;
    var pw = small ? 690 : 300;
    PANEL = { x: 1466, y: Y0, w: pw, h: Y1 - Y0 }; BOUNDS = { x: 518, y: TOP - 8, w: 1478 + pw - 518, h: Y1 - TOP + 16 }; GW = (BOUNDS.w - 24 + 5) / 6;
  }
  var GAUGES = ['imrzl4b7g9m', 'ims2immk7ks', 'ims2immxl2s', 'ims2immsvn6', 'ims2immon9z', 'ims2imn1nny'];

  /* One name per reading, wherever it stands: 'long|short', the short one in a small window. */
  var NAME = {
    imrr4fnxhlc: 'Hot leg', imrr4g29a7c: 'Cold leg', imsgteavgid: 'Coolant flow|Pump flow', imsgt6qmdgx: 'Spray', ims5gprvl7n: 'Heaters', ims5gq44zgr: 'Water', imsgt98wjjc: 'Steam temperature|Steam temp', bdSgPress: 'Steam pressure',
    ims3wm0d0bu: 'Steam flow|Steam', imrsgkz4lq0: 'Feed flow|Feed', imrmstovyli: 'Auxiliary feed|Aux. feed', imrmsu1bl4r: 'Pump pressure|Pump', bdTurbRpm: 'Speed', imrppej8ulo: 'Governor', imsgupfprkp: 'Steam to the turbine|Steam to turbine', ims3xp168iy: 'Vacuum',
    imsgti1p0rm: 'Charging', imsgti0gnpf: 'Letdown', bdSealInjection: 'Seal water|Seals', ims3w1cb6jc: 'Injection|Inject', ims3w1lj7n6: 'Pressure|Press.', imrppyp0wfo: 'Accumulator|Accum.', imrpq0n2ujv: 'Water left|Left', bdCtmtPress: 'Pressure',
    imro6qutiht: 'Source range|Source', imro6rctcgm: 'Interm. range|Interm.', imro6qsncb9: 'Startup rate|Startup', ims2jf7fv7m: 'Relief valve|Relief', bdSafetyStatus: 'Safety valves|Safety', imrsgch20pv: 'Relief pipe|Pipe', bdPrtPress: 'Relief tank',
    imsgunuyvon: 'Steam dump|Dump', bdAdvPct: 'To air', imrqrouhrdr: 'Polisher', '=imrpp99kx2y': 'Valve', '=imrppb3kuav': 'Block valve', '=imrpp2g2m8k': 'Valve', '=imrppxt2aqd': 'Valve', '=temp': 'Temperature', '=fans': 'Cooling fans', '=cspray': 'Water spray',
    imro6qpci2d: 'Core temperature rise|Core temp rise', bdTrefDev: 'Coolant against program|Against program', bdDtMargin: 'Margin to trip', imrppq5r7kw: 'Works from', ims3xw3vue6: 'State', ims3w61jjbi: 'State', imrppztrng1: 'State', bdLetdownStatus: 'State', bdRhrCooldownRate: 'Cooldown rate',
    ims2jva1ff5: 'In the coolant|Coolant', imrppeh5hkb: 'Output', imrzl4b7g9m: 'Reactor power', ims2immk7ks: 'Average coolant temperature|Average coolant', ims2immxl2s: 'Subcooling margin', ims2immsvn6: 'Primary pressure', ims2immon9z: 'Pressurizer level', ims2imn1nny: 'Steam generator level|Steam gen. level'
  };
  function word(x) { var a = x.split('|'); return small && a[1] ? a[1] : a[0]; }
  function nm(id) { return word(NAME[id] || ''); }

  /* A reading's place: [x, y, group, always, line, how]. x, y = its top left ('r' in how: top right). line = [side it leaves from, points], the
   * last point on the part; null = level with the start. how: 1 one line, r right-aligned, n no name (it stands inside its part), v a valve or
   * dump that also shows whenever it is open, s a valve that also shows whenever it is not open. */
  var TAGS; function places() { return {
    imrr4fnxhlc: [706, 480, 'primary', 1, ['b', [735, 535]]], imrr4g29a7c: [812, 545, 'primary', 1, ['b', [826, 575]], '1'],
    imsgteavgid: [912, 624, 'primary', 1, ['t', [958, 606]]],
    bdPrtPress: [886, 297, 'primary', 0, ['t', [915, 282]]], imsgt6qmdgx: [886, 344, 'primary', 1, ['l', [861, null], [848, 300]]], ims5gq44zgr: [886, 393, 'primary', 0, ['l', [860, null]]], ims5gprvl7n: [886, 446, 'primary', 1, ['l', [864, null]]],
    bdSafetyStatus: [787, 168, 'primary', 0, ['b', [858, 246]], 'v'], ims2jf7fv7m: [small ? 870 : 880, 168, 'primary', 0, ['b', [915, 216]], 'v'], imrsgch20pv: [954, 203, 'primary', 0, ['l', [938, 232], [903, 240]]],
    imsgt98wjjc: [1090, 271, 'secondary', 1, null, 'rn'], bdSgPress: [1090, 297, 'secondary', 1, null, 'rn'],
    ims3wm0d0bu: [small ? 954 : 970, 160, 'secondary', 1, ['b', [1050, 233]]], bdAdvPct: [1118, small ? 170 : 166, 'secondary', 0, ['l', [1101, null]], 'v'], '=imrpp99kx2y': [1112, 266, 'secondary', 0, ['t', [1143, 246]], 's'], imsgunuyvon: [1226, 274, 'secondary', 0, ['l', [1204, null]], 'v'],
    imrsgkz4lq0: [1111, 342, 'secondary', 1, ['b', [1150, 394]]], imrqrouhrdr: [1350, 522, 'secondary', 0, ['l', [1316, null]]], imrmstovyli: [1096, 554, 'secondary', 1, null], imrmsu1bl4r: [1096, 596, 'secondary', 0, null, '1'],
    imrppej8ulo: [1212, 169, 'turbine', 0, ['b', [1238, 214]]], bdTurbRpm: [1354, 169, 'turbine', 1, ['b', [1364, 226]]], ims3xp168iy: [1370, 440, 'turbine', 1, ['l', [1350, 424]]],
    imsgti1p0rm: [898, small ? 691 : 716, 'inventory', 1, ['l', [881, null]], small ? undefined : '1'], bdSealInjection: [898, small ? 733 : 736, 'inventory', 0, null, '1'], imsgti0gnpf: [1052, 632, 'inventory', 1, ['l', [1037, null]], '1'], ims3w1cb6jc: [742, small ? 692 : 698, 'inventory', 1, null], ims3w1lj7n6: [742, 736, 'inventory', 0, null],
    imrppyp0wfo: [674, 742, 'inventory', 0, ['r', [688, null]], 'r1'], imrpq0n2ujv: [668, 766, 'inventory', 0, null, 'r1'],
    imro6qutiht: [532, 370, 'reactor', 0, ['b', [546, 540], [560, 540]]], imro6qsncb9: [706, 432, 'reactor', 0, null]
  }; }

  /* THE BACKING BEHIND EACH SYSTEM: r = a box [x, y, w, h], p = an outline drawn with an 8 px round border. Together they are one shape round the
   * system's machines, pipes and readings. No two systems overlap, so a click is never ambiguous; a pipe that crosses runs over a backing.
   * at = where the name stands. */
  var SYS = {
    primary: { at: [680, 382], p: ['562,496 572,462 588,424 662,424 680,462 692,496 687,686 664,718 584,718 560,686', '990,508 1095,508 1094,518 1070,560 1016,560 975,560 975,528 990,522'], r: [[672, 376, 122, 216], [784, 163, 171, 100], [784, 163, 164, 429], [940, 200, 88, 46], [870, 288, 107, 304], [690, 520, 287, 72], [905, 560, 112, 108], [1000, 566, 84, 34]] },
    secondary: { at: [1056, 124], p: ['991,300 1014,272 1040,256 1084,256 1105,290 1105,428 1096,446 1096,490 994,490 994,446 991,428'], r: [[958, 154, 242, 44], [1034, 186, 166, 74], [1076, 246, 44, 56], [1050, 120, 150, 80], [1106, 250, 92, 180], [1158, 252, 122, 68], [1200, 272, 108, 48], [1106, 380, 92, 172], [1092, 548, 162, 70], [1190, 438, 160, 162], [1340, 514, 114, 52]] },
    turbine: { at: [1212, 124], p: [], r: [[1206, 120, 250, 130], [1282, 120, 174, 152], [1322, 262, 56, 72], [1201, 322, 163, 112], [1360, 286, 96, 150], [1362, 426, 94, 66]] },
    inventory: { at: [1264, 630], p: [], r: [[728, 662, 92, 130], [756, 598, 60, 80], [852, 598, 52, 90], [776, 650, 120, 30], [878, 674, 150, 118], [700, 602, 48, 60], [706, 640, 40, 152], [676, 706, 60, 86], [538, 738, 200, 54], [806, 758, 90, 34], [1022, 606, 26, 90], [1022, 624, 434, 60]] }
  };
  /* THE CONTAINMENT BUILDING, behind everything. Inside: reactor, coolant pump, pressurizer with its relief valves and relief tank, steam generator,
   * accumulator with its valve. Outside: charging and injection pumps and their tanks, auxiliary feed, main steam valve, steam to air, turbine side. */
  var BUILDING = 'M526 794V300C526 60 1118 60 1118 300V476Q1118 482 1112 486L1086 512V604H1020V671H906V595H752V666H738V794Z';

  /* THE STEAM GENERATOR belongs to two systems (owner, 2026-12-25: "For the primary loop it highlights the u tubes and the secondary loop highlights the
   * rest"). Primary: the tubes and the divided bowl under them, the same water as the two legs. Secondary: the shell round them. Edges only, over
   * the drawing: the water keeps its colour and its level. */
  var STEAM_GEN = {
    primary: 'M1003 501V463A43 43 0 0 1 1089 463V501H1099V513A53 49 0 0 1 994 513V501Z',
    secondary: 'M986 302A60 50 0 0 1 1105 302V426L1099 445V497H1092V463A46 46 0 0 0 1000 463V497H993V445L986 426Z'
  };
  /* The containment's own systems, as faint line work: only what this plant models. Neither has a control. Spray pipe with its nozzles under the
   * dome, four fan coolers, and the water a break leaves on the floor (the engine has no level for it, so: no scale, no figure). */
  var FANS = [[906, 506], [926, 506], [946, 506], [966, 506]], DROPS = [800, 822, 844, 866, 888, 910, 932, 954, 976, 998, 1020];

  /* a row: [label, ids, how]. A reading's label is its NAME; '~id' = a second copy of a reading that lives elsewhere, put where a player watches it
   * while using the keys (owner, 2026-12-25: "We can always have a second readout on the control panel for relevant indications."). keys fill the row
   * under a label; 'box' = a number box right of its label; 'head' = a machine's name with its main reading; 'duo' = readings side by side. */
  var CARDS = {   // always open: x, y, w, h, rows
    rods: [530, Y0, 248, 192, [['Control rods', ['imrpk4pjcpd'], 'head'], ['', ['imrqr8ecji6'], 'scram'], ['', ['imrpk6qzjq8', 'imrpk79mwng'], 'big'], ['Speed', ['imrpk8169ds', 'imrpk8grvcz', 'imrpk8kjsjs'], 'keys']]],
    boron: [1056, 692, 194, 100, [['Boron', ['ims3wy5oym4'], 'head'], ['', ['ims2jva1ff5']], ['', ['imrqp6avzkw', 'imrpq29jo7t'], 'pair']]],
    load: [1258, 692, 198, 100, [['Turbine load', [], 'head'], ['', ['imrppeh5hkb'], 'main'], ['Load', ['imro8rmka2y'], 'box']]]
  };
  /* A group: title, its machines. A machine: name, [state keys], [where it stands on the diagram], rows of its part of the panel.
   * The groups are the owner's (2026-12-25: "combine cards ... something like primary, secondary and tertiary ... one more if needed maybe for
   * primary inventory control"). "Reactor startup" is a fifth, a card by the rod control: its controls have no machine of their own. */
  var PARTS = {
    reactor: { title: 'Reactor startup', card: [530, 316, 248, 48], inside: 'Shutdown rods, neutrons, trips|Shutdown rods, trips', parts: [
      ['Shutdown rods', [], [], [['Shutdown rods', ['imrpnzfsfcx'], 'head'], ['', ['imrpnyaxsb3', 'imrpnyf37ju']], ['Rod drive power', ['bdRodMg'], 'side']]],
      ['Neutrons', [], [], [['Neutrons', [], 'head'], ['', ['imro6qsncb9']], ['', ['imro6qutiht']], ['', ['imro6rctcgm']], ['', ['~imrzl4b7g9m']], ['', ['bdOneOverM']]]],
      ['Core', [], [], [['Core', [], 'head'], ['', ['imro6qpci2d']], ['', ['~ims2immk7ks']], ['', ['bdTrefDev']]]],
      ['Trips', [], [], [['Trips', [], 'head'], ['', ['bdDtMargin']], ['', ['imrsk4xz2dm']]]]] },
    primary: { title: 'Primary', parts: [
      ['Coolant pump', ['imrsjy1m9g', 'imrsjy59pnu'], [[905, 556, 112, 112]], [['Reactor coolant pump', [], 'head'], ['', ['imrsjy1m9g', 'imrsjy59pnu']], ['', ['imsgteavgid', 'bdSealInjection'], 'duo'], ['', ['imrr4fnxhlc', 'imrr4g29a7c'], 'duo']]],
      ['Pressurizer', [], [[812, 296, 165, 216]], [['Pressurizer', [], 'head'], ['', ['~ims2immsvn6']], ['Pressure setting', ['imrsg8b7b9o'], 'box'], ['', ['~ims2immon9z']], ['', ['ims5gq44zgr']]]],
      ['Heaters', ['imro969lnex', 'imro96ei9hd', 'imro96h8lip'], [], [['Heaters', ['ims5gprvl7n'], 'head'], ['', ['imro969lnex', 'imro96ei9hd', 'imro96h8lip']], ['Power by hand', ['imro96mj15p'], 'box']]],
      ['Spray', ['imro8zestdm', 'imro900yzeq', 'imro901sddd'], [], [['Spray', ['imsgt6qmdgx'], 'head'], ['', ['imro8zestdm', 'imro900yzeq', 'imro901sddd']], ['Spray by hand', ['imro929i738'], 'box']]],
      ['Relief valves', [], [[784, 154, 240, 141]], [['Relief valves', [], 'head'], ['', ['ims2jf7fv7m', 'bdVlvPorv'], 'side'], ['', ['=imrppb3kuav', 'bdVlvBlock'], 'side'], ['', ['bdSafetyStatus', 'bdPrtPress'], 'duo'], ['', ['imrsgch20pv']]]]] },
    secondary: { title: 'Secondary', parts: [
      ['Main feed', ['imrsgjmrjfg', 'imrsgjuh7l0', 'imrsgjwq1q0'], [[1200, 438, 256, 162], [1110, 338, 88, 72]], [['Main feed', ['ims89lnqmip'], 'head'], ['', ['imrsgjmrjfg', 'imrsgjuh7l0', 'imrsgjwq1q0']], ['', ['bdMfwRestore', 'imro8xhy2me'], 'pair'], ['', ['imrsgkz4lq0', 'ims3wm0d0bu'], 'duo'], ['', ['~ims2imn1nny']], ['', ['imrqrouhrdr']]]],
      ['Auxiliary feed', ['imrmssr9ihq', 'imrmssoa137'], [[1090, 416, 108, 202]], [['Auxiliary feed', ['imrmstovyli'], 'head'], ['', ['imrmssr9ihq', 'imrmssoa137']], ['', ['ims3xw3vue6', 'imrmsu1bl4r'], 'duo'], ['', ['=imrpp2g2m8k', 'bdVlvAfw'], 'side']]],
      ['Main steam valve', [], [[1112, 203, 60, 100]], [['Main steam valve', ['=imrpp99kx2y', 'bdVlvMsiv'], 'head']]],
      ['Steam dump', ['imrppqg6mcc', 'imrppquqg16', 'imrppqxggbj'], [[1172, 203, 112, 115]], [['Steam dump', ['imsgunuyvon'], 'head'], ['', ['imrppqg6mcc', 'imrppquqg16', 'imrppqxggbj']], ['Setting', ['ims31tq7mgc'], 'box'], ['', ['bdSgPress']], ['', ['imrppq5r7kw']]]],
      ['Steam to air', ['bdAdvAuto', 'bdAdvMan', 'bdAdvClose'], [[1068, 164, 90, 38]], [['Steam to air', ['bdAdvPct'], 'head'], ['', ['bdAdvAuto', 'bdAdvMan', 'bdAdvClose']], ['Setting', ['bdAdvSp'], 'box']]]] },
    turbine: { title: 'Turbine and condenser|Turbine, condenser', parts: [
      ['Turbine', ['imro8ktzs3u', 'imro8lddxi', 'imro8len0oi'], [[1206, 164, 250, 120]], [['Turbine', ['bdTurbRpm'], 'head'], ['', ['imro8ktzs3u', 'imro8lddxi', 'imro8len0oi']], ['Load rate', ['bdLoadRate'], 'box'], ['', ['imrppej8ulo']], ['', ['imsgupfprkp']], ['', ['~imrppeh5hkb']]]],
      ['Condenser', [], [[1200, 286, 256, 206]], [['Condenser', [], 'head'], ['', ['ims3xp168iy']], ['Cooling water', ['ims3v42jghn'], 'box']]]] },
    inventory: { title: 'Primary inventory', parts: [
      ['Charging', ['imrmtg3r8ez', 'imrprbi6ui1', 'imrqn630s3b'], [[852, 598, 176, 194], [1022, 606, 434, 78]], [['Charging', ['imsgti1p0rm'], 'head'], ['', ['imrmtg3r8ez', 'imrprbi6ui1', 'imrqn630s3b']], ['', ['~ims2immon9z']], ['Flow by hand', ['imrpq48hn3t'], 'box']]],
      ['Letdown', ['imrmtimyxef', 'imrmtin8wm3'], [], [['Letdown', ['imsgti0gnpf'], 'head'], ['', ['imrmtimyxef', 'imrmtin8wm3']], ['', ['bdLetdownStatus']]]],
      ['Safety injection', ['imrle1mc0lk', 'imrldymb837', 'imrldz0wqds'], [[748, 598, 72, 194]], [['Safety injection', ['ims3w61jjbi'], 'head'], ['', ['imrle1mc0lk', 'imrldymb837', 'imrldz0wqds']], ['', ['ims3w1cb6jc', 'ims3w1lj7n6'], 'duo'], ['', ['~ims2immsvn6']]]],
      ['Accumulator', [], [[538, 602, 208, 190]], [['Accumulator', ['imrppyp0wfo'], 'head'], ['', ['imrppztrng1', 'imrpq0n2ujv'], 'duo'], ['', ['=imrppxt2aqd', 'bdVlvAccum'], 'side']]],
      ['Cooldown system', ['ims3wg27iif', 'ims3xfeye1q'], [], [['Cooldown system (RHR)', [], 'head'], ['', ['ims3wg27iif', 'ims3xfeye1q']], ['Through the cooler', ['ims3xu86zm5'], 'box'], ['', ['bdRhrCooldownRate']], ['', ['~ims2immk7ks']]]]] },
    containment: { title: 'Containment', at: [788, 118], note: 'bdCtmtPress', parts: [
      ['Air', [], [], [['Air inside the building', [], 'head'], ['', ['bdCtmtPress']], ['', ['=temp']]]],
      ['Cooling', [], [], [['Works by itself', [], 'head'], ['', ['=fans']], ['', ['=cspray']], ['The spray starts by itself at 30 psig (207 kPa).', [], 'text']]]] }
  };
  var WITH = { Pressurizer: ['Heaters', 'Spray'], Charging: ['Letdown'] };   // one drawing, more than one set of controls
  var SAYS = { AUTO: 'AUTO', MANUAL: 'By hand', MAN: 'By hand', OFF: 'Off', ON: 'Running', LATCH: 'Running', TRIP: 'Tripped', UNLOAD: 'Unloaded' };   // a system's state: its first machine's selected key
  /* which group an alarm belongs to when none of its readings shows the instrument (ids as in ui/phone_view.js PLACE) */
  var PLACE = { rcp_trip: 'primary', rcp_cavitation: 'primary', pzr_heaters_shed: 'primary', pzr_level_low: 'primary', pzr_level_dev_low: 'primary', pzr_level_dev_high: 'primary', ctmt_h2_hi: 'containment', ctmt_h2_burn: 'containment',
    prt_temp_hi: 'primary', otdt_approach: 'reactor', opdt_approach: 'reactor', sr_high_flux: 'reactor', hi_flux_shutdown: 'reactor', msiv_closed: 'secondary', rhr_not_aligned: 'inventory', hpi_active: 'inventory', accum_aligned: 'inventory',
    turbine_trip: 'turbine', load_imbalance: 'secondary', hotwell_lvl_lo: 'turbine', hotwell_lvl_hi: 'turbine', cst_lvl_lo: 'secondary' };
  var GHOME = { ims2immsvn6: 'primary', ims2immon9z: 'primary', ims2imn1nny: 'secondary' }, PRIO = { critical: 3, warning: 2, caution: 1 };
  var GLOW = ['ckl-step-glow', 'ckl-watch-glow', 'ckl-check-glow', 'ckl-glow', 'instr-glow', 'hl-glow', 'hl-pin', 'ckl-panel-glow'];
  var SAME = { imrr1gwi93j: 'bdSgPress', ims31ngjkf8: 'ims3wm0d0bu', imrqzuhzre3: 'ims3xp168iy', imsguptyg16: 'bdAdvPct',   // the board's second tile of the same reading
    imro94kec8b: 'ims5gprvl7n', imro8ymb0jw: 'imsgt6qmdgx', imrsjyqoq6t: 'imsgteavgid', imrqxsodu5j: 'imrsgkz4lq0', imrmssto6d: 'imrmstovyli', imrop5ouw7h: 'imsgunuyvon', imrzpfd4qox: 'ims3w1cb6jc', imrmslginf9: 'imsgti1p0rm', imrmslvu2c0: 'imsgti0gnpf' };   // a card of today's board: here its main reading is lit

  var on = false, ctx = null, by = {}, homeOf = {}, el = null, open = null, mark = null, deps = {}, queued = false;
  function drv() { return RD.PwrBoardDriver; }
  function mk(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }
  function sv(t, a, host) { var e = document.createElementNS(NS, t); Object.keys(a).forEach(function (k) { e.setAttribute(k, a[k]); }); if (host) host.appendChild(e); return e; }
  function tile(id) { return document.querySelector('.pwr-board-stage [data-item="' + id + '"]'); }
  function at(e, x, y, w, h) { e.style.left = x + 'px'; e.style.top = y + 'px'; if (w) e.style.width = w + 'px'; if (h) e.style.height = h + 'px'; return e; }
  function put(e, t) { if (e.textContent !== t) e.textContent = t; }

  function prepare(c, main) {
    on = which && main && !(RD.PhoneView && RD.PhoneView.active()); open = null; mark = null; el = null; deps = {};
    document.documentElement.classList.toggle('cc-on', on);
    if (on) { size(); TAGS = places(); ctx = c; c.bounds = BOUNDS; }
  }

  /* ---- one source for every copy of a reading: what the board's own tile shows ---- */
  function valve(id, s) { var o = drv().compProps({ id: id }, s), f = o && o.openFrac; return f == null ? '' : f >= 0.98 ? 'Open' : f <= 0.02 ? 'Shut' : Math.round(f * 100) + ' %'; }
  function src(id, s) {
    var F = s.instruments || {}, T = s.true_state || {};
    if (id === '=temp') return { n: F.containment_temp == null ? '\u2014' : (F.containment_temp * 9 / 5 + 32).toFixed(0), u: '\u00b0F', c: '' };
    if (id === '=fans') return { n: T.ctmt_fan_safety ? 'Emergency cooling' : fansOn(s) ? 'Running' : 'Stopped', u: '', c: '' };
    if (id === '=cspray') return { n: F.ctmt_spray_active ? 'Spraying' : 'Ready', u: '', c: '' };
    if (id.charAt(0) === '=') { var w = valve(id.slice(1), s); return { n: w, u: '', c: '', odd: false, shut: !!w && w !== 'Open' }; }
    var t = el.tiles[id] || (el.tiles[id] = tile(id)); if (!t) return { n: '', u: '', c: '' };
    var g = t.querySelector('.bd-ip-val'), v = g || (/bd-value/.test(t.className) ? t : t.querySelector('.bd-value, .bd-ro-read') || t), u = t.querySelector(g ? '.bd-ip-unit' : '.bd-unit');
    var n = ''; if (g) n = g.textContent; else [].forEach.call(v.childNodes, function (x) { if (x.nodeType === 3) n += x.nodeValue; });
    /* the colour as drawn: an alarm paints a reading by class, not by its own style. Asked for only when one of the two changed */
    var key = t.className + '|' + v.className + '|' + v.style.color, k = el.hue[id] || (el.hue[id] = {}); if (k.key !== key) { k.key = key; k.c = getComputedStyle(v).color; }
    var c = k.c, m = /rgb\((\d+), (\d+), (\d+)/.exec(c);
    return { n: n.trim(), u: u ? u.textContent.trim() : '', c: c, odd: !!(m && +m[1] > 200 && +m[3] < 170) };
  }
  function copy(id) { var e = mk('span', 'cc-copy'); e.setAttribute('data-rd', id); el.copies.push({ id: id, e: e, n: e.appendChild(mk('b', 'cc-n')), u: e.appendChild(mk('i', 'cc-u')) }); return e; }

  function rows(list, host, id) {
    list.forEach(function (r) {
      var kind = r[2] || '', row = mk('div', 'cc-row' + (kind ? ' cc-' + kind : '')), a = (r[1][0] || '').replace('~', '');
      var only = r[1].every(function (i) { return /^[=~]/.test(i) || /value|readout/.test((by[i] || {}).kind || ''); });
      if (kind === 'text') { host.appendChild(mk('div', 'cc-lab cc-say', r[0])); return; }
      if (kind === 'duo') { r[1].forEach(function (i) { var h = mk('div', 'cc-one'); h.appendChild(mk('span', 'cc-lab', nm(i.replace('~', '')))); h.appendChild(cell(i, id)); row.appendChild(h); }); host.appendChild(row); return; }
      var lab = word(r[0]) || nm(a); if (lab) row.appendChild(mk(kind === 'head' ? 'b' : 'span', kind === 'head' ? 'cc-title' : 'cc-lab', lab));
      var cells = mk('div', 'cc-cells'); r[1].forEach(function (i) { var c = cell(i, id); if (c) cells.appendChild(c); });
      if (only) row.classList.add('cc-read');
      row.appendChild(cells); host.appendChild(row);
    });
  }
  function cell(i, id) {
    if (/^[=~]/.test(i)) return copy(i.replace('~', ''));
    var t = tile(i); if (!t) return null; homeOf[i] = id; t.classList.add('cc-tile'); return t;
  }

  function mounted() {
    if (!on) return;
    var stage = document.querySelector('.pwr-board-stage'), doc = window.RD_PWR_BOARD_DOC, keep = {};
    stage.classList.add('cc'); stage.classList.toggle('cc-small', small);
    by = {}; homeOf = {}; doc.items.forEach(function (i) { by[i.id] = i; if (i.kind === 'component') keep[i.id] = 1; });
    el = { stage: stage, parts: {}, bodies: {}, copies: [], tags: {}, tiles: {}, hue: {}, near: null };
    ['ims2k81zwi8', 'imrppx5n1ay'].forEach(function (i) { tile(i).querySelector('.bd-box-title').style.display = 'none'; });   // their readings carry the name
    [['imrmsjta95r', 'Volume control'], ['ims3vqox0fc', 'ECCS tank']].forEach(function (a) { var e = tile(a[0]).querySelector('.bd-box-title'); if (small) e.style.display = 'none'; else { put(e, a[1]); e.classList.add('cc-tank'); } });
    GAUGES.forEach(function (g, i) {
      [].forEach.call(tile(g).querySelectorAll('div, span'), function (e) { var min = small ? 20 : 13.2 / ((GW - 5) / 220), f = parseFloat(e.style.fontSize); if (f && f < min) e.style.fontSize = min.toFixed(1) + 'px'; if (!e.children.length) { if (e.textContent === 'AVG COOLANT TEMPERATURE') e.textContent = 'AVG COOLANT TEMP'; if (small && e.textContent === 'STEAM GENERATOR LEVEL') e.textContent = 'STEAM GEN. LEVEL'; } });
      var t = tile(g), k = (GW - 5) / 220; t.style.left = (530 + i * GW) + 'px';
      if (small) { t.style.width = (GW - 5) + 'px'; t.style.height = '112px'; t.style.top = TOP + 'px'; return; }
      t.style.transformOrigin = '0 0'; t.style.transform = 'scale(' + k.toFixed(4) + ')'; t.style.top = (TOP + 114 * (1 - k)) + 'px';
    });
    Object.keys(CARDS).forEach(function (k) { var c = CARDS[k], e = at(mk('div', 'cc-card cc-fixed cc-k-' + k), c[0], c[1], c[2], c[3]); rows(c[4], e, k); stage.appendChild(e); });
    backs();
    /* the name on a backing is the control a keyboard reaches; the whole backing opens the same panel */
    Object.keys(PARTS).forEach(function (k) {
      var p = PARTS[k], c = p.card, body = mk('div', 'cc-body'); el.bodies[k] = body;
      p.parts.forEach(function (m) { var sec = mk('section', 'cc-sec'); sec.setAttribute('data-sec', m[0]); rows(m[3], sec, k); body.appendChild(sec); });
      var b = mk('button', 'cc-part cc-g-' + k + (c ? ' cc-card' : '')); if (c) at(b, c[0], c[1], c[2], c[3]); else { var w = p.at || SYS[k].at; if (small && k === 'inventory') w = [1236, 630]; at(b, w[0], w[1]); }
      b.type = 'button'; b.setAttribute('data-cc', k); b.setAttribute('aria-expanded', 'false');
      var tx = b.appendChild(mk('span', 'cc-txt')); tx.appendChild(mk('b', 'cc-title', word(p.title))); var nt = tx.appendChild(mk('span', 'cc-note', c ? word(p.inside) : ''));
      b.appendChild(mk('span', 'cc-chev')); b.addEventListener('click', function () { show(open === k ? null : k); });
      ['mouseenter', 'focus'].forEach(function (v) { b.addEventListener(v, function () { near(k); }); }); ['mouseleave', 'blur'].forEach(function (v) { b.addEventListener(v, function () { near(null); }); });
      stage.appendChild(b); el.parts[k] = { b: b, nt: nt, inside: c ? word(p.inside) : null, copy: p.note };
    });
    var ids = {}, d = drv(); d.pressableIds().concat(d.actionableIds()).forEach(function (i) { ids[i] = 1; });
    doc.items.forEach(function (i) { if (/button|number|scram/.test(i.kind)) ids[i.id] = 1; });
    var left = Object.keys(ids).filter(function (i) { return !homeOf[i] && tile(i) && by[i] && by[i].kind !== 'component' && getComputedStyle(tile(i)).display !== 'none'; }); el.left = left;
    if (left.length) rows([['Other controls', left, 'keys']], el.bodies.reactor, 'reactor');
    [].forEach.call(stage.querySelectorAll(':scope > .bd-tile'), function (t) { if (!keep[t.getAttribute('data-item')]) t.classList.add('cc-gone'); });
    /* the readings at their places */
    Object.keys(TAGS).forEach(function (id) {
      var t = TAGS[id], how = t[5] || '', e = mk('div', 'cc-tag' + (how.indexOf('1') >= 0 ? ' cc-line1' : '') + (how.indexOf('r') >= 0 ? ' cc-r' : ''));
      if (how.indexOf('r') >= 0) { e.style.right = (2400 - t[0]) + 'px'; e.style.top = t[1] + 'px'; } else at(e, t[0], t[1]);
      if (how.indexOf('n') < 0) e.appendChild(mk('span', 'cc-lab', nm(id))); else e.setAttribute('aria-label', nm(id));
      e.appendChild(copy(id)); e.setAttribute('data-tag', id); e.tabIndex = 0; e.title = nm(id);
      stage.appendChild(e); el.tags[id] = { e: e, g: t[2], always: t[3], how: how };
      e.addEventListener('keydown', function (x) { if (x.key === 'Enter') show(el.tags[id].g); });
    });
    /* the panel */
    var pn = el.panel = mk('div', 'cc-panel'), hd = mk('div', 'cc-phead'); el.ptitle = hd.appendChild(mk('b', 'cc-title')); el.x = hd.appendChild(mk('button', 'cc-close', 'Close')); el.x.type = 'button'; el.x.addEventListener('click', function () { show(null); });
    pn.appendChild(hd); el.slot = pn.appendChild(mk('div', 'cc-slot')); at(pn, PANEL.x, PANEL.y, PANEL.w, PANEL.h);
    el.idle = mk('div', 'cc-idle'); el.idle.setAttribute('aria-live', 'polite');
    /* closed bodies stay in the page: the board keeps painting their tiles */
    el.store = mk('div', 'cc-store'); Object.keys(el.bodies).forEach(function (k) { el.store.appendChild(el.bodies[k]); }); stage.appendChild(el.store); stage.appendChild(pn);
    ctx.popHost = el.slot;   // the trip-block list opens in the panel
    /* a reading in the panel marks its place on the diagram, and the other way round */
    ['mouseover', 'focusin'].forEach(function (ev) { stage.addEventListener(ev, function (e) { var x = e.target.closest && e.target.closest('.cc-tag, .cc-one, .cc-panel .cc-row'); link(x && idIn(x)); }); });
    stage.addEventListener('mousemove', function (e) { if (!e.target.closest('.cc-part')) near(sysAt(e)); }); stage.addEventListener('mouseleave', function () { link(null); near(null); }); stage.addEventListener('focusout', function () { link(null); });
    /* On today's board a press on a drawn valve works the valve. Here a press on the plant only opens its system; the valve's key is in the panel.
     * Capture, so the valve's own handler never sees it. */
    var mine = function (e) { if (e.target.closest('.bd-maint-tag')) return null; var k = sysAt(e); if (k) e.stopPropagation(); return k; };
    ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend'].forEach(function (v) { stage.addEventListener(v, mine, true); });
    [].forEach.call(stage.querySelectorAll('.bd-tile[data-item] [tabindex="0"], .bd-tile[tabindex="0"]'), function (x) { var t = x.closest('.bd-tile'); if (!t.classList.contains('cc-tile') && !t.classList.contains('cc-gone')) x.tabIndex = -1; });
    stage.addEventListener('click', function (e) { var k = mine(e); if (!k) return; var m = machine(k, e); if (open === k && mark === m) show(null); else show(k, m); }, true);
    new MutationObserver(function (L) { if (!queued && L.some(function (m) { return /glow|hl-/.test((m.oldValue || '') + m.target.getAttribute('class')); })) { queued = true; requestAnimationFrame(function () { queued = false; guide(); }); } }).observe(stage, { subtree: true, attributes: true, attributeFilter: ['class'], attributeOldValue: true });
    leads(); show(null);
  }
  /* ---- the backings ---- */
  function backs() {
    var g = sv('svg', { 'class': 'cc-backs', width: 2400, height: 1600, 'aria-hidden': 'true' });
    el.sys = { containment: sv('path', { d: BUILDING, 'class': 'cc-sys cc-bldg cc-g-containment', 'data-sys': 'containment' }, g) };
    Object.keys(SYS).forEach(function (k) {
      var o = el.sys[k] = sv('g', { 'class': 'cc-sys cc-g-' + k, 'data-sys': k }, g);
      ['cc-edge', 'cc-fill'].forEach(function (c) {   // the same shapes twice: a wider one for the edge, so the outline runs round the whole
        SYS[k].r.forEach(function (a) { sv('rect', { x: a[0] + 8, y: a[1] + 8, width: a[2] - 16, height: a[3] - 16, 'class': c }, o); }); SYS[k].p.forEach(function (p) { sv('polygon', { points: p, 'class': c }, o); });
      });
    });
    /* over the backings and under every machine: the wall, and what works inside it */
    var c = el.ctmt = sv('g', { 'class': 'cc-ctmt' }, g); sv('clipPath', { id: 'ccBldg' }, c).appendChild(sv('path', { d: BUILDING }));
    el.sump = sv('rect', { x: 526, y: 794, width: 212, height: 0, 'class': 'cc-sump', 'clip-path': 'url(#ccBldg)' }, c);
    sv('path', { d: 'M790 166H1034' + DROPS.map(function (x) { return 'M' + (x - 4) + ' 171L' + x + ' 166L' + (x + 4) + ' 171'; }).join(''), 'class': 'cc-ring' }, c);
    el.drops = sv('path', { d: DROPS.map(function (x, i) { return 'M' + x + ' ' + (176 + i % 3 * 7) + 'V520'; }).join(''), 'class': 'cc-drops' }, c);
    el.fans = FANS.map(function (f) { var o = sv('g', { transform: 'translate(' + f + ')' }, c); sv('circle', { r: 9 }, o); return sv('path', { d: 'M0 0C-4 -3 -3 -8 0 -8C2 -6 2 -3 0 0C4 0 8 1 7 4C4 5 1 3 0 0C0 4 -3 8 -6 6C-6 3 -3 1 0 0' }, o); });
    sv('path', { d: BUILDING, 'class': 'cc-wall' }, c);
    el.stage.insertBefore(g, el.stage.firstChild);
    var h = sv('svg', { 'class': 'cc-sg', width: 2400, height: 1600, 'aria-hidden': 'true' }, el.stage); el.sg = {}; Object.keys(STEAM_GEN).forEach(function (k) { el.sg[k] = sv('path', { d: STEAM_GEN[k], 'class': 'cc-half cc-g-' + k }, h); });
  }
  function fansOn(s) { return (s.true_state || {}).ac_available !== false; }   // as the engine drives them (#894): all four in normal operation, off when the power is lost
  /* moved once per paint, as the plant's pumps are: nothing here has a timer */
  function building(s) {
    var T = s.true_state || {}, F = s.instruments || {}, on = !!T.ctmt_spray_active, safe = !!T.ctmt_fan_safety, run = fansOn(s), h = Math.round(Math.max(0, Math.min(100, T.containment_sump_pct || 0)) * 0.7);
    el.ctmt.classList.toggle('cc-spraying', on); el.ctmt.classList.toggle('cc-safety', safe && run); if (el.sumpH !== h) { el.sumpH = h; el.sump.setAttribute('y', 794 - h); el.sump.setAttribute('height', h); }
    if (el.still == null) el.still = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); if (el.still || (s.metadata && s.metadata.running === false)) return;
    el.turn = ((el.turn || 0) + 1) % 360; if (run) el.fans.forEach(function (f) { f.setAttribute('transform', 'rotate(' + el.turn * 24 % 360 + ')'); }); if (on) el.drops.setAttribute('stroke-dashoffset', -el.turn * 5 % 18);
  }
  function parts(k) { return [el.parts[k].b, el.sys[k], el.sg[k]].filter(Boolean); }
  function sysAt(e) {
    if (e.target.closest('button, input, .cc-card, .cc-panel, .bd-pop')) return null;
    var t = e.target.closest('.cc-tag'); if (t) return el.tags[t.getAttribute('data-tag')].g;
    var R = el.stage.getBoundingClientRect(), z = R.width / 2400, x = (e.clientX - R.left) / z, y = (e.clientY - R.top) / z; if (x > 984 && x < 1108 && y > 262 && y < 566) { if (y > 500 || (x > 998 && x < 1094 && y > 419)) return 'primary'; if (y < 500) return 'secondary'; }
    var L = document.elementsFromPoint(e.clientX, e.clientY); for (var i = 0; i < L.length; i++) { var q = L[i].closest && L[i].closest('.cc-sys'); if (q) return q.getAttribute('data-sys'); } return null;
  }
  function machine(k, e) { var r = el.stage.getBoundingClientRect(), z = r.width / 2400, x = (e.clientX - r.left) / z, y = (e.clientY - r.top) / z, m = null; PARTS[k].parts.forEach(function (p) { p[2].forEach(function (a) { if (!m && x >= a[0] && x <= a[0] + a[2] && y >= a[1] && y <= a[1] + a[3]) m = p[0]; }); }); return m; }
  function near(k) { if (el.near === k) return; el.near = k; Object.keys(el.parts).forEach(function (i) { parts(i).forEach(function (x) { x.classList.toggle('cc-near', i === k); }); }); el.stage.classList.toggle('cc-point', !!k); }
  function idIn(x) { if (x.getAttribute('data-tag')) return x.getAttribute('data-tag'); var c = [].filter.call(x.querySelectorAll('[data-rd], .cc-tile'), function (q) { return TAGS[q.getAttribute('data-rd') || q.getAttribute('data-item')]; })[0]; return c && (c.getAttribute('data-rd') || c.getAttribute('data-item')); }
  function link(id) {
    if (!el || el.link === id) return; el.link = id;
    Object.keys(el.tags).forEach(function (i) { el.tags[i].e.classList.toggle('cc-lit', i === id); if (el.tags[i].l) el.tags[i].l.classList.toggle('cc-lit', i === id); });
    [].forEach.call(el.slot.querySelectorAll('.cc-tile, [data-rd]'), function (q) { q.classList.toggle('cc-lit', !!id && (q.getAttribute('data-rd') || q.getAttribute('data-item')) === id); });
  }
  /* the lines: drawn once, from each reading's own box */
  function leads() {
    var g = sv('svg', { 'class': 'cc-leads', width: 2400, height: 1600, 'aria-hidden': 'true' });
    Object.keys(TAGS).forEach(function (id) {
      var t = TAGS[id], L = t[4]; if (!L) return;
      var lh = small ? 20 : 17, h = (t[5] || '').indexOf('1') >= 0 ? lh : 2 * lh, x = t[0], y = t[1], p = L.slice(1), q = p[0], s = L[0] === 'l' ? [x - 4, y + h / 2] : L[0] === 'r' ? [x + 4, y + h / 2] : [Math.max(x + 4, q[0]), L[0] === 'b' ? y + h + 1 : y - 1];
      var pts = [s]; p.forEach(function (a) { pts.push([a[0], a[1] == null ? s[1] : a[1]]); }); var e = pts[pts.length - 1];
      var o = sv('g', { 'data-line': id }, g); sv('polyline', { points: pts.map(function (a) { return a.join(','); }).join(' ') }, o); sv('circle', { cx: e[0], cy: e[1], r: small ? 3.4 : 2.6 }, o); el.tags[id].l = o;
    });
    el.stage.appendChild(g);
  }
  function show(k, m) {
    if (RD.PwrBoard && RD.PwrBoard.releaseHeld) RD.PwrBoard.releaseHeld();
    if (open) { el.store.appendChild(el.bodies[open]); el.parts[open].b.setAttribute('aria-expanded', 'false'); }
    open = k; mark = m || null; el.idle.remove(); el.panel.className = 'cc-panel' + (k ? ' on cc-g-' + k : ''); el.x.hidden = !k; link(null);
    [].forEach.call(el.stage.querySelectorAll('.cc-sec'), function (x) { x.classList.toggle('cc-mark', !!mark && (x.getAttribute('data-sec') === mark || (WITH[mark] || []).indexOf(x.getAttribute('data-sec')) >= 0)); });
    Object.keys(el.parts).forEach(function (i) { parts(i).forEach(function (x) { x.classList.toggle('cc-open', i === k); x.classList.toggle('cc-other', !!k && i !== k); }); });
    put(el.ptitle, k ? word(PARTS[k].title) : 'Controls');
    if (k) { el.slot.appendChild(el.bodies[k]); el.parts[k].b.setAttribute('aria-expanded', 'true'); } else el.slot.appendChild(el.idle);
    var s = RD.PwrBoard && RD.PwrBoard.lastSnapshot && RD.PwrBoard.lastSnapshot(); if (s) tick(s); guide();
  }
  /* A walkthrough lights a control that may be inside a closed system: then the system is lit, and a reading is lit at its place on the diagram. */
  function guide() {
    if (!el) return; var want = {}, lit = {};
    GLOW.forEach(function (c) { [].forEach.call(el.stage.querySelectorAll('.' + c), function (h) {
      var t = h.closest('[data-item]'), id = t && t.getAttribute('data-item'); if (!id) return; id = SAME[id] || id;
      if (TAGS[id]) lit[id] = 1;
      var g = homeOf[id]; if (PARTS[g] && g !== open && (!TAGS[id] || c === 'ckl-step-glow')) want[g] = c === 'ckl-step-glow' && !h.classList.contains('ckl-step-done') ? 'press' : want[g] || 'see';
    }); });
    Object.keys(el.parts).forEach(function (k) { parts(k).forEach(function (x) { x.classList.toggle('cc-want', want[k] === 'press'); x.classList.toggle('cc-want2', want[k] === 'see'); }); });
    Object.keys(el.tags).forEach(function (i) { el.tags[i].e.classList.toggle('cc-guide', !!lit[i]); }); el.guide = lit; tags();
  }
  function tags() {
    var G = el.guide || {};
    Object.keys(el.tags).forEach(function (i) { var t = el.tags[i], v = t.v || {}, yes = !!(t.always || t.g === open || v.odd || G[i] || (t.how.indexOf('v') >= 0 && parseFloat(v.n) > 0) || (t.how.indexOf('s') >= 0 && v.shut)); if (t.e.hidden === yes) t.e.hidden = !yes; if (t.l) t.l.style.display = yes ? '' : 'none'; });
  }
  function alarms(s) {
    var P = ctx.protection && ctx.protection(), rowsOf = {}, out = {}; ((P && P.alarms) || []).forEach(function (a) { rowsOf[a.id] = a; });
    (s.alarms || []).forEach(function (a) {
      var p = a.state !== 'clear' && PRIO[a.priority], w = rowsOf[a.id]; if (!p || (w && w.instrument === 'tavg_rate')) return;   // a rate alarm names no one part
      var hs = PLACE[a.id] ? [PLACE[a.id]] : [];
      if (!hs.length && w) { var k = w.instrument, ids = deps[k] || drv().readoutDeps(k, s); if (ids.length) deps[k] = ids; ids.forEach(function (i) { var h = GHOME[i] || homeOf[i]; if (PARTS[h] && hs.indexOf(h) < 0) hs.push(h); }); hs = hs.slice(0, 1); }
      hs.forEach(function (h) { (out[h] = out[h] || []).push({ p: p, t: a.tile_label }); });
    });
    Object.keys(out).forEach(function (h) { out[h].sort(function (a, b) { return b.p - a.p; }); });
    return out;
  }
  function tick(s) {
    if (!on || !el || !s) return;
    building(s); var seen = {};
    el.copies.forEach(function (c) { var v = seen[c.id] || (seen[c.id] = src(c.id, s)); put(c.n, v.n); put(c.u, v.u); if (c.c !== v.c) c.e.style.color = c.c = v.c; });
    Object.keys(el.tags).forEach(function (i) { el.tags[i].v = seen[i]; }); tags();
    var A = alarms(s), RANK = { g: 0, w: 1, y: 2, r: 3 }, todo = [];
    Object.keys(PARTS).forEach(function (k) {
      var e = el.parts[k], tone = '', main = '';
      PARTS[k].parts.forEach(function (g) { g[1].forEach(function (i) {
        var t = tile(i), b = t && t.querySelector('.bd-btn'); if (!b || !b.classList.contains('bd-active')) return;
        var m = /bd-fit-([gwyr])/.exec(b.className), c = b.classList.contains('bd-actuated') || b.classList.contains('bd-warn') ? 'y' : m ? m[1] : 'w', x = (b.firstChild.nodeValue || '').trim();
        if (!main) main = SAYS[x] || x;
        if (RANK[c] < 2) return; todo.push({ k: k, t: g[0] + ': ' + (x === 'AUTO' ? 'running' : x.toLowerCase()), c: c, p: c === 'r' ? 3 : 1, m: g[0] }); if (!tone || RANK[c] > RANK[tone]) tone = c; }); });
      (A[k] || []).forEach(function (a) { todo.push({ k: k, t: a.t, c: a.p === 3 ? 'r' : 'y', p: a.p + 0.5 }); tone = a.p === 3 || tone === 'r' ? 'r' : 'y'; });
      if (e.copy) { var q = src(e.copy, s); put(e.nt, q.n + ' ' + q.u); } else put(e.nt, tone === 'r' ? 'Needs action' : tone === 'y' ? 'Check' : e.inside || main);
      ['y', 'r'].forEach(function (c) { e.b.classList.toggle('cc-is-' + c, tone === c); });
    });
    if (!open) idle(todo);
  }
  /* nothing open: what needs attention, each line opening its system */
  function idle(todo) {
    todo.sort(function (a, b) { return b.p - a.p; }); var key = todo.map(function (x) { return x.k + x.t + x.c; }).join('|'); if (el.idle.firstChild && el.key === key) return; el.key = key; el.idle.textContent = '';
    put(el.ptitle, todo.length ? 'Needs attention' : 'Controls');
    if (!todo.length) { el.idle.appendChild(mk('p', '', 'Click a part of the plant. Its controls open here.')); return; }
    todo.slice(0, 6).forEach(function (x) { var b = mk('button', 'cc-todo cc-c-' + x.c + ' cc-g-' + x.k), t = b.appendChild(mk('span', 'cc-txt')); b.type = 'button'; t.appendChild(mk('b', '', x.t)); t.appendChild(mk('span', 'cc-lab', word(PARTS[x.k].title))); b.appendChild(mk('span', 'cc-chev')); b.addEventListener('click', function () { show(x.k, x.m); }); b.addEventListener('mouseenter', function () { near(x.k); }); el.idle.appendChild(b); });
    if (todo.length > 6) el.idle.appendChild(mk('p', '', 'And ' + (todo.length - 6) + ' more in the alarm list.'));
  }
  RD.BoardCards = { prepare: prepare, mounted: mounted, tick: tick, show: function (k) { show(k); }, state: function () { return { on: on, small: small, open: open, left: el && el.left, mark: mark, near: el && el.near }; } };
})();
