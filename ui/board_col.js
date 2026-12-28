/* RD.BoardCol: the one-column control panel of the desktop, 1.13 (owner, 2026-12-26: "we basically take the control panels we have now and stick them in the new control panel"; "make it one column wide about the width one of the
 * current columns of controls"; "tabs sorted by operation not nexisssrily parts of the plant"; "With optimizing we could make the columns shorter."; "For example the 1/m button is only needed for startup.").
 * Its boxes hold the board's own tiles, not copies: name, look, command and state are the old board's by construction. A box that stands in several tabs is one element, moved into the open one.
 * Measures are the old board's own units (its columns are 195 wide); the column draws them at its width. ?ctl=old: the old boxes as they were, for the comparison only. */
(function () {
  'use strict';
  var RD = window.RD = window.RD || {}; if (RD.BoardChoice && RD.BoardChoice.classic || !RD.BoardCtl) return;
  var OLD = /[?&]ctl=old\b/.test(location.search || ''), W = 195, KEY = 'RD_CTL_TAB';
  function T(x, y, t) { return { x: x, y: y, t: t }; }
  function C(y, t, id) { return { y: y, t: t, copy: id }; }   // a word and a reading at the right end
  /* name: [height, title, loop (P primary, S steam, C cooling water), [[tile, x, y, width, height] | text], half as wide] . x of a figure is its right end */
  var K3 = function (a, b, c, y) { return [[a, 10, y, 55, 25], [b, 70, y, 55, 25], [c, 130, y, 55, 25]]; };
  var TIGHT = {
    rod: [175, 'ROD CONTROL', 'P', [C(5, 'TREF', '=tref'), ['imrqr8ecji6', 10, 23, 175, 44], 'dev73', T(10, 104, 'CONTROL'), ['imrpk4pjcpd', 185, 98], ['imrpk6qzjq8', 10, 119, 85, 28], ['imrpk79mwng', 100, 119, 85, 28], ['imrpk8169ds', 10, 150, 55, 22], ['imrpk8grvcz', 70, 150, 55, 22], ['imrpk8kjsjs', 130, 150, 55, 22]]],
    load: [56, 'TURBINE-GENERATOR', 'S', [C(5, '', '=way'), T(10, 29, 'LOAD'), ['imro8rmka2y', 49.5, 22, 85.5, 30], ['imro8lddxi', 142, 24, 43, 25]]],
    boron: [56, 'BORON', 'P', [['ims2jva1ff5', 122.5, 5], ['ims3wy5oym4', 185, 6], ['imrqp6avzkw', 10, 23, 55, 28], ['imrpq29jo7t', 75, 22, 110, 30]]],
    shut: [59, 'SHUTDOWN', 'P', [['imrpnzfsfcx', 185, 2], ['imrpnyaxsb3', 10, 25, 85, 28], ['imrpnyf37ju', 100, 25, 85, 28]]],
    om: [42, '', 'P', [['bdOneOverM', 6, 5, 83, 32]], 1], blocks: [42, '', 'P', [['imrsk4xz2dm', 6, 5, 83, 32]], 1], mg: [42, '', 'P', [['bdRodMg', 6, 4, 83, 34]], 1],
    rcp: [42, '', 'P', [T(8, 2, 'RCP'), C(2, '', '=flowpct'), ['imrsjy59pnu', 6, 17, 39, 22], ['imrsjy1m9g', 50, 17, 39, 22]], 1],
    turbine: [84, 'TURBINE', 'S', [T(10, 29, 'RATE'), ['bdLoadRate', 62, 22, 123, 30], ['imro8ktzs3u', 10, 55, 85, 25], ['imro8len0oi', 100, 55, 85, 25]]],
    pzr: [166, 'PRESSURIZER (PZR)', 'P', [T(10, 29, 'SPRAY'), ['imro929i738', 105, 22, 80, 26]].concat(K3('imro8zestdm', 'imro900yzeq', 'imro901sddd', 51), [T(10, 85, 'HEATER'), ['imro96mj15p', 105, 78, 80, 26]], K3('imro969lnex', 'imro96ei9hd', 'imro96h8lip', 106), [T(10, 134, 'SET PZR'), T(10, 149, 'PRESSURE'), ['imrsg8b7b9o', 85, 134, 100, 30]])],
    feed: [84, 'SG FEED', 'S', [['ims89lnqmip', 185, 4]].concat(K3('imrsgjmrjfg', 'imrsgjuh7l0', 'imrsgjwq1q0', 22), [['bdMfwRestore', 10, 51, 66, 28], ['imro8xhy2me', 82, 50, 103, 30]])],
    dump: [84, 'STEAM DUMP', 'S', [['imrppq5r7kw', 185, 4]].concat(K3('imrppqg6mcc', 'imrppquqg16', 'imrppqxggbj', 22), [T(10, 50, 'DUMP'), T(10, 65, 'SETPOINT'), ['ims31tq7mgc', 82, 50, 103, 30]])],
    afw: [55, '', 'S', [T(8, 2, 'AUX FEED'), ['ims3xw3vue6', 88, 13.6], ['imrmssoa137', 6, 32, 40, 21], ['imrmssr9ihq', 49, 32, 40, 21]], 1],
    adv: [65, 'ATMOS DUMP', 'S', [['bdAdvSp', 101, 3, 84, 28]].concat(K3('bdAdvAuto', 'bdAdvMan', 'bdAdvClose', 35))],
    cond: [55, '', 'C', [T(8, 3, 'WATER TEMP'), ['ims3v42jghn', 8, 21, 80, 30]], 1],
    ltd: [55, '', 'P', [T(8, 2, 'LETDOWN'), ['bdLetdownStatus', 88, 13.6], ['imrmtimyxef', 6, 32, 40, 21], ['imrmtin8wm3', 49, 32, 40, 21]], 1],
    accum: [29, '', 'P', [T(10, 7, 'ACCUMULATORS'), ['bdVlvAccum', 130, 2, 55, 25]]],
    rhr: [74, 'RHR', 'P', [T(42, 8, 'HX SPLIT'), ['ims3xu86zm5', 112, 2, 73, 26], T(10, 30, 'COOLDOWN'), C(30, '', 'bdRhrCooldownRate'), ['ims3wg27iif', 10, 46, 85, 25], ['ims3xfeye1q', 100, 46, 85, 25]]],
    eccs: [56, 'ECCS', 'P', [['ims3w61jjbi', 185, 4]].concat(K3('imrle1mc0lk', 'imrldymb837', 'imrldz0wqds', 25))],
    chg: [59, 'CHARGING', 'P', [['imrpq48hn3t', 105, 3, 80, 26]].concat(K3('imrmtg3r8ez', 'imrprbi6ui1', 'imrqn630s3b', 31))],
    valves: [72, '', 'P', [T(7, 11, 'PORV'), ['bdVlvPorv', 46, 6, 44, 25], T(96, 11, 'BLOCK'), ['bdVlvBlock', 144, 6, 44, 25], T(7, 47, 'MSIV'), ['bdVlvMsiv', 46, 42, 44, 25], T(96, 47, 'AFW'), ['bdVlvAfw', 144, 42, 44, 25]]]
  };
  var TABS = { startup: 'Startup', power: 'At power', cooldown: 'Heatup, cooldown', emergency: 'Emergency' }, TOP = ['rod', 'load', 'boron'],
    /* THE SAME BOX AT THE SAME PLACE (owner, 2026-12-28): two rows of half boxes first, as high in every tab, then the long ones, so that TRIP BLOCKS, RCP, AUX FEED, LETDOWN, CHARGING, SG FEED, TURBINE and the pressurizer lie where they lie in every tab that
     * has them; STEAM DUMP alone does not. ECCS stands on Emergency alone: with it the third tab does not fit a window 768 high.
     * No key that stops something or lets water out (ECCS STOP, RCP OFF, PORV OPEN) lies where another tab has a harmless one that is pressed often, and a box of two tabs stands high in both */
    IN = { startup: ['om', 'blocks', 'afw', 'ltd', 'feed', 'turbine', 'dump', 'shut'], power: ['rcp', 'blocks', 'cond', 'ltd', 'feed', 'turbine', 'pzr'], cooldown: ['rcp', 'blocks', 'afw', 'ltd', 'chg', 'rhr', 'accum', 'pzr', 'dump'], emergency: ['rcp', 'mg', 'afw', 'ltd', 'chg', 'eccs', 'adv', 'valves', 'dump'] };   // searched 2026-12-27: ECCS STOP, AUX FEED STOP and the AFW valve have 8 px of the screen round them clear of every key of another tab that an accident asks for (12 were nearer before), and no other stopping key lies under one
  /* the old boxes: [the rectangle on the old board, what is left out, what is added] */
  var OUT = { feed: 'ims3wlt33dv ims3wv8ph9p ims3wm0d0bu imrsgkz4lq0', load: 'imrppilyy52 imrppim9gdg imrppeh5hkb imrppej8ulo' };
  var WAS = { rod: [330, 190, 195, 235, 'imrpk3wvydp|imrpny66npx'], load: [1455, 190, 195, 170], boron: [330, 430, 195, 115], pzr: [330, 550, 195, 235], feed: [1455, 505, 195, 140], dump: [1455, 365, 195, 135], afw: [1455, 650, 195, 60], cond: [1455, 715, 195, 70], rhr: [1060, 605, 90, 175], ltd: [1345, 605, 90, 117], eccs: [1155, 605, 90, 117], chg: [1250, 605, 90, 117] };
  var MACH = { 'Coolant pump': 'rcp', Pressurizer: 'pzr', Heaters: 'pzr', Spray: 'pzr', 'Relief valves': 'valves', 'Main feed': 'feed', 'Auxiliary feed': 'afw', 'Main steam valve': 'valves', 'Auxiliary feed valve': 'valves', 'Steam dump': 'dump', 'Steam to air': 'adv', Turbine: 'turbine', Load: 'load', Condenser: 'cond', Charging: 'chg', Letdown: 'ltd', 'Safety injection': 'eccs', Accumulator: 'accum', 'Cooldown system': 'rhr', 'Control rods': 'rod', Boron: 'boron', 'Shutdown rods': 'shut', Trips: 'blocks', Neutrons: 'om', Core: 'rod' },
    SYS = { reactor: 'rod', primary: 'pzr', inventory: 'chg', secondary: 'feed', turbine: 'turbine' }, STATE = { eccs: ['Safety injection', 'imrle1mc0lk imrldymb837 imrldz0wqds'], afw: ['Auxiliary feed', 'imrmssr9ihq imrmssoa137'], feed: ['Main feed', 'imrsgjmrjfg imrsgjuh7l0 imrsgjwq1q0'], dump: ['Steam dump', 'imrppqg6mcc imrppquqg16 imrppqxggbj'], adv: ['Steam to air', 'bdAdvAuto bdAdvMan bdAdvClose'], turbine: ['Turbine', 'imro8ktzs3u imro8lddxi imro8len0oi'], chg: ['Charging', 'imrmtg3r8ez imrprbi6ui1 imrqn630s3b'], ltd: ['Letdown', 'imrmtimyxef imrmtin8wm3'], rhr: ['Cooldown system', 'ims3wg27iif ims3xfeye1q'], rcp: ['Coolant pump', 'imrsjy1m9g imrsjy59pnu'], pzr: ['Pressurizer', 'imro969lnex imro96ei9hd imro96h8lip imro8zestdm imro900yzeq imro901sddd'] };
  if (OLD) IN = { startup: ['pzr', 'dump', 'afw'], power: ['pzr', 'feed', 'cond'], cooldown: ['rhr', 'ltd', 'pzr'], emergency: ['eccs', 'chg', 'afw', 'valves', 'adv', 'dump'] };
  var boxes = {}, of = {}, trip = false, page0 = 'power';
  function mk(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }
  function frame(n, h, title, loop, half) { var b = mk('div', 'pp-box' + (half ? ' pp-half' : '')), f = b.appendChild(mk('div', 'bd-tile bd-card bd-loop-' + loop)); b.style.height = h + 'px'; b.setAttribute('data-box', n); f.style.cssText = 'left:0;top:0;width:100%;height:100%'; if (title) { var q = f.appendChild(mk('div', 'bd-box-title', title)); q.style.fontSize = '12px'; } boxes[n] = b; return b; }
  function lay(b, q, h) {   // a tile at its place in the box; its size where one is given
    var t = h.tile(q[0]); if (!t) return; t.style.left = q[1] + 'px'; t.style.top = q[2] + 'px'; if (q[3]) t.style.width = q[3] + 'px'; if (!OLD) t.classList.remove('bd-mid'); if (q[4]) { var f = t.querySelector('.bd-num-frame'); if (f) f.style.height = q[4] + 'px'; else t.style.height = q[4] + 'px'; }
    t.classList.add('cc-tile'); t.classList.remove('cc-gone'); b.appendChild(t); of[q[0]] = b.getAttribute('data-box');
  }
  function text(b, q) { var e = b.appendChild(mk('div', 'bd-tile bd-text bd-cap pp-text', q.t)); e.style.left = q.x + 'px'; e.style.top = q.y + 'px'; }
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
  var said = false;   // the texts of the walkthroughs and of the Instructor name this column's tabs: ui/board_tab_words.js
  RD.BoardCol = {
words: function () { var W = RD.BoardTabWords; if (said || !W || !RD.MANUAL_PROCEDURES) return; said = true; W.all(RD.MANUAL_PROCEDURES.pwr2 || {}); var R = RD.INSTRUCTOR_RULES || RD.PWR_INSTRUCTOR_RULES; if (R) W.all(R); if (RD.FREE_PLAY_STARTS) W.all(RD.FREE_PLAY_STARTS, 'emergency'); },
    OLD: OLD, TABS: TABS, TOP: TOP, IN: IN, LETTER: { s: 'startup', p: 'power', h: 'cooldown', e: 'emergency' }, build: build, boxes: function () { return boxes; }, W: W,
    parts: function () { var P = {}; Object.keys(IN).forEach(function (t) { P[t] = { parts: IN[t].filter(function (b) { return STATE[b]; }).map(function (b) { return [STATE[b][0], STATE[b][1].split(' '), []]; }) }; }); return P; },
    home: function (id, page) { return of[id] ? tabOf(of[id], page) : null; }, boxOf: function (id) { return of[id]; }, machine: function (k, m) { return MACH[m] || SYS[k]; },
    /* WHICH TAB LIGHTS when a control is out of its normal state (decided 2026-12-26; before, every tab that held it lit): ONE at most, the one to go to. A light says "go there", and two lights say nothing. So not the open tab, where the control
     * is in sight: its box is framed in yellow or red instead. In an accident Emergency alone; otherwise the tab of the worst trouble, and the next one when that is dealt with. The Instructor's list names all of them */
    tone: function (T) { Object.keys(boxes).forEach(function (n) { ['y', 'r'].forEach(function (c) { boxes[n].classList.toggle('pp-is-' + c, T[n] === c); }); }); },
    /* a machine or system of the drawing -> its box and the tab to open */
    where: function (k, m, page) { if (TABS[k] && !m) return { tab: k, box: null }; var b = MACH[m] || SYS[k]; if (!b) return null; var t = tabOf(b, page); return { tab: t === 'top' ? page : t, box: b }; },
    tripped: function (y) { trip = y; },
    fill: function (el, page, box) {
      page0 = page; try { localStorage.setItem(KEY, page); } catch (e) {} Object.keys(boxes).forEach(function (n) { if (TOP.indexOf(n) < 0) el.store.appendChild(boxes[n]); boxes[n].classList.remove('pp-mark'); }); IN[page].forEach(function (n) { el.slot.appendChild(boxes[n]); });
      if (box && boxes[box]) { void boxes[box].offsetWidth; boxes[box].classList.add('pp-mark'); } if (RD.PwrBoard && RD.PwrBoard.cutZones) RD.PwrBoard.cutZones();   // the boxes have other neighbours now
    },
    first: function () { try { var t = localStorage.getItem(KEY); if (TABS[t]) return t; } catch (e) {} return page0; },
    /* the size: the old board's own at the same window or larger, and at 1366x768 the largest at which every tab stands whole */
    base: function () { var s = OLD ? innerHeight * 0.000937 : Math.max(0.846, innerHeight * 0.00101); return Math.round(W * Math.min(1.6, Math.max(0.846, s)) + 8); },
    scale: function (col, panel) { var s = (col.clientWidth - 8) / W; panel.style.zoom = s; panel.style.setProperty('--zs', s.toFixed(4)); panel.style.width = W + 'px'; var H = Math.floor(col.clientHeight / s * 100) / 100; panel.style.height = H + 'px'; col.classList.toggle('pp-air', H > 950 && !OLD); }
  };
})();
