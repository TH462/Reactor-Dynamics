/* RD.BoardLayout: where everything stands on the card board (?board=cards), in one place: parts, pipes, the building, the names, the cards.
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
  var X0 = 522, X1 = 1456, Y1 = 792;
  /* What each drawing really covers inside its box, as fractions of the size in ART (x, y, w, h), and the system it belongs to. */
  var BODY = { pressurizer: ['primary', 108, 231, 21, 95, 59, 217], porv: ['primary', 30, 65, -12, 22, 52, 28], imrsi2svtgn: ['primary', 50, 35, 0, 0, 50, 34], bdSafetyValve: ['primary', 18, 40, 0, 4, 18, 36], imrppb3kuav: ['primary', 40, 40, 3, 2, 34, 36], imrobpq4a70: ['primary', 80, 52, 2, 2, 78, 48],
    imrpp99kx2y: ['secondary', 56, 56, 1, 9, 54, 45], imsgu6qi776: ['secondary', 40, 36, 9, 2, 28, 34], imrprmm4u5q: ['secondary', 56, 56, 8, 2, 48, 52], imrpp2g2m8k: ['secondary', 40, 40, 4, 2, 32, 36], ims2k81zwi8: ['secondary', 92, 54, 2, 6, 86, 44], imrobph7xrq: ['secondary', 60, 60, 6, 4, 50, 52], imrqvzbd9hd: ['secondary', 60, 60, 5, 4, 50, 52], imrqrnclhn: ['secondary', 138, 87, 34, 8, 92, 48],
    imrr45syy4v: ['turbine', 56, 56, 4, 3, 48, 48], turbineGenerator: ['turbine', 165, 90, 7, 2, 158, 66], condenser: ['turbine', 168, 107, 8, 9, 152, 90], coolingTower: ['turbine', 90, 145, 5, 30, 76, 100],
    imrppx5n1ay: ['inventory', 60, 69, 12, 0, 44, 67], imrppxt2aqd: ['inventory', 40, 40, 3, 2, 34, 36], ims3vqox0fc: ['inventory', 90, 0, 0, 0, 90, 0], imrobnzlha1: ['inventory', 40, 44, 2, 4, 36, 36], imrqp87ueqb: ['inventory', 40, 44, 2, 4, 36, 36], imrmsjta95r: ['inventory', 0, 0, 0, 0, 0, 0] };
  var RV = [50, 44, 127, 44, 133, 88, 155, 111, 166, 123, 166, 321, 130, 348, 90, 353, 50, 348, 21, 321, 21, 123, 25, 111, 45, 88], BOWL = [34, 261, 139, 261, 135, 290, 112, 313, 86, 318, 60, 313, 38, 290], SHELL = [26, 57, 45, 30, 86, 6, 126, 30, 145, 57, 145, 181, 139, 200, 139, 252, 33, 252, 33, 200, 26, 181];
  var WHOSE = {}; 'pms2ktktnan pms2ktjq4ma pms2kovvgnh pms2kozvu94 pms2kp1148p pms3yu50gqp pmColdSpray pms3yu3x86i pms3x37ze9p pms2kupl3b2 pms3ytzwwqw pms3tcop5ni pms3tda86bw pms3tdwi5n9 pmSafetyDisch'.split(' ').forEach(function (i) { WHOSE[i] = 'primary'; });
  'pmsgu7y5cn4 pmsgu7yzs7q pmsgu7mar1c pmsgu156z57 pmsgu16h63l pmrr0u9nib3 pms31qjbqhy pms31qm4iqh pms31ro0qi0 pms3kx59u4x pmrr0uryodr pmrr0ustj2z pms2ihy5skm'.split(' ').forEach(function (i) { WHOSE[i] = 'secondary'; });
  'pmrr499yfkb pmrr14xbt2h pms3l83etan pms3l89l83h'.split(' ').forEach(function (i) { WHOSE[i] = 'turbine'; });
  'pms3x3czo4r pms3l053p3x pms3x1rbkod pms3ytv6lm2 pms3l178g39 pms3x29yoq0 pms3x28fhhm pms3xe4ia7n pms3l18h7og'.split(' ').forEach(function (i) { WHOSE[i] = 'inventory'; });

  function side(L, id, x, y, w, h, ports, flip) {   // a tank whose pipes leave on its side (flip: on its left)
    var p = {}; ports.forEach(function (q) { p['~' + q[0]] = [flip ? x : x + w, y + q[1]]; });
    L.put(id, x, y, w, h, p, { bare: true, title: '', ports: ports.map(function (q) { return { id: q[0], edge: 'right', off: q[1], size: 'small', out: true, phase: 'water', temp: 60 }; }) }); if (flip) L.flip[id] = 1;
  }
  /* The valves on the pressurizer. way 1: they stand to its right, -1: to its left, over the reactor. */
  function relief(L, P, hot, way) {
    var X = function (d) { return P + way * d; }, f = way < 0; if (f) L.flip.pressurizer = L.flip.porv = L.flip[SAFE] = L.flip[TANK] = 1;
    L.art('pressurizer', f ? P - 58 : P - 50, hot - 342, 1, { reliefDx: 30.5 }, f);
    L.valve(BLOCK, X(-15), hot - 290, 40, 'v'); L.art('porv', f ? P - 90 : P + 60, hot - 350, 1, null, f); L.art(SAFE, f ? P - 22 : P + 4, hot - 297, 1, null, f);
    L.art(TANK, f ? P - 98 : P + 48, hot - 275, 1, { title: '', portOff: 9, safetyPortY: 9 }, f);
    L.pipe('pms3tcop5ni', 'porv/in', BLOCK + '/a', 'water', 'small', 'h'); L.pipe('pms3tda86bw', BLOCK + '/b', 'pressurizer/pressure-tap', 'steam', 'small');
    L.pipe('pms3tdwi5n9', 'porv/out', TANK + '/in', 'water', 'small'); L.pipe('pmSafetyDisch', SAFE + '/out', TANK + '/safety', 'steam', 'small');
  }
  /* The loop. P, SG: the pressurizer's middle and the steam generator's left edge. t: where the branches join the cold leg. */
  function loop(L, o) {
    var hot = o.hot, cold = hot + 40, out = o.sg + 111, p = out - 101, t = o.t;
    L.art('reactorVessel', o.rx, hot - 161); L.art('steamGenerator', o.sg, hot - 290); relief(L, o.P, hot, o.way);
    L.tee(T_SURGE, o.P, hot, 'up'); L.pump(RCP, p, cold + 15, 'large', 0, 180, true); L.tee(T_LET, out - 31, cold + 15, 'down');
    L.thin(T_ACC, t.acc, cold, 'down'); L.thin(T_SI, t.si, cold, 'down'); L.thin(T_CHG, t.chg, cold, 'down'); L.thin(T_SPRAY, t.spray, cold, 'up');
    L.pipe('pms2kupl3b2', T_SURGE + '/c', 'pressurizer/surge', 'water', 'medium'); L.pipe('pms2ktktnan', T_SURGE + '/a', 'reactorVessel/hot-out', 'water', 'large'); L.pipe('pms2ktjq4ma', 'steamGenerator/hot-in', T_SURGE + '/b', 'water', 'large');
    L.pipe('pms2kovvgnh', 'steamGenerator/cold-out', T_LET + '/b', 'water', 'large', 'v'); L.pipe('pms2kozvu94', T_LET + '/a', RCP + '/suction', 'water', 'large');
    /* the cold leg from the pump to the vessel: its four branches, in whatever order they stand */
    var row = [[T_ACC, t.acc], [T_SI, t.si], [T_CHG, t.chg], [T_SPRAY, t.spray]].sort(function (a, b) { return a[1] - b[1]; }), ids = ['pms3x37ze9p', 'pms3yu3x86i', 'pmColdSpray', 'pms3yu50gqp', 'pms2kp1148p'];
    ids.forEach(function (id, i) { L.pipe(id, i < 4 ? row[i][0] + '/a' : RCP + '/discharge', i ? row[i - 1][0] + '/b' : 'reactorVessel/cold-in', 'water', 'large'); });
    L.pipe('pms3ytzwwqw', 'pressurizer/spray-in', T_SPRAY + '/c', 'water', 'small', 'h');
    L.valve(ACCV, t.acc, cold + 66, 40, 'v'); if (o.accLeft) L.acc(t.acc - 52, o.floor - 78); else { L.acc(t.acc - 8, o.floor - 78); L.flip[ACC] = 1; L.at[ACC].p['~ptmrqtduj11d'][0] = t.acc; }
    L.pipe('pms3x3czo4r', ACCV + '/a', T_ACC + '/c', 'water', 'small'); L.pipe('pms3l053p3x', ACC + '/~ptmrqtduj11d', ACCV + '/b', 'water', 'small', 'v');
  }
  /* Charging, letdown and emergency injection beside the building, their lines one above the other through its wall: letdown, charging, injection. */
  function beside(L, o) {
    var y = o.iy || o.hot + 78, x = o.inv, Y1 = o.y1 || 792;   // y: the letdown line
    L.pump(CHG, x, y + 40, 'small', 0, 180, true); L.pump(SI, x, y + 92, 'small', 0, 180, true); L.thin(T_MIX, x + 40, y + 40, 'down'); L.at[T_MIX].p.c[1] = y + 48; L.items[L.items.length - 1][1] = { left: x + 32, top: y + 32, width: 16, height: 16, nudge: false, showControls: false, teeOrient: 'down' };
    side(L, RWST, x + 60, y + 56, 90, Y1 - 4 - y - 56, [['ptms3x17rrim', 36], ['ptms3x1d13ra', 12]], true); L.vct(x + 162, y + 56, o.vw || 140, Y1 - 4 - y - 56);
    L.pipe('pms3l178g39', CHG + '/discharge', T_CHG + '/c', 'water', 'small', 'h'); L.pipe('pms3ytv6lm2', SI + '/discharge', T_SI + '/c', 'water', 'small', 'h'); L.pipe('pms3x29yoq0', T_MIX + '/a', CHG + '/suction', 'water', 'small');
    L.pipe('pms3x1rbkod', RWST + '/~ptms3x17rrim', SI + '/suction', 'water', 'small'); L.pipe('pms3xe4ia7n', RWST + '/~ptms3x1d13ra', T_MIX + '/c', 'water', 'small', 'h');
    L.pipe('pms3x28fhhm', VCT + '/~ptmrqtdq8ikl', T_MIX + '/b', 'water', 'small', 'v'); L.pipe('pms3l18h7og', VCT + '/~ptmrqtds2bn9', T_LET + '/c', 'water', 'small', 'v', [y]);
  }
  /* The same under the loop, each pump under the place its water enters. */
  function under(L, o) {
    var c = o.hot + 40, t = o.t, si = t.si + 12, ch = t.chg + 12, top = c + 82;
    L.pump(SI, si, c + 45, 'small', 90, 270); L.pump(CHG, ch, c + 45, 'small', 90, 270); L.stand(T_MIX, ch, c + 88); side(L, RWST, si - 46, top, 90, Y1 - 4 - top, [['ptms3x17rrim', 0], ['ptms3x1d13ra', 8]]); var r = L.items[L.items.length - 1][1]; r.ports[0].edge = 'top'; r.ports[0].off = 46; L.at[RWST].p['~ptms3x17rrim'] = [si, top];
    L.vct(ch - 8, c + 108, o.vw || 170, Y1 - 4 - c - 108); L.pipe('pms3l178g39', CHG + '/discharge', T_CHG + '/c', 'water', 'small'); L.pipe('pms3ytv6lm2', SI + '/discharge', T_SI + '/c', 'water', 'small'); L.pipe('pms3x29yoq0', T_MIX + '/a', CHG + '/suction', 'water', 'small');
    L.pipe('pms3x1rbkod', RWST + '/~ptms3x17rrim', SI + '/suction', 'water', 'small'); L.pipe('pms3xe4ia7n', RWST + '/~ptms3x1d13ra', T_MIX + '/c', 'water', 'small', 'h'); L.pipe('pms3x28fhhm', VCT + '/~ptmrqtdq8ikl', T_MIX + '/b', 'water', 'small'); L.pipe('pms3l18h7og', VCT + '/~ptmrqtds2bn9', T_LET + '/c', 'water', 'small', 'v', [c + 94]);
  }
  /* Steam out along the top, the turbine over its condenser, the feedwater back along the middle. */
  function hall(L, o) {
    var s = o.hot - 308, x = o.hx, ts = o.ts, cs = o.cs, S = function (id, a, b, f, t) { L.pipe(id, a, b, 'steam', 'medium', f, t); }, F = function (id, a, b, f, t) { L.pipe(id, a, b, 'water', 'medium', f, t); };
    L.tee(T_ADV, x, s, 'up', 22); L.art(ADV, x - 24, s - 47); L.valve(MSIV, x + 47, s, 56, 'h'); L.tee(T_DUMP, x + 94, s, 'down', 22); L.valve(GOV, x + 146, s, 56, 'h'); L.valve(DUMP, x + 94, s + 48, 56, 'v');
    L.art('turbineGenerator', x + 184, s - 27 * ts, ts); var ex = L.at.turbineGenerator.p['exhaust-out'], cx = ex[0] - 148 * cs - (o.cdx || 0), cy = s + 27 * ts + (o.cy || 50); L.art('condenser', cx, cy, cs);
    var r = L.at.condenser.p; L.art('coolingTower', Math.min(X1 - 92 * o.ws, r['cw-return'][0] + 10), r['cw-return'][1] - 56 * o.ws, o.ws);
    var co = r['condensate-out'], fw = L.at.steamGenerator.p['fw-in'], pc = co[1] + 42; L.pump(COND, co[0], pc, 'medium', 270, 90, true); L.pump(FEED, co[0] - 70, pc, 'medium', 90, 180);
    L.put(POL, co[0] - 109, pc + 34, 138, 87, { '~ptmrqted2hiw': [co[0] - 70, pc + 34], '~ptmrqteexd9e': [co[0] - 18, pc + 34] });
    var ax = o.ax || x + 24; L.tee(T_AFW, ax, fw[1], 'down', 22); L.valve(AFWV, ax, fw[1] + 48, 40, 'v'); L.afw(ax - 28, fw[1] + 86);
    S('pmsgu7y5cn4', 'steamGenerator/steam-out', T_ADV + '/a', 'v', [s]); S('pmsgu7yzs7q', T_ADV + '/b', MSIV + '/a'); S('pmsgu7mar1c', MSIV + '/b', T_DUMP + '/a'); S('pmsgu156z57', T_DUMP + '/b', GOV + '/a'); S('pmrr499yfkb', GOV + '/b', 'turbineGenerator/steam-in'); S('pmsgu16h63l', T_DUMP + '/c', DUMP + '/a');
    S('pmrr0u9nib3', DUMP + '/b', 'condenser/bypass-in', 'v'); S('pmrr14xbt2h', 'turbineGenerator/exhaust-out', 'condenser/steam-in', o.cdx ? 'v' : '', o.cdx ? [ex[1] + 14] : null); F('pms2ihy5skm', 'condenser/condensate-out', COND + '/suction'); F('pmrr0uryodr', COND + '/discharge', POL + '/~ptmrqteexd9e'); F('pmrr0ustj2z', POL + '/~ptmrqted2hiw', FEED + '/suction');
    F('pms31qm4iqh', FEED + '/discharge', T_AFW + '/b', 'h', [ax + 44]); F('pms31qjbqhy', T_AFW + '/a', 'steamGenerator/fw-in'); L.pipe('pms31ro0qi0', AFWV + '/a', T_AFW + '/c', 'water', 'small'); L.pipe('pms3kx59u4x', AFW + '/~ptmrqtdx1sos', AFWV + '/b', 'water', 'small');
    L.pipe('pms3l83etan', 'condenser/cw-supply', 'coolingTower/cold-out', 'water', 'small'); L.pipe('pms3l89l83h', 'condenser/cw-return', 'coolingTower/hot-in', 'water', 'small');
  }
  /* One round-topped building with a flat floor. */
  function dome(x0, x1, top, floor, rise) { var m = (x0 + x1) / 2, k = 0.552, a = (x1 - x0) / 2, s = top + rise; return ['M', x0 + 14, floor, 'Q', x0, floor, x0, floor - 14, 'V', s, 'C', x0, s - rise * k, m - a * k, top, m, top, 'C', m + a * k, top, x1, s - rise * k, x1, s, 'V', floor - 14, 'Q', x1, floor, x1 - 14, floor, 'Z']; }

  /* cards: strip = the three always open controls and Reactor startup in one row under the readings; corner = rods over the reactor, the rest bottom right */
  function cards(kind, small) {
    if (kind === 'corner') return { rods: [530, 118, 248, 192], reactor: [530, 316, 248, 48], boron: [1056, 692, 194, 100], load: [1258, 692, 198, 100] };
    if (kind === 'column') return { rods: [524, 118, 210, 260], reactor: [524, 386, 210, 60], boron: [524, 456, 210, 130], load: [524, 596, 210, 130] };
    if (kind === 'bottom') { var b = cards('strip', small); Object.keys(b).forEach(function (k) { b[k][1] = 712; }); return b; }
    return small ? { rods: [524, 118, 532, 80], reactor: [1062, 118, 240, 80], boron: [1308, 118, 262, 80], load: [1576, 118, 262, 80] } : { rods: [524, 118, 402, 80], reactor: [932, 118, 162, 80], boron: [1100, 118, 180, 80], load: [1286, 118, 170, 80] };
  }
  var A = { cards: 'strip', hot: 580, rx: 531, P: 795, way: -1, sg: 885, floor: 790, t: { acc: 718, si: 792, chg: 814, spray: 838 }, inv: 1096, where: 'beside', hx: 1078, ts: 1.18, cs: 1.16, ws: 1.05, cy: 70, wall: [526, 1054, 206, 150], fans: [[566, 346], [586, 346], [606, 346], [626, 346]], names: { primary: [562, 378, '', 84, 112], secondary: [1112, 206, '', 108, 128], turbine: [1262, 206, '', 176, 200], inventory: [1290, 658, '', 142, 124], containment: [530, 208, '', 112, 146] } };
  function set(o, n) { var r = {}, k; for (k in o) r[k] = o[k]; for (k in n) r[k] = n[k]; return r; }
  var SETS = { a: A, b: set(A, { way: 1 }), c: set(A, { mirror: true }) };

  function build(o, small) {
    if (!o || typeof o === 'string') o = SETS[o] || SETS[PICK];
    var L = RD.PhoneLayout.sheet(), M = X0 + X1; L.flip = {};
    L.put = function (id, x, y, w, h, p, more) { L.at[id] = { x: x, y: y, w: w, h: h, p: p }; L.items.push([id, Object.assign({ left: x, top: y, width: w, height: h, nudge: false, showControls: false }, more)]); };
    loop(L, o); (o.where === 'under' ? under : beside)(L, o); hall(L, o);
    L.wall = typeof o.wall === 'string' ? o.wall.match(/[A-Z]|-?[\d.]+/g).map(function (x) { return isNaN(x) ? x : +x; }) : dome(o.wall[0], o.wall[1], o.wall[2], o.floor, o.wall[3]);
    L.names = JSON.parse(JSON.stringify(o.names)); L.cards = cards(o.cards, small); L.strip = o.cards !== 'corner'; L.o = o; L.floor = o.floor; L.small = !!small; L.top = o.cards === 'strip' ? 204 : 118;
    if (o.mirror) mirror(L, M);
    L.items.forEach(function (q) { if (L.flip[q[0]] && q[1].ports) q[1].turned = true; });
    L.parts = parts(L); L.ways = L.pipes.map(function (p) { return [p[0]].concat([end(L, p[1])], p[5], [end(L, p[2])]); }); return L;
  }
  function end(L, e) { return typeof e === 'string' ? L.xy(e) : [e.x, e.y]; }
  function mirror(L, M) {
    Object.keys(L.at).forEach(function (i) { var a = L.at[i]; a.x = M - a.x - a.w; Object.keys(a.p).forEach(function (k) { a.p[k] = [M - a.p[k][0], a.p[k][1]]; }); if (L.flip[i]) delete L.flip[i]; else L.flip[i] = 1; });
    L.items.forEach(function (q) { q[1].left = L.at[q[0]].x; }); L.pipes.forEach(function (p) { p[5] = p[5].map(function (w) { return [M - w[0], w[1]]; }); });
    var odd = 0, c = ''; L.wall = L.wall.map(function (v) { if (typeof v === 'string') { c = v; odd = 0; return v; } if (c === 'V') return v; if (c === 'H') return M - v; return odd++ % 2 ? v : M - v; });
    Object.keys(L.names).forEach(function (k) { L.names[k] = [M - L.names[k][0], L.names[k][1], 'r', L.names[k][3], L.names[k][4]]; });
  }
  /* id -> [system, x, y, w, h] of what is drawn, and the two vessels as outlines */
  function parts(L) {
    var out = {}; Object.keys(BODY).forEach(function (i) { var a = L.at[i], b = BODY[i], kx = b[1] ? a.w / b[1] : 1, ky = b[2] ? a.h / b[2] : 1, w = b[5] * kx || a.w, h = b[6] * ky || a.h, x = b[3] * kx; if (L.flip[i]) x = a.w - x - w; out[i] = [b[0], a.x + x, a.y + b[4] * ky, w, h]; });
    function poly(i, p) { var a = L.at[i], f = L.flip[i]; return p.map(function (v, n) { return n % 2 ? a.y + v : a.x + (f ? a.w - v : v); }); }
    L.poly = { primary: [poly('reactorVessel', RV), poly('steamGenerator', BOWL)], secondary: [poly('steamGenerator', SHELL)] }; L.whose = WHOSE; return out;
  }
  /* Where each reading is measured: id: [system, always there, how, a part or pipe, x, y as fractions of what is drawn of it, a sample]. For a pipe: which of its
   * stretches, and how far along it. how as in board_cards.js TAGS; i = it stands inside its part. */
  var READS = {
    imrr4fnxhlc: ['primary', 1, '', 'pms2ktktnan', 0, 0.4, '610 F'], imrr4g29a7c: ['primary', 1, '1', '@cold', 0, 0.5, '551 F'], imsgteavgid: ['primary', 1, '', RCP, 0.4, 0.75, '100 %'], imsgt6qmdgx: ['primary', 1, '', 'pressurizer', 0.5, 0.08, '0 %'], ims5gq44zgr: ['primary', 0, '', 'pressurizer', 0.5, 0.45, '652 F'], ims5gprvl7n: ['primary', 1, '', 'pressurizer', 0.5, 0.72, '100 %'],
    bdPrtPress: ['primary', 0, '', TANK, 0.4, 0.7, '3 psig'], bdSafetyStatus: ['primary', 0, 'v', SAFE, 0.5, 0.3, 'SHUT'], ims2jf7fv7m: ['primary', 0, 'v', 'porv', 0.6, 0.3, 'CLOSED'], imrsgch20pv: ['primary', 0, '', 'pms3tdwi5n9', 0, 0.5, '122 F'],
    imsgt98wjjc: ['secondary', 1, 'rni', 'steamGenerator', 0, 28, '522 F'], bdSgPress: ['secondary', 1, 'rni', 'steamGenerator', 0, 53, '1025 psi'], ims3wm0d0bu: ['secondary', 1, '', 'pmsgu7y5cn4', 0, 0.55, '1000 gpm'], bdAdvPct: ['secondary', 0, 'v', ADV, 0.5, 0.4, '100 %'], '=imrpp99kx2y': ['secondary', 0, 's', MSIV, 0.5, 0.7, 'Open'], imsgunuyvon: ['secondary', 0, 'vk', DUMP, 0.5, 0.5, '100 %'],
    imrsgkz4lq0: ['secondary', 1, '', 'pms31qjbqhy', 0, 0.5, '1000 gpm'], imrqrouhrdr: ['secondary', 0, '', POL, 0.7, 0.4, 'IN SERVICE'], imrmstovyli: ['secondary', 1, '', AFW, 0.5, 0.6, '400 gpm'], imrmsu1bl4r: ['secondary', 0, '', AFW, 0.6, 0.6, '1300 psi'],
    imrppej8ulo: ['turbine', 0, '', GOV, 0.5, 0.4, '100 %'], bdTurbRpm: ['turbine', 1, '', 'turbineGenerator', 0.45, 0.4, '1800 rpm'], ims3xp168iy: ['turbine', 1, '', 'condenser', 0.5, 0.6, '28 inHg'],
    imsgti1p0rm: ['inventory', 1, '', 'pms3l178g39', 0, 0.12, '100 gpm'], bdSealInjection: ['inventory', 0, '', CHG, 0.5, 0.5, '5 gpm'], imsgti0gnpf: ['inventory', 1, '', 'pms3l18h7og', 1, 0.35, '12 gpm'], ims3w1cb6jc: ['inventory', 1, '', 'pms3ytv6lm2', 0, 0.12, '1000 gpm'], ims3w1lj7n6: ['inventory', 0, '', SI, 0.5, 0.85, '1400 psi'],
    imrppyp0wfo: ['inventory', 0, '', ACC, 0.5, 0.35, '665 psi'], imrpq0n2ujv: ['inventory', 0, '', ACC, 0.5, 0.7, '100 %'], imro6qutiht: ['reactor', 0, '', 'reactorVessel', 0.3, 0.75, '5e5 cps']
  };
  RD.BoardLayout = { READS: READS, box: BODY, build: build, SETS: SETS, PICK: PICK, set: set, base: A, made: {} };
})();
