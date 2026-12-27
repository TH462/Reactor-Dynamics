/* RD.BoardCtl: the desktop's control panel (owner's playtest, 2026-12-26). Never on a phone, never with ?board=classic.
 *
 * "We could have the control panel be a part of the sim screen not the diagram. Being a part of the diagram makes the size odd and it would be nice to be able to resize it separate from the diagram."
 * So it is an element of the screen, #ctlCol, between diagram and walkthrough, in screen pixels, with a divider of its own (ui/diagram/board/pwr_board.js, 'c'). It carries the board's classes .pwr-board-stage and .cc, because
 * the board's own tiles stand in it: their look, rings, clicks and sounds are the same by construction. The diagram's stage comes first in the page, so whoever asks for THE stage gets the diagram.
 * ui/board_cards.js builds and fills it and asks here through pp(). Here: what stands in it, the readings of the diagram, which reading belongs to which control, and the range a walkthrough step asks for. */
(function () {
  'use strict';
  var RD = window.RD = window.RD || {}, NS = 'http://www.w3.org/2000/svg';
  if (RD.BoardChoice && RD.BoardChoice.classic) return;
  var gauges = [], aims = [], col = null, stage = null, low = null, own = [];
  function mk(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }
  function put(e, t) { if (e.textContent !== t) e.textContent = t; }
  function sty(e, k, x) { if (e.style[k] !== x) e.style[k] = x; }
  function fin(x) { return typeof x === 'number' && isFinite(x); }

  /* ---- what stands in it: CONTROLS (owner, 2026-12-26: "I'm wondering if we go with the full diagram and just controls on the control panel without extra indications."). A reading stands in the diagram or in the strip over it, not here;
   * the few that are here belong to one key: ΔREF to the rods, what boron and load are now to their targets, and what an automatic is doing where the lit key does not say it.
   * One line per control, name left, keys right, in the same three columns in every tab: 1 AUTO or OPEN, 2 by hand, ON, START, 3 OFF, STOP, CLOSE, TRIP. A box takes 1 and 2, a wide key 2 and 3, the rods' keys half each.
   * A row: [title, ['id@place', ..], 'q', how]. how: w the word of the automatic, f the figure it has now, s a second line of the control above it. A tile is moved (it keeps its command, state and light), '~' and '=' are copies of a reading ---- */
  var PLACE = { 1: '2 / 4', 2: '4 / 6', 3: '6 / 8', 12: '2 / 6', 23: '4 / 8', a: '2 / 5', b: '5 / 8' };
  function Q(t, k, how) { return [t, k ? k.split(' ') : [], 'q', how || {}]; }
  var pinned = [Q('Control rods', 'imrpk6qzjq8@a imrpk79mwng@b', { sec: 'Control rods', big: 1 }), Q('Rod speed', 'imrpk8169ds@1 imrpk8grvcz@2 imrpk8kjsjs@3', { sec: 'Control rods', s: 1 }), ['', ['bdTrefDev'], 'dev'], Q('Load', 'imro8rmka2y@12', { sec: 'Load', f: '~imrppeh5hkb', rate: 1 })];
  var AFW = Q('Auxiliary feed', 'imrmssr9ihq@1 imrmssoa137@3', { w: 'ims3xw3vue6' }), SIS = Q('Safety injection', 'imrle1mc0lk@1 imrldymb837@2 imrldz0wqds@3', { w: 'ims3w61jjbi' }), PORV = Q('Relief valve', 'bdVlvPorv@3'), BLOCK = Q('Block valve', 'bdVlvBlock@3'), MSIV = Q('Main steam valve', 'bdVlvMsiv@3'),
    DUMP = [Q('Steam dump', 'imrppqg6mcc@1 imrppquqg16@2 imrppqxggbj@3'), Q('Dump setting', 'ims31tq7mgc@12', { s: 1 })], AIR = Q('Steam to air', 'bdAdvAuto@1 bdAdvMan@2 bdAdvClose@3'), RCP = Q('Reactor coolant pump', 'imrsjy1m9g@2 imrsjy59pnu@3'), MG = Q('Rod drive power', 'bdRodMg@23');
  function copyOf(r) { var o = Object.assign({}, r[3]); if (o.w) o.w = '~' + o.w; return [r[0], r[1], r[2], o]; }   // the word stands in its own tab; Emergency shows a copy
  function parts(P) {
    var set = function (tab, n, list) { P[tab].parts.filter(function (m) { return m[0] === n; })[0][2] = list; };
    P.reactor.parts = [
      ['Boron', [], [Q('Boron', 'imrpq29jo7t@12 imrqp6avzkw@3', { f: '~ims2jva1ff5', w: 'ims3wy5oym4' })]],
      ['Shutdown rods', [], [Q('Shutdown rods', 'imrpnyaxsb3@a imrpnyf37ju@b'), MG]],
      ['Neutrons', [], [Q('Neutrons', 'bdOneOverM@23')]],
      ['Trips', [], [Q('Trips', 'imrsk4xz2dm@23')]]
    ];
    set('primary', 'Pressurizer', [Q('Pressure setting', 'imrsg8b7b9o@12')]);
    set('primary', 'Heaters', [Q('Heaters', 'imro969lnex@1 imro96ei9hd@2 imro96h8lip@3'), Q('Power by hand', 'imro96mj15p@12', { s: 1 })]);
    set('primary', 'Spray', [Q('Spray', 'imro8zestdm@1 imro900yzeq@2 imro901sddd@3'), Q('Spray by hand', 'imro929i738@12', { s: 1 })]);
    set('primary', 'Relief valves', [PORV, BLOCK]); set('primary', 'Coolant pump', [RCP]);
    set('inventory', 'Safety injection', [SIS]);
    set('inventory', 'Charging', [Q('Charging', 'imrmtg3r8ez@1 imrprbi6ui1@2 imrqn630s3b@3'), Q('Flow by hand', 'imrpq48hn3t@12', { s: 1 })]);
    set('inventory', 'Letdown', [Q('Letdown', 'imrmtimyxef@1 imrmtin8wm3@3', { w: 'bdLetdownStatus' })]);
    set('inventory', 'Accumulator', [Q('Accumulator valve', 'bdVlvAccum@3')]);
    set('inventory', 'Cooldown system', [Q('Cooldown (RHR)', 'ims3wg27iif@1 ims3xfeye1q@3'), Q('Cooler flow', 'ims3xu86zm5@12', { s: 1 })]);
    set('secondary', 'Auxiliary feed', [AFW, Q('Auxiliary feed valve', 'bdVlvAfw@3', { s: 1 })]);
    set('secondary', 'Main feed', [Q('Main feed', 'imrsgjmrjfg@1 imrsgjuh7l0@2 imrsgjwq1q0@3', { w: 'ims89lnqmip' }), Q('Feed by hand', 'imro8xhy2me@12 bdMfwRestore@3', { s: 1 })]);
    set('secondary', 'Main steam valve', [MSIV]); set('secondary', 'Steam dump', DUMP); set('secondary', 'Steam to air', [AIR, Q('Opens at', 'bdAdvSp@12', { s: 1 })]);
    set('turbine', 'Turbine', [Q('Turbine', 'imro8ktzs3u@1 imro8lddxi@2 imro8len0oi@3'), Q('Load rate', 'bdLoadRate@12', { s: 1 })]); set('turbine', 'Condenser', [Q('Cooling water', 'ims3v42jghn@12')]);
    P.containment.parts = [['Cooling', [], [['Nothing here is worked by hand. The fans run by themselves, and the water spray starts by itself at 30 psig (207 kPa).', [], 'text']]]];
  }
  var emergency = [['Safety injection', [], [copyOf(SIS)]], ['Shutdown rods', [], [MG]], ['Auxiliary feed', [], [copyOf(AFW)]], ['Relief valves', [], [PORV, BLOCK]], ['Main steam valve', [], [MSIV]], ['Steam dump', [], DUMP], ['Steam to air', [], [AIR]], ['Coolant pump', [], [RCP]]];

  /* ---- A CONTROL AND ITS READING. While a control is pointed at, its readings are marked in the diagram and the strip, and one that Main leaves out stands there; it stays 30 s after the control was worked ---- */
  var SEE = {}, seen = {}, used = {}, retag = null, STAY = 30000;
  [['imrpk6qzjq8 imrpk79mwng imrpk8169ds imrpk8grvcz imrpk8kjsjs', 'imrpk4pjcpd'], ['imrpnyaxsb3 imrpnyf37ju', 'imrpnzfsfcx'], ['bdRodMg', 'imrpk4pjcpd imrpnzfsfcx'], ['bdOneOverM', 'imro6qutiht imro6rctcgm imro6qsncb9'], ['imrsk4xz2dm', 'bdDtMargin'],
    ['imrpq29jo7t imrqp6avzkw', 'ims2jva1ff5'], ['imrsjy1m9g imrsjy59pnu', 'imsgteavgid bdSealInjection'], ['imrsg8b7b9o', 'ims2immsvn6'], ['imro969lnex imro96ei9hd imro96h8lip imro96mj15p', 'ims5gprvl7n ims2immsvn6'], ['imro8zestdm imro900yzeq imro901sddd imro929i738', 'imsgt6qmdgx ims2immsvn6'],
    ['bdVlvPorv', 'ims2jf7fv7m bdPrtPress'], ['bdVlvBlock', '=imrppb3kuav'], ['imrsgjmrjfg imrsgjuh7l0 imrsgjwq1q0 bdMfwRestore imro8xhy2me', 'imrsgkz4lq0 ims2imn1nny'], ['imrmssr9ihq imrmssoa137', 'imrmstovyli imrmsu1bl4r'], ['bdVlvAfw', '=imrpp2g2m8k'], ['bdVlvMsiv', '=imrpp99kx2y'],
    ['imrppqg6mcc imrppquqg16 imrppqxggbj ims31tq7mgc', 'imsgunuyvon imrppq5r7kw bdSgPress'], ['bdAdvAuto bdAdvMan bdAdvClose bdAdvSp', 'bdAdvPct bdSgPress'], ['imro8rmka2y bdLoadRate', 'imrppeh5hkb'], ['imro8ktzs3u imro8lddxi imro8len0oi', 'bdTurbRpm imrppej8ulo imsgupfprkp'], ['ims3v42jghn', 'ims3xp168iy'],
    ['imrmtg3r8ez imrprbi6ui1 imrqn630s3b imrpq48hn3t', 'imsgti1p0rm ims2immon9z'], ['imrmtimyxef imrmtin8wm3', 'imsgti0gnpf ims2immon9z'], ['imrle1mc0lk imrldymb837 imrldz0wqds', 'ims3w1cb6jc ims3w1lj7n6'], ['bdVlvAccum', '=imrppxt2aqd imrppyp0wfo'], ['ims3wg27iif ims3xfeye1q ims3xu86zm5', 'bdRhrCooldownRate ims2immk7ks']
  ].forEach(function (a) { a[0].split(' ').forEach(function (i) { SEE[i] = a[1].split(' '); }); });
  function lit() { [].forEach.call(document.querySelectorAll('.pwr-board-stage:not(.pp-col) :is(.cc-tag, .pp-li, .bd-tile)'), function (e) { var i = e.getAttribute('data-tag') || e.getAttribute('data-li') || e.getAttribute('data-item'); e.classList.toggle('pp-lit', !!seen[i]); }); }
  function point(ids) { var n = {}; ids.forEach(function (i) { (SEE[i] || []).forEach(function (r) { n[r] = 1; }); }); if (Object.keys(n).join() === Object.keys(seen).join()) return; seen = n; if (retag) retag(); lit(); }
  function worked(e) { var t = e.target.closest && e.target.closest('.cc-tile[data-item]'), i = t && t.getAttribute('data-item'); if (!SEE[i] || e.type === 'keydown' && /^(Tab|Shift)$/.test(e.key)) return; SEE[i].forEach(function (r) { used[r] = Date.now() + STAY; }); if (retag) { retag(); setTimeout(function () { if (retag) retag(); }, STAY + 50); } }
  function words(T) { T.primary = 'Primary pressure'; T.inventory = 'Primary inventory'; }

  /* ---- THE READINGS OF THE DIAGRAM never depend on the open tab (owner, 2026-12-26: "I dontk now if i like different gauges popping up on the diagram with different tabs open."). A switch at its edge, moved only by the player and
   * remembered: Main, the ones that always stand there; All, every reading of the tabs too, smaller and quieter. With Main one more stands at its machine only while it is yellow or red, or its alarm is in, or the workstep names it; it goes
   * after 30 s of being normal, so that it does not blink. Those that had no place on the diagram stand in short lists without a line: [x, y, title, tab, [[name, id]..], class] ---- */
  var KEY = 'RD_CARD_READINGS', every = false, HOLD = 30000; try { every = localStorage.getItem(KEY) === 'all'; } catch (e) {}
  function loud(c) { var m = /^#(..)(..)(..)$/.exec(c || '') || null, q = m ? m.slice(1).map(function (x) { return parseInt(x, 16); }) : (/rgb\((\d+), (\d+), (\d+)/.exec(c || '') || []).slice(1).map(Number); return q.length === 3 && q[0] > 200 && q[2] < 170; }
  function readings(el, G, H, S, small) {
    var now = Date.now(), all = every && !small, rows = el.rows || {}, yes = function (o, i) { var v = S[i] || {}, bad = v.odd || H[i] || RUNS[i] && parseFloat(v.n) > 0 || i === 'bdTrefDev' && loud(hue()); if (bad) o.till = now + HOLD; return all || !!G[i] || !!bad || !!seen[i] || used[i] > now || o.till > now; };
    Object.keys(el.tags).forEach(function (i) { var t = el.tags[i], y = !!t.always || yes(t, i); if (t.e.hidden === y) t.e.hidden = !y; if (!t.always) t.e.classList.toggle('pp-odd', !!(t.till > now)); var al = (S[i] || {}).odd ? S[i].c : ''; if (t.al !== al) { t.al = al; if (al) t.e.style.setProperty('--al', al); else t.e.style.removeProperty('--al'); } if (t.l) sty(t.l, 'display', y ? '' : 'none'); });
    Object.keys(rows).forEach(function (i) { var o = rows[i]; sty(o.e, 'visibility', yes(o, i) ? '' : 'hidden'); o.e.classList.toggle('cc-guide', !!G[i]); });
  }
  function choice(h) {
    var e = h.stage.appendChild(mk('div', 'pp-read pp-top' + ' pp-tight')), lab; e.style.left = h.x + 'px'; e.style.top = h.y + 'px'; e.setAttribute('role', 'group'); e.setAttribute('aria-label', 'Readings on the diagram'); lab = e.appendChild(mk('span', '', 'Readings'));
    [['Main', false], ['All', true]].forEach(function (a) { var b = e.appendChild(mk('button', '', a[0])), set = function () { b.setAttribute('aria-pressed', every === a[1] && !(h.small && every) || h.small && !a[1] ? 'true' : 'false'); }; b.type = 'button'; set();
      if (h.small && a[1]) { b.setAttribute('aria-disabled', 'true'); b.title = 'All readings need a larger window'; } else b.title = a[1] ? 'Show every reading on the diagram' : 'Show the main readings; another one appears when it leaves its limits or a step names it';
      b.addEventListener('click', function (x) { x.stopPropagation(); if (h.small && a[1]) { put(lab, 'All needs a larger window'); setTimeout(function () { put(lab, 'Readings'); }, 4000); return; } if (h.small) return; every = a[1]; try { localStorage.setItem(KEY, every ? 'all' : 'main'); } catch (x) {} [].forEach.call(e.querySelectorAll('button'), function (q) { q.setAttribute('aria-pressed', (q === b) + ''); }); h.tick(); }); });
  }
  var LISTS = [
    [541, 376, '', 'reactor', [['Startup rate', 'imro6qsncb9']]], [541, 391, '', 'reactor', [['Source', 'imro6qutiht']]], [625, 391, '', 'reactor', [['Interm.', 'imro6rctcgm']]],
    [757, 590.5, '', 'reactor', [['ΔT hot − cold', 'imro6qpci2d']]],
    [641, 'gauge', '', 'reactor', [['To trip', 'bdDtMargin']], 'pp-two'],   // in the head of the Reactor power gauge
    [736, 213, '', 'containment', [['Building spray', '=cspray']]],
    [541, 361, '', 'containment', [['Air', '=temp']]], [630, 361, '', 'containment', [['Fans', '=fans']]],
    [905, 278, '', 'primary', [['Block valve', '=imrppb3kuav']], 'pp-two'],
    [1133, 470, '', 'secondary', [['Valve', '=imrpp2g2m8k']], 'pp-two'],
    [1072, 394, '', 'secondary', [['Dump holds', 'imrppq5r7kw']], 'pp-two'],
    [1293, 335, '', 'turbine', [['Turbine steam', 'imsgupfprkp']], 'pp-two'],
    [753, 690, '', 'inventory', [['Valve', '=imrppxt2aqd']]], [914, 749, '', 'inventory', [['', 'imrppztrng1']]]
  ];
  var RUNS = { ims3w1cb6jc: 1, imrmstovyli: 1 };   // injection and auxiliary feed: any flow is out of the ordinary
  /* A BOX ROUND A READING (owner, 2026-12-26: "a faint grey box when in normal just to keep a box around an indication? The leader line could come off this box."). Room for it beside the pipes, and each line starts at its edge: PX, PY as the rule .cc-tag::before
   * in ui/board_ctl.css draws it. A box keeps the widest figure it has held, so that it does not breathe with the digits */
  var MOVE = { big: { imrr4g29a7c: [8, 5], imsgteavgid: [-24.4, 4.9], imrsgkz4lq0: [2, 8], ims2jva1ff5: [0, 6], imrr4fnxhlc: [0, -3], imrpk4pjcpd: [2, -5], ims3wm0d0bu: [6, 2] }, small: { imrr4g29a7c: [12, 1], imrr4fnxhlc: [-3, 0], imrsgkz4lq0: [-9, 7], imrppeh5hkb: [-3, -8], ims2jva1ff5: [0, 6], ims3wm0d0bu: [4, 5], imrpk4pjcpd: [-6, -44], imsgteavgid: [-12, 10] } }, PX = 5, PY = 3,
    WIDE = { imrr4fnxhlc: '610', imrr4g29a7c: '610', imsgteavgid: '110', imrpk4pjcpd: '627', ims3wm0d0bu: '1000', imrsgkz4lq0: '1000', imrppeh5hkb: '100', ims2jva1ff5: '2500' };   // the longest value each can show: its box has that width from the start
  function widest(t, i) { var n = t.e.querySelector('.cc-n'), was = n.textContent, w; if (!t.e.offsetWidth) return; if (was.length < WIDE[i].length) n.textContent = WIDE[i]; w = t.e.offsetWidth; n.textContent = was; t.wide = true; t.e.style.minWidth = w + 'px'; }
  function ends(el) {
    Object.keys(el.tags).forEach(function (i) {
      var t = el.tags[i], e = t.e; if (WIDE[i] && !t.wide) widest(t, i); var w = e.offsetWidth; if (!t.l || !w || t.w >= w) return; t.w = w; e.style.minWidth = w + 'px'; var x0 = e.offsetLeft - PX, y0 = e.offsetTop - PY, x1 = x0 + w + 2 * PX, y1 = y0 + e.offsetHeight + 2 * PY, L = t.l.querySelector('polyline');
      var P = t.pts || (t.pts = L.getAttribute('points').trim().split(/\s+/).map(function (q) { return q.split(',').map(Number); })), n = P.length - 1, z = P[n], a = P[n - 1], q = [Math.max(x0, Math.min(x1, z[0])), Math.max(y0, Math.min(y1, z[1]))];
      if (P.length > 2 && !(z[0] >= x0 && z[0] <= x1 || z[1] >= y0 && z[1] <= y1)) { var b = [Math.max(x0, Math.min(x1, a[0])), Math.max(y0, Math.min(y1, a[1]))]; L.setAttribute('points', [b, a, z].map(function (k) { return k.join(','); }).join(' ')); } else L.setAttribute('points', q.join(',') + ' ' + z.join(','));
    });
  }
  var SECOND = ['ims3w1cb6jc', 'imrmstovyli', 'bdCtmtPress', 'bdTurbRpm', 'ims3xp168iy', 'imsgti0gnpf', 'imsgti1p0rm', 'imsgt6qmdgx', 'ims5gprvl7n'];   // injection, auxiliary feed, containment, turbine speed, vacuum, letdown, charging, spray, heaters
  function extra(h) {
    var R = {}, M = MOVE[h.small ? 'small' : 'big']; retag = h.tick; choice(h);
    /* TWO RANKS, fixed (owner, 2026-12-26: "On the diagram we could have primary and secondary indications. The secondary ones are hidden with the switch. These could be physically smaller and less prominent than primary.") */
    SECOND.forEach(function (i) { if (h.tags[i]) h.tags[i].always = 0; }); Object.keys(M).forEach(function (i) { var t = h.tags[i], k = t && t.e.style.right ? 'right' : 'left'; if (t) { t.e.style[k] = parseFloat(t.e.style[k]) + (k === 'right' ? -1 : 1) * M[i][0] + 'px'; t.e.style.top = parseFloat(t.e.style.top) + M[i][1] + 'px'; } }); if (h.small) return R;
    Object.keys(h.tags).forEach(function (i) { if (!h.tags[i].always) h.tags[i].e.classList.add('pp-more'); });
    LISTS.forEach(function (L) { var e = h.stage.appendChild(mk('div', 'pp-list')); e.style.left = L[0] + 'px'; e.style.top = (L[1] === 'gauge' ? h.top + 5 : L[1]) + 'px'; if (L[5]) e.classList.add(L[5]);
      L[4].forEach(function (r) { var d = e.appendChild(mk('div', 'pp-li')); d.appendChild(mk('span', 'cc-lab', r[0])); d.appendChild(h.copy(r[1])); d.setAttribute('data-tab', L[3]); d.setAttribute('data-li', r[1]); R[r[1]] = { e: d, tab: L[3] }; }); e.addEventListener('click', function () { h.show(L[3]); }); }); return R;
  }

  /* ---- ΔREF, the one gauge of the panel: a quiet bar beside the rods. The figure's colour comes from the gauge of the strip's make, built but not shown, so that yellow means the same here, there and in the diagram ---- */
  function gauge(id, cell) {
    var e = mk('div', 'pp-hid'), o = { size: 'panel', w: 200, h: 118 }, was = own.filter(function (q) { return q.id === id; })[0], c = cell('bdTrefDev'); if (c) e.appendChild(c);
    if (was) o.from = was.g.memory(); var g = RD.BoardGauges.build({ id: id }, {}, o); e.appendChild(g.el); gauges.push({ id: id, e: e, g: g, o: o }); own = [{ id: id, g: g }]; return e;
  }
  function props(s, c) {
    var I = s.instruments || {}, si = c.ctx.units && c.ctx.units() === 'SI', k = si ? 5 / 9 : 1;
    return { snap: s, unitKey: si ? 'SI' : 'US', value: I.tavg_tref_dev, min: -25 * k, max: 25 * k, normLo: -5 * k, normHi: 5 * k, view: { lo: -25 * k, hi: 25 * k }, mid: 0, sayGoal: true, signed: true };
  }
  function drawDev(q, s, c) {
    var I = s.instruments || {}, si = c.ctx.units && c.ctx.units() === 'SI', k = si ? 1 : 1.8, o = low ? { v: I.startup_rate, lo: -1, hi: 2, a: -1, b: 1 } : { v: I.tavg_tref_dev * k, lo: -14 * k, hi: 14 * k, a: -5 / 1.8 * k, b: 5 / 1.8 * k }, G = (RD.PanelGoals || {})[low ? 'pp_sur' : 'pp_dref'], at = function (x) { return (Math.max(0, Math.min(1, (x - o.lo) / (o.hi - o.lo))) * 100).toFixed(1) + '%'; }, w = function (a, b) { return (parseFloat(at(b)) - parseFloat(at(a))).toFixed(1) + '%'; };
    put(q.n, low ? 'STARTUP RATE' : '\u0394REF'); if (q.d.hidden !== !!low) q.d.hidden = !!low; if (q.u.hidden === !!low) q.u.hidden = !low;
    sty(q.ok, 'left', at(o.a)); sty(q.ok, 'width', w(o.a, o.b)); sty(q.mid, 'left', at(0)); q.is.hidden = !fin(o.v); if (fin(o.v)) sty(q.is, 'left', at(o.v)); q.goal.hidden = !G; if (G) { sty(q.goal, 'left', at(G.lo)); sty(q.goal, 'width', w(G.lo, G.hi)); }
    q.e.classList.toggle('pp-out', !low && !!loud(hue()));
  }

  /* ---- the rows ---- */
  var kinds = { q: 1, dev: 1 };
  function row(r, cell) {
    var k = r[2], how = r[3] || {}, e = mk('div', 'cc-row pp-row pp-q' + (how.s ? ' pp-sub' : '') + (how.big ? ' pp-big' : '')), n = e.appendChild(mk('div', 'pp-name'));
    if (k === 'dev') {
      e.setAttribute('data-sec', 'Control rods'); e.classList.add('pp-dev'); var q = { dev: 1, e: e, n: n.appendChild(mk('span', 'cc-lab')) }; q.d = n.appendChild(cell('~bdTrefDev')); q.u = n.appendChild(cell('~imro6qsncb9')); e.appendChild(gauge('pp_dref', cell));
      var t = e.appendChild(mk('div', 'pp-track')); ['ok', 'mid', 'goal', 'is'].forEach(function (x) { q[x] = t.appendChild(mk('i', 'pp-' + x)); }); aims.push(q); return e;
    }
    n.appendChild(mk(how.s ? 'span' : 'b', how.s ? 'cc-lab' : 'cc-title', r[0])); if (how.sec) e.setAttribute('data-sec', how.sec);
    if (how.f) n.appendChild(cell(how.f)).classList.add('pp-now'); if (how.w) { var l = n.appendChild(mk('div', 'pp-word')), w = cell(how.w); if (w) l.appendChild(w); e.classList.add('pp-has'); }
    var first = 8; r[1].forEach(function (x) { var a = x.split('@'), c = cell(a[0]); if (!c) return; var h = e.appendChild(mk('div', 'pp-k pp-k' + a[1])); h.style.gridColumn = PLACE[a[1]]; first = Math.min(first, parseInt(PLACE[a[1]], 10)); h.appendChild(c); }); n.style.gridColumn = '1 / ' + first;
    if (how.rate) aims.push({ rate: 1, e: e.appendChild(mk('span', 'cc-lab pp-rate')) });
    return e;
  }

  /* ---- what the walkthrough step asks for: a range to keep or a value to reach, for every gauge that shows that reading ---- */
  function want(s, c) {
    var ck = s.instructor && s.instructor.checklist, G = {}, I = s.instruments || {}, si = c.ctx.units && c.ctx.units() === 'SI', T = si ? 1 : 1.8, off = si ? 0 : 32, P = si ? 1 : 145.0377; RD.PanelGoals = G; if (!ck || ck.complete) return;
    var pr = ((RD.MANUAL_PROCEDURES || {}).pwr2 || []).filter(function (p) { return p.id === ck.procedure_id; })[0], st = pr && pr.steps[ck.step_index]; if (!st) return;
    var MAP = { power_pct: ['imrzl4b7g9m', 1, 0], tavg_c: ['ims2immk7ks', T, off], pressure_mpa: ['ims2immsvn6', P, 0], pzr_level_pct: ['ims2immon9z', 1, 0], sg_level_pct: ['ims2imn1nny', 1, 0], subcooling_c: ['ims2immxl2s', T, 0], steam_pressure_mpa: ['pp_sgp', P, 0], startup_rate_dpm: ['pp_sur', 1, 0] };
    var one = function (p, lo, hi, keep) { if (p === 'tavg_tref_dev_c') { var dr = Math.round(I.tavg_tref_dev * T * 10) / 10, out = keep && fin(dr) ? dr < Math.round(lo * T * 10) / 10 || dr > Math.round(hi * T * 10) / 10 : undefined;   /* as the figure reads; Coolant temp is the same question */ G.pp_dref = { lo: lo * T, hi: hi * T, keep: keep, out: out }; if (fin(I.tref)) G.ims2immk7ks = { lo: (I.tref + lo) * T + off, hi: (I.tref + hi) * T + off, keep: keep, out: out }; } else if (MAP[p] && !G[MAP[p][0]]) G[MAP[p][0]] = { lo: lo * MAP[p][1] + MAP[p][2], hi: hi * MAP[p][1] + MAP[p][2], keep: keep }; };
    (st.do || []).forEach(function (d) { if (d.out) one(d.out.p, d.out.lo, d.out.hi, true); if (d.until && d.until.op === '~') one(d.until.p, d.until.v, d.until.v); });
    (st.accs || []).forEach(function (a, i) { if (!a.op || a.p === 'tavg_tref_dev_c' || (ck.accs || [])[i] && ck.accs[i].met && !a.cont) return; var w = a.tol || 0; if (a.op === '~') one(a.p, a.v - w, a.v + w); else one(a.p, a.v, a.v); });
  }

  /* ---- the column. Made before each mount and gone where this panel is not: the diagram's room is measured with it in place ---- */
  function column(on) {
    var app = document.querySelector('.app'); if (col) { if (ro) ro.disconnect(); col.remove(); col = null; } gauges = []; aims = []; low = null; at0 = null; seen = {}; retag = null; stage = null; RD.PanelGoals = {}; app.classList.toggle('pp-on', on); if (!on) return null; RD.BoardCol.words();
    col = mk('div', 'pp-col pwr-board-stage bd-cards'); col.id = 'ctlCol'; if (RD.BoardCol.OLD) col.classList.add('pp-was'); if (/[?&]font=sans\b/.test(location.search)) col.classList.add('pp-sans'); col.style.setProperty('--bd-s', '1'); col.setAttribute('role', 'region'); col.setAttribute('aria-label', 'Controls'); app.insertBefore(col, document.querySelector('.right-col'));
    ro = new ResizeObserver(function () { size(); if (again) again(); }); ro.observe(col); ['pointerdown', 'keydown', 'input'].forEach(function (v) { col.addEventListener(v, worked); }); return col;   // its gauges are drawn to size, also while the plant is paused
  }
  function size() { var p = col && col.querySelector('.cc-panel'); if (p) RD.BoardCol.scale(col, p); }
  /* ΔREF, or below 5 % power the startup rate, over the rods' keys: the figure and a quiet bar */
  function dev(h) { return function (y) {
    var e = mk('div', 'pp-dev'), q = { dev: 1, e: e, n: e.appendChild(mk('span', 'pp-text')) }; e.style.top = y + 'px'; q.d = e.appendChild(h.tile('bdTrefDev')); q.d.classList.add('pp-fig'); q.d.classList.remove('cc-gone'); q.u = e.appendChild(h.copy('imro6qsncb9')); q.u.classList.add('pp-fig'); e.appendChild(gauge('pp_dref', function () { return null; }));
    var t = e.appendChild(mk('div', 'pp-track')); ['ok', 'mid', 'goal', 'is'].forEach(function (x) { q[x] = t.appendChild(mk('i', 'pp-' + x)); }); aims.push(q); return e; }; }
  var again = null, ro = null;

  /* ---- the machines of a tab: a quiet plate under them and a line under their pipes, while the pointer is on the tab or on one of them. At rest the diagram is the same whatever tab is open ---- */
  var at0 = null;
  function mark(c) {
    if (!c && !(c = at0)) return; at0 = c; var k = c.el.near || '', L = c.LAY, g = c.el.mine; c.el.stage.classList.toggle('pp-ctmt', k === 'containment'); if (g && g.__k === k) return; if (!g) { g = c.el.mine = document.createElementNS(NS, 'svg'); g.setAttribute('class', 'cc-glow pp-mine'); c.el.stage.insertBefore(g, c.el.glow); g.setAttribute('width', 2400); g.setAttribute('height', 1600); }
    g.__k = k; g.textContent = ''; g.setAttribute('class', 'cc-glow pp-mine cc-g-' + ({ secondary: 'secondary', turbine: 'turbine', emergency: 'emergency' }[k] || 'primary'));
    L.ways.forEach(function (w) { if (L.whose[w[0]] !== k) return; var e = document.createElementNS(NS, 'polyline'); e.setAttribute('points', window.StdPipe.pointsAttr(w.slice(1))); e.style.strokeWidth = L.pipes.filter(function (q) { return q[0] === w[0]; })[0][4] + 7; g.appendChild(e); });
    var P = Object.assign({}, L.parts), big = function (i, tab) { var q = L.at[i]; if (q) P[i] = [tab, q.x, q.y, q.w, q.h]; }; big('reactorVessel', 'reactor'); big('steamGenerator', 'secondary');   // the two big ones stand in no list of parts
    Object.keys(P).forEach(function (i) { var a = P[i]; if (k === 'emergency' ? !c.bright[i] : a[0] !== k) return; /* Emergency has no machines of its own: what its keys move */ var e = document.createElementNS(NS, 'rect'), d = 5; [['x', a[1] - d], ['y', a[2] - d], ['width', a[3] + 2 * d], ['height', a[4] + 2 * d], ['rx', 9]].forEach(function (q) { e.setAttribute(q[0], q[1]); }); g.appendChild(e); });
  }

  /* one colour for one reading: ΔREF has its colour from its own gauge, and every copy of it, on the diagram and in the panel, from there */
  function hue() { var gd = gauges.filter(function (q) { return q.id === 'pp_dref'; })[0], n = gd && gd.g.el.querySelector('.bd-ip-val'); return n && n.getAttribute('fill'); }
  function tick(s, c) {
    again = function () { tick(s, c); more(c.el); }; ends(c.el); want(s, c); mark(c); var P = (s.instruments || {}).power_range, was = low; if (fin(P)) { if (P < 5) low = true; else if (P > 6 || low === null) low = false; }
    gauges.forEach(function (q) { q.g.update(props(s, c)); });
    var dh = hue(); if (dh) c.el.copies.forEach(function (q) { if (q.id === 'bdTrefDev') sty(q.e, 'color', dh); });
    aims.forEach(function (q) {
      if (q.dev) { drawDev(q, s, c); return; }
      var C = s.control_state || {}, d = C.load_cmd_mwe - C.load_target_mwe, go = fin(d) && Math.abs(d) > 0.05 && (s.instruments || {}).turbine_tripped !== true && C.load_rate_mwe_min > 0; put(q.e, go ? (d > 0 ? '+' : '\u2212') + +(+C.load_rate_mwe_min).toFixed(1) + '/min' : '');   // on its way: 96 typed and the output still 100 looked dead (play-test, 2026-12-26)
    });
    /* a box that nothing reads now is faint, at its place: the automatic has it. Its row says so by its look, and the keyboard passes by one that cannot be worked */
    [].forEach.call(col.querySelectorAll('.bd-num-frame input'), function (i) { var t = i.closest('.cc-tile'), r = i.closest('.pp-q'); if (!t) return; var off = t.style.visibility === 'hidden' || i.disabled, f = off || !i.classList.contains('bd-alarm-hue') && !/79, 227, 255|4fe3ff/.test(i.style.color); if (r && r.__f !== f) { r.__f = f; r.classList.toggle('pp-faint', f); } if (t.inert !== off) t.inert = off; });
  }
  /* A tab longer than the window scrolls, and says so at its foot. Looked at when the tab, the panel's size or the box above it changes, and as it is scrolled: never per frame */
  function more(el) {
    var e = el.more; if (!e) { e = el.more = el.panel.appendChild(mk('button', 'pp-down')); e.type = 'button'; e.addEventListener('click', function () { el.slot.scrollTop += el.slot.clientHeight * 0.7; }); el.slot.addEventListener('scroll', function () { more(el); }); }
    var s = el.slot, b = s.getBoundingClientRect().bottom, L = s.scrollHeight - s.clientHeight - s.scrollTop > 6 ? [].filter.call(s.querySelectorAll('.bd-box-title, .pp-text'), function (t) { var q = t.getBoundingClientRect(); return q.height && q.bottom > b - 4; }).map(function (t) { return t.textContent; }) : null; e.hidden = !L; if (L) put(e, '\u25be ' + (L.length ? L.slice(0, 2).join(', ') : 'More'));
  }
  RD.BoardCtl = { size: size, dev: dev, emergency: emergency, point: point, mark: function () { mark(); }, home: function (el, i) { return el.rows && el.rows[i] && el.rows[i].tab; }, more: more, extra: extra, readings: readings, pinned: pinned, parts: parts, words: words, kinds: kinds, row: row, column: column, tick: tick, col: function () { return col; } };
})();
