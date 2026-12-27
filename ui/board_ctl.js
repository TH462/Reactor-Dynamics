/* RD.BoardCtl: the desktop's control panel (owner's playtest, 2026-12-26). Never on a phone, never with ?board=classic.
 *
 * "We could have the control panel be a part of the sim screen not the diagram. Being a part of the diagram makes the size odd and it would be nice to be able to resize it separate from the diagram."
 * So it is an element of the screen, #ctlCol, between diagram and walkthrough, in screen pixels, with a divider of its own (ui/diagram/board/pwr_board.js, 'c'). It carries the board's classes .pwr-board-stage and .cc, because
 * the board's own tiles stand in it: their look, rings, clicks and sounds are the same by construction. The diagram's stage comes first in the page, so whoever asks for THE stage gets the diagram.
 * ui/board_cards.js builds and fills it and asks here through pp(). Here: what stands in it, its gauges and bars, the readings the Overview adds to the diagram, and the range a walkthrough step asks for. */
(function () {
  'use strict';
  var RD = window.RD = window.RD || {}, NS = 'http://www.w3.org/2000/svg';
  if (RD.BoardChoice && RD.BoardChoice.classic) return;
  var watch = [], gauges = [], aims = [], col = null, stage = null, low = null, own = [];
  function mk(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }
  function put(e, t) { if (e.textContent !== t) e.textContent = t; }
  function sty(e, k, x) { if (e.style[k] !== x) e.style[k] = x; }
  function fin(x) { return typeof x === 'number' && isFinite(x); }

  /* ---- what stands in it. A row: [title, tiles, kind, what]. A tile is moved (it keeps its command, state and light), '~' and '=' are copies of a reading ---- */
  var SPEED = ['imrpk8169ds', 'imrpk8grvcz', 'imrpk8kjsjs'];
  var pinned = [['Control rods', ['imrpk6qzjq8', 'imrpk79mwng'].concat(SPEED), 'rods'], ['Load', ['imro8rmka2y'], 'load']];
  function parts(P) {
    P.reactor.parts = [
      ['Boron', [], [['Boron', ['ims3wy5oym4'], 'title', 'coolant'], ['', ['imrpq29jo7t', 'imrqp6avzkw'], 'aim', 'boron']]],
      ['Shutdown rods', [], [['Shutdown rods', ['imrpnzfsfcx'], 'title'], ['', ['imrpnyaxsb3', 'imrpnyf37ju', 'bdRodMg'], 'keys3']]],
      ['Neutrons', [], [['Neutrons', [], 'title'], ['', [['Startup rate', 'imro6qsncb9'], ['Source range', 'imro6qutiht'], ['Intermediate range', 'imro6rctcgm']], 'tiles'], ['', ['bdOneOverM'], 'keys3']]],
      ['Trips', [], [['Trips', [], 'title'], ['', [['Margin to trip', 'bdDtMargin']], 'tiles'], ['', ['imrsk4xz2dm'], 'keys3']]]
    ];
    var p = P.primary.parts; p[0][2] = [['', [], 'gauge', 'ims2immsvn6'], ['Pressure setting', ['imrsg8b7b9o'], 'box']]; p[4][2][2] = ['', [['Coolant flow', 'imsgteavgid'], ['Seal water', 'bdSealInjection']], 'tiles'];
    var i = P.inventory.parts; i[0][2][2] = ['', [['Injection', 'ims3w1cb6jc'], ['Pressure', '~ims2immsvn6']], 'tiles'];
    i[1] = ['Charging', i[1][1], [['', [], 'gauge', 'ims2immon9z'], ['', ['imsgti1p0rm', 'imsgti0gnpf'], 'balance', 'charge'], ['Charging', ['imrmtg3r8ez', 'imrprbi6ui1', 'imrqn630s3b'], 'named'], ['Flow by hand', ['imrpq48hn3t'], 'box']]];
    i[2] = ['Letdown', i[2][1], [['Letdown', ['imrmtimyxef', 'imrmtin8wm3'], 'named', 'bdLetdownStatus']]];
    i[3][2] = [['Accumulator', [], 'title'], ['', [['Pressure', 'imrppyp0wfo'], ['State', 'imrppztrng1'], ['Water left', 'imrpq0n2ujv']], 'tiles'], ['', ['=imrppxt2aqd', 'bdVlvAccum'], 'side']];
    i[4][2][0] = ['Cooldown system (RHR)', [], 'title']; i[4][2][3] = ['', [['Coolant temp', '~ims2immk7ks'], ['Cooldown rate', 'bdRhrCooldownRate']], 'tiles'];
    var s = P.secondary.parts, afw = s[0], mfw = s[1], msiv = s[2], dump = s[3], air = s[4];
    mfw[2] = [['', [], 'gauge', 'ims2imn1nny'], ['', ['imrsgkz4lq0', 'ims3wm0d0bu'], 'balance', 'feed'], ['Main feed', ['imrsgjmrjfg', 'imrsgjuh7l0', 'imrsgjwq1q0', 'bdMfwRestore'], 'named', 'ims89lnqmip'], ['Feed by hand', ['imro8xhy2me'], 'box']];
    afw[2] = [['Auxiliary feed', ['ims3xw3vue6'], 'title'], ['', ['imrmssr9ihq', 'imrmssoa137'], 'keys3'], ['', [['Flow', 'imrmstovyli'], ['Pressure', 'imrmsu1bl4r']], 'tiles'], ['', ['=imrpp2g2m8k', 'bdVlvAfw'], 'side']];
    dump[2] = [['', [], 'gauge', 'pp_sgp'], ['Steam dump', ['imrppqg6mcc', 'imrppquqg16', 'imrppqxggbj'], 'named'], ['', [['Dump open', 'imsgunuyvon'], ['Holds', 'imrppq5r7kw']], 'tiles'], ['Dump setting', ['ims31tq7mgc'], 'box']];
    air[2] = [['Steam to air', ['bdAdvAuto', 'bdAdvMan', 'bdAdvClose'], 'named', 'bdAdvPct'], ['Opens at', ['bdAdvSp'], 'box']];
    P.secondary.parts = [afw, mfw, msiv, dump, air];
    var t = P.turbine.parts; t[0][2] = [['Turbine', ['imro8ktzs3u', 'imro8lddxi', 'imro8len0oi'], 'named'], ['', [['Speed', 'bdTurbRpm'], ['Governor', 'imrppej8ulo'], ['Steam to it', 'imsgupfprkp']], 'tiles'], ['Load rate', ['bdLoadRate'], 'box']];
    t[1][2] = [['', ['ims3xp168iy'], 'gauge', 'pp_vac'], ['Cooling water', ['ims3v42jghn'], 'box']];
  }
  function words(T) { T.primary = 'Primary pressure'; T.inventory = 'Primary inventory'; }

  /* ---- THE READINGS OF THE DIAGRAM never depend on the open tab (owner, 2026-12-26: "I dontk now if i like different gauges popping up on the diagram with different tabs open."). A switch at its edge, moved only by the player and
   * remembered: Main, the ones that always stand there; All, every reading of the tabs too, smaller and quieter. With Main one more stands at its machine only while it is yellow or red, or its alarm is in, or the workstep names it; it goes
   * after 30 s of being normal, so that it does not blink. Those that had no place on the diagram stand in short lists without a line: [x, y, title, tab, [[name, id]..], class] ---- */
  var KEY = 'RD_CARD_READINGS', every = false, HOLD = 30000; try { every = localStorage.getItem(KEY) === 'all'; } catch (e) {}
  function loud(c) { var m = /^#(..)(..)(..)$/.exec(c || '') || null, q = m ? m.slice(1).map(function (x) { return parseInt(x, 16); }) : (/rgb\((\d+), (\d+), (\d+)/.exec(c || '') || []).slice(1).map(Number); return q.length === 3 && q[0] > 200 && q[2] < 170; }
  function readings(el, G, H, S, small) {
    var now = Date.now(), all = every && !small, rows = el.rows || {}, yes = function (o, i) { var v = S[i] || {}, bad = v.odd || H[i] || i === 'bdTrefDev' && loud(hue()); if (bad) o.till = now + HOLD; return all || !!G[i] || !!bad || o.till > now; };
    Object.keys(el.tags).forEach(function (i) { var t = el.tags[i], y = !!t.always || yes(t, i); if (t.e.hidden === y) t.e.hidden = !y; if (t.l) sty(t.l, 'display', y ? '' : 'none'); });
    Object.keys(rows).forEach(function (i) { var o = rows[i]; sty(o.e, 'visibility', yes(o, i) ? '' : 'hidden'); o.e.classList.toggle('cc-guide', !!G[i]); });
  }
  function choice(h) {
    var e = h.stage.appendChild(mk('div', 'pp-read' + (h.small ? ' pp-top' : ''))), lab; e.style.left = h.x + 'px'; if (h.small) e.style.top = h.y + 'px'; else e.style.bottom = 1600 - h.y + 'px'; e.setAttribute('role', 'group'); e.setAttribute('aria-label', 'Readings on the diagram'); lab = e.appendChild(mk('span', '', 'Readings'));
    [['Main', false], ['All', true]].forEach(function (a) { var b = e.appendChild(mk('button', '', a[0])), set = function () { b.setAttribute('aria-pressed', every === a[1] && !(h.small && every) || h.small && !a[1] ? 'true' : 'false'); }; b.type = 'button'; set();
      if (h.small && a[1]) { b.setAttribute('aria-disabled', 'true'); b.title = 'All readings need a larger window'; } else b.title = a[1] ? 'Show every reading on the diagram' : 'Show the main readings; another one appears when it leaves its limits or a step names it';
      b.addEventListener('click', function (x) { x.stopPropagation(); if (h.small && a[1]) { put(lab, 'All needs a larger window'); setTimeout(function () { put(lab, 'Readings'); }, 4000); return; } if (h.small) return; every = a[1]; try { localStorage.setItem(KEY, every ? 'all' : 'main'); } catch (x) {} [].forEach.call(e.querySelectorAll('button'), function (q) { q.setAttribute('aria-pressed', (q === b) + ''); }); h.tick(); }); });
  }
  var LEFT = 92, LISTS = [
    [436, 402, '', 'reactor', [['Startup rate', 'imro6qsncb9'], ['Source range', 'imro6qutiht'], ['Interm. range', 'imro6rctcgm'], ['ΔREF', 'bdTrefDev'], ['Margin to trip', 'bdDtMargin'], ['Shutdown rods', 'imrpnzfsfcx']], 'pp-two'],
    [713, 590.5, '', 'reactor', [['ΔT hot − cold', 'imro6qpci2d']]],
    [714, 213, '', 'containment', [['Building spray', '=cspray']]],
    [537, 386, '', 'containment', [['Air', '=temp'], ['Fans', '=fans']]],
    [861, 278, '', 'primary', [['Block valve', '=imrppb3kuav']], 'pp-two'],
    [1075, 470, '', 'secondary', [['Valve', '=imrpp2g2m8k']], 'pp-two']
  ];
  function extra(h) {
    var R = {}; choice(h); if (h.small) return R;
    Object.keys(h.tags).forEach(function (i) { if (!h.tags[i].always) h.tags[i].e.classList.add('pp-more'); });
    LISTS.forEach(function (L) { var e = h.stage.appendChild(mk('div', 'pp-list')); e.style.left = L[0] + 'px'; e.style.top = L[1] + 'px'; if (L[5]) e.classList.add(L[5]);
      L[4].forEach(function (r) { var d = e.appendChild(mk('div', 'pp-li')); d.appendChild(mk('span', 'cc-lab', r[0])); d.appendChild(h.copy(r[1])); d.setAttribute('data-tab', L[3]); R[r[1]] = { e: d }; }); e.addEventListener('click', function () { h.show(L[3]); }); }); return R;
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
  /* TWO FLOWS THAT BELONG TOGETHER, as the Halden overview display shows them (feed against steam, charging against letdown): what goes in less what comes out, zero in the middle. Left of it the water gets
   * less, right of it more. full: the end of the scale, near: what a steady plant shows, in gpm; both measured, see BALANCE in test/verify_ctl_ui.js */
  var BAL = { charge: { n: ['Letdown', 'Charging'], full: 60, near: 6, say: ['losing water', 'in balance', 'gaining water'] }, feed: { n: ['Steam', 'Feed'], full: 400, near: 40, say: ['losing water', 'in balance', 'gaining water'] } };
  function balance(k, ids, cell) {
    var e = mk('div', 'pp-bal'), F = BAL[k], t = e.appendChild(mk('div', 'pp-balrow')), half = function (n, i) { var h = t.appendChild(mk('div', 'pp-now')), c = cell(i); h.appendChild(mk('span', 'cc-lab', n)); if (c) h.appendChild(c); };
    half(F.n[0], ids[1]); var mid = t.appendChild(mk('div', 'pp-balbar')), w = mid.appendChild(mk('span', 'cc-lab pp-balsay')); half(F.n[1], ids[0]); var tr = mid.appendChild(mk('div', 'pp-track pp-baltrack')); tr.setAttribute('data-bal', k);
    var z = tr.appendChild(mk('i', 'pp-balok')), m = tr.appendChild(mk('i', 'pp-balmid')), is = tr.appendChild(mk('i', 'pp-is')); z.style.left = 50 - 50 * F.near / F.full + '%'; z.style.width = 100 * F.near / F.full + '%'; m.style.left = '50%';
    aims.push({ bal: k, a: ids[0].replace('~', ''), b: ids[1].replace('~', ''), is: is, w: w }); return e;
  }
  function drawBalance(q, s, c, si) {
    var F = BAL[q.bal], a = parseFloat(c.src(q.a, s).n), b = parseFloat(c.src(q.b, s).n), d = (a - b) / (si ? 0.2271 : 1), ok = fin(d); q.is.hidden = !ok; if (!ok) { put(q.w, ''); return; }
    q.off = q.off ? Math.abs(d) > F.near * 0.8 && Math.sign(d) : Math.abs(d) > F.near && Math.sign(d); sty(q.is, 'left', (50 + 50 * Math.max(-1, Math.min(1, d / F.full))).toFixed(1) + '%'); put(q.w, F.say[(q.off || 0) + 1]);
  }

  /* ---- the rows ---- */
  var kinds = { watch: 1, balance: 1, rods: 1, load: 1, title: 1, aim: 1, gauge: 1, tiles: 1, keys3: 1, named: 1 };
  function row(r, cell) {
    var k = r[2], e = mk('div', 'cc-row pp-row pp-' + k), add = function (h, i) { var c = cell(i); if (c) h.appendChild(c); return c; }, cells = function (list, c) { var h = mk('div', 'cc-cells' + (c ? ' ' + c : '')); list.forEach(function (i) { add(h, i); }); return h; };
    if (k === 'watch') {
      var tt = e.appendChild(mk('b', 'cc-title')), W = function (n, tab, goal, el_) { var d = e.appendChild(mk('div', 'pp-w')); d.appendChild(el_); if (n) d.insertBefore(n, el_); d.addEventListener('click', function () { RD.BoardCards.show(tab); }); d.title = 'Open its controls'; watch.push({ e: d, goal: goal, tab: tab }); }; watch = []; watch.title = tt;
      var hd = mk('div', 'pp-aimrow'), nn = hd.appendChild(mk('div', 'pp-now')); nn.appendChild(mk('span', 'cc-lab', 'Boron')); add(nn, '~ims2jva1ff5'); var tl2 = hd.appendChild(mk('span', 'cc-lab pp-tolab')), bb = bar('boron'); W(hd, 'reactor', 'boron', bb); aims[aims.length - 1].ask = tl2;
      W(null, 'primary', 'ims2immsvn6', gauge('ims2immsvn6', 'flat', [], cell)); W(null, 'inventory', 'ims2immon9z', gauge('ims2immon9z', 'flat', [], cell)); W(null, 'secondary', 'pp_sgp', gauge('pp_sgp', 'flat', [], cell)); W(null, 'secondary', 'feed', balance('feed', ['~imrsgkz4lq0', '~ims3wm0d0bu'], cell));
    }
    if (k === 'title') { e.appendChild(mk('b', 'cc-title', r[0])); r[1].forEach(function (i) { add(e, i); }); if (r[3] === 'coolant') { var ic = e.appendChild(mk('div', 'pp-now pp-far')); ic.appendChild(mk('span', 'cc-lab', 'In the coolant')); add(ic, '~ims2jva1ff5'); } }   // the walkthroughs call it by that name
    if (k === 'keys3') e.appendChild(cells(r[1]));
    if (k === 'named') { var nt = e.appendChild(mk('div', 'pp-name')); nt.appendChild(mk('b', 'cc-title', r[0])); if (r[3]) add(nt, r[3]); e.appendChild(cells(r[1])); }
    if (k === 'gauge') e.appendChild(gauge(r[3], 'flat', r[1], cell));
    if (k === 'tiles') r[1].forEach(function (t) { var d = e.appendChild(mk('div', 'pp-t cc-one')); d.appendChild(mk('span', 'cc-lab', t[0])); add(d, t[1]); });
    if (k === 'balance') e.appendChild(balance(r[3], r[1], cell));
    if (k === 'aim' && r[3] === 'boron') { var l = e.appendChild(mk('div', 'pp-aimrow')); l.appendChild(mk('span', 'cc-lab pp-tolab', 'Boron target')); add(l, r[1][0]); add(l, r[1][1]); e.appendChild(bar('boron')); }
    if (k === 'load') { e.setAttribute('data-sec', 'Load'); var l2 = e.appendChild(mk('div', 'pp-aimrow')), n2 = l2.appendChild(mk('div', 'pp-now')); n2.appendChild(mk('b', 'cc-title', 'Load')); add(n2, '~imrppeh5hkb'); var say = l2.appendChild(mk('span', 'cc-lab pp-say')); l2.appendChild(mk('span', 'cc-lab pp-tolab', 'Target')); add(l2, 'imro8rmka2y'); e.appendChild(bar('load')); aims[aims.length - 1].say = say; }
    if (k === 'rods') {
      e.setAttribute('data-sec', 'Control rods'); var K = r[1], h = e.appendChild(mk('div', 'pp-rodhead')); h.appendChild(mk('b', 'cc-title', r[0])); add(h, '~imrpk4pjcpd'); h.appendChild(bar('rods'));
      var g = e.appendChild(mk('div', 'pp-steer')), gs = g.appendChild(mk('div', 'pp-gs')); gs.appendChild(gauge('pp_dref', 'panel', ['bdTrefDev'], cell)); gs.appendChild(gauge('pp_sur', 'panel', [], cell)).hidden = true;
      var tr = e.appendChild(mk('div', 'pp-three')); [['Coolant temp', '~ims2immk7ks'], ['Its target', null], ['ΔT hot − cold', 'imro6qpci2d']].forEach(function (t) { var d = tr.appendChild(mk('div', 'pp-t cc-one')); d.appendChild(mk('span', 'cc-lab', t[0])); if (t[1]) add(d, t[1]); else aims.push({ tref: d.appendChild(mk('span', 'cc-copy')) }); });
      var kk = g.appendChild(mk('div', 'pp-keys')), sp = cells(K.slice(2), 'pp-speed'); add(kk, K[0]); add(kk, K[1]); var sr = e.appendChild(mk('div', 'pp-sprow')); sr.appendChild(mk('span', 'cc-lab', 'Rod speed')); sr.appendChild(sp);
    }
    return e;
  }

  /* ---- what the walkthrough step asks for: a range to keep or a value to reach, for every gauge that shows that reading ---- */
  var goals = {};
  function want(s, c) {
    var ck = s.instructor && s.instructor.checklist, G = {}, I = s.instruments || {}, si = c.ctx.units && c.ctx.units() === 'SI', T = si ? 1 : 1.8, off = si ? 0 : 32, P = si ? 1 : 145.0377; goals = {}; RD.PanelGoals = G; if (!ck || ck.complete) return;
    var pr = ((RD.MANUAL_PROCEDURES || {}).pwr2 || []).filter(function (p) { return p.id === ck.procedure_id; })[0], st = pr && pr.steps[ck.step_index]; if (!st) return;
    var MAP = { power_pct: ['imrzl4b7g9m', 1, 0], tavg_c: ['ims2immk7ks', T, off], pressure_mpa: ['ims2immsvn6', P, 0], pzr_level_pct: ['ims2immon9z', 1, 0], sg_level_pct: ['ims2imn1nny', 1, 0], subcooling_c: ['ims2immxl2s', T, 0], steam_pressure_mpa: ['pp_sgp', P, 0], startup_rate_dpm: ['pp_sur', 1, 0] };
    var one = function (p, lo, hi, keep) { if (p === 'tavg_tref_dev_c') { var dr = Math.round(I.tavg_tref_dev * T * 10) / 10, out = keep && fin(dr) ? dr < Math.round(lo * T * 10) / 10 || dr > Math.round(hi * T * 10) / 10 : undefined;   /* as the figure reads; Coolant temp is the same question */ G.pp_dref = { lo: lo * T, hi: hi * T, keep: keep, out: out }; if (fin(I.tref)) G.ims2immk7ks = { lo: (I.tref + lo) * T + off, hi: (I.tref + hi) * T + off, keep: keep, out: out }; } else if (p === 'boron_target_ppm') goals.boron = (lo + hi) / 2; else if (p === 'load_cmd_mwe') goals.load = (lo + hi) / 2; else if (MAP[p] && !G[MAP[p][0]]) G[MAP[p][0]] = { lo: lo * MAP[p][1] + MAP[p][2], hi: hi * MAP[p][1] + MAP[p][2], keep: keep }; };
    (st.do || []).forEach(function (d) { if (d.out) one(d.out.p, d.out.lo, d.out.hi, true); if (d.until && d.until.op === '~') one(d.until.p, d.until.v, d.until.v); });
    (st.accs || []).forEach(function (a, i) { if (!a.op || a.p === 'tavg_tref_dev_c' || (ck.accs || [])[i] && ck.accs[i].met && !a.cont) return; var w = a.tol || 0; if (a.op === '~') one(a.p, a.v - w, a.v + w); else one(a.p, a.v, a.v); });
  }

  /* ---- the column. Made before each mount and gone where this panel is not: the diagram's room is measured with it in place ---- */
  function column(on) {
    var app = document.querySelector('.app'); if (col) { if (ro) ro.disconnect(); col.remove(); col = null; } gauges = []; aims = []; low = null; stage = null; RD.PanelGoals = {}; app.classList.toggle('pp-on', on); if (!on) return null;
    col = mk('div', 'pp-col pwr-board-stage bd-cards cc pp'); col.id = 'ctlCol'; col.style.setProperty('--bd-s', '1'); col.setAttribute('role', 'region'); col.setAttribute('aria-label', 'Controls'); app.insertBefore(col, document.querySelector('.right-col'));
    ro = new ResizeObserver(function () { if (again) again(); }); ro.observe(col); return col;   // its gauges are drawn to size, also while the plant is paused
  }
  var again = null, ro = null;

  /* ---- the machines of the open tab: a quiet plate under them and a line under their pipes ---- */
  var marked = '';
  function mark(c) {
    var k = c.page, L = c.LAY, g = c.el.mine; c.el.stage.classList.toggle('pp-ctmt', k === 'containment'); if (g && g.__k === k) return; if (!g) { g = c.el.mine = document.createElementNS(NS, 'svg'); g.setAttribute('class', 'cc-glow pp-mine'); c.el.stage.insertBefore(g, c.el.glow); g.setAttribute('width', 2400); g.setAttribute('height', 1600); }
    g.__k = k; g.textContent = ''; g.setAttribute('class', 'cc-glow pp-mine cc-g-' + ({ secondary: 'secondary', turbine: 'turbine', emergency: 'emergency' }[k] || 'primary'));
    L.ways.forEach(function (w) { if (L.whose[w[0]] !== k) return; var e = document.createElementNS(NS, 'polyline'); e.setAttribute('points', window.StdPipe.pointsAttr(w.slice(1))); e.style.strokeWidth = L.pipes.filter(function (q) { return q[0] === w[0]; })[0][4] + 7; g.appendChild(e); });
    var P = Object.assign({}, L.parts), big = function (i, tab) { var q = L.at[i]; if (q) P[i] = [tab, q.x, q.y, q.w, q.h]; }; big('reactorVessel', 'reactor'); big('steamGenerator', 'secondary');   // the two big ones stand in no list of parts
    Object.keys(P).forEach(function (i) { var a = P[i]; if (k === 'emergency' ? !c.bright[i] : a[0] !== k) return; /* Emergency has no machines of its own: what its keys move */ var e = document.createElementNS(NS, 'rect'), d = 5; [['x', a[1] - d], ['y', a[2] - d], ['width', a[3] + 2 * d], ['height', a[4] + 2 * d], ['rx', 9]].forEach(function (q) { e.setAttribute(q[0], q[1]); }); g.appendChild(e); });
  }

  /* one colour for one reading: ΔREF has its colour from its own gauge, and every copy of it, on the diagram and in the panel, from there */
  function hue() { var gd = gauges.filter(function (q) { return q.id === 'pp_dref'; })[0], n = gd && gd.g.el.querySelector('.bd-ip-val'); return n && n.getAttribute('fill'); }
  function tick(s, c) {
    again = function () { tick(s, c); more(c.el); }; want(s, c); mark(c); var P = (s.instruments || {}).power_range, was = low; if (fin(P)) { if (P < 5) low = true; else if (P > 6 || low === null) low = false; }
    if (c.el.askBox) {   // THIS STEP: what the workstep asks for, above the tab's controls while a walkthrough runs. What the open tab shows itself is not said twice
      var G = RD.PanelGoals || {}, any = false; put(watch.title, 'This step');
      watch.forEach(function (q) { var y = (goals[q.goal] != null || !!G[q.goal]) && q.tab !== c.page; any = any || y; if (q.e.hidden === y) q.e.hidden = !y; }); if (c.el.askBox.hidden === any) { c.el.askBox.hidden = !any; more(c.el); }
    }
    gauges.forEach(function (q) {
      if (/^pp_(dref|sur)$/.test(q.id) && was !== low) q.e.hidden = (q.id === 'pp_sur') !== low; var w = q.e.clientWidth, h = q.e.clientHeight; if (!w || !h) { if (q.id !== 'pp_dref') return; } else { q.o.w = w; q.o.h = h; } var p = props(q.id, s, c); if (p) { p.snap = s; q.g.update(p); }
    });
    var I = s.instruments || {}, si = c.ctx.units && c.ctx.units() === 'SI', t = function (x) { return fin(x) ? (si ? x : x * 1.8 + 32).toFixed(0) : '\u2014'; };
    var dh = hue(); if (dh) c.el.copies.forEach(function (q) { if (q.id === 'bdTrefDev') sty(q.e, 'color', dh); });
    aims.forEach(function (q) {
      if (q.bal) { if (q.is.parentNode.clientWidth) drawBalance(q, s, c, si); return; }
      if (q.tref) { q.tref.innerHTML === '' && (q.tref.appendChild(mk('b', 'cc-n')), q.tref.appendChild(mk('i', 'cc-u', si ? '\u00b0C' : '\u00b0F'))); put(q.tref.firstChild, t(I.tref)); return; }
      if (q.e.clientWidth) drawBar(q, s, c);
    });
  }
  /* A tab longer than the window scrolls, and says so at its foot. Looked at when the tab, the panel's size or the box above it changes, and as it is scrolled: never per frame */
  function more(el) {
    var e = el.more; if (!e) { e = el.more = el.panel.appendChild(mk('button', 'pp-down')); e.type = 'button'; e.addEventListener('click', function () { el.slot.scrollTop += el.slot.clientHeight * 0.7; }); el.slot.addEventListener('scroll', function () { more(el); }); }
    var s = el.slot, b = s.getBoundingClientRect().bottom, L = s.scrollHeight - s.clientHeight - s.scrollTop > 6 ? [].filter.call(s.querySelectorAll('.cc-title'), function (t) { var q = t.getBoundingClientRect(); return q.height && q.bottom > b - 4; }).map(function (t) { return t.textContent; }) : null; e.hidden = !L; if (L) put(e, '\u25be ' + (L.length ? L.slice(0, 2).join(', ') : 'More'));
  }
  RD.BoardCtl = { more: more, extra: extra, readings: readings, LEFT: LEFT, pinned: pinned, parts: parts, words: words, kinds: kinds, row: row, column: column, tick: tick, col: function () { return col; } };
})();
