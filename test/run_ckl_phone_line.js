/* run_ckl_phone_line.js -- A PLAYER WHO READS ONLY THE CLOSED PHONE LINE (RD.CklShort.line; 2026-12-24) goes all the way through Raise Power and Hold Power.
 * The player knows the words of that one line and the gauges and buttons it names, nothing else: no card, no ticks, no route table. A line this player cannot act
 * on or wait on stops the ride. So a rule the line does not show (the INSERT rule, before `when`), a pace it leaves out, or a line that never changes, fails here.
 * Full stack, no browser. The walkthroughs are played one after the other on the same plant, and Raise Power from its own start with a player who is slow.
 *   node test/run_ckl_phone_line.js            the gate (three rides, then two broken forms that must fail)
 *   node test/run_ckl_phone_line.js --log      every line as it changes, with the plant-minute and the readings
 * --seed=N, --chain-only: measurement knobs. The same player on Startup, Lower Power, Shutdown and Cooldown: run_ckl_phone_line_b.js. */
var path = require('path'), ROOT = path.join(__dirname, '..'), LOG = process.argv.indexOf('--log') >= 0;
var SEED = +((process.argv.filter(function (a) { return /^--seed=/.test(a); })[0] || '').slice(7) || 42);
require('../engines/load_mode.js'); require('./load_pwr2.js');
['layers/control/control_kernel.js', 'layers/instructor_layer.js', 'layers/simulation_service.js', 'ui/manual_procedures.js'].forEach(function (f) { require(path.join(ROOT, f)); });
var CIRC = require('./ckl_circle.js'), RD = globalThis.RD, S = RD.CklShort, pass = 0, fail = 0;
function ck(n, ok, note) { if (ok) pass++; else fail++; console.log((ok ? '  PASS  ' : '  FAIL  ') + n + (note ? '\n        ' + note : '')); }
function lineOf(pr, ck2) { var h = S.line(pr, ck2), m = /class="ckl-line-act[^"]*">([^<]*)</.exec(h); return m ? m[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\b(?:Reactor|Primary pressure|Primary inventory|Containment|Secondary|Turbine) tab: (\w)/g, function (q, c) { return c.toUpperCase(); }) : ''; }   /* the tab is where the player looks; the rest of the line is what they do */

/* opt: { react_s: seconds of the player's own time before a new line is acted on, max_min }
 * idle: [step, plant-minutes]: at the first "Press Continue" of that step the player walks away for that long and the clock runs on
 * branch(svc, step, snapshot): called once a step, at its first "Press Continue". until_lit: the ride ends when Continue is lit (run_ckl_wait.js)
 * typo: { step, box, was, put, look_s }, or a list of them: the first time the player types `was` in that box in that step the board gets `put`, and the player looks at the line again
 *   `look_s` plant-seconds later, as somebody does who thinks it is typed. resume: the walkthrough is already running (a loaded game). */
var BOXES = { set_load_target: ['Load', 'mwe', 1, 0, 100], set_load_rate: ['Load rate', 'mwe_per_min', 1, 1, 200], set_auto_setpoint: ['Boron', 'value', 1, 0, 2500], set_rhr_hx: ['Cooler flow', 'pct', 1, 0, 100], set_spray: ['Spray', 'pct', 1, 0, 100],
  set_feed_pump_speed: ['Main feed', 'pct', 0.1, 0, 1200], set_steam_dump_setpoint: ['Dump setting', 'mpa', 1 / 145.038, 30, 1099], set_pressure_setpoint: ['Pressure setting', 'mpa', 1 / 145.038, 1715, 2515] };   // the last two: what the box takes; it moves a number outside to the nearest end (NUM_BOUNDS_BASE, pwr_board_wiring.js)
/* tap_s: a set takes the player this many real seconds a tap, and they stop when the line no longer orders taps. glance: they do what is lit, again and again, and do not count the wait themselves */
/* late_s: real seconds from the reading the rule names to the moment the button is up (0.5). med: the player who never presses SLOW and turns the clock back to `med` after every drop. keep_med: presses MED again
 * once, in that step. early: { at, to, step }: inserts by himself from `at` °F down to `to` °F, before any rule asks. taps: moves the rods by taps, one each `taps` real seconds, not by holding
 * tap_s: a set takes the player this many real seconds a tap, and they stop when the line no longer orders taps. glance: they do what is lit, again and again, and do not count the wait themselves */
