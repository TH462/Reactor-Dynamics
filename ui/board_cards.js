/* RD.BoardCards: the PWR's desktop board since 1.12 (owner, 2026-12-24: "a new desktop board with hidden controls for the
 * less used controls"; 2026-12-25: "The fixed panel design is best."; "all controls should be in the right hand control panel ... SCRAM could always stay at the
 * top"; "there's usually an operator for the primary loop, one for the secondary loop and one for tertiary. The three panels would split the board like that.").
 * Only with ?board=new on a test build (ui/board_choice.js); on the board 1.12 ships nothing here runs.
 *
 * ONE PANEL holds every control: SCRAM and the trip state at its top whatever is open, then the tabs, the last with the keys an accident needs ("We could have tabs for the six panels at the top of the
 * control panel as well as letting the player click on the diagram."), then the controls of the chosen one. A tab, or a click on a part or pipe, opens it; the
 * same tab again, or a click on a free place, ends it. Rods and load stand under SCRAM whatever tab is
 * open: 15 of the 75 steps of the walkthroughs need two tabs at once without a fixed block, 8 with rods, boron and load in it (2026-12-25, before boron went to Reactor); &pin=0 takes them back into their tabs.
 * Beside a control stands the reading it changes, also when that reading is on the diagram or in the top row (owner, 2026-12-25: "we could have one on the board and one near
 * the control that references it.").
 *
 * Every reading of the plant has its own reserved place on the diagram (TAGS): some always stand there, the rest while their controls are open or
 * while they read abnormal. Nothing on the diagram moves when a system opens.
 *
 * It draws no control and decides no rule: after the board's own mount it MOVES the finished tiles into groups, as the phone does
 * (ui/phone_view.js). A reading that stands twice, on the diagram and in the panel, is copied from the one finished tile (src), so the two
 * cannot differ in figure, unit, name or colour. A control that no group names lands in "Other controls" under Primary, Reactor. */
