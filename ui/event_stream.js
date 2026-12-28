/* ui/event_stream.js — RD.Events, the plant's sequence-of-events stream (#437).
 *
 * ONE stream of discrete occurrences — scram, turbine trip, safety injection, mode
 * change, PORV/MSIV position, pump starts and stops, operator commands — with three
 * consumers that would otherwise each grow a private copy:
 *
 *   #442  the chart's SOE ribbon (tier decides how a marker draws)
 *   #443  checklist relevance ordering (recompute on events, not continuously)
 *   #441  mode annotations on the lanes
 *
 * ------------------------------------------------------------------ WHERE EDGES COME FROM
 * At the SERVICE/UI seam, not inside the engines (OWNER SELECTION 2026-08-10, from the
 * options presented: "Events emitted at service/UI layer"). Every field watched below is
 * already a published instrument, so an engine-side emitter would add a second way to say
 * the same thing — and touching the physics files to say it risks the determinism gates for
 * no gain. The rule this keeps: an event fires when the INDICATION the board shows changed
 * (HR1, #918 — the ribbon is always on, so it tells what the lamp tells and no more), on
 * every broadcast rather than when a paint happened to notice, which is why `observe()` is
 * driven from the same synchronous per-broadcast subscriber as the recorder.
 *
 * ------------------------------------------------------------------------------ ACTOR
 * `actor` is not inferred, it is known at the call site: `command()` is the operator
 * acting, `observe()` and `fromRecorder()` are the plant responding. That distinction is
 * the most valuable thing the timeline carries — a student reads their own hand in the
 * record — and inferring it downstream from "did a command land near this event" would
 * be a guess dressed as a fact.
 *
 * ------------------------------------------------------------------------ THE RECORDER
 * The bug-report recorder (ui/diag_recorder.js) already detected alarm and scram edges
 * before this file existed. It still does, and feeds them here through its `onEvent`
 * hook — ONE detector, two consumers. Duplicating that detection here is exactly the
 * failure #432 was: two samplers of the same truth, disagreeing quietly.
 */
