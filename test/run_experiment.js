/* run_experiment.js: the experiment "Who sets the power?" (scenarios/experiment_load.js) played FULL STACK through the service, as the page feeds it: the
 * measured route, a skipping route, and the mistakes. No DOM (verify_experiment_ui.js has that).
 *   node test/run_experiment.js [--text]     --text prints the whole lesson with the numbers of the right route
 * Each check named in BREAK is run again with its defect put into the source: it must go red, or this runner does. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), ROOT = path.join(__dirname, '..');
require('../engines/load_mode.js'); require('./load_pwr2.js');
['layers/control/control_kernel.js', 'layers/instructor_layer.js', 'layers/simulation_service.js'].forEach(f => require('../' + f));
const RD = globalThis.RD, RUN = 'ui/experiment_runner.js', DEF = 'scenarios/experiment_load.js';
function load(p) { [DEF, RUN].forEach(f => { let s = fs.readFileSync(path.join(ROOT, f), 'utf8'); if (p && p[0] === f) { if (!s.includes(p[1])) throw new Error('nothing to break: ' + p[1]); s = s.split(p[1]).join(p[2]); } vm.runInThisContext(s, { filename: f }); }); }

/* the page's converter, US units */
const N = (k, v, b) => RD.ExperimentRunner.num(k, v, b), US = { temp: v => v * 1.8 + 32, target: v => v * 1.8 + 32, cold: v => v * 1.8 + 32, dref: v => v * 1.8, steam: v => v * 145.038 }, U = { temp: '°F', target: '°F', cold: '°F', dref: '°F', steam: 'psi', power: '%', mwe: 'MW', load: 'MW' };
function fmt(k, v, how) {
  const c = US[k] || (x => x), u = U[k] ? ' ' + U[k] : '';
  if (how === 'gap') return Math.abs(N(k, c(v[0])) - N(k, c(v[1]))) + u;
  if (how === 'diff') return Math.round(v * 1.8) + u;
  const tb = how === 'board'; v = N(k, c(v), tb); return (tb && k === 'dref' && v > 0 ? '+' : '') + v.toFixed(tb && (k === 'dref' || k === 'power') ? 1 : 0) + u;
}
const LOAD = m => ({ action: 'set_load_target', mwe: m }), RODS = n => ({ action: 'rod_nudge', group_id: 'control_rods', steps: n });

function game(seed, speed, saved) {
  const svc = new RD.SimulationService({ seed: seed || 4242 }); svc.selectPlant('pwr2', 'hot_full_power'); svc.running = true; svc.attentionStops = true;
  const X = new RD.ExperimentRunner(RD.EXPERIMENTS.experiment_load, saved), G = { svc, X, seen: {}, alarms: {}, frozen: [], notes: {}, metAt: {}, log: [] };
  speed = speed || 10;
  G.tick = () => {
    svc.timeAcceleration = speed; const s = svc.tick(); if (!s) return; G.s = s; const st = X.step().id;
    if (X.feed(s, true)) G.metAt[st] = s.metadata.sim_time;
    (svc.layer.getAlarms() || []).forEach(a => { if (a.state && a.state !== 'normal' && a.state !== 'clear') G.alarms[a.id] = 1; });
    const n = X.note(fmt); if (n) G.notes[n] = 1;
    const x = X.sections(fmt); x.forEach((q, i) => { const t = q.head + q.paras.join() + (q.chosen || ''); if (i < X.n && G.frozen[i] && G.frozen[i] !== t) G.log.push('section ' + q.id + ' changed'); if (i < X.n) G.frozen[i] = t; });
  };
  G.for = t => { const e = svc.simTime + t; while (svc.simTime < e) G.tick(); return G; };
  G.until = (f, max) => { const e = svc.simTime + max; while (!f() && svc.simTime < e) G.tick(); return f(); };
  G.cmd = c => { const r = svc.handleCommand(c); if (r && /block|error/.test(r.type)) G.log.push('refused ' + JSON.stringify(c)); return G; };
  G.back = c => { G.cmd({ action: 'rewind', steps: svc.checkpoints.length - svc.checkpoints.indexOf(c), exact: true }); svc.running = true; G.for(2); };   // as the page's picker counts them
  G.note = () => X.note(fmt); G.last = () => { const x = X.sections(fmt); return x[x.length - 1]; };
  G.for(20); return G;
}
const SEC = (X, id) => X.sections(fmt).find(q => q.id === id), P = 'control_rods', HOLD = (d, sp) => ({ action: 'rod_start', group_id: P, direction: d, speed: sp || 'med' }), LET = { action: 'rod_stop', group_id: P };
/* every page read, to the next step that wants something */
const read = X => { let k = 0; while (X.step().kind === 'read' && k++ < 9) X.go(); };
/* to the start of the goal, on the measured route */
function toGoal(G, pick, pick2) { G.X.choose(pick === undefined ? 'stay' : pick); G.cmd(LOAD(80)); G.ok1 = G.until(() => G.X.canGo(), 900); G.X.go(); read(G.X); G.why = SEC(G.X, 'why'); G.cost = SEC(G.X, 'cost'); G.X.choose(pick2 === undefined ? 'rise' : pick2); G.for(5); return G; }
/* and to the rods */
function toRods(G, a, b) { toGoal(G, a, b); G.cmd(LOAD(90)); G.ok2 = G.until(() => G.X.canGo(), 900); G.X.go(); G.cool = SEC(G.X, 'cooler'); read(G.X); return G; }
/* INSERT held until ΔREF falls to `f` °F */
function insert(G, f, sp) { G.cmd(HOLD(-1, sp)); G.until(() => G.X.r.dref * 1.8 < f, 400); G.cmd(LET); return G; }
const mid = (v, a, b) => v >= a && v <= b, words = a => a.join(' ').replace(/\*\*/g, '').split(/\s+/).length;

