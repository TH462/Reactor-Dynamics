/* run_lesson.js: Lesson 1 (scenarios/lesson_shut_down.js) played FULL STACK through the service: free-play plant at full power,
 * real broadcasts, the real clock changes, RD.LessonRunner exactly as the page feeds it. No DOM (verify_lesson_ui.js has that).
 *
 *   node test/run_lesson.js [--lines]          --lines prints every line of the three main routes with its clocks
 *   node test/run_lesson.js --inject=<name>    breaks one thing; exits 0 only when the gate CAUGHT it
 *
 * ROUTES  right (does what is asked) · wrong (every wrong part, then somewhere else on the board, then the right part) ·
 *         idle (does nothing for 4 minutes on every step) · and the ways off the path.
 * On every route: each line is 96 characters or fewer, every number in it is what the instruments read at that broadcast, and
 * the lesson reaches its end. */
'use strict';
const path = require('path');
global.window = global;
const RD = require('./load_pwr2.js');
['layers/instructor_layer.js', 'layers/simulation_service.js', 'scenarios/lesson_shut_down.js', 'ui/lesson_runner.js']
  .forEach(f => require(path.join(__dirname, '..', f)));
const ID = 'lesson_shut_down', DEF = RD.LESSONS[ID], P = RD.LessonRunner.prototype, stepOf = id => DEF.steps.find(s => s.id === id);
const INJ = (process.argv.find(a => a.startsWith('--inject=')) || '').slice(9), LINES = process.argv.includes('--lines');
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
  dumpaside: () => { DEF.aside.dump = 'You changed the steam dump.'; }
};
if (INJ) { if (!INJECT[INJ]) { console.error('unknown injection ' + INJ); process.exit(2); } INJECT[INJ](); }
let pass = 0, fail = 0;
const ck = (n, ok, got) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok && !got ? '' : ' :: ' + got)); };

