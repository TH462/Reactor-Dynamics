/*
 * verify_failart_ui.js — leaks drawn at the hole (ui/diagram/board/pwr_failart.js), on the default board since 1.12; the classic board has none.
 * Owner, 2026-12-25: "They should be in their proper location and scale with severity."
 *
 * In the real page, on the full stack: PLACE (against the pipe, port or machine it belongs to), SIZE follows the flow the
 * ENGINE passes now (read off the engine, not off the field the drawing reads), it STOPS with the flow, a clear and a load,
 * freezes with the board, `RD.FailArt.hide`, and OFF without the flag. The upright phone has its own places (393x760). The
 * relief valve is drawn as it is while its word reads CLOSED, in free play and in Three Mile Island (owner, 2026-12-25), and so is
 * everything else drawn: levels, boiling, colors, valve and rotor positions, dashes; every figure stays its instrument's. INJECTIONS break the drawing and each must turn the named check red.
 * Run: node test/verify_failart_ui.js
 */
'use strict';
var path = require('path');
var BASE = 'file://' + path.join(__dirname, '..', 'ui', 'shell.html') + '?engine=pwr2&board=new&init=hot_full_power&dev=1';
var pass = 0, fail = 0;
function ck(n, ok, d) { ok ? pass++ : fail++; console.log((ok ? '\x1b[32mPASS' : '\x1b[31mFAIL') + '\x1b[0m  ' + n + (d != null ? '   (' + (typeof d === 'string' ? d : JSON.stringify(d)) + ')' : '')); }

function boot() {
  var s = RD.__dev.service(); s.stop(); s.attentionStops = false;
  var start = JSON.stringify(s.saveState());
  window.T = {
    s: function () { return RD.__dev.service(); },
    eng: function () { var v = T.s(); return (v.engine || v.layer.engine).eng; },
    cmd: function (c) { return T.s().handleCommand(c); },
    inj: function (id, sev, params) { return T.cmd({ action: 'inject_failure', failure_id: id, severity: sev, params: params }); },
    clr: function (id) { return T.cmd({ action: 'clear_failure', failure_id: id }); },
    paint: function () { var n = T.s().assembleSnapshot(); n.metadata.running = true; RD.PwrBoard.render(n); return n; },
    adv: function (sec) { var v = T.s(), t1 = v.simTime + sec; v.timeAcceleration = 10; while (v.simTime < t1 - 1e-9) v.advanceCycles(1); v.timeAcceleration = 1; return T.paint(); },
    fresh: function () { T.s().loadState(JSON.parse(start)); T.s().stop(); T.paint(); },
    el: function (k) { return document.querySelector('[data-failart="' + k + '"]'); },
    size: function (k) { var e = T.el(k); return e ? +e.getAttribute('data-size') : 0; },
    // the hole on the page, in board px: the effect's own origin
    hole: function (k) { var e = T.el(k); if (!e) return null; return T.px(e, 0, 0); },
    px: function (e, x, y) { var m = e.getScreenCTM(), st = document.querySelector('.pwr-board-stage'), b = st.getBoundingClientRect(), z = b.width / st.offsetWidth, p = new DOMPoint(x, y).matrixTransform(m); return { x: (p.x - b.x) / z, y: (p.y - b.y) / z }; },
    tile: function (id) { var e = document.querySelector('[data-item="' + id + '"]'); return { l: e.offsetLeft, t: e.offsetTop, r: e.offsetLeft + e.offsetWidth, b: e.offsetTop + e.offsetHeight }; },
    count: function () { return document.querySelectorAll('[data-failart]').length; },
    shell: function () { var e = document.querySelector('[data-item="condenser"] svg'), a = T.px(e, 243, 185), b = T.px(e, 481, 198); return { l: a.x, t: a.y, r: b.x, b: b.y }; }
  };
  T.paint();
}

