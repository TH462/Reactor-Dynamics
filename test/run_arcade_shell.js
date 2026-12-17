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
 *   cross-plant       ← schema_any        (the arcade shell takes any save schema; reddens the refusal check)
 *   no boron          ← kernel_swallow    (the layer's set_auto_setpoint path answers null for the
 *                                          unknown channel, as before P4)
 *   RPS latch+reset ×2 ← no_rps_status    (the shell stops publishing the rps_scrammed status instrument)
 *   TRY AGAIN         ← retry_unarmed     (the boot point is not armed for pwr_arcade, as before P4)
 *   flag ×2           ← flag_public       (the pwr_arcade flag's stage set to 'public')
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
  var sync = NS.ArcadeEngine.prototype._sync, sel = RD.SimulationService.prototype.selectPlant;
  try {
    if (inj === 'unregistered') NS.ArcadeEngine = undefined;
    else if (inj === 'kernel_swallow') RD.ControlLayer.prototype.handleCommand = function (c) {
      if (c && c.action === 'set_auto_setpoint') return this.setAutoSetpoint(c.channel_id, c.value, c.engage === true);
      return kern.call(this, c);
    };
    else if (inj === 'no_rps_status') NS.ArcadeEngine.prototype._sync = function () { sync.call(this); delete this.instruments.reading.rps_scrammed; };
    else if (inj === 'flag_public') RD.FLAG_REGISTRY.pwr_arcade.stage = 'public';
    else if (inj === 'retry_unarmed') RD.SimulationService.prototype.selectPlant = function () { var r = sel.apply(this, arguments); this._retryBootPending = false; return r; };
    else if (inj) NS.SHELL_INJECT = inj;
    return fn();
  } finally {
    NS.ArcadeEngine = Ctor; RD.ControlLayer.prototype.handleCommand = kern; RD.FLAG_REGISTRY.pwr_arcade.stage = reg;
    NS.ArcadeEngine.prototype._sync = sync; NS.SHELL_INJECT = null; RD.SimulationService.prototype.selectPlant = sel;
  }
}
function svc(seed) { var s = new RD.SimulationService({ seed: seed || 42 }); var r = s.selectPlant('pwr_arcade', 'hot_full_power', null); return { s: s, r: r }; }
function plant(snap) { return JSON.stringify([snap.true_state, snap.instruments, snap.control_state, snap.rps_state]); }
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
  { name: 'cross-plant', inj: 'schema_any', run: function () {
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
    var rr = v.s.handleCommand({ action: 'reset_rps' }); v.s.advanceCycles(2);
    var cleared = v.s.engine.getTrueState().scrammed === false && v.s.layer.rps.scrammed === false;
    return [['a manual trip latches the layer RPS and stays latched 5 s on (the scrammed status instrument)', latched, 'rps latched ' + latched + ' at 5 s'],
            ['RESET through the service clears the engine trip and the latch', cleared, 'engine scrammed ' + v.s.engine.getTrueState().scrammed + ', reply ' + JSON.stringify(rr).slice(0, 60)]];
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