/* `on(step, api)` is called once per step when its question is up, after `wait` seconds of the player's time. */
function play(name, on, o) {
  o = o || {};
  const svc = new RD.SimulationService({ seed: o.seed || 42 });
  svc.selectPlant('pwr2', 'hot_full_power'); svc.running = true;
  const L = new RD.LessonRunner(DEF), R = { name, lines: [], bad: [], lag: [], steps: [], more: {}, at: {}, speeds: [], silent: [], fell: [], stood: {}, end: false };
  let wall = 0, last = null, stands = null, seen = '', due = 0, live = null, raised = -9e9, lastFlash = 0, sc = [];
  const cmd = c => { L.command(c); if (live) note(); try { return svc.handleCommand(c); } catch (e) { return null; } };
  const note = () => {
    const v = L.view(); if (v.more.length > 420 || /[{}]|NaN|undefined|null/.test(v.more)) R.bad.push('longer text, ' + v.more.length + ': ' + v.more);
    if (v.more && R.more[v.stepId + v.phase] === undefined) R.more[v.stepId + v.phase] = v.more;
    if (v.line === last) return; last = v.line;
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
  for (let n = 0; n < 60000 && !R.end; n++) {
    const ms = svc.broadcastMs;
    live = svc.tick(); wall += ms / 1000;
    L.feed(live, wall * 1000, { running: !api.paused, armed: !!api.armed, warpOk: o.warp !== false });
    L.take().forEach(cmd);
    const want = L.speed();
    /* a line that says "reads" says what the board says, at every broadcast it stands */
    const li = L.view().line, ck2 = (re, x) => { const m = re.exec(li); if (m && +m[1] !== Math.round(x)) R.lag.push(m[0] + ' / ' + Math.round(x)); };
    ck2(/leaves at (\d+) °F/, live.instruments.thot * 1.8 + 32); ck2(/back at (\d+) °F/, live.instruments.tcold * 1.8 + 32); ck2(/OUTPUT reads (\d+) MW/, live.instruments.mwe_output);
    if ('now' in L.view()) R.lag.push('a second task on the Instructor tab: ' + L.view().now);
    if (want != null && svc.timeAcceleration !== want && (want < svc.timeAcceleration || wall - raised > 3)) { raised = wall; svc.handleCommand({ action: 'set_speed', value: want }); }
    note();
    sc = sc.filter(x => { if (wall < x.w) return true; x.fn(); return false; });
    if (L.step().id === 'valve' && L.asking() && !L.aside && L.r.dump < 1 && L.r.adv < 1) R.bad.push('T+' + L.r.t.toFixed(0) + ' asks for an open valve with both at 0 %');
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
    if (k !== seen) { seen = k; due = wall + (o.pace || 5); if (v.phase === 'ask') { R.steps.push(v.stepId); R.at[v.stepId] = { t: L.r.t, wall }; } else if (v.phase === 'yes') R.at[v.stepId + '!'] = { t: L.r.t, wall }; }
    if (due && wall >= due) { due = 0; if (v.over) R.end = true; else if (on(v.stepId, v.phase, api, v) !== false && (v.phase === 'yes' || L.step().move === 'go' || L.aside)) { api.go(); if (L.view().phase === v.phase && L.n + v.phase === seen) due = wall + 3; } }
    if (wall > (o.max || 1500)) break;
  }
  R.list = L.list.slice(); R.wall = wall; R.t = L.r.t; R.last = L.view().line; R.L = L; R.svc = svc;
  if (LINES && !o.quiet) { console.log('\n--- ' + name); R.lines.forEach(x => console.log(x.wall.toFixed(0).padStart(5) + ' s  T+' + x.t.toFixed(0).padStart(4) + '  ' + String(x.acc) + 'x  ' + x.step.padEnd(8) + String((x.line || '').length).padStart(3) + '  ' + x.line)); console.log(R.list.map(x => '   - ' + x).join('\n')); }
  ck(name + ': reaches the end', R.end, 'stopped on ' + L.step().id + ' (' + R.last + ') at ' + wall.toFixed(0) + ' s; T+' + R.t.toFixed(0));
  ck(name + ': every line fits 96 characters and reads the board', !R.bad.length, R.bad.join(' | '));
  ck(name + ': "reads" is what the board reads for as long as the line stands, and there is one task', !R.lag.length, R.lag.slice(0, 3).join(' | '));
  ck(name + ': the line that answers a step stands until the player goes on', !R.fell.length, R.fell.slice(0, 3).join(' | '));
  ck(name + ': no click is met with silence', !R.silent.length, R.silent.join(' | '));
  return R;
}
const has = (R, re) => R.lines.some(x => re.test(x.line));
const right = (id, phase, a) => {
  if (phase !== 'ask') return;
  const st = DEF.steps.find(s => s.id === id);
  if (id === 'scram') a.scram();
  else if (st.move === 'point' && !a.L.holding) a.point((typeof st.right === 'function' ? st.right(a.L.facts()) : st.right)[0]);
  else if (id === 'expect') a.click(() => a.L.choose(a.pick || 'cooler'));
  else if (id === 'nocool') a.click(() => a.L.choose(a.R.soon || 'days'));
};
const ALL = DEF.steps.map(s => s.id).join();

/* ---- 1 right */
const A = play('right', right);
ck('right: the twelve steps in order', A.steps.join() === ALL, A.steps.join());
ck('right: the first minute ends 60 plant-seconds after the shutdown', Math.abs(A.at['minute!'].t - A.L.tripT - 60) < 3, (A.at['minute!'].t - A.L.tripT).toFixed(1) + ' s');
ck('right: the second wait is 120 plant-seconds', Math.abs(A.at['hold!'].t - A.at.hold.t - 120) < 3, (A.at['hold!'].t - A.at.hold.t).toFixed(1) + ' s');
ck('right: at 5x that wait takes 20 to 32 s of the player\'s time', (w => w > 20 && w < 32)(A.at['hold!'].wall - A.at.hold.wall), (A.at['hold!'].wall - A.at.hold.wall).toFixed(0) + ' s');
ck('right: the clock is back at 1x when it is over', A.svc.timeAcceleration === 1, A.svc.timeAcceleration + 'x');
ck('right: each wait says plant time and counts down', ['minute', 'hold'].every(k => { const m = A.lines.filter(x => x.step === k).map(x => /(\d):(\d\d) of plant time left/.exec(x.line)).filter(Boolean).map(x => +x[1] * 60 + +x[2]); return m.length > 10 && m.every((x, i) => !i || x < m[i - 1]) && m[m.length - 1] < 5; }), A.lines.filter(x => x.step === 'hold').slice(0, 2).map(x => x.line).join(' | '));
ck('right: REACTOR POWER is under 1 % at one minute', has(A, /^One minute after shutdown REACTOR POWER read 0\.\d %/), A.lines.filter(x => /after shutdown REACTOR/.test(x.line)).map(x => x.line).join());
ck('right: the answer comes back to what the player expected, and the water did not cool', has(A, /^You expected cooler\. .* about the same\.$/) && /did not cool/.test(A.more.holdyes), A.lines.filter(x => /^You expected/.test(x.line)).map(x => x.line).join());
ck('right: "about 3 %" is said because the plant has it', has(A, /about 3 % of full power now/), A.lines.filter(x => /full power now/.test(x.line)).map(x => x.line).join());
ck('right: the list has a line for each finding', A.list.length === 11 && !A.list.some(x => /[{}]|undefined/.test(x)), A.list.length + ': ' + A.list.join(' / '));
ck('right: whole lesson, 5 s a step', A.wall > 90 && A.wall < 260, A.wall.toFixed(0) + ' s');
const words = A.lines.filter(x => x.said).map(x => x.line).concat(Object.values(A.more)).join(' ').split(/\s+/).length;
ck('right: every word read at 200 a minute, 3 s a click and the two waits come to 5.5 minutes or less', words / 200 + 22 * 3 / 60 + (A.at['hold!'].wall - A.at.hold.wall + A.at['minute!'].wall - A.at.minute.wall) / 60 <= 5.5, words + ' words');
ck('the reaction and the fuel are named on step 1', /[Ff]uel.*nuclear reaction/.test(stepOf('hot_leg').ask), stepOf('hot_leg').ask);
ck('before SCRAM: it shuts the reactor down, and the rods stop the reaction between the fuel', /SCRAM shuts the reactor down/.test(stepOf('scram').ask) && /Rods drop between the fuel and stop the reaction/.test(stepOf('scram').ask) && /neutrons, and the control rods absorb them/.test(stepOf('scram').more), stepOf('scram').ask);
ck('after SCRAM: the alarms are said to be expected, once', A.lines.filter(x => /alarms are expected and need no action/.test(x.line)).length === 1, '');
ck('the end says the lesson is complete and what to try next', /^Lesson complete\./.test(A.last) && /try next/.test(A.more.endask), A.last);
for (const pick of ['same', 'warmer']) {
  const E = play('expects ' + pick, (id, phase, a) => { a.pick = pick; right(id, phase, a); }, { quiet: true, seed: 7 });
  ck('expects ' + pick + ': the answer names it', has(E, pick === 'same' ? /^You expected the same and were right\./ : /^You expected warmer\. .* about the same\.$/), E.lines.filter(x => /^You expected/.test(x.line)).map(x => x.line).join());
}

ck('right: each of those lines was watched for 5 s', ['hot_leg', 'steam', 'tower', 'scram', 'valve', 'minute', 'hold', 'source'].every(k => A.stood[k] >= 4.8), JSON.stringify(A.stood));
/* SCRAM by the button: the caption goes back a broadcast before the trip shows. 5 s later the line still says the reactor is shut down. */
for (const gap of [0.15, 0.5, 1, 2]) {
  let after = '';
  const G = play('SCRAM pressed twice, ' + gap + ' s apart', (id, phase, a) => {
    if (id === 'scram' && phase === 'yes') { after = a.L.view().line; a.R.tripped = a.L.r.scrammed; }
    if (id === 'scram' && phase === 'ask') { a.armed = true; a.after(gap, () => { a.armed = false; }); a.after(gap + 0.1, a.scram); return; }
    right(id, phase, a);
  }, { quiet: true });
  ck('...5 s later the line still says the reactor is shut down, and it is', /reactor is shut down/.test(after) && G.tripped && !has(G, /button went back/), after);
}

/* ---- 2 wrong: every wrong part and a miss, on every step */
const wrongSeen = {};
const B = play('wrong', (id, phase, a) => {
  if (phase !== 'ask') { a.other(); return; }
  const st = DEF.steps.find(s => s.id === id), ans = st.right ? (typeof st.right === 'function' ? st.right(a.L.facts()) : st.right)[0] : null;
  a.other(); wrongSeen[id] = [a.L.view().line];
  if (id === 'valve') a.other('imrpp99kx2y');
  if (id === 'source') a.other('pressurizer');
  if (id === 'fades') return;
  (a.L.targets()).filter(t => t.id !== ans).forEach(t => { a.point(t.id); wrongSeen[id].push(a.L.view().line); });
  if (id === 'scram') { a.armed = true; a.after(3, () => { a.armed = false; }); a.after(8, a.scram); return; }
  right(id, phase, a);
});
ck('wrong: the same twelve steps', B.steps.join() === ALL, B.steps.join());
ck('wrong: a wrong part never gets the question back as its answer', Object.keys(wrongSeen).every(k => { const s = stepOf(k); return wrongSeen[k].every(l => l && l !== s.ask); }), JSON.stringify(wrongSeen));
ck('wrong: SCRAM pressed once is explained', has(B, /^The button went back/), 'no lapse line');
ck('wrong: the pump gets the credit it is due', has(B, /pump does add a little heat/), '');

/* ---- 3 idle: four minutes of nothing on every step, then the right thing */
const C = play('idle', right, { pace: 240, max: 6000 });
ck('idle: the same steps, with no wait left for the first minute', C.steps.join() === ALL.replace('minute,', ''), C.steps.join());
ck('idle: every question that can be answered gives a hint', DEF.steps.filter(s => s.hint).every(s => C.lines.some(x => x.step === s.id && x.line === s.hint)), DEF.steps.filter(s => s.hint && !C.lines.some(x => x.line === s.hint)).map(s => s.id).join());
ck('idle: a late reader is not told "one minute"', !has(C, /^One minute after/) && has(C, /minutes after shutdown REACTOR POWER read 0\.0 %/), C.lines.filter(x => /after shutdown REACTOR/.test(x.line)).map(x => x.line).join());
ck('idle: the decay heat line is the plant\'s own number then', C.lines.some(x => /Decay heat is (about [12] %|less than 1 %)/.test(x.line)), C.lines.filter(x => /full power now/.test(x.line)).map(x => 'T+' + x.t.toFixed(0) + ' ' + x.line).join());

/* ---- 4 off the path */
const off = (name, at, fn, o) => play(name, (id, phase, a) => { if (id === at && phase === 'ask' && !a.did) { a.did = 1; fn(a); if (a.stop) return false; } right(id, phase, a); }, Object.assign({ quiet: !process.argv.includes('--all') }, o));
for (const [at, skips] of [['hot_leg', true], ['steam', true]]) {
  const early = off('SCRAM on ' + at, at, a => { a.scram(); a.stop = 1; });
  ck('SCRAM on ' + at + ': one line says Rewind brings the loops back, and the lesson goes on from the valve', early.lines.filter(x => /Rewind brings back the loops you skipped/.test(x.line)).length === 1 && early.steps.join().endsWith('steam,valve,minute,expect,hold,source,fades,nocool,end'.slice(at === 'steam' ? 0 : 6)), early.steps.join() + ' :: ' + early.lines.map(x => x.line).slice(0, 4).join(' | '));
  const again = off('SCRAM on ' + at + ', then Rewind', at, a => { a.scram(); a.stop = 1; a.after(4, () => { a.R.n1 = a.L.step().id; a.svc.handleCommand({ action: 'rewind' }); }); a.after(6, () => { a.R.n2 = a.L.step().id; a.R.l2 = a.L.list.length; }); });
  ck('...Rewind goes back to ' + at + ', and no loop is missing at the end', again.n1 === 'scram' && again.n2 === at && again.l2 === (at === 'steam' ? 1 : 0) && again.list.length === 11, [again.n1, again.n2, again.l2, again.list.length].join());
}
const trip = off('turbine tripped on step 2', 'steam', a => { a.cmd({ action: 'trip_turbine' }); });
ck('turbine tripped on step 2: still ends', trip.end, trip.steps.join());
ck('turbine tripped on step 2: the list does not credit SCRAM', trip.list.some(x => /^The plant shut the reactor down by itself\. .* from 6\d\d steps to 0\./.test(x)) && !trip.list.some(x => /with SCRAM|pressed SCRAM/.test(x)), trip.list.join(' / '));
const off1 = off('coolant pump stopped on step 1', 'hot_leg', a => { a.cmd({ action: 'set_rcp', running: false }); a.stop = 1; a.after(20, () => {}); });
ck('coolant pump stopped on step 1: the plant trips, and the list does not credit SCRAM', off1.L.tripT != null && off1.list.some(x => /^The plant shut the reactor down by itself\./.test(x)) && !off1.list.some(x => /with SCRAM|pressed SCRAM/.test(x)), off1.list.join(' / '));
const mg = off('ROD MG TRIP at the SCRAM step', 'scram', a => { a.cmd({ action: 'trip_rod_mg' }); a.R.mgLine = a.L.view().line; a.stop = 1; a.after(4, () => { a.L.clearAside(); a.scram(); }); });
ck('ROD MG TRIP: the lesson says the rods dropped, and the list has the number they dropped from', /ROD MG TRIP/.test(mg.mgLine) && mg.list.some(x => /from 6\d\d steps to 0\./.test(x)) && !mg.list.some(x => /from 0 steps to 0/.test(x)), mg.mgLine + ' / ' + mg.list.join(' / '));
const mgWait = off('ROD MG TRIP and no SCRAM', 'scram', a => { a.cmd({ action: 'trip_rod_mg' }); a.stop = 1; });
ck('ROD MG TRIP and no SCRAM: the list says who dropped the rods', mgWait.list.some(x => /^You dropped the rods with ROD MG TRIP\. .* from 6\d\d steps to 0\./.test(x)) && !mgWait.list.some(x => /reactor down by itself|with SCRAM/.test(x)), mgWait.list.join(' / '));
const shut = off('steam dump closed', 'valve', a => { a.cmd({ action: 'set_steam_dump', mode: 'closed' }); a.stop = 0; });
ck('steam dump closed: says how to put it back', has(shut, /press AUTO on the STEAM DUMP card/), 'no line');
const shutRods = play('steam dump closed before the valve step', (id, phase, a) => { if (id === 'scram' && phase === 'yes' && !a.did) { a.did = 1; a.cmd({ action: 'set_steam_dump', mode: 'closed' }); } right(id, phase, a); }, { quiet: true });
ck('steam dump closed early: the lesson takes the valve that is open, or lets the player go on', shutRods.end && shutRods.lines.some(x => x.step === 'valve' && /It read [1-9]\d* % when you clicked\. The atmospheric dump|Wait until one opens/.test(x.line)), shutRods.lines.filter(x => x.step === 'valve').map(x => x.line).join(' | '));
/* the question is up, then the valve it is about shuts */
const gone = off('steam dump closed while the valve question stands', 'valve', a => { a.cmd({ action: 'set_steam_dump', mode: 'closed' }); a.L.clearAside(); a.stop = 1;
  a.after(8, () => { a.R.view = a.L.view(); a.L.showMe(); a.point('dump'); a.R.after = a.L.view().line; }); }, { pace: 5 });
ck('valve shut under the question: the lesson says none is open, and nothing can answer it', gone.view && !gone.view.targets.length && /all read 0 % now/.test(gone.after), JSON.stringify([gone.view && gone.view.targets.length, gone.after]));
ck('valve shut under the question: the line does not flicker', gone.lines.filter(x => x.step === 'valve' && /all read 0 %/.test(x.line)).length <= 3, gone.lines.filter(x => x.step === 'valve').length + ' lines');
const inserted = off('rods driven in on step 1', 'hot_leg', a => { a.cmd({ action: 'rod_start', group_id: 'control_rods', direction: -1, speed: 'med' }); a.after(8, () => a.cmd({ action: 'rod_stop', group_id: 'control_rods' })); a.stop = 1; a.after(10, () => a.point('hot')); });
const rodsLine = { line: inserted.more.scramyes || '' };
ck('rods driven in first: the line gives the last number before the shutdown and does not call it full power', inserted.L.base.rods < 606 && new RegExp('read ' + inserted.L.base.rods + ' before the shutdown').test(rodsLine.line) && !DEF.steps.some(s => /power0?\} % at full power|At full power it read/.test(String(s.yes) + s.moreYes)), inserted.L.base.rods + ' :: ' + rodsLine.line);
let pumpSaid = '';
const pump = play('coolant pump stopped in the long wait', (id, phase, a) => {
  if (id === 'hold' && phase === 'ask' && !a.did) { a.did = 1; a.cmd({ action: 'set_rcp', running: false }); }
  if (id === 'source' && phase === 'ask') { a.point('rcp'); pumpSaid = a.L.view().line; }
  right(id, phase, a);
}, { quiet: true });
ck('coolant pump stopped: says how to start it', has(pump, /press ON beside the pump/), 'no line');
ck('coolant pump stopped: clicking it does not say it adds heat', (l => /stopped/.test(l) && !/does add/.test(l))(pumpSaid), pumpSaid);
const load = off('LOAD to 80 on step 1', 'hot_leg', a => { a.cmd({ action: 'set_load_target', mwe: 80 }); });
ck('LOAD to 80: says so once', load.lines.filter(x => /^You changed LOAD/.test(x.line)).length === 1, '');
const open = off('steam dump held wide open', 'hold', a => { a.cmd({ action: 'set_steam_dump', mode: 'manual', pct: 60 }); });
ck('dump held open: the lesson reports the fall and does not claim it held', has(open, /^You expected cooler and were right\./) && !has(open, /about the same/), open.lines.filter(x => /^You expected/.test(x.line)).map(x => x.line).join());
const own = off('player sets 60x', 'hold', a => { a.L.playerSpeed(); a.svc.handleCommand({ action: 'set_speed', value: 60 }); a.stop = 1; a.sp = a.svc; a.after(1, () => { a.R.mid = a.svc.timeAcceleration; }); });
ck('player sets 60x in a wait: the lesson leaves it alone, and the clock is 1x when the wait is over', own.mid === 60 && own.svc.timeAcceleration === 1 && own.at.source.t - own.at['hold!'].t < 60, own.mid + 'x, ' + own.svc.timeAcceleration + 'x, read for ' + (own.at.source.t - own.at['hold!'].t).toFixed(0) + ' plant-seconds');
ck('player sets 60x: the line stops promising 5x', (i => i >= 0 && !own.lines.slice(i + 1).some(x => /5×/.test(x.line)) && own.lines.slice(i + 1).some(x => /^Watch AVG COOLANT TEMPERATURE for 2 plant-minutes/.test(x.line)))(own.lines.map(x => x.step === 'hold' && /5×/.test(x.line)).lastIndexOf(true)), own.lines.filter(x => x.step === 'hold').map(x => x.line).slice(0, 6).join(' | '));
const slow = off('lesson may not set the clock', 'hot_leg', () => {}, { warp: false });
ck('box unticked: no line says 5x and the clock stays at 1x', !has(slow, /5×/) && slow.lines.every(x => x.acc === 1), slow.lines.filter(x => /5×/.test(x.line)).map(x => x.line).join());
const back = off('rewound to before the shutdown', 'valve', a => {
  a.svc.handleCommand({ action: 'rewind' });   // a hand SCRAM lays a checkpoint the instant before it acts
  a.after(2, () => { a.R.atRewind = a.L.list.length; }); a.stop = 1;
});
ck('rewound: asks for SCRAM again', back.steps.filter(s => s === 'scram').length === 2, back.steps.join());

