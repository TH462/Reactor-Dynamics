/* RD.BoardLayout: where everything stands on the card board (ui/board_cards.js), in one place: parts, pipes, the building, the names, the cards.
 * Owner, 2026-12-25: "You could try adjusting the diagrams themselves like mirroring the PORV and relief valve to the left side and moving the SG
 * closer to it ... Try a bunch until you find the optimal arrangement that works with the controls and indications."
 * &arr=a|b|c picks one of three; without it the board draws PICK. The outlines and the places of the readings are worked out from this
 * file by tools/board_card_outlines.js, which writes them to ui/board_layout_made.js: run it after any change here.
 * The parts are today's board's own items; a mirrored one is turned by board_cards.css (.cc-flip), its letters are turned back. */
(function () {
  'use strict';
  var RD = globalThis.RD = globalThis.RD || {}, PICK = 'a';
  var RCP = 'imrobpq4a70', FEED = 'imrobph7xrq', COND = 'imrqvzbd9hd', SI = 'imrobnzlha1', CHG = 'imrqp87ueqb', MSIV = 'imrpp99kx2y', GOV = 'imrr45syy4v', DUMP = 'imrprmm4u5q', ADV = 'imsgu6qi776', POL = 'imrqrnclhn',
    BLOCK = 'imrppb3kuav', ACCV = 'imrppxt2aqd', AFWV = 'imrpp2g2m8k', RWST = 'ims3vqox0fc', VCT = 'imrmsjta95r', ACC = 'imrppx5n1ay', AFW = 'ims2k81zwi8', TANK = 'imrsi2svtgn', SAFE = 'bdSafetyValve',
    T_SURGE = 'ims2kt7fu64', T_LET = 'ims2k3q7ehq', T_CHG = 'ims2k1rhzh3', T_SPRAY = 'bdSprayTee', T_SI = 'ims3yt5oyp8', T_ACC = 'ims3x2n4o2p', T_DUMP = 'imsgu024ehh', T_ADV = 'imsgu622dld', T_AFW = 'ims31q71cmu', T_MIX = 'ims3x01kvp4';
  var X0 = 522, X1 = 1431, Y1 = 792;
  /* What each drawing really covers inside its box, as fractions of the size in ART (x, y, w, h), and the tab of the panel that controls it. */
  var LYING = ['secondary', 56, 56, 3, -14, 50, 65];   // the dump valve in a level pipe, its drum on top
  var VENT = ['secondary', 44, 48, 0, 1, 44, 46];   // the relief to air at the end of its branch, drum on top and its vent beside it
  var BEDS = ['secondary', 64, 57.5, 1, 6, 62, 47];   // the polisher under the condensate pump: both its vessels
  var ROUND_STEAM = true;   // THE MAIN STEAM VALVE: true = the round valve, as every valve the player opens and shuts (owner, 2026-12-28); false = cut open, as before
  var BODY = { pressurizer: ['primary', 108, 231, 21, 95, 59, 217], porv: ['primary', 30, 65, -16, 25, 54, 26], imrsi2svtgn: ['primary', 50, 35, 0, 0, 50, 34], bdSafetyValve: ['primary', 18, 40, 0, 4, 18, 36], imrppb3kuav: ['primary', 40, 40, 5, 4, 30, 32], imrobpq4a70: ['primary', 80, 52, 2, 2, 78, 48],
    /* the steam line's valves with what drives them (comp_steam_valves.js) */ imrpp99kx2y: ROUND_STEAM ? ['secondary', 56, 56, 11, 12, 34, 32] : ['secondary', 56, 56, 1, -8, 54, 64], imsgu6qi776: ['secondary', 40, 36, 5, -4, 30, 40], pvSgSafe: ['secondary', 24, 36, 2, -18, 34, 54], imrprmm4u5q: ['secondary', 56, 56, 5, 3, 68, 50], imrpp2g2m8k: ['secondary', 40, 40, 1, 0, 38, 40], ims2k81zwi8: ['secondary', 92, 54, 2, 6, 86, 44], imrobph7xrq: ['secondary', 60, 60, 6, 4, 50, 52], imrqvzbd9hd: ['secondary', 60, 60, 4, 4, 52, 52], imrqrnclhn: ['secondary', 138, 87, 60, 8, 62, 48],
    imrr45syy4v: ['turbine', 56, 56, 6, -38, 44, 88], turbineGenerator: ['turbine', 165, 90, 7, 2, 158, 66], condenser: ['turbine', 168, 107, 8, 9, 152, 90], coolingTower: ['turbine', 90, 145, 5, 30, 76, 100],
    imrppx5n1ay: ['inventory', 60, 69, 12, 0, 44, 67], imrppxt2aqd: ['inventory', 40, 40, 2, 1, 36, 38], ims3vqox0fc: ['inventory', 90, 0, 0, 0, 90, 0], imrobnzlha1: ['inventory', 40, 44, 2, 4, 36, 36], imrqp87ueqb: ['inventory', 40, 44, 2, 4, 36, 36], imrmsjta95r: ['inventory', 0, 0, 0, 0, 0, 0],
    pvRhrPump: ['inventory', 40, 44, 2, 4, 36, 36], pvCooler: ['inventory', 0, 0, 0, 0, 0, 0], pvRhrValve: ['inventory', 40, 40, 2, 1, 36, 38], pvAcidTank: ['inventory', 0, 0, 0, 0, 0, 0], pvRegen: ['inventory', 0, 0, 0, 0, 0, 0], pvHeater: ['secondary', 0, 0, 0, 0, 0, 0] };
  var RV = [50, 44, 127, 44, 133, 88, 155, 111, 166, 123, 166, 321, 130, 348, 90, 353, 50, 348, 21, 321, 21, 123, 25, 111, 45, 88], BOWL = [34, 261, 139, 261, 135, 290, 112, 313, 86, 318, 60, 313, 38, 290], SHELL = [26, 57, 45, 30, 86, 6, 126, 30, 145, 57, 145, 181, 139, 200, 139, 252, 33, 252, 33, 200, 26, 181];
  var WHOSE = {}; 'pms2ktktnan pvHotSg pms2ktjq4ma pms2kovvgnh pms2kozvu94 pms2kp1148p pms3yu50gqp pmColdSpray pms3yu3x86i pms3x37ze9p pms2kupl3b2 pms3ytzwwqw pms3tcop5ni pms3tda86bw pms3tdwi5n9 pmSafetyDisch'.split(' ').forEach(function (i) { WHOSE[i] = 'primary'; });
  'pmsgu7y5cn4 pvToSafe pvToAir pmsgu7yzs7q pmsgu7mar1c pmsgu156z57 pmsgu16h63l pmrr0u9nib3 pms31qjbqhy pms31qm4iqh pms31ro0qi0 pms3kx59u4x pmrr0uryodr pmrr0ustj2z pvFwCold pms2ihy5skm'.split(' ').forEach(function (i) { WHOSE[i] = 'secondary'; });
  'pmrr499yfkb pmrr14xbt2h pms3l83etan pms3l89l83h'.split(' ').forEach(function (i) { WHOSE[i] = 'turbine'; });
  'pms3x3czo4r pms3l053p3x pms3x1rbkod pms3ytv6lm2 pms3l178g39 pms3x29yoq0 pms3x28fhhm pms3xe4ia7n pms3l18h7og pvLetHot pvChgCold pvRhr pvRhrBack pvSiOut pvMake pvAcid'.split(' ').forEach(function (i) { WHOSE[i] = 'inventory'; });

  function side(L, id, x, y, w, h, ports, flip) {   // a tank whose pipes leave on its side (flip: on its left)
    var p = {}; ports.forEach(function (q) { p['~' + q[0]] = [flip ? x : x + w, y + q[1]]; });
    L.put(id, x, y, w, h, p, { bare: true, title: '', ports: ports.map(function (q) { return { id: q[0], edge: 'right', off: q[1], size: 'small', out: true, phase: 'water', temp: 60 }; }) }); if (flip) L.flip[id] = 1;
  }
  /* The valves on the pressurizer. way 1: they stand to its right, -1: to its left, over the reactor. */
  function relief(L, P, hot, way, low) {
    var X = function (d) { return P + way * d; }, f = way < 0; if (f) L.flip.porv = L.flip[SAFE] = L.flip[TANK] = 1;
    /* The spray comes in from the left either way (owner, 2026-12-25: "If you moved spray to the left of the pzr you could move the SG an other components to the left a little"), so the
     * vessel is not mirrored: only its two relief necks change places (reliefDx below 0: the relief line's on the right, under its block valve). */
    var v = L.art('pressurizer', P - 50.2, hot - 342, 1, { reliefDx: way * 30.5 }); v.p['pressure-tap'][0] = X(-15); v.p.surge[1] = hot - 25; v.p.safety[0] = X(15);
    L.valve(BLOCK, X(-15), hot - 286, 40, 'v'); L.art('porv', f ? P - 90 : P + 60, hot - 354 + low, 1, null, f); L.art(SAFE, f ? P - 22 : P + 4, hot - 297, 1, null, f);
    L.art(TANK, f ? P - 98 : P + 48, hot - 289, 1, { title: '', portOff: 9, safetyPortY: 23 }, f).p.safety[1] += 14;   // over the spray line
    L.pipe('pms3tcop5ni', 'porv/in', BLOCK + '/a', 'water', 'small', 'h'); L.pipe('pms3tda86bw', BLOCK + '/b', 'pressurizer/pressure-tap', 'steam', 'small');
    L.pipe('pms3tdwi5n9', 'porv/out', TANK + '/in', 'water', 'small'); L.pipe('pmSafetyDisch', SAFE + '/out', TANK + '/safety', 'steam', 'small');
  }
  /* The loop. P, SG: the pressurizer's middle and the steam generator's left edge. t: where the branches join the cold leg. */
  function loop(L, o) {
    var hot = o.hot, cold = hot + 40, out = o.sg + 111, p = out - (o.pump || 101), t = o.t;
    L.art('reactorVessel', o.rx, hot - 161); L.art('steamGenerator', o.sg, hot - 290, 1, { readingPlate: L.small ? [137.3, 82.7, 151.9, 77.6] : [165.4, 82.7, 123.8, 71] }); relief(L, o.P, hot, o.way, o.porvDown || 0);
    L.tee(T_SURGE, o.P, hot, 'up'); L.pump(RCP, p, cold + 15, 'large', 0, 180, true); L[o.letThin ? 'thin' : 'tee'](T_LET, out - (o.let || 31), cold + 15, 'down');
    if (t.rhr) L.thin('pvRhrTee', t.rhr, hot, 'down');
    L.thin(T_ACC, t.acc, cold, 'down'); L.thin(T_SI, t.si, cold, 'down'); L.thin(T_CHG, t.chg, cold, 'down'); L.thin(T_SPRAY, t.spray, cold, 'up');
    L.pipe('pms2kupl3b2', T_SURGE + '/c', 'pressurizer/surge', 'water', 'medium'); L.pipe('pms2ktktnan', T_SURGE + '/a', 'reactorVessel/hot-out', 'water', 'large'); if (t.rhr) L.pipe('pvHotSg', 'steamGenerator/hot-in', 'pvRhrTee/b', 'water', 'large'); L.pipe('pms2ktjq4ma', t.rhr ? 'pvRhrTee/a' : 'steamGenerator/hot-in', T_SURGE + '/b', 'water', 'large');
    L.pipe('pms2kovvgnh', 'steamGenerator/cold-out', T_LET + '/b', 'water', 'large', 'v'); L.pipe('pms2kozvu94', T_LET + '/a', RCP + '/suction', 'water', 'large');
    /* the cold leg from the pump to the vessel: its four branches */
    var row = [[T_ACC, t.acc], [T_SI, t.si], [T_CHG, t.chg], [T_SPRAY, t.spray]].sort(function (a, b) { return a[1] - b[1]; }), ids = ['pms3yu50gqp', 'pms3x37ze9p', 'pms3yu3x86i', 'pmColdSpray', 'pms2kp1148p'];
    ids.forEach(function (id, i) { L.pipe(id, i < 4 ? row[i][0] + '/a' : RCP + '/discharge', i ? row[i - 1][0] + '/b' : 'reactorVessel/cold-in', 'water', 'large'); });
    L.pipe('pms3ytzwwqw', 'pressurizer/spray-in', T_SPRAY + '/c', 'water', 'small', 'h');
    L.valve(ACCV, t.acc, cold + 74, 34, 'v'); if (o.accLeft) L.acc(t.acc - 52, o.floor - 78); else { L.acc(t.acc - 8, o.floor - 78); L.flip[ACC] = 1; L.at[ACC].p['~ptmrqtduj11d'][0] = t.acc; }
    L.pipe('pms3x3czo4r', ACCV + '/a', T_ACC + '/c', 'water', 'small'); L.pipe('pms3l053p3x', ACC + '/~ptmrqtduj11d', ACCV + '/b', 'water', 'small', 'v');
  }
  /* THE REGENERATIVE HEAT EXCHANGER, inside the building, where the two pipes pass each other (owner, 2026-12-28, "might as well add it"): letdown comes down into its shell and leaves it again upward, charging goes straight through the
   * other way. q: its left edge, width, height, how far down the charging line stands in it, its two letdown nozzles from its left edge. lines: the letdown and the charging line; up: how letdown comes from the volume control tank */
  function regen(L, q, y, c, up) {
    L.put('pvRegen', q[0], c - q[3], q[1], q[2], { 'let-in': [q[0] + q[4], c - q[3]], 'let-out': [q[0] + q[5], c - q[3]], 'chg-in': [q[0] + q[1], c], 'chg-out': [q[0], c] }, { kind: 'component', comp: 'Regenerative Heat Exchanger', isNew: true, tubeY: q[3], letIn: q[4], letOut: q[5] });
    L.pipe('pvChgCold', CHG + '/discharge', 'pvRegen/chg-in', 'water', 'small', 'h'); L.pipe('pms3l178g39', 'pvRegen/chg-out', T_CHG + '/c', 'water', 'small', 'h');
    L.pipe('pvLetHot', T_LET + '/c', 'pvRegen/let-in', 'water', 'small', 'v', [y]); L.pipe('pms3l18h7og', VCT + '/~ptmrqtds2bn9', 'pvRegen/let-out', 'water', 'small', 'v', up.concat(q[0] + q[5]));
  }
  /* Charging, letdown and emergency injection beside the building, their lines one above the other through its wall: letdown, charging, injection. */
  function beside(L, o) {
    var y = o.iy || o.hot + 78, x = o.inv, Y1 = o.y1 || 792;   // y: the letdown line
    L.pump(CHG, x, y + 44, 'small', 0, 180, true); L.pump(SI, x, y + 96, 'small', 0, 180, true); L.thin(T_MIX, x + 40, y + 44, 'down'); L.at[T_MIX].p.c[1] = y + 52; L.items[L.items.length - 1][1] = { left: x + 32, top: y + 36, width: 16, height: 16, nudge: false, showControls: false, teeOrient: 'down' };
    side(L, RWST, x + 77, y + 56, 73, Y1 - 4 - y - 56, [['ptms3x17rrim', 40], ['ptms3x1d13ra', 18]], true); L.items[L.items.length - 1][1].sides = true;   /* two suction nozzles on the tank's side: straight to the injection pump, and to the charging pump's tee */ var up = o.vctUp;   /* the volume tank upright, as on the desktop (the phone of the 1.13 board, 2026-12-28): letdown falls in from above, charging draws at its foot */
    if (up) L.put(VCT, up[0], up[1], up[2], up[3], { '~ptmrqtds2bn9': [up[0] + up[2] / 2, up[1]], '~ptmrqtdq8ikl': [up[0] + up[2] / 2, up[1] + up[3]] }, { bare: true, title: '', upright: true, ports: [{ id: 'ptmrqtdq8ikl', edge: 'bottom', off: up[2] / 2, size: 'small', out: true, phase: 'water', temp: 60 }, { id: 'ptmrqtds2bn9', edge: 'top', off: up[2] / 2, size: 'small', out: false, phase: 'water', temp: 60 }] }); else L.vct(x + 162, y + 56, o.vw || 140, Y1 - 4 - y - 56);
    if (o.regen) regen(L, o.regen, y, y + 32, [y]); else L.pipe('pms3l178g39', CHG + '/discharge', T_CHG + '/c', 'water', 'small', 'h'); L.pipe('pms3ytv6lm2', SI + '/discharge', T_SI + '/c', 'water', 'small', 'h'); L.pipe('pms3x29yoq0', T_MIX + '/a', CHG + '/suction', 'water', 'small');
    L.pipe('pms3x1rbkod', RWST + '/~ptms3x17rrim', SI + '/suction', 'water', 'small'); L.pipe('pms3xe4ia7n', RWST + '/~ptms3x1d13ra', T_MIX + '/c', 'water', 'small', 'h');
    L.pipe('pms3x28fhhm', VCT + '/~ptmrqtdq8ikl', T_MIX + '/b', 'water', 'small', 'v', up ? [up[1] + up[3] + 12, up[4], y + 44] : null); if (!o.regen) L.pipe('pms3l18h7og', VCT + '/~ptmrqtds2bn9', T_LET + '/c', 'water', 'small', 'v', [y]);
  }
  /* THE STRIP UNDER THE LOOP WITH EVERY SYSTEM THAT WORKS THERE (owner, 2026-12-27, points 56 to 64): the cooldown system in the cut corner of the containment, emergency injection from the bottom edge, boric acid and makeup water
   * into the charging pump's suction. The three pumps and the cooler stand in the cut; charging, injection and the cooldown suction pass its top edge upright (owner, 2026-12-27: "Pipes can go through it vertically if needed."), letdown the outer wall level, each once. What runs is ui/board_systems.js. */
  function systems(L, o) {
    var x = o.inv, S = o.strip, y = S.let, c = S.chg, i = S.inj, r = S.rhr, P = RD.BoardSystems.PICKS, B = 803, back = P.returnByInjection, own = !P.injectionTankOff;
    function thing(id, comp, x0, y0, w, h, p, more) { L.put(id, x0, y0, w, h, p, Object.assign({ kind: 'component', comp: comp, isNew: true }, more)); }
    function edge(id, at) { thing(id, 'Diagram Edge', at - 4, B, 8, 4, { a: [at, B] }); }
    /* letdown, charging, volume control tank */
    L.pump(CHG, S.chgX, c + 12, 'small', 0, 180, true); var vw = S.vw || 56, mx = S.vct + vw / 2;   /* the tank stands upright: letdown comes in at its top, the charging pump draws from its bottom, boric acid and makeup water join between the two (owner, 2026-12-28; notes/photos cvcs_overview.jpg) */
    L.put(VCT, S.vct, S.vctTop, vw, S.vctBot - S.vctTop, { '~ptmrqtds2bn9': [mx, S.vctTop], '~ptmrqtdq8ikl': [mx, S.vctBot] }, { bare: true, title: '', upright: true, ports: [{ id: 'ptmrqtdq8ikl', edge: 'bottom', off: vw / 2, size: 'small', out: true, phase: 'water', temp: 60 }, { id: 'ptmrqtds2bn9', edge: 'top', off: vw / 2, size: 'small', out: false, phase: 'water', temp: 60 }] }); L.thin(T_MIX, mx, c + 12, 'up');
    regen(L, S.regen, y, c, [S.vctTop - 10, S.vct - 14, y]); L.pipe('pms3x29yoq0', T_MIX + '/a', CHG + '/suction', 'water', 'small'); L.pipe('pms3x28fhhm', VCT + '/~ptmrqtdq8ikl', T_MIX + '/c', 'water', 'small');
    /* makeup water from below, boric acid joins it */
    L.stand('pvAcidTee', S.make, S.acid + 27); edge('pvEdgeMake', S.make); thing('pvAcidTank', 'Boric Acid Tank', S.make - 80, S.acid, 52, 43, { a: [S.make - 28, S.acid + 27] }, { portY: 27 });
    L.pipe('pvMake', 'pvEdgeMake/a', 'pvAcidTee/b', 'water', 'small'); L.pipe('pvMake', 'pvAcidTee/a', T_MIX + '/b', 'water', 'small', 'v'); L.pipe('pvAcid', 'pvAcidTank/a', 'pvAcidTee/c', 'water', 'small');
    /* emergency injection */
    L.pump(SI, S.si, i + 12, 'small', 0, 180, true);
    if (own) { side(L, RWST, S.si + 34, i + 4, 54, 50, [['ptms3x17rrim', 8], ['ptms3x1d13ra', 20]], true); L.items[L.items.length - 1][1].sides = true; L.pipe('pms3x1rbkod', RWST + '/~ptms3x17rrim', SI + '/suction', 'water', 'small'); }
    else { edge('pvEdgeSi', S.si + 34); L.pipe('pms3x1rbkod', 'pvEdgeSi/a', SI + '/suction', 'water', 'small', 'v'); }
    /* the cooldown system: hot leg, valve inside the building, pump, cooler, cold leg */
    L.valve('pvRhrValve', o.t.rhr, o.hot + 90, 34, 'v'); L.pump('pvRhrPump', o.t.rhr, r, 'small', 270, 0); var q = L.at.pvRhrPump.p.discharge; thing('pvCooler', 'Cooldown Cooler Lying', q[0] + 12, q[1] - S.high / 2, 56, S.high, { b: [q[0] + 12, q[1]], a: [q[0] + 68, q[1]] });
    L.pipe('pvRhr', 'pvRhrTee/c', 'pvRhrValve/a', 'water', 'small'); L.pipe('pvRhr', 'pvRhrValve/b', 'pvRhrPump/suction', 'water', 'small'); L.pipe('pvRhr', 'pvRhrPump/discharge', 'pvCooler/b', 'water', 'small');
    if (back) { L.thin('pvRhrRet', q[0] + 84, i, 'down'); L.pipe('pvRhrBack', 'pvCooler/a', 'pvRhrRet/c', 'water', 'small', 'h', [q[0] + 84]); L.pipe('pvSiOut', SI + '/discharge', 'pvRhrRet/b', 'water', 'small', 'h'); L.pipe('pms3ytv6lm2', 'pvRhrRet/a', T_SI + '/c', 'water', 'small', 'h'); }
    else { L.thin('pvRhrRet', o.t.rhr - 20, o.hot + 40, 'down'); L.pipe('pvRhrBack', 'pvCooler/a', 'pvRhrRet/c', 'water', 'small', 'h', [q[0] + 84, c + 25]); L.pipe('pms3ytv6lm2', SI + '/discharge', T_SI + '/c', 'water', 'small', 'h'); }
  }
  /* The same under the loop, each pump under the place its water enters. */
  function under(L, o) {
    var c = o.hot + 40, t = o.t, si = t.si + 12, ch = t.chg + 12, top = c + 82;
    L.pump(SI, si, c + 45, 'small', 90, 270); L.pump(CHG, ch, c + 45, 'small', 90, 270); L.stand(T_MIX, ch, c + 88); side(L, RWST, si - 46, top, 90, Y1 - 4 - top, [['ptms3x17rrim', 0], ['ptms3x1d13ra', 8]]); var r = L.items[L.items.length - 1][1]; r.ports[0].edge = 'top'; r.ports[0].off = 46; L.at[RWST].p['~ptms3x17rrim'] = [si, top];
    L.vct(ch - 8, c + 108, o.vw || 170, Y1 - 4 - c - 108); L.pipe('pms3l178g39', CHG + '/discharge', T_CHG + '/c', 'water', 'small'); L.pipe('pms3ytv6lm2', SI + '/discharge', T_SI + '/c', 'water', 'small'); L.pipe('pms3x29yoq0', T_MIX + '/a', CHG + '/suction', 'water', 'small');
    L.pipe('pms3x1rbkod', RWST + '/~ptms3x17rrim', SI + '/suction', 'water', 'small'); L.pipe('pms3xe4ia7n', RWST + '/~ptms3x1d13ra', T_MIX + '/c', 'water', 'small', 'h'); L.pipe('pms3x28fhhm', VCT + '/~ptmrqtdq8ikl', T_MIX + '/b', 'water', 'small'); L.pipe('pms3l18h7og', VCT + '/~ptmrqtds2bn9', T_LET + '/c', 'water', 'small', 'v', [c + 94]);
  }
  /* where the ports of the three scaled drawings truly stand, at their size in phone_layout.js ART (measured on the page, 2026-12-25): with them the pipes between two machines run level and plumb */
  var PORT = { turbineGenerator: { 'steam-in': [-2.05, 27.42], 'exhaust-out': [84.43, 66.08] }, coolingTower: { 'hot-in': [24.95, 56], 'cold-out': [6.38, 122.59] },
    condenser: { 'steam-in': [147.58, 8.58], 'bypass-in': [8.29, 30.78], 'cw-return': [159.7, 35.83], 'cw-supply': [159.7, 59.04], 'condensate-out': [121.84, 97.9] } };
  function exact(L, id, x, y, s, more) { L.art(id, x, y, s, more || (id === 'condenser' ? { oneInlet: true } : null)); Object.keys(PORT[id]).forEach(function (k) { var q = PORT[id][k]; L.at[id].p[k] = [x + q[0] * s, y + q[1] * s]; }); return L.at[id].p; }
  /* THE FEED TRAIN (owner, 2026-12-28: "I think the polisher could be moved to the left directly under the condensate pump. The feed pump could be moved downstream to form the elbow. It would be level with the entrance to the SG.",
   * "The condensate and feed pumps could be a little smaller to save room there"): condenser, condensate pump and polisher one under the other, each on its own pipe; left out of the polisher's foot and up into the feed pump,
   * which is the bend: its outlet stands on the line of the steam generator's feed inlet. So the phone; on the desktop (T[3]) the pump stands in the corner under it, over its own reading (owner, 2026-12-28: "move the feed pump back to
   * the corner below its current location ... put the pump right over the feed flow indication"): the water comes in level from the polisher and leaves straight up. o.train: the feed pump's shaft, the pipe over the condensate pump, the one under it */
  function train(L, o, co, fw) {
    var T = o.train; L.pump(COND, co[0], co[1] + T[1] + 26, 'compact', 270, 90); var d = L.at[COND].p.discharge, y = d[1] + T[2], l = co[0] - 32, r = d[0] - l;   // the outlet stands 15 right of the shaft, over the second vessel
    L.put(POL, l, y, 64, 57.5, { '~ptmrqted2hiw': [l, y + 51.5], '~ptmrqteexd9e': [d[0], y] }, { through: 'top', beds: [r - 31, r], ports: [['ptmrqted2hiw', 'left', 51.5], ['ptmrqteexd9e', 'top', r]].map(function (q) { return { id: q[0], edge: q[1], off: q[2], size: 'medium', out: true, phase: 'water', temp: 60 }; }) });
    if (T[3]) L.pump(FEED, T[0], y + 51.5, 'compact', 0, 270); else L.pump(FEED, T[0], fw[1] + 15, 'compact', 90, 180, true);
    /* THE FEEDWATER HEATER on the level pipe between polisher and feed pump (owner, 2026-12-28: "is there room to put the heater between the polisher and feed pump?"): its left edge, width, height */
    var q = o.heater, m = q[2] / 2, fy = y + 51.5; L.put('pvHeater', q[0], fy - m, q[1], q[2], { 'in': [q[0] + q[1], fy], out: [q[0], fy] }, { kind: 'component', comp: 'Feedwater Heater', isNew: true, tubeY: m });
  }
  /* Steam out along the top, the turbine over its condenser, the feedwater back along the middle. */
  function hall(L, o) {
    var s = o.hot - 299, x = o.hx, m = o.mx || 0, ts = o.ts, cs = o.cs, g = (o.gap || 0) + (L.small && o.gap && !o.even ? 5 : 0), XR = o.right || X1, S = function (id, a, b, f, t) { L.pipe(id, a, b, 'steam', 'medium', f, t); }, F = function (id, a, b, f, t) { L.pipe(id, a, b, 'water', 'medium', f, t); };
    if (o.air) {   /* THE RELIEF TO AIR ON A BRANCH OF ITS OWN (owner, 2026-12-28: "add a short pipe to the main steam line directly under where the atmo steam dump is located ... to just below the Steam valve indication and end with the atmo steam dump"): down before the isolation valve, the valve in its level end, its vent open upward */
      var ay = s + o.air[1]; L.thin(T_ADV, x + m + o.air[0], s, 'down'); L.put(ADV, x + m + o.air[0] + 13, ay - 34, 44, 48, { 'in': [x + m + o.air[0] + 13, ay] }, { vent: 34 }); L.pipe('pvToAir', T_ADV + '/c', ADV + '/in', 'steam', 'small', 'v');
    } else { L.tee(T_ADV, x + m, s, 'up', 22); L.art(ADV, x + m - 24, s - 47); } if (o.safe) {   /* the safety valve between the two, on this side of the isolation valve as in the plant (figure 7.1-1), its vent turned up and away from its neighbour */
      var sx = x + m + (o.tight ? 21 : 23); L.thin('pvSgSafeTee', sx, s, 'up'); L.put('pvSgSafe', sx - 12, s - 51, 24, 36, { 'in': [sx, s - 15] }, { kind: 'component', comp: 'Steam Safety', isNew: true });
    }
    L.valve(MSIV, x + m + (o.tight ? 64 : o.safe ? 67 : 47), s, o.tight ? 46 : o.safe ? 52 : 56, 'h');   /* m: these two further along the pipe, so that it leaves the building before them */ L.tee(T_DUMP, o.dumpTee || x + 94 + g, s, 'down', 22); L.valve(GOV, x + (o.gov || 182), s, o.safe ? 46 : 56, 'h'); if (!o.dumpX) L.valve(DUMP, x + 94 + g, s + 48, 48, 'v');
    var E = PORT.turbineGenerator, D = PORT.condenser, nk = o.neck || 0;   /* neck: the turbine stands this far left, its low-pressure casing over the tubes, and the condenser hangs from it (comp_condenser.js) */ exact(L, 'turbineGenerator', o.exh - nk - E['exhaust-out'][0] * ts, s - E['steam-in'][1] * ts, ts, nk ? { neck: true } : null);   // exh: the line the exhaust falls on, from the turbine straight into the condenser
    var r = exact(L, 'condenser', o.exh - D['steam-in'][0] * cs, o.cw - D['cw-return'][1] * cs, cs, nk ? { neck: 506 - nk / cs / (107 / 212), neckCut: (o.neckCut || 0) / cs / (107 / 212), slim: true, dumpLow: (o.dumpLow || 0) / cs / (107 / 212) } : o.slim ? { oneInlet: true, slim: true } : null); r['bypass-in'][1] += o.dumpLow || 0; r['steam-in'][0] -= nk; if (nk || o.slim) { r['bypass-in'][0] += 100 * 107 / 212 * cs; r['condensate-out'][1] -= 8 * 107 / 212 * cs; }   /* the narrow shell (comp_condenser.js slim): its left wall 100 further right, its floor 8 higher */ var cu = cs * 107 / 212, ca = L.at.condenser; if (nk) L.neck = [ca.x + 111 * cu, ca.y - 86 * cu + (o.neckCut || 0), ca.x + 280 * cu, ca.y + 17 * cu];   /* where the neck stands, for the pointer */ exact(L, 'coolingTower', XR - 80 * o.ws, o.cw - 56 * o.ws + (o.towerLow || 0), o.ws);   // cw: the line the cooling water leaves on, level to the tower
    if (o.dumpX) L.valve(DUMP, o.dumpX, r['bypass-in'][1], 48, 'h', { orientation: 'horizontal' });   /* the dump valve lies in the level pipe to the condenser, its air drum on top, and that pipe a little lower than on the classic board, so that the drum clears Steam flow (owner, 2026-12-28: "Would it make sense to move the dump downstream so it's horizontal?") */
    var co = nk || !o.slim ? r['condensate-out'] : [r['condensate-out'][0], r['condensate-out'][1] + 4], fw = L.at.steamGenerator.p['fw-in'], pc = o.row;   // under the condenser, from the right: polisher, condensate pump, feed pump
    if (o.train) train(L, o, co, fw); else {
    L.pump(COND, co[0], co[1] + 42, 'medium', 270, 0, true); L.pump(FEED, o.feed, pc, 'medium', 0, 180, true);   /* the condensate pump hangs straight under the condenser's outlet (owner, 2026-12-26: "The condensate and feed pumps are a bit funky"); the feed pump leaves at the top left (owner, 2026-12-25, on the feed pump: "could be flipped to put the outlet on the top left") */
    var bed = co[0] + (nk ? 98 : 76), rx = o.feed + (o.riser || 60), py = pc + 19;   // the vessels beside the condensate pump; their outlet back under it and up (rx) into the feed pump
    L.put(POL, rx, py, bed + 60 - rx, 87, { '~ptmrqted2hiw': [rx, py], '~ptmrqteexd9e': [bed, py] }, { beds: [bed - 21.5 - rx, bed + 21.5 - rx], ports: [['ptmrqted2hiw', 0], ['ptmrqteexd9e', bed - rx]].map(function (q) { return { id: q[0], edge: 'top', off: q[1], size: 'medium', out: true, phase: 'water', temp: 60 }; }) });
    }
    var ax = o.ax || x + 24; L.tee(T_AFW, ax, fw[1], 'down', 22); L.valve(AFWV, ax, fw[1] + 48 - 0.65 * (o.auxUp || 0), o.auxUp ? 32 : 40, 'v'); L.afw(ax - 28, fw[1] + 86 + (o.low || 0) - 1.6 * (o.auxUp || 0));
    S('pmsgu7y5cn4', 'steamGenerator/steam-out', T_ADV + '/a', 'v', [s]); if (o.safe) S('pvToSafe', T_ADV + '/b', 'pvSgSafeTee/a'); S('pmsgu7yzs7q', o.safe ? 'pvSgSafeTee/b' : T_ADV + '/b', MSIV + '/a'); S('pmsgu7mar1c', MSIV + '/b', T_DUMP + '/a'); S('pmsgu156z57', T_DUMP + '/b', GOV + '/a'); S('pmrr499yfkb', GOV + '/b', 'turbineGenerator/steam-in'); S('pmsgu16h63l', T_DUMP + '/c', DUMP + '/a', o.dumpX ? 'v' : '');
    S('pmrr0u9nib3', DUMP + '/b', 'condenser/bypass-in', o.dumpX ? '' : 'v'); S('pmrr14xbt2h', 'turbineGenerator/exhaust-out', 'condenser/steam-in'); F('pms2ihy5skm', 'condenser/condensate-out', COND + '/suction'); F('pmrr0uryodr', COND + '/discharge', POL + '/~ptmrqteexd9e', o.train ? '' : 'h'); if (o.heater) { F('pvFwCold', POL + '/~ptmrqted2hiw', 'pvHeater/in'); F('pmrr0ustj2z', 'pvHeater/out', FEED + '/suction', 'h'); } else F('pmrr0ustj2z', POL + '/~ptmrqted2hiw', FEED + '/suction', o.train ? 'h' : 'v');
    F('pms31qm4iqh', FEED + '/discharge', T_AFW + '/b', o.train ? o.train[3] ? 'v' : '' : 'h', o.train ? null : [o.feedX || ax + 44]); F('pms31qjbqhy', T_AFW + '/a', 'steamGenerator/fw-in'); L.pipe('pms31ro0qi0', AFWV + '/a', T_AFW + '/c', 'water', 'small'); L.pipe('pms3kx59u4x', AFW + '/~ptmrqtdx1sos', AFWV + '/b', 'water', 'small');
    L.pipe('pms3l83etan', 'condenser/cw-supply', 'coolingTower/cold-out', 'water', 'small', 'h', [(r['cw-supply'][0] + L.at.coolingTower.p['cold-out'][0]) / 2 - (o.towerLow ? 4 : 0)]); if (o.towerLow) L.pipe('pms3l89l83h', 'condenser/cw-return', 'coolingTower/hot-in', 'water', 'small', 'h', [(r['cw-return'][0] + L.at.coolingTower.p['hot-in'][0]) / 2 + 2]); else L.pipe('pms3l89l83h', 'condenser/cw-return', 'coolingTower/hot-in', 'water', 'small');
  }
  /* One round-topped building with a flat floor. */
  /* cut: [x, y], a rectangle out of the bottom right corner, for what stands outside (owner, 2026-12-27: "You could probably cut a rectangle into the bottom right corner of the containment to better fit some of the equipment that's outside the containment.") */
  function dome(x0, x1, top, floor, rise, k, cut, kl) { k = k || 0.6; kl = kl || k; var m = (x0 + x1) / 2, a = (x1 - x0) / 2, s = top + rise; return ['M', x0 + 14, floor, 'Q', x0, floor, x0, floor - 14, 'V', s, 'C', x0, s - rise * kl, m - a * kl, top, m, top, 'C', m + a * k, top, x1, s - rise * k, x1, s].concat(cut ? ['V', cut[1] - 7, 'Q', x1, cut[1], x1 - 7, cut[1], 'H', cut[0] + 7, 'Q', cut[0], cut[1], cut[0], cut[1] + 7, 'V', floor - 10, 'Q', cut[0], floor, cut[0] - 10, floor, 'Z'] : ['V', floor - 14, 'Q', x1, floor, x1 - 14, floor, 'Z']); }

  /* The readings of arrangement a, put by hand, the tool only checks them: x, y of the text (r: its right edge), how (1 one line, k the short name), the line to
   * what is measured. The row between the charging and the injection line, and the strip under it, hold what the loop's lower half needs. */
  var HAND = { big: {
    imrr4fnxhlc: [718, 528, '', [[737, 565], [737, 578]]], imsgteavgid: [829, 662, '1', [[869, 659], [869, 646]]], imsgt6qmdgx: [718, 354, '', [[728, 351], [728, 341]]], ims5gq44zgr: [775.8, 404, 'r', [[781.8, 429.5], [809.8, 429.5]]],
    ims5gprvl7n: [776, 450, 'r', [[782, 475.5], [810, 475.5]]], bdPrtPress: [688, 307.4, '1r', [[691, 315.4], [702, 315.4], [702, 307], [720, 307]]], bdSafetyStatus: [691.4, 328.4, '1r', [[693, 336.4], [695.5, 336.4], [695.5, 327.5], [776, 327.5], [776, 315]]], ims2jf7fv7m: [696, 248.3, 'r', [[700, 256.3], [715, 256.3]]],
    ims3wm0d0bu: [1027, 317, '', [[1092, 314], [1092, 281]]], bdAdvPct: [960, 202, '', [[1003, 239], [1003, 243]]], '=imrpp99kx2y': [1024, 206, '', [[1049, 243], [1049, 258]]], imsgunuyvon: [1141, 352, '', [[1144, 349], [1144, 333]]],
    imrsgkz4lq0: [1027, 384, '', [[1092, 421], [1092, 439]]], imrqrouhrdr: [1412, 512, 'r', [[1384, 548], [1384, 588]]], imrmstovyli: [1044, 580, '', [[1069, 577], [1069, 560]]], imrmsu1bl4r: [1030, 620, '1', [[1037, 617], [1037, 555], [1052, 555]]],
    imrppej8ulo: [1131, 206, '', [[1166, 243], [1166, 258]]], bdTurbRpm: [1222, 206, '1', [[1244, 226], [1244, 260]]], ims3xp168iy: [1226, 349, '', [[1254, 386], [1254, 395]]], imsgti1p0rm: [823, 695, '1', [[881, 692], [881, 686]]],
    bdSealInjection: [1091, 667, '1', [[1087, 675.5], [1072, 675.5], [1072, 688]]], imsgti0gnpf: [1421.8, 633, '1r', [[1306, 652], [1306, 656]]], ims3w1cb6jc: [823, 717, '1', [[881, 737], [881, 740]]], ims3w1lj7n6: [1008, 746, 'r', [[1002, 744], [1002, 740]]],
    imrppyp0wfo: [800, 748, '1', [[797, 756.5], [777, 756.5]]], imrpq0n2ujv: [800, 769, '1', [[797, 777.5], [775, 777.5]]], bdCtmtPress: [537, 351, '', [[532, 359.5], [526, 359.5]]], ims2jva1ff5: [1236, 664, '1', [[1240, 661], [1240, 655]]],
    imrpk4pjcpd: [592, 423.5, '', [[622.3, 461], [622.3, 467]]], imrppeh5hkb: [1320, 228, '1', [[1378, 248], [1378, 262]]], imro6qutiht: [535, 399, '1', [[538, 419], [538, 545]]], imrsgch20pv: [692, 286.4, '1r', [[695, 294.4], [701.8, 294.4], [701.8, 284.7], [757, 284.7]]],
    imrr4g29a7c: [741, 638, '', [[768, 635], [768, 626]]]
  }, small: {
    imrr4fnxhlc: [715, 498, '', [[737, 535], [737, 578]]], imrr4g29a7c: [738, 638, '', [[768, 635], [768, 626]]], imsgteavgid: [829, 662, '1', [[869, 659], [869, 646]]], imsgt6qmdgx: [715, 352, '', [[725, 349], [725, 341]]],
    ims5gq44zgr: [781.8, 404, 'r', [[787.8, 429.5], [807.8, 429.5]]], ims5gprvl7n: [779.5, 450, 'r', [[783, 475.5], [808, 475.5]]], bdPrtPress: [688, 307.4, '1r', [[691, 315.4], [702, 315.4], [702, 307], [720, 307]]], bdSafetyStatus: [690.6, 328.4, '1r', [[693, 336.4], [695.5, 336.4], [695.5, 327.5], [776, 327.5], [776, 315]]],
    ims2jf7fv7m: [696.9, 248.3, 'r', [[700, 256.3], [715, 256.3]]], ims3wm0d0bu: [1026.3, 354, '', [[1092, 351], [1092, 281]]], '=imrpp99kx2y': [1024, 206, '', [[1049, 243], [1049, 258]]], imsgunuyvon: [1146, 353, '', [[1149, 350], [1149, 333]]],
    imrsgkz4lq0: [1026.3, 394, '', [[1092, 430], [1092, 439]]], imrqrouhrdr: [1412, 510.5, 'r', [[1384, 550], [1384, 588]]], imrmstovyli: [1031, 580, '', [[1068, 577], [1068, 562]]], imrmsu1bl4r: [1029, 622, '1', [[1026.2, 619], [1026.2, 555], [1052, 555]]],
    imrppej8ulo: [1136, 206, '', [[1166, 243], [1166, 258]]], bdTurbRpm: [1262, 204, '1', [[1266, 224], [1266, 250]]], ims3xp168iy: [1226, 349, '', [[1254, 386], [1254, 397]]], imsgti1p0rm: [823, 695, '1', [[881, 692], [881, 686]]],
    bdSealInjection: [1091, 667, '1', [[1087, 675.5], [1072, 675.5], [1072, 688]]], imsgti0gnpf: [1421, 632, '1r', [[1310, 651], [1310, 655]]], ims3w1cb6jc: [823, 717, '1', [[881, 737], [881, 740]]], ims3w1lj7n6: [1009.5, 746, 'r', [[1002, 744], [1002, 740]]],
    imrppyp0wfo: [789, 748, '1', [[786, 756.5], [777, 756.5]]], imrpq0n2ujv: [789, 769, '1', [[786, 777.5], [775, 777.5]]], bdCtmtPress: [535.8, 351, '', [[532, 359.5], [526, 359.5]]], ims2jva1ff5: [1236, 664, '1', [[1240, 661], [1240, 655]]],
    imrpk4pjcpd: [559, 434, '1', [[622.3, 454], [622.3, 467]]], imrppeh5hkb: [1431, 229, '1r', [[1378, 249], [1378, 265]]], imro6qutiht: [535, 402, '1', [[538, 422], [538, 545]]], imrsgch20pv: [692, 286.4, '1r', [[695, 294.4], [701.8, 294.4], [701.8, 284.7], [757, 284.7]]],
    bdAdvPct: [956, 200.8, '', [[1003, 237], [1003, 243]]]
  } };
  var A = { hot: 580, rx: 522, P: 816, way: -1, sg: 859, floor: 793, t: { spray: 702, acc: 730, si: 806, chg: 820 }, inv: 1070, iy: 656, y1: 784, vw: 199, where: 'beside', hx: 985, mx: 18, gap: 48, ax: 1055, feedX: 1124, gov: 181, exh: 1312, cw: 425, row: 552, feed: 1180, ts: 1.3, cs: 1.18, ws: 1.12, x1: 1438, wall: [526, 1019, 206, 165], fans: [[663, 362], [684, 362], [663, 384], [684, 384]], hand: HAND };
  function set(o, n) { var r = {}, k; for (k in o) r[k] = o[k]; for (k in n) r[k] = n[k]; return r; }
  var SETS = { a: A };
  /* THE DESKTOP OF 1.13: arrangement a with the machines further apart, so that the boxes round the main readings have 4 px free on every side (owner, 2026-12-26: "We just have to make sure the box doesn't intercept other objects.").
   * The room comes from the readings that stood left of the reactor ("get rid of the space to the left of the reactor"). The reactor stays, the loop goes D to the right, the steam pipe and the tanks D + G, turbine, condenser and feed pump D + R. The phone keeps arrangement a. */
  var D = 44, G = 14, R = 34;
  SETS.desk = set(A, { rx: 531, gov: 175, even: 1, let: 22, gap: 30, P: A.P + D, sg: A.sg + D, t: { spray: 738, acc: 730, si: 816, chg: 832 }, iy: A.iy + 7, inv: A.inv + D + G, hx: A.hx + D + G, ax: A.ax + D + G, feedX: A.feedX + D + G, vw: A.vw + R - G, exh: A.exh + D + R, feed: A.feed + D + R, x1: A.x1 + D + R, right: X1 + D + R, wall: [526, 1019 + D, 206, 165], fans: [[696, 428], [717, 428], [696, 450], [717, 450]] });
  /* the places of the readings there: those of arrangement a, moved with their machine, then the ones set by hand (HAND_D) */
  var STAY = { bdCtmtPress: 0, imrpk4pjcpd: 0, imro6qutiht: 0, imrppyp0wfo: 0, imrpq0n2ujv: 0, imrr4g29a7c: 0 }, LOOPS = /primary|reactor/, HAND_D = { big: { imsgunuyvon: { x: 1154.7, l: [[1148, 355], [1148, 335]] }, imrmsu1bl4r: { y: 616, how: '' }, '=imrpp99kx2y': { x: 1078, y: 232, l: [[1109, 254], [1109, 259]] }, bdCtmtPress: { x: 541, y: 346, how: '1', l: [[538, 354.5], [528.5, 354.5]] } }, small: { bdCtmtPress: { x: 543, y: 324, l: [[539, 332.5], [534, 332.5]] } } };
  /* Where these stand on the desktop. The phone's table (HAND, from the drawing of the welded joints) has them elsewhere, with its reactor 9 to the left and its steam and feed flow as a pair */
  var OWN = { big: { ims3wm0d0bu: [1064, 204, '1', [[1122, 224], [1122, 275]]], bdAdvPct: [966, 205, 'v1', [[1006, 225], [1006, 240]]], '=imrpp99kx2y': [1026, 226, 's1', [[1051, 246], [1051, 258]]], imsgunuyvon: [1088.7, 358, 'vkr', [[1082, 355], [1082, 335]]], imrsgkz4lq0: [1135, 579, '', [[1139, 576], [1139, 537]]],
    imrppej8ulo: [1145, 311, '', [[1167, 308], [1167, 289]]], ims3xp168iy: [1150, 349, '', [[1181, 386], [1181, 395]]], imsgti0gnpf: [1421.8, 630, '1r', [[1306, 650], [1306, 656]]], imrpk4pjcpd: [592, 423.5, '', [[631.3, 461], [631.3, 467]]] },
    small: { ims3wm0d0bu: [1089.5, 204, '1', [[1120, 224], [1120, 278]]], imsgunuyvon: [1090.9, 358, 'vkr', [[1086, 355], [1086, 340]]], imrsgkz4lq0: [1136.5, 579, '', [[1140, 576], [1140, 537]]], imrppej8ulo: [1143, 311, '', [[1168, 308], [1168, 289]]], ims3xp168iy: [1146, 349, '', [[1180, 386], [1180, 397]]], imsgti0gnpf: [1421, 629, '1r', [[1310, 649], [1310, 655]]], imrpk4pjcpd: [559, 434, '1', [[631.3, 454], [631.3, 467]]] } };
  function desk(made0, small) {
    var made = Object.assign({}, made0), O = OWN[small ? 'small' : 'big']; Object.keys(O).forEach(function (i) { var q = O[i], m = made[i]; made[i] = [q[0], q[1], m[2], m[3], q[3], q[2]]; });
    var out = {}, H = HAND_D[small ? 'small' : 'big']; Object.keys(made).forEach(function (i) { var t = made[i]; if (!t) return; var d = i in STAY ? STAY[i] : LOOPS.test(t[2]) && i !== 'ims2jva1ff5' || /^(imsgt98wjjc|bdSgPress|imsgti1p0rm|ims3w1cb6jc|ims3w1lj7n6)$/.test(i) ? D : D + (/^(bdAdvPct|=imrpp99kx2y|ims3wm0d0bu|imsgunuyvon|imrmstovyli|imrmsu1bl4r|imrppej8ulo|bdSealInjection)$/.test(i) ? G : R), h = H[i] || {}; t = t.slice(); if (/^(imsgti1p0rm|bdSealInjection|imsgti0gnpf|ims3w1cb6jc|ims3w1lj7n6|ims2jva1ff5)$/.test(i)) { var dy = small ? 16 : 7; t[1] += dy; t[4] = t[4].map(function (q) { return [q[0], q[1] + dy]; }); } t[0] = h.x != null ? h.x : t[0] + d; if (h.y != null) t[1] = h.y; if (h.how != null) t[5] = h.how; t[4] = h.l || (t[4] ? t[4].map(function (q) { return [q[0] + d, q[1]]; }) : t[4]); out[i] = t; }); return out;
  }

  /* THE LOOP WITH THE OLD BOARD'S DISTANCES AGAIN (owner, 2026-12-27: "The primary loop is squished together ... I think we should make it like the old board again and try from there. I also think we should put the more important reactor
   * indications in the space above the reactor."). From ui/diagram/board/pwr_board_data.js, moved by -4, +45: reactor 535 -> 531, pressurizer 795 -> 791, steam generator 960 -> 956, pump 930 -> 926, relief valve 905 -> 901, block valve 810 -> 806,
   * and the relief valves on the right of the pressurizer. Everything right of the loop goes W on; the building's own readings stand at its fans and its spray header, under the roof. ?loop=was: the arrangement before, for the comparison only */
  var W = 70, UP = 48, K = SETS.desk;
  SETS.wide = set(K, { safe: 1, dumpX: 1290, dumpTee: 1236, dumpLow: 6, gap: 38, gov: K.gov + 14, neck: 24, train: [1300, 4, 1, 1], heater: [1342, 42, 36], air: [5, 95], cold: 'pms3yu3x86i', /* the cold leg break: here the stretch right of the reading Cold leg, whose box would hide it */ where: 'systems', strip: { let: 655, chg: 704, chgX: 1146, regen: [1067, 47, 22, 13, 10, 37], vctBot: 704, inj: 738, rhr: 776, high: 20, si: 1040, make: 1435, acid: 743, vct: 1365, vctTop: 625 }, auxUp: 10, towerLow: 18, way: 1, P: 841, sg: 956, let: 25, letThin: 1, pump: 73, t: { acc: 716, spray: 787, si: 895, chg: 925, rhr: 866 }, neckCut: UP, riser: 60, cw: A.cw - UP, row: A.row - 20, ws: 1, inv: 1100, hx: K.hx + W, ax: K.ax + W, feedX: K.feedX + W, exh: K.exh + W, feed: K.feed + W, x1: K.x1 + W, right: K.right + W, /* a high round roof: it passes under the switch in the corner and over everything inside, and the valves to air stand outside it */ porvDown: 6, wall: [526, 1118, 200, 192, 0.83, 0.7 /* its left shoulder: lower, past the switch in the corner */], notch: [847.5, 716], ring: [748, 243.6, 46], /* the fans in a row over the spray header (owner, 2026-12-27) */ fans: [[712, 227], [736, 227], [760, 227], [784, 227]] });
  /* THE STEAM LINE right of the building, by hand (owner, 2026-12-28: "The indications around the turbine area are a bit messy. How can we clean that area up?"). One row over the pipe, name over value, each over its own part: steam flow, safety valve, governor, speed,
   * output. Steam flow counts everything that leaves the steam generator, so its line ends before the first branch. Under the pipe: steam valve. The two valves that let steam off, to air and the dump, have theirs under them; the vacuum at the condenser's lower left. how: c = x is its middle, r = x is its right edge */
  var STEAM = {
    big: { bdAdvPct: [1170, 397, 'c', null], '=pvSgSafe': [1171.6, 200.6, 'k', null], imrppej8ulo: [1301.6, 200.6, 'c', null], bdTurbRpm: [1454.6, 200.6, 'r', null], imrppeh5hkb: [1507.6, 202.7, 'c', [[1507, 242], [1507, 268]]], '=imrpp99kx2y': [1222.3, 305.5, 'r', null], ims3wm0d0bu: [1138, 200.6, 'r', [[1116, 230], [1116, 276]]], imsgunuyvon: [1286, 402, 'c', null], ims3xp168iy: [1391, 454.5, 'r', null] },
    /* a small window: larger type, the main readings only. Steam flow is too wide there for the room under the pipe: it stands in the row, and the governor's opening under the governor. The safety valve is drawn without a word: the alarm list says it */
    small: { bdAdvPct: [1173.6, 398.5, 'c', null], imrppej8ulo: [1324, 303, 'r', null], bdTurbRpm: [1457, 202, 'r', null], imrppeh5hkb: [1514, 206, 'c', [[1514, 247], [1514, 274]]], '=imrpp99kx2y': [1223, 306.4, 'r', null], ims3wm0d0bu: [1137, 202.6, 'kr', [[1116, 243], [1116, 276]]], imsgunuyvon: [1290.8, 402.6, 'c', null], ims3xp168iy: [1393, 454.5, 'r', null] }
  };
  var LOOP = { imrmstovyli: [1133, 560.6, '', null], imrmsu1bl4r: [1133, 596.6, '', null], imrqrouhrdr: [1470, 514, '', null], imrsgkz4lq0: [1280, 584.8, '1', [[1335, 581], [1335, 554]]],    // the readings of the loop, by hand: x, y, how, line. Those right of the loop go W with their machines
    imrr4fnxhlc: [710, 525, '', [[737, 565], [737, 578]]], imrr4g29a7c: [745, 639.6, '', [[772, 633], [772, 626]]], imsgteavgid: [939.2, 667.1, '', [[994, 661], [994, 648]]], imsgt6qmdgx: [886, 366, '', [[883, 371], [846, 371], [846, 352]]],
    ims5gq44zgr: [886, 406, '', [[883, 431], [852, 431]]], ims5gprvl7n: [886, 452, '', [[883, 477], [852, 477]]], bdPrtPress: [951.2, 273.2, '', [[949, 296], [937, 296]]], imrsgch20pv: [953.2, 254.8, '1', [[950, 270], [945.4, 275], [945.4, 283], [903, 283]]], ims2jf7fv7m: [928, 236.2, '1', null] /* the three of the relief line one under the other, each beside its part; the roof over them belongs to the containment (owner, 2026-12-28) */,
    bdSafetyStatus: [881, 328, '', [[880, 326], [880, 314]]], imrppyp0wfo: [769.8, 718.5, '', null], imrpq0n2ujv: [769.8, 757, '', null], imsgti0gnpf: [1134, 633.4, '1', [[1150, 650], [1150, 656]]], imsgti1p0rm: [1180, 690.5, '1', [[1176, 699], [1159, 706]]], ims3w1cb6jc: [1086, 748.4, '1', null], ims3w1lj7n6: [1087.5, 765.8, '1', null], bdSealInjection: [1176, 730.6, '1', null] /* beside the pump that sends it, under its pipe */, ims2jva1ff5: [1136, 665.5, '1', [[1150, 663], [1150, 656]]], bdCtmtPress: [802, 217.6, '1', null], imrpk4pjcpd: 0, imro6qutiht: 0
  }, HALL_S = { imrqrouhrdr: [0, 1.5], ims3xp168iy: [-39, 6, null, -16], imrppeh5hkb: [25.5, 4.4]},   // the same where the type is larger
  HALL = { imrppeh5hkb: [4, 0] /* the word "to 100" of a load change still fits beside it */, ims3xp168iy: [-32, 3.8, null, -20], imrsgkz4lq0: [9, 0, null, 3] }, LOOP_S = { imrmstovyli: [1133, 561.5, '', null], imrmsu1bl4r: [1133, 594.5, '', null], imrqrouhrdr: [1470, 514, '', null], imrsgkz4lq0: [1270, 584.8, '1', [[1335, 580], [1335, 554]]], ims2jf7fv7m: [803, 209, '', null], imrsgch20pv: [884.5, 225, '1', [[949.4, 246], [949.4, 283], [903, 283]]], bdPrtPress: [951, 247, '', [[958, 289], [958, 308], [941, 308]]], imsgt6qmdgx: [886, 369, '', null], ims5gq44zgr: [886, 409.5, '', null], bdCtmtPress: [683, 258, '', null], imsgteavgid: [940.6, 672, '1', [[994, 661], [994, 648]]], ims3w1lj7n6: [1083, 761.1, '1', null], imrppyp0wfo: [768, 711, '', [[766, 740], [761, 740]]], imrpq0n2ujv: [768, 752, '', [[766, 778], [761, 778]]], imsgti0gnpf: [1142, 630, '1', [[1150, 651], [1150, 656]]], ims3w1cb6jc: [1083, 746.2, '1', null], bdSealInjection: [1183, 728.9, '1', null], imsgti1p0rm: [1188, 691.8, '1', [[1184, 703], [1159, 706]]], ims2jva1ff5: [1145, 668, '1', [[1150, 665], [1150, 656]]], imrr4fnxhlc: [704.6, 494, '', [[737, 535], [737, 578]]], imrr4g29a7c: [744.6, 643, '', [[772, 635], [772, 626]]] };
  function wide(made, small) {
    var t = desk(made, small), out = {}; Object.keys(t).forEach(function (i) { var q = t[i], v = STEAM[small ? 'small' : 'big'][i], h = v || small && LOOP_S[i] || LOOP[i]; if (h === 0 || !q) return; q = q.slice(); if (h) { out[i] = [h[0], h[1], q[2], q[3], h[3], v ? h[2] : READS[i][2] + h[2], 1]; return; }
      var d = /^(imsgt98wjjc|bdSgPress)$/.test(i) ? SETS.wide.sg - K.sg : W, m = (small ? HALL_S : HALL)[i]; q[0] += d + (m ? m[0] : 0); if (m) { q[1] += m[1]; if (m[2] != null) q[5] = READS[i][2] + m[2]; if (m[4]) { q[4] = null; out[i] = q; return; } } if (q[4]) q[4] = q[4].map(function (p) { return [p[0] + d + (m && m[3] || 0), p[1]]; }); if (/^(bdTurbRpm|imrppeh5hkb)$/.test(i) && !h) { q[0] -= SETS.wide.neck; if (q[4]) q[4] = q[4].map(function (p) { return [p[0] - SETS.wide.neck, p[1]]; }); } if (/^(ims3xp168iy|imrqrouhrdr|imrsgkz4lq0)$/.test(i) && !h) { var dy = i === 'ims3xp168iy' ? UP : 20; q[1] -= dy; if (q[4]) q[4] = q[4].map(function (p) { return [p[0], p[1] - dy]; }); } /* with the condenser */ out[i] = q; }); var sv = STEAM[small ? 'small' : 'big']['=pvSgSafe']; if (sv) out['=pvSgSafe'] = [sv[0], sv[1], 'secondary', 0, sv[3], sv[2], 1]; return out;
  }
  var NOTCH = !/[?&]notch=0\b/.test((globalThis.location || {}).search || '');   // the cut corner; &notch=0: the outline without it, for the comparison only
  var WAS = /[?&]loop=was\b/.test((globalThis.location || {}).search || '');

  function build(o, small) {
    if (!o || typeof o === 'string') o = SETS[o] || SETS[PICK];
    if (small && o === SETS.wide) o = set(o, { air: [5, 98], dumpLow: 3, wall: [526, 1114.8, 202, 190, 0.72, 0.74], train: [1300, 4, 1, 1], strip: set(o.strip, { make: 1480, vct: 1406, vw: 72, vctTop: 626, regen: [1070, 41, 22, 13, 9, 32] }) /* its longest word, ISOLATED, reaches 1385 there */ });
    if (small && o === SETS.desk) o = set(o, { iy: A.iy + 16, t: { spray: 738, acc: 730, si: 828, chg: 842 } });   // its type is larger against the pipes: more room between pump and charging line
    var L = RD.PhoneLayout.sheet(); L.flip = {}; L.small = !!small;
    L.put = function (id, x, y, w, h, p, more) { L.at[id] = { x: x, y: y, w: w, h: h, p: p }; L.items.push([id, Object.assign({ left: x, top: y, width: w, height: h, nudge: false, showControls: false }, more)]); };
    loop(L, o); ({ under: under, systems: systems }[o.where] || beside)(L, o); hall(L, o);
    L.wall = typeof o.wall === 'string' ? o.wall.match(/[A-Z]|-?[\d.]+/g).map(function (x) { return isNaN(x) ? x : +x; }) : dome(o.wall[0], o.wall[1], o.wall[2], o.floor, o.wall[3], o.wall[4], NOTCH && o.notch, o.wall[5]);
    L.o = o; L.floor = o.floor; L.small = !!small; L.top = 204;
    L.jets = jets(L); 
    L.items.forEach(function (q) { if (L.flip[q[0]] && q[1].ports) q[1].turned = true; });
    L.parts = parts(L); L.ways = L.pipes.map(function (p) { return [p[0]].concat([end(L, p[1])], p[5], [end(L, p[2])]); }); return L;
  }
  function end(L, e) { return typeof e === 'string' ? L.xy(e) : [e.x, e.y]; }
  /* the room a full-size leak takes, from its hole: x0, y0, x1, y1. No reading and no name stands there (tools/board_card_outlines.js, test/verify_card_leaks_ui.js). */
  function jets(L) {
    function mid(id) { var p = L.pipes.filter(function (q) { return q[0] === id; })[0], a = end(L, p[1]), b = p[5][0] || end(L, p[2]); return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; }
    function box(x, y, l, t, r, b) { return [x + l, y + t, x + r, y + b]; }
    var c = mid(L.o.cold || 'pms3x37ze9p'), o = mid('pmsgu7mar1c'), s = L.at.steamGenerator.p['steam-out'], p = L.at[RCP], k = L.at.condenser, t = L.at[TANK];
    return { 'cold-leg': box(c[0], c[1], -10, 8, 10, 50), 'steam-out': L.o.hand && !L.o.even ? box(o[0], o[1], -4, -78, 48, -8) : L.o.neck && L.o.dumpX ? box(o[0], o[1], -14, L.small ? -44 : -72, 14, -8) : box(o[0], o[1], -20, 8, 10, 78), 'steam-in': L.o.air ? box(s[0], s[1] - 13, -56, -10, -6, 26) : box(s[0], s[1] - 13, -92, -24, -6, 24), seal: box(p.x + p.w / 2, p.y + p.h / 2, 0, -34, 34, 0), air: L.o.neck ? box(k.x + k.w * 0.353, k.y + k.h * 0.462, -40, -12, 0, 12) : box(k.x + k.w * 0.667, k.y + 8, -12, -40, 12, 0), disc: box(L.flip[TANK] ? t.x + 14 : t.x + 36, t.y, -14, -38, 14, 0) };
  }
  /* id -> [system, x, y, w, h] of what is drawn, and the two vessels as outlines */
  function parts(L) {
    var out = {}; Object.keys(BODY).forEach(function (i) { if (!L.at[i]) return; var a = L.at[i], b = i === DUMP && L.o.dumpX ? LYING : i === ADV && L.o.air ? VENT : i === POL && L.o.train ? BEDS : BODY[i], kx = b[1] ? a.w / b[1] : 1, ky = b[2] ? a.h / b[2] : 1, w = b[5] * kx || a.w, h = b[6] * ky || a.h, x = b[3] * kx; if (i === 'condenser' && (L.o.neck || L.o.slim)) { x += 50.5 * kx; w -= 50.5 * kx; h -= 4 * ky; } if (L.flip[i]) x = a.w - x - w; out[i] = [b[0], a.x + x, a.y + b[4] * ky, w, h]; });
    function poly(i, p) { var a = L.at[i], f = L.flip[i]; return p.map(function (v, n) { return n % 2 ? a.y + v : a.x + (f ? a.w - v : v); }); }
    L.poly = { primary: [poly('reactorVessel', RV), poly('steamGenerator', BOWL)], secondary: [poly('steamGenerator', SHELL)] }; L.whose = WHOSE; return out;
  }
  /* WHERE A LEAK STANDS ON THIS BOARD (ui/diagram/board/pwr_failart.js `at`): a pipe or a part, so it goes with them. Five differ from today's board,
   * whose pipes and readings stand otherwise. */
  var LEAKS = {
    'cold-leg': [{ pipe: 'pms3x37ze9p', frac: 0.5, L: 40 }], 'steam-in': [{ pipe: 'pmsgu7y5cn4', dist: 4, angle: 180, L: 80 }], air: [{ item: 'condenser', x: WAS ? 441 : 331, y: WAS ? 190 : 266, angle: WAS ? null : 180 }], 'steam-out': [{ pipe: 'pmsgu7mar1c', frac: 0.5, angle: WAS ? 90 : -90, L: 56 }] /* straight up between the safety valve's and the governor's reading: under the pipe stand the dump's pipe and two readings (2026-12-28) */,
    'cold-water': [{ branch: 'pms3l178g39', loop: ['pmColdSpray', 'pms3yu3x86i', 'pms3x37ze9p'] }]
  };
  /* Where each reading is measured: id: [system, always there, how, a part or pipe, x, y as fractions of what is drawn of it, a sample]. For a pipe: which of its
   * stretches, and how far along it. how as in board_cards.js TAGS; i = it stands inside its part. */
  var READS = {
    imrr4fnxhlc: ['primary', 1, '', 'pms2ktktnan', 0, 0.4, '610 F'], imrr4g29a7c: ['primary', 1, '', '@cold', 0, 0.5, '551 F'], imsgteavgid: ['primary', 1, '', RCP, 0.4, 0.75, '100 %'], imsgt6qmdgx: ['primary', 1, '', 'pms3ytzwwqw', 1, 0.05, '100 %'], ims5gq44zgr: ['primary', 0, '', 'pressurizer', 0.5, 0.45, '652 F'], ims5gprvl7n: ['primary', 1, '', 'pressurizer', 0.5, 0.72, '100 %'],
    bdPrtPress: ['primary', 0, '', TANK, 0.4, 0.7, '3 psig'], bdSafetyStatus: ['primary', 0, 'v', 'pmSafetyDisch', 0, 0.3, 'SHUT'], ims2jf7fv7m: ['primary', 0, 'v', 'porv', 0.6, 0.3, 'CLOSED'], imrsgch20pv: ['primary', 0, '', 'pms3tdwi5n9', 0, 0.5, '122 F'],
    imsgt98wjjc: ['secondary', 1, 'rni', 'steamGenerator', 0, 40.5, '522 F'], bdSgPress: ['secondary', 1, 'rni', 'steamGenerator', 0, 61.5, '1025 psi'], ims3wm0d0bu: ['secondary', 1, '', 'pmsgu7y5cn4', 1, 0.5, '1000 gpm'], bdAdvPct: ['secondary', 0, 'v', ADV, 0.5, 0.4, '100 %'], '=imrpp99kx2y': ['secondary', 0, 's', MSIV, 0.5, 0.7, 'Open'], '=pvSgSafe': ['secondary', 0, '1', 'pvSgSafe', 0.5, 0.3, 'Open'], imsgunuyvon: ['secondary', 0, 'vk', DUMP, 0.5, 0.5, '100 %'],
    imrsgkz4lq0: ['secondary', 1, '', 'pmrr0ustj2z', 0, 0.5, '1000 gpm'], imrqrouhrdr: ['secondary', 0, '', POL, 0.7, 0.4, 'IN SERVICE'], imrmstovyli: ['secondary', 1, '', AFW, 0.5, 0.6, '400 gpm'], imrmsu1bl4r: ['secondary', 0, '', AFW, 0.6, 0.6, '1300 psi'],
    imrppej8ulo: ['turbine', 0, '', GOV, 0.5, 0.4, '100 %'], bdTurbRpm: ['turbine', 1, '', 'turbineGenerator', 0.45, 0.4, '1800 rpm'], ims3xp168iy: ['turbine', 1, '', 'condenser', 0.5, 0.6, '28 inHg'],
    imsgti1p0rm: ['inventory', 1, '', 'pms3l178g39', 0, 0.12, '100 gpm'], bdSealInjection: ['inventory', 0, '', CHG, 0.5, 0.5, '5 gpm'], imsgti0gnpf: ['inventory', 1, '', 'pms3l18h7og', 1, 0.35, '12 gpm'], ims3w1cb6jc: ['inventory', 1, '', 'pms3ytv6lm2', 0, 0.12, '1000 gpm'], ims3w1lj7n6: ['inventory', 0, '', 'pms3ytv6lm2', 0, 0.12, '1400 psi'],
    imrppyp0wfo: ['inventory', 0, '', ACC, 0.5, 0.35, '665 psi'], imrpq0n2ujv: ['inventory', 0, '', ACC, 0.5, 0.7, '100 %'], bdCtmtPress: ['containment', 1, '', 'bldg', 0.1, 0.1, '0.0 psig'], ims2jva1ff5: ['reactor', 1, '1', 'pms3l18h7og', 1, 0.8, '613 ppm'], imrpk4pjcpd: ['reactor', 1, '', 'reactorVessel', 0.4, 0.1, '606/627'], imrppeh5hkb: ['turbine', 1, '1', 'turbineGenerator', 0.8, 0.3, '100 MW'],
    imro6qutiht: ['reactor', 0, '', 'reactorVessel', 0.3, 0.75, '5e5 cps']
  };
  if (!WAS) { READS.ims3w1lj7n6[3] = READS.ims3w1cb6jc[3] = SI; READS.imsgti1p0rm[3] = CHG; }   // these stand beside their pumps
  RD.BoardLayout = { roundSteam: ROUND_STEAM, READS: READS, LEAKS: LEAKS, box: BODY, build: build, SETS: SETS, NOW: WAS ? 'desk' : 'wide', desk: WAS ? desk : wide, WIDER: D + R + (WAS ? 0 : W), PICK: PICK, set: set, base: A, made: {} };
})();
