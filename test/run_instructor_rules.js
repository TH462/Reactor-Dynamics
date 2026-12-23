/* run_instructor_rules.js — the Instructor's rules (scenarios/pwr_instructor_rules.js) on the full simulator.
 *
 *   A  the evaluator alone: hold time, clear margin, priority, "Leave it", a Rewind, a blank gauge, instruments only
 *   B  SILENCE: the six main walkthroughs, typical player of run_walkthrough_routes, every rule listening. Any message is a failure:
 *      a rule that speaks on a correct run is a defect. Seeds 42 and 7.
 *   C  MISTAKES: the same player, one scripted slip. While the slip stands nobody acts, so the plant runs on; the rule must speak
 *      within `within_s` of the slip (or of `ref`, the instant the plant first meets the rule's own condition); then its sentences
 *      are followed literally (`press`), and nothing else is done; the message must clear by itself; and the walkthrough must then
 *      run to its end with no reactor trip.
 *   D  the checks above bite: a broken rule or evaluator must turn them red.
 *
 * Layer: full stack (service + engine + control + instructor), no browser. B, C and D run run_walkthrough_routes.js --job with
 * WR_TAP pointing at this file. NOT COVERED: the screen, the wording, and any mistake not listed in CASES.
 *   node test/run_instructor_rules.js [--case=<id>] [--jobs=N]   (--case: filtered, forced non-zero)
 *   IR_CONTROL=1: nobody follows the advice (a measurement: does the message clear by itself?); IR_V=1: readings and sentences */
