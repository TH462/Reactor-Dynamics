/* run_arcade_shell.js — P4 of Blueprint/pwr_arcade_engine_spec.md: the arcade plant through the REAL stack
 * (M5 SimulationService → M4 control layer → engines/pwr_arcade/pwr_arcade_shell.js), service plant_id
 * 'pwr_arcade'. Full stack in Node, no browser: test_pwr_arcade.html is NOT driven here.
 *
 * CHECKS — load, step and command routing (Hard Rule 5), save/load bit-exact, rewind determinism, a
 * refused cross-plant load, the no-boron refusal reaching the player through the layer, the RPS latch
 * and reset, and the flag dark on the public channel.
 *
 * INJECTION RECORD — each probe runs again with ONE mechanism broken and must go red (asserted here):
 *   load              ← unregistered      (RD.pwr_arcade.ArcadeEngine removed: the service cannot build it)
 *   step + HR5        ← cmd_dropped       (the shell acknowledges a command and never passes it on)
 *   save/load         ← save_drops_gauge  (the save omits the instrument lag state; reddens the bit-exact check)
 *   rewind            ← no_republish      (a command's demand is not published until the next step, so the
 *                                          checkpoint differs from the plant rebuilt from it)
 *   cross-plant       ← schema_any + loadraw_unchecked (the shell takes any schema AND the engine copies any
 *                                          state in; schema_any alone stays green since the typed load refuses
 *                                          a PWR2 state too — defence in depth, MEASURED)
 *   malformed 9 of 10 ← no_cmd_validation (the old unary-plus reads: 'abc' accepted, plant NaN; the PWR2-forms
 *                                          row holds under it, as it should)
 *   selector ×3       ← old_selector      (the pre-P5 rule: only auto:true selects AUTO; a percent with it is ignored)
 *   TRY AGAIN melt    ← melt_sticky       (the melt latch kept outside the saved state survives TRY AGAIN)
 *   P4 save migrates  ← no_migration      (a save without the P5 fields is refused as incomplete)
 *   flag gate ×2      ← flag_ignored      (RD.pwr_arcade.available always true)
 *   typed load ×2     ← loadraw_unchecked (the old copy-everything load)
 *   no boron          ← kernel_swallow    (the layer's set_auto_setpoint path answers null for the
 *                                          unknown channel, as before P4)
 *   RPS latch+reset ×2 ← no_rps_status    (the shell stops publishing the rps_scrammed status instrument)
 *   TRY AGAIN         ← retry_unarmed     (the boot point is not armed for pwr_arcade, as before P4)
 *   flag ×2           ← flag_public       (the pwr_arcade flag's stage set to 'public'). The page check is STATIC
 *                                          (source order + NOT_PUBLISHED); the browser view was driven by the
 *                                          critic's Playwright smoke, not here
 *
 * Run: node test/run_arcade_shell.js
 */
'use strict';
var path = require('path'), fs = require('fs');
var ROOT = path.join(__dirname, '..');
require(path.join(ROOT, 'site', 'flags.js'));
require('./load_pwr2.js');
require(path.join(ROOT, 'layers', 'simulation_service.js'));
['pwr_arcade_config.js', 'pwr_arcade_engine.js', 'pwr_arcade_shell.js'].forEach(function (f) { require(path.join(ROOT, 'engines', 'pwr_arcade', f)); });
var RD = globalThis.RD, NS = RD.pwr_arcade;

var pass = 0, fail = 0, n = 0;
function check(name, ok, got) { n++; if (ok) pass++; else fail++; console.log('  ' + (ok ? 'PASS' : 'FAIL') + '  ' + name + (got !== undefined ? '  [' + got + ']' : '')); }

