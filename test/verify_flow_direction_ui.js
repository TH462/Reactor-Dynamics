/*
 * verify_flow_direction_ui.js: which way every mark in the pipes of the 1.13 desktop board really moves (owner, 2026-12-27: "the flows around the SG in the primary loop are backwards."; "at junctions in pipes try to make a
 * smooth transition so the perpendicular pipes flow naturally flows down the pipe its connected to. the flow should make a graceful curve into the flow of the pipe its connected to."; "just have the pipe drawn over the other pipe").
 *   WAY      two pictures of the page 12 ms of the flow's own clock apart, at six moments: each mark of each pipe, and each wisp of each steam pipe, has moved toward the end the real plant sends it to (TO below); at a mark the head leads and the tail follows.
 *   LOOP     the coolant goes up in the left half of the steam generator and down in the right one, tubes and channel head, along the elbow to the pump and on to the reactor.
 *   JOINTS   where a branch has flow, its marks bend into the main pipe: toward the end its water goes to, from the end it comes from; where it has none, no mark stands in it.
 *   GOVERNOR with the turbine tripped and the steam dump open no steam moves between the dump's branch and the shut governor valve; at power it does (critic, 2026-12-28).
 *   STEAM BEFORE THE MAIN STEAM VALVE  with the safety valve, the relief to air or nothing open, no steam runs into the shut end of the header (critic, 2026-12-28).
 *   DRAWN    a pipe that crosses another is drawn over it and the one behind is whole; the branches on the cold leg stand evenly; the condenser's neck is short.
 *   ROUND VALVES  the five valves the player opens and shuts (owner, 2026-12-28, ruling 159): one size; a real press on the auxiliary feed valve opens the tab with its key, as on every part of this board; shut, its disc turns across the pipe, opened, back.
 * The plant is stepped into each state through its own commands. Each rule is proved on a board with the defect put in (INJECTED).
 * Run: node test/verify_flow_direction_ui.js [--list]
 */
'use strict';
var path = require('path'), fs = require('fs'), URL = 'file://' + path.join(__dirname, '..', 'ui', 'shell.html') + '?engine=pwr2&dev=1&board=new&init=', pass = 0, fail = 0, LIST = process.argv.indexOf('--list') > 0;
function ck(n, ok, d) { ok ? pass++ : fail++; console.log((ok ? 'PASS' : 'FAIL') + '  ' + n + (d != null ? '   (' + JSON.stringify(d).slice(0, 1200) + ')' : '')); }

/* The true way of each pipe on this board (ui/board_layout.js): 1 from its first end to its second, -1 back. The surge line goes both ways: it is read against the plant's own flow in it. */
var TO = { pvHotSg: -1, pms2ktjq4ma: -1, pms2ktktnan: -1, pms2kovvgnh: 1, pms2kozvu94: 1, pms2kp1148p: 1, pmColdSpray: 1, pms3yu3x86i: 1, pms3x37ze9p: 1, pms3yu50gqp: 1,
  pms3ytzwwqw: -1, pms3x3czo4r: 1, pms3l053p3x: 1, pms3l178g39: 1, pvChgCold: 1, pvLetHot: 1, pvFwCold: 1, pms3x29yoq0: 1, pms3x28fhhm: 1, pms3l18h7og: -1, pvMake: 1, pvAcid: 1, pms3x1rbkod: 1, pvSiOut: 1, pms3ytv6lm2: 1, pvRhr: 1, pvRhrBack: 1,
  pmsgu7y5cn4: 1, pmsgu7yzs7q: 1, pmsgu7mar1c: 1, pmsgu156z57: 1, pmrr499yfkb: 1, pmsgu16h63l: 1, pmrr0u9nib3: 1, pms2ihy5skm: 1, pmrr0uryodr: 1, pmrr0ustj2z: 1, pms31qm4iqh: 1, pms31qjbqhy: 1, pms31ro0qi0: 1, pms3kx59u4x: 1,
  pms3l83etan: -1, pms3l89l83h: 1, pms3tcop5ni: -1, pms3tda86bw: -1, pms3tdwi5n9: 1, pmSafetyDisch: 1, pvToSafe: 1, pvToAir: 1 };
/* branch: [the tee, its main pipe's piece on the side of its run a, on the side of b] */
var TEE = { pms2kupl3b2: ['ims2kt7fu64', 'pms2ktjq4ma', 'pvHotSg'] };

