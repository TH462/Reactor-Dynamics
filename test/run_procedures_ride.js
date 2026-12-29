/* run_procedures_ride.js: the time warp the Procedures tab gives for the long wait of Start the reactor, step 12, ridden on the full stack by a player who looks up TEN SECONDS LATE (critic, 2026-12-28).
 * Until then the tab said 60x while Reactor power reads 0.0 %. MEASURED, seed 42, Startup rate +0.25 to +0.33 after the taps (the text allows it): at 60 the reactor trips on steam generator low-low level, at 10 the level stays above 26 %.
 * The speed is read from the procedure itself. The same ride at 60x must trip: that is the injection.
 * Second part: Raise, Lower and Hold power at any load, ridden by their own words. */
'use strict';
var T = require('path').join(__dirname, '..') + '/'; require(T + 'engines/load_mode.js'); require('./load_pwr2.js'); ['layers/control/control_kernel.js', 'layers/instructor_layer.js', 'layers/simulation_service.js'].forEach(function (f) { require(T + f); });
var RD = globalThis.RD, pass = 0, fail = 0, LATE = 100;   // broadcasts of a tenth of a second
function ck(n, ok, d) { ok ? pass++ : fail++; console.log((ok ? '  PASS  ' : '  FAIL  ') + n + '   ' + JSON.stringify(d)); }
function speedOf() { return sandbox().Procedures.build('startup').steps[11].warp; }
var svc = new RD.SimulationService({ seed: 42 }), snap; svc.selectPlant('pwr2', 'hot_zero_power', null); svc.running = true; svc.configurePacing({ warp: true }); snap = svc.tick();
var I = function () { return snap.instruments; }, cmd = function (c) { return svc.handleCommand(c); }, speed = function (v) { cmd({ action: 'set_speed', value: v }); }, off = function () { return !!snap.true_state.scrammed; }, rod = function () { return snap.true_state.rod_steps; };
function tick(n) { for (var i = 0; i < (n || 1) && !off(); i++) snap = svc.tick() || svc.assembleSnapshot(); }
function until(f, w, max) { speed(w); var a = svc.simTime; while (!f() && svc.simTime - a < max && !off()) tick(); speed(1); }
function plant(s) { var a = svc.simTime; until(function () { return svc.simTime - a >= s; }, 1, s + 1); }
function hold(d, f, sp) { cmd({ action: 'rod_start', group_id: 'control', direction: d, speed: sp }); until(f, 1, 1500); cmd({ action: 'rod_stop', group_id: 'control' }); tick(3); }
function tap(n) { for (var i = 0; i < Math.abs(n); i++) { cmd({ action: 'rod_nudge', group_id: 'control', steps: Math.sign(n), speed: 'slow' }); tick(5); } }
var sur = function () { return I().startup_rate; };
/* steps 2 to 11, short: the plots are left out */
cmd({ action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 920 }); until(function () { return Math.abs(I().boron_analyzer - 920) <= 1.5; }, 600, 6 * 3600); cmd({ action: 'set_afw', auto: true }); cmd({ action: 'set_steam_dump', mode: 'auto' });
hold(1, function () { return rod() >= 465; }, 'normal'); plant(150); hold(1, function () { return rod() >= 485; }, 'slow'); until(function () { return I().intermediate_range >= 1.1e-10; }, 1, 900); cmd({ action: 'set_trip_block', trip_id: 'sr_high', blocked: true });
hold(1, function () { return rod() >= 490; }, 'slow'); plant(60); hold(1, function () { return sur() >= 0.5; }, 'slow'); until(function () { return I().intermediate_range >= 9e-9; }, 5, 1800); hold(-1, function () { return rod() <= 493; }, 'normal');
for (var k = 0; k < 12; k++) { plant(60); if (sur() > 0.02) tap(-1); else if (sur() < -0.02) tap(1); else break; }
ck('the plant is critical, power reads 0.0 %', !off() && Math.abs(sur()) < 0.05 && I().power_range < 0.05, [rod(), sur(), I().power_range]);
var at = JSON.parse(JSON.stringify(svc.saveState()));
/* step 12, at warp w, ten seconds late at every look */
function ride(w) {
  svc.loadState(JSON.parse(JSON.stringify(at))); svc.running = true; snap = svc.tick(); var low = 99, t0; for (var k = 0; k < 15 && sur() < 0.25 && !off(); k++) { tap(1); plant(60); } var s0 = +sur().toFixed(2), n = 0; speed(w); t0 = svc.simTime;
  while (n < LATE && !off() && svc.simTime - t0 < 7200) { tick(); low = Math.min(low, I().sg_level); if (I().power_range >= 0.95) n++; if (svc.timeAcceleration !== w && !n) speed(w); }
  var wait = function (f, max) { var a = svc.simTime, n = 0; speed(w); while (n < LATE && !off() && svc.simTime - a < max) { tick(); low = Math.min(low, I().sg_level); if (f()) n++; if (svc.timeAcceleration !== w && !n) speed(w); } speed(1); };
  if (sur() > 0.4) { tap(-8); plant(30); } wait(function () { return sur() <= 0.10; }, 1800); cmd({ action: 'set_feed_pump_speed', pct: 5 }); tick(50); cmd({ action: 'set_feed_pump_speed', pct: 10 }); for (n = 0; n < 1800 && !off(); n++) { tick(); low = Math.min(low, I().sg_level); }   // step 13: 50 gpm, then 100
  return { trip: off(), start_rate: s0, sg_low: +low.toFixed(1), power: +I().power_range.toFixed(1), min: +((svc.simTime - t0) / 60).toFixed(0) };
}
var W = speedOf(), w = +(/^(\d+)/.exec(W) || [0, 0])[1], r = ride(w); ck('step 12 of Start the reactor at the time warp it gives (' + W + '), ten seconds late: no trip, steam generator level above 20 %', w > 0 && !/\d.*\d\d\u00d7/.test(W.replace(/^\d+\u00d7/, '')) && !r.trip && r.sg_low > 20, r);
r = ride(60); ck('INJECTED 60\u00d7 -> the same player trips, or the level falls under 20 %', r.trip || r.sg_low <= 20, r);
/* ---- 2. RAISE, LOWER AND HOLD POWER, ANY LOAD (owner, 2026-12-28: "what If i wanted to go to 50mw??"). A player who does what the lines say and nothing else, at the time warp they give: every number is read out of the text, the table included, so a changed word is a changed ride.
 * The targets are odd ones. MEASURED, seeds 42 and 7: \u0394REF stays within the numbers of `good`; the injections change the text and must leave them. */
