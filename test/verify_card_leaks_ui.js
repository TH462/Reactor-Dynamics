/*
 * verify_card_leaks_ui.js: the leaks (ui/diagram/board/pwr_failart.js) on the card board (?board=cards), whose parts and pipes stand elsewhere.
 * Every leak starts on the part it belongs to as THIS board draws it (read off the page, mirrored parts included), a leak inside the building stays
 * inside its wall, and no full-size leak covers a reading or a name button. Three window sizes, the relief valve and the two sizes of a cold leg break and a
 * tube leak too. INJECTED: today's board's own places -> the places go red. Today's board, without the flag, draws no leak.
 * WITH A TAB CHOSEN THE REST STEPS BACK (owner, 2026-12-25): machines and pipes of the other tabs dim, their text stays at 4.5:1 or better. It means only
 * "this tab does not control it": a machine in trouble dims too, but its yellow ring, a leak in it, a yellow or red figure and its tab do not. The pointer brings a system
 * up; a click on a dimmed machine opens its tab, the same tab again or a free place ends it.
 * THE PANEL: six tabs; SCRAM always there, at one place; every control in one tab, none cut off; a walkthrough lights the tab, then the control.
 * Run: node test/verify_card_leaks_ui.js
 */
'use strict';
var path = require('path'), BASE = 'file://' + path.join(__dirname, '..', 'ui', 'shell.html') + '?engine=pwr2&init=hot_full_power&dev=1', pass = 0, fail = 0;
function ck(n, ok, d) { ok ? pass++ : fail++; console.log((ok ? 'PASS' : 'FAIL') + '  ' + n + (d != null ? '   (' + JSON.stringify(d) + ')' : '')); }

