/*
 * run_events.js — THE SEQUENCE-OF-EVENTS STREAM GATE (#437).
 *
 *   node test/run_events.js
 *
 * WHY IT EXISTS
 * -------------
 * `RD.Events` is a PREREQUISITE for three separate features — the chart's SOE ribbon
 * (#442), checklist relevance ordering (#443) and the lanes' mode annotations (#441) —
 * so a defect in it is a defect in all three, and two of the three are visual, where a
 * missing marker looks like "nothing happened" rather than like a bug. That is the same
 * shape as #432: a recording instrument whose failure mode is silence.
 *
 * The file is a plain global script for the same reason ui/diag_recorder.js is: so this
 * runner can drive it in Node against a REAL plant rather than a fixture. Every assertion
 * below is made against a stepped PWR, not a hand-built snapshot — a hand-built one would
 * assert my idea of what the plant does, which is the trap HR10 names.
 *
 * WHAT IT ASSERTS, and why these
 * ------------------------------
 *   TR-1  seeding — the first observe() must NOT emit. A stream that announces the state
 *         it found (RCP start, MSIV open, condenser available) opens every session with
 *         a burst of artefacts, and they are indistinguishable from real edges downstream.
 *   TR-2  real edges — drive a trip and require the events the operator actually saw,
 *         with the right TIER (tier is set at emission by contract, so a wrong tier is a
 *         wrong marker for ever) and the right ACTOR.
 *   TR-3  operator vs plant — the distinction the timeline exists to teach. A blocked
 *         command must not appear at all: the plant did not change.
 *   TR-4  rewind — the recorded future is dropped AND the edge state is forgotten, or the
 *         first observe() after a rewind compares against a future that did not happen
 *         and invents an edge out of it.
 *   TR-5  one detector — the alarm/scram edges come from the recorder's hook, never from
 *         a second diff of s.alarms in this file's own code (a static check, because the
 *         duplicate would be invisible at runtime until the two disagreed).
 *   TR-6  wiring — the script tag, the load order, and the three call sites in app.js.
 *   TR-7  the watch table names instrument fields the board reads (HR1, #918).
 *   TR-10 the ribbon follows the PORV lamp: a stuck-open PORV commanded shut marks
 *         "PORV shut" while the disc stays open (#918).
 *
 * LAYER: full stack (M4+M5+M6), driven by `svc.tick()` in a loop. NEVER `svc.start()`,
 * which arms setTimeout and advances in WALL time — see the table in test/measure_stack.js.
 */
'use strict';
var fs = require('fs');
var path = require('path');
var ROOT = path.join(__dirname, '..');
function load(p) { require(path.join(ROOT, p)); }

require('./load_pwr2.js');
['layers/instructor_layer.js', 'layers/simulation_service.js',
 'ui/diag_recorder.js', 'ui/event_stream.js'].forEach(load);

var RD = globalThis.RD;
var GREEN = '\x1b[32m', RED = '\x1b[31m', DIM = '\x1b[2m', RST = '\x1b[0m', BOLD = '\x1b[1m';
var nPass = 0, nFail = 0;
function ck(name, ok, detail) {
  if (ok) { nPass++; console.log('  ' + GREEN + 'PASS' + RST + '  ' + name + (detail ? DIM + '  (' + detail + ')' + RST : '')); }
  else { nFail++; console.log('  ' + RED + 'FAIL' + RST + '  ' + name + (detail ? '  ' + RED + detail + RST : '')); }
}
function head(s) { console.log('\n' + BOLD + s + RST); }