function play(svc, id, opt) {
  var pr = RD.MANUAL_PROCEDURES.pwr2.filter(function (p) { return p.id === id; })[0], s, line = '', since = 0, rodT = -1e9, done = {}, out = { id: id, steps: [], changes: [], taps: 0, presses: 0, most: 0, unknown: [], dose: 0, circ: {} };
  if (!opt.resume) svc.handleCommand({ action: 'start_checklist', procedure_id: id }); svc.running = true; if (opt.first) s = opt.snap; else { svc.tick(); s = svc.tick(); }   /* first: an action the player does before the clock has moved (run_ckl_paused.js) */
  var t0 = s.metadata.sim_time, stepT = t0, step = -1, speed = 0;
  var iv = function (k) { var x = s.instruments[k]; return x && typeof x === 'object' ? x.value : x; };
  var rods = function () { return ((s.control_state || {}).rod_groups || []).filter(function (g) { return g.id === 'control_rods' || g.id === 'control'; })[0]; };
  var ty = [].concat(opt.typo || []), busy = -1;
  var send = function (c) {
    var b = BOXES[c.action], y = b && c[b[1]] != null && ty.filter(function (q) { return b[0] === q.box && step + 1 === q.step && (q.was == null || Math.abs(c[b[1]] / b[2] - q.was) < 0.6); })[0];
    if (y) { ty.splice(ty.indexOf(y), 1); c = Object.assign({}, c); c[b[1]] = Math.max(b[3], Math.min(b[4], y.put)) * b[2]; out.typo_t = s.metadata.sim_time; busy = out.typo_t + y.look_s; done = {}; out.typos = (out.typos || 0) + 1; }
    var ans = svc.handleCommand(c); if (ans && ans.type === 'blocked') out.refused = (out.refused || 0) + 1;   // the board says no; the player goes on reading
    out.presses++; };
  var held = null, sel = opt.med || opt.start_sel === 'normal' ? 'normal' : null, wall = 0, setTo = function (v) { sel = v; send({ action: 'rod_speed', speed: v }); };
  var reads = function (h) { return h.r === 'dref' ? iv('tavg_tref_dev') * 1.8 : iv('tavg') * 1.8 + 32; };
  /* down on the button until the reading is past the number, up `late_s` real seconds later */
  var press = function (d, r, v) { if (held) return; held = { d: d, r: r, v: v, up: null }; out.holds = (out.holds || 0) + 1; out[d > 0 ? 'outs' : 'ins'] = (out[d > 0 ? 'outs' : 'ins'] || 0) + 1; svc.handleCommand({ action: 'rod_start', group_id: rods().id, direction: d, speed: rods().speed }); };
  var letGo = function () { if (!held) return; if (opt.taps) return; var x = reads(held), hit = (held.d > 0 ? x > held.v : x < held.v) || (!held.own && !/old (?:WITHDRAW|INSERT) until/.test(line));   /* the line asks for something else now: the hand comes off (rods at the top, 2026-12-26) */ if (held.up == null && hit) held.up = wall; if (held.up != null && wall - held.up >= (opt.late_s == null ? 0.5 : opt.late_s) - 1e-9) { svc.handleCommand({ action: 'rod_stop', group_id: rods().id }); held = null; since = s.metadata.sim_time; } };
  var queue = null, tap1 = function (n) { send({ action: 'rod_nudge', group_id: rods().id, steps: n, speed: sel || rods().speed || 'normal' }); out.taps += opt.taps ? 0 : Math.abs(n); rodT = s.metadata.sim_time; };
  var tap = function (n) { if (!opt.tap_s) return tap1(n); queue = { d: n > 0 ? 1 : -1, left: Math.abs(n), next: 0 }; };
  if (opt.first) { step = s.instructor.checklist.step_index; line = opt.first; since = -1e9; act(t0); if (queue) { tap1(queue.d * queue.left); queue = null; } out.unknown = []; }
  while (true) {
    var c = s.instructor && s.instructor.checklist, t = s.metadata.sim_time;
    if (!c || c.complete || c.step_index >= (opt.to_step || 1e9)) { out.end = 'complete'; break; }
    if (!opt.scrammed && (iv('rps_scrammed') || (s.true_state || {}).scrammed || (s.rps_state || {}).scrammed)) { out.end = 'tripped'; break; }
    if ((t - t0) / 60 > opt.max_min) { out.end = 'not finished after ' + opt.max_min + ' plant-minutes, step ' + (c.step_index + 1) + ': ' + line; break; }
    if (opt.until_lit && c.awaiting_ack) { out.end = 'lit'; break; }
    if (c.step_index !== step) { if (step >= 0) out.steps.push([step + 1, +((t - stepT) / 60).toFixed(1)]); step = c.step_index; stepT = t; done = {}; }
    var st = pr.steps[step], now = lineOf(pr, c), w = S.warp(st, S.nextRow(st, c.accs), c, rods().moving), m;
    var sp = (m = /(\d+)×(?:, or (\d+)× while the rods move)?/.exec(w)) ? (rods().moving && m[2] ? +m[2] : +m[1]) : 1;
    if (opt.med && sp > 1) sp = opt.med;
    if (sp !== speed || (opt.med && s.metadata.time_acceleration < sp)) { speed = sp; svc.handleCommand({ action: 'set_speed', value: sp }); }
    var CNT = /: \d+ of \d+( plant-seconds)?/, bare = now.replace(CNT, ': counting');   // the count of a wait is one line, not twelve
    if (now !== line && bare === line.replace(CNT, ': counting')) line = now; else if (now !== line) { if (LOG) console.log('  ' + ((t - t0) / 60).toFixed(1).padStart(6) + '  step ' + (step + 1) + '  ΔREF ' + (iv('tavg_tref_dev') * 1.8).toFixed(1) + '  ' + (iv('tavg') * 1.8 + 32).toFixed(0) + ' °F  rods ' + rods().steps + '  | ' + now); line = now; since = t; out.changes.push([t, step + 1]); }
    CIRC.watch(S, pr, c, out.circ);   // one open circle in every state of the ride
    if (opt.watch) opt.watch(s, out, step, t - t0);
    letGo();
    if (opt.keep_med === step + 1 && !out.medAgain && t - stepT > 300) { out.medAgain = 1; setTo('normal'); svc.handleCommand({ action: 'set_speed', value: 60 }); }
    if (opt.early && step + 1 === opt.early.step && !held && !out.early && iv('tavg') * 1.8 + 32 >= opt.early.at) { out.early = 1; press(-1, 'tavg', opt.early.to); held.own = true; }
    if (queue) { if (!/[Tt]ap |[Hh]old (?:INSERT|WITHDRAW)/.test(now)) queue = null; else if (t >= queue.next) { tap1(queue.d); queue.next = t + opt.tap_s * speed; if (!--queue.left) queue = null; } }
    else if (!held && t - since >= (/old (?:WITHDRAW|INSERT) until/.test(line) ? opt.react_s * speed : Math.min(60, opt.react_s * speed)) && !rods().moving && t >= busy) act(t);
    s = svc.tick() || s; wall += 0.1;
  }
  out.wall = Math.round(wall); out.min = +((s.metadata.sim_time - t0) / 60).toFixed(1); out.bank = rods().steps; out.dref = +(iv('tavg_tref_dev') * 1.8).toFixed(1);
  out.worst = out.changes.reduce(function (a, x) { return Math.max(a, out.changes.filter(function (y) { return y[1] === x[1] && y[0] >= x[0] && y[0] < x[0] + 60; }).length); }, 0);
  return out;
  function act(t) {
    /* Continue is lit and the line asks for the press that opens or closes a list (2026-12-27): the button turns the list over; one never opened is opened first */
    var kc = s.instructor.checklist, ks = pr.steps[kc.step_index], ku = kc.awaiting_ack ? S.unlooked(ks, kc) : -1;
    if (ku >= 0 && /[Pp]ress TRIP BLOCKS|Close the 1\/M PLOT/.test(line)) { var kw = ks.do[ku].look.win, wo = svc.instructor._wins || []; out.lists = (out.lists || 0) + 1; return send({ action: 'set_windows', open: wo.indexOf(kw) >= 0 ? wo.filter(function (x) { return x !== kw; }) : wo.concat(kw) }); }
    if (more(t)) return;
    var D = Math.round(iv('tavg_tref_dev') * 18) / 10, m, n, m2;
    if (/^Step done\. Press Continue\.$/.test(line)) { if (opt.branch && out.branched !== step) { out.branched = step; opt.branch(svc, step, s); } if (opt.idle && opt.idle[0] === step + 1 && !out.idled) { out.idled = 1; busy = t + 60 * opt.idle[1]; return; } return send({ action: 'checklist_check', index: step }); }
    if ((m = /[Pp]ress SLOW under Rod speed\.$/.exec(line))) { if (sel !== 'slow' && !opt.med) setTo('slow'); return; }
    if ((m = /old (WITHDRAW|INSERT) until it reads (?:above |below )?([+−]?\d+(?:\.\d)?)(?: °F)?, then let go/.exec(line))) { n = +m[2].replace('−', '-'); if (opt.taps) { if (wall - (done.tp || -9) >= opt.taps) { done.tp = wall; out.taps++; tap1(m[1] === 'WITHDRAW' ? 1 : -1); } return; }
      return press(m[1] === 'WITHDRAW' ? 1 : -1, /ΔREF/.test(line) ? 'dref' : 'tavg', n); }
    var wait = (m = /[Ww]ait (a|\d+) plant-minutes?/.exec(line)) ? 60 * (m[1] === 'a' ? 1 : +m[1]) : 60; if (opt.glance) wait = opt.glance * speed;
    if (/^(?:Reactor tab: )?(?:[Tt]ake|[Aa]dd) \d+ (?:off|to) (?:"|&quot;)In the coolant(?:"|&quot;), type the result in Boron target/.test(line)) { if (done[line] && t - done[line] < 30) return; done[line] = t; m = /(take|add) (\d+)/i.exec(line); return send({ action: 'set_auto_setpoint', channel_id: 'boron_conc', value: Math.round(iv('boron_analyzer')) + (/add/i.test(m[1]) ? 1 : -1) * m[2] }); }
    /* once each time the line comes up */
    if ((m = /[Tt]ype a Boron number (\d+) ppm lower/.exec(line)) || (m = /[Ll]ower (?:the )?(?:number in Boron|Boron(?: number| target| box)?) by (\d+) ppm/.exec(line))) {
      if (done[line] != null && !((m2 = /[Ww]ait (?:up to )?(\d+)/.exec(line)) ? t - done[line] > 60 * +m2[1] : done[line] < since)) return; done[line] = t; out.dose++;
      return send({ action: 'set_auto_setpoint', channel_id: 'boron_conc', value: Math.round(s.control_state && s.true_state ? svc.instructor._grade(s, { p: 'boron_target_ppm', op: '>', v: 0 }).value : 0) - +m[1] }); }
    if (/Tap (?:WITHDRAW|INSERT)|tap (?:WITHDRAW|INSERT)|[Hh]old (?:INSERT|WITHDRAW) for|[Hh]old INSERT/.test(line)) {
      var dir = /WITHDRAW/.test(line) ? 1 : -1;
      if ((m = /Hold INSERT until ΔREF reads below \+(\d+\.\d) °F/.exec(line))) return D < +m[1] ? 0 : tap(-1);
      if ((m = /tap INSERT until Control rods (?:read|is) (\d+)/.exec(line))) return rods().steps > +m[1] ? tap(-1) : 0;
      if (t - rodT < wait) return;   // "then wait a plant-minute"
      if ((m = /hold (?:INSERT|WITHDRAW) for (\d+) steps/.exec(line))) { out.holds = (out.holds || 0) + 1; out.taps -= +m[1]; return tap(dir * m[1]); }   // a hold is one press, not taps
      if ((m = /[Tt]ap (?:WITHDRAW|INSERT) (\d+) times(?:: (\d+) of)?/.exec(line))) { out.most = Math.max(out.most, +m[1]); return tap(dir * (m[1] - (m[2] || 0))); }
      if ((m = /[Tt]ap (?:WITHDRAW|INSERT) once for each degree (?:ΔREF is )?(?:below|above) (\+?\d+(?:\.\d)?), at most (\d+)/.exec(line))) { n = Math.min(+m[2], Math.round(Math.abs(D - m[1]))); out.most = Math.max(out.most, n); return n ? tap(dir * n) : 0; }
      if (/[Tt]ap (?:WITHDRAW|INSERT) once[,.]/.test(line)) return tap(dir);
      return out.unknown.push(line);
    }
    line = line.replace(/^(Load rate|Boron target)\b(.* does not read .*Type \d+ in )it\b/, '$1$2$1');
    if ((m = /(?:Type|tab: type) (\d+) in (Load rate|Load|Boron)\b/.exec(line)) || (m = /^If it reads|If it reads \d+, type (\d+) and press Enter/.exec(line)) && m[1] && (m[2] = 'Boron')) { if (done[line] && t - done[line] < 30) return; done[line] = t;
      return send(m[2] === 'Load' ? { action: 'set_load_target', mwe: +m[1] } : m[2] === 'Load rate' ? { action: 'set_load_rate', mwe_per_min: +m[1] } : { action: 'set_auto_setpoint', channel_id: 'boron_conc', value: +m[1] }); }
    if (/Letdown reads ISOLATED.*Press OPEN\./.test(line)) return send({ action: 'set_letdown', open: true });
    if (/Press LATCH\./.test(line)) return send({ action: 'latch_turbine' });
    if (/^(Check|Wait|(?:Reactor tab: )?Shutdown rods are going back out|Keep |Output stays|Bring Coolant temp|Raise ΔREF|Leave|Do not|ΔREF is still moving|\S.* is (?:falling|rising) toward |Then (?:Coolant temp|AVG)|Still needed|Compare|Press TRIP BLOCKS|Watch)/.test(line)) return;
    if (out.unknown.indexOf(line) < 0) out.unknown.push(line);
  }
  /* the words of the steps outside Raise Power and Hold Power; true when it read the line. A press is made once a line, and again after a plant-minute if the line still stands */
  function more(t) {
    var m, sr = iv('source_range'), rate = iv('startup_rate'), RS = { SLOW: 'slow', MED: 'normal', FAST: 'fast' }, key = step + line, stood = done[key] == null || t - done[key] >= 60;
    var hold = function (dir, sp) { svc.handleCommand({ action: 'rod_nudge', group_id: rods().id, steps: dir, speed: sp }); rodT = t; out.held = (out.held || 0) + 1; return true; };
    if ((m = /^Startup rate is (above|below) .*Tap (INSERT|WITHDRAW) once, then wait (a|\d+) plant-minutes?\.$/.exec(line))) { if (t - rodT < 60 * (m[3] === 'a' ? 1 : +m[3])) return true; tap(m[2] === 'INSERT' ? -1 : 1); return true; }
    if ((m = /([Rr]aise|[Ll]ower) Cooler flow by (\d+), (?:then )?wait (\d+) plant-minutes\.$/.exec(line))) { if (done.hx != null && t - done.hx < 60 * m[3]) return true; done.hx = t; var hx = Math.round(svc.instructor._grade(s, { p: 'rhr_hx_fraction', op: '>', v: 0 }).value * 100) + (/^R/i.test(m[1]) ? +m[2] : -m[2]);
      (out.hx = out.hx || []).push(Math.round((t - stepT) / 60) + 'min:' + hx); send({ action: 'set_rhr_hx', pct: Math.max(0, Math.min(100, hx)) }); return true; }
    if (/^Wait for Intermediate range/.test(line)) return true;   // its second half, a tap if the reading settles lower, is not needed on this ride
    if ((m = /Press (SLOW|MED|FAST), then hold WITHDRAW under Control rods until Source range reads (\d\.\de\d)/.exec(line))) { if (sr < +m[2]) hold(1, RS[m[1]]); return true; }
    if ((m = /Press (SLOW|MED|FAST), then hold (?:CONTROL )?(WITHDRAW|INSERT) (?:until Control rods read|to step) (\d+)/.exec(line))) { var d = m[2] === 'INSERT' ? -1 : 1; if ((+m[3] - Math.round(rods().steps)) * d > 0) hold(d, RS[m[1]]); return true; }
    if ((m = /^30-second average: wait for (\d\.\de\d)\. If it stays lower, tap WITHDRAW every half plant-minute\.$/.exec(line))) { if (t - since >= 30 && t - rodT >= 30) tap(1); return true; }
    if (/^Hold WITHDRAW at SLOW until Startup rate reads \+0\.5\.$/.test(line)) { if (rate < 0.495) { hold(1, 'slow'); out.again = Math.max(out.again || 0, done.rel ? 1 : 0); } else done.rel = 1; return true; }
    if (/^A plant-minute later, if Startup rate reads below \+0\.3, tap WITHDRAW once\.$/.test(line)) { if (t - rodT >= 60 && rate < 0.295) tap(1); return true; }
    if (/tap WITHDRAW once a plant-minute until Startup rate holds \+0\.15/.test(line)) { if (t - rodT >= 68 && rate < 0.145) tap(1); return true; }
    if (/^When Reactor power reads 1\.5 % or more, type 100 in Feed by hand and press Enter\.$/.test(line)) { if (iv('power_range') >= 1.5 && stood) { done[key] = t; send({ action: 'set_feed_pump_speed', pct: 10 }); } return true; }   // the SG FEED box, named by the line before
    if (/then tap WITHDRAW under Control rods twice/.test(line)) { if (t - rodT >= 60) tap(2); return true; }
    if ((m = /Wait for Startup rate to read (?:0\.00 to )?\+0\.03(?: or less)?, then press 1\/M PLOT/.exec(line)) || /^Press 1\/M PLOT/.test(line)) { if (m && (rate > 0.035 || (/0\.00 to/.test(line) && rate < -0.005))) return true; if (!stood) return true; var pt = RD.OneOverMCore.sample(s); if (pt && pt.ok) { done[key] = t; send({ action: 'plot_1m_point', x: pt.x, counts: pt.counts, t: t }); } return true; }
    if (/^Type 680 in Boron target, or "In the coolant" plus 30 if that is more/.test(line)) { if (stood) { done[key] = t; send({ action: 'set_auto_setpoint', channel_id: 'boron_conc', value: Math.max(680, Math.round(iv('boron_analyzer')) + 30) }); } return true; }
    if (/[Pp]ress FAST, then INSERT under Shutdown rods once/.test(line)) { if (stood) { done[key] = t; send({ action: 'rod_nudge', group_id: 'shutdown_rods', steps: -627, speed: 'fast' }); } return true; }
    if (/^When Primary pressure reads 2200 psi or lower, press OFF under Spray\.$/.test(line)) { if (iv('primary_pressure') * PSI < 2200.5) send({ action: 'set_spray', open: false }); return true; }
    if (/^Steam dump reads ARMED on the Secondary tab\. When its AUTO turns yellow, press it\.$/.test(line)) { if (stood) { done[key] = t; send({ action: 'set_steam_dump', mode: 'auto' }); } return true; }
    for (var i = 0; i < BOX.length; i++) if ((m = BOX[i][0].exec(line))) { if (stood) { done[key] = t; BOX[i][1](+(m[1] || m[2])).forEach(send); } return true; }
    if (/^Check .*If not, press/.test(line) && t - since < 20) return true;   // lit on most plants: the check ticks first
    if (/^(?:(?:Reactor tab: )?(?:Shutdown rods are|(?:SR|IR|PR) HIGH)|Press|If|At PRIMARY|Check|Wait|When|The Steam dump|AUTO is not|OPEN is not|SCRAM reads)/.test(line)) for (i = 0; i < BUTTON.length; i++) if ((m = BUTTON[i][0].exec(line))) { if (/^Check|^Wait/.test(line) && !/If not, press/.test(line)) return false; if (stood) { done[key] = t; send(typeof BUTTON[i][1] === 'function' ? BUTTON[i][1](m) : BUTTON[i][1]); } return true; }
    return false;
  }
}
/* THE WORDS OF THE OTHER WALKTHROUGHS (run_ckl_phone_line_b.js): a button by its name, a number by its box, the rods by the gauge the line names */
var PSI = 145.038, BUTTON = [[/(SR|IR) HIGH FLUX (?:does not read|is not) BLOCKED/, function (m) { return { action: 'set_trip_block', trip_id: m[1].toLowerCase() + '_high', blocked: true }; }], [/PR HIGH(?: \(LOW SETPT\))? (?:does not read|is not) BLOCKED/, { action: 'set_trip_block', trip_id: 'pr_low_setpoint', blocked: true }], [/BLOCK on the (SR|IR) HIGH FLUX row/, function (m) { return { action: 'set_trip_block', trip_id: m[1].toLowerCase() + '_high', blocked: true }; }], [/BLOCK on the PR HIGH row/, { action: 'set_trip_block', trip_id: 'pr_low_setpoint', blocked: true }],
  [/BLOCK on the PZR PRESS LO-LO row/, { action: 'set_trip_block', trip_id: 'lo_press', blocked: true }], [/BLOCK on the SI REACTOR TRIP row/, { action: 'set_trip_block', trip_id: 'si_trip', blocked: true }],
  [/STOP under Safety injection/, { action: 'set_hpi', active: false }], [/STOP under Auxiliary feed/, { action: 'set_afw', active: false }], [/AUTO under Auxiliary feed/, { action: 'set_afw', auto: true }], [/AUTO under Main feed/, { action: 'set_feed_coupled', active: true }],
  [/(?:Steam dump card.*press its AUTO|AUTO under Steam dump|Steam dump card reads ARMED.*press it)/, { action: 'set_steam_dump', mode: 'auto' }], [/CLOSE under Steam dump/, { action: 'set_steam_dump', mode: 'closed' }],
  [/OFF (?:is lit )?under Heaters/, { action: 'set_heater', power_pct: 0 }], [/OFF under Spray|not lit under Spray, press it/, { action: 'set_spray', open: false }], [/CLOSE under Accumulator/, { action: 'close_accumulator_valve' }], [/ALIGN under Cooldown system/, { action: 'set_rhr', active: true }],
  [/OFF under Reactor coolant pump/, { action: 'set_rcp', running: false }], [/SCRAMMED \/ PRESS TO RESET, press it once/, { action: 'reset_rps' }], [/Press SCRAM twice/, { action: 'scram' }], [/^Press LATCH/, { action: 'latch_turbine' }],
  [/ON under Reactor coolant pump/, { action: 'set_rcp', running: true }], [/WITHDRAW under Shutdown rods once/, { action: 'rod_nudge', group_id: 'shutdown_rods', steps: 627, speed: 'fast' }], [/SCRAM reads SCRAMMED\. Press it once/, { action: 'reset_rps' }], [/OPEN (?:is not lit )?under Letdown/, { action: 'set_letdown', open: true }],
  [/AUTO (?:is not lit )?under Spray/, { action: 'set_spray', auto: true }], [/AUTO (?:is not lit )?under Heaters|AUTO is lit under Heaters/, { action: 'set_heater', auto: true }], [/MANUAL under Spray/, { action: 'set_spray', open: true, pct: 50 }], [/MANUAL under Heaters/, { action: 'set_heater', power_pct: 50 }],
  [/OPEN under Accumulator/, { action: 'open_accumulator_valve' }], [/MAN under Main feed/, function () { return { action: 'set_feed_pump_speed', pct: 50 }; }], [/AUTO is lit under Safety injection/, { action: 'set_hpi', auto: true }]];