'use strict';
var path = require('path'), cp = require('child_process');
var ROOT = path.join(__dirname, '..');
/* at: walkthrough step (1-based); when: extra test on the readings; wait_step: ride on until this step; slip: commands (or a function) */
var CASES = [
  { rule: 'heatup.scram_latched', leg: 'pwr_heatup', at: 2, slip: [{ action: 'scram' }], within_s: 60 },
  { rule: 'heatup.heaters_early', leg: 'pwr_heatup', at: 8, slip: [{ action: 'set_heater', auto: true }], within_s: 60 },
  { rule: 'heatup.heater_not_auto', leg: 'pwr_heatup', at: 10, slip: [{ action: 'set_heater', power_pct: 0 }], within_s: 120 },
  { rule: 'heatup.boiling', leg: 'pwr_heatup', at: 8, slip: [], cond: { r: 'TAVG', v: 325 }, ignore: ['heatup.heater_not_auto'], within_s: 90, ref: true },
  { rule: 'heatup.tanks_locked_out', leg: 'pwr_heatup', at: 10, slip: [{ action: 'close_accumulator_valve' }], within_s: 60, ref: true },
  { rule: 'heatup.tanks_emptying', leg: 'pwr_heatup', at: 8, slip: [{ action: 'open_accumulator_valve' }], within_s: 60 },
  { rule: 'heatup.control_rods_out', leg: 'pwr_heatup', at: 14, slip: [{ action: 'rod_nudge', group_id: 'control', steps: 60, speed: 'normal' }], within_s: 60 },
  { rule: 'heatup.boron_low', leg: 'pwr_heatup', at: 4, slip: [{ action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 600 }], within_s: 60 },
  { rule: 'startup.count_too_high', leg: 'pwr_startup', at: 8, slip: [{ action: 'rod_nudge', group_id: 'control', steps: 27, speed: 'slow' }], within_s: 60, ref: true },
  { rule: 'startup.source_trip_not_blocked', leg: 'pwr_startup', at: 9, slip: [{ action: 'rod_nudge', group_id: 'control', steps: 8, speed: 'slow' }], within_s: 60, ref: true },
  { rule: 'startup.power_settled_low', leg: 'pwr_startup', at: 11, slip: [{ action: 'rod_nudge', group_id: 'control', steps: -25, speed: 'fast' }], within_s: 180, ref: true },
  { rule: 'startup.feed_too_late', leg: 'pwr_startup', at: 13, slip: [], within_s: 90, ref: true },
  { rule: 'startup.feed_not_enough', leg: 'pwr_startup', at: 13, slip: [{ action: 'set_feed_pump_speed', pct: 3 }], within_s: 600, ref: 'level_flat' },
  { rule: 'startup.power_too_high_for_feed', leg: 'pwr_startup', at: 13, slip: [{ action: 'set_feed_pump_speed', pct: 5 }, { action: 'rod_nudge', group_id: 'control', steps: 12, speed: 'slow' }], within_s: 60, ref: true },
  { rule: 'startup.block_did_not_hold', leg: 'pwr_startup', at: 16, slip: [{ action: 'set_trip_block', trip_id: 'ir_high', blocked: true }], within_s: 180, ref: true },
  { rule: 'raise.turbine_tripped', leg: 'pwr_raise_power', at: 2, slip: [{ action: 'trip_turbine' }], within_s: 60 },
  { rule: 'raise.rate_too_fast', leg: 'pwr_raise_power', at: 4, slip: [{ action: 'set_load_rate', mwe_per_min: 30 }], within_s: 60 },
  { rule: 'raise.letdown_isolated', leg: 'pwr_raise_power', at: 5, slip: [{ action: 'set_letdown', open: false }], within_s: 60 },
  { rule: 'raise.water_too_hot', leg: 'pwr_raise_power', at: 8, slip: [{ action: 'rod_nudge', group_id: 'control', steps: 25, speed: 'normal' }], within_s: 60, ref: true },
  { rule: 'lower.rate_too_fast', leg: 'pwr_lower_power', at: 2, slip: [{ action: 'set_load_rate', mwe_per_min: 30 }], within_s: 60 },
  { rule: 'lower.rate_too_fast_low_load', leg: 'pwr_lower_power', at: 4, slip: [{ action: 'set_load_target', mwe: 30 }], within_s: 60 },
  { rule: 'lower.dump_armed', leg: 'pwr_lower_power', at: 3, slip: [{ action: 'set_load_rate', mwe_per_min: 30 }, { action: 'set_load_target', mwe: 50 }], after_slip: { wait_s: 60, slip: [{ action: 'set_load_rate', mwe_per_min: 5 }] }, ignore: ['lower.rate_too_fast'], within_s: 120, ref: true },
  { rule: 'lower.load_too_low', leg: 'pwr_lower_power', at: 2, slip: [{ action: 'set_load_target', mwe: 15 }], within_s: 60 },
  { rule: 'lower.too_cold_3', leg: 'pwr_lower_power', at: 3, row: 0, slip: [{ action: 'rod_nudge', group_id: 'control', steps: -30, speed: 'normal' }], within_s: 60, ref: true, advance: true },
  { rule: 'lower.too_cold_4', leg: 'pwr_lower_power', at: 4, row: 0, slip: [{ action: 'rod_nudge', group_id: 'control', steps: -30, speed: 'normal' }], within_s: 90, ref: true, advance: true },
  { rule: 'lower.sg_pressure_high', leg: 'pwr_lower_power', at: 4, slip: [{ action: 'set_load_target', mwe: 30 }, { action: 'rod_nudge', group_id: 'control', steps: 10, speed: 'normal' }], ignore: ['lower.rate_too_fast_low_load'], within_s: 60, ref: true },
  { rule: 'lower.still_cooling', leg: 'pwr_lower_power', at: 5, row: 1, slip: [{ action: 'rod_nudge', group_id: 'control', steps: -25, speed: 'fast' }], within_s: 180, ref: true },
  { rule: 'cooldown.cooling_before_boron', leg: 'pwr_cooldown', at: 1, slip: [{ action: 'set_steam_dump_setpoint', mpa: 0.8274 }], within_s: 60 },
  { rule: 'cooldown.heaters_against_spray', leg: 'pwr_cooldown', at: 8, slip: [{ action: 'set_heater', auto: true }], within_s: 120 },
  { rule: 'cooldown.close_the_tanks', leg: 'pwr_cooldown', at: 7, slip: [], within_s: 60, ref: true },
  { rule: 'cooldown.tanks_emptying', leg: 'pwr_cooldown', at: 7, slip: [], ignore: ['cooldown.close_the_tanks'], within_s: 60, ref: true },
  { rule: 'cooldown.pressurizer_filling', leg: 'pwr_cooldown', at: 8, slip: [{ action: 'set_letdown', open: false }, { action: 'set_spray', open: true, pct: 100 }], within_s: 60, ref: true },
  { rule: 'cooldown.spray_shut_early', leg: 'pwr_cooldown', at: 11, slip: [{ action: 'set_spray', open: false }], within_s: 60 },
  { rule: 'cooldown.spray_too_long', leg: 'pwr_cooldown', at: 11, row: 1, slip: [], within_s: 60, ref: true },
  { rule: 'cooldown.too_fast', leg: 'pwr_cooldown', at: 11, row: 2, slip: [{ action: 'set_rhr_hx', pct: 40 }], within_s: 120, ref: true, clear_min: 25 },
  { rule: 'cooldown.too_slow', leg: 'pwr_cooldown', at: 11, row: 2, slip: [{ action: 'set_rhr_hx', pct: 2 }], within_s: 1200, ref: true }
];
var LEGS = ['pwr_heatup', 'pwr_startup', 'pwr_raise_power', 'pwr_lower_power', 'pwr_shutdown', 'pwr_cooldown'];
/* D: each breaks one rule (or the evaluator) and names the job that must then fail */
var BREAKS = [
  { id: 'nags', job: 'pwr_lower_power', why: 'the steam pressure limit set inside the normal range', f: function (R) { R('lower.sg_pressure_high').when[0].v = 900; } },
  { id: 'nags_level', job: 'pwr_startup', why: 'the steam generator limit set at the level a correct run has', f: function (R) { R('startup.feed_too_late').when[0].v = 37; } },
  { id: 'late', job: 'cooldown.spray_shut_early', why: 'the rule waits 10 plant-minutes', f: function (R) { R('cooldown.spray_shut_early').hold_s = 600; } },
  { id: 'wrong_advice', job: 'heatup.boiling', why: 'the advice says OFF where it must say AUTO', f: function (R) { R('heatup.boiling').next[0].press = [{ action: 'set_heater', power_pct: 0 }]; } },
  { id: 'wrong_way', job: 'cooldown.too_fast', why: 'the advice opens HX SPLIT further', f: function (R) { R('cooldown.too_fast').next[0].press[0].pct = 60; } },
  { id: 'no_rewind', job: 'cooldown.tanks_emptying', why: 'the advice only closes the valve', f: function (R) { R('cooldown.tanks_emptying').next[0].press = [{ action: 'close_accumulator_valve' }]; } },
  { id: 'dead_gauge', job: 'raise.letdown_isolated', why: 'the rule reads a gauge that does not exist', f: function (R) { R('raise.letdown_isolated').when[0].r = 'NO_SUCH'; } }
];

