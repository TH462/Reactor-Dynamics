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
  nowrong: () => { delete stepOf('valve').no['*']; },
  short:   () => { stepOf('output').seconds = 60; },
  decay:   () => { stepOf('fades').ask = 'Decay heat is about 6 % of full power now. It fades for days.'; },
  strand:  () => { stepOf('valve').ready = r => r.dump > 0; const g = P.goOn; P.goOn = function () { if (!this.holding) g.call(this); }; },
  early:   () => { const f = P.feed; P.feed = function (s, w, e) { const n = this.step().id; if (n === 'hot_leg' || n === 'steam') { s = Object.assign({}, s, { rps_state: {} }); } f.call(this, s, w, e); }; },
  slow:    () => { P.speed = () => null; },
  rewind:  () => { const f = P.feed; P.feed = function (s, w, e) { if (this.tripT != null) s = Object.assign({}, s, { rps_state: { scrammed: true } }); f.call(this, s, w, e); }; },
  stale:   () => { P.unready = () => false; },
  fullpower: () => { stepOf('rods').yes = 'CONTROL ROD POSITION reads {rods} of {rodsFull}. At full power it read {rods0}.'; },
  keeplist: () => { P.forget = () => {}; },
  pumpline: () => { stepOf('source').no.rcp = 'The pump does add a little heat as it moves the water.'; },
  promise: () => { P.playerSpeed = function () { this.over5 = true; if (this.wait) this.wait.fast = false; }; },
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
  const L = new RD.LessonRunner(DEF), R = { name, lines: [], bad: [], steps: [], at: {}, speeds: [], silent: [], end: false };
  let wall = 0, last = null, seen = '', due = 0, live = null, raised = -9e9, trip2 = 0, sc = [];
  const cmd = c => { L.command(c); if (live) note(); try { return svc.handleCommand(c); } catch (e) { return null; } };
  const note = () => {
    const v = L.view(); if (v.line === last) return; last = v.line;
    const f = L.facts();
    R.lines.push({ wall, t: f.t, step: v.stepId, line: v.line, acc: svc.timeAcceleration });
    if (v.line == null || v.line.length > 96 || /[{}]|NaN|undefined/.test(v.line)) R.bad.push((v.line || 'null').length + ' chars: ' + v.line);
    /* the numbers, against the instruments themselves */
    const i = live.instruments, near = (re, x, tol) => { const m = re.exec(v.line); if (m && Math.abs(+m[1] - x) > tol) R.bad.push(m[0] + ' but the plant has ' + x + ' :: ' + v.line); };
    near(/leaves at (\d+) °F/, i.thot * 1.8 + 32, 0.51); near(/back at (\d+) °F/, i.tcold * 1.8 + 32, 0.51); near(/pipe reads (\d+) °F/, i.tcold * 1.8 + 32, 0.51);
    near(/OUTPUT reads (\d+) MW/, i.mwe_output, 0.51); near(/makes (\d+) MW/, i.mwe_output, 0.51); near(/REACTOR POWER reads ([\d.]+) %/, i.power_range, 0.051);
    near(/TEMPERATURE (?:reads|fell to|rose to) (\d+) °F/, i.tavg * 1.8 + 32, 0.51); near(/POSITION reads (\d+) of/, live.control_state.rod_groups.find(g => g.id === 'control_rods').steps, 0);
    near(/steam dump\. It reads (\d+) %/, i.steam_dump_valve, 0.51); near(/about (\d+) % of full power now/, live.true_state.decay_heat_pct, 0.51);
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
    if (want != null && svc.timeAcceleration !== want && (want < svc.timeAcceleration || wall - raised > 3)) { raised = wall; svc.handleCommand({ action: 'set_speed', value: want }); }
    note();
    sc = sc.filter(x => { if (wall < x.w) return true; x.fn(); return false; });
    if (L.step().id === 'valve' && L.asking() && !L.aside && L.r.dump < 1 && L.r.adv < 1) R.bad.push('T+' + L.r.t.toFixed(0) + ' asks for an open valve with both at 0 %');
    if (/\b0 % open/.test(L.view().line)) R.bad.push(L.view().line);
    const v = L.view(), k = L.n + v.phase + (L.holding ? 'h' : '');
    if (k !== seen) { seen = k; due = wall + (o.pace || 5); if (v.phase === 'ask') { R.steps.push(v.stepId); R.at[v.stepId] = { t: L.r.t, wall }; } else if (v.phase === 'yes') R.at[v.stepId + '!'] = { t: L.r.t, wall }; }
    if (due && wall >= due) { due = 0; if (v.over) R.end = true; else if (on(v.stepId, v.phase, api, v) !== false && (v.phase === 'yes' || L.step().move === 'go' || L.aside)) { api.go(); if (L.view().phase === v.phase && L.n + v.phase === seen) due = wall + 3; } }
    if (wall > (o.max || 1500)) break;
  }
  R.list = L.list.slice(); R.wall = wall; R.t = L.r.t; R.last = L.view().line; R.L = L; R.svc = svc;
  if (LINES && !o.quiet) { console.log('\n--- ' + name); R.lines.forEach(x => console.log(x.wall.toFixed(0).padStart(5) + ' s  T+' + x.t.toFixed(0).padStart(4) + '  ' + String(x.acc) + 'x  ' + x.step.padEnd(8) + String((x.line || '').length).padStart(3) + '  ' + x.line)); console.log(R.list.map(x => '   - ' + x).join('\n')); }
  ck(name + ': reaches the end', R.end, 'stopped on ' + L.step().id + ' (' + R.last + ') at ' + wall.toFixed(0) + ' s; T+' + R.t.toFixed(0));
  ck(name + ': every line fits 96 characters and reads the board', !R.bad.length, R.bad.join(' | '));
  ck(name + ': no click is met with silence', !R.silent.length, R.silent.join(' | '));
  return R;
}
const has = (R, re) => R.lines.some(x => re.test(x.line));
const right = (id, phase, a) => {
  if (phase !== 'ask') return;
  const st = DEF.steps.find(s => s.id === id);
  if (id === 'scram') a.scram();
  else if (st.move === 'point' && !a.L.holding) a.point((typeof st.right === 'function' ? st.right(a.L.facts()) : st.right)[0]);
  else if (id === 'output') a.point('output');
};
const ALL = DEF.steps.map(s => s.id).join();