// --------------------------------------------------------------------------- the harness
// Mirrors ui/app.js's wiring exactly: the recorder detects alarm/scram edges and feeds the
// stream through its onEvent hook; the stream observes the same broadcast the recorder
// ticked on. Anything this harness has to do that app.js does not is a wiring bug.
function run(opts) {
  var svc = new RD.SimulationService({ seed: 4660 });
  svc.selectPlant('pwr2', opts.ic || 'hot_full_power');
  svc.running = true;
  svc.timeAcceleration = opts.accel || 1;
  svc.attentionStops = false;

  var ev = RD.Events.create();
  ev.reset(0, 'pwr');
  var rec = RD.DiagRecorder.create({ onEvent: function (t, type, detail) { ev.fromRecorder(t, type, detail); } });
  rec.reset('init', null, 0, 'pwr');

  var sched = (opts.cmds || []).map(function (c) { return { at: c.at, body: c.body, sent: false }; });
  var snap = svc.assembleSnapshot(), kept = null;
  while (svc.simTime < opts.forSec) {
    for (var i = 0; i < sched.length; i++) {
      if (!sched[i].sent && svc.simTime >= sched[i].at) {
        var r = svc.handleCommand(sched[i].body);
        var bad = !!(r && (r.type === 'blocked' || r.type === 'error'));
        rec.command(svc.simTime, sched[i].body, bad, false);
        ev.command(svc.simTime, sched[i].body, bad);
        sched[i].sent = true;
      }
    }
    snap = svc.tick();
    rec.tick(snap, svc.takeFine ? svc.takeFine() : null);
    ev.observe(snap);
    if (opts.keepAt != null && !kept && svc.simTime >= opts.keepAt)
      kept = { true_state: JSON.parse(JSON.stringify(snap.true_state)), instruments: JSON.parse(JSON.stringify(snap.instruments)),
               metadata: JSON.parse(JSON.stringify(snap.metadata)) };
  }
  return { svc: svc, ev: ev, rec: rec, snap: snap, kept: kept };
}
function types(ev) { return ev.all().map(function (e) { return e.type; }); }
function ofType(ev, t) { return ev.all().filter(function (e) { return e.type === t; }); }

// ==================================================================== TR-1: seeding
head('TR-1  the observer does not announce the state it found');
(function () {
  // Hot full power: RCPs running, MSIVs open, condenser available, turbine on line. Every
  // one of those is a watched boolean sitting TRUE at t=0. None of them is an event.
  var r = run({ forSec: 20 });
  var t = types(r.ev);
  ck('no rcp_start from the seeding pass', t.indexOf('rcp_start') === -1, t.slice(0, 8).join(','));
  ck('no afw_start from the seeding pass', t.indexOf('afw_start') === -1);
  ck('no condenser_lost from the seeding pass', t.indexOf('condenser_lost') === -1);
  ck('no mode_change from the seeding pass', t.indexOf('mode_change') === -1);
  // A steady plant at power is allowed to be quiet. It is NOT allowed to be noisy.
  ck('a steady 20 s at power stays quiet', r.ev.count() <= 4, r.ev.count() + ' events: ' + t.join(','));
}());

// ==================================================================== TR-2: real edges
head('TR-2  a real trip produces the events, tiers and refs a timeline needs');
(function () {
  var r = run({ forSec: 240, cmds: [{ at: 30, body: { action: 'scram' } }] });
  var t = types(r.ev);
  var sc = ofType(r.ev, 'scram')[0];
  ck('the scram is on the stream', !!sc, t.join(',').slice(0, 120));
  ck('…at tier 1 (plant-defining)', !!sc && sc.tier === 1, sc ? 'tier=' + sc.tier : '—');
  ck('…attributed to the plant, not the operator', !!sc && sc.actor === 'plant', sc ? sc.actor : '—');
  ck('…carrying a component ref the highlight bus can resolve', !!sc && sc.ref === 'SCRAM', sc ? String(sc.ref) : '—');
  ck('…and after the operator command that caused it',
    !!sc && ofType(r.ev, 'cmd_scram').length === 1 && ofType(r.ev, 'cmd_scram')[0].t <= sc.t);
  // The turbine goes with the reactor above P-9; either way the trip is a tier-1 event.
  var tt = ofType(r.ev, 'turbine_trip')[0];
  ck('the turbine trip is a tier-1 event', !!tt && tt.tier === 1, tt ? 'tier=' + tt.tier + ' t=' + tt.t.toFixed(1) : 'absent');
  ck('alarms reach the stream as component-tier events', ofType(r.ev, 'alarm').length > 0,
    ofType(r.ev, 'alarm').length + ' alarm events');
  ck('an alarm clearing is tier 3, not tier 2',
    ofType(r.ev, 'alarm_clear').every(function (e) { return e.tier === 3; }));
  ck('every event carries t, type, tier, ref, actor',
    r.ev.all().every(function (e) {
      return typeof e.t === 'number' && typeof e.type === 'string' &&
        (e.tier === 1 || e.tier === 2 || e.tier === 3) &&
        (e.ref === null || typeof e.ref === 'string') &&
        (e.actor === 'plant' || e.actor === 'operator');
    }));
  // The window query is what the ribbon draws from.
  var win = r.ev.inWindow(25, 60);
  ck('inWindow() returns only what fell inside it',
    win.length > 0 && win.every(function (e) { return e.t >= 25 - 1e-6 && e.t <= 60 + 1e-6; }),
    win.length + ' in [25,60] of ' + r.ev.count());
}());

