/* lesson_harness.js: how Lesson 1 is played by a test. run_lesson.js and run_lesson_controls.js both use it.
 * FULL STACK through the service: free-play plant at full power, real broadcasts, the real clock changes, RD.LessonRunner as
 * the page feeds it. It holds the injections, the rules a sentence is checked with (CLAIMS), and play(), which can start from
 * a point saved in an earlier ride (`marks`, `start`). */
'use strict';
const path = require('path');
global.window = global;
const RD = require('./load_pwr2.js');
['layers/instructor_layer.js', 'layers/simulation_service.js', 'scenarios/lesson_shut_down.js', 'ui/lesson_runner.js']
  .forEach(f => require(path.join(__dirname, '..', f)));
const ID = 'lesson_shut_down', DEF = RD.LESSONS[ID], P = RD.LessonRunner.prototype, stepOf = id => DEF.steps.find(s => s.id === id);
const INJ = (process.argv.find(a => a.startsWith('--inject=')) || '').slice(9), LINES = process.argv.includes('--lines');
let DEAD = 0, HALF = 0;
const INJECT = {
  long:    () => { stepOf('hot_leg').ask += ' Take all the time you need.'; },
  number:  () => { stepOf('tower').yes = 'The turbine makes 97 MW.'; stepOf('steam').yes = 'OUTPUT reads 97 MW.'; },
  silent:  () => { P.elsewhere = () => false; },
  names:   () => { stepOf('hot_leg').ask = stepOf('hot_leg').ask.replace(/ by a nuclear reaction/, ''); },
  norods:  () => { stepOf('scram').ask = 'Press SCRAM on the ROD CONTROL card, then press it again within 3 seconds.'; },
  back4:   () => { const f = P.feed; P.feed = function (s, w, e) { this.from = Math.max(this.from, 3); if (this.tripT != null) this.from = 3; f.call(this, s, w, e); }; },
  noskip:  () => { const f = P.facts; P.facts = function () { const x = f.call(this); x.skipped = false; return x; }; },
  lag:     () => { const f = P.feed; P.feed = function (s, w, e) { const t = this.tpl; if (t && !/left/.test(t)) this.tpl = this.line; f.call(this, s, w, e); }; },
  frozen:  () => { stepOf('hold').ask = 'The clock runs at 5× for 3 minutes. Watch AVG COOLANT TEMPERATURE.'; },
  deaf:    () => { stepOf('hold').yes = 'AVG COOLANT TEMPERATURE was {tavg0} °F and is {=tavg} °F now.'; },
  alarms:  () => { stepOf('scram').yes = 'The rods are in and the reactor is shut down.'; },
  hours:   () => { stepOf('nocool').yes = 'With no water fed at all, the fuel would be damaged in about 2 hours.'; },
  second:  () => { const f = P.view; P.view = function () { const v = f.call(this); v.now = 'press Go on.'; return v; }; },
  runson:  () => { P.speed = function () { const w = this.wait; return !w || this.over5 ? null : this.phase === 'ask' ? (this.wall - w.at > 2000 ? 5 : null) : 1; }; },
  noflat:  () => { stepOf('end').ask = 'A reactor that is shut down still has to be cooled.'; },
  nowrong: () => { delete stepOf('valve').no['*']; },
  short:   () => { stepOf('hold').seconds = 60; },
  boxonly: () => { stepOf('hot_leg').targets[0].pipes = []; },
  pipeno:  () => { delete stepOf('steam').anyPipe; delete stepOf('steam').anyItem; },
  cold2:   () => { delete DEF.near; },
  condno:  () => { delete stepOf('tower').anyItem; },
  takes:   () => { stepOf('tower').ask = 'The condenser cools the used steam back to water. Click where loop three takes that heat.'; },
  clicked: () => { DEF.steps.forEach(s => { delete s.yesShown; }); },
  unshown: () => { const f = P.showMe; P.showMe = function () { f.call(this); if (this.step().move === 'point') this.shown = false; }; },
  pumpgone: () => { DEF.pumpOff = ''; stepOf('scram').yes = 'The rods are in and the reactor is shut down. The alarms are expected and need no action.'; },
  latched: () => { DEF.refusals = {}; },
  nownow:  () => { stepOf('nocool').more = 'FEED FLOW reads 0.'; stepOf('nocool').yes = 'With no water fed at all, the fuel would be damaged in about 4 hours.'; },
  megawatt: () => { const f = P.facts; P.facts = function () { const x = f.call(this); x.decayMw *= 2; return x; }; },
  bright:  () => { stepOf('minute').scope = null; },
  unlit:   () => { stepOf('hold').outline = []; },
  decay:   () => { stepOf('fades').ask = 'Decay heat is about 6 % of full power now. It fades for days.'; },
  strand:  () => { stepOf('valve').ready = r => r.dump > 0; const g = P.goOn; P.goOn = function () { if (!this.holding) g.call(this); }; },
  early:   () => { const f = P.feed; P.feed = function (s, w, e) { const n = this.step().id; if (n === 'hot_leg' || n === 'steam') { s = Object.assign({}, s, { rps_state: {} }); } f.call(this, s, w, e); }; },
  slow:    () => { P.speed = () => null; },
  rewind:  () => { const f = P.feed; P.feed = function (s, w, e) { if (this.tripT != null) s = Object.assign({}, s, { rps_state: { scrammed: true } }); f.call(this, s, w, e); }; },
  stale:   () => { P.unready = () => false; },
  fullpower: () => { stepOf('scram').moreYes = 'CONTROL ROD POSITION reads {rods} of {rodsFull}. At full power it read {rods0}.'; },
  keeplist: () => { P.forget = () => {}; },
  pumpline: () => { stepOf('source').no.rcp = 'The pump does add a little heat as it moves the water.'; },
  credit:  () => { stepOf('scram').foundSelf = stepOf('scram').found; },
  mgself:  () => { stepOf('scram').foundMg = stepOf('scram').foundSelf; },
  mgzero:  () => { const f = P.feed; P.feed = function (s, w, e) { f.call(this, s, w, e); if (this.tripT == null) this.base.rods = this.r.rods; }; },
  promise: () => { P.playerSpeed = function () { this.over5 = true; this.mine = true; if (this.wait) this.wait.fast = false; }; },
  /* the fault of 2026-12-23: the caption going back at the trip was called a lapse, over the line that says the reactor is shut down */
  lapse:   () => { const f = P.feed; P.feed = function (s, w, e) { const had = this.armed && this.step().id === 'scram'; f.call(this, s, w, e); if (had && this.phase === 'falling') this.gone = w; if (this.gone && this.phase === 'yes' && w - this.gone >= 500) { this.gone = 0; this.say(this.step().lapsed); } }; },
  melts:   () => { const f = P.feed; P.feed = function (s, w, e) { f.call(this, s, w, e); if (this.phase === 'yes' && this.step().id === 'source' && w - this.lineAt > 3000) this.say(this.step().ask); }; },
  whystays: () => { P.accepted = () => {}; },
  /* the critic's findings of 2026-12-23 */
  msivdump: () => { const f = P.facts; P.facts = function () { const x = f.call(this); x.dumpOn = x.dump > 0; x.msiv = true; return x; }; },
  blockshut: () => { const f = P.facts; P.facts = function () { const x = f.call(this); x.afwOpen = true; return x; }; },
  handvalve: () => { const f = P.facts; P.facts = function () { const x = f.call(this); x.dumpHand = x.advHand = false; return x; }; },
  leaves:  () => { const f = P.facts; P.facts = function () { const x = f.call(this); x.leaving = true; return x; }; },
  oldrestore: () => { delete DEF.refusals.restore; },
  mutereset: () => { const f = P.command; P.command = function (c) { if (c.action !== 'reset_rps') f.call(this, c); }; },
  muteout: () => { DEF.aside.out = DEF.refusals.insert; },
  units:   () => { stepOf('steam').moreYes = 'OUTPUT is on the TURBINE-GENERATOR card at the right.'; },
  jargon:  () => { DEF.plain.ims2immk7ks = ['Average Coolant Temperature', 'Tavg, the average of hot and cold leg.']; delete DEF.plain.imrmssto6d; },
  /* 2026-12-23: a rule that matches nothing, a false sentence no rule covers, a saved start that forgets something, step 11's texts */
  deadrule: () => { DEAD = 1; },
  noturbine: () => { stepOf('minute').more = 'The turbine is still turning at full speed and makes 100 MW.'; },
  halfsaved: () => { HALF = 1; },
  nosave: () => { HALF = 2; },
  alarming: () => { const f = P.facts; P.facts = function () { const x = f.call(this); x.sg = 0; return x; }; },
  mutevalve: () => { const st = stepOf('nocool'), f = st.more; st.more = r => f(r).replace(/ The valve after that pump.*/, ''); },
  outlined: () => { const st = stepOf('nocool'); st.outline = r => [{ frame: ['ims3wv8ph9p', 'imrsgkz4lq0'] }, { frame: ['imrmssto6d'] }].concat(r.afwOpen ? [] : [{ frame: ['imrpp2g2m8k'] }]); },
  allfull: () => { const f = P.facts; P.facts = function () { const x = f.call(this); x.sg = 90; return x; }; },
  dumpaside: () => { DEF.aside.dump = 'You changed the steam dump.'; }
};
if (INJ) { if (!INJECT[INJ]) { console.error('unknown injection ' + INJ); process.exit(2); } INJECT[INJ](); }
const tally = { pass: 0, fail: 0 };
const ck = (n, ok, got) => { ok ? tally.pass++ : tally.fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok && !got ? '' : ' :: ' + got)); };

