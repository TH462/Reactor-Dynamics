/* pwr_arcade_shell.js — ArcadeEngine: the shell-facing class for the Simplified PWR "arcade" plant
 * (Blueprint/pwr_arcade_engine_spec.md, phase P4). Service plant_id 'pwr_arcade'.
 *
 * THE SURFACE the M5 service and the M4 control layer call (the pwr2_shell.js inventory):
 *   step(dt) · getTrueState() · getInstruments() · instruments.reading · getControlState() ·
 *   getProtectionConfig() · getActiveFailures() · applyCommand(cmd) · reset(cmd) ·
 *   saveState()/loadState()   [schema pwr_arcade-1.0]
 *
 * TRUE STATE is the engine's published state without `inst`; the instrument readings (`inst`,
 * lagged and biased, Hard Rule 1) are getInstruments(). Commands reach the engine only through
 * applyCommand, which the control layer calls (Hard Rule 5: service → layer → engine).
 *
 * PROTECTION CONFIG is EMPTY on purpose: the arcade plant has no automatic trip (spec §2; the
 * engine's would_trip LISTS what would trip, it never acts), and no alarms or automation channels
 * yet — the board (the Fable build) decides what it shows. A manual scram still latches the
 * layer's rps exactly as on every plant.
 *
 * SAVE: schema 'pwr_arcade-1.0'. The engine's whole state is `st` plus the instrument biases
 * (pwr_arcade_engine.js saveRaw). loadState REFUSES any other schema out loud — a PWR2 save
 * ('pwr2-1.0') is a different plant and never loads into this one; the service's construct-then-
 * install restore (#554) keeps the running plant when this throws.
 *
 * Loaded as a plain script after pwr_arcade_config.js and pwr_arcade_engine.js.
 */