(async function () {
  var browser = await require('playwright').chromium.launch({ headless: true, args: ['--mute-audio'] });
  async function open(qs, opt, base, change) {
    var c = await browser.newContext(Object.assign({ viewport: { width: 1600, height: 1000 } }, opt || {})), p = await c.newPage(), errs = [];
    p.on('pageerror', function (e) { errs.push(e.message); }); if (change) await p.route('**/' + change[0] + '*', function (q) { var u = require('fs').readFileSync(require('path').join(__dirname, '..', 'ui', change[0]), 'utf8'), n = u.replace(change[1], change[2]); change.hit = n !== u; q.fulfill({ body: n, contentType: 'text/javascript' }); });
    await p.goto(require('./card_tabs').at((base || BASE) + qs)); await p.waitForSelector('#mainMenuBtn', { state: 'attached' });
    if (base) return { p: p, errs: errs, close: function () { return c.close(); } };
    if (await p.isVisible('#missionOverlay')) await p.click('#missionClose');
    await p.mouse.move(5, 5);   // the Close key can lie on a board tab, and a pointer resting on a tab brings its system forward
    await p.waitForTimeout(1000); await p.evaluate(boot);
    return { p: p, errs: errs, close: function () { return c.close(); } };
  }

  /* ---- the checks an injection has to be able to break ---- */
  function scale() {
    T.fresh(); var out = [];
    [0.05, 0.4, 1].forEach(function (v) { T.fresh(); T.inj('large_loca', v); T.adv(2); out.push(T.size('cold-leg')); });
    return out;
  }
  function follows() {   // one break, early and late: the severity has not changed, the engine's flow has
    T.fresh(); T.inj('large_loca', 1); T.adv(2); var a = [T.size('cold-leg'), T.eng().sys && T.s().assembleSnapshot().true_state.leak_flow];
    T.adv(58); return { early: a[0], late: T.size('cold-leg'), ratio: T.s().assembleSnapshot().true_state.leak_flow / a[1] };
  }
  function small() {   // 1, 5 and 10 %: [size, the engine's own flow]
    var o = {}; [['sgtr', 'tube'], ['rcp_seal_leak', 'seal'], ['condenser_air_leak', 'air'], ['large_loca', 'cold-leg']].forEach(function (q) {
      o[q[1]] = [0.01, 0.05, 0.1].map(function (v) { T.fresh(); T.inj(q[0], v); T.adv(2); var t = T.s().assembleSnapshot().true_state; return [T.size(q[1]), q[1] === 'air' ? t.condenser_air_leak_frac : t.leak_flow]; }); });
    return o;
  }
  function msiv() {
    T.fresh(); T.inj('steam_line_break', 0.4); T.adv(2); var a = [T.size('steam-out'), T.eng()._slbKgs];
    T.cmd({ action: 'close_msiv' }); T.adv(20); return { open: a, shut: [T.size('steam-out'), T.eng()._slbKgs], stands: T.s().assembleSnapshot().active_failures.map(function (f) { return f.id; }) };
  }
  var okScale = function (z) { return z[0] >= 0.18 && z[1] > 1.8 * z[0] && z[2] > 1.35 * z[1]; };
  var LO = 0.12, okFollow = function (r) { return r.late > 0 && Math.abs((r.late - LO) / (r.early - LO) - Math.sqrt(r.ratio)) < 0.08; };   // LO: FLOOR in pwr_failart.js
  // a larger flow is plainly larger, one flow is one size, and the smallest is there
  var okSmall = function (o) { return Object.keys(o).every(function (k) { var a = o[k]; return a[0][0] > 0.18 && [0, 1].every(function (i) { var g = a[i + 1][1] / a[i][1], d = a[i + 1][0] - a[i][0]; return g > 1.5 ? d > 0.05 : g > 1.02 ? d > 0 : Math.abs(d) < 0.021; }); }) && o.tube[2][1] > 5 * o.tube[0][1] && o.air[2][1] > 5 * o.air[0][1]; };
  var okMsiv = function (r) { return r.open[0] > 0.5 && r.open[1] > 50 && r.shut[0] === 0 && r.shut[1] < 0.05 && r.stands.indexOf('steam_line_break') >= 0; };

  var A = await open(''), p = A.p, r;

  // ---- place ----
  r = await p.evaluate(function () {
    var o = {};
    function at(id, key) { T.fresh(); T.inj(id, 1); T.adv(2); o[key] = T.hole(key); }
    o.none = T.count();
    at('large_loca', 'cold-leg'); at('sgtr', 'tube'); at('rcp_seal_leak', 'seal'); at('steam_line_break_upstream', 'steam-in'); at('steam_line_break', 'steam-out'); at('condenser_air_leak', 'air');
    o.rcp = T.tile('imrobpq4a70'); o.vessel = T.tile('reactorVessel'); o.msiv = T.tile('imrpp99kx2y'); o.sg = T.tile('steamGenerator'); o.wall = T.shell(); o.tee = T.tile('imsgu024ehh');
    var svg = document.querySelector('[data-item="steamGenerator"] svg'); o.sheet = T.px(svg, 210, 436); o.leg = T.px(svg, 272, 436);
    return o;
  });
  ck('nothing is drawn on a healthy plant', r.none === 0, r.none);
  ck('PLACE cold leg break: between the vessel and the coolant pump, under the cold leg', r['cold-leg'].x > r.vessel.r && r['cold-leg'].x < r.rcp.l && Math.abs(r['cold-leg'].y - 627) < 3, r['cold-leg']);
  ck('PLACE tube rupture: inside the generator, on the cold leg side, just above the tube sheet', r.tube.x > r.sheet.x + 30 && r.tube.x < r.sg.r && r.tube.y < r.sheet.y && r.sheet.y - r.tube.y < 10 && Math.abs(r.tube.x - r.leg.x) < 5, r.tube);
  ck('PLACE seal leak: at the pump shaft', Math.abs(r.seal.x - (r.rcp.l + r.rcp.r) / 2) < 2 && Math.abs(r.seal.y - (r.rcp.t + r.rcp.b) / 2) < 2, r.seal);
  ck('PLACE inside steam break: between the generator and the steam line valve', r['steam-in'].x > (r.sg.l + r.sg.r) / 2 && r['steam-in'].x < r.msiv.l, r['steam-in']);
  ck('PLACE outside steam break: past the steam line valve', r['steam-out'].x > (r.msiv.l + r.msiv.r) / 2 + 15 && r['steam-out'].x < r.tee.l, r['steam-out']);
  /* 2026-12-26: against the shell's own upper wall as comp_condenser.js draws it (outer face y 185, inner 198; inner left 243, tube sheet 481), not against the tile: the tile reaches 17 units above the shell, for the exhaust neck. */
  var okAir = function (a, w) { return !!a && a.x > w.l && a.x < w.r && a.y > w.t - 1 && a.y < w.b + 1; };
  /* the new board's narrow shell (comp_condenser.js slim) lies under the turbine's casing: its hole is in the left wall (330 to 343), over the water */
  var u = (r.wall.r - r.wall.l) / 238, okSide = function (a) { return !!a && a.x > r.wall.l + 86 * u && a.x < r.wall.l + 101 * u && a.y > r.wall.t + 60 * u && a.y < r.wall.t + 105 * u; };
  ck('PLACE air leak: in the condenser shell\'s wall, over the water', okAir(r.air, r.wall) || okSide(r.air), [r.air, r.wall]);

  // ---- size ----
  r = await p.evaluate(scale); ck('SCALE 5, 40 and 100 % cold leg breaks look plainly different, the smallest shows', okScale(r), r);
  r = await p.evaluate(small); ck('SCALE 1, 5 and 10 % differ wherever the plant\'s own flows do, tube, seal, air and cold leg', okSmall(r), r);
  r = await p.evaluate(follows); ck('FLOW NOW: the drawing shrinks as the break dies down, by the root of the flow', okFollow(r), r);
  r = await p.evaluate(msiv); ck('STOPS: closing the steam line valve ends the outside break; the failure still stands', okMsiv(r), r);
  r = await p.evaluate(function () { T.fresh(); T.inj('steam_line_break_upstream', 0.4); T.adv(2); T.cmd({ action: 'close_msiv' }); T.adv(10); return [T.size('steam-in'), T.eng()._slbKgs]; });
  ck('the inside break goes on with the valve shut', r[0] > 0.4 && r[1] > 50, r);
  r = await p.evaluate(function () { var o = []; T.fresh(); T.inj('sgtr', 1); T.adv(2); o.push(T.size('tube')); T.adv(118); o.push(T.size('tube')); return o; });
  ck('a tube leak slows as the pressures come together', r[0] > 0.9 && r[1] < 0.65 && r[1] > 0, r);

  // ---- the relief valve as it is, its word as it reads ----
  function cutaway() {
    var o = {}, D = RD.PwrBoardDriver;
    window.VALVE = function () {   // what the page draws, and what its word says
      var n = T.paint(), v = document.querySelector('[data-item="porv"] svg'), out = v.querySelector('[data-port="out"]'), w = document.querySelector('[data-item="ims2jf7fv7m"]');
      return { truth: n.true_state.porv_open, disc: D.compProps({ id: 'porv' }, n).open, plume: out.getAttribute('data-active') === '1', line: !!D.pipeFlow('pms3tdwi5n9', n).active,
        tank: !!document.querySelector('[data-item="imrsi2svtgn"] .rt-recv'), word: w.textContent.trim(), key: document.querySelector('[data-item="bdVlvPorv"] button').textContent.trim(), jet: T.size('relief') > 0 };
    };
    T.fresh(); o.seated = VALVE(); T.inj('stuck_porv_open', 1); T.cmd({ action: 'open_porv_manual' }); T.adv(2); T.cmd({ action: 'close_porv' }); T.adv(3); o.stuck = VALVE();
    // the key beside the valve goes by the word: [order, flow before, flow after, drawn open after]. A click on the disc is realDiscs(), with the mouse
    var h = T.s().handleCommand, sent = [], kgs = function () { return T.s().assembleSnapshot().true_state.relief_flow_kgs; };
    T.s().handleCommand = function (c) { if (/porv/.test(c.action)) sent.push(c.action); return h.apply(this, arguments); };
    function press() { sent.length = 0; var a = kgs(); document.querySelector('[data-item="bdVlvPorv"] button').dispatchEvent(new MouseEvent('click', { bubbles: true })); T.adv(1); return [sent.join(), a, kgs(), VALVE().disc]; }
    o.keyStuck = press(); T.fresh(); o.keyOpen = press(); o.keyShut = press(); T.s().handleCommand = h;
    T.fresh(); T.inj('stuck_porv_open', 1); T.cmd({ action: 'open_porv_manual' }); T.adv(2); T.cmd({ action: 'close_porv' }); T.adv(1);
    T.cmd({ action: 'close_block_valve' }); T.adv(20); o.blocked = VALVE(); T.fresh(); T.cmd({ action: 'close_block_valve' }); T.adv(20); T.cmd({ action: 'open_porv_manual' }); T.adv(1); o.hand = VALVE(); T.fresh(); T.cmd({ action: 'open_porv_manual' }); T.adv(1); o.healthy = VALVE(); return o;
  }
  function reliefOn() {
    var o = {};
    T.fresh(); T.inj('stuck_porv_open', 1); T.adv(1); o.armed = T.count(); T.cmd({ action: 'open_porv_manual' }); T.adv(2); T.cmd({ action: 'close_porv' }); T.adv(3);
    o.stuck = [T.size('relief'), T.s().assembleSnapshot().true_state.relief_flow_kgs]; T.cmd({ action: 'close_block_valve' }); T.adv(20); o.blocked = T.size('relief');
    T.fresh(); T.cmd({ action: 'open_porv_manual' }); T.adv(1); var t = T.s().assembleSnapshot(); o.healthy = [T.size('relief'), t.true_state.relief_flow_kgs, t.active_failures.length];
    o.steam = T.el('relief') && T.el('relief').getAttribute('data-water');
    // the same valve left open: the pressurizer fills, and the engine's own enthalpy says it is water
    for (var i = 0; i < 40 && !(T.eng()._pzReliefH > 100 && T.eng()._pzReliefH < 1700); i++) T.adv(i ? 1 : 225);
    o.full = [T.eng()._pzReliefH, T.s().assembleSnapshot().true_state.prt_disc_ruptured]; ['relief', 'disc'].forEach(function (k) { var e = T.el(k); o[k] = e && [e.getAttribute('data-water'), +e.querySelector('[data-fa="water"]').getAttribute('opacity'), T.size(k)]; });
    var n = T.s().assembleSnapshot(); n.true_state.relief_flow_kgs = 0; RD.PwrBoard.render(n); o.idle = [T.size('disc'), !!T.el('disc'), !!T.el('relief')];
    return o;
  }
  var isOpen = function (x) { return x.disc && x.plume && x.line && x.tank; }, isShut = function (x) { return !x.disc && !x.plume && !x.line && !x.tank; };
  var okCut = function (r) { return isShut(r.seated) && r.seated.word === 'CLOSED' && r.stuck.truth && r.stuck.jet && isOpen(r.stuck) && r.stuck.word === 'CLOSED' && r.stuck.key === 'OPEN' && isOpen(r.healthy) && r.healthy.word === 'OPEN' && [r.blocked, r.hand].every(function (x) { return x.disc && !x.plume && !x.line && !x.tank && !x.jet; }); };
  var okKey = function (r) { var k = r.keyStuck, b = r.keyOpen, c = r.keyShut; return k[0] === 'open_porv_manual' && k[3] && b[0] === 'open_porv_manual' && b[2] > 3 && b[3] && c[0] === 'close_porv' && c[2] === 0 && !c[3]; };
  /* every valve worked from the drawing: drawn open and drawn shut (d), its indication agreeing or the other way round. A real mouse click on it, then on its key.
   * Block and accumulator valve have one field for both. -> [order by the click, tab open, section marked, key inside the mark, key's word, order by the key] */
  /* The tabs go by system since 2026-12-29 (Reactor, Primary, Secondary, Safety): the relief and block valves on Primary, the main steam and auxiliary feed valves on Secondary, the accumulators' on Safety. Before, the first four were asked on Safety and the last on Cooldown. */
  var VALVES = { porv: ['bdVlvPorv', 'coolant', 'porv', 'close_porv', 'open_porv_manual'], imrpp99kx2y: ['bdVlvMsiv', 'steam', 'msiv', 'close_msiv', 'open_msiv'],
    imrpp2g2m8k: ['bdVlvAfw', 'steam', 'afwv', 'set_afw_block:false', 'set_afw_block:true'], imrppb3kuav: ['bdVlvBlock', 'coolant', 'block', 'close_block_valve', 'open_block_valve'],
    imrppxt2aqd: ['bdVlvAccum', 'emergency', 'accum', 'close_accumulator_valve', 'open_accumulator_valve'] };
  var oneField = { imrppb3kuav: 1, imrppxt2aqd: 1 };
  async function realDiscs(p) {
    var o = {};
    await p.evaluate(function () { T.fresh(); window.BASE_SNAP = JSON.stringify(T.paint()); window.SENT = []; window.REAL = T.s().handleCommand; T.s().handleCommand = function (c) { SENT.push(c.action + (c.open === undefined ? '' : ':' + c.open)); }; window.SEQ = 0; });
    await p.waitForTimeout(400);   // a paint still queued from the reload would overwrite the first doctored snapshot
    for (var id in VALVES) for (var d of [true, false]) for (var agree of [true, false]) {
      var at = await p.evaluate(function (q) {
        var id = q[0], d = q[1], i = q[2] ? d : !d, n = JSON.parse(BASE_SNAP), t = n.true_state, I = n.instruments, C = n.control_state;
        ({ porv: function () { t.porv_open = d; t.porv_stuck = t.porv_manual_open = false; I.porv_indicator = i ? 'open' : 'closed'; }, imrpp99kx2y: function () { t.msiv_open = d; I.msiv_open = i; },
          imrpp2g2m8k: function () { t.afw_blocked = !d; I.afw_block_open = i; }, imrppb3kuav: function () { C.porv_block_open = d; }, imrppxt2aqd: function () { C.accumulator_valve_open = d; } })[id]();
        n.metadata.running = true; n.metadata.sim_time += ++SEQ; if (RD.BoardCards.state().on) RD.BoardCards.show(null); RD.PwrBoard.render(n); SENT.length = 0;
        var r = document.querySelector('[data-item="' + id + '"]').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2];
      }, [id, d, agree]);
      // the classic board takes two clicks to close the steam line valve; on the card board a second click would shut the tab again
      var clicks = id === 'imrpp99kx2y' && (agree ? d : !d) && !await p.evaluate(function () { return RD.BoardCards.state().on; }) ? 2 : 1;
      for (var c = 0; c < clicks; c++) await p.mouse.click(at[0], at[1]);
      var key = '.cc-panel [data-item="' + VALVES[id][0] + '"] button', r = await p.evaluate(function (q) { var s = RD.BoardCards.state(), k = document.querySelector(q); return [SENT.splice(0).join(), s.open, s.mark, !!(k && k.closest('.cc-mark, .pp-mark')), k && k.textContent.trim()]; }, key);
      if (r[4] !== null) { await p.click(key); if (r[4] === 'CLOSE' && id === 'imrpp99kx2y') await p.click(key); r.push(await p.evaluate(function () { return SENT.splice(0).join(); })); }
      await p.mouse.move(5, 5); o[id + (d ? ' drawn open' : ' drawn shut') + (agree ? '' : ', word other')] = r;
    }
    await p.evaluate(function () { T.s().handleCommand = REAL; T.fresh(); }); return o;
  }
  // the card board: the click moves nothing and shows the key (owner: "A click on the valve in the diagram shows this button. It does not move the valve."); the key goes by its word
  var okReal = function (o) { return Object.keys(o).length === 20 && Object.keys(o).every(function (n) { var id = n.split(' ')[0], v = VALVES[id], d = / open/.test(n), word = oneField[id] || !/word other/.test(n) ? d : !d;
    return JSON.stringify(o[n]) === JSON.stringify(['', v[1], v[2], true, word ? 'CLOSE' : 'OPEN', word ? v[3] : v[4]]); }); };
  // the classic board: the click itself works the valve, by what is drawn there, which on that board is the word (#943)
  var okOld = function (o) { return Object.keys(o).length === 20 && Object.keys(o).every(function (n) { var id = n.split(' ')[0], v = VALVES[id], d = / open/.test(n), word = oneField[id] || !/word other/.test(n) ? d : !d; return o[n][0] === (word ? v[3] : v[4]) && o[n][1] === null; }); };
  function still() {   // the tank's jet and the burst disc for a plant-minute each: how often either changes between water and steam, or color
    var o = {}, v = T.s(), look = function () { return ['relief', 'disc'].map(function (k) { var e = T.el(k); return e ? ['data-water', 'data-steam'].map(function (a) { return e.getAttribute(a); }).join() + [].map.call(e.querySelectorAll('stop'), function (q) { return q.getAttribute('stop-color'); }).join() : ''; }); };
    function minute() { var last = look(), n = [0, 0], lo = 1e9, hi = 0; for (var i = 0; i < 600; i++) { v.advanceCycles(1); var s = T.paint(), q = look(), l = s.true_state.pzr_level_pct; lo = Math.min(lo, l); hi = Math.max(hi, l); q.forEach(function (x, j) { if (x !== last[j]) n[j]++; }); last = q; }
      var e = T.el('relief'); return { changes: n, level: [lo, hi], water: e && e.getAttribute('data-water'), pipe: RD.PwrBoardDriver.pipeFlow('pms3tdwi5n9', T.paint()).phase }; }
    function to(l) { for (var i = 0; i < 1500 && T.s().assembleSnapshot().true_state.pzr_level_pct < l; i++) T.adv(1); }
    T.fresh(); T.cmd({ action: 'open_porv_manual' }); to(92); o.edge = minute(); T.adv(20); o.full = minute();
    T.fresh(); T.inj('stuck_porv_open', 1); T.cmd({ action: 'open_porv_manual' }); T.adv(2); T.cmd({ action: 'close_porv' }); to(92); o.stuckEdge = minute();
    // a level resting on the 94 % edge, half a point either way
    var base = JSON.stringify(T.paint()), last = null, n = 0; for (var i = 0; i < 40; i++) { var s = JSON.parse(base); s.metadata.sim_time += i / 10; s.true_state.pzr_level_pct = 94 + (i % 2 ? 0.4 : -0.4); RD.PwrBoard.render(s); var q = look().join('|'); if (last !== null && q !== last) n++; last = q; } o.rest = n;
    T.fresh(); return o;
  }
  var okStill = function (o) { return ['edge', 'full', 'stuckEdge'].every(function (k) { return o[k].changes[0] <= 1 && o[k].changes[1] <= 1 && o[k].water === '1' && o[k].pipe === 'water'; }) && o.edge.level[0] < 94 && o.stuckEdge.level[0] < 94 && o.full.level[0] >= 94 && o.rest <= 1; };
  function shrink() {   // a trip from full power: the level figure against the drawn water, on the figure's own scale (0 to 100 is 30 to 75 % of the height drawn)
    T.fresh(); T.cmd({ action: 'scram' }); var low = 0, over = 0, end = 0;
    for (var i = 0; i < 180; i++) { var n = T.adv(1); end = n.instruments.sg_level - (RD.PwrBoardDriver.compProps({ id: 'steamGenerator' }, n).level - 30) / 45 * 100; low = Math.min(low, end); if (end < -10) over++; }
    var c = function (id) { return RD.PwrBoardInspect.entry(id).detail; }; T.fresh(); return { low: low, over: over, end: end, sg: c('steamGenerator'), pzr: c('pressurizer'), porv: c('porv'), key: c('bdVlvPorv') };
  }
  var SG = 'For about two minutes after a trip from full power, Steam gen. level reads up to about 35 points below the water drawn here.';
  var okShrink = function (r) { return r.sg.indexOf(SG) === 0 && r.low < -31 && r.low > -39 && r.over > 90 && r.over < 125 && r.end > -5; };
  var PZR = 'The drawing shows the real water level.', VLV = 'The drawing shows the real valve; the Relief valve reading shows only what the valve was told to do.', DISCTXT = 'A click on the valve in the diagram shows this button. It does not move the valve.';
  function notANumber() {   // every number the plant publishes, one at a time not a number: what the drawings then hold
    T.fresh(); var base = JSON.stringify(T.paint()), o = { n: 0, bad: [] };
    Object.keys(JSON.parse(base).true_state).forEach(function (k, i) {
      var s = JSON.parse(base); if (typeof s.true_state[k] !== 'number') return; o.n++; s.true_state[k] = NaN; s.metadata.sim_time += 1 + i; RD.PwrBoard.render(s);
      if ([].some.call(document.querySelectorAll('.pwr-board-stage svg *'), function (e) { return [].some.call(e.attributes, function (a) { return /NaN|undefined|Infinity/.test(a.value); }); })) o.bad.push(k);
      s = JSON.parse(base); s.metadata.sim_time += 1.5 + i; RD.PwrBoard.render(s); });
    T.fresh(); return o;
  }
  var okHealthy = function (r) { return r.healthy[0] > 0.9 && r.healthy[1] > 3.5 && r.healthy[2] === 0; }, okGrow = function (r) { return r.healthy[0] > 1.25 * r.stuck[0]; };
  var okWet = function (r) { return r.steam === '0' && r.full[0] < 1700 && r.full[1] === true && ['relief', 'disc'].every(function (k) { return r[k] && r[k][0] === '1' && r[k][1] === 1 && r[k][2] > 0.8; }); };
  r = await p.evaluate(cutaway); ck('CUTAWAY a stuck valve is drawn open and passing, line and tank too, while its word reads CLOSED', okCut(r), r);
  ck('KEY the relief valve key goes by the word, a stuck valve stays drawn open; one opened by hand passes and closes', okKey(r), [r.keyStuck, r.keyOpen, r.keyShut]);
  r = await realDiscs(p); ck('CLICK a real click on any valve in the drawing sends nothing, opens its tab and marks its key; the key goes by its word', okReal(r), r);
  r = await p.evaluate(still); ck('RELIEF water and steam do not flicker: a full pressurizer, a stuck valve alone, and a level resting on the 94 % edge', okStill(r), r);
  r = await p.evaluate(shrink); ck('CARD steam generator: the level figure falls below the drawn water after a trip, as the card says', okShrink(r), [r.low, r.over, r.end]);
  ck('CARD pressurizer, relief valve and its key say what the drawing shows', r.pzr.indexOf(PZR) > 0 && r.porv.indexOf(VLV) > 0 && r.key.indexOf(DISCTXT) > 0, [r.pzr.slice(-120), r.key]);
  r = await p.evaluate(notANumber); ck('NOT A NUMBER in any true field is never written into the drawing', r.n > 90 && r.bad.length === 0, r);
  r = await p.evaluate(reliefOn);
  ck('RELIEF on: nothing while armed, a jet while it passes, nothing behind a shut block valve', r.armed === 0 && r.stuck[0] > 0.5 && r.blocked === 0, r);
  ck('RELIEF on: a healthy open valve draws it too', okHealthy(r), r.healthy);
  ck('RELIEF on: the size goes on growing to a valve wide open', okGrow(r), [r.stuck, r.healthy]);
  ck('RELIEF on: steam first, water in the tank and out of the disc once the pressurizer is full', okWet(r), [r.steam, r.full, r.relief, r.disc]);
  ck('RELIEF on: the disc stays drawn open when nothing arrives', r.idle[0] === 0 && r.idle[1] && !r.idle[2], r.idle);

  // ---- everything else drawn is the plant too, and every figure stays its instrument's (pwr_board_wiring DR) ----
  function plant() {   // the running plant, in the cases where a gauge and the plant part
    var o = {}, D = RD.PwrBoardDriver, W = window.StdPipe;
    var P = function (id, n) { return D.compProps({ id: id }, n); }, q = function (sel) { return document.querySelector(sel); };
    var tile = function (id) { return q('[data-item="' + id + '"]').textContent; };
    var water = function () { var a = q('[data-role="pzr-water"]').getBBox(), t = q('[data-role="pzr-surface"]').style.transform; return [a.y, t]; };
    var bubbles = function () { return document.querySelectorAll('[data-item="steamGenerator"] g[clip-path*="sgWClip"] circle').length; };
    var lvl = function (n) { return { gauge: n.instruments.pzr_level, plant: n.true_state.pzr_level_pct, drawn: P('pressurizer', n).level, tile: tile('ims2immon9z'), at: water()[0] }; };
    T.fresh(); o.level0 = lvl(T.paint()); T.inj('pzr_level_sensor_stuck', 1); T.cmd({ action: 'scram' }); o.stuck = lvl(T.adv(120));
    T.fresh(); T.inj('pzr_level_sensor_low', 1); o.low = lvl(T.adv(120));
    T.fresh(); o.bubFull = bubbles(); T.cmd({ action: 'trip_turbine' }); var n = T.adv(30), g = P('steamGenerator', n);
    o.dump = { turbine: n.true_state.steam_flow_normalized, out: n.true_state.steam_out_total, boil: g.boil, bubbles: bubbles(), cond: P('condenser', n).steamLoad, fails: n.active_failures.length };
    T.fresh(); T.inj('tavg_sensor_failure', 1); n = T.adv(1500); o.drift = { gauge: n.instruments.subcooling_margin, plant: n.true_state.subcooling_c, boil: P('reactorVessel', n).boil };
    T.fresh(); T.inj('large_loca', 1); n = T.adv(600); o.loop = { gauge: n.instruments.rcs_flow, plant: n.true_state.pump_flow_pct, drawn: D.pipeFlow('pms2ktktnan', n).speed };
    // a pressurizer truly full behind a gauge that reads 20: water in the relief line
    T.fresh(); T.inj('pzr_level_sensor_low', 1); n = JSON.parse(JSON.stringify(T.adv(30))); n.true_state.pzr_level_pct = 100; o.solid = [P('imrsi2svtgn', n).contents, D.pipeFlow('pms3tda86bw', n).phase];
    T.fresh(); return o;
  }
  function gauges() {   // every transmitter reading wrong at once: which drawings move, and which figures do not
    var D = RD.PwrBoardDriver, F = D.drawnFrom || {}, doc = window.RD_PWR_BOARD_DOC, keep = { regFrac: 1 }, o = { moved: {}, missing: [], lost: [] };
    function props(n) {
      var out = {};
      doc.items.forEach(function (it) { if (it.kind !== 'component' || it.comp === 'Indicator Panel') return; var p = D.compProps(it, n) || {}; Object.keys(p).forEach(function (k) { if (k !== 'narrowLevel') out[(it.name || it.id).slice(0, 24) + ' ' + it.id + '.' + k] = JSON.stringify(p[k]); }); });
      doc.pipes.forEach(function (p) { out['pipe ' + p.id + '.temp'] = JSON.stringify(D.pipeTemp(p.id, n)); out['pipe ' + p.id + '.flow'] = JSON.stringify(D.pipeFlow(p.id, n)); });
      return out;
    }
    var figs = function () { var r = {}; document.querySelectorAll('.pwr-board-stage [data-item]').forEach(function (e) { r[e.getAttribute('data-item')] = e.textContent; }); return r; };
    var NAMES = Object.keys(F).length ? Object.keys(F) : ['pzr_level', 'steam_flow', 'thot'];
    T.fresh(); T.cmd({ action: 'open_porv_manual' }); T.adv(20);
    var base = T.paint(), copy = function () { return JSON.parse(JSON.stringify(base)); };
    props(copy()); var a = props(copy()), wrong = copy(), I = wrong.instruments;
    NAMES.forEach(function (k) { var v = I[k]; if (typeof v === 'boolean') I[k] = !v; else if (typeof v === 'number') I[k] = v > 1 ? v * 0.5 : v + 0.4; });
    var w1 = props(wrong); w1 = props(wrong);
    Object.keys(a).forEach(function (k) { if (a[k] !== w1[k]) o.moved[k] = a[k] + ' -> ' + w1[k]; });
    // the same plant with its true fields wrong and its gauges right: no figure, word, lamp or key may follow
    T.paint(); var f0 = figs(), off = copy(); Object.keys(off.true_state).forEach(function (k) { if (NAMES.some(function (q) { return F[q] === k; })) { var v = off.true_state[k]; off.true_state[k] = typeof v === 'boolean' ? !v : v * 0.5 + 0.3; } });
    RD.PwrBoard.render(off); var f1 = figs(); o.figures = Object.keys(f0).filter(function (k) { return f0[k] !== f1[k]; }); o.count = Object.keys(f0).length;
    // an old save or another plant: the field is absent, or not a number -> the instrument
    [undefined, NaN, null].forEach(function (v) { var t = copy(); NAMES.forEach(function (k) { if (typeof F[k] === 'string') { if (v === undefined) delete t.true_state[F[k]]; else t.true_state[F[k]] = v; } }); t.metadata.sim_time += 1;
      if (D.drawn) { var d = D.drawn(t), i = D.dampedInstruments(t); NAMES.forEach(function (k) { if (typeof F[k] === 'string' && d[k] !== i[k]) o.lost.push(k); }); } });
    // every field the map names is one this plant publishes
    NAMES.forEach(function (k) { if (typeof F[k] === 'string' && base.true_state[F[k]] === undefined) o.missing.push(k); });
    T.fresh(); return o;
  }
  var okLevel = function (r) { return Math.abs(r.stuck.drawn - r.stuck.plant) < 0.01 && r.stuck.gauge - r.stuck.plant > 10 && r.stuck.at > r.level0.at + 10 && r.stuck.tile.indexOf(String(Math.round(r.stuck.gauge))) >= 0; };
  var okLow = function (r) { return Math.abs(r.low.drawn - r.low.plant) < 0.01 && r.low.plant > 60 && r.low.gauge < 21 && r.low.at < r.level0.at && /20/.test(r.low.tile) && r.solid.join() === 'water,water'; };
  var okBoil = function (r) { return r.dump.turbine < 0.01 && r.dump.out > 0.1 && r.dump.boil > 8 && r.dump.bubbles > 0 && r.dump.bubbles < r.bubFull && r.dump.cond > 10 && r.dump.fails === 0; };
  var okDrift = function (r) { return r.drift.gauge < -5 && r.drift.plant > 40 && r.drift.boil === 0; };
  var okLoop = function (r) { var at = function (f) { return 0.16 + 0.84 * f / 100; }; return r.loop.gauge - r.loop.plant > 15 && Math.abs(r.loop.drawn - at(r.loop.plant)) < 0.05 && at(r.loop.gauge) - r.loop.drawn > 0.1; };   // a mark runs at 0.16 + 0.84 x the flow (pwr_board_wiring speedOf); measured against the plant's flow of this run, not against 15 % (24 % since the large break's new flow)
  var okBlind = function (r) { return Object.keys(r.moved).length === 0; };
  r = await p.evaluate(plant);
  ck('PLANT level sensor stuck: the water falls with the plant, the figure stands', okLevel(r), [r.level0, r.stuck]);
  ck('PLANT level sensor failed low: the water rises while the figure reads 20; full, the relief line holds water', okLow(r), [r.low, r.solid]);
  ck('PLANT healthy, turbine off, dump open: the steam generator boils and the condenser takes the steam', okBoil(r), [r.bubFull, r.dump]);
  ck('PLANT average temperature sensor drifting: no boiling drawn in a subcooled core', okDrift(r), r.drift);
  ck('PLANT a voided loop is drawn at the flow it has, not the flow tap\'s', okLoop(r), r.loop);
  var bad = await p.evaluate(gauges);
  ck('NO DRAWING READS A GAUGE: every transmitter wrong at once moves no level, color, valve, rotor or dash', okBlind(bad), Object.keys(bad.moved).slice(0, 8));
  ck('EVERY FIGURE READS ITS GAUGE: the plant\'s fields wrong at once change no figure, word or key', bad.figures.length === 0 && bad.count > 100, [bad.count, bad.figures]);
  ck('a true field that is absent, null or not a number leaves the instrument there', bad.lost.length === 0 && bad.missing.length === 0, [bad.lost, bad.missing]);
  r = await p.evaluate(function (src) { RD.FailArt.on = false; RD.BoardChoice.classic = true; var f = src.map(function (x) { return new Function('return (' + x + ')()')(); }); RD.FailArt.on = true; RD.BoardChoice.classic = false; T.fresh(); return f; }, [plant, gauges].map(String));
  ck('INJECTED the drawing on its gauges -> all six go red', !okLevel(r[0]) && !okLow(r[0]) && !okBoil(r[0]) && !okDrift(r[0]) && !okLoop(r[0]) && !okBlind(r[1]), [r[0].stuck.drawn, r[0].low.drawn, r[0].dump.boil, r[0].drift.boil, r[0].loop.drawn, Object.keys(r[1].moved).length]);
  // steady full power, one minute at 1x: nothing jitters, and the page is touched no more than by the gauges' drawing
  function steady() {
    var res = {};
    [false, true].forEach(function (on) {
      RD.FailArt.on = on; RD.BoardChoice.classic = !on; T.fresh(); T.adv(20); var v = T.s(), D = RD.PwrBoardDriver, art = 0, runs = {}, st = document.querySelector('.pwr-board-stage');
      var ob = new MutationObserver(function () {}); ob.observe(st, { subtree: true, attributes: true, childList: true, characterData: true });
      ob.takeRecords(); var last = {}, dir = {}, turns = 0;
      for (var i = 0; i < 600; i++) { v.advanceCycles(1); var n = T.paint(); [['pzr', D.compProps({ id: 'pressurizer' }, n).level], ['sg', D.compProps({ id: 'steamGenerator' }, n).level], ['loop', D.pipeFlow('pms2ktktnan', n).speed], ['steam', D.pipeFlow('pmsgu7y5cn4', n).speed]].forEach(function (q) {
          if (last[q[0]] != null && q[1] !== last[q[0]]) { var d = q[1] > last[q[0]] ? 1 : -1; if (dir[q[0]] && dir[q[0]] !== d) turns++; dir[q[0]] = d; runs[q[0]] = Math.max(runs[q[0]] || 0, Math.abs(q[1] - last[q[0]])); } last[q[0]] = q[1]; });
        ob.takeRecords().forEach(function (m) { var e = m.target.nodeType === 1 ? m.target : m.target.parentNode; if (e && e.closest && e.closest('svg')) art++; }); }
      ob.disconnect(); res[on ? 'plant' : 'gauges'] = { art: art, turns: turns, step: runs };
    });
    RD.FailArt.on = true; RD.BoardChoice.classic = false; T.fresh(); return res;
  }
  r = await p.evaluate(steady);
  /* The bound was the redraws of the same board on its gauges until 2026-12-28 (27,218 of 31,622). Those fell to 21,310 when the feed line took the plant's temperature and no longer flickered with the load gauge: the reference moved, not the drawing.
   * MEASURED since, with the two heat exchangers: 28,562; with their water following every hunt of the charging pump: 34,459. So the bound is a number between the two */
  var MOST = 30000, calm = function (r) { return r.plant.art <= MOST && r.plant.turns < r.gauges.turns && (r.plant.step.pzr || 0) < 0.05 && (r.plant.step.sg || 0) < 0.05 && !r.plant.step.loop && !r.plant.step.steam; };
  ck('STEADY full power for a minute: no jitter, and no more than 30,000 redraws', calm(r), r);
  var hunt = ['board_systems.js', 'v = calm(id, v, s); ', ''], H = await open('', null, null, hunt), rh = await H.p.evaluate(steady); ck('INJECTED the water behind the heat exchanger follows every hunt of the charging pump -> STEADY goes red', !!hunt.hit && !calm(rh), rh.plant); await H.close();

  // ---- cold water ----
  r = await p.evaluate(function () {
    var o = {}, W = window.StdPipe;
    function run(gpm, F, off) { T.fresh(); T.inj('cold_water_injection', 1, { temp_f: F, flow_gpm: gpm, boron_ppm: 0 }); if (off) T.cmd({ action: 'set_rcp', running: false }); T.adv(off ? 90 : 5); return T.size('cold-water'); }
    var bore = function () { return document.querySelector('[data-pipe="pms3yu50gqp"]').childNodes[1].getAttribute('stroke'); };
    o.on = [run(5, 40), run(17.5, 40), run(26.3, 40)]; o.color = T.el('cold-water').getAttribute('data-color'); o.want = W.fluidAt('water', (40 - 32) / 1.8, 0).bore; o.pipe = bore();
    var h = T.hole('cold-water'), t = T.tile('ims2k1rhzh3'); o.place = [h.x - (t.l + t.r) / 2, h.y - (t.t + t.b) / 2];
    o.engine = T.eng()._cwiKgs; T.cmd({ action: 'set_charging_pump', running: false }); T.adv(3); o.pumpOff = [T.size('cold-water'), T.eng()._cwiKgs];
    o.off = run(26.3, 40, true); run(26.3, 212); o.hot = T.el('cold-water').getAttribute('data-color'); T.clr('cold_water_injection'); T.paint(); o.cleared = T.size('cold-water');
    // the entry point is `at` alone
    var at = RD.FailArt.stream.at; run(26.3, 40); RD.FailArt.stream.at = { branch: 'pms3ytv6lm2', loop: ['pms3yu3x86i', 'pms3x37ze9p'] }; T.paint(); var q = T.hole('cold-water'), i = T.tile('ims3yt5oyp8'); o.moved = [q.x - (i.l + i.r) / 2, q.y - (i.t + i.b) / 2]; RD.FailArt.stream.at = at; T.paint();
    return o;
  });
  ck('COLD WATER enters at the charging connection, in its own temperature\'s color; the pipe keeps its own', Math.abs(r.place[0]) < 2 && Math.abs(r.place[1]) < 2 && r.color === r.want && r.pipe !== r.want, r);
  ck('COLD WATER longer with more flow, and longer again with the coolant pump off', r.on[0] > 8 && r.on[1] > 1.4 * r.on[0] && r.on[2] > 1.1 * r.on[1] && r.off > 1.6 * r.on[2], [r.on, r.off]);
  ck('COLD WATER stops with the charging pump, as the engine\'s stream does, and on a clear', r.engine > 1 && r.pumpOff[0] === 0 && r.pumpOff[1] === 0 && r.cleared === 0, r.pumpOff);
  ck('COLD WATER set to another temperature has another color', r.hot !== r.color, [r.color, r.hot]);
  ck('COLD WATER the way in is one parameter', Math.abs(r.moved[0]) < 2 && Math.abs(r.moved[1]) < 2, r.moved);

  // ---- clear, load, hide, freeze, cost, name ----
  r = await p.evaluate(function () {
    var o = {}; T.fresh(); T.inj('large_loca', 0.4); T.adv(3); o.on = T.size('cold-leg'); var save = JSON.parse(JSON.stringify(T.s().saveState()));
    o.name = T.el('cold-leg').getAttribute('aria-label') + '|' + T.el('cold-leg').getAttribute('role');
    o.anim = T.el('cold-leg').querySelectorAll('.fa-puff,.fa-drop,.fa-air').length;
    o.filters = T.el('cold-leg').querySelectorAll('filter,[filter]').length;
    RD.FailArt.hide = true; T.paint(); o.hideAll = T.count(); RD.FailArt.hide = ['sgtr']; T.paint(); o.hideOther = T.count(); RD.FailArt.hide = ['large_loca']; T.paint(); o.hideThis = T.count(); RD.FailArt.hide = false;
    T.clr('large_loca'); T.adv(1); o.cleared = T.count(); T.fresh(); o.fresh = T.count(); T.s().loadState(save); T.s().stop(); T.paint(); o.loaded = T.size('cold-leg'); return o;
  });
  ck('a clear removes it, a load brings the saved state back', r.cleared === 0 && r.fresh === 0 && Math.abs(r.loaded - r.on) < 0.05, r);
  ck('hide: all, this failure, and not another', r.hideAll === 0 && r.hideThis === 0 && r.hideOther === 1);
  ck('it has a name for a screen reader, five moving parts at most, no filter', /cold leg/.test(r.name) && /\|img$/.test(r.name) && r.anim <= 5 && r.filters === 0, [r.name, r.anim]);
  r = await p.evaluate(async function () {
    function pose() { return [].map.call(T.el('cold-leg').querySelectorAll('.fa-puff'), function (e) { return getComputedStyle(e).transform; }).join(';'); }
    function wait(ms) { return new Promise(function (f) { setTimeout(f, ms); }); }
    /* AS THE APP PAINTS (2026-12-27, GitHub run 52106090196: [false,true]). On a machine that draws slowly the board's motion leaves its own clock and steps once in every paint of the app (std_pipe.js, paint mode); the
     * plant stands still here, so nothing painted and nothing could move. `step` is what ui/app.js calls in each paint, and does nothing in the usual mode. Up to 8 s for a change; "frozen" is asked over
     * three times the steps the motion took to show, and four more. MEASURED with the page stalled 700 ms at a time: the old form red from the third try on, this one green. INJECTED by hand, usual mode and stalled: never started -> [false,true]; never paused -> [true,false]. */
    var step = async function () { StdPipe.paintTick(); await wait(50); await new Promise(function (f) { requestAnimationFrame(f); }); }, i, m = 0;
    RD.PwrBoard.setRunning(true); await step(); var a = pose(), b = a, end = performance.now() + 8000; while (b === a && performance.now() < end) { await step(); m++; b = pose(); }
    RD.PwrBoard.setRunning(false); await wait(150); await step(); var c = pose(); await wait(400); for (i = 0; i < 3 * m + 4; i++) await step(); return [a !== b, c === pose()];
  });
  ck('it moves while the plant runs and freezes with the pause', r[0] && r[1], r);

  // ---- injections: break the drawing, the named check must go red ----
  r = await p.evaluate(function (src) {
    var o = {}, real = RD.FailArt.render, f = src.map(function (x) { return new Function('return (' + x + ')()'); });
    function wrap(edit) { RD.FailArt.render = function (st, s) { var c = Object.assign({}, s, { true_state: Object.assign({}, s.true_state) }); edit(c); real(st, c); }; }
    wrap(function (s) { if (s.true_state.leak_flow) s.true_state.leak_flow = 0.005; }); o.scale = f[0]();
    var first = null; T.fresh(); wrap(function (s) { if (s.true_state.leak_flow > 0) { if (first == null) first = s.true_state.leak_flow; s.true_state.leak_flow = first; } else first = null; }); o.follows = f[1]();
    var last = 0; wrap(function (s) { if (s.true_state.steam_break_kgs > 1) last = s.true_state.steam_break_kgs; else if ((s.active_failures || []).length) s.true_state.steam_break_kgs = last; }); o.msiv = f[2]();
    RD.FailArt.render = real;
    // the hole hung on the wrong pipe: swap the two pipes' ids, as a wrong anchor would read them
    T.fresh(); var P = function (id) { return document.querySelector('[data-pipe="' + id + '"]'); }, a = P('pms3yu3x86i'), b = P('pmsgu7y5cn4');
    a.setAttribute('data-pipe', 'pmsgu7y5cn4'); b.setAttribute('data-pipe', 'pms3yu3x86i'); T.inj('large_loca', 1); T.adv(1); o.place = T.hole('cold-leg');
    a.setAttribute('data-pipe', 'pms3yu3x86i'); b.setAttribute('data-pipe', 'pmsgu7y5cn4'); T.fresh(); return o;
  }, [scale, follows, msiv].map(String));
  var inj = await p.evaluate(function (src) {
    var o = {}, real = RD.FailArt.render, f = src.map(function (x) { return new Function('return (' + x + ')()'); });
    function wrap(edit) { RD.FailArt.render = function (st, s) { var c = Object.assign({}, s, { true_state: Object.assign({}, s.true_state) }); edit(c.true_state, c); real(st, c); }; }
    wrap(function (t) { if (t.leak_flow) t.leak_flow = Math.max(t.leak_flow, 0.012); if (t.condenser_air_leak_frac) t.condenser_air_leak_frac = Math.max(t.condenser_air_leak_frac, 0.13); }); o.small = f[0]();
    RD.FailArt.on = false; RD.BoardChoice.classic = true; o.cut = f[1](); RD.FailArt.on = true; RD.BoardChoice.classic = false;   // off, the board draws #943: the valve follows its word
    wrap(function (t, s) { if (!s.active_failures.length) t.relief_flow_kgs = 0; }); o.healthy = f[2]();
    wrap(function (t) { if (t.relief_flow_kgs > 1.1) t.relief_flow_kgs = 1.1; t.pzr_level_pct = 60; }); o.capped = f[2]();
    RD.FailArt.render = real; T.fresh();
    // water told by the enthalpy passed, then by the bare 94 %
    var P = RD.FailArt.places, w = P.relief.wet;
    P.relief.wet = P.disc.wet = function (s) { var W = RD.pwr2.water, p = s.true_state.pressure_mpa; return s.true_state.relief_enthalpy_kjkg < (W.h_f(p) + W.h_g(p)) / 2; }; o.enthalpy = f[3]();
    P.relief.wet = P.disc.wet = function (s) { return s.true_state.pzr_level_pct >= 94; }; o.bare = f[3](); P.relief.wet = P.disc.wet = w; T.fresh(); return o;
  }, [small, cutaway, reliefOn, still].map(String));
  ck('INJECTED water told by the enthalpy, or by a bare 94 % -> the flicker check goes red', !okStill(inj.enthalpy) && inj.enthalpy.full.changes[0] > 50 && !okStill(inj.bare) && inj.bare.rest > 20, [inj.enthalpy.full.changes, inj.bare.rest]);
  ck('INJECTED one flat floor under small leaks -> 1, 5, 10 % goes red', !okSmall(inj.small), inj.small.tube);
  ck('INJECTED the drawing follows the word (#943) -> CUTAWAY goes red', !okCut(inj.cut), inj.cut.stuck);
  ck('INJECTED only the stuck failure drawn -> healthy valve goes red', !okHealthy(inj.healthy), inj.healthy.healthy);
  ck('INJECTED a jet that stops growing, always steam -> both go red', !okGrow(inj.capped) && !okWet(inj.capped), [inj.capped.stuck, inj.capped.healthy, inj.capped.relief]);
  ck('INJECTED the wrong pipe -> PLACE goes red', Math.abs(r.place.y - 627) > 100, r.place);
  var past = await p.evaluate(function () { var F = RD.FailArt.places['steam-out'], was = F.at; F.at = [{ pipe: 'pmsgu156z57', frac: 0.5 }]; T.fresh(); T.inj('steam_line_break', 1); T.adv(2); var o = { hole: T.hole('steam-out'), tee: T.tile('imsgu024ehh') }; F.at = was; T.fresh(); return o; });
  ck('INJECTED the outside steam break past the dump line\'s tee -> PLACE goes red', !!past.hole && !(past.hole.x < past.tee.l), [past.hole, past.tee.l]);
  ck('INJECTED one flow for every size -> SCALE goes red', !okScale(r.scale), r.scale);
  ck('INJECTED the first flow kept -> FLOW NOW goes red', !okFollow(r.follows), r.follows);
  ck('INJECTED steam that ignores the valve -> STOPS goes red', !okMsiv(r.msiv), r.msiv);
  ck('no page error with the flag', A.errs.length === 0, A.errs[0]);
  await A.close();

  // ---- the upright phone: every place again ----
  var P = await open('', { viewport: { width: 393, height: 760 }, isMobile: true, hasTouch: true });
  function phone() {
    var o = { on: RD.PhoneView.active() }, d = function (e) { var a = T.px(e, 0, 0), b = T.px(e, 1, 0); return Math.round(Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI); };
    [['large_loca', 'cold-leg'], ['sgtr', 'tube'], ['rcp_seal_leak', 'seal'], ['steam_line_break_upstream', 'steam-in'], ['steam_line_break', 'steam-out'], ['condenser_air_leak', 'air'], ['cold_water_injection', 'cold-water']].forEach(function (q) {
      T.fresh(); T.inj(q[0], 1, q[1] === 'cold-water' ? { temp_f: 40, flow_gpm: 26.3, boron_ppm: 0 } : undefined); T.adv(2); var e = T.el(q[1]), z = e && e.querySelector('[data-fa="size"]'); o[q[1]] = e && [T.hole(q[1]).x, T.hole(q[1]).y, d(z)]; });
    // along the inside steam line: how far from the generator the hole is, and the wall it is in
    var g = document.querySelector('[data-pipe="pmsgu7y5cn4"]').childNodes[1], n = g.getTotalLength(), h = o['steam-in'], best = [1e9, 0];
    for (var l = 0; h && l <= n; l++) { var q = T.px(g, g.getPointAtLength(l).x, g.getPointAtLength(l).y), w = Math.hypot(q.x - h[0], q.y - h[1]); if (w < best[0]) best = [w, l]; }
    o.line = [best[0], best[1], n];
    var c = [].map.call(document.querySelectorAll('.pv-line'), function (e) { var b = e.getBoundingClientRect(), st = document.querySelector('.pwr-board-stage'), t = st.getBoundingClientRect(); return (b.left + b.width / 2 - t.left) / (t.width / st.offsetWidth); });
    o.charging = c[1]; o.rcp = T.tile('imrobpq4a70'); o.vessel = T.tile('reactorVessel'); o.sg = T.tile('steamGenerator'); o.msiv = T.tile('imrpp99kx2y'); o.wall = T.shell(); o.tee = T.tile('imsgu024ehh'); return o;
  }
  var near = function (a, b, t) { return Math.abs(a - b) <= t; };
  var okIn = function (r) { var h = r['steam-in']; return !!h && r.line[1] >= 3 && r.line[1] < r.line[2] / 2 && near(r.line[0], 5, 0.6) && near(Math.abs(h[2]), 180, 4) && h[0] > r.sg.l && h[0] < r.msiv.l; };
  var okCold = function (r) { var h = r['cold-leg']; return !!h && h[0] > r.vessel.r && h[0] < r.rcp.l && near(h[1], 627, 1.5) && h[2] === 90; };
  var okStream = function (r) { var h = r['cold-water']; return !!h && h[0] > r.vessel.r && h[0] < r.rcp.l && near(h[1], 620, 1.5); };
  r = await P.p.evaluate(phone);
  ck('PHONE is the upright layout', r.on === true);
  ck('PHONE inside steam break: a short way from the generator, in the pipe\'s wall, at right angles to it', okIn(r), [r['steam-in'], r.line]);
  ck('PHONE cold leg break: under the cold leg between pump and vessel', okCold(r), r['cold-leg']);
  ck('PHONE cold water: at the charging line, in the cold leg', okStream(r), [r['cold-water'], r.charging]);
  ck('PHONE outside steam break: between the steam line valve and the tee, clear of the readings below', !!r['steam-out'] && r['steam-out'][0] > r.msiv.r - 1 && r['steam-out'][0] < r.tee.l + 1 && near(r['steam-out'][2], 100, 12), r['steam-out']);
  ck('PHONE tube, seal and air leak: in the generator, at the shaft, on the condenser', r.tube && r.tube[0] > (r.sg.l + r.sg.r) / 2 && r.tube[0] < r.sg.r && r.tube[1] > r.sg.t + 200 && r.tube[1] < r.sg.b && r.seal && near(r.seal[0], (r.rcp.l + r.rcp.r) / 2, 2) && near(r.seal[1], (r.rcp.t + r.rcp.b) / 2, 2) && r.air && okAir({ x: r.air[0], y: r.air[1] }, r.wall), [r.tube, r.seal, r.air, r.wall]);
  r = await P.p.evaluate(function (src) {   // the desktop's places are good ones on the phone too since 1.12, so: steam at 86 % of its pipe, the cold leg break on the charging line, the stream on the steam line
    var at = RD.FailArt.places, a = at['steam-in'].at, b = at['cold-leg'].at, c = RD.FailArt.stream.at;
    at['steam-in'].at = [{ pipe: 'pmsgu7y5cn4', frac: 0.86 }]; at['cold-leg'].at = [{ pipe: 'pms3l178g39', frac: 0.5 }]; RD.FailArt.stream.at = [{ dist: 18, loop: ['pmsgu7y5cn4'] }];
    var o = new Function('return (' + src + ')()')(); at['steam-in'].at = a; at['cold-leg'].at = b; RD.FailArt.stream.at = c; return o;
  }, String(phone));
  ck('INJECTED wrong places on the phone -> steam, cold leg and cold water go red', !okIn(r) && !okCold(r) && !okStream(r), [r['steam-in'], r['cold-leg'], r['cold-water']]);
  ck('no page error on the phone', P.errs.length === 0, P.errs[0]);
  await P.close();

  // ---- Three Mile Island: the same two things ----
  async function tmi(qs) {
    var M = await open(qs, null, BASE.replace('&init=hot_full_power', '')), q = M.p; if (!await q.isVisible('#missionOverlay')) await q.click('#mainMenuBtn');
    await q.click('[data-mmode="accidents"]'); await q.click('[data-mscenario="three_mile_island"]'); await q.waitForSelector('[data-sl-start]'); await q.click('[data-sl-start]');
    if (await q.evaluate(function () { return document.getElementById('playBtn').classList.contains('paused'); })) await q.click('#playBtn');
    await q.waitForFunction(function () { return !document.querySelector('.sl-start'); }, null, { timeout: 15000 }); await q.evaluate(boot);
    var out = await q.evaluate('(function () { T.s().stop(); T.s().attentionStops = false; T.adv(60); (' + String(cutaway).replace(/T\.fresh\(\); o\.seated[\s\S]*$/, 'return VALVE(); }') + ')(); return [VALVE(), RD.FailArt.hide, T.s().assembleSnapshot().active_failures.map(function (f) { return f.id; })]; })()');
    if (process.env.SHOTDIR) await q.screenshot({ path: path.join(process.env.SHOTDIR, 'tmi' + (qs ? '_classic' : '_cutaway') + '.png') });
    out.push(M.errs.length); await M.close(); return out;
  }
  r = await tmi('');
  ck('THREE MILE ISLAND: the valve is drawn open and passing, the word reads CLOSED, nothing is hidden', isOpen(r[0]) && r[0].jet && r[0].word === 'CLOSED' && r[1] === false && r[3] === 0, r);
  r = await tmi('&board=old');
  ck('on the classic board it is drawn as in 1.11: shut, as its word (#943)', r[0].truth === true && isShut(r[0]) && r[0].word === 'CLOSED' && !r[0].jet, r);

  // ---- the Simplified PWR: its pipes and machines by the same rule ----
  var S = await open('', null, BASE.replace('engine=pwr2&board=new&init=hot_full_power', 'engine=pwr_simple&board=new'));
  function simple() {
    var v = RD.__dev.service(); v.stop(); v.attentionStops = false; var B = RD.PwrSimpleBoard, c = function (x) { return JSON.parse(JSON.stringify(x)); };
    for (var i = 0; i < 50; i++) v.advanceCycles(1); var n = v.assembleSnapshot(), svg = function () { return [].map.call(document.querySelectorAll('[data-sb-comp="pressurizer"] [data-role="pzr-water"]'), function (e) { return +e.getAttribute('y'); })[0]; };
    var pipes = function () { return [].map.call(document.querySelectorAll('svg path[stroke], [data-role="flow-marks"]'), function (e) { return e.getAttribute('stroke') + e.getAttribute('fill'); }).join(); };
    B.render(c(n)); var y0 = svg(), p0 = pipes(), t = c(n); t.instruments.pzr_level = 20; t.instruments.thot = 90; t.instruments.steam_flow = 0; B.render(t); var y1 = svg(), p1 = pipes();
    t = c(n); t.true_state.pzr_level_pct = 20; t.true_state.thot_c = 90; B.render(t); return { mounted: B.isMounted(), wrongGauge: [y1 - y0, p1 === p0], plantMoved: [svg() - y0, pipes() !== p0], errs: 0 };
  }
  var okSimple = function (q) { return q.mounted && Math.abs(q.wrongGauge[0]) < 0.01 && q.wrongGauge[1] && q.plantMoved[0] > 50 && q.plantMoved[1]; };
  r = await S.p.evaluate(simple); ck('SIMPLIFIED PWR with ?board=new: a wrong gauge moves no water and no pipe, the plant moves both', okSimple(r) && S.errs.length === 0, r);
  r = await S.p.evaluate('RD.FailArt.on = false; RD.BoardChoice.classic = true; var q = (' + String(simple) + ')(); RD.FailArt.on = true; RD.BoardChoice.classic = false; q'); ck('INJECTED the Simplified drawing on its gauges -> goes red', !okSimple(r), r);
  await S.close();

  // ---- off on the classic board; still under reduced motion ----
  var B = await open('&board=old');
  r = await realDiscs(B.p); ck('CLICK on the classic board a click on a valve works it, by what is drawn there', okOld(r), r);
  ck('INJECTED a board whose click works the valve -> the card board\'s CLICK goes red', !okReal(r));
  r = await B.p.evaluate(function () { var o = []; ['large_loca', 'sgtr', 'steam_line_break', 'condenser_air_leak', 'cold_water_injection'].forEach(function (id) { T.fresh(); T.inj(id, 1, { temp_f: 40, flow_gpm: 26, boron_ppm: 0 }); T.adv(2); o.push(T.count()); }); return [o, document.querySelectorAll('[data-failart-layer],[data-failart-top],#bd-failart-styles').length, RD.FailArt.on]; });
  ck('OFF on the classic board: nothing added to the board', r[0].every(function (n) { return n === 0; }) && r[1] === 0 && r[2] === false, r);
  r = await B.p.evaluate(shrink); ck('CARDS on the older board: the lines about the real drawing are not there', r.low < -31 && r.sg.length > 100 && r.pzr.indexOf(PZR) < 0 && r.porv.indexOf(VLV) < 0 && r.key.indexOf(DISCTXT) < 0, [r.low, r.over, r.end]);
  await B.close();
  var C = await open('', { reducedMotion: 'reduce' });
  r = await C.p.evaluate(function () { T.inj('large_loca', 1); T.adv(2); var g = T.el('cold-leg'); return [T.size('cold-leg'), [].map.call(g.querySelectorAll('.fa-puff,.fa-drop'), function (e) { return getComputedStyle(e).animationName; }), g.querySelector('[data-fa="steam"]').getBoundingClientRect().height]; });
  ck('reduced motion: no animation, the still jet stands', r[0] > 0.8 && r[1].every(function (n) { return n === 'none'; }) && r[2] > 20, r);
  await C.close(); await browser.close();
  console.log('\n' + pass + '/' + (pass + fail) + ' passed'); process.exit(fail ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(1); });
