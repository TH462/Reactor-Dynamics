/* RD.PanelProto: PROTOTYPE, only with ?panel=a or ?panel=b (&dim=light: the plant steps back a little with a tab open; &sat=0: the plant's colours as today).
 *
 * The owner's playtest of 2026-12-26: the panel too large beside the walkthrough, its sections not separate, readings far from their names, no picture of the range to keep, the plant dim and busy.
 * The panel stands in a column of its own between diagram and walkthrough, in screen pixels. It stays a child of the board's stage, scaled back by 1/--bd-s, exactly as the phone's does
 * (ui/board_phone_cards.css): so every handler, glow and painter of the board still reaches it. ui/board_cards.js asks here through pp(). */
(function () {
  'use strict';
  var RD = window.RD = window.RD || {}, Q = location.search || '', m = /[?&]panel=([ab])\b/.exec(Q), v = m && m[1], B = v === 'b', NS = 'http://www.w3.org/2000/svg';
  if (!v || (RD.BoardChoice && RD.BoardChoice.classic)) { RD.PanelProto = { v: null }; return; }
  var watch = [], lists = [], gauges = [], aims = [], col = null, split = null, KEY = 'RD_PANEL_COL', stage = null, wasAt = '', low = null, own = [];
  function mk(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }
  function put(e, t) { if (e.textContent !== t) e.textContent = t; }
  function sty(e, k, x) { if (e.style[k] !== x) e.style[k] = x; }
  function fin(x) { return typeof x === 'number' && isFinite(x); }

  /* ---- what stands in it. A row: [title, tiles, kind, what]. A tile is moved (it keeps its command, state and light), '~' and '=' are copies of a reading ---- */
  var SPEED = ['imrpk8169ds', 'imrpk8grvcz', 'imrpk8kjsjs'];
  var pinned = [['Control rods', ['imrpk6qzjq8', 'imrpk79mwng'].concat(SPEED), 'rods'], ['Load', ['imro8rmka2y'], 'load']];
  function parts(P) {
    P.overview = { parts: [['Watch', [], [['', [], 'watch']]]] };
    P.reactor.parts = [
      ['Boron', [], [['Boron', ['ims3wy5oym4'], 'title'], ['', ['imrpq29jo7t', 'imrqp6avzkw'], 'aim', 'boron']]],
      ['Shutdown rods', [], [['Shutdown rods', ['imrpnzfsfcx'], 'title'], ['', ['imrpnyaxsb3', 'imrpnyf37ju', 'bdRodMg'], 'keys3']]],
      ['Trips', [], [['Core', [], 'title'], ['', [['Startup rate', 'imro6qsncb9'], ['Source range', 'imro6qutiht'], ['Interm. range', 'imro6rctcgm'], ['Margin to trip', 'bdDtMargin']], 'tiles'], ['', ['bdOneOverM', 'imrsk4xz2dm'], 'keys3']]]
    ];
    var p = P.primary.parts; p[0][2] = [['', [], 'gauge', 'ims2immsvn6'], ['Pressure setting', ['imrsg8b7b9o'], 'box']]; p[4][2][2] = ['', [['Coolant flow', 'imsgteavgid'], ['Seal water', 'bdSealInjection']], 'tiles'];
    var i = P.inventory.parts; i[0][2][2] = ['', [['Injection', 'ims3w1cb6jc'], ['Pressure', '~ims2immsvn6']], 'tiles'];
    i[1] = ['Charging', i[1][1], [['', [], 'gauge', 'ims2immon9z'], ['', ['imsgti1p0rm', 'imsgti0gnpf'], 'aim', 'charge'], ['Charging', ['imrmtg3r8ez', 'imrprbi6ui1', 'imrqn630s3b'], 'named'], ['Flow by hand', ['imrpq48hn3t'], 'box']]];
    i[2] = ['Letdown', i[2][1], [['Letdown', ['imrmtimyxef', 'imrmtin8wm3'], 'named', 'bdLetdownStatus']]];
    i[3][2] = [['Accumulator', [], 'title'], ['', [['Pressure', 'imrppyp0wfo'], ['State', 'imrppztrng1'], ['Water left', 'imrpq0n2ujv']], 'tiles'], ['', ['=imrppxt2aqd', 'bdVlvAccum'], 'side']];
    i[4][2][0] = ['Cooldown system (RHR)', [], 'title']; i[4][2][3] = ['', [['Coolant temp', '~ims2immk7ks'], ['Cooldown rate', 'bdRhrCooldownRate']], 'tiles'];
    var s = P.secondary.parts, afw = s[0], mfw = s[1], msiv = s[2], dump = s[3], air = s[4];
    mfw[2] = [['', [], 'gauge', 'ims2imn1nny'], ['', ['imrsgkz4lq0', 'ims3wm0d0bu'], 'aim', 'feed'], ['Main feed', ['imrsgjmrjfg', 'imrsgjuh7l0', 'imrsgjwq1q0', 'bdMfwRestore'], 'named', 'ims89lnqmip'], ['Feed by hand', ['imro8xhy2me'], 'box']];
    afw[2] = [['Auxiliary feed', ['ims3xw3vue6'], 'title'], ['', ['imrmssr9ihq', 'imrmssoa137'], 'keys3'], ['', [['Flow', 'imrmstovyli'], ['Pressure', 'imrmsu1bl4r']], 'tiles'], ['', ['=imrpp2g2m8k', 'bdVlvAfw'], 'side']];
    dump[2] = [['', [], 'gauge', 'pp_sgp'], ['Steam dump', ['imrppqg6mcc', 'imrppquqg16', 'imrppqxggbj'], 'named'], ['', [['Dump open', 'imsgunuyvon'], ['Holds', 'imrppq5r7kw']], 'tiles'], ['Dump setting', ['ims31tq7mgc'], 'box']];
    air[2] = [['Steam to air', ['bdAdvAuto', 'bdAdvMan', 'bdAdvClose'], 'named', 'bdAdvPct'], ['Opens at', ['bdAdvSp'], 'box']];
    P.secondary.parts = [afw, mfw, msiv, dump, air];
    var t = P.turbine.parts; t[0][2] = [['Turbine', ['imro8ktzs3u', 'imro8lddxi', 'imro8len0oi'], 'named'], ['', [['Speed', 'bdTurbRpm'], ['Governor', 'imrppej8ulo'], ['Steam to it', 'imsgupfprkp']], 'tiles'], ['Load rate', ['bdLoadRate'], 'box']];
    t[1][2] = [['', ['ims3xp168iy'], 'gauge', 'pp_vac'], ['Cooling water', ['ims3v42jghn'], 'box']];
  }
  function words(T) { var o = Object.assign({}, T); Object.keys(T).forEach(function (k) { delete T[k]; }); T.overview = 'Overview'; Object.assign(T, o); T.primary = 'Primary pressure'; T.inventory = 'Primary inventory'; }

  /* ---- OVERVIEW: every reading of the tabs on the diagram, at its machine. Those that had no place there stand in short lists without a line: [x, y, title, tab, [[name, id]..]]. The added ones are smaller and quieter ---- */
  var LEFT = 92, LISTS = [
    [436, 402, '', 'reactor', [['Startup rate', 'imro6qsncb9'], ['Source range', 'imro6qutiht'], ['Interm. range', 'imro6rctcgm'], ['ΔREF', 'bdTrefDev'], ['Margin to trip', 'bdDtMargin'], ['Shutdown rods', 'imrpnzfsfcx']], 'pp-two'],
    [713, 590.5, '', 'reactor', [['ΔT hot − cold', 'imro6qpci2d']]],
    [714, 213, '', 'containment', [['Building spray', '=cspray']]],
    [537, 386, '', 'containment', [['Air', '=temp'], ['Fans', '=fans']]],
    [861, 278, '', 'primary', [['Block valve', '=imrppb3kuav']], 'pp-two'],
    [1075, 470, '', 'secondary', [['Valve', '=imrpp2g2m8k']], 'pp-two']
  ];
  function extra(h) {
    Object.keys(h.tags).forEach(function (i) { if (!h.tags[i].always) h.tags[i].e.classList.add('pp-more'); });
    LISTS.forEach(function (L) { var e = h.stage.appendChild(mk('div', 'pp-list')); e.style.left = L[0] + 'px'; e.style.top = L[1] + 'px'; if (L[5]) e.classList.add(L[5]);
      L[4].forEach(function (r) { var d = e.appendChild(mk('div', 'pp-li')); d.appendChild(mk('span', 'cc-lab', r[0])); d.appendChild(h.copy(r[1])); d.setAttribute('data-tab', L[3]); }); lists.push({ e: e, g: L[3] }); e.addEventListener('click', function () { h.show(L[3]); }); });
  }

  /* ---- a gauge of the vital strip, in the panel ---- */
  function gauge(id, size, hid, cell) {
    var e = mk('div', 'pp-g pp-g-' + size), h = e.appendChild(mk('div', 'pp-hid')), o = { size: size, w: 200, h: size === 'panel' ? 118 : 52 }, was = own.filter(function (q) { return q.id === id; })[0];
    (hid || []).forEach(function (i) { var c = cell(i); if (c) h.appendChild(c); });
    if (was) o.from = was.g.memory(); var g = RD.BoardGauges.build({ id: id }, {}, o); e.appendChild(g.el); e.setAttribute('data-g', id); gauges.push({ id: id, e: e, g: g, o: o }); own = own.filter(function (q) { return q.id !== id; }).concat({ id: id, g: g }); return e;
  }
  function props(id, s, c) {
    var I = s.instruments || {}, si = c.ctx.units && c.ctx.units() === 'SI', u = si ? 'SI' : 'US', k = si ? 5 / 9 : 1;
    if (id === 'pp_dref') return { snap: s, unitKey: u, value: I.tavg_tref_dev, min: -25 * k, max: 25 * k, normLo: -5 * k, normHi: 5 * k, view: { lo: -25 * k, hi: 25 * k }, mid: 0, sayGoal: true, signed: true };
    if (id === 'pp_sgp') return { snap: s, unitKey: u, value: I.steam_pressure, min: si ? 4 : 550, max: si ? 8 : 1150, normLo: si ? 4 : 550, normHi: si ? 8 : 1150 };
    if (id === 'pp_vac') return { snap: s, unitKey: u, value: I.condenser_vacuum, min: si ? 68 : 20, max: si ? 102 : 30, normLo: null, normHi: null };
    if (id === 'pp_sur') return { snap: s, unitKey: u, value: I.startup_rate, min: -1, max: 2, normLo: null, normHi: 1, view: { lo: -1, hi: 2 }, mid: 0, sayGoal: true };
    return RD.PwrBoardDriver.compProps({ id: id }, s);
  }

  /* ---- where it is and where it was told to go, on one bar. White triangle: where it is, as in the strip. Open triangle under the bar: where it was told to go ---- */
  var AIM = {
    load: function (s, c) { var C = s.control_state || {}, I = s.instruments || {}, a = I.mwe_output, t = C.load_cmd_mwe, go = fin(t) && Math.abs(t - C.load_target_mwe) > 0.05 && I.turbine_tripped !== true && C.load_rate_mwe_min > 0;
      return { lo: 0, hi: 100, a: a, t: t, goal: goals.load, ends: ['0', '100'], say: go ? (t > a ? 'rising ' : 'falling ') + (+(+C.load_rate_mwe_min).toFixed(1)) + ' MW/min' : 'steady' }; },
    boron: function (s, c) { var a = (s.instruments || {}).boron_analyzer, t = box('imrpq29jo7t'), G = goals.boron, all = [a, t, G].filter(fin), lo = Math.max(0, Math.floor((Math.min.apply(0, all) - 25) / 100) * 100), hi = Math.ceil((Math.max.apply(0, all) + 25) / 100) * 100; return { lo: lo, hi: hi, a: a, t: t, goal: G, ends: [String(lo), String(hi)] }; },
    rods: function (s) { var g = ((s.control_state || {}).rod_groups || [])[0] || {}; return { lo: 0, hi: g.max_steps || 627, a: g.steps, bad: g.insertion_limit_steps, ends: ['in', 'out'] }; }
  };
  function box(id) { var i = document.querySelector('.cc [data-item="' + id + '"] input'), x = i ? parseFloat(i.value) : NaN; return i && document.activeElement === i && aims.box != null ? aims.box : (aims.box = x); }
  function bar(id) {
    var e = mk('div', 'pp-bar'), q = { id: id, e: e, a: e.appendChild(mk('i', 'pp-end')), tr: e.appendChild(mk('div', 'pp-track')), b: e.appendChild(mk('i', 'pp-end')) };
    ['pp-bad', 'pp-fill', 'pp-gap', 'pp-goal', 'pp-to', 'pp-is'].forEach(function (k) { q[k] = q.tr.appendChild(mk('i', k)); }); aims.push(q); return e;
  }
  function drawBar(q, s, c) {
    var o = AIM[q.id](s, c), at = function (x) { return (Math.max(0, Math.min(1, (x - o.lo) / (o.hi - o.lo))) * 100).toFixed(1) + '%'; }, w = function (x) { return (Math.max(0, Math.min(1, x / (o.hi - o.lo))) * 100).toFixed(1) + '%'; };
    put(q.a, o.ends[0]); put(q.b, o.ends[1]); if (!fin(o.a)) return; sty(q['pp-fill'], 'width', at(o.a)); sty(q['pp-is'], 'left', at(o.a)); q['pp-bad'].hidden = !fin(o.bad); if (fin(o.bad)) sty(q['pp-bad'], 'width', at(o.bad));
    var t = fin(o.t); q['pp-to'].hidden = q['pp-gap'].hidden = !t; if (t) { sty(q['pp-to'], 'left', at(o.t)); sty(q['pp-gap'], 'left', at(Math.min(o.a, o.t))); sty(q['pp-gap'], 'width', w(Math.abs(o.t - o.a))); }
    q['pp-goal'].hidden = !fin(o.goal); if (fin(o.goal)) sty(q['pp-goal'], 'left', at(o.goal)); if (q.say) put(q.say, o.say || ''); if (q.ask) put(q.ask, 'target ' + (t ? o.t : '\u2014') + (fin(o.goal) && o.goal !== o.t ? ', step asks for ' + o.goal : ''));
  }
  /* two flows that belong together, on one scale */
  var FLOW = { charge: ['Charging', 'Letdown', 60, 'in', 'out'], feed: ['Feed', 'Steam', 1100, 'in', 'out'] };
  function flows(k, ids, cell) {
    var e = mk('div', 'pp-flows'), F = FLOW[k]; ids.forEach(function (i, n) { var r = e.appendChild(mk('div', 'pp-flow')); r.appendChild(mk('span', 'cc-lab', F[n])); var v0 = r.appendChild(mk('span', 'pp-val')), c = cell(i); if (c) v0.appendChild(c); var tr = r.appendChild(mk('div', 'pp-track')); aims.push({ flow: i.replace('~', ''), max: F[2], f: tr.appendChild(mk('i', 'pp-fill')) }); }); return e;
  }

  /* ---- the rows ---- */
  var kinds = { watch: 1, rods: 1, load: 1, title: 1, aim: 1, gauge: 1, tiles: 1, keys3: 1, named: 1 };
  function row(r, cell) {
    var k = r[2], e = mk('div', 'cc-row pp-row pp-' + k), add = function (h, i) { var c = cell(i); if (c) h.appendChild(c); return c; }, cells = function (list, c) { var h = mk('div', 'cc-cells' + (c ? ' ' + c : '')); list.forEach(function (i) { add(h, i); }); return h; };
    if (k === 'watch') {
      var tt = e.appendChild(mk('b', 'cc-title')), W = function (n, tab, goal, el_) { var d = e.appendChild(mk('div', 'pp-w')); d.appendChild(el_); if (n) d.insertBefore(n, el_); d.addEventListener('click', function () { RD.BoardCards.show(tab); }); d.title = 'Open its controls'; watch.push({ e: d, goal: goal }); }; watch = []; watch.title = tt;
      var hd = mk('div', 'pp-aimrow'), nn = hd.appendChild(mk('div', 'pp-now')); nn.appendChild(mk('span', 'cc-lab', 'Boron')); add(nn, '~ims2jva1ff5'); var tl2 = hd.appendChild(mk('span', 'cc-lab pp-tolab')), bb = bar('boron'); W(hd, 'reactor', 'boron', bb); aims[aims.length - 1].ask = tl2;
      W(null, 'primary', 'ims2immsvn6', gauge('ims2immsvn6', 'flat', [], cell)); W(null, 'inventory', 'ims2immon9z', gauge('ims2immon9z', 'flat', [], cell)); W(null, 'secondary', 'pp_sgp', gauge('pp_sgp', 'flat', [], cell)); W(null, 'secondary', 'feed', flows('feed', ['~imrsgkz4lq0', '~ims3wm0d0bu'], cell));
    }
    if (k === 'title') { e.appendChild(mk('b', 'cc-title', r[0])); r[1].forEach(function (i) { add(e, i); }); }
    if (k === 'keys3') e.appendChild(cells(r[1]));
    if (k === 'named') { var nt = e.appendChild(mk('div', 'pp-name')); nt.appendChild(mk('b', 'cc-title', r[0])); if (r[3]) add(nt, r[3]); e.appendChild(cells(r[1])); }
    if (k === 'gauge') e.appendChild(gauge(r[3], 'flat', r[1], cell));
    if (k === 'tiles') r[1].forEach(function (t) { var d = e.appendChild(mk('div', 'pp-t cc-one')); d.appendChild(mk('span', 'cc-lab', t[0])); add(d, t[1]); });
    if (k === 'aim' && FLOW[r[3]]) e.appendChild(flows(r[3], r[1], cell));
    if (k === 'aim' && r[3] === 'boron') { var l = e.appendChild(mk('div', 'pp-aimrow')), n = l.appendChild(mk('div', 'pp-now')); n.appendChild(mk('span', 'cc-lab', 'Now')); add(n, '~ims2jva1ff5'); l.appendChild(mk('span', 'cc-lab pp-tolab', 'Target')); add(l, r[1][0]); add(l, r[1][1]); e.appendChild(bar('boron')); }
    if (k === 'load') { e.setAttribute('data-sec', 'Load'); var l2 = e.appendChild(mk('div', 'pp-aimrow')), n2 = l2.appendChild(mk('div', 'pp-now')); n2.appendChild(mk('b', 'cc-title', 'Load')); add(n2, '~imrppeh5hkb'); var say = l2.appendChild(mk('span', 'cc-lab pp-say')); l2.appendChild(mk('span', 'cc-lab pp-tolab', 'Target')); add(l2, 'imro8rmka2y'); e.appendChild(bar('load')); aims[aims.length - 1].say = say; }
    if (k === 'rods') {
      e.setAttribute('data-sec', 'Control rods'); var K = r[1], h = e.appendChild(mk('div', 'pp-rodhead')); h.appendChild(mk('b', 'cc-title', r[0])); add(h, '~imrpk4pjcpd'); h.appendChild(bar('rods'));
      if (B) { var tl = e.appendChild(mk('div', 'pp-tiles pp-top4')); [['Coolant temp', '~ims2immk7ks'], ['Its target', null], ['ΔT hot − cold', 'imro6qpci2d'], ['Power', '~imrzl4b7g9m']].forEach(function (t) { var d = tl.appendChild(mk('div', 'pp-t cc-one')); d.appendChild(mk('span', 'cc-lab', t[0])); if (t[1]) add(d, t[1]); else aims.push({ tref: d.appendChild(mk('span', 'cc-copy')) }); }); }
      var g = e.appendChild(mk('div', 'pp-steer')), gs = g.appendChild(mk('div', 'pp-gs')); gs.appendChild(gauge('pp_dref', 'panel', ['bdTrefDev'], cell)); gs.appendChild(gauge('pp_sur', 'panel', [], cell)).hidden = true;
      if (!B) { var tr = e.appendChild(mk('div', 'pp-three')); [['Coolant temp', '~ims2immk7ks'], ['Its target', null], ['ΔT hot − cold', 'imro6qpci2d']].forEach(function (t) { var d = tr.appendChild(mk('div', 'pp-t cc-one')); d.appendChild(mk('span', 'cc-lab', t[0])); if (t[1]) add(d, t[1]); else aims.push({ tref: d.appendChild(mk('span', 'cc-copy')) }); }); }
      var kk = g.appendChild(mk('div', 'pp-keys')), sp = cells(K.slice(2), 'pp-speed'); add(kk, K[B ? 1 : 0]); if (B) kk.appendChild(sp); add(kk, K[B ? 0 : 1]); if (!B) { var sr = e.appendChild(mk('div', 'pp-sprow')); sr.appendChild(mk('span', 'cc-lab', 'Rod speed')); sr.appendChild(sp); }
    }
    return e;
  }

  /* ---- what the walkthrough step asks for: a range to keep or a value to reach, for every gauge that shows that reading ---- */
  var goals = {};
  function want(s, c) {
    var ck = s.instructor && s.instructor.checklist, G = {}, I = s.instruments || {}, si = c.ctx.units && c.ctx.units() === 'SI', T = si ? 1 : 1.8, off = si ? 0 : 32, P = si ? 1 : 145.0377; goals = {}; RD.PanelGoals = G; if (!ck || ck.complete) return;
    var pr = ((RD.MANUAL_PROCEDURES || {}).pwr2 || []).filter(function (p) { return p.id === ck.procedure_id; })[0], st = pr && pr.steps[ck.step_index]; if (!st) return;
    var MAP = { power_pct: ['imrzl4b7g9m', 1, 0], tavg_c: ['ims2immk7ks', T, off], pressure_mpa: ['ims2immsvn6', P, 0], pzr_level_pct: ['ims2immon9z', 1, 0], sg_level_pct: ['ims2imn1nny', 1, 0], subcooling_c: ['ims2immxl2s', T, 0], steam_pressure_mpa: ['pp_sgp', P, 0], startup_rate_dpm: ['pp_sur', 1, 0] };
    var one = function (p, lo, hi) { if (p === 'tavg_tref_dev_c') { G.pp_dref = { lo: lo * T, hi: hi * T }; if (fin(I.tref)) G.ims2immk7ks = { lo: (I.tref + lo) * T + off, hi: (I.tref + hi) * T + off }; } else if (p === 'boron_target_ppm') goals.boron = (lo + hi) / 2; else if (p === 'load_cmd_mwe') goals.load = (lo + hi) / 2; else if (MAP[p] && !G[MAP[p][0]]) G[MAP[p][0]] = { lo: lo * MAP[p][1] + MAP[p][2], hi: hi * MAP[p][1] + MAP[p][2] }; };
    (st.do || []).forEach(function (d) { if (d.out) one(d.out.p, d.out.lo, d.out.hi); if (d.until && d.until.op === '~') one(d.until.p, d.until.v, d.until.v); });
    (st.accs || []).forEach(function (a, i) { if (!a.op || a.p === 'tavg_tref_dev_c' || (ck.accs || [])[i] && ck.accs[i].met && !a.cont) return; var w = a.tol || 0; if (a.op === '~') one(a.p, a.v - w, a.v + w); else one(a.p, a.v, a.v); });
  }

  /* ---- the column ---- */
  function wide() { var w = 0; try { w = parseFloat(localStorage.getItem(KEY)) || 0; } catch (e) {} return Math.max(320, Math.min(620, w || (innerWidth >= 2200 ? 424 : innerWidth >= 1700 ? 380 : 336))); }
  function column(on, st) {
    var app = document.querySelector('.app'); app.classList.toggle('pp-on', on); stage = st; lists = []; gauges = []; aims = []; wasAt = ''; low = null;
    if (st) { st.classList.toggle('pp-light', !!RD.PanelProto.light); st.classList.toggle('pp-sat', !/[?&]sat=0\b/.test(Q)); } if (!on || col) return;
    app.style.setProperty('--ctl-w', wide() + 'px'); if (innerWidth >= 2200 && !app.style.getPropertyValue('--bottomrow-h')) app.style.setProperty('--bottomrow-h', '222px');
    var held = null; try { held = (localStorage.getItem(KEY) || '').split(',')[1]; } catch (e) {} if (held) { app.style.setProperty('--simcol-w', held + 'px'); app.setAttribute('data-pp-held', ''); }
    col = mk('div', 'pp-col'); col.id = 'ctlCol'; app.insertBefore(col, app.firstChild); split = mk('div', 'pp-split bd-split bd-split-v2'); split.title = 'Drag to resize the controls. Double-click to reset.'; app.appendChild(split);
    var x0 = 0, w0 = 0, go = false, set = function (w) { app.style.setProperty('--ctl-w', w + 'px'); window.dispatchEvent(new Event('resize')); };
    split.addEventListener('pointerdown', function (e) { e.preventDefault(); go = true; x0 = e.clientX; w0 = col.offsetWidth; app.style.setProperty('--simcol-w', document.querySelector('.right-col').offsetWidth + 'px'); app.setAttribute('data-pp-held', ''); split.setPointerCapture(e.pointerId); split.classList.add('bd-dragging'); });
    split.addEventListener('pointermove', function (e) { if (go) set(Math.max(320, Math.min(620, w0 + x0 - e.clientX))); });
    ['pointerup', 'pointercancel'].forEach(function (n) { split.addEventListener(n, function () { if (!go) return; go = false; split.classList.remove('bd-dragging'); try { localStorage.setItem(KEY, col.offsetWidth + ',' + document.querySelector('.right-col').offsetWidth); } catch (e) {} }); });
    split.addEventListener('dblclick', function () { try { localStorage.removeItem(KEY); } catch (e) {} app.removeAttribute('data-pp-held'); set(wide()); });
    new ResizeObserver(function () { if (last) place(last); if (again) again(); }).observe(col);
  }
  var last = null, again = null;
  /* over its column, at true pixels */
  function place(el) {
    last = el; if (!col || !stage || !stage.isConnected) return; var r = col.getBoundingClientRect(), q = stage.getBoundingClientRect(), s = parseFloat(stage.style.getPropertyValue('--bd-s')) || 1, k = [r.left - q.left, r.top - q.top, r.width, r.height, s].join(); if (k === wasAt) return; wasAt = k;
    var p = el.panel.style; p.left = (r.left + 8 - q.left) / s + 'px'; p.top = (r.top + 8 - q.top) / s + 'px'; p.width = r.width - 16 + 'px'; p.height = r.height - 16 + 'px'; p.transform = 'scale(' + 1 / s + ')';
    /* the stage is far larger than its window: cut to the diagram and the column, for the eye and the pointer */
    var w = stage.parentNode, b = w.getBoundingClientRect(), x0 = r.left - b.left - 3, x1 = r.right - b.left + 3, y0 = r.top - b.top - 2, y1 = r.bottom - b.top + 2, H = b.height; w.style.clipPath = 'polygon(' + [[0, 0], [x0, 0], [x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, H], [0, H]].map(function (q) { return q[0].toFixed(1) + 'px ' + q[1].toFixed(1) + 'px'; }).join(',') + ')';
    var a = document.querySelector('.app').getBoundingClientRect(); split.style.left = r.left - a.left - 9 + 'px'; split.style.width = '9px';
  }

  /* ---- the machines of the open tab: a quiet plate under them and a line under their pipes ---- */
  var marked = '';
  function mark(c) {
    var k = c.page, L = c.LAY, g = c.el.mine; if (g && g.__k === k) return; if (!g) { g = c.el.mine = document.createElementNS(NS, 'svg'); g.setAttribute('class', 'cc-glow pp-mine'); c.el.stage.insertBefore(g, c.el.glow); g.setAttribute('width', 2400); g.setAttribute('height', 1600); }
    g.__k = k; g.textContent = ''; g.setAttribute('class', 'cc-glow pp-mine cc-g-' + ({ secondary: 'secondary', turbine: 'turbine', emergency: 'emergency' }[k] || 'primary'));
    L.ways.forEach(function (w) { if (L.whose[w[0]] !== k) return; var e = document.createElementNS(NS, 'polyline'); e.setAttribute('points', window.StdPipe.pointsAttr(w.slice(1))); e.style.strokeWidth = L.pipes.filter(function (q) { return q[0] === w[0]; })[0][4] + 7; g.appendChild(e); });
    Object.keys(L.parts).forEach(function (i) { var a = L.parts[i]; if (a[0] !== k || /reactorVessel|steamGenerator/.test(i)) return; var e = document.createElementNS(NS, 'rect'), d = 5; [['x', a[1] - d], ['y', a[2] - d], ['width', a[3] + 2 * d], ['height', a[4] + 2 * d], ['rx', 9]].forEach(function (q) { e.setAttribute(q[0], q[1]); }); g.appendChild(e); });
  }

  function tick(s, c) { again = function () { tick(s, c); }; try { tick0(s, c); } catch (e) { console.error('PP', e.stack); } }
  function tick0(s, c) {
    place(c.el); want(s, c); mark(c); var P = (s.instruments || {}).power_range, was = low; if (fin(P)) { if (P < 5) low = true; else if (P > 6 || low === null) low = false; }
    var gd = gauges.filter(function (q) { return q.id === 'pp_dref'; })[0], hue = gd && gd.g.el.querySelector('.bd-ip-val').getAttribute('fill'); if (hue) c.el.copies.forEach(function (q) { if (q.id === 'bdTrefDev') sty(q.e, 'color', hue); });   // one colour for one reading
    if (c.page === 'overview') {   // what the step names; without a step, what no gauge of the strip shows
      var G = RD.PanelGoals || {}, ck = s.instructor && s.instructor.checklist, st = !!(ck && !ck.complete), any = watch.some(function (q) { return goals[q.goal] != null || G[q.goal]; }); put(watch.title, st && any ? 'This step' : 'Worth watching');
      watch.forEach(function (q) { var y = st && any ? goals[q.goal] != null || !!G[q.goal] : /^(boron|pp_sgp|feed)$/.test(q.goal); if (q.e.hidden === y) q.e.hidden = !y; });
    }
    lists.forEach(function (q) { var y = !c.open || c.open === q.g || RD.PanelProto.all; if (q.e.hidden === y) q.e.hidden = !y; }); c.el.stage.classList.toggle('pp-over', !c.open);
    gauges.forEach(function (q) {
      if (/^pp_(dref|sur)$/.test(q.id) && was !== low) q.e.hidden = (q.id === 'pp_sur') !== low; var w = q.e.clientWidth, h = q.e.clientHeight; if (!w || !h) return; q.o.w = w; q.o.h = h; var p = props(q.id, s, c); if (p) { p.snap = s; q.g.update(p); }
    });
    var I = s.instruments || {}, si = c.ctx.units && c.ctx.units() === 'SI', t = function (x) { return fin(x) ? (si ? x : x * 1.8 + 32).toFixed(0) : '\u2014'; };
    aims.forEach(function (q) {
      if (q.flow) { var f = c.src(q.flow, s), n = parseFloat(f.n); sty(q.f, 'width', fin(n) ? Math.min(100, n / (si ? q.max * 0.2271 : q.max) * 100).toFixed(1) + '%' : '0%'); return; }
      if (q.tref) { q.tref.innerHTML === '' && (q.tref.appendChild(mk('b', 'cc-n')), q.tref.appendChild(mk('i', 'cc-u', si ? '\u00b0C' : '\u00b0F'))); put(q.tref.firstChild, t(I.tref)); return; }
      if (q.e.clientWidth) drawBar(q, s, c);
    });
  }
  RD.PanelProto = { v: v, light: /[?&]dim=light\b/.test(Q), all: /[?&]all=1\b/.test(Q), extra: extra, LEFT: LEFT, pinned: pinned, parts: parts, words: words, kinds: kinds, row: row, column: column, place: place, tick: tick };
})();