/* run `fn` with an injection in force; every injection is undone afterwards */
function withInject(inj, fn) {
  var Ctor = NS.ArcadeEngine, kern = RD.ControlLayer.prototype.handleCommand, reg = RD.FLAG_REGISTRY.pwr_arcade.stage;
  var rwd = RD.SimulationService.prototype._rewind, lsv = NS.ArcadeEngine.prototype.loadState, avail = NS.available, sync = NS.ArcadeEngine.prototype._sync, sel = RD.SimulationService.prototype.selectPlant;
  try {
    if (inj === 'unregistered') NS.ArcadeEngine = undefined;
    else if (inj === 'kernel_swallow') RD.ControlLayer.prototype.handleCommand = function (c) {
      if (c && c.action === 'set_auto_setpoint') return this.setAutoSetpoint(c.channel_id, c.value, c.engage === true);
      return kern.call(this, c);
    };
    else if (inj === 'no_rps_status') NS.ArcadeEngine.prototype._sync = function () { sync.call(this); delete this.instruments.reading.rps_scrammed; };
    else if (inj === 'flag_public') RD.FLAG_REGISTRY.pwr_arcade.stage = 'public';
    else if (inj === 'melt_sticky') {   /* a latch kept OUTSIDE the saved state survives the restore */
      var seen = false;
      NS.ArcadeEngine.prototype._sync = function () { sync.call(this); if (this.E.state.core_melt) seen = true; };
      NS.ArcadeEngine.prototype.loadState = function (sv) { lsv.call(this, sv); if (seen) { this.E._st.melt = true; this.E._st.damage = true; this.E.step(1e-9); this._sync(); } };
    }
    else if (inj === 'old_selector') NS.SHELL_INJECT = 'old_selector';
    else if (inj === 'flag_ignored') NS.available = function () { return true; };
    else if (inj === 'retry_unarmed') RD.SimulationService.prototype.selectPlant = function () { var r = sel.apply(this, arguments); this._retryBootPending = false; return r; };
    else if (inj === 'stale_mark') RD.SimulationService.prototype._rewind = function () { var m = this._retryMark, r = rwd.apply(this, arguments); this._retryMark = m; return r; };
    else if (inj) NS.SHELL_INJECT = inj;
    return fn();
  } finally {
    NS.ArcadeEngine = Ctor; RD.ControlLayer.prototype.handleCommand = kern; RD.FLAG_REGISTRY.pwr_arcade.stage = reg;
    NS.ArcadeEngine.prototype._sync = sync; NS.SHELL_INJECT = null; RD.SimulationService.prototype.selectPlant = sel; RD.SimulationService.prototype._rewind = rwd; NS.available = avail; NS.ArcadeEngine.prototype.loadState = lsv;
  }
}
function svc(seed) { var s = new RD.SimulationService({ seed: seed || 42 }); var r = s.selectPlant('pwr_arcade', 'hot_full_power', null); return { s: s, r: r }; }
function plant(snap) { return JSON.stringify([snap.true_state, snap.instruments, snap.control_state, snap.rps_state]); }
function sweep(o, pre, bad) {
  pre = pre || ''; bad = bad || [];
  for (var k in o) { var v = o[k]; if (typeof v === 'number') { if (!isFinite(v)) bad.push(pre + k); } else if (v && typeof v === 'object') sweep(v, pre + k + '.', bad); }
  return bad;
}
function asChannel(ch, fn) { var p = globalThis.RD_CHANNEL; globalThis.RD_CHANNEL = ch; try { return fn(); } finally { globalThis.RD_CHANNEL = p; } }

