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
  /* &zone=: how a system's zone is drawn. a: panel and line; b: nothing, the plant itself says it: a
   * system lights and the rest steps back; c: a faint panel, the line on hover and when open. b is the default: with the rest dimmed, a line says it twice. */
  var ZONE = (/[?&]zone=([abc])\b/.exec(location.search || '') || [])[1] || 'b', LAY = null;   // where everything stands: ui/board_layout.js
  var TOP = -6, Y0 = 118, Y1 = 792, small = false, PANEL, BOUNDS, GW;
  /* A small window (1366x768) draws the same diagram at about 0.55: type that is 11 px there is 20 px here. The width such a window has to
   * spare goes to the panel, in two columns. Decided once, when the board is mounted: it never changes by itself. */
  function size() {
    small = window.innerHeight < 860 || window.innerWidth < 1440;
    LAY = RD.BoardLayout.build(null, small); var made = RD.BoardLayout.made[RD.BoardLayout.PICK]; TAGS = small ? made.tagsSmall : made.tags;
    var pw = small ? 690 : 300;
    PANEL = { x: 1466, y: small && LAY.strip ? 204 : Y0, w: pw, h: Y1 - (small && LAY.strip ? 204 : Y0) }; BOUNDS = { x: 518, y: TOP - 8, w: 1478 + pw - 518, h: Y1 - TOP + 16 }; GW = (BOUNDS.w - 24 + 5) / 6;
  }
  var GAUGES = ['imrzl4b7g9m', 'ims2immk7ks', 'ims2immxl2s', 'ims2immsvn6', 'ims2immon9z', 'ims2imn1nny'];

  /* One name per reading, wherever it stands: 'long|short', the short one in a small window. */
  var NAME = {
    imrr4fnxhlc: 'Hot leg', imrr4g29a7c: 'Cold leg', imsgteavgid: 'Coolant flow|Flow', imsgt6qmdgx: 'Spray', ims5gprvl7n: 'Heaters', ims5gq44zgr: 'Water', imsgt98wjjc: 'Steam temperature|Steam temp', bdSgPress: 'Steam pressure',
    ims3wm0d0bu: 'Steam flow|Steam', imrsgkz4lq0: 'Feed flow|Feed', imrmstovyli: 'Auxiliary feed|Aux. feed', imrmsu1bl4r: 'Pump pressure|Pump', bdTurbRpm: 'Speed', imrppej8ulo: 'Governor|Gov.', imsgupfprkp: 'Steam to the turbine|Steam to turbine', ims3xp168iy: 'Vacuum',
    imsgti1p0rm: 'Charging', imsgti0gnpf: 'Letdown', bdSealInjection: 'Seal water|Seals', ims3w1cb6jc: 'Injection|Inject', ims3w1lj7n6: 'Pressure|Press.', imrppyp0wfo: 'Pressure|Press.', imrpq0n2ujv: 'Water left|Left', bdCtmtPress: 'Pressure',
    imro6qutiht: 'Source range|Source', imro6rctcgm: 'Interm. range|Interm.', imro6qsncb9: 'Startup rate|Startup', ims2jf7fv7m: 'Relief valve|Relief', bdSafetyStatus: 'Safety valves|Safety', imrsgch20pv: 'Relief pipe|Pipe', bdPrtPress: 'Relief tank|Tank',
    imsgunuyvon: 'Steam dump|Dump', bdAdvPct: 'To air', imrqrouhrdr: 'Polisher', '=imrpp99kx2y': 'Valve', '=imrppb3kuav': 'Block valve', '=imrpp2g2m8k': 'Valve', '=imrppxt2aqd': 'Valve', '=temp': 'Temperature', '=fans': 'Cooling fans', '=cspray': 'Water spray',
    imro6qpci2d: 'Core temperature rise|Core temp rise', bdTrefDev: 'Coolant against program|Against program', bdDtMargin: 'Margin to trip', imrppq5r7kw: 'Works from', ims3xw3vue6: 'State', ims3w61jjbi: 'State', imrppztrng1: 'State', bdLetdownStatus: 'State', bdRhrCooldownRate: 'Cooldown rate',
    ims2jva1ff5: 'In the coolant|Coolant', imrppeh5hkb: 'Output', imrzl4b7g9m: 'Reactor power', ims2immk7ks: 'Average coolant temperature|Average coolant', ims2immxl2s: 'Subcooling margin', ims2immsvn6: 'Primary pressure', ims2immon9z: 'Pressurizer level', ims2imn1nny: 'Steam generator level|Steam gen. level'
  };
  function word(x) { var a = x.split('|'); return small && a[1] ? a[1] : a[0]; }
  function nm(id) { return word(NAME[id] || ''); }

  /* A reading's place, worked out by tools/board_card_outlines.js: [x, y, group, always, line, how]. x, y = its top left ('r' in how: top right). line =
   * points, the last one on the part. how: k the short name, 1 one line, r right-aligned, n no name (it stands inside its part), v a valve or dump
   * that also shows whenever it is open, s a valve that also shows whenever it is not open.
   * The zone behind each system is RD.BoardLayout zones(): straight sides, no two overlap, so a click is never ambiguous. */
  var TAGS;
  /* the parts a press on the plant finds for each machine of the panel */
  var HIT = { 'Coolant pump': ['imrobpq4a70'], Pressurizer: ['pressurizer'], 'Relief valves': ['porv', 'imrsi2svtgn', 'bdSafetyValve', 'imrppb3kuav'], 'Main feed': ['imrobph7xrq', 'imrqvzbd9hd', 'imrqrnclhn'], 'Auxiliary feed': ['ims2k81zwi8', 'imrpp2g2m8k'], 'Main steam valve': ['imrpp99kx2y'], 'Steam dump': ['imrprmm4u5q'], 'Steam to air': ['imsgu6qi776'],
    Turbine: ['turbineGenerator', 'imrr45syy4v'], Condenser: ['condenser', 'coolingTower'], Charging: ['imrqp87ueqb', 'imrmsjta95r'], 'Safety injection': ['imrobnzlha1', 'ims3vqox0fc'], Accumulator: ['imrppx5n1ay', 'imrppxt2aqd'] };

  /* THE CONTAINMENT BUILDING, behind everything: one unbroken wall, dome and floor. Inside: reactor, coolant pump, pressurizer with its relief valves
   * and relief tank, steam generator, accumulator with its valve. Outside: charging and injection pumps and their tanks, auxiliary feed, main steam
   * valve, steam to air, turbine side. Its wall is LAY.wall. */

  /* THE STEAM GENERATOR belongs to two systems (owner, 2026-12-25: "For the primary loop it highlights the u tubes and the secondary loop highlights the
   * rest"). Primary: the tubes and the divided bowl under them, the same water as the two legs. Secondary: the shell round them. Edges only, over
   * the drawing: the water keeps its colour and its level. */
  var STEAM_GEN = {
    primary: 'M1003 501V463A43 43 0 0 1 1089 463V501H1099V513A53 49 0 0 1 994 513V501Z',
    secondary: 'M986 302A60 50 0 0 1 1105 302V426L1099 445V497H1092V463A46 46 0 0 0 1000 463V497H993V445L986 426Z'
  };
  /* The containment's own systems, as faint line work: only what this plant models. Neither has a control. Spray pipe with its nozzles under the
   * dome, four fan coolers, and the water a break leaves on the floor (the engine has no level for it, so: no scale, no figure). */

  /* a row: [label, ids, how]. A reading's label is its NAME; '~id' = a second copy of a reading that lives elsewhere, put where a player watches it
   * while using the keys (owner, 2026-12-25: "We can always have a second readout on the control panel for relevant indications."). keys fill the row
   * under a label; 'box' = a number box right of its label; 'head' = a machine's name with its main reading; 'duo' = readings side by side. */
  var CARDS = {   // always open; where they stand: ui/board_layout.js cards
    rods: [['Control rods', ['imrpk4pjcpd'], 'head'], ['', ['imrqr8ecji6'], 'scram'], ['', ['imrpk6qzjq8', 'imrpk79mwng'], 'big'], ['Speed', ['imrpk8169ds', 'imrpk8grvcz', 'imrpk8kjsjs'], 'keys']],
    boron: [['Boron', ['ims3wy5oym4'], 'head'], ['', ['ims2jva1ff5']], ['', ['imrqp6avzkw', 'imrpq29jo7t'], 'pair']],
    load: [['Turbine load', ['imrppeh5hkb'], 'head'], ['Load', ['imro8rmka2y'], 'box']]
  };
  /* A group: title, its machines. A machine: name, [state keys], rows of its part of the panel.
   * The groups are the owner's (2026-12-25: "combine cards ... something like primary, secondary and tertiary ... one more if needed maybe for
   * primary inventory control"). "Reactor startup" is a fifth, a card by the rod control: its controls have no machine of their own. */
  var PARTS = {
    reactor: { title: 'Reactor startup', card: 1, inside: 'Shutdown rods, neutrons, trips', parts: [
      ['Shutdown rods', [], [['Shutdown rods', ['imrpnzfsfcx'], 'head'], ['', ['imrpnyaxsb3', 'imrpnyf37ju']], ['Rod drive power', ['bdRodMg'], 'side']]],
      ['Neutrons', [], [['Neutrons', [], 'head'], ['', ['imro6qsncb9']], ['', ['imro6qutiht']], ['', ['imro6rctcgm']], ['', ['~imrzl4b7g9m']], ['', ['bdOneOverM']]]],
      ['Core', [], [['Core', [], 'head'], ['', ['imro6qpci2d']], ['', ['~ims2immk7ks']], ['', ['bdTrefDev']]]],
      ['Trips', [], [['Trips', [], 'head'], ['', ['bdDtMargin']], ['', ['imrsk4xz2dm']]]]] },
    primary: { title: 'Primary', parts: [
      ['Coolant pump', ['imrsjy1m9g', 'imrsjy59pnu'], [['Reactor coolant pump', [], 'head'], ['', ['imrsjy1m9g', 'imrsjy59pnu']], ['', ['imsgteavgid', 'bdSealInjection'], 'duo'], ['', ['imrr4fnxhlc', 'imrr4g29a7c'], 'duo']]],
      ['Pressurizer', [], [['Pressurizer', [], 'head'], ['', ['~ims2immsvn6']], ['Pressure setting', ['imrsg8b7b9o'], 'box'], ['', ['~ims2immon9z']], ['', ['ims5gq44zgr']]]],
      ['Heaters', ['imro969lnex', 'imro96ei9hd', 'imro96h8lip'], [['Heaters', ['ims5gprvl7n'], 'head'], ['', ['imro969lnex', 'imro96ei9hd', 'imro96h8lip']], ['Power by hand', ['imro96mj15p'], 'box']]],
      ['Spray', ['imro8zestdm', 'imro900yzeq', 'imro901sddd'], [['Spray', ['imsgt6qmdgx'], 'head'], ['', ['imro8zestdm', 'imro900yzeq', 'imro901sddd']], ['Spray by hand', ['imro929i738'], 'box']]],
      ['Relief valves', [], [['Relief valves', [], 'head'], ['', ['ims2jf7fv7m', 'bdVlvPorv'], 'side'], ['', ['=imrppb3kuav', 'bdVlvBlock'], 'side'], ['', ['bdSafetyStatus', 'bdPrtPress'], 'duo'], ['', ['imrsgch20pv']]]]] },
    secondary: { title: 'Secondary', parts: [
      ['Main feed', ['imrsgjmrjfg', 'imrsgjuh7l0', 'imrsgjwq1q0'], [['Main feed', ['ims89lnqmip'], 'head'], ['', ['imrsgjmrjfg', 'imrsgjuh7l0', 'imrsgjwq1q0']], ['', ['bdMfwRestore', 'imro8xhy2me'], 'pair'], ['', ['imrsgkz4lq0', 'ims3wm0d0bu'], 'duo'], ['', ['~ims2imn1nny']], ['', ['imrqrouhrdr']]]],
      ['Auxiliary feed', ['imrmssr9ihq', 'imrmssoa137'], [['Auxiliary feed', ['imrmstovyli'], 'head'], ['', ['imrmssr9ihq', 'imrmssoa137']], ['', ['ims3xw3vue6', 'imrmsu1bl4r'], 'duo'], ['', ['=imrpp2g2m8k', 'bdVlvAfw'], 'side']]],
      ['Main steam valve', [], [['Main steam valve', ['=imrpp99kx2y', 'bdVlvMsiv'], 'head']]],
      ['Steam dump', ['imrppqg6mcc', 'imrppquqg16', 'imrppqxggbj'], [['Steam dump', ['imsgunuyvon'], 'head'], ['', ['imrppqg6mcc', 'imrppquqg16', 'imrppqxggbj']], ['Setting', ['ims31tq7mgc'], 'box'], ['', ['bdSgPress']], ['', ['imrppq5r7kw']]]],
      ['Steam to air', ['bdAdvAuto', 'bdAdvMan', 'bdAdvClose'], [['Steam to air', ['bdAdvPct'], 'head'], ['', ['bdAdvAuto', 'bdAdvMan', 'bdAdvClose']], ['Setting', ['bdAdvSp'], 'box']]]] },
    turbine: { title: 'Turbine and condenser|Turbine, condenser', parts: [
      ['Turbine', ['imro8ktzs3u', 'imro8lddxi', 'imro8len0oi'], [['Turbine', ['bdTurbRpm'], 'head'], ['', ['imro8ktzs3u', 'imro8lddxi', 'imro8len0oi']], ['Load rate', ['bdLoadRate'], 'box'], ['', ['imrppej8ulo']], ['', ['imsgupfprkp']], ['', ['~imrppeh5hkb']]]],
      ['Condenser', [], [['Condenser', [], 'head'], ['', ['ims3xp168iy']], ['Cooling water', ['ims3v42jghn'], 'box']]]] },
    inventory: { title: 'Primary inventory|Inventory', parts: [
      ['Charging', ['imrmtg3r8ez', 'imrprbi6ui1', 'imrqn630s3b'], [['Charging', ['imsgti1p0rm'], 'head'], ['', ['imrmtg3r8ez', 'imrprbi6ui1', 'imrqn630s3b']], ['', ['~ims2immon9z']], ['Flow by hand', ['imrpq48hn3t'], 'box']]],
      ['Letdown', ['imrmtimyxef', 'imrmtin8wm3'], [['Letdown', ['imsgti0gnpf'], 'head'], ['', ['imrmtimyxef', 'imrmtin8wm3']], ['', ['bdLetdownStatus']]]],
      ['Safety injection', ['imrle1mc0lk', 'imrldymb837', 'imrldz0wqds'], [['Safety injection', ['ims3w61jjbi'], 'head'], ['', ['imrle1mc0lk', 'imrldymb837', 'imrldz0wqds']], ['', ['ims3w1cb6jc', 'ims3w1lj7n6'], 'duo'], ['', ['~ims2immsvn6']]]],
      ['Accumulator', [], [['Accumulator', ['imrppyp0wfo'], 'head'], ['', ['imrppztrng1', 'imrpq0n2ujv'], 'duo'], ['', ['=imrppxt2aqd', 'bdVlvAccum'], 'side']]],
      ['Cooldown system', ['ims3wg27iif', 'ims3xfeye1q'], [['Cooldown system (RHR)', [], 'head'], ['', ['ims3wg27iif', 'ims3xfeye1q']], ['Through the cooler', ['ims3xu86zm5'], 'box'], ['', ['bdRhrCooldownRate']], ['', ['~ims2immk7ks']]]]] },
    containment: { title: 'Containment', note: 'bdCtmtPress', parts: [
      ['Air', [], [['Air inside the building', [], 'head'], ['', ['bdCtmtPress']], ['', ['=temp']]]],
      ['Cooling', [], [['Works by itself', [], 'head'], ['', ['=fans']], ['', ['=cspray']], ['The spray starts by itself at 30 psig (207 kPa).', [], 'text']]]] }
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

  /* the leaks stand at this arrangement's holes; the phone and today's board keep their own */
  var LEAK0 = null;
  function leaks() {
    var F = RD.FailArt, N = RD.BoardLayout.LEAKS; if (!F) return; function of(k) { return k === F.stream.key ? F.stream : F.places[k]; }
    if (!LEAK0) { LEAK0 = {}; Object.keys(N).forEach(function (k) { LEAK0[k] = of(k).at; }); } Object.keys(N).forEach(function (k) { of(k).at = (on ? N : LEAK0)[k]; });
  }
  function prepare(c, main) {
    on = which && main && !(RD.PhoneView && RD.PhoneView.active()); open = null; mark = null; el = null; deps = {};
    document.documentElement.classList.toggle('cc-on', on); if (which) leaks();
    if (on) { size(); ctx = c; c.bounds = BOUNDS; c.doc = arranged(); }
  }

  /* today's board with its parts and pipes at this arrangement's places; every control tile stays in it, to be moved into the cards */
  function arranged() {
    var D = window.RD_PWR_BOARD_DOC, d = drv(), have = {}, put = {}, cp = function (o) { return JSON.parse(JSON.stringify(o)); }; if (d.docPatches) d.docPatches(D);
    D.items.forEach(function (i) { have[i.id] = 1; }); (d.extraItems() || []).forEach(function (i) { if (!have[i.id]) D.items.push(i); });
    LAY.items.forEach(function (q) { put[q[0]] = q[1]; });
    var gone = {}, items = D.items.filter(function (i) { if (i.kind === 'component' && !put[i.id] && !/Indicator/.test(i.comp)) gone[i.id] = 1; return !gone[i.id]; }).map(function (i) { return Object.assign(cp(i), put[i.id]); });
    return { grid: D.grid, items: items, pipes: LAY.pipes.map(function (q) { var o = cp(D.pipes.filter(function (z) { return z.id === q[0]; })[0]); o.from = q[1]; o.to = q[2]; o.phase = q[3]; o.size = q[4]; o.waypoints = q[5]; o.flowDir = q[6]; return o; }) };
  }

  /* ---- one source for every copy of a reading: what the board's own tile shows ---- */
  function valve(id, s) { var o = drv().compProps({ id: id }, s), f = o && o.openFrac; return f == null ? '' : f >= 0.98 ? 'Open' : f <= 0.02 ? 'Shut' : Math.round(f * 100) + ' %'; }
  function src(id, s) {
    var F = s.instruments || {}, T = s.true_state || {};
    if (id === '=temp') return { n: F.containment_temp == null ? '\u2014' : (F.containment_temp * 9 / 5 + 32).toFixed(0), u: '\u00b0F', c: '' };
    if (id === '=fans') return { n: F.ctmt_fan_active ? 'Emergency cooling' : fansOn(s) ? 'Running' : 'Stopped', u: '', c: '' };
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
    var stage = document.querySelector('.pwr-board-stage'), doc = ctx.doc, keep = {};
    stage.classList.add('cc', 'cc-zone-' + ZONE); stage.classList.toggle('cc-small', small);
    by = {}; homeOf = {}; doc.items.forEach(function (i) { by[i.id] = i; if (i.kind === 'component') keep[i.id] = 1; });
    el = { stage: stage, parts: {}, bodies: {}, copies: [], tags: {}, tiles: {}, hue: {}, near: null };
    stage.classList.toggle('cc-strip', LAY.strip); Object.keys(LAY.flip).forEach(function (i) { tile(i).classList.add('cc-flip'); });
    [['ims3vqox0fc', small ? 'ECCS' : 'ECCS tank'], ['imrmsjta95r', 'Volume control']].forEach(function (a) { var b = LAY.at[a[0]], f = LAY.flip[a[0]], w = a[0] === 'ims3vqox0fc' ? 73 : b.w - 34, x = a[0] === 'ims3vqox0fc' ? b.x + (f ? b.w - 73 : 0) : b.x + 17; at(stage.appendChild(mk('div', 'cc-tank', a[1])), x, b.y + (b.h - (small && a[0] !== 'ims3vqox0fc' ? 40 : 17)) / 2 + (a[0] === 'ims3vqox0fc' ? 3 : -4), w); });
    GAUGES.forEach(function (g, i) {
      [].forEach.call(tile(g).querySelectorAll('div, span'), function (e) { var min = small ? 20 : 13.2 / ((GW - 5) / 220), f = parseFloat(e.style.fontSize); if (f && f < min) e.style.fontSize = min.toFixed(1) + 'px'; if (!e.children.length) { if (e.textContent === 'AVG COOLANT TEMPERATURE') e.textContent = 'AVG COOLANT TEMP'; if (small && e.textContent === 'STEAM GENERATOR LEVEL') e.textContent = 'STEAM GEN. LEVEL'; } });
      var t = tile(g), k = (GW - 5) / 220; t.style.left = (530 + i * GW) + 'px';
      if (small) { t.style.width = (GW - 5) + 'px'; t.style.height = '112px'; t.style.top = TOP + 'px'; return; }
      t.style.transformOrigin = '0 0'; t.style.transform = 'scale(' + k.toFixed(4) + ')'; t.style.top = (TOP + 114 * (1 - k)) + 'px';
    });
    Object.keys(CARDS).forEach(function (k) { var c = LAY.cards[k], e = at(mk('div', 'cc-card cc-fixed cc-k-' + k), c[0], c[1], c[2], c[3]); rows(CARDS[k], e, k); stage.appendChild(e); });
    backs();
    /* the name on a backing is the control a keyboard reaches; the whole backing opens the same panel */
    Object.keys(PARTS).forEach(function (k) {
      var p = PARTS[k], c = p.card && LAY.cards[k], body = mk('div', 'cc-body'); el.bodies[k] = body;
      p.parts.forEach(function (m) { var sec = mk('section', 'cc-sec'); sec.setAttribute('data-sec', m[0]); rows(m[2], sec, k); body.appendChild(sec); });
      var b = mk('button', 'cc-part cc-g-' + k + (c ? ' cc-card' : '')); if (c) at(b, c[0], c[1], c[2], c[3]); else { var w = LAY.names[k]; at(b, w[0], w[1]); if (w[2] === 'r') { b.style.left = 'auto'; b.style.right = (2400 - w[0]) + 'px'; } }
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
      if (!TAGS[id]) return; var t = TAGS[id], how = t[5] || '', e = mk('div', 'cc-tag' + (how.indexOf('1') >= 0 ? ' cc-line1' : '') + (how.indexOf('r') >= 0 ? ' cc-r' : ''));
      if (how.indexOf('r') >= 0) { e.style.right = (2400 - t[0]) + 'px'; e.style.top = t[1] + 'px'; } else at(e, t[0], t[1]);
      if (how.indexOf('n') < 0) e.appendChild(mk('span', 'cc-lab', how.indexOf('k') >= 0 ? NAME[id].split('|')[1] : nm(id))); else e.setAttribute('aria-label', nm(id));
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
    /* today's board writes this box's unit in its caption, which the panel does not show: a pressure, or by hand the valve's opening */
    el.advU = mk('span', 'bd-num-unit'); var fr = tile('bdAdvSp').querySelector('.bd-num-frame'); fr.insertBefore(el.advU, fr.querySelector('.bd-num-steps'));
    leads(); show(null);
  }
  /* ---- the backings ---- */
  function backs() {
    var WALL = LAY.wall.join(' '), W = LAY.o.wall, mid = (W[0] + W[1]) / 2, ry = W[2] + 34, DROPS = [], i, FANS = LAY.o.fans; for (i = -5; i < 6; i++) DROPS.push(mid + i * 19);
    var g = sv('svg', { 'class': 'cc-backs', width: 2400, height: 1600, 'aria-hidden': 'true' });
    el.sys = { containment: sv('path', { d: WALL, 'class': 'cc-sys cc-bldg cc-g-containment', 'data-sys': 'containment' }, g) };
    Object.keys(LAY.zones).forEach(function (k) {
      var o = el.sys[k] = sv('g', { 'class': 'cc-sys cc-g-' + k, 'data-sys': k }, g);
      sv('path', { d: RD.BoardLayout.room(LAY.zones[k], 10), 'class': 'cc-edge' }, o);
    });
    /* over the backings and under every machine: the wall, and what works inside it */
    var c = el.ctmt = sv('g', { 'class': 'cc-ctmt' }, g); sv('clipPath', { id: 'ccBldg' }, c).appendChild(sv('path', { d: WALL }));
    el.sump = sv('rect', { x: 505, y: LAY.floor, width: 965, height: 0, 'class': 'cc-sump', 'clip-path': 'url(#ccBldg)' }, c);
    sv('path', { d: 'M' + (mid - 100) + ' ' + ry + 'H' + (mid + 100) + DROPS.map(function (x) { return 'M' + (x - 4) + ' ' + (ry + 5) + 'L' + x + ' ' + ry + 'L' + (x + 4) + ' ' + (ry + 5); }).join(''), 'class': 'cc-ring' }, c);
    el.drops = sv('path', { 'clip-path': 'url(#ccBldg)', d: DROPS.map(function (x, i) { return 'M' + x + ' ' + (ry + 10 + i % 3 * 7) + 'V' + (LAY.floor - 6); }).join(''), 'class': 'cc-drops' }, c);
    el.fans = FANS.map(function (f) { var o = sv('g', { transform: 'translate(' + f + ')' }, c); sv('circle', { r: 9 }, o); return sv('path', { d: 'M0 0C-4 -3 -3 -8 0 -8C2 -6 2 -3 0 0C4 0 8 1 7 4C4 5 1 3 0 0C0 4 -3 8 -6 6C-6 3 -3 1 0 0' }, o); });
    ['cc-wash', 'cc-wall', 'cc-core'].forEach(function (n) { sv('path', { d: WALL, 'class': n }, c); });
    el.stage.insertBefore(g, el.stage.firstChild);
    var h = sv('svg', { 'class': 'cc-sg', width: 2400, height: 1600, 'aria-hidden': 'true' }, el.stage); el.sg = {}; el.shade = {}; var SG = 'translate(' + (LAY.at.steamGenerator.x - 960) + ' ' + (LAY.at.steamGenerator.y - 245) + ')'; Object.keys(STEAM_GEN).forEach(function (k) { el.sg[k] = sv('path', { d: STEAM_GEN[k], transform: SG, 'class': 'cc-half cc-g-' + k }, h); el.shade[k] = sv('path', { d: STEAM_GEN[k], transform: SG, 'class': 'cc-shade' }, h); });
  }
  /* ---- WITH A SYSTEM OPEN THE REST STEPS BACK (owner, 2026-12-25: "Dim the sections that are not being controlled when a control card is open.") ----
   * Opacity on whole machines, pipes and names, set only when it changes; the drawing dims more than the text. Dimmed means ONE thing: this panel
   * does not control it ("Don't use dimming for issue highlight that should be done using the boards colors yellow and red"). So a machine in trouble dims like the rest;
   * a figure or a name that is yellow or red, or that a walkthrough points at, keeps its full colour. Hovering a zone brings it up. */
  var TEES = { ims2kt7fu64: 'primary', ims2k3q7ehq: 'primary', ims2k1rhzh3: 'primary', bdSprayTee: 'primary', ims3yt5oyp8: 'primary', ims3x2n4o2p: 'primary', imsgu024ehh: 'secondary', imsgu622dld: 'secondary', ims31q71cmu: 'secondary', ims3x01kvp4: 'inventory' };
  function inHouse(id, a) { return a && a[1] + a[3] / 2 < LAY.o.wall[1]; }
  function level(k, id, inside) {   // 0 full, 1 a little back, 2 back
    var n = el.near; if (!open) return ZONE === 'b' && n && n !== k && n !== 'containment' && n !== 'reactor' ? 1 : 0;
    if (k === open || k === n || (open === 'reactor' && id === 'reactorVessel')) return 0; return open === 'containment' && inside ? 1 : 2;
  }
  function set(e, v) { if (e && e.__ccDim !== v) { e.__ccDim = v; e.classList.toggle('cc-dim', v === 2); e.classList.toggle('cc-dim1', v === 1); } }
  function dim() {
    if (!el || !el.sg) return; var G = el.guide || {}, H = el.hot || {};
    LAY.items.forEach(function (q) {
      var id = q[0], a = LAY.parts[id], k = a ? a[0] : TEES[id] || 'primary', e = el.tiles[id] || (el.tiles[id] = tile(id)), box = a || [0, q[1].left, 0, q[1].width], v = level(k, id, inHouse(id, box));
      if (id === 'steamGenerator') {   // two systems in one machine: the half that is not in hand steps back
        var p = level('primary', id, true), s = level('secondary', id, true); v = p && s ? Math.min(p, s) : 0; el.shade.primary.style.opacity = p > v ? '' : 0; el.shade.secondary.style.opacity = s > v ? '' : 0;
      } set(e, v);
    });
    [].forEach.call(el.stage.querySelectorAll('[data-pipe]'), function (g) { var id = g.getAttribute('data-pipe'), w = LAY.ways.filter(function (x) { return x[0] === id; })[0]; set(g, level(LAY.whose[id], id, w && (w[1][0] + w[w.length - 1][0]) / 2 < LAY.o.wall[1])); });
    [].forEach.call(el.stage.querySelectorAll('.cc-tank'), function (t) { set(t, level('inventory')); });
    Object.keys(el.tags).forEach(function (i) { var t = el.tags[i], v = (t.v && t.v.odd) || G[i] || H[i] ? 0 : level(t.g, RD.BoardLayout.READS[i][3], t.g === 'primary'); set(t.e, v); set(t.l, v); });
    Object.keys(el.parts).forEach(function (k) { var b = el.parts[k].b; set(b, k === 'reactor' || /cc-is-|cc-want/.test(b.className) ? 0 : level(k, k)); });
    set(el.ctmt, level('containment'));
  }
  function fansOn(s) { return (s.true_state || {}).ac_available !== false; }   // as the engine drives them (#894): all four in normal operation, off when the power is lost
  /* moved once per paint, as the plant's pumps are: nothing here has a timer */
  function building(s) {
    var T = s.true_state || {}, F = s.instruments || {}, on = !!T.ctmt_spray_active, safe = !!T.ctmt_fan_safety, run = fansOn(s), h = Math.round(Math.max(0, Math.min(100, T.containment_sump_pct || 0)) * 0.7);
    el.ctmt.classList.toggle('cc-spraying', on); el.ctmt.classList.toggle('cc-safety', safe && run); if (el.sumpH !== h) { el.sumpH = h; el.sump.setAttribute('y', LAY.floor - h); el.sump.setAttribute('height', h); }
    if (el.still == null) el.still = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); if (el.still || (s.metadata && s.metadata.running === false)) return;
    el.turn = ((el.turn || 0) + 1) % 360; if (run) el.fans.forEach(function (f) { f.setAttribute('transform', 'rotate(' + el.turn * 24 % 360 + ')'); }); if (on) el.drops.setAttribute('stroke-dashoffset', -el.turn * 5 % 18);
  }
  function parts(k) { return [el.parts[k].b, el.sys[k], el.sg[k]].filter(Boolean); }
  function sysAt(e) {
    if (e.target.closest('button, input, .cc-card, .cc-panel, .bd-pop')) return null;
    var t = e.target.closest('.cc-tag'); if (t) return el.tags[t.getAttribute('data-tag')].g;
    var R = el.stage.getBoundingClientRect(), z = R.width / 2400, x = (e.clientX - R.left) / z, y = (e.clientY - R.top) / z; var q0 = LAY.at.steamGenerator; x -= q0.x; y -= q0.y; if (x > 24 && x < 148 && y > 17 && y < 321) return y > 255 || (x > 38 && x < 134 && y > 174) ? 'primary' : 'secondary';
    var L = document.elementsFromPoint(e.clientX, e.clientY); for (var i = 0; i < L.length; i++) { var q = L[i].closest && L[i].closest('.cc-sys'); if (q) return q.getAttribute('data-sys'); } return null;
  }
  function machine(k, e) { var r = el.stage.getBoundingClientRect(), z = r.width / 2400, x = (e.clientX - r.left) / z, y = (e.clientY - r.top) / z, m = null; [14, 34].forEach(function (g) { PARTS[k].parts.forEach(function (p) { (HIT[p[0]] || []).forEach(function (i) { var a = LAY.parts[i]; if (!m && x >= a[1] - g && x <= a[1] + a[3] + g && y >= a[2] - g && y <= a[2] + a[4] + g) m = p[0]; }); }); }); return m; }
  function near(k) { if (el.near === k) return; el.near = k; Object.keys(el.parts).forEach(function (i) { parts(i).forEach(function (x) { x.classList.toggle('cc-near', i === k); }); }); el.stage.classList.toggle('cc-point', !!k); dim(); }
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
      var pts = L, e = pts[pts.length - 1];
      var o = sv('g', { 'data-line': id }, g); sv('polyline', { points: pts.map(function (a) { return a.join(','); }).join(' ') }, o); sv('circle', { cx: e[0], cy: e[1], r: small ? 3.4 : 2.6 }, o); el.tags[id].l = o;
    });
    el.stage.appendChild(g);
  }
  function show(k, m) {
    if (RD.PwrBoard && RD.PwrBoard.releaseHeld) RD.PwrBoard.releaseHeld();
    if (open) { el.store.appendChild(el.bodies[open]); el.parts[open].b.setAttribute('aria-expanded', 'false'); }
    open = k; mark = m || null; el.stage.classList.toggle('cc-inv', k === 'inventory'); el.idle.remove(); el.panel.className = 'cc-panel' + (k ? ' on cc-g-' + k : ''); el.x.hidden = !k; link(null);
    [].forEach.call(el.stage.querySelectorAll('.cc-sec'), function (x) { x.classList.toggle('cc-mark', !!mark && (x.getAttribute('data-sec') === mark || (WITH[mark] || []).indexOf(x.getAttribute('data-sec')) >= 0)); });
    Object.keys(el.parts).forEach(function (i) { parts(i).forEach(function (x) { x.classList.toggle('cc-open', i === k); x.classList.toggle('cc-other', !!k && i !== k); }); });
    put(el.ptitle, k ? word(PARTS[k].title) : 'Controls');
    if (k) { el.slot.appendChild(el.bodies[k]); el.parts[k].b.setAttribute('aria-expanded', 'true'); } else el.slot.appendChild(el.idle);
    var s = RD.PwrBoard && RD.PwrBoard.lastSnapshot && RD.PwrBoard.lastSnapshot(); if (s) tick(s); guide(); dim();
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
    Object.keys(el.tags).forEach(function (i) { el.tags[i].e.classList.toggle('cc-guide', !!lit[i]); }); el.guide = lit; tags(); dim();
  }
  function tags() {
    var G = el.guide || {};
    Object.keys(el.tags).forEach(function (i) { var t = el.tags[i], v = t.v || {}, yes = !!(t.always || t.g === open || v.odd || G[i] || (t.how.indexOf('v') >= 0 && parseFloat(v.n) > 0) || (t.how.indexOf('s') >= 0 && v.shut)); if (t.e.hidden === yes) t.e.hidden = !yes; if (t.l) t.l.style.display = yes ? '' : 'none'; });
  }
  function alarms(s) {
    var P = ctx.protection && ctx.protection(), rowsOf = {}, out = {}, hot = {}; ((P && P.alarms) || []).forEach(function (a) { rowsOf[a.id] = a; });
    (s.alarms || []).forEach(function (a) {
      var p = a.state !== 'clear' && PRIO[a.priority], w = rowsOf[a.id]; if (!p || (w && w.instrument === 'tavg_rate')) return;   // a rate alarm names no one part
      var hs = PLACE[a.id] ? [PLACE[a.id]] : [];
      if (!hs.length && w) { var k = w.instrument, ids = deps[k] || drv().readoutDeps(k, s); if (ids.length) deps[k] = ids; ids.forEach(function (i) { i = SAME[i] || i; hot[i] = 1; var h = GHOME[i] || homeOf[i]; if (PARTS[h] && hs.indexOf(h) < 0) hs.push(h); }); hs = hs.slice(0, 1); }
      hs.forEach(function (h) { (out[h] = out[h] || []).push({ p: p, t: a.tile_label }); });
    });
    Object.keys(out).forEach(function (h) { out[h].sort(function (a, b) { return b.p - a.p; }); });
    el.hot = hot; return out;
  }
  function tick(s) {
    if (!on || !el || !s) return;
    building(s); put(el.advU, (s.control_state || {}).adv_mode === 'manual' ? '%' : 'psi'); var seen = {};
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
      if (e.copy) { var q = src(e.copy, s); put(e.nt, q.n + ' ' + q.u); } else put(e.nt, tone === 'r' ? 'Urgent' : tone === 'y' ? 'Check' : e.inside || main);
      ['y', 'r'].forEach(function (c) { e.b.classList.toggle('cc-is-' + c, tone === c); });
    });
    dim(); if (!open) idle(todo);
  }
  /* nothing open: what needs attention, each line opening its system */
  function idle(todo) {
    todo.sort(function (a, b) { return b.p - a.p; }); var key = todo.map(function (x) { return x.k + x.t + x.c; }).join('|'); if (el.idle.firstChild && el.key === key) return; el.key = key; el.idle.textContent = '';
    put(el.ptitle, todo.length ? 'Needs attention' : 'Controls');
    if (!todo.length) { el.idle.appendChild(mk('p', '', 'Click a part of the plant. Its controls open here.')); return; }
    todo.slice(0, 6).forEach(function (x) { var b = mk('button', 'cc-todo cc-c-' + x.c + ' cc-g-' + x.k), t = b.appendChild(mk('span', 'cc-txt')); b.type = 'button'; t.appendChild(mk('b', '', x.t)); t.appendChild(mk('span', 'cc-lab', word(PARTS[x.k].title))); b.appendChild(mk('span', 'cc-chev')); b.addEventListener('click', function () { show(x.k, x.m); }); b.addEventListener('mouseenter', function () { near(x.k); }); el.idle.appendChild(b); });
    if (todo.length > 6) el.idle.appendChild(mk('p', '', 'And ' + (todo.length - 6) + ' more in the alarm list.'));
  }
  RD.BoardCards = { prepare: prepare, mounted: mounted, tick: tick, show: function (k) { show(k); }, state: function () { return { zone: ZONE, on: on, small: small, open: open, left: el && el.left, mark: mark, near: el && el.near }; } };
})();
