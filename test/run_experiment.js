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
const N = (k, v) => RD.ExperimentRunner.num(k, v), US = { temp: v => v * 1.8 + 32, target: v => v * 1.8 + 32, dref: v => v * 1.8, steam: v => v * 145.038 }, U = { temp: '°F', target: '°F', dref: '°F', steam: 'psi', power: '%', mwe: 'MW', load: 'MW' };
function fmt(k, v, how) {
  const c = US[k] || (x => x), u = U[k] ? ' ' + U[k] : '';
  if (how === 'gap') return Math.abs(N(k, c(v[0])) - N(k, c(v[1]))) + u;
  if (how === 'diff') return Math.round(v * 1.8) + u;
  v = N(k, c(v)); return (how === 'sign' && v > 0 ? '+' : '') + v.toFixed(k === 'dref' ? 1 : 0) + u;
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
/* to the start of the goal, on the measured route */
function toGoal(G, pick) { G.X.choose(pick === undefined ? 'stay' : pick); G.cmd(LOAD(80)); G.ok1 = G.until(() => G.X.canGo(), 900); G.X.go(); G.why = G.last(); G.X.go(); G.cost = G.last(); G.X.go(); G.for(5); return G; }
const mid = (v, a, b) => v >= a && v <= b, words = a => a.join(' ').replace(/\*\*/g, '').split(/\s+/).length;

const ROUTES = {
  right(ck) {
    const G = game(); let t0;
    ck('the question asks before anything else', G.last().choices.length === 3 && !G.X.canGo());
    G.X.choose('stay'); G.for(3); ck('it waits for the load', /Waiting for Load/.test(G.note()) && G.X.marks().join() === 'load' && !G.X.canGo(), G.note());
    t0 = G.svc.simTime; G.cmd(LOAD(80)); G.for(30); ck('on the way: said, and the box is no longer marked', /on its way to 80 MW/.test(G.note()) && !G.X.marks().length, G.note());
    G.until(() => G.X.canGo(), 900); const K = G.X.kept, flow = G.s.instruments.steam_flow;
    ck('settled 4.5 to 7 minutes after the press', mid((G.metAt.cut - t0) / 60, 4.5, 7), ((G.metAt.cut - t0) / 60).toFixed(1));
    G.until(() => 0, 120); G.X.go(); const why = G.last().paras.join(' '); G.X.go(); const cost = G.last().paras.join(' '); ck('the yellow reading is marked where it is spoken of', G.X.marks().join() === 'dref'); G.X.go(); G.for(5);
    ck('the goal is not met by itself', !G.until(() => G.X.canGo(), 200)); t0 = G.svc.simTime; G.cmd(LOAD(90)); G.until(() => G.X.canGo(), 900);
    ck('goal met 2.5 to 6 minutes after the press', mid((G.metAt.goal - t0) / 60, 2.5, 6), ((G.metAt.goal - t0) / 60).toFixed(1));
    G.X.go(); const end = G.last().paras.join(' '); G.for(20);
    ck('no alarm on the whole route', !Object.keys(G.alarms).length, Object.keys(G.alarms).join());
    ck('what was said never changes', !G.log.length, G.log.join());
    const f = k => US[k] ? US[k] : x => x, at = (m, k) => f(k)(K[m][k]);
    [['start', 'power', 99, 101], ['start', 'temp', 579, 582], ['start', 'steam', 823, 827], ['after', 'power', 77.7, 80], ['after', 'temp', 588, 591], ['after', 'dref', 14.5, 17.4], ['after', 'steam', 978, 991], ['end', 'power', 88.5, 91], ['end', 'temp', 582, 585], ['end', 'dref', 5.5, 8], ['end', 'steam', 885, 900]]
      .forEach(q => ck('kept ' + q[0] + '.' + q[1] + ' is in the measured range', mid(at(q[0], q[1]), q[2], q[3]), at(q[0], q[1]).toFixed(1)));
    ck('the words say up and down as the numbers do', K.after.temp > K.start.temp && K.after.steam > K.start.steam && K.after.target < K.start.target && K.end.steam < K.goal.steam && K.end.temp < K.goal.temp && K.end.dref < K.goal.dref);
    ck('about a fifth less steam at 80 MW', mid(flow, 0.77, 0.83), flow); const all = [why, cost, end].join(' ');
    ck('no number is missing and none is left in braces', !/[{}…]|undefined|NaN/.test(all), (/.{20}([{}…]|undefined|NaN).{20}/.exec(all) || [''])[0]);
    ck('every number in the text is one of the kept ones', /from 82\d psi to 9[789]\d psi/.test(why) && /fell to (78|79|80) %/.test(why) && /read \+1[4-7]\.\d °F/.test(cost) && /580 °F at 100 MW, but only 57[34] °F at 80 MW/.test(cost) && /its water is [4-8] °F cooler/.test(end), end.slice(0, 200));
    ck('neither "right" nor "wrong" nor praise', !/\b(right|wrong|correct|incorrect|well done|great|good job|left)\b/i.test(all), (/\b(right|wrong|correct|left)\b/i.exec(all) || [''])[0]);
    const S = G.X.sections(fmt), w = S.reduce((a, s) => a + words(s.paras), 0); ck('reading at 200 words a minute, the waits at 10x and 8 presses take 4 to 8 minutes', mid(w / 200 + (G.metAt.cut + 300) / 600 + 8 * 4 / 60, 4, 8), w + ' words, ' + (w / 200 + (G.metAt.cut + 300) / 600 + 8 * 4 / 60).toFixed(1) + ' min');
    /* the experiment offered at the end, and the claim it rests on */
    const p0 = K.end; G.cmd(RODS(-10)); G.for(600); G.for(0); const e = G.X.mean(); ck('ten rod steps in: power comes back within 1 %, the coolant stays 2 to 4 °F cooler', Math.abs(e.power - p0.power) < 1 && mid((p0.temp - e.temp) * 1.8, 1.5, 4), (e.power - p0.power).toFixed(2) + ' % ' + ((p0.temp - e.temp) * 1.8).toFixed(1));
    if (!printed && (printed = true)) S.forEach(s => console.log('\n## ' + s.head + '\n' + s.paras.join('\n\n') + (s.more ? '\n\nMore: ' + s.more.join(' ') : '')));
  },
  skip(ck) {
    const G = toGoal(game(7), null); ck('skipped: the text does without a guess', /^Power settled at/.test(G.why.paras[0]) && !G.X.sections(fmt)[0].chosen, G.why.paras[0]);
    ck('help comes only when asked, one at a time', !G.last().help.length && G.X.askHelp() && G.last().help.length === 1 && !/90 MW/.test(G.last().help[0]) && G.X.askHelp() && /90 MW/.test(G.last().help[1]) && !G.X.askHelp());
  },
  guesses(ck) {
    const G = toGoal(game()), sv = G.X.save(); ['stay', 'match', 'part'].forEach(c => { const X = new RD.ExperimentRunner(G.X.def, Object.assign({}, sv, { choice: c })); X.feed(G.s, true); const t = X.sections(fmt); ck('guess ' + c + ' is kept and taken up', /^You expect: /.test(t[0].chosen) && /^You expected/.test(t[2].paras[0]) && t[2].paras[0].includes(fmt('power', X.kept.after.power, '')), t[2].paras[0]); });
  },
  reload(ck) {
    const G = game(); G.X.choose('part'); G.cmd(LOAD(80)); G.for(90); const again = () => { const Y = new RD.ExperimentRunner(G.X.def, JSON.parse(JSON.stringify(G.X.save()))); Y.feed(G.s, true); return Y; };
    let a = JSON.stringify(G.X.sections(fmt)), Y = again(); ck('a reload in the wait: the same text', JSON.stringify(Y.sections(fmt)) === a && Y.n === 1); G.X = Y;
    const e = G.svc.simTime + 900; let X = Y; while (!X.canGo() && G.svc.simTime < e) { G.svc.timeAcceleration = 10; const s = G.svc.tick(); if (s) { G.s = s; X.feed(s, true); } }
    ck('and the wait goes on to its end', X.canGo()); X.go(); a = JSON.stringify(X.sections(fmt)); ck('a reload while reading: the same text, the same numbers', JSON.stringify(again().sections(fmt)) === a);
    ck('the save is small', JSON.stringify(X.save()).length < 2500, JSON.stringify(X.save()).length);
  },
  rods(ck) {
    const G = game(); G.X.choose('stay'); G.cmd(LOAD(80)); G.for(100); G.cmd(RODS(-12)); G.for(400);
    ck('rods moved: said, with the number to go back to, and no Continue', /rods are at 594 steps/.test(G.note()) && /back at 606/.test(G.note()) && !G.X.canGo(), G.note());
    G.cmd(RODS(12)); ck('rods back: it goes on', G.until(() => G.X.canGo(), 600), G.note());
    G.X.go(); G.X.go(); G.X.go(); G.for(5); G.cmd(RODS(20)); G.for(60); ck('rods in the goal: said', /rods are at 6\d\d steps/.test(G.note()) && !G.X.canGo(), G.note());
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
    ck('90 % by the steam dump, load at 80: counts', G.until(() => G.X.canGo(), 600), G.note() + ' power ' + G.X.r.power.toFixed(1)); if (G.X.go()) ck('and the text says where the steam goes', /other steam is leaving/.test(G.last().paras[0]) && !/turbine took more/.test(G.last().paras[0]), G.last().paras[0]);
  },
  pass(ck) { const G = toGoal(game()); G.cmd(LOAD(100)); G.for(500); ck('passing through 90 % does not count', !G.X.canGo() && G.X.r.power > 97, G.X.r.power); G.cmd(LOAD(90)); ck('back at 90 it does', G.until(() => G.X.canGo(), 900)); },
  rewind(ck) { const G = toGoal(game()); const c = G.svc.checkpoints.filter(k => k.metadata.sim_time < 60)[0]; const a = JSON.stringify(G.X.sections(fmt).slice(0, 4)); G.back(c); ck('the clock went back', G.svc.simTime < 80, G.svc.simTime); ck('rewound to before the cut: the text stands', JSON.stringify(G.X.sections(fmt).slice(0, 4)) === a); G.cmd(LOAD(90)); ck('and the goal can still be reached', G.until(() => G.X.canGo(), 900)); G.X.go(); ck('with words that fit', !/[…]|undefined/.test(G.last().paras[0]), G.last().paras[0]); }
};
/* route, the check that must go red, [file, text, its defect] */
const BREAK = [
  ['right', /goal is not met by itself/, [DEF, "['power', 88, 92], ['loadGap'", "['power', 70, 92], ['loadGap'"]],
  ['right', /what was said never changes/, [RUN, 'u = a === \'now\' ? self.r : self.kept[a]', "u = a === 'after' ? self.r : self.kept[a]"]],
  ['right', /none is left in braces/, [DEF, '{after.steam}', '{later.steam}']],
  ['right', /as the numbers do|kept after\.power/, [DEF, "['load', 79.5, 80.5], ['mwe', 78, 82], ['power', 76, 83]", "['load', 0, 80.5], ['mwe', 0, 99], ['power', 0, 99]"]],
  ['skip', /does without a guess/, [RUN, 'st.lead[self.choice] || st.lead.none', 'st.lead[self.choice] || st.lead.stay']],
  ['skip', /one at a time/, [RUN, 'st.help.slice(0, self.help)', 'st.help.slice(0)']],
  ['guesses', /taken up/, [DEF, "match: 'You expected power to match", "match: 'Power went to match"]],
  ['reload', /same numbers/, [RUN, 'this.kept = saved.kept || {};', '']],
  ['rods', /rods moved: said/, [DEF, "['rodsMoved', -2, 2], ['boronMoved'", "['boronMoved'"]],
  ['boron', /boron changed/, [DEF, "[['boronMoved', -9999, -4]]", "[['boronMoved', -9999, -9998]]"]],
  ['scram', /scram: said/, [DEF, "[['scram', 1, 1]]", "[['scram', 2, 2]]"]],
  ['scram', /rewound to before/, [RUN, "{ this.ring = []; this.since = null; last = null; }", 'this.stuck = 1; if (this.stuck) return false;']],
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