ck('rewound: the list has the shutdown once', back.list.filter(x => /with SCRAM/.test(x)).length === 1 && back.list.length === 11 && back.atRewind === 3, back.atRewind + ' then ' + back.list.length);
const no = off('a refused control', 'source', a => { a.L.refused('The rods cannot move.'); a.R.v1 = a.L.view(); a.cmd({ action: 'rod_stop', group_id: 'control_rods' }); a.L.accepted('rod_stop'); a.R.v2 = a.L.view(); a.L.accepted('reset_trip'); a.R.v3 = a.L.view(); });
ck('refused: a short line, the plant\'s reason apart, kept on letting go of the button and gone at the next control that works', no.v1.reason === 'The rods cannot move.' && /reason is in the lesson panel/.test(no.v1.line) && no.v2.reason && !no.v3.reason && !/does not allow/.test(no.v3.line), JSON.stringify([no.v1.line, no.v2.reason, no.v3.line]));

/* ---- 4b the beginner's second trial, 2026-12-23: every one of these was seen on the page */
{
  const T = {}, at = (id, fn) => (i, ph, a) => { if (i === id && ph === 'ask' && !a.did) { a.did = 1; fn(a); } right(i, ph, a); }, q = { quiet: true };
  const say = (a, item, pipe, near) => { a.click(() => a.L.elsewhere(item, pipe, near)); return a.L.view().line; };
  for (const pipe of stepOf('hot_leg').targets[0].pipes.length ? ['pms2ktktnan', 'pms2ktjq4ma'] : ['pms2ktjq4ma']) {
    const r = play('hot pipe clicked beyond its outline', at('hot_leg', a => { say(a, null, pipe); T.hot = [a.L.view().phase, a.L.view().line]; }), q);
    ck('the hot pipe is right along its whole length, ' + pipe, T.hot[0] === 'yes' && /^It leaves at/.test(T.hot[1]) && r.end, T.hot.join());
  }
  play('other clicks on steps 1 to 3', (id, ph, a) => {
    if (ph === 'ask' && id === 'hot_leg') { T.cold = say(a, null, 'pms2kp1148p'); T.near = say(a, 'imrppx5n1ay', null, true); }
    if (ph === 'ask' && id === 'steam') { T.steam = ['pmsgu7y5cn4', 'pmsgu156z57'].map(p => say(a, null, p)).concat(say(a, 'imrpp99kx2y')); }
    if (ph === 'ask' && id === 'tower') { T.cond = say(a, 'condenser'); T.cw = say(a, null, 'pms3l89l83h'); }
    right(id, ph, a);
  }, q);
  ck('the cold pipe is the wrong pipe along its whole length, and says so', /comes out hotter than it went in/.test(T.cold), T.cold);
  ck('a near miss says that it was close, not that it was wrong', /just beside it/.test(T.near) && !/not one of/.test(T.near), T.near);
  ck('the steam pipe the hint names is never called wrong', T.steam.every(x => /right way/.test(x)), T.steam.join(' | '));
  ck('step 3 asks for the place where the heat goes into the air, and the condenser has its own answer', /goes into the air/.test(stepOf('tower').ask) && !/takes that heat/.test(stepOf('tower').ask) && /collects the heat/.test(T.cond) && /pipe of loop three/.test(T.cw), stepOf('tower').ask + ' | ' + T.cond + ' | ' + T.cw);
  /* Show me on every step that has it */
  const shown = {}, S = play('Show me everywhere', (id, ph, a) => {
    if (ph === 'ask' && a.L.canShow()) { a.L.showMe(); return; }
    if (ph === 'yes') { const v = a.L.view(); if (v.shown) shown[id] = { line: v.line, out: v.outline.length }; }
    right(id, ph, a);
  });
  const pts = DEF.steps.filter(x => x.move === 'point').map(x => x.id);
  ck('Show me: the part stays outlined under its answer, on every step', pts.concat('scram').every(k => shown[k] && shown[k].out === 1), JSON.stringify(shown));
  ck('Show me: no line says the player clicked or was right', !Object.values(shown).some(x => /you clicked|^Yes/.test(x.line)), Object.values(shown).map(x => x.line).join(' | '));
  ck('Show me: SCRAM is not credited to the player', S.list.some(x => /The lesson pressed SCRAM for you/.test(x)), S.list.join(' / '));
  /* the pump off to the end */
  const warn = [], off9 = play('coolant pump stopped at the SCRAM step and left off', (id, ph, a) => {
    if (id === 'scram' && ph === 'ask') { a.cmd({ action: 'set_rcp', running: false }); return; }
    if (a.L.tripT != null) { const v = a.L.view(); warn.push([id + ph, /pump is off/.test(v.warn), v.outline.some(o => o.indexOf('imrobpq4a70') !== -1) || v.over, !v.scope || v.scope.indexOf('imrsjy1m9g') !== -1]); }
    right(id, ph, a);
  }, q);
  ck('the coolant pump off: the line after the shutdown says so, and never that nothing needs doing', off9.lines.some(x => x.step === 'scram' && /coolant pump is off/.test(x.line)) && !has(off9, /need no action/), off9.lines.filter(x => x.step === 'scram').map(x => x.line).join(' | '));
  ck('...and the warning, the lit pump and its outline stand on every step to the end', warn.length > 10 && warn.every(x => x[1] && x[2] && x[3]), JSON.stringify(warn));
  const on9 = play('coolant pump stopped, then started again', (id, ph, a) => { if (id === 'scram' && ph === 'ask') { a.cmd({ action: 'set_rcp', running: false }); return; } if (id === 'scram' && ph === 'yes') a.cmd({ action: 'set_rcp', running: true }); if (id === 'minute' && ph === 'yes') T.on = a.L.view().warn; right(id, ph, a); }, q);
  ck('...and are gone once it runs again', T.on === '' && on9.end, JSON.stringify(T.on));
  /* locked controls after the shutdown, with the plant's own refusals */
  const lk = {}; play('INSERT, WITHDRAW and LATCH after the shutdown', (id, ph, a) => {
    if (id === 'valve' && ph === 'ask' && !a.did) { a.did = 1; [['insert', { action: 'rod_start', group_id: 'control_rods', direction: -1, speed: 'med' }], ['insert_tap', { action: 'rod_nudge', group_id: 'control_rods', steps: -1, speed: 'med' }], ['withdraw', { action: 'rod_start', group_id: 'control_rods', direction: 1, speed: 'med' }], ['latch', { action: 'latch_turbine' }]].forEach(([k, c]) => {
      a.L.command(c); let why = null; try { const r = a.svc.handleCommand(c); if (r && /blocked|error/.test(r.type)) why = r.message; } catch (e) { why = e.message; }
      if (why) a.L.refused(why); const v = a.L.view(); lk[k] = [!!why, v.line, v.reason]; a.L.clearAside(); }); }
    right(id, ph, a); }, q);
  ck('a control the shutdown has locked is explained in the line, in plain words, and by its own name', ['insert', 'insert_tap', 'withdraw', 'latch'].every(k => (lk[k][0] || /^insert/.test(k)) && lk[k][1].indexOf(k.split('_')[0].toUpperCase()) === 0 && !/latched|Instructor tab|reset/i.test(lk[k][1]) && lk[k][1].length <= 96 && !lk[k][2]), JSON.stringify(lk));
  /* what is fed to the steam generator while step 11 stands */
  const N = o => { const L = {}; play('step 11, ' + o.n, (id, ph, a) => { if (o.wait && a.did && id === 'nocool' && ph === 'ask') return false; if (id === 'nocool' && ph === 'ask' && !a.did) { a.did = 1; if (o.do) o.do(a); if (o.wait) { a.after(o.wait, () => { a.L.clearAside(); L.more = a.L.view().more; L.r = a.L.r; a.L.choose('hours'); L.yes = a.L.view().line; }); return false; } L.more = a.L.view().more; L.r = a.L.r; } right(id, ph, a); if (id === 'nocool' && ph === 'ask' && !o.wait) L.yes = a.L.view().line; }, q); return L; };
  const n1 = N({ n: 'as the plant stands' }), n2 = N({ n: 'aux feed stopped by the player', do: a => a.cmd({ action: 'set_afw', active: false }), wait: 4 });
  ck('step 11: both feeds read 0, the aux pump runs, and the text says that this is not happening and why FEED FLOW is 0', n1.r.feed < .01 && n1.r.afwPump && /^This is not happening now\. FEED FLOW reads 0 because/.test(n1.more) && /not happening now/.test(n1.yes), JSON.stringify([n1.more, n1.yes]));
  ck('step 11: with the aux pump stopped it does not claim that, and says what to press', !n2.r.afwPump && /press AUTO/.test(n2.more) && !/not happening/.test(n2.more + n2.yes), JSON.stringify([n2.r.afwPump, n2.more, n2.yes]));
  ck('step 11: one sentence says why loop two running dry harms the fuel in loop one', /Nothing would take the heat from loop one\. Its water would boil away and leave the fuel dry\./.test(stepOf('nocool').moreYes), '');
  /* how much 3 % is: this plant's heat, from the engine's own rating */
  const fl = A.lines.filter(x => x.step === 'fades')[0].line, m = /about (\d+) % .* is (\d+) MW, or ([\d,]+) electric/.exec(fl) || [];
  const rated = +/RATED_THERMAL_KW = (\d+)/.exec(require('fs').readFileSync(path.join(__dirname, '../engines/pwr2/pwr2_reactor.js'), 'utf8'))[1] / 1000;
  ck('decay heat in megawatts is that share of the plant\'s own rating, and the kettles are that at 1.5 kW each', Math.abs(m[2] - m[1] / 100 * rated) <= .005 * rated + .5 && Math.abs(+(m[3] || '').replace(/,/g, '') * 1.5 / 1000 - m[2]) < .8, fl + ' / rated ' + rated);
  ck('the rod number is explained where it is given', /counts small steps up from the bottom/.test(A.more.scramyes), A.more.scramyes);
  /* where to look */
  const dim = ['scram', 'minute', 'expect', 'hold', 'fades', 'nocool'];
  ck('steps 4, 6 to 8, 10 and 11 dim the rest of the board and outline what to watch, with the top row lit', dim.every(k => { const x = stepOf(k); return x.scope && x.scope.indexOf('ims2imn1nny') !== -1 && x.outline && x.outline.length; }), dim.filter(k => !stepOf(k).scope || !(stepOf(k).outline || []).length).join());
}