function boot() {
  var s = RD.__dev.service(); s.stop(); s.attentionStops = false; var start = JSON.stringify(s.saveState());
  var T = window.T = { s: function () { return RD.__dev.service(); }, cmd: function (c) { return T.s().handleCommand(c); },
    paint: function () { var n = T.s().assembleSnapshot(); n.metadata.running = true; RD.PwrBoard.render(n); RD.BoardCards.tick(n); return n; },
    adv: function (sec) { var v = T.s(), t1 = v.simTime + sec; v.timeAcceleration = 10; while (v.simTime < t1 - 1e-9) v.advanceCycles(1); v.timeAcceleration = 1; return T.paint(); },
    fresh: function () { T.s().loadState(JSON.parse(start)); T.s().stop(); T.paint(); }, L: RD.BoardLayout.build(null, RD.BoardCards.state().small),
    px: function (e, x, y) { var st = document.querySelector('.pwr-board-stage').getBoundingClientRect(), z = st.width / 2400, p = new DOMPoint(x, y).matrixTransform(e.getScreenCTM()); return [(p.x - st.left) / z, (p.y - st.top) / z]; } };
  T.leak = function (id, key, sev, prep) {
    T.fresh(); if (id) T.cmd({ action: 'inject_failure', failure_id: id, severity: sev, params: key === 'cold-water' ? { temp_f: 40, flow_gpm: 26.3, boron_ppm: 0 } : undefined }); if (prep) prep(); else T.adv(2);
    var e = document.querySelector('[data-failart="' + key + '"]'); if (!e) return null; var g = e.querySelector('[data-fa="size"]'), L = T.L, st = document.querySelector('.pwr-board-stage').getBoundingClientRect(), z = st.width / 2400;
    var wall = document.querySelector('.cc-bldg'), inWall = function (p) { return wall.isPointInFill(new DOMPoint(p[0], p[1])); };
    // where the jet is dense enough to hide type: the first 85 of its 100 units
    var pts = [], u, v; for (u = 6; u <= 85; u += 6) for (v = -1; v <= 1; v++) pts.push(T.px(g, u, v * (4 + 0.2 * u)));
    var over = [], see = function (q) { var r = q.getBoundingClientRect(); return r.width ? [(r.left - st.left) / z, (r.top - st.top) / z, (r.right - st.left) / z, (r.bottom - st.top) / z] : null; };
    if (key !== 'cold-water' && key !== 'relief' && key !== 'tube') [null, 'reactor', 'primary', 'secondary', 'turbine', 'inventory', 'containment'].forEach(function (k) {
      RD.BoardCards.show(k); [].forEach.call(document.querySelectorAll('.cc-tag .cc-lab, .cc-tag .cc-n, .cc-tag .cc-u, .cc-part'), function (q) { var r = see(q); if (r && pts.some(function (p) { return p[0] > r[0] && p[0] < r[2] && p[1] > r[1] + 2 && p[1] < r[3] - 2; })) { var n = q.textContent; if (over.indexOf(n) < 0) over.push(n); } }); }); RD.BoardCards.show(null);
    return { hole: T.px(e, 0, 0).map(Math.round), tip: T.px(g, 85, 0).map(Math.round), size: +(e.getAttribute('data-size')), out: pts.concat([T.px(e, 0, 0)]).filter(function (p) { return !inWall(p); }).length, n: pts.length + 1, over: over };
  };
}
/* every leak, with its distance in board units from what it belongs to */
function all() {
  var o = {}, L = T.L, way = function (id) { return L.ways.filter(function (w) { return w[0] === id; })[0].slice(1); };
  var off = function (p, id) { var w = way(id), best = 1e9; for (var i = 1; i < w.length; i++) { var a = w[i - 1], b = w[i], u = b[0] - a[0], v = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * u + (p[1] - a[1]) * v) / (u * u + v * v || 1))); best = Math.min(best, Math.hypot(p[0] - a[0] - t * u, p[1] - a[1] - t * v)); } return Math.round(best); };
  var inn = function (p, id, m) { var a = L.parts[id]; return p[0] > a[1] - m && p[0] < a[1] + a[3] + m && p[1] > a[2] - m && p[1] < a[2] + a[4] + m; }, sg = L.at.steamGenerator, c;
  c = o['cold leg break'] = T.leak('large_loca', 'cold-leg', 1); if (c) c.on = off(c.hole, 'pms3yu3x86i') <= 10 && c.hole[0] > L.at.reactorVessel.p.cold[0] && c.hole[0] < L.parts.imrobpq4a70[1] && c.hole[1] > way('pms3yu3x86i')[0][1] && c.out === 0;
  c = o['cold leg break, small'] = T.leak('large_loca', 'cold-leg', 0.05); if (c) c.on = off(c.hole, 'pms3yu3x86i') <= 10 && c.out === 0 && c.size < 0.6 * o['cold leg break'].size;
  c = o['tube leak'] = T.leak('sgtr', 'tube', 1); if (c) c.on = Math.abs(c.hole[0] - sg.p['cold-out'][0]) < 26 && c.hole[0] > sg.x + sg.w / 2 && Math.abs(c.hole[1] - (sg.y + 252)) < 12 && c.out === 0;
  c = o['tube leak, small'] = T.leak('sgtr', 'tube', 0.05); if (c) c.on = c.size < o['tube leak'].size && Math.abs(c.hole[0] - o['tube leak'].hole[0]) < 2;
  c = o['pump seal leak'] = T.leak('rcp_seal_leak', 'seal', 1); if (c) c.on = Math.hypot(c.hole[0] - (L.at.imrobpq4a70.x + 40), c.hole[1] - (L.at.imrobpq4a70.y + 26)) < 3 && c.out === 0;
  c = o['steam break inside'] = T.leak('steam_line_break_upstream', 'steam-in', 1); if (c) c.on = off(c.hole, 'pmsgu7y5cn4') <= 9 && c.out === 0;
  c = o['steam break outside'] = T.leak('steam_line_break', 'steam-out', 1); if (c) c.on = off(c.hole, 'pmsgu7mar1c') <= 9 && c.hole[0] > L.parts.imrpp99kx2y[1] + L.parts.imrpp99kx2y[3] - 1 && c.out === c.n;
  c = o['air into the condenser'] = T.leak('condenser_air_leak', 'air', 1); if (c) c.on = inn(c.hole, 'condenser', 6) && c.hole[1] < L.parts.condenser[2] + 12 && c.out === c.n;
  c = o['cold water injection'] = T.leak('cold_water_injection', 'cold-water', 1); if (c) { var ch = way('pms3l178g39'); c.on = Math.abs(c.hole[0] - ch[ch.length - 1][0]) < 2 && Math.abs(c.hole[1] - way('pms3yu3x86i')[0][1]) < 2 && c.tip[0] < c.hole[0] && c.out === 0; }   // on towards the vessel
  c = o['stuck relief valve'] = T.leak('stuck_porv_open', 'relief', 1, function () { T.cmd({ action: 'open_porv_manual' }); T.adv(2); T.cmd({ action: 'close_porv' }); T.adv(3); }); if (c) c.on = inn(c.hole, 'imrsi2svtgn', 2) && Math.abs(c.hole[0] - L.at.imrsi2svtgn.p['in'][0]) < 2 && c.out === 0;
  c = o['burst disc'] = T.leak('stuck_porv_open', 'disc', 1, function () { T.cmd({ action: 'open_porv_manual' }); for (var i = 0; i < 60 && !T.s().assembleSnapshot().true_state.prt_disc_ruptured; i++) T.adv(15); T.adv(2); }); var tk = L.at.imrsi2svtgn; if (c) c.on = inn(c.hole, 'imrsi2svtgn', 5) && c.hole[0] < tk.x + tk.w / 2 && c.tip[0] < c.hole[0] + 1 && c.tip[1] < c.hole[1] && c.out === 0;   // its left end: the tank is mirrored
  return o;
}

