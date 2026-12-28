/* run_lesson.js: Lesson 1 (scenarios/lesson_shut_down.js) played FULL STACK through the service: free-play plant at full power,
 * real broadcasts, the real clock changes, RD.LessonRunner exactly as the page feeds it. No DOM (verify_lesson_ui.js has that).
 *
 *   node test/run_lesson.js [--lines]          --lines prints every line of the three main routes with its clocks
 *   node test/run_lesson.js --inject=<name>    breaks one thing; exits 0 only when the gate CAUGHT it
 *
 * test/lesson_harness.js plays the routes. Each control of the board before a step: run_lesson_controls.js.
 * ROUTES  right (does what is asked) · wrong (every wrong part, then somewhere else on the board, then the right part) ·
 *         idle (does nothing for 4 minutes on every step) · and the ways off the path.
 * On every route: each line is 96 characters or fewer, every number in it is what the instruments read at that broadcast, and
 * the lesson reaches its end. */
'use strict';
const path = require('path');
const { RD, DEF, INJ, stepOf, ck, play, has, right, ALL, done } = require('./lesson_harness.js');

/* ---- 1 right */
const A = play('right', right);
ck('right: the twelve steps in order', A.steps.join() === ALL, A.steps.join());
ck('right: the first minute ends 60 plant-seconds after the shutdown', Math.abs(A.at['minute!'].t - A.L.tripT - 60) < 3, (A.at['minute!'].t - A.L.tripT).toFixed(1) + ' s');
ck('right: the second wait is 120 plant-seconds', Math.abs(A.at['hold!'].t - A.at.hold.t - 120) < 3, (A.at['hold!'].t - A.at.hold.t).toFixed(1) + ' s');
ck('right: at 5x that wait takes 20 to 32 s of the player\'s time', (w => w > 20 && w < 32)(A.at['hold!'].wall - A.at.hold.wall), (A.at['hold!'].wall - A.at.hold.wall).toFixed(0) + ' s');
ck('right: the clock is back at 1x when it is over', A.svc.timeAcceleration === 1, A.svc.timeAcceleration + 'x');
ck('right: each wait says plant time and counts down', ['minute', 'hold'].every(k => { const m = A.lines.filter(x => x.step === k).map(x => /(\d):(\d\d) of plant time left/.exec(x.line)).filter(Boolean).map(x => +x[1] * 60 + +x[2]); return m.length > 10 && m.every((x, i) => !i || x < m[i - 1]) && m[m.length - 1] < 5; }), A.lines.filter(x => x.step === 'hold').slice(0, 2).map(x => x.line).join(' | '));
ck('right: Reactor power is under 1 % at one minute', has(A, /^One minute after shutdown Reactor power read 0\.\d %/), A.lines.filter(x => /after shutdown Reactor/.test(x.line)).map(x => x.line).join());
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

