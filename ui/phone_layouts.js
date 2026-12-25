/* RD.PhoneLayouts: three trial arrangements of the PWR board for a phone held upright, ?phone=a | b | c (owner, 2026-12-24: "if we
 * try a few layouts we could fit everything better and use the available space better"). Data for ui/phone_view.js, which owns the
 * page; without the parameter nothing here is used. Each is a function of the height the diagram has, in board units, so the
 * spare height of a taller phone goes between the parts and never into an empty band.
 *
 * The parts are the desktop board's own items. Five are the phone's: the letdown valve, and the cooldown system's valve, pump, cooler and
 * return. The desktop has them as keys and words on a card, and turns its one injection pump for both jobs. Here the cooldown system is
 * drawn as it runs: hot leg, valve, pump, cooler, cold leg (WTSM 5.1, ML11223A219). The plant's low-pressure injection uses that same
 * pump; both injection flows are drawn at the injection pump, as on the desktop. EXTRA below says what moves the five. */
(function () {
  'use strict';
  var RD = window.RD = window.RD || {};
  /* id: [width, height, {port: [x, y]}] at the size the desktop draws it (measured, RD.PwrBoard.ports()) */
  var ART = {
    reactorVessel: [180, 355, { hot: [160, 161], cold: [160, 201] }], steamGenerator: [149, 324, { 'fw-in': [154, 150], 'steam-out': [86, 0], 'hot-in': [24, 290], 'cold-out': [111, 323] }],
    pressurizer: [108, 231, { 'spray-in': [17, 102], surge: [50, 309], 'pressure-tap': [36.6, 84], safety: [65, 84] }], turbineGenerator: [165, 90, { 'steam-in': [-2, 27], 'exhaust-out': [84, 66] }],
    condenser: [168, 107, { 'steam-in': [148, 9], 'bypass-in': [8, 31], 'cw-return': [160, 36], 'cw-supply': [160, 59], 'condensate-out': [122, 98] }],
    coolingTower: [90, 145, { 'hot-in': [25, 56], 'cold-out': [7, 118] }], porv: [30, 65, { 'in': [-16, 35], out: [-3, 49] }], bdSafetyValve: [18, 40, { 'in': [11, 39], out: [19, 31] }],
    imrsi2svtgn: [50, 35, { 'in': [9, 0], safety: [0, 9] }], imsgu6qi776: [40, 36, { 'in': [24, 36] }]
  };
  var RCP = 'imrobpq4a70', FEED = 'imrobph7xrq', COND = 'imrqvzbd9hd', SI = 'imrobnzlha1', CHG = 'imrqp87ueqb', MSIV = 'imrpp99kx2y', GOV = 'imrr45syy4v', DUMP = 'imrprmm4u5q', ADV = 'imsgu6qi776',
    BLOCK = 'imrppb3kuav', ACCV = 'imrppxt2aqd', AFWV = 'imrpp2g2m8k', RWST = 'ims3vqox0fc', VCT = 'imrmsjta95r', ACC = 'imrppx5n1ay', AFW = 'ims2k81zwi8', POL = 'imrqrnclhn', TANK = 'imrsi2svtgn',
    T_SURGE = 'ims2kt7fu64', T_LET = 'ims2k3q7ehq', T_CHG = 'ims2k1rhzh3', T_SPRAY = 'bdSprayTee', T_SI = 'ims3yt5oyp8', T_ACC = 'ims3x2n4o2p', T_DUMP = 'imsgu024ehh', T_ADV = 'imsgu622dld', T_AFW = 'ims31q71cmu', T_MIX = 'ims3x01kvp4';
  /* The phone's own parts and pipes, each from the reading or key the desktop has for it. d: the board's driver, s: a snapshot. */
  function IN(s) { return (s && s.instruments) || {}; }
  function rhrOpen(s) { return !!IN(s).rhr_valve_open; }
  function rhrRuns(s) { return IN(s).rhr_running === true; }   // the valve is open and the pump has power
  function rhrT(back) { return function (d, s) { return rhrOpen(s) ? (back ? IN(s).tcold : IN(s).thot) : d.pipeTemp('pms3x1rbkod', s); }; }
  function part(id, d, s) {
    if (id === 'pvLetdown') { var f = d.pipeFlow('pms3l18h7og', s) || {}; return { openFrac: f.active ? 1 : d.buttonActive({ id: 'imrmtin8wm3' }, s) ? 0 : 1, contents: 'water', temp: d.pipeTemp('pms3l18h7og', s), flow: !!f.active, speed: f.speed || 1, sys: 'letdown' }; }
    if (id === 'pvRhrValve') return { openFrac: rhrOpen(s) ? 1 : 0, contents: 'water', temp: rhrT()(d, s), flow: rhrRuns(s), speed: 1, sys: 'eccs' };
    if (id === 'pvRhrPump') return { running: rhrRuns(s), speed: rhrRuns(s) ? 0.6 : 0, temp: rhrT()(d, s) };
    if (id === 'pvCooler') return { on: rhrRuns(s) };
    return null;
  }
  var EXTRA = { part: part, pipes: { pvRhr: rhrT(), pvRhrBack: rhrT(true) }, runs: rhrRuns,
    like: { pvRhrTee: 'ims2k3q7ehq', pvRhrRet: 'bdSprayTee', pvLetdown: 'imrppxt2aqd', pvRhrValve: 'imrppxt2aqd', pvRhrPump: 'imrobnzlha1', pvRhr: 'pms3l18h7og', pvRhrBack: 'pms3l18h7og' } };
  /* Pipes written here against the water's way; every other one is written with it. */
  var AGAINST = { pms2ktktnan: 1, pms2ktjq4ma: 1, pms3ytzwwqw: 1, pms3l18h7og: 1, pms3tcop5ni: 1, pms3tda86bw: 1, pms3l83etan: 1 };

  /* The cooldown cooler: a shell with its tubes. Art only, like the plant machines. */
  RD.BoardComps = RD.BoardComps || {};
  RD.BoardComps['Cooldown Cooler'] = { build: function (cfg, env) {
    var h = env.h, id = env.uid('cc'), W = cfg.width, H = cfg.height, tube = [], i;
    for (i = 0; i < 4; i++) tube.push(h('path', { d: 'M' + (W * (0.27 + i * 0.155)) + ',9 V' + (H - 9), stroke: '#6f8fae', strokeWidth: 2.4, fill: 'none' }));
    function port(n, y, dir) { return h('circle', { cx: W / 2, cy: y, r: 0.75, fill: 'none', 'data-port': n, 'data-dir': dir, 'data-size': 'small', 'data-out': n === 'b' ? '0' : '1' }); }
    var g = h('g', null, tube), svg = h('svg', { viewBox: '0 0 ' + W + ' ' + H, style: { width: '100%', height: '100%', overflow: 'visible' } },
      h('defs', null, h('linearGradient', { id: id }, h('stop', { offset: 0, stopColor: '#33454f' }), h('stop', { offset: 0.35, stopColor: '#91a5b2' }), h('stop', { offset: 1, stopColor: '#26343e' }))),
      h('rect', { x: 2, y: 2, width: W - 4, height: H - 4, rx: 7, fill: 'url(#' + id + ')', stroke: '#8ea4b3', strokeWidth: 1 }), h('rect', { x: 6, y: 7, width: W - 12, height: H - 14, rx: 3, fill: '#0b141b' }), g,
      h('path', { d: 'M1,8 H' + (W - 1) + ' M1,' + (H - 8) + ' H' + (W - 1), stroke: '#7d92a0', strokeWidth: 2.4 }), port('a', 0, 'up'), port('b', H, 'down'));
    var was = null;
    return { el: svg, update: function (p) { if (p.on !== was) { was = p.on; g.setAttribute('opacity', p.on ? 1 : 0.45); [].forEach.call(g.childNodes, function (t) { t.setAttribute('stroke', p.on ? '#4a94f0' : '#6f8fae'); }); } } };
  } };

  function sheet() {
    var at = {}, items = [], pipes = [], L = { items: items, pipes: pipes, reads: [], leads: [], zones: [], tags: [], cards: [], lines: [], gaugeAt: null };
    function put(id, x, y, w, h, ports, more) { at[id] = { x: x, y: y, w: w, h: h, p: ports }; items.push([id, Object.assign({ left: x, top: y, width: w, height: h, nudge: false, showControls: false }, more)]); return at[id]; }
    L.art = function (id, x, y, s, more, flip) {   // flip: the drawing is mirrored by phone_view.css, its words are not
      var a = ART[id], p = {}; s = s || 1; Object.keys(a[2]).forEach(function (k) { p[k] = [x + (flip ? a[0] - a[2][k][0] : a[2][k][0]) * s, y + a[2][k][1] * s]; });
      return put(id, x, y, a[0] * s, a[1] * s, p, more);
    };
    L.tee = function (id, x, y, o, size) { var r = (size || 30) / 2; return put(id, x - r, y - r, 2 * r, 2 * r, { a: [x - r, y], b: [x + r, y], c: o === 'left' ? [x - r, y] : [x, y + (o === 'up' ? -r : r)] }, { teeOrient: o }); };
    L.thin = function (id, x, y, o) { return put(id, x - 8, y - 15, 16, 30, { a: [x - 8, y], b: [x + 8, y], c: [x, y + (o === 'up' ? -15 : 15)] }, { teeOrient: o }); };
    /* upright line, branch to the left: a up, b down, c left */
    L.stand = function (id, x, y) { return put(id, x - 8, y - 8, 16, 16, { a: [x, y - 8], b: [x, y + 8], c: [x - 8, y] }, { teeOrient: 'left' }); };
    L.valve = function (id, x, y, size, dir, more) {
      var r = size / 2, v = dir === 'v'; more = more || {};
      return put(id, x - r, y - r, size, size, more.flip ? { a: [x + r, y], b: [x - r, y] } : v ? { a: [x, y - r], b: [x, y + r] } : { a: [x - r, y], b: [x + r, y] }, more);
    };
    /* suction and discharge as the way each nozzle points: 0 right, 90 down, 180 left, 270 up (comp_pump.js GEOM) */
    L.pump = function (id, x, y, size, suct, disc, mirror) {
      var e = { small: 12, medium: 18, large: 15 }[size], S = { small: 22, medium: 30, large: 35 }[size], D = { small: 20, medium: 30, large: 40 }[size], w = { small: [40, 44], medium: [60, 60], large: [80, 52] }[size];
      if (mirror) e = -e;
      function v(a, r) { return a === 0 ? [r, 0] : a === 90 ? [0, r] : a === 180 ? [-r, 0] : [0, -r]; }
      var s = v(suct, S), d = v(disc, D), o = disc === 0 ? [0, -e] : disc === 180 ? [0, e] : disc === 90 ? [e, 0] : [-e, 0];
      return put(id, x - w[0] / 2, y - w[1] / 2, w[0], w[1], { suction: [x + s[0], y + s[1]], discharge: [x + d[0] + o[0], y + d[1] + o[1]] }, { suctionAngle: suct, dischargeAngle: disc, mirror: !!mirror });
    };
    L.rwst = function (x, y, w, h) { return put(RWST, x, y, w, h, { '~ptms3x17rrim': [x + 8, y], '~ptms3x1d13ra': [x + w, y + 8] }, { bare: true, title: '', ports: [port('ptms3x17rrim', 'top', 8, true), port('ptms3x1d13ra', 'right', 8, true)] }); };
    L.vct = function (x, y, w, h) { return put(VCT, x, y, w, h, { '~ptmrqtdq8ikl': [x + 8, y], '~ptmrqtds2bn9': [x + w - 8, y] }, { bare: true, title: '', ports: [port('ptmrqtdq8ikl', 'top', 8, true), port('ptmrqtds2bn9', 'top', w - 8, false)] }); };
    L.acc = function (x, y) { return put(ACC, x, y, 60, 69, { '~ptmrqtduj11d': [x + 52, y] }, { bare: true, title: '', ports: [port('ptmrqtduj11d', 'top', 52, true)] }); };
    L.afw = function (x, y) { return put(AFW, x, y, 92, 54, { '~ptmrqtdx1sos': [x + 28, y] }, { bare: true, title: '', ports: [port('ptmrqtdx1sos', 'top', 28, true)] }); };
    L.pol = function (x, y) { return put(POL, x, y, 138, 60, { '~ptmrqted2hiw': [x + 39, y], '~ptmrqteexd9e': [x + 91, y] }, null); };
    L.cooler = function (x, y, w, h) { return put('pvCooler', x - w / 2, y, w, h, { a: [x, y], b: [x, y + h] }, { kind: 'component', comp: 'Cooldown Cooler', isNew: true }); };
    function port(id, edge, off, out) { return { id: id, edge: edge, off: off, size: 'small', out: out, phase: 'water', temp: 60 }; }
    L.xy = function (ref) { var q = ref.split('/'), a = at[q[0]], p = a && a.p[q[1] === 'hot-out' ? 'hot' : q[1] === 'cold-in' ? 'cold' : q[1]]; if (!p) throw new Error('phone layout: no port ' + ref); return p; };
    L.at = at;
    /* id, from, to, phase, size, then the corners: a number is the next line to turn on (x, then y, then x ...); the last corner
     * closes on the end's own line. first: 'h' leaves level, 'v' leaves upright. */
    L.pipe = function (id, from, to, ph, size, first, turns) {
      var a = L.xy(from), b = L.xy(to), w = [], x = a[0], y = a[1], h = first === 'h';
      if (first) { (turns || []).forEach(function (t) { if (h) x = t; else y = t; w.push([x, y]); h = !h; }); if (h) { if (Math.abs(x - b[0]) > 0.5) w.push([b[0], y]); } else if (Math.abs(y - b[1]) > 0.5) w.push([x, b[1]]); }
      pipes.push([id, from, to, ph, size, w, AGAINST[id] ? 'rev' : 'fwd']);
    };
    L.read = function (id, name, x, y, cls, how, dy) { L.reads.push([id, name, x, y, cls || '', how || '', dy || 0]); };
    L.lead = function () { L.leads.push([].slice.call(arguments)); };
    L.zone = function (k, name, x, y, w, h) { L.zones.push([k, name, x, y, w, h]); };
    L.over = function (k, id, name, pad) { var a = at[id]; pad = pad || 0; L.zone(k, name, a.x - pad, a.y - pad, a.w + 2 * pad, a.h + 2 * pad); };
    return L;
  }

  /* what every arrangement joins the same way; the corners differ */
  function relief(L, s) {   // block valve, relief valve, safety valves and the tank, off the two nozzles on the dome
    var t = L.at.pressurizer.p['pressure-tap'], q = L.at.pressurizer.p.safety;
    L.valve(BLOCK, t[0], t[1] - 30, 40, 'v'); L.art('porv', t[0] + 74, t[1] - 95, 1.15); L.art('bdSafetyValve', q[0] - 11, q[1] - 39);
    var o = L.at.porv.p.out; L.art(TANK, o[0] - 9 * 1.15, t[1] - 12, 1.15, { ports: [], portOff: 9, safetyPortY: 9 });
    L.pipe('pms3tcop5ni', 'porv/in', BLOCK + '/a', 'water', 'small', 'h'); L.pipe('pms3tda86bw', BLOCK + '/b', 'pressurizer/pressure-tap', 'steam', 'small');
    L.pipe('pms3tdwi5n9', 'porv/out', TANK + '/in', 'water', 'small'); L.pipe('pmSafetyDisch', 'bdSafetyValve/out', TANK + '/safety', 'steam', 'small', 'h', [(L.at.bdSafetyValve.p.out[0] + L.at[TANK].x) / 2]);
  }
  function steamLine(L) {
    L.pipe('pmsgu7mar1c', MSIV + '/b', T_DUMP + '/a', 'steam', 'medium'); L.pipe('pmsgu156z57', T_DUMP + '/b', GOV + '/a', 'steam', 'medium');
    L.pipe('pmrr499yfkb', GOV + '/b', 'turbineGenerator/steam-in', 'steam', 'medium'); L.pipe('pmsgu16h63l', T_DUMP + '/c', DUMP + '/a', 'steam', 'medium');
    L.pipe('pmrr0u9nib3', DUMP + '/b', 'condenser/bypass-in', 'steam', 'medium', 'v'); L.pipe('pmrr14xbt2h', 'turbineGenerator/exhaust-out', 'condenser/steam-in', 'steam', 'medium');
    L.pipe('pms3l83etan', 'condenser/cw-supply', 'coolingTower/cold-out', 'water', 'small', 'h', [L.at.condenser.p['cw-supply'][0] + (L.at.coolingTower.x < L.at.condenser.x ? -14 : 14)]); L.pipe('pms3l89l83h', 'condenser/cw-return', 'coolingTower/hot-in', 'water', 'small');
  }
  /* The reactor, its loop and everything that feeds it. o: hot (the hot leg's line), H (the diagram's height), the vessel's and the steam
   * generator's sizes, `up` = how far the steam generator and pressurizer stand above the reactor's own nozzles, own = the arrangement
   * names what is under the vessel and says what a finger opens. Y(n): n units under the cold leg on the shortest screen, stretched on a taller one. */
  function primary(L, o) {
    var hot = o.hot, rs = o.rs || 1, cold = Math.round(hot + 40 * rs), up = o.up || 0, st = (o.H - cold) / 248;
    function Y(n) { return Math.round(cold + n * st); }
    L.art('reactorVessel', o.vx == null ? 4 : o.vx, hot - 161 * rs, rs); L.art('steamGenerator', o.sgx, hot - up - 290 * o.ss, o.ss);
    L.art('pressurizer', 308 - 50 * o.ps, hot - 24 - 309 * o.ps, o.ps, { reliefDx: 30.5 }); var q = L.at.pressurizer; q.p['spray-in'][1] = q.y + 85 + 17 * o.ps; q.p['pressure-tap'][0] = q.x + o.ps * (36.9 - 11 * (o.ps - 0.84)); relief(L);
    var pz = L.at.pressurizer, hi = L.at.steamGenerator.p['hot-in'];
    L.tee('pvRhrTee', 234, hot, 'down'); L.tee(T_SURGE, 308, hot, 'up');
    L.tee(T_ACC, 202, cold, 'down'); L.thin(T_SPRAY, 257, cold, 'up'); L.thin('pvRhrRet', 281, cold, 'down'); L.thin(T_SI, 317, cold, 'down'); L.tee(T_CHG, 443, cold, 'down');
    L.pump(RCP, 500, cold + 15, 'large', 0, 180, true); L.tee(T_LET, 568, cold + 15, 'down');
    L.pipe('pms2kupl3b2', T_SURGE + '/c', 'pressurizer/surge', 'water', 'medium');
    L.pipe('pms2ktktnan', 'pvRhrTee/a', 'reactorVessel/hot-out', 'water', 'large'); L.pipe('pms2ktktnan', T_SURGE + '/a', 'pvRhrTee/b', 'water', 'large');
    if (up) L.pipe('pms2ktjq4ma', 'steamGenerator/hot-in', T_SURGE + '/b', 'water', 'large', 'h', [hi[0] - 24]); else L.pipe('pms2ktjq4ma', 'steamGenerator/hot-in', T_SURGE + '/b', 'water', 'large');
    L.pipe('pms2kovvgnh', 'steamGenerator/cold-out', T_LET + '/b', 'water', 'large', 'v'); L.pipe('pms2kozvu94', T_LET + '/a', RCP + '/suction', 'water', 'large');
    L.pipe('pms2kp1148p', RCP + '/discharge', T_CHG + '/b', 'water', 'large'); L.pipe('pms3yu50gqp', T_CHG + '/a', T_SI + '/b', 'water', 'large');
    L.pipe('pmColdSpray', T_SI + '/a', 'pvRhrRet/b', 'water', 'large'); L.pipe('pmColdSpray', 'pvRhrRet/a', T_SPRAY + '/b', 'water', 'large'); L.pipe('pms3yu3x86i', T_SPRAY + '/a', T_ACC + '/b', 'water', 'large'); L.pipe('pms3x37ze9p', T_ACC + '/a', 'reactorVessel/cold-in', 'water', 'large');
    L.pipe('pms3ytzwwqw', 'pressurizer/spray-in', T_SPRAY + '/c', 'water', 'small', 'h');
    // the accumulator: tank, valve, cold leg
    L.valve(ACCV, 202, Y(88), 36, 'v'); L.acc(150, o.H - 78);
    L.pipe('pms3x3czo4r', ACCV + '/a', T_ACC + '/c', 'water', 'small'); L.pipe('pms3l053p3x', ACC + '/~ptmrqtduj11d', ACCV + '/b', 'water', 'small');
    // the cooldown system: hot leg, valve, pump, cooler, cold leg
    L.valve('pvRhrValve', 234, Y(46), 36, 'v'); L.pump('pvRhrPump', 234, Y(130), 'small', 270, 0, true); L.cooler(281, Y(38), 30, Math.round(66 * st));
    L.pipe('pvRhr', 'pvRhrTee/c', 'pvRhrValve/a', 'water', 'small'); L.pipe('pvRhr', 'pvRhrValve/b', 'pvRhrPump/suction', 'water', 'small');
    L.pipe('pvRhr', 'pvRhrPump/discharge', 'pvCooler/b', 'water', 'small', 'h'); L.pipe('pvRhrBack', 'pvCooler/a', 'pvRhrRet/c', 'water', 'small');
    // emergency injection: refueling water tank, pump, cold leg
    var wy = Y(168), vy = Y(160);
    L.rwst(321, wy, 100, o.H - 6 - wy); L.pump(SI, 329, Y(138), 'small', 90, 270);
    L.pipe('pms3x1rbkod', RWST + '/~ptms3x17rrim', SI + '/suction', 'water', 'small'); L.pipe('pms3ytv6lm2', SI + '/discharge', T_SI + '/c', 'water', 'small');
    // charging and letdown
    L.pump(CHG, 455, Y(112), 'small', 90, 270); L.stand(T_MIX, 455, Y(146)); L.vct(447, vy, 129, o.H - 6 - vy); L.valve('pvLetdown', 568, Y(48), 36, 'v');
    L.pipe('pms3l178g39', CHG + '/discharge', T_CHG + '/c', 'water', 'small'); L.pipe('pms3x29yoq0', T_MIX + '/a', CHG + '/suction', 'water', 'small');
    L.pipe('pms3x28fhhm', VCT + '/~ptmrqtdq8ikl', T_MIX + '/b', 'water', 'small'); L.pipe('pms3xe4ia7n', RWST + '/~ptms3x1d13ra', T_MIX + '/c', 'water', 'small', 'h', [436]);
    L.pipe('pms3l18h7og', 'pvLetdown/a', T_LET + '/c', 'water', 'small'); L.pipe('pms3l18h7og', VCT + '/~ptmrqtds2bn9', 'pvLetdown/b', 'water', 'small');
    // readings: name, then the figure under it, beside the part
    var wm = (wy + o.H) / 2 - 22, vm = vy + (o.H - 24 - vy) / 2 - 20;
    L.read('imsgsup', 'Refuel', 357, wm, 'c n'); L.read('imsgsup', 'water', 357, wm, 'c n', '', 14); L.read('imsgsup', 'Volume', 511, vm, 'c n'); L.read('imsgsup', 'tank', 511, vm, 'c n', '', 14);
    L.read('imrr4g29a7c', 'Cold', 325, Y(12), 's'); L.read('injWord', 'Injection', 325, Y(66), 's'); L.read('rhrWord', 'Cooldown', 214, Y(162), 's');
    L.read('imsgteavgid', 'Flow', 474, Y(48), 's'); L.read('imsgti1p0rm', 'Charging', 477, Y(100), 's'); if (o.two) L.read('letdown', 'Letdown', 566, L.at.imrmsjta95r.y + 34, 's'); else L.read('letdown', 'Letdown', 579, Y(64), 's');
    if (!o.own) { var by = hot + 194 * rs + 6; L.read('ims2jva1ff5', 'Boron', 10, by, ''); L.read('acc', 'Accumulator', 6, by + 32, 's'); }
    var t = pz.p['pressure-tap'], rxl = L.at[TANK].x + 66, right = 308 + 58 * o.ps + 4;
    L.read('ims2jf7fv7m', 'Relief', rxl, t[1] - 79, 's', 'plain'); L.read('block', 'Block', t[0] - 87, t[1] - (o.own && !o.stack ? 67 : 57), 's'); L.read('imrsgch20pv', 'Tailpipe', rxl, t[1] - (up ? 34 : 30), 's');
    // a line from a reading to its part, where the part is not beside it
    var px = pz.x + 50 * o.ps, wall = px + 30 * o.ps, sv = L.at.bdSafetyValve, ax = (sv.p.out[0] + L.at[TANK].x) / 2, big = o.stack, y1 = t[1] + (big ? 32 : 40), dy = big ? (hot - 46 - y1) / 4 : 28 + 2 * (o.gap || 0), at = big ? 8 : 14;
    [['bdSafetyStatus', 'Safety', 'plain'], ['imsgt6qmdgx', 'Spray'], ['ims5gq44zgr', 'Temp'], ['ims5gprvl7n', 'Heaters']].forEach(function (q, i) {
      var y = y1 + i * dy, m = y + at, end = [[[ax, m], [ax, sv.p['in'][1] - 3], [sv.p['in'][0] + 2, sv.p['in'][1] - 14]], [[wall - 4, m], [px + 4, t[1] + 26]], [[wall - 12, m]], [[wall - 2, m], [px + 14, pz.p.surge[1] - 50 * o.ps]]][i];
      L.read(q[0], q[1], right, y, big ? 's' : '', q[2]); L.lead.apply(null, [q[0], i ? 'pressurizer' : 'bdSafetyValve', [right - 3, m]].concat(end));
    });
    L.lead('imsgteavgid', RCP, [484, Y(48)], [490, cold + 24]);
    if (!o.own) {   // where a finger opens what; the later zone wins where two meet
      L.over('rods', 'reactorVessel', 'Control rods'); L.over('sg', 'steamGenerator', 'Steam generator and feed'); L.over('pressurizer', 'pressurizer', 'Pressurizer'); L.zone('pressurizer', 'Pressurizer', right, t[1] + 34, 160, 110);
      L.zone('relief', 'Relief valves', t[0] - 87, t[1] - 100, 260, 96); L.over('pumps', RCP, 'Coolant pumps', 6); L.zone('charging', 'Charging and letdown', 436, Y(94), 140, o.H - Y(94)); L.over('charging', 'pvLetdown', 'Charging and letdown', 18);
      L.zone('injection', 'Emergency injection', 302, Y(66), 130, o.H - Y(66)); L.zone('injection', 'Accumulators', 126, Y(160), 90, o.H - Y(160)); L.over('injection', ACCV, 'Accumulators', 4);
      L.zone('cooldown', 'Cooldown system', 219, cold + 14, 82, o.H - cold - 14); L.zone('boron', 'Boron', 4, hot + 194 * rs + 2, 120, 60);
    }
    return { cold: cold, Y: Y, right: right, tap: t, split: y1 + dy - 2 };
  }
  /* The turbine hall. o: x0, y0 (the steam line), c (condenser's top), fy (the pumps' line), ts / cs (sizes), the x of each part */
  function hall(L, o) {
    var y0 = o.y0, vs = o.vs || 56, r = vs / 2;
    L.valve(MSIV, o.msiv, y0, vs, 'h'); L.tee(T_DUMP, o.dump, y0, 'down', 22); L.valve(GOV, o.gov, y0, vs, 'h'); L.art('turbineGenerator', o.turb, y0 - 27 * o.ts, o.ts);
    var ex = L.at.turbineGenerator.p['exhaust-out']; L.art('condenser', ex[0] + (o.cs > 1.2 ? 2 : 0) - 148 * o.cs, o.c, o.cs); L.art('coolingTower', o.tower, o.c + 36 * o.cs - 56 * (o.tws || 1), o.tws || 1); L.valve(DUMP, o.dump, y0 + 14 + r, vs, 'v');
    steamLine(L);
    var a = L.at;
    L.over('turbine', 'turbineGenerator', 'Turbine and generator'); L.zone('steam', 'Steam valves', a[MSIV].x, y0 - r, o.gov + r - a[MSIV].x, vs); L.over('steam', DUMP, 'Steam valves', 8);
    L.over('condenser', 'condenser', 'Condenser and cooling'); L.over('condenser', 'coolingTower', 'Condenser and cooling');
  }
  function afw(L, x, y, own) { L.afw(x, y); L.pipe('pms3kx59u4x', AFW + '/~ptmrqtdx1sos', AFWV + '/b', 'water', 'small', 'v', [y - 12]); L.pipe('pms31ro0qi0', AFWV + '/a', T_AFW + '/b', 'water', 'small'); if (!own) { L.over('aux', AFW, 'Auxiliary feed', 6); L.over('aux', AFWV, 'Auxiliary feed', 6); } }
  function lineUp(L, W, sy, y0, advX) {   // B: steam to the left edge and up, feed to the right edge and down
    L.tee(T_ADV, advX, sy, 'up', 22); L.art(ADV, advX - 24 * 1.1, sy - 11 - 40, 1.1);
    L.pipe('pmsgu7y5cn4', 'steamGenerator/steam-out', T_ADV + '/b', 'steam', 'medium', 'v', [sy]); L.pipe('pmsgu7yzs7q', T_ADV + '/a', MSIV + '/a', 'steam', 'medium', 'h', [14, y0]);
    L.pipe('pms2ihy5skm', 'condenser/condensate-out', COND + '/suction', 'water', 'medium');
    L.pipe('pmrr0uryodr', COND + '/discharge', FEED + '/suction', 'water', 'medium');
    L.pipe('pms31qm4iqh', FEED + '/discharge', T_AFW + '/a', 'water', 'medium', 'h', [W - 14]); L.pipe('pms31qjbqhy', T_AFW + '/c', 'steamGenerator/fw-in', 'water', 'medium');
    L.over('steam', ADV, 'Steam valves', 14); L.over('sg', FEED, 'Feed pump', 6);
  }

  var B = {};
  /* A: the loop, edge to edge, with every supply drawn under the cold leg. The turbine hall is mirrored (owner, 2026-12-24: "why don't you
   * mirror them so the SG pipes come in from their right?"): steam rises straight from the steam generator, runs left through the valves
   * and the turbine, and feedwater comes back along the bottom of the hall. The two cross once, over the steam generator, because the
   * steam leaves its top and the feedwater nozzle is on its right side; auxiliary feed joins that line (as on the desktop), and comes from below. */
  B.a = function (H) {
    var Hm = 880, L = sheet(), e = Math.max(0, H - Hm), W = 680, D = Math.max(H, Hm), z = e / 230, y0 = 42 + Math.round(e * 0.03), ts = 1.12 + 0.2 * z, c = y0 + 76 + 34 * z, cs = 1 + 0.2 * z, fy = Math.round(c + 126 + 30 * z), big = z > 0.55;
    var rs = 1.08 + 0.08 * z, ss = big ? 0.94 + 0.2 * z : 0.94, hot = Math.round(Hm - 288 + e * 0.72), at = L.at;
    L.bounds = { x: 0, y: 0, w: W, h: D };
    var p = primary(L, { hot: hot, H: D, rs: rs, ss: ss, ps: big ? 0.82 + 0.38 * z : 0.82, stack: big, vx: -10, sgx: W - 32 - 154 * ss, own: true }), Y = p.Y, up = at.steamGenerator.p['steam-out'][0];
    // the hall, right to left
    var v = Math.round(up - 587);
    L.tee(T_ADV, v + 562, y0, 'up', 22); L.art(ADV, v + 562 - 24 * 0.85, y0 - 11 - 36 * 0.85, 0.85); L.valve(MSIV, v + 518, y0, 56, 'h', { flip: true }); L.tee(T_DUMP, v + 474, y0, 'down', 22); L.valve(GOV, v + 384, y0, 56, 'h', { flip: true });
    L.art('turbineGenerator', v + 352 - 163 * ts, y0 - 27 * ts, ts, null, true); var ex = at.turbineGenerator.p['exhaust-out']; L.art('condenser', ex[0] - 20 * cs, c, cs, null, true); L.valve(DUMP, v + 474, y0 + 42, 56, 'v');
    var tws = 1.08 + 0.18 * z; L.art('coolingTower', 0, c + 36 * cs - 56 * tws, tws, null, true);
    function S(id, from, to, turns) { L.pipe(id, from, to, 'steam', 'medium', turns ? turns[0] : '', turns && turns[1]); }
    function F(id, from, to, turns) { L.pipe(id, from, to, 'water', 'medium', turns ? turns[0] : '', turns && turns[1]); }
    // the feedwater line stops short on both sides of the steam pipe: it passes behind
    var co = at.condenser.p['condensate-out'], fw = at.steamGenerator.p['fw-in']; L.pump(COND, co[0], fy, 'medium', 270, 0, true); L.pump(FEED, co[0] + 96, fy + 18, 'medium', 180, 0); L.stand(T_AFW, W - 14, fw[1]);
    F('pms2ihy5skm', 'condenser/condensate-out', COND + '/suction'); F('pmrr0uryodr', COND + '/discharge', FEED + '/suction'); var fd = at[FEED].p.discharge; L.pipes.push(['pms31qm4iqh', FEED + '/discharge', { x: up - 16, y: fd[1], cut: true }, 'water', 'medium', [], 'fwd'], ['pms31qm4iqh', { x: up + 16, y: fd[1], cut: true }, T_AFW + '/a', 'water', 'medium', [[W - 14, fd[1]]], 'fwd']); F('pms31qjbqhy', T_AFW + '/c', 'steamGenerator/fw-in');
    S('pmsgu7y5cn4', 'steamGenerator/steam-out', T_ADV + '/b', ['v', [y0]]); S('pmsgu7yzs7q', T_ADV + '/a', MSIV + '/a'); S('pmsgu7mar1c', MSIV + '/b', T_DUMP + '/b'); S('pmsgu156z57', T_DUMP + '/a', GOV + '/a'); S('pmrr499yfkb', GOV + '/b', 'turbineGenerator/steam-in');
    S('pmsgu16h63l', T_DUMP + '/c', DUMP + '/a'); S('pmrr0u9nib3', DUMP + '/b', 'condenser/bypass-in', ['v']); S('pmrr14xbt2h', 'turbineGenerator/exhaust-out', 'condenser/steam-in');
    var cs0 = at.condenser.p['cw-supply'], cr = at.condenser.p['cw-return'], tw = at.coolingTower; L.pipe('pms3l83etan', 'condenser/cw-supply', 'coolingTower/cold-out', 'water', 'small', 'h', [cs0[0] - 14]); L.pipe('pms3l89l83h', 'condenser/cw-return', 'coolingTower/hot-in', 'water', 'small');
    L.valve(AFWV, W - 14, fw[1] + 70, 36, 'v'); afw(L, 582, Y(132), true); L.read('imrmstovyli', 'Aux feed', 578, Y(132) + 62, 's');
    var tg = at.turbineGenerator, vy = (cr[1] + tw.p['cold-out'][1]) / 2 - 25;
    L.read('imrppeh5hkb', 'Output', 8, y0 - 34, 's'); L.read('bdTurbRpm', '', 8, y0 - 34, '', '', 31); L.lead('imrppeh5hkb', 'turbineGenerator', [74, y0 - 23], [tg.x + 32, y0 - 23], [tg.x + 32, y0 - 2]);
    L.read('imrppej8ulo', 'Governor', v + 352, y0 + 29, 's'); L.read('imsgunuyvon', 'Dump', v + 512, y0 + 32, 's'); L.read('adv', 'To air', 606, y0 - 34, 's');
    var sy = c + (big ? 46 : 24); L.read('imrr1gwi93j', 'Steam', up - 20, sy, 's r'); L.read('ims3wm0d0bu', '', up - 20, sy, 'r', '', 31); L.lead('imrr1gwi93j', '', [up - 17, sy + 10], [up, sy + 10]);
    L.read('ims3xp168iy', 'Vacuum', 116, vy, 's'); L.lead('ims3xp168iy', 'condenser', [184, vy + 12], [at.condenser.x + 14 * cs, vy + 12]); L.read('ims3v42jghn', 'Water', 6, tw.y + tw.h * 0.9 + 4, '', 'number'); L.read('imrsgkz4lq0', 'Feed', at[FEED].x + at[FEED].w + 8, fy + 8, 's');
    // over the reactor, in one block: the readings of the building, the core and its water, which have no part of their own; then the rods
    var sl = fy + 20, sr = fy + 50, tip = hot - 122 * rs, ro = Math.round(tip - 32), top = Math.round(sl + 8), rb = Math.round((top + ro) / 2);
    L.read('bdCtmtPress', 'Containment', 5, top, 's'); L.read('surWord', 'Startup rate', 135, top, 's'); L.read('ims2jva1ff5', 'Boron', 5, rb, 's'); L.read('bdTrefDev', 'ΔREF', 135, rb, 's', 'whole');
    var rx = -10 + 58 * rs; L.read('imrpk4pjcpd', 'Rods out', 12, ro); L.lead('imrpk4pjcpd', 'reactorVessel', [rx, ro + 28], [rx, tip + 8]);
    L.read('acc', 'Accumulator', 145, D - 64, 's r'); L.read('imrr4fnxhlc', 'Hot', 366, hot - 38); sgTemp(L);
    // what a finger opens: rectangles side by side, none over another, none under 44 px on a 360-wide screen (84 units)
    var N = 84, X = at.steamGenerator.x, t = p.split, h0 = hot - 14, h1 = hot - 40, z0 = p.cold + 4, f0 = fw[1] + 28, yb = Math.max(rb - 4, sl + N), y1 = Math.max(yb + N, ro - 4), Z = L.zone, st = 'Steam valves', inj = 'Emergency injection', cc = 'Condenser and cooling';
    Z('turbine', 'Turbine and generator', 0, 0, 440, c - 2); Z('steam', st, 440, 0, W - 440, fy - 86); Z('condenser', 'Cooling tower', 0, c - 2, 112, sl - c + 2); Z('condenser', cc, 112, c - 2, 270, fy - 34 - c + 2); Z('sg', 'Condensate pump', 212, fy - 34, 170, N); Z('sg', 'Feed pump', 382, fy - 86, W - 382, sr - fy + 86);
    Z('containment', 'Containment', 0, sl, 126, yb - sl); Z('nuclear', 'Nuclear instruments', 126, sl, N, yb - sl); Z('boron', 'Boron', 0, yb, 118, y1 - yb); Z('rods', 'Coolant against its program', 118, yb, 92, y1 - yb);
    Z('rods', 'Control rods', 0, y1, 210, z0 - y1); Z('rods', 'Reactor', 0, z0, 134, Y(158) - z0); Z('injection', 'Accumulator valve', 134, z0, N, Y(158) - z0); Z('injection', 'Accumulators', 0, Y(158), 218, D - Y(158));
    var px = Math.round(p.right - 12), pt = Math.max(sr + N, Math.round(p.tap[1] + 6)); Z('relief', 'Relief valves', 210, sr, px - 210, pt - sr); Z('relief', 'Relief and safety valves', px, sr, X - px, t - sr); Z('pressurizer', 'Pressurizer', 210, pt, px - 210, h1 - pt); Z('pressurizer', 'Pressurizer readings', px, t, X - px, h1 - t); Z('cooldown', 'Cooldown system', 218, h1, N, D - h1);
    Z('pumps', 'Loop temperatures', 302, h1, 132, Y(66) - h1); Z('injection', inj, 302, Y(66), 132, D - Y(66)); Z('pumps', 'Coolant pumps', 434, h0, 101, Y(98) - h0); Z('charging', 'Charging', 434, Y(98), 101, D - Y(98));
    Z('sg', 'Steam generator and feed', X, sr, 596 - X, h0 - sr); Z('sg', 'Feed line', 596, sr, N, f0 - sr); Z('aux', 'Auxiliary feed valve', 596, f0, N, h0 - f0); Z('sg', 'Steam generator outlet', 535, h0, W - 535, N); Z('charging', 'Letdown', 535, h0 + N, W - 535, Y(116) - h0 - N); Z('aux', 'Auxiliary feed', 580, Y(116), W - 580, D - Y(116));
    return L;
  };
  B.b = function (H) {   // no gauge row: the six gauges stand on the plant; the steam generator and pressurizer stand above the reactor
    var Hm = 985, L = sheet(), e = Math.max(0, H - Hm), W = 680, z = e / 230, y0 = 38 + e * 0.02, ts = 1.05 + 0.15 * z, c = y0 + 72 + 24 * z, cs = 0.92 + 0.18 * z, fy = c + 116 + 26 * z, sy = fy + 46 + 6 * z, rs = 1 + 0.06 * z, ss = 0.92 + 0.08 * z, hot = Math.round(Hm - 311 + e * 0.6), up = 60 + 10 * z;
    L.bounds = { x: 0, y: 0, w: W, h: Math.max(H, Hm) };
    var p = primary(L, { hot: hot, H: L.bounds.h, rs: rs, ss: ss, ps: 0.86 + 0.1 * z, up: up, sgx: W - 36 - 154 * ss });
    hall(L, { y0: y0, c: c, fy: fy, ts: ts, cs: cs, msiv: 62, dump: 128, gov: 196, turb: 258, tower: 582, tws: 1.08 });
    var co = L.at.condenser.p['condensate-out']; L.pump(COND, co[0], fy, 'medium', 270, 0, true); L.pump(FEED, co[0] + 96, fy + 18, 'medium', 180, 0);
    var fw = L.at.steamGenerator.p['fw-in']; L.stand(T_AFW, W - 14, fw[1]); L.valve(AFWV, W - 14, fw[1] + 80, 36, 'v'); lineUp(L, W, sy, y0, 216); afw(L, 582, p.Y(128));
    tops(L, { y0: y0, c: c, sy: sy, out: W - 178, W: W, dumpx: 30, govx: 166, fy: fy });
    var q = sy + 14, q2 = q + 82 + 8 * z;
    L.gaugeAt = { g_power: [6, q, 114], g_tavg: [125, q, 92], g_press: [222, q, 124], g_pzr: [351, q, 114], g_sub: [6, q2, 114], g_sg: [L.at.steamGenerator.x + 20 * ss, L.at.steamGenerator.y + 30 * ss, 108] };
    L.read('surWord', 'Startup', 130, q2 + 14, 's'); L.zone('nuclear', 'Nuclear instruments', 118, q2, 80, 70); L.read('bdCtmtPress', 'Containment', 14, q2 + 98, 's'); L.zone('containment', 'Containment', 4, q2 + 90, 126, 84);
    L.read('imrr4fnxhlc', 'Hot', p.right, hot - 34); L.read('imrmstovyli', 'Aux feed', 578, p.Y(188), 's');
    return L;
  };
  B.c = function (H) {   // two screens, one swipe apart: the pipes that leave one come in on the other at the same height
    var Hm = 668, L = sheet(), P = 650, e = Math.max(0, H - Hm), z = e / 220, rs = 1 + 0.12 * z, ss = 0.98 + 0.1 * z, hot = Math.round(Hm - 288 + e * 0.6), y = 14;
    L.bounds = { x: 0, y: 0, w: 2 * P, h: Math.max(H, Hm) };
    var p = primary(L, { hot: hot, H: L.bounds.h, rs: rs, ss: ss, ps: 0.86 + 0.06 * z, two: true, gap: 5 * z, sgx: P - 4 - 154 * ss }), sg = L.at.steamGenerator, fw = sg.p['fw-in'];
    L.read('bdCtmtPress', 'Containment', 10, 10, 's'); L.read('surWord', 'Startup', 10, 74, 's'); L.zone('containment', 'Containment', 4, 4, 120, 64); L.zone('nuclear', 'Nuclear instruments', 4, 70, 120, 64);
    L.read('imrr4fnxhlc', 'Hot', p.right, hot - 34); sgTemp(L);
    var y0 = 86 + 14 * z, ts = 1.45 + 0.1 * z, cs = 1.35 + 0.15 * z, c = y0 + 104 + 60 * z, fy = c + 170 + 60 * z, bot = L.bounds.h;
    L.tee(T_ADV, P + 52, y0, 'up', 22); L.art(ADV, P + 52 - 24 * 1.4, y0 - 11 - 36 * 1.4, 1.4);
    hall(L, { y0: y0, c: c, fy: fy, ts: ts, cs: cs, msiv: P + 112, dump: P + 178, gov: P + 246, turb: P + 296, tower: P + 480, vs: 62, tws: 1.15 });
    var co = L.at.condenser.p['condensate-out'], cy = Math.max(co[1] + 34, bot - 172 - 40 * z); L.pump(COND, co[0], cy, 'medium', 270, 90, true); L.pol(co[0] - 18 - 91, cy + 62 + 20 * z);
    L.pipe('pms2ihy5skm', 'condenser/condensate-out', COND + '/suction', 'water', 'medium');
    L.pipe('pmrr0uryodr', COND + '/discharge', POL + '/~ptmrqteexd9e', 'water', 'medium'); L.pump(FEED, co[0] - 18 - 52, cy, 'medium', 90, 180); L.pipe('pmrr0ustj2z', POL + '/~ptmrqted2hiw', FEED + '/suction', 'water', 'medium');
    L.stand(T_AFW, P + 28, fw[1]); L.valve(AFWV, P + 28, bot - 150, 40, 'v');
    L.pipe('pmsgu7y5cn4', 'steamGenerator/steam-out', T_ADV + '/a', 'steam', 'medium', 'v', [y, P + 20, y0]); L.pipe('pmsgu7yzs7q', T_ADV + '/b', MSIV + '/a', 'steam', 'medium');
    L.pipe('pms31qm4iqh', FEED + '/discharge', T_AFW + '/a', 'water', 'medium', 'h', [P + 80, fw[1] - 40, P + 28]); L.pipe('pms31qjbqhy', T_AFW + '/c', 'steamGenerator/fw-in', 'water', 'medium'); afw(L, P + 14, bot - 100);
    L.over('steam', ADV, 'Steam valves', 8); L.over('sg', FEED, 'Feed pump', 8);
    L.read('msiv', 'Main steam', P + 84, y0 - 76, 's'); L.read('adv', 'To air', P + 10, y0 + 24, 's'); L.read('imrppej8ulo', 'Governor', P + 214, y0 - 84, 's'); L.read('imrppeh5hkb', 'Output', P + 330, y0 - 86, 's'); L.read('bdTurbRpm', 'Speed', P + 460, y0 - 86, 's');
    L.read('imsgunuyvon', 'Dump', P + 88, y0 + 38, 's'); L.read('ims3wm0d0bu', 'Steam', P + 86, c + 62, 's'); L.read('imrr1gwi93j', '', P + 86, c + 62, '', '', 31); L.read('imrsgkz4lq0', 'Feed', P + 160, cy + 28, 's');
    L.read('ims3xp168iy', 'Vacuum', P + 482, c + 160 + 10 * z, 's'); L.read('ims3v42jghn', 'Water', P + 482, c + 160 + 10 * z + 56, 's', 'number'); L.read('afwv', 'Valve', P + 56, bot - 148, 's'); L.read('imrmstovyli', 'Aux feed', P + 112, bot - 96, 's');
    return L;
  };
  function sgTemp(L) { var a = L.at.steamGenerator; L.read('imsgt98wjjc', '', a.x + a.w * 0.555, a.y + a.h * 0.125, 'c'); }
  function tops(L, o) {   // the hall's readings in B; the two about cooling stand inside the cooling water's own loop
    L.read('imrppeh5hkb', 'Output', o.out, o.y0 - 34); L.read('bdTurbRpm', '', o.out, o.y0 - 34, '', '', 19); L.read('imrppej8ulo', 'Governor', o.govx, o.y0 + 29, 's'); L.read('imsgunuyvon', 'Dump', o.dumpx, o.y0 + 36, 's');
    var tg = L.at.turbineGenerator, cd = L.at.condenser, tw = L.at.coolingTower, m = (cd.p['cw-return'][1] + tw.p['cold-out'][1]) / 2 - 25; L.lead('imrppeh5hkb', 'turbineGenerator', [o.out - 4, o.y0 - 20], [o.out - 16, o.y0 - 20], [tg.x + tg.w - 14, o.y0 - 8]);
    L.read('ims3xp168iy', 'Vacuum', cd.x + cd.w + 14, m, 's'); L.read('ims3v42jghn', 'Water', tw.x - 78, m, 's', 'number'); L.read('ims3wm0d0bu', 'Steam', 26, o.c + 50, 's'); L.read('imrr1gwi93j', '', 26, o.c + 50, '', '', 31);
    L.read('imrsgkz4lq0', 'Feed', 474, o.fy + 9); L.read('adv', 'To air', 134, o.sy - 60, 's');
  }
  RD.PhoneLayouts = { build: B, width: { a: 680, b: 680, c: 650 }, EXTRA: EXTRA, sheet: sheet };
})();