function sandbox(a, b) {
  var fs = require('fs'), vm = require('vm'), w = { location: { search: '' }, console: console, RD: { BoardCtl: {} } }, hit = 0; w.window = w; vm.createContext(w);
  /var SRC = (\[[^\]]*\])/.exec(fs.readFileSync(T + 'test/run_procedures_tab.js', 'utf8'))[1].match(/'[^']+'/g).forEach(function (f) { var t = fs.readFileSync(T + f.slice(1, -1), 'utf8'); if (a && /ui\/procedures\.js/.test(f)) { hit = t.split(a).length - 1; t = t.split(a).join(b); } vm.runInContext(t, w); }); w.RD.BoardCol.words(); w.RD.hit = hit; return w.RD;
}
function read(D) {
  var o = {}, all = function (id, n) { return D.Procedures.build(id).steps[n].lines.map(function (l) { return l.t; }).join('\n'); }, num = function (t, re) { var m = re.exec(t); if (!m) throw new Error('not in the text: ' + re); return +m[1].replace('\u2212', '-'); }, tab = function (id) { return D.Procedures.build(id).steps[0].lines.filter(function (l) { return l.table; })[0].table; };
  ['raise', 'lower'].forEach(function (id) { var a = all(id, 0), T = tab(id), q = o[id] = { rate: num(a, /if RATE \([^)]*\) does not read (\d+), type \1 in it/), stage: num(a, /at most (\d+) MW/), high: T.head[2] ? num(T.head[2], /reads (\d+) or more/) : 9999, by: {}, warp: num(D.Procedures.build(id).steps[1].warp, /^(\d+)/) };
    T.rows.forEach(function (r) { var k = parseFloat(r[0]); q.by[k > 0 ? k : 'any'] = [parseFloat(r[1]), parseFloat(r[2] || r[1])]; }); q.range = range(all(id, 1)); q.stay = num(all(id, 1), /stay in range for (\d+) plant-minutes/); });
  function range(t) { var W = /After each set of taps, wait (a|\d+) plant-minutes?, then/.exec(t); if (!W) throw new Error('no wait after a set of taps'); return { pace: W[1] === 'a' ? 1 : +W[1], lo: num(t, /between (\u2212[\d.]+) and/), hi: num(t, /and \+([\d.]+)\./), taps: num(t, /tap INSERT (\d+) times/), out: num(t, /tap WITHDRAW (\d+) times/), top: num(t, /CONTROL reads (\d+) or more/), less: num(t, /a number (\d+) lower/), wait: num(t, /wait (\d+) plant-minutes/) }; }
  var w = /Wait for \u0394REF to read \+([\d.]+) or more/.exec(all('raise', 0)); o.raise.warm = w ? +w[1] : null; o.lower.floor = num(all('lower', 0), /not below (\d+) MW/); o.lower.cool = num(all('lower', 0), /reads (\u2212[\d.]+) or less, the water is cool already/);
  var h = all('hold', 1); if (!/leave the rods alone\. Correct with the boron only/.test(h)) throw new Error('Hold power, step 2.2: the ridden player leaves the rods alone, the text does not say so'); o.hold = { range: range(all('hold', 0)), look: num(h, /Wait (\d+) plant-minutes/), lo: num(h, /reads (\u2212[\d.]+) or less/), hi: num(h, /reads \+([\d.]+) or more/), by: num(h, /a number (\d+) lower/), xe: num(h, /Xenon on the Indications tab reads below (\d+) %/), young: num(h, /use (\d+) instead of/), warp: num(D.Procedures.build('hold').steps[1].warp, /^(\d+)/) };
  ['raise', 'lower'].forEach(function (id) { var P = D.Procedures.build(id).wrong.filter(function (w) { return /Pressure Low/.test(w.goal); })[0].lines[1].t; o[id].low = { psi: num(P, /reads (\d+) psi or less/), less: num(P, /in LOAD that is (\d+) lower than Output/) }; });
  ['raise', 'lower'].forEach(function (id) { var W = D.Procedures.build(id).wrong[0], t = W.lines.map(function (l) { return l.t; }).join('\n'); o[id].back = (/take the change from the table, double it and (?:add it to|take it off) the number in the box now/.test(t) ? 2 : 1); o[id].blocks = /set the two trip blocks again/.test(t); }); o.raise.fell = num(D.Procedures.build('raise').wrong[0].goal, /falls to (\u2212[\d.]+) while/); o.lower.ran = num(D.Procedures.build('lower').wrong[0].goal, /falls by (\d+) or more/);
  return o;
}
function player(ic, seed, N) {
  svc = new RD.SimulationService({ seed: seed }); svc.selectPlant('pwr2', ic, null); svc.running = true; svc.configurePacing({ warp: true }); snap = svc.tick(); var P = { taps: 0, lo: 0, hi: 0, alarms: {}, psi: 9999 }, box = null, w = 10;
  var D = function () { return I().tavg_tref_dev * 1.8; }, go = function (min) { var a = svc.simTime; while (svc.simTime - a < min * 60 - 0.01 && !off()) { if (svc.timeAcceleration !== w) speed(w); tick(); P.lo = Math.min(P.lo, D()); P.hi = Math.max(P.hi, D()); P.psi = Math.min(P.psi, I().primary_pressure * 145.038); (snap.alarms || []).forEach(function (x) { if (x.state !== 'clear') P.alarms[x.id] = 1; }); } };
  var boron = function (d) { box = (box == null ? Math.round(I().boron_analyzer) : box) + d; cmd({ action: 'set_auto_setpoint', channel_id: 'boron_conc', value: box }); }, tapN = function (n) { P.taps += Math.abs(n); cmd({ action: 'rod_nudge', group_id: 'control', steps: n, speed: 'slow' }); }, now = function () { return snap.control_state.load_target_mwe; };
  var once = function (r) { if (D() >= r.hi) tapN(-r.taps); else if (D() <= r.lo && rod() >= r.top) { boron(-r.less); go(r.wait); return true; } else if (D() <= r.lo) tapN(r.out); else return false; go(r.pace); return true; };
  P.back = function (d, q) { boron(d); for (var k = 0; k < 2000 && !off(); k++) { if (once(q.range)) continue; if (k > 3 && Math.abs(I().boron_analyzer - box) <= 1.5) break; go(1 / 6); } for (k = 0; q.blocks && k < 30 && !off(); k++) { var b = svc.assembleSnapshot().rps_state.trip_blocks; if (b.ir_high && b.pr_low_setpoint) break; ['ir_high', 'pr_low_setpoint'].forEach(function (t) { cmd({ action: 'set_trip_block', trip_id: t, blocked: true }); }); go(1); } P.came = 1; };
  P.to = function (mw, wrong) {   // wrong: the first change of the boron goes the wrong way round, and the player finds it by the words under "If something goes wrong"
    var up = mw > now(), q = up ? N.raise : N.lower, k = 0, a = svc.simTime; w = q.warp;
    while (Math.abs(now() - mw) > 0.3 && k++ < 12 && !off()) {
      var next = up ? Math.min(mw, now() + q.stage) : Math.max(mw, now() - q.stage), n = Math.abs(next - now()), c = rod() >= q.high ? 1 : 0, by = q.by[n] ? q.by[n][c] : q.by.any[c] * n; if (P.rate !== q.rate) cmd({ action: 'set_load_rate', mwe_per_min: P.rate = q.rate });
      if (up) { boron(wrong ? Math.round(by) : -Math.round(by)); if (wrong) { for (var j = 0; j < 360 && D() > q.fell && !off(); j++) go(1 / 6); P.back(-q.back * Math.round(by), q); wrong = 0; } if (q.warm != null) for (var i = 0; i < 240 && D() < q.warm && !off(); i++) go(1 / 6); } else if (D() > q.cool) boron(wrong ? -Math.round(by) : Math.round(by));
      cmd({ action: 'set_load_target', mwe: next }); var ok = 0, z = svc.simTime, r0 = rod(); while (ok < q.stay && svc.simTime - z < 9000 && !off()) { if (wrong && r0 - rod() >= q.ran) { wrong = 0; P.back(q.back * Math.round(by), q); } if (once(q.range)) { ok = 0; continue; } var there = Math.abs(now() - next) < 0.3 && Math.abs(I().mwe_output - next) < 2; go(1 / 6); ok = there ? ok + 1 / 6 : 0; } if (ok < q.stay) P.stuck = next;
    }
    P.min = Math.round((svc.simTime - a) / 60); return P;
  };
  P.hold = function (hours) { var q = N.hold, k = 0, z = svc.simTime; w = 10; while (k++ < 400 && !off()) { if (once(q.range)) continue; if (box == null || Math.abs(I().boron_analyzer - box) <= 1.5) break; go(1 / 6); } w = q.warp; while (svc.simTime - z < hours * 3600 && !off()) { go(q.look); var by = snap.true_state.xenon_pct_eq < q.xe ? q.young : q.by; if (D() <= q.lo) { boron(-by); P.looks = (P.looks || 0) + 1; } else if (D() >= q.hi) { boron(by); P.looks = (P.looks || 0) + 1; } } return P; };
  P.done = function () { return { trip: off(), mw: +I().mwe_output.toFixed(1), dref: [+P.lo.toFixed(1), +P.hi.toFixed(1)], psi: Math.round(P.psi), rods: rod(), taps: P.taps, boron_changes: P.looks || 0, alarms: Object.keys(P.alarms).join(), stuck: P.stuck || 0 }; };
  cmd({ action: 'set_load_rate', mwe_per_min: P.rate = 5 }); go(1); return P;   // RATE as an older save has it: the ride stands on no default
}
var N = read(sandbox()), good = function (g, mw) { return !g.trip && !g.stuck && Math.abs(g.mw - mw) < 1.5 && g.dref[0] > -9 && g.dref[1] < 7 && g.psi > 2130; }, ride2 = function (ic, seed, way, n) { var p = player(ic, seed, n || N); way.forEach(function (x) { if (typeof x === 'string') p.hold(+x); else p.to(x); }); return p.done(); };
r = ride2('low_power', 42, [57]); ck('Raise power as its lines say, 10 to 57 MW', good(r, 57), r);
r = ride2('hot_full_power', 42, [62, '3']); ck('Lower power, 100 to 62 MW, then Hold power for 3 plant-hours', good(r, 62), r);
r = ride2('hot_full_power', 7, [83, 46]); ck('Lower power, 100 to 83 and to 46 MW, the other seed', good(r, 46), r);
/* a plant that reached full power today (little xenon): MEASURED 2026-12-29, 100 to 15 MW, 12 seeds: five taps and one minute, 6 of 12 light Pressurizer Pressure Low (\u0394REF \u221217.3 to +10.9, 120 taps); three minutes, none (\u22127.6 to +10.2, 55 taps);
 * three taps and two minutes, 1 of 12. From settled xenon all three light none. Raising is the other way round: three minutes 3 of 12, one minute 1 of 12, so Raise power keeps the minute */