/* ============================ the tap: runs INSIDE run_walkthrough_routes' tick ============================ */
if (process.env.WR_TAP === __filename && require.main !== module) {
  var CASE = CASES.filter(function (c) { return c.rule === process.env.IR_CASE; })[0] || null;
  var rep = { said: [], spoke_s: null, cleared_min: null, followed: [], stuck: null, tripped: false, before: null, end: null };
  var E, RULES, st, slipped = false, busy = false, lastOut = null;
  var boot = function () {
    require(path.join(ROOT, 'layers', 'instructor_rules.js')); require(path.join(ROOT, 'scenarios', 'pwr_instructor_rules.js'));
    E = globalThis.RD.InstructorRules; RULES = globalThis.RD.INSTRUCTOR_RULES;
    var R = function (id) { return RULES.filter(function (r) { return r.id === id; })[0]; };
    var b = BREAKS.filter(function (x) { return x.id === process.env.IR_BREAK; })[0]; if (b) b.f(R);
    if (CASE && CASE.ignore) RULES = RULES.filter(function (r) { return CASE.ignore.indexOf(r.id) < 0; });
    st = E.fresh();
  };
  var look = function (s, svc, leg) {
    var c = svc.instructor && svc.instructor.checklist;
    if (!c || c.complete) return { m: null, step: 0, rows: [] };
    var ctx = { leg: leg, step: c.idx + 1, rows: (c.accsState || []).map(function (x) { return !!(x && x.met); }), t: s.metadata.sim_time };
    var o = E.step(RULES, st, s, ctx); st = o.state;
    if (o.message && o.message.id !== lastOut) rep.said.push({ id: o.message.id, step: ctx.step, t: Math.round(ctx.t) });
    lastOut = o.message && o.message.id;
    return { m: o.message, step: ctx.step, rows: ctx.rows };
  };
  module.exports = function (s, svc, leg) {
    if (busy) return s;
    if (!E) boot();
    var o = look(s, svc, leg);
    if (!CASE || slipped || o.step !== CASE.at || (CASE.row != null && !o.rows[CASE.row]) || (CASE.cond && !(E.read(s, CASE.cond.r) > CASE.cond.v))) return s;
    slipped = true; busy = true;
    var speed = svc.timeAcceleration, t0, refAt = null, followFrom = null, key = null, pressedAt = null, rule = RULES.filter(function (r) { return r.id === CASE.rule; })[0], second = CASE.after_slip, n = 0, ring = [];
    var snap = function () { var o2 = {}; ['TAVG', 'PRESSURE', 'SUBCOOLING', 'PZR_LEVEL', 'SG_LEVEL', 'POWER', 'STARTUP_RATE', 'SOURCE_RANGE', 'RATE_F_HR', 'LOAD', 'SG_PRESS', 'SPRAY', 'ROD_POSITION', 'LOAD_TYPED', 'BORON_TARGET'].forEach(function (k) { var v = E.read(s, k); if (v != null) o2[k] = +v.toPrecision(4); }); return o2; };
    var send = function (c) { var x = JSON.parse(JSON.stringify(c));
      if (x.to != null) { x.steps = x.to - E.read(s, 'ROD_POSITION'); delete x.to; }
      if (x.pct && x.pct.from) x.pct = Math.max(0, Math.min(100, Math.round(E.read(s, x.pct.from)) + x.pct.add));
      try { svc.handleCommand(x); } catch (e) { rep.followed.push('REFUSED ' + x.action + ': ' + String(e.message || e).slice(0, 60)); } };
    svc.handleCommand({ action: 'set_speed', value: 10 });
    t0 = s.metadata.sim_time; CASE.slip.forEach(send);
    while (n++ < 60000) {
      var r = svc.tick(); if (r) s = r; else continue;
      var t = s.metadata.sim_time;
      if (s.rps_state && s.rps_state.scrammed && CASE.rule !== 'heatup.scram_latched') { rep.tripped = String(s.rps_state.last_trip_reason || true); break; }
      if (second && t - t0 >= second.wait_s) { second.slip.forEach(send); second = null; }
      o = look(s, svc, leg);
      if (CASE.ref === 'level_flat') {   // the plant's own level, the test's yardstick only: moved under 0.8 points in 180 s
        var lv = s.true_state.sg_level_pct; ring.push([t, lv]); while (ring.length > 2 && t - ring[1][0] >= 180) ring.shift();
        if (refAt == null && t - ring[0][0] >= 180 && Math.abs(lv - ring[0][1]) < 0.8) refAt = t;
      } else if (refAt == null && rule.when.every(function (p) { var v = E.read(s, p.r); return p.op === 'flat' || (v != null && (p.op === '<' ? v < p.v : v > p.v)); })) refAt = t;
      if (rep.spoke_s == null) {
        if (o.m && o.m.id === CASE.rule) { rep.spoke_s = +(t - (CASE.ref && refAt != null ? refAt : t0)).toFixed(1); rep.from_slip_min = +((t - t0) / 60).toFixed(1); rep.before = snap(); followFrom = t; }
        else if (t - t0 > 6 * 3600) { rep.stuck = 'never spoke in 6 plant-hours'; break; }
        else { if (t - t0 > 1200 && svc.timeAcceleration < 60) svc.handleCommand({ action: 'set_speed', value: 60 }); continue; }
      }
      if (!o.m) { rep.cleared_min = +((t - followFrom) / 60).toFixed(1); break; }
      if (t < followFrom) followFrom = t;
      if (CASE.advance) { rep.cleared_min = 'step'; break; }   // the advice is to leave the rods alone and go on: the player goes on
      if (t - followFrom > 4 * 3600) { rep.stuck = 'message still up after 4 plant-hours of following it'; break; }
      var nx = RULES.filter(function (x) { return x.id === o.m.id; })[0].next[o.m.next_index], k2 = o.m.id + '/' + o.m.next_index;
      if (k2 !== key || (nx.every_s && t - pressedAt >= nx.every_s)) {
        if (k2 !== key) rep.followed.push(o.m.next.slice(0, 60));
        key = k2; pressedAt = t; if (!process.env.IR_CONTROL) (nx.press || []).forEach(send);
        if ((nx.press || []).some(function (c) { return c.action === 'rewind_to_step'; })) { followFrom = svc.simTime; }
      }
    }
    rep.end = snap();
    svc.handleCommand({ action: 'set_speed', value: speed }); busy = false;
    return s;
  };
  process.on('exit', function () { require('fs').writeSync(1, '\nIRREPORT ' + JSON.stringify(rep) + '\n'); });
  return;
}

