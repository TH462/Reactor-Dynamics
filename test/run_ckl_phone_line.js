/* run_ckl_phone_line.js -- A PLAYER WHO READS ONLY THE CLOSED PHONE LINE (RD.CklShort.line; 2026-12-24) goes all the way through Raise Power and Hold Power.
 * The player knows the words of that one line and the gauges and buttons it names, nothing else: no card, no ticks, no route table. A line this player cannot act
 * on or wait on stops the ride. So a rule the line does not show (the INSERT rule, before `when`), a pace it leaves out, or a line that never changes, fails here.
 * Full stack, no browser. The walkthroughs are played one after the other on the same plant, and Raise Power from its own start with a player who is slow.
 *   node test/run_ckl_phone_line.js            the gate (three rides, then two broken forms that must fail)
 *   node test/run_ckl_phone_line.js --log      every line as it changes, with the plant-minute and the readings
 * --seed=N, --chain-only: measurement knobs. */
var path = require('path'), ROOT = path.join(__dirname, '..'), LOG = process.argv.indexOf('--log') >= 0;
var SEED = +((process.argv.filter(function (a) { return /^--seed=/.test(a); })[0] || '').slice(7) || 42);
require('../engines/load_mode.js'); require('./load_pwr2.js');
['layers/control/control_kernel.js', 'layers/instructor_layer.js', 'layers/simulation_service.js', 'ui/manual_procedures.js'].forEach(function (f) { require(path.join(ROOT, f)); });
var RD = globalThis.RD, S = RD.CklShort, pass = 0, fail = 0;
function ck(n, ok, note) { if (ok) pass++; else fail++; console.log((ok ? '  PASS  ' : '  FAIL  ') + n + (note ? '\n        ' + note : '')); }
function lineOf(pr, ck2) { var h = S.line(pr, ck2), m = /class="ckl-line-act">([^<]*)</.exec(h); return m ? m[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&') : ''; }

/* opt: { react_s: seconds of the player's own time before a new line is acted on, max_min } */
function play(svc, id, opt) {
  var pr = RD.MANUAL_PROCEDURES.pwr2.filter(function (p) { return p.id === id; })[0], s, line = '', since = 0, rodT = -1e9, done = {}, out = { id: id, steps: [], changes: [], taps: 0, presses: 0, most: 0, unknown: [], dose: 0 };
  svc.handleCommand({ action: 'start_checklist', procedure_id: id }); svc.running = true; svc.tick(); s = svc.tick();
  var t0 = s.metadata.sim_time, stepT = t0, step = -1, speed = 0;
  var iv = function (k) { var x = s.instruments[k]; return x && typeof x === 'object' ? x.value : x; };
  var rods = function () { return ((s.control_state || {}).rod_groups || []).filter(function (g) { return g.id === 'control_rods' || g.id === 'control'; })[0]; };
  var send = function (c) { svc.handleCommand(c); out.presses++; };
  var tap = function (n) { send({ action: 'rod_nudge', group_id: rods().id, steps: n, speed: 'normal' }); out.taps += Math.abs(n); rodT = s.metadata.sim_time; };
  while (true) {
    var c = s.instructor && s.instructor.checklist, t = s.metadata.sim_time;
    if (!c || c.complete) { out.end = 'complete'; break; }
    if (iv('rps_scrammed') || (s.true_state || {}).scrammed || (s.rps_state || {}).scrammed) { out.end = 'tripped'; break; }
    if ((t - t0) / 60 > opt.max_min) { out.end = 'not finished after ' + opt.max_min + ' plant-minutes, step ' + (c.step_index + 1) + ': ' + line; break; }
    if (c.step_index !== step) { if (step >= 0) out.steps.push([step + 1, +((t - stepT) / 60).toFixed(1)]); step = c.step_index; stepT = t; done = {}; }
    var st = pr.steps[step], now = lineOf(pr, c), w = S.warp(st, S.nextRow(st, c.accs)), m;
    var sp = (m = /(\d+)×(?:, or (\d+)× while the rods move)?/.exec(w)) ? (rods().moving && m[2] ? +m[2] : +m[1]) : 1;
    if (sp !== speed) { speed = sp; svc.handleCommand({ action: 'set_speed', value: sp }); }
    if (now !== line) { if (LOG) console.log('  ' + ((t - t0) / 60).toFixed(1).padStart(6) + '  step ' + (step + 1) + '  ΔREF ' + (iv('tavg_tref_dev') * 1.8).toFixed(1) + '  ' + (iv('tavg') * 1.8 + 32).toFixed(0) + ' °F  rods ' + rods().steps + '  | ' + now); line = now; since = t; out.changes.push([t, step + 1]); }
    if (t - since >= Math.min(60, opt.react_s * speed) && !rods().moving) act(t);
    s = svc.tick() || s;
  }
  out.min = +((s.metadata.sim_time - t0) / 60).toFixed(1); out.bank = rods().steps; out.dref = +(iv('tavg_tref_dev') * 1.8).toFixed(1);
  out.worst = out.changes.reduce(function (a, x) { return Math.max(a, out.changes.filter(function (y) { return y[1] === x[1] && y[0] >= x[0] && y[0] < x[0] + 60; }).length); }, 0);
  return out;
  function act(t) {
    var D = Math.round(iv('tavg_tref_dev') * 18) / 10, m, n;
    if (/^Step done\. Press Continue\.$/.test(line)) return send({ action: 'checklist_check', index: step });
    var wait = (m = /[Ww]ait (a|\d+) plant-minutes?/.exec(line)) ? 60 * (m[1] === 'a' ? 1 : +m[1]) : 60;
    /* once each time the line comes up */
    if ((m = /Type a BORON number (\d+) ppm lower/.exec(line)) || (m = /Lower the (?:number in the BORON box|BORON number) by (\d+) ppm/.exec(line))) {
      if (done[line] != null && !(/Wait up to (\d+)/.test(line) && t - done[line] > 60 * +/Wait up to (\d+)/.exec(line)[1])) return; done[line] = t; out.dose++;
      return send({ action: 'set_auto_setpoint', channel_id: 'boron_conc', value: Math.round(s.control_state && s.true_state ? svc.instructor._grade(s, { p: 'boron_target_ppm', op: '>', v: 0 }).value : 0) - +m[1] }); }
    if (/Tap (?:WITHDRAW|INSERT)|tap (?:WITHDRAW|INSERT)|Hold INSERT/.test(line)) {
      var dir = /WITHDRAW/.test(line) ? 1 : -1;
      if ((m = /Hold INSERT until ΔREF is below \+(\d+\.\d) °F, then type (\d+) in LOAD/.exec(line))) return D < +m[1] ? send({ action: 'set_load_target', mwe: +m[2] }) : tap(-1);
      if (/tap INSERT until CONTROL ROD POSITION reads (\d+)/.test(line)) return rods().steps > +/reads (\d+)/.exec(line)[1] ? tap(-1) : 0;
      if (t - rodT < wait) return;   // "then wait a plant-minute"
      if ((m = /Hold INSERT at MED for (\d+) steps/.exec(line))) return tap(-m[1]);
      if ((m = /[Tt]ap (?:WITHDRAW|INSERT) (\d+) times/.exec(line))) return tap(dir * m[1]);
      if ((m = /[Tt]ap (?:WITHDRAW|INSERT) once per degree (?:ΔREF is )?(?:below|above) (\+?\d+(?:\.\d)?), at most (\d+)/.exec(line))) { n = Math.min(+m[2], Math.round(Math.abs(D - m[1]))); out.most = Math.max(out.most, n); return n ? tap(dir * n) : 0; }
      if (/[Tt]ap (?:WITHDRAW|INSERT) once[,.]/.test(line)) return tap(dir);
      return out.unknown.push(line);
    }
    if ((m = /[Tt]ype (\d+) in (LOAD|RATE|the BORON box)/.exec(line))) { if (done[line] && t - done[line] < 30) return; done[line] = t;
      return send(m[2] === 'LOAD' ? { action: 'set_load_target', mwe: +m[1] } : m[2] === 'RATE' ? { action: 'set_load_rate', mwe_per_min: +m[1] } : { action: 'set_auto_setpoint', channel_id: 'boron_conc', value: +m[1] }); }
    if (/LETDOWN reads ISOLATED.*Press OPEN\./.test(line)) return send({ action: 'set_letdown', open: true });
    if (/Press LATCH\./.test(line)) return send({ action: 'latch_turbine' });
    if (/^(Check|Wait|Leave|Then AVG|Still needed|Press TRIP BLOCKS)/.test(line)) return;
    if (out.unknown.indexOf(line) < 0) out.unknown.push(line);
  }
}
function boot(ic) { var v = new RD.SimulationService({ seed: SEED }); v.handleCommand({ action: 'reset', plant_id: 'pwr2', initial_state: ic }); return v; }
function say(r) { return r.end + ' in ' + r.min + ' plant-minutes, ' + r.taps + ' taps (' + r.most + ' at most in one go), rods ' + r.bank + ', ΔREF ' + r.dref + ', ' + r.changes.length + ' lines, at most ' + r.worst + ' in a plant-minute; steps ' + r.steps.map(function (x) { return x.join(':'); }).join(' '); }
function good(r) { return r.end === 'complete' && !r.unknown.length && r.most <= 8; }
module.exports = { play: play, boot: boot, say: say };
if (require.main !== module) return;

var v = boot('low_power'), a = play(v, 'pwr_raise_power', { react_s: 3, max_min: 120 });
ck('Raise Power by the closed phone line alone: finished, every line understood, no set over 8', good(a), say(a) + (a.unknown.length ? '\n        not understood: ' + a.unknown.join(' | ') : ''));
var h = play(v, 'pwr_hold_power', { react_s: 3, max_min: 420 });
ck('...then Hold Power on the same plant', good(h), say(h) + (h.unknown.length ? '\n        not understood: ' + h.unknown.join(' | ') : ''));
if (process.argv.indexOf('--chain-only') < 0) {
  var b = play(boot('low_power'), 'pwr_raise_power', { react_s: 20, max_min: 180 });
  ck('Raise Power, a player who takes 20 seconds over each new line', good(b), say(b) + (b.unknown.length ? '\n        not understood: ' + b.unknown.join(' | ') : ''));
  ck('the line changes at most 6 times in any plant-minute of one step', Math.max(a.worst, h.worst, b.worst) <= 6, [a.worst, h.worst, b.worst].join(', '));
  var keep = S.now; S.now = function (st, row, dm) { return keep(st, row, dm, null); };
  var x = play(boot('low_power'), 'pwr_raise_power', { react_s: 3, max_min: 60 }); S.now = keep; ck('   red when broken: the rules never reach the line', !good(x), say(x));
  var k2 = S.lineAct; S.lineAct = function (st, row, c) { return k2(st, row, c).replace(/, at most 8\. Then wait a plant-minute\./, '.'); };
  x = play(boot('low_power'), 'pwr_raise_power', { react_s: 3, max_min: 60 }); S.lineAct = k2; ck('   red when broken: the line does not say how many or how long to wait', !good(x), say(x) + (x.unknown.length ? '; not understood: ' + x.unknown[0] : ''));
}
console.log('\n  run_ckl_phone_line: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