const hintOf = s => typeof s.hint === 'function' ? s.hint({ msiv: true }) : s.hint;
/* ---- 3 idle: four minutes of nothing on every step, then the right thing */
const C = play('idle', right, { pace: 240, max: 6000 });
ck('idle: the same steps, with no wait left for the first minute', C.steps.join() === ALL.replace('minute,', ''), C.steps.join());
ck('idle: every question that can be answered gives a hint', DEF.steps.filter(s => s.hint).every(s => C.lines.some(x => x.step === s.id && x.line === hintOf(s))), DEF.steps.filter(s => s.hint && !C.lines.some(x => x.line === hintOf(s))).map(s => s.id).join());
ck('idle: a late reader is not told "one minute"', !has(C, /^One minute after/) && has(C, /minutes after shutdown Reactor power read 0\.0 %/), C.lines.filter(x => /after shutdown Reactor/.test(x.line)).map(x => x.line).join());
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
ck('steam dump closed: says how to put it back', has(shut, /press AUTO under Steam dump on the Secondary tab/), 'no line');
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
ck('coolant pump stopped: says how to start it', has(pump, /press ON under Reactor coolant pump/), 'no line');
ck('coolant pump stopped: clicking it does not say it adds heat', (l => /stopped/.test(l) && !/does add/.test(l))(pumpSaid), pumpSaid);
const load = off('LOAD to 80 on step 1', 'hot_leg', a => { a.cmd({ action: 'set_load_target', mwe: 80 }); });
ck('LOAD to 80: says so once', load.lines.filter(x => /^You changed Load/.test(x.line)).length === 1, '');
const open = off('steam dump held wide open', 'hold', a => { a.cmd({ action: 'set_steam_dump', mode: 'manual', pct: 60 }); });
ck('dump held open: the lesson reports the fall and does not claim it held', has(open, /^You expected cooler and were right\./) && !has(open, /about the same/), open.lines.filter(x => /^You expected/.test(x.line)).map(x => x.line).join());
const own = off('player sets 60x', 'hold', a => { a.L.playerSpeed(); a.svc.handleCommand({ action: 'set_speed', value: 60 }); a.stop = 1; a.sp = a.svc; a.after(1, () => { a.R.mid = a.svc.timeAcceleration; }); });
ck('player sets 60x in a wait: the lesson leaves it alone, and the clock is 1x when the wait is over', own.mid === 60 && own.svc.timeAcceleration === 1 && own.at.source.t - own.at['hold!'].t < 60, own.mid + 'x, ' + own.svc.timeAcceleration + 'x, read for ' + (own.at.source.t - own.at['hold!'].t).toFixed(0) + ' plant-seconds');
ck('player sets 60x: the line stops promising 5x', (i => i >= 0 && !own.lines.slice(i + 1).some(x => /5×/.test(x.line)) && own.lines.slice(i + 1).some(x => /^Watch Coolant temp for 2 plant-minutes/.test(x.line)))(own.lines.map(x => x.step === 'hold' && /5×/.test(x.line)).lastIndexOf(true)), own.lines.filter(x => x.step === 'hold').map(x => x.line).slice(0, 6).join(' | '));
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
  ck('the coolant pump off: the line after the shutdown says so, and never that nothing needs doing', off9.lines.some(x => x.step === 'scram' && /shut down\. The (coolant )?pump is off\. .*press ON under Reactor coolant pump/.test(x.line)) && !has(off9, /need no action/), off9.lines.filter(x => x.step === 'scram').map(x => x.line).join(' | '));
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
  ck('step 11: both feeds read 0, the aux pump runs, and the text says that this is not happening and why Feed flow is 0', n1.r.feed < .01 && n1.r.afwPump && /^This is not happening now\. Feed flow reads 0, but the steam generator still holds/.test(n1.more) && /not happening now/.test(n1.yes), JSON.stringify([n1.more, n1.yes]));
  ck('step 11: with the aux pump stopped it does not claim that, and says what to press', !n2.r.afwPump && /press AUTO/.test(n2.more) && !/not happening/.test(n2.more + n2.yes), JSON.stringify([n2.r.afwPump, n2.more, n2.yes]));
  ck('step 11: one sentence says why loop two running dry harms the fuel in loop one', /Nothing would take the heat from loop one\. Its water would boil away and leave the fuel dry\./.test(stepOf('nocool').moreYes), '');
  /* how much 3 % is: this plant's heat, from the engine's own rating */
  const fl = A.lines.filter(x => x.step === 'fades')[0].line, m = /about (\d+) % .* is (\d+) MW, or ([\d,]+) electric/.exec(fl) || [];
  const rated = +/RATED_THERMAL_KW = (\d+)/.exec(require('fs').readFileSync(path.join(__dirname, '../engines/pwr2/pwr2_reactor.js'), 'utf8'))[1] / 1000;
  ck('decay heat in megawatts is that share of the plant\'s own rating, and the kettles are that at 1.5 kW each', Math.abs(m[2] - m[1] / 100 * rated) <= .005 * rated + .5 && Math.abs(+(m[3] || '').replace(/,/g, '') * 1.5 / 1000 - m[2]) < .8, fl + ' / rated ' + rated);
  ck('the rod number is explained where it is given', /counts small steps up from the bottom/.test(A.more.scramyes), A.more.scramyes);
  /* where to look */
  const dim = ['scram', 'minute', 'expect', 'hold', 'fades', 'nocool'];
  ck('steps 4, 6 to 8, 10 and 11 dim the rest of the board and outline what to watch, with the top row lit', dim.every(k => { const x = stepOf(k); return x.scope && x.scope.indexOf('ims2imn1nny') !== -1 && x.outline; }), dim.filter(k => !stepOf(k).scope || !stepOf(k).outline).join());
}