/* ---- 5 the words */
const texts = []; (function walk(x) { if (typeof x === 'string') texts.push(x); else if (typeof x === 'function') texts.push(...(String(x).match(/'[^']{12,}'/g) || [])); else if (x && typeof x === 'object') Object.values(x).forEach(walk); })(DEF);
const BAD = /°C|MPa|—|–|[Gg]uess|score/;
ck('words: US units only, no dashes as punctuation, no "guess"', !texts.some(t => BAD.test(t)), texts.filter(t => BAD.test(t)).join(' | '));
ck('words: decay heat is named before it is used', DEF.steps.findIndex(s => /decay heat/i.test(String(s.yes))) < DEF.steps.findIndex(s => s.id === 'fades'), '');

/* ---- 6 the plant without cooling, as the last steps tell it: SCRAM, no feedwater of any kind, nobody acting */
if (!INJ || INJ === 'hours') {
  const svc = new RD.SimulationService({ seed: 42 }); svc.selectPlant('pwr2', 'hot_full_power'); svc.running = true;
  let s; for (let i = 0; i < 20; i++) s = svc.tick();
  const t0 = s.metadata.sim_time, at = {};
  [{ action: 'scram' }, { action: 'set_afw_block', open: false }, { action: 'inject_failure', failure_id: 'loss_of_feedwater', severity: 1 }].forEach(c => svc.handleCommand(c));
  while (!at.damage && !(at.t > 330)) {
    if (svc.timeAcceleration !== 600) svc.handleCommand({ action: 'set_speed', value: 600 }); svc.running = true; s = svc.tick();
    const x = s.true_state; at.t = (s.metadata.sim_time - t0) / 60;
    if (!at.bare && x.core_uncovered_frac > .001) at.bare = at.t; if (x.fuel_damaged) at.damage = at.t;
  }
  const st = stepOf('nocool'), m = /water after (\d+) minutes.*after (\d+) hours and (\d+) minutes/.exec(st.moreYes), h = +/about (\d+) hours/.exec(typeof st.yes === 'function' ? st.yes({ afwPump: true }) : st.yes)[1];
  ck('no cooling: the times in the text are this plant\'s', Math.abs(at.bare - m[1]) < 3 && Math.abs(at.damage - m[2] * 60 - m[3]) < 5 && Math.round(at.damage / 60) === h, JSON.stringify(at));
}

console.log(pass + ' passed, ' + fail + ' failed');
if (INJ) { console.log(fail ? 'CAUGHT ' + INJ : 'MISSED ' + INJ); process.exit(fail ? 0 : 1); }
process.exit(fail ? 1 : 0);
