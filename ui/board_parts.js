/* RD.BoardParts: a click on a machine of the diagram shows its controls, desktop board of 1.13 (owner, 2026-12-29: "for showing controls on a click we could do it with all the componenets. the panel for that component could pop up or it could
 * be a special tab on the controls panel that only shows the component's panel thats been clicked"; "This would also teach players the physical location of everything and connect it to the controls.").
 * Settings, Click a part: off (as before: a click opens the tab), tab (in the place of the page) or pop (beside the machine). ?parts=off|tab|pop and ?valve=run|show win over the settings.
 * PANELS is the one table: of(item) says which panel a drawn part belongs to, and the click, the light and the open state all ask it. The light (owner: "glow around the part that has a panel and only that part"; "the glow would persist as long as
 * the panel is open. click anywhere else to close the panel.") stands behind the machines of that panel, no pipes, in the board's own glow (RD.PwrBoard.glow, 'part'): no layer of its own, Safari would blur the plant.
 * The boxes are the page's own (ui/board_col.js), moved here and back. Not on the phone: its cards open in a sheet over the diagram. */
(function () {
  'use strict';
  var RD = window.RD = window.RD || {}; if (!RD.BoardCol || RD.BoardCol.OLD) return;
  var C1 = RD.BoardCol, INK = '#ffffff', FORMS = ['off', 'tab', 'pop'], VALVES = ['run', 'show'], KF = 'RD_PARTS', KV = 'RD_PART_VALVE';
  /* name: [title, boxes, the drawn parts] */
  var PANELS = {
    reactor: ['Reactor', ['shut', 'om', 'blocks', 'mg'], ['reactorVessel']], rcp: ['Coolant pump', ['rcp'], ['imrobpq4a70']], pzr: ['Pressurizer', ['pzr'], ['pressurizer']], porv: ['Relief valve', ['porv'], ['porv']], block: ['Block valve', ['block'], ['imrppb3kuav']],
    feed: ['Main feed', ['feed'], ['imrobph7xrq']], afw: ['Auxiliary feed', ['afw'], ['ims2k81zwi8']], afwv: ['Auxiliary feed valve', ['afwv'], ['imrpp2g2m8k']], msiv: ['Main steam valve', ['msiv'], ['imrpp99kx2y']], dump: ['Steam dump', ['dump'], ['imrprmm4u5q']], adv: ['Steam to air', ['adv'], ['imsgu6qi776']],
    turbine: ['Turbine', ['turbine'], ['turbineGenerator', 'imrr45syy4v']], cond: ['Condenser', ['cond'], ['condenser', 'coolingTower']], chg: ['Charging', ['chg'], ['imrqp87ueqb']], ltd: ['Letdown', ['ltd'], ['pvRegen']], boron: ['Boron', ['boron'], ['pvAcidTank']],
    eccs: ['Safety injection', ['eccs'], ['imrobnzlha1']], accum: ['Accumulators', ['accum'], ['imrppx5n1ay', 'imrppxt2aqd']], rhr: ['Cooldown system', ['rhr'], ['pvRhrValve', 'pvRhrPump', 'pvCooler']]
  };
  /* the round valves a click can work, and the key it presses */
  var KEYS = { porv: 'bdVlvPorv', imrppb3kuav: 'bdVlvBlock', imrpp99kx2y: 'bdVlvMsiv', imrpp2g2m8k: 'bdVlvAfw', imrppxt2aqd: 'bdVlvAccum' };
  /* WHERE A CLICK CLOSES THE PANEL: on the diagram and on the control column. WHAT LEAVES IT OPEN there: the panel itself, SCRAM with rods and load, every key and box, the chart, the dividers. Everything outside the two (clock, speeds, walkthrough, lists, Settings) leaves it open too. A tab closes it in show() */
  var CLOSES = '#viewArea, .pwr-board-stage', KEEPS = 'button, input, select, a, .cc-pin, .pp-pop, .pp-partin, .bd-split, .bd-maint-tag, .bd-pop, #graphWindow';
  var OF = {}, h = null, open = null, over = null, again = null, at0 = null, pop = null, from = false, epoch = null, sim = 0; Object.keys(PANELS).forEach(function (k) { PANELS[k][2].forEach(function (i) { OF[i] = k; }); });
  function kept(key, list, ask) { var m = new RegExp('[?&]' + ask + '=(\\w+)').exec(location.search || ''), v = m && m[1]; if (list.indexOf(v) < 0) try { v = localStorage.getItem(key); } catch (e) {} return list.indexOf(v) < 0 ? null : v; }
  /* the first time: off; on the test site, and in a test file that sets RD_PARTS_FIRST, the own tab */
  var form = kept(KF, FORMS, 'parts') || (FORMS.indexOf(window.RD_PARTS_FIRST) >= 0 ? window.RD_PARTS_FIRST : RD.Flags && RD.Flags.channel() === 'preview' ? 'tab' : 'off'), valve = kept(KV, VALVES, 'valve') || 'run';
  function on() { return !!h && form !== 'off'; }
  function of(item) { return OF[item] || null; }
  /* the drawn part under the pointer. Of two that lie over each other the smaller */
  function under(e) {
    if (!h || !h.stage.contains(e.target) || e.target.closest('button, input, .bd-maint-tag, .bd-pop')) return null; var L = h.lay(), R = h.stage.getBoundingClientRect(), z = R.width / 2400, x = (e.clientX - R.left) / z, y = (e.clientY - R.top) / z, best = null, size = Infinity, k = L.neck;
    Object.keys(L.parts).forEach(function (i) { var a = L.parts[i]; if (i === 'reactorVessel' || i === 'steamGenerator') return; if (x >= a[1] && x <= a[1] + a[3] && y >= a[2] && y <= a[2] + a[4] && a[3] * a[4] < size) { best = i; size = a[3] * a[4]; } });
    return best || (h.vessel(x, y) ? 'reactorVessel' : k && x > k[0] && x < k[2] && y > k[1] && y < k[3] ? 'condenser' : null);
  }
  function light() { var m = {}; if (!RD.PwrBoard || !RD.PwrBoard.glow) return; if (on()) [open, over].forEach(function (k) { if (k) PANELS[k][2].forEach(function (i) { m[i] = INK; }); }); RD.PwrBoard.glow.set('part', m); h.stage.classList.toggle('pp-onpart', on() && !!over); }
  function hover(k) { if (over === k) return; over = k; light(); }
  function head(k) { var e = document.createElement('div'), n = e.appendChild(document.createElement('b')), x = e.appendChild(document.createElement('button')); e.className = 'pp-parth'; n.textContent = PANELS[k][0]; n.id = 'ppPartName'; x.type = 'button'; x.className = 'pp-partx'; x.textContent = '\u00d7'; x.title = 'Close'; x.setAttribute('aria-label', 'Close ' + PANELS[k][0]); x.addEventListener('click', function (e) { e.stopPropagation(); close(); }); return e; }
  function tidy() { if (RD.PwrBoard.releaseHeld) RD.PwrBoard.releaseHeld(); [].forEach.call(h.col.querySelectorAll('.bd-pop'), function (p) { p.remove(); }); }
  function unask() { var D = RD.PwrBoardDriver; if (D && D.dropAsk) D.dropAsk(); }   // CONFIRM? ends with its panel, never by the click that closes it
  /* what this file put into the column goes; the boxes go back when the page is filled (board_cards.js fill(), which calls this first) */
  function drop() {
    if (!open) return; tidy(); unask(); open = null; var s = h.slot; [].forEach.call(h.col.querySelectorAll('.pp-parth, .pp-away'), function (e) { e.remove(); }); s.classList.remove('pp-partin'); h.col.classList.remove('pp-parton'); h.pops(s); if (pop) { Object.keys(C1.boxes()).forEach(function (n) { if (pop.contains(C1.boxes()[n])) h.store.appendChild(C1.boxes()[n]); }); pop.remove(); pop = null; h.col.classList.remove('pp-popon'); } light();
  }
  function close() { if (!open) return; var y = at0; drop(); h.refill(); h.slot.scrollTop = y || 0; }
  function show(k) {
    if (!on() || !PANELS[k] || open === k) return; if (open) close(); var B = C1.boxes(), s = h.slot, L = PANELS[k][1]; tidy(); at0 = s.scrollTop; open = k;
    if (form === 'tab') { Object.keys(B).forEach(function (n) { if (B[n].parentNode === s) h.store.appendChild(B[n]); }); s.classList.add('pp-partin'); h.col.classList.add('pp-parton'); s.appendChild(head(k)); C1.put(s, L); s.scrollTop = 0; s.setAttribute('aria-labelledby', 'ppPartName'); Object.keys(h.tabs).forEach(function (t) { h.tabs[t].setAttribute('aria-selected', 'false'); h.tabs[t].tabIndex = 0; }); }
    else {
      pop = document.createElement('div'); pop.className = 'cc-panel pp-pop'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-labelledby', 'ppPartName'); pop.appendChild(head(k)); var b = pop.appendChild(document.createElement('div')); b.className = 'cc-slot';
      L.forEach(function (n) { if (B[n].parentNode !== s) return; var a = document.createElement('div'); a.className = B[n].className + ' pp-away'; a.style.height = B[n].style.height; s.insertBefore(a, B[n]); }); C1.put(b, L); h.col.appendChild(pop); h.col.classList.add('pp-popon'); h.pops(b); place();
    }
    [].forEach.call(h.col.querySelectorAll('.pp-mark'), function (e) { e.classList.remove('pp-mark'); }); if (RD.PwrBoard.cutZones) RD.PwrBoard.cutZones(); h.after(); light();
  }
  /* THE POP-UP'S PLACE: beside, under or over its machines, clear of their light, inside the diagram. Of the places that fit, the one that covers the fewest other machines and readings */
  function place() {
    if (!pop) return; var z = parseFloat(h.panel.style.zoom) || 1; pop.style.zoom = z; pop.style.setProperty('--zs', z.toFixed(4)); pop.style.left = pop.style.top = '0px';
    var S = h.stage.getBoundingClientRect(), u = S.width / 2400, L = h.lay(), q = L.at.reactorVessel, A = Object.assign({ reactorVessel: ['reactor', q.x + 21, q.y, 145, q.h || 350] }, L.parts), V = document.getElementById('viewArea').getBoundingClientRect(), o = pop.getBoundingClientRect(), box = function (i) { var a = A[i]; return [S.left + a[1] * u, S.top + a[2] * u, S.left + (a[1] + a[3]) * u, S.top + (a[2] + a[4]) * u]; }, P = PANELS[open][2].filter(function (i) { return A[i]; }), M = P.map(box), G = 16, w = o.width, t = o.height, best = null, low = Infinity;
    var U = M.reduce(function (a, b) { return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]; }), R = [].filter.call(h.stage.querySelectorAll('.cc-tag, .pp-rx, .pp-li, .pp-read, ' + ['imrzl4b7g9m', 'ims2immk7ks', 'ims2immxl2s', 'ims2immsvn6', 'ims2immon9z', 'ims2imn1nny'].map(function (g) { return '[data-item="' + g + '"]'; }).join()), function (e) { return getComputedStyle(e).visibility !== 'hidden'; }), tags = R.length, hide = R.map(function (e) { var r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }).concat(Object.keys(A).filter(function (i) { return P.indexOf(i) < 0; }).map(box)), lap = function (x, y, b) { return Math.max(0, Math.min(x + w, b[2]) - Math.max(x, b[0])) * Math.max(0, Math.min(y + t, b[3]) - Math.max(y, b[1])); };
    var fit = function (v, a, b) { return Math.max(a + 4, Math.min(b - 4, v)); }, C = []; M.concat([U]).forEach(function (m) { [0, 0.25, 0.5, 0.75, 1].forEach(function (f) { [16, 50].forEach(function (G) { var y = m[1] - G + (m[3] - m[1] + 2 * G - t) * f, x = m[0] - G + (m[2] - m[0] + 2 * G - w) * f; C.push([m[2] + G, y], [m[0] - G - w, y], [x, m[3] + G], [x, m[1] - G - t]); }); }); });
    C.forEach(function (c) { var x = fit(c[0], V.left, V.right - w), y = fit(c[1], V.top, V.bottom - t), v = 0; M.forEach(function (m) { v += 50 * lap(x, y, m); }); hide.forEach(function (b, n) { v += (n < tags ? 4 : 1) * lap(x, y, b); });   // a reading that is hidden costs more than a machine
      v += Math.hypot(x + w / 2 - (U[0] + U[2]) / 2, y + t / 2 - (U[1] + U[3]) / 2); if (v < low) { low = v; best = [x, y]; } });
    pop.style.left = (best[0] - o.left) / z + 'px'; pop.style.top = (best[1] - o.top) / z + 'px';
  }
  /* a click on a round valve presses its key, so whatever the key asks (CONFIRM?, the tag) is asked here too; then the panel opens, or nobody would see the question */
  function work(i, k) {
    var t = h.tile(KEYS[i]), held = t && t.querySelector('.bd-tag-held'), b = held || t && t.querySelector('.bd-btn'); if (!b) return; if (open && open !== k) close(); b.click(); if (t.classList.contains('pp-twice')) show(k);
  }
  function click(e) {
    var was = from; from = false; if (!on()) return; var t = e.target; if (!t.closest) return;
    if (h.stage.contains(t) && !t.closest('button, input, .bd-maint-tag, .bd-pop')) {
      var i = was ? null : under(e), k = i && of(i); if (i || t.closest('.pp-rx, .pp-list, .cc-tag')) e.stopPropagation(); if (was) return;
      if (k) { if (KEYS[i] && valve === 'run') work(i, k); else show(k); return; }
    }
    if (open && !was && t.closest(CLOSES) && !t.closest(KEEPS)) close();
  }
  document.addEventListener('click', click, true);
  /* a press that began in the panel or on a key and ended on the plant is no click on the plant */
  document.addEventListener('pointerdown', function (e) { from = !!(on() && e.target.closest && e.target.closest('.pwr-board-stage, #viewArea') && e.target.closest(KEEPS)); }, true);
  document.addEventListener('keydown', function (e) { if (e.key !== 'Escape' || !open || e.defaultPrevented) return; if ([].some.call(document.querySelectorAll('.bd-pop, [id$="Overlay"]'), function (x) { return x.getClientRects().length; })) return; close(); }, true);
  window.addEventListener('resize', function () { setTimeout(place, 260); });
  function set(what, v) { if (what === 'form') { if (FORMS.indexOf(v) < 0 || v === form) return; var k = open; if (k) close(); over = null; form = v; if (h) { h.stage.classList.toggle('pp-parts', on()); light(); if (k && on()) show(k); } } else { if (VALVES.indexOf(v) < 0) return; valve = v; } try { localStorage.setItem(what === 'form' ? KF : KV, v); } catch (e) {} }
  RD.BoardParts = {
    PANELS: PANELS, KEYS: KEYS, of: of, on: on, under: under, show: show, close: close, drop: drop, set: set, form: function () { return form; }, valve: function () { return valve; }, open: function () { return open; },
    /* the page of the open tab is covered by a part's own: its tab must light for a control on it (board_cards.js guide()) */
    covers: function () { return !!open && form === 'tab'; },
    leave: function () { again = open; open = over = null; pop = null; h = null; },
    mounted: function (x) { h = x; var k = again; again = null; if (!h) return; h.stage.classList.toggle('pp-parts', on()); if (!h.wired) { h.stage.addEventListener('mousemove', function (e) { if (on()) hover(of(under(e))); }); h.stage.addEventListener('mouseleave', function () { hover(null); }); ['pointerdown', 'mousedown', 'touchstart'].forEach(function (v) { h.stage.addEventListener(v, function (e) { if (on() && under(e)) e.stopPropagation(); }, true); }); } if (k && on()) show(k); },
    /* another plant, or the same one at an earlier time: the panel was opened on what is gone */
    tick: function (s) { var m = (s || {}).metadata || {}, e = m.timeline_epoch, t = +m.sim_time || 0; if (open && (e !== epoch || t < sim)) { epoch = e; sim = t; close(); return; } epoch = e; sim = t; }
  };
})();