/* ---- 1 right */
const A = play('right', right);
ck('right: the twelve steps in order', A.steps.join() === ALL, A.steps.join());
ck('right: the first minute ends 60 plant-seconds after the shutdown', Math.abs(A.at['minute!'].t - A.L.tripT - 60) < 3, (A.at['minute!'].t - A.L.tripT).toFixed(1) + ' s');
ck('right: the second wait is 180 plant-seconds', Math.abs(A.at['output!'].t - A.at.output.t - 180) < 3, (A.at['output!'].t - A.at.output.t).toFixed(1) + ' s');
ck('right: at 5x that wait takes 30 to 50 s of the player\'s time', (w => w > 30 && w < 50)(A.at['output!'].wall - A.at.output.wall), (A.at['output!'].wall - A.at.output.wall).toFixed(0) + ' s');
ck('right: the clock is back at 1x when it is over', A.svc.timeAcceleration === 1, A.svc.timeAcceleration + 'x');
ck('right: REACTOR POWER is under 1 % at one minute', has(A, /^One minute after shutdown REACTOR POWER reads 0\.\d %/), A.lines.filter(x => /after shutdown REACTOR/.test(x.line)).map(x => x.line).join());
ck('right: the temperature held within 5 °F', has(A, /has held for 3 minutes/), A.lines.filter(x => /TEMPERATURE (reads|fell|rose)/.test(x.line)).map(x => x.line).join());
ck('right: "about 3 %" is said because the plant has it', has(A, /about 3 % of full power now/), A.lines.filter(x => /full power now/.test(x.line)).map(x => x.line).join());
ck('right: the list has a line for each finding', A.list.length === 11 && !A.list.some(x => /[{}]|undefined/.test(x)), A.list.length + ': ' + A.list.join(' / '));
ck('right: whole lesson, 5 s a step', A.wall > 90 && A.wall < 260, A.wall.toFixed(0) + ' s');