var BOX = [[/(?:Type|tab: type) (\d+) in Pressure setting/, function (n) { return [{ action: 'set_pressure_setpoint', mpa: n / PSI }]; }], [/(?:Type|tab: type) (\d+) in Dump setting/, function (n) { return [{ action: 'set_steam_dump_setpoint', mpa: n / PSI }]; }],
  [/(?:Type|tab: type) (\d+) (?:in Spray by hand|there), ?(?:and )?press Enter, then (?:press )?MANUAL|Type (\d+) in Spray by hand and press Enter, then press MANUAL/, function (n) { return [{ action: 'set_spray', open: true, pct: n }]; }], [/(?:Type|tab: type) (\d+) in Cooler flow/, function (n) { return [{ action: 'set_rhr_hx', pct: n }]; }],
  [/Cooler flow does not read 0 %\. Type (0) in it/, function (n) { return [{ action: 'set_rhr_hx', pct: n }]; }], [/Dump setting does not read 1020 psi\. Type (\d+) in it/, function (n) { return [{ action: 'set_steam_dump_setpoint', mpa: n / PSI }]; }],
  [/Pressure setting on the Primary pressure tab does not read 2235 psi\. Type (\d+) in it/, function (n) { return [{ action: 'set_pressure_setpoint', mpa: n / PSI }]; }],
  [/(?:Type|tab: type) (\d+) in Feed by hand/, function (n) { return [{ action: 'set_feed_pump_speed', pct: n / 10 }]; }]];
