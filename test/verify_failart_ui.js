/*
 * verify_failart_ui.js — leaks drawn at the hole (ui/diagram/board/pwr_failart.js, `?failart=1`, default off).
 * Owner, 2026-12-25: "They should be in their proper location and scale with severity."
 *
 * In the real page, on the full stack: PLACE (against the pipe, port or machine it belongs to), SIZE follows the flow the
 * ENGINE passes now (read off the engine, not off the field the drawing reads), it STOPS with the flow, a clear and a load,
 * freezes with the board, `RD.FailArt.hide`, and OFF without the flag. INJECTIONS at the end break the drawing three ways
 * and each must turn the named check red.
 * Run: node test/verify_failart_ui.js
 */
'use strict';
var path = require('path');
var BASE = 'file://' + path.join(__dirname, '..', 'ui', 'shell.html') + '?engine=pwr2&init=hot_full_power&dev=1';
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
    count: function () { return document.querySelectorAll('[data-failart]').length; }
  };
  T.paint();
}

(async function () {
  var browser = await require('playwright').chromium.launch({ headless: true, args: ['--mute-audio'] });
  async function open(qs, opt) {
    var c = await browser.newContext(Object.assign({ viewport: { width: 1600, height: 1000 } }, opt || {})), p = await c.newPage(), errs = [];
    p.on('pageerror', function (e) { errs.push(e.message); });
    await p.goto(BASE + qs); await p.waitForSelector('#mainMenuBtn', { state: 'attached' });
    if (await p.isVisible('#missionOverlay')) await p.click('#missionClose');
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
  function msiv() {
    T.fresh(); T.inj('steam_line_break', 0.4); T.adv(2); var a = [T.size('steam-out'), T.eng()._slbKgs];
    T.cmd({ action: 'close_msiv' }); T.adv(20); return { open: a, shut: [T.size('steam-out'), T.eng()._slbKgs], stands: T.s().assembleSnapshot().active_failures.map(function (f) { return f.id; }) };
  }
  var okScale = function (z) { return z[0] >= 0.18 && z[1] > 1.8 * z[0] && z[2] > 1.35 * z[1]; };
  var okFollow = function (r) { return r.late > 0 && Math.abs(r.late / r.early - Math.sqrt(r.ratio)) < 0.08; };
  var okMsiv = function (r) { return r.open[0] > 0.5 && r.open[1] > 50 && r.shut[0] === 0 && r.shut[1] < 0.05 && r.stands.indexOf('steam_line_break') >= 0; };

  var A = await open('&failart=1'), p = A.p, r;

  // ---- place ----
  r = await p.evaluate(function () {
    var o = {};
    function at(id, key) { T.fresh(); T.inj(id, 1); T.adv(2); o[key] = T.hole(key); }
    o.none = T.count();
    at('large_loca', 'cold-leg'); at('sgtr', 'tube'); at('rcp_seal_leak', 'seal'); at('steam_line_break_upstream', 'steam-in'); at('steam_line_break', 'steam-out'); at('condenser_air_leak', 'air');
    o.rcp = T.tile('imrobpq4a70'); o.vessel = T.tile('reactorVessel'); o.msiv = T.tile('imrpp99kx2y'); o.sg = T.tile('steamGenerator'); o.cond = T.tile('condenser'); o.steam = null;
    var svg = document.querySelector('[data-item="steamGenerator"] svg'); o.sheet = T.px(svg, 210, 436); o.leg = T.px(svg, 272, 436);
    return o;
  });
  ck('nothing is drawn on a healthy plant', r.none === 0, r.none);
  ck('PLACE cold leg break: between the vessel and the coolant pump, under the cold leg', r['cold-leg'].x > r.vessel.r && r['cold-leg'].x < r.rcp.l && Math.abs(r['cold-leg'].y - 582) < 3, r['cold-leg']);
  ck('PLACE tube rupture: inside the generator, on the cold leg side, just above the tube sheet', r.tube.x > r.sheet.x + 30 && r.tube.x < r.sg.r && r.tube.y < r.sheet.y && r.sheet.y - r.tube.y < 10 && Math.abs(r.tube.x - r.leg.x) < 5, r.tube);
  ck('PLACE seal leak: at the pump shaft', Math.abs(r.seal.x - (r.rcp.l + r.rcp.r) / 2) < 2 && Math.abs(r.seal.y - (r.rcp.t + r.rcp.b) / 2) < 2, r.seal);
  ck('PLACE inside steam break: between the generator and the steam line valve', r['steam-in'].x > (r.sg.l + r.sg.r) / 2 && r['steam-in'].x < r.msiv.l, r['steam-in']);
  ck('PLACE outside steam break: past the steam line valve', r['steam-out'].x > (r.msiv.l + r.msiv.r) / 2 + 15 && r['steam-out'].x < 1210, r['steam-out']);
  ck('PLACE air leak: on the condenser shell, over the steam space', r.air.x > r.cond.l && r.air.x < r.cond.r && Math.abs(r.air.y - r.cond.t) < 12, r.air);

  // ---- size ----
  r = await p.evaluate(scale); ck('SCALE 5, 40 and 100 % cold leg breaks look plainly different, the smallest shows', okScale(r), r);
  r = await p.evaluate(follows); ck('FLOW NOW: the drawing shrinks as the break dies down, by the root of the flow', okFollow(r), r);
  r = await p.evaluate(msiv); ck('STOPS: closing the steam line valve ends the outside break; the failure still stands', okMsiv(r), r);
  r = await p.evaluate(function () { T.fresh(); T.inj('steam_line_break_upstream', 0.4); T.adv(2); T.cmd({ action: 'close_msiv' }); T.adv(10); return [T.size('steam-in'), T.eng()._slbKgs]; });
  ck('the inside break goes on with the valve shut', r[0] > 0.4 && r[1] > 50, r);
  r = await p.evaluate(function () { var o = []; T.fresh(); T.inj('sgtr', 1); T.adv(2); o.push(T.size('tube')); T.adv(118); o.push(T.size('tube')); return o; });
  ck('a tube leak slows as the pressures come together', r[0] > 0.9 && r[1] < 0.5 && r[1] > 0, r);

  // ---- relief tank ----
  r = await p.evaluate(function () {
    T.fresh(); T.inj('stuck_porv_open', 1); T.adv(1); var armed = T.count(); T.cmd({ action: 'open_porv_manual' }); T.adv(2); T.cmd({ action: 'close_porv' }); T.adv(3);
    var on = T.size('relief'); T.cmd({ action: 'close_block_valve' }); T.adv(20); return { armed: armed, on: on, blocked: T.size('relief'), disc: T.count() };
  });
  ck('relief valve: nothing while armed, a jet in the tank while it passes, nothing behind a shut block valve', r.armed === 0 && r.on > 0.8 && r.blocked === 0, r);
  r = await p.evaluate(function () { T.fresh(); var n = T.s().assembleSnapshot(); n.true_state.prt_disc_ruptured = true; n.true_state.relief_flow_kgs = 1; RD.PwrBoard.render(n); var a = T.size('disc'); n.true_state.relief_flow_kgs = 0; RD.PwrBoard.render(n); return [a, T.size('disc'), !!T.el('disc')]; });
  ck('burst disc: vents what arrives, and stays drawn open when nothing does', r[0] > 0.8 && r[1] === 0 && r[2], r);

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
    RD.PwrBoard.setRunning(true); var a = pose(); await wait(400); var b = pose(); RD.PwrBoard.setRunning(false); await wait(150); var c = pose(); await wait(400); return [a !== b, c === pose()];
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
    T.fresh(); var P = function (id) { return document.querySelector('[data-pipe="' + id + '"]'); }, a = P('pms3yu50gqp'), b = P('pmsgu7y5cn4');
    a.setAttribute('data-pipe', 'pmsgu7y5cn4'); b.setAttribute('data-pipe', 'pms3yu50gqp'); T.inj('large_loca', 1); T.adv(1); o.place = T.hole('cold-leg');
    a.setAttribute('data-pipe', 'pms3yu50gqp'); b.setAttribute('data-pipe', 'pmsgu7y5cn4'); T.fresh(); return o;
  }, [scale, follows, msiv].map(String));
  ck('INJECTED the wrong pipe -> PLACE goes red', Math.abs(r.place.y - 582) > 100, r.place);
  ck('INJECTED one flow for every size -> SCALE goes red', !okScale(r.scale), r.scale);
  ck('INJECTED the first flow kept -> FLOW NOW goes red', !okFollow(r.follows), r.follows);
  ck('INJECTED steam that ignores the valve -> STOPS goes red', !okMsiv(r.msiv), r.msiv);
  ck('no page error with the flag', A.errs.length === 0, A.errs[0]);
  await A.close();

  // ---- off by default; still under reduced motion ----
  var B = await open('');
  r = await B.p.evaluate(function () { var o = []; ['large_loca', 'sgtr', 'steam_line_break', 'condenser_air_leak', 'cold_water_injection'].forEach(function (id) { T.fresh(); T.inj(id, 1, { temp_f: 40, flow_gpm: 26, boron_ppm: 0 }); T.adv(2); o.push(T.count()); }); return [o, document.querySelectorAll('[data-failart-layer],[data-failart-top],#bd-failart-styles').length, RD.FailArt.on]; });
  ck('OFF without the flag: nothing added to the board', r[0].every(function (n) { return n === 0; }) && r[1] === 0 && r[2] === false, r);
  await B.close();
  var C = await open('&failart=1', { reducedMotion: 'reduce' });
  r = await C.p.evaluate(function () { T.inj('large_loca', 1); T.adv(2); var g = T.el('cold-leg'); return [T.size('cold-leg'), [].map.call(g.querySelectorAll('.fa-puff,.fa-drop'), function (e) { return getComputedStyle(e).animationName; }), g.querySelector('[data-fa="steam"]').getBoundingClientRect().height]; });
  ck('reduced motion: no animation, the still jet stands', r[0] > 0.8 && r[1].every(function (n) { return n === 'none'; }) && r[2] > 20, r);
  await C.close(); await browser.close();
  console.log('\n' + pass + '/' + (pass + fail) + ' passed'); process.exit(fail ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(1); });