/* WHAT A SENTENCE CLAIMS, AGAINST THE ENGINE'S OWN STATE (critic, 2026-12-23): every line, longer text and finding on every route goes through
 * this list, and run_lesson_controls.js uses each control of the board once before each step. [words, is it true]; T true state, I instruments, C controls.
 * `MATCHED` counts, rule by rule, the sentences it was used on: a rule nothing matches checks nothing. */
const steamOut = T => (T.msiv_open && T.steam_dump_valve_pct > .4) || T.adv_flow_kgs > .01 || T.sg_safety_open;
const CLAIMS = [
  [/steam dump (sends|is still open|let)|It is the one named DUMP/, T => T.msiv_open && T.steam_dump_valve_pct > .4],
  [/atmospheric dump (lets|let )|It is the one named ADV/, T => T.adv_flow_kgs > .01],
  [/Steam (is still leaving|still leaves) through/, T => T.msiv_open && T.steam_dump_valve_pct > .4 || T.adv_flow_kgs > .01],
  [/(steam|atmospheric) dump opened by itself|valve that opened by itself|so it opened another valve/, (T, I, C) => T.msiv_open && T.steam_dump_valve_pct > .4 ? C.steam_dump_mode !== 'manual' : C.adv_mode !== 'manual'],
  [/You set this valve by hand/, (T, I, C) => C.steam_dump_mode === 'manual' || C.adv_mode === 'manual'],
  [/Steam is still carrying|Steam carried heat away|with steam still leaving|^Heat is leaving|Steam is leaving through the atm/, (T, I, C, c) => c.out < 90],
  [/main steam valve is shut|while it is shut|valve before it is shut/, T => !T.msiv_open],
  [/not happening now/, T => T.afw_flow_normalized > .005 || T.fw_flow_normalized > .005 || T.afw_pump_running && !T.afw_blocked],
  [/still holds plenty of water/, T => T.sg_level_pct > 40],
  [/is feeding the steam generator|FEED FLOW shows water/, T => T.afw_flow_normalized > .005 || T.fw_flow_normalized > .005],
  [/No water can reach the steam generator/, T => T.afw_blocked && T.fw_flow_normalized < .02],
  [/valve after that pump is shut/, T => T.afw_blocked],
  [/No feed pump is running/, T => !T.afw_pump_running && T.fw_flow_normalized < .02],
  [/The steam turns the turbine|Steam turns it/, (T, I) => !T.turbine_tripped && I.mwe_output > 1],
  [/plant shut off the steam to the turbine|the turbine has stopped/, T => T.turbine_tripped],
  [/reactor is shut down|rods are in and/, (T, I, C) => T.reactivity_pcm < -1000 && T.power_pct < 8 && C.rod_groups[0].steps < 5],
  [/rods stay in|put all the rods in/, (T, I, C) => C.rod_groups[0].steps === 0],
  [/reaction has almost stopped/, T => T.power_pct < 1.5],
  [/pump does add/, T => T.pump_running], [/pump is off|pump is stopped/, T => !T.pump_running],
  [/leaves at|leaves at .* comes back/, T => T.thot_c > T.tcold_c + 5]
];
if (DEAD) CLAIMS[1][0] = /never said in this lesson/;
const MATCHED = CLAIMS.map(() => 0);
/* A RIDE SAVED AT A STEP: the plant by the product's own saveState, the service's other fields (cadence, the last broadcast it compares with,
 * the rewind points), the protection's last report (a loaded plant has none until it is stepped, so LATCH is taken where the
 * running plant refuses it) and the lesson's, copied. run_lesson_controls.js proves that a ride from here is the replayed one, to the last digit. */