/* ---- 4b2 the critic's findings, 2026-12-23: a valve the player shut, a trip the player reset, words nobody explained */
{
  const q = { quiet: true }, S = {};
  const M = play('main steam valve shut in step 2', (id, ph, a) => {
    if (id === 'steam' && ph === 'ask' && !a.did) { a.did = 1; a.cmd({ action: 'close_msiv' }); S.said = a.L.view().line; return false; }
    if (id === 'valve' && ph === 'ask' && a.L.asking()) { const v = a.L.view(); S.ask = v.line; S.dump = a.L.r.dump; if (S.dump > 0) { a.point('dump'); S.wrong = a.L.view().line; } }
    if (id === 'hold' && ph === 'ask') { const v = a.L.view(); S.hold = v.more; S.out = v.outline.join(); }
    right(id, ph, a); }, { quiet: true, pace: 12 });
  ck('main steam valve shut: the line says how to open it, and the lesson takes the valve that passes steam and says why DUMP does not', /reopen it, click the valve/.test(S.said) && /main steam valve is shut/.test(S.ask) && (!S.dump || /before it is shut, so no steam passes/.test(S.wrong)) && M.list.some(x => /^The atmospheric dump opened by itself/.test(x)) && !M.list.some(x => /steam dump/.test(x)), JSON.stringify([S, M.list]));
  ck('...and the long wait speaks of that valve and outlines it', /atmospheric dump/.test(S.hold) && /imsgu6qi776/.test(S.out) && !/imrprmm4u5q/.test(S.out), S.hold + ' ' + S.out);
  const back = play('main steam valve shut and opened again at the valve step', (id, ph, a) => {
    if (id === 'valve' && ph === 'ask' && !a.did) { a.did = 1; a.cmd({ action: 'close_msiv' }); a.after(2, () => { S.shut = a.L.view().line; a.cmd({ action: 'open_msiv' }); S.open = a.L.view().line; }); a.after(4, () => { S.then = a.L.view().line; }); return false; } right(id, ph, a); }, q);
  ck('...opened again, the lesson goes on with the steam dump', /click the same valve/.test(S.shut) && !/same valve/.test(S.open) && /opened by itself/.test(S.then) && back.list.some(x => /^The steam dump opened/.test(x)), JSON.stringify([S.shut, S.open, S.then]));
  play('aux feed valve shut at step 11', (id, ph, a) => {
    if (id === 'nocool' && ph === 'ask' && !a.did) { a.did = 1; a.cmd({ action: 'set_afw_block', open: false }); S.afw = a.L.view().line; a.after(2, () => { a.L.clearAside(); const v = a.L.view(); S.more = v.more; S.box = v.outline.join(); a.point('x'); a.L.choose('hours'); S.yes = a.L.view().line; }); return false; } right(id, ph, a); }, q);
  ck('aux feed valve shut: step 11 says that no water can get in and outlines the valve that opens it', /click the same valve/.test(S.afw) && /^No water can reach the steam generator now/.test(S.more) && /imrpp2g2m8k/.test(S.box) && !/not happening/.test(S.more + S.yes), JSON.stringify([S.afw, S.more, S.yes, S.box]));
  /* no feed pump runs: step 11 says that there is plenty of water while there is, and speaks of the aux feed valve when that is shut too */
  /* a quick player: since the atmospheric dump valve passes 9 % (#876) low Tavg starts the aux feed pump about 4 minutes after the trip (it was 9), and at pace 12 it already runs */
  play('main steam valve shut in step 2, read at step 11', (id, ph, a) => {
    if (id === 'steam' && ph === 'ask' && !a.did) { a.did = 1; a.cmd({ action: 'close_msiv' }); return false; }
    if (id === 'nocool' && ph === 'ask' && !a.at11) { a.at11 = 1; S.n1 = [a.L.r.afwPump, a.L.r.sg, a.L.view().more]; a.cmd({ action: 'set_afw_block', open: false }); a.after(2, () => { a.L.clearAside(); const v = a.L.view(); S.n2 = [v.outline.join(), v.more]; a.L.choose('hours'); S.n3 = a.L.view().outline.join(); }); return false; } right(id, ph, a); }, { quiet: true, pace: 2.2 });
  ck('step 11 with the main steam valve shut: no feed pump runs, and the text says that there is plenty of water', !S.n1[0] && S.n1[1] > 60 && /^No feed pump is running now, but the steam generator still holds plenty of water\. To start one, press AUTO/.test(S.n1[2]), JSON.stringify(S.n1));
  ck('...with the aux feed valve shut too, the text says so while that valve is outlined, and the answer outlines it no more', /imrpp2g2m8k/.test(S.n2[0]) && /The valve after that pump is shut too\. To open it, click the outlined valve\.$/.test(S.n2[1]) && !/imrpp2g2m8k/.test(S.n3), JSON.stringify([S.n2, S.n3]));
  play('aux feed stopped at step 11 and 13 minutes gone', (id, ph, a) => {
    if (id === 'nocool' && ph === 'ask' && !a.did) { a.did = 1; a.cmd({ action: 'set_afw', active: false }); a.svc.handleCommand({ action: 'set_speed', value: 10 }); return false; }
    if (id === 'nocool' && ph === 'ask' && !S.low) { if (a.L.r.sg < 44) { a.L.clearAside(); S.low = [a.L.r.afwPump, a.L.r.sg, a.L.view().more]; } else return false; } right(id, ph, a); }, { quiet: true, retry: true });
  ck('...and once the level is low it does not say plenty', S.low && !S.low[0] && S.low[1] < 44 && /^No feed pump is running now\. To start one/.test(S.low[2]) && !/plenty/.test(S.low[2]), JSON.stringify(S.low));
  play('RESTORE at step 11, then the trip reset and the rods moved', (id, ph, a) => {
    if (id === 'nocool' && ph === 'ask' && !a.did) { a.did = 1; const use = c => { a.L.command(c); const no = a.svc.handleCommand(c); if (no && no.type === 'blocked') a.L.refused(no.message); return a.L.view().line; };
      S.restore = use({ action: 'isolate_feedwater', active: false }); S.why = a.L.view().reason; a.L.clearAside(); S.reset = use({ action: 'reset_rps' });
      a.after(2, () => { S.out1 = use({ action: 'rod_start', group_id: 'control_rods', direction: 1, speed: 'med' }); });
      a.after(5, () => { use({ action: 'rod_stop', group_id: 'control_rods' }); S.rods = a.L.r.rods; use({ action: 'rod_start', group_id: 'control_rods', direction: -1, speed: 'med' }); S.in1 = a.L.view().line; });
      a.after(20, () => { use({ action: 'rod_stop', group_id: 'control_rods' }); S.rods2 = a.L.r.rods; use({ action: 'scram' }); }); a.after(24, () => a.L.choose('hours')); return false; } right(id, ph, a); }, q);
  ck('RESTORE is answered in plain words', /^RESTORE does nothing now\. The plant keeps the main feed water off/.test(S.restore) && !S.why, JSON.stringify([S.restore, S.why]));
  ck('SCRAM pressed once more, which resets it: the lesson says what that did and that it does no harm', /^You reset SCRAM\. The rods stay in and the reactor stays shut down/.test(S.reset), S.reset);
  ck('...rods moved out after that: how to put them back, and INSERT is not said to do nothing', /hold INSERT/.test(S.out1) && S.rods > 0 && !/does nothing/.test(S.in1) && S.rods2 === 0, JSON.stringify([S.out1, S.rods, S.in1, S.rods2]));
  ck('"aux" and MW are explained where they stand', /MW means megawatts\. One megawatt is a million watts/.test(A.more.steamyes) && /aux \(auxiliary\) feed pump, a second feed pump/.test(A.more.nocoolask), A.more.steamyes + ' | ' + A.more.nocoolask);
  /* the pointer's texts: every part the lesson names has a plain one */
  const ids = [...new Set([].concat(...DEF.steps.map(s => [].concat(...(s.targets || []).map(t => t.items), ...[].concat(...[{ msiv: true, afwOpen: true }, {}].map(r => (typeof s.outline === 'function' ? s.outline(r) : s.outline || []).map(o => o.frame)))))))], pl = DEF.plain;
  const JARGON = /Tavg|\bleg\b|RCP|primary|secondary|AFW|MSIV|three-element|governor|hotwell|bypass|neutron|surge|rated|—|\(/i;
  ck('hover: every part the lesson names has a plain name and a plain text', ids.length > 20 && ids.every(i => pl[i] && pl[i].length === 2) && !Object.values(pl).some(x => JARGON.test(x.join(' ')) || x[1].length > 80), ids.filter(i => !pl[i]).concat(Object.values(pl).filter(x => JARGON.test(x.join(' '))).map(x => x.join(' '))).join(' | '));
}

/* ---- 5 the words */
const texts = []; (function walk(x) { if (typeof x === 'string') texts.push(x); else if (typeof x === 'function') texts.push(...(String(x).match(/'[^']{12,}'/g) || [])); else if (x && typeof x === 'object') Object.values(x).forEach(walk); })(DEF);
const BAD = /°C|MPa|—|–|[Gg]uess|score/;
ck('words: US units only, no dashes as punctuation, no "guess"', !texts.some(t => BAD.test(t)), texts.filter(t => BAD.test(t)).join(' | '));
ck('words: decay heat is named before it is used', DEF.steps.findIndex(s => /decay heat/i.test(String(s.yes))) < DEF.steps.findIndex(s => s.id === 'fades'), '');

/* ---- 6 the plant without cooling, as the last steps tell it: SCRAM, no water fed at all: no feedwater of any kind and charging off (in AUTO it saves the fuel, 2026-12-23) */
if (!INJ || INJ === 'hours') {
  const svc = new RD.SimulationService({ seed: 7 })   /* a typical ride: seeds 1 to 5, 7 and 123 damage the fuel at 278.5 to 279.5 min, seed 42 alone at 275 (#563 item 7) */; svc.selectPlant('pwr2', 'hot_full_power'); svc.running = true;
  let s; for (let i = 0; i < 20; i++) s = svc.tick();
  const t0 = s.metadata.sim_time, at = {};
  [{ action: 'scram' }, { action: 'set_afw_block', open: false }, { action: 'inject_failure', failure_id: 'loss_of_feedwater', severity: 1 }, { action: 'set_cvcs_auto', active: false }, { action: 'set_charging_flow', normalized: 0 }].forEach(c => svc.handleCommand(c));
  while (!at.damage && !(at.t > 330)) {
    if (svc.timeAcceleration !== 600) svc.handleCommand({ action: 'set_speed', value: 600 }); svc.running = true; s = svc.tick();
    const x = s.true_state; at.t = (s.metadata.sim_time - t0) / 60;
    if (!at.bare && x.core_uncovered_frac > .001) at.bare = at.t; if (x.fuel_damaged) at.damage = at.t;
  }
  const st = stepOf('nocool'), m = /dry after (\d+) minutes.*after (\d+) hours and (\d+) minutes/.exec(st.moreYes), h = +/about (\d+) hours/.exec(typeof st.yes === 'function' ? st.yes({ afwPump: true }) : st.yes)[1];
  ck('no cooling: the times in the text are this plant\'s', Math.abs(at.bare - m[1]) < 3 && Math.abs(at.damage - m[2] * 60 - m[3]) < 5 && Math.round(at.damage / 60) === h, JSON.stringify(at));
}

done();
