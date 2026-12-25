/*
 * verify_card_leaks_ui.js: the leaks (ui/diagram/board/pwr_failart.js) on the card board (?board=cards), whose parts and pipes stand elsewhere.
 * Every leak starts on the part it belongs to as THIS board draws it (read off the page, mirrored parts included), a leak inside the building stays
 * inside its wall, and no full-size leak covers a reading or a name button. Three window sizes, the relief valve and the two sizes of a cold leg break and a
 * tube leak too. INJECTED: today's board's own places -> the places go red. Today's board, without the flag, draws no leak.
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
    if (key !== 'cold-water' && key !== 'relief' && key !== 'tube') [null, 'primary', 'secondary', 'turbine', 'inventory'].forEach(function (k) {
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
  var q = await open('', 1600, 1000); r = await q.evaluate(function () { var s = RD.__dev.service(); s.stop(); s.handleCommand({ action: 'inject_failure', failure_id: 'large_loca', severity: 1 }); s.advanceCycles(20); RD.PwrBoard.render(s.assembleSnapshot()); return [RD.FailArt.on, document.querySelectorAll('[data-failart]').length]; });
  ck('today\'s board, no flag: no leak is drawn', r[0] === false && r[1] === 0, r); await browser.close();
  console.log('\n' + pass + '/' + (pass + fail) + ' passed'); process.exit(fail ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(1); });