const PARTS = ['engine', 'layer', 'instructor', 'subscribers', '_timer', 'checkpoints'], own = (x, not) => { const o = {}; Object.keys(x).forEach(k => { if (!not.includes(k) && typeof x[k] !== 'function') o[k] = x[k]; }); return structuredClone(o); };
const freeze = (svc, L, R, vars) => ({ plant: structuredClone(svc.saveState()), svc: own(svc, PARTS), rps: structuredClone(svc.engine.eng.rpsReport), cps: svc.checkpoints.slice(), L: own(L, ['def']), R: structuredClone(R), vars: structuredClone(vars) });
const thaw = (z, svc, L, R) => {
  svc.loadState(structuredClone(z.plant)); Object.assign(svc, structuredClone(z.svc)); svc.engine.eng.rpsReport = structuredClone(z.rps); if (HALF === 1) svc.broadcastMs = 50; svc.checkpoints = z.cps.slice();
  Object.assign(L, structuredClone(z.L)); const name = R.name; Object.assign(R, structuredClone(z.R)); R.name = name;
};
/* `on(step, api)` is called once per step when its question is up, after `wait` seconds of the player's time. */
function play(name, on, o) {
  o = o || {};
  const svc = new RD.SimulationService({ seed: o.seed || 42 });
  svc.selectPlant('pwr2', 'hot_full_power'); svc.running = true;
  const L = new RD.LessonRunner(DEF), R = { name, lines: [], bad: [], lag: [], steps: [], more: {}, at: {}, speeds: [], silent: [], fell: [], untrue: [], stood: {}, end: false };
  const claim = { out: 1e9, seen: {}, wait: [] };
  const lies = t => CLAIMS.some(([re, ok]) => re.test(t) && !ok(live.true_state, live.instruments, live.control_state, claim));
  /* a false sentence counts when it still stands, and is still false, two seconds later: the DUMP reading runs down for 1.7 s after the valve has shut (MEASURED 2026-12-23) */
  const truth = t => { if (t) CLAIMS.forEach(([re], k) => { if (re.test(t)) MATCHED[k]++; }); if (t && !claim.seen[t] && lies(t)) { claim.seen[t] = 1; claim.wait.push({ t, wall, at: live.true_state.sim_time_s }); } };
  let since = 0, wall = 0, last = null, stands = null, seen = '', due = 0, live = null, raised = -9e9, lastFlash = 0, sc = [];
  const cmd = c => { L.command(c); if (live) note(); try { return svc.handleCommand(c); } catch (e) { return null; } };
  const note = () => {
    const v = L.view(); if (v.more.length > 420 || /[{}]|NaN|undefined|null/.test(v.more)) R.bad.push('longer text, ' + v.more.length + ': ' + v.more);
    if (v.more && R.more[v.stepId + v.phase] === undefined) R.more[v.stepId + v.phase] = v.more;
    if (v.stepId === 'nocool' && v.more && /outlined valve/.test(v.more) !== v.outline.some(o => o.includes('imrpp2g2m8k'))) R.bad.push('the aux feed valve is outlined and not spoken of, or the reverse: ' + v.more);
    truth(v.more); if (v.list.length !== claim.n) { claim.n = v.list.length; truth(v.list[claim.n - 1]); }
    if (v.line === last) return; last = v.line; truth(v.line);
    const f = L.facts(), said = L.flash !== lastFlash; lastFlash = L.flash;      // `said`: the line has just appeared, not a number in it that followed the board
    R.lines.push({ wall, t: f.t, step: v.stepId, line: v.line, said, acc: svc.timeAcceleration });
    if (!v.line || v.line.length > 96 || /[{}]|NaN|undefined/.test(v.line)) R.bad.push((v.line || 'null').length + ' chars: ' + v.line);
    /* the numbers, against the instruments themselves */
    const i = live.instruments, near = (re, x, tol) => { const m = re.exec(v.line); if (m && Math.abs(+m[1] - x) > tol) R.bad.push(m[0] + ' but the plant has ' + x + ' :: ' + v.line); };
    near(/leaves at (\d+) °F/, i.thot * 1.8 + 32, 0.51); near(/back at (\d+) °F/, i.tcold * 1.8 + 32, 0.51); near(/pipe reads (\d+) °F/, i.tcold * 1.8 + 32, 0.51);
    near(/OUTPUT reads (\d+) MW/, i.mwe_output, 0.51); near(/makes (\d+) MW/, i.mwe_output, 0.51); if (said) near(/REACTOR POWER read ([\d.]+) %/, i.power_range, 0.051);
    if (said) near(/TEMPERATURE was \d+ °F and is (\d+) °F/, i.tavg * 1.8 + 32, 0.51);
    if (said) near(/It read (\d+) % when you clicked\. The steam dump/, i.steam_dump_valve, 0.51); if (said) near(/about (\d+) % of full power now/, live.true_state.decay_heat_pct, 0.51);
  };
  const api = {
    L, svc, R, cmd,
    /* a click must change the line or, with a Go on key up, flash it */
    click: fn => { const a = L.view(); fn(); const b = L.view(); if (a.line === b.line && a.flash === b.flash) R.silent.push(a.stepId + ': ' + a.line); note(); },
    point: id => api.click(() => L.point(id)), other: it => api.click(() => L.elsewhere(it || 'imrppx5n1ay')),
    go: () => { L.goOn(); note(); }, scram: () => cmd({ action: 'scram' }), after: (s, fn) => sc.push({ w: wall + s, fn })
  };
  /* what the player does now: the call to `on`, and Go on when it says so */
  const turn = v => { due = 0; if (v.over) R.end = true; else if ((o.again = on(v.stepId, v.phase, api, v)) === false && o.retry) due = wall + (v.stepId === 'steam' ? 13 : 5); else if (o.again !== false && (v.phase === 'yes' || L.step().move === 'go' || L.aside)) { api.go(); if (L.view().phase === v.phase && L.n + v.phase === seen) due = wall + 3; } };
  if (o.start) {
    thaw(o.start, svc, L, R); const z = structuredClone(o.start.vars);
    ({ since, wall, last, stands, seen, live, raised, lastFlash } = z); Object.assign(claim, z.claim); turn(L.view());
  }
  for (let n = 0; n < 60000 && !R.end; n++) {
    const ms = svc.broadcastMs;
    live = svc.tick(); wall += ms / 1000;
    claim.out = steamOut(live.true_state) ? 0 : claim.out + live.true_state.sim_time_s - (claim.t || 0); claim.t = live.true_state.sim_time_s;
    L.feed(live, wall * 1000, { running: !api.paused, armed: !!api.armed, warpOk: o.warp !== false });
    L.take().forEach(cmd);
    claim.wait = claim.wait.filter(x => { if (wall < x.wall + 2) return true; const v = L.view(); if ((v.line === x.t || v.more === x.t || v.list.includes(x.t)) && lies(x.t)) R.untrue.push('T+' + x.at.toFixed(0) + ' ' + x.t); else delete claim.seen[x.t]; return false; });
    const want = L.speed();
    /* a line that says "reads" says what the board says, at every broadcast it stands */
    const li = L.view().line, ck2 = (re, x) => { const m = re.exec(li); if (m && +m[1] !== Math.round(x)) R.lag.push(m[0] + ' / ' + Math.round(x)); };
    ck2(/leaves at (\d+) °F/, live.instruments.thot * 1.8 + 32); ck2(/back at (\d+) °F/, live.instruments.tcold * 1.8 + 32); ck2(/OUTPUT reads (\d+) MW/, live.instruments.mwe_output);
    if ('now' in L.view()) R.lag.push('a second task on the Instructor tab: ' + L.view().now);
    if (want != null && svc.timeAcceleration !== want && (want < svc.timeAcceleration || wall - raised > 3)) { raised = wall; svc.handleCommand({ action: 'set_speed', value: want }); }
    note();
    sc = sc.filter(x => { if (wall < x.w) return true; x.fn(); return false; });
    if (L.step().id === 'valve' && L.asking() && !L.aside && !(L.r.dump >= 1 && L.r.msiv) && L.r.adv < 1) R.bad.push('T+' + L.r.t.toFixed(0) + ' asks for an open valve with both at 0 %');
    if (/\b0 % open/.test(L.view().line)) R.bad.push(L.view().line);
    /* what the lesson said when a step was done stands, word for word (its readings may follow the board), until the player goes on */
    { const w = L.view(), words = t => t.replace(/[\d.]+/g, '#'), key = L.n + '|' + w.stepId;
      if (w.phase !== 'yes') stands = null;
      else if (!L.aside && !L.paused) {
        if (!stands || stands.key !== key) stands = { key, line: words(w.line), more: words(w.more), wall };
        else if (words(w.line) !== stands.line || words(w.more) !== stands.more) { R.fell.push(w.stepId + ' after ' + (wall - stands.wall).toFixed(1) + ' s: ' + w.line + ' / ' + w.more); stands = { key, line: words(w.line), more: words(w.more), wall: stands.wall }; }
        R.stood[w.stepId] = wall - stands.wall;
      } }
    const v = L.view(), k = L.n + v.phase + (L.holding ? 'h' : '');
    if (o.sweep && L.holding && wall - since > 40) api.go();      // no valve opens: Go on, as the line says
    if (k !== seen) { seen = k; since = wall; due = wall + (o.pace || 5); if (v.phase === 'ask') { R.steps.push(v.stepId); R.at[v.stepId] = { t: L.r.t, wall }; } else if (v.phase === 'yes') R.at[v.stepId + '!'] = { t: L.r.t, wall }; }
    if (due && wall >= due) {
      if (o.marks && v.phase === 'ask' && o.marks.includes(v.stepId) && !o.saved[v.stepId] && !(HALF === 2 && v.stepId === 'hold')) o.saved[v.stepId] = freeze(svc, L, R, { since, wall, last, stands, seen, live, raised, lastFlash, claim });
      turn(v);
    }
    if (wall > (o.max || 1500)) break;
  }
  R.list = L.list.slice(); R.wall = wall; R.t = L.r.t; R.last = L.view().line; R.L = L; R.svc = svc;
  if (LINES && !o.quiet) { console.log('\n--- ' + name); R.lines.forEach(x => console.log(x.wall.toFixed(0).padStart(5) + ' s  T+' + x.t.toFixed(0).padStart(4) + '  ' + String(x.acc) + 'x  ' + x.step.padEnd(8) + String((x.line || '').length).padStart(3) + '  ' + x.line)); console.log(R.list.map(x => '   - ' + x).join('\n')); }
  if (o.sweep) return R;
  ck(name + ': says nothing that the plant contradicts', !R.untrue.length, R.untrue.slice(0, 4).join(' | '));
  ck(name + ': reaches the end', R.end, 'stopped on ' + L.step().id + ' (' + R.last + ') at ' + wall.toFixed(0) + ' s; T+' + R.t.toFixed(0));
  ck(name + ': every line fits 96 characters and reads the board', !R.bad.length, R.bad.join(' | '));
  ck(name + ': "reads" is what the board reads for as long as the line stands, and there is one task', !R.lag.length, R.lag.slice(0, 3).join(' | '));
  ck(name + ': the line that answers a step stands until the player goes on', !R.fell.length, R.fell.slice(0, 3).join(' | '));
  ck(name + ': no click is met with silence', !R.silent.length, R.silent.join(' | '));
  return R;
}
const has = (R, re) => R.lines.some(x => re.test(x.line));
/* the whole ride in one string: every line with its clocks, and the plant it ends on */
/* keys in order and nulls out: a loaded plant writes the same fields in another order, and an unset one as null */
const tidy = (k, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.keys(x).sort().reduce((o, n) => { if (x[n] != null) o[n] = x[n]; return o; }, {}) : x;
const ride = R => JSON.stringify([R.lines, R.list, R.bad, R.lag, R.steps, R.untrue, R.end, R.wall, R.t, R.svc.engine.saveState(), R.svc.layer.saveState()], tidy);
const right = (id, phase, a) => {
  if (phase !== 'ask') return;
  const st = DEF.steps.find(s => s.id === id);
  if (id === 'scram') a.scram();
  else if (st.move === 'point' && !a.L.holding) a.point((typeof st.right === 'function' ? st.right(a.L.facts()) : st.right)[0]);
  else if (id === 'expect') a.click(() => a.L.choose(a.pick || 'cooler'));
  else if (id === 'nocool') a.click(() => a.L.choose(a.R.soon || 'days'));
};
const ALL = DEF.steps.map(s => s.id).join();


const done = () => {
  console.log(tally.pass + ' passed, ' + tally.fail + ' failed');
  if (INJ) { console.log(tally.fail ? 'CAUGHT ' + INJ : 'MISSED ' + INJ); process.exit(tally.fail ? 0 : 1); }
  process.exit(tally.fail ? 1 : 0);
};
module.exports = { RD, DEF, CLAIMS, MATCHED, INJ, LINES, stepOf, ck, play, has, right, ride, ALL, done };
