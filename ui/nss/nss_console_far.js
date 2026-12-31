/* nss_console_far.js: the whole board from across the room. (OWNER, 2026-12-31: "you see the whole console and you click a panel section to 'walk up to it'.
 * Viewing the whole board you can see lights and alarms and maybe some of the more prominent gauges.") The board itself is the page's own drawing, seen from
 * afar; here only what lies over it: twelve places to walk up to, and under each panel its alarms by name and a few readings, large enough to read.
 * Nothing can be worked from here. On a phone the same six stand as a list. Readings come from the page's state S, like the gauges. */
(function () {
  'use strict';
  var NSS = globalThis.RD.nss, C = NSS.console, D = NSS.draw, box = document.getElementById('far'), esc = function (s) { return NSS.parts.util.esc(s); }, Q = {}, HEAD = 30, FOOT = 186, MAX = 3;
  C.ITEMS.forEach(function (i) { (i.g || []).forEach(function (g) { if (g.sc && !Q[g.id]) Q[g.id] = g; }); });
  /* gauge, Industry, Learning */
  var SHOW = {
    1: [['grp_A', 'GROUP A', 'Rods A'], ['grp_E', 'GROUP E', 'Rods E'], ['grp_D', 'GROUP D', 'Rods D'], ['grp_C', 'GROUP C', 'Rods C'], ['grp_B', 'GROUP B', 'Rods B']],
    2: [['letdown_flow', 'LETDOWN', 'Water let out'], ['charge_press', 'CHARGE PRESS.', 'Charge pump'], ['seal_dp', 'SEAL DIFF.', 'Seal pressure'], ['surge_level', 'BUFFER SURGE TK.', 'Seal tank'], ['cont_press_lo', 'CONTAINMENT', 'Containment']],
    3: [['power_nuclear', 'NEUTRON POWER', 'Reactor power'], ['t_avg_plant', 'AVG. TEMP.', 'Average temperature'], ['pzr_press_narrow', 'PRIMARY PRESS.', 'Reactor pressure'], ['pzr_level', 'PRESSURIZER', 'Pressurizer level'], ['blr_level_stbd', 'STBD BOILER', 'Starboard boiler'], ['blr_level_port', 'PORT BOILER', 'Port boiler']],
    4: [['main_stm_press', 'MAIN STEAM', 'Steam pressure'], ['shaft_rpm', 'SHAFT', 'Propeller'], ['cond_vac', 'VACUUM', 'Condenser vacuum'], ['deaer_level', 'DEAERATOR', 'Feed tank'], ['mfw_press', 'FEED PRESS.', 'Feed pressure']],
    5: [['bus_volts', '480 V BUS', 'Main bus'], ['kw_tg1', 'T.G. 1', 'Turbine set 1'], ['kw_tg2', 'T.G. 2', 'Turbine set 2'], ['kw_dg1', 'D.G. 1', 'Diesel 1'], ['kw_dg2', 'D.G. 2', 'Diesel 2']],
    6: []
  }, KEYS = SHOW[3].slice(1).concat([SHOW[4][0]]);
  /* a fine gauge at the end of its scale hands over to the coarse one of the same thing; with none, the line says so */
  var WIDE = { pzr_press_narrow: 'outlet_press', cont_press_lo: 'cont_press_hi' };
  function line(q, S) { var g = Q[q[0]], v = S.g[q[0]], w = WIDE[q[0]]; if (w && v != null && (v >= g.sc.max || D.atEnd(g.sc, v)) && S.g[w] != null) q = [w, q[1], q[2]]; else if (v != null && D.atEnd(g.sc, v)) return '<span' + (S.care && S.care[q[0]] ? ' class="cy"' : '') + '><i>' + esc(q[S.learn ? 2 : 1]) + '</i> <b>off scale, ' + (D.atEnd(g.sc, v) > 0 ? 'top' : 'bottom') + '</b></span>'; return '<span' + (S.care && S.care[q[0]] ? ' class="cy"' : '') + '><i>' + esc(q[S.learn ? 2 : 1]) + '</i> <b>' + esc(D.say(Q[q[0]], q[0] === 'power_nuclear' && S.g[q[0]] < 0.05 && S.g[q[0]] >= 0 ? 0 : S.g[q[0]], S.si, S).replace(/^no reading.*/, '--').replace(/^pinned at the (\w+).*/, 'off scale, $1').split(',')[0].replace(/ \(.*\)$/, '')) + '</b></span>'; }
  box.innerHTML = C.PANELS.map(function (p) { return '<section data-far="' + p.p + '"><button data-v="up"></button><button data-v="desk"></button><div class="foot"><p class="al"></p><p class="rd"></p></div></section>'; }).join('');
  var secs = [].slice.call(box.children), was = [];
  function fill(S) {
    secs.forEach(function (s, k) {
      var p = C.PANELS[k], W = C.WINDOWS.filter(function (w) { return w.p === p.p && S.win[w.n]; }), fresh = W.filter(function (w) { return S.win[w.n] === 'new'; }).length, nm = S.learn ? p.learn : p.name;
      W.sort(function (a, b) { return (S.win[b.n] === 'new') - (S.win[a.n] === 'new') || !!b.red - !!a.red; });
      var al = !W.length ? 'No alarm' : W.slice(0, MAX).map(function (w) { return '<button class="' + (w.red ? 'red ' : '') + (S.win[w.n] === 'new' ? 'new' : '') + '" data-n="' + w.n + '">' + esc((S.learn ? w.learn : w.ind).replace(/\|/g, ' ')) + '</button>'; }).join('') + (W.length > MAX ? '<span class="more">and ' + (W.length - MAX) + ' more</span>' : '');
      var h = [nm, al, SHOW[p.p].map(function (q) { return line(q, S); }).join(''), fresh, S.learn].join('#'); if (was[k] === h) return; was[k] = h;
      s.children[0].innerHTML = '<b>' + p.p + ' ' + esc(nm) + '</b>'; s.children[0].setAttribute('aria-label', 'Walk up to panel ' + p.p + ', ' + nm + ', upright. ' + (W.length ? W.length + (W.length > 1 ? ' alarms' : ' alarm') + (fresh ? ', ' + fresh + ' new' : '') : 'No alarm')); s.children[1].innerHTML = '<b>Desk</b>'; s.children[1].setAttribute('aria-label', 'Walk up to panel ' + p.p + ', ' + nm + ', desk');
      var on = document.activeElement, n = on && s.contains(on) && on.dataset.n; if (s._al !== al) { s._al = al; s.querySelector('.al').innerHTML = al; } if (n && !s.contains(document.activeElement)) (s.querySelector('.al [data-n="' + n + '"]') || s.children[0]).focus(); s.querySelector('.rd').innerHTML = SHOW[p.p].map(function (q) { return line(q, S); }).join(''); s.classList.toggle('alarm', fresh > 0);
    }); fit();
  }
  /* what does not fit under the board: first the readings that nothing is wrong with go, last first, then long alarm names are cut to one line. Nothing is ever half seen */
  function fit() { if (box.hidden || box.classList.contains('list')) return; secs.forEach(function (s) { var f = s.children[2], room = box.clientHeight - f.offsetTop - 4, L = [].slice.call(f.querySelectorAll('.rd span')); f.classList.remove('tight'); L.forEach(function (e) { e.hidden = false; }); var quiet = L.filter(function (e) { return !e.classList.contains('cy'); }); quiet.slice().reverse().forEach(function (e) { if (f.offsetHeight > room) e.hidden = true; }); if (f.offsetHeight <= room) return; f.classList.add('tight'); quiet.forEach(function (e) { e.hidden = false; if (f.offsetHeight > room) e.hidden = true; }); }); }
  /* the camera that takes in the whole board and leaves room for the names above and the readings below */
  function camera(W, H) { var w = C.PANELS[5].x + C.PANELS[5].w, h = D.H + D.MARGIN, k = Math.max(w * 1.01 / W, h / Math.max(80, H - HEAD - FOOT)); return { x: w / 2 - W * k / 2, y: -D.MARGIN - Math.max(HEAD, (H - FOOT - h / k) / 2) * k, k: k }; }
  function place(cam) {
    secs.forEach(function (s, k) { var p = C.PANELS[k], x0 = p.x + p.x0, x1 = p.x + p.x1; if (p.p === 3) x1 = p.x + 1535; if (p.p === 4) x0 = p.x + 1535;
      var y = function (u) { return (u - cam.y) / cam.k; }, set = function (e, t, h) { e.style.top = t + 'px'; e.style.height = h + 'px'; };
      s.style.left = (x0 - cam.x) / cam.k + 'px'; s.style.width = (x1 - x0) / cam.k + 'px'; set(s.children[0], y(-D.MARGIN) - 24, y(D.UP + 6) - y(-D.MARGIN) + 24); set(s.children[1], y(D.DY - 6), y(D.H) - y(D.DY - 6)); s.children[2].style.top = y(D.H) + 6 + 'px'; }); fit();
  }
  box.addEventListener('click', function (e) { var a = e.target.closest('[data-n]'), s = e.target.closest('section'), b = e.target.closest('button'); if (a && !box.classList.contains('list')) return NSS.page.trace(+a.dataset.n); if (s) { var v = b ? b.dataset.v : 'up'; NSS.page.go(+s.dataset.far, v); if (b && !e.detail) NSS.page.enter(+s.dataset.far, v); } });
  NSS.far = { fill: fill, place: place, camera: camera, keys: function (S) { return KEYS.map(function (q) { return line(q, S); }).join(''); }, show: function (on, list) { box.hidden = !on; box.classList.toggle('list', !!list); if (list) secs.forEach(function (s) { s.removeAttribute('style'); [].forEach.call(s.children, function (c) { c.removeAttribute('style'); }); }); }, focus: function (p, v) { var b = box.querySelector('[data-far="' + p + '"] [data-v=' + (v === 'desk' ? 'desk' : 'up') + ']'); if (b) b.focus(); } };
})();
