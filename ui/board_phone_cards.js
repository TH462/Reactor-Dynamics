/* RD.BoardPhone: the card board (ui/board_cards.js) on a phone (owner, 2026-12-25: "We should try to make the phone version work similarly to the new desktop version so the design
 * language is familiar"; "We could just accept the diagram will be small on the phone."; "what if we compress some of the components closer together?").
 *
 * The board is ui/board_cards.js as on the desktop: its tabs, panel contents, names, colours, outlines, dimming and leaks are used, none is repeated here. This file has only what a
 * phone needs otherwise: the arrangement (the desktop's own layout function with shorter pipes), the places of the names, one column from the top of the screen to the thumbs, and touch.
 * Everything stands inside the board's stage, the panel at true pixels (scaled back by 1/--bd-s), so the board's own handlers reach all of it.
 *
 * A card that is read (COVER: the steps, the menu) covers the plant on an upright phone and has its height, and the plant stands still while it does (owner, 2026-12-29: "When the diagram isn't visible ... pause the
 * sim. Unpause when the diagram is visible again. This allows us to cover the diagram without consequence."). What pauses it is not the card's name but look(): most of the plant's rectangle is not in sight.
 *
 * Top: play, clock, speed, SCRAM, menu; six gauges; the plant, always whole; the walkthrough's line; the open tab's controls (they scroll if they must); the tabs. */