function boot(ic) { var v = new RD.SimulationService({ seed: SEED }); v.handleCommand({ action: 'reset', plant_id: 'pwr2', initial_state: ic }); return v; }
function say(r) { return (r.circ && r.circ.bad ? 'CIRCLE: ' + r.circ.bad.join(' | ') + '; ' : '') + r.end + ' in ' + r.min + ' plant-minutes, ' + r.taps + ' taps, ' + (r.holds || 0) + ' holds (' + (r.outs || 0) + ' out, ' + (r.ins || 0) + ' in), ' + r.wall + ' s of clock time (' + r.most + ' at most in one go), rods ' + r.bank + ', ΔREF ' + r.dref + ', ' + r.changes.length + ' lines, at most ' + r.worst + ' in a plant-minute; steps ' + r.steps.map(function (x) { return x.join(':'); }).join(' '); }
function good(r) { return r.end === 'complete' && !r.unknown.length && r.most <= 8 && !r.circ.bad; }
module.exports = { play: play, boot: boot, say: say };
if (require.main !== module) return;

var v = boot('low_power'), a = play(v, 'pwr_raise_power', { react_s: 3, max_min: 120 });
ck('Raise Power by the closed phone line alone: finished, every line understood, no set over 8', good(a), say(a) + (a.unknown.length ? '\n        not understood: ' + a.unknown.join(' | ') : ''));
var h = play(v, 'pwr_hold_power', { react_s: 3, max_min: 420 });
ck('...then Hold Power on the same plant', good(h), say(h) + (h.unknown.length ? '\n        not understood: ' + h.unknown.join(' | ') : ''));
if (process.argv.indexOf('--chain-only') < 0) {
  var b = play(boot('low_power'), 'pwr_raise_power', { react_s: 20, max_min: 180 });
  ck('Raise Power, a player who takes 20 seconds over each new line', good(b), say(b) + (b.unknown.length ? '\n        not understood: ' + b.unknown.join(' | ') : ''));
  /* the player who walks away: 110 plant-minutes before Continue on step 9, where it holds on seeds 1, 2, 7 and 42 (80 until 2026-12-24: with the wait after each set the rods then stop at 615, and no boron is needed). Xenon cools the water, the rods reach 619, and the line gives the whole way back: LOAD 95, boron, LOAD 100 */
  var gone = function () { return play(boot('low_power'), 'pwr_raise_power', { react_s: 3, max_min: 480, idle: [4, 300], watch: function (s2, o) { o.top = Math.max(o.top || 0, ((s2.control_state || {}).rod_groups || []).filter(function (g) { return g.id === 'control_rods' || g.id === 'control'; })[0].steps); } }); }, g = gone();
  ck('Raise Power, 300 plant-minutes away before step 5: the rods reach 619, the boron line comes, and it is finished', good(g) && g.top >= 619 && g.dose >= 1, say(g) + '; highest rods ' + g.top + ', boron doses ' + g.dose + (g.unknown.length ? '; not understood: ' + g.unknown.join(' | ') : ''));
  var d10 = RD.MANUAL_PROCEDURES.pwr2.filter(function (p) { return p.id === 'pwr_raise_power'; })[0].steps[4].do, r10 = d10.map(function (d) { return d.rows; }); d10.forEach(function (d) { if (d.when || d.pace) d.rows = [2]; });
  g = gone(); d10.forEach(function (d, i) { d.rows = r10[i]; }); ck('   red when broken: the way back belongs to the last check only, so Reactor power and Output never send for it', !good(g), say(g));
  /* THE WAIT IS COUNTED (newcomer, 2026-12-24): a player who taps whenever the line says tap, and never reads "wait". Before: 123 taps, rods 614, 592 °F in step 9. Since 2026-12-25 the wait is broken off by a hold, not taps: MEASURED uncounted 12 holds and 21 INSERT taps, counted 10 holds and none */
  /* 616 steps: 610 until 2026-12-27. Step 4 waits for 100 MW now, not 98, and in the last 2 MW this player may be asked for one more hold: MEASURED seed 42 602 -> 612, seeds 7 and 3 unchanged at 606 and 605 */
  var glance = function () { var hot = 0, r = play(boot('low_power'), 'pwr_raise_power', { react_s: 3, glance: 3, tap_s: 0.7, max_min: 120, watch: function (s2) { var q = s2.instruments.tavg; hot = Math.max(hot, (q && typeof q === 'object' ? q.value : q) * 1.8 + 32); } }); r.hot = hot; return r; }, gl = glance();
  ck('a player who taps whenever the line says so stays under 616 steps and 588 °F and seldom has to put the rods back in (2 INSERT holds at most: MEASURED 1, and 5 with the injection below; the lines ask for holds now, so a count of taps saw nothing)', good(gl) && (gl.ins || 0) <= 2 && gl.bank < 616 && gl.hot < 588, say(gl) + '; ' + gl.hot.toFixed(0) + ' °F at most');
  var w3 = RD.MANUAL_PROCEDURES.pwr2.filter(function (p) { return p.id === 'pwr_raise_power'; })[0].steps[2].do.filter(function (d) { return d.hold && /WITHDRAW/.test(d.t); })[0], kl = w3.line; var glw = gl.worst; w3.line = kl.replace('above −5.0', 'above +12.0'); if (w3.line === kl) throw new Error('the injection changes nothing'); var kw = [].concat(w3.when)[0], kv = kw.v, ko = kw.off; if (typeof kv !== 'number' || typeof ko !== 'number') throw new Error('the rule has no reading and no end'); kw.v = 6.667; kw.off = 6.7; gl = glance(); w3.line = kl; kw.v = kv; kw.off = ko; ck('   red when broken: the rule asks for +12.0 in place of −3.0', !((gl.ins || 0) <= 2 && gl.bank < 616 && gl.hot < 588), say(gl) + '; ' + gl.hot.toFixed(0) + ' °F at most');
  /* RATE 20 and LOAD 100 before the walkthrough asks for either (2026-12-24): the card asks for RATE 2 first. Red: nothing asks for it, and the plant trips on the way up */
  var early = function () { var v5 = boot('low_power'); v5.running = true; v5.tick(); v5.handleCommand({ action: 'set_load_rate', mwe_per_min: 20 }); v5.handleCommand({ action: 'set_load_target', mwe: 100 }); return play(v5, 'pwr_raise_power', { react_s: 3, max_min: 90 }); }, e5 = early();
  ck('Raise Power, Load 100 at Load rate 20 before step 1: sent back to Load rate 2, and finished', good(e5), say(e5));
  var S5 = RD.MANUAL_PROCEDURES.pwr2.filter(function (p) { return p.id === 'pwr_raise_power'; })[0].steps, was5 = S5.map(function (q) { return q.do; });
  S5.forEach(function (q) { q.do = q.do.filter(function (d) { return !/Load rate on the Turbine tab does not read 2/.test(d.t); }); }); e5 = early(); S5.forEach(function (q, i) { q.do = was5[i]; }); ck('   red when broken: nothing asks for Load rate 2', !good(e5), say(e5));
  /* the turbine trips while the load is on its way to 50: the line says LATCH. 140 plant-minutes, not 70, since a trip sets Load to 0 (2026-12-26): the climb at 2 MW a minute starts again from nothing */
  var trip = function () { var v2 = boot('low_power'), d = 0; return play(v2, 'pwr_raise_power', { react_s: 3, max_min: 140, watch: function (s2, o, st) { if (st === 2 && !d && s2.control_state.load_target_mwe > 40) { d = 1; v2.engine.eng.tb.tripped = true; } if (d && !v2.engine.eng.tb.tripped) o.latched = 1; } }); }, tr = trip();
  ck('the turbine trips in Raise Power 3: LATCH is asked for and the walkthrough is finished', good(tr) && tr.latched === 1, say(tr));
  var d6 = RD.MANUAL_PROCEDURES.pwr2.filter(function (p) { return p.id === 'pwr_raise_power'; })[0].steps[2].do, fl = d6.shift(); tr = trip(); d6.unshift(fl); ck('   red when broken: nothing asks for LATCH', !(good(tr) && tr.latched), say(tr));
  /* 200 plant-minutes away with the boron still going in, before Lower Power 5 */
  var l5 = play(boot('hot_full_power'), 'pwr_lower_power', { react_s: 3, max_min: 500, idle: [4, 200] }); ck('Lower Power, 200 plant-minutes away before step 5: finished', good(l5), say(l5));
  ck('the line changes at most 6 times in any plant-minute of one step', Math.max(a.worst, h.worst, b.worst, glw) <= 6, [a.worst, h.worst, b.worst, glw].join(', '));   /* `glw`: the ride on the real card, not the broken one after it */
  var keep = S.now; S.now = function (st, row, dm) { return keep(st, row, dm, null); };
  var x = play(boot('low_power'), 'pwr_raise_power', { react_s: 3, max_min: 90 }); S.now = keep; ck('   red when broken: the rules never reach the line', !good(x), say(x));
  var k2 = S.lineAct; S.lineAct = function (st, row, c) { return k2(st, row, c).replace(/ until it reads .*, then let go\./, '.'); };
  x = play(boot('low_power'), 'pwr_raise_power', { react_s: 3, max_min: 90 }); S.lineAct = k2; ck('   red when broken: the line does not say when to let go', !good(x), say(x) + (x.unknown.length ? '; not understood: ' + x.unknown[0] : ''));
}
console.log('\n  run_ckl_phone_line: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