async function drive(J) {
  var s = RD.__dev.service(), i; s.stop(); s.attentionStops = false;
  function go(t) { var e = s.simTime + t; s.timeAcceleration = 1; while (s.simTime < e) { s.advanceCycles(1); if (++go.n % 10 === 0) RD.BoardSystems.stateOf('makeup', s.assembleSnapshot()); } } go.n = 0;
  for (i = 0; i < J.length; i++) typeof J[i] === 'number' ? go(J[i]) : J[i].until ? (function (k) { for (var t = 0; t < 120 && !s.assembleSnapshot().instruments[k]; t++) go(0.5); })(J[i].until) : J[i].show ? 0 : s.handleCommand(J[i]);
  go(1); window.SURGE = s.assembleSnapshot().true_state.pzr_surge_kgs;   /* the plant's own flow in the surge line; the level's rate has the other sign with the relief valve open */
  var n = s._assembleWithInstructor(), q0 = n.instruments; n.metadata.running = true; window.HOW = { safe: q0.sg_safety_open === true, msiv: !!q0.msiv_open, adv: q0.adv_valve || 0, dump: q0.steam_dump_valve || 0, gov: q0.governor_valve || 0 }; J.forEach(function (q) { if (q.show) { Object.assign(n.instruments, q.show); Object.assign(n.true_state, q.show); } }); s._broadcast(n);
  if (J.some(function (q) { return q.show; })) for (i = 0; i < 40; i++) { n = JSON.parse(JSON.stringify(n)); n.metadata.sim_time += 2; s._broadcast(n); }   /* the drawn readings are damped */
  await new Promise(function (d) { setTimeout(d, 600); }); for (i = 0; i < 40; i++) StdPipe._advanceClock(250);   /* a flow that has stopped glides to a halt first */
}
/* in the page: every mark, where it moves; the branches of the tees */
function look(TO) {
  var S = window.StdPipe, st = document.querySelector('.pwr-board-stage:not(.pp-col)'), r0 = st.getBoundingClientRect(), z = r0.width / st.offsetWidth, bad = [], sg = [], ran = {};
  function X(m, q) { return [(m.a * q[0] + m.c * q[1] + m.e - r0.left) / z, (m.b * q[0] + m.d * q[1] + m.f - r0.top) / z]; }
  function shown(e) { for (var q = e; q && q !== st; q = q.parentElement) { var c = getComputedStyle(q); if (c.display === 'none' || c.visibility === 'hidden') return false; } return true; }
  function owner(e) { var p = e.closest('[data-pipe]') || e.closest('[data-item]'); return p ? p.getAttribute('data-pipe') || p.getAttribute('data-item') : ''; }
  function pts(e) { return e.getAttribute('points').trim().split(/\s+/).map(function (q) { return q.split(',').map(Number); }); }
  function read() {
    var M = new Map();
    [].forEach.call(st.querySelectorAll('path[data-role="flow-marks"], [data-role="sg-streams"] path'), function (e) {
      if (!shown(e)) return; var m = e.getScreenCTM(), L = [];
      (e.getAttribute('d') || '').split('Z').forEach(function (s) {
        var P = s.replace('M', '').split('L').map(function (q) { return q.trim().split(/[ ,]+/).map(Number); }), n = P.length / 2, a = P[0], b = P[P.length - 1]; if (P.length < 8) return;
        var C = []; for (var i = 0; i < n; i++) C.push(X(m, [(P[i][0] + P[P.length - 1 - i][0]) / 2, (P[i][1] + P[P.length - 1 - i][1]) / 2])); L.push({ tip: C[0], back: C[Math.min(3, C.length - 1)], whole: Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.05 && Math.hypot(P[3][0] - P[P.length - 4][0], P[3][1] - P[P.length - 4][1]) > 0.5, C: C });
      }); M.set(e, L);
    });
    [].forEach.call(st.querySelectorAll('[data-pipe] polyline[stroke-dasharray]'), function (e) { if (!e.hasAttribute('data-dash-cyc') && shown(e)) M.set(e, parseFloat(e.getAttribute('stroke-dashoffset'))); }); return M;
  }
  function along(id, p, v) {   // how far v goes along the pipe id at p, first end to second
    var best = 1e9, o = 0; [].forEach.call(st.querySelectorAll('[data-pipe="' + id + '"]'), function (g) { var Q = pts(g.querySelector('polyline')); for (var i = 1; i < Q.length; i++) { var a = Q[i - 1], b = Q[i], x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y); if (!l) continue; var t = Math.max(0, Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / l / l)), d = Math.hypot(p[0] - a[0] - t * x, p[1] - a[1] - t * y); if (d < best) { best = d; o = (v[0] * x + v[1] * y) / l; } } }); return o;
  }
  var A, B, SG = RD.BoardLayout.build(RD.BoardLayout.NOW, RD.BoardCards.state().small).at.steamGenerator, mid = SG.x + 83.3, foot = SG.y + 252, half = { up: 0, down: 0, wrong: [] };
  /* six moments of the pattern, because a short pipe has a whole mark in it only now and then */
  for (var turn = 0; turn < 6; turn++) { S._advanceClock(300); S._writeDashes(); A = read(); S._advanceClock(12); S._writeDashes(); B = read(); A.forEach(one); }
  function one(L, e) {
    var N = B.get(e), id = owner(e); if (N == null) return;
    if (typeof L === 'number') {   // steam: a line of dashes; a falling offset runs along its points
      var d = N - L; d -= 100 * Math.round(d / 100); if (Math.abs(d) < 0.01) return; var Q = pts(e), k = Math.floor(Q.length / 2), v = [(Q[k][0] - Q[k - 1][0]) * -d, (Q[k][1] - Q[k - 1][1]) * -d], w = Math.sign(along(id, Q[k], v)); (ran[id] = ran[id] || { p: 0, m: 0 })[w > 0 ? 'p' : 'm']++; return;
    }
    L.forEach(function (m) {
      if (!m.whole || L.some(function (o) { return o !== m && Math.hypot(o.tip[0] - m.tip[0], o.tip[1] - m.tip[1]) < 2; })) return;   /* two on one spot, where two tubes' streams meet: which is which cannot be told */ var q = null, n = 6; N.forEach(function (o) { if (!o.whole) return; var d = Math.hypot(o.tip[0] - m.tip[0], o.tip[1] - m.tip[1]); if (d < n) { n = d; q = o; } }); if (!q || n < 0.02) return;
      var v = [q.tip[0] - m.tip[0], q.tip[1] - m.tip[1]]; if (v[0] * (m.tip[0] - m.back[0]) + v[1] * (m.tip[1] - m.back[1]) <= 0) (id === 'steamGenerator' ? sg : bad).push(id + ': the tail leads at ' + m.tip.map(Math.round));
      if (id in TO || id === 'pms2kupl3b2') (ran[id] = ran[id] || { p: 0, m: 0 })[along(id, m.tip, v) > 0 ? 'p' : 'm']++;
      if (id === 'steamGenerator' && Math.abs(v[1]) > 0.4 * n) { var up = v[1] < 0, left = m.tip[0] < mid; if (up === left) half[up ? 'up' : 'down']++; else if (!left || m.tip[1] < SG.p['hot-in'][1]) half.wrong.push(m.tip.map(Math.round).join()); }   // the way in dips to the bottom of the bowl before it rises
    });
  }
  if (sg.length > 3) bad = bad.concat(sg);   // where two tubes' streams run into one, a mark can be taken for its neighbour
  /* the branches: does a mark in the tee bend, and to which side */
  var bends = {}; [].forEach.call(st.querySelectorAll('[data-item]'), function (t) {
    var id = t.getAttribute('data-item'), it = (RD.BoardLayout.build(RD.BoardLayout.NOW, RD.BoardCards.state().small).items.filter(function (q) { return q[0] === id; })[0] || [])[1]; if (!it || !it.teeOrient) return;
    var c = [it.left + it.width / 2, it.top + it.height / 2], up = /up|down/.test(it.teeOrient), s = { up: -1, down: 1, left: -1 }[it.teeOrient], o = null;
    [].forEach.call(t.querySelectorAll('path[data-role="flow-marks"]'), function (e) { if (!shown(e)) return; var L = A.get(e) || []; L.forEach(function (m) { m.C.forEach(function (p) { var x = up ? p[0] - c[0] : p[1] - c[1], y = (up ? p[1] - c[1] : p[0] - c[0]) * s; if (y > 5) (o = o || { n: 0, side: 0 }).n++; }); }); });
    var L0 = [].filter.call(t.querySelectorAll('polyline[data-dash-cyc]'), function (e) { var Q = pts(e); return Q.length > 6; })[0]; if (L0) { var Q = pts(L0).map(function (q) { return X(L0.getScreenCTM(), q); }), far = 0; Q.forEach(function (p) { var x = up ? p[0] - c[0] : p[1] - c[1]; if (Math.abs(x) > Math.abs(far)) far = x; }); bends[id] = Math.sign(far); } else if (o) bends[id] = 0;
  });
  return { bad: bad, ran: ran, half: half, bends: bends, surge: window.SURGE, how: window.HOW };
}
/* the way every pipe ran against the truth, and which pipes had to run in this state */
function judge(o, must) {
  var out = o.bad.slice(); Object.keys(o.ran).forEach(function (id) { var r = o.ran[id]; if (r.p && r.m) out.push(id + ' runs both ways'); else if (TO[id] && Math.sign(r.p - r.m) !== TO[id]) out.push(id + ' runs backwards'); });
  var u = o.ran.pms2kupl3b2; if (u && !o.broken && Math.sign(u.p - u.m) !== Math.sign(o.surge)) out.push('the surge line runs ' + (u.p > u.m ? 'up' : 'down') + ' while the surge is ' + o.surge + ' kg/s');
  must.forEach(function (id) { if (!o.ran[id]) out.push(id + ' stands'); }); return out;
}
var LOOP = ['pvHotSg', 'pms2ktktnan', 'pms3yu3x86i', 'pms3x37ze9p'], STEAM = ['pmsgu7y5cn4', 'pmsgu7mar1c'], SECOND = ['pms31qm4iqh', 'pms31qjbqhy', 'pmrr0ustj2z', 'pms3l83etan'] /* pmrr0uryodr, condensate pump to polisher, is 1 unit long since 2026-12-28: a joint, no mark fits in it */, CHG = ['pms3l178g39', 'pvChgCold', 'pms3x29yoq0', 'pvLetHot', 'pms3l18h7og'];
/* tees: [branch pipe's tee, to which side its marks bend: 1 right or down, -1 left or up] */
var STATES = [
  ['full power, boric acid going in', 'hot_full_power', [{ action: 'set_boron_adjust', rate: 0.05 }, 20], LOOP.concat(STEAM, SECOND, CHG, ['pvMake', 'pvAcid', 'pmsgu7yzs7q', 'pvToSafe']), { ims2k1rhzh3: -1, ims2k3q7ehq: 1, ims3x01kvp4: -1, pvAcidTee: -1 }],
  ['spray by hand', 'hot_full_power', [{ action: 'set_spray', pct: 100 }, 20], LOOP.concat(['pms3ytzwwqw']), { bdSprayTee: 1 }],
  ['turbine tripped: steam dump and auxiliary feed', 'hot_full_power', [{ action: 'trip_turbine' }, 25], LOOP.concat(['pmsgu16h63l', 'pmrr0u9nib3']), { imsgu024ehh: -1 }],
  ['load cut from 100 to 50 MW: water into the pressurizer', 'hot_full_power', [{ action: 'set_load_rate', mwe_per_min: 200 }, { action: 'set_load_target', mwe: 50 }, 20], LOOP.concat(['pms2kupl3b2']), { ims2kt7fu64: -1 }],
  ['relief valve open; auxiliary feed and accumulator shown running', 'hot_full_power', [{ action: 'trip_turbine' }, { action: 'open_porv_manual' }, 45, { show: { afw_active: true, afw_flow: 0.33, afw_flow_normalized: 0.33, afw_motor_pump_turning: true, accumulators_discharging: true, accumulator_flow: 0.5, accumulator_flow_normalized: 0.5 } }], ['pms3tcop5ni', 'pms3tda86bw', 'pms3tdwi5n9', 'pms31ro0qi0', 'pms3kx59u4x', 'pms3x3czo4r', 'pms3l053p3x', 'pms2kupl3b2'], { ims31q71cmu: -1, ims3x2n4o2p: -1 }],
  ['large break: accumulator and injection', 'hot_full_power', [{ action: 'inject_failure', failure_id: 'large_loca', severity: 1 }, 20], ['pms2kupl3b2'], { ims2kt7fu64: 1, ims3yt5oyp8: -1 }],
  ['cooldown system alone', 'cold_shutdown', [5], ['pvRhr', 'pvRhrBack', 'pms3ytv6lm2', 'pms2ktktnan'], { pvRhrTee: -1, ims3yt5oyp8: -1, pvRhrRet: -1 }]
];
/* nothing leaves through the main steam valve: which of the two pieces before it runs. [name, start, what is done, the pieces that must run, how the plant must stand] */
var SHUT = [
  ['safety valve open, main steam valve shut', 'hot_full_power', [{ action: 'close_msiv' }, { until: 'sg_safety_open' }], ['pvToSafe'], { safe: true, msiv: false }],
  ['only the relief to air open, main steam valve shut', 'hot_zero_power', [{ action: 'close_msiv' }, { action: 'set_adv', mode: 'manual', pct: 30 }, 10], [], { safe: false, msiv: false, adv: true }],
  ['blackout, dump and governor shut', 'hot_full_power', [{ action: 'inject_failure', failure_id: 'station_blackout', severity: 1 }, 240], null, { shut: true }],
  ['steam line broken before the valve, all it leads to shut', 'hot_full_power', [{ action: 'inject_failure', failure_id: 'steam_line_break_upstream', severity: 1 }, 60], [], { safe: false, msiv: false, still: true }]
];
function stands(o, c) {
  var h = o.how, w = c[4], out = []; if (w.safe != null && h.safe !== w.safe || w.msiv != null && h.msiv !== w.msiv || w.adv && !(h.adv > 2) || w.still && h.adv > 0.5 || w.shut && (h.dump > 0.5 || h.gov > 0.5)) out.push('the plant is not in this state');
  var air = h.adv > 2, must = (h.safe ? ['pvToSafe'] : []).concat(air ? ['pvToAir'] : [], h.safe || air ? ['pmsgu7y5cn4'] : []); /* from the steam generator to the first branch only what a branch takes; a break in that piece takes its steam before it (critic, 2026-12-28) */ ['pmsgu7yzs7q', 'pvToSafe', 'pvToAir', 'pmsgu7y5cn4'].forEach(function (i) { if (!!o.ran[i] !== (must.indexOf(i) >= 0)) out.push(i + (o.ran[i] ? ' runs' : ' stands')); }); return out;
}
async function main() {
  var b = await require('playwright').chromium.launch({ headless: true, args: ['--mute-audio'] });
  async function run(c, fix) {
    var p = await b.newPage({ viewport: { width: 1863, height: 998 } }), hit = !fix; if (fix) await p.route('**/' + fix[0].split('/').pop() + '*', function (r) { var u = fs.readFileSync(path.join(__dirname, '..', 'ui', fix[0]), 'utf8'), w = u.replace(fix[1], function () { hit = true; return fix[2]; }); r.fulfill({ body: w, contentType: 'text/javascript' }); });
    await p.goto(URL + c[1]); await p.waitForSelector('#mainMenuBtn', { state: 'attached' }); if (await p.isVisible('#missionOverlay')) await p.click('#missionClose'); await p.waitForTimeout(900); await p.evaluate(drive, c[2]); var o = await p.evaluate(look, TO); o.hit = hit; o.broken = /large_loca/.test(JSON.stringify(c[2]));   /* with the loop broken open the gauge swings from second to second */ o.drawn = await p.evaluate(drawn); o.water = await p.evaluate(water); await p.close(); return o;
  }
  var first = null, seen = {}, wet = {};
  for (var c of STATES) {
    var o = await run(c); if (!first) first = o; seen[c[0]] = o.ran; wet[c[0]] = o; if (LIST) console.log(c[0], JSON.stringify(o.ran), JSON.stringify(o.bends), JSON.stringify(o.half)); var w = judge(o, c[3]); ck('WAY, ' + c[0] + ': every mark in ' + Object.keys(o.ran).length + ' pipes moves the way the water goes, its tail behind it', !w.length, w.length ? w : null);
    var j = Object.keys(c[4]).filter(function (t) { return o.bends[t] !== c[4][t]; }); if (Object.keys(c[4]).length) ck('JOINTS, ' + c[0] + ': the marks of ' + Object.keys(c[4]).length + ' branches bend the way the main pipe runs', !j.length, j.length ? [j, o.bends] : null);
  }
  var by = wet[STATES[1][0]], idle = wet[STATES[6][0]]; ck('FEED: below the ring its marks go down into the water at power, and there are none on a cooled-down plant that is not fed', feedDown(first) && !(idle.water.feed[0] + idle.water.feed[1]), [first.water, idle.water]);
  ck('SPRAY: drawn only while water arrives, and it ends at the surface', !first.water.spray && sprayOk(by), [first.water, by.water]);
  ck('LOOP: up in the left half of the steam generator, down in the right half', loopOk(first), first.half);
  var q2 = seen[STATES[2][0]]; ck('GOVERNOR: steam runs to it at power, and stands there with the turbine tripped while the dump takes it all', !!first.ran.pmsgu156z57 && !q2.pmsgu156z57 && !!q2.pmsgu7mar1c, [first.ran.pmsgu156z57, q2.pmsgu156z57 || 0, q2.pmsgu7mar1c]);
  for (var h of SHUT) { var y = await run(h), n = stands(y, h); if (LIST) console.log(h[0], JSON.stringify(y.how), Object.keys(y.ran).filter(function (i) { return /msgu|pvToSafe/.test(i); }).join()); ck('STEAM BEFORE THE MAIN STEAM VALVE, ' + h[0] + ': no mark runs into it; up to the safety valve only while that blows', !n.length, n.length ? [n, y.how] : null); }
  ck('STANDING BRANCHES: no mark in the injection, cooldown, spray, dump and auxiliary feed branches while they stand', still(first), first.bends);
  Object.keys(DRAWN).forEach(function (k) { ck(DRAWN[k][0], DRAWN[k][1](first.drawn), first.drawn[k]); });
  for (h of SHUT) { y = await run(h, OLD); n = stands(y, h); ck('INJECTED the marks of the whole steam header, ' + h[0] + ': seen', y.hit && ['pmsgu7yzs7q'].concat(h[3] && !h[3].length ? ['pvToSafe'] : []).every(function (i) { return n.indexOf(i + ' runs') >= 0; }), y.hit ? n : 'the text to change is not there'); }
  y = await run(SHUT[0], ['board_systems.js', 'id === TO_SAFE && lifts(s)', 'false']); ck('INJECTED no steam toward the open safety valve: seen', y.hit && stands(y, SHUT[0]).indexOf('pvToSafe stands') >= 0, y.hit ? null : 'the text to change is not there');
  y = await run(SHUT[3], ['board_systems.js', 'active: !!g.active && (', 'active: !!g.active || (']); ck('INJECTED steam past the break into the shut branches: seen', y.hit && stands(y, SHUT[3]).indexOf('pmsgu7y5cn4 runs') >= 0, y.hit ? y.how : 'the text to change is not there');
  y = await run(SHUT[1], ['board_systems.js', 'active: !!a.flowing, speed', 'active: false, speed']); ck('INJECTED no steam toward the open relief to air: seen', y.hit && stands(y, SHUT[1]).indexOf('pvToAir stands') >= 0, y.hit ? y.how : 'the text to change is not there');
  for (var q of INJ) { var x = await run(STATES[q[1]], q[2]); ck('INJECTED ' + q[0] + ': seen', x.hit && q[3](x), x.hit ? null : 'the text to change is not in ' + q[2][0]); }
  var v = await valves(b); ck('ROUND VALVES: five of one size, each disc along its pipe when open and across it when shut; a press on one opens the tab of its key; shut the auxiliary feed valve turns across, opened it turns back', valvesOk(v), v);
  v = await valves(b, "(90 * (1 - f)).toFixed(1)", "(0 * (1 - f)).toFixed(1)"); ck('INJECTED a disc that does not turn: seen', v.hit && !valvesOk(v), v.hit ? null : 'the text to change is not there');
  await b.close(); console.log(pass + ' passed, ' + fail + ' failed, ' + (pass + fail) + ' checks'); process.exit(fail ? 1 : 0);
}
/* the round valves on the page. how: 'along' or 'across' its pipe, from the disc's own box; the valves are read where they stand, the press goes through the mouse, the stroke through the command its key sends */
async function valves(b, from, to) {
  var p = await b.newPage({ viewport: { width: 1366, height: 768 } }), hit = false;
  if (from) await p.route(/comp_steam_valves\.js/, function (q) { var t = fs.readFileSync(path.join(__dirname, '..', 'ui', 'diagram', 'board', 'components', 'comp_steam_valves.js'), 'utf8'), n = t.replace(from, to); hit = n !== t; return q.fulfill({ body: n, contentType: 'text/javascript' }); });
  await p.goto(URL + 'hot_full_power'); await p.waitForFunction(function () { return window.RD && RD.__dev && document.querySelector('[data-item="imrpp2g2m8k"] [data-valve]'); }); await p.evaluate(function () { document.getElementById('missionClose') && document.getElementById('missionClose').click(); RD.__dev.service().stop(); }); await p.waitForTimeout(600);
  var look = function () { return p.evaluate(function () { var st = document.querySelector('.pwr-board-stage:not(.pp-col)'), z = st.getBoundingClientRect().width / st.offsetWidth, o = {};
    ['imrppb3kuav', 'imrppxt2aqd', 'imrpp2g2m8k', 'pvRhrValve', 'imrpp99kx2y'].forEach(function (i) { var e = document.querySelector('[data-item="' + i + '"] [data-valve="round"]'); if (!e) { o[i] = 'none'; return; } var d = e.querySelector('[data-role="rv-disc"] path').getBoundingClientRect(), g = [].filter.call(e.querySelectorAll('circle'), function (c) { return /url/.test(c.getAttribute('fill')); })[0].getBoundingClientRect(), up = e.querySelector('[data-port="a"]').getAttribute('data-dir') === 'up';
      o[i] = ((d.height > 3 * d.width) === up && (d.width > 3 * d.height) !== up ? 'along' : 'across') + ' ' + Math.round(g.width / z); }); return o; }); };
  var set = async function (open) { await p.evaluate(function (open) { var s = RD.__dev.service(); s.handleCommand({ action: 'set_afw_block', open: open }); var e = s.simTime + 1; while (s.simTime < e) s.advanceCycles(1); var n = s._assembleWithInstructor(); n.metadata.running = true; RD.PwrBoard.render(n); }, open); await p.waitForTimeout(700); return (await look()).imrpp2g2m8k; };
  var o = { hit: hit, first: await look() }, r = await p.evaluate(function () { var r = document.querySelector('[data-item="imrpp2g2m8k"]').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }), was = await p.evaluate(function () { return RD.BoardCards.state().open; });
  await p.mouse.click(r[0], r[1]); await p.waitForTimeout(300); o.tab = await p.evaluate(function (was) { var q = RD.BoardCards.state(); return [was, q.open, q.mark].join(); }, was); o.shut = await set(false); o.open = await set(true); await p.close(); return o;
}
/* the auxiliary feed valve's key stands on Secondary since the tabs go by system (2026-12-29); before, this asked for the Safety tab */
function valvesOk(o) { var f = o.first; return ['imrppb3kuav', 'imrppxt2aqd', 'imrpp2g2m8k', 'imrpp99kx2y'].every(function (i) { return f[i] === 'along 28'; }) && f.pvRhrValve === 'across 28' && o.shut === 'across 28' && o.open === 'along 28' && /^(?!steam,).*,steam,afwv$/.test(o.tab); }
function loopOk(o) { return o.half.up >= 2 && o.half.down >= 2 && !o.half.wrong.length; }
function still(o) { return ['ims3yt5oyp8', 'pvRhrTee', 'ims3x2n4o2p', 'bdSprayTee', 'imsgu024ehh', 'ims31q71cmu'].every(function (t) { return !(t in o.bends); }); }
/* in the page: the feed water below the ring, and the pressurizer spray (owner, 2026-12-28). feed [marks going down, up], spray: shown, and how far its lowest drop comes to the surface */
function water() {
  var S = window.StdPipe, F = document.querySelector('[data-item="steamGenerator"] [data-role="sg-feed-marks"]'), P = document.querySelector('[data-item="pressurizer"] [data-role="pzr-spray"]'), d = 0, u = 0, low = 0;
  function tips() { return F.style.display === 'none' ? [] : F.querySelector('path').getAttribute('d').split('M').slice(1).map(function (q) { return q.split(/[ L]/).slice(0, 2).map(Number); }).filter(function (q) { return q[1] > 272; }); }
  for (var i = 0; i < 40; i++) { var A = tips(); S._advanceClock(12); S._writeDashes(); tips().forEach(function (b) { var n = A.filter(function (a) { return Math.hypot(a[0] - b[0], a[1] - b[1]) < 3; })[0]; if (n && n[1] !== b[1]) b[1] > n[1] ? d++ : u++; }); S._advanceClock(60); S._writeDashes(); if (P.style.display !== 'none') (P.querySelector('path').getAttribute('d').match(/-?[\d.]+ -?[\d.]+/g) || []).forEach(function (q) { low = Math.max(low, +q.split(' ')[1]); }); }
  return { feed: [d, u], spray: P.style.display !== 'none', off: +(low - +document.querySelector('[data-role="pzr-water"]').getAttribute('y')).toFixed(1) };
}
function feedDown(o) { return o.water.feed[0] > 10 && o.water.feed[0] > 9 * o.water.feed[1]; }
function sprayOk(o) { return o.water.spray && Math.abs(o.water.off) < 2; }
/* in the page: crossings, spacing, neck */
function drawn() {
  var st = document.querySelector('.pwr-board-stage:not(.pp-col)'), z = st.getBoundingClientRect().width / st.offsetWidth, G = [].slice.call(st.querySelectorAll('[data-pipe]')), S = [], cross = [];
  G.forEach(function (g, k) { var c = g.querySelector('polyline'), p = c.getAttribute('points').trim().split(/\s+/).map(function (q) { return q.split(',').map(Number); }); p = p.filter(function (q, i) { var a = p[i - 1], b = p[i + 1]; return !a || !b || Math.abs((q[0] - a[0]) * (b[1] - a[1]) - (q[1] - a[1]) * (b[0] - a[0])) > 0.5; }); for (var i = 1; i < p.length; i++) S.push({ g: g, k: k, a: p[i - 1], b: p[i], w: +c.getAttribute('stroke-width'), v: Math.abs(p[i][0] - p[i - 1][0]) < 0.5, h: Math.abs(p[i][1] - p[i - 1][1]) < 0.5 }); });
  S.forEach(function (f) { if (!f.v) return; S.forEach(function (b) { if (!b.h || b.g === f.g) return; var x = f.a[0], y = b.a[1]; if (y < Math.min(f.a[1], f.b[1]) + 9 || y > Math.max(f.a[1], f.b[1]) - 9 || x < Math.min(b.a[0], b.b[0]) || x > Math.max(b.a[0], b.b[0])) return;
    /* what is painted just beside the pipe in front: only the two pipes, nothing laid between them */
    var other = [].filter.call(st.querySelectorAll('svg rect, svg path, svg polyline'), function (e) { if (f.g.contains(e) || b.g.contains(e) || e.closest('[data-item], .cc-backs, .cc-leads, .cc-marks, defs')) return false; var r = e.getBoundingClientRect(), s = st.getBoundingClientRect(), px = s.left + (x - f.w / 2 - 2) * z, py = s.top + y * z; return r.width && px > r.left && px < r.right && py > r.top && py < r.bottom && (r.width < 40 * z || r.height < 40 * z) && getComputedStyle(e).display !== 'none' && !e.closest('[data-pipe]'); });
    cross.push([f.g.getAttribute('data-pipe'), b.g.getAttribute('data-pipe'), !!(b.g.compareDocumentPosition(f.g) & 4) === f.w < b.w, other.length]); }); });
  var A = RD.BoardLayout.build(RD.BoardLayout.NOW, RD.BoardCards.state().small), X = ['pvRhrTee', 'ims3yt5oyp8', 'ims2k1rhzh3'].map(function (i) { return A.at[i].x + 8; }).concat(A.at.imrobpq4a70.p.discharge[0]), n = st.querySelector('[data-role="condenser-neck"]').getBoundingClientRect(), shell = A.at.condenser;
  return { cross: cross, space: X.slice(1).map(function (x, i) { return +(x - X[i]).toFixed(1); }), neck: +(n.height / z).toFixed(1) };
}
var DRAWN = { cross: ['CROSSINGS: the spray line and the cooldown line are drawn over the main pipes, and nothing breaks the pipe behind', function (o) { return o.cross.length >= 2 && ['pms3ytzwwqw', 'pvRhr'].every(function (i) { return o.cross.some(function (q) { return q[0] === i; }); }) && o.cross.every(function (q) { return q[2] && !q[3]; }); }],
  space: ['SPACING on the cold leg: cooldown line, injection, charging and pump stand 24 px apart or more, within 2 px of each other', function (o) { return Math.min.apply(0, o.space) >= 24 && Math.max.apply(0, o.space) - Math.min.apply(0, o.space) <= 2; }], neck: ['NECK: the condenser\u2019s neck is 36 px or less from casing to tubes; it was about 70', function (o) { return o.neck > 15 && o.neck <= 36; }] };