(function (G) {
  'use strict';
  var RD = G.RD = G.RD || {};

  var MAX_EVENTS = 4000;      // ~ the recorder's ring; a long session with a busy trip cascade
  var EPS = 1e-9;

  /* TIERS (spec §8):
   *   1  plant-defining — full-height line across every lane
   *   2  component state — a tick in the event ribbon
   *   3  minor — off by default, filterable on
   * Set HERE, at emission, never inferred downstream: a consumer that has to classify is
   * a consumer that will classify differently from the next one. */
  var TIER = { PLANT: 1, COMPONENT: 2, MINOR: 3 };

  /* THE BOARD'S OWN INDICATIONS worth an event, per plant: every row reads `s.instruments`,
   * the same published channel the board's lamp, tile or chart series reads for that
   * component (#918 — routine call under Hard Rule 1 (coordinator, 2026-12-12; the owner
   * was told): the ribbon follows the board, not the plant). A stuck-open PORV commanded shut therefore draws "PORV shut", the lie
   * the lamp tells; the true disc position is the diagnostic overlay's to show, never the
   * always-on ribbon's. Board reader per row (ui/diagram/board/pwr_board_wiring.js unless
   * named; app.js = the chart's stat series, `ins:` side):
   *   turbine_tripped              LATCH/TRIP lamps, IN(s).turbine_tripped
   *   hpi_active                   ECCS card, IN(s).hpi_active
   *   station_blackout             app.js 'sbo' series
   *   accumulators_discharging     accumulator valve/pipe, IN(s).accumulators_discharging
   *   ctmt_h2_burned               app.js 'ctmt_burn' series (a count; nonzero = burned)
   *   porv_indicator === 'open'    PORV status word, IN(s).porv_indicator (commanded position)
   *   msiv_open                    MSIV valve, IN(s).msiv_open
   *   rcp_running                  RCP card RUNNING word, IN(s).rcp_running
   *   afw_pump_running             AUX FEED card RUNNING word, IN(s).afw_pump_running
   *   rhr_active                   app.js 'rhr_on' series
   *   ctmt_spray_active            app.js 'ctmt_spray' series
   *   condenser_cooling_available  steam-dump path, IN(s).condenser_cooling_available
   * No row needs true_state: every component above has a published instrument channel.
   * `is`, where given, is the indication's value that means the rising edge (the PORV lamp
   * publishes a word, not a boolean); otherwise the reading is taken as a boolean.
   *
   * `ref` is a CONTROL_LABEL_MAP label (ui/diagram/board/pwr_board_wiring.js) so the
   * highlight bus (#444) can light the component from a marker with no second mapping
   * table; a label that does not resolve simply fails to highlight, it never throws.
   *
   * `on`/`off` are the event names for the rising and falling edge. A null side means
   * that edge is not an event — an MSIV re-opening after an isolation is not the story,
   * the isolation is. */
  var WATCH = {
    pwr: [
      { f: 'turbine_tripped', tier: TIER.PLANT, ref: 'Turbine Load', on: 'turbine_trip', off: null },
      { f: 'hpi_active', tier: TIER.PLANT, ref: 'HPI', on: 'safety_injection', off: null },
      { f: 'station_blackout', tier: TIER.PLANT, ref: null, on: 'station_blackout', off: 'ac_restored' },
      { f: 'accumulators_discharging', tier: TIER.PLANT, ref: 'Accumulator valve', on: 'accumulator_discharge', off: null },
      { f: 'ctmt_h2_burned', tier: TIER.PLANT, ref: null, on: 'hydrogen_burn', off: null },
      { f: 'porv_indicator', is: 'open', tier: TIER.COMPONENT, ref: 'Relief Valve (PORV)', on: 'porv_open', off: 'porv_shut' },
      // NO `safety_relief_active` row (#918 left it out on purpose, a choice not a rule): the
      // chart's "PZR Safeties Lifting" series (app.js relief_act) does read that boolean, but
      // the board's own safety word (bdSafetyStatus) reads safetyLifting(), a lift COUNT held
      // for a display interval. The two disagree on brief lifts; a row would follow the chart
      // and could tick where the board's word shows nothing. Add it if that is wanted.
      { f: 'msiv_open', tier: TIER.COMPONENT, ref: 'MSIV', on: null, off: 'msiv_shut' },
      { f: 'rcp_running', tier: TIER.COMPONENT, ref: 'Reactor Coolant Pumps (RCP)', on: 'rcp_start', off: 'rcp_stop' },
      { f: 'afw_pump_running', tier: TIER.COMPONENT, ref: 'AFW', on: 'afw_start', off: 'afw_stop' },
      { f: 'rhr_active', tier: TIER.COMPONENT, ref: 'Residual Heat Removal (RHR)', on: 'rhr_in_service', off: 'rhr_secured' },
      { f: 'ctmt_spray_active', tier: TIER.COMPONENT, ref: null, on: 'ctmt_spray_start', off: 'ctmt_spray_stop' },
      { f: 'condenser_cooling_available', tier: TIER.COMPONENT, ref: 'Steam Dump', on: null, off: 'condenser_lost' }
    ]
  };
  // One reading of one row, from the board's channel.
  function reading(ins, w) { var v = ins[w.f]; return w.is != null ? v === w.is : !!v; }
  function watchFor(plant) { return WATCH[plant] || []; }

  /* Commands worth a marker, and at which tier. Anything not named here is still recorded
   * by the bug-report recorder — this table decides only what earns a place on a timeline
   * a human reads. A setpoint nudge is tier 3 for the reason the spec gives: at TMI the
   * PORV cycled repeatedly, and a chart that draws every minor action is a picket fence. */
  /* KEYED ON THE COMMANDS THE BOARD SENDS (#919). The first draft named commands this plant
   * never receives (trip_reactor, set_porv, set_msiv, set_boron...), so MSIV, PORV, block
   * valve and turbine-trip actions fell to tier 3 with no ref; run_events TR-9 now compares
   * both tables with what pwr_board_wiring.js sends. */
  var CMD_TIER = {
    scram: TIER.PLANT, reset_rps: TIER.PLANT, trip_rod_mg: TIER.PLANT, reset_rod_mg: TIER.PLANT, trip_turbine: TIER.PLANT,
    set_rcp: TIER.COMPONENT, open_porv_manual: TIER.COMPONENT, close_porv: TIER.COMPONENT,
    open_msiv: TIER.COMPONENT, close_msiv: TIER.COMPONENT, open_block_valve: TIER.COMPONENT, close_block_valve: TIER.COMPONENT,
    open_accumulator_valve: TIER.COMPONENT, close_accumulator_valve: TIER.COMPONENT,
    set_rhr: TIER.COMPONENT, set_hpi: TIER.COMPONENT, set_afw: TIER.COMPONENT, latch_turbine: TIER.COMPONENT,
    start_scenario: TIER.COMPONENT, start_follow: TIER.COMPONENT, start_checklist: TIER.COMPONENT,
    inject_failure: TIER.COMPONENT, clear_failure: TIER.COMPONENT
  };
  var CMD_REF = {
    scram: 'SCRAM', reset_rps: 'SCRAM', trip_rod_mg: 'ROD MG', reset_rod_mg: 'ROD MG',
    trip_turbine: 'Turbine — Trip', latch_turbine: 'Turbine — Latch', set_load_target: 'Turbine Load', set_load_rate: 'Load Rate',
    set_rcp: 'Reactor Coolant Pumps (RCP)', open_porv_manual: 'Relief Valve (PORV)', close_porv: 'Relief Valve (PORV)',
    open_msiv: 'MSIV', close_msiv: 'MSIV', open_block_valve: 'PORV Block Valve', close_block_valve: 'PORV Block Valve',
    open_accumulator_valve: 'Accumulator valve', close_accumulator_valve: 'Accumulator valve', set_rhr: 'Residual Heat Removal (RHR)', set_hpi: 'HPI', set_afw: 'AFW',
    rod_nudge: 'Control Bank', set_steam_dump_setpoint: 'Steam Dump', set_pressure_setpoint: 'Pressure SP'
  };

  /* Board commands that are tier 3 ON PURPOSE (#919): the other half of the partition run_events
   * TR-9 enforces — every command the board sends is in CMD_TIER or here, with the reason. */
  var REG = 'a regulating or setpoint adjustment: tier 3, or the ribbon becomes a picket fence';
  var MINOR_BY_DESIGN = {
    rod_start: 'rod motion is a control mark, not an event', rod_nudge: 'rod motion is a control mark, not an event',
    rod_speed: 'picks SLOW, MED or FAST for the next press; no rod moves', rod_stop: 'ends the mark rod_start opened', set_trip_block: 'a permissive block, shown on the TRIP BLOCKS card',
    set_charging_pump: REG, set_cvcs_auto: REG, set_charging_flow: REG, set_letdown: REG,
    set_auto_channel: REG, set_auto_setpoint: REG, set_spray: REG, set_heater: REG, set_steam_dump: REG,
    set_steam_dump_setpoint: REG, set_adv: REG, set_adv_setpoint: REG, set_pressure_setpoint: REG, set_load_target: REG, set_load_rate: REG,
    set_feed_coupled: REG, set_feed_pump_speed: REG, isolate_feedwater: REG, set_rhr_hx: REG, set_condenser_cw_temp: REG,
    set_afw_block: REG, disconnect_grid: 'the load coming off shows as the turbine and load channels, not a ribbon event'
  };

  /* THE PLAYER'S CONTROL ACTIONS (#938) — which commands are a control being worked, in the
   * words printed on the board's cards and buttons. The chart marks these and nothing else:
   * the clock, acknowledging an alarm, Rewind, the walkthrough buttons and Inject Failure are
   * the player too, but none of them is a hand on the plant. Reads the COMMAND only, never
   * plant state, so a mark cannot say whether the valve moved (HR1, #918).
   *
   * An entry returns [control, setting, kind]. `kind` 'n' is a number being dialled: presses
   * in a row are one mark carrying the last value. Null is "not a mark".
   * `u` formats numbers the way the board draws them. */
  function onOff(v) { return v ? 'ON' : 'OFF'; }
  function openClose(v) { return v ? 'OPEN' : 'CLOSE'; }
  function rodCard(c) { return c.group_id === 'shutdown_rods' ? 'Shutdown rods' : 'Control rods'; }
  function rodDir(d) { return d === 'out' || d > 0 ? 'WITHDRAW' : 'INSERT'; }
  // The TRIP BLOCKS card's row names (BLOCKABLE_TRIPS in the board wiring; run_events compares them).
  var TRIP_BLOCK = { sr_high: 'SR HIGH FLUX', ir_high: 'IR HIGH FLUX', pr_low_setpoint: 'PR HIGH (LOW SETPT)', lo_press: 'PZR PRESS LO-LO', si_trip: 'SI REACTOR TRIP' };
  var ACTS = {
    scram: function () { return ['SCRAM', '']; },
    reset_rps: function () { return ['SCRAM', 'RESET']; },
    trip_rod_mg: function () { return ['ROD MG', 'TRIP']; },   // #903 (owner 2026-12-14 "2. A"): the rod drive MG sets
    reset_rod_mg: function () { return ['ROD MG', 'RESTORE']; },
    rod_start: function (c) { return [rodCard(c), rodDir(c.direction), 'rod']; },
    rod_nudge: function (c) { return [rodCard(c), rodDir(c.direction != null ? c.direction : c.steps), 'rod']; },
    set_auto_channel: function (c) {
      return c.channel_id === 'boron_conc' ? ['Boron target', onOff(c.engaged)]
        : c.channel_id === 'feed_sg' ? ['Main feed', c.engaged ? 'AUTO' : 'MAN'] : null;
    },
    set_auto_setpoint: function (c) { return c.channel_id === 'boron_conc' ? ['Boron target', Math.round(c.value) + ' ppm', 'n'] : null; },
    set_load_target: function (c) { return ['Load', Math.round(c.mwe) + ' MW', 'n']; },
    set_load_rate: function (c) { return ['Load rate', c.mwe_per_min + ' MW/min', 'n']; },   // #959 the turbine card's RATE box
    latch_turbine: function () { return ['Turbine', 'LATCH']; },
    trip_turbine: function () { return ['Turbine', 'TRIP']; },
    disconnect_grid: function () { return ['Turbine', 'UNLOAD']; },
    set_rcp: function (c) { return ['Coolant pump', onOff(c.running)]; },
    set_hpi: function (c) { return ['Safety injection', c.active ? 'START' : 'STOP']; },
    set_afw: function (c) { return ['Auxiliary feed', c.auto || c.active ? 'AUTO' : 'STOP']; },   // the board's two buttons: {auto:true} and {active:false}
    set_esf_auto: function (c) { return c.system === 'hpi' ? ['Safety injection', c.auto ? 'AUTO' : 'not AUTO'] : null; },
    set_afw_block: function (c) { return ['Auxiliary feed valve', openClose(c.open)]; },
    set_rhr: function (c) { return ['Cooldown system (RHR)', c.active ? 'ALIGN' : 'ISOLATE']; },
    set_rhr_hx: function (c) { return ['Cooler flow', Math.round(c.pct) + ' %', 'n']; },
    set_charging_pump: function (c) { return ['Charging', onOff(c.running)]; },
    set_cvcs_auto: function (c) { return ['Charging', c.active ? 'AUTO' : 'MANUAL']; },
    set_charging_flow: function (c, u) { return ['Charging', u.charging(c.normalized), 'n']; },
    set_letdown: function (c) { return ['Letdown', c.open ? 'OPEN' : 'SHUT']; },
    set_letdown_orifices: function (c) { return ['Letdown', c.a || c.b ? 'OPEN' : 'SHUT']; },
    set_spray: function (c) { return c.auto ? ['Spray', 'AUTO'] : +c.pct > 0 ? ['Spray', Math.round(c.pct) + ' %', 'n'] : ['Spray', 'OFF']; },
    set_heater: function (c) { return c.auto ? ['Heaters', 'AUTO'] : +c.power_pct > 0 ? ['Heaters', Math.round(c.power_pct) + ' %', 'n'] : ['Heaters', 'OFF']; },
    set_pressure_setpoint: function (c, u) { return ['Pressure setting', u.press(c.mpa), 'n']; },
    set_steam_dump: function (c) { return c.mode === 'manual' ? ['Steam dump', 'MAN ' + Math.round(c.pct) + ' %', 'n'] : ['Steam dump', c.mode === 'auto' ? 'AUTO' : 'CLOSE']; },
    set_steam_dump_setpoint: function (c, u) { return ['Dump setting', u.press(c.mpa), 'n']; },
    set_adv: function (c) { return c.mode === 'manual' ? ['Steam to air', 'MAN ' + Math.round(c.pct) + ' %', 'n'] : ['Steam to air', c.mode === 'auto' ? 'AUTO' : 'CLOSE']; },
    set_adv_setpoint: function (c, u) { return ['Steam to air opens at', u.press(c.mpa), 'n']; },
    set_feed_coupled: function (c) { return ['Main feed', c.active ? 'AUTO' : 'MAN']; },
    set_feed_pump_speed: function (c, u) { return c.pct > 0 ? ['Main feed', 'MAN ' + u.feed(c.pct), 'n'] : ['Main feed', 'OFF']; },
    isolate_feedwater: function (c) { return c.active === false ? ['Main feed', 'RESTORE'] : null; },
    open_msiv: function () { return ['Main steam valve', 'OPEN']; }, close_msiv: function () { return ['Main steam valve', 'CLOSE']; },
    open_block_valve: function () { return ['Block valve', 'OPEN']; }, close_block_valve: function () { return ['Block valve', 'CLOSE']; },
    open_accumulator_valve: function () { return ['Accumulator valve', 'OPEN']; }, close_accumulator_valve: function () { return ['Accumulator valve', 'CLOSE']; },
    open_porv_manual: function () { return ['Relief valve', 'OPEN']; }, close_porv: function () { return ['Relief valve', 'CLOSE']; },
    set_condenser_cw_temp: function (c, u) { return ['Cooling water', u.temp(c.c), 'n']; },
    set_trip_block: function (c) { return ['TRIP BLOCKS', (TRIP_BLOCK[c.trip_id] || c.trip_id) + (c.blocked ? ' BLOCK' : ' RELEASE')]; }
  };
  // The board's own units (US); ui/app.js passes its converters, a headless caller gets these.
  var UNITS = {
    press: function (mpa) { return Math.round(mpa * 145.038) + ' psi'; },
    temp: function (c) { return Math.round(c * 9 / 5 + 32) + ' °F'; },
    charging: function (f) { return Math.round(f * 450000) + ' gpm'; },
    feed: function (pct) { return Math.round(pct * 10) + ' gpm'; }
  };
  /* ONE MARK PER THING THE PLAYER DID, not per command: the same control the same way, with
   * nothing else touched between, inside 10 s of plant time (a tap every second at 1x) or 4 s
   * of the player's own (the same taps at 60x are a minute of plant time apart). */
  var ACT_GAP_SIM = 10, ACT_GAP_WALL = 4000;

  /* THE CATEGORIES the chart's menu switches (owner, 2026-12-27: "Split the events into categories: controls the player manipulated,
   * systems events, alerts/alarms. Any categories am I missing?" - added: trips and safety systems, failures, walkthrough steps).
   * Decided here, from the type, so every reader sorts an event the same way. */
  var CATS = [['you', 'Your controls'], ['sys', 'Plant systems'], ['alarm', 'Alarms'], ['trip', 'Trips and safety systems'], ['fail', 'Failures'], ['walk', 'Walkthrough steps']];
  var CAT = { alarm: 'alarm', alarm_clear: 'alarm', scram: 'trip', turbine_trip: 'trip', safety_injection: 'trip', accumulator_discharge: 'trip', ctmt_spray_start: 'trip', ctmt_spray_stop: 'trip',
    cmd_inject_failure: 'fail', cmd_clear_failure: 'fail', walk_step: 'walk', cmd_start_checklist: 'walk', cmd_start_follow: 'walk', cmd_start_scenario: 'walk' };
  function catOf(e) { return CAT[e.type] || (e.actor === 'operator' ? 'you' : 'sys'); }

  function Stream() { this.reset(0, 'pwr'); }

  Stream.prototype.reset = function (t, plant) {
    this.plant = plant || 'pwr';
    this.events = [];
    this.last = null;           // previous boolean readings, by field
    this.lastMode = null;
    this.lastStep = null;       // the walkthrough and its step, as last seen
    this.rev = (this.rev || 0) + 1;   // bumped on every change; actions() caches on it
    this.alarmOn = {};          // alarm ids this stream has seen annunciate — see fromRecorder
    this.t0 = t || 0;
    return this;
  };

  Stream.prototype.push = function (t, type, tier, ref, actor, detail) {
    var ev = { t: t, type: type, tier: tier || TIER.MINOR, ref: ref || null,
               actor: actor || 'plant', detail: detail || null };
    this.events.push(ev);
    this.rev++;
    if (this.events.length > MAX_EVENTS) this.events.shift();
    return ev;
  };

  /* One broadcast's worth of plant state. Cheap by construction — a dozen boolean
   * comparisons — because it runs on the same synchronous path as the recorder's tick.
   *
   * FIRST CALL SEEDS, IT DOES NOT EMIT. Otherwise every session opens with a burst of
   * "RCP start / MSIV open" for a plant that was already running when we started
   * looking, and a timeline whose first ten marks are artefacts of the observer teaches
   * the wrong thing about all the rest. */
  Stream.prototype.observe = function (s) {
    if (!s || !s.instruments || !s.metadata) return;
    var t = s.metadata.sim_time, ins = s.instruments;
    var list = watchFor(this.plant), i, w, now;
    var seed = (this.last === null);
    var cur = {};
    for (i = 0; i < list.length; i++) {
      w = list[i];
      now = reading(ins, w);
      cur[w.f] = now;
      if (!seed && now !== this.last[w.f]) {
        var type = now ? w.on : w.off;
        if (type) this.push(t, type, w.tier, w.ref, 'plant', null);
      }
    }
    this.last = cur;
    // Mode change is the one tier-1 event with no boolean behind it (#437): plant_mode
    // is a VALUE, and nothing in the engine announces crossing one. Seeded like the rest.
    // Read from the instrument the board's mode tile reads (IN(s).plant_mode), #918.
    var mode = ins.plant_mode;
    if (mode != null) {
      if (this.lastMode !== null && mode !== this.lastMode) {
        this.push(t, 'mode_change', TIER.PLANT, null, 'plant', { from: this.lastMode, to: mode });
      }
      this.lastMode = mode;
    }
    // A walkthrough step done: the same walkthrough, one or more steps on.
    var ck = s.instructor && s.instructor.checklist, st = ck ? { id: ck.procedure_id || ck.id, i: ck.step_index } : null, ls = this.lastStep;
    if (st && ls && st.id === ls.id && st.i > ls.i) this.push(t, 'walk_step', TIER.COMPONENT, null, 'plant', { step: st.i });
    this.lastStep = st;
  };

  /* An operator command that landed. Blocked commands are NOT events: the plant did not
   * change, and a timeline that marks refused actions reads as though they happened. */
  Stream.prototype.command = function (t, c, blocked, info) {
    if (!c || blocked) return null;
    var a = c.action;
    var tier = CMD_TIER[a] || TIER.MINOR;
    info = info || {};
    var w = ACTS[a] ? ACTS[a](c, info.units || UNITS) : null;
    var ev = this.push(t, 'cmd_' + a, tier, CMD_REF[a] || null, 'operator',
                       w ? { action: a, control: RD.BoardWords ? RD.BoardWords.act(w[0]) : w[0], set: w[1] } : { action: a });
    // The newest checkpoint standing when this landed — see rewind().
    ev.seq = info.seq;
    // `act` is what actions() groups on. rod_stop is not a mark; it ends the one rod_start opened.
    if (w) ev.act = { kind: w[2] || null, wall: info.wall, pos: info.rodPos,
                      steps: a === 'rod_nudge' ? Math.abs(+c.steps || 0) : 0 };
    else if (a === 'rod_stop') ev.act = { stop: rodCard(c), wall: info.wall, pos: info.rodPos };
    return ev;
  };

  /* The player's control actions, grouped: [{ t, t2, control, set, n }]. DERIVED from the
   * events rather than kept beside them, so a Rewind, a load or a Reset that drops events
   * drops or shortens the marks with no second record to keep in step. */
  Stream.prototype.actions = function () {
    if (this._actRev === this.rev) return this._acts;
    var out = [], cur = null, held = null;
    this.events.forEach(function (e) {
      var a = e.act;
      // A trip drops the bank, so a hold across one has no travel of its own to quote.
      if (held && /^(cmd_)?scram$/.test(e.type)) held.steps = NaN;
      if (!a) { if (e.cut) { if (held) held.steps = NaN; cur = held = null; } return; }
      if (a.stop) {
        // Steps come from the bank's own position at each end.
        if (held && held.control === a.stop) {
          held.t2 = Math.max(held.t2, e.t); held.wall = a.wall;
          var moved = a.pos == null ? NaN : (a.pos - held.pos) * (held.set === 'WITHDRAW' ? 1 : -1);
          if (isFinite(moved) && moved >= 0) held.steps += moved; else held.steps = NaN;
          held = null;
        }
        if (e.cut) cur = null;
        return;
      }
      var d = e.detail;
      // Two commands from one press (CHARGING AUTO starts the pump, then hands it to AUTO).
      var same = cur && cur.control === d.control;
      if (same && e.t === cur.t2 && e.type === 'cmd_set_cvcs_auto' && cur.type === 'cmd_set_charging_pump') { cur.set = d.set; if (e.cut) cur = null; return; }
      var near = cur && (e.t - cur.t2 <= ACT_GAP_SIM || (a.wall != null && a.wall - cur.wall <= ACT_GAP_WALL));
      if (same && near && a.kind === cur.kind && (a.kind === 'n' || d.set === cur.set)) {
        cur.n++; cur.t2 = e.t; cur.wall = a.wall; cur.set = d.set; cur.steps += a.steps;
      } else {
        cur = { t: e.t, t2: e.t, control: d.control, set: d.set, n: 1, type: e.type, kind: a.kind, wall: a.wall, steps: a.steps };
        out.push(cur);
      }
      if (e.type === 'cmd_rod_start') { held = cur; held.pos = a.pos; if (a.pos == null) held.steps = NaN; }
      if (e.cut) { if (held) held.steps = NaN; cur = held = null; }   // nothing joins across a Rewind
    });
    // Still being held, or rewound into the middle of a hold: travel unknown.
    if (held) held.steps = NaN;
    out.forEach(function (m) {
      var st = Math.round(m.steps);
      m.text = m.control + (m.set ? ' ' + m.set : '') +
        (m.kind === 'rod' && st > 0 ? ', ' + st + (st === 1 ? ' step' : ' steps') : '');
    });
    this._acts = out; this._actRev = this.rev;
    return out;
  };

  /* Edges the recorder already owns (alarm transitions, scram, trip cause). Wired through
   * its `onEvent` hook so there is exactly one detector — see the header. `session_start`
   * is dropped: it describes the recording, not the plant. */
  Stream.prototype.fromRecorder = function (t, type, detail) {
    if (type === 'session_start') return null;
    if (type === 'time_rewind') { this.rewind(t); return null; }
    if (type === 'trip_reason') return null;                       // rides on the scram event
    if (type === 'scram') return this.push(t, 'scram', TIER.PLANT, 'SCRAM', 'plant', detail);
    if (type === 'alarm') {
      var id = detail && detail.id;
      var on = detail && detail.state && detail.state !== 'clear' && detail.state !== 'normal';
      if (on) { this.alarmOn[id] = true; return this.push(t, 'alarm', TIER.COMPONENT, null, 'plant', detail); }
      // A CLEAR for an alarm this stream never saw annunciate is not an event.
      //
      // Measured (run_events TR-1, before this guard): a steady 20 s at hot full power
      // produced 46 events, every one of them `alarm_clear` at t≈0 — the recorder's own
      // first pass, which then emitted a row for EVERY alarm (`r.lastAlarms === null` in
      // ui/diag_recorder.js). The recorder now suppresses clear→clear rows itself (#504,
      // its first pass captures only the non-clear starting state), so this guard's
      // remaining work is the genuine case: a clear for an alarm that annunciated before
      // this stream attached. Same trap as this file's own `seed` guard, on the other
      // side of the hook.
      if (!this.alarmOn[id]) return null;
      delete this.alarmOn[id];
      // Tier 3: the annunciator is where alarms are watched, and a ribbon that draws every
      // clear buries the trip that caused them.
      return this.push(t, 'alarm_clear', TIER.MINOR, null, 'plant', detail);
    }
    return this.push(t, type, TIER.MINOR, null, 'plant', detail);
  };

  /* Drop the recorded future, and forget the edge state with it — after a rewind the
   * plant's booleans are whatever they were THEN, and comparing them against readings
   * from a future that no longer happened invents an edge. Re-seeding is the point. */
  /* `seq`: the checkpoint rewound to. Time alone cannot place a command that shares the
   * checkpoint's instant, and a hand SCRAM always does (the service lays its retry point just
   * before acting), so commands go by which side of the checkpoint they were given on. */
  Stream.prototype.rewind = function (t, seq) {
    this.events = this.events.filter(function (e) {
      return e.t <= t + 0.001 && !(seq != null && e.seq != null && e.seq >= seq);
    });
    if (this.events.length) this.events[this.events.length - 1].cut = true;
    this.rev++;
    this.last = null;
    this.lastMode = null;
    this.lastStep = null;
    // Rebuild "which alarms are up" from what SURVIVED the truncation, rather than
    // clearing it: an alarm that annunciated before the rewind point is still up after
    // it, and forgetting that would swallow its clear.
    this.alarmOn = {};
    for (var i = 0; i < this.events.length; i++) {
      var e = this.events[i], id = e.detail && e.detail.id;
      if (!id) continue;
      if (e.type === 'alarm') this.alarmOn[id] = true;
      else if (e.type === 'alarm_clear') delete this.alarmOn[id];
    }
  };

  Stream.prototype.all = function () { return this.events; };
  Stream.prototype.since = function (t) {
    var out = [], i;
    for (i = this.events.length - 1; i >= 0; i--) {
      if (this.events[i].t < t - EPS) break;
      out.push(this.events[i]);
    }
    return out.reverse();
  };
  Stream.prototype.inWindow = function (t0, t1) {
    return this.events.filter(function (e) { return e.t >= t0 - EPS && e.t <= t1 + EPS; });
  };
  Stream.prototype.count = function () { return this.events.length; };

  RD.Events = new Stream();
  RD.Events.TIER = TIER;
  RD.Events.CATS = CATS;
  RD.Events.catOf = catOf;
  RD.Events.create = function () { return new Stream(); };
  RD.Events.WATCH = WATCH;
  RD.Events.reading = reading;
  RD.Events.CMD_TIER = CMD_TIER;
  RD.Events.CMD_REF = CMD_REF;
  RD.Events.MINOR_BY_DESIGN = MINOR_BY_DESIGN;
  RD.Events.ACTS = ACTS;
  RD.Events.MAX_EVENTS = MAX_EVENTS;
}(typeof globalThis !== 'undefined' ? globalThis : this));