(function (root) {
  'use strict';
  var RD = root.RD = root.RD || {};
  var NS = RD.pwr_arcade;
  if (!NS || !NS.createEngine) throw new Error('pwr_arcade_shell: load pwr_arcade_config.js and pwr_arcade_engine.js first');

  var SCHEMA = 'pwr_arcade-1.0';
  var ICS = ['hot_full_power'];          /* the arcade plant has one start: full power (spec §2) */
  var EMPTY_CONFIG = { trips: [], alarms: [], channels: [], actuations: [], interlocks: [], runbacks: [], esf_systems: [] };

  function ArcadeEngine(opts) {
    opts = opts || {};
    var ic = opts.initial_state || 'hot_full_power';
    if (ICS.indexOf(ic) < 0) throw new Error('pwr_arcade: initial_state "' + ic + '" does not exist — only ' + ICS.join(', '));
    this.plant_id = 'pwr_arcade';
    this.initial_state = ic;
    /* injections for test/run_arcade_shell.js: opts.inject, or NS.SHELL_INJECT for a plant the SERVICE builds
     * (it passes no inject option). Shell-level: cmd_dropped, save_drops_gauge, schema_any; anything else
     * reaches createEngine. */
    this._inject = opts.inject || NS.SHELL_INJECT || null;
    this.E = NS.createEngine(this._inject ? { inject: this._inject } : undefined);
    this.instruments = { reading: {} };
    this._ts = {};
    this._sync();
  }

  ArcadeEngine.prototype._sync = function () {
    var p = this.E.state, ts = {}, k;
    for (k in p) if (k !== 'inst') ts[k] = p[k];
    this._ts = ts;
    var r = {}, g = p.inst || {};
    for (k in g) r[k] = g[k];
    r.rps_scrammed = p.scrammed === true;   /* the STATUS instrument the layer mirrors into its rps latch (control_kernel) */
    boardReadings(p, r);
    this.instruments.reading = r;
  };

  /* THE BOARD'S OTHER READINGS (arcade board build, 2026-12-17). The arcade board reads ONLY snap.instruments
   * (Hard Rule 1), so every value it shows that the engine's lagged instrument layer does not carry is published
   * here, named as the indication a real board would have. These are UNLAGGED: position, breaker and flow
   * indications, the generator meter, the trip-demand annunciator (would_trip is evaluated on the lagged gauges,
   * pwr_arcade_engine.js evalTrips) and two COMPUTED displays no plant has a meter for (xenon effect, reactivity
   * balance; the board labels them computed). The subcooling margin is the subcooling monitor's own sum: Tsat of
   * the PRESSURE GAUGE minus the HOT-LEG GAUGE, both lagged instruments. */
  function boardReadings(p, r) {
    var W = NS.water;
    r.mwe_output = p.mwe; r.steam_flow_pct = p.steam_flow_pct; r.feed_flow_pct = p.feed_flow_pct;
    r.dump_pct = p.dump_pct; r.governor_pct = p.governor_pct; r.rcp_running = p.rcp_running === true;
    r.relief_open = p.porv_open === true || p.pzr_safety_open === true;
    r.heater_kw = p.pzr_heater_kw; r.spray_valve_pct = p.spray_pct;
    r.rod_steps = p.rod_steps; r.boron_ppm = p.boron_ppm;
    r.core_heat_pct = p.core_heat_pct;                 /* the calorimetric: core heat, not fission power */
    r.would_trip = p.would_trip; r.core_state = p.core_state; r.pzr_solid = p.pzr_solid === true;
    r.xenon_pct_eq = p.xenon_pct_eq; r.xenon_effect = p.xenon_effect; r.reactivity_terms_pcm = p.reactivity_terms_pcm;
    var g = r.pressure_mpa, th = r.thot_c;
    r.subcool_margin_c = (typeof g === 'number' && g > 0.1 && typeof th === 'number' && W && W.tsatPri) ? W.tsatPri(g, th) - th : null;
  }

  ArcadeEngine.prototype.step = function (dt) { this.E.step(dt); this._sync(); };
  ArcadeEngine.prototype.getTrueState = function () { return this._ts; };
  ArcadeEngine.prototype.getInstruments = function () { return this.instruments.reading; };
  ArcadeEngine.prototype.getProtectionConfig = function () { return EMPTY_CONFIG; };
  ArcadeEngine.prototype.getActiveFailures = function () { return []; };
  ArcadeEngine.prototype.getControlState = function () {
    var s = this.E._st, C = NS.CONFIG;
    return {
      rod_groups: [
        { id: 'control', function: 'control', position_steps: s.zc, target_steps: s.zc_tgt, max_steps: C.rod_max_steps },
        { id: 'shutdown', function: 'shutdown', position_steps: s.zs, target_steps: s.zs_tgt, max_steps: C.rod_max_steps }
      ],
      load_target_mwe: s.load, feed_auto: s.feed_auto, feed_pct: s.feed_pct,
      heater_auto: s.heater_auto, heater_pct: s.heater_pct, spray_auto: s.spray_auto, spray_pct: s.spray_pct,
      rcp_running: s.rcp, scrammed: s.scram
    };
  };
  function inj(self, name) { var i = self._inject; return !!i && (i === name || (Array.isArray(i) && i.indexOf(name) >= 0)); }
  ArcadeEngine.prototype.applyCommand = function (cmd) {
    var r = inj(this, 'cmd_dropped') ? { ok: true } : (this.E.command(cmd) || { ok: false });
    this._sync();
    return r.ok ? { ok: true, action: cmd && cmd.action } :
      { type: 'error', code: 'COMMAND_REFUSED', message: r.reason || 'refused', received: cmd && cmd.action };
  };
  ArcadeEngine.prototype.reset = function (cmd) {
    var ic = (cmd && cmd.initial_state) || this.initial_state;
    if (ICS.indexOf(ic) < 0) throw new Error('pwr_arcade: initial_state "' + ic + '" does not exist — only ' + ICS.join(', '));
    this.initial_state = ic;
    this.E = NS.createEngine(this._inject ? { inject: this._inject } : undefined);
    this._sync();
  };
  ArcadeEngine.prototype.saveState = function () {
    var raw = this.E.saveRaw();
    if (inj(this, 'save_drops_gauge')) delete raw.st.gauge;
    return { schema: SCHEMA, plant_id: 'pwr_arcade', initial_state: this.initial_state, raw: raw };
  };
  ArcadeEngine.prototype.loadState = function (saved) {
    if (!inj(this, 'schema_any') && (!saved || saved.schema !== SCHEMA || !saved.raw || !saved.raw.st)) {
      throw new Error('pwr_arcade_shell: schema "' + (saved && saved.schema) + '" REFUSED — ' + SCHEMA +
        ' only. A save from another plant never loads into the arcade plant.');
    }
    this.E.loadRaw(saved.raw && saved.raw.st ? saved.raw : { st: (saved && saved.state) || {} });   /* the second form only under schema_any */
    this._sync();
  };

  NS.ArcadeEngine = ArcadeEngine;
  /* the service builds the arcade plant only while its flag is on (critic P4 on P4): dark on the public channel
   * even through a hand-typed plant id or a save file */
  NS.available = function () { return !!(RD.Flags && RD.Flags.on && RD.Flags.on('pwr_arcade')); };
  NS.SAVE_SCHEMA = SCHEMA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