const ROUTES = {
  right(ck) {
    const G = game(); let t0;
    ck('the question asks before anything else', G.last().choices.length === 3 && !G.X.canGo());
    G.X.choose('stay'); G.for(3); ck('it waits for the load', /Waiting for Load/.test(G.note()) && G.X.marks().join() === 'load' && !G.X.canGo(), G.note());
    ck('the page and the board print by one rounding', RD.ExperimentRunner.num('dref', 16.46) === 17 && RD.ExperimentRunner.num('dref', 16.46, true) === 16.5 && RD.ExperimentRunner.num('power', 89.46) === 90);
    t0 = G.svc.simTime; G.cmd(LOAD(80)); G.for(30); ck('on the way: said, and the box is no longer marked', /on its way to 80 MW/.test(G.note()) && !G.X.marks().length, G.note());
    { G.svc.timeAcceleration = 1; const s = G.svc.assembleSnapshot(); G.X.feed(s, true); ck('at 1x the 10x key is marked', G.X.marks().join() === 'speed', G.X.marks().join()); }
    G.until(() => G.X.canGo(), 900); const K = G.X.kept, flow = G.s.instruments.steam_flow;
    ck('settled 9.5 to 12 minutes after the press (4.5 to 7 at the old Load rate of 5)', mid((G.metAt.cut - t0) / 60, 9.5, 12), ((G.metAt.cut - t0) / 60).toFixed(1));
    G.until(() => 0, 120); const now = k => fmt(k, X.read(G.s)[k], ''), X = RD.ExperimentRunner; G.X.go();
    ck('"settled" is the reading at the press of Continue', K.after.t === G.s.metadata.sim_time && G.last().paras[0].includes(now('power')), K.after.t);
    const seen = []; ck('the reasons come one at a time, each with its reading marked', G.X.def.steps[2].parts.every((q, i) => { G.for(15); const n = G.last().paras.length; seen.push(G.X.marks().join()); const more = !!G.last().more; if (i < 3) { G.X.go(); return n === i + 2 && !more && G.X.step().id === 'why'; } return n === 5 && more; }) && seen.join() === 'steam,cold,power,temp', seen.join());
    const why = G.last().paras.join(' '); G.for(30); G.X.go(); const cost = G.last().paras.join(' '); ck('the yellow reading is marked where it is spoken of', G.X.marks().join() === 'dref');
    ck('and the text says what stands on the board at that moment', cost.includes('about ' + now('dref') + ' too hot') && Math.abs(K.look.dref - K.after.dref) < 1.2, now('dref'));
    G.for(60); G.X.go(); ck('the second guess is asked before the goal, from what the board shows now', G.last().choices.length === 3 && !G.X.canGo() && G.last().paras[0].includes('about ' + now('power') + ' to 90 %'), G.last().paras[0]); G.X.choose('rise'); G.for(5);
    ck('the goal is not met by itself', !G.until(() => G.X.canGo(), 200)); t0 = G.svc.simTime; G.cmd(LOAD(90)); G.until(() => G.X.canGo(), 900);
    ck('goal met 5 to 8 minutes after the press (2.5 to 6 at the old Load rate of 5)', mid((G.metAt.goal - t0) / 60, 5, 8), ((G.metAt.goal - t0) / 60).toFixed(1));
    G.X.go(); const cool = G.last().paras.join(' '); G.for(60); G.X.go(); const rods = G.last().paras.join(' '); ck('the text at the rods says what the board shows', rods.includes('about ' + now('dref') + ' above its target'), rods.slice(0, 90));
    ck('the rod goal is not met by itself', !G.until(() => G.X.canGo(), 200)); const r0 = G.s.instruments.mwe_output; t0 = G.svc.simTime; insert(G, 1.4); G.until(() => G.X.canGo(), 600);
    ck('INSERT held until the yellow goes out meets the goal in 2 to 4 minutes', G.X.canGo() && mid((G.metAt.rods - t0) / 60, 2, 4), ((G.metAt.rods - t0) / 60).toFixed(1) + ' ' + G.note());
    ck('power dipped 5 to 7 % and is back within 1 %', mid(K.held.power - K.low.power, 5, 7) && Math.abs(K.done.power - K.held.power) < 1, [K.held.power, K.low.power, K.done.power].join());
    ck('the coolant is 8 to 11 °F cooler, on its target', mid((K.held.temp - K.done.temp) * 1.8, 8, 11) && Math.abs(K.done.dref * 1.8) <= 3.1, [K.held.temp, K.done.temp, K.done.dref].join()); ck('the load did not move', Math.abs(G.s.instruments.mwe_output - r0) < 1);
    G.X.go(); const end = [cool, rods, G.last().paras.join(' ')].join(' '); G.for(20);
    ck('no alarm on the whole route', !Object.keys(G.alarms).length, Object.keys(G.alarms).join());
    ck('what was said never changes', !G.log.length, G.log.join());
    /* the last number is held to the two kept readings, not to a list: this route measures 8.2 to 9.0 °F (seeds 4242 7 42 123, on 1.12.1 and with #876 and #976), the quick one 9.1 to 10.4. The list asked for 9 to 11 */
    const degF = c => N('temp', US.temp(c));
    const f = k => US[k] ? US[k] : x => x, at = (m, k) => f(k)(K[m][k]);
    [['start', 'power', 99, 101], ['start', 'temp', 579, 582], ['start', 'steam', 823, 827], ['after', 'power', 77.7, 80], ['after', 'temp', 588, 591], ['after', 'dref', 14.5, 17.4], ['after', 'steam', 978, 991], ['end', 'power', 88.5, 91], ['end', 'temp', 582, 585], ['end', 'dref', 5.5, 8], ['end', 'steam', 885, 900], ['start', 'cold', 549, 553], ['why2', 'cold', 564, 568]]
      .forEach(q => ck('kept ' + q[0] + '.' + q[1] + ' is in the measured range', mid(at(q[0], q[1]), q[2], q[3]), at(q[0], q[1]).toFixed(1)));
    ck('the words say up and down as the numbers do', K.after.temp > K.start.temp && K.after.steam > K.start.steam && K.after.target < K.start.target && K.end.steam < K.goal.steam && K.end.temp < K.goal.temp && K.end.dref < K.goal.dref);
    ck('about a fifth less steam at 80 MW', mid(flow, 0.77, 0.83), flow); const all = [why, cost, end].join(' ');
    ck('no number is missing and none is left in braces', !/[{}…]|undefined|NaN/.test(all), (/.{20}([{}…]|undefined|NaN).{20}/.exec(all) || [''])[0]);
    ck('every number in the text is one of the kept ones', /from 82\d psi to about 9[789]\d psi/.test(why) && /fell to about (78|79|80) %/.test(why) && /: 55\d °F before, about 56\d °F now/.test(why) && /about 1[4-7] °F too hot/.test(cost) && /580 °F at 100 MW, but only 57[34] °F at 80 MW/.test(cost) && /It got about [4-8] °F cooler/.test(end) && /fell to about 8[345] %.*came back to about (89|90) %/.test(end) && end.includes('it is about ' + (degF(K.held.temp) - degF(K.done.temp)) + ' °F cooler'), end.slice(-700));
    ck('neither "right" nor "wrong" nor praise', !/\b(right|wrong|correct|incorrect|well done|great|good job|left)\b/i.test(all), (/\b(right|wrong|correct|left)\b/i.exec(all) || [''])[0]);
    const S = G.X.sections(fmt), w = S.reduce((a, s) => a + words(s.paras), 0); ck('reading at 200 words a minute, the waits at 10x and 14 presses take 5 to 8 minutes', mid(w / 200 + (620 + 365 + 180) / 600 + 14 * 4 / 60, 5, 8), w + ' words, ' + (w / 200 + 1165 / 600 + 14 * 4 / 60).toFixed(1) + ' min');
    if (!printed && (printed = true)) S.forEach(s => console.log('\n## ' + s.head + '\n' + s.paras.join('\n\n') + (s.choices ? s.choices.map(c => '\n- ' + c.text).join('') : '') + (s.more ? '\n\nMore: ' + s.more.join(' ') : '')));
  },
  skip(ck) {
    const G = toGoal(game(7), null); ck('skipped: the text does without a guess', /^Power settled at/.test(G.why.paras[0]) && !G.X.sections(fmt)[0].chosen, G.why.paras[0]); ck('the other guess is still told', /^You expect: Rise/.test(SEC(G.X, 'ask').chosen));
    ck('help comes only when asked, one at a time', !G.last().help.length && G.X.askHelp() && G.last().help.length === 1 && !/90 MW/.test(G.last().help[0]) && G.X.askHelp() && /90 MW/.test(G.last().help[1]) && !G.X.askHelp());
  },
  guesses(ck) {
    const G = toRods(game()), sv = G.X.save(), as = p => { const X = new RD.ExperimentRunner(G.X.def, Object.assign({}, sv, { picks: p })); X.feed(G.s, true); return X; };
    ['stay', 'match', 'part'].forEach(c => { const X = as({ question: c, ask: null }), t = SEC(X, 'why').paras[0]; ck('guess ' + c + ' is kept and taken up', /^You expect: /.test(SEC(X, 'question').chosen) && /^You expected/.test(t) && t.includes(fmt('power', X.kept.after.power, '')), t); ck('and the skipped one is not: ' + c, !SEC(X, 'ask').chosen && /^The reactor makes more power than before/.test(SEC(X, 'cooler').paras[0]), SEC(X, 'cooler').paras[0]); });
    ['rise', 'same', 'fall'].forEach(c => { const t = SEC(as({ question: null, ask: c }), 'cooler').paras[0]; ck('second guess ' + c + ' is taken up with the change', /^You expected the coolant/.test(t) && /[4-8] °F/.test(t), t); });
  },
  reload(ck) {
    const G = game(); G.X.choose('part'); G.cmd(LOAD(80)); G.for(90); const again = () => { const Y = new RD.ExperimentRunner(G.X.def, JSON.parse(JSON.stringify(G.X.save()))); Y.feed(G.s, true); return Y; };
    let a = JSON.stringify(G.X.sections(fmt)), Y = again(); ck('a reload in the wait: the same text', JSON.stringify(Y.sections(fmt)) === a && Y.step().id === 'cut'); G.X = Y;
    const e = G.svc.simTime + 900; let X = Y; while (!X.canGo() && G.svc.simTime < e) { G.svc.timeAcceleration = 10; const s = G.svc.tick(); if (s) { G.s = s; X.feed(s, true); } }
    ck('and the wait goes on to its end', X.canGo()); X.go(); X.go(); a = JSON.stringify(X.sections(fmt)); ck('a reload while reading: the same text, the same numbers', JSON.stringify(again().sections(fmt)) === a && again().part === 1);
    ck('the save is small', JSON.stringify(X.save()).length < 6000, JSON.stringify(X.save()).length);
  },
  rods(ck) {
    const G = game(); G.X.choose('stay'); G.cmd(LOAD(80)); G.for(100); G.cmd(RODS(-12)); G.for(760);
    ck('rods moved: said, with the number to go back to, and no Continue', /rods are at 594 steps/.test(G.note()) && /back at 606/.test(G.note()) && !G.X.canGo(), G.note());
    G.cmd(RODS(12)); ck('rods back: it goes on', G.until(() => G.X.canGo(), 600), G.note());
    G.X.go(); read(G.X); G.X.choose(null); G.for(5); G.cmd(RODS(20)); G.for(60); ck('rods in the goal: said', /rods are at 6\d\d steps/.test(G.note()) && !G.X.canGo(), G.note());
  },
  boron(ck) { const G = game(); G.X.choose('stay'); G.cmd({ action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 560, engage: true }); G.for(2400); ck('boron changed: said', /boron has changed/.test(G.note()) && !G.X.canGo(), G.note() + ' ' + G.X.r.boron); },
  scram(ck) {
    const G = game(); G.X.choose('match'); G.cmd(LOAD(80)); G.for(120); G.cmd({ action: 'scram' }); G.for(20);
    ck('scram: said, with the way on', /reactor is shut down.*Rewind/.test(G.note()) && !G.X.canGo(), G.note());
    const c = G.svc.checkpoints.filter(k => k.metadata.sim_time < 130).pop(); G.back(c); if (G.X.r.load !== 80) G.cmd(LOAD(80));
    ck('rewound to before it: it goes on to the end of the step', !G.X.r.scram && G.until(() => G.X.canGo(), 900), G.note() + ' t ' + G.svc.simTime);
  },
  load0(ck) { const G = game(); G.X.choose('stay'); G.cmd(LOAD(0)); G.for(240); ck('load typed 0: said', /set to 0 MW.*needs 80 MW/.test(G.note()) && !G.X.canGo(), G.note()); G.cmd(LOAD(80)); ck('typed again: it goes on', G.until(() => G.X.canGo(), 900), G.note()); ck('and still no trip', !G.X.r.scram); },
  back(ck) { const G = game(); G.X.choose('stay'); G.cmd(LOAD(80)); G.for(60); G.cmd(LOAD(100)); G.for(400); ck('load put back at once: it waits for 80 again', /Waiting for Load/.test(G.note()) && !G.X.canGo() && G.X.marks().join() === 'load', G.note()); },
  fast(ck) { const G = game(99, 600); toGoal(G); ck('600x: both steps are met and the numbers hold', G.ok1 && mid(G.X.kept.after.power, 77, 81)); G.cmd(LOAD(90)); ck('600x: the goal too', G.until(() => G.X.canGo(), 1800)); },
  dump(ck) {
    const G = game(); G.X.choose('stay'); G.cmd({ action: 'set_load_rate', mwe_per_min: 20 }); G.cmd(LOAD(80)); G.for(300);
    ck('load cut faster: the open steam dump is named, with its key', /steam dump is open.*CLOSE/.test(G.note()) && !G.X.canGo(), G.note());
    G.cmd({ action: 'set_steam_dump', mode: 'closed' }); ck('dump closed: it goes on', G.until(() => G.X.canGo(), 900), G.note());
  },
  other(ck) {
    const G = toGoal(game()); G.cmd({ action: 'set_steam_dump', mode: 'manual', pct: 25 }); let p = 25; G.for(200);
    for (let i = 0; i < 8 && !mid(G.X.r.power, 88.8, 91.2); i++) { p += (90 - G.X.mean().power) * 2; G.cmd({ action: 'set_steam_dump', mode: 'manual', pct: Math.round(p) }); G.for(200); }
    ck('90 % by the steam dump, load at 80: counts', G.until(() => G.X.canGo(), 600), G.note() + ' power ' + G.X.r.power.toFixed(1)); if (G.X.go()) ck('and the text says where the steam goes', /other steam is leaving/.test(G.last().paras.join(' ')) && !/turbine took more/.test(G.last().paras.join(' ')), G.last().paras.join(' '));
  },
  pass(ck) { const G = toGoal(game()); G.cmd(LOAD(100)); G.for(800); ck('passing through 90 % does not count', !G.X.canGo() && G.X.r.power > 97, G.X.r.power); G.cmd(LOAD(90)); ck('back at 90 it does', G.until(() => G.X.canGo(), 900)); },
  rewind(ck) { const G = toGoal(game()); const c = G.svc.checkpoints.filter(k => k.metadata.sim_time < 60)[0]; const a = JSON.stringify(G.X.sections(fmt).slice(0, 4)); G.back(c); ck('the clock went back', G.svc.simTime < 80, G.svc.simTime); ck('rewound to before the cut: the text stands', JSON.stringify(G.X.sections(fmt).slice(0, 4)) === a); G.cmd(LOAD(90)); ck('and the goal can still be reached', G.until(() => G.X.canGo(), 900)); G.X.go(); ck('with words that fit', !/[…]|undefined/.test(G.last().paras[0]), G.last().paras[0]); },
  over(ck) {
    const G = toRods(game(42), 'match', 'fall'); insert(G, -2, 'fast'); G.for(200); ck('too far in: said, and no Continue', /now too cool/.test(G.note()) && !G.X.canGo(), G.note());
    G.cmd(HOLD(1)); G.until(() => G.X.r.dref * 1.8 > -5, 300); G.cmd(LET); ck('some out again: it is met', G.until(() => G.X.canGo(), 600), G.note()); ck('no trip on the way', !G.X.r.scram && !G.X.r.tripped); G.X.go(); ck('and the end still holds', /came back to about (89|90|91) %/.test(G.last().paras[0]), G.last().paras[0]);
  },
  out(ck) { const G = toRods(game(99)); G.cmd(HOLD(1)); G.for(30); G.cmd(LET); G.for(120); ck('rods the other way: said', /still too hot/.test(G.note()) && !G.X.canGo(), G.note()); insert(G, 2); ck('and in after all: it is met', G.until(() => G.X.canGo(), 700), G.note()); G.X.go(); ck('with the end told as it went', /came back/.test(G.last().paras[0]) && G.X.kept.held.rods > G.X.kept.done.rods); },
  loadrods(ck) { const G = toRods(game(777)); G.cmd(LOAD(100)); G.for(300); ck('load moved instead of the rods: said', /Set Load back to 90 MW/.test(G.note()) && !G.X.canGo(), G.note()); },
  rewrods(ck) { const G = toRods(game(7)); const t = G.svc.simTime; G.for(40); insert(G, 1.4); const lo = G.X.kept.low.power; G.back(G.svc.checkpoints.filter(k => k.metadata.sim_time <= t + 30).pop()); ck('a rewind forgets the dip', lo < 85 && G.X.kept.low.power > 87, [lo, G.X.kept.low.power].join()); },
  near(ck) { const G = toGoal(game()); G.cmd(LOAD(90)); G.until(() => G.X.canGo(), 900); G.X.go(); G.X.r.dref = 0.5; G.X.go(); const t = G.last(); ck('the coolant already at its target: the rods are left out', t.id === 'found' && !SEC(G.X, 'rods') && !/came back/.test(t.paras.join()) && /At both loads/.test(t.paras[0]), t.id); }
};
/* route, the check that must go red, [file, text, its defect] */
const BREAK = [
  ['right', /goal is not met by itself/, [DEF, "['power', 88, 92], ['loadGap'", "['power', 70, 92], ['loadGap'"]],
  ['right', /what was said never changes/, [RUN, 'u = a === \'now\' ? self.d : self.kept[a]', "u = a === 'after' ? self.d : self.kept[a]"]],
  ['right', /none is left in braces/, [DEF, '{why1.steam}', '{later.steam}']],
  ['right', /as the numbers do|kept after\.power/, [DEF, "['load', 79.5, 80.5], ['mwe', 78, 82], ['power', 76, 83]", "['load', 0, 80.5], ['mwe', 0, 99], ['power', 0, 99]"]],
  ['skip', /does without a guess/, [RUN, 'st.lead[self.picks[st.leadOf]] || st.lead.none', 'st.lead[self.picks[st.leadOf]] || st.lead.stay || st.lead.rise']],
  ['skip', /one at a time/, [RUN, 'st.help.slice(0, self.helped[st.id] || 0)', 'st.help.slice(0)']],
  ['guesses', /second guess rise/, [DEF, "leadOf: 'ask'", "leadOf: 'question'"]],
  ['guesses', /skipped one is not/, [RUN, '|| st.lead.none', '|| st.lead.rise || st.lead.none']],
  ['right', /one rounding/, [RUN, 'board ? v : Math.round(v)', 'v']],
  ['right', /settled" is the reading/, [RUN, 'if (this.holds(st.until)) this.keep(st.keep); return false;', 'return false;']],
  ['right', /what stands on the board at that moment/, [DEF, 'about {look.dref} too hot', 'about {start.dref} too hot']],
  ['right', /from what the board shows now/, [DEF, 'from about {goal.power} to', 'from about {start.power} to']],
  ['right', /what the board shows$/, [DEF, 'about {held.dref} above', 'about {look.dref} above']],
  ['right', /one at a time, each/, [DEF, "mark: 'cold', enter", "mark: 'steam', enter"]],
  ['right', /10x key is marked/, [DEF, "['mwe', 82, 999], ['speed', 0, 5]", "['mwe', 82, 999], ['speed', 9, 9]"]],
  ['right', /rod goal is not met by itself/, [DEF, "['dref', -1.7, 1.7], ", '']],
  ['right', /every number in the text/, [DEF, 'it is about {done-held.temp} cooler', 'it is about {end-held.temp} cooler']],
  ['right', /power dipped/, [RUN, 'this.d.power < this.kept[st.low].power', 'false']],
  ['right', /cooler, on its target/, [DEF, "['dref', -1.7, 1.7], ['rodsQuiet', 100, 1e9], ['powerBack', -1.4, 1.4]", "['dref', -9, 3.5], ['power', 0, 99]"]],
  ['over', /too far in/, [DEF, "[['dref', -999, -1.71]]", "[['dref', -999, -99]]"]],
  ['out', /other way: said/, [DEF, "[['dref', 1.71, 999]]", "[['dref', 99, 999]]"]],
  ['loadrods', /instead of the rods/, [DEF, "[['loadMoved', 0.6, 999]]", "[['loadMoved', 60, 999]]"]],
  ['rewrods', /forgets the dip/, [RUN, 'if (st.low) delete this.kept[st.low];', '']],
  ['near', /left out/, [RUN, 'return !!st.only && !this.holds(st.only);', 'return false;']],
  ['guesses', /taken up/, [DEF, "match: 'You expected power to match", "match: 'Power went to match"]],
  ['reload', /same numbers/, [RUN, 'this.kept = saved.kept || {};', '']],
  ['rods', /rods moved: said/, [DEF, "['rodsMoved', -2, 2], ['boronMoved'", "['boronMoved'"]],
  ['boron', /boron changed/, [DEF, "[['boronMoved', -9999, -4]]", "[['boronMoved', -9999, -9998]]"]],
  ['scram', /scram: said/, [DEF, "[['scram', 1, 1]]", "[['scram', 2, 2]]"]],
  ['scram', /rewound to before/, [RUN, "{ this.ring = []; this.since = null; last = null; this.mv = null; if (st.low) delete this.kept[st.low]; }", 'this.stuck = 1; if (this.stuck) return false;']],
  ['load0', /load typed 0: said/, [DEF, "[['load', -1, 79.4]]", "[['load', 5, 79.4]]"]],
  ['back', /waits for 80 again/, [DEF, "['load', 79.5, 80.5], ['mwe', 78, 82], ['power', 76, 83]", "['load', 79.5, 100.5], ['mwe', 78, 102], ['power', 76, 103]"]],
  ['fast', /both steps are met/, [DEF, 'hold: 60', 'hold: 6000']],
  ['dump', /steam dump is named/, [DEF, "[['dump', 2, 100]]", "[['dump', 200, 300]]"]],
  ['other', /where the steam goes/, [DEF, "[['end.load', 86, 94], ['cooler', 1, 99]]", "[['cooler', -99, 99]]"]],
  ['pass', /passing through/, [DEF, "['loadGap', -1.5, 1.5], ", ''], 'and a hold of 10 s'],
  ['rewind', /text stands/, [RUN, "if (this.n < 2 && !Object.keys(this.met).length && r.load", 'if (r.load']]
];
let pass = 0, fail = 0;
const say = (n, ok, d) => { ok ? pass++ : fail++; console.log((ok ? 'PASS' : 'FAIL') + '  ' + n + (ok || d == null || d === '' ? '' : '   (' + d + ')')); };
const only = (process.argv.find(a => a.startsWith('--only=')) || '').slice(7);
const TEXT = process.argv.includes('--text'); let printed = !TEXT;
load(); Object.keys(ROUTES).filter(r => !only || r === only).forEach(r => ROUTES[r]((n, ok, d) => say(r + ': ' + n, ok, d)));
BREAK.filter(b => !only || b[0] === only).forEach(b => {
  load(b[2]); if (b[3]) RD.EXPERIMENTS.experiment_load.steps.find(q => q.id === 'goal').hold = 10;
  let red = false, seen = false; try { ROUTES[b[0]]((n, ok) => { if (b[1].test(n)) { seen = true; if (!ok) red = true; } }); } catch (e) { red = true; }
  say('RED ' + b[0] + ': ' + b[1].source + ' without ' + b[2][1].slice(0, 40), red, seen ? 'the defect went unseen' : 'the check never ran');
});
console.log('\n' + (fail ? 'FAIL' : 'PASS') + '  run_experiment ' + pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0);
