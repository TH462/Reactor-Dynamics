/* RD.BoardCol: the one-column control panel of the desktop, 1.13 (owner, 2026-12-26: "we basically take the control panels we have now and stick them in the new control panel"; "make it one column wide about the width one of the
 * current columns of controls"; "tabs sorted by operation not nexisssrily parts of the plant"; "With optimizing we could make the columns shorter."; "For example the 1/m button is only needed for startup.").
 * Its boxes hold the board's own tiles, not copies: name, look, command and state are the old board's by construction. A box that stands in several tabs is one element, moved into the open one.
 * Measures are the old board's own units (its columns are 195 wide); the column draws them at its width. ?ctl=old: the old boxes as they were, for the comparison only. */
(function () {
  'use strict';
  var RD = window.RD = window.RD || {}; if (RD.BoardChoice && RD.BoardChoice.classic || !RD.BoardCtl) return;
  var OLD = /[?&]ctl=old\b/.test(location.search || ''), W = 195, LEAST = 0.846, KEY = 'RD_CTL_TAB';
  function T(x, y, t) { return { x: x, y: y, t: t }; }
  function N(x, y, t) { return { x: x, y: y, t: t, name: 1 }; }   // the title of a card that has no line of its own for it: the same letters
  function C(y, t, id) { return { y: y, t: t, copy: id }; }   // a word and a reading at the right end
  /* name: [height, title, loop (P primary, S steam, C cooling water), [[tile, x, y, width, height] | text], half as wide] . x of a figure is its right end */
  var K3 = function (a, b, c, y) { return [[a, 10, y, 55, 25], [b, 70, y, 55, 25], [c, 130, y, 55, 25]]; };
  var TIGHT = {
    rod: [172, 'ROD CONTROL', 'P', [C(5, 'TREF', '=tref'), ['imrqr8ecji6', 10, 23, 175, 44], 'dev73', T(10, 104, 'CONTROL'), ['imrpk4pjcpd', 185, 98], ['imrpk6qzjq8', 10, 119, 85, 28], ['imrpk79mwng', 100, 119, 85, 28], ['imrpk8169ds', 10, 149, 55, 22], ['imrpk8grvcz', 70, 149, 55, 22], ['imrpk8kjsjs', 130, 149, 55, 22]]],
    load: [54, 'TURBINE-GENERATOR', 'S', [C(5, '', '=way'), T(10, 29, 'LOAD'), ['imro8rmka2y', 49.5, 22, 85.5, 30], ['imro8lddxi', 142, 24, 43, 25]]],
    boron: [60, 'BORON', 'P', [['ims2jva1ff5', 185, 3], ['ims3wy5oym4', 185, 16], ['imrqp6avzkw', 10, 33, 55, 24], ['imrpq29jo7t', 75, 32, 110, 26]]],   // the word has a line of its own: boron()
    shut: [58, 'SHUTDOWN', 'P', [['imrpnzfsfcx', 185, 2], ['imrpnyaxsb3', 10, 25, 85, 28], ['imrpnyf37ju', 100, 25, 85, 28]]],
    om: [41, '', 'P', [['bdOneOverM', 6, 5, 83, 32]], 1], blocks: [41, '', 'P', [['imrsk4xz2dm', 6, 5, 83, 32]], 1], mg: [42, '', 'P', [['bdRodMg', 6, 4, 83, 34]], 1],
    rcp: [41, '', 'P', [N(8, 2, 'RCP'), C(2, '', '=flowpct'), ['imrsjy59pnu', 6, 17, 39, 22], ['imrsjy1m9g', 50, 17, 39, 22]], 1],
    turbine: [83, 'TURBINE', 'S', [T(10, 29, 'RATE'), ['bdLoadRate', 62, 22, 123, 30], ['imro8ktzs3u', 10, 55, 85, 25], ['imro8len0oi', 100, 55, 85, 25]]],
    pzr: [165, 'PRESSURIZER (PZR)', 'P', [T(10, 29, 'SPRAY'), ['imro929i738', 105, 22, 80, 26]].concat(K3('imro8zestdm', 'imro900yzeq', 'imro901sddd', 51), [T(10, 85, 'HEATER'), ['imro96mj15p', 105, 78, 80, 26]], K3('imro969lnex', 'imro96ei9hd', 'imro96h8lip', 106), [T(10, 134, 'SET PZR'), T(10, 149, 'PRESSURE'), ['imrsg8b7b9o', 85, 134, 100, 30]])],
    feed: [83, 'SG FEED', 'S', [['ims89lnqmip', 185, 4]].concat(K3('imrsgjmrjfg', 'imrsgjuh7l0', 'imrsgjwq1q0', 22), [['bdMfwRestore', 10, 51, 66, 28], ['imro8xhy2me', 82, 52, 103, 28]])],
    dump: [81, 'STEAM DUMP', 'S', [['imrppq5r7kw', 185, 4]].concat(K3('imrppqg6mcc', 'imrppquqg16', 'imrppqxggbj', 22), [T(10, 50, 'DUMP'), T(10, 65, 'SETPOINT'), ['ims31tq7mgc', 82, 52, 103, 28]])],
    afw: [55, '', 'S', [N(8, 2, 'AUX FEED'), ['ims3xw3vue6', 88, 13.6], ['imrmssoa137', 6, 32, 40, 21], ['imrmssr9ihq', 49, 32, 40, 21]], 1],
    adv: [65, 'ATMOS DUMP', 'S', [['bdAdvSp', 101, 3, 84, 28]].concat(K3('bdAdvAuto', 'bdAdvMan', 'bdAdvClose', 35))],
    cond: [34, '', 'C', [N(10, 10, 'OUTSIDE WATER'), ['ims3v42jghn', 113, 4, 72, 26]]],   // the water that cools the condenser comes from outside the plant (Manuals/ §3.5): not a control of the plant, so it stands last and apart (owner, 2026-12-28)
    ltd: [55, '', 'P', [N(8, 2, 'LETDOWN'), ['bdLetdownStatus', 88, 13.6], ['imrmtimyxef', 6, 32, 40, 21], ['imrmtin8wm3', 49, 32, 40, 21]], 1],
    accum: [27, '', 'P', [N(10, 6, 'ACCUMULATORS'), ['bdVlvAccum', 130, 1, 55, 25]]],
    rhr: [72, 'RHR', 'P', [T(42, 8, 'HX SPLIT'), ['ims3xu86zm5', 112, 2, 73, 26], T(10, 30, 'COOLDOWN'), C(30, '', 'bdRhrCooldownRate'), ['ims3wg27iif', 10, 46, 85, 25], ['ims3xfeye1q', 100, 46, 85, 25]]],
    eccs: [56, 'ECCS', 'P', [['ims3w61jjbi', 185, 4]].concat(K3('imrle1mc0lk', 'imrldymb837', 'imrldz0wqds', 25))],
    chg: [55, 'CHARGING', 'P', [C(5, '', 'imsgti1p0rm'), ['imrpq48hn3t', 105, 3, 80, 26]].concat(K3('imrmtg3r8ez', 'imrprbi6ui1', 'imrqn630s3b', 29))],
    porv: [33, '', 'P', [N(5, 9, 'PORV'), ['bdVlvPorv', 47, 4, 44, 25]], 1], block: [33, '', 'P', [N(5, 3, 'BLOCK VALVE'), ['bdVlvBlock', 47, 4, 44, 25]], 1], msiv: [33, '', 'S', [N(5, 9, 'MSIV'), ['bdVlvMsiv', 47, 4, 44, 25]], 1], afwv: [33, '', 'S', [N(5, 3, 'AUX VALVE'), ['bdVlvAfw', 47, 4, 44, 25]], 1]   // name and key side by side: the texts say "beside MSIV". The two valves have two lines, in the diagram's words (Block valve, Auxiliary feed valve): "AFW" did not say that it is the valve of AUX FEED, and BLOCK is also a key of the TRIP BLOCKS list (writing review, 2026-12-28)
  };
  /* TWO ARRANGEMENTS of the same boxes (owner, 2026-12-28: "Can we put a switch in the settings to swap the tabs between organizing controls by system and by plant activity?"). Settings, Control tabs; kept per browser (BY).
   * Over the tabs, in both: the rods with SCRAM, and the load. Boron is under the tabs ("It's not set constantly; it's set once and then it takes a while to get to the set point."); the diagram always shows it.
   * ORDER in a tab: what is worked most often or most urgently there first ("arrange the control clusters by priority"). Boron, where a tab has it, is first in the three tabs of normal running, so it lies at one place. The outside water is the last box of its tab.
   * SAFETY: no key that stops something or lets water out (ECCS STOP, AUX FEED STOP, the AFW valve) lies within 8 px of the screen of a key that an accident asks for in another tab (SAME SPOT in test/verify_card_board_ui.js, in both). The orders were searched for it 2026-12-28: of all that keep it, the nearest to the order of use. LETDOWN left of AUX FEED is part of that. No order clears every key of the other tabs (searched too), so the four keys that stop running cooling ask CONFIRM? (TWICE in ui/diagram/board/pwr_board_wiring.js).
   * BY SYSTEM every box stands in ONE tab. The fourth tab's id is 'emergency' in both: the alarm logic sends a player there when an accident has no better place */
  var ARR = {
    activity: { TABS: { startup: 'Startup', power: 'At power', cooldown: 'Heatup, cooldown', emergency: 'Emergency' }, LETTER: { s: 'startup', p: 'power', h: 'cooldown', e: 'emergency' }, first: 'power',
      IN: { startup: ['boron', 'om', 'blocks', 'shut', 'feed', 'turbine', 'ltd', 'afw', 'dump'], power: ['boron', 'turbine', 'pzr', 'feed', 'rcp', 'ltd', 'blocks', 'cond'], cooldown: ['boron', 'pzr', 'dump', 'rhr', 'chg', 'ltd', 'afw', 'accum', 'rcp', 'blocks'], emergency: ['eccs', 'ltd', 'afw', 'msiv', 'afwv', 'porv', 'block', 'rcp', 'mg', 'dump', 'adv', 'chg', 'boron'] } },
    system: { TABS: { reactor: 'Reactor', coolant: 'Coolant', steam: 'Turbine side', emergency: 'Safety cooling' }, LETTER: { r: 'reactor', c: 'coolant', t: 'steam', s: 'emergency' }, first: 'reactor',
      IN: { reactor: ['boron', 'shut', 'om', 'blocks', 'mg'], coolant: ['pzr', 'porv', 'block', 'chg', 'rcp', 'ltd'], steam: ['turbine', 'feed', 'dump', 'adv', 'afwv', 'afw', 'msiv', 'cond'], emergency: ['eccs', 'rhr', 'accum'] } }
  }, TOP = OLD ? ['rod', 'load', 'boron'] : ['rod', 'load'], BY = 'RD_CTL_BY', by = 'activity', TABS, IN;
  try { if (!OLD && ARR.hasOwnProperty(localStorage.getItem(BY))) by = localStorage.getItem(BY); } catch (e) {}
  if (OLD) ARR.activity.IN = { startup: ['pzr', 'dump', 'afw'], power: ['pzr', 'feed', 'cond'], cooldown: ['rhr', 'ltd', 'pzr'], emergency: ['eccs', 'chg', 'afw', 'porv', 'block', 'msiv', 'afwv', 'adv', 'dump'] };
  /* the old boxes: [the rectangle on the old board, what is left out, what is added] */
  var OUT = { feed: 'ims3wlt33dv ims3wv8ph9p ims3wm0d0bu imrsgkz4lq0', load: 'imrppilyy52 imrppim9gdg imrppeh5hkb imrppej8ulo' };
  var WAS = { rod: [330, 190, 195, 235, 'imrpk3wvydp|imrpny66npx'], load: [1455, 190, 195, 170], boron: [330, 430, 195, 115], pzr: [330, 550, 195, 235], feed: [1455, 505, 195, 140], dump: [1455, 365, 195, 135], afw: [1455, 650, 195, 60], cond: [1455, 715, 195, 70], rhr: [1060, 605, 90, 175], ltd: [1345, 605, 90, 117], eccs: [1155, 605, 90, 117], chg: [1250, 605, 90, 117] };
  var MACH = { 'Coolant pump': 'rcp', Pressurizer: 'pzr', Heaters: 'pzr', Spray: 'pzr', 'Relief valves': 'porv', 'Block valve': 'block', 'Main feed': 'feed', 'Auxiliary feed': 'afw', 'Main steam valve': 'msiv', 'Auxiliary feed valve': 'afwv', 'Steam dump': 'dump', 'Steam to air': 'adv', Turbine: 'turbine', Load: 'load', Condenser: 'cond', Charging: 'chg', Letdown: 'ltd', 'Safety injection': 'eccs', Accumulator: 'accum', 'Cooldown system': 'rhr', 'Control rods': 'rod', Boron: 'boron', 'Shutdown rods': 'shut', Trips: 'blocks', Neutrons: 'om', Core: 'rod' },
    SYS = { reactor: 'rod', primary: 'pzr', inventory: 'chg', secondary: 'feed', turbine: 'turbine' }, STATE = { eccs: ['Safety injection', 'imrle1mc0lk imrldymb837 imrldz0wqds'], afw: ['Auxiliary feed', 'imrmssr9ihq imrmssoa137'], feed: ['Main feed', 'imrsgjmrjfg imrsgjuh7l0 imrsgjwq1q0'], dump: ['Steam dump', 'imrppqg6mcc imrppquqg16 imrppqxggbj'], adv: ['Steam to air', 'bdAdvAuto bdAdvMan bdAdvClose'], turbine: ['Turbine', 'imro8ktzs3u imro8lddxi imro8len0oi'], chg: ['Charging', 'imrmtg3r8ez imrprbi6ui1 imrqn630s3b'], ltd: ['Letdown', 'imrmtimyxef imrmtin8wm3'], rhr: ['Cooldown system', 'ims3wg27iif ims3xfeye1q'], rcp: ['Coolant pump', 'imrsjy1m9g imrsjy59pnu'], pzr: ['Pressurizer', 'imro969lnex imro96ei9hd imro96h8lip imro8zestdm imro900yzeq imro901sddd'] };
  var boxes = {}, of = {}, trip = false, page0;
  function mk(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }
  function frame(n, h, title, loop, half) { var b = mk('div', 'pp-box' + (half ? ' pp-half' : '')), f = b.appendChild(mk('div', 'bd-tile bd-card bd-loop-' + loop)); b.style.height = h + 'px'; b.setAttribute('data-box', n); f.style.cssText = 'left:0;top:0;width:100%;height:100%'; if (title) { var q = f.appendChild(mk('div', 'bd-box-title', title)); q.style.fontSize = '12px'; } boxes[n] = b; return b; }
  function lay(b, q, h) {   // a tile at its place in the box; its size where one is given
    var t = h.tile(q[0]); if (!t) return; t.style.left = q[1] + 'px'; t.style.top = q[2] + 'px'; if (q[3]) t.style.width = q[3] + 'px'; if (!OLD) t.classList.remove('bd-mid'); if (q[4]) { var f = t.querySelector('.bd-num-frame'); if (f) f.style.height = q[4] + 'px'; else t.style.height = q[4] + 'px'; }
    t.classList.add('cc-tile'); t.classList.remove('cc-gone'); b.appendChild(t); of[q[0]] = b.getAttribute('data-box');
  }
  function text(b, q) { var e = b.appendChild(mk('div', 'bd-tile bd-text bd-cap pp-text' + (q.name ? ' pp-name1' : ''), q.t)); e.style.left = q.x + 'px'; e.style.top = q.y + 'px'; }
  function build(h) {
    boxes = {}; of = {};
    Object.keys(TIGHT).forEach(function (n) {
      var d = TIGHT[n], w = OLD && WAS[n], b; if (!w) { b = frame(n, d[0], d[1], d[2], d[4]); d[3].forEach(function (q) { if (typeof q === 'string') b.appendChild(h.dev(+q.slice(3))); else if (q.copy) { var c = b.appendChild(mk('div', 'pp-text pp-side', q.t + ' ')); c.style.top = q.y + 'px'; c.appendChild(h.copy(q.copy)); } else if (q.t) text(b, q); else if (!of[q[0]]) lay(b, q, h); }); return; }
      b = mk('div', 'pp-box' + (w[2] < 100 ? ' pp-half' : '')); b.style.height = w[3] + 'px'; b.setAttribute('data-box', n); boxes[n] = b; var out = (OUT[n] || '').split(' ');
      h.items.forEach(function (i) { var x = i.left - w[0], y = i.top - w[1]; if (i.kind === 'component' || out.indexOf(i.id) >= 0 || x < -1 || y < -1 || x > w[2] || y >= w[3] - 4) return; var t = h.tile(i.id); if (!t) return; var l = parseFloat(t.style.left) - w[0], p = parseFloat(t.style.top) - w[1]; lay(b, [i.id, l, p], h); if (/box/.test(i.kind)) t.classList.remove('cc-tile'); });
      if (n === 'rod') { b.appendChild(h.dev(236)); b.style.height = '262px'; } if (out[0]) b.style.height = (w[3] - 40) + 'px'; if (out[0]) { var f = b.querySelector('.bd-card'); if (f) f.style.height = '100%'; }
    });
    Object.keys(boxes).forEach(function (n) { h.host.appendChild(boxes[n]); }); return boxes;
  }
  function tabOf(b, page) { if (TOP.indexOf(b) >= 0) return 'top'; var L = Object.keys(IN).filter(function (t) { return IN[t].indexOf(b) >= 0; }); return L.indexOf(page) >= 0 ? page : L.indexOf(RD.BoardCol.at) >= 0 ? RD.BoardCol.at : (trip || b === 'chg') && L.indexOf('emergency') >= 0 ? 'emergency' : L[0]; }   /* Charging: by the injection pumps, where the texts and the level alarms send a player */
  function use(k) { by = k; var a = ARR[k], C = RD.BoardCol; TABS = a.TABS; IN = a.IN; page0 = a.first; if (C) { C.by = k; C.TABS = TABS; C.IN = IN; C.LETTER = a.LETTER; } }
  use(by);
  var said = '';   // the arrangement the texts were written for last. The walkthroughs, the Instructor's rules and the accident starts name this column's tabs: ui/board_tab_words.js. The Procedures tab asks there each time
  /* BORON SAYS WHAT IT DOES (2026-12-28: the owner lowered the load and the boron with it, the wrong way round, and nothing on the panel showed it). The plant's own word (boronStatusText) in plain letters with its effect.
   * A number typed and not entered yet says what it would do, half a second after the last key: "7" on the way to 700 says nothing. The sign is the plant's own (`dose_from` of the boron_conc channel): boron on its way counts, so 607 typed at 612 while 593 is
   * being worked toward says ADD, as Enter then does. MIXING: stopped, and what is in the pipes still comes. The boron goes in with the charging water: with the pump off or without power a number waits, and the card says so instead of HOLD.
   * While safety injection runs, its water (2500 ppm) decides, whatever this box is doing: MEASURED, 500 entered at 778 ppm, the card read DILUTING and the boron rose to 944 (critic, 2026-12-28). So one word for all of it, until the water holds as much as the tank */
  var MORE = 'weaker reaction', LESS = 'stronger reaction', STUCK = 'CHARGING OFF: boron waits', INJECTS = 'INJECTION ADDS BORON', TYPED = 500, typed = null, clock = 0;
  function boronWord(w, s, typed) {
    var C = (s || {}).control_state || {}, transit = C.boron_in_transit_ppm, c = (((s || {}).automation || {}).channels || []).filter(function (x) { return x.id === 'boron_conc'; })[0] || {}, d = typed == null || c.dose_from == null ? 0 : typed - c.dose_from; if (Math.abs(d) < 0.5) d = 0;
    if (s && RD.BoardSystems && RD.BoardSystems.stateOf('injection', s) === 'run' && !((s.instruments || {}).boron_analyzer > 2400)) return INJECTS;
    if (s && (c.dose_paused || RD.BoardSystems && RD.BoardSystems.stateOf('charging', s) !== 'run') && (d || C.boron_adjust || Math.abs(c.dose_remaining || 0) > 0.05 || w === 'MIXING')) return STUCK;
    if (d) return d > 0 ? 'WILL ADD: ' + MORE : 'WILL DILUTE: ' + LESS; if (w === 'BORATING') return 'ADDING: ' + MORE; if (w === 'DILUTING') return 'DILUTING: ' + LESS; return w === 'MIXING' && transit ? 'MIXING: ' + (transit > 0 ? MORE : LESS) : '';
  }
  /* the longest word in the wide letters of a machine without the panel's font: a little closer, still 11 px */
  function fit(e) { if (e.ppFit === e.textContent) return; e.ppFit = e.textContent; e.classList.remove('pp-tight'); var b = e.closest('.pp-box'); if (b && e.getBoundingClientRect().left < b.getBoundingClientRect().left + 4) e.classList.add('pp-tight'); }
  function boron(s) {
    var b = boxes.boron, t = b && !OLD && b.querySelector('[data-item="ims3wy5oym4"]'); if (!t) return; var i = b.querySelector('[data-item="imrpq29jo7t"] input'), e = t.querySelector('.pp-does'), w = '', now = s || boron.s; boron.s = now;
    if (i && !i.ppOn) { i.ppOn = 1; ['input', 'blur', 'keydown', 'focus'].forEach(function (v) { i.addEventListener(v, function (x) { clearTimeout(clock); if (v === 'blur' || v === 'keydown' && /^(Enter|Escape)$/.test(x.key)) { typed = null; clock = setTimeout(boron, 0); return; } if (v === 'input' || v === 'focus') clock = setTimeout(function () { var n = parseFloat(i.value); typed = document.activeElement !== i || !isFinite(n) ? null : n; boron(); }, TYPED); }); }); }
    [].forEach.call(t.childNodes, function (x) { if (x.nodeType === 3) w += x.nodeValue; }); w = boronWord((w || (t.firstElementChild && t.firstElementChild !== e ? t.firstElementChild.textContent : '')).trim(), now, typed);
    if (!e) e = t.appendChild(mk('span', 'pp-does')); if (e.textContent !== w) e.textContent = w; t.classList.toggle('pp-says', !!w); if (w) fit(e); t.classList.toggle('pp-plans', /^WILL/.test(w)); t.classList.toggle('pp-stuck', w === STUCK || w === INJECTS);
  }
  function put(host, names) {   // the boxes of a page, or of one part (ui/board_parts.js), in their order
    var half = null; names.forEach(function (n) { var b = boxes[n], h = b.classList.contains('pp-half'); host.appendChild(b); b.classList.remove('pp-solo'); b.style.height = TIGHT[n][0] + 'px'; if (h && half) { var tall = Math.max(parseFloat(half.style.height), TIGHT[n][0]) + 'px'; half.style.height = b.style.height = tall; half = null; } else { if (half) half.classList.add('pp-solo'); half = h ? b : null; } }); if (half) half.classList.add('pp-solo');   // a half box without a neighbour takes the row; two neighbours are as high as each other
  }
  RD.BoardCol = {
    put: put,
    boron: boron, fitWord: fit, SAYS: { more: MORE, less: LESS, stuck: STUCK, injects: INJECTS },
    /* off: this panel is gone (the window is a phone now), so the texts go back to the way they are written, which is the phone's (2026-12-29: a window made narrow kept "At power tab: press AUTO under SG FEED") */
    words: function (off) {
      var B = RD.BoardTabWords; if (off) { if (said) { B.undo(); said = ''; } return; } if (said === by || !B || !RD.MANUAL_PROCEDURES) return; if (said) B.undo(); said = by; B.all(RD.MANUAL_PROCEDURES.pwr2 || {}); var R = RD.INSTRUCTOR_RULES || RD.PWR_INSTRUCTOR_RULES; if (R) B.all(R); if (RD.FREE_PLAY_STARTS) B.all(RD.FREE_PLAY_STARTS, 'emergency');
    },
    OLD: OLD, TABS: TABS, TOP: TOP, IN: IN, LETTER: ARR[by].LETTER, by: by, ARR: ARR, build: build, boxes: function () { return boxes; }, W: W,
    parts: function () { var P = {}; Object.keys(IN).forEach(function (t) { P[t] = { parts: IN[t].filter(function (b) { return STATE[b]; }).map(function (b) { return [STATE[b][0], STATE[b][1].split(' '), []]; }) }; }); return P; },
    home: function (id, page) { return of[id] ? tabOf(of[id], page) : null; }, boxOf: function (id) { return of[id]; }, machine: function (k, m) { return MACH[m] || SYS[k]; },
    /* WHICH TAB LIGHTS when a control is out of its normal state (decided 2026-12-26; before, every tab that held it lit): ONE at most, the one to go to. A light says "go there", and two lights say nothing. So not the open tab, where the control
     * is in sight: its box is framed in yellow or red instead. In an accident Emergency alone; otherwise the tab of the worst trouble, and the next one when that is dealt with. The Instructor's list names all of them */
    tone: function (T) { Object.keys(boxes).forEach(function (n) { ['y', 'r'].forEach(function (c) { boxes[n].classList.toggle('pp-is-' + c, T[n] === c); }); }); },
    /* a machine or system of the drawing -> its box and the tab to open */
    where: function (k, m, page) { if (TABS[k] && !m) return { tab: k, box: null }; var b = MACH[m] || SYS[k]; if (!b) return null; var t = tabOf(b, page); return { tab: t === 'top' ? page : t, box: b }; },
    tripped: function (y) { trip = y; },
    /* Settings, Control tabs: at once, with the texts that name a tab */
    arrange: function (k) { if (OLD || !ARR.hasOwnProperty(k) || k === by) return; try { localStorage.setItem(BY, k); } catch (e) {} use(k); RD.BoardCol.words(); if (RD.BoardCards && RD.BoardCards.arrange) RD.BoardCards.arrange(); if (RD.ProcView && RD.ProcView.units) RD.ProcView.units(); },
    fill: function (el, page, box) {
      page0 = page; try { localStorage.setItem(KEY + (by === 'system' ? '_SYS' : ''), page); } catch (e) {} Object.keys(boxes).forEach(function (n) { if (TOP.indexOf(n) < 0) el.store.appendChild(boxes[n]); boxes[n].classList.remove('pp-mark'); }); put(el.slot, IN[page]);
      if (box && boxes[box]) { void boxes[box].offsetWidth; boxes[box].classList.add('pp-mark'); } if (RD.PwrBoard && RD.PwrBoard.cutZones) RD.PwrBoard.cutZones();   // the boxes have other neighbours now
    },
    first: function () { try { var t = localStorage.getItem(KEY + (by === 'system' ? '_SYS' : '')); if (TABS[t]) return t; } catch (e) {} return page0; },
    /* the size: the old board's own at the same window or larger, and at 1366x768 the largest at which every tab stands whole */
    base: function () { var s = OLD ? innerHeight * 0.000937 : Math.max(LEAST, innerHeight * 0.00101); return Math.round(W * Math.min(1.6, Math.max(LEAST, s)) + 8); },
    scale: function (col, panel) { var s = (col.clientWidth - 8) / W; panel.style.zoom = s; panel.style.setProperty('--zs', s.toFixed(4)); panel.style.width = W + 'px'; var H = Math.floor(col.clientHeight / s * 100) / 100; panel.style.height = H + 'px'; col.classList.toggle('pp-air', H > 950 && !OLD); }
  };
})();