// ============================================================== TR-3: operator vs plant
head('TR-3  operator actions are distinguished from plant responses');
(function () {
  var r = run({
    forSec: 120,
    cmds: [{ at: 20, body: { action: 'rod_nudge', group_id: 'control_rods', steps: -5 } },
           { at: 40, body: { action: 'set_rcp', running: false } }]
  });
  var op = r.ev.all().filter(function (e) { return e.actor === 'operator'; });
  var pl = r.ev.all().filter(function (e) { return e.actor === 'plant'; });
  ck('operator commands appear as operator events', op.length >= 1, op.map(function (e) { return e.type; }).join(','));
  ck('plant responses appear as plant events', pl.length >= 1, pl.length + ' plant events');
  ck('the RCP command is a component-tier operator event',
    op.some(function (e) { return e.type === 'cmd_set_rcp' && e.tier === 2 && e.ref === 'Reactor Coolant Pumps (RCP)'; }));
  ck('an unlisted command falls to tier 3 rather than inventing a tier',
    op.filter(function (e) { return e.type === 'cmd_rod_nudge'; }).every(function (e) { return e.tier === 3; }));
  // Stopping the pumps is the operator's action; the pumps stopping is the plant's.
  var stop = ofType(r.ev, 'rcp_stop')[0];
  ck('the resulting rcp_stop is attributed to the PLANT', !!stop && stop.actor === 'plant',
    stop ? stop.actor : 'no rcp_stop');
}());
(function () {
  // A blocked command changed nothing, so it is not on the timeline. Asserted by
  // INJECTION rather than by hoping one gets blocked: call command() with blocked=true.
  var ev = RD.Events.create(); ev.reset(0, 'pwr');
  ev.command(10, { action: 'set_rcp', running: true }, true);
  ck('a blocked command produces no event', ev.count() === 0, ev.count() + ' events');
  ev.command(11, { action: 'set_rcp', running: true }, false);
  ck('…and the same command unblocked does', ev.count() === 1);
}());

// ==================================================================== TR-4: rewind
head('TR-4  a rewind drops the future AND forgets the edge state');
(function () {
  var r = run({ forSec: 200, keepAt: 40, cmds: [{ at: 30, body: { action: 'scram' } }] });
  var before = r.ev.count();
  // The rewind point sits 10 s after the trip, ahead of the post-trip alarm cascade. It was
  // t=60 until #872 (rc3): then the one later event was the AFW start at 65.3 s; SG shrink on
  // the trip brought the low-low level and the AFW start to 54.9 s, leaving nothing after 60
  // (MEASURED). At t=40 the future is four events: PZR pressure low 42.7 s, cooldown rate high
  // 45.3 s, PZR level deviation high 47.9 s, AFW start 54.9 s (MEASURED, rc3).
  var T_RW = 40;
  var late = r.ev.all().filter(function (e) { return e.t > T_RW; }).length;
  ck('there is a recorded future to drop', late > 0, late + ' events after t=' + T_RW);
  r.ev.rewind(T_RW);
  ck('events after the rewind point are gone',
    r.ev.all().every(function (e) { return e.t <= T_RW + 0.001; }), before + ' -> ' + r.ev.count());
  // The trap: the next observe() sees the plant as it was at the rewind point (the copy
  // kept at t=40, AFW not yet started), and must treat it as a fresh seed rather than as
  // edges against readings from a t=200 future that no longer exists. Until rc3 this fed
  // the t=200 snapshot itself, which equals the stale edge state, so deleting the reset
  // in rewind() passed (MEASURED BLIND, rc3); against the t=40 copy it invents an
  // afw_stop.
  var n = r.ev.count();
  r.ev.observe(r.kept);
  ck('the first observe() after a rewind re-seeds instead of emitting',
    r.ev.count() === n, (r.ev.count() - n) + ' invented events');
}());

