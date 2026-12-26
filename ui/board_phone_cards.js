/* RD.BoardPhone: the card board (?board=cards) on a phone (owner, 2026-12-25: "We should try to make the phone version work similarly to the new desktop version so the design
 * language is familiar"; "We could just accept the diagram will be small on the phone."; "what if we compress some of the components closer together?").
 *
 * The board is ui/board_cards.js as on the desktop: its tabs, panel contents, names, colours, outlines, dimming and leaks are used, none is repeated here. This file has only what a
 * phone needs otherwise: the arrangement (the desktop's own layout function with shorter pipes), the places of the names, one column from the top of the screen to the thumbs, and touch.
 * Everything stands inside the board's stage, the panel at true pixels (scaled back by 1/--bd-s), so the board's own handlers reach all of it.
 *
 * Top: play, clock, speed, SCRAM, menu; six gauges; the plant, always whole; the walkthrough's line; the open tab's controls (they scroll if they must); the tabs. */
(function () {
  'use strict';
  var RD = window.RD = window.RD || {}, Q = location.search || '', asked = /[?&]board=cards(?=&|$)/.test(Q);
  var PINLINE = /[?&]pin=1\b/.test(Q);   // rods and load on a line of their own above every tab; without it they stand at the top of Reactor and Turbine
  var on = false, geo = null, A = null, el = {}, sheet = null, LAY = null, hold = null, actT = null, tall = 0;
  var ROW = { top: 50, gauges: 84, strip: 44, tabs: 88 };

  /* ---- the arrangement: today's desktop one (RD.BoardLayout.base), the same order and places relative to each other, with the pipes between them shorter ---- */
  var LEFT = 534, RIGHT = 1315, TOP = 203, FLOOR = 793;
  var ARR = { P: 760, sg: 780, pump: 70, let: 16, t: { spray: 720, acc: 704, si: 757, chg: 770 }, inv: 991, vw: 157, hx: 906, m: 18, gap: 20, gx: -30, right: 1310, ax: 976, feedX: 1044, x1: 1312,
    wall: [540, 942, 206, 170], cuts: [711, 798, 1046, 513], fans: [[557, 344], [578, 344], [557, 365], [578, 365]] };
  /* the readings: x, y (r: the right edge), how (1 one line), its line, and whether it stands there at rest. The system, and what brings a hidden one up, come from the desktop's table */
  var AT = {
    bdCtmtPress: [537, 204, '', [[564, 246], [570, 276]], 1], imrpk4pjcpd: [556, 380, '', [[606, 421], [606, 464]], 1], imrr4fnxhlc: [715, 440, 'r', [[706, 481], [706, 573]], 1], imrr4g29a7c: [786, 660, '1', [[884, 661], [884, 643]], 1],
    ims3wm0d0bu: [880, 204, '1', [[888, 225], [888, 274]], 1], imrppeh5hkb: [1312, 204, '1r', [[1270, 225], [1270, 262]], 1], ims3xp168iy: [1052, 346, '', [[1080, 387], [1080, 440]], 1], imrsgkz4lq0: [1034, 574, '', [[1050, 575], [1046, 545]], 1], ims2jva1ff5: [954, 631, '1', [[990, 650], [990, 656]], 1],
    imrmstovyli: [946, 577, '', [[985, 577], [985, 560]]], imsgti0gnpf: [1311, 631, '1r', [[1244, 650], [1244, 656]]], imsgti1p0rm: [786, 688, '1', [[782, 698], [778, 686]]], ims3w1cb6jc: [786, 710, '1', [[782, 720], [774, 734]]], imrppyp0wfo: [764, 746, '1', [[761, 756], [746, 750]]], imrpq0n2ujv: [764, 767, '1', [[761, 777], [746, 768]]],
    ims2jf7fv7m: [652, 254, 'r', [[654, 266], [672, 266]]], imrsgch20pv: [652, 296, 'r', [[654, 288], [692, 288]]], bdPrtPress: [652, 338, 'r', [[654, 346], [686, 346], [686, 328]]], bdSafetyStatus: [684, 213, '1', [[747, 234], [747, 298]]], imsgt6qmdgx: [713, 352, 'r', [[714, 362], [720, 362]]], ims5gq44zgr: [713, 397, 'r', [[714, 416], [760, 416]]],
    bdAdvPct: [944, 229, '1', [[941, 240], [934, 244]]], '=imrpp99kx2y': [950, 305, 'n1', [[968, 306], [968, 298]]], imsgunuyvon: [990, 330, 'r', [[992, 340], [1002, 334]]], imrppej8ulo: [1048, 305, '', [[1057, 306], [1057, 296]]], bdTurbRpm: [1198, 326, '', [[1206, 328], [1206, 312]]], imro6qutiht: [598, 336, '', [[596, 372], [546, 384], [546, 640]]],
    ims3w1lj7n6: null, bdSealInjection: null, imrmsu1bl4r: null, imrqrouhrdr: null, imsgteavgid: null, ims5gprvl7n: null };   // null: only beside its control, there is no room for it at this size
  function wanted() {
    if (!asked || !window.matchMedia) return false; var w = window.innerWidth, h = window.innerHeight;
    if (on && typing()) return true;   // the keyboard takes height, it does not turn the phone
    return (w <= 700 && h >= w) || (h <= 480 && w <= 1000);
  }
  function typing() { var a = document.activeElement; return !!(a && a.tagName === 'INPUT' && a.closest('.cp-stage')); }
  function $(i) { return document.getElementById(i); }
  function app() { return document.querySelector('.app'); }
  function mk(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }
  function put(e, t) { if (e && e.textContent !== t) e.textContent = t; }
  function key(c, x, f, l) { var b = mk('button', c, x); b.type = 'button'; if (l) b.setAttribute('aria-label', l); b.addEventListener('click', f); return b; }
  function release() { if (RD.PwrBoard && RD.PwrBoard.releaseHeld) RD.PwrBoard.releaseHeld(); }

  function prepare(main) {
    var was = on; close(); on = !!main && wanted(); A = null; el = {}; if (was || on) release();
    document.documentElement.classList.toggle('pv-on', on); document.documentElement.classList.toggle('cp-on', on);
    var a = app(); a.classList.toggle('pv', on); a.classList.toggle('cp', on); if (!on) return;
    var c = getComputedStyle(a), W = window.innerWidth, H = Math.round(a.clientHeight - parseFloat(c.paddingTop)); geo = place(W, H);
  }
  /* the rectangle of the plant on the screen, in pixels */
  function place(W, H) {
    var side = W > H, dw = side ? Math.min(Math.round(W * 0.47), Math.floor((H - ROW.top - ROW.gauges) * (RIGHT - LEFT) / (FLOOR - TOP))) : W, s = dw / (RIGHT - LEFT), g = { W: W, H: H, side: side, s: s, dx: 0, dy: ROW.top + ROW.gauges, dw: dw, dh: Math.ceil((FLOOR - TOP) * s) };
    if (side) g.gw = Math.max(dw, 384); return g;
  }
  function size() {
    var B = RD.BoardLayout, made = B.made[B.PICK].tagsSmall, g = geo, s = g.s, tags = {}, b = { x: LEFT - g.dx / s, y: TOP - g.dy / s, w: g.W / s, h: g.H / s };
    LAY = B.build(B.set(B.base, ARR), true);
    Object.keys(made).forEach(function (i) { var m = made[i], q = AT[i]; if (m && q !== null) tags[i] = q ? [q[0], q[1], m[2], q[4] ? 1 : 0, q[3], m[5].replace(/[1r]/g, '') + q[2]] : [LAY.at.steamGenerator.x + (m[0] - B.base.sg), m[1], m[2], i === 'bdSgPress' ? 1 : 0, m[4], m[5]]; });
    return { lay: LAY, tags: tags, bounds: b, panel: { x: b.x, y: b.y, w: g.W, h: g.H } };
  }

  function mounted(api) {
    A = api; var pn = A.el.panel, st = A.el.stage, g = geo; st.classList.add('cp-stage'); st.classList.toggle('cp-side', g.side); pn.classList.add('cp');
    st.style.setProperty('--fs', (Math.max(9.3, 9.8 * Math.min(1, g.s / 0.505)) / g.s).toFixed(2) + 'px'); st.style.setProperty('--fv', (Math.max(9.6, 10.4 * Math.min(1, g.s / 0.505)) / g.s).toFixed(2) + 'px');
    app().style.setProperty('--cp-dh', g.dh + 'px'); pn.style.setProperty('--gw', (g.side ? g.gw : g.W) + 'px');
    /* the top row */
    var top = pn.querySelector('.cc-top'), trip = pn.querySelector('.cc-trip'), time = mk('div', 'cp-time');
    el.play = key('cp-key cp-play', '', function () { $('playBtn').click(); state(); }, 'Play'); el.clock = time.appendChild(mk('b', 'cp-clock')); el.note = time.appendChild(mk('span', 'cp-note'));
    el.speed = key('cp-key', '1\u00d7', function () { toggle('speed'); }, 'Speed'); el.menu = key('cp-key', '\u2630', function () { toggle('menu'); }, 'Menu');
    top.insertBefore(time, top.firstChild); top.insertBefore(el.play, top.firstChild); top.insertBefore(el.speed, top.querySelector('.cc-tile')); top.appendChild(el.menu);
    /* the gauges' places: 62 by 80 at 393 px. Until their component is here, the name, the figure and its colour, from the board's own tile */
    el.gauges = mk('div', 'cp-gauges'); el.g = [].map.call(st.querySelectorAll('.bd-tile'), function (t) { return t; }).filter(function (t) { return t.querySelector('.cc-gname'); }).sort(function (a, b) { return a.offsetLeft - b.offsetLeft; }).map(function (t) {
      var i = t.getAttribute('data-item'), b = el.gauges.appendChild(mk('div', 'cp-g')); b.setAttribute('data-gauge', i); b.appendChild(mk('span', 'cp-gn', GN[i])); var v = b.appendChild(mk('span', 'cp-gv')), n = v.appendChild(mk('b')), u = v.appendChild(mk('i')); t.classList.add('cp-gsrc'); return { id: i, t: t, b: b, n: n, u: u }; });
    pn.insertBefore(el.gauges, top.nextSibling); pn.insertBefore(mk('div', 'cp-gap'), el.gauges.nextSibling);
    /* the line between the plant and the controls: the walkthrough's step, or what needs attention, or the way to the Instructor */
    el.strip = mk('div', 'cp-strip'); el.line = key('cp-line', '', function () { toggle('instructor'); }, null); el.lt = el.line.appendChild(mk('b')); el.lx = el.line.appendChild(mk('span')); el.lt.className = 'cp-lt'; el.strip.appendChild(el.line);
    el.back = key('cp-key cp-back', '\u25c0\u25c0', function () { var b = document.querySelector('#cklRun .wt-rewind, .wt-rewind'); if (b) b.click(); }, 'Rewind step'); el.next = key('cp-key cp-next', 'Continue', function () { var b = document.querySelector('.wt-continue'); if (b) b.click(); }, null); el.strip.appendChild(el.back); el.strip.appendChild(el.next);
    el.chart = key('cp-key cp-chart', 'Chart', function () { toggle('chart'); }, null); el.strip.appendChild(el.chart); trip.classList.add('cp-trip'); pn.insertBefore(el.strip, A.el.slot);
    /* an eighth key in the tabs' second row */
    el.alarms = key('cp-alarms', 'Alarms 0', function () { toggle('alarms'); }, null); A.el.tabs.emergency.parentNode.appendChild(el.alarms); A.el.tabs.emergency.parentNode.addEventListener('click', function (e) { if (e.target.closest('.cc-tab')) close(); }, true);
    fixed(); tanks(); touch(st, pn);
    el.head = mk('div', 'pv-phead cp-head'); el.title = el.head.appendChild(mk('b')); el.head.appendChild(key('cp-key', 'Close', close, null)); app().appendChild(el.head);
    state();
  }
  var GN = { imrzl4b7g9m: 'Power', ims2immk7ks: 'Coolant', ims2immxl2s: 'Subcool', ims2immsvn6: 'Pressure', ims2immon9z: 'Pressurizer', ims2imn1nny: 'Steam gen.' };   // the gauges' phone names (gauges/SPEC.md)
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
  function tanks() { [].forEach.call(A.el.stage.querySelectorAll('.cc-tank'), function (t, i) { if (i) put(t, 'Volume tank'); }); }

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

  /* ---- alarms, chart, Instructor, menu, speed: today's own cards over the controls; the plant stays in sight ---- */
  var TITLE = { alarms: 'Alarms', chart: 'Chart', instructor: 'Instructor', menu: 'Menu', speed: 'Speed' };
  function toggle(p) { if (sheet === p) close(); else open(p); }
  function close() { if (sheet) app().classList.remove('pv-p', 'pv-p-' + sheet); sheet = null; mark(); if (el.head) el.head.hidden = true; }
  function open(p) {
    close(); drop(); var h = RD.PhoneView.hook(), a = app(); sheet = p; a.classList.add('pv-p', 'pv-p-' + p); el.head.hidden = false; put(el.title, TITLE[p]); mark();
    if (p === 'instructor' && h) h.selectTab('instructor'); if (p === 'chart' && h) { window.dispatchEvent(new Event('resize')); h.drawChart(); }
  }
  function mark() { [['alarms', el.alarms], ['chart', el.chart], ['instructor', el.line], ['menu', el.menu], ['speed', el.speed]].forEach(function (q) { if (q[1]) { q[1].classList.toggle('cp-on', sheet === q[0]); q[1].setAttribute('aria-expanded', sheet === q[0] ? 'true' : 'false'); } }); }

  function state() {
    if (!on || !A) return; var b = $('playBtn'), run = b && !b.classList.contains('paused'), h = RD.PhoneView.hook(); put(el.play, run ? '\u275a\u275a' : '\u25b6'); el.play.classList.toggle('cp-paused', !run); el.play.setAttribute('aria-label', run ? 'Pause' : 'Play');
    put(el.clock, $('clock').textContent); var c = h && h.clock(); if (c) { put(el.speed, c.rate + '\u00d7'); put(el.note, c.text); el.note.className = 'cp-note' + (c.cls || ''); }
  }
  function step() {   // the open walkthrough step, as the Instructor card has it
    var k = document.querySelector('.wt-continue') || document.querySelector('.wt-rewind'), s = k && k.closest('.ckl-step'); return s ? { s: s, go: document.querySelector('.wt-continue'), back: document.querySelector('.wt-rewind') } : null;
  }
  function tick(s, todo) {
    if (!on || !A) return; state();
    el.g.forEach(function (q) { var v = A.src(q.id, s); put(q.n, v.n); put(q.u, v.u); if (q.c !== v.c) q.n.style.color = q.c = v.c; var c = (q.t.className + ' ' + [].map.call(q.t.querySelectorAll('[class*="glow"]'), function (x) { return x.getAttribute('class'); }).join(' ')), w = /ckl-(step|watch|check)-glow|instr-glow|hl-/.test(c); if (q.w !== w) { q.w = w; q.b.classList.toggle('cp-want', w); } });
    var n = 0, fresh = false, crit = false; (s.alarms || []).forEach(function (a) { if (a.state === 'clear') return; n++; if (a.state === 'active_unacknowledged') fresh = true; if (a.priority === 'critical') crit = true; });
    put(el.alarms, 'Alarms ' + n); el.alarms.classList.toggle('cp-act', n > 0); el.alarms.classList.toggle('cp-crit', crit); el.alarms.classList.toggle('cp-new', fresh);
    var w = step(), ck = (s.instructor || {}).checklist, P = s.instruments || {}, off = P.rps_scrammed === true; el.strip.classList.toggle('cp-step', !!w); el.back.hidden = el.next.hidden = !w; el.chart.hidden = !!w;
    if (w) {
      var t = w.s.querySelector('.ckl-line-act') || w.s.querySelector('.ckl-do-now, .ckl-txt'); put(el.lt, ck ? 'Step ' + (ck.step_index + 1) + ' of ' + ck.step_total : 'Step'); put(el.lx, line(w.s, t));
      el.back.disabled = !w.back || w.back.disabled; el.next.disabled = !w.go || w.go.disabled; el.next.classList.toggle('cp-ready', !el.next.disabled);
    } else { var m = off ? ['Reactor tripped', A.el.why.textContent] : todo && todo.length ? ['Needs attention', todo[0].t] : ['Instructor', 'Free play']; put(el.lt, m[0]); put(el.lx, m[1] || ''); }
    el.line.classList.toggle('cp-warn', !w && (off || !!(todo && todo.length)));
  }
  function line(s, t) { return (t || s).textContent.replace(/\s+/g, ' ').trim().slice(0, 160); }

  /* ---- the size of the screen ---- */
  function check() {
    if (!asked || !RD.BoardCards) return; var w = wanted(), h = RD.PhoneView.hook && RD.PhoneView.hook(); if (!h) return;
    if (w !== on) { h.rebuild(); return; } if (!on || typing()) return;
    var c = getComputedStyle(app()), H = Math.round(app().clientHeight - parseFloat(c.paddingTop)); if (Math.abs(window.innerWidth - geo.W) > 1 || Math.abs(H - geo.H) > 1) { var was = sheet; RD.BoardCards.again(); if (was) open(was); }
  }
  /* the keyboard covers the lower half: the page moves up just enough for the box in hand */
  function lift() {
    var w = document.querySelector('.cp-stage'), v = window.visualViewport; w = w && w.parentNode; if (!w) return; if (!on || !typing() || !v) { w.style.translate = ''; return; }
    w.style.translate = ''; var b = document.activeElement.getBoundingClientRect(), over = b.bottom + 12 - (v.offsetTop + v.height); if (over > 0) w.style.translate = '0 ' + -Math.round(over) + 'px';
  }
  if (asked) {
    var t = null; window.addEventListener('resize', function () { clearTimeout(t); t = setTimeout(function () { check(); lift(); }, 150); }); if (window.visualViewport) window.visualViewport.addEventListener('resize', lift);
    document.addEventListener('focusin', function () { if (on) setTimeout(lift, 250); }); document.addEventListener('focusout', function () { if (on) setTimeout(function () { lift(); check(); }, 60); });
    ['pagehide', 'blur'].forEach(function (v) { window.addEventListener(v, function () { if (on) { drop(); release(); } }); }); document.addEventListener('visibilitychange', function () { if (on && document.hidden) { drop(); release(); } });
  }
  RD.BoardPhone = { asked: asked, active: function () { return on; }, wanted: wanted, prepare: prepare, size: size, mounted: mounted, tick: tick, open: open, close: close, sheet: function () { return sheet; }, geo: function () { return geo; }, arr: ARR, at: AT };
})();