var OLD = ['board_systems.js', "active: past || id === TO_SAFE && lifts(s)", 'active: m.active || id === TO_SAFE && lifts(s)'];
var L = 'board_layout.js', T = 'diagram/board/components/comp_tee.js';
var INJ = [
  ['feed water that climbs out of the steam generator', 0, ['diagram/board/components/comp_steam_generator.js', 'StdPipe.comets(l, head + l.off,', 'StdPipe.comets(l, -head + l.off,'], function (o) { return !feedDown(o); }],
  ['a spray that is told no flow', 1, ['diagram/board/pwr_board_wiring.js', 'sprayFlow: c.spray_valve_pct,', 'sprayFlow: 0,'], function (o) { return !sprayOk(o); }],
  ['the surge line drawn against its flow', 4, ['diagram/board/pwr_board_wiring.js', 'ts.pzr_surge_kgs * SURGE_KG', '-ts.pzr_surge_kgs * SURGE_KG'], function (o) { return judge(o, ['pms2kupl3b2']).some(function (t) { return /^the surge line runs down|^pms2kupl3b2 stands/.test(t); }); }],   // the pipe is short: running down it may hold no whole mark at the six moments
  ['the hot leg at the steam generator drawn from its other end (as it was)', 0, ['phone_layout.js', ' pvHotSg: 1,', ''], function (o) { return judge(o, []).indexOf('pvHotSg runs backwards') >= 0 && !loopOk(o); }],
  ['tails that point ahead', 0, ['diagram/board/std_pipe.js', 'var s = h - way * st[i][0]', 'var s = h + way * st[i][0]'], function (o) { return o.bad.length > 5; }],
  ['branches that bend against the flow', 0, [T, 'heading(q) === -w) to = q', 'heading(q) === w) to = q'], function (o) { return o.bends.ims2k1rhzh3 === 1; }],
  ['branches that run straight in', 6, [T, 'if (!CURVE) return;', 'return;'], function (o) { return o.bends.pvRhrTee !== -1; }],
  ['steam up to the shut governor valve', 2, ['board_systems.js', 'b.active && toTurbine(s)', 'b.active'], function (o) { return !!o.ran.pmsgu156z57; }],
  ['the feed line backwards', 0, ['phone_layout.js', 'pms3l83etan: 1 }', 'pms3l83etan: 1, pms31qjbqhy: 1 }'], function (o) { return judge(o, []).indexOf('pms31qjbqhy runs backwards') >= 0; }],
  ['the branches crowded', 0, [L, 'chg: 925', 'chg: 908'], function (o) { return !DRAWN.space[1](o.drawn); }], ['the tall neck', 0, [L, 'UP = 48', 'UP = 0'], function (o) { return !DRAWN.neck[1](o.drawn); }],
  ['the small pipes behind the main ones', 0, ['diagram/board/pwr_board.js', "underSvg.appendChild(el);\n      var part", "size === 'small' ? underSvg.insertBefore(el, underSvg.firstChild) : underSvg.appendChild(el);\n      var part"], function (o) { return !DRAWN.cross[1](o.drawn); }]];
main().catch(function (e) { console.error(e); process.exit(1); });
