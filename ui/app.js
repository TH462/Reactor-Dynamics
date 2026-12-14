/* ============================================================================
 * app.js — Reactor⚛️Dynamics control-room UI, wired to the live stack.
 *
 * Builds a SimulationService (M5) and renders each broadcast snapshot. The UI is
 * PLANT-DRIVEN: a profile (PROFILES[plant]) supplies the gauges, numeric grid,
 * strip-chart series, and controls for the active reactor, so the same shell
 * drives the PWR, the RBMK (pre/post-1986), and the BWR. The Plant & Mission
 * window (Sim tab) picks the plant + mode (free play / campaign / scenario /
 * walkthrough); switching calls service.selectPlant() and rebuilds the
 * plant-specific UI.
 *
 * Gauges/numeric read snapshot.instruments (HR1); controls issue commands down
 * the stack (HR5); alarms render from snapshot.alarms; the true-state overlay
 * reads snapshot.true_state on request. The board follows the "quiet board"
 * philosophy — color is spent only on deviation from normal.
 * ========================================================================== */
(function () {
  'use strict';
  var RD = globalThis.RD;
  var $ = function (id) { return document.getElementById(id); };

  // WRITE ONLY WHAT CHANGED. `el.textContent = s` and `el.innerHTML = s` DESTROY and
  // recreate the element's child nodes even when the string is byte-identical — the DOM
  // has no idea the value is the same. The render pass runs once per broadcast, which is
  // 10 Hz normally and 20 Hz in a transient, and it was doing this unconditionally right
  // across the right-hand column.
  //
  // MEASURED on the real shell during a scram + large LOCA, childList mutations in 10 s:
  // 3960 on the failure list's buttons (24 rows x every frame, and the text only changes
  // when a failure toggles), 990 on the vital gauge values, 1155 on the chart x-axis,
  // 866 on the trend arrows. Thousands of node replacements a second, none of them
  // carrying new information — and these are exactly the elements the owner reported
  // flickering (2026-08-06: "vital gauges, bottom strip chart, alarm box, time stamp").
  //
  // Cheap to compare, so the guard is always worth it: a string compare against the
  // property is far less work than the node churn it avoids.
  function txt(el, s) { if (el && el.textContent !== s) el.textContent = s; }
  function setHTML(el, s) { if (el && el.__h !== s) { el.__h = s; el.innerHTML = s; } }

  // ----------------------------------------------------------- UI state
  var ui = {
    units: 'US',            // 'US' | 'SI'
    register: 'learning',   // 'learning' | 'industry'
    overlay: 'instruments', // 'instruments' | 'true' | 'both'
    diagMode: 'learning',   // synoptic: 'learning' (M8 Education) | 'realistic'
    physOverlay: false,     // synoptic: Physics Overlay toggle (Learning only)
    rodSpeed: 'normal',
    window: 300,            // strip-chart seconds (the rung: a CAP while windowAuto, the choice once clicked)
    windowAuto: true,       // QW3: until the player clicks a rung, the shown window fits the data (chartWindowEff)
    series: {},             // per-plant; defaults set on plant load — "is it plotted at all"
    /* WHICH SIDE(S) each plotted channel traces (#454): id -> 'ind' | 'phys' | 'both'.
     * ABSENT MEANS "follow the global Learning/Realistic rule", which is why this starts
     * empty and is never pre-filled — a pre-filled map would freeze every channel against
     * the diagMode that happened to be set when the plant loaded, and the Settings switch
     * would then appear to do nothing. See sideOf().
     *
     * Deliberately NOT persisted, unlike the panel state: it would save the SIDES of channel
     * selections that are themselves forgotten on reload. Reset wherever `series` is. */
    seriesSide: {},
    plant: 'pwr',           // active BOARD (pwr2 wears the pwr board — see uiPlantOf)
    engineKey: 'pwr2',      // active engine selector key — the shipped plant (2026-08-26)
    // The SHIPPED starting point. Kept in step with ENGINES.pwr2.init below — this one seeds
    // the very first render, that one is what a plant switch and Reset go back to, and a
    // mismatch shows up as a board that changes under you one broadcast in. It was
    // '50_percent' *(OWNER, 2026-08-08: "the plant should start with the 50% power preset")*
    // against the retired engine; PWR2's own preset registry opens at Hot Full Power, and
    // ENGINES.pwr2.init is the one that decides — this line only has to agree with it.
    initState: 'hot_full_power',
    view: 'diagram',        // plant-display active view
    pdAck: {},              // operator-acknowledged auto-actuations (ECCS/AFW → green)
    pdOp: {},               // operator-initiated systems (start green directly)
    ctlVals: {},            // last value typed into each control-bar number input (id → value), so the shared bar doesn't revert on view switch
    manualSection: 'overview', // active section in the Operator's Manual overlay
    follow: null,           // { id, idx } — a procedure being followed in the Instructor block
    inspectExpanded: false, // Scanner grown to show the full description (owner, 2026-08-11)
    indFilter: 'all',       // merged list row-type chip: all | paired | ind | phys (#439)
    indTruth: null,         // HR1 truth column: null = follow the mode default (off in missions)
    /* THE MONITOR LIST (#477): id -> true for every channel the operator has ticked to
     * watch. Each one is DUPLICATED into a block above the groups, so a set of seven or
     * eight readings can be read without hunting down the list for them.
     *
     * PERSISTED, per plant — deliberately unlike `series`/`seriesSide` above. Those two are
     * a view setting that a plant change invalidates outright; this is the player's own
     * curated watch list, and one you have to rebuild on every reload is one you stop
     * using. Saved and loaded in saveMonitor()/loadMonitor(), keyed by plant because the
     * series ids differ between profiles. */
    monitor: {},
  };
  var service, latest = null, lastScrammed = false;
  // Operator automation now lives IN-STACK (layers/control/control_kernel.js);
  // the Automate tab is a pure face over snapshot.automation, issuing
  // set_auto_channel / set_auto_setpoint commands like any operator action.
  // { t, v:Float64Array, tv:Float64Array } — one COLUMN per series in the profile, indexed
  // by `serCol` below. Values that do not exist on a side (a `ctl` series has no truth, a
  // truth-only series has no channel) are NaN, which every consumer already rejects through
  // its `isFinite` guard.
  //
  // PACKED, NOT id-KEYED, AND THAT IS A CAPACITY DECISION, not tidiness. The rows used to be
  // `{ v: { serId: num } }`, whose cost is per stored PROPERTY. MEASURED at the shipped
  // CHART_ROW_BUDGET of 9000 rows, both sides populated:
  //     series     id-keyed objects     Float64Array
  //         40           39.5 MB            9.6 MB
  //         51           68.9 MB           11.1 MB
  //        110          137.8 MB           19.2 MB
  // The Indications tab (2026-08-08) makes every plant channel plottable, which takes the
  // PWR registry past 100 — unaffordable in the old shape and cheaper in this one than 40
  // series used to be. The earlier fix for the same growth was the CHART_SAMPLE_SEC decimation
  // below; this is the other half, and it is why the row budget can stay where it is.
  var chartBuf = [];
  // series id → its column in a packed row. Rebuilt whenever the plant changes, because the
  // column order IS the profile's series order — see buildSeriesIndex.
  var serCol = {}, serCols = 0;
  // Sub-broadcast rows drained from the service but not yet folded into chartBuf. They are
  // held rather than consumed on the spot because the drain now happens EARLY in renderNow
  // (the board's vital tiles need them before it) while the chart's own sample-grid gate may
  // skip the frame. See the drain site in renderNow.
  var pendingFine = null;
  // The other two shares of the same drain. `pendingTiles` is the board's, held until a paint
  // actually happens; `pendingDiagFine` is the bug-report recorder's, consumed on its own
  // subscriber tick. Separate variables because the three have different lifetimes — see
  // drainFine().
  var pendingTiles = null;
  var pendingDiagFine = null;
  var chartRange = {};      // id -> { lo, hi } — peak-hold auto-range (expands fast, re-tightens slow)
  var gaugeHist = {};       // id -> [{ t, v }]
  var gaugeTrend = {};      // id -> -1|0|1 — latched trend-arrow state (#237 hysteresis)
  // Fraction of the strip-chart plot width the traces occupy; the remaining right
  // gutter holds the per-lane value column (see drawChart / drawLanes / rewindPickClick).
  var CHART_PLOT_FRAC = 0.86;
  // WINDOWS SCALE WITH TIME ACCELERATION *(OWNER: "Can you also extend the time window
  // automatically when choosing faster time warps? At 3600 it's going to zoom past 30 minutes
  // really fast. Maybe have the time window buttons dynamically change depending on the speed
  // setting.")*. The fixed 1m/5m/10m/30m ladder is right at 1× and useless at 3600×, where
  // 30 minutes of plant passes in half a second of wall clock — the window empties and
  // refills faster than it can be read. Each rung is chosen so its WALL-CLOCK duration is
  // roughly what the 1× ladder gives: divide by the speed and you get back 1/5/10/30 minutes.
  // CAPPED AT 12 h, NOT SCALED BY THE SPEED NUMBER — and the cap is the whole lesson here.
  // The first cut simply divided by the requested acceleration, which produced a 27-DAY
  // widest rung at 3600×. MEASURED against it: 20 s of wall at a requested 3600× filled about
  // 5 % of an 18 h window, i.e. roughly 3200 s of sim — an ACHIEVED rate near 160×, nowhere
  // near the requested 3600. The requested number is a target the engine does not have to
  // meet (18000 physics steps per broadcast at 3600×), so sizing a window from it produces
  // rungs that can never fill.
  //
  // A shift is the longest span worth reading on a strip chart, so 12 h caps the ladder at
  // every speed and the rungs below it stay proportionate. Anything wider is a job for the
  // CSV export, not the plot.
  var CHART_WINDOWS = {
    1:    [60, 300, 600, 1800],
    /* 5x DECLARED, not left to the fallback (#619 item 18): `chartWindowsFor` returns the 1x
     * ladder for any speed it does not know, and a fallback that happens to be correct is the
     * shape that rots the first time someone changes the default. Rungs follow the rule above
     * (wall-clock duration near the 1x ladder's), the #625 values. */
    5:    [180, 900, 1800, 5400],
    10:   [300, 900, 3600, 10800],
    60:   [900, 3600, 10800, 43200],
    600:  [3600, 10800, 21600, 43200],
    3600: [3600, 10800, 21600, 43200],
  };
  function chartWindowsFor(spd) { return CHART_WINDOWS[spd] || CHART_WINDOWS[1]; }
  // Retention follows the WIDEST window on offer at the current speed, so switching rungs
  // never shows an empty axis. It is a sim-time span, and at 3600× that span is enormous —
  // which is exactly why the row budget below is enforced by THINNING rather than by a
  // shorter memory: the alternative is a 27-day buffer at 0.2 s resolution.
  var CHART_RECORD_SEC = 1800;   // recomputed from the speed; the chart DISPLAYS only ui.window
  var CHART_ROW_BUDGET = 9000;   // rows retained, regardless of how much sim time they span
  var CHART_SAMPLE_SEC = 0.2;    // …at most one row per 0.2 s of SIM time — see the record path
  var CHART_SHRINK_FRAMES = 40;  // frames a trace must sit well inside its band before the axis zooms in (~4 s)
  var smoothed = {};        // id -> display-damped instrument value

  // ----------------------------------------------------------- unit conversion
  // ONE RCS flow scale for the whole shell: gpm = frac/s × 7,500 gal × 60 s/min (#408
  // wave 1). Same number as `GPM_RCS_PER_FRAC`/`GPM_CHARGING` in pwr_board_wiring.js —
  // named here because it had already been written out four times as a bare 450000 in
  // this file alone, and a display currency spelled as a literal is the drift `run_manual_units`
  // exists to catch on the board side.
  var GPM_PER_FRAC = 450000;
  function conv(v, dim) {
    if (v == null) return v;
    // FLOW IS THE EXCEPTION AND IT IS DELIBERATE: its base unit is US, not SI. The gpm
    // figures are an authored display scale over normalized engine internals, so gpm is
    // the identity side and m³/h is the converted one — backwards from every other family
    // here (CLAUDE.md, and the same convention the board's `flow` family uses). It
    // therefore converts on the SI branch, where the others pass through.
    if (dim === 'flow') return ui.units === 'SI' ? v * 0.2271247 : v;   // gpm → m³/h
    if (ui.units === 'SI') return v;
    switch (dim) {
      case 'pressure': return v * 145.038;     // MPa → psia
      case 'temp':     return v * 9 / 5 + 32;   // °C → °F
      case 'tempdiff': return v * 9 / 5;        // °C difference → °F difference
      case 'vacuum':   return v * 0.2953;       // kPa → inHg
      default:         return v;
    }
  }
  function unit(dim) {
    var si = { pressure: 'MPa', temp: '°C', tempdiff: '°C', vacuum: 'kPa', flow: 'm³/h' };
    var us = { pressure: 'psi', temp: '°F', tempdiff: '°F', vacuum: 'inHg', flow: 'gpm' };
    return (ui.units === 'SI' ? si : us)[dim] || '';
  }
  function dispP(mpa) { return mpa == null ? '—' : conv(mpa, 'pressure').toFixed(0) + ' ' + unit('pressure'); }
  function dispT(c) { return c == null ? '—' : conv(c, 'temp').toFixed(0) + ' ' + unit('temp'); }
  function dispTd(c) { return c == null ? '—' : conv(c, 'tempdiff').toFixed(0) + ' ' + unit('tempdiff'); }
  function dispV(kpa) { return kpa == null ? '—' : conv(kpa, 'vacuum').toFixed(1) + ' ' + unit('vacuum'); }
  // inverse of conv() — display units back to SI (Automate setpoint inputs)
  function invConv(v, dim) {
    if (v == null || ui.units === 'SI') return v;
    switch (dim) {
      case 'pressure': return v / 145.038;
      case 'temp':     return (v - 32) * 5 / 9;
      case 'tempdiff': return v * 5 / 9;
      case 'vacuum':   return v / 0.2953;
      default:         return v;
    }
  }
  function bool(v, onWord, offWord) { return { b: !!v, t: v ? (onWord || 'yes') : (offWord || 'no') }; }
  function pct(v, dp) { return v == null ? '—' : (v).toFixed(dp == null ? 0 : dp) + ' %'; }
  function pctOf(frac, dp) { return frac == null ? '—' : (frac * 100).toFixed(dp == null ? 0 : dp) + ' %'; }
  // Signed fixed-point — a reactivity, a cooldown rate and a mass-balance mismatch
  // all read wrong without the sign. The rounding guard is not cosmetic: a critical
  // reactor sits a hair either side of zero, and toFixed(0) on -0.004 prints "-0",
  // which reads as "slightly subcritical" when it means "exactly on".
  function sgnFix(v, dp) {
    if (v == null || !isFinite(v)) return '—';
    dp = dp == null ? 0 : dp;
    if (Math.abs(v) < 0.5 * Math.pow(10, -dp)) v = 0;
    return (v > 0 ? '+' : '') + v.toFixed(dp);
  }
  // Pressure for the Physics tab, with the decimals the UNIT needs rather than the
  // ones the instrument needs (#238's quantisation trap). 1 psi is a sensible step;
  // 1 MPa is 145 of them, and rounding there collapses the whole loop pressure
  // SPLIT — 2235/2279/2199 psi all print as "15 MPa" — which is the one thing that
  // group exists to show.
  function physP(mpa) { return mpa == null ? '—' : conv(mpa, 'pressure').toFixed(ui.units === 'SI' ? 2 : 0) + ' ' + unit('pressure'); }
  // Containment pressure reads in GAUGE units (#386): the sourced setpoints are
  // psig (3.5 psig SI, 30 psig spray) and a building at atmospheric must read 0,
  // not 14.7. Subtract one atmosphere, then scale as a DIFFERENCE — no offset.
  function physPg(mpa) {
    if (mpa == null) return '—';
    var g = mpa - 0.1013;
    if (Math.abs(g) < 0.005) g = 0;
    return ui.units === 'SI' ? (g * 1000).toFixed(0) + ' kPa g' : (g * 145.038).toFixed(1) + ' psig';
  }
  // Temperature DIFFERENCE without the "-0" artefact. A subcooling margin sitting
  // a hundredth of a degree below saturation is 0, not "-0 °F" — the minus sign is
  // the only thing on that line, and it is noise.
  function physTd(c) {
    if (c == null) return '—';
    var v = conv(c, 'tempdiff');
    return (Math.abs(v) < 0.5 ? 0 : v).toFixed(0) + ' ' + unit('tempdiff');
  }
  // An RCS flow the engine carries as frac/s, in the unit an operator actually reads
  // *(OWNER, 2026-08-08: "in the physcs tab it shows primary leak flow as a percentage, it
  // should also show the real flow rate in an appropriate unit.")*. A fraction-per-second
  // is a modelling currency, not a rate anyone can size a leak against: 0.02 frac/s is
  // 9,000 gpm, and nothing on the row said so.
  function physFlow(fracPerSec) {
    if (fracPerSec == null || !isFinite(fracPerSec)) return '—';
    var f = conv(fracPerSec * GPM_PER_FRAC, 'flow');
    // Sub-gpm leaks are the interesting small end (a 1 gpm identified leak is a Tech Spec
    // limit), so keep a decimal until the number is big enough not to need one.
    return (Math.abs(f) < 10 ? f.toFixed(1) : f.toFixed(0)) + ' ' + unit('flow');
  }
  // % of rated thermal → MW. The rating lives in ONE place (identity.mwt_rated);
  // read it rather than restating it, or this is the next number to drift.
  function mwtOf(pctRated) {
    var id = RD.PWR_CONFIG && RD.PWR_CONFIG.identity;
    return ((pctRated || 0) / 100) * ((id && id.mwt_rated) || 0);
  }
  // The pressurizer node's level BEFORE the gauge clips it. `pzr_mass_frac` is the node's
  // content in RCS-mass-fraction units and `level_per_mass` is the geometry slope that maps
  // it back to level points (pwr_pressurizer.js: `pzr_mass_frac = pzrNodeLevel / level_per_mass`,
  // and `pzr_level_pct = clip(that, 0, 100)`) — so the two are the SAME NUMBER on span and
  // part company only past the ends.
  //
  // MEASURED, and the first version of this row was WRONG because it was not: it claimed a
  // mass-only backbone that would diverge from the gauge whenever the void credit lifted
  // level. It does not — the credit is already inside `pzr_mass_frac`. Full stack, difference
  // between node and gauge:
  //   all four presets                                     0.0
  //   stuck-open PORV, indicated 35.0 → 46.6 % over 20 min  0.0 throughout
  //   overfill to solid (max charging, letdown isolated)   +0.4 at the peg, and the pressure
  //                                                         steps 15.41 → 16.15 MPa there
  //   large LOCA sev 0.6, gauge resting on 0.0 %          −105 at 100 s, −172 at 400 s
  // So the off-scale reading is the whole of what this row knows that the gauge does not —
  // and at 1.7 spans below zero it is a lot.
  function pzrNodePct(t) {
    if (!t || t.pzr_mass_frac == null) return null;
    var pz = (RD.PWR_CONFIG && RD.PWR_CONFIG.pressurizer) || {};
    return t.pzr_mass_frac * (pz.level_per_mass || 776);
  }
  // Combined ECCS rated injection in gpm — the SAME derivation as the board's GPM_HPI
  // (pwr_board_wiring.js), read from config so a retune moves both.
  function eccsRatedGpm() {
    var em = (RD.PWR_CONFIG && RD.PWR_CONFIG.emergency) || {};
    return ((em.hpi_flow_max || 2.0e-4) +
            (em.lpi_flow_max || 1.0) * (em.lpi_inventory_gain || 5.2e-4)) * GPM_PER_FRAC;
  }
  function fuelDamageC() {
    var th = RD.PWR_CONFIG && RD.PWR_CONFIG.thermal;
    return (th && th.fuel_damage_c) || 1200;
  }
  // "should be exactly zero on a healthy plant" — voiding, cavitation, leakage
  // Physics-tab row colour for a quantity that should be ZERO on a healthy plant
  // (voiding, uncovery, oxidation heat, cavitation, leakage). Zero is not "no news" for
  // these — it is the criterion being MET, so it reads green rather than grey
  // *(OWNER DIRECTIVE, 2026-08-04: "make these physics numbers follow the indication
  // color scheme (grey, green, yellow, red, etc.)")*. Grey is reserved for rows with no
  // health criterion at all; see the .phys-grp block in shell.css for why that split is
  // what makes green mean anything.
  function nzCls(key) { return function (t) { return (t[key] || 0) > 0 ? 'q-caution' : 'q-ok'; }; }
  // Rod bank out of control_state, for the `ctl` chart series. `rod_groups` is an ARRAY of
  // records, not a map, so a chart accessor cannot index it — and a missing bank must come
  // back null rather than throw, because these run once per broadcast for 30 plant-minutes.
  function rodGrp(cs, id) {
    var g = cs && cs.rod_groups;
    if (!g) return null;
    for (var i = 0; i < g.length; i++) if (g[i].id === id) return g[i];
    return null;
  }
  /* THE BANK'S FULL SCALE IS THE ENGINE'S NUMBER, READ LIVE — never a literal on this side of
   * the wire (#707, 2026-09-11). The trend chart plotted all three rod lanes to a full scale of
   * 912 steps: the RETIRED engine's fine drive (`RD.PWR_CONFIG.rods.max_steps`). The SHIPPED
   * plant's bank is 627 (`RD.pwr2.kinetics.RODS.max_steps` — derived from the sourced four-bank
   * 131-step overlap program, Westinghouse Technology Systems Manual chapter 8.1 section
   * 8.1.5.4, ADAMS ML11223A252). So a bank sitting ON ITS STOP drew at 69 % of its lane and
   * "fully withdrawn" was a height the chart could not reach; the at-power design point (606 of
   * 627, #704) drew at 66 %. Fifth instance tonight of the inherited-by-reference class the
   * #534 sweep named (#557, #556, #561, #676).
   *
   * ⚠ 627 IS NOT TYPED HERE EITHER, AND THAT IS THE WHOLE POINT *(OWNER RULING, 2026-09-11:
   * "All as recommended")* — hard-coding the new number is exactly how the old one got here.
   * `pwr2_engine.js`'s own BANK() accessor is a function for this reason, and says so: "a
   * consumer that captures it at load cannot follow a change."
   *
   * THE SOURCE IS THE SNAPSHOT'S OWN ROD GROUP. Both engines publish `max_steps` inside every
   * `control_state.rod_groups[]` record (pwr2_shell.js via bankSteps(), pwr_engine.js's
   * getControlState), so the scale travels WITH the data: a replayed recording is drawn on the
   * scale of the engine that produced it rather than on whatever happens to be loaded now, and
   * the lane needs no knowledge of which plant it is looking at. Two fallbacks for a render
   * before the first snapshot, both still LIVE reads of a published table — the pwr2 kinetics
   * object, then the retired engine's config. The last-ditch 912 is the only unpublished number
   * here and it fires only when no plant module loaded at all; it is the larger of the two
   * banks, and holdRange's clamp is careful never to let a declared range beat the data, so an
   * over-wide lane wastes height where it cannot hide a trace. */
  function bankScale(s, groupId) {
    var g = rodGrp(s && s.control_state, groupId), n = g && g.max_steps;
    /* typeof FIRST: isFinite(null) is TRUE, and a JSON round trip writes a dead channel out as
     * null — the #555 trap, which lands a plausible zero on every guard that asks isFinite. */
    if (typeof n === 'number' && isFinite(n) && n > 0) return n;
    var k = RD && RD.pwr2 && RD.pwr2.kinetics && RD.pwr2.kinetics.RODS;
    if (k && typeof k.max_steps === 'number' && k.max_steps > 0) return k.max_steps;
    var c = RD && RD.PWR_CONFIG && RD.PWR_CONFIG.rods;
    if (c && typeof c.max_steps === 'number' && c.max_steps > 0) return c.max_steps;
    return 912;
  }
  /* A SERIES' DECLARED RANGE, RESOLVED. `range` is normally the authored [lo, hi] pair; a lane
   * whose full scale is a PLANT PARAMETER authors a function instead, called per render against
   * the live snapshot — the same layering as the vital-few gauges' `autorange` over a static
   * min/max, and the same idiom as pzrGaugeCautionLo / pzrGaugeCautionHi / tavgGaugeCautionLo.
   * EVERY consumer of `.range` goes through here: reading `ser.range[0]` directly is what makes
   * a function form silently produce `undefined` instead of an error. (logSer is the one
   * deliberate exception — see its own note.) */
  function serRange(ser) {
    var r = ser && ser.range;
    return (typeof r === 'function') ? r(latest) : r;
  }

  // ====================================================================== engines
  // Selector key → plant + design_version + default initial state, plus the
  // display copy for the Plant & Mission window's plant cards.
  // `soon: true` = the physics engine is complete but the M8 board / M4 control surface is not
  // extended to it yet. IT RENDERS NOWHERE SINCE #688 deleted the plant column (2026-09-09), and
  // nor do `sub` / `desc`; they are kept as the plants' own data, not as a live flag. The
  // ?engine= dev override still reaches those plants deliberately.
  //
  // WHICH CONSTRUCTORS ACTUALLY LOADED — measured, never declared: the RBMK/BWR scripts are not
  // in ui/shell.html (#514), so an ?engine= override can name a plant this page does not carry.
  // Deliberately a function, not a snapshot: it is called after all <script>s have run.
  function ctorPresent(key) {
    switch (key) {
      case 'pwr2':      return !!(RD.pwr2 && RD.pwr2.shell);
      case 'rbmk_pre':
      case 'rbmk_post': return !!RD.RBMKEngine;
      case 'bwr':       return !!RD.BWREngine;
      default:          return false;
    }
  }
  var ENGINES = {
    // 50 % power, not full *(OWNER, 2026-08-08: "the plant should start with the 50% power
    // preset")* — there is somewhere to go in both directions from it. `ui.initState` above
    // carries the same value for the first render.
    // THE PWR, since 2026-08-26 *(OWNER RULING, 2026-08-26: "Flip now, track the gaps")* —
    // what every site link opens and what ?engine= defaults to.
    // plant:'pwr' ON PURPOSE — the whole UI (profiles, PD tables, the seven ui.plant==='pwr'
    // branches) treats this as the PWR board it is; only the ENGINE differs, carried by
    // `engine:` and resolved at every selectPlant/reset call via engId(). The key stays
    // 'pwr2' as well: it is the service plant_id, the save schema ('pwr2-1.0') and 37 gate
    // runners' name for this plant, and renaming it would buy a label and cost all of that.
    // initStates OVERRIDES the profile's list: this engine carries its OWN preset registry
    // (pwr2_engine ICS) and offering the pwr profile's presets the constructor refuses would be
    // a menu that lies.
    /* THE MENU IS FOUR OF THE FIVE ICs — Mode 4, Hot Shutdown IS NOT OFFERED *(OWNER RULING,
     * 2026-09-02: "A" — selecting "off the menu, initial condition kept for the gates" from three
     * options I put, after asking "Should we bother to include a mode 4 preset if there isn't any
     * difference from mode 5? Mode 4 and 2 are basically transition modes")*.
     *
     * MEASURED, both ICs booted and their true_state diffed (2026-09-02): 105 of 122 fields are
     * IDENTICAL, and of the 17 that differ, 12 are one fact restated — the plant is isothermal, so
     * every node reads Tavg. There is exactly ONE independent difference, temperature: 250 degF
     * (121.1 degC) against 122 degF (50.0 degC). Secondary pressure (29.9 vs 1.8 psia), boron (894
     * vs 918 ppm), subcooling (185 vs 313 degF) and source range all fall out of it. Pressure (369
     * vs 368 psi), pressurizer level (25 %) and the WHOLE LINEUP are the same — RHR aligned with
     * the heat exchanger shut, RCPs secured, accumulators isolated, the P-11 blocks taken, both
     * banks in, turbine tripped, main feed secured. Nothing the player can DO differs.
     *
     * AND THE PRESET'S REASON WAS SPENT. #507 wave 10 built it saying so verbatim: "deliberately
     * NOT Mode 5: Layer 0's property floor is 0.1 MPa, whose saturation temperature is 211 degF,
     * so a secondary at or below Mode 5's 200 degF boundary is UNREPRESENTABLE." #524 moved that
     * floor and Mode 5 landed 2026-08-31; the Mode 4 entry survived because nobody re-asked.
     *
     * The list that remains is the HOLD states, which is what a preset is for — transitions are
     * produced by operating (the #468 produced-vs-preset rule in the ICS header, and why there is
     * no Mode 2 entry either). It now matches the retired engine's own four-entry menu below.
     *
     * `hot_shutdown` STAYS in pwr2_engine's ICS and in the gates. It is the MORE SENSITIVE of the
     * two settled-state probes — #605's safety-injection-at-t=0 defect read -21 degF/hr there
     * against -6 degF/hr at Mode 5, because the hotter plant has more to lose — and three runners
     * boot it. Put the entry back if a cooldown leg is ever authored to START at Mode 4; today no
     * checklist does (the six pwr2 legs begin at cold_shutdown / hot_zero_power / 50_percent /
     * hot_full_power). Manuals/09's initial-condition table keeps its column and says it is
     * engine-only. */
    // freePlayOnly: the campaign/scenario/walkthrough content is authored and validated
    // against the current engine; running it silently on different physics would grade the
    // player against the wrong plant. Lifts when the scenario-compat pass runs.
    pwr2:      { plant: 'pwr', engine: 'pwr2', dv: null, init: 'hot_full_power',
                 initStates: [['hot_full_power', 'Hot Full Power (Mode 1)'],
                              ['50_percent', '50 % Power (Mode 1)'],
                              /* OWNER, 2026-09-28: "Add the power ascensions starting point to the list of
                               * starting points." — the startup's hand-off state the power-ascension
                               * walkthrough starts from; same label as the retired plant's entry. */
                              ['low_power', 'At Power — power ascension (Mode 1)'],
                              ['hot_zero_power', 'Hot Standby (Mode 3)'],
                              ['cold_shutdown', 'Cold Shutdown (Mode 5)']],
                 // Main Menu > Scenarios (#934): starts that bring their own accident. Not Free Play conditions.
                 scenarioStarts: [['three_mile_island', 'Three Mile Island',
                   'A mechanical failure and operator confusion lead to a partial meltdown in America\'s worst commercial nuclear accident.'],
                  ['davis_besse', 'Davis-Besse, 1977',
                   'Eighteen months before Three Mile Island, a relief valve sticks open at a plant in Ohio, as one would at TMI. Low power saves the core, and the warning goes unheard.']],
                 freePlayOnly: true,
                 label: 'PWR', sub: 'Pressurized Water Reactor',
                 desc: 'The SLS-100: real break locations, emergent natural circulation, the ' +
                       'TMI level deception as physics rather than script. Cold Shutdown ' +
                       '(Mode 5) to full power on integrated physics. Free Play — the guided ' +
                       'content is being re-validated on this engine.' },
    rbmk_pre:  { plant: 'rbmk', dv: 'pre_chernobyl',   init: 'full_power', soon: true,
                 label: 'RBMK pre-1986', sub: 'Chernobyl-type · original design',
                 desc: 'Graphite-moderated, positive void coefficient, graphite-tipped rods — the design that failed at Chernobyl.' },
    rbmk_post: { plant: 'rbmk', dv: 'post_chernobyl',  init: 'full_power', soon: true,
                 label: 'RBMK post-1986', sub: 'Chernobyl-type · retrofitted',
                 desc: 'The same machine after the post-accident fixes. Run the same transient here and compare the outcome.' },
    bwr:       { plant: 'bwr',  dv: null,              init: 'full_power', soon: true,
                 label: 'BWR', sub: 'Boiling Water Reactor',
                 desc: 'Boils water right in the core, steam straight to the turbine. Steam-driven safety systems — home of the Fukushima story.' },
  };

  // ---- series builders for the two repetitive channel classes ---------------------------
  // Both exist because the Indications tab lists EVERY channel the plant publishes (2026-08-08),
  // and 34 of the PWR's are status booleans whose entries would otherwise be 34 lines of the
  // same shape — the kind of block where a typo in one accessor hides for months.
  //
  // A STATUS series plots the boolean as a 0/1 STEP. That is not a novelty: laid under a
  // continuous trace it answers "when did that happen" exactly, which is the question a
  // post-transient review is actually asking, and no gauge on the board records it. The value
  // lands in the packed row through Float64Array coercion (true → 1, false → 0), and the
  // per-series auto-range draws it as a clean step between the ends of its own band.
  //   ins   the instrument key (what the board reads — an HR1 channel, so it can fail)
  //   tru   the true_state key, when the plant publishes one. Where both exist this is a
  //         genuine instrument-vs-truth pair and the chart traces whichever the mode selects,
  //         so a failed status channel separates from the plant on the plot.
  //   alarm 'on'  → emphasise while the state is TRUE  (scrammed, blackout, cavitating)
  //         'off' → emphasise while it is FALSE        (cooling available, AC available)
  //         omitted → no emphasis, which is right for most of them; a chart where every
  //         status trace is bold has no emphasis at all.
  function stat(o) {
    var s = { id: o.id, grp: o.grp, label: o.label, c: o.c, range: [0, 1],
              instr: o.ins, hint: o.hint, detail: o.detail,
              fmt: function (v) { return v > 0.5 ? o.on : o.off; } };
    if (o.ins) s.get = function (i) { return i[o.ins] ? 1 : 0; };
    if (o.tru) s.tru = function (t) { return t[o.tru] ? 1 : 0; };
    if (o.alarm === 'on') s.dHi = 1;
    if (o.alarm === 'off') s.dLo = 0;
    return s;
  }
  // A LOG-SCALE nuclear channel, plotted as its EXPONENT. Source range spans 1 to 10^6 counts
  // per second and the intermediate range spans 10^-11 to 10^-3 amps; on the chart's linear
  // axis the raw value is a flat line on the floor for all but the top decade, which is the
  // whole reason a startup is read on a log meter in the first place. Storing log10 makes one
  // decade one division — the shape an operator is trained to read — and `fmt` puts the real
  // number back on the chip, so nothing on screen is in log units the label does not admit.
  //
  // ⚠ A LOG SERIES' `range` MUST BE A STATIC ARRAY, not the live function form serRange()
  // resolves (#707). `o.range[0]` is the FLOOR a non-positive count is pinned to and it is read
  // once per sample inside the bucketing loop — resolving a function there would allocate per
  // sample in the hot path for a scale (decades of a fixed detector span) that is not a plant
  // parameter and cannot move. Nothing here needs it; the note exists so the next author knows
  // this exception was measured rather than missed.
  function logSer(o) {
    return { id: o.id, grp: o.grp, label: o.label, c: o.c, range: o.range,
             instr: o.ins, hint: o.hint, detail: o.detail,
             get: function (i) { var x = i[o.ins]; return (x > 0) ? Math.log10(x) : o.range[0]; },
             tru: o.tru ? function (t) { var x = t[o.tru]; return (x > 0) ? Math.log10(x) : o.range[0]; } : undefined,
             fmt: function (v) { return Math.pow(10, v).toExponential(1) + ' ' + o.u; } };
  }

  // ====================================================================== profiles
  // Each plant supplies: gauges (vital strip), numeric (diagram grid), series
  // (strip-chart), controls (tabbed control strip), initStates, and a scram label.
  var PROFILES = {

    // ------------------------------------------------------------------ PWR
    pwr: {
      scram: 'REACTOR SCRAM', scramShort: 'SCRAM',
      /* EVERY starting condition names its MODE *(OWNER DIRECTIVE, 2026-08-11: "In the
       * plant and mission menu show mode next to the two free play options without
       * mode.")*. Two of the four carried one and two did not, which read as though the
       * unlabelled pair were not in a mode at all. MEASURED, not assumed — the engine
       * reports plant_mode 1 for both at 100.0 % and 50.0 % power (Mode 1 is At Power,
       * i.e. above the low-power threshold, which is why two different powers share it). */
      /* `low_power` — the state the startup walkthrough hands over (bank 507/627, ~10 %) and the
       * one the power ascension is authored from (OWNER, 2026-09-08, #660 item 22: "Add an at
       * power – power ascension starting condition."). */
      initStates: [['hot_full_power', 'Hot Full Power (Mode 1)'], ['50_percent', '50 % Power (Mode 1)'], ['low_power', 'At Power — power ascension (Mode 1)'], ['hot_zero_power', 'Hot Standby (Mode 3)'], ['cold_shutdown', 'Cold Shutdown (Mode 5)']],
      /* THE DEFAULT SET TEACHES A COUPLING (#440, spec §8). It was Power / Tavg / Pressure /
       * SG Level — four independent state variables that demonstrate nothing between them
       * and duplicate the vital gauge row above the board.
       *
       * Turbine Load, Reactor Power, Tavg teaches the plant's most counterintuitive
       * behaviour: THE REACTOR FOLLOWS THE TURBINE. Newcomers assume the reverse. Load
       * steps, power climbs after it, and Tavg dips in between as moderator feedback does
       * the work. Turbine load is not on the gauge row, so nothing is duplicated, and
       * changing load is among the most likely first actions in free play at 50 %.
       *
       * `mwe` IS the turbine-load channel here — there is no separate series for it
       * (OWNER SELECTION 2026-08-10, from the options presented: "mwe = Turbine Load"). */
      defaultSeries: { mwe: true, power: true, tavg: true },
      // `instr` names the snapshot instrument the gauge reads — the key into the
      // generated manual reference (RD.MANUAL indications) that the inspection
      // block quotes range, lag and driven alarms from (#96).
      gauges: [
        { id: 'power',   label: 'Reactor Power', lead: true, instr: 'power_range', raw: function (s) { return s.instruments.power_range; }, units: '%', min: 0, max: 120, caution: 108, danger: 115, dp: 1 },
        { id: 'press',   label: 'Primary Pressure', instr: 'primary_pressure', raw: function (s) { return s.instruments.primary_pressure; }, dim: 'pressure', min: 0, max: 20.7, caution: 15.86, danger: 16.2, dp: 0 },
        /* caution_lo 278 (°C, the LO TAVG / P-12 annunciator's own absolute setpoint) is the
         * FALLBACK, not the edge — see tavgGaugeCautionLo (#703): on a plant publishing a
         * sliding Tavg program the caution follows it, program - 20 °F, because a plant running
         * cold at power otherwise had no vital-few cue at all until the reactor tripped. */
        { id: 'tavg',    label: 'Avg Coolant Temp (Tavg)', instr: 'tavg', raw: function (s) { return s.instruments.tavg; }, dim: 'temp', min: 250, max: 343, caution: 312, danger: 335, caution_lo: 278, dp: 0,
          // Auto-ranging: the operating band [250-343] when hot; a wide LOW-RANGE scale
          // [30-260] when cold (Mode 5 / heatup-cooldown) so one gauge covers both. 8°C
          // hysteresis around the operating minimum avoids flicker while crossing.
          autorange: function (raw, s) {
            if (this._wide == null) this._wide = raw < 246;
            this._wide = raw < (this._wide ? 254 : 246);
            return this._wide
              ? { min: 30, max: 260, caution: null, danger: null, caution_lo: null, danger_lo: null, label: 'Avg Coolant Temp (Tavg) · LOW RANGE' }
              : { min: 250, max: 343, caution: 312, danger: 335, caution_lo: tavgGaugeCautionLo(s, 278), label: 'Avg Coolant Temp (Tavg)' };
          } },
        /* caution_lo 25 is the FALLBACK, not the edge — see pzrGaugeCautionLo (#676): on a plant
         * that publishes a level program the caution follows it, because 25 % IS the program in
         * Modes 3/4/5 and this gauge sat latched in caution there 100 % of the time. `caution`
         * (high) is the same construction pointing the other way — see pzrGaugeCautionHi (#706);
         * 75 is the plant's own absolute PZR LVL HI and is likewise the FALLBACK, not the edge. */
        { id: 'pzr',     label: 'Pressurizer Level (PZR)', instr: 'pzr_level', raw: function (s) { return s.instruments.pzr_level; }, units: '%', min: 0, max: 100, caution: 75, caution_lo: 25, danger_lo: 12, dp: 0,
          autorange: function (raw, s) { return { caution: pzrGaugeCautionHi(s, 75), caution_lo: pzrGaugeCautionLo(s, 25) }; } },
        { id: 'sg',      label: 'Steam Generator Level (SG)', instr: 'sg_level', raw: function (s) { return s.instruments.sg_level; }, units: '%', min: 0, max: 100, caution_lo: 30, danger_lo: 12, dp: 0 },
        { id: 'subcool', label: 'Subcooling Margin', instr: 'subcooling_margin', raw: function (s) { return s.instruments.subcooling_margin; }, dim: 'tempdiff', min: -28, max: 83, caution_lo: 11, danger_lo: 0, dp: 0 },
      ],
      // `get` reads the INSTRUMENT (lag + noise + injectable sensor failures); `tru`
      // reads the same quantity from true_state. The chart picks between them per
      // chartSource() — physics in Learning, instruments in Realistic, so the
      // PWR-E20/E21/E22 sensor-failure drills still bite where the manual says they do.
      //
      // THREE KINDS OF SERIES, and the accessors are what distinguish them — there is no
      // "kind" flag, because the accessor set already says everything:
      //   get + tru   an instrumented quantity. Realistic traces the channel, Learning
      //               traces the physics, and a failed transmitter separates them.
      //   tru only    a quantity with NO instrument on this plant (decay heat, xenon,
      //               voiding, the loop pressure split, core damage). `seriesVal` falls
      //               back to truth in BOTH modes for these, because there is nothing
      //               else to show — the alternative was a blank trace in Realistic.
      //   ctl only    a COMMANDED position (rod steps, heater, spray, dump, setpoints).
      //               Not an instrument and not physics: it is what the operator asked
      //               for, identical in both modes *(OWNER, 2026-08-03: "add rod steps
      //               and other controls like pzr heater, spray, etc. to the graph
      //               list")*. These are the inputs; everything above them is the
      //               response, and being able to overlay the two is the point.
      //
      // `grp` GROUPS the checklist and the order below IS the display order *(OWNER,
      // 2026-08-03: "organize the graph list in an intelligent order and group them in
      // groups")*. The order is the ENERGY PATH, the same spine the Physics tab uses:
      // neutrons → core damage → primary coolant → the loop pressure split → steam and
      // feed → turbine and output → and finally the controls that drive all of it.
      series: [
        // ---------------------------------------------------------------- reactor core
        { id: 'power',    instr: 'power_range', grp: 'Reactor core', label: 'Power %',  c: '#6a90b0', get: function (i) { return i.power_range; }, tru: function (t) { return t.power_pct; }, range: [0, 120], minSpan: 2, dHi: 115, fmt: function (v) { return v.toFixed(0) + '%'; } },
        { id: 'sur',      instr: 'startup_rate', grp: 'Reactor core', label: 'Startup Rate', c: '#c0913e', get: function (i) { return i.startup_rate; }, tru: function (t) { return t.startup_rate_dpm; }, range: [-2, 3], fmt: function (v) { return v.toFixed(1) + ' DPM'; } },
        // Net reactivity has no instrument — the board shows it as a true-state teaching
        // quantity, and this is the same number over time.
        { id: 'rho',      grp: 'Reactor core', label: 'Reactivity', c: '#d08fc0', tru: function (t) { return t.reactivity_pcm; }, range: [-500, 500], fmt: function (v) { return v.toFixed(0) + ' pcm'; } },
        // Xenon has no instrument at all — true state in both modes, which `seriesTruth`
        // already delivers for any series with `tru` and no `get`. It used to declare a `get`
        // reading `i.xenon_pct_eq`, a key no instrument publishes, with `chartSample` copying
        // the true value into the instruments dict per sample to feed it. That was a
        // no-instrument series wearing a channel's clothes, and the Indications tab is what
        // exposed it: the row listed itself as something the plant reads and rendered an
        // em-dash, because outside chartSample's private copy the key does not exist.
        { id: 'xenon',    grp: 'Reactor core', label: 'Xenon',    c: '#b05a8a', tru: function (t) { return t.xenon_pct_eq; }, range: [0, 250], fmt: function (v) { return v.toFixed(0) + '% eq'; } },
        // Boron trend (RCS boron reading). Re-added as a plottable graph option
        // 2026-07-24 (owner request); the board itself still shows boron via the
        // chemistry SAMPLE mechanic, not a live boronometer.
        { id: 'boron',    instr: 'boron_analyzer', grp: 'Reactor core', label: 'Boron',    c: '#9a7ab8', get: function (i) { return i.boron_analyzer; }, tru: function (t) { return t.boron_ppm; }, range: [0, 1400], fmt: function (v) { return v.toFixed(0) + ' ppm'; } },
        // The BORON card's target box (#938), the control layer's setpoint rather than a plant
        // reading. `scaleOf` draws it on Boron's axis, so the two lanes read against each other.
        { id: 'boron_sp', setting: true, scaleOf: 'boron', grp: 'Reactor core', label: 'Boron Target', c: '#c0a8d8', ctl: function (c, sp) { return sp ? sp.boron_conc : null; }, range: [0, 1400], fmt: function (v) { return v.toFixed(0) + ' ppm'; }, hint: 'the boron concentration set on the BORON card.', detail: 'Plot it with Boron and both lanes use one scale, so the gap between the setting and the coolant is on the chart. Turning BORON ON sets it to the boron already in the coolant. With BORON OFF it keeps the last number set and nothing is dosed.' },
        { id: 'fuel_temp',grp: 'Reactor core', label: 'Fuel Temp (Doppler)', c: '#c07850', tru: function (t) { return t.fuel_temp_c; }, range: [200, 1300], fmt: function (v) { return conv(v, 'temp').toFixed(0) + unit('temp'); } },
        { id: 'decay',    grp: 'Reactor core', label: 'Decay Heat', c: '#a08850', tru: function (t) { return t.decay_heat_pct; }, range: [0, 8], fmt: function (v) { return v.toFixed(2) + '%'; } },
        // TOTAL core heat, not fission — the two are equal by construction at steady
        // power and diverge completely after a scram (#315). Plotting it against `power`
        // is the clearest way to see that.
        { id: 'core_heat',grp: 'Reactor core', label: 'Total Core Heat', c: '#8a7040', tru: function (t) { return t.core_heat_pct; }, range: [0, 120], fmt: function (v) { return v.toFixed(1) + '%'; } },
        // Startup nuclear instrumentation — the two log channels that cover the nine decades
        // below the power range, plus the detector's own energization state (a de-energized
        // source-range detector reads the range floor, which looks exactly like a shut-down
        // core; that is the point of having the status beside the count).
        logSer({ id: 'sr_cps', grp: 'Reactor core', label: 'Source Range', c: '#7ac0a8', ins: 'source_range', tru: 'sr_counts_cps', range: [0, 6], u: 'cps' }),
        logSer({ id: 'ir_amps',grp: 'Reactor core', label: 'Intermediate Range', c: '#60a890', ins: 'intermediate_range', tru: 'ir_amps', range: [-11, -2.7], u: 'A' }),
        stat({ id: 'sr_on',   grp: 'Reactor core', label: 'SR Detector Energized', c: '#4a9078', ins: 'sr_energized', tru: 'sr_energized', on: 'on', off: 'OFF', hint: 'whether the source-range detector is powered up.', detail: 'The startup counter is only energized at low power — it is withdrawn or blocked above the intermediate range so the detector is not destroyed by flux it was never built for. That means a de-energized detector reads the bottom of its range, which looks exactly like a shut-down core. Check this before believing a very low count rate.' }),
        // Chemistry. `boron` above is the analyzer trend; this is the discrete SAMPLE the
        // board's chemistry mechanic returns, which is what an operator actually acts on.
        { id: 'boron_smp',instr: 'boron_sample', grp: 'Reactor core', label: 'Boron Sample', c: '#8868a8', get: function (i) { return i.boron_sample; }, range: [0, 2500], fmt: function (v) { return v.toFixed(0) + ' ppm'; }, hint: 'the boron concentration returned by the last chemistry sample, in parts per million.', detail: 'The number the operator actually acts on. Boron is the slow, plant-wide reactivity control: it holds down the excess reactivity of fresh fuel so the rods can stay nearly withdrawn and available. Adding boron is negative reactivity, adding pure water is positive, and both take minutes to hours to work through the volume control system.' },
        stat({ id: 'boron_pend', grp: 'Reactor core', label: 'Boron Sample Pending', c: '#6a5490', ins: 'boron_sample_pending', on: 'PENDING', off: 'idle', hint: 'whether a boron sample has been drawn and is still being analysed.', detail: 'Boron concentration is not a live instrument on this plant, it is a chemistry sample: you request one, it takes time in the lab, and the number you get is how the plant was when the sample was drawn. PENDING means the figure beside it is the PREVIOUS result. Boration and dilution are slow, so a stale sample is usually close — but not during an active dilution.' }),
        { id: 'boron_seq',instr: 'boron_sample_seq', grp: 'Reactor core', label: 'Boron Sample Count', c: '#584878', get: function (i) { return i.boron_sample_seq; }, range: [0, 50], fmt: function (v) { return v.toFixed(0); }, hint: 'how many chemistry samples have been drawn this run.', detail: 'A counter, not a plant quantity — it exists so a new result can be told from a repeat of the old one. Useful mainly as a trace: a flat count during a boration means you are reading a number the plant has moved past.' },
        // Reactor state.
        stat({ id: 'scrammed', grp: 'Reactor core', label: 'Reactor Scrammed', c: '#d04a4a', ins: 'rps_scrammed', tru: 'scrammed', on: 'SCRAM', off: 'no', alarm: 'on', hint: 'whether the reactor protection system has tripped the rods in.', detail: 'The trip breakers are open and every control rod has been released to gravity. Fission power collapses in seconds; decay heat does not, which is why the plant still needs a heat sink afterwards and why "scrammed" is the beginning of a transient rather than the end of one. It latches until the operator resets it.' }),
        stat({ id: 'rods_in',  grp: 'Reactor core', label: 'Rods Fully Inserted', c: '#a05858', ins: 'rods_fully_in', on: 'IN', off: 'no', hint: 'whether every rod bank has reached the bottom of its travel.', detail: 'Distinct from the scram signal beside it: the signal says the rods were RELEASED, this says they arrived. A rod that hangs up on its way in leaves reactivity in the core that the trip was counting on removing, so the two disagreeing is a serious condition rather than a timing artefact.' }),
        stat({ id: 'ctl_bank_in', grp: 'Reactor core', label: 'Control Bank Fully Inserted', c: '#a07058', ins: 'control_bank_in', on: 'IN', off: 'no', hint: 'whether the control bank alone is on the bottom (the shutdown bank may be parked out).', detail: 'With the source range energized, this is what arms HI FLUX AT SHUTDOWN and what the board reads as "reactor shut down" for the boron and startup-rate colours (#904). Withdrawing the control bank turns the alarm off, the way a real crew blocks it at the source-range drawers before a startup.' }),
        { id: 'plant_mode',instr: 'plant_mode', grp: 'Reactor core', label: 'Plant Mode', c: '#788ca0', get: function (i) { return i.plant_mode; }, tru: function (t) { return t.plant_mode; }, range: [1, 6], fmt: function (v) { return 'Mode ' + v.toFixed(0); }, hint: 'the commercial operating mode the plant is currently in, 1 through 5.', detail: 'Mode 1 is at power, Mode 2 startup, Mode 3 hot standby, Mode 4 hot shutdown and Mode 5 cold shutdown. The mode sets which Technical Specifications apply, which equipment must be available and which procedures are legal — it is the plant\'s legal state as much as its physical one, and most procedures are written to move it deliberately from one to the next.' },

        // ---------------------------------------------------------------- core damage
        // Core exit before the cladding, matching the Physics tab: it is first in the damage
        // chain and the only one of these with an instrument (the post-TMI channel).
        { id: 'core_exit',instr: 'core_exit_temp', grp: 'Core damage', label: 'Core Exit Temp', c: '#e09060', get: function (i) { return i.core_exit_temp; }, tru: function (t) { return t.t_core_exit_c; }, range: [93, 982], dHi: 371, fmt: function (v) { return conv(v, 'temp').toFixed(0) + unit('temp'); } },
        { id: 'clad_temp',grp: 'Core damage', label: 'Peak Clad Temp', c: '#d05a3e', tru: function (t) { return t.clad_temp_c; }, range: [200, 1400], dHi: 1200, fmt: function (v) { return conv(v, 'temp').toFixed(0) + unit('temp'); } },
        { id: 'core_void',grp: 'Core damage', label: 'Core Void', c: '#8fb0d0', tru: function (t) { return t.core_void_fraction * 100; }, range: [0, 100], fmt: function (v) { return v.toFixed(1) + '%'; } },
        { id: 'uncovered',grp: 'Core damage', label: 'Core Uncovered', c: '#c04a6a', tru: function (t) { return t.core_uncovered_frac * 100; }, range: [0, 100], dHi: 1, fmt: function (v) { return v.toFixed(0) + '%'; } },
        /* #520 — HOW DRY, and it exists because `uncovered` above SATURATES. Core void clips
         * at 1, so once the core is fully steam-filled every field in this group is a constant:
         * measured on an unmitigated 5 cm2 break, uncovery pins at 100 % at 580 s and reports the
         * same number for the next 1,220 s while the core dries 0 -> 131 degC. pwr2-only — on the
         * old engine `tru` returns undefined and the row reads a dash, which seriesLive swallows. */
        { id: 'core_sh', grp: 'Core damage', label: 'Core Superheat', c: '#e0a040', tru: function (t) { return t.core_superheat_c; }, range: [0, 200], dHi: 1, fmt: function (v) { return conv(v, 'tempdiff').toFixed(0) + ' ' + unit('tempdiff'); } },
        { id: 'zirc',     grp: 'Core damage', label: 'Zr Oxidation Heat', c: '#e07030', tru: function (t) { return t.zirc_heat_pct; }, range: [0, 5], dHi: 0.01, fmt: function (v) { return v.toFixed(2) + '%'; } },

        // ---------------------------------------------------------------- primary coolant
        { id: 'tavg',     instr: 'tavg', grp: 'Primary coolant', label: 'Tavg',     c: '#b07830', get: function (i) { return i.tavg; }, tru: function (t) { return t.tavg_c; }, range: [270, 330], dHi: 335, fmt: function (v) { return conv(v, 'temp').toFixed(0) + unit('temp'); } },
        // #818: the Tavg program (Tref, off turbine load) and indicated Tavg's deviation from it —
        // the number manual rod control is about, shown as ΔREF on the ROD CONTROL card.
        { id: 'tref',     instr: 'tref', grp: 'Primary coolant', label: 'Tref (Tavg program)', c: '#8a7a50', hint: 'the average coolant temperature the plant is programmed to hold at the present turbine load', get: function (i) { return i.tref; }, tru: function (t) { return t.tref_c; }, range: [270, 330], fmt: function (v) { return conv(v, 'temp').toFixed(0) + unit('temp'); } },
        { id: 'tavg_tref_dev', instr: 'tavg_tref_dev', grp: 'Primary coolant', label: 'Tavg − Tref', c: '#d09a40', hint: 'how far indicated average coolant temperature sits above (+) or below (−) its program; the ROD CONTROL card shows it as ΔREF', get: function (i) { return i.tavg_tref_dev; }, tru: function (t) { return (t.tavg_c != null && t.tref_c != null) ? t.tavg_c - t.tref_c : null; }, range: [-10, 10], fmt: function (v) { return (v >= 0 ? '+' : '') + conv(v, 'tempdiff').toFixed(1) + unit('tempdiff'); } },
        { id: 'thot',     instr: 'thot', grp: 'Primary coolant', label: 'Hot Leg',  c: '#c0563e', get: function (i) { return i.thot; }, tru: function (t) { return t.thot_c; }, range: [270, 335], fmt: function (v) { return conv(v, 'temp').toFixed(0) + unit('temp'); } },
        { id: 'tcold',    instr: 'tcold', grp: 'Primary coolant', label: 'Cold Leg', c: '#4a86c0', get: function (i) { return i.tcold; }, tru: function (t) { return t.tcold_c; }, range: [260, 320], fmt: function (v) { return conv(v, 'temp').toFixed(0) + unit('temp'); } },
        // Loop ΔT. INSTRUMENTED (both legs are), so it keeps a `get` — and #315 is
        // exactly why it is worth plotting: the indicated split put the cold leg above
        // the hot leg in 48.3 % of post-trip samples before that fix.
        { id: 'loop_dt',  grp: 'Primary coolant', label: 'Loop ΔT',  c: '#9a6ab0', get: function (i) { return i.thot - i.tcold; }, tru: function (t) { return t.thot_c - t.tcold_c; }, range: [0, 45], fmt: function (v) { return conv(v, 'tempdiff').toFixed(1) + unit('tempdiff'); }, hint: 'the temperature the coolant picks up crossing the core, hot leg minus cold leg.', detail: 'For a fixed flow this is directly proportional to core power, which is why it is the input to the Overtemperature and Overpower Delta-T trips. It runs about 59 degrees Fahrenheit (33 Celsius) at full power and near zero on a shut-down plant with the pumps running. Lose flow and it OPENS even though power has not changed, which is the whole reason those trips watch it.' },
        { id: 'pressure', instr: 'primary_pressure', grp: 'Primary coolant', label: 'Pressure', c: '#507048', get: function (i) { return i.primary_pressure; }, tru: function (t) { return t.pressure_mpa; }, range: [10, 17], dHi: 16.2, fmt: function (v) { return conv(v, 'pressure').toFixed(0) + ' ' + unit('pressure'); } },
        { id: 'subcool',  instr: 'subcooling_margin', grp: 'Primary coolant', label: 'Subcool',  c: '#707060', get: function (i) { return i.subcooling_margin; }, tru: function (t) { return t.subcooling_c; }, range: [-10, 60], dLo: 0, fmt: function (v) { return conv(v, 'tempdiff').toFixed(0) + unit('tempdiff'); } },
        { id: 'pzr_level',instr: 'pzr_level', grp: 'Primary coolant', label: 'PZR Level',c: '#507878', get: function (i) { return i.pzr_level; }, tru: function (t) { return t.pzr_level_pct; }, range: [0, 100], dLo: 12, fmt: function (v) { return v.toFixed(0) + '%'; } },
        // RCS loop flow (#247). The PWR was the only plant with no flow trend at all —
        // RBMK has Channel Flow and BWR has Recirc Flow — which is what an unbuilt
        // instrument looks like from the UI side. dLo marks the low-flow trip setpoint.
        { id: 'rcs_flow', instr: 'rcs_flow', grp: 'Primary coolant', label: 'RCS Flow', c: '#5a8a9a', get: function (i) { return i.rcs_flow; }, tru: function (t) { return t.pump_flow_pct; }, range: [0, 120], dLo: 90, fmt: function (v) { return v.toFixed(0) + '%'; } },
        { id: 'inventory',grp: 'Primary coolant', label: 'RCS Inventory', c: '#4a9a70', tru: function (t) { return t.core_inventory_pct; }, range: [0, 150], dLo: 90, fmt: function (v) { return v.toFixed(1) + '%'; } },
        { id: 'loop_void',grp: 'Primary coolant', label: 'Loop Void', c: '#7090b8', tru: function (t) { return t.primary_void_fraction * 100; }, range: [0, 100], dHi: 1, fmt: function (v) { return v.toFixed(1) + '%'; } },
        // Leak flow traces GPM, not the fraction-per-second the engine carries. The physics
        // row prints both and the chart has to agree with it *(OWNER, 2026-08-08: "it should
        // also show the real flow rate in an appropriate unit")* — a "%" axis for a break was
        // the same currency problem #408 fixed on the CVCS boxes, which plotted the real flow
        // as a flat line at 0.007 %. `dHi` is 1 gpm: the Technical Specification unidentified-
        // leakage limit, i.e. "any leak worth the name", where 0.01 % meant 45 gpm.
        // Leak flow is an INSTRUMENT PAIR — `primary_leak_flow` is a real channel and can be
        // failed, so the chart must be able to trace the reading as well as the truth.
        { id: 'leak',     instr: 'primary_leak_flow', grp: 'Primary coolant', label: 'Leak Flow', c: '#b8604a', get: function (i) { return i.primary_leak_flow * GPM_PER_FRAC; }, tru: function (t) { return t.leak_flow * GPM_PER_FRAC; }, range: [0, 2000], dHi: 1, fmt: function (v) { return conv(v, 'flow').toFixed(0) + ' ' + unit('flow'); } },
        { id: 'pzr_dev',  instr: 'pzr_level_dev', grp: 'Primary coolant', label: 'PZR Level Deviation', c: '#68a0a0', get: function (i) { return i.pzr_level_dev; }, range: [-40, 40], dLo: -10, fmt: function (v) { return sgnFix(v, 1) + '%'; } },
        stat({ id: 'rcp_run',   grp: 'Primary coolant', label: 'RCPs Running', c: '#5a9ab8', ins: 'rcp_running', tru: 'pump_running', on: 'RUN', off: 'stopped', alarm: 'off', hint: 'whether the reactor coolant pumps are turning.', detail: 'The pumps are what make full power possible: they push rated flow through the core so the coolant only picks up about 59 degrees Fahrenheit (33 Celsius) crossing it. Stop them and flow does not go to zero — buoyancy keeps a few percent circulating, enough for decay heat and nothing like enough for power. They also need alternating-current power, so a blackout takes them whether or not anyone asked.' }),
        stat({ id: 'rcp_secured',grp: 'Primary coolant', label: 'RCPs Secured', c: '#487890', ins: 'rcp_secured', on: 'SECURED', off: 'no', hint: 'whether the pumps have been deliberately secured rather than merely stopped.', detail: 'Securing is an operator action with a reason behind it — cavitation, a loss of subcooling, or a procedure step that wants natural circulation established before something else happens. The distinction from simply stopped matters because a secured pump is not coming back without a decision.' }),
        stat({ id: 'rcp_cav',   grp: 'Primary coolant', label: 'RCP Cavitating', c: '#d0704a', ins: 'rcp_cavitating', tru: 'rcp_cavitating', on: 'CAVITATING', off: 'no', alarm: 'on', hint: 'whether the pumps are passing steam bubbles instead of solid water.', detail: 'Pump suction is the lowest pressure anywhere in the primary, so it is the first place the coolant can flash. Bubbles collapsing against the impeller destroy it, flow falls off, and procedures call for tripping the pumps and going to natural circulation rather than running them to destruction. It is the earliest mechanical consequence of losing subcooling.' }),
        { id: 'pzr_node', grp: 'Primary coolant', label: 'PZR Level (off-scale)', c: '#3f9a94', tru: function (t) { return pzrNodePct(t); }, range: [0, 100], dLo: 12, fmt: function (v) { return v.toFixed(0) + '%'; } },
        { id: 'accum_vol',grp: 'Primary coolant', label: 'Accumulator Inventory', c: '#9ab060', tru: function (t) { return t.accumulator_volume_pct; }, range: [0, 105], dLo: 1, fmt: function (v) { return v.toFixed(0) + '%'; } },
        // Heatup / cooldown rate — the number the Mode 5↔1 procedures are written around
        // (the 100 °F/hr technical-specification class limit, and #310's ramped cooldown).
        // #375: the channel has an INSTRUMENT now (derived from indicated tavg, damped) —
        // `get` reads it; `tru` keeps the true-state trace for the divergence view.
        { id: 'tavg_rate',instr: 'tavg_rate', grp: 'Primary coolant', label: 'Heatup Rate', c: '#c8a050', get: function (i) { return i.tavg_rate; }, tru: function (t) { return t.tavg_rate_c_per_hr; }, range: [-60, 60], dHi: 55.6, dLo: -55.6, fmt: function (v) { return conv(v, 'tempdiff').toFixed(0) + unit('tempdiff') + '/hr'; } },

        // ---------------------------------------------------------------- loop pressure
        // There is ONE pressure instrument and it reads the hot-leg/pressurizer datum, so
        // the whole three-node split is true-state only. It is why the cold leg reaches an
        // ECCS setpoint before the gauge does, and why the pump suction cavitates first.
        { id: 'p_hot',    grp: 'Loop pressure', label: 'Hot Leg Press', c: '#88b8d8', tru: function (t) { return t.p_hotleg; }, range: [0, 18], fmt: function (v) { return conv(v, 'pressure').toFixed(0) + ' ' + unit('pressure'); } },
        { id: 'p_cold',   grp: 'Loop pressure', label: 'Cold Leg Press', c: '#6aa0c8', tru: function (t) { return t.p_coldleg; }, range: [0, 18], fmt: function (v) { return conv(v, 'pressure').toFixed(0) + ' ' + unit('pressure'); } },
        { id: 'p_suct',   grp: 'Loop pressure', label: 'Pump Suction Press', c: '#4a7090', tru: function (t) { return t.p_pumpsuction; }, range: [0, 18], fmt: function (v) { return conv(v, 'pressure').toFixed(0) + ' ' + unit('pressure'); } },
        { id: 'suct_sub', grp: 'Loop pressure', label: 'Suction Subcool', c: '#8a9070', tru: function (t) { return t.suction_subcool_c; }, range: [-10, 80], dLo: 0, fmt: function (v) { return conv(v, 'tempdiff').toFixed(0) + unit('tempdiff'); } },
        { id: 'cavit',    grp: 'Loop pressure', label: 'RCP Cavitation', c: '#d0704a', tru: function (t) { return t.rcp_cavitation_frac * 100; }, range: [0, 100], dHi: 0.01, fmt: function (v) { return v.toFixed(0) + '%'; } },

        // ---------------------------------------------------------------- protection & limits
        // The Overtemperature/Overpower ΔT limit lines and the margin to each — the trips that
        // decide whether a transient is survivable, and the only ones whose SETPOINT MOVES with
        // the plant (they are computed from Tavg and pressure, so the limit comes down to meet
        // you). Plotting a margin beside the ΔT that is eating it is the clearest thing the
        // chart can say about an overpower event, and none of these has a board readout.
        { id: 'loop_dt_pct',instr: 'loop_delta_t', grp: 'Protection & limits', label: 'Loop ΔT (% ref)', c: '#9a6ab0', get: function (i) { return i.loop_delta_t; }, range: [0, 150], fmt: function (v) { return v.toFixed(1) + '%'; } },
        { id: 'otdt_sp',  instr: 'otdt_setpoint', grp: 'Protection & limits', label: 'OTΔT Setpoint', c: '#c86868', get: function (i) { return i.otdt_setpoint; }, range: [0, 150], fmt: function (v) { return v.toFixed(1) + '%'; } },
        { id: 'otdt_mar', instr: 'otdt_margin', grp: 'Protection & limits', label: 'OTΔT Margin', c: '#e08888', get: function (i) { return i.otdt_margin; }, range: [-20, 60], dLo: 0, fmt: function (v) { return sgnFix(v, 1) + '%'; } },
        { id: 'opdt_sp',  instr: 'opdt_setpoint', grp: 'Protection & limits', label: 'OPΔT Setpoint', c: '#c89868', get: function (i) { return i.opdt_setpoint; }, range: [0, 150], fmt: function (v) { return v.toFixed(1) + '%'; } },
        { id: 'opdt_mar', instr: 'opdt_margin', grp: 'Protection & limits', label: 'OPΔT Margin', c: '#e0b088', get: function (i) { return i.opdt_margin; }, range: [-20, 60], dLo: 0, fmt: function (v) { return sgnFix(v, 1) + '%'; } },
        { id: 'rod_margin',instr: 'rod_limit_margin', grp: 'Protection & limits', label: 'Rod Limit Margin', c: '#7ac098', get: function (i) { return i.rod_limit_margin; }, range: function (s) { return [0, bankScale(s, 'control_rods')]; }, dLo: 0, fmt: function (v) { return v.toFixed(0) + ' st'; } },
        stat({ id: 'rod_limit', grp: 'Protection & limits', label: 'Rods At Limit', c: '#c0a050', ins: 'rod_at_limit', on: 'AT LIMIT', off: 'no', alarm: 'on', hint: 'whether the control bank has reached its insertion limit.', detail: 'The rod insertion limit preserves enough rod worth above the bank to shut the reactor down from any condition. Driving into it does not stop the plant working, it removes the margin that makes a trip effective — so the correct response is to borate, which brings the bank back out, rather than to keep inserting.' }),
        // The OTHER end of the same bank (#752) — a boolean trace, so the chart can show the
        // exact span the plant spent with no rod authority left. That span is the thing the
        // strip chart can say and no gauge can: MEASURED full stack, trimming rods as xenon
        // builds pins the bank at 627/627 and holds it there indefinitely while the plant
        // makes full power ~24 °F (13 °C) below its Tavg programme. CONTROL bank only
        // *(OWNER RULING, 2026-09-14: "Do not alarm or color code the shutdown bank since
        // it's used differently")*.
        stat({ id: 'rod_max_travel', grp: 'Protection & limits', label: 'Rods Fully Withdrawn', c: '#c08050', ins: 'rod_at_max_travel', on: 'FULL OUT', off: 'no', alarm: 'on', hint: 'whether the control bank has reached the top of its travel.', detail: 'The control bank at its top stop has no withdraw authority left, and this plant has one control bank with no overlap group, so there is no next bank to take over. WITHDRAW stops moving anything and boron is the only reactivity lever remaining — the response is to dilute, a dose at a time. The shutdown bank is parked fully withdrawn whenever the plant is hot, which is its normal position, so this trace follows the control bank alone.' }),

        // ---------------------------------------------------------------- pressure boundary
        // The relief path. Two of these are BOOLEAN traces and that is deliberate: a step
        // line for "the valve was open from here to here", laid under the pressure trace, is
        // the single most useful thing a strip chart can say about a TMI-shaped event, and it
        // is information no gauge on the board carries. A boolean lands in the packed row as
        // 1 or 0 (Float64Array coercion), and the per-series auto-range draws it as a clean
        // step between the top and bottom of its own band.
        // THE Three Mile Island CHANNEL, and the reason it carries both sides. `get` reads
        // `porv_indicator`, which reports the DEMAND signal sent to the valve; `tru` reads the
        // valve. On an intact plant they are the same trace. With the valve stuck they are not,
        // and because the chart picks its side by mode (physics in Teaching, instruments in
        // Realistic), plotting this in Realistic shows the operator exactly the lie TMI-2's
        // control room was shown for two hours and twenty minutes.
        // AUTHORED hint, overriding the manual's own first sentence (`measures` opens with
        // "Relief-valve indicator.", i.e. the LIGHT). The hint describes what the LANE DRAWS: in
        // Learning mode (`chartTruth`, the only mode built) that is `tru`, the valve's true
        // position, not the light (review 2026-10-15: the old hint called the lane the light).
        { id: 'porv',     instr: 'porv_indicator', grp: 'Pressure boundary', label: 'PORV Open', c: '#e08050',
          hint: 'the relief valve itself, open or shut. The relief-valve light on the board shows the commanded position, so a stuck-open valve reads OPEN here beside a CLOSED light.',
          get: function (i) { return i.porv_indicator === 'open' ? 1 : 0; }, tru: function (t) { return t.porv_open ? 1 : 0; }, range: [0, 1], dHi: 1, fmt: function (v) { return v > 0.5 ? 'OPEN' : 'shut'; } },
        // #854 LTOP: the armed state and the controller's own lift, both instrument channels
        // (pwr2_true_state.js put(); the alarm tiles read them). Charted so a cold lift can be
        // seen against PZR PRESSURE; run_inspect requires a series for every indication.
        { id: 'ltop_armed', instr: 'ltop_armed', grp: 'Pressure boundary', label: 'LTOP Armed', c: '#c0a060',
          hint: 'cold overpressure protection is armed: below 322 °F, or water-solid below it, the relief valve lifts at 410 psig.',
          get: function (i) { return i.ltop_armed ? 1 : 0; }, tru: function (t) { return t.ltop_armed ? 1 : 0; }, range: [0, 1], dHi: 1, fmt: function (v) { return v > 0.5 ? 'ARMED' : 'off'; } },
        { id: 'ltop_lift', instr: 'ltop_lift', grp: 'Pressure boundary', label: 'LTOP Lift', c: '#d07040',
          hint: 'the cold overpressure controller itself is holding the relief valve open. A valve opened by hand does not show here.',
          get: function (i) { return i.ltop_lift ? 1 : 0; }, tru: function (t) { return t.ltop_lift ? 1 : 0; }, range: [0, 1], dHi: 1, fmt: function (v) { return v > 0.5 ? 'LIFT' : 'shut'; } },
        // NO SERIES for `block_valve_open`, `porv_stuck` or `spray_stuck`, deliberately. All
        // three are true-state-only, so they are absent from the Indications list by its own
        // rule (channels and commands), and the Physics rows that own them already print
        // their state in the row text rather than binding a separate trace. Series existed
        // for them briefly and nothing could tick any of them — a packed column each, dead.
        // `run_inspect` now fails on an unreachable series so that cannot come back quietly.
        stat({ id: 'relief_act',  grp: 'Pressure boundary', label: 'PZR Safeties Lifting', c: '#d09060', ins: 'safety_relief_active', on: 'LIFTING', off: 'no', alarm: 'on', hint: 'whether the pressurizer code safety valves are open right now.', detail: 'The spring-loaded code safeties only, not the power-operated relief valve (PORV), which has its own row. They open at 2500 psi (17.24 MPa) and reseat about 2375 psi (16.375 MPa). A healthy plant, a reactor trip and a turbine trip never lift them; a water-solid pressurizer can lift them every few seconds, each lift shorter than this row can show (the PZR Safety Lifts count catches them).' }),
        // The code safeties' opening count (2026-12-11): what lets the board's SAFETY word catch a lift shorter than a frame.
        { id: 'safety_lifts', instr: 'safety_lift_count', grp: 'Pressure boundary', label: 'PZR Safety Lifts', c: '#e0a070', get: function (i) { return i.safety_lift_count; }, range: [0, 50], fmt: function (v) { return String(Math.round(v)); }, hint: 'how many times the pressurizer safety valves have lifted since the plant was loaded.', detail: 'The spring-loaded code safeties open at 2500 psi (17.24 MPa). A healthy plant, a reactor trip and a turbine trip never lift them; a water-solid pressurizer can lift them every few seconds. The SAFETY word on the board reads this count, so a lift shorter than a screen frame still shows.' },
        { id: 'tailpipe', instr: 'porv_tailpipe_temp', grp: 'Pressure boundary', label: 'PORV Tailpipe Temp', c: '#c86a4a', get: function (i) { return i.porv_tailpipe_temp; }, tru: function (t) { return t.porv_tailpipe_temp_c; }, range: [0, 250], dHi: 150, fmt: function (v) { return conv(v, 'temp').toFixed(0) + unit('temp'); } },
        { id: 'spray_flow',instr: 'pzr_spray_flow', grp: 'Pressure boundary', label: 'PZR Spray Flow', c: '#68b8e0', get: function (i) { return i.pzr_spray_flow; }, tru: function (t) { return t.spray_flow_pct; }, range: [0, 110], fmt: function (v) { return v.toFixed(0) + '%'; } },
        { id: 'sg_safety',instr: 'sg_safety_open', grp: 'Pressure boundary', label: 'SG Safeties Lifting', c: '#d8a040', get: function (i) { return i.sg_safety_open ? 1 : 0; }, tru: function (t) { return t.sg_safety_open ? 1 : 0; }, range: [0, 1], dHi: 1, fmt: function (v) { return v > 0.5 ? 'LIFT' : 'seated'; }, hint: 'whether the secondary code safety valves are lifting.', detail: 'Pure spring-loaded mechanics: no signal, no power, no operator. They lift on steam pressure alone and reseat when it falls back. Lifting is not itself a fault — it means the steam generator has nowhere else to send its heat, which is normal on a loss of heat sink and is what keeps the secondary below its design pressure. The steam goes to atmosphere, so it is an inventory loss the condenser never sees.' },
        // The two steam reliefs that are OPERATED rather than sprung: the turbine bypass to the
        // condenser, and the atmospheric dump that is the only cooldown path once the condenser
        // is gone. Instrument pairs — the `dump`/`adv` entries under Controls are the DEMAND.
        { id: 'dump_valve',instr: 'steam_dump_valve', grp: 'Pressure boundary', label: 'Steam Dump Valve', c: '#a8c060', get: function (i) { return i.steam_dump_valve; }, tru: function (t) { return t.steam_dump_valve_pct; }, range: [0, 100], fmt: function (v) { return v.toFixed(0) + '%'; } },
        { id: 'adv_valve', instr: 'adv_valve', grp: 'Pressure boundary', label: 'Atmospheric Dump (ADV)', c: '#c0b070', get: function (i) { return i.adv_valve; }, tru: function (t) { return t.adv_valve_pct; }, range: [0, 100], fmt: function (v) { return v.toFixed(0) + '%'; } },

        // ---------------------------------------------------------------- containment
        // #386. Building pressure traces in GAUGE units, like the physics row and the board —
        // the sourced setpoints are psig and an intact building must read 0, not 14.7.
        { id: 'ctmt_p',   instr: 'containment_pressure', grp: 'Containment', label: 'Containment Press', c: '#a878c0', get: function (i) { return i.containment_pressure; }, tru: function (t) { return t.containment_pressure_mpa; }, range: [0.1, 0.55], dHi: 0.3081, fmt: function (v) { return physPg(v); } },
        { id: 'prt_p',    instr: 'prt_pressure', grp: 'Pressure boundary', label: 'Relief Tank Press', c: '#b08a5a', get: function (i) { return i.prt_pressure; }, tru: function (t) { return t.prt_pressure_mpa; }, range: [-0.1034, 1.0342], dHi: 0.6895, fmt: function (v) { return ui.units === 'SI' ? (v * 1000).toFixed(0) + ' kPa g' : (v * 145.038).toFixed(1) + ' psig'; } },   // gauge on containment; disc at 100 psig
        { id: 'ctmt_t',   instr: 'containment_temp', grp: 'Containment', label: 'Containment Temp', c: '#c08890', get: function (i) { return i.containment_temp; }, tru: function (t) { return t.containment_temp_c; }, range: [20, 200], dHi: 100, fmt: function (v) { return conv(v, 'temp').toFixed(0) + unit('temp'); } },
        { id: 'ctmt_sump',instr: 'containment_sump_level', grp: 'Containment', label: 'Containment Sump', c: '#7898c0', get: function (i) { return i.containment_sump_level; }, tru: function (t) { return t.containment_sump_pct; }, range: [0, 100], dHi: 0.1, fmt: function (v) { return v.toFixed(1) + '%'; } },
        { id: 'ctmt_h2',  instr: 'ctmt_h2', grp: 'Containment', label: 'Containment H₂', c: '#d05070', get: function (i) { return i.ctmt_h2; }, tru: function (t) { return t.ctmt_h2_pct; }, range: [0, 10], dHi: 4.1, fmt: function (v) { return v.toFixed(2) + '% vol'; } },
        stat({ id: 'ctmt_spray', grp: 'Containment', label: 'Containment Spray', c: '#88a8d0', ins: 'ctmt_spray_active', tru: 'ctmt_spray_active', on: 'SPRAY', off: 'off', alarm: 'on', hint: 'whether containment spray is running.', detail: 'Sprays water into the building atmosphere to condense steam and knock pressure down, starting automatically on the high-high containment pressure signal. It is a big hammer: it works, and it floods the building floor. Running spray is unambiguous evidence that containment pressure reached the actuation point.' }),
        stat({ id: 'ctmt_fans',  grp: 'Containment', label: 'Fan Coolers (safety)', c: '#7898b0', ins: 'ctmt_fan_active', tru: 'ctmt_fan_active', on: 'SI MODE', off: 'normal', hint: 'whether the fan coolers have realigned to their safety mode.', detail: 'Four fan coolers run all the time at power and hold the building at its normal 125 °F (51.7 °C); on any safety injection signal they realign to their safety lineup and this tile reads SI MODE. In this build the realign keeps all four running, so it adds no capacity. Unlike spray they need no water and leave nothing behind, so they carry the long tail of containment heat removal after the initial pressure spike is over.' }),
        stat({ id: 'ctmt_recomb',grp: 'Containment', label: 'H₂ Recombiners', c: '#b06888', ins: 'ctmt_recomb_active', tru: 'ctmt_recomb_active', on: 'RUN', off: 'idle', hint: 'whether the hydrogen recombiners are running.', detail: 'Recombiners burn hydrogen back to water catalytically and slowly, over hours. They start automatically on rising concentration and secure themselves once it is back down. They are sized for the slow accumulation a small leak produces, not for a rapidly oxidizing core — against a real core-damage hydrogen source they cannot keep up.' }),
        stat({ id: 'ctmt_burn',  grp: 'Containment', label: 'H₂ Burn Occurred', c: '#e04060', ins: 'ctmt_h2_burned', tru: 'ctmt_h2_burned', on: 'BURNED', off: 'no', alarm: 'on', hint: 'whether a hydrogen deflagration has already happened in the building.', detail: 'Latches forever, because a burn is a one-time event: it consumes most of the hydrogen inventory in seconds and leaves a sharp pressure spike the containment is designed to survive. At Three Mile Island the spike was recorded at 9 hours 50 minutes and the operators first read it as electrical noise.' }),

        // ---------------------------------------------------------------- steam & feed
        { id: 'steam_p',  instr: 'steam_pressure', grp: 'Steam & feed', label: 'Steam P',  c: '#60789a', get: function (i) { return i.steam_pressure; }, tru: function (t) { return t.steam_pressure_mpa; }, range: [0, 10], dHi: 8.0, fmt: function (v) { return conv(v, 'pressure').toFixed(0) + ' ' + unit('pressure'); } },
        { id: 'sg_level', instr: 'sg_level', grp: 'Steam & feed', label: 'SG Level', c: '#806890', get: function (i) { return i.sg_level; }, tru: function (t) { return t.sg_level_pct; }, range: [0, 100], dLo: 12, fmt: function (v) { return v.toFixed(0) + '%'; } },
        { id: 'steam_flow',instr: 'steam_flow', grp: 'Steam & feed', label: 'Steam Flow',c: '#8a9a5a', get: function (i) { return i.steam_flow * 100; }, tru: function (t) { return t.steam_flow_normalized * 100; }, range: [0, 120], fmt: function (v) { return v.toFixed(0) + '%'; } },
        { id: 'fw_flow',  instr: 'fw_flow', grp: 'Steam & feed', label: 'Feed Flow',c: '#4a8a86', get: function (i) { return i.fw_flow * 100; }, tru: function (t) { return t.fw_flow_normalized * 100; }, range: [0, 120], fmt: function (v) { return v.toFixed(0) + '%'; } },
        // AFW Flow. The axis is [0, 120] like its two siblings above, NOT the old [0, 40]
        // (#557): 40 was sized for the retired engine's ceiling, where AFW normalizes on rated
        // FEED and full AFW is `afw_flow_frac` 0.15 = 15 % of the axis. PWR2 normalizes on AFW's
        // OWN rating, so one pump reads 33.3 % and both read 100 % — off the top of a 40 axis,
        // on the plant the site runs. One profile serves both engines (uiPlantOf folds pwr2 onto
        // pwr), so the axis has to hold the wider of the two bases; the retired engine simply
        // draws low on it, which is honest — its AFW really is a sixth of the feed it replaces.
        { id: 'afw_flow', instr: 'afw_flow', grp: 'Steam & feed', label: 'AFW Flow', c: '#5aa8a0', get: function (i) { return i.afw_flow * 100; }, tru: function (t) { return t.afw_flow_normalized * 100; }, range: [0, 120], fmt: function (v) { return v.toFixed(1) + '%'; } },
        // The SG's own mass balance: steam out (turbine + dump + safeties) minus TOTAL
        // feed (main + AFW). Positive means the level is on its way down, which is the
        // thing a level trace only tells you after it has already happened.
        { id: 'sg_bal',   grp: 'Steam & feed', label: 'Steam − Feed', c: '#b09050', tru: function (t) { return (t.steam_out_total - t.fw_flow_normalized) * 100; }, range: [-30, 30], fmt: function (v) { return v.toFixed(1) + '%'; } },
        // The heat sink's own two state variables — the whole-vessel mass ledger (#418) and
        // the saturation temperature the primary is dumping into. Neither has an instrument:
        // the level gauge is a NARROW-RANGE tap that pegs outside its band, which is why a
        // flat-lined level trace and a still-falling mass trace are both true at once.
        { id: 'sg_mass',  grp: 'Steam & feed', label: 'SG Inventory', c: '#9a78a8', tru: function (t) { return t.sg_mass_frac * 100; }, range: [0, 105], dLo: 20, fmt: function (v) { return v.toFixed(0) + '%'; } },
        { id: 'psg_dt',   grp: 'Steam & feed', label: 'Primary → SG ΔT', c: '#c07068', tru: function (t) { return t.t_sg_c == null ? null : t.tavg_c - t.t_sg_c; }, range: [0, 45], dLo: 3, fmt: function (v) { return conv(v, 'tempdiff').toFixed(1) + unit('tempdiff'); } },
        // WIDE-RANGE level and TOTAL SG draw. `sg_level` above is the narrow-range tap, which
        // pegs outside its band — during a transient the two traces are the difference between
        // "level is off the bottom of the gauge" and knowing where it actually is. `sg_steam_flow`
        // is the transmitter that sees the dump as well as the turbine, which is why it stays up
        // when `steam_flow` reads zero on an offline turbine (#206).
        { id: 'sg_wide',  instr: 'sg_level_wide', grp: 'Steam & feed', label: 'SG Level (wide range)', c: '#9080a8', get: function (i) { return i.sg_level_wide; }, tru: function (t) { return t.sg_level_wide_pct; }, range: [0, 100], dLo: 20, fmt: function (v) { return v.toFixed(0) + '%'; } },
        { id: 'sg_draw',  instr: 'sg_steam_flow', grp: 'Steam & feed', label: 'Total SG Steam Draw', c: '#a0b070', get: function (i) { return i.sg_steam_flow * 100; }, tru: function (t) { return t.steam_out_total * 100; }, range: [0, 200], fmt: function (v) { return v.toFixed(0) + '%'; } },
        { id: 'cond_flow',instr: 'condensate_flow', grp: 'Steam & feed', label: 'Condensate Flow', c: '#68a898', get: function (i) { return i.condensate_flow * 100; }, tru: function (t) { return t.condensate_flow_normalized * 100; }, range: [0, 120], fmt: function (v) { return v.toFixed(0) + '%'; } },
        stat({ id: 'msiv',      grp: 'Steam & feed', label: 'MSIV Open', c: '#8090a8', ins: 'msiv_open', tru: 'msiv_open', on: 'OPEN', off: 'SHUT', alarm: 'off', hint: 'whether the main steam isolation valve is open.', detail: 'The boundary between the steam generator and everything downstream of it. Shutting it isolates a steam line break outside containment and stops the generator being blown down through it — at the cost of the turbine, the dump valves and the condenser all at once, leaving the atmospheric dump and the code safeties as the only heat removal path.' }),
        stat({ id: 'mfw_iso',   grp: 'Steam & feed', label: 'Main Feed Isolated', c: '#a06868', ins: 'mfw_isolated', on: 'ISOLATED', off: 'no', alarm: 'on', hint: 'whether main feedwater has been isolated from the steam generator.', detail: 'Main feed is isolated automatically on a safety injection and on high steam generator level. It is the right action — cold feed into a depressurizing generator makes things worse — but it means the only water going in is auxiliary feedwater, at a small fraction of the flow, so level will fall for a while and that is expected.' }),
        stat({ id: 'cond_pump', grp: 'Steam & feed', label: 'Condensate Pump', c: '#588880', ins: 'condensate_pump_running', tru: 'condensate_pump_running', on: 'RUN', off: 'stopped', hint: 'whether the condensate pump is running.', detail: 'Condensate is the first stage of the feed path: it takes water out of the condenser hotwell and sends it toward the feed pumps. No condensate means no main feedwater however the feed pumps are lined up, which is why this reading and the feed flow beside it should be read together.' }),
        stat({ id: 'afw_act',   grp: 'Steam & feed', label: 'AFW Actuated', c: '#5ab0a8', ins: 'afw_active', tru: 'afw_active', on: 'ACTUATED', off: 'no', hint: 'whether the auxiliary feedwater system has been actuated.', detail: 'The signal, not the flow. Auxiliary feedwater is the backup water supply to the steam generators for when main feed is gone, and it actuates automatically on a reactor trip. Actuated with no flow beside it is normal: the flow control valves are held shut by the level controller until generator level falls into its band, and they open as it does. Take that controller to MANUAL and the throttle is yours — which is the real job, because unthrottled auxiliary feed overcools the primary.' }),
        stat({ id: 'afw_pump',  grp: 'Steam & feed', label: 'AFW Pump Running', c: '#48908a', ins: 'afw_pump_running', tru: 'afw_pump_running', on: 'RUN', off: 'stopped', hint: 'whether an auxiliary feedwater pump is turning.', detail: 'Distinct from the actuation signal above: this says a pump is actually running. It matters most in a blackout, where the electric pumps are gone and only steam-driven capability remains — the demand can stand while nothing is delivering.' }),
        stat({ id: 'afw_block', grp: 'Steam & feed', label: 'AFW Block Valve', c: '#3a7870', ins: 'afw_block_open', on: 'OPEN', off: 'SHUT', hint: 'whether the auxiliary feedwater block valve is open.', detail: 'The flow path downstream of the pump. A running pump against a shut block valve delivers nothing, and the two readings are separate here precisely so that combination is visible rather than hidden inside one "auxiliary feedwater OK" light.' }),
        stat({ id: 'sg_imbal',  grp: 'Steam & feed', label: 'SG Level Imbalance', c: '#b09068', ins: 'sg_imbalance_active', tru: 'sg_imbalance_active', on: 'ACTIVE', off: 'no', alarm: 'on', hint: 'whether the steam generator level control has gone out of balance.', detail: 'Flags the feed controller failing to hold level against the steam being drawn — the mismatch that precedes both an overfill and a boil-down. Read it against the steam-minus-feed row on the Physics tab, which is the number it is computed from.' }),

        // ---------------------------------------------------------------- turbine & output
        { id: 'mwe',      instr: 'mwe_output', grp: 'Turbine & output', label: 'Output MW',c: '#506880', get: function (i) { return i.mwe_output; }, tru: function (t) { return t.mwe_output; }, range: [0, 110], fmt: function (v) { return v.toFixed(0) + ' MWe'; } },
        { id: 'demand',   grp: 'Turbine & output', label: 'Steam Demand MW', c: '#7a90a8', tru: function (t) { return t.steam_demand_mwe; }, range: [0, 110], fmt: function (v) { return v.toFixed(0) + ' MWe'; } },
        { id: 'gov',      instr: 'governor_valve', grp: 'Turbine & output', label: 'Governor Valve', c: '#90a860', get: function (i) { return i.governor_valve; }, tru: function (t) { return t.governor_valve_pct; }, range: [0, 100], fmt: function (v) { return v.toFixed(0) + '%'; } },
        { id: 'rpm',      instr: 'turbine_rpm', grp: 'Turbine & output', label: 'Turbine RPM', c: '#a09070', get: function (i) { return i.turbine_rpm; }, tru: function (t) { return t.turbine_rpm; }, range: [0, 2000], fmt: function (v) { return v.toFixed(0) + ' rpm'; } },
        stat({ id: 'turb_trip', grp: 'Turbine & output', label: 'Turbine Tripped', c: '#c06850', ins: 'turbine_tripped', tru: 'turbine_tripped', on: 'TRIPPED', off: 'no', alarm: 'on', hint: 'whether the turbine has tripped.', detail: 'The stop valves have shut and steam to the turbine is gone. From full power, pressure then opens the relief valve and trips the reactor within about ten seconds. From half power the reactor keeps running, its heat going to the steam dumps and the atmospheric valves. At a real plant like this one, a turbine trip above about 50 % power trips the reactor at once.' }),
        stat({ id: 'demand_lo', grp: 'Turbine & output', label: 'Steam Demand Low', c: '#a08860', ins: 'steam_demand_low', on: 'LOW', off: 'no', hint: 'whether steam demand has fallen below the level the plant is making heat for.', detail: 'The mismatch signal behind the load-rejection response: the turbine wants less steam than the reactor is producing, so the surplus has to go somewhere — the dump valves, then the atmospheric dump, then the code safeties. It is the cue that primary temperature is about to rise unless something takes the load.' }),
        // Gross electrical over TOTAL core heat — the honest denominator (#315), not
        // fission power, or the number goes to infinity after a scram.
        { id: 'eff',      grp: 'Turbine & output', label: 'Cycle Efficiency', c: '#8a8a5a', tru: function (t) { var q = mwtOf(t.core_heat_pct); return q > 1 ? t.mwe_output / q * 100 : null; }, range: [0, 45], fmt: function (v) { return v.toFixed(1) + '%'; } },
        { id: 'vacuum',   instr: 'condenser_vacuum', grp: 'Turbine & output', label: 'Condenser Vacuum', c: '#6080a0', get: function (i) { return i.condenser_vacuum; }, tru: function (t) { return t.condenser_vacuum_kpa; }, range: [0, 100], dLo: 74.5, fmt: function (v) { return v.toFixed(1) + ' kPa'; } },

        // ---------------------------------------------------------------- support systems
        // Why the pumps stopped, and what is putting water back. `ac_avail` is a boolean
        // trace for the same reason the PORV one is: the moment power goes is the moment
        // every motor load's behaviour changes, and a step line marks it exactly.
        { id: 'ac_avail', grp: 'Support systems', label: 'AC Available', c: '#e0c060', tru: function (t) { return t.ac_available ? 1 : 0; }, range: [0, 1], dLo: 0, fmt: function (v) { return v > 0.5 ? 'available' : 'LOST'; } },
        stat({ id: 'sbo',       grp: 'Support systems', label: 'Station Blackout', c: '#e08040', ins: 'station_blackout', tru: 'station_blackout', on: 'SBO', off: 'no', alarm: 'on', hint: 'whether the plant has lost both offsite power and its emergency diesels.', detail: 'A station blackout takes every motor at once: reactor coolant pumps, main feed pumps, charging, and emergency injection. What is left is whatever runs on steam, gravity or stored pressure. It is what happened at Fukushima Daiichi, and it is the condition every passive system on the plant exists for.' }),
        { id: 'eccs_flow',grp: 'Support systems', label: 'ECCS Injection', c: '#50c090', tru: function (t) { return ((t.hpi_flow_normalized || 0) + (t.accumulator_flow_normalized || 0)) * eccsRatedGpm(); }, range: [0, 400], fmt: function (v) { return conv(v, 'flow').toFixed(0) + ' ' + unit('flow'); } },
        // The individual injection paths and the heads behind them. The merged HPI/LPI line and
        // the passive accumulators arrive at very different pressures, so the discharge-pressure
        // traces are what say WHY a path is or is not delivering.
        { id: 'hpi_flow', instr: 'hpi_flow', grp: 'Support systems', label: 'HPI/LPI Flow', c: '#48b088', get: function (i) { return i.hpi_flow * 100; }, tru: function (t) { return t.hpi_flow_normalized * 100; }, range: [0, 120], fmt: function (v) { return v.toFixed(1) + '%'; } },
        { id: 'accum_flow',instr: 'accumulator_flow', grp: 'Support systems', label: 'Accumulator Flow', c: '#88c070', get: function (i) { return i.accumulator_flow * 100; }, tru: function (t) { return t.accumulator_flow_normalized * 100; }, range: [0, 120], fmt: function (v) { return v.toFixed(1) + '%'; } },
        { id: 'hpi_dp',   instr: 'hpi_discharge_pressure', grp: 'Support systems', label: 'HPI Discharge Press', c: '#409878', get: function (i) { return i.hpi_discharge_pressure; }, tru: function (t) { return t.hpi_discharge_pressure_mpa; }, range: [0, 18], fmt: function (v) { return conv(v, 'pressure').toFixed(0) + ' ' + unit('pressure'); } },
        { id: 'afw_dp',   instr: 'afw_discharge_pressure', grp: 'Support systems', label: 'AFW Discharge Press', c: '#38887e', get: function (i) { return i.afw_discharge_pressure; }, tru: function (t) { return t.afw_discharge_pressure_mpa; }, range: [0, 12], fmt: function (v) { return conv(v, 'pressure').toFixed(0) + ' ' + unit('pressure'); } },
        stat({ id: 'hpi_on',    grp: 'Support systems', label: 'HPI Actuated', c: '#50c0a0', ins: 'hpi_active', tru: 'hpi_active', on: 'ACTUATED', off: 'no', hint: 'whether high-pressure injection has been actuated.', detail: 'The pumped emergency injection path, and the only one that works against a nearly intact primary. It actuates automatically on low pressure or on high containment pressure. Actuated does not mean delivering — at normal operating pressure the pumps can barely overcome the system, which is why the flow row beside it is the one to read.' }),
        stat({ id: 'htr_shed',  grp: 'Support systems', label: 'PZR Heaters Shed', c: '#c08850', ins: 'pzr_heaters_shed', tru: 'pzr_heaters_shed', on: 'SHED', off: 'no', alarm: 'on', hint: 'whether the pressurizer heaters have been taken off the bus by a safety injection or a loss of offsite power.', detail: 'The heaters are a large non-safety load, so a safety injection signal automatically drops them off the emergency buses to leave room for equipment that matters more. They do not come back on their own — someone has to put them back deliberately. Read this row whenever heater power sits at zero and you did not put it there: it separates a load shed, which you can undo with one button, from a low-level cutoff or a dead bus, which you cannot.' }),
        stat({ id: 'accum_disch',grp: 'Support systems', label: 'Accumulators Discharging', c: '#98c860', ins: 'accumulators_discharging', tru: 'accumulators_discharging', on: 'DISCHARGING', off: 'no', hint: 'whether the passive accumulators are dumping into the cold leg.', detail: 'The accumulators are nitrogen-pressurized tanks behind check valves: no power, no signal, no operator. They fire on their own the moment primary pressure falls below them and they empty in minutes. They fire once, so a discharging accumulator is a clock running down.' }),
        stat({ id: 'accum_valve',grp: 'Support systems', label: 'Accumulator Valve', c: '#78a850', ins: 'accum_valve_open', tru: 'accumulator_valve_open', on: 'OPEN', off: 'SHUT', hint: 'whether the accumulator isolation valve is open.', detail: 'Shut, the passive injection cannot happen at all whatever the pressure does. The valves are deliberately shut during a controlled cooldown so the tanks do not dump into a depressurizing plant that does not need them — and leaving them shut afterwards is the way that protection gets quietly lost.' }),
        stat({ id: 'rhr_on',    grp: 'Support systems', label: 'RHR Active', c: '#60a8c0', ins: 'rhr_active', tru: 'rhr_active', on: 'ACTIVE', off: 'no', hint: 'whether residual heat removal is in service.', detail: 'The low-pressure, long-term cooling path: it takes suction from the hot leg and rejects core heat through its own heat exchangers, which is what carries a shut-down plant for days. It is interlocked to pressure and cannot be placed in service until the primary is well down, so getting to it is the object of most of a cooldown.' }),
        stat({ id: 'rhr_valve', grp: 'Support systems', label: 'RHR Suction Valve', c: '#4888a0', ins: 'rhr_valve_open', tru: 'rhr_valve_open', on: 'OPEN', off: 'SHUT', hint: 'whether the residual heat removal suction valve is open.', detail: 'The interlocked valve that admits hot leg water to the low-pressure system. The interlock exists because the residual heat removal piping is not rated for full primary pressure — opening it too early is one of the ways a plant is destroyed from the control room.' }),
        /* THE ROTOR, not the valve (#699) — no `tru:`, because there is no true_state twin:
         * this is a status passthrough (`rhr_running` = valve open AND powered), the same flag
         * the engine gates the heat-exchanger duty on. It is the row that separates ALIGNED
         * from DELIVERING, which the two rows above cannot: in a blackout both of them stay
         * lit and the plant is removing nothing. */
        stat({ id: 'rhr_pumps', grp: 'Support systems', label: 'RHR Pumps', c: '#4888a0', ins: 'rhr_running', on: 'RUNNING', off: 'stopped', hint: 'whether the residual heat removal pumps are actually turning.', detail: 'RHR has no pump of its own — it is a suction alignment on the shared emergency injection train — so this is that train running on the shutdown-cooling lineup. Aligned is not the same as running: the pumps are motor loads, and a loss of AC power stops them with the suction valve still showing OPEN. That gap is the whole reason this row exists beside the valve row.' }),
        { id: 'cw_temp',  instr: 'cw_inlet_temp', grp: 'Support systems', label: 'CW Inlet Temp', c: '#7ab0b8', get: function (i) { return i.cw_inlet_temp; }, tru: function (t) { return t.cw_inlet_temp_c; }, range: [0, 45], fmt: function (v) { return conv(v, 'temp').toFixed(0) + unit('temp'); } },
        stat({ id: 'cond_avail',grp: 'Support systems', label: 'Condenser Available', c: '#6890a8', ins: 'condenser_cooling_available', tru: 'condenser_cooling_available', on: 'available', off: 'LOST', alarm: 'off', hint: 'whether the condenser can still take steam.', detail: 'The steam dump only works while the condenser can condense, which needs circulating water and vacuum. Lose either and the dump valves are useless: the secondary\'s heat has to go to atmosphere through the relief valves instead, which wastes treated water and is an inventory loss with no return.' }),

        // ---------------------------------------------------------------- controls
        // COMMANDED positions, not readings. Plotted against everything above them, these
        // are what turn a trend into a cause: rod steps beside Tavg, spray and heater
        // beside pressure, dump beside steam flow.
        { id: 'rod_steps', setting: true,grp: 'Controls', label: 'Control Rod Steps', c: '#5ac0a0', ctl: function (c) { var g = rodGrp(c, 'control_rods'); return g ? g.steps : null; }, range: function (s) { return [0, bankScale(s, 'control_rods')]; }, fmt: function (v) { return v.toFixed(0) + ' st'; }, hint: 'where the control bank is, in steps withdrawn.', detail: 'The operator\'s fast reactivity control, and the only one that acts in seconds. Withdrawing adds reactivity and raises power; inserting does the reverse. Plot it against average coolant temperature and the whole rod-control loop becomes visible — the bank chasing the temperature program rather than power directly.' },
        { id: 'sd_steps', setting: true, grp: 'Controls', label: 'Shutdown Rod Steps', c: '#3a8070', ctl: function (c) { var g = rodGrp(c, 'shutdown_rods'); return g ? g.steps : null; }, range: function (s) { return [0, bankScale(s, 'shutdown_rods')]; }, fmt: function (v) { return v.toFixed(0) + ' st'; }, hint: 'where the shutdown bank is, in steps withdrawn.', detail: 'The shutdown bank is parked fully out during power operation and exists to be dropped. Its worth is the margin that makes a trip effective, which is why it is withdrawn first during a startup and why an insertion limit on the control bank is enforced separately.' },
        { id: 'heater',   grp: 'Controls', label: 'PZR Heater', c: '#d09040', ctl: function (c) { return c.heater_power_pct; }, range: [0, 100], fmt: function (v) { return v.toFixed(0) + '%'; }, hint: 'how hard the pressurizer heaters are being driven, as a percentage.', detail: 'Heaters are the slow way UP in pressure: they boil water in the pressurizer steam space over minutes, where spray drops pressure in seconds. They also need alternating-current power, so pressure control is asymmetric in a blackout — and a safety injection or a loss of offsite power SHEDS them off the bus until you put them back — you can still spray, but you cannot heat.' },
        { id: 'spray',    grp: 'Controls', label: 'PZR Spray', c: '#50a8d0', ctl: function (c) { return c.spray_valve_pct; }, range: [0, 100], fmt: function (v) { return v.toFixed(0) + '%'; }, hint: 'how far the pressurizer spray valve has been commanded open.', detail: 'Spray is the fast way DOWN in pressure: cold leg water sprayed into the steam space condenses steam and drops pressure in seconds. It is drawn from the reactor coolant pump discharge, so on a real unit it needs a running pump and a loss of offsite power takes it away — there, you depressurize with the relief valve instead. This simulator keeps the spray working without the pumps, standing in for the auxiliary spray line it has no separate control for; that stand-in is deliberately the weaker half of the trade, giving about half the condensing duty real auxiliary spray would.' },
        { id: 'dump',     grp: 'Controls', label: 'Steam Dump', c: '#a0b850', ctl: function (c) { return c.steam_dump_pct; }, range: [0, 100], fmt: function (v) { return v.toFixed(0) + '%'; }, hint: 'how far the steam dump valves have been commanded open.', detail: 'The turbine bypass: steam routed straight to the condenser instead of the turbine. It is what lets the plant survive a load rejection without tripping, and it only works while the condenser is available. Plot it against steam pressure to see the pressure control loop working.' },
        { id: 'feed_pump',grp: 'Controls', label: 'Feed Pump Speed', c: '#40988a', ctl: function (c) { return c.feed_pump_speed_pct; }, range: [0, 120], fmt: function (v) { return v.toFixed(0) + '%'; }, hint: 'the commanded feed pump speed, as a percentage.', detail: 'The demand behind main feedwater flow. The three-element controller sets it from level, steam flow and feed flow together, which is what lets it anticipate a load change instead of chasing level after the fact. Commanded speed and delivered flow part company whenever the suction side cannot supply it.' },
        // Charging and letdown are INSTRUMENTED (both have flow indications on the CVCS
        // card), so they keep a `get` — they sit here because the operator sets them.
        // gpm = frac/s × 450,000 (the declared 7,500 gal RCS, #408 — same constant as
        // GPM_CHARGING/GPM_LETDOWN in pwr_board_wiring.js; the old ×100 "%" plotted the
        // real currency as a flat-line at 0.007 %).
        { id: 'charging', instr: 'charging_flow', grp: 'Controls', label: 'Charging Flow', c: '#7ab0d8', get: function (i) { return i.charging_flow * GPM_PER_FRAC; }, tru: function (t) { return t.charging_flow_actual * GPM_PER_FRAC; }, range: [0, 120], fmt: function (v) { return v.toFixed(0) + ' gpm'; } },
        { id: 'letdown',  instr: 'letdown_flow', grp: 'Controls', label: 'Letdown Flow', c: '#b87a90', get: function (i) { return i.letdown_flow * GPM_PER_FRAC; }, tru: function (t) { return t.letdown_flow_actual * GPM_PER_FRAC; }, range: [0, 120], fmt: function (v) { return v.toFixed(0) + ' gpm'; } },
        { id: 'seal_inj', instr: 'seal_injection_flow', grp: 'Controls', label: 'Seal Injection', c: '#8fb8c8', get: function (i) { return i.seal_injection_flow * GPM_PER_FRAC; }, tru: function (t) { return t.seal_injection_flow_actual * GPM_PER_FRAC; }, range: [0, 20], fmt: function (v) { return v.toFixed(1) + ' gpm'; }, hint: 'the water the charging pump forces into the reactor coolant pump seals, about 5 gpm (0.32 kg/s).', detail: 'It enters the primary whenever the charging supply is powered and the chemical and volume control system is not isolated, regardless of the charging demand box. It falls to zero only if that supply is lost.' },
        { id: 'load_tgt', setting: true, grp: 'Controls', label: 'Load Target MW', c: '#8898b8', ctl: function (c) { return c.load_target_mwe; }, range: [0, 110], fmt: function (v) { return v.toFixed(0) + ' MWe'; }, hint: 'the electrical output the turbine has been asked to make.', detail: 'The secondary side sets the pace on a pressurized water reactor: raise this and the extra steam draw cools the primary, average temperature falls, and the negative moderator coefficient raises reactor power on its own. The reactor follows the turbine, not the other way round.' },
        { id: 'press_sp', setting: true, grp: 'Controls', label: 'Pressure Setpoint', c: '#70a070', ctl: function (c) { return c.pressure_setpoint; }, range: [0, 18], fmt: function (v) { return conv(v, 'pressure').toFixed(0) + ' ' + unit('pressure'); }, hint: 'the pressure the pressurizer control system is holding to.', detail: 'Moving this setpoint is how a cooldown is driven: the heaters and spray chase it, so lowering it walks the plant down in a controlled way instead of letting pressure fall wherever the temperature takes it. The relief and safety valve setpoints do NOT move with it.' },
        { id: 'dump_sp', setting: true,  grp: 'Controls', label: 'Dump Setpoint', c: '#a0a860', ctl: function (c) { return c.steam_dump_setpoint; }, range: [0, 10], fmt: function (v) { return conv(v, 'pressure').toFixed(0) + ' ' + unit('pressure'); }, hint: 'the steam pressure the dump valves are controlling to.', detail: 'Lowering it opens the dump and cools the secondary, which cools the primary through the tubes — this is the steam-side half of a cooldown, and the rate limit on it is what keeps the vessel inside its 100 degree Fahrenheit per hour (55.6 Celsius per hour) heatup and cooldown limit.' },
      ],
      // ------------------------------------------------------------ Physics tab
      // TRUE plant state — HR1's sanctioned explicit diagnostic overlay, NOT a
      // second set of gauges. Every row reads true_state; nothing here drives
      // anything, and no row is an instrument.
      //
      // WHAT EARNS A ROW: the bias is toward quantities the BOARD CANNOT SHOW —
      // no instrument exists for them, or none is wired to a readout. Measured
      // against the board's own reads (the IN()/TS() calls in pwr_board_wiring.js):
      // fuel and clad temperature, decay heat, xenon, both void fractions, RCS
      // inventory, the three-node loop pressure split, suction subcooling, RCP
      // cavitation, leak flow and cycle efficiency have no board readout at all.
      // A few board-visible anchors stay where a group would otherwise be
      // incoherent (fission power, MWe out) — they are the denominators the rest
      // of the group is read against.
      //
      // ORDER IS THE ENERGY PATH: neutrons → fuel → coolant → pressure boundary →
      // heat sink and output. Read top to bottom and you have walked the plant.
      //
      // `cls` marks states that should be ZERO on a healthy plant (voiding,
      // cavitation, leakage) or that have a threshold already in the code
      // (fuel_damage_c; the 22.2/11.1 °C subcooling steps are renderSubcool's).
      // It is not a second alarm system — the alarm panel is the alarm panel.
      physics: [
        { title: 'Reactivity', rows: [
          { k: 'Net reactivity', ser: 'rho',
            hint: 'the net excess reactivity of the core, in per cent mille (pcm) — hundred-thousandths of a reactivity unit.',
            detail: 'Zero is critical: power is steady. Positive and power is climbing, negative and it is falling, and how FAST depends on how far from zero — which is what the Startup Rate readout on the board turns into decades per minute. This is a computed diagnostic, not a plant instrument; a real plant infers reactivity from rate meters and rod worth curves.',      v: function (t) { return sgnFix(t.reactivity_pcm, 0) + ' pcm'; } },
          { k: 'Fuel temp (Doppler)', ser: 'fuel_temp',
            hint: 'average fuel pellet temperature, the input to the Doppler reactivity feedback.',
            detail: 'Fuel runs far hotter than the coolant around it because the heat has to cross the pellet, the gap and the cladding to get out. As it heats, resonance absorption in uranium-238 broadens and swallows more neutrons — the Doppler effect — which is prompt negative feedback and the first thing that arrests a power excursion, acting in milliseconds, long before the moderator or the operator can.', v: function (t) { return dispT(t.fuel_temp_c); } },
          { k: 'Xenon', ser: 'xenon',
            hint: 'xenon-135 poisoning, as a percentage of its equilibrium worth at the current power.',
            detail: 'Xenon-135 is the strongest neutron absorber the core makes. It builds from iodine-135 decay and burns out under flux, so it lags power by hours: after a power reduction it PEAKS several hours later, and if it out-runs your available rod and boron worth the reactor cannot be restarted until it decays — the xenon precluded window. 100 % means it has settled at the value that power sustains.',               v: function (t) { return t.xenon_pct_eq.toFixed(0) + ' % eq'; } },
          { k: 'RCS boron', ser: 'boron',
            hint: 'boron concentration in the Reactor Coolant System (RCS), in parts per million (ppm).',
            detail: 'Boron is the slow, plant-wide reactivity control: it holds down the excess reactivity of fresh fuel so the control rods can stay nearly withdrawn and available. Adding boron (borating) is negative reactivity, adding pure water (diluting) is positive. It moves over minutes to hours through the Chemical and Volume Control System (CVCS), which is why rods, not boron, answer a transient.',           v: function (t) { return t.boron_ppm.toFixed(0) + ' ppm'; } },
        ] },
        // MEASURED, and the reason this group is split three ways: `power_pct` is
        // FISSION power alone. A few seconds into a 20 %-of-rated cold-leg LOCA it
        // read 11.0 MWt while decay heat was 21.0 MWt — a core apparently making
        // less heat than its own decay tail. `core_heat_pct` is the sum the thermal
        // paths actually burn (31.2 MWt in that same sample), and it is the honest
        // denominator for efficiency.
        { title: 'Core heat', rows: [
          { k: 'Fission power', ser: 'power',
            hint: 'heat from fission alone, in megawatts thermal (MWt).',
            detail: 'This is what the nuclear instruments read and what the reactor trip acts on — and it is NOT the total heat the core is making. The moment the rods drop, fission collapses in seconds while the decay tail keeps going, so immediately after a scram this number reads far BELOW the decay heat row underneath it. Anything treating reactor power as core thermal power is wrong from the instant of the trip.',      v: function (t) { return mwtOf(t.power_pct).toFixed(1) + ' MWt'; } },
          { k: 'Decay heat', ser: 'decay',
            hint: 'heat from the decay of fission products, as a percentage of rated and in megawatts thermal (MWt).',
            detail: 'The heat you cannot switch off. Immediately after a trip from full power it is about 6–7 % of rated, falls to a few per cent within minutes and to around 1 % after a day — but it never reaches zero, which is why a shut-down core still needs a heat sink and why losing one is a real accident rather than an inconvenience.',         v: function (t) { return t.decay_heat_pct.toFixed(2) + ' % · ' + mwtOf(t.decay_heat_pct).toFixed(1) + ' MWt'; } },
          { k: 'Total core heat', ser: 'core_heat',
            hint: 'fission plus decay heat — the heat the coolant actually has to carry away, in megawatts thermal (MWt).',
            detail: 'This is the honest denominator for cycle efficiency and the number the loop temperature split is computed from. At steady power it is equal to fission power by construction, which is exactly why the difference is invisible in normal operation and matters enormously after a trip.',    v: function (t) { return mwtOf(t.core_heat_pct).toFixed(1) + ' MWt'; } },
          { k: 'Core void (boiling)', ser: 'core_void',
            hint: 'the fraction of the core coolant channel that is steam rather than water.',
            detail: 'Zero on a healthy Pressurized Water Reactor (PWR) — the whole point of holding the primary at about 2235 pounds per square inch (psi) is to keep the coolant liquid all the way through the core. Anything above zero means the coolant is boiling where it should not, heat transfer off the fuel is degrading, and the subcooling margin has already gone.', v: function (t) { return pctOf(t.core_void_fraction, 1); }, cls: nzCls('core_void_fraction') },
        ] },
        // ------------------------------------------------------ core damage (2026-08-03)
        // Added on the owner's ask ("the physics tab should also show core damage"), and
        // split out of Core heat rather than appended to it because these four rows are a
        // CHAIN and read as one: inventory falls → the top of the core is steam-cooled →
        // zirconium oxidation adds its own heat → the peak temperature crosses a threshold
        // and the run is over. Before this the panel showed the SYMPTOM (peak clad
        // temperature) and the VERDICT (nothing — `fuel_damaged` was not on the panel at
        // all) with the mechanism in between missing entirely.
        //
        // Two of the four are new true_state (`core_uncovered_frac`, `zirc_heat_pct`) —
        // they were locals inside `stepCladding` and had no instrument, no board readout
        // and no way to be plotted. The oxidation term climbs
        // while the decay tail is FALLING, which is the whole #238 point and was invisible.
        { title: 'Core damage', rows: [
          // FIRST in the group because it is first in the CHAIN: the core exit is where
          // inadequate core cooling becomes visible, before the cladding node has moved.
          // On a covered core it equals the bulk exactly (the instrument's lag is matched
          // to `tavg` for that reason — see core_exit_temp in pwr_config), so the number
          // worth reading is the SEPARATION from Tavg, which is what this row prints.
          { k: 'Core exit temp', ser: 'core_exit',
            hint: 'coolant temperature leaving the top of the core, and how far it has separated from the loop average.',
            detail: 'The post-Three-Mile-Island inadequate-core-cooling channel — real plants were required to add it after TMI-2 precisely because the operators had no direct way to see that the core was uncovering. On a covered core it is the bulk average and the separation reads zero. Once the water level falls below the top of the fuel the steam leaving the core superheats, so this climbs away from average coolant temperature while the loop instruments still look ordinary. The separation, not the absolute number, is the cue.',
            v: function (t) {
              if (t.t_core_exit_c == null) return '—';
              var d = t.t_core_exit_c - t.tavg_c;
              return dispT(t.t_core_exit_c) + ' · ' + sgnFix(conv(d, 'tempdiff'), 0) + ' ' + unit('tempdiff') + ' vs Tavg';
            },
            cls: function (t) {
              if (t.t_core_exit_c == null) return '';
              var d = t.t_core_exit_c - t.tavg_c;
              return d > 50 ? 'q-alarm' : d > 5 ? 'q-caution' : 'q-ok';
            } },
          // MEASURED: on a covered core `stepCladding` floors the hot node at the
          // fuel temperature, so clad == fuel at power (both 693 °C / 1280 °F at
          // HFP) and sits far above the hot leg — a "clad above coolant" rule
          // cautions the whole time. The node only SEPARATES from the fuel once
          // uncovery starts (#213), which is the state worth marking; the alarm
          // step is checkDamage's own criterion, fuel_damage_c.
          { k: 'Peak clad temp', ser: 'clad_temp',
            hint: 'the hottest fuel cladding temperature in the core, at the top of the hot channel.',
            detail: 'While the core is covered the cladding sits at the fuel temperature and this tracks it. Once the water level falls below the top of the core the uncovered part is cooled by steam instead of water, the cladding separates from the fuel node and runs away upward. This is the number core damage is judged on, because damage is local before it is average.',     v: function (t) { return dispT(t.clad_temp_c); },
            cls: function (t) { return t.clad_temp_c >= fuelDamageC() ? 'q-alarm' : t.clad_temp_c > t.fuel_temp_c + 1 ? 'q-caution' : 'q-ok'; } },
          /* #520 — bound to the `core_sh` series above by `ser:`. That binding is what makes it
           * REACHABLE: run_inspect counts a true-state-only series as reachable only if a physics
           * row names it, and buildPhysIndex feeds this row's own `v()` to the Indications true
           * column. A row whose `ser` matches no series is read by nothing — #517 shipped two of
           * those and only driving the board caught them. */
          { k: 'Core superheat', ser: 'core_sh',
            hint: 'how far the core coolant is ABOVE saturation — degrees of superheat, not a temperature.',
            detail: 'Zero whenever there is any water left in the core, so it reads zero through every normal evolution and through most of a loss-of-coolant accident. Once the core is fully steam-filled, void fraction has nothing left to say — it is pinned at 100 % — and this is the only reading that still moves. It is how far past dry the core has gone, and it climbs for as long as the steam keeps heating. On the original engine it reads a dash: that model cannot express superheat at all.',
            v: function (t) {
              if (t.core_superheat_c == null) return '—';
              return physTd(t.core_superheat_c) + ' above saturation';
            },
            cls: nzCls('core_superheat_c') },
          { k: 'Core uncovered', ser: 'uncovered',
            hint: 'the fraction of the core the model treats as steam-cooled rather than water-cooled.',
            detail: 'Zero while the Reactor Coolant System (RCS) inventory keeps the core covered. Pumps running, it stays at zero even when the water is mostly steam, because moving froth still wets the fuel. Once the flow stops, the water settles and the top of the core stands in steam. It is the first link in the damage chain: uncovery, then zirconium oxidation heat, then a cladding temperature excursion.',     v: function (t) { return pctOf(t.core_uncovered_frac, 1); }, cls: nzCls('core_uncovered_frac') },
          { k: 'Zr oxidation heat', ser: 'zirc',
            hint: 'heat released by zirconium–steam oxidation of the cladding, as a percentage of rated and in megawatts thermal (MWt).',
            detail: 'Above roughly 2200 °F (1200 °C) the zirconium cladding reacts with steam, producing zirconium dioxide, hydrogen and a great deal of heat. It is the reason a damaged core ACCELERATES: the reaction rate rises with temperature while the decay tail is falling, so the core heats itself faster and faster once it starts. The hydrogen is the other product, and it is what exploded at Three Mile Island Unit 2 and at Fukushima.',  v: function (t) { return t.zirc_heat_pct.toFixed(2) + ' % · ' + mwtOf(t.zirc_heat_pct).toFixed(2) + ' MWt'; },
            cls: nzCls('zirc_heat_pct') },
          // The endpoint, and it reports MARGIN while the core is intact rather than just
          // "no". A boolean that is false for the entire run teaches nothing; the distance
          // to `fuel_damage_c` is the number that moves. Both latches are read (melt first
          // — `melted` implies `fuel_damaged`), and the criterion is checkDamage's own:
          // the max of the hot node and the bulk node, because damage is local before it
          // is average.
          { k: 'Core damage',
            hint: 'how much margin is left to fuel damage, or the damage state once it has happened.',
            detail: 'While the core is intact this reports the temperature margin from the peak node to the damage criterion, which is the number that actually moves — a boolean that reads "no" all run teaches nothing. Damage also registers with margin still showing, once 17 % of the cladding has oxidized: hours just under the limit do that. Once damage or melt latches it stays latched, because neither un-happens.', v: function (t) {
              if (t.melted) return 'CORE MELT · ' + String(t.destruction_cause || 'thermal_melt').replace(/_/g, ' ');
              var peak = t.clad_temp_c > t.fuel_temp_c ? t.clad_temp_c : t.fuel_temp_c;
              if (t.fuel_damaged) return 'FUEL DAMAGE · peak ' + dispT(peak);
              return 'intact · ' + physTd(fuelDamageC() - peak) + ' to the temperature limit';
            },
            cls: function (t) {
              if (t.melted || t.fuel_damaged) return 'q-alarm';
              var peak = t.clad_temp_c > t.fuel_temp_c ? t.clad_temp_c : t.fuel_temp_c;
              return peak > fuelDamageC() - 200 ? 'q-caution' : 'q-ok';
            } },
        ] },
        { title: 'Primary coolant', rows: [
          { k: 'Core ΔT (hot − cold)', ser: 'loop_dt',
            hint: 'the temperature rise the coolant picks up crossing the core — hot leg minus cold leg.',
            detail: 'For a fixed flow this is directly proportional to the heat the core is making, which is why it is the input to the Overtemperature and Overpower Delta-T reactor trips. It runs about 59 °F (33 °C) at full power and near zero on a shut-down plant with the pumps running. Lose flow and it OPENS even though power has not changed.',   v: function (t) { return physTd(t.thot_c - t.tcold_c); } },
          { k: 'Subcooling margin', ser: 'subcool',
            hint: 'how far the coolant is below its own boiling point at the current pressure.',
            detail: 'The single most important number on a Pressurized Water Reactor (PWR) during an accident, and the one that tells you whether you still have a solid water loop. Positive means liquid; zero means the coolant is at saturation and will flash to steam anywhere pressure dips. Emergency procedures are written around keeping it, and losing it is what turns a leak into a loss-of-coolant accident.',      v: function (t) { return physTd(t.subcooling_c) + (t.subcooling_c <= 0 ? ' · SATURATED' : ''); },
            cls: function (t) { return t.subcooling_c < 11.1 ? 'q-alarm' : t.subcooling_c < 22.2 ? 'q-caution' : 'q-ok'; } },
          { k: 'Heatup / cooldown rate', ser: 'tavg_rate',
            hint: 'the rate average coolant temperature is moving, per hour.',
            detail: 'Limited by the Reactor Pressure Vessel (RPV) itself: the thick steel wall heats and cools from the inside first, so a fast change puts the inner surface in tension against the outer. Technical Specifications cap it at 100 °F/hr (55.6 °C/hr) in each direction, and a controlled cooldown is spent holding that number, not chasing it.', v: function (t) { return sgnFix(conv(t.tavg_rate_c_per_hr, 'tempdiff'), 0) + ' ' + unit('tempdiff') + '/hr'; } },
          { k: 'RCS inventory', ser: 'inventory',
            hint: 'how much water is in the Reactor Coolant System (RCS), as a percentage of what it holds at full power.',
            detail: 'The mass balance behind everything else. Cold water is denser, so a cold plant holds about 125 % with nothing over-filled; heating it up lets that water down through letdown. So it is called full only at Hot Standby temperature and above; below 97 % it cautions at any temperature. At power a fall is a loss: the pressurizer level and then the subcooling margin follow it down. It is TRUE mass, not a gauge — there is no plant instrument that reads it, which is exactly why pressurizer level has to be inferred from and cross-checked against everything else.',          v: function (t) { return t.core_inventory_pct.toFixed(1) + ' %'; },
            /* The scale is the FULL-POWER mass on every start (#862), so a correct cold plant reads
             * 122-127 % and "97 %" there would mean a fifth of the water gone. Below 518 °F (270 °C)
             * the row never claims full: the green is dropped and the caution and alarm stay, since
             * no healthy cold plant is anywhere near them. 97 is FITTED, not sourced: a healthy Hot Standby reads 98.4. */
            cls: function (t) {
              if (t.core_inventory_pct < 90) return 'q-alarm';
              if (t.core_inventory_pct < 97) return 'q-caution';
              return t.tavg_c < 270 ? '' : 'q-ok';
            } },
          { k: 'Loop void (inventory)', ser: 'loop_void',
            hint: 'the steam fraction in the loop as a whole, outside the core channel.',
            detail: 'Zero on an intact plant. Steam in the loop breaks natural circulation, defeats the Reactor Coolant Pumps (RCPs) and makes pressurizer level lie — a voiding primary pushes water UP into the pressurizer, so level rises while the plant is losing inventory. That is the deception at the heart of the Three Mile Island accident.',  v: function (t) { return pctOf(t.primary_void_fraction, 1); }, cls: nzCls('primary_void_fraction') },
          // The flow NUMBER and the flow MODE on one line. They are the same fact and reading
          // them apart is what makes a blackout confusing: 3 % is either a dying pump or a
          // healthy natural-circulation loop, and only the mode says which.
          { k: 'RCS loop flow', ser: 'rcs_flow',
            hint: 'coolant flow through the loop as a percentage of rated, and whether it is pumped or buoyancy-driven.',
            detail: '100 % with the Reactor Coolant Pumps (RCPs) running. Stop them and it does not fall to zero: buoyancy between the hot and cold legs keeps a few per cent circulating — natural circulation — which is enough to carry decay heat to the steam generator but nothing like enough for power operation. It only works while the loop is full of liquid, so it is the first thing voiding takes away, and the mode word here is the difference between a loop that is coasting down and one that has established a standing circuit.',
            v: function (t) {
              var mode = t.pump_running ? 'FORCED' : t.natural_circulation && t.pump_flow_pct > 0.5 ? 'NATURAL CIRC' : t.pump_flow_pct > 0.5 ? 'COASTING DOWN' : 'STAGNANT';
              return t.pump_flow_pct.toFixed(0) + ' % · ' + mode;
            },
            cls: function (t) { return t.pump_running ? 'q-ok' : (t.pump_flow_pct > 0.5 ? 'q-caution' : 'q-alarm'); } },
          // The pressurizer's OWN water mass (#385). Level is what the board shows and it is
          // a geometry function of three separate terms (mass, void credit, Tavg); this is
          // the mass term alone, which is the one an inventory loss actually moves.
          { k: 'Pressurizer level (off-scale)', ser: 'pzr_node',
            hint: 'what the pressurizer level model reads before the gauge clips it to its 0–100 % span.',
            detail: 'A level gauge stops at the ends of its span, and the plant does not. Once the pressurizer goes solid the indication sits at 100 % and stays there however far past full the loop is being pushed — so the operator loses the one signal that says how hard the relief valves are about to be worked. At the other end an indication resting on 0 % says nothing about how much water a recovery has to put back before level even reappears on the gauge. On span this reads exactly what the gauge reads; the number only becomes news when the gauge has run out of scale.',
            v: function (t) {
              var p = pzrNodePct(t);
              if (p == null) return '—';
              if (p > 100) return p.toFixed(0) + ' % · SOLID, ' + (p - 100).toFixed(0) + ' pts past full';
              if (p < 0) return p.toFixed(0) + ' % · ' + (-p).toFixed(0) + ' pts below span';
              return p.toFixed(0) + ' % · on span';
            },
            cls: function (t) {
              var p = pzrNodePct(t);
              // Same low bands as the pzr_level gauge (caution_lo 25 / danger_lo 12); off
              // either end of the span is an alarm in its own right, because that is the
              // state the gauge beside it can no longer report.
              return p == null ? '' : ((p > 100 || p < 12) ? 'q-alarm' : p < 25 ? 'q-caution' : 'q-ok');
            } },
          // The passive shot, and how much of it is left. The ECCS card shows HPI flow,
          // discharge pressure and alignment; nothing anywhere shows accumulator
          // inventory, so a player who has dumped the tanks has no way to know it.
          { k: 'Accumulator inventory', ser: 'accum_vol',
            hint: 'water remaining in the passive accumulator tanks, and their nitrogen pressure.',
            detail: 'The accumulators are the passive shot: nitrogen-pressurized tanks that dump into the cold leg on their own the moment Reactor Coolant System (RCS) pressure falls below their check valves, with no power, no signal and no operator. They fire once. Once they are empty the core is on pumped Emergency Core Cooling System (ECCS) injection alone, and nothing else on the board says how much is left.',  v: function (t) { return t.accumulator_volume_pct.toFixed(0) + ' % · ' + physP(t.accumulator_pressure_mpa); },
            cls: function (t) { return t.accumulator_volume_pct < 1 ? 'q-alarm' : t.accumulator_volume_pct < 99 ? 'q-caution' : 'q-ok'; } },
        ] },
        // There are no per-node pressure GAUGES on this plant — the one
        // primary_pressure instrument reads the hot-leg/pressurizer datum. The
        // split is why the cold leg reaches an ECCS setpoint before the gauge does
        // and why the pump suction cavitates first.
        { title: 'Loop pressure', rows: [
          { k: 'Hot leg (pzr datum)', ser: 'p_hot',
            hint: 'pressure at the hot leg, where the pressurizer connects — the datum the one pressure gauge reads.',
            detail: 'The plant has a single primary pressure instrument and it reads here. Every other pressure below is computed from this one plus the pump head and the loop losses, and none of them has a gauge.',     v: function (t) { return physP(t.p_hotleg); } },
          { k: 'Cold leg (pump disch)', ser: 'p_cold',
            hint: 'pressure at the Reactor Coolant Pump (RCP) discharge, the high point of the loop.',
            detail: 'The pump adds head, so the cold leg sits above the pressurizer datum by roughly the pump differential. It matters because Emergency Core Cooling System (ECCS) injection and the accumulator check valves see THIS pressure, not the one on the gauge — so injection can start or stop at a pressure the board never displays.',   v: function (t) { return physP(t.p_coldleg); } },
          { k: 'Pump suction', ser: 'p_suct',
            hint: 'pressure at the Reactor Coolant Pump (RCP) suction, the low point of the loop.',
            detail: 'The lowest pressure anywhere in the primary, which makes it the first place the coolant can flash. If pressure falls here to the saturation pressure of the water arriving, the pump cavitates.',            v: function (t) { return physP(t.p_pumpsuction); } },
          { k: 'Suction subcooling', ser: 'suct_sub',
            hint: 'how far the water arriving at the Reactor Coolant Pump (RCP) is below boiling, at the suction pressure.',
            detail: 'The margin that actually protects the pumps, and it is always smaller than the loop subcooling margin above, because the suction is the lowest pressure in the system. It reaches zero before the bulk coolant does — the pumps are the first thing a depressurization threatens.',      v: function (t) { return physTd(t.suction_subcool_c); },
            cls: function (t) { return t.suction_subcool_c <= 0 ? 'q-alarm' : t.suction_subcool_c < 11.1 ? 'q-caution' : 'q-ok'; } },
          { k: 'RCP cavitation', ser: 'cavit',
            hint: 'how badly the Reactor Coolant Pumps (RCPs) are cavitating, as a fraction.',
            detail: 'Zero on a healthy plant. Above zero the pumps are passing steam bubbles that collapse violently against the impeller: flow falls off, the pumps are being damaged, and procedures call for tripping them and going to natural circulation rather than running them to destruction.',          v: function (t) { return pctOf(t.rcp_cavitation_frac, 0); }, cls: nzCls('rcp_cavitation_frac') },
          { k: 'Primary leak flow', ser: 'leak',
            hint: 'coolant leaving the Reactor Coolant System (RCS) through a break or a leak, as a fraction of inventory per second and as a real flow rate.',
            detail: 'Zero on an intact plant. The percentage is the fraction of the whole Reactor Coolant System (RCS) inventory leaving every second, which is the modelling currency; the gallons per minute beside it is what an operator sizes a leak against — a Technical Specification unidentified-leakage limit is 1 gpm, makeup can hold tens of gpm, and a large break is thousands. Discharge is not fixed: a break is an AREA, so flow falls as the system depressurizes, which is why a large break is violent early and slows as it empties.',
            v: function (t) { return pctOf(t.leak_flow, 2) + ' · ' + physFlow(t.leak_flow); }, cls: nzCls('leak_flow') },
        ] },
        // ------------------------------------------------ pressure boundary (2026-08-08)
        // The relief path, which is literally between Loop pressure and Containment on the
        // energy-path spine: this is the route the primary's mass takes to get there.
        //
        // It is also the tab's single biggest omission, and the reason is worth stating.
        // Everything above reads a quantity with no instrument; these rows read quantities
        // whose INSTRUMENT DISAGREES WITH THEM. `porv_indicator` reports the DEMAND signal,
        // not the valve — which is the Three Mile Island accident in one channel, and the
        // Physics tab is the sanctioned place to show what the demand light cannot (HR1).
        { title: 'Pressure boundary', rows: [
          { k: 'Pressurizer relief (PORV)', ser: 'porv',
            hint: 'what the power-operated relief valve is actually doing, as opposed to what it has been told to do.',
            detail: 'At Three Mile Island Unit 2 the relief valve stuck open and the control room indication showed it shut — because the light was wired to the SIGNAL sent to the valve, not to the valve stem. The plant drained through an open relief path for two hours and twenty minutes with the board reporting a closed valve. This row reads the valve. The block valve beside it is the operator remedy: shutting it isolates a stuck relief valve, which is what finally stopped the TMI-2 leak.',
            v: function (t) {
              var s = t.porv_open ? 'OPEN' : 'shut';
              if (t.porv_stuck) s += ' · STUCK';
              if (t.block_valve_open === false) s += ' · block valve SHUT';
              return s;
            },
            cls: function (t) { return t.porv_stuck ? 'q-alarm' : (t.porv_open ? 'q-caution' : 'q-ok'); } },
          { k: 'PORV tailpipe temp', ser: 'tailpipe',
            hint: 'temperature of the discharge line downstream of the relief valve.',
            detail: 'The unalarmed indication that reveals a stuck-open relief valve. Steam passing the seat heats the pipe on the way to the quench tank, so a hot tailpipe with the valve indicating shut means the valve is not shut. At Three Mile Island the reading was available and elevated, and it was discounted — the shift believed a leaking valve could explain it. It sits near the containment temperature on an intact plant and climbs toward the primary saturation temperature when relief is passing.',
            v: function (t) { return dispT(t.porv_tailpipe_temp_c); },
            cls: function (t) {
              if (t.porv_tailpipe_temp_c == null) return '';
              return t.porv_tailpipe_temp_c > 150 ? 'q-alarm' : t.porv_tailpipe_temp_c > 100 ? 'q-caution' : 'q-ok';
            } },
          { k: 'Pressurizer spray', ser: 'spray_flow',
            hint: 'spray valve flow, and whether the valve is stuck.',
            detail: 'Spray is the fast way DOWN in pressure: cold leg water sprayed into the steam space condenses steam and drops pressure in seconds, where the heaters take minutes to raise it. It is drawn from the reactor coolant pump discharge, so it needs a running pump to work at all — losing the pumps costs you the pressure control you are most likely to want. A stuck-open spray valve depressurizes the plant toward saturation with no leak anywhere.',
            v: function (t) {
              var f = t.spray_flow_pct == null ? 0 : t.spray_flow_pct;
              return (f < 0.05 ? '0' : f.toFixed(0)) + ' %' + (t.spray_stuck ? ' · STUCK' : '');
            },
            cls: function (t) { return t.spray_stuck ? 'q-alarm' : ((t.spray_flow_pct || 0) > 0.05 ? 'q-caution' : 'q-ok'); } },
          { k: 'Steam generator safeties', ser: 'sg_safety',
            hint: 'whether the secondary code safety valves are lifting.',
            detail: 'The last line on the steam side, and unlike the relief valve they are pure spring-loaded mechanics — no signal, no power, no operator. They lift on steam pressure alone and reseat when it falls back. Lifting is not itself a fault: it means the steam generator has nowhere else to send its heat, which is normal on a loss of heat sink and is what keeps the secondary below its design pressure. Steam leaving here goes to atmosphere, so it is an inventory loss the condenser never sees.',
            v: function (t) { return t.sg_safety_open ? 'LIFTING' : 'seated'; },
            cls: function (t) { return t.sg_safety_open ? 'q-caution' : 'q-ok'; } },
        ] },
        // Containment (#386 stage 1) — the receiving volume the break and relief
        // discharge into. Sits after Loop pressure on the energy-path spine: it is
        // where the primary's mass and energy END UP when the boundary is open.
        { title: 'Containment', rows: [
          { k: 'Containment pressure', ser: 'ctmt_p',
            hint: 'building pressure above atmospheric, in gauge units — 0 on a healthy plant.',
            detail: 'The receiving volume for a primary break or an open relief valve. Hot discharge partly flashes to steam and pressurizes the building, so rising containment pressure is the direct evidence of a high-energy line break inside it — a real plant starts safety injection on it at 3.5 pounds per square inch gauge (psig). An intact plant reads exactly 0, and a steam generator tube rupture ALSO reads 0, because that break discharges into the steam generator instead: the one leak containment cannot see.',
            v: function (t) { return physPg(t.containment_pressure_mpa); },
            cls: function (t) {
              // Thresholds from config (#386 stage 2): caution at the sourced 3.5 psig
              // SI-backup signal, alarm at the 30 psig spray/hi-hi point.
              var c = (RD.PWR_CONFIG || {}).containment || {};
              var amb = c.ambient_pressure_mpa != null ? c.ambient_pressure_mpa : 0.1013;
              var hihi = c.spray_hihi_pressure_mpa != null ? c.spray_hihi_pressure_mpa : 0.3081;
              var hi = c.si_hi_pressure_mpa != null ? c.si_hi_pressure_mpa : 0.1254;
              var p = t.containment_pressure_mpa != null ? t.containment_pressure_mpa : amb;
              return p >= hihi ? 'q-alarm' : (p >= hi ? 'q-caution' : 'q-ok');
            } },
          { k: 'Heat removal',
            hint: 'which containment heat-removal trains are running — sprays and safety-realigned fan coolers.',
            detail: 'Automatic in this build: containment spray starts on the 30 psig high-high signal (two 100 % trains at the reference plant), and the fan coolers realign to their safety mode on any safety injection. Four fan coolers also run at power and hold the building at 125 °F (51.7 °C); this tile shows only spray and the safety realign, so PASSIVE here is the healthy reading; a blackout stops both trains even with the signals standing.',
            v: function (t) {
              var s = t.ctmt_spray_active ? 'SPRAY' : null, f = t.ctmt_fan_active ? 'FANS-SI' : null;
              return s && f ? 'SPRAY + FANS-SI' : (s || f || 'PASSIVE');
            },
            cls: function (t) { return t.ctmt_spray_active ? 'q-alarm' : (t.ctmt_fan_active ? 'q-caution' : 'q-ok'); } },
          { k: 'Containment temperature', ser: 'ctmt_t',
            hint: 'atmosphere temperature inside the building.',
            detail: 'Rides the steam content: a steam and air mixture sits at the saturation temperature of its steam fraction, so temperature and pressure rise together during a blowdown and fall together as the passive heat sinks condense steam out onto the structures. Around 100 °F (38 °C) on a healthy plant.',
            v: function (t) { return conv(t.containment_temp_c, 'temp').toFixed(0) + ' ' + unit('temp'); },
            cls: function (t) { return t.containment_temp_c > 100 ? 'q-alarm' : t.containment_temp_c > 45 ? 'q-caution' : 'q-ok'; } },
          { k: 'Containment sump level', ser: 'ctmt_sump',
            hint: 'water collected on the building floor, as a percentage of the sump reference volume.',
            detail: 'Every pound the primary loses to the building ends up here — spilled liquid directly, flashed steam after the structures condense it back out. A climbing sump with steady pressure is the signature of a small cold leak, which is exactly the diagnosis the alarm-response procedures send you here for. Indication only: this plant models no recirculation from the sump.',
            v: function (t) { return (t.containment_sump_pct != null ? t.containment_sump_pct : 0).toFixed(1) + ' %'; },
            cls: nzCls('containment_sump_pct') },
          // Primary hydrogen (2026-12-11, PWR2): TRUTH only — no plant gauge reads it.
          { k: 'Primary hydrogen (truth)',
            hint: 'hydrogen gas held inside the reactor coolant system, pounds — truth only; no real board has this gauge.',
            detail: 'Hot cladding in steam makes hydrogen, and it collects as gas at the top of the loop: the steam-generator tubes first, then the vessel head and the hot leg. Its pressure adds to the plant pressure, and with the reactor coolant pump stopped the tubes it fills stop condensing steam. No real plant measures it directly; operators infer it from pressure that does not match the temperatures, from a weakening steam-generator heat sink, and from the core-exit thermocouples. It reaches the building only through the relief valves or a break.',
            v: function (t) { return ((t.rcs_h2_kg || 0) * 2.20462).toFixed(1) + ' lb'; },
            cls: function (t) { return (t.rcs_h2_kg || 0) > 0.05 ? 'q-caution' : 'q-ok'; } },
          // Hydrogen (#386 stage 3). One concentration row + a status row; the burn
          // annunciator (A41) carries the event, this is the trend the operator watches.
          { k: 'Containment hydrogen', ser: 'ctmt_h2',
            hint: 'hydrogen concentration in the building atmosphere, volume percent — 0 unless the core has been oxidizing.',
            detail: 'Hydrogen comes from one place: overheated zirconium cladding burning in steam (the same reaction that accelerates a melting core). It reaches the building through whatever opening the primary is discharging through, so a tube-rupture accident sends its hydrogen into the steam generator instead and this reads 0. The lower flammability limit is 4.1 volume percent; at TMI-2 the building averaged about 7.9 percent when it ignited, 9 hours 50 minutes in — a single sharp pressure spike the operators first read as electrical noise. Recombiners work the concentration back down over many hours; they cannot keep up with a rapidly oxidizing core.',
            v: function (t) { return (t.ctmt_h2_pct != null ? t.ctmt_h2_pct : 0).toFixed(2) + ' % vol'; },
            cls: function (t) {
              var c = (RD.PWR_CONFIG || {}).containment || {};
              var flam = c.h2_flammability_pct != null ? c.h2_flammability_pct : 4.1;
              var ign = c.h2_ignition_pct != null ? c.h2_ignition_pct : 8.0;
              var h = t.ctmt_h2_pct || 0;
              return h >= ign ? 'q-alarm' : (h >= flam ? 'q-caution' : 'q-ok'); } },
          { k: 'Hydrogen control',
            hint: 'recombiner status, and whether a hydrogen burn has occurred.',
            detail: 'The recombiners start automatically on rising hydrogen in this build and secure themselves once the concentration is back down. BURNED latches forever: a hydrogen deflagration is a one-time event — it consumes most of the inventory in seconds and leaves a pressure spike the containment is designed to survive.',
            v: function (t) {
              if (t.ctmt_h2_burned) return t.ctmt_recomb_active ? 'BURNED + RECOMB' : 'BURNED';
              return t.ctmt_recomb_active ? 'RECOMBINERS' : 'IDLE';
            },
            cls: function (t) { return t.ctmt_h2_burned ? 'q-alarm' : (t.ctmt_recomb_active ? 'q-caution' : 'q-ok'); } },
        ] },
        // fw_flow_normalized is TOTAL feed (main + AFW — pwr_steam_generator.js:83),
        // and steam_out_total is everything leaving the SG (turbine + dump + safeties),
        // so the difference is the SG's mass balance: positive = boiling off faster
        // than it is being fed, i.e. the level is going down.
        { title: 'Heat sink & output', rows: [
          // The heat sink's own two state variables, neither of which has an instrument.
          // `sg_level` is a NARROW-RANGE tap on one part of the vessel; this is the mass
          // ledger the level is computed from (#418), and the saturation temperature is the
          // temperature the primary is actually dumping into.
          { k: 'Steam generator inventory', ser: 'sg_mass',
            hint: 'water mass in the steam generator, as a percentage of its normal contents.',
            detail: 'The narrow-range level gauge on the board watches a band around the normal operating level and pegs outside it; this is the whole vessel. During a transient the two part company badly — a level indication that has bottomed out says nothing about whether there is a thousand pounds of water left or none, which is the difference between a heat sink and a dry steam generator. Boiling one dry is what removes the primary\'s only way to reject heat with the reactor coolant pumps running.',
            v: function (t) { return t.sg_mass_frac == null ? '—' : (t.sg_mass_frac * 100).toFixed(0) + ' %'; },
            cls: function (t) {
              if (t.sg_mass_frac == null) return '';
              var m = t.sg_mass_frac * 100;
              return m < 20 ? 'q-alarm' : m < 60 ? 'q-caution' : 'q-ok';
            } },
          { k: 'Primary → secondary ΔT', ser: 'psg_dt',
            hint: 'how much hotter the primary coolant is than the boiling water in the steam generator — the gradient that moves the heat.',
            detail: 'Heat only crosses the tubes because of this difference, and the transfer is roughly proportional to it. That is the whole coupling behind Pressurizer Water Reactor behaviour: open the turbine valves, steam pressure falls, the secondary boils colder, the gradient widens, more heat leaves the primary, average coolant temperature drops and the negative moderator coefficient raises reactor power — with nobody touching a rod. Watch this rather than power to understand why the reactor follows the turbine. It collapses toward zero when the steam generator loses its ability to take heat.',
            v: function (t) {
              if (t.t_sg_c == null) return '—';
              return physTd(t.tavg_c - t.t_sg_c) + ' · SG sat ' + dispT(t.t_sg_c);
            },
            cls: function (t) {
              if (t.t_sg_c == null) return '';
              return (t.tavg_c - t.t_sg_c) < 3 ? 'q-alarm' : (t.tavg_c - t.t_sg_c) < 8 ? 'q-caution' : 'q-ok';
            } },
          { k: 'Steam − feed mismatch', ser: 'sg_bal',
            hint: 'steam leaving the steam generator minus feedwater going in, as a percentage of rated.',
            detail: 'The steam generator mass balance in one number. Positive means it is boiling off faster than it is being fed and level is falling; negative means it is filling. It is element 2 and 3 of the three-element feedwater controller and the reason that controller can anticipate a load change instead of chasing level after the fact.', v: function (t) { return sgnFix((t.steam_out_total - t.fw_flow_normalized) * 100, 1) + ' %'; } },
          { k: 'Turbine steam demand', ser: 'demand',
            hint: 'what the turbine is asking the steam generator for, in megawatts electric (MWe).',
            detail: 'The secondary side sets the pace on a Pressurized Water Reactor (PWR): open the turbine valves and the extra steam draw cools the primary, average temperature falls, and the negative moderator coefficient raises reactor power on its own. The reactor follows the turbine, not the other way round.',  v: function (t) { return t.steam_demand_mwe.toFixed(1) + ' MWe'; } },
          { k: 'Gross electrical', ser: 'mwe',
            hint: 'generator output in megawatts electric (MWe), before station loads.',
            detail: 'What the machine is actually putting on the grid. It reads the TURBINE, not the core — the two diverge whenever the generator breaker is open or steam is going to the dump valves instead of the turbine.',      v: function (t) { return t.mwe_output.toFixed(1) + ' MWe'; } },
          { k: 'Cycle efficiency', ser: 'eff',
            hint: 'electrical output divided by total core heat.',
            detail: 'About a third on a Pressurized Water Reactor (PWR) — saturated steam at roughly 1000 pounds per square inch (psi) simply cannot do better, which is why a plant making around 100 megawatts electric (MWe) is burning three times that in the core. It collapses after a trip because the core keeps making decay heat with nothing taking load off it.',      v: function (t) { var q = mwtOf(t.core_heat_pct); return q > 1 ? (t.mwe_output / q * 100).toFixed(1) + ' %' : '—'; } },
        ] },
        // ------------------------------------------------- support systems (2026-08-08)
        // LAST, because everything above depends on these and none of them is a reactor
        // quantity. They are the answers to "why did that stop working": AC power is the
        // question every motor load asks, the emergency injection is the only thing that
        // adds inventory back, and the condenser is where the secondary's heat goes when
        // it is not going to atmosphere.
        { title: 'Support systems', rows: [
          { k: 'AC power', ser: 'ac_avail',
            hint: 'whether alternating-current power is available to the plant\'s motor loads.',
            detail: 'Every pump on the plant is a motor, and a motor with no power is a closed valve however its control switch is set. This is the question each of them asks. A station blackout is the loss of both offsite power and the emergency diesels at once — it is what happened at Fukushima Daiichi, and it takes the reactor coolant pumps, the main feed pumps, the charging pumps and the emergency injection together, leaving only what runs on steam, gravity or stored pressure.',
            v: function (t) { return t.station_blackout ? 'STATION BLACKOUT' : (t.ac_available ? 'available' : 'LOST'); },
            cls: function (t) { return (t.station_blackout || !t.ac_available) ? 'q-alarm' : 'q-ok'; } },
          { k: 'Emergency injection', ser: 'eccs_flow',
            hint: 'which emergency core cooling path is delivering, and how much water it is putting in.',
            detail: 'The only thing on the plant that ADDS inventory during a loss-of-coolant accident. High-pressure injection works against a nearly intact primary and delivers little; the passive accumulators fire on their own when pressure falls below their check valves and empty in minutes; residual heat removal takes over at low pressure and can carry the plant indefinitely. The mode word says which regime you are in, and the flow says whether it is keeping up with the leak — compare it against the primary leak flow row.',
            v: function (t) {
              var g = ((t.hpi_flow_normalized || 0) + (t.accumulator_flow_normalized || 0)) * eccsRatedGpm();
              var m = String(t.eccs_mode || 'off').toUpperCase();
              if (t.rhr_active) m += ' + RHR';
              return m + ' · ' + conv(g, 'flow').toFixed(0) + ' ' + unit('flow');
            },
            cls: function (t) {
              // 'standby' is PWR2's armed-and-quiet word — off-equivalent, not a caution
              // (it lit this tile amber on every healthy PWR2 plant, #507 wave 2)
              if (t.eccs_mode && t.eccs_mode !== 'off' && t.eccs_mode !== 'standby') return 'q-caution';
              return t.rhr_active ? 'q-caution' : 'q-ok';
            } },
          { k: 'Condenser heat sink', ser: 'vacuum',
            hint: 'whether the condenser can take steam, and the cooling water temperature it is rejecting heat to.',
            detail: 'The steam dump can only carry the plant while the condenser can condense, and that needs circulating water and vacuum. Lose either and the dump valves are useless — the secondary\'s heat has to go to atmosphere through the relief valves instead, which is noisy, wastes treated water and is an inventory loss with no return. Cooling water inlet temperature is the ultimate heat sink the whole cycle rejects into: a hot river in summer costs real megawatts, which is why plants de-rate in a heatwave.',
            v: function (t) {
              return (t.condenser_cooling_available ? 'available' : 'LOST') +
                     ' · vac ' + dispV(t.condenser_vacuum_kpa) + ' · CW ' + dispT(t.cw_inlet_temp_c);
            },
            cls: function (t) { return t.condenser_cooling_available ? 'q-ok' : 'q-alarm'; } },
        ] },
      ],
      // ------------------------------------------------------- Inject Failure grouping
      // *(OWNER DIRECTIVE, 2026-08-04: "organize the list of failures into logical
      // groupings.")* The order is the SAME ENERGY-PATH SPINE as the Graph list and the
      // Physics tab — reactivity → coolant → pressure boundary → heat sink → support —
      // with instruments as the diagnostic tail, so the three lists read alike.
      //
      // This does NOT use the catalog's own `category`, deliberately. Those five values
      // exist to colour the badge and to type the failure for the control layer, and they
      // group badly for a player: `power` holds eight unrelated things (main feedwater, the
      // turbine, offsite power, a station blackout, condenser vacuum, SG overfeed and BOTH
      // steam line breaks), while `safety_system` is the default for anything untyped. The
      // badge still shows the category — the grouping is a separate question from the tag.
      //
      // Membership is HAND-MAINTAINED, which is the #224 trap, so `buildFailures` renders
      // anything missing from this table under a trailing heading rather than dropping it.
      // A new failure therefore SHOWS UP misfiled instead of disappearing, and
      // `run_inspect` asserts every catalog entry is placed.
      // #671: `stuck_rod_on_scram`, `steam_line_break` and `steam_line_break_upstream` are
      // PLACEHOLDERS on PWR2 and are deliberately KEPT here. PWR2's own keep-list
      // (pwr2_shell.js REHOMED wrapper, ~:1504) filters all three out, so on the shipped
      // plant they are dead membership — but this table is SHARED: `PROFILES.pwr` serves
      // both engines (the `pwr2` entry at ~:456 is `plant: 'pwr'`), the retired engine's
      // catalog really does carry all three, and `run_inspect`'s "every failure is placed"
      // check reads that catalog. Dropping them was tried and reddened it 61/62, misfiling
      // three live rows under the trailing catch-all on the plant that still has them.
      // They cost nothing while filtered — `buildFailures` renders from the CATALOG, so a
      // group id with no catalog entry simply draws no row. #530 is what lands the
      // steam-line break on PWR2; `stuck_rod_on_scram` has no PWR2 issue yet.
      failGroups: [
        { title: 'Reactivity & rods',        ids: ['continuous_rod_withdrawal', 'stuck_rod_on_scram', 'failure_to_scram'] },
        { title: 'Reactor coolant system',   ids: ['large_loca', 'sgtr', 'rcp_seal_leak', 'stuck_porv_open', 'rcp_trip', 'cold_water_injection'] },
        { title: 'Pressurizer & pressure',   ids: ['stuck_open_spray', 'failed_pzr_heaters'] },
        { title: 'Steam & feedwater',        ids: ['loss_of_feedwater', 'sg_overfeed', 'steam_line_break', 'steam_line_break_upstream'] },
        { title: 'Turbine & condenser',      ids: ['turbine_trip', 'loss_of_condenser_vacuum', 'condenser_air_leak'] },
        { title: 'Electrical & safeguards',  ids: ['loss_of_offsite_power', 'station_blackout', 'degraded_hpi', 'afw_failure'] },
        { title: 'Instruments',              ids: ['porv_indicator_stuck_closed', 'tavg_sensor_failure', 'pzr_level_sensor_stuck', 'pzr_level_sensor_low'] },
      ],
    },

    // ------------------------------------------------------------------ RBMK
    rbmk: {
      scram: 'AZ-5 SCRAM', scramShort: 'AZ-5',
      initStates: [['full_power', 'Full Power'], ['low_power_xenon', 'Low Power + Xenon (accident)']],
      defaultSeries: { power: true, void: true, steam_p: true, orm: true },
      gauges: [
        { id: 'power',   label: 'Reactor Power', lead: true, raw: function (s) { return s.instruments.power_range; }, units: '%', min: 0, max: 120, caution: 110, danger: 120, dp: 1 },
        { id: 'steam_p', label: 'Steam Pressure',   raw: function (s) { return s.instruments.steam_pressure; }, dim: 'pressure', min: 0, max: 10.3, caution: 7.6, danger: 8.0, dp: 1 },
        { id: 'drum',    label: 'Steam Drum Level',    raw: function (s) { return s.instruments.drum_level; }, units: '%', min: 0, max: 100, caution_lo: 20, danger_lo: 10, dp: 0 },
        { id: 'flow',    label: 'Channel Flow',  raw: function (s) { return s.instruments.channel_flow; }, units: '%', min: 0, max: 120, caution_lo: 50, dp: 0 },
        { id: 'void',    label: 'Core Void Fraction', raw: function (s) { return s.instruments.void_fraction; }, units: '%', mul: 100, min: 0, max: 1, caution: 0.7, danger: 0.8, dp: 0 },
        { id: 'orm',     label: 'Operating Reactivity Margin (ORM)', raw: function (s) { return s.instruments.orm_display; }, units: '', min: 0, max: 80, caution_lo: 30, danger_lo: 15, dp: 0 },
      ],
      series: [
        { id: 'power',   label: 'Power %',   c: '#6a90b0', get: function (i) { return i.power_range; }, range: [0, 120], dHi: 120, fmt: function (v) { return v.toFixed(0) + '%'; } },
        { id: 'void',    label: 'Void',      c: '#b07830', get: function (i) { return i.void_fraction * 100; }, range: [0, 90], dHi: 80, fmt: function (v) { return v.toFixed(0) + '%'; } },
        { id: 'steam_p', label: 'Steam P',   c: '#507048', get: function (i) { return i.steam_pressure; }, range: [5, 9], dHi: 8.0, fmt: function (v) { return conv(v, 'pressure').toFixed(0); } },
        { id: 'drum',    label: 'Drum Lvl',  c: '#806890', get: function (i) { return i.drum_level; }, range: [0, 100], dLo: 10, fmt: function (v) { return v.toFixed(0) + '%'; } },
        { id: 'flow',    label: 'Flow',      c: '#507878', get: function (i) { return i.channel_flow; }, range: [0, 120], dLo: 30, fmt: function (v) { return v.toFixed(0) + '%'; } },
        { id: 'orm',     label: 'ORM',       c: '#707060', get: function (i) { return i.orm_display; }, range: [0, 80], dLo: 15, fmt: function (v) { return v.toFixed(0); } },
        { id: 'fuel',    label: 'Fuel °',    c: '#506880', get: function (i) { return i.fuel_temp; }, range: [200, 2000], dHi: 1500, fmt: function (v) { return conv(v, 'temp').toFixed(0) + '°'; } },
      ],
      numeric: [
        { title: 'Reactor / Core', rows: [
          { k: 'Power', inst: function (s) { return s.instruments.power_range.toFixed(1) + ' %'; }, truth: function (s) { return s.true_state.power_pct.toFixed(1) + ' %'; } },
          { k: 'AR Rods (auto group)', inst: function (s) { return bankStat(s, 'auto'); } },
          { k: 'Fuel Temp', inst: function (s) { return dispT(s.instruments.fuel_temp); }, truth: function (s) { return dispT(s.true_state.fuel_temp_c); } },
          { k: 'Graphite Temp', truth: function (s) { return dispT(s.true_state.graphite_temp_avg_c); } },
          { k: 'Decay Heat', truth: function (s) { return s.true_state.decay_heat_pct.toFixed(1) + ' %'; } },
          { k: 'Scrammed', inst: function (s) { return bool(s.rps_state.scrammed, 'YES', 'no'); } },
        ] },
        { title: 'Reactivity & ORM', rows: [
          { k: 'Operating Reactivity Margin (ORM)', inst: function (s) { return s.instruments.orm_display.toFixed(1) + ' rods'; }, truth: function (s) { return s.true_state.orm_equiv_rods.toFixed(1) + ' rods'; } },
          { k: 'ORM Alarm', inst: function (s) { return bool(s.instruments.orm_alarm_active, 'YES', 'no'); } },
          { k: 'Void Fraction', inst: function (s) { return pctOf(s.instruments.void_fraction); }, truth: function (s) { return pctOf(s.true_state.void_fraction_avg); } },
          { k: 'Reactivity', truth: function (s) { return (s.true_state.reactivity_pcm >= 0 ? '+' : '') + s.true_state.reactivity_pcm.toFixed(0) + ' pcm'; } },
          { k: 'Xenon', truth: function (s) { return s.true_state.xenon_pct_eq.toFixed(0) + ' % eq'; } },
        ] },
        { title: 'Steam Drum', rows: [
          { k: 'Steam Pressure', inst: function (s) { return dispP(s.instruments.steam_pressure); }, truth: function (s) { return dispP(s.true_state.steam_pressure_mpa); } },
          { k: 'Drum Level', inst: function (s) { return s.instruments.drum_level.toFixed(0) + ' %'; }, truth: function (s) { return s.true_state.drum_level_pct.toFixed(0) + ' %'; } },
        ] },
        { title: 'Coolant Channels', rows: [
          { k: 'Channel Flow', inst: function (s) { return s.instruments.channel_flow.toFixed(0) + ' %'; }, truth: function (s) { return s.true_state.channel_flow_pct.toFixed(0) + ' %'; } },
        ] },
        { title: 'Protection & Status', rows: [
          { k: 'Emergency Protection Bypassed (EPS)', inst: function (s) { return bool(s.instruments.eps_bypassed, 'YES', 'no'); } },
          { k: 'Energy Deposition Rate', truth: function (s) { return s.true_state.energy_deposition_rate.toFixed(0) + ' cal/g/s'; } },
          { k: 'Destruction', truth: function (s) { return bool(s.true_state.melted, (s.true_state.destruction_cause || 'MELTED').toUpperCase().replace('_', ' '), 'none'); } },
        ] },
      ],
      controls: [
        { key: 'reactor', label: 'Reactor Core', groups: [ROD_DRIVE('control_rods'), ROD_SPEED(), SHUTDOWN_DRIVE('shutdown_rods')] },
        { key: 'coolant', label: 'Coolant Circuit', groups: [
          { l: 'MCP / Channel Flow', hint: 'Main Circulation Pumps — channel flow setpoint. Lower flow ⇒ more void ⇒ (positive coefficient) more power.', num: { id: 'rbmkFlow', min: 0, max: 120, value: 100, act: 'rbmk-flow-set', setL: 'Set %' } },
          { l: 'Feedwater', num: { id: 'rbmkFeed', min: 0, max: 100, value: 100, act: 'rbmk-feed-set', setL: 'Set %' } },
        ] },
        { key: 'protection', label: 'Protection', groups: [
          { l: 'Emergency Protection (EPS)', emergency: 1, hint: 'EPS Bypass — disables the automatic trips (as during the test before the accident). AZ-5 still works.', seg: [{ l: 'Active', act: 'eps-off', on: 1, run: 1 }, { l: 'Bypassed', act: 'eps-on', warn: 1 }] },
        ] },
      ],
    },

    // ------------------------------------------------------------------ BWR
    bwr: {
      scram: 'REACTOR SCRAM', scramShort: 'SCRAM',
      initStates: [['full_power', 'Full Power'], ['post_scram_sbo', 'Post-Scram Station Blackout (Fukushima)']],
      defaultSeries: { power: true, level: true, vessel_p: true, recirc: true },
      gauges: [
        { id: 'power',    label: 'Reactor Power', lead: true, raw: function (s) { return s.instruments.power_range; }, units: '%', min: 0, max: 120, caution: 108, danger: 118, dp: 1 },
        { id: 'vessel_p', label: 'Vessel Pressure',  raw: function (s) { return s.instruments.vessel_pressure; }, dim: 'pressure', min: 0, max: 10.3, caution: 7.24, danger: 7.58, dp: 1 },
        { id: 'level',    label: 'Vessel Level',  raw: function (s) { return s.instruments.vessel_level; }, units: '%', min: 0, max: 100, caution_lo: 30, danger_lo: 10, dp: 0 },
        { id: 'recirc',   label: 'Recirculation Flow',   raw: function (s) { return s.instruments.recirc_flow; }, units: '%', min: 0, max: 120, dp: 0 },
        { id: 'void',     label: 'Core Void Fraction',     raw: function (s) { return s.instruments.core_void_fraction; }, units: '%', mul: 100, min: 0, max: 1, caution: 0.6, danger: 0.7, dp: 0 },
        { id: 'steam',    label: 'Steam Flow',    raw: function (s) { return s.instruments.steam_flow; }, units: '%', mul: 100, min: 0, max: 1.2, dp: 0 },
      ],
      series: [
        { id: 'power',    label: 'Power %',  c: '#6a90b0', get: function (i) { return i.power_range; }, range: [0, 120], dHi: 118, fmt: function (v) { return v.toFixed(0) + '%'; } },
        { id: 'level',    label: 'Level',    c: '#b07830', get: function (i) { return i.vessel_level; }, range: [0, 100], dLo: 10, fmt: function (v) { return v.toFixed(0) + '%'; } },
        { id: 'vessel_p', label: 'Vessel P', c: '#507048', get: function (i) { return i.vessel_pressure; }, range: [0, 8], dHi: 7.58, fmt: function (v) { return conv(v, 'pressure').toFixed(0); } },
        { id: 'recirc',   label: 'Recirc',   c: '#806890', get: function (i) { return i.recirc_flow; }, range: [0, 120], fmt: function (v) { return v.toFixed(0) + '%'; } },
        { id: 'void',     label: 'Void',     c: '#507878', get: function (i) { return i.core_void_fraction * 100; }, range: [0, 90], dHi: 70, fmt: function (v) { return v.toFixed(0) + '%'; } },
        { id: 'steam',    label: 'Steam',    c: '#707060', get: function (i) { return i.steam_flow * 100; }, range: [0, 120], fmt: function (v) { return v.toFixed(0) + '%'; } },
        { id: 'fw',       label: 'Feed',     c: '#506880', get: function (i) { return i.fw_flow * 100; }, range: [0, 120], fmt: function (v) { return v.toFixed(0) + '%'; } },
      ],
      numeric: [
        { title: 'Reactor / Core', rows: [
          { k: 'Power', inst: function (s) { return s.instruments.power_range.toFixed(1) + ' %'; }, truth: function (s) { return s.true_state.power_pct.toFixed(1) + ' %'; } },
          { k: 'Fuel Temp', truth: function (s) { return dispT(s.true_state.fuel_temp_c); } },
          { k: 'Core Void', inst: function (s) { return pctOf(s.instruments.core_void_fraction); }, truth: function (s) { return pctOf(s.true_state.core_void_fraction); } },
          { k: 'Decay Heat', truth: function (s) { return s.true_state.decay_heat_pct.toFixed(1) + ' %'; } },
          { k: 'Scrammed', inst: function (s) { return bool(s.rps_state.scrammed, 'YES', 'no'); } },
        ] },
        { title: 'Vessel', rows: [
          { k: 'Pressure', inst: function (s) { return dispP(s.instruments.vessel_pressure); }, truth: function (s) { return dispP(s.true_state.vessel_pressure_mpa); } },
          { k: 'Water Level', inst: function (s) { return s.instruments.vessel_level.toFixed(0) + ' %'; }, truth: function (s) { return s.true_state.vessel_level_pct.toFixed(0) + ' %'; } },
          { k: 'Steam Flow', inst: function (s) { return pctOf(s.instruments.steam_flow); } },
          { k: 'Feedwater Flow', inst: function (s) { return pctOf(s.instruments.fw_flow); } },
        ] },
        { title: 'Recirculation', rows: [
          { k: 'Recirc / Core Flow', inst: function (s) { return s.instruments.recirc_flow.toFixed(0) + ' %'; }, truth: function (s) { return s.true_state.recirc_flow_pct.toFixed(0) + ' %'; } },
        ] },
        { title: 'Safety Systems', rows: [
          { k: 'RCIC', inst: function (s) { return bool(s.instruments.rcic_status, 'running', 'off'); } },
          { k: 'HPCI', inst: function (s) { return bool(s.true_state.hpci_running, 'running', 'off'); } },
          { k: 'ADS', inst: function (s) { return bool(s.instruments.ads_open, 'OPEN', 'closed'); } },
          { k: 'LPCI', inst: function (s) { return bool(s.true_state.lpci_running, 'running', 'off'); } },
          { k: 'Core Spray', inst: function (s) { return bool(s.true_state.lpcs_running, 'running', 'off'); } },
          { k: 'Manual SRV', inst: function (s) { return bool(s.true_state.srv_manual_open, 'OPEN', 'closed'); } },
          { k: 'SLC (boron)', inst: function (s) { return bool(s.true_state.slc_active, 'active', 'standby'); } },
          { k: 'SLC Tank', truth: function (s) { return s.true_state.slc_tank_pct.toFixed(0) + ' %'; } },
          { k: 'Battery', truth: function (s) { return s.true_state.battery_charge_pct.toFixed(0) + ' %'; } },
        ] },
        { title: 'Status', rows: [
          { k: 'Station Blackout', inst: function (s) { return bool(s.instruments.station_blackout, 'YES', 'no'); } },
          { k: 'Destruction', truth: function (s) { return bool(s.true_state.melted, (s.true_state.destruction_cause || 'MELTED').toUpperCase().replace('_', ' '), 'none'); } },
        ] },
      ],
      controls: [
        { key: 'reactor', label: 'Reactor Core', groups: [ROD_DRIVE('control_rods'), ROD_SPEED(), SHUTDOWN_DRIVE('shutdown_rods')] },
        { key: 'recirc', label: 'Recirculation', groups: [
          { l: 'Recirc Drive Flow', hint: 'Recirculation flow — the BWR\'s main power control. More flow sweeps out voids ⇒ more power.', num: { id: 'bwrRecirc', min: 0, max: 48, value: 40, act: 'bwr-recirc-set', setL: 'Set %' } },
        ] },
        { key: 'safety', label: 'Safety Systems', groups: [
          { l: 'RCIC (steam-driven)', emergency: 1, hint: 'Reactor Core Isolation Cooling — steam-driven injection, runs without AC. Auto-starts on low level.', seg: [{ l: 'On', act: 'rcic-on', run: 1 }, { l: 'Off', act: 'rcic-off', on: 1 }] },
          { l: 'HPCI (steam-driven)', emergency: 1, hint: 'High-Pressure Coolant Injection — higher-capacity steam-driven injection.', seg: [{ l: 'On', act: 'hpci-on', run: 1 }, { l: 'Off', act: 'hpci-off', on: 1 }] },
          { l: 'ADS (depressurize)', emergency: 1, hint: 'Automatic Depressurization — blows the vessel down so low-pressure injection can begin. The key decision.', seg: [{ l: 'Trigger', act: 'trigger-ads', warn: 1 }] },
          { l: 'LPCI (low-press inject)', emergency: 1, hint: 'Low-Pressure Coolant Injection — large flow, works only after depressurization.', seg: [{ l: 'Start', act: 'start-lpci', run: 1 }] },
          { l: 'Core Spray (LPCS)', emergency: 1, hint: 'Low-Pressure Core Spray — sprays water onto the fuel from above; works once depressurized (same window as LPCI).', seg: [{ l: 'Start', act: 'start-lpcs', run: 1 }] },
          { l: 'Manual SRV (depressurize)', emergency: 1, hint: 'Manual safety/relief valve — controlled vessel depressurization to reach the low-pressure injection window when ADS/HPCI are unavailable.', seg: [{ l: 'Open', act: 'srv-open', warn: 1 }, { l: 'Close', act: 'srv-close', on: 1 }] },
          { l: 'Standby Liquid Control (SLC)', emergency: 1, hint: 'Standby Liquid Control — injects boron to shut the reactor down even if the rods will NOT insert (the ATWS mitigation).', seg: [{ l: 'Initiate', act: 'slc-initiate', warn: 1 }] },
        ] },
        { key: 'turbine', label: 'Turbine & Feed', groups: [
          { l: 'Turbine Load Target', num: { id: 'bwrMwe', min: 0, max: 1100, value: 1000, act: 'bwr-turbine-set', setL: 'Set MW' } },
          { l: 'Feedwater', num: { id: 'bwrFeed', min: 0, max: 100, value: 100, act: 'bwr-feed-set', setL: 'Set %' } },
        ] },
      ],
    },
  };

  // shared control-group factories (rods are a uniform command across plants)
  function ROD_DRIVE(group) {
    return { l: 'Control Bank', hint: 'Rod motion — HOLD Withdraw / Insert to drive the control bank at the selected speed; release to stop.',
      seg: [{ l: 'Withdraw', hold: 'rod-withdraw' }, { l: 'Insert', hold: 'rod-insert' }] };
  }
  function ROD_SPEED() {
    return { l: 'Rod Speed', hint: 'Rod speed — slow / normal / fast drive rate.',
      seg: [{ l: 'Slow', act: 'rodspeed-slow' }, { l: 'Norm', act: 'rodspeed-normal', on: 1 }, { l: 'Fast', act: 'rodspeed-fast' }],
      extra: [{ l: '+1', act: 'rod-nudge-out', title: 'withdraw 1 step' }, { l: '−1', act: 'rod-nudge-in', title: 'insert 1 step' }] };
  }
  // The shutdown / emergency-protection bank — normally parked fully withdrawn and
  // driven fully in automatically on a SCRAM. It IS operable (real startup pulls it
  // out first, a controlled shutdown drives it in), but the scram always overrides.
  function SHUTDOWN_DRIVE(group) {
    return { l: 'Shutdown Bank', emergency: 1,
      hint: 'Shutdown / scram bank — normally parked fully withdrawn. HOLD Insert to drive it in (adds shutdown margin, drops power), Withdraw to park it back out. A SCRAM drives it fully in automatically and overrides you.',
      seg: [{ l: 'Withdraw', hold: 'srod-withdraw' }, { l: 'Insert', hold: 'srod-insert' }] };
  }
  // RBMK Automatic Regulator (AR) — the fine power-regulation group, normally
  // run by the Automate channel; AUTO/MAN here mirrors that channel, and taking
  // the drive buttons switches it to MAN (manual control — the pre-Chernobyl
  // condition). The seg's on-state is synced from the channel each broadcast.
  function AR_DRIVE() {
    return { l: 'AR Rods (Auto Regulator)',
      hint: 'Automatic Regulator — the RBMK\'s fine power-control rods (~2 pcm/step vs the manual bank\'s ~35). AUTO holds power at the Automate-tab setpoint; MAN (or holding a drive button) is taking manual control, as the operators had before the Chernobyl test.',
      seg: [{ l: 'Auto', act: 'ar-auto', arsync: 'on' }, { l: 'Man', act: 'ar-man', arsync: 'off' },
            { l: 'Withdraw', hold: 'arod-withdraw' }, { l: 'Insert', hold: 'arod-insert' }] };
  }

  function prof() { return PROFILES[ui.plant]; }
  function rodGroup(s, fn) { return s.control_state.rod_groups.filter(function (x) { return x.function === fn; })[0]; }

  // Alarm → system family, for the tile's meta line and the scanner hint. Tiles do
  // not colour-code by it (priority carries the colour: red / amber / grey).
  //
  // AUTHORED DATA since #157 — it used to be keyword-matched off the alarm id here,
  // which was wrong for 13 of the PWR's 33. The failure was quiet and self-inflicted:
  // `charging_high` fell through every rule to 'safety_system' because the word "flow"
  // lives in its LABEL (CHG FLOW HI) and the matcher read the id; `sur_high` did the
  // same on both PWR and RBMK; `sg_press_high` matched "press" and was filed under
  // coolant despite being secondary steam. Renaming an alarm silently re-categorised it.
  //
  // No fallback on purpose. A missing category renders as '—' and `run_contract.js` fails,
  // rather than a guess quietly standing in for authored data — the whole defect here
  // was a plausible-looking guess nobody could see was wrong.
  function alarmCategory(a) { return (a && a.category) || '—'; }

  // ---- inspection copy for generated surfaces (#96) ------------------------
  // Gauges and alarm tiles are built from data, so their detail text is built
  // from the same data: the generated manual reference (RD.MANUAL — measures,
  // range, lag, alarms per instrument) and the plant's protection table (alarm
  // instrument, direction, setpoint). Authoring either by hand would be a second
  // copy of numbers that already exist, and it would go stale on the next retune.
  // Keyed by engine first, plant second: the RBMK ships as two engine keys
  // (rbmk_pre / rbmk_post) over one plant's reference data.
  function manualRef() { return (RD.MANUAL || {})[ui.engineKey] || (RD.MANUAL || {})[ui.plant] || null; }
  function manualIndication(id) {
    var m = manualRef(), list = m && m.indications;
    if (!list) return null;
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }
  // Does the packed manual for the active plant carry this document? Only the PWR
  // manual set is written, so the citation link has to be conditional.
  function manualDoc(id) {
    var mm = (RD.MANUAL_MD || {})[ui.engineKey] || (RD.MANUAL_MD || {})[ui.plant];
    return !!(mm && (mm.docs || []).some(function (d) { return d.id === id; }));
  }
  function alarmSpecs() {
    var c = RD[String(ui.plant).toUpperCase() + '_CONTROL'];
    return (c && c.protection && c.protection.alarms) || [];
  }
  function alarmSpec(id) {
    var a = alarmSpecs();
    for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i];
    return null;
  }
  /* THE RUNNING PLANT'S alarm row, not the table captured at script load. `alarmSpecs()` above
   * reads `RD.PWR_CONTROL.protection`, which is the RETIRED engine's table — and the pressurizer
   * level channel is precisely where the two plants disagree. Same accessor and same reason as
   * the `protection` hook the board is handed at mount (:9360, #556), which exists because the
   * board drew that alarm at the retired plant's 25 % while PWR2's annunciator fired at 17 %.
   * Falls back to the static row when there is no live plant (pre-init, an old recording). */
  function liveAlarm(id) {
    var c = service && service.layer && service.layer.config;
    var a = (c && c.alarms) || null, i;
    if (a) for (i = 0; i < a.length; i++) if (a[i].id === id) return a[i];
    return alarmSpec(id);
  }
  /* THE PRESSURIZER LEVEL GAUGE'S CAUTION EDGE IS PROGRAM-RELATIVE (#676) — the #598 item 11
   * fix, one element over, and the same fossil: the authored `caution_lo: 25` IS the retired
   * plant's `pzr_level_low` setpoint, from before #500 made that row a DEVIATION. The level
   * program is scheduled on Tavg (pwr2_pressurizer levelProgram: 25 % at the no-load anchor,
   * 61.5 % at full power), so an absolute 25 % edge is wrong in BOTH directions:
   *
   *   MEASURED 2026-09-10, 20 plant-minutes per initial condition, charging in AUTO, the real
   *   gaugeState() latch and its 5-point release deadband —
   *     Mode 4, Hot Shutdown and Mode 5, Cold Shutdown: program 25.0 %, level 24.1-26.0 %, so
   *     the noise crosses the edge, the band LATCHES and the gauge reads CAUTION 100.0 % of the
   *     time on a plant holding its setpoint to within 1.0 point. Mode 3, Hot Standby likewise.
   *     Those three states begin every startup walkthrough.
   *     Mode 1: silent until 25 %, which is 36.5 points BELOW program — measured on a draining
   *     plant, the annunciator PZR LVL DEV LO came in at t=115 s and this gauge at t=395 s.
   *
   * The new edge is the plant's OWN two-rung ladder, read live, never retyped:
   *   - `pzr_level_dev_low` (-10 points, caution) on the DEVIATION channel -> program - 10;
   *   - floored at `pzr_level_cutoff` (17 %, absolute) because that edge is an ACTUATION the
   *     player can see the plant take (letdown isolates, all heaters cut, WTSM 10.3). Cold, the
   *     deviation rung lands at 15 % — BELOW the cut — so without the floor the gauge would
   *     still be green while the plant isolated letdown. Measured on the same draining plant:
   *     new edge warns at t=239 s / 16.7 %, the deviation annunciator at t=376 s / 15.8 %.
   *   The floor also keeps the two edges ordered: 17 > `danger_lo` 12 in every mode.
   * After: caution 0.0 % of the time in all five initial conditions, and 1 s behind the
   * annunciator at power instead of 280 s.
   *
   * `danger_lo` stays ABSOLUTE at 12 on purpose — it is `pzr_level_lolo`, a critical alarm on
   * the absolute channel, correct in every mode by construction. A plant that publishes no
   * level program (the retired engine, an old recording) keeps the authored edge untouched. */
  function pzrGaugeCautionLo(s, authored) {
    var prog = (s && s.control_state) ? s.control_state.pzr_level_program_pct : null;
    if (prog == null || !isFinite(prog)) return authored;   /* isFinite(null) is TRUE — order matters */
    var dev = liveAlarm('pzr_level_dev_low'), cut = liveAlarm('pzr_level_cutoff');
    if (!dev || dev.instrument !== 'pzr_level_dev' || dev.setpoint == null) return authored;
    if (!cut || cut.instrument !== 'pzr_level' || cut.setpoint == null) return authored;
    return Math.max(cut.setpoint, prog + dev.setpoint);
  }
  /* …AND ITS HIGH EDGE IS THE SAME RULE POINTING THE OTHER WAY (#706, 2026-09-11). The gauge
   * carried NO high-side band at all — `caution_lo` and `danger_lo` only — so the one thing the
   * pressurizer strip could not tell you was that level was running HIGH. #706 measured the
   * shipped Mode 5 → Mode 3 heatup at **+20.4 points above a 25.00 % program (peak 45.37 %) for
   * 11.6 of the leg's 13.4 plant-hours** with the player given no cue of any kind: the plant's
   * absolute PZR LVL HI sits at 75 %, thirty points away, and it never fired.
   *
   * The edge is `pzr_level_dev_high` (+10 points, caution — the new deviation rung, measured at
   * layers/control/pwr_control.js), read LIVE, never retyped, same `liveAlarm()` pattern as
   * pzrGaugeCautionLo above. CAPPED at the plant's own absolute `pzr_level_high` (75 %) so the
   * gauge can never go amber LATER than that annunciator — the mirror of the low edge's 17 %
   * floor. ⚠ The cap is INERT on this plant and that is arithmetic, not luck: `levelProgram`
   * clamps to 25 .. 61.5 % (pwr2_pressurizer, WTSM 10.3), so program + 10 tops out at 71.5 %.
   * It is here for the invariant, not for a case that exists today.
   *
   * MEASURED AFTER, full stack, svc.tick() driven, ACCEL=10, the real gaugeState() latch and its
   * 5-point release deadband: caution 0.0 % of the time at all four free-play initial conditions
   * (2 h each) and across a 100 -> 90 -> 100 MWe load change; 75.3 % of a reconstructed excursion
   * (level driven to 61.6 % against a 25.0 % program). Before: 0.0 % everywhere, including the
   * excursion — there was no edge to cross.
   *
   * No `danger` (high) edge, deliberately. The absolute partner would be `pzr_hi_level`, the 97 %
   * going-solid scram — but PWR2's high-level protection bistable is `atPower` (P-7 gated, above
   * 10 % power), so a red band drawn at it would promise a trip that does not exist through the
   * whole of the heatup this cue was built for. An edge that lies in the regime it was added for
   * is worse than no edge. */
  function pzrGaugeCautionHi(s, authored) {
    var prog = (s && s.control_state) ? s.control_state.pzr_level_program_pct : null;
    if (prog == null || !isFinite(prog)) return authored;   /* isFinite(null) is TRUE — order matters */
    var dev = liveAlarm('pzr_level_dev_high'), hi = liveAlarm('pzr_level_high');
    if (!dev || dev.instrument !== 'pzr_level_dev' || dev.setpoint == null) return authored;
    if (!hi || hi.instrument !== 'pzr_level' || hi.setpoint == null) return authored;
    return Math.min(hi.setpoint, prog + dev.setpoint);
  }
  /* THE Tavg GAUGE'S LOW EDGE IS A DEVIATION FROM THE SLIDING PROGRAM (#703) — the opposite
   * gap from #676's: the strip carried NO low edge on Tavg at all, so a plant running cold at
   * power had no vital-few cue until the reactor tripped (measured during the #676 fix,
   * 2026-09-10: 105 °F / 58.3 °C low at 96.5 % power). An ABSOLUTE edge is wrong for the same
   * reason #676's fixed 25 % was wrong: the sliding Tavg program (`trefProgram`,
   * layers/control/pwr_control.js) runs from about 547 °F (286 °C) no-load to about 576-581 °F
   * (302-305 °C) at full power, so one number is right in at most one place.
   *
   * MEASURED 2026-09-10, full stack (RD.SimulationService + ControlLayer), svc.tick() driven,
   * ACCEL=10, rods MANUAL (their free-play default) — the maximum LEGITIMATE downward
   * deviation of Tavg below trefProgram(load), HI-RANGE gauge only (below it Tavg is in the
   * wide LOW RANGE scale and this edge is already nulled, same as caution/danger below):
   *
   *   the power-ascension climb (pwr_raise_power, the gated 0-fail replay)      1.9 °F
   *   the 6 h xenon swing immediately after it, rods untouched, no dilution     0.5 °F
   *   a 100 -> 90 -> 100 MWe load transient                                    1.7 °F
   *   a +15 ppm boration at full power, 2 h to settle (the WORST case)         9.5 °F
   *   steady state, all four free-play initial conditions                    <= 0.7 °F
   *
   * — against the FAULT this exists for: 105 °F (58.3 °C) low at 96.5 % power (#703, #683).
   * BAND = 20 °F (11.1 °C): 2.1x the worst legitimate excursion measured, clear of every other
   * case by 10x or more, and it fires about 5x earlier than the fault's own 105 °F — an early
   * cue, not a second trip announcement.
   *
   * The fallback (no program published — the retired engine, an old recording, or `steam_flow`
   * itself missing) is the plant's own LO TAVG (P-12) annunciator setpoint (`low_tavg`,
   * absolute, 278 °C / 532.4 °F, ~8 °C below the no-load anchor) — read live, never retyped,
   * the same #676/`liveAlarm()` pattern; a plain literal if even that row is unavailable. */
  var TAVG_DEV_CAUTION_F = 20;
  function tavgGaugeCautionLo(s, authoredC) {
    var tavgC = s && s.instruments ? s.instruments.tavg : null;
    if (tavgC == null || !isFinite(tavgC)) return authoredC;   /* isFinite(null) is TRUE — order matters */
    if (tavgC < 246) return null;   /* LOW RANGE — the gauge nulls caution/danger here too */
    var CTL = RD.PWR_CONTROL;
    var loadFrac = s.instruments ? s.instruments.steam_flow : null;
    if (!CTL || !CTL.trefProgram || loadFrac == null || !isFinite(loadFrac)) {
      var lo = liveAlarm('low_tavg');
      return (lo && lo.instrument === 'tavg' && lo.setpoint != null) ? lo.setpoint : authoredC;
    }
    var ref = CTL.trefProgram(Math.max(0, Math.min(1, loadFrac)));
    return ref - (TAVG_DEV_CAUTION_F * 5 / 9);
  }
  /* EXPORTED so a gate can assert the RULE and not just the source text. A source scan cannot
   * tell you an edge is reachable or that it moved — the standing trap — and the vital strip
   * has no DOM handle on its own thresholds, only on the class they produce. verify_e2e_ui
   * calls this with the LIVE snapshot at three initial conditions and with synthetic ones. */
  RD.PwrGaugeBands = { pzrLevelCautionLo: pzrGaugeCautionLo, pzrLevelCautionHi: pzrGaugeCautionHi,
                       tavgCautionLo: tavgGaugeCautionLo };
  // The dimension an instrument's value converts on, so a quoted range or setpoint
  // follows the operator's US/SI selection instead of always reading SI.
  //
  // The GAUGE is asked first, because the manual reference records subcooling
  // margin's unit as '°C' when it is a temperature DIFFERENCE — converting it as
  // an absolute put the subcooling range at "−18 to 181 °F" instead of "−50 to
  // 149". The gauge already carries the right dimension for exactly this reason.
  function instrDim(instrId, u) {
    var gs = prof().gauges || [];
    for (var i = 0; i < gs.length; i++) if (gs[i].instr === instrId && gs[i].dim) return gs[i].dim;
    return u === 'MPa' ? 'pressure' : u === '°C' ? 'temp' : u === 'kPa' ? 'vacuum' : null;
  }
  function fmtInstrValue(v, u, instrId) {
    var dim = instrDim(instrId, u);
    if (dim) return conv(v, dim).toFixed(dim === 'pressure' ? 0 : 1) + ' ' + unit(dim);
    return String(v) + (u ? ' ' + u : '');
  }
  // The GENERATED instrument tier — what a channel measures, its indicating range, its lag and
  // the alarms it drives, straight out of RD.MANUAL and the plant's own protection table.
  // Extracted from gaugeDetail 2026-08-09 so the Indications tab shares it: one channel
  // described two different ways on two surfaces is the drift this whole pattern exists to
  // prevent, and hand-authoring 50 range/lag figures would be a second copy of numbers that
  // already exist and go stale on the next retune.
  function indicationFacts(instr) {
    var ind = instr ? manualIndication(instr) : null, bits = [];
    if (!ind) return bits;
    if (ind.measures) bits.push(ind.measures);
    /* rod_limit_margin's manual-reference range is GENERATED from the RETIRED engine
     * (ui/manual_data.js ← RD.PWREngine, tools/gen_manual_reference.js) and correctly reads
     * 912 — that engine's own 912-fine-step drive. It is wrong only once it reaches THIS
     * plant's copy: PWR2's bank is 627 today (#704) and can move, the same fourth-instance
     * stale reference #707 found and fixed on the chart lanes beside this row. Same fix here:
     * read the SNAPSHOT's own rod-group max_steps live via bankScale() rather than the
     * generated reference's static figure — 627 is not typed here either, so a future bank
     * retune does not silently strand this text the way 912 did (#707 ruling, 2026-09-11). */
    var rng = (instr === 'rod_limit_margin') ? [0, bankScale(latest, 'control_rods')] : ind.range;
    if (rng) bits.push('Indicating range ' + fmtInstrValue(rng[0], ind.unit, instr) +
                             ' to ' + fmtInstrValue(rng[1], ind.unit, instr) + '.');
    if (ind.lag_s) bits.push('About ' + ind.lag_s + ' s of instrument lag — it trails the plant.');
    if (ind.alarms && ind.alarms.length) {
      bits.push('Drives ' + ind.alarms.map(function (id) {
        var sp = alarmSpec(id);
        return sp ? (sp.label_industry || sp.label_learning || id) : id;
      }).join(', ') + '.');
    }
    return bits;
  }
  function gaugeDetail(g) {
    var bits = indicationFacts(g.instr);
    bits.push('The coloured bands are the alarm and trip setpoints. The needle reads the ' +
              'instrument, which can be stuck, drifting or dead while the plant behind it is ' +
              'fine — and the reverse (HR1).');
    return bits.join(' ');
  }
  // One Indications row's copy. THREE SOURCES, in this order, and the order is the point:
  //   1. `s.detail`  — authored context, where nothing can generate it. That is the 34 status
  //      channels (the manual reference describes analog instruments, not indicator lights)
  //      and the commanded positions, which are not measurements at all.
  //   2. the generated facts above, for the 50 analog channels the manual covers.
  //   3. a closing line naming what KIND of number the row is. Every indication row ends by
  //      saying it is the channel rather than the plant, because that is the tab's whole
  //      premise and the reason the Physics tab exists beside it (HR1).
  // `hint` prefers authored copy, then the manual's own one-line `measures`.
  function indicationCopy(s) {
    var ind = s.instr ? manualIndication(s.instr) : null;
    var bits = [];
    if (s.detail) bits.push(s.detail);
    bits = bits.concat(indicationFacts(s.instr));
    bits.push(s.ctl
      ? 'This is a COMMANDED position, not a measurement — what the operator or an automation ' +
        'channel asked for. What the plant did about it is a different row.'
      : 'This is the CHANNEL, not the plant: it lags, it can carry noise, and it can be failed ' +
        'from the Inject Failure tab. The quantity behind it is on the Physics tab.');
    return { hint: s.hint || firstSentence(ind && ind.measures) || null, detail: bits.join(' ') };
  }
  // The SUMMARY tier is one sentence by definition — it is what shows before the player asks
  // for more. Several `measures` entries in the manual reference run to a paragraph (the OTΔT
  // margin one is three sentences and explains the whole protection rack), which is right for
  // the detail tier and wrong for a one-line summary. The rest is not lost: `indicationCopy`
  // puts the FULL text at the head of the detail, so expanding the row continues the sentence
  // the summary started. Splits only on a full stop followed by a capital, so "4.1 volume
  // percent" and "0.1 s" do not read as sentence ends.
  function firstSentence(t) {
    if (!t) return t;
    var m = /^(.*?[.!?])\s+[A-Z(]/.exec(t);
    return m ? m[1] : t;
  }
  // The trigger sentence, pure (run_inspect executes it). A `rise` alarm (#904, HI FLUX AT
  // SHUTDOWN) has no fixed setpoint — it is `factor` times the count rate captured when it armed —
  // and without its own wording it read "Comes in when Source Range reaches."
  function alarmTriggerText(sp, name, spStr) {
    if (sp.direction === 'rise')
      return 'Comes in when ' + name + ' rises to ' + sp.factor + '× the count rate it settled at with the reactor shut down.';
    var dir = { high: 'rises to', low: 'falls to', is_true: 'goes true',
                is_open: 'shows open', is_false: 'goes false' }[sp.direction] || 'reaches';
    return 'Comes in when ' + name + ' ' + dir + (spStr != null ? ' ' + spStr : '') + '.';
  }
  // end alarmTriggerText
  // Fuller account of an active alarm (M8 §11): what condition brought it in,
  // sourced per-alarm from the plant's own protection table.
  function alarmDetail(a) {
    var sp = alarmSpec(a.id), out = [];
    if (sp) {
      var ind = manualIndication(sp.instrument);
      var name = (ind && ind.name) || sp.instrument;
      out.push(alarmTriggerText(sp, name, sp.setpoint != null ? fmtInstrValue(sp.setpoint, ind && ind.unit, sp.instrument) : null));
      out.push('Annunciated off the INSTRUMENT: a failed transmitter can bring this in with the ' +
               'plant healthy, or stay dark with the plant in trouble.');
    }
    if (a.base_priority) {
      out.push('Normally classed ' + a.base_priority + ' — shown lower here because this condition ' +
               'is the planned state of the plant in this mode or lineup.');
    }
    out.push('Click the tile to acknowledge; acknowledging silences the tile, it does not fix ' +
             'anything. The response procedure is in Alarm Response.');
    return out.join(' ');
  }

  // ============================================================ build static DOM
  function buildGauges() {
    var strip = $('gaugeStrip'); strip.innerHTML = ''; gaugeHist = {}; gaugeTrend = {};
    prof().gauges.forEach(function (g) {
      var el = document.createElement('div');
      el.className = 'gauge' + (g.lead ? ' lead' : '');
      el.setAttribute('data-scanner-hint', g.label + ' — reads the instrument (lagged/noisy/fallible), not the true value.');
      // Detail tier (#96): built from the generated manual reference rather than
      // authored twice — range, lag and the alarms this instrument drives are
      // already recorded there, per instrument, for every plant.
      el.setAttribute('data-scanner-detail', gaugeDetail(g));
      if (manualDoc('03_controls_and_indications')) {
        el.setAttribute('data-scanner-doc', '03_controls_and_indications');
        el.setAttribute('data-scanner-sec', '16.0');       // indication catalog
      }
      el.innerHTML =
        '<div class="g-label"><span>' + g.label + '</span><span class="g-trend trend-flat" data-trend></span></div>' +
        '<div class="g-valrow">' +
          '<div class="g-value" data-val>—</div>' +
          '<svg class="g-spark" viewBox="0 0 100 14" preserveAspectRatio="none"><polyline data-spark fill="none" stroke="#56657a" stroke-width="1.5"/></svg>' +
        '</div>' +
        '<div class="g-band"><span class="g-fill" data-fill style="display:none"></span><span class="needle" data-needle style="left:0%"></span></div>';
      el.id = 'gauge-' + g.id;
      strip.appendChild(el);
      gaugeHist[g.id] = [];
    });
  }

  function ctlGroup(g) {
    var el = document.createElement('div');
    el.className = 'cg' + (g.emergency ? ' emergency' : '');
    var inner = '<span class="cg-l">' + g.l + '</span><div class="cg-controls">';
    if (g.seg) {
      inner += '<div class="seg"' + (g.hint ? ' data-scanner-hint="' + esc(g.hint) + '"' : '') + '>';
      g.seg.forEach(function (b) {
        var attr = b.hold ? ' data-hold="' + b.hold + '"' : ' data-act="' + b.act + '"';   // hold = momentary (press-and-hold)
        if (b.arsync) attr += ' data-arsync="' + b.arsync + '"';   // AUTO/MAN mirror of an Automate channel (synced per broadcast)
        inner += '<button class="' + (b.on ? 'on ' : '') + (b.run ? 'run' : b.warn ? 'warn' : '') + '"' + attr + '>' + b.l + '</button>';
      });
      inner += '</div>';
      (g.extra || []).forEach(function (b) { inner += '<button class="btn" data-act="' + b.act + '"' + (b.title ? ' title="' + esc(b.title) + '"' : '') + '>' + b.l + '</button>'; });
    }
    if (g.num) {   // a control may have a slider AND buttons (e.g. a manual % + Auto)
      var n = g.num, cur = (ui.ctlVals[n.id] != null ? ui.ctlVals[n.id] : n.value);
      inner += '<input class="num-input mono" id="' + n.id + '" type="number" min="' + n.min + '" max="' + n.max + '" value="' + cur + '">' +
        '<button class="btn" data-act="' + n.act + '">' + (n.setL || 'Set') + '</button>';
    }
    inner += '</div>';
    el.innerHTML = inner;
    return el;
  }
  function esc(s) { return String(s).replace(/"/g, '&quot;'); }

  // The packed chart row's column map: series id → its index, which IS its position in
  // `prof().series`. Rebuilt on every plant change, next to the buffer clear that goes with
  // it — a stale index does not read as missing data, it reads as somebody else's trace.
  // `RD.ChartCols` publishes it for the board's vital tiles, which pull fine sub-samples out
  // of the same rows through the RD side channel (see TILE_SERIES in pwr_board_wiring.js).
  function buildSeriesIndex() {
    serCol = {}; serCols = 0;
    prof().series.forEach(function (s) { serCol[s.id] = serCols++; });
    RD.ChartCols = serCol;
  }

  /* ---- the TICK COLUMN of the Indications list ------------------------------------------
   * *(OWNER, 2026-08-08: "I would like a column to the left of the lables with a checkbox for
   * the strip chart. when you check this box it puts this value on the chart.")*
   *
   * THE TICK NOW MEANS "WATCH THIS", NOT "PLOT THIS" *(OWNER, 2026-08-12: "the check boxes
   * select what you see in the [strip chart] which is redundant because now the strip chart
   * has its own menu… they are going to be used for indications that I want to monitor.")*
   * — #477. The 2026-08-08 directive above was answered by this column because it was the
   * only surface there was; #454 then built the chart its own settings window, with a search
   * box and a SEPARATE selector for each side of every channel, and from that moment this
   * column was a strictly weaker duplicate of it. What the column had that the window does
   * not is a tick sitting on the row you are already reading — so that is what it keeps,
   * pointed at a list the reader curates instead of at the chart.
   *
   * The swatch stays and is now PASSIVE: it says "this channel is trending", which the tick
   * no longer answers and which is otherwise only visible in the chart's own window. It is
   * not a control — `pointer-events: none`, and clicking it hits the row, not the dot.
   *
   * A row with no series id renders an EMPTY cell of the same width rather than no cell: the
   * composite rows — "intact · 507 °F to damage", "SPRAY + FANS-SI", "BURNED" — are text, not
   * channels, and losing the column on those rows would step every label in the group sideways.
   */
  function monCell(serId) {
    if (!serId) return '<span class="plot-cell"></span>';
    var s = seriesById(serId), on = !!ui.monitor[serId], plotted = !!ui.series[serId];
    return '<span class="plot-cell" data-ser="' + serId + '">' +
           '<input type="checkbox" data-monitor="' + serId + '"' + (on ? ' checked' : '') +
           ' title="Watch this — copies the row to the Monitoring list at the top">' +
           (plotted && s ? '<i class="ser-swatch" style="background:' + s.c +
             '" title="Trending on the strip chart"></i>' : '') + '</span>';
  }
  function seriesById(id) {
    var a = prof().series;
    for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i];
    return null;
  }
  /* One pass over every tick cell in the document, setting BOTH of the things it shows: the
   * checkbox from `ui.monitor` and the swatch from `ui.series`. They come from different
   * places and change independently — a channel added in the chart-settings window must
   * light its dot here, and a row ticked here must not touch the chart — but they live in
   * one cell, so one function owns it.
   *
   * A channel is listed TWICE while it is monitored (its own row, and its copy in the block
   * at the top), which is why this sweeps the document rather than one list: unticking from
   * the duplicate has to clear the original's box too, and it is the same series either way.
   * Re-rendered rather than diffed because the cells are cheap and this runs on a click. */
  function syncIndCells() {
    document.querySelectorAll('.plot-cell[data-ser]').forEach(function (cell) {
      var id = cell.getAttribute('data-ser');
      var cb = cell.querySelector('input[data-monitor]');
      if (cb) cb.checked = !!ui.monitor[id];
      var plotted = !!ui.series[id], sw = cell.querySelector('.ser-swatch');
      if (plotted && !sw) {
        var s = seriesById(id);
        if (s) {
          sw = document.createElement('i'); sw.className = 'ser-swatch';
          sw.style.background = s.c; sw.title = 'Trending on the strip chart';
          cell.appendChild(sw);
        }
      } else if (!plotted && sw) { cell.removeChild(sw); }
    });
  }

  // ---- the INDICATIONS tab -------------------------------------------------------------
  // *(OWNER, 2026-08-08: "Lets change the graph tab to 'Indications' and this tells us all
  // the indications in the plant, categorized like the physcs tab. it should also have a
  // checkbox column to add it to the graph.")*
  //
  // Every channel the plant publishes, grouped by `series[].grp` — the same energy-path
  // spine the Physics tab and the Inject Failure list use, so all three read alike. Group
  // order is first-seen order in the profile, so the array IS the display order and there is
  // no second list to keep in step; `run_inspect` fails if an instrument exists with no
  // series, so the array cannot fall behind the engine either.
  //
  // WHAT IS LISTED HERE vs on Physics — the split is HR1's, not an arbitrary one. A series
  // with `get` is a CHANNEL (lag, noise, failable) and belongs here; a series with `ctl` is a
  // COMMANDED position, which the board displays and the operator reads, so it belongs here
  // too under its own group. A series with only `tru` has no channel at all — decay heat,
  // voiding, the loop pressure split — and its home is the Physics tab, where every one of
  // them has a row. A plant with NO physics panel (RBMK/BWR, on hold) lists everything, so
  // nothing becomes unreachable on those.
  var indRows = [];   // [{ el, ser }] in profile order — element refs cached at build time
  /* ONE LIST OF PAIRED ROWS (#439, spec §3) — indicated and true on the same line.
   *
   * It was two tabs. Side-by-side was never possible: Indications is ~93 rows, and two
   * tables in a ~360 px column is ~170 px each, unreadable at 1280 px. But the deciding
   * argument is not width — it is that DIVERGENCE IS NOW COMPUTED RATHER THAN SPOTTED. A
   * stuck valve used to announce itself only to somebody who thought to compare the right
   * pair of rows across two panels; here the software flags it.
   *
   * WHY THE DATA DID NOT MOVE. `PROFILES.pwr.series` (119 entries) and `prof().physics`
   * (46 curated rows, 43 of them bound to a series by `ser:`) both stay exactly where they
   * are, in the same order, under the same marker comments. `test/run_inspect.js` parses
   * ui/app.js AS TEXT between `'      series: ['` and `'------ Physics tab'`; moving or
   * reindenting either block silently empties that slice and the gate then passes on
   * nothing. This is a RENDERING merge, not a data merge — which is also why the physics
   * rows keep their hand-written `v()` prose for the true column: it is better than
   * `tru()` + `fmt()` (it prints "3.12 % · 9.4 MWt", not "3"), and it is already gated.
   *
   * HR1 guard: a view showing truth beside indication is a DEBUG view. The truth column is
   * suppressible and defaults OFF in mission and campaign modes — HR1 only teaches if the
   * operator is genuinely fooled.
   */
  var indPhysIdx = null;      // series id -> its curated physics row, if any
  function buildPhysIndex() {
    indPhysIdx = {};
    var groups = prof().physics || [];
    groups.forEach(function (g) {
      g.rows.forEach(function (r) { if (r.ser && !indPhysIdx[r.ser]) indPhysIdx[r.ser] = r; });
    });
  }
  // What KIND of row is this? The three the spec names, as filter chips:
  //   paired — an instrument and a true value both exist; they can disagree.
  //   ind    — derived or commanded channels with no true counterpart.
  //   phys   — true state with no instrument. This category IS a teaching artifact:
  //            it is the list of things the operator can never see.
  function rowType(s) {
    var hasInd = !!(s.get || s.ctl);
    var hasTru = !!(s.tru || (indPhysIdx && indPhysIdx[s.id]));
    return hasInd && hasTru ? 'paired' : hasInd ? 'ind' : 'phys';
  }
  // One row's markup. Shared by the list and by its Monitoring copies (#477) so a duplicate
  // is the SAME row, not a second rendering of one — the two could otherwise drift apart in
  // exactly the way that makes a watch list untrustworthy.
  function indRowHtml(s, dup) {
    // Same two-tier scanner copy the Physics rows carry (#350 item 3), and needed here for
    // the same reason: this is the densest list in the shell and rows like "OPΔT Margin" or
    // "Above P-9" are unreadable from the label alone. The block splits the summary on
    // ' — ', so the row label becomes its title.
    var cp = indicationCopy(s);
    var attrs = (cp.hint ? ' data-scanner-hint="' + esc(s.label + ' — ' + cp.hint) + '"' : '') +
                (cp.hint && cp.detail ? ' data-scanner-detail="' + esc(cp.detail) + '"' : '');
    return '<div class="num-line" data-rowtype="' + rowType(s) + '" data-ser="' + s.id + '"' +
           (dup ? ' data-mon-dup="1"' : '') + attrs + '>' + monCell(s.id) +
           '<span class="nk">' + s.label + '</span>' +
           '<span class="nv">—</span>' +
           '<span class="nv-true">—</span>' +
           '<span class="nv-warn" title="The instrument disagrees with the plant">⚠</span>' +
           '</div>';
  }
  function buildIndications() {
    var box = $('indicationsList'); if (!box) return;
    indRows = [];
    buildPhysIndex();
    loadMonitor();          // the watch list is per plant and outlives the session (#477)
    // EVERY series now, not just the instrumented ones: the physics-only rows are the
    // third row type, and dropping them would lose exactly the channels the merge exists
    // to show. (RBMK/BWR have no `physics` block at all — they land as ind/phys rows and
    // render as a plain list, which is what they had before.)
    var rows = prof().series.slice();
    // The Monitoring block is the FIRST child and is rewritten on its own — see
    // rebuildMonitor(). Emitted empty here so the container exists before anything ticks.
    var html = '<div id="indMonitor"></div>', grp = null;
    rows.forEach(function (s) {
      if (s.grp !== grp) {
        if (grp !== null) html += '</div>';
        grp = s.grp;
        html += '<div class="ind-grp">' + (grp ? '<h4>' + grp + '</h4>' : '');
      }
      html += indRowHtml(s, false);
    });
    if (grp !== null) html += '</div>';
    box.innerHTML = html;
    /* `:not(.ind-monitor)` is not decoration. The Monitoring block carries `.ind-grp` too —
     * it wants the same row metrics — so every `.ind-grp` selector reaches it as well, and a
     * bare `.ind-grp .num-line` here would splice the duplicates into `indRows` and pair each
     * cached element ref with the wrong series. It happens to be empty at this point in the
     * build; relying on that is one reorder away from a silent mismatch. */
    var lines = box.querySelectorAll('.ind-grp:not(.ind-monitor) .num-line'), n = 0;
    rows.forEach(function (s) {
      var el = lines[n++];
      indRows.push({ line: el, el: el.querySelector('.nv'), tel: el.querySelector('.nv-true'),
                     ser: s, phys: indPhysIdx[s.id] || null, type: rowType(s) });
    });
    rebuildMonitor();
    applyIndFilter();
    applyTruthMode();
  }
  /* ---- the MONITORING block (#477) ------------------------------------------------------
   *
   * The ticked channels, duplicated above every system group *(OWNER, 2026-08-12: "they place
   * a duplicate at the top of the indications panel above all the other indications so that I
   * can easily see my list that I want to monitor")*.
   *
   * ONLY THIS DIV IS REWRITTEN on a tick. Rebuilding the whole list would be simpler and is
   * wrong: it is ~120 rows and it would throw away the reader's scroll position — you tick a
   * row half way down the panel and the panel jumps to the top, which is the one thing a
   * watch list must not do to the person building one.
   *
   * ORDER IS PROFILE ORDER, not the order they were ticked. It matches the spine the rest of
   * the panel is in, so a channel sits in the same relative place in both copies; and it
   * avoids `pinOrder()`'s trap (see its comment) where the ORDER of a selection is carried by
   * the insertion order of an object's keys and a re-tick silently restores an old slot.
   *
   * NOTHING RENDERS WHEN NOTHING IS TICKED — no heading, no empty band. A section that is
   * always on screen and usually empty is one the reader stops seeing.
   */
  var monRows = [];
  function monitorSeries() {
    return prof().series.filter(function (s) { return !!ui.monitor[s.id]; });
  }
  function rebuildMonitor() {
    var box = $('indMonitor'); if (!box) return;
    monRows = [];
    var list = monitorSeries();
    if (!list.length) { box.innerHTML = ''; return; }
    var html = '<div class="ind-grp ind-monitor"><h4>Monitoring <span class="ind-mon-n">' +
               list.length + '</span></h4>';
    list.forEach(function (s) { html += indRowHtml(s, true); });
    box.innerHTML = html + '</div>';
    var lines = box.querySelectorAll('.num-line'), n = 0;
    list.forEach(function (s) {
      var el = lines[n++];
      monRows.push({ line: el, el: el.querySelector('.nv'), tel: el.querySelector('.nv-true'),
                     ser: s, phys: indPhysIdx[s.id] || null, type: rowType(s) });
    });
    // Paint immediately rather than waiting for the next broadcast: at 1x that is a second of
    // a new row reading "—", which reads as a broken row rather than a pending one.
    if (latest) renderIndications(latest);
  }
  // The true side of a row, formatted. Prefers the curated physics prose where one exists
  // for this series — see the note above.
  function seriesTrue(r, snap) {
    if (!snap || !snap.true_state) return null;
    try {
      if (r.phys && r.phys.v) return r.phys.v(snap.true_state, snap);
      if (r.ser.tru) return r.ser.fmt(r.ser.tru(snap.true_state));
    } catch (e) { /* a field this plant does not publish */ }
    return null;
  }
  /* Does the instrument disagree with the plant? (spec §3.)
   *
   * MEASURED FIRST, because a threshold is a claim that what it excludes is harmless.
   * At hot full power with nothing injected, 92 rows are comparable and the spread runs:
   *
   *     Cold Leg           551 °F   vs 550 °F     0.18 %   <- lag. not a disagreement
   *     Steam P            826 psi  vs 825 psi    0.12 %   <- lag
   *     Primary -> SG dT    29.3 °F vs 29 °F      1.02 %   <- rounding
   *     Letdown Flow        23 gpm  vs 31 gpm    25.81 %   <- a REAL disagreement
   *     Intermediate Range 2.0e-3 A vs 8.3e-3 A  75.90 %   <- a REAL disagreement
   *
   * A plain string comparison — the first version of this — flagged all five, permanently,
   * on a plant doing nothing wrong. A flag that is always lit teaches the player to ignore
   * it, which costs more than not having it. It also flagged `-0.0 DPM` against `0.0 DPM`,
   * which is the same number.
   *
   * So: relative, with a floor at the DISPLAYED precision. The band has to sit above lag
   * (0.18 %) and below the spec's own worked example — core exit 618 °F indicated against
   * 623 °F true, which is 0.8 % and must flag. 0.5 % is the middle of that gap, and the
   * floor ("more than one unit in the last digit you can see") means a reading can never be
   * flagged for a difference the player could not have seen on the board.
   *
   * Rows whose true side is curated physics prose are EXEMPT: "3.12 % · 9.4 MWt" against
   * "3 %" is a different rendering, not a different value.
   */
  var IND_DIV_REL = 0.005;                 // 0.5 % — see the measurements above
  function indNum(str) {
    if (str == null) return null;
    var m = String(str).replace(/,/g, '').match(/-?\d+(\.\d+)?(e[-+]?\d+)?/i);
    return m ? parseFloat(m[0]) : null;
  }
  /* The RAW pair behind a row: the number the instrument publishes and the number the
   * plant has. Compared instead of the rendered text, because the rendered text is where
   * this went wrong the first time: the PORV row displays `shut` against the curated prose
   * `OPEN · STUCK` — the spec's own headline example of a divergence — and a rule that
   * exempted every row with curated prose flagged nothing on it. Prose is for READING; the
   * comparison belongs on the values.
   *
   * AVERAGED OVER A SHORT WINDOW, NOT SAMPLED (#449). An instantaneous comparison flags a
   * noisy channel for ever. Measured over 300 s at hot full power: charging flow indicates
   * 30.45 ± 1.81 gpm against a true 30.64 ± 0.13 — a MEAN gap of 0.6 %, but individual
   * samples land 7 gpm out, which is 23 % and four times the threshold. Both charging and
   * letdown were flagged permanently on a healthy plant for exactly that reason.
   *
   * The window comes from `chartBuf`, which already carries both sides per sample, so this
   * reconstructs nothing: rebuilding the engine's signal-tapered noise model in the UI to
   * derive a per-channel sigma would be a second copy of a truth that already exists, which
   * is the shape #432 was. "Is it still off?" is also what an operator asks. */
  /* HOW FAR APART IS "FURTHER APART THAN THIS GAUGE WANDERS"? (#449.)
   *
   * A fixed relative band cannot answer that, and the first two attempts both failed on the
   * same channel. Measured, 300 s at hot full power, full stack:
   *
   *     charging flow   indicated 30.45 ± 1.81 gpm   true 30.64 ± 0.13   mean gap 0.6 %
   *
   * The MEAN gap is 0.6 % — the instrument is fine — but single samples land 7 gpm out,
   * which is 23 % and four times a 0.5 % threshold, so charging and letdown were flagged
   * permanently on a healthy plant. Averaging over 6 s did not help either: the noise is an
   * OU process with `noise_tau` = 8 s, so a window shorter than its own correlation time
   * averages almost nothing.
   *
   * Reading the declared sigma out of the config was the next idea and is worse: it comes to
   * 0.58 gpm against a measured 1.81, so the UI would encode a number that disagrees with
   * the instrument it describes — a second, wrong copy of a truth the data already carries.
   *
   * So the spread is MEASURED FROM THE DATA. `sd(indicated − true)` over the window IS the
   * channel's noise, because the true side is smooth; it self-calibrates to whatever the
   * instrument actually does, needs no config, and stays right if the noise model is ever
   * retuned. A row is diverged when the mean gap exceeds twice that spread — which is the
   * question an operator asks: "is it further off than this gauge normally wanders?"
   *
   * A STUCK instrument still flags fast: its reading stops moving while the plant does not,
   * so the gap grows while the spread does not. A saturated one (the intermediate range at
   * power, pegged at its 2e-3 A over-range ceiling) has sd = 0 and flags on any gap at all,
   * which is correct — it IS disagreeing, prototypically, and the row saying so is the
   * lesson. And a STATUS channel never reaches this code: a word against a word is compared
   * directly, so the PORV reading `shut` over an open valve flags on the instant.
   */
  var IND_AVG_SEC = 60;                  // 7.5 x the 8 s noise correlation time
  var IND_SPREAD_K = 2;                  // gap must exceed this many spreads
  function seriesRawPair(r, snap) {
    var s = r.ser, i = null, t = null;
    try { if (s.get && snap.instruments) i = s.get(snap.instruments); } catch (e) { /* not on this plant */ }
    try { if (s.tru && snap.true_state) t = s.tru(snap.true_state); } catch (e) { /* not on this plant */ }
    if (!(typeof i === 'number' && typeof t === 'number' && isFinite(i) && isFinite(t))) return null;
    var col = RD.ChartCols ? RD.ChartCols[s.id] : null;
    if (col != null && chartBuf.length > 4) {
      var t1 = chartBuf[chartBuf.length - 1].t, si = 0, st = 0, n = 0, d = [];
      for (var k = chartBuf.length - 1; k >= 0 && chartBuf[k].t >= t1 - IND_AVG_SEC; k--) {
        var row = chartBuf[k];
        var a = row.v ? row.v[col] : NaN, b = row.tv ? row.tv[col] : NaN;
        if (!isFinite(a) || !isFinite(b)) continue;
        si += a; st += b; d.push(a - b); n++;
      }
      if (n >= 5) {
        var md = d.reduce(function (x, y) { return x + y; }, 0) / n;
        var sd = Math.sqrt(d.reduce(function (x, y) { return x + (y - md) * (y - md); }, 0) / n);
        return { i: si / n, t: st / n, sd: sd, n: n };
      }
    }
    return { i: i, t: t, sd: 0, n: 1 };
  }
  function indLastDigit(str) {
    var s = String(str);
    var dec = s.match(/\.(\d+)/);
    var step = dec ? Math.pow(10, -dec[1].length) : 1;
    var exp = s.match(/e([-+]?\d+)/i);
    return exp ? step * Math.pow(10, parseInt(exp[1], 10)) : step;
  }
  function indDiverged(r, snap, shownInd) {
    var raw = seriesRawPair(r, snap);
    if (!raw) return false;                    // nothing to compare: not a paired row
    var d = Math.abs(raw.i - raw.t);
    if (d === 0) return false;
    // A STATUS channel is a 0/1 word, and there is no "close" for it — a light reading SHUT
    // over an open valve is the whole PORV lesson, so any difference is the divergence.
    // Detected by the RENDERING rather than by a flag on the series: `fmt` returning a word
    // instead of a number IS the definition of a status row here.
    if (indNum(shownInd) == null) return true;
    if (d <= indLastDigit(shownInd)) return false;       // invisible at the shown precision
    // Further apart than this gauge wanders — see seriesRawPair for the measurements.
    if (raw.sd > 0) return d > IND_SPREAD_K * raw.sd;
    // No history yet (or a dead-steady channel): fall back to the relative band.
    return d > IND_DIV_REL * Math.max(Math.abs(raw.i), Math.abs(raw.t));
  }
  /* One row painted. `memo` carries what a row costs to work out, keyed by series id, and is
   * the reason a monitored channel does not pay for itself twice: indDiverged() walks up to
   * 60 s of chartBuf per row, and the Monitoring copy asks it the same question about the
   * same channel in the same frame. It is also a correctness guard — a duplicate that
   * recomputed its own value could print a different number from the row it duplicates,
   * which is exactly the failure that makes a watch list not worth watching. */
  function paintIndRow(r, s, showTrue, memo) {
    var m = memo[r.ser.id];
    if (!m) {
      var txt = seriesLive(r.ser, s);
      var missing = (txt == null || txt === '—' || /NaN|Infinity/.test(txt));
      m = memo[r.ser.id] = { shown: missing ? '—' : txt, tshown: null, div: false };
      if (showTrue) {
        var tv = seriesTrue(r, s);
        m.tshown = (tv == null || /NaN|Infinity/.test(tv)) ? '—' : tv;
        m.div = missing ? false : indDiverged(r, s, txt);
      }
    }
    if (r.el.textContent !== m.shown) r.el.textContent = m.shown;
    if (!showTrue) return;                         // HR1: nothing about truth is computed
    if (r.tel.textContent !== m.tshown) r.tel.textContent = m.tshown;
    if (r.line.classList.contains('diverged') !== m.div) r.line.classList.toggle('diverged', m.div);
  }
  function renderIndications(s) {
    if (!indRows.length || !paneVisible('indications')) return;
    var showTrue = indTruth(), memo = {};
    indRows.forEach(function (r) { paintIndRow(r, s, showTrue, memo); });
    monRows.forEach(function (r) { paintIndRow(r, s, showTrue, memo); });
  }
  // ---- filter chips + the HR1 truth switch ---------------------------------------
  function applyIndFilter() {
    var box = $('indicationsList'); if (!box) return;
    box.setAttribute('data-filter', ui.indFilter || 'all');
    document.querySelectorAll('#indFilters [data-indfilter]').forEach(function (b) {
      b.classList.toggle('on', b.getAttribute('data-indfilter') === (ui.indFilter || 'all'));
    });
  }
  /* Truth OFF by default in mission and campaign modes (HR1, spec §3). Free play is where
   * the debug view belongs: exploring is when "what is it really doing?" is the question.
   * Inside instructed content the whole point is that the operator is genuinely fooled, so
   * a truth column beside every instrument would hand back the answer the lesson is asking
   * for — and it would do it silently, which is worse than not having the feature. */
  function indTruthDefault() { return !(ui.scenario || ui.follow); }
  function indTruth() { return ui.indTruth == null ? indTruthDefault() : ui.indTruth; }
  /* The "True values: shown" BUTTON was removed 2026-08-11 (owner, quoted in shell.html).
   *
   * What went is the manual override, NOT the HR1 rule underneath it: indTruthDefault()
   * still hides the physics column inside a scenario or a walkthrough, because handing the
   * operator the answer is the one thing instructed content cannot do. In free play — where
   * "what is it really doing?" is the whole question — both columns are simply always on,
   * which is what the headed layout is for. The column header follows the same switch, so a
   * mission shows a two-column list with two headings rather than an empty third track. */
  function applyTruthMode() {
    var box = $('indicationsList'); if (box) box.classList.toggle('show-true', indTruth());
    var h = $('indColHead'); if (h) h.classList.toggle('show-true', indTruth());
  }
  // One row's live reading, in the same words the chart chip uses — `fmt` is the series' own
  // formatter, so a value can never disagree with its trace. Reads the side the row IS: the
  // channel for an instrument, the demand for a commanded position, truth only when the
  // series has nothing else (the RBMK/BWR list-everything case).
  function seriesLive(s, snap) {
    try {
      if (s.get && snap.instruments) return s.fmt(s.get(snap.instruments));
      if (s.ctl && snap.control_state) return s.fmt(s.ctl(snap.control_state, setpointsOf(snap)));
      if (s.tru && snap.true_state) return s.fmt(s.tru(snap.true_state));
    } catch (e) { /* a channel this plant does not publish */ }
    return null;
  }
  // ------------------------------------------------- physics tab (MERGED, #439)
  // The Physics tab is gone; its rows render as the TRUE column of the merged list
  // (buildIndications above). The DATA is untouched — PROFILES[plant].physics keeps its
  // 46 curated rows, their authored v() prose and their scanner copy, and run_inspect
  // still parses the same block between the same marker comments. What is retired is the
  // second pane that showed them, and physRows with it.
  //
  // The three builders stay as no-ops rather than chasing down their call sites, exactly
  // as the Automate tab's did.
  function buildPhysics() {}

  // Is a Tools-block tab actually on screen? Generalised from physicsVisible() on
  // 2026-08-06 so renderAutomate can use the same test — a pane that is behind another
  // tab, or inside a collapsed card, is DOM nobody can see, and writing to it every
  // broadcast is pure cost. Matters most at the 20 Hz transient cadence, which is
  // exactly when the frame budget is tight.
  /* Visible == this pane is the selected tab. The `toolsCard.collapsed` half of this test
   * went with the accordion on 2026-08-11 (the Instructor became a tab): there is one strip
   * and one visible pane, so a pane cannot be both selected and hidden. */
  function paneVisible(name) {
    var pane = document.querySelector('.tabpane[data-pane="' + name + '"]');
    return !!(pane && pane.classList.contains('on'));
  }
  function physicsVisible() { return paneVisible('indications'); }   // the merged pane (#439)
  /* The performance readout, throttled to 1 Hz and only while the tab is open. It reads
   * ring buffers that are always filling, so the numbers are live whether or not anyone is
   * looking — but computing percentiles on every frame would put the profiler into its own
   * measurement, which is the one thing it must not do. */
  var _perfPaintedAt = 0;
  function renderPerf() {
    var box = $('perfRows'); if (!box || !RD.Perf) return;
    var now = Date.now();
    if (now - _perfPaintedAt < 1000) return;
    _perfPaintedAt = now;

    var p = RD.Perf.summary();
    var ms = function (st) { return st ? st.p50.toFixed(1) + ' / ' + st.p95.toFixed(1) + ' / ' + st.max.toFixed(1) : '—'; };
    var rows = [
      ['Physics', ms(p.step_ms) + ' ms', 'one broadcast of engine stepping (median / p95 / worst)'],
      ['Rendering', ms(p.render_ms) + ' ms', 'one DOM pass (median / p95 / worst)'],
      ['Budget used', p.budget_pct === null ? '—' : Math.round(p.budget_pct) + ' %', 'of the ' + p.nominal_ms + ' ms broadcast interval'],
      ['Broadcast gap', ms(p.interval_ms) + ' ms', 'actual spacing; well over nominal means the loop is slipping'],
      ['Frames', (p.fps === null ? '—' : p.fps.toFixed(0) + ' fps'), p.paints + ' painted, ' + p.coalesced + ' broadcasts merged into another frame'],
    ];
    var html = '';
    for (var i = 0; i < rows.length; i++) {
      html += '<div class="set-row"><span class="k" title="' + rows[i][2] + '">' + rows[i][0] +
        '</span><span class="mono">' + rows[i][1] + '</span></div>';
    }
    box.innerHTML = html;
    var v = $('perfVerdict');
    if (v) {
      txt(v, p.verdict);
      /* The WARP branch is tested FIRST and reads OK, not amber (#631): a WARP broadcast inside
       * its own 70 ms budget is the tier doing exactly what it was built to do, and the same
       * argument as the achieved-rate ruling applies — a colour that is warm on every machine
       * at the top rung trains the player to ignore it. The prefixes below are unchanged. */
      v.className = 'perf-verdict' +
        (/SPENDING THE WARP BUDGET/.test(p.verdict) ? ' ok' :
         /COMPUTE-BOUND/.test(p.verdict) ? ' warn' :
         /RENDER-BOUND|SLIPPING|DROPPED/.test(p.verdict) ? ' bad' :
         /healthy/.test(p.verdict) ? ' ok' : '');
    }
  }

  // renderPhysics is now the PERF READOUT only — the plant rows it used to paint are the
  // merged list's true column (#439). Kept as an entry point because renderPerf has to run
  // on the same cadence and from the same three call sites it always did.
  function renderPhysics() { if (paneVisible('indications')) renderPerf(); }

  // Order the catalog into the profile's `failGroups`, with a trailing catch-all.
  // NOTHING MAY VANISH: the membership table is hand-maintained, so a failure absent from
  // it renders under "Other" rather than being silently dropped — the #224 shape, where a
  // list-driven view quietly under-covers the artifact it is meant to present. A plant with
  // no table (RBMK/BWR, on hold) gets one unlabelled group and the old flat behaviour.
  function groupFailures(cat) {
    var groups = prof().failGroups;
    if (!groups) return [{ title: null, rows: cat }];
    var byId = {}; cat.forEach(function (f) { byId[f.id] = f; });
    var placed = {}, out = [];
    groups.forEach(function (g) {
      var rows = [];
      g.ids.forEach(function (id) { if (byId[id]) { rows.push(byId[id]); placed[id] = true; } });
      if (rows.length) out.push({ title: g.title, rows: rows });
    });
    var rest = cat.filter(function (f) { return !placed[f.id]; });
    if (rest.length) out.push({ title: 'Other', rows: rest });
    return out;
  }

  function buildFailures() {
    var list = $('failList'); list.innerHTML = '';
    groupFailures(service.layer.getFailureCatalog()).forEach(function (g) {
      if (g.title) {
        var h = document.createElement('div');
        h.className = 'fail-grp'; h.textContent = g.title;
        list.appendChild(h);
      }
      g.rows.forEach(function (f) { list.appendChild(buildFailRow(f)); });
    });
  }

  function buildFailRow(f) {
    var row = document.createElement('div'); row.className = 'fail-row'; row.id = 'fail-' + f.id;
    var catShort = f.category === 'safety_system' ? 'safety' : f.category;
    var html = '<div class="fail-head"><button class="fail-toggle" data-fail="' + f.id + '">Inject</button>' +
      '<span class="fail-name">' + f.display + '</span><span class="fail-cat ' + f.category + '">' + catShort + '</span></div>';
    /* what it does, in one line, and — for a failure that waits for a plant event — whether it
     * is armed or has fired (#818). The arm line is filled by renderFailures off the snapshot. */
    if (f.blurb) html += '<div class="fail-desc">' + mesc(f.blurb) + '</div>';
    if (f.armed_text) {
      html += '<div class="fail-arm" data-armfor="' + f.id + '" hidden></div>';
      row.setAttribute('data-arm', JSON.stringify({ armed: f.armed_text, fired: f.fired_text || '' }));
    }
    if (f.severity_meta) {
      var m = f.severity_meta;
      html += '<div class="fail-slider"><input type="range" min="0" max="100" value="' +
        Math.round((m.default - m.min) / (m.max - m.min) * 100) + '" data-sevfor="' + f.id + '">' +
        '<span class="sv mono" data-svlabel="' + f.id + '">' + m.label + ': ' + m.default + ' ' + m.unit + '</span></div>';
      row.setAttribute('data-meta', JSON.stringify(m));
    }
    /* SEVERAL SETTINGS (cold_water_injection, owner request 2026-12-09): one slider per
     * params_meta row, in the row's own unit and step — no 0-100 indirection, so the number
     * beside the slider IS the value sent. */
    if (f.params_meta) {
      f.params_meta.forEach(function (pm) {
        html += '<div class="fail-slider"><input type="range" min="' + pm.min + '" max="' + pm.max +
          '" step="' + (pm.step || 'any') + '" value="' + pm.default + '" data-parfor="' + f.id +
          '" data-par="' + pm.key + '" aria-label="' + mesc(pm.label) + '">' +
          '<span class="sv mono" data-parlabel="' + f.id + ':' + pm.key + '">' + mesc(pm.label) + ': ' +
          pm.default + ' ' + pm.unit + '</span></div>';
      });
      row.setAttribute('data-pmeta', JSON.stringify(f.params_meta));
    }
    row.innerHTML = html;
    return row;
  }

  // ---- Advanced instrument failure (Failures tab) — fail any single instrument
  // while the plant behind it stays real (the HR1 teaching tool): stuck / drift /
  // noisy / dead via set_instrument_failure {instrument_id, mode, value}. The
  // snapshot doesn't surface per-instrument failure state, so the applied list is
  // tracked UI-side and reset with the plant (an engine reset clears them anyway).
  var advFailed = {};
  var ADV_MODES = {
    stuck: { vlabel: 'Freeze at', note: 'instrument units — blank = freeze at the current reading' },
    drift: { vlabel: 'Rate', note: 'instrument units per second — blank = 1 % of its range per minute' },
    noisy: { vlabel: 'Multiplier', note: '× normal sensor noise (e.g. 5)', def: 5 },
    dead: null,   // no value — the reading bottoms out at range minimum
  };
  function buildAdvFail() {
    advFailed = {};
    var p = $('advFailPanel'); if (!p) return;
    var mp = manualProfile();
    var inds = (mp && mp.indications && mp.indications.length)
      ? mp.indications
      : Object.keys((latest && latest.instruments) || {}).map(function (k) { return { id: k, name: k }; });
    var opts = inds.map(function (i) { return '<option value="' + esc(i.id) + '">' + mesc(i.name || i.id) + '</option>'; }).join('');
    p.innerHTML =
      '<div class="row"><span class="k">Instrument</span><select id="advInstr">' + opts + '</select></div>' +
      '<div class="row"><span class="k">Mode</span><select id="advMode">' +
        '<option value="stuck">Stuck — frozen at a value</option>' +
        '<option value="drift">Drift — creeps away from truth</option>' +
        '<option value="noisy">Noisy — jitters around truth</option>' +
        '<option value="dead">Dead — bottoms out</option></select></div>' +
      '<div class="row" id="advValRow"><span class="k" id="advValLbl">Freeze at</span>' +
        '<input class="num-input mono" id="advVal" type="number" step="any"><span class="note" id="advValNote"></span></div>' +
      '<div class="actions"><button class="btn" id="advApply">Inject</button><button class="btn" id="advClearOne">Clear this instrument</button></div>' +
      '<div class="active-list" id="advActive"></div>';
    syncAdvVal();
  }
  function syncAdvVal() {
    var mode = $('advMode') ? $('advMode').value : 'stuck';
    var m = ADV_MODES[mode], row = $('advValRow');
    if (!row) return;
    row.style.display = m ? '' : 'none';
    if (m) {
      $('advValLbl').textContent = m.vlabel;
      $('advValNote').textContent = m.note;
      $('advVal').value = m.def != null ? m.def : '';
    }
  }
  function renderAdvActive() {
    var el = $('advActive'); if (!el) return;
    var ids = Object.keys(advFailed);
    el.textContent = ids.length
      ? '⚠ Failed: ' + ids.map(function (id) { return id + ' (' + advFailed[id] + ')'; }).join(', ')
      : '';
  }
  function advFailAction(apply) {
    var id = $('advInstr') && $('advInstr').value; if (!id) return;
    if (!apply) {
      /* the same law on the clear path: a REFUSED clear must not remove the row, or the panel
       * would report an instrument healed that is still failed */
      var rc = cmd({ action: 'clear_instrument_failure', instrument_id: id });
      if (rc && (rc.type === 'error' || rc.type === 'blocked')) return;
      delete advFailed[id]; renderAdvActive(); return;
    }
    var mode = $('advMode').value, m = ADV_MODES[mode];
    var c = { action: 'set_instrument_failure', instrument_id: id, mode: mode };
    if (m) {
      var v = parseFloat($('advVal').value);
      if (!isNaN(v)) c.value = v;
      else if (mode !== 'stuck') c.value = m.def;   // stuck: blank = current reading
    }
    /* THE RESULT DECIDES WHETHER THE ROW IS PAINTED (#564 item 3). This ran `cmd(c)` and then
     * recorded the failure UNCONDITIONALLY, so a refused injection flashed a command error AND
     * listed itself as "⚠ Failed: <id> (<mode>)" in the same press — three mutually
     * contradictory pieces of feedback (an error, a claim of success, and a healthy gauge) from
     * one click. `cmd()` returns the service's own result shape and has since #505; nothing
     * here read it. Only a command that was neither refused nor blocked has actually failed an
     * instrument. */
    var r = cmd(c);
    if (r && (r.type === 'error' || r.type === 'blocked')) return;
    advFailed[id] = mode; renderAdvActive();
  }

  /* updateSimSummary() IS GONE (#689). It wrote "plant · mode" into three places: #simPlantLbl
   * and #simModeLbl in the Sim tab's summary, and #simStatusText in the status bar under the
   * speed controls.
   *
   * IT HAD ALREADY BEEN DEAD, and that is the measurement that let #689's option A be taken
   * without argument. Its first line was `var lbl = $('simPlantLbl'); if (!lbl) return;` — and
   * #simPlantLbl / #simModeLbl left shell.html with the old Settings-panel summary, so the
   * function returned before the #simStatusText write on EVERY call. Measured in headless
   * Chromium on 2026-09-11 against the tree before this change: the bar read a literal "—".
   * Four render sites called it every broadcast for nothing.
   *
   * The dropped readout is not lost information: the walkthrough card names the leg it is
   * running at the top of the card, and a published build is always PWR2 (#523). If it is ever
   * wanted back, the honest home is the mission modal's own header, where it is read on open
   * (option C of the three costed on #689) — not on the Main Menu button, which the owner asked
   * for to make this corner SMALLER. */
  // ============================================================ display damping
  // RETIRED 2026-07-26 (#217). This applied a per-FRAME EMA to every instrument and
  // replaced s.instruments wholesale, so the whole board read damped values. Three
  // reasons it had to go:
  //
  //   1. It is a SECOND lag. The engine already models instrument lag properly —
  //      inside the physics step, on sim time (HR6). This one sat on top of it,
  //      uncontrolled and undocumented in any spec.
  //   2. It has no `dt` term, so the damping is FRAME-RATE DEPENDENT: a 120 Hz display
  //      damps twice as fast as a 60 Hz one. Instrument dynamics must be sim-time
  //      correct (HR6) — that is the whole reason lag lives in the engine step.
  //   3. It attenuated noise ~3x, so every sigma had to be inflated ~3x to survive it.
  //      Those same sigmas are what a `noisy` sensor FAILURE multiplies, so the
  //      inflation would have made failures wilder too. Tuning the physics to defeat a
  //      UI filter is backwards.
  //
  // Noise is now set per indication at the source (pwr_config instrument table), sized
  // against each readout's display step. One knob, in one place, sim-time correct.
  //
  // The no-op stub and its call site are gone as of 2026-07-27b (#158): an empty
  // function that every reader has to open the file to understand is worse than no
  // function. This comment is the part worth keeping — it says why the board does
  // NOT damp, which is the question someone will eventually come here to ask.

  // ============================================================ render snapshot
  // Rendering is coalesced onto requestAnimationFrame. The sim broadcasts from a
  // setTimeout (up to 20 Hz during a transient), and the per-tick DOM work is heavy
  // — the strip chart re-emits its whole SVG (and the value chips) via innerHTML
  // every frame. Mutating the DOM off the browser's paint cycle let the compositor
  // present a frame mid-rebuild on real GPUs, which showed up as the changing
  // numbers / chart / clock "strobing" — dispersing and reappearing — on the hosted
  // build, while software-rendered headless looked fine. Deferring the actual DOM
  // pass to rAF guarantees each frame is fully built before it composites, and
  // collapses multiple broadcasts landing within one frame into a single paint.
  // `latest` is still assigned synchronously so chat/command code reading it is
  // unaffected. The board (RD.PwrBoard) never had this problem — it updates SVG
  // attributes surgically rather than rebuilding markup — but it rides along fine.
  var _renderRaf = 0, _renderSnap = null;
  var _raf = window.requestAnimationFrame ? window.requestAnimationFrame.bind(window)
                                          : function (f) { return setTimeout(f, 16); };

  /* DRAIN THE FINE SUB-SAMPLES — and split them THREE ways.
   *
   * `takeFine()` CLEARS the service's buffer and has exactly ONE caller, which is this
   * function. Do not add a second: whoever calls it again gets the rows and the strip chart
   * silently loses them, and nothing would go red.
   *
   * IT RUNS SYNCHRONOUSLY WITH THE BROADCAST, not inside the rAF paint, and that is
   * load-bearing (#432). It used to sit at the top of renderNow, one animation frame later
   * than the broadcast that produced the rows — which is fine for the chart, whose rows carry
   * their own timestamps and are simply drawn late. It is NOT fine for the recorder, which is
   * a separate subscriber running in the same synchronous pass: it saw broadcast N's fine rows
   * during broadcast N+1, i.e. AFTER it had already recorded a sample at N's later timestamp,
   * so every one of them was older than the grid position and none could emit. Measured
   * before the move: `diagTick` received 1475 fine rows and the bundle came out with 35
   * samples, all from the broadcast fallback. Rows in, nothing recorded — the exact shape of
   * the bug being fixed, one layer up.
   *
   * The three consumers have different lifetimes, which is why this is a split and not a
   * shared variable. The strip chart may skip a frame (its own sample-grid gate) and must KEEP
   * the rows until it draws, so they accumulate in `pendingFine`. The board's vital tiles are
   * driven from a snapshot they cannot reach `service` from, so they get it through an RD side
   * channel — the house pattern for cross-file reach (RD.PWR_CONTROL, RD.PwrBoardInspect) —
   * and it accumulates in `pendingTiles` until a paint actually happens, since a coalesced
   * broadcast would otherwise overwrite a batch no frame had shown yet. The recorder consumes
   * and clears its own share on its own tick.
   */
  /* Drop the chart's history past `t`. On the snapshot, not in the paint: a rewound plant can run
   * past the old rows' times before a late paint compares them, and they then stay (seen as a dip
   * to 0 MWe after rewinding to a SCRAM's own checkpoint). Rows go by when they were READ (`at`);
   * their grid time is up to CHART_SAMPLE_SEC earlier, so one read just after the SCRAM is stamped
   * before it. Sub-samples still waiting for a paint go too. */
  var chartSnapSmooth = false;
  function dropChartFuture(t) {
    var gone = function (f) {
      if (f) f = f.filter(function (x) { return x.t <= t + 1e-9; });
      return f && f.length ? f : null;
    };
    while (chartBuf.length && chartBuf[chartBuf.length - 1].at > t + 1e-9) { chartBuf.pop(); chartSnapSmooth = true; }
    pendingFine = gone(pendingFine); pendingTiles = gone(pendingTiles); pendingDiagFine = gone(pendingDiagFine);
  }
  function drainFine() {
    var f = (service && service.takeFine) ? service.takeFine() : null;
    if (!f || !f.length) return;
    pendingFine = pendingFine ? pendingFine.concat(f) : f;
    pendingTiles = pendingTiles ? pendingTiles.concat(f) : f.slice();
    pendingDiagFine = pendingDiagFine ? pendingDiagFine.concat(f) : f.slice();
  }
  function render(s) {
    latest = s;
    _renderSnap = s;
    /* THE WALKTHROUGH PAUSE (#694) is a SERVICE fact, not a UI one — the service stops
     * itself (simulation_service.js `_serviceInstructorRequests`) the instant a checklist
     * step's fired event asks for it, before this render() call ever runs. What is missing
     * on the UI side is the NAMED hold: `pauseWhy`/`.bd-frozen`/the flashing play button all
     * key off `pauseSim(reason)` having been called, and nothing calls it just because
     * `service.running` went false out from under the UI. Detected here, on every render,
     * off the sticky `checklist.paused` flag (set with the step, cleared with it) rather
     * than an edge, so a late-joining render (a tab switch while already paused) still
     * catches it. `pausedFor` guards the re-entrant call once the hold is already named.
     *
     * MUST RUN BEFORE THE `metadata.running` RESTAMP BELOW, not after — measured by
     * injection: `pauseSim` -> `service.stop()` flips `service.running` false, but this
     * SNAPSHOT's own `metadata.running` was already assembled true. The restamp below exists
     * exactly to fix a stale `true` from live state; running it BEFORE this block would bake
     * the pre-pause `true` into `s.metadata.running`, and the board's own renderer trusts
     * that field (`pwr_board.js` `setRunning(!(s.metadata.running === false))`) — so it would
     * un-freeze itself on the very next queued render, reproducing the exact "queued broadcast
     * still in flight" trap the comment below is about, one line down from its own fix.
     *
     * THE RELEASE IS THE SAME LIVE CHECK, RUN BACKWARDS (#711). The take above is edge-armed
     * off `checklist.paused`; three of the four ways to end the running checklist — Reset,
     * a plant switch, and picking a different walkthrough from the list — never call
     * `releaseHold('walkthrough')` (only the checklist's own Continue/Rewind/Stop did, #694),
     * so the hold outlived the checklist that asked for it and the next plant loaded frozen
     * with no caution on screen. The #710 precedent is the shape to copy: don't enumerate the
     * hold at every place that might end it, ask whether the reason is STILL TRUE. Reset and a
     * plant switch both clear the instructor (`simulation_service.js` `selectPlant` ->
     * `instructor.unload()`), so `_cklWt` itself goes away; starting a different checklist loads
     * a fresh one with `paused: false` (`instructor_layer.js` `loadChecklist`). Either way this
     * same block sees `paused` no longer holding and lets go — one test covers the three named
     * gaps and any future exit nobody has written yet, the same way the take already does. */
    var _cklWt = s && s.instructor && s.instructor.checklist;
    if (_cklWt && _cklWt.paused) { if (!pausedFor('walkthrough')) pauseSim('walkthrough'); }
    else if (pausedFor('walkthrough')) releaseHold('walkthrough');
    cklBeatSync(s);   // `beat_s`: before the auto-speed and the `running` restamp, like the hold above
    /* THE WALKTHROUGH'S OWN PACING (#796) — here, in the broadcast path, NOT in the rAF paint.
     * `renderNow` is one frame late and can be skipped entirely when paints coalesce (#432's
     * recorder: 1475 rows in, 35 out), and a speed change that lands a frame late at 600× is 600
     * plant-seconds of overshoot. It sits beside the pause block for the same reason: both are
     * the walkthrough asking the clock for something, both restamp the snapshot they change. */
    syncCklAutoSpeed(s);
    syncFailuresTab(s);
    /* THE SNAPSHOT'S `running` FLAG IS STAMPED AT ASSEMBLY AND CAN BE STALE BY THE TIME IT
     * IS DRAWN. Re-stamp it from the live service here, which is the one place every
     * renderer downstream reads it from.
     *
     * Without this the board un-freezes itself: syncPlayBtn pushes setRunning(false) the
     * instant the player pauses, and then any re-render of a snapshot ASSEMBLED WHILE
     * RUNNING — a tab switch, a pane reveal, a queued broadcast still in flight — calls
     * setRunning(true) again off `metadata.running` and the animations resume behind a
     * paused clock. Measured: `.bd-frozen` present 200 ms after the pause and absent a
     * second later, with 105 board animations running. The push was right and a stale
     * snapshot was overwriting it. */
    if (s && s.metadata && service) s.metadata.running = !!service.running;
    if (s && s.metadata) dropChartFuture(s.metadata.sim_time);   // before drainFine: the service's own buffer restarts clean
    drainFine();
    // Perf sampling (ui/perf.js). The service measured its own physics loop and left it on
    // the instance; pair it here with the render cost so the two stages can be told apart —
    // which is the only way to answer "is the flicker compute or something else".
    if (RD.Perf) {
      try {
        /* The PACING block rides along since #631. Without it the verdict cannot tell a WARP
         * broadcast spending its 70 ms budget on purpose from a page that cannot keep up:
         * both are "the physics used most of the interval", and only the tier says which. */
        RD.Perf.broadcast(service._perfStepMs,
          (s.metadata && s.metadata.broadcast_ms) || service.broadcastMs,
          (s.metadata && s.metadata.pacing) || null);
      } catch (e) { /* a profiler must never break the sim */ }
    }
    if (_renderRaf) {
      // A paint is already queued and will use the newer snapshot — so this broadcast
      // never gets a frame of its own. Worth counting: it means the screen is showing
      // fewer plant states than the plant produced, which is what "flicker" often is.
      if (RD.Perf) { try { RD.Perf.dropped(); } catch (e) {} }
      return;
    }
    _renderRaf = _raf(function () {
      _renderRaf = 0;
      var snap = _renderSnap; _renderSnap = null;
      if (!snap) return;
      // #613: on a slow machine the pipe-flow clock stops requesting its own frames and steps
      // here, once per painted broadcast. A no-op until std_pipe latches that mode.
      if (window.StdPipe && StdPipe.paintTick) { try { StdPipe.paintTick(); } catch (e) {} }
      if (!RD.Perf) { renderNow(snap); return; }
      var t0 = RD.Perf.renderStart();
      try { renderNow(snap); } finally { RD.Perf.renderEnd(t0); }
    });
  }
  function renderNow(s) {
    // `rawIns` used to mean "captured BEFORE display damping". There is no damping
    // any more (#217), so it is simply the instruments — kept as a named local
    // because the chart paths below read it a few times (#158).
    var rawIns = s.instruments;
    clockZero = (s.metadata.start_script && s.metadata.start_script.starts_at) || 0;
    txt($('clock'), alarmClock(s.metadata.sim_time));
    $('clock').classList.toggle('running', s.metadata.running);
    $('clock').classList.toggle('accel', s.metadata.time_acceleration > 1);

    // Cross-plant transition guard: when a scenario switches the plant (e.g.
    // a ?scenario= deep link), the new plant's first snapshots can land while
    // ui.plant / the gauge-chart profile still describe the old one — every
    // profile-bound reader would throw on the foreign instrument set. Catch
    // up the UI instead of rendering the mismatch.
    var snapPlant = uiPlantOf(s.metadata.plant_id);
    if (snapPlant && ui.plant && snapPlant !== ui.plant) {
      // An old plant's sub-samples must not reach a new one — and since #432 that means all
      // three shares, not just the tiles'. The recorder's row is packed over the OLD plant's
      // field list, so a leaked row would write one plant's numbers into another's columns.
      RD.ChartFine = null; pendingTiles = null; pendingDiagFine = null;
    afterPlantChange(); return;
    }

    // The fine sub-samples were drained in `render`, synchronously with the broadcast — see
    // drainFine(). The board's vital tiles read this frame's share here.
    RD.ChartFine = pendingTiles;
    pendingTiles = null;

    checkPlantHeld(s);

    applyUiPolicy(s);
    renderGauges(s);
    renderAlarms(s); renderInstructor(s); renderFailures(s);
    // alarm tint on the CSF gauge strip while anything is unacknowledged
    $('gaugeStrip').classList.toggle('alarm-tint', s.alarms.some(function (a) { return a.state === 'active_unacknowledged'; }));
    // auto-switch to Diagram the moment a scram fires (legacy views only).
    // Reads the rps_scrammed STATUS INSTRUMENT (HR1) — it reflects manual
    // scrams too, unlike rps_state.scrammed which latches only on trips.
    var scramInd = !!(s.instruments.rps_scrammed != null ? s.instruments.rps_scrammed : s.rps_state.scrammed);
    if (ui.plant !== 'pwr' && scramInd && !lastScrammed && ui.view !== 'diagram') setView('diagram');
    renderPlantDisplay(s);
    renderPhysics(s);
    renderIndications(s);   // both panes no-op unless they are actually on screen
    // The chart-settings window's live values (#454). Same no-op-unless-visible rule, and
    // the same reason it is here rather than on a timer: it must move when the plant moves.
    // The window pauses the plant, so in practice it shows the reading the plant was at
    // when it opened — which IS the current value, and the point of pausing.
    renderChartSettings(s);
    // INSIDE the rAF, not as their own subscribers (2026-08-06). The rationale above says
    // a DOM write off the paint cycle "let the compositor present a frame mid-rebuild on
    // real GPUs ... dispersing and reappearing ... while software-rendered headless looked
    // fine" — which is exactly the blank/blink the owner reports, and exactly why no
    // headless probe in this repo could reproduce it. Only `render` was ever wrapped;
    // these two kept writing straight from the broadcast's setTimeout.
    renderAutomate(s);
    inspectLiveTick(s);
    // diagTick's ACCUMULATION stays a synchronous subscriber — it diffs alarm states and
    // must not miss a broadcast. Only its readout belongs in the paint cycle.
    diagReadout();
    lastScrammed = scramInd;

    // Time moved backwards (a rewind, or a walkthrough/scenario reset): the rows went when the
    // snapshot arrived (dropChartFuture); snap the gauge smoothing too — easing a display value
    // across a time jump shows numbers that were never real.
    if (chartSnapSmooth) { smoothed = {}; chartSnapSmooth = false; }
    // Record ONE VALUE PER SERIES per sample — instrument in `v`, true state in `tv` —
    // rather than a copy of the whole instrument + true_state dicts. The chart only ever
    // reads the plotted quantities, and the buffer holds 30 min of SIM TIME, so keeping
    // the full dicts cost ~100 MB (and carrying truth alongside would have doubled it).
    // Both sources are recorded regardless of the current mode, so toggling
    // Learning↔Realistic re-traces the history it already has instead of starting over.
    //
    // DECIMATED to CHART_SAMPLE_SEC, and that is not an optimisation — it is what makes
    // the 2026-08-03 series expansion affordable. MEASURED at the buffer's cap (1800 s of
    // sim time at the 10 Hz normal broadcast = 18000 rows): 16 series cost 10.2 MB and 51
    // cost **75.8 MB**, because the cost is per stored property and the series list
    // tripled. Two changes bring it back:
    //   · this gate — one row per CHART_SAMPLE_SEC of SIM time rather than one per
    //     broadcast. It is keyed on sim time, not on a broadcast COUNT, so it is invariant
    //     under timeAcceleration and under the 100→50 ms transient cadence: at any
    //     acceleration where the sim advances more than one interval per broadcast nothing
    //     is dropped at all.
    //
    //     RATE 0.5 → 0.2 s ON 2026-08-05 *(OWNER: "the current polling rate is too slow")*,
    //     so the cap is 9000 rows rather than 3600 and the trace advances 5× a second
    //     instead of twice. COST, and it is an EXTRAPOLATION rather than a fresh
    //     measurement — say so rather than implying otherwise: the recorded figure below is
    //     8.8 MB for 3600 rows at 51 series, which is linear in rows, so 9000 rows is about
    //     **22 MB**. That is well under the 75.8 MB this decimation was introduced to avoid,
    //     but it is three times the previous budget. I could not reproduce the 51-series
    //     worst case headlessly (the series toggles are not addressable from outside the
    //     board), so if the buffer is ever suspected again, measure it there before assuming
    //     this line is still true.
    //   · chartSample only writing the sides a series actually HAS (see there).
    // Re-measured after both: **8.8 MB** for 51 series — LESS than the 10.2 MB the old
    // 16-series buffer cost, with three times the quantities. The resolution cost is nil
    // in practice: the widest window is 1800 s across ~400 px of plot, so 2 Hz is still
    // ~9x oversampled.
    // SAMPLE TIMES ARE QUANTISED TO THE GRID, not taken as whatever sim_time happened to
    // cross the gate (2026-08-05). The old form stamped the row with the raw `sim_time` of
    // the first broadcast past the interval, so spacing was irregular — at 1x the broadcast
    // is 0.1 s of sim time, but the transient cadence is 0.05 s and any acceleration makes
    // the step arbitrary — and `t1` (hence the whole x-axis, `t0 = t1 - window`) advanced by
    // a DIFFERENT amount each time. That is the second half of the owner's report: "the
    // polling shifted with time so it shows different polled times of the line each polling
    // time." On the grid, t1 advances in exact CHART_SAMPLE_SEC steps and the window scrolls
    // evenly.
    var gridT = Math.floor(s.metadata.sim_time / CHART_SAMPLE_SEC) * CHART_SAMPLE_SEC;
    var lastT = chartBuf.length ? chartBuf[chartBuf.length - 1].t : null;
    /* NO NEW ROW → REDRAW ONLY IF SOMETHING ELSE CHANGED (the 2026-08-31 bug report:
     * 4.7 fps, render 29 ms avg, RENDER-BOUND). drawChart rebuilds the whole SVG via
     * innerHTML, and this path used to call it on EVERY broadcast — at the 10 Hz normal
     * cadence with a row landing only each 0.2 s of SIM time, most of those rebuilds were
     * pixel-identical (all of them at 1× only re-plot the same buffer; profiled: drawChart
     * was the largest JS consumer and ~40% of a core sat in native style/layout/parse).
     * chartDrawKey() names every input that can change the picture WITHOUT a new row: the
     * buffer identity, the window, a new event for the SOE ribbon. Everything else that
     * moves the chart (cursor, resize, series/settings, rewind) already calls drawChart()
     * itself, unconditionally — this gate exists on the broadcast path alone. */
    if (lastT != null && gridT - lastT < CHART_SAMPLE_SEC - 1e-9) {
      if (chartDrawKey() !== chartDrawnKey) drawChart();
      return;
    }
    var one = chartSample(rawIns, s.true_state, s.control_state, setpointsOf(s));
    var sv = one.v, stv = one.tv;
    // NO SEEDED HISTORY. A fresh buffer starts EMPTY and fills from the right — the #237
    // flat seed and the 30-minute background pre-seed run that replaced it were both removed
    // *(OWNER RULING, 2026-08-21: selected "All flat seeds everywhere" [be removed] from
    // options I wrote — reversing #237 and the 2026-08-01 preseed ruling)*. The pre-seed's
    // hidden 10× SimulationService froze the UI for ~1-2 min per plant select on PWR2
    // (#501: 0.9 fps, continuous 1.9 s long tasks — its slice size was calibrated to the
    // old engine's tick cost). drawChart renders < 2 rows as the deliberate "waiting" lane
    // stack, and the axis spans ui.window regardless of buffer, so empty is a first-class
    // state, not a blank screen.
    // FINE SUB-SAMPLES FIRST, then the broadcast instant. The service samples the plant on a
    // fixed SIM-time interval inside its step loop (see setFineSampler there), so the chart's
    // resolution stops depending on time acceleration: at 60× a broadcast carries 6 s of sim
    // and hands over ~30 samples instead of the single one it used to. Each carries its own
    // sim time and is quantised onto the same grid as the broadcast row, so they interleave
    // with the existing history rather than forming a second series.
    //
    // Guarded against going backwards: a rewind or a reset clears the service's buffer, but a
    // sample that predates the newest row would still splice the plant onto the wrong time.
    var fine = pendingFine; pendingFine = null;
    if (fine) {
      for (var fi = 0; fi < fine.length; fi++) {
        var fg = Math.floor(fine[fi].t / CHART_SAMPLE_SEC) * CHART_SAMPLE_SEC;
        var fLast = chartBuf.length ? chartBuf[chartBuf.length - 1].t : null;
        if (fLast != null && fg - fLast < CHART_SAMPLE_SEC - 1e-9) continue;
        if (fg >= gridT) continue;                       // the broadcast row below owns that instant
        var fr = fine[fi];
        // lo/hi are the EXTREMES over the sub-interval the service folded, so a transient
        // between fine samples still leaves a mark (see CHART_SUB_MAX there). Carried onto
        // the row; drawChart bands them.
        chartBuf.push({ t: fg, at: fr.t, v: fr.v, tv: fr.tv, lo: fr.lo, hi: fr.hi, tlo: fr.tlo, thi: fr.thi });
      }
    }
    chartBuf.push({ t: gridT, at: s.metadata.sim_time, v: sv, tv: stv });
    var cutoff = gridT - CHART_RECORD_SEC;   // retain the widest window on offer at this speed
    while (chartBuf.length > 2 && chartBuf[0].t < cutoff) chartBuf.shift();
    // THIN THE OLD HALF rather than shortening the memory. Retention has to cover the widest
    // window the current speed offers — 27 days of sim at 3600× — and at 0.2 s that is
    // millions of rows. Recent history stays at full resolution and the older half is halved
    // whenever the budget is exceeded, which is what a strip chart's paper does anyway: the
    // part you are reading is fine, the part scrolling away is coarse. Cost is bounded at
    // CHART_ROW_BUDGET rows at ANY acceleration or window.
    while (chartBuf.length > CHART_ROW_BUDGET) {
      var keep = [], half = chartBuf.length >> 1;
      for (var ti = 0; ti < chartBuf.length; ti++) {
        if (ti >= half || (ti & 1) === 0) keep.push(chartBuf[ti]);
      }
      if (keep.length === chartBuf.length) break;   // cannot thin further — bail rather than spin
      chartBuf = keep;
    }
    drawChart();
  }

  // ---- ONE chart sample -------------------------------------------------------------
  // The single place a chart row is composed (the 30-minute preseed that shared it is
  // gone, #501). Records ONE VALUE PER SERIES — instrument in `v`, true state in
  // `tv` — rather than a copy of the whole instrument + true_state dicts: the chart only
  // ever reads the ~15 plotted quantities and the buffer holds 30 min at frame rate, so
  // keeping the full dicts cost ~100 MB (and carrying truth alongside would have doubled
  // it). Both sources are recorded regardless of the current mode, so toggling
  // Learning↔Realistic re-traces the history it already has instead of starting over.
  // A series supplies `get` (instrument), `tru` (true state), `ctl` (commanded position),
  // or some combination — see the PROFILES comment.
  //
  // A SIDE THAT DOES NOT EXIST IS NaN, not an absent key — that is what the packing changed.
  // In the id-keyed shape, leaving a key out was the saving (a stored `null` cost exactly as
  // much as a real number); in a fixed-width row every column exists and NaN is the "no
  // sample" marker. Every reader already rejects it, because they all guard on `isFinite`
  // rather than on `!= null`. A `ctl` series lands in `v` alone — a demanded valve position
  // has no instrument-vs-truth split to preserve, and `seriesTruth` returns false for it
  // because it declares no `tru`.
  // { channel id: setpoint } off a snapshot — the same shape the service's fine sampler is
  // handed (ControlLayer.getSetpoints), for the `ctl` series that read one.
  function setpointsOf(snap) {
    var o = {}, ch = (snap && snap.automation && snap.automation.channels) || [];
    for (var i = 0; i < ch.length; i++) o[ch[i].id] = ch[i].setpoint;
    return o;
  }
  function chartSample(rawIns, trueState, ctlState, setpoints) {
    // RAW instruments — no display smoothing on the chart. This used to clone the dict per
    // sample to graft `xenon_pct_eq` in, which was propping up a `get` on a series that has
    // no instrument; the series dropped its `get` (see there) and `seriesTruth` already
    // traces truth in both modes for any channel-less series, so the clone is gone with it —
    // one fewer object allocation in the sampler, which runs up to 240 times a broadcast.
    var chartIns = rawIns;
    var v = new Float64Array(serCols), tv = new Float64Array(serCols);
    v.fill(NaN); tv.fill(NaN);
    prof().series.forEach(function (ser, i) {
      if (ser.ctl) {
        if (ctlState) { try { var c = ser.ctl(ctlState, setpoints); if (c != null) v[i] = c; } catch (e0) { /* NaN */ } }
        return;
      }
      if (ser.get) { try { var a = ser.get(chartIns); if (a != null) v[i] = a; } catch (e) { /* NaN */ } }
      if (ser.tru && trueState) { try { var b = ser.tru(trueState); if (b != null) tv[i] = b; } catch (e2) { /* NaN */ } }
    });
    // THIRD SIDE: the bug-report recorder's fields, in RAW true-state units (#432). It cannot
    // read `tv` instead — two series here scale for DISPLAY (`steam_flow`/`fw_flow` are
    // `* 100`), so riding those columns would silently change the bundle's units and make an
    // old report and a new one disagree by 100× on the same quantity. Ten (fourteen on PWR2,
    // #702) doubles beside two 96-wide arrays; the cost in this function is the call, not the
    // packing. `engId()`, not `ui.plant` — see the #702 comment on `diagReset`.
    return { v: v, tv: tv, dv: RD.DiagRecorder.pack(engId(), trueState) };
  }

  // Held between frames, per gauge: the LATCHED band, so a reading parked on a setpoint
  // cannot toggle the class at the broadcast rate. `.gauge.alarm .g-value` carries a
  // `gauge-alarm-flash` animation and `.warn`/`.alarm` swap the bar colour, so a class
  // that flips 20x a second in a transient reads as an irregular strobe on the vital
  // strip — the owner's 2026-08-06 report, of which this is one contributor.
  //
  // Same latch-with-release-deadband the strip chart already uses (`seriesAlarmed`, below):
  // once in a band you stay in it until the reading comes 5 % of full scale back OUT.
  // Entry thresholds are untouched, so nothing annunciates later than it did.
  var gaugeBand = {};
  function gaugeState(g, raw) {
    var full = Math.abs((g.max != null ? g.max : 1) - (g.min != null ? g.min : 0)) || 1;
    var dead = full * 0.05;
    var was = gaugeBand[g.id] || 'normal';
    function hit(hi, lo, band) {
      // widen by the deadband only for the band we are ALREADY in — that is what makes
      // it a release hysteresis rather than a lowered setpoint
      var slack = (was === band) ? dead : 0;
      if (hi != null && raw >= hi - slack) return true;
      if (lo != null && raw <= lo + slack) return true;
      return false;
    }
    var st = hit(g.danger, g.danger_lo, 'alarm') ? 'alarm'
           : hit(g.caution, g.caution_lo, 'warn') ? 'warn'
           : 'normal';
    gaugeBand[g.id] = st;
    return st;
  }
  function renderGauges(s) {
    prof().gauges.forEach(function (g) {
      var root = $('gauge-' + g.id); if (!root) return;
      var raw;
      // A cross-plant transition (e.g. a ?scenario= deep link that switches
      // the plant) can deliver one snapshot from the NEW plant to the OLD
      // profile's gauges — read defensively or the whole render pass dies.
      try { raw = g.raw(s); } catch (e) { raw = null; }
      if (raw == null || isNaN(raw)) { txt(root.querySelector('[data-val]'), '—'); return; }
      // Auto-ranging gauge: a gauge may pick a different scale/bands from the reading
      // (e.g. Tavg swaps to a wide LOW-RANGE scale in cold shutdown to save a second gauge).
      // It is handed the WHOLE SNAPSHOT as well, because a band can be a function of the plant
      // rather than of the needle: the pressurizer level caution follows the running level
      // PROGRAM (#676), which is a control_state field, not something `raw` can imply.
      var eff = g.autorange ? Object.assign({}, g, g.autorange(raw, s) || {}) : g;
      var lblSpan = root.querySelector('.g-label span');
      if (lblSpan && eff.label && lblSpan.textContent !== eff.label) lblSpan.textContent = eff.label;
      var st = gaugeState(eff, raw);
      root.classList.toggle('warn', st === 'warn');
      root.classList.toggle('alarm', st === 'alarm');
      var disp = g.dim ? conv(raw, g.dim) : raw * (g.mul || 1);
      var units = g.dim ? unit(g.dim) : g.units;
      setHTML(root.querySelector('[data-val]'), disp.toFixed(g.dp) + '<span class="g-units"> ' + units + '</span>');
      var frac = (raw - eff.min) / (eff.max - eff.min), cf = Math.max(0, Math.min(1, frac));
      root.querySelector('[data-needle]').style.left = (cf * 100) + '%';
      // single dim bar track; colored fill (to the needle) only when in a band
      var fill = root.querySelector('[data-fill]');
      if (st !== 'normal') { fill.style.display = 'block'; fill.style.width = (cf * 100) + '%'; fill.style.background = st === 'alarm' ? 'var(--bar-alarm)' : 'var(--bar-warn)'; }
      else fill.style.display = 'none';
      // trend + sparkline — keep a rolling 1-minute (sim-time) window, not a fixed
      // sample count, so the mini chart spans the same minute at any time-accel.
      var h = gaugeHist[g.id], now = s.metadata.sim_time;
      while (h.length && h[h.length - 1].t > now + 1e-9) h.pop();   // drop samples ahead of us (rewind)
      // No flat seed on a fresh gauge — the sparkline fills live from the right, like the
      // strip chart (#501: the #237 seeds were all removed, owner ruling 2026-08-21). The
      // trend arrow's h.length > 4 gate simply waits the few seconds it takes to earn one.
      h.push({ t: now, v: raw });
      while (h.length > 1 && h[0].t < now - 60) h.shift();          // 60 s window
      // #237: deadband + hysteresis on the trend arrow. The old rule (0.2 % of
      // range over 5 samples) lit ▲/▼ from noise-scale drift at steady state —
      // and an arrow that is sometimes lit at steady state teaches players to
      // ignore arrows. New rule: light only when the DISPLAYED value has moved
      // at least one least-significant display digit across the whole 60 s
      // window; clear again below half that (re-entry hysteresis) or when the
      // drift direction flips, so a value dithering on the boundary can't strobe.
      var tr = root.querySelector('[data-trend]');
      if (h.length > 4) {
        var dNow = g.dim ? conv(h[h.length - 1].v, g.dim) : h[h.length - 1].v * (g.mul || 1);
        var dThen = g.dim ? conv(h[0].v, g.dim) : h[0].v * (g.mul || 1);
        var dd = dNow - dThen, stepU = Math.pow(10, -(g.dp || 0));
        var t0 = gaugeTrend[g.id] || 0, t1 = t0;
        if (dd >= stepU) t1 = 1;
        else if (dd <= -stepU) t1 = -1;
        else if (Math.abs(dd) < stepU * 0.5 || (t0 === 1 && dd < 0) || (t0 === -1 && dd > 0)) t1 = 0;
        gaugeTrend[g.id] = t1;
        // textContent replaces the text node even when the glyph is identical, and the
        // trend only changes when the arrow flips — measured 875 replacements in 10 s.
        txt(tr, t1 > 0 ? '▲' : t1 < 0 ? '▼' : '▶');
        var trCls = 'g-trend ' + (t1 > 0 ? 'trend-up' : t1 < 0 ? 'trend-down' : 'trend-flat');
        if (tr.className !== trCls) tr.className = trCls;
      }
      var vals = h.map(function (p) { return p.v; });
      var mn = Math.min.apply(null, vals), mx = Math.max.apply(null, vals), rng = (mx - mn) || 1;
      var pts = h.map(function (p, i) { return (i / Math.max(1, h.length - 1) * 100).toFixed(1) + ',' + (13 - (p.v - mn) / rng * 12).toFixed(1); }).join(' ');
      root.querySelector('[data-spark]').setAttribute('points', pts);
    });
  }

  // Quiet board: color reserved for DEVIATION. Abnormal (open/stopped/yes) → red;
  // off-normal-but-not-failed actuation (active/on) → amber; everything normal
  // (closed/running/no/off/standby) stays dim. No green for "currently fine".
  function boolClass(word) {
    var w = String(word).toLowerCase();
    if (/open|stopped|yes/.test(w)) return 'q-alarm';
    if (/^active$|^on$/.test(w)) return 'q-caution';
    return 'q-normal';
  }

  // (Reactivity and reactor period were removed from the board, 2026-08-04 / 2026-12-09.)

  // Friendly cause for the Reactor Trip alarm, keyed by rps_state.last_trip_reason
  // ("<instrument> <direction>", set in control_kernel on the first trip to fire).
  // Falls back to a cleaned-up raw string so a newly-added trip still reads sensibly.
  var TRIP_CAUSE = {
    'power_range high':        'Hi Neutron Flux',
    'source_range high':       'Source Range Hi Flux',
    'intermediate_range high': 'Intermediate Range Hi Flux',
    'tavg high':               'Hi Coolant Temp (Tavg)',
    'primary_pressure high':   'Hi RCS Pressure',
    'primary_pressure low':    'Lo RCS Pressure',
    'pzr_level low':           'Lo Pressurizer Level',
    'sg_level low':            'Lo SG Level',
    'sg_level high':           'Hi SG Level (P-14)',
    'rcs_flow low':            'Lo RCS Flow',
    'manual scram':            'Manual Trip',
    /* THE SHIPPED PLANT'S OWN CAUSES (#670 operator pass 2, S-11). Every key above is the
     * RETIRED engine's "<instrument> <direction>" form, and PWR2 does not produce one of them:
     * `control_kernel` takes the cause from `engine.getTripCause()`, which on this plant is
     * `pr.trip_cause` — the protection table's ID (pwr2_protection.js). So all twelve of this
     * plant's causes fell through to the title-case fallback and the board printed
     * "Reactor Trip — Ot Delta T", which is what an operator saw and read as a typo. The same
     * inherited-table trap as #546/#557: the map was correct for the engine it was written
     * against and was never re-measured against the one that ships.
     *
     * The words are the engine's own `name` fields, put in the board's register (Title Case,
     * the abbreviation spelled out on the tile because the tile is all the operator gets).
     * `run_checklist_pwr2` asserts every id in pwr2_protection's table has a key here. */
    'ot_delta_t':              'Overtemperature Delta-T (OTΔT)',
    'op_delta_t':              'Overpower Delta-T (OPΔT)',
    'hi_pzr_press':            'Hi Pressurizer Pressure',
    'lo_pzr_press':            'Lo Pressurizer Pressure',
    'sr_high_flux':            'Source Range Hi Flux',
    'ir_high_flux':            'Intermediate Range Hi Flux',
    'hi_flux_lo':             'Power-Range Hi Flux (Low Setting)',
    'hi_flux_hi':              'Power-Range Hi Flux (High Setting)',
    'lo_flow':                 'Lo Reactor Coolant Loop Flow',
    'hi_pzr_level':            'Hi Pressurizer Level',
    'sg_lolo_level':           'Lo-Lo Steam Generator Level',
    'turbine_trip':            'Turbine Trip',   /* saves made before #933 only */
    'safety_injection':        'Safety Injection',
    'manual':                  'Manual Trip'
  };
  function tripCauseLabel(reason) {
    if (!reason) return null;
    if (TRIP_CAUSE[reason]) return TRIP_CAUSE[reason];
    return reason.replace(/_+/g, ' ').replace(/\s+/g, ' ').trim()
      .replace(/\b\w/g, function (c) { return c.toUpperCase(); });
  }

  // #237: annunciation timestamps. The snapshot's alarm records carry state but not
  // WHEN each came in, and post-event diagnosis ("did SG level high precede the
  // trip?") needs the sequence — so the UI stamps first-seen sim time per alarm.
  // Re-annunciation re-stamps (the entry clears when the alarm does), and a rewind
  // that lands before a stamp discards it (a stamp from the abandoned future).
  var alarmSeen = {}, alarmPrio = {};
  // Last rendered tile set, as a key. The stack is a wholesale `innerHTML` rebuild, and
  // rebuilding it on an UNCHANGED alarm list is what produced the transient flicker the
  // owner reported (2026-08-06): `.alarm-tile.unack.crit` carries a 0.9 s
  // `alarmCritFlash` animation, and destroying the element restarts that animation from
  // t=0. At the 20 Hz transient broadcast cadence the flash never advanced past its first
  // step — it strobed. Two more things rode on the same line: `.alarm-stack` has
  // `overflow:auto`, so `innerHTML =` reset `scrollTop` 20 times a second and the list
  // could not be scrolled during a flood; and a `click` only fires on the nearest common
  // ancestor of its mousedown and mouseup, so any ACK press that straddled a rebuild
  // resolved to `#alarmStack` — which carries no `[data-ack]` — and was silently DROPPED.
  // That last one is the "delay when clicking controls" half of the report, and it was a
  // LOST input rather than a slow one.
  // Same idiom as renderChecklist.
  var lastAlarmKey = null;
  /* THE T CLOCK'S ZERO *(OWNER, 2026-12-11: "reset the T+ clock at the top when the incident happens. When
   * the player clicks on the start accident button it should change the clock to the countdown and show
   * T-, then when the accident starts swap to T+.")*. Display only: plant time itself never moves. Every
   * clock the player reads goes through alarmClock, so they agree. */
  var clockZero = 0;
  function alarmClock(t) {
    t -= clockZero;
    return t < -1e-6 ? 'T-' + hms(Math.ceil(-t - 1e-6)) : 'T+' + hms(t + 1e-6);
  }
  /* THE PANEL IS AS WIDE AS ITS COLUMNS (#939, owner 2026-12-10: "have it grow width wise depending on
   * how many columns it needs"). Tiles fill a column top to bottom in priority order; when the column
   * reaches the panel's floor the next one opens and the chart gives up its width. Columns stop at two,
   * and at ALARM_SHARE of the room the chart and the panel divide -- the fixed share the panel used to have, so
   * the chart is never narrower than it was -- and past that the LAST column scrolls. Growing is instant;
   * shrinking waits ALARM_SHRINK_HOLD_MS and then goes to the widest need seen in that window, so one
   * alarm chattering at a column's edge cannot flap the chart. Only the split of the bottom row changes:
   * its height, and so the board above, never does. A row laid out as a stack (phone) has no width to
   * trade, so there the columns are only as many as fit. */
  // Always one column, two at most *(OWNER, 2026-12-11: "have it start as one alarm column wide and can still
  // expand to 2 wide. after 2 it goes to a scroll")*, and the title counts every alarm standing.
  var ALARM_COL_W = 232, ALARM_COL_GAP = 4, ALARM_TILE_GAP = 2, ALARM_SHARE = 0.608, ALARM_COLS_MAX = 2, ALARM_SHRINK_HOLD_MS = 8000;
  var alarmCols = 1, alarmNeed = 1, alarmShrink = null;   // alarmShrink: { since, max } while narrower than shown
  function alarmColsChanged(panel, n, stacked) {
    var w = (n * ALARM_COL_W + (n - 1) * ALARM_COL_GAP + 10) + 'px';   // + the stack's padding and the border
    if (panel.style.getPropertyValue('--alarm-w') === w && alarmCols === n) return;
    alarmCols = n;
    panel.style.setProperty('--alarm-w', w);
    if (!stacked) requestAnimationFrame(function () { if (latest) drawChart(); });
  }
  function alarmScrollTop(stack) { var c = stack.querySelectorAll('.alarm-col'); return c.length ? c[c.length - 1].scrollTop : 0; }
  function layoutAlarms(top) {
    var stack = $('alarmStack'), panel = stack && stack.parentNode, row = panel && panel.parentNode;
    if (!row || !stack.clientHeight) return;
    var tiles = [].slice.call(stack.querySelectorAll('.alarm-tile'));
    if (top == null) top = alarmScrollTop(stack);
    var stacked = getComputedStyle(row).flexDirection === 'column';
    var avail = row.clientWidth;
    [].forEach.call(row.children, function (el) {
      if (el !== panel && !el.classList.contains('strip-chart')) avail -= el.offsetWidth;
    });
    var cap = Math.max(1, Math.min(ALARM_COLS_MAX, Math.floor(((stacked ? stack.clientWidth : (avail - 8) * ALARM_SHARE) - 10 + ALARM_COL_GAP) /
      (ALARM_COL_W + ALARM_COL_GAP))));
    if (!tiles.length) { alarmNeed = 1; settleAlarmCols(panel, cap, stacked); return; }
    // Heights are taken with every tile in one column of the real width: a name wraps rather than being cut.
    var probe = document.createElement('div');
    probe.className = 'alarm-col alarm-probe';
    if (!stacked) probe.style.width = ALARM_COL_W + 'px';
    tiles.forEach(function (t) { probe.appendChild(t); });
    stack.innerHTML = ''; stack.appendChild(probe);
    var H = stack.clientHeight - 8, hs = tiles.map(function (t) { return t.offsetHeight; });
    var cols = [[]], y = 0;
    tiles.forEach(function (t, i) {
      if (y && y + hs[i] > H) { cols.push([]); y = 0; }
      cols[cols.length - 1].push(t); y += hs[i] + ALARM_TILE_GAP;
    });
    alarmNeed = Math.min(cap, cols.length);
    while (cols.length > cap) { var rest = cols.pop(); cols[cols.length - 1] = cols[cols.length - 1].concat(rest); }
    stack.innerHTML = '';
    cols.forEach(function (c) {
      var el = document.createElement('div'); el.className = 'alarm-col';
      c.forEach(function (t) { el.appendChild(t); });
      stack.appendChild(el); el.scrollTop = top;
    });
    settleAlarmCols(panel, cap, stacked);
  }
  function settleAlarmCols(panel, cap, stacked) {
    var now = performance.now();
    if (alarmNeed >= alarmCols || alarmCols > cap) { alarmShrink = null; alarmColsChanged(panel, alarmNeed, stacked); return; }
    if (!alarmShrink) alarmShrink = { since: now, max: alarmNeed };
    else if (now - alarmShrink.since >= ALARM_SHRINK_HOLD_MS) {
      var n = Math.max(alarmNeed, alarmShrink.max);
      alarmShrink = null;
      alarmColsChanged(panel, n, stacked);
      if (alarmNeed < n) alarmShrink = { since: now, max: alarmNeed };
    } else alarmShrink.max = Math.max(alarmShrink.max, alarmNeed);
    if (!panel.style.getPropertyValue('--alarm-w')) alarmColsChanged(panel, alarmCols, stacked);
  }
  var alarmRO = null;
  function renderAlarms(s) {
    var stack = $('alarmStack');
    if (!alarmRO && typeof ResizeObserver !== 'undefined') {   // the splitters, the window, the side panel
      alarmRO = new ResizeObserver(function () { layoutAlarms(); });
      alarmRO.observe(stack.parentNode.parentNode);
    }
    var now = s.metadata ? s.metadata.sim_time : 0;
    var active = s.alarms.filter(function (a) { return a.state !== 'clear'; });
    var liveIds = {};
    active.forEach(function (a) {
      liveIds[a.id] = true;
      /* A RECLASSIFICATION RE-ANNUNCIATES (layman pass 7, 2026-09-26, S-6). An alarm reclassified
       * to `status` on a cold plant stays active, so leaving Mode 4 brought Pressurizer Pressure Very
       * Low back as a critical tile stamped T+00:00:00 -- the moment the cold plant booted -- and
       * the second heatup's as the cooldown hour it went quiet. A change of priority is the moment
       * the operator is told of it, so it re-stamps. */
      if (alarmSeen[a.id] == null || alarmSeen[a.id] > now + 1e-9 || alarmPrio[a.id] !== a.priority) alarmSeen[a.id] = now;
      alarmPrio[a.id] = a.priority;
    });
    Object.keys(alarmSeen).forEach(function (id) { if (!liveIds[id]) { delete alarmSeen[id]; delete alarmPrio[id]; } });
    // Severity keeps the triage order; WITHIN a severity, newest first — the
    // stamps carry the exact sequence either way.
    var prio = { critical: 0, warning: 1, caution: 2, status: 3 };
    active.sort(function (a, b) {
      var d = prio[a.priority] - prio[b.priority];
      return d !== 0 ? d : (alarmSeen[b.id] || 0) - (alarmSeen[a.id] || 0);
    });
    var title = $('alarmTitle');
    txt(title, 'Alarms (' + active.length + ')');

    // Everything below this line is DOM the tile markup depends on, so the key has to
    // carry all of it: order, state, both priorities, the annunciation stamp, and the
    // first-out trip reason (the one alarm whose LABEL changes without its id changing).
    // Anything rendered but not keyed would freeze on screen — which is the failure mode
    // a dirty-check trades for the flicker, so it is the thing to get right.
    var tripCause = tripCauseLabel(s.rps_state && s.rps_state.last_trip_reason) || '';
    var predA = cklPredictedAlarms(s);   /* #818: "predicted by step N" tags, keyed so they come and go */
    var key = active.length ? (clockZero + '\u0002' + tripCause + '\u0002' + JSON.stringify(predA) + '\u0002' + active.map(function (a) {
      return a.id + '\u0001' + a.state + '\u0001' + a.priority + '\u0001' +
        (a.base_priority || '') + '\u0001' + (alarmSeen[a.id] || 0);
    }).join('\u0002')) : '';
    if (key === lastAlarmKey) { if (alarmShrink) settleAlarmCols(stack.parentNode, Infinity, false); return; }
    lastAlarmKey = key;

    if (!active.length) { stack.innerHTML = '<div class="alarm-empty">— no active alarms —</div>'; layoutAlarms(); return; }
    var top = alarmScrollTop(stack);   // a flood being scrolled stays where it is
    stack.innerHTML = active.map(function (a) {
      var cat = alarmCategory(a);
      var sev = a.priority === 'critical' ? 'crit' : a.priority === 'warning' ? 'warn' : a.priority === 'caution' ? 'caut' : '';
      var unack = a.state === 'active_unacknowledged' ? ' unack' : '';
      // Reactor Trip is the one alarm whose cause the operator can't read off the
      // tile — append the first-out trip reason (why it scrammed) from the RPS state.
      var label = a.tile_label;
      if (a.id === 'reactor_trip') {
        var cause = tripCauseLabel(s.rps_state && s.rps_state.last_trip_reason);
        if (cause) label += ' — ' + cause;
      }
      // Time and name only (#939); everything else the tile used to print is in the Scanner hint.
      var stamp = alarmSeen[a.id] != null ? alarmClock(alarmSeen[a.id]) : '';
      // Mode/lineup-reclassified tile (#240): the control layer dropped this
      // alarm's urgency because the condition is the planned state of the plant.
      // NUREG-0700 §4.3.6-3 warns that personnel can misread an alarm when they
      // do not realise a mode-defined change took effect, so the tile says what
      // it is NORMALLY classed as — the reworded label already says why.
      var prioTxt = a.priority + (a.base_priority ? ' (normally ' + a.base_priority + ')' : '');
      // Inspection (#96): the tile carries both tiers. The summary is the tile's
      // own facts; the detail says what condition brought it in, from the plant's
      // protection table, and cites the alarm-response manual.
      var docAttr = manualDoc('06_alarm_response')
        ? ' data-scanner-doc="06_alarm_response" data-scanner-sec="3.0"' : '';
      return '<div class="alarm-tile ' + sev + unack + '" data-ack="' + a.id +
        '" data-scanner-hint="' + esc(label) + ' — ' + prioTxt + ' alarm (' + cat + '), annunciated ' + stamp + ' sim time' +
          (predA[a.id] ? ', predicted by walkthrough step ' + predA[a.id] : '') +
          '. Reads the instrument; ' + (unack ? 'click to acknowledge.' : 'acknowledged.') + '"' +
        ' data-scanner-detail="' + esc(alarmDetail(a)) + '"' + docAttr + '>' +
        '<span class="bar" role="img" aria-label="' + a.priority + '"></span>' + (stamp ? '<span class="alarm-t">' + stamp.replace('T+', '') + '</span>' : '') +
        '<span class="label">' + label +
        (predA[a.id] ? ' <span class="alarm-pred">step ' + predA[a.id] + '</span>' : '') + '</span></div>';
    }).join('');
    layoutAlarms(top);
  }

  // The Instructor can change time acceleration (beat `speed` — fast-forward in,
  // drop out at a set point); keep the speed seg + FF badge honest.
  var SPEED_SNAP_MSG = {
    scram: 'Dropped to real time — reactor trip',
    failure: 'Dropped to real time — equipment failure',
    // #655: the service names the alarm ("new alarm: Heatup Rate High"); a bare 'new alarm'
    // is the fallback for a snap without a detail.
    alarm: 'Dropped to real time — ',
    // #625: the WARP tier let go (60x) or was refused; the service names the plant's reason.
    transient: 'WARP dropped to 60× — ',
    warp_locked: 'WARP unavailable — ',
    // NO `step` REASON since 2026-09-17 *(OWNER RULING: "Release with the step snap.")* — the
    // service no longer drops fast-forward when the walkthrough step index moves, so nothing
    // can stamp that reason and a string for it would be a dangling mechanism.
    // #619 item 13 — the plant is holding the clock down (the accumulator arming window).
    // The service also REFUSES set_speed while it stands, so this is not merely advisory.
    hold: 'Held at real time — the plant needs you here',
  };
  function speedSnapText(snap) {
    var base = SPEED_SNAP_MSG[snap.reason] || 'Dropped to real time';
    return /— $/.test(base) ? base + (snap.detail || (snap.reason === 'alarm' ? 'new alarm' : 'plant in transient')) : base;
  }
  /* THE LINE UNDER THE SPEED BUTTONS (#686, OWNER RULING 2026-09-10, "All decisions as
   * recommended" ratifying option B — REPLACES the #655 four-state paragraph this comment
   * used to describe, not merely reword it). It now prints exactly two things, never more:
   *
   *   1. THE ONE STANDING EXCEPTION (OWNER RULING 2026-09-11, "option A" on the held-at-real-
   *      time question). The accumulator arming window (`true_state.speed_hold`) is a GENUINE,
   *      non-momentary refusal — it can hold the clock for plant-minutes, unlike the rate-based
   *      refusals #675 §E measured at a 2.0 plant-second maximum. A literal reading of the #686
   *      ruling deletes this case along with the other three; that would silently re-trap the
   *      player #619 item 13 was filed to stop, so it is kept, unchanged, as `warpNote`'s only
   *      surviving reason.
   *   2. OTHERWISE, THE ACTIVE CHECKLIST STEP'S OWN WAIT — the same fact, the same formatter
   *      (`cklWaitSpan`, `RD.CklSpeedHint`) as the card's own `.ckl-wait` line — and NOTHING when
   *      the active step does not qualify (`hold < 180`, no checklist running, `wait_hint ===
   *      false`, or the checklist complete). "Nothing on other steps" is the ruling's own words.
   *
   * Everything else the old paragraph drew is gone, on purpose, and each has a home already:
   * WARP's achieved rate is `#ffRate` (`syncPacingUI` below); a WARP lock's reason is the WARP
   * buttons' own `title`; every momentary drop (scram/failure/alarm/transient/warp_locked)
   * is already toasted AND flashed (`syncSpeedUI` above) at the moment it happens — #655 must
   * not be reopened, and #675 §E leaves nothing here worth restating for those.
   *
   * It does NOT become a whole-leg "time to completion": that number has no honest source
   * (`hold` is the replay's fixture dwell, not a player-timing measurement — see the wait-line
   * comment in `renderChecklist` below) and the ruling declines it explicitly. */
  /* #818: when the walkthrough RAISES the clock itself, say so in plain words under the speed bar
   * (the player did not press anything). Only announces; WHEN the speed changes is unchanged. */
  var autoSpeedNote = null;   // { rate, step } — retired when the clock leaves that rate or the step moves on
  var warpNote = null;   // { text, reason } — the held-at-real-time note only; retired on any player speed act (unless the hold it names is still standing — see retireWarpNote, #710)
  /* #710: three sites (resumeSim, the speed-button click handler, the walkthrough rewind
   * handler) used to null `warpNote` unconditionally on any player act, on the theory that
   * acting on the last drop means the player has seen it and is moving on — true for the five
   * momentary reasons (scram/failure/alarm/transient/step/warp_locked), which never outlive the
   * broadcast that reported them. `hold` is not one of those: `true_state.speed_hold` can still
   * be standing the instant the act happens (a pause/resume, a repeat speed click, or a rewind
   * taken WHILE inside the accumulator arming window changes nothing about the plant), and
   * nulling the note there silently re-creates the exact #619 item 13 trap this line exists to
   * close — the player is left with NO explanation for why every speed press above 1x keeps
   * refusing. `latest` (the last-rendered snapshot, assigned synchronously at the top of
   * `render()`) is read rather than re-deriving anything: if the hold is still live, the note
   * survives; once it has genuinely lifted, the next player act clears it exactly as before. */
  function cklNoteStepKey(s) {
    var ck = s && s.instructor && s.instructor.checklist;
    return ck && !ck.complete ? ck.procedure_id + '#' + ck.step_index : '';
  }
  /* A RATE drop: the in-loop WARP watch's half-second pressure/power reading (or a loop transient),
   * not an alarm, trip or failure event. One test for syncWarpInfo, the drop counter and cklAuto. */
  function isRateSnap(sn) {
    return !!sn && sn.reason === 'transient' && (/^(pressure|power) moving /.test(sn.detail || '') || sn.detail === 'loop transient');
  }
  var rateDrops = { step: null, n: 0, t: 0 };   // rate drops on one walkthrough step (#670 item 1, below)
  function retireWarpNote() {
    if (warpNote && warpNote.reason === 'hold' && latest && latest.true_state && latest.true_state.speed_hold) return;
    warpNote = null;
  }
  /* The rate the sentence names: whole numbers under 10x (a 5x request that delivers 4.2x said "1x" off a
   * floor-to-5), the nearest 5 to 100x, the floor to 50 above (measured: 14x at 60x read "10x"). */
  function budgetShownRate(a) {
    return a >= 100 ? Math.floor(a / 50) * 50 : a < 10 ? Math.max(1, Math.round(a)) : Math.round(a / 5) * 5;
  }
  var budgetNote = { step: null, req: 0, since: 0, on: false, shown: 0 };   // the step-budget shortfall sentence's state (V-3, below)
  function syncWarpInfo(s) {
    var el = $('warpInfo');
    if (!el) return;
    var text = '', cls = '';
    /* THE ACTIVE STEP'S OWN FAST-FORWARD ADVICE — computed first now, because it is no longer
     * the only thing this line can say and the drop reason has to be able to sit in front of
     * it (see below). Unchanged in what it says or when it qualifies. */
    var advice = '';
    var actv = cklActiveStep(s);
    /* Since #796 the sentence is `cklWaitAdvice`'s, not this function's — the walkthrough sets
     * the speed itself, so the line has to be able to say "fast-forwarding at 600×" as well as
     * "set the speed control to 600×", and the card prints the same three forms from the same
     * formatter. WHAT QUALIFIES IS UNCHANGED (`hold >= 180`, `wait_hint !== false`), and
     * "nothing on other steps" is still the #686 ruling's own words. */
    if (actv && cklIsWaitStep(actv.st)) advice = cklWaitAdvice(s, actv, true);
    // THE BOX ITSELF (#807 item 7): visible iff a walkthrough is loaded and not yet complete —
    // the same `cklActiveStep` truth `syncCklAutoSpeed` gates on, so the two can never disagree
    // about whether one is running. Hidden in free play, missions, and after the last step.
    var wpRow = $('cklWarpPrefRow');
    if (wpRow) wpRow.hidden = !actv;
    /* EVERY DROP STATES ITS OWN REASON, not just the held-at-real-time one (2026-09-15 layman
     * pass, #653). This branch read `warpNote.reason === 'hold'` and fell through for the other
     * reasons — alarm, scram and failure (and, until 2026-09-17, step) — printing the step's
     * fast-forward advice instead.
     * MEASURED: the clock dropped on a new unacknowledged warning and `#warpInfo` then read
     * "About 50 plant-minutes left at 1× — set the speed control to 600×" while the plant
     * crawled 596 to 600 psia (4.11 to 4.14 MPa) over 200 s of real time. The line was advising
     * the button that had just failed, and it is STRUCTURAL: four of five reasons land here.
     *
     * IT DOES NOT REOPEN #686. That ruling's concern was this line growing back into a
     * four-state paragraph that says something on every step; the reason is written only while
     * a drop is STANDING, and `retireWarpNote` already clears the momentary reasons on the
     * player's very next speed act (the `hold` exception is #710's and is untouched). So the
     * line still says nothing on an ordinary step, and the toast and the button flash are still
     * the moment-of-event cue — this is the explanation that has to survive until the player
     * looks at the speed bar, which is exactly where they look when the clock has changed.
     *
     * The advice RIDES ALONG behind the reason rather than being replaced by it, because both
     * facts are wanted at once: why it stopped, and what to press now. Not under `hold` — the
     * service REFUSES `set_speed` above 1× while that stands, so offering the rung there is the
     * same contradiction one level down (the speed-rung glow already stands down for it). */
    /* A DROP NOTE IS ONLY TRUE WHILE THE CLOCK IS STILL WHERE THE DROP PUT IT (layman pass 4,
     * 2026-09-24). MEASURED on a9eae479: "Held at real time — the plant needs you here" stood
     * under a lit 3600× for the whole of pwr_heatup step 11 (the walkthrough raised the clock
     * itself, which is not a player act, so nothing retired the note), and "Dropped to real time —
     * new alarm: …" from the lower-power leg stood through every step of the cooldown leg. Two
     * retirements, both of which leave a STANDING accumulator hold alone (#710):
     *   1. the clock is above the rate the note names — 1× for a drop to real time or a hold,
     *      60× for a WARP drop or refusal. `set_speed` above 1× is refused while a hold stands,
     *      so a clock above 1× already proves the hold has lifted;
     *   2. the walkthrough step it was raised on is no longer the active step (retireWarpNote,
     *      which keeps a hold that is still standing). */
    if (warpNote) {
      var noteRate = (warpNote.reason === 'transient' || warpNote.reason === 'warp_locked') ? 60 : 1;
      if (((s.metadata && s.metadata.time_acceleration) || 1) > noteRate) warpNote = null;
      else if (warpNote.step !== cklNoteStepKey(s)) retireWarpNote();
    }
    if (warpNote) {
      cls = 'dropped';
      /* A RATE REASON IS A HALF-SECOND READING, NOT A STANDING ONE (2026-10-11 TMI-2 layman pass,
       * S-1). MEASURED on pwr_tmi2_incident step 18 (service probe, inbox/tmi_review3): 600× was
       * ACCEPTED, the first WARP steps kicked primary pressure 476 -> 508 psia, the in-loop watch
       * dropped to 60× on "pressure moving 43 psi/s right now", and pressure settled back to 494
       * within one 6 s broadcast; `warp_available` was true from then on. The line kept the
       * 43 psi/s figure for the ~6 wall-minutes the player then waited, beside a gauge rising
       * 0.2 psi per wall-second. Once the plant would take WARP again, say the swing has passed
       * instead of quoting it. Alarm, trip and failure reasons are events, not rates: unchanged. */
      var noteText = warpNote.text;
      var pcg = s.metadata && s.metadata.pacing;
      /* "IT HAS PASSED" IS ONE SWING'S CLAIM (#670, 2026-10-14). MEASURED in the browser on the
       * never-close-block-valve route (step 10, the player re-pressing 600×): the line read "it has
       * passed" on 53 of 59 samples while the clock sat at 60× on the next drop. From the second rate
       * drop on the same step the line says the swings keep coming and how many, which is true
       * whether or not another follows. */
      var rateM = /^(pressure|power) moving /.exec(warpNote.detail || '');
      if (isRateSnap(warpNote) && pcg && pcg.warp_available === true) {
        var swing = rateM ? rateM[1] : 'coolant-loop';
        var nDrops = rateDrops.step === warpNote.step ? rateDrops.n : 1;
        noteText = nDrops > 1
          ? 'WARP keeps dropping to 60× on brief ' + swing + ' swings (' + nDrops + ' times on this step)'
          : 'WARP dropped to 60× on a brief ' + swing + ' swing — it has passed';
      }
      text = noteText + (warpNote.reason !== 'hold' && advice ? '. ' + advice : '');
    } else {
      text = advice;
      if (autoSpeedNote) {
        var curRate = (s.metadata && s.metadata.time_acceleration) || 1;
        if (curRate !== autoSpeedNote.rate || autoSpeedNote.step !== cklNoteStepKey(s)) autoSpeedNote = null;
        /* A CHART-LED STEP IS NOT "NOTHING TO DO" (cooldown 4 review, 2026-10-15): a step carrying `pair` asks the
         * player to WATCH its two channels move (cooldown 4c "Watch STEAM PRESS and AVG COOLANT TEMPERATURE fall
         * together"), and the line under the speed buttons said the opposite. */
        /* NOT "NOTHING TO DO" EITHER (#825 layman pass, S-2): the raise fires the moment the step's own action lands
         * (`cklActionPending`), so it lands WHILE the player is still acting -- startup 5 mid-hold on WITHDRAW, raise power
         * 5 with the pressure-low rule asking for pulls. The line says only what happened: the walkthrough moved the clock.
         * `done` (S-10): the walkthrough's own hand-back to 1x when a step's rows are met (`cklStepSpeed`), which drew
         * nothing before -- the #619 service step snap it is mistaken for was released 2026-09-17. */
        else if (!text) text = autoSpeedNote.done ? 'Step done — the walkthrough set the speed back to 1×.'
          : 'The walkthrough set the speed to ' + curRate + '×' + (actv && actv.st && actv.st.pair ? ' — watch the chart.' : '.');
      }
    }
    /* THE COMPUTER'S CEILING, SAID IN WORDS (TMI-2 layman pass 3, V-3, 2026-10-15). MEASURED on step 9:
     * 60× requested, 34-40× then 14× delivered, no drop and no stated cause — the 40 ms step budget cut
     * each broadcast to 250-300 of 300 steps, then 100 of 300 once the plant sub-stepped. The badge's
     * "actual 14×" was the only sign. Said only on a walkthrough step, in the play tier, when the
     * budget is what cut it (fewer steps done than asked) and under 0.9× of the request (the badge's
     * own amber line, #581). */
    /* HYSTERESIS AND A SETTLE DELAY (review of 8db64bb4): `achieved` is a smoothed figure, so right after a
     * speed change or a resume it lags low. The sentence waits 4 s of wall after the request or the step
     * changes, comes on below 0.85x with the budget cutting, and goes off only at 0.95x. The number shown is
     * floored to 5 (50 above 100) and moves only on a change of a quarter or more, so 34-40x reads steadily. */
    var pcB = s.metadata && s.metadata.pacing, reqB = (s.metadata && s.metadata.time_acceleration) || 1;
    var keyB = cklNoteStepKey(s), nowW = Date.now();
    var playB = !!(actv && pcB && pcB.tier === 'play' && reqB > 1 && pcB.achieved != null);
    if (!playB || budgetNote.step !== keyB || budgetNote.req !== reqB) budgetNote = { step: keyB, req: reqB, since: nowW, on: false, shown: 0 };
    if (playB) {
      var achR = pcB.achieved;
      if (budgetNote.on && achR >= 0.95 * reqB) budgetNote.on = false;
      else if (!budgetNote.on && nowW - budgetNote.since >= 4000 && achR < 0.85 * reqB &&
               pcB.steps_requested > 0 && pcB.steps_done < pcB.steps_requested) budgetNote.on = true;
      if (budgetNote.on) {
        var achF = budgetShownRate(achR);
        if (!budgetNote.shown || Math.abs(achF - budgetNote.shown) >= 0.25 * budgetNote.shown) budgetNote.shown = achF;
        text = (text ? text.replace(/\.?$/, '. ') : '') + 'This computer can only run the plant at about ' + budgetNote.shown + '× here.';
      }
    }
    /* WARP RIDING PLAY'S STEP (#928): below half the coolant inventory 600x and 3600x both run at about 89x, and an
     * amber badge was the only sign. The engine's own step says so; nothing here reads the inventory. */
    if (pcB && pcB.tier === 'warp' && pcB.physics_dt <= 0.02) {
      text = (text ? text.replace(/\.?$/, '. ') : '') + 'WARP is slow here: the plant needs small steps.';
    }
    if (el.textContent !== text) el.textContent = text;
    el.hidden = !text;
    var want = 'warp-info mono' + (cls ? ' ' + cls : '');
    if (el.className !== want) el.className = want;
  }
  /* The pacing readout (#625, and #581's achieved rate): runs every broadcast, cheap. The
   * achieved figure is the service's own EMA off its timer path. AMBER means the physics is
   * behind the request (under 90 % of it) — with the step budget that is the honest ceiling,
   * not a fault: measured headless, a requested 3600x achieves ~650x with the budget cutting
   * each broadcast at ~225 of 720 steps, and a rule that painted THAT red would be red on every
   * machine at the top rung, which trains the player to ignore red. RED is the page itself
   * straining — the broadcast loop slipping past 1.6x its interval, or paints being dropped
   * faster than they land (RD.Perf's own verdicts) *(OWNER RULING, 2026-09-04: "2A" — red is
   * the page straining, not the physics behind the request)*. The WARP buttons go dark while the
   * service would refuse them, so a click that would land at 60x is never offered as 3600x. */
  var _lastPacingKey = null, _shownRate = 0, _shownReq = 0;
  function syncPacingUI(s) {
    var p = s && s.metadata ? s.metadata.pacing : null;
    var el = $('ffRate');
    syncWarpInfo(s);   // BEFORE the pacing return: a held step's snapshot may carry no pacing, and the line then kept its pre-hold text (review 2026-10-15: "fast-forwarding at 10×" under a stopped clock)
    if (!p || !el) return;
    var req = s.metadata.time_acceleration || 1, ach = p.achieved;
    var straining = false;
    if (RD.Perf && req > 1) {
      try {
        var sm = RD.Perf.summary(), iv = sm.interval_ms;
        straining = !!(iv && iv.p95 > sm.nominal_ms * 1.6) || (sm.fps !== null && sm.fps < 20 && sm.coalesced > sm.paints);
      } catch (e) {}
    }
    var cls = '', text = '';
    if (req > 1 && ach != null) {
      var ratio = ach / req;
      /* NO FLICKER (owner, 2026-12-11: "still some strobing ... time controls"). MEASURED headless, 10 s: at 600x
       * the ratio sat on 0.90 and the colour flapped green/amber 13 times; at 60x the figure flipped 58/59/60 23 times.
       * Amber now goes out only at 95 %. A rate within 2 % of the request reads as the request (60x must mean
       * 60x, owner 2026-12-11), and the figure moves only when the rate leaves the shown one by more than 3 %
       * (review: at 600x it flipped 540/550 22 times in 10 s). */
      cls = straining ? 'bad' : (ratio < 0.9 || (ratio < 0.95 && el.classList.contains('warn'))) ? 'warn' : 'ok';
      var shown = Math.abs(ratio - 1) <= 0.02 ? req
        : (_shownRate && _shownReq === req && Math.abs(ach / _shownRate - 1) <= 0.03 ? _shownRate : ach);
      _shownRate = shown; _shownReq = req;
      text = 'actual ' + (shown >= 100 ? Math.round(shown / 10) * 10 : Math.round(shown)).toLocaleString() + '×';
    }
    var key = cls + '|' + text + '|' + (p.warp_available ? 1 : 0) + '|' + (p.warp_lock || '');
    if (key === _lastPacingKey) return;   // (syncWarpInfo above has its own change guard)
    _lastPacingKey = key;
    el.hidden = !text;
    el.textContent = text;
    el.className = 'ff-rate mono' + (cls ? ' ' + cls : '');
    el.title = text ? 'Achieved rate: ' + text.slice(7) + ' of the requested ' + req + '× (' + p.tier + ' tier, ' + p.physics_dt + ' s step)' : '';
    var seg = $('speed');
    if (seg) seg.querySelectorAll('button.warp').forEach(function (b) {
      b.classList.toggle('locked', !p.warp_available);
      b.title = p.warp_available ? 'WARP — coarser physics step; long quiet evolutions only'
                                 : 'WARP unavailable — ' + (p.warp_lock || 'plant in transient');
    });
  }
  // Settings → Fast-forward dropout. The service owns the policy (HR5: it arrives by
  // command like everything else); the UI just mirrors what the snapshot reports.
  var attnStops = true;
  var lastSpeedSync = null;
  var speedFlashT = null;   // #619 item 7 — the dropout flash timer
  function syncSpeedUI(s) {
    var v = s && s.metadata ? s.metadata.time_acceleration : null;
    // Attention stop (M5): a plant event snapped fast-forward back to real time.
    // Toast the reason so the operator knows why the clock changed under them.
    var snap = s && s.metadata ? s.metadata.speed_snap : null;
    if (snap) {
      /* Severity by kind: a WARP refusal is a caution (#625); everything else is the plant
       * interrupting you. The 'info' case was the checklist-step drop and went with it
       * (OWNER RULING, 2026-09-17: "Release with the step snap."). */
      showToast(speedSnapText(snap),
        snap.reason === 'warp_locked' ? 'warn' : 'error');
      /* …and, ONLY for the held-at-real-time reason (#686 ruling 3), it stays written under the
       * speed buttons until the player next acts — the other reasons rely on the toast +
       * flash above since #686; carrying `reason` is what lets `syncWarpInfo` single out this
       * one case without re-deriving it from the text. */
      warpNote = { text: speedSnapText(snap), reason: snap.reason, detail: snap.detail || '', step: cklNoteStepKey(s) };
      if (isRateSnap(snap)) {   // counted for #warpInfo's recurrence wording (syncWarpInfo)
        /* a new step, or the clock went BACK on the same one (a Rewind, a restarted leg): count afresh */
        var tDrop = +s.metadata.sim_time || 0;
        if (rateDrops.step !== warpNote.step || tDrop < (rateDrops.t || 0)) rateDrops = { step: warpNote.step, n: 0 };
        rateDrops.n++; rateDrops.t = tDrop;
      }
      /* FLASH THE SPEED BUTTONS *(OWNER, 2026-09-03, #619 item 7: "when dropping out of warp,
       * flash the warp buttons for a moment to make it more obvious.")*. The toast says what
       * happened; the flash says WHERE, which is the control the player now has to touch to
       * get moving again.
       *
       * Driven from here rather than from the `v !== lastSpeedSync` block below on purpose:
       * that block short-circuits when the value has not changed, and a dropout that lands on
       * a speed already showing 1x would flash nothing. `speed_snap` is stamped once per
       * event by the service, so this fires exactly once per dropout.
       *
       * The class is removed on a timer AND before being re-added, so a second dropout inside
       * the animation restarts it instead of being swallowed — a re-add without the removal is
       * a no-op in CSS, which is the usual way this idiom fails silently. */
      var spSeg = $('speed');
      if (spSeg) {
        spSeg.classList.remove('speed-snapped');
        void spSeg.offsetWidth;                 // reflow: makes the re-add restart the animation
        spSeg.classList.add('speed-snapped');
        if (speedFlashT) clearTimeout(speedFlashT);
        speedFlashT = setTimeout(function () { spSeg.classList.remove('speed-snapped'); }, 1600);
      }
    }
    var as = s && s.metadata ? s.metadata.attention_stops : null;
    if (as != null && as !== attnStops) { attnStops = as; syncSeg('[data-attn]', as ? 'on' : 'off', 'attn'); }
    /* THE HOLD IS HALF THE KEY (OWNER, 2026-12-10: "Sometimes the 1x speed button is not lit."). Keyed on the
     * speed alone, a render while held painted every rung dark and remembered 1x; the resume is ALSO 1x, so
     * nothing repainted and the bar stayed dark until a different speed was picked. `service.running` is in
     * it because a reason left behind by a running plant must not darken the bar. */
    var held = !(service && service.running) && Object.keys(pauseWhy).some(function (k) { return k !== 'beat'; });   // a beat (`beat_s`) is not the player pausing: the rung stays lit
    var speedKey = v + (held ? ' held' : '');
    if (v == null || speedKey === lastSpeedSync) return;
    lastSpeedSync = speedKey;
    var seg = $('speed');
    /* #691, SECOND HALF (2026-09-13): NEVER LIGHT A RUNG WHILE THE PLANT IS HELD. `syncPlayBtn`
     * clears the lit rung at the moment of the pause, but pausing is not what changes
     * `time_acceleration` — so the next repaint puts the old speed straight back on, and the
     * `lastSpeedSync = null` written there to GUARANTEE that repaint makes it certain rather
     * than occasional. `cmd()` renders synchronously whenever the service is stopped, so any
     * control the player touches while paused re-lights it. Measured: pause at 600x -> lit [],
     * one command -> lit [600] with running:false, paused:true — the exact state the owner
     * reported ("the previously selected warp button shouldn't still be highlighted"). It also
     * reddened `verify_e2e_ui` intermittently, whenever anything produced a render inside the
     * paused window.
     * KEYED ON `pauseWhy`, NOT ON `service.running`: `resumeSim` empties `pauseWhy` BEFORE it
     * sends the 1x command, precisely so that render lights 1x while the service still reads as
     * stopped — a `!service.running` test here would suppress exactly that and break the resume
     * half of the same issue. A speed picked while paused is discarded by `resumeSim`'s own
     * drop to 1x anyway, so lighting it would be a lie in the other direction. */
    if (seg) seg.querySelectorAll('[data-speed]').forEach(function (b) { b.classList.toggle('on', !held && +b.getAttribute('data-speed') === v); });
    var fb = $('ffBadge');
    if (fb) { var fast = v >= 600; fb.style.display = fast ? 'block' : 'none'; if (fast) fb.textContent = '⚡ ' + v + '×'; }
    syncChartWindows(v);
  }

  // Re-label the strip-chart window buttons for the current speed, and keep the SAME RUNG
  // selected rather than the same number of seconds — the player picked "the short one", not
  // "60 seconds", and at 3600× sixty seconds of plant is a sixtieth of a second of watching.
  // Retention follows the widest rung so switching to it never shows an empty axis.
  var lastWinSpeed = null;
  function syncChartWindows(spd) {
    var seg = $('graphWindow');
    if (!seg) return;
    var wins = chartWindowsFor(spd);
    var btns = seg.querySelectorAll('[data-win]');
    if (btns.length !== wins.length) return;
    var rung = 0;
    for (var i = 0; i < btns.length; i++) if (btns[i].classList.contains('on')) rung = i;
    for (var j = 0; j < btns.length; j++) {
      btns[j].setAttribute('data-win', wins[j]);
      btns[j].textContent = chartWinLabel(wins[j]);
    }
    var pin = (cklChart && cklChart.pin && ui.window === cklChart.pin) ? cklChart.pin : 0;   // a walkthrough's pinned window (#670)
    CHART_RECORD_SEC = Math.max(wins[wins.length - 1], pin);
    if (pin) cklLightRung(pin);   // the relabelled ladder lights the pinned width, or nothing (quality pass 2026-10-14)
    if (lastWinSpeed !== spd) {
      lastWinSpeed = spd;
      ui.window = pin || wins[rung];
      chartRange = {};
      drawChart();
    }
  }
  function chartWinLabel(sec) {
    if (sec < 3600) return Math.round(sec / 60) + 'm';
    if (sec < 86400) { var h = sec / 3600; return (h < 10 ? h.toFixed(h % 1 ? 1 : 0) : Math.round(h)) + 'h'; }
    return Math.round(sec / 86400) + 'd';
  }

  // ---- Scenario ui_policy (TMI-2 M5) — a scenario may drive the synoptic mode
  // (Realistic quiet board vs Learning full-color), the physics overlay, and the
  // maintenance-tag prop. The player's own Settings choices are saved on entry
  // and restored when the scenario unloads.
  var uiPolicyPrev = null;
  var failuresLocked = false;   // ui_policy.failures === 'locked' — the scenario owns failures (#237)
  function applyUiPolicy(s) {
    var active = s.instructor && s.instructor.scenario_id;
    var ip = active ? s.instructor.ui_policy : null;
    // Authored scenarios can lock the Failures tab: a player injecting "PORV Stuck
    // Open" mid-TMI desyncs the plant from the story the beats are scripting. The
    // tab stays visible (honesty about what the trainer is doing) but inert, with
    // a note. Free play is untouched — no scenario, no lock.
    var lock = !!(ip && ip.failures === 'locked');
    if (lock !== failuresLocked) {
      failuresLocked = lock;
      var pane = document.querySelector('.tabpane[data-pane="failures"]');
      if (pane) {
        pane.classList.toggle('fail-locked', lock);
        var note = pane.querySelector('.fail-locked-note');
        if (lock && !note) {
          note = document.createElement('div');
          note.className = 'fail-locked-note';
          note.textContent = '🔒 The scenario owns failures — injections are disabled until it ends.';
          pane.insertBefore(note, pane.firstChild);
        }
        if (!lock && note) note.remove();
      }
    }
    var syn = ip && ip.synoptic;
    if (syn) {
      if (!uiPolicyPrev) uiPolicyPrev = { diagMode: ui.diagMode, physOverlay: ui.physOverlay };
      var want = syn === 'realistic' ? 'realistic' : 'learning';
      var wantOv = want === 'learning' && !!ip.overlay;
      if (ui.diagMode !== want || ui.physOverlay !== wantOv) {
        // The mode also swaps what the strip chart traces (physics vs instruments) —
        // TMI-2 p1/p3 run Realistic so the chart keeps the deception, p2 runs Learning
        // so the reveal can show the physics. Re-fit the axes across the swap.
        if (ui.diagMode !== want) chartRange = {};
        ui.diagMode = want; ui.physOverlay = wantOv;
      }
    } else if (uiPolicyPrev) {
      ui.diagMode = uiPolicyPrev.diagMode; ui.physOverlay = uiPolicyPrev.physOverlay;
      uiPolicyPrev = null;
    }
    // Scenario prop: the maintenance tag over the AFW valve indication. Hidden
    // once its interaction is granted (the tag comes off the valve).
    var pwrDisp = RD.PwrBoard;
    if (pwrDisp && pwrDisp.setTag) {
      var tagId = ip && ip.tag;
      var chat = s.instructor && s.instructor.chat;
      var granted = !!(tagId && chat && chat.interactions && chat.interactions[tagId] &&
                       chat.interactions[tagId].granted);
      /* a walkthrough step's own `tag: true` -- the compact CAUTION tag; the scenario prop wins */
      var cklTagA = tagId ? null : cklActiveStep(s);
      var startTag = !tagId && startDef(s) && startDef(s).tag;   // a scripted start's tag, until the player lifts it
      /* the tag comes off once the AFW block valve is open (layman pass 2026-12-11 S-2), as the scripted start's does when lifted */
      if (cklTagA && cklTagA.st.tag) pwrDisp.setTag('ckl', !(s.instruments && s.instruments.afw_block_open === true), { compact: true });
      else if (startTag) pwrDisp.setTag('start', !s.metadata.start_script.tag_off, { tip: startTag.tip });
      else pwrDisp.setTag(tagId || null, !!tagId && !granted);
    }
  }

  var lastInstrMsg = null;
  // Commentary min-dwell (playtest fix): the instructor layer keeps only its
  // LATEST message, so a fast beat sequence used to replace a card mid-read
  // and the text was gone for good. The UI now holds each card until a
  // ~220 wpm reader could finish it (capped at 16 s) and queues later cards
  // in arrival order. Blocked-command feedback bypasses the dwell — the
  // player just clicked and the answer must be immediate.
  var msgHold = { shown: null, at: 0, queue: [], bypass: false };
  function msgDwellS(t) { return Math.min(16, String(t).trim().split(/\s+/).length / 3.7 + 0.8); }
  function resetInstrFlow() { msgHold.shown = null; msgHold.at = 0; msgHold.queue = []; msgHold.bypass = false; lastInstrMsg = null; }
  // The instructor card's button rows are contextual — a button that can act is
  // shown, one that can't doesn't exist on screen (no false affordances):
  //   follow   → the walkthrough nav row (Prev / Next / Rewind / ↺ / ✕)
  //   scenario → the Acknowledge (continue) + Rewind row
  //   chat / level-complete / free play → neither (those render their own buttons)
  function syncInstrNav(mode) {
    var nav = $('instrNav'), ack = $('instrAckRow');
    if (nav) nav.hidden = mode !== 'follow';
    if (ack) ack.hidden = mode !== 'scenario';
  }
  // Multi-use panel title: Instructor (default free play), Checklist, Procedure,
  // scenario title, or a speaking role when the content carries one.
  /* CHANGE-GUARDED, AND IT SHOWS THE HEADER (#687 item 1). It used to assign
   * `roleEl.textContent` unconditionally, which DESTROYS AND RECREATES the text node on every
   * call — and `renderInstructorInner` calls it once per broadcast. MEASURED in headless Edge
   * on a running walkthrough: 207 MutationObserver records against 208 broadcasts, i.e. the
   * very node the owner reports blinking was being rebuilt 10 times a second (20 on the
   * transient cadence) while its string never once changed. The guard is the house idiom —
   * `syncWarpInfo`, `syncPacingUI` and `instrLogTick` all compare before writing — and this
   * was the one per-broadcast writer in the persona header that did not.
   *
   * WHAT IT IS NOT: the branch fall-through this issue proposed. `s.instructor.checklist` was
   * non-null on 308 of 308 broadcasts across a full ride (step advances, five speed changes,
   * pause/resume cycles), the role read "Walkthrough" on every one of 1108 sampled frames, and
   * its opacity/visibility/geometry never moved. Said plainly on the issue: the heading's
   * disappearance is NOT reproduced headless; the 10 Hz node churn is the only measurable
   * defect at that node, and this removes it. */
  function setInstrRole(title) {
    var roleEl = $('instrRole') || document.querySelector('#instructorCard .persona .role');
    var want = title || 'Instructor';
    if (roleEl && roleEl.textContent !== want) roleEl.textContent = want;
    instrHeaderless(false);
  }
  /* NO PERSONA HEADER AT ALL WHILE A WALKTHROUGH RUNS *(OWNER, 2026-09-09, #687: "Remove this
   * Walkthrough text, its not needed.")*. Blanking the string alone would leave a 32 px bordered
   * strip with nothing in it, so the row goes with the word. Every other branch of
   * renderInstructorInner names a role, and setInstrRole above clears the class, so the header
   * comes back on its own the moment the panel is anything but a walkthrough — there is no
   * second place that has to remember to restore it. */
  function instrHeaderless(on) {
    var card = $('instructorCard');
    if (card) card.classList.toggle('wt-headerless', !!on);
  }
  var IDLE_INSTR_HTML =
    '<div class="instr-idle">' +
    '<p class="instr-idle-lead">Free play — operate the plant on the left. This panel is your coach and walkthrough host.</p>' +
    '<ol class="instr-idle-list">' +
    /* F11 IS THE FIRST LINE *(OWNER DIRECTIVE, 2026-08-11: "I would like the helpful hints
     * list that shows in the instructor during free play to mention F11 makes the screen
     * fullscreen and it plays better that way.")*. It goes first because it changes how
     * everything else on this list is read: the board is the one panel that grows with the
     * window, so the hint is worth most before the player has arranged anything. */
    '<li><b>F11</b> goes fullscreen — the plant diagram gets the extra room, and it plays better that way.</li>' +
    '<li><b>Play</b> starts the clock (the ▶ button flashes whenever the plant is stopped).</li>' +
    '<li><b>System Scanner</b> (the line under the board) — hover anything for what it is.</li>' +
    '<li><b>Walkthroughs</b> — guided procedures, one step at a time, that check themselves off the instruments (the bar above opens them).</li>' +
    '<li><b>Manual</b> — full operator reference and written procedures.</li>' +
    '<li><b>Main Menu</b> (in the tools row, beside Settings) — starting condition, courses and reset.</li>' +
    '</ol>' +
    '<p class="instr-idle-more">More help: <button type="button" class="btn linkish" data-open-help="1">Help</button> · ' +
    '<button type="button" class="btn linkish" data-open-tour="1">Quick tour</button> · ' +
    'advanced failures under <b>Inject Failure</b>.</p>' +
    '</div>';
  /* IN FREE PLAY THE INSTRUCTOR POINTS AT THE CHECKLISTS TAB (#443 -> #598 item 16).
   *
   * It is the default open panel and it had nothing to say when no module is running, so it
   * showed static quick-tour text — help copy occupying the most valuable real estate in the
   * shell. Giving it a real job solves checklist discoverability without adding a surface,
   * and it matches the stated priority: the manual serves users who want depth, the average
   * user wants a checklist to follow.
   *
   * IT USED TO BE A LIST — the top four ranked procedures as launch buttons, plus an "All
   * checklists…" link *(OWNER DIRECTIVE, 2026-09-01, #598 item 16: "On the instructor tab, remove the list
   * of checklists and add a bar that says 'Try the new interactive checklists'. pressing this
   * button takes the user to the checklists tab.")*. The list duplicated the Checklists tab's
   * own menu in a smaller space and ranked it differently, which is two authorities on the same
   * question — DESIGN_CRITERIA Q4's duplicate-authority test. One bar, one destination.
   *
   * The bar reuses `data-open-ckl` VERBATIM, which is not laziness: that handler selects the
   * tab by CLICKING its button rather than calling selectTab(), so the delegated listener also
   * updates lastToolsTab and fires the panel telemetry. Calling selectTab() directly would
   * switch the tab and silently drop both. */
  function idleLauncherHtml() {
    if (!flagOn('checklists')) return '';
    return '<div class="instr-launch"><button type="button" class="btn instr-launch-bar" ' +
      'data-open-ckl="1" data-scanner-hint="Open Main Menu → Walkthroughs — guided procedures ' +
      'that check themselves off the instruments as you operate.">' +
      'Try the walkthroughs</button></div>';
  }
  /* THE OPENER OFFER (#811). A short instructor chat for the starting condition the player is
   * sitting at, offered above the walkthroughs bar. One per starting condition: the opener whose
   * plant_id + initial_state match the running plant (RD.OPENERS, scenarios/opener_*.js). One
   * click starts it; "Not now" hides it for this browser SESSION (sessionStorage — OWNER RULING
   * 2026-09-28: "Make it appear in every session instead of being hidden for good."). Ignoring it
   * changes nothing about free play. Behind the 'openers' area flag (site/flags.js). */
  var openerHidden = {};
  function openerDismissed(id) {
    if (openerHidden[id]) return true;
    try { return sessionStorage.getItem('rd_opener_hide_' + id) === '1'; } catch (e) { return false; }
  }
  /* THE OFFER STANDS WHENEVER THE TAB IS IDLE (#811, OWNER 2026-09-28: "keep the button for the
   * full power opener on the instructor tab unless it's showing other content"). Replaces the
   * fresh-plant-only gate. What that gate protected — a long free-play session wiped by one click —
   * is now a one-line CONFIRM when the plant is not fresh (SimulationService.isFreshPlant); a fresh
   * plant starts at once. `openerConfirm` is the id awaiting that confirm. */
  var openerConfirm = null;
  function openerFor() {
    if (!flagOn('openers') || !service) return null;
    var all = RD.OPENERS || {};
    for (var k in all) {
      var o = all[k];
      if (o.plant_id === service.activePlantId && o.initial_state === service.activeInitialState && !openerDismissed(o.id)) return o;
    }
    return null;
  }
  function openerOfferHtml(o) {
    if (!o) return '';
    if (openerConfirm === o.id) {
      return '<div class="instr-launch instr-opener instr-opener-confirm">' +
        '<div class="instr-opener-sub">This restarts the plant at full power. Your current plant will be lost.</div>' +
        '<button type="button" class="btn instr-launch-bar" data-opener-confirm="' + mesc(o.id) + '">Restart at full power</button> ' +
        '<button type="button" class="btn linkish" data-opener-cancel="' + mesc(o.id) + '">Cancel</button></div>';
    }
    return '<div class="instr-launch instr-opener"><button type="button" class="btn instr-launch-bar" ' +
      'data-opener-start="' + mesc(o.id) + '" data-scanner-hint="' + mesc(o.offer || '') + '">' +
      mesc(o.title) + ' — 5 min, guided</button>' +
      '<div class="instr-opener-sub">' + mesc(o.offer || '') +
      ' <button type="button" class="btn linkish" data-opener-dismiss="' + mesc(o.id) + '">Not now</button></div></div>';
  }
  function idleKey() {
    var o = openerFor();
    // A confirm left standing over a plant that is now FRESH (a new load) or has no opener (another
    // IC) is stale: its "Your current plant will be lost" is false. Drop it; the offer comes back.
    if (openerConfirm && (!o || (service.isFreshPlant && service.isFreshPlant()))) openerConfirm = null;
    return (o ? o.id : '-') + '|' + (openerConfirm || '') + '|' + flagOn('checklists') + '|' + !!startDef(latest);
  }
  function showIdleInstructor() {
    setInstrRole('Instructor');
    var cur = $('instrCurrent');
    if (!cur) return;
    cur.classList.add('instr-standby');
    cur.setAttribute('data-idle-key', idleKey());
    cur.innerHTML = (startShowHtml() + openerOfferHtml(openerFor()) + idleLauncherHtml() + IDLE_INSTR_HTML);
  }
  /* WRAPPED, NOT APPENDED TO. renderInstructor dispatches to renderFollow / renderChat /
   * renderChecklist / renderLevelComplete and RETURNS from each — five early returns — so
   * a call placed at the end of its body runs only on the idle path. Measured: walkthrough
   * step text advancing correctly ("Set up the heat sink..." -> "Set the 1/M baseline..."
   * -> "First burst: withdraw...") with the transcript frozen at 0 messages the whole way,
   * because the fold-in was on the one branch that never fires during a walkthrough. */
  function renderInstructor(s) {
    renderInstructorInner(s);
    instrLogTick(s);
    coachToastTick(s);
  }

  /* A SCRIPTED FREE-PLAY START'S LIST (#934). `metadata.start_script` (simulation_service.js) names
   * the start; RD.FREE_PLAY_STARTS[id].list is what this draws in the idle Instructor tab: the start
   * button, then the clock since the trip, then the short list. Nothing here is graded. */
  var startUi = { hiddenEpoch: null, html: null, go: null, lit: -1 };
  function startDef(s) {
    var ss = s && s.metadata && s.metadata.start_script;
    var d = ss && (RD.FREE_PLAY_STARTS || {})[ss.id];
    return d && d.list ? d : null;
  }
  function startHidden(s) { return startUi.hiddenEpoch === s.metadata.timeline_epoch; }
  function startGoHtml(s, list) {
    var m = s.metadata, ss = m.start_script;
    if (ss.armed_at == null) return '<button type="button" class="btn sl-start" data-sl-start="1">' + mesc(list.button) + '</button>';
    if (!ss.fired) {
      return '<button type="button" class="btn sl-start" disabled>Starting in ' +
        Math.max(1, Math.ceil(ss.starts_at - m.sim_time - 1e-6)) + ' s' +
        (m.running ? '' : ': press Play to run the clock') + '</button>';
    }
    return '';   // the clock at the top of the panel counts from the accident now
  }
  function renderStartList(s) {
    var list = startDef(s).list, cur = $('instrCurrent');
    if (!cur) return;
    setInstrRole(list.title);
    if (!cur.querySelector('.start-list')) {
      cur.classList.remove('instr-standby');
      cur.removeAttribute('data-idle-key');
      startUi.go = null;
      var rowN = 0;
      cur.innerHTML = '<div class="start-list"><div class="sl-top"><div class="sl-go"></div>' +
        '<button type="button" class="sl-x" data-sl-hide="1" aria-label="Close the list" title="Close the list. A button on this tab brings it back.">×</button></div>' +
        list.parts.map(function (p) {
          return '<div class="sl-h">' + mesc(p.head) + '</div><table class="sl-t">' + p.rows.map(function (r) {
            return '<tr data-sl-row="' + rowN++ + '"><td class="sl-time">' + mesc(r[0]) + '</td><td><b' + (r[3] && r[3].act ? ' class="sl-act"' : '') + '>' + mesc(r[1]) + '</b> ' + mesc(r[2] || '') + '</td></tr>';
          }).join('') + '</table>';
        }).join('') + (list.end ? '<p class="sl-end">' + mesc(list.end) + '</p>' : '') + '</div>';
    }
    var go = startGoHtml(s, list);
    if (go !== startUi.go) { cur.querySelector('.sl-go').innerHTML = go; startUi.go = go; }
    var done = s.metadata.start_script.done || [];
    cur.querySelectorAll('[data-sl-row]').forEach(function (tr) {
      tr.classList.toggle('sl-done', done.indexOf(+tr.getAttribute('data-sl-row')) >= 0);
    });
    fitStartList(cur.querySelector('.start-list'));
  }
  /* POINTING AT A ROW LIGHTS WHAT IT IS ABOUT *(OWNER, 2026-12-11: "on scenarios when you mouse over a
   * step, let's have it highlight the relevant equipment with that cayenne glow")*: the walkthrough's
   * own hover glow, on the labels the row carries. One row's glow replaces another's. */
  function startRowGlow(e) {
    var tr = e.target.closest && e.target.closest('[data-sl-row]');
    var n = tr ? +tr.getAttribute('data-sl-row') : -1;
    if (n === startUi.lit) return;
    var was = startUi.lit;
    startUi.lit = n;
    if (n < 0) { if (was >= 0) clearHoverGlow(); return; }
    var d = startDef(latest), all = [];
    if (d) d.list.parts.forEach(function (p) { all = all.concat(p.rows); });
    glowLabels((all[n] && all[n][3] && all[n][3].hl) || []);
  }
  document.addEventListener('mouseover', startRowGlow);
  document.documentElement.addEventListener('mouseleave', startRowGlow);   // the pointer left the window: no mouseover follows
  window.addEventListener('resize', function () { fitStartList(document.querySelector('.start-list'), true); });   // paused, nothing else refits it
  /* The list shows whole, with nothing to scroll, whatever font the player's system draws: it clears
   * the tab by 5 px in San Francisco and overran it by 108 in Verdana (1440x900), so the type steps down
   * until it fits. Re-fitted when the list's head changes (a run of digits does not count) and when the
   * tab's size changes: the paint keys on CONTENT only, so it reads no layout (offsetWidth/Height forced
   * one every paint, #935 item 8), and the window `resize` listener plus a ResizeObserver on #instrLog
   * pass `force`. */
  var fitObserved = false, fitBusy = false;
  function fitStartList(el, force) {
    var log = $('instrLog');
    if (!el || !log) return;
    if (!fitObserved && typeof ResizeObserver === 'function') {
      fitObserved = true;
      new ResizeObserver(function () {
        if (!fitBusy) fitStartList(document.querySelector('.start-list'), true);
      }).observe(log);
    }
    var key = (startUi.go || '').replace(/\d+/g, '0');
    if (!force && el.getAttribute('data-fit') === key) return;
    if (!log.offsetHeight) return;   // not laid out (the tab is hidden): no key is set, so the next paint or the observer tries again
    el.setAttribute('data-fit', key);
    fitBusy = true;
    for (var px = 12; px >= 10; px -= 0.5) {
      el.style.fontSize = px + 'px'; el.style.lineHeight = px < 12 ? '1.25' : '';
      if (log.scrollHeight <= log.clientHeight) break;
    }
    fitBusy = false;
  }
  document.addEventListener('click', function (e) {
    if (!e.target.closest) return;
    if (e.target.closest('[data-sl-start]')) cmd({ action: 'begin_start_script' });
    else if (e.target.closest('.bd-tag-lift')) cmd({ action: 'remove_start_tag' });
    else if (e.target.closest('[data-sl-hide]')) { startUi.hiddenEpoch = latest.metadata.timeline_epoch; showIdleInstructor(); }
    else if (e.target.closest('[data-sl-show]')) { startUi.hiddenEpoch = null; renderStartList(latest); }
  });
  function startShowHtml() {
    var d = startDef(latest);
    return d ? '<div class="instr-launch"><button type="button" class="btn instr-launch-bar" data-sl-show="1">' +
      mesc(d.list.show) + '</button></div>' : '';
  }
  /* THE FREE-PLAY DEBRIEF (#818). The instructor layer writes `instructor.coach` after a trip or
   * an injected failure in free play: four short lines read off the instruments and alarms
   * (what happened, what the automatic systems did, readings worth watching, settled or still
   * changing). This draws it in the Instructor tab, raises ONE dismissible toast per event
   * pointing at that tab, and offers Retry — the existing rewind, to the newest checkpoint at
   * or before the moment the event began (the service lays one right before a free-play
   * injection or manual trip, so Retry lands on that instant). Dismiss returns the tab to its
   * usual free-play content for this event; the next event brings the debrief back. */
  var coachUi = { hidden: {}, toastSeq: 0, bound: false, html: null };
  /* none on a scripted start (#934): the debrief would replace the list the start is for */
  function coachOf(s) { return startDef(s) ? null : (s && s.instructor && s.instructor.coach) || null; }
  function coachVisible(s) { var c = coachOf(s); return !!(c && !coachUi.hidden[c.seq]); }
  function coachRetryIdx(c) {
    var cps = (service && service.checkpoints) || [];
    for (var i = cps.length - 1; i >= 0; i--) {
      var m = cps[i] && cps[i].metadata;
      if (m && m.sim_time <= c.before_t + 1e-6) return i;
    }
    return -1;
  }
  function coachBind() {
    if (coachUi.bound) return;
    var card = $('instructorCard');
    if (!card) return;
    coachUi.bound = true;
    card.addEventListener('click', function (e) {
      var rt = e.target.closest('[data-coach-retry]');
      if (rt) {
        e.preventDefault();
        var c = coachOf(latest);
        var idx = c ? coachRetryIdx(c) : -1;
        if (idx < 0) { showToast('No saved point before this event to go back to.', 'error'); return; }
        cmd({ action: 'rewind', steps: service.checkpoints.length - idx, exact: true });
        coachToastHide();
        return;
      }
      var dm = e.target.closest('[data-coach-dismiss]');
      if (dm) {
        e.preventDefault();
        coachUi.hidden[+dm.getAttribute('data-coach-dismiss')] = true;
        coachUi.html = null;
        coachToastHide();
        showIdleInstructor();
      }
    });
  }
  function renderCoach(s) {
    coachBind();
    var c = coachOf(s), cur = $('instrCurrent');
    if (!c || !cur) return;
    setInstrRole('Instructor');
    var idx = coachRetryIdx(c);
    var body = '';
    (c.lines || []).forEach(function (ln) {
      if (ln.kind === 'watch' && ln.items && ln.items.length) {
        body += '<div class="coach-line coach-watch"><span class="coach-lead">Worth watching</span><ul>' +
          ln.items.map(function (it) {
            return '<li><span class="cw-k">' + mesc(it.label) + '</span> <span class="cw-v mono">' + mesc(it.value) +
              '</span> <span class="cw-t cw-' + mesc(it.trend) + '">' + mesc(it.trend) + '</span></li>';
          }).join('') + '</ul></div>';
      } else {
        body += '<p class="coach-line coach-' + mesc(ln.kind) + (ln.kind === 'status' && c.settled ? ' settled' : '') + '">' + mesc(ln.text) + '</p>';
      }
    });
    var html = '<div class="coach" data-coach-seq="' + (+c.seq) + '">' +
      '<div class="coach-head"><span class="coach-title">' + mesc(c.title) + '</span>' +
      '<span class="coach-since mono">since ' + alarmClock(c.since) + '</span></div>' + body +
      '<div class="coach-btns"><button type="button" class="btn coach-retry" data-coach-retry="' + (+c.seq) + '"' +
      (idx < 0 ? ' disabled title="No saved point before this event to go back to."'
               : ' title="Rewind the plant to ' + alarmClock(service.checkpoints[idx].metadata.sim_time) + ', just before this began."') +
      '>Retry from just before</button> ' +
      '<button type="button" class="btn linkish" data-coach-dismiss="' + (+c.seq) + '">Dismiss</button></div></div>';
    if (html !== coachUi.html || !cur.querySelector('.coach')) {
      cur.classList.remove('instr-standby');
      cur.removeAttribute('data-idle-key');
      cur.innerHTML = html;
      coachUi.html = html;
    }
  }
  function coachToastHide() {
    var t = $('coachToast');
    if (t) t.classList.remove('show');
  }
  function coachToastTick(s) {
    var c = coachOf(s), t = $('coachToast');
    if (!c || coachUi.hidden[c.seq]) { if (t) coachToastHide(); return; }
    if (paneVisible('instructor')) { if (t) coachToastHide(); coachUi.toastSeq = c.seq; return; }
    if (c.seq === coachUi.toastSeq) return;      // one toast per event, never a repeat
    coachUi.toastSeq = c.seq;
    /* Anchored under the TAB BAR, over the tools panel, not over the board: placed over the
     * plant area it covered the pressurizer and steam generator level tiles at exactly the
     * moment those readings matter (seen in the #818 screenshots). */
    var bar = document.getElementById('tabbar');
    if (!bar) return;
    if (!t) {
      var host = document.body;
      t = document.createElement('div'); t.id = 'coachToast'; t.className = 'coach-toast';
      t.setAttribute('role', 'status');
      t.innerHTML = '<span class="coach-toast-msg"></span> ' +
        '<button type="button" class="btn coach-toast-open">Open the Instructor tab</button>' +
        '<button type="button" class="coach-toast-x" aria-label="Dismiss">×</button>';
      t.addEventListener('click', function (e) {
        if (e.target.closest('.coach-toast-open')) {
          var tb = document.querySelector('#tabbar [data-tab="instructor"]');
          if (tb) tb.click();
          coachToastHide();
        } else if (e.target.closest('.coach-toast-x')) coachToastHide();
      });
      host.appendChild(t);
    }
    t.querySelector('.coach-toast-msg').textContent = c.title + ': the Instructor tab has a short summary of what the board shows.';
    var r = bar.getBoundingClientRect();
    t.style.top = Math.round(r.bottom + 6) + 'px';
    t.style.left = Math.round(r.left + 6) + 'px';
    t.style.width = Math.max(200, Math.round(r.width - 12)) + 'px';
    t.classList.add('show');
  }
  function renderInstructorInner(s) {
    // Rewind is live whenever a checkpoint exists (beats / follow steps / sandbox).
    var noCp = !(service && service.checkpoints && service.checkpoints.length);
    /* while a walkthrough runs, the only rewind is its own step rewind (#660 item 17) */
    var wtRunning = !!(s && s.instructor && s.instructor.checklist);
    document.querySelectorAll('[data-fnav="rewind"]').forEach(function (rw) { rw.disabled = noCp || wtRunning; });
    var crw = $('chartRewindBtn');
    if (crw) crw.disabled = noCp || wtRunning;
    syncSpeedUI(s);
    syncPacingUI(s);
    renderHighlight(s);
    renderScope(s);
    applyStartChart(s);   // before the two that borrow the chart from it
    applyInstrTrend(s);   // after the highlight: it adds its own glow, which that pass would clear
    applyCklChart(s);     // a walkthrough step's chart preset (#670)
    instrGateOpen(s);     // a step that blocks progress opens the card, once per beat (#439)
    // Follow state is derived FROM the snapshot (the Instructor owns it); ui.follow
    // is just a synced mirror. This survives start_follow's internal plant reset,
    // save/load restores, and anything else that broadcasts mid-transition.
    var cklRun = $('cklRun');
    var runningCkl = !!(s.instructor && s.instructor.checklist);
    if (!runningCkl && cklState.view === 'run') cklState.view = 'list';
    if (cklRun) cklRun.hidden = !runningCkl;   // in the Instructor pane, up whenever a walkthrough runs
    /* #687 item 2 — the End-walkthrough row is a sibling of the card now, so it needs the same
     * per-broadcast gate; without it the row survives every path that hides #cklRun. */
    var cklBtnsEl = $('cklBtns');
    if (cklBtnsEl && !runningCkl) { cklBtnsEl.hidden = true; cklBtnsEl.innerHTML = ''; }
    /* THE CHECKLIST TEARDOWN MUST HAPPEN BEFORE ANY EARLY RETURN (#598 item 12). This
     * used to sit ~25 lines below, under three of them — the follow branch, the chat
     * branch and the checklist branch. The instructor layer clears the checklist when a
     * walkthrough or a scenario starts (instructor_layer.js _clear), so that transition
     * returned at the follow/chat branch and resetCkl() never ran: the persistent green
     * step glow was stranded on the board with nothing left in the UI able to clear it.
     * The condition is the snapshot's, not the render path's — no checklist in the
     * snapshot means the card and its glow are stale, whatever we are about to draw. */
    if (cklState.key && !(s.instructor && s.instructor.checklist)) resetCkl();
    var fb = s.instructor && s.instructor.follow;
    if (fb) {
      ui.follow = { id: fb.procedure_id };
      syncInstrNav('follow');
      var prF = ((RD.MANUAL_PROCEDURES || {})[ui.engineKey] || []).filter(function (x) { return x.id === fb.procedure_id; })[0];
      setInstrRole(prF && prF.title ? prF.title : 'Procedure');
      renderFollow(s);
      return;
    }
    if (ui.follow) ui.follow = null;              // the snapshot says the follow ended
    // Chat-mode scenarios (TMI-2 M5): a scrolling multi-speaker transcript
    // replaces the single-slot commentary card. Level-complete renders inline.
    if (s.instructor && s.instructor.chat) { syncInstrNav('chat'); renderChat(s); return; }
    if (chatState.sid) resetChat();
    // Auto-checklist (Path 3): painted in the Checklists tab, not this card.
    var ckb = s.instructor && s.instructor.checklist;
    if (ckb) {
      /* The walkthrough IS the Instructor's card (#660 item 15): the step card above, the
       * instructor's own line (check-offs, overtaken notes) as plain text beneath it. */
      renderChecklist(s, ckb);
      syncInstrNav('idle');
      instrHeaderless(true);   /* #687 item 1 — no "Walkthrough" heading, and no empty strip */
      var curW = $('instrCurrent');
      /* a FINISHED walkthrough is free play (#818 review): a trip or injection after it gets the
       * debrief under the finished card, as it would with no walkthrough loaded */
      if (curW && ckb.complete && coachVisible(s)) { curW.classList.remove('instr-standby'); renderCoach(s); return; }
      if (curW) {
        if (curW.querySelector('.coach')) coachUi.html = null;
        curW.classList.remove('instr-standby');
        var wmsg = s.instructor.message || '';
        if (curW.textContent !== wmsg) curW.textContent = wmsg;
      }
      return;
    }
    var lc = s.instructor && s.instructor.level_complete;
    if (lc) { syncInstrNav('lc'); msgHold.queue = []; msgHold.shown = null; setInstrRole('Instructor'); renderLevelComplete(s, lc); return; }
    syncInstrNav(ui.scenario ? 'scenario' : 'idle');
    lastLcKey = null;
    if (startDef(s) && !startHidden(s) && !ui.scenario) { msgHold.shown = null; renderStartList(s); return; }   // #934
    var cur = $('instrCurrent');
    var msg = (s.instructor && s.instructor.message) ? s.instructor.message : null;
    if (msg && msg !== lastInstrMsg) {
      if (msgHold.bypass) { msgHold.queue = []; msgHold.shown = null; msgHold.bypass = false; }
      if (msg !== msgHold.shown && msgHold.queue.indexOf(msg) === -1) {
        msgHold.queue.push(msg);
        if (msgHold.queue.length > 3) msgHold.queue.shift();   // never lag reality by more than 3 cards
      }
    }
    lastInstrMsg = msg;
    var now = Date.now() / 1000;
    var dwellMet = !msgHold.shown || (now - msgHold.at) >= msgDwellS(msgHold.shown);
    if (msgHold.queue.length && dwellMet) {
      msgHold.shown = msgHold.queue.shift();
      msgHold.at = now;
      setInstrRole(ui.scenario ? 'Instructor' : 'Instructor');
      cur.textContent = msgHold.shown; cur.classList.remove('instr-standby');
      // No focus steal (#237): the collapsed card already shows this line
      // one-line ellipsized — cue the header and let the player expand.
      instrAttention();
    } else if (!msg && !msgHold.queue.length && dwellMet) {
      if (coachVisible(s)) { msgHold.shown = null; renderCoach(s); }   // the free-play debrief (#818)
      else if (msgHold.shown !== null || !cur.querySelector('.instr-idle') || cur.getAttribute('data-idle-key') !== idleKey()) {
        msgHold.shown = null;
        showIdleInstructor();
      }
    }
  }

  // ============================================================ chat mode (TMI-2 M5)
  // Renders instructor.chat: a persistent multi-speaker transcript with an
  // in-fiction shift clock, elapsed-time dividers on AUTHORED time skips only,
  // and the pending beat's chat button (acknowledge or fast-forward).
  // Lines REVEAL ONE AT A TIME on a real-time reading cadence (conversation,
  // not a dump) — display-only pacing; the engine's log is untouched.
  var chatState = { sid: null, shown: 0, nextAt: 0, instantThrough: 0, rev: -1, reg: null, storySec: null, lastT: null, btnKey: null, skipBid: null, lcKey: null };
  function resetChat() {
    chatState = { sid: null, shown: 0, nextAt: 0, instantThrough: 0, rev: -1, reg: null, storySec: null, lastT: null, btnKey: null, skipBid: null, lcKey: null };
    var card = $('instructorCard');
    if (card) card.classList.remove('chat-mode');
    setInstrRole('Instructor');
  }
  var CHAT_SPEAKERS = {
    sup: 'Shift Supervisor', supx: 'Shift Supervisor', aux: 'Aux Operator',
    chief: 'Chief', sys: 'ANNUNCIATOR', player: 'You', instr: 'Instructor',
  };
  // A chat transcript's content: a scenario, or an opener (#811) — both run as instructor scenarios.
  function chatDef(sid) {
    return (sid && ((RD.SCENARIOS && RD.SCENARIOS[sid]) || (RD.OPENERS && RD.OPENERS[sid]))) || null;
  }
  // `chat_clock: 'elapsed'` (openers): stamp lines with time since the chat began, not the
  // TMI-2 night-shift wall clock.
  function chatElapsed(t) {
    if (chatState.t0 == null) chatState.t0 = t;
    var sec = Math.max(0, Math.round(t - chatState.t0));
    return Math.floor(sec / 60) + ':' + (sec % 60 < 10 ? '0' : '') + (sec % 60);
  }
  // In-fiction wall clock: the shift picks up at 03:53 — the real TMI-2 turbine
  // trip landed at 04:00:37, seven minutes into anyone's coffee. The clock runs
  // on the authored STORY timeline (beat `story_min` anchors) so the historical
  // durations survive the sim's compression — the "it took 80 minutes" numbers
  // are part of the lesson (Spec §2.2 guardrail). Entries without an anchor
  // advance the story clock by elapsed sim time since the previous entry.
  function chatStorySec(e) {
    if (e.story != null) {
      chatState.storySec = e.story * 60;
    } else if (chatState.storySec != null && chatState.lastT != null) {
      chatState.storySec += Math.max(0, e.t - chatState.lastT);
    } else {
      chatState.storySec = 0;
    }
    chatState.lastT = e.t;
    return chatState.storySec;
  }
  function chatClock(storySec) {
    var secs = 3 * 3600 + 53 * 60 + Math.max(0, storySec);
    var h = Math.floor(secs / 3600) % 24, m = Math.floor((secs % 3600) / 60);
    return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
  }
  function chatGapText(gapSec) {
    var min = Math.round(gapSec / 60);
    if (min >= 55) {
      var hr = Math.round(min / 30) / 2;
      return 'about ' + (hr === Math.floor(hr) ? hr : hr.toFixed(1)) + ' hour' + (hr > 1 ? 's' : '') + ' pass' + (hr > 1 ? '' : 'es');
    }
    return min < 2 ? 'a couple of minutes pass' : 'about ' + min + ' minutes pass';
  }
  function chatLineHtml(e) {
    var txt = e[ui.register] || e.learning || '';
    var prevStory = chatState.storySec;
    var story = chatStorySec(e);
    var h = '';
    // Elapsed-time dividers ONLY on authored skips (beat `time_skip: true`) —
    // an ordinary continuous conversation never shows an artificial time jump,
    // however far the story clock drifts (the timestamps carry the drift).
    if (e.skip && prevStory != null && (story - prevStory) > 90) {
      h += '<div class="chat-gap">⏱ ' + mesc(chatGapText(story - prevStory)) + '</div>';
    }
    var def = chatDef(chatState.sid);
    var stamp = (def && def.chat_clock === 'elapsed') ? chatElapsed(e.t) : chatClock(story);
    var pt = e.point && e.point.length ? ' data-point="' + mesc(e.point.join('|')) + '" data-scanner-hint="Click to show it on the board again."' : '';
    h += '<div class="chat-line chat-' + mesc(e.speaker) + (pt ? ' chat-has-point' : '') + '"' + pt + '>' +
      '<span class="chat-meta">' + stamp + ' · ' + mesc(CHAT_SPEAKERS[e.speaker] || e.speaker) + '</span>' +
      '<span class="chat-txt">' + mesc(txt) + '</span></div>';
    return h;
  }
  // Reading cadence for the one-at-a-time reveal (~220 wpm), clamped so short
  // annunciator callouts don't flash past and long lines don't stall the flow.
  function chatDwellS(e) {
    // A `pace: 'reading'` scenario (the openers, #811) reveals on the instructor's own reading
    // clock — the flow waits the same time before its next beat, so line and board stay together.
    var d = chatDef(chatState.sid);
    if (d && d.pace === 'reading' && RD.InstructorLayer && RD.InstructorLayer.readingSeconds) return RD.InstructorLayer.readingSeconds(e);
    var w = String(e.learning || '').trim().split(/\s+/).length;
    return Math.min(7, Math.max(1.0, w / 3.7 + 0.4));
  }
  function chatPendingBeat(s) {
    var sid = s.instructor.scenario_id, bid = s.instructor.current_beat_id;
    var sc = chatDef(sid);
    if (!sc || bid == null) return null;
    var beats = sc.beats || [];
    for (var i = 0; i < beats.length; i++) if (beats[i].id === bid) return beats[i];
    return null;
  }
  function renderChat(s) {
    var chat = s.instructor.chat;
    var sid = s.instructor.scenario_id;
    var card = $('instructorCard');
    var cur = $('instrCurrent');
    var rebuild = chatState.sid !== sid || chatState.reg !== ui.register ||
      chat.log.length < chatState.shown || !$('chatLog');
    if (rebuild) {
      var freshConversation = chatState.sid !== sid && chat.log.length <= 4;
      resetChat();
      chatState.sid = sid; chatState.reg = ui.register;
      // Backlog policy: a rebuild over existing history (register switch, a
      // restored save) shows the past instantly and paces only what follows;
      // a genuinely new conversation paces from its first line.
      chatState.instantThrough = freshConversation ? 0 : Math.max(0, chat.log.length - 1);
      cur.classList.remove('instr-standby');
      var isOpener = !!(sid && RD.OPENERS && RD.OPENERS[sid]);
      cur.innerHTML = '<div class="chat-log" id="chatLog"></div><div class="chat-btns" id="chatBtns"></div>' +
        (isOpener ? '<div class="chat-end"><button type="button" class="btn ghost" data-opener-end="1" ' +
          'data-scanner-hint="End the guided opener and keep the plant as it is, clock at 1×.">End</button></div>' : '');
      if (card) card.classList.add('chat-mode');
      // The persona header stays visible in chat mode now (#237) — it is the
      // collapse affordance and the mid-scenario orientation line. It shows the
      // SCENE (scenario title), never a speaker: the transcript's per-line
      // headers carry who is talking, and a fixed speaker up top would lie
      // whenever anyone else speaks (instructor-vs-supervisor register rule).
      var sc0 = chatDef(sid);
      setInstrRole((sc0 && sc0.title) ? sc0.title : 'Scenario');
    }
    var logEl = $('chatLog');
    // One-at-a-time reveal on a real-time reading cadence. Player-outgoing
    // bubbles appear immediately (they ARE the player's click); everything
    // else waits its turn behind the line being read.
    var now = Date.now() / 1000;
    var revealed = false;
    while (chatState.shown < chat.log.length) {
      var e = chat.log[chatState.shown];
      var instant = chatState.shown < chatState.instantThrough || e.speaker === 'player';
      if (!instant && now < chatState.nextAt) break;
      logEl.insertAdjacentHTML('beforeend', chatLineHtml(e));
      chatState.shown++;
      if (!instant && e.point) chatPoint(e.point);   // the line appears -> its pointer (#811); backlog does not flash
      chatState.nextAt = now + (instant ? 0.8 : chatDwellS(e));
      revealed = true;
    }
    if (revealed) {
      logEl.scrollTop = logEl.scrollHeight;
      // No focus steal per line (#237) — the scenario's opening already expanded
      // the card (startScenario). If the player has since collapsed it, cue.
      var iCard = $('instructorCard');
      if (iCard && !iCard.classList.contains('expanded')) { instrAttention(); iCard.querySelector('.instr-current').scrollTop = 1e6; }
    }
    chatState.rev = chat.rev;
    var unrevealed = chatState.shown < chat.log.length;
    // Buttons / level-complete zone under the transcript — held back until the
    // conversation has fully played out (no acknowledging unread dialogue).
    var btns = $('chatBtns');
    if (unrevealed) {
      // #237: transcript-level catch-up. The reading cadence is right for first
      // play, but replays/rewinds re-pace old dialogue — one tap dumps the rest
      // of the pending lines instantly. Display-only: the engine log is untouched.
      if (chatState.btnKey !== '__revealing__') {
        chatState.btnKey = '__revealing__';
        btns.innerHTML = '<button class="btn ghost chat-reveal-all" data-chatrevealall="1" title="Show the instructor&#39;s pending messages now — skips nothing." ' +
          'data-scanner-hint="Reveal all — show the rest of this conversation at once instead of line-by-line.">⏩ reveal all</button>';
      }
      return;
    }
    var lc = s.instructor.level_complete;
    if (lc) {
      var lcKey = lc.title + '|' + lc.outcome + '|' + (lc.actions || []).join(',');
      if (lcKey !== chatState.lcKey) {
        chatState.lcKey = lcKey; chatState.btnKey = null;
        recordCompletion();
        var ab = (lc.actions || []).map(function (a) {
          var lbl = a === 'continue' ? 'Continue' : a === 'retry' ? '↺ Retry' : '⏪ Rewind';
          return '<button class="btn" data-lc="' + a + '">' + lbl + '</button>';
        }).join(' ');
        btns.innerHTML = '<div class="lc-panel"><div class="lc-title">🏁 ' + mesc(lc.title) + '</div>' +
          (lc.outcome ? '<div class="m-note">' + mesc(lc.outcome) + '</div>' : '') +
          '<div class="lc-actions">' + ab + '</div></div>';
        logEl.scrollTop = logEl.scrollHeight;
      }
      return;
    }
    chatState.lcKey = null;
    var beat = chatPendingBeat(s);
    var cb = beat && beat.chat_button;
    var bid = beat ? beat.id : null;
    if (chatState.skipBid && chatState.skipBid !== bid) chatState.skipBid = null;
    /* ASK BUTTONS (#811, OWNER RULING 2026-10-09 "do 1,2"): a beat's `ask_buttons` show while its
     * BRANCHES are watched (it has fired; the player is on its ask) — "Show me", or the early
     * trip's "Restart the opener" / "Carry on". The first is the primary. Such a beat's own
     * `chat_button` (the Ready that fired it) is not shown again over its ask: it did nothing there. */
    var asking = !!(beat && beat.ask_buttons && s.instructor.branch_beat_id === bid);
    var key = bid + '|' + (asking ? 'ask' : (cb ? cb.style : '')) + '|' + ui.register + '|' + (chatState.skipBid === bid);
    if (key === chatState.btnKey) return;
    chatState.btnKey = key;
    if (asking) {
      btns.innerHTML = beat.ask_buttons.map(function (b, i) {
        var lbl = b['label_' + ui.register] || b.label_learning || b.style;
        return '<button class="btn chat-btn ' + (i === 0 ? 'chat-btn-ack' : 'ghost chat-btn-alt') +
          '" data-chatbtn="' + mesc(b.style) + '">' + mesc(lbl) + '</button>';
      }).join('');
      return;
    }
    if (!cb || (cb.style === 'skip' && chatState.skipBid === bid)) {
      btns.innerHTML = (cb && cb.style === 'skip')
        ? '<div class="chat-ff">⏩ running ahead — the board will pull us back</div>' : '';
      return;
    }
    var label = cb['label_' + ui.register] || cb.label || (cb.style === 'skip' ? 'Wait' : 'Ready');
    btns.innerHTML = '<button class="btn chat-btn chat-btn-' + mesc(cb.style || 'ack') +
      '" data-chatbtn="' + mesc(cb.style || 'ack') + '" data-chatspeed="' + (cb.speed || 60) + '">' +
      mesc(label) + '</button>';
  }
  function chatButtonAction(style, speed) {
    chatState.nextAt = 0;   // the click says "read" — release the reveal queue
    if (style === 'skip') {
      var s = latest, beat = s && s.instructor && chatPendingBeat(s);
      chatState.skipBid = beat ? beat.id : null;
      chatState.btnKey = null;
      cmd({ action: 'set_speed', value: speed || 60 });
      if (latest) renderChat(latest);
      return;
    }
    // The early trip's "Restart the opener" (#811, 2026-10-09): the finish card's Retry path —
    // a fresh opener at full power. Filed as an abandon at the beat it left, like End.
    if (style === 'restart') {
      var rs = latest, rid = ui.opener || (rs && rs.instructor && rs.instructor.scenario_id);
      var rop = rid && RD.OPENERS && RD.OPENERS[rid];
      if (!rop) return;
      TEL.missionAbandon(rid, Math.max(0, rop.beats.map(function (b) { return b.id; }).indexOf(rs.instructor.current_beat_id)));
      startOpener(rid);
      // The button stands until the next broadcast re-renders: a double-click's second press
      // filed a second abandon (against the fresh mission) and restarted twice (#811 QA 2026-10-09).
      var rb = $('chatBtns'); if (rb) rb.innerHTML = '';
      return;
    }
    // A named ask button ("Show me", "Carry on") names itself; the plain Ready does not (#811).
    cmd(style === 'show_me' || style === 'carry_on' ? { action: 'instructor_continue', button: style } : { action: 'instructor_continue' });
  }

  /* THE LIVE PAIR on the TMI-2 deception beats (#670 redesign, OWNER RULING 2026-10-14). A step that
   * authors `pair: true` draws PRESSURIZER LEVEL (the board's gauge) beside RCS INVENTORY (the
   * plant's true coolant mass) with the direction each is moving, so the deciding card shows the
   * two disagreeing. HARD RULE 1, instruments vs truth: RCS INVENTORY has no instrument on this
   * board, so it is the explicit diagnostic overlay and is drawn only where the strip chart draws
   * truth (`chartTruth()`, Learning mode). In Realistic mode the row keeps the gauge alone and
   * says where the other number lives: the strip chart, which traces RCS INVENTORY (a series with
   * no instrument) as truth in both modes — so the card must not call it Learning-only while the
   * chart below it draws it (quality pass 2026-10-14). Direction is read over the last 30 plant-seconds; while a
   * pause holds the clock, the last direction stands. */
  var cklPairHist = { gk: null, rows: [], dir: {} };
  function cklPairRow(s, gk, spec, st) {
    if (Array.isArray(spec)) return cklPairSeries(s, gk, spec, st);   // `pair: [seriesA, seriesB]` (2026-10-14) -- `pair: true` below is untouched
    var ins = s && s.instruments, tru = s && s.true_state;
    if (!ins || ins.pzr_level == null) return null;
    var t = (s.metadata && s.metadata.sim_time) || 0, lvl = +ins.pzr_level;
    var inv = (tru && tru.core_inventory_pct != null) ? +tru.core_inventory_pct : null;
    if (cklPairHist.gk !== gk) cklPairHist = { gk: gk, rows: [], dir: {} };
    var H = cklPairHist.rows;
    if (H.length && t < H[H.length - 1].t) { H.length = 0; cklPairHist.dir = {}; }   // a rewind inside the step: the clock went back, the old direction is stale
    if (!H.length || t > H[H.length - 1].t) H.push({ t: t, l: lvl, i: inv });
    while (H.length > 2 && t - H[1].t >= 30) H.shift();
    function dir(key, now) {
      var o = H[0], pegL = now != null && (now >= 99 || now <= 1);
      if (o && t - o.t >= 5 && now != null && o[key] != null) {
        var d = now - o[key];
        /* RCS INVENTORY is the true-state mass, so it carries no gauge noise and is judged on its
         * RATE (#670, 2026-10-14). MEASURED, routes gate typical route, step 9: inventory falls
         * 0.6 %/plant-min (25.8 -> 22.7 % over 51-56 plant-min), i.e. 0.3 % per 30 s, the old fixed
         * band's edge, so the card read "21 % steady" while it fell. 0.1 %/min still calls the
         * 20.5-21.6 % plateau after the block valve (0.014 %/min) steady. The gauge keeps the band. */
        var rate = d / (t - o.t) * 60;
        cklPairHist.dir[key] = key === 'i'
          ?(t - o.t >= 10 ? (rate > 0.1 ? 'rising' : rate < -0.1 ? 'falling' : 'steady') : (cklPairHist.dir[key] || ''))
          : (d > 0.3 && !(pegL && Math.round(now) === Math.round(o[key])) ? 'rising' : d < -0.3 && !(pegL && Math.round(now) === Math.round(o[key])) ? 'falling' : 'steady');
        /* the GAUGE half says "steady" AT ITS PEG while its drawn (rounded) number has not changed (TMI-2 layman
         * pass 4): PRESSURIZER LEVEL dipping 100 -> 99.5 at the top of its scale read "100 % falling" in 7
         * samples. Only at the scale ends (`pegL`): elsewhere a clear move keeps its word even inside one drawn
         * unit. RCS INVENTORY keeps its rate rule above. */
      }
      return cklPairHist.dir[key] || '';
    }
    var dl = dir('l', lvl), di = dir('i', inv);
    var showInv = chartTruth() && inv != null;
    return 'PRESSURIZER LEVEL ' + Math.round(lvl) + ' %' + (dl ? ' ' + dl : '') + '  |  ' +
      (showInv ? 'RCS INVENTORY ' + Math.round(inv) + ' %' + (di ? ' ' + di : '')
        // the strip chart traces a no-instrument series as truth in BOTH modes (sideOf), and this
        // walkthrough plots RCS INVENTORY there, so point at it rather than call it unavailable
        : ui.series.inventory ? 'RCS INVENTORY: on the strip chart' : 'RCS INVENTORY: Learning mode only');
  }
  /* THE GENERAL PAIR (2026-10-14, OWNER RULING: a walkthrough leg grades ONE plant relationship, chart-led).
   * `pair: [idA, idB]` names two strip-chart series; the row reads `LABEL A nn unit direction  |  LABEL B ...`
   * off the SAME series definitions the chart draws: their label, their fmt (US units first, as the board
   * shows) and their side -- the instrument where one exists, truth where the chart traces truth
   * (sideOf), so Hard Rule 1 is the chart's own and not re-decided here. Direction is the change over a
   * trailing window (60 plant-seconds, or the graded row's own `window`) against 0.25 % of the series' own range (instrument noise sits below that on
   * the PWR2 channels); under 5 s of history the last direction stands. History is keyed to the step
   * (`gk`) and dropped on a step change or when the clock goes back (Rewind). An id that is not a
   * series on this plant, or has no reading yet, draws no row at all rather than half of one. */
  /* THE GRADED SIDE WINS (heatup step 11 review, 2026-10-15, browser-measured): in Learning mode sideOf() traces
   * TRUTH, so the row read the TRUE margin (297 degF "falling" at step entry) beside a SUBCOOLING MARGIN tile pegged
   * at 149 degF -- and the step's `moves` row grades that pegged instrument. A series whose instrument channel a
   * `moves` row on this step grades (its `p` or `with.p`) is read off that instrument, so the card's two numbers are
   * the ones the row ticks on. Rows graded on true state (TMI-2 step 9's RCS INVENTORY, `pair: true` above) and
   * every other series keep sideOf; the chart's own Learning-mode truth is not touched. Pure, so the browser gate
   * calls it directly. */
  function cklGradedIns(s, st) {
    var IL = RD.InstructorLayer, out = {};
    if (!st || !s || !IL || !IL.gradedInstrument) return out;
    (st.accs || []).forEach(function (e) {
      if (!e || e.op !== 'moves') return;
      [e.p, e.with && e.with.p].forEach(function (p) { var iid = p ? IL.gradedInstrument(s, p) : null; if (iid) out[iid] = Math.max(out[iid] || 0, e.window > 0 ? e.window : 1); });   /* value = the row's window (plant s): cklPairSeries' direction span */
    });
    return out;
  }
  /* The BOARD's name for a pair series (review item 3): the tile engraving the step text uses, not the strip-chart
   * lane label ("TAVG", "SUBCOOL"). Ids not listed fall back to the lane label. */
  var CKL_PAIR_NAMES = { tavg: 'AVG COOLANT TEMPERATURE', subcool: 'SUBCOOLING MARGIN', pressure: 'PRIMARY PRESSURE',
    steam_p: 'STEAM PRESS', power: 'REACTOR POWER', sur: 'STARTUP RATE', pzr_level: 'PRESSURIZER LEVEL',
    inventory: 'RCS INVENTORY', dump_valve: 'STEAM DUMP' };
  var cklSerHist = { gk: null, rows: [], dir: {} };
  /* THE DIRECTION WORD IS TAKEN OVER A FIXED PLANT-TIME SPAN (lower power 2 / cooldown 4 reviews, 2026-10-15), not
   * against the previous broadcast: at 600x broadcasts land 43-60 plant-s apart, and cooldown's STEAM PRESS (15 psi
   * per 600 s, band 3.6 psi) read 'steady' in 44 % of samples while falling. A series a `moves` row grades (either
   * side) uses THAT row's window, so the word agrees with the tick beside it; any other series CKL_PAIR_SPAN_S. The
   * value at the span's trailing edge is interpolated; until the history reaches it, the oldest sample (>= 5 s). */
  var CKL_PAIR_SPAN_S = 60;
  function cklPairSeries(s, gk, ids, st) {
    if (!s || ids.length < 2) return null;
    var sers = [seriesById(ids[0]), seriesById(ids[1])];
    if (!sers[0] || !sers[1]) return null;
    var gIns = cklGradedIns(s, st);
    function read(ser) {
      var side = sideSolid(sideOf(ser, true)), v = null;
      if (ser.instr && gIns[ser.instr] && ser.get) side = 'ind';
      try {
        if (side === 'phys' && ser.tru && s.true_state) v = ser.tru(s.true_state);
        else if (ser.get && s.instruments) v = ser.get(s.instruments);
        else if (ser.ctl) v = ser.ctl(s.control_state || {}, setpointsOf(s));
      } catch (e) { v = null; }
      return (v == null || !isFinite(v)) ? null : +v;
    }
    var vals = [read(sers[0]), read(sers[1])];
    if (vals[0] == null || vals[1] == null) return null;
    var t = (s.metadata && s.metadata.sim_time) || 0;
    if (cklSerHist.gk !== gk) cklSerHist = { gk: gk, rows: [], dir: {} };
    var H = cklSerHist.rows;
    if (H.length && t < H[H.length - 1].t) { H.length = 0; cklSerHist.dir = {}; }
    if (!H.length || t > H[H.length - 1].t) H.push({ t: t, v: vals });
    var span = [0, 1].map(function (k) { return (sers[k].instr && gIns[sers[k].instr]) || CKL_PAIR_SPAN_S; });
    var spanMax = Math.max(span[0], span[1]);
    while (H.length > 2 && t - H[1].t >= spanMax) H.shift();
    function baseAt(k) {   // the reading `span[k]` plant-s ago, interpolated; the oldest sample while the history is shorter
      var te = t - span[k], i0 = -1;
      for (var i = 0; i < H.length; i++) if (H[i].t <= te) i0 = i;
      if (i0 < 0 || i0 >= H.length - 1) return H[Math.max(0, i0)].v[k];
      var a = H[i0], b = H[i0 + 1], f = (b.t > a.t) ? (te - a.t) / (b.t - a.t) : 0;
      return a.v[k] + (b.v[k] - a.v[k]) * f;
    }
    return [0, 1].map(function (k) {
      var ser = sers[k], o = H[0];
      if (o && t - o.t >= 5) {
        var r = serRange(ser), band = Math.abs(r[1] - r[0]) * 0.0025, d = vals[k] - baseAt(k);
        var dw = d > band ? 'rising' : d < -band ? 'falling' : 'steady';
        /* "steady" AT A SCALE END while the DRAWN number has not changed over the span (TMI-2 layman pass 4): a
         * pegged gauge dipping inside one drawn unit read "falling" beside digits that never moved. ONLY within 1 %
         * of the range's ends (review, 2026-10-15): applied everywhere it turned cooldown 4's TAVG, whole-°F
         * display, ~1 °F/min fall, "steady" in 8 % of samples with 46 word toggles over the step. */
        var span0 = Math.abs(r[1] - r[0]), lo = Math.min(r[0], r[1]), hi = Math.max(r[0], r[1]);
        var pegS = (vals[k] >= hi - 0.01 * span0 && vals[k] <= hi) || (vals[k] <= lo + 0.01 * span0 && vals[k] >= lo);
        if (dw !== 'steady' && pegS) { try { var f0 = ser.fmt ? ser.fmt(baseAt(k)) : baseAt(k).toFixed(1), f1 = ser.fmt ? ser.fmt(vals[k]) : vals[k].toFixed(1); if (f0 === f1) dw = 'steady'; } catch (e) {} }
        cklSerHist.dir[k] = dw;
      }
      var txt;
      try { txt = ser.fmt ? ser.fmt(vals[k]) : vals[k].toFixed(1); } catch (e) { txt = vals[k].toFixed(1); }
      return (CKL_PAIR_NAMES[ser.id] || String(ser.label).toUpperCase()) + ' ' + txt + (cklSerHist.dir[k] ? ' ' + cklSerHist.dir[k] : '');
    }).join('  |  ');
  }
  /* The side-panel half: one line under the ACTIVE step, filled IN PLACE every broadcast (its text moves
   * with the plant, so it stays out of the render key -- the whole column rebuilding per broadcast would
   * reset scroll). The history is fed every call, drawn or not, so a step's first paint already has a
   * direction. */
  function cklPairPanel(s, ck, pr) {
    var cur = $('cklRun'), el = cur && cur.querySelector('[data-ckl-pair]');
    var st = pr && !ck.complete ? pr.steps[ck.step_index] : null;
    if (!st || !Array.isArray(st.pair)) { if (el) el.hidden = true; return; }
    var txt = cklPairRow(s, pr.id + '#' + ck.step_index, st.pair, st);
    if (el) { el.textContent = txt || ''; el.hidden = !txt; }
  }
  RD.CklPairRow = cklPairRow;

  // ============================================================ auto-checklists (Path 3)
  // Renders instructor.checklist as a chat-style bubble list: every step is a
  // bubble; done steps carry the check, the active step shows its live
  // acceptance status and a manual override. Step text comes from the same
  // RD.MANUAL_PROCEDURES artifact the Instructor graded it from.
  /* ⚰ THE CLICK-TO-EXPAND IS GONE *(OWNER RULING, 2026-09-13, #737: delete — chosen from
   * delete / comment-out / leave)*.
   *
   * WHAT IT WAS. `whyAll` and `whyOpen` were the #244 item-2 explanation toggles: a global
   * "expand every why" and a per-step fold you opened by clicking the step card (#607 item 2).
   * They rode in the render key and reset with the checklist.
   *
   * WHY IT WENT, AND THE LIMIT OF THAT CLAIM. It was INERT **given the one-step card** — not
   * "never needed". #660 item 15 reduced the panel to the ACTIVE step only (`if (!active)
   * continue` in the step loop) and the active step's details are always open, so
   * `detOpen = active || whyAll || whyOpen[i]` short-circuited on the first term for every step
   * that could ever reach it. The condition is a DESIGN CHOICE: restore a multi-step card and
   * this feature becomes live again and has to be rebuilt.
   *
   * MEASURED, headless Chromium, before anything was removed (`inbox/724/rerender.js`, a
   * MutationObserver on #cklRun with both controls): clicking the card produced **1** mutation
   * — a full re-render — against **0** idle and **1** on a real button press. Neutering the
   * branch AND both handlers took the card click to **0** with the controls unchanged, and
   * nothing noticed: verify_e2e_ui PASS, verify_flags_ui 27/27, run_checklist 90/90,
   * verify_ckl_relevance 21/21, run_style 11/11. Workbench's independent A/B against HEAD was
   * byte-identical on both builds ({text: 532, h: 329.3, whyEls: 1}).
   *
   * THE HANDLER WENT WITH THE BRANCH, deliberately: it called `render(latest)` on every card
   * click while changing nothing drawn, so deleting the branch alone would have removed the
   * feature and kept its cost. */
  var cklState = { key: null, step: null, view: 'list', userScrolled: false, preconHtml: null, cautionsOpen: null };
  var cklAutoScroll = false;   /* true while WE are writing scrollTop (#612) */

  /* ---- WHICH SPEED RUNG A LONG WAIT WANTS (#628) --------------------------------------------
   * *(OWNER, 2026-09-04: "Add a suggested time warp value for the long term waiting steps.")*
   *
   * READ OFF THE LADDER ITSELF, never a literal list. There are already TWO copies of the six
   * rungs — the buttons in shell.html and SPEED_KEYS below, the latter a deliberate literal so a
   * missing button cannot silently renumber the keys — and a third would be the PROTECTION_DT
   * trap: a suggestion naming a rung the player does not have is worse than no suggestion. The
   * DOM read also carries the `warp` class, which is the only thing that distinguishes a rung the
   * plant may REFUSE (the #625 tier drops to 60× on any transient) from one it always takes.
   *
   * The fallback list exists for the case where this is called before the bar is in the document;
   * it is the ladder as authored, and if the two ever disagree the DOM wins by construction.
   *
   * THE RULE: the smallest rung that brings the wait under WAIT_TARGET_WALL_S of real time at
   * that rung's NOMINAL rate — top rung if none does. **30 s is RULED** *(OWNER, 2026-09-05:
   * "Change it to 30s")*.
   *
   * ⚠ THE FIRST RULING WAS 60 s AND IT WAS MADE ON NUMBERS I HAD NOT MEASURED. I put three
   * targets to the owner with a distribution table, having measured only the 60 s row; the
   * 30 s and 120 s rows were asserted. Measured afterwards, the cost I had priced 30 s at did
   * not exist — I claimed it moved EIGHT steps onto WARP and left 15 of 24 on PLAY; it moves
   * ONE (the heatup's Pressure SP ramp, 2400 s, 60× → 600×, a quiet pressurization) and leaves
   * 18. He re-ruled on the corrected table. HR12 is about plant dynamics; this was the
   * neighbouring class — a claim about the ARTIFACT — and it reached a decision brief the same
   * way an unmeasured plant claim would.
   *
   * MEASURED over the 24 pwr2 steps that qualify, sits computed at the rate each rung really
   * delivers (WARP caps at ~931× here, #631):
   *
   *   target   5×  10×  60×  600×  3600×   on PLAY   median sit   worst   total sitting
   *     30 s    0    2   16     5      1     18/24         12 s    43 s         5.6 min
   *     60 s    2    8    9     4      1     19/24         33 s    60 s        12.4 min
   *    120 s   10    6    5     3      0     21/24         80 s   120 s        28.5 min
   *
   * So 30 s spends ONE more step on WARP's declared fidelity departure (#625) and cuts the
   * chain's total dead time by more than half. The six waits it sends to WARP are the ones of
   * 40 plant-minutes and up, all quiet by construction — WARP is refused on a transient
   * anyway, so a suggestion the plant declines costs nothing but the click.
   *
   * ⚠ NOMINAL, NOT ACHIEVED. A rung is a REQUEST — measured on the workbench machine the top
   * rung delivers ~931× (#631) — so the wall time this implies is a floor, not a promise, and
   * that is why the card names the rung and not a number of seconds. */
  var SPEED_LADDER_FALLBACK = [
    { speed: 1, warp: false }, { speed: 5, warp: false }, { speed: 10, warp: false },
    { speed: 60, warp: false }, { speed: 600, warp: true }, { speed: 3600, warp: true },
  ];
  var WAIT_TARGET_WALL_S = 30;   // RULED — see the table above before moving it
  function speedLadder() {
    var btns = document.querySelectorAll('#speed [data-speed]');
    var out = [];
    for (var i = 0; i < btns.length; i++) {
      var v = +btns[i].getAttribute('data-speed');
      if (v > 0) out.push({ speed: v, warp: btns[i].classList.contains('warp') });
    }
    if (!out.length) return SPEED_LADDER_FALLBACK.slice();
    out.sort(function (a, b) { return a.speed - b.speed; });
    return out;
  }
  RD.CklSpeedHint = function (holdS) {
    var lad = speedLadder();
    for (var i = 0; i < lad.length; i++) if (holdS / lad[i].speed <= WAIT_TARGET_WALL_S) return lad[i];
    return lad[lad.length - 1];
  };
  /* THE WAIT SPAN, shared by the card's `.ckl-wait` line AND the consolidated `#warpInfo` line
   * (#686) — one fact, one formatter, so the two can never disagree. `wait_est_s: false` drops
   * the number and keeps the rung, for a step whose duration is genuinely route-dependent (the
   * speed advice is right even with no honest number; see the call site in `renderChecklist`). */
  /* THE SPAN IS A MEASURED ESTIMATE OR NOTHING (TMI-2 layman pass 3, V-1, 2026-10-15). It printed
   * `hold / 60` — the replay's dwell, a gate fixture — as "About N plant-minutes left", and never
   * counted down. MEASURED, typical route in the browser: TMI-2 step 7 printed 3 against 1.1, step
   * 8 65 against 9.0 after the click, step 11 60 against 102.6, step 12 7 against 0.6. Now only a
   * step that authors a number (`wait_est_s`, plant-seconds, measured on the typical route) prints
   * one; `wait_est_from: 'cmd'` counts it from the step's own command instead of from step entry.
   * The bar counts down from the anchor; the card prints the whole estimate (its render key does not
   * move with the clock). Past the estimate, or with none, it says the length depends on the plant. */
  var cklEstAnchor = { key: null, t0: 0, tc: null };
  function cklSpanText(sec) {
    var mins = sec / 60;
    if (mins < 1) return 'Under a plant-minute';
    if (mins < 1.5) return 'About a plant-minute';
    return 'About ' + (mins < 90 ? Math.round(mins) + ' plant-minutes'
                     : (mins / 60).toFixed(mins / 60 < 10 ? 1 : 0) + ' plant-hours');
  }
  function cklWaitSpan(s, a, forBar) {
    var st = a.st, est = cklRouteField(st, a.ck, 'wait_est_s'), estFrom = cklRouteField(st, a.ck, 'wait_est_from');   // route-true (#670 route_alt)
    if (typeof est !== 'number' || !(est > 0)) return null;
    var now = (s && s.metadata && s.metadata.sim_time) || 0, key = a.ck.procedure_id + '#' + a.ck.step_index;
    if (cklEstAnchor.key !== key || now < cklEstAnchor.t0) cklEstAnchor = { key: key, t0: now, tc: null };
    if (a.ck.cmd_seen && cklEstAnchor.tc == null) cklEstAnchor.tc = now;
    if (!a.ck.cmd_seen) cklEstAnchor.tc = null;   // a rewind un-sees the command
    if (!forBar) return { text: cklSpanText(est), left: false };
    var from = estFrom === 'cmd' ? cklEstAnchor.tc : cklEstAnchor.t0;
    if (from == null) return { text: cklSpanText(est), left: false };
    var rem = est - (now - from);
    return rem > 0 ? { text: cklSpanText(rem), left: true } : null;
  }

  /* ---- THE WALKTHROUGH DRIVES THE CLOCK (#796) ------------------------------------------------
   * *(OWNER, 2026-09-20: "The fast forward should drop down to 1x for steps where the next step
   * should be played at 1x. it should auto fast forward but it should auto drop down to the speed
   * the step should be played at.")*
   *
   * EVERY PART OF THIS WAS ALREADY COMPUTED — what changes is who presses the button. Since #628
   * the card prints "set the speed control to 600×", since #686 the line under the speed bar
   * prints the same sentence, and since #743 the recommended rung pulses. Three surfaces asking
   * the player to make a mechanical choice the walkthrough already knows the answer to, at the
   * start of every wait and again at the end of it — and getting the SECOND half wrong (coming
   * back down) is the expensive one, because a 600× clock running into a step meant for real time
   * is how a player overshoots the thing the next step is about.
   *
   * ONE RULE, NOT AN AUTHORED FIELD: a step's speed is `hold >= 180 && wait_hint !== false` →
   * `RD.CklSpeedHint(hold)`, and 1× otherwise. That is the SAME condition the card's wait line
   * and the rung glow already read, so the clock and the words can never disagree — a per-step
   * `speed:` key would be a second copy of it, free to drift (the 705 ppm shape).
   *
   * …AND IT COMES BACK DOWN THE MOMENT THE WAIT IS SATISFIED, not when the player presses
   * Continue. `acc_met`/`awaiting_ack` is the plant saying the step's criterion is met; every
   * plant-second after that at 600× is overshoot the player did not ask for, and they may be
   * reading the card rather than watching the bar.
   *
   * THE PLAYER STILL OWNS THE BAR. Auto acts ONCE per (step, wanted speed, hold state) — so any
   * rung the player presses afterwards stands for the rest of that step, and the next step
   * re-takes the clock. The recommended rung keeps its `.ckl-speed-rung` mark throughout, and
   * `.ckl-speed-rung.on { animation: none }` (#743) means it PULSES only while the plant is not
   * on it, i.e. only when there is something left to press. Nothing new was needed for that.
   *
   * WHAT IT WILL NOT DO:
   *   - act while the clock is stopped, for any reason (`pauseWhy`) — and it does not latch the
   *     key either, so a pause never eats the step's speed change. #691 keeps play-from-pause at
   *     1×, and this must not turn that into a fast-forward the player did not press.
   *   - fight a plant-declared hold (`true_state.speed_hold`): the service REFUSES `set_speed`
   *     above 1× while it stands, so a send there would be a guaranteed refusal plus a toast.
   *     The hold is IN THE KEY, so the acceleration lands by itself the moment it lifts — which
   *     is the accumulator-window trap (#619 item 13) closing itself.
   *   - offer WARP while the service would refuse it: a blocked WARP request clamps to 60× and
   *     stamps `warp_locked`, which toasts. The clamp happens HERE instead, off
   *     `pacing.warp_available`, and rides in the key so the rung is taken the moment WARP frees.
   *   - fight an attention stop: the drop does not move the step, so the key does not move, so
   *     auto has already had its one act and says nothing.
   *
   * NOT ROUTED THROUGH `cmd()` ON PURPOSE. That path stamps the diagnostic bundle, the sequence
   * of events and telemetry as THE PLAYER ACTING (`RD.Events.command`, `TEL.command`) — it is the
   * operator half of the SOE stream (#437), and a walkthrough pacing itself is not an operator
   * act. A bug report whose SOE shows six speed presses nobody made is a worse artifact than one
   * that shows none. */
  /* `key` — the (step, wanted speed, hold) auto has already acted on. `over` — the key the
   * PLAYER pressed a rung against, which is what makes an override survive a pause that the
   * latch deliberately does not. `set` — the rate auto last asked for, so the hand-back can
   * tell a speed it is holding from one the player chose afterwards. */
  var cklAuto = { key: null, over: null, set: 0 };
  /* THE PLAYER'S OWN CHOICE, NOT THE WALKTHROUGH'S (#807 item 7, 2026-09-26, OWNER: "Add a
   * setting that shows up under the time warp bar that toggles the walkthrough automatically
   * setting time warp. this setting only shows up when playing a walkthrough otherwise its not
   * visible."). Default ON is today's behaviour, unchanged for anyone who never finds the box.
   * OFF stops `syncCklAutoSpeed` from EVER calling `set_speed` — the card's own "Suggested time
   * warp" line (`cklWaitAdvice`) is untouched, since that is prose, not a command.
   *
   * DOES NOT TOUCH `true_state.speed_hold` (#619 item 13, the accumulator arming window). That
   * hold is a GENUINE PLANT REFUSAL the engine raises regardless of any walkthrough — it is not
   * reachable from the board at all (simulation_service.js: "No command sets this… so a player
   * can never disarm the hold that stops them getting stuck") — never a pacing courtesy, so it
   * stays exactly as it is whichever way this box is set.
   *
   * Read once at startup and cached (same shape as `ui.inspectExpanded` below): this is read
   * every broadcast, and a synchronous localStorage hit on that cadence is unnecessary. */
  var cklAutoWarpOn = true;
  function loadCklAutoWarpPref() {
    try { var v = localStorage.getItem('rd_ckl_auto_warp'); return v === null ? true : v === '1'; }
    catch (e) { return true; }
  }
  function saveCklAutoWarpPref(on) {
    try { localStorage.setItem('rd_ckl_auto_warp', on ? '1' : '0'); } catch (e) { /* private mode */ }
  }
  /* The active walkthrough step, or null — the same lookup `syncWarpInfo` does, named once so the
   * clock and the words cannot read different steps. */
  /* ===================== WALKTHROUGH PRESENTATION FIELDS (owner playtest of pwr_tmi2_meltdown, 2026-11-13)
   * Read here and in layers/instructor_layer.js (`_stepChecklist`); all OPT-IN, and a leg that
   * authors none of them draws and times exactly as before.
   *
   *   step  scope: [names]       While the step is active the board is DIMMED except (i) the step's `hl` /
   *                              `hl_watch` targets, which keep their glow, and the card each lit control
   *                              sits on; and (ii) the `scope` names, un-dimmed with no glow: board regions
   *                              (primary, pressurizer, rods, nis, secondary, feed, cvcs, eccs), component
   *                              names (Reactor Vessel, Pressurizer, Steam Generator, ...) or any highlight
   *                              label. `scope: []` dims everything but (i). An instructor beat's own
   *                              scope wins while a scenario runs. Lifted when the walkthrough ends.
   *   leg   scope: [names]       The default for every step of the leg; a step's own `scope` replaces it,
   *                              `scope: false` on a step turns dimming off for that step.
   *   step  tag: true            The small CAUTION tag hangs on the AFW block valve while the step is active.
   *   leg   step_kinds: true     Every card of the leg wears its kind: WATCH (the plant does it) or YOUR
   *                              ACTION (the step asks for a press: `cmd`, or an `accs` row with a `cmd`).
   *   step  ahead_label: '...'   Replaces the forecast block's heading ("What happens next").
   *   leg   ideas: ['title', …]  The leg's few key ideas, as short titles. On the finished leg's card they
   *                              are listed, numbered, under "The N key ideas", above `outcome`.
   *   step  idea: n              (1-based index into the leg's `ideas`) the card draws a KEY IDEA block
   *                              directly under the instruction line: "Key idea n of N", the title, then
   *         idea_text: '...'     one or two sentences tying the idea to what the board shows on this
   *                              step. An `idea` outside 1..N draws nothing. Steps without one are
   *                              unchanged, which is what makes the key ones stand out.
   *   step  inject_delay_s: N    (instructor) `inject` / `clear` fire N sim-seconds after step entry.
   *   step / accs row
   *         act_pause_s: N       (instructor) the clock is held if the asked-for press has not landed N
   *                              sim-seconds after it became the current ask; the card says so (`act_hold`).
   *
   *   leg   why_fold: true       On a step that carries `idea`, Background (`why`) is drawn folded behind a
   *                              one-line "Background" disclosure (a button: click, Enter or Space; closed
   *                              again on every new step). A step's own `why_fold: true / false` overrides.
   *                              ⚠ OPT-IN BECAUSE IT CROSSES A STANDING RULING (owner, 2026-10-02, #819: asked
   *                              "(a) keep the fold / (b) revert to Background always open", replied "B").
   *                              Nothing folds until content authors this field; authoring it is the owner's call.
   *   step / accs row
   *         beat_s: N            (UI, WALL seconds) when an `accs` row of the active step ticks, the clock is
   *                              held N wall-seconds and then released by itself, no Continue: the row is
   *                              marked "now" on the card and its own `hl_watch` / `hl` is what the board
   *                              rings. Rows that tick on one broadcast take their beats in row order. The
   *                              row that completes a `pause_on_met` step takes none. See `cklBeatSync`.
   *                              THE BOARD SPOTLIGHTS IT: for those N seconds everything is dimmed except
   *                              that row's own targets (tighter than the step's `scope`, and on a step
   *                              with no `scope` at all); the step's own dimming returns on release. A
   *                              row with no targets of its own keeps the step's scope during its beat.
   *   accs row  say: '...'       One short sentence shown as the row's text while its beat holds ("The
   *                              relief valve opens."); without it the row's usual text stands.
   *   inject / clear entry
   *         delay_s: N           (instructor) that entry fires N sim-seconds after the step's injection time
   *                              (step entry, plus `inject_delay_s`).
   *
   * NOT A FIELD: the glow on component art (a vessel, a pump, a valve named in `hl` / `hl_watch`) is
   * drawn on the object's outline for every walkthrough (`cklSyncSil`). */
  /* `beat_s` — EVENTS THAT LAND TOGETHER ARE SHOWN ONE AT A TIME (OWNER, 2026-11-13: "the events that
   * happened within seconds of each other can you somehow delay them so that they happen a few
   * seconds after each other instead of all at once not an actual slow motion").
   *
   * A UI HOLD ON A WALL TIMER, under its own name ('beat') in `pauseWhy`, so it stacks with the
   * player's pause and the walkthrough's holds instead of replacing them: the timer only ever lets
   * go of ITS reason, and the clock restarts when no reason is left. It is a `setTimeout`, which a
   * hidden tab throttles but still fires, so a beat cannot hold the clock for good. Detected in
   * the broadcast path (render), by comparing the active step's row ticks with the last broadcast's:
   * a step seen for the first time beats nothing (rows already met at entry, or after a load), and
   * a tick taken BACK (a Rewind, a restore) cancels whatever was queued, as does any step change. */
  var cklBeat = { key: null, prev: null, queue: [], row: -1, timer: null };
  function cklBeatRow(ck) {
    return (ck && cklBeat.row >= 0 && cklBeat.key === ck.procedure_id + '#' + ck.step_index) ? cklBeat.row : -1;
  }
  function cklBeatCancel() {
    if (cklBeat.timer != null) { clearTimeout(cklBeat.timer); cklBeat.timer = null; }
    cklBeat.queue = []; cklBeat.row = -1;
    if (pausedFor('beat')) releaseHold('beat');
  }
  function cklBeatStart() {
    var nx = cklBeat.queue.shift();
    if (!nx) { cklBeat.row = -1; if (pausedFor('beat')) releaseHold('beat'); return; }
    cklBeat.row = nx.row;
    if (!pausedFor('beat')) pauseSim('beat');
    cklBeat.timer = setTimeout(function () {
      cklBeat.timer = null;
      cklBeatStart();
      if (latest) render(latest);          // the clock may still be stopped for another reason: redraw the mark ourselves
    }, nx.s * 1000);
  }
  function cklBeatSync(s) {
    var a = cklActiveStep(s);
    var key = a ? a.ck.procedure_id + '#' + a.ck.step_index : null;
    var flags = (a && a.st.accs && a.ck.accs) ? a.ck.accs.map(function (x) { return !!(x && x.met); }) : null;
    if (key !== cklBeat.key || !flags) { cklBeatCancel(); cklBeat.key = key; cklBeat.prev = flags; return; }
    var prev = cklBeat.prev || [], fresh = [], undone = false, allMet = true;
    for (var i = 0; i < flags.length; i++) {
      var en = a.st.accs[i];
      if (!en || en.hidden) continue;
      if (flags[i] && !prev[i]) fresh.push(i);
      if (!flags[i] && prev[i]) undone = true;
      if (!flags[i]) allMet = false;
    }
    cklBeat.prev = flags;
    if (undone) { cklBeatCancel(); return; }
    if (!fresh.length) return;
    if (allMet && a.st.pause_on_met) fresh.pop();   // the row that completes the step: `pause_on_met` already holds for Continue
    fresh.forEach(function (r) {
      var n = +a.st.accs[r].beat_s > 0 ? +a.st.accs[r].beat_s : (+a.st.beat_s > 0 ? +a.st.beat_s : 0);
      if (n > 0) cklBeat.queue.push({ row: r, s: n });
    });
    if (cklBeat.queue.length && cklBeat.timer == null) cklBeatStart();
  }
  /* The row a beat is spotlighting, or null: the beat's row, when it authors targets of its own. */
  function cklBeatSpot(s) {
    var a = cklActiveStep(s), r = a ? cklBeatRow(a.ck) : -1, en = (r >= 0 && a.st.accs) ? a.st.accs[r] : null;
    return (en && ((en.hl && en.hl.length) || (en.hl_watch && en.hl_watch.length))) ? en : null;
  }
  /* `why_fold` — is this step's Background folded, and has the player opened it. The open state is
   * keyed by leg + step, so it is closed again on every step entered (and after a Rewind). */
  var cklWhyOpenKey = null, cklWhyFocus = false;
  function cklWhyFolded(pr, st) {
    if (!st || !st.why) return false;
    if (st.why_fold != null) return !!st.why_fold;
    return !!(pr && pr.why_fold && st.idea);
  }
  /* THE ALARM PANEL DIMS WITH THE BOARD (coordinator finding from live screenshots, 2026-11-13: 11-15
   * full-strength alarms beside a dimmed board compete with the one thing spotlit). Only the STACK
   * dims; the header and its count stay at full strength, so a new alarm's arrival is never hidden,
   * and the stack comes back under the pointer or keyboard focus. Only ever under a walkthrough
   * step's scope or a beat's spotlight. */
  function cklDimAlarms(on) {
    var ap = document.querySelector('.alarm-panel');
    if (ap && ap.classList.contains('ckl-dimmed') !== !!on) ap.classList.toggle('ckl-dimmed', !!on);
  }
  function cklStepScope(s) {
    var a = cklActiveStep(s);
    if (!a) return null;
    var sc = a.st.scope != null ? a.st.scope : a.pr.scope;
    return Array.isArray(sc) ? sc : null;
  }
  function cklStepIsAction(st) {
    if (!st) return false;
    if (st.cmd) return true;
    for (var i = 0; st.accs && i < st.accs.length; i++) if (st.accs[i] && st.accs[i].cmd) return true;
    return false;
  }
  /* What the walkthrough has lit on the BOARD right now, as item ids, read off the glow classes
   * themselves so the dimming and the outlines can never disagree with the rings. `press` is what
   * still pulses; everything else lit (a pressed control, a watched indication, a checked control)
   * is `steady`; `panel` is the card a lit control sits on. */
  function cklLitItems() {
    var B = scopeBoard(), out = { press: [], steady: [], panel: [] };
    if (!B || !B.itemIdFor) return out;
    function add(list, el) { var id = B.itemIdFor(el); if (id && list.indexOf(id) === -1) list.push(id); }
    document.querySelectorAll('#viewArea .bd-halo.ckl-step-glow').forEach(function (el) {
      add(el.classList.contains('ckl-step-done') ? out.steady : out.press, el);
    });
    document.querySelectorAll('#viewArea .bd-halo.ckl-watch-glow, #viewArea .bd-halo.ckl-check-glow').forEach(function (el) { add(out.steady, el); });
    document.querySelectorAll('#viewArea .bd-halo.ckl-panel-glow').forEach(function (el) { add(out.panel, el); });
    return out;
  }
  /* The standing silhouettes follow the glow classes. Coalesced to a microtask because one glow
   * pass is a clear followed by an apply: syncing on each would tear every outline down and
   * rebuild it (a re-raster of its filter) on every press and every card redraw. */
  var cklSilQueued = false;
  function cklSyncSil() {
    if (cklSilQueued) return;
    cklSilQueued = true;
    Promise.resolve().then(function () {
      cklSilQueued = false;
      var B = scopeBoard();
      if (!B || !B.setStepOutlines) return;
      var lit = cklLitItems();
      B.setStepOutlines((lit.press.length || lit.steady.length) ? { press: lit.press, watch: lit.steady } : null);
      if (latest) renderScope(latest);   // the dimming keeps the same things lit
    });
  }
  function cklActiveStep(s) {
    var ck = s && s.instructor && s.instructor.checklist;
    if (!ck || ck.complete) return null;
    var pr = ((RD.MANUAL_PROCEDURES || {})[ui.engineKey] || [])
      .filter(function (x) { return x.id === ck.procedure_id; })[0];
    var st = pr ? pr.steps[ck.step_index] : null;
    return st ? { ck: ck, pr: pr, st: st } : null;
  }
  /* ROUTE-TRUE TEXT (#670, 2026-10-14). A step or leg may author `route_alt: [{ overtaken: [n, …],
   * <field>: '…' }]`: when every named step (1-based) was checked off 'overtaken' on THIS run
   * (`done_by`), the alternate's field replaces the authored one. MEASURED (routes gate, seed 42):
   * on the keep-injection route the static step 7 note ("Injection stays off") and the recap
   * ("Injection was stopped") were false — injection ran the whole leg and the plant ended solid
   * near 2,500 psi. `damaged: true|false` narrows an entry to a run whose fuel was (not) damaged by
   * the leg's end. Read at the draw sites (note, wait_hint, outcome), never folded into the step. */
  function cklRouteField(obj, ck, f) {
    var alts = obj && obj.route_alt, by = ck && ck.done_by;
    if (alts && by) for (var i = 0; i < alts.length; i++) {
      var a = alts[i];
      if (a[f] !== undefined &&
          (a.overtaken && a.overtaken.length ? a.overtaken.every(function (n) { return by[n - 1] === 'overtaken'; }) : a.damaged !== undefined) &&
          (a.damaged === undefined || a.damaged === !!ck.damaged)) return a[f];
    }
    return obj ? obj[f] : undefined;
  }
  RD.CklRouteField = cklRouteField;
  // Does the card PRINT a fast-forward line for this step? The #628/#686/#743 condition, once.
  function cklIsWaitStep(st) {
    return !!st && (+st.hold || 0) >= 180 && st.wait_hint !== false;
  }
  /* WHICH RUNG DOES THIS STEP BELONG ON — or null for "real time" (#796).
   *
   * `wait_speed` IS THE AUTHORABLE CAP `ui/manual_procedures.js` SAID WAS OWED. Its comment on
   * pwr_startup step 9 names this exact gap: *"an authorable CAP on the rung is an app.js change
   * and is filed rather than smuggled in here"* — because the 30 s rule returns 60× for that
   * step's 1800 s dwell, while #753 MEASURED the rung at 10× (worst REACTOR POWER change inside
   * one 2.5 s glance: 1× 0.020 %, 5× 0.094 %, 10× 0.186 %, 60× 1.083 %). With only `wait_hint:
   * false` to reach for, the step could suppress the app's wrong sentence but could not state the
   * right rung, so the number lived in prose — and once the walkthrough started PRESSING the
   * button, prose was no longer enough: auto would have forced 1× on a step whose own note says
   * "put the clock on 10×".
   *
   * TWO AXES, DELIBERATELY SEPARATE. `wait_speed` decides the CLOCK; `wait_hint` decides the
   * LINE. A step may set the rung and keep its generated line suppressed (steps 9 and 10 do —
   * their notes already teach the speed in the step's own words, and a second sentence from the
   * app is how #653's contradiction happened). One axis would force a choice between the right
   * clock and a duplicated sentence.
   *
   * SNAPPED TO THE STRIP, never trusted raw: `RD.CklSpeedHint` picks off the ladder itself so it
   * can never name a button that is not there (#628), and an authored number has to inherit that
   * or a typo'd `wait_speed: 30` becomes a rung the player cannot see, at a rate they cannot
   * reach by hand. The largest rung AT OR BELOW the authored value — rounding DOWN, because the
   * number is a ceiling on how fast this step may be watched. */
  function cklSnapRung(want) {
    var lad = speedLadder(), best = lad[0];
    for (var i = 0; i < lad.length; i++) if (lad[i].speed <= want) best = lad[i];
    return best;
  }
  /* A LETTERED SUBSTEP CAN OWN ITS OWN RUNG (the walkthrough-step-format project). `accs[i].cont`
   * marks a row as another check-off of the PRECEDING (HEAD) entry — no letter, no `ask` — so the
   * "substep containing row i" is found by walking back from i to the nearest entry that is not
   * `cont`. THE ACTIVE SUBSTEP is the one holding the first unmet VISIBLE row, scanned in array
   * order: on an `accs_ordered` step that is exactly the blocking row (position is the sequence),
   * and on an unordered step it is simply the earliest row still open — there is no other notion
   * of "the substep the player is on" without one. Returns null once every visible row is met (the
   * hand-back to the step-level/real-time logic happens in `cklRungFor`), so a finished step never
   * pins the clock to its last substep's rung. */
  /* THE HEAD-ENTRY INDEX of the active substep, or -1 (no `accs`, or every visible row already
   * met). Split out of `cklAccsHeadRung` because `cklAutoKey` needs the SAME index, not just the
   * rung it resolves to: two substeps that happen to want the same numeric speed must still be
   * different KEYS, or auto never re-acts crossing the boundary and a player's override on the
   * first substep silently keeps suppressing auto on the second. */
  function cklActiveAccsHead(st, ck) {
    if (!st || !st.accs || !st.accs.length || !ck) return -1;
    var fu = -1;
    for (var i = 0; i < st.accs.length; i++) {
      if (st.accs[i].hidden) continue;
      if (!((ck.accs && ck.accs[i]) || {}).met) { fu = i; break; }
    }
    if (fu < 0) return -1;
    var head = fu;
    while (head > 0 && st.accs[head].cont) head--;
    return head;
  }
  function cklAccsHeadRung(st, ck) {
    var head = cklActiveAccsHead(st, ck);
    if (head < 0) return null;
    var want = +st.accs[head].wait_speed || 0;
    return want > 0 ? cklSnapRung(want) : null;
  }
  /* The fastest rung any of the step's own substeps (or the step itself) authors — the speed a
   * step at a 1× action substep will move to next. 1 when nothing faster is authored. */
  function cklStepTopRung(st) {
    var top = +st.wait_speed || 1;
    (st.accs || []).forEach(function (e) { if (e && !e.hidden && +e.wait_speed > top) top = +e.wait_speed; });
    return top > 1 ? cklSnapRung(top).speed : 1;
  }
  function cklRungFor(st, ck) {
    if (!st) return null;
    var subRung = cklAccsHeadRung(st, ck);   // WINS over the step's own wait_speed when present
    if (subRung) return subRung;
    var want = +st.wait_speed || 0;
    if (want > 0) return cklSnapRung(want);
    return cklIsWaitStep(st) ? RD.CklSpeedHint(+st.hold || 0) : null;
  }
  /* SPEED THE WAIT, NOT THE ACTION (2026-09-24 layman pass 4, S-1; owner #796's own design).
   * A step whose `cmd` is a press or a typed value used to open straight onto its substep's rung:
   * MEASURED on a9eae479, entering pwr_cooldown step 11, pwr_heatup step 14, pwr_startup step 2
   * or pwr_cooldown step 1 and touching NOTHING put the clock at 600× at once and ran 75 to 77
   * plant-minutes in 10 s of wall — the player's reading time, spent on the old lineup (the
   * reviewer arrived at 13 psi and a 14 °F subcooling margin on cooldown 11). So auto holds
   * real time until the instructor has SEEN the step's own `cmd` family descend (`cmd_seen`,
   * the same evidence that grades a command-only step), then applies the rung.
   *
   * A RUNTIME RULE, NOT PER-STEP AUTHORING, so a step written tomorrow is safe by default. The
   * one shape it would break is a step whose wait comes BEFORE its action ("wait for the margin
   * to bottom, THEN secure the pumps"); such a step says so with `wait_first: true` and is
   * paced from entry as before. It never HOLDS the clock down: a player who presses a speed
   * button during the gate keeps it (the override latch below), and `set_speed` is not refused.
   *
   * …AND PER SUBSTEP WHERE THE STEP-LEVEL EVIDENCE IS ALREADY SPENT (2026-09-25, layman pass 5
   * S-1, #653). `cmd_seen` is per STEP, so a later substep whose action is a press of the SAME
   * family an earlier substep already sent opened straight onto its rung: startup 9b ("Tap
   * WITHDRAW one step, wait…", 10×) after 9a's hold. Such a head authors `act_first: true`, and
   * auto holds 1× until the instructor reports a press of the step's `cmd` family landing WHILE
   * THAT HEAD WAS ACTIVE (`cmd_head`). Opt-in: a later substep that is a pure wait must not be
   * held, and the runtime cannot tell the two apart. */
  function cklActionPending(a) {
    if (!(a && a.st && a.st.cmd && a.ck)) return false;
    var head = cklActiveAccsHead(a.st, a.ck);
    if (head >= 0 && a.st.accs[head].act_first) return a.ck.cmd_head !== head;
    return !a.st.wait_first && a.ck.cmd_seen === false;
  }
  function cklRodsMoving(s) {
    var gs = (s && s.control_state && s.control_state.rod_groups) || [];
    return gs.some(function (g) { return g && g.function === 'control' && g.moving; });
  }
  /* What speed should the plant be running at for the step on screen — null when no walkthrough
   * is running, in which case the clock is nobody's business but the player's. */
  function cklStepSpeed(s, a) {
    if (!a) return null;
    var rung = cklRungFor(a.st, a.ck);
    if (!rung) return 1;
    if (a.ck.acc_met || a.ck.awaiting_ack) return 1;      // the wait is over — hand it back
    if (rung.speed > 1 && cklActionPending(a)) return 1;  // the action first, then the wait (S-1)
    /* `moving_speed` (startup 8 only) — the rung while the control bank is moving NOW, not merely
     * once it has moved *(OWNER RULING, 2026-09-28, option D: "In step 8 5x while the rods move.")*.
     * `moving` is the rod group's own live flag; the instant it drops, the step's rung returns. */
    if (+a.st.moving_speed > 0 && rung.speed > +a.st.moving_speed && cklRodsMoving(s)) return +a.st.moving_speed;
    if (!rung.warp) return rung.speed;
    var p = s.metadata && s.metadata.pacing;
    if (!p || p.warp_available !== false) return rung.speed;
    var lad = speedLadder(), top = 1;                     // WARP is refused: the best PLAY rung
    for (var i = 0; i < lad.length; i++) if (!lad[i].warp) top = lad[i].speed;
    return top;
  }
  /* THE KEY — what "auto has already had its act" is scoped to. Named because TWO places need the
   * same string: this driver, and the speed-button handler that records an override against it.
   * A second copy computed by hand is how the two would drift.
   *
   * CARRIES THE ACTIVE SUBSTEP INDEX (`|s<n>`) when `st.accs` has one. Two substeps of the same
   * step can resolve to the same numeric `want` (both 10×, say) yet still be different moments —
   * without the index in the key, crossing from one to the other looks like no change at all, so
   * auto never re-acts and a player's override on the first substep goes on silently suppressing
   * auto on the second. Omitted entirely when there is no `accs` head to name, so a step that
   * authors none of the new fields gets the exact key it always did. */
  function cklAutoKeyStr(a, s, want) {
    /* ONLY on a step that authors a per-substep rung (quality pass, 2026-09-23): keyed on every
     * `accs` step, a LEGACY multi-row step whose rows share the step's one rung changed key each
     * time a row ticked, so auto re-forced that same rung over a player's override mid-step —
     * the "exact key it always did" claim above was false for every other walkthrough. */
    var subRungs = !!a.st.accs && a.st.accs.some(function (e) { return e && +e.wait_speed > 0; });
    var head = subRungs ? cklActiveAccsHead(a.st, a.ck) : -1;
    /* ...AND EVEN THERE, ONLY A ROW THAT CARRIES ITS OWN RUNG GETS ITS OWN KEY (review, 2026-10-15).
     * Keyed `|s<head>` on every head of such a step, TMI-2 step 9 (a 60x step with one 1x OFF row)
     * changed key when RCS INVENTORY latched and the head moved 0 -> 1 at the same wanted 60x, so
     * auto re-forced 60x over the player's speed. A head without its own rung is keyed by the
     * SEGMENT it sits in, counted in rung rows before it (`|step`, then `|step@k`): a row ticking
     * inside a segment keeps the override, and the rows after a rung row are a new moment. */
    var suffix = '';
    if (subRungs) {
      if (head >= 0 && +a.st.accs[head].wait_speed > 0) suffix = '|s' + head;
      else {
        var seg = 0, end = head >= 0 ? head : a.st.accs.length;
        for (var k = 0; k < end; k++) if (a.st.accs[k] && +a.st.accs[k].wait_speed > 0) seg++;
        suffix = '|step' + (seg ? '@' + seg : '');
      }
    }
    return a.ck.procedure_id + '#' + a.ck.step_index + '|' + want +
           suffix +
           ((s.true_state && s.true_state.speed_hold) ? '|h' : '');
  }
  function cklAutoKey(s) {
    var a = cklActiveStep(s);
    var want = cklStepSpeed(s, a);
    if (want == null) return null;
    return cklAutoKeyStr(a, s, want);
  }
  /* THE INJECT FAILURE TAB IS FREE PLAY ONLY (OWNER RULING 2026-10-01: "Hide the inject failures tab
   * unless in free play."). Hidden while a walkthrough, lesson or campaign mission runs; back when it
   * ends. If it is the open tab when it hides, the player lands on the Instructor. */
  function syncFailuresTab(s) {
    var btn = document.querySelector('#tabbar [data-tab="failures"]');
    if (!btn) return;
    var ins = s && s.instructor || {};
    /* the instructor's one free-play predicate (#818 review); opener/scenario are UI-side state */
    var busy = ins.free_play === false || !!ui.opener || !!ui.scenario;
    if (btn.hidden === busy) return;
    btn.hidden = busy;
    if (busy && btn.classList.contains('on')) selectTab('instructor');
  }
  function syncCklAutoSpeed(s) {
    /* A BEAT (`beat_s`) IS NOT A PAUSE AND NOT A STEP CHANGE: nothing here moves while one holds the
     * clock. Without this the stopped clock dropped the latch below (`idle`), and the first broadcast
     * after the beat re-applied the step's rung over a speed the player had since chosen. */
    if (pausedFor('beat')) return;
    var a = cklActiveStep(s);
    var want = cklStepSpeed(s, a);
    var cur = (s.metadata && s.metadata.time_acceleration) || 1;
    var idle = !service || !service.running || Object.keys(pauseWhy).length > 0;
    /* ---- THE BOX OFF MEANS NO AUTOMATIC RAISE *OR DROP*, ANYWHERE (#807 review, 2026-09-26) ----
     * This test used to sit below the hand-back branch, so with the box off a rung-less step or
     * the walkthrough's end still dropped the clock to 1x. It also forgets what auto last set:
     * a speed the player kept after switching the box off is theirs, and must not be handed back
     * later as "still ours". The change handler clears the latch so ticking it back ON takes
     * effect on the current step. */
    if (!cklAutoWarpOn) { cklAuto.key = null; cklAuto.set = 0; return; }
    /* ---- NO WALKTHROUGH: HAND THE CLOCK BACK IF IT IS STILL OURS (quality pass, 2026-09-20) ----
     * `stop_checklist` tears the checklist down and never touches `timeAcceleration`, so ending a
     * walkthrough mid-wait — or finishing one — left the plant running at a rung AUTO chose, with
     * nothing tracking it any more. Before #796 that took a deliberate 600× press by the player;
     * now it is a speed they may never have consciously selected, which turns an unattended
     * runaway from possible into easy.
     *
     * "STILL OURS" IS THE WHOLE GUARD: only when the clock is exactly where auto last put it and
     * that was above real time. Move it yourself after auto did and it is your speed — `set` is
     * dropped and the hand-back never fires. ("← All walkthroughs" is unaffected: the checklist
     * stays live, so this branch is not reached.) */
    if (want == null) {
      cklAuto.key = null; cklAuto.over = null;
      if (cklAuto.set > 1) {
        if (cur !== cklAuto.set) { cklAuto.set = 0; return; }   // the player has moved it since
        if (idle) return;                                       // try again when the clock runs
        cklAuto.set = 0;
        try { service.handleCommand({ action: 'set_speed', value: 1 }); } catch (e) { return; }
        if (s.metadata) s.metadata.time_acceleration = service.timeAcceleration;
      }
      return;
    }
    var key = cklAutoKeyStr(a, s, want);
    /* ---- A STOPPED CLOCK DROPS THE LATCH, AND THAT IS A FIX, NOT A STYLE (quality pass,
     * 2026-09-20) ---- This read `if (!running) return;` with the key ALREADY LATCHED, under a
     * comment claiming "a pause never eats the step's speed change". It ate it in the COMMON
     * case: `pauseSim` stops the broadcasts (so this function does not run at all while paused)
     * and `resumeSim` forces 1× outside this driver, per #691 — then the first broadcast back
     * computes the SAME key, matches the latch and returns. The clock then sat at 1× for the rest
     * of a step the walkthrough was meant to be fast-forwarding, silently, after any pause taken
     * once auto had acted. Which is most of them: you pause while the plant is running away, not
     * in the split second before it starts.
     *
     * #691 IS UNTOUCHED. Its ruling is that the speed showing when you paused is not a request to
     * resume there — a stale PLAYER selection. The step's rung is not a selection, it is what
     * this step is played at; re-applying it on resume restores the walkthrough's rate and never
     * yours. An override still survives the pause, because it is remembered separately (`over`)
     * rather than by this latch. */
    if (idle) { cklAuto.key = null; return; }
    /* ---- ...BUT A `moving_speed` DROP IS PUT BACK (#932 critic round 2, M1) ----
     * The rod rung is a key of its own, so auto drops a clock the player had set; when the bank stops the key is the player's
     * again and this returned, leaving it at 5x for the rest of the step. `back` is the speed from before the bank moved. */
    var moved = +a.st.moving_speed > 0 && cklRodsMoving(s);
    if (cklAuto.over === key) {              // the player took this step's clock; it is theirs
      if (cklAuto.back && !moved) {
        var back = cklAuto.back, ours = cur === cklAuto.set;   // moved it again since? then that stands
        cklAuto.back = 0; cklAuto.key = key;   /* ...so the NEXT rod move is a change of key again */
        if (ours && back !== cur) {
          try { service.handleCommand({ action: 'set_speed', value: back }); } catch (e) { return; }
          if (s.metadata) s.metadata.time_acceleration = service.timeAcceleration;
        }
      }
      return;
    }
    /* ---- A BRIEF-SWING DROP IS PUT BACK (TMI-2 layman pass 2026-10-14, S-2) ----
     * The service's in-loop WARP watch drops the clock to 60x on a half-second pressure or power
     * rate and reports it as a `transient` speed_snap. When that rate is gone by the next
     * broadcast, `warp_available` is true again, so `want` never left the rung and the KEY never
     * changed — auto believed it had already acted, and #warpInfo said "it has passed" over a
     * clock left at 60x. MEASURED (live runtime, seed 42): pwr_tmi2_incident steps 10-11, three
     * such drops with warp_available true on the broadcast after; one re-request at 600x landed
     * with no second drop on the route that took it. So: once, on the broadcast after a transient
     * drop on this key, ask for the rung again — capped at three per key so a plant that keeps
     * swinging cannot make the clock chatter. Alarm, trip and failure drops (to 1x) are the plant
     * calling the player and are never put back. */
    if (key === cklAuto.key) {
      var sn = s.metadata && s.metadata.speed_snap, pcg = s.metadata && s.metadata.pacing;
      /* RATE reasons only — the test `syncWarpInfo` uses for "it has passed". The in-loop watch also
       * reports a reactor trip, a new failure or a new alarm as `transient`: those are events, and
       * the clock stays where the plant put it. */
      if (sn) { cklAuto.drop = isRateSnap(sn) ? key : null; return; }
      if (cklAuto.drop === key && cklAuto.set === want && cur < want && pcg && pcg.warp_available === true &&
          !(s.true_state && s.true_state.speed_hold) && (cklAuto.rearms || 0) < 3) {
        cklAuto.drop = null; cklAuto.rearms = (cklAuto.rearms || 0) + 1;
        try { service.handleCommand({ action: 'set_speed', value: want }); } catch (e) { return; }
        if (s.metadata) s.metadata.time_acceleration = service.timeAcceleration;
      }
      return;
    }
    cklAuto.back = (moved && want === +a.st.moving_speed && cklAuto.over) ? cur : 0;
    cklAuto.key = key;
    cklAuto.set = want;
    cklAuto.drop = null; cklAuto.rearms = 0;
    if ((s.true_state && s.true_state.speed_hold) && want > 1) return;  // refused; retries when it lifts
    if (cur === want) return;
    try { service.handleCommand({ action: 'set_speed', value: want }); }
    catch (e) { return; }                                 // a refusal is not a crash (#505/#506)
    if (want > cur) autoSpeedNote = { rate: want, step: cklNoteStepKey(s) };   // announce it in #warpInfo (#818)
    else if (a.ck && (a.ck.acc_met || a.ck.awaiting_ack)) autoSpeedNote = { rate: want, step: cklNoteStepKey(s), done: true };   // ...and the hand-back on a met step (#825 S-10)
    /* …and this snapshot was assembled before the change, so restamp it — the speed segment,
     * the ⚡ badge and the chart windows all read `metadata.time_acceleration` off the snapshot
     * being drawn. Same shape as the `metadata.running` restamp the walkthrough pause needs. */
    if (s.metadata) s.metadata.time_acceleration = service.timeAcceleration;
  }
  /* THE SENTENCE BOTH SURFACES PRINT — the card's `.ckl-wait` line and `#warpInfo` (#686), one
   * formatter so they cannot disagree. Three forms now that the walkthrough presses the button
   * itself: it is doing it, the wait is over, or the player has taken the bar back and the old
   * instruction stands. The rung is named in ALL THREE — it is the fact the line exists to
   * carry, and the player who overrode wants to know what they overrode. */
  function cklWaitAdvice(s, a, forBar) {
    var holdS = +a.st.hold || 0;
    var span = cklWaitSpan(s, a, forBar);
    var rung = cklRungFor(a.st, a.ck) || RD.CklSpeedHint(holdS);
    var cur = (s.metadata && s.metadata.time_acceleration) || 1;
    /* a HELD step (#694 `pause`, `pause_on_met`) has stopped the clock: say so, not the rung it is "back at"
     * (review of the TMI-2 layman pass 4 fix: step 7 held read "Wait complete — back at 10×") */
    if (a.ck.act_hold && !a.ck.complete) return 'The clock is held until you make this step\'s press.';   // `act_pause_s`: Play and the speed ladder do nothing now, so no rung is named (layman pass 2026-12-10, S-3)
    if (a.ck.paused && a.ck.awaiting_ack) return 'Wait complete — the clock is held until you press Continue.';
    if (a.ck.acc_met || a.ck.awaiting_ack) {
      return 'Wait complete — back at ' + cur + '× (this step fast-forwards at ' + rung.speed + '×).';
    }
    var lead = span ? span.text + (span.left ? ' left' : '') + ' at 1× — '
                    : 'A wait whose length depends on the plant — ';
    var want = cklStepSpeed(s, a);
    /* NEVER "fast-forwarding at 1×" (layman pass 4): that sentence contradicts itself, and it is
     * what the line printed on an action substep authored at 1× (pwr_heatup 3a) and would have
     * printed under the action gate above. Say what is actually true: real time now, and the rung
     * this step moves to once the player has acted. */
    if (want === 1 && cur === 1) {
      var next = rung.speed > 1 ? rung.speed : cklStepTopRung(a.st);
      return lead + (next > 1 ? 'real time until you make this change, then ' + next + '×.' : 'at real time.');
    }
    if (cur !== want) return lead + 'set the speed control to ' + rung.speed + '×.';
    /* The WARP clamp says so rather than printing the rung it is not on: `want` is 60× here and
     * `rung.speed` is 600×, and a line reading "fast-forwarding at 600×" over a 60× clock is the
     * two-surfaces-disagreeing defect this formatter exists to prevent. */
    return lead + (want === rung.speed
      ? 'fast-forwarding at ' + want + '×.'
      : 'fast-forwarding at ' + want + '× — ' + rung.speed + '× needs a quiet plant.');
  }
  /* IS THE POINTER IN THIS ELEMENT? (#605.) `:hover` cannot answer it here — the element is
   * BRAND NEW, built microseconds ago by an innerHTML rebuild, and the browser does not
   * re-run its hit test until the next mouse event or paint. So track the pointer ourselves
   * and hit-test on demand. The listener attaches on first use (this file's top level runs at
   * parse time, before the app wires anything) and `capture` so a stopped event still counts.
   * A pointer that has never moved reads as "not inside", which is the safe default: the
   * auto-scroll then behaves exactly as it did before. */
  var lastPtr = null;
  function pointerInside(el) {
    if (!lastPtr) {
      document.addEventListener('pointermove', function (e) { lastPtr = { x: e.clientX, y: e.clientY }; }, true);
      lastPtr = { x: -1, y: -1 };
      return false;
    }
    if (!el || lastPtr.x < 0) return false;
    var r = el.getBoundingClientRect();
    return lastPtr.x >= r.left && lastPtr.x <= r.right && lastPtr.y >= r.top && lastPtr.y <= r.bottom;
  }
  /* WHICH ELEMENT ACTUALLY SCROLLS THE CHECKLIST. Not always `#cklLog`: since #605 gave the log
   * the full column height it is a plain block in chat-mode and `#instrLog` around it is the
   * scroller. Resolve it rather than naming one, so the scroll-preservation above cannot be
   * silently pointed at an element that never scrolls — which would read as "the fix works"
   * while the panel jumped exactly as before. */
  /* The row that stands for the active step in the log: the active step's card. */
  function cklActiveRow(log) {
    return log.querySelector('.ckl-active');
  }
  function cklScroller() {
    var el = $('cklLog');
    while (el && el !== document.body) {
      if (el.scrollHeight > el.clientHeight + 1) {
        var ov = getComputedStyle(el).overflowY;
        if (ov === 'auto' || ov === 'scroll') return el;
      }
      el = el.parentElement;
    }
    return $('cklLog');
  }
  /* ⚰ `selectionInside(el)` WAS HERE (#726) and went in the merge, not in a decision. It
   * guarded the checklist card's click-to-expand against a drag-select ending in a click that
   * re-rendered the card and destroyed the selection (44 characters selected during the drag,
   * ZERO after mouseup). #737 then DELETED that handler outright (owner-ruled 2026-09-13), so
   * the guard lost its only caller: with no click handler there is no re-render for a selection
   * to be destroyed by, and owner #724 item 9 is satisfied more completely than the guard ever
   * satisfied it. The other half of the item 9 fix is NOT here and is still live -- the
   * `cursor: pointer` narrowing in `ui/shell.css`, which is what made the card look unselectable.
   *
   * TWO CORRECT CHANGES FROM TWO LANES CAN CANCEL: workbench added this against the handler while
   * develop was deleting the handler. Neither diff is wrong and the conflict named only the
   * handler, so the orphan would have merged in silently and read as live code. */
  function resetCkl() {
    if (!cklState.key) return;
    cklState = { key: null, step: null, view: 'list', userScrolled: false, preconHtml: null, cautionsOpen: null };
    var run = $('cklRun'); if (run) { run.hidden = true; run.innerHTML = ''; }
    /* the End-walkthrough row lives OUTSIDE #cklRun since #687 item 2, so blanking the card no
     * longer takes it with it — it has to be torn down by name or it outlives the run */
    var btns = $('cklBtns'); if (btns) { btns.hidden = true; btns.innerHTML = ''; }
    clearCklStepGlow();
    /* …AND THE PRESS MEMORY WITH IT (#809 pass-13 review, 2026-09-28). `cklLastGlow` is what every
     * pointer release re-applies; left standing, the first click after End walkthrough / All
     * walkthroughs / an engine swap re-lit the last step's pulse on a board with no walkthrough,
     * and nothing ever cleared it again. */
    cklLastGlow = null; cklPressStep = null; cklOpenerLabs = []; cklWhenLatch = Object.create(null);
    cklPressed = Object.create(null); cklHeld = Object.create(null);
    clearCklWatchGlow();                      /* #685 — the watch ring has the same owner */
    clearCklSpeedGlow();                      /* #735 — and so does the speed rung */
    var card = $('instructorCard'); if (card) card.classList.remove('chat-mode');
    var cur = $('instrCurrent'); if (cur) cur.textContent = '';
  }
  /* -------------------------------------------------------- predicate display (#244)
   * *(OWNER DIRECTIVE, #244 item 7 / M5→3 item 3: "Need to use natural language not
   * internal nomenclature… 'when pressure_mpa ≥ 15' should say 'When pressure 15'.")*
   * One map from predicate param → the player's name for it plus how its value renders.
   * `dim` routes through conv()/unit() so the criteria line is US-first dual-unit like
   * every other player-facing number (#244 M5→3 item 1); `u` is a fixed unit suffix;
   * `bool` names a state (the line renders as the state, not as an inequality); `mode`
   * renders the commercial mode ladder. A param missing here falls back to its raw name —
   * and test/run_checklist_pwr2.js asserts every predicate the shipped chain uses has an
   * entry, so the fallback is a net for NEW content, not a lifestyle. */
  var PRED_DISPLAY = {
    /* THE LABELS ARE THE TILES' OWN WORDS (#653 pass 3, S-12): a done-when that read "When
     * Tavg ≥ 541 °F" beside a tile engraved AVG COOLANT TEMPERATURE sent the layman looking
     * for a gauge that does not exist; "Steam dump demand" is a number no card shows. Where
     * the board prints a name, the line prints the same name. */
    power_pct:              { label: 'REACTOR POWER', u: '%' },
    fuel_temp_c:            { label: 'Fuel temperature', dim: 'temp' },
    tavg_c:                 { label: 'AVG COOLANT TEMPERATURE', dim: 'temp' },
    thot_c:                 { label: 'T-hot', dim: 'temp' },
    tcold_c:                { label: 'T-cold', dim: 'temp' },
    pressure_mpa:           { label: 'PRIMARY PRESSURE', dim: 'pressure' },
    steam_pressure_mpa:     { label: 'STEAM PRESS', dim: 'pressure' },
    subcooling_c:           { label: 'SUBCOOLING MARGIN', dim: 'tempdiff' },
    tavg_tref_dev_c:        { label: 'TAVG − TREF', dim: 'tempdiff' },   /* the board's ΔREF, Tavg against its program (raise power 4, 2026-10-15) */
    tavg_rate_c_per_hr:     { label: 'Heatup/cooldown rate', dim: 'tempdiff', suffix: '/hr' },
    tavg_rate_ind_c_per_hr: { label: 'COOLDOWN RATE', dim: 'tempdiff', suffix: '/hr' },   /* the RHR card's readout (rampdown 5d, 2026-12-11) */
    /* #735 / #724 item 6 — the count rate renders the way the meter writes it: "7.0e2
     * (700 counts per second)". See `sci` in fmtPredValue. */
    sr_counts_cps:          { label: 'SOURCE RANGE', u: 'counts per second', sci: true },
    /* #749 item 2 — the criticality step's progress row. Same `sci` form as the count rate,
     * because the NIS card prints this channel through the same `fmtExp`. Its values are
     * FRACTIONS OF A MICROAMP, which is why `fmtPredValue`'s bracketed plain number has to
     * know when to stay out of the way: `Math.round(1e-7)` is 0, and "1.0e-7 A (0 A)" is
     * worse than no bracket at all. See the guard in the `sci` branch below. */
    ir_amps:                { label: 'INTER RANGE', u: 'A', sci: true },
    startup_rate_dpm:       { label: 'STARTUP RATE', u: 'DPM' },
    reactivity_pcm:         { label: 'Net reactivity', u: 'pcm' },
    boron_ppm:              { label: 'Boron in the loop (BORON CHEM after a sample)', u: 'ppm' },
    mwe_output:             { label: 'OUTPUT', u: 'MWe' },
    governor_valve_pct:     { label: 'GOVERNOR', u: '%' },   // #873: the pinned-valve relief on raise 8d/8f and hold 1a (graded through the governor_valve instrument)
    load_target_mwe:        { label: 'LOAD', u: 'MWe' },   /* #825: the machine's LOAD reference, graded `stopped` in pwr_lower_power 2-5 */
    core_inventory_pct:     { label: 'Core coolant inventory', u: '%' },
    decay_heat_pct:         { label: 'Decay heat', u: '%' },
    sg_level_pct:           { label: 'STEAM GENERATOR LEVEL', u: '%' },
    pzr_level_pct:          { label: 'PRESSURIZER LEVEL', u: '%' },
    pump_flow_pct:          { label: 'RCP FLOW', u: '%' },
    rcp_running:            { bool: 'ON is lit on the RCP FLOW card' },   // pwr_heatup 1c grades its OFF lamp (2026-09-25)
    /* ROD POSITION (#605). Resolved out of `control_state.rod_groups` by the instructor layer,
     * not out of `true_state` — see ROD_PARAMS there. The `_pct` forms are what a step should
     * normally check: "fully withdrawn" is 100 % on any bank scale, where a step count is only
     * true for the bank length this plant happens to carry (627 on PWR2, 200 on the retired
     * engine), and a step written in steps silently never checks off on the other one. */
    control_bank_pct:       { label: 'CONTROL ROD POSITION', u: '%' },
    control_bank_steps:     { label: 'CONTROL ROD POSITION', u: 'steps' },
    shutdown_bank_pct:      { label: 'SHUTDOWN ROD POSITION', u: '%' },
    shutdown_bank_steps:    { label: 'SHUTDOWN ROD POSITION', u: 'steps' },
    feed_coupled:           { bool: 'SG FEED is in AUTO' },
    afw_pump_running:       { bool: 'AUX FEED WATER reads RUNNING' },   // #808: heatup 4 (5 before #823), startup 3a/13c (13c grades it off)
    /* THE TRIP BLOCKS (#731). Resolved out of `rps_state.trip_blocks` by the instructor layer
     * (RPS_BLOCK_PARAMS there) — an operator lineup the board draws as a lit row, not an
     * instrument. The labels are the panel's own row captions, so the done-when line names what
     * the player is looking at. */
    sr_high_blocked:         { bool: 'SR HIGH FLUX is blocked on the TRIP BLOCKS panel' },
    ir_high_blocked:         { bool: 'IR HIGH FLUX is blocked on the TRIP BLOCKS panel' },
    pr_low_setpoint_blocked: { bool: 'PR HIGH (LOW SETPT) is blocked on the TRIP BLOCKS panel' },
    lo_press_blocked:        { bool: 'PZR PRESS LO-LO is blocked on the TRIP BLOCKS panel' },
    si_trip_blocked:         { bool: 'SI REACTOR TRIP is blocked on the TRIP BLOCKS panel' },
    steam_dump_setpoint:    { label: 'DUMP SETPOINT', dim: 'pressure' },
    pressure_setpoint:      { label: 'SET PZR PRESSURE', dim: 'pressure' },   // #809: pwr_heatup 13a (14a before #823)
    letdown_orifices_ab:    { bool: 'A+B 7 % is lit on the LETDOWN card' },   // #809: pwr_heatup 6a (7a before #823), derived by the instructor layer
    accumulator_volume_pct: { label: 'ACCUMULATORS', u: '%' },
    steam_dump_valve_pct:   { label: 'STEAM DUMP opening', u: '%' },
    /* the dump SELECTION and the atmospheric dump valve (#629) — the heatup's Mode 3
     * confirmation reads both, because "the dumps are in service" and "the ADV is shut" are
     * the two halves of the claim that the condenser, not the atmosphere, is the heat sink */
    steam_dump_auto:        { bool: 'AUTO is lit on the STEAM DUMP card' },
    steam_dump_c7:          { bool: 'the STEAM DUMP status word reads ARMED (a load cut armed it; AUTO resets it)' },   /* #881 */
    /* the dump's MODE, as the card's status word reads it (OWNER RULING 2026-09-24, "Grade the
     * mode") — derived by the instructor layer from `control_state.steam_dump_mode` */
    steam_dump_press_mode:  { bool: 'STEAM DUMP in steam-pressure mode (status STM PRESS or RAMPING; NO VACUUM or NO CIRC WTR if C-9 is lost)' },
    steam_dump_tavg_mode:   { bool: 'STEAM DUMP status reads TAVG' },
    steam_dump_off_mode:    { bool: 'STEAM DUMP CLOSE lit' },
    /* the BORON card's status word (#807 item 5, pwr_heatup 15d; 16d before #823) — derived by the instructor layer
     * from `control_state.boron_adjust` with the tile's own test */
    boron_status_hold:      { bool: 'BORON STATUS reads HOLD' },
    /* the BORON card's ON lamp and target box (2026-09-25, pwr_startup 2a/2b) — read off the
     * `boron_conc` automation channel by the instructor layer (AUTO_CHAN_PARAMS there) */
    boron_auto_on:          { bool: 'ON is lit on the BORON card' },
    boron_target_ppm:       { label: 'BORON target', u: 'ppm' },
    boron_target_descent_err_ppm: { label: 'BORON target, off the number the step asks for', u: 'ppm' },
    adv_valve_pct:         { label: 'ATMOS DUMP opening', u: '%' },
    vessel_level_pct:       { label: 'Vessel level', u: '%' },
    drum_level_pct:         { label: 'Drum level', u: '%' },
    plant_mode:             { mode: true },
    scrammed:               { bool: 'the reactor is tripped' },
    melted:                 { bool: 'the core is damaged' },
    turbine_tripped:        { bool: 'the turbine is tripped' },
    /* "HPI" IS NOT A WORD ON THIS BOARD (#670 Phase 3, layman pass S-4). The done-when read
     * "When HPI is injecting" and the player searched the board for it: the card is engraved
     * ECCS, its mode reads HHSI, the alarm says "Safety Injection Actuated" and the inspect card
     * says "Emergency Core Cooling System (ECCS)" — four names, none of them this one. The label
     * keeps a " is " so the negative form ("ECCS injection is not running", step 7's done-when)
     * still comes out of fmtPredicate's replace rather than its "not: " fallback. */
    hpi_active:             { bool: 'ECCS injection is running' },
    afw_active:             { bool: 'auxiliary feedwater is running' },
    rhr_active:             { bool: 'ALIGN is lit on the RHR card' },
    rhr_valve_open:         { bool: 'ALIGN is lit on the RHR card' },
    /* HX SPLIT (#739) — the cooldown throttle on the RHR card. Published as a FRACTION
     * (`control_state.rhr_hx_fraction`, 0..1) and drawn as a per cent, so it takes the same
     * `scale` the CVCS flows take rather than a branch: 0.07 renders "7 %". */
    rhr_hx_fraction:        { label: 'HX SPLIT', u: '%', scale: 100 },
    accumulator_valve_open: { bool: 'the accumulator valve is open (the ACCUMULATORS tile no longer reads ISOLATED)' },
    /* the letdown pair (#624 items 14/25): the SELECTOR is control_state, the FLOW is
     * true_state, and the heatup's transfer step needs both — one is what you pressed, the
     * other is what the plant did about it */
    letdown_orifice_a:      { bool: 'letdown orifice A is in service' },
    letdown_orifice_b:      { bool: 'letdown orifice B is in service' },
    /* the two pressurizer AUTO lamps (#624 item 14) — the heatup grades the MODE the operator
     * selected, which is control_state; the kW and the spray flow in true_state cannot tell an
     * AUTO selection from a manual demand that happens to sit at the same output */
    heater_auto:            { bool: 'AUTO is lit under HEATER' },
    spray_auto:             { bool: 'AUTO is lit under SPRAY' },
    /* …and the DELIVERED flow, which the cooldown grades (#729). The two above read the AUTO
     * lamp; this reads what the valve is actually passing, which is what `pwr_cooldown` needs
     * — it puts the spray in MANUAL at 50 %, so no AUTO lamp is lit and there is nothing for
     * `spray_auto` to say. Labelled with the BOARD's caption (PZR SPRAY, item imsgt6tl11c in
     * `pwr_board_data.js`) — `ui/app.js:762` is the Indications tab's row, a different surface,
     * and citing it is how the wrong string got here in the first place. */
    spray_flow_pct:         { label: 'PZR SPRAY', u: '%' },
    letdown_flow_actual:    { label: 'LETDOWN', u: 'gpm', scale: 450000 },
    sr_energized:           { bool: 'SOURCE RANGE is switched on' },
    sg_safety_open:         { bool: 'an SG code safety is open' },
    porv_open:              { bool: 'the PORV is open' },
    /* THE INCIDENT WALKTHROUGH'S TWO (#670 Phase 2). The tailpipe temperature has no engraved
     * label on the board — it is the bare °F number under the PORV status light, and the
     * inspect card names it "Power-Operated Relief Valve (PORV) Tailpipe Temperature" — so the
     * done-when line uses the inspect card's own words rather than inventing a tile name.
     * `rcp_cavitating` reaches the player as the RCP CAVITATION alarm, which is what the phrase
     * names; with `op:'<'` it renders "the pump cavitation alarm is not standing". */
    porv_tailpipe_temp_c:   { label: 'PORV tailpipe temperature', dim: 'temp' },
    rcp_cavitating:         { bool: 'the pump cavitation alarm is standing' },
    fw_flow_normalized:     { label: 'FEED FLOW', u: '% of rated', scale: 100 },   // pwr_tmi2_meltdown 2 (the opening's feed-flow event; a fraction on the wire)
    hpi_flow_normalized:    { label: 'INJ FLOW', u: '% of rated', scale: 100 },   // pwr_tmi2_meltdown 8/10 `overtaken` (a fraction on the wire)
    clad_temp_c:            { label: 'Peak Clad Temp', dim: 'temp' },   // pwr_tmi2_meltdown 11 (true state: no instrument inside the cladding)
    fuel_damaged:           { bool: 'the fuel is damaged (cladding past 2,200 °F or 17 % oxidized)' },   // pwr_tmi2_meltdown 11
    afw_blocked:            { bool: 'the AFW block valves are shut' },   // pwr_tmi2_meltdown 7 (position half of the press row)
    core_uncovered_frac:    { label: 'Core Uncovered', u: '%', scale: 100 },   // pwr_tmi2_meltdown 10 (a fraction on the wire)
    block_valve_open:       { bool: 'the PORV block valve is open' },   // TMI 9 overtake / TMI 10 position row (quality pass 2026-10-14)
  };
  var MODE_NAMES = { 1: 'Mode 1, At Power', 2: 'Mode 2, Startup', 3: 'Mode 3, Hot Standby',
                     4: 'Mode 4, Hot Shutdown', 5: 'Mode 5, Cold Shutdown' };
  /* A predicate's VALUE in the player's units — ONE FORM, the display units, never a pair.
   *
   * OWNER RULING (2026-09-06): "DO not include SI. There will be an option to switch between
   * imperial and SI but i dont think thats been implemented yet." The board prints only °F,
   * psi, %, gpm, MWe and cps, so a "(15.41 MPa)" tail on a done-when line is the only metric
   * text a player ever meets, in the narrowest column on the page.
   *
   * IT WAS GATED AND IT STILL SHIPPED (#670 operator pass 2, S-10). `run_style`'s
   * `checklist_no_si` walks the AUTHORED strings of RD.MANUAL_PROCEDURES.pwr2 — text, note,
   * why, target, wait_hint, story, accs[].label, precond text — and every one of them is
   * clean. The SI was never authored: it was COMPOSED HERE, from a numeric `v` and the unit
   * table below, for any predicate with a `dim` and no `label` to render instead. Measured on
   * the built pool: 18 sites across four walkthroughs (heatup 5, startup 3, cooldown 7,
   * TMI-2 3), six of them precondition-banner lines. A source scan of the pool could not see
   * one of them, which is the whole trap — the gate read the author, and the author was not
   * the source.
   *
   * The `Manuals/` set is NOT affected and keeps US-first-with-SI: all five callers of this
   * formatter are inside the live checklist panel. */
  function fmtPredValue(pd, v) {
    if (v == null || isNaN(+v)) return String(v);
    if (pd && pd.dim) {
      var us = conv(+v, pd.dim), sfx = pd.suffix || '';
      return (Math.abs(us) >= 100 ? Math.round(us) : Math.round(us * 10) / 10) + ' ' + unit(pd.dim) + sfx;
    }
    /* A DISPLAY SCALE, for the params published in the #408 currency (#624 item 25). The CVCS
     * flows are gpm/450,000 on the wire, so a raw render prints "0" for every flow a plant ever
     * carries — 12.5 gpm is 2.8e-5. The board multiplies by the same 450,000; this is that
     * conversion for the checklist's own criteria line, declared on the entry rather than
     * hidden in a branch. */
    var vv = (pd && pd.scale) ? +v * pd.scale : +v;
    /* THE METER'S OWN NOTATION (#735) *(OWNER, #724 item 6: "Whenever the SOURCE RANGE is
     * referenced it should be in the format of 7.0e2 not 700cps. this is not consistant. it can
     * still have '7.0e2 (700 counts per second)', this is acceptable.")*. The source range is a
     * LOG channel and the board prints its exponent (`logSer`); the checklist's step text has
     * said 7.0e2 since #619 item 19, and this line still said "700 cps" — the same number in
     * two notations on one card, which is the inconsistency he is naming. `sci` renders the
     * board's form with the plain number in brackets, which is the form he called acceptable. */
    if (pd && pd.sci) {
      /* ⚠ GUARD FIRST (quality pass, 2026-09-12): the normalising loops below never terminate
       * for +/-Infinity, and `isFinite(null)` is TRUE in this codebase's standing trap — hence
       * the `typeof` half. Not reachable from the shipped pool (no precondition names
       * `sr_counts_cps`, so the only values here are the authored literals), but this formatter
       * also renders a precondition's OBSERVED value, where a dead channel could arrive. */
      if (typeof vv !== 'number' || !isFinite(vv) || vv === 0) return String(v);
      var mant = vv, exp = 0;
      while (Math.abs(mant) >= 10) { mant /= 10; exp++; }
      while (mant !== 0 && Math.abs(mant) < 1) { mant *= 10; exp--; }
      if (Math.abs(+mant.toFixed(1)) >= 10) { mant /= 10; exp++; }   // 9.96e2 draws 1.0e3, never 10.0e2 (#653, 2026-09-25)
      /* THE BRACKET IS AN AID, AND BELOW 1 IT STOPS BEING ONE (#749 item 2, 2026-09-18). The
       * owner's form is "7.0e2 (700 counts per second)" — the meter's notation with the plain
       * number beside it — and the plain number is what makes it an aid. `Math.round` on a
       * sub-unit reading returns 0, so an INTER RANGE row would have drawn "1.0e-7 A (0 A)":
       * a bracket claiming the channel reads nothing, next to a shorthand saying it does not.
       * The shorthand is the part the directive requires (#724 item 6) and it is unchanged;
       * only the bracket is dropped, and only where it would print a rounded zero. */
      if (Math.abs(vv) < 0.5) return mant.toFixed(1) + 'e' + exp + (pd.u ? ' ' + pd.u : '');
      return mant.toFixed(1) + 'e' + exp + ' (' + Math.round(vv).toLocaleString('en-US') +
             (pd.u ? ' ' + pd.u : '') + ')';
    }
    var n = Math.abs(vv) >= 100 ? Math.round(vv) : Math.round(vv * 10) / 10;
    return n + (pd && pd.u ? ' ' + pd.u : '');
  }
  // The whole criteria phrase for one {p,op,v[,tol]} — "Pressure ≥ 2235 psi (15.41 MPa)",
  // "the reactor is tripped", "Plant in Mode 5, Cold Shutdown", "Boron within 20 ppm of 705".
  function fmtPredicate(pred) {
    var pd = PRED_DISPLAY[pred.p];
    if (pd && pd.mode) return 'Plant in ' + (MODE_NAMES[Math.round(pred.v)] || ('Mode ' + pred.v));
    if (pd && pd.bool) {
      var wantsTrue = (pred.op === '>' || pred.op === '>=') ? pred.v <= 1
                    : (pred.op === '~') ? pred.v >= 1 : false;
      if (wantsTrue) return pd.bool;
      return pd.bool.indexOf(' is ') !== -1 ? pd.bool.replace(' is ', ' is not ')
                                            : 'not: ' + pd.bool;
    }
    var label = pd ? pd.label : pred.p;
    /* STEADINESS (#755) has no value to print — the claim is about CHANGE, not about a reading,
     * so neither the band form below nor the "label op value" form at the bottom says it. An
     * authored `label` on an `accs` entry still wins (that is the path step 8 takes); this is
     * what an unlabelled entry or a bare `acc` draws. Per cent and minutes, no SI to carry. */
    /* `stopped` (#761) has no value to print either, and its claim is about the CONTROL rather
     * than an indication: "not moved for N seconds". Minutes where the quiet time divides,
     * seconds otherwise — same shape as the steadiness line below, no SI to carry. */
    if (pred.op === 'stopped') {
      var qs = (pred.v > 0) ? pred.v : 60;
      var qTxt = (qs % 60 === 0) ? (qs / 60) + (qs === 60 ? ' minute' : ' minutes') : qs + ' seconds';
      return label + ' has not moved for ' + qTxt;
    }
    if (pred.op === 'steady') {
      var sw = (pred.window > 0) ? pred.window : 120;
      var swTxt = (sw % 60 === 0) ? (sw / 60) + (sw === 60 ? ' minute' : ' minutes') : sw + ' seconds';
      var swPct = +pred.v * 100;
      return label + ' steady — under ' + (swPct < 1 ? swPct.toFixed(1) : String(Math.round(swPct))) +
             ' % change over the last ' + swTxt;
    }
    if (pred.op === '~') {
      var tol = pred.tol != null ? pred.tol : 1;
      /* A BAND, NOT A SUM THE PLAYER HAS TO DO (#653 product defect 3). It printed
       * "AVG COOLANT TEMPERATURE within 14 °F of 547 °F" — arithmetic, in the narrowest column
       * on the page, and both fresh-context reviewers said so. The tile shows one number and
       * the question the player is asking is "is this number in or out", which is a RANGE. So
       * the two ends are printed instead: "AVG COOLANT TEMPERATURE 533 to 561 °F".
       *
       * A TOLERANCE IS STILL A DIFFERENCE and that trap is unchanged — it is just applied one
       * step earlier now, to the ENDPOINTS. `v ± tol` is computed in the predicate's own
       * internal units (°C here) and each end then converts ABSOLUTELY, which is arithmetically
       * the same thing and is why the band cannot pick up the +32 the old form could: there is
       * no lone difference left to convert. (The old bug printed "within 46 °F of 547 °F" — an
       * 8 °C band run through the `temp` converter. Under this form that mistake would have to
       * print 501 to 593 °F, which is visibly a different claim, so verify_ckl_relevance now
       * pins the endpoints rather than the band.)
       *
       * `fmtPredValue` rounds, so a band whose ends round to the same number would read
       * "547 to 547 °F". Guarded: fall back to the tolerance form rather than print a
       * degenerate range. Measured on the shipped pool — no predicate does this today; the
       * guard is for the next author, not for a live case. */
      var lo = fmtPredValue(pd, +pred.v - tol), hi = fmtPredValue(pd, +pred.v + tol);
      if (lo !== hi) {
        /* both ends carry the unit from fmtPredValue; drop the low end's so the pair reads
         * "533 to 561 °F" rather than "533 °F to 561 °F" — one unit, at the end, like a tile */
        var loBare = (pd && (pd.dim || pd.u)) ? lo.replace(/\s\S+$/, '') : lo;
        return label + ' ' + loBare + ' to ' + hi;
      }
      var tolPd = (pd && pd.dim === 'temp') ? { dim: 'tempdiff', suffix: pd.suffix } : pd;
      return label + ' within ' + fmtPredValue(tolPd, tol) + ' of ' + fmtPredValue(pd, pred.v);
    }
    return label + ' ' + (OPSYM[pred.op] || pred.op) + ' ' + fmtPredValue(pd, pred.v);
  }

  /* WHAT MODE THE PLANT IS ACTUALLY IN, beside a "Confirm Mode N" criterion (#653 product
   * defect 4, the last of the four: "no MODE readout exists for any Confirm Mode N step").
   *
   * Six of the pool's steps grade on `plant_mode` and the board carries no mode indication of
   * any kind — it is still an open nice-to-have in CLAUDE.md's Known open work. So the layman
   * reviewer hit "Confirm Mode 5, Cold Shutdown" with nothing on the screen that says a mode,
   * and no way to tell a step that is waiting from one that is stuck. A board tile is a board
   * change and is not this pass; the criterion line can answer the question for free, because
   * the mode is already in the snapshot the panel is holding.
   *
   * ONLY `plant_mode`. Every other predicate in the pool names a tile the player can read, and
   * printing the live value beside each of them would turn the criteria block into a second set
   * of gauges. This is the one criterion with no gauge behind it.
   *
   * DECLARED AS A TRUE VALUE (HR1), the same way the precondition banner declares its own. There
   * is no mode transmitter; the mode is inferred from temperature, pressure and power, each of
   * which does have a gauge. */
  function modeLiveNote(pred, s) {
    var pd = PRED_DISPLAY[pred && pred.p];
    if (!pd || !pd.mode) return '';
    var m = s && s.true_state ? s.true_state.plant_mode : null;
    if (typeof m !== 'number') return '';
    return '  — the plant reads ' + (MODE_NAMES[Math.round(m)] || ('Mode ' + m)) + ' (true value)';
  }


  /* A row the runtime stood down by its own `overtaken` (2026-10-15): the authored condition, said as the
   * reason, never as a tick. `label` is the condition in the player's words (e.g. rods led the load). */
  function cklOvertakenSay(en) {
    var o = en && en.overtaken;
    return 'Skipped: ' + ((o && o.label) || 'the plant moved past this line') + ' — not checked on its own.';
  }
  /* The sibling an `implied_by` row was covered by, as the player sees it: its own letter when
   * the step draws letters, else its done-when line. Mirrors the out-of-turn line's derivation
   * (#759) — letters count VISIBLE entries, so a hidden cmd twin does not consume one. */
  function impliedSay(st, en, stepNo) {
    // `cont` rows are skipped from the letter count here too (walkthrough-step-format project) —
    // the same non-letter, non-group-starting entries the render loop above excludes, so this
    // function's `j`-th letter cannot drift from the one actually printed on the card.
    var accs = st.accs || [], j = -1, visN = 0, i;
    for (i = 0; i < accs.length; i++) {
      if (!accs[i].hidden && !accs[i].cont) visN++;
      if (j === -1 && accs[i] !== en && accs[i].p === en.implied_by) j = i;
    }
    if (j === -1) return 'another line on this step';
    var lbl = accs[j].label || (accs[j].p ? fmtPredicate(accs[j]) : String(accs[j].cmd || ''));
    if (visN > 1 && !accs[j].hidden && !accs[j].cont) {
      var seen = 0;
      for (i = 0; i < j; i++) if (!accs[i].hidden && !accs[i].cont) seen++;
      return String(stepNo) + String.fromCharCode(97 + seen) + ': ' + lbl;
    }
    return lbl;
  }

  /* THE TRIP BANNER'S WORDS, both registers (#709). The shorter twin of the instructor's
   * comment in `layers/instructor_layer.js` (`SCRAM_NOTICE_MSG`), which carries the WHY; this
   * is a banner and says what happened and what the player can do. Board words only — the two
   * routes out are the card's own buttons, "⏪ Rewind step" and "← All walkthroughs". No units,
   * so the no-SI-in-walkthroughs ruling (2026-09-06) has nothing to bite on. */
  var CKL_TRIP_NOTICE = {
    learning: 'The reactor has tripped. This walkthrough cannot carry on from here — the step you are on will not check off. Press ⏪ Rewind step to go back to before the trip, or ← All walkthroughs to leave this one.',
    industry: 'REACTOR TRIP — this procedure is not valid post-trip and the active step will not advance. Rewind to a pre-trip checkpoint, or exit the procedure.',
  };

  /* IS ANY OF THE STEP HIDDEN BELOW THE FOLD? (#818, the persona review: Continue sat clipped inside
   * this scroller with a 0 px scrollbar and no cue, on 3 of 17 heatup steps at 1600x1000.) The
   * Continue / Rewind row is now pinned to the scroller's floor (`position: sticky` in shell.css), so
   * the button is always on screen — and what can be hidden instead is TEXT behind it. `.ckl-more`
   * says so: a fade and a "scroll for more" label on the pinned row, gone once the reader reaches
   * the end. Measured off the scroller's own geometry, never a guess from the step's length. */
  /* WHICH ACTIVE ALARMS THE CURRENT WALKTHROUGH STEP TOLD THE PLAYER TO EXPECT (#818) —
   * `{ alarmId: stepNumber }` off the active step's authored `predicts_alarms`. The tile stays red;
   * renderAlarms only adds a tag, and the tag goes when the step does. Read off the POOL like the
   * step text; the snapshot supplies only which leg and step are live. */
  function cklPredictedAlarms(s) {
    var ck = s && s.instructor && s.instructor.checklist, out = {};
    if (!ck || ck.complete || ck.step_index == null) return out;
    var pool = (RD.MANUAL_PROCEDURES && RD.MANUAL_PROCEDURES[ui.engineKey]) || [];
    var pr = null;
    for (var i = 0; i < pool.length; i++) if (pool[i].id === ck.procedure_id) { pr = pool[i]; break; }
    var st = pr && pr.steps && pr.steps[ck.step_index];
    (st && st.predicts_alarms || []).forEach(function (id) { out[id] = ck.step_index + 1; });
    return out;
  }

  function cklMoreCue(log) {
    if (!log || !log.classList) return;
    var more = log.scrollHeight - log.scrollTop - log.clientHeight > 4;
    if (log.classList.contains('ckl-more') !== more) log.classList.toggle('ckl-more', more);
  }

  /* THE HOLD-PROGRESS LINE (#818). A row that needs PLANT TIME as well as a reading — the rods
   * unmoved for N s, a steady window, a trailing mean — said nothing while the sim counted, so a
   * player watching SOURCE RANGE sit on 7.0e2 saw a dark row and no reason. This prints the count
   * the runtime is keeping (`prog`, InstructorLayer.holdProgress: plant-seconds off the grader's own
   * bag) and says so when it starts again. Unmet rows only; a met row has nothing left to count. */
  /* A ROW'S ACTION LINE. `ask_1m` (pwr_startup 10a, layman chain pass 2 S-3, 2026-10-15) is the ask with the
   * 1/M stop written in as a number: drawn when the runtime has a prediction for the row (`pred_1m`, never
   * re-derived here), with {stop} = prediction minus the row's `reach_1m` margin rounded down and {pred} = the
   * prediction. No prediction: the plain `ask`, which says to work it out. A `show_1m` row (pwr_startup 11b,
   * 2026-11-06-develop-a) has no margin and so no {stop}: its `ask_1m` names {pred} only. Every placeholder is
   * replaced, not the first (a line may name the prediction twice). */
  function cklAskText(en, av) {
    if (en && en.ask_1m && av && typeof av.pred_1m === 'number' && (en.reach_1m != null || en.show_1m)) {
      var pr = av.pred_1m, s = en.ask_1m.split('{pred}').join(String(pr));
      return en.reach_1m != null ? s.split('{stop}').join(String(pr - Math.floor(en.reach_1m))) : s;
    }
    return en ? en.ask : '';
  }
  function cklProgLine(en, av) {
    var p = av && av.prog;
    if (!p || av.met || !(p.need > 0)) return '';
    var el = Math.max(0, Math.min(p.need, Math.floor(p.el))), need = Math.round(p.need);
    var restarted = p.restarts > 0 && el < need;
    var t;
    if (p.k === 'still') {
      if (el >= need) return '';   /* the wait is served; what is left is the reading, which its own line shows */
      t = 'Holding still… ' + el + ' of ' + need + ' plant-seconds' +
          (restarted ? ' — started again when the ' + (en.p === 'control_bank_steps' || en.still_s > 0 ? 'rods' : 'control') + ' moved' : '');
    } else if (p.k === 'steady') {
      t = el < need ? 'Watching it settle… ' + el + ' of ' + need + ' plant-seconds of readings'
                    : 'Still changing — this ticks once the last ' + need + ' plant-seconds read steady';
    } else if (p.k === 'mean') {
      var pd = PRED_DISPLAY[en.p];
      t = (p.mean == null) ? 'Averaging… ' + el + ' of ' + need + ' plant-seconds'
        : 'Average over the last ' + need + ' plant-seconds: ' + fmtPredValue(pd, p.mean) +
          '. This ticks when the average reaches the target, so the reading has to stay there, not just touch it.';
      if (restarted) t += ' (the clock went back, so the average started again)';
    } else return '';
    return '<div class="ckl-crit-when ckl-prog' + (restarted ? ' ckl-prog-reset' : '') + '">' + mesc(t) + '</div>';
  }
  /* ...and its render-key share: whole plant-seconds (5 s buckets on windows over a minute, so a
   * long window repaints a dozen times rather than every broadcast), the restart count and, once a
   * mean is full, the value AS PRINTED. A value outside the key never repaints (#392). */
  function cklProgKey(a) {
    var p = a && a.prog;
    if (!p || a.met) return '';
    var b = p.need > 60 ? 5 : 1;
    return 'h' + Math.floor(Math.min(p.el, p.need) / b) + 'r' + p.restarts +
      (p.mean != null ? 'm' + Number(p.mean).toPrecision(3) : '');
  }

  function renderChecklist(s, ck) {
    cklSnap = s;
    var cur = $('cklRun');
    if (!cur) return;
    var pr = ((RD.MANUAL_PROCEDURES || {})[ui.engineKey] || []).filter(function (x) { return x.id === ck.procedure_id; })[0];
    if (!pr) {
      /* mid plant-restore mismatch. This returns BEFORE applyCklStepGlow, so a glow from
       * the previous procedure would survive an engine swap or a save/restore mismatch
       * with no owner (#598 item 12). Clear it, and clear the render key with it — the
       * card we are about to draw is not the one the key describes. */
      if (cklState.key) resetCkl();          /* resetCkl blanks cur — set the text AFTER it */
      cur.hidden = false; cur.textContent = 'Walkthrough: ' + ck.procedure_id;
      return;
    }
    cur.hidden = cklState.view !== 'run';
    var btnsEl0 = $('cklBtns'); if (btnsEl0) btnsEl0.hidden = cklState.view !== 'run';   /* #687 item 2 */
    // Precondition verdicts join the render key (#392's lesson: a banner outside
    // the key never repaints). Observed values are keyed ROUNDED so the banner
    // tracks a dilution at ~whole-unit granularity instead of rebuilding the DOM
    // every broadcast on analog noise.
    /* pcKey RETIRED with the live banner (#614). It carried the rounded precondition
     * observations, so it churned the key whenever the plant moved — and it now describes
     * nothing the build renders, because the banner is latched at open. What replaces it is the
     * one bit that still changes the output: whether the checklist is underway. */
    var pcKey = (ck.step_index > 0 || (ck.steps_done || []).some(Boolean)) ? 'go' : 'entry';
    var key = [ck.procedure_id, 'wf' + (cklWhyOpenKey === ck.procedure_id + '#' + ck.step_index ? 1 : 0), 'bt' + cklBeatRow(ck), (ck.act_hold ? 'ah' + ck.act_hold_row : ''),   // `act_pause_s`: the held line
      (ck.steps_done || []).map(function (d) { return d ? 1 : 0; }).join(''),
      (ck.done_by || []).join(','),   // route-true text (#670) reads how each step was done

      ck.step_index, ck.acc_met ? 1 : 0, ck.graded_by || '', ck.complete ? (ck.outcome_verified === false ? 2 : 1) : 0, pcKey, ui.register,   /* 2: the finish no longer matches the board (#933: a turbine trip used to redraw this by tripping the reactor) */
      // #244 additions: per-entry check-off states, the why-toggle states, and the display
      // units all change what the card shows, so they join the render key.
      /* `implied` is a THIRD state, not a second spelling of met (#749 follow-up): a row
       * covered by a sibling draws an extra line, and in every case seen so far it flips
       * met in the same broadcast — but a key that cannot tell 1 from 2 would go dark the
       * first time it does not, which is this file's own thrice-learned lesson. */
      /* `voided` is a FOURTH state for the same reason (#773/#788): the player's own
       * casualty stood the row down, which draws a different extra line, and on a SOLE
       * row `acc_met` flips to true with nothing else in the key moving at all. */
      /* `no_1m` joins it too (2026-09-24): pwr_startup 9a's "no prediction" line comes and goes
       * with the 1/M table (a Clear, a rewind) while `met` need not move. */
      /* ...and so does a `below_1m` row's prediction and reading (quality pass, 2026-09-24): the
       * "past the mark" line below appears when the rods step past prediction-minus-N while
       * `met` stays 0. A `below_1m` or `reach_1m` row carries a non-null `pred_1m` (the latter
       * since develop-k; it also draws 10a's `ask_1m` stop, so a moved prediction must repaint). */
      /* ...EXCEPT A `show_1m` ROW (pwr_startup 11b, critic round 1, 2026-11-06-develop-a): it draws no "past the mark"
       * line, only the prediction in its ask, so it keys on `pred_1m` alone. Its `obs` is the raw STARTUP RATE float,
       * and keying on it rebuilt the card every broadcast (94 rebuilds in 9.4 plant-s, the #687 blink class). */
      (ck.accs || []).map(function (a, k) {
        var stE = !ck.complete && pr.steps && pr.steps[ck.step_index], en1 = stE && stE.accs && stE.accs[k];
        var show1 = !!(en1 && en1.show_1m && en1.reach_1m == null && en1.below_1m == null);
        return (a.voided ? 3 : (a.met ? (a.overtaken ? 4 : a.implied ? 2 : 1) : 0)) + (a.no_1m ? 'n' : '') +
        (a.pred_1m != null ? 'p' + a.pred_1m + (show1 ? '' : ':' + a.obs) : '') + cklProgKey(a); }).join(','),
      ck.acc_voided || '', ck.saw_voided || '',
      /* THE REACTOR-TRIP BANNER JOINS THE KEY (#709) — this file's four-times-learned lesson
       * (#392's precondition banner, #653 defect 4's mode line, #759's out-of-turn note,
       * #788's voided rows). A trip moves nothing else in this key by construction: the whole
       * point of the finding is that the step index sits still, no row latches and no
       * acceptance changes, which is precisely the case the key could never cover by accident.
       * Outside it the banner would never be drawn at all. */
      ck.trip_notice ? 1 : 0,
      /* #660 items 17-18: BOTH BUTTONS' LIT STATES BELONG IN THE KEY. `awaiting_ack` is what
       * lights Continue and draws its note, and `rewind_ready` is what enables Rewind — neither
       * was here, and neither is implied by the rest of the key: `rewind_ready` can flip while
       * the step index and every acceptance sit still (emptying the ring, which is what loading
       * a save does). MEASURED in headless Chromium before this line existed: step 1 with the
       * ring cleared reported rewind_ready false in the snapshot while the button on the board
       * stayed enabled, because nothing in the key had moved. */
      ck.awaiting_ack ? 1 : 0, ck.rewind_ready ? 1 : 0,
      /* the active substep's `hl_when` (#809 layman pass 14 S-3): the pulse it gates moves while
       * nothing else here does, so it joins the key (latched, so it moves once per substep) */
      cklHlWhenKey(pr, ck),
      /* …and, on the one step that authors `moving_speed`, whether the bank is moving (the speed
       * rung it marks follows the rods, OWNER 2026-09-28) */
      (pr && pr.steps[ck.step_index] && pr.steps[ck.step_index].moving_speed) ? (cklRodsMoving(s) ? 'm1' : 'm0') : '',
      /* the two fold-state components left the key with the fold itself (#737) */
      ui.units,
      /* the leg-caution block's open/shut state (#653 defect 1) — outside the key it would
       * never repaint, which is #392's lesson about the precondition banner */
      cklState.cautionsOpen == null ? 'd' : (cklState.cautionsOpen ? 1 : 0),
      /* the live mode, ROUNDED — it is printed beside a Confirm Mode N criterion (#653
       * defect 4) and a value outside the key never repaints. Rounding is what keeps it
       * off the per-broadcast churn list: five values over a whole evolution. */
      (s && s.true_state && typeof s.true_state.plant_mode === 'number') ? Math.round(s.true_state.plant_mode) : '',
      /* THE OUT-OF-TURN NOTE (#759). A value outside the key never repaints — this file's own
       * lesson twice already (#392's precondition banner, #653 defect 4's mode line) and it bit
       * a third time here. MEASURED in headless Chromium with the renderer and the runtime both
       * finished and the key untouched: two real Plot point presses on `pwr_startup` step 5 at
       * 538 counts per second, the service recording `out_of_turn {acc_index: 3, blocked_by: 0}`,
       * and the card drawing NOTHING. Every other component of the key sits still on an
       * out-of-turn press — no row latches, no index moves, no acceptance changes — which is
       * precisely what makes the press out of turn, so this is the one case the key could never
       * have covered by accident. */
      ck.out_of_turn ? ck.out_of_turn.blocked_by : '',
      /* THE CLOCK RATE (#796). The wait line now says which of three things the plant is doing
       * about this step's fast-forward, so a value outside the key never repaints — this file's
       * lesson for the fourth time (#392, #653 defect 4, #759, #709). It is NOT per-broadcast
       * churn: `time_acceleration` moves only when the player, this walkthrough, or an attention
       * stop moves it, which is a handful of times in a whole leg. */
      (s && s.metadata && s.metadata.time_acceleration) || 1,
      cklState.view].join('|');
    if (key === cklState.key) { cklPairPanel(s, ck, pr); return; }
    var firstBuild = !cklState.key;
    cklState.key = key;
    /* ONE STEP AT A TIME *(OWNER, 2026-09-08, #660 items 15-16)*: the card is the current step
     * only, its why always open, headed "Step X of N". The Walkthroughs tab keeps the list. */
    var h = '<button class="btn ckl-back" data-ckl-list="1">← All walkthroughs</button>';
    h += '<div class="ckl-log" id="cklLog">';
    /* THE HISTORICAL CLOCK RIDES ON THE STEP COUNTER (#670): "Step 6 of 15 · 04:05". An
     * incident walkthrough's steps are a timeline, and the elapsed time is the one fact that
     * turns a list of actions into an account of a morning. Read off the pool, like the step
     * text — `story` is content, not state. Ordinary legs author no `story` and are untouched. */
    var headSt = (!ck.complete && pr.steps[ck.step_index]) || null;
    var headClock = (headSt && headSt.story && headSt.story.clock) ? headSt.story.clock : null;
    h += '<div class="ckl-head"><b>' + mesc(legPart(ui.engineKey, pr.id) ? legName(ui.engineKey, pr) + ' — ' + pr.title : pr.title) + '</b>' +
      '<span class="ckl-stepno">' + (ck.complete ? 'Complete' : ('Step ' + (ck.step_index + 1) + ' of ' + pr.steps.length)) +
      (headClock ? ' · ' + mesc(headClock) + (pr.story_year ? ' (' + mesc(String(pr.story_year)) + ')' : '') : '') + '</span></div>';   // V-4 (TMI-2 layman pass 3): the story's clock, labelled with its year so it does not read as the sim's
    /* THE WALKTHROUGH SAYS SO WHEN THE REACTOR TRIPS UNDER IT (#709, layman playthrough
     * 2026-09-07 finding S-15: "The checklist does not react to a reactor trip.")
     *
     * A trip part-way through a leg leaves the same step active waiting on a number the plant
     * will not reach again, and the panel said nothing at all — the player's only cue was that
     * nothing happened. This is the banner half; the instructor's comment is the other. It
     * INFORMS ONLY: the step does not move, nothing is checked off and no acceptance is
     * relieved. The runtime decides whether it applies (`trip_notice` is false on a leg that
     * scripts its own scram, and false once the leg is complete); this draws its verdict and
     * never re-derives it, the same rule the voided-row lines below follow.
     *
     * It sits ABOVE the precondition banner because it is about the plant as it is now, while
     * that one is about whether opening this walkthrough was sensible — and unlike that one it
     * is deliberately NOT latched at entry: it comes and goes with the trip, so PRESS TO RESET
     * or a Rewind to before the trip takes it down on the next broadcast. */
    if (ck.trip_notice) {
      h += '<div class="m-caution ckl-trip"><b>' + mesc(CKL_TRIP_NOTICE[ui.register] || CKL_TRIP_NOTICE.learning) + '</b></div>';
    }
    // Precondition banner (#395) — WARN, NEVER BLOCK: unmet rows are listed with
    // measured-vs-expected and everything below still runs. Row text comes from
    // the procedure artifact (`precond[i].text`); the snapshot ships verdicts only.
    /* THE ENTRY BANNER IS LATCHED AT OPEN, AND NEVER RETURNS MID-RUN (#614, owner playtest
     * 2026-09-03: "I found the checklist scroll bounce issue. It's caused by the not applicable
     * to this mode warning at the top. This warning should not appear during a checklist. It
     * erroneously appears in the middle of the mode 5-3 checklist when it gets to mode 4. This
     * should only appear when first opening a checklist and should never appear in the middle
     * of a checklist.").
     *
     * THIS IS THE SCROLL BOUNCE, and the owner found it — my three hypotheses at #612 were all
     * wrong. `precond` are ENTRY conditions: the heatup's are `tavg_c < 95`, `pressure < 5`,
     * `power < 1` — true of the cold plant you start on and FALSE the moment you start heating
     * it. The banner was rendered from the LIVE verdicts every build, so it vanished and
     * reappeared as the plant crossed Mode 5 -> 4 -> 3, and each flip changed the panel's height
     * under a reader. That is the "bouncing to the top and back to the step".
     *
     * So the banner is captured ONCE, on the first build, and shown only while the checklist has
     * not started moving. A precondition is a statement about whether it was sensible to OPEN
     * this checklist; re-asserting it against a plant the checklist itself is deliberately
     * changing is not a warning, it is the checklist complaining about its own progress.
     *
     * The verdicts also leave the RENDER KEY with it (pcKey). They were the noisiest term in it —
     * rounded observations that move whenever the plant does — so suppressing the banner once the
     * run is underway removes a rebuild-per-broadcast as well as the height flip. */
    /* Shown ONLY before the checklist starts moving. Latching the text at `firstBuild` was the
     * first attempt and it was wrong: the first broadcast after `start_checklist` does not carry
     * the verdicts yet, so it captured an EMPTY banner and never recovered — measured, the #606
     * check went red on it. What matters is not when the text is computed but whether it may be
     * shown at all, and `underway` is that test: once a step is done, the entry question is
     * settled and the answer is history. */
    /* CAPTURED ONCE, AT ENTRY, AND NEVER RECOMPUTED. Two wrong versions came first and both are
     * worth naming, because each looked right:
     *
     *   1. Latch on `firstBuild` — the first broadcast after `start_checklist` does not carry the
     *      verdicts yet, so it captured an EMPTY banner and never recovered.
     *   2. Suppress once `underway` — too aggressive. A checklist whose first step is already
     *      satisfied advances on its own within a broadcast or two (the cooldown's does at
     *      Mode 5), so the banner was gone before anyone could read it. Measured: the #606 check
     *      went red on exactly that.
     *
     * The answer is to capture the FIRST build that actually has verdicts and then hold it. The
     * banner answers "was it sensible to open this checklist", which is a question about ENTRY —
     * so the answer cannot change while you run it, and a stable answer is also a stable panel
     * height, which is what stops the scroll from being shoved. */
    if (cklState.preconHtml === null && ck.preconditions && ck.preconditions.length) {
      var pcH = '';
      var pc = ck.preconditions;
      if (pr.precond && pc.some(function (p) { return !p.met; })) {
        var pmNow = s && s.true_state ? s.true_state.plant_mode : null;
        var pmTxt = (typeof pmNow === 'number' && MODE_NAMES[Math.round(pmNow)])
          ? 'Not applicable in ' + MODE_NAMES[Math.round(pmNow)] + ' — nothing is blocked, but steps may not verify:'
          : 'Prerequisites not met — nothing is blocked, but steps may not verify:';
        pcH += '<div class="m-caution"><b>' + mesc(pmTxt) + '</b>';
        for (var pj = 0; pj < pc.length && pj < pr.precond.length; pj++) {
          if (pc[pj].met) continue;
          var pd = pr.precond[pj];
          /* the detail line speaks the criteria language (#606, adjacent): it printed the raw
           * param and SI-only numbers — "wants tavg_c ≈ 286, reads 50.2" — under a headline that
           * had just been made player-facing. Same formatter as the step criteria, so it reads
           * "wants Tavg within 14 °F (8 °C) of 547 °F (286 °C), reads 122 °F (50 °C)". */
          var pdd = PRED_DISPLAY[pd.p];
          pcH += '<div>✗ ' + mesc(pd.text || pd.p) + ' <span class="muted">— wants ' + mesc(fmtPredicate(pd)) +
            ', reads ' + mesc((pdd && (pdd.bool || pdd.mode)) ? fmtPcObs(pc[pj].obs) : fmtPredValue(pdd, pc[pj].obs)) +
            (pc[pj].graded_by === 'true_state' ? ' (true value)' : '') + '</span></div>';
        }
        pcH += '</div>';
      }
      cklState.preconHtml = pcH;
    }
    if (cklState.preconHtml) h += cklState.preconHtml;
    /* THE LEG'S CAUTIONS REACH THE PLAYER WHO IS RUNNING IT (#653 product defect 1, the first of
     * the four and the only one with a safety argument).
     *
     * `pr.cautions` rendered in exactly ONE place — `mProcCard`, the Manual tab's browse card —
     * so every caution on every leg was unreachable from the moment the walkthrough started.
     * Both fresh-context reviews found the consequence rather than the cause: the heatup's only
     * heatup-rate instruction, the startup's "never pull the rods straight to the position the
     * 1/M PLOT predicts", the cooldown's accumulator window and its spray limit are all leg-level
     * cautions, and the reviewers reported them as missing from the checklist. They were not
     * missing; they were on a different screen.
     *
     * It is also where the startup leg DEFINES pcm ("a pcm is a hundred-thousandth"), which the
     * layman review listed as undefined at first use. The definition existed and could not be
     * read.
     *
     * COLLAPSED BY DEFAULT ONCE THE LEG IS UNDERWAY, open before it. Four cautions of 20-49 words
     * at the head of a panel that draws ONE step (#660 item 15) would push the step itself under
     * the fold, which is the complaint this is answering, inverted. So they are open while the
     * player is still deciding whether to start — the same moment the precondition banner above
     * is allowed to show — and one click away after that. The summary line keeps the COUNT
     * visible for the whole run, because "there are four cautions on this leg" is the half that
     * has to survive the collapse.
     *
     * The open/shut choice is per-run state, not per-broadcast: `cklState.cautionsOpen` starts
     * null (meaning "follow the underway default") and latches to a boolean the first time the
     * player touches it, so a rebuild cannot shut a block they just opened. It joins the render
     * key below for the #392 reason — a block outside the key never repaints. */
    if (pr.cautions && pr.cautions.length) {
      var cautOpen = cklState.cautionsOpen == null ? (pcKey === 'entry') : !!cklState.cautionsOpen;
      h += '<div class="ckl-cautions">' +
        '<button class="ckl-caut-sum" data-ckl-cautions="1">' +
          '<span class="ckl-caut-chev">' + (cautOpen ? '▾' : '▸') + '</span>⚠ ' +
          pr.cautions.length + ' caution' + (pr.cautions.length === 1 ? '' : 's') +
          ' for this walkthrough</button>' +
        (cautOpen ? pr.cautions.map(function (c) {
          return '<div class="ckl-caut-l">' + mesc(c) + '</div>';
        }).join('') : '') +
        '</div>';
    }
    /* THE COMPLETION LINE SITS ABOVE THE KEPT STEP (#825 layman pass, S-3). With the banner only BELOW the kept last
     * step, MEASURED (verify_quickwins_ui finishLeg idiom): its title fell outside the log on lower power and raise power
     * at 1366x768 (title top 516 / 472 px into a 467 px log) and sat on the floor at 1600x1000 on the layman's own
     * route (box top 930 px = log bottom). The title moves here, one line, in view whenever the head is; the recap
     * (`.ckl-complete`, below the step) keeps the outcome. */
    /* ...and the #715 mismatch rides IN this line (critic L-4, e4949322): below the kept step it fell under the fold, under a
     * green tick. `outcome_verified === false` = the leg's `outcome_guard` fails on the live plant: the line turns amber and says so. */
    if (ck.complete) h += ck.outcome_verified === false
      ? '<div class="ckl-complete-head ckl-complete-warn">⚠ Walkthrough complete, but the board does not match this leg\'s expected finish. Read the board.</div>'
      : '<div class="ckl-complete-head">✓ Walkthrough complete</div>';
    for (var i = 0; i < pr.steps.length; i++) {
      var st = pr.steps[i];
      var done = !!(ck.steps_done && ck.steps_done[i]);
      var active = !ck.complete && i === ck.step_index;
      /* ON COMPLETION THE LAST STEP STAYS (#825, owner playtest 2026-11-03: "no time to read the last step. It should still
       * show the last step when the walkthrough has been completed ... still show the walkthrough complete banner"). It is
       * drawn as the active card would be -- instruction, ticked rows, why -- but marked done, with the banner BELOW it
       * rather than replacing it. Only the final step: one step at a time still holds. */
      var lastShown = ck.complete && i === pr.steps.length - 1;
      if (!active && !lastShown) continue;   // ONE STEP AT A TIME (#660 item 15): done and pending steps are not drawn
      if (lastShown) { active = true; done = true; }
      var cls = done ? 'ckl-done' : active ? 'ckl-active' : 'ckl-pend';
      var hoverable = (stepHlLabels(st) || stepWatchLabels(st)) ? ' ckl-hoverable' : '';   /* #685 */
      /* Per-iteration, NOT hoisted by accident: `var` is function-scoped, so a flag set on one
       * step would still read true on the next and silently suppress its wait line. Reset here,
       * at the top of every step. */
      var waitLineShown = false;
      var ackRow = '';   /* same reason — #687 item 3 builds it above and emits it below the why */
      /* `step_kinds` (leg) -- EVENT OR ACTION, SAID THREE WAYS (owner, 2026-11-13, item 9: "events and
       * player actions need a better visual differentiator"): the chip's words, its mark (a hollow ring
       * against a solid arrowhead) and the card's left rule (dashed against solid). Colour is the fourth. */
      var kindCls = pr.step_kinds ? (cklStepIsAction(st) ? ' ckl-k-action' : ' ckl-k-event') : '';
      h += '<div class="ckl-step ' + cls + hoverable + kindCls + (lastShown ? ' ckl-last-kept' : '') + '" data-ckl-step="' + i + '"><div class="ckl-ico">' + (done ? '✓' : active ? '▸' : '○') + '</div><div class="ckl-body">';
      /* THE NUMBERED INSTRUCTION IS THE HEAD OF THE STACK, ON EVERY STEP *(OWNER, 2026-09-04,
       * #628: "move the numbered step to always be the first part of the stack. then the rest of
       * the step that appears when its active goes below it.")*.
       *
       * It used to sit UNDER the active block, which is the #244 item 6 workflow order
       * (criteria → control → action). That order reads well on the one card you are working,
       * and badly on the list: the active card is the only one whose number is not on its first
       * line, so the step you are on is the step whose number moves — and it moves by a variable
       * amount, because the block above it grows with the acceptance entries, the wait line and
       * the Acknowledge row. Scanning "which step am I on" then costs a hunt down the card.
       *
       * The workflow order is preserved WITHIN the active block below (criteria → control →
       * wait → acknowledge); what changed is that the whole block now hangs off the instruction
       * instead of pushing it down. */
      /* THE NARRATIVE BLOCK, ABOVE THE INSTRUCTION (#670 Phase 1) *(OWNER, 2026-09-08: "This
       * walkthrough should have enough context in it so the user learns what happened during the
       * incident. It should include things like the operators actions and their reasoning behind
       * them and what they knew.")*.
       *
       * ABOVE the numbered step, not in the details fold, and that is the point: on an incident
       * walkthrough the history is not supplemental context, it is what the player is here for —
       * and #628 put the instruction at the head of the stack precisely because everything under
       * it is optional reading. Four labelled lines in a fixed order (clock · saw · knew · did),
       * because the sequence IS the lesson: what was on the board, what they concluded from it,
       * what they then did. `why` keeps its own job below — the plant lesson of the step.
       *
       * Read off the pool, exactly like `st.text` and `st.why`. The snapshot carries a copy for
       * gates and headless probes (instructor_layer's checklist block); the card never uses it. */
      if (st.story) {
        var sy = st.story, syH = '';
        if (sy.clock) syH += '<div class="ckl-story-l"><span>' + (pr.story_year ? 'Clock in ' + mesc(String(pr.story_year)) : 'Clock') + '</span>' + mesc(sy.clock) + '</div>';
        if (sy.saw)   syH += '<div class="ckl-story-l"><span>The crew saw</span>' + mesc(sy.saw) + '</div>';
        if (sy.knew)  syH += '<div class="ckl-story-l"><span>They knew</span>' + mesc(sy.knew) + '</div>';
        if (sy.did)   syH += '<div class="ckl-story-l"><span>They did</span>' + mesc(sy.did) + '</div>';
        /* a step that authors only the 1979 clock (`pwr_tmi2_meltdown`) draws no block: the card's head already carries it */
        if (syH && (sy.saw || sy.knew || sy.did)) h += '<div class="ckl-story">' + syH + '</div>';
      }
      /* `crew: true` — THE STEP IS HISTORY, NOT ADVICE. It is what lets a walkthrough tell the
       * player to stop the safety injection pumps, as the TMI-2 crew did, without the sim
       * appearing to recommend it. Never suppressed by register: the disclaimer is the same
       * sentence to a student and to an operator. */
      if (kindCls) h += cklStepIsAction(st)
        ? '<div class="ckl-kind ckl-kind-action"><i aria-hidden="true"></i>Your action</div>'
        : '<div class="ckl-kind ckl-kind-event"><i aria-hidden="true"></i>Watch</div>';
      h += '<div class="ckl-txt">' + (i + 1) + '. ' + mesc(st.text) +
        (st.crew ? ' <span class="ckl-crew">the crew\'s action, as taken — not a recommendation</span>' : '') + '</div>';
      /* `idea` — WHAT TO UNDERSTAND, GIVEN MORE WEIGHT THAN WHAT TO DO NEXT *(OWNER RULING, 2026-11-13:
       * "I agree with adjusting the steps and giving more weight to the important parts to help people
       * understand")*. Three blocks, three jobs, three looks: the chip says what KIND of step this is,
       * this says what to UNDERSTAND (a ruled panel, the card's largest type, no accent colour), the
       * forecast says what comes NEXT (the blue-ruled box above Continue). Read off the pool. */
      var ideaN = +st.idea, ideaAll = pr.ideas || [];
      if (ideaN >= 1 && ideaN <= ideaAll.length) {
        h += '<div class="ckl-idea" data-idea="' + ideaN + '"><div class="ckl-idea-h">Key idea ' + ideaN + ' of ' + ideaAll.length + '</div>' +
          '<div class="ckl-idea-t">' + mesc(ideaAll[ideaN - 1]) + '</div>' +
          (st.idea_text ? '<div class="ckl-idea-x">' + mesc(st.idea_text) + '</div>' : '') + '</div>';
      }
      /* THE ONE-LINE WHY, DIRECTLY UNDER THE STEP'S FIRST LINE *(OWNER RULING, 2026-09-24: "I like
       * putting the why where you put it. i choose a.")* — the what / why / how format
       * (`Blueprint/CHECKLIST_WRITING_GUIDE.md` §16): line one says WHAT, this italic line says WHY,
       * the lettered substeps below say HOW. Its own class (`.ckl-aim`), not `.ckl-crit-note`: a
       * substep's note is a contingency the player may have to act on, this is the reason for the
       * whole step, and it sits ABOVE every substep row. Drawn on every step that authors it,
       * active or not, because it belongs to the step line it explains. `verify_ckl_relevance`
       * §10 reads it off the rendered card. */
      if (st.aim) h += '<div class="ckl-aim">' + mesc(st.aim) + '</div>';
      if (done && ck.done_by && ck.done_by[i] === 'manual') h += '<div class="ckl-sub">checked by hand</div>';
      /* a step the plant moved past (#641) says so on the card, with the authored reason, so a
       * tick the player never earned is not read as one they did */
      if (done && ck.done_by && ck.done_by[i] === 'overtaken') {
        h += '<div class="ckl-sub">skipped — ' + mesc((st.overtaken && st.overtaken.label) || 'the plant moved past this step') + '</div>';
      }
      if (active) {
        h += '<div class="ckl-act">';
        /* THE "graded off the …" LINE IS GONE *(OWNER, 2026-09-03, #619 item 5: "remove the
         * 'graded off the....' line from each step")*. It named which channel the check reads
         * — instrument, board control, or true value — under every active step's details.
         * That is a statement about the HARNESS, not about the plant, and the panel header
         * already says it once for the whole run ("steps check themselves off the instruments").
         * `ck.graded_by` is untouched in the snapshot and still asserted by
         * run_checklist_pwr2 2a/2b, which read the snapshot rather than the DOM. */
        if (st.accs && st.accs.length) {
          /* LETTERED SUBSTEPS (#741) *(OWNER RULING, 2026-09-13: "Let's implement the substep idea
           * as you recommend after fixing 739 first. Fewer beats for mechanical work.")*.
           *
           * The rows, the per-entry latching and the tick were ALL ALREADY HERE — this draws a
           * `3a` / `3b` prefix off the entry's position and lets an entry carry the INSTRUCTION
           * (`ask`) above its done-when, instead of showing the done-when alone. Nothing about
           * grading moves, and no ordering is created: see the `accs[].ask` note in
           * manual_procedures.js for why "3b cannot tick until 3a" was deliberately not built.
           *
           * THE LETTER COUNTS VISIBLE ENTRIES, NOT ARRAY SLOTS. `hidden` entries are skipped for
           * drawing, so indexing the letter off `ai` would print 3a, 3c on a step whose middle
           * entry is a hidden cmd twin — `pwr_heatup` 8 is exactly that shape.
           * AND IT IS SUPPRESSED ON A ONE-ROW STEP: a solitary "5a" is noise, since the letters
           * exist to say "these are parts of one step", which needs at least two parts.
           *
           * `cont: true` (the walkthrough-step-format project) IS ANOTHER CHECK-OFF OF THE
           * PRECEDING SUBSTEP, NOT A SUBSTEP OF ITS OWN — the 1/M leg's "plot the point, THEN
           * read the printed prediction" shape, two rows the player watches for under one
           * instruction. It draws (still graded, still gets its own ✓/○ and done-when), but it
           * consumes no letter and starts no new group: `visN`/`visSeen` count only the HEAD
           * entries (the non-`cont` ones), which is also what a one-substep step with two `cont`
           * check-offs needs — that is still ONE part, so the suppression above must still fire. */
          var visN = 0;
          for (var vi = 0; vi < st.accs.length; vi++) if (!st.accs[vi].hidden && !st.accs[vi].cont) visN++;
          var visSeen = 0;
          /* AN `accs_ordered` STEP'S ROWS ARE A SEQUENCE AND THE CARD HAS TO SAY SO (#756).
           * `ordBlock` is the index of the first row not yet met — the one the player is on.
           * Rows AFTER it are not live: the runtime will not latch them and a cmd row is deaf to
           * its button, so drawing them in the same cobalt as the live row would be the card
           * inviting a press that does nothing. They go muted and drop their done-when line; the
           * `ask` stays visible, because seeing what is coming is the point of substeps.
           * Computed off the SNAPSHOT's per-entry verdicts, the same bits the runtime latched,
           * so the card cannot disagree with the grading about which row is live. */
          var ordBlock = -1;
          if (st.accs_ordered) {
            for (var ob = 0; ob < st.accs.length; ob++) {
              if (!((ck.accs && ck.accs[ob]) || {}).met) { ordBlock = ob; break; }
            }
          }
          /* A HEAD'S NOTE AND SPEED LINE DRAW AFTER ITS `cont` CHECK-OFFS, NOT BETWEEN THEM (layman
           * pass 2, 2026-09-24, #653). Drawn inside the head row, they put "✓ PRIMARY PRESSURE 2200
           * to 2270 psi" (step 1's second check-off) BELOW the note and the "Suggested time warp"
           * line, where the reviewer read it as another instruction rather than the second half of
           * the first one's done-when. So a head with a visible `cont` row after it holds its note
           * and speed back (`pendTail`) and they are flushed, in a `.ckl-crit-tail` wearing the
           * head's own state classes, once the last of its `cont` rows has drawn. A head with no
           * `cont` row draws exactly as before. */
          var pendTail = '';
          for (var ai = 0; ai < st.accs.length; ai++) {
            var en = st.accs[ai], av = (ck.accs && ck.accs[ai]) || {};
            /* the finished leg's kept last step: the instructor has already cleared its per-entry state at completion, so every row
             * would read 'not met'. The step IS complete -- draw each row met (#825). */
            if (lastShown) av = { met: true };
            /* `hidden: true` — a cmd-kind entry the replay needs (it is how the harness presses
             * the button) whose twin predicate entry already draws the lamp; drawing both put
             * "spray" on the card twice (#660 item 6). Still graded; just not printed. */
            if (en.hidden) continue;
            if (pendTail && !en.cont) { h += pendTail; pendTail = ''; }
            var enTxt = en.label ? en.label : (en.p ? fmtPredicate(en) + modeLiveNote(en, s) : mesc(en.cmd || ''));
            var tag = '';
            if (!en.cont) { tag = visN > 1 ? ((i + 1) + String.fromCharCode(97 + visSeen)) : ''; visSeen++; }
            var ordWait = !lastShown && st.accs_ordered && ordBlock >= 0 && ai > ordBlock;
            /* THE SUBSTEP'S OWN NOTE AND SPEED, ON ITS HEAD ENTRY (the walkthrough-step-format
             * project — the owner's per-substep Note + "Suggested time warp" line). Neither is
             * drawn on a `cont` row: it is the same substep as its head, so the head already
             * carries them. NO EXPLICIT COLOUR on either div — they inherit whatever this row's
             * own state set (cobalt live, --running met, --muted `ckl-crit-wait`), the same "one
             * treatment, not two" idiom `ckl-crit-wait` already uses for the ask text, so a
             * substep the sequencer has not reached yet reads as coming, quietly, rather than
             * being hidden outright (#756's principle) or needing a second waiting-state style. */
            var subNote = (!en.cont && en.note) ? mesc(en.note) : '';
            /* `speed_text` carries its OWN trailing punctuation (same trust as `wait_hint`'s
             * authored string, above) — only the bare-rung fallback gets one appended here, so an
             * authored sentence is never printed with a mechanically doubled full stop. */
            var subSpeed = '';
            if (!en.cont) {
              if (en.speed_text) subSpeed = mesc(en.speed_text);
              else if (+en.wait_speed > 0) subSpeed = cklSnapRung(+en.wait_speed).speed + '×.';
            }
            var hasCont = false;
            if (!en.cont) {
              for (var cj = ai + 1; cj < st.accs.length && (st.accs[cj].cont || st.accs[cj].hidden); cj++) {
                if (st.accs[cj].cont && !st.accs[cj].hidden) { hasCont = true; break; }
              }
            }
            /* SPEED BEFORE NOTE (2026-09-25): the step format puts "Suggested time warp" first and
             * "A Note follows the warp it belongs to" (the step file's header). Order only. */
            if (hasCont && (subNote || subSpeed)) {
              pendTail = '<div class="ckl-crit-tail' + (av.met ? ' ckl-crit-met' : '') +
                (ordWait ? ' ckl-crit-wait' : '') + '">' +
                (subSpeed ? '<div class="ckl-crit-speed">Suggested time warp: ' + subSpeed + '</div>' : '') +
                (subNote ? '<div class="ckl-crit-note">' + subNote + '</div>' : '') +
                '</div>';
            }
            var beatNow = active && cklBeatRow(ck) === ai;   // `beat_s`: this row is the event on screen
            h += '<div class="ckl-crit' + (av.met ? ' ckl-crit-met' : '') +
              (ordWait ? ' ckl-crit-wait' : '') + (beatNow ? ' ckl-crit-now' : '') + '">' +
              (beatNow ? '<span class="ckl-now">now</span>' : '') +
              (tag ? '<span class="ckl-crit-n">' + tag + '</span>' : '') +
              /* mesc UNCONDITIONALLY (#670 operator pass, S-5): since OPSYM prints a strict
               * '<' / '>' rather than ≤ / ≥, fmtPredicate's output carries MARKUP characters
               * and an unescaped insert would swallow the rest of the line as a tag. */
              (av.met ? (av.overtaken ? '↳ ' : '✓ ') : ordWait ? '· ' : '○ ') + mesc((beatNow && en.say) || cklAskText(en, av) || enTxt) +   /* overtaken: never a plain tick; `say` is the row's caption while its beat holds */
              /* BOTH THE ASK AND THE DONE-WHEN, when the entry carries an instruction: the
               * player needs to know what to do AND what the sim is waiting for. Quieter, on
               * its own line, so the imperative is what the eye lands on. Not on a row that is
               * still waiting its turn (#756) — a done-when for a row nothing is grading yet. */
              /* #819 (OWNER RULING 2026-10-02: "check the step off not the subtext"): the done-when
               * line under an ask is no longer drawn; the tick attaches to the ask itself. */
              (subSpeed && !hasCont ? '<div class="ckl-crit-speed">Suggested time warp: ' + subSpeed + '</div>' : '') +
              (subNote && !hasCont ? '<div class="ckl-crit-note">' + subNote + '</div>' : '') +
              /* A ROW TICKED BY A SIBLING SAYS SO (`implied_by`, #749 follow-up, OWNER RULING
               * 2026-09-18). Without this the card draws "INTER RANGE reads 1.0e-7 A or more
               * ✓" beside a tile bottomed out at 1.0e-11 — a tick standing for a reading the
               * board never showed, which is the #757 class. The sentence names the row that
               * DID answer, derived from the entry's own `implied_by` and that row's letter, so
               * a re-worded or re-ordered step cannot leave a stale one behind. Drawn only when
               * the runtime actually latched it that way: `implied` is a snapshot verdict, not
               * a re-derivation here. */
              (av.overtaken ? '<div class="ckl-crit-when">' + mesc(cklOvertakenSay(en)) + '</div>' : '') +
              (av.implied ? '<div class="ckl-crit-when">Covered by ' +
                 mesc(impliedSay(st, en, i + 1)) + ' — not checked on its own.</div>' : '') +
              /* A ROW STOOD DOWN BY THE PLAYER'S OWN CASUALTY SAYS SO, AND SAYING SO IS THE
               * CONDITION THE RULING ATTACHED TO IT (#773/#788, OWNER RULING 2026-09-19:
               * "A"). The step advances with this row unverified, which is only acceptable
               * because the player broke the gauge on purpose — so the card names the
               * failure they injected and states plainly that nothing checked this. A silent
               * advance is the failure mode. The name comes from the runtime's own verdict
               * (`voided` carries the casualty's display string), never re-derived here. */
              (av.voided ? '<div class="ckl-crit-when">Not verified — you injected ' +
                 mesc(av.voided) + ', and this reading comes off that gauge.</div>' : '') +
              /* A `below_1m` ROW WITH NO PREDICTION TO GRADE AGAINST SAYS SO (2026-09-24, pwr_startup
               * 9a). The 1/M plot prints no prediction (too few points, a Clear, a rewind past the
               * last point), so the "3 short" half cannot be checked and the row ticks on the rods
               * being still alone — rather than stranding a player who never plotted. `no_1m` is
               * the runtime's verdict, never re-derived here. */
              (!ordWait ? cklProgLine(en, av) : '') +
              (av.no_1m ? '<div class="ckl-crit-when">The 1/M plot shows no prediction, so this ticks ' +
                 'once the rods have been still a plant-minute.</div>' : '') +
              /* ...AND ONE PAST THE MARK SAYS WHERE THE MARK IS (quality pass, 2026-09-24). Measured in
               * headless Edge, seed 42, prediction 211: a stop at 209 or 211 never ticks, and the
               * card said only "It ticks after the rods have been still for a plant-minute" -- true
               * of 208, silent on why 209 waits for ever (9b is blocked behind it, so the leg sits
               * until power overtakes the step). Drawn only once CONTROL ROD POSITION is already
               * past prediction-minus-N, so the player still reads the prediction and does the
               * subtraction on the way out; `pred_1m` and `obs` are the runtime's, not re-derived. */
              (!av.met && !ordWait && en.below_1m != null && av.pred_1m != null && typeof av.obs === 'number' &&
               av.obs > av.pred_1m - en.below_1m
                ? '<div class="ckl-crit-when">Past the mark: the 1/M plot predicts step ' + av.pred_1m +
                  ', so this ticks with CONTROL ROD POSITION at ' + (av.pred_1m - en.below_1m) +
                  ' or below. It reads ' + av.obs + '.</div>' : '') +
              '</div>';
          }
          if (pendTail) { h += pendTail; pendTail = ''; }
          /* ONE TIME WARP FOR THE WHOLE STEP (2026-09-25, the step format: "Suggested time warp
           * appears once per step, or under a substep only when the substeps differ"). A step whose
           * substeps share a rung authors it ONCE, on the step: `wait_speed` is the clock (a head
           * without its own `wait_speed` falls back to it in `cklRungFor`) and `speed_text` opts
           * in to this line — a string verbatim, or `true` for the snapped rung as "N×.". Opt-in,
           * so a leg that never authored the field draws exactly what it did. Drawn once, after
           * every substep row and before the step's Note, which is where the format puts it. */
          if (st.speed_text) {
            var stSpeed = typeof st.speed_text === 'string' ? mesc(st.speed_text)
              : (+st.wait_speed > 0 ? cklSnapRung(+st.wait_speed).speed + '×.' : '');
            if (stSpeed) h += '<div class="ckl-crit-speed ckl-step-speed">Suggested time warp: ' + stSpeed + '</div>';
          }
          /* A PRESS THAT LANDED OUT OF TURN GETS A REASON ON THE CARD (#759, OWNER RULING
           * 2026-09-15: "Fix the text AND say why"). The sim ACCEPTS the press — measured, the
           * 1/M plot took three real points at 501 counts per second against a 700 target — and
           * the walkthrough silently declines to count it, so the player is told two things at
           * once and neither of them out loud.
           *
           * DERIVED FROM THE BLOCKING ROW, never authored per step: the runtime reports which
           * `accs` index is holding the sequence (`out_of_turn.blocked_by`) and this reads that
           * row's own `ask` — or its done-when when it carries none — so a step whose wording
           * changes cannot leave a stale sentence behind, and every ordered step gets the
           * behaviour without an author touching it. The letter is recomputed over VISIBLE
           * entries for the same reason the row tags are (a hidden cmd twin must not consume
           * one), and is dropped when the blocker is itself hidden. */
          var oot = ck.out_of_turn;
          var bEn = oot ? st.accs[oot.blocked_by] : null;
          if (bEn) {
            var bTag = '';
            if (visN > 1 && !bEn.hidden && !bEn.cont) {
              var bSeen = 0;
              for (var bi = 0; bi < oot.blocked_by; bi++) if (!st.accs[bi].hidden && !st.accs[bi].cont) bSeen++;
              bTag = (i + 1) + String.fromCharCode(97 + bSeen);
            }
            var bTxt = bEn.ask || (bEn.label ? bEn.label
              : (bEn.p ? fmtPredicate(bEn) + modeLiveNote(bEn, s) : String(bEn.cmd || '')));
            h += '<div class="ckl-oot">Not yet — ' +
              (bTag ? mesc(bTag) + ' comes first: ' : 'this comes first: ') + mesc(bTxt) + '</div>';
          }
        } else if (st.acc) {
          h += '<div class="ckl-crit' + ((ck.acc_met || lastShown) ? ' ckl-crit-met' : '') + '">' +
            ((ck.acc_met || lastShown) ? '✓ ' : '○ ') + 'When ' + mesc(fmtPredicate(st.acc) + modeLiveNote(st.acc, s)) +
            /* THE SOLE-ROW VOID (#773/#788) — the case the ruling accepted WITH THIS
             * SENTENCE AS THE CONDITION. There is no sibling here, so the step completes
             * with nothing at all asserting it; the card must not let that pass unsaid. */
            (ck.acc_voided ? '<div class="ckl-crit-when">Not verified — you injected ' +
               mesc(ck.acc_voided) + ', and this reading comes off that gauge. ' +
               'The step was checked off without it.</div>' : '') + '</div>';
        }
        /* The same for the step’s `saw` latch, which is graded but never printed as a row
         * of its own — without this the player sees no reason at all for the advance. */
        if (ck.saw_voided) {
          h += '<div class="ckl-crit"><div class="ckl-crit-when">Not verified — you injected ' +
            mesc(ck.saw_voided) + ', and what this step had to see comes off that gauge.</div></div>';
        }
        var isObs = st.control && /^\(observe/i.test(st.control);
        if (isObs) {
          if (st.target) h += '<div class="ckl-sub ckl-use">Watch for: ' + mesc(st.target) + '</div>';
        }
        /* THE "Use <control>: <target>" RUNG IS NOT DRAWN *(OWNER RULING, 2026-09-14/15, on
         * options put as "delete `control` from the steps / hide it in the renderer / leave it":
         * selected "Hide it in the renderer")*.
         *
         * `Blueprint/WALKTHROUGH_STEPS_OWNER.md` is the authority for step text and it carries
         * that rung on exactly ONE of the nineteen steps that declare a `control`. The rung is
         * therefore the renderer's addition, not the author's, and it is the renderer that stops.
         *
         * `control` AND `target` STAY ON EVERY STEP, and deleting them is the thing not to do:
         * `control` is `verify_manual_follow`'s coverage key through `STEP_UI` (it reads the
         * MANUAL card's `.m-pill`, rendered at renderManual below — untouched by this), so
         * dropping it would take 18 steps out of that browser gate while looking like a tidy-up.
         *
         * ⚠ THIS SUPERSEDES THE #598 item 13 RULING OF 2026-09-02 ("the active step card must
         * carry the CONTROL outside the Details fold"), which was made when the card had been
         * collapsed to the instruction alone and 59 % of steps named no control in their text.
         * `verify_flags_ui`'s check for that line is re-authored in the same change to assert the
         * rung is ABSENT, and INJECTION-PROVEN: restoring the deleted branch reddens it naming
         * the line it drew. Its first cut did NOT — it read whichever walkthrough the picker
         * started, which opens on an observe step, and `.ckl-use` renders only under the active
         * step; so it now starts one whose first step carries a control. The `isObs` branch above is deliberately untouched: the ruling names the
         * "Use …" rung, and an observation step's "Watch for:" is the only statement of what it
         * is asking the player to look at. */
        /* HOW LONG THIS STEP TAKES, ON THE FACE OF THE CARD *(OWNER, 2026-09-03, #619 item 8:
         * "Add estimated plant time to compeltion for steps with waiting that could take more
         * than a few minutes at 1x. add suggestion to time warp for those steps.")*.
         *
         * DERIVED FROM `hold`, NOT AUTHORED. Every step already carries the dwell the replay
         * gives it, so the estimate cannot drift from what the harness proves the step needs —
         * and 34 of the pool's 88 pwr2 steps qualify (re-measured 2026-09-11, #686; was "24 of
         * the 61" when this comment was written — the pool has grown twice since, #670/#693/
         * #692) without a word of new authoring. An authored number beside a `hold` would be the
         * same fact written twice, which is how the 705 ppm in the ascension came to disagree
         * with the plant.
         *
         * ⚠ IT IS THE REPLAY'S DWELL, WHICH IS AN UPPER BOUND, NOT A PROMISE. The harness waits
         * `hold` seconds; a player who drives the plant harder gets there sooner, and one who
         * dawdles does not. Hence "about", and hence no attempt to count down.
         *
         * ALWAYS VISIBLE on the active step, unlike the rest of the detail block: the whole
         * point is to tell someone to reach for the speed control BEFORE they sit and watch a
         * 90-minute ride at 1x. The authored `wait_hint` rides with it when there is one (it
         * carries the real warnings — the accumulator window is the one that matters), and is
         * then suppressed from the collapsed detail so it is not printed twice. */
        var holdS = +st.hold || 0;
        /* `wait_hint: false` SUPPRESSES the generated line (#653 S9, layman playtest 2026-09-07):
         * the startup's criticality steps carry 240-900 s dwells, so the hint offered 60x, and
         * at 60x the reactor went 0 -> 12 % between two glances. A step may author the hint away. */
        if (holdS >= 180 && st.wait_hint !== false && !lastShown && !ck.act_hold) {   /* the held line below says why the clock stopped */   /* a finished step has nothing left to wait for (#825) */
          /* `hold` IS THE REPLAY'S DWELL, NOT A MEASUREMENT OF THE PLAYER'S STEP (#670 operator
           * pass 2, S-1). It is how long `procedures_harness` sits on the step so the plant has
           * settled before the next command, and it has been printed to the player as "About N
           * plant-minutes" since #628. On the TMI-2 leg, measured full-stack on two routes
           * (advance the instant each acceptance is met, and again holding step 10 to the
           * steam-generator level the reviewer carried), step 14's cue is met in 3.1 plant-minutes
           * against a printed 62 — while an operator playing it live took 175. The number is not
           * an estimate of anything; it is a gate fixture wearing a prediction's clothes. */
          /* AND WHICH RUNG TO REACH FOR *(OWNER, 2026-09-04, #628: "Add a suggested time warp
           * value for the long term waiting steps.")*. "Use time acceleration" left the player
           * to work out how much, and the answer is not obvious: the ladder is 1/5/10/60/600/
           * 3600 and the right rung spans four of those across the 34 pwr2 steps that qualify.
           * RD.CklSpeedHint picks it off the ladder itself, so this can never name a button that
           * is not there. */
          /* SINCE #796 THE WALKTHROUGH PRESSES IT — the line reports what the clock is doing
           * ("fast-forwarding at 600×") and falls back to the instruction only when the player
           * has taken the bar back, which is the one case where there is still something to
           * press. Same formatter as `#warpInfo` (`cklWaitAdvice`), which is what #686 made
           * these two lines share; the rung is named in every form. */
          /* THE WARP EXPLANATION CLAUSE IS GONE (#686, OWNER RULING 2026-09-10): it pointed at
           * "the line under the speed bar", which is exactly the paragraph #686 replaces — a
           * sentence that would have dangled the moment that paragraph did. This shrinks to the
           * span, the rung, and any step-authored `wait_hint` string (a different, per-step
           * fact — the accumulator-window caution, a pressure-swing note — not the boilerplate
           * that was removed). */
          /* The rung keeps its <b>: the sentence is built as text by the shared formatter, so the
           * emphasis is put back on the one token the eye is hunting for, once. */
          var rungTxt = (cklRungFor(st, ck) || RD.CklSpeedHint(holdS)).speed + '×';
          h += '<div class="ckl-sub ckl-wait">⏩ ' +
            mesc(cklWaitAdvice(s, { ck: ck, pr: pr, st: st }, false)).replace(rungTxt, '<b>' + rungTxt + '</b>') +
            (typeof cklRouteField(st, ck, 'wait_hint') === 'string' ? ' ' + mesc(cklRouteField(st, ck, 'wait_hint')) : '') + '</div>';
          waitLineShown = true;
        }
        /* ACKNOWLEDGE *(OWNER, 2026-09-03, #619 item 4: "add an acknowledge button to the step.,
         * this button should flash green so the user knows thats the control that needs to be
         * pressed to progres.")*. Drawn only when the instructor says this step is satisfied and
         * holding — `awaiting_ack`, which it sets only for steps that author no operator action.
         *
         * It reuses `data-ckl-check`, the handler that survived the button's removal in August
         * (the command outlived the control), so nothing new is wired: the press is the same
         * `checklist_check` the harness issues.
         *
         * It is the LAST thing in the active block on purpose — below the acceptance lines that
         * have just gone green, so the eye goes criterion → met → press. (It used to be
         * described as "directly above the step text it belongs to"; #628 moved the step text
         * to the head of the card, so the button is now the foot of the block rather than the
         * hinge between two. The reading order it was placed for is unchanged.)
         *
         * SINCE #687 item 3 IT IS ALSO BELOW THE `why` *(OWNER, 2026-09-09: "The walkthrough
         * rewind step and continue buttons should be under the text not above the why text.")*.
         * It is BUILT here, beside the criteria it reads from, and APPENDED after the detail
         * block below — so the row leaves `.ckl-act` and becomes the last thing in the step. The
         * active step's details are force-open (#660), so nothing can land it under a collapsed
         * stub. */
        /* REWIND + CONTINUE, ON EVERY STEP *(OWNER, 2026-09-08, #660 items 17-18)*. Continue is
         * always drawn and lights (`ready`) when the instructor reports the step satisfied —
         * every step waits for it now, not only the observations. Rewind takes plant and
         * walkthrough back one step: two checkpoints back, because the newest is the start of
         * THIS step (laid on the last Continue). Disabled on the first step — and disabled
         * whenever the step's start checkpoint is NOT on the rewind ring (`rewind_ready`, #660
         * items 17-18): a loaded save restores the walkthrough's progress but clears the ring,
         * which used to leave the button lit over a command the service refuses. */
        var wtRw = ck.step_index > 0 && ck.rewind_ready;
        ackRow = '<div class="ckl-ack-row">' +
          '<button class="btn wt-rewind" data-wt-rewind="1"' + (wtRw ? '' : ' disabled') +
            ' title="' + (wtRw
              ? 'Back one step — the plant and the walkthrough return to the start of the previous step'
              : ck.step_index > 0
                ? 'Rewind is not available here — this step\'s saved plant state is not in memory (loading a saved game clears it)'
                : 'This is the first step — there is nothing to go back to') +
            '">⏪ Rewind step</button>' +
          (ck.complete ? '' :   /* the finished leg's last step keeps Rewind (go back a step) but has nothing to continue to (#825) */
            '<button class="btn ckl-ack wt-continue' + (ck.awaiting_ack ? ' ready' : '') + '" data-ckl-check="' + i + '"' +
              (ck.awaiting_ack ? '' : ' disabled') + '>Continue ▶</button>') +
          (ck.awaiting_ack ? '<span class="ckl-ack-note">Step done — press Continue.</span>' : '') +
          /* the "more above" cue (#818): drawn always, shown by CSS only while #cklLog has text
           * hidden behind this pinned row (`.ckl-more`, set by cklMoreCue) */
          '<span class="ckl-more-cue" aria-hidden="true">▾ scroll for more</span>' + '</div>';
        h += '</div>';
      }
      var det = '';
      var stNoteR = cklRouteField(st, ck, 'note'), stHintR = cklRouteField(st, ck, 'wait_hint');   // route-true (#670)
      if (stNoteR) det += '<div class="ckl-sub muted ckl-step-note">' + mesc(stNoteR) + '</div>';
      if (stHintR && !waitLineShown) {
        det += '<div class="ckl-sub ckl-wait">⏩ ' + mesc(stHintR === true
          ? 'This takes a while in plant time — use time acceleration (the speed control, top bar).'
          : stHintR) + '</div>';
      }
      /* #819 (2026-10-03): restored after 8052485b removed it — OWNER: "Where did the background boxes go? I didn't want to lose those." */
      /* THE DETAILS PARAGRAPH IS LABELLED, SO IT READS AS EXTRA (#692 item 3, from the owner's
       * 2026-09-09 sheet §B — he asked for it "presented as extra learning material rather than
       * part of the step", and suggested a labelled bubble).
       *
       * It had no label at all. Since #660 item 3 the active step's details are ALWAYS OPEN, so
       * the `why` arrives as an unheaded grey paragraph hanging under the instruction with
       * nothing saying it is optional — the same visual weight as the `note`, which carries
       * contingencies the player does have to act on. A label is what separates "read this to
       * act" from "read this to understand".
       *
       * IT IS "Background", FULL STOP *(OWNER, 2026-09-20, #796 item 2: "Remove '-Not an Action'
       * from every background title from every walkthrough step.")*. This SUPERSEDES the label he
       * chose on 2026-09-13 ("Info-box label - a", over "Why this step - background, not an
       * action"), which settled his instruction of that day: "I also want to make the
       * informational text block more obvious that it's not a work step but just there for
       * education. Put it in its own box, move it slightly away from the work steps and label it
       * so it's obvious what it is."
       *
       * THE BOX IS WHAT CARRIES THE NEGATIVE NOW, AND IT ALREADY DID. The old argument for the
       * clause was that the legend should state the negative as well as the category, because a
       * question-shaped label ("Why this step") leaves a player scanning for what to press to read
       * the block before learning it is not for them. But the 2026-09-13 instruction was answered
       * by THREE things at once — its own box, set apart from the action rows, AND a legend — and
       * the two reviewers who met the result both reported the block as unambiguous background.
       * With the box doing that work the clause was a negation restating what the layout says, on
       * every step, in a 10 px legend that has to stay short.
       *
       * THE GUIDE STILL CALLS THE FIELD "why" and F2 still governs what goes in it — this is the
       * LEGEND the player reads, not a rename of the authoring key.
       *
       * The legend borrows `.ckl-story-l > span`'s idiom — small, upper case, muted — because
       * the story block is the OTHER always-drawn supplementary field on this card, and two
       * supplementary blocks that look like two different kinds of thing is the confusion this
       * is fixing. */
      /* ALWAYS OPEN, NEVER A FOLD *(OWNER RULING, 2026-10-02, #819: asked "(a) keep the fold /
       * (b) revert to Background always open", replied "B"; and 2026-10-01: "we dont need to hide
       * the background. we just need to clean up the steps and subtext to be more streamlined and
       * concise.")*. #818 package C made this a <details> closed on arrival; the answer to unread
       * subtext is SHORTER subtext (#819), not hidden subtext. Do not re-fold it. */
      if (st.why && cklWhyFolded(pr, st)) {
        /* `why_fold` (opt-in, see the field block): the ruling above stands for every step that does not author it */
        var whyOpen = cklWhyOpenKey === pr.id + '#' + i;
        det += '<div class="ckl-why ckl-why-fold' + (whyOpen ? ' ckl-why-open' : '') + '">' +
          '<button type="button" class="ckl-why-tog" data-ckl-whyfold="' + i + '" aria-expanded="' + (whyOpen ? 'true' : 'false') + '">' +
          '<i aria-hidden="true"></i>Background</button>' +
          (whyOpen ? '<div class="ckl-why-body">' + mesc(st.why) + '</div>' : '') + '</div>';
      } else if (st.why) {
        det += '<div class="ckl-why"><span class="ckl-why-lbl">Background</span>' +
          mesc(st.why) + '</div>';
      }
      if (active && Array.isArray(st.pair)) h += '<div class="ckl-pair" data-ckl-pair="1" hidden></div>';   // filled in place by cklPairPanel
      if (det) {
        /* THE ACTIVE STEP'S DETAILS ARE ALWAYS OPEN *(OWNER, 2026-09-08, #660: "The current step
         * should have the why section automatically open.")*. The "other steps keep the toggle"
         * half is gone with #737: no other step is drawn, so `active` was the only term that
         * could ever decide this. Kept as an explicit `if` rather than folded away because the
         * loop above may one day draw more than the active step again, and that is exactly the
         * condition under which a fold has to come back. */
        if (active) h += det;
      }
      /* #687 item 3: Rewind step + Continue, LAST — under the instruction, the criteria and the
       * labelled `why`, which is where the owner asked for them. Built in the active block above
       * (it reads `awaiting_ack` / `rewind_ready` beside the lamps those flags light). */
      /* `ahead` — WHAT THE NEXT CONTINUE LETS HAPPEN *(OWNER, 2026-11-12: "It should explain events before
       * they happen")*. The last thing above the Continue row, so it is read with the button; not drawn
       * on a finished leg's kept last step, which has nothing ahead of it. */
      if (active && st.ahead && !lastShown) h += '<div class="ckl-ahead"><span>' + mesc(st.ahead_label || 'What happens next') + '</span>' + mesc(st.ahead) + '</div>';
      /* `act_pause_s` -- THE CLOCK IS HELD FOR A PRESS (owner, 2026-11-13, item 10). One line, directly
       * above the Continue row: what stopped, and the press that starts it again (the row's own `ask`). */
      if (active && ck.act_hold && !ck.complete) {
        var ahRow = (st.accs && ck.act_hold_row >= 0) ? st.accs[ck.act_hold_row] : null;
        h += '<div class="ckl-held" role="status"><i aria-hidden="true"></i><span>The clock is stopped until you ' +
          (ahRow && ahRow.ask ? 'do this: ' + mesc(ahRow.ask) : 'make this step\'s press.') + '</span></div>';
      }
      h += ackRow;
      h += '</div></div>';
    }
    if (ck.complete) {
      noteLegComplete(ck.procedure_id);   // #816 — the Main Menu's "Next up" reads rd_progress
      /* #715 — `pr.outcome` is an AUTHORED plant-state claim ("stable near 15 %, 15 MWe"),
       * and the checklist's own steps can be satisfied for free (a scram, in the leg this
       * was filed for). `outcome_verified` is the server's re-grade of the leg's optional
       * `outcome_guard` against the LIVE plant (instructor_layer.js `_gradeOutcomeGuard`) —
       * `false` only when a guard is authored AND fails; `null`/`true` draw the claim as
       * before, so every leg without one is unaffected. */
      var outcomeOk = ck.outcome_verified !== false;
      /* `ideas` — the leg's key ideas, numbered, above the recap that expands them. Titles, not a
       * plant-state claim, so they are drawn whether or not the outcome guard holds. */
      if (pr.ideas && pr.ideas.length) {
        var NWORD = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
        h += '<div class="ckl-ideas"><div class="ckl-ideas-h">The ' + (NWORD[pr.ideas.length] || pr.ideas.length) + ' key ideas</div><ol>' +
          pr.ideas.map(function (t) { return '<li>' + mesc(t) + '</li>'; }).join('') + '</ol></div>';
      }
      var outTxt = cklRouteField(pr, ck, 'outcome');   // the recap of the route this run took (#670)
      /* the recap; titled by `.ckl-complete-head` above the kept step (#825 S-3). On a failed guard the recap's claim is
       * withheld here and the warning is the head line's (critic L-4). */
      if (outTxt && outcomeOk) h += '<div class="ckl-complete"><div class="m-note' + (outTxt.indexOf('\n') >= 0 ? ' m-note-list' : '') + '">' + mesc(outTxt) + '</div></div>';   /* a multi-line recap reads as a left-aligned list (quality pass 2026-10-14) */
      /* the scroll cue for the recap itself: the one on the kept step's pinned row scrolls away with the step (layman pass 2026-12-10, S-7) */
      h += '<div class="ckl-end-cue" aria-hidden="true">▾ scroll for more</div>';
    }
    h += '</div>';
    // Chain handoff (#244, the Mode 5 → full power → Mode 5 round trip): a finished leg
    // offers the next one by name, so the whole evolution is guided end to end.
    var nextPr = nextLegFor(pr, ck.complete);
    /* a finished leg can offer TWO ways on (#932: hold full power, or straight to the rampdown) */
    var altPr = nextLegFor(pr && { next: pr.next_alt }, ck.complete);
    /* THE BUTTON ROW IS RENDERED OUTSIDE THIS CARD (#687 item 2, OWNER 2026-09-09: "Put 'End
     * Walkthrough' at the very bottom of the space"). It used to be appended to `h` and so ended
     * up the last child of `#cklRun` — which is only the FIRST child of `.instr-body`, with
     * `#instrPrev` and `#instrLog` below it. "Last in its card" was not "the bottom of the
     * space", and the transcript sat under the button that ends the run.
     *
     * `#cklBtns` (shell.html) is the last child of `.instr-body`, and what pins it to the panel
     * floor is `.instr-log`'s `flex: 1 1 0` above it taking all the free space in that column —
     * NOT the `margin-top: auto` this comment used to credit, which measures inert (shell.css has
     * the four-viewport measurement). Both buttons are delegated at `document.body`
     * (`data-ckl-start` / `data-ckl-stop`), so
     * moving the row out of the card changes nothing about the wiring — the same reason the
     * launcher could live in two places since #443. */
    var btnsEl = $('cklBtns');
    if (btnsEl) {
      var bh = (nextPr ? '<button class="btn ckl-next" data-ckl-start="' + mesc(nextPr.id) + '">Next: ' +
                         mesc(legName(ui.engineKey, nextPr)) + ' ▸</button>' : '') +
        (altPr ? '<button class="btn ckl-next" data-ckl-start="' + mesc(altPr.id) + '">' + (nextPr ? 'Or: ' : 'Next: ') +
                         mesc(legName(ui.engineKey, altPr)) + ' ▸</button>' : '') +
        '<button class="btn" data-ckl-stop="1">' + (ck.complete ? 'Close' : 'End walkthrough') + '</button>';
      if (btnsEl.innerHTML !== bh) btnsEl.innerHTML = bh;   /* `hidden` is set once, above */
    }
    /* KEEP THE READER'S PLACE ACROSS THE REBUILD (#605, owner playtest 2026-09-02: "The
     * checklist keeps auto scrolling. Happens when fast forwarding. To the top then back down.
     * When mouse over it, it keeps jumping up to the top making it unusable.").
     *
     * `cur.innerHTML = h` REPLACES the log element, and a new element starts at scrollTop 0.
     * The tail below then pulled the active step back into view — which IS the reported
     * "to the top then back down", once per render. Under time acceleration that is most
     * broadcasts, because the render key carries `ck.acc_met`, the per-entry `accs` flags and
     * the ROUNDED precondition observations, all of which move while the plant does.
     * Read the position BEFORE the rebuild; it is restored immediately after. */
    var prevLog = cklScroller();
    var prevTop = prevLog ? prevLog.scrollTop : 0;
    cur.innerHTML = h;
    /* `why_fold`: the rebuild replaced the disclosure the keyboard was on; put focus back on the new one
     * (here, not in the click handler: the card is rebuilt on the paint after it) */
    if (cklWhyFocus) { cklWhyFocus = false; var wfB = cur.querySelector('[data-ckl-whyfold]'); if (wfB) wfB.focus(); }
    cklPairPanel(s, ck, pr);
    // Persistent highlight for the up-next step (#244 item 5) — applied on every key
    // change so it survives step advances and hover churn; cleared when the run ends.
    var actSt = !ck.complete && pr.steps[ck.step_index] ? pr.steps[ck.step_index] : null;
    /* THE STEP KEY IS WHAT SCOPES THE "already pressed" SET (#755 item 19) — procedure plus step
     * index, so advancing a step, rewinding, or starting another leg all drop it and the next
     * step's controls pulse again from scratch. */
    var actPress = actSt ? stepHlLabels(actSt, ck) : null;
    /* …AND BY THE SUBSTEP WHOSE LISTS ARE LIT (#809 quality pass): cooldown 4b/4c/4d each ask for
     * a new DUMP SETPOINT press, and a step-wide key left the box steady after the first. */
    var subHl = actSt ? cklSubstepHl(actSt, ck) : null;
    applyCklStepGlow(actPress, actSt ? (pr.id + '#' + ck.step_index + (subHl ? '/' + subHl.head : '')) : null);
    applyCklWatchGlow(actSt ? stepWatchLabels(actSt, ck) : null, actPress);   /* #685; per substep + roles (#809) */
    /* Which substep's lists are lit (-1 = the step's own, -2 = every row met: pulse nothing), for
     * `verify_e2e_ui` to recompute them. */
    var actEl = actSt ? cur.querySelector('.ckl-step[data-ckl-step]') : null;
    if (actEl) actEl.setAttribute('data-ckl-hl-head', subHl ? subHl.head : -1);
    /* …and WHICH LEG this panel was drawn for. The step index alone is not an identity: two legs
     * share every index, and a gate that proves "the glow pass for step N has run" off the index
     * reads the PREVIOUS leg's panel until the next broadcast lands (verify_e2e_ui #685, 2026-09-28:
     * startup 17 was counted against heatup 17's three rings). */
    if (actEl) actEl.setAttribute('data-ckl-proc', pr.id);
    applyCklSpeedGlow(s, ck, actSt);                            /* #735 — #724 item 2; #796 */
    // Step hover → glow the controls/indications the step names (its `hl` list) on
    // the plant display, reusing the Instructor highlight vocabulary (revealControl).
    Array.prototype.forEach.call(cur.querySelectorAll('.ckl-step'), function (el) {
      var idx2 = +el.getAttribute('data-ckl-step');
      var st2 = pr.steps[idx2];
      /* HOVER IS ONE TREATMENT FOR BOTH LISTS (#685). The hover preview answers "where is
       * this step pointing", which is the same question for a control and for a gauge; the
       * press/watch DISTINCTION is drawn on the ACTIVE step, where it is standing rather than
       * transient and where the player is about to act on it. */
      var labs = st2 && (stepHlLabels(st2) || []).concat(stepWatchLabels(st2) || []);
      if (!labs || !labs.length) return;
      /* Current step already pulses via .ckl-step-glow; hovering it must not add the
       * hover class, and hovering a NON-current step must not pulse (#607 item 3). */
      var isActive = !ck.complete && idx2 === ck.step_index;
      el.addEventListener('mouseenter', function () { if (!isActive) glowLabels(labs); });
      el.addEventListener('mouseleave', clearHoverGlow);
    });
    var log = cklScroller();
    if (log) {
      cklAutoScroll = true;                          /* our own writes must not arm userScrolled */
      log.scrollTop = prevTop;                       /* the rebuild is invisible to the reader */
      cklMoreCue(log);
      /* THE AUTO-SCROLL YIELDS TO A READER WHO HAS SCROLLED AWAY (#612, owner playtest
       * 2026-09-03: "the checklist scroll window keeps bouncing to the top and back to the step.
       * This makes it impossible to read the steps").
       *
       * #605 stopped the scroll happening on every REPAINT and suppressed it while the pointer
       * was inside the log. Both were right and neither covers the reported case: the scroll
       * still fires on every step ADVANCE, and a player reading ahead has their mouse on the
       * BOARD — that is where the controls are — so the hover guard never engages. Each time a
       * step ticked off, the view was yanked from wherever they were reading back to the active
       * step, which is near the top early in a checklist. That is the whole report.
       *
       * So the flag is what the reader DID, not where the pointer is: once they scroll the log
       * themselves, the checklist stops moving it until they come back to the active step. */
      if (!log.__cklScrollBound) {
        log.__cklScrollBound = true;
        log.addEventListener('scroll', function () {
          cklMoreCue(log);                           /* #818: before the early return, every scroll */
          if (cklAutoScroll) return;                 /* our write, not theirs */
          var act = cklActiveRow(log);
          if (!act) { cklState.userScrolled = true; return; }
          /* Back at the active step = back in step with the checklist; let it drive again. */
          var top = act.offsetTop - log.offsetTop;
          /* A step TALLER than the log can never be wholly on screen, so for one of those "at the
           * active step" means the view lies inside it (#653 pass 3: the full-visibility test
           * alone read every scroll of step 9 — the app's own included — as the reader leaving,
           * which disarmed the Continue scroll below). */
          var visible = act.offsetHeight > log.clientHeight
            ? top <= log.scrollTop + 4 && top + act.offsetHeight >= log.scrollTop + log.clientHeight - 4
            : top >= log.scrollTop - 4 && top + act.offsetHeight <= log.scrollTop + log.clientHeight + 4;
          cklState.userScrolled = !visible;
        }, { passive: true });
      }
      /* AND SCROLL ONLY ON AN EVENT, NEVER ON A REPAINT. The active step is pulled into view
       * when the step ACTUALLY ADVANCES (or the run completes) — not every time a criteria
       * line ticks. `cklState.step` is the last step index this function drew; it resets with
       * the checklist (resetCkl). A hover suppresses even that: the pointer being in the log
       * is the player reading it, and yanking the view out from under a reader is the half of
       * the report that made the panel "unusable". */
      var advanced = cklState.step !== ck.step_index;
      cklState.step = ck.step_index;
      if (!ck.complete) cklState.completeScrolled = false;
      if (!pointerInside(log)) {
        if (ck.complete) {
          /* ONCE, ON THE COMPLETION EVENT, NEVER ON A REPAINT (#605; critic round 3): the render key still moves after completion (speed bar, rewind_ready,
           * plant mode), and a rebuild that re-scrolled snapped a reader back from the banner to the step head. `completeScrolled` latches until the run un-completes. */
          if (!cklState.completeScrolled) {
          cklState.completeScrolled = true;
          /* ON COMPLETION SHOW THE KEPT LAST STEP FROM ITS HEAD (#825, critic M-A): scrolling to the bottom put a tall banner (the TMI-2 recap,
           * ~760 px) in view and the kept step with its Rewind above the fold. The banner is below the step, so it still scrolls into reach. */
          var keptEl = log.querySelector('.ckl-complete-head') || log.querySelector('.ckl-last-kept');   // the completion line, then the step head under it (#825 S-3)
          log.scrollTop = keptEl ? Math.max(0, keptEl.getBoundingClientRect().top - log.getBoundingClientRect().top + log.scrollTop - 4) : log.scrollHeight;
          }
        }
        else if (!firstBuild && advanced && !cklState.userScrolled) {
          /* SCROLL THE LOG, NOTHING ELSE (#612). `scrollIntoView` walks up and scrolls EVERY
           * scrollable ancestor, so with the checklist hosted in a content-sized pane it moved
           * `.tab-body` as well — and only the log's position is preserved across the rebuild,
           * so the outer container snapped to the top. The pane owns its height (the instructor pane, wt-headerless),
           * which removes the outer scroller; this makes the step-advance scroll incapable of
           * reaching an ancestor even if a future layout reintroduces one. */
          var act = cklActiveRow(log);
          if (act) {
            var top = act.offsetTop - log.offsetTop;
            var bot = top + act.offsetHeight;
            /* A STEP MUST OPEN SHOWING ITS OWN BEGINNING (#653, layman pass 2026-09-15).
             *
             * The three lines below are the MINIMAL-SCROLL idiom — move the view the least
             * distance that brings the step into view — which is what #612 wrote in place of
             * `scrollIntoView` (whose default `block: 'nearest'` does exactly this, but walks
             * up and scrolls every ancestor). It is right, and it is kept: on a step that FITS,
             * bottom-aligning is what leaves the most of the preceding step on screen and puts
             * the check-off rows at the panel floor where the eye already is.
             *
             * It is only right while the step fits. Advancing forward, `top >= scrollTop`
             * always, so the first branch never runs and a step TALLER than the log is
             * bottom-aligned — it opens scrolled PAST its own number, heading and instruction.
             * MEASURED on the shipped pool, leg 2 step 9 (note 2,103 characters): scrollTop
             * 144 of a 995 px step in a 728 px log, first visible words "...stop, and the step
             * to use the speed buttons on...", mid-sentence. The player had to force the panel
             * to the top and read it twice.
             *
             * So overflow takes the other alignment, and nothing else changes. Not a clamp on
             * `bot - clientHeight`: the two cases want opposite ends of the same box, and
             * saying so is what keeps a future edit from collapsing them again. */
            if (top < log.scrollTop) log.scrollTop = top;
            else if (act.offsetHeight > log.clientHeight) log.scrollTop = top;
            else if (bot > log.scrollTop + log.clientHeight) log.scrollTop = bot - log.clientHeight;
          }
        }
        /* CONTINUE LIGHTING BELOW THE FOLD IS AN EVENT TOO (#653, layman pass 3, 2026-09-24).
         * A step taller than the log opens at its own top (above), which leaves its Continue row
         * below the fold — MEASURED at 1600x1000 on `pwr_startup` step 9: a 785 px step in a
         * 728 px log, Continue at y 954 against a log floor of 931. When the step's own check-offs
         * later light Continue, nothing brought it into view, and headless Edge draws no
         * scrollbar to hint at it. So the moment the ACTIVE step turns ready (not a repaint, and
         * not the advance itself — a step that opens ready keeps the open-at-its-top rule), scroll
         * the least distance that shows the Continue row. Same guards as the advance scroll: a
         * reader who scrolled away, or whose pointer is in the log, is left where they are. */
        var readyNow = !!ck.awaiting_ack && !ck.complete;
        if (readyNow && !advanced && !firstBuild && cklState.readyStep !== ck.step_index &&
            !cklState.userScrolled) {
          var ackRow = log.querySelector('.ckl-active .ckl-ack-row');
          if (ackRow) {
            var over = ackRow.getBoundingClientRect().bottom - log.getBoundingClientRect().bottom;
            if (over > 0) log.scrollTop = log.scrollTop + Math.ceil(over) + 4;
          }
        }
      }
      cklState.readyStep = (!!ck.awaiting_ack && !ck.complete) ? ck.step_index : null;
      /* The scroll event is asynchronous, so the guard has to outlive this frame. */
      setTimeout(function () { cklAutoScroll = false; }, 0);
    }
    /* Stay on the Checklists tab (#607 item 6). startChecklist selects it; this path
     * must not yank the player to Instructor the way applyFocus(true) used to. */
    if (firstBuild && currentTab() !== 'instructor') selectTab('instructor');
  }
  // Observed value for the precondition banner: whole units above 100 (ppm, °C
  // near operating point), one decimal below (fractions, small margins).
  function fmtPcObs(v) {
    if (v == null || isNaN(v)) return '—';
    return String(Math.abs(v) >= 100 ? Math.round(v) : Math.round(v * 10) / 10);
  }
  /* DOES THIS STEP ASK FOR A PRESS AT ALL? (#653 S-3b) — the question the two resolvers below split on.
   *
   * A step asks for a press when it issues a command (`cmd`), when one of its check-off rows is
   * graded on a command landing (`acc.cmd`, or a `cmd` entry in `accs` — `accs_ordered` is a flag
   * ON `accs`, so it is covered), or when it SAYS SO with `press_expected`. The step's TEXT is
   * never consulted: it is not parseable, and the `control` pill is a label, not a claim about
   * what the player does.
   *
   * `press_expected` IS FOR THE CONTINGENCY PRESS — a step that really does want the pulsing ring
   * but is graded on the PLANT rather than on a command ("if it does not, press AUTO"). It is a
   * declaration and not a heuristic for the same reason `expect_alarms` is one: nothing outside
   * the step can tell a conditional press from a lamp the player is only meant to read. MEASURED
   * on the built pools 2026-09-20: exactly THREE steps in the shipped pwr2 pool carry `hl` with
   * no command behind it — `pwr_startup` 3, 11 and 12 — and all three are real contingency
   * presses, so all three declare it. (2026-09-23: old step 11, the close-the-1/M-window press,
   * was folded into step 11's note, so the shipped pair is now `pwr_startup` 3 and 12.) `run_manual_controls` gates the claim from the other side:
   * a pwr2 step with any pulsing label must ask for a press. */
  function stepAsksForPress(st) {
    if (!st) return false;
    if (st.cmd) return true;
    if (st.press_expected) return true;
    if (st.acc && st.acc.cmd) return true;
    for (var i = 0; st.accs && i < st.accs.length; i++) if (st.accs[i] && st.accs[i].cmd) return true;
    return false;
  }
  // The step's own `control` pill as a highlight label — null for the "(observe…)"
  // placeholders, which name no on-board control.
  function stepControlLabel(st) {
    return (st && st.control && !/^\(observe/i.test(st.control)) ? st.control : null;
  }
  /* Labels a checklist step points at on hover: its explicit `hl` list when authored (controls +
   * indications), else a fallback to the step's own `control` field.
   *
   * ⚠ THE FALLBACK ASKS `stepAsksForPress` FIRST, AND THAT IS THE FIX *(OWNER RULING, 2026-09-15:
   * "Move them to the watch ring")*. A VERIFY step must not wear the pulsing ring: a 2026-09-15
   * layman playthrough nearly pressed TRIP on `pwr_heatup` 4, whose `hl: ['Turbine — Trip']`
   * resolved to the TRIP button's own box and pulsed it, on a step whose whole instruction is
   * "nothing to press".
   *
   * THE RING STAYS, ONLY THE PULSE GOES — the highlights are the owner's own drawings
   * (`Blueprint/WALKTHROUGH_STEPS_OWNER.md`, #744), so the two `pwr_heatup` steps move their
   * labels from `hl` to `hl_watch`, the steady treatment. That move was BLOCKED until this
   * function changed: with `hl` emptied, the old unconditional fallback pulsed the step's own
   * `control` instead — a DIFFERENT control, still workable — so `pwr_heatup` 4 would have
   * swapped a pulse on TRIP for a pulse on the TURBINE-GENERATOR card and reddened
   * `run_manual_controls`' distinct-element check into the bargain. The third step the ruling
   * names, `pwr_raise_power` 9, authors no `hl` at all and is fixed by this function alone.
   *
   * WHAT DEPENDS ON THE OLD FALLBACK, MEASURED on the built pools 2026-09-20 rather than reasoned:
   * 51 steps reach it — 40 of them carry a command and are UNCHANGED. The eleven that do not are
   * ten in the RETIRED `pwr` pool (`pwr_post_trip` 3-5, `pwr_turbine_trip` 3-4, `pwr_rod_withdrawal`
   * 4, `pwr_sgtr` 5, `pwr_seal_leak` 3-5) and exactly one in the live pool — `pwr_raise_power` 9,
   * which is the step the ruling is about. The ten retired-pool steps do not go dark: they have no
   * `hl_watch`, so `stepWatchLabels` below picks their `control` up as a steady ring. */
  /* HIGHLIGHTS ARE PER SUBSTEP (#809 item 14, OWNER 2026-09-27: "some buttons are highlighted for
   * the whole step when it should just be highlighted for one substep. highlighs should be per
   * substep, not the whole step."). A HEAD entry of `accs` may author its own `hl` / `hl_watch`;
   * while that substep is the active one (`cklActiveAccsHead` — the first unmet visible row, walked
   * back to its head) and it authors EITHER list, the board lights only that substep's lists. A
   * substep that authors neither, or no active substep (every row met), falls back to the step's
   * own lists. `ck` absent (the hover preview) = the step's lists, which the gate keeps a superset.
   * Replaces `accs[].hl_active` (#807 review item 4), which gated one pulse the same way. */
  /* ⚠ EVERY ROW MET ON A STEP THAT AUTHORS SUBSTEP LISTS = PULSE NOTHING (#809 quality pass,
   * 2026-09-27). The old fallback to the step's own `hl` re-pulsed every control the step had
   * ever asked for once its rows were done — measured on the built pwr2 pool, 36 steps did it,
   * among them `pwr_lower_power` 1, which then pulsed Boron ON beside a note saying pressing ON
   * resets the target. The step's WATCH list stays up (steady); `head: -2` tells `verify_e2e_ui`
   * which of the three cases it is looking at. */
  /* …ON EVERY `accs` STEP, NOT ONLY THOSE THAT AUTHOR SUBSTEP LISTS (#809 layman pass 14 S-2,
   * 2026-09-28). The rule above was scoped to steps with per-substep `hl`, so a step whose lists are
   * step-level fell back to them once its rows were met: startup 10 and 14 (`hl` Withdraw) kept
   * WITHDRAW pulsing beside a lit Continue, and in 10 that reads "tap once more" with STARTUP RATE
   * already at +0.38 of a 1.0 limit. Every row met = nothing to press, whatever authored the list. */
  function cklSubstepHl(st, ck) {
    if (!ck || !st || !st.accs || !st.accs.length) return null;
    /* DURING A BEAT (`beat_s`) THE ROW THAT JUST TICKED OWNS THE RINGS, if it authors any: both its
     * lists drawn as WATCH (steady) — the row is already met, so nothing on it is still a press. */
    var bRow = cklBeatRow(ck), bEn = bRow >= 0 ? st.accs[bRow] : null;
    if (bEn && (bEn.hl || bEn.hl_watch)) return { head: 'b' + bRow, hl: [], hl_watch: (bEn.hl_watch || []).concat(bEn.hl || []) };
    var head = cklActiveAccsHead(st, ck);
    var e = head >= 0 ? st.accs[head] : null;
    if (!e) return { head: -2, hl: [], hl_watch: st.hl_watch || [] };
    if (!(e.hl || e.hl_watch)) return null;
    /* `hl_when` (#809 layman pass 14 S-3): the substep's PRESS list stays dark until its own
     * condition reads true on the board — startup 5b-8b's "Wait for STARTUP RATE to read +0.03 or
     * less, then press 1/M PLOT" lit the opener the moment the pull row ticked, at +0.05 to +0.11
     * (MEASURED, typical route: 7b 1.5 and 8b 6 plant-minutes early). The watch list stays up. */
    var hl = e.hl || [];
    if (e.hl_when && !cklHlWhenMet(st, ck, head)) hl = [];
    return { head: head, hl: hl, hl_watch: e.hl_watch || [] };
  }
  /* Graded the way the ROW would be (`_grade`: the instrument first, HR1 — what the tile shows),
   * and LATCHED per step + substep so a reading hovering on the line does not flicker the pulse. */
  var cklSnap = null;
  var cklWhenLatch = Object.create(null);
  function cklHlWhenMet(st, ck, head) {
    var e = st.accs[head], k = ck.procedure_id + '#' + ck.step_index + '/' + head;
    /* NO CUE WHILE RODS MOVE, AND A MOVE TAKES THE LATCH BACK (#824 critic round 1). Every `hl_when` is a 1/M plot
     * cue, and a point taken with the bank moving is not a point. MEASURED (routes harness, startup 8a recovery,
     * seed 42): the STARTUP RATE tile swings through +0.017 mid-INSERT at bank 210 with SOURCE RANGE 28,626, and a
     * latch taken there pulsed Plot point for the whole recovery (a plot on it predicted 212 against a true 207).
     * Gated by verify_e2e_ui (#824 glow-probe step 5): dark while the bank moves, and still dark after it stops where
     * the cue reads false — each half of this line, deleted, turns its own assert red. */
    var rg = cklSnap && cklSnap.control_state && cklSnap.control_state.rod_groups;
    if (rg && rg.some(function (g) { return g && g.moving; })) { delete cklWhenLatch[k]; return false; }
    if (cklWhenLatch[k]) return true;
    var IL = RD.InstructorLayer;
    if (!cklSnap || !IL || !IL.prototype._grade) return true;   // cannot tell: never hide a press
    var met = false;
    /* AN ARRAY IS AN AND (#824): every condition must hold. No pool row uses an array today — startup 8b is the single
     * band STARTUP RATE 0 to +0.035; the motion rule above is what keeps its pulse dark through 8a's recovery insert. */
    try { met = [].concat(e.hl_when).every(function (c) { return !!IL.prototype._grade.call({ _predMet: IL.prototype._predMet }, cklSnap, c).met; }); }
    catch (x) { return true; }
    if (met) cklWhenLatch[k] = true;
    return met;
  }
  function cklHlWhenKey(pr, ck) {
    var st = pr && !ck.complete ? pr.steps[ck.step_index] : null;
    var head = st ? cklActiveAccsHead(st, ck) : -1;
    if (head < 0 || !st.accs[head].hl_when) return '';
    return cklHlWhenMet(st, ck, head) ? 'w1' : 'w0';
  }
  function stepHlLabels(st, ck) {
    var sub = cklSubstepHl(st, ck);
    if (sub) return sub.hl.length ? sub.hl : null;
    if (st.hl && st.hl.length) return st.hl;
    var c = stepControlLabel(st);
    if (c && stepAsksForPress(st)) return [c];
    return null;
  }
  /* THE INDICATIONS TO WATCH, AS OPPOSED TO THE CONTROL TO PRESS (#685) *(OWNER, 2026-09-09,
   * #675 section B: "Each step should highlight the important indications to watch with a non
   * pulsing green glow.")*. `hl` was one flat list rendered identically, so the gauge and the
   * button were the same affordance; `hl_watch` is the second kind.
   *
   * …AND SINCE #653 S-3b IT CARRIES THE OTHER HALF OF THE FALLBACK. A step that names a `control`,
   * authors NEITHER highlight list and asks for no press has one thing worth marking and one
   * treatment that fits it. It is the LAST resort, not the first: an authored `hl_watch` wins,
   * and a step that authored `hl` has already said what it is about, so its `control` stays a
   * pill. Without this the ten retired-pool verify steps above would lose their ring AND their
   * hover affordance (`hoverable` is `stepHlLabels || stepWatchLabels`) — a regression, not a fix. */
  function stepWatchLabels(st, ck) {
    var sub = cklSubstepHl(st, ck);
    if (sub) return sub.hl_watch.length ? sub.hl_watch : null;
    if (st.hl_watch && st.hl_watch.length) return st.hl_watch;
    if (st.hl && st.hl.length) return null;
    var c = stepControlLabel(st);
    if (c && !stepAsksForPress(st)) return [c];
    return null;
  }
  // Hover-preview glow for checklist steps: glow every control/indication label a
  // step names. Separate class from the Instructor beat glow (.instr-glow) so a
  // transient hover never wipes an active beat highlight.
  /* THE ONE LABEL RESOLVER for the checklist's three glows (#735, owner playtest #724 items
   * 4 and 5). A glow target is not always a BOARD item: the 1/M plot-point button lives in the
   * 1/M panel and the time-compression rungs live in the shell's speed bar, and
   * `revealControl` can only ever answer with a board element — so `Plot point` resolved to
   * `bdOneOverM`, the little button that OPENS the plot, and the step asking for the plot press
   * glowed the opener. `RD.Highlight.resolve` tries the shell overrides first and falls back to
   * the board map, keyed on the element's own identity rather than its position so #713's
   * relocation of the 1/M panel cannot break it. Falls back to the old lookup if the highlight
   * bus is not loaded (a bare page, a fixture). */
  function hlTarget(lab) {
    if (ui.plant !== 'pwr') return findPdControl(lab);
    if (RD.Highlight && RD.Highlight.resolve) return RD.Highlight.resolve(lab);
    var board = (RD.PwrBoard && RD.PwrBoard.isMounted()) ? RD.PwrBoard : null;
    return board ? board.revealControl(lab) : null;
  }
  function glowLabels(labels) {
    clearHoverGlow();
    if (!labels || !labels.length) return;
    labels.forEach(function (lab) {
      var el = hlTarget(lab);
      if (el) el.classList.add('ckl-glow');
      if (/^RCP — /.test(lab) && (el = hlTarget('RCP ON/OFF'))) el.classList.add('ckl-glow');   // an RCP button lights its card too (owner, 2026-12-11)
    });
  }
  function clearHoverGlow() {
    document.querySelectorAll('.ckl-glow').forEach(function (el) { el.classList.remove('ckl-glow'); });
  }
  /* PERSISTENT step glow *(OWNER, #244 item 5: "when a step is up next, the buttons should
   * stay highlighted even when not mousing over the step.")*. Its own class, distinct from
   * the hover preview (.ckl-glow) and the Instructor beat glow (.instr-glow), so a hover or
   * a beat can come and go without wiping the standing highlight. Applied on every
   * checklist render-key change to the ACTIVE step's `hl` targets; cleared on step advance
   * (the next apply clears first), on End checklist (resetCkl) and on plant rebuild.
   *
   * ⚠ ONCE PRESSED IT STOPS PULSING AND KEEPS THE GLOW *(OWNER, 2026-09-14, #755 item 19:
   * "During wlakthroughs, when a hightighted button the glow should stop pulsing."; drawn and
   * ruled the same day as "after press: steady glow, no pulse")*. `.ckl-step-done` is the
   * modifier and the CSS is in ui/shell.css; what is here is the bookkeeping, and it exists
   * because of ONE measured fact: THIS FUNCTION RE-RUNS CONSTANTLY. The checklist render key
   * carries the acceptance flags and the rounded precondition observations, so on a moving plant
   * it changes most broadcasts — a `ckl-step-done` written straight onto the element would be
   * swept by the very next apply, seconds after the press. So the PRESS is remembered against the
   * step, not the element, and re-applied on every pass until the step changes.
   *
   * KEYED ON THE LABEL, NOT THE ELEMENT. The board re-renders and a tile can be a different node
   * from one pass to the next; the label is what the step authored and what `hlTarget` resolves,
   * so it survives. The element carries it back in `data-ckl-hl` for the listener to read.
   *
   * POINTERDOWN, IN CAPTURE. The board's own buttons ride `pointerdown`/`pointerup` (the rod taps)
   * while others ride `click`, and capture means a handler that stops propagation cannot hide the
   * press from this. It reads state and adds a class — it issues no command, grades nothing and
   * never consumes the event (HR5). */
  var cklPressStep = null;                      // "<procedure id>#<step index>[/<substep head>]" the set below belongs to
  var cklPressed = Object.create(null);         // label -> the player has pressed it on THIS step (or substep)
  var cklPressArmed = false;
  /* ⚠ THE PRESS IS MATCHED BY GEOMETRY, NOT BY THE DOM, AND TWO DOM VERSIONS WERE MEASURED FAILING
   * BEFORE THIS ONE. The obvious `e.target.closest('.ckl-step-glow')` cannot work: on the board the
   * class never lands on the button or even on the tile — `revealControl` returns the tile's
   * `.bd-halo` CHILD (pwr_board.js `haloFor`), a `pointer-events: none` overlay that is a SIBLING
   * of whatever the player presses, so `closest` walks straight past it. The second version walked
   * up from the target looking DOWN one level for a halo at each ancestor, which is the right idea
   * and still missed: MEASURED on `pwr_heatup` step 2 (press target "RCP Run/Stop"), the real hit
   * chain is `svg` -> div -> div -> `div.bd-tile` -> `.pwr-board-stage` and NONE of those tiles owns
   * the glowing halo — the board overlaps its tiles, so the element you press and the element that
   * is ringed are two different subtrees at the same place on screen.
   *
   * So the question the code asks is the question the PLAYER is answering: did the pointer go down
   * inside the ring? Both forms above answered "is the pressed node related to the ringed node",
   * which is a DOM fact the board does not honour.
   *
   * IT DOES NOT CHECK THAT THE TARGET IS A CONTROL. An earlier cut required a BUTTON/INPUT in the
   * chain and that was wrong for the same reason — the board draws many of its controls as SVG
   * symbols with no button element anywhere. It does not need the test: the label came off the
   * step's PRESS list (`hl`, with "(observe)" pseudo-controls already excluded by `stepHlLabels`),
   * so what is under the ring IS the control the step is asking for. The cost of a stray press
   * inside the ring is one cue standing down early, and the next step re-arms it.
   *
   * HR5 is untouched: this reads coordinates and adds a class. It issues no command, grades
   * nothing, and never consumes the event. */
  function cklNotePress(e) {
    var x = e.clientX, y = e.clientY;
    if (!isFinite(x) || !isFinite(y)) return;
    var held = !!(e.target && e.target.closest && e.target.closest('[data-momentary]'));
    document.querySelectorAll('.ckl-step-glow').forEach(function (g) {
      var r = g.getBoundingClientRect();
      if (!r.width || !r.height) return;
      if (x < r.left || x > r.right || y < r.top || y > r.bottom) return;
      var lab = g.getAttribute('data-ckl-hl');
      if (lab) { if (held) cklHeld[lab] = true; else cklPressed[lab] = true; }
      g.classList.add('ckl-step-done');
    });
  }
  /* ⚠ A HELD (MOMENTARY) BUTTON IS STEADY ONLY WHILE IT IS HELD (#809 layman pass 13 S-3,
   * 2026-09-28). The rod WITHDRAW/INSERT buttons are press-and-hold: one press is a burst or a
   * one-step tap, not the action — 5a asks for "tap WITHDRAW one step and wait … repeat until it
   * stays there", 10b for a second hold after 10a's. MEASURED before this: WITHDRAW went steady on
   * the FIRST pointerdown of 5a and stayed steady with 5a unmet at bank 40 of the ~72 it needs,
   * and through all of 10b. So a momentary press is remembered in `cklHeld`, which the release
   * clears: steady while the finger is down (#755 item 19's "after press: steady glow, no pulse"),
   * pulsing again after it while the row asking for it is unmet. Latching controls (SLOW, MED,
   * AUTO, a typed box) keep the old rule. `data-momentary` is set by the board's own buildButton
   * on exactly the buttons it wires as press-and-hold. */
  var cklHeld = Object.create(null);
  /* THE LAST APPLIED SET, re-applied on every pointer release (below). Two things change what the
   * pulse should be without changing the checklist render key: a held button being let go, and
   * the 1/M window being opened or closed (the Plot point fallback in applyCklStepGlow). */
  var cklLastGlow = null;
  /* NO WALKTHROUGH, NO RE-APPLY (#809 pass-13 review): `resetCkl` nulls `cklLastGlow`, and the
   * `cklState.key` test covers a release already queued when the run ended. */
  function cklRefreshStepGlow() {
    if (cklLastGlow && cklState.key) applyCklStepGlow(cklLastGlow.labels, cklLastGlow.key);
  }
  function cklReapplyStepGlow() {
    cklHeld = Object.create(null);
    setTimeout(cklRefreshStepGlow, 0);
  }
  /* THE 1/M WINDOW CAN OPEN OR SHUT WITHOUT A POINTER (#809 pass-13 review item 6): the panel's own
   * `close`, its unsupported-plant hide, a keyboard press. Its `hidden` attribute is the one fact
   * every path writes, so the opener fallback below is re-evaluated off that, not off a click. */
  var cklOomObs = null;
  function cklWatchOomWin() {
    if (cklOomObs || typeof MutationObserver === 'undefined') return;
    var win = document.getElementById('oomWin');
    if (!win) return;
    cklOomObs = new MutationObserver(function () { setTimeout(cklRefreshStepGlow, 0); });
    cklOomObs.observe(win, { attributes: true, attributeFilter: ['hidden'] });
  }
  /* EVERY LIT CONTROL LIGHTS ITS CARD — THE OPENER TOO (#809 item 3 rule; pass-13 review item 6).
   * `Plot point` is a shell target, so `applyCklWatchGlow` finds no card for it; while its opener
   * (1/M PLOT, on ROD CONTROL) carries the pulse, the opener's card is lit here and tagged
   * `data-ckl-op`, so the step-glow clear can take back exactly what it added. */
  var cklOpenerLabs = [];
  function cklLightOpenerPanels() {
    var board = RD.PwrBoard && RD.PwrBoard.haloElement ? RD.PwrBoard : null;
    if (!board || ui.plant !== 'pwr' || !RD.PwrBoardInspect || !RD.PwrBoardInspect.glowRole) return;
    cklOpenerLabs.forEach(function (lab) {
      var r = RD.PwrBoardInspect.glowRole(lab);
      var el = r && r.panel ? board.haloElement(r.panel) : null;
      if (el && !cklHasGlow(el)) { el.classList.add('ckl-panel-glow'); el.setAttribute('data-ckl-op', lab); }
    });
  }
  /* ⚠ A SHELL TARGET THAT IS NOT ON SCREEN PULSES ITS OPENER (#809 layman pass 13 S-2).
   * `Plot point` lives in the 1/M window, which step 4's note tells the player to close between
   * points (it covers STEAM GENERATOR LEVEL). MEASURED before this on 5b, 6b and 7b with the window
   * shut: the pulse sat on the 0x0 hidden button and NOTHING on screen glowed. When the resolved
   * element has no layout box, the board's own entry for the same label — `bdOneOverM`, the 1/M
   * PLOT button that opens the window — takes the pulse instead. It is never recorded as pressed
   * (no `data-ckl-hl`): it pulses for exactly as long as the window is shut, and the pointer
   * release that opens the window re-applies, moving the pulse onto Plot point. `RD.Highlight.
   * resolve` is unchanged, so hover and the watch glows, and the gates that model it, are too. */
  function cklVisibleOrOpener(lab, el) {
    if (!el || el.getClientRects().length) return null;
    if (!(RD.Highlight && RD.Highlight.SHELL_TARGETS && RD.Highlight.SHELL_TARGETS[lab])) return null;
    var board = (RD.PwrBoard && RD.PwrBoard.isMounted && RD.PwrBoard.isMounted()) ? RD.PwrBoard : null;
    var op = board && board.revealControl ? board.revealControl(lab) : null;
    return (op && op !== el) ? op : null;
  }
  function applyCklStepGlow(labels, stepKey) {
    var key = stepKey || null;
    if (key !== cklPressStep) { cklPressStep = key; cklPressed = Object.create(null); cklHeld = Object.create(null); }
    if (!cklPressArmed) {
      document.addEventListener('pointerdown', cklNotePress, true);
      document.addEventListener('pointerup', cklReapplyStepGlow, true);
      document.addEventListener('pointercancel', cklReapplyStepGlow, true);
      document.addEventListener('click', cklReapplyStepGlow, true);   // a keyboard or synthetic click opens/shuts the 1/M window too
      /* A HOLD THE PAGE NEVER SEES RELEASED (#809 pass-13 review item 5): focus leaving the window
       * mid-hold (alt-tab, a dialog) drops the pointerup, and the held button stayed steady. */
      window.addEventListener('blur', cklReapplyStepGlow);
      cklPressArmed = true;
    }
    cklWatchOomWin();
    cklLastGlow = { labels: labels, key: key };
    clearCklStepGlow();
    cklOpenerLabs = [];
    if (!labels || !labels.length) return;
    var openers = [];
    labels.forEach(function (lab) {
      var el = hlTarget(lab);
      if (!el) return;
      var op = cklVisibleOrOpener(lab, el);
      if (op) { openers.push(op); cklOpenerLabs.push(lab); return; }
      el.classList.add('ckl-step-glow');
      el.setAttribute('data-ckl-hl', lab);
      if (cklPressed[lab] || cklHeld[lab]) el.classList.add('ckl-step-done');
    });
    /* last, so an opener the step also names (startup 4's `1/M Plot Tool`, pressed and then the
     * window shut again) pulses rather than sitting steady on a window that is closed */
    openers.forEach(function (op) { op.classList.add('ckl-step-glow'); op.classList.remove('ckl-step-done'); });
    cklLightOpenerPanels();
    cklSyncSil();
  }
  function clearCklStepGlow() {
    cklSyncSil();
    document.querySelectorAll('.ckl-step-glow').forEach(function (el) {
      el.classList.remove('ckl-step-glow'); el.classList.remove('ckl-step-done');
      el.removeAttribute('data-ckl-hl');
    });
    document.querySelectorAll('[data-ckl-op]').forEach(function (el) {
      el.classList.remove('ckl-panel-glow'); el.removeAttribute('data-ckl-op');
    });
  }
  /* THE WATCH GLOW (#685) — same apply/clear lifecycle as the step glow above and applied in
   * the same breath, but its own class and its own list, so "press this" and "watch this" are
   * two affordances rather than one. Applied AFTER the step glow deliberately: if a step ever
   * names the same label in both lists the pulse wins the element rather than being replaced
   * by a quieter ring — `run_manual_controls` reddens on that overlap, this is the behaviour
   * while the red is being fixed. */
  /* THE SHAPE FOLLOWS WHAT THE ELEMENT IS (#809 items 3/4, OWNER 2026-09-27: "Lets make a dimmer
   * glow thats for the panel that contains the control. keep the brighter solid glow for
   * indications." / "in steps that have you check a button the button should have a dashed glow.").
   * A watch label that is an INDICATION keeps `.ckl-watch-glow` (bright, solid, steady); a CONTROL
   * the step only asks the player to check wears `.ckl-check-glow` (dashed, still); a CARD wears
   * `.ckl-panel-glow` (dim). And every lit control — pulsing or checked — lights the card that holds
   * it with `.ckl-panel-glow`, derived from the board's containment (`PwrBoardInspect.glowRole`),
   * never authored, so the player finds the card first. What the element IS comes from the board's
   * item kinds; a label outside the board map (a shell target) keeps the indication ring. Authored
   * watch labels carry `data-ckl-w` so a gate can count them apart from the derived cards. */
  var CKL_WATCH_CLASSES = ['ckl-watch-glow', 'ckl-check-glow', 'ckl-panel-glow'];
  function cklGlowRole(lab) {
    if (ui.plant !== 'pwr' || !RD.PwrBoardInspect || !RD.PwrBoardInspect.glowRole) return null;
    if (RD.Highlight && RD.Highlight.SHELL_TARGETS && RD.Highlight.SHELL_TARGETS[lab]) return null;
    return RD.PwrBoardInspect.glowRole(lab);
  }
  function cklHasGlow(el) {
    return el.classList.contains('ckl-step-glow') ||
           CKL_WATCH_CLASSES.some(function (c) { return el.classList.contains(c); });
  }
  function applyCklWatchGlow(labels, pressLabels) {
    clearCklWatchGlow();
    (labels || []).forEach(function (lab) {
      var el = hlTarget(lab);
      if (!el || el.classList.contains('ckl-step-glow')) return;
      var r = cklGlowRole(lab), role = r ? r.role : 'indication';
      el.classList.add(role === 'control' ? 'ckl-check-glow' : role === 'panel' ? 'ckl-panel-glow' : 'ckl-watch-glow');
      el.setAttribute('data-ckl-w', lab);
    });
    var board = RD.PwrBoard && RD.PwrBoard.haloElement ? RD.PwrBoard : null;
    if (!board) return;
    (pressLabels || []).concat(labels || []).forEach(function (lab) {
      var r = cklGlowRole(lab);
      if (!r || !r.panel) return;
      var el = board.haloElement(r.panel);
      if (el && !cklHasGlow(el)) el.classList.add('ckl-panel-glow');
    });
    cklLightOpenerPanels();
    cklSyncSil();
  }
  function clearCklWatchGlow() {
    cklSyncSil();
    CKL_WATCH_CLASSES.forEach(function (c) {
      document.querySelectorAll('.' + c).forEach(function (el) { el.classList.remove(c); el.removeAttribute('data-ckl-w'); el.removeAttribute('data-ckl-op'); });
    });
  }
  /* THE SPEED BAR GLOWS WHEN THE STEP RECOMMENDS A SPEED (#735, owner playtest #724 item 2:
   * "when a speed control is recommended the speed control button should glow").
   *
   * NOT AUTHORED PER STEP, on purpose. The recommendation already exists as a computed fact —
   * `syncWarpInfo` prints "set the speed control to N x" under exactly one condition, the
   * active step's own `hold >= 180` with `wait_hint !== false` — so a hand-written `hl` entry
   * on each long step would be a SECOND copy of that condition, free to drift from the sentence
   * the player is reading. One condition, two surfaces: the words and the ring.
   *
   * ⚠ IT GLOWS THE RUNG, NOT THE BAR, SINCE #743 *(OWNER, 2026-09-13 playtest: "instead of
   * highlighting all the speed controls, just highlight the one that is suggested.")*. From
   * 2026-09-12 to that ruling it lit the whole strip, and the reason was a real CSS constraint
   * rather than laziness: `.speed` is `display: inline-flex` with `overflow: hidden`, and
   * `.ckl-step-glow`'s only visual is an OUTER box-shadow — an outer shadow on a child is clipped
   * by the ancestor's overflow, and `position: relative` plus a z-index does not escape a clip, so
   * a ring on `button[data-speed="600"]` barely showed. The way out is an INSET treatment, which
   * paints inside the button's own border box and is never clipped (`.speed button.on` was already
   * using one). `.ckl-speed-rung` in ui/shell.css now carries it; do not reintroduce an outer ring
   * on a rung, and do not lift `.speed`'s clip — it is what rounds the six square rungs into the
   * strip's radius.
   *
   * NOT WHILE THE CLOCK IS HELD. `syncWarpInfo` has a HIGHER-priority branch: while
   * `true_state.speed_hold` stands (the accumulator arming window) it prints that note INSTEAD
   * of "set the speed control to N x", and the service refuses speed changes for as long as it
   * does. Glowing through that window would ring a button that will refuse the press, which is
   * owner item 3's complaint in reverse.
   *
   * A pulse, "act on this", since this IS an action the step asks for. It never fights the board's
   * own step/watch glows — they live on the board, this lives in the shell.
   *
   * NOTHING LIGHTS IF THE RUNG CANNOT BE FOUND, and that replaces a fallback rather than forgetting
   * one. `.speed` is rebuilt with the six rungs the plant currently offers, so a hint naming a rung
   * that is not in the strip is a real mismatch; lighting the whole strip in that case is precisely
   * what the owner rejected, and `syncWarpInfo` still prints "set the speed control to N x" in words
   * under it either way. */
  /* SINCE #796 THE MARK OUTLIVES THE PRESS AND THE PULSE DOES NOT. The walkthrough now sets this
   * rung itself, so the button is already `.on` when the player looks — and
   * `.ckl-speed-rung.on { animation: none }` (#743) turns the pulse off for exactly that case,
   * with no second code path. The MARK stays, because it is the one thing on the bar that says
   * which rung belongs to this step: take the bar back and the recommendation starts pulsing
   * again, which is the only state where there is still something to press.
   *
   * IT STANDS DOWN WHEN THE WAIT IS SATISFIED (`cklStepSpeed` → 1×). An "act on this" cue over a
   * step whose criterion the plant has already met is pointing at a fast-forward that would now
   * be overshoot — the same reason auto drops the clock there. */
  function applyCklSpeedGlow(s, ck, st) {
    clearCklSpeedGlow();
    var rung0 = cklRungFor(st, ck);
    if (!rung0) return;
    if (ck && (ck.acc_met || ck.awaiting_ack)) return;
    /* the ruled 5× while the bank moves (startup 8, OWNER 2026-09-28) marks the 5× rung, not the
     * 10× one a player would otherwise be invited to press mid-pull */
    if (st && +st.moving_speed > 0 && rung0.speed > +st.moving_speed && cklRodsMoving(s)) rung0 = cklSnapRung(+st.moving_speed);
    if (warpNote && warpNote.reason === 'hold') return;   // the clock is held; the press would refuse
    var bar = document.getElementById('speed');
    if (!bar) return;
    var el = rung0.speed != null ? bar.querySelector('[data-speed="' + rung0.speed + '"]') : null;
    if (el) el.classList.add('ckl-speed-rung');
  }
  function clearCklSpeedGlow() {
    /* `.ckl-speed-glow`/`.ckl-step-glow` ON THE STRIP ARE SWEPT TOO, and that is not dead code: the
     * strip can still be carrying them from a session that loaded the previous build's app.js
     * against a cached page, and more usefully it makes this clear function total — there is exactly
     * one place that takes the treatment off, whichever form it is in. */
    document.querySelectorAll('.ckl-speed-glow').forEach(function (el) {
      el.classList.remove('ckl-speed-glow'); el.classList.remove('ckl-step-glow');
    });
    document.querySelectorAll('.ckl-speed-rung').forEach(function (el) { el.classList.remove('ckl-speed-rung'); });
  }
  /* THE WALKTHROUGH LIST IS THE MAIN MENU'S (OWNER RULING, 2026-10-01, #818: "remove the
   * walkthrough tab since main menu is [now] where you go to pick the walkthrough"). The side
   * tab's list, its relevance greying (#606) and its key-cached rebuild went with the tab; the
   * ranking itself survives in InstructorLayer.prototype.rankProcedures. A run started from the
   * Manual's 📋 Walkthrough button or a finished card's "Next:" still lands here. */
  function startChecklist(id) {
    var running = latest && latest.instructor && latest.instructor.checklist;
    if (running && running.procedure_id === id) {
      cklState.view = 'run';
      cklState.key = null;
      selectTab('instructor');
      if (latest) render(latest);
      return;
    }
    cklState.view = 'run';
    cmd({ action: 'start_checklist', procedure_id: id });
    selectTab('instructor');   // the walkthrough runs in the Instructor tab (#660 item 15)
  }

  /* ---- INSTRUCTOR TRENDS (#811, owner 2026-09-28: "It could change the lines to show what it's
   * teaching."). A beat's `trend: [series ids]` arrives as instructor.trend {rev, series}; each
   * new rev replaces the chart's traces and glows the strip chart, and the beat's own text names what
   * it put there. Whatever the chart is showing the moment the FIRST trend lands is saved and put
   * back the moment the content actually stops — End, Continue, Retry, any other stop — so the
   * chart is only ever borrowed. It stays borrowed while the finish card is up (level_complete
   * still carries a scenario_id): the last beat's trace is the point of the card, so restoring
   * early would blank it under a dark chart. Note the saved baseline is usually the PLANT'S
   * DEFAULTS, not the player's own layout — start_opener's afterPlantChange() resets ui.series to
   * prof().defaultSeries before the first beat's trend ever lands, so there is nothing of the
   * player's left to capture by the time this code runs. */
  var instrTrend = { saved: null, rev: null };
  function instrTrendRedraw() {
    chartRange = {};
    syncIndCells();
    syncChartSettings();
    drawChart();
  }
  function restoreInstrTrend() {
    if (!instrTrend.saved) { instrTrend.rev = null; return; }
    ui.series = instrTrend.saved.series;
    ui.seriesSide = instrTrend.saved.side;
    instrTrend = { saved: null, rev: null };
    var lg = document.querySelector('.strip-chart'); if (lg) lg.classList.remove('instr-glow');
    instrTrendRedraw();
  }
  function applyInstrTrend(s) {
    var ins = s && s.instructor, t = ins && ins.trend;
    var live = !!(ins && ins.scenario_id);
    if (!live) { if (instrTrend.saved) restoreInstrTrend(); return; }
    // Finish card: keep the last beat's chart up rather than snapping back to defaults under it;
    // restored once Continue/Retry/End actually stops the content (scenario_id then goes away).
    if (ins.level_complete) return;
    if (!t || t.rev === instrTrend.rev) return;
    if (!instrTrend.saved) instrTrend.saved = { series: Object.assign({}, ui.series), side: Object.assign({}, ui.seriesSide) };
    instrTrend.rev = t.rev;
    var next = {};
    (t.series || []).forEach(function (id) { if (seriesById(id)) next[id] = true; });
    ui.series = next;
    ui.seriesSide = {};
    instrTrendRedraw();
    var lg = document.querySelector('.strip-chart'); if (lg) lg.classList.add('instr-glow');   // cleared with the beat's highlight
  }

  /* ---- WALKTHROUGH CHART PRESET (#670 redesign, OWNER RULING 2026-10-14). A walkthrough step may
   * author `trend: [series ids]` and/or `window: <seconds>`; from that step on (the latest step at
   * or before the current one wins) the strip chart shows those series and that window, pinned
   * against the speed ladder until the player picks a rung themselves. Borrowed like
   * applyInstrTrend: saved on the first preset, put back when the walkthrough ends. A procedure
   * that authors neither field is untouched. */
  var cklChart = { saved: null, key: null, pin: 0 };
  /* THE LIT RUNG FOLLOWS THE PIN (quality pass 2026-10-14). The ladder's `on` button is what the
   * player reads as the chart's width, and syncChartWindows takes the rung from it. Pinning 30 min
   * at 10x/60x (no 30 min rung there) left 5m or 15m lit over a 30-minute axis, and restore then
   * picked whichever rung that was. Light the rung equal to `win` (none when there is none), and
   * return the index lit before, so restore can put the player's rung back. */
  function cklLightRung(win, idx) {
    var btns = document.querySelectorAll('#graphWindow [data-win], #chartOptsWin [data-win]'), was = -1, seg = $('graphWindow');
    if (seg) [].forEach.call(seg.querySelectorAll('[data-win]'), function (b, i) { if (b.classList.contains('on')) was = i; });
    [].forEach.call(btns, function (b) {
      var i = [].indexOf.call(b.parentNode.querySelectorAll('[data-win]'), b);
      b.classList.toggle('on', idx != null ? i === idx : +b.getAttribute('data-win') === win);
    });
    return was;
  }
  /* A SCRIPTED START'S CHART CHANNELS *(OWNER, 2026-12-11: "On the three mile island scenario I want the
   * strip chart to start with relevant channels selected.")*: RD.FREE_PLAY_STARTS[id].chart, put on once
   * when the start is picked or loaded. The player's own changes after that stand. Leaving the start
   * puts back what it replaced, unless the player changed the set (every plant pick also reseeds it). */
  var startChart = { id: null, saved: null, key: null };
  function seriesKey() { return Object.keys(ui.series).filter(function (k) { return ui.series[k]; }).sort().join(); }
  function applyStartChart(s) {
    var ss = s && s.metadata && s.metadata.start_script, id = (ss && ss.id) || null;
    if (id === startChart.id) return;
    var sv = startChart.saved, mine = sv && seriesKey() === startChart.key;
    startChart = { id: id, saved: null, key: null };
    if (mine) { ui.series = sv.series; ui.seriesSide = sv.side; }
    var want = id && ((RD.FREE_PLAY_STARTS || {})[id] || {}).chart;
    if (want) {
      startChart.saved = { series: Object.assign({}, ui.series), side: Object.assign({}, ui.seriesSide) };
      ui.series = {}; ui.seriesSide = {};
      want.forEach(function (k) { if (seriesById(k)) ui.series[k] = true; });
      startChart.key = seriesKey();
    }
    if (mine || want) instrTrendRedraw();
  }
  function restoreCklChart() {
    var sv = cklChart.saved;
    cklChart = { saved: null, key: null, pin: 0 };
    if (!sv) return;
    ui.series = sv.series; ui.seriesSide = sv.side; ui.window = sv.window; ui.windowAuto = sv.windowAuto;
    if (sv.rung != null && sv.rung >= 0) cklLightRung(0, sv.rung);   // the player's rung, before the pin moved the light
    lastWinSpeed = null;
    syncChartWindows((latest && latest.metadata && latest.metadata.time_acceleration) || 1);
    instrTrendRedraw();
  }
  function applyCklChart(s) {
    var ck = s && s.instructor && s.instructor.checklist;
    var pr = ck && ((RD.MANUAL_PROCEDURES || {})[ui.engineKey] || []).filter(function (x) { return x.id === ck.procedure_id; })[0];
    var tr = null, win = 0;
    if (pr && pr.steps) {
      var last = ck.complete ? pr.steps.length - 1 : Math.min(ck.step_index, pr.steps.length - 1);
      for (var k = 0; k <= last; k++) { if (pr.steps[k].trend) tr = pr.steps[k].trend; if (pr.steps[k].window) win = pr.steps[k].window; }
    }
    /* THE ACTIVE STEP'S `pair: [a, b]` OWNS THE TOP TWO LANES (lower power 2 review, 2026-10-15): drawChart never
     * demotes a pair series to a numeric row while another can go, and stacks the pair first, in pair order. MEASURED,
     * Edge 1600x1000: two lanes fit, so lower power 2's Tavg and raise power 4's TAVG / TREF drew no trace. */
    var stNow = pr && pr.steps && !ck.complete ? pr.steps[Math.min(ck.step_index, pr.steps.length - 1)] : null;
    var pairNow = stNow && Array.isArray(stNow.pair) ? stNow.pair.slice(0, 2) : null;
    if (String(pairNow) !== String(cklChart.pair || null)) { cklChart.pair = pairNow; if (tr || win) instrTrendRedraw(); }
    if (!tr && !win) { if (cklChart.saved) restoreCklChart(); return; }
    var key = pr.id + '|' + (tr || []).join(',') + '|' + win;
    if (key === cklChart.key) return;
    if (!cklChart.saved) cklChart.saved = { series: Object.assign({}, ui.series), side: Object.assign({}, ui.seriesSide), window: ui.window, windowAuto: ui.windowAuto, rung: null };
    cklChart.key = key;
    if (tr) {
      var next = {};
      tr.forEach(function (id) { if (seriesById(id)) next[id] = true; });
      ui.series = next; ui.seriesSide = {};
    }
    if (win) {
      cklChart.pin = win; ui.window = win; ui.windowAuto = false;
      var was = cklLightRung(win);
      if (cklChart.saved.rung == null) cklChart.saved.rung = was;
      CHART_RECORD_SEC = Math.max(CHART_RECORD_SEC, win);
    }
    instrTrendRedraw();
  }

  // ---- Instructor highlight (Gameplay §5) — glow the control the current beat /
  // follow step points at, auto-revealing the tab or view that hides it (F8 fix).
  var lastHighlightKey = null;
  function renderHighlight(s) {
    var hl = s && s.instructor && s.instructor.highlight;
    var key = hl ? JSON.stringify(hl) : null;
    if (key === lastHighlightKey) return;
    lastHighlightKey = key;
    document.querySelectorAll('.instr-glow').forEach(function (el) { el.classList.remove('instr-glow'); });
    if (!hl) return;
    var el = null;
    if (hl.control_label) {
      var pwrDisp2 = (RD.PwrBoard && RD.PwrBoard.isMounted()) ? RD.PwrBoard : null;
      el = ui.plant === 'pwr'
        ? (pwrDisp2 ? pwrDisp2.revealControl(hl.control_label) : null)
        : findPdControl(hl.control_label, hl.view);
    }
    if (!el && hl.instrument_id) el = $('gauge-' + hl.instrument_id);
    if (el) el.classList.add('instr-glow');
  }
  /* ---- Instructor SCOPE + POINTER (#811, OWNER RULING 2026-09-28: "we use dimming to isolate the
   * part of the board we are focusing on and only use the outline as a pointer to briefly show what
   * the instructor is describing"). A beat's `scope` (snapshot `instructor.scope.names`) dims the
   * PWR board outside those regions; the beat's own highlighted control is always lit, so dimming
   * never swallows the control the line asks for. A chat line's `point` outlines components for one
   * brief cue when the line appears (renderChat) and again when the player clicks the line.
   * Live instructed content only: free play never scopes, and the finish card, End, Retry and any
   * stop clear both (the snapshot's scope is null outside a running scenario). */
  function scopeBoard() {
    return (ui.plant === 'pwr' && RD.PwrBoard && RD.PwrBoard.isMounted && RD.PwrBoard.isMounted()) ? RD.PwrBoard : null;
  }
  function renderScope(s) {
    var B = scopeBoard();
    if (!B || !B.setScope) return;
    var ins = s && s.instructor;
    var live = !!(ins && ins.scenario_id && !ins.level_complete);
    if (!live) B.clearPointers();
    var f = live ? ins.scope : null;
    cklDimAlarms(!f && (!!cklBeatSpot(s) || !!cklStepScope(s)));
    if (!f) {
      /* A WALKTHROUGH STEP'S `scope` (see the field block above `cklStepScope`). Only when no beat
       * owns the dimming. The lit set is what the glow pass has ringed, by item id. */
      var cs = cklStepScope(s);
      /* A BEAT'S SPOTLIGHT (OWNER, 2026-11-13: "Should we consider dimming the board for a few seconds
       * to show the important parts of what's happening in the moment?"). The glow pass has ringed
       * only the beat row's targets (`cklSubstepHl`), so lighting what is ringed and nothing else IS
       * the spotlight: no `scope` context, no tag, and it applies on a step that authors no scope. */
      if (cklBeatSpot(s)) {
        var spot = cklLitItems();
        B.setScope({ names: [], lit: [], ids: spot.press.concat(spot.steady, spot.panel), spot: 1 });
        return;
      }
      if (!cs) { B.setScope(null); return; }
      var litNow = cklLitItems();
      var csA = cklActiveStep(s);
      B.setScope({ names: cs, lit: [], ids: litNow.press.concat(litNow.steady, litNow.panel), tag: !!(csA && csA.st.tag) });
      return;
    }
    var hl = ins.highlight && ins.highlight.control_label;
    B.setScope({ names: f.names || [], lit: hl ? [hl] : [] });
  }
  function chatPoint(names) {
    var B = scopeBoard();
    if (B && B.pointAt && names && names.length) B.pointAt(names);
  }
  // Locate a control group on the RBMK/BWR plant display by its .cg-l label,
  // switching to the owning view tab when it is not on the active one.
  function findPdControl(label, viewHint) {
    if (label === 'SCRAM' || label === 'AZ-5') return $('pdScram');
    function onBar() {
      var els = document.querySelectorAll('#pdCtlRow .cg-l');
      for (var i = 0; i < els.length; i++) if (els[i].textContent.trim() === label) return els[i].closest('.cg');
      return null;
    }
    var el = onBar();
    if (el) return el;
    var views = viewHint ? [viewHint] : ['primary', 'secondary'];
    for (var v = 0; v < views.length; v++) {
      var groups = viewControls(views[v]);
      for (var g = 0; g < groups.length; g++) {
        if (groups[g].l === label) { setView(views[v]); return onBar(); }
      }
    }
    return null;
  }

  // ---- Level Complete (Gameplay §7.3) — a scenario/walkthrough finished; offer
  // Continue (dismiss) / Retry / Rewind per the beat's authored action set.
  var lastLcKey = null;
  function renderLevelComplete(s, lc) {
    var key = lc.title + '|' + lc.outcome + '|' + (lc.actions || []).join(',');
    if (key === lastLcKey) return;      // keep the buttons stable across renders
    lastLcKey = key;
    recordCompletion();                 // progression (hook flag, completed lists)
    var btns = (lc.actions || []).map(function (a) {
      var lbl = a === 'continue' ? 'Continue' : a === 'retry' ? '↺ Retry' : '⏪ Rewind';
      return '<button class="btn" data-lc="' + a + '">' + lbl + '</button>';
    }).join(' ');
    // The endpoint beat's commentary used to be covered instantly by this
    // panel — every mission's payoff paragraph went unread (playtest fix).
    var msg = s && s.instructor && s.instructor.message;
    var cur = $('instrCurrent'); cur.classList.remove('instr-standby');
    cur.innerHTML = (msg ? '<div class="lc-msg">' + mesc(msg) + '</div>' : '') +
      '<div class="lc-panel"><div class="lc-title">🏁 ' + mesc(lc.title) + '</div>' +
      (lc.outcome ? '<div class="m-note">' + mesc(lc.outcome) + '</div>' : '') +
      '<div class="lc-actions">' + btns + '</div>' +
      // Ask at endpoints, not only from a button (#438, spec §10): a completion point is
      // when the user has an opinion and no task in flight. A quiet offer, not a modal.
      '<div class="fb-hint lc-fb">Something read wrong, or an idea? ' +
      '<button class="btn" data-lc="feedback">Send feedback</button></div></div>';
    setFocus('instructor');
  }
  function levelCompleteAction(a) {
    // Feedback offer on the completion card (#438) — opens the form and leaves the
    // card standing, so Continue/Retry are still there when the form closes.
    if (a === 'feedback') { openFeedback(); return; }
    // Rewind from a failure card opens the picker like every other ⏪ (#137), so
    // escaping back to the decision point is one click on it rather than repeated
    // presses walking backwards. The commentary queue is dropped at the pick.
    if (a === 'rewind') { lastLcKey = null; rewindPressed(); return; }
    if (a === 'retry') {
      lastLcKey = null;
      if (ui.follow) { followRetry(); return; }
      if (ui.scenario) { startScenario(ui.scenario); return; }
      if (ui.opener) { startOpener(ui.opener); return; }
      return;
    }
    // continue — if this was a campaign mission, chain straight into the next
    // one (the Learn→Apply loop stays unbroken); otherwise dismiss to free play.
    lastLcKey = null;
    var finished = ui.scenario || (ui.follow && ui.follow.id);
    if (ui.follow) { ui.follow = null; cmd({ action: 'stop_follow' }); }
    else { ui.scenario = null; ui.opener = null; cmd({ action: 'stop_scenario' }); }
    var c = campaign();
    if (c && finished && campaignMissions(c).some(function (m) { return m.id === finished; })) {
      var nxt = campaignFrontier();
      if (nxt) { startMission(nxt); refreshMissionSelect(); return; }
    }
    if (latest) renderInstructor(latest);
  }
  // Retry a walkthrough — start_follow itself resets to the procedure's `from` state.
  function followRetry() {
    var pr = curFollowProc(); if (!pr) return;
    chartBuf = []; smoothed = {}; seriesHot = {};
    cmd({ action: 'start_follow', procedure_id: pr.id });
    buildAutomate();
    setFocus('instructor', true);
  }

  // ---- Progression persistence (Gameplay §7.5) — one localStorage key,
  // guarded for file:// and storage-disabled environments.
  function progress() {
    try { return JSON.parse(localStorage.getItem('rd_progress')) || {}; } catch (e) { return {}; }
  }
  function saveProgress(patch) {
    try {
      var p = progress();
      Object.keys(patch).forEach(function (k) { p[k] = patch[k]; });
      localStorage.setItem('rd_progress', JSON.stringify(p));
    } catch (e) { /* progression simply doesn't persist */ }
  }
  function recordCompletion() {
    var p = progress();
    if (ui.scenario) {
      var cs = p.completed_scenarios || [];
      if (cs.indexOf(ui.scenario) === -1) cs.push(ui.scenario);
      var patch = { completed_scenarios: cs };
      saveProgress(patch);
    } else if (ui.follow) {
      var cp = p.completed_procedures || [];
      if (cp.indexOf(ui.follow.id) === -1) { cp.push(ui.follow.id); saveProgress({ completed_procedures: cp }); }
    } else if (ui.opener) {
      /* #816: an opener's finish is a completion too — the Main Menu's Start-here card reads it
       * to stop offering the opener as the first thing to do. */
      var co = p.completed_openers || [];
      if (co.indexOf(ui.opener) === -1) { co.push(ui.opener); saveProgress({ completed_openers: co }); }
    }
    refreshMissionSelect();
  }
  /* A LIVE WALKTHROUGH'S FINISH WAS NEVER RECORDED (#816, measured): completed_procedures was
   * written only by the retired Follow path, so the walkthrough list's ✓ could never appear for
   * the checklist legs the Main Menu actually starts. Called on every render of a complete card;
   * the indexOf makes it a one-time write. */
  function noteLegComplete(id) {
    if (!id) return;
    var cp = progress().completed_procedures || [];
    if (cp.indexOf(id) !== -1) return;
    cp.push(id); saveProgress({ completed_procedures: cp });
    refreshMissionSelect();
  }

  // ---- Campaign (Path 3 wrapper — Blueprint/pwr_training_campaign.md) ----
  // Missions reference scenarios / procedures by id; completion derives from
  // the same rd_progress record recordCompletion() already writes. Every
  // mission is playable from the start (user direction, 2026-07-07): the
  // campaign is a recommended ORDER with progress markers, not a gate.
  // Helpers take an optional engine key so the Plant & Mission window can show
  // a plant that isn't the active one; default is the running engine.
  // the ENGINE id for the service (PWR2 parallel phase: board 'pwr', engine 'pwr2')
  function engId(key) { var e = ENGINES[key || ui.engineKey]; return (e && e.engine) || (e && e.plant); }
  // ...and the inverse seam: snapshots from the service carry plant_id 'pwr2' while the
  // parallel phase wears the pwr BOARD — normalize wherever a snapshot id meets ui.plant,
  // or the foreign-snapshot guards refuse to render and the catch-up path installs a plant
  // id no profile table has (both measured at the first boot).
  function uiPlantOf(id) { return id === 'pwr2' ? 'pwr' : id; }
  function campaign(key) { return (RD.CAMPAIGNS || {})[ENGINES[key || ui.engineKey].plant] || null; }
  function campaignMissions(c) {
    var out = [];
    (c.acts || []).forEach(function (a) { a.missions.forEach(function (m) { out.push(m); }); });
    return out;
  }
  function missionArtifact(m, key) {
    if (m.kind === 'scenario') return (RD.SCENARIOS || {})[m.id] || null;
    return (((RD.MANUAL_PROCEDURES || {})[key || ui.engineKey]) || []).filter(function (x) { return x.id === m.id; })[0] || null;
  }
  function missionDone(m, p) {
    var list = m.kind === 'scenario' ? (p.completed_scenarios || []) : (p.completed_procedures || []);
    return list.indexOf(m.id) !== -1;
  }
  function startMission(m) {
    if (m.kind === 'scenario') startScenario(m.id); else followProcedure(m.id);
  }
  // The next incomplete mission (the "frontier"), or null when all complete.
  // Gated missions are skipped: "Continue campaign" must never start something
  // this channel does not offer (#241).
  function campaignFrontier(key) {
    var c = campaign(key); if (!c) return null;
    var p = progress();
    var ms = campaignMissions(c).filter(missionOn);
    for (var i = 0; i < ms.length; i++) if (!missionDone(ms[i], p)) return ms[i];
    return null;
  }
  function campaignHtml(key) {
    var c = campaign(key);
    if (!c) return '<div class="m-note">No campaign is offered for this plant.</div>';
    var p = progress();
    // Progress counts what is OFFERED, so "12 / 12 missions" stays true on a
    // channel that ships a subset rather than reading as a permanent shortfall.
    var ms = campaignMissions(c).filter(missionOn);
    if (!ms.length) return soonPanel('campaign');
    var doneCount = ms.filter(function (m) { return missionDone(m, p); }).length;
    var frontier = null;
    var h = '<div class="camp-head"><div class="camp-title">' + mesc(c.title) + '</div>' +
      '<div class="m-note">' + mesc(c.tagline) + '</div>' +
      '<div class="camp-progress"><span class="mono">' + doneCount + ' / ' + ms.length + ' missions</span>' +
      '<div class="camp-bar"><div class="camp-fill" style="width:' + (ms.length ? Math.round(100 * doneCount / ms.length) : 0) + '%"></div></div></div>';
    if (doneCount < ms.length) h += '<button class="btn camp-continue" data-camp-continue="1">▶ ' + (doneCount ? 'Continue campaign' : 'Begin campaign') + '</button>';
    else h += '<div class="camp-done">🏆 Campaign complete — Senior Reactor Operator</div>';
    h += '</div>';
    (c.acts || []).forEach(function (a) {
      var acted = a.missions.filter(missionOn);
      if (!acted.length) return;          // an act with nothing offered is not an empty heading
      h += '<div class="camp-act">' + mesc(a.title) + '</div>';
      acted.forEach(function (m) {
        var art = missionArtifact(m, key);
        var title = m.title || (art && art.title) || m.id;
        var done = missionDone(m, p);
        // Everything is playable from the start (user direction): the campaign
        // is a recommended ORDER, not a gate. The frontier marker (▶) still
        // shows "you are here"; undone later missions get ○.
        var isFrontier = !done && !frontier; if (isFrontier) frontier = m;
        var mark = done ? '✓' : (isFrontier ? '▶' : '○');
        h += '<div class="camp-mission' + (done ? ' done' : isFrontier ? ' next' : '') + '">' +
          '<span class="camp-mark">' + mark + '</span>' +
          '<span class="camp-mtitle">' + mesc(title) + '</span>' +
          (m.teaches ? '<span class="camp-teaches">' + mesc(m.teaches) + '</span>' : '') +
          '<button class="btn" data-camp-start="' + m.kind + ':' + m.id + '">' + (done ? '↺ Replay' : '▶ Start') + '</button>' +
          '</div>';
      });
    });
    var bonus = (c.bonus || []).filter(missionOn);
    if (bonus.length) {
      h += '<div class="camp-act">Bonus</div>';
      bonus.forEach(function (m) {
        var art = missionArtifact(m, key);
        h += '<div class="camp-mission">' +
          '<span class="camp-mark">★</span>' +
          '<span class="camp-mtitle">' + mesc((art && art.title) || m.id) + '</span>' +
          (m.teaches ? '<span class="camp-teaches">' + mesc(m.teaches) + '</span>' : '') +
          '<button class="btn" data-camp-start="' + m.kind + ':' + m.id + '">▶ Start</button>' +
          '</div>';
      });
    }
    return h;
  }

  // ============================================== Plant & Mission window
  // The plant + mode selector (Sim tab → ⚛️ Plant & Mission…). Selection order:
  // pick the plant (left column), then the mode (Free Play / Campaign /
  // Scenarios / Walkthroughs), then the specific start. Nothing changes in the
  // running sim until a start button is pressed.
  var msel = { engine: 'pwr2', mode: null, init: null };   /* mode null = the category list (#816) */   /* the shipped plant (2026-08-26) */
  /* The window PAUSES, and closing it resumes *(OWNER DIRECTIVE, 2026-08-11: "The menu
   * should freeze the plant but when you close the menu it should unfreeze the plant.")*.
   *
   * I briefly made it run behind the window, reading "the sim should not start paused" as
   * being about the load moment. That was wrong and the owner corrected it: freeze while
   * the menu is up, unfreeze on close. openModal/closeModal already express exactly that —
   * closeModal releases this hold and restarts the plant when no other hold is standing. */
  // `?mmode=` picks a category at open (dev/screenshots/gates); without it every open is the list.
  function urlMenuMode() {
    var m = /[?&]mmode=(free|campaign|scenarios|walkthroughs|lessons|accidents)/.exec(location.search || '');
    return m ? m[1] : null;
  }
  // `mode` opens straight at a category ('walkthroughs' from the idle bar, "← All walkthroughs"
  // and the old ?tab=checklists link, #818); a click event or nothing opens the list.
  function openMissionSelect(mode) {
    msel.engine = ui.engineKey;
    msel.init = ui.initState;
    msel.mode = (typeof mode === 'string' && mode) || urlMenuMode();
    renderMissionSelect();
    openModal('missionOverlay');
  }
  /* A FEW SECONDS, then gone *(OWNER DIRECTIVE, 2026-08-11: "a tooltip should point to the
   * button that opens it again. The tooltip should only show up for a few seconds.")*.
   * Armed only by the on-load open, so it fires once per session and never interrupts a
   * player who opened the window deliberately and knows where it is. */
  var missionTipArmed = false, missionTipT = null;
  /* AIM THE ▲ AT THE BUTTON IT NAMES (quality pass, 2026-09-11). #689 moved this bubble up to
   * sit under .sim-tools, which fixed the vertical half and left the horizontal half wrong: the
   * bubble is the full width of the panel row and Main Menu is at its RIGHT end, so a centred
   * glyph lands nowhere near it — MEASURED at a 1500 px viewport, arrow centre x 1252.7 against
   * a button box of 1380.2–1449.0, i.e. 128 px out, over the middle of the speed bar. Under the
   * full-width .sim-status bar this tip used to follow, centred was correct; it stopped being
   * correct the moment the target became one button in a six-button row.
   *
   * MEASURED, not computed from constants: ⛶ is the row's end-cap, the labels differ per build,
   * and #689's own note says a seventh named tool re-lays the row out — so a hard-coded
   * padding-right would be a number that rots. Read AFTER `hidden = false`, or the rects are all
   * zero. Silently does nothing if either node is missing; the CSS falls back to 50 %. */
  function aimMainMenuTip(tip) {
    var b = $('mainMenuBtn'); if (!b || !tip) return;
    var bb = b.getBoundingClientRect(), tb = tip.getBoundingClientRect();
    if (!bb.width || !tb.width) return;
    /* The ▲ is hidden (CSS): below the speed bar it sat under 600x and read as pointing at it. Main Menu wears a ring instead. */
    var par = tip.offsetParent;   // the tip is an overlay (#818): sit it under the button row
    /* ...AND UNDER THE SPEED BAR (S-4, #653). The speed bar starts ~10 px below the tools row and
     * Main Menu sits right above its 60x / 600x buttons, so a bubble hugging the tools row covered
     * ▶ and all six [data-speed] buttons for 6 s (MEASURED 1600x1000: tip 1243,93 338x34 over
     * y 98-128); a layman read the running 1x clock as stopped, pressed ▶, and paused the plant.
     * The ▲ keeps the button's column; the bubble clears the transport controls. */
    var bottom = bb.bottom, sel = '#playBtn,[data-speed]', ctl = document.querySelectorAll(sel);
    for (var i = 0; i < ctl.length; i++) { var cb = ctl[i].getBoundingClientRect(); if (cb.width && cb.bottom > bottom) bottom = cb.bottom; }
    if (par) tip.style.top = Math.round(bottom - par.getBoundingClientRect().top + 2) + 'px';
  }
  function closeMissionSelect() {
    closeModal('missionOverlay');
    if (!missionTipArmed) return;
    missionTipArmed = false;
    var tip = $('mainMenuTip'); if (!tip) return;
    tip.hidden = false;
    aimMainMenuTip(tip);
    var mmb = $('mainMenuBtn'); if (mmb) mmb.classList.add('mm-ring');
    clearTimeout(missionTipT);
    missionTipT = setTimeout(function () { tip.hidden = true; if (mmb) mmb.classList.remove('mm-ring'); }, 6000);
    markSeen('session');
  }
  // Called whenever something that the mission window displays has changed
  // (completion marks, the active-scenario card): re-render it if it is open.
  // Was `buildTraining`, a leftover from the retired Training tab — renamed
  // 2026-07-27b (#158) now that it does exactly one thing and says so.
  function refreshMissionSelect() {
    if (!$('missionOverlay').hidden) renderMissionSelect();
  }
  function scenariosFor(key) {
    var e = ENGINES[key];
    return Object.keys(RD.SCENARIOS || {}).filter(function (id) {
      var s = RD.SCENARIOS[id];
      if (s.plant_id !== e.plant) return false;
      // RBMK scenarios pin a design version; show each under its own card only
      if (e.plant === 'rbmk' && s.design_version && s.design_version !== e.dv) return false;
      return true;
    });
  }
  function procsFor(key) {
    return ((RD.MANUAL_PROCEDURES || {})[key] || []).filter(function (x) { return !x.narrative; });
  }
  // ---- Feature flags (#241) — what THIS channel offers -------------------
  // Gated content is still in the build; the window simply does not list it,
  // and an area with nothing left to list says COMING SOON in its place rather
  // than showing an empty tab. Resolution lives in site/flags.js; if that file
  // is absent (an old harness page) everything falls back to visible, which is
  // the pre-#241 behaviour.
  function flagOn(id) { return !RD.Flags || RD.Flags.on(id); }
  function missionOn(m) { return flagOn(m.kind + ':' + m.id); }
  /* THE CHAIN HANDOFF IS A ROUTE INTO A WALKTHROUGH AND IT WAS THE ONE THAT WAS NOT GATED
   * *(OWNER, 2026-09-15: "I found a way to play the locked walkthroughs in the live version.
   * when finishing the mode 5-3 walkthrough it produces a button at the bottom that brings you
   * to the next walkthrough. it works and brings up the mode 3-1 walkthrough which should be
   * locked.")*. `3dd462f7` put five of the six legs back on `preview` *(OWNER DIRECTIVE,
   * 2026-09-15: "Release and unlock only the mode 5 to 3 walkthrough. I still need to test the
   * mode 3 to 1 and other walkthroughs.")* — and that gating only ever filtered the LISTS.
   * Measured on the public channel: `RD.Flags.on('procedure:pwr_startup')` is FALSE while
   * `pwr_heatup.next` is `'pwr_startup'`, and the finished card resolved it straight out of the
   * pool by id, so the second leg was one button press away in Alpha 1.7.4.
   *
   * THE BUTTON SIMPLY IS NOT DRAWN. No placeholder, no "coming soon" row: `site/flags.js`'s
   * whole contract is that a gated item is not OFFERED, and a panel naming the locked leg inside
   * the run card would advertise exactly what the gate exists to withhold — as well as being new
   * UI nobody asked for. The finished card keeps its `Close` button and reads as an ending.
   *
   * A FUNCTION, NOT AN INLINE CONDITION, and that is the #485 rule rather than tidiness: a
   * gating claim spelled into a render expression can only be checked by reading the source,
   * and a source scan cannot tell you the branch is REACHABLE. `RD.__dev` exposes this under
   * `?dev=1` so `verify_flags_ui` can put the real decision under both channels. */
  function nextLegFor(pr, complete) {
    if (!complete || !pr || !pr.next) return null;
    if (!flagOn('procedure:' + pr.next)) return null;
    return ((RD.MANUAL_PROCEDURES || {})[ui.engineKey] || [])
      .filter(function (x) { return x.id === pr.next; })[0] || null;
  }
  function soonPanel(area) {
    return '<div class="mp-soon"><div class="mp-soon-tag">COMING SOON</div>' +
      '<div class="m-note">' + mesc(RD.Flags ? RD.Flags.soon(area) : '') + '</div></div>';
  }
  function renderMissionSelect() {
    /* STEP 1, THE PLANT COLUMN, IS GONE *(OWNER, 2026-09-09, #675 section A / #688: "Remove
     * the plant selection column from the plant and mission menu.")*. Measured on a dev build
     * before removing it: five cards, of which `pwr` (retired) and `pwr2` were selectable and
     * rbmk_pre / rbmk_post / bwr were greyed COMING SOON placards. On a PUBLISHED build the
     * retired engine's script tags are gone (#523), so the column offered ONE choice and three
     * things you cannot click — the orphan-control shape DESIGN_CRITERIA Q3 vetoes.
     *
     * `msel.engine` STAYS. It is seeded from ui.engineKey in openMissionSelect() and read by
     * all four content builders and by the Start button's switchEngine() — it is simply no
     * longer re-pointed from inside this window; ?engine= and the fallback in boot() decide it.
     * ENGINES keeps its `soon` / `sub` / `desc` fields: nothing renders them today, and the
     * consequence to accept is that the sim no longer states anywhere that RBMK and BWR are
     * planned. Those plants are on hold; the roadmap belongs on the site, not in this window. */
    // Step 2 — the mode tabs
    /* TWO TABS *(OWNER, 2026-09-08, #660 item 19: "In the opening plant and missions screen get rid
     * of the Campaign and Scenarios tabs.")*. The campaign and scenario content and their gates
     * are untouched; the tabs are simply not offered. `?mmode=campaign|scenarios` still routes
     * for screenshots and the flags gate. */
    /* A GREEN [NEW] ON WALKTHROUGHS *(OWNER, 2026-09-09, #675 section A / #688: "Put a green
     * [NEW] next to the Walkthroughs tab in the plant and mission menu.")*. Third tuple slot,
     * so any tab can carry it and none carries it by accident.
     *
     * PERMANENT, deliberately — there is no expiry and no markSeen() on it. It MOVED to Scenarios
     * (OWNER, 2026-12-10: "Add a scenarios section to the main menu and add a new tag to it.
     * Remove all other new tags."); what follows is the Walkthroughs badge's history.
     *
     * BUT IT IS GATED ON THE TAB ACTUALLY HAVING THE CONTENT, not written `true` (quality pass,
     * 2026-09-11). MEASURED on the PUBLIC channel before this line existed: the tab read
     * "Walkthroughs NEW" — badge painted 33x14 px, rgb(121, 210, 151) — above a panel reading
     * "COMING SOON. Guided procedure walkthroughs are in final review." `walkthroughs` is
     * stage:'preview' in site/flags.js, so a public visitor gets a green "here now" over a
     * locked door. Same rule as CLAUDE.md's "a flag-gated feature is not released and gets no
     * changelog.html entry": the badge is an announcement and must not outrun the flag. */
    /* THE CATEGORY LIST (#816, OWNER DIRECTIVE 2026-10-01: "it should have a list when you first
     * open it offering free play, a walkthrough that takes you through a startup and shutdown and
     * an instructor mode … When clicking on one of these menus it shifts the list to a left hand
     * column then shows the options in that category."). The tabs became this list. `msel.mode`
     * is the picked category; null is the first view (every open resets it — openMissionSelect).
     * A category with nothing to offer on this channel is NOT LISTED (it used to be a tab over a
     * COMING SOON panel). The NEW badge is the isNew slot. The Start-here card
     * is retired: its Next mark lives in the Walkthroughs pane, its opener in the Lessons pane. */
    var cats = menuCategories();
    if (msel.mode && !cats.some(function (c) { return c.id === msel.mode; })) msel.mode = null;
    $('mpModes').innerHTML = cats.map(function (c) {
      return '<button class="mp-cat' + (msel.mode === c.id ? ' on' : '') + '" data-mmode="' + c.id + '">' +
        '<span class="mp-cat-t">' + mesc(c.name) + (c.isNew ? '<span class="mp-new">NEW</span>' : '') + '</span>' +
        '<span class="mp-cat-d">' + mesc(c.desc) + '</span></button>';
    }).join('');
    $('mpSplit').classList.toggle('picked', !!msel.mode);
    // A category click re-renders this list, which drops focus to <body>: put it back on the picked one.
    if (msel.mode && document.activeElement === document.body) {
      var onCat = $('mpModes').querySelector('.mp-cat.on'); if (onCat) onCat.focus();
    }
    renderContinue();   // Continue (#816), above the list
    // Step 3 — the picked category's content (nothing on the first view)
    $('mpContent').innerHTML =
      !msel.mode                ? '' :
      msel.mode === 'free'      ? mpFree() :
      msel.mode === 'lessons'   ? mpLessons() :
      msel.mode === 'accidents' ? mpAccidents() :
      msel.mode === 'campaign'  ? mpCampaign() :
      msel.mode === 'scenarios' ? mpScenarios() : mpWalkthroughs();
    // Step 4 — the session footer. OUTSIDE #mpContent deliberately: that element is "the
    // selected mode's content", and Reset is neither a mode nor content — it is session
    // management, offered on every channel and every tab. Putting it inside also rebuilt
    // it on every tab switch, and tripped verify_flags_ui's "public: campaign offers
    // nothing to start", which counts buttons in #mpContent as things you can start. That
    // check was right and reads correctly again with the footer where it belongs.
    /* The preset's DISPLAY name, never its id (layman pass 2026-09-28 S-7: "Reset returns the
     * plant to hot_full_power" under "Hot Full Power (Mode 1)"). Same lookup as the walkthrough
     * list's `ics`; the id is only the fallback for a preset with no label. */
    var rsEng = ENGINES[ui.engineKey] || {}, rsName = ui.initState;
    allStarts(rsEng).forEach(function (r) { if (r[0] === ui.initState) rsName = r[1]; });
    setHTML($('mpSession'),
      '<div class="m-note">Reset returns the plant to ' + mesc(rsName) +
      ' and ends anything the Instructor is running.</div>' +
      '<button class="btn mp-reset" data-mreset="arm">↺ Reset the plant</button>');
  }
  // Every starting condition the engine can be loaded at from the menu: Free Play's, then Scenarios'.
  function allStarts(e) {
    return (e.initStates || (PROFILES[e.plant] || {}).initStates || []).concat(e.scenarioStarts || []);
  }
  /* SCENARIOS (OWNER, 2026-12-10: "Add a scenarios section to the main menu … Put the new TMI start
   * in the scenarios.", #934). Mode id `accidents`: `scenarios` is the retired instructor-led pane
   * below, behind the ?mmode= door and its own area flag. No flag here. */
  function mpAccidents() {
    return (ENGINES[msel.engine].scenarioStarts || []).map(function (s) {
      return '<div class="wt-row"><div class="wt-main"><div class="wt-name">' + mesc(s[1]) + '</div>' +
        '<div class="wt-desc">' + mesc(s[2]) + '</div></div>' +
        '<button class="btn" data-mscenario="' + s[0] + '">▶ Start</button></div>';
    }).join('');
  }
  function mpFree() {
    if (!flagOn('free_play')) return soonPanel('free_play');
    var e = ENGINES[msel.engine];
    var states = e.initStates || PROFILES[e.plant].initStates;   /* per-ENGINE override (pwr2: its own five-IC registry) */
    if (!states.some(function (s) { return s[0] === msel.init; })) msel.init = e.init;
    /* the "The plant is yours…" line is gone (OWNER, 2026-09-08, #660 item 23) */
    var h = '<div class="g-section-title" style="margin-top:4px">Starting condition</div>';
    h += states.map(function (s) {
      return '<div class="init-row' + (s[0] === msel.init ? ' on' : '') + '" data-minit="' + s[0] + '">' +
        '<span class="init-dot">' + (s[0] === msel.init ? '◉' : '○') + '</span><span>' + mesc(s[1]) + '</span></div>';
    }).join('');
    h += '<button class="btn mp-start" data-mfree="1">▶ Start Free Play — ' + mesc(e.label) + '</button>';
    return h;
  }
  // NO BUTTONS IN HERE. verify_flags_ui counts things you can start inside #mpContent to
  // prove the public site offers nothing ungated, and this panel now stands where the
  // campaign used to on the plant the site actually runs.
  function freeOnlyPanel() {
    return '<div class="m-note">The guided content — campaign, scenarios and walkthroughs — ' +
      'was written against the retired engine and is being re-validated on this one. Until ' +
      'that pass runs it is <b>Free Play only</b>: every control live, every failure ' +
      'injectable, no script grading you against a plant these physics do not describe.</div>';
  }
  function mpCampaign() {
    if (ENGINES[msel.engine].freePlayOnly) return freeOnlyPanel();
    if (!flagOn('campaign')) return soonPanel('campaign');
    return '<div class="m-note" data-scanner-hint="Campaign — the guided path from first scram to a full qualification, in the recommended order. Completed missions stay replayable.">The guided path — zero to operator, in order. Every mission stays replayable.</div>' +
      campaignHtml(msel.engine);
  }
  function mpScenarios() {
    if (ENGINES[msel.engine].freePlayOnly) return freeOnlyPanel();
    if (!flagOn('scenarios')) return soonPanel('scenarios');
    var p = progress();
    var doneS = p.completed_scenarios || [];
    var all = scenariosFor(msel.engine);
    var ids = all.filter(function (id) { return flagOn('scenario:' + id); });
    // Authored-but-gated is COMING SOON; genuinely none authored keeps its own line.
    if (all.length && !ids.length) return soonPanel('scenarios');
    var h = '<div class="m-note">Instructor-led situations — one lesson each, played on this plant.</div>';
    return h + (ids.length ? ids.map(function (id) {
      var s = RD.SCENARIOS[id];
      var active = ui.scenario === id;
      return '<div class="tr-card' + (active ? ' active' : '') + '">' +
        '<div class="tr-head"><span class="tr-title">' + (doneS.indexOf(id) !== -1 ? '✓ ' : '') + mesc(s.title) + '</span></div>' +
        (s.description ? '<div class="m-note">' + mesc(s.description) + '</div>' : '') +
        '<div class="tr-actions">' + (active
          ? '<button class="btn" data-trstop="1">■ Stop scenario</button>'
          : '<button class="btn" data-trstart="' + id + '">▶ Start</button>') + '</div></div>';
    }).join('') : '<div class="m-note">No scenarios for this plant yet.</div>');
  }
  /* DOES THE WALKTHROUGHS TAB HAVE ANYTHING BEHIND IT ON THIS CHANNEL, FOR THIS PLANT?
   *
   * ONE AUTHORITY, TWO CONSUMERS: mpWalkthroughs() below decides whether to draw the list or a
   * COMING SOON panel, and renderMissionSelect's mode tuple decides whether to draw the green
   * NEW badge. Those were two independent answers until the quality pass on 2026-09-11, and they
   * disagreed on the channel that matters: the badge was the literal `true`, so the PUBLIC site
   * painted "Walkthroughs NEW" over "COMING SOON — in final review". Duplicate authority is the
   * shape DESIGN_CRITERIA Q4 vetoes, so the two gates the panel used to test inline live here and
   * both callers ask the same function. verify_flags_ui pins the pair on both channels.
   *
   * The freePlayOnly fence stays OUTSIDE this, in mpWalkthroughs: it is a different sentence to
   * the player (content authored for the retired engine, not content in review) and the badge
   * treats both the same way — nothing offered, nothing announced. */
  function walkthroughsOffered() {
    var e = ENGINES[msel.engine] || {};
    if (e.freePlayOnly && !(RD.MANUAL_PROCEDURES || {})[msel.engine]) return false;
    if (!flagOn('walkthroughs')) return false;
    var all = procsFor(msel.engine);
    return !(all.length && !all.filter(function (x) { return flagOn('procedure:' + x.id); }).length);
  }
  /* ---- CONTINUE + START HERE / NEXT UP (#816, OWNER 2026-10-01: "Do one and 2+ the returning
   * flag") ---------------------------------------------------------------------------------------
   * Telemetry 2026-09-01..10-01: 66 % of sessions start at Hot Full Power because it is this
   * window's default, and the guided opener — offered only on the idle Instructor tab — had 3
   * starts. So the top of the window now says what to do first.
   *
   * The Start-here card that first answered it is RETIRED by the category list (#816, owner
   * 2026-10-01, quoted at renderMissionSelect): its Next mark is in the Walkthroughs pane, its
   * opener in the Lessons pane, and Continue stays in #mpStart, OUTSIDE #mpContent, for the
   * #mpSession reason. A GATED LEG IS NEVER OFFERED (OWNER 2026-09-15, see nextLegFor): every leg
   * passes walkthroughsOffered() and flagOn('procedure:<id>'); the opener passes flagOn('openers').
   * The decisions are FUNCTIONS (menuCategories, menuNextLegId) so verify_flags_ui can put them
   * under both channels (#485 rule). */
  function menuCta(to) {
    var t = window.RD && RD.Telemetry; if (!t) return;
    try {
      var coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
      t.event('cta_click', { to: to, device: coarse ? 'coarse' : 'fine', width: t.widthBucket() });
    } catch (e) { /* never break the menu */ }
  }
  function openerForEngine(key) {
    if (!flagOn('openers')) return null;
    var pid = engId(key), all = RD.OPENERS || {};
    for (var k in all) if (all[k].plant_id === pid) return all[k];
    return null;
  }
  // The legs in chain order: the pool's first leg, then each `next` (pwr2's round trip; the loop
  // back to the first leg ends it). A pool without `next` pointers is taken in list order.
  function legChain(key) {
    if (!walkthroughsOffered()) return [];
    var all = procsFor(key); if (!all.length) return [];
    var by = {}; all.forEach(function (x) { by[x.id] = x; });
    var out = [], cur = all[0], seen = {};
    while (cur && !seen[cur.id]) { seen[cur.id] = 1; out.push(cur); cur = cur.next ? by[cur.next] : null; }
    if (out.length < 2) out = all;
    return out.filter(function (x) { return flagOn('procedure:' + x.id); });
  }
  /* THE OWNER'S "INSTRUCTOR MODE", NAME UNDECIDED (#816). One constant, so renaming it is one line. */
  var LESSONS_NAME = 'Lessons';
  /* The first view's rows, in order. A category is listed only when this channel offers it:
   * Free Play on its area flag, Walkthroughs on walkthroughsOffered() (the same authority the NEW
   * badge has always used), Lessons on the `openers` area flag — its pane says "more coming" when
   * the flag is on and this plant has no opener yet. Campaign and Scenarios are not offered
   * (#660 item 19) and appear only through the `?mmode=` door, as before. */
  function menuCategories() {
    var c = [];
    /* THE ORDER IS THE OWNER'S *(2026-12-11: "Put FreePlay first then scenarios, then walk-throughs
     * and then the training one. Also add a concise one line description of each of these sections.")*,
     * over 2026-10-01's "Put the lesson first." Each line fits one row at the menu's own width. */
    if (flagOn('free_play')) c.push({ id: 'free', name: 'Free Play', desc: 'Pick a starting condition and run the plant your own way.' });
    if (ENGINES[msel.engine].scenarioStarts) c.push({ id: 'accidents', name: 'Scenarios', desc: 'Recreate a famous accident, then try to save the plant.', isNew: true });
    if (walkthroughsOffered()) c.push({ id: 'walkthroughs', name: 'Walkthroughs', desc: 'Long, step-by-step guides through major evolutions, such as a full startup.' });
    if (flagOn('openers')) c.push({ id: 'lessons', name: LESSONS_NAME, desc: 'Short guided sessions with the Instructor. Best if you are new.' });
    if (/[?&]mmode=/.test(location.search || '')) {
      c.push({ id: 'campaign', name: 'Campaign', desc: 'The retired guided path (dev door).' },
             { id: 'scenarios', name: 'Instructor scenarios', desc: 'Instructor-led situations (dev door).' });
    }
    return c;
  }
  /* THE SIX LEGS AS THE PLAYER IS OFFERED THEM (#816): "Startup Part N" / "Shutdown Part N", a
   * plain line on what each covers, and the Mode it starts and ends in. Drafted from each
   * procedure's own title and purpose in ui/manual_procedures.js; the procedure's title stays
   * the in-run heading. pwr2 only — another plant's pool keeps its titles. A part keeps its
   * number when a neighbour is gated, because the number is the leg's place in the cycle. */
  var WT_PARTS = {
    pwr_heatup:      { group: 'Startup', part: 1, modes: 'Mode 5, Cold Shutdown → Mode 3, Hot Standby',
                       desc: 'Heat the plant up with the coolant pumps alone. The reactor stays shut down.' },
    pwr_startup:     { group: 'Startup', part: 2, modes: 'Mode 3, Hot Standby → Mode 1, At Power',
                       desc: 'Start the reactor, bring power up past 5 % and put the turbine on line.' },
    pwr_raise_power: { group: 'Startup', part: 3, modes: 'Starts and ends in Mode 1, At Power',
                       desc: 'Raise power in stages to full power. The turbine leads and the rods follow.' },
    pwr_hold_power:  { group: 'Full Power', name: 'Hold Full Power', modes: 'Starts and ends in Mode 1, At Power',   /* #932 */
                       desc: 'Hold full power while xenon builds up and cools the plant. Three boron dilutions buy rod travel, and you spend it holding the temperature.' },
    pwr_lower_power: { group: 'Shutdown', part: 1, modes: 'Starts and ends in Mode 1, At Power',
                       desc: 'Lower power in stages from full power to 15 MWe. The turbine leads and the rods follow.' },
    pwr_shutdown:    { group: 'Shutdown', part: 2, modes: 'Mode 1, At Power → Mode 3, Hot Standby',
                       desc: 'Take the load off the generator, shut the reactor down, and check the steam dump carries the leftover heat.' },
    pwr_cooldown:    { group: 'Shutdown', part: 3, modes: 'Mode 3, Hot Standby → Mode 5, Cold Shutdown',
                       desc: 'Cool the plant down until residual heat removal (RHR) carries the heat.' }
  };
  /* HOW LONG EACH TAKES, in minutes of the player's time *(OWNER, 2026-12-11: "does each walk-through tell
   * you about how long it will take the user to get through it?")*. MEASURED 2026-12-11: the clock time the
   * plant needs at the speeds the walkthrough sets, plus reading its text at 200 words a minute and 5 s an
   * action (an estimate), rounded up to 5. A first run can take longer. */
  var WT_MINS = { pwr_heatup: 15, pwr_startup: 25, pwr_raise_power: 20, pwr_hold_power: 10, pwr_lower_power: 10,
                  pwr_shutdown: 5, pwr_cooldown: 15, pwr_tmi2_meltdown: 15 };
  function legPart(engKey, id) { return engKey === 'pwr2' ? (WT_PARTS[id] || null) : null; }
  // The name a leg is OFFERED under: "Startup Part 2" where it has one, else the procedure title.
  function legName(engKey, pr) {
    var p = pr && legPart(engKey, pr.id);
    return p ? (p.name || p.group + ' Part ' + p.part) : (pr ? pr.title : '');
  }
  // The first unfinished offered leg, in chain order — the Walkthroughs pane's "Next" (it was
  // the Start-here card's). legChain() already drops every gated leg, so a gated leg is never Next.
  function menuNextLegId(key) {
    var doneP = progress().completed_procedures || [];
    var nx = legChain(key || msel.engine).filter(function (x) { return doneP.indexOf(x.id) === -1; })[0];
    return nx ? nx.id : null;
  }
  function renderContinue() {
    var el = $('mpStart'); if (!el) return;
    var h = '', a = readAutosave();
    if (a) {
      h += '<div class="mp-sh-row"><button class="btn mp-sh-main" data-mcontinue="1">▶ Continue — ' +
        mesc(autosaveLabel(a)) + ', saved ' + mesc(agoText(a.savedAt)) + '</button></div>';
    }
    el.innerHTML = h;
    el.hidden = !h;
  }
  /* The Lessons pane: the guided opener for this plant (#811). Copy keyed by opener id; an opener
   * with no entry falls back to its own `offer` line, so a new one is never blank. */
  var LESSON_COPY = {
    opener_pwr2_hfp: { mins: 'About 5 minutes',
      desc: 'The Instructor walks you through the plant at full power: cut the load, move the rods, change the pressure, then trip the reactor.' }
  };
  function mpLessons() {
    var op = openerForEngine(msel.engine);
    if (!op) return '<div class="m-note">More lessons are on the way.</div>';
    var cp = LESSON_COPY[op.id] || { mins: '', desc: op.offer || '' };
    var done = (progress().completed_openers || []).indexOf(op.id) !== -1;
    return '<div class="wt-row"><div class="wt-main">' +
      '<div class="wt-name">' + (done ? '✓ ' : '') + mesc(op.title) +
      (cp.mins ? '<span class="wt-modes"> · ' + mesc(cp.mins) + '</span>' : '') + '</div>' +
      '<div class="wt-desc">' + mesc(cp.desc) + '</div></div>' +
      '<button class="btn" data-mopener="' + mesc(op.id) + '">▶ Start</button></div>';
  }
  function mpWalkthroughs() {
    /* #244/#526 (owner-ruled 2026-08-31): walkthroughs run the validated procedure artifact
     * itself, and the pwr2 pool is authored and gated ON this plant — so an engine with its
     * own MANUAL_PROCEDURES pool is exempt from the freePlayOnly fence here. Campaign and
     * scenarios keep the fence until the #525 compatibility pass. */
    if (ENGINES[msel.engine].freePlayOnly && !(RD.MANUAL_PROCEDURES || {})[msel.engine]) return freeOnlyPanel();
    if (!walkthroughsOffered()) return soonPanel('walkthroughs');
    var p = progress();
    var all = procsFor(msel.engine);
    var procs = all.filter(function (x) { return flagOn('procedure:' + x.id); });
    var doneP = p.completed_procedures || [];
    var nextId = menuNextLegId(msel.engine);
    /* WALKTHROUGHS *(OWNER, 2026-09-08, #660 items 21-22)*: the list is the plant's checklist
     * pool; picking one loads its starting condition (`from`) and starts it in the Instructor
     * tab. The old Follow-in-Instructor buttons are gone. */
    var ics = {}; (ENGINES[msel.engine].initStates || []).forEach(function (r) { ics[r[0]] = r[1]; });
    /* A leg can start at a preset free play does not offer (pwr2's `low_power`, the startup's hand-off
     * state), which left its row with no "starts at". Name it from the plant family's list instead. */
    (((PROFILES[ENGINES[msel.engine].plant] || {}).initStates) || []).forEach(function (r) { if (!ics[r[0]]) ics[r[0]] = r[1]; });
    /* IN GROUPS (OWNER, 2026-09-28: "Maybe start grouping the walkthroughs. Ie startup, shutdown,
     * TMI"), and since #816 the two cycle groups name their legs "Startup Part N" from WT_PARTS. A
     * leg no group names (another plant's pool, or a leg added later and not placed yet) falls into
     * a trailing group, so nothing can drop off the list. */
    var GROUPS = msel.engine === 'pwr2' ? [
      { title: 'Startup', note: 'Cold Shutdown to full power.',
        ids: ['pwr_heatup', 'pwr_startup', 'pwr_raise_power'] },
      { title: 'Full Power', note: 'Run the plant at full power.',
        ids: ['pwr_hold_power'] },
      { title: 'Shutdown', note: 'Full power back to Cold Shutdown.',
        ids: ['pwr_lower_power', 'pwr_shutdown', 'pwr_cooldown'] },
      { title: 'Incidents', note: 'Real events, replayed on this plant.',
        ids: ['pwr_tmi2_meltdown'] }
    ] : [];
    function row(x) {
      var part = legPart(msel.engine, x.id), isNext = x.id === nextId;
      var from = x.from && ics[x.from] ? ics[x.from] : null;
      var sub = part ? part.modes : (from ? 'Starts at ' + from : '');
      var mins = msel.engine === 'pwr2' && WT_MINS[x.id];
      if (mins) sub = 'About ' + mins + ' minutes' + (sub ? ' · ' + sub : '');
      return '<div class="wt-row' + (isNext ? ' wt-next' : '') + '" data-wtrow="' + mesc(x.id) + '"><div class="wt-main">' +
        '<div class="wt-name">' + (doneP.indexOf(x.id) !== -1 ? '✓ ' : '') + mesc(legName(msel.engine, x)) +
        (isNext ? '<span class="wt-next-tag">NEXT</span>' : '') + '</div>' +
        (part ? '<div class="wt-desc">' + mesc(part.desc) + '</div>' : '') +
        (sub ? '<div class="wt-modes">' + mesc(sub) + '</div>' : '') + '</div>' +
        '<button class="btn" data-wtstart="' + mesc(x.id) + '"' + (isNext ? ' data-mcta="start_leg"' : '') + '>▶ Start</button></div>';
    }
    var h = '<div class="m-note">' + (GROUPS.length
      ? 'A startup takes the plant from Cold Shutdown to full power; a shutdown brings it back. '
      : 'Work down the list. ') +
      'Take the parts in order: each offers the next when it finishes. Each part loads its own ' +
      'starting condition, so you can also begin at most of them directly.</div>';
    var placed = {};
    GROUPS.forEach(function (g) {
      var rows = procs.filter(function (x) { return g.ids.indexOf(x.id) !== -1; });
      rows.forEach(function (x) { placed[x.id] = 1; });
      if (rows.length) h += '<div class="wt-group"><span class="wt-group-t">' + mesc(g.title) + '</span>' +
        '<span class="m-note"> · ' + mesc(g.note) + '</span></div>' + rows.map(row).join('');
    });
    var rest = procs.filter(function (x) { return !placed[x.id]; });
    if (GROUPS.length && rest.length) h += '<div class="wt-group"><span class="wt-group-t">More</span></div>';
    return procs.length ? h + rest.map(row).join('') : h + '<div class="m-note">No walkthroughs for this plant.</div>';
  }

  // THE SELECTION SCREEN IS GONE *(OWNER DIRECTIVE, 2026-08-11: "The plant and mission menu
  // should be up when the sim page is loaded.")*. It asked which plant and which activity,
  // then handed off to the Plant & Mission window for everything except free play — so the
  // window now does the whole job and the extra surface is removed rather than left
  // unreachable. Its one genuinely new idea, Resume-for-a-returning-visitor, is not lost:
  // the window opens on the plant and mode the player last used, because `msel` is seeded
  // from `ui` in openMissionSelect().

  /* Coach marks — PERSISTENT unvisited dots, not a timed tour (#443, spec §9).
   * A tooltip that fades gets dismissed by the click the user was already making
   * and is then gone for ever; a dot waits until they are curious and retires
   * itself the first time they open the thing. Exactly three, by ruling: the
   * mission door, Checklists, and Feedback. The `session` key still names the first
   * of those; its ELEMENT moved from the retired #simStatus bar to #mainMenuBtn at
   * #689, and the localStorage key is untouched so a returning player keeps the
   * dot they already retired. */
  /* Panel state across sessions (#439, spec §14-7 — OWNER SELECTION 2026-08-10 from the
   * options presented: "Persist panel state"). Which tab was open and whether the
   * Instructor was folded are the player's arrangement of their own control room, and
   * re-making it every launch is the same class of annoyance as re-dragging a splitter
   * (which HAS been persisted since the board's splitters landed). Deliberately NOT
   * persisted: plant state, which has never been autosaved, and the tools/instructor
   * split while content is live — a scenario decides that. */
  var PANEL_KEY = 'rd_panel_state';
  function savePanelState() {
    try {
      var tab = document.querySelector('#tabbar button.on');
      var card = $('instructorCard');
      localStorage.setItem(PANEL_KEY, JSON.stringify({
        tab: tab ? tab.getAttribute('data-tab') : null,
        instr: !card ? null : card.classList.contains('mini') ? 'mini'
          : card.classList.contains('expanded') ? 'expanded' : 'collapsed'
      }));
    } catch (e) { /* private mode */ }
  }
  function restorePanelState() {
    /* THE STARTING STATE IS APPLIED FIRST AND UNCONDITIONALLY. It used to sit after an
     * `if (!st) return`, so a visitor with nothing saved — a first visit, a cleared
     * browser — never reached it and got the markup's default, which is `collapsed`. The
     * one case the directive is about was the one case that skipped it. */
    applyFocus(true, true);
    var st;
    try { st = JSON.parse(localStorage.getItem(PANEL_KEY) || 'null'); } catch (e) { return; }
    if (!st) return;
    if (st.tab) {
      var b = document.querySelector('#tabbar [data-tab="' + st.tab + '"]');
      // A tab that no longer exists is not an error — the strip was restructured in
      // #439 and a saved 'operate' or 'settings' must fall back, not throw.
      if (b && !b.classList.contains('on')) b.click();
    }
    /* THE INSTRUCTOR STARTS FULL SIZE *(OWNER DIRECTIVE, 2026-08-11: "The instructor block
     * should start full size when free play is started.")*. A remembered fold is not
     * restored on a fresh start: the block is where free play's coaching and the checklist
     * launcher live, and opening folded hides the one surface that tells a new player what
     * to do next. The tab choice is still restored — that is a preference; this is a
     * starting state. */
  }

  /* THE MONITOR LIST SURVIVES A RELOAD (#477), which `ui.series` and `ui.seriesSide`
   * deliberately do not. Those two are a view setting on a chart that is rebuilt from the
   * plant's own defaults every load; this is a list the player curated by hand, and one that
   * has to be re-made every launch is the same class of annoyance as a re-dragged splitter.
   *
   * KEYED BY PLANT, because series ids are per profile: `tavg` exists on all three, `void_pct`
   * on one, and a flat list would resurrect one plant's channels under another's. Ids are
   * filtered against the live profile on the way in, so a channel that is renamed or removed
   * drops out silently instead of becoming a permanent row reading "—". */
  var MONITOR_KEY = 'rd_monitor';
  function saveMonitor() {
    try {
      var all = JSON.parse(localStorage.getItem(MONITOR_KEY) || '{}') || {};
      all[ui.plant] = monitorSeries().map(function (s) { return s.id; });
      localStorage.setItem(MONITOR_KEY, JSON.stringify(all));
    } catch (e) { /* private mode */ }
  }
  function loadMonitor() {
    ui.monitor = {};
    var ids;
    try { ids = (JSON.parse(localStorage.getItem(MONITOR_KEY) || '{}') || {})[ui.plant]; }
    catch (e) { return; }
    if (!Array.isArray(ids)) return;
    var live = {};
    prof().series.forEach(function (s) { live[s.id] = true; });
    ids.forEach(function (id) { if (live[id]) ui.monitor[id] = true; });
  }

  var SEEN_KEY = 'rd_seen_';
  // The Checklists mark went with the Walkthroughs tab (#818): the list is Main Menu's, whose
  // own mark is `session`.
  var COACH = { session: 'mainMenuBtn', feedback: 'fbHeaderBtn' };
  function seenCoach(k) {
    try { return localStorage.getItem(SEEN_KEY + k) === '1'; } catch (e) { return true; }
  }
  function markSeen(k) {
    if (seenCoach(k)) return;
    try { localStorage.setItem(SEEN_KEY + k, '1'); } catch (e) { /* private mode */ }
    applyCoachMarks();
  }
  function applyCoachMarks() {
    Object.keys(COACH).forEach(function (k) {
      var el = $(COACH[k]);
      if (el) el.classList.toggle('unvisited', !seenCoach(k));
    });
  }

  // ============================================== Features window (#241)
  // The development toggle board: every flag in site/flags.js, its stage, and
  // what this browser currently resolves it to. Toggles write localStorage
  // OVERRIDES — they change what you see, never what the site ships; the stage
  // column is the shipped answer and only a code edit moves it.
  //
  // "View as" re-resolves the whole app against another channel, which is the
  // one thing worth doing before a release: look at develop as the public will.
  function openFeaturePanel() { renderFeaturePanel(); openModal('featureOverlay'); }
  function closeFeaturePanel() { closeModal('featureOverlay'); }
  // Item labels come off the artifacts, not a second copy in the registry.
  function flagLabel(id) {
    var e = RD.Flags.entry(id);
    if (e && e.kind === 'area') return e.label || id;
    var kind = id.split(':')[0], key = id.split(':')[1];
    if (kind === 'scenario') { var s = (RD.SCENARIOS || {})[key]; return s ? s.title : key; }
    var procs = RD.MANUAL_PROCEDURES || {};
    for (var k in procs) {
      var hit = procs[k].filter(function (x) { return x.id === key; })[0];
      if (hit) return hit.title;
    }
    return key;
  }
  function flagPlant(id) {
    var key = id.indexOf(':') === -1 ? '' : id.split(':')[1];
    var m = /^(pwr|rbmk|bwr)_/.exec(key);
    return m ? m[1].toUpperCase() : '';
  }
  function renderFeaturePanel() {
    var F = RD.Flags, ids = F.ids();
    var ch = F.channel(), base = F.baseChannel();
    var ovCount = Object.keys(F.overrides()).length;
    var h = '<div class="m-note">What this build <em>offers</em>. Everything listed is in the bundle either way — a <span class="fl-stage fl-preview">preview</span> feature is playable here and hidden from the public site until it has been vetted and its line in <span class="mono">site/flags.js</span> moves to <span class="fl-stage fl-public">public</span>.</div>';
    h += '<div class="fl-bar"><span class="k">This build</span><span class="mono">' + mesc(base) + '</span>' +
      '<span class="k">View as</span><div class="seg" id="flChannel">' +
      F.CHANNELS.map(function (c) {
        return '<button class="' + (c === ch ? 'on' : '') + '" data-flch="' + c + '">' + c + '</button>';
      }).join('') + '</div>' +
      '<button class="btn" data-flreset="1"' + (ovCount ? '' : ' disabled') + '>Clear ' + ovCount + ' override' + (ovCount === 1 ? '' : 's') + '</button></div>';
    if (ch !== base) h += '<div class="fl-warn">⚠ Viewing as <b>' + mesc(ch) + '</b> — this is not what this build is. Clear it to get back.</div>';
    var urlOv = Object.keys(F.urlOverrides());
    if (urlOv.length) h += '<div class="fl-warn">⚠ <span class="mono">?flags=</span> in the URL is overriding ' +
      mesc(urlOv.join(', ')) + ' for this page load — it outranks the switches below. Drop it from the URL to use them.</div>';

    var groups = [];
    function group(title, list) { if (list.length) groups.push({ title: title, ids: list }); }
    group('Features', ids.filter(function (id) { return F.entry(id).kind === 'area'; }));
    ['PWR', 'RBMK', 'BWR'].forEach(function (pl) {
      group(pl + ' — scenarios', ids.filter(function (id) { return id.indexOf('scenario:') === 0 && flagPlant(id) === pl; }));
      group(pl + ' — procedures', ids.filter(function (id) { return id.indexOf('procedure:') === 0 && flagPlant(id) === pl; }));
    });
    groups.forEach(function (g) {
      h += '<div class="g-section-title" style="margin-top:12px">' + mesc(g.title) + '</div>';
      g.ids.forEach(function (id) {
        var st = F.stage(id), ov = F.override(id), live = F.on(id);
        h += '<div class="fl-row' + (live ? '' : ' off') + '">' +
          '<button class="fl-sw' + (live ? ' on' : '') + '" data-flid="' + mesc(id) + '" role="switch" aria-checked="' + live + '" title="Override this flag in this browser">' +
          (live ? 'ON' : 'OFF') + '</button>' +
          '<span class="fl-name">' + mesc(flagLabel(id)) + '</span>' +
          '<span class="fl-id mono">' + mesc(id) + '</span>' +
          '<span class="fl-stage fl-' + mesc(st) + '">' + mesc(st) + '</span>' +
          (ov != null ? '<span class="fl-ov" data-flclear="' + mesc(id) + '" title="Clear this override">overridden ✕</span>' : '') +
          '</div>';
      });
    });
    $('featureContent').innerHTML = h;
  }
  // A flag change can move anything the window or manual lists, so re-render both.
  function featureChanged() {
    renderFeaturePanel();
    refreshMissionSelect();
    if (!$('manualOverlay').hidden) renderManual();
  }
  function initFeaturePanel() {
    if (!RD.Flags) return;
    // Static shell copy that promises a gated feature (the help overlay's
    // "where everything lives") swaps to an honest line — same mechanism the
    // landing page uses.
    RD.Flags.applyDom(document);
    // Off the public channel the row is simply there; on it, ?flags=1 is the way
    // in (checking a preview feature on the live site is a real need).
    var show = RD.Flags.baseChannel() !== 'public' || /[?&]flags=/.test(location.search || '');
    $('featureRow').hidden = !show;
    $('featureBtn').addEventListener('click', openFeaturePanel);
    $('featureClose').addEventListener('click', closeFeaturePanel);
    $('featureOverlay').addEventListener('click', function (e) { if (e.target === $('featureOverlay')) closeFeaturePanel(); });
    $('featureContent').addEventListener('click', function (e) {
      var sw = e.target.closest('[data-flid]');
      if (sw) { var id = sw.getAttribute('data-flid'); RD.Flags.setOverride(id, !RD.Flags.on(id)); featureChanged(); return; }
      var cl = e.target.closest('[data-flclear]');
      if (cl) { RD.Flags.setOverride(cl.getAttribute('data-flclear'), null); featureChanged(); return; }
      var chb = e.target.closest('[data-flch]');
      if (chb) {
        var pick = chb.getAttribute('data-flch');
        RD.Flags.viewAs(pick === RD.Flags.baseChannel() ? null : pick);   // picking your own channel clears the simulation
        featureChanged(); return;
      }
      if (e.target.closest('[data-flreset]')) { RD.Flags.clearOverrides(); featureChanged(); }
    });
  }

  // Starting a plant-bound mission (campaign mission / walkthrough) from the
  // window may first need the window's plant to become the active one.
  // Scenarios don't: start_scenario resets to its own plant.
  function ensureEngine(key) { if (ui.engineKey !== key) switchEngine(key); }

  // ---- Scenario lifecycle (Plant & Mission window / level-complete Retry / ?scenario=) ----
  function startScenario(id) {
    var sc = RD.SCENARIOS && RD.SCENARIOS[id];
    if (!sc) return;
    ui.follow = null;
    ui.scenario = id;
    pauseSim('content');
    service.handleCommand({ action: 'start_scenario', scenario_id: id });
    afterPlantChange();          // the scenario may have switched the plant
    // (M5's start_scenario starts from a clean automation board and applies the
    // authored auto_channels preset itself — the channel runtime is in-stack.)
    diagReset('scenario', { scenario_id: id });
    resetInstrFlow();            // fresh mission → fresh commentary queue
    resetChat();                 // fresh transcript state (chat-mode scenarios)
    setFocus('instructor', true);
    service.handleCommand({ action: 'play' });
    resumeSim();                 // the scenario runs it: clears the 'content' hold above
  }

  /* ---- Openers (#811): the idle Instructor tab's guided chat for this starting condition.
   * Same lifecycle as startScenario, but through `start_opener`, which resets to the opener's IC
   * WITH the free-play lineup. Telemetry reuses the mission_* rows (diagReset 'scenario' files
   * mission_start; the level_complete files mission_complete; End files mission_abandon with the
   * beat reached) — the id (`opener_*`) keeps them apart from campaign missions. */
  function startOpener(id) {
    var op = RD.OPENERS && RD.OPENERS[id];
    if (!op) return;
    ui.follow = null; ui.scenario = null; ui.opener = id;
    inspectClear();              // the offer's Scanner hint described a button that is now gone
    restoreInstrTrend();         // clear any trend still borrowed from a PRIOR opener/beat — the
                                  // afterPlantChange() below is what actually restores the chart,
                                  // and it restores the plant's DEFAULTS, not the player's own pick
    pauseSim('content');
    service.handleCommand({ action: 'start_opener', opener_id: id });
    afterPlantChange();
    diagReset('scenario', { scenario_id: id });
    resetInstrFlow();
    resetChat();
    setFocus('instructor', true);
    service.handleCommand({ action: 'play' });
    resumeSim();
  }
  function endOpener() {
    var s = latest, sid = s && s.instructor && s.instructor.scenario_id;
    var op = sid && RD.OPENERS && RD.OPENERS[sid];
    if (op && !(s.instructor.level_complete)) {
      var ids = op.beats.map(function (b) { return b.id; });
      TEL.missionAbandon(sid, Math.max(0, ids.indexOf(s.instructor.current_beat_id)));
    }
    ui.opener = null;
    restoreInstrTrend();                      // the chart was borrowed; hand it back too
    cmd({ action: 'stop_scenario' });
    cmd({ action: 'set_speed', value: 1 });   // the opener owned the clock; hand it back at 1×
    if (latest) renderInstructor(latest);
  }

  // ---- "Follow in Instructor" (Path 2): the Instructor (M6) runs the procedure —
  // auto-advance, instrument-first grading, strict gating. The UI just renders
  // the snapshot's instructor.follow block; step text comes from the same
  // RD.MANUAL_PROCEDURES artifact the Instructor loaded.
  function curFollowProc() { return ui.follow ? ((RD.MANUAL_PROCEDURES || {})[ui.engineKey] || []).filter(function (x) { return x.id === ui.follow.id; })[0] : null; }
  // Instructor content starts from a clean automation board and applies its own
  // authored auto_channels preset — M5 handles both inside start_scenario /
  // start_follow (the channel runtime lives in the control layer now).
  function followProcedure(id) {
    var procs = (RD.MANUAL_PROCEDURES || {})[ui.engineKey] || [];
    if (!procs.filter(function (x) { return x.id === id; })[0]) return;
    // start_follow resets the plant to the procedure's `from` state and loads it;
    // ui.follow syncs from the resulting snapshot in renderInstructor. Fresh
    // timeline → fresh trend history and gauge smoothing.
    chartBuf = []; smoothed = {}; seriesHot = {};
    cmd({ action: 'start_follow', procedure_id: id });
    buildAutomate();
    resetInstrFlow();            // fresh walkthrough → fresh commentary queue
    closeManual(); setFocus('instructor', true);
    if (latest) renderInstructor(latest);
  }
  // Rewind entry point (Instructor card ⏪, strip-chart ⏪, scrub track, failure
  // card ⏪). It ALWAYS opens pick-a-moment mode on the strip chart — there is no
  // one-step rewind any more (#137, OWNER 2026-07-31: "I don't think there should
  // be a rewind one step button. Make the user pick from the checkpoints on the
  // graph."). Inside a scenario or walkthrough the marks are the authored
  // checkpoints (one per beat / follow step) rather than free-play's periodic
  // ones, so the same gesture lands you on a decision point.
  function rewindPressed() { toggleRewindPick(); }
  function toggleRewindPick(on) {
    ui.rewindPick = on != null ? !!on : !ui.rewindPick;
    var chart = document.querySelector('.strip-chart');
    if (chart) chart.classList.toggle('rewind-pick', ui.rewindPick);
    var hint = $('rewindHint'); if (hint) hint.hidden = !ui.rewindPick;
    if (ui.rewindPick) {
      // Freeze the target: picking a moment on a moving graph is a carnival game.
      // The REASON is load-bearing beyond the freeze — #441 forbids the lanes
      // rescaling during rewind review, and `pausedFor('rewind')` is how it asks.
      pauseSim('rewind');
      latest = service.assembleSnapshot(); render(latest);
    } else { clearPause('rewind'); if (latest) drawChart(); }
  }
  function rewindPickClick(e) {
    if (!ui.rewindPick) return;
    var cps = (service && service.checkpoints) || [];
    if (!cps.length || chartBuf.length < 2) { toggleRewindPick(false); return; }
    var rect = document.querySelector('.chart-plot').getBoundingClientRect();
    // traces occupy only the left CHART_PLOT_FRAC of the plot (right gutter = value chips)
    var frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / (rect.width * CHART_PLOT_FRAC)));
    // The SAME extent drawChart plotted the marks against. This used to read the
    // whole chartBuf (up to CHART_RECORD_SEC) while the plot drew ui.window, so at
    // the default 5-minute window with 30 minutes of history a click resolved to a
    // moment ~6× further back than the one under the cursor.
    var ext = chartExtent(), t0 = ext.t0, t1 = ext.t1;
    var tPick = t0 + frac * (t1 - t0);
    var best = 0, bd = Infinity;
    for (var i = 0; i < cps.length; i++) {
      var d = Math.abs(cps[i].metadata.sim_time - tPick);
      if (d < bd) { bd = d; best = i; }
    }
    toggleRewindPick(false);
    // Drop the commentary queue: without this, cards from the abandoned timeline
    // churn through the dwell queue after the jump (az5 rematch playthrough).
    resetInstrFlow();
    // exact: the pick names a specific checkpoint — M5 must not apply the
    // consecutive-rewind walk-back clamp to it (playtest follow-up).
    cmd({ action: 'rewind', steps: cps.length - best, exact: true });
  }

  function followNav(d) {
    // Rewind works in any context (walkthrough, scenario, or free play).
    if (d === 'rewind') { rewindPressed(); return; }
    if (!ui.follow) {
      // Next outside a walkthrough = "Continue" for a scenario's manual beats.
      if (d === 'next') cmd({ action: 'instructor_continue' });
      return;
    }
    if (d === 'stop') { ui.follow = null; cmd({ action: 'stop_follow' }); renderInstructor(latest || { instructor: {} }); return; }
    cmd({ action: 'follow_nav', dir: d });
    if (latest) renderFollow(latest);
  }
  function renderFollow(s) {
    var f = s && s.instructor && s.instructor.follow;
    if (!f) return;                       // renderInstructor only routes here when present
    var pr = curFollowProc();
    if (!pr) {                            // profile mismatch (e.g. mid plant-restore) — no recursion
      $('instrPrev').innerHTML = 'Following: <b>' + mesc(f.procedure_id) + '</b> — step ' + (f.step_index + 1) + ' of ' + f.step_total;
      return;
    }
    var n = f.step_total, st = pr.steps[f.step_index] || {};
    $('instrPrev').innerHTML = 'Following: <b>' + mesc(pr.title) + '</b> — step ' + (f.step_index + 1) + ' of ' + n;
    if (f.done) {
      var lc = s.instructor.level_complete || { title: pr.title, outcome: pr.outcome || '', actions: ['continue', 'retry'] };
      renderLevelComplete(s, lc);
      return;
    }
    lastLcKey = null;
    var meta = [];
    if (st.control) meta.push('Control: <b>' + mesc(st.control) + '</b>');
    if (st.target) meta.push('Target: ' + mesc(st.target));
    var acc = '';
    if (st.acc) {
      var met = !!f.acc_met;   // graded by the Instructor — instruments first (HR1)
      var via = f.graded_by === 'instrument' ? 'reading the instrument' : f.graded_by === 'true_state' ? 'no instrument twin — true value' : null;
      acc = '<div class="m-note">✓ when ' + mesc(st.acc.p) + ' ' + mesc(OPSYM[st.acc.op] || st.acc.op) + ' ' + mesc(st.acc.v) +
        (met ? ' <span style="color:var(--running)">✓ met</span>' : ' <span class="muted">…not yet</span>') +
        (via ? ' <span class="muted">· ' + via + '</span>' : '') + '</div>';
    }
    // Wrong-action commentary (strict gating): the Instructor's message during a
    // follow is the gate feedback — shown under the step until the user complies.
    var warn = s.instructor.message ? '<div class="m-note" style="color:var(--caution)">🎓 ' + mesc(s.instructor.message) + '</div>' : '';
    var cur = $('instrCurrent'); cur.classList.remove('instr-standby');
    cur.innerHTML = mesc(st.text) + (meta.length ? '<div class="m-note" style="margin-top:4px">' + meta.join(' &nbsp;·&nbsp; ') + '</div>' : '') + acc + warn +
      (st.note ? '<div class="m-note" style="color:var(--muted)">' + mesc(st.note) + '</div>' : '');
  }
  // Focus model (#237 rework). Free play keeps the strict accordion (exactly one
  // of {instructor, tools} expanded); while instructed content is live the PLAYER
  // owns the layout and all three states are reachable — instructor max, 50/50
  // split, tools max — via the persona header (toggles the instructor card) and
  // the tab strip (expands the tools; clicking the ACTIVE tab again collapses
  // them). A ROUTINE message never expands the card: while collapsed it cues the
  // header badge and a brief glow instead (instrAttention), and while expanded but
  // scrolled away it marks "new below" inside the panel.
  //
  // A GATING step is the exception and DOES open the card (#439, spec §4 — see
  // instrGateOpen for the ruling and the per-beat dismissal rule). Instruction that
  // blocks progress cannot be allowed to arrive somewhere the player is not looking.
  // setFocus is also the CONTENT-TRANSITION entry point — scenario / walkthrough /
  // checklist start, level-complete, strict-gate feedback — where
  // the named card taking the column is what the player's own action asked for.
  // Invariant (applyFocus): at least one card is always expanded.
  function isLive() { return !!(ui.scenario || ui.follow || chatState.sid || cklState.key); }
  /* ONE TAB STRIP, ONE VISIBLE PANE *(OWNER DIRECTIVE, 2026-08-11: "Make the instructor
   * block a tab. Make it the leftmost tab.")*.
   *
   * This replaces the two-card accordion (instructor card above, tools card below, exactly
   * one expanded in free play and a 50/50 split allowed while instructed content ran). That
   * model needed applyFocus, focusTools, toggleInstructorCard, a minimize LADDER and a
   * persisted split, all to answer one question the tab strip answers by construction:
   * which of these am I looking at.
   *
   * applyFocus keeps its signature because ~20 call sites pass it, and its meaning survives
   * the translation intact: "give the instructor the column" is now "select the Instructor
   * tab", and "give the tools the column" is "select some other tab". */
  function selectTab(name) {
    var bar = $('tabbar'); if (!bar) return;
    var btn = bar.querySelector('[data-tab="' + name + '"]'); if (!btn) return;
    bar.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === btn); });
    document.querySelectorAll('.tabpane').forEach(function (p) {
      p.classList.toggle('on', p.getAttribute('data-pane') === name);
    });
    if (name === 'instructor') clearInstrAttention();
    // The transcript scrolls itself; every other pane is scrolled by .tab-body. See the
    // .instr-mode rule in shell.css for what goes wrong without this.
    /* THE CHECKLISTS PANE OWNS ITS HEIGHT TOO (#612, owner playtest 2026-09-03: "the checklist
     * scroll window keeps bouncing to the top and back to the step… the right column scroll
     * window should go to the bottom of the column. There is currently an unused black space
     * below it.").
     *
     * BOTH REPORTS ARE ONE LAYOUT DEFECT, and it is the exact defect the .instr-mode rule below
     * already fixed for the transcript — #607 moved the running checklist into the CHECKLISTS
     * pane, which is a plain content-sized `.tabpane`, and inherited neither half. That leaves
     * TWO NESTED SCROLLERS: `.tab-body` (overflow-y: auto) scrolling the whole pane, and
     * `.ckl-log` (max-height: 48vh) scrolling inside it. `scrollIntoView` scrolls EVERY
     * scrollable ancestor, so a step advance moved both — and #605's fix preserves the log's
     * scrollTop only, so the outer one snapped to the top and the inner one pulled the step
     * back. That is "to the top and back to the step", once per advance.
     *
     * Content-sized is also why the column stops short: measured at 1600x950, the pane ended
     * at y=724 with 226 px of dead space beneath it and the log capped at 456 px (48vh). */
    var tb = document.querySelector('.tab-body');
    if (tb) {
      tb.classList.toggle('instr-mode', name === 'instructor');
    }
    // A pane that skips its work while hidden shows whatever it last painted, and on a
    // PAUSED plant no broadcast is coming to correct it. Repaint on reveal.
    if (latest) { renderPhysics(latest); renderIndications(latest); renderAutomate(latest); }
    scrollInstrLog();
    if (typeof savePanelState === 'function') savePanelState();
  }
  function currentTab() {
    var b = document.querySelector('#tabbar button.on');
    return b ? b.getAttribute('data-tab') : 'instructor';
  }
  // Where "hand it back to the tools" goes. Remembers the last non-instructor tab so
  // dismissing the Instructor returns you to what you were doing, not to a fixed default.
  var lastToolsTab = 'indications';
  function applyFocus(iExp, tExp) {
    if (iExp) { selectTab('instructor'); return; }
    if (tExp) { selectTab(currentTab() === 'instructor' ? lastToolsTab : currentTab()); }
  }

  function setFocus(which) {
    applyFocus(which === 'instructor', which !== 'instructor');
  }
  // Persona header: the always-visible collapse/expand affordance (it survives
  // chat mode now). Collapsing hands the column to the tools; expanding splits
  // while live and takes the column in free play (accordion).
  // The persona header still toggles, but between TABS: press it on the Instructor tab to
  // go back to what you were doing, press it anywhere else to come here.
  function toggleInstructorCard() {
    if (currentTab() === 'instructor') selectTab(lastToolsTab); else selectTab('instructor');
  }
  // ---- the third state: FULLY minimized (#350 item 19) -----------------------------
  // *(OWNER DIRECTIVE, 2026-08-04: "Need button to be able to fully minimize instructor
  // block.")* The minimize button is a LADDER, not a toggle: expanded -> collapsed (header
  // plus a one-line preview) -> mini (header only). Two presses take the card down to a
  // 22 px strip and hand the whole column to the tools.
  //
  // The header is deliberately what survives, rather than removing the card: it carries the
  // unseen-content badge, which is the only signal that the instructor has said anything
  // while minimized. A card that vanished entirely would need a separate restore control
  // somewhere else on the shell, and the player would have no reason to look for it.
  function minimizeInstructor() {
    var c = $('instructorCard'); if (!c) return;
    if (c.classList.contains('expanded')) { toggleInstructorCard(); return; }
    if (!c.classList.contains('mini')) { c.classList.add('mini'); setMinGlyph(); }
  }
  function restoreInstructor() {
    var c = $('instructorCard'); if (!c) return;
    c.classList.remove('mini'); setMinGlyph();
    if (!c.classList.contains('expanded')) toggleInstructorCard();
  }
  // The glyph says what the NEXT press does, which is the only way a three-state control
  // is legible: '−' while there is still something to fold away, '▣' once it is folded.
  function setMinGlyph() {
    var c = $('instructorCard'), b = $('instrMinBtn'); if (!c || !b) return;
    var mini = c.classList.contains('mini');
    b.textContent = mini ? '▣' : '−';
    b.title = mini ? 'Restore instructor panel' : 'Minimize instructor panel';
    b.setAttribute('aria-label', b.title);
    b.setAttribute('data-scanner-hint', mini
      ? 'Restore — bring the instructor panel back so its messages are visible again.'
      : 'Minimize — fold the instructor panel down a step. Press it twice to leave only the header, which still shows the unread badge.');
  }

  // Tab strip: expand the tools (split while live, accordion in free play);
  // re-clicking the already-active tab collapses them back to the strip.
  // Re-clicking the active tab used to collapse the card. There is nothing to collapse
  // now — every tab shows a pane — so a second click is simply the tab you are on.
  function focusTools(activeAgain) { /* handled by the tab strip itself */ }
  // #237 attention cue: new instructor content while the card is collapsed gets a
  // count badge + glow on the header (same grammar as the board's TRIP BLOCKS
  // badge) instead of stealing the column. Cleared when the player expands.
  var instrUnseen = 0;
  function instrAttention() {
    var card = $('instructorCard'); if (!card) return;
    // OPEN BUT SCROLLED AWAY gets a quiet "new below" marker inside the panel, not a
    // header flash (#439, spec §4). The message is on screen — it is just not the part
    // of the screen being read — and flashing the header for something already visible
    // spends the signal on nothing.
    // The Instructor is a tab now: when it is not the selected tab, the cue belongs on
    // its BUTTON, which is the thing the player would have to press. `expanded` reads as
    // "this pane is on screen".
    if (card.classList.contains('on')) {
      var log = $('instrLog');
      var away = log && (log.scrollHeight - log.scrollTop - log.clientHeight) > 24;
      var nb = $('instrNewBelow'); if (nb) nb.hidden = !away;
      return;
    }
    instrUnseen++;
    var b = $('instrBadge');
    if (b) { b.hidden = false; b.textContent = instrUnseen > 9 ? '9+' : String(instrUnseen); }
    // The badge lives inside the pane, which is not on screen — so the count also goes on
    // the TAB BUTTON, the only part of the Instructor a player can see right now.
    var tb = document.querySelector('#tabbar [data-tab="instructor"]');
    if (tb) {
      tb.setAttribute('data-unseen', instrUnseen > 9 ? '9+' : String(instrUnseen));
      tb.classList.remove('tab-attn');
      void tb.offsetWidth;   // restart the pulse for each new line
      tb.classList.add('tab-attn');
    }
  }
  function clearInstrAttention() {
    instrUnseen = 0;
    var b = $('instrBadge'); if (b) b.hidden = true;
    var card = $('instructorCard'); if (card) card.classList.remove('instr-attn');
    var nb = $('instrNewBelow'); if (nb) nb.hidden = true;
    var tb = document.querySelector('#tabbar [data-tab="instructor"]');
    if (tb) { tb.classList.remove('tab-attn'); tb.removeAttribute('data-unseen'); }
  }

  /* ================================================ THE TRANSCRIPT (item 7, 2026-08-11)
   * "like teams messages ... persistent and scrollable only cleared when the user changes
   * what that instructor block is showing".
   *
   * TWO KEYS, and the distinction is the whole design:
   *
   *   TOPIC  — which walkthrough / checklist / scenario / chat is being shown. A change
   *            here CLEARS the log, because it is the player changing the subject, which
   *            is the one clearing condition the directive names.
   *   MESSAGE — the identity of the current message inside that topic. A change here
   *            FREEZES the live bubble into the transcript and starts a new one.
   *
   * The message key is the FIRST LINE only, deliberately. Every renderer rebuilds
   * #instrCurrent on each broadcast to update live acceptance status ("…not yet" -> "met"),
   * so keying on the whole text would append a near-duplicate bubble several times a
   * second. The first line is the step text, which is stable for exactly as long as the
   * message is the same message. */
  var instrLog = { topic: null, key: null, html: '' };
  /* THE TOPIC COMES FROM THE SNAPSHOT, NOT FROM `ui`. renderInstructor's own header says
   * it: "Follow state is derived FROM the snapshot (the Instructor owns it); ui.follow is
   * just a synced mirror." The mirror is not cleared when a walkthrough stops, so keying on
   * it left the topic reading `flw:pwr_startup` after the panel had already returned to the
   * idle launcher — measured: Stop pressed, nav hidden, idle content on screen, and the log
   * still growing (5 -> 6) instead of clearing. */
  function instrTopic(s) {
    var i = (s && s.instructor) || {};
    if (i.checklist && i.checklist.procedure_id) return 'ckl:' + i.checklist.procedure_id;
    if (i.follow && i.follow.procedure_id) return 'flw:' + i.follow.procedure_id;
    if (i.chat) return 'cht:' + (i.scenario_id || '');   /* the chat block carries no id of its own (#811) */
    if (ui.scenario) return 'scn:' + (ui.scenario.id || ui.scenario);
    return 'idle';
  }
  function scrollInstrLog() {
    var log = $('instrLog'); if (log) log.scrollTop = log.scrollHeight;
  }
  function clearInstrLog() {
    var log = $('instrLog'), cur = $('instrCurrent');
    if (!log || !cur) return;
    var msgs = log.querySelectorAll('.instr-msg');
    for (var i = 0; i < msgs.length; i++) log.removeChild(msgs[i]);
    instrLog.key = null; instrLog.html = '';
  }
  function instrLogTick(s) {
    var cur = $('instrCurrent'), log = $('instrLog');
    if (!cur || !log) return;
    var topic = instrTopic(s);
    if (topic !== instrLog.topic) { instrLog.topic = topic; clearInstrLog(); }
    /* A CHECKLIST IS ALREADY THE THING THIS FEATURE ASKS FOR and must not be folded in.
     * It renders its WHOLE step list into the bubble at once — persistent and scrollable
     * by construction — so there is no outgoing message to freeze, and its first line is
     * the checklist title, which never changes. Measured: the key sat on "Post-trip
     * response — Mode 1, At Power -> Mode 3, Hot Sta" for eight consecutive samples while
     * the steps underneath it advanced. Accumulating here would either do nothing (as it
     * did) or, on a full-text key, duplicate the entire list on every acceptance flicker.
     *
     * What DOES accumulate is the message-shaped content the directive names: instructor
     * guidance, scenario commentary, and walkthrough steps — each a discrete message that
     * used to be overwritten by the next one. */
    if (cklState.key) { instrLog.key = null; instrLog.html = ''; return; }
    /* A CHAT TRANSCRIPT IS ALSO ALREADY PERSISTENT (#811). Its first 160 characters change every
     * time a line shorter than that is followed by the next one, so folding here froze a copy of
     * the whole transcript into the log per line — measured in headless Edge on the opener, whose
     * lines are ~20 words: the conversation appeared twice, "End" and "reveal all" included. */
    if (s && s.instructor && s.instructor.chat) { instrLog.key = null; instrLog.html = ''; return; }
    /* THE FREE-PLAY DEBRIEF IS LIVE TOO (#818): its readings and lines update in place, and the
     * welcome it replaces is not a message. Measured in headless Chromium: without this the
     * welcome text was folded into the log above the debrief. */
    if (cur.querySelector('.coach, .start-list')) { instrLog.key = null; instrLog.html = ''; return; }
    var first = (cur.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 160);
    if (!first) return;
    if (first === instrLog.key) { instrLog.html = cur.innerHTML; return; }  // same message, live
    // Idle panel -> idle panel (the opener offer came or went, #811) is the same panel redrawn,
    // not a new message: folding it drew the whole idle help twice.
    var idleToIdle = cur.classList.contains('instr-standby') && instrLog.html.indexOf('instr-idle') !== -1;
    if (instrLog.key && !idleToIdle) {
      var d = document.createElement('div');
      d.className = 'instr-msg';
      d.innerHTML = instrLog.html;
      /* THE OPENER OFFER IS A LIVE CONTROL, NOT A MESSAGE (#811 QA pass). Measured in headless
       * Edge: pressing "Not now" re-renders the idle panel, which folded the OLD panel — offer,
       * Start and Not now buttons all still live — into the log, so the dismissed offer stayed
       * on screen and still started the opener until the page was reloaded. */
      var stale = d.querySelectorAll('.instr-opener');
      for (var si = 0; si < stale.length; si++) stale[si].parentNode.removeChild(stale[si]);
      log.insertBefore(d, cur);
    }
    instrLog.key = first; instrLog.html = cur.innerHTML;
    // Only follow the tail if the reader is already at it — yanking the view away from
    // something being read is exactly what the "new below" marker exists to avoid.
    var away = (log.scrollHeight - log.scrollTop - log.clientHeight) > 40;
    if (!away) scrollInstrLog();
  }
  /* AUTO-OPEN ON A GATING STEP (#439, spec §4).
   *
   * OWNER SELECTION 2026-08-10 (from the options presented: "Adopt spec's auto-open"),
   * reversing the removal this section's own note used to record. What made auto-open
   * intolerable before was that it repeated: close it, and the next broadcast opened it
   * again, so reading Physics during a mission was impossible. The rule that fixes it is
   * per-STEP, not per-message — a dismissal stands for the beat it was made on, and the
   * card comes back on the NEXT beat. That is why the key is `current_beat_id` and why it
   * is set BEFORE the focus call rather than after: a re-render inside the same beat must
   * find it already claimed.
   */
  var lastGateBeat = null;
  function instrGateOpen(s) {
    var inst = s && s.instructor;
    if (!inst || !inst.gated) return;
    var key = inst.current_beat_id || inst.scenario_id;
    if (!key || key === lastGateBeat) return;
    lastGateBeat = key;
    setFocus('instructor');
  }

  function renderFailures(s) {
    var act = {}; s.active_failures.forEach(function (f) { act[f.id] = f; });
    document.querySelectorAll('.fail-row').forEach(function (row) {
      var id = row.id.replace('fail-', ''), on = !!act[id];
      row.classList.toggle('active', on);
      var btn = row.querySelector('.fail-toggle'); txt(btn, on ? 'Clear' : 'Inject');
      /* ARMED OR FIRED (#818): `armed` rides on the active-failure entry only for a failure that
       * waits for a plant event. Absent = acts at once, so the line stays hidden. */
      var arm = row.querySelector('[data-armfor]');
      if (arm) {
        var st = on && typeof act[id].armed === 'boolean' ? (act[id].armed ? 'armed' : 'fired') : null;
        var words = st ? JSON.parse(row.getAttribute('data-arm'))[st] : '';
        if (arm.hidden !== !words) arm.hidden = !words;
        if (words) { txt(arm, words); arm.className = 'fail-arm ' + st; }
      }
      var sl = row.querySelector('[data-sevfor]');
      if (sl && on && act[id].severity != null && document.activeElement !== sl) {
        var m = JSON.parse(row.getAttribute('data-meta'));
        sl.value = Math.round(act[id].severity * 100);
        txt(row.querySelector('[data-svlabel="' + id + '"]'), m.label + ': ' + Math.round(m.min + act[id].severity * (m.max - m.min)) + ' ' + m.unit);
      }
      /* the settings sliders read the INJECTED values (a load, a rewind, an instructor beat) so a
       * nudge of one slider cannot silently re-send stale values for the other two */
      if (on && act[id].params) {
        var pmeta = JSON.parse(row.getAttribute('data-pmeta') || '[]');
        pmeta.forEach(function (pm) {
          var ps = row.querySelector('[data-par="' + pm.key + '"]'), v = act[id].params[pm.key];
          if (!ps || v == null || document.activeElement === ps) return;
          if (+ps.value !== v) ps.value = String(v);
          txt(row.querySelector('[data-parlabel="' + id + ':' + pm.key + '"]'), pm.label + ': ' + v + ' ' + pm.unit);
        });
      }
    });
  }

  // ============================================================ strip chart
  // WHAT THE CHART TRACES. Learning plots the PHYSICS (true_state) — instrument noise
  // is not a lesson, it just makes a trend unreadable. Realistic plots the INSTRUMENTS,
  // so a drifting Tavg or a stuck PZR level channel (PWR-E20/E21/E22) still shows up
  // as an honest disagreement between the chart and the other indications. This is a
  // display choice only: alarms and protection read instruments in both modes (HR1).
  // A series with no `tru` (RBMK/BWR) always traces its instrument.
  function chartTruth() { return ui.diagMode !== 'realistic'; }
  // Truth is used in Learning mode, AND whenever the series has no `get` at all — a
  // quantity with no instrument on this plant (decay heat, voiding, the loop pressure
  // split, core damage) has nothing else to trace, and the alternative is a blank line in
  // Realistic. That is not a softening of HR1: it is the same explicit diagnostic overlay
  // the Physics tab is, and it is visible as such because those series carry no channel.
  // Since #454 that rule is the DEFAULT rather than the whole story — see sideOf below.
  /* WHICH SIDE(S) A CHANNEL TRACES — PER SERIES SINCE #454 *(OWNER DIRECTIVE, 2026-08-11:
   * "You should be able to choose the indication or the physics value for each. Put a radial
   * next to each value to let the user choose so they could even choose both the indication
   * and physics if they want.")*.
   *
   * TWO MAPS, NOT ONE, and the split is load-bearing. `ui.series[id]` still means exactly
   * what it meant before — "is this channel plotted at all". `ui.seriesSide[id]` is the NEW
   * question and only ever refines an already-plotted channel.
   *
   * SINCE #477 THE CHART-SETTINGS WINDOW IS THE ONLY WRITER of either. The Indications tab
   * used to write `ui.series` through a tick on the row; that tick now curates the Monitoring
   * list, and the row shows the plotted state as a passive dot instead (syncIndCells).
   *
   * THE FALLBACK IS THE OLD GLOBAL RULE, VERBATIM. A series nobody has overridden traces
   * whatever `chartTruth()` says, so an untouched plant charts identically to before and the
   * Settings Learning/Realistic switch keeps moving every series it used to move. Writing the
   * default as `(chartTruth() || !ser.get)` rather than as "whichever side exists" is
   * deliberate: they differ for a `ctl` series that also carries `tru`, and taking the
   * convenient form would have silently changed such a channel in Realistic mode. There is no
   * such series on any plant today — which is exactly why it had to be checked rather than
   * assumed, since the first one added would have inherited the bug. */
  function sideAvail(ser) {
    return { ind: !!(ser.get || ser.ctl), phys: !!ser.tru };
  }
  function sideOf(ser, ignorePlotted) {
    if (!ignorePlotted && !ui.series[ser.id]) return null;
    var av = sideAvail(ser), want = ui.seriesSide[ser.id];
    // An override is honoured only for a side this series HAS. A physics-only quantity
    // (decay heat, void, reactivity) cannot be forced to 'ind' and a demand cannot be
    // forced to 'phys' — the toggle for the missing side is disabled in the overlay, and
    // this is the second half of that so a stale map entry cannot produce a blank lane.
    if (want === 'both' && av.ind && av.phys) return 'both';
    if (want === 'ind' && av.ind) return 'ind';
    if (want === 'phys' && av.phys) return 'phys';
    return (!!ser.tru && (chartTruth() || !ser.get)) ? 'phys' : 'ind';
  }
  // The SOLID trace's side, and the DASHED twin's — 'both' is one lane with two traces, so
  // every drawing site asks these two rather than branching on the string three times.
  function sideSolid(side) { return side === 'phys' ? 'phys' : 'ind'; }
  function sideDashed(side) { return side === 'both' ? 'phys' : null; }
  // Rows are PACKED (see chartBuf): a column index, not a key, and an absent reading is NaN
  // rather than undefined. `isFinite` rejects both, so the guard is unchanged — but a series
  // whose id is not in the current index must return null rather than read column
  // `undefined`, which on a Float64Array is undefined and would slip past a `!= null` test.
  // `side` is 'ind' or 'phys' — ONE side, resolved by the caller. 'both' never reaches here:
  // it is two traces, so the caller asks twice. Defaulting it keeps the handful of callers
  // that only ever want the primary reading (the value chip, the numeric row) short.
  function seriesVal(ser, sample, side) {
    var i = serCol[ser.id]; if (i == null) return null;
    if (side == null) side = sideSolid(sideOf(ser, true));
    var src = (side === 'phys') ? sample.tv : sample.v;
    var v = src ? src[i] : null;
    return (v == null || !isFinite(v)) ? null : v;
  }
  // The EXTREMES this sample covers, on whichever side is being plotted. Fine rows carry
  // the min/max the service folded over their sub-interval (see setFineSampler there);
  // broadcast rows carry none, and collapse to the point value — which is
  // correct, they represent one instant rather than a span.
  function seriesExt(ser, sample, val, side) {
    var i = serCol[ser.id]; if (i == null) return [val, val];
    var t = (side == null ? sideSolid(sideOf(ser, true)) : side) === 'phys';
    var l = t ? sample.tlo : sample.lo, h = t ? sample.thi : sample.hi;
    var a = l ? l[i] : null, b = h ? h[i] : null;
    return [(a == null || !isFinite(a)) ? val : a, (b == null || !isFinite(b)) ? val : b];
  }
  // Alarm emphasis on a trace. Latching with a release deadband (5 % of the distance
  // back into the band): a value sitting exactly on its setpoint used to strobe the
  // whole polyline once per frame.
  var seriesHot = {};   // id -> bool, held between frames
  function seriesAlarmed(ser) {
    if (!latest) return false;
    var v = null;
    try {
      // Follows the SOLID trace's side — the emphasis belongs to the line the eye is on.
      // For a 'both' lane that is the instrument, which is also the prototypical answer:
      // alarms read instruments (HR1), so a channel showing both sides lights on the one
      // the protection system is actually watching.
      if (ser.ctl) v = ser.ctl(latest.control_state || {}, setpointsOf(latest));
      else if (sideSolid(sideOf(ser, true)) === 'phys' && latest.true_state) v = ser.tru(latest.true_state);
      else if (ser.get) v = ser.get(latest.instruments);
    } catch (e) { v = null; }
    if (v == null || !isFinite(v)) return !!seriesHot[ser.id];
    var sr = serRange(ser);
    var full = Math.abs(sr[1] - sr[0]) || 1, dead = full * 0.05;
    var was = !!seriesHot[ser.id], hot = was;
    if (ser.dHi != null) hot = was ? (v >= ser.dHi - dead) : (v >= ser.dHi);
    if (ser.dLo != null) hot = was ? (v <= ser.dLo + dead) : (v <= ser.dLo);
    seriesHot[ser.id] = hot;
    return hot;
  }
  // Alarm tint. 0.6 toward white washed every series out to near-grey — a "white line"
  // that no longer identified its own series. 0.28 keeps the hue; the stroke width and
  // the value chip carry the rest of the emphasis.
  function lighten(hex) {
    var n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    return 'rgb(' + Math.round(r + (255 - r) * 0.28) + ',' + Math.round(g + (255 - g) * 0.28) + ',' + Math.round(b + (255 - b) * 0.28) + ')';
  }
  // 1-2-5 ladder — the axis only ever lands on a round number, so a re-fit is a single
  // visible step instead of a continuous creep.
  function niceStep(raw) {
    if (!(raw > 0) || !isFinite(raw)) return 1;
    var e = Math.pow(10, Math.floor(Math.log10(raw))), m = raw / e;
    return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * e;
  }

  /* --------------------------------------------- one lane per series (offset) --
     Every series auto-ranges independently onto the SAME plot height, so a steady
     plant centres all of them and draws four flat lines in one place, using none of
     the top or bottom of the chart. Each series therefore gets a FIXED vertical lane
     — from its position in the active list, not from what the other traces happen to
     be doing — and its band is slid onto that lane when the band is fitted.

     Fixed is the whole point: there is nothing to search, nothing to re-shuffle and no
     way for two traces to trade places, so a line cannot move unless its own axis
     re-fits. Lanes come out evenly spaced across the plot — top-to-bottom in the order
     the series are listed — and the slide is clamped so the data never leaves the band.
     That clamp is also why no flatness test is needed: a trace already filling its band
     has no slack and simply stays where it is (it needs the room to show its shape),
     a flat one has half a band either way and slides the whole distance. */
  /* ONE LANE PER INDICATION (#440, spec §8) — real stacked bands, not offsets inside one
   * plot. `laneOf` used to slide each series' held band up or down a shared vertical space
   * so the traces did not sit on top of each other; that is what the spec calls the
   * false-correlation problem, and it is why per-lane autoscale used to mislead. Traces are
   * no longer overlaid, so each lane owns its own vertical extent outright.
   *
   * The geometry is in the SVG's own viewBox units (H below), and the pixel numbers the
   * spec fixes — 44-56 px lane, 36 px floor, 2/4 px padding, 1 px hairline — live in
   * ui/shell.css and in the hand-built reference at ui/test_panel/lane_reference.html,
   * which measures itself against the ~220 px budget. Do not re-derive them here.
   *
   * TEXT NEVER GOES IN THE SVG. The canvas is `preserveAspectRatio="none"` over a fixed
   * 400x120 box, so it stretches non-uniformly with the panel — a <text> in it would be
   * squashed at exactly the widths the density budget is fighting for. Names, ranges and
   * values are HTML in the overlay layer, which is what `#chartFloats` already was. */
  /* THE SHARED TIME CURSOR (#440, spec §8) — what turns a stack of lanes into a
   * RELATIONSHIP display. Hovering places one vertical line across EVERY lane and each
   * lane's value column shows its reading at that instant: "at this moment, load was here,
   * power was here, Tavg was here." Without it the viewer is eyeballing vertical alignment
   * between traces and the teaching claim goes soft — which is the whole reason the stack
   * replaced an overlaid plot.
   *
   * `frac` is the pointer's position along the PLOT, 0..1, or null for live. Stored as a
   * fraction rather than a time so it survives the window scrolling under it: the cursor
   * belongs to the chart, not to a moment that slides off the left edge while the pointer
   * sits still. */
  var chartCursor = { frac: null };
  var LANE_GAP = 1.5;                   // viewBox units between lanes — the hairline
  var LANE_FLOOR_PX = 36;               // the spec's HARD floor; below it a trace is not a trace
  function laneBand(i, n, H) {
    var h = H / Math.max(1, n);
    return { top: i * h + LANE_GAP, bot: (i + 1) * h - LANE_GAP, h: h };
  }
  /* HOW MANY TRACE LANES FIT, and what happens to the rest (#440, §14-7a).
   *
   * OWNER SELECTION 2026-08-10, from the options presented: "max trace lanes = what fits at
   * the 36 px floor; when a lesson or the user pins more than fit, the excess renders as
   * numeric rows (never squeezed lanes), newest-pinned demoted first."
   *
   * Measured before this existed: six pinned channels in the shipped 168 px plot gave 28 px
   * lanes — under the floor, and a 28 px trace is a smear that says less than the number
   * beside it would. Dividing the space further is the one thing the stack must not do.
   *
   * Read from the LIVE element, not from a constant: the splitters (#445) make the region's
   * height the operator's to choose, so the lane count has to follow it. */
  var NUM_ROW_PX = 18;                  // a demoted channel's numeric row, per the reference
  /* The split is JOINTLY constrained and has to be solved as one: every channel demoted to a
   * numeric row TAKES 18 px from the lanes above it, so "how many lanes fit" depends on how
   * many were demoted, which depends on how many fit. Computing the lane count first and
   * dropping the rows underneath is what the first version did, and it drew the numeric rows
   * straight over the bottom lane — visible in the screenshot, invisible to every check
   * that only counted elements.
   *
   * Walk d upward until the remaining lanes clear the floor. Bounded by n, and the last
   * iteration (one lane, everything else a number) always terminates. */
  function laneSplit(n, px) {
    if (!px) return { lanes: Math.min(n, 4), rows: Math.max(0, n - 4), px: 0 };
    for (var d = 0; d < n; d++) {
      var lanes = n - d;
      var avail = px - d * NUM_ROW_PX;
      if (avail / lanes >= LANE_FLOOR_PX) {
        /* LANES STRETCH TO FILL *(OWNER SELECTION, 2026-08-24, #509 item 4: "Lanes stretch
         * to fill" — chosen over keeping the cap)*. This retires the #445 spec §8 56 px
         * target ("extra space adds rows, it does not inflate them"): with two or three
         * channels pinned, the capped stack left the bottom two-thirds of the plot blank,
         * which the owner's playtest read as the chart failing to scale. The 36 px FLOOR
         * and the demote-to-numeric-rows rule (the 2026-08-10 owner selection) stand — only
         * the ceiling is gone. */
        return { lanes: lanes, rows: d, px: avail };
      }
    }
    return { lanes: 1, rows: n - 1, px: Math.max(LANE_FLOOR_PX, px - (n - 1) * NUM_ROW_PX) };
  }
  /* Pin order, oldest first. `ui.series` is an object and JS preserves string-key insertion
   * order, so a newly ticked channel lands at the end — which is exactly "newest pinned".
   * Demotion takes from that end, so the channels someone has been watching all along keep
   * their traces and the one just added is the one that arrives as a number. */
  function pinOrder() {
    return Object.keys(ui.series).filter(function (k) { return ui.series[k]; });
  }

  // The plot's x extent — ONE definition, because drawChart and the rewind picker
  // must agree on it. Normally the strip-chart window: the axis always spans the
  // full ui.window and data enters at the right, scrolling left, rather than the
  // span growing until it fills. t1 is the latest sample; t0 is exactly one window
  // behind it.
  //
  // In rewind-pick mode it WIDENS to cover the whole checkpoint ring (#137). On a
  // real-time checkpoint cadence a fast-forward lays its checkpoints hours of sim
  // apart, while the widest window is 30 min — so at any speed worth rewinding
  // through, every reachable checkpoint sat off the left edge and the picker had
  // nothing to click. The traces then occupy only the right-hand sliver, which is
  // honest: chartBuf keeps CHART_RECORD_SEC of trend and no more.
  /* THE WINDOW FITS THE DATA (quick win 3, owner 2026-10-10: at 60x the rung jumped to 1 h and a
   * change a minute old was a hairline). Until the player clicks a rung, the shown window is the
   * smallest step that keeps the time since their last command at or under half the width
   * (>= 1 min), CAPPED by the rung the speed rule picked (ui.window) -- so it opens at 1 min and
   * widens as the plant is watched. A click on 1m/5m/10m/30m (or in chart settings) sets
   * ui.windowAuto = false and that choice stands. Steps, not a continuous slide, so the axis
   * labels move only when the window does. */
  var CHART_AUTO_STEPS = [60, 120, 300, 600, 900, 1800, 3600, 7200, 10800, 21600, 43200];
  var chartLastActSim = 0;     // sim time of the player's last command (set in cmd())
  function chartWindowEff(t1) {
    if (!ui.windowAuto) return ui.window;
    if (chartLastActSim > t1) chartLastActSim = 0;     // a rewind or a new plant: the clock went backwards
    var want = Math.max(60, 2 * (t1 - chartLastActSim)), w = CHART_AUTO_STEPS[CHART_AUTO_STEPS.length - 1];
    for (var i = 0; i < CHART_AUTO_STEPS.length; i++) if (CHART_AUTO_STEPS[i] >= want) { w = CHART_AUTO_STEPS[i]; break; }
    return Math.min(ui.window, w);
  }
  function chartExtent() {
    if (!chartBuf.length) return { t0: 0, t1: 0, span: 1 };
    var t1 = chartBuf[chartBuf.length - 1].t;
    var t0 = t1 - chartWindowEff(t1);
    var cps = ui.rewindPick && service ? (service.checkpoints || []) : [];
    if (cps.length) {
      var oldest = cps[0].metadata.sim_time;
      // Pick mode frames the CHECKPOINTS, not the selected window — in BOTH directions.
      // It used to only widen (`if (oldest < t0)`), which was safe while the window was
      // a fixed 5 min. Now that the ladder follows time acceleration, a fast speed
      // selects a window far longer than the run, and every mark squeezes into a few
      // pixels at the right edge — measured on CI, the T+13 s mark and the T+0 s mark
      // resolved to the same click. The margin keeps the oldest mark off the axis.
      t0 = oldest - (t1 - oldest) * 0.04;
    }
    if (t1 - t0 < 1e-6) t0 = t1 - 1;
    return { t0: t0, t1: t1, span: t1 - t0 };
  }

  /* What the broadcast path's redraw gate compares (see the CHART_SAMPLE_SEC gate). Names
   * every input that can change the drawn chart with NO new row landing: the buffer identity
   * (a rewind pops rows without adding one), the window, the event count (the SOE ribbon
   * draws events the instant they arrive, between rows), and rewind-pick state — ENTERING
   * pick mode redraws through render(latest), not a direct drawChart() call, so without the
   * flag here the widened plot and its checkpoint marks never drew (caught by
   * verify_e2e_ui's testRewindPicker: 0 marks after 5 cadence intervals). Deliberately NOT
   * here: cursor, resize, series/settings, pick EXIT — those paths call drawChart() directly. */
  var chartDrawnKey = '';
  function chartDrawKey() {
    return chartBuf.length + ':' + (chartBuf.length ? chartBuf[chartBuf.length - 1].t : -1) +
           ':' + (chartBuf.length ? chartWindowEff(chartBuf[chartBuf.length - 1].t) : ui.window) + ':' + (RD.Events ? RD.Events.rev : 0) +
           ':' + (ui.rewindPick ? 1 : 0);
  }
  function drawChart() {
    chartDrawnKey = chartDrawKey();
    var gwSeg = $('graphWindow'); if (gwSeg) gwSeg.classList.toggle('win-auto', !!ui.windowAuto);
    var svg = $('chartCanvas'), floats = $('chartFloats'), W = 400, H = 120;
    var active = prof().series.filter(function (s) { return ui.series[s.id]; });
    if (chartBuf.length < 2) {
      chartRange = {};   // no data → forget held ranges so the next fit starts clean
      drawActTip([]);
      // Nothing plotted yet: name the pinned channels in their lanes so the stack reads as
      // "waiting" rather than as empty. Their declared range stands in for the fitted one.
      setHTML($('chartLegend'), '');
      svg.innerHTML = '';
      drawLanes(active.map(function (s, i) {
        var b = laneBand(i, active.length, H);
        var sr = serRange(s);
        return { ser: s, top: b.top / H * 100, mid: (b.top + b.bot) / 2 / H * 100,
                 lo: sr[0], hi: sr[1], val: null, hot: false };
      }));
      return;
    }
    var ext = chartExtent(), t1 = ext.t1, t0 = ext.t0, span = ext.span;
    var PW = W * CHART_PLOT_FRAC;   // traces stop short of the right edge; value chips live in the gutter
    var html = '';
    // Downsample the VISIBLE window [t0, t1] into fixed TIME buckets — one per plot
    // pixel. chartBuf holds up to 30 min but only ui.window shows; bucketing keeps
    // drawChart O(pixels), and averaging the sub-pixel samples per bucket makes a noisy
    // trace readable — this is pixel-resolution downsampling, NOT temporal smoothing
    // (there's no lag).
    //
    // THE GRID IS ANCHORED IN ABSOLUTE TIME, and until 2026-08-05 it was not — which is
    // why already-plotted history visibly crawled and deformed *(OWNER: "sometimes the
    // lines that have already been plotted shift and move and it's not the auto fit of the
    // unit range … the polling shifted with time so it shows different polled times of the
    // line each polling time.")*. The comment that stood here claimed the opposite — "a
    // sample stays in the same time bucket, so the line doesn't change shape as it moves
    // left" — and that was FALSE by construction: the index was
    // `floor((t − t0)/span·NB)` with `t0 = t1 − window`, so the whole grid slid every time
    // a new sample landed. MEASURED with the shipped constants (344 buckets, 300 s window,
    // 0.87 s per bucket): one FIXED sample at t = 1000 s moves bucket 114 → 113 → 112 → 111
    // as t1 advances 1200 → 1203 s, i.e. it crosses a boundary about every 0.9 s. Each
    // crossing changes that bucket's membership, and therefore both its mean VALUE and its
    // mean TIME — which is exactly what gets plotted. Measured in the browser, points that
    // should translate rigidly instead spread by up to 1.0 px per frame.
    //
    // Anchoring the grid to absolute multiples of the bucket width fixes it: a sample keeps
    // its bucket for as long as the bucket width is unchanged, so the trace translates
    // rigidly and only hops when the grid origin advances a whole bucket — one pixel, all
    // points together. The plotted time is the bucket's OWN grid time rather than the mean
    // of whatever samples currently fall in it, so x cannot wobble as membership changes at
    // the edges; a bucket IS a pixel, so nothing is lost by quantising to its centre.
    var startI = 0;
    while (startI < chartBuf.length - 1 && chartBuf[startI].t < t0) startI++;
    var NB = Math.max(2, Math.round(PW));   // one bucket per plot pixel
    var ranges = {}, extents = {}, seriesMeans = {}, seriesDash = {};
    // Realistic traces the raw instrument, so it still carries sensor noise. Bucket
    // averaging alone thins out at short windows (fewer samples per bucket), so smooth
    // over a FIXED TIME width instead — the trace reads the same at 1 min and 30 min.
    // Truth needs none of this: the physics has no noise to remove.
    var secPerBucket = span / NB;
    var bOrigin = Math.floor(t0 / secPerBucket);   // absolute grid index of the left edge
    var SMOOTH_SEC = 3;
    /* SMOOTHING IS PER SIDE, NOT PER CHART (#454). It used to key on `chartTruth()`, which
     * was right while every trace on the chart came from the same side; a 'both' lane draws
     * an instrument and the physics TOGETHER, and running the 3-second centred average over
     * the true side would smooth a signal that has no noise in it — inventing a difference
     * between the two traces at exactly the moment the player put them side by side to
     * compare them. The comment above ("Truth needs none of this") was already the rule; it
     * simply had nowhere per-trace to live. */
    var kInd = Math.min(12, Math.floor(SMOOTH_SEC / Math.max(1e-6, secPerBucket) / 2));
    function smoothFor(side) { return side === 'phys' ? 0 : kInd; }
    /* ONE SIDE'S BUCKETED MEANS. Extracted from the loop below so a lane can ask for two of
     * them; the arithmetic is unchanged, including that the BAND is never smoothed. */
    function bucketSide(ser, side) {
      var sum = {}, cnt = {}, blo = {}, bhi = {};   // sparse per-bucket accumulators
      for (var j = startI; j < chartBuf.length; j++) {
        var val = seriesVal(ser, chartBuf[j], side);
        if (val == null || !isFinite(val)) continue;
        var bk = Math.floor(chartBuf[j].t / secPerBucket) - bOrigin;
        if (bk < 0) bk = 0; else if (bk >= NB) bk = NB - 1;
        if (cnt[bk] === undefined) { sum[bk] = 0; cnt[bk] = 0; blo[bk] = Infinity; bhi[bk] = -Infinity; }
        sum[bk] += val; cnt[bk] += 1;
        var ex = seriesExt(ser, chartBuf[j], val, side);
        if (ex[0] < blo[bk]) blo[bk] = ex[0];
        if (ex[1] > bhi[bk]) bhi[bk] = ex[1];
      }
      var means = [];
      for (var bk2 = 0; bk2 < NB; bk2++) {
        if (cnt[bk2] === undefined) continue;
        // the bucket's OWN time, not the mean of its members — see the grid note above
        means.push({ t: (bOrigin + bk2 + 0.5) * secPerBucket, v: sum[bk2] / cnt[bk2],
                     lo: blo[bk2], hi: bhi[bk2] });
      }
      // centred moving average — zero net lag, unlike an EWMA (a drifting or stuck
      // sensor survives it untouched; only the per-sample jitter goes)
      // What the player set carries no sensor noise, and averaging it smears the step just made
      // away from its own mark (#938: 700 ppm set read 647 for 3 s).
      var kSmooth = ser.setting ? 0 : smoothFor(side);
      if (kSmooth > 0 && means.length > 2 * kSmooth) {
        var sm = new Array(means.length);
        for (var m = 0; m < means.length; m++) {
          var a = Math.max(0, m - kSmooth), z = Math.min(means.length - 1, m + kSmooth), acc = 0;
          for (var q = a; q <= z; q++) acc += means[q].v;
          // the BAND is not smoothed — it is an envelope, and averaging it would shrink
          // the very excursions it exists to show
          sm[m] = { t: means[m].t, v: acc / (z - a + 1), lo: means[m].lo, hi: means[m].hi };
        }
        means = sm;
      }
      return means;
    }
    active.forEach(function (ser, si) {
      var side = sideOf(ser);
      var means = bucketSide(ser, sideSolid(side));
      var dashSide = sideDashed(side);
      var dashMeans = dashSide ? bucketSide(ser, dashSide) : null;
      var vmin = Infinity, vmax = -Infinity;
      // the BAND sets the range, not the line — otherwise a transient the band exists to
      // reveal would be drawn outside the axis and clipped away
      /* ONE SCALE FOR BOTH TRACES *(OWNER RULING, 2026-08-11, selecting "One lane, dashed
       * twin" from the options presented)*. The fit spans the UNION of the two sides, which
       * is the whole point: two independently-fitted axes would put an indicated 549 °F and
       * a true 551 °F on the same pixel and draw the disagreement as agreement. */
      function grow(list) {
        list.forEach(function (p) {
          var a2 = (p.lo != null && isFinite(p.lo)) ? p.lo : p.v;
          var b2 = (p.hi != null && isFinite(p.hi)) ? p.hi : p.v;
          if (a2 < vmin) vmin = a2; if (b2 > vmax) vmax = b2;
        });
      }
      grow(means);
      if (dashMeans) grow(dashMeans);
      seriesMeans[ser.id] = means;
      seriesDash[ser.id] = dashMeans;
      extents[ser.id] = [vmin, vmax];
    });
    // Two passes, because a series drawn on another's scale (`scaleOf`) widens the fit of one
    // the first pass has already been through.
    active.forEach(function (ser) {
      if (ser.scaleOf && extents[ser.scaleOf]) return;   // takes its mate's range, below
      var vmin = extents[ser.id][0], vmax = extents[ser.id][1];
      active.forEach(function (o) {
        if (o.scaleOf !== ser.id) return;
        vmin = Math.min(vmin, extents[o.id][0]); vmax = Math.max(vmax, extents[o.id][1]);
      });
      // STABLE auto-range. The old model eased lo/hi toward the data every frame, which
      // re-projected the WHOLE trace every frame — history that had already been drawn
      // kept sliding and changing shape. The axis now sits on a 1-2-5 ladder and is HELD:
      // it only re-fits when the data leaves the band, or when the data has been small
      // inside it for a sustained dwell. Between re-fits every drawn point is frozen.
      var sr = serRange(ser);
      var full = Math.abs(sr[1] - sr[0]) || 1;
      // Minimum zoom, so a dead-flat line doesn't fill the plot with rounding: a tenth
      // of full scale, and a fortieth for the slow-moving boron trend.
      // A series may name its own floor: power's tenth (12 %) hid a rod trim — 5 steps out
      // at 100 % moves power +0.8 % (MEASURED 2026-12-11, owner: "I cant see small changes").
      var minSpan = ser.minSpan || full * ((ser.id === 'boron' || ser.scaleOf === 'boron') ? 0.025 : 0.1);
      var h = chartRange[ser.id];
      if (!isFinite(vmin) || !isFinite(vmax)) {
        ranges[ser.id] = h ? [h.lo, h.hi] : [sr[0], sr[1]];
        return;
      }
      /* THE POLICY IS RD.ChartMath.holdRange (#393) — the same call the vital tiles make,
       * so the two cannot drift; it was duplicated here behind a KEEP-IN-SYNC comment.
       *
       * AND THE LANE SLIDE IS GONE (#440). This block used to shift each fitted band up or
       * down in VALUE so the trace would land at its allotted height inside one shared
       * plot — the reason `laneOf` existed. With one lane per indication there is nothing
       * to dodge: each trace owns its own vertical band outright, so the fit is just a fit
       * and the geometry is the lane's. That also retires the subtlety the old comment
       * here had to warn about (measure the shift from where the trace ACTUALLY sits, not
       * from the band centre, or traces land in the wrong lane).
       *
       * The clamp preference — don't spend height on values the quantity cannot take, a
       * level axis running to -50 % reads as broken — moves into holdRange's clampLo/Hi,
       * which is careful never to let it beat the data. */
      var rLo = Math.min(sr[0], sr[1]), rHi = Math.max(sr[0], sr[1]);
      var hr = RD.ChartMath.holdRange(h && { lo: h.lo, hi: h.hi }, vmin, vmax, {
        minSpan: minSpan, shrinkFrames: CHART_SHRINK_FRAMES, shrinkFor: h ? (h.small || 0) : 0,
        clampLo: rLo, clampHi: rHi
      });
      h = { lo: hr.lo, hi: hr.hi, small: hr.shrinkFor };
      chartRange[ser.id] = h;
      ranges[ser.id] = [h.lo, h.hi];
    });
    active.forEach(function (ser) { if (!ranges[ser.id]) ranges[ser.id] = ranges[ser.scaleOf]; });
    // NO LEGEND BLOCK (#440, spec §8). It carried a swatch, a name and the fitted range
    // for every trace — exactly the three things that now sit INSIDE each lane, where they
    // name the trace they belong to instead of asking the eye to match a colour. Removing
    // it is one of the structural savings the ~220 px budget is made of; trimming padding
    // alone does not get there. The strip keeps its own header for the window ladder.
    setHTML($('chartLegend'), '');
    // ---- ONE LANE PER INDICATION (#440, spec §8) --------------------------------
    // Each series gets its own vertical band. Traces are no longer overlaid, so per-lane
    // autoscale stops misleading — the false-correlation problem existed only because two
    // traces shared one vertical space. A 1 px hairline separates lanes; there is no gap,
    // no card, no shadow (the spec states that as a prohibition because it otherwise
    // returns every time this file is regenerated).
    // Split the pinned set into what gets a TRACE and what arrives as a NUMBER. Same list,
    // two renderings — pin once, and the stack decides which form fits rather than
    // shrinking every lane until none of them reads.
    var canvasEl = $('chartCanvas');
    var plotPx = (canvasEl && canvasEl.clientHeight) || 0;
    /* FULL-HEIGHT MARKS ON WHOLE SCREEN PIXELS (owner, 2026-12-11: "still some strobing ... mostly the strip
     * chart"). A viewBox unit is 1.3 screen px, so a 1 px mark at a fractional x lit two half-bright columns,
     * and as the chart scrolled each mark flashed between one bright line and two dim ones. */
    var pxX = canvasEl && canvasEl.clientWidth ? canvasEl.clientWidth / W : 1;
    var snapX = function (x) { return ((Math.floor(x * pxX) + 0.5) / pxX).toFixed(2); };
    var split = laneSplit(active.length, plotPx);
    // The lanes get the space the numeric rows do NOT take. In viewBox units, since that is
    // what the trace geometry is in.
    var laneH = plotPx ? (H * split.px / plotPx) : H;
    var order = pinOrder();
    var demoted = {};
    if (split.rows > 0) {
      var over = split.rows, keepPair = {};
      (cklChart.pair || []).forEach(function (id) { keepPair[id] = true; });   // the active walkthrough step's pair (applyCklChart)
      for (var pass = 0; pass < 2 && over > 0; pass++)   // pass 0 spares the pair; pass 1 only if the floor still needs it
        for (var oi = order.length - 1; oi >= 0 && over > 0; oi--) {
          if (!ui.series[order[oi]] || demoted[order[oi]] || (pass === 0 && keepPair[order[oi]])) continue;
          demoted[order[oi]] = true; over--;
        }
    }
    var traced = active.filter(function (s) { return !demoted[s.id]; });
    if (cklChart.pair) {   // the pair stacks on top, in pair order, so its two traces sit adjacent
      var pRank = function (s) { var i = cklChart.pair.indexOf(s.id); return i < 0 ? 99 : i; };
      traced = traced.map(function (s, i) { return [s, i]; }).sort(function (a, b) { return (pRank(a[0]) - pRank(b[0])) || (a[1] - b[1]); }).map(function (x) { return x[0]; });
    }
    var numeric = active.filter(function (s) { return demoted[s.id]; });
    var N = traced.length;
    var lastY = [], laneChrome = [], numRows = [];
    traced.forEach(function (ser, si) {
      var bnd = laneBand(si, N, laneH);
      var r = ranges[ser.id], lo = r[0], hi = r[1], rng = (hi - lo) || 1;
      var yOf = function (v) {
        var f = Math.max(0, Math.min(1, (v - lo) / rng));
        return bnd.bot - f * (bnd.bot - bnd.top);
      };
      // Hairline between lanes, under everything.
      if (si > 0) html += '<line x1="0" y1="' + (bnd.top - LANE_GAP).toFixed(1) + '" x2="' + W +
        '" y2="' + (bnd.top - LANE_GAP).toFixed(1) + '" stroke="#1e2831" stroke-width="0.6" vector-effect="non-scaling-stroke"/>';
      var mmB = seriesMeans[ser.id];
      // MIN/MAX BAND, drawn UNDER the line. Each bucket knows the extremes the plant
      // reached over the sim time it covers, so a transient shorter than the sample
      // interval still shows — at 3600x a bucket spans several seconds of plant and the
      // line alone would step straight over a relief lift inside it. Emitted only where
      // the band is wider than the stroke: at 1x it collapses onto the line.
      var wide = false, up = [], dn = [];
      for (var bi = 0; bi < mmB.length; bi++) {
        var m2 = mmB[bi];
        if (m2.lo == null || !isFinite(m2.lo) || m2.hi == null || !isFinite(m2.hi)) continue;
        var xb = ((m2.t - t0) / span * PW).toFixed(1);
        var yh = yOf(m2.hi), yl = yOf(m2.lo);
        if (yl - yh > 1.0) wide = true;
        up.push(xb + ',' + yh.toFixed(1));
        dn.push(xb + ',' + yl.toFixed(1));
      }
      var hot = seriesAlarmed(ser);
      if (wide && up.length > 1) {
        html += '<polygon points="' + up.concat(dn.reverse()).join(' ') + '" fill="' + ser.c +
          '" fill-opacity="0.22" stroke="none"/>';
      }
      var ly = bnd.bot;
      var pts = mmB.map(function (m) {
        var x = (m.t - t0) / span * PW;
        var y = yOf(m.v); ly = y;
        return x.toFixed(1) + ',' + y.toFixed(1);
      }).join(' ');
      html += '<polyline points="' + pts + '" fill="none" stroke="' + (hot ? lighten(ser.c) : ser.c) +
              '" stroke-width="' + (hot ? 2.2 : 1.4) + '" vector-effect="non-scaling-stroke"/>';
      /* THE DASHED TWIN — the physics side of a channel set to 'both' (#454). SAME HUE,
       * deliberately *(OWNER RULING, 2026-08-11, from the options presented)*: a second
       * colour would read as two unrelated channels sharing a box, where the dash reads as
       * "the same quantity, the other side" — which is the comparison the feature exists to
       * make. It also spends no second slot from a palette that already has 120 claimants.
       *
       * SAME HUE, LIGHTENED — and the lightening is not decoration, it is the whole reason
       * the twin is visible. MEASURED, or rather reasoned from the geometry and then seen in
       * a screenshot: on a healthy plant the two sides agree, so the twin's polyline lands on
       * the SAME PIXELS as the solid one. Painting colour X over colour X changes nothing —
       * a dash pattern is invisible when the thing showing through the gaps is the identical
       * colour. Tavg set to 'both' at hot full power drew exactly one visible line, so the
       * feature looked switched off at the moment it was most switched on. Lightening the
       * stroke makes the dashes read against the solid line where they coincide, and the two
       * still read as one quantity rather than as two unrelated channels.
       *
       * Drawn AFTER the solid line so the dashes sit on top. Only the solid trace gets the
       * min/max band: two overlapping 0.22-opacity polygons in one hue is mud, and the
       * physics side has no noise envelope worth the second draw. */
      var dashB = seriesDash[ser.id];
      if (dashB && dashB.length > 1) {
        html += '<polyline class="trace-phys" points="' + dashB.map(function (m) {
          return ((m.t - t0) / span * PW).toFixed(1) + ',' + yOf(m.v).toFixed(1);
        }).join(' ') + '" fill="none" stroke="' + lighten(ser.c) +
                '" stroke-width="1.1" stroke-dasharray="3,2.5"' +
                ' vector-effect="non-scaling-stroke"/>';
      }
      // Cursor value, not live value, while the pointer is over the plot. Nearest bucket
      // rather than an interpolation: a bucket IS a pixel, so the nearest one is what is
      // under the cursor, and inventing a value between two samples would be a reading the
      // plant never produced.
      var val = mmB.length ? mmB[mmB.length - 1].v : seriesVal(ser, chartBuf[chartBuf.length - 1], sideSolid(sideOf(ser)));
      var dval = dashB && dashB.length ? dashB[dashB.length - 1].v : null;
      var atCursor = false;
      if (chartCursor.frac != null && mmB.length) {
        var tc = t0 + chartCursor.frac * span;
        var best = null, bd = Infinity;
        for (var ci = 0; ci < mmB.length; ci++) {
          var d = Math.abs(mmB[ci].t - tc);
          if (d < bd) { bd = d; best = mmB[ci]; }
        }
        if (best) { val = best.v; atCursor = true; }
        // The twin follows the SAME cursor — a shared cursor that moved one of two traces
        // in one lane would be worse than none.
        if (dashB && dashB.length) {
          var db = null, dd = Infinity;
          for (var di = 0; di < dashB.length; di++) {
            var d2 = Math.abs(dashB[di].t - tc);
            if (d2 < dd) { dd = d2; db = dashB[di]; }
          }
          if (db) dval = db.v;
        }
      }
      lastY.push({ ser: ser, y: ly, hot: hot, val: val });
      // In-lane chrome: NAME top-left, RANGE top-right, VALUE in the fixed column. Each
      // lane prints its current range, so no lane's amplitude is ambiguous — which is what
      // makes per-lane autoscale honest. Emitted as HTML, not SVG: see laneBand.
      laneChrome.push({ ser: ser, top: bnd.top / H * 100, mid: (bnd.top + bnd.bot) / 2 / H * 100,
                        lo: lo, hi: hi, val: val, dval: dval, hot: hot, cursor: atCursor });
    });
    // The demoted channels, as numeric rows under the lanes. ~18 px each against a 44-56 px
    // lane, so a stack that cannot hold another trace can still hold several more numbers.
    numeric.forEach(function (ser) {
      var last = chartBuf[chartBuf.length - 1], sd = sideOf(ser), dsd = sideDashed(sd);
      // A demoted 'both' channel keeps BOTH figures. It is the same pinned channel in a
      // different rendering, so dropping the second side here would silently answer the
      // player's comparison with one number the moment the stack ran out of lanes.
      numRows.push({ ser: ser, val: seriesVal(ser, last, sideSolid(sd)),
                     dval: dsd ? seriesVal(ser, last, dsd) : null, hot: seriesAlarmed(ser) });
    });
    // Rewind-pick mode: mark every checkpoint inside the window as a jump target. FULL
    // HEIGHT across every lane, which is also the tier-1 event style #442 will use — a
    // plant-defining moment crosses the whole stack by construction.
    if (ui.rewindPick && service && service.checkpoints) {
      service.checkpoints.forEach(function (cp) {
        var t = cp.metadata.sim_time;
        if (t < t0 || t > t1) return;
        var x = snapX((t - t0) / span * PW);
        html += '<line class="cp-mark" x1="' + x + '" y1="0" x2="' + x + '" y2="' + H + '" stroke="#7ab0ff" stroke-width="1" stroke-dasharray="3,3" vector-effect="non-scaling-stroke"/>' +
                '<circle cx="' + x + '" cy="6" r="2.5" fill="#7ab0ff"/>';
      });
    }
    // TIER-1 EVENTS: full height across every lane (#442, spec §8). A scram, a turbine trip,
    // a safety injection or a mode change is plant-defining — it is context for every lane
    // at once, so it crosses all of them. Tier 2 goes in the ribbon below; tier 3 is off.
    var soe = (RD.Events && RD.Events.inWindow(t0, t1)) || [];
    soe.forEach(function (ev) {
      if (ev.tier !== 1) return;
      var x = snapX((ev.t - t0) / span * PW);
      var col = ev.actor === 'operator' ? '#5BB3C4' : '#D9A441';
      html += '<line class="soe-t1" x1="' + x + '" y1="0" x2="' + x + '" y2="' + H +
              '" stroke="' + col + '" stroke-width="1" stroke-opacity="0.55"' +
              (ev.actor === 'operator' ? ' stroke-dasharray="2,2"' : '') +
              ' vector-effect="non-scaling-stroke"/>';
    });
    /* WHERE THE RUN BEGAN — sim time zero *(OWNER, 2026-08-11: "The strip chart should have
     * a line to show the start of the sim at time=0.")*.
     *
     * Since the pre-seed removal (#501) the chart opens EMPTY and fills from the right, so
     * for the first `window` seconds this line marks where the record begins on an
     * otherwise-bare axis rather than a join with synthetic history. It stays: it is still
     * the only mark that says "the run started here".
     *
     * Distinct from every other full-height mark by construction: checkpoints are blue
     * `3,3`, tier-1 events amber (plant) or cyan `2,2` (operator), the cursor solid white.
     * This is a neutral slate `6,3` — it is not an event and nobody did it, it is where the
     * record starts. Drawn UNDER the cursor so hovering still reads cleanly over it.
     *
     * Only when zero is actually in frame. Past the first `window` seconds of a run it
     * scrolls off the left, which is correct — it is a moment, not a permanent axis. */
    var zeroPct = null;
    if (t0 <= clockZero && t1 >= clockZero) {   // T+0 on the player's clock
      var zx = ((clockZero - t0) / span * PW);
      zeroPct = zx / W * 100;
      html += '<line class="run-start" x1="' + snapX(zx) + '" y1="0" x2="' + snapX(zx) +
              '" y2="' + H + '" stroke="#8fa0ae" stroke-width="1" stroke-opacity="0.55"' +
              ' stroke-dasharray="6,3" vector-effect="non-scaling-stroke"/>';
    }
    /* THE PLAYER'S CONTROL MARKS (#938, owner 2026-12-10: "add markers to the chart for controls
     * … subtle and when you mouse over them they highlight"). A short tick on the bottom edge of
     * the lanes for each thing the player set (RD.Events.actions() decides what counts and runs
     * a string of taps together); one path for all of them, however many. Pointing at one turns
     * the cursor into its full-height line and names it. A click does nothing: the event ribbon's
     * marks rewind the plant, and a phone has no other way to point. */
    var acts = (RD.Events && !ui.rewindPick) ? RD.Events.actions() : [];
    var actPt = plotPx ? H / plotPx : 1;             // one screen pixel, in viewBox units
    var actW = canvasEl && canvasEl.clientWidth ? canvasEl.clientWidth / W : 1;   // screen px per viewBox x
    var actD = '', actShown = [];
    acts.forEach(function (m) {
      // A press just made is up to one sample newer than the newest row; held at the edge.
      if (m.t2 < t0 || m.t > t1 + CHART_SAMPLE_SEC) return;
      var x1 = Math.min(PW, Math.max(0, (m.t - t0) / span * PW)), x2 = Math.min(PW, Math.max(x1, (m.t2 - t0) / span * PW));
      actShown.push({ m: m, x1: x1, x2: x2 });
      actD += 'M' + snapX(x1) + ' ' + (laneH - 7 * actPt).toFixed(1) + 'V' + laneH.toFixed(1) +
              (x2 - x1 > 1 ? 'H' + x2.toFixed(1) : '');
    });
    if (actD) html += '<path class="ctl-marks" d="' + actD + '" vector-effect="non-scaling-stroke"/>';
    var actHit = [], foot = laneH / actPt;             // px, bottom of the lanes
    // The marks scroll under a still pointer (6 px a second on the 1-minute window), so a mark
    // once pointed at stays named until the pointer moves.
    var actKey = function (a) { return a.m.t + a.m.control; };
    if (!chartCursor.moved && chartCursor.acts) actHit = actShown.filter(function (a) { return chartCursor.acts[actKey(a)]; });
    else if (actShown.length && chartCursor.frac != null && chartCursor.y != null) {
      var reach = chartCursor.touch ? 14 : 6;            // px
      var cxPx = chartCursor.frac * PW * actW;
      if (chartCursor.y >= foot - (chartCursor.touch ? 40 : 18) && chartCursor.y <= foot + 2) {
        var off = function (a) { return Math.max(a.x1 * actW - cxPx, cxPx - a.x2 * actW, 0); };
        var dMin = Infinity, aNear = null;
        actShown.forEach(function (a) { var d = off(a); if (d <= reach && d <= dMin) { dMin = d; aNear = a; } });
        // Marks too close to point at separately are named together.
        if (aNear) actHit = actShown.filter(function (a) { return a === aNear || Math.abs(a.x1 - aNear.x1) * actW <= 3; });
      }
    }
    chartCursor.moved = false; chartCursor.acts = null;
    actHit.forEach(function (a) { (chartCursor.acts = chartCursor.acts || {})[actKey(a)] = true; });
    drawActTip(actHit, W, foot, plotPx);
    if (actHit.length) {
      var hx = actHit[0].x1, hx2 = actHit[actHit.length - 1].x2;
      html += '<path class="ctl-mark-hit" d="M' + hx.toFixed(1) + ' 0V' + laneH.toFixed(1) +
              (hx2 - hx > 1 ? 'H' + hx2.toFixed(1) : '') + '" vector-effect="non-scaling-stroke"/>';
    }
    // ONE line across every lane. Lanes are pixel-aligned on x by construction — they share
    // this viewBox and the same t0/span — so a single full-height line IS the shared cursor.
    if (chartCursor.frac != null && !actHit.length) {
      var cx = (chartCursor.frac * PW).toFixed(1);
      html += '<line class="cursor-line" x1="' + cx + '" y1="0" x2="' + cx + '" y2="' + H +
              '" stroke="rgba(255,255,255,.30)" stroke-width="1" vector-effect="non-scaling-stroke"/>';
    }
    setHTML(svg, html);
    drawLanes(laneChrome, numRows, zeroPct);
    // low-profile x-axis
    // Seconds read fine over a 30-min window; a rewind-pick span can be many hours
    // of sim, where "−72000s" is unreadable. Switch to h:mm:ss past ten minutes.
    // Built as a STRING behind the changed-only guard: this used to clear and re-append
    // six <span>s EVERY frame, for labels that only change when the window scrolls past
    // a tick.
    // ROUND FIRST, THEN TEST FOR ZERO — the right-hand tick used to read `rel === 0` on a
    // float that is only zero in exact arithmetic. `t0 + span` reconstructs `t1` bit-exactly
    // whenever `t0` and `t1` are within a factor of two (Sterbenz), which is why this looks
    // fine on a long run and is broken for the first `window` seconds of every one: while
    // sim time is under the window `t0` is NEGATIVE, `span` carries a ~1e-13 residue, and the
    // test misses. Both signs then print "−0s" — a WIDER label than "0" — so the whole flex
    // row of ticks slid sideways as it flipped. MEASURED on the default 300 s window over a
    // fresh run: 749 of the first 3200 frames read "−0s" and the label flipped 424 times;
    // on the 1800 s window, 4790 of 18200 and 1552 flips. The rounded value is what the
    // label SHOWS, so it is what the zero test has to read. Round rather than let hms()
    // floor, too, or the same residue prints a 360 s tick as 00:05:59.
    var axLong = span > 600, axHtml = '';
    for (var i = 0; i <= 5; i++) {
      var rel = Math.max(0, t1 - (t0 + span * i / 5));   // seconds BEFORE now, never negative
      var relR = Math.round(rel);   // ROUND, not hms()'s floor — 359.99999999999994 is a 6:00 tick
      axHtml += '<span>' + (relR === 0 ? '0' : '−' + (axLong ? hms(relR) : relR + 's')) + '</span>';
    }
    setHTML($('chartXAxis'), axHtml);
    // (`chartWindowLbl` went with the scrubber strip on 2026-08-11 — it printed the window
    //  span a second time, one line under the x-axis that already ends in that number.)
    drawSoe(soe, t0, span);
  }

  // The pointed-at control mark's label: what was set and when, as plant time. Sits beside
  // the line, on whichever side of it has room.
  var ACT_TIP_ROWS = 4;
  function drawActTip(hit, W, foot, plotPx) {
    var el = $('ctlTip'); if (!el) return;
    el.hidden = !hit.length;
    if (!hit.length) return;
    var rows = hit.slice(-ACT_TIP_ROWS).map(function (a) {
      var m = a.m, end = Math.floor(m.t2) > Math.floor(m.t) ? ' to ' + alarmClock(m.t2).replace('T+', '') : '';
      return '<div><b>' + esc(m.text) + '</b> <span>' + alarmClock(m.t) + end + '</span></div>';
    });
    if (hit.length > ACT_TIP_ROWS) rows.unshift('<div><span>' + (hit.length - ACT_TIP_ROWS) + ' more</span></div>');
    setHTML(el, rows.join(''));
    var pct = hit[0].x1 / W * 100, right = pct > 50;
    // Kept inside the chart, which is narrower than a long label's side of the line once the
    // alarm panel has taken its columns (#939); a label wider than the whole chart wraps.
    var box = el.closest('.strip-chart').getBoundingClientRect(), cv = $('chartCanvas').getBoundingClientRect();
    var host = el.offsetParent.getBoundingClientRect();
    el.style.maxWidth = Math.floor(box.width - 6) + 'px';
    var tw = Math.ceil(el.getBoundingClientRect().width), at = cv.left + pct / 100 * cv.width;
    var tx = Math.max(box.left + 3, Math.min(right ? at - 5 - tw : at + 5, box.right - 3 - tw));
    el.style.left = (tx - host.left).toFixed(1) + 'px';
    // Over the time axis, so it hides no trace; above a fingertip on a phone.
    el.style.bottom = (chartCursor.touch ? plotPx - foot + 44 : -21).toFixed(0) + 'px';
  }

  /* THE SOE RIBBON (#442, spec §8) — tier-2 component events on the shared time axis.
   *
   * CLUSTERING IS THE FEATURE, not a refinement. A trip cascade fires a dozen events inside
   * two seconds — turbine trip, reactor trip, MSIV shut, AFW start — and in a 30-minute
   * window that is one pixel. Drawn individually they overlap into a single illegible mark
   * that says "something happened" and nothing else. Collapsed into a counted badge they say
   * "twelve things happened here", which is the readable form of the same truth, and they
   * separate on their own as the window narrows. This is the detail that decides whether the
   * feature survives a real transient.
   *
   * OPERATOR ACTIONS ARE VISUALLY DISTINCT FROM PLANT RESPONSES. The spec calls this the most
   * valuable teaching distinction the timeline can carry: a student reads their own hand in
   * the record and sees cause and effect directly rather than being told about it afterwards.
   * Cyan for what you did, amber for what the plant did — and the actor is stamped at
   * emission (#437), never inferred here from proximity.
   */
  var CLUSTER_PX = 6;                    // marks closer than this collapse into one badge
  function drawSoe(events, t0, span) {
    var host = $('soeRibbon'); if (!host) return;
    // A control the player worked is a mark on the chart itself (#938), so it is not drawn twice.
    var t2 = events.filter(function (e) { return e.tier === 2 && !e.act; });
    if (!t2.length) { setHTML(host, ''); return; }
    var w = host.clientWidth || 400;
    var plotW = w * CHART_PLOT_FRAC;
    var clusters = [], cur = null;
    t2.forEach(function (ev) {
      var x = (ev.t - t0) / span * plotW;
      if (cur && x - cur.x <= CLUSTER_PX) { cur.n++; cur.evs.push(ev); if (ev.actor === 'operator') cur.op = true; }
      else { cur = { x: x, n: 1, evs: [ev], op: ev.actor === 'operator' }; clusters.push(cur); }
    });
    setHTML(host, clusters.map(function (c) {
      var label = c.evs.slice(0, 6).map(function (e) { return soeLabel(e); }).join(', ') +
                  (c.evs.length > 6 ? ' +' + (c.evs.length - 6) + ' more' : '');
      var pct = (c.x / w * 100).toFixed(2);
      // The cluster's component ref is the first one IN IT that has a ref, not the first
      // event's. A trip cascade leads with alarms, which carry none — taking evs[0].ref
      // blindly meant a badge containing a PORV open and an MSIV shut pointed at nothing,
      // and the highlight bus had nothing to light. Measured: every marker after a scram
      // came back with ref=null.
      var ref = null;
      for (var ri = 0; ri < c.evs.length && !ref; ri++) ref = c.evs[ri].ref || null;
      return '<span class="soe-mark' + (c.op ? ' op' : '') + (c.n > 1 ? ' many' : '') +
             '" style="left:' + pct + '%" title="' + esc(label) + '"' +
             ' data-soe-t="' + c.evs[0].t + '"' +
             (ref ? ' data-soe-ref="' + esc(ref) + '"' : '') +
             '>' + (c.n > 1 ? c.n : '') + '</span>';
    }).join(''));
  }
  // Event type -> the words an operator would use. Falls back to the raw type rather than
  // hiding an event nobody has named yet — an unlabelled mark still says WHEN.
  var SOE_WORDS = {
    scram: 'Reactor trip', turbine_trip: 'Turbine trip', safety_injection: 'Safety injection',
    station_blackout: 'Station blackout', ac_restored: 'AC restored', mode_change: 'Mode change',
    accumulator_discharge: 'Accumulators discharging', hydrogen_burn: 'Hydrogen burn',
    porv_open: 'PORV open', porv_shut: 'PORV shut', msiv_shut: 'MSIV shut',
    rcp_start: 'RCP start', rcp_stop: 'RCP stop', afw_start: 'AFW start', afw_stop: 'AFW stop',
    rhr_in_service: 'RHR in service', rhr_secured: 'RHR secured',
    ctmt_spray_start: 'Containment spray', ctmt_spray_stop: 'Containment spray off',
    condenser_lost: 'Condenser lost', cmd_inject_failure: 'Failure injected', cmd_clear_failure: 'Failure cleared',
    cmd_start_checklist: 'Walkthrough started', cmd_start_follow: 'Walkthrough started', cmd_start_scenario: 'Scenario started',
    alarm: 'Alarm', alarm_clear: 'Alarm clear'
  };
  function soeLabel(ev) {
    var w = SOE_WORDS[ev.type] || (ev.type.indexOf('cmd_') === 0 ? ev.type.slice(4).replace(/_/g, ' ') : ev.type);
    if (ev.type === 'alarm' && ev.detail && ev.detail.id) {
      var al = ((latest && latest.alarms) || []).filter(function (a) { return a.id === ev.detail.id; })[0];
      w = 'Alarm: ' + ((al && al.tile_label) || ev.detail.id.replace(/_/g, ' '));
    }
    if (ev.type === 'mode_change' && ev.detail) w = 'Mode ' + ev.detail.from + ' → ' + ev.detail.to;
    return alarmClock(Math.max(0, ev.t)).replace('T+', '') + '  ' + w + (ev.actor === 'operator' ? '  (you)' : '');
  }

  /* LANE CHROME — name, range and value, as HTML over the SVG (#440, spec §8).
   *
   * This replaces the floating value chips and their collision-spread. With traces
   * overlaid in one plot, chips had to be pushed apart so two lines close together did not
   * stack their numbers; there was a whole spreading algorithm for it, including a
   * measured chip height because a fixed percentage separated chips that still overlapped.
   * With one lane per indication the value belongs at the LANE's centre and two values can
   * never collide, so the algorithm is not simplified — it is unnecessary.
   *
   * FIXED-WIDTH NUMERIC COLUMN, TABULAR FIGURES (in shell.css). Otherwise values shift
   * horizontally as digit counts change and the whole stack jitters; on a display watched
   * for an hour that is worse than it sounds.
   *
   * Labels and values live INSIDE the lane, and the time axis is drawn once for the stack
   * — no title row, no per-lane axis, no legend block with swatches. Those are the
   * STRUCTURAL savings the ~220 px budget is made of; trimming padding alone does not get
   * there. The measured geometry is ui/test_panel/lane_reference.html.
   */
  function drawLanes(lanes, numRows, zeroPct) {
    var host = $('chartFloats'); if (!host) return;
    numRows = numRows || [];
    if (!lanes.length && !numRows.length) { setHTML(host, ''); return; }
    /* The run-start line's LABEL. Without it the line is one more unexplained vertical among
     * checkpoints, tier-1 events and the cursor — and the x-axis cannot disambiguate it,
     * because those ticks read seconds BEFORE NOW ("−300s … 0"), so the axis's own "0" is the
     * right-hand edge and means the opposite of this mark. HTML, in the floats layer, for the
     * reason stated on drawLanes: the SVG is preserveAspectRatio="none" over a fixed 400x120
     * box, so any <text> in it is squashed non-uniformly with the panel. */
    // …and it is DROPPED when channels have been demoted to numeric rows, because those
    // occupy the bottom strip it would otherwise sit in. The LINE still draws — only its
    // label goes, which is the right half to lose: the mark stays, the collision does not.
    var zeroTag = (zeroPct == null || numRows.length) ? '' :
      '<div class="run-start-tag" style="left:' + zeroPct.toFixed(2) + '%">T+0</div>';
    var h = lanes.map(function (L) {
      var s = L.ser;
      /* A 'both' lane prints BOTH readings in the one value column — the instrument first
       * and the physics under it, styled to match its dashed trace. The pair is the point
       * of the setting: overlapping traces tell you the two agree, but only the two numbers
       * tell you BY HOW MUCH, which is the question #449 raised (three steady-state
       * disagreements 20-400x larger than instrument lag). */
      return '<div class="lane-chrome' + (L.hot ? ' hot' : '') + '" data-ser="' + esc(s.id) +
               '" style="top:' + L.top.toFixed(2) + '%">' +
               '<span class="lane-name" style="color:' + s.c + '">' + mesc(s.label) + '</span>' +
               '<span class="lane-rng">' + mesc(s.fmt(L.lo)) + ' – ' + mesc(s.fmt(L.hi)) + '</span>' +
             '</div>' +
             '<div class="lane-value' + (L.hot ? ' hot' : '') + (L.cursor ? ' at-cursor' : '') +
               (L.dval == null ? '' : ' paired') + '" style="top:' + L.mid.toFixed(2) +
               '%;--cf:' + s.c + '">' + mesc(L.val == null ? '—' : s.fmt(L.val)) +
               (L.dval == null ? '' : '<span class="lane-value-phys">' + mesc(s.fmt(L.dval)) + '</span>') +
             '</div>';
    }).join('');
    // The numeric rows sit under the lanes in their own strip. They are the SAME pinned
    // list rendered differently, not a second feature — which is why they share this host
    // and the value column's alignment.
    if (numRows.length) {
      h += '<div class="lane-nums">' + numRows.map(function (R) {
        return '<div class="lane-num' + (R.hot ? ' hot' : '') + '" style="--cf:' + R.ser.c + '">' +
                 '<span class="lane-name" style="color:' + R.ser.c + '">' + mesc(R.ser.label) + '</span>' +
                 '<span class="lane-numv">' + mesc(R.val == null ? '—' : R.ser.fmt(R.val)) +
                   (R.dval == null ? '' : ' <span class="lane-value-phys">' + mesc(R.ser.fmt(R.dval)) + '</span>') +
                 '</span>' +
               '</div>';
      }).join('') + '</div>';
    }
    setHTML(host, h + zeroTag);
  }

  /* ==================================== CHART SETTINGS WINDOW (#454, 2026-08-11) ========
   * *(OWNER DIRECTIVE: "The strip chart option menu should be like the plant selection
   * menu. It should be large and pause the sim. … It should list all the indications you
   * can put on the chart with their current values. You should be able to choose the
   * indication or the physics value for each. Put a radial next to each value to let the
   * user choose so they could even choose both the indication and physics if they want.")*
   *
   * IT PAUSES, reversing the anchored popover this replaces. That panel argued you change
   * how you are watching a transient WHILE it runs; the argument does not survive the
   * change of size, because a full-screen overlay covers the board and that is precisely
   * the case openModal's hold exists for. Routing through openModal/closeModal also means
   * the resume is correct for free: closing releases only the `modal` hold, so a plant the
   * player had already stopped with ⏸ stays stopped.
   *
   * ONE SOURCE OF TRUTH, still — and since #477 this window is the ONLY place `ui.series` is
   * written, the Indications tab's tick having been repurposed to the Monitoring list. The
   * side is the only NEW state, and it lives in `ui.seriesSide` where sideOf() reads it.
   * syncIndCells() carries a change here back to the list's passive "trending" dots.
   *
   * Module level, not inside bindUI(): render() has to reach renderChartSettings the same
   * way it reaches renderIndications. Only the listeners live in bindUI. */
  var csRows = [];                 // { ser, row, iv, pv, ib, pb } — node refs, built once
  function csOpen() { return !$('chartOverlay').hidden; }
  function buildChartSettings() {
    var list = $('coList'); if (!list) return;
    csRows = [];
    // Mirror the live window ladder rather than hard-coding rungs: the labels change with
    // time acceleration (syncChartWindows rewrites them), so a static copy would go stale.
    var src = $('graphWindow'), dst = $('chartOptsWin');
    if (src && dst) dst.innerHTML = src.innerHTML;
    var soe = $('coSoe'); if (soe) soe.checked = !ui.soeOff;
    var grp = null, html = '';
    prof().series.forEach(function (ser) {
      if (ser.grp !== grp) {
        if (grp !== null) html += '</div>';
        grp = ser.grp;
        html += '<div class="cs-grp"><h5>' + esc(grp || '') + '</h5>';
      }
      var av = sideAvail(ser);
      // A side this series does not have gets a DISABLED selector and a dash, not a
      // missing cell: the column has to stay readable down the list, and "this channel
      // has no instrument" is itself worth seeing — it is how the physics-only quantities
      // (decay heat, void, reactivity) announce themselves.
      html += '<div class="cs-row" data-cs="' + esc(ser.id) +
              '" data-cs-label="' + esc((ser.label || '').toLowerCase()) + '">' +
              '<span class="cs-name">' + esc(ser.label) + '</span>' +
              csPick(ser, 'ind', av.ind) + csPick(ser, 'phys', av.phys) +
              '</div>';
    });
    if (grp !== null) html += '</div>';
    setHTML(list, html);
    list.querySelectorAll('.cs-row').forEach(function (row) {
      var id = row.getAttribute('data-cs'), ser = seriesById(id);
      if (!ser) return;
      csRows.push({ ser: ser, row: row,
        ib: row.querySelector('[data-cs-side="ind"]'), pb: row.querySelector('[data-cs-side="phys"]'),
        iv: row.querySelector('[data-cs-val="ind"]'), pv: row.querySelector('[data-cs-val="phys"]') });
    });
    syncChartSettings();
    applyCsFilter();
    if (latest) renderChartSettings(latest);
  }
  function csPick(ser, side, avail) {
    return '<label class="cs-pick' + (avail ? '' : ' na') + '">' +
           '<input type="checkbox" data-cs-side="' + side + '"' + (avail ? '' : ' disabled') + '>' +
           '<span class="cs-val" data-cs-val="' + side + '">—</span></label>';
  }
  /* The selectors are DERIVED from (ui.series, ui.seriesSide) through sideOf, never held
   * separately. That is what keeps this window agreeing with the Indications tab's plain
   * tickbox: ticking a channel there gives it its default side, and this reads that back
   * rather than remembering something of its own. */
  function syncChartSettings() {
    csRows.forEach(function (r) {
      var side = sideOf(r.ser);
      var on = { ind: side === 'ind' || side === 'both', phys: side === 'phys' || side === 'both' };
      if (r.ib) r.ib.checked = !!on.ind;
      if (r.pb) r.pb.checked = !!on.phys;
      r.row.classList.toggle('on', !!side);
    });
    var n = Object.keys(ui.series).filter(function (k) { return ui.series[k]; }).length;
    txt($('coCount'), n + (n === 1 ? ' channel plotted' : ' channels plotted'));
  }
  /* THE VALUES, LIVE — requirement 3. They come from the Indications tab's OWN functions
   * rather than from anything written here, because "matches the Indications tab" is the
   * requirement and a second formatter is how two surfaces start disagreeing about the
   * same channel. seriesLive() reads the instrument (or the demand, or truth where a
   * series has nothing else); seriesTrue() prefers the curated physics prose. */
  function renderChartSettings(s) {
    if (!csRows.length || !csOpen()) return;
    csRows.forEach(function (r) {
      var av = sideAvail(r.ser);
      // `title` as well as text: a curated physics reading can be two facts long and the
      // column ellipsises the tail, so hovering has to be able to give it back.
      if (r.iv && av.ind) {
        var iv = seriesLive(r.ser, s);
        var ishown = (iv == null || /NaN|Infinity/.test(iv)) ? '—' : iv;
        if (r.iv.textContent !== ishown) { r.iv.textContent = ishown; r.iv.title = ishown; }
      }
      if (r.pv && av.phys) {
        var pv = seriesTrue({ ser: r.ser, phys: indPhysIdx[r.ser.id] || null }, s);
        var pshown = (pv == null || /NaN|Infinity/.test(pv)) ? '—' : pv;
        if (r.pv.textContent !== pshown) { r.pv.textContent = pshown; r.pv.title = pshown; }
      }
    });
  }
  function applyCsFilter() {
    var q = (($('coFilter') || {}).value || '').trim().toLowerCase();
    var list = $('coList'); if (!list) return;
    var rows = list.querySelectorAll('[data-cs-label]');
    for (var i = 0; i < rows.length; i++) {
      rows[i].style.display = (!q || rows[i].getAttribute('data-cs-label').indexOf(q) !== -1) ? '' : 'none';
    }
    // A group whose every row is filtered out should not leave its heading behind.
    var grps = list.querySelectorAll('.cs-grp');
    for (var g = 0; g < grps.length; g++) {
      var any = grps[g].querySelectorAll('[data-cs-label]'), vis = 0;
      for (var k = 0; k < any.length; k++) if (any[k].style.display !== 'none') vis++;
      grps[g].style.display = vis ? '' : 'none';
    }
  }
  function openChartSettings() { buildChartSettings(); openModal('chartOverlay'); }
  function closeChartSettings() { closeModal('chartOverlay'); }

  // ============================================================ pause / resume
  /* ONE way to stop the plant, and it remembers WHY (#439, spec §1).
   *
   * There used to be four copies of `service.stop(); playBtn.textContent='▶';
   * playBtn.classList.add('paused')` — scenario start, rewind pick, plant switch and
   * reset — and every new pausing surface was a fifth. Worse, none of them recorded a
   * REASON, and two downstream rules need one: a modal must not resume a plant the
   * player had already paused by hand, and the chart must not rescale during rewind
   * review (#441) — both are questions about why we are stopped, not whether.
   *
   * CLOSING A MODAL NEVER RESUMES (spec §13). `clearPause` drops the reason and leaves
   * the plant stopped; the play button is the only thing that starts it. That is
   * deliberate: coming back from Settings into a running plant you stopped looking at
   * is how an unwatched transient happens, and the button is one click away.
   */
  var pauseWhy = {};                     // reason -> true, for anything currently holding the plant
  function syncPlayBtn() {
    var b = $('playBtn'); if (!b) return;
    var run = !!service.running;
    /* a beat (`beat_s`) alone is the walkthrough holding a moment, not a pause to resume from: the
     * button keeps its running face (the board still freezes, below, on the real `run`) */
    var pk = Object.keys(pauseWhy), beatOnly = !run && pk.length > 0 && pk.every(function (k) { return k === 'beat'; });
    b.textContent = (run || beatOnly) ? '⏸' : '▶';
    b.classList.toggle('paused', !run && !beatOnly);
    if (run) b.classList.remove('attention');
    /* THE BOARD HAS TO BE TOLD, because pausing is exactly the moment it stops being
     * told anything *(OWNER DIRECTIVE, 2026-08-11: "All animations should stop when the
     * sim is paused.")*.
     *
     * The freeze used to ride on render(), reading `metadata.running` off the snapshot.
     * But pausing STOPS THE BROADCAST, so no snapshot arrives and render() never runs:
     * the board kept its last running frame and animated on. MEASURED, paused: 106 of
     * 112 running animations, 105 of them inside the board stage that `.bd-frozen` is
     * supposed to cover — the rule was right and nothing ever added the class. The one
     * place it appeared to work was startup, where an unrelated first paint happened to
     * carry running:false.
     *
     * A pause is a UI event, not a plant event, so it is pushed here rather than waited
     * for. render() still sets it too — that path is correct when a snapshot does arrive. */
    try {
      var B = window.RD && RD.PwrBoard;
      if (B && B.setRunning && B.isMounted && B.isMounted()) B.setRunning(run);
    } catch (e) {}
    /* #691: A PAUSED PLANT IS ACCELERATING AT NO RATE AT ALL, so the previously-selected
     * speed button must not read as current. This can't wait for syncSpeedUI's own repaint
     * because pausing never changes `time_acceleration` (see resumeSim below) — pausing
     * STOPS THE BROADCAST, same as the board-freeze note above, so no snapshot ever arrives
     * to trigger it. Clear the lit rung by hand, and drop `lastSpeedSync`'s memory so the
     * NEXT real snapshot always repaints — even if it lands back on the same number (a
     * pause/resume that never touched the speed dropdown at all, e.g. the chart-settings
     * modal), which the `v === lastSpeedSync` guard would otherwise skip silently. */
    if (!run && !beatOnly) {   // a beat keeps its rung lit (MEASURED: 1 of 88 samples 40 ms apart caught it dark before this)
      var speedSeg = $('speed');
      if (speedSeg) speedSeg.querySelectorAll('[data-speed].on').forEach(function (x) { x.classList.remove('on'); });
      lastSpeedSync = null;
    }
    updatePausedVeil();
  }
  /* THE PAUSED VEIL (quick win 4, owner 2026-10-10). A stopped clock was a small amber icon:
   * leaving the Quick tour with Escape left the plant frozen (measured: simTime 1.4 s and
   * not moving, play button 'play paused') with nothing on the board to say so. The veil is a
   * big "PAUSED" over the board whose Resume button presses the play button (the one source of
   * truth). It shows ONLY for a plain stop -- the player's own pause, the tour's hold, a stop with
   * no named reason. It stays off for a hold that already explains itself or covers the board:
   * the walkthrough step's pause (its card says so), a modal, a rewind review, scenario content,
   * a plant rebuild -- and while the tour is up. The veil passes clicks through except its
   * button, so a paused plant can still be inspected and commanded. The 2026-08-11 removal of
   * the old full-board curtain was about a pause the plant no longer starts in; it loads running. */
  function updatePausedVeil() {
    var area = $('viewArea'); if (!area || !service) return;
    var el = $('pausedVeil');
    if (!el) {
      el = document.createElement('div');
      el.id = 'pausedVeil'; el.className = 'paused-veil';
      el.innerHTML = '<button type="button" class="paused-veil-btn" id="pausedVeilBtn" aria-label="Paused. Resume the simulation">' +
        '<span class="pv-word">PAUSED</span><span class="pv-go">▶ Resume</span></button>';
      el.querySelector('button').addEventListener('click', function () { if (!service.running) $('playBtn').click(); });
      area.appendChild(el);
      // The board refits to its own ResizeObserver, after any resize event; one frame later it has.
      new ResizeObserver(function () { requestAnimationFrame(placePausedVeil); }).observe(area);
    }
    var plain = Object.keys(pauseWhy).every(function (k) { return k === 'user'; });
    var was = el.classList.contains('on'), on = !service.running && plain && !tourOn;
    el.classList.toggle('on', on);
    if (on && !was) placePausedVeil();
  }
  /* The PAUSED button goes to the nearest spot to the middle of the board that covers no control.
   * Dead centre it lay on the AFW valve (1440x900): a click there pressed Resume, the valve stayed
   * shut, and the Three Mile Island recovery failed without a word (#934, 2026-12-10). */
  function placePausedVeil() {
    var btn = $('pausedVeilBtn'), area = $('viewArea'); if (!btn || !area || !btn.offsetParent) return;
    btn.style.transform = '';
    var b = btn.getBoundingClientRect(), A = area.getBoundingClientRect(), pad = 6, best = null;
    function rects(q) {
      return [].filter.call(document.querySelectorAll(q), function (e) { return e !== btn && !btn.contains(e); })
        .map(function (e) { return e.getBoundingClientRect(); }).filter(function (r) { return r.width > 0; });
    }
    var controls = rects('#viewArea button, #viewArea input, #viewArea select, #viewArea [style*="cursor: pointer"]');
    // Off the board altogether where there is room (a phone); else clear of the controls.
    [controls.concat(rects('#viewArea [data-item]')), controls].forEach(function (hits) {
      if (best) return;
      for (var dy = -Math.floor(A.height / 2); dy <= A.height / 2; dy += 6) {
        for (var dx = -Math.floor(A.width / 2); dx <= A.width / 2; dx += 6) {
          var l = b.left + dx - pad, r = b.right + dx + pad, t = b.top + dy - pad, m = b.bottom + dy + pad, d = dx * dx + dy * dy;
          if ((best && d >= best.d) || l < A.left || r > A.right || t < A.top || m > A.bottom) continue;
          if (!hits.some(function (h) { return h.left < r && h.right > l && h.top < m && h.bottom > t; })) best = { d: d, x: dx, y: dy };
        }
      }
    });
    if (best) btn.style.transform = 'translate(' + best.x + 'px,' + best.y + 'px)';
  }
  function pauseSim(reason) {
    pauseWhy[reason || 'user'] = true;
    if (service.running) service.stop();
    syncPlayBtn();
  }
  function clearPause(reason) { delete pauseWhy[reason || 'user']; updatePausedVeil(); }   // NOT a resume — see above
  function pausedFor(reason) { return !!pauseWhy[reason]; }
  function resumeSim() {
    pauseWhy = {};                       // the player said go: every hold is released
    /* #691: play-from-pause always lands at 1x, never the speed that was showing when the
     * player paused (that speed only ever meant "the plant was accelerating at N× until it
     * stopped being watched" — it is not a request to resume there). Reuse the exact path
     * the speed buttons themselves use (`ui/app.js` speed-segment click handler) rather than
     * writing `service.timeAcceleration` directly or routing through the service's
     * `speed_snap` drop-to-1x path (`layers/simulation_service.js` attention-stop branch) —
     * that path toasts "Dropped to real time" and would misreport a deliberate play press as
     * the plant interrupting the player. `warpNote` is retired for the same reason: this is
     * the player's own act, not a plant-declared drop, so the line under the speed bar must
     * not blame one — UNLESS the hold it names is still standing, in which case nulling it
     * here is the #710 defect: pause/resume inside the accumulator arming window never changes
     * `true_state.speed_hold`, so the note must survive (`retireWarpNote` checks the live
     * state rather than assuming an act means the hold is over). Sent BEFORE `service.start()`,
     * while the service still reads as stopped, so `cmd()`'s own `if (!service.running)
     * render(...)` fires and the 1x button is lit immediately rather than waiting on the next
     * broadcast. */
    retireWarpNote();
    cmd({ action: 'set_speed', value: 1 });
    if (!service.running) service.start();
    syncPlayBtn();
  }
  /* MODAL class (spec §1): covers the board, so it pauses. One reason for all of them —
   * they are mutually exclusive in practice, and since closing never resumes, a shared
   * key cannot leak a hold. Use these instead of touching `.hidden` directly, or the
   * next modal added will be the one that forgets. */
  /* ---- THE SIMULATION-HALTED DIALOG (#520) ----------------------------------------------------
   * The new-physics engine HOLDS when the plant leaves the range its property library is
   * characterised over: state frozen, clock running, every command still accepted and doing
   * nothing (`engines/pwr2/pwr2_engine.js` — the #487/#499 contract). That is the honest
   * continuation, and #517 published `model_held` so it could be SEEN — but nothing displayed it,
   * so a player still got a plausible, internally consistent, completely static plant. Measured on
   * the Three Mile Island timeline: 160 minutes of it, every command "accepted".
   *
   * ⚠ EDGE-TRIGGERED, AND IT HAS TO BE. The latch NEVER clears — nothing in the repo sets
   * `_dead = false` or `beyond_model = false`, by design — so a bare `if (ts.model_held) open()`
   * re-opens the dialog on every frame and the player can never dismiss it or reach the board
   * behind it. `heldShown` is the edge; `rebuildPlantUI` clears it so a LATER halt shows again.
   *
   * ⚠ AND DISMISSING IT MUST NOT LOSE THE FACT. The dialog is the only thing that says the model
   * stopped, so "Leave it — let me look at the board" would re-create the exact defect this issue
   * is about if it were the end of the story. The clock therefore carries a HELD marker for as
   * long as the condition stands, which is a per-frame class rather than an edge. */
  var heldShown = false;
  function checkPlantHeld(s) {
    var ts = s && s.true_state;
    var held = !!(ts && ts.model_held);
    var clk = $('clock');
    if (clk) clk.classList.toggle('clk-held', held);
    if (!held) { heldShown = false; return; }
    if (heldShown) return;
    heldShown = true;
    var why = ts.model_held_why && ts.model_held_why !== 'none' ? ts.model_held_why : '';
    var el = $('haltWhy');
    if (el) el.textContent = why ? 'Reported cause — ' + why : '';
    openModal('haltOverlay');
  }

  function openModal(id) {
    var wasRunning = service.running;
    pauseSim('modal');
    // Repaint once on the way down, or the board behind the modal keeps the last
    // running frame and the veil that says PAUSED never appears — which is the only
    // cue, when the modal closes, that the plant is stopped and waiting for ▶.
    if (wasRunning) { latest = service.assembleSnapshot(); render(latest); }
    $(id).hidden = false;
  }
  /* Closing releases THIS hold, and resumes only if no other hold is left
   * *(OWNER DIRECTIVE, 2026-08-11: "Sim should start running not paused.")*.
   *
   * This reverses the old "closing never resumes" rule, which existed to protect a
   * paused-at-start plant that no longer exists. The reversal is SAFE BECAUSE THE HOLDS
   * ARE NAMED: an explicit ▶/⏸ press sets `user`, a modal sets `modal`, so closing a
   * modal over a plant the player deliberately paused finds `user` still standing and
   * leaves it stopped. A single boolean could not tell those apart, which is why the
   * reason map is what makes this rule expressible at all. */
  function closeModal(id) {
    $(id).hidden = true;
    releaseHold('modal');
  }
  /* RELEASE A HOLD AND START IF NOTHING ELSE IS STANDING — closeModal's tail, extracted
   * *(OWNER, 2026-08-11: "When i close the plant menu after starting the sim the sim should
   * start playing. it currently starts paused.")*.
   *
   * THE HOLDS SPLIT IN TWO AND ONLY ONE KIND WAS EVER RELEASED. `modal`, `plant_change` and
   * `reset` are TRANSIENT and mechanical — they cover a window being up or a rebuild being
   * half done, and they should end when that does. `user` and `content` are DELIBERATE:
   * someone (the player, or a scenario) decided the plant should be stopped, and only they
   * may lift it. Only `modal` was ever released; the other two were taken with pauseSim()
   * and then cleared by nothing except the ▶ button, which wipes the whole map.
   * (`rewind` is left on plain clearPause deliberately — cancelling the picker returning you
   * to a running plant is a separate behaviour question nobody has asked for.)
   *
   * That is the reported bug, and it is an ORDERING one. Free Play runs
   * `closeMissionSelect(); switchEngine(...)`: the close correctly releases `modal` and
   * starts the plant, and the switch immediately takes `plant_change` for the rebuild and
   * keeps it for ever. The plant ran for a few milliseconds and then stopped for good, so
   * the modal logic looked broken when it was working perfectly.
   *
   * Extracted rather than copied to the three call sites: a hold whose release is spelled
   * out at each site is a hold that will be taken somewhere new and not released, which is
   * exactly how this one got here. */
  function releaseHold(reason) {
    clearPause(reason);
    if (!Object.keys(pauseWhy).length && !service.running) { service.start(); syncPlayBtn(); }
  }

  // ============================================================ commands
  /* The restart confirm (Free Play / walkthrough / lesson Start over a plant that has run, and
   * Reset). A row beside the pressed button: the sentence and two buttons, nothing that expires. */
  var restartAnchor = null;
  function clearRestartConfirm(disarm) {
    var row = document.querySelector('.mp-confirm');
    if (row && row.parentNode) row.parentNode.removeChild(row);
    if (restartAnchor && disarm !== false) {
      restartAnchor.removeAttribute('data-armed');
      if (restartAnchor.hasAttribute('data-mreset')) restartAnchor.setAttribute('data-mreset', 'arm');
    }
    restartAnchor = null;
  }
  function showRestartConfirm(anchor) {
    restartAnchor = anchor;
    var row = document.createElement('div');
    row.className = 'mp-confirm'; row.setAttribute('role', 'alert');
    row.innerHTML = '<span>This restarts the plant. Your current plant will be lost.</span>' +
      '<button class="btn mp-confirm-go" data-mconfirm-go="1">Restart plant</button>' +
      '<button class="btn" data-mconfirm-cancel="1">Cancel</button>';
    anchor.parentNode.insertBefore(row, anchor.nextSibling);
    var go = row.querySelector('[data-mconfirm-go]'); if (go && go.focus) go.focus();
  }
  /* Player-facing text for an engine "… BLOCKED: …" refusal: the trip-latched rod drive refusal says
   * what to do in the board's own words; any other keeps its text minus a bracketed "[sourced, …]"
   * citation (the citation belongs in the engine comment and the manual, not on the player's board). */
  /* LEARNING REGISTER: A CODE IS SPELLED OUT THE FIRST TIME A REFUSAL USES IT (#818 review). The
   * engine's refusals are written in plant shorthand ("MFW RESTORE BLOCKED", "Secure the ECCS",
   * "requires P-4"); the rod drive one was rewritten whole, every other reached a newcomer raw.
   * The Industry register keeps the engine's text. A code already followed by its own
   * parenthesis ("P-4 (a reactor trip)") is left alone. */
  var BLOCK_CODES = {
    MFW: 'main feedwater', AFW: 'auxiliary feedwater', ECCS: 'emergency core cooling system',
    RPS: 'reactor protection system', RHR: 'residual heat removal', SI: 'safety injection',
    RCS: 'reactor coolant system', FWI: 'feedwater isolation', SG: 'steam generator',
    PORV: 'pressurizer relief valve', MSIV: 'main steam isolation valve',
    'P-4': 'the reactor-tripped signal', 'P-6': 'the intermediate-range permissive',
    'P-7': 'the low-power permissive',
    'P-10': 'the power-range permissive', 'P-11': 'the low-pressure permissive', 'P-14': 'the high steam generator level signal'
  };
  function spellCodes(m) {
    var seen = {};
    /* "MFW RESTORE BLOCKED — rest" -> "Main feedwater (MFW) restore blocked — rest" */
    m = m.replace(/^([A-Z][A-Z0-9 /-]*?) BLOCKED\b/, function (all, head) {
      var words = head.split(' ').map(function (w) {
        if (BLOCK_CODES[w]) { seen[w] = true; return BLOCK_CODES[w] + ' (' + w + ')'; }
        return w.toLowerCase();
      }).join(' ');
      return words.charAt(0).toUpperCase() + words.slice(1) + ' blocked';
    });
    return m.replace(/\b(P-\d+|[A-Z]{2,5})\b(\s*\()?/g, function (all, code, paren) {
      if (!BLOCK_CODES[code] || seen[code]) return all;
      seen[code] = true;
      if (paren) return all;   // already explained in place
      return /^P-/.test(code) ? code + ' (' + BLOCK_CODES[code] + ')' : BLOCK_CODES[code] + ' (' + code + ')';
    });
  }
  function blockedText(m) {
    if (/ROD DRIVE BLOCKED/.test(m) && /LATCHED/.test(m))
      return "Rods can't move: the reactor trip is latched. Reset it first — press the SCRAM button on the ROD CONTROL card once it reads PRESS TO RESET.";
    /* THE RESET-RELAY REFUSALS, IN THE PLAYER'S WORDS (TMI-2 layman pass 2026-10-14, S-3). The
     * engine's text names the relay class, the source section and the actuating bistable's id
     * ("Actuated on si_lo_pzr_press") — right for the Industry register and the gates, a riddle
     * in Learning. What the player needs is how long, and to press it again. */
    if (ui.register !== 'industry') {
      var rly = /^(ECCS STOP|AFW STOP|MFW RESTORE) BLOCKED\b[\s\S]*?time-delay relay has (\d+) s to run/.exec(m);
      if (rly) {
        var btn = rly[1] === 'MFW RESTORE' ? 'RESTORE' : 'STOP';
        var sig = rly[1] === 'ECCS STOP' ? 'Safety injection' : rly[1] === 'AFW STOP' ? 'The automatic aux feed start' : 'The feedwater isolation';
        return 'Not yet: ' + btn + ' works in ' + rly[2] + ' s. ' + sig + ' cannot be reset in its first minute. Press ' + btn + ' again then.';
      }
      if (/^ECCS STOP BLOCKED\b[\s\S]*P-4/.test(m))
        return 'Not yet: STOP works only once the reactor has tripped. Safety injection cannot be reset before that.';
    }
    m = m.replace(/\s*\[sourced[^\]]*\]/g, '').replace(/\s{2,}/g, ' ').trim();
    return ui.register === 'industry' ? m : spellCodes(m);
  }
  // For the chart's control marks (#938): numbers as the board draws them, and the bank's own
  // position at each end of a held rod button (a fresh snapshot: the last broadcast is 6 s of
  // plant time old at 60x). Once per press.
  var ACT_UNITS = {
    press: function (v) { return Math.round(conv(v, 'pressure')) + ' ' + unit('pressure'); },
    temp: function (v) { return Math.round(conv(v, 'temp')) + ' ' + unit('temp'); },
    charging: function (f) { return Math.round(f * GPM_PER_FRAC) + ' gpm'; },
    feed: function (pct) { return Math.round(pct * 10) + ' gpm'; }        // board: GPM_FEED_PER_PCT
  };
  function rodPosNow(c, when) {
    if (!c || c.action !== when) return null;
    var sn = service.assembleSnapshot();
    if (sn.rps_state && sn.rps_state.scrammed) return null;   // the trip moved it, not the drive
    var g = rodGrp(sn.control_state || {}, c.group_id);
    return g ? g.steps : null;
  }
  function cmd(c) {
    // A chat interaction click (e.g. the maintenance tag) is the player acting —
    // release the transcript's reading dwell so the exchange answers promptly.
    if (c && c.action === 'instructor_interact') chatState.nextAt = 0;
    if (c) bootUntouched = false;   // the player is acting on this plant: it is theirs now
    // A THROW is a refusal, not a crash (#505/#506). The pwr2 shell deliberately throws
    // on a REFUSED command — right for a harness, but nothing on the click path caught it,
    // so the handler unwound silently: no record, no message, and the SECOND command of a
    // two-command press (charging AUTO, generator MAN) was never sent. Caught here it
    // becomes the service's own error shape and flows through every consumer below.
    var r, rodPos0 = rodPosNow(c, 'rod_start');   // where the bank was BEFORE a hold moved it
    try { r = service.handleCommand(c); }
    catch (e) {
      var em = String(e && e.message || e);
      /* AN ENGINE REFUSAL NAMED "BLOCKED" IS AN INTERLOCK, NOT A FAULT (#818): the rod drive door's
       * "ROD DRIVE BLOCKED: the reactor trip is LATCHED…" threw and drew as "⚠ Command error".
       * Route it down the ⛔ Blocked path, in the player's words. */
      r = /\bBLOCKED\b/.test(em) ? { type: 'blocked', code: 'INTERLOCK', message: blockedText(em) }
                                  : { type: 'error', code: 'COMMAND_ERROR', message: em };
    }
    var cmdT = latest && latest.metadata ? latest.metadata.sim_time : 0;
    if (c && c.action === 'rewind' && RD.Events && !(r && r.type === 'error')) {
      var cpNow = service.checkpoints[service.checkpoints.length - 1];   // the one landed on
      if (cpNow) RD.Events.rewind(cpNow.metadata.sim_time, cpNow.cp_seq);
    }
    if (c && c.action !== 'instructor_interact' && !(r && (r.type === 'blocked' || r.type === 'error'))) chartLastActSim = cmdT;   // QW3: the player acted
    diag.command(cmdT, c, !!(r && r.type === 'blocked'), !!(r && r.type === 'error'));
    // The operator half of the SOE stream (#437). Actor is KNOWN here, not inferred:
    // this is the player acting. Blocked commands are dropped inside command().
    if (RD.Events) {
      RD.Events.command(cmdT, c, !!(r && r.type === 'blocked') || !!(r && r.type === 'error'),
                        { wall: Date.now(), units: ACT_UNITS, rodPos: rodPos0 != null ? rodPos0 : rodPosNow(c, 'rod_stop'), seq: service.cpSeq || 0 });
    }
    TEL.command(c, !!(r && r.type === 'blocked'));
    if (c && REBASE_ON[c.action] && !(r && (r.type === 'blocked' || r.type === 'error'))) rebaseAutosave();   // #816
    // The command was blocked or refused, not executed — show why. Instructor gates focus
    // the Instructor card (its commentary carries the message); plant interlocks
    // (M4, e.g. the rod-withdrawal block) flash theirs in the scanner bar; an ERROR —
    // a refused/unknown command — flashes the same way (#505: an errored press reading
    // as a dead button is exactly what the 2026-08-21 telemetry session was).
    if (r && r.type === 'blocked') {
      if (r.code === 'INTERLOCK' && r.message) { inspectFlash('⛔ Blocked', r.message); showToast('⛔ ' + r.message, 'error'); }
      /* A HELD CLOCK IS A PLANT REFUSAL, NOT INSTRUCTOR FEEDBACK *(owner playtest, 2026-09-04:
       * "when gated and i click on a warp button, it closes the checklist")*. SPEED_HELD comes
       * back `blocked` and fell into the instructor branch below, whose setFocus('instructor')
       * switches the side panel to the Instructor tab — and since #607 put the running
       * checklist in the Checklists pane, that IS closing the checklist. No gate raised this
       * and the instructor has nothing to add (the message is the plant's own reason), so it
       * goes where an interlock refusal goes: the scanner bar under the board. */
      else if (r.code === 'SPEED_HELD' && r.message) inspectFlash('⛔ Held', r.message);
      else { msgHold.bypass = true; setFocus('instructor'); }   // gate feedback jumps the dwell queue
      latest = service.assembleSnapshot(); render(latest);
    } else if (r && r.type === 'error' && r.message) {
      inspectFlash('⚠ Command error', r.message);
      latest = service.assembleSnapshot(); render(latest);
    }
    if (!service.running) { latest = service.assembleSnapshot(); render(latest); }
    return r;
  }
  // The classic control strip and the plant-display controls reuse the same input
  // ids (feedSet, mweSet, …) — read the VISIBLE one (the inactive layout's copy is
  // display:none, so its offsetParent is null).
  function inputVal(id) {
    var els = document.querySelectorAll('[id="' + id + '"]');
    var el = null;
    for (var i = 0; i < els.length; i++) if (els[i].offsetParent !== null) { el = els[i]; break; }
    if (!el && els.length) el = els[els.length - 1];
    if (!el) return 0;
    var v = +el.value;
    // Bound-clamp typed values (owner ruling 2026-07-21): HTML min/max only
    // STYLE an out-of-range number input — they don't stop it. Clamp at this
    // single choke point and write the clamped value back so the operator sees
    // exactly what the plant accepted. NaN falls to the low bound.
    var lo = el.min !== '' && el.min != null ? +el.min : null;
    var hi = el.max !== '' && el.max != null ? +el.max : null;
    if (isNaN(v)) v = lo != null ? lo : 0;
    if (lo != null && v < lo) v = lo;
    if (hi != null && v > hi) v = hi;
    if (String(v) !== el.value) el.value = v;
    return v;
  }

  // ====================================================== automation-channel readers
  // Small readers over snapshot.automation (the in-stack channel runtime in the Control
  // Layer). Still used by the 1/M panel and the rod AUTO/MANUAL actions; what is gone is
  // the tab that was the only thing they were written for — see below.
  function autoSnap() { return latest || service.assembleSnapshot(); }
  function autoChans(s) { return (s && s.automation && s.automation.channels) || []; }
  function autoChan(s, id) {
    var ch = autoChans(s);
    for (var i = 0; i < ch.length; i++) if (ch[i].id === id) return ch[i];
    return null;
  }

  // THE AUTOMATE TAB IS GONE (#439). buildAutomate/renderAutomate/bindAutomate lived here
  // for ~150 lines behind a pane that shell.html never had: no tab button, no #autoList, so
  // buildAutomate returned on its first line every time it was called and the other two were
  // unreachable. The automation channels themselves are alive and are operated from the BOARD
  // (the AUTO buttons on each card); this was a second, dead face over the same snapshot.
  //
  // The three call sites stay as no-ops rather than being hunted down — see the stubs below.
  function buildAutomate() {}
  function renderAutomate() {}
  function bindAutomate() {}

  // ============================================================ session diagnosis (Dev tab)
  // Records the session — sampled true state, alarm transitions, scram edges and every
  // issued command; "Diagnosis JSON" bundles it with a full service.saveState() so an AI
  // (or a human) can replay what happened, and the in-sim bug report posts the same thing.
  //
  // THE RECORDER ITSELF LIVES IN ui/diag_recorder.js (RD.DiagRecorder), not here. This file
  // is browser-only, so while the recorder was in it nothing in test/ could reach the code
  // — which is how #432 shipped: sampling once per BROADCAST, i.e. one row per 180 s at
  // 3600×, under a manifest hardcoded to `sample_hz: 1`. What stays here is the wiring:
  // subscribing it, the Dev-tab readout, and gathering the ids and objects only the UI can
  // reach. `test/run_diag_bundle.js` drives the other file directly.
  var diag = RD.DiagRecorder.create({
    onEvent: function (t, type, detail) {
      // Every recorded scram passes through the recorder, so hooking it here covers each
      // site that reports one without a second call to keep in step.
      if (type === 'scram') TEL.milestone('scram', t);
      // …and the SAME hook feeds the sequence-of-events stream (#437). The recorder is
      // the only detector of alarm and scram edges in the app; RD.Events subscribes to
      // it rather than diffing `s.alarms` a second time, which is precisely the
      // two-samplers-of-one-truth shape that #432 was.
      if (RD.Events) RD.Events.fromRecorder(t, type, detail);
    }
  });
  // ======================================================== usage data (aggregate)
  // The adapter for site/telemetry.js. It exists so the emit points scattered through
  // this file stay one-line calls and all the state — what has already been reported,
  // when the session started — lives in one place.
  //
  // EVERY METHOD IS A NO-OP unless the player granted consent AND a deploy stamped an
  // endpoint; telemetry.js enforces that, and this layer never second-guesses it. It
  // also never throws: usage data is the least important thing in this application and
  // must not be able to interrupt the plant, so every call is wrapped.
  //
  // It rides the EXISTING session recorder rather than adding a second set of probes.
  // diagEvent/diagReset/diagTick already sit at exactly the moments worth reporting,
  // and a parallel set of hooks would be a second thing to keep in step with the first.
  var TEL = (function () {
    // A ONE-SHOT LATCH MUST LIVE IN THE SAME STORAGE AS THE IDENTITY IT IS ONE-SHOT FOR.
    // These were plain variables — scoped to a page LOAD — while the session id they are
    // reported against lives in sessionStorage and is scoped to the TAB. A reload therefore
    // re-armed every milestone and re-emitted it under an UNCHANGED session id. Measured
    // 2026-08-09 in a browser: reloading re-fires plant_mode(1) and on_grid, session id
    // identical; the live data carried on_grid twice for one real session. That makes
    // "how many sessions reached the grid" uncountable, which is the only thing the
    // milestone is for. Same storage, same lifetime, and the duplicate cannot recur.
    //
    // sessionStorage refusal is not an error here: the catch falls back to in-memory, which
    // is exactly the old behaviour, and a browser that refuses storage has no stable session
    // id to double-count against anyway.
    var SEEN_KEY = 'rd_telemetry_seen', MODE_KEY = 'rd_telemetry_lastmode', FALSE_KEY = 'rd_telemetry_seenfalse';
    function ssGet(k) { try { return window.sessionStorage.getItem(k); } catch (e) { return null; } }
    function ssSet(k, v) { try { window.sessionStorage.setItem(k, v); } catch (e) { /* memory only */ } }
    function loadSeen() { try { return JSON.parse(ssGet(SEEN_KEY) || '{}') || {}; } catch (e) { return {}; } }
    function loadFalseSeen() { try { return JSON.parse(ssGet(FALSE_KEY) || '{}') || {}; } catch (e) { return {}; } }

    var seen = loadSeen();    // one-shot milestones, latched for the life of the SESSION ID
    // A STATE-DERIVED milestone (see stateMilestone below) fires on a FALSE -> TRUE
    // transition OBSERVED within the session, never on the state alone — an initial
    // condition can already sit in the "achieved" state (hot_full_power starts on the
    // grid) and that is not something the player did. `falseSeen[name]` latches "this
    // session has seen the condition FALSE at least once"; only a TRUE after that reaches
    // `milestone()`. SAME storage, SAME session-ID lifetime as `seen` above, for the same
    // reload reason.
    var falseSeen = loadFalseSeen();
    var lastMode = (function () { var v = ssGet(MODE_KEY); return v === null ? null : Number(v); }());
    var lastPanel = null;
    var startedAt = 0, mission = null, ended = false;
    /* THE WALKTHROUGH RUN IN FLIGHT (#674): { id, steps, step, at, stepAt, ended }.
     *
     * A PLAIN VARIABLE, NOT A sessionStorage LATCH, and that is the deliberate call.
     * `seen` above is latched because a reload re-fires a MILESTONE under an unchanged
     * session id, which would double-count "sessions that reached the grid". A
     * walkthrough cannot do that: it lives in the service's memory and a reload does
     * not restore it, so the next tick sees no checklist and the run simply ends.
     *
     * AND A REDO AFTER A REWIND IS DELIBERATELY A SECOND `walkthrough_step` ROW. A step
     * done twice is precisely the stuck-signal this exists to find, so de-duplicating it
     * would delete the answer. `sum(_sample_interval)` on that step therefore counts
     * check-offs, not people — which is why the drop-off funnel counts DISTINCT SESSIONS
     * and the by-step mix counts events. The two columns mean different things on the
     * dashboard and are labelled so. */
    var wt = null;
    // session_start fires during BOOT, which on a first visit is before the consent
    // prompt has been answered — so it would be dropped, and first visits are exactly
    // the sessions worth having. Hold the facts locally (the app knows them anyway)
    // and emit once an answer exists. Nothing is queued inside telemetry.js while
    // consent is undecided, so its invariant is untouched.
    var pendingStart = null;

    function api() { try { return (window.RD && RD.Telemetry) || null; } catch (e) { return null; } }
    // Returns whether the event was ACCEPTED, which the held session_start depends on:
    // clearing it on a refusal would silently lose the row it exists to preserve.
    function ev(name, props) {
      var t = api(); if (!t) return false;
      try { return t.event(name, props) === true; } catch (e) { return false; }   // never break the sim
    }
    function since(ms) { return Math.max(0, Math.round((Date.now() - ms) / 1000)); }
    /* RETURNING VISITOR (#816). Two device-local timestamps, `rd_first_seen` / `rd_last_seen`,
     * never sent; what IS sent on session_start is `returning` (had this device been here
     * before) and `days_since_last` (whole days since the previous visit, capped at 365). A
     * FIRST visit sends returning=false, days_since_last=0 — read days only where returning is
     * true. A VISIT is the tab session: the answer is computed once and held in sessionStorage,
     * so a reload is not a return. Storage blocked: nothing is known, nothing is sent (the
     * Worker writes -1, "not reported", for both). */
    var visit = (function () {
      var V = 'rd_visit', now = Date.now(), v = null;
      try { v = JSON.parse(sessionStorage.getItem(V)); } catch (e) { v = null; }
      if (v && typeof v.returning === 'boolean') return v;
      try {
        var last = Number(localStorage.getItem('rd_last_seen'));
        var back = isFinite(last) && last > 0 && last <= now;
        v = { returning: back, days_since_last: back ? Math.min(365, Math.floor((now - last) / 86400000)) : 0 };
        if (!localStorage.getItem('rd_first_seen')) localStorage.setItem('rd_first_seen', String(now));
        localStorage.setItem('rd_last_seen', String(now));
        sessionStorage.setItem(V, JSON.stringify(v));
        return v;
      } catch (e) { return null; }
    })();   // this closing form, deliberately: run_telemetry's TEL extractor ends at the first two-space-indented IIFE close (#816)

    return {
      sessionStart: function (reason, meta) {
        // `seen` and `lastMode` are DELIBERATELY NOT reset here. They latch against the
        // session ID, and this function does not change it — a reload calls sessionStart
        // while the id in sessionStorage stays put, so clearing them here is exactly what
        // emitted on_grid a second time under one session. A plant reset inside one tab is
        // not a new visitor either: "sessions that reached the grid" has to count each
        // session once, or the number means nothing.
        mission = null; ended = false;
        startedAt = Date.now();
        pendingStart = {
          plant: ui.plant,
          initial_state: (meta && meta.initial_state) || ui.initState || 'unknown',
          channel: (typeof window.RD_CHANNEL === 'string') ? window.RD_CHANNEL : 'dev',
        };
        if (visit) { pendingStart.returning = visit.returning; pendingStart.days_since_last = visit.days_since_last; }
        this.consentAnswered();                   // a no-op until an answer exists
        if (reason === 'scenario' && meta && meta.scenario_id) {
          mission = { id: meta.scenario_id, at: Date.now() };
          ev('mission_start', { id: meta.scenario_id });
        }
      },

      // Called by sessionStart and again by the consent prompt when it is answered.
      // Emitting is idempotent: the held facts are cleared on the first success.
      consentAnswered: function () {
        var t = api();
        if (!pendingStart || !t) return;
        try { if (!t.granted()) return; } catch (e) { return; }
        // Latched on the INITIAL STATE, not merely on the session. A reload re-runs
        // sessionStart and would file a second identical row under the same session id;
        // deliberately switching to a different starting condition is a fact worth keeping,
        // and still records. Same sessionStorage lifetime as the milestone latch, same
        // reason. NOTE for queries: count sessions with count(DISTINCT blob4), never
        // count(session_start) — one session can legitimately carry several.
        var k = 'start:' + pendingStart.initial_state;
        if (seen[k]) { pendingStart = null; return; }
        if (ev('session_start', pendingStart)) {
          seen[k] = true;
          ssSet(SEEN_KEY, JSON.stringify(seen));
          pendingStart = null;
        }
      },

      // Action NAME only, never its value: "set_rod_position" is a usage fact,
      // "set_rod_position 143" is a recording of what someone did.
      command: function (c, blocked) {
        if (!c || !c.action) return;
        ev('command', { action: String(c.action), blocked: !!blocked });
      },

      panel: function (id) {
        if (!id || id === lastPanel) return;      // a re-click is not a visit
        lastPanel = id;
        ev('panel_open', { panel: String(id) });
      },

      milestone: function (name, simT) {
        if (seen[name]) return;                   // latched: first crossing only
        seen[name] = true;
        ssSet(SEEN_KEY, JSON.stringify(seen));    // survives a reload; see SEEN_KEY above
        ev('milestone', { name: name, sim_seconds: Math.round(simT || 0) });
      },

      // A state-derived milestone (on_grid, core_damage, …) is a FALSE -> TRUE transition
      // observed WITHIN THE SESSION, never a state test — see the falseSeen comment above
      // SEEN_KEY. Not start-state suppression: a player who starts on the grid, trips the
      // turbine, and re-synchronises HAS achieved something, and this still reports it once
      // the trip has put `falseSeen[name]` on record. `milestone()`'s own one-shot latch is
      // unchanged — this only decides whether a TRUE is allowed to reach it.
      stateMilestone: function (name, isTrue, simT) {
        if (isTrue) {
          if (falseSeen[name]) this.milestone(name, simT);
          return;
        }
        if (!falseSeen[name]) {
          falseSeen[name] = true;
          ssSet(FALSE_KEY, JSON.stringify(falseSeen));   // survives a reload; see FALSE_KEY above
        }
      },

      // Driven from diagTick, so it sees every snapshot the recorder does.
      tick: function (s) {
        if (!s || !s.true_state) return;
        var ts = s.true_state, t = (s.metadata && s.metadata.sim_time) || 0;

        // THE FUNNEL. plant_mode is the engine's own derived commercial mode (1-6), so "how
        // far did they get" carries no threshold of mine — EXCEPT the very first mode this
        // session ever observes, which only establishes the baseline. `lastMode` is `null`
        // for "unknown, never observed" and can never be confused with a real mode (1-6 are
        // the only values the engine ever reports), so the check below is exact, not a
        // heuristic. Firing on that first observation recorded WHERE THEY BEGAN as
        // something they REACHED — same shape as the on_grid defect above, one layer up,
        // and it dominated the numbers: measured 2026-09-20, mode 1 read 69 sessions and
        // mode 5 read 24, while 69 sessions STARTED at hot_full_power and 21 STARTED at
        // cold_shutdown. The starting mode is already recorded once, correctly, on
        // session_start's `initial_state` — this only stops it being counted a second time
        // as progress. Every LATER transition, including back to a mode already visited,
        // still fires exactly as before: plant_mode is not one-shot like a milestone.
        if (typeof ts.plant_mode === 'number' && ts.plant_mode !== lastMode) {
          var modeWasKnown = lastMode !== null;     // false only for this session's FIRST mode
          lastMode = ts.plant_mode;
          ssSet(MODE_KEY, String(lastMode));        // same reason as SEEN_KEY: survive a reload
          if (modeWasKnown) ev('plant_mode', { mode: ts.plant_mode, sim_seconds: Math.round(t) });
        }
        // FALSE -> TRUE within the session, not a state test (see stateMilestone above):
        // `hot_full_power` starts with `mwe_output > 0` already true, which used to fire
        // on_grid on tick one and recorded the initial condition as an accomplishment —
        // measured live, 2026-09-13..20: on_grid 69 sessions, hot_full_power 69 sessions.
        if (typeof ts.mwe_output === 'number') this.stateMilestone('on_grid', ts.mwe_output > 0, t);
        // engine-latched, not inferred; no shipped IC starts damaged, but it is the same
        // SHAPE, so it goes through the same rule rather than waiting for one that does.
        this.stateMilestone('core_damage', !!ts.fuel_damaged, t);

        if (mission && s.instructor && s.instructor.level_complete) {
          ev('mission_complete', { id: mission.id, seconds: since(mission.at) });
          mission = null;
        }

        this.walkthrough(s.instructor && s.instructor.checklist);
        this.openerBeat(s.instructor);
      },

      /* THE OPENERS, BEAT BY BEAT (#811 follow-up). mission_start / _complete / _abandon say
       * whether they finished; this says WHERE THEY STOPPED. One row each time the opener's
       * current beat changes, `beat` its index in the authored list — the same meaning
       * mission_abandon.beat already carries (the beat pending or being watched), so the two
       * read on one axis. Ids and an index only. A beat entered and left inside one broadcast
       * (a delay(0) hop) is not seen; the funnel is the pending asks, which is the question. */
      openerBeat: function (ins) {
        var sid = ins && ins.scenario_id, op = sid && RD.OPENERS && RD.OPENERS[sid];
        if (!op || !mission || mission.id !== sid || !ins.current_beat_id) return;
        if (mission.openerBeat === ins.current_beat_id) return;
        mission.openerBeat = ins.current_beat_id;
        var idx = op.beats.map(function (b) { return b.id; }).indexOf(ins.current_beat_id);
        if (idx >= 0) ev('opener_beat', { id: sid, beat: idx });
      },

      /* THE WALKTHROUGHS (#674). Driven off the snapshot, from inside tick, because
       * `s.instructor.checklist` is the ONLY complete account of a run: the UI already
       * draws the card from it, the instructor's `done_by` verdicts are in it, and
       * hooking `start_checklist` at the button instead would see the start and none of
       * the steps. One reader, one place, same argument as `plant_mode` above.
       *
       * `ck` is null whenever no walkthrough is loaded — which is also how a plant reset,
       * a scenario load and a page reload all present themselves here. */
      walkthrough: function (ck) {
        var id = ck && ck.procedure_id;

        // Gone, or replaced. A live run always ends with a row, and the reason is the
        // difference between "they closed it" and "they went to another one".
        if (wt && !wt.ended && (!id || id !== wt.id)) this.walkthroughEnd(id ? 'switched' : 'stopped');
        if (!id) { wt = null; return; }

        if (!wt || wt.id !== id) {
          /* A COMPLETE checklist that we were not watching is NOT a start — that is a
           * finished run still sitting on screen (the card stays until it is closed), and
           * treating it as new would file a start for something already over. */
          if (ck.complete) { wt = null; return; }
          wt = { id: id, steps: ck.step_total || 0,
                 /* NOT 0 — `step_index`. A restored save can bring a walkthrough back
                  * mid-leg, and counting from zero there would file every step before it
                  * as though this session had walked them. */
                 step: ck.step_index || 0,
                 at: Date.now(), stepAt: Date.now(), ended: false };
          ev('walkthrough_start', { id: id, steps: wt.steps });
          return;                                  // the entry tick checks nothing off
        }
        if (wt.ended) return;

        var idx = ck.step_index || 0;
        // Backwards is a rewind (or a restored checkpoint): re-arm on the step we landed
        // on and emit nothing. The press itself is reported by `walkthroughRewind`, which
        // knows which step was ABANDONED — this only sees where it came to rest.
        if (idx < wt.step) { wt.step = idx; wt.stepAt = Date.now(); return; }

        /* ONE ROW PER STEP CROSSED, because `step_index` can jump: the catch-up pass
         * walks past every step that was already true, and an `overtaken` step is skipped
         * in the same broadcast as the one after it. A single row for the jump would hide
         * exactly the steps worth seeing.
         *
         * THE DWELL GOES TO THE FIRST STEP CROSSED and the rest report 0 — which is what
         * happened: the player sat on the step they were on, and everything after it
         * resolved in the same 100 ms broadcast. */
        var by = ck.done_by || [];
        for (var i = wt.step; i < idx; i++) {
          var p = { id: wt.id, step: i, seconds: (i === wt.step) ? since(wt.stepAt) : 0 };
          if (by[i]) p.by = by[i];                 // an unrecognised verdict is dropped by clean()
          ev('walkthrough_step', p);
        }
        if (idx !== wt.step) { wt.step = idx; wt.stepAt = Date.now(); }

        if (ck.complete) this.walkthroughEnd('complete');
      },

      // An opener closed with End before its level_complete (#811) — the beat index is how far
      // they got. Same row a pagehide files for a mission, with a real beat instead of 0.
      missionAbandon: function (id, beat) {
        if (!mission || mission.id !== id) return;
        ev('mission_abandon', { id: id, seconds: since(mission.at), beat: beat });
        mission = null;
      },

      // The walkthrough's own Rewind button, not the checkpoint picker: a general rewind
      // is a decision about the plant. `wt.step` is the step being abandoned, which is
      // the one that reads as "they got this wrong".
      walkthroughRewind: function () {
        if (!wt || wt.ended) return;
        ev('walkthrough_rewind', { id: wt.id, step: wt.step });
      },

      walkthroughEnd: function (reason) {
        if (!wt || wt.ended) return;
        wt.ended = true;
        ev('walkthrough_end', { id: wt.id, step: wt.step, steps: wt.steps,
                                seconds: since(wt.at), reason: reason });
      },

      // Called once, from pagehide. sendBeacon is the only transport that survives
      // the page going away, and session_end is the most useful row in the set.
      end: function () {
        if (ended) return;
        ended = true;
        // An opener files the beat it came to rest on, as End does: beat 0 here hid where 12 of
        // the first 21 opener abandons happened (all tab closes, 2026-10).
        if (mission) {
          var op = mission.openerBeat && RD.OPENERS && RD.OPENERS[mission.id];
          var beat = op ? Math.max(0, op.beats.map(function (b) { return b.id; }).indexOf(mission.openerBeat)) : 0;
          ev('mission_abandon', { id: mission.id, seconds: since(mission.at), beat: beat });
        }
        // A walkthrough still running when the tab goes away never sees another tick, so
        // without this the most interesting runs — the abandoned ones — end in silence.
        this.walkthroughEnd('left');
        // sim_seconds > 0 IS "they pressed play" — the clock only advances while
        // running, so no separate flag is needed (and the one that was here read
        // false on a session that had obviously run: play is not a dispatched command).
        ev('session_end', {
          seconds: startedAt ? since(startedAt) : 0,
          sim_seconds: Math.round((latest && latest.metadata && latest.metadata.sim_time) || 0),
          last_panel: lastPanel || 'none',
        });
        var t = api(); if (t) { try { t.flush(true); } catch (e) {} }
      },
    };
  }());

  function diagReset(reason, meta) {
    var t = latest && latest.metadata ? latest.metadata.sim_time : 0;
    // #702: the recorder's field list is ENGINE-specific (PWR2 carries reactivity state the
    // retired engine's true_state shapes differently), so it keys off `engId()` — 'pwr2' for
    // the shipped engine, 'pwr' for the retired one — not `ui.plant`, which stays 'pwr' for
    // both (see the ENGINES map comment: "only the ENGINE differs"). `fieldsFor()` in
    // ui/diag_recorder.js falls back to FIELDS.pwr for any key it does not recognise, so an
    // unexpected engId() never throws, only under-reports.
    diag.reset(reason, meta, t, engId());
    // The SOE stream stays keyed on `ui.plant`: its WATCH table is the board's instrument
    // channels (turbine_tripped, porv_indicator, …, #918), one table for the plant, so nothing is
    // lost by not splitting it the way the recorder's field list had to be.
    if (RD.Events) RD.Events.reset(t, ui.plant);
    TEL.sessionStart(reason, meta);
  }
  function diagTick(s) {
    TEL.tick(s);          // before the early return: usage data does not depend on the recorder
    // `pendingDiagFine` is this broadcast's share of the fine sub-samples, set in the
    // three-way split in renderNow. Consumed here and cleared, so a broadcast that never
    // reached the render path cannot hand the same rows over twice.
    var fine = pendingDiagFine; pendingDiagFine = null;
    diag.tick(s, fine);
    // Indication edges for the SOE stream (#437, #918: what the board shows) ride this same synchronous subscriber:
    // it sees every broadcast the recorder does, and it is NOT inside the rAF paint —
    // the seam #432 was fixed on. `diag.tick` runs first so a rewind truncation lands
    // before this broadcast's edges are compared against it.
    if (RD.Events) RD.Events.observe(s);
  }
  // The readout half of diagTick, called from renderNow so it lands inside the paint
  // cycle with every other DOM write.
  function diagReadout() {
    var r = diag.readout();
    if (!r) return;
    txt($('diagSessionInfo'), r.plant + ' · ' + r.reason + ' · ' +
      r.t.toFixed(0) + ' s · ' + r.samples + ' samples');
  }
  // Everything the recorder cannot reach on its own: the ids the UI holds, the seed, the
  // perf summary and the save state. The SCHEMA is in ui/diag_recorder.js, where a Node
  // gate can see it; this is the reaching-around.
  function buildDiagBundle() {
    if (!diag.active()) return null;
    var s = latest || service.assembleSnapshot();
    var notesEl = $('diagNotes'), notes = notesEl && notesEl.value.trim();
    return diag.build({
      snapshot: s,
      design_version: s.metadata.design_version || null,
      engine_key: ui.engineKey, initial_state: ui.initState,
      scenario_id: (s.instructor && s.instructor.scenario_id) || null,
      follow_procedure_id: (s.instructor && s.instructor.follow && s.instructor.follow.procedure_id) || null,
      seed: service.seed,
      // PERFORMANCE RIDES ALONG (2026-08-08; env/visibility/raf/loaf added #613 wave 3).
      // "It flickers on some PCs" is unanswerable without it — compute-bound, render-bound,
      // a backgrounded tab, a software GPU and "neither, and this timer can't see it" all
      // look identical to the person reporting, and the machine it happened on is the only
      // place the numbers exist. Cheap to carry: a handful of small objects, not a trace.
      performance: (function () { try { return RD.Perf ? RD.Perf.summary() : null; } catch (e) { return null; } }()),
      snapshot_end: service.saveState(),
      notes: notes || null
    });
  }
  function downloadJSON(obj, name) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(obj)], { type: 'application/json' }));
    a.download = name;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
  }
  function exportDiag() {
    var bundle = buildDiagBundle();
    if (!bundle) return;
    var stamp = bundle.exported_at.slice(0, 16).replace(/:/g, '');   // 2026-07-07T0046
    downloadJSON(bundle, 'rd_diag_' + stamp + '_' + ui.plant + '.json');
  }
  // Player feedback (💬). This was an in-app form that packaged a JSON report as a
  // download, against a planned POST /api/feedback that was never built — so the
  // file landed in the player's downloads folder and nowhere else. It is now just
  // the address (owner, 2026-07-29); the diagnostics bundle is still offered
  // separately, to attach by hand.
  var FEEDBACK_EMAIL = 'reactordynamics@gmail.com';
  // Open the feedback form (#438) — callable from the header button, the Settings entry,
  // and the level-complete prompt. Fills the build stamp and the attachment DISCLOSURE:
  // the concrete contents of what "Attach this session's recording" would send, read from
  // the recorder at open time so the numbers describe the session being reported.
  function openFeedback() {
    $('fbStatus').textContent = '';
    /* NO BUILD-STAMP LINE *(OWNER, 2026-09-14, #755 item 5: "also remove \"Build alpha · dev — quoting
     * this in a bug report says exactly which version you were on.\" since it should already tell me
     * what version they are on when they send a report.")*. It did, and it still does: the POSTed
     * report carries the build and so does the diagnostics bundle, so the sentence was asking the
     * player to do by hand what the form already does. The #fbVer element went with it in
     * shell.html — this writer assumed it existed, so the two must move together. */
    var ro = diag && diag.readout && diag.readout();
    if (ro && ro.samples) {
      txt($('fbAttachSum'),
        'Attached: ' + String(ro.plant || '').toUpperCase() + ' session — ' + hms(ro.t) +
        ' of plant readings (' + ro.samples + ' samples), ' + ro.events + ' alarm/plant events, ' +
        ro.commands + ' commands you issued, and an end-of-session snapshot. Nothing about you ' +
        'or your device. Untick it to send just your message.');
    }
    openModal('feedbackOverlay');
    /* PUT THE CARET IN THE BOX (#605, owner playtest 2026-09-02: "Cant type into feed back
     * block ... from develop site"). The form is one textarea in a modal opened for exactly one
     * purpose, so there is nothing to choose between — and the cost of NOT focusing it is not
     * merely a wasted click. Keystrokes aimed at an unfocused form land on `document`, where
     * this file's global shortcuts are waiting: the first SPACE in the sentence the player is
     * typing hits the play/pause key, focus lands on the Play button, and the rest of the
     * message goes to a button. Measured — 32 characters typed, 0 characters in the box,
     * `document.activeElement` on `#playBtn`. From the player's side that is a text box that
     * will not take typing, and it is the same near-miss trap as the board's number boxes.
     * Guarded on the block being visible: on a build with no telemetry endpoint the send form
     * is hidden and there is nothing to focus. */
    /* AND FOCUS IT ON A LATER FRAME, NOT THIS ONE (#613, owner 2026-09-03: "I sent a bug report
     * I wasn't able to type in it so it's blank" — the THIRD blank report in a day).
     *
     * #605 added the focus above and it is right; what was wrong is WHEN. `openModal` unhides the
     * overlay in this same synchronous tick, so at the moment `.focus()` is called the textarea
     * has not been rendered yet — and focusing a non-rendered element is a silent NO-OP. The
     * try/catch cannot see it either, because nothing throws. On a fast idle page the layout
     * often lands in time and it works, which is exactly why one report carried the word
     * "testing" and the next three were blank: it is a RACE, and this build is losing it because
     * the page is busy (his rc1 report: "PAINTS ARE BEING DROPPED", 4.6 fps).
     *
     * So: try now, then again after a frame, and once more after a beat — and VERIFY rather than
     * assume, because "focus() did not throw" was never evidence that focus landed. Each retry
     * bails the moment the caret is where it belongs, and bails if the player has already clicked
     * into something else, so this can never steal focus back from them. */
    var note = $('fbNote'), block = $('fbSendBlock');
    if (note && block && !block.hidden) {
      var tries = 0;
      var putCaret = function () {
        if (!note.isConnected || $('feedbackOverlay').hidden) return;      // form closed meanwhile
        if (document.activeElement === note) return;                        // already there
        var a = document.activeElement;
        if (tries && a && a !== document.body && a.tagName !== 'BUTTON') return;  // player moved on
        try { note.focus(); } catch (e) { /* still not focusable */ }
        if (++tries < 3) (window.requestAnimationFrame || setTimeout)(function () {
          setTimeout(putCaret, tries * 60);
        });
      };
      putCaret();
    }
  }
  function copyFeedbackEmail() {
    var status = $('fbStatus');
    function ok() { status.className = 'fb-msg'; status.textContent = 'Address copied.'; }
    // No clipboard API (older browser, or a non-secure origin — the control room
    // runs happily from file://, where navigator.clipboard is undefined). Select
    // the address instead, so ⌘/Ctrl-C still works and the failure is visible.
    function fallback() {
      var el = $('fbMail'), sel = window.getSelection && window.getSelection();
      if (sel && el && document.createRange) {
        var r = document.createRange(); r.selectNodeContents(el);
        sel.removeAllRanges(); sel.addRange(r);
        status.className = 'fb-msg'; status.textContent = 'Address selected — press Ctrl-C to copy.';
      } else {
        status.className = 'fb-msg err'; status.textContent = 'Copy failed — the address is ' + FEEDBACK_EMAIL;
      }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(FEEDBACK_EMAIL).then(ok, fallback);
    } else fallback();
  }

  var ACTS = {
    scram: function () { cmd({ action: 'scram' }); },
    'export-diag': function () { exportDiag(); },
    'ack-all': function () {
      // #237: a flood ack shouldn't be silent — say how many just went quiet.
      var n = latest ? latest.alarms.filter(function (a) { return a.state === 'active_unacknowledged'; }).length : 0;
      cmd({ action: 'acknowledge_all_alarms' });
      if (n > 0) showToast(n + ' alarm' + (n === 1 ? '' : 's') + ' acknowledged');
    },
    // rods — uniform across plants (+withdraw / −insert)
    'rod-raise': function () { cmd({ action: 'rod_start', group_id: 'control_rods', direction: 1, speed: ui.rodSpeed }); },
    'rod-lower': function () { cmd({ action: 'rod_start', group_id: 'control_rods', direction: -1, speed: ui.rodSpeed }); },
    'rod-nudge-out': function () { cmd({ action: 'rod_nudge', group_id: 'control_rods', steps: 1, speed: ui.rodSpeed }); },
    'rod-nudge-in': function () { cmd({ action: 'rod_nudge', group_id: 'control_rods', steps: -1, speed: ui.rodSpeed }); },
    'rodspeed-slow': function () { ui.rodSpeed = 'slow'; }, 'rodspeed-normal': function () { ui.rodSpeed = 'normal'; }, 'rodspeed-fast': function () { ui.rodSpeed = 'fast'; },
    // Shutdown (scram) bank — one click drives it the whole way out or in at fast
    // speed (not held): steps is far past max_steps so rod_nudge's target clips
    // to the end of travel and drives there, same rate-limited motion as a hold.
    'sdbank-withdraw': function () { cmd({ action: 'rod_nudge', group_id: 'shutdown_rods', steps: 4000, speed: 'fast' }); },
    'sdbank-insert': function () { cmd({ action: 'rod_nudge', group_id: 'shutdown_rods', steps: -4000, speed: 'fast' }); },
    // PWR
    // RCP start/stop is the real pump command (set_rcp) — starting the pumps is the
    // FIRST operator action of the Mode-5→3 heatup and the Mode-5→1 startup, and the
    // old clear_failure/inject_failure wiring could not start a pump secured in cold
    // shutdown (nothing sends set_rcp{running:true}; clearing a stop_pump failure is a
    // no-op — "pumps stay off until restarted"). Run also clears any RCP-trip failure so
    // it doubles as the trip recovery; Stop is a clean operator stop (rcp_running drives
    // every RCP indicator, so the board stays truthful either way).
    'rcp-run': function () { cmd({ action: 'clear_failure', failure_id: 'rcp_trip' }); cmd({ action: 'set_rcp', running: true }); },
    'rcp-stop': function () { cmd({ action: 'set_rcp', running: false }); },
    // CVCS — boron chemistry (decoupled), charging pump, letdown valve, auto make-up
    'borate': function () { cmd({ action: 'set_boron_adjust', rate: 2 }); },
    'dilute': function () { cmd({ action: 'set_boron_adjust', rate: -2 }); },
    'boron-hold': function () { cmd({ action: 'set_boron_adjust', rate: 0 }); },
    'boron-sample': function () { cmd({ action: 'take_boron_sample' }); },   // RCS grab sample → lab result after turnaround
    'charge-pump-on': function () { cmd({ action: 'set_charging_pump', running: true }); },
    'charge-pump-off': function () { cmd({ action: 'set_charging_pump', running: false }); },
    // gpm → frac/s on the declared 7,500 gal (#408). The old /1000 was the retired
    // currency: typing 30 gpm commanded 0.03 frac/s ≈ 13,500 gpm, unclamped (see issue).
    'charge-set': function () { cmd({ action: 'set_charging_flow', normalized: inputVal('chargeSet') / GPM_PER_FRAC }); },
    // Letdown: two independent orifices (off / A / B / A+B). Each toggle preserves the
    // other orifice (the engine command only touches the field it's given). Flow is
    // pressure-driven off the cold-leg node, not a commanded setpoint.
    'letdown-a-in': function () { cmd({ action: 'set_letdown_orifices', a: true }); },
    'letdown-a-out': function () { cmd({ action: 'set_letdown_orifices', a: false }); },
    'letdown-b-in': function () { cmd({ action: 'set_letdown_orifices', b: true }); },
    'letdown-b-out': function () { cmd({ action: 'set_letdown_orifices', b: false }); },
    'cvcs-auto': function () { cmd({ action: 'set_cvcs_auto', active: true }); },
    'cvcs-manual': function () { cmd({ action: 'set_cvcs_auto', active: false }); },
    // (No eccs-on/off/auto or afw-auto handlers: the CG_ECCS card that emitted them was
    // never wired into a diagram, and set_esf_auto now lives on the board's re-arm
    // pushbuttons only — which disable themselves when the running engine declares no such
    // arm, #503. rhr-auto went with #453's RHR arm removal.)
    /* 'afw-flow-set' REMOVED at #591 item 2. It emitted `set_afw_flow` for an `afwFlowSet`
     * input that no DOM anywhere contains — a dead handler, which is exactly what #562
     * found here and answered by BUILDING the board tile that would emit it. The owner has
     * now removed that tile, so the handler is dead again and goes rather than sitting here
     * reading as a wire. `set_afw_flow` is still a live command: the `afw_level` automation
     * channel issues it every evaluation, and scenarios and the instructor can send it. */
    // NIS: SR detector switch (P-6 interlocked) + startup-trip block toggles (P-10 gated)
    'sr-on': function () { cmd({ action: 'set_sr_detector', on: true }); },
    'sr-off': function () { cmd({ action: 'set_sr_detector', on: false }); },
    'block-ir': function () { var b = (latest && latest.rps_state && latest.rps_state.trip_blocks) || {}; cmd({ action: 'set_trip_block', trip_id: 'ir_high', blocked: !b.ir_high }); },
    'block-pr25': function () { var b = (latest && latest.rps_state && latest.rps_state.trip_blocks) || {}; cmd({ action: 'set_trip_block', trip_id: 'pr_low_setpoint', blocked: !b.pr_low_setpoint }); },
    'one-over-m': function () { if (RD.OneOverM) RD.OneOverM.open(); },
    'heat-on': function () { cmd({ action: 'set_heater', power_pct: 100 }); }, 'heat-off': function () { cmd({ action: 'set_heater', power_pct: 0 }); },
    'heat-auto': function () { cmd({ action: 'set_heater', auto: true }); }, 'heat-set': function () { cmd({ action: 'set_heater', power_pct: inputVal('heatSet') }); },
    'spray-open': function () { cmd({ action: 'set_spray', open: true }); }, 'spray-auto': function () { cmd({ action: 'set_spray', auto: true }); },
    'spray-set': function () { cmd({ action: 'set_spray', pct: inputVal('spraySet') }); },
    // Mode-5/heatup-cooldown pressure-control setpoint (MPa); engine clamps to the relief band.
    'press-sp-set': function () { cmd({ action: 'set_pressure_setpoint', mpa: inputVal('pressSpSet') }); },
    'feed-start': function () { cmd({ action: 'set_feed_pump_speed', pct: 100 }); }, 'feed-stop': function () { cmd({ action: 'set_feed_pump_speed', pct: 0 }); },
    'feed-set': function () { cmd({ action: 'set_feed_pump_speed', pct: inputVal('feedSet') }); },
    'feed-nudge-up': function () { cmd({ action: 'feed_pump_nudge', delta_pct: 2 }); },
    'feed-nudge-dn': function () { cmd({ action: 'feed_pump_nudge', delta_pct: -2 }); },
    'afw-start': function () { ui.pdOp.afw = true; cmd({ action: 'set_afw', active: true }); }, 'afw-stop': function () { cmd({ action: 'set_afw', active: false }); },
    // MSIV: a real PWR valve (open_msiv/close_msiv); on the BWR still the
    // msiv_closure failure toggle (its engine models isolation as a failure).
    'msiv-open': function () {
      if (ui.plant === 'bwr') cmd({ action: 'clear_failure', failure_id: 'msiv_closure' });
      else if (ui.plant === 'pwr') cmd({ action: 'open_msiv' });
    },
    'msiv-close': function (b) {
      if (ui.plant === 'bwr') cmd({ action: 'inject_failure', failure_id: 'msiv_closure' });
      else if (ui.plant === 'pwr') armedConfirm(b, function () { cmd({ action: 'close_msiv' }); });
    },
    'spray-off': function () { cmd({ action: 'set_spray', open: false }); },
    // load mode (engines/load_mode.js) — Follow tracks reactor power; Manual uses the slider; Off drops the grid
    'load-follow': function () { cmd({ action: 'set_load_mode', mode: 'follow' }); },
    'load-manual': function () { cmd({ action: 'set_load_mode', mode: 'manual' }); },
    'load-disconnect': function () { cmd({ action: 'disconnect_grid' }); },
    // Rated ask on breaker close — read from the active plant's config (SLS-100 = 100 MWe).
    'breaker-close': function () { var r = (RD['PWR_CONFIG'] && ui.plant === 'pwr') ? RD.PWR_CONFIG.turbine.mwe_rated : (ui.plant === 'bwr' ? 1100 : 1000); cmd({ action: 'set_steam_demand', mwe: r }); },
    'breaker-open': function (b) { armedConfirm(b, function () { cmd({ action: 'set_steam_demand', mwe: 0 }); }); },
    'mwe-set': function () { cmd({ action: 'set_steam_demand', mwe: inputVal('mweSet') }); },
    'porv-block-open': function () { cmd({ action: 'open_block_valve' }); },
    'porv-block-close': function (b) { armedConfirm(b, function () { cmd({ action: 'close_block_valve' }); }); },
    'dump-auto': function () { cmd({ action: 'set_steam_dump', mode: 'auto' }); },
    'dump-open': function () { cmd({ action: 'set_steam_dump', mode: 'open' }); },
    'dump-close': function () { cmd({ action: 'set_steam_dump', mode: 'closed' }); },
    'porv-open': function () { cmd({ action: 'open_porv' }); }, 'porv-close': function () { cmd({ action: 'close_porv' }); },
    // (No dhr-on/dhr-off handlers: nothing emits them. The set_dhr COMMAND alias
    // still lives in the engine/kernel as a save-file contract — pinned by
    // run_e2e_controls — but the UI speaks RHR only. #145)
    'rhr-on': function () { cmd({ action: 'set_rhr', active: true }); }, 'rhr-off': function () { cmd({ action: 'set_rhr', active: false }); },
    'dump-set': function () { cmd({ action: 'set_steam_dump', pct: inputVal('dumpSet') }); },
    // No-load steam-dump pressure setpoint (MPa) — lowered on a cooldown; engine clamps to the SG-safety band.
    'dump-sp-set': function () { cmd({ action: 'set_steam_dump_setpoint', mpa: inputVal('dumpSpSet') }); },
    // RBMK
    'rbmk-flow-set': function () { cmd({ action: 'set_channel_flow', pct: inputVal('rbmkFlow') }); },
    'rbmk-feed-set': function () { cmd({ action: 'set_feedwater_flow', pct: inputVal('rbmkFeed') }); },
    'rbmk-turbine-set': function () { cmd({ action: 'set_turbine_load', mwe: inputVal('rbmkMwe') }); },
    'eps-on': function () { cmd({ action: 'set_eps_bypass', active: true }); }, 'eps-off': function () { cmd({ action: 'set_eps_bypass', active: false }); },
    // PWR rod control AUTO/MAN — mirrors the Automate tab's rods_tavg channel
    // (T-ref captures the current indicated Tavg on engage).
    'prod-auto': function () { cmd({ action: 'set_auto_channel', channel_id: 'rods_tavg', engaged: true }); renderAutomate(service.assembleSnapshot()); },
    'prod-man': function () { cmd({ action: 'set_auto_channel', channel_id: 'rods_tavg', engaged: false }); renderAutomate(service.assembleSnapshot()); },
    // AR AUTO/MAN — mirrors the Automate tab's 'AR Rods → Power' channel
    'ar-auto': function () { cmd({ action: 'set_auto_channel', channel_id: 'rods_power', engaged: true }); renderAutomate(service.assembleSnapshot()); },
    'ar-man': function () { arManual(); cmd({ action: 'rod_stop', group_id: 'auto_rods' }); },
    'rbmk-eccs-on': function () { cmd({ action: 'set_eccs', active: true }); }, 'rbmk-eccs-off': function () { cmd({ action: 'set_eccs', active: false }); },
    // BWR
    'bwr-recirc-set': function () { cmd({ action: 'set_recirc_flow', pct: inputVal('bwrRecirc') }); },
    'rcic-on': function () { cmd({ action: 'set_rcic', active: true }); }, 'rcic-off': function () { cmd({ action: 'set_rcic', active: false }); },
    'ic-on': function () { cmd({ action: 'set_ic', active: true }); }, 'ic-off': function () { cmd({ action: 'set_ic', active: false }); },
    'hpci-on': function () { cmd({ action: 'set_hpci', active: true }); }, 'hpci-off': function () { cmd({ action: 'set_hpci', active: false }); },
    'trigger-ads': function (b) { armedConfirm(b, function () { cmd({ action: 'trigger_ads' }); }); },
    'start-lpci': function () { cmd({ action: 'start_lpci' }); },
    'slc-initiate': function (b) { armedConfirm(b, function () { cmd({ action: 'initiate_slc' }); }); },
    'start-lpcs': function () { cmd({ action: 'start_lpcs' }); }, 'stop-lpcs': function () { cmd({ action: 'stop_lpcs' }); },
    'slc-stop': function () { cmd({ action: 'stop_slc' }); },
    'srv-open': function () { cmd({ action: 'open_srv_manual' }); },
    'srv-close': function () { cmd({ action: 'close_srv_manual' }); },
    'bwr-turbine-set': function () { cmd({ action: 'set_turbine_load', mwe: inputVal('bwrMwe') }); },
    'bwr-feed-set': function () { cmd({ action: 'set_feedwater_flow', pct: inputVal('bwrFeed') }); },
    // lifecycle
    'save': function () { downloadSave(); }, 'load': function () { $('loadFile').click(); }, 'reset': function () { doReset(); }, 'export-csv': function () { exportCsv(); exportSoe(); },
  };

  // Press-and-hold controls (rod drive): pointerdown starts motion at the selected
  // speed, release (anywhere) stops it. The rods then move as the sim steps — at
  // the same rate the smooth +1/−1 nudge uses.
  //
  // Control-bank Raise/Lower are also tap-or-hold: pointerdown arms a single-step
  // nudge (armRodTap) instead of driving immediately; if released within
  // TAP_HOLD_MS it fires as a 1-step nudge, otherwise the timer promotes it to a
  // continuous hold-drive, same as before.
  var TAP_HOLD_MS = 220;
  var HOLD = {
    'rod-withdraw': function () { armRodTap('control_rods', 1); },
    'rod-insert': function () { armRodTap('control_rods', -1); },
    'srod-withdraw': function () { startHoldRod('shutdown_rods', 1); },
    'srod-insert': function () { startHoldRod('shutdown_rods', -1); },
    // RBMK AR rods: manual drive first takes the channel to MAN (touching the
    // AR in manual IS taking manual control), then drives the group.
    'arod-withdraw': function () { arManual(); startHoldRod('auto_rods', 1); },
    'arod-insert': function () { arManual(); startHoldRod('auto_rods', -1); },
  };
  function arManual() {
    var c = autoChan(autoSnap(), 'rods_power');
    if (c && c.engaged) { cmd({ action: 'set_auto_channel', channel_id: 'rods_power', engaged: false }); renderAutomate(service.assembleSnapshot()); }
  }
  var holdingGroup = null, pendingRodTap = null;
  function startHoldRod(group, direction) { holdingGroup = group; cmd({ action: 'rod_start', group_id: group, direction: direction, speed: ui.rodSpeed }); }
  function armRodTap(group, direction) {
    pendingRodTap = { group: group, direction: direction, timer: setTimeout(function () {
      pendingRodTap = null; startHoldRod(group, direction);
    }, TAP_HOLD_MS) };
  }
  function endHold() {
    document.querySelectorAll('.holding').forEach(function (x) { x.classList.remove('holding'); });
    if (pendingRodTap) {
      clearTimeout(pendingRodTap.timer);
      cmd({ action: 'rod_nudge', group_id: pendingRodTap.group, steps: pendingRodTap.direction, speed: ui.rodSpeed });
      pendingRodTap = null;
      return;
    }
    if (!holdingGroup) return;
    cmd({ action: 'rod_stop', group_id: holdingGroup }); holdingGroup = null;
  }

  // Two-press confirm for destructive plant actions (the SCRAM idiom): first
  // press arms the button — it reads CONFIRM? for 3 s — second press fires.
  // One confirmation language board-wide; replaces the native confirm() popups.
  var armedBtn = null, armedTimer = null;
  function disarmConfirm() {
    if (armedTimer) { clearTimeout(armedTimer); armedTimer = null; }
    if (armedBtn) {
      armedBtn.classList.remove('armed');
      if (armedBtn.hasAttribute('data-armlabel')) armedBtn.textContent = armedBtn.getAttribute('data-armlabel');
      armedBtn.removeAttribute('data-armlabel');
    }
    armedBtn = null;
  }
  function armedConfirm(btn, fn) {
    if (!btn) { fn(); return; }                       // no button context — act directly
    if (armedBtn === btn) { disarmConfirm(); fn(); return; }
    disarmConfirm();
    armedBtn = btn;
    btn.setAttribute('data-armlabel', btn.textContent);
    btn.textContent = 'CONFIRM?'; btn.classList.add('armed');
    armedTimer = setTimeout(disarmConfirm, 3000);
  }

  // App-level feedback toast (save confirmations, bad file errors) — transient,
  // top of the plant area. Plant/instructor feedback keeps its own channels
  // (scanner = interlocks, instructor card = gate feedback).
  var toastTimer = null;
  function showToast(msg, kind) {
    var t = $('appToast');
    if (!t) {
      t = document.createElement('div'); t.id = 'appToast'; t.className = 'app-toast';
      document.querySelector('.plant-area').appendChild(t);
    }
    t.textContent = msg;
    /* INSIDE THE BOTTOM ROW, NOT OVER THE TILES (#818 review). At the top of the plant area it covered
     * the average-temperature, pressurizer-level, pressure and subcooling tiles (measured at
     * 1366x768, 1600x1000 and 1920x1080) — the readings a player checks right after a refusal. It sat
     * just above the scanner bar when the scanner was the plant area's last child; the scanner moved
     * above .bottom-row on 2026-11-05 (owner), so the toast now rides the plant area's floor, over the
     * lower end of the chart / alarm list, and above the (expanded) scanner it overlays. */
    try {
      t.style.top = 'auto';
      t.style.bottom = '8px';
    } catch (e) { /* layout unavailable: the stylesheet's top placement stands */ }
    t.className = 'app-toast show' + (kind === 'error' ? ' error' : '');
    if (toastTimer) clearTimeout(toastTimer);
    /* A FADED TOAST KEEPS NO TEXT (#818, layman pass of 2026-10-02, S-8). `.app-toast` fades to
     * opacity 0 and stays in the DOM, so its last message stayed readable to a screen reader and
     * to any page-text read: the reviewer quoted a speed-drop toast an hour after it faded, as if
     * the status line under the speed bar were stale (`#warpInfo` itself read empty). Cleared
     * once the 0.18 s fade has finished, and only if no newer toast has been shown since. */
    toastTimer = setTimeout(function () {
      t.classList.remove('show');
      toastTimer = setTimeout(function () { if (!t.classList.contains('show')) t.textContent = ''; }, 300);
    }, kind === 'error' ? 5000 : 2500);
  }

  function bindCommands() {
    document.body.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      if (b && ACTS[b.getAttribute('data-act')]) { ACTS[b.getAttribute('data-act')](b); return; }
      var ack = e.target.closest('[data-ack]');
      if (ack) cmd({ action: 'acknowledge_alarm', alarm_id: ack.getAttribute('data-ack') });
    });
    document.body.addEventListener('pointerdown', function (e) {
      var b = e.target.closest('[data-hold]'); if (!b) return;
      var h = HOLD[b.getAttribute('data-hold')]; if (!h) return;
      e.preventDefault(); b.classList.add('holding'); h();
    });
    // Keyboard path for the press-and-hold controls (rod drive): Space/Enter on
    // a focused hold button drives while held, releases on keyup — mirrors the
    // pointer handlers, which never fire for keyboard users.
    document.body.addEventListener('keydown', function (e) {
      if (e.repeat || (e.key !== ' ' && e.key !== 'Enter')) return;
      var b = e.target.closest && e.target.closest('[data-hold]'); if (!b) return;
      var h = HOLD[b.getAttribute('data-hold')]; if (!h) return;
      e.preventDefault(); b.classList.add('holding'); h();
    });
    document.body.addEventListener('keyup', function (e) {
      if (e.key !== ' ' && e.key !== 'Enter') return;
      if (e.target.closest && e.target.closest('[data-hold]')) endHold();
    });
    // remember control-bar setpoints so the shared bar shows the live value (not the
    // hardcoded default) when you leave and return to a view
    document.body.addEventListener('input', function (e) {
      var inp = e.target.closest('#pdCtlRow input.num-input'); if (!inp || !inp.id) return;
      ui.ctlVals[inp.id] = inp.value;
    });
    document.addEventListener('pointerup', endHold);
    document.addEventListener('pointercancel', endHold);
    window.addEventListener('blur', endHold);
    $('failList').addEventListener('click', function (e) {
      var b = e.target.closest('.fail-toggle'); if (!b) return;
      var id = b.getAttribute('data-fail'), row = $('fail-' + id);
      if (row.classList.contains('active')) cmd({ action: 'clear_failure', failure_id: id });
      else cmd(failCmd(id));
    });
    $('failList').addEventListener('input', function (e) {
      var ps = e.target.closest('[data-parfor]');
      if (ps) {
        var pid = ps.getAttribute('data-parfor'), prow = $('fail-' + pid), key = ps.getAttribute('data-par');
        var pm = JSON.parse(prow.getAttribute('data-pmeta')).filter(function (m) { return m.key === key; })[0];
        prow.querySelector('[data-parlabel="' + pid + ':' + key + '"]').textContent = pm.label + ': ' + (+ps.value) + ' ' + pm.unit;
        if (prow.classList.contains('active')) cmd(failCmd(pid));
        return;
      }
      var sl = e.target.closest('[data-sevfor]'); if (!sl) return;
      var id = sl.getAttribute('data-sevfor'), row = $('fail-' + id), m = JSON.parse(row.getAttribute('data-meta'));
      row.querySelector('[data-svlabel="' + id + '"]').textContent = m.label + ': ' + Math.round(m.min + (+sl.value / 100) * (m.max - m.min)) + ' ' + m.unit;
      if (row.classList.contains('active')) cmd({ action: 'inject_failure', failure_id: id, severity: sevOf(id) });
    });
    // Advanced instrument failure — the expander + its panel actions.
    $('advExpToggle').addEventListener('click', function () {
      var p = $('advFailPanel'); p.hidden = !p.hidden;
      this.classList.toggle('open', !p.hidden);
      this.textContent = (p.hidden ? '▸' : '▾') + ' Advanced instrument failure (instrument × mode × value)';
      if (!p.hidden && !p.innerHTML) buildAdvFail();
    });
    $('advFailPanel').addEventListener('change', function (e) { if (e.target.id === 'advMode') syncAdvVal(); });
    $('advFailPanel').addEventListener('click', function (e) {
      if (e.target.id === 'advApply') advFailAction(true);
      else if (e.target.id === 'advClearOne') advFailAction(false);
    });
  }
  function sevOf(id) { var sl = document.querySelector('[data-sevfor="' + id + '"]'); return sl ? +sl.value / 100 : 1; }
  /* the inject command for a row: severity always (the kernel ignores it on a row without
   * severity_scales), plus `params` read off the row's own setting sliders when it has them */
  function failCmd(id) {
    var c = { action: 'inject_failure', failure_id: id, severity: sevOf(id) };
    var ps = document.querySelectorAll('[data-parfor="' + id + '"]');
    if (ps.length) {
      c.params = {};
      Array.prototype.forEach.call(ps, function (el) { c.params[el.getAttribute('data-par')] = +el.value; });
    }
    return c;
  }

  // ============================================================ lifecycle/UI
  function bindUI() {
    $('tabbar').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-tab]'); if (!b) return;
      var name = b.getAttribute('data-tab');
      if (name !== 'instructor') lastToolsTab = name;   // where the Instructor hands back to
      selectTab(name);
      TEL.panel(name);   // which parts of the board get used at all
      // (the repaint-on-reveal and the state save both live in selectTab now)
    });
    // Persona header (now visible in every mode, chat included): collapse/expand
    // via the header or the explicit minimize button (top-right). stopPropagation
    // so the card-level expand below doesn't immediately re-expand a card the
    // header just collapsed.
    var personaEl = document.querySelector('#instructorCard .persona');
    if (personaEl) personaEl.addEventListener('click', function (e) {
      e.stopPropagation();
      // Minimize is the dedicated collapse affordance while expanded; clicking the
      // rest of the header still toggles (expand from collapsed / collapse from expanded).
      if (e.target.closest('#instrMinBtn')) { minimizeInstructor(); return; }
      // The header toggles; from FULLY minimized it restores rather than collapsing
      // further, which would be a dead click on the only control left.
      if ($('instructorCard').classList.contains('mini')) { restoreInstructor(); return; }
      toggleInstructorCard();
    });
    // Expand a collapsed instructor by clicking anywhere on the collapsed card.
    // When expanded, this is a no-op so the card's own buttons (Acknowledge,
    // chat, level-complete) still work normally.
    $('instructorCard').addEventListener('click', function (e) {
      var c = $('instructorCard');
      // "New message below" (#439): scroll to it and clear the marker.
      if (e.target.closest && e.target.closest('#instrNewBelow')) {
        var cur = $('instrCurrent');
        if (cur) cur.scrollTop = cur.scrollHeight;
        $('instrNewBelow').hidden = true;
        return;
      }
      if (c.classList.contains('mini')) { restoreInstructor(); return; }
      if (c.classList.contains('collapsed')) toggleInstructorCard();
    });
    // Reading down to the newest line clears the marker without a click on it.
    var instrCur = $('instrCurrent');
    if (instrCur) instrCur.addEventListener('scroll', function () {
      if ((instrCur.scrollHeight - instrCur.scrollTop - instrCur.clientHeight) <= 24) {
        var nb = $('instrNewBelow'); if (nb) nb.hidden = true;
      }
    });
    // generic segmented active state (delegated so rebuilt controls keep working)
    document.body.addEventListener('click', function (e) {
      var btn = e.target.closest('.seg button'); if (!btn) return;
      var seg = btn.closest('.seg'); seg.querySelectorAll('button').forEach(function (x) { x.classList.remove('on'); }); btn.classList.add('on');
    });
    $('playBtn').addEventListener('click', function () {
      /* PLAY ON A HELD WALKTHROUGH STEP IS CONTINUE (TMI-2 layman pass 4 review, 2026-10-15). The step's
       * hold (#694 `pause`, `pause_on_met`) exists so the next event does not play out under this card, and
       * resumeSim() escaped it: it clears every hold, its set_speed render re-took 'walkthrough' while the
       * clock was still stopped, then start() ran the plant with the hold still named (measured: 9.0
       * plant-s in 10 s at 1x on step 2, `paused` true throughout). Playing a held step now does what its
       * lit Continue does, so the card moves on with the clock. */
      var heldCont = !service.running && pausedFor('walkthrough') && document.querySelector('#cklRun [data-ckl-check]');
      /* A BEAT IS NOT A PAUSE, SO PAUSE DURING ONE PAUSES (critic M-1, 2026-11-13). The button wears its running
       * face through a beat (`syncPlayBtn`), and this handler read the stopped clock as "paused, so play":
       * resumeSim() emptied every hold and ran the plant under a player who had pressed to stop and read.
       * A clock held by beats alone is treated as running. The beat's timer then lets go of its own reason
       * only (`releaseHold('beat')`), so the player's pause stands when it ends. Space comes through here. */
      var pkNow = Object.keys(pauseWhy), beatOnlyNow = !service.running && pkNow.length > 0 && pkNow.every(function (k) { return k === 'beat'; });
      if (service.running || beatOnlyNow) pauseSim('user');
      else if (heldCont && !heldCont.disabled) { clearPause('user'); heldCont.click(); }
      else if (pausedFor('walkthrough')) { /* held, and nothing to continue: stay held */ }
      else resumeSim();
    });
    $('speed').addEventListener('click', function (e) {
      var b = e.target.closest('[data-speed]'); if (!b) return;
      // The ⚡ badge is syncSpeedUI's job (it runs off the snapshot and null-guards
      // the element). This handler used to set it too, unguarded — and the PWR shell
      // has no #ffBadge, so every speed click threw before the segment could repaint.
      retireWarpNote();   // the player has acted on the last drop (#655); the info line moves on — unless the hold named is still standing (#710)
      /* THE OVERRIDE, RECORDED AGAINST THE STEP IT WAS MADE ON (#796). The walkthrough's own
       * act-once latch cannot carry this: the latch is dropped whenever the clock stops, so that
       * a pause cannot strand a fast-forwarded step at 1× — and without a separate memory that
       * same drop would throw away a rung the player deliberately chose. Compared by equality
       * against the live key, so it expires by itself the moment the step, the wanted speed or
       * the hold moves; nothing has to clear it. THE KEYBOARD RUNGS COME THROUGH HERE TOO —
       * `SPEED_KEYS` clicks this button rather than sending its own command — and `resumeSim`'s
       * drop to 1× does NOT, because it goes straight to `cmd()`: a resume is not the player
       * choosing a rate. */
      cklAuto.over = cklAutoKey(latest);
      cmd({ action: 'set_speed', value: +b.getAttribute('data-speed') });
    });
    // "Walkthrough sets time warp" (#807 item 7) — a UI preference only, never routed through
    // cmd()/handleCommand: it decides whether THIS BROWSER'S walkthrough pacing is allowed to
    // touch the speed bar at all, which is not a plant act and has no SOE/telemetry business
    // (same reasoning as `cklAuto.over` above, one comment block up).
    var cwBox = $('cklWarpPrefBox');
    if (cwBox) cwBox.addEventListener('change', function () {
      cklAutoWarpOn = cwBox.checked;
      saveCklAutoWarpPref(cklAutoWarpOn);
      // back ON = the walkthrough may pace THIS step again: forget the stale latch and any
      // override of it, or the step's rung would wait for the next step to apply
      if (cklAutoWarpOn) { cklAuto.key = null; cklAuto.over = null; }
    });
    // Settings: Units only under Display (#277 removed Values / Terminology /
    // Physics Overlay). RBMK/BWR All-view Instruments/True/Both still lives on
    // the plant display itself (#pdOverlaySeg). Register + physOverlay keep
    // their defaults; stack still accepts set_register for tests.
    $('unitsSeg').addEventListener('click', function (e) { var b = e.target.closest('[data-units]'); if (!b) return; applyUnitsMode(b.getAttribute('data-units')); });
    var aseg = $('attnSeg');
    if (aseg) aseg.addEventListener('click', function (e) {
      var b = e.target.closest('[data-attn]'); if (!b) return;
      attnStops = b.getAttribute('data-attn') === 'on';
      cmd({ action: 'set_attention_stops', value: attnStops });
    });
    /* ONE delegated handler for every monitor checkbox in the Tools block, wherever it lives
     * — the Indications list and the Monitoring copies above it. Bound on the tab body rather
     * than on each pane because those panes are rebuilt on a plant change and a per-pane
     * listener would be re-attached (or silently lost) each time. The duplicate rows get this
     * for free, which is what makes unticking from the copy work.
     *
     * NOTE WHAT IS NOT HERE: `drawChart()`. Ticking a row no longer touches `ui.series`,
     * `ui.seriesSide` or the chart at all — that is the whole of #477, and the browser gate
     * asserts the trace count is unchanged across a tick precisely because a leftover call
     * here would be invisible from the list. */
    var tabBody = document.querySelector('.tab-body');
    if (tabBody) tabBody.addEventListener('change', function (e) {
      var cb = e.target.closest('input[data-monitor]'); if (!cb) return;
      var sid = cb.getAttribute('data-monitor');
      if (cb.checked) ui.monitor[sid] = true; else delete ui.monitor[sid];
      saveMonitor();
      rebuildMonitor();    // the block is rewritten; the rest of the list is left alone
      syncIndCells();      // the same channel is listed twice while it is monitored
    });
    // The row carries the System Scanner hint, and the checkbox sits inside the row — so a
    // click meant for the tickbox would also open the inspector over the panel you are
    // ticking. Stop it at the cell.
    if (tabBody) tabBody.addEventListener('click', function (e) {
      if (e.target.closest('.plot-cell')) e.stopPropagation();
    }, true);
    $('graphWindow').addEventListener('click', function (e) { var b = e.target.closest('[data-win]'); if (!b) return; ui.window = +b.getAttribute('data-win'); ui.windowAuto = false; chartRange = {}; drawChart(); });

    /* Redraw on RESIZE — the lane split reads the live plot height, but drawChart only ran
     * on the next snapshot tick (never, if paused), so a splitter drag or window resize
     * left the lanes at the old geometry (#509 item 4). The board's splitter dispatches a
     * window resize event after layout() for exactly this listener. Debounced one frame. */
    (function () {
      var pend = false;
      window.addEventListener('resize', function () {
        if (pend) return;
        pend = true;
        requestAnimationFrame(function () { pend = false; drawChart(); });
      });
    })();

    $('chartOptsBtn').addEventListener('click', function () { openChartSettings(); });
    $('chartOptsClose').addEventListener('click', closeChartSettings);
    $('chartOverlay').addEventListener('click', function (e) {
      if (e.target === $('chartOverlay')) closeChartSettings();
    });
    $('coFilter').addEventListener('input', applyCsFilter);
    $('chartOptsWin').addEventListener('click', function (e) {
      var b = e.target.closest('[data-win]'); if (!b) return;
      ui.window = +b.getAttribute('data-win'); ui.windowAuto = false;
      chartRange = {};
      // Keep the on-chart ladder in step — they are two views of one setting.
      var src = $('graphWindow').querySelectorAll('[data-win]');
      for (var i = 0; i < src.length; i++) src[i].classList.toggle('on', src[i].getAttribute('data-win') === b.getAttribute('data-win'));
      var dst = $('chartOptsWin').querySelectorAll('[data-win]');
      for (var j = 0; j < dst.length; j++) dst[j].classList.toggle('on', dst[j].getAttribute('data-win') === b.getAttribute('data-win'));
      drawChart();
    });
    $('chartOverlay').addEventListener('change', function (e) {
      var box = e.target.closest('input[data-cs-side]');
      if (box) {
        var row = box.closest('.cs-row'), ser = seriesById(row.getAttribute('data-cs'));
        if (!ser) return;
        /* READ BOTH BOXES AND DERIVE — do not try to mutate the side by name from the one
         * that changed. Neither ticked is "not plotted", which has to clear `ui.series` as
         * well as the side, and only looking at the pair can tell that from "the other one
         * is still on". */
        var wantInd = !!(row.querySelector('[data-cs-side="ind"]') || {}).checked;
        var wantPhys = !!(row.querySelector('[data-cs-side="phys"]') || {}).checked;
        if (!wantInd && !wantPhys) {
          ui.series[ser.id] = false;
          delete ui.seriesSide[ser.id];
        } else {
          ui.series[ser.id] = true;
          ui.seriesSide[ser.id] = (wantInd && wantPhys) ? 'both' : wantInd ? 'ind' : 'phys';
        }
        syncIndCells();     // the Indications list's passive "trending" dots follow this
        syncChartSettings();
        chartRange = {};    // the union fit changes when a side is added or dropped
        drawChart();
        return;
      }
      if (e.target.id === 'coSoe') {
        ui.soeOff = !e.target.checked;
        var rib = $('soeRibbon'); if (rib) rib.hidden = !!ui.soeOff;
        drawChart();
      }
    });
    /* THE HIGHLIGHT BUS's consumers (#444, spec §7). Each surface says what it is pointing
     * at; the bus decides what lights. NONE of them lights the element under the pointer —
     * that is the ruling, and it is also what makes hover teach the control/indication
     * distinction for free: nothing lights under the cursor means "this is a readout".  */
    var indList = $('indicationsList');
    if (indList) {
      indList.addEventListener('mouseover', function (e) {
        var row = e.target.closest('.num-line'); if (!row) return;
        var id = row.getAttribute('data-ser'); if (!id) return;
        RD.Highlight.enter(RD.Highlight.forSeries(id));
      });
      indList.addEventListener('mouseleave', function () { RD.Highlight.clearHover(); });
      indList.addEventListener('click', function (e) {
        var row = e.target.closest('.num-line'); if (!row) return;
        if (e.target.closest('.plot-cell')) return;        // the checkbox is its own gesture
        var id = row.getAttribute('data-ser'); if (!id) return;
        RD.Highlight.pin(RD.Highlight.forSeries(id));
      });
      /* THE UI RELATION (spec §7): hovering the tick highlights what it CHANGES. Since #477
       * that is the Monitoring block, not the chart — and when the channel is already
       * monitored it lights THAT COPY rather than the whole block, because once seven or
       * eight are up "which one is this" is the more useful answer. The block is absent when
       * nothing is ticked, in which case there is nothing to point at and nothing lights,
       * which is honest: the first tick is the thing that creates it. */
      indList.addEventListener('mouseover', function (e) {
        var cell = e.target.closest('.plot-cell'); if (!cell) return;
        var id = cell.getAttribute('data-ser'); if (!id) return;
        var dup = ui.monitor[id]
          ? indList.querySelector('#indMonitor .num-line[data-ser="' + id + '"]') : null;
        var target = dup || indList.querySelector('.ind-monitor');
        if (target) target.classList.add('hl-lane');
      });
      indList.addEventListener('mouseout', function (e) {
        if (!e.target.closest('.plot-cell')) return;
        document.querySelectorAll('.hl-lane').forEach(function (x) { x.classList.remove('hl-lane'); });
      });
    }
    // The chart's own lanes, and the SOE markers, point back at the board.
    var floatsEl = $('chartFloats');
    if (floatsEl) {
      floatsEl.addEventListener('mouseover', function (e) {
        var l = e.target.closest('[data-ser]'); if (!l) return;
        RD.Highlight.enter(RD.Highlight.forSeries(l.getAttribute('data-ser')));
      });
      floatsEl.addEventListener('mouseleave', function () { RD.Highlight.clearHover(); });
    }
    var ribbonEl = $('soeRibbon');
    if (ribbonEl) {
      ribbonEl.addEventListener('mouseover', function (e) {
        var m = e.target.closest('[data-soe-ref]'); if (!m) return;
        RD.Highlight.enter([m.getAttribute('data-soe-ref')]);
      });
      ribbonEl.addEventListener('mouseleave', function () { RD.Highlight.clearHover(); });
    }
    // Merged-list chips + the HR1 truth switch (#439).
    var indF = $('indFilters');
    if (indF) indF.addEventListener('click', function (e) {
      var b = e.target.closest('[data-indfilter]'); if (!b) return;
      ui.indFilter = b.getAttribute('data-indfilter');
      applyIndFilter();
    });
    $('loadFile').addEventListener('change', function (e) {
      var f = e.target.files[0]; if (!f) return; var r = new FileReader();
      /* #553: loadState signals a REFUSAL by RETURNING {type:'error'}, it does not throw —
       * so discarding the return announced every rejected save as "State loaded". Measured
       * on a public build: 4 of 5 reject classes lied, including the common one (a save from
       * the retired engine, whose constructor a published build no longer contains). Same
       * normalise-a-throw-into-the-service's-own-error-shape idiom as cmd(). */
      r.onload = function () {
        var parsed, err;
        try { parsed = JSON.parse(r.result); } catch (e2) { err = String(e2 && e2.message || e2); }
        if (!err) err = applySave(parsed);   // shared with Continue (#816)
        if (err) {
          showToast('Save not loaded — ' + (err || f.name), 'error');
          return;                            /* no afterPlantChange, no diagReset: nothing moved */
        }
        showToast('State loaded — ' + f.name);
      };
      r.readAsText(f);
    });
    // --- plant-display wiring ---
    $('viewTabs').addEventListener('click', function (e) { var b = e.target.closest('[data-view]'); if (b) setView(b.getAttribute('data-view')); });
    // status-bar slot click = acknowledge an auto-actuation (red → green)
    $('statusBar').addEventListener('click', function (e) { var sl = e.target.closest('.sys-slot'); if (!sl) return; ui.pdAck[sl.getAttribute('data-slot')] = true; if (latest) renderStatusBar(latest); });
    // All-view overlay seg
    $('viewArea').addEventListener('click', function (e) { var b = e.target.closest('#pdOverlaySeg [data-overlay]'); if (!b) return; ui.overlay = b.getAttribute('data-overlay'); syncSeg('[data-overlay]', ui.overlay, 'overlay'); if (latest) renderPdAll(latest); });
    setupPdScram();
    // --- Operator's Manual overlay ---
    $('manualBtn').addEventListener('click', openManual);
    $('manualClose').addEventListener('click', closeManual);
    $('manualTab').addEventListener('click', openManualTab);
    $('manualOverlay').addEventListener('click', function (e) { if (e.target === $('manualOverlay')) closeManual(); });
    $('manualNav').addEventListener('click', function (e) { var b = e.target.closest('[data-msec]'); if (!b) return; ui.manualSection = b.getAttribute('data-msec'); renderManual(); });
    $('manualContent').addEventListener('click', function (e) {
      // Cross-document links inside the packed markdown manual.
      var dl = e.target.closest('[data-doc]');
      if (dl) {
        e.preventDefault();
        var mm = mdManual();
        var doc = mm && mm.docs.filter(function (d) { return d.file === dl.getAttribute('data-doc'); })[0];
        if (doc) { ui.manualSection = doc.id; renderManual(); }
        else showToast('That document is not part of the packed manual.', 'error');
        return;
      }
      var c = e.target.closest('[data-checklist]');
      if (c) { closeManual(); startChecklist(c.getAttribute('data-checklist')); return; }
      var b = e.target.closest('[data-follow]'); if (!b) return; followProcedure(b.getAttribute('data-follow'));
    });
    // Manual table filter (glossary / indications) — hides non-matching rows.
    $('manualContent').addEventListener('input', function (e) {
      if (e.target.id !== 'mFilter') return;
      var q = e.target.value.trim().toLowerCase();
      $('manualContent').querySelectorAll('.m-table tr').forEach(function (tr) {
        if (tr.querySelector('th')) return;   // keep header rows
        tr.style.display = (!q || tr.textContent.toLowerCase().indexOf(q) !== -1) ? '' : 'none';
      });
    });
    // Both button rows (walkthrough nav + scenario Acknowledge/Rewind) carry
    // data-fnav buttons — listen at the card so one handler covers them.
    $('instructorCard').addEventListener('click', function (e) { var b = e.target.closest('[data-fnav]'); if (!b) return; followNav(b.getAttribute('data-fnav')); });
    // Acknowledge = the scenario "Continue" (a manual beat trigger). Clicking it
    // also releases the commentary dwell — the reader said they're done reading.
    $('instrAck').addEventListener('click', function () { msgHold.at = 0; cmd({ action: 'instructor_continue' }); });
    // Level Complete actions (Continue / Retry / Rewind) render inside the card.
    $('instructorCard').addEventListener('click', function (e) {
      var cb = e.target.closest('[data-chatbtn]');
      if (cb) {
        /* "SHOW ME" ANSWERS AT ONCE (quick win 7): the do-it-for-me step takes ~1.5 s of plant time
         * before the instructor's next line appears, and until then the press looked dead. Acknowledge
         * on the press itself -- the button reads "Doing it..." and
         * goes inert. The next render re-keys the buttons and replaces them; if nothing does within 4 s
         * (a refused step) the label is handed back so it can never strand. */
        if (cb.getAttribute('data-chatbtn') === 'show_me') {
          [].forEach.call(document.querySelectorAll('[data-chatbtn="show_me"]'), function (sb) {
            var was = sb.textContent;
            sb.textContent = 'Doing it…'; sb.disabled = true; sb.setAttribute('aria-busy', 'true');
            setTimeout(function () { if (sb.isConnected && sb.disabled) { sb.disabled = false; sb.textContent = was; sb.removeAttribute('aria-busy'); } }, 4000);
          });
        }
        chatButtonAction(cb.getAttribute('data-chatbtn'), +cb.getAttribute('data-chatspeed') || 60); return;
      }
      var pl = e.target.closest('.chat-line[data-point]');
      if (pl) { chatPoint(pl.getAttribute('data-point').split('|')); return; }   // re-show the line's pointer (#811)
      var ra = e.target.closest('[data-chatrevealall]');
      if (ra) {
        chatState.instantThrough = Number.MAX_SAFE_INTEGER;   // everything pending reveals as backlog
        chatState.nextAt = 0;
        if (latest) renderChat(latest);
        return;
      }
      var b = e.target.closest('[data-lc]'); if (!b) return; levelCompleteAction(b.getAttribute('data-lc'));
    });
    // Auto-checklists. `data-ckl-start` is now delegated at the BODY, because the launcher
    // appears in two places since #443 — the Checklists tab and the free-play Instructor
    // slot — and binding per host is how the second one would silently do nothing.
    document.body.addEventListener('click', function (e) {
      var st = e.target.closest('[data-ckl-start]');
      if (st) {
        startChecklist(st.getAttribute('data-ckl-start'));
        return;
      }
      // "← All walkthroughs" opens the list where it lives now, Main Menu -> Walkthroughs (#818);
      // the menu pauses the plant and the run stays live behind it.
      if (e.target.closest('[data-ckl-list]')) { openMissionSelect('walkthroughs'); return; }
      /* the leg-caution block (#653 defect 1). Latching a BOOLEAN — not toggling a null — is the
       * point: once the player has said open or shut, the underway default stops deciding for
       * them. `cklState.key = null` forces the rebuild the way the why-all toggle does. */
      var cz = e.target.closest('[data-ckl-cautions]');
      if (cz) {
        var wasOpen = cklState.cautionsOpen == null
          ? !((latest && latest.instructor && latest.instructor.checklist &&
               (latest.instructor.checklist.step_index > 0 ||
                (latest.instructor.checklist.steps_done || []).some(Boolean))))
          : !!cklState.cautionsOpen;
        cklState.cautionsOpen = !wasOpen;
        cklState.key = null;
        if (latest) render(latest);
        return;
      }
      var mk = e.target.closest('[data-ckl-check]');
      /* releaseHold('walkthrough') on every way OFF a step (#694): Continue, Rewind and Stop
       * below. It is a no-op unless the walkthrough pause actually took the hold (`clearPause`
       * on a key nobody set is a plain delete; `service.running` is already true the rest of
       * the time), so this costs nothing on the 99% of steps that never pause — but a step
       * that DID pause has stopped the clock at the service level, and nothing else resumes
       * it: Continue's own command runs the instructor forward directly (not through tick()),
       * so pressing it while stopped would otherwise check the step off into a plant that
       * never ticks again. */
      if (mk) { if (!mk.disabled) { releaseHold('walkthrough'); cmd({ action: 'checklist_check', index: +mk.getAttribute('data-ckl-check') }); } return; }
      /* the walkthrough's own rewind (#660 item 17): exact, two checkpoints back — the newest is the
       * start of the current step — scope 'full' so the walkthrough's progress comes back with the
       * plant. The chart's rewind is disabled while a walkthrough runs. */
      var rw = e.target.closest('[data-wt-rewind]');
      if (rw) {
        /* A REWIND CLEARS THE DROP LINE (#670 operator pass 2, S-7). `warpNote` is latched until
         * the player next presses a speed button, which was right when the only way out of a drop
         * was to press one. Rewind also puts the speed back to 1x and takes the plant back past
         * the transient that caused the drop — so the line under the bar went on reading "WARP
         * dropped to 60x — pressure moving 41 psi/s" with 1x lit above it, indefinitely.
         * Measured: 1x lit, that text still shown 4 s later and until a speed button was touched.
         * The rewind IS the player acting on the drop, so the note is spent — UNLESS it names a
         * `hold` still standing at the moment of the click (#710): a rewind taken while still
         * inside the accumulator arming window does not itself clear `true_state.speed_hold`,
         * so `retireWarpNote` is used here too rather than a bare null. */
        /* #694: a rewind taken FROM a paused walkthrough step restores an earlier checkpoint
         * (laid at that earlier step's ENTRY, before it fired anything — see the ordering note
         * in instructor_layer.js `_checklistFire`), so the restored state never asked for this
         * pause. Nothing else would ever clear it: release the hold here too, or the plant
         * comes back from the rewind and simply never ticks again. */
        if (!rw.disabled) { retireWarpNote(); TEL.walkthroughRewind(); releaseHold('walkthrough'); cmd({ action: 'rewind', steps: 2, scope: 'full', exact: true }); }
        return;
      }
      if (e.target.closest('[data-ckl-stop]')) { releaseHold('walkthrough'); cmd({ action: 'stop_checklist' }); return; }
      var wf = e.target.closest('[data-ckl-whyfold]');
      if (wf) {   // `why_fold`: a real <button>, so Enter and Space arrive here as this click
        var wfCk = latest && latest.instructor && latest.instructor.checklist;
        var wfKey = wfCk ? wfCk.procedure_id + '#' + wf.getAttribute('data-ckl-whyfold') : null;
        cklWhyOpenKey = (cklWhyOpenKey === wfKey) ? null : wfKey;
        cklWhyFocus = true;   // renderChecklist puts focus back on the rebuilt line
        if (latest) render(latest);
        return;
      }
      /* ⚰ THE `[data-ckl-why-all]` TOGGLE AND THE `.ckl-step` CLICK-TO-EXPAND WERE HERE and are
       * deleted (#737, owner-ruled 2026-09-13). See the cklState declaration for what they did,
       * why they were inert under the one-step card, and the measurement. The card click called
       * `render(latest)` unconditionally, which is why it had to go with the branch rather than
       * be left behind as a no-op re-render. Neither ever had a visible affordance: nothing in
       * `ui/` emitted `[data-ckl-why-all]`, `.ckl-why-btn` or `.ckl-why-all` — the handler read
       * an attribute no code wrote. */
    });
    // Plant & Mission window: mode / start-condition picks re-render in place; the start
    // buttons close the window and launch.
    // #mainMenuBtn — "Main Menu", in the tools row beside Settings — is the ONLY entry point
    // (#689, owner 2026-09-09). It replaced the full-width .sim-status bar under the speed
    // controls, which had itself replaced the Operate tab's "Plant & Mission…" button
    // (#439/#443). One door, and it now lives with the other chrome.
    $('mainMenuBtn').addEventListener('click', openMissionSelect);
    $('missionClose').addEventListener('click', closeMissionSelect);
    /* #520 — the halt dialog. Two ways out, and they are different decisions: reset rebuilds
     * the plant (the ONLY recovery — the latch cannot be cleared in place), while dismiss
     * leaves the frozen board readable. `doReset(true)` is armed because THIS DIALOG IS the
     * confirmation; raising the native confirm on top of it would be asking twice. */
    $('haltReset').addEventListener('click', function () {
      closeModal('haltOverlay');
      doReset(true);
    });
    $('haltDismiss').addEventListener('click', function () { closeModal('haltOverlay'); });
    $('haltInspect').addEventListener('click', function () { closeModal('haltOverlay'); });
    // Settings — a pausing modal off the header (#439, spec §1).
    $('settingsBtn').addEventListener('click', function () { openModal('settingsOverlay'); });
    $('settingsClose').addEventListener('click', function () { closeModal('settingsOverlay'); });
    $('settingsOverlay').addEventListener('click', function (e) {
      if (e.target === $('settingsOverlay')) closeModal('settingsOverlay');
    });
    initFeaturePanel();          // Features — development toggles (#241)
    // Help + quick tour. (The paused veil used to offer the tour too; it was removed
    // 2026-08-11 and Help is now the only route to it.)
    $('helpBtn').addEventListener('click', function () { $('helpOverlay').hidden = false; });
    $('helpClose').addEventListener('click', function () { $('helpOverlay').hidden = true; });
    $('helpOverlay').addEventListener('click', function (e) { if (e.target === $('helpOverlay')) $('helpOverlay').hidden = true; });
    if ($('helpTourBtn')) $('helpTourBtn').addEventListener('click', function () {
      $('helpOverlay').hidden = true; openTour(0);
    });
    initTour();
    // Contact (email) overlay — status line resets each open. RD_VERSION is stamped
    // at deploy time and may be absent when opened straight off disk.
    // session_end, and the only chance to send it. `pagehide` fires where
    // `beforeunload` is unreliable (mobile, bfcache), and TEL.end() is idempotent, so
    // firing on both costs nothing and missing the row costs the most useful signal
    // in the set — where people stop.
    window.addEventListener('pagehide', function () { TEL.end(); autosave('pagehide'); });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') { var t = window.RD && RD.Telemetry; if (t) { try { t.flush(true); } catch (e) {} } autosave('hidden'); }
    });
    // Autosave on a wall-clock interval as well (#816): a crashed tab or a killed browser fires
    // neither event above. autosave() itself decides whether there is anything worth keeping.
    setInterval(function () { autosave('interval'); }, AUTOSAVE_MS);

    // ---- the launch consent prompt lived here; REMOVED 2026-08-09 ----------------
    // *(OWNER, 2026-08-09: "Can we get rid of the convent popup and just divulge that we
    // collect telemetry in the privacy tab?")*. With it goes its watchdog, which existed
    // only to report that the prompt had been hidden by a content blocker — the overlay was
    // `id="consentOverlay"`, which cosmetic filter lists target by name, and the measured
    // symptom was `hidden:false` with computed `display:none`. Collection is now on by
    // default and disclosed on privacy.html; Settings below is the opt-out. `RD.diagnose()`
    // survives and still reports the live state. See site/telemetry.js for the reasoning.

    /* One call that answers "is any of this working?" — RD.diagnose() in the console.
     * Every failure mode here is silent by design, so without this the only way to tell an
     * opted-out visitor from a broken build is to read the source.
     *
     * The prompt_* fields are GONE with the prompt (2026-08-09). They existed to catch a
     * content blocker hiding the overlay, which is the failure this removal retires; keeping
     * them would report `prompt_in_dom: false` for ever and read like a defect. */
    window.RD = window.RD || {};
    window.RD.diagnose = function () {
      var T = window.RD && RD.Telemetry;
      var out = { telemetry_client_loaded: !!T };
      if (T && T.diagnose) { var d = T.diagnose(); for (var k in d) out[k] = d[k]; }
      // storage_writable is NOT fatal any more: the default is "collecting", so a browser
      // that refuses localStorage simply cannot record an opt-OUT. That is worth saying
      // plainly rather than reporting as healthy.
      out.verdict =
        !out.telemetry_client_loaded ? 'client did not load — check site/telemetry.js is served' :
        !out.endpoint_set ? 'no endpoint stamped — RD_TELEMETRY_ENDPOINT is unset in the build' :
        out.consent === 'denied' ? 'opted out — nothing is collected, as asked' :
        !out.storage_writable ? 'collecting, but localStorage is NOT writable — an opt-out could not persist' :
        'collecting';
      return out;
    };

    // ---- the consent toggle: REMOVED 2026-08-11 -----------------------------------
    // Owner instruction, in two steps: first out of the options menu, then removed
    // altogether. There is no user-facing opt-out control anywhere in the app or on the
    // site. The wiring went with the row (`#telemetryRow` / `#telSeg` no longer exist),
    // so what stood here would have been a no-op reaching for two missing ids on boot.
    //
    // `RD.Telemetry.setConsent` IS DELIBERATELY LEFT IN PLACE and still honoured. It is
    // what enforces invariant (a) — an opt-out drops the queue rather than holding it —
    // and removing the API would take that guarantee with it. Nothing in the shipped UI
    // calls it; it remains reachable from the console for support and for RD.diagnose().
    //
    // RD.diagnose()'s verdict is now a bare 'collecting': a diagnostic that names a
    // control which does not exist sends the next reader hunting for a menu item.

    // ---- send a bug report, with the session attached ------------------------
    (function () {
      var T = window.RD && RD.Telemetry;
      var block = $('fbSendBlock'), btn = $('fbSend'), nosend = $('fbNoSend');
      if (!block || !btn || !T || !T.enabled()) {        // no endpoint: email route only
        /* AND SAY SO (#605). A hidden send block reads as a text box that will not take typing —
         * which is how it was reported from the develop site. See the markup comment. */
        if (nosend) nosend.hidden = false;
        return;
      }
      block.hidden = false;
      btn.addEventListener('click', function () {
        var note = ($('fbNote').value || '').trim();
        var attach = $('fbAttach').checked;
        if (!note && !attach) { showToast('Add a message, or attach the session.', 'error'); return; }
        var bundle = attach ? buildDiagBundle() : { kind: 'reactor_dynamics_note_only' };
        btn.disabled = true;
        txt($('fbStatus'), 'Sending…');
        /* EVERY PATH RE-ENABLES THE BUTTON AND SAYS SOMETHING (#682). This handler used to
         * have a success branch and a not-ok branch and no rejection branch at all, and
         * `sendBundle` had no terminal `.catch` — so a fetch REJECTION (dropped connection,
         * offline, DNS, CORS) resolved neither: measured, the form read "Sending…" at 45 s
         * with Send permanently disabled and two `TypeError: Failed to fetch` in the page
         * log. The `.catch` in site/telemetry.js is the real fix and makes this unreachable;
         * the second argument here is belt-and-braces, because the cost of being wrong about
         * that is a form the player cannot use without reloading the page.
         *
         * THE WORDS COME FROM RD.Telemetry.sendResultMessage (#681/#682), not from here.
         * app.js is browser-only, so a string chosen in this file is one no Node gate can
         * prove is reached — and the three failures need three different sentences, because
         * "the attachment is too big" has a fix the player can act on (untick the box; the
         * note-only path measured 165 bytes and sends fine) and "please email instead" does
         * not. Never a dead end either way: the address above still works and the download
         * button beside it produces the same bundle as a file. */
        function settle(r) {
          btn.disabled = false;
          txt($('fbStatus'), T.sendResultMessage(r));
          // THE REFERENCE IS THE ONLY HANDLE ON THE REPORT (#431). The Worker names the
          // stored object and hands the id back for exactly this; the id is also the only
          // way a follow-up conversation can say WHICH report, since two sent the same
          // evening are otherwise told apart by upload time alone. It rides in the message.
          if (r && r.ok) $('fbNote').value = '';
        }
        T.sendBundle(bundle, note).then(settle, function (e) {
          settle({ ok: false, network: true, reason: String(e) });
        });
      });
    }());

    $('fbBtn').addEventListener('click', openFeedback);
    $('fbHeaderBtn').addEventListener('click', openFeedback);
    $('fbClose').addEventListener('click', function () { closeModal('feedbackOverlay'); });
    $('feedbackOverlay').addEventListener('click', function (e) { if (e.target === $('feedbackOverlay')) closeModal('feedbackOverlay'); });
    $('fbCopy').addEventListener('click', copyFeedbackEmail);
    $('fbDiag').addEventListener('click', function () { exportDiag(); });
    // About docs (#259) — Settings → Disclaimer / License / Changelog. Content is
    // packed into RD.SITE_DOCS so the portable single-file build has them offline.
    (function initSiteDocs() {
      function openSiteDoc(id) {
        var docs = (RD && RD.SITE_DOCS) || {};
        var d = docs[id];
        if (!d) return;
        $('docTitle').textContent = d.title || id;
        $('docBody').innerHTML = d.html || '';
        $('docBody').scrollTop = 0;
        openModal('docOverlay');
      }
      function closeSiteDoc() { closeModal('docOverlay'); }
      var settingsPane = $('settingsOverlay');    // Settings is a modal now (#439)
      if (settingsPane) {
        settingsPane.addEventListener('click', function (e) {
          var b = e.target.closest('[data-site-doc]');
          if (!b) return;
          openSiteDoc(b.getAttribute('data-site-doc'));
        });
      }
      if ($('docClose')) $('docClose').addEventListener('click', closeSiteDoc);
      if ($('docOverlay')) {
        $('docOverlay').addEventListener('click', function (e) {
          if (e.target === $('docOverlay')) closeSiteDoc();
        });
      }
      // Logo version chip — same changelog the Settings button opens.
      if ($('logoVer')) {
        $('logoVer').style.cursor = 'pointer';
        $('logoVer').title = 'Release version — open the changelog';
        $('logoVer').addEventListener('click', function () { openSiteDoc('changelog'); });
      }
      /* THE LOGO GOES HOME EVEN UNDER A BACKDROP (owner, 2026-12-09: "Clicking on the reactor
       * dynamics logo on the top right should bring me to the home page."). The Main Menu opens on
       * every load and its full-window backdrop (.mission-overlay) sat over the logo, so the first
       * click only closed the menu. Raising the logo's z-index was tried and rejected: at phone
       * width the logo then drew over the menu's own text. So the rule is "a click that lands on a
       * full-window BACKDROP itself, at the logo's position, is a logo click"; where modal CONTENT
       * covers the logo (phones), the content still gets the click. Capture phase, so it runs
       * before any backdrop's own close-on-click handler. It applies to EVERY full-window backdrop
       * the logo shows through — the Main Menu, the quick-tour scrim, the manual overlay — not the
       * menu alone. The press must START on the backdrop too: a drag begun in the menu's content
       * and released over the logo is targeted at the overlay by the browser, and is not a logo
       * click (critic LOW, 2026-12-09). */
      var logoDownOn = null;
      document.addEventListener('pointerdown', function (e) { logoDownOn = e.target; }, true);
      document.addEventListener('click', function (e) {
        var logo = document.querySelector('.brand .logo');
        var t = e.target;
        if (!logo || !t || t === logo || logo.contains(t) || t === document.body ||
            t === document.documentElement || logoDownOn !== t) return;
        var r = logo.getBoundingClientRect();
        if (!r.width || e.clientX < r.left || e.clientX > r.right ||
            e.clientY < r.top || e.clientY > r.bottom) return;
        var cs = getComputedStyle(t), tr = t.getBoundingClientRect();
        var fullWindow = cs.position === 'fixed' && tr.left <= 0 && tr.top <= 0 &&
                         tr.right >= window.innerWidth - 1 && tr.bottom >= window.innerHeight - 1;
        if (!fullWindow) return;
        e.preventDefault(); e.stopPropagation();
        window.location.href = logo.href;
      }, true);
    })();
    // Instructor idle links (Help / Tour) — delegated so re-rendered HTML works.
    $('instructorCard').addEventListener('click', function (e) {
      if (e.target.closest('[data-open-ckl]')) {
        e.preventDefault();
        openMissionSelect('walkthroughs');
        return;
      }
      var os = e.target.closest('[data-opener-start]');
      if (os) {
        e.preventDefault();
        var osid = os.getAttribute('data-opener-start');
        // a fresh plant costs nothing to restart; anything else asks first (#811, owner 2026-09-28)
        if (service.isFreshPlant && service.isFreshPlant()) startOpener(osid);
        else { openerConfirm = osid; showIdleInstructor(); }
        return;
      }
      var ocf = e.target.closest('[data-opener-confirm]');
      if (ocf) { e.preventDefault(); openerConfirm = null; startOpener(ocf.getAttribute('data-opener-confirm')); return; }
      if (e.target.closest('[data-opener-cancel]')) { e.preventDefault(); openerConfirm = null; showIdleInstructor(); return; }
      var od = e.target.closest('[data-opener-dismiss]');
      if (od) {
        e.preventDefault();
        var oid = od.getAttribute('data-opener-dismiss');
        openerHidden[oid] = true;
        try { sessionStorage.setItem('rd_opener_hide_' + oid, '1'); } catch (err) { /* hidden for this page only */ }
        showIdleInstructor();
        return;
      }
      if (e.target.closest('[data-opener-end]')) { e.preventDefault(); endOpener(); return; }
      if (e.target.closest('[data-open-help]')) { e.preventDefault(); $('helpOverlay').hidden = false; return; }
      if (e.target.closest('[data-open-tour]')) { e.preventDefault(); openTour(0); return; }
    });
    // Board focus — hides the right simulator panel and tucks the time controls
    // into the chart/alarms strip so the plant diagram gets the full width.
    (function () {
      var appEl = document.querySelector('.app');
      var simControls = document.querySelector('.sim-controls');
      var rightColEl = document.querySelector('.right-col');
      var demoBtn = $('demoBtn');
      if (!appEl || !simControls || !rightColEl || !demoBtn) return;
      var hidden = false;
      demoBtn.addEventListener('click', function () {
        hidden = !hidden;
        var midCol = document.querySelector('.bottom-row');
        if (hidden) {
          appEl.classList.add('sim-hidden');
          if (midCol) midCol.insertBefore(simControls, midCol.firstChild);  // time controls → left end of the strip
          demoBtn.classList.add('on');
          demoBtn.title = 'Exit board focus — show the side panel';
        } else {
          appEl.classList.remove('sim-hidden');
          rightColEl.insertBefore(simControls, rightColEl.firstChild);      // time controls → back atop the right panel
          demoBtn.classList.remove('on');
          demoBtn.title = 'Board focus — hide the side panel and enlarge the plant diagram';
        }
        /* ⛶ IS A RELAYOUT, AND ANYTHING LIVING IN THE RIGHT COLUMN HAS TO HEAR ABOUT IT
         * (#713 / #724 quality pass, finding 2). Hiding the column is a bigger layout change
         * than a splitter drag, and `pwr_board.js` already announces those with exactly this
         * event (beginDrag / resetSplit). Nothing announced this one, so the 1/M plot — which
         * now docks INTO that column — went to 0x0 while still believing itself open, and its
         * board button became a silent no-op. The panel re-homes itself to a floating window on
         * this event; the board's own refit is idempotent. */
        if (typeof window.dispatchEvent === 'function' && typeof Event === 'function') {
          window.dispatchEvent(new Event('resize'));
        }
      });
    })();
    // Coach marks retire on first use of the thing they point at (#443).
    $('mainMenuBtn').addEventListener('click', function () { markSeen('session'); });
    $('fbHeaderBtn').addEventListener('click', function () { markSeen('feedback'); });

    $('missionOverlay').addEventListener('click', function (e) {
      if (e.target === $('missionOverlay')) { closeMissionSelect(); return; }
      /* Continue + Start here / Next up (#816). Each press files a cta_click (the existing
       * "did they press the way in" event) with its own `to`; what they then did is already
       * mission_start / walkthrough_start. The leg button IS a [data-wtstart] and falls through
       * to that handler below, so a leg starts exactly one way. */
      if (e.target.closest('[data-mcontinue]')) { menuCta('continue'); continueAutosave(); return; }
      /* THE SAME CONFIRM THE INSTRUCTOR-TAB OPENER ASKS (#816 review): a start button that
       * replaces a plant which has RUN arms on the first press and acts on the second. Since the
       * category list (#816) that is EVERY start button in the panes — Free Play, each
       * walkthrough part and the lesson — not only the retired Start-here card's. */
      /* THE RESTART CONFIRM IS TWO REAL BUTTONS, NO TIMER (#818): the chip that grew the button from
       * 56 to 388 px and disarmed itself after 6 s could vanish while the player was still reading it. */
      if (e.target.closest('[data-mconfirm-cancel]')) { clearRestartConfirm(); return; }
      if (e.target.closest('[data-mconfirm-go]')) {
        var goEl = restartAnchor; clearRestartConfirm(false);
        if (goEl) { if (goEl.hasAttribute('data-mreset')) { closeMissionSelect(); doReset(true); } else goEl.click(); }
        return;
      }
      var arm = e.target.closest('#mpContent [data-mopener], #mpContent [data-wtstart], #mpContent [data-mscenario], #mpContent [data-mfree]');
      if (arm && plantHasRun() && arm.getAttribute('data-armed') !== '1') {
        // One confirm at a time: arming this one clears every other.
        clearRestartConfirm();
        arm.setAttribute('data-armed', '1');
        showRestartConfirm(arm);
        return;
      }
      var mo = e.target.closest('[data-mopener]');
      if (mo) { menuCta('start_opener'); closeMissionSelect(); startOpener(mo.getAttribute('data-mopener')); return; }
      if (e.target.closest('[data-mcta]')) menuCta(e.target.closest('[data-mcta]').getAttribute('data-mcta'));
      // Reset lives here because reset is "restart what the session bar describes"
      // (#443, spec §9) — and it is a two-press arm rather than a browser confirm(),
      // which blocks the headless drive and cannot be styled or read by the tour.
      var rs = e.target.closest('[data-mreset]');
      if (rs) {
        if (rs.getAttribute('data-mreset') === 'arm') {
          clearRestartConfirm();
          rs.setAttribute('data-mreset', 'go');
          showRestartConfirm(rs);
        } else {
          closeMissionSelect(); doReset(true);
        }
        return;
      }
      /* the [data-mplant] branch went with the plant column (#688) — nothing emits that
       * attribute any more, so a handler for it would be a dark wire. */
      var mm = e.target.closest('[data-mmode]');
      if (mm) {
        msel.mode = mm.getAttribute('data-mmode');
        if (/^(free|walkthroughs|lessons)$/.test(msel.mode)) menuCta('menu_' + msel.mode);
        renderMissionSelect(); return;
      }
      var ir = e.target.closest('[data-minit]');
      if (ir) { msel.init = ir.getAttribute('data-minit'); renderMissionSelect(); return; }
      var ms = e.target.closest('[data-mscenario]');
      if (ms || e.target.closest('[data-mfree]')) {
        closeMissionSelect(); switchEngine(msel.engine, ms ? ms.getAttribute('data-mscenario') : msel.init);
        if (startDef(latest)) {                       // a start with a list opens on it (#934)
          var slTab = document.querySelector('#tabbar [data-tab="instructor"]');
          if (slTab) slTab.click();
        }
        return;
      }
      var wt = e.target.closest('[data-wtstart]');
      if (wt) {
        /* a walkthrough starts from ITS starting condition (#660 item 22): load the plant
         * there, then start the checklist — the reset is synchronous through the service. */
        var wid = wt.getAttribute('data-wtstart');
        var wpr = procsFor(msel.engine).filter(function (x) { return x.id === wid; })[0];
        closeMissionSelect();
        switchEngine(msel.engine, (wpr && wpr.from) || msel.init);
        startChecklist(wid);
        return;
      }
      var cc = e.target.closest('[data-camp-continue]');
      if (cc) {
        var fm = campaignFrontier(msel.engine);
        if (fm) { closeMissionSelect(); if (fm.kind !== 'scenario') ensureEngine(msel.engine); startMission(fm); refreshMissionSelect(); }
        return;
      }
      var cs = e.target.closest('[data-camp-start]');
      if (cs) {
        var kv = cs.getAttribute('data-camp-start').split(':');
        closeMissionSelect();
        if (kv[0] !== 'scenario') ensureEngine(msel.engine);
        startMission({ kind: kv[0], id: kv[1] }); refreshMissionSelect(); return;
      }
      var st = e.target.closest('[data-trstart]');
      if (st) { closeMissionSelect(); startScenario(st.getAttribute('data-trstart')); refreshMissionSelect(); return; }
      if (e.target.closest('[data-trstop]')) {
        ui.scenario = null; cmd({ action: 'stop_scenario' }); refreshMissionSelect();
        if (latest) renderInstructor(latest); return;
      }
      var ckq = e.target.closest('[data-checklist]');
      if (ckq) { closeMissionSelect(); ensureEngine(msel.engine); startChecklist(ckq.getAttribute('data-checklist')); return; }
      var f = e.target.closest('[data-follow]');
      if (f) { closeMissionSelect(); ensureEngine(msel.engine); followProcedure(f.getAttribute('data-follow')); }
    });
    // Global keyboard shortcuts (documented in Help). Skipped while typing
    // in a field or holding a modifier; Space is left alone when a button has
    // focus so native activation (incl. rod hold) still works.
    /* KEYS ARE POSITIONS ON THE LADDER, NOT SPEEDS — and the 5x rung (#619 item 18, owner-ruled
     * 2026-09-04; six rungs since #625) shifted every key above it. `2` was 10x and is now 5x;
     * the ladder ends at `6`. Kept as a literal map rather than derived from the DOM because a
     * missing button must not silently renumber the rest; a key with no matching button does
     * nothing. The help string in shell.html says "1 to 6" and moves with this. */
    var SPEED_KEYS = { '1': 1, '2': 5, '3': 10, '4': 60, '5': 600, '6': 3600 };
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (!$('manualOverlay').hidden) closeManual();
        if (!$('missionOverlay').hidden) closeMissionSelect();
        if (!$('chartOverlay').hidden) closeChartSettings();
        if (!$('helpOverlay').hidden) $('helpOverlay').hidden = true;
        if (!$('settingsOverlay').hidden) closeModal('settingsOverlay');
        if (tourOn) closeTour();
        if (!$('featureOverlay').hidden) closeFeaturePanel();
        if (!$('feedbackOverlay').hidden) closeModal('feedbackOverlay');
        if ($('docOverlay') && !$('docOverlay').hidden) closeModal('docOverlay');
        if (RD.Highlight && RD.Highlight.hasPin()) RD.Highlight.clearPin();
        if (ui.rewindPick) toggleRewindPick(false);
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      var t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      if (e.key === ' ') {
        if (t && (t.tagName === 'BUTTON' || t.closest && t.closest('[data-hold]'))) return;   // native activation wins
        e.preventDefault(); $('playBtn').click(); return;
      }
      if (SPEED_KEYS[e.key]) {
        var sb = document.querySelector('#speed [data-speed="' + SPEED_KEYS[e.key] + '"]');
        if (sb) sb.click(); return;
      }
      if (e.key === 'a' || e.key === 'A') { cmd({ action: 'acknowledge_all_alarms' }); return; }
      if (e.key === 'm' || e.key === 'M') { $('manualOverlay').hidden ? openManual() : closeManual(); return; }
      if (e.key === '?') { $('helpOverlay').hidden = !$('helpOverlay').hidden; return; }
      // ↑/↓ drive the control rods: Up = withdraw, Down = insert. Press-and-hold to
      // drive continuously (at the S/M/F speed); a quick tap moves one step — the board's
      // rod machine owns the tap-vs-hold decision, so we just relay down/up here.
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        if (ui.plant !== 'pwr' || !RD.PwrBoard || !RD.PwrBoard.isMounted()) return;
        e.preventDefault();
        if (e.repeat) return;   // key auto-repeat: the hold is already running
        RD.PwrBoard.driveRod('control_rods', e.key === 'ArrowUp' ? 1 : -1, true);
        return;
      }
    });
    // Release the rod drive when the arrow key comes up (parity with button release).
    document.addEventListener('keyup', function (e) {
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
      if (RD.PwrBoard && RD.PwrBoard.driveRod) RD.PwrBoard.driveRod('control_rods', 0, false);
    });
    // Safety net: if the window loses focus mid-hold (alt-tab, etc.) the keyup can be
    // lost — force the rod drive to release so the rods never keep driving on their own.
    window.addEventListener('blur', function () {
      if (RD.PwrBoard && RD.PwrBoard.driveRod) RD.PwrBoard.driveRod('control_rods', 0, false);
    });
    // Strip-chart rewind: the ⏪ (now left of the window buttons) + click-to-pick on the
    // plot. The scrubber track was the same affordance and was removed with the strip —
    // a second control for one action, and the only one of the two that looked draggable
    // without being draggable.
    $('chartRewindBtn').addEventListener('click', function () { rewindPressed(); });
    document.querySelector('.chart-plot').addEventListener('click', rewindPickClick);
    /* CLICKING A MARKER JUMPS REWIND TO THAT INSTANT (#442) — the event record becomes
     * navigation, and a debrief becomes clicking through the sequence. Zero extra cost:
     * rewind already exists.
     *
     * IT LANDS ON THE NEAREST CHECKPOINT, NOT THE EXACT INSTANT, and the copy says so.
     * The service rewinds to checkpoints (~20 s of real time apart in free play, one per
     * beat in a scenario), so an event between two of them cannot be reached exactly. A
     * marker that silently landed somewhere else would be worse than one that says where
     * it can go. */
    var ribbon = $('soeRibbon');
    if (ribbon) ribbon.addEventListener('click', function (e) {
      var m = e.target.closest('[data-soe-t]'); if (!m) return;
      var t = +m.getAttribute('data-soe-t');
      var cps = (service && service.checkpoints) || [];
      if (!cps.length) { showToast('No checkpoint to rewind to yet.', 'error'); return; }
      var best = 0, bd = Infinity;
      for (var i = 0; i < cps.length; i++) {
        var d = Math.abs(cps[i].metadata.sim_time - t);
        if (d < bd) { bd = d; best = i; }
      }
      cmd({ action: 'rewind', steps: cps.length - 1 - best, exact: true });
    });
    // The shared cursor (#440). Redraw on a frame rather than per mousemove: a pointer can
    // fire far faster than the chart's own cadence, and drawChart rebuilds the whole SVG.
    (function () {
      var plot = document.querySelector('.chart-plot'); if (!plot) return;
      var pending = false;
      function schedule() {
        if (pending) return;
        pending = true;
        requestAnimationFrame(function () { pending = false; if (chartBuf.length > 1) drawChart(); });
      }
      // A finger covers the mark it is aimed at, so it gets a wider reach (see drawChart).
      plot.addEventListener('pointerdown', function (e) { chartCursor.touch = e.pointerType === 'touch'; });
      plot.addEventListener('mousemove', function (e) {
        var r = plot.getBoundingClientRect();
        var f = (e.clientX - r.left) / (r.width * CHART_PLOT_FRAC);
        chartCursor.frac = (f < 0 || f > 1) ? null : f;
        chartCursor.y = e.clientY - r.top; chartCursor.moved = true;
        schedule();
      });
      plot.addEventListener('mouseleave', function () {
        if (chartCursor.frac == null) return;
        chartCursor.frac = null; chartCursor.moved = true; schedule();
      });
    }());
    // System Scanner / inspection block — hover OR tap (touch devices have no
    // hover; a click on any hinted element also explains it, alongside whatever
    // the click does). See the inspect* helpers below for the two tiers.
    document.body.addEventListener('mouseover', function (e) { inspectAt(e); });
    /* THE CLICK PATH IS FLASH-AWARE (#558) — see inspectAt. A press that raises a refusal
     * writes it here and this listener, running later in the SAME dispatch, used to
     * overwrite it with the button's own help text before a single frame was painted. */
    document.body.addEventListener('click', function (e) { inspectAt(e, true); });
    var sp = $('scannerPanel');
    if (sp) sp.addEventListener('click', function (e) {
      var m = e.target.closest && e.target.closest('[data-scan-doc]');
      if (m) { openManualAt(m.getAttribute('data-scan-doc'), m.getAttribute('data-scan-sec')); return; }
      // Only the button toggles — the line sits under the board, so a click anywhere on it
      // would fire while reaching for the diagram.
      if (e.target.closest('#scannerToggle')) inspectExpand();
    });
    inspectExpand(loadInspectExpanded());        // restore the operator's last choice
    cklAutoWarpOn = loadCklAutoWarpPref();        // restore the walkthrough-warp preference
    if (cwBox) cwBox.checked = cklAutoWarpOn;
  }

  // ============================================ System Scanner / inspection (#96)
  // One surface, two tiers. COLLAPSED it is the one-line summary of whatever the
  // cursor is over; EXPANDED the same hover also gives the full description, says
  // when the copy describes the enclosing card rather than the part, and links the
  // manual section that documents the object.
  //
  // NO HOVER HIGHLIGHT (OWNER DIRECTIVE, 2026-07-28: "when mousing over something
  // to have it show in the system scanner it should not highlight the object being
  // moused over. the white box that now appears around objects the mouse is over is
  // very annoying."). The first cut ringed the hovered object, per the merged issue
  // text in #69. In use it is noise: the pointer is already the pointer, and a ring
  // that follows it across a dense board flickers on every control you pass over.
  // The Instructor's blue glow and the checklist's green preview glow stay — those
  // point at something you did NOT choose, which is the case that needs a marker.
  //
  // Copy comes from two places, deliberately: the PWR board resolves through the
  // driver's inspect registry (plant knowledge, keyed by diagram item id), while
  // everything else in the shell carries `data-scanner-hint` / `-detail` inline —
  // the M8 §11 mechanism, which needs no manifest for chrome that has no plant
  // meaning. Nothing here reads a live value, so there is nothing to be stuck or
  // misleading (HR1 does not apply to a surface with no instruments on it).
  var inspectCur = null;        // the entry the line is describing
  // What is under the pointer, as an inspection entry (or null for "nothing to say").
  function inspectResolve(e) {
    var t = e.target;
    if (!t || !t.closest) return null;
    // The block never describes ITSELF. Two reasons, both found by driving it:
    // pointing at the panel would wipe the description you are in the middle of
    // reading, and — worse — the pointer has to cross the panel to reach the
    // manual link, so re-rendering on the way there detached the button before
    // the click landed. Hovering the block leaves it exactly as it is.
    if (t.closest('#scannerPanel')) return null;
    var board = (RD.PwrBoard && RD.PwrBoard.isMounted() && RD.PwrBoard.inspect) ? RD.PwrBoard : null;
    if (board && t.closest('.pwr-board-stage')) {
      // Tiles carry data-item, so any click target inside a control resolves to
      // the control. The reactor vessel is pointer-events:none so the rod buttons
      // beneath stay reachable (pwr_board buildStage) — over it the event lands on
      // the bare stage, and geometry answers instead.
      var id = board.itemIdFor(t) || board.itemIdAt(e.clientX, e.clientY);
      var info = id ? board.inspect(id) : null;
      if (info) {
        return { key: 'item:' + (info.id || id), title: info.title, brief: info.brief,
                 detail: info.detail, doc: info.doc, sec: info.sec,
                 inherited: !!info.inherited,
                 // Carry the board item id so the RENDER can ask for this control's live
                 // automation-channel status every paint (#214). Resolving the status
                 // here instead would pin it to the instant the pointer arrived, and the
                 // block does not re-resolve while the pointer sits still.
                 liveItem: id };
      }
    }
    var el = t.closest('[data-scanner-hint]');
    if (!el) return null;
    var hint = el.getAttribute('data-scanner-hint'), dash = hint.indexOf(' — ');
    return { key: 'hint:' + hint,
             title: dash > -1 ? hint.slice(0, dash) : null,
             brief: dash > -1 ? hint.slice(dash + 3) : hint,
             detail: el.getAttribute('data-scanner-detail') || null,
             doc: el.getAttribute('data-scanner-doc') || null,
             sec: el.getAttribute('data-scanner-sec') || null,
             inherited: false };
  }
  /* THE FLASH DISPATCH GUARD (#558). A refused press writes its reason with inspectFlash and
   * the BODY-LEVEL click listener runs later in the SAME event dispatch, resolves the button
   * under the pointer and overwrites it — the message was written and destroyed synchronously,
   * so it never reached a frame. MEASURED before the fix: the Scanner DOM sampled every
   * animation frame for 2.0 s after four refused board presses carried the message in
   * 0 of 426 frames; at the button-level listener it reads the refusal, and at the body-level
   * listener, same dispatch, it already reads the button's help text.
   *
   * THIS IS THE MECHANISM THAT TURNS EVERY REFUSAL IN THE SIM INTO A DEAD BUTTON — the class
   * the owner has now found by hand three times (#503, #506, #509) — and #505 was CLOSED on a
   * fix that is true of cmd() and false of the board, which is the only control surface PWR2
   * has. The contrast that pins it: the same refusal from a NUMBER BOX, committed with Enter
   * and therefore no click, renders and still reads 2.0 s later.
   *
   * The guard is scoped to the DISPATCH, not to time, and only the CLICK path consults it. A
   * later hover still clears the flash, which is this block's documented behaviour ("the next
   * hover clears it") — preserved rather than reinvented. A stamp rather than a boolean so a
   * flash raised by an EARLIER click cannot suppress a later, unrelated one. */
  var inspectClickSeq = 0;              /* bumped once per body-level click dispatch */
  var inspectClearedAt = -1;            /* the dispatch that blanked the line (inspectClear) */
  /* BLANK THE LINE (#811 follow-up): a press that REMOVES the thing it describes — the opener
   * offer — left its hint standing until the next hover. Same dispatch rule as the flash: the
   * body-level listener that runs after this press must not write the gone button back. */
  function inspectClear() {
    inspectCur = null;
    inspectClearedAt = inspectClickSeq;
    inspectRender();
  }
  function inspectAt(e, fromClick) {
    if (fromClick) {
      /* A flash stamped with the CURRENT count was raised after the previous body click and
       * therefore by THIS one — the button's own handler runs first, then this listener. It
       * is the answer to the press, so it stands; a flash from an earlier click does not. */
      var fresh = !!(inspectCur && inspectCur.flashAt === inspectClickSeq);
      var cleared = inspectClearedAt === inspectClickSeq;
      inspectClickSeq++;
      if (fresh || cleared) return;
    }
    var res = inspectResolve(e);
    // Persistence (§11): pointing at nothing keeps the last description on screen
    // rather than blanking the block, so it stays readable while you act on it.
    if (!res) return;
    if (inspectCur && inspectCur.key === res.key) return;
    inspectCur = res;
    inspectRender();
  }
  // The live automation-channel status for whatever the block is describing (#214),
  // or null. Read fresh from `latest` on every render — see inspectLiveTick.
  var _liveLast = null;
  function inspectLive() {
    var it = inspectCur;
    if (!it || !it.liveItem || !latest) return null;
    if (!(RD.PwrBoard && RD.PwrBoard.isMounted() && RD.PwrBoard.liveNote)) return null;
    return RD.PwrBoard.liveNote(it.liveItem, latest);
  }
  function inspectRender() {
    var box = $('scanner'); if (!box) return;
    var it = inspectCur;
    if (!it) { box.innerHTML = '<span class="idle">Hover or tap anything on the board to see what it does.</span>'; return; }
    var h = it.title ? '<strong>' + mesc(it.title) + '</strong> — ' + mesc(it.brief) : mesc(it.brief);
    // What this control's channel is doing RIGHT NOW, above the authored copy. The
    // stand-down cases are the whole point: an unlit AUTO lamp says the channel is off
    // but never why, and 'off — main feedwater isolated (AFW has the SGs)' is the
    // sentence that turns a mystery dropout into a lesson.
    var live = inspectLive();
    _liveLast = live ? live.text : null;      // render is the one place this is stamped
    if (live) {
      h += '<span class="scan-live' + (live.engaged ? ' on' : '') + '">' + mesc(live.text) + '</span>';
    }
    // Expanded: the full description, the card note, and the manual link, all IN THE LINE.
    if (ui.inspectExpanded) {
      if (it.detail) h += '<span class="scan-detail">' + mesc(it.detail) + '</span>';
      var meta = [];
      // An inherited entry describes the CARD, not the part under the cursor. Say so — a
      // group summary read as a per-item one is a quiet lie about coverage.
      if (it.inherited) meta.push('<span class="scan-hint">Describes this card as a whole.</span>');
      if (it.doc) {
        meta.push('<button class="scan-manual" data-scan-doc="' + esc(it.doc) + '" data-scan-sec="' +
                  esc(it.sec || '') + '">Manual' + (it.sec ? ' §' + mesc(it.sec) : '') + '</button>');
      }
      if (meta.length) h += '<span class="scan-meta">' + meta.join('') + '</span>';
    }
    box.innerHTML = h;
    // The Full-description button only means anything when there IS one; a dead control
    // on a 26 px line is worse than no control (#439).
    var tg = $('scannerToggle');
    if (tg) tg.hidden = !(it.detail || it.doc);
  }
  // Per-broadcast refresh, and ONLY while a live entry is on screen (#214). The block
  // otherwise repaints on pointer-move alone, so a channel that stood itself down while
  // the operator held the pointer over its AUTO button would have gone on reporting the
  // state it was in when they arrived. Re-rendering unconditionally would instead fight
  // the persistence rule above (§11: pointing at nothing keeps the last description) and
  // repaint the block ten times a second for no reason, so this is gated on there being
  // something live to say, and on the text having actually changed.
  function inspectLiveTick() {
    var live = inspectLive();
    if ((live ? live.text : null) === _liveLast) return;
    inspectRender();                          // which re-stamps _liveLast
  }
  // A one-off message that takes over the block — an interlock refusing a command.
  // It goes through the same state as a hover so expanding does not silently
  // replace it with whatever was last inspected, and the next hover clears it.
  function inspectFlash(title, msg) {
    /* `flashAt` stamps which click dispatch raised this — inspectAt's guard (#558). */
    inspectCur = { key: 'flash:' + msg, title: title, brief: msg, detail: null, inherited: false,
                   flashAt: inspectClickSeq };
    inspectRender();
  }
  /* FULL DESCRIPTION GROWS THE LINE IN PLACE *(OWNER DIRECTIVE, 2026-08-11: "The scanner
   * full description should make the scanner larger so the full description is visible. It
   * should not open another box or window.")*.
   *
   * It was a pausing modal, on the reasoning that reading a paragraph is not operating. The
   * directive is the stronger argument: a modal covers the board you are asking about, and
   * the whole reason the Scanner moved under the diagram was to put the description next to
   * the thing it describes. A window undoes that.
   *
   * The height is CONTENT-DRIVEN but capped, and the cap is not decoration — a growing
   * panel that pushes its neighbours around on every hover is the exact complaint the fixed
   * 74 px geometry was introduced for (owner, 2026-07-28: "the jumping up and down when
   * moving the mouse over things is annoying"). Expanded it takes a fixed, generous box and
   * scrolls anything longer; collapsed it is the 26 px line. It only changes size when the
   * player asks, never on hover. */
  function inspectExpand(force) {
    ui.inspectExpanded = force != null ? !!force : !ui.inspectExpanded;
    var p = $('scannerPanel'); if (p) p.classList.toggle('expanded', ui.inspectExpanded);
    var b = $('scannerToggle');
    if (b) {
      /* "Click to expand" / "Click to collapse" *(OWNER, 2026-09-03, #619 item 10: "change
       * scanner FULL DESCRIPTION button to CLICK TO EXPAND")*. The pair names the ACTION the
       * button performs rather than the state it lands in, which is what "Full description" /
       * "Summary only" got wrong — and it matches the checklist card's own expand affordance,
       * which has read "Click to expand" since #607. */
      b.textContent = ui.inspectExpanded ? 'Click to collapse' : 'Click to expand';
      b.setAttribute('aria-expanded', String(ui.inspectExpanded));
    }
    try { localStorage.setItem('rd_inspect_expanded', ui.inspectExpanded ? '1' : '0'); } catch (e) { /* private mode */ }
    inspectRender();
  }
  function loadInspectExpanded() {
    try { return localStorage.getItem('rd_inspect_expanded') === '1'; } catch (e) { return false; }
  }

  // Open the Operator's Manual on the document an inspection entry cites, and
  // scroll to its numbered section. Headings render as "7.3 Letdown Orifices…",
  // so the section number is the anchor — matched on a whole number segment so
  // §9.1 cannot land on §9.10.
  function openManualAt(docId, sec) {
    if (docId) ui.manualSection = docId;
    openManual();
    if (!sec) return;
    var content = $('manualContent'); if (!content) return;
    // ANCHOR FIRST (#443): md_render now emits `id="s7-3"` from the section number, which
    // is the stable part — the number is what the manual's own cross-references, the
    // Scanner's deep links and the checklist "why" links all cite.
    var byId = content.querySelector('#s' + String(sec).replace(/\./g, '-'));
    if (byId) { byId.scrollIntoView({ block: 'start' }); return; }
    // The heading-TEXT scan stays as the fallback, for content that predates the ids or
    // carries an unnumbered heading. Whole-segment matched: "9.1" must not land on "9.10".
    var hs = content.querySelectorAll('h1,h2,h3,h4,h5');
    for (var i = 0; i < hs.length; i++) {
      var txt = hs[i].textContent.trim();
      if (txt.indexOf(sec) !== 0) continue;
      if (/^\s*$/.test(txt.charAt(sec.length))) { hs[i].scrollIntoView({ block: 'start' }); return; }
    }
  }
  /* Manual SEARCH (#443, spec §11). The manual is large and a wall of it intimidates
   * exactly the users checklists exist to serve, so it is the depth layer: reached in small
   * pieces, by anchor, from a step's "why". Search is the other way in for someone who does
   * know what they are looking for.
   *
   * Over the PACKED markdown rather than the rendered DOM: the DOM only holds the document
   * currently open, so a DOM search would silently only ever find what you were already
   * reading — which looks like a working search returning nothing. */
  function manualSearch(q) {
    q = String(q || '').trim().toLowerCase();
    if (q.length < 3) return [];
    var docs = mdManual() || {};
    var hits = [];
    Object.keys(docs).forEach(function (docId) {
      var lines = String(docs[docId] || '').split('\n');
      var sec = null;
      for (var i = 0; i < lines.length && hits.length < 40; i++) {
        var hm = /^#{1,6}\s+(.*)$/.exec(lines[i]);
        if (hm) { sec = hm[1].replace(/\s*#+\s*$/, ''); continue; }
        var low = lines[i].toLowerCase();
        if (low.indexOf(q) === -1) continue;
        var at = low.indexOf(q);
        hits.push({ doc: docId, sec: sec,
                    num: (sec && /^(\d+(?:\.\d+)*)\s/.exec(sec) || [])[1] || null,
                    snippet: lines[i].slice(Math.max(0, at - 40), at + 80).trim() });
      }
    });
    return hits;
  }
  function syncSeg(sel, val, attr) { document.querySelectorAll(sel).forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-' + attr) === val); }); }

  // ---- Quick tour: coach-marks (highlight target + tip beside it) ----------
  // Not a centered modal — each step points at a real control so a newcomer
  // can find it on the board.
  var TOUR_STEPS = [
    {
      sel: '#viewArea',
      place: 'right',
      title: 'The plant',
      body: '<p>This diagram <b>is</b> the plant. Operate rods, pumps, valves, ' +
        'feed, and the turbine here — not in a separate menu.</p>'
    },
    {
      /* RETARGETED FROM '#gaugeStrip' (#720, OWNER RULING 2026-09-12: "A").
       *
       * `#gaugeStrip` is the OTHER plants' vital strip — a row of six gauges above the
       * schematic. The PWR mounts the learning board instead and `display: none`s the strip,
       * so the step's selector resolved to a 0x0 box, `tourElVisible()` rejected it and
       * `renderTour()` skipped the step IN SILENCE: the tour ran 10 of its 11 steps and
       * `#tourProg` jumped 1/11 -> 3/11. It had been describing a surface this plant does
       * not have for as long as the board has been the PWR's display.
       *
       * SIX SELECTORS, NOT ONE, because no single element carries the group. Measured on the
       * shipped board: the six Indicator Panel tiles are absolutely-positioned `.bd-tile`
       * divs parented DIRECTLY by `.pwr-board-stage`, alongside the other 212 tiles — the
       * smallest element that encloses all six is `.pwr-board-wrap`, i.e. the whole board,
       * which is what step 1 already spotlights. Rather than add an empty wrapper to the
       * board doc purely to give the tour something to point at, the tour takes the UNION of
       * a step's `sels` (see tourResolveEls / tourUnionRect). The tiles abut exactly — 220 px
       * pitch at 220 px wide, all at top 70 — so the union IS the strip: measured 1066 x 92 px
       * at (32, 46) on a 1500x950 viewport.
       *
       * The ids are the board doc's own item ids, the same addressing pwr_board_wiring.js
       * drives every one of these tiles by; they are as stable as the wiring table. No
       * `fallback:` on purpose — option B ("fall back to #viewArea") was declined because two
       * steps on one box reads as a bug, and the gate below now reds on a silent skip. */
      sels: ['[data-item="imrzl4b7g9m"]', '[data-item="ims2immk7ks"]', '[data-item="ims2immxl2s"]',
             '[data-item="ims2immsvn6"]', '[data-item="ims2immon9z"]', '[data-item="ims2imn1nny"]'],
      place: 'bottom',
      title: 'Vital indications',
      body: '<p>Six tiles across the top of the board: <b>REACTOR POWER</b>, <b>AVG COOLANT ' +
        'TEMPERATURE</b>, <b>SUBCOOLING MARGIN</b>, <b>PRIMARY PRESSURE</b>, <b>PRESSURIZER ' +
        'LEVEL</b> and <b>STEAM GENERATOR LEVEL</b> — the readings you watch first. Each one ' +
        'draws the last three minutes beside the number, and the number turns amber as the ' +
        'reading reaches an alarm setpoint and red at a trip setpoint.</p>'
    },
    {
      sel: '.alarm-panel',
      place: 'left',
      title: 'Alarms',
      body: '<p>Annunciators read instruments, so a failed channel can raise one — or ' +
        'withhold one. Click a tile to acknowledge. Empty is good news.</p>'
    },
    {
      sel: '.strip-chart',
      place: 'top',
      title: 'Trends & rewind',
      body: '<p>Multi-parameter strip chart. <b>Rewind</b> restores an earlier ' +
        'plant state so you can try again — failure is not game over.</p>'
    },
    {
      sel: '#instructorCard',
      place: 'left',
      title: 'Instructor',
      body: '<p>Free-play coaching lives here. The title changes when a walkthrough, ' +
        'procedure, or scenario is running. Expand the card to read more.</p>',
      prep: function () {
        var c = $('instructorCard');
        if (c) { c.classList.remove('collapsed'); c.classList.add('expanded'); }
      }
    },
    {
      sel: '#toolsCard',
      place: 'left',
      title: 'The reference tabs',
      body: '<p><b>Indications</b> for every reading the plant produces, and <b>Inject ' +
        'Failure</b> (free play) when you are ready for casualties. A running walkthrough ' +
        'or lesson shows in the <b>Instructor</b> tab. None of them stops the plant.</p>',
      prep: function () {
        var t = document.querySelector('#tabbar [data-tab="indications"]');
        if (t) t.click();
      }
    },
    {
      sel: '#manualBtn',
      place: 'bottom',
      title: 'Manual',
      body: '<p>Full operator manuals: controls, procedures, alarms, and setpoints. ' +
        'Same plant you are sitting.</p>'
    },
    {
      /* moved from '#simStatus' with the button itself (#689) — a tour step whose selector
       * resolves to nothing is SILENT: the step just points at empty space. */
      sel: '#mainMenuBtn',
      place: 'bottom',
      title: 'Main Menu',
      body: '<p>Free Play, Scenarios, guided <b>Walkthroughs</b> and Lessons, plus Reset. Walkthroughs ' +
        'are interactive procedures that check themselves off the instruments — the best next ' +
        'step after this tour. Starting any of them restarts the plant from a clean initial state.</p>'
    },
    {
      sel: '#scannerPanel',
      place: 'top',
      title: 'System Scanner',
      body: '<p>The line under the board. Hover anything and it says what that is; ' +
        '<b>Click to expand</b> opens the detail and a Manual link.</p>'
    },
    {
      sel: '#playBtn',
      place: 'bottom',
      title: 'Press Play when ready',
      body: '<p>Starts the clock. The pause overlay (and this tour) leave when you ' +
        'run. Use <b>Help</b> anytime; open a <b>Walkthrough</b> to practice a procedure.</p>'
    }
  ];
  var tourIdx = 0;
  var tourLiveEls = [];
  var tourOn = false;

  function tourElVisible(el) {
    if (!el) return false;
    if (el.closest && el.closest('[hidden]')) return false;
    var r = el.getBoundingClientRect();
    return r.width > 2 && r.height > 2;
  }
  function tourResolveEl(step) {
    if (!step) return null;
    var el = step.sel ? document.querySelector(step.sel) : null;
    if (!tourElVisible(el) && step.fallback) el = document.querySelector(step.fallback);
    return tourElVisible(el) ? el : null;
  }
  /* A step may name a GROUP of elements (`sels`) instead of one (`sel`) — #720. The
   * spotlight is then the union of what actually resolved, and EVERY member gets the live
   * class, so a group of tiles glows as the strip it is. A `sels` step is satisfied by any
   * one of its members resolving: losing one tile should narrow the spotlight, not delete
   * the step. `sel`/`fallback` still work exactly as before when `sels` is absent. */
  function tourResolveEls(step) {
    if (!step) return [];
    if (step.sels && step.sels.length) {
      var out = [];
      step.sels.forEach(function (s) {
        var e = document.querySelector(s);
        if (tourElVisible(e)) out.push(e);
      });
      if (out.length) return out;
      if (!step.sel && !step.fallback) return [];
    }
    var one = tourResolveEl(step);
    return one ? [one] : [];
  }
  function tourUnionRect(els) {
    var L = Infinity, T = Infinity, R = -Infinity, B = -Infinity;
    els.forEach(function (e) {
      var r = e.getBoundingClientRect();
      if (r.left < L) L = r.left;
      if (r.top < T) T = r.top;
      if (r.right > R) R = r.right;
      if (r.bottom > B) B = r.bottom;
    });
    return { top: T, left: L, right: R, bottom: B, width: R - L, height: B - T };
  }

  function tourClearLive() {
    tourLiveEls.forEach(function (e) { e.classList.remove('tour-target-live'); });
    tourLiveEls = [];
  }

  function openTour(i) {
    if (!$('tourRoot')) return;
    tourIdx = Math.max(0, Math.min(TOUR_STEPS.length - 1, i || 0));
    tourOn = true;
    pauseSim('user');   /* the tour's last card says "Press Play when ready" — hold the clock, and leave it held (#818) */
    $('tourRoot').hidden = false;
    document.body.classList.add('tour-active');
    renderTour();
  }
  function closeTour() {
    tourOn = false;
    tourClearLive();
    if ($('tourRoot')) $('tourRoot').hidden = true;
    document.body.classList.remove('tour-active');
    updatePausedVeil();   // the tour holds the clock and leaves it held (#818): say so once the tour is gone
  }
  /* `r` is a RECT, not an element, since #720 — a group step's spotlight is the union of its
   * members and there is no element whose box that is. */
  function placeTourTip(r, place) {
    var tip = $('tourTip'), spot = $('tourSpot');
    if (!tip || !spot) return;
    var pad = 6;
    var tw = Math.min(320, window.innerWidth - 24);
    var th = tip.offsetHeight || 160;
    // Spotlight box
    spot.style.top = Math.max(0, r.top - pad) + 'px';
    spot.style.left = Math.max(0, r.left - pad) + 'px';
    spot.style.width = Math.min(window.innerWidth, r.width + pad * 2) + 'px';
    spot.style.height = Math.min(window.innerHeight, r.height + pad * 2) + 'px';
    spot.hidden = false;

    var gap = 12;
    var top, left;
    var prefer = place || 'bottom';
    // Preferred side, then flip if it would leave the viewport.
    function fit(side) {
      if (side === 'bottom') {
        top = r.bottom + gap; left = r.left + r.width / 2 - tw / 2;
      } else if (side === 'top') {
        top = r.top - th - gap; left = r.left + r.width / 2 - tw / 2;
      } else if (side === 'left') {
        top = r.top + r.height / 2 - th / 2; left = r.left - tw - gap;
      } else { // right
        top = r.top + r.height / 2 - th / 2; left = r.right + gap;
      }
    }
    fit(prefer);
    if (left < 8) left = 8;
    if (left + tw > window.innerWidth - 8) left = window.innerWidth - tw - 8;
    if (top < 8) {
      if (prefer === 'top') fit('bottom');
      top = Math.max(8, top);
    }
    if (top + th > window.innerHeight - 8) {
      if (prefer === 'bottom') fit('top');
      top = Math.min(top, window.innerHeight - th - 8);
      top = Math.max(8, top);
    }
    tip.style.width = tw + 'px';
    tip.style.top = top + 'px';
    tip.style.left = left + 'px';
  }
  function renderTour() {
    if (!tourOn || !$('tourRoot')) return;
    var step = TOUR_STEPS[tourIdx];
    if (!step) { closeTour(); return; }
    tourClearLive();
    try { if (step.prep) step.prep(); } catch (e) {}
    // Allow layout (expand card / show checklist) to settle before measuring.
    requestAnimationFrame(function () {
      if (!tourOn) return;
      var els = tourResolveEls(step);
      if (!els.length) {
        /* Skip missing targets rather than stalling the tour — but SAY SO. This branch cost
         * the tour a whole step for months and printed nothing (#720). verify_e2e_ui now
         * reds on the skip itself; the warning is for whoever is looking at a live board. */
        try {
          console.warn('[tour] step ' + (tourIdx + 1) + '/' + TOUR_STEPS.length + ' "' +
            step.title + '" SKIPPED — no visible target for ' +
            (step.sels ? step.sels.join(', ') : step.sel) +
            (step.fallback ? ' (fallback ' + step.fallback + ')' : ''));
        } catch (eW) {}
        if (tourIdx < TOUR_STEPS.length - 1) { tourIdx++; renderTour(); }
        else closeTour();
        return;
      }
      try { els[0].scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' }); } catch (e2) {}
      els.forEach(function (e) { e.classList.add('tour-target-live'); });
      tourLiveEls = els;
      if ($('tourTitle')) $('tourTitle').textContent = step.title;
      if ($('tourBody')) $('tourBody').innerHTML = step.body;
      if ($('tourProg')) $('tourProg').textContent = (tourIdx + 1) + ' / ' + TOUR_STEPS.length;
      var prev = $('tourPrev'), next = $('tourNext');
      if (prev) prev.disabled = tourIdx <= 0;
      if (next) next.textContent = tourIdx >= TOUR_STEPS.length - 1 ? 'Done' : 'Next →';
      // Second frame: after scroll/expand, tip height is known.
      requestAnimationFrame(function () {
        if (!tourOn || !tourLiveEls.length) return;
        placeTourTip(tourUnionRect(tourLiveEls), step.place);
      });
    });
  }
  function initTour() {
    if (!$('tourRoot')) return;
    $('tourPrev').addEventListener('click', function () {
      if (tourIdx > 0) { tourIdx--; renderTour(); }
    });
    $('tourNext').addEventListener('click', function () {
      if (tourIdx >= TOUR_STEPS.length - 1) closeTour();
      else { tourIdx++; renderTour(); }
    });
    $('tourSkip').addEventListener('click', closeTour);
    $('tourScrim').addEventListener('click', closeTour);
    window.addEventListener('resize', function () {
      if (tourOn) renderTour();
    });
  }
  function applyUnitsMode(units) {
    ui.units = units;
    syncSeg('[data-units]', units, 'units');
    if (latest) render(latest);
    if ($('manualOverlay') && !$('manualOverlay').hidden) renderManual();
  }
  // The units toggle is GLOBAL again as of #238. It was scoped from #237 (owner call
  // 2026-07-28) until 2026-08-01: the PWR board rendered US customary at every readout, so
  // a global SI selection put SI chart chips beside US board readouts — an actively
  // inconsistent display, worse than no toggle — and the SI position was disabled while the
  // PWR was active. The board has its own display-unit layer now (UNIT_FAMILIES in
  // pwr_board_wiring.js, fed by the ctx.units accessor below), so both halves move together
  // and there is nothing left to scope. This function stays because it also has to CLEAR the
  // disabled state and tooltip on a session that stored them, and because the scope may come
  // back for a plant whose board has no such layer — RBMK/BWR still render through conv().
  function syncUnitsScope() {
    var seg = $('unitsSeg'); if (!seg) return;
    var siBtn = seg.querySelector('[data-units="SI"]'); if (!siBtn) return;
    siBtn.disabled = false;
    siBtn.title = '';
  }

  // ============================================================ Operator's Manual (Phase 3)
  // Renders RD.MANUAL (generated reference + normal values) and RD.MANUAL_PROCEDURES
  // (authored + engine-validated) for the active plant, register-aware.
  var MANUAL_SECTIONS = [
    { id: 'overview', label: 'Overview' }, { id: 'procedures', label: 'Procedures' },
    { id: 'accidents', label: 'Accidents' }, { id: 'alarms', label: 'Alarm Response' },
    { id: 'controls', label: 'Controls' }, { id: 'indications', label: 'Indications' },
    { id: 'setpoints', label: 'Setpoints & Limits' }, { id: 'normal', label: 'Normal Values' },
    { id: 'failures', label: 'Failures' }, { id: 'glossary', label: 'Glossary' },
  ];
  function mesc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  /* THE SAME KEY-THEN-PLANT LOOKUP `manualRef()` DOES (#564 item 3). This had only the engine
   * key, so on the plant the site runs — `RD.MANUAL` is keyed pwr / rbmk_pre / rbmk_post / bwr
   * and has no `pwr2` — it returned undefined and the Failures tab's advanced instrument panel
   * fell through to `Object.keys(latest.instruments)`, offering the player a dropdown of raw
   * internal ids (`power_range`, `thot`, `primary_pressure`…) in place of 50 human-named
   * indications. `manualRef()` fifty lines up has carried the fallback since it was written;
   * this one was the copy that did not. */
  function manualProfile() { return (RD.MANUAL || {})[ui.engineKey] || (RD.MANUAL || {})[ui.plant] || null; }
  /* STRICT IS PRINTED STRICT (#670 operator pass, S-5). '>' and '<' used to print ≥ and ≤,
   * which is an epsilon's difference everywhere except on the boundary — and the tiles round to
   * whole units, so the boundary is exactly where a player looks. Measured on the TMI leg: step
   * 12's acceptance is `pzr_level_pct < 50`, PRESSURIZER LEVEL read 50 on the tile, the printed
   * criterion said "≤ 50 %", and the check correctly stayed open. The reviewer read that as a
   * broken check. The comparison in the instructor is strict; the line now says so. */
  var OPSYM = { '>': '>', '<': '<', '>=': '≥', '<=': '≤', '~': '≈' };   // acceptance display
  // Dimension of a dimensioned instrument-id / true_state field so the manual
  // converts to the active unit setting (US/SI) like the board. Everything else
  // (%, normalized, rods, MWe, RPM, cal/g/s) is unit-neutral and shown as-is.
  var MDIM = {
    primary_pressure: 'pressure', steam_pressure: 'pressure', vessel_pressure: 'pressure',
    tavg: 'temp', thot: 'temp', tcold: 'temp', fuel_temp: 'temp', condenser_vacuum: 'vacuum', subcooling_margin: 'tempdiff',
    pressure_mpa: 'pressure', steam_pressure_mpa: 'pressure', vessel_pressure_mpa: 'pressure',
    tavg_c: 'temp', thot_c: 'temp', tcold_c: 'temp', fuel_temp_c: 'temp', graphite_temp_avg_c: 'temp',
    condenser_vacuum_kpa: 'vacuum', subcooling_c: 'tempdiff',
  };
  function mval(key, val, dp) {   // → { v:displayString, u:unitLabel } converted to active units
    return fmtManualCell(key, val, dp);
  }
  var MANUAL_U_DIM = { '°C': 'temp', 'C': 'temp', '°F': 'temp', 'MPa': 'pressure', 'psi': 'pressure', 'psia': 'pressure', 'kPa': 'vacuum', 'inHg': 'vacuum' };
  function unitStrToDim(u) { return MANUAL_U_DIM[u] || null; }
  function fmtManualCell(instrumentOrDim, val, dp) {   // instrument id, dim name, or SI unit label (°C, MPa, …)
    dp = dp == null ? 1 : dp;
    if (val == null) return { v: '—', u: '' };
    var dim = MDIM[instrumentOrDim] || unitStrToDim(instrumentOrDim);
    if (dim == null || (typeof val !== 'number' && typeof val !== 'string')) return { v: String(val), u: '' };
    if (typeof val === 'string') {
      if (val.indexOf('/') >= 0) {
        var parts = val.split('/').map(function (s) { return s.trim(); });
        var cv = parts.map(function (p) {
          var n = parseFloat(p);
          return isNaN(n) ? p : conv(n, dim).toFixed(dp);
        });
        return { v: cv.join(' / '), u: unit(dim) };
      }
      var pref = /^([<>=]+)\s*([\d.]+)$/.exec(val.trim());
      if (pref) {
        var pn = parseFloat(pref[2]);
        if (!isNaN(pn)) return { v: pref[1] + ' ' + conv(pn, dim).toFixed(dp), u: unit(dim) };
      }
      var lone = parseFloat(val);
      if (!isNaN(lone) && String(lone) === val.trim()) return { v: conv(lone, dim).toFixed(dp), u: unit(dim) };
      return { v: val, u: '' };
    }
    return { v: conv(val, dim).toFixed(dp), u: unit(dim) };
  }
  function fmtManualStr(instrumentOrDim, val, dp) {
    var sp = fmtManualCell(instrumentOrDim, val, dp);
    return sp.v + (sp.u ? ' ' + sp.u : '');
  }

  /* ...FALLING BACK TO THE BOARD, exactly as manualDoc() above already did. RD.MANUAL_MD is
   * keyed by the engine key and the packed set is written for 'pwr'; this looked at the engine
   * key ALONE, so the moment PWR2 became the plant the site runs (2026-08-26) the operator's
   * manual rendered EMPTY on it — and the manual is one of only two areas site/flags.js stages
   * as 'public', so that is what a visitor would have got. Found by verify_e2e_ui the first
   * time it opened the manual on ?engine=pwr2. The two call sites had disagreed since the
   * pwr2 card landed; the one with the fallback was right. */
  function mdManual() { return (RD.MANUAL_MD || {})[ui.engineKey] || (RD.MANUAL_MD || {})[ui.plant]; }
  function openManual() { if (!mdManual() && !manualProfile()) { showToast('Manual data not loaded.', 'error'); return; } $('manualOverlay').hidden = false; renderManual(); }
  function closeManual() { $('manualOverlay').hidden = true; }

  /* THE MANUAL IN ITS OWN TAB *(OWNER, 2026-12-11: "Add an option to the manual to open it in a new tab.")*.
   * Every chapter on one page, so the browser's Find searches the whole set, opened at the chapter on
   * screen. The page is built here and carries its own styles, so it works from the site, from file://
   * and in the single-file download, and no second copy of the plant runs. The live procedures stay in
   * the simulator: their buttons drive it. */
  var MANUAL_TAB_CSS = 'body{margin:0;background:#0e1116;color:#e6edf3;font:15px/1.6 ui-sans-serif,"Segoe UI",Roboto,system-ui,sans-serif}' +
    'a{color:#79d297;text-decoration:none}a:hover{text-decoration:underline}' +
    'nav{position:fixed;top:0;bottom:0;left:0;width:250px;box-sizing:border-box;overflow:auto;padding:16px 14px;background:#151a21;border-right:1px solid #2a313b}' +
    'nav b{display:block;margin-bottom:10px}nav a{display:block;padding:4px 0;color:#b6c0cc;font-size:13.5px}' +
    'main{margin-left:250px;padding:10px 32px 60px;max-width:900px}section{padding:10px 0 30px;border-bottom:1px solid #2a313b}' +
    'h1{font-size:22px}h2{font-size:18px;margin:26px 0 8px;padding-bottom:4px;border-bottom:1px solid #2a313b}h3{font-size:16px}h4,h5,h6{font-size:15px}' +
    'blockquote{margin:0 0 10px;padding:6px 12px;border-left:3px solid #6b7683;background:#151a21;color:#b6c0cc}hr{border:0;border-top:1px solid #2a313b}' +
    'code,.mdoc-code{font:13px ui-monospace,Consolas,monospace;background:#1b212a;border:1px solid #2a313b;border-radius:3px;padding:0 4px}' +
    '.mdoc-code{padding:8px 10px;overflow-x:auto;white-space:pre}.mdoc-tw{overflow-x:auto}table{width:100%;border-collapse:collapse;font-size:13.5px}' +
    'th,td{text-align:left;vertical-align:top;padding:5px 8px;border-bottom:1px solid #2a313b}th{color:#b6c0cc}' +
    '@media(max-width:760px){nav{position:static;width:auto;border:0}main{margin:0;padding:10px 16px}}@media print{nav{display:none}th,blockquote{color:#000;background:none}main{margin:0;max-width:none}body{background:#fff;color:#000}}';
  function manualTabHtml(mm) {
    var box = document.createElement('div');
    box.innerHTML = mm.docs.map(function (d) { return '<section id="doc-' + mesc(d.id) + '">' + RD.mdToHtml(d.md) + '</section>'; }).join('');
    box.querySelectorAll('[data-doc]').forEach(function (a) {   // a link to another chapter goes to it on this page
      var id = a.getAttribute('data-doc').split('/').pop().replace(/\.md$/i, '').toLowerCase();
      if (box.querySelector('#doc-' + id)) a.setAttribute('href', '#doc-' + id); else a.removeAttribute('href');
    });
    var title = mesc('Operator’s Manual — ' + (mm.plant_label || 'Plant'));
    return '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' + title +
      '</title><style>' + MANUAL_TAB_CSS + '</style></head><body><nav><b>' + title + '</b>' +
      mm.docs.map(function (d) { return '<a href="#doc-' + mesc(d.id) + '">' + mesc(d.label) + '</a>'; }).join('') +
      '</nav><main>' + box.innerHTML + '</main></body></html>';
  }
  var manualTabUrl = null;   // built once; kept for the life of the page, so a refresh of the tab still finds it
  function openManualTab() {
    var mm = mdManual(); if (!mm) return;
    if (!manualTabUrl) manualTabUrl = URL.createObjectURL(new Blob([manualTabHtml(mm)], { type: 'text/html' }));
    var id = mm.docs.some(function (d) { return d.id === ui.manualSection; }) ? ui.manualSection : mm.docs[0].id;
    if (!window.open(manualTabUrl + '#doc-' + id, '_blank')) showToast('The browser blocked the new tab. Allow pop-ups for this page.', 'error');
  }

  function renderManual() {
    // Plants with a packed markdown manual (Manuals/*.md via tools/pack_manuals.js)
    // render the real operator documents; the generated RD.MANUAL reference is
    // the fallback for plants that don't have one yet (RBMK / BWR).
    if (mdManual()) { renderManualMd(mdManual()); return; }
    if (document.readyState !== 'complete') {   // manual_md.js loads async
      $('manualContent').innerHTML = '<p>Loading the manual…</p>';
      window.addEventListener('load', function () { if (!$('manualOverlay').hidden) renderManual(); }, { once: true });
      return;
    }
    $('manualTab').hidden = true;   // the generated reference has no chapters to open
    var p = manualProfile();
    if (!p || p.reference_only) { closeManual(); showToast('Manual data not loaded.', 'error'); return; }
    $('manualTitle').textContent = "Operator’s Manual — " + p.name;
    $('manualNav').innerHTML = MANUAL_SECTIONS.map(function (s) {
      return '<button data-msec="' + s.id + '" class="' + (ui.manualSection === s.id ? 'on' : '') + '">' + s.label + '</button>';
    }).join('');
    var fn = { overview: mOverview, procedures: mProcedures, accidents: mAccidents, alarms: mAlarms,
      controls: mControls, indications: mIndications, setpoints: mSetpoints, normal: mNormal, failures: mFailures,
      glossary: mGlossary }[ui.manualSection] || mOverview;
    $('manualContent').innerHTML = fn(p);
    $('manualContent').scrollTop = 0;
  }

  // ---- Markdown manual (the Manuals/*.md operator set, packed) --------------
  // The documents are the single source; Procedures / Accidents stay LIVE from
  // RD.MANUAL_PROCEDURES (they carry the follow / checklist buttons).
  var mdocCache = {};   // "engineKey|docId" → rendered html
  function renderManualMd(mm) {
    $('manualTitle').textContent = "Operator’s Manual — " + (mm.plant_label || 'Plant');
    $('manualTab').hidden = false;
    var live = [{ id: 'procedures', label: 'Procedures (live)' }, { id: 'accidents', label: 'Accident Walkthroughs (live)' }];
    var validSec = live.some(function (s) { return s.id === ui.manualSection; }) ||
      mm.docs.some(function (d) { return d.id === ui.manualSection; });
    if (!validSec) ui.manualSection = mm.docs[0].id;
    $('manualNav').innerHTML = mm.docs.map(function (d) {
      return '<button data-msec="' + mesc(d.id) + '" class="' + (ui.manualSection === d.id ? 'on' : '') + '">' + mesc(d.label) + '</button>';
    }).join('') + '<div class="mnav-sep">Instructor</div>' + live.map(function (s) {
      return '<button data-msec="' + s.id + '" class="' + (ui.manualSection === s.id ? 'on' : '') + '">' + s.label + '</button>';
    }).join('');
    var h;
    if (ui.manualSection === 'procedures') h = mProcedures();
    else if (ui.manualSection === 'accidents') h = mAccidents();
    else {
      var doc = mm.docs.filter(function (d) { return d.id === ui.manualSection; })[0];
      var ckey = ui.engineKey + '|' + doc.id;
      if (!mdocCache[ckey]) mdocCache[ckey] = '<div class="mdoc">' + RD.mdToHtml(doc.md) + '</div>';
      h = mdocCache[ckey];
    }
    $('manualContent').innerHTML = h;
    $('manualContent').scrollTop = 0;
  }

  // shared procedure step + card renderers (single integrated voice, rich steps)
  function mStep(st, i) {
    var h = '<div class="m-step"><div class="n">' + (i + 1) + '</div><div>';
    h += '<div class="m-act">' + mesc(st.text) + '</div>';
    var meta = [];
    if (st.control) meta.push('<span class="m-pill">' + mesc(st.control) + '</span>');
    if (st.target) meta.push('<span class="m-target">Target: ' + mesc(st.target) + '</span>');
    if (st.acc) meta.push('<span class="m-acc">✓ when ' + mesc(st.acc.p) + ' ' + mesc(OPSYM[st.acc.op] || st.acc.op) + ' ' + mesc(st.acc.v) + '</span>');
    if (st.saw) meta.push('<span class="m-acc">✓ observe ' + mesc(st.saw.p) + ' ' + mesc(OPSYM[st.saw.op] || st.saw.op) + ' ' + mesc(st.saw.v) + '</span>');
    if (meta.length) h += '<div class="m-meta">' + meta.join(' ') + '</div>';
    if (st.note) h += '<div class="m-note">' + mesc(st.note) + '</div>';
    return h + '</div></div>';
  }
  // collapse: on the Procedures (live) selection page the steps are tucked into a
  // <details> so the list stays a scannable menu of checklists — the steps appear
  // when you actually Follow/run one (or expand). Accident walkthroughs pass false
  // (there the steps ARE the content). The .m-step DOM is still emitted either way.
  function mProcCard(pr, collapse) {
    // The manual's PROSE is reference material and always readable; the two
    // buttons are the instructed experiences, so they follow their flags (#241).
    // A gated procedure therefore reads normally here — it just cannot be driven.
    var item = 'procedure:' + pr.id;
    var h = '<div class="m-card"><div class="m-h">' + mesc(pr.title) + ' <span class="m-pill">' + mesc(pr.category) + '</span>' +
      /* the old Follow-in-Instructor walkthrough is gone from the player's menus (#660 item 14) */
      (flagOn('checklists') && flagOn(item) ? '<button class="btn m-follow" data-checklist="' + mesc(pr.id) + '" title="Run as a walkthrough — one step at a time in the Instructor tab; no reset, steps auto-check off the instruments">📋 Walkthrough</button>' : '') + '</div>';
    h += '<div class="m-sub">Start from: ' + mesc(pr.from) + '</div>';
    if (pr.purpose) h += '<p style="margin:8px 0">' + mesc(pr.purpose) + '</p>';
    if (pr.prereq && pr.prereq.length) h += '<div class="m-sub2">Prerequisites</div><ul class="m-ul">' + pr.prereq.map(function (x) { return '<li>' + mesc(x) + '</li>'; }).join('') + '</ul>';
    if (pr.cautions && pr.cautions.length) h += '<div class="m-caution">' + pr.cautions.map(function (c) { return '⚠ ' + mesc(c); }).join('<br>') + '</div>';
    var stepsHtml = (pr.steps || []).map(function (st, i) { return mStep(st, i); }).join('');
    if (collapse && stepsHtml) {
      h += '<details class="m-steps"><summary class="m-steps-sum">▸ Show the ' + (pr.steps || []).length + ' steps</summary>' + stepsHtml + '</details>';
    } else {
      h += stepsHtml;
    }
    if (pr.outcome) h += '<div class="m-outcome">✔ Outcome: ' + mesc(pr.outcome) + '</div>';
    return h + '</div>';
  }

  function mOverview(p) {
    var h = '<h2>' + mesc(p.name) + '</h2>';
    h += '<p class="one-liner">' + mesc(p.one_liner) + '</p>';
    h += '<p>' + mesc(p.overview) + '</p>';
    h += '<p class="muted">Units: ' + mesc(p.authentic_units) + '</p>';
    h += '<h3>Operating states</h3><table class="m-table"><tr><th>State</th><th>Description</th></tr>';
    for (var k in p.normal_values) h += '<tr><td class="mono">' + mesc(k) + '</td><td>' + mesc(p.normal_values[k].label) + '</td></tr>';
    return h + '</table>';
  }

  function mProcedures(p) {
    var procs = ((RD.MANUAL_PROCEDURES || {})[ui.engineKey] || []).filter(function (x) { return x.category !== 'accident' && !(x.unlisted_if_gated && !flagOn('procedure:' + x.id)); });   /* a gated leg's prose stays readable (#241), except one ruled out of public sight (#932) */
    if (!procs.length) return '<p class="muted">No procedures authored for this plant yet.</p>';
    var order = ['startup', 'power', 'control', 'shutdown', 'emergency'];
    procs = procs.slice().sort(function (a, b) { return order.indexOf(a.category) - order.indexOf(b.category); });
    var driveable = flagOn('walkthroughs') || flagOn('checklists');
    var h = '<h2>Procedures</h2><p class="muted">' + (driveable
      ? 'Pick a procedure and run it as a live 📋 Walkthrough against the plant as it sits. Expand a card to preview its steps.'
      : 'The written procedures for this plant. Expand a card to read its steps — the guided walkthroughs that drive them are still in review.') + '</p>';
    procs.forEach(function (pr) { h += mProcCard(pr, true); });
    return h;
  }

  function mAccidents(p) {
    var accs = ((RD.MANUAL_PROCEDURES || {})[ui.engineKey] || []).filter(function (x) { return x.category === 'accident'; });
    if (!accs.length) return '<p class="muted">No accident walkthrough for this plant.</p>';
    var h = '<h2>Accident Walkthroughs</h2>';
    accs.forEach(function (pr) { h += mProcCard(pr); });
    return h;
  }

  function mAlarms(p) {
    var ar = p.alarm_response || [];
    if (!ar.length) return '<p class="muted">No alarms for this plant.</p>';
    var order = ['critical', 'warning', 'caution', 'status'], groups = {};
    ar.forEach(function (a) { (groups[a.priority] = groups[a.priority] || []).push(a); });
    var h = '<h2>Alarm Response</h2><p class="muted">What each annunciator means and what to do. Highest priority first.</p>';
    order.forEach(function (pr) {
      if (!groups[pr]) return;
      h += '<h3><span class="m-pill m-prio-' + pr + '">' + pr + '</span></h3>';
      h += '<table class="m-table"><tr><th>Alarm</th><th>What it means</th><th>Response</th></tr>';
      groups[pr].forEach(function (a) {
        h += '<tr><td>' + mesc(a.name) + '</td><td>' + mesc(a.means || '—') + '</td><td>' + mesc(a.response) + '</td></tr>';
      });
      h += '</table>';
    });
    return h;
  }

  function mControls(p) {
    var groups = {}; p.controls.forEach(function (c) { (groups[c.group] = groups[c.group] || []).push(c); });
    var h = '<h2>Controls</h2><p class="muted">The on-screen controls for this plant and what each does.</p>';
    Object.keys(groups).forEach(function (g) {
      h += '<h3>' + mesc(g) + '</h3><table class="m-table"><tr><th>Control</th><th>What it does</th></tr>';
      groups[g].forEach(function (c) {
        h += '<tr><td><b>' + mesc(c.control) + '</b></td><td>' + mesc(c.uses) + '</td></tr>';
      });
      h += '</table>';
    });
    return h;
  }

  function mIndications(p) {
    var h = '<h2>Indications</h2>' + mFilterBox('Filter readings…') +
      '<table class="m-table"><tr><th>Reading</th><th>What it shows</th><th>Unit</th><th>Range</th><th>Linked alarms</th></tr>';
    p.indications.forEach(function (ind) {
      var dim = MDIM[ind.id], unitStr = dim ? unit(dim) : (ind.unit || '');
      var rng = '—';
      if (ind.range) rng = dim ? (conv(ind.range[0], dim).toFixed(0) + '–' + conv(ind.range[1], dim).toFixed(0)) : (ind.range[0] + '–' + ind.range[1]);
      h += '<tr><td><b>' + mesc(ind.name) + '</b></td><td>' + mesc(ind.measures) + (ind.derived ? ' <span class="muted">(derived)</span>' : '') + '</td><td>' + mesc(unitStr) + '</td><td class="mono">' + mesc(rng) + '</td><td class="muted">' + mesc((ind.alarms || []).join(', ')) + '</td></tr>';
    });
    return h + '</table>';
  }

  function mSetpoints(p) {
    var s = p.setpoints, h = '<h2>Setpoints &amp; Limits</h2>';
    h += '<h3>Reactor-protection trips (scram)</h3><table class="m-table"><tr><th>Instrument</th><th>Dir</th><th>Setpoint</th><th>Action</th></tr>';
    s.trips.forEach(function (t) { h += '<tr><td class="mono">' + mesc(t.instrument) + '</td><td>' + mesc(t.direction) + '</td><td class="mono">' + mesc(fmtManualStr(t.instrument, t.setpoint, 1)) + '</td><td>' + mesc(t.action) + '</td></tr>'; });
    h += '</table>';
    if (s.actuations && s.actuations.length) {
      h += '<h3>Engineered-safety actuations</h3><table class="m-table"><tr><th>Instrument</th><th>Dir</th><th>Setpoint</th><th>Action</th><th>Condition</th></tr>';
      s.actuations.forEach(function (a) { h += '<tr><td class="mono">' + mesc(a.instrument) + '</td><td>' + mesc(a.direction) + '</td><td class="mono">' + mesc(fmtManualStr(a.instrument, a.setpoint, 1)) + '</td><td>' + mesc(a.action) + '</td><td class="muted">' + mesc(a.condition || '') + '</td></tr>'; });
      h += '</table>';
    }
    h += '<h3>Alarms</h3><table class="m-table"><tr><th>Alarm</th><th>Instrument</th><th>Setpoint</th><th>Priority</th></tr>';
    s.alarms.forEach(function (a) { var spStr = a.direction === 'rise' && a.factor ? a.factor + '× shutdown baseline' : a.setpoint == null ? '—' : fmtManualStr(a.instrument, a.setpoint, 1); h += '<tr><td>' + mesc(a.name) + '</td><td class="mono">' + mesc(a.instrument) + '</td><td class="mono">' + mesc(spStr) + '</td><td><span class="m-pill m-prio-' + mesc(a.priority) + '">' + mesc(a.priority) + '</span></td></tr>'; });
    h += '</table>';
    h += '<h3>Safety limits</h3><table class="m-table"><tr><th>Limit</th><th>Value</th><th>Note</th></tr>';
    (p.safety_limits || []).forEach(function (l) {
      var dp = (l.u === '°C' || l.u === 'MPa') ? (typeof l.v === 'number' && l.v >= 100 ? 0 : 1) : 1;
      h += '<tr><td>' + mesc(l.name) + '</td><td class="mono">' + mesc(fmtManualStr(l.u, l.v, dp)) + '</td><td class="muted">' + mesc(l.note) + '</td></tr>';
    });
    return h + '</table>';
  }

  function mGlossary(p) {
    var h = '<h2>Glossary</h2>' + mFilterBox('Filter terms…') + '<table class="m-table"><tr><th>Term</th><th>Meaning</th></tr>';
    (p.glossary || []).forEach(function (g) { h += '<tr><td><b>' + mesc(g.acronym) + '</b></td><td>' + mesc(g.term) + '</td></tr>'; });
    return h + '</table>';
  }
  // Client-side row filter for the manual's long tables (glossary, indications).
  function mFilterBox(placeholder) {
    return '<input class="num-input m-filter" id="mFilter" type="text" placeholder="' + esc(placeholder) + '">';
  }

  // Value formatting for the Normal Values tables, per the CONTEXT display
  // conventions: normalized flows and void fractions show ×100 with a % sign,
  // _pct fields get their % sign, and the reactivity/BOP proxies get their
  // domain units. Dimensioned fields (pressure/temp/vacuum) convert via mval.
  function tsCell(f, x) {
    // #408 real currency: these three are inventory-frac/s, not 0–1 normalized — render
    // gpm on the declared 7,500 gal (× 450,000, the board's GPM_CHARGING scale).
    if (/^(leak_flow|charging_flow_actual|letdown_flow_actual)$/.test(f)) return Math.round(x * GPM_PER_FRAC) + ' gpm';
    if (/_normalized$/.test(f) || f === 'steam_to_turbine' ||
        f === 'void_fraction_avg' || f === 'core_void_fraction') return Math.round(x * 100) + ' %';
    if (/_pct(_eq)?$/.test(f)) return Math.round(x * 10) / 10 + ' %';
    if (/_pcm$/.test(f)) return Math.round(x) + ' pcm';
    if (/_dpm$/.test(f)) return Math.round(x * 100) / 100 + ' DPM';
    if (f === 'reactor_period_s') return (!isFinite(x) || Math.abs(x) >= 1e6) ? 'steady' : Math.round(x * 10) / 10 + ' s';
    if (f === 'turbine_rpm') return Math.round(x) + ' RPM';
    if (f === 'mwe_output' || /_mwe$/.test(f)) return Math.round(x) + ' MWe';
    if (/_ppm$/.test(f)) return Math.round(x) + ' ppm';
    if (f === 'orm_equiv_rods') return Math.round(x * 10) / 10 + ' rods';
    var m = mval(f, x, 1); return m.v + (m.u ? ' ' + m.u : '');
  }
  function mNormal(p) {
    var h = '<h2>Normal Values</h2><p class="muted">Representative readings captured from the engine at each state (operating states settled to steady; startup / accident states near their initial condition).</p>';
    // Board-language labels for the raw true_state field ids (generated with the
    // manual). An unlabelled field shows its raw id — visible, not hidden.
    var labels = p.ts_labels || {};
    for (var k in p.normal_values) {
      var nv = p.normal_values[k], ts = nv.true_state;
      h += '<h3>' + mesc(k) + ' <span style="text-transform:none;letter-spacing:0;color:var(--muted)">— ' + mesc(nv.label) + '</span></h3>';
      h += '<table class="m-table"><tr><th>Parameter</th><th>Value</th></tr>';
      Object.keys(ts).forEach(function (f) {
        var lbl = labels[f] ? '<td>' + mesc(labels[f]) + '</td>' : '<td class="mono">' + mesc(f) + '</td>';
        if (typeof ts[f] === 'boolean') { h += '<tr>' + lbl + '<td class="mono">' + (ts[f] ? 'yes' : 'no') + '</td></tr>'; return; }
        if (typeof ts[f] !== 'number') return;
        h += '<tr>' + lbl + '<td class="mono">' + mesc(tsCell(f, ts[f])) + '</td></tr>';
      });
      h += '</table>';
    }
    return h;
  }

  function mFailures(p) {
    var groups = {}; p.failures.forEach(function (f) { (groups[f.category || 'other'] = groups[f.category || 'other'] || []).push(f); });
    var h = '<h2>Failures</h2><p class="muted">Injectable faults for abnormal / emergency training (Failures tab). Grouped by system category.</p>';
    Object.keys(groups).forEach(function (g) {
      h += '<h3>' + mesc(g) + '</h3><table class="m-table"><tr><th>Failure</th><th>id</th><th>Severity range</th></tr>';
      groups[g].forEach(function (f) {
        var sev = f.severity_meta ? (f.severity_meta.label + ': ' + f.severity_meta.min + '–' + f.severity_meta.max + ' ' + (f.severity_meta.unit || '')) : '—';
        h += '<tr><td>' + mesc(f.display) + '</td><td class="mono">' + mesc(f.id) + '</td><td class="muted">' + mesc(sev) + '</td></tr>';
      });
      h += '</table>';
    });
    return h;
  }

  // Plant-display SCRAM: 2-click arm (CONFIRM within 3 s), then fire.
  function setupPdScram() {
    var btn = $('pdScram'), timer = null;
    btn.addEventListener('click', function () {
      if (btn.classList.contains('fired')) return;
      if (btn.classList.contains('armed')) { btn.classList.remove('armed'); if (timer) clearTimeout(timer); btn.textContent = prof().scramShort; cmd({ action: 'scram' }); return; }
      btn.classList.add('armed'); btn.textContent = 'CONFIRM';
      // auto-disarm after 3 s — but don't overwrite a "SCRAMMED" label if the plant
      // tripped from another cause while armed
      timer = setTimeout(function () { if (btn.classList.contains('fired')) return; btn.classList.remove('armed'); btn.textContent = prof().scramShort; }, 3000);
    });
  }

  // Switch engine (PWR / RBMK pre / RBMK post / BWR): select the plant + version,
  // then rebuild every plant-specific surface. `init` is the optional starting
  // condition (Plant & Mission → Free Play); default is the engine's own.
  function switchEngine(key, init) {
    var e = ENGINES[key]; if (!e) return;
    ui.engineKey = key; ui.plant = e.plant; ui.initState = init || e.init;
    ui.scenario = null; ui.follow = null;   // a manual plant switch ends instructed content
    ui.series = Object.assign({}, prof().defaultSeries);
    ui.seriesSide = {};                    // sides follow the selections they refine (#454)
    startChart = { id: null, saved: null, key: null };   // picking the start again seeds its chart again
    pauseSim('plant_change');
    service.handleCommand({ action: 'reset', plant_id: (e.engine || e.plant), initial_state: ui.initState, design_version: e.dv });
    rebuildPlantUI();
    diagReset('plant_change', { engine_key: key, initial_state: ui.initState });
    // The hold covered the swap; the swap is done. It does NOT resume a plant the player
    // had stopped themselves — `user` is a separate hold and releaseHold leaves it standing.
    releaseHold('plant_change');
  }

  function rebuildPlantUI() {
    heldShown = false;        /* #520 — a rebuilt plant can halt again, and must say so again */
    rebaseAutosave();   /* #816 — no autosave until THIS plant has run */
    bootUntouched = false;
    // BEFORE chartBuf can take a row: the packed row width and the column of every series
    // come from the incoming plant's profile, and a sample taken against the old index
    // would be silently misfiled rather than empty.
    buildSeriesIndex();
    chartBuf = []; smoothed = {}; seriesHot = {};
    // …and the UNDRAINED sub-samples, all three shares. The comment above says a sample taken
    // against the old index would be "silently misfiled rather than empty" — that is exactly
    // what a pending row from the previous plant is, and until #432 none of these were
    // cleared here. The recorder's share matters most: its columns are the old plant's field
    // list, so a leaked row writes one plant's numbers under another's names.
    pendingFine = null; pendingTiles = null; pendingDiagFine = null; RD.ChartFine = null;
    syncUnitsScope();
    buildGauges(); buildIndications(); buildPhysics(); buildFailures();
    // The control layer already reset its channels and engaged the plant's
    // normal lineup (M5 selectPlant → engageDefaults); the tab just rebuilds.
    buildAutomate();
    buildPlantDisplay();
    buildAdvFail();     // advanced instrument-failure panel follows the active plant
    var ps = $('pdScram'); if (ps && !ps.classList.contains('fired') && !ps.classList.contains('armed')) ps.textContent = prof().scramShort;
    refreshMissionSelect();   // walkthrough list follows the active plant
    latest = service.assembleSnapshot(); render(latest);
    if (!$('manualOverlay').hidden) renderManual();   // keep the manual in sync on plant switch
  }

  // After load: derive the plant from the restored snapshot, set the selector, rebuild.
  function afterPlantChange() {
    var snap = service.assembleSnapshot();
    var pid = snap.metadata.plant_id;
    ui.plant = uiPlantOf(pid);
    var dv = snap.metadata.design_version;
    /* OFF THE RAW plant_id, NOT off ui.plant. uiPlantOf() folds 'pwr2' onto the 'pwr' BOARD
     * by design, so deriving the engine key from it named the retired engine for every PWR2
     * save — and on a published build that engine is not in the page at all, so the next
     * Reset would ask engineCtor() for a constructor that does not exist. Latent while both
     * engines loaded everywhere and the two keys differed only in the menu highlight. */
    ui.engineKey = pid === 'rbmk' ? (dv === 'post_chernobyl' ? 'rbmk_post' : 'rbmk_pre') : pid;
    ui.series = Object.assign({}, prof().defaultSeries);
    ui.seriesSide = {};                    // sides follow the selections they refine (#454)
    /* The defaults above just replaced any trend a beat put on the chart; forget which one was
     * applied so the next render puts it back. Measured (#811 QA2): loading a save made on the
     * same beat in the same page left the chart on the defaults under a line naming its traces. */
    if (instrTrend) instrTrend.rev = null;
    startChart = { id: null, saved: null, key: null };
    rebuildPlantUI();
  }

  // `armed` = the caller already took a confirmation (the session-footer two-press in
  // the Plant & Mission window, #443). The legacy Operate-tab button has no such step,
  // so it still raises the browser confirm; that button goes away with the tab in #439.
  function doReset(armed) {
    if (!armed && !confirm('Reset to ' + ui.initState + '? Current run is lost.')) return;
    ui.scenario = null; ui.follow = null;   // a plant reset ends instructed content
    pauseSim('reset');
    service.handleCommand({ action: 'reset', plant_id: engId(), initial_state: ui.initState, design_version: ENGINES[ui.engineKey].dv });
    rebuildPlantUI();
    if (RD.Events) RD.Events.reset(0, ui.plant);   // a run still at T+0 has no step back in time to drop its marks on
    // Same transient hold, same release *(OWNER SELECTION, 2026-08-11, from the options
    // presented: "Fix both")*. A reset lands you on a running plant at the chosen initial
    // condition, rather than on a stopped one that needs ▶ before anything happens.
    releaseHold('reset');
  }
  /* ONE SERIALIZER, ONE LOADER (#816): Settings → Save/Load and the autosave share both, so a save
   * format change cannot reach one and miss the other. */
  function serializeSave(pretty) { return JSON.stringify(service.saveState(), null, pretty ? 2 : 0); }
  // Returns null on success, or the refusal message. Nothing moves on a refusal (#553/#554).
  function applySave(state) {
    var res;
    try { res = service.loadState(state); }
    catch (err) { res = { type: 'error', message: String(err && err.message || err) }; }
    if (res && res.type === 'error') return res.message || 'not a valid save';
    bootUntouched = false;
    /* WHAT IS RUNNING NOW IS WHAT THE SAVE SAYS (#816 review): an opener/scenario/follow from
     * BEFORE the load used to survive it in ui.*, leaving autosave off for the session and the
     * opener UI stale. Re-derive from the restored instructor; ui.follow re-syncs on render. */
    var rIns = service.instructor || {}, rSid = rIns.mode === 'scenario' && rIns.scenario ? rIns.scenario.id : null;
    var rPrev = ui.opener || ui.scenario || null;
    ui.follow = null;
    ui.opener = rSid && RD.OPENERS && RD.OPENERS[rSid] ? rSid : null;
    ui.scenario = rSid && !ui.opener ? rSid : null;
    openerConfirm = null; lastLcKey = null;
    /* Tear the chat/trend down only when the content CHANGED: a save of the SAME running opener
     * continues its transcript, and resetting it there broke the next line's board pointer
     * (verify_opener_ui, measured 53/55). */
    if (rPrev !== rSid) { restoreInstrTrend(); resetInstrFlow(); resetChat(); }
    if (startDef(service.assembleSnapshot())) ui.initState = service.activeInitialState;   // Reset returns to the scripted start (#934)
    afterPlantChange();
    diagReset('restore', { engine_key: ui.engineKey });
    return null;
  }

  /* ---- AUTOSAVE + CONTINUE (#816) -------------------------------------------------------------
   * Telemetry 2026-09-01..10-01: half of all sessions end inside 1.7 min, and leaving part way
   * through a 6½ plant-hour heatup lost everything — plant state had never been autosaved. One
   * slot in localStorage, written on a ~30 s wall interval and when the tab hides or closes.
   *
   * THE WALKTHROUGH RIDES IN THE SNAPSHOT ALREADY: InstructorLayer.saveState carries `checklist`
   * (procedure id, step, latches) and loadState restores it — the same path the file Load and the
   * walkthrough's own Rewind use — so the save FORMAT is unchanged. `walkthrough` in the envelope
   * is only the Continue button's label.
   *
   * NOT SAVED: an opener or scenario run (their beat clocks are wall-paced chat, and the brief
   * excludes them), and a plant with no sim time since it was loaded — the menu opens paused on
   * every load, so without that guard simply opening the page would overwrite a heatup in
   * progress with a fresh Hot Full Power plant. Quota and storage errors are swallowed. */
  var AUTOSAVE_KEY = 'rd_autosave', AUTOSAVE_MS = 30000;
  var asBaseT = null;   // service.simTime at the last (re)build, timeline jump or save
  var plantBaseT = null;   // service.simTime at the last (re)build or jump ONLY — "has this plant run?"
  /* Called on every path that puts a new timeline under the player: boot, rebuildPlantUI, and
   * the commands in REBASE_ON (cmd()). A rewind or a retry resets sim time WITHOUT a rebuild, and
   * a `>` guard against a pre-rewind base then refused every later save (#816 review). */
  function rebaseAutosave() { asBaseT = plantBaseT = service ? service.simTime : null; asCkKey = ckKeyNow(); }
  /* The default plant the page boots (and that closing the menu starts running behind it) is a plant
   * the player never CHOSE. While it is untouched it must not overwrite a save that exists —
   * closing the menu used to turn "Continue — Startup Part 1, step 5" into "Continue — Free Play,
   * Mode 1" within 30 s. Cleared by the first command, a rebuild or a load. */
  var bootUntouched = false, bootWrote = false;   // bootWrote: THIS untouched plant already wrote the slot, so it may keep it fresh
  var asCkKey = '';   // walkthrough step key at the last (re)build or save — a CHANGE alone is worth saving
  function ckKeyNow() {
    var ck = service && service.instructor && service.instructor.checklist;
    return ck ? ck.procedure_id + '#' + ck.idx + (ck.complete ? 'c' : '') : '';
  }
  var REBASE_ON = { rewind: 1, start_follow: 1, start_checklist: 1, start_opener: 1, start_scenario: 1, reset: 1 };
  function plantHasRun() { return !!service && plantBaseT != null && service.simTime !== plantBaseT; }
  function autosaveEligible() {
    if (!service || ui.opener || ui.scenario) return false;
    var ins = latest && latest.instructor;
    if (ins && ins.mode === 'scenario') return false;
    if (bootUntouched && !bootWrote) {
      /* storage can throw (private window, blocked site data): no readable stored save means none to protect */
      var stored = null;
      try { stored = localStorage.getItem(AUTOSAVE_KEY); } catch (e) { stored = null; }
      if (stored) return false;
    }
    // DIFFERS, not "is greater": a timeline jump the rebase missed must still save, never block.
    // A walkthrough that moved a step or finished with the clock stopped is also worth keeping, or
    // the menu keeps offering Continue at the step it was on before it was completed.
    return asBaseT != null && (service.simTime !== asBaseT || ckKeyNow() !== asCkKey);
  }
  function autosave() {
    if (!autosaveEligible()) return false;
    try {
      var snap = JSON.parse(serializeSave(false));
      var ck = service.instructor && service.instructor.checklist;   // live, not the last broadcast
      var pm = latest && latest.true_state ? latest.true_state.plant_mode : null;
      localStorage.setItem(AUTOSAVE_KEY, JSON.stringify({
        v: 1, savedAt: Date.now(), release: window.RD_RELEASE || '', engine: ui.engineKey,
        initState: ui.initState, mode: typeof pm === 'number' ? Math.round(pm) : null,
        walkthrough: ck && !ck.complete ? { id: ck.procedure_id, step: ck.idx } : null,
        snapshot: snap,
      }));
      if (bootUntouched) bootWrote = true;
      asBaseT = service.simTime; asCkKey = ckKeyNow();   // nothing new to save until the plant runs again
      return true;
    } catch (e) { return false; }  // quota, storage disabled, file:// — the sim carries on
  }
  /* The stored save for THIS engine, or null. ANY RELEASE is offered (coordinator, 2026-10-01: an
   * exact-release match dropped every save at each release and each -rcN, i.e. exactly the returning
   * players Continue exists for): acceptance is the file-Load contract, decided by applySave at the
   * click. Dropped silently on a parse failure, an engine mismatch, or an applySave refusal. */
  function readAutosave() {
    var a = null;
    try { a = JSON.parse(localStorage.getItem(AUTOSAVE_KEY)); } catch (e) { a = undefined; }
    if (a === null) return null;
    var ok = a && typeof a === 'object' && a.v === 1 && typeof a.savedAt === 'number' &&
      a.snapshot && a.snapshot.metadata && typeof a.engine === 'string';
    if (!ok) { try { localStorage.removeItem(AUTOSAVE_KEY); } catch (e) {} return null; }
    // ANOTHER ENGINE'S SAVE is not offered here and NOT deleted (#816 review: opening
    // ?engine=pwr used to delete the PWR2 save).
    return a.engine === (msel.engine || ui.engineKey) ? a : null;
  }
  function agoText(ms) {
    var m = Math.max(0, Math.round((Date.now() - ms) / 60000));
    if (m < 1) return 'just now';
    if (m < 60) return m + ' min ago';
    var h = Math.round(m / 60);
    if (h < 24) return h + (h === 1 ? ' hour ago' : ' hours ago');
    var d = Math.round(h / 24);
    return d + (d === 1 ? ' day ago' : ' days ago');
  }
  function autosaveLabel(a) {
    if (a.walkthrough) {
      var pr = procsFor(a.engine).filter(function (x) { return x.id === a.walkthrough.id; })[0];
      if (pr) return legName(a.engine, pr) + ', step ' + (a.walkthrough.step + 1);
    }
    return 'Free Play, ' + (MODE_NAMES[a.mode] || 'your plant');
  }
  function continueAutosave() {
    var a = readAutosave(); if (!a) { renderMissionSelect(); return; }
    var err = applySave(a.snapshot);
    if (err) {
      try { localStorage.removeItem(AUTOSAVE_KEY); } catch (e) {}
      renderMissionSelect();             // silent: the menu simply no longer offers it
      return;
    }
    closeMissionSelect();
    // `latest` is the PRE-load broadcast here, so ask the instructor itself what it restored.
    var ck = service.instructor && service.instructor.checklist;
    if (a.walkthrough && ck && ck.procedure_id === a.walkthrough.id) { cklState.view = 'run'; selectTab('instructor'); }
    showToast('Restored — ' + autosaveLabel(a));
  }

  function downloadSave() {
    var data = serializeSave(true);
    var url = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
    var a = document.createElement('a'); a.href = url; a.download = 'reactor_save.json'; a.click();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    showToast('State saved — reactor_save.json');
  }
  /* A series' DIMENSION, read off the same `fmt` the chart legend prints with (every dimensioned
   * series formats through conv(v, '<dim>')), so the export converts exactly where the chart does
   * and a unit-neutral series (%, rods, MWe) stays bare. */
  function csvDim(ser) {
    if (ser.dim) return ser.dim;
    var m = ser.fmt ? /conv\(\s*v\s*,\s*'(\w+)'\s*\)/.exec(String(ser.fmt)) : null;
    return m ? m[1] : null;
  }
  function buildCsv() {
    /* ONE COLUMN PER TRACE, not per channel (#454). A channel set to 'both' is two traces,
     * so it exports two columns — `id_ind` and `id_phys` — because the export's whole
     * contract is that it carries what the chart is showing. A single-side channel keeps
     * the BARE id it has always had, so an existing worksheet built on `tavg` does not
     * break; the suffix appears only where there is genuinely a pair to tell apart.
     * UNITS (#818): a dimensioned column's header carries the unit in the board's CURRENT unit
     * setting — `tavg (°F)` — and its values are in that unit; they were SI under a bare header. */
    var cols = [];
    prof().series.forEach(function (s) {
      var side = sideOf(s); if (!side) return;
      var dim = csvDim(s), u = dim ? unit(dim) : '', sfx = u ? ' (' + u + ')' : '';
      if (side === 'both') {
        cols.push({ ser: s, side: 'ind', name: s.id + '_ind' + sfx, dim: dim });
        cols.push({ ser: s, side: 'phys', name: s.id + '_phys' + sfx, dim: dim });
      } else cols.push({ ser: s, side: side, name: s.id + sfx, dim: dim });
    });
    var head = ['sim_time'].concat(cols.map(function (c) { return c.name; })).join(',');
    // export what the chart is actually showing (seriesVal), so the CSV and the trace agree
    var rows = chartBuf.map(function (b) { return [b.t.toFixed(2)].concat(cols.map(function (c) { var v = seriesVal(c.ser, b, c.side); if (v != null && c.dim) v = conv(v, c.dim); return (v == null || !isFinite(v)) ? '' : v.toFixed(3); })).join(','); });
    return head + '\n' + rows.join('\n');
  }
  function exportCsv() {
    var url = URL.createObjectURL(new Blob([buildCsv()], { type: 'text/csv' }));
    var a = document.createElement('a'); a.href = url; a.download = 'reactor_trend.csv'; a.click();
  }
  /* The SOE exports ALONGSIDE the trace CSV (#442) — it is the artifact a classroom
   * worksheet is built from, and a trace without its events is a shape with no story. A
   * separate file rather than extra columns: one row per event against one row per sample
   * are different tables, and jamming them together makes both awkward to read. */
  function exportSoe() {
    var evs = (RD.Events && RD.Events.all()) || [];
    if (!evs.length) { showToast('No events recorded yet.', 'error'); return; }
    var rows = ['sim_time_s,clock,tier,actor,type,detail'];
    evs.forEach(function (e) {
      var det = '';
      try { det = e.detail ? JSON.stringify(e.detail).replace(/"/g, "'") : ''; } catch (x) { det = ''; }
      rows.push([e.t.toFixed(2), hms(Math.max(0, e.t)), e.tier, e.actor, e.type, '"' + det + '"'].join(','));
    });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([rows.join('\n')], { type: 'text/csv' }));
    a.download = 'reactor_soe.csv';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
  }

  function hms(sec) {
    sec = Math.max(0, Math.floor(sec));
    var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    return [h, m, s].map(function (x) { return String(x).padStart(2, '0'); }).join(':');
  }

  // ============================================================ PLANT DISPLAY
  // The swappable redesign: a system status bar + a 4-view switcher (Diagram /
  // Primary / Secondary / All) in place of the classic control strip + synoptic.
  // Reuses the same control-group renderer (ctlGroup) and display helpers.

  var BADGE_TEXT = {
    rcp: { running: 'RUNNING', caution: 'DEGRADED', alarm: 'TRIPPED' },
    mcp: { running: 'RUNNING', caution: 'REDUCED', alarm: 'LOST' },
    recirc: { running: 'RUNNING', caution: 'NAT CIRC', alarm: 'LOST' },
    eccs: { running: 'ACTUATED', caution: 'DEGRADED', alarm: 'ACTUATED' },
    porv_block: { running: 'OPEN', caution: 'OPEN', alarm: 'FAILED' },
    afw: { running: 'RUNNING', caution: 'RUNNING', alarm: 'FAILED' },
    msiv: { alarm: 'ISOLATED' },
    cont_iso: { alarm: 'ISOLATED' },
    station_pwr: { caution: 'BATTERY', alarm: 'BLACKOUT' },
    eps: { caution: 'BYPASSED', alarm: 'BYPASSED' },
    slc: { running: 'INJECTING', alarm: 'FAILED' },
    rcic: { running: 'RUNNING', alarm: 'FAILED' },
    hpci: { running: 'RUNNING', alarm: 'FAILED' },
    ads: { running: 'OPEN', caution: 'OPEN' },
    lpci: { running: 'RUNNING' },
  };

  function hasFail(s, id) { return s.active_failures.some(function (f) { return f.id === id; }); }
  // ECCS/AFW auto-actuation reads ALARM (red) until the operator acknowledges it
  // (slot click) — or RUNNING (green) immediately if operator-initiated.
  function actuated(s, id, on) {
    if (!on) { ui.pdAck[id] = false; ui.pdOp[id] = false; return 'normal'; }
    return (ui.pdAck[id] || ui.pdOp[id]) ? 'running' : 'alarm';
  }
  function rg(s, fn) { var g = rodGroup(s, fn); return g ? (g.steps + ' / ' + g.max_steps) : '—'; }
  // Rod-bank readout with motion/scram status — makes the shutdown bank's state
  // (parked out, driving in, or scrammed) legible as it moves.
  function bankStat(s, fn) {
    var g = rodGroup(s, fn); if (!g) return '—';
    var base = g.steps + ' / ' + g.max_steps;
    if (g.scrammed) return base + ' · SCRAMMED';
    if (g.moving) return base + (g.direction > 0 ? ' · withdrawing' : ' · inserting');
    if (fn === 'shutdown' && g.position_pct >= 99.5) return base + ' · parked out';
    return base;
  }
  function sur(s) { var v = s.true_state.startup_rate_dpm; if (v == null) return '—'; return Math.abs(v) < 0.01 ? { dim: v.toFixed(2) + ' dpm' } : v.toFixed(2) + ' dpm'; }

  function R(k, get, opts) { var r = { k: k, get: get }; if (opts) for (var o in opts) r[o] = opts[o]; return r; }

  // control-group literals reused across the plant-display views
  // (CG_ECCS deleted with #503 — it was never placed in any diagram list, and its three
  // act ids were the only emitters of the handlers removed above.)
  function CG_MSIV() { return { l: 'MSIV', hint: 'Main Steam Isolation Valve' + (ui.plant === 'bwr' ? ' — isolates main steam (closes the turbine path).' : ' — (steam-line isolation; modeled on the BWR; placeholder here).'), seg: [{ l: 'Open', act: 'msiv-open', on: 1 }, { l: 'Close', act: 'msiv-close', warn: 1 }] }; }

  // (legacy PWR partial-loop diagrams retired — the V2 board in
  //  ui/diagram/board/ is the sole PWR plant display)


  var PD = {
    rbmk: {
      slots: [
        { id: 'mcp', label: 'MCP', group: 'nuclear' }, { id: 'eccs', label: 'ECCS', group: 'nuclear' }, { id: 'eps', label: 'EPS', group: 'nuclear' },
        { id: 'afw', label: 'Feed', group: 'secondary' }, { id: 'station_pwr', label: 'Stn Pwr', group: 'power' },
      ],
      state: function (s) {
        // HR1: the board colors from the INSTRUMENT (lagging/failable) where a
        // twin exists — a stuck flow channel must fool the schematic too.
        var f = s.control_state.channel_flow_setpoint_pct != null ? s.instruments.channel_flow : 100;
        return {
          mcp: f > 50 ? 'running' : (f > 10 ? 'caution' : 'alarm'),
          eccs: s.true_state.eccs_active ? 'running' : 'normal',   // no instrument twin
          eps: s.instruments.eps_bypassed ? 'caution' : 'normal',
          afw: hasFail(s, 'loss_of_feedwater') ? 'alarm' : (s.control_state.feedwater_flow_pct > 5 ? 'running' : 'caution'),
          station_pwr: 'normal',
        };
      },
      diagram: [ROD_DRIVE('control_rods'), AR_DRIVE(), { l: 'EPS', emergency: 1, hint: 'Emergency Protection bypass.', seg: [{ l: 'Active', act: 'eps-off', on: 1, run: 1 }, { l: 'Bypass', act: 'eps-on', warn: 1 }] }],
      primary: {
        sections: [
          { title: 'Reactor Core', rows: [
            R('Power', function (s) { return s.instruments.power_range.toFixed(1) + ' %'; }), R('Control Rods', function (s) { return bankStat(s, 'control'); }), R('AR Rods', function (s) { return bankStat(s, 'auto'); }), R('Shutdown Bank', function (s) { return bankStat(s, 'shutdown'); }),
            R('Startup Rate', sur), R('Fuel Temp', function (s) { return dispT(s.instruments.fuel_temp); }), R('Graphite Temp', function (s) { return dispT(s.true_state.graphite_temp_avg_c); }),
            R('Scrammed', function (s) { return bool(s.rps_state.scrammed, 'YES', 'no'); }),
          ] },
          { title: 'Reactivity & ORM', rows: [
            R('ORM', function (s) { return s.instruments.orm_display.toFixed(1) + ' rods'; }), R('ORM Alarm', function (s) { return bool(s.true_state.orm_alarm_active, 'YES', 'no'); }),
            R('Void', function (s) { return pctOf(s.instruments.void_fraction); }), R('Reactivity', function (s) { return (s.true_state.reactivity_pcm >= 0 ? '+' : '') + s.true_state.reactivity_pcm.toFixed(0) + ' pcm'; }),
            R('Xenon', function (s) { return s.true_state.xenon_pct_eq.toFixed(0) + ' %'; }),
          ] },
          { title: 'Coolant Channels', rows: [
            R('Channel Flow', function (s) { return s.instruments.channel_flow.toFixed(0) + ' %'; }), R('EPS Bypassed', function (s) { return bool(s.true_state.eps_bypassed, 'YES', 'no'); }),
            R('Emergency Core Cooling', function (s) { return bool(s.true_state.eccs_active, 'INJECTING', 'standby'); }),
          ] },
        ],
        controls: [ROD_DRIVE('control_rods'), ROD_SPEED(), AR_DRIVE(), SHUTDOWN_DRIVE('shutdown_rods'),
          { l: 'MCP / Channel Flow', num: { id: 'rbmkFlow', min: 0, max: 120, value: 100, act: 'rbmk-flow-set', setL: 'Set %' } },
          { l: 'Emergency Core Cooling (ECCS)', emergency: 1, hint: 'Injects to the fuel channels on a pressure-tube rupture / loss of coolant — makes up steam-drum level and holds a cooling-flow floor to arrest dryout.', seg: [{ l: 'On', act: 'rbmk-eccs-on', run: 1 }, { l: 'Off', act: 'rbmk-eccs-off', on: 1 }] },
          { l: 'EPS', emergency: 1, seg: [{ l: 'Active', act: 'eps-off', on: 1, run: 1 }, { l: 'Bypass', act: 'eps-on', warn: 1 }] }],
        cross: [R('Drum Level', function (s) { return s.instruments.drum_level.toFixed(0) + ' %'; }), R('Steam Press', function (s) { return dispP(s.instruments.steam_pressure); }), R('Turbine', function (s) { return pctOf(s.instruments.power_range / 100); })],
      },
      secondary: {
        sections: [
          { title: 'Steam Drum', rows: [
            R('Steam Pressure', function (s) { return dispP(s.instruments.steam_pressure); }), R('Drum Level', function (s) { return s.instruments.drum_level.toFixed(0) + ' %'; }),
          ] },
          { title: 'Turbine / Condenser', rows: [
            R('Electrical Output', function (s) { return s.instruments.mwe_output.toFixed(0) + ' MW'; }), R('Turbine RPM', function (s) { return s.instruments.turbine_rpm.toFixed(0); }),
            R('Cond. Vacuum', function (s) { return dispV(s.instruments.condenser_vacuum); }), R('Steam Dump', function (s) { return (s.control_state.steam_dump_auto ? 'auto ' : 'man ') + (s.control_state.steam_dump_pct || 0).toFixed(0) + ' %'; }),
          ] },
        ],
        controls: [
          { l: 'Feedwater', num: { id: 'rbmkFeed', min: 0, max: 100, value: 100, act: 'rbmk-feed-set', setL: 'Set %' } },
          { l: 'Turbine Load', num: { id: 'rbmkMwe', min: 0, max: 1000, value: 1000, act: 'rbmk-turbine-set', setL: 'Set MW' } },
          { l: 'Steam Dump', hint: 'Turbine bypass to the condenser — holds steam-drum pressure on a load rejection.', seg: [{ l: 'Auto', act: 'dump-auto', on: 1, run: 1 }, { l: 'Open', act: 'dump-open' }, { l: 'Closed', act: 'dump-close' }] }],
        cross: [R('Core Power', function (s) { return s.instruments.power_range.toFixed(0) + ' %'; }), R('Coolant Flow', function (s) { return s.instruments.channel_flow.toFixed(0) + ' %'; }), R('Void', function (s) { return pctOf(s.instruments.void_fraction); })],
      },
    },

    bwr: {
      slots: [
        { id: 'recirc', label: 'Recirc', group: 'nuclear' }, { id: 'rcic', label: 'RCIC', group: 'nuclear' }, { id: 'ic', label: 'IC', group: 'nuclear' }, { id: 'hpci', label: 'HPCI', group: 'nuclear' },
        { id: 'ads', label: 'ADS', group: 'nuclear' }, { id: 'lpci', label: 'LPCI', group: 'nuclear' }, { id: 'slc', label: 'SLC', group: 'nuclear' },
        { id: 'msiv', label: 'MSIV', group: 'secondary' }, { id: 'station_pwr', label: 'Stn Pwr', group: 'power' },
      ],
      state: function (s) {
        // HR1: color from INSTRUMENTS where twins exist (recirc_flow,
        // rcic_status — the failable run light, ads_open, station_blackout);
        // booleans with no twin read true_state as the only source.
        return {
          recirc: s.instruments.recirc_flow > 50 ? 'running' : (s.instruments.recirc_flow > 5 ? 'caution' : 'alarm'),
          rcic: (s.instruments.rcic_status) ? 'running' : (hasFail(s, 'rcic_failure') ? 'alarm' : 'normal'),
          ic: (s.true_state.ic_condensing) ? 'running' : (hasFail(s, 'ic_failure') ? 'alarm' : 'normal'),
          hpci: (s.true_state.hpci_running) ? 'running' : (hasFail(s, 'hpci_failure') ? 'alarm' : 'normal'),
          ads: s.instruments.ads_open ? 'running' : 'normal',
          lpci: s.true_state.lpci_running ? 'running' : 'normal',
          slc: s.true_state.slc_active ? 'running' : 'normal',
          msiv: hasFail(s, 'msiv_closure') ? 'alarm' : 'normal',
          station_pwr: s.instruments.station_blackout ? (s.true_state.battery_charge_pct > 0 ? 'caution' : 'alarm') : 'normal',
        };
      },
      diagram: [ROD_DRIVE('control_rods'), { l: 'ADS', emergency: 1, hint: 'Automatic Depressurization.', seg: [{ l: 'Trigger', act: 'trigger-ads', warn: 1 }] }, CG_MSIV()],
      primary: {
        sections: [
          { title: 'Reactor Core', rows: [
            R('Power', function (s) { return s.instruments.power_range.toFixed(1) + ' %'; }), R('Control Rods', function (s) { return bankStat(s, 'control'); }), R('Shutdown Bank', function (s) { return bankStat(s, 'shutdown'); }),
            R('Startup Rate', sur), R('Core Void', function (s) { return pctOf(s.instruments.core_void_fraction); }), R('Fuel Temp', function (s) { return dispT(s.true_state.fuel_temp_c); }),
            R('Scrammed', function (s) { return bool(s.rps_state.scrammed, 'YES', 'no'); }),
          ] },
          { title: 'Vessel', rows: [
            R('Pressure', function (s) { return dispP(s.instruments.vessel_pressure); }), R('Water Level', function (s) { return s.instruments.vessel_level.toFixed(0) + ' %'; }),
            R('Steam Flow', function (s) { return pctOf(s.instruments.steam_flow); }), R('Feedwater', function (s) { return pctOf(s.instruments.fw_flow); }),
          ] },
          { title: 'Recirculation', rows: [ R('Recirc / Core Flow', function (s) { return s.instruments.recirc_flow.toFixed(0) + ' %'; }) ] },
        ],
        controls: [ROD_DRIVE('control_rods'), ROD_SPEED(), SHUTDOWN_DRIVE('shutdown_rods'),
          { l: 'Recirc Drive', num: { id: 'bwrRecirc', min: 0, max: 48, value: 40, act: 'bwr-recirc-set', setL: 'Set %' } }],
        cross: [R('Turbine Steam', function (s) { return pctOf(s.instruments.steam_flow); }), R('Feedwater', function (s) { return pctOf(s.instruments.fw_flow); }), R('Turbine Load', function (s) { return (s.control_state.feedwater_flow_pct).toFixed(0) + ' %'; })],
      },
      secondary: {
        sections: [
          { title: 'Turbine / Condenser / Feedwater', rows: [
            R('Steam Flow', function (s) { return pctOf(s.instruments.steam_flow); }), R('Feedwater Flow', function (s) { return pctOf(s.instruments.fw_flow); }),
            R('Vessel Pressure', function (s) { return dispP(s.instruments.vessel_pressure); }),
            R('Electrical Output', function (s) { return s.instruments.mwe_output.toFixed(0) + ' MW'; }), R('Turbine RPM', function (s) { return s.instruments.turbine_rpm.toFixed(0); }),
            R('Cond. Vacuum', function (s) { return dispV(s.instruments.condenser_vacuum); }),
          ] },
          { title: 'Safety Systems', rows: [
            R('RCIC', function (s) { return bool(s.true_state.rcic_running, 'running', 'off'); }), R('Isolation Condenser', function (s) { return bool(s.true_state.ic_condensing, 'condensing', s.true_state.ic_active ? 'on' : 'off'); }), R('HPCI', function (s) { return bool(s.true_state.hpci_running, 'running', 'off'); }),
            R('ADS', function (s) { return bool(s.true_state.ads_open, 'OPEN', 'closed'); }), R('LPCI', function (s) { return bool(s.true_state.lpci_running, 'running', 'off'); }),
            R('Core Spray', function (s) { return bool(s.true_state.lpcs_running, 'running', 'off'); }), R('SLC', function (s) { return bool(s.true_state.slc_active, 'active', 'standby'); }),
            R('Battery', function (s) { return s.true_state.battery_charge_pct.toFixed(0) + ' %'; }),
          ] },
        ],
        controls: [
          { l: 'RCIC', emergency: 1, seg: [{ l: 'On', act: 'rcic-on', run: 1 }, { l: 'Off', act: 'rcic-off', on: 1 }] },
          { l: 'Isolation Condenser (IC)', emergency: 1, hint: 'Passive heat sink — condenses reactor steam and returns condensate by gravity; no AC needed (DC-powered valves). Holds the core covered on decay heat. Fukushima Unit 1 relied on one.', seg: [{ l: 'On', act: 'ic-on', run: 1 }, { l: 'Off', act: 'ic-off', on: 1 }] },
          { l: 'HPCI', emergency: 1, seg: [{ l: 'On', act: 'hpci-on', run: 1 }, { l: 'Off', act: 'hpci-off', on: 1 }] },
          { l: 'ADS', emergency: 1, seg: [{ l: 'Trigger', act: 'trigger-ads', warn: 1 }] },
          { l: 'LPCI', emergency: 1, seg: [{ l: 'Start', act: 'start-lpci', run: 1 }] },
          { l: 'Core Spray (LPCS)', emergency: 1, seg: [{ l: 'Start', act: 'start-lpcs', run: 1 }, { l: 'Stop', act: 'stop-lpcs', on: 1 }] },
          { l: 'Manual SRV', emergency: 1, seg: [{ l: 'Open', act: 'srv-open', warn: 1 }, { l: 'Close', act: 'srv-close', on: 1 }] },
          { l: 'Standby Liquid Control (SLC)', emergency: 1, seg: [{ l: 'Initiate', act: 'slc-initiate', warn: 1 }, { l: 'Stop', act: 'slc-stop', on: 1 }] },
          { l: 'Steam Dump', hint: 'Turbine bypass to the condenser (needs AC / condenser — inert in a station blackout).', seg: [{ l: 'Auto', act: 'dump-auto', on: 1, run: 1 }, { l: 'Open', act: 'dump-open' }, { l: 'Closed', act: 'dump-close' }] },
          { l: 'Turbine Load', num: { id: 'bwrMwe', min: 0, max: 1100, value: 1000, act: 'bwr-turbine-set', setL: 'Set MW' } },
          { l: 'Feedwater', num: { id: 'bwrFeed', min: 0, max: 100, value: 100, act: 'bwr-feed-set', setL: 'Set %' } }],
        cross: [R('Reactor Power', function (s) { return s.instruments.power_range.toFixed(0) + ' %'; }), R('Vessel Steam', function (s) { return pctOf(s.instruments.steam_flow); }), R('Core Void', function (s) { return pctOf(s.instruments.core_void_fraction); })],
      },
    },
  };
  function pd() { return PD[ui.plant]; }

  // ---- status bar ----
  function buildStatusBar() {
    var bar = $('statusBar'); bar.innerHTML = ''; ui.pdAck = {}; ui.pdOp = {};
    var slots = pd().slots, lastGroup = null;
    slots.forEach(function (sl) {
      if (lastGroup && sl.group !== lastGroup) bar.insertAdjacentHTML('beforeend', '<div class="bar-sep"></div>');
      lastGroup = sl.group;
      bar.insertAdjacentHTML('beforeend',
        '<div class="sys-slot" data-slot="' + sl.id + '"><span class="slot-dot"></span><span class="slot-name">' + sl.label + '</span><span class="slot-badge"></span></div>');
    });
    bar.insertAdjacentHTML('beforeend', '<span class="scram-badge" id="scramBadge">SCRAMMED</span>');
  }
  function renderStatusBar(s) {
    var states = pd().state(s);
    $('statusBar').querySelectorAll('.sys-slot').forEach(function (el) {
      var id = el.getAttribute('data-slot'), st = states[id] || 'normal';
      el.className = 'sys-slot state-' + st;
      var bt = BADGE_TEXT[id] || {}; el.querySelector('.slot-badge').textContent = bt[st] || '';
    });
    var sb = $('scramBadge'); if (sb) sb.classList.toggle('on', !!s.true_state.scrammed);
  }

  // ---- views ----
  var VIEWS = [['diagram', '⬡ Diagram'], ['primary', '⚛ Primary'], ['secondary', '♨ Secondary'], ['all', '≡ All']];
  var pdRows = {};   // view → [{el, get, subcool}]
  function buildViewSwitcher() {
    var t = $('viewTabs'); t.innerHTML = VIEWS.map(function (v) {
      return '<button class="view-btn' + (v[0] === ui.view ? ' active' : '') + '" data-view="' + v[0] + '">' + v[1] + '</button>';
    }).join('');
  }
  // A view's main content: either a plant schematic (its sensors carry the values)
  // or the parameter sections. Controls live in the shared control bar, not here.
  function buildCard(viewKey) {
    var v = pd()[viewKey], rows = [];
    if (v.diagram) { pdRows[viewKey] = rows; return v.diagram; }
    var html = '<div class="pd-sections">';
    v.sections.forEach(function (sec) {
      html += '<div class="pd-section"><h5>' + sec.title + '</h5>';
      sec.rows.forEach(function (r) { var idx = rows.length; rows.push(r); html += '<div class="pd-row' + (r.subcool ? ' subcool' : '') + '" data-pv="' + viewKey + '-' + idx + '"><span class="pk">' + r.k + '</span><span class="pv">—</span></div>'; });
      html += '</div>';
    });
    html += '</div>';
    pdRows[viewKey] = rows;
    return html;
  }
  // Controls shown in the shared control bar for the active view.
  function viewControls(v) {
    if (v === 'diagram') return pd().diagram || [];
    if (v === 'primary') return pd().primary.controls || [];
    if (v === 'secondary') return pd().secondary.controls || [];
    return [];
  }
  function populateControlBar() {
    var row = $('pdCtlRow'); if (!row) return; row.innerHTML = '';
    viewControls(ui.view).forEach(function (g) { row.appendChild(ctlGroup(g)); });
    // re-assert persisted selections on the freshly built bar (rod speed seg)
    row.querySelectorAll('[data-act^="rodspeed-"]').forEach(function (b) {
      b.classList.toggle('on', b.getAttribute('data-act') === 'rodspeed-' + ui.rodSpeed);
    });
  }
  function buildViews() {
    var area = $('viewArea'); pdRows = {};
    // Diagram view placeholder (RBMK/BWR keep the legacy plant display until
    // their own board specs exist; the PWR mounts ui/diagram/board/pwr_board.js)
    var diagHtml =
      '<div class="view-placeholder"><span>Plant diagram — SVG in development</span><span class="placeholder-sub">Energy flow: Reactor → ' + (ui.plant === 'bwr' ? 'Vessel → Turbine' : 'Drums → Turbine') + '</span></div>';
    var html = '';
    html += '<div class="pdview' + (ui.view === 'diagram' ? ' on' : '') + '" data-pdview="diagram">' + diagHtml + '</div>';
    html += '<div class="pdview' + (ui.view === 'primary' ? ' on' : '') + '" data-pdview="primary">' + buildCard('primary') + '</div>';
    html += '<div class="pdview' + (ui.view === 'secondary' ? ' on' : '') + '" data-pdview="secondary">' + buildCard('secondary') + '</div>';
    html += '<div class="pdview' + (ui.view === 'all' ? ' on' : '') + '" data-pdview="all">' +
      '<div class="pd-all-head"><div class="seg" id="pdOverlaySeg"><button class="on" data-overlay="instruments">Instruments</button><button data-overlay="true">True</button><button data-overlay="both">Both</button></div></div>' +
      '<div class="pd-all-grid" id="pdAllGrid"></div></div>';
    html += '<div class="ff-badge" style="display:none" id="ffBadge">⚡ 600×</div>';
    area.innerHTML = html;
    buildPdAll();
    populateControlBar();
    syncSeg('[data-overlay]', ui.overlay, 'overlay');   // All-view overlay seg reflects ui.overlay after a rebuild
  }
  // The All view mirrors the classic numeric grid.
  function buildPdAll() {
    var grid = $('pdAllGrid'); grid.innerHTML = '';
    prof().numeric.forEach(function (col, ci) {
      var c = document.createElement('div'); c.className = 'num-col';
      var html = '<h4>' + col.title + '</h4>';
      col.rows.forEach(function (r, ri) { html += '<div class="num-line" data-pdnum="' + ci + '-' + ri + '"><span class="nk">' + r.k + '</span><span class="nv" data-nv>—</span></div>'; });
      c.innerHTML = html; grid.appendChild(c);
    });
  }

  function renderPdRows(viewKey, s) {
    var rows = pdRows[viewKey]; if (!rows) return;
    rows.forEach(function (r, idx) {
      var el = document.querySelector('[data-pv="' + viewKey + '-' + idx + '"]'); if (!el) return;
      var valEl = el.querySelector('.pv');
      if (r.subcool) { renderSubcool(valEl, r.get(s)); return; }
      var v = r.get(s), cls = '';
      if (v && v.dim != null) { valEl.className = 'pv'; valEl.innerHTML = '<span class="dim-info">' + v.dim + '</span>'; return; }
      if (v && v.cls !== undefined) { valEl.textContent = v.t; cls = v.cls; }       // explicit severity
      else if (v && v.b !== undefined) { valEl.textContent = v.t; cls = boolClass(v.t); }
      else valEl.textContent = v;
      valEl.className = 'pv ' + cls;
    });
  }
  // Subcooling special treatment: bigger text, warn<22°C, alarm<11°C, SATURATED ≤0.
  function renderSubcool(el, c) {
    var st = c <= 0 ? 'alarm' : c < 11.1 ? 'alarm' : c < 22.2 ? 'warn' : '';
    var txt = dispTd(c) + (c <= 0 ? '<span class="sat-badge">SATURATED</span>' : '');
    el.className = 'pv ' + st; el.innerHTML = txt;
  }

  function renderPdAll(s) {
    var showInst = ui.overlay === 'instruments' || ui.overlay === 'both', showTruth = ui.overlay === 'true' || ui.overlay === 'both';
    prof().numeric.forEach(function (col, ci) {
      col.rows.forEach(function (r, ri) {
        var line = document.querySelector('[data-pdnum="' + ci + '-' + ri + '"]'); if (!line) return;
        var nv = line.querySelector('[data-nv]');
        var iv = r.inst ? r.inst(s) : null, tv = r.truth ? r.truth(s) : null, parts = [], cls = '';
        if (iv != null && showInst) { if (iv.b !== undefined) { parts.push(iv.t); cls = boolClass(iv.t); } else parts.push(iv); }
        if (tv != null && (showTruth || (iv == null && showInst))) {
          var ts = tv.b !== undefined ? tv.t : tv;
          if (iv == null) { parts = [ts]; if (tv.b !== undefined) cls = boolClass(tv.t); } else parts.push('<span class="true-tag">true ' + ts + '</span>');
        }
        if (iv == null && tv == null) parts = ['—'];
        if (iv == null && tv != null && !showTruth) parts = ['<span class="hidden-true">— overlay —</span>'];
        nv.innerHTML = parts.join(' '); nv.className = 'nv ' + cls;
      });
    });
  }

  function renderPlantDisplay(s) {
    // Cross-plant transition guard: a ?scenario= deep link (or any scenario
    // that switches the plant) can broadcast the NEW plant's snapshot before
    // ui.plant catches up — never feed a foreign snapshot to a display.
    var snapPlant = uiPlantOf(s && s.metadata && s.metadata.plant_id);
    if (snapPlant && snapPlant !== ui.plant) return;
    if (ui.plant === 'pwr') { RD.PwrBoard.render(s); return; }   // one learning-board stage — no views
    renderStatusBar(s);
    if (ui.view === 'primary' || ui.view === 'secondary') renderPdRows(ui.view, s);
    if (ui.view === 'all') renderPdAll(s);
    // pd scram button mirrors the reactor state
    var ps = $('pdScram');
    if (ps) { if (s.true_state.scrammed) { ps.classList.add('fired'); ps.classList.remove('armed'); ps.textContent = 'SCRAMMED'; } else if (!ps.classList.contains('armed')) { ps.classList.remove('fired'); ps.textContent = prof().scramShort; } }
  }

  function setView(v) {
    ui.view = v;
    $('viewTabs').querySelectorAll('.view-btn').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-view') === v); });
    $('viewArea').querySelectorAll('.pdview').forEach(function (p) { p.classList.toggle('on', p.getAttribute('data-pdview') === v); });
    populateControlBar();   // shared bar shows the active view's controls
    if (latest) renderPlantDisplay(latest);
  }

  // PWR: single full-plant synoptic (Blueprint/new_diagram_controls.md) replaces
  // the 4-view plant display. RBMK/BWR keep the legacy display until their own
  // diagram specs exist.
  // The strip chart + alarms (.bottom-row) sit UNDER the diagram, inside .plant-area,
  // for every plant — which is where the static markup already puts them, so this is
  // now just a guard that keeps them there.
  //
  // They used to be reparented out to a middle grid column for PWR (diagram |
  // chart+alarms | sim panel). The V2 board reclaimed that space: it carries its own
  // vital-parameter tile strip across the top, so the middle column was competing with
  // the diagram for width while duplicating what the tiles already showed. Two columns
  // (diagram over chart+alarms | sim panel) gives the board the room it needs and puts
  // the trend directly beneath the plant it is trending. Idempotent.
  function positionBottomRow() {
    var plant = document.querySelector('.plant-area');
    var bottom = document.querySelector('.bottom-row');
    if (!plant || !bottom) return;
    if (bottom.parentNode !== plant) plant.appendChild(bottom);
  }

  function buildPlantDisplay() {
    var syn = ui.plant === 'pwr';
    document.querySelector('.app').classList.toggle('pwr-synoptic', syn);
    positionBottomRow(syn);
    if (!syn) {
      if (RD.PwrBoard && RD.PwrBoard.isMounted()) RD.PwrBoard.unmount();
    }
    if (syn) {
      $('statusBar').innerHTML = ''; $('viewTabs').innerHTML = ''; $('pdCtlRow').innerHTML = '';
      RD.PwrBoard.mount($('viewArea'), {
        cmd: cmd, conv: conv, unit: unit,
        dispP: dispP, dispT: dispT, dispTd: dispTd, dispV: dispV,
        // The board's display-unit layer reads this and nothing else (#238). It is an
        // ACCESSOR, not a value: the board is mounted once and re-rendered thereafter, so a
        // captured 'US' would freeze the board in whichever mode it was mounted in. The
        // conv/unit/disp* helpers above have been passed since the board was built and are
        // still unused by it — the board converts through its own families, which know about
        // flow and gpm and these do not.
        units: function () { return ui.units; },
        mode: function () { return ui.diagMode; },
        overlay: function () { return ui.physOverlay; },
        // THE RUNNING PLANT'S PROTECTION CONFIG (#556), same accessor shape and same reason as
        // `units` above — the board is mounted once and the plant can change under it, so a
        // captured object would freeze one plant's setpoints into another plant's board. It is
        // `service.layer.config`, which IS `engine.getProtectionConfig()` (simulation_service
        // builds the kernel from it). The board captured RD.PWR_CONTROL.protection at script
        // load instead and drew PWR2's pressurizer-level alarm at the retired plant's 25 %
        // while the annunciator fired at PWR2's own 17 %.
        protection: function () { return service.layer && service.layer.config; },
        // #237 (owner): the paused veil was clickable to resume. The veil was removed
        // 2026-08-11; this hook is kept because the board API still declares it. Route
        // through the play button so its ▶/⏸ state stays the single source of truth.
        resume: function () { if (!service.running) $('playBtn').click(); },
        // Quick tour from the pause overlay (newcomer path).
        openTour: function () { openTour(0); },
      });
      return;
    }
    buildStatusBar(); buildViewSwitcher(); buildViews();
  }

  // ============================================================ init
  function init() {
    // Release version by the logo (site/release.js). Stays blank if the file is
    // missing rather than printing a placeholder that could go stale unnoticed.
    if ($('logoVer')) $('logoVer').textContent = window.RD_RELEASE || '';
    ui.series = Object.assign({}, PROFILES.pwr.defaultSeries);
    ui.seriesSide = {};                    // sides follow the selections they refine (#454)
    service = new RD.SimulationService({ seed: 0x1234 });
    // DEV HOOK (?dev=1) — hands the harness the live service, nothing else. Exists for
    // verify_e2e_ui's #520 held-dialog fixture (#524, 2026-08-31): the engine no longer
    // reaches `beyond_model` on any menu-injectable casualty inside a testable window (the
    // extended property envelope now CONTAINS the rides that used to latch), so the fixture
    // latches the flag directly — the same manual-latch adjudication run_pwr2_loca's hold
    // section made. A closure getter so it always reflects the current service.
    if (/[?&]dev=1/.test(location.search || '')) {
      // tripCauseLabel/TRIP_CAUSE (#713 pass 3): the board COMPOSES the reactor-trip tile as
      // `label + ' — ' + tripCauseLabel(reason)` (below, ~line 3075) — a string that exists
      // nowhere in RD.PWR_PROTECTION.alarms, so a check that sweeps only that registry can
      // never generate it and was catching a real CI overflow by accident (a different
      // registry label happened to share its widest WORD). Exposing the real map, rather than
      // a hand-copy in the test file, is the point — a copy goes stale the day this map gets
      // a new cause and the test does not.
      RD.__dev = {
        service: function () { return service; },
        holds: function () { return Object.keys(pauseWhy); },   // the named clock holds standing now (verify_ckl_focus: a beat is cancelled, not waited out)
        tripCauseLabel: tripCauseLabel,
        tripCauses: function () { return TRIP_CAUSE; },
        /* The finished card's chain handoff, as the renderer calls it — see nextLegFor.
         * `verify_flags_ui` drives it on both channels; exposing the real function rather
         * than a copy is the point, the same reason tripCauses() hands over the real map. */
        nextLegFor: nextLegFor,
        /* #816 — the Main Menu's Start-here decision and the autosave, as the menu calls them,
         * so verify_flags_ui / verify_e2e_ui can drive them on both channels without a 30 s wait. */
        menuCategories: menuCategories,
        menuNextLegId: menuNextLegId,
        legName: function (id) { return legName(ui.engineKey, { id: id, title: id }); },
        autosave: autosave,
        buildCsv: buildCsv,
        cmd: cmd,   /* #818 — a PLAYER command (service.handleCommand directly would skip the untouched-boot clear) */
        readAutosave: readAutosave,
        /* #670 redesign — the walkthrough chart preset as the chart holds it, and the synoptic mode the
         * live pair keys its Hard Rule 1 gate on; verify_quickwins_ui reads and drives them. */
        chart: function () { return { series: Object.keys(ui.series).filter(function (k) { return ui.series[k]; }).sort(), window: ui.window, windowAuto: ui.windowAuto, record: CHART_RECORD_SEC,
          lit: (function () { var b = document.querySelector('#graphWindow [data-win].on'); return b ? +b.getAttribute('data-win') : null; })() }; },   // the ladder rung the player reads as the width
        setDiagMode: function (m) { ui.diagMode = m; },
      };
    }
    // Fine strip-chart sampling. The service calls this on a fixed SIM-time interval inside
    // its step loop, so the chart sees the plant between broadcasts and its resolution stops
    // depending on time acceleration. It returns the same shape `chartSample` produces for
    // the broadcast row, so the two interleave in chartBuf with no special case downstream.
    // Registered here rather than on demand because the cost is already bounded service-side
    // (CHART_FINE_MAX per broadcast) and a sampler that comes and goes would leave gaps in
    // the history whenever the chart tab was closed.
    if (service.setFineSampler) {
      service.setFineSampler(function (ins, truth, ctl, sps) { return chartSample(ins, truth, ctl, sps); });
    }
    /* PACING (#625): the control room opts into the per-broadcast step budget and the WARP
     * tier; every headless runner keeps the full-count, PLAY-only service it always had.
     * 40 ms of a 100 ms broadcast leaves the rest for the DOM pass — without it a 600x request
     * blocked the main thread 350 ms per broadcast (measured) and the page froze.
     *
     * WARP GETS 70 (#631). The 60 ms held back is for input and paint, and PLAY needs it: a
     * transient at 1x..60x is exactly when the player is clicking. WARP is the opposite case
     * by construction — it runs only on a quiet plant and drops to 60x the moment one moves
     * (#625) — so that headroom is mostly idle there while the physics is the only work, and
     * holding it back capped the top rungs on every machine (the owner's read 800x).
     * MEASURED here, 20 s wall at a requested 3600x: hot full power 671x -> 931x, cold
     * shutdown 765x -> 1,082x. The DOM pass measures 8 ms p50 on a board with nothing to
     * animate, so 30 ms is ample; a real mouse click on the 60x rung reaches the snapshot in
     * 97.7 ms median at 70 against 115.4 at 40 — no input cost, because the wait is for the
     * next broadcast and not for the step loop. See `_budgetForTier` for why the gain is
     * +39 % and not the +75 % the ratio implies (the timer reschedules AFTER the tick). */
    if (service.configurePacing) service.configurePacing({ stepBudgetMs: 40, warpStepBudgetMs: 70, warp: true });
    service.subscribe(render);
    service.subscribe(diagTick);
    // renderAutomate and inspectLiveTick are called from renderNow instead, so every DOM
    // write for one broadcast happens inside the same rAF frame. Subscribing them here put
    // them on the broadcast's setTimeout, off the paint cycle — see renderNow.
    if (RD.OneOverM) { RD.OneOverM.init({ getSnap: autoSnap, cmd: cmd }); service.subscribe(RD.OneOverM.tick); }
    bindUI(); bindCommands(); bindAutomate();
    // optional ?engine= override (dev convenience / sharing)
    var em = /[?&]engine=(pwr2|pwr|rbmk_pre|rbmk_post|bwr)/.exec(location.search || '');   /* pwr2 BEFORE pwr — alternation takes the first match */
    /* PWR2 IS THE DEFAULT since 2026-08-26. Every site link still carries ?engine=pwr2
       explicitly — a bare shell.html is a path no visitor takes, which is the trap
       test/verify_e2e_ui.js:26 records — so this default is what a hand-typed url and the
       offline single-file build get. */
    var startKey = em ? em[1] : 'pwr2';
    /* An override naming an engine whose constructor is absent falls back to the shipped plant
       instead of booting a plantless page: the RBMK/BWR scripts left the shell at #514, and
       ?engine=pwr named the engine deleted on 2026-12-11. */
    if (!ctorPresent(startKey)) startKey = 'pwr2';
    var startEng = ENGINES[startKey];
    ui.engineKey = startKey; ui.plant = startEng.plant; ui.initState = startEng.init;
    // optional ?init=<state> override (dev convenience) — one of the ENGINE's presets. The
    // engine's own initStates override (pwr2: its ICS registry — five presets since #524)
    // wins over the plant profile's list, matching the Free Play picker — validating
    // against prof() alone let ?engine=pwr2&init=cold_shutdown pass and then be silently
    // ignored back when the engine refused that name (#502).
    var initm = /[?&]init=([a-z0-9_]+)/.exec(location.search || '');
    var initList = allStarts(startEng);
    if (initm && initList.some(function (s) { return s[0] === initm[1]; })) ui.initState = initm[1];
    ui.series = Object.assign({}, prof().defaultSeries);
    ui.seriesSide = {};                    // sides follow the selections they refine (#454)
    buildSeriesIndex();   // must precede the first chartSample — see rebuildPlantUI
    syncUnitsScope();
    buildGauges(); buildIndications(); buildPhysics();
    buildPlantDisplay();
    service.selectPlant(engId(startKey), ui.initState, startEng.dv);   // initial snapshot → render (defaults engaged in-stack)
    rebaseAutosave();   // #816 review: boot skips rebuildPlantUI, so without this the boot plant never autosaved
    bootUntouched = true; bootWrote = false;
    diagReset('init', { engine_key: startKey, initial_state: ui.initState });
    buildFailures();
    buildAutomate();
    // optional ?manual[=section] deep-link — opens the Operator's Manual on load
    var mm = /[?&]manual(?:=([a-z]+))?/.exec(location.search || '');
    if (mm) { if (mm[1]) ui.manualSection = mm[1]; openManual(); }
    // optional ?view= deep-link (diagram | primary | secondary | all — legacy plants only)
    var vm = /[?&]view=(diagram|primary|secondary|all)/.exec(location.search || '');
    if (vm && ui.plant !== 'pwr') setView(vm[1]);
    // dev conveniences for the synoptic (screenshots / acceptance checks):
    // ?mode=realistic|learning  ?phys=1  ?inject=id,id  ?ff=<sim seconds>  ?run=1
    var dm = /[?&]mode=(realistic|learning|education)/.exec(location.search || '');
    if (dm) { ui.diagMode = dm[1] === 'realistic' ? 'realistic' : 'learning'; }
    if (/[?&]phys=1/.test(location.search || '') && ui.diagMode !== 'realistic') ui.physOverlay = true;
    var im = /[?&]inject=([a-z0-9_,]+)/.exec(location.search || '');
    if (im) im[1].split(',').forEach(function (id) { service.handleCommand({ action: 'inject_failure', failure_id: id, severity: 1 }); });
    var ffm = /[?&]ff=(\d+)/.exec(location.search || '');
    if (ffm) {
      var secs = Math.min(7200, +ffm[1]);
      service.handleCommand({ action: 'set_speed', value: 60 });
      service.advanceCycles(Math.ceil(secs / (60 * service.broadcastMs / 1000)));
      service.handleCommand({ action: 'set_speed', value: 1 });
    }
    if (im || ffm) { latest = service.assembleSnapshot(); render(latest); }
    // optional ?tab= deep-link — opens a Tools-Block tab (dev/screenshot convenience).
    // ?tab=training (the retired tab) opens the Plant & Mission window instead.
    // `physics` and `operate` were MISSING from this list — the deep link silently did
    // nothing for two of the five tabs, which matters because a pane that is not on screen
    // does not render at all (paneVisible), so `?tab=physics` opened a tab that stayed
    // blank and looked like a broken panel rather than a broken link. `sim` stays as the
    // legacy alias for `operate`.
    var loadMenuMode = null;   // the Main Menu category the on-load open lands on (#818)
    var tbm = /[?&]tab=(failures|graph|indications|physics|checklists|walkthroughs|operate|sim|settings|training)/.exec(location.search || '');
    if (tbm) {
      // Three of these no longer name a TAB (#439) and route to what replaced them:
      // `training` and `operate`/`sim` to the Plant & Mission window, `settings` to the
      // Settings modal. They stay accepted because they are pasted into issues and
      // screenshots — a dead deep link is a broken bug report, not a tidy-up.
      var a = tbm[1];
      if (a === 'training' || a === 'operate' || a === 'sim') openMissionSelect();
      // the Walkthroughs tab is gone (#818): its old links open the list where it lives now
      // the on-load open below would reset a category opened here, so it carries it instead
      else if (a === 'checklists' || a === 'walkthroughs') loadMenuMode = 'walkthroughs';
      else if (a === 'settings') openModal('settingsOverlay');
      else {
        var tabId = a === 'graph' ? 'indications' : a;      // `graph` is the old Indications
        var tbtn = document.querySelector('#tabbar [data-tab="' + tabId + '"]');
        if (tbtn) tbtn.click();
      }
    }
    // optional ?missions=1 deep-link — opens the Plant & Mission window
    // (?mmode=free|campaign|scenarios|walkthroughs picks the mode — dev/screenshots)
    if (urlMenuMode()) msel.mode = urlMenuMode();
    if (/[?&]missions=1/.test(location.search || '')) openMissionSelect();
    // optional ?help=1 deep-link — opens the help guide (dev/screenshots)
    if (/[?&]help=1/.test(location.search || '')) $('helpOverlay').hidden = false;
    // optional ?auto=<id,id|all> deep-link — engages automation channels (dev convenience)
    var am = /[?&]auto=([a-z_,]+|all)/.exec(location.search || '');
    if (am) {
      if (am[1] === 'all') service.handleCommand({ action: 'set_auto_channel', channel_id: 'all', engaged: true });
      else am[1].split(',').forEach(function (id) { service.handleCommand({ action: 'set_auto_channel', channel_id: id, engaged: true }); });
      renderAutomate(service.assembleSnapshot());
    }
    if (/[?&]run=1/.test(location.search || '')) resumeSim();
    // optional ?follow=<procId> deep-link — loads a procedure into the Instructor block
    var fm = /[?&]follow=([a-z0-9_]+)/.exec(location.search || '');
    if (fm) followProcedure(fm[1]);
    refreshMissionSelect();
    // optional ?scenario=<id> deep-link — starts an M6 scenario directly
    var scm = /[?&]scenario=([a-z0-9_]+)/.exec(location.search || '');
    if (scm && RD.SCENARIOS && RD.SCENARIOS[scm[1]]) { startScenario(scm[1]); refreshMissionSelect(); }
    // Free-play Instructor idle coaching (Help / Checklists / tour pointers).
    showIdleInstructor();
    applyCoachMarks();
    restorePanelState();       // the player's own arrangement of the right column (#439)
    // The selection screen (#443) — but NOT when the URL already made the choice.
    // Every dev deep-link and both browser gates arrive with one of these, and a
    // screen asking "which plant?" over a link that named the plant is a wall, not
    // a front door.
    /* THE PLANT & MISSION WINDOW OPENS ON EVERY LOAD, UNCONDITIONALLY *(OWNER DIRECTIVE,
     * 2026-08-11: "The plant and mission menu should be up when the sim page is loaded.";
     * narrowed the same day after it did not appear: "It should show up every time the sim
     * is loaded it should not keep from loading if the player has sent before. It should
     * always the the first thing someone sees when loading the sim.")*.
     *
     * THE DEEP-LINK BYPASS THAT USED TO GUARD THIS IS WHY IT NEVER FIRED FOR ANYONE. The
     * list included `engine=`, and index.html links the simulator as
     * `ui/shell.html?engine=pwr` — from BOTH entry points — so every visitor arriving the
     * normal way matched the bypass and never saw the window. My check for it passed
     * because it loaded a bare `ui/shell.html`, a URL only a developer types. A test that
     * reaches the feature by a path no user takes cannot see a defect that lives on the
     * path they all take.
     *
     * There is now no bypass at all, which is what "always" means. Anything automated —
     * a gate, a dev deep link — dismisses the window rather than being exempted from it,
     * so the thing under test is the thing players get. */
    openMissionSelect(loadMenuMode);
    missionTipArmed = true;            // the NEXT close is the one that needs the pointer
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