var PROBES = [
  { name: 'load', inj: 'unregistered', run: function () {
    var v = svc(), r = v.r;
    var ok = r && r.type === 'state' && r.metadata.plant_id === 'pwr_arcade' && Math.abs(r.true_state.power_pct - 100) < 1e-6 &&
      typeof r.instruments.power_pct === 'number' && v.s.engine instanceof (NS.ArcadeEngine || Object);
    return [['the service builds plant_id pwr_arcade at full power, truth and instruments in the snapshot', !!ok,
      r && r.type === 'state' ? r.metadata.plant_id + ', ' + r.true_state.power_pct.toFixed(3) + ' %, ' + Object.keys(r.instruments).length + ' instruments' : (r && r.message)]];
  } },
  { name: 'step + HR5', inj: 'cmd_dropped', run: function () {
    var v = svc(); if (v.r.type !== 'state') return [['built', false, v.r.message]];
    var t0 = v.s.simTime, c = v.s.handleCommand({ action: 'set_load_target', mwe: 80 }); v.s.advanceCycles(600);
    var ts = v.s.engine.getTrueState();
    return [['a load cut sent to the SERVICE reaches the engine: 100 → 80 MWe target, generator under 90 MWe after 60 s of stepping',
      ts.load_target_mwe === 80 && ts.mwe < 90 && v.s.simTime - t0 > 59, 'target ' + ts.load_target_mwe + ' MWe, generator ' + ts.mwe.toFixed(1) + ' MWe at ' + (v.s.simTime - t0).toFixed(1) + ' s']];
  } },
  { name: 'save/load', inj: 'save_drops_gauge', run: function () {
    var v = svc(); v.s.handleCommand({ action: 'set_load_target', mwe: 50 }); v.s.advanceCycles(100);
    var save = JSON.parse(JSON.stringify(v.s.saveState()));
    var after = plant(v.s.advanceCycles(200));
    var w = svc(7); var r = w.s.loadState(save);
    var same0 = r && r.type === 'state' && r.metadata.plant_id === 'pwr_arcade';
    var after2 = plant(w.s.advanceCycles(200));
    return [['a save loads into a fresh service as pwr_arcade (schema ' + save.engine.schema + ')', same0 && save.engine.schema === 'pwr_arcade-1.0', r && r.type],
            ['200 cycles after the load equal 200 cycles after the save, bit for bit (truth, instruments, controls, RPS)', after2 === after, after2 === after ? 'identical' : 'differs']];
  } },
  { name: 'rewind', inj: 'no_republish', run: function () {
    var v = svc(7); v.s.advanceCycles(5); v.s.handleCommand({ action: 'set_load_target', mwe: 60 });
    v.s._pushCheckpoint();
    var mark = plant(v.s.assembleSnapshot()), next = plant(v.s.advanceCycles(30)); v.s.advanceCycles(40);
    var back = v.s.handleCommand({ action: 'rewind', steps: 1 });
    return [['rewind restores the checkpoint bit for bit', plant(back) === mark, plant(back) === mark ? 'identical' : 'differs'],
            ['…and the next 30 cycles replay identically', plant(v.s.advanceCycles(30)) === next, 'replayed']];
  } },
  { name: 'cross-plant', inj: ['schema_any', 'loadraw_unchecked'], run: function () {
    var v = svc(); v.s.advanceCycles(10); var before = plant(v.s.assembleSnapshot());
    var p2 = new RD.SimulationService({ seed: 42 }); p2.selectPlant('pwr2', 'hot_full_power', null);
    var bad = JSON.parse(JSON.stringify(p2.saveState())); bad.metadata.plant_id = 'pwr_arcade';    /* a PWR2 plant labelled arcade */
    var err = null; try { v.s.loadState(bad); } catch (e) { err = e; }
    var kept = v.s.activePlantId === 'pwr_arcade' && plant(v.s.assembleSnapshot()) === before;
    var arc = JSON.parse(JSON.stringify(v.s.saveState())); arc.metadata.plant_id = 'pwr2';         /* an arcade plant labelled PWR2 */
    var err2 = null; try { p2.loadState(arc); } catch (e) { err2 = e; }
    return [['a PWR2 save labelled pwr_arcade is REFUSED out loud', !!err && /REFUSED/.test(err.message), err ? err.message.slice(0, 70) : 'loaded silently'],
            ['…and the running arcade plant is untouched (same plant, same state)', kept, kept ? 'kept' : 'changed'],
            ['an arcade save labelled pwr2 is refused by PWR2 (the other direction; holds under the injection too)', !!err2, err2 ? err2.message.slice(0, 50) : 'loaded']];
  } },
  { name: 'no boron through the stack', inj: 'kernel_swallow', run: function () {
    var v = svc(), r = v.s.handleCommand({ action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 500 });
    return [['a boron setpoint sent to the service comes back refused, naming the ruling', !!r && r.type === 'error' && /no boron/.test(r.message || ''), JSON.stringify(r).slice(0, 90)]];
  } },
  { name: 'RPS latch + reset', inj: 'no_rps_status', run: function () {
    var v = svc(); v.s.handleCommand({ action: 'scram' }); v.s.advanceCycles(50);
    var latched = v.s.layer.rps.scrammed === true;
    /* #568 moved the manual-scram latch into the kernel, so the layer latch alone no longer needs this status
       instrument; what the shell owes is the instrument itself (it is what releases the kernel latch on the
       engine's echo and what the board reads). Re-aimed 2026-12-21 after no_rps_status went blind. */
    var echoed = v.s.layer.lastInstruments && v.s.layer.lastInstruments.rps_scrammed === true;
    var rr = v.s.handleCommand({ action: 'reset_rps' }); v.s.advanceCycles(2);
    var cleared = v.s.engine.getTrueState().scrammed === false && v.s.layer.rps.scrammed === false;
    return [['a manual trip latches the layer RPS and stays latched 5 s on', latched, 'rps latched ' + latched + ' at 5 s'],
            ['the shell publishes the scrammed status instrument 5 s on (what releases the kernel latch, #568)', echoed, 'rps_scrammed ' + echoed],
            ['RESET through the service clears the engine trip and the latch', cleared, 'engine scrammed ' + v.s.engine.getTrueState().scrammed + ', reply ' + JSON.stringify(rr).slice(0, 60)]];
  } },
  { name: 'malformed commands', inj: 'no_cmd_validation', run: function () {
    var BAD = [{ action: 'set_load_target', mwe: 'abc' }, { action: 'set_load_target' }, { action: 'set_load_target', value: NaN },
      { action: 'rod_nudge', group_id: 'control', steps: 'x' }, { action: 'set_rod_target', group_id: 'control', steps: null },
      { action: 'rod_start', group_id: 'control' }, { action: 'set_heater', power_pct: 'q' }, { action: 'set_spray', pct: Infinity },
      { action: 'set_feedwater_flow', pct: '50' }];
    var out = [];
    BAD.forEach(function (c) {
      var v = svc(), r = v.s.handleCommand(c); v.s.advanceCycles(100);
      var bad = sweep(v.s.assembleSnapshot());
      out.push(['refused out loud and the plant stays finite 10 s on: ' + JSON.stringify(c), !!r && r.type === 'error' && bad.length === 0,
        (r && r.type === 'error' ? 'refused (' + String(r.message).slice(0, 60) + ')' : 'accepted') + '; non-finite: ' + (bad.slice(0, 3).join(',') || 'none')]);
    });
    /* the PWR2 forms the board reuses: `value` for load (MWe) and for heater/spray (a fraction) */
    var v = svc(); v.s.handleCommand({ action: 'set_load_target', value: 70 }); v.s.handleCommand({ action: 'set_heater', value: 0.5 });
    v.s.handleCommand({ action: 'set_spray', open: true });
    var cs = v.s.engine.getControlState();
    out.push(['PWR2 forms accepted: load {value: 70}, heater {value: 0.5}, spray {open: true}', cs.load_target_mwe === 70 && cs.heater_pct === 50 && cs.spray_pct === 100,
      cs.load_target_mwe + ' MWe, heater ' + cs.heater_pct + ' %, spray ' + cs.spray_pct + ' %']);
    return out;
  } },
  { name: 'heater/spray selector (PWR2 rule)', inj: 'old_selector', run: function () {
    var v = svc(), out = [];
    v.s.handleCommand({ action: 'set_heater', power_pct: 30 }); v.s.handleCommand({ action: 'set_heater' });
    var cs = v.s.engine.getControlState(); out.push(['a bare set_heater selects AUTO', cs.heater_auto === true, 'auto ' + cs.heater_auto]);
    v.s.handleCommand({ action: 'set_spray', pct: 30 }); v.s.handleCommand({ action: 'set_spray', value: null });
    cs = v.s.engine.getControlState(); out.push(['set_spray {value: null} selects AUTO', cs.spray_auto === true, 'auto ' + cs.spray_auto]);
    v.s.handleCommand({ action: 'set_heater', auto: true, power_pct: 40 });
    cs = v.s.engine.getControlState(); out.push(['{auto: true, power_pct: 40} goes MANUAL at 40 %', cs.heater_auto === false && cs.heater_pct === 40, 'auto ' + cs.heater_auto + ', ' + cs.heater_pct + ' %']);
    return out;
  } },
  { name: 'TRY AGAIN after a melt', inj: 'melt_sticky', run: function () {
    var v = svc(); v.s.advanceCycles(1); v.s.handleCommand({ action: 'set_feedwater_flow', pct: 0 });   /* (b) no longer melts (P5 critic round 2): feed to 0 */
    var t0 = v.s.simTime; while (!v.s.engine.getTrueState().core_melt && v.s.simTime - t0 < 7200) v.s.advanceCycles(100);
    var melted = v.s.engine.getTrueState().core_melt === true, at = v.s.simTime - t0;
    var r = v.s.handleCommand({ action: 'try_again' }), ts = v.s.engine.getTrueState();
    return [['feed to 0 through the service melts the core (no trip) — the end state the board shows', melted, melted ? 'melted at ' + at.toFixed(0) + ' s' : 'no melt in 7200 s'],
            ['TRY AGAIN restores the plant before it: covered, no damage, no melt', !!r && r.type === 'state' && ts.core_state === 'covered' && !ts.core_damage && !ts.core_melt, ts.core_state + ', damage ' + ts.core_damage + ', melt ' + ts.core_melt]];
  } },
  /* arcade critic round 2 (2026-12-17): a REWIND abandons TRY AGAIN's later mark. MEASURED before the fix on all three
   * service plants: mark at 120 s, rewind to 30 s, feed cut, TRY AGAIN jumped FORWARD to 120 s and 80 MWe. */
  { name: 'a rewind drops a later TRY AGAIN mark', inj: 'stale_mark', run: function () {
    var v = svc(), s = v.s; function adv(sec) { var t1 = s.simTime + sec; while (s.simTime < t1 - 1e-9) s.advanceCycles(1); }
    adv(30); s._pushCheckpoint(); adv(30); s.handleCommand({ action: 'set_load_target', mwe: 80 }); adv(60); s.handleCommand({ action: 'set_retry_mark' });
    adv(20); s.handleCommand({ action: 'rewind', steps: 1 }); var tr = s.simTime;
    s.handleCommand({ action: 'set_feedwater_flow', pct: 0 }); adv(60); s._pushCheckpoint(); adv(30);
    var r = s.handleCommand({ action: 'try_again' }), t = s.simTime, load = s.engine.getControlState().load_target_mwe;
    var ring = s.checkpoints.map(function (c) { return c.metadata.sim_time; });
    return [['TRY AGAIN after a rewind past the mark never jumps forward into the abandoned timeline (falls back to the boot point)', !!r && r.type === 'state' && t <= tr + 1e-6 && load === 100,
              'rewound to ' + tr.toFixed(0) + ' s; TRY AGAIN -> ' + t.toFixed(0) + ' s, load ' + load + ' MWe'],
            ['…and the rewind ring holds nothing later than the restored moment', ring.every(function (x) { return x <= t + 1e-6; }), 'ring [' + ring.map(function (x) { return x.toFixed(0); }).join(',') + ']']];
  } },
  { name: 'a P4 save migrates', inj: 'no_migration', run: function () {
    var v = svc(); v.s.advanceCycles(50);
    var old = JSON.parse(JSON.stringify(v.s.saveState()));
    ['uc', 'Tunc', 'damage', 'melt', 'wox'].forEach(function (k) { delete old.engine.raw.st[k]; });   /* the f6db1429 save shape */
    var w = svc(7), err = null, r = null; try { r = w.s.loadState(old); } catch (e) { err = e; }
    var ts = w.s.engine.getTrueState();
    return [['a save without the P5 fields loads as a covered, undamaged core', !err && r && r.type === 'state' && ts.core_state === 'covered' && ts.core_damage === false && isFinite(ts.core_hotspot_c),
      err ? err.message.slice(0, 70) : ts.core_state + ', hot spot ' + (ts.core_hotspot_c * 1.8 + 32).toFixed(1) + ' °F']];
  } },
  { name: 'flag gates the service', inj: 'flag_ignored', run: function () {
    var save = svc().s.saveState();
    return asChannel('public', function () {
      var s = new RD.SimulationService({ seed: 42 }), r = s.selectPlant('pwr_arcade', 'hot_full_power', null);
      var w = new RD.SimulationService({ seed: 42 }); w.selectPlant('pwr2', 'hot_full_power', null);
      var l = w.loadState(JSON.parse(JSON.stringify(save)));
      return [['on the public channel the service refuses to build pwr_arcade', !!r && r.type === 'error', r && (r.message || r.type)],
              ['…and refuses an arcade save file, keeping the running plant', !!l && l.type === 'error' && w.activePlantId === 'pwr2', (l && (l.message || l.type)) + '; plant ' + w.activePlantId]];
    });
  } },
  { name: 'typed load', inj: 'loadraw_unchecked', run: function () {
    var v = svc(); v.s.advanceCycles(10); var before = plant(v.s.assembleSnapshot());
    var bad = JSON.parse(JSON.stringify(v.s.saveState())); bad.engine.raw.st.Ta = 'x';
    var err = null; try { v.s.loadState(bad); } catch (e) { err = e; }
    var kept = plant(v.s.assembleSnapshot()) === before;
    var evil = JSON.parse(JSON.stringify(v.s.saveState()).replace('"st":{', '"st":{"__proto__":{"polluted":1},"constructor":{"x":1},"evil":7,'));
    var e2 = null; try { v.s.loadState(evil); } catch (e) { e2 = e; }
    var st = v.s.engine.E._st, clean = !e2 && !Object.prototype.hasOwnProperty.call(st, 'evil') && !Object.prototype.hasOwnProperty.call(st, 'constructor') &&
      st.polluted === undefined && ({}).polluted === undefined;
    return [['a save with a non-number Tavg is REFUSED and the plant kept', !!err && /REFUSED/.test(err.message) && kept, err ? err.message.slice(0, 70) : 'loaded'],
            ['unknown keys, __proto__ and constructor in a save are ignored', clean, clean ? 'ignored' : (e2 ? e2.message.slice(0, 50) : 'copied in')]];
  } },
  { name: 'TRY AGAIN', inj: 'retry_unarmed', run: function () {
    var v = svc(), boot = plant(v.s.assembleSnapshot()); v.s.advanceCycles(1);   /* the boot point: saved at the START of the first tick, before it steps */
    v.s.handleCommand({ action: 'set_load_target', mwe: 50 }); v.s.advanceCycles(100);
    var r1 = v.s.handleCommand({ action: 'try_again' });
    var bootOk = r1 && r1.type === 'state' && plant(r1) === boot;
    v.s.handleCommand({ action: 'scram' }); v.s.advanceCycles(20); v.s.handleCommand({ action: 'set_retry_mark' }); var mark = plant(v.s.assembleSnapshot());
    v.s.advanceCycles(100); var r2 = v.s.handleCommand({ action: 'try_again' });
    return [['TRY AGAIN with no mark returns to the boot point bit for bit', !!bootOk, r1 && r1.type === 'state' ? (bootOk ? 'identical' : 'differs') : (r1 && r1.message)],
            ['TRY AGAIN after ZERO returns to the mark bit for bit', !!r2 && r2.type === 'state' && plant(r2) === mark, r2 && r2.type]];
  } },
  { name: 'flag', inj: 'flag_public', run: function () {
    var pub = asChannel('public', function () { return RD.Flags.on('pwr_arcade'); });
    var prev = asChannel('preview', function () { return RD.Flags.on('pwr_arcade'); });
    var html = fs.readFileSync(path.join(ROOT, 'test_pwr_arcade.html'), 'utf8'), bs = fs.readFileSync(path.join(ROOT, 'site', 'build_site.js'), 'utf8');
    var gateAt = html.indexOf("if (!RD.Flags.on('pwr_arcade'))"), buildAt = html.indexOf('new RD.SimulationService');
    var np = /const NOT_PUBLISHED = \[[^\]]*'test_pwr_arcade\.html'/.test(bs);
    return [['flag pwr_arcade is OFF on the public channel', pub === false, 'public ' + pub],
            ['…ON on preview (the dev lane can play it)', prev === true, 'preview ' + prev],
            ['the smoke page checks the flag before it builds a plant, and the page is withheld from the public site (NOT_PUBLISHED)',
              gateAt > 0 && buildAt > gateAt && np && RD.FLAG_REGISTRY.pwr_arcade.stage !== 'public', 'gate at ' + gateAt + ', build at ' + buildAt + ', NOT_PUBLISHED ' + np + ', stage ' + RD.FLAG_REGISTRY.pwr_arcade.stage]];
  } }
];

PROBES.forEach(function (p) {
  console.log(p.name);
  p.run().forEach(function (c) { check(c[0], c[1], c[2]); });
  var red = withInject(p.inj, function () { try { return p.run().filter(function (c) { return !c[1]; }); } catch (e) { return [['threw', false, e.message]]; } });
  check('injection ' + p.inj + ' reddens "' + p.name + '"', red.length > 0, red.length + ' red');
});

console.log('  run_arcade_shell: ' + pass + ' passed, ' + fail + ' failed  (' + n + ' checks)');
process.exit(fail ? 1 : 0);