// ============================================================ TR-5: one detector only
head('TR-5  alarm and scram edges have exactly one detector');
(function () {
  var src = fs.readFileSync(path.join(ROOT, 'ui/event_stream.js'), 'utf8');
  // The recorder owns these. If this file ever grows its own alarm diff, the two can
  // disagree — which is #432's shape, and is invisible until they do.
  ck('event_stream.js does not diff s.alarms itself', !/\.alarms\b/.test(src),
    (src.match(/.{0,40}\.alarms.{0,30}/) || [''])[0]);
  ck('event_stream.js does not read rps_state itself', !/rps_state/.test(src));
  ck('…it takes them from the recorder hook', /fromRecorder/.test(src));
  var app = fs.readFileSync(path.join(ROOT, 'ui/app.js'), 'utf8');
  ck('app.js feeds the recorder hook into the stream', /RD\.Events\.fromRecorder\(/.test(app));
}());

// ==================================================================== TR-6: wiring
head('TR-6  the stream is actually wired into the shell');
(function () {
  var html = fs.readFileSync(path.join(ROOT, 'ui/shell.html'), 'utf8');
  var iEv = html.indexOf('event_stream.js'), iApp = html.indexOf('src="app.js"');
  ck('ui/shell.html loads event_stream.js', iEv !== -1);
  ck('…before app.js, which subscribes at load', iEv !== -1 && iApp !== -1 && iEv < iApp,
    'event_stream@' + iEv + ' app@' + iApp);
  var app = fs.readFileSync(path.join(ROOT, 'ui/app.js'), 'utf8');
  // observe() must ride diagTick — the SYNCHRONOUS per-broadcast subscriber. Inside the
  // rAF paint it would see rows one frame late, which is exactly the #432 defect.
  // The function body to its closing brace, not a fixed 900 characters: rc29's nudge line pushed the
  // call past that window and the check read a correct diagTick as wrong (2026-12-15).
  var dt0 = app.indexOf('function diagTick('), dt = app.slice(dt0, app.indexOf('\n  }\n', dt0));
  ck('observe() is called from diagTick, the synchronous subscriber', /RD\.Events\.observe\(/.test(dt),
    dt.split('\n').slice(0, 3).join(' ').slice(0, 60));
  ck('commands reach the stream from cmd()', /RD\.Events\.command\(/.test(app));
  ck('a plant change resets the stream', /RD\.Events\.reset\(/.test(app));
}());

// ======================================================= TR-7: the table is honest
head('TR-7  the watch table names fields and labels that exist');
(function () {
  var r = run({ forSec: 10 });
  /* THE ROWS READ THE BOARD'S CHANNELS (#918, HR1). Until #918 this asserted `w.f in
   * true_state`, and it reddened an attempt to add the instrument-only safety_relief_active
   * row; the rule it encoded (the ribbon watches the plant) is reversed. The new form keeps
   * the old one's purpose — a watched field that does not exist is a row that never fires —
   * against the channel the rows now read, and adds the claim the rule makes: each field is
   * one the board itself draws from (IN(s).<f> in the wiring, or an `ins: '<f>'` chart series). */
  var ins = r.snap.instruments;
  var miss = RD.Events.WATCH.pwr.filter(function (w) { return ins[w.f] === undefined; });
  ck('every watched field exists in instruments', miss.length === 0,
    miss.map(function (w) { return w.f; }).join(','));
  // Comments stripped first, so a field named only in a comment does not count as read.
  function code(src) { return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/[^\n]*/g, '$1'); }
  var wiringSrc = code(fs.readFileSync(path.join(ROOT, 'ui/diagram/board/pwr_board_wiring.js'), 'utf8'));
  var appSrc = code(fs.readFileSync(path.join(ROOT, 'ui/app.js'), 'utf8'));
  var unread = RD.Events.WATCH.pwr.filter(function (w) {
    return wiringSrc.indexOf('IN(s).' + w.f) === -1 && appSrc.indexOf("ins: '" + w.f + "'") === -1;
  });
  ck('every watched field is one the board reads', unread.length === 0,
    unread.map(function (w) { return w.f; }).join(','));
  var evSrc = fs.readFileSync(path.join(ROOT, 'ui/event_stream.js'), 'utf8');
  var obs = evSrc.slice(evSrc.indexOf('Stream.prototype.observe'), evSrc.indexOf('Stream.prototype.command'));
  ck('observe() reads no true_state', obs.length > 100 && !/true_state/.test(obs),
    (obs.match(/.{0,30}true_state.{0,20}/) || ['clean'])[0]);
  // The refs are CONTROL_LABEL_MAP labels. That file is browser-side (it pulls in the
  // board), so read it as TEXT — the point is that a ref cannot be a typo nobody notices
  // until the highlight bus silently fails to light anything.
  var wiring = fs.readFileSync(path.join(ROOT, 'ui/diagram/board/pwr_board_wiring.js'), 'utf8');
  /* THE WHOLE MAP, NOT THE FIRST 4,000 BYTES OF IT (#605). This was a fixed byte window, so the
   * check silently stopped covering every label that fell past it — and the map is commented
   * heavily, so ADDING A COMMENT could red this gate for a label that never moved. That is what
   * happened: a comment above 'Accumulator valve' pushed it past the window and the runner
   * reported the label as missing from a map it was still in. Bound it on the literal's own
   * closing brace instead, the PRED_DISPLAY idiom in run_checklist_pwr2.js. */
  var mapM = /var CONTROL_LABEL_MAP = \{[\s\S]*?\n\s*\};/.exec(wiring);
  ck('the CONTROL_LABEL_MAP literal is readable as text', !!mapM, mapM ? 'ok' : 'regex found no map');
  var map = mapM ? mapM[0] : '';
  var refs = RD.Events.WATCH.pwr.map(function (w) { return w.ref; })
    .concat(Object.keys(RD.Events.CMD_REF).map(function (k) { return RD.Events.CMD_REF[k]; }))
    .filter(Boolean);
  var bad = refs.filter(function (ref) { return map.indexOf("'" + ref + "'") === -1; });
  ck('every component ref is a real CONTROL_LABEL_MAP label', bad.length === 0, bad.join(' | '));
  ck('every watched channel names at least one edge as an event',
    RD.Events.WATCH.pwr.every(function (w) { return w.on || w.off; }));
  ck('every tier in the tables is 1, 2 or 3',
    RD.Events.WATCH.pwr.every(function (w) { return [1, 2, 3].indexOf(w.tier) !== -1; }) &&
    Object.keys(RD.Events.CMD_TIER).every(function (k) { return [1, 2, 3].indexOf(RD.Events.CMD_TIER[k]) !== -1; }));
}());

// ================================================= TR-9: the chart's control marks (#938)
head('TR-9  the player\'s control actions become marks, in the board\'s words');
(function () {
  function stream() { var e = RD.Events.create(); e.reset(0, 'pwr'); return e; }
  function texts(e) { return e.actions().map(function (m) { return m.text; }).join(' | '); }
  // THE BOARD IS THE LIST: every command a board control sends is a mark, or is named here as
  // not one. A control added to the board without a word for its mark reddens this.
  var wiring = fs.readFileSync(path.join(ROOT, 'ui/diagram/board/pwr_board_wiring.js'), 'utf8');
  var NOT_A_MARK = { rod_stop: 'ends the mark rod_start opened', rod_speed: 'picks the speed of the next press; nothing in the plant moves (2026-12-26)' };
  var sent = {};
  (wiring.match(/cmd\(\{ action: [^,}]+/g) || []).forEach(function (s) {
    (s.match(/'[a-z_]+'/g) || []).forEach(function (q) { sent[q.slice(1, -1)] = true; });
  });
  var unnamed = Object.keys(sent).filter(function (a) { return !RD.Events.ACTS[a] && !NOT_A_MARK[a]; });
  ck('every command the board sends has a mark', Object.keys(sent).length > 30 && unnamed.length === 0,
    Object.keys(sent).length + ' commands' + (unnamed.length ? ', unnamed: ' + unnamed.join(',') : ''));

  /* #919: the attribution tables must be keyed on commands something actually sends (board
   * wiring or app.js), else the entry is dead; and the operator actions the audit found
   * unattributed must be in them. */
  var appSrc = fs.readFileSync(path.join(ROOT, 'ui/app.js'), 'utf8'), sentAny = Object.assign({}, sent);
  appSrc.replace(/action: *'([a-z_]+)'/g, function (m, a) { sentAny[a] = true; return m; });
  var deadT = Object.keys(RD.Events.CMD_TIER).concat(Object.keys(RD.Events.CMD_REF)).filter(function (a) { return !sentAny[a]; });
  ck('every CMD_TIER / CMD_REF key is a command the board or app sends', deadT.length === 0, deadT.join(','));
  /* THE PARTITION (#919, the ACTS / NOT_A_MARK idiom): every command the board sends is a tiered
   * event or named tier 3 by design with a reason; a new board command in neither reddens. */
  var undecided = Object.keys(sent).filter(function (a) { return !RD.Events.CMD_TIER[a] && !RD.Events.MINOR_BY_DESIGN[a]; });
  ck('every board command is in CMD_TIER or MINOR_BY_DESIGN', undecided.length === 0, undecided.join(','));
  var both = Object.keys(RD.Events.MINOR_BY_DESIGN).filter(function (a) { return RD.Events.CMD_TIER[a] || !sent[a] || !RD.Events.MINOR_BY_DESIGN[a]; });
  ck('MINOR_BY_DESIGN names only board commands not tiered, each with a reason', both.length === 0, both.join(','));
  var noRef = Object.keys(RD.Events.CMD_TIER).filter(function (a) { return RD.Events.CMD_TIER[a] <= 2 && sent[a] && !RD.Events.CMD_REF[a] && a !== 'rod_stop'; });
  ck('every tier 1-2 board command names its component in CMD_REF', noRef.length === 0, noRef.join(','));
  /* EFFECT: the full-height pass (app.js, ev.tier === 1) draws a manual turbine trip and an RPS reset as operator lines. */
  var e0 = stream(); e0.command(1, { action: 'trip_turbine' }, false, {}); e0.command(2, { action: 'reset_rps' }, false, {});
  ck('a manual turbine trip and an RPS reset are operator tier-1 events (the full-height line)',
    e0.events.length === 2 && e0.events.every(function (x) { return x.tier === 1 && x.actor === 'operator'; }), JSON.stringify(e0.events.map(function (x) { return x.tier; })));

  var e = stream(), i;
  for (i = 0; i < 10; i++) e.command(20 + i * 0.5, { action: 'rod_nudge', group_id: 'control_rods', steps: -1 }, false, { wall: 1000 + i * 500 });
  ck('ten rod taps are one mark, with the steps', e.actions().length === 1 && texts(e) === 'Control rods INSERT, 10 steps', texts(e));
  ck('...running from the first tap to the last', e.actions()[0].t === 20 && e.actions()[0].t2 === 24.5);
  ck('...while the event record keeps all ten', e.count() === 10);
  e.command(25, { action: 'rod_nudge', group_id: 'control_rods', steps: 1 }, false, { wall: 6000 });
  ck('...and the other direction is its own mark', e.actions().length === 2 && /WITHDRAW, 1 step$/.test(texts(e)), texts(e));

  e = stream();
  for (i = 0; i < 5; i++) e.command(i * 60, { action: 'rod_nudge', group_id: 'control_rods', steps: 1 }, false, { wall: 1000 + i * 1000 });
  ck('taps a second apart at 60x (a plant-minute each) are still one mark', e.actions().length === 1, texts(e));
  e.command(900, { action: 'rod_nudge', group_id: 'control_rods', steps: 1 }, false, { wall: 60000 });
  ck('...a tap much later is another', e.actions().length === 2);

  e = stream();
  e.command(10, { action: 'rod_start', group_id: 'control_rods', direction: 1 }, false, { wall: 0, rodPos: 500 });
  ck('a button still held says the direction and no count', texts(e) === 'Control rods WITHDRAW', texts(e));
  e.command(16, { action: 'rod_stop', group_id: 'control_rods' }, false, { wall: 6000, rodPos: 512 });
  ck('a held rod button is one mark from press to release, with the travel',
    e.actions().length === 1 && e.actions()[0].t2 === 16 && texts(e) === 'Control rods WITHDRAW, 12 steps', texts(e));
  e.rewind(12);
  ck('a rewind into the hold keeps the mark and drops what it no longer knows', texts(e) === 'Control rods WITHDRAW' && e.actions()[0].t2 === 10, texts(e));
  e.rewind(5);
  ck('a rewind past it drops the mark', e.actions().length === 0);

  e = stream();
  e.command(1, { action: 'set_charging_pump', running: true }, false, { wall: 0 });
  e.command(1, { action: 'set_cvcs_auto', active: true }, false, { wall: 1 });
  ck('a press that sends two commands is one mark', texts(e) === 'Charging AUTO', texts(e));
  e.command(30, { action: 'set_load_target', mwe: 90 }, false, { wall: 50000 });
  e.command(32, { action: 'set_load_target', mwe: 85 }, false, { wall: 52000 });
  e.command(60, { action: 'set_rcp', running: false }, false, { wall: 80000 });
  e.command(61, { action: 'set_rcp', running: true }, false, { wall: 81000 });
  ck('a number dialled is one mark at its last value; OFF then ON is two', texts(e) === 'Charging AUTO | Load 85 MW | Coolant pump OFF | Coolant pump ON', texts(e));

  e = stream();
  e.command(0, { action: 'set_rcp', running: false }, false, { wall: 0 });
  e.command(0, { action: 'set_rcp', running: true }, false, { wall: 900 });
  ck('OFF then ON while paused are both there', texts(e) === 'Coolant pump OFF | Coolant pump ON', texts(e));

  e = stream();
  e.command(10, { action: 'rod_start', group_id: 'control_rods', direction: -1 }, false, { wall: 0, rodPos: 605 });
  e.push(11, 'scram', 1, 'SCRAM', 'plant', null);
  e.command(12, { action: 'rod_stop', group_id: 'control_rods' }, false, { wall: 2000, rodPos: 0 });
  ck('a hold a trip falls inside quotes no steps', texts(e) === 'Control rods INSERT', texts(e));
  e = stream();
  e.command(10, { action: 'rod_start', group_id: 'control_rods', direction: -1 }, false, { wall: 0, rodPos: 605 });
  e.command(12, { action: 'rod_stop', group_id: 'control_rods' }, false, { wall: 2000, rodPos: null });   // released by the trip, before the stream has seen it
  ck('...nor one the trip itself let go', texts(e) === 'Control rods INSERT', texts(e));

  var tb = /var BLOCKABLE_TRIPS = \[[\s\S]*?\n  \];/.exec(wiring)[0], rows = [], rm, re = /id: '(\w+)', label: '([^']+)'/g;
  while ((rm = re.exec(tb))) rows.push(rm);
  var wrong = rows.filter(function (r) {
    return RD.Events.ACTS.set_trip_block({ trip_id: r[1], blocked: true })[1] !== r[2] + ' BLOCK' ||
           RD.Events.ACTS.set_trip_block({ trip_id: r[1], blocked: false })[1] !== r[2] + ' RELEASE';
  });
  ck('a trip block is named as its TRIP BLOCKS row names it', rows.length === 5 && !wrong.length, rows.length + ' rows; ' + wrong.map(function (r) { return r[2]; }).join(','));

  /* THE CHECKPOINT A HAND SCRAM LAYS shares its sim time with the SCRAM and with anything set
   * just before it. Driven on the real service: one is undone by going back to it, one is not. */
  var svc = new RD.SimulationService({ seed: 4660 });
  svc.selectPlant('pwr2', 'hot_full_power');
  svc.running = true; svc.attentionStops = false;
  for (i = 0; i < 40; i++) svc.tick();
  e = stream();
  function give(c, wall) { svc.handleCommand(c); e.command(svc.simTime, c, false, { wall: wall, seq: svc.cpSeq || 0 }); }
  function back() { svc.handleCommand({ action: 'rewind', steps: 1, exact: true }); var cp = svc.checkpoints[svc.checkpoints.length - 1]; e.rewind(cp.metadata.sim_time, cp.cp_seq); return cp; }
  give({ action: 'set_load_target', mwe: 95 }, 0);
  var tS = svc.simTime;
  give({ action: 'scram' }, 100);
  svc.tick();
  var cp = back();
  ck('the SCRAM\'s own checkpoint is at the SCRAM\'s instant', cp.metadata.sim_time === tS, cp.metadata.sim_time + ' / ' + tS);
  ck('...and going back to it undoes the SCRAM and keeps what was set just before', texts(e) === 'Load 95 MW' && e.all().length === 1, texts(e));
  svc.running = true;
  for (i = 0; i < 20; i++) svc.tick();
  give({ action: 'set_load_target', mwe: 80 }, 2000);
  ck('...and nothing given after joins a mark from before', e.actions().length === 2 && e.actions()[0].t2 === tS, texts(e));
  give({ action: 'scram' }, 3000);
  back();
  give({ action: 'scram' }, 4000);
  ck('...and a second SCRAM is one, at its own time', e.actions().filter(function (m) { return m.control === 'SCRAM' && m.t === m.t2; }).length === 1, texts(e));

  e = stream();
  ['set_speed', 'play', 'acknowledge_all_alarms', 'rewind', 'start_checklist', 'inject_failure', 'instructor_continue', 'begin_start_script'].forEach(function (a) { e.command(5, { action: a }, false); });
  e.push(6, 'porv_open', 2, null, 'plant', null);
  ck('the clock, alarms, walkthrough buttons, injected failures and the plant\'s own events are not marks', e.actions().length === 0, texts(e));
  e.command(7, { action: 'set_rcp', running: true }, true);
  ck('a refused command is not a mark', e.actions().length === 0);
  e.command(8, { action: 'scram' }, false);
  e.reset(0, 'pwr');
  ck('a reset clears them', e.actions().length === 0);
  // HR1 / #918: the mark may only say what was commanded.
  ck('no mark reads plant state', !/true_state|instruments/.test(Object.keys(RD.Events.ACTS).map(function (k) { return String(RD.Events.ACTS[k]); }).join('')));
}());
(function () {
  // THE WALKTHROUGH'S OWN COMMANDS reach the service without passing cmd(), the only caller.
  var app = fs.readFileSync(path.join(ROOT, 'ui/app.js'), 'utf8');
  ck('app.js reports commands to the stream from one place, cmd()', (app.match(/RD\.Events\.command\(/g) || []).length === 1);
  // The boron target as the fine sampler sees it and as the snapshot carries it must agree,
  // or the plotted step lands twice.
  var svc = new RD.SimulationService({ seed: 4660 });
  svc.selectPlant('pwr2', 'hot_full_power');
  svc.running = true; svc.attentionStops = false; svc.timeAcceleration = 10;
  svc.handleCommand({ action: 'set_auto_channel', channel_id: 'boron_conc', engaged: true });
  svc.handleCommand({ action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 777 });
  var seen = [];
  svc.setFineSampler(function (ins, truth, ctl, sps) { seen.push(sps && sps.boron_conc); return { v: [0], tv: [0] }; });
  var snap = svc.tick();
  var ch = snap.automation.channels.filter(function (c) { return c.id === 'boron_conc'; })[0];
  ck('the fine sampler is handed the boron target the snapshot carries', seen.length > 0 && seen.every(function (v) { return v === 777; }) && ch.setpoint === 777,
    seen.length + ' samples, snapshot ' + (ch && ch.setpoint));
}());

// ================================================ TR-10: the ribbon follows the lamp (#918)
head('TR-10 the ribbon tells what the PORV lamp tells, a stuck-open disc included');
(function () {
  /* HR1: the lamp is the commanded-position indication, so with `stuck_porv_open` latched a
   * CLOSE command puts the lamp to CLOSED while the disc stays open. The ribbon, one panel
   * away and always on, must record "PORV shut" at that moment, or it gives away what the
   * lamp withholds (#918, audit #840 F3: no mark from 5.8 s to 13.6 s). Injected at 1 s, BEFORE
   * the open at 2 s (the latch arms on the open, #670); close at 6 s. */
  function porvRun(stuck) {
    var cmds = [{ at: 2, body: { action: 'open_porv_manual' } }, { at: 6, body: { action: 'close_porv' } }];
    if (stuck) cmds.unshift({ at: 1, body: { action: 'inject_failure', failure_id: 'stuck_porv_open' } });
    return run({ forSec: 14, cmds: cmds });
  }
  [false, true].forEach(function (stuck) {
    var r = porvRun(stuck), tag = stuck ? 'stuck-open: ' : 'healthy: ';
    var op = ofType(r.ev, 'porv_open'), sh = ofType(r.ev, 'porv_shut');
    var lamp = r.snap.instruments.porv_indicator, disc = r.snap.true_state.porv_open;
    ck(tag + 'one "PORV open" mark, after the open command at 2 s', op.length === 1 && op[0].t >= 2 && op[0].t < 3,
      op.map(function (e) { return e.t.toFixed(1); }).join(',') || 'none');
    ck(tag + 'one "PORV shut" mark, when the lamp goes CLOSED after the close at 6 s',
      sh.length === 1 && sh[0].t >= 6 && sh[0].t < 7 && lamp === 'closed',
      (sh.map(function (e) { return e.t.toFixed(1); }).join(',') || 'none') + ', lamp ' + lamp);
    ck(tag + 'the disc is ' + (stuck ? 'still OPEN (the lie the lamp tells)' : 'shut'), disc === stuck,
      'true_state.porv_open=' + disc);
  });
}());

// ============================================================ TR-8: the ring is bounded
head('TR-8  the ring is bounded');
(function () {
  var ev = RD.Events.create(); ev.reset(0, 'pwr');
  for (var i = 0; i < RD.Events.MAX_EVENTS + 500; i++) ev.push(i, 'test', 3, null, 'plant', null);
  ck('the ring stops at MAX_EVENTS', ev.count() === RD.Events.MAX_EVENTS, ev.count() + '');
  ck('…dropping the OLDEST, not the newest', ev.all()[ev.count() - 1].t === RD.Events.MAX_EVENTS + 499);
}());

console.log('\n' + BOLD + '──────────────────────────────────────────' + RST);
console.log(BOLD + (nFail ? RED : GREEN) + nPass + ' checks passed / ' + nFail + ' failed' + RST + '\n');
process.exit(nFail ? 1 : 0);