var FRESH = [1, 7, 9], calm = function (g) { return !g.trip && !g.stuck && Math.abs(g.mw - 15) < 1.5 && !g.alarms && g.dref[0] > -9 && g.dref[1] < 7; }, down = function (n) { return FRESH.map(function (s) { return ride2('full_power_fresh', s, [15], n); }); };
r = down(N); ck('Lower power, 100 to 15 MW on a plant that reached full power today, seeds 1, 7 and 9: no alarm', r.every(calm), r);
(function () { var X = sandbox("'3 plant-minutes')", "'a plant-minute')"), g = down(read(X)); ck('INJECTED one minute between the taps -> the alarm on all three', X.hit > 0 && g.every(function (q) { return /pzr_pressure_low/.test(q.alarms); }), g); })();
r = ride2('50_percent', 7, [71]); ck('Raise power with the rods almost out, 50 to 71 MW, the other seed', good(r, 71), r);
/* the boron the wrong way round, found and put right by the text: no trip, no rods left far in or out, \u0394REF in range at the end */
var wrongly = function (ic, seed, mw, n) { var p = player(ic, seed, n || N); p.to(mw, 1); var g = p.done(); g.end = +(I().tavg_tref_dev * 1.8).toFixed(1); g.came = p.came || 0; return g; }, mended = function (g, mw, r) { return !g.trip && !g.stuck && g.came === 1 && Math.abs(g.mw - mw) < 1.5 && Math.abs(g.end) < 5 && g.rods >= r && g.rods < 619; };
r = wrongly('hot_full_power', 42, 80); ck('Lower power with the boron the wrong way, 100 to 80 MW: the way back', mended(r, 80, 570), r);
r = wrongly('50_percent', 7, 70); ck('Raise power with the boron the wrong way, 50 to 70 MW: the way back', mended(r, 70, 570), r);
r = wrongly('low_power', 42, 30); ck('Raise power with the boron the wrong way, 10 to 30 MW: the way back, trip blocks too', mended(r, 30, 490), r);
[['the way back is only once the change', 'take the change from the table, double it and add it to', 'take the change from the table and add it to', 'hot_full_power', 80, 570], ['the way back without the trip blocks', 'set the two trip blocks again', 'look at the trip blocks', 'low_power', 30, 490]].forEach(function (q) { var X = sandbox(q[1], q[2]), g = wrongly(q[3], 42, q[4], read(X)); ck('INJECTED ' + q[0] + ' -> not mended', X.hit > 0 && !mended(g, q[4], q[5]), g); });
/* the pressure under the limit of the alarm's entry: a player who asked for too much gets there, does what the line says, and 30 plant-minutes later it is above it without a trip */
function under(ic, seed, load, ppm, rate, taps, q) {
  var p = player(ic, seed, N), b0 = Math.round(I().boron_analyzer), psi = function () { return I().primary_pressure * 145.038; }, D = function () { return I().tavg_tref_dev * 1.8; }, out = { hit: 0, low: 9999 }, k;
  var minute = function (stop) { var a = svc.simTime; while (svc.simTime - a < 60 && !off()) { if (svc.timeAcceleration !== 10) speed(10); tick(); out.low = Math.min(out.low, Math.round(psi())); if (stop && psi() <= q.low.psi) return true; } return false; }, rods = function () { if (D() <= q.range.lo && rod() < q.range.top) tapNow(q.range.out); else if (D() >= q.range.hi) tapNow(-q.range.taps); }, tapNow = function (n) { cmd({ action: 'rod_nudge', group_id: 'control', steps: n, speed: 'slow' }); };
  cmd({ action: 'set_load_rate', mwe_per_min: rate }); cmd({ action: 'set_auto_setpoint', channel_id: 'boron_conc', value: b0 + ppm }); cmd({ action: 'set_load_target', mwe: load }); for (k = 0; k < 60 && !out.hit && !off(); k++) { if (taps) rods(); if (minute(true)) out.hit = 1; }
  cmd({ action: 'set_load_target', mwe: Math.max(5, Math.round(I().mwe_output) - q.low.less) }); for (k = 0; k < 30 && !off(); k++) { rods(); minute(); } out.trip = off(); out.psi = Math.round(psi()); out.good = !!out.hit && !out.trip && out.psi > q.low.psi; return out;
}
[42, 7].forEach(function (s) { r = under('low_power', s, 35, 0, 5, 0, N.raise); ck('Raise power, pressure under the limit of 3.7: the line brings it back, seed ' + s, r.good, r); r = under('full_power_fresh', s, 50, 100, 2, 1, N.lower); ck('Lower power, pressure under the limit of 3.4: the line brings it back, seed ' + s, r.good, r); });
(function () { var X = sandbox('that is 10 lower than Output', 'that is 0 lower than Output'), g = under('full_power_fresh', 42, 50, 100, 2, 1, read(X).lower); ck('INJECTED the load only stopped -> the pressure stays low', X.hit > 0 && !g.good, g); })();
/* the same players with other words */
[['three times the boron', 'per: 1, high: 1.5', 'per: 3, high: 4.5', 'low_power', 57], ['no wait for \u0394REF +3.0', "['do', 'Wait for \\u0394REF to read +3.0 or more.', []]", '', 'low_power', 57], ['RATE 5', 'does not read 2, type 2 in it', 'does not read 5, type 5 in it', 'low_power', 57]].forEach(function (q) { var X = sandbox(q[1], q[2]), g = ride2(q[3], 42, [q[4]], read(X)); ck('INJECTED ' + q[0] + ' -> out of range', X.hit > 0 && !good(g, q[4]), g); });
console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