/* ============================ the parent ============================ */
var args = process.argv.slice(2), opt = function (n) { var a = args.filter(function (x) { return x.indexOf('--' + n + '=') === 0; })[0]; return a ? a.slice(n.length + 3) : null; };
var pass = 0, fail = 0, only = opt('case');
function check(name, ok, note) { if (ok) pass++; else fail++; console.log((ok ? '  PASS  ' : '  FAIL  ') + name + (note ? '  [' + note + ']' : '')); }

function unit() {
  console.log('A. The evaluator');
  require(path.join(ROOT, 'layers', 'instructor_rules.js')); require(path.join(ROOT, 'scenarios', 'pwr_instructor_rules.js'));
  var E = globalThis.RD.InstructorRules, RULES = globalThis.RD.INSTRUCTOR_RULES;
  function S(o) { var x = { instruments: o || {}, control_state: {}, rps_state: {} }; Object.defineProperty(x, 'true_state', { get: function () { throw new Error('true_state read'); } }); return x; }
  function mk(id, pr, v) { return { id: id, leg: 'L', steps: [1, 1], hold_s: 10, priority: pr, quiet_s: 100, when: [{ r: 'POWER', op: '>', v: v }], clear: [{ r: 'POWER', op: '<', v: v - 5 }], clear_hold_s: 5, say: { learning: id }, why: {}, next: [{ say: 'x', done: [] }] }; }
  function run(rs, seq, hook) { var st = null, out = []; seq.forEach(function (q) { var o = E.step(rs, st, S({ power_range: q[1] }), { leg: 'L', step: q[2] || 1, t: q[0] }); st = o.state; if (hook) st = hook(st, q[0]) || st; out.push(o.message && o.message.id); }); return out.join(','); }
  var a = [mk('a', 1, 50)], two = [mk('a', 1, 50), mk('b', 2, 80)];
  check('speaks only after the hold time', run(a, [[0, 60], [9, 60], [10, 60]]) === ',,a');
  check('a dip restarts the hold', run(a, [[0, 60], [8, 40], [9, 60], [18, 60], [19, 60]]) === ',,,,a');
  check('stays up inside the margin, goes past it after its own hold', run(a, [[0, 60], [10, 60], [11, 47], [30, 47], [31, 44], [35, 44], [36, 44]]) === ',a,a,a,a,a,');
  check('the higher priority speaks when two are true', run(two, [[0, 60], [10, 60], [11, 90], [21, 90]]) === ',a,a,b');
  check('"Leave it" is quiet for quiet_s, then speaks if still true', run(a, [[0, 60], [10, 60], [50, 60], [109, 60], [110, 60]], function (st, t) { return t === 10 ? E.leave(a, st, 'a', { t: t, step: 1 }) : null; }) === ',a,,,a');
  check('a Rewind forgets what came after', run(a, [[0, 60], [10, 60], [5, 60]]) === ',a,');
  check('outside its steps it is silent', run(a, [[0, 60, 2], [10, 60, 2], [20, 60, 2]]) === ',,');
  check('a blank gauge never raises a message', run(a, [[0, null], [10, undefined], [30, NaN]]) === ',,');
  var before = JSON.stringify(E.fresh()), st0 = E.fresh(); E.step(a, st0, S({ power_range: 60 }), { leg: 'L', step: 1, t: 0 });
  check('pure: the state handed in is not changed', JSON.stringify(st0) === before);
  var threw = null; Object.keys(E.READ).forEach(function (k) { try { E.read(S(), k); } catch (e) { threw = k; } });
  check('no reading touches the true plant state', threw === null, Object.keys(E.READ).length + ' readings');
  var bad = []; RULES.forEach(function (r) { r.when.concat(r.clear, r.unless || []).concat([].concat.apply([], r.next.map(function (n) { return n.done; }))).forEach(function (p) { if (!E.READ[p.r]) bad.push(r.id + ':' + p.r); }); });
  check('every rule reads only known readings', bad.length === 0, bad.join(' '));
  var un = RULES.filter(function (r) { return !CASES.some(function (c) { return c.rule === r.id; }); }).map(function (r) { return r.id; });
  check('every rule has a mistake case', un.length === 0, un.join(' ') || RULES.length + ' rules');
}
function job(leg, env, done) {
  var e = Object.assign({}, process.env, { WR_TAP: __filename }, env), buf = '';
  var p = cp.spawn(process.execPath, [path.join(__dirname, 'run_walkthrough_routes.js'), '--job=' + leg + ':typical'], { env: e });
  p.stdout.on('data', function (d) { buf += d; });
  p.on('close', function () {
    var j = /JOBRESULT (.*)/.exec(buf), i = /IRREPORT (.*)/.exec(buf);
    done(j ? JSON.parse(j[1]) : { result: { kind: 'error', why: 'no result' } }, i ? JSON.parse(i[1]) : { said: [] });
  });
}
function verdict(c, res, r) {
  var no = [];
  if (r.tripped) no.push('reactor tripped: ' + r.tripped);
  if (r.spoke_s == null) no.push(r.stuck || 'never spoke'); else if (r.spoke_s > c.within_s) no.push('spoke after ' + r.spoke_s + ' s, limit ' + c.within_s);
  if (c.clear_min && r.cleared_min > c.clear_min) no.push('cleared after ' + r.cleared_min + ' min, limit ' + c.clear_min);
  if (r.spoke_s != null && r.cleared_min == null) no.push(r.stuck || 'never cleared');
  var ref = (r.followed || []).filter(function (x) { return /^REFUSED/.test(x); }); if (ref.length) no.push(ref[0]);
  if (res.result.kind !== 'complete') no.push('the walkthrough ended: ' + res.result.kind + ' ' + String(res.result.why || '').slice(0, 90));
  return no;
}
function main() {
  if (!only) unit();
  var jobs = [];
  if (!only) LEGS.forEach(function (l) { [42, 7].forEach(function (sd) { jobs.push({ k: 'B', leg: l, env: { WR_SEED: String(sd) }, name: l + ' seed ' + sd }); }); });
  CASES.forEach(function (c) { if (!only || only.split(',').indexOf(c.rule) >= 0) jobs.push({ k: 'C', leg: c.leg, c: c, env: { IR_CASE: c.rule }, name: c.rule }); });
  if (!only) BREAKS.forEach(function (b) { var c = CASES.filter(function (x) { return x.rule === b.job; })[0]; jobs.push({ k: 'D', leg: c ? c.leg : b.job, c: c, b: b, env: { IR_BREAK: b.id, IR_CASE: c ? c.rule : '' }, name: b.id }); });
  var q = jobs.slice(), live = 0, max = +(opt('jobs') || 3);
  (function pump() {
    while (live < max && q.length) (function (jb) { live++; job(jb.leg, jb.env, function (res, r) { jb.res = res; jb.r = r; live--; pump(); }); })(q.shift());
    if (live || q.length) return;
    var hd = { B: 'B. Silent on the correct route', C: 'C. Mistakes: speaks, its advice works, the walkthrough finishes', D: 'D. Broken on purpose: the check must fail' }, last = '';
    jobs.forEach(function (jb) {
      if (jb.k !== last) { console.log(hd[jb.k]); last = jb.k; }
      var r = jb.r, said = r.said.map(function (x) { return x.id + '@' + x.step; }).join(' ');
      var no = jb.c ? verdict(jb.c, jb.res, r) : (r.said.length ? ['spoke: ' + said] : []).concat(jb.res.result.kind !== 'complete' ? ['ended ' + jb.res.result.kind] : []);
      if (jb.k === 'D') check(jb.b.id + ': ' + jb.b.why, no.length > 0, no[0] || 'NOT NOTICED');
      else if (process.env.IR_CONTROL) console.log('CONTROL ' + jb.name + ' | cleared ' + r.cleared_min + ' min | tripped ' + r.tripped + ' | ' + (r.stuck || '') + ' | ' + jb.res.result.kind);
      else check(jb.name, no.length === 0, no.length ? no.join('; ') + ' | said ' + said : jb.c ? 'spoke ' + r.spoke_s + ' s, ' + r.from_slip_min + ' min after the slip; cleared in ' + r.cleared_min + ' min; said ' + said : '');
      if (process.env.IR_V && jb.c) console.log('        ' + JSON.stringify({ before: r.before, end: r.end, followed: r.followed }));
    });
    console.log('\n' + pass + ' passed, ' + fail + ' failed' + (only ? ' (FILTERED)' : ''));
    process.exit(fail || only ? 1 : 0);
  })();
}
main();