(async function () {
  var browser = await require('playwright').chromium.launch({ headless: true, args: ['--mute-audio'] });
  async function open(qs, w, h) { var p = await browser.newPage({ viewport: { width: w, height: h } }); p.errs = []; p.on('pageerror', function (e) { p.errs.push(e.message); }); await p.goto(BASE + qs); await p.waitForSelector('#mainMenuBtn', { state: 'attached' }); if (await p.isVisible('#missionOverlay')) await p.click('#missionClose'); await p.waitForTimeout(900); return p; }
  var S = [[1600, 1000], [1366, 768], [2391, 1293]], r;
  for (var i = 0; i < 3; i++) {
    var p = await open('&board=cards', S[i][0], S[i][1]), z = S[i].join('x') + ' '; await p.evaluate(boot); r = await p.evaluate(all);
    ck(z + 'every leak is drawn', Object.keys(r).length === 11 && Object.keys(r).every(function (k) { return r[k]; }), Object.keys(r).filter(function (k) { return !r[k]; }));
    Object.keys(r).forEach(function (k) { if (!r[k]) return; ck(z + k + ': at its own part, on its own side of the wall', r[k].on, r[k].on ? r[k].hole : r[k]); });
    var ov = Object.keys(r).filter(function (k) { return r[k] && r[k].over.length; }); ck(z + 'no leak covers a reading or a name', !ov.length, ov.map(function (k) { return k + ': ' + r[k].over.join(', '); }));
    ck(z + 'no page error', !p.errs.length, p.errs[0]);
    if (!i) {
      r = await p.evaluate('(function () { var F = RD.FailArt.places, a = F["cold-leg"].at, b = F["steam-in"].at, c = RD.FailArt.stream.at; F["cold-leg"].at = [{ pipe: "pms3yu50gqp", frac: 0.25 }]; F["steam-in"].at = [{ pipe: "pmsgu7y5cn4", dist: 38 }]; RD.FailArt.stream.at = [{ branch: "pms3l178g39", loop: ["pms3yu50gqp", "pmColdSpray", "pms3yu3x86i", "pms3x37ze9p"] }]; var o = (' + all + ')(); F["cold-leg"].at = a; F["steam-in"].at = b; RD.FailArt.stream.at = c; return o; })()');
      ck('INJECTED today\'s board\'s own places -> cold leg, inside steam break and cold water go red', !r['cold leg break'].on && !(r['steam break inside'].on && !r['steam break inside'].over.length) && !r['cold water injection'].on, [r['cold leg break'].hole, r['steam break inside'], r['cold water injection'].tip]);
    }
    await p.close();
  }
  /* ---- dimming ---- */
  var D = await open('&board=cards', 1600, 1000); await D.emulateMedia({ reducedMotion: 'reduce' }); await D.evaluate(boot);
  function dims() {
    var full = function (e) { var v = 1; for (; e && e.nodeType === 1; e = e.parentElement) v *= +getComputedStyle(e).opacity; return +v.toFixed(3); };
    var o = {}, op = function (s) { var e = document.querySelector(s); return e ? +getComputedStyle(e).opacity : null; }, T1 = function (i) { return op('.bd-tile[data-item="' + i + '"]'); }, P = function (i) { return op('[data-pipe="' + i + '"]'); };
    T.fresh(); RD.BoardCards.show(null); o.closed = document.querySelectorAll('.cc-dim, .cc-dim1').length; RD.BoardCards.show('primary');
    o.own = [T1('pressurizer'), T1('pressurizer'), T1('imrobpq4a70'), T1('steamGenerator'), P('pms2ktktnan'), op('[data-tag="imrr4fnxhlc"]'), op('.cc-tab[data-tab="primary"]')]; o.rest = [T1('reactorVessel'), T1('turbineGenerator'), T1('condenser'), T1('imrppx5n1ay'), P('pmsgu7mar1c'), P('pms3l178g39')];
    o.never = [T1('imrzl4b7g9m'), op('.cc-panel'), T1('imrqr8ecji6')].concat([].map.call(document.querySelectorAll('.cc-tab'), function (e) { return full(e); }));
    var lum = function (c) { return c.map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }).reduce(function (a, v, i) { return a + v * [0.2126, 0.7152, 0.0722][i]; }, 0); }, rgb = function (e) { return getComputedStyle(e).color.match(/[\d.]+/g).slice(0, 3).map(Number); };
    o.contrast = 99; [].forEach.call(document.querySelectorAll('.cc-tag.cc-dim .cc-lab, .cc-tag.cc-dim .cc-n, .cc-tag.cc-dim .cc-u'), function (e) { if (!e.getClientRects().length || !e.textContent) return; var a = +getComputedStyle(e.closest('.cc-tag')).opacity * (e.classList.contains('cc-u') ? +getComputedStyle(e).opacity : 1), bg = [27, 37, 47], f = rgb(e).map(function (v, i) { return v * a + bg[i] * (1 - a); }), r = (lum(f) + 0.05) / (lum(bg) + 0.05); if (r < o.contrast) { o.contrast = +r.toFixed(2); o.least = e.textContent; } });
    RD.BoardCards.show('turbine'); T.cmd({ action: 'inject_failure', failure_id: 'rcp_seal_leak', severity: 1 }); T.adv(2); o.leak = [T1('imrobpq4a70'), T1('steamGenerator')]; o.marks = {}; var mk = function (n, q) { var e = document.querySelector(q); o.marks[n] = e && e.getBoundingClientRect().width > 3 ? full(e) : null; };
    mk('seal', '[data-failart="seal"] [data-fa="size"]'); T.fresh(); T.cmd({ action: 'inject_failure', failure_id: 'sgtr', severity: 1 }); T.adv(2); mk('tube', '[data-failart="tube"] [data-fa="size"]'); T.fresh(); T.cmd({ action: 'inject_failure', failure_id: 'condenser_air_leak', severity: 1 }); RD.BoardCards.show('primary'); T.adv(2); mk('air', '[data-failart="air"] [data-fa="size"]'); RD.BoardCards.show('turbine');
    T.fresh(); T.cmd({ action: 'inject_failure', failure_id: 'stuck_porv_open', severity: 1 }); T.cmd({ action: 'open_porv_manual' }); T.adv(3); mk('tank rim', '.rt-rim'); mk('relief', '[data-failart="relief"] [data-fa="size"]'); T.fresh(); var RQ = '[data-of="imrobpq4a70"] .rcp-body, .bd-tile[data-item="imrobpq4a70"] .rcp-body', ring = document.querySelector(RQ); ring.style.display = ''; T.paint(); mk('pump ring', RQ); var a = ring.getBoundingClientRect(), b = document.querySelector('.bd-tile[data-item="imrobpq4a70"]').getBoundingClientRect(); o.ringAt = a.left > b.left - 3 && a.right < b.right + 3 && a.top > b.top - 3 && a.bottom < b.bottom + 3; ring.style.display = 'none';
    T.fresh(); T.cmd({ action: 'inject_failure', failure_id: 'large_loca', severity: 1 }); T.adv(40); o.alarm = [T1('pressurizer'), full(document.querySelector('.cc-tab[data-tab="primary"]')), T1('coolingTower')]; o.tab = document.querySelector('.cc-tab[data-tab="primary"]').className; o.trip = document.querySelector('.cc-trip').textContent; o.count = document.querySelectorAll('.cc-tab.cc-is-y, .cc-tab.cc-is-r').length; o.odd = []; RD.BoardCards.show('secondary'); T.cmd({ action: 'inject_failure', failure_id: 'stuck_porv_open', severity: 1 }); T.cmd({ action: 'open_porv_manual' }); T.adv(30); [].forEach.call(document.querySelectorAll('.cc-tag:not([hidden])'), function (e) { var m = /(\d+), (\d+), (\d+)/.exec(getComputedStyle(e.querySelector('.cc-copy')).color); if (+m[1] > 200 && +m[3] < 170) o.odd.push(+getComputedStyle(e).opacity); }); T.fresh(); RD.BoardCards.show('primary'); return o;
  }
  var okMark = function (o) { return o.ringAt && Object.keys(o.marks).length === 6 && Object.keys(o.marks).every(function (k) { return o.marks[k] === 1; }); };
  var okDim = function (o) { return o.closed === 0 && o.own.concat(o.never).every(function (v) { return v === 1; }) && o.rest.every(function (v) { return v < 0.5; }) && o.leak[0] < 0.5 && o.alarm[0] < 0.5 && o.alarm[1] === 1 && o.alarm[2] === 1 && okMark(o) && /cc-is-[yr]/.test(o.tab) && /^Reactor tripped./.test(o.trip) && o.count > 0 && o.odd.length > 0 && o.odd.every(function (v) { return v === 1; }); };
  r = await D.evaluate(dims); ck('DIM: with Primary open the rest steps back, a machine in trouble too; never a yellow or red figure or name, the top row or the controls', okDim(r), r); ck('DIM: dimmed text is 4.5:1 or better', r.contrast >= 4.5, [r.contrast, r.least]);
  var c = await D.evaluate(function () { var r = document.querySelector('.bd-tile[data-item="condenser"]').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }); await D.mouse.move(c[0], c[1]); await D.waitForTimeout(150);
  var up = await D.evaluate(function () { return [+getComputedStyle(document.querySelector('.bd-tile[data-item="condenser"]')).opacity, +getComputedStyle(document.querySelector('.bd-tile[data-item="imrobph7xrq"]')).opacity]; }); await D.mouse.click(c[0], c[1]);
  ck('DIM: the pointer brings a system up, a click opens it', up[0] === 1 && up[1] < 0.5 && await D.evaluate(function () { return RD.BoardCards.state().open; }) === 'turbine', up);
  await D.evaluate(function () { RD.BoardCards.show(null); }); await D.mouse.move(5, 5); await D.evaluate(function () { T.fresh(); });
  /* ---- the panel, at three sizes: tabs, SCRAM, every control in one tab and whole ---- */
  for (i = 0; i < 3; i++) for (var pinned = 0; pinned < 2; pinned++) {
    var N = await open('&board=cards' + (pinned ? '' : '&pin=0'), S[i][0], S[i][1]); await N.evaluate(boot); r = await N.evaluate(function () {
      T.cmd({ action: 'inject_failure', failure_id: 'rcp_seal_leak', severity: 1 }); T.adv(20);
      var o = { tabs: [].map.call(document.querySelectorAll('.cc-tab'), function (e) { return e.textContent; }), scram: [], cut: [], seen: {} }, P = document.querySelector('.cc-panel').getBoundingClientRect(), kind = {}; RD_PWR_BOARD_DOC.items.forEach(function (q) { kind[q.id] = q.kind; });
      ['', 'reactor', 'primary', 'inventory', 'containment', 'secondary', 'turbine'].forEach(function (k) {
        RD.BoardCards.show(k || null); var end = P.bottom;
        var s = document.querySelector('[data-item="imrqr8ecji6"] .bd-scram').getBoundingClientRect(); o.scram.push([s.left, s.top, s.width].map(Math.round).join()); if (k === '') return;
        document.querySelectorAll('.cc-tab').forEach(function (e) { if (e.scrollWidth > e.clientWidth) o.cut.push('tab ' + e.textContent); });
        document.querySelectorAll('.cc-slot .cc-tile, .cc-slot .cc-lab, .cc-slot .cc-title, .cc-slot .cc-copy, .cc-pin .cc-tile').forEach(function (e) { var q = e.getBoundingClientRect(); if (!q.width) return; if (q.left < P.left || q.right > P.right + 0.5 || (!e.closest('.cc-pin') && q.bottom > end + 0.5)) o.cut.push(k + ': ' + e.textContent.slice(0, 20) + ' ' + Math.round(q.bottom - end)); var id = e.getAttribute('data-item'); if (id && !e.closest('.cc-pin')) o.seen[id] = (o.seen[id] || 0) + 1; }); });
      o.left = RD.BoardCards.state().left; o.twice = Object.keys(o.seen).filter(function (q) { return o.seen[q] > 1; }); o.n = Object.keys(o.seen).filter(function (q) { return /button|number/.test(kind[q]); }).length; return o; });
    var zz = S[i].join('x') + (pinned ? ' pin ' : ' '); ck(zz + 'PANEL: six tabs, SCRAM at one place whatever is open, every control in one tab', r.tabs.length === 6 && r.scram.every(function (q) { return q === r.scram[0] && !/,0$/.test(q); }) && !r.left.length && !r.twice.length && r.n > 40, [r.scram[0], r.n, r.left, r.twice]); ck(zz + 'PANEL: nothing is cut off', !r.cut.length, r.cut.slice(0, 6));
    if (!i && !pinned) {
      var on = function () { return N.evaluate(function () { var s = RD.BoardCards.state(); return s.open + '/' + s.page + '/' + document.querySelectorAll('.cc-dim, .cc-dim1').length; }); };
      await N.evaluate(function () { T.fresh(); RD.BoardCards.show(null); }); var A = [await on()]; await N.click('[data-tab="secondary"].cc-tab'); await N.mouse.move(5, 5); A.push(await on()); await N.click('[data-tab="secondary"].cc-tab'); await N.mouse.move(5, 5); A.push(await on());
      await N.click('[data-tab="turbine"].cc-tab'); var f = await N.evaluate(function () { var r = document.querySelector('.pwr-board-stage').getBoundingClientRect(), k = r.width / 2400; return [r.left + 890 * k, r.top + 520 * k]; }); await N.mouse.click(f[0], f[1]); await N.mouse.move(5, 5); A.push(await on());
      ck('TABS: at rest Reactor and nothing dimmed; a tab opens and dims; the same tab, or a free place, ends it', A[0] === 'null/reactor/0' && /^secondary\/secondary\/[1-9]/.test(A[1]) && A[2] === A[0] && A[3] === A[0], A);
      r = await N.evaluate(async function () { var w = function () { return new Promise(function (d) { setTimeout(d, 120); }); }, t = document.querySelector('[data-item="imrsg8b7b9o"]'), q = function () { return [].map.call(document.querySelectorAll('.cc-tab.cc-want'), function (e) { return e.textContent; }).join(); }, o = []; t.classList.add('ckl-step-glow'); await w(); o.push(q(), !!t.getClientRects().length); document.querySelector('.cc-tab.cc-want').click(); await w(); o.push(q(), !!t.getClientRects().length); t.classList.remove('ckl-step-glow'); return o; });
      ck('RING: on the tab while the control is shut, then on the control alone', JSON.stringify(r) === '["Primary",false,"",true]', r);
    }
    await N.close();
  }
  /* ---- no control on the diagram: a press on any part sends the plant nothing, and opens its tab with its controls marked ---- */
  var K = await open('&board=cards', 1600, 1000), presses = async function () {
    var pts = await K.evaluate(function () { var s = RD.__dev.service(), L = RD.BoardLayout.build(null, false), R = document.querySelector('.pwr-board-stage').getBoundingClientRect(), z = R.width / 2400; if (!window.SENT) { var o = s.handleCommand; s.handleCommand = function (c) { SENT.push(c.action); return o.apply(this, arguments); }; } window.SENT = [];
      return Object.keys(L.parts).map(function (q) { var a = L.parts[q]; return [q, R.left + (a[1] + a[3] / 2) * z, R.top + (a[2] + a[4] / 2) * z]; }); }), shut = [];
    for (var n = 0; n < pts.length; n++) { await K.evaluate(function () { RD.BoardCards.show(null); }); await K.mouse.click(pts[n][1], pts[n][2]); if (!await K.evaluate(function () { var m = document.querySelector('.cc-panel .cc-mark.cc-flash'); return RD.BoardCards.state().open && m && m.getClientRects().length; })) shut.push(pts[n][0]); }
    return { n: pts.length, sent: await K.evaluate(function () { return SENT; }), shut: shut }; };
  r = await presses(); ck('DIAGRAM: a press on a part sends no plant command, it opens the tab and marks the controls', r.n === 24 && !r.sent.length && !r.shut.length, r);
  await K.evaluate(function () { var s = document.querySelector('.pwr-board-stage'); ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click'].forEach(function (v) { window.addEventListener(v, function (e) { if (e.target.closest && e.target.closest('.bd-tile')) { e.stopPropagation = function () {}; } }, true); }); });
  r = await presses(); ck('INJECTED the press goes on to the valve -> a command is sent, goes red', r.sent.length > 0, r.sent); await K.close();
  /* ---- a control in hand lights what it moves (owner, 2026-12-25), every control of the six tabs by this table; and a machine under the pointer lights its controls ---- */
  var TABLE = { imrqr8ecji6: 'rods shut', imrpk6qzjq8: 'rods', imrpk79mwng: 'rods', imrpk8169ds: 'rods', imrpk8grvcz: 'rods', imrpk8kjsjs: 'rods', imrpnyaxsb3: 'shut', imrpnyf37ju: 'shut', bdRodMg: 'rods shut', imrsk4xz2dm: 'rods shut', bdOneOverM: 'core', imrqp6avzkw: 'imrmsjta95r imrqp87ueqb pms3l178g39', imrpq29jo7t: 'imrmsjta95r imrqp87ueqb pms3l178g39',
    imrsjy1m9g: 'imrobpq4a70', imrsjy59pnu: 'imrobpq4a70', imrsg8b7b9o: 'heat nozzle', imro969lnex: 'heat', imro96ei9hd: 'heat', imro96h8lip: 'heat', imro96mj15p: 'heat', imro8zestdm: 'nozzle pms3ytzwwqw', imro900yzeq: 'nozzle pms3ytzwwqw', imro901sddd: 'nozzle pms3ytzwwqw', imro929i738: 'nozzle pms3ytzwwqw', bdVlvPorv: 'porv', bdVlvBlock: 'imrppb3kuav',
    imrmtg3r8ez: 'imrqp87ueqb', imrprbi6ui1: 'imrqp87ueqb', imrqn630s3b: 'imrqp87ueqb', imrpq48hn3t: 'imrqp87ueqb', imrmtimyxef: 'pms3l18h7og', imrmtin8wm3: 'pms3l18h7og', imrle1mc0lk: 'imrobnzlha1', imrldymb837: 'imrobnzlha1', imrldz0wqds: 'imrobnzlha1', bdVlvAccum: 'imrppxt2aqd', ims3wg27iif: 'imrobnzlha1 pms2ktktnan', ims3xfeye1q: 'imrobnzlha1 pms2ktktnan', ims3xu86zm5: 'imrobnzlha1 pms2ktktnan',
    imrsgjmrjfg: 'imrobph7xrq', imrsgjuh7l0: 'imrobph7xrq', imrsgjwq1q0: 'imrobph7xrq', bdMfwRestore: 'imrobph7xrq', imro8xhy2me: 'imrobph7xrq', imrmssr9ihq: 'ims2k81zwi8', imrmssoa137: 'ims2k81zwi8', bdVlvAfw: 'imrpp2g2m8k', bdVlvMsiv: 'imrpp99kx2y', imrppqg6mcc: 'imrprmm4u5q', imrppquqg16: 'imrprmm4u5q', imrppqxggbj: 'imrprmm4u5q', ims31tq7mgc: 'imrprmm4u5q', bdAdvAuto: 'imsgu6qi776', bdAdvMan: 'imsgu6qi776', bdAdvClose: 'imsgu6qi776', bdAdvSp: 'imsgu6qi776',
    imro8rmka2y: 'imrr45syy4v turbineGenerator', bdLoadRate: 'imrr45syy4v turbineGenerator', imro8ktzs3u: 'imrr45syy4v turbineGenerator', imro8lddxi: 'imrr45syy4v turbineGenerator', imro8len0oi: 'imrr45syy4v turbineGenerator', ims3v42jghn: 'coolingTower' };
  var H = await open('&board=cards', 1600, 1000); await H.emulateMedia({ reducedMotion: 'reduce' });   // no fade to wait for
  var litNow = function () { return H.evaluate(function () { return { hit: [].map.call(document.querySelectorAll('.cc-hit'), function (e) { return e.getAttribute('data-item'); }).concat([].map.call(document.querySelectorAll('.cc-glow [data-hit], .cc-bits [data-hit]'), function (e) { return e.getAttribute('data-hit'); })), dim: document.querySelectorAll('.cc-hit, .cc-full').length && [].some.call(document.querySelectorAll('.cc-hit, .cc-full'), function (e) { return getComputedStyle(e).opacity !== '1'; }) }; }); };
  var place = function () { return H.evaluate(function () { return [].map.call(document.querySelectorAll('.pwr-board-stage .bd-tile, .cc-tag'), function (e) { var r = e.getBoundingClientRect(); return [r.left, r.top, r.width].map(Math.round).join(); }).join('|'); }); };
  var walk = async function (table, how) { var bad = [], n = 0; for (var k of ['reactor', 'primary', 'inventory', 'containment', 'secondary', 'turbine']) {
    await H.evaluate(function (k) { RD.BoardCards.show(k); }, k); var ids = await H.evaluate(function () { return [].filter.call(document.querySelectorAll('.cc-panel .cc-tile[data-item]'), function (e) { return e.querySelector('button, input') && e.getClientRects().length; }).map(function (e) { return e.getAttribute('data-item'); }); });
    for (var id of ids) { n++; if (how === 'key') await H.evaluate(function (id) { document.activeElement.blur(); var b = document.querySelector('.cc-panel [data-item="' + id + '"]').querySelector('button:not(:disabled), input:not(:disabled)'); if (b) b.focus(); if (!b || document.activeElement !== b) window.__off = id; }, id); else { await H.mouse.move(5, 5); var q = await H.locator('.cc-panel [data-item="' + id + '"]').boundingBox(); await H.mouse.move(q.x + q.width / 2, q.y + q.height / 2); }
      if (how === 'key' && await H.evaluate(function (id) { return window.__off === id; }, id)) continue; var o = await litNow(), w = (table[id] || '?').split(' '); if (o.dim || !w.every(function (t) { return o.hit.indexOf(t) >= 0; }) || o.hit.some(function (t) { return w.indexOf(t) < 0 && !/^pms/.test(t); })) bad.push([id, o.hit.join(' ')]); } } return { n: n, bad: bad }; };
  r = await walk(TABLE); ck('HOVER: every control of the six tabs lights the machine it moves, and nothing else', r.n > 50 && !r.bad.length, r); await H.mouse.move(5, 5); r = await walk(TABLE, 'key'); ck('HOVER: the same from the keyboard', !r.bad.length, r.bad);
  await H.mouse.move(5, 5); await H.evaluate(function () { document.activeElement.blur(); RD.BoardCards.show('primary'); }); var was = await place(); q = await H.locator('.cc-panel [data-item="bdVlvPorv"]').boundingBox(); await H.mouse.move(q.x + 9, q.y + 9); r = await place(); ck('HOVER: nothing moves', was === r);
  var over = async function (id) { var at = await H.evaluate(function (id) { var L = RD.BoardLayout.build(null, false), a = L.parts[id], R = document.querySelector('.pwr-board-stage').getBoundingClientRect(), z = R.width / 2400; return [R.left + (a[1] + a[3] / 2) * z, R.top + (a[2] + a[4] / 2) * z]; }, id); await H.mouse.move(5, 5); await H.mouse.move(at[0], at[1]); return H.evaluate(function () { return [].map.call(document.querySelectorAll('.cc-hint'), function (e) { return e.getAttribute('data-item') || e.getAttribute('data-sec'); }).join() + '/' + [].map.call(document.querySelectorAll('.cc-tab.cc-near'), function (e) { return e.textContent; }).join(); }); };
  r = [await over('porv'), await over('imrppb3kuav'), await over('imrpp99kx2y')]; ck('HOVER: a machine lights its own control, or its tab when that is shut', JSON.stringify(r) === '["bdVlvPorv/Primary","bdVlvBlock/Primary","/Secondary"]', r);
  var short = Object.assign({}, TABLE); delete short.bdVlvPorv; r = await walk(short); ck('INJECTED a control without an entry -> HOVER goes red', r.bad.length === 1 && r.bad[0][0] === 'bdVlvPorv', r.bad);
  /* ---- section outlines: on, five straight lines, off by the setting and kept ---- */
  r = await H.evaluate(function () { var g = document.querySelector('.cc-lines'), d = [].map.call(g.children, function (e) { return e.getAttribute('d'); }).join(''), o = [/^[MVH\d .]+$/.test(d), g.style.display]; document.querySelector('#ccLinesRow [data-lines="0"]').click(); o.push(g.style.display, localStorage.getItem('rd_board_outlines')); return o; }); await H.reload(); await H.waitForTimeout(1500);
  r.push(await H.evaluate(function () { var g = document.querySelector('.cc-lines'), v = g.style.display; localStorage.removeItem('rd_board_outlines'); return v; })); ck('OUTLINES: straight, on by default; the setting takes them away and is remembered', JSON.stringify(r) === '[true,"","none","0","none"]', r); await H.close();
  /* ---- what needs attention: in the Instructor tab, under its words, nothing twice, nothing in the panel ---- */
  for (i = 0; i < 2; i++) {
    var J = await open('&board=cards', S[i][0], S[i][1]); await J.evaluate(boot); r = await J.evaluate(function () {
      var cur = document.getElementById('instrCurrent'), n = document.getElementById('ccNeed'), y = function () { return Math.round(cur.getBoundingClientRect().top); }, o = { rest: n.hidden, y0: y() };
      T.cmd({ action: 'inject_failure', failure_id: 'large_loca', severity: 1 }); T.adv(60); o.y1 = y(); o.on = !n.hidden; o.under = n.getBoundingClientRect().top >= document.getElementById('instrLog').getBoundingClientRect().bottom - 1; var said = cur.textContent.toLowerCase(), T1 = [].map.call(n.querySelectorAll('.cc-todo b'), function (e) { return e.textContent; });
      o.list = T1; o.twice = T1.filter(function (t, i) { return T1.indexOf(t) !== i || said.indexOf(t.toLowerCase()) >= 0; }); o.panel = /Needs attention/.test(document.querySelector('.cc-panel').textContent); var b = n.querySelector('.cc-todo'), k = b.querySelector('span').textContent; b.click(); o.opens = document.querySelector('.cc-tab.cc-open').textContent === k; return o; });
    ck(S[i].join('x') + ' ATTENTION: in the Instructor tab under its words, which keep their place; nothing twice; an entry opens its tab', r.rest && r.on && r.under && r.y0 === r.y1 && !r.twice.length && !r.panel && r.opens, r); await J.close();
  }
  /* each new part goes red without its change */
  r = await D.evaluate('(function () { var L = document.querySelector(".cc-marks"), S = document.querySelector(".pwr-board-stage"), q = S.querySelectorAll; S.querySelectorAll = function (x) { return /rcp-body/.test(x) ? [] : q.call(S, x); }; [].forEach.call(L.children, function (g) { while (g.firstChild) g.__home.appendChild(g.firstChild); }); var o = (' + dims + ')(); delete S.querySelectorAll; return o; })()'); ck('INJECTED the marks stay in their machine -> they dim with it, goes red', !okMark(r), r.marks);
  await D.addStyleTag({ content: '.cc .cc-dim { opacity: 1 !important; }' }); r = await D.evaluate(dims); ck('INJECTED nothing dims -> DIM goes red', !okDim(r)); await D.close();
  var q = await open('', 1600, 1000); r = await q.evaluate(function () { var s = RD.__dev.service(); s.stop(); s.handleCommand({ action: 'inject_failure', failure_id: 'large_loca', severity: 1 }); s.advanceCycles(20); RD.PwrBoard.render(s.assembleSnapshot()); return [RD.FailArt.on, document.querySelectorAll('[data-failart]').length]; });
  ck('today\'s board, no flag: no leak is drawn', r[0] === false && r[1] === 0, r); await browser.close();
  console.log('\n' + pass + '/' + (pass + fail) + ' passed'); process.exit(fail ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(1); });