(function () {
  'use strict';
  var RD = window.RD = window.RD || {}, Q = location.search || '', asked = !(RD.BoardChoice && RD.BoardChoice.classic);
  var PINLINE = !/[?&]pin=0\b/.test(Q);   // rods and load on a line of their own, in sight over every tab
  var on = false, geo = null, A = null, el = {}, sheet = null, LAY = null, hold = null, actT = null, tabOpen = false;
  var ROW = { top: 50, gauges: 84, pin: 74, strip: 60, step: 84, tabs: 88 }, SHORT = 740;   // under this height an open tab puts the step line beside the plant, as every card does

  /* ---- the arrangement: today's desktop one (RD.BoardLayout.base), the same order and places relative to each other, with the pipes between them shorter ---- */
  var LEFT = 534, RIGHT = 1315, TOP = 203, FLOOR = 793;
  var ARR = { iy: 661, P: 760, sg: 780, pump: 70, let: 16, t: { spray: 720, acc: 704, si: 757, chg: 770 }, inv: 991, vw: 157, hx: 906, safe: 1, tight: 1, mx: 16, gap: 20, gov: 156, exh: 1204, slim: 1, dumpX: 1066, vctUp: [1218, 672, 88, 98, 1184], cw: 425, train: [1034, 8, 4], heater: [1062, 60, 36], regen: [895, 40, 24, 12, 9, 31], right: 1304, ax: 970, low: 10, x1: 1312,
    wall: [540, 942, 206, 225], fans: [[566, 342], [587, 342], [566, 363], [587, 363]] };
  /* the readings: x, y (r: the right edge), how (1 one line), its line, and whether it stands there at rest. The system, and what brings a hidden one up, come from the desktop's table */
  var AT = {
    bdCtmtPress: [536, 202, '', [[556, 250], [556, 316]], 1], imrpk4pjcpd: [556, 379, '', [[590, 427], [590, 462]], 1], imrr4fnxhlc: [714, 435, '1r', [[706, 459], [706, 573]], 1], imrr4g29a7c: [775, 663, '1', [[788, 665], [788, 624]], 1],
    ims3wm0d0bu: [968, 204, '1', [[966, 214], [958, 206], [882, 206], [882, 274]], 1] /* before the first branch: all the steam that leaves the steam generator (2026-12-28) */, imrppeh5hkb: [1312, 204, '1r', [[1270, 225], [1270, 262]], 1], ims3xp168iy: [1108, 342, '', [[1136, 390], [1136, 426]], 1], imrsgkz4lq0: [1130, 629, '1', [[1136, 630], [1136, 613]], 1], ims2jva1ff5: [954, 630, '1', [[990, 650], [990, 661]], 1],
    imrmstovyli: [946, 577, '', [[985, 577], [985, 560]]], imsgti0gnpf: [1311, 631, '1r', [[1244, 650], [1244, 661]]], imsgti1p0rm: [786, 693, '1', [[782, 703], [778, 691]]], ims3w1cb6jc: [786, 715, '1', [[782, 725], [774, 739]]], imrppyp0wfo: [764, 746, '1', [[761, 756], [746, 750]]], imrpq0n2ujv: [764, 767, '1', [[761, 777], [746, 768]]],
    ims2jf7fv7m: [652, 254, 'r', [[654, 266], [672, 266]]], imrsgch20pv: [652, 296, 'r', [[654, 288], [692, 288]]], bdPrtPress: [652, 338, 'r', [[654, 346], [686, 346], [686, 328]]], bdSafetyStatus: [684, 213, '1', [[747, 234], [747, 298]]], imsgt6qmdgx: [713, 352, 'r', [[714, 362], [720, 362]]], ims5gq44zgr: [713, 397, 'r', [[714, 416], [760, 416]]],
    bdAdvPct: [866, 236, '1r', [[868, 246], [896, 246]]] /* left of its outlet: the safety valve stands on the other side */, '=imrpp99kx2y': [952, 312, 'n1', [[986, 313], [986, 305]]], imsgunuyvon: [1012, 346, 'r', [[1011, 358], [1020, 358]]] /* over its valve: the feed pump stands under it */, imrppej8ulo: [1034, 302, '', [[1057, 306], [1057, 296]]], bdTurbRpm: [1198, 326, '', [[1206, 328], [1206, 312]]], imro6qutiht: [598, 336, '', [[596, 372], [546, 384], [546, 640]]],
    ims3w1lj7n6: null, bdSealInjection: null, imrmsu1bl4r: null, imrqrouhrdr: null, imsgteavgid: null, ims5gprvl7n: null };   // null: only beside its control, there is no room for it at this size
  function wanted() {
    if (!asked || !window.matchMedia) return false; var w = window.innerWidth, h = window.innerHeight;
    if (on && typing()) return true;   // the keyboard takes height, it does not turn the phone
    return (w <= 700 && h >= w) || (h <= 480 && w <= 1000);
  }
  function typing() { var a = document.activeElement; return !!(a && a.tagName === 'INPUT' && a.closest('.bp-stage')); }
  function $(i) { return document.getElementById(i); }
  function app() { return document.querySelector('.app'); }
  function mk(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }
  function put(e, t) { if (e && e.textContent !== t) e.textContent = t; }
  function key(c, x, f, l) { var b = mk('button', c, x); b.type = 'button'; if (l) b.setAttribute('aria-label', l); b.addEventListener('click', f); return b; }
  function release() { if (RD.PwrBoard && RD.PwrBoard.releaseHeld) RD.PwrBoard.releaseHeld(); }

  function prepare(main) {
    var was = on; shut(); if (was) cover(false); if (el.head) el.head.remove(); on = !!main && wanted(); A = null; el = {}; tabOpen = false; if (was || on) release();
    document.documentElement.classList.toggle('pv-on', on); document.documentElement.classList.toggle('bp-on', on); if (!on) document.documentElement.classList.remove('bp-wide');
    var a = app(); a.classList.toggle('pv', on); a.classList.toggle('bp', on); if (!on) return;
    var q = safe(a); document.documentElement.classList.toggle('bp-wide', q[0] > q[1]); geo = place(q[0], q[1], false);
  }
  /* the page without the camera cut-out, the round corners and the home bar: .app has them as padding (--sat ... in the stylesheet) */
  function safe(a) { var c = getComputedStyle(a), n = function (k) { return parseFloat(c[k]) || 0; }; return [Math.round(a.clientWidth - n('paddingLeft') - n('paddingRight')), Math.round(a.clientHeight - n('paddingTop') - n('paddingBottom'))]; }
  /* The rectangle of the plant on the screen, in pixels. Owner, 2026-12-25: "shrink the phone diagram when a control panel is open." tight: a tab or a card is open, so the plant gives most of its height to
   * it. Its names go with it (.bp-small): the open tab has the same readings at full size. beside: the plant is smaller still and the step line with its keys stands at its right, so a card, or a tab on a short
   * screen, covers neither the rods, Load nor Continue. Held sideways the plant stands beside the controls and keeps its size; the step line has the free half of the top row. */
  function place(W, H, tight, card) {
    var side = W > H, k = (RIGHT - LEFT) / (FLOOR - TOP), left = H - ROW.top - ROW.gauges - (PINLINE ? ROW.pin : 0) - Math.max(ROW.strip, strip()) - ROW.tabs, dw = side ? Math.min(Math.round(W * 0.47), Math.floor((H - ROW.top - ROW.gauges) * k)) : Math.min(W, Math.floor((left - 6) * k)), beside = !!tight && !side && (!!card || H < SHORT);
    if (beside) dw = Math.floor(k * Math.max(112, Math.min(130, H * 0.175))); else if (tight && !side) dw = Math.round(k * Math.min(dw / k, Math.max(0.42 * W / k, Math.min(0.62 * W / k, left - 290))));
    var s = dw / (RIGHT - LEFT), g = { W: W, H: H, side: side, tight: !!tight && !side, beside: beside, s: s, dx: side || beside ? 0 : Math.round((W - dw) / 2), dy: ROW.top + ROW.gauges, dw: dw, dh: Math.ceil((FLOOR - TOP) * s) };
    g.room = left - g.dh; g.few = !g.tight && dw < 345 ? 1.08 : 0;   // a plant this small has room for few names at 11 px
    if (side) g.gw = Math.max(dw, Math.min(384, Math.max(345, W - 400))); return g;   // 345: six gauges of 54 px
  }
  function bounds(g) { return { x: LEFT - g.dx / g.s, y: TOP - g.dy / g.s, w: g.W / g.s, h: g.H / g.s }; }
  function size() {
    var B = RD.BoardLayout, made = B.made[B.PICK].tagsSmall, g = geo, tags = {}, b = bounds(g);
    LAY = B.build(B.set(B.base, ARR), true);
    Object.keys(made).forEach(function (i) { var m = made[i], q = AT[i]; if (m && q !== null) tags[i] = q ? [q[0], q[1], m[2], q[4] ? 1 : 0, q[3], m[5].replace(/[1r]/g, '') + q[2]] : [LAY.at.steamGenerator.x + (m[0] - B.base.sg), m[1], m[2], i === 'bdSgPress' ? 1 : 0, m[4], m[5]]; });
    return { lay: LAY, tags: tags, bounds: b, panel: { x: b.x, y: b.y, w: g.W, h: g.H } };
  }
  /* the plant at the size it has now: no part is made again, the drawing is only scaled and the panel stays where it is */
  function fit(tab) {
    if (!on || !A) return; if (tab !== undefined) tabOpen = !!tab; var up = !!sheet && !covers(sheet), t = tabOpen || up; geo = place(geo.W, geo.H, t, up);
    var g = geo, b = bounds(g), pn = A.el.panel, st = A.el.stage, z = Math.min(1.08, Math.max(0.94, g.W / 390)); A.ctx.bounds = b; pn.style.left = b.x + 'px'; pn.style.top = b.y + 'px';
    z *= g.side ? Math.max(0.8, Math.min(1, g.dw / 390)) : 1; if (g.few) z = g.few; st.classList.toggle('bp-few', !!g.few); st.classList.toggle('bp-fewer', !!g.few && g.dw < 290); st.style.setProperty('--fs', (10.4 * z / g.s).toFixed(2) + 'px'); st.style.setProperty('--fv', (11.6 * z / g.s).toFixed(2) + 'px'); st.style.setProperty('--tl', (11.8 * z / g.s).toFixed(2) + 'px'); st.classList.toggle('bp-small', g.tight || g.side && t); st.classList.toggle('bp-bare', !g.side && !g.tight && g.room < 80); st.classList.toggle('bp-beside', g.beside);
    room('--bp-dh', g.dh); room('--bp-dw', g.dw); if (g.side) room('--bp-col', g.gw); st.style.setProperty('--bp-cl', Math.floor((g.dh - 46) / 16)); lines(); RD.PwrBoard.layout();
  }
  function room(n, v) { document.documentElement.style.setProperty(n, v + 'px'); }   // on the page itself: the 1/M plot is a window of its own
  function lines() { var pin = PINLINE ? ROW.pin : 0; room('--bp-pin', pin); room('--bp-sr', strip() > 44 ? narrow() ? 82 : mid() ? 66 : 50 : 50); room('--bp-plot', pin + (geo.side || geo.beside ? 0 : strip())); }
  function narrow() { return geo.side && geo.W < 720; }   // held sideways on a small phone: the words need five lines
  function mid() { return geo.side && !narrow() && geo.W - geo.gw < 440; }   // ...a fourth one here (an iPhone with its cut-out: 750 px), and Rewind stands only in the step's own card
  function strip() { return el.strip && el.strip.classList.contains('bp-step') ? ROW.step : 44; }

  function mounted(api) {
    A = api; var pn = A.el.panel, st = A.el.stage, g = geo; st.classList.add('bp-stage'); st.classList.toggle('bp-side', g.side); st.classList.toggle('bp-narrow', narrow()); st.classList.toggle('bp-mid', mid()); st.classList.toggle('bp-slim', g.side && g.gw < 384); pn.classList.add('bp');
    pn.style.setProperty('--gw', (g.side ? g.gw : g.W) + 'px');
    /* the top row */
    var top = pn.querySelector('.cc-top'), trip = pn.querySelector('.cc-trip'), time = mk('div', 'bp-time');
    el.play = key('bp-key bp-play', '', function () { $('playBtn').click(); state(); }, 'Play'); el.clock = time.appendChild(mk('b', 'bp-clock')); el.note = time.appendChild(mk('span', 'bp-note')); el.up = key('bp-up', '', function () { if (el.up.to) RD.PhoneView.hook().goBack(el.up.to); state(); }, null); el.up.hidden = true; el.upWhy = el.up.appendChild(mk('span')); el.upTo = el.up.appendChild(mk('b')); time.appendChild(el.up);
    el.speed = key('bp-key', '1\u00d7', function () { toggle('speed'); }, 'Speed'); document.getElementById('speed').addEventListener('click', function (e) { if (on && sheet === 'speed' && e.target.closest('[data-speed]')) close(); }); el.menu = key('bp-key', '\u2630', function () { toggle('menu'); }, 'Menu');
    top.insertBefore(time, top.firstChild); top.insertBefore(el.play, top.firstChild); top.insertBefore(el.speed, top.querySelector('.cc-tile')); top.appendChild(el.menu);
    /* the six gauges themselves (ui/board_gauges.js, in its size for the phone), in one row */
    var cell = Math.floor((g.side ? g.gw : g.W) - 21) / 6; el.gauges = mk('div', 'bp-gauges'); el.g = [].slice.call(st.querySelectorAll('.bd-tile')).filter(function (t) { return RD.BoardGauges.G[t.getAttribute('data-item')]; }).sort(function (a, b) { return a.offsetLeft - b.offsetLeft; }).map(function (t) {
      var b = el.gauges.appendChild(mk('div', 'bp-g')); b.setAttribute('data-gauge', t.getAttribute('data-item')); t.style.left = t.style.top = '0'; t.style.width = cell.toFixed(1) + 'px'; t.style.height = '80px'; b.appendChild(t); return { t: t, b: b }; });
    pn.insertBefore(el.gauges, top.nextSibling); pn.insertBefore(mk('div', 'bp-gap'), el.gauges.nextSibling);
    /* the line between the plant and the controls: the walkthrough's step, or what needs attention, or the way to the Instructor */
    el.strip = mk('div', 'bp-strip'); el.line = key('bp-line', '', function () { toggle('instructor'); }, null); el.lb = el.line.appendChild(mk('b')); el.lm = el.lb.appendChild(mk('span')); el.lt = el.lb.appendChild(mk('span')); el.lx = el.line.appendChild(mk('span')); el.lb.className = 'bp-lt'; el.lx.className = 'bp-lx'; el.strip.appendChild(el.line);
    el.back = key('bp-key bp-back', 'Rewind', function () { var b = document.querySelector('#cklRun .wt-rewind, .wt-rewind'); if (b) b.click(); }, 'Rewind step'); el.next = key('bp-key bp-next', 'Continue', function () { var b = document.querySelector('.wt-continue'); if (b) b.click(); }, null); 
    el.chart = key('bp-key bp-chart', 'Chart', function () { toggle('chart'); }, null); el.strip.appendChild(el.chart); el.strip.appendChild(el.back); el.strip.appendChild(el.next); trip.classList.add('bp-trip'); pn.insertBefore(el.strip, A.el.slot);
    /* an eighth key in the tabs' second row */
    el.alarms = key('bp-alarms', 'Alarms 0', function () { toggle('alarms'); }, null); el.alarms.setAttribute('data-alarms-key', ''); A.el.tabs.emergency.parentNode.appendChild(el.alarms); A.el.tabs.emergency.parentNode.addEventListener('click', function (e) { var b = e.target.closest('.cc-tab'); if (!b) return; if (RD.OneOverM) RD.OneOverM.close(); if (!sheet) return; close(); if (b.classList.contains('cc-open')) e.stopPropagation(); }, true);   // a card over the open tab: its key brings the tab back
    fixed(); tanks(); touch(st, pn); boxes(pn);
    el.head = mk('div', 'pv-phead bp-head'); el.title = el.head.appendChild(mk('b')); el.head.appendChild(mk('span', 'bp-why', 'Plant paused while this is open')); el.head.appendChild(key('bp-key', 'Close', close, null)); app().appendChild(el.head);
    state();
  }
  /* control rods, boron and load, on the desktop always under SCRAM: here at the top of the tab they belong to */
  function fixed() {
    var pin = A.el.pin, by = {}, order = []; if (!pin) return; A.el.swap = {}; [].forEach.call(pin.querySelectorAll('[data-rd]'), function (e) { A.el.swap[e.getAttribute('data-rd')] = e; });   // startup rate and neutron range change places with power and \u0394REF below 5 %: board_cards.js finds them here
    [].slice.call(pin.querySelectorAll('.cc-row')).forEach(function (r) { var s = r.getAttribute('data-sec'); if (!by[s]) { by[s] = []; order.push(s); } by[s].push(r); });
    order.reverse().forEach(function (s) {
      var tab = s === 'Load' ? 'turbine' : 'reactor', stay = PINLINE && s !== 'Boron', rows = by[s].filter(function (r) { return !(stay && (r.classList.contains('cc-cap') || r.classList.contains('cc-hold') || s === 'Load')); }); if (!rows.length) return;
      var sec = mk('section', 'cc-sec'); sec.setAttribute('data-sec', s); rows.forEach(function (r) { r.removeAttribute('data-sec'); sec.appendChild(r); var c1 = s === 'Boron' && r.classList.contains('cc-pair') && r.querySelector('.cc-cap1'); if (c1) sec.firstChild.querySelector('.cc-cells').appendChild(c1); [].forEach.call(r.querySelectorAll('.cc-tile[data-item]'), function (t) { A.homes[t.getAttribute('data-item')] = tab; }); });
      var b = A.el.bodies[tab]; b.insertBefore(sec, b.firstChild);
    });
    if (!pin.querySelector('.cc-row')) pin.hidden = true;
  }
  function tanks() { [].forEach.call(A.el.stage.querySelectorAll('.cc-tank'), function (t, i) { if (!i) return; put(t, 'Volume control tank'); var b = LAY.at.imrmsjta95r; t.classList.add('bp-two'); t.style.left = b.x + 'px'; t.style.width = b.w + 'px'; t.classList.add('cc-mid'); t.style.top = b.y + b.h / 2 - 1 + 'px'; }); }

  /* ---- touch ----
   * A press on the plant opens a tab and nothing else (board_cards.js holds it back from the machines). A control that moves while it is held starts only after the finger has stood still on it for a moment, so a
   * finger that wants to scroll moves nothing; it stops when the finger leaves the key. What it moves is outlined from the first touch until a little after. */
  var STILL = 110, SLIDE = 9;
  function touch(st, pn) {
    ['mouseenter', 'mousemove', 'mouseover'].forEach(function (v) { st.addEventListener(v, function (e) { e.stopPropagation(); }, true); });   // what a browser makes up after a touch: it would leave a hover standing
    st.addEventListener('focus', function (e) { if (e.target.closest('.cc-tab')) e.stopPropagation(); }, true);
    pn.addEventListener('pointerdown', function (e) {
      if (e.__cp) return; var row = e.target.closest('.cc-row'), ids = A.ctrlOf(e.target, null); clearTimeout(actT); if (ids.length) A.acts(ids); else A.acts([]); if (!ids.length && row && !e.target.closest('button, input')) { ids = A.ctrlOf(e.target, row); A.acts(ids); }
      var b = e.target.closest('[data-momentary], .bd-num-steps button, .bd-num-steps > *'); if (!b || b.disabled) return; e.stopPropagation(); e.stopImmediatePropagation();
      drop(); hold = { b: b, id: e.pointerId, x: e.clientX, y: e.clientY, type: e.pointerType, live: false, t: setTimeout(start, STILL) };
    }, true);
    pn.addEventListener('pointerup', function (e) { actT = setTimeout(function () { if (A) A.acts([]); }, 2200); if (!hold || e.__cp || e.pointerId !== hold.id) return; if (!hold.live) { start(); } var h = hold; hold = null; setTimeout(function () { if (h.live) fire(h, 'pointerup'); }, 0); }, true);
    pn.addEventListener('pointermove', function (e) {
      if (!hold || e.pointerId !== hold.id) return; if (!hold.live) { if (Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > SLIDE) drop(); return; }
      var q = hold.b.getBoundingClientRect(); if (e.clientX < q.left - 6 || e.clientX > q.right + 6 || e.clientY < q.top - 6 || e.clientY > q.bottom + 6) drop();
    }, true);
    pn.addEventListener('pointercancel', drop, true); pn.addEventListener('scroll', drop, true); pn.addEventListener('contextmenu', function (e) { if (e.target.closest('button')) e.preventDefault(); });
  }
  function fire(h, n) { var ev = new PointerEvent(n, { bubbles: true, cancelable: true, pointerId: h.id, pointerType: h.type, button: 0, buttons: n === 'pointerdown' ? 1 : 0, clientX: h.x, clientY: h.y }); ev.__cp = true; h.b.dispatchEvent(ev); }
  function start() { if (!hold || hold.live) return; clearTimeout(hold.t); hold.live = true; fire(hold, 'pointerdown'); }
  function drop() { if (!hold) return; clearTimeout(hold.t); var h = hold; hold = null; if (h.live) fire(h, 'pointerup'); release(); }

  /* A phone's number pad has no Enter. While a box has the keyboard its Enter key stands in the place of the two arrows, so it is in sight wherever the box is; it presses the board's own Enter. A tap selects
   * the old number and typing replaces it (once more after the tap: Safari puts the caret back when it ends). */
  function boxes(pn) {
    [].forEach.call(A.el.stage.querySelectorAll('.cc-panel .bd-num-frame, .cc-store .bd-num-frame'), function (f) {
      var i = f.querySelector('input'), go = function () { i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' })); }, b = key('bp-enter', 'Enter', go, null), all = function () { var v = i.value; i.select(); setTimeout(function () { if (document.activeElement === i && i.value === v) i.select(); }, 0); }, fresh = false;
      b.tabIndex = -1; b.addEventListener('mousedown', function (e) { e.preventDefault(); }); // a plain click: a finger that slides off sends nothing
      i.setAttribute('enterkeyhint', 'done');
      i.addEventListener('focus', function () { fresh = true; all(); }); i.addEventListener('click', function () { if (fresh) all(); fresh = false; }); f.appendChild(b);
    });
  }

  /* ---- alarms, chart, Instructor, menu, speed: today's own cards over the controls; the plant stays in sight ---- */
  var TITLE = { alarms: 'Alarms', chart: 'Chart', instructor: 'Instructor', menu: 'Menu', speed: 'Speed' };
  function title(p) { return p === 'instructor' && RD.SideWord ? RD.SideWord() : TITLE[p]; }   // the first tab's name: Walkthrough, Scenario or Instructor
  function toggle(p) { if (sheet === p) close(); else open(p); }
  function shut() { if (sheet) app().classList.remove('pv-p', 'pv-p-' + sheet); sheet = null; mark(); if (el.head) { el.head.hidden = true; put(el.chart, 'Chart'); app().classList.remove('bp-nohead', 'bp-inhead', 'bp-cover'); } }
  /* ---- the plant out of sight, the plant stands still ---- */
  var COVER = { instructor: 1, menu: 1 }, covered = false;
  function covers(p) { return !!COVER[p] && !!geo && !geo.side; }   // held sideways the plant stands beside every card
  /* the part of the plant's rectangle in sight, 0 to 1. A notice that lies over the plant for some seconds does not count, and a window over the whole page has a hold of its own (openModal, ui/app.js): null */
  function look() {
    if (!on || !A || !geo) return 1; var q = A.el.panel.getBoundingClientRect(), n = 0, ok = 0, i, j, e;
    for (i = 0; i < 8; i++) for (j = 0; j < 6; j++) { e = document.elementFromPoint(q.left + geo.dx + (i + 0.5) * geo.dw / 8, q.top + geo.dy + (j + 0.5) * geo.dh / 6); if (e && e.closest('.mission-overlay, .manual-overlay')) continue; n++; if (e && e.closest('.bp-stage, .app-toast')) ok++; }
    return n ? ok / n : null;
  }
  function cover(c) { if (c === covered) return; covered = c; var h = RD.PhoneView.hook && RD.PhoneView.hook(); if (h && h.cover) h.cover(c); if (on) state(); }
  /* Only a card that covers may hold the plant, and it must be the open one: a hold nobody can see has no way out (review 2026-12-30: a number box had the keyboard, lift() had moved the board up, so look() found no plant behind Alarms or
   * Speed; the plant stood, no line said so, and Play did nothing). Under a window (null) the card counts as covering: it does when the window goes */
  function sight() { var c = !!sheet && covers(sheet), v = c ? look() : 1; cover(c && (v === null || v < 0.5)); }
  function uncover() { if (!covered) return; close(); if (!sheet) cover(false); }   // close() does nothing without a card: the hold goes all the same
  /* a card closed again leaves the tab where it was (critic 2026-12-26: it went to its top); a step's key is brought into sight anew */
  var kept = null;
  function close() { if (!sheet) return; shut(); fit(); sight(); if (A) { A.guide(); if (kept && kept.b === A.el.slot.firstElementChild) A.el.slot.scrollTop = kept.y; kept = null; opened(); } }
  function opened() { asks = null; }   // the tab stands at its top again: what a step asks for is brought into sight anew
  function open(p) {
    if (!sheet && A) kept = { b: A.el.slot.firstElementChild, y: A.el.slot.scrollTop }; shut(); drop(); if (RD.OneOverM) RD.OneOverM.close(); var h = RD.PhoneView.hook(), a = app(); sheet = p; a.classList.add('pv-p', 'pv-p-' + p); el.head.hidden = false; put(el.title, title(p)); mark(); a.classList.toggle('bp-cover', covers(p)); fit(); var low = geo.side || geo.H < 600 && !covers(p); el.head.hidden = p === 'chart' && low; app().classList.toggle('bp-nohead', el.head.hidden); app().classList.toggle('bp-inhead', p === 'instructor' && low); put(el.chart, el.head.hidden ? 'Close' : 'Chart');   // little height: the chart gets the title's too, and its own key closes it
    if (A) A.guide(); if (p === 'instructor' && h) { h.selectTab('instructor'); cardTop(); fresh = false; var now = document.querySelector('#instrCurrent tr.sl-cur'); if (now) { now.scrollIntoView({ block: 'center' }); window.scrollTo(0, 0); } }     // an accident list opens at the step that is due
    if (p === 'chart' && h) { window.dispatchEvent(new Event('resize')); h.drawChart(); }   // the plant may stand still: no picture would come by itself
    sight();
  }
  /* THE INSTRUCTOR'S CARD OPENS AT ITS TOP, and so does each new step, result or report in it: it came up at "More", its goal and actions out of sight (play-test 2026-12-26). A step that comes while a finger is down waits for it. */
  var told = '', fresh = false;
  function cardTop() { [].forEach.call(document.querySelectorAll('.instr-body, .instr-body *'), function (e) { if (e.scrollTop) e.scrollTop = 0; }); }
  function news(s) { var i = s.instructor || {}, c = i.checklist, k = [c ? c.procedure_id + c.step_index + !!c.complete + !!c.trip_notice : '', i.coach ? i.coach.seq : ''].join('|'); if (k !== told) { told = k; fresh = true; } if (fresh && !busy()) { fresh = false; if (sheet === 'instructor') cardTop(); } }
  function mark() { [['alarms', el.alarms], ['chart', el.chart], ['instructor', el.line], ['menu', el.menu], ['speed', el.speed]].forEach(function (q) { if (q[1]) { q[1].classList.toggle('bp-on', sheet === q[0]); q[1].setAttribute('aria-expanded', sheet === q[0] ? 'true' : 'false'); } }); }

  function state() {
    if (!on || !A) return; var b = $('playBtn'), run = b && !b.classList.contains('paused'), h = RD.PhoneView.hook(); put(el.play, run ? '\u275a\u275a' : '\u25b6'); el.play.classList.toggle('bp-paused', !run); el.play.setAttribute('aria-label', run ? 'Pause' : 'Play');
    put(el.clock, geo.W < 350 && !geo.side ? $('clock').textContent.replace('T+', '') : $('clock').textContent); var c = h && h.clock(); if (c) { put(el.speed, c.rate + '\u00d7'); put(el.note, c.text.replace(/ (min|s|h) of plant time pass/, ' plant-$1 pass')); el.note.className = 'bp-note' + (c.cls || '');
      /* the way back to the time warp, over the clock while the step's card is closed (the card has its own): the reason, then the plant's clock, and the button's words under it */
      var up = sheet !== 'instructor' && c.up || 0; el.up.hidden = !up; el.up.to = up; if (up) { var y = c.text.replace(/^Now \d+\u00d7: /, ''); put(el.upWhy, c.cls ? y.charAt(0).toUpperCase() + y.slice(1) : $('clock').textContent); put(el.upTo, 'Go back to ' + up + '\u00d7'); } }
  }
  function step() {   // the open walkthrough step, as the Instructor card has it
    var k = document.querySelector('.wt-continue') || document.querySelector('.wt-rewind'), s = k && k.closest('.ckl-step'); return s ? { s: s, go: document.querySelector('.wt-continue'), back: document.querySelector('.wt-rewind') } : null;
  }
  var GUIDE = /ckl-(step|watch|check)-glow|instr-glow|hl-(glow|pin)/;
  /* The control a step asks for can stand under the fold of its tab. When the asked control changes, the tab scrolls to it once; after that the scroll is the player's. */
  var asks = '', touches = 0, down = {}, quiet = 0, REST = 700;
  /* Never under a finger: a tab that moved while one was down put another key under it, and the lift pressed that one (MEASURED 2026-12-26: a finger on AUTO sent the feed pump's OFF). A pan ends its pointer
   * (pointercancel) while the finger is still on the glass, so the touches count too; and a tab still gliding is the player's. */
  function busy() { return touches > 0 || Object.keys(down).length > 0 || Date.now() - quiet < REST; }
  /* ...and the open walkthrough step: a finger on it, or its own scroll under way (the fold of the finished worksteps waits for this, cklFoldNow in ui/app.js) */
  var card = 0, still = 0, mine = {}; function onCard(t) { return !!(t && t.closest && t.closest('#instrCurrent, #cklRun, .instr-body')); }
  /* the phone page of 1.12, where a walkthrough stands under the plant: its step folds by the same rule, so its fingers count too */
  var small = window.matchMedia ? window.matchMedia('(max-width: 700px)') : { matches: false }; function old() { return !asked && small.matches; }
  function cardBusy() { return (on || old()) && (card > 0 || Date.now() - still < REST); }
  function allUp() { touches = card = 0; down = {}; mine = {}; }   // the page is left: no finger is on it
  function fingers() {
    var f = function (n, h) { document.addEventListener(n, function (e) { if (on || old()) h(e); }, { capture: true, passive: true }); }, up = function (e) { delete down[e.pointerId]; quiet = Date.now(); };
    f('pointerdown', function (e) { down[e.pointerId] = 1; }); f('pointerup', function (e) { up(e); if (e.pointerType === 'touch') { touches = Math.max(0, touches - 1); if (!touches && card) { still = Date.now(); card = 0; mine = {}; } } }); f('pointercancel', up);
    /* THE END OF A TOUCH GOES TO THE NODE THE FINGER CAME DOWN ON, also when a redraw has taken that node off the page, and then it never comes to the document (critic 2026-12-26: the card is drawn again under the finger, and the fold
     * stood still for good). So that node is listened to as well; which fingers began on the card is kept by their numbers, and every touch event says which are still on the glass */
    var count = function (e) { touches = e.touches.length; card = [].filter.call(e.touches, function (q) { return mine[q.identifier]; }).length; };
    var gone = function (e) { if (card) still = Date.now(); count(e); if (!touches) { down = {}; mine = {}; } quiet = Date.now(); };
    f('touchstart', function (e) { [].forEach.call(e.changedTouches, function (q) { mine[q.identifier] = onCard(q.target); ['touchend', 'touchcancel'].forEach(function (n) { q.target.addEventListener(n, gone, { passive: true }); }); }); count(e); });
    ['touchend', 'touchcancel'].forEach(function (n) { f(n, gone); });
    f('scroll', function (e) { if (e.target.querySelector && (onCard(e.target) || e.target.querySelector('#cklRun')) && still && Date.now() - still < REST) still = Date.now(); });   // a glide after the finger has gone
    f('scroll', function (e) { if (e.target.classList && e.target.classList.contains('cc-slot')) quiet = Date.now(); });
  }
  function bring() {
    var c = el && document.querySelector('.bp > .cc-slot'); if (!c || hold || busy() || c.contains(document.activeElement) && /INPUT/.test(document.activeElement.tagName)) return;
    var g = [].slice.call(c.querySelectorAll('.ckl-step-glow, .ckl-act')).map(function (h) { return h.closest('[data-item]'); }).filter(function (t) { return t && t.getClientRects().length; }), k = g.map(function (t) { return t.getAttribute('data-item'); }).join();
    if (k === asks) return; asks = k; if (!g.length) return; var b = c.getBoundingClientRect(), q = g[0].getBoundingClientRect(); if (q.top >= b.top + 4 && q.bottom <= b.bottom - 4) return; c.scrollTop += q.top - b.top - Math.max(8, (b.height - q.height) / 3);
  }
  function tick(s, todo) {
    bring();
    if (!on || !A) return; state(); news(s); if (sheet === 'instructor') put(el.title, title(sheet));
    el.g.forEach(function (q) { var w = GUIDE.test(q.t.className + ' ' + [].map.call(q.t.querySelectorAll('[class*="glow"], [class*="hl-"]'), function (x) { return x.getAttribute('class'); }).join(' ')); if (q.w !== w) { q.w = w; q.b.classList.toggle('bp-want', w); } });
    var n = 0, fresh = false, crit = false; (s.alarms || []).forEach(function (a) { if (a.state === 'clear') return; n++; if (a.state === 'active_unacknowledged') fresh = true; if (a.priority === 'critical') crit = true; });
    put(el.alarms, 'Alarms ' + n); el.alarms.classList.toggle('bp-act', n > 0); el.alarms.classList.toggle('bp-crit', crit); el.alarms.classList.toggle('bp-new', fresh);
    var w = step(), HK = RD.PhoneView.hook(), sl = !w && HK && HK.startLine ? HK.startLine() : null, ck = (s.instructor || {}).checklist, P = s.instruments || {}, off = P.rps_scrammed === true; if (el.strip.classList.contains('bp-step') !== !!(w || sl)) { el.strip.classList.toggle('bp-step', !!(w || sl)); fit(); } el.strip.classList.toggle('bp-list', !!sl); var end = !!(ck && ck.complete); el.back.hidden = !w; el.next.hidden = !w || end;
    if (w) {
      var t = w.s.querySelector('.ckl-line-act') || w.s.querySelector('.ckl-do-now, .ckl-txt'), tb = w.s.querySelector('.ckl-line-tab'), op = !sheet && RD.BoardCards.state().open;   /* the tab the whole step is on, as the card's own line says it; left out while that tab is open, the line has little room */
      if (tb && op && tb.textContent.toLowerCase().indexOf(' ' + op + ' tab') >= 0) tb = null;
      put(el.lt, end ? (ck.damaged ? 'Walkthrough ended' : 'Walkthrough complete') : ck ? 'Step ' + (ck.step_index + 1) + ' of ' + ck.step_total + (tb && !end ? tb.textContent : '') : 'Step'); put(el.lx, end ? 'Tap here for the result and the next one.' : line(w.s, t));
      var mm = end ? 'done' : ((/ckl-mark-(done|now)/.exec((w.s.querySelector('.ckl-line .ckl-mark') || {}).className) || [])[1] || ''), bad = !!w.s.querySelector('.ckl-line .ckl-line-out'); if (el.bad !== bad) { el.bad = bad; el.lx.classList.toggle('ckl-cond-out', bad); } if (el.mk !== mm) { el.mk = mm; el.lm.innerHTML = RD.CklShort.markSvg(mm); }   // the card's own mark
      el.back.disabled = !w.back || w.back.disabled; el.next.disabled = !w.go || w.go.disabled; el.next.classList.toggle('bp-ready', !el.next.disabled);
    } else if (sl) {   // an accident list's due step: its time, the tab its button stands on (left out while that tab is open), its short words
      if (el.mk) { el.mk = ''; el.lm.innerHTML = ''; } var opn = !sheet && RD.BoardCards.state().open; put(el.lt, sl.head + (sl.tab && sl.tab.toLowerCase() !== String(opn || '').replace(/^(primary|inventory)$/, function (q) { return q === 'primary' ? 'primary pressure' : 'primary inventory'; }) ? ', ' + sl.tab + ' tab' : '')); put(el.lx, sl.text);
    } else { if (el.mk) { el.mk = ''; el.lm.innerHTML = ''; } var co = (s.instructor || {}).coach, m = off ? ['Reactor tripped', co && co.next && document.querySelector('#instrCurrent .coach') ? co.next.brief : A.el.why.textContent] : todo && todo.length ? ['Needs attention', todo[0].t] : title('instructor') === 'Scenario' ? ['Scenario', 'Tap here for its steps.'] : ['Instructor', 'Free play']; put(el.lt, m[0]); put(el.lx, m[1] || ''); }
    el.line.classList.toggle('bp-warn', sl ? !!sl.late : !w && !off && !!(todo && todo.length)); el.line.classList.toggle('bp-red', !w && !sl && off);   // the colour rule: red for a trip
  }
  function line(s, t) { return (t || s).textContent.replace(/\s+/g, ' ').trim().slice(0, 160); }

  /* ---- the size of the screen ---- */
  function check() {
    if (!asked || !RD.BoardCards) return; var w = wanted(), h = RD.PhoneView.hook && RD.PhoneView.hook(); if (!h) return;
    if (w !== on) { h.rebuild(); return; } if (!on || typing()) return;
    var q = safe(app()); if (Math.abs(q[0] - geo.W) > 1 || Math.abs(q[1] - geo.H) > 1) { var was = sheet; RD.BoardCards.again(); if (was) open(was); }
  }
  /* The keyboard covers the lower half: the page moves up just enough for the box in hand. The top row with SCRAM (sideways the step line too) does not go with it, also when Safari itself has moved the page. */
  function lift() {
    var w = document.querySelector('.bp-stage'), v = window.visualViewport, on2 = on && typing() && !!v, over = 0; w = w && w.parentNode; if (!w) return;
    var up = !!w.style.translate; w.style.translate = ''; if (on2) { var b = document.activeElement.getBoundingClientRect(); over = Math.max(0, Math.round(b.bottom + 12 - (v.offsetTop + v.height))); if (over) w.style.translate = '0 ' + -over + 'px'; }
    var back = over + (on2 ? Math.round(v.offsetTop) : 0); [w.querySelector('.cc-top'), geo && geo.side ? el.strip : null].forEach(function (e) { if (e) e.style.translate = back ? '0 ' + back + 'px' : ''; });
    if (up && !over) sight();   // the board is back in its place: look again
  }
  if (asked) {
    var t = null; window.addEventListener('resize', function () { clearTimeout(t); t = setTimeout(function () { check(); lift(); }, 150); }); if (window.visualViewport) ['resize', 'scroll'].forEach(function (n) { window.visualViewport.addEventListener(n, lift); }); fingers();
    document.addEventListener('focusin', function () { if (on) setTimeout(lift, 250); }); document.addEventListener('focusout', function () { if (on) setTimeout(function () { if (!typing()) window.scrollTo(0, 0); lift(); check(); }, 60); });
    ['pagehide', 'blur'].forEach(function (v) { window.addEventListener(v, function () { if (on) { drop(); release(); allUp(); } }); }); document.addEventListener('visibilitychange', function () { if (on && document.hidden) { drop(); release(); allUp(); } });
  }
  else { fingers(); var away = function () { if (old()) allUp(); }; ['pagehide', 'blur'].forEach(function (v) { window.addEventListener(v, away); }); document.addEventListener('visibilitychange', function () { if (document.hidden) away(); }); }
  RD.BoardPhone = { asked: asked, active: function () { return on; }, folds: function () { return on || old(); }, cardBusy: cardBusy, wanted: wanted, prepare: prepare, size: size, mounted: mounted, fit: fit, tick: tick, open: open, close: close, uncover: uncover, covered: function () { return covered; }, look: look, opened: opened, sheet: function () { return sheet; }, geo: function () { return geo; }, arr: ARR, at: AT };
})();