/* ---- 2 wrong: every wrong part and a miss, on every step */
const wrongSeen = {};
const B = play('wrong', (id, phase, a) => {
  if (phase !== 'ask') { a.other(); return; }
  const st = DEF.steps.find(s => s.id === id), ans = st.right ? (typeof st.right === 'function' ? st.right(a.L.facts()) : st.right)[0] : null;
  a.other(); wrongSeen[id] = [a.L.view().line];
  if (id === 'valve') a.other('imrpp99kx2y');
  if (id === 'source') a.other('pressurizer');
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
ck('idle: a late reader is not told "one minute"', !has(C, /^One minute after/) && has(C, /minutes after shutdown REACTOR POWER reads 0\.0 %/), C.lines.filter(x => /after shutdown REACTOR/.test(x.line)).map(x => x.line).join());
ck('idle: the decay heat line is the plant\'s own number then', C.lines.some(x => /Decay heat is (about [12] %|less than 1 %)/.test(x.line)), C.lines.filter(x => /full power now/.test(x.line)).map(x => 'T+' + x.t.toFixed(0) + ' ' + x.line).join());

/* ---- 4 off the path */
const off = (name, at, fn, o) => play(name, (id, phase, a) => { if (id === at && phase === 'ask' && !a.did) { a.did = 1; fn(a); if (a.stop) return false; } right(id, phase, a); }, Object.assign({ quiet: !process.argv.includes('--all') }, o));
const early = off('SCRAM on step 1', 'hot_leg', a => { a.scram(); a.stop = 1; });
ck('SCRAM on step 1: says so and goes on from the rods', has(early, /shut down already/) && early.steps.join() === 'hot_leg,' + ALL.slice(ALL.indexOf('rods')), early.steps.join());
const trip = off('turbine tripped on step 2', 'steam', a => { a.cmd({ action: 'trip_turbine' }); });
ck('turbine tripped on step 2: still ends', trip.end, trip.steps.join());
const shut = off('steam dump closed', 'valve', a => { a.cmd({ action: 'set_steam_dump', mode: 'closed' }); a.stop = 0; });
ck('steam dump closed: says how to put it back', has(shut, /press AUTO on the STEAM DUMP card/), 'no line');
const shutRods = off('steam dump closed before the valve step', 'rods', a => { a.cmd({ action: 'set_steam_dump', mode: 'closed' }); });
ck('steam dump closed early: the lesson takes the valve that is open, or lets the player go on', shutRods.end && shutRods.lines.some(x => x.step === 'valve' && /This is the ADV, the atmospheric dump\. It reads [1-9]\d* %|Wait until one opens/.test(x.line)), shutRods.lines.filter(x => x.step === 'valve').map(x => x.line).join(' | '));
/* the question is up, then the valve it is about shuts */
const gone = off('steam dump closed while the valve question stands', 'valve', a => { a.cmd({ action: 'set_steam_dump', mode: 'closed' }); a.L.clearAside(); a.stop = 1;
  a.after(8, () => { a.R.view = a.L.view(); a.L.showMe(); a.point('dump'); a.R.after = a.L.view().line; }); }, { pace: 5 });
ck('valve shut under the question: the lesson says none is open, and nothing can answer it', gone.view && !gone.view.targets.length && /all read 0 % now/.test(gone.after), JSON.stringify([gone.view && gone.view.targets.length, gone.after]));
ck('valve shut under the question: the line does not flicker', gone.lines.filter(x => x.step === 'valve' && /all read 0 %/.test(x.line)).length <= 3, gone.lines.filter(x => x.step === 'valve').length + ' lines');
const inserted = off('rods driven in on step 1', 'hot_leg', a => { a.cmd({ action: 'rod_start', group_id: 'control_rods', direction: -1, speed: 'med' }); a.after(8, () => a.cmd({ action: 'rod_stop', group_id: 'control_rods' })); a.stop = 1; a.after(10, () => a.point('hot')); });
const rodsLine = inserted.lines.find(x => /POSITION reads/.test(x.line)) || {};
ck('rods driven in first: the line gives the last number before the shutdown and does not call it full power', inserted.L.base.rods < 606 && new RegExp('Before the shutdown it read ' + inserted.L.base.rods + '\\.').test(rodsLine.line) && !DEF.steps.some(s => /power0?\} % at full power|At full power it read/.test(String(s.yes))), inserted.L.base.rods + ' :: ' + rodsLine.line);
let pumpSaid = '';
const pump = play('coolant pump stopped in the long wait', (id, phase, a) => {
  if (id === 'output' && phase === 'ask' && !a.did) { a.did = 1; a.cmd({ action: 'set_rcp', running: false }); }
  if (id === 'source' && phase === 'ask') { a.point('rcp'); pumpSaid = a.L.view().line; }
  right(id, phase, a);
}, { quiet: true });
ck('coolant pump stopped: says how to start it', has(pump, /press ON beside the pump/), 'no line');
ck('coolant pump stopped: clicking it does not say it adds heat', (l => /stopped/.test(l) && !/does add/.test(l))(pumpSaid), pumpSaid);
const load = off('LOAD to 80 on step 1', 'hot_leg', a => { a.cmd({ action: 'set_load_target', mwe: 80 }); });
ck('LOAD to 80: says so once', load.lines.filter(x => /^You changed LOAD/.test(x.line)).length === 1, '');
const open = off('steam dump held wide open', 'output', a => { a.cmd({ action: 'set_steam_dump', mode: 'manual', pct: 60 }); });
ck('dump held open: the lesson reports the fall and does not claim it held', has(open, /TEMPERATURE fell to/) && !has(open, /has held/), open.lines.filter(x => /TEMPERATURE (reads|fell|rose)/.test(x.line)).map(x => x.line).join());
const own = off('player sets 60x', 'output', a => { a.L.playerSpeed(); a.svc.handleCommand({ action: 'set_speed', value: 60 }); a.stop = 1; });
ck('player sets 60x: the lesson leaves the clock alone', own.svc.timeAcceleration === 60, own.svc.timeAcceleration + 'x');
ck('player sets 60x: the line stops promising 5x', (i => i >= 0 && !own.lines.slice(i + 1).some(x => /5×/.test(x.line)) && own.lines.slice(i + 1).some(x => /^Wait here for 3 minutes/.test(x.line)))(own.lines.map(x => /5× for 3/.test(x.line)).lastIndexOf(true)), own.lines.filter(x => x.step === 'output').map(x => x.line).join(' | '));
const slow = off('lesson may not set the clock', 'hot_leg', () => {}, { warp: false });
ck('box unticked: no line says 5x and the clock stays at 1x', !has(slow, /5×/) && slow.lines.every(x => x.acc === 1), slow.lines.filter(x => /5×/.test(x.line)).map(x => x.line).join());
const back = off('rewound to before the shutdown', 'valve', a => {
  a.svc.handleCommand({ action: 'rewind' });   // a hand SCRAM lays a checkpoint the instant before it acts
  a.after(2, () => { a.R.atRewind = a.L.list.length; }); a.stop = 1;
});
ck('rewound: asks for SCRAM again', back.steps.filter(s => s === 'scram').length === 2, back.steps.join());

ck('rewound: the list has the shutdown once', back.list.filter(x => /with SCRAM/.test(x)).length === 1 && back.list.length === 11 && back.atRewind === 3, back.atRewind + ' then ' + back.list.length);
const no = off('a refused control', 'source', a => { a.L.refused('The rods cannot move.'); a.R.v1 = a.L.view(); a.cmd({ action: 'rod_stop', group_id: 'control_rods' }); a.L.accepted('rod_stop'); a.R.v2 = a.L.view(); a.L.accepted('reset_trip'); a.R.v3 = a.L.view(); });
ck('refused: a short line, the plant\'s reason apart, kept on letting go of the button and gone at the next control that works', no.v1.reason === 'The rods cannot move.' && /Instructor tab/.test(no.v1.line) && no.v2.reason && !no.v3.reason && !/did not work/.test(no.v3.line), JSON.stringify([no.v1.line, no.v2.reason, no.v3.line]));

/* ---- 5 the words */
const texts = []; (function walk(x) { if (typeof x === 'string') texts.push(x); else if (typeof x === 'function') texts.push(...(String(x).match(/'[^']{12,}'/g) || [])); else if (x && typeof x === 'object') Object.values(x).forEach(walk); })(DEF);
const BAD = /°C|MPa|—|–|[Gg]uess|score/;
ck('words: US units only, no dashes as punctuation, no "guess"', !texts.some(t => BAD.test(t)), texts.filter(t => BAD.test(t)).join(' | '));
ck('words: decay heat is named before it is used', DEF.steps.findIndex(s => /decay heat/i.test(String(s.yes))) < DEF.steps.findIndex(s => s.id === 'unseen'), '');

console.log(pass + ' passed, ' + fail + ' failed');
if (INJ) { console.log(fail ? 'CAUGHT ' + INJ : 'MISSED ' + INJ); process.exit(fail ? 0 : 1); }
process.exit(fail ? 1 : 0);