(function () {
  'use strict';
  var RD = window.RD = window.RD || {}, NS = 'http://www.w3.org/2000/svg';
  var which = !(RD.BoardChoice && RD.BoardChoice.classic);
  var PP = RD.BoardCtl || null;   // the desktop's panel, an element of the screen beside the diagram: ui/board_ctl.js. The phone keeps the panel in the board
  function pp() { return PP && !PH() ? PP : null; }
  var LAY = null;   // where everything stands: ui/board_layout.js
  var Q = location.search || '', PIN = !/[?&]pin=0\b/.test(Q);
  var small = false, PANEL, BOUNDS, GW, GW0, GH, TOP;
  /* A small window (1366x768) draws the same diagram at about 0.6: type that is 11 px there is 19 px here. There the six readings run over the whole width
   * and the panel stands under them in two columns; in a larger window they take the plant's width and the panel stands level with them. The panel takes the width
   * the plant leaves in this window. Decided when the board is mounted, and again when the player resizes the window or lets go of a divider: never by itself.
   * The measure is the type: the large layout needs a scale of 0.86 for 11 px (its bounds are at least 1249 by 720). A little play, so that no size sits on the edge. */
  var decided = false;
  function PH() { return RD.BoardPhone && RD.BoardPhone.active() ? RD.BoardPhone : null; }   // the same board on a phone: ui/board_phone_cards.js
  /* With the side panel and the chart closed no divider is left to drag, so no size sits on the edge: the large layout as soon as its type is 11 px (1366x768 with the step line: 0.866). */
  function play() { return decided && small && !(RD.BoardPanels && RD.BoardPanels.free()) ? 0.88 : 0.86; }
  /* THE BOARD'S HEIGHT: 720 and what the gauges with the arc need (RD.BoardGauges.taller). The width is the diagram's own; the controls stand beside it in a column of their own */
  function broad() { return 927 + RD.BoardLayout.WIDER; }
  function tall(s) { var t = (RD.BoardGauges || {}).taller; return 720 + (!t || PH() ? 0 : s ? t.mini : t.stack); }
  function pick() { if (PH()) return true; var v = document.getElementById('viewArea'), h = v ? v.clientHeight : 0; if (h <= 200) return window.innerHeight < 860 || window.innerWidth < 1500; return Math.min(v.clientWidth / broad(), h / tall(false)) < play(); }
  function room() { var v = document.getElementById('viewArea'), a = v && v.clientHeight > 200 ? v.clientWidth / v.clientHeight : 1.3; return { spare: Math.max(0, broad() / a - tall(small)) }; }   // a window taller than the plant needs
  var fresh = null;   // the height this window leaves over
  function size() {
    if (PH()) { var q = PH().size(); small = decided = true; fresh = { spare: 0 }; LAY = q.lay; TAGS = q.tags; PANEL = q.panel; BOUNDS = q.bounds; GH = 80; GW = 90; GW0 = PANEL.x; TOP = PANEL.y; return; }
    small = pick(); decided = true;
    LAY = RD.BoardLayout.build(RD.BoardLayout.NOW, small); var made = RD.BoardLayout.made[RD.BoardLayout.PICK]; TAGS = RD.BoardLayout.desk(small ? made.tagsSmall : made.tags, small);
    var F = 198, L = RD.BoardLayout.WIDER, x0 = 522; fresh = room(); GH = Math.round(tall(small) - 608 + Math.min(24, fresh.spare)); TOP = F - GH; PANEL = null;   // the gauges get what the plant leaves
    BOUNDS = { x: x0 - 7, y: TOP - 7, w: 913 + L + 14, h: 792 - TOP + 14 }; GW = (913 + L + 5) / 6; GW0 = x0;
  }
  var GAUGES = ['imrzl4b7g9m', 'ims2immk7ks', 'ims2immxl2s', 'ims2immsvn6', 'ims2immon9z', 'ims2imn1nny'];

  /* One name per reading, wherever it stands: 'long|short', the short one in a small window. */
  var NAME = {
    imrr4fnxhlc: 'Hot leg|Hot', imrr4g29a7c: 'Cold leg|Cold', imsgteavgid: 'Coolant flow', imsgt6qmdgx: 'Spray', ims5gprvl7n: 'Heaters', ims5gq44zgr: 'Water', imsgt98wjjc: 'Steam temperature|Steam temp', bdSgPress: 'Steam pressure',
    ims3wm0d0bu: 'Steam flow|Steam', imrsgkz4lq0: 'Feed flow|Feed', imrmstovyli: 'Auxiliary feed|Aux. feed', imrmsu1bl4r: 'Auxiliary pump|Aux. pump', bdTurbRpm: 'Speed', imrppej8ulo: 'Control valve', imsgupfprkp: 'Steam to the turbine|Steam to turbine', ims3xp168iy: 'Vacuum',
    imsgti1p0rm: 'Charging|Charge', imsgti0gnpf: 'Letdown', bdSealInjection: 'Seal water|Seals', ims3w1cb6jc: 'Injection|Inject', ims3w1lj7n6: 'Pressure|Press.', imrppyp0wfo: 'Pressure|Press.', imrpq0n2ujv: 'Water left|Left', bdCtmtPress: 'Containment',
    imro6qutiht: 'Source range|Source', imro6rctcgm: 'Intermediate range', imro6qsncb9: 'Startup rate|Startup', ims2jf7fv7m: 'Relief valve|Relief', bdSafetyStatus: 'Safety valves|Safety', imrsgch20pv: 'Relief pipe|Pipe', bdPrtPress: 'Relief tank|Tank',
    imsgunuyvon: 'Steam dump', bdAdvPct: 'To air', imrqrouhrdr: 'Polisher', '=imrpp99kx2y': 'Steam valve|MSIV', '=pvSgSafe': 'Steam safety|Safety', '=imrppb3kuav': 'Block valve', '=imrpp2g2m8k': 'Valve', '=imrppxt2aqd': 'Valve', '=temp': 'Temperature', '=fans': 'Cooling fans', '=cspray': 'Water spray',
    imro6qpci2d: 'ΔT hot − cold', bdTrefDev: 'ΔREF, temp minus target|ΔREF', bdDtMargin: 'Margin to trip', imrppq5r7kw: 'Holds', ims3xw3vue6: 'State', ims3w61jjbi: 'State', imrppztrng1: 'State', bdLetdownStatus: 'State', bdRhrCooldownRate: 'Cooldown rate',
    ims2jva1ff5: 'Boron', imrpk4pjcpd: 'Control rods|Rods', imrppeh5hkb: 'Output', imrzl4b7g9m: 'Reactor power', ims2immk7ks: 'Average coolant temp|Average coolant', ims2immxl2s: 'Subcooling margin', ims2immsvn6: 'Primary pressure', ims2immon9z: 'Pressurizer level', ims2imn1nny: 'Steam generator level|Steam gen. level'
  };
  var wide = false;   // while the desktop's panel is built: it has room for the long names also where the diagram is small
  function word(x) { var a = x.split('|'); return small && !wide && a[1] ? a[1] : a[0]; }
  /* the desktop's diagram has no tab heading over a reading: there the name says by itself which part it belongs to (owner, 2026-12-28) */
  var ALONE = { imrppej8ulo: 'Control valve|TCV' /* a low window has 76 units beside the valve; TCV as MSIV stands there */, ims3w1lj7n6: 'Injection pressure|Inj. press.', imrppyp0wfo: 'Accumulator|Accum.', bdCtmtPress: 'Containment pressure|Containment' };
  function nm(id) { return word(pp() && ALONE[id] || NAME[id] || ''); }

  /* A reading's place, worked out by tools/board_card_outlines.js: [x, y, group, always, line, how]. x, y = its top left ('r' in how: top right). line =
   * points, the last one on the part. how: k the short name, 1 one line, r right-aligned, n no name (it stands inside its part), v a valve or dump
   * that also shows whenever it is open, s a valve that also shows whenever it is not open.
   * The zone behind each system is RD.BoardLayout zones(): straight sides, no two overlap, so a click is never ambiguous. */
  var TAGS;
  /* the parts a press on the plant finds for each machine of the panel */
  var HIT = { 'Coolant pump': ['imrobpq4a70'], Pressurizer: ['pressurizer'], 'Relief valves': ['porv', 'imrsi2svtgn', 'bdSafetyValve', 'imrppb3kuav'], 'Main feed': ['imrobph7xrq', 'imrqvzbd9hd', 'imrqrnclhn', 'pvHeater'], 'Auxiliary feed': ['ims2k81zwi8', 'imrpp2g2m8k'], 'Main steam valve': ['imrpp99kx2y', 'pvSgSafe'], 'Steam dump': ['imrprmm4u5q'], 'Steam to air': ['imsgu6qi776'],
    Turbine: ['turbineGenerator', 'imrr45syy4v'], Condenser: ['condenser', 'coolingTower'], Charging: ['imrqp87ueqb', 'imrmsjta95r', 'pvRegen'], 'Safety injection': ['imrobnzlha1', 'ims3vqox0fc'], Accumulator: ['imrppx5n1ay', 'imrppxt2aqd'], 'Cooldown system': ['pvRhrPump', 'pvCooler', 'pvRhrValve'], Boron: ['pvAcidTank'] };

  /* THE CONTAINMENT BUILDING, behind everything: one unbroken wall, dome and floor. Inside: reactor, coolant pump, pressurizer with its relief valves
   * and relief tank, steam generator, accumulator with its valve. Outside: charging and injection pumps and their tanks, auxiliary feed, main steam
   * valve, steam to air, turbine side. Its wall is LAY.wall. */

  /* THE STEAM GENERATOR belongs to two systems (owner, 2026-12-25: "For the primary loop it highlights the u tubes and the secondary loop highlights the
   * rest"). Primary: the tubes and the divided bowl under them, the same water as the two legs. Secondary: the shell round them. Edges only, over
   * the drawing, on the vessel's own lines (comp_steam_generator.js, in its units) and only while a hand or a tab is on that system: at rest they read as a second wall. */
  var STEAM_GEN = {
    primary: 'M142.7 436V380.9A67.3 67.3 0 0 1 277.3 380.9V436H288V462A78 73 0 0 1 132 462V436Z',
    secondary: 'M121 436V352L110 318V112A100 82 0 0 1 310 112V318L299 352V436H277.3V380.9A67.3 67.3 0 0 0 142.7 380.9V436Z'
  };
  /* THE REACTOR too (owner, 2026-12-25: "For the primary loop should we highlight the coolant in the reactor and for reactivity we highlight the control and fuel rods?").
   * Reactor: rods, drives, fuel and the core's glow. Primary: the water round them and the shell that holds it. In the drawing's own units; VES puts them on the board. */
  var VESSEL = { primary: 'M424 198V178H438V144H420A140 90 0 0 0 140 144H122V178H136V538A142 64 0 0 0 424 538V312M424 230V280', reactor: 'M198 -32H362V268H386V466H174V268H198Z' }, VES = [0.4965, -49.5, 54.6], RODX = [217, 259, 301, 343];
  /* The containment's own systems, as faint line work: only what this plant models. Neither has a control. Spray pipe with its nozzles under the
   * dome, four fan coolers, and the water a break leaves on the floor (the engine has no level for it, so: no scale, no figure). */

  /* a row: [label, ids, how]. A reading's label is its NAME; '~id' = a second copy of a reading that lives elsewhere ('~~id': not in a small window, where the machine above it has it), put where a player watches it
   * while using the keys (owner, 2026-12-25: "We can always have a second readout on the control panel for relevant indications."). keys fill the row
   * under a label; 'box' = a number box right of its label; 'head' = a machine's name with its main reading; 'duo' = readings side by side. */
  var RODS = [['Control rods', ['imrpk4pjcpd'], 'head'], ['', ['imrpk6qzjq8', 'imrpk79mwng'], 'big'], ['Speed', ['imrpk8169ds', 'imrpk8grvcz', 'imrpk8kjsjs'], 'keys']],
    /* Boron at the top of the Reactor tab, not under SCRAM (owner, 2026-12-25: "Should boron be on the permanent card?  It's a slow maneuver."): set once, then a long wait. "Boron ppm" is always on the diagram */
    BORON = [['Boron target', ['ims3wy5oym4'], 'head'], ['In the coolant', ['~ims2jva1ff5']], ['Target', ['imrpq29jo7t', 'imrqp6avzkw'], 'pair']],
    LOAD = [['Turbine load', ['imrppeh5hkb'], 'head'], ['Load', ['imro8rmka2y'], 'box']];
  /* always under SCRAM: [.., the machine each row belongs to]: each group headed by its name and the readings it changes, its keys under them */
  var PINNED = [['Control rods', ['~imrpk4pjcpd', '~imrzl4b7g9m', '~imro6qutiht', '~imro6rctcgm'], 'cap', 'Control rods'], ['', ['imrpk6qzjq8', 'imrpk79mwng'], 'hold', 'Control rods'], ['', ['imrpk8169ds', 'imrpk8grvcz', 'imrpk8kjsjs', '~bdTrefDev', '~imro6qsncb9'], 'keys', 'Control rods'],
    ['Load', ['~imrppeh5hkb', 'imro8rmka2y'], 'cap', 'Load']];   // what is worked again and again in a maneuver; what is set once is in its tab (owner, 2026-12-25)
  /* the name of a second reading in a heading, where it needs one: 'long|short' */
  var CAP = { imrzl4b7g9m: 'Power', bdTrefDev: 'ΔREF', imro6qutiht: 'Source', imro6rctcgm: 'Interm.', imro6qsncb9: 'Startup', ims2immsvn6: 'Primary pressure|Pressure', ims2immon9z: 'Pressurizer level|Pzr level', ims2imn1nny: 'SG level|Level', bdSgPress: 'Pressure', ims2immk7ks: 'Coolant', bdPrtPress: 'Relief tank|Tank' };
  var DUO = { imrsgkz4lq0: 'Feed', ims3wm0d0bu: 'Steam', '~ims2immsvn6': 'Primary' };   // two readings on one line: the short names, in every window
  /* A tab: its machines. A machine: name, [state keys], rows. Two rows of three, by loop, as a crew divides the plant (owner, 2026-12-25: "one for the primary loop, one for
   * the secondary loop and one for tertiary"): the colour on the tab is its loop's. */
  var TABS = { reactor: 'Reactor', primary: 'Primary pressure', inventory: 'Primary inventory', containment: 'Containment', secondary: 'Secondary', turbine: 'Turbine', emergency: 'Emergency' }, LOOP = { secondary: 'secondary', turbine: 'turbine', emergency: 'emergency' }, ROW1 = 4;   // the first four tabs are one row: the primary side
  function loop(k) { return 'cc-g-' + (LOOP[k] || 'primary'); }
  var PARTS = {
    reactor: { parts: [
      ['Control rods', [], RODS], ['Boron', [], BORON],
      ['Shutdown rods', [], [['Shutdown rods', ['imrpnzfsfcx'], 'head'], ['', ['imrpnyaxsb3', 'imrpnyf37ju']], ['Rod drive power|Rod power', ['bdRodMg'], 'side']]],
      ['Neutrons', [], [['Neutrons', [], 'head'], ['', ['imro6qsncb9']], ['', ['imro6qutiht']], ['', ['imro6rctcgm']], ['', ['bdOneOverM']]]],
      ['Core', [], [['Core', [], 'head'], ['', ['imro6qpci2d']], ['', ['bdTrefDev']]]],
      ['Trips', [], [['Trips', [], 'head'], ['', ['bdDtMargin']], ['', ['imrsk4xz2dm']]]]] },
    primary: { parts: [
      ['Pressurizer', [], [['Pressurizer', ['~ims2immsvn6'], 'head'], ['Pressure setting', ['imrsg8b7b9o'], 'box']]],
      ['Heaters', ['imro969lnex', 'imro96ei9hd', 'imro96h8lip'], [['Heaters', ['ims5gprvl7n'], 'head'], ['', ['imro969lnex', 'imro96ei9hd', 'imro96h8lip']], ['Power by hand', ['imro96mj15p'], 'box']]],
      ['Spray', ['imro8zestdm', 'imro900yzeq', 'imro901sddd'], [['Spray', ['imsgt6qmdgx'], 'head'], ['', ['imro8zestdm', 'imro900yzeq', 'imro901sddd']], ['Spray by hand', ['imro929i738'], 'box']]],
      ['Relief valves', [], [['Relief valves', ['~bdPrtPress'], 'head'], ['', ['ims2jf7fv7m', 'bdVlvPorv'], 'side'], ['', ['=imrppb3kuav', 'bdVlvBlock'], 'side']]],
      ['Coolant pump', ['imrsjy1m9g', 'imrsjy59pnu'], [['Reactor coolant pump', [], 'head'], ['', ['imrsjy1m9g', 'imrsjy59pnu']], ['', ['imsgteavgid', 'bdSealInjection'], 'duo']]]] },
    secondary: { parts: [
      ['Auxiliary feed', ['imrmssr9ihq', 'imrmssoa137'], [['Auxiliary feed|Aux. feed', ['~ims2imn1nny'], 'head'], ['', ['imrmssr9ihq', 'imrmssoa137']], ['', ['ims3xw3vue6', 'imrmstovyli'], 'duo'], ['', ['=imrpp2g2m8k', 'bdVlvAfw'], 'side']]],
      ['Main feed', ['imrsgjmrjfg', 'imrsgjuh7l0', 'imrsgjwq1q0'], [['Main feed', ['~ims2imn1nny', 'ims89lnqmip'], 'head'], ['', ['imrsgkz4lq0', 'ims3wm0d0bu'], 'duo'], ['Feed by hand', ['imro8xhy2me'], 'box'], ['', ['imrsgjmrjfg', 'imrsgjuh7l0', 'imrsgjwq1q0', 'bdMfwRestore'], 'keys']]],
      ['Main steam valve', [], [['Main steam valve|Steam valve', ['=imrpp99kx2y', 'bdVlvMsiv'], 'head']]],
      ['Steam dump', ['imrppqg6mcc', 'imrppquqg16', 'imrppqxggbj'], [['Steam dump', ['~bdSgPress', 'imsgunuyvon'], 'head'], ['', ['imrppqg6mcc', 'imrppquqg16', 'imrppqxggbj']], ['', ['imrppq5r7kw']], ['Dump setting', ['ims31tq7mgc'], 'box']]],
      ['Steam to air', ['bdAdvAuto', 'bdAdvMan', 'bdAdvClose'], [['Steam to air', ['~~bdSgPress', 'bdAdvPct'], 'head'], ['', ['bdAdvAuto', 'bdAdvMan', 'bdAdvClose']], ['Opens at', ['bdAdvSp'], 'box']]]] },
    turbine: { parts: [
      ['Load', [], LOAD],
      ['Turbine', ['imro8ktzs3u', 'imro8lddxi', 'imro8len0oi'], [['Turbine', ['bdTurbRpm'], 'head'], ['', ['imro8ktzs3u', 'imro8lddxi', 'imro8len0oi']], ['Load rate', ['bdLoadRate'], 'box'], ['Turbine control valve', ['imrppej8ulo']], ['', ['imsgupfprkp']]]],
      ['Condenser', [], [['Condenser', [], 'head'], ['', ['ims3xp168iy']], ['Cooling water', ['ims3v42jghn'], 'box']]]] },
    inventory: { parts: [
      ['Safety injection', ['imrle1mc0lk', 'imrldymb837', 'imrldz0wqds'], [['Safety injection', ['ims3w61jjbi'], 'head'], ['', ['imrle1mc0lk', 'imrldymb837', 'imrldz0wqds']], ['', ['ims3w1cb6jc', '~ims2immsvn6'], 'duo']]],
      ['Charging', ['imrmtg3r8ez', 'imrprbi6ui1', 'imrqn630s3b'], [['Charging', ['~ims2immon9z', 'imsgti1p0rm'], 'head'], ['', ['imrmtg3r8ez', 'imrprbi6ui1', 'imrqn630s3b']], ['Flow by hand', ['imrpq48hn3t'], 'box']]],
      ['Letdown', ['imrmtimyxef', 'imrmtin8wm3'], [['Letdown', ['bdLetdownStatus', 'imsgti0gnpf'], 'head'], ['', ['imrmtimyxef', 'imrmtin8wm3']], ['', ['~~ims2immon9z']]]],
      ['Accumulator', [], [['Accumulator', ['imrppyp0wfo'], 'head'], ['', ['imrppztrng1', 'imrpq0n2ujv'], 'duo'], ['', ['=imrppxt2aqd', 'bdVlvAccum'], 'side']]],
      ['Cooldown system', ['ims3wg27iif', 'ims3xfeye1q'], [['Cooldown system (RHR)|Cooldown (RHR)', ['~ims2immk7ks'], 'head'], ['', ['ims3wg27iif', 'ims3xfeye1q']], ['Cooler flow', ['ims3xu86zm5'], 'box'], ['', ['bdRhrCooldownRate']]]]] },
    containment: { parts: [
      ['Containment', [], [['Air inside the building', [], 'head'], ['Pressure', ['bdCtmtPress']], ['', ['=temp']]]],
      ['Cooling', [], [['Works by itself', [], 'head'], ['', ['=fans']], ['', ['=cspray']], ['The spray starts by itself at 30 psig (207 kPa).', [], 'text']]]] }
  };
  /* THE EMERGENCY TAB (2026-12-25, against the presses an accident costs when its controls stand in three tabs): what the procedures of Manuals/ch6 §6.3 use most, water for
   * the core and for the steam generator first. Its keys and boxes are not copies: while it is open the very tiles of the other tabs stand in it (lend()), so name, command, state and colour are the same by construction.
   * '~' and '=' are readings, which may stand twice. */
  var EMERGENCY = [
    ['Safety injection', [], [['Safety injection', ['~~ims3w61jjbi', '~ims3w1cb6jc'], 'head'], ['', ['imrle1mc0lk', 'imrldymb837', 'imrldz0wqds']]]],
    ['Shutdown rods', [], [['Rod drive power|Rod power', ['bdRodMg'], 'side']]],
    ['Cooling', [], [['Containment spray|Building spray', ['=cspray', '~~bdCtmtPress'], 'head']]],
    ['Auxiliary feed', [], [['Auxiliary feed|Aux. feed', ['~ims2imn1nny', '~imrmstovyli'], 'head'], ['', ['imrmssr9ihq', 'imrmssoa137']]]],
    ['Relief valves', [], [['', ['~ims2jf7fv7m', 'bdVlvPorv'], 'side'], ['', ['=imrppb3kuav', 'bdVlvBlock'], 'side']]],
    ['Main steam valve', [], [['Main steam valve|Steam valve', ['=imrpp99kx2y', 'bdVlvMsiv'], 'head']]],
    ['Steam dump', [], [['Steam dump', ['~~bdSgPress', '~imsgunuyvon'], 'head'], ['', ['imrppqg6mcc', 'imrppquqg16', 'imrppqxggbj']], ['Dump setting', ['ims31tq7mgc'], 'box']]],
    ['Steam to air', [], [['Steam to air', ['~bdAdvPct'], 'head'], ['', ['bdAdvAuto', 'bdAdvMan', 'bdAdvClose']]]],
    ['Coolant pump', [], [['Coolant pump', ['~imsgteavgid', 'imrsjy1m9g', 'imrsjy59pnu'], 'head']]]
  ];
  /* THE ORDER OF THE MACHINES IN A TAB is chosen by where their keys come to stand. The danger: a player thinks another tab is open, presses where its key would be, and stops a safety function. So
   * safety injection STOP, auxiliary feed STOP and the auxiliary feed valve lie under no key of another tab that an accident asks for (valves, steam dump, feed, coolant pump OFF, any AUTO), with 8 px round
   * them, in every window: test/verify_card_board_ui.js, SAME SPOT. Safety injection heads Inventory and Emergency alike. In a small window COL2 begins the second column. */
  var COL2 = { primary: 'Relief valves', inventory: 'Accumulator', secondary: 'Main steam valve', emergency: 'Main steam valve' };
  function machines(k) {
    var L = (k === 'emergency' ? (pp() ? PP.emergency : EMERGENCY) : PARTS[k].parts).slice(); if (small && k === 'primary') L.splice(3, 0, L.splice(2, 1)[0]);   // the spray under the relief valves there, so that the coolant pump's OFF is under nobody's key
    return L.map(function (m) { return { m: m, c: small && COL2[k] === m[0] }; });
  }
  /* what of the plant stays bright with it: the machines those keys move, their pipes, and the readings beside them */
  var BRIGHT = {}; ('pvSgSafe pvSgSafeTee pvToSafe pvToAir porv imrppb3kuav imrsi2svtgn imrobpq4a70 imrobnzlha1 ims3vqox0fc ims2k81zwi8 imrpp2g2m8k imrpp99kx2y imrprmm4u5q imsgu6qi776 imsgu622dld imsgu024ehh pms3ytv6lm2 pms3x1rbkod pms31ro0qi0 pms3kx59u4x pmsgu7y5cn4 pmsgu7yzs7q pmsgu7mar1c pmsgu16h63l pms3tcop5ni pms3tda86bw pms3tdwi5n9 '
    + 'shell building ims3w1cb6jc imrmstovyli ims2jf7fv7m bdPrtPress imrsgch20pv =imrpp99kx2y =pvSgSafe imsgunuyvon bdAdvPct imsgteavgid bdCtmtPress bdSgPress imsgt98wjjc').split(' ').forEach(function (i) { BRIGHT[i] = 1; });
  /* WHEN ITS TAB LIGHTS. An alarm lights the tab its controls are at home in; Emergency besides, only for these. Red: safety injection runs, containment pressure is at its highest alarm, or the reactor has tripped
   * and any other critical alarm stands. Yellow: containment pressure is high, or the reactor has tripped and coolant or steam generator water is going: subcooling, steam generator level or pressurizer level low.
   * After a plain trip pressure is low, the cooldown fast and the turbine tripped for a few minutes (Manuals/ch6 §6.1, "That is normal"): it stays dark.
   * Yellow too, in one sentence: the reactor has tripped, the coolant is still too hot for the cooldown system, no feedwater, main or auxiliary, has reached the steam generator for 30 s, and either auxiliary feed is
   * left on AUTO behind a shut valve with the level under 50 %, or the level is under 35 %, where auxiliary feed should be filling it (it holds 33 %; in a plain trip it starts near 37 %).
   * All of it from what the board shows. Dark when the player stops auxiliary feed on purpose, until the level is under 35 %. */
  var CALLS = { r: ['hpi_active', 'ctmt_press_hihi'], y: ['ctmt_press_hi'], trip: ['subcooling_low', 'sg_level_low', 'pzr_level_low'] };
  var DRY = { flow: 0.02, wait: 30, hot: 177, shut: 50, low: 35 }, dry0 = null, dryOn = false;   // hot: 350 °F, where the cooldown system can take over
  function unfed(s) {
    var F = s.instruments || {}, now = (s.metadata || {}).sim_time || 0, lv = F.sg_level, m = dryOn ? 2 : 0;   // m: once lit, the noise of the level does not put it out
    if (F.rps_scrammed !== true || !(F.tavg > DRY.hot) || !(F.fw_flow < DRY.flow && F.afw_flow < DRY.flow)) { dry0 = null; return dryOn = false; }
    if (dry0 === null || now < dry0) dry0 = now;
    return dryOn = now - dry0 >= DRY.wait && (lv < DRY.low + m || (lv < DRY.shut + m && F.afw_block_open === false && (s.control_state || {}).afw_auto === true));
  }
  function calls(s, dry) {
    var off = (s.instruments || {}).rps_scrammed === true, t = dry ? 'y' : ''; (s.alarms || []).forEach(function (a) {
      var p = a.state !== 'clear' && PRIO[a.priority], i = a.id; if (!p || i === 'reactor_trip') return; if (CALLS.r.indexOf(i) >= 0 || (off && p === 3)) t = 'r'; else if (!t && (CALLS.y.indexOf(i) >= 0 || (off && p === 2 && CALLS.trip.indexOf(i) >= 0))) t = 'y'; });
    return t;
  }
  /* THE KEYS: the first letter of each tab. The digits are the speeds, A the alarms, M the manual (ui/app.js) */
  var LETTER = { r: 'reactor', p: 'primary', i: 'inventory', c: 'containment', s: 'secondary', t: 'turbine', e: 'emergency' };
  function letters(e) {
    if (!on || !el || e.repeat || e.ctrlKey || e.metaKey || e.altKey || !LETTER.hasOwnProperty(e.key.toLowerCase())) return; var t = e.target;
    if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable) || (RD.PhoneView && RD.PhoneView.active())) return;
    if ([].some.call(document.querySelectorAll('[role="dialog"]:not(.bg-large):not(.pp-pop), .mission-overlay, .manual-overlay, .modal-overlay, [id$="Overlay"]'), function (o) { return !o.hidden && o.getClientRects().length; })) return;   // a window over the board has the keys; a part's own pop-up (ui/board_parts.js) is a piece of the panel
    var k = LETTER[e.key.toLowerCase()]; show(open !== k ? k : before || null);   // the letter of the open tab: back to the one before it, so that S, S or P, P swaps between two
  }
  /* WHAT EACH CONTROL ACTS ON (owner, 2026-12-25: "when hovering over a control to highlight the physical thing it's controlling."): a machine or pipe by its id, or a piece
   * of one machine (BIT). Every control needs an entry: test/verify_card_leaks_ui.js walks over all of them. RHR has no pump of its own: it uses the injection
   * train, from the hot leg. The trip blocks keep the reactor from tripping, so they light the rods. */
  var BIT = { rods: ['reactorVessel', '[data-role="rv-rods"][data-bank="control"]'], shut: ['reactorVessel', '[data-role="rv-rods"][data-bank="shutdown"]'], core: ['reactorVessel', '[data-role="fuel-pin"]'], heat: ['pressurizer', '[data-role="pzr-rod"]'], nozzle: ['pressurizer', '[data-role="pzr-nozzle"]'] };
  var ACT = {}; [
    [['imrpk6qzjq8', 'imrpk79mwng', 'imrpk8169ds', 'imrpk8grvcz', 'imrpk8kjsjs'], ['rods']], [['imrpnyaxsb3', 'imrpnyf37ju'], ['shut']], [['imrqr8ecji6', 'bdRodMg', 'imrsk4xz2dm'], ['rods', 'shut']], [['bdOneOverM'], ['core']],
    [['imrqp6avzkw', 'imrpq29jo7t'], ['imrmsjta95r', 'imrqp87ueqb', 'pms3x28fhhm', 'pms3l178g39']],
    [['imrsjy1m9g', 'imrsjy59pnu'], ['imrobpq4a70']], [['imrsg8b7b9o'], ['heat', 'nozzle', 'pms3ytzwwqw']], [['imro969lnex', 'imro96ei9hd', 'imro96h8lip', 'imro96mj15p'], ['heat']], [['imro8zestdm', 'imro900yzeq', 'imro901sddd', 'imro929i738'], ['nozzle', 'pms3ytzwwqw']],
    [['bdVlvPorv'], ['porv']], [['bdVlvBlock'], ['imrppb3kuav']],
    [['imrsgjmrjfg', 'imrsgjuh7l0', 'imrsgjwq1q0', 'bdMfwRestore', 'imro8xhy2me'], ['imrobph7xrq', 'pms31qm4iqh', 'pms31qjbqhy']], [['imrmssr9ihq', 'imrmssoa137'], ['ims2k81zwi8']], [['bdVlvAfw'], ['imrpp2g2m8k']], [['bdVlvMsiv'], ['imrpp99kx2y']],
    [['imrppqg6mcc', 'imrppquqg16', 'imrppqxggbj', 'ims31tq7mgc'], ['imrprmm4u5q']], [['bdAdvAuto', 'bdAdvMan', 'bdAdvClose', 'bdAdvSp'], ['imsgu6qi776']],
    [['imro8rmka2y', 'bdLoadRate', 'imro8ktzs3u', 'imro8lddxi', 'imro8len0oi'], ['imrr45syy4v', 'turbineGenerator']], [['ims3v42jghn'], ['coolingTower', 'pms3l83etan', 'pms3l89l83h']],
    [['imrmtg3r8ez', 'imrprbi6ui1', 'imrqn630s3b', 'imrpq48hn3t'], ['imrqp87ueqb', 'pms3l178g39']], [['imrmtimyxef', 'imrmtin8wm3'], ['pms3l18h7og']], [['imrle1mc0lk', 'imrldymb837', 'imrldz0wqds'], ['imrobnzlha1', 'pms3ytv6lm2']],
    [['bdVlvAccum'], ['imrppxt2aqd']], [['ims3wg27iif', 'ims3xfeye1q', 'ims3xu86zm5'], ['imrobnzlha1', 'pms3ytv6lm2', 'pms2ktktnan']]
  ].forEach(function (a) { a[0].forEach(function (i) { ACT[i] = a[1]; }); });
  /* the same where the cooldown system, the boric acid and the makeup water have parts of their own (ui/board_layout.js systems) */
  var ACT0 = {}, ACT1 = {}; [[['imrqp6avzkw', 'imrpq29jo7t'], ['pvAcidTank', 'pvAcid', 'pvMake', 'imrqp87ueqb', 'pms3l178g39']], [['imrle1mc0lk', 'imrldymb837', 'imrldz0wqds'], ['imrobnzlha1', 'pvSiOut', 'pms3ytv6lm2', 'pms3x1rbkod']], [['ims3wg27iif', 'ims3xfeye1q'], ['pvRhrValve', 'pvRhrPump', 'pvCooler', 'pvRhr', 'pvRhrBack']], [['ims3xu86zm5'], ['pvCooler']]].forEach(function (a) { a[0].forEach(function (i) { ACT0[i] = ACT[i]; ACT1[i] = a[1]; }); });
  /* A ROW NAMES A MACHINE, THE WHOLE MACHINE LIGHTS (owner, 2026-12-29: "The 3 min ECCS step should also highlight the ECCS pipe, pump."): what a label of a list or a text resolves to -> the machine with its pipes.
   * A label that is only a reading (Plant Pressure) is not here: it lights its figure alone. */
  var ROWS = {}; [
    ['ims3l6k3mb0 imrzpfd4qox imrle1mc0lk imrldymb837 imrldz0wqds', 'imrobnzlha1 pvSiOut pms3ytv6lm2 pms3x1rbkod'], ['imrmssto6d imrmssr9ihq imrmssoa137', 'ims2k81zwi8 pms3kx59u4x imrpp2g2m8k pms31ro0qi0'], ['imrpp2g2m8k', 'pms3kx59u4x imrpp2g2m8k pms31ro0qi0'],
    ['imrsjyqoq6t imrsjy1m9g imrsjy59pnu', 'imrobpq4a70 pms2kovvgnh pms2kozvu94 pms2kp1148p'], ['porv', 'porv pms3tcop5ni pms3tdwi5n9'], ['imrppb3kuav', 'imrppb3kuav pms3tda86bw pms3tcop5ni'], ['imrpp99kx2y', 'imrpp99kx2y pmsgu7yzs7q pmsgu7mar1c'],
    ['imrqxsodu5j imrsgjmrjfg imrsgjuh7l0 imrsgjwq1q0 imro8xhy2me', 'imrobph7xrq pms31qm4iqh pms31qjbqhy'], ['imrqrouhrdr', 'imrqrnclhn pmrr0uryodr pvFwCold'], ['imro8k5pzem imro8rmka2y bdLoadRate imro8ktzs3u imro8lddxi imro8len0oi', 'imrr45syy4v turbineGenerator'],
    ['imrppx5n1ay imrppxt2aqd', 'imrppx5n1ay imrppxt2aqd pms3l053p3x pms3x3czo4r'], ['imrmslvu2c0 imrmtimyxef imrmtin8wm3', 'pvLetHot pms3l18h7og'], ['imrmslginf9 imrmtg3r8ez imrprbi6ui1 imrqn630s3b imrpq48hn3t', 'imrqp87ueqb pms3l178g39 pvChgCold'],
    ['ims3xf18pk8 ims3wg27iif ims3xfeye1q', 'pvRhrValve pvRhrPump pvCooler pvRhr pvRhrBack'], ['ims3xu86zm5', 'pvCooler pvRhr pvRhrBack'], ['imrop5ouw7h imrprmm4u5q imrppqg6mcc imrppquqg16 imrppqxggbj ims31tq7mgc', 'imrprmm4u5q pmsgu16h63l pmrr0u9nib3'], ['imsgt1ebv1d bdAdvAuto bdAdvMan bdAdvClose bdAdvSp', 'imsgu6qi776 pvToAir'],
    ['imrmtlyf64y imrqp6avzkw imrpq29jo7t', 'pvAcidTank pvAcid pvMake imrqp87ueqb pms3l178g39'],
    ['imro94kec8b imro969lnex imro96ei9hd imro96h8lip imro96mj15p imrsg8b7b9o', 'pressurizer'], ['imro8ymb0jw imro8zestdm imro900yzeq imro901sddd imro929i738', 'pressurizer pmColdSpray pms3ytzwwqw'], ['imrpk3wvydp imrpny66npx imrqr8ecji6 bdRodMg imrpk6qzjq8 imrpk79mwng imrpnyaxsb3 imrpnyf37ju', 'reactorVessel']
  ].forEach(function (a) { a[0].split(' ').forEach(function (i) { ROWS[i] = a[1].split(' '); }); });
  var WITH = { Pressurizer: ['Heaters', 'Spray'], Charging: ['Letdown'] };   // one drawing, more than one set of controls
  /* a control's name for a screen reader, with its machine: "Heaters, AUTO", "Relief valves, Block valve, CLOSE". Its own tooltip stays its description */
  var WHO = {}; Object.keys(PARTS).forEach(function (k) { PARTS[k].parts.forEach(function (m) { m[2].forEach(function (r) { var l = r[0].split('|')[0] || (r[2] === 'side' ? (NAME[(r[1][0] || '').replace(/~/g, '')] || '').split('|')[0] : ''); r[1].forEach(function (i) { WHO[i] = { m: m[0], l: r[2] === 'side' || r[2] === 'box' || i === 'imrpq29jo7t' ? l : '' }; }); }); }); });
  if (PIN) { PARTS.reactor.parts.splice(0, 1); PARTS.turbine.parts.splice(0, 1); }   // rods and load stand whole in the block under SCRAM
  /* the phone's tables as they are; the desktop's tabs hold the same machines in rows of their own, and one tab more (chosen in prepare) */
  var MINE = { phone: { P: PARTS, T: TABS } }; if (PP) { MINE.desk = { P: JSON.parse(JSON.stringify(PARTS)), T: Object.assign({}, TABS) }; PP.parts(MINE.desk.P); if (RD.BoardCol) MINE.desk = { P: RD.BoardCol.parts(), T: RD.BoardCol.TABS }; }
  var LETTERS = null, C1 = RD.BoardCol;
  function tables() { if (MINE.desk && C1) MINE.desk = { P: C1.parts(), T: C1.TABS }; var m = PH() ? MINE.phone : MINE.desk; PARTS = m.P; TABS = m.T; LETTERS = LETTERS || LETTER; LETTER = PH() || !C1 ? LETTERS : C1.LETTER; }
  /* which tab, and which machine in it, an alarm belongs to: where the controls that help are (ids as in ui/phone_view.js PLACE). The pressurizer level is made with charging and
   * letdown. In a blackout the auxiliary feed is the first control that still does something: its steam-driven pump needs no power. */
  var PLACE = { rcp_trip: 'primary', rcp_cavitation: 'primary', pzr_heaters_shed: 'primary', pzr_level_low: 'inventory/Charging', pzr_level_cutoff: 'inventory/Charging', pzr_level_lolo: 'inventory/Charging', pzr_level_high: 'inventory/Charging', pzr_level_dev_low: 'inventory/Charging', pzr_level_dev_high: 'inventory/Charging',
    high_flux: 'reactor/Control rods', high_tavg: 'reactor', low_tavg: 'reactor', rod_limit_approach: 'reactor/Control rods', rod_limit: 'reactor/Control rods', rod_max_travel: 'reactor/Control rods', subcooling_low: 'primary/Pressurizer', subcooling_lost: 'primary/Pressurizer', sbo: 'secondary/Auxiliary feed', ctmt_h2_hi: 'containment', ctmt_h2_burn: 'containment',
    prt_temp_hi: 'primary', otdt_approach: 'reactor', opdt_approach: 'reactor', sr_high_flux: 'reactor', hi_flux_shutdown: 'reactor', msiv_closed: 'secondary', rhr_not_aligned: 'inventory/Cooldown system', hpi_active: 'inventory', accum_aligned: 'inventory',
    turbine_trip: 'turbine', load_imbalance: 'secondary', hotwell_lvl_lo: 'turbine', hotwell_lvl_hi: 'turbine', cst_lvl_lo: 'secondary' };
  /* the warnings that light no tab, each with its reason; every other warning or critical alarm must have one (test/verify_card_leaks_ui.js walks the plant's table) */
  var NOTAB = { reactor_trip: 'said beside SCRAM, whatever is open', heatup_rate_high: 'a rate of the whole plant, no one part', cooldown_rate_high: 'a rate of the whole plant, no one part' };
  var GHOME = { ims2immsvn6: 'primary', ims2immon9z: 'primary', ims2imn1nny: 'secondary' }, PRIO = { critical: 3, warning: 2, caution: 1 };
  var GLOW = ['ckl-step-glow', 'ckl-watch-glow', 'ckl-check-glow', 'ckl-glow', 'instr-glow', 'hl-glow', 'hl-pin', 'ckl-panel-glow', 'bd-key-press', 'bd-key-watch'];
  var SAME = { imrr1gwi93j: 'bdSgPress', ims31ngjkf8: 'ims3wm0d0bu', imrqzuhzre3: 'ims3xp168iy', imsguptyg16: 'bdAdvPct',   // the board's second tile of the same reading
    imro94kec8b: 'ims5gprvl7n', imro8ymb0jw: 'imsgt6qmdgx', imrsjyqoq6t: 'imsgteavgid', imrqxsodu5j: 'imrsgkz4lq0', imrmssto6d: 'imrmstovyli', imrop5ouw7h: 'imsgunuyvon', imrzpfd4qox: 'ims3w1cb6jc', imrmslginf9: 'imsgti1p0rm', imrmslvu2c0: 'imsgti0gnpf',   // a card of today's board: here its main reading is lit
    imro8k5pzem: 'imrppeh5hkb', ims3xf18pk8: 'bdRhrCooldownRate', imsgt1ebv1d: 'bdAdvPct' };   // and the turbine, cooldown system and steam-to-air cards, which this board does not draw at all

  /* two tiles whose words this board says its own way; the driver of today's board keeps its own (owner's writing review, 2026-12-25). The dump's line: what it holds, or, with no name before it, what state it is in */
  var HOLDS = { TAVG: 'HOLDS TEMP', 'STM PRESS': 'HOLDS PRESSURE', 'LO TAVG': 'TOO COLD' };   // the 1.13 desktop, on its panel and on the diagram: what the dump does, not the name of a mode
  var HELD = { TAVG: 'Coolant temp', 'STM PRESS': 'Steam pressure' }, STATE = { 'LO TAVG': 'COOLANT TOO COLD' };
  function say(id, f) { var t = el.tiles[id] || (el.tiles[id] = tile(id)); [].forEach.call(t.childNodes, function (x) { if (x.nodeType === 3 && x.nodeValue.trim()) { var w = f(x.nodeValue.trim()); if (w !== x.nodeValue) x.nodeValue = w; } }); return t; }
  function words() {
    say('ims3wy5oym4', function (w) { return w.replace(/ \d+\u2192$/, ''); });   // the ppm still to come is the target less what "now" reads; both stand under it
    say('bdDtMargin', function (w) { return w.replace(/^.* MGN /, ''); }); var held = false, t = say('imrppq5r7kw', function (w) { w = HELD[w] || STATE[w] || w; held = w === HELD.TAVG || w === HELD['STM PRESS']; return w; });
    var l = t.closest('.cc-row'); if (l = l && l.querySelector('.cc-lab')) l.style.visibility = held ? '' : 'hidden';
  }

  var SCRAM = 'imrqr8ecji6';
  var keep0 = null, rebuild = null, on = false, ctx = null, by = {}, homeOf = {}, el = null, open = null, page = 'reactor', mark = null, deps = {}, queued = false, before = null, last = null;   // before: the tab open before this one; last: the one closed last
  function drv() { return RD.PwrBoardDriver; }
  function mk(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }
  function sv(t, a, host) { var e = document.createElementNS(NS, t); Object.keys(a).forEach(function (k) { e.setAttribute(k, a[k]); }); if (host) host.appendChild(e); return e; }
  function tile(id) {   /* asked for every copy at every paint: kept while it stands on the stage. '=..' is a word of this file, never a tile */
    if (id.charAt(0) === '=') return null;
    var m = el && (el.tileOf || (el.tileOf = {})), t = m && m[id]; if (t && t.closest('.pwr-board-stage') && t.isConnected) return t;
    t = document.querySelector('.pwr-board-stage [data-item="' + id + '"]'); if (m) m[id] = t; return t;
  }
  function at(e, x, y, w, h) { e.style.left = x + 'px'; e.style.top = y + 'px'; if (w) e.style.width = w + 'px'; if (h) e.style.height = h + 'px'; return e; }
  function put(e, t) { var n = e.firstChild; if (n && n === e.lastChild && n.nodeType === 3) { if (n.nodeValue !== t) n.nodeValue = t; } else if (e.textContent !== t) e.textContent = t; }   // the text of the node, not a new node
  /* on the board: in the diagram and, on the desktop, in the control panel beside it */
  function all(q) { var a = [].slice.call(el.stage.querySelectorAll(q)); return el.col ? a.concat([].slice.call(el.col.querySelectorAll(q))) : a; }

  /* the leaks stand at this arrangement's holes; the phone and today's board keep their own */
  var LEAK0 = null;
  function leaks() {
    var F = RD.FailArt, N = RD.BoardLayout.LEAKS; if (!F) return; function of(k) { return k === F.stream.key ? F.stream : F.places[k]; }
    if (!LEAK0) { LEAK0 = {}; Object.keys(N).forEach(function (k) { LEAK0[k] = of(k).at; }); } Object.keys(N).forEach(function (k) { of(k).at = (on ? N : LEAK0)[k]; });
    var cold = on && !PH() && RD.BoardLayout.SETS[RD.BoardLayout.NOW].cold; if (cold) of('cold-leg').at = [Object.assign({}, N['cold-leg'][0], { pipe: cold })];
    if (on && PH()) of('steam-in').at = [Object.assign({}, N['steam-in'][0], { lean: 0, L: 80 })];   // there is room beside the pipe
    if (on && PH()) of('steam-out').at = [Object.assign({}, N['steam-out'][0], { angle: 100 })], of('air').at = [Object.assign({}, N.air[0], { x: 334, y: 190, angle: null })]; else if (on && small && RD.BoardLayout.NOW === 'wide') of('steam-out').at = [Object.assign({}, N['steam-out'][0], { L: 34 })];   // a small window: steam flow stands over the pipe there   // the phone's steam flow stands over the pipe: there the leak goes down
  }
  function prepare(c, main) {
    on = which && main; open = null; page = 'reactor'; mark = null; el = null; deps = {}; if (!keep0) before = last = null; if (which) tables();
    document.documentElement.classList.toggle('cc-on', on); if (which) leaks();
    listKeys(); if (!on && which && document.getElementById('ccNeed')) document.getElementById('ccNeed').remove();   // the phone's board, or another plant's: nothing of this one stays
    var col = PP && PP.column(on && !!pp()); if (col) { c.keyHosts = (c.keyHosts || []).concat(col); if (RD.PwrBoard.columns) RD.PwrBoard.columns(); }
    if (on) { size(); leaks(); ctx = c; c.bounds = BOUNDS; c.doc = arranged(); }
  }

  /* the player made the window or the board another size: the layout that is right there, with the same tab open */
  function check() { if (PH() || (RD.BoardPhone && RD.BoardPhone.wanted())) return; if (!on || !el || !rebuild || (RD.PhoneView && RD.PhoneView.active()) || pick() === small && Math.abs(Math.min(24, room().spare) - Math.min(24, fresh.spare)) <= 7) return; if (RD.PwrBoard.releaseHeld) RD.PwrBoard.releaseHeld(); keep0 = open; var f = held(); rebuild(); if (f) f(); }
  /* what had the keyboard has it again on the new board, with the figure half typed in a box */
  function held() {
    var e = document.activeElement, t = e && e.closest('.cc [data-item], .cc .cc-tab, .cc .cc-tag, .pp-col [data-item], .pp-col .cc-tab'); if (!t) return null; var col = t.closest('.pp-col') ? '.pp-col ' : '.cc ';   /* the control panel is a column of its own, not inside .cc (2026-12-27) */ var a = ['data-item', 'data-tab', 'data-tag'].filter(function (n) { return t.hasAttribute(n); })[0], n = [].indexOf.call(t.querySelectorAll('button, input'), e), v = e.tagName === 'INPUT' ? e.value : null;
    return function () { var q = document.querySelector(col + (a === 'data-tag' ? '.cc-tag' : a === 'data-tab' ? '.cc-tab' : '') + '[' + a + '="' + t.getAttribute(a) + '"]'), x = q && (n < 0 ? q : q.querySelectorAll('button, input')[n]); if (!x) return; x.focus({ preventScroll: true }); if (v != null && x.value !== v) x.value = v; };
  }
  function init(h) {
    if (!which) return; rebuild = h.rebuild; document.addEventListener('keydown', letters); var t = null, soon = function () { clearTimeout(t); t = setTimeout(check, 200); }, drag = false; window.addEventListener('resize', soon);
    document.addEventListener('pointerdown', function (e) { drag = !!(e.target.closest && e.target.closest('.bd-split')); }, true); ['pointerup', 'pointercancel', 'dblclick'].forEach(function (v) { document.addEventListener(v, function () { if (drag) soon(); }, true); });
  }

  /* today's board with its parts and pipes at this arrangement's places; every control tile stays in it, to be moved into the cards */
  function arranged() {
    var D = window.RD_PWR_BOARD_DOC, d = drv(), have = {}, put = {}, cp = function (o) { return JSON.parse(JSON.stringify(o)); }; if (d.docPatches) d.docPatches(D);
    D.items.forEach(function (i) { have[i.id] = 1; }); var like = (RD.BoardSystems || {}).LIKE || {}, SYS = LAY.o.where === 'systems', by0 = {}; Object.assign(ACT, SYS ? ACT1 : ACT0); var NEW = SYS || LAY.o.safe; if (NEW) RD.BoardSystems.hook(d, function () { return on && !!el && LAY ? LAY.o.where === 'systems' ? 'systems' : LAY.o.safe ? 'steam' : '' : ''; }); (d.extraItems() || []).forEach(function (i) { if (!have[i.id]) D.items.push(i); });
    LAY.items.forEach(function (q) { put[q[0]] = q[1]; });
    var gone = {}, items = D.items.filter(function (i) { if (i.kind === 'component' && !put[i.id] && !/Indicator/.test(i.comp)) gone[i.id] = 1; return !gone[i.id]; }).map(function (i) { return Object.assign(cp(i), put[i.id]); }); if (NEW) { D.items.forEach(function (i) { by0[i.id] = i; }); LAY.items.forEach(function (q) { if (!by0[q[0]]) items.push(Object.assign(like[q[0]] ? cp(by0[like[q[0]]]) : {}, { id: q[0], clickable: false }, q[1])); }); }
    return { grid: D.grid, items: items, pipes: LAY.pipes.map(function (q) { var o = cp(D.pipes.filter(function (z) { return z.id === (NEW && like[q[0]] || q[0]); })[0]); o.id = q[0]; o.from = q[1]; o.to = q[2]; o.phase = q[3]; o.size = q[4]; o.waypoints = q[5]; o.flowDir = q[6]; return o; }) };
  }

  /* ---- one source for every copy of a reading: what the board's own tile shows ---- */
  function valve(id, s) { var o = drv().compProps({ id: id }, s), f = o && o.openFrac; return f == null ? '' : f >= 0.98 ? 'Open' : f <= 0.02 ? 'Shut' : Math.round(f * 100) + ' %'; }
  function si() { return !!(ctx && ctx.units && ctx.units() === 'SI'); }
  /* THE SETTING BESIDE ITS PART (owner, 2026-12-29: "One issue is that some of the controls are readings, ie. the setting the system is currently in like auto or manual."; "i like your suggestion to put the setting next to the part."):
   * the lit key itself, so the word and the key cannot differ. Every machine of the panel with an AUTO key has one. USUAL: where the plant's own starting conditions leave that key in each mode of the plant (MEASURED 2026-12-29 on full power,
   * half power, hot zero, hot and cold shutdown); a list has more than one. Main feed in Mode 3 is OFF before a startup and AUTO after a trip. Another setting stands out by weight and a white letter, not by a colour (ui/board_ctl.css .pp-other) */
  var MODE = { '=m:spray': ['imro8zestdm', 'imro900yzeq', 'imro901sddd'], '=m:heat': ['imro969lnex', 'imro96ei9hd', 'imro96h8lip'], '=m:chg': ['imrmtg3r8ez', 'imrprbi6ui1', 'imrqn630s3b'], '=m:adv': ['bdAdvAuto', 'bdAdvMan', 'bdAdvClose'],
    '=m:feed': ['imrsgjmrjfg', 'imrsgjuh7l0', 'imrsgjwq1q0'], '=m:dump': ['imrppqg6mcc', 'imrppquqg16', 'imrppqxggbj'], '=m:eccs': ['imrle1mc0lk', 'imrldymb837', 'imrldz0wqds'], '=m:afw': ['imrmssr9ihq', 'imrmssoa137'] };
  var COLD = { '=m:spray': [2], '=m:heat': [1], '=m:feed': [2], '=m:dump': [2], '=m:afw': [1] }, USUAL = { 3: { '=m:feed': [0, 2] }, 4: COLD, 5: COLD, 6: COLD };   // the keys by their place in MODE; not named: AUTO
  function lit(id, s) {
    var n = -1, w = '', m = USUAL[((s || {}).true_state || {}).plant_mode] || {}; MODE[id].forEach(function (i, k) { var t = el.tiles[i] || (el.tiles[i] = tile(i)), b = t && t.querySelector('.bd-btn'); if (n < 0 && b && b.classList.contains('bd-active')) { n = k; [].forEach.call(b.childNodes, function (x) { if (x.nodeType === 3) w += x.nodeValue; }); w = (w || b.textContent || '').trim(); } });
    return { n: w === 'MAN' ? 'MANUAL' : w, u: '', c: '', odd: false, other: n >= 0 && (m[id] || [0]).indexOf(n) < 0 };
  }
  /* a system the player has shut: its word has the colour of its lit key, as the panel's frame and the attention list have it */
  var OFF = { imrppq5r7kw: ['CLOSED', 'imrppqxggbj'], ims3xw3vue6: ['SECURED', 'imrmssoa137'] };
  function tone(i) { var t = el.tiles[i] || (el.tiles[i] = tile(i)), b = t && t.querySelector('.bd-btn'), m = b && b.classList.contains('bd-active') && /bd-fit-([yr])/.exec(b.className); return !m ? '' : m[1] === 'r' ? 'rgb(255, 138, 114)' : 'rgb(255, 209, 102)'; }
  function src(id, s) {
    var F = s.instruments || {}, T = s.true_state || {};
    if (id === '=temp') return { n: F.containment_temp == null ? '\u2014' : (si() ? F.containment_temp : F.containment_temp * 9 / 5 + 32).toFixed(0), u: si() ? '\u00b0C' : '\u00b0F', c: '' };
    if (id === '=fans') return { n: F.ctmt_fan_active ? pp() || small ? 'Emergency' : 'Emergency cooling' : fansOn(s) ? 'Running' : 'Stopped', u: '', c: '' };
    if (id === '=way') { var lc = s.control_state || {}, ld = lc.load_cmd_mwe - lc.load_target_mwe, lr = lc.load_rate_mwe_min; return isFinite(ld) && Math.abs(ld) > 0.05 && (s.instruments || {}).turbine_tripped !== true && lr > 0 ? { n: (ld > 0 ? '+' : '\u2212') + +(+lr).toFixed(1), u: '/min', c: '' } : { n: '', u: '', c: '' }; }   // Load on its way: 96 typed and the output still 100 looked dead (play-test, 2026-12-26)
    if (id === '=tref') return { n: F.tref == null ? '\u2014' : (si() ? F.tref : F.tref * 9 / 5 + 32).toFixed(0), u: si() ? '\u00b0C' : '\u00b0F', c: '' };
    /* states that only a key of the panel said (owner, 2026-12-27: "A player should be able to understand the plant without looking at the control panel.") */
    if (id === '=holds') { var hd = src('imrppq5r7kw', s); return { n: hd.n.replace(/^HOLDS /, ''), u: '', c: hd.c, odd: hd.odd }; }   // behind the dump's setting: AUTO PRESSURE. With HOLDS before it the line ran into the condenser
    if (MODE[id]) return lit(id, s); if (id === '=turb') return { n: F.turbine_tripped === true ? 'TRIPPED' : 'LATCHED', u: '', c: F.turbine_tripped === true ? '#ffd166' : '', odd: F.turbine_tripped === true };
    if (id.slice(0, 3) === '=w:' && RD.BoardSystems) { var ws = RD.BoardSystems.word(id.slice(3), s); return ws ? { n: ws.n, u: '', c: ws.c, odd: ws.odd } : src({ injection: 'ims3w61jjbi', charging: '=m:chg', letdown: 'bdLetdownStatus', boron: 'ims3wy5oym4' }[id.slice(3)], s); }
    if (id === '=cool') return RD.BoardSystems.word('cooler', s);
    if (id === '=rhr' && LAY.o.where === 'systems') { var wr = RD.BoardSystems.word('cooldown', s); return { n: wr.n, u: '', c: wr.c, odd: wr.odd }; }
    if (id === '=rhr') return { n: F.rhr_valve_open ? F.rhr_running === true ? 'RUNNING' : 'ALIGNED' : 'ISOLATED', u: '', c: '', odd: !!F.rhr_valve_open };
    if (id === '=trip') { var B = (s.rps_state || {}).trip_block_status || {}, b = Object.keys(B).filter(function (k) { return B[k] && B[k].blocked; }), nb = b.length, off = F.rps_scrammed === true, bad = b.some(function (k) { return !B[k].permissive && !(k === 'sr_high' && F.intermediate_range > (B[k].permissive_amps || 1e-10)); });   /* a block the plant allows at this power and pressure is the normal state and stands with All alone; the source range's own permission reads false again once its detector is off */ return { n: off ? 'TRIPPED' : nb ? nb + ' blocked' : 'Ready', u: '', c: off ? '#ff8a72' : bad ? '#ffd166' : '', odd: off || bad }; }
    if (id === '=flowpct') { var fp = small ? flow(plain(FLOW), s) : {}; return { n: (fp.p || '').replace(' %', ''), u: fp.p ? '%' : '', c: fp.c || '' }; }   // a small window: the diagram has gpm alone
    if (id === '=h2') { var h2 = F.ctmt_h2, hh = h2 >= 4.1; return { n: h2 == null ? '\u2014' : h2.toFixed(1), u: '%', c: hh ? '#ffd166' : '', odd: hh }; }   // hydrogen in the building's air; yellow from the plant's own alarm
    if (id === '=rodroom') { var rm = F.rod_limit_margin, pw = F.power_range > 5 && F.rps_scrammed !== true && rm != null, tight = pw && rm < 10; return { n: pw ? String(Math.round(rm)) : '\u2014', u: pw ? 'steps' : '', c: tight ? '#ffd166' : '', odd: tight, near: pw && rm <= 20 }; }   // steps the control rods may still go in; it counts only while the reactor makes power
    if (id === '=cspray') return { n: F.ctmt_spray_active ? 'Spraying' : 'Ready', u: '', c: '' };
    if (id === '=pvSgSafe') { var sv = valve('pvSgSafe', s), up = sv === 'Open'; return { n: sv, u: '', c: up ? '#ffd166' : '', odd: up }; }   // shut is its ordinary state; open it shows with Main too
    if (id.slice(0, 3) === '=v:') return { n: drv().valveSays(id.slice(3), s), u: '', c: '', odd: false };   // the state of a valve beside its key (V in ui/board_col.js)
    if (id.charAt(0) === '=') { var w = valve(id.slice(1), s); return { n: w, u: '', c: '', odd: false, shut: !!w && w !== 'Open' }; }
    if (id === FLOW) return flow(plain(id), s);
    if (id === 'ims2jf7fv7m' && pp()) { var rv = plain(id); rv.n = { OPEN: 'Open', CLOSED: 'Shut' }[rv.n] || rv.n; return rv; }   // the word beside its key on the panel (valveSays); the phone and the classic board print OPEN and CLOSED
    if (id === 'imro6qsncb9' && pp()) { var sv0 = F.startup_rate, sq = plain(id), low = !(F.power_range > 5), k0 = !low || sv0 == null ? '' : RD.BoardGauges.colors.num[sv0 > 1 ? 'trip' : sv0 > 0.7 ? 'alarm' : 'best']; return { n: sq.n, u: sq.u, c: k0, odd: sq.odd || low && sv0 > 0.7 }; }   // green to 0.7, yellow to 1, red above 1 DPM; at power it says nothing
    return plain(id);
  }
  /* Coolant flow: the board's own tile has the meter's percent, and its colour is the low-flow trip's; here gpm, and the percent made from it (RD.BoardSystems.LOOP) */
  var FLOW = 'imsgteavgid', stay = {};
  function flow(v, s) { var L = RD.BoardSystems.LOOP, g = L.gauge(drv().dampedInstruments(s)); return g == null ? v : { n: L.text(g, si(), stay), u: si() ? 'm\u00b3/h' : 'gpm', p: L.pct(g, stay) + ' %', c: v.c, odd: v.odd }; }
  function plain(id) {
    var t = el.tiles[id] || (el.tiles[id] = tile(id)); if (!t) return { n: '', u: '', c: '' };
    var g = t.querySelector('.bd-ip-val'), v = g || (/bd-value/.test(t.className) ? t : t.querySelector('.bd-value, .bd-ro-read') || t), u = t.querySelector(g ? '.bd-ip-unit' : '.bd-unit');
    var n = ''; if (g) n = g.textContent; else [].forEach.call(v.childNodes, function (x) { if (x.nodeType === 3) n += x.nodeValue; });
    /* the colour as drawn: an alarm paints a reading by class, not by its own style. Asked for only when one of the two changed */
    var key = t.className + '|' + v.className + '|' + v.style.color, k = el.hue[id] || (el.hue[id] = {}); if (k.key !== key) { k.key = key; k.c = getComputedStyle(v).color; }
    var c = k.c, m = /rgb\((\d+), (\d+), (\d+)/.exec(c);
    n = n.trim(); if (id === 'imrppq5r7kw') n = HELD[n] || STATE[n] || n; if (OFF[id] && n === OFF[id][0]) c = tone(OFF[id][1]) || c; m = /rgb\((\d+), (\d+), (\d+)/.exec(c) || m; return { n: n, u: u ? u.textContent.trim() : '', c: c, odd: !!(m && +m[1] > 200 && +m[3] < 170) };
  }
  function copy(id) { var e = mk('span', 'cc-copy'); e.setAttribute('data-rd', id); el.copies.push({ id: id, e: e, n: e.appendChild(mk('b', 'cc-n')), u: e.appendChild(mk('i', 'cc-u')), p: id === FLOW ? e.appendChild(mk('i', 'cc-u cc-p')) : null }); return e; }

  function rows(list, host, id) {
    list.forEach(function (r) {
      if (pp() && PP.kinds[r[2]]) { host.appendChild(PP.row(r, function (i) { return cell(i, id); })); return; }
      var kind = r[2] || '', row = mk('div', 'cc-row' + (kind ? ' cc-' + kind : '')), a = (r[1][0] || '').replace('~', '');
      var only = r[1].every(function (i) { return /^[=~]/.test(i) || /value|readout/.test((by[i] || {}).kind || ''); });
      if (small && !kind && !r[0] && r[1].every(function (i) { return i.slice(0, 2) === '~~'; })) return; if (r[3]) row.setAttribute('data-sec', r[3]); if (kind === 'text') { host.appendChild(mk('div', 'cc-lab cc-say', r[0])); return; }
      if (kind === 'duo') { r[1].forEach(function (i) { var h = mk('div', 'cc-one'); h.appendChild(mk('span', 'cc-lab', DUO[i] || nm(i.replace('~', '')))); h.appendChild(cell(i, id)); row.appendChild(h); }); host.appendChild(row); return; }
      var lab = word(r[0]) || nm(a); if (lab) row.appendChild(mk(kind === 'head' || kind === 'cap' ? 'b' : 'span', kind === 'head' || kind === 'cap' ? 'cc-title' : 'cc-lab', lab));
      var cells = mk('div', 'cc-cells'); r[1].forEach(function (i) { if (i.slice(0, 2) === '~~') { if (small) return; i = i.slice(1); } var c = cell(i, id), n = i.charAt(0) === '~' && CAP[i.slice(1)]; if (n) { n = mk('span', 'cc-cap1'); n.appendChild(mk('span', 'cc-lab', word(CAP[i.slice(1)]))); n.title = (NAME[i.slice(1)] || '').split('|')[0]; n.appendChild(c); c = n; } if (c) cells.appendChild(c); });
      if (only) row.classList.add('cc-read');
      row.appendChild(cells); host.appendChild(row);
    });
  }
  /* the tab a reading belongs to: where its tile stands, or, for one that stands on the diagram alone, its system */
  /* the keys of this board in the guide's list of keys, and gone with it */
  function listKeys() { var p = document.querySelector('.help-keys'), o = document.getElementById('ccKeys'); if (o) o.remove(); if (on && p && !PH()) { o = p.appendChild(mk('span', '', ' · ' + Object.keys(LETTER).map(function (q) { return q.toUpperCase() + ' — ' + TABS[LETTER[q]]; }).join(' · ') + ' controls; the same letter again — back to the tab before')); o.id = 'ccKeys'; } }
  function homeAt(id) { if (pp()) return C1.home(id, page) || (el.rows && el.rows[id] ? '' : (TAGS[id] || [])[2]); return homeOf[id] || (TAGS[id] || [])[2] || pp() && PP.home(el, id); }
  function cell(i, id) {
    if (/^[=~]/.test(i)) return copy(i.replace('~', ''));
    if (id === 'emergency') { var t = el.tiles[i]; if (!t) return null; var q = document.createComment(i); el.lend.push({ t: t, there: q, home: t.parentNode.insertBefore(document.createComment(i), t) }); return q; } t = tile(i); if (!t) return null; el.tiles[i] = t; homeOf[i] = id; t.classList.add('cc-tile');
    named(t, i); if (i === FLOW) { var w = mk('span', 'cc-flow'); w.appendChild(t); w.appendChild(copy(FLOW)); return w; } return t;   // the phone's tab has the tile itself: its own percent is the meter's and is not drawn, src() reads it for its colour
  }
  /* every key and box says its machine to a screen reader: 'Heaters, AUTO'. Three machines have an AUTO, and the title of a box is no name of its keys */
  function named(t, i) {
    var b = t.querySelector('button.bd-btn, button, input'), w = WHO[i]; if (/^(button|number)$/.test((by[i] || {}).kind || '') || /^bd(Vlv|RodMg|OneOverM|LoadRate|Adv(Sp|Auto|Man|Close)|MfwRestore)/.test(i)) { b = t.querySelector('input') || b; if (b && w) { var n = t.appendChild(mk('span', 'cc-name')); n.id = 'cc-name-' + i; n.hidden = true; b.setAttribute('aria-labelledby', n.id); el.said.push({ n: n, b: b, w: w.m + (w.l && w.l !== w.m ? ', ' + w.l : b.tagName === 'INPUT' ? ', ' + ((t.querySelector('.bd-num-cap') || {}).textContent || 'setting').trim() : '') }); naming(el.said[el.said.length - 1]); } }
    if (w) [].forEach.call(t.querySelectorAll('.bd-num-steps button'), function (u, j) { u.setAttribute('aria-label', w.m + (w.l && w.l !== w.m ? ', ' + w.l : '') + (j ? ', down' : ', up')); });
  }

  function naming(q) { var x = ''; if (q.b.tagName !== 'INPUT') [].forEach.call(q.b.childNodes, function (c) { if (!(c.classList && c.classList.contains('bd-badge'))) x += ' ' + c.textContent; }); x = x.trim(); put(q.n, q.w + (x ? ', ' + x : '')); }

  function mounted() {
    if (!on) return; if (RD.BoardParts) RD.BoardParts.leave();
    var stage = document.querySelector('.pwr-board-stage'), doc = ctx.doc, keep = {};
    stage.classList.add('cc'); stage.classList.toggle('cc-small', small); wide = !!pp();
    by = {}; homeOf = {}; doc.items.forEach(function (i) { by[i.id] = i; if (i.kind === 'component') keep[i.id] = 1; });
    el = { stage: stage, col: pp() ? PP.col() : null, tabs: {}, bodies: {}, lend: [], copies: [], said: [], tags: {}, tiles: {}, hue: {}, near: null };
    Object.keys(LAY.flip).forEach(function (i) { tile(i).classList.add('cc-flip'); });
    var sys = LAY.o.where === 'systems';
    var b0 = function (i) { return LAY.at[i] ? LAY.at[i].h / 2 - 1 : 0; }; if (sys) { [['pvAcidTank', small ? 'Acid' : 'Boric acid', 0, small ? 16 : 10, 52], ['imrmsjta95r', 'Volume control tank', 1, b0('imrmsjta95r'), LAY.at.imrmsjta95r ? LAY.at.imrmsjta95r.w - 2 : 54], ['pvEdgeSi', small ? 'Injection' : 'Injection water', 12, small ? -26 : -19.8, small ? 100 : 124], ['pvEdgeMake', small ? 'Makeup' : 'Makeup water', small ? 10 : 10, small ? -44 : -44, small ? 78 : 66], ['ims3vqox0fc', 'Injection', 0, 20, 54]].forEach(function (a) { var b = LAY.at[a[0]]; if (!b) return; var t = el.stage.appendChild(mk('div', 'cc-tank', a[1])); t.setAttribute('data-of', a[0]); if (/^pvEdge/.test(a[0])) t.classList.add('cc-from'); if (/^(Boric acid|Makeup water|Volume control tank)$/.test(a[1])) t.classList.add('cc-two'); if (/^Volume/.test(a[1])) t.classList.add('cc-mid'); at(t, b.x + a[2], b.y + a[3], a[4]); }); }
    else [['ims3vqox0fc', small ? 'ECCS' : 'ECCS tank'], ['imrmsjta95r', 'Volume control']].forEach(function (a) { var b = LAY.at[a[0]], f = LAY.flip[a[0]], w = a[0] === 'ims3vqox0fc' ? 73 : b.w - 34, x = a[0] === 'ims3vqox0fc' ? b.x + (f ? b.w - 73 : 0) : b.x + 17; at(stage.appendChild(mk('div', 'cc-tank', a[1])), x, b.y + (b.h - (small ? 20 : 17)) / 2 + (a[0] === 'ims3vqox0fc' ? 3 : -4), w); });
    wide = false; GAUGES.forEach(function (g, i) {
      var t = tile(g), W = nm(g).replace('Average coolant temp', 'Coolant temp').replace('Average coolant', 'Coolant temp').replace('Steam generator level', 'Steam gen. level').replace('Subcooling margin', small ? 'Subcooling margin' : 'Subcooling');
      [].forEach.call(t.querySelectorAll('div, span'), function (e) { var min = small ? 19.9 : 13, f = parseFloat(e.style.fontSize); if (f && f < min) e.style.fontSize = min + 'px'; if (!e.children.length && /^[A-Z][A-Z .]{8,}$/.test(e.textContent)) { e.textContent = W; e.classList.add('cc-gname'); e.parentNode.classList.add('cc-ghead'); } });
      var more = small ? 0 : 15;   /* the first one also carries its trip limit */ t.style.left = (GW0 + i * GW + (i ? more - (i - 1) * more / 5 : 0)) + 'px'; t.style.width = (GW - 5 + (i ? -more / 5 : more)) + 'px'; t.style.height = GH + 'px'; t.style.top = TOP + 'px';
    });
    backs();
    if (pp()) boxed(doc); else {
    wide = !!pp(); if (PIN) { el.pin = mk('div', 'cc-pin'); if (pp()) rows(PP.pinned, el.pin, 'top'); else rows(PINNED, el.pin, 'top'); } stage.classList.toggle('pp', !!pp()); el.going = [];
    Object.keys(PARTS).forEach(function (k) {
      var body = mk('div', 'cc-body cc-b-' + k); el.bodies[k] = body;
      machines(k).forEach(function (q) { var m = q.m, sec = mk('section', 'cc-sec' + (q.c ? ' cc-col2' : '')); sec.setAttribute('data-sec', m[0]); rows(m[2], sec, k); body.appendChild(sec); });
    });
    var eb = el.bodies.emergency = mk('div', 'cc-body cc-b-emergency'); machines('emergency').forEach(function (q) { var m = q.m, sec = mk('section', 'cc-sec' + (q.c ? ' cc-col2' : '')); sec.setAttribute('data-sec', m[0]); rows(m[2], sec, 'emergency'); eb.appendChild(sec); });
    }
    stage.classList.toggle('pp', !!pp()); el.going = []; homeOf[SCRAM] = 'top'; homeOf.ims3l6k3mb0 = 'emergency';   /* the classic board's ECCS card, which the accident lists still name: its keys stand there */
    var ids = {}, d = drv(); d.pressableIds().concat(d.actionableIds()).forEach(function (i) { ids[i] = 1; });
    doc.items.forEach(function (i) { if (/button|number|scram/.test(i.kind)) ids[i.id] = 1; });
    var left = Object.keys(ids).filter(function (i) { return !homeOf[i] && tile(i) && by[i] && by[i].kind !== 'component' && getComputedStyle(tile(i)).display !== 'none'; }); el.left = left;
    if (left.length && !pp()) rows([['Other controls', left, 'keys']], el.bodies.reactor, 'reactor');
    [].forEach.call(stage.querySelectorAll(':scope > .bd-tile'), function (t) { if (!keep[t.getAttribute('data-item')]) t.classList.add('cc-gone'); });
    wide = false;
    /* the readings at their places */
    Object.keys(TAGS).forEach(function (id) {
      if (!TAGS[id]) return; var t = TAGS[id], how = t[5] || '', e = mk('div', 'cc-tag' + (how.indexOf('1') >= 0 ? ' cc-line1' : '') + (how.indexOf('r') >= 0 ? ' cc-r' : '') + (how.indexOf('c') >= 0 ? ' cc-c' : ''));
      if (how.indexOf('r') >= 0) { e.style.right = (2400 - t[0]) + 'px'; e.style.top = t[1] + 'px'; } else at(e, t[0], t[1]);
      if (how.indexOf('n') < 0) e.appendChild(mk('span', 'cc-lab', how.indexOf('k') >= 0 ? NAME[id].split('|')[1] : nm(id))); else e.setAttribute('aria-label', nm(id));
      e.appendChild(copy(id)); e.setAttribute('data-tag', id); if (how.indexOf('n') >= 0) e.classList.add('pp-in'); e.tabIndex = 0; e.title = nm(id);
      stage.appendChild(e); el.tags[id] = { e: e, g: t[2], always: t[3], how: how };
      e.addEventListener('keydown', function (x) { if (x.key === 'Enter') show(el.tags[id].g); });
    });
    if (pp()) el.rows = PP.extra({ stage: stage, copy: copy, mk: mk, nm: nm, tags: el.tags, TAGS: TAGS, show: show, small: small, top: TOP, x: GW0, y: TOP + GH + (small ? 3 : 6), tick: function () { tags(); } });
    /* the panel. SCRAM is always there, whatever is open, and so is the reason for a trip */
    var pn = el.panel = mk('div', 'cc-panel'), top = pn.appendChild(mk('div', 'cc-top')), sc = tile(SCRAM); sc.classList.remove('cc-gone'); sc.classList.add('cc-tile'); if (!pp()) top.appendChild(sc);
    var tr = top.appendChild(mk('div', 'cc-trip')); el.trip = tr.appendChild(mk('b', 'cc-title')); el.why = tr.appendChild(mk('span', 'cc-lab')); tr.setAttribute('role', 'status');
    if (pp()) { top.remove(); el.pin = mk('div', 'cc-pin'); C1.TOP.forEach(function (n) { el.pin.appendChild(C1.boxes()[n]); }); }
    if (PIN) pn.appendChild(el.pin);
    var tb = pn.appendChild(mk('div', 'cc-tabs')); tb.setAttribute('role', 'tablist'); tb.setAttribute('aria-label', 'Controls');
    Object.keys(TABS).forEach(function (t) { var b = el.tabs[t] = tb.appendChild(mk('button', 'cc-tab ' + loop(t), TABS[t])); b.type = 'button'; b.setAttribute('role', 'tab'); b.id = 'cc-tab-' + t; b.setAttribute('aria-controls', 'ccPage'); b.setAttribute('data-tab', t); var q = Object.keys(LETTER).filter(function (l) { return LETTER[l] === t; })[0].toUpperCase(); b.title = pp() ? TABS[t] + ' (key ' + q + '): ' + C1.TELL[t] + '. ' + q + ' again: back to the tab before.' : TABS[t] + ' controls (key ' + q + '; ' + q + ' again: back to the tab before)'; if (pp()) b.setAttribute('data-scanner-hint', TABS[t] + ' tab — ' + C1.TELL[t] + '. Key ' + q + '.'); b.setAttribute('aria-keyshortcuts', q); opener(b, t); if (!pp() && Object.keys(el.tabs).length === ROW1) tb.appendChild(mk('i', 'cc-brk')); });
    /* not Up and Down: on this board they are the rods (ui/app.js), whatever has the focus */
    tb.addEventListener('keydown', function (e) { var K = Object.keys(TABS), i = K.indexOf(e.target.getAttribute('data-tab')), N = K.length, d = { ArrowRight: 1, ArrowLeft: N - 1 }[e.key], n = e.key === 'Home' ? 0 : e.key === 'End' ? N - 1 : d ? (i + d) % N : -1; if (i < 0 || n < 0) return; e.preventDefault(); show(K[n]); el.tabs[K[n]].focus(); });
    el.slot = (pp() ? el.low = pn.appendChild(mk('div', 'pp-low')) : pn).appendChild(mk('div', 'cc-slot'));   /* pp-low: the lower card. It is as high as its page, or as the room; the page scrolls in it */ el.slot.id = 'ccPage'; el.slot.setAttribute('role', 'tabpanel');
    need();
    if (PANEL) at(pn, PANEL.x, PANEL.y, PANEL.w, PANEL.h);
    /* closed bodies stay in the page: the board keeps painting their tiles */
    el.store = mk('div', 'cc-store'); Object.keys(el.bodies).forEach(function (k) { el.store.appendChild(el.bodies[k]); }); if (pp()) Object.keys(C1.boxes()).forEach(function (n) { if (C1.TOP.indexOf(n) < 0) el.store.appendChild(C1.boxes()[n]); }); (el.col || stage).appendChild(el.store); (el.col || stage).appendChild(pn);
    el.marks = sv('svg', { 'class': 'cc-marks', width: 2400, height: 1600 }, stage);
    el.glow = sv('svg', { 'class': 'cc-glow', width: 2400, height: 1600, 'aria-hidden': 'true' }); stage.insertBefore(el.glow, el.backs.nextSibling); el.bits = sv('svg', { 'class': 'cc-bits', width: 2400, height: 1600, 'aria-hidden': 'true' }, stage);
    ctx.popHost = el.slot;   // the trip-block list opens in the panel
    /* a reading in the panel marks its place on the diagram, and the other way round */
    var both = [stage, el.col].filter(Boolean); ['mouseover', 'focusin'].forEach(function (ev) { both.forEach(function (g) { g.addEventListener(ev, function (e) { var x = e.target.closest && e.target.closest('.cc-tag, .cc-one, .cc-panel .cc-row'); link(x && idIn(x)); acts(x ? ctrlOf(e.target, x) : e.target.closest('.cc-panel .bd-pop') ? ['imrsk4xz2dm'] : e.target.closest('.cc-panel') ? ctrlOf(e.target, null) : []); }); }); });
    stage.addEventListener('mousemove', function (e) { if (e.target.closest('.cc-tab')) { hint(null); return; } var h = sysAt(e); near(h && h.k); hint(h); }); both.forEach(function (g) { g.addEventListener('mouseleave', function () { link(null); near(null); hint(null); acts([]); }); g.addEventListener('focusout', function () { link(null); acts([]); }); });
    /* On today's board a press on a drawn valve works the valve. Here a press on the plant only opens its system; the valve's key is in the panel.
     * Capture, so the valve's own handler never sees it. */
    var mine = function (e) { if (e.target.closest('.bd-maint-tag')) return null; var h = sysAt(e); if (h) e.stopPropagation(); return h; };
    /* Only the press is held back, never the release: a held rod key ends on it. And a press that began in the panel (a key, text in a number box) and ended over the plant, or
     * the other way round, is no click on either: the browser then reports one on what holds both. */
    var from = null, inPanel = function (q) { return !!(q && q.closest && q.closest('.cc-panel')); }; stage.addEventListener('pointerdown', function (e) { from = inPanel(e.target); }, true);
    ['pointerdown', 'mousedown', 'touchstart'].forEach(function (v) { stage.addEventListener(v, mine, true); });
    [].forEach.call(stage.querySelectorAll('.bd-tile[data-item] [tabindex="0"], .bd-tile[tabindex="0"]'), function (x) { var t = x.closest('.bd-tile'); if (!t.classList.contains('cc-tile') && !t.classList.contains('cc-gone')) x.tabIndex = -1; });
    stage.addEventListener('click', function (e) { var was = from; from = null; if (e.detail && was != null && was !== inPanel(document.elementFromPoint(e.clientX, e.clientY))) { e.stopPropagation(); return; } var h = mine(e); if (h) { var k = !pp() && open === 'emergency' && has(h.m) ? open : h.k; if (open === k && !pp() && mark === h.m) show(null); else show(k, h.m); } else if (open && !pp() && !e.target.closest('button, input, .cc-panel, .bd-pop, .bd-tile')) show(null); }, true);
    var mo = new MutationObserver(function (L) { if (!queued && L.some(function (m) { return /glow|hl-|bd-key/.test((m.oldValue || '') + m.target.getAttribute('class')); })) { queued = true; requestAnimationFrame(function () { queued = false; guide(); }); } }); both.forEach(function (g) { mo.observe(g, { subtree: true, attributes: true, attributeFilter: ['class'], attributeOldValue: true }); });
    /* today's board writes this box's unit in its caption, which the panel does not show: a pressure, or by hand the valve's opening */
    el.advU = mk('span', 'bd-num-unit'); var fr = tile('bdAdvSp').querySelector('.bd-num-frame'); fr.insertBefore(el.advU, fr.querySelector('.bd-num-steps'));
    split(); leads(); var k0 = keep0; keep0 = null; if (PH()) PH().mounted({ el: el, homes: homeOf, acts: acts, ctrlOf: ctrlOf, show: show, guide: guide, src: src, tabs: TABS, word: nm, ctx: ctx }); if (pp()) PP.size(); show(k0);
    if (pp() && RD.BoardParts) RD.BoardParts.mounted({ stage: stage, col: el.col, slot: el.slot, store: el.store, panel: el.panel, tabs: el.tabs, tile: tile, vessel: vessel, lay: function () { return LAY; }, pops: function (e) { ctx.popHost = e; }, refill: function () { mark = null; fill(); PP.more(el); }, after: function () { PP.more(el); guide(); } });
  }
  /* the desktop's column: the old board's boxes, ui/board_col.js */
  function boxed(doc) {
    C1.build({ host: el.col, items: doc.items, tile: tile, copy: copy, dev: PP.dev({ tile: tile, copy: copy }) }); Object.keys(C1.boxes()).forEach(function (n) { [].forEach.call(C1.boxes()[n].querySelectorAll('.cc-tile[data-item]'), function (t) { var i = t.getAttribute('data-item'); el.tiles[i] = t; homeOf[i] = n; named(t, i); }); });
  }
  /* the reactor's drawing in two layers by who controls them, each able to step back alone. The drawing keeps its parts and their order: runs of neighbours get a common parent */
  function split() {
    var s = tile('reactorVessel').querySelector('svg'), g = null, was = ''; el.rvg = { reactor: [], primary: [] };
    [].slice.call(s.children).forEach(function (c) {
      if (c.tagName === 'defs') return; var o = c.matches('.rv-core-pulse, [data-role="rv-cherenkov"]') || c.querySelector('[data-role="fuel-pin"], [data-role="rv-rods"]') ? 'reactor' : 'primary';
      if (o !== was) { g = sv('g', { 'class': 'cc-rv', 'data-own': o }); s.insertBefore(g, c); el.rvg[o].push(g); was = o; } g.appendChild(c);
    });
  }
  /* the same for a press or the pointer: rods, drives and core, or the water and the shell round them */
  function vessel(x, y) {
    var a = LAY.at.reactorVessel, u = (x - a.x - VES[1]) / VES[0], v = (y - a.y - VES[2]) / VES[0];
    if (v > -30 && v < 604 && ((u > 200 && u < 360 && v < 60) || (u > 180 && u < 380 && v > 272 && v < 464) || (v >= 60 && v <= 272 && RODX.some(function (r) { return Math.abs(u - r) < 13; })))) return { k: 'reactor', m: 'Control rods', i: 'reactorVessel' };
    return u > 122 && u < 438 && v > 60 && v < 604 && (v < 538 || Math.pow((u - 280) / 142, 2) + Math.pow((v - 538) / 64, 2) < 1) && (v > 144 || Math.pow((u - 280) / 140, 2) + Math.pow((v - 150) / 90, 2) < 1) ? { k: 'primary', m: 'Coolant pump', i: 'water' } : null;
  }
  /* THE PANEL'S HEIGHT goes to its rows (owner, 2026-12-25: "There's some blank space on the board. What should we do with it?"): one row height for all six tabs, the largest at which the
   * fullest of them fits. Worked out once, at the board's first paint: its figures must stand in it. */
  function fit() {
    if (pp()) { el.grow = 1; return; } var pn = el.panel, room = function () { return el.slot.clientHeight; }, k = 1, keys = Object.keys(PARTS); lend(false);
    keys.forEach(function (i) { el.slot.appendChild(el.bodies[i]); }); var tall = function () { return Math.max.apply(0, keys.map(function (i) { return el.bodies[i].offsetHeight; })); };
    for (k = 1.5; k > 0.9; k = Math.round((k - 0.02) * 100) / 100) { pn.style.setProperty('--grow', k); if (tall() <= room()) break; } lend(true); el.slot.appendChild(el.bodies.emergency); for (; k > 0.9 && el.bodies.emergency.offsetHeight > room(); k = Math.round((k - 0.02) * 100) / 100) pn.style.setProperty('--grow', Math.round((k - 0.02) * 100) / 100); el.store.appendChild(el.bodies.emergency); pn.style.setProperty('--grow', k); el.grow = k; keys.forEach(function (i) { el.store.appendChild(el.bodies[i]); }); el.slot.appendChild(el.bodies[page]); lend(shown('emergency'));
  }
  function shown(k) { return page === k; }
  /* the Emergency tab's keys: the other tabs' own tiles, in it while it is open, back at their place when it is not. */
  function lend(there) {
    el.lend.forEach(function (q) { var m = there ? q.there : q.home; if (q.t.nextSibling !== m) m.parentNode.insertBefore(q.t, m); });
    [].forEach.call(all('.cc-lentnote'), function (e) { e.remove(); }); var away = {};
    el.lend.forEach(function (q) { var r = q.home.parentNode.closest('.cc-row'), s = r.closest('.cc-sec'), k = homeOf[q.t.getAttribute('data-item')], n = s.getAttribute('data-sec'); r.classList.toggle('cc-lent', there && !r.querySelector('.cc-tile, [data-rd]')); s.classList.toggle('cc-lent', there && !s.querySelector('.cc-tile button, .cc-tile input')); n = n === 'Shutdown rods' ? 'Rod drive power' : n; (away[k] = away[k] || []).indexOf(n) < 0 && away[k].push(n); });
    if (there) Object.keys(away).forEach(function (k) { if (shown(k)) el.bodies[k].appendChild(mk('div', 'cc-lab cc-say cc-lentnote', 'Keys now under Emergency: ' + away[k].join(', ').toLowerCase() + '.')); });
  }
  function has(m) { return EMERGENCY.some(function (q) { return q[0] === m; }); }
  /* ---- the backings ---- */
  function backs() {
    var WALL = LAY.wall.join(' '), W = LAY.o.wall, RG = LAY.o.ring || [(W[0] + W[1]) / 2, W[2] + 34, 100], mid = RG[0], ry = RG[1], half = RG[2], DROPS = [], i, FANS = LAY.o.fans; for (i = -5; i < 6; i++) DROPS.push(mid + i * half * 0.19);
    var g = sv('svg', { 'class': 'cc-backs', width: 2400, height: 1600, 'aria-hidden': 'true' });
    sv('path', { d: WALL, 'class': 'cc-bldg' }, g);
    /* under every machine: the wall, and what works inside it */
    var c = el.ctmt = sv('g', { 'class': 'cc-ctmt' }, g); sv('clipPath', { id: 'ccBldg' }, c).appendChild(sv('path', { d: WALL }));
    el.sump = sv('rect', { x: 505, y: LAY.floor, width: 1023, height: 0, 'class': 'cc-sump', 'clip-path': 'url(#ccBldg)' }, c);
    sv('path', { d: 'M' + (mid - half) + ' ' + ry + 'H' + (mid + half) + DROPS.map(function (x) { return 'M' + (x - 4) + ' ' + (ry + 5) + 'L' + x + ' ' + ry + 'L' + (x + 4) + ' ' + (ry + 5); }).join(''), 'class': 'cc-ring' }, c);
    el.drops = sv('path', { 'clip-path': 'url(#ccBldg)', d: DROPS.map(function (x, i) { return 'M' + x + ' ' + (ry + 10 + i % 3 * 7) + 'V' + (LAY.floor - 6); }).join(''), 'class': 'cc-drops' }, c);
    el.fans = FANS.map(function (f) { var o = sv('g', { transform: 'translate(' + f + ')', 'class': 'cc-fan' }, c); sv('circle', { r: 9 }, o); return sv('path', { d: 'M0 0C-4 -3 -3 -8 0 -8C2 -6 2 -3 0 0C4 0 8 1 7 4C4 5 1 3 0 0C0 4 -3 8 -6 6C-6 3 -3 1 0 0' }, o); });
    ['cc-wash', 'cc-wall', 'cc-core'].forEach(function (n) { sv('path', { d: WALL, 'class': n }, c); });
    el.stage.insertBefore(g, el.stage.firstChild); el.backs = g;
    var h = sv('svg', { 'class': 'cc-sg', width: 2400, height: 1600, 'aria-hidden': 'true' }, el.stage); el.sg = {}; el.shade = {}; var SG = 'matrix(0.6056 0 0 0.6056 ' + (LAY.at.steamGenerator.x + 0.616 - 69 * 0.6056) + ' ' + (LAY.at.steamGenerator.y - 20 * 0.6056) + ')'; Object.keys(STEAM_GEN).forEach(function (k) { el.sg[k] = sv('path', { d: STEAM_GEN[k], transform: SG, 'vector-effect': 'non-scaling-stroke', 'class': 'cc-half cc-quiet cc-g-' + k }, h); el.shade[k] = sv('path', { d: STEAM_GEN[k], transform: SG, 'class': 'cc-shade' }, h); });
    var V = LAY.at.reactorVessel, M = 'matrix(' + [VES[0], 0, 0, VES[0], V.x + VES[1], V.y + VES[2]] + ')'; el.rv = {}; Object.keys(VESSEL).forEach(function (k) { el.rv[k] = sv('path', { d: VESSEL[k], transform: M, 'vector-effect': 'non-scaling-stroke', 'class': 'cc-half cc-quiet cc-g-' + k }, h); });
  }
  /* ---- ON THE PHONE, WITH A SYSTEM OPEN, THE REST STEPS BACK. Not on the desktop (owner, 2026-12-26: "Most of the time most of the plant is dimmed and I don't know how to un dim it."): there a quiet plate stands under the machines of the open tab, mark() in ui/board_ctl.js (owner, 2026-12-25: "Dim the sections that are not being controlled when a control card is open.") ----
   * Opacity on whole machines, pipes and names, set only when it changes; the drawing dims more than the text. Dimmed means ONE thing: this panel
   * does not control it ("Don't use dimming for issue highlight that should be done using the boards colors yellow and red"). So a machine in trouble dims like the rest;
   * a figure or a name that is yellow or red, or that a walkthrough points at, keeps its full colour. Hovering a zone brings it up.
   * At rest nothing is dimmed: only the player's own choice of a tab dims the others. */
  var TEES = { ims2kt7fu64: 'primary', ims2k3q7ehq: 'primary', ims2k1rhzh3: 'primary', bdSprayTee: 'primary', ims3yt5oyp8: 'primary', ims3x2n4o2p: 'primary', imsgu024ehh: 'secondary', imsgu622dld: 'secondary', pvSgSafeTee: 'secondary', ims31q71cmu: 'secondary', ims3x01kvp4: 'inventory' };
  function level(k, id) { var n = el.near; return !open ? (n && n !== k && !(n === 'emergency' && BRIGHT[id]) ? 1 : 0) : k === open || k === n || (BRIGHT[id] && (open === 'emergency' || n === 'emergency')) ? 0 : 2; }   // 0 full, 1 a little back, 2 back
  function set(e, v) { if (e && e.__ccDim !== v) { e.__ccDim = v; e.classList.toggle('cc-dim', v === 2); e.classList.toggle('cc-dim1', v === 1); } }
  function dim() {
    if (!el || !el.sg || pp()) return; var G = el.guide || {}, H = el.hot || {};
    LAY.items.forEach(function (q) {
      var id = q[0], a = LAY.parts[id], e = el.tiles[id] || (el.tiles[id] = tile(id)), v = level(a ? a[0] : TEES[id] || 'primary', id);
      if (id === 'reactorVessel') { var c = level('reactor'), w = level('primary'); v = Math.min(c, w); el.rvg.reactor.forEach(function (g) { set(g, c > v ? c : 0); }); el.rvg.primary.forEach(function (g) { set(g, w > v ? w : 0); }); }   // the same: rods and core, or the water and its shell
      if (id === 'steamGenerator') {   // two systems in one machine: the half that is not in hand steps back
        var p = level('primary'), s = level('secondary', 'shell'); v = p && s ? Math.min(p, s) : 0; el.shade.primary.style.opacity = p > v ? '' : 0; el.shade.secondary.style.opacity = s > v ? '' : 0;
      } set(e, v);
    });
    [].forEach.call(el.stage.querySelectorAll('[data-pipe]'), function (g) { var i = g.getAttribute('data-pipe'); set(g, level(LAY.whose[i], i)); });
    [].forEach.call(el.stage.querySelectorAll('.cc-tank'), function (t, i) { set(t, level('inventory', i ? '' : 'ims3vqox0fc')); });
    Object.keys(el.tags).forEach(function (i) { var t = el.tags[i], v = (t.v && t.v.odd) || G[i] || H[i] ? 0 : level(t.g, i); set(t.e, v); set(t.l, v); });
    set(el.ctmt, level('containment', 'building'));
  }
  /* YELLOW, RED AND LEAKS AT FULL COLOUR (owner, 2026-12-25: "issue highlight ... should be done using the boards colors yellow and red"). What a machine draws of its own
   * trouble (the ring of a shaking pump, the rim of a relief tank that is receiving, a leak inside a machine) is moved out of the machine to a layer over all of them,
   * at the very same place, so it does not dim with it. Its owner keeps drawing it: only the parent is another. */
  var OWN = '.bd-tile[data-item] svg [data-failart], .bd-tile[data-item] svg .rt-rim, .bd-tile[data-item] svg .rcp-body, .bd-tile[data-item] svg .rcp-cav-arcs';
  function marks() {
    [].forEach.call(el.stage.querySelectorAll(OWN), function (x) {
      var g = sv('g', { 'data-of': x.closest('[data-item]').getAttribute('data-item') }, el.marks); g.__home = x.parentNode;
      if (/rt-rim/.test(x.getAttribute('class') || '')) g.setAttribute('class', 'rt-recv'); g.appendChild(x);
    });
    /* placed when it comes, and again when the stage changes its size: read in pixels, the first paint is made before the board has its final one */
    var k = el.stage.style.transform + el.stage.style.zoom, a = null; [].forEach.call(el.marks.childNodes, function (g) {
      if (!g.firstChild) { g.remove(); return; } if (g.__k === k) return; a = a || el.marks.getScreenCTM(); var b = g.__home.getScreenCTM && g.__home.getScreenCTM(); if (!a || !b || !a.a) return; var m = a.inverse().multiply(b); g.__k = k;
      g.setAttribute('transform', 'matrix(' + [m.a, m.b, m.c, m.d, m.e, m.f].map(function (v) { return v.toFixed(5); }).join(' ') + ')');
    });
  }
  function fansOn(s) { return (s.true_state || {}).ac_available !== false; }   // as the engine drives them (#894): all four in normal operation, off when the power is lost
  /* moved once per paint, as the plant's pumps are: nothing here has a timer */
  function building(s) {
    var T = s.true_state || {}, F = s.instruments || {}, on = !!T.ctmt_spray_active, safe = !!T.ctmt_fan_safety, run = fansOn(s), h = Math.round(Math.max(0, Math.min(100, T.containment_sump_pct || 0)) * 0.7);
    el.ctmt.classList.toggle('cc-spraying', on); el.ctmt.classList.toggle('cc-safety', safe && run); el.ctmt.classList.toggle('cc-fansoff', !run); if (el.sumpH !== h) { el.sumpH = h; el.sump.setAttribute('y', LAY.floor - h); el.sump.setAttribute('height', h); }
    if (el.still == null) el.still = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); if (el.still || (s.metadata && s.metadata.running === false)) return;
    el.turn = ((el.turn || 0) + 1) % 360; if (run) el.fans.forEach(function (f) { f.setAttribute('transform', 'rotate(' + el.turn * 24 % 360 + ')'); }); if (on) el.drops.setAttribute('stroke-dashoffset', -el.turn * 5 % 18);
  }
  function opener(b, k) {
    b.addEventListener('click', function () { show(open === k ? null : k); });
    ['mouseenter', 'focus'].forEach(function (v) { b.addEventListener(v, function () { near(k); }); }); ['mouseleave', 'blur'].forEach(function (v) { b.addEventListener(v, function () { near(null); }); });
  }
  function parts(k) { return [el.tabs[k], el.sg[k], el.rv[k]].filter(Boolean); }
  /* what stands under the pointer: k the tab that controls it, m its machine. A free place: nothing */
  function sysAt(e) {
    if (RD.BoardParts && RD.BoardParts.on()) return null;   // a click on a machine shows its own controls: ui/board_parts.js
    if (e.target.closest('button, input, .cc-panel, .bd-pop')) return null;
    var t = e.target.closest('.cc-tag'); if (t) return { k: el.tags[t.getAttribute('data-tag')].g, m: null };
    var R = el.stage.getBoundingClientRect(), z = R.width / 2400, x = (e.clientX - R.left) / z, y = (e.clientY - R.top) / z, q = LAY.at.steamGenerator, u = x - q.x, v = y - q.y, r;
    if (u > 24 && u < 148 && v > 17 && v < 321) return { k: v > 255 || (u > 38 && u < 134 && v > 174) ? 'primary' : 'secondary', m: null };
    if (r = vessel(x, y) || part(x, y, 2)) return r;
    var id = null, d = 9; LAY.ways.forEach(function (w) { for (var i = 2; i < w.length; i++) { var a = w[i - 1], b = w[i], f = b[0] - a[0], g = b[1] - a[1], s = Math.max(0, Math.min(1, ((x - a[0]) * f + (y - a[1]) * g) / (f * f + g * g || 1))), h = Math.hypot(x - a[0] - s * f, y - a[1] - s * g); if (h < d) { d = h; id = w[0]; } } });
    if (id) { t = LAY.whose[id]; r = part(x, y, 34, t); return { k: t, m: r && r.m, i: id }; }
    if (r = part(x, y, 12)) return r;
    var W = LAY.o.wall, F = LAY.floor, p = new DOMPoint(x, y), c = el.stage.querySelector('.cc-bldg'), near1 = x > W[0] - 9 && x < W[1] + 9 && y > W[2] - 9 && y < F + 9 && [[0, 0], [11, 0], [-11, 0], [0, 11], [0, -11]].map(function (o) { p.x = x + o[0]; p.y = y + o[1]; return c.isPointInFill(p); });
    return near1 && near1.indexOf(true) >= 0 && near1.indexOf(false) >= 0 ? { k: 'containment', m: 'Containment' } : null;   // the wall itself
  }
  function part(x, y, g, pg) {
    var o = null, F = LAY.o.fans; Object.keys(HIT).forEach(function (n) { HIT[n].forEach(function (i) { if (!LAY.parts[i]) return;
      var a = LAY.parts[i]; if (o || !a || (pg && a[0] !== pg)) return;
      if (x >= a[1] - g && x <= a[1] + a[3] + g && y >= a[2] - g && y <= a[2] + a[4] + g) o = { k: a[0], m: pp() && i === 'imrpp2g2m8k' ? 'Auxiliary feed valve' : pp() && i === 'imrppb3kuav' ? 'Block valve' : n, i: i }; }); });   // on the panel each of the two has a card of its own
    var nk = LAY.neck; if (!o && nk && (!pg || pg === 'turbine') && x > nk[0] && x < nk[2] && y > nk[1] && y < nk[3]) o = { k: 'turbine', m: 'Condenser', i: 'condenser' };   // the condenser's neck, over its box
    if (!o && F && x > F[0][0] - 12 && x < F[1][0] + 12 && y > F[0][1] - 12 && y < F[2][1] + 12) o = { k: 'containment', m: 'Cooling' };
    return o;
  }
  /* a control in hand: what it moves stands out in white, over the dimming. Nothing is moved and nothing is redrawn: a halo round the machine, a wide line under the pipe,
   * a frame round the piece. Followed once per paint, because rods travel. */
  function ctrlOf(t, row) {
    var c = t.closest('.cc-tile[data-item]'), i = c && c.getAttribute('data-item'); if (ACT[i]) return [i];
    return row ? [].map.call(row.querySelectorAll('.cc-tile[data-item]'), function (q) { return q.getAttribute('data-item'); }).filter(function (q) { return ACT[q]; }) : [];
  }
  /* On the desktop a soft light from behind (owner, 2026-12-27: "a nice glow coming from behind/around it"): machines by RD.PwrBoard.glow, a pipe as strokes in each other, wider and fainter, in a drawing no larger than the pipes */
  function soft(ways, cls, much, ink) {
    var G = RD.PwrBoard.glow, S = G.steps(much), r = S[0][0] + 30, X = [], Y = []; ways.forEach(function (w) { w[1].forEach(function (q) { X.push(q[0]); Y.push(q[1]); }); (w[2] || []).forEach(function (q) { X.push(q[0]); Y.push(q[1]); }); });
    var x = Math.min.apply(0, X) - r, y = Math.min.apply(0, Y) - r, W = Math.max.apply(0, X) + r - x, H = Math.max.apply(0, Y) + r - y, s = sv('svg', { 'class': cls, width: W, height: H, viewBox: [x, y, W, H].join(' '), 'aria-hidden': 'true', style: 'left:' + x + 'px;top:' + y + 'px' });
    S.forEach(function (q, n) { ways.forEach(function (w) { if (!w[1].length) return; var e = sv('polyline', { points: window.StdPipe.pointsAttr(w[1]), style: 'stroke-width:' + (+w[3] + 2 * q[0]).toFixed(1) + ';stroke-opacity:' + q[1].toFixed(4) + ';stroke-linecap:round' + (ink ? ';stroke:' + ink : '') }, s); if (!n && w[0]) e.setAttribute('data-hit', w[0]); }); });
    return s;
  }
  function wide_(t) { return window.StdPipe.SIZES[LAY.pipes.filter(function (q) { return q[0] === t; })[0][4]] + 6; }   // bore and walls
  function behind(want) {
    var G = RD.PwrBoard.glow, hand = {}, ways = []; Object.keys(want).forEach(function (t) { if (BIT[t]) return; var w = LAY.ways.filter(function (q) { return q[0] === t; })[0]; if (w) ways.push([t, w.slice(1), null, wide_(t)]); else hand[t] = '#ffffff'; });
    G.set('hand', hand); G.drop(el.softP); el.softP = null; if (ways.length) G.show(G.layer().appendChild(el.softP = soft(ways, 'cc-glow cc-soft'))); G.drop(el.softB); el.softB = null;
  }
  /* the same light in the lists' cyan. Taken away at once, like the ring of the row it belongs to */
  var INK = '#5af0ff';
  function row(ids) {
    var want = {}; ids.forEach(function (i) { (ROWS[i] || []).forEach(function (t) { want[t] = 1; }); }); var key = Object.keys(want).join(); if ((el.rowKey || '') === key) return; el.rowKey = key;
    var G = RD.PwrBoard.glow, map = {}, ways = []; Object.keys(want).forEach(function (t) { var w = LAY.ways.filter(function (q) { return q[0] === t; }); if (w.length) w.forEach(function (q) { ways.push([t, q.slice(1), null, wide_(t)]); }); else map[t] = INK; });
    G.set('row', map); G.drop(el.softR); el.softR = null; if (ways.length) G.show(G.layer().appendChild(el.softR = soft(ways, 'cc-glow cc-soft cc-soft-row', null, INK)));
  }
  function acts(ids) {
    if (pp()) PP.point(ids); var want = {}; ids.forEach(function (i) { ACT[i].forEach(function (t) { want[t] = 1; }); }); var key = Object.keys(want).join(); if (!el || (el.act || '') === key) return; el.act = key;
    [].forEach.call(el.stage.querySelectorAll('.cc-hit, .cc-full'), function (x) { x.classList.remove('cc-hit', 'cc-full'); }); el.glow.textContent = '';
    Object.keys(want).forEach(function (t) {
      if (BIT[t]) { tile(BIT[t][0]).classList.add('cc-full'); if (BIT[t][0] === 'reactorVessel') el.rvg.reactor.forEach(function (g) { g.classList.add('cc-full'); }); return; } var w = LAY.ways.filter(function (q) { return q[0] === t; })[0];
      if (!w) { tile(t).classList.add('cc-hit'); return; }
      [].forEach.call(el.stage.querySelectorAll('[data-pipe="' + t + '"]'), function (g) { g.classList.add('cc-full'); }); if (!pp()) sv('polyline', { points: window.StdPipe.pointsAttr(w.slice(1)), 'data-hit': t, style: 'stroke-width:15' }, el.glow);
    }); if (pp()) behind(want); bits();
  }
  function bits() {
    var on = (el.act || '').split(',').filter(function (t) { return BIT[t]; }), n = 0, pl = pp(), host = pl ? el.softB : el.bits; if (!on.length && !(host && host.firstChild)) return; if (pl && !host) { host = el.softB = el.stage.appendChild(mk('div', 'cc-soft-bits')); host.setAttribute('aria-hidden', 'true'); } var a = on.length && el.bits.getScreenCTM();
    on.forEach(function (t) {
      var q = [].slice.call(tile(BIT[t][0]).querySelectorAll(BIT[t][1])); if (t === 'rods' || t === 'shut') q = [].slice.call(q[0].querySelectorAll('[data-role="rv-rod"]'));
      var B = q.map(function (e) { return e.getBoundingClientRect(); }).filter(function (b) { return b.width && b.height; });
      if (t === 'core' && B.length) B = [{ left: Math.min.apply(0, B.map(function (b) { return b.left; })), top: Math.min.apply(0, B.map(function (b) { return b.top; })), right: Math.max.apply(0, B.map(function (b) { return b.right; })), bottom: Math.max.apply(0, B.map(function (b) { return b.bottom; })) }];
      B.forEach(function (b) { var k = 1 / a.a, e = host.childNodes[n++] || (pl ? host.appendChild(mk('div', 'cc-bit')) : sv('rect', { rx: 4 }, host)), v = { x: (b.left - a.e) * k - 3, y: (b.top - a.f) * k - 3, width: (b.right - b.left) * k + 6, height: (b.bottom - b.top) * k + 6 };
        if (pl) { e.style.left = (v.x + 2).toFixed(1) + 'px'; e.style.top = (v.y + 2).toFixed(1) + 'px'; e.style.width = (v.width - 4).toFixed(1) + 'px'; e.style.height = (v.height - 4).toFixed(1) + 'px'; } else Object.keys(v).forEach(function (z) { e.setAttribute(z, v[z].toFixed(1)); }); e.setAttribute('data-hit', t); });
    });
    while (host.childNodes.length > n) host.lastChild.remove(); if (pl && !host.classList.contains('lit')) RD.PwrBoard.glow.show(host);
  }
  /* the other way: a machine under the pointer shows its controls when their tab is there (the tab is lit by near()) */
  function hint(h) {
    if (!el) return;   // the pointer leaves a board that is gone (the phone's came)
    var key = h ? h.k + h.m + h.i : ''; if (el.hint === key) return; el.hint = key; [].forEach.call(all('.cc-hint'), function (x) { x.classList.remove('cc-hint'); }); if (el.aim) { el.tabs[el.aim].classList.toggle('cc-near', el.aim === el.near); el.aim = null; } if (!h || !pp() && !(shown(h.k) || (shown('emergency') && has(h.m)))) return;
    var c = h.i ? [].filter.call(all('.cc-panel .cc-tile[data-item]'), function (q) { return (ACT[q.getAttribute('data-item')] || []).indexOf(h.i) >= 0; }) : [];
    if (!c.length && h.m) c = [].filter.call(all('.cc-slot .cc-sec'), function (x) { var n = x.getAttribute('data-sec'); return n === h.m || (WITH[h.m] || []).indexOf(n) >= 0; }); c.forEach(function (x) { x.classList.add('cc-hint'); });
    var w = !c.length && pp() && C1.where(h.k, h.m, open); if (w && el.tabs[w.tab]) { el.aim = w.tab; el.tabs[w.tab].classList.add('cc-near'); }   // its controls are under another tab: the one a press would open
  }
  function near(k) { if (!el || el.near === k) return; el.near = k; Object.keys(TABS).concat(pp() ? ['reactor', 'primary', 'secondary'] : []).forEach(function (i) { parts(i).forEach(function (x) { x.classList.toggle('cc-near', i === k); }); }); el.stage.classList.toggle('cc-point', !!k); if (pp()) PP.mark(); dim(); }
  function idIn(x) { if (x.getAttribute('data-tag')) return x.getAttribute('data-tag'); var c = [].filter.call(x.querySelectorAll('[data-rd], .cc-tile'), function (q) { return q.getClientRects().length && TAGS[q.getAttribute('data-rd') || q.getAttribute('data-item')]; })[0]; return c && (c.getAttribute('data-rd') || c.getAttribute('data-item')); }
  function link(id) {
    if (!el || el.link === id) return; el.link = id;
    Object.keys(el.tags).forEach(function (i) { el.tags[i].e.classList.toggle('cc-lit', i === id); if (el.tags[i].l) el.tags[i].l.classList.toggle('cc-lit', i === id); });
    [].forEach.call(all('.cc-panel .cc-tile, .cc-panel [data-rd]'), function (q) { q.classList.toggle('cc-lit', !!id && (q.getAttribute('data-rd') || q.getAttribute('data-item')) === id); });
  }
  /* the lines: drawn once, from each reading's own box */
  function leads() {
    var g = sv('svg', { 'class': 'cc-leads', width: 2400, height: 1600, 'aria-hidden': 'true' });
    Object.keys(TAGS).forEach(function (id) {
      var t = TAGS[id], L = t[4]; if (!L) return;
      var pts = L, e = pts[pts.length - 1];
      var o = sv('g', { 'data-line': id }, g); sv('polyline', { points: window.StdPipe.pointsAttr(pts) }, o); sv('circle', { cx: e[0], cy: e[1], r: small ? 3.4 : 2.6 }, o); el.tags[id].l = o;
    });
    el.stage.appendChild(g);
  }
  /* With nothing chosen the panel stands on the Reactor tab; on the desktop a tab is always open */
  function show(k, m) { var box = null; if (pp()) { if (!k) k = open || C1.first(); var w = C1.where(k, m, TABS[k] ? k : open || C1.first()); /* a tab that is named and holds the machine is the one that opens */ if (!w) return; k = w.tab; box = w.box; } if (open && k && k !== open) before = open; else if (!k && open) last = open; else if (k && last && last !== k) before = last; open = k || null; if (PH()) PH().fit(open); page = k || (pp() ? C1.first() : 'reactor'); mark = box || m || null; fill(); if (pp()) PP.more(el); }
  function fill() {
    if (RD.BoardParts) RD.BoardParts.drop();
    if (RD.PwrBoard && RD.PwrBoard.releaseHeld) RD.PwrBoard.releaseHeld();
    Object.keys(el.bodies).forEach(function (i) { if (el.bodies[i].parentNode !== el.store) el.store.appendChild(el.bodies[i]); }); [].forEach.call(all('.bd-pop'), function (p) { p.remove(); });
    el.panel.className = 'cc-panel ' + loop(page) + (open ? ' on' : '') + (PH() ? ' bp' : ''); link(null); acts([]); hint(null);
    [].forEach.call(all('.cc-sec, .cc-pin [data-sec]'), function (x) { x.classList.toggle('cc-mark', !!mark && (x.getAttribute('data-sec') === mark || (WITH[mark] || []).indexOf(x.getAttribute('data-sec')) >= 0)); });
    Object.keys(TABS).forEach(function (i) { var sel = i === page; parts(i).forEach(function (x) { x.classList.toggle('cc-open', i === open); x.classList.toggle('cc-sel', sel); }); el.tabs[i].setAttribute('aria-selected', sel ? 'true' : 'false'); el.tabs[i].tabIndex = sel ? 0 : -1; if (sel) el.slot.setAttribute('aria-labelledby', el.tabs[i].id); });
    if (mark && !pp()) [].concat([].slice.call(el.bodies[page].querySelectorAll('.cc-mark')), el.pin ? [].slice.call(el.pin.querySelectorAll('.cc-mark')) : []).forEach(function (x) { x.classList.remove('cc-flash'); void x.offsetWidth; x.classList.add('cc-flash'); });   // the eye finds it
    if (pp()) { C1.fill(el, page, mark); lend(false); } else { el.slot.appendChild(el.bodies[page]); lend(shown('emergency')); }
    /* A TAB OPENS AT ITS TOP (play-test 2026-12-26: Primary opened at Relief, where Reactor had been left, its heaters and spray out of sight). What a walkthrough asks for is then brought into sight: seek(), on the phone its bring() */
    el.slot.scrollTop = 0; el.sought = ''; if (PH()) PH().opened(); else if (mark && pp()) into(C1.boxes()[mark]); else if (mark) into(el.bodies[page].querySelector('.cc-mark'));
    var s = RD.PwrBoard && RD.PwrBoard.lastSnapshot && RD.PwrBoard.lastSnapshot(); if (s) tick(s); guide(); dim();
  }
  /* A walkthrough lights a control that may be on a page that is shut: then its tab is lit, and once it is
   * open the control. A reading is lit at its place on the diagram. */
  /* a valve lit in the diagram: its key is on the panel, and a text names that tab (2026-12-27) */
  var KEYOF = { porv: 'bdVlvPorv', imrppb3kuav: 'bdVlvBlock', imrpp99kx2y: 'bdVlvMsiv', imrpp2g2m8k: 'bdVlvAfw', imrppxt2aqd: 'bdVlvAccum' };
  /* a row of a list that tells what the plant does by itself lights the machine, no key and no tab: there is nothing to press (ui/app.js startRowGlow) */
  function SELF() { return !!document.querySelector('.sl-self'); }
  var BESIDE_KEY = { bdRhrCooldownRate: 'ims3xu86zm5' };   // a figure that stands in a box of the panel, by a control of that box
  function guide() {
    if (!el) return; if (pp()) RD.PwrBoard.glow.halos(); var want = {}, lit = {}, named = [], keys = {};
    GLOW.forEach(function (c) { [].forEach.call(all('.' + c), function (h) {
      var t = h.closest('[data-item]'), id = t && t.getAttribute('data-item'); if (!id) return; var hov = c === 'ckl-glow' && !h.classList.contains('ckl-act'); if (hov) named.push(id); id = SAME[id] || id; var look = hov && SELF(); if (pp() && KEYOF[id] && !look) { id = KEYOF[id]; if (hov) keys[id] = 1; } if (pp() && id === 'imrppq5r7kw' && TAGS.imsgunuyvon) lit.imsgunuyvon = 1;   // what the dump holds stands under its opening
      if (TAGS[id] || el.rows && el.rows[id]) lit[id] = 1; if (lit[id] && pp() && !homeOf[id]) return;   // it stands in the diagram, not under a tab
     
      var bare = pp() && BESIDE_KEY[id] && !el.tags[id] && !(el.rows && el.rows[id]) /* a low window has no room for it in the diagram: the tab of its box is marked (Cooldown rate, 1366x700) */, g = homeAt(bare ? BESIDE_KEY[id] : id); if (look) return; if (hov && TABS[g]) { want[g] = want[g] === 'press' ? 'press' : 'row'; return; } var hid = PH() && PH().sheet() && c === 'ckl-step-glow'; /* a card stands over the open tab: its key brings the control back */ var cov = !!(RD.BoardParts && RD.BoardParts.covers()); if (!TABS[g] || !hid && (g === page && !cov || t.closest('.cc-slot')) || (TAGS[id] && c !== 'ckl-step-glow')) return; want[g] = (c === 'ckl-step-glow' || c === 'bd-key-press' || h.classList.contains('ckl-act')) && !h.classList.contains('ckl-step-done') ? 'press' : want[g] || 'see';
    }); });
    Object.keys(TABS).forEach(function (k) { parts(k).forEach(function (x) { x.classList.toggle('cc-want', want[k] === 'press'); x.classList.toggle('cc-want2', want[k] === 'see'); x.classList.toggle('cc-want3', want[k] === 'row'); }); });
    if (pp() && document.querySelector('#alarmStack.ckl-glow, .ckl-glow[data-ack="ctmt_h2_hi"]')) lit['=h2'] = 1;   // the hydrogen alarm's own reading
    if (pp()) { row(named); Object.keys(el.tiles).forEach(function (i) { el.tiles[i].classList.toggle('pp-ask', !!keys[i]); }); }
    Object.keys(el.tags).forEach(function (i) { el.tags[i].e.classList.toggle('cc-guide', !!lit[i]); }); el.guide = lit; tags(); dim(); if (el.col) seek();
  }
  /* A LOW WINDOW: a long tab scrolls, so a machine clicked on the diagram and the control a walkthrough step asks for are scrolled into sight. Once for each control, never against the player's own scrolling */
  function into(e) { if (!e || !el.col) return; var b = el.slot.getBoundingClientRect(), r = e.getBoundingClientRect(); if (r.bottom > b.bottom - 4) el.slot.scrollTop += Math.min(r.top - b.top - 4, r.bottom - b.bottom + 10); else if (r.top < b.top) el.slot.scrollTop += r.top - b.top - 4; }
  function seek() {
    var g = el.slot.querySelector('.ckl-step-glow:not(.ckl-step-done), .bd-key-press'), t = g && g.closest('[data-item]'), k = t ? page + t.getAttribute('data-item') : ''; if (k === el.sought) return; el.sought = k; if (t) into(t.closest('.pp-box, .cc-row') || t);
  }
  function tags() {
    if (!el) return;   // asked for while the board is being taken down or put up
    var G = el.guide || {}; if (pp()) { PP.readings(el, G, el.hot || {}, el.seen || {}, small); return; }
    Object.keys(el.tags).forEach(function (i) { var t = el.tags[i], v = t.v || {}, yes = !!(t.always || t.g === open || (BRIGHT[i] && open === 'emergency') || v.odd || G[i] || (t.how.indexOf('v') >= 0 && parseFloat(v.n) > 0) || (t.how.indexOf('s') >= 0 && v.shut)); if (t.e.hidden === yes) t.e.hidden = !yes; if (t.l) t.l.style.display = yes ? '' : 'none'; });
  }
  /* THE ORDER OF WHAT NEEDS ATTENTION, in one sentence: after a trip first what says that the steam generator gets no water (Secondary, auxiliary feed), then what says that the core loses water or
   * pressure (Inventory, safety injection), then the rest, in each the worse first; before a trip the worse first. So the first entry leads to the control that helps. */
  var FIRST = { sbo: 2, sg_level_lolo: 2, pzr_pressure_lolo: 1, subcooling_lost: 1, pzr_level_lolo: 1, hpi_active: 1 }, HELPS = { sg_level_lolo: 'secondary/Auxiliary feed', pzr_pressure_lolo: 'inventory/Safety injection', subcooling_lost: 'inventory/Safety injection', pzr_level_lolo: 'inventory/Safety injection', hpi_active: 'inventory/Safety injection' };
  var ONLY = /^(pzr_level_(low|cutoff|lolo)|ctmt_h2_(hi|burn)|rhr_not_aligned)$/;   // what helps stands under Safety alone: they had no light outside an accident
  function alarms(s, dry) {
    var off = (s.instruments || {}).rps_scrammed === true;
    var P = ctx.protection && ctx.protection(), rowsOf = {}, out = {}, hot = {}; ((P && P.alarms) || []).forEach(function (a) { rowsOf[a.id] = a; });
    (s.alarms || []).forEach(function (a) {
      var p = a.state !== 'clear' && PRIO[a.priority], w = rowsOf[a.id]; if (!p || NOTAB[a.id]) return;
      var at0 = (off && HELPS[a.id] || PLACE[a.id] || '').split('/'); if (pp() && at0[0]) at0[0] = (C1.where(at0[0], at0[1], page) || { tab: 'emergency' }).tab; var hs = at0[0] ? [at0[0]] : [];
      if (!hs.length && w) { var k = w.instrument, ids = deps[k] || drv().readoutDeps(k, s); if (ids.length) deps[k] = ids; ids.forEach(function (i) { i = SAME[i] || i; hot[i] = 1; var h = GHOME[i] || homeAt(i); if (pp() && h && !TABS[h]) h = h === 'top' ? page : (C1.where(h, null, page) || {}).tab; if (PARTS[h] && hs.indexOf(h) < 0) hs.push(h); }); hs = hs.slice(0, 1); if (!hs.length && pp()) hs = ['emergency']; /* no control of its own (containment pressure): the list says it all the same */ }
      hs.forEach(function (h) { (out[h] = out[h] || []).push({ p: p, t: a.tile_label, m: at0[1], g: off && FIRST[a.id] || 0, o: ONLY.test(a.id) }); });
    });
    var DT = pp() ? (C1.where(null, 'Auxiliary feed', page) || {}).tab : 'secondary'; if (dry) (out[DT] = out[DT] || []).push({ p: 2, t: 'No feedwater reaches the steam generator', m: 'Auxiliary feed', g: 3 });
    Object.keys(out).forEach(function (h) { out[h].sort(function (a, b) { return b.p - a.p; }); });
    el.hot = hot; return out;
  }
  /* "I like showing startup rate when it's relevant on the board.", "Should we show both startup trade and low  range when they are applicable?" (owner, 2026-12-25): the two places beside the rod keys have,
   * below 5 % indicated power, the neutron range that is on scale (the source range while its detector is on, else the intermediate range) and the startup rate; above 6 % power and ΔREF; between the two
   * whichever stood there. One short name each, in every window: the long ones do not fit beside each other. */
  function slots(s) {
    if (pp()) return; var F = s.instruments || {}, P = F.power_range; if (!el.pin || typeof P !== 'number' || !isFinite(P)) return; if (P < 5) el.low = true; else if (P > 6 || el.low === undefined) el.low = false;
    var L = el.low, src = !!F.sr_energized; [['imrzl4b7g9m', !L], ['imro6qutiht', L && src], ['imro6rctcgm', L && !src], ['bdTrefDev', !L], ['imro6qsncb9', L]].forEach(function (a) { var e = (el.swap ? el.swap[a[0]] : el.pin.querySelector('[data-rd="' + a[0] + '"]')).parentNode; if (e.hidden === a[1]) e.hidden = !a[1]; });
  }
  /* LOAD ON ITS WAY (play-test 2026-12-26: 96 typed, the output still read 100 eight seconds later, and it looked dead). By each Load box: what the output is now (on the desktop it stands before the box) and how fast it goes, only while the ramp
   * is short of the figure in the box. The place is kept, so nothing moves when it comes and goes. */
  function going(s) {
    if (pp()) return;
    var C = s.control_state || {}, I = s.instruments || {}, d = C.load_cmd_mwe - C.load_target_mwe, yes = isFinite(d) && Math.abs(d) > 0.05 && I.turbine_tripped !== true && C.load_rate_mwe_min > 0, r = +(+C.load_rate_mwe_min).toFixed(1) + ' MW/min', t = !yes ? '' : PH() && !(PH().geo().side && PH().geo().W < 720) ? 'now ' + src('imrppeh5hkb', s).n + ', ' + r : r;   // elsewhere the output stands before the box, or on the plant beside it
    if (!el.going.length) [].forEach.call(document.querySelectorAll('.cc-panel [data-item="imro8rmka2y"], .cc-store [data-item="imro8rmka2y"]'), function (b) { el.going.push(b.closest('.cc-row').appendChild(mk('span', 'cc-going'))); });
    el.going.forEach(function (e) { put(e, t); });
  }
  function tick(s) {
    if (RD.BoardParts) RD.BoardParts.tick(s);
    if (s && on && el && LAY && LAY.o.where === 'systems') RD.BoardSystems.paint(s, function (i) { return el.tiles[i] || (el.tiles[i] = tile(i)); }, el.stage);
    if (!on || !el || !s) return; slots(s); going(s);
    building(s); if (pp()) { say('bdDtMargin', function (w) { return w.replace(/^.* MGN /, ''); }); say('imrppq5r7kw', function (w) { return HOLDS[w] || (C1.OLD ? w : w.replace(/^MAN (?=\d)/, 'MANUAL ')); }); if (!C1.OLD) { say('ims3wy5oym4', function (w) { return w.replace(/ \d+\u2192$/, ''); }); C1.boron(s); } } else words(); put(el.advU, (s.control_state || {}).adv_mode === 'manual' ? '%' : si() ? 'MPa' : 'psi'); var seen = {};
    el.copies.forEach(function (c) { var v = seen[c.id] || (seen[c.id] = src(c.id, s)); put(c.n, v.n); put(c.u, v.u); if (c.p) put(c.p, v.p || ''); if (c.c !== v.c) c.e.style.color = c.c = v.c; if (c.o !== !!v.other) { c.o = !!v.other; c.e.classList.toggle('pp-other', c.o); } var t = tile(c.id), k = t ? t.classList : null;   /* yellow while driven, the red flash of a refused press: the copy is the one seen */
      ['bd-val-moving', 'bd-val-refused'].forEach(function (q) { var y = !!k && k.contains(q); if (c[q] !== y) c.e.classList.toggle(q, c[q] = y); }); });
    if (pp()) Object.keys(OFF).forEach(function (i) { var t = tile(i), v = src(i, s), c = v.n === OFF[i][0] ? tone(OFF[i][1]) : ''; if (t && t.__tone !== c) { t.__tone = c; t.classList.toggle('pp-tone', !!c); t.style.setProperty('--tone', c); } });
    if (RD.BoardWires) RD.BoardWires.tick(s, el, function (i) { return el.tiles[i] || (el.tiles[i] = tile(i)); });
    el.seen = seen; Object.keys(el.tags).forEach(function (i) { el.tags[i].v = seen[i]; }); tags(); if (!el.grow) fit();
    el.said.forEach(naming); marks(); bits(); var C = s.instruments || {}, P = s.rps_state || {}, off = C.rps_scrammed === true, why = off && ctx.tripLabel ? ctx.tripLabel(P.last_trip_reason) || '' : '';
    put(el.trip, off ? 'Reactor tripped' : 'Not tripped'); put(el.why, off ? why : 'Reactor'); el.trip.parentNode.classList.toggle('cc-tripped', off);
    var dry = unfed(s), A = alarms(s, dry), RANK = { g: 0, w: 1, y: 2, r: 3 }, todo = [], TN = [], BT = {}, box = function (n, c) { if (n && (!BT[n] || RANK[c] > RANK[BT[n]])) BT[n] = c; };
    Object.keys(PARTS).forEach(function (k) {
      var tone = '';
      PARTS[k].parts.forEach(function (g) { g[1].forEach(function (i) {
        var t = el.tiles[i] || (el.tiles[i] = tile(i)), b = t && t.querySelector('.bd-btn'); if (!b || !b.classList.contains('bd-active')) return;
        var m = /bd-fit-([gwyr])/.exec(b.className), c = b.classList.contains('bd-actuated') || b.classList.contains('bd-warn') ? 'y' : m ? m[1] : 'w', x = (b.firstChild.nodeValue || '').trim();
        if (RANK[c] < 2) return; if (pp()) { var ho = C1.home(i, page); box(C1.boxOf(i), c); if (ho === 'top') { if (k === page) todo.push({ k: k, t: g[0] + ': ' + state(x), c: c, p: c === 'r' ? 3 : 1, m: g[0] }); return; } if (ho !== k) return; } todo.push({ k: k, t: g[0] + ': ' + (x === 'AUTO' ? 'running' : state(x)), c: c, p: c === 'r' ? 3 : 1, m: g[0] }); if (!tone || RANK[c] > RANK[tone]) tone = c; }); });
      (A[k] || []).forEach(function (a) { todo.push({ k: k, t: a.t, c: a.p === 3 ? 'r' : 'y', p: a.p + 0.5 + 10 * a.g, m: a.m }); var bn = pp() && a.m && C1.machine(null, a.m); if (bn) { box(bn, a.p === 3 ? 'r' : 'y'); if (C1.TOP.indexOf(bn) >= 0) return; } tone = a.p === 3 || tone === 'r' ? 'r' : 'y'; });
      if (pp()) { var ea = k === 'emergency' && (A[k] || []).filter(function (a) { return a.o; }); if (ea && ea.length) tone = ea.some(function (a) { return a.p === 3; }) ? 'r' : 'y'; else ea = null; /* Emergency lights outside an accident too for ONLY's alarms */ if (tone && k !== page && (k !== 'emergency' || ea)) TN.push({ k: k, c: tone, p: Math.max.apply(0, todo.filter(function (q) { return q.k === k; }).map(function (q) { return q.p; }).concat(0)) }); return; }
      parts(k).forEach(function (x) { ['y', 'r'].forEach(function (c) { x.classList.toggle('cc-is-' + c, tone === c); }); });
    });
    var E = calls(s, dry && !pp()) /* the panel lights the tab of the auxiliary feed for it, above */, acc; if (pp()) { C1.tone(BT); TN.sort(function (a, b) { return RANK[b.c] - RANK[a.c] || b.p - a.p; }); var go = TN[0]; acc = go && E === 'r' && go.c !== 'r' && page !== 'emergency'; if (acc) go = null; /* an accident's red goes before another system's yellow */ if (go) E = go.k === 'emergency' ? go.c : '';   /* no tab holds all an accident needs: the tab of the worst trouble lights */ Object.keys(TABS).forEach(function (k) { if (k !== 'emergency') parts(k).forEach(function (x) { ['y', 'r'].forEach(function (c) { x.classList.toggle('cc-is-' + c, !!go && go.k === k && go.c === c); }); }); }); } parts('emergency').forEach(function (x) { ['y', 'r'].forEach(function (c) { x.classList.toggle('cc-is-' + c, E === c); }); });
    if (pp()) PP.tick(s, { el: el, LAY: LAY, page: page, open: open, small: small, ctx: ctx, src: src, bright: BRIGHT }); dim(); attention(todo, s); if (PH()) PH().tick(s, todo);
  }
  /* WHAT NEEDS ATTENTION stands in the Instructor tab (owner, 2026-12-25: "I think anything like that should be in the instructor tab."), under whatever is there: a step or a
   * failure report keeps its place when the list comes, grows or goes. What the Instructor already names is not said again. An entry opens its tab. */
  function need() {
    var log = document.getElementById('instrLog'), old = document.getElementById('ccNeed'); if (old) old.remove(); el.need = mk('section', 'cc-need'); el.need.id = 'ccNeed'; el.need.hidden = true; el.need.setAttribute('aria-label', 'Needs attention'); if (log) log.parentNode.insertBefore(el.need, document.getElementById('cklBtns'));
  }
  function needRoom(s, fresh) {   // under a walkthrough step the list keeps the height it grew to, to the end of the step (shell.css, "NEEDS ATTENTION")
    var c = (s.instructor || {}).checklist, k = c ? c.procedure_id + c.step_index : (s.metadata || {}).start_script ? 'start' : '', h = el.need.style.minHeight; if (el.step !== k) { el.step = k; el.need.style.minHeight = h = ''; fresh = true; }
    if (k && fresh && !el.need.hidden && !(PH() && PH().active())) { var n = el.need.offsetHeight; if (n > 62 && n > (parseFloat(h) || 0)) el.need.style.minHeight = n + 'px'; }
  }
  /* a lit key says what is, not what to press: "Steam dump: close" read as an order beside a step that asked for AUTO (playthrough 2026-12-30, S-9) */
  var IS = { START: 'running', STOP: 'stopped', CLOSE: 'closed', ISOLATE: 'isolated' }; function state(x) { return IS[x] || x.toLowerCase(); }
  function attention(todo, s) {
    var said = ['instrCurrent', 'cklRun'].map(function (i) { var e = document.getElementById(i); return e && !e.hidden ? e.textContent : ''; }).join(' ').toLowerCase(), have = {}, max = 3;   // the report above comes first; the alarm list has them all
   
    todo = todo.filter(function (x) { var t = x.t.toLowerCase(); if (have[t] || said.indexOf(t) >= 0) return false; return have[t] = true; }).sort(function (a, b) { return b.p - a.p; });
    var key = todo.map(function (x) { return x.k + x.t + x.c; }).join('|'); if (el.key === key) return needRoom(s); el.key = key; el.need.textContent = ''; el.need.hidden = !todo.length; if (!todo.length) return needRoom(s);
    el.need.appendChild(mk('h3', '', 'Needs attention'));
    todo.slice(0, max).forEach(function (x) { var b = mk('button', 'cc-todo cc-c-' + x.c); b.type = 'button'; b.appendChild(mk('b', '', x.t)); b.appendChild(mk('span', '', TABS[x.k])); b.addEventListener('click', function () { show(x.k, x.m); }); ['mouseenter', 'focus'].forEach(function (v) { b.addEventListener(v, function () { near(x.k); }); }); ['mouseleave', 'blur'].forEach(function (v) { b.addEventListener(v, function () { near(null); }); }); el.need.appendChild(b); });
    if (todo.length > max) el.need.appendChild(mk('p', '', 'And ' + (todo.length - max) + ' more in the alarm list.'));
    needRoom(s, true);
  }
  /* The rod stop's note (pwr_board_wiring.js, rodStopNote). Above WITHDRAW it stood on SCRAM here: it stands on the plant, at the free place nearest the button, over no key, box, gauge or
   * reading (2026-12-26). Looked for when the note appears and when its words, the button or the open tab move, so it does not wander; where all is taken, over a reading. */
  var noteAt = '';
  function note(n, b, fresh) {
    if (!on || !el || !el.panel) return false;
    var R = function (e) { return e.getBoundingClientRect(); }, q = R(b), key = [n.textContent, q.left, q.top, innerWidth, innerHeight, open].join(); if (!fresh && key === noteAt) return true; noteAt = key;
    var w = R(document.querySelector('.pwr-board-wrap')), take = function (s) { return [].filter.call(document.querySelectorAll(s), function (e) { return e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden'; }).map(R).filter(function (r) { return r.right > w.left && r.left < w.right && r.bottom > w.top && r.top < w.bottom; }); };
    var keys = take((PH() && PH().active() ? '.cc-top, .cc-pin, .cc-slot, .cc-tabs' : '.cc-panel') + ', .bg-gauge, .bp-strip, .app .right-col > *, .app .bottom-row, .app button, .app input'), tags = take('.cc-tag, .cc-tank'), best = null;
    [keys.concat(tags), keys].forEach(function (no) {
      if (!best) [260, 180, 128].forEach(function (m, i) {
        n.style.left = n.style.top = '0px'; n.style.maxWidth = m + 'px'; var W = n.offsetWidth, H = n.offsetHeight, X = [q.left, w.right - W, w.left], Y = [q.top + (q.height - H) / 2, w.bottom - H, w.top];
        no.forEach(function (r) { X.push(r.right + 2, r.left - 2 - W); Y.push(r.bottom + 2, r.top - 2 - H); });   // the nearest free place touches something
        X = X.filter(function (x) { return x >= Math.max(2, w.left) && x + W <= Math.min(innerWidth - 2, w.right); }); Y = Y.filter(function (y) { return y >= Math.max(2, w.top) && y + H <= Math.min(innerHeight - 2, w.bottom); });
        Y.forEach(function (y) { X.forEach(function (x) {
          var d = Math.hypot(Math.max(q.left - x - W, x - q.right, 0), Math.max(q.top - y - H, y - q.bottom, 0)) + Math.abs(y + H / 2 - q.top - q.height / 2) / 50 + 12 * i;
          if ((!best || d < best.d) && !no.some(function (r) { return x < r.right + 1 && x + W > r.left - 1 && y < r.bottom + 1 && y + H > r.top - 1; })) best = { d: d, x: x, y: y, m: m };
        }); });
      });
    });
    if (!best) return false;
    n.style.maxWidth = best.m + 'px'; n.style.left = best.x + 'px'; n.style.top = best.y + 'px'; return true;
  }
  RD.BoardCards = { soft: soft, wide: wide_, again: function () { if (!on || !el) return; if (RD.PwrBoard.releaseHeld) RD.PwrBoard.releaseHeld(); keep0 = open; rebuild(); }, home: function (id) { return homeAt(SAME[id] || id); }, init: init, prepare: prepare, mounted: mounted, noTab: NOTAB, tick: tick, note: note, show: function (k) { show(k); }, state: function () { return { on: on, small: small, open: open, page: page, left: el && el.left, mark: mark, near: el && el.near, grow: el && el.grow }; } };
})();
