/* pwr_board_wiring.js — RD.PwrBoardDriver: the sim-specific half of the PWR board.
 *
 * Maps every named diagram item (from pwr_board_data.js) to an engine command and
 * every indication to a snapshot instrument. The renderer (pwr_board.js) calls into
 * this driver for all behavior — it holds no plant knowledge itself.
 *
 * Command + snapshot contract is documented in WIRING_REFERENCE.md (dumped from a live
 * hot_full_power snapshot). Items are keyed by their stable `id`.
 *
 * The board is authored in US customary units (psi / °F / gpm); the engine is SI, so
 * indication values convert on the way out. Controls that the engine has no field for
 * (boron target-seeking, condensate pump) are handled here as operator automation or
 * flagged in WIRING_REFERENCE.md §GAPS.
 */
(function () {
  'use strict';
  var RD = window.RD = window.RD || {};

  // ---- unit conversions ----
  function C2F(c) { return c * 9 / 5 + 32; }
  function F2C(f) { return (f - 32) * 5 / 9; }
  function Cd2F(c) { return c * 9 / 5; }
  function Fd2C(f) { return f * 5 / 9; }
  function MPa2psi(p) { return p * 145.038; }
  function psi2MPa(p) { return p / 145.038; }
  function kPa2inHg(k) { return k * 0.2953; }
  function inHg2kPa(i) { return i / 0.2953; }
  // 1 US gal/min = 0.2271247 m³/h. The gpm scales below are AUTHORED display flavour, not a
  // derived physical flow (Manuals/12 §646), so this is a scale factor on a scale factor —
  // which is exactly why the flow family's BASE unit is gpm and not an SI quantity.
  function gpm2m3h(g) { return g * 0.2271247; }
  function m3h2gpm(q) { return q / 0.2271247; }
  function sameUnit(v) { return v; }
  // The plant's own saturation curve (#917), held at its floor: a gauge can read 0 in a cold generator.
  function satTempC(pMPa) { var W = RD.pwr2.water; return W.T_sat(Math.max(W.LIMITS.P_MIN, pMPa || 0)); }
  // Feedwater temperature proxy (no direct instrument): the final-feedwater temperature is
  // set by the FW-heater train, which is heated by turbine extraction steam — so it scales
  // with LOAD, from condensate (~40 °C, no load) to ~220 °C at full power. Tying it to steam
  // pressure instead read hot even at hot standby (feed pump off, feedwater actually cold).
  function fwTemp(s) { return 40 + 1.8 * clamp((cutaway() ? DR(s) : s.instruments || {}).power_range || 0, 0, 100); }
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  // Condenser hotwell / condensate temperature — cold (condensing under vacuum), rising
  // modestly with load (higher backpressure). Shared by the condenser and the condensate pipes.
  function condTemp(s) { return 33 + 0.12 * ((cutaway() ? DR(s) : s.instruments || {}).power_range || 0); }
  // RWST / SIT injection temperature — the engine's own constant, so a board pipe and the
  // quench term in pwr_thermal.stepCoolant cannot drift apart (#357). Also stands in for the
  // volume control tank and the condensate storage tank, which this plant does not model.
  function ECCS_T() { return _EM.eccs_temp_c != null ? _EM.eccs_temp_c : 40; }
  function r0(v) { return Math.round(v); }
  function r1(v) { return (Math.round(v * 10) / 10); }

  // #408 wave 1: ONE declared volume, ONE conversion. The plant's RCS is the
  // declared ~7,500 gal (1,000 ft3 at 300 MWt, sourced fleet ratio), so every
  // RCS-side gpm display is now LITERAL: gpm = frac/s x 7,500 gal x 60 s/min.
  // The old per-family full-scales (600/1000/1000) were display flavour over a
  // currency no single volume could make true — the config identity block used
  // to have to disclaim exactly that.
  var GPM_RCS_PER_FRAC = 450000;
  var GPM_AFW = 640, GPM_FEED_PER_PCT = 10;   // SECONDARY side — its own ledger, untouched by the re-clock
  var GPM_FEED = 1000;   // full-rated feed flow, for the measured fw_flow indication (normalized 0-1)
  var _CFG = (typeof RD !== 'undefined' && RD.PWR_CONFIG) || {};
  var _RX = _CFG.reactivity || {}, _PZ = _CFG.pressurizer || {}, _ID = _CFG.identity || {};
  var _PZ2 = _CFG.pressurizer2 || {};   /* the v2 vessel block — heater ELEVATION lives here */
  var _SG = _CFG.steam_generator || {}, _EM = _CFG.emergency || {}, _TB = _CFG.turbine || {};
  var GPM_CHARGING = 450000, GPM_LETDOWN = 450000;   // = GPM_RCS_PER_FRAC (literals: run_manual_units parses these statically)
  // ECCS full-scale = the RATED combined injection in gpm, the plant's own nameplate (pwr2_eccs ratedGpm, 355), the same
  // number `hpi_flow` is normalized on. The retired plant's config gave 324 here and the board read 9 % low (2026-12-27);
  // it stays only for a page that loads no PWR2 engine.
  var _ECCS2 = (typeof RD !== 'undefined' && RD.pwr2 && RD.pwr2.eccs) || null;
  var GPM_HPI = _ECCS2 ? _ECCS2.ratedGpm() : Math.round(((_EM.hpi_flow_max || 2.0e-4) +
    (_EM.lpi_flow_max || 1.0) * (_EM.lpi_inventory_gain || 5.2e-4)) * GPM_RCS_PER_FRAC);
  var CHARGING_MAX_GPM = GPM_CHARGING * (_RX.charging_max || 60 / 450000);

  // ================================================== display-unit layer (#238)
  // The board used to render US customary at every readout, which is why the Settings SI
  // toggle was DISABLED while the PWR was active (#237): a global SI selection put SI chart
  // chips beside US board readouts, the one indefensible state. This is the layer that
  // closes it — ONE conversion point, keyed off the app's units mode, feeding every readout,
  // every setpoint box (value, bounds, ▲▼ step, decimals, range hint) and every tile band.
  //
  // A family declares, per mode: the conversion FROM the family's base unit, its inverse,
  // the unit string, display decimals, ▲▼ step, and `q` — the band-edge quantisation (see
  // qz(), which exists to stop the tile strip flickering at the render rate).
  //
  // BASE UNIT IS NOT ALWAYS SI. Pressure/temperature carry the engine's SI, but `flow`'s
  // base is GPM, because the gpm figures are an authored display scale over normalized
  // engine internals rather than a modelled flow (Manuals/12 §646). US is therefore the
  // identity on that family and SI is the converted one — the opposite of the others, and
  // deliberate: it keeps GPM_HPI and friends meaning exactly what they always meant.
  //
  // US MODE IS UNCHANGED BY CONSTRUCTION. Every US entry reproduces the arithmetic and the
  // rounding that was inline before, and the unit STRING in US mode comes from the authored
  // item (`item.unit`), never from this table — so the board's three authored spelling
  // quirks (`F` not `°F`, `GPM` uppercase on two items) survive — the accumulator's `psig` is
  // gone (#818: it labelled an ABSOLUTE 4.585 MPa as gauge; DOC_PATCHES now spells it `psi`)
  // untouched, and switching SI→US restores them rather than leaving this table's guess.
  // `u.US` below is documentation and the fallback for a caller with no authored string.
  //
  // SI flow is m³/h — the SI volumetric flow unit a real plant display carries
  // (OWNER RULING, 2026-08-01: selected "m³/h" from three options put to him — m³/h, L/min
  // and kg/s. A selection, not verbatim words, and recorded that way deliberately.)
  var UNIT_FAMILIES = {
    press: { US: { to: MPa2psi,  from: psi2MPa,  u: 'psi',  d: 0, step: 1,    q: 1    },
             SI: { to: sameUnit, from: sameUnit, u: 'MPa',  d: 2, step: 0.01, q: 0.01 } },
    // Absolute temperature. C2F carries the 32° offset...
    temp:  { US: { to: C2F,      from: F2C,      u: 'F',    d: 0, step: 1,    q: 1    },
             SI: { to: sameUnit, from: sameUnit, u: 'C',    d: 0, step: 1,    q: 0.5  } },
    // ...and a temperature DIFFERENCE must not (subcooling margin, leg ΔT). 41 °C of
    // subcooling is 73.8 °F, not 105.8 — and the wrong one reads as a HEALTHIER margin
    // than the plant has, which is the trap `run_manual_units` exists to catch in prose.
    tempd: { US: { to: Cd2F,     from: Fd2C,     u: 'F',    d: 0, step: 1,    q: 1    },
             SI: { to: sameUnit, from: sameUnit, u: 'C',    d: 0, step: 1,    q: 0.5  } },
    vac:   { US: { to: kPa2inHg, from: inHg2kPa, u: 'inHg', d: 0, step: 1,    q: 1    },
             SI: { to: sameUnit, from: sameUnit, u: 'kPa',  d: 0, step: 1,    q: 1    } },
    flow:  { US: { to: sameUnit, from: sameUnit, u: 'gpm',  d: 0, step: 1,    q: 1    },
             SI: { to: gpm2m3h,  from: m3h2gpm,  u: 'm³/h', d: 0, step: 1,    q: 1    } }
  };
  // The active display mode. Comes from the app (ctx.units), which owns the Settings
  // toggle; anything mounting the board without one — the board_check harness, a test
  // stub — gets US, the authored board. (`ctxRef` is declared below this block; that is
  // safe because U() is only ever CALLED from a render, long after onMount assigns it —
  // the same hoisting shape tile() documents for TILE_BANDS.)
  function U() {
    var m = (ctxRef && typeof ctxRef.units === 'function') ? ctxRef.units() : null;
    return m === 'SI' ? 'SI' : 'US';
  }
  function fam(name) { var f = UNIT_FAMILIES[name]; return f ? f[U()] : null; }
  // Round to `d` display decimals. At d = 0 this is String(Math.round(v)) and NOT
  // toFixed(0): they disagree on small negatives — Math.round(-0.18) is -0 and prints
  // "0", while (-0.18).toFixed(0) prints "-0". Leg ΔT genuinely sits there on a cold
  // plant, so the cheap-looking swap would have changed a US readout.
  function fmtNum(v, d) {
    if (v == null || !isFinite(v)) return null;
    return d > 0 ? v.toFixed(d) : String(Math.round(v));
  }
  // Format a base-unit value for display, in the active mode's unit and resolution.
  function fmtFam(name, v) {
    var m = fam(name);
    if (!m || v == null || !isFinite(v)) return null;
    return fmtNum(m.to(v), m.d);
  }
  // Shortest exact rendering of a display value, for prose (range hints, popover captions)
  // where a fixed decimal count would read as "0.0-13.6" or "1800.00 psi".
  function trimNum(v) {
    if (v == null || !isFinite(v)) return '';
    return String(Math.round(v * 1000) / 1000);
  }
  function dP(mpa) { return fmtFam('press', mpa); }          // pressure, MPa in
  function dT(c)   { return fmtFam('temp', c); }             // absolute temperature, °C in
  function dTd(c)  { return fmtFam('tempd', c); }            // temperature DIFFERENCE, °C in
  function dV(kpa) { return fmtFam('vac', kpa); }            // condenser vacuum, kPa in
  function dQ(gpm) { return fmtFam('flow', gpm); }           // flow, gpm in
  // The unit string for a family in the active mode. In US the AUTHORED string wins, so
  // this can never overwrite the board's own spelling — and switching back restores it.
  /* `F`, `C`, `F/hr`, `C/hr` -> with the degree sign; every other unit (%, psi, gpm, ...) untouched. */
  function degU(u) { return (typeof u === 'string' && /^[FC](\/hr)?$/.test(u)) ? '°' + u : u; }
  function uStr(name, authored) {
    var f = UNIT_FAMILIES[name];
    if (!f) return authored == null ? '' : authored;
    if (U() === 'SI') return degU(f.SI.u);
    return degU(authored == null ? f.US.u : authored);
  }

  // Which family each converting indication belongs to. Items absent from this map are
  // unit-neutral (%, ppm, MW, rpm, cps, DPM, pcm, A, rod steps) and never convert.
  var VALUE_UNIT = {
    ims3w1cb6jc: 'flow',  ims3w1lj7n6: 'press',  imrmstovyli: 'flow',  imrmsu1bl4r: 'press',
    imsgti1p0rm: 'flow',  imsgti0gnpf: 'flow',   ims5gq44zgr: 'temp',  imro6qpci2d: 'tempd',
    imrppyp0wfo: 'press', imrqzuhzre3: 'vac',    ims3xp168iy: 'vac',   imrr1gwi93j: 'press',
    imrr4fnxhlc: 'temp',   imrr4g29a7c: 'temp',  imrsgch20pv: 'temp',
    imrsgkz4lq0: 'flow',  ims31ngjkf8: 'flow',   ims3wm0d0bu: 'flow',
    bdSgPress: 'press',
    imsgt98wjjc: 'temp',  /* SG sat temp */
    bdPrtPress: 'press'   /* relief tank pressure, GAUGE — its formatter names 'psig' itself (a gauge, not the board's absolute 'psi') */
  };

  // Editable-input valid ranges [min, max], in each box's family BASE unit — converted to
  // the active display unit by boundsFor(). The renderer clamps every setpoint box to these
  // and auto-corrects an out-of-range entry to the nearest bound (both min and max).
  // Sourced from the engine limits so a retune keeps the UI honest.
  /* the RATE box's bounds — the engine's own when loaded (pwr2_shell LOAD_RATE), else the same numbers */
  var _LR = (window.RD && RD.pwr2 && RD.pwr2.shell && RD.pwr2.shell.LOAD_RATE) || { min: 1, max: 200, def: 2 };
  var NUM_BOUNDS_BASE = {
    imro8rmka2y: [0, _ID.mwe_rated || 100],                          // generator load, MW (rated)
    bdLoadRate: [_LR.min, _LR.max],                                  // RATE, MWe/min (#959: pwr2_shell LOAD_RATE)
    imro8xhy2me: [0, 120 * GPM_FEED_PER_PCT],                        // SG feed, gpm (feed pump 0-120%)
    imro929i738: [0, 100],                                           // pzr spray, %
    imro96mj15p: [0, 100],                                           // pzr heater, %
    imrpq29jo7t: [0, 2500],                                          // boron target, ppm (channel sp.max)
    imrpq48hn3t: [0, CHARGING_MAX_GPM],                              // charging, gpm (0-60)
    // Pressurizer pressure SETPOINT. THESE LITERALS ARE THE RETIRED PLANT'S (0.1 MPa to its
    // pzr safety, 15..2484 psi) and are only the fallback: a running plant that publishes
    // `pressure_setpoint_range_mpa` gets its own dial span through boundsFor() — PWR2's is the
    // sourced 1700-2500 psig operator band (WTSM 10.2). Before #598 item 3 this WAS the bound,
    // so the box accepted a Mode 5 entry the engine silently clamped to 1700 psig and then
    // snapped back. Same shape as the charging and circulating-water boxes below.
    imrsg8b7b9o: [0.1, _PZ.safety_open_mpa || 17.13],
    // Steam dump SETPOINT. The engine clips set_steam_dump_setpoint to
    // [0.2 MPa, sg_safety_open_mpa] — 30..1350 psi — so the box refuses anything the
    // engine would silently clamp. This is the secondary-cooldown control: lowering it
    // vents the SG down and cools the primary through it, and it also sets the no-load
    // bottom of the Tavg program (T_sat(steam_dump_setpoint), pwr_engine.js:1147).
    ims31tq7mgc: [0.2, _SG.sg_safety_open_mpa || 7.58],
    // ADV SP takes the SAME engine clip as the dump setpoint, and for the same
    // reason: set_adv_setpoint clamps to [0.2, sg_safety_open_mpa], so the box
    // refuses what the engine would silently clamp. Read from config, never a literal.
    bdAdvSp:     [0.2, _SG.sg_safety_open_mpa || 7.58],
    ims3xu86zm5: [0, 100],                                           // RHR HX flow split, %
    // Circulating-water inlet temperature — the modelled range (the engine clips to the same
    // band, so the box refuses what the engine would clamp). THE AUTHORED LITERALS ARE THE
    // RETIRED PLANT'S (35-85 degF): a running plant that publishes `cw_inlet_range_c` gets its
    // own, via cwRangeC() below (#591 item 1).
    ims3v42jghn: [_TB.cw_inlet_min_c != null ? _TB.cw_inlet_min_c : 1.6667,
                  _TB.cw_inlet_max_c != null ? _TB.cw_inlet_max_c : 29.4444]
  };
  // Family per editable box, with optional per-mode overrides where the converted range
  // needs a different resolution than the family default. Charging is the one that does:
  // 0-60 gpm becomes 0-13.6 m³/h, and a whole-unit ▲▼ there would nudge 4.4 gpm at a time.
  var NUM_UNIT = {
    imro8xhy2me: { fam: 'flow' },
    imrpq48hn3t: { fam: 'flow', SI: { d: 1, step: 0.1 } },
    imrsg8b7b9o: { fam: 'press' },
    ims31tq7mgc: { fam: 'press' },
    bdAdvSp: { fam: 'press' },
    ims3v42jghn: { fam: 'temp' }
  };
  // The active display spec for an editable box: its family's mode entry, with any
  // per-box override applied. null for a unit-neutral box (%, ppm, MW).
  function numFam(item) {
    if (numPct(item)) return null;                 /* a position box in MANUAL is unit-neutral % */
    var n = NUM_UNIT[item && item.id];
    if (!n) return null;
    var base = UNIT_FAMILIES[n.fam][U()];
    var ov = n[U()];
    if (!ov) return base;
    var out = {}; for (var k in base) out[k] = base[k];
    for (var j in ov) out[j] = ov[j];
    return out;
  }
  // ▲/▼ nudge size overrides (the authored data step is a coarse default). Survives a
  // board-data regeneration, unlike editing the generated pwr_board_data.js by hand.
  // Both boxes here are unit-neutral, so these are absolute and outrank the family step.
  var NUM_STEP = {
    imro8rmka2y: 1,    // generator load: nudge 1 MW per arrow press (authored default was 20)
    bdLoadRate: 1,     // RATE: 1 MWe/min per arrow press (OWNER 2026-12-18: "Don't make each click worth more than 1")
    imrpq29jo7t: 1     // boron target: nudge 1 ppm per arrow press (authored default was 20)
  };

  // ---- driver-local UI state (things the engine has no field for) ----
  var rodSpeed = 'normal';           // S/M/F selection for rod nudges
  /* the plant is told at the press, not with the next rod move, so a walkthrough can read which one is lit (2026-12-25) */
  function pickRodSpeed(v) { rodSpeed = v; cmd({ action: 'rod_speed', speed: v }); }
  /* ...and the other way: a load, a Rewind or a Reset brings its own speed, and the light follows. Only a CHANGE in the plant's word moves the light */
  var rodSpeedSeen = null;
  function syncRodSpeed(s) {
    var g = rodGroup(s, 'control_rods'), v = g && g.speed;
    if (!v || v === rodSpeedSeen) return;
    rodSpeedSeen = v; if (v === 'slow' || v === 'normal' || v === 'fast') rodSpeed = v;
  }
  var refs = null, ctxRef = null;
  var pop = null;                    // active popover element

  function cmd(c) { if (ctxRef && ctxRef.cmd) ctxRef.cmd(c); }
  function CS(s) { return s.control_state || {}; }
  /* A SETPOINT BOX THAT BECOMES A POSITION BOX (OWNER, 2026-12-09: "When selecting manual, it
   * could change the pressure setpoint box to whatever setting input it needs"; and for the
   * steam dump, "Can we make the steam dump Manual button work? Also, if the user has an input
   * box available they expect it to work"). In MANUAL the DUMP SETPOINT and ADV SP boxes are the
   * valve's 0-100 % position demand: unit, hint, bounds, step and the command all switch. Keyed
   * off the PUBLISHED mode, so the retired engine (which publishes neither field) keeps its
   * setpoint boxes exactly as they were — the board's absent = no-machinery convention.
   * State-free callers (boundsFor, numberUnit ...) read the last snapshot, the idiom boundsFor
   * already uses for the charging ceiling. */
  function snapNow() { return (RD.PwrBoard && RD.PwrBoard.lastSnapshot) ? RD.PwrBoard.lastSnapshot() : null; }
  function numPct(item, s) {
    if (!item) return false;
    var c = (s || snapNow() || {}).control_state || {};
    if (item.id === 'ims31tq7mgc') return c.steam_dump_mode === 'manual';
    if (item.id === 'bdAdvSp') return c.adv_mode === 'manual';
    return false;
  }
  /* a metered boron dose still in the makeup path (#807 review): |transit| >= 1 ppm. The SAME
   * threshold as instructor_layer DERIVED_CTL_PARAMS.boron_status_hold — change both. */
  function boronMixing(s) {
    var t = CS(s).boron_in_transit_ppm;
    return typeof t === 'number' && Math.abs(t) >= 1;
  }
  // ---- indicator damping (#234) -----------------------------------------------------
  // Every board reading goes through here. This is the PANEL INDICATOR's own damping, not
  // the transmitter's: one transmitter feeds both the control system and the meter, but the
  // meter is damped harder because a human reading it wants it steady while a controller
  // wants it responsive. Modelling it here rather than in the engine is the whole point —
  // it changes what you SEE without changing what any controller ACTS ON, which is what
  // went wrong in #234 when the correlation was applied at the instrument instead.
  //
  // A first-order filter on white noise PRODUCES correlated noise, so this delivers the
  // drifting look directly. It also shrinks the displayed amplitude — at dt = 1 s the
  // displayed sigma is sqrt(a/(2-a)) of the instrument's, a = dt/(tau+dt): about 0.45x at
  // tau 2 s and 0.38x at tau 3 s (the time constants below, before DAMP_STEADY and the adaptive part). Both were asked for ("still drifts a little", "the
  // amplitude may be too much"), and one knob per indication buys both.
  //
  // Time constants are per indication, by what the thing physically is — a single global
  // number was wrong in both directions. Anything not listed is undamped: booleans, status
  // flags, and the noise:0 instruments are already smooth.
  //
  // RULED (#670) — OWNER RULING, 2026-09-09: "A." A walkthrough acceptance grades the UNDAMPED
  // transmitter, not the number drawn here, so on a fast transient the tile can sit a point the
  // wrong side of the limit a step quotes — measured, `STEAM GENERATOR LEVEL below 55 %` ticked
  // with the tile displaying 56 %, a 1 percentage point gap (about rate x time constant; less since the adaptive filter of 2026-12-22). Known
  // and accepted; the 58 acceptances across the seven walkthroughs that grade on a damped
  // channel are all covered. Do NOT retune these constants, or regrade on the drawn value, to
  // close it — that trades Hard Rule 1, instruments versus truth, for cosmetic agreement.
  // github.com/TH462/Reactor-Dynamics/issues/670#issuecomment-5604928260
  var DISPLAY_DAMP = {
    // RTDs in a damped bypass manifold — heaviest damping on the board
    tavg: 3.5, thot: 3.5, tcold: 3.5,
    subcooling_margin: 3,            // derived from tavg + pressure; damped in its own right
    primary_pressure: 2.5, pzr_level: 2.5,
    power_range: 2,                  // excore genuinely wanders — the liveliest of the calm ones
    sg_level: 1.5,                   // fast PROCESS noise (boiling); damp lightly, keep it alive
    steam_pressure: 3, steam_flow: 2, fw_flow: 2, sg_steam_flow: 2,
    charging_flow: 3, letdown_flow: 3,
    hpi_flow: 2, accumulator_flow: 2, primary_leak_flow: 2,
    mwe_output: 2, turbine_rpm: 2, governor_valve: 2, steam_dump_valve: 2, adv_valve: 2,
    boron_analyzer: 6, startup_rate: 3, porv_tailpipe_temp: 5, condenser_vacuum: 4,
    otdt_margin: 2, opdt_margin: 2
  };
  // A damped indicator must never hide a real transient. Past this many sigma of change in
  // one step the filter is bypassed, so a scram, a trip or a break reads instantly — which
  // is also what a real meter does, since its damping is small against a step that size.
  var DAMP_STEP_SIGMA = 6;
  /* ADAPTIVE (owner, 2026-12-22, "Yes" to replacing the fixed filter): heavy while a reading is steady, light as soon as it moves.
   * The gap between instrument and drawn value is averaged over 1 s; noise averages out, a real change does not. As that average grows
   * past DAMP_GAP_SIGMA of the instrument's noise, the time constant falls from DAMP_STEADY x its table value. An indication with no
   * noise of its own (subcooling, derived) has nothing to judge the gap by and keeps the fixed time constant, and so does SG level: its
   * wobble is the boiling, not the sensor, and the adaptive filter followed it (MEASURED at full power: 0.31 % rms against 0.28). */
  var DAMP_STEADY = 2.5, DAMP_GAP_TAU = 1, DAMP_GAP_SIGMA = 0.6, DAMP_GAP_NOISE = 2.75, DAMP_GAP_GAIN = 4;
  /* AND THE FIGURE STANDS STILL (owner, 2026-12-26: "A lot of the vital gauges had a lot of noise in the readings. Check the filters.").
   * Smoothing alone leaves a last digit that turns 2 to 5 times a second whenever the reading sits between two of them, and at 60x a
   * broadcast is 6 s of plant, longer than any time constant here, so the filter passed the noise nearly whole. Two parts:
   *   DAMP_MOST   a broadcast counts as at most this much time for the filter (or the wall time it covers, if that is longer);
   *   HOLD_S      what is DRAWN is renewed at most once in 2 s of wall time, for all readings at the same moment, unless a reading is really
   *               moving: the gap average is past its threshold (z > 1), or the smoothed value has left the drawn one by HOLD_SIGMA of the noise. */
  var DAMP_MOST = 0.5, HOLD_S = 2, HOLD_SIGMA = 1.5;
  function _dampZ(k, gap, b) {
    var n = ((_CFG.instruments || {})[k] || {}).noise;
    return n > 0 && k !== 'sg_level' ? gap / (n * Math.max(DAMP_GAP_SIGMA, DAMP_GAP_NOISE * Math.sqrt(b / (2 - b)))) : null;
  }
  function _dampTau(k, gap, b) {
    var z = _dampZ(k, gap, b);
    if (z == null) return DISPLAY_DAMP[k];
    /* b is the gap average's own weight for this step. Above 1x a step is 0.5 s or more, the average holds only a few samples and still
     * carries noise in proportion to sqrt(b/(2-b)), so the threshold grows with it (critic round 1: a fixed one read noise as movement,
     * and pressure jumped twice as far per update at 5x and 10x as under the fixed filter). */
    return DISPLAY_DAMP[k] * DAMP_STEADY / (1 + DAMP_GAP_GAIN * z * z);
  }
  function _dampSigma(id) {
    var spec = (_CFG.instruments || {})[id];
    if (!spec) return 0;
    if (spec.noise > 0) return spec.noise;
    if (spec.noise_failure > 0) return spec.noise_failure;   // a derived reading: the noise of what it is worked out from
    // Derived/noise-free indications still need a step threshold; use a slice of range.
    var r = spec.range;
    return (r && isFinite(r[1] - r[0])) ? (r[1] - r[0]) * 0.002 : 0;
  }
  function _dampNew() { return { t: null, epoch: null, vals: {}, gap: {}, held: {}, wait: 0, snap: null, out: null }; }   // one shape for the live filter and readoutDeps' probe
  var _damp = _dampNew();
  /* tile id -> its reading function, perturbed by readoutDeps like a VALUES formatter. Declared up here because
   * tile() is first called while the VALUES table builds, long before its own definition site runs. */
  var TILE_READ = {};
  function IN(s) {
    var raw = (s && s.instruments) || {};
    if (_damp.snap === s) return _damp.out;      // once per snapshot, not once per reader
    var t = (s && s.metadata && s.metadata.sim_time != null) ? s.metadata.sim_time : null;
    // Rewind, reset or a fresh mount restarts the filters; a pause (no time advance) holds
    // them where they are rather than snapping back to the raw value.
    // So does another history at a LATER time (a loaded save, another starting condition).
    var ep = (s && s.metadata && s.metadata.timeline_epoch) || 0, reseed = (t == null || _damp.t == null || t < _damp.t || ep !== _damp.epoch); _damp.epoch = ep;
    var dt = (!reseed && t != null && _damp.t != null) ? (t - _damp.t) : 0;
    var out = {}, k;
    for (k in raw) out[k] = raw[k];
    var acc = s && s.metadata && s.metadata.time_acceleration > 1 ? s.metadata.time_acceleration : 1, dw = dt / acc;
    var de = Math.min(dt, Math.max(DAMP_MOST, dw)), due = (_damp.wait += dw) >= HOLD_S - 1e-9;
    if (due || reseed) _damp.wait = 0;
    for (k in DISPLAY_DAMP) {
      var v = raw[k];
      if (v == null || typeof v !== 'number' || !isFinite(v)) { delete _damp.vals[k]; delete _damp.gap[k]; delete _damp.held[k]; continue; }
      var prev = _damp.vals[k];
      if (reseed || prev == null) { _damp.vals[k] = _damp.held[k] = v; _damp.gap[k] = 0; out[k] = v; continue; }
      var sig = _dampSigma(k);
      if (sig > 0 && Math.abs(v - prev) > DAMP_STEP_SIGMA * sig) { _damp.vals[k] = _damp.held[k] = v; _damp.gap[k] = 0; out[k] = v; continue; }
      if (dt > 0) {
        // dt is SIM time, `de` what the filter takes of it (DAMP_MOST). The gap average makes up for the rest: a real change grows it at once.
        var b = de / (DAMP_GAP_TAU + de), g = _damp.gap[k] || 0; g += (v - prev - g) * b; _damp.gap[k] = g;
        prev += (v - prev) * (de / (_dampTau(k, g, b) + de));
        _damp.vals[k] = prev;
        if (due || Math.abs(_dampZ(k, g, b)) > 1 || Math.abs(prev - _damp.held[k]) > HOLD_SIGMA * sig) _damp.held[k] = prev;
      }
      out[k] = _damp.held[k];
    }
    /* ΔREF is Coolant temp less its program: worked out from the SAME drawn Coolant temp, so the two always agree */
    if (typeof raw.tavg_tref_dev === 'number' && isFinite(raw.tavg_tref_dev) && typeof raw.tavg === 'number' && isFinite(out.tavg)) out.tavg_tref_dev = raw.tavg_tref_dev + (out.tavg - raw.tavg);
    if (t != null) _damp.t = t;
    _damp.snap = s; _damp.out = out;
    return out;
  }
  /* THE DRAWING IS A TRUE CUTAWAY OF THE PLANT (owner, 2026-12-25, RULINGS.md; amends #943): water levels, colors, steam, valve and
   * rotor positions and moving dashes are true_state. Every figure, word, lamp, tile, bar, alarm and key reads IN(s) and may be
   * wrong (Hard Rule 1). ONE SWITCH: cutaway() is true only on the new board (ui/board_choice.js, 1.13); false gives the 1.12.0-rc3 drawing,
   * which is the one 1.12 ships.
   *
   * DR(s) answers by the INSTRUMENT'S OWN NAME, so a drawing reads DR(s).pzr_level where a gauge reads IN(s).pzr_level. Each name
   * maps to the field its transmitter watches. A field that is absent (an old save, another plant) or not a finite number leaves the
   * instrument's reading there, never 0. No smoothing: true_state carries no sensor noise, so there is nothing to damp; the
   * few steps that would flicker are held where they are drawn (bandOf, hyst, safetyLifting, loopFill, the art's own rounding).
   * control_state's valve positions (block valve, accumulator valve), spray, heaters, rods and pump speeds are the delivered plant
   * already, and so is safety_relief_active (pwr2_shell: the valve itself, on no transmitter): they need no entry. */
  var DRAWN_FROM = {
    power_range: 'power_pct', thot: 'thot_c', tcold: 'tcold_c', tavg: 'tavg_c', subcooling_margin: 'subcooling_c',
    primary_pressure: 'pressure_mpa', pzr_level: 'pzr_level_pct', porv_tailpipe_temp: 'porv_tailpipe_temp_c',
    // the water moving past the meter, not the meter's density-affected reading (in a voided loop it reads 38 %, the flow is
    // 15 %). The reactor's side of the loop adds what only the cooldown system moves (lineFrac `core`).
    rcs_flow: function (t) { return t.rcs_tap_flow_pct != null ? t.rcs_tap_flow_pct : t.pump_flow_pct; },
    rcp_running: 'pump_running',
    steam_pressure: 'steam_pressure_mpa', steam_flow: 'steam_flow_normalized', sg_steam_flow: 'steam_out_total',
    steam_demand_low: function (t) { return typeof t.steam_flow_normalized === 'number' ? t.steam_flow_normalized < 0.02 : null; },   // the turbine takes nothing the lines can show (FRAC_STEPS)
    sg_level: 'sg_level_pct', sg_level_wide: 'sg_level_wide_pct', fw_flow: 'fw_flow_normalized', condensate_flow: 'condensate_flow_normalized',
    governor_valve: 'governor_valve_pct', turbine_rpm: 'turbine_rpm', steam_dump_valve: 'steam_dump_valve_pct', adv_valve: 'adv_valve_pct', msiv_open: 'msiv_open', sg_safety_open: 'sg_safety_open',
    hotwell_level: 'hotwell_level_pct', condenser_vacuum: 'condenser_vacuum_kpa', condenser_cooling_available: 'condenser_cooling_available',
    charging_flow: 'charging_flow_actual', letdown_flow: 'letdown_flow_actual', hpi_flow: 'hpi_flow_normalized',
    afw_flow: 'afw_flow_normalized', afw_active: 'afw_active',
    afw_block_open: function (t) { return typeof t.afw_blocked === 'boolean' ? !t.afw_blocked : null; },
    accumulator_flow: 'accumulator_flow_normalized', accumulators_discharging: 'accumulators_discharging'
  };
  /* DRAWN AS FINE AS IT CAN BE SEEN. The plant at steady power drifts by a few millionths, and every such step wrote the whole machine again: 93,000 writes in a minute, 42,000 of them the turbine's control
   * valve alone, whose edge moved 0.00002 px (measured 2026-12-27). A hundredth of a percent of a level is 0.03 px. Under 1 nothing is rounded: a valve just off its seat, or a reactor being started, is not zero. */
  var GRAIN = { power_range: 0.1, pzr_level: 0.01, sg_level: 0.01, sg_level_wide: 0.01, hotwell_level: 0.01, governor_valve: 0.1, steam_dump_valve: 0.1, adv_valve: 0.1 };
  function cutaway() { return !(RD.BoardChoice && RD.BoardChoice.classic); }
  var _drawn = { snap: null, out: null };
  function DR(s) {
    var i = IN(s), t = s && s.true_state;
    if (!cutaway() || !t) return i;
    if (_drawn.snap === s && _drawn.from === i) return _drawn.out;
    var out = {}, k, v;
    for (k in i) out[k] = i[k];
    for (k in DRAWN_FROM) {
      v = typeof DRAWN_FROM[k] === 'function' ? DRAWN_FROM[k](t) : t[DRAWN_FROM[k]];
      if (typeof v === 'boolean' || (typeof v === 'number' && isFinite(v))) out[k] = GRAIN[k] && v > 1 ? Math.round(v / GRAIN[k]) * GRAIN[k] : v;
    }
    _drawn = { snap: s, from: i, out: out };
    return out;
  }
  // Is FEED in automatic? Kernel channel when the plant has one; otherwise the engine's
  // own coupled-feed flag (PWR2's internal three-element controller, #506).
  function feedAutoOn(s) {
    var c = chan(s, 'feed_sg');
    if (!c && CS(s).feed_coupled !== undefined) return CS(s).feed_coupled === true;
    return !!(c && c.engaged);
  }
  // Automation channel by id (boron concentration seeking lives in the control layer).
  function chan(s, id) {
    var ch = s.automation && s.automation.channels;
    if (!ch) return null;
    for (var i = 0; i < ch.length; i++) if (ch[i].id === id) return ch[i];
    return null;
  }
  // ---- live channel status for the System Scanner (#214) --------------------------
  // Every automation channel carries a `note`: what it is doing, and when it stands
  // itself down, WHY. Nothing rendered it. The Automate tab that printed it was deleted
  // when the automations moved onto this board, so `ui/app.js`'s note line has been
  // unreachable ever since — and the notes are not decoration. MEASURED on the full
  // stack: press MAN on the feed card and feed_sg reads 'off — manual control taken';
  // isolate feedwater and it reads 'off — main feedwater isolated (AFW has the SGs)'
  // while the board shows nothing but a dark AUTO lamp and a lit MAN one. A player who
  // isolates feedwater watches their level controller drop out for no stated reason.
  //
  // Keyed by the board item that OWNS the channel, so hovering that control reports it.
  // Note the deleted line guarded on `on && c.note` — engaged only. That guard was
  // itself part of the defect: every note worth reading belongs to a channel that has
  // just stood DOWN. Disengaged channels are reported here deliberately.
  var ITEM_CHANNEL = {
    imrqp6avzkw: 'boron_conc',                                                 // boron STOP
    imrpq29jo7t: 'boron_conc',                                                 // boron target ppm
    imrsgjmrjfg: 'feed_sg', imrsgjuh7l0: 'feed_sg', imrsgjwq1q0: 'feed_sg',    // feed AUTO / MAN / OFF
    imro8xhy2me: 'feed_sg',                                                    // SG feed rate setpoint box
    ims89lnqmip: 'feed_sg'                                                    // the corner status word itself
  };
  // ---- the SG FEED corner status word (#214) --------------------------------------
  // The one-word compression of what the scanner says in a sentence. Switched on CODES
  // (`stand_down`, `saturated`) rather than on the note's English — the note is prose
  // written for a human, and a UI that pattern-matched it would break silently the first
  // time someone reworded it.
  //
  // AMBER for everything that is not "the controller has this": a stood-down channel and
  // an operator-driven one are both states where nobody should assume level is being
  // regulated. SAT is the #210 case — engaged, at a rail, and unable to correct — which
  // reads AUTO on the lamp and is the most dangerous of the lot, because the lamp says
  // the controller has it and the controller does not.
  var BD_OK = '#5aad7c', BD_WARN = '#d8a657';
  /* The active label register, 'learning' | 'industry' (app.js publishes RD.uiRegister); a board mounted
   * without the app reads Learning, the default. */
  function REG() { return (RD.uiRegister && RD.uiRegister()) || 'learning'; }
  /* OWNER RULING 2026-12-09, "Grey the box in Tavg (Recommended)" — the option text, verbatim. */
  var DUMP_SP_TAVG_NOTE = 'Used in steam-pressure mode (after a turbine trip, or at hot standby/cooldown)';
  // Feed ASKED FOR, percent. Delivered flow coasts down for a minute after OFF, so a lamp or a
  // word keyed on delivery kept MAN lit and OFF dark on a feed train the player had secured.
  function feedAsked(s) {
    var cs = CS(s);
    return (cs.feed_asked_pct != null ? cs.feed_asked_pct : cs.feed_pump_speed_pct) || 0;
  }
  // #358: TRUE when the feed DEMAND cannot be delivered — commanded pump speed is real
  // (> 10 %) while measured MAIN-FEED flow is ~zero. Reads `condensate_flow` (main feed
  // only, CONTEXT §6.3), NOT `fw_flow`, which is main + AFW — an AFW start would mask a
  // dead feed train behind its own delivery. The demand itself stays latched (#329: never
  // write the operator's demand); this only says the plant is not doing that number.
  function feedNoFlow(s) {
    // The plant publishes what is ASKED FOR (`feed_asked_pct`) beside what the pumps can be
    // called on to give (`feed_demand_pct`, 0 on a dead or isolated train). `feed_pump_speed_pct`
    // is DELIVERED flow there, so reading it as the command could never fire. The second term
    // keeps the 1-2 s a healthy pump takes to spin up from reading NO FLOW.
    var cs = CS(s), pct = feedAsked(s);
    if (cs.feed_asked_pct != null && (cs.feed_demand_pct || 0) > 2) return false;
    var cond = IN(s).condensate_flow;
    return pct > 10 && cond != null && isFinite(cond) && cond < 0.02;
  }
  function feedStatus(s) {
    var c = chan(s, 'feed_sg');
    if (!c) {
      // No kernel channel: an ENGINE-OWNED feed controller (PWR2 — its three-element
      // SGWLCS lives in pwr2_feedwater). The corner used to read a permanent '—' here,
      // so a feedwater isolation and a working AUTO looked identical (#509 item 5).
      // Same words as the kernel path, read off the engine's own published state.
      var cs = CS(s);
      if (cs.mfw_isolated === true || IN(s).mfw_isolated === true) return { text: 'ISOLATED', color: BD_WARN };
      if (cs.feed_coupled === true) {
        if (feedNoFlow(s)) return { text: 'NO FLOW', color: BD_WARN };
        /* AUTO is still bringing the level to its program (#810); from Hot Standby that takes 15 minutes */
        var sp = cs.feed_level_sp_pct, to = cs.feed_level_program_pct;   /* published: the page has no RD.feedwater */
        return typeof sp === 'number' && Math.abs(sp - to) > 0.5 ? { text: 'TO ' + to + ' %', color: BD_OK }
                                                                : { text: 'HOLDING', color: BD_OK };
      }
      if (cs.feed_coupled === false) {
        return feedAsked(s) <= 0
          ? { text: 'OFF', color: BD_WARN } : { text: 'MANUAL', color: BD_WARN };
      }
      return { text: '—', color: BD_WARN };   // an engine publishing neither: unknown
    }
    if (!c.engaged) {
      if (c.stand_down === 'condition') return { text: 'ISOLATED', color: BD_WARN };
      if (c.stand_down === 'scram' || c.stand_down === 'dead') return { text: 'TRIPPED', color: BD_WARN };
      // No recorded stand-down: the operator is simply driving it. Distinguish a pump
      // that is actually stopped, because "MANUAL" over a dead pump reads as though
      // someone is holding a feed rate when nothing is being fed at all.
      return (CS(s).feed_pump_speed_pct || 0) <= 0
        ? { text: 'OFF', color: BD_WARN } : { text: 'MANUAL', color: BD_WARN };
    }
    // #358, ahead of SAT: a dead train is the sharper fact than a railed controller. In a
    // blackout the channel spends ~10 minutes engaged, unsaturated and integrating against
    // a plant it cannot move — corner read HOLDING, box climbed 238 → 794 gpm, delivery
    // 1e-129. SAT HI still surfaces the #210 case whenever delivery is real.
    if (feedNoFlow(s)) return { text: 'NO FLOW', color: BD_WARN };
    if (c.saturated === 'hi') return { text: 'SAT HI', color: BD_WARN };
    if (c.saturated === 'lo') return { text: 'SAT LO', color: BD_WARN };
    return { text: 'HOLDING', color: BD_OK };
  }
  /* ---- the LETDOWN card's status word (#624 / #619 item 24) -------------------------------
   * The dark-lamp question answered in words, in the corner idiom this file already uses for
   * SG FEED and the accumulator. `letdown_isolated` is the 17 % pressurizer low-level cut; it
   * is PWR2's field and the retired engine publishes nothing, so that plant reads the lineup
   * exactly as before and never the isolate. Kept as one function so the lamps, the word and
   * the gate all ask the same question. */
  function ltdnIsolated(s) { return CS(s).letdown_isolated === true; }
  /* THE OTHER TWO WORDS READ THE DELIVERED FLOW, NOT THE ORIFICE PAIR. Since #624 item 14 the
   * cold initial conditions let down through the RHR cross-connect with BOTH orifices out
   * (`14d9f20`), so "no orifice selected" is not "no letdown" — a word keyed on the two lamps
   * would have printed SHUT over a plant letting down 30 gpm. NORMAL/ISOLATED is the same
   * vocabulary the steam-dump and accumulator status words already use. */
  function letdownStatus(s) {
    if (ltdnIsolated(s)) return { text: 'ISOLATED', color: BD_WARN };
    var f = CS(s).letdown_flow_normalized;
    if (f == null || !isFinite(f)) f = IN(s).letdown_flow;
    return (f != null && isFinite(f) && f > 1e-6)
      ? { text: 'NORMAL', color: BD_OK } : { text: 'SHUT', color: BD_WARN };
  }
  /* ---- the CHARGING card's seal-injection readout --------------------------------------
   * The RCP seal injection (5 gpm, WTSM 4.1) enters the cold leg whenever the charging pump is
   * powered and CVCS is not isolated, and the card's number box is the operator's DEMAND — so the
   * card read 0 gpm on a plant taking 5. Fed by the instrument `seal_injection_flow` (HR1), not
   * true_state. The retired engine has no such channel: a dash, never an invented zero. */
  function sealInjectionText(s) {
    var f = IN(s).seal_injection_flow;
    if (f == null || !isFinite(f)) return { text: '\u2014', unit: '', color: '#9fb3c4' };
    var g = Math.max(0, f * GPM_CHARGING), F = fam('flow');
    return { text: fmtNum(F.to(g), F.d), unit: F.u, color: g > 0.5 ? BD_OK : BD_WARN };
  }
  // ---- core ΔT margin (#311 observability) -----------------------------------------
  // Reports the BINDING limit — whichever of OTΔT / OPΔT is closest to zero — and names it.
  // Both channels are DERIVED instruments and are computed whether or not the trips are
  // installed, so this reads sensibly with `otdt_opdt_trips` off too: informational DNB /
  // overpower margin then, protection margin once the flag is on. It degrades to '—' rather
  // than throwing if the channels are absent, because a board that dies on a missing
  // instrument is worse than one that admits it.
  //
  // Colour is keyed to the ROD STOP line, not the trip line — amber means "the plant is
  // about to stop taking rods out", which is the thing the player can still act on. Red is
  // reserved for margin actually gone.
  /* THE ROD STOP AND THE TURBINE RUNBACK LIVE HERE (#578), on the tile whose number causes
   * them, and they are READ FROM THE PLANT rather than re-derived.
   *
   * WHAT WAS WRONG. `engines/pwr2/pwr2_engine.js:1324-1325` publishes `ts.rod_stop` and
   * `ts.runback_active`, and a tree-wide grep of `ui/diagram/board/` found NEITHER of them
   * read anywhere. Lamps for them existed only on `test_pwr2.html`, the dev page players never
   * see. The colour rule below was the closest thing the board had, and it is not the same
   * claim: it goes amber when the MARGIN crosses a threshold this file reads out of
   * `RD.PWR_CONFIG` — the RETIRED plant's config, captured at script load — and it is blind to
   * the two FLUX rod stops (which have no delta-T margin at all) and to the runback entirely.
   *
   * WHY NOT A LAMP TILE, which is what #578 asks for: there is nowhere to put one. MEASURED
   * over the whole doc, art components included, the only rectangles that will take a 130x32
   * tile start at x 1650 — past the right-hand column — and adding one there extends the
   * board's bounding box, which shrinks every other tile on the canvas (the reason
   * `imrzmlyafa3` is in DOC_REMOVE). A first attempt put the pair under the PERIOD card and
   * the browser showed why the free-space scan said no: the reactor-vessel art and a live steam
   * run both cross that strip, so one lamp rendered behind the vessel and the other landed on a
   * pipe. Growing the canvas for two words is an owner decision, not this change's.
   *
   * SO THE TILE'S AMBER READS THE PLANT. `rod_stop` (which carries the flux stops as well as the
   * delta-T pair) and `runback_active` now light it directly, instead of the tile guessing from
   * a margin against a constant belonging to another plant. A plant that publishes neither field
   * keeps the old margin-only behaviour, byte-identical.
   *
   * ⚠ AND THE COLOUR IS ALL THIS TILE CAN CARRY — A WORD DOES NOT FIT, MEASURED. The tile is
   * `rAnchor` at 780 and renders 79 px wide ("OTΔT 31.2 %", right edge 736); the NUC INSTR (NIS)
   * card title sits on the same row and ends at 626. That is 110 px of room, so the suffix
   * budget is ~4 characters — "  ROD STOP" measures 97 px and lands 9 px INSIDE the title.
   * So the RUNBACK, which is a distinct signal the colour cannot separate from a rod stop, still
   * has NO indication of its own. It needs a tile, the board has no free 130x32 rectangle inside
   * its current bounding box (measured doc-wide, art included: the only free space starts at
   * x 1650, and extending the canvas shrinks every tile on it — see `imrzmlyafa3` in DOC_REMOVE),
   * and growing the board for it is the owner's call. #578 stays open carrying that. */
  function dtMargin(s) {
    var ot = IN(s).otdt_margin, op = IN(s).opdt_margin;
    if (ot == null || op == null || isNaN(ot) || isNaN(op)) return { text: '—', color: '#7f95a5' };
    var bindName = (op < ot) ? 'OPΔT' : 'OTΔT', bindVal = (op < ot) ? op : ot;
    var stop = ((RD.PWR_CONFIG && RD.PWR_CONFIG.otdt_opdt) || {}).rod_stop_offset_pct;
    if (stop == null) stop = 3.0;
    var t = s.true_state || {};
    var held = t.rod_stop === true || t.runback_active === true;
    var col = bindVal <= 0 ? '#ff6a4d' : (hyst('dtm', held ? 1e3 : stop - bindVal, 1e-9, -0.5) ? BD_WARN : BD_OK);
    /* 'MGN' (#818): the tile read "OPΔT 15.7 %" — the ΔT itself, to a fresh reader. It is the
     * MARGIN to that trip line; fontSize 13 -> 12 on the item pays for the four characters
     * inside the ~110 px corner budget measured above. */
    return { text: bindName + ' MGN ' + bindVal.toFixed(1), color: col };
  }

  // ---- the ROD status word: REMOVED, and why it is not coming back ------------------
  // #306 put a word in the ROD CONTROL card's top-right corner reading MANUAL / IN / OUT /
  // HOLDING / TRIPPED / AT LIMIT / BLOCKED. Withdrawn *(OWNER DIRECTIVE, 2026-08-03: "the
  // new rod control indication that says "manual", "in", "out, is redundant. when in rod
  // auto the withdraw or insert buttons glow amber when its automatically moving the rods.
  // remove it")*.
  //
  // It is redundant against indications that were ALREADY on the board, and the owner is
  // right about the mechanism: the IN-OUT lamps below light on `g.moving && g.direction`,
  // which is the identical predicate IN/OUT switched on — the same fact, twice, one of them
  // in a place the eye does not go. Every other state has its own home too:
  //
  //   MANUAL    the ROD AUTO lamp (ims5glucngg), dark when the channel is disengaged
  //   AT LIMIT  the ROD LIMIT LO / LO-LO annunciators (`rod_limit_approach`, `rod_limit`)
  //   BLOCKED   SUR HI (`sur_high`) for the 1.5 DPM startup-rate block, OTΔT/OPΔT ROD STOP
  //             (`otdt_approach`, `opdt_approach`) for the #311 rod stops, plus the
  //             interlock's own refusal message when the player presses WITHDRAW
  //   TRIPPED   the scram state and the rod bottom indication
  //   HOLDING   no lamp lit, which is what "holding" means
  //
  // So this is a DESIGN_CRITERIA Q4 removal — user complexity with no information behind
  // it. The card title stays shortened to 'ROD CONTROL' (DOC_PATCHES below): that patch was
  // made to free this corner, but it stands on its own and restoring 'REACTOR/' would be
  // churn for no gain.
  //
  // `rodWithdrawBlocked` went with it — it existed ONLY to compute the BLOCKED word. If a
  // future indication needs it, the shape worth restoring is the one that read the kernel's
  // published `interlocks` and matched on the BLOCKS list, rather than re-deriving the latch
  // from the instrument and the config table: the block engages on `setpoint` and clears on
  // `clears_below`, so a board-side copy would be a second implementation of a hysteretic
  // condition, which is the #294/#303 defect shape.
  // Module scope so selfTest can reach it — the driver object literal cannot call its
  // own methods from inside selfTest.
  /* WHY THE MSIV IS SHUT (2026-12-16). Main steam line isolation closed the valve with nothing on
   * the board saying so: MEASURED before this, hot zero power with a 100 % downstream break, the
   * protection shut the MSIV at 3.3 s and the board showed "Main Steam Isolated (MSIV Shut)" — the
   * same tile an operator's own close draws — no lamp, no hover line. The engine records the cause
   * on the valve (`control_state.msiv_close_cause`, pwr2_engine: the live coincidence drops as soon
   * as the shut valve stops the flow, so the signal itself cannot be read after the fact). Two
   * surfaces, both existing idioms: the alarm tile appends it as the REACTOR TRIP tile appends its
   * first-out (ui/app.js), and the MSIV's hover line says it (liveNoteFor below). The words are
   * the engine's own row names (pwr2_protection `hi_hi_steam_flow`, `ctmt_hihi_press`). */
  var MSIV_CAUSE = {
    msli_steam_flow: { learning: 'Automatic: Steam Flow Very High + SI', industry: 'MSLI: Hi-Hi Stm Flow + SI',
      note: 'SHUT BY PROTECTION — steam line isolation on high-high steam flow with safety injection' },
    msli_ctmt: { learning: 'Automatic: Containment Pressure Hi-Hi', industry: 'MSLI: CTMT Press Hi-Hi',
      note: 'SHUT BY PROTECTION — steam line isolation on high-high containment pressure' },
    /* a scripted close that stands in for an automatic isolation the plant does not model (Davis-Besse 1977) */
    auto: { learning: 'Automatic', industry: 'Auto', note: 'SHUT AUTOMATICALLY' },
    operator: { learning: 'Manual', industry: 'Manual', note: 'SHUT BY OPERATOR' }
  };
  function msivCause(s, reg) {
    var c = s && CS(s).msiv_close_cause, m = c && MSIV_CAUSE[c];
    return m ? { id: c, tile: m[reg === 'industry' ? 'industry' : 'learning'], note: m.note } : null;
  }
  /* THE CORE'S STATE IN WORDS (2026-12-29), for the new board's drawing of it: the same published facts, no figure, for no gauge reads them. */
  function coreStage(t) {
    var dry = t.core_uncovered_frac > 0.001, hurt = t.fuel_damaged || t.melted;
    var say = t.melted ? 'The fuel itself has melted and run down into a pool.'
      : t.clad_melted ? 'The metal tubes round the fuel, the cladding, have melted in part and run down the rods. The fuel inside them is still solid.'
      : hurt ? 'The heat has split the metal tubes round the fuel, the cladding. The rods still stand.'
      : dry ? 'The top of the fuel rods stands in steam, not in water. Steam carries off too little heat, so that part heats up.' : null;
    return !say ? null : hurt && !dry ? say + ' Water covers the core again, but the damage stays.' : say;
  }
  function liveNoteFor(id, s) {
    if (id === 'reactorVessel') {
      var cs = cutaway() && s && s.true_state ? coreStage(s.true_state) : null;
      return cs ? { channel: null, engaged: false, note: cs, text: cs } : null;
    }
    if (id === 'imrpp99kx2y') {
      var mc = msivCause(s, REG());
      return mc ? { channel: null, engaged: false, note: mc.note, text: mc.note } : null;
    }
    if (id === 'condenser') {   // the level as a number: the drawing shows it, no tile does (#950)
      var hw = s && IN(s).hotwell_level, lo = liveAlarmSp('hotwell_lvl_lo'), hi = liveAlarmSp('hotwell_lvl_hi');
      if (hw == null || !isFinite(hw) || !isFinite(lo) || !isFinite(hi)) return null;
      var ht = 'Hotwell level ' + hw.toFixed(0) + ' % (normal ' + lo.toFixed(0) + ' to ' + hi.toFixed(0) + ' %)';
      return { channel: null, engaged: false, note: ht, text: ht };
    }
    var cid = ITEM_CHANNEL[id];
    if (!cid || !s) return null;
    var c = chan(s, cid);
    if (!c) return null;
    return { channel: cid, engaged: !!c.engaged, note: c.note || '',
             text: (c.engaged ? 'AUTO' : 'MANUAL') + (c.note ? ' — ' + c.note : '') };
  }
  // ESF arm state by system id ('auto' | 'manual'); the AUTO buttons highlight when armed.
  function esfAuto(s, id) {
    var e = s.automation && s.automation.esf;
    return !!(e && e[id] === 'auto');
  }
  function rodGroup(s, id) {
    var g = (CS(s).rod_groups || []);
    for (var i = 0; i < g.length; i++) if (g[i].id === id) return g[i];
    return null;
  }
  /* A BANK'S FULL SCALE, READ LIVE — the same resolution ui/app.js `bankScale` took for the
   * trend chart's rod lanes *(#707, OWNER RULING 2026-09-11: "All as recommended")*, applied
   * here because the rod-step readouts carried the identical stale literal.
   *
   * The number is NEVER typed on this side of the wire, and that includes the CURRENT number:
   * hard-coding 627 is exactly how the retired engine's 912 got here in the first place. Both
   * engines publish `max_steps` on every `control_state.rod_groups[]` record (pwr2_shell.js via
   * its `bankSteps()` accessor, pwr_engine.js via getControlState), so the scale travels WITH
   * the data and a replayed recording is drawn on the scale of the engine that produced it.
   * The ladder below only ever falls through to a live read of a published table; the last-ditch
   * literal fires when no plant module loaded at all.
   *
   * ⚠ typeof FIRST. `isFinite(null)` is TRUE and a JSON round trip writes a dead channel out as
   * null (the #555 trap), which would land a plausible zero on the denominator. */
  function bankFullScale(g) {
    var n = g && g.max_steps;
    if (typeof n === 'number' && isFinite(n) && n > 0) return n;
    /* `RD` here is the module-scope alias bound at :17 — the SAME object as `window.RD`, so
     * tables attached by a plant module that loads after this file are visible through it. */
    var k = RD && RD.pwr2 && RD.pwr2.kinetics && RD.pwr2.kinetics.RODS;
    if (k && typeof k.max_steps === 'number' && k.max_steps > 0) return k.max_steps;
    var c = RD && RD.PWR_CONFIG && RD.PWR_CONFIG.rods;
    if (c && typeof c.max_steps === 'number' && c.max_steps > 0) return c.max_steps;
    return 627;
  }
  // ---- IN-OUT lamps and rod speed indication (#306) --------------------------------
  // A real Westinghouse board carries *"Rod speed indication and the IN-OUT lights"*
  // among its rod controls, and the lamps are the AUTOMATIC system's voice as much as
  // the operator's: *"In-and-out lamps on the control board indicate that rod motion has
  // been requested by either the IN-HOLD-OUT switch **or the reactor control unit**"*
  // (WTSM 8.1 §8.1.7.1/§8.1.7.2, ML11223A252). We had neither — the control WITHDRAW /
  // INSERT buttons carried no lit state at all, so with rod control in AUTO the only
  // evidence that anything was happening was the step count ticking.
  //
  // `direction` is +1 out / -1 in. SCRAM IS EXCLUDED DELIBERATELY: on a trip the rods
  // fall on gravity with the drive de-energized, which is not a demand from the switch
  // or from the reactor control unit, and lighting IN there would say the drive is
  // running when it has just been dropped.
  function rodDriving(s, dir) {
    var g = rodGroup(s, 'control_rods');
    return !!(g && g.moving && !g.scrammed && g.direction === dir);
  }
  // The speed the DRIVE is running at right now, or null when it is not driving. This is
  // the indication half of the SLOW/MED/FAST row; the row keeps its authored green for
  // the operator's own selection (`rodSpeed`) and takes the board's yellow "moving right
  // now" class for this. Two colours because they are two different facts: with the
  // channel in AUTO the speed it picks off its own error ladder is frequently NOT the one
  // the operator last selected, and painting the auto's choice green would read as though
  // their selection had been changed under them.
  function rodDrivingSpeed(s) {
    var g = rodGroup(s, 'control_rods');
    return (g && g.moving && !g.scrammed && g.speed) ? g.speed : null;
  }
  function pumpRec(s, id) {
    var p = (CS(s).pumps || []);
    for (var i = 0; i < p.length; i++) if (p[i].id === id) return p[i];
    return null;
  }

  // ================================================================ BUTTONS
  // Each entry: press(s) issues command(s); active(s) -> selected highlight.
  // ESF AUTO re-arm buttons by esf system id — consumed by buttonDisabled below (#503).
  /* ECCS AUTO (imrle1mc0lk) LEFT THIS MAP 2026-12-14: it is a WORKING control on PWR2 now (owner, 2026-12-14: "Why
   * not have the ECCS auto button actually work?"). It sends `set_hpi {auto:true}`, which the shell owns (the pump
   * switch's AUTO/MAN, `control_state.eccs_auto`), so it no longer depends on a kernel ESF arm PWR2 does not declare. */
  var ESF_ARM_BUTTONS = { imrmssr9ihq: 'afw' };
  /* The ECCS pump switch is in AUTO: PWR2 publishes it; an engine with a kernel `hpi` ESF arm reads that. */
  /* The aux feed selector (2026-12-23): PWR2 publishes it; an engine that does not reads its kernel arm. */
  function afwArmed(s) { var a = CS(s).afw_auto; return a !== undefined ? a === true : esfAuto(s, 'afw'); }
  function eccsArmed(s) { var a = CS(s).eccs_auto; return a !== undefined ? a === true : esfAuto(s, 'hpi'); }
  // The per-system latch lamps (#512): button id -> the control_state flag that holds it.
  // ECCS AUTO while safety injection is latched · AFW AUTO while the aux feed actuation is
  // latched · MFW RESTORE while feedwater isolation stands (either driver) · HEATER AUTO
  // while the NUREG-0737 shed latch stands.
  var ACTUATED_BUTTONS = { imrle1mc0lk: 'si_actuated', imrmssr9ihq: 'afas_actuated',
                           bdMfwRestore: 'fwi_actuated', imro969lnex: 'heaters_shed' };
  /* The feedwater isolation signal on low Tavg has no reset deadband in the engine: MEASURED after a full-power trip it
   * came and went 46 times in 10 minutes, and RESTORE's pulsing amber lit and went dark with it. The lamp holds for
   * LAMP_HOLD_S of plant time after the signal goes, and goes dark at once when the player presses it. */
  var LAMP_HOLD_S = 30, _lampT = {}, _lampNow = 0;
  function lampOn(id, on, s) {
    if (id !== 'bdMfwRestore') return on;
    var t = (s && s.metadata && s.metadata.sim_time) || 0;
    if (t < _lampNow) _lampT = {};   // reset or rewind: an older run's signal is not this one's
    _lampNow = t;
    if (on) { _lampT[id] = t; return true; }
    return _lampT[id] != null && t - _lampT[id] < LAMP_HOLD_S;
  }
  // Buttons that press an AUTOMATION CHANNEL by id — disabled when the running engine's
  // kernel carries no such channel (#506: the boron panel and rod AUTO on PWR2, whose
  // channels list is empty). Keyed off the snapshot, like every disable here.
  var CHANNEL_BUTTONS = { imrqp6avzkw: 'boron_conc' };
  // Controls whose machinery is declared by a control_state field's PRESENCE: absent field =
  // the running engine has no such system (pwr always publishes these; #506).
  var RHR_BUTTONS = { ims3wg27iif: 1, ims3xfeye1q: 1 };

  /* `hpi_active` is the safety-injection SIGNAL, which a hand START does not raise: with that alone
   * START after STOP left STOP lit over running pumps (#934). Not the mode word: RHR takes it. */
  function eccsOn(s) { return !!IN(s).hpi_active || CS(s).eccs_pumps_running === true; }
  /* #35: automatic SI held off after a reset until the reactor trip is reset (and SI not latched again) */
  function rearmBlocked(s) { return CS(s).si_rearm_blocked === true && CS(s).si_actuated !== true; }
  /* ---- WHAT COLOUR A LIT BUTTON IS (owner, 2026-12-22: the colour says whether the setting fits the plant now) ----
   * g green, as it should be · w white, off or isolated and right · y yellow, abnormal but not dangerous · r red, off when it
   * should not be. No scenario exceptions: ECCS STOP is red in Three Mile Island too. ONE CELL = ONE ENTRY BELOW, edit here.
   * byMode(hot, cooling, cold): hot = Modes 1-3, cooling = Mode 4, cold = Mode 5. A lit button not listed is green.
   * buttonWarn (a caution the button already carried) is this same yellow and outranks the table. */
  /* A STEAM DUMP THAT IS SHUT: white when that is right, off and right to be (2026-12-26, the owner's rule of 2026-12-22). It is while the plant is below its
   * normal temperature (the Low Coolant Temperature alarm's own number) with the reactor shut down: a heatup keeps its heat. It is not, whatever the temperature,
   * with the valve still open, with steam above the pressure this dump is set to hold (a cooldown set to 120 psi needs it open), or near the safety valves. */
  function shutRight(id) { return function (c) { return c[id + 'Open'] ? 'y' : c.cold || (c.belowTemp && !c.making && !c.sgNear && !c[id + 'Wants']) ? 'w' : 'y'; }; }
  function byMode(hot, cooling, cold) { return function (c) { return c.hot ? hot : c.cold ? cold : cooling; }; }
  var BUTTON_FIT = {
    imrldz0wqds: function (c) { return c.siCalled ? 'r' : c.cold ? 'w' : 'y'; },                    // ECCS STOP
    imrldymb837: function (c) { return c.siCalled ? 'g' : 'y'; },                                  // ECCS START
    imrmssoa137: byMode('r', 'w', 'w'),                                                            // AUX FEED STOP
    imrsjy59pnu: byMode('r', 'y', 'w'),                                                            // COOLANT PUMP OFF
    ims3xfeye1q: byMode('w', 'y', 'r'),                                                            // RHR ISOLATE
    ims3wg27iif: function (c) { return c.hot && c.aboveRhr ? 'r' : 'g'; },                          // RHR ALIGN
    imrprbi6ui1: 'y',                                                                              // CHARGING MANUAL
    imrqn630s3b: function (c) { return c.pzrLow ? 'r' : c.cold ? 'w' : 'y'; },                      // CHARGING OFF
    imrmtin8wm3: function (c) { return c.cold || c.siCalled || c.siHeld || c.pzrLow || c.ltdnCut ? 'w' : 'y'; },   // LETDOWN SHUT
    imrsgjuh7l0: 'y',                                                                              // SG FEED MAN
    imrsgjwq1q0: function (c) { return c.atPower ? 'r' : 'w'; },                                    // SG FEED OFF
    imro900yzeq: 'y', imro901sddd: byMode('y', 'y', 'w'),                                          // SPRAY MANUAL, OFF
    imro96ei9hd: function (c) { return !c.hot && c.htrIdle ? 'g' : 'y'; }, imro96h8lip: byMode('y', 'y', 'w'),                        // HEATER MANUAL (green near the 8.9 % the cold plants boot in, paying the heat loss, #865; more climbs to the relief setpoint), OFF
    imrppquqg16: 'y', imrppqxggbj: shutRight('dump'),                                              // STEAM DUMP MAN, CLOSE
    bdAdvMan: 'y', bdAdvClose: shutRight('adv'),                                                   // ATMOS DUMP MAN, CLOSE
    imro8lddxi: 'w', imro8len0oi: 'w',                                                             // TURBINE TRIP, UNLOAD
    imrqp6avzkw: 'w',                                                                              // BORON STOP (no dose running)
    imrpk8169ds: 'w', imrpk8grvcz: 'w', imrpk8kjsjs: 'w'                                           // ROD SPEED: a plain highlight
  };
  /* The conditions the table reads: instruments, control_state, alarms and trip blocks only (HR1). nextFit is pure: this
   * snapshot and the conditions before it, which hold each reading's deadband so a colour cannot flicker at its threshold.
   * band(name, value, on, off): true past `on`, false past `off`, in between it stays as it was. */
  var FIT_F = function (f) { return (f - 32) * 5 / 9; };
  var FIT_HOLD_S = 3;
  /* The condenser interlock comes and goes near its setpoint: MEASURED after a load cut with 85 °F (29.4 °C) circulating
   * water, STEAM DUMP AUTO changed colour 93 times in 1500 s. Yellow once it has been out this long without a break. */
  var FIT_C9_HOLD_S = 20;
  function nextFit(s, was) {
    var i = (s && s.instruments) || {}, c = CS(s), P = RD.pwr2 && RD.pwr2.protection, R = RD.pwr2 && RD.pwr2.rhr;
    var blocks = (s && s.rps_state && s.rps_state.trip_blocks) || {}, E = (P && P.ESFAS) || {}, psi = 145.03774;
    function band(k, v, on, off) {
      if (v == null || !isFinite(v)) return !!(was && was[k]);
      var up = on > off;
      if (up ? v >= on : v <= on) return true;
      if (up ? v <= off : v >= off) return false;
      return was && was[k] != null ? was[k] : (up ? v >= (on + off) / 2 : v <= (on + off) / 2);
    }
    var o = {};
    o.hot = band('hot', i.tavg, FIT_F(350), FIT_F(345));          // Mode 3 at 350 F (176.7 C), 5 F deadband
    o.cold = !o.hot && band('cold', i.tavg, FIT_F(200), FIT_F(205));   // Mode 5 at 200 F (93.3 C)
    var al = (RD.PWR_PROTECTION || {}).alarms || [], sp = function (id, d) { var a = al.filter(function (x) { return x.id === id; })[0]; return a ? a.setpoint : d; }, nt = sp('low_tavg', 278.0), hi = sp('sg_press_high', 7.33);
    o.belowTemp = band('belowTemp', i.tavg, nt, nt + 2.8);        // 532 F (278 C), 5 F deadband
    o.making = i.rps_scrammed !== true && band('making', i.power_range, 1, 0.5);
    o.sgNear = band('sgNear', i.steam_pressure, hi, hi - 0.14);   // the Steam Generator Pressure High alarm, 20 psi deadband
    o.dumpOpen = band('dumpOpen', i.steam_dump_valve, 2, 0.5); o.advOpen = band('advOpen', i.adv_valve, 2, 0.5);
    o.dumpWants = band('dumpWants', i.steam_pressure - c.steam_dump_setpoint, 0.07, 0); o.advWants = band('advWants', i.steam_pressure - c.adv_setpoint, 0.07, 0);
    o.htrIdle = band('htrIdle', c.heater_power_pct, 12, 15);   // the cold lineup's heat, and no more
    o.atPower = i.rps_scrammed !== true && band('atPower', i.power_range, 5, 3);   // Mode 1 above 5 %
    /* safety injection called for: its latch, or a reading past its actuation setpoint with that signal not blocked. The
     * latch alone is not enough: STOP resets it, so with pressure still low the call would vanish on the press. */
    o.loPress = band('loPress', i.primary_pressure, (E.si_lo_pzr_press_psia || 1715) / psi, ((E.si_lo_pzr_press_psia || 1715) + 50) / psi);
    o.loSteam = band('loSteam', i.steam_pressure, (E.si_lo_steam_press_psia || 327.7) / psi, ((E.si_lo_steam_press_psia || 327.7) + 20) / psi);
    o.siCalled = c.si_actuated === true || alarmIn(s, 'ctmt_press_hi') || (!blocks.si_trip && !o.cold && (o.loPress || o.loSteam));
    o.siHeld = c.si_rearm_blocked === true;
    var now = s && s.metadata ? s.metadata.sim_time : null;
    var out = c.steam_dump_c9 === false;
    o.c9Since = !out ? null : !was || now == null ? -1e9 : was.c9Since != null ? was.c9Since : now;   // no history: it was standing
    o.c9Lost = out && (now == null || now - o.c9Since >= FIT_C9_HOLD_S);
    /* and the mode term stands FIT_HOLD_S: a load cut arms the dump 1.5 s before its valves open (MEASURED), a flash of yellow */
    var off = c.steam_dump_off_normal === true && !i.turbine_tripped;
    o.offSince = !off ? null : !was || now == null ? -1e9 : was.offSince != null ? was.offSince : now;
    o.dumpOff = off && (now == null || now - o.offSince >= FIT_HOLD_S);
    var rp = ((R && R.RHR && R.RHR.permissive_open_psig) || 425) + 14.7;
    o.aboveRhr = band('aboveRhr', i.primary_pressure, (rp + 10) / psi, rp / psi);
    /* the low alarms, held 4 points past their setpoints (20 below program; 17 %): the alarm alone came, went and came again
     * inside 4 s on a falling level, and CHARGING OFF went red, yellow, red with it (MEASURED; the reading's noise is 2.4 points) */
    o.lvlDev = band('lvlDev', i.pzr_level_dev, -20, -16);
    o.lvlLow = band('lvlLow', i.pzr_level, 17, 21);
    o.pzrLow = o.lvlDev || o.lvlLow || alarmIn(s, 'pzr_level_low') || alarmIn(s, 'pzr_level_cutoff') || alarmIn(s, 'pzr_level_lolo');
    o.ltdnCut = c.letdown_isolated === true;
    return o;
  }
  var _fit = { snap: null, t: null, out: null };
  function fitConditions(s) {
    if (_fit.snap === s && _fit.out) return _fit.out;
    var t = s && s.metadata ? s.metadata.sim_time : null;
    _fit.out = nextFit(s, _fit.t != null && t != null && t >= _fit.t ? _fit.out : null);   // a rewind or a new plant starts afresh
    _fit.t = t; _fit.snap = s;
    return _fit.out;
  }
  function dumpAutoWrong(s) {
    var f = fitConditions(s);
    return f.c9Lost || f.dumpOff;
  }
  var BUTTONS = {
    // --- HPI / ECCS ---
    // AUTO/ON/OFF is a mutually-exclusive triad: AUTO lights
    // when the ESF arm is 'auto'; ON/OFF light only while in MANUAL (arm !== 'auto').
    imrldymb837: { press: function () { cmd({ action: 'set_hpi', active: true }); }, active: function (s) { return !eccsArmed(s) && eccsOn(s); } },
    imrldz0wqds: { press: function () { cmd({ action: 'set_hpi', active: false }); }, active: function (s) { return !eccsArmed(s) && !eccsOn(s); } },
    /* AUTO arms the pump switch (2026-12-14). While the post-reset block stands (#35) and the switch is armed, the
     * button turns yellow and reads RESET TRIP (Learning: RESET SCRAM): armed, but no signal can reach it yet. */
    imrle1mc0lk: { press: function () { cmd({ action: 'set_hpi', auto: true }); },
                   active: function (s) { return eccsArmed(s); },
                   warn: function (s) { return eccsArmed(s) && rearmBlocked(s); },
                   label: function (s) { return eccsArmed(s) && rearmBlocked(s) ? (REG() === 'industry' ? 'RESET TRIP' : 'RESET SCRAM') : null; } },
    // --- RHR (V2 board: its own card, separate from the ECCS pump triad) ---
    // RHR has NO pump of its own — it is a suction ALIGNMENT on the shared ECCS train,
    // which is why these are ALIGN/ISOLATE rather than START/STOP. The hot-leg suction
    // valve has TWO interlock setpoints (#288): the SHIPPED engine (pwr2_rhr.js, sourced
    // WTSM 5.1) REFUSES the open above 425 psig and force-closes a standing-open valve only
    // above the separate 585 psig autoclosure. (This comment used to cite the retired
    // engine's emergency.rhr_valve_interlock_mpa 400/600 pair — the #557-class board-reads-
    // the-retired-plant trap, corrected with #524.) active() reads the true valve state —
    // a refused press visibly fails to latch instead of lying about the lineup.
    // NOT the HPI triad — RHR is ALIGN/ISOLATE ONLY, with no AUTO (#453). RHR used to carry
    // an ESF arm because an actuation opened the suction valve by itself once the plant was
    // scrammed and depressurized. No plant does that (WTSM 5.1 §5.1.3.3: the interlocks
    // "prevent the valves from being opened unless…"; NUREG-1431 SR 3.4.14.2/.3 test
    // "prevents from being opened" and "causes to close" as separate functions), so the
    // actuation is gone — and with nothing left to arm, an AUTO button would light for a
    // state that gates nothing. That is the orphan control DESIGN_CRITERIA Q4 vetoes, so the
    // button is removed via DOC_REMOVE and the two survivors take its slot via DOC_PATCHES.
    // `active()` still reads the TRUE valve state, so a refused press visibly fails to latch
    // instead of lying about the lineup.
    ims3wg27iif: { press: function () { cmd({ action: 'set_rhr', active: true }); }, active: function (s) { return !!IN(s).rhr_valve_open; } },
    ims3xfeye1q: { press: function () { cmd({ action: 'set_rhr', active: false }); }, active: function (s) { return !IN(s).rhr_valve_open; } },
    // --- AFW ---
    /* AFW START's press handler went with the button (#591 item 2, DOC_REMOVE below). A
     * handler for an item the driver deletes at mount is dead code that reads as a wire —
     * the same hygiene as `afw-flow-set` in ui/app.js, which #562 had to BUILD a tile for
     * because it had been sitting here emitting into nothing. `set_afw {active:true}` is
     * still a live command for scenarios and the instructor. */
    /* THE LAMPS ARE THE SELECTOR (owner, 2026-12-23: "Shouldnt AUX FEED WATER be in AUTO when the plant is running? it
     * defaults to OFF when starting the 100% power fee play."). AUTO lit = the automatic starts are armed, standing by or
     * running; STOP lit = both pumps stopped and nothing starts them. The word beside them says which: STANDBY, HOLDING,
     * RUNNING or SECURED. The lamps read the pump from 2026-12-09 to today, because nothing on this card could disarm
     * the start then; now STOP does (pwr2_shell set_afw). */
    imrmssoa137: { press: function () { cmd({ action: 'set_afw', active: false }); }, active: function (s) { return !afwArmed(s); } },
    /* AUTO arms. With main feed out of service it also starts the motor-driven pump on the `afw_level` channel's 33 % hold (the
     * heatup's press, #808 item A: Mode 3 runs on it, GIN-10 10.5.3.1.2), and with main feed in service it sends a running
     * pump back to standby. The shell decides which. No START button (owner, 2026-08-30: "leave just STOP and AUTO
     * controls"). DECLARED DEPARTURE: a real switch starts the pump from START. The turbine-driven pump only starts by itself. */
    imrmssr9ihq: { press: function () { cmd({ action: 'set_afw', auto: true }); }, active: function (s) { return afwArmed(s); } },
    // --- Charging panel: AUTO / MAN / OFF (this panel is the charging pump's control;
    //     OFF stops the charging pump, AUTO/MANUAL run it in auto make-up / manual charging) ---
    imrmtg3r8ez: { press: function () { cmd({ action: 'set_charging_pump', running: true }); cmd({ action: 'set_cvcs_auto', active: true }); }, active: function (s) { return CS(s).charging_pump_running && CS(s).cvcs_auto; } },
    imrprbi6ui1: { press: function () { cmd({ action: 'set_charging_pump', running: true }); cmd({ action: 'set_cvcs_auto', active: false }); }, active: function (s) { return CS(s).charging_pump_running && !CS(s).cvcs_auto; } },
    imrqn630s3b: { press: function () { cmd({ action: 'set_charging_pump', running: false }); }, active: function (s) { return !CS(s).charging_pump_running; } },
    // RCP ON/OFF (the two buttons sit on the reactor coolant pump; the pump itself is
    // rendered art-only so these are its controls — not a redundant built-in toggle).
    imrsjy1m9g: { press: function () { cmd({ action: 'set_rcp', running: true }); }, active: function (s) { return IN(s).rcp_running; } },
    imrsjy59pnu: { press: function () { cmd({ action: 'set_rcp', running: false }); }, active: function (s) { return !IN(s).rcp_running; } },
    // --- Letdown orifices: CLOSE / A 3% / B 4% / A+B 7% ---
    /* THE LINEUP LAMPS READ THE VALVES, NOT THE SELECTION (#624 / #619 item 24, 2026-09-04).
     * `control_state.letdown_isolated` — the 17 % low-level protective cut, which shuts the
     * letdown path and sheds the heaters — had ZERO consumers anywhere in `ui/`. So while the
     * cut stood, the four buttons kept lighting whatever the operator had last selected while
     * LETDOWN FLOW read 0 gpm: a lineup lamp saying A+B 7 % over two shut valves. A position
     * lamp shows where the valve IS. The only cue was the PZR LTDN ISOL annunciator.
     *
     * WHILE THE ISOLATE STANDS, NO LINEUP LAMP IS LIT — and CLOSED carries the yellow
     * "something else did this" warn instead of the green "you selected this" active, which is
     * the same active/warn split the rod IN-OUT lamps use. The card's status word then says
     * ISOLATED in words (`bdLetdownStatus` in EXTRA_ITEMS). Pressing OPEN re-lines: the
     * engine clears the isolate once the level latch is gone (`14d9f20`).
     *
     * `letdown_isolated` is PWR2's field. The retired engine never published it, so on that
     * plant every expression below is `undefined && ...` and the lamps behave exactly as before. */
    /* OPEN / SHUT (OWNER RULING 2026-12-14, row 4): the A 3 % and B 4 % buttons are in DOC_REMOVE
     * (they were the same plant); the old CLOSE button is SHUT and the old A+B 7 % button is OPEN,
     * relabelled in DOC_PATCHES. */
    imrmtin8wm3: { press: function () { cmd({ action: 'set_letdown', open: false }); },
                   /* also when the low-level cut shut it: SHUT is where the valves are, and white says that is right (BUTTON_FIT);
                    * the card's word says ISOLATED */
                   active: function (s) { return ltdnIsolated(s) || CS(s).letdown_open === false; } },
    imrmtimyxef: { press: function () { cmd({ action: 'set_letdown', open: true }); }, active: function (s) { return !ltdnIsolated(s) && CS(s).letdown_open === true; } },
    // --- Boron control STOP (row 3, 2026-12-14): the ON button is in DOC_REMOVE — the target box's
    // Enter starts the dose (set_auto_setpoint engage:true). STOP disengages the channel and stops it.
    // Rod control AUTO (rods_tavg channel) — single toggle, lit when engaged. The channel
    // captures the CURRENT indicated Tavg as its reference on engage (control layer), so
    // the procedure guidance "engage it while Tavg is where you want it" is load-bearing.
    imrqp6avzkw: { press: function () { cmd({ action: 'set_auto_channel', channel_id: 'boron_conc', engaged: false }); }, active: function (s) { var c = chan(s, 'boron_conc'); return !(c && c.engaged); } },
    // --- Pressurizer spray: AUTO / MANUAL / OFF ---
    imro8zestdm: { press: function () { cmd({ action: 'set_spray', auto: true }); }, active: function (s) { return CS(s).spray_auto; } },
    imro900yzeq: { press: function (s) { /* the DEMAND, not the delivery: with the coolant pump stopped they differ, and re-sending the delivery walks the setting down (#538, #973) */
                   cmd({ action: 'set_spray', pct: sprayDemandPct(s) || 50 }); }, active: function (s) { return !CS(s).spray_auto && (sprayDemandPct(s) || 0) > 0; } },
    imro901sddd: { press: function () { cmd({ action: 'set_spray', pct: 0 }); }, active: function (s) { return !CS(s).spray_auto && (sprayDemandPct(s) || 0) === 0; } },
    // --- Pressurizer heater: AUTO / MANUAL / OFF ---
    imro969lnex: { press: function () { cmd({ action: 'set_heater', auto: true }); }, active: function (s) { return CS(s).heater_auto; } },
    imro96ei9hd: { press: function (s) { cmd({ action: 'set_heater', power_pct: heaterAskPct(s) || 50 }); }, active: function (s) { return !CS(s).heater_auto && (heaterAskPct(s) || 0) > 0; } },
    imro96h8lip: { press: function () { cmd({ action: 'set_heater', power_pct: 0 }); }, active: function (s) { return !CS(s).heater_auto && (heaterAskPct(s) || 0) === 0; } },
    // --- Control rods: WITHDRAW / INSERT — momentary (tap-or-hold). A quick TAP
    // moves ONE step; HOLDING drives the bank at the selected speed until release
    // (rod_start / rod_stop). See the hold state machine in the driver API below. ---
    // The IN-OUT lamps (#306): yellow while the bank is actually being driven that way,
    // whoever asked — an operator hold, a tap, or the rod channel in AUTO. See rodDriving.
    imrpk6qzjq8: { hold: { group: 'control_rods', direction: 1 },
                   warn: function (s) { return rodDriving(s, 1); } },
    imrpk79mwng: { hold: { group: 'control_rods', direction: -1 },
                   warn: function (s) { return rodDriving(s, -1); } },
    // SLOW/MED/FAST is now BOTH a selector and an indication (#306). Green = the speed the
    // operator selected for their own rod motion; yellow = the speed the drive is running
    // at this instant, which under AUTO comes off the channel's error ladder.
    imrpk8169ds: { press: function () { pickRodSpeed('slow'); }, active: function () { return rodSpeed === 'slow'; },
                   warn: function (s) { return rodDrivingSpeed(s) === 'slow'; } },
    imrpk8grvcz: { press: function () { pickRodSpeed('normal'); }, active: function () { return rodSpeed === 'normal'; },
                   warn: function (s) { return rodDrivingSpeed(s) === 'normal'; } },
    imrpk8kjsjs: { press: function () { pickRodSpeed('fast'); }, active: function () { return rodSpeed === 'fast'; },
                   warn: function (s) { return rodDrivingSpeed(s) === 'fast'; } },
    // --- Shutdown rods — LATCHED full-travel drive, not tap-or-hold (owner, 2026-07-28).
    // The shutdown bank is not a trim control: it is parked fully out or driven fully in,
    // so making the operator hold a button for the entire travel was the wrong affordance.
    // One click starts it, the button holds a yellow in-motion light while it travels, a
    // second click stops it wherever it is, and the latch clears itself at the limit. ---
    /* THE ROD CUE GRAMMAR, AND THIS BANK ONLY GETS HALF OF IT: yellow = the bank is MOVING, on
     * EITHER bank; red = your press did NOTHING, control bank ONLY.
     *
     * *(OWNER RULING, 2026-09-14: "Do not alarm or color code the shutdown bank since it's used
     * differently")* — which excludes the red refusal cue and the alarm. NARROWED the same day to
     * let the yellow through: *(OWNER, 2026-09-14: "The shutdown bank button and indication should
     * be yellow when in motion.")*.
     *
     * `fc7fae62` gave these two a `rodCue: {group, direction}` property so the crossed-out
     * REFUSED-PRESS cue covered both banks. It is DELETED rather than left inert: a property with
     * no consumer reads as a working feature to the next person who greps for it, and this one
     * would read as "the shutdown bank has a refusal cue" three lines from the ruling that says it
     * must not. Nothing else ever read it — `pressableIds`/`actionableIds` filter on press/hold
     * only — so the deletion changes those lists by nothing. */
    imrpnyaxsb3: { press: function () { toggleLatchRod('shutdown_rods', 1); }, warn: function () { return latchActive('shutdown_rods', 1); } },
    imrpnyf37ju: { press: function () { toggleLatchRod('shutdown_rods', -1); }, warn: function () { return latchActive('shutdown_rods', -1); } },
    // --- Steam dump: AUTO / OPEN / CLOSE ---
    /* YELLOW WHEN AUTO IS SET WRONG OR CANNOT WORK. After a trip the turbine-trip controller holds temperature by itself, which
     * is its job: green (2026-12-22, coordinator's decision put to the owner; it was yellow under OWNER RULING 2026-12-14, row 2).
     * Yellow: the condenser is lost (C-9), so the dump cannot open; or, turbine on line, steam-pressure mode or a C-7 arm left
     * standing with the dump shut (`steam_dump_off_normal`, pwr2_shell), which a press of AUTO puts right. */
    imrppqg6mcc: { press: function () { cmd({ action: 'set_steam_dump', mode: 'auto' }); },
                   active: function (s) { return !!CS(s).steam_dump_auto && !dumpAutoWrong(s); },
                   warn: function (s) { return CS(s).steam_dump_auto === true && dumpAutoWrong(s); } },
    /* MAN (was OPEN, the #570 button that could only throw — OWNER, 2026-12-09: "Can we make the
     * steam dump Manual button work?"). Sends the PRESENT valve position as the manual demand, so
     * the transfer is bumpless; the DUMP SETPOINT box then takes the position (numPct). The
     * retired engine has no `manual` mode but takes the same `pct` as its old override. */
    imrppquqg16: { press: function () { var sn = snapNow(); cmd({ action: 'set_steam_dump', mode: 'manual', pct: Math.round(sn ? (CS(sn).steam_dump_pct || 0) : 0) }); },
                   active: function (s) { var m = CS(s).steam_dump_mode; return m !== undefined ? m === 'manual' : (!CS(s).steam_dump_auto && (CS(s).steam_dump_pct || 0) > 50); } },
    imrppqxggbj: { press: function () { cmd({ action: 'set_steam_dump', mode: 'closed' }); }, active: function (s) { var m = CS(s).steam_dump_mode; return m !== undefined ? m === 'off' : (!CS(s).steam_dump_auto && (CS(s).steam_dump_pct || 0) <= 50); } },
    // --- ADV: AUTO / OPEN / CLOSE (#371). Same verbs as the dump above, because it
    // is the same kind of valve doing the same job to a different sink — one idiom
    // for both steam paths. Ships in AUTO, so AUTO is lit on a fresh plant — same as
    // the dump above (2026-08-06; it shipped SHUT, with CLOSE lit, until then).
    /* THREE LAMPS, ONE SELECTION (2026-12-09): read the published `adv_mode` where the plant has
     * one, so a manual % lights MAN and not CLOSE (the old CLOSE lamp was "not auto and under
     * 50 %", which a 30 % manual demand lit). The fallbacks are the retired engine's. */
    bdAdvAuto:  { press: function () { cmd({ action: 'set_adv', mode: 'auto' }); },   active: function (s) { var m = CS(s).adv_mode; return m !== undefined ? m === 'auto' : CS(s).adv_auto; } },
    bdAdvMan:   { press: function () { var sn = snapNow(); cmd({ action: 'set_adv', mode: 'manual', pct: Math.round(sn ? (CS(sn).adv_pct || 0) : 0) }); },
                  active: function (s) { return CS(s).adv_mode === 'manual'; } },
    bdAdvClose: { press: function () { cmd({ action: 'set_adv', mode: 'closed' }); }, active: function (s) { var m = CS(s).adv_mode; return m !== undefined ? m === 'closed' : (!CS(s).adv_auto && (CS(s).adv_pct || 0) <= 50); } },
    // --- Generator load mode: FOLLOW / MAN / OFF ---
    // FOLLOW and MAN bring the turbine ONLINE — connect_grid clears a prior trip/
    // disconnect (if condenser vacuum permits) and closes the breaker; set_load_mode
    // alone never un-trips, which is why pressing FOLLOW used to do nothing after OFF.
    // Lit state tracks the ACTUAL online/offline state: OFF lights only when the machine
    // is truly offline, FOLLOW/MAN only while online in that mode.
    // OFF reads load_mode, NOT turbine_tripped. Since #230 `disconnect_grid` is a PLANNED
    // offline that does not trip the turbine, so keying the lamp on the trip flag left the
    // whole three-way selector dark after a normal disconnect. load_mode covers both ways
    // of being off line — the trip path sets it too (SG.tripTurbine) — which is what this
    // lamp is actually reporting. The FOLLOW/MAN pair still exclude a tripped machine:
    // a tripped turbine is not online in any mode, whatever load_mode last said.
    // TURBINE LATCH / TRIP (#551/#559/#567) — this pair was FOLLOW / MAN, a dispatch-MODE
    // selector, and PWR2 publishes `load_modes: ['manual']`: one mode, always in it. FOLLOW was
    // already dark and MAN was LIVE and emitted TWO REFUSED commands per press (`connect_grid`
    // then `set_load_mode`), so the operator's only route back onto the grid after a trip was a
    // button that could do nothing but throw — while the real gap was that NO command in the
    // whole registry un-latched the turbine (896 combinations, measured).
    //
    // The pair now carries the two real operator actions, in the plant's own vocabulary [WTSM
    // 11.3, ML11223A295: "if the turbine is LATCHED (not tripped)"]. LATCH left, TRIP right —
    // the START/STOP order every other panel on this board uses.
    // `active()` reads the TRUE latch state, so a refused LATCH visibly fails to take rather
    // than lying about the lineup, and the refusal now names what is holding the trip.
    // *(OWNER RULING, 2026-08-27: selected "Replace the pair with LATCH / TRIP" over keeping
    // the dispatch pair darkened beside a third button — a menu selection, cited in that form.)*
    // FOLLOW comes back for free if #529 ever builds load following: it returns as its own
    // control gated on the same `load_modes` capability that used to darken this one.
    imro8ktzs3u: { press: function () { cmd({ action: 'latch_turbine' }); }, active: function (s) { return !IN(s).turbine_tripped; } },
    imro8lddxi: { press: function () { cmd({ action: 'trip_turbine' }); }, active: function (s) { return !!IN(s).turbine_tripped; } },
    /* UNLOAD — the planned way off line, as against TRIP beside it (#598 item 6, the owner
     * asking "what's the difference between TRIP and OFF?"). The difference is real and it is
     * the one worth teaching: TRIP latches the machine (steam demand 0, stop valve shut, and
     * above permissive 9 it trips the reactor too) and needs LATCH plus six clear causes to get
     * back; this walks the load demand to zero and leaves the machine latched and rolling.
     *
     * ITS LAMP WAS REPORTING THE OTHER BUTTON'S STATE. `active` was `turbine_tripped ||
     * load_mode === 'disconnected'`, and PWR2 publishes `load_mode: 'manual'` unconditionally
     * with `set_load_mode` REFUSED — so 'disconnected' is unreachable and the whole test
     * collapsed to `turbine_tripped`. Measured: a planned offline from full power leaves
     * turbine_tripped false, 0.0 MWe, and this lamp DARK, while a trip lit it. The lamp now
     * reads the demand it actually sets, and keeps the load-mode clause for the retired engine,
     * where 'disconnected' is a real mode. */
    imro8len0oi: { press: function () { cmd({ action: 'disconnect_grid' }); },
                   active: function (s) {
                     if (CS(s).load_mode === 'disconnected') return true;
                     var tgt = CS(s).load_target_mwe;
                     return !IN(s).turbine_tripped && tgt != null && isFinite(tgt) && tgt <= 0;
                   } },
    // --- SG feed pump: AUTO / MAN / OFF ---
    // AUTO = the three-element feedwater channel (feed_sg), which is the plant's real feed
    // automation and the free-play default. (The board used to read feed_auto_coupled, a
    // legacy load-coupling flag that is OFF at the preset start, so AUTO looked like MAN even
    // though feed_sg was running.) A manual pump command drops feed_sg to MAN via its override.
    // With no feed_sg KERNEL channel but a published feed_coupled, the engine carries its
    // own three-element controller (PWR2's WTSM 11.1 build) — AUTO engages THAT, and the
    // lamp reads it. Without this fallback, PWR2's board had no route back to auto feed
    // (#506: set_auto_channel against an empty channels list is a refused no-op).
    imrsgjmrjfg: { press: function (s) {
        if (!chan(s, 'feed_sg') && CS(s).feed_coupled !== undefined) cmd({ action: 'set_feed_coupled', active: true });
        else cmd({ action: 'set_auto_channel', channel_id: 'feed_sg', engaged: true });
      }, active: feedAutoOn },
    imrsgjuh7l0: { press: function (s) { cmd({ action: 'set_feed_pump_speed', pct: CS(s).feed_pump_speed_pct || 100 }); }, active: function (s) { return !feedAutoOn(s) && feedAsked(s) > 0; } },
    /* OFF SECURES THE PUMPS (#605), which is what the OFF position of a three-position selector
     * means — AUTO and MAN start them, OFF stops them. `secure` is a payload flag rather than a
     * new verb so the retired engine, which knows only `pct`, is unchanged: it ignores the field
     * and still reads this as a zero demand. PWR2 needs the distinction because a zero demand
     * alone must NOT stop the pumps (the AUTO channel's demand passes through zero; see
     * feedSelect in pwr2_shell.js). */
    imrsgjwq1q0: { press: function () { cmd({ action: 'set_feed_pump_speed', pct: 0, secure: true }); }, active: function (s) { return !feedAutoOn(s) && feedAsked(s) === 0; } },
    // MFW RESTORE (#341 / #319 item 2). Lights while main feed IS isolated — i.e. while it
    // is the control that has something to do — and is dark the rest of the time, which is
    // the whole board's idiom for "this is the live one".
    //
    // It is NOT disabled while the isolation signal still stands, and that is the point.
    // The control layer refuses it with a labelled SEAL_IN message (WTSM 12.3.2.3, "the
    // control room operator cannot interrupt … until the reset logic is satisfied"), and a
    // refusal the player can read teaches why they cannot restore feed yet. A greyed-out
    // button teaches nothing and is indistinguishable from a broken one — this repo's
    // recurring dead-control failure mode, which is what the ACTION_LOCKED refusal above
    // was written for.
    // WARN, not ACTIVE (#350 item 8). It lit green while main feedwater was isolated, and the
    // board's green means "this mode is SELECTED" — so a button whose whole job is to clear a
    // condition read as though the condition were the chosen lineup. Yellow is the board's
    // "needs attention", which is what an isolated main feed is.
    //
    // This is the visible half of item 8's *"could not place it in auto"*. MEASURED full
    // stack, turbine trip at 120 s: `mfw_isolated` latches by 4m00s, the SG FEED corner reads
    // ISOLATED, the `feed_sg` channel stands down on it and refuses AUTO — all correct, and
    // all of it unfixable from the card unless the operator notices that RESTORE is the way
    // out. The refusal is right; the signposting was not.
    bdMfwRestore: { press: function () { _lampT.bdMfwRestore = null; cmd({ action: 'isolate_feedwater', active: false }); },
                    warn: function (s) { return !!IN(s).mfw_isolated; } },
    // --- TRIP BLOCKS popover ---
    imrsk4xz2dm: { press: function (item, btn) { toggleTripBlocks(btn); } },
    // --- 1/M startup plot launcher (driver-injected tile; opens the draggable window) ---
    bdOneOverM: { press: function () { if (window.RD && window.RD.OneOverM) window.RD.OneOverM.open(); } },
    // --- Source-range detector: single energize/secure toggle. P-6 interlocked in the
    //     control layer (de-energize refused until IR on scale; re-energize refused at high
    //     flux); the engine ignores a blocked switch, so active() reflects the true state
    //     either way. Lit = energized/monitoring. Secure it during the SR→IR handoff to
    //     clear the 1e5 cps high-flux trip (pwr_control 'sr_high') before it scrams the ascent. ---
    // --- The boron grab-sample button was REMOVED from the board 2026-09-11, #698
    //     *(OWNER RULING, 2026-09-10, option B)*. The CHEM readout below it (ims2jva1ff5) is
    //     now a LIVE continuous reading off `boron_analyzer` rather than a lab result, so a
    //     control whose only job was to ask for a number the tile already shows is a
    //     DESIGN_CRITERIA question-4 orphan. The tile goes via DOC_REMOVE, not from here.
    //
    //     THE ENGINE COMMAND `take_boron_sample` STAYS AND IS NOT ORPHANED: control_kernel.js
    //     auto-issues it after every completed dose (the chart's Boron Sample series). ---
  };

  // Driver-supplied tiles NOT in the generated board_data.js. EMPTY as of the V2 diagram
  // (2026-07-27): everything that used to live here is now authored in the builder, so the
  // driver no longer has to inject items or patch the generated doc at mount.
  //
  // What moved, and why it was ever here — the V1 board was generated from a diagram that
  // predated these controls, so the driver grafted them on to survive a re-export:
  //   bdOneOverM / bdSrDetector / bdBoronSample  → authored (same ids kept, so their
  //       BUTTONS entries above are unchanged; only the injection went away). bdSrDetector
  //       has since been REMOVED from the rendered board entirely — see DOC_REMOVE (#598
  //       item 7); it is named here only because this note is the history of the ids.
  
  //   bdBoronChem   → authored as ims2jva1ff5
  //   bdSteamFlow   → authored TWICE (ims31ngjkf8 at the SG head, ims3wm0d0bu on the feed
  //       card above FEED FLOW — the #206 three-element pairing, now authored rather than
  //       bolted on), so bdSteamFlowBox is gone too
  // The old extraItems() doc patches went with them: the '/912' rod-step units, the SCRAM
  // reposition, the BORON CONTROL box height, the 'ACTUAL'→'CHEM' relabel and the boron
  // analyzer splice are all either authored correctly now or refer to items V2 dropped.
  // Applying them against the V2 doc would MOVE things (the SCRAM patch forced top=335;
  // V2 authors it at 255), so they are deleted rather than kept "just in case".
  //   bdRodAuto     → authored as ims5glucngg (2026-07-28t re-export: the owner moved the
  //       rod-card buttons, and ROD AUTO / TRIP BLOCKS now sit as an authored row under the
  //       CONTROL and SHUTDOWN boxes, which were shortened to make room)
  //   bdPzrTempLbl/Val, bdPzrHtrLbl/Val → authored as ims5gp0aicx / ims5gq44zgr and
  //       ims5gpdv96m / ims5gprvl7n, beside the pressurizer where the injected pair sat
  //
  // EMPTY when possible — a driver-injected tile is invisible to the builder.
  // Period sits under the REACTIVITY readout (true-state teaching quantity, same
  // family as ρ pcm). Coordinates match the authored REACTIVITY / pcm pair.
  // The code-safety mark and the relief tank's side port the safety discharge lands on (see bdSafetyValve below).
  // Owner 2026-12-13: "Shift the PORV line to the left a little with the PORV block valve to give the relief valve more space.
  // Shift the PORV tank to the right a little and have the relief valve outlet pipe horizontal so it goes into the tank from
  // the left." ... "Try to fit the vertical safety text horizontally." The riser moves 10 px left (block valve 825 -> 815, the
  // pressurizer's tap with it, PZR_TAP_DX in its viewBox units), the tank 8 px right (885 -> 893), the mark lies flat over
  // the valve, and the discharge leaves the valve level and enters the tank's left wall at SAFETY_TANK_PORT_Y.
  /* TWO NOZZLES ON THE DOME (owner, 2026-12-22: "The way the pressurizer relief valve attaches to the PZR looks disjointed").
   * The relief riser stands 15 px left of the vessel axis (x 845) and the safeties 15 px right, each on its own nozzle, faces at
   * y 277 (comp_pressurizer `reliefDx`, 30.5 of its units). The safeties, their mark and the tank came up 5 to 9 px for the
   * necks to show, and the discharge still runs level into the tank's left wall. */
  var SAFETY_MARK_L = 849, SAFETY_MARK_T = 226, SAFETY_TANK_PORT_Y = 9, PRT_LEFT = 893, PRT_TOP = 260, PZR_RELIEF_DX = 30.5;
  var EXTRA_ITEMS = [
    /* The pressurizer spray line's own place on the cold leg (owner, 2026-12-23; see pms3ytzwwqw in DOC_PATCHES). 16 px of run: it and the
     * ECCS tee stand 20 px apart. */
    { id: 'bdSprayTee', kind: 'component', name: 'PZR SPRAY from cold leg of primary loop', left: 787, top: 560, comp: 'Tee', width: 16, height: 30, showControls: true, ports: [],
      psize: 'large', fluid: 'coolWater', contents: 'water', temp: 84, flowDir: 'forward', flow: 100, teeOrient: 'up', branchSize: 'small', route: 'a-b', legA: 'out', legB: 'in', legC: 'out' },
    /* RATE (#959, OWNER RULINGS 2026-12-18: "Put the rate box under load box and shift the other elements down.";
     * "Do we need Rpm?  We could drop it") — the row under LOAD on the TURBINE-GENERATOR card; the buttons, OUTPUT
     * and GOVERNOR move down one row (CARD_LAYOUT) into the room the TURBINE rpm row left (DOC_REMOVE). Same box as LOAD. */
    { id: 'bdLoadRateLbl', kind: 'text', name: '', left: 1465, top: 249, text: 'RATE', fontSize: 14, color: '#9fb3c4', weight: 600, mono: true },
    { id: 'bdLoadRate', kind: 'number', name: 'Load rate input  ·  sim: set_load_rate mwe_per_min ⇄ cs.load_rate_mwe_min',
      left: 1522, top: 244, label: '', width: 123, value: 2, step: 1, digits: 0, editable: true, color: '#4fe3ff', fontSize: 14, unit: 'MW/min' },
    // 455/470, the coordinates the deleted REACTIVITY pair occupied (see DOC_REMOVE) — item 5
    // asks for the readout to move UP into that slot, not for a gap where it used to be.
    // RCP FLOW, under the RCP card *(OWNER DIRECTIVE, 2026-08-04: "RCP needs flow indication.
    // place it under the RCP card.")*, #350 item 17. It reads the `rcs_flow` elbow-tap channel,
    // the same instrument the low-flow reactor trip acts on — so the player can watch the
    // number the trip is watching, which nothing on the board previously showed.
    //
    // It is not a duplicate of the RCP ON/OFF lamps: those are the BREAKER, this is FLOW, and
    // the whole of #325 lives in the gap between them — stop the pumps and the lamps go dark
    // while this settles at ~4 % of rated on natural circulation rather than at zero.
    //
    // GEOMETRY, measured off the doc: the RCP tile is 1125,570 112x86 and its inner box
    // 1140,585 85x95 (bottom 680); the CVCS LETDOWN readout below starts at 1150,725. So
    // 1140..1230 x 684..722 is empty, and a 90x38 readout at (1140, 684) sits in it.
    // PZR SPRAY flow *(OWNER DIRECTIVE, 2026-08-04: "Pressurizer needs a spray flow
    // indication.")*, #350 item 1. DELIVERED spray, not the valve demand the % box beside it
    // already carries — see `spray_flow_pct` in pwr_pressurizer.js for why they are different
    // quantities. MEASURED full stack: spray commanded to 100 % with the RCPs running reads
    // 100 % delivered; stop the RCPs and the demand is unchanged at 12.00 while this reads
    // 4.45, because the spray line draws its motive head from the loop.
    //
    // GEOMETRY, and the first placement was WRONG in exactly the way authored coordinates
    // always are here. It went in the PRESSURIZER SPRAY PANEL under the demand box, on the
    // arithmetic that three 25 px buttons end at 725 and a number is ~26 px tall. MEASURED,
    // the demand box renders 730..777 — 47 px, because it carries ▲▼ nudge arrows — so the
    // readout overlapped it by 80x20 px. Both elements still rendered; only a ruler finds it.
    //
    // It sits beside the pressurizer instead, as part of the PZR TEMP / HTR PWR stack, which
    // is where a pressurizer indication belongs anyway. #350 put it BELOW that stack at
    // 1065,510 and the owner moved it again *(OWNER, 2026-08-04, #357: "remove the pressurizer
    // spray flow indication from on top of the pressurizer card … put it above PZR TEMP
    // indication to the right of the pressurizer")* — at 510 it printed across the vessel's
    // lower dome, which a free-slot scan cannot see, because the pressurizer TILE is 108 px of
    // box around a much narrower piece of art and every scan treats the tile as solid. That is
    // also why the first scan for this new position returned ZERO slots: excluding `component`
    // tiles from the obstacle set (their art is caught by the path/polyline pass) is what makes
    // the column measurable at all. PZR TEMP and HTR PWR both live inside that same tile.
    //
    // 1088,348 at 90x38 — MEASURED clear, zero clashes against every rendered rect and every
    // art path. The band is genuinely tight: the quench-tank box ends at y 340, PZR TEMP starts
    // at 395, the surge-line pipe occupies x ≤ 1085 and the STEAM card box starts at x 1180.
    // 95 wide does NOT fit (it clips the STEAM card); 90 does, with 2 px to spare.
    // Feed controller status, in the SG FEED card's top-right corner (#214). The AUTO/MAN
    // lamps say THAT the controller is off; nothing said WHY. Same shape as the steam dump
    // status (imrppq5r7kw): rAnchor, so `left` is the RIGHT edge.
    //
    // It fits only because DOC_PATCHES shortens the card title to 'SG FEED'. MEASURED: the
    // full 'STEAM GEN FEED' runs to x=1812, and the longest status word (ISOLATED, 73 px at
    // fontSize 15) has to start at 1782 — a 30 px overlap. Owner's call, 2026-07-31: "you
    // could shorten STEAM GEN to SG and fit it in the corner just like steam dump."
    // MFW RESTORE (#341 / #319 item 2). Main feedwater isolation LATCHES — measured, a
    // turbine trip isolates it by 4m00s and it stays isolated with AFW as the only feed
    // for as long as you watch. Every one of the three isolation signals is automatic and
    // there was NO control anywhere in `ui/` to clear it, so the player could enter that
    // state and not leave it. WTSM 11.1.4 (ML11223A293) lists the four overrides of SG
    // level control and the first is "Manual control by the operator" — this is that one.
    //
    // The INDICATION already existed and this is deliberately not a second one: the SG FEED
    // corner status word reads ISOLATED, because the `feed_sg` channel stands down on
    // `mfw_isolated` (pwr_control.js offWhen). Adding an MFW lamp beside it would be Q4
    // duplicate authority for a fact already on the card.
    //
    // GEOMETRY, measured off the doc rather than eyeballed: the SG FEED card is
    // 1665,545 195x140; the row at y=600 holds only the feed-rate number, which is
    // rAnchor-free and starts at x=1740 with width 105. So 1670..1735 at y 600..625 is
    // empty, and a 55x25 button at (1670, 600) sits in it flush under AUTO and takes the
    // authored button idiom exactly. Nothing is moved to make room.
    // ---------------------------------------------------------- ADV card (#371)
    // ATMOSPHERIC DUMP VALVES — the steam path that does NOT need the condenser,
    // and the only way to cool down after a loss of vacuum or an SBO. It has to be
    // reachable on the board, not by command only.
    //
    // GEOMETRY — MEASURED, and the first attempt was rejected on sight. A 195x135
    // card below the right-hand column looked free to a scan (the canvas is a fixed
    // 2400x1600 while content ends at y 855) but it EXTENDED THE CONTENT BOUNDS, and
    // the board scales to fit its column, so every other tile shrank to make room
    // for it *(OWNER, 2026-08-05: "That atmos dump card is unacceptable. It is out of
    // bounds of the original diagram and now makes the whole diagram too small. We
    // need to fit it inside the current boundaries.")*. A free-rectangle scan over the
    // whole content box then found exactly ONE usable gap — 90x115 at (1575, 490),
    // under the cooling tower, between the condensate pump and the polisher status —
    // which is where the owner said to look.
    //
    // WHAT IT CARRIES, and what it deliberately does not. The triad + setpoint +
    // position + status the STEAM DUMP card uses does not fit in 90 px and does not
    // need to *(OWNER: "Does it need all those controls?")*. The SETPOINT is the
    // control that matters: a cooldown is walked DOWN by setpoint, and at full open
    // this valve cools about three times faster than the technical-specification
    // limit, so "just open it" is the wrong lesson to make easy. OPEN is therefore
    // dropped — lowering the setpoint is how you open it — and the status word is
    // dropped because the position readout beside it says the same thing. What is
    // left is AUTO / SHUT, the setpoint box, and position.
    // AUTO must be #5aad7c — selfTest asserts every button captioned AUTO carries the
    // standard green, so one colour keeps one meaning across the board.
    /* THE PERIOD CARD IS REMOVED *(OWNER RULING, 2026-12-09, "Remove PERIOD (Recommended)"; the
     * option read: "Delete the PERIOD card; STARTUP RATE (DPM) stays as the only rate indication,
     * as on a Westinghouse board." A tester: "I also see reactor period on there, that's more of
     * a BWR thing, PWRs use the flip side, Startup Rate, or SUR.")*. The caption and value
     * (`ims89mc0hl3`, `ims89mkaj2r`) are in DOC_REMOVE; the card box `bdReactivityCard` was
     * deleted from EXTRA_ITEMS. The engine
     * still publishes `true_state.reactor_period_s` (contract unchanged); only the board stopped
     * drawing it. The NIS card's own row layout is unchanged. */
    /* THE PRESSURIZER CODE SAFETIES (OWNER, 2026-12-11, "Build it it sounds good", approving verbatim: "On the
     * pressurizer's top right, next to the PORV, which is where the safety valves sit on a real plant. A small valve
     * symbol beside the PORV, marked SAFETY. It sits shut and shows open, with steam flow, while the valves are lifting.
     * A SAFETY status word under the PORV STATUS reading, saying SHUT or OPEN, in the same style. There are no
     * controls, because the real valves are spring-loaded with no switch.").
     * The symbol is the PORV's own spring-bonnet art with `control: false` (no click, no pointer, no hover ring), upright
     * on the dome's right shoulder, discharging right into the relief tank by a short pipe (`pmSafetyDisch`, DOC_PATCHES).
     * All four pieces (symbol, pipe, tank wash, status word) read ONE signal, safetyLifting(), which holds OPEN 20 s past
     * the last lift so a solid pressurizer's 0.3 s lifts every 14.5 s read as lifting, not as a strobe. GEOMETRY, measured
     * in the page: the dome's right shoulder, the block valve (art x 839-851) and the PORV tailpipe (x 902) leave
     * x 852-898 free from y 228 down to the tank (885-935 x 265-300): the mark sits in it over the symbol. The status
     * pair is the PORV pair's second row; the PORV pair moves up and left so both rows clear the PORV body (DOC_PATCHES). */
    { id: 'bdSafetyValve', kind: 'component', comp: 'PORV', control: false,
      name: 'PRESSURIZER SAFETY VALVES (spring-loaded, no controls)  ·  sim: in.safety_relief_active / safety_lift_count',
      left: 849, top: 238, width: 18, height: 40, flip: true, fluid: 'steam', psize: 'small', showControls: false, ports: [] },
    { id: 'bdSafetyMark', kind: 'text', name: '', left: SAFETY_MARK_L, top: SAFETY_MARK_T, text: 'SAFETY', fontSize: 8, color: '#9fb3c4', weight: 600, mono: true },
    { id: 'bdSafetyLbl', kind: 'text', name: '', left: 786, top: 199, text: 'SAFETY', fontSize: 12, color: '#9fb3c4', weight: 600, mono: true },
    { id: 'bdSafetyStatus', kind: 'value', name: 'PRESSURIZER SAFETY VALVE status: SHUT / OPEN  ·  sim: in.safety_relief_active / safety_lift_count',
      left: 884, top: 199, value: 'SHUT', unit: '', color: '#5aad7c', fontSize: 12 },
    /* THE RELIEF TANK PRESSURE (owner request 2026-12-12). A bare number and unit, the tailpipe reading's own 14 px,
     * no caption — the hover card names it. GAUGE on containment, the quantity TMI-2's transmitter sensed. Reads
     * instruments.prt_pressure (HR1), never true_state. rAnchor: `left` is the RIGHT edge.
     * UNDER the tank, not in it (owner 2026-12-15: "ends up outside the tank with 2 digiti numbers. you could move
     * it under the tank"): the tank art is 50 px wide and "-15 psig" draws 61. The range is -15..150 psig
     * (instrument [-0.1034, 1.0342] MPa g), so the widest value is three characters; right edge 947 centres it
     * under the tank (885-935), in the band the containment readout left (owner note 5). */
    { id: 'bdPrtPress', kind: 'value', name: 'PRESSURIZER RELIEF TANK PRESSURE  ·  sim: in.prt_pressure MPa gauge →psig',
      left: PRT_LEFT + 54, top: PRT_TOP + 39, value: '3', unit: 'psig', color: '#5aad7c', fontSize: 14 },
    /* PRT SPRAY (#953): its SPRAY button and "PRT" caption stood here until 2026-12-18, when the spray
     * became automatic (owner: "Could we make it automatic?") — engine prt_spray_auto, 200/120 degF. */
    /* CONTAINMENT PRESSURE (2026-12-14, inventory row #100). The containment model always ran (spray, fans, six
     * alarms) but its pressure lived only on a strip-chart series, so the LOCA-versus-tube-rupture tell — a leak
     * into containment raises it, a leak into the steam generator does not — was off the board. One number,
     * beside the relief tank the PORV discharges into, reading the INSTRUMENT `containment_pressure` (HR1) as
     * gauge, the chart's own convention (app.js physPg: psig to 0.1, kPa g in SI).
     * ITS OWN CARD (owner, 2026-12-22: "You could carve out the corner under charging and letdown for containment and put
     * dREF about where containment is"), in a notch cut from the RHR / ECCS / CHARGING / LETDOWN card (CARD_LAYOUT `notch`). */
    { id: 'bdCtmtCard', kind: 'box', name: 'Containment card', left: 1263, top: 731, width: 177, height: 54, title: 'CONTAINMENT' },
    { id: 'bdCtmtLbl', kind: 'text', name: '', left: 1273, top: 759, text: 'PRESSURE', fontSize: 13, color: '#9fb3c4', weight: 600, mono: true },
    { id: 'bdCtmtPress', kind: 'value', name: 'CONTAINMENT PRESSURE  ·  sim: in.containment_pressure MPa abs → psig',
      left: 1430, top: 758, value: '0.0', unit: 'psig', color: '#5aad7c', fontSize: 15, rAnchor: true },
    /* SG PRESSURE INSIDE THE STEAM GENERATOR, under the temperature (owner, 2026-12-22: "Add a SG presure indication inside
     * the SG under the temp."). A second drawing of SG PRESS on the steam dump card, which stays: the walkthroughs name it.
     * Both sit in the steam dome, between the steam nozzle and the narrow-range 100 tick, above the bubbles. */
    { id: 'bdSgPress', kind: 'value', name: 'SG pressure inside the vessel  ·  sim: in.steam_pressure MPa→psi',
      left: 1088, top: 302, value: '820', unit: 'psi', color: '#5aad7c', fontSize: 15, rAnchor: true },
    /* TURBINE SPEED OVER THE GENERATOR (owner, 2026-12-22: "Would it be beneficial to put RPM above the generator?"). Its row on the
     * turbine card went to RATE (RULINGS.md); 1800 at power, so what it shows is the coast-down after a trip. */
    { id: 'bdTurbRpm', kind: 'value', name: 'Turbine speed, over the generator  ·  sim: in.turbine_rpm',
      left: 1441, top: 197, value: '1800', unit: 'rpm', color: '#5aad7c', fontSize: 15, rAnchor: true },
    /* THE WATER TEMPERATURE BOX GETS ITS NAME (owner, 2026-12-22: "Yes label the water temp box."). COND VAC's type, 2 px
     * higher so its capitals clear the box, which moves down under it (`ims3v42jghn`, DOC_PATCHES). */
    { id: 'bdWaterTempLbl', kind: 'text', name: '', left: 1552, top: 736, text: 'WATER TEMP', fontSize: 13, color: '#9fb3c4', weight: 600, mono: true },
    /* THE BUTTON BESIDE EACH VALVE (VALVE_KEYS, owner 2026-12-23). One size for all five. Each stands in the bare board next to its
     * valve: the PORV's between the word CLOSED and the STEAM tile, over the body; the block valve's in the 35 px between the nuclear
     * instruments card and the valve's nozzle; the accumulator's and AFW's in the corner their own pipe makes; the MSIV's under it. */
    { id: 'bdVlvPorv', kind: 'button', name: 'PORV: OPEN / CLOSE  ·  sim: open_porv_manual / close_porv', left: 890, top: 185, width: 36, height: 19, label: 'OPEN', fontSize: 10 },
    { id: 'bdVlvBlock', kind: 'button', name: 'PORV block valve: OPEN / CLOSE  ·  sim: open_block_valve / close_block_valve', left: 787, top: 264, width: 36, height: 19, label: 'CLOSE', fontSize: 10 },
    { id: 'bdVlvAccum', kind: 'button', name: 'Accumulator isolation valve: OPEN / CLOSE  ·  sim: open_accumulator_valve / close_accumulator_valve', left: 729, top: 591, width: 36, height: 19, label: 'CLOSE', fontSize: 10 },
    { id: 'bdVlvAfw', kind: 'button', name: 'AFW block valve: OPEN / CLOSE  ·  sim: set_afw_block', left: 1148, top: 407, width: 36, height: 19, label: 'CLOSE', fontSize: 10 },
    { id: 'bdVlvMsiv', kind: 'button', name: 'MSIV: OPEN / CLOSE, two presses to close  ·  sim: open_msiv / close_msiv', left: 1125, top: 255, width: 36, height: 19, label: 'CLOSE', fontSize: 10 },
    { id: 'bdAdvAuto', kind: 'button', name: 'ADV auto  ·  sim: set_adv mode:auto',
      left: 1351, top: 458, label: 'AUTO', width: 40, height: 22, color: '#5aad7c', fontSize: 11 },
    { id: 'bdAdvClose', kind: 'button', name: 'ADV shut  ·  sim: set_adv mode:closed',
      left: 1394, top: 458, label: 'CLOSE', width: 48, height: 22, color: '#ffd166', fontSize: 11 },
    /* MAN (OWNER RULINGS 2026-12-09, "Add manual % control" then "When selecting manual, it
     * could change the pressure setpoint box to whatever setting input it needs"). Sourced: Ginna
     * TS Bases B 3.7.4 (ML20339A221) — the ARVs "can also be remote manually operated".
     * GEOMETRY, MEASURED at the pinned 1400x900 harness viewport: the card is 100 authored px
     * wide and AUTO+CLOSE already fill the top row (40 + 48), so a third button there would need
     * a 9 px caption. The bottom row held only the right-anchored position readout (~1418-1440),
     * leaving 1351-1415 empty; MAN sits there, beside the position it sets, at AUTO's size. */
    { id: 'bdAdvMan', kind: 'button', name: 'ADV manual  ·  sim: set_adv mode:manual pct',
      left: 1351, top: 540, label: 'MAN', width: 40, height: 22, color: '#5aad7c', fontSize: 11 },
    { id: 'bdAdvSp', kind: 'number', name: 'ADV SET POINT  ·  sim: set_adv_setpoint',
      // No `unit` on the tile: the derived range hint above the box already names it
      // ("29-1350 psi" / "0.2-9.31 MPa"), and in 90 px of card the suffix cost the
      // input 20 px it needed — measured, "1247" overflowed a 32 px field by 12 px.
      left: 1351, top: 488, label: 'ADV SP', width: 90, value: 1247, step: 1, digits: 0,
      editable: true, color: '#4fe3ff', fontSize: 12 },
    /* AUX FEED THROTTLE — REMOVED FROM THE BOARD *(OWNER RULING, 2026-08-31: selected "Remove
     * START and the THROTTLE box" from three options put to him, on his playtest item #591.2:
     * "Im thinking of removing the manual mode for aux feed water and leaving only the
     * automatic mode and off. I dont think giving a manual mode gives much to the player.
     * leave just STOP and AUTO controls.")*.
     *
     * WHAT IS BEING GIVEN UP, stated rather than buried, because #562 built this tile on a
     * SOURCE — WAT 05 Transients (ML11216A094): *"It is necessary to throttle AFW flow to
     * control RCS temperature at this point. One symptom that AFW flow needs to be throttled
     * is closure of all steam dump valves."* The player loses the manual lever over post-trip
     * cooldown rate; the AUTO channel (`afw_level`, the three-element throttle in pwr_control)
     * keeps doing it for them, which is the mode the owner is keeping.
     *
     * `set_afw_flow` IS NOT RETIRED — it stays a command-surface capability for scenarios, the
     * instructor and the automation channel that drives it. Only the operator's tile goes, so
     * this is a board decision, not a plant one (HR9: content follows the plant, and the plant
     * is unchanged). The START button goes with it, in DOC_REMOVE below. */
    // AUXILIARY SPRAY: the bdAuxSpray tile lived here for one day (#563 item 2, 2026-08-30)
    // and was REMOVED BY OWNER DIRECTION (in-sim report, 2026-08-31: "remove aux spray box").
    // Since #973 the ONE spray control draws on the charging pumps when the coolant pump is stopped,
    // so the separate engine command is gone too.
    { id: 'bdAdvPct', kind: 'value', name: 'ADV position  ·  sim: instruments.adv_valve, % open',
      // rAnchor — `left` is the RIGHT edge for a value tile. Measured the hard way:
      // left-anchored at 1579 it rendered 12 px OUTSIDE the card's left border.
      left: 1440, top: 540, value: '0', unit: '%', color: '#5aad7c', fontSize: 12, rAnchor: true },
    { id: 'bdMfwRestore', kind: 'button',
      name: 'Main feedwater restore  ·  sim: isolate_feedwater active:false',
      // WIDTH 68, not the 55 the row above uses (#357). MEASURED at the pinned 1400x900 harness
      // viewport: "RESTORE" renders 55.99 px against a 51.92 px box — it overflowed by 4.07 px,
      // i.e. 4.31 authored px, because it is the only caption on this card longer than four
      // characters and it inherited the AUTO/MAN/OFF button width. 68 authored px gives the 12 px
      // mono caption 64 px of content box against 59.3 px of text. The feed-rate number moves
      // right to 1750 with it (DOC_PATCHES below) — the other half of this fix, and the two must
      // stay together or the button lands on top of the number.
      //
      // 2026-08-05: (1670, 600) was inside the OLD SG FEED card, which spanned x 1595-1855.
      // The re-export moved that card to `imrqxsodu5j` at 1455-1650, leaving this button
      // 20 px off its right edge *(OWNER, 2026-08-05: "steam press indication, and restore
      // are off to the right")*. MEASURED for the new card: the AUTO/MAN/OFF row fills
      // 1460-1645 at y 535, the feed-rate number occupies 1530-1635 at y 560, and the STEAM
      // FLOW / FEED FLOW rows start at 595 — so the only rectangle that takes a 68x25 button
      // is 1460-1528 x 560-585, immediately LEFT of the feed-rate number. That is also where
      // it belongs: the note above says the button and the number must stay together, and
      // side by side is a stronger form of together than the stacked pair they were before.
      //
      // 2026-09-14 (#755 item 9, OWNER: "Shift the SG FEED RESTORE button down slightly so it fits
      // nicely. also shift the gpm input down a little."): 560 -> 565. MEASURED at 1500x950, board
      // scale 0.808: at 560 this button's top edge was rendered y 441.9 and the AUTO/MAN/OFF row's
      // bottom was 441.9 — touching, with 8.1 px of empty slot below it. The slot is authored
      // 560..595 and the button is 25 tall, so 565 centres it with 5 px above and 5 below, and
      // puts its centre (577.5) on the feed-rate number's new one (577, DOC_PATCHES below). The
      // pairing note above still binds: THE TWO MOVE TOGETHER.
      left: 1460, top: 565, label: 'RESTORE', width: 68, height: 25, color: '#8ba4b6', fontSize: 12 },
    // (The ROD CONTROL card's top-right corner held a rod controller status word here from
    // #306 until 2026-08-03, when the owner removed it as redundant against the IN-OUT
    // lamps. The reasoning, and where each of its states is still shown, is at the
    // `rodStatus` removal note above. The corner is free; the card title stays short.)
    // Core ΔT margin, in the NIS card's top-right corner (#311 observability). The OTΔT and
    // OPΔT trips are computed from a setpoint that MOVES with Tavg and pressure, so without
    // this the player carries two reactor trips and a rod-withdrawal block driven by a number
    // they cannot see — reachable on the board, but with nothing visible changing until the
    // 3 %-out annunciator. That is a DESIGN_CRITERIA Q3 observability failure.
    //
    // ONE readout, not the five channels that exist (ΔT, two setpoints, two margins), and the
    // board being FULL is only half the reason. Measured 2026-08-03: the diagram extent is
    // x 540..1945 / y 110..849 and it has NO free 150x60 slot — every candidate the scan
    // returned was an edge artifact running off the right boundary. But the Q3 argument is
    // independent of that: leg ΔT is ALREADY displayed (imro6qpci2d, °F), so `loop_delta_t`
    // in % of rated would be a second copy of one measurement, and each setpoint is implied
    // by its margin. A margin that moves while ΔT holds steady IS the moving trip line, which
    // is the whole OTΔT lesson.
    //
    // It names the BINDING limit rather than combining them, because the two protect
    // different things — OTΔT is DNB, OPΔT is linear heat rate — and which one is closing is
    // the diagnosis. Corner idiom and geometry copied from bdRodStatus/bdFeedStatus: rAnchor,
    // so `left` is the RIGHT edge, card right minus 5; `top` is card top plus 13.
    /* Tavg AGAINST ITS PROGRAM (#818), right of the rod drives and above the loop temperatures, caption over value (owner,
     * 2026-12-22, the ruling at bdCtmtCard; it stood on the ROD CONTROL card, where it fit rather than where it belonged). ONE
     * signed number, the error a rod controller would act on: Tavg already has its tile (Q4). Reads `instruments.tavg_tref_dev`
     * (indicated Tavg minus the plant's program, HR1). LEFT-anchored: an alarm's HI/LO tag widens it to the right, into the
     * open band before the spray line (x 774); the widest, "LO -120.0 °F", is measured in verify_button_paint. */
    { id: 'bdTrefLbl', kind: 'text', name: '', left: 675, top: 420, text: 'ΔREF', fontSize: 13, color: '#9fb3c4', weight: 600, mono: true },
    { id: 'bdTrefDev', kind: 'value',
      name: 'Tavg minus Tref — indicated average temperature against its program  ·  sim: in.tavg_tref_dev, °C in',
      left: 675, top: 437, value: '—', unit: '°F', color: '#9fb3c4', fontSize: 15 },
    { id: 'bdDtMargin', kind: 'value',
      name: 'Core ΔT margin to the nearer of the OTΔT / OPΔT trip lines  ·  sim: in.otdt_margin / in.opdt_margin, % of rated ΔT',
      // top 234, NOT the 243 copied from bdRodStatus. MEASURED: at 243 the rendered box runs a
      // few px into the 'STARTUP RATE' label below it (870-966 x 260-277) — a real collision
      // that authored-coordinate arithmetic said could not happen, which is the rAnchor trap
      // CLAUDE.md documents. Both elements still render, so only the ruler in board_check
      // finds it. 234 sits in the card's title band, clear to the RIGHT of the title text
      // ('NUCLEAR INSTRUMENTATION (NIS)' ends near x=905 at fontSize 11).
      //
      // The unit is '%' *(OWNER DIRECTIVE, 2026-08-04: "Add unit to OP(delta)T indication")*,
      // #350 item 4. The number is a margin in PERCENT OF RATED ΔT — the same scale the trip
      // setpoint is authored on — and unlabelled it read as a bare figure that could as easily
      // have been °F or MW. See dtMargin() for why the readout names the binding limit.
      //
      // 2026-08-05: (990, 234) was the old NIS card's top-right corner. The re-export moved
      // that card from x 870-995 to `ims175lciah` at 530-785, leaving this tile stranded on
      // the schematic where it landed on the PORV tailpipe and saturation-temperature tags.
      // Re-derived from the SAME corner idiom rather than dragged to the nearest gap: card
      // right 785 minus 5 = 780, card top 190 plus 10 = 200. MEASURED clear both ways — the
      // 'NUC INSTR (NIS)' title is 15 characters of 11 px mono ending near x 637, and the
      // SOURCE RANGE / STARTUP RATE boxes below start at y 220.
      left: 780, top: 200, value: '—', unit: '%', color: '#5aad7c', fontSize: 12, rAnchor: true },
    /* THE LETDOWN CARD'S STATUS WORD (#624 / #619 item 24, 2026-09-04) — the word behind the
     * dark lamps. See `letdownStatus`: ISOLATED while the 17 % low-level cut stands, NORMAL
     * while letdown is delivering, SHUT otherwise.
     *
     * WHY NOT THE TOP-RIGHT CORNER, which is this file's idiom for a status word. MEASURED:
     * the LETDOWN card (`imrmslvu2c0`) is 90 px wide, and its title alone is ~50 px of that at
     * fontSize 12 — 'ISOLATED' needs ~58 px and there is nowhere near that left of the right
     * edge. The bottom band is free instead, and taking it costs 25 px of card height, which
     * this card can afford for a reason that is not arbitrary: its own SIBLING on the same
     * panel, CHARGING (`imrmslginf9`), is 175 px tall against LETDOWN's 150, so the patch below
     * makes the pair MATCH rather than inventing a size. Both sit inside the 1055-1440 x
     * 600-785 panel box, and the strip 1345-1435 x 755-780 holds nothing — items or pipes.
     *
     * A PATCH AND AN EXTRA ITEM, NOT A BUILDER EDIT, because `pwr_board_data.js` is REGENERATED
     * — the same reason the SG FEED title patch exists. */
    { id: 'bdLetdownStatus', kind: 'value',
      name: 'Letdown status: ISOLATED on the 17 % pressurizer low-level cut  ·  sim: control_state.letdown_isolated',
      // rAnchor, so `left` is the RIGHT edge: card right (1435) minus 5. `top` is the card's
      // new bottom (780) minus 25, i.e. the band the height patch below adds.
      left: 1430, top: 755, value: '—', color: '#5aad7c', fontSize: 12, rAnchor: true },
    /* THE CHARGING CARD'S SEAL-INJECTION READOUT: a grey caption and a green value on the SAME
     * baseline as the LETDOWN card's status word beside it (top 755, 12 px). The AUTO / MANUAL /
     * OFF buttons and the demand group are lifted a few px (DOC_PATCHES below) to give it the band.
     * `bdSealInjectionLabel` is the caption; the value is right-anchored on the card's inner edge. */
    { id: 'bdSealInjectionLabel', kind: 'text',
      name: 'RCP seal injection caption',
      left: 1252 /* 1255: 1.5 px from its value (layout pass 2026-12-22) */, top: 759, text: 'SEAL INJ', color: '#9fb3c4', fontSize: 8, weight: 600, mono: true },
    { id: 'bdSealInjection', kind: 'value',
      name: 'RCP seal injection, delivered  \u00b7  sim: instruments.seal_injection_flow',
      left: 1335, top: 755, value: '\u2014', unit: 'gpm', color: '#5aad7c', fontSize: 12, rAnchor: true },
    /* THE RESIDUAL HEAT REMOVAL COOLDOWN RATE *(OWNER RULING, 2026-09-10, option A, #700:
     * relabel the typed box and put "a live readout of instruments.tavg_rate beside it in
     * °F/hr", so the player sees the CONSEQUENCE of the number they type)*. The complaint the
     * ruling answers is that the HX SPLIT box "reads as a raw percentage with no visible
     * effect" — this is the visible effect.
     *
     * A `readout`, not a text+value pair, because it sits in the outer ECCS panel rather than
     * inside a card: the kind travels its caption and its reading as ONE item, so the two
     * cannot drift apart, and it needs no parent card to hang a caption on.
     *
     * GEOMETRY, MEASURED, not computed from authored coordinates. The slot is 1155..1245 x
     * 730..785 — bounded above by the ECCS card (imrzpfd4qox, which is 125 tall where its two
     * neighbours are 175, and that shortfall IS the slot), left by the RHR card's right edge at
     * 1150, right by CHARGING at 1250, below by the outer panel's own bottom at 785. Swept at
     * the pinned 1400x900 against every rendered tile: the only thing overlapping that band is
     * the outer panel itself. 1155,735 at 90x45 therefore lands its bottom on 780, flush with
     * the RHR and CHARGING cards beside it, with the panel's 5 px margin below.
     *
     * IT IS BESIDE THE CARD AND NOT IN IT BECAUSE THE CARD HAS NO ROOM AND CANNOT BE GIVEN
     * ANY. Inside, the band under the number box is 775..780. Growing the card downward is the
     * move that looks obvious and is wrong: the board's bounding box ends at 785 and the stage
     * scale derives from it, so a taller card shrinks every tile on the board — the regression
     * DOC_REMOVE's `imrzmlyafa3` entry exists to undo.
     *
     * `labelSize: 10` is measured too, and is the reason the full ruled words fit: at 11 px
     * "COOLDOWN RATE" renders 89.7 in a 90 px tile, which is flush with the border; at 10 px it
     * is 81.6, with 8 px to spare. The reading stays at 15 px so the NUMBER is not shrunk to
     * pay for the caption.
     *
     * THE UNIT IS RETURNED BY THE VALUES FUNCTION, not left to this authored string, because
     * "/hr" has to survive the SI toggle — see the note there. The authored value is what the
     * first paint shows before the first snapshot arrives. */
    { id: 'bdRhrCooldownRate', kind: 'readout',
      name: 'Heatup / cooldown rate  ·  sim: instruments.tavg_rate (indicated Tavg, differentiated and damped), °C/hr in',
      left: 1155, top: 738 /* 745: caption up 7, the reading stays (pwr_board.css, layout pass 2026-12-22) */, width: 90, height: 45,
      label: 'COOLDOWN RATE', labelSize: 10, value: '0', unit: 'F/hr',
      color: '#9fb3c4', fontSize: 15 },
    /* THE ROD DRIVE MG SET TRIP (#903; OWNER RULING 2026-12-14, "2. A"). A trip-class control,
     * so it takes SCRAM's own two-press (arm, then confirm) rather than a one-click button —
     * #924 records a one-click trip with no confirm as a defect. It sits in SCRAM's row, which
     * gives up the width (DOC_PATCHES `imrqr8ecji6`), because it is SCRAM's backup: the Ginna
     * EOP action when the trip breakers fail to open (Ginna UFSAR ch15 §15.8.3.2). */
    { id: 'bdRodMg', kind: 'scram',
      name: 'rod drive MG set trip  ·  sim: cmd:trip_rod_mg / reset_rod_mg; fired <- in.rod_mg_tripped',
      left: 456, top: 232, width: 64, height: 40, neutral: true,
      label: 'ROD MG', fontSize: 13, labelSpacing: '0.06em', subSpacing: '0',
      subIdle: 'TRIP', armedLabel: 'ARMED', subArmed: 'CONFIRM',
      firedLabel: 'MG OFF', subFired: 'RESTORE' },
  ];

  // ================================================================ NUMBERS (editable)
  // set(v): issue command from the typed value; get(s): reflect current sim state.
  // BOTH WORK IN THE BOX'S BASE UNIT (see NUM_BOUNDS_BASE) — the display-unit conversion
  // happens once, in the driver's onNumber/numberFor, so a formatter here never has to
  // know which unit the operator is looking at.
  var NUMBERS = {
    /* GENERATOR LOAD — the spinner reads the operator's DEMAND, not the ramping reference
     * *(OWNER DIRECTIVE, 2026-08-11: "The generator load increase button doesn't let the
     * user go up more than one press due to the rate increase limit. Let the user raise to
     * the desired level before starting the climb/rate limit.")*.
     *
     * It used to read `load_target_mwe`, the EHC reference that climbs at
     * load_rate_pct_per_min. So each press computed "current + 1" from a number the ramp
     * was still moving, and a second press a moment later started from almost the same
     * place — the demand could never get ahead of the ramp, which is exactly what dialling
     * a target IS. Reading `load_cmd_mwe` lets the operator set 100 MW in ten presses and
     * then watch the machine walk there at its own rate, which is how a real EHC thumbwheel
     * behaves. The RATE LIMIT IS UNTOUCHED — this changes what the control reads, not how
     * fast the plant may move. Falls back to the reference before any load is set. */
    /* RATE (#959, OWNER RULINGS 2026-12-18). How fast the turbine's load reference walks to the LOAD box's
     * target, both directions, in MWe/min; LOAD still sets WHERE. Typed like LOAD (Enter), arrows 1 MWe/min,
     * default 2 (5 until 2026-12-28, owner); the engine rounds to a whole number and clamps to pwr2_shell LOAD_RATE. */
    bdLoadRate: { set: function (v) { cmd({ action: 'set_load_rate', mwe_per_min: v }); },
      get: function (s) { var r = CS(s).load_rate_mwe_min; return r != null ? r : _LR.def; } },
    imro8rmka2y: { set: function (v) { cmd({ action: 'set_load_target', mwe: v }); },
      get: function (s) { var c = CS(s); return c.load_cmd_mwe != null ? c.load_cmd_mwe : c.load_target_mwe; } },   // Generator Load MW
    /* A SETPOINT BOX READS BACK THE SETPOINT, NOT THE DELIVERY (#516 item 1, 2026-08-29) — but
     * only in MANUAL. `feed_pump_speed_pct` is the DELIVERED feed fraction, behind the feed
     * pump lag — the retired engine published this channel as the COMMANDED value until
     * 2026-07-25 and this box was authored against that convention. Reading the delivery makes
     * every arrow click re-anchor the demand onto a lagging number: measured, eight +1 gpm
     * clicks moved the box +0.5 gpm. `feed_demand_pct` is the plant's own demand in MANUAL; the
     * delivered channel stays where it is for the five reader tiles, and is the fallback for
     * anything not publishing it.
     * IN AUTO, `feed_demand_pct` is the three-element channel's raw output, recomputed every
     * evaluation — "dances around a lot" (owner playtest, #809 item 13). The box now reads the
     * MEASURED feed flow instead, same instrument and scale as the FEED FLOW tile above it
     * (`imrsgkz4lq0`, `IN(s).fw_flow * GPM_FEED`) — HR1: the board reads the instrument, and
     * `IN()` already damps `fw_flow` (tau 2 s, DISPLAY_DAMP), which is why this box settles
     * while the raw setpoint keeps moving. `feedAutoOn()` covers both the kernel channel and
     * PWR2's `feed_coupled` fallback, same as every other AUTO/MAN read on this card. */
    imro8xhy2me: { set: function (v) { cmd({ action: 'set_feed_pump_speed', pct: v / GPM_FEED_PER_PCT }); }, get: function (s) {
      if (feedAutoOn(s)) return (IN(s).fw_flow || 0) * GPM_FEED;   // AUTO: measured FEED FLOW, not the jittery demand
      var c = CS(s); var d = c.feed_asked_pct != null ? c.feed_asked_pct : c.feed_demand_pct; return ((d != null && isFinite(d)) ? d : (c.feed_pump_speed_pct || 0)) * GPM_FEED_PER_PCT;
    } }, // SG Feed rate gpm
    /* PZR SPRAY: the box reads the operator's DEMAND, never the delivered flow (#564 item 1).
     * It read `spray_valve_pct` — which on PWR2 is DELIVERY, after the stuck-valve override and
     * the water-solid gate — so the player's own setting vanished from the box they typed it
     * into the moment the plant stopped honouring it (measured: a standing 60 % demand read 0.0
     * once the pressurizer went solid), and a stuck valve read back as 100 % the player never
     * asked for. Same law as AUX FEED THROTTLE: the plant publishes the demand,
     * the board offers it. Falls back to the delivered field for any engine that does not
     * publish a demand — the retired engine's `spray_valve_pct` IS its demand, so that path is
     * unchanged. */
    imro929i738: { set: function (v) { cmd({ action: 'set_spray', pct: v }); }, get: function (s) { return sprayDemandPct(s); } },  // spray % (DEMAND)
    imro96mj15p: { set: function (v) { cmd({ action: 'set_heater', power_pct: v }); }, get: function (s) { return heaterAskPct(s); } },             // heater %
    imrpq29jo7t: { set: function (v) { cmd({ action: 'set_auto_setpoint', channel_id: 'boron_conc', value: v, engage: true }); }, get: function (s) { var c = chan(s, 'boron_conc'); return c && c.setpoint != null ? c.setpoint : null; } }, // boron target ppm (control-layer channel setpoint)
    imrpq48hn3t: { set: function (v) { cmd({ action: 'set_charging_flow', normalized: v / GPM_CHARGING }); }, get: function (s) { return (CS(s).charging_flow_normalized || 0) * GPM_CHARGING; } }, // charging, gpm base (clamped to NUM_BOUNDS_BASE)
    imrsg8b7b9o: { set: function (v) { cmd({ action: 'set_pressure_setpoint', mpa: v }); }, get: function (s) { return CS(s).pressure_setpoint || 0; } }, // plant pressure setpoint
    // Steam dump setpoint — the secondary-cooldown handle. Sits directly under the
    // SG PRESS indication on the card so the gap between the two is legible: at power
    // the SG runs ~825 psi against a 1194 psi setpoint, which is WHY the dump is shut.
    /* In MANUAL both boxes are the valve's position demand, 0-100 % (numPct, 2026-12-09). */
    ims31tq7mgc: { set: function (v) { if (numPct({ id: 'ims31tq7mgc' })) cmd({ action: 'set_steam_dump', mode: 'manual', pct: v }); else cmd({ action: 'set_steam_dump_setpoint', mpa: v }); },
                   get: function (s) { return numPct({ id: 'ims31tq7mgc' }, s) ? (CS(s).steam_dump_manual_pct || 0) : (CS(s).steam_dump_setpoint || 0); } },
    bdAdvSp:     { set: function (v) { if (numPct({ id: 'bdAdvSp' })) cmd({ action: 'set_adv', mode: 'manual', pct: v }); else cmd({ action: 'set_adv_setpoint', mpa: v }); },
                   get: function (s) { return numPct({ id: 'bdAdvSp' }, s) ? (CS(s).adv_manual_pct || 0) : (CS(s).adv_setpoint || 0); } },
    // AUX FEED THROTTLE (#562). `pct` is the field control_kernel declares for this action,
    /* the AUX FEED THROTTLE setter went with its tile (#591 item 2) — see EXTRA_ITEMS */
    /* no auxiliary spray setter: one control, see the EXTRA_ITEMS note (#973) */
    /* RHR heat-exchanger flow split, % — the cooldown-RATE knob, captioned HX SPLIT on the
     * board since #700 with the COOLDOWN RATE readout (`bdRhrCooldownRate`, EXTRA_ITEMS)
     * beside it, so the consequence of what is typed here is visible on the same panel.
     *
     * THE CITATION HERE WAS THE RETIRED ENGINE'S (#700). It read `pwr_thermal.js:90-93`. The
     * live term is `pwr2_rhr.js:321`:
     *     duty = max(0, avail) x hx_fraction x UA x (Thot - ccw_temp_c)
     * — so the split scales the duty linearly, which is why the box is a rate knob at all, and
     * why 100 % onto a hot plant is a shock rather than a setting.
     *
     * Deliberately NOT an alignment command: the control layer excludes set_rhr_hx from the
     * 'rhr' Engineered Safety Feature arm's disarming command list, so trimming the rate does
     * not drop the auto-alignment (pwr_control.js). numberAuto() therefore leaves this box
     * editable even while RHR AUTO is lit. */
    ims3xu86zm5: { set: function (v) { cmd({ action: 'set_rhr_hx', pct: v }); }, get: function (s) { var f = CS(s).rhr_hx_fraction; return f == null ? 100 : f * 100; } },
    // Circulating-water inlet temperature. Sits next to the COND VAC readout because vacuum
    // is the variable it moves: raise the water temperature and the condenser can only pull
    // down to a warmer saturation, so the vacuum falls and the sourced C-9 ladder comes to
    // meet you.
    //
    // THE OLD PROSE HERE WAS THE RETIRED PLANT'S AND WAS WRONG TWICE ON THIS ONE (#591 item 1).
    // It promised that the RHR sink rises with it; and that "output falls at the same steam flow",
    // which was false here until #968 and is true since: MEASURED, hot full power, 100.0 MWe at
    // 50 degF, 95.3 at 77, 93.9 at 85, reactor power unchanged. pwr2_rhr carries its own component-cooling temperature (95 degF) that
    // does not read this at all, so no cooldown floor moves. What DOES happen is the ladder:
    //   50 degF (design) 2.40 in Hg -> 76 degF C-9 PERMISSIVE LOST (5.0) -> 85 degF, the box's
    //   ceiling, 6.5. The C-9 removal point (7.6) is NOT reachable from this box alone.
    ims3v42jghn: {
      set: function (v) { cmd({ action: 'set_condenser_cw_temp', c: v }); },
      get: function (s) { var c = CS(s).cw_inlet_temp_c; return c == null ? null : c; }
    }
  };

  // ================================================================ VALUES (indications)
  // fn(s) -> display text (unit stays as authored on the item).
  var VALUES = {
    // --- ECCS (merged HPI/LPI): ONE pump on a dedicated RWST-sourced train (owner ruling
    //     2026-07-22, pwr_primary.js:56-60) — NOT the charging pump doing double duty, which
    //     is what justifies the two systems reading on different flow scales. ---
    /* ECCS INJECTION flow, captioned INJ FLOW on the board since #705. THIS FUNCTION IS
     * CORRECT AND IS DELIBERATELY UNCHANGED: `hpi_flow` is emergency injection only
     * (pwr2_true_state), so a shutdown cooldown reads 0 GPM for the whole of Mode 4 and
     * Mode 5 — not a dead channel, an honest zero. Measured with RHR aligned at a 25 % split:
     * rhr_active true, eccs_mode 'rhr', rhr_running true, hpi_flow 0.
     * Do not "fix" this by folding Residual Heat Removal circulation into it: that flow is a
     * lineup FRACTION with no pump hydraulics behind it, so it has no gallons-per-minute
     * figure to fold, and putting one here on GPM_HPI's injection scale would render the
     * plant's 1,000 gpm floor as roughly 355 gpm — a number meaning nothing on either side. */
    ims3w1cb6jc: function (s) { return dQ((IN(s).hpi_flow || 0) * GPM_HPI); },   // ECCS flow (true hpi_flow)
    ims3w1lj7n6: function (s) { return dP(IN(s).hpi_discharge_pressure || 0); },  // ECCS discharge (true pump head)
    // Which alignment that one pump is in: RHR when the hot-leg suction valve is open, else
    // HPI/LPI by pressure regime, else off (pwr_engine.js:320). This is the readout that
    // makes the single-pump/two-suctions arrangement legible on the board.
    // CS, not IN: the engine publishes eccs_mode in control_state only (pwr_engine.js:592) —
    // reading instruments here left the readout at 'OFF' forever, including the shipped
    // Mode 5 lineup that spawns RHR-aligned (#235).
    /* THE POST-RESET LATCH, DRAWN (2026-12-14, inventory row #35). After an SI reset the plant holds every
     * automatic SI start off until the reactor trip is reset (P-4 clears; WTSM 12.3.2.3, pwr2_protection
     * `si_rearm_block`). That was an invisible state with a real consequence: a second leak would start no
     * pump. While it stands the board says so in two places, both yellow, in the active register: the MODE word
     * reads BLOCKED (Learning: NO AUTO) and the AUTO lamp above it reads RESET TRIP (Learning: RESET SCRAM) —
     * "AUTO BLOCKED, RESET TRIP" split across the two, because MEASURED at 1440x900 the MODE readout holds about
     * ten characters and the full phrase ran 157 px across the ACCUMULATORS card. The shell publishes the state
     * as `si_rearm_blocked`. Absent field (the retired engine, an old recording) = the plain mode word. */
    ims3w61jjbi: function (s) {
      var cs = CS(s);
      /* only while the pumps are not running: after a START the word is the pumps' own again (critic round 1) */
      var md = String(cs.eccs_mode || 'off').toLowerCase();
      if (rearmBlocked(s) && (md === 'standby' || md === 'off')) return { text: REG() === 'industry' ? 'BLOCKED' : 'NO AUTO', color: BD_WARN };
      /* SI latched, pumps held off in MAN (critic round 2): a caution, Learning NOT AUTO */
      if (md === 'man') return { text: REG() === 'industry' ? 'MAN' : 'NOT AUTO', color: BD_WARN };
      /* asked to run and the bus is dead: red, the same word in both registers */
      if (md === 'no power') return { text: 'NO POWER', color: NIS_TRIP_COLOR };
      return { text: String(cs.eccs_mode || 'off').toUpperCase(), color: BD_OK };
    },
    // AFW flow (true afw_flow). THE FULL SCALE COMES FROM THE PLANT (#557): `afw_flow` is
    // normalized 1.0 at the running plant's own AFW rating, and the two shipped plants do not
    // share a basis — the retired engine normalizes on RATED FEED (1.0 = 640 gpm, full AFW
    // being 0.15 of it = 96 gpm), PWR2 on AFW's own sourced rating (1.0 = 86.2 gpm). Holding
    // the retired basis as a literal here made the gauge read 213 gpm against 28.8 gpm
    // delivered on PWR2, 7.40x, with charging and letdown beside it literal to 1 % so nothing
    // cued the operator. GPM_AFW survives as the fallback for a snapshot that publishes no
    // scale — an old recording replayed through this driver, where the retired basis is right
    // by construction. An engine BRANCH here would have been the wrong shape: this file is
    // deliberately engine-agnostic and would rot again at the next plant.
    imrmstovyli: function (s) { return dQ((IN(s).afw_flow || 0) * (CS(s).afw_flow_gpm_full || GPM_AFW)); },
    imrmsu1bl4r: function (s) { return dP(IN(s).afw_discharge_pressure || 0); },  // AFW discharge (true pump head)
    // AFW pump state. The V2 board draws no AFW pump — the card is the pump — so this is
    // its run light, and it reads pump DEMAND (afw_pump_demand), not delivered flow. With
    // the block valve shut it says RUNNING while FLOW reads 0 and DISCG pins to the
    // 1500 psi shutoff head. That divergence is the TMI-2 lesson and HR1 forbids softening
    // it, so the word stays "RUNNING". STANDBY vs SECURED separates "armed, waiting on a
    // low-level signal" from "the operator stopped it and disarmed the auto-start".
    /* HOLDING (owner playtest, 2026-12-09 — "the status says it's running but its not"): at power
     * the AUTO level hold keeps the valve SHUT, because SG level (65 %) is far above its 33 %
     * band. Measured full stack: pump running, afw_throttle_pct 0, flow 0. That is the
     * CONTROLLER's demand, a control-state fact, so naming it does not soften HR1: a pump
     * running into a shut BLOCK valve (throttle > 0, flow 0) still reads RUNNING, as above.
     * HOLDING is the word the SG FEED panel already uses for its own hold. */
    /* ...ONLY WHILE THE LEVEL CHANNEL IS ENGAGED (critic round 1, 2026-12-09). HOLDING names the
     * controller's choice; with `afw_level` disengaged nothing is holding anything, and a shut
     * throttle with SG level falling toward dryout must not read as a controller at work. Then
     * the pump is simply RUNNING, and FLOW 0 beside it says the rest. */
    ims3xw3vue6: function (s) {
      var lvl = chan(s, 'afw_level');
      if (IN(s).afw_pump_running && lvl && lvl.engaged && CS(s).afw_throttle_pct !== undefined &&
          CS(s).afw_throttle_pct <= 0) return 'HOLDING';
      if (IN(s).afw_pump_running) return 'RUNNING';
      return afwArmed(s) ? 'STANDBY' : 'SECURED';
    },
    // PORV position light — the COMMANDED state, not the disc. This is the TMI-2 lie: it
    // reads CLOSED while a stuck valve keeps venting, and the tailpipe temperature below is
    // the direct tell. The DRAWING beside it is a cutaway and shows the real disc and flow (owner, 2026-12-25, amending #943's
    // "943 yes"; see DR). This WORD stays on the command: TMI-2 in 1979 had no disc-position or
    // flow indication on the relief line (post-TMI plants do: NUREG-0737 II.D.3; DESIGN_COMPANION 8.44).
    // The code safeties' status word, the PORV word's style: OPEN yellow, SHUT the authored green (see safetyLifting).
    bdSafetyStatus: function (s) { var o = safetyLifting(s); return { text: o ? 'OPEN' : 'SHUT', color: o ? BD_WARN : BD_OK }; },
    // The relief tank's pressure (owner request 2026-12-12), the INSTRUMENT. Authored green throughout: no alarm
    // setpoint is sourced, so no colour claims one. Normal 3 psig; the disc blows at 100 and it falls to about 0.
    bdPrtPress: function (s) { var g = IN(s).prt_pressure; return g == null ? null : { text: dP(g), unit: U() === 'SI' ? 'MPa g' : 'psig' }; },
    /* Containment pressure (#100), the INSTRUMENT, as gauge. Authored green: the alarms that own its setpoints
     * are on the alarm panel, and no colour here claims one. */
    bdCtmtPress: function (s) {
      var p = IN(s).containment_pressure; if (p == null || !isFinite(p)) return null;
      var g = p - 0.101325; if (Math.abs(g) < 0.0005) g = 0;
      return U() === 'SI' ? { text: (g * 1000).toFixed(0), unit: 'kPa g' } : { text: (g * 145.038).toFixed(Math.abs(g * 145.038) < 99.95 ? 1 : 0), unit: 'psig' }   /* three figures: the widest fits beside its caption with its HI tag */;
    },
    ims2jf7fv7m: function (s) {   // OPEN reads yellow (#825, owner 2026-11-03), CLOSED keeps the authored green
      var t = String(IN(s).porv_indicator || 'closed').toUpperCase();
      return { text: t, color: t === 'OPEN' ? BD_WARN : BD_OK };   // CLOSED must return to the authored green (TMI-2: closed looks normal)
    },
    // PZR temperature + live heater power (EXTRA_ITEMS pair, #237). Heater reads the
    // engine's ACTUAL output (heater_power_frac) — under AUTO this is the proportional
    // controller's live demand, which the panel's editable % box shows greyed.
    ims5gq44zgr: function (s) { return dT(satTempC(IN(s).primary_pressure)); },
    ims5gprvl7n: function (s) { return r0(CS(s).heater_power_pct || 0); },
    imro6qpci2d: function (s) { return dTd(IN(s).thot - IN(s).tcold); },   // leg dT (a DIFFERENCE - see the tempd family)
    // RCP FLOW, % of rated (#350 item 17). Colour is the LOW-FLOW TRIP ladder, not a generic
    // band: green above the trip, amber in the margin, red once the trip setpoint is crossed
    // — read out of the live protection table so a retune moves the readout with it. The
    // natural-circulation band (a few percent) therefore reads RED, which is correct: flow
    // that low IS a tripped plant, and saying otherwise would be the #236 class of lie.
    imsgteavgid: function (s) {
      var v = IN(s).rcs_flow;
      if (v == null || isNaN(v)) return { text: '—', color: '#7f95a5' };
      var sp = tripRows(s, 'rcs_flow').map(function (r) { return r.setpoint; })[0];
      if (sp == null) return { text: v.toFixed(0), color: BD_OK };
      /* MODE-AWARE, as the Tavg tile is (#923): in Mode 4 and Mode 5 the pumps may be secured by
       * design (shutdown cooling on RHR), so low flow there is a lineup, not an alarm. */
      if (coldModes(s)) return { text: v.toFixed(0), color: '#9fb3c4' };
      var col = v <= sp ? '#ff6a4d' : (v < sp + 5 ? BD_WARN : BD_OK);
      return { text: v.toFixed(0), color: col };
    },
    // PZR SPRAY FLOW, % of maximum (#350 item 1). Amber whenever spray is being CALLED FOR
    // and is not arriving — the demand is up and the delivery is not — because that gap is
    // the whole reason this indication exists and it is invisible on the demand box alone.
    imsgt6qmdgx: function (s) {
      var v = IN(s).pzr_spray_flow;
      if (v == null || isNaN(v)) return { text: '—', color: '#7f95a5' };
      /* THE DEMAND, not the delivery (#564 item 1) — reading the delivered flow here made
       * `asked && v < 20` an identity that can never be true, so the one state this readout
       * exists for rendered as "nothing to see", in green. */
      var asked = (sprayDemandPct(s) || 0) > 2, why = SPRAY_WHY[CS(s).spray_no_flow];
      /* asked for and nothing can flow: the reason in place of the 0 (#973). From the charging pumps a small number is right. */
      if (why) return { text: why, unit: '', color: BD_WARN, wordsAt: 884 };   // 884: the left edge of the PZR SPRAY label
      return { text: v.toFixed(0), color: (asked && v < 20 && CS(s).spray_source !== 'charging') ? BD_WARN : BD_OK };
    },
    // SUR, DPM (#271). NOT a log channel and it has no trip. The `sur_high` ALARM at 1.0 is
    // amber on every plant. RED is the rod-withdrawal INTERLOCK — a command block rather than a
    // scram, so red means "the withdrawal block is on", not "you are about to trip" — and it is
    // drawn ONLY when the RUNNING plant actually has that interlock (#572). PWR1 does, at
    // 1.5 DPM. PWR2 does NOT and never did: the evidence pass found no startup-rate rod stop in
    // the corpus, and its sourced stops (power-range 103 %, intermediate-range 20 %, the delta-T
    // pair) are flux and temperature functions that this readout does not show. Painting red
    // there promised protection the plant does not have — measured, 10.00 DPM with 90
    // withdrawals accepted.
    imro6qsncb9: function (s) {
      var v = IN(s).startup_rate || 0;
      var text = v.toFixed(2);
      if (+text === 0) text = '0.00'; else if (v > 0) text = '+' + text;   /* zero has no sign: "-0.00" read as falling (2026-12-22) */
      var blk = surBlockDpm(s);
      var color = (blk != null && v >= blk) ? NIS_TRIP_COLOR
                : v >= surAlarmDpm() ? SR_HANDOFF_COLOR
                : (v > SUR_SHUTDOWN_POSITIVE_DPM && reactorShutDown(s)) ? BD_WARN   /* #904 */
                : SR_NORMAL_COLOR;
      return { text: text, color: color };
    },
    imro6qutiht: function (s) {                                                                          // source range cps
      var sr = IN(s).source_range;
      // Amber at the SR high-flux CAUTION (pwr_control 'sr_high_flux', 5e4 cps): the cue to
      // finish the SR→IR handoff and secure the SR detector. RED at the 1e5 cps trip that ends
      // the ascent — which the readout never showed, so the caution and the scram looked alike.
      // Grey once the detector is secured: `sr_high` is `condition: 'sr_energized'`, so after
      // the handoff there is no live limit on this channel at all.
      // AND SINCE #598 item 8, GREEN MEANS "this is the range you should be reading". The
      // energized test above was already most of that for the source range — a secured detector
      // is exactly a range you are no longer on — so the only thing added here is the band's
      // lower edge, for a channel reading below its own scale. The amber is unchanged and is
      // the owner's stated exception: the source range alone warns BEFORE its handoff.
      var live = !!IN(s).sr_energized;
      var trip = nisArmed('source_range', 'high', s);
      var inUse = live && nisInUse(sr, CS(s).nis_sr_inuse_cps);
      var color = (sr != null && isFinite(sr) && trip != null && sr >= trip && live) ? NIS_TRIP_COLOR
                : !inUse ? NIS_IDLE_COLOR
                : (sr != null && isFinite(sr) && sr >= SR_HANDOFF_CPS) ? SR_HANDOFF_COLOR
                : SR_NORMAL_COLOR;
      /* OUT OF SERVICE READS AS A DASH, NOT A LIVE 1.0 cps (#757). De-energized, the true
       * count rate is 0 (`sr_counts_cps`, pwr2_true_state.js), but the log-scale instrument
       * model floors its PUBLISHED reading at the channel's own range minimum — `source_range:
       * {range:[1,1e6], log:true}` in pwr_config.js, because a log scale cannot carry zero —
       * so the tile was handed a real `1` and drew it as a plausible live count. `live`
       * (`sr_energized`) already told this function the channel is secured; only the TEXT
       * was ignoring it. MEASURED headless on `hot_full_power` (SR long since secured):
       * before, "1.0e0 cps"; after, "—". Unit blanked too, same idiom as `ims2jva1ff5`
       * (boron) and `bdRhrCooldownRate` above — a dash does not get a stray unit hung off it.
       * This is NOT the `dead`-instrument-failure case (any instrument can be failed dead via
       * the Failures tab, bottoming at its own range floor) — that is the taught HR1
       * deception and is deliberately left showing the fabricated reading; `sr_energized`
       * only ever reflects the plant's own de-energization, never an injected failure. */
      if (!live) return { text: '—', unit: '', color: color };
      return { text: fmtExp(sr), color: color };
    },
    // IR amps (log scale, like SR). The `ir_high` trip at 1.67e-3 A is the middle rung of the
    // startup net and was completely invisible: the readout was a plain number, so the trip that
    // catches a missed block gave no warning at all.
    //
    // GREEN NOW MEANS "READ THIS ONE" (#598 item 8), and for this channel it is the whole
    // change rather than a refinement. Coloured by trip proximity, the intermediate range read
    // GREEN at cold shutdown on 1.0e-11 A — the bottom of its own scale, an instrument not yet
    // on line — and drew hot full power's 2.0e-3 A (2.5e-3 A since #844 moved the top), PEGGED at its range top and four decades
    // past anything worth reading, as an ordinary live indication. Both measured. The band is
    // the plant's own P-6..P-10 pair (see pwr2_true_state); a plant that does not publish it
    // keeps the old trip-proximity colouring exactly.
    imro6rctcgm: function (s) {
      var ir = IN(s).intermediate_range;
      var trip = nisArmed('intermediate_range', 'high', s);
      var band = CS(s).nis_ir_inuse_a;
      if (!band) return { text: fmtExp(ir), color: nisLogColor(ir, trip, trip != null) };
      // RED STILL WINS. An armed trip you are standing on is not a "wrong range to be reading"
      // — it is the reason to look. Only the trip is allowed to outrank the band.
      if (ir != null && isFinite(ir) && trip != null && ir >= trip) {
        return { text: fmtExp(ir), color: NIS_TRIP_COLOR };
      }
      return { text: fmtExp(ir), color: nisInUse(ir, band) ? SR_NORMAL_COLOR : NIS_IDLE_COLOR };
    },
    /* Rod steps. The unit comes from the group's OWN max_steps rather than the authored "/912":
     * the scale is the engine's declaration, so printing a bank's steps under a label from a
     * different engine would claim a rod position that does not exist.
     *
     * ⚠ THE FALLBACK WAS THE RETIRED ENGINE'S NUMBER, UNDER A COMMENT ASSERTING IT WAS CURRENT.
     * These read `|| 912` beneath a line saying "on the current engine max_steps IS 912" — true
     * of `pwr_engine` and false of the shipped plant, whose bank is 627. It never actually
     * rendered, because both engines publish `max_steps` on every rod-group record; but a stale
     * literal sitting behind a comment that claims it is live is precisely how the same number
     * reached the trend chart's rod lanes and drew a bank on its stop at 69 % of the lane (#707).
     * Resolved through `bankFullScale`, which types no bank size at all — see its comment. */
    imrpk4pjcpd: function (s) { var g = rodGroup(s, 'control_rods'); return g ? { text: String(g.steps), unit: '/' + bankFullScale(g) } : '0'; },
    imrpnzfsfcx: function (s) { var g = rodGroup(s, 'shutdown_rods'); return g ? { text: String(g.steps), unit: '/' + bankFullScale(g) } : '0'; },
    // ---- steam-side indications, authored in the 2026-08-05 diagram (#371) ----
    // Read positionally off the board: each sits beside the valve it reports, and the
    // builder's copied names ("STEAM TURB FLOW" on three of them) do NOT identify them.
    imsguptyg16: function (s) { return r0(IN(s).adv_valve); },          // ADV position — beside the ADV valve, SG side of the MSIV
    imsgunuyvon: function (s) { return r0(IN(s).steam_dump_valve); },   // condenser-dump position — beside that valve, downstream
    imsgupfprkp: function (s) { return r0(IN(s).steam_flow * 100); },   // turbine steam flow, % of rated — at the TCV/turbine inlet
    // SG saturation temperature. dT(), NOT bare r0(): this returned raw °C under the item's
    // authored "F" unit from its 2026-08-05 birth — 274 °C rendered as "274 f" against a correct
    // 525 °F on the STEAM tile. Found on the PWR2 hookup, present on both engines. The one drawing of
    // this number since 2026-12-22: the STEAM tile's copy is in DOC_REMOVE.
    imsgt98wjjc: function (s) { return dT(satTempC(IN(s).steam_pressure)); },
    // The two CVCS flows the authored doc replaced (the old readouts were deleted).
    // gpm via GPM_CHARGING/GPM_LETDOWN like every RCS-side flow: these rendered the raw
    // frac/s (#408 real currency, ~6.8e-5 at NOP) through r0(), which rounded every CVCS
    // flow the plant can make to 0 — both boxes read zero always, at full charging too.
    imsgti1p0rm: function (s) { return dQ((IN(s).charging_flow || 0) * GPM_CHARGING); },
    imsgti0gnpf: function (s) { return dQ((IN(s).letdown_flow || 0) * GPM_LETDOWN); },
    imrppeh5hkb: function (s) { return r0(IN(s).mwe_output); },                                         // generator MW
    imrppej8ulo: function (s) { return r0(IN(s).governor_valve); },                                     // governor %
    // Steam dump status. AUTO IS TWO CONTROLLERS on PWR2 (#629) and the word says which: TAVG
    // ignores the DUMP SETPOINT box beside it, PRESS holds the secondary on it. `NORMAL` said
    // neither, on a card whose setpoint box was an orphan on every plant a player heats up.
    // The retired engine publishes no `steam_dump_mode`, so it keeps the old word.
    imrppq5r7kw: function (s) {
      var m = CS(s).steam_dump_mode;
      /* MANUAL (2026-12-09): the demand, or why it moves nothing — C-9 (condenser vacuum)
       * gates the dumps in every mode, and a manual demand held shut by it must say so. */
      /* C-9 IN AUTO TOO (OWNER, 2026-12-14: "Make the dump-interlock change"): AUTO read TAVG / STM PRESS
       * while C-9 held the valves shut, so a lost condenser showed only in MAN. C-9 outranks P-12 here:
       * it is the condenser, not a temperature, and it gates every mode. CLOSED keeps its word (the
       * operator shut the dump). The retired engine publishes no mode and never reaches this. */
      if (m !== undefined && m !== 'off') {
        /* #874: C-9 has two terms; the word names the one that blocks (an old snapshot with no
         * cause keeps NO VACUUM) */
        if (CS(s).steam_dump_c9 === false) return { text: CS(s).steam_dump_c9_cause === 'circ_water' ? 'NO CIRC WTR' : 'NO VACUUM', color: BD_WARN };
      }
      if (m === 'manual') return 'MAN ' + Math.round(CS(s).steam_dump_manual_pct || 0) + '%';
      if (CS(s).steam_dump_p12) return { text: 'LO TAVG', color: BD_WARN };   // P-12 is holding it shut (#893)
      /* RAMPING IS THE DUMP DOING THE WALK, so it needs the dump OPEN (2026-12-16). `steam_dump_ramping` is only the
       * WORKING setpoint still stepping down to the target; when something else cools the plant faster than the walk
       * (MEASURED: hot zero power, both aux feed pumps at full manual flow, 145 psi lower target) steam pressure runs
       * under that setpoint, the valve stays shut, and the card read RAMPING over a 0 % opening for the whole 1103 s
       * walk (11,033 of 11,033 cycles). Graded on the number the opening tag beside the valve draws (imsgunuyvon,
       * r0 of the INDICATED position, Hard Rule 1), so the word and the tag can never disagree; shut, the controller is
       * in steam-pressure mode with nothing to vent, which is what STM PRESS already says at hot standby.
       * LATCHED, NOT A BARE ROUNDING (critic round 1): with one aux feed pump throttled to 30 % the valve hovered at the tag's
       * 0/1 boundary and the word flipped 187 times in the 1103 s walk (about every 6 s). It lights at 1 % open and drops when
       * the valve is back at or under 0.5 % (the tag drawing 0), so it never reads RAMPING over a 0: 46 flips there now, the
       * valve genuinely cycling (a 2 % threshold gave 32 but missed a normal hot-zero-power walk 30 s in, which sits near 2 %);
       * evaluated every call so a stale latch cannot carry into the next walk. */
      var dumpOpen = hyst('dumpword', IN(s).steam_dump_valve || 0, 1, 0.5);
      if (m === 'pressure') return CS(s).steam_dump_ramping && dumpOpen ? 'RAMPING' : 'STM PRESS';   // 2026-09-28 ruling
      if (m === 'tavg') return CS(s).steam_dump_c7 === true ? 'ARMED' : 'TAVG';   // #881: armed until AUTO resets it
      /* CLOSED, not MANUAL (critic round 2, 2026-12-09): with a MAN button on the card, "MANUAL"
       * appeared exactly when MAN was dark. Only a plant that publishes the mode says CLOSED; the
       * retired engine keeps its old words below. */
      if (m === 'off') return 'CLOSED';
      if (CS(s).steam_dump_auto) return 'NORMAL';
      return (CS(s).steam_dump_pct || 0) > 0 ? 'DUMPING' : 'MANUAL';
    },
    ims89lnqmip: function (s) { return feedStatus(s); },                                              // SG feed controller status (#214)
    bdSealInjection: function (s) { return sealInjectionText(s); },                                   // seal injection delivered, gpm
    bdLetdownStatus: function (s) { return letdownStatus(s); },                                        // letdown status word (#624 item 24)
    bdTrefDev: function (s) {                                                                          // Tavg - Tref (#818)
      var v = IN(s).tavg_tref_dev;
      if (v == null || !isFinite(v)) return { text: '—', unit: '' };
      /* ONE DECIMAL, not the tempd family's whole degrees (#818 review): the amber band starts at
       * 0.8 degC = 1.44 degF, so "+1" could sit either side of it. */
      var fm = fam('tempd'), d = fm ? fmtNum(fm.to(v), 1) : null;
      if (d == null) return { text: '—', unit: '' };
      var sgn = (+d > 0) ? '+' : '';
      if (+d === 0) d = '0.0';   /* never '-0.0' — the paired-string trap (#436) */
      /* amber outside the rod controller's own lockup band (the board's Tavg-band constant) */
      var band = (_CTL.TAVG_DEADBAND_C || 0.8);
      /* no Tavg program below Mode 3 (#923): a cold plant 108 degF under the no-load Tref is the lineup */
      if (coldModes(s)) return { text: sgn + d, unit: uStr('tempd', 'F'), color: '#9fb3c4' };
      return { text: sgn + d, unit: uStr('tempd', 'F'), color: hyst('tref', Math.abs(v), band, band * 0.8) ? BD_WARN : '#9fb3c4' };
    },
    bdDtMargin: function (s) { return dtMargin(s); },                                                  // core ΔT margin, OTΔT/OPΔT (#311)
    imrppyp0wfo: function (s) { return accN2Press(s); },   // accumulator N2 cover-gas pressure
    imrppztrng1: function (s) { return IN(s).accumulators_discharging ? 'INJECTING' : (accIsolated(s) ? 'ISOLATED' : 'ARMED'); }, // accumulator status
    imrpq0n2ujv: function (s) { return r0(accFill(s)); },                                               // accumulator fill %
    ims3wy5oym4: function (s) {                                                                          // boron status (+ dose countdown)
      return { text: boronStatusText(s), color: boronStatusColor(s) };
    },
    // ADV position (#371). No VALUE_UNIT entry — % is unit-neutral, and a conversion
    // layer that touched it would be worse than none (board_check pins that).
    bdAdvPct: function (s) { return r0(IN(s).adv_valve); },
    /* RHR COOLDOWN RATE (#700). `tavg_rate` is the indicated Tavg differentiated and damped
     * (engines/pwr/pwr_instruments.js), published in °C/hr, and it is the SAME channel the
     * `cooldown_rate_high` / `heatup_rate_high` alarms act on at ±55.6 °C/hr — so the player
     * now watches the number the annunciator is watching, which nothing on the board showed.
     *
     * MEASURED live on PWR2 rather than assumed from the retired plant: the channel is present
     * and non-null on the shipped engine (5.65 °C/hr on a freshly booted hot plant still
     * settling). On a plant holding temperature it wanders about ±3 °F/hr — it is a derivative,
     * so that band is its noise floor and not the plant moving.
     *
     * `dTd`, NOT `dT` — a RATE of temperature converts x9/5 with NO 32° offset (the `tempd`
     * family). Getting this wrong would print a cooling plant as heating.
     *
     * THE UNIT IS BUILT HERE rather than left to the item's authored `unit: 'F/hr'`, and the
     * reason is the SI toggle: `uStr` returns the family's unit for the active mode ('F' in US,
     * 'C' in SI) and the '/hr' is appended to whichever it is. Left to the authored string the
     * tile would print "C" in SI mode and lose the per-hour entirely, or print "F/hr" over a
     * °C/hr number. Same idiom as ui/app.js's own series formatter for this channel. */
    bdRhrCooldownRate: function (s) {
      var v = IN(s).tavg_rate;
      if (v == null) return { text: '—', unit: '' };
      /* UNDER 4 °F/hr IT READS 0 (#923): that is the gauge's own wander on a plant holding steady (MEASURED full stack, 1x and
       * 60x, 5 to 100 % power, Hot Standby, on RHR: within 3.98). It flickered -1 / 0 / 1 all the way through a steady run. The
       * alarms and the walkthrough grade the channel itself, at 27 and more. */
      return { text: dTd(Math.abs(v) < 4 / 1.8 ? 0 : v), unit: uStr('tempd', 'F') + '/hr' };
    },
    /* Boron chemistry — a LIVE CONTINUOUS READING since 2026-09-11 *(OWNER RULING,
     * 2026-09-10, option B, #698)*, where it used to print the lab's grab-sample result
     * (`boron_sample` / `SAMPLING…` while `boron_sample_pending`).
     *
     * IT READS THE CHANNEL THE DOSE CONTROLLER ALREADY TRUSTS, which is what makes this a
     * display change and not a new instrument: `instruments.boron_analyzer` is the
     * `boron_conc` channel's process variable and its setpoint-capture source
     * (pwr_control.js), and it has been published all along with `pvDisplay:false` keeping it
     * off the Automate tab. MEASURED on this tree, PWR2 at full power diluting 88.4 ppm over
     * 60 plant-minutes: max |analyzer − true| = 2.08 ppm, typically 1.0–1.5 ppm, against the
     * 88 ppm the grab sample was stale by at the end of the same hour.
     *
     * THE FIELD NAME IS `boron_analyzer`, NOT `boron`, and that is worth stating because
     * pwr2_instruments declares the channel as id `boron` (src `boron_ppm`) — the shell
     * renames it on the way into the snapshot. MEASURED rather than read off either file:
     * `getInstruments().boron` is undefined and `.boron_analyzer` is 612.19 against a true
     * 612.27 on a settled plant.
     *
     * The unit is returned EXPLICITLY rather than left to the item's authored `unit: 'ppm'`,
     * which is the V1/V2 trap this function was already carrying: the text used to bake the
     * unit in and the authored item added a second one, rendering "734 PPM ppm". Blank unit
     * on the dash so a dead channel does not get a stray 'ppm' hung off it. */
    ims2jva1ff5: function (s) {
      var v = IN(s).boron_analyzer;
      return v != null ? { text: String(r0(v)), unit: 'ppm' } : { text: '—', unit: '' };
    },
    // Condensate polisher: there is no polisher model, so this cannot report resin condition.
    // It reports the one thing that IS modeled — whether condensate is flowing through it —
    // instead of the hard-coded 'NORMAL' it displayed until 2026-07-25.
    // FAILED is the three_mile_island start's scripted polisher failure (owner ruling 2026-10-10,
    // `condensate_polisher_trip` in pwr_control.js) — indicator only, read off the control
    // layer's active failures because no engine field exists to carry it.
    imrqrouhrdr: function (s) {
      var af = (s && s.active_failures) || [];
      for (var i = 0; i < af.length; i++) {
        if (af[i].id === 'condensate_polisher_trip') return { text: 'FAILED', color: BD_WARN };
      }
      // an OBJECT on every path: a bare string leaves the last colour standing, so the
      // amber would outlive a cleared failure. BD_OK is the item's authored green.
      return { text: IN(s).condensate_pump_running ? 'IN SERVICE' : 'STANDBY', color: BD_OK };
    },
    // Condenser vacuum, inHg. Two readouts on the V2 board: on the condenser itself, and
    // on the CONDENSER COOLING card next to the circulating-water temperature that drives
    // it — the pairing is the point, since vacuum is the variable that CW temperature moves.
    imrqzuhzre3: function (s) { return dV(IN(s).condenser_vacuum); },  // condenser vacuum (mimic)
    ims3xp168iy: function (s) { return dV(IN(s).condenser_vacuum); },  // condenser vacuum (cooling card)
    imrr1gwi93j: function (s) { return dP(IN(s).steam_pressure); },  // SG pressure
    bdTurbRpm: function (s) { return r0(IN(s).turbine_rpm); },
    bdSgPress: function (s) { return dP(IN(s).steam_pressure); },    // the same channel, inside the vessel
    imrr4fnxhlc: function (s) { return dT(IN(s).thot); },  // T-hot
    imrr4g29a7c: function (s) { return dT(IN(s).tcold); },  // T-cold
    imrsgch20pv: function (s) {                                                                          // PORV tailpipe temp
      // The direct tell in the TMI-2 sequence: a seated PORV leaves the tailpipe at a fixed
      // 122 °F (50 °C) ambient (no seat leak is modelled); a passing (stuck-open) valve pegs it at 482 °F (250 °C).
      // The 1979 crew had this reading and misread it — so make the elevation legible: amber
      // once it climbs clear of baseline (issue #105 #6). SR_NORMAL_COLOR is the authored green.
      var c = IN(s).porv_tailpipe_temp;
      if (c == null) return null;
      return { text: dT(c), color: c > 100 ? SR_HANDOFF_COLOR : SR_NORMAL_COLOR };
    },
    // SG feed rate: MEASURED feed flow, not pump demand. This read control_state
    // feed_pump_speed_pct until 2026-07-25, so it showed what was asked for rather than what
    // the plant delivered — the indication stayed at demand through a feed-pump trip.
    imrsgkz4lq0: function (s) { return dQ((IN(s).fw_flow || 0) * GPM_FEED); },   // SG feed rate
    // Main steam line flow — the TOTAL SG draw (turbine + dump + safeties), which is what
    // feed has to match. NOT the `steam_flow` instrument: that is governor/turbine flow only
    // and reads ~0 whenever the turbine is offline and the dump is carrying the plant — the
    // same blind spot that had the three-element channel commanding zero feed through a
    // turbine trip (#206). Same GPM_FEED scale as the feed indication above it. HR1: reads
    // the instrument, so a failed transmitter lies here exactly as it does to the channel.
    //   V2 shows it twice: at the SG steam head on the mimic, and — the one that matters —
    // directly above FEED FLOW on the STEAM GEN FEED card, so matching the two in MANUAL is
    // a visual comparison rather than arithmetic.
    ims31ngjkf8: steamFlowDisp,   // steam flow (SG head)
    ims3wm0d0bu: steamFlowDisp    // steam flow (feed card)
  };

  function steamFlowDisp(s) {
    var f = IN(s).sg_steam_flow;
    return f == null ? null : dQ(f * GPM_FEED);
  }

  // SR→IR handoff cue: turn the source-range indication amber at the SR high-flux caution
  // (matches pwr_control 'sr_high_flux' = 5e4 cps), prompting the operator to secure the SR
  // before its 1e5 cps trip. SR_NORMAL_COLOR is the authored green on the SR indication item.
  var SR_HANDOFF_CPS = 5.0e4, SR_HANDOFF_COLOR = '#D9A441' /* --caution */, SR_NORMAL_COLOR = '#5aad7c';
  var NIS_TRIP_COLOR = '#ff6a4d' /* --critical, the tiles' trip red */;
  var NIS_IDLE_COLOR = '#7f95a5' /* the tiles' "acceptable" grey — no live limit to run into */;

  // ---- NIS threshold indication (#271) ----------------------------------------------
  // The startup net ladders P-10 (10 %) < IR high (~20 %) < PR low setpoint (25 %). #267 made
  // the PR rung visible on the power tile; these are the other two, plus the startup rate.
  // They are `value` items — bare log-ranging numbers with no region model to paint a band on —
  // so the indication is the COLOUR OF THE NUMBER, on the same mechanism the SR readout has used
  // for the handoff cue since #105.
  //
  // Driven by ARMED protection, like the tiles: a blocked or non-live trip has no colour, because
  // there is nothing there to run into. `ir_high` is blockable above P-10 and the startup net
  // expects you to block it; `sr_high` carries `condition: 'sr_energized'` and dies with the
  // detector. Colouring a defeated trip would teach the opposite of what the block accomplished.
  //
  // On a LOG channel "approaching" cannot be a percentage — 50 % of 1.67e-3 A is half a decade
  // short and reads as nowhere near. NIS_NEAR_DECADES is how close in DECADES counts as amber.
  var NIS_NEAR_DECADES = 0.5;
  // Resolved LAZILY, not captured. `_PROT` is a `var` assigned further down the file, so reading
  // it at this point would take `undefined` — the same load-order trap tile() already documents.
  function surAlarmDpm() { return alarmSp('sur_high', 1.0); }
  /* THE STARTUP-RATE WITHDRAWAL BLOCK, IF THE RUNNING PLANT HAS ONE (#572).
   *
   * This read `_PROT.interlocks` and fell back to a literal `1.5`, and BOTH halves were wrong
   * for PWR2. `_PROT` resolves to the pwr table whichever plant is running (see its definition),
   * so the lookup did not miss and reach the fallback — it FOUND the retired plant's interlock
   * and drew its band. Measured on PWR2: the plant reached 10.00 DPM, 6.7x that band, across 90
   * consecutive withdrawal commands with none refused, because PWR2 has no startup-rate
   * interlock and never did. Exactly the #557 class — a constant right for one plant, read by a
   * board that is engine-agnostic by design.
   *
   * It reads the LIVE snapshot now: the kernel publishes each interlock's instrument, blocks
   * list, direction and (since this change) its setpoint. A plant with no such interlock
   * returns null and the readout draws no block band — which is the honest answer, not 1.5.
   *
   * PWR2 deliberately has none: the evidence pass behind #572 found NO startup-rate rod stop in
   * the corpus at all. Its sourced rod stops are the power-range 103 % and intermediate-range
   * 20 % flux stops plus the delta-T pair, and they live in the engine (pwr2_protection's
   * ROD_STOP block), where they refuse by name at the rod door. */
  function surBlockDpm(s) {
    var il = (s && s.interlocks) || [];
    for (var i = 0; i < il.length; i++) {
      if (il[i].instrument === 'startup_rate' && il[i].direction === 'high' &&
          (il[i].blocks || []).indexOf('rod_start') >= 0 &&
          il[i].setpoint != null && isFinite(il[i].setpoint)) return il[i].setpoint;
    }
    return null;
  }
  /* IS THIS THE RANGE THE OPERATOR SHOULD BE READING? (#598 item 8) The band is the PLANT'S —
   * `nis_sr_inuse_cps` / `nis_ir_inuse_a`, derived in pwr2_true_state from the P-6 and P-10
   * permissives and the gauge scales. Inclusive at the bottom, EXCLUSIVE at the top: the top
   * edge is the point the next range takes over, and a reading sitting exactly on it belongs to
   * that next range, not this one. Absent band => not answerable, and the caller keeps its old
   * colouring rather than guessing. */
  function nisInUse(v, band) {
    if (!band || band.length !== 2 || v == null || !isFinite(v)) return true;
    return v >= band[0] && v < band[1];
  }
  function nisArmed(instrument, direction, s) {
    var t = limitingArmedTrip(instrument, direction, s);
    return (t && t.setpoint != null && isFinite(t.setpoint)) ? t.setpoint : null;
  }
  // Colour a log-scaled reading against its armed trip: red at or past it, amber within
  // NIS_NEAR_DECADES below it, otherwise the authored green. Grey when nothing is armed.
  function nisLogColor(v, sp, live) {
    if (!live || sp == null) return NIS_IDLE_COLOR;
    if (!(v > 0) || !isFinite(v)) return SR_NORMAL_COLOR;
    if (v >= sp) return NIS_TRIP_COLOR;
    return (Math.log10(sp) - Math.log10(v) <= NIS_NEAR_DECADES) ? SR_HANDOFF_COLOR : SR_NORMAL_COLOR;
  }
  // A mantissa that ROUNDS to 10.0 carries into the exponent (2026-09-25, #653 layman pass 5): it
  // printed "10.0e-5" for 9.95e-5..1e-4. Every value now draws in 1.0..9.9.
  function fmtExp(v) { if (!v || v <= 0) return '0'; var e = Math.floor(Math.log10(v)); var m = v / Math.pow(10, e); if (+m.toFixed(1) >= 10) { m /= 10; e++; } return m.toFixed(1) + 'e' + e; }
  function accIsolated(s) { return CS(s).accumulator_valve_open === false; }
  function fin(v, d) { return typeof v === 'number' && isFinite(v) ? v : d; }   // a true field that is absent or not a number draws the default, never NaN
  function accFill(s) { return fin((s.true_state || {}).accumulator_volume_pct, 78); }
  // N2 cover-gas pressure. Older saves predate the engine field — show a dash rather than a
  // fabricated constant (this readout was pinned at a hard-coded 640 psig until 2026-07-25).
  function accN2Press(s) { var t = s.true_state || {}; return t.accumulator_pressure_mpa != null ? dP(t.accumulator_pressure_mpa) : null; }

  // ================================================================ COMPONENTS
  // compProps(item, s) -> props for the component's update()
  function pumpProps(running, speed, temp) { return { running: !!running, speed: speed, temp: temp }; }
  // flowing (default true): when false the valve shows OPEN + water-filled but NOT flowing —
  // e.g. an aligned accumulator isolation valve held shut by its 600 psi check valve.
  // `disabled` (optional): the running engine registers this valve as a STATIC (no
  // actuator behind the symbol) — the component drops its pointer affordance so the click
  // never happens, the #506 missing-machinery idiom instead of a refusal flash (#509 item 11).
  // sys: the valve's own system (PIPE_SYSTEM), so its necks' dashes run with the pipes bolted to them.
  function valveProps(s, sys, openFrac, contents, temp, flowing, disabled) { return { openFrac: openFrac, contents: contents, temp: temp, flow: flowing !== false, disabled: disabled === true, speed: sysSpeed(s, sys), sys: sys }; }

  /* A relief valve's two sides take the phase and temperature of the pipes they stand between (`inPipe`, `outPipe`: pipe ids),
   * so the valve and its lines cannot disagree about what it is passing. The safeties sit on the pressurizer itself, whose
   * own tap is the block valve's upstream pipe. */
  function reliefSides(s, p, inPipe, outPipe) {
    p.contents = PIPE_PHASE[inPipe](s); p.temp = PIPE_TEMP[inPipe](s);
    p.outContents = PIPE_PHASE[outPipe](s); p.outTemp = PIPE_TEMP[outPipe](s);
    return p;
  }

  var COMPPROPS = {
    reactorVessel: function (s) {
      var cr = rodGroup(s, 'control_rods'), sr = rodGroup(s, 'shutdown_rods');
      var t = s.true_state || {};
      var sub = DR(s).subcooling_margin;
      // Core boiling: primarily the real void fraction the engine tracks (0..~0.3), scaled
      // so even a few percent voids show light bubbling; plus a superheat kick if subcooling
      // actually goes negative. Zero voids + subcooled ⇒ no bubbles (normal PWR operation).
      var voidFrac = fin(t.core_void_fraction, 0);
      return {
        regFrac: cr ? cr.position_pct / 100 : 0.9,
        shutFrac: sr ? sr.position_pct / 100 : 1,
        power: (DR(s).power_range || 0) / 100,
        /* THE VESSEL DRAWS A LEVEL, SO IT MUST BE FED A LEVEL (#516 item 6, owner playtest
         * 2026-08-29: "The core and vessel unrecovery visuals dont match the physics").
         * `core_inventory_pct` is `100 * M_total / M_nominal` — an RCS-WIDE MASS fraction, which
         * is not a level at all: early in a blowdown the mass collapses because the water
         * FLASHES, while the column in the vessel does not fall anything like as fast.
         *
         * Measured on a 20 cm2 break: 17.3 % of the mass at 90 s, 0.74 % at 630 s, over a core
         * that still holds water. (The core percentages once quoted here were the void proxy's.)
         *
         * `core_uncovered_frac` is the field that IS a level: the fuel model's own split (#896),
         * the share of the rods standing above the mixture. With the pumps turning it is 0 while the
         * froth still holds liquid (#947: up to the dryout void, pwr2_fuel `dryout_quality`), so the
         * mixture is drawn to the top and the froth layer says how little of it is water; past dryout it rises with the pumps on. The component's `coreInv` runs 0-100 over the WHOLE
         * vessel, splitting at 50: above it the upper plenum drains, below it the core pool. So
         * the two halves are fed from the two things the plant actually publishes about them —
         * the core's own uncovery below, the hot-leg void above — and the old mass fraction
         * stays as the fallback for a plant that publishes neither. */
        coreInv: (function () {
          var unc = fin(t.core_uncovered_frac, null), hlv = fin(t.primary_void_fraction, 0);
          if (unc == null) return fin(t.core_inventory_pct, 100);
          /* ONE COLUMN, NOT A SUM (layman pass 2026-10-15, TMI-2 step 9). The component reads a
           * single level split at 50, so `core + upper` let a full plenum lift an uncovering
           * core back over its top: MEASURED, browser, TMI-2 step 9, core 37 % uncovered with
           * the hot leg 70 % voided drew the core pool 93 % full (46.5), and 22 % uncovered drew
           * it full. A core that is uncovered at all has its water BELOW its top, so the plenum
           * is drained and the core half is the whole level. */
          var uc = Math.max(0, Math.min(1, unc));
          /* ONE CONTINUOUS DRAIN (owner, 2026-12-10: "the level visually jumps ... It's not a continuous drain").
           * The plenum was drawn off the hot-leg void alone and the core half off the uncovery, so the first
           * uncovered sliver dropped it the whole remaining plenum: MEASURED, blackout with a stuck relief valve,
           * 66.5 -> 49.7 in one frame at 23 plant-min. The rods start to stand clear when the CORE void passes
           * `swell_void` (pwr2_fuel), so the plenum must read empty there: it drains on whichever of the two is
           * further along. The core term counts only as the pumps stop: while they turn, a core that is not yet past dryout is moving
           * froth, and one that is past it is published as uncovered (`uc`), which the first term already draws. */
          var hot = Math.max(0, Math.min(1, hlv));
          var rs = (pumpRec(s, 'rcp') || {}).speed_pct;
          var still = 1 - Math.max(0, Math.min(1, rs == null ? (DR(s).rcp_running ? 1 : 0) : rs / 100));
          var core = still * Math.max(0, Math.min(1, voidFrac / 0.5));
          return 50 * (1 - uc) + 50 * (1 - Math.max(hot, core)) * (uc > 0.02 ? 0 : 1 - uc / 0.02);
        })(),
        boil: Math.min(100, Math.max(voidFrac * 400, (sub != null && sub < 0) ? -sub * 3 : 0)),
        // coolant water color = live leg temperatures (fuel/glow stay power-driven)
        tcold: DR(s).tcold, thot: DR(s).thot,
        glow: true, showFlow: LF(s).core > 0,   // the flow through the reactor, not the pump's switch: natural circulation is drawn, slowly
        /* CORE DAMAGE (OWNER, 2026-11-12): the four things the plant publishes about its fuel, passed
         * straight through. True state, like the level above -- there is no instrument inside the
         * cladding -- and drawn only in the vessel art, never on a gauge (Hard Rule 1). */
        cladC: t.clad_temp_c, oxFrac: t.oxidation_frac, damaged: t.fuel_damaged === true, melted: t.melted === true,
        /* ...and how far past each limit it has gone (2026-12-29), the engine's own record; null on a plant that publishes none */
        dmgLen: fin(t.damaged_core_frac, null), cladDmg: fin(t.clad_damage_share, null), cladMelt: fin(t.clad_melt_share, null), fuelMelt: fin(t.fuel_melt_share, null),
        /* WHAT FILLS THE VESSEL (owner 2026-11-13: "the reactor vessel does not show steam inside it"). true_state only.
         * The four voids are the vessel's own nodes; the art stacks the liquid they hold and calls what stands between it and
         *   coreInv FROTH (owner, 2026-12-22). It replaced a flag (pumps turning, core void > 0.5, nothing uncovered) that the
         *   drawing could show only with 5 % uncovered, so it never showed. #947 and #896 hold by construction: coreInv is the
         *   top of the mixture, so rods published uncovered stand ABOVE the froth, in steam, pumps on or off. The pumps are not
         *   asked: a stopped core still boils up over its water (pwr2_fuel `swell_void`), and stopping them drops coreInv.
         *   A snapshot without them (an older save, another plant) draws the lower plenum full and no froth.
         * hotVoid = the hot-leg pipes' own steam fraction (loopFill), so the plenum, the outlet and the pipe cannot disagree. */
        lpVoid: t.lower_plenum_void_fraction != null ? t.lower_plenum_void_fraction : null,
        dcVoid: t.downcomer_void_fraction, coreVoid: voidFrac, headVoid: t.primary_void_fraction,
        hotVoid: loopFill(s).hot,
        /* the head's own water and steam; null where the plant does not publish them, and the drawing then follows the inlet and the plenum */
        headT: fin(t.vessel_head_temp_c, null), headSteam: fin(t.vessel_head_void_fraction, null),
        speed: sysSpeed(s, 'core')   // the downcomer's dashes run with the loop they continue
      };
    },
    steamGenerator: function (s) {
      // level = wide range (whole-vessel water column); narrowLevel = the working range on
      // the LVL gauge (with its alarm/trip zones). Two distinct engine instruments.
      // boil = boiling vigor, from the steam LEAVING THE GENERATOR: turbine, dump, atmospheric dump, safeties, a break
      // (cutaway). Without the flag it is the turbine's steam alone, so it is drawn calm while the dump steams.
      return { power: DR(s).power_range, level: DR(s).sg_level_wide, narrowLevel: IN(s).sg_level,
        boil: Math.min(100, ((cutaway() ? DR(s).sg_steam_flow : IN(s).steam_flow) || 0) * 85),
        temp: satTempC(DR(s).steam_pressure),
        // U-tubes + channel-head reservoirs carry primary coolant — color by leg temps
        thot: DR(s).thot, feedC: fwTemp(s), feedFlow: DR(s).fw_flow,   /* main AND auxiliary: the plant adds them up at this nozzle */
        tcold: DR(s).tcold, showFlow: LF(s).primary > 0, glow: true,
        // each side of the bundle and its bowl show the steam fraction of the leg pipe bolted to it
        hotVoid: loopFill(s).hot, coldVoid: loopFill(s).cold, strat: loopFill(s).strat };
    },
    pressurizer: function (s) {
      var c = CS(s);
      // Fluid color tracks the LIVE pressurizer temperature = saturation temp of the RCS
      // pressure (the pressurizer sits at saturation), so it runs red hot at operating
      // pressure and cools as the plant depressurizes — not a fixed 345 °C.
      // THE HEATER BANK'S ELEVATION COMES FROM THE PLANT (#473). The drawn bank and the band
      // the model loses authority across are ONE pair of numbers, published through
      // getControlState so they cannot drift — the #557 shape. The fallback is the dev PWR
      // route's: `pwr_config.pressurizer2` carries the same pair for the v2 vessel (the
      // ELEVATION is in that block, the 17 % CUTOFF in `pressurizer` — two blocks, one fact,
      // so both are read by name). A plant that publishes neither leaves the component on its
      // own bare-mount default.
      var hev = c.heater_elev_pct ||
        (isFinite(_PZ2.heater_elev_bot_pct) && isFinite(_PZ2.heater_elev_top_pct)
          ? [_PZ2.heater_elev_bot_pct, _PZ2.heater_elev_top_pct] : null);
      /* THE NORMAL BAND (owner, 2026-12-11: "Just like the SG, add a normal operating range indication to inside the PZR"):
       * the PRESSURIZER LEVEL tile's own green band, so the vessel and the tile cannot disagree. It MOVES, because the
       * level program does: +/-5 points of `pzr_level_program_pct`, 25 % no-load to 61.5 % at full power. */
      var nb = bandsFor('ims2immon9z', s);
      return { level: DR(s).pzr_level, normLo: nb.normLo, normHi: nb.normHi, heaterPower: c.heater_power_pct, heaterElevPct: hev,
        heaterOn: (c.heater_power_pct || 0) > 0 || (c.heater_auto && (DR(s).power_range || 0) > 0),
        spray: hyst('spray', c.spray_valve_pct, 2, 1), sprayFlow: c.spray_valve_pct,   /* in spite of its name the water that ARRIVES (pwr2_shell), as the spray line's marks read it */
        temp: satTempC(DR(s).primary_pressure),
        // the spray runs carry COLD-LEG water — same live temp as the external spray pipe (#237)
        sprayTemp: DR(s).tcold, glow: true, showFlow: true };
    },
    // The PORV symbol is the drawing: the real disc, and a plume only while the line passes (a shut block valve isolates a stuck
    // valve: disc lifted, nothing vented). The word beside it is the commanded position, the TMI-2 lie. Without the flag the
    // symbol follows the word too (#943, superseded 2026-12-25; porvDrawnOpen).
    // The code safeties: lifted and venting together, off the one held signal (see safetyLifting).
    bdSafetyValve: function (s) { var o = safetyLifting(s); return reliefSides(s, { open: o, flowing: o }, 'pms3tda86bw', 'pmSafetyDisch'); },
    porv: function (s) {
      var open = porvDrawnOpen(s);
      var blockOpen = CS(s).porv_block_open !== false;   // the same block-valve read as the relief line and valve
      return reliefSides(s, { open: open, openFrac: open ? porvFrac(s) : 0, flowing: open && blockOpen }, 'pms3tcop5ni', 'pms3tdwi5n9');
    },
    condenser: function (s) {
      // hotwell/condensate temperature rises modestly with load (higher backpressure) but
      // stays cold — the condensing side under vacuum, never primary-hot.
      //
      // `vacuumInHg` is deliberately left OUT of the #238 display-unit layer: the prop name
      // bakes the unit into the component's contract, and the only thing that renders it
      // (comp_condenser.js, its `showControls` text) is DORMANT — the board's condenser item
      // is authored `showControls: false`. Renaming a component prop to fix a readout nobody
      // can see would be the wrong trade. If that panel is ever turned on, it needs the
      // family treatment and a prop name that does not claim a unit.
      // hotwellLevel (#950): the water in the hotwell, % of span (DR: the plant, or without the cutaway the instrument) — it was a hard-coded 55, a
      // gauge that could not move while the inventory it drew emptied.
      // normLo / normHi: the running plant's own HOTWELL LVL LO / HI setpoints, so the scale's NORM bracket and the
      // alarms are one pair of numbers (run_pwr2_hotwell holds them to pwr2_condenser hotwellBand()).
      return { steamLoad: cutaway() ? Math.min(100, 100 * condSteam(s)) : IN(s).power_range, hotwellLevel: DR(s).hotwell_level,
        normLo: liveAlarmSp('hotwell_lvl_lo'), normHi: liveAlarmSp('hotwell_lvl_hi'),
        coolingFlow: DR(s).condenser_cooling_available ? 80 : 0,
        temp: condTemp(s),
        vacuumInHg: kPa2inHg(DR(s).condenser_vacuum) };
    },
    coolingTower: function (s) {
      /* The heat the condenser is throwing away, 0-1 of full power (owner, 2026-12-11: "the cooling tower amount of vapor
       * above it should change with how much cooling its doing"). It was reactor power, so a tripped plant dumping steam
       * showed no plume and a blacked-out one could. Turbine steam leaves two thirds of its heat in the condenser
       * (100 MWe from 300 MWt, pwr2_turbine etaCycle); dumped steam does no work and leaves all of it. */
      var on = !!DR(s).condenser_cooling_available;
      return { heatFrac: on ? Math.max(0, Math.min(1, turbSteam(s) + 1.5 * dumpFrac(s))) : 0, coolingFlow: on ? 80 : 0 };
    },
    // flowFrac = steam admission (governor) — casing fill + steam ports stop with demand.
    // rpmFrac  = rotor speed / rated — blade scroll coasts with the plant (~40 s τ after
    // a trip or planned offline). Keying spin on steam_demand_low alone froze the art the
    // instant the turbine unloaded while the RPM readout was still coasting down.
    turbineGenerator: function (s) {
      var gov = (DR(s).governor_valve || 0) / 100;
      var rated = _TB.rpm_rated || 1800;
      var rpm = DR(s).turbine_rpm || 0;
      return {
        flowFrac: DR(s).steam_demand_low ? 0 : gov,
        rpmFrac: rated > 0 ? rpm / rated : 0,
        // the new board: the high-pressure part at the steam it takes, the drum and the low-pressure part as the plant has them, about 5 s later
        hpFrac: DR(s).steam_demand_low ? 0 : turbSteam(s),
        lpFrac: s && s.true_state && s.true_state.turbine_lp_power_pct != null ? s.true_state.turbine_lp_power_pct / 100 : null
      };
    },
    // pumps — the fluid-color temperature is LIVE where the pump moves plant fluid whose
    // temperature changes with state (RCP on the cold leg; feed pump = feedwater); cold
    // make-up sources (HPI/RWST, charging/VCT, condensate/hotwell) stay near-constant cold.
    // EVERY PUMP HERE SPINS ON DELIVERED FLOW, NOT ON ITS RUN COMMAND (#350 items 7, 13, 15).
    // The run lights and the handswitch positions stay the operator's demand — that split is
    // the house idiom (#329/#332, `afw_pump_running` vs `afw_flow_normalized`) and it is what
    // keeps the board honest about what was ASKED FOR versus what HAPPENED. But the impeller
    // is not a demand: it is a picture of a rotor, and a de-energized rotor does not turn.
    //
    // MEASURED, full stack, hot full power with a station blackout injected at 120 s: the
    // condensate pump's `condensate_pump_running` reads TRUE for the whole event (correctly —
    // nobody stopped it) while `condensate_flow` is 0, the charging pump the same, and the
    // feed pump's COMMANDED `feed_pump_speed_pct` winds up 100 → 120 % as the level channel
    // chases a level it can no longer reach, against `fw_flow` of 1.5e-52. All three drew a
    // spinning pump on a dead bus, and the feed pump drew a pump spinning FASTER than it does
    // at power. Reading the delivered flow fixes both halves of item 7 at once: the impeller
    // now tracks feed rate during normal load-follow as well, which it never did — the
    // commanded speed sits at 100 whatever the plant is doing.
    /* …AND THE SAME PUMP HAS A SECOND JOB THIS LINE COULD NOT SEE (#699). RHR has no pump of
     * its own — it is a suction ALIGNMENT on this shared ECCS train (see :607) — so through
     * the whole of Mode 4 and Mode 5, which is the back half of the authored round trip, the
     * only pump art on the board was drawn STOPPED while residual heat removal carried the
     * plant. Measured 2026-09-10, PWR2 cold_shutdown with RHR aligned and the heat-exchanger
     * split at 25 %: `rhr_active` true, `eccs_mode` 'rhr', `hpi_flow_normalized` 0 — because
     * on PWR2 `hpi_flow` is EMERGENCY INJECTION only (pwr2_true_state.js:400) and a cooldown
     * injects nothing.
     *
     * IT GATES ON DELIVERY, NOT ON THE ALIGNMENT BUTTON, which is the whole point of the note
     * above: `rhr_running` is the engine's own `valve_open && powered`, published as a status
     * passthrough. Keying this on `rhr_valve_open` would have re-created the exact defect the
     * paragraph above removed from three other pumps — a rotor turning on a dead bus.
     *
     * The MAGNITUDE stays the injection flow. RHR circulation is a lineup fraction in this
     * model, not a curve (pwr2_rhr.js:54: "NO PUMP HYDRAULICS"), and the board's gpm figures
     * are an authored display scale over normalized internals rather than a modelled flow —
     * so there is no honest RHR number to hand a flow-proportional dash speed. On the RHR
     * branch the impeller turns at the same nominal rate the other lineup-fraction pumps use. */
    imrobnzlha1: function (s) {
      var f = DR(s).hpi_flow || 0;
      var rhr = DR(s).rhr_running === true;
      return pumpProps(f > 1e-4 || rhr, f > 1e-4 ? f : (rhr ? 0.6 : 0), ECCS_T());
    },   // eccs pump (RWST — cold; also the RHR train)
    imrobph7xrq: function (s) { var f = DR(s).fw_flow || 0; return pumpProps(f > 1e-3, f, fwTemp(s)); },      // feed pump (feedwater — tracks load)
    imrobpq4a70: function (s) {
    var p = pumpRec(s, 'rcp');
    /* THE ROTOR COASTS WITH THE PUMP, NOT WITH THE LOOP (#825, owner 2026-11-03: "the visual stops instantly but the number coasts").
     * The art zeroes its speed when `running` is false, so a trip froze the rotor while RCP FLOW ran down. It is driven by the
     * rotor's own speed (`speed_pct`, omega/rated, the inertia coastdown) and stays turning while that is above 2 %. NOT flow_pct:
     * that is total loop flow and sits at ~4 % on natural circulation with the pump off, which spun a stopped pump. */
    var sp = p && p.speed_pct != null ? p.speed_pct : (p ? p.flow_pct : 100);
    var turning = !!DR(s).rcp_running || sp > 2;
    var pr = pumpProps(turning, sp / 100, DR(s).tcold);
    /* CAVITATION (owner 2026-11-13: "a vibration effect or maybe like a cartoon indication around the RCP"). The plant's own flag,
     * and only while the pump is actually turning -- a stopped pump cannot gulp steam, and the flag can outlive the rotor by a tick. */
    pr.cavitating = ((s && s.true_state) || {}).rcp_cavitating === true && turning;
    /* HOW HARD IT SHAKES (owner 2026-12-11: "several levels of shake ... different severities of the little symbology").
     * The pump gulps more steam as the cold leg voids: 1 cavitating, 2 at 20 % cold-leg void, 3 at 50 %; each steps down
     * 5 points lower, so a void sitting on a threshold cannot flick the marks. MEASURED, TMI start, seed 42, ECCS stopped
     * at 11 min: 1 from 8 min, 2 from 29 min (void 0.21 at 30), 3 from 62 min (0.47 at 60, 0.55 at 65); HFP never voids. */
    var cv = ((s && s.true_state) || {}).cold_leg_void_fraction || 0;
    rcpShake = !pr.cavitating ? 0 : cv >= 0.5 || (rcpShake === 3 && cv >= 0.45) ? 3 : cv >= 0.2 || (rcpShake >= 2 && cv >= 0.15) ? 2 : 1;
    pr.shake = rcpShake;
    /* CAVITATION BUBBLES (owner, 2026-12-22): the first ring comes with the plant's own onset, water at the suction within about
     * 5 degF (2.8 degC) of boiling, before the alarm; two when it cavitates, three when the loop is voiding as well. */
    var cf = (((s && s.true_state) || {}).rcp_cavitation_frac || 0);
    rcpBub = !turning ? 0 : pr.cavitating ? (rcpShake >= 2 ? 3 : 2) : cf >= 0.1 || (rcpBub && cf >= 0.03) ? 1 : 0;
    pr.bubbles = rcpBub;
    /* WHAT THE PUMP IS PUMPING (owner 2026-11-13: "the RCP does not show steam"): the cold-leg pipes' own steam fraction, so the
     * casing and the run it sits in can never disagree. */
    pr.v = loopFill(s).cold;
    return pr;
  },  // rcp (cold-leg coolant — live)
    // Charging: the pump runs at a steady speed and the FLOW is set by the charging valve, so
    // the impeller keys on running-and-powered rather than on flow magnitude. `charging_flow`
    // is the powered evidence — it is zero on a dead bus and non-zero whenever the pump is
    // actually turning, including at the low end of the make-up modulation.
    imrqp87ueqb: function (s) { var on = !!CS(s).charging_pump_running && (DR(s).charging_flow || 0) > 1e-6; return pumpProps(on, on ? 0.8 : 0, ECCS_T()); },
    imrqvzbd9hd: function (s) {
      var f = DR(s).condensate_flow || 0, pr = pumpProps(f > 1e-3, f, condTemp(s));
      /* It draws from the hotwell, and pwr2_condenser.js cuts what it CAN deliver below 5 % of the scale as the suction head goes
       * (hotwell_suction_frac). The bubbles show that margin going. Flow itself falls later, once 1.2 x that share is under the demand
       * (MEASURED at 50 % power, MSIV shut: three rings at 1.5 %, flow still 0.30). */
      var hw = ((s && s.true_state) || {}).hotwell_level_pct;
      function under(v, n) { return hw < v + (cdBub >= n ? 0.4 : 0); }
      cdBub = !(f > 1e-3) || hw == null ? 0 : under(1.5, 3) ? 3 : under(3.3, 2) ? 2 : under(5, 1) ? 1 : 0;
      pr.bubbles = cdBub;
      return pr;
    },     // condensate pump (hotwell — cool)
    // valves
    // AFW block/discharge valve — INDEPENDENT of the AFW START/STOP/AUTO (pump) buttons.
    // openFrac = block valve open (operator-set); it only shows FLOW when AFW is actually
    // delivering (pumps demanded AND valve open). Shut it with the pumps running to recreate
    // TMI-2: run lights on, discharge-pressure at shutoff, but no water reaching the SG.
    // Flow gates on MEASURED afw_flow, not the commanded afw_active — the feed tee's AFW
    // leg (ims31q71cmu legC) gates on delivery, and the two halves of one line must agree:
    // gating here on the command showed supply→valve running while valve→tee sat still
    // whenever AFW was demanded but not delivering (#236).
    imrpp2g2m8k: function (s) { return valveProps(s, 'afw', DR(s).afw_block_open !== false ? 1 : 0, 'water', ECCS_T(), LF(s).afw > 0 && sysSpeed(s, 'afw') > 0); }, // afw block valve
    // Flow gates on total steam actually leaving the SG (turbine + dump) — an open MSIV on
    // a steamless plant (Mode 5: 0 flow, 15 psi) is open but NOT flowing (#236).
    // Its flow is the line DOWNSTREAM of it ('msl'): a shut MSIV passes nothing, whatever still leaves the generator
    // upstream (the inside break, the ADV, the safeties all sit on the SG side; owner 2026-12-15, note 2).
    imrpp99kx2y: function (s) { return valveProps(s, 'msl', DR(s).msiv_open ? 1 : 0, 'steam', satTempC(DR(s).steam_pressure), sysSpeed(s, 'msl') > 0, CS(s).msiv_fixed === true); },  // main steam isolation (non-operable on an engine with no MSIV model)
    // The relief tank the PORV tailpipe drops into: RECEIVING while the relief line passes (indicated porv open AND an open block valve);
    // no level is drawn -- see comp_porv.js 'Relief Tank'. Its pressure is the bdPrtPress value drawn over it. Phase follows the relief pipes.
    imrsi2svtgn: function (s) { return { receiving: reliefFlowing(s) || safetyLifting(s), contents: pzrSolid(s) ? 'water' : 'steam' }; },   // the safeties discharge here too
    // Flow gates on the PORV actually relieving — same indicated open×blockOpen the porv
    // comp uses for its plume. The block valve is normally open, but a dead-ended relief
    // line has no flow while the PORV is seated: without the gate the pressurizer→block
    // segment animated steam into a shut valve in every state (#236). Body temp is live
    // RCS saturation, same source as the pipes either side of it (was a static 250).
    imrppb3kuav: function (s) {
      var pOpen = porvDrawnOpen(s);
      return valveProps(s, 'relief', VALVE_OPEN.imrppb3kuav(s) ? 1 : 0, pzrSolid(s) ? 'water' : 'steam', satTempC(DR(s).primary_pressure), pOpen && CS(s).porv_block_open !== false);
    },
    // accumulator shutoff (isolation) valve — normally OPEN/aligned, but the accumulators
    // only inject once RCS pressure falls below the 600 psi check-valve setpoint, so the
    // discharge only "flows" while accumulators_discharging (no flow into the Rx at power).
    imrppxt2aqd: function (s) { return valveProps(s, 'accum', VALVE_OPEN.imrppxt2aqd(s) ? 1 : 0, 'water', ECCS_T(), DR(s).accumulators_discharging, CS(s).accumulator_valve_fixed === true); },
    imrprmm4u5q: function (s) { return valveProps(s, 'dump', (DR(s).steam_dump_valve || 0) / 100, 'steam', satTempC(DR(s).steam_pressure), sysSpeed(s, 'dump') > 0); }, // steam dump valve
    // the machines that were cards (comp_plant_machines.js)
    imrqrnclhn: function (s) { return { temp: condTemp(s) }; },
    ims2k81zwi8: function (s) { var t = s.true_state || {}; return { temp: ECCS_T(), motor: t.afw_motor_pump_turning === true, turbine: t.afw_turbine_pump_turning === true }; },
    imrppx5n1ay: function (s) { return { fill: accFill(s), temp: ECCS_T() }; },
    ims3vqox0fc: function () { return {}; }, imrmsjta95r: function () { return {}; },   // the two tanks with no level: only their pipes are live, painted from the board's
    // ---- the ADV branch, SG side of the MSIV (#371) ------------------------
    // One relief valve standing on the steam pipe (owner, 2026-12-22; it was a valve and a horn). Its lift reads
    // `adv_valve`; its light and its plume also need steam to push out (advPassing).
    imsgu6qi776: function (s) {
      return { openFrac: (DR(s).adv_valve || 0) / 100, flowing: advPassing(s), contents: 'steam', temp: satTempC(DR(s).steam_pressure) };
    },
    // The two steam-header tees. UPSTREAM (imsgu622dld) splits SG steam between the
    // MSIV and the ADV branch; DOWNSTREAM (imsgu024ehh) splits it between the turbine
    // and the condenser dump. Their legs gate on the branch that is actually passing
    // steam, so a shut ADV or a shut dump leaves its leg dark.
    imsgu622dld: function (s) {
      return { temp: satTempC(DR(s).steam_pressure), contents: 'steam',
        flowing: LF(s).steam > 0 || advPassing(s), speed: sysSpeed(s, 'steam'),
        legB: LF(s).msl > 0 ? 'out' : 'off',   // the MSIV leg: the indicated valve (HR1), was true_state.msiv_open
        legC: advPassing(s) ? 'out' : 'off' };
    },
    imsgu024ehh: function (s) {
      return { temp: satTempC(DR(s).steam_pressure), contents: 'steam',
        flowing: LF(s).msl > 0, speed: sysSpeed(s, 'msl'),   // downstream of the MSIV: still while it is shut
        legB: (DR(s).steam_flow || 0) > 0.02 ? 'out' : 'off',
        legC: (DR(s).steam_dump_valve || 0) > 2 ? 'out' : 'off' };
    },
    // TCV (turbine control valve) — only shows steam FLOW when the turbine is actually taking
    // load; a tripped/unloaded turbine (steam_demand_low) closes the governor to a crack, so
    // the turbine-inlet pipe should go still even though the valve isn't fully shut.
    imrr45syy4v: function (s) { return valveProps(s, 'turbine', (DR(s).governor_valve || 0) / 100, 'steam', satTempC(DR(s).steam_pressure), !DR(s).steam_demand_low && sysSpeed(s, 'turbine') > 0); },  // TCV

    // ---- pipe fittings (Tee / Cross) -------------------------------------------------
    // Art only, but their fluid colour and dash animation are LIVE: each fitting takes the
    // temperature of the run it sits on and only animates when that line is actually
    // moving, exactly like the PIPE_TEMP entries for the pipes they join. A fitting frozen
    // at its authored temp would show a hot cold-leg in Mode 5, which is the same defect
    // PIPE_TEMP exists to fix.
    // Fittings send `flowing` (does the RUN move?) plus PER-LEG states, never a numeric
    // `flow` — the diagram's flow sliders are authored so connected components animate at a
    // matching dash rate, and writing a flat number here would overwrite that.
    //
    // The per-leg states are what stop the board lying. Each branch is an independent
    // system: gating only the whole fitting made the ECCS branch animate whenever the RCP
    // was running, i.e. the board showed emergency injection into the cold leg with the
    // ECCS pump stopped and HPI off. A leg whose system is secured must read 'off', which
    // renders it full but STILL — secured is not drained; the old empty/black rendering
    // read as a drained line against the full pipe it joins (#509 item 2). Legs are named
    // by their authored direction, so 'off'
    // is the only value that ever changes here — the in/out sense stays as drawn.
    ims2k1rhzh3: function (s) {                       // cold-leg header; branch C = charging
      return coldLeg(s, { legC: CS(s).charging_pump_running && (DR(s).charging_flow || 0) > 1e-5 ? 'in' : 'off' });   // 1e-5 ≈ 4.5 gpm on the #408 real scale (was 1e-4, the old currency)
    },
    ims2k3q7ehq: function (s) {                       // cold-leg header; branch C = letdown out
      return coldLeg(s, { legC: (DR(s).letdown_flow || 0) > 1e-5 ? 'out' : 'off' });   // #408 real scale
    },
    ims3x2n4o2p: function (s) {                       // cold-leg header; branch C = accumulators
      return coldLeg(s, { legC: DR(s).accumulators_discharging ? 'in' : 'off' }, 'core');
    },
    // The ECCS pump discharge into the cold leg (a cross with the spray line until 2026-12-23): moving only while the pump injects.
    ims3yt5oyp8: function (s) { return coldLeg(s, { legC: (DR(s).hpi_flow || 0) > 1e-4 ? 'in' : 'off' }, 'core'); },   // and the cooldown system's return
    // The pressurizer spray line's own tee on the cold leg: moving only while the spray valve is cracked.
    bdSprayTee: function (s) { return coldLeg(s, { legC: (CS(s).spray_valve_pct || 0) > 2 && CS(s).spray_source !== 'charging' ? 'out' : 'off' }); },
    // Hot leg, at the point the pressurizer surge line branches off it. The surge line is
    // always open — it is how the pressurizer stays connected to the RCS.
    ims2kt7fu64: function (s) {
      return { temp: DR(s).thot,
               contents: 'water', v: loopFill(s).hot,
               flowing: LF(s).core > 0,   // the cooldown system takes its water here
        speed: sysSpeed(s, 'core') };
    },
    // Feedwater: feed-pump discharge + the AFW branch, into the SG. Tracks the FW-heater
    // train temperature (load-dependent), not steam saturation — see fwTemp(). AFW is a
    // separate train, so its branch is gated on AFW actually delivering, not on main feed.
    ims31q71cmu: function (s) {
      // The fitting moves if EITHER train is delivering — it is the point where they join —
      // so it reads `sgfeed`, the same system as the run out of it to the SG (item 9).
      return { temp: fwTemp(s), contents: 'water',
        flowing: LF(s).sgfeed > 0, speed: sysSpeed(s, 'sgfeed'),
        legB: (DR(s).fw_flow || 0) > 1e-3 ? 'in' : 'off',
        legC: (DR(s).afw_active && (DR(s).afw_flow || 0) > 1e-4) ? 'in' : 'off' };
    },
    // CVCS charging-pump suction: B from the VCT, C from the ECCS panel cross-tie.
    //
    // THE TWO LEGS HAVE DIFFERENT GATES, and giving them one was a board that lied
    // (owner, 2026-08-03: "the pipe coming out of the right of the ECCS shows flow when
    // the ECCS is off or not flowing"). MEASURED at hot full power with eccs_mode=off,
    // hpi_flow=0, hpi_active=false: `pms3xe4ia7n` (ECCS PANEL RIGHT → this leg C) came
    // back `running`. It has to — its OTHER endpoint is a plain box port, which carries
    // no `data-active` at all, so `portActive` returns true for it unconditionally and
    // this leg is the pipe's only gate. Whatever gates leg C gates that pipe.
    //
    // Leg C is the RWST cross-tie to the charging pump suction, i.e. the SI suction swap.
    // The charging pump runs continuously at power, so gating it on the PUMP showed
    // emergency suction lined up in every state of the plant. It follows the ECCS train
    // actually drawing instead — the same predicate the ECCS pump's own suction line
    // already uses, so the two lines out of that panel now agree with each other.
    // Normal make-up comes from the VCT on leg B, which is gated on charging FLOW.
    ims3x01kvp4: function (s) {
      var flow = !!CS(s).charging_pump_running && (DR(s).charging_flow || 0) > 1e-5;   // #408 real scale
      var eccs = (DR(s).hpi_flow || 0) > 1e-4;
      return { temp: 50, contents: 'water', flowing: flow || eccs, speed: sysSpeed(s, 'chgsuct'),
        legB: flow ? 'in' : 'off', legC: eccs ? 'in' : 'off' };
    },

    // ---- vital-parameter tiles (Indicator Panel) -------------------------------------
    imrzl4b7g9m: tile('imrzl4b7g9m', function (s) { return IN(s).power_range; }),
    // The readings are in BASE units (°C, MPa) — tile() converts them with the same family
    // that converted the bands, so a reading can never be plotted against a band in a
    // different unit. That coupling is the point of routing both through TILE_UNIT.
    ims2immk7ks: tile('ims2immk7ks', function (s) { return IN(s).tavg; }),
    ims2immxl2s: tile('ims2immxl2s', function (s) { return IN(s).subcooling_margin; }),
    ims2immsvn6: tile('ims2immsvn6', function (s) { return IN(s).primary_pressure; }),
    ims2immon9z: tile('ims2immon9z', function (s) { return IN(s).pzr_level; }),
    ims2imn1nny: tile('ims2imn1nny', function (s) { return IN(s).sg_level; })
  };

  // Cold-leg header fitting: the straight run carries RCS flow (so it moves with the RCP),
  // plus whatever branch states the caller supplies for the system that taps in there.
  // `flowing` follows MEASURED RCS flow rather than `rcp_running` since #350 item 18 — with
  // the pumps stopped the loop still circulates on buoyancy, and a fitting frozen solid
  // between two crawling pipes is the #236 defect from the other side. `speed` is the primary
  // system's banded dash velocity, the same number the pipes either side of it read, which is
  // what keeps the dashes matched across the joint (#231).
  /* WHAT IS ACTUALLY IN THE PIPE (#516 item 7, owner playtest 2026-08-29: "When core started to
   * melt down the whole coolant loop showed the coolant was very hot").
   *
   * The primary runs declared `contents: 'water'` unconditionally, so the board drew liquid
   * coolant through a loop that had voided. And it could not fall back on temperature to say
   * otherwise: once the loop saturates BOTH legs sit at T_sat(P) — measured, `thot` and `tcold`
   * equal to the decimal through a whole loss-of-coolant accident, which is CORRECT physics and
   * a real accident signature rather than a defect. The information is in the VOID, where the
   * two legs differ by up to 0.35 in quality (0.868 hot against 0.516 cold at 600 s).
   *
   * So the run is drawn from its own steam fraction, continuously (owner, 2026-12-22; std_pipe dress). It was an either / or cut
   * at half void until then, held by a 55 / 45 % latch because a bare 0.5 strobed; with no cut there is nothing to hold.
   * Absent a void field it is water, so the retired engine and any partial mount are unchanged. */
  function legVoid(s, k) { var v = ((s && s.true_state) || {})[k]; return typeof v === 'number' && isFinite(v) ? Math.max(0, Math.min(1, v)) : 0; }
  /* Steam rides mixed with the water while the pumps push it, and lies along the top of a level pipe once they do not: fully mixed
   * above 15 % of rated flow, fully settled below 5 %, blended between. THE 15 AND THE 5 ARE A DRAWING CHOICE, NOT SOURCED: no
   * flow-regime map stands behind them, and nothing but the picture reads them. */
  function settled(frac) { return Math.max(0, Math.min(1, (0.15 - (frac || 0)) / 0.10)); }
  /* WHAT THE LOOP HOLDS, AS DRAWN: steam by volume in the hot leg and the cold leg, and how far it has settled.
   * ONE answer per update, and every pipe, tee, nozzle, bowl and casing on the loop reads it, so none can disagree. Eased
   * (std_pipe easer), because at 3600x one update carries six plant minutes. It snaps on the first picture, on a stopped clock,
   * on a rewind (time goes back), on a load (loopFillReset, ui/app.js; or a jump past a day) and on another plant (onMount). */
  var LEG_JUMP_S = 86400, _fill = { snap: null, t: null, out: null, ease: null };
  function loopFillReset() { _fill = { snap: null, t: null, out: null, ease: null }; }
  function loopFill(s) {
    if (_fill.snap === s && _fill.out) return _fill.out;
    if (!_fill.ease) _fill.ease = window.StdPipe && window.StdPipe.easer ? window.StdPipe.easer() : function (k, v) { return v; };
    var md = (s && s.metadata) || {}, t = typeof md.sim_time === 'number' ? md.sim_time : null, was = _fill.t, e = _fill.ease;
    var now = md.running !== true || t == null || was == null || t < was || t - was > LEG_JUMP_S;
    _fill.snap = s; _fill.t = t;
    return (_fill.out = { hot: e('hot', legVoid(s, 'primary_void_fraction'), now), cold: e('cold', legVoid(s, 'cold_leg_void_fraction'), now),
      strat: e('strat', settled(LF(s).primary), now) });
  }
  var rcpBub = 0, cdBub = 0;   // rings of cavitation bubbles in the coolant and condensate pumps, held for their hysteresis
  var rcpShake = 0;   // the RCP's shake level, held across renders for its hysteresis (imrobpq4a70)
  function coldLeg(s, legs, sys) {
    sys = sys || 'primary';
    var p = { temp: DR(s).tcold,
              contents: 'water', v: loopFill(s).cold,
              flowing: LF(s)[sys] > 0,
              speed: sysSpeed(s, sys) };
    if (legs) for (var k in legs) if (Object.prototype.hasOwnProperty.call(legs, k)) p[k] = legs[k];
    return p;
  }

  /* THE BORON STATUS WORD, ITS TEXT (unchanged since #807) — split out of the value function so
   * its colour (#904, below) can be written as its own rule. */
  function boronStatusText(s) {
      var r = CS(s).boron_adjust || 0;
      var base = r > 0 ? 'BORATING' : (r < 0 ? 'DILUTING' : 'HOLD');
      // Batch-dose totalizer: append the metered ppm remaining while a channel dose runs.
      var c = chan(s, 'boron_conc'), rem = c && c.dose_remaining;
      if (r !== 0 && rem != null && Math.abs(rem) > 0.05) base += ' ' + Math.round(Math.abs(rem)) + '→';
      // MIXING (#807 review, 2026-09-26): the blender has stopped but a metered dose is still in
      // the VCT / charging line and arriving — ~19 ppm after a long dilution, a ~30 min tail. The
      // same test as instructor_layer's `boron_status_hold`, so a row grading HOLD and this word
      // cannot disagree. Pure display; the retired engine publishes no transit and never mixes.
      else if (r === 0 && boronMixing(s)) base = 'MIXING ' + Math.round(Math.abs(CS(s).boron_in_transit_ppm)) + '→';
      return base;
  }
  /* "THE REACTOR IS SHUT DOWN", as the board judges it (#904): the source range is live and the
   * control bank is on the bottom. The SAME two indications that arm the High Flux at Shutdown
   * alarm (pwr_control.js `hi_flux_shutdown`), so the boron word, the startup-rate readout and
   * the annunciator cannot disagree about whether the plant is shut down. Instruments only (HR1).
   * A missing indication (the retired engine publishes no `control_bank_in`) reads NOT shut down,
   * so the authored colour stands. */
  function reactorShutDown(s) {
    var i = IN(s);
    return i.sr_energized === true && i.control_bank_in === true;
  }
  function alarmIn(s, id) {
    var a = (s && s.alarms) || [];
    for (var k = 0; k < a.length; k++) if (a[k].id === id) return a[k].state !== 'clear';
    return false;
  }
  var BORON_WORD_COLOR = '#5aad7c';   /* the item's authored colour (pwr_board_data) — returned, never omitted */
  /* THE BORON STATUS WORD, ITS COLOUR *(OWNER RULING, 2026-12-13, option 1)*: AMBER while a
   * dilution runs with the reactor shut down; RED and FLASHING while the High Flux at Shutdown
   * alarm is in and the dose is still diluting (the flash is the `bd-val-hfas` cue, valueCue
   * below; steady red under prefers-reduced-motion); its normal colour when diluting at power.
   * Red needs the dilution too: once the dose stops the word goes back to HOLD/MIXING in its
   * normal colour even with the alarm still in — the cue is "the thing you are doing is the
   * cause", and the annunciator tile carries the alarm on its own. A colour on EVERY path: the
   * renderer only writes a colour it is handed, so an omitted one would strand the last red. */
  function boronStatusColor(s) {
    var diluting = (CS(s).boron_adjust || 0) < 0;
    if (diluting && alarmIn(s, 'hi_flux_shutdown')) return NIS_TRIP_COLOR;
    if (diluting && reactorShutDown(s)) return BD_WARN;
    return BORON_WORD_COLOR;
  }
  function boronHfasFlash(s) {
    return (CS(s).boron_adjust || 0) < 0 && alarmIn(s, 'hi_flux_shutdown');
  }
  /* STARTUP RATE AMBER WHILE POSITIVE WITH THE REACTOR SHUT DOWN *(OWNER RULING, 2026-12-13:
   * "Do the startup rate color")*. "Positive" is a threshold above the meter's noise, not zero:
   * MEASURED 2026-12-13 on the full stack, the shut-down startup-rate reading swings at most
   * -0.020..+0.020 DPM (24 plant-hours after a trip from full power; 8 h at cold shutdown, 2 h at
   * hot shutdown and at hot zero power on two seeds all inside it). 0.05 DPM is 2.5x that peak — and on a dilution from hot zero power the
   * reading crosses it at about -140 pcm, the same minute the alarm arrives. */
  var SUR_SHUTDOWN_POSITIVE_DPM = 0.05;

  // ================================================== vital-parameter tile bands
  // The Indicator Panel paints seven regions (trip | alarm | acceptable | NORMAL |
  // acceptable | alarm | trip) behind the trace and across the gauge. The red edges are the
  // running plant's armed trips (tripEdges) and the alarm edges are its alarm rows, named here by
  // id and read live (bandsFor), so no number on a tile is typed twice (#916).
  //
  // Bounds are in the tile's DISPLAY unit (US), so SI setpoints convert here.
  // A one-sided parameter collapses its unused side by pinning those bounds to min/max —
  // e.g. reactor power has no low-power alarm, so everything from 0 to rated reads normal.
  var _PROT = (RD.PWR_CONTROL && RD.PWR_CONTROL.protection) || RD.PWR_PROTECTION || {};
  // The running plant's trip lines on one reading, from the snapshot (#916). No rows, no red.
  /* Mode 4, Hot Shutdown and colder (#923), read off the PUBLISHED instrument (Hard Rule 1). */
  function coldModes(s) {
    var m = s && IN(s).plant_mode;
    return m != null && m >= 4;
  }
  function tripRows(s, instrument) {
    return ((s && s.rps_state && s.rps_state.trip_setpoints) || []).filter(function (r) { return r.instrument === instrument; });
  }
  // The armed ones become the tile's red edges; a side with none armed collapses onto the meter's end.
  function tripEdges(s, instrument, b) {
    b.tripLo = b.min; b.tripHi = b.max;
    tripRows(s, instrument).forEach(function (r) {
      if (!r.armed) return;
      if (r.direction === 'low') b.tripLo = Math.max(b.tripLo, r.setpoint);
      else b.tripHi = Math.min(b.tripHi, r.setpoint);
    });
  }
  // (NIS readouts only.)
  // The most limiting trip on a side that is ARMED RIGHT NOW — blocked trips excluded.
  // Returns null when the snapshot carries no RPS section (load order, or a plant with no
  // control layer attached), so a caller can fall back to the authored band rather than
  // reading "nothing is blocked" out of an absent section.
  //
  // A BLOCKABLE trip must also EXIST in the live kernel (#506.7). The bands come from the
  // STATIC pwr trip table but the arming came only from live `trip_blocks` — and a kernel
  // with an EMPTY trip list (PWR2 runs its protection inside the engine) has nothing
  // blockable, so the 25 % low-setpoint startup trip read as armed forever and pinned the
  // power tile red at full power (measured: max 27.5, "TRIP 25%", value 99.8).
  // `trip_block_status` is the presence signal: the kernel builds it from its own config's
  // blockable trips, so an id absent there is a trip the live plant does not carry — skip
  // it. A snapshot with NO trip_block_status at all (old recordings, minimal fixtures)
  // falls back to the old blocked-only rule, bit-identical.
  function limitingArmedTrip(instrument, direction, s) {
    if (!s || !s.rps_state) return null;
    var t = _PROT.trips || [], blocks = s.rps_state.trip_blocks || {}, out = null, i;
    var tbs = s.rps_state.trip_block_status;
    for (i = 0; i < t.length; i++) {
      if (t[i].instrument !== instrument || t[i].direction !== direction || t[i].setpoint == null) continue;
      if (t[i].id && blocks[t[i].id]) continue;
      if (t[i].blockable && t[i].id && tbs && !(t[i].id in tbs)) continue;
      /* THE ENGINE'S OWN SETPOINT WINS (#507 wave 7): an engine-owned RPS (PWR2) publishes
       * its block status THROUGH the kernel with the trip's own setpoint attached — its
       * low-flux setting is 35 %, not the static pwr1 table's 25 %. A status entry without
       * a setpoint (every kernel-owned trip, every old recording) changes nothing. */
      var row = t[i];
      if (row.id && tbs && tbs[row.id] && typeof tbs[row.id].setpoint === 'number') {
        row = Object.assign({}, row, { setpoint: tbs[row.id].setpoint });
      }
      if (out == null) { out = row; continue; }
      var better = (direction === 'low') ? (row.setpoint > out.setpoint) : (row.setpoint < out.setpoint);
      if (better) out = row;
    }
    return out;
  }
  function alarmSp(id, fallback) {
    var a = _PROT.alarms || [], i;
    for (i = 0; i < a.length; i++) if (a[i].id === id) return a[i].setpoint;
    return fallback;
  }
  /* THE RUNNING PLANT'S alarm setpoint, not the one captured at script load (#556). `_PROT`
   * above is `RD.PWR_CONTROL.protection` — the retired plant's table, frozen at load — and
   * TILE_BANDS is built from it ONCE, which is correct there and wrong on any other plant. The
   * two are the same object on the retired engine, so this changes nothing for it; on PWR2 the
   * shell rebuilds the alarms array with its own overrides and the tile was 8 points out.
   * (The example that used to sit here — pzr_level_low 25 -> 17 — is retired: #500 made that
   * row program-relative on BOTH plants, so it is no longer overridden. `rod_limit_approach`
   * 40 -> 10 is the one that remains, and the live-lookup rule is unchanged.)
   *
   * Live lookup, per call, deliberately: the plant can change under a mounted board. Falls back
   * to the static table when the host passed no accessor — board_check and the headless gates
   * mount with a partial ctx, and an old recording has no live plant at all. */
  function liveAlarmSp(id, fallback) {
    var r = liveAlarmRow(id);
    return r ? r.setpoint : alarmSp(id, fallback);
  }
  /* The WHOLE row, not just its number — a consumer that has to know which INSTRUMENT the
   * alarm watches needs it (#500 made `pzr_level_low` read `pzr_level_dev` on both plants, and
   * a deviation setpoint drawn on an absolute scale is a red edge in the wrong place). Same
   * live-lookup-with-static-fallback rule as liveAlarmSp; null when there is no live plant. */
  function liveAlarmRow(id) {
    var p = (ctxRef && typeof ctxRef.protection === 'function') ? ctxRef.protection() : null;
    var a = (p && p.alarms) || null, i;
    if (a) for (i = 0; i < a.length; i++) if (a[i].id === id) return a[i];
    return null;
  }
  /* ---- THE READING THE ANNUNCIATOR IS WATCHING (2026-12-18) -------------------------------------
   * *(OWNER, 2026-12-18: "We could indicate alarming numbers with a yellow or red box around them or
   * similar. Thoughts?")* While an alarm is in, every board reading that SHOWS the instrument that
   * alarm reads takes a cue class (`ro-alarm-caution` amber / `ro-alarm-alarm` red, styled in
   * pwr_board.css) and a HI/LO tag from the row's direction. Steady: the alarm tile owns the only
   * flash (2026-12-17 one-flasher ruling). HR1: driven by `s.alarms`, which reads instruments.
   *
   * THE READING -> INSTRUMENT MAP IS DERIVED, NOT KEPT. A source scan of `IN(s).x` would miss a
   * reading that goes through a helper (the OTdT/OPdT margin box reads both margins inside
   * `dtMarginText`) and would catch a guard that only reads the instrument to pick a word (the
   * dump status word reads Tavg). So the map is BEHAVIOURAL: perturb the instrument in a copy of
   * the live snapshot and ask which VALUES formatters print something different. Done lazily, once
   * per instrument per mount, the first time one of its alarms comes in; the damping filter and the
   * two hysteresis stores are swapped out for the probe and restored, so the live board is untouched.
   *
   * Severity follows the alarm tile's hue (ui/app.js): critical -> red; warning and caution ->
   * amber; status (an expected, mode-reclassified condition) -> no cue. Colours are the gauge
   * strip's (.gauge.warn / .gauge.alarm in ui/shell.css), steady. */
  var ALARM_READOUT_SEV = { critical: 'ro-alarm-alarm', warning: 'ro-alarm-caution', caution: 'ro-alarm-caution' };
  var ALARM_READOUT_RANK = { 'ro-alarm-caution': 1, 'ro-alarm-alarm': 2 };
  /* A reading that DEPENDS on the instrument but shows a different quantity. Each pair is gated by test/verify_readout_alarm.js
   * to still be a measured dependency, so a stale line reddens. */
  var ALARM_READOUT_EXCLUDE = {
    imsgt98wjjc: { steam_pressure: 'SG saturation temperature, a temperature computed from SG pressure' },
    ims5gq44zgr: { primary_pressure: 'pressurizer saturation temperature, computed from RCS pressure' }
  };
  var _almDeps = {};
  var _almCue = { snap: null, out: {} };
  function _shallow(o) { var c = {}, k; for (k in o) c[k] = o[k]; return c; }
  function readoutDeps(inst, s, raw) {
    var ins0 = (s && s.instruments) || {}, v = ins0[inst], alts;
    if (typeof v === 'number' && isFinite(v)) alts = [v * 1.3 + 7, v * 0.6 - 3];
    else if (typeof v === 'boolean') alts = [!v];
    else alts = [v == null ? 1 : null, 'X'];
    var saveD = _damp, saveH = _hyst, saveB = _band, out = [];
    function snap(set, val) {
      var c = _shallow(s); c.instruments = _shallow(ins0);
      if (set) c.instruments[inst] = val;
      return c;
    }
    function txt(f, c) {
      _damp = _dampNew(); _hyst = _shallow(saveH); _band = _shallow(saveB);
      try { var o = f(c); return o == null ? '' : (typeof o === 'object' ? o.text + '|' + o.unit : String(o)); }
      catch (e) { return '!'; }
    }
    try {
      var fns = {}, k;
      for (k in VALUES) fns[k] = VALUES[k];
      for (k in TILE_READ) fns[k] = TILE_READ[k];
      Object.keys(fns).forEach(function (id) {
        if (!raw && ALARM_READOUT_EXCLUDE[id] && ALARM_READOUT_EXCLUDE[id][inst]) return;
        var f = fns[id], base = txt(f, snap(false));
        for (var i = 0; i < alts.length; i++) if (txt(f, snap(true, alts[i])) !== base) { out.push(id); return; }
      });
    } finally { _damp = saveD; _hyst = saveH; _band = saveB; }
    return out;
  }
  /* THE CACHE MAY NOT FREEZE AN EMPTY ANSWER (critic round 1). A reading can be masked when its alarm first
   * comes in — the OTdT/OPdT box prints nothing in cold shutdown and after a loss of offsite power, and a plant
   * change (selectPlant) does not re-mount the board — so an empty list is re-derived on a plant-mode change or
   * after 30 s of sim time, never every snapshot (~13 ms an instrument at 10x CPU throttle). Time going
   * backwards (rewind, reset) drops the entry, as loopFill does. A non-empty list stands for the mount. */
  var ALM_REDERIVE_S = 30;
  function depsFor(inst, s) {
    var t = (s && s.metadata && s.metadata.sim_time != null) ? s.metadata.sim_time : null;
    var mode = ((s && s.instruments) || {}).plant_mode;
    var e = _almDeps[inst];
    if (e && t != null && e.t != null && t < e.t) e = null;
    if (!e) { e = _almDeps[inst] = { ids: readoutDeps(inst, s), t: t, mode: mode }; return e.ids; }
    if (!e.ids.length && (mode !== e.mode || (t != null && e.t != null && t - e.t >= ALM_REDERIVE_S))) {
      e.ids = readoutDeps(inst, s); e.t = t; e.mode = mode;
    }
    return e.ids;
  }
  function alarmRowAny(id) {
    var r = liveAlarmRow(id);
    if (r) return r;
    var a = _PROT.alarms || [], i;
    for (i = 0; i < a.length; i++) if (a[i].id === id) return a[i];
    return null;
  }
  /* reading id -> { cls, tag } for this snapshot; computed once per snapshot, not once per reading. */
  function readoutAlarms(s) {
    if (_almCue.snap === s) return _almCue.out;
    var a = (s && s.alarms) || [], out = {}, i;
    for (i = 0; i < a.length; i++) {
      var al = a[i], cls = al && al.state !== 'clear' ? ALARM_READOUT_SEV[al.priority] : null;
      if (!cls) continue;
      var row = alarmRowAny(al.id);
      /* NUMBERS ONLY ("alarming numbers"): a limit alarm (high / low / rise) on a reading. A state alarm
       * (is_true, is_open — the PORV) is shown by a status WORD that already colours itself, and the
       * alarm's minimum on-time would leave "CLOSED" boxed in amber after the valve reseats. */
      if (!row || !row.instrument || !(row.direction === 'high' || row.direction === 'low' || row.direction === 'rise')) continue;
      var ids = depsFor(row.instrument, s);
      var tag = row.direction === 'low' ? 'LO' : 'HI';
      ids.forEach(function (id) {
        var cur = out[id];
        if (!cur || ALARM_READOUT_RANK[cls] > ALARM_READOUT_RANK[cur.cls]) out[id] = { cls: cls, tag: tag };
        else if (cur.cls === cls && cur.tag !== tag) cur.tag = '';   /* HI and LO at once: say neither */
      });
    }
    _almCue.snap = s; _almCue.out = out;
    return out;
  }
  var P_SET = _PZ.P_setpoint || 15.41;
  // Family + per-mode display resolution for the three tiles that carry a convertible unit.
  // `us` is the AUTHORED unit string on the item, repeated here because tile() is keyed by
  // id and never sees the doc item — it is what US mode renders, unchanged.
  //
  // The DECIMALS are per-mode and not a free choice: the tile comment below records the
  // measured sigma in display units, and the rule is that the last digit must be signal.
  // Pressure needs 2 in MPa (0.0039 MPa sigma) where it needs 0 in psi (0.56 psi); Tavg and
  // subcooling stay whole units in °C, where they are QUIETER than in °F (0.05 vs 0.09).
  var TILE_UNIT = {
    ims2immk7ks: { fam: 'temp',  us: 'F',   d: { US: 0, SI: 0 } },
    ims2immxl2s: { fam: 'tempd', us: 'F',   d: { US: 0, SI: 0 } },
    ims2immsvn6: { fam: 'press', us: 'psi', d: { US: 0, SI: 2 } }
  };
  function tileUnit(id) {
    var t = TILE_UNIT[id];
    return t ? uStr(t.fam, t.us) : null;
  }
  function tileDigits(id, b) {
    var t = TILE_UNIT[id];
    return t ? t.d[U()] : b.digits;
  }
  // Band edges live in the family's BASE unit here (°C, MPa, % — the same unit the
  // protection tables publish), and bandsFor() converts the whole set to the active
  // display unit in one place at the end. Before #238 these converted inline and the
  // literals below were authored in °F/psi, which is what made the board US-only.
  var TILE_BANDS = {
    // Reactor power, % rated — unit-neutral. High side only: any power below rated is a
    // legitimate state. The low power-range trip is armed during a startup: see powerBand().
    imrzl4b7g9m: { instrument: 'power_range', min: 0, max: 130, digits: 1, alarmLo: 0, normLo: 0,
      normHi: 100, alarmHi: 'high_flux' },
    // Tavg, °C. normHi is the top of the at-power Tavg program (307.2 °C / 585 °F); below
    // that covers every mode down to cold shutdown, so the low side collapses. The meter
    // bottom is 10 °C (50 °F) — the F2C() form is deliberate, so the US display it has
    // always shown round-trips back to exactly 50 rather than to a converted approximation.
    ims2immk7ks: { instrument: 'tavg', min: F2C(50), max: F2C(660), digits: 0,
      alarmLo: 'low_tavg', normLo: F2C(50), normHi: F2C(585), alarmHi: 'high_tavg' },
    // Subcooling margin, °C — a DIFFERENCE, so the `tempd` family (no 32° offset). More is
    // better: the high side collapses and the danger is all at the bottom, ending at
    // 0 = coolant boiling.
    ims2immxl2s: { min: Fd2C(-20), max: Fd2C(150), digits: 0,
      tripLo: 'subcooling_lost', alarmLo: 'subcooling_low', normLo: Fd2C(40),
      normHi: Fd2C(150), alarmHi: Fd2C(150), tripHi: Fd2C(150) },
    // Primary pressure, MPa. NORMAL is the pressurizer control band itself — heaters come on
    // below setpoint, spray above — so the green band is exactly where the controller holds it.
    ims2immsvn6: { instrument: 'primary_pressure', min: 0, max: psi2MPa(2600), digits: 0,
      alarmLo: 'pzr_pressure_low',
      /* the AUTHORED fallback — the retired plant's -30/+50 psi. pressureBand() overrides it
       * from the running plant's own published ladder where there is one (#576c). */
      normLo: P_SET - (_PZ.heater_band_mpa || 0.207),
      normHi: P_SET + (_PZ.spray_band_mpa || 0.345),
      alarmHi: 'pzr_pressure_high' },
    // Pressurizer level, %; pzrLevelBand() moves it with the level program.
    ims2immon9z: { instrument: 'pzr_level', min: 0, max: 100, digits: 0,
      alarmLo: 'pzr_level_low', normLo: 40, normHi: 70, alarmHi: 'pzr_level_high' },
    // SG narrow-range level, %. Trips both ways: lo-lo scram and the P-14 high-level trip.
    ims2imn1nny: { instrument: 'sg_level', min: 0, max: 100, digits: 0,
      alarmLo: 'sg_level_low', normLo: 45, normHi: 75, alarmHi: 'sg_level_high' }
  };
  // How much of a tile's width each TRIP (red) region is allowed to occupy. The authored
  // scales were the parameter's full physical range, which is honest but useless to read:
  // primary pressure spans 0–2600 psi while the pressurizer holds a ~80 psi control band,
  // so "normal" was a 3 % sliver and almost the whole strip was red. Scaling to the trip
  // bounds instead — with a fixed red margin outside them — keeps every region legible and
  // makes the tiles comparable with each other. It changes only the DISPLAY window; the
  // band boundaries themselves are still the plant's setpoints.
  var RED_FRAC = 0.09;
  // Display window for a tile, derived from its bands. A one-sided parameter (reactor
  // power has no low-power trip) only gets the margin on the side that has a trip.
  function displayScale(b) {
    // An explicit window wins. Tavg needs one: it has a high trip but NO low trip, so the
    // derived scale ran from the meter's bottom (50 °F) to the trip and the green band was a
    // sliver in a sea of grey. A parameter whose meaningful range depends on the plant mode
    // cannot get a useful window from its protection setpoints alone.
    if (b.winLo != null && b.winHi != null && b.winHi > b.winLo) return { min: b.winLo, max: b.winHi };
    var loActive = b.tripLo > b.min, hiActive = b.tripHi < b.max;
    if (loActive && hiActive) {
      var pad = RED_FRAC * (b.tripHi - b.tripLo) / (1 - 2 * RED_FRAC);
      return { min: b.tripLo - pad, max: b.tripHi + pad };
    }
    if (hiActive) return { min: b.min, max: b.tripHi + RED_FRAC * (b.tripHi - b.min) / (1 - RED_FRAC) };
    if (loActive) return { min: b.tripLo - RED_FRAC * (b.max - b.tripLo) / (1 - RED_FRAC), max: b.max };
    return { min: b.min, max: b.max };
  }

  // ---- mode-aware tile bands (#233) ------------------------------------------------
  // The NORMAL (green) region of a tile is only useful if it says where the reading should
  // be RIGHT NOW. Two of the six have a reference that moves with the plant, and both read
  // as useless static bands without this: at power, Tavg's green band spanned 50–585 °F,
  // so the operating point sat at the very top of an enormous green region and the operator
  // could not tell what band they were holding.
  //   - Tavg follows the SLIDING TAVG PROGRAM — the same trefProgram() the rod controller
  //     drives to (exported from pwr_control.js), widened to a readable multiple of the
  //     controller's own ±0.8 °C deadband. Below Mode 3 there is no program: the plant is
  //     being cooled down, so the band becomes "cold-shutdown cold" instead.
  //   - Primary pressure follows the LIVE pressurizer setpoint, not the rated one, so a
  //     Mode 5 plant held at 2.8 MPa shows its own control band rather than the at-power one.
  //   - Reactor power shows the block window while the low power-range trip is armed.
  //   - Pressurizer level follows the level program (#556).
  // The other two do not move with the mode.
  var _CTL = (typeof RD !== 'undefined' && RD.PWR_CONTROL) || {};
  // Band edges are QUANTISED to a whole step of the DISPLAY unit. They are recomputed every
  // render from live signals (load for Tavg, the setpoint for pressure), and the tile rebuilds
  // its gauge whenever a band edge changes — so unquantised edges churned at the ~10 Hz render
  // rate and the whole strip flickered, worst exactly during a transient when load is moving.
  // Rounding means an edge steps once per quantum instead of every frame.
  //
  // The QUANTUM is per family per mode (`q`), not a whole unit, because "whole display unit"
  // stops meaning anything once the unit changes: 1 psi is a sensible edge step and 1 MPa is
  // 145 of them — quantising the pressurizer's ~80 psi control band to whole MPa would erase
  // it. Pressure quantises at 0.01 MPa in SI (1.45 psi, comparable churn resistance) and
  // temperature at 0.5 °C (0.9 °F). qz() is applied AFTER conversion, in bandsFor().
  function qz(v, q) {
    if (v == null || !isFinite(v)) return v;
    if (!q || q === 1) return Math.round(v);
    return Math.round(v / q) * q;
  }
  // Everything the mode-aware helpers below return is in the tile's BASE unit and
  // UNQUANTISED — bandsFor() converts and quantises the merged set in one place.
  function tavgBand(s, b) {
    var mode = (s && IN(s).plant_mode) || null;   /* the published instrument, Hard Rule 1 (#923 review) */
    if (mode != null && mode >= 5) {
      // Mode 5/6: no Tavg program, and LO TAVG is reclassified "expected". Normal is "cold" — RHR territory, below 200 °F. The
      // window closes down with it, or a cold plant reads against an at-power scale.
      return { alarmLo: b.min, normLo: b.min, normHi: F2C(200), alarmHi: F2C(250), winLo: b.min, winHi: F2C(350) };
    }
    var out = { winLo: F2C(540), winHi: F2C(645) };   // the hot operating window, not the whole meter
    if (!_CTL.trefProgram) { out.normLo = b.normLo; out.normHi = b.normHi; return out; }
    // Load reference is the same signal the rod channel uses (steam flow, 0..1).
    var load = Math.max(0, Math.min(1, IN(s).steam_flow || 0));
    var ref = _CTL.trefProgram(load);
    // 3.5x the controller's ±0.8 °C lockup band. The rods lock tighter than this, but Tavg
    // legitimately wanders wider than the lockup band while load is moving, and a band
    // narrower than ~10 °F is a hairline on a 105 °F window — unreadable is not useful.
    var halfC = (_CTL.TAVG_DEADBAND_C || 0.8) * 3.5;
    out.normLo = ref - halfC;
    out.normHi = ref + halfC;
    return out;
  }
  // Reactor power — the band follows WHICH POWER TRIP IS ARMED (#267).
  //
  // The LOW power-range trip (35 %) is armed at every startup and blockable above P-10; until #267
  // the tile read the at-power trip all the way up to a scram at a fifth of it.
  //
  // Armed, the tile reads as the startup ladder the plant actually enforces:
  //   green to P-10 (8 %, read live) | amber P-10 → 35 % — block HERE | red above.
  // The amber band is not decoration: it is the window in which blocking is permitted, so
  // its width is the operator's margin. Blocking the trip collapses it and the tile reopens
  // to the at-power scale; dropping back below P-10 auto-reinstates the block and the band
  // returns with it. displayScale() then rescales the meter, which is what makes
  // the low-power ascent legible on a linear meter at all.
  function powerBand(s, b) {
    if (!tripRows(s, 'power_range').some(function (r) { return r.id === 'hi_flux_lo' && r.armed; })) return null;
    var p10 = ((s.rps_state.trip_block_status || {}).pr_low_setpoint || {}).permissive_pct;
    if (!(p10 < b.tripHi)) p10 = b.tripHi;
    // normHi === alarmHi collapses the grey "acceptable" band to nothing, so the region
    // above P-10 reads amber rather than as more headroom. The note names the limit.
    return { normHi: p10, alarmHi: p10, note: 'TRIP ' + qz(b.tripHi) + '%' };
  }
  /* PRESSURIZER LEVEL — alarm and normal edges follow the level program (#556). */
  function pzrLevelBand(s, b) {
    var out = { alarmHi: b.alarmHi };
    /* ⚠ THE LOW ALARM IS PROGRAM-RELATIVE SINCE #500 (2026-08-29) and this tile's scale is
     * ABSOLUTE, so its setpoint is a DEVIATION and drawing it as a level would paint a red
     * edge at -20 %. Where the plant publishes its live level program, the edge is drawn where
     * that deviation actually lands — `program + setpoint` — and it therefore MOVES with Tavg,
     * which is the whole point of the change: on a Mode 3, Hot Standby plant programmed to
     * 25 % the warning edge sits at 5 %, and at full power's 61.5 % program it sits at 41.5 %.
     * A plant that publishes no program (the retired engine, an old recording) keeps its
     * authored absolute edge untouched. */
    var lowRow = liveAlarmRow('pzr_level_low');
    var prog = CS(s).pzr_level_program_pct;
    if (lowRow && lowRow.instrument === 'pzr_level_dev') {
      out.alarmLo = (prog != null && isFinite(prog)) ? qz(prog + lowRow.setpoint) : b.min;
    }
    /* ⚠ AND SO IS THE HIGH ALARM SINCE #706 (2026-09-11), for the mirror reason. `pzr_level_high`
     * is a fixed 75 % — live, not a dark wire (proved by injection: forcing the channel to 76 %
     * lights PZR LVL HI, 74 % leaves it clear) — but the level program runs 25 -> 61.5 %, so at
     * the cold end the amber edge sits fifty points above a plant that is genuinely running high.
     * Measured on the shipped Mode 5 -> Mode 3 heatup: level ran +20.4 points above a 25.00 %
     * program (peak 45.37 %) for 11.6 of the leg's 13.4 plant-hours with this edge untouched.
     * The new `pzr_level_dev_high` rung (+10 points, caution) lands where the annunciator
     * actually fires, and the absolute row still CAPS it so the tile can never go amber later
     * than PZR LVL HI itself. Without this the tile would sit in its grey "acceptable" region
     * while the annunciator was lit — the board-vs-plant disagreement #556/#557 are the record
     * of. A plant that publishes no program (the retired engine, an old recording) keeps its
     * authored absolute edge untouched. */
    var devHiRow = liveAlarmRow('pzr_level_dev_high');
    if (devHiRow && devHiRow.instrument === 'pzr_level_dev' && prog != null && isFinite(prog)) {
      out.alarmHi = qz(Math.min(out.alarmHi, prog + devHiRow.setpoint));
    }
    /* ⚠ AND THE NORMAL BAND IS PROGRAM-RELATIVE TOO (#598 item 11). The authored band is a flat
     * 40-70 %, which is a FULL-POWER band applied to every mode — the same inherited-constant
     * shape as #573/#579/#591, one tile further on. The level program is scheduled on Tavg
     * (pwr2_pressurizer levelProgram: 25 % at the no-load anchor, 61.5 % at full power), so on a
     * Mode 5 or Mode 3 plant the controller holds 25 % and the tile drew that 15 points BELOW
     * "normal". MEASURED 2026-09-01, charging in AUTO, 20 plant-minutes per initial condition:
     * level tracks the program to within 0.11 % in every one of them, with NO hunt — cold 24.9
     * against 25.0, hot zero power 25.0 against 25.0, 50 % 40.4 against 40.3, full power 57.6
     * against 57.6. The controller was right and the band was wrong, which is exactly what the
     * owner reported as "CHARGING in AUTO doesn't try to hold a decent PZR level": AUTO was
     * holding its setpoint and the board had no way to say what that setpoint was.
     *
     * +/-5 % is [declared], not sourced: it is a NORMAL band, and the plant's own deviation
     * ALARM is already drawn at program -20 by the block above. A band tied to the alarm would
     * be 40 points wide and say nothing. A plant that publishes no program keeps the authored
     * 40-70 untouched, so the retired engine and old recordings are byte-identical. */
    if (prog != null && isFinite(prog)) {
      out.normLo = qz(prog - 5);
      out.normHi = qz(prog + 5);
    }
    return out;
  }
  // Primary pressure — the low side follows WHAT IS ARMED, same rule as power (#270).
  //
  // The low-pressure trip and the SI signal are BOTH blocked at a depressurized start by the P-11
  // permissive, auto-reinstating above 13.6 MPa (1972 psi) during the heatup. The tile painted
  // the red band anyway, and the consequences were worse than a stale band. MEASURED at
  // `cold_shutdown` before this fix, with the plant correctly holding 363 psi:
  //   - the display window was 1736–2449 psi, so the marker sat at −192.6 % of scale — off the
  //     gauge entirely;
  //   - `normLo` clamped up to 2149 while `normHi` tracked the live setpoint at 413, an
  //     INVERTED normal band, so `regionAt()` fell through to the first region and painted a
  //     perfectly correct 363 psi in TRIP RED.
  //
  // Cold, there is no armed low-side boundary to draw: the trips are blocked, and the
  // `pzr_pressure_low` / `pzr_pressure_lolo` alarms already `reclassify` to `status` priority in
  // cold modes, so the annunciator is calling them expected while the tile called them a scram.
  // The low regions collapse and the window runs from 0 to just above the control band, which is
  // the range that actually means something on a plant being held on heaters.
  //
  // The window is keyed on ARMED PROTECTION, not on plant mode, and that is the point: a Mode 5
  // plant at 400 psi and a LOCA at 400 psi are the same reading and must not look the same. In a
  // LOCA the setpoint stays at NOP, P-11 is satisfied on the way down, the trips are armed, and
  // this returns the authored hot bands with the red band intact.
  /* THE HALF-WIDTHS, live off the running plant (#576c, 2026-08-29) — the last member of the
   * #556/#557 family still standing on the plant the site runs. `_PZ` is `RD.PWR_CONFIG.
   * pressurizer` CAPTURED AT SCRIPT LOAD, i.e. the RETIRED engine's -30/+50 psi, and the
   * SETPOINT beside it was already live, so the tile drew the right centre with the wrong
   * width. A plant that publishes `pressure_band_psi` gets its own band; everything else —
   * the retired engine, a partial mount, an old recording — falls back to the authored
   * config literals, byte-identical to what it drew before. */
  /* THIS PLANT'S CHARGING CEILING in gpm (#516 item 11, 2026-08-29) — the pressBandMpa shape,
   * one system over. `CHARGING_MAX_GPM` is `GPM_CHARGING * _RX.charging_max` where `_RX` is
   * `RD.PWR_CONFIG.reactivity` CAPTURED AT SCRIPT LOAD, i.e. the RETIRED engine's 60 gpm.
   * PWR2's own maximum is 26.31 gpm (180 gpm power-scaled by its declared volume basis; was
   * 30.14 gpm before #679 corrected the scale's basis mismatch), and
   * `pwr2_shell.set_charging_flow` clamps the demand to [0,1], so the top HALF of the box's
   * range was one value the player could not tell apart. A plant that publishes
   * `charging_max_gpm` gets its own ceiling; everything else — the retired engine, a partial
   * mount, an old recording — falls back to the authored literal, byte-identical. */
  function chargingMaxGpm(s) {
    var g = CS(s || {}).charging_max_gpm;
    return (g != null && isFinite(g) && g > 0) ? g : CHARGING_MAX_GPM;
  }
  /* THIS PLANT'S CIRCULATING-WATER BAND (#591 item 1) — the chargingMaxGpm shape again, and
   * for the identical reason. `_TB` is `RD.PWR_CONFIG.turbine` captured at script load, i.e.
   * the RETIRED engine's 35-85 degF, while PWR2's condenser clamps 35-95 degF. The ten degrees
   * the authored bound would have refused are the ones that matter: C-9 is REMOVED at 93 degF
   * and the turbine trips (measured; the sweep is in pwr2_condenser.js). A box that cannot
   * reach the casualty it exists to teach is the #516 item 11 defect over again. Anything that
   * does not publish the band — the retired engine, a partial mount, an old recording — falls
   * back to the authored literals, byte-identical. */
  function cwRangeC(s) {
    var r = CS(s || {}).cw_inlet_range_c;
    if (r && r.length === 2 && isFinite(r[0]) && isFinite(r[1]) && r[1] > r[0]) return [r[0], r[1]];
    return NUM_BOUNDS_BASE.ims3v42jghn;
  }
  /* THE PRESSURE SETPOINT DIAL'S SPAN (#598 item 3) — the chargingMaxGpm / cwRangeC shape a
   * third time, and the same defect underneath. The authored literals below are the RETIRED
   * engine's: 0.1 MPa to the pressurizer safety, 15..2484 psi. PWR2's dial is the sourced
   * 1700-2500 psig operator span (WTSM 10.2), so the box accepted a Mode 5 entry the engine
   * clamps to 1700 psig, and the next snapshot snapped the box back saying nothing. Reading
   * the RUNNING plant's band makes the box refuse it up front — the convention the steam-dump
   * and ADV boxes twenty lines above already state in their own comments. Anything that does
   * not publish the span (the retired engine, a partial mount, an old recording) falls back to
   * the authored literals, byte-identical. */
  function pressSpRangeMpa(s) {
    var r = CS(s || {}).pressure_setpoint_range_mpa;
    if (r && r.length === 2 && isFinite(r[0]) && isFinite(r[1]) && r[1] > r[0]) return [r[0], r[1]];
    return NUM_BOUNDS_BASE.imrsg8b7b9o;
  }
  /* THE OPERATOR'S SPRAY DEMAND (#564 item 1), with the retired engine's fallback. That engine
   * publishes `spray_valve_pct` AS the demand — its board box and this readout were both correct
   * against it — so absent a published demand the old behaviour is byte-identical. */
  var SPRAY_WHY = { charging: 'NO CHARGING', auto: 'MANUAL ONLY', solid: 'PZR FULL' };
  function sprayDemandPct(s) {
    var d = CS(s).spray_demand_pct;
    return (d != null && isFinite(d)) ? d : CS(s).spray_valve_pct;
  }
  /* What the heater controls ask for, not what the heaters draw: the two part when heaters are stuck on (#576). A plant that
   * publishes no ask (the retired engine, an old recording) reads as before. */
  function heaterAskPct(s) {
    var d = CS(s).heater_ask_pct;
    return (d != null && isFinite(d)) ? d : CS(s).heater_power_pct;
  }
  function pressBandMpa(s) {
    var pb = CS(s).pressure_band_psi;
    if (pb && pb.length === 2 && isFinite(pb[0]) && isFinite(pb[1]))
      return [psi2MPa(Math.abs(pb[0])), psi2MPa(Math.abs(pb[1]))];
    return [(_PZ.heater_band_mpa || 0.207), (_PZ.spray_band_mpa || 0.345)];
  }
  function pressureBand(s, b) {
    var sp = CS(s).pressure_setpoint;
    if (sp == null || !isFinite(sp)) sp = P_SET;
    var hw = pressBandMpa(s);
    var out = {
      normLo: sp - hw[0],
      normHi: sp + hw[1]
    };
    if (!tripRows(s, 'primary_pressure').length || b.tripLo > b.min) return out;   // unknown, or a low trip armed
    out.alarmLo = b.min;
    out.winLo = b.min;
    out.winHi = out.normHi + 0.15 * (out.normHi - b.min);
    // `ok`, not `trip`: bypassed-for-the-mode is a status indication, and a red note here would
    // say the opposite of what the reclassified alarms say.
    //
    out.note = 'LO TRIP BLKD'; out.noteKind = 'ok';
    return out;
  }
  var BAND_FN = { ims2immk7ks: tavgBand, ims2immsvn6: pressureBand, imrzl4b7g9m: powerBand, ims2immon9z: pzrLevelBand };
  function bandsFor(id, s) {
    var b = TILE_BANDS[id], out = {}, k;
    for (k in b) out[k] = (k !== 'instrument' && typeof b[k] === 'string') ? liveAlarmSp(b[k]) : b[k];
    if (b.instrument) tripEdges(s, b.instrument, out);
    var mv = BAND_FN[id] ? BAND_FN[id](s, out) : null;
    for (k in mv) out[k] = mv[k];
    // A moving normal band must stay inside its own alarm/trip envelope, or a setpoint the
    // operator typed could paint green over red.
    if (out.normLo < out.alarmLo) out.normLo = out.alarmLo;
    if (out.normHi > out.alarmHi) out.normHi = out.alarmHi;
    // …but the two clamps above are ONE-SIDED, and applied to a normal band that has moved a
    // long way they can cross it over itself. Measured in Mode 5 before #270: normLo clamped up
    // to 2149 while normHi tracked the setpoint at 413, and `regionAt()` — which returns the
    // first region whose top exceeds the reading — then fell through to the bottom TRIP region
    // and painted a correct 363 psi red. A tile must not be able to say that, whichever band
    // moves next, so the inversion is closed here rather than in each mode-aware helper.
    if (out.normHi < out.normLo) out.normHi = out.normLo;
    return toDisplayBands(id, out);
  }
  // The one place a tile band leaves base units (#238). Everything above works in °C / MPa /
  // % — the unit the protection tables publish — and this converts the finished set and
  // quantises it for the active display mode. A unit-neutral tile (reactor power, both
  // levels) has no family and falls through with only the quantisation applied, which is
  // exactly what it always had.
  //
  // Order matters and is safe in this direction only: the clamps above run in BASE units,
  // which is legitimate because every conversion here is strictly increasing, so it commutes
  // with a comparison. qz() is monotone non-decreasing, so an edge ordering established in
  // base cannot invert on the way out either — but quantising BEFORE the clamps could round
  // two edges onto each other and defeat the #270 inversion guard, so it happens last.
  var BAND_KEYS = ['min', 'max', 'tripLo', 'alarmLo', 'normLo', 'normHi', 'alarmHi', 'tripHi', 'winLo', 'winHi'];
  function toDisplayBands(id, b) {
    var t = TILE_UNIT[id];
    var m = t ? fam(t.fam) : null;
    var q = m ? m.q : 1;
    var out = {}, i, k, v;
    for (k in b) out[k] = b[k];
    for (i = 0; i < BAND_KEYS.length; i++) {
      k = BAND_KEYS[i]; v = b[k];
      if (v == null || !isFinite(v)) continue;
      out[k] = qz(m ? m.to(v) : v, q);
    }
    return out;
  }

  // Build a COMPPROPS entry for one tile: its bands plus the live reading.
  // The bands are resolved INSIDE the returned function, not captured here: tile() is
  // called while the COMPPROPS object literal is being evaluated, which runs before the
  // `var TILE_BANDS = {…}` assignment below it. `var` hoists the declaration but not the
  // value, so capturing eagerly read undefined and threw on the first render. (Since #233
  // they also have to be resolved per-snapshot anyway — see bandsFor.)
  //
  // FINE SUB-SAMPLES. Each tile shows one of the six quantities the strip chart already
  // samples between broadcasts, so the tiles can share that work rather than sprouting a
  // second sampler — and could not have one anyway: the service holds a SINGLE sampler slot
  // and `takeFine()` clears. app.js drains it into `RD.ChartFine` once per render (see the
  // drain site in renderNow); this maps tile → chart series so the rows can be read out.
  // Without it a tile gets one sample per broadcast, which at 3600x is one per 360 sim-s.
  var TILE_SERIES = {
    imrzl4b7g9m: 'power', ims2immk7ks: 'tavg',      ims2immxl2s: 'subcool',
    ims2immsvn6: 'pressure', ims2immon9z: 'pzr_level', ims2imn1nny: 'sg_level'
  };
  function tile(id, read) {
    TILE_READ[id] = read;
    return function (s) {
      var b = bandsFor(id, s);           // already in the active DISPLAY unit
      var sc = displayScale(b);
      var t = TILE_UNIT[id], m = t ? fam(t.fam) : null;
      var v = read(s);                   // …but the reading arrives in BASE units
      if (v != null && isFinite(v) && m) v = m.to(v);
      // Sub-samples go through the SAME `m.to()` as the reading above. That is the whole
      // safety property here: convert them anywhere else and a fine sample could land in a
      // different unit from the band it is plotted against, which is invisible until
      // someone flips to SI.
      // A fine row is PACKED — one Float64Array column per series, not an id-keyed dict
      // (see chartBuf in ui/app.js for the memory measurement that forced it). `RD.ChartCols`
      // is the id → column map app.js publishes alongside the rows; without a column this
      // tile simply falls back to broadcast-rate sampling, as it does when no sampler is set.
      // EVERY read is `isFinite`-guarded rather than `!= null`: an absent reading in a packed
      // row is NaN, and `NaN != null` is TRUE, so a null test would let it through.
      var fine = null, serId = TILE_SERIES[id], rows = RD.ChartFine;
      var col = (serId && RD.ChartCols) ? RD.ChartCols[serId] : null;
      if (col != null && rows && rows.length) {
        fine = [];
        for (var fi = 0; fi < rows.length; fi++) {
          var r = rows[fi];
          var fv = r.v ? r.v[col] : null;
          if (fv == null || !isFinite(fv)) continue;
          var flo = (r.lo && isFinite(r.lo[col])) ? r.lo[col] : fv;
          var fhi = (r.hi && isFinite(r.hi[col])) ? r.hi[col] : fv;
          fine.push(m ? { t: r.t, v: m.to(fv), lo: m.to(flo), hi: m.to(fhi) }
                      : { t: r.t, v: fv, lo: flo, hi: fhi });
        }
        if (!fine.length) fine = null;
      }
      return {
        value: (v == null || !isFinite(v)) ? null : v,
        // The tile's unit follows the display mode too. In US this is the authored string
        // (TILE_UNIT.us) and the write is a no-op; in SI it is what makes the tile agree
        // with the chart chip beside it, which is the whole of #237.
        unit: tileUnit(id),
        // Display resolution, set so the last digit is SIGNAL, not noise. At whole units a
        // tile flips occasionally, the way a real control-room indicator does; at one decimal
        // the tenths place was pure jitter and flipped on every render (~220 changes/minute,
        // which is what made the strip unreadable). Reactor power keeps its decimal: NIS
        // power genuinely wanders and operators read it to a tenth.
        // Sigmas in display units, re-measured at steady full power after the #231 engine
        // pass (60 s, hot_full_power): power 0.21 %, Tavg 0.09 °F, subcooling 0.09 °F,
        // pressure 0.56 psi, PZR level 0.12 %, SG level 0.31 %. Tavg/subcooling/PZR level
        // are ~3x quieter than when this was written (0.2–0.45 across the board), but even
        // 0.09 is close to a full 0.1 display step, so whole units still hold — do not add a
        // decimal back without re-measuring the tile you are changing. Since #238 the
        // resolution is PER DISPLAY UNIT (TILE_UNIT.d): the sigma above is a property of
        // the instrument, but how many digits it hides behind is a property of the unit —
        // 0.56 psi and 0.0039 MPa are the same noise and want 0 and 2 decimals.
        decimals: tileDigits(id, b),
        // sim clock drives the tile's sampling window (see comp_indicator_panel)
        t: (s.metadata && s.metadata.sim_time != null) ? s.metadata.sim_time : null,
        epoch: (s.metadata && s.metadata.timeline_epoch) || 0,   // another run: the trace begins again
        // THE SPEED DOES NOT SIZE THE TRACE (owner, 2026-09-03, #619 item 17: "Dont change the 6 vital indication strip chart time window when time warping."): ten plant-minutes at
        // every speed, see WINDOW_S in comp_indicator_panel. Delivered and unread.
        speed: (s.metadata && s.metadata.time_acceleration) || 1,
        fine: fine,
        // Display unit, and how it comes from the plant's own (a + b x reading), so the tile can turn the trace behind it with it.
        unitKey: U(), lin: m ? [m.to(0), m.to(1) - m.to(0)] : [0, 1],
        min: sc.min, max: sc.max,
        normLo: b.normLo, normHi: b.normHi,
        alarmLo: b.alarmLo, alarmHi: b.alarmHi,
        tripLo: b.tripLo, tripHi: b.tripHi,
        // '' (not null) so the tile CLEARS a stale note rather than keeping the last one —
        // `undefined` means "leave alone" in the component's tri-state contract.
        note: b.note || '', noteKind: b.noteKind || 'trip',
        cue: readoutAlarms(s)[id] || null   /* the alarm box + HI/LO (comp_indicator_panel applyCue) */
      };
    };
  }

  /* MSIV CLOSE TAKES A SECOND PRESS (#924). It trips the turbine and then the reactor, and one
   * click on the valve symbol did it with no question asked; the M8 HMI spec (§5.4, §5.5) and
   * Manuals/03 §2.0 list it as a two-press control, and the old board armed it with the same
   * CONFIRM? for 3 s that SCRAM uses (ui/app.js armedConfirm). The first press, on the valve or on its CLOSE button, turns
   * that button yellow and it reads CONFIRM? for 3 s; a press on either within that time closes the valve. Opening is one press.
   * Until 2026-12-23 CONFIRM? was a tag of its own over the turbine valve, and a late click landed on what was under it
   * (layman pass 2026-12-15). It is the button's own caption now, so a late press only asks again. verify_start_slb.js gates it. */
  var msivArm = null, msivEpoch = null, msivAt = 0;
  function epochOf(s) { return s && s.metadata ? s.metadata.timeline_epoch : null; }
  /* CONFIRM? stands only while there is a valve to close, on the plant it was asked about (critic 2026-12-23: the plant shut the
   * MSIV between the two presses, the button still read CONFIRM? and the second press sent open_msiv). */
  function simOf(s) { return s && s.metadata ? +s.metadata.sim_time || 0 : 0; }
  function msivHere(s) { return epochOf(s) === msivEpoch && simOf(s) >= msivAt; }   // same plant, not rewound past the press
  function msivOpenAny(s) { return !!(IN(s).msiv_open || DR(s).msiv_open); }        // indicated open, or drawn open: either can be closed
  function msivArmed(s) { return !!msivArm && msivHere(s) && msivOpenAny(s); }
  function disarmMsiv() {
    if (!msivArm) return;
    clearTimeout(msivArm);
    msivArm = null; paintMsivKey();
  }
  function fireMsivClose() { disarmMsiv(); cmd({ action: 'close_msiv' }); }
  function armMsivClose() {
    disarmMsiv();
    msivArm = setTimeout(disarmMsiv, 3000); msivEpoch = epochOf(snapNow()); msivAt = simOf(snapNow());
    paintMsivKey();
  }
  /* at once, not at the next broadcast: a paused plant sends none */
  function panelTile(id) { return refs && typeof document !== 'undefined' && document.querySelector ? document.querySelector('.pp-col .cc-tile[data-item="' + id + '"]') : null; }   // on the control panel with tabs, which stands beside the stage
  function paintMsivKey() {
    var stage = refs && refs.stage, tile = panelTile('bdVlvMsiv') || (stage && stage.querySelector ? stage.querySelector('[data-item="bdVlvMsiv"]') : null), b = tile && tile.querySelector('button');
    if (!b) return;
    var s = snapNow(), it = { id: 'bdVlvMsiv' }, D = RD.PwrBoardDriver, on = msivArmed(s);
    tile.classList.toggle('bd-msiv-confirm', on); tile.classList.toggle('pp-twice', on && !!askTile('bdVlvMsiv'));
    b.classList.toggle('bd-warn', on); b.classList.toggle('bd-fit-y', on); b._fit = on ? 'y' : '';
    if (s && b.firstChild) { b.firstChild.nodeValue = D.buttonLabel(it, s); b.title = D.buttonTitle(it, s); b.setAttribute('aria-label', b.title); }
  }

  /* THE BUTTON BESIDE EACH VALVE THE PLAYER CAN WORK (owner, 2026-12-23: "It is not clear that you can interface with the
   * valves. I think we should add a small button next to them that is contextual and changes from OPEN/CLOSE."). It names the
   * ACTION, from the INDICATION (HR1); the disc drawn is the plant's (DR), and a click on it changes what is drawn. These five are
   * every valve the diagram works by a click. The rest have their keys on a card: steam dump, atmospheric dump, turbine
   * control (LOAD and TRIP), letdown, charging. The code safeties have no switch. */
  var VALVE_OPEN = {
    porv: function (s) { return porvIndOpen(s); },
    imrppb3kuav: function (s) { return CS(s).porv_block_open !== false; },
    imrppxt2aqd: function (s) { return CS(s).accumulator_valve_open !== false; },
    imrpp2g2m8k: function (s) { return IN(s).afw_block_open !== false; },
    imrpp99kx2y: function (s) { return !!IN(s).msiv_open; }
  };
  var VALVE_KEYS = {
    bdVlvPorv: ['porv', 'the pressurizer relief valve (PORV)'],
    bdVlvBlock: ['imrppb3kuav', 'the PORV block valve'],
    bdVlvAccum: ['imrppxt2aqd', 'the accumulator isolation valve'],
    bdVlvAfw: ['imrpp2g2m8k', 'the auxiliary feedwater block valve'],
    bdVlvMsiv: ['imrpp99kx2y', 'the main steam isolation valve (MSIV)']
  };
  function valveKeyTitle(id, s) {
    var k = VALVE_KEYS[id];
    if (!k) return null;
    if (valveKeyFixed(id, s)) return 'This plant has no control for ' + k[1] + '.';
    if (id === 'bdVlvMsiv' && msivArmed(s)) return 'Press again within 3 seconds to close ' + k[1] + '. This trips the turbine and the reactor.';
    var open = VALVE_OPEN[k[0]](s);
    return (open ? 'Close ' : 'Open ') + k[1] + (open && id === 'bdVlvMsiv' ? '. It takes two presses, because it trips the turbine and the reactor.' : '.');
  }
  function valveKeyFixed(id, s) { return (id === 'bdVlvMsiv' && CS(s).msiv_fixed === true) || (id === 'bdVlvAccum' && CS(s).accumulator_valve_fixed === true); }
  Object.keys(VALVE_KEYS).forEach(function (id) {
    var vid = VALVE_KEYS[id][0];
    BUTTONS[id] = {
      press: function (s) { VALVE_TOGGLE[vid](!VALVE_OPEN[vid](s)); },
      label: function (s) { return id === 'bdVlvMsiv' && msivArmed(s) ? 'CONFIRM?' : VALVE_OPEN[vid](s) ? 'CLOSE' : 'OPEN'; }
    };
  });
  BUTTONS.bdVlvMsiv.warn = function (s) {
    if (msivArm && !msivArmed(s)) setTimeout(paintMsivKey, 0);      // the plant shut it, or another plant was loaded: the tile goes back too
    return msivArmed(s);
  };

  /* A KEY THAT STOPS COOLING ASKS ONCE MORE WHILE THAT COOLING RUNS, on the control panel with tabs (2026-12-28). A player who thinks another tab is open presses where its key would be, and one click on
   * TRIP BLOCKS, or into the BORON box, stopped the auxiliary feed or the injection. No order of the boxes clears every key: BORON comes first in the tabs of normal running and ECCS first in an accident, and their keys lie over each other. So the
   * four whose stop also takes away the automatic start, or that nothing starts again: the key reads CONFIRM? for 3 s, as the main steam valve does. START, AUTO, ALIGN and OPEN take one press always, and so does a stop with nothing running. The phone asks too (2026-12-29): there a finger covers the key and its neighbor, 5 px from AUTO or START. The classic boards have no tabs over each other and keep one press. */
  function askTile(id) { return panelTile(id) || (refs && refs.stage && refs.stage.querySelector ? refs.stage.querySelector('.bp-stage .cc-tile[data-item="' + id + '"]') : null); }
  var TWICE = {
    imrmssoa137: { runs: function (s) { return !!IN(s).afw_pump_running; }, what: 'stop auxiliary feed' },
    bdVlvAfw: { runs: function (s) { return !!IN(s).afw_pump_running && VALVE_OPEN.imrpp2g2m8k(s); }, what: 'close the auxiliary feed valve' },
    imrldz0wqds: { runs: function (s) { return eccsOn(s); }, what: 'stop safety injection' },
    ims3xfeye1q: { runs: function (s) { return CS(s).rhr_active === true; }, what: 'isolate the cooldown system' }
  }, PANEL_WORD = { imrsgjuh7l0: 'MANUAL', imrppquqg16: 'MANUAL', bdAdvMan: 'MANUAL' }, twice = null;   // PANEL_WORD: one word for one thing there; SPRAY, HEATER and CHARGING say MANUAL
  function asks(id, s) { return !!twice && twice.id === id && epochOf(s) === twice.epoch && simOf(s) >= twice.at && TWICE[id].runs(s); }
  function askOff() { if (!twice) return; var id = twice.id; clearTimeout(twice.clock); twice = null; paintAsk(id); }
  function paintAsk(id) {
    var t = askTile(id), b = t && t.querySelector('button'), s = snapNow(), on = !!s && asks(id, s); if (!b || !s) return; var D = RD.PwrBoardDriver, it = { id: id };
    t.classList.toggle('pp-twice', on); b.classList.toggle('bd-warn', on); if (b.firstChild) b.firstChild.nodeValue = D.buttonLabel(it, s) || (id === 'ims3xfeye1q' ? 'ISOLATE' : 'STOP'); b.title = D.buttonTitle(it, s) || ''; b.setAttribute('aria-label', b.title);
  }
  Object.keys(TWICE).forEach(function (id) {
    var b = BUTTONS[id], press = b.press, label = b.label;
    b.press = function (s, btn) {
      s = snapNow() || s; if (TWICE[id].runs(s) && askTile(id) && !asks(id, s)) { askOff(); twice = { id: id, epoch: epochOf(s), at: simOf(s), clock: setTimeout(askOff, 3000) }; paintAsk(id); return; }
      askOff(); press(s, btn);
    };
    b.label = function (s) { return asks(id, s) ? 'CONFIRM?' : label ? label(s) : null; };
    b.warn = function (s) { if (twice && twice.id === id && !asks(id, s)) setTimeout(askOff, 0); return asks(id, s); };
  });
  function askTitle(id, s) { var w = TWICE[id]; if (!w || !askTile(id)) return null; return asks(id, s) ? 'Press again within 3 seconds to ' + w.what + '.' : w.what.charAt(0).toUpperCase() + w.what.slice(1) + (TWICE[id].runs(s) ? '. It takes two presses while ' + (id === 'bdVlvAfw' ? 'a pump' : 'it') + ' runs.' : '.'); }

  // Clickable-valve toggle targets (component onControl 'toggle')
  var VALVE_TOGGLE = {
    imrpp2g2m8k: function (open) { cmd({ action: 'set_afw_block', open: open }); },   // AFW block valve (independent of pump START/STOP)
    imrpp99kx2y: function (open) {
      var now = snapNow();
      if (msivArm && !msivHere(now)) disarmMsiv();
      if (msivArm && !msivOpenAny(now)) return;             // the second press of a CONFIRM? never opens the valve that has just shut
      if (msivArm) { fireMsivClose(); return; }             // #924: two presses to close, on the valve or its key
      if (open) cmd({ action: 'open_msiv' }); else armMsivClose();
    },
    imrppb3kuav: function (open) { cmd({ action: open ? 'open_block_valve' : 'close_block_valve' }); },
    imrppxt2aqd: function (open) { cmd({ action: open ? 'open_accumulator_valve' : 'close_accumulator_valve' }); },
    // The PORV itself (#125). comp_porv has ALWAYS drawn a hit circle, a hover ring and a
    // pointer cursor and emitted onControl('toggle') — it was built to be operated and
    // then never wired, so the click landed on nothing. Opening uses the OPERATOR's
    // command (`open_porv_manual`), which a scenario can lock out; closing uses the shared
    // `close_porv`, deliberately, because that is the TMI-2 action and a stuck valve must
    // be able to defeat it. Do not route this around the failure.
    porv: function (open) { cmd({ action: open ? 'open_porv_manual' : 'close_porv' }); }
  };
  // EVERY pump renders art-only (no built-in toggle) — pump control lives entirely in the
  // separate buttons/panels, so a pump's control space never shifts its art and bends pipes:
  //   RCP       -> on-pump ON/OFF buttons (imrsjy1m9g/imrsjy59pnu -> set_rcp)
  //   ECCS      -> HPI START/STOP/AUTO panel (set_hpi); the pump reflects hpi_active
  //   feed      -> SG FEED RATE panel (set_feed_pump_speed)
  //   charging  -> CHARGING panel AUTO/MAN/OFF (OFF = charging pump off)
  //   condensate-> no control (always running); it doesn't need to be operated
  var ART_ONLY_PUMPS = { imrobpq4a70: 1, imrobnzlha1: 1, imrobph7xrq: 1, imrqp87ueqb: 1, imrqvzbd9hd: 1 };

  // ================================================================ LIVE PIPE TEMPERATURES
  // The board pipes are authored with a STATIC temp (pwr_board_data.js) — a hot-leg run
  // baked at 339 °C shows red even in Mode 5 cold shutdown. These pipes instead take a
  // live fluid temperature (°C) each snapshot so their color tracks the plant: the primary
  // coolant loop reads the RCS leg temps, the secondary main-steam header reads the SG
  // saturation temperature. Pipe id → temp(s); any pipe not listed keeps its authored temp.
  // Keyed by the pwr_board_data.js pipe `id` (stable), same idiom as the item maps above.
  // WARNING — these keys are pipe ids, and a pipe id CHANGES whenever the run is re-drawn
  // in the builder. The V2 re-export re-drew every primary run through the new tees and the
  // cold-leg cross, which silently orphaned 12 of these entries: nothing errors, the pipes
  // just freeze at their authored temps again. selfTest() now asserts every key still
  // exists, so the next re-export fails loudly instead of quietly going stale.
  var PIPE_TEMP = {
    // --- RCS hot leg (RV hot-out → tee → SG hot-in), and the surge line off it
    pms2ktktnan: function (s) { return DR(s).thot; },                     // RV hot-out → surge tee
    pms2ktjq4ma: function (s) { return DR(s).thot; },                     // surge tee → SG hot-in
    pms2kupl3b2: function (s) { return DR(s).thot; },                     // pressurizer surge (ties to the hot leg)
    // --- RCS cold leg (SG cold-out → tee → RCP → tee → spray tee → ECCS tee → tee → RV cold-in)
    pms2kovvgnh: function (s) { return DR(s).tcold; },                    // SG cold-out → tee
    pms2kozvu94: function (s) { return DR(s).tcold; },                    // tee → RCP discharge
    pms2kp1148p: function (s) { return DR(s).tcold; },                    // RCP suction → tee
    pms3yu50gqp: function (s) { return DR(s).tcold; },                    // tee → spray tee
    pmColdSpray: function (s) { return DR(s).tcold; },                    // spray tee → ECCS tee
    pms3yu3x86i: function (s) { return DR(s).tcold; },                    // ECCS tee → tee
    pms3x37ze9p: function (s) { return DR(s).tcold; },                    // tee → RV cold-in
    // Pressurizer spray is taken off the COLD leg (at its own tee), which is why spraying
    // condenses steam in the pressurizer: it is the coldest water in the primary.
    pms3ytzwwqw: function (s) { return DR(s).tcold; },                    // spray tee → pressurizer spray
    // --- main steam (saturated at SG pressure)
    pmrr499yfkb: function (s) { return satTempC(DR(s).steam_pressure); }, // main steam → turbine (TCV out)
    pmrr0u9nib3: function (s) { return satTempC(DR(s).steam_pressure); }, // steam dump → condenser bypass
    // Re-cut steam header (#371 diagram): SG → upstream tee → MSIV → downstream tee,
    // with the ADV branch off the upstream tee and the condenser dump off the downstream.
    pmsgu7y5cn4: function (s) { return satTempC(DR(s).steam_pressure); }, // SG steam-out → upstream tee
    pmsgu7yzs7q: function (s) { return satTempC(DR(s).steam_pressure); }, // upstream tee → MSIV
    pmsgu7mar1c: function (s) { return satTempC(DR(s).steam_pressure); }, // MSIV → downstream tee
    pmsgu156z57: function (s) { return satTempC(DR(s).steam_pressure); }, // downstream tee → TCV
    pmsgu16h63l: function (s) { return satTempC(DR(s).steam_pressure); }, // downstream tee → condenser dump
    // --- PORV relief path. NOTE V2 re-ordered this: the block valve is now UPSTREAM of the
    // PORV (pressurizer → block valve → PORV → quench drain), which is the prototypical
    // arrangement — the block valve exists to isolate a stuck-open PORV, so it has to be
    // between the pressurizer and the relief. Everything up to the PORV therefore carries
    // live RCS steam at saturation; only the line AFTER it is tailpipe.
    //   The tailpipe is the direct tell in the TMI-2 sequence (~82 °C seated → ~150 °C
    // passing), so it tracks the instrument rather than sitting at an authored red (#105 #6).
    pms3tda86bw: function (s) { return satTempC(DR(s).primary_pressure); }, // pressurizer ↔ block valve
    // A SHUT block valve cuts this leg off the pressurizer: it then holds what the tailpipe holds (owner, 2026-12-11:
    // "With the PORV block valve closed the line above it still showed water the same temperature as the line below it").
    pms3tcop5ni: function (s) { return blockShut(s) ? DR(s).porv_tailpipe_temp : satTempC(DR(s).primary_pressure); }, // block valve → PORV inlet
    pms3tdwi5n9: function (s) { return DR(s).porv_tailpipe_temp; },         // PORV → quench drain (tailpipe)
    pmSafetyDisch: function (s) { return DR(s).porv_tailpipe_temp; },       // code safeties → relief tank, the same discharge header
    // --- secondary condensate / feedwater loop. Feed pump and both its pipes carry the same
    // feedwater — one fwTemp so the pump's fluid colour matches the pipes into/out of it
    // (the cool→hot transition sits upstream, at the condensate pump / FW-heater junction).
    pms31qm4iqh: function (s) { return fwTemp(s); },      // feedwater: feed pump → tee
    pms31qjbqhy: function (s) { return fwTemp(s); },      // feedwater: tee → SG fw-in
    pmrr0ustj2z: function (s) { return fwTemp(s); },      // feedwater: polisher → feed pump suction
    pmrr0uryodr: function (s) { return condTemp(s); },    // condensate pump discharge → polisher
    pms2ihy5skm: function (s) { return condTemp(s); },    // condenser hotwell → condensate pump
    // --- circulating cooling-water loop (condenser ↔ cooling tower)
    pms3l89l83h: function (s) { return 25 + 0.14 * (DR(s).power_range || 0); }, // CW return (warm)
    pms3l83etan: function () { return 25; },                                    // CW supply (cold)
    // --- CVCS, ECCS, accumulators and AFW (#357 items 1 and 2). These eleven runs were the
    // last on the board still painting an AUTHORED temperature, and every one of them was
    // wrong in a way you can see: the letdown line rendered at 60 °C — cold-blue — while the
    // cold leg it takes suction from ran green at 292 °C, and the charging pair was authored
    // BACKWARDS, 102 °C on the pump SUCTION against 60 °C on the discharge that returns to the
    // RCS. (#350 gave all of them live FLOW; their colour was never revisited.)
    //
    // Two of the three groups tie to numbers this plant already owns, so they are not fits:
    //   letdown / charging discharge → `tcold`, because that is the node they connect to.
    //   ECCS + accumulators → `emergency.eccs_temp_c`, the RWST/SIT temperature the engine
    //     actually injects at (40 °C / 104 °F) — the same constant `stepCoolant`'s quench term
    //     reads, so the pipe cannot disagree with the physics.
    // The suction side is the third: the volume control tank and the condensate storage tank
    // are NOT modelled, so those runs take the RWST temperature as the nearest thing this
    // plant has to "a tank at containment ambient". DECLARED, not measured — what matters for
    // the board is that suction reads COOLER than discharge, which is the relationship that
    // was inverted.
    pms3l18h7og: function (s) { return DR(s).tcold; },      // letdown: cold leg → CVCS
    pms3l178g39: function (s) { return DR(s).tcold; },      // charging pump discharge → cold leg
    pms3x29yoq0: function () { return ECCS_T(); },          // charging pump SUCTION (tank-side)
    pms3x28fhhm: function () { return ECCS_T(); },          // VCT make-up leg → charging suction
    pms3xe4ia7n: function () { return ECCS_T(); },          // RWST cross-tie → charging line
    pms3x1rbkod: function () { return ECCS_T(); },          // RWST → ECCS pump suction
    pms3ytv6lm2: function () { return ECCS_T(); },          // ECCS pump discharge
    pms3l053p3x: function () { return ECCS_T(); },          // accumulator shutoff B
    pms3x3czo4r: function () { return ECCS_T(); },          // accumulators → cold leg
    pms31ro0qi0: function () { return ECCS_T(); },          // AFW valve A → feed line
    pms3kx59u4x: function () { return ECCS_T(); }           // CST → AFW valve B
  };

  // ================================================================ LIVE LINE FLOW (#350)
  // A pipe's dash VELOCITY, its RUN/STILL state and (on the relief line) its PHASE come from
  // the plant, not from the authored diagram *(OWNER, 2026-08-04, #350 item 10: "All dashed
  // lines rate of movement needs to scale with the flow rate.")*.
  //
  // ONE NUMBER PER SYSTEM, and that is the whole design. #231 already tried folding a
  // component's own 0–100 rate into its dash velocity and had to revert it, because every
  // fitting then ran at a different speed from the pipe it joins and the dashes stepped at
  // the joint. The fix is not to give up on live speed, it is to make the number a property
  // of the SYSTEM rather than of the element: `lineFrac` computes one fraction-of-rated per
  // train, and the pipes, tees, crosses, valves and pumps on that train all read it. Two
  // elements that meet are on the same train by construction, so they cannot disagree.
  //
  // Fractions are of RATED flow for that line, so 1.0 is the look the board has always had
  // and the whole board still reads 1.0 at hot full power — this changes nothing at the
  // operating point and everything on the way to and from it.
  // EVERY ENTRY IS ONE LINE'S OWN FLOW, not a whole plant area's — that distinction is what
  // lets the run-state below be AUTHORITATIVE rather than merely advisory. The first cut
  // lumped the steam dump in with main steam and would have drawn a shut dump valve passing
  // full flow at power, which is precisely the #236 class this board keeps re-learning.
  // #408 real scale: normal CVCS full-scale = orifice-A NOP flow (30 gpm on the
  // declared volume). The old 0.030 was the retired currency — dividing the real
  // 6.7e-5 frac/s by it quantized every CVCS line to dash-speed 0 (the #350/#364
  // ladder trap: a running system painted PAUSED).
  var CHG_RATED = 30 / 450000;
  var DUMP_CAP = 0.40;      // steam dump capacity, fraction of rated steam (the #220 40 %)
  var RATED_STEAM_KGS = 163;   // 300 MWt over a 1.84 MJ/kg steam-less-feed rise (359 lb/s)
  var ADV_CAP = (_SG.adv_max != null ? _SG.adv_max : 0.10);   // #371, from engine config
  /* THE CODE SAFETIES ARE LIFTING, as the board shows it. The plant publishes the valve (`safety_relief_active`) and a
   * count of its openings (`safety_lift_count`). The count is what reaches the board when a lift is shorter than a
   * frame: MEASURED (TMI start, block valve shut at 20 min, seed 42) a solid pressurizer lifts 104 times between 51 and
   * 100 min, each 0.3-0.4 s open, 14.5 s apart -- and at 60x one frame carries 10 plant steps. HOLD: OPEN stays up 20
   * plant-seconds past the last moment seen open, so that chatter reads as one long lift instead of a lamp blinking
   * every quarter second of wall time; lifts minutes apart still read as separate lifts. A count that moved is dated
   * to the previous snapshot, the earliest the lift can have ended. A rewind (time goes back)
   * or a load (a jump past a day) drops the memory, the leg latches' rule. */
  var SAFETY_HOLD_S = 20, _sfN = null, _sfT = null, _sfLast = null;
  // The plant-seconds one broadcast carries: speed x the 0.1 s broadcast (simulation_service NORMAL_MS). 360 s at 3600x.
  function snapStepS(s) { var a = s && s.metadata && s.metadata.time_acceleration; return (a > 0 && isFinite(a) ? a : 1) * 0.1; }
  // The hold, in plant-seconds: 20 s, or 2.5 broadcasts where those are longer (above 80x), so at any speed an OPEN
  // stays up for at least two updates instead of one tenth of a second of wall time.
  function safetyHoldS(s) { return Math.max(SAFETY_HOLD_S, 2.5 * snapStepS(s)); }
  function safetyLifting(s) {
    var i = IN(s), t = (s && s.metadata && typeof s.metadata.sim_time === 'number') ? s.metadata.sim_time : null, n = i.safety_lift_count;
    var hold = safetyHoldS(s);
    if (t != null && _sfT != null && (t < _sfT || t - _sfT > LEG_JUMP_S)) { _sfN = null; _sfLast = null; }
    /* A COUNT THAT ROSE since the last snapshot. Across one ordinary update (no longer than 1.5 broadcasts, or the hold)
     * the lift is current: light it now -- at 600x and 3600x every lift falls between two updates. Across a JUMP (a
     * fast-forward with no render between; MEASURED in the page: 1 -> 4 lifts across a 22-minute jump) the lift is dated
     * to the earlier snapshot, so the word does not light for a lift long over. A count that FELL (a load) lights nothing. */
    if (typeof n === 'number') {
      if (_sfN != null && n > _sfN && _sfT != null && t != null) {
        var normal = t - _sfT <= Math.max(1.5 * snapStepS(s), hold);
        _sfLast = Math.max(_sfLast == null ? -Infinity : _sfLast, normal ? t : _sfT);
      }
      _sfN = n;
    }
    if (t != null) _sfT = t;
    if (i.safety_relief_active === true) { if (t != null) _sfLast = t; return true; }
    return _sfLast != null && t != null && t - _sfLast < hold;
  }
  function reliefFlowing(s) {
    return porvDrawnOpen(s) && CS(s).porv_block_open !== false;
  }
  // The PORV as the board shows it: the commanded-position indication the lamp reads (owner, 2026-12-12, #943).
  function porvIndOpen(s) { return IN(s).porv_indicator === 'open'; }
  /* The PORV as the DRAWING shows it: disc, relief line, block-valve line, relief tank: the real disc (cutaway, above DR). The word,
   * its color and the OPEN/CLOSE key stay on the indication; a click on the disc acts on the disc as drawn (onControl). */
  function porvDrawnOpen(s) {
    var t = s && s.true_state;
    if (!cutaway() || !t || typeof t.porv_open !== 'boolean') return porvIndOpen(s);
    return t.porv_open || t.porv_stuck === true || t.porv_manual_open === true;   // the disc: porv_open alone is false behind a shut block valve
  }
  /* how far: a valve stuck part open stands at the failure's own share of its travel (#408), one that is told to open stands open */
  function porvFrac(s) {
    var f = cutaway() && (s.true_state || {}).porv_stuck === true && CS(s).porv_demand !== 'open' && (s.active_failures || []).filter(function (a) { return a && a.id === 'stuck_porv_open'; })[0];
    return f && f.severity > 0 && f.severity < 1 ? f.severity : 1;
  }
  function lineFrac(s) {
    var i = DR(s), c = CS(s);
    var porvFlowing = porvDrawnOpen(s) && c.porv_block_open !== false;
    /* The MSIV's INDICATED position (HR1). Downstream of a shut MSIV nothing moves: `sg_steam_flow` is everything
     * leaving the generator, and with the MSIV shut on an inside break that is the break (14 % severity), the ADV
     * and the safeties, all on the SG side. Shut, it drew steam past the valve to a tripped turbine (owner
     * 2026-12-15, note 2). An engine with no MSIV model reports no `msiv_open`: treated as open. */
    var msivOpen = i.msiv_open !== false;
    var chg = (i.charging_flow || 0) / CHG_RATED;
    var eccs = i.hpi_flow || 0;
    /* The water only the cooldown system moves: from the hot leg to the cold leg, through the reactor and round the
     * generator and the pump. It has no drawn pipe and no transmitter, so it is the plant's own two flows (the surge
     * line's rule: a picture of a pipe, not a gauge). 0 where the cooldown system never ran. */
    var t = (s && s.true_state) || {};
    var round = typeof t.rcs_tap_flow_pct === 'number' ? Math.max(0, t.pump_flow_pct - t.rcs_tap_flow_pct) : 0;
    return {
      // The RCS elbow-tap channel, NOT `rcp_running`. This is what makes item 18 fall out:
      // with the pumps stopped `rcs_flow` still reads the buoyancy-driven flow (#325 —
      // MEASURED 4.47 % two minutes into a station blackout), so the loop keeps a slow crawl
      // instead of freezing solid, and it does it from an INDICATION rather than from
      // `true_state.natural_circulation`, which #325 deliberately declined to put on the board.
      primary:  (i.rcs_flow || 0) / 100,
      // reactor vessel, hot leg to the cooldown take-off, cold leg from its return
      core:     ((i.rcs_flow || 0) + round) / 100,
      surge:    surgeFrac(s),
      spray:    (c.spray_valve_pct || 0) / 100,
      relief:   porvFlowing ? 1 : 0,
      safety:   safetyLifting(s) ? 1 : 0,   // the code safeties' discharge to the relief tank
      // SG outlet and the header up to the TCV carry EVERYTHING leaving the generator;
      // the two branches past it carry their own share.
      steam:    i.sg_steam_flow || 0,
      msl:      mslFrac(s, msivOpen),   // the header past the MSIV, to the turbine/dump tee
      turbine:  !msivOpen || i.steam_demand_low ? 0 : (i.steam_flow || 0),
      dump:     msivOpen ? dumpFrac(s) : 0,
      // ADV (#371) — scaled by its own capacity, which is a quarter of the condenser
      // dump's, so a fully-open ADV animates slower than a fully-open bypass. That is
      // the honest picture: it is the smaller valve.
      adv:      advPassing(s) ? (i.adv_valve / 100) * ADV_CAP : 0,
      feed:     i.condensate_flow || 0,   // fw_flow is main PLUS auxiliary feed: on auxiliary feed alone this line crept (critic, 2026-12-23)
      afw:      i.afw_flow || 0,
      // The one run downstream of the feed tee: it carries main feed AND auxiliary feed, so
      // it is still only when BOTH are — item 9, which no single-train gate could express.
      sgfeed:   (i.fw_flow || 0) + (i.afw_flow || 0),
      cond:     i.condensate_flow || 0,
      // Circulating water has no flow transmitter on this board; it runs or it does not,
      // and it stops with the circ pumps when the plant loses its cooling supply (item 14).
      cw:       i.condenser_cooling_available ? 1 : 0,
      charging: chg,
      letdown:  (i.letdown_flow || 0) / CHG_RATED,
      eccs:     eccs,
      // Charging-pump suction takes the VCT and the RWST cross-tie, so it moves for either.
      chgsuct:  Math.max(chg, eccs),
      accum:    i.accumulators_discharging ? Math.max(0.15, i.accumulator_flow || 0) : 0
    };
  }

  /* Steam LEAVES THE ATMOSPHERIC DUMP only when it is open and the steam generator stands above the air outside, both as
   * indicated. MEASURED 2026-12-23, cold shutdown, manual 100 %: 1.8 psia (0.012 MPa), no flow, and the valve was lit with
   * a full plume. The air is 14.7 psia (0.1013 MPa); it starts at 15.7 and stops at 15.1, so a reading on the line does not flicker. */
  function advPassing(s) { var i = DR(s); return (i.adv_valve || 0) > 2 && hyst('advSteam', i.steam_pressure, 0.108, 0.104); }

  /* Steam PAST THE MSIV, fraction of rated: only what leaves downstream of it — the turbine, the condenser dump and a
   * break outside containment (downstream of the MSIV). Not `sg_steam_flow`: that is everything leaving the generator,
   * and with the inside break it drew 0.30 of rated down a header whose turbine and dump were both shut (critic,
   * 2026-12-15). Like the surge line (surgeRate), this is a picture of a pipe, not a gauge: no transmitter sits on
   * this stretch, so it reads the plant's own total less the SG-side branches (ADV, safeties), and the break's
   * location off the active failure, the shell's own name for it (`steam_line_break_upstream` = inside). */
  function mslFrac(s, msivOpen) {
    if (!msivOpen) return 0;
    var i = DR(s), t = (s && s.true_state) || {}, af = (s && s.active_failures) || [], inside = false;
    for (var k = 0; k < af.length; k++) if (af[k] && af[k].id === 'steam_line_break_upstream') inside = true;
    var turb = i.steam_demand_low ? 0 : (i.steam_flow || 0), dn = turb + dumpFrac(s);
    if (inside || typeof t.steam_out_total !== 'number') return inside ? dn : (i.sg_steam_flow || 0);
    return Math.max(dn, t.steam_out_total - ((t.adv_flow_kgs || 0) + (t.sg_safety_kgs || 0)) / RATED_STEAM_KGS);
  }

  /* Steam the condenser dump is PASSING, fraction of rated. Its valve position is a demand: late in the Three Mile Island
   * run it stands wide open on a dry steam generator at 13 psi, and drew 40 % of rated steam down a line the header
   * feeding it was not carrying. What leaves the generator and is not the turbine's or the atmospheric dump's. */
  // the turbine's own steam, and all the steam the condenser takes in (dumped steam arrives there too)
  function turbSteam(s) { var t = (s && s.true_state) || {}, i = DR(s); return typeof t.steam_flow_normalized === 'number' ? t.steam_flow_normalized : i.steam_demand_low ? 0 : i.steam_flow || 0; }
  function condSteam(s) { return turbSteam(s) + dumpFrac(s); }
  function dumpFrac(s) {
    var i = DR(s), t = (s && s.true_state) || {};
    if (!hyst('dump', i.steam_dump_valve, 2, 0.5)) return 0;   // a valve resting on the threshold flashed the line
    var f = (i.steam_dump_valve / 100) * DUMP_CAP;
    if (typeof t.steam_out_total === 'number')
      f = Math.min(f, Math.max(0, t.steam_out_total - (t.steam_flow_normalized || 0) -
        ((t.adv_flow_kgs || 0) + (t.sg_safety_kgs || 0)) / RATED_STEAM_KGS));
    return f;
  }

  // ---- the speed ladder ------------------------------------------------------------
  // A dash-speed change is a visual DISCONTINUITY and cannot be made otherwise — CSS
  // computes progress as ((now − delay) / duration) mod 1 and `now` grows without bound, so
  // retiming an animation moves the dashes by an amount that depends on how long the page
  // has been open (std_pipe.setFlowSpeed carries the derivation). Quantising is what makes
  // that acceptable: a line only re-times when it genuinely changes flow band, the hop is at
  // most one dash period, and every element on the system hops together.
  //
  // Steps are fractions of rated. 0 means STILL (the line is paused outright, not crawled).
  // A 0.02 step was added for the #364 decay refit (2026-08-05). The bottom of this ladder
  // has to sit BELOW this plant's natural-circulation flow, or buoyancy-driven flow quantises
  // to 0 and the board paints a stopped loop — which is precisely the distinction item 18 and
  // the comment on `speedOf` say the board exists to show. Correcting decay heat moved that
  // flow 4.47 % -> 3.64 % (W ∝ Q^⅓, so a 2.4x cut in heat is a 1.34x cut in flow), which put
  // it under the old 0.04 floor: measured, `board_check` reported the primary loop, the RCP
  // discharge run and the RCP suction run all PAUSED during a blackout while `rcs_flow` read
  // 3.64 %. If natural circulation is ever re-tuned again, check this floor with it.
  var FRAC_STEPS = [0, 0.02, 0.03, 0.04, 0.06, 0.08, 0.11, 0.15, 0.20, 0.25, 0.32, 0.40, 0.50, 0.60, 0.70, 0.80, 0.90, 1.00, 1.12, 1.25, 1.60, 2.00];
  /* THE LOOP HAS ONE MORE STEP AT THE BOTTOM (critic, 2026-12-28): with little decay heat natural circulation settles lower than any step above. MEASURED, hot standby with no fuel burnt, five minutes after the pump
   * stopped: 1.84 %, and the reading said 700 gpm beside a loop that stood. 0.5 % is where the board's own figure turns to 1 %. The classic board keeps its ladder. */
  var LOOP_STEPS = [0, 0.005].concat(FRAC_STEPS.slice(1));
  /* THE INJECTION PIPE HAS ONE TOO: the first step above is 1.6 gpm there, and a trickle under it was drawn as standing water. From 0.2 gpm (0.8 L/min) its marks crawl, slower than any other flow of the board, so that it does not look like a stream (speedOf) */
  var INJECT_STEPS = [0, 0.0025].concat(FRAC_STEPS.slice(1));
  var BAND_HYST = 0.15;      // overshoot past a boundary, as a fraction of the step gap
  var _band = {};
  /* A two-threshold switch for something the board shows or hides on a reading: on at `on`, off again only at `off`.
   * A single threshold on a noisy channel flashes whenever the plant sits near it (owner, 2026-12-11). */
  var _hyst = {};
  function hyst(key, v, on, off) {
    if (v == null || !isFinite(v)) return (_hyst[key] = false);
    return (_hyst[key] = _hyst[key] ? v > off : v >= on);
  }
  function bandOf(key, frac) {
    if (!isFinite(frac) || frac < 0) frac = 0;
    var S = cutaway() && (key === 'primary' || key === 'core') ? LOOP_STEPS : cutaway() && key === 'eccs' ? INJECT_STEPS : FRAC_STEPS, i = S.length - 1;
    while (i > 0 && frac < S[i]) i--;
    var prev = _band[key];
    // Hysteresis on ADJACENT bands only. A jump of two or more bands is a real transient
    // (a trip, a break, a pump start) and must not be held back by a deadband.
    if (prev != null && Math.abs(i - prev) === 1) {
      var lo = Math.min(i, prev), edge = S[lo + 1], gap = edge - S[lo];
      if (i > prev ? frac < edge + gap * BAND_HYST : frac > edge - gap * BAND_HYST) i = prev;
    }
    _band[key] = i;
    return S[i];
  }
  // (2026-12-26) A tenth of the way up already at the smallest flow drawn, then straight to 1 at the circuit's normal flow, so that natural circulation is
  // seen to move; the tail of every mark follows the same number (std_pipe tailOf).
  // Fraction of rated → dash speed multiplier. Linear, because the dash IS the fluid: twice
  // the flow through the same pipe is twice the velocity. Floored at 0.1 (StdPipe's own
  // minimum) so a trickle reads as a slow crawl rather than as a stopped line — the
  // difference between "no flow" and "4 % flow" is exactly what item 18 asks the board to show.
  function speedOf(frac) { return frac <= 0 ? 0 : frac === INJECT_STEPS[1] ? 0.1 : Math.min(4, 0.16 + 0.84 * frac); }

  // Per-snapshot cache: lineFrac reads ~15 instruments and every pipe, fitting and pump asks
  // for it. Same once-per-snapshot idiom as IN().
  var _lf = { snap: null, out: null };
  function LF(s) {
    if (_lf.snap === s) return _lf.out;
    _lf.snap = s; _lf.out = lineFrac(s);
    return _lf.out;
  }
  /* EACH CIRCUIT AGAINST ITS OWN NORMAL FLOW (owner, 2026-12-26: "we could adjust speed and tail length to indicate flow rate"): a mark runs as fast, with as long a tail,
   * at 6 gpm (0.4 L/s) of charging as the coolant loop's at 100 %. MEASURED on the running plant, 2026-12-26: full power, charging 0.207 and letdown 0.42 of CHG_RATED;
   * a large loss of coolant, injection at 1000 psi (7 MPa) 0.224; auxiliary feed, one pump delivering, 0.333 of the two pumps' rating. The rest are fractions of their normal flow already. */
  var NORMAL = { charging: 0.207, letdown: 0.42, chgsuct: 0.207, eccs: 0.224, afw: 0.333, adv: ADV_CAP };
  function rel(s, sys) { return (LF(s)[sys] || 0) / (NORMAL[sys] || 1); }
  // The banded speed for a system, for anything that draws on it.
  function sysSpeed(s, sys) { return speedOf(bandOf(sys, rel(s, sys))); }

  // ---- pressurizer surge (#350 item 26) --------------------------------------------
  // The surge line is the one pipe on the board whose flow REVERSES in normal operation:
  // an insurge fills the pressurizer when the RCS expands, an outsurge drains it when the
  // RCS shrinks. It was drawn as a fixed one-way run, so it showed a permanent flow into a
  // pressurizer whose level was falling.
  //
  // THE PLANT'S OWN FLOW (`pzr_surge_kgs`, + into the pressurizer = the authored direction), where it is published. The rate
  // of the level stood for it until 2026-12-28 and has the wrong sign with the relief valve open: MEASURED at full power, turbine
  // tripped, 28 to 54 s after the opening the level falls 78 -> 72.6 % while 0.2 to 3.3 kg/s flow IN. SURGE_KG is that insurge's
  // own ratio (30 to 34 kg/s at 1.17 to 1.25 %/s), so the speeds and the thresholds below stay what they were. A plant without
  // the field keeps the level's rate.
  //
  // The rate is smoothed over SURGE_TAU seconds of SIM time. Two reasons, and the second is
  // the load-bearing one: the raw difference of a damped indication across one broadcast is
  // mostly quantisation, and an unsmoothed sign would flip the line's direction several times
  // a second on a plant that is merely holding level.
  var SURGE_TAU = 8;             // s — smoothing on the level derivative
  var SURGE_KG = 0.0375;         // %/s of level for each kg/s of surge
  var SURGE_FULL = 0.60;         // %/s of pressurizer level that reads as a full-speed surge
  /* STARTS at one rate, STOPS at a lower one, and reverses only on a real rate. One deadband of 0.012 %/s against an
   * indicated level whose own noise is 0.3 % was 457 stops and starts in the Three Mile Island run, the commonest flash
   * on the board; at 60x a broadcast is 6 s and the old 8 s smoothing hardly averaged it. The level is the plant's
   * own where it is published (this is a picture of a pipe, like the vessel's water, not a gauge: HR1). */
  var SURGE_ON = 0.012, SURGE_OFF = 0.006;
  var _surge = { t: null, level: null, rate: 0, on: false, dir: 1 };
  function surgeRate(s) {
    var ts = (s && s.true_state) || {};
    var lv = typeof ts.pzr_level_pct === 'number' ? ts.pzr_level_pct : IN(s).pzr_level;
    var t = (s && s.metadata && s.metadata.sim_time != null) ? s.metadata.sim_time : null;
    if (lv == null || !isFinite(lv)) return 0;
    if (t == null || _surge.t == null || t < _surge.t) {   // fresh mount, reset or rewind
      _surge.t = t; _surge.level = lv; _surge.rate = 0; _surge.on = false; return 0;
    }
    var dt = t - _surge.t;
    if (dt > 0) {
      var tau = Math.max(SURGE_TAU, 2 * dt);
      _surge.rate += ((isFinite(ts.pzr_surge_kgs) && ts.pzr_surge_kgs !== null ? ts.pzr_surge_kgs * SURGE_KG : (lv - _surge.level) / dt) - _surge.rate) * (dt / (tau + dt));
      _surge.t = t; _surge.level = lv;
      var a = Math.abs(_surge.rate);
      _surge.on = _surge.on ? a > SURGE_OFF : a >= SURGE_ON;
      if (a > SURGE_OFF) _surge.dir = _surge.rate < 0 ? -1 : 1;
    }
    return _surge.rate;
  }
  function surgeFrac(s) {
    var r = Math.abs(surgeRate(s));
    return _surge.on ? Math.max(0.05, r / SURGE_FULL) : 0;
  }
  // +1 = insurge (the authored direction, hot leg → pressurizer), −1 = outsurge.
  function surgeDir(s) { surgeRate(s); return _surge.dir; }

  // ---- pipe id → the system it belongs to ------------------------------------------
  // Same fragile contract as PIPE_TEMP: these are PIPE ids and a pipe id changes whenever
  // its run is re-drawn in the builder, so selfTest asserts every key is still live.
  var PIPE_SYSTEM = {
    // RCS loop — hot leg, cold leg, and the spray tap off the cold leg
    pms2ktktnan: 'core', pms2ktjq4ma: 'primary',
    pms2kovvgnh: 'primary', pms2kozvu94: 'primary', pms2kp1148p: 'primary',
    pms3yu50gqp: 'primary', pmColdSpray: 'primary', pms3yu3x86i: 'core', pms3x37ze9p: 'core',
    pms3ytzwwqw: 'spray',
    pms2kupl3b2: 'surge',
    // main steam — SG outlet and the header carry the total; the TCV and dump branches
    // carry their own share, which is why they are separate systems (see lineFrac).
    pmsgu7y5cn4: 'steam', pmsgu7yzs7q: 'steam', pmsgu7mar1c: 'msl', pmsgu156z57: 'msl',   // 'msl': past the MSIV
    pmrr499yfkb: 'turbine', pmrr14xbt2h: 'turbine',
    pmsgu16h63l: 'dump', pmrr0u9nib3: 'dump',
    // relief path — the whole run is either passing or dead-ended
    pms3tda86bw: 'relief', pms3tcop5ni: 'relief', pms3tdwi5n9: 'relief',
    pmSafetyDisch: 'safety',
    // condensate / feedwater
    pms2ihy5skm: 'cond', pmrr0uryodr: 'cond', pmrr0ustj2z: 'feed',
    pms31qm4iqh: 'feed', pms31qjbqhy: 'sgfeed',
    pms31ro0qi0: 'afw', pms3kx59u4x: 'afw',
    // circulating water
    pms3l89l83h: 'cw', pms3l83etan: 'cw',
    // CVCS + ECCS. `pms3x28fhhm` is the VCT leg (normal make-up) and `pms3xe4ia7n` the RWST
    // cross-tie — the pair #236 spent a session separating, so they must NOT share a system.
    pms3l178g39: 'charging', pms3x28fhhm: 'charging', pms3x29yoq0: 'chgsuct',
    pms3xe4ia7n: 'eccs', pms3x1rbkod: 'eccs', pms3ytv6lm2: 'eccs',
    pms3l18h7og: 'letdown',
    pms3l053p3x: 'accum', pms3x3czo4r: 'accum'
  };

  // Live phase overrides. Only the relief path has one, and it is item 6.
  //
  // WHAT THE PORV IS PASSING IS THE POINT OF THE TMI-2 LESSON. The relief run was authored
  // `phase: "water"` on two of its three legs, so a stuck-open PORV vented blue water at
  // 2200 psi in every state of the plant. A PORV on a pressurizer with a steam bubble
  // relieves STEAM; it only passes water once the pressurizer goes SOLID, which is the
  // condition the operator has to recognise and is the reason the relief is worth watching.
  //
  // Solid is read off the level drawn: full from 94 %, and in the cutaway until it is under 93 %, so a level resting on the edge does
  // not flicker. Without the flag it is the indicated level against 94 % alone, as 1.12 ships it.
  function pzrSolid(s) {
    var l = DR(s).pzr_level;
    return cutaway() ? hyst('solid', l, 94, 93) : (l || 0) >= 94;
  }
  // Downstream of a shut PORV block valve the relief line is vented to the quench tank, not the pressurizer.
  function blockShut(s) { return CS(s).porv_block_open === false; }
  var PIPE_PHASE = {
    pms3tda86bw: function (s) { return pzrSolid(s) ? 'water' : 'steam'; },
    pms3tcop5ni: function (s) { return pzrSolid(s) && !blockShut(s) ? 'water' : 'steam'; },
    pms3tdwi5n9: function (s) { return pzrSolid(s) && !blockShut(s) ? 'water' : 'steam'; },
    // The safeties' discharge: steam, shut or lifting (owner 2026-12-11: "shows open, with steam flow"). Shut, the line holds
    // what the tailpipe holds, the shut-block-valve leg's style; lifting off a solid pressurizer the discharge flashes.
    pmSafetyDisch: function (s) { return safetyLifting(s) && pzrSolid(s) ? 'water' : 'steam'; }   // lifting: the PORV tailpipe's rule
  };
  /* Which leg's steam and water each loop run carries (loopFill). The surge line hangs off the hot leg; the spray line is drawn
   * off the cold leg, so it carries what the cold leg holds. */
  var PIPE_LEG = {
    pms2ktktnan: 'hot', pms2ktjq4ma: 'hot', pms2kupl3b2: 'hot',
    pms2kovvgnh: 'cold', pms2kozvu94: 'cold', pms2kp1148p: 'cold', pms3yu50gqp: 'cold', pmColdSpray: 'cold', pms3yu3x86i: 'cold', pms3x37ze9p: 'cold',
    pms3ytzwwqw: 'cold'
  };
  // Live direction overrides (+1 as drawn, −1 reversed).
  var PIPE_DIR = { pms2kupl3b2: surgeDir };

  function pipeFlowOf(id, s) {
    var sys = PIPE_SYSTEM[id];
    if (!sys) return null;
    var frac = bandOf(sys, rel(s, sys));
    var ph = PIPE_PHASE[id], dr = PIPE_DIR[id], leg = PIPE_LEG[id];
    return {
      speed: speedOf(frac),
      active: frac > 0,
      phase: ph ? ph(s) : null,
      dir: dr ? dr(s) : 1,
      // one dash clock for the loop while both halves run at one speed, so the marks meet at the joints
      sys: sys === 'core' && frac === bandOf('primary', LF(s).primary || 0) ? 'primary' : sys,
      // steam by volume and how far it has settled (std_pipe dress); null: this line's phase is one or the other
      v: leg ? loopFill(s)[leg] : null,
      strat: leg ? loopFill(s).strat : 0
    };
  }

  // ================================================================ TRIP BLOCKS menu (task #5)
  // The trips an OPERATOR blocks — and only those (#600).
  //
  // ⚠ THIS LIST IS NOT "EVERY TRIP WITH A `blockable` FLAG". Two rows lived here for months
  // that no source gives the operator at all: RCS LOW FLOW and RCP BREAKER. WTSM 12.2
  // §12.2.3.12 (ML11223A301) is verbatim that their block is AUTOMATIC — *"All the reactor
  // coolant low flow trips are automatically blocked below the P-7 setpoint (10% power)."* —
  // and PWR2 implements exactly that, as the `atPower` gate on its `lo_flow` function. The
  // retired plant modelled the automatic permissive as a pushbutton and this panel inherited
  // the list by reference (the #534 pattern); the rows drew ENABLED on every plant state and
  // each press threw, until #564 made them go dark instead. Dark was better than throwing and
  // still wrong: a row for an action the plant does not have is a claim about the plant.
  // A NEW ROW NEEDS A SOURCE SAYING AN OPERATOR TAKES IT, not a `blockable` flag.
  //
  // `sub` may be a function (s) -> string where the caption carries a unit or a setpoint — it
  // is rendered per popover open, so it follows the display mode like every other number on
  // the board.
  //
  // ⚠ AND EVERY SETPOINT IN A CAPTION COMES FROM THE SNAPSHOT, never from `_PROT` and never
  // from a literal (#600, the #556/#557 class). `_PROT` is `RD.PWR_CONTROL.protection` frozen
  // at script load — the RETIRED plant's table, whichever plant is actually running. Measured
  // on the shipped plant: this list said "STARTUP TRIP · 25%" over a 35 % setting the power
  // TILE was already drawing correctly from the same snapshot, and read the pressure trip at
  // 1800 psi against a published 1775. `spPct`/`spPress` below read `trip_block_status`, which
  // is the running plant SPEAKING, and fall back to the static table only for a snapshot that
  // publishes nothing (an old recording, a minimal fixture) — the legacy shape, unchanged.
  //
  // The captions are ALL CAPS *(OWNER DIRECTIVE, 2026-08-04: "All text should be in all caps
  // except units should follow standard unit conventions for capitalization.")*. Note the
  // pressure ones interpolate their unit through `uStr`, so the exemption is structural here —
  // the caps live in the literal prose and the unit string is never touched by it.

  /* The live setpoint a plant publishes for one blockable trip, or null when it publishes
   * none. A FUNCTION, so the fallback is testable without rendering a popover (#564's lesson,
   * applied to the caption this time and not only to the button state). */
  function blockSp(s, id) {
    var st = (s && s.rps_state && s.rps_state.trip_block_status) || {};
    return (st[id] && typeof st[id].setpoint === 'number') ? st[id].setpoint : null;
  }
  /* A PERCENT-OF-RATED setpoint (the flux trips), and it prints NOTHING when the plant did not
   * publish one — no fallback figure at all.
   *
   * A caption with no number is honest; one with the wrong plant's number is what #600 was filed about. */
  function spPct(s, id) {
    var v = blockSp(s, id);
    return v == null ? '' : v.toFixed(0) + '% · ';
  }
  /* A PRESSURE setpoint, in the board's display unit; nothing when the plant published none. */
  function spPress(s, id) {
    var v = blockSp(s, id);
    return v == null ? '' : dP(v) + ' ' + uStr('press', 'psi');
  }

  /* The power a block waits to be under, where the plant publishes one (#842). */
  function maxPower(s, id) {
    var r = ((s && s.rps_state && s.rps_state.trip_block_status) || {})[id];
    return r && typeof r.max_power_pct === 'number' ? ' · ONLY BELOW ' + r.max_power_pct.toFixed(0) + '% POWER' : '';
  }

  var BLOCKABLE_TRIPS = [
    { id: 'lo_press', label: 'PZR PRESS LO-LO',
      sub: function (s) { return 'REACTOR TRIP · ' + spPress(s, 'lo_press') + ' (P-11 PERMISSIVE)' + maxPower(s, 'lo_press'); } },
    // The startup net, in the order the ascension takes it (#601): the intermediate-range trip
    // arrives first, the power-range low setting second. Both are P-10 and both are the
    // operator's — WTSM 12.2's P-10 list, items 1 and 2, are two separate operator actions,
    // and item 1 also carries the C-1 high-flux rod stop.
    { id: 'ir_high', label: 'IR HIGH FLUX',
      sub: function (s) { return 'STARTUP TRIP · ' + spPct(s, 'ir_high') + '(P-10 PERMISSIVE) · ALSO BLOCKS THE ROD STOP'; } },
    { id: 'pr_low_setpoint', label: 'PR HIGH (LOW SETPT)',
      sub: function (s) { return 'STARTUP TRIP · ' + spPct(s, 'pr_low_setpoint') + '(P-10 PERMISSIVE)'; } },
    /* SI BLOCK (#564 item 2, the half nobody had named). The panel drew five rows and the
     * running plant publishes a block this panel had NO ROW FOR — so blocking safety injection,
     * which is a real operator action on every cooldown, was unreachable from the board while
     * three rows that do nothing were live. Both trips watch pressure DOWNWARD and neither
     * auto-blocks on the way down; both need P-11, which is why the pressure setpoint comes
     * down first. Its sub line reads the live setpoint, like lo_press above. */
    { id: 'si_trip', label: 'SI REACTOR TRIP',
      sub: function (s) {
        var st = (s && s.rps_state && s.rps_state.trip_block_status) || {};
        var sp = st.si_trip && typeof st.si_trip.setpoint === 'number' ? st.si_trip.setpoint : null;
        return 'REACTOR TRIP · ' + (sp == null ? 'LOW PRESSURE' : dP(sp) + ' ' + uStr('press', 'psi')) +
               ' (P-11 PERMISSIVE) · ALSO BLOCKS SI ACTUATION';
      } },
    // THE P-6 ROW (OWNER RULING 2026-09-26, "B"): the source-range high flux trip, and taking the
    // block also removes the detector high voltage (NUREG-1431 B 3.3.1), so the SR tile goes dark.
    // The setpoint is the plant's (`trip_block_status.sr_high.setpoint`, cps); no fallback figure.
    // LAST ON THE CARD, deliberately: the plant releases this block on its own after every trip
    // (the 5E-11 A reset), and a row that gains a message line pushes every row below it — at the
    // bottom it moves nothing under the cursor (verify_board_cues, the pass-5 height hold).
    { id: 'sr_high', label: 'SR HIGH FLUX',
      sub: function (s) {
        var v = blockSp(s, 'sr_high');
        return 'STARTUP TRIP · ' + (v == null ? '' : v.toExponential(0).replace('e+', 'E') + ' cps · ') +
               '(P-6 PERMISSIVE) · ALSO SWITCHES OFF THE DETECTOR';
      } }
  ];

  /* OUTSIDE-CLICK DISMISSAL FOR THE TRIP BLOCKS POPOVER (#690; owner playtest #675 section A,
   * verbatim: "Trip block popup should disappear when clicking anywhere outside that popup.").
   * This is the first click-away in the product — there was no pattern here to copy, so the
   * three choices below are the whole design and each one is load-bearing.
   *
   *  1. THE LISTENER LIVES WITH THE POPOVER, NOT WITH THE BOARD. It is armed in
   *     `toggleTripBlocks` when the panel opens and torn down in `closePop`, so there is exactly
   *     one while a panel is up and none otherwise. That is also the unmount/remount teardown:
   *     `onMount` already calls `closePop()`, so a board rebuild cannot leave a listener behind
   *     on a detached stage. Nothing else has to remember to clean up.
   *  2. THE HOST IS `document` (WIDENED #721, see below). THE TRIP BLOCKS BUTTON IS EXEMPT, and
   *     that guard is what makes the panel openable at all. The button toggles on 'click'; this
   *     listener runs on 'pointerdown', which fires FIRST. Without the exemption a press on the
   *     button while the panel is up would close it here and then the click would re-open it, so
   *     the button could never shut it — the panel would be dismissible by every press except the
   *     one an operator would try. A press inside the panel is exempt for the obvious reason: the
   *     rows are buttons.
   *
   * pointerdown rather than click so the panel goes away on the press, and in the CAPTURE phase
   * so a handler that ever starts calling stopPropagation cannot strand it open.
   *
   * ---------------------------------------------------------- WIDENED 2026-09-21 (#721, RULED)
   * The host used to be the board wrap, on the reading that "outside that popup" meant "outside
   * the popup, on the board". The owner's ruling took the #675 sentence literally: outside the
   * popup, full stop. MEASURED with the board-scoped host: the Instructor tab, the time controls
   * and the alarms/chart strip all left the panel open, because none of them lives inside the
   * board wrap. The host is `document` now — the exemptions above are what keep it from also
   * closing on the button that opens it or a press inside the card.
   *
   * TWO MORE THINGS DISMISS IT, SAME RULING:
   *   - Escape, via a `keydown` listener armed and torn down alongside the pointerdown one —
   *     same one-while-up, none-otherwise lifetime, same `closePop(true)` acknowledge path.
   *   - Focus returns to the opener. `closePop` hands it back to the button that was passed to
   *     `armPopAway`, but DEFERRED one tick (`setTimeout(…, 0)`), not synchronously — a real
   *     mouse press on another focusable control (the Instructor tab, a speed button…) assigns
   *     that control's OWN focus as the browser's native default action of the mousedown, which
   *     runs AFTER this capture-phase listener returns. Focusing the opener synchronously here
   *     would be overwritten by that default action a moment later; the deferral runs after it.
   *     Escape and the opener's own second press have nothing competing for focus, so the same
   *     deferred call is harmless there too — same visible result, just one tick later.
   *
   * NOT done: putting the popover in the tab order (item 2 of #721's body). That is a
   * roving-focus job with no precedent in this product — left as a known, written-down gap;
   * shift-tab back to the button and Enter still work. */
  /* ==================== THE TRIP-BLOCK MESSAGE STATE (#738, #716) ====================
   * *(OWNER RULING, 2026-09-13: "I don't want to add new UI elements to the main board. What if
   * we flash the permissive button amber when there's a message and put the permissive messages
   * and status inside the popup permissive card? When the user opens the card and then closes it
   * the permissive card opening button stops flashing.")*
   *
   * NO NEW BOARD REAL ESTATE. That is the constraint, not a preference — a permissive lamp row on
   * the board was refused. Everything lives on the TRIP BLOCKS button and inside its card.
   *
   * ------------------------------------------------------------------ WHAT COUNTS AS A MESSAGE
   * ONE rule flashes: A BLOCK WENT AWAY AND THE PLAYER DID NOT DO IT. Three other candidates were
   * measured across `pwr_startup`, `pwr_raise_power`, `pwr_lower_power` and `pwr_cooldown` driven
   * end to end (inbox/738/incidence.js) and each is excluded on evidence, not taste:
   *
   *   flashes per leg                       startup  raise  lower  cooldown
   *   (a) block dropped, no player command        0      0      0      0    <- SHIPPED
   *   (b) blocked while its permissive gone       0      0      0      0    <- unreachable
   *   (c) the player released it                  0      0      0      0    <- status, never a flash
   *   (d) a block became AVAILABLE               38      0      0     14    <- DISQUALIFIED
   *
   * (d) IS THE ONE THAT LOOKS REASONABLE AND IS NOT. 38 flashes on a single startup, all of them
   * the plant wandering across a permissive — power at 7.68 / 7.87 / 8.04 %, pressure at 1976 /
   * 1974 / 1974 psia (13.62 / 13.61 / 13.61 MPa), over and over. That is rebuilt alarm fatigue.
   *
   * (b) CANNOT HAPPEN: the engine REVOKES a block the instant its permissive is lost
   * (pwr2_protection.js:623-639, the #295/#507 anti-defeat law), so "blocked while the permissive
   * is gone" cannot persist past the tick that clears it.
   *
   * (a) IS ZERO ON EVERY AUTHORED ROUTE — which is what an exception annunciator SHOULD score on
   * the happy path — and fires exactly once per real event when a player deviates: MEASURED
   * (inbox/738/deviation.js), blocking below P-11 and driving pressure back up gives exactly one
   * drop PER ROW — two rows lose their block, so two messages, one each; blocking above P-10 and
   * inserting the bank gives the same shape. AND IT CANNOT
   * CHATTER: parked ON the P-11 boundary with a block that had actually taken hold, 1 drop and 0
   * regains over 3000 broadcasts, because the revoke law only ever CLEARS and never re-places.
   * That is the structural difference from (d), which is an availability edge and chatters by
   * nature.
   *
   * ------------------------------------------------------- THIS CODE MUST NOT RE-DERIVE A LAW
   * A DESIGN RULE FOR THIS CHANGE, and it is written here because it was learned here. The
   * incidence harness re-derived P-10 as "power >= 10 %" against this plant's SOURCED 8 %
   * (P10.frac = 0.08, Ginna TS Bases B 3.3.1, ML20339A221) and manufactured 16 phantom events on
   * one leg before the constant was checked. So nothing below compares a pressure or a power to
   * anything: the permissive arrives on the snapshot as `trip_block_status[id].permissive`, which
   * pwr2_shell publishes from the protection module's own p10_met / p11_permit for exactly this
   * consumer. If you find yourself typing a setpoint into this file, stop.
   *
   * ------------------------------------------------------------------ ACKNOWLEDGE SEMANTICS
   * ⚠ THIS SECTION WAS REWRITTEN 2026-09-14 AND THE OLD RULE IS THE ONE YOU WILL BE TEMPTED TO
   * RESTORE. It said "CLOSING the card acknowledges, not opening — acknowledging on open would
   * clear a message the player has not read yet", and it was deliberate. The owner played it:
   *
   *   *(OWNER, 2026-09-14: "I don't like the new yellow warnings on the permissive box and the
   *   yellow permissive button. They persist for too long even after they are relevant. The yellow
   *   permissives button should stop being yellow after being opened. The yellow warnings on the
   *   card should go away after being viewed.")*
   *
   * A CUE THAT SURVIVES BEING LOOKED AT STOPS MEANING "LOOK AT THIS". That is the whole argument,
   * and it beats the old one: the old rule protected against clearing something unread, but the
   * card IS the reading — there is nothing else to open — so by the time the close arrives the
   * message has already been read, and every subsequent second of amber is the board shouting
   * about something the player has dealt with. Two openings later it is still shouting.
   *
   * SO THERE ARE NOW TWO ACKNOWLEDGES, at two different grains, and they are not the same event:
   *
   *   THE BUTTON stops flashing THE MOMENT THE CARD IS OPEN (`tbAck`, set from refreshTripBlocks
   *     on every refresh while the card is up — not from the close). "The open is the
   *     acknowledgement." Setting it on every refresh rather than once at open is what makes a
   *     message that ARRIVES while the card is open acknowledged too: the player is looking at it.
   *
   *   A ROW's amber clears WHEN IT HAS BEEN VIEWED (`tbSeen`), and "viewed" is: the card was open
   *     and this row was rendered in it. The latch is recorded at render (`tbSeenPend`) and COMMITTED
   *     AT THE CLOSE — deliberately, and this is the one place the two grains differ. Clearing a
   *     row's amber in the same frame it is first drawn would mean the amber is never seen at all,
   *     and the amber's whole job is to point at WHICH of the four rows lost its block. So it
   *     stands for the viewing that is reading it, and is gone from the next opening onward. That
   *     is what "persist for too long" was about: it used to stand for ever, across every future
   *     opening, until the row happened to be re-blocked.
   *
   * WHAT CLEARING THE CUE MUST NOT CLEAR IS THE FACT — WHILE IT IS A FACT. Since 2026-09-26 (owner
   * ruling "Clear it", see noteTripBlockEvents) the message itself goes when the permissive allows
   * blocking again: the cause it names is then no longer true. Until then, this holds:
   * #738 exists because the plant silently
   * revoked a block the player had placed. The row still says "RELEASED BY THE PLANT — <cause>",
   * the status line still says what the lineup is and which rows are waiting on a permissive, and
   * the player's own releases still carry their standing note. Only the amber goes. And a FRESH
   * revoke after a dismissal takes the next `tbSeq`, which is higher than both `tbAck` and that
   * row's `tbSeen` — so it flashes again, by construction. A cue that dismisses permanently would
   * be worse than one that nags.
   *
   * IT CLEARS ALL OUTSTANDING MESSAGES, not one. The card shows every row at once, so opening it
   * means "I have seen the lineup"; clearing row by row would need per-row controls inside the
   * card, which is the new UI the ruling refused.
   *
   * A NEW MESSAGE AFTER AN ACKNOWLEDGE FLASHES AGAIN, and that is a SEQUENCE, not a time window.
   * Every event takes the next `tbSeq`; acknowledging records the highest seq seen. A later event
   * has a higher seq and is therefore unacknowledged by construction. A timestamp comparison
   * would have been a window, and windows rot.
   *
   * ------------------------------------------------------------------ WHAT SURVIVES A RELOAD
   * THE FLASH DOES NOT, AND THAT IS DELIBERATE. `tbReset` drops the message state whenever the
   * world is replaced — a load, a reset, a plant switch — so nothing is carried across a seam and
   * nothing false is raised at one.
   *
   * ⚠ AN EARLIER VERSION OF THIS NOTE GAVE THE WRONG REASON, AND THE WRONG REASON WAS LOAD-BEARING.
   * It said a load raises nothing "because after a load there is no previous broadcast, so there is
   * nothing to detect". `tbPrev` is module state and SURVIVES a load; the zero that was measured
   * came from something else entirely — the save happened to hold the row BLOCKED, so the load
   * re-blocked it and the re-block branch cleared the message. Save it UNBLOCKED and the same code
   * raised a false one. The explicit reset is what makes the claim true; the argument never did.
   *
   * What the CARD says is derived from STATE instead (blocked / permissive, read fresh every
   * broadcast), so the lineup and the permissive status are correct immediately after a load. The
   * split is deliberate: the flash is a live annunciator, the card is the record. */
  var TB_IDS = ['sr_high', 'lo_press', 'ir_high', 'pr_low_setpoint', 'si_trip'];
  var tbSeq = 0, tbAck = 0;
  var tbPrev = null;      // last broadcast's per-row {blocked, permissive}, null before the first
  var tbMsg = {};         // id -> { seq, text } — an outstanding "you did not do this" message
  var tbNote = {};        // id -> standing status text for a release the PLAYER made (case (c))
  /* id -> the highest message `seq` the player has VIEWED on that row, and the same for the
   * viewing currently in progress. Two maps rather than one because the commit is deferred to the
   * close — see ACKNOWLEDGE SEMANTICS above for why a row's amber must survive the frame that
   * draws it. `tbSeenPend` is what the open card is accumulating; `tbSeen` is what it has banked. */
  var tbSeen = {}, tbSeenPend = {};
  /* id -> { want: <the blocked state the player asked for>, n: <broadcasts left> }.
   *
   * A DIRECTED, SINGLE-USE EXPECTATION — not a blind "the board touched this row recently" window,
   * which is what shipped first and was wrong at speed. A broadcast is 100 ms of WALL time, so a
   * 3-broadcast window is 0.3 s of plant time at 1x and **180 s at 600x** (the speed ladder goes to
   * 3600x). A player who blocks the low-pressure trip during a heatup, then runs at 600x, would
   * have had a genuine P-11 revoke inside the next three plant-MINUTES silently attributed to
   * themselves — which is #716's own scenario, annunciated as "released by you".
   *
   * Directed and single-use fixes both ends of that. It absorbs only the transition the player
   * actually asked for, and is CONSUMED by it, so a second change on the same row is the plant's
   * however fast the clock is running. The broadcast count stays as the unit because the question
   * it answers is "has my command been reflected yet", which is command latency and therefore wall
   * time — 2 is one more than the synchronous path needs (`set_trip_block` reaches the engine
   * inside handleCommand, so the next render already shows it). */
  var tbSelf = {};

  /* ONE ASSIGNMENT, TWO CALLERS, AND THAT IS THE POINT. The row's click handler and the test
   * accessor must not each write this — a test accessor that RE-IMPLEMENTS what it is standing in
   * for turns the production line into a dark wire, and this one did: deleting the click handler's
   * assignment left `run_pwr2_board` 96/96 with 33/33 mutations caught and `verify_board_check`
   * 272/272, both green, while every player release started flashing "RELEASED BY THE PLANT".
   * Found by the #738 quality pass. */
  function tbMarkSelf(id, want) { tbSelf[id] = { want: want, n: 2 }; }

  /* THE WHOLE MESSAGE STATE IS SESSION STATE OVER ONE WORLD, and it has to be dropped when the
   * world is replaced. MEASURED before this existed (#738 quality pass, reproduced independently):
   * a board sitting on `cold_shutdown` with all four trips blocked, then a plant switch to
   * `hot_full_power` and one render, raised TWO false messages — "RELEASED BY THE PLANT — pressure
   * rose above the shutdown permissive (P-11)", unacknowledged, so the button flashed amber on a
   * brand-new plant for an event that never happened. The mount render compares the new lineup
   * against the PREVIOUS world's `tbPrev`.
   *
   * Reachable in production by the RESET button and by a plant/engine switch (both `ui/app.js`
   * paths go reset -> rebuildPlantUI -> render), and by loading a save. The in-repo precedent is
   * `ui/panels/one_over_m.js`, which self-clears its points on plant change, reset and rewind for
   * exactly this reason — a scratchpad about a world that no longer exists.
   *
   * NOTE WHY THE INCIDENCE STUDY DID NOT CATCH IT: inbox/738/incidence.js drives four PROCEDURE
   * REPLAYS, and a replay never crosses a session seam. Its zero is true for what it measured. */
  function tbReset() {
    tbSeq = 0; tbAck = 0; tbPrev = null; tbMsg = {}; tbNote = {}; tbSelf = {};
    tbSeen = {}; tbSeenPend = {};
  }

  /* Has this row's outstanding message been VIEWED? See ACKNOWLEDGE SEMANTICS. A row with no
   * message is trivially nothing-to-view, and `tbSeen` is compared by SEQUENCE for the same reason
   * `tbAck` is: a later message on the same row is a different event and un-views it by
   * construction, where a boolean flag would have swallowed it. */
  function tbRowUnviewed(id) {
    var m = tbMsg[id];
    return !!(m && m.seq > (tbSeen[id] || 0));
  }

  /* THE CONDITION, NEVER THE NUMBER *(the owner's card text, and HR1 the right way round)*.
   * MEASURED instrument-vs-truth gap at both revokes: P-11 fired at 1965 psia (13.55 MPa)
   * INDICATED against a 1972 psia (13.60 MPa) setpoint, and P-10 at 8.65 % indicated against a
   * sourced 8.0 %. The revoke reads TRUE pressure; the player reads the board. Printing the
   * setpoint would teach a number their own gauge contradicts — they would watch it pass with the
   * block still on and lose it seven psi later. Name the condition and the interlock instead. */
  function tbCause(id, r) {
    if (r && r.at_power) return 'reactor power rose above the at-power permissive (P-7)';   /* #842 */
    if (id === 'sr_high') return 'reactor power fell below the source-range permissive reset (P-6)';
    return (id === 'ir_high' || id === 'pr_low_setpoint')
      ? 'reactor power fell below the startup permissive (P-10)'
      : 'pressure rose above the shutdown permissive (P-11)';
  }

  /* Per-broadcast, whether or not the card is open — which is the entire point. Called from
   * `afterRender`, so it sees every broadcast the board does. */
  function noteTripBlockEvents(s) {
    var st = (s && s.rps_state && s.rps_state.trip_block_status) || null;
    if (!st) return;
    var now = {};
    TB_IDS.forEach(function (id) {
      var r = st[id];
      if (!r) return;
      now[id] = { blocked: r.blocked === true, permissive: r.permissive === true };
      var p = tbPrev && tbPrev[id];
      if (p && p.blocked === true && now[id].blocked === false) {
        var mine = !!(tbSelf[id] && tbSelf[id].want === false);
        if (mine) delete tbSelf[id];          // single-use: the next change on this row is the plant's
        if (mine) {
          /* (c) THE PLAYER RELEASED IT. No flash — they did it a moment ago. But it must not
           * vanish either: #738's harm is precisely a release the player made and then forgot,
           * with the walkthrough step still green. It becomes standing status in the card. */
          tbNote[id] = 'released by you — this trip is LIVE again';
          delete tbMsg[id];
        } else {
          /* (a) THE PLANT TOOK IT. This is the message. */
          tbSeq++;
          tbMsg[id] = { seq: tbSeq, text: 'RELEASED BY THE PLANT — ' + tbCause(id, r) };
          delete tbNote[id];
        }
      }
      /* Re-blocking clears whatever the row was saying: the lineup is what the player asked for
       * again, so there is nothing outstanding about it. */
      if (p && p.blocked === false && now[id].blocked === true) {
        delete tbMsg[id]; delete tbNote[id];
        if (tbSelf[id] && tbSelf[id].want === true) delete tbSelf[id];
      }
      /* THE REASON CLEARS WHEN IT STOPS BEING TRUE *(OWNER RULING, 2026-09-26, selected "Clear it":
       * "The message disappears once the permissive allows blocking again, so the panel only shows
       * reasons that are currently true.")*. "Pressure rose above P-11" is a claim about the plant
       * NOW; back under P-11 the row can be blocked again and the line was a stale reason on a
       * cooldown (layman pass 7: still drawn at 1930 psi). The revoke happens with the permissive
       * LOST, so this cannot fire on the broadcast that raised the message, and it cannot chatter:
       * nothing re-raises a message without the player re-blocking first. The header count reads
       * `tbMsg` through `tbMessages`, so it follows. */
      if (tbMsg[id] && now[id].blocked === false && now[id].permissive === true) delete tbMsg[id];
    });
    tbPrev = now;
    /* Expire anything the plant never delivered, so a refused or lost command cannot leave a
     * standing "this row is mine" that mis-attributes a revoke minutes later. */
    TB_IDS.forEach(function (id) {
      if (tbSelf[id] && --tbSelf[id].n <= 0) delete tbSelf[id];
    });
  }

  /* Is anything outstanding that the player has not closed the card on since? */
  function tbUnacked() {
    for (var i = 0; i < TB_IDS.length; i++) {
      var m = tbMsg[TB_IDS[i]];
      if (m && m.seq > tbAck) return true;
    }
    return false;
  }
  /* Exposed for the gate — the flash is a CLAIM about state, and a check that can only read a
   * class off a button is testing the renderer, not the rule (#727's lesson, applied up front). */
  function tbMessages() {
    return TB_IDS.map(function (id) {
      return { id: id, msg: tbMsg[id] ? tbMsg[id].text : null, note: tbNote[id] || null,
               unacked: !!(tbMsg[id] && tbMsg[id].seq > tbAck),
               /* the ROW's half, which is a different grain from `unacked` (the BUTTON's) — see
                * ACKNOWLEDGE SEMANTICS. Exposed so a gate can assert the amber without rendering a
                * popover, the same argument `tripBlockRows` was extracted for. */
               unviewed: tbRowUnviewed(id) };
    }).filter(function (r) { return r.msg || r.note; });
  }

  var popAway = null;                // { fn, keyFn, btn } while a popover is up, else null

  /* `ack` IS THE PLAYER'S CLOSE, NOT EVERY CLOSE (#738). A TEARDOWN close must not bank what the
   * player was looking at: `onMount` calls closePop() on every board rebuild, and a rebuild
   * silently retiring a cue the player never saw is the opposite of the feature. Only the two
   * player-initiated paths pass true — the button's own toggle and the outside-press dismissal.
   *
   * WHAT IT BANKS IS THE ROWS, NOT THE BUTTON (2026-09-14, #752). `tbAck` moved to the OPEN — the
   * owner's rule is "the permissives button should stop being yellow after being opened", so by the
   * time any close arrives it is already current and setting it here would be a no-op. The rows are
   * the deferred half: `tbSeenPend` is what this viewing has rendered, and committing it here is
   * what makes a row's amber last for the viewing that reads it and no longer. */
  function closePop(ack) {
    if (ack) {
      tbAck = tbSeq;
      Object.keys(tbSeenPend).forEach(function (id) {
        if (tbSeenPend[id] > (tbSeen[id] || 0)) tbSeen[id] = tbSeenPend[id];
      });
    }
    tbSeenPend = {};
    var opener = popAway && popAway.btn;
    if (popAway) {
      document.removeEventListener('pointerdown', popAway.fn, true);
      document.removeEventListener('keydown', popAway.keyFn, true);
      popAway = null;
    }
    if (pop && pop.parentNode) pop.parentNode.removeChild(pop); pop = null;
    /* #721 item 3 — hand focus back to the opener on a PLAYER dismiss only. `ack` is unset on the
     * teardown path (`onMount` rebuilding the board), which has no reason to steal focus from
     * wherever the page already is. See the WIDENED note above `armPopAway` for why this is
     * deferred rather than synchronous. */
    if (ack && opener && typeof opener.focus === 'function') {
      setTimeout(function () { opener.focus(); }, 0);
    }
  }

  function armPopAway(btn) {
    var fn = function (e) {
      var t = e.target;
      if (!t) return;
      if (pop && pop.contains(t)) return;                                    // inside the panel
      if (btn && btn.contains && btn.contains(t)) return;                    // the button's own toggle
      if (t.closest && t.closest('[data-item="imrsk4xz2dm"]')) return;       // …and its tile
      if (t.closest && t.closest('.pr-pane') || t.classList && t.classList.contains('tab-body') && t.querySelector('.pr-pane.on')) return;                        // the Procedures tab: a line is marked while the list is worked through (newcomer, 2026-12-28)
      closePop(true);            // the player dismissed it — that is the acknowledge (#738)
    };
    var keyFn = function (e) {
      if (e.key !== 'Escape' && e.key !== 'Esc') return;   // #721 — 'Esc' is the old-IE key string
      closePop(true);
    };
    document.addEventListener('pointerdown', fn, true);
    document.addEventListener('keydown', keyFn, true);
    popAway = { fn: fn, keyFn: keyFn, btn: btn };
  }

  /* ONE PRESS, ONE CHANGE (owner, 2026-12-27: "Then had to click a bunch to get it to block again"). The button turns the block over, so a second press that comes before the player can have seen the first one's word
   * undoes it. On a computer that draws 4 to 5 pictures a second that is any press in the next half second. A press counts again 700 ms after the new word has been drawn (two animation frames): the time to read it and to take the finger off. MEASURED, a player who sees the button 450 ms late and presses every 350 ms until it reads right undid their own press on every second change; with 300 ms still, with 700 never. A script's click (ui/test_panel/board_check.html) is nobody's hurry: isTrusted is false, and it counts. */
  var tbPress = {}, TB_READ_MS = 700;
  function tbPressed(id) {
    var p = tbPress[id] = { drawn: null };
    requestAnimationFrame(function () { requestAnimationFrame(function () { p.drawn = performance.now(); }); });
  }
  function tbTooSoon(id, e) { var p = tbPress[id]; return !!p && e.isTrusted && (p.drawn == null || e.timeStamp < p.drawn + TB_READ_MS); }

  /* The per-row "press again to confirm" arm (#598 item 15). Reset whenever the popover opens,
   * so it cannot survive the operator looking away and coming back. */
  var tripArm = {};
  function toggleTripBlocks(btn) {
    if (pop) { closePop(true); return; }   // the player closed it — acknowledge (#738)
    tripArm = {}; tbPress = {};
    var stage = (ctxRef && ctxRef.popHost) || (refs && refs.stage);   // popHost: the phone's sheet
    if (!stage) return;
    pop = document.createElement('div');
    pop.className = 'bd-pop bd-mono';
    /* IT OPENS DOWNWARD, OVER THE BORON CARD AND THE VESSEL — NOT UPWARD OVER THE NUCLEAR
     * INSTRUMENTATION *(OWNER, #724 item 14, verbatim: "THe trip block card blocks vital
     * instruments, it should pop up lower and block the boron card and reactor diagram. these
     * are not as critical as the NIS.")*. #728.
     *
     * WHAT IT USED TO COVER, MEASURED, not argued (inbox/724/measure.js, 1500x950, panel open):
     * 21 board items, led by the NUC INSTR (NIS) card (19,136 px^2 of overlap), the ROD CONTROL
     * card (13,509), the SCRAM button (5,139), and the SOURCE RANGE / INTER RANGE / STARTUP RATE
     * / delta TEMP AVG captions (1,357 / 1,402 / 1,358 / 1,284). On the approach to criticality —
     * the one leg where this panel is opened twice — it hid both count channels and the scram.
     *
     * ANCHORED BY ITS TOP EDGE, DELIBERATELY. The panel's height is content-driven (four rows of
     * text, and `.sub` wraps), so it is a font-metric measurement and it is LARGER under CI's
     * DejaVu than under Segoe UI. Anchoring the top means every extra line grows the panel
     * DOWNWARD, away from the NIS card — the clearance above cannot be eaten by a font. Anchoring
     * the bottom, or centring it, would make that clearance depend on the font stack, which is
     * the #713 pass-3 trap.
     *
     * The left edge is the BORON card's own (canvas 330), so the card it is meant to cover is
     * covered squarely rather than by 15 px less than all of it. */
    var item = null;
    (window.RD_PWR_BOARD_DOC.items || []).forEach(function (it) { if (it.id === 'imrsk4xz2dm') item = it; });
    if (item) {
      pop.style.left = (item.left - 105) + 'px';
      pop.style.top = (item.top + (item.height || 30) + 8) + 'px';
    }
    pop.appendChild(mk('h4', null, 'TRIP BLOCKS'));
    /* THE STATUS REGION (#738/#716) — "put the permissive messages and status inside the popup
     * permissive card". Created empty and filled by refreshTripBlocks, for the #600 reason: a
     * caption that exists only as a DOM write at open time is a caption no gate can read and one
     * that cannot follow the plant while the card is up. */
    pop.appendChild(mk('div', 'bd-pop-status'));
    var snap = RD.PwrBoard.lastSnapshot ? RD.PwrBoard.lastSnapshot() : null;
    var rowsAtOpen = {};
    tripBlockRows(snap).forEach(function (r) { rowsAtOpen[r.id] = r; });
    BLOCKABLE_TRIPS.forEach(function (t) {
      var row = mk('div', 'bd-pop-row');
      var txt = mk('div', null);
      txt.appendChild(mk('div', 'lbl', t.label));
      /* THE ROW is the caption's only producer (#600) — see tripBlockRows. Rendering `t.sub`
       * here as well would be a second copy that a gate cannot see. */
      txt.appendChild(mk('div', 'sub', (rowsAtOpen[t.id] || {}).sub || ''));
      var b = mk('button', null, '');
      b.setAttribute('data-trip', t.id);
      b.addEventListener('click', function (e) {
        if (tbTooSoon(t.id, e)) return;
        var snapNow = RD.PwrBoard.lastSnapshot();
        var blocked = isBlocked(snapNow, t.id);
        /* THE CONFIRMING SECOND PRESS (#598 item 15). Only ever on a release that trips NOW —
         * every other press on this panel is unchanged and still one click. The arm is per-row
         * and lives on the popover, so it dies with the popover: walking away and coming back
         * is a fresh decision, which is the point of asking. */
        var row = null;
        tripBlockRows(snapNow).forEach(function (r) { if (r.id === t.id) row = r; });
        if (row && row.will_trip && !tripArm[t.id]) {
          tripArm[t.id] = true;
          refreshTripBlocks(snapNow);
          return;
        }
        tripArm[t.id] = false;
        /* MARK IT AS OURS BEFORE IT LANDS (#738). This is the only thing that separates "the
         * plant took your block" from "you released it", and it has to be a countdown rather than
         * a same-tick flag: the command lands between broadcasts and its effect shows on the NEXT
         * snapshot, sometimes the one after. 3 is comfortably over that and comfortably under any
         * plausible gap between a press and an unrelated revoke. */
        tbMarkSelf(t.id, !blocked);
        cmd({ action: 'set_trip_block', trip_id: t.id, blocked: !blocked });
        tbPressed(t.id);
      });
      row.appendChild(txt);
      row.appendChild(b);
      pop.appendChild(row);
    });
    stage.appendChild(pop);
    refreshTripBlocks(snap);
    armPopAway(btn);                 // #690 — see the block above closePop
  }

  function isBlocked(s, id) { var tb = (s && s.rps_state && s.rps_state.trip_blocks) || {}; return !!tb[id]; }
  // How many of the blockable trips are currently blocked (drives the TRIP BLOCKS
  // button's yellow warning state + count badge).
  function blockedTripCount(s) {
    var n = 0;
    for (var i = 0; i < BLOCKABLE_TRIPS.length; i++) if (isBlocked(s, BLOCKABLE_TRIPS[i].id)) n++;
    return n;
  }

  // ============================================================ instructor highlight
  // Manual-procedure / campaign-beat control labels → the board item that hosts that
  // control. Glowing the enclosing box/panel lights the whole control group. This map
  // IS the highlight vocabulary: app.js resolves every beat highlight through
  // RD.PwrBoard.revealControl, and run_campaign validates campaign beats against
  // controlLabels() below — so deleting a key here reddens that gate. (It used to be
  // SCRAM-button caption per RPS-reset refusal code (#75). Deliberately terse: the strip
  // under SCRAMMED is 9 px with wide tracking, so the full sentence goes to the scanner bar
  // on the press (the kernel's register-aware `message`) and this says only which condition
  // is holding. An unrecognised code falls back to a plain RESET BLOCKED rather than
  // rendering a raw enum at the operator.
  var SCRAM_RESET_NOTE = {
    RODS_NOT_INSERTED:   'RODS NOT AT BOTTOM',
    TRIP_SIGNAL_PRESENT: 'TRIP SIGNAL STANDING',
    PERMISSIVE_NOT_MET:  'PERMISSIVE NOT MET',
  };

  // held in parity with the V1 synoptic's SYN_CONTROL_MAP, which was retired in #246.)
  var FOCUS_COMPONENT_MAP = {
    'Reactor Vessel': 'reactorVessel', 'Pressurizer': 'pressurizer', 'Steam Generator': 'steamGenerator',
    'Turbine and Generator': 'turbineGenerator', 'Condenser': 'condenser', 'Cooling Tower': 'coolingTower',
    'Reactor Coolant Pump': 'imrobpq4a70', 'PORV': 'porv', 'Steam Dump Valve': 'imrprmm4u5q',
  };
  /* BOARD REGIONS (#811, OWNER RULING 2026-09-28: "we use dimming to isolate the part of the board
   * we are focusing on"). A beat's `scope` names regions (or single focus names); everything not in
   * them is dimmed. Membership is by board item id, read off the layout: a CARD (box) lights
   * everything drawn inside it, so a panel is listed once — EXCEPT a readout whose tile overhangs
   * its card (right-anchored values, EXTRA_ITEMS tags), which containment misses and must be
   * listed by id (QA4: OUTPUT/GOVERNOR/TURBINE rpm stayed dim under `secondary`; verify_opener_ui
   * fails on a tile no region lights). A pipe is lit when both its ends are.
   * An item may sit in several regions (the steam generator is both sides of the plant). The
   * breaker lives on the Turbine-Generator card, so there is no separate `electrical` region. */
  var FOCUS_REGIONS = {
    primary: [
      'reactorVessel', 'steamGenerator', 'imrobpq4a70' /* RCP */, 'imrsjyqoq6t' /* RCP control */,
      'imsgteavgid' /* RCP flow */, 'imrr4fnxhlc' /* T-hot */, 'imrr4g29a7c' /* T-cold */,
      'ims2kt7fu64' /* surge-line tee (hot leg) */, 'ims2k3q7ehq', 'ims2k1rhzh3', 'bdSprayTee', 'ims3yt5oyp8', 'ims3x2n4o2p' /* cold-leg tees */,
      'imrzl4b7g9m' /* Reactor Power */, 'ims2immk7ks' /* Tavg */, 'ims2immxl2s' /* Subcooling */, 'ims2immsvn6' /* Plant Pressure */,
    ],
    pressurizer: [
      'pressurizer', 'porv', 'bdVlvPorv', 'imrppb3kuav' /* PORV block */, 'bdVlvBlock', 'imrsi2svtgn' /* PORV discharge */, 'ims2jf7fv7m', 'imrsgch20pv', 'imsgurhunn9',
      'bdSafetyValve', 'bdSafetyMark', 'bdSafetyLbl', 'bdSafetyStatus' /* the code safeties (owner 2026-12-11) */,
      'bdPrtPress' /* relief tank pressure (owner 2026-12-12) */, 'bdCtmtCard', 'bdCtmtLbl', 'bdCtmtPress' /* containment pressure (#100) */,
      'ims5gprvl7n', 'imsgt6qmdgx', 'ims5gq44zgr', 'ims5gpdv96m', 'imsgt6tl11c', 'ims5gp0aicx' /* spray flow, PZR temp, heater power: readings and captions */,
      'ims2kt7fu64' /* surge line */, 'bdSprayTee' /* spray take-off */,
      'ims1518jad4' /* PRESSURIZER card: spray, heaters, pressure SP */,
      'ims2immsvn6' /* Plant Pressure */, 'ims2immon9z' /* Pressurizer Level */,
    ],
    rods: [
      'ims14ylw4az' /* REACTOR/ROD CONTROL card: SCRAM, banks, rod speed, trip blocks */, 'bdTrefLbl', 'bdTrefDev' /* Tavg against its program, above the loop temperatures (#818) */,
      'ims2hvqbvee', 'imrpk4pjcpd', 'ims15i4eyhf', 'ims2hnpzc1t' /* control rod position */,
      'ims2hvv0wgo', 'imrpnzfsfcx', 'ims15i60dd8', 'ims2hnyt0jk' /* shutdown rod position */,
    ],
    nis: [
      'ims175lciah' /* NIS card */,
      'imro6qsncb9', 'imro6rctcgm' /* startup rate, IR readouts */, 'bdDtMargin' /* core ΔT margin */,
    ],
    secondary: [
      'steamGenerator', 'imsgu622dld', 'imsgu024ehh' /* steam tees */, 'imrpp99kx2y' /* MSIV */, 'bdVlvMsiv', 'imrr45syy4v' /* TCV */,
      'turbineGenerator', 'bdTurbRpm', 'imrprmm4u5q' /* steam dump valve */, 'condenser', 'coolingTower',
      'imsgu6qi776' /* atmospheric dump valve */, 'imsgt98wjjc', 'bdSgPress' /* inside the SG */,
      'imsgt8to27x', 'imrr1gttt2l', 'imsgupfprkp', 'ims31ngjkf8' /* steam flow */, 'imsgunuyvon', 'imsguptyg16', 'imrqzuhzre3',
      'imro8k5pzem' /* TURBINE-GENERATOR card */, 'imrop5ouw7h' /* STEAM DUMP card */, 'imsgt1ebv1d' /* ATMOS DUMP card */,
      'ims3v3lpw5v' /* CONDENSER COOLING card */,
      'imrppeh5hkb', 'imrppej8ulo' /* output, governor */, 'imrppq5r7kw' /* dump status */, 'bdAdvPct' /* ADV % */, 'imrr1gwi93j' /* SG pressure */, 'ims3wm0d0bu' /* steam flow */,
      'ims2imn1nny' /* SG Level */,
    ],
    feed: [
      'steamGenerator', 'condenser', 'imrqvzbd9hd' /* condensate pump */, 'imrqrnclhn' /* polisher */, 'imrqrouhrdr',
      'imrobph7xrq' /* feed pump */, 'ims31q71cmu' /* feed junction */, 'imrpp2g2m8k' /* AFW valve */, 'bdVlvAfw',
      'ims2k81zwi8' /* AFW indications */, 'imrmstovyli', 'imrmsu1bl4r',
      'imrqxsodu5j' /* SG FEED card */, 'imrmssto6d' /* AUX FEED WATER card */, 'ims3xw3vue6', 'ims89lnqmip', 'imrsgkz4lq0',
      'ims2imn1nny' /* SG Level */,
    ],
    cvcs: [
      'imrqp87ueqb' /* charging pump */, 'ims3x01kvp4', 'ims2k1rhzh3', 'ims2k3q7ehq' /* charging / letdown tees */,
      'imrmsjta95r' /* CVCS flow readouts */, 'imsgti1p0rm', 'imsgti0gnpf', 'ims3wy5oym4',
      'imrmslginf9' /* CHARGING card */, 'imrmslvu2c0' /* LETDOWN card */, 'imrmtlyf64y' /* BORON card */, 'ims2jva1ff5', 'bdLetdownStatus', 'imrpq48hn3t' /* the charging demand box, under ECCS since 2026-12-22 */, 'bdSealInjection',
      'ims2immon9z' /* Pressurizer Level */,
    ],
    eccs: [
      'imrzpfd4qox' /* ECCS card */, 'ims3xf18pk8' /* RHR card */, 'bdRhrCooldownRate', 'ims3vqox0fc' /* ECCS indications */, 'ims3w1cb6jc', 'ims3w61jjbi', 'ims3w1lj7n6',
      'imrobnzlha1' /* ECCS pump */, 'imrppx5n1ay' /* ACCUMULATORS */, 'imrppyp0wfo', 'imrppztrng1', 'imrpq0n2ujv', 'imrppzjvfpf',
      'imrppxt2aqd' /* accumulator valve */, 'bdVlvAccum', 'ims3x2n4o2p', 'ims3yt5oyp8', 'ims3x01kvp4',
    ],
  };
  var CONTROL_LABEL_MAP = {
    'Control Bank': 'imrpk3wvydp', 'Rod Speed': 'imrpk3wvydp', 'Rod motion': 'imrpk3wvydp',
    'Nudge': 'imrpk3wvydp', 'Shutdown Bank': 'imrpny66npx',
    'SCRAM': 'imrqr8ecji6', 'ROD MG': 'bdRodMg',
    'Mode': 'imro8k5pzem', 'Load': 'imro8k5pzem', 'Turbine Load': 'imro8k5pzem', 'Main Breaker': 'imro8k5pzem',
    'Steam Dump': 'imrop5ouw7h',
    'Boron': 'imrmtlyf64y', 'Boron (Reactivity) — CVCS': 'imrmtlyf64y',
    'Charging Pump (CVCS)': 'imrmslginf9', 'CVCS Inventory Control': 'imrmslginf9',
    'Letdown Orifices (CVCS)': 'imrmslvu2c0',
    'Pressurizer Heaters (PZR)': 'imro94kec8b', 'Pressurizer Spray (PZR)': 'imro8ymb0jw',
    // The card, not the pump's own box (owner, 2026-12-11: "Whenver highlighting the RCP have it highlight
    // the card that contains the RCP and the controls"): the pump item's halo is 86x66, wider than anything drawn.
    'Reactor Coolant Pumps (RCP)': 'imrsjyqoq6t',
    'Relief Valve (PORV)': 'porv', 'PORV Block Valve': 'imrppb3kuav',
    'Pressurizer Safety Valves': 'bdSafetyValve',   // the code safeties (owner 2026-12-11); the PZR Safeties Lifting row lights it
    /* THE PORV'S OWN STATUS READOUT — A VOCABULARY HOLE, NOT AN AUTHORING MISS (#684 §B).
     * `ims2jf7fv7m` is the value tile that prints OPEN / CLOSED for the relief valve
     * (wiring :1220, inspect name "Power-Operated Relief Valve (PORV) Status"), and it had
     * no key here at all — so no step could point at it, and the owner's ask ("the highlight
     * should be around the PORV and the PORV CLOSED indication") was not a bad `hl` list, it
     * was unreachable. Both spellings, because the board engraves the word CLOSED and the
     * inspect panel says Status.
     *
     * NO STEP NAMES IT TODAY, deliberately. Measured 2026-09-10 with the art-aware halo in:
     * the PORV's ring is now 541-604 x 171-232 client px and this tile is 551-593 x 175-192,
     * i.e. the valve's own halo already ENCLOSES the indication, which is what he asked for.
     * A second `hl` entry would draw a nested ring inside the first. board_check pins the
     * containment, so if the layout ever moves them apart the gate says so and the step can
     * take this label then. */
    'PORV Status': 'ims2jf7fv7m', 'PORV Closed': 'ims2jf7fv7m',
    // V2 split the old combined ECCS/RHR box into two cards. HPI/LPI is the ECCS pump
    // triad; RHR is its own card (the suction alignment + HX rate), so the RHR label now
    // glows the RHR card rather than the shared box it used to share with HPI.
    'HPI': 'imrzpfd4qox', 'HPI/LPI': 'imrzpfd4qox', 'Residual Heat Removal (RHR)': 'ims3xf18pk8',
    'AFW': 'imrmssto6d', 'AFW Throttle': 'imrmssto6d',
    'Feed Pumps': 'imrqxsodu5j', 'Feed Reg': 'imrqxsodu5j', 'Feed Pump': 'imrqxsodu5j',
    'MSIV': 'imrpp99kx2y',
    'SR detector': 'imro6qutiht', 'NIS': 'imro6qutiht', '1/M Plot': 'imro6rctcgm',
    'Trip Blocks': 'imrsk4xz2dm',
    // Indication readouts — highlight vocabulary for checklist-step hover (glowLabels
    // in ui/app.js). Not named by campaign beats, so run_campaign never demands them.
    '1/M Plot Tool': 'bdOneOverM', 'Source Range': 'imro6qutiht', 'Intermediate Range': 'imro6rctcgm',
    'Startup Rate': 'imro6qsncb9',
    // Tavg, plant pressure and SG level are no longer standalone readouts on the mimic —
    // V2 promoted all three into the vital-parameter tile strip, so these labels glow the
    // tile. (Highlighting an indication is checklist hover-glow only; campaign beats
    // highlight controls, so run_campaign never names these.)
    'Tavg': 'ims2immk7ks', 'Plant Pressure': 'ims2immsvn6', 'SG Level': 'ims2imn1nny',
    'ΔREF': 'bdTrefDev',   /* the Tavg-minus-program readout beside the rod drives: raise power grades its band (2026-12-14-develop-l) */
    /* THE OTHER TWO TILES IN THE SAME STRIP (#670 operator pass 2, S-3). The vital-parameter
     * strip has six tiles and this map named four of them, so a step that says "verify
     * PRESSURIZER LEVEL" or "verify SUBCOOLING MARGIN" had no label to point at — and the
     * TMI-2 step 8 reached instead for 'Plant Pressure', which resolves cleanly to the tile
     * NEXT to the one it meant. A vocabulary with a hole in it is how a wrong label gets
     * chosen; both tiles are in the board's inspect map already (Pressurizer Level,
     * Subcooling Margin) and these are the same names. */
    'Pressurizer Level': 'ims2immon9z', 'Subcooling Margin': 'ims2immxl2s',
    'Steam Flow': 'ims3wm0d0bu', 'Feed Flow': 'imrsgkz4lq0',
    /* THE STEAM LINE BREAK STARTS' TWO READINGS (2026-12-14-develop-q): the outside break's tell is the feed card's
     * STEAM FLOW against the turbine's STEAM %, and both breaks are told apart by CTMT. One label per gauge. */
    'Turbine Steam Flow': 'imsgupfprkp', 'Containment Pressure': 'bdCtmtPress',
    'Polisher Status': 'imrqrouhrdr',   // the TMI-2 initiator's step (owner ruling 2026-10-10)
    /* THE VESSEL DRAWING, as a WATCH target (OWNER, 2026-11-12: "highlight the important sections of
     * the diagram"): `pwr_tmi2_meltdown` 8 and 10 point at the water dropping out of the core. */
    'Reactor Vessel': 'reactorVessel', 'Pressurizer': 'pressurizer', 'Steam Generator': 'steamGenerator',
    /* TWO LABELS THE CHECKLISTS HAVE ALWAYS USED AND THIS MAP NEVER CARRIED (#598 item 14).
     * `revealControl` returns null for an unknown label and the step then glows NOTHING —
     * silently, because a null highlight looks exactly like a step that asked for none. Twelve
     * steps across both pools were doing that. Nothing in test/ read `st.hl` until the gate in
     * run_manual_controls, which is how they survived; `st.control` has been checked against
     * this same vocabulary since #304.
     *   'SG Pressure' -> the SG pressure readout (imrr1gwi93j). The heatup rides secondary
     *     pressure up to the 1020 psi no-load anchor and this is the number it watches.
     *   'ECCS' -> the ECCS panel (ims3l6k3mb0), the enclosing box for RHR, the accumulator and
     *     the injection lineup — which is what every step using this label is pointing at. */
    'SG Pressure': 'imrr1gwi93j', 'ECCS': 'ims3l6k3mb0',
    /* THE POWER-RANGE METER, WHICH THIS MAP HAS NEVER CARRIED (#685). Same hole as the two
     * vital tiles above and found the same way: `pwr_heatup`'s last step is "Verify REACTOR
     * POWER reads 0.0 %" and it was one of four shipped steps that resolved to NO board element
     * at all, because the only name for this gauge lived in the inspect map (`pwr_board_inspect`
     * "Reactor Power") and not here. Adding a key only widens the vocabulary — `run_campaign`
     * and `run_manual_controls` both fail on a label that is MISSING, never on one nothing
     * names yet. */
    'Reactor Power': 'imrzl4b7g9m',
    /* THE ROD-POSITION READOUT (#735) — the same hole as 'Reactor Power' above, found the same
     * way *(OWNER, #724 item 10: "this step isnt obvious which number the 1./m plot is referring
     * to. we should highlight the CONTROL ROD POSITION")*. `imrpk4pjcpd` is the control-bank
     * step-count readout on the ROD CONTROL card (inspect name "Control Rod Position"), and it
     * had no key here at all — so the one indication the 1/M panel's prediction is a number ON
     * could not be pointed at by any step. 'Control Bank' is the CARD and glowing it does not
     * answer "which number"; this is the number. Adding a key only widens the vocabulary. */
    'Control Rod Position': 'imrpk4pjcpd',
    /* THE SHUTDOWN BANK'S OWN READOUT — the sibling hole to 'Control Rod Position' above, and
     * the one the owner asked for by name *(OWNER, 2026-09-13, #744: "walkthrough Mode 5>3 step 3
     * should also highlight the SHUTDOWN ROD POSITION indication since thats what we are
     * watching")*. `imrpnzfsfcx` is the shutdown-bank step count on the ROD CONTROL card
     * (inspect name "Shutdown rod steps", driven above). 'Shutdown Bank' is the CARD
     * (`imrpny66npx`) — a DIFFERENT element, which matters: `applyCklWatchGlow` (ui/app.js)
     * skips any element already carrying the pulsing step glow, so a watch label that resolved
     * to the same element as the step's own `hl` would draw nothing at all. */
    'Shutdown Rod Position': 'imrpnzfsfcx',
    /* THE TURBINE AND STEAM-DUMP BUTTON/INDICATION HOLES (#744). Six board elements the owner's
     * own `[HIGHLIGHTED: ...]` annotations name, none of which had a key — so the two steps that
     * want them were each pointing BOTH of their labels at one card: `pwr_heatup` step 4 listed
     * 'Turbine Load' + 'Main Breaker' (both -> imro8k5pzem) and step 6 listed 'Dump SP' +
     * 'Steam Dump' (both -> imrop5ouw7h). Two labels, one ring, and the control the step actually
     * tells the player to press glowed not at all. Same class as #598 item 14 and #735; adding
     * keys only widens the vocabulary.
     *
     * ⚠ `imrzmlyafa3` — the old labelled STEAM DUMP % tile — IS NOT USABLE AND IS NOT HERE. It
     * is in DOC_REMOVE (see the entry there): the 2026-08-05 re-export dragged it off the canvas
     * and replaced it with `imsgunuyvon`, the right-anchored % tag beside the condenser dump
     * valve. A key pointing at a removed item resolves to null and glows nothing, silently. */
    'Turbine — Trip': 'imro8lddxi', 'Turbine — Latch': 'imro8ktzs3u', 'Turbine — Unload': 'imro8len0oi',
    'Generator Output': 'imrppeh5hkb',
    'Steam Dump — Close': 'imrppqxggbj', 'Steam Dump — Auto': 'imrppqg6mcc', 'Steam Dump — Open': 'imrppquqg16',
    'Steam Dump — Manual': 'imrppquqg16', 'ADV — Manual': 'bdAdvMan',
    'Steam Dump Status': 'imrppq5r7kw', 'Steam Dump Valve': 'imrprmm4u5q', 'Steam Dump Opening': 'imsgunuyvon',
    /* THE LETDOWN FLOW READOUT (#744). `imsgti0gnpf` is the gpm value driven from `letdown_flow`
     * above. Two `pwr_heatup` steps tell the player to read "LETDOWN above 0 gpm" — one of them
     * GRADES on it (`letdown_flow_actual`) — and neither could point at it: the only letdown key
     * was the orifice CARD. Same hole as 'Reactor Power' and 'Control Rod Position'. */
    'Letdown Flow': 'imsgti0gnpf', 'Accumulator Water Left': 'imrpq0n2ujv',   // two heat-up steps and a cooldown step tell the player to read it, and with Readings on Main it was not drawn (playthrough 2026-12-30, S-4)
    /* THE FIVE REMAINING "SET A NUMBER / READ A NUMBER" HOLES (#745). #744 opened the turbine
     * and steam-dump BUTTON vocabulary; what it left unnamed is the SETPOINT BOX a step types
     * into and the READOUT it then tells the player to watch — so eleven steps outside
     * `pwr_heatup` were still pointing both of their labels at one CARD. `Boron` / `Boron
     * control` were both `imrmtlyf64y` (five sites), `Dump SP` / `Steam Dump` both
     * `imrop5ouw7h`, `Turbine Load` / `Main Breaker` both `imro8k5pzem`. Adding keys only
     * widens the vocabulary; both gates fail on a label that is MISSING, never on one nothing
     * names yet.
     *
     * Each id VERIFIED ON THE CANVAS and against DOC_REMOVE — the trap `imrzmlyafa3` names two
     * blocks above, and `bdSrDetector` / `bdBoronSample` are live examples of a plausible id
     * that is no longer drawn. These five are all in the doc and none is removed:
     *   'Boron Target'    imrpq29jo7t — the 0–2500 ppm input on the BORON card, the box a
     *                     "set 719 and press Enter" step is actually asking for.
     *   'Boron Status'    ims3wy5oym4 — BORATING / DILUTING / the dose countdown.
     *   'Boron Concentration' ims2jva1ff5 — the BORON CHEM ppm reading (live and continuous
     *                     since #698), i.e. the number a boron step tells the player to watch
     *                     WALK toward the target. Named for the reading, not for the retired
     *                     grab-sample button whose slot it shares.
     *   'Dump Setpoint'   ims31tq7mgc — the 29–1350 psi STEAM DUMP VALVE SET POINT box, as
     *                     against 'Dump SP', which is the card around it.
     *   'Load Setpoint'   imro8rmka2y — the generator LOAD input, as against 'Turbine Load',
     *                     which is the TURBINE-GENERATOR card. */
    /* ('Boron ON' went with its button, row 3 2026-12-14: Enter in the target box starts the dose.) */
    'Boron Target': 'imrpq29jo7t', 'Boron Status': 'ims3wy5oym4',
    'Boron Concentration': 'ims2jva1ff5',
    'Dump Setpoint': 'ims31tq7mgc', 'Load Setpoint': 'imro8rmka2y', 'Load Rate': 'bdLoadRate',
    // Aliases for the `control` strings the checklist steps use (so the step-hover
    // fallback in ui/app.js resolves without authoring an explicit `hl` on each).
    /* THE CARD, NOT THE PUMP GRAPHIC *(#607 item 1)*. Both names used to point at
     * `imrobpq4a70`, the rotating RCP on the loop — so a "start the pumps" step lit the
     * art and not the ON/OFF card the operator actually presses (`imrsjyqoq6t`, inspect
     * name RCP Control). 'Reactor Coolant Pumps (RCP)' stays on the pump for watch-the-
     * flow steps; this alias is the control. */
    /* 'RCP ON/OFF' IS THE PLAYER-FACING NAME (#670 operator pass, S-8). The card's buttons are
     * engraved ON and OFF and its inspect name is "RCP Control"; "Run/Stop" is on no label on
     * this board in any state (measured: 0 occurrences of "Run/Stop" in the page's text). It
     * stayed a highlight alias because six steps' `hl` arrays name it, and `st.control` is
     * PRINTED to the player as "Use <control>" (ui/app.js), which is how an internal vocabulary
     * key became an instruction. Both keys point at the card; only the printed one changed. */
    'Boron control': 'imrmtlyf64y', 'RCP Run/Stop': 'imrsjyqoq6t', 'RCP ON/OFF': 'imrsjyqoq6t',
    'Dump SP': 'imrop5ouw7h',
    // ADV (#371) — both names point at the card, so highlighting either lights the
    // whole group, the same way 'Dump SP' points at the STEAM DUMP card above.
    // The ATMOS DUMP card is AUTHORED now (#371) — the driver-injected box it replaced
    // is gone, and both names point at the authored box so a highlight lights the group.
    'ADV': 'imsgt1ebv1d', 'Atmospheric Dump': 'imsgt1ebv1d', 'ADV SP': 'imsgt1ebv1d',
    'Pressure SP': 'imrsg8b7b9o',
    /* THE VALVE, NOT THE TANK FARM *(OWNER, 2026-09-02 playtest, M5->3 item 5: "Step 8 should
     * highlight the valve for the accumulator, not the accumulator box itself.")*. This label
     * pointed at `imrppx5n1ay`, which is the ACCUMULATORS box (550,735 175x50) — the panel the
     * tank readouts sit in, with no control in it. Six checklist steps across both pools name
     * this label to say "open/shut the discharge valve", and every one of them lit the tank
     * farm instead. `imrppxt2aqd` IS the accumulator shutoff valve (700,610, a clickable
     * Valve Vertical carrying open/close_accumulator_valve) — the thing the step asks for.
     * The box keeps its own name below, for anything that genuinely means the panel. */
    'Accumulator valve': 'imrppxt2aqd', 'Accumulators': 'imrppx5n1ay',
    'Turbine — Connect Grid': 'imro8k5pzem',
    // The rods_tavg channel toggle (EXTRA_ITEMS, #237) — the control the old
    // "Automate → Reactor" directives now point at.
    /* BUTTON-LEVEL labels (#244 M5→3 item 2, M3→1 items 1/3/4 — owner: highlight "the SG
     * Feed AUTO button not the card", "the withdraw button and the speed button instead of
     * just the whole panel"). Every board button is its own item since the V2 export, so a
     * label can point at ONE button; the checklist steps' `hl` lists name these. The
     * wiring selfTest asserts each resolves, so a re-export that orphans one is loud. */
    'Withdraw': 'imrpk6qzjq8', 'Insert': 'imrpk79mwng',
    'Rod Speed — Slow': 'imrpk8169ds', 'Rod Speed — Normal': 'imrpk8grvcz',
    'Rod Speed — Fast': 'imrpk8kjsjs',
    'Shutdown Bank — Withdraw': 'imrpnyaxsb3', 'Shutdown Bank — Insert': 'imrpnyf37ju',
    'SG Feed AUTO': 'imrsgjmrjfg', 'SG Feed MAN': 'imrsgjuh7l0',
    /* #808: the feed transfer at the point of adding heat presses these three */
    'SG Feed Rate': 'imro8xhy2me', 'AFW — Auto': 'imrmssr9ihq', 'AFW — Stop': 'imrmssoa137',
    /* THE BUTTON INSIDE THE CARD (#807 item 3, owner playtest of 1.8.0-rc6: "the A+B 7% button
     * should have the dashed line around it not the whole card. the glowing line should be around
     * the card ... step 8 should have the PZR SPRAY AUTO button lit with the dashed line and the
     * card glowing"). The pulse goes on the one button the step presses and the steady ring on
     * the card that holds it — the split `pwr_heatup` 13 already had for the STEAM DUMP. These
     * four had no key, so every step pressing them pulsed the whole card. Ids read off the press
     * handlers above (set_rcp running:true, set_letdown open, set_spray auto,
     * set_heater auto). */
    'RCP — On': 'imrsjy1m9g', 'Letdown — OPEN': 'imrmtimyxef',
    'Pressurizer Spray — Auto': 'imro8zestdm', 'Pressurizer Heater — Auto': 'imro969lnex', 'Pressurizer Heater — Manual': 'imro96ei9hd',
    /* THE SAME SPLIT FOR THE SHUTDOWN, COOLDOWN AND TMI-2 LEGS (#807 item 2, 2026-09-26): nine
     * buttons/boxes those steps press, each of which pulsed its whole card for want of a key. Ids
     * read off the press/set handlers above (set_hpi false/true, set_rcp running:false,
     * set_heater 0, set_spray manual/0, set_rhr active:true, set_rhr_hx box, set_afw_block) and
     * each one's card checked with `PwrBoardInspect.parentOf` (the HPI pair sits in ECCS PANEL
     * `imrzpfd4qox` = 'HPI/LPI', the RHR pair in the RHR card). The AFW block valve has no card. */
    'ECCS — Stop': 'imrldz0wqds', 'ECCS — Start': 'imrldymb837', 'ECCS — Auto': 'imrle1mc0lk', 'RCP — Off': 'imrsjy59pnu',
    'Pressurizer Heater — Off': 'imro96h8lip', 'Pressurizer Spray — Manual': 'imro900yzeq',
    'Pressurizer Spray — Off': 'imro901sddd', 'RHR — Align': 'ims3wg27iif', 'RHR — HX Split': 'ims3xu86zm5',
    'AFW — Block Valve': 'imrpp2g2m8k',
    'Plot point': 'bdOneOverM', 'Plot window close': 'bdOneOverM',
    'Primary Pressure': 'ims2immsvn6',
    // #341 / #319 item 2 — the post-trip procedure's restore step points here.
    'MFW Restore': 'bdMfwRestore'
  };
  // The board item the maintenance tag hangs over (TMI-2 AFW discharge valve).
  var TAG_ITEM = 'imrpp2g2m8k';

  /* Does the RUNNING plant carry this block at all? (#564 item 2)
   *
   * PRESENCE, exactly as the pressure tile reads it (#506.7): a snapshot with NO
   * `trip_block_status` at all is the LEGACY shape — an old recording, a minimal fixture — and
   * says nothing about capability, so every row stays live and the pre-#564 behaviour is
   * byte-identical. A snapshot that DOES publish the map is a plant SPEAKING, and a row missing
   * from it is a block that plant does not have.
   *
   * MEASURED on the shipped plant: PWR2 publishes exactly `pr_low_setpoint`, `ir_high`,
   * `lo_press` and `si_trip` — which is now every row in the list, because #600 deleted the
   * two the sources never gave an operator and #601 built the intermediate-range trip the
   * fourth row had been drawing for a plant that did not carry it. This is the same law
   * `buttonDisabled` applies to the boron panel, RHR and the steam-dump lever: the plant
   * publishes, the board offers.
   *
   * ⚠ KEEP THE GUARD EVEN THOUGH NOTHING TRIPS IT TODAY. A list that happens to match the
   * running plant is not a list that will: the preview channel still boots the retired engine,
   * whose kernel publishes a DIFFERENT set, and this predicate is the only thing standing
   * between a mismatch and a button that throws on press. Its own regression fixtures are in
   * `run_pwr2_board` and they inject a row the plant does not publish on purpose. */
  function tripRowSupported(s, id) {
    var st = s && s.rps_state && s.rps_state.trip_block_status;
    if (!st || Object.keys(st).length === 0) return true;     /* legacy snapshot — say nothing */
    return Object.prototype.hasOwnProperty.call(st, id);
  }
  /* THE ROW STATE AS A FUNCTION, not as DOM writes (#564 item 2). `refreshTripBlocks` used to
   * compute the caption, the class and the disabled flag inline while writing them, so the only
   * way to check any of it was to render a popover — which is why three permanently-inert BLOCK
   * buttons shipped. A claim spelled into the DOM cannot be tested; a function can. */
  function tripBlockRows(s) {
    var st = (s && s.rps_state && s.rps_state.trip_block_status) || {};
    return BLOCKABLE_TRIPS.map(function (t) {
      if (!tripRowSupported(s, t.id)) {
        return { id: t.id, label: t.label, supported: false, blocked: false, disabled: true,
                 text: 'N/A',
                 sub: 'NOT ON THIS PLANT · this protection has no operator block' };
      }
      var ts = st[t.id] || {};
      var blocked = ts.blocked != null ? ts.blocked : isBlocked(s, t.id);
      /* ⚠ RELEASING THIS BLOCK WILL SCRAM THE PLANT (#598 item 15). `asserted` on a BLOCKED row
       * is the ungated crossing — "the line is over its setpoint and this block is the only
       * thing holding it off" — so `blocked && asserted` is exactly the release that trips on
       * the spot. The owner's report was "I shouldn't be able to unblock a trip that will
       * immediately cause a trip".
       *
       * IT IS STILL ALLOWED, and that is the ruling *(OWNER, #598 item 15, choosing "Warn +
       * confirm, keep it legal" over refusing it)*. Clearing a block that is holding a trip off
       * scrams on the spot in a real plant, and control_kernel.js says so in as many words —
       * `can_clear` is only ever "is there a block to clear". Refusing the release would have
       * made the panel lie about the protection, and reddened three gates written to pin the
       * real behaviour. What was wrong was never the permission: it was that the panel could
       * not tell this release from a harmless one, and offered both with the same single click.
       * So the row WARNS and the press takes a confirming second click.
       *
       * Both flags live on the ROW, not in the popover, for the #600 reason: a caption that only
       * exists as a DOM write is a caption no gate can read, and two rows carried the retired
       * plant's setpoints for months on exactly that. */
      var willTrip = blocked && ts.asserted === true;
      return {
        id: t.id, label: t.label, supported: true, blocked: blocked,
        text: blocked ? (willTrip ? 'RELEASE?' : 'BLOCKED') : 'BLOCK',
        will_trip: willTrip,
        // Manual rule (kernel-evaluated, see getRpsState): BLOCK is offered while the trip is
        // not yet asserted, or inside its permissive. CLEAR is never withheld — `can_clear` is
        // just "there is a block to clear", so this button will happily scram the plant when
        // the block it removes was the only thing holding an asserted trip off. That is
        // deliberate and prototypical; the earlier comment here claimed the reverse. Since #598
        // item 15 it at least SAYS so first — see `willTrip` above.
        disabled: blocked ? (ts.can_clear === false) : (ts.can_block === false),
        /* THE CAPTION IS PART OF THE ROW, not something the popover computes on the way to the
         * DOM (#600). Two of these carried the retired plant's setpoints for months precisely
         * because the only way to read one was to render a popover — the same argument #564
         * made about the button state, applied to the line underneath it. It is recomputed on
         * every refresh, so it follows the display-unit toggle and a live setpoint change. */
        /* "Press again" here was a standing caption, drawn on a row nobody had pressed: layman
         * 2026-09-28 saw it on SR HIGH FLUX, blocked at startup step 9 and untouched, the moment
         * IR HIGH FLUX was blocked at step 16, and read it as a half-finished release. The arm
         * itself is the button: it reads CONFIRM only after a first press (refreshTripBlocks). */
        sub: willTrip
          ? 'RELEASING THIS WILL TRIP THE REACTOR NOW — the setpoint is crossed. Releasing takes two presses.'
          : (typeof t.sub === 'function' ? t.sub(s) : t.sub)
      };
    });
  }
  /* WHICH ROWS THE ACTIVE WALKTHROUGH STEP IS ASKING FOR, and what it wants them set TO
   * *(OWNER, #724 item 12: "When trip blocks is opened, it should highlight the buttons needed
   * to press in this menu (this should be changed for any time we toggle trip blocks)")*. #727.
   *
   * THE STEP ALREADY SAYS WHICH ROW — NOTHING NEW IS AUTHORED. Every trip-block step in the pool
   * carries `cmd: { action: 'set_trip_block', trip_id: '<id>', blocked: <bool> }`, and its `hl`
   * list says only 'Trip Blocks', which is why the button glowed and nothing inside the panel
   * did. Reading the step's own `cmd` is what makes this general, in the owner's words, to "any
   * time we toggle trip blocks": a step added tomorrow highlights its row with no new wiring,
   * and an UNBLOCK step highlights correctly too because the desired state comes from the same
   * command rather than being assumed to be `true`.
   *
   * RESOLVED FROM THE SNAPSHOT, NOT PUSHED FROM ui/app.js. `s.instructor.checklist` carries
   * `procedure_id` and `step_index`, and the pool is a global — so the whole feature lives in
   * the file that owns the panel, with no new cross-layer call to keep in step. It also means it
   * follows the active step live, because `afterRender` already calls refreshTripBlocks every
   * broadcast.
   *
   * HR5 is untouched: this reads state and adds a class. It issues no command and grades
   * nothing — the trip-block ACCEPTANCE is #724 item 13 and belongs to another lane. */
  /* A row asks for a block by its own command, or by what it is graded on: `ir_high_blocked > 0` is "IR HIGH FLUX reads
   * BLOCKED". The two rows of startup 16 carry no command (#731), so the step's one command kept the ring on the first
   * row through the second press (OWNER playtest 2026-12-23: "the second trip block didnt highlight like it should"). */
  function tripAsk(a) {
    if (!a) return null;
    if (a.cmd && a.cmd.action === 'set_trip_block' && a.cmd.trip_id) return a.cmd;
    var m = /^(\w+)_blocked$/.exec(a.p || '');
    return m && TB_IDS.indexOf(m[1]) >= 0 && a.op === '>' && a.v === 0 ? { trip_id: m[1], blocked: true } : null;
  }
  function stepTripWants(s) {
    var want = {};
    var cs = s && s.instructor && s.instructor.checklist;
    if (!cs || cs.complete || typeof cs.step_index !== 'number') return want;
    /* `profile_key`, NOT `plant_id` (#724 quality pass, finding 7). The broadcast carries
     * `profile_key` on the checklist for exactly this purpose — instructor_layer's own comment
     * says the UI reads step content from RD.MANUAL_PROCEDURES with it, and its restore path
     * (`_load`) resolves the procedure the same way. The pool is keyed
     * {pwr, pwr2, rbmk_pre, rbmk_post, bwr}, and `plant_id` agrees with those keys for the PWR
     * and diverges for the RBMK, so keying on the plant would have failed silently — no glow, no
     * error — the day it mattered. `plant_id` stays only as a fallback for a snapshot old enough
     * to predate the field. */
    var cs_key = cs.profile_key || (s.metadata && s.metadata.plant_id) || '';
    var pool = (RD.MANUAL_PROCEDURES || {})[cs_key] || [];
    var proc = null;
    for (var i = 0; i < pool.length; i++) if (pool[i].id === cs.procedure_id) proc = pool[i];
    var st = proc && proc.steps && proc.steps[cs.step_index];
    /* THE ACTIVE SUBSTEP'S ROW, NOT ONLY THE STEP'S (OWNER playtest 2026-09-28: "mode 3-5 step 3b
     * doesnt highlight the si reactor trip row"). A step that blocks two rows carries the second
     * on an `accs[].cmd`, and `st.cmd` names only the first, so 3b's row never lit. The first
     * UNMET row that carries a trip-block command pulses — the same "next thing to do" the
     * per-substep glow follows — and the rows already met before it keep the steady ring the
     * 2026-09-14 ruling gives a satisfied ask ("after press: steady glow, no pulse"); later rows
     * wait dark. The step-level `cmd` is the fallback for steps with none on their rows. */
    var accs = (st && st.accs) || [], verdicts = cs.accs || [];
    for (var k = 0; k < accs.length; k++) {
      var ac = tripAsk(accs[k]);
      if (!ac) continue;
      var met = !!(verdicts[k] && verdicts[k].met);
      /* a row that is only checked (Startup Part 3 step 1: no press of this step sets it) has no ring while it reads BLOCKED: the ring says "press here", and the press took the block off (owner, 2026-12-27) */
      if (met && !accs[k].cmd && !(st.cmd && st.cmd.action === 'set_trip_block')) continue;
      want[ac.trip_id] = ac.blocked !== false;
      if (!met) return want;
    }
    var c = st && st.cmd;
    if (c && c.action === 'set_trip_block' && c.trip_id && !accs.some(tripAsk)) want[c.trip_id] = c.blocked !== false;
    return want;
  }

  function refreshTripBlocks(s) {
    if (!pop || !s) return;
    /* THE OPEN IS THE ACKNOWLEDGEMENT (2026-09-14, #752) — and it is applied HERE, on every refresh
     * while the card is up, rather than once in toggleTripBlocks. Once at open would leave a
     * message that ARRIVES thirty seconds into an open card flashing a button the player is already
     * looking past. `tbSeq` only ever rises, so this is idempotent. */
    tbAck = tbSeq;
    var rows = tripBlockRows(s), byId = {};
    rows.forEach(function (r) { byId[r.id] = r; });
    var want = stepTripWants(s);
    var btns = pop.querySelectorAll('button[data-trip]');
    for (var i = 0; i < btns.length; i++) {
      var r = byId[btns[i].getAttribute('data-trip')];
      if (!r) continue;
      var armed = tripArm[r.id] === true && r.will_trip;
      btns[i].textContent = armed ? 'CONFIRM' : r.text;
      btns[i].className = armed ? 'bd-blocked bd-confirm'
                        : (r.will_trip ? 'bd-blocked bd-willtrip' : (r.blocked ? 'bd-blocked' : ''));
      btns[i].disabled = r.disabled;
      /* THE ROW GLOWS WHILE THE STEP'S ASK IS OUTSTANDING (#727). `.ckl-step-glow` is the SAME
       * class the active step's board targets already pulse with — one copy of the glow, one
       * meaning ("the step you are on wants this"), and nothing new for run_glow_stacking's two
       * lists to disagree about.
       *
       * THE PULSE STOPS WHEN THE ASK IS SATISFIED — AND THE GLOW STAYS *(OWNER, 2026-09-14, #755
       * item 19: "During wlakthroughs, when a hightighted button the glow should stop pulsing.";
       * settled by the same day's ruling, "after press: steady glow, no pulse")*. `r.blocked` is
       * the live state, so the motion dies the instant the operator's press lands. Until 2026-09-14
       * the whole class came off with it and the row went DARK, which said "you are on the wrong
       * row now" while the step it belongs to was still the active step; `.ckl-step-done` (ui/
       * shell.css) drops the animation and holds the ring.
       *
       * A DISABLED row never lights at all — the plant is refusing the press (wrong permissive),
       * the `.sub` line says why, and a glow around a button that cannot be pressed is the
       * dead-button trap this panel already refuses elsewhere. */
      var rowEl = btns[i].parentNode;
      if (rowEl && rowEl.classList) {
        var wants = Object.prototype.hasOwnProperty.call(want, r.id);
        var lit = wants && !r.disabled;
        rowEl.classList.toggle('ckl-step-glow', lit);
        rowEl.classList.toggle('ckl-step-done', lit && r.blocked === want[r.id]);
      }
      /* A row this plant does not carry goes DARK AND SAYS SO — an inert button with no reason
       * is the dead-button class wearing a different coat, and the operator should not have to
       * press it to find out (the same argument as the SCRAM reset caption). */
      /* THE SUB LINE IS COMPOSED ONCE, HERE, and that is a correction rather than a preference.
       * The first cut wrote the message into `.sub` in its own block ABOVE this one — and this
       * block then overwrote it with the plain caption on the very same pass. The class survived
       * and the text did not, so the row went amber while saying nothing: MEASURED in the browser,
       * `subMsg=true` with the sub reading only "REACTOR TRIP · 1775 psi (P-11 PERMISSIVE)". Two
       * writers to one node, and the later one wins silently.
       *
       * APPENDED, NOT SUBSTITUTED. The caption already says what the row IS and what its
       * permissive is; the message says what HAPPENED to it. A message that replaced the caption
       * would answer "why did I lose this" while hiding "may I put it back", which is the half
       * #716 is actually about. */
      var m = tbMsg[r.id], note2 = tbNote[r.id], extra = m ? m.text : (note2 || null);
      if (r.sub || extra) {
        var subEl = btns[i].previousSibling && btns[i].previousSibling.querySelector
                    ? btns[i].previousSibling.querySelector('.sub') : null;
        if (subEl) {
          subEl.textContent = (r.sub || '') + (r.sub && extra ? ' · ' : '') + (extra || '');
          /* THE AMBER IS THE UNVIEWED HALF; THE TEXT ABOVE IS THE FACT AND IT DOES NOT MOVE
           * (2026-09-14, #752). This used to be `!!m` — the message existing — so a row stayed
           * amber through every future opening until it happened to be re-blocked, which is the
           * "persist for too long" the owner played. Rendering the row IS the viewing, so the seq
           * is banked here; see closePop for why it is banked into `tbSeenPend` and not `tbSeen`. */
          if (m) tbSeenPend[r.id] = Math.max(tbSeenPend[r.id] || 0, m.seq);
          subEl.classList.toggle('bd-sub-msg', tbRowUnviewed(r.id));
        }
      }
    }
    renderTripBlockStatus(s, rows);
    holdTripPopHeights();
  }
  /* THE ROWS NEVER SHRINK WHILE THE CARD IS OPEN (layman pass 4, 2026-09-24, S-9). Blocking a
   * row clears its "RELEASED BY THE PLANT" line and the status block above loses one too, so
   * everything under it rose. MEASURED on a9eae479: after the plant had released PZR PRESS
   * LO-LO once, BLOCK on that row moved the SI REACTOR TRIP button 441.8 -> 424.2 px (17.6 px:
   * 10.0 from the status block, 7.6 from the row) and a second click at the old centre hit the
   * card's background — the two-click step the cooldown asks for, missed. Each row and the
   * status block keep the tallest height they have had since the card opened; a new card starts
   * fresh, so nothing is reserved that was never shown. Border-box, so the floor is the height
   * itself and cannot creep up by the padding on every refresh. */
  function holdTripPopHeights() {
    if (!pop) return;
    var els = [pop.querySelector('.bd-pop-status')].concat([].slice.call(pop.querySelectorAll('.bd-pop-row')));
    els.forEach(function (el) {
      if (!el) return;
      var h = el.offsetHeight, m = parseFloat(el.style.minHeight) || 0;
      if (h > m) { el.style.boxSizing = 'border-box'; el.style.minHeight = h + 'px'; }
    });
  }

  /* THE CARD'S OWN STATUS BLOCK (#738/#716). Two things the board could not say before, and
   * neither is a new board element — both live inside the card the owner asked for.
   *
   * 1. WHAT THE LINEUP IS. A one-line summary of how many of the blockable trips are blocked, so
   *    the card answers "what is my protection lineup" without the player reading four rows.
   * 2. WHETHER A RELEASED BLOCK CAN BE PUT BACK. This is the half #716 is really about and the
   *    half `can_block` could never answer: `can_block` is `!blocked && permissive`, false by
   *    construction for a held block, so "the interlock still permits this" was unreachable until
   *    pwr2_shell started publishing `permissive` separately. #716's title says the blocks "never
   *    re-arm"; MEASURED, that is wrong about the PLANT and right about the INDICATION — back
   *    inside the permissive `can_block` is true, the command is not refused, and the row
   *    re-blocks. The player was never stuck. They were never told.
   *
   * DERIVED FROM THE SNAPSHOT EVERY REFRESH, never from the message state, which is why it is
   * correct immediately after a save/load while the flash (a transition, and transitions are not
   * in snapshots) is not. */
  function renderTripBlockStatus(s, rows) {
    var host = pop && pop.querySelector('.bd-pop-status');
    if (!host) return;
    var st = (s && s.rps_state && s.rps_state.trip_block_status) || {};
    var live = rows.filter(function (r) { return r.supported; });
    var blockedN = live.filter(function (r) { return r.blocked; }).length;
    /* A row is RESTORABLE when it is not blocked and its interlock permits it. Read, never
     * recomputed — see the design rule at the top of this section. */
    var restorable = live.filter(function (r) {
      return !r.blocked && st[r.id] && st[r.id].permissive === true;
    }).length;
    var waiting = live.filter(function (r) {
      return !r.blocked && st[r.id] && st[r.id].permissive === false;
    }).length;
    var lines = [
      blockedN + ' of ' + live.length + ' BLOCKED'
        + (restorable ? ' · ' + restorable + ' AVAILABLE TO BLOCK NOW' : '')
        + (waiting ? ' · ' + waiting + ' WAITING ON ITS PERMISSIVE' : '')
    ];
    var outstanding = tbMessages().filter(function (r) { return r.msg; });
    if (outstanding.length) {
      /* A SUBSET, SAID AS ONE (rc8f layman pass 10 S-4, 2026-09-27). This read "3 of 5 BLOCKED · 2
       * WAITING ON ITS PERMISSIVE · 2 TRIPS RELEASED BY THE PLANT" -- 7 of 5 to a reader who adds, when
       * the released rows are among the not-blocked ones (blocking a row clears its message). */
      lines.push('OF THE ' + (live.length - blockedN) + ' NOT BLOCKED, ' + outstanding.length
        + (outstanding.length === 1 ? ' WAS' : ' WERE')
        + ' RELEASED BY THE PLANT — see the row' + (outstanding.length === 1 ? '' : 's') + ' below');
    }
    host.textContent = lines.join('  ·  ');
    /* THE LINE STAYS, THE AMBER GOES (2026-09-14, #752). The count is a FACT about the lineup and
     * is as true on the fifth opening as the first — deleting it would be the "cleared the cue and
     * the fact with it" failure. The colour is the cue, and it is the cue the owner called
     * persistent, so it tracks the same unviewed predicate the rows do. */
    host.classList.toggle('bd-pop-status-msg',
      outstanding.some(function (r) { return tbRowUnviewed(r.id); }));
  }

  function mk(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  // ---- momentary rod drive (tap-or-hold), mirroring the classic control strip.
  // pointerdown arms a single-step nudge; if released within TAP_HOLD_MS it fires as
  // a 1-step nudge, otherwise the timer promotes it to a continuous hold-drive
  // (rod_start) that runs until release (rod_stop). Release is caught board-wide
  // (pointerup / pointercancel / blur) so dragging off the button still stops the rod.
  var TAP_HOLD_MS = 220;
  var holdingGroup = null, pendingRodTap = null;
  /* WHY THE RODS DO NOT MOVE, AT THE BUTTON (2026-12-25; owner: "i couldnt hold the control rod button"). While WITHDRAW is held, and a moment after a press, a small
   * note over it names the rod stop that keeps the bank still. The plant says which (`withdraw_block`). The stop comes and goes with the noise of its gauge, once
   * or twice a second near 103 %, so the note stays NOTE_MS after the last time it was seen. One note for every board: it is placed by where the button is drawn. */
  var ROD_STOP_NOTE = { pr_high_flux: 'Rod stop at 103 % power. Keep holding.', ir_high_flux: 'Rod stop: power above 20 % and IR HIGH FLUX not blocked', delta_t: 'Rod stop: too close to a trip limit' };
  var NOTE_MS = 2000, rodOutPress = 0, rodStopSeen = { t: 0, why: null };
  function rodStopWhy(s, now) {
    var g = rodGroup(s, 'control_rods'), why = g && g.withdraw_block;
    if (why) rodStopSeen = { t: now, why: why };
    var held = holdingGroup === 'control_rods' && rodOutPress > 0;
    return rodStopSeen.why && now - rodStopSeen.t < NOTE_MS && (held || now - Math.abs(rodOutPress) < NOTE_MS) ? (g && g.steps >= g.max_steps ? 'The rods are all the way out.' : ROD_STOP_NOTE[rodStopSeen.why]) : '';   // at the top there is nothing to keep holding for (2026-12-26)
  }
  function rodStopNote(s) {
    syncRodSpeed(s);
    if (typeof document === 'undefined' || !document.body || !document.createElement) return;
    var id = rodButtonId('control_rods', 1), b = id && refs && refs.buttons && refs.buttons[id], t = rodStopWhy(s, Date.now()), n = document.getElementById && document.getElementById('bdRodStop');
    if (!t || !b || !b.getBoundingClientRect) { if (n) n.hidden = true; return; }
    if (!n) { n = document.createElement('div'); n.id = 'bdRodStop'; n.className = 'bd-rodstop'; n.setAttribute('role', 'status'); document.body.appendChild(n); }
    var fresh = n.hidden || n.textContent !== t; if (n.textContent !== t) n.textContent = t;
    n.hidden = false;
    if (RD.BoardCards && RD.BoardCards.note && RD.BoardCards.note(n, b, fresh)) return;   // the card board: on the plant, beside the panel
    /* Above the button it stood over the lower half of SCRAM (play-test 2026-12-26): it stands to the right of the rod buttons, over readings only.
     * Where there is no room (a phone) or the shutdown button is not on the same row, above the button as before. */
    var q = b.getBoundingClientRect(), z = refs.buttons.imrpnyaxsb3, y = z && z.getBoundingClientRect(), x = y && y.width && Math.abs(y.top - q.top) < q.height ? Math.max(q.right, y.right) + 14 : 1e9, side;
    n.style.maxWidth = x < 1e9 ? Math.round(3 * q.width) + 'px' : '';   // up to the pressurizer's block valve button, at every board size
    side = x + n.offsetWidth + 4 <= window.innerWidth;
    n.style.left = (side ? x : Math.max(4, Math.min(window.innerWidth - n.offsetWidth - 4, q.left))) + 'px';
    n.style.top = Math.max(4, side ? q.top + (q.height - n.offsetHeight) / 2 : q.top - n.offsetHeight - 4) + 'px';
  }
  function startHoldRod(group, direction) { holdingGroup = group; cmd({ action: 'rod_start', group_id: group, direction: direction, speed: rodSpeed }); }
  function armRodTap(group, direction) {
    // Ignore a re-arm while a tap is already pending or a hold is already running.
    // A single physical press must produce exactly one tap-or-hold cycle. Keyboard
    // auto-repeat is meant to be filtered upstream by KeyboardEvent.repeat, but some
    // environments (remote desktop, on-screen keyboards, older browsers) don't set it,
    // and without this guard each repeat leaked a timer + a second rod_start while
    // leaving pendingRodTap set — so the release fired as a tap and NEVER sent rod_stop,
    // leaving the rods driving to the limit long after the key was let go.
    if (pendingRodTap || holdingGroup) return;
    rodOutPress = group === 'control_rods' ? (direction > 0 ? Date.now() : 0) : rodOutPress;
    pendingRodTap = { group: group, direction: direction, timer: setTimeout(function () {
      pendingRodTap = null; startHoldRod(group, direction);
    }, TAP_HOLD_MS) };
  }
  function endHoldRod() {
    if (pendingRodTap) {   // released before the hold threshold → a tap = one step
      clearTimeout(pendingRodTap.timer);
      cmd({ action: 'rod_nudge', group_id: pendingRodTap.group, steps: pendingRodTap.direction, speed: rodSpeed });
      pendingRodTap = null;
      return;
    }
    if (!holdingGroup) return;
    cmd({ action: 'rod_stop', group_id: holdingGroup });
    holdingGroup = null;
  }
  // ---- geometry corrections to the GENERATED diagram (#233) --------------------------
  // pwr_board_data.js is generated from the builder export and must not be hand-edited, but
  // a few runs are authored a pixel or two off and read as visibly crooked pipes. Each entry
  // sets an ABSOLUTE value, never a delta, so it is IDEMPOTENT: when the owner corrects one
  // in the builder and re-exports, the patch quietly becomes a no-op instead of doubling up.
  // Fold these back into the builder and delete them from here.
  // selfTest asserts every target still resolves, so a re-export that renames an id fails
  // loudly rather than silently dropping the correction.
  // Authored items the driver DELETES at mount. Same contract as DOC_PATCHES — absolute and
  // idempotent — and the same reason for existing: the generated doc comes out of the builder
  // and cannot be hand-edited without being overwritten by the next re-export.
  //
  // REACTIVITY *(OWNER DIRECTIVE, 2026-08-04: "Remove reactivity and more period up to where
  // reactivity was.")*, #350 item 5. It is a true-state teaching overlay — real plants infer
  // reactivity from rate meters and rod worth curves rather than measuring it — and PERIOD,
  // which sat under it, carries the same information in the form an operator actually works
  // in: a short period IS positive reactivity, and it is the number the startup-rate block and
  // the 1/M plot are both written against. Two readouts for one fact is DESIGN_CRITERIA Q4.
  // PERIOD takes the vacated slot (see EXTRA_ITEMS) rather than leaving a hole.
  var DOC_REMOVE = {
    imsgt7mfbq1: 1,    // the box round the pressurizer's three readings: each stands beside its own part now (owner, 2026-12-24; DOC_PATCHES)
    /* THE ATMOSPHERIC DUMP'S HORN AND THE TWO PIPES UNDER THE STEAM LINE (owner, 2026-12-22: "replace the secondary relief valve
     * with one like the relief valve on the PZR ... put the valve above the pipe"). `imsgu6qi776` is the whole valve now,
     * standing on the tee (DOC_PATCHES). */
    imsgujvh6iw: 1,    // the silencer horn
    pmsgugdumjc: 1,    // tee -> old valve
    pmsgum4orcr: 1,    // old valve -> horn
    /* The SG TEMP caption and its box (owner, 2026-12-22: "move the SG TEMP gauge to inside the SG without the "SG TEMP"
     * label."). The value moves into the vessel (DOC_PATCHES). */
    imsgt8z606k: 1,    // "SG TEMP" caption
    imsgus30fl2: 1,    // its box
    /* THE STEAM TILE'S TEMPERATURE (owner, 2026-12-14: one gauge per item, redundant channels stay hidden). It was the same
     * number as the reading he placed inside the vessel, 80 units away. The tile keeps STEAM FLOW (DOC_PATCHES). */
    imrr1hecwq7: 1,    // STEAM tile temperature
    /* THE TURBINE RPM ROW (OWNER, 2026-12-18: "Do we need Rpm?  We could drop it", on the RATE box taking the
     * card's last row — "Where you proposed we put the rate limit is where the turbine rpm is."). Its label and
     * value leave the TURBINE-GENERATOR card; the rows below LOAD move down into the room (CARD_LAYOUT). The
     * speed stays on the strip chart ('rpm') and in the side-panel readouts. */
    imrppgddg4e: 1,    // "Turbine" rpm caption
    imrppee04aj: 1,    // turbine rpm value
    /* LETDOWN A 3 % and B 4 % (OWNER RULING 2026-12-14, row 4: OPEN/SHUT). A-only and B-only were
     * the same plant (the engine keeps one fraction); OPEN and SHUT take the top two slots. */
    imrmtimrch3: 1,    // A 3% (letdown)
    imrmtimhz4g: 1,    // B 4% (letdown)
    /* BORON ON (OWNER, 2026-12-14, row 3: "type the amount, and it starts"). Enter in the target box
     * engages the channel and starts the dose; pressing ON while lit re-captured the target and
     * cancelled the dose. STOP stays, in ON's slot (DOC_PATCHES). */
    imrqp6com2b: 1,    // ON (boron)
    /* PERIOD *(OWNER RULING, 2026-12-09, "Remove PERIOD (Recommended)")*: card, caption, value.
     * STARTUP RATE (DPM) is the one rate indication. See the note in EXTRA_ITEMS. */
    ims89mc0hl3: 1,    // "PERIOD" caption
    ims89mkaj2r: 1,    // period value
    // RHR AUTO button (#453). The RHR auto-entry actuation it armed is gone — see the RHR
    // block in CONTROLS above and the sourced note in pwr_control.js — so the button armed
    // nothing. ALIGN and ISOLATE move up into its slot (DOC_PATCHES below) rather than
    // leaving a hole, the same treatment PERIOD got when REACTIVITY was removed.
    ims3xfl3xn6: 1,    // AUTO (RHR) — nothing left to arm
    imro6rdwwdn: 1,    // reactivity readout (pcm)
    imrshokxy4u: 1,    // its "REACTIVITY" caption
    // The labelled STEAM DUMP readout tile. The 2026-08-05 diagram re-export drags it to
    // (1247, 875) — clear of every card, 90 px below the lowest board content, and the sole
    // reason the board's bounding box extended into an empty band that shrank every other
    // tile. In the same export the owner added `imsgunuyvon` at (1235, 290): a right-anchored
    // % tag sitting beside the condenser dump valve, the same idiom as the new ADV tag beside
    // `imsgu6qi776` and the turbine-flow tag beside the TCV. Dragging a tile off the canvas
    // while placing its replacement on the schematic is as explicit as an export gets, so this
    // is a RETIREMENT, not a re-home: carrying both would put `steam_dump_valve` on the board
    // twice under two labels, which is the duplicate-authority shape the board rules forbid.
    imrzmlyafa3: 1,
    /* THE AUX FEED WATER MANUAL START *(OWNER, #591 item 2, 2026-08-30: "leave just STOP and
     * AUTO controls")*. STOP is kept because securing a running pump is an operator action the
     * plant's own latch law depends on (#512 — the panel's securing click IS the reset), and
     * AUTO is the mode the owner wants left. What goes is the manual START, which is the only
     * one of the three that puts the system into MANUAL for no gain the owner could see.
     * `set_afw {active:true}` stays a command for scenarios and the instructor.
     * STOP and AUTO move left into the vacated slot via DOC_PATCHES rather than leaving a hole
     * — the same treatment RHR ALIGN/ISOLATE got when its AUTO button went (#453). */
    imrmsslj42u: 1,
    /* THE SOURCE RANGE DETECTOR BUTTON *(OWNER DIRECTIVE, 2026-09-01, #598 item 7: "The SR DET button is
     * greyed out. I think we should remove this button and have the SOURCE RANGE disable itself
     * automatically.")* — and the second half of that sentence is already true, which is exactly
     * why the button was grey. PWR2 derives source-range energization from flux
     * (pwr2_true_state: srOn = pFrac * K_SR < SR_SECURE_CPS), publishes `sr_detector_fixed:
     * true`, and REFUSES `set_sr_detector` by name: "the SR channel auto-energizes below the
     * P-6 class point; no operator lever". Measured disabled in every initial condition.
     *
     * It was left on the board reading DARK because #567 needed the no-orphan sweep to have an
     * answer for it. Deleting it is the better answer: a control that can never be pressed is
     * a DESIGN_CRITERIA Q4 orphan whether it is grey or not, and the owner had to ask what it
     * was for — which is the test failing. The pwr2 checklist pool does not use
     * `set_sr_detector` (verified); only the retired `pwr` pool does, and its steps are not
     * driven on this plant.
     *
     * ⚠ ACCEPTED CONSEQUENCE, named rather than discovered: DOC_REMOVE is engine-agnostic, so the
     * button goes on the PREVIEW channel's retired engine too — where the command is real and the
     * `pwr` pool's SR->IR handoff step issues it. That step's own `control` label points at the SR
     * READOUT, not this button, so the highlight and run_manual_controls are unaffected; what a
     * preview-channel player loses is the ability to perform it by hand. Not worth an
     * engine-conditional DOC_REMOVE for an engine #523 strips from every public build. */
    /* SUPERSEDED IN PART, 2026-09-26 (OWNER RULING, "B": a manual source-range block at P-6). The
     * detector no longer disables itself — its high voltage goes with the SR HIGH FLUX row on the
     * TRIP BLOCKS panel. The button STAYS deleted: that row is the one lever (Q4), and a second,
     * separate detector switch would be a duplicate authority. */
    bdSrDetector: 1,
    /* THE ROD AUTO BUTTON *(OWNER DIRECTIVE, 2026-09-01, #598 items 9/10: "Remove the ROD AUTO button. Move
     * the 1/m button to where the ROD AUTO button used to be." / "Adjust the NIS card and
     * indications to fit nicely without the two buttons.")*. It armed `rods_tavg`, and PWR2's
     * snapshot carries exactly two automation channels — `boron_conc` and `afw_level` — so
     * `buttonDisabled` measured it DISABLED in every initial condition: a permanently dead grey
     * button. The owner had already ruled rod control stays MANUAL on this plant (2026-08-30,
     * recorded in pwr_board_inspect), so there is nothing left for it to arm and no plan to give
     * it something. 1/M PLOT takes the vacated slot via DOC_PATCHES rather than leaving a hole —
     * the treatment RHR ALIGN/ISOLATE and AFW STOP/AUTO both got. */
    ims5glucngg: 1,
    /* THE BORON GRAB-SAMPLE BUTTON *(OWNER RULING, 2026-09-10, option B, #698)*, removed
     * 2026-09-11 in the same change that made the CHEM tile beside it a LIVE continuous
     * reading. With a live number on the card, a button whose whole job was to request that
     * number after a 30 plant-minute turnaround is a control with nothing left to ask for.
     *
     * NO SLOT PROMOTION, unlike the four removals above, and that is deliberate rather than
     * an omission. Those four vacated a slot with a sibling DIRECTLY BELOW it in the same
     * column. This one sits in the BORON card's RIGHT column (410,490) under the target box,
     * and the only thing below it is the card's bottom row — the left-anchored BORON CHEM
     * label and its right-anchored value, which span the card and pair with the ON/OFF column.
     * Moving that row up would empty the card's bottom instead and break the pairing, so the
     * 95x25 gap beside OFF is the better of the two holes.
     *
     * The ENGINE COMMAND survives this: see the note where the BUTTONS entry used to be. */
    bdBoronSample: 1
  };

  // The CVCS flow captions, enlarged *(OWNER DIRECTIVE, 2026-08-04: "Make the \"Charging\" and
  // \"letdown\" text larger. Try to match the \"BORON HOLD STATUS\" size. see if that fits.")*,
  // #350 item 27. A readout's caption is derived from its reading size (fontSize x 0.66), which
  // put these two at 11 px against the 14 px of the BORON STATUS caption a few tiles away —
  // so `labelSize` overrides the derivation for these two without enlarging the reading, and
  // without moving STEAM DUMP (the third readout, which is not part of the ask).
  // MEASURED to fit: 'CHARGING' is 8 characters, and IBM Plex Mono at 14 px is 8.4 px/char,
  // so 67 px inside a 95 px tile.
  /* EQUIPMENT DRAWN AS A MACHINE, not as a card (owner, 2026-12-23; comp_plant_machines.js). The item keeps its id, its place in
   * the walkthroughs' names and its pipe ports; only the art changes. */
  function machine(comp, title, more) { var o = { kind: 'component', machine: true, comp: comp, title: title }; for (var k in more || {}) o[k] = more[k]; return o; }
  var DOC_PATCHES = {
    pipes: {
      pms3l053p3x: { waypoints: [] },   // the accumulator's outlet, straight up to its valve
      // Turbine exhaust → condenser steam inlet. The route is authored orthogonally, but its
      // two waypoints sit a pixel or two off the ports they line up with, so both "vertical"
      // legs lean. Pin each to the real port x — MEASURED off `RD.PwrBoard.ports()`, never
      // computed from the authored `left`: an rAnchor item's rendered edge is not its
      // authored one, and the whole point of this patch is that both x values track a port.
      //   wp[0] = `turbineGenerator/exhaust-out`.x = 1364
      //   wp[1] = `condenser/steam-in`.x           = 1341   (the condenser item patch below
      //                                                      moves it — always that left + 148)
      // y = 300 for both: the crossover leg has to clear the turbine tile's bottom (295) and
      // stay above the condenser's top (325), and 300 is the authored value that does.
      //
      // BOTH POINTS MUST BE GIVEN — `applyDocPatches` replaces the waypoint LIST wholesale,
      // so a patch that means to move one point still has to restate the other. That is
      // exactly how this went wrong: on 2026-08-05 the #371b re-export moved the turbine
      // 210 px left and 40 px up, the fix-up updated wp[1] (1551 → 1341) and left wp[0] at
      // its pre-export 1574,340 — which by then was INSIDE the TURBINE-GENERATOR card
      // (imro8k5pzem, x 1455–1650, y 190–360), so the exhaust run vanished under it.
      // Nothing caught it for a day: the selfTest only checks that a patch's target id
      // still resolves, never that its coordinates still mean anything, and board_check
      // pinned only the LAST waypoint. The mirror pin on wp[0] was added with this fix.
      pmrr499yfkb: { waypoints: [] },   // straight into the turbine now that both ends stand at y 230
      pmrr14xbt2h: { waypoints: [[1364, 300], [1341, 300]] },
      // RCP suction/discharge swap, pipe half (#236) — see the imrobpq4a70 item patch
      // below. Same geometric endpoints (the two nozzle positions are unchanged); only
      // the port NAMES they bind to change, so the loop enters at suction and leaves at
      // discharge. The authored flowDir:'fwd' on the outlet pipe existed solely to
      // overpower the backwards port semantics — with them corrected it is dropped and
      // the direction comes from the ports, like every other pipe.
      pms2kozvu94: { props: { to: 'imrobpq4a70/suction' } },
      // the PORV tailpipe lands on the relief tank's own port now that the tank is a component (the box port was '~ptmrsi3kjfr5')
      pms3tdwi5n9: { props: { to: 'imrsi2svtgn/in' } },
      pms3tcop5ni: { waypoints: [[830, 220]] },   // the riser, over its nozzle (see SAFETY_MARK_L)
      pms2kp1148p: { props: { from: 'imrobpq4a70/discharge', flowDir: null } },
      /* THE SPRAY LINE HAS ITS OWN PLACE ON THE COLD LEG (owner, 2026-12-23: "remove the dogleg from the sprayer pipe and have it go
       * streight down to the cold leg  and attach there"; it came out opposite the ECCS pipe and read as one pipe under the leg).
       * Straight down at x 795 to bdSprayTee; the ECCS keeps its joint at x 775, a plain tee. The piece of cold leg between the two
       * is pmColdSpray (docPatches, below). */
      pms3ytzwwqw: { props: { to: 'bdSprayTee/c', name: 'PRESSURIZER SPRAY-IN → COLD LEG SPRAY TEE' }, waypoints: [[795, 295]] },
      pms3yu50gqp: { props: { to: 'bdSprayTee/b', name: 'CHARGING TO COLD LEG A → COLD LEG SPRAY TEE' } },
      pms3ytv6lm2: { props: { to: 'ims3yt5oyp8/c', name: 'ECCS PUMP DISCHARGE → ECCS TO COLD LEG C' } },
      pms3yu3x86i: { props: { name: 'ECCS TO COLD LEG A → ACCUMULATORS TO COLD SIDE B' } },
      // the surge line is drawn from the pressurizer down, and surgeDir's +1 is an insurge: without this the marks ran
      // down while the level rose (critic, 2026-12-23: level 62.5 to 66.6 %)
      pms2kupl3b2: { props: { flowDir: 'fwd' } },
      // SG outlet → upstream steam tee, authored `phase: 'water'` in the 2026-08-05 re-export
      // *(OWNER, 2026-08-05: "the pipe coming off the SG is water green, it should be steam")*.
      // The other six runs the same export added are all authored steam; this one leaves the
      // steam nozzle, so it is a slip in the drawing rather than a claim about the plant. The
      // phase drives the pipe's COLOUR only — flow state comes from PIPE_SYSTEM — so this is
      // purely the fix the owner asked for, with nothing else riding on it.
      pmsgu7y5cn4: { props: { phase: 'steam' }, waypoints: [[1046, 230]] },   // x 1045 -> 1046 = steamGenerator/steam-out, MEASURED: the riser leaned 1 px in 36
      // Layout pass 2026-12-22, two more 1 px leans pinned to the MEASURED port (RD.PwrBoard.ports()):
      pmrr0u9nib3: { waypoints: [[1190, 356]] },   // y 355 -> 356 = condenser/bypass-in: the 11 px stub into the condenser ran 1 px downhill
      // x = steamGenerator/cold-out (authored 1 px right of it); y 575 -> 590 with the pump's suction (see THE PUMPS below)
      pms2kovvgnh: { waypoints: [[1071, 590]] },   // 1074 -> 1071 with the outlet, nearer the middle of the cold half (2026-12-23)
      pms31qm4iqh: { waypoints: [[1190, 457], [1190, 395]] }   // the feed pump's outlet, off its top edge (y 465 -> 457)
    },
    items: {
      ims3yt5oyp8: { props: { comp: 'Tee', name: 'ECCS to cold leg of primary loop', teeOrient: 'down', route: 'a-b', left: 767, width: 16, legC: 'in', legD: null } },   // see pms3ytzwwqw, above
      // LETDOWN OPEN / SHUT (row 4, 2026-12-14): the old A+B 7 % button is OPEN and the old CLOSE
      // is SHUT, on the CHARGING card's first two rows (632 / 658, 24 px) so the pair lines up
      // with its neighbour. SHUT keeps CLOSE's amber; the lamp logic is in CONTROLS.
      imrmtimyxef: { props: { label: 'OPEN', name: 'Letdown OPEN  ·  sim: set_letdown open:true' } },
      imrmtin8wm3: { props: { label: 'SHUT', name: 'Letdown SHUT  ·  sim: set_letdown open:false' } },
      // BORON STOP (row 3): the old OFF button, relabelled, up into the removed ON's slot.
      imrqp6avzkw: { props: { label: 'STOP', name: 'Boron STOP  ·  sim: set_auto_channel boron_conc engaged:false' } },
      // BORON target box caption (#825, owner 2026-11-03: "I could not see the 0-2500 ppm at all. This is there so people know the
      // bounds of the values."). MEASURED: it was drawn, unoccluded, but at 12 px x 0.605 board scale = 7 px of #6b8598 slate on near-black
      // (1366x768) -- the same size and tone as the card titles, which read as chrome. Now 14 px, the BORON STATUS caption's #9fb3c4, bold.
      // 10 chars at 14 px mono is ~88 px, inside the 95 px box and the 195 px card.
      imrpq29jo7t: { props: { label: '0-2500 ppm', labelSize: 14, labelColor: '#9fb3c4', labelWeight: 600 } },
      // PORV discharge → quench-tank box. The box's top port is authored 2 px left of the
      // PORV outlet above it, so the drop leans instead of falling straight in.
      imrsi2svtgn: { props: { kind: 'component', comp: 'Relief Tank', left: PRT_LEFT, top: PRT_TOP, portOff: 902 - PRT_LEFT, safetyPortY: SAFETY_TANK_PORT_Y, ports: [] } },   // portOff: under the PORV tailpipe (x 902)
      // The PORV riser and its block valve stand over the relief nozzle (see SAFETY_MARK_L).
      imrppb3kuav: { props: { left: 810, top: 225 } },
      /* THE PORV PAIR MAKES ROOM FOR THE SAFETY ROW UNDER IT (owner 2026-12-11, "A SAFETY status word under the PORV STATUS
       * reading ... in the same style"). Under CLOSED's old column sits the PORV body (art from y 200, x 885), so both rows
       * move left to captions at x 790 and words right-aligned at 884, clear of it (the PORV highlight takes the word in
       * through `haloWith`, and its left edge then falls just past SAFETY's last letter, not through it): PORV up 5 (the panel above ends at
       * 184), SAFETY 14 below, 6 px above the block-valve pipe (y 217). MEASURED in the page at 1440x900. */
      imsgurhunn9: { props: { left: 786, top: 185 } },
      ims2jf7fv7m: { props: { left: 884, top: 185 } },   // rAnchor: `left` is the right edge
      // STEAM DUMP readout (#235): authored left 1410 / width 65 — 4 px under the dump
      // valve tile (ends 1414) and too narrow for its own label. 1416/72 clears the valve
      // and, with the .bd-ro-label letter-spacing fix, fits "STEAM DUMP" with room.
      // CVCS flow captions to 14 px — #350 item 27, see the note above DOC_PATCHES.
      // (The NIS caption's "d TEMP AVG" → "Δ TEMP AVG" text patch (#235) lives in the NIS
      //  re-layout block below with the caption's position — ONE key per id, see the
      //  object-literal trap at bdOneOverM.)
      /* (The PRESSURIZER card's 235 -> 290 growth patch went with the AUX SPRAY tile it
       * carried — owner direction 2026-08-31; the card is back at its authored height. The
       * geometry measurements are in git at the #563 commit.) */
      // RHR ALIGN / ISOLATE move up 30 px each into the slot the removed AUTO button
      // vacated (#453) — authored 665/695 under AUTO at 635. The card is 175 tall from
      // top 605; with AUTO gone, leaving them where they were would put a 30 px hole under
      // the card title. 30 is the authored button pitch, so the spacing is unchanged.
      /* TWO CAPTIONS AT ZERO SPARE ON THE PLATFORM THAT GATES (#713 pass 3, same CI-red as
       * the alarm panel). `verify_board_scroll`'s caption sweep checks each `.bd-text` tile's
       * shrink-to-fit width against its enclosing card's right edge with a 1px tolerance —
       * CONDENSATE and RCP FLOW both measured `over === 1` under Linux's DejaVu Sans
       * (Windows/Segoe UI: `over` 0, i.e. the check's own 1px tolerance is standing in for
       * the platform gap, not real margin) — RIGHT AT the `over > 1` failure line, not yet a
       * defect but one font substitution away from being this issue's alarm panel again.
       * fontSize 14 -> 13 (already a used size — 5 of 42 board captions are 13px, this does
       * not introduce a new one) measured on Linux DejaVu: -5 / -6px raw margin against the
       * card edge (was +1, i.e. AT the tolerance). No left/width change, so nothing else on
       * the card moves. SOURCE RANGE / STARTUP RATE / SHUTDOWN ROD are the SAME defect but
       * are patched below, in the NIS-card row-layout block that already owns these three
       * ids — a second `imrshofh36b:`-shaped key here would silently REPLACE that patch
       * rather than merge with it (the object-literal trap the row-layout comment already
       * names for `bdOneOverM`; it bit this fix on the first attempt). */
      imrqrnzbm6h: { props: { fontSize: 13 } },   // CONDENSATE
      imsgtedbunb: { props: { fontSize: 13, top: 637 } },   // RCP FLOW
      /* THE STEAM DUMP STATUS WORD FITS BESIDE ITS TITLE AT EVERY WORD (2026-09-28 rulings: STM
       * PRESS replaces PRESS, RAMPING is new). MEASURED in board_check under the native stack and
       * CI's DejaVu: at the authored 15 px, right edge 1642, STM PRESS overprinted the STEAM DUMP
       * title by 4.3 px (8.6 px in DejaVu). Smaller, and right-anchored 5 px nearer the card
       * edge (1652), it clears in both — the gap is board_check's "status word clears" line. */
      /* OPEN -> MAN (2026-12-09): the #570 dead button is the manual position station now. */
      imrppquqg16: { props: { label: 'MAN', color: '#5aad7c' /* the SG FEED MAN lamp's green */, name: 'steam dump manual button  ·  sim: set_steam_dump mode:manual pct' } },
      /* THE PORV TAILPIPE TEMPERATURE HAS ITS NAME ON SCREEN (#673; owner, 2026-12-24). From #673 until then the name was a `label`
       * prop, which buildValue does not read (only a `readout` draws `label`), so the board showed a bare 122 °F. `caption` draws it.
       * Right of the relief valve's art and off the tank, tied to the tailpipe by its line (LEADERS). */
      imrsgch20pv: { props: { caption: 'TAILPIPE', captionSide: 't', captionSize: 11, captionColor: '#9fb3c4', anchor: 'l', left: 951, top: 236 } },
      /* THE PRESSURIZER'S THREE READINGS, EACH BESIDE ITS PART (owner, 2026-12-24: "it's not clear what they are referring to in the
       * diagram to a new player"): spray by the nozzle, temperature by the water, heater power by the rods, each with its line
       * (LEADERS). They stood in one box at the vessel's lower half (`imsgt7mfbq1`, DOC_REMOVE). Left-aligned under their captions,
       * so a longer number grows away from the line. */
      imsgt6tl11c: { props: { fontSize: 14, left: 882, top: 321 } }, imsgt6qmdgx: { props: { anchor: 'l', left: 884, top: 337 } },
      ims5gp0aicx: { props: { fontSize: 14, left: 882, top: 391 } }, ims5gq44zgr: { props: { anchor: 'l', left: 884, top: 407 } },
      ims5gpdv96m: { props: { fontSize: 14, left: 882, top: 456 } }, ims5gprvl7n: { props: { anchor: 'l', left: 884, top: 472 } },
      /* THE TWO % TAGS BY THE CONDENSER GET CAPTIONS (#811 layman pass 2, OWNER RULING 2026-09-28:
       * "All as recommended"). `imsgunuyvon` reads the condenser steam dump, `imsguptyg16` the
       * atmospheric dump (ADV); the ADV's 0 % sat against the dump valve's left edge, so the valve
       * was bracketed by two identical unlabelled numbers. `caption` (buildValue) hangs the word
       * under the number. The ADV tag's authored name was a copy-paste "STEAM TURB FLOW
       * indication" from the turbine-flow tag; renamed here, re-export-safe. */
      /* THE ATMOSPHERIC DUMP VALVE STANDS ON THE STEAM PIPE (owner, 2026-12-22; see DOC_REMOVE): the tee's branch turns up and the
       * valve's flange sits on it, x 1095, y 219. Its reading (above) is beside it; the STEAM tile gives it 8 px on the left. */
      imsgu622dld: { props: { teeOrient: 'up' } },
      imsgu6qi776: { props: { comp: 'Atmospheric Dump', left: 1071, top: 183, width: 40, height: 36, showControls: false, name: 'ATMOSPHERIC DUMP VALVE  ·  sim: compProps openFrac: in.adv_valve %' } },
      imsgupfprkp: { props: { left: 1285 } },   // 5 px off the control valve's stem (2026-12-22)
      imsgunuyvon: { props: { caption: 'DUMP', left: 1252 } },   // was 1235: "100" started inside the valve (owner, 2026-12-22)
      imsguptyg16: { props: { caption: 'ADV', captionSide: 'r' /* under the number it stood in the MSIV's outline */, left: 1172, top: 184, lineHeight: 0.9, name: 'ATMOSPHERIC DUMP (ADV) position indication' } },
      /* THE HX FLOW CAPTION IS RENAMED *(OWNER RULING, 2026-09-10, option A, #700)*. The ruled
       * name is "COOLDOWN RATE / HX SPLIT" and it is rendered as its TWO HALVES, each attached
       * to the thing it names: this caption becomes "HX SPLIT" (the lever) and the new
       * `bdRhrCooldownRate` readout beside the card carries "COOLDOWN RATE" (the consequence).
       * The ruling's own words are "a live readout of instruments.tavg_rate BESIDE it", so the
       * pairing is the point rather than a compromise on it.
       *
       * IT IS NOT ONE CAPTION BECAUSE ONE CAPTION DOES NOT FIT, and that is measured, not
       * estimated. The card is 90 wide (1060..1150) and this caption starts at 1070, so the
       * column is 80 px. Intrinsic text widths in authored units, measured in the real renderer
       * at the pinned 1400x900:
       *     "COOLDOWN RATE"  14 px 126.7   13 px 118.5   12 px 110.4
       *     "COOLDOWN"       14 px  87.3   13 px  81.6   12 px  75.9
       *     "HX SPLIT"       14 px  62.7
       * Nothing carrying the words "COOLDOWN RATE" fits an 80 px column at a readable size.
       *
       * THE FONT SIZE DROPS 14 -> 13, AND THAT IS A MEASURED CORRECTION, NOT A PREFERENCE. The
       * intrinsic widths above under-predict the rendered tile: "HX FLOW" is 65.0 intrinsic and
       * renders 72.2, so the arithmetic said "HX SPLIT" would render ~70. It renders 81.3 —
       * one character more than "HX FLOW" at the tile's real 10.16 px/char — which put its
       * right edge on 1151.3, i.e. 1.3 px OUTSIDE the card border at 1150. Nothing would have
       * failed; it would simply have looked like a caption leaking out of its card. At 13 px it
       * renders 75.5 and ends near 1145, 5 px inside. Measure the tile, not the glyphs.
       *
       * WHY THE CARD IS NOT SIMPLY MADE TALLER TO HOLD BOTH. The board's bounding box ends at
       * y 785 (this item's own outer panel), and the stage scale is derived from that box — so
       * growing the card downward shrinks EVERY tile on the board. That is not hypothetical: it
       * is exactly the regression DOC_REMOVE's `imrzmlyafa3` entry above was written to undo. */
      ims3xtrobbq: { props: { text: 'HX SPLIT' } },
      /* THE ECCS INDICATION CARD'S THREE ROWS MOVE UP SO THE MODE WORD GETS ITS OWN LINE
       * *(#630, owner: "ECCS STANDBY text sits on top of MODE text. Shift the elements in this
       * card up so that the mode indication can sit below MODE.")*.
       *
       * FLOW and DISCG are authored label-above-value (label top T, value top T+15). MODE was
       * authored label and value on the SAME top (755), i.e. side by side — which only works
       * while the word is short. MEASURED headless at 1400x900, authored units:
       *   MODE label  x 740..782.3    value rAnchor right edge 810, so left = 810 - width
       *   RHR / OFF     w 25.3 -> left 784.8   clears the label by 2.5 px
       *   BOTH/HHSI/LHSI w 32.9 -> left 777.1  overlaps 5.2 px
       *   ARMED         w 40.5 -> left 769.5   overlaps 12.8 px
       *   STANDBY       w 55.7 -> left 754.3   overlaps 28.0 px
       * The retired engine's vocabulary is RHR/HPI/LPI/off — every word short enough to clear,
       * which is why the authored layout looked fine for as long as that was the plant. PWR2
       * publishes standby | armed | hhsi | lhsi | both | rhr (pwr2_true_state.js:412-420), and
       * STANDBY is its QUIESCENT word, so the shipped plant overprints in its normal state.
       *
       * The word cannot share the line at any authored x: the card is 90 wide (735..825) and
       * label-end 782.3 + STANDBY 55.7 = 838. So MODE becomes a stacked pair like its two
       * neighbours, and the rows come up to pay for the extra line. Uniform now: 38 px group
       * pitch, 15 px label -> value, MODE value ends 782 against the card's 785. */
      /* …and the FLOW caption also becomes "INJ FLOW" (#705, 2026-09-11). The gauge reads
       * 0 GPM through the WHOLE of Mode 4 and Mode 5 — measured, `hpi_flow` is emergency
       * injection only and a cooldown injects nothing — while the same pumps circulate the
       * plant through the Residual Heat Removal heat exchanger. The reading is correct; the
       * LABEL was the thing that made it look like a dead instrument, because "FLOW" on the
       * emergency core cooling card reads as "flow in this system" rather than "injection
       * flow". Naming the quantity is the whole fix, and it is option A of the three the
       * issue put up: B (a separate Residual Heat Removal flow indication) is deferred to be
       * designed with the sibling card decision, and C (summing two systems onto one scale)
       * was refused — it would make "non-zero here" stop meaning "the plant is injecting",
       * which is a diagnosis cue.
       *
       * IT FITS AT THE AUTHORED 13 px, and the number quoted is the RENDERED one because the
       * sibling change in #700 was caught out by quoting an intrinsic: the tile renders
       * 740..816.6 against the card's right edge at 825, so 8.4 px of clearance. Confirmed by
       * eye as well as by rect — it clears the "N GPM" reading below it, which shares four
       * pixels of BOX with every caption on this card (15 px row pitch, ~19 px line boxes) and
       * has never shared a glyph. Arithmetic off the rendered rect of the old "FLOW" (42.3 for
       * four characters, padding included) predicted 84.6 and a label flush on the border;
       * that prediction was wrong by 8 px, in the direction that would have shipped. */
      ims3w19984s: { props: { text: 'INJ FLOW' } },   // INJ FLOW label (was 675 / 'FLOW')
      // SG FEED rate box: 1740 → 1750, the other half of the RESTORE widening (#357). With
      // RESTORE at 68 wide it ends at 1738, so the old 1740 left a 2 px gap; 1750 restores a
      // 12 px one, comparable to the 10 px between AUTO/MAN/OFF in the row above. It also
      // BALANCES the card, which is what the owner asked for: the box is 105 wide, so 1750 puts
      // its right edge on 1855 — flush with OFF's right edge above it and 5 px inside the card,
      // mirroring RESTORE's 5 px left margin. Patched here, not in `pwr_board_data.js`, because
      // that file is GENERATED and a re-export would silently undo the edit.
      // ---- ALL-CAPS board text -------------------------------------------------------
      // *(OWNER DIRECTIVE, 2026-08-04: "All text should be in all caps except units should
      // follow standard unit conventions for capitalization.")* Four turbine-side captions
      // were authored in title case and are the ONLY board text that was not already caps —
      // MEASURED by mounting the board headless and reading every rendered text node inside
      // `.pwr-board-stage`: 225 nodes, 34 not all-caps, and 30 of those 34 are UNITS
      // (`bd-unit` / `bd-num-unit` spans plus the three "0-2500 ppm"-style range captions),
      // which the directive explicitly exempts. Patched here rather than in
      // `pwr_board_data.js` because that file is GENERATED — a re-export would silently undo
      // an edit there, which is the whole reason DOC_PATCHES exists.
      // `board_check.html` asserts the policy over the rendered board, so a future re-export
      // that reintroduces title-case text reddens the gate instead of shipping quietly.
      // THE #562 AUX FEED WATER / CONDENSER COOLING PUSH IS GONE (#591 item 2) — see the note
      // on the two button rows below. ONE THING FROM IT IS WORTH KEEPING, because it cost two
      // wrong authorings: A `number` TILE RENDERS ~47 PX, NOT THE ~25 PX OF THE BUTTONS BESIDE
      // IT, because it carries the ▲▼ nudge arrows — measured in a browser both times, after
      // doc arithmetic said otherwise. Any future tile added to this column has to be measured,
      // not computed.
      // The grid pair becomes the turbine LATCH / TRIP pair (#551/#559/#567). Labels patched
      // here because pwr_board_data.js is GENERATED — a re-export would silently restore
      // FOLLOW / MAN over controls that no longer do that.
      imro8ktzs3u: { props: { label: 'LATCH', name: 'Turbine latch  ·  sim: latch_turbine' } },
      imro8lddxi:  { props: { label: 'TRIP',  name: 'Turbine trip  ·  sim: trip_turbine' } },
      /* OFF -> UNLOAD (#598 item 6). "OFF" was the V1 label from when this row read FOLLOW /
       * MAN / OFF, and it survived #551/#559/#567 turning its two neighbours into LATCH and
       * TRIP — so the card offered TRIP and OFF with nothing on the board saying which one
       * stops the machine and which one just puts the load down. The name field still carried
       * "generator off button". UNLOAD says what the command does. */
      imro8len0oi: { props: { label: 'UNLOAD',
                              name: 'Unload the generator to zero (the machine stays latched and rolling)  ·  sim: disconnect_grid' } },
      /* THE #562 PUSH IS UNDONE *(OWNER, #591 item 2: "Adjust cards to move condenser cooling up
       * to line up the bottom of that card with the bottom of the other cards.")*. That patch
       * grew AUX FEED WATER 60 -> 115 and pushed CONDENSER COOLING and its three children down
       * 55 px, PURELY to make room for the THROTTLE row — and with the row gone the reason is
       * gone with it. MEASURED off the doc rather than reverted on faith: the neighbours in
       * that row bottom out at 785 (the ECCS panel container 600..785, RHR and CHARGING at
       * 780), CONDENSER COOLING is authored 715..785, and the patch had been holding it at
       * 770..840 — 55 px below everything beside it, which is exactly what the owner saw. So
       * the authored geometry IS the alignment he is asking for, and the correct edit is to
       * stop overriding it. All five rows deleted rather than restated as no-ops: a patch that
       * sets a property to its authored value is a patch that looks load-bearing.
       *
       * STOP and AUTO shift one slot left into the removed START's place (authored 1460 / 1525
       * / 1590, a 65 px pitch), so the card does not carry a hole where a button was. */
      /* THE SG FEED RATE INPUT, CENTRED IN ITS SLOT *(OWNER, 2026-09-14, #755 item 9: "Shift the
       * SG FEED RESTORE button down slightly so it fits nicely. also shift the gpm input down a
       * little.")*.
       *
       * MEASURED in the browser at 1500x950 (board scale 0.808) before the move: the AUTO/MAN/OFF
       * row ends at rendered y 441.9 and this box STARTED at 441.9 — the two were touching, with
       * all of the slot's slack sitting UNDERNEATH (4.0 px to the STEAM FLOW caption at 470.2).
       * That is the "doesn't fit nicely": a control jammed against the row above with a gap below.
       *
       * The slot is authored 560..595 (row bottom to the STEAM FLOW caption) = 35 px, and this
       * number box is 30 px tall, so there are 5 px of slack. 562 splits it 2/3 and lands this
       * box's centre on 577 — the same centre as RESTORE at its new 565 (see the EXTRA_ITEMS
       * entry, which must move WITH this one; the note there has the pairing). */
      imrppvnburd: { props: { text: 'LOAD' } },
      /* "STEAM PRESS" -> "SG PRESS" (2026-12-18): the caption over the SG pressure reading (imrr1gwi93j) now
       * matches the SG PRESS HI annunciator that watches it, so the tile and the reading it cues share a name. */
      ims3wu2kxnl: { props: { text: 'SG PRESS' } },
      /* DUMP SETPOINT box (its "29-1350 psi" range line on top) down 3 px, 440 -> 443 (critic round 2, option 2):
       * the SG PRESS reading above it, boxed while SG PRESS HI is in, reached 1.8 screen px into that line at
       * 1366x768 (box bottom 253.7, line top 251.9).
       * 443 -> 447 (2026-12-18, CI run 50420578517): CI's Linux font stack draws the reading taller, and the box
       * bottom crossed the line by 1.8 screen px at 1600x1000 (375.2 vs 373.4) where the Mac cleared it. Windows
       * fonts resemble CI's more than the Mac's, so the clearance is for the players, not the gate. */
      /* condenser vacuum on the condenser, 310 -> 318 (critic round 3): its HI/LO tag widened it under the STEAM DUMP %
       * readout above-left (imsgunuyvon), 2-5 px into it at all three test viewports. */
      /* 318 -> 300 and 20 px right, 1305 -> 1325 (layout pass 2026-12-22): at 318 the digits sat across the shell's top edge (text 320-338,
       * shell top 325). It could not go straight up: its HI/LO tag meets the DUMP caption (ends x 1233, y 306-318). 20 px right puts the
       * tag at x 1254, 21 px clear of DUMP, and the unit 12 px short of the turbine exhaust riser (x 1341); text 302-320; its cue box, drawn when the vacuum alarm is in, ends 1 px above the shell at 1366x768. */
      /* 1325 -> 1334 (2026-12-22, when the DUMP reading moved right): no room left on either side. Lit, its box ends about 1 px short
       * of the riser and starts about 2 screen px after DUMP. */
      imrqzuhzre3: { props: { top: 300, left: 1334 } },
      imrppilyy52: { props: { text: 'OUTPUT' } },
      imrppim9gdg: { props: { text: 'GOVERNOR' } },
      // ROD AUTO active colour: authored #9fb3c4 (pale grey — reads WHITE when lit) against
      // #5aad7c on every other automation control *(OWNER, 2026-08-01: "the auto rod button
      // doesn't follow the color convention. Auto on it should be green not white.")*.
      // buildButton uses the authored item colour AS the active-state colour (--bd-color), so
      // this one control announced "the controller has it" in a different colour from BORON ON,
      // SG FEED AUTO and STEAM DUMP AUTO — and it is the control the #289 lineup change just
      // made matter, since rods now come up engaged. #5aad7c is the same green as BD_OK above.
      // Fold it into the builder and delete this entry; selfTest pins the value meanwhile.
      // `top` is the 2026-08-02 re-spacing below — DO NOT split these into two entries: this
      // is an object literal, so a second `bdOneOverM:` key silently REPLACES this one and
      // the colour patch disappears with no error. That is exactly what happened while writing
      // the re-spacing, and the two AUTO-green pins are what caught it.
      /* 1/M PLOT MOVES ONTO THE ROD CARD (#598 items 9/10). It takes ROD AUTO's exact
       * rectangle — 340,387 at 80x30 — so the bottom row stays the two-button shape the card
       * was authored with and TRIP BLOCKS beside it does not move. As authored the button was
       * 80x20 at (680,317), floating in the NIS card's 315..345 gutter and outside every box on
       * it; on the rod card it is inside a card, aligned with its neighbour, and next to the rod
       * bank it predicts the critical position OF. `pwr_board.css` records that ROD AUTO, 1/M
       * PLOT and FOLLOW are the three labels sized to fit exactly, so the WIDTH is deliberately
       * unchanged at 80 — this is a move, not a resize. */
      /* top 388, NOT the authored 387: TRIP BLOCKS beside it is patched to 388, and the rod
       * card's own selfTest requires the bottom row to be LEVEL. Taking ROD AUTO's slot
       * means taking the row it was levelled into. */
      /* ACCUMULATOR N2 PRESSURE UNIT (#818). The authored tile said `psig` over
       * dP(accumulator_pressure_mpa) = 4.585 MPa, which is ABSOLUTE (pwr2 carries absolute
       * pressures throughout) — a 14.7 psi mislabel. `psi` is this board's convention for an
       * absolute pressure on every other tile, and the manual calls the same figure "665 psia
       * (4.58 MPa) cover gas" (04). Unit only; the number is unchanged. */
      imrppyp0wfo: { props: { unit: 'psi',
        name: 'accumulator panel n2 pressure indication  ·  sim: true_state.accumulator_pressure_mpa →psi (absolute, the board convention)' } },
      /* THE NIS CARD RE-LAID OUT WITHOUT ITS TWO BUTTONS (#598 items 7/9/10; owner, 2026-09-05:
       * "adjust the indications in the NUC INSTR card to get rid of the gap where the 1/m plot
       * and the source range on/off buttons used to be. make it look nice.").
       *
       * WHAT WAS THERE. The card is 530,190 255x225 and its content band runs y 220..410. As
       * authored: row 1 (Δ TEMP AVG / STARTUP RATE) 220..265, row 2 (SOURCE RANGE / INTER
       * RANGE) 270..315 — SOURCE RANGE 70 tall to hold SR DET at (550,315), 1/M PLOT floating at
       * (680,317) — then a 30 px gutter to row 3 (rod positions) at 345..410. With both buttons
       * gone (#598) the gutters read 5 / 30 / 5 and the middle one was the hole.
       *
       * THE CARD DOES NOT SHRINK: the PERIOD card (bdReactivityCard, removed 2026-12-09) sat flush
       * under its bottom edge at y 415, so taking 25 px off the card moves the hole, not fills
       * it. The three rows redistribute over the SAME 190 px band instead: 55 / 55 / 70 with
       * 5 px gutters (220..275, 280..335, 340..410). Rows 1 and 2 hold the same shape (one
       * caption + one value) and get the same height; row 3 carries a two-line caption and gets
       * the extra 15. Inside each box the content is centred: caption top = box top + 5, value
       * 20 below it (the authored pitch), which puts the 24 px value 6 px off the box bottom.
       * Row 3: captions at +7/+22 (the authored 15 px pitch), value at +37, 8 px off the bottom.
       *
       * TWO AUTHORING SLIPS FIXED WHILE EVERY ITEM IS BEING PLACED ANYWAY. Row 1's values were
       * NOT level (Δ TEMP AVG at 240, STARTUP RATE at 235), and the Δ TEMP AVG caption was the
       * one 16 px caption on a card of 14s (it is the only reason that caption measured 110 px
       * against 117 for a 12-letter neighbour). Captions are 14 px mono, ~9.75 px/char, and are
       * placed so each is centred in its 120 px box (a 12-letter caption spans 117 and gets 1.5
       * px a side; 11 letters, 6.5; POSITION, 20). The rAnchor value right edges are unchanged
       * except Δ TEMP AVG, 620 → 615, so a two-digit value centres like its neighbours.
       *
       * Patched here, not in the builder, because pwr_board_data.js is REGENERATED. The rhythm
       * is pinned by the `NIS card rows` selfTest check, which reads these same items. */
      // row 1 — 220..275
      imrsho1qu6t: { props: { text: 'Δ TEMP AVG' } },   // "d TEMP AVG" lost its Δ (#235)
      // fontSize 13 (#713 pass 3): measured `over === 1` under Linux DejaVu Sans, right at
      // the caption-sweep's 1px tolerance — see the note above the CONDENSATE/RCP FLOW pair.
      // row 2 — 280..335
      // row 3 — 340..410
      // T-HOT / T-COLD readouts (owner 2026-12-15, note 8: "partially obscured by the reactor vessel. They just
      // need to be moved a few pixles"): right-anchored at 745 the 3-digit value's left edge sat 2 px under the
      // vessel's nozzle flange. +13 px clears it by 5 px under Verdana and keeps 8 px from the surge line (x 768). The range
      // is 0-400 C (32-752 F), so three digits is the widest value.
      imrr4fnxhlc: { props: { left: 758 } },
      imrr4g29a7c: { props: { left: 758 } },
      // (TRIP BLOCKS carried a top/height patch here until the 2026-07-28t re-export —
      // the builder now authors it at 425/30, so the patch was pinning what the diagram
      // already says. Dropped rather than kept: a patch that agrees with the doc is a
      // silent trap the day the doc changes.)
      // STEAM DUMP card: at ≥1000 psi the right-anchored SG PRESS value grew left
      // into its caption ("SG PRESS1194 psi", #235 comment / #237). Move the value
      // anchor to the panel edge (matching its 1845-1855 siblings) and the caption
      // 5 px left for ~15 px of clearance at 4 digits.
      // RCP suction/discharge swap, item half (#236): the loop physically enters this
      // pump from the letdown tee on its RIGHT and leaves toward the charging tee on its
      // LEFT, but the nozzles were authored suction-left/discharge-right — water entered
      // at the discharge. Swapping the angles puts suction on the right and discharge on
      // the left at the SAME positions, and the discharge nozzle art now faces the way
      // the water actually goes.
      /* THE PUMPS STAND BESIDE THEIR DISCHARGE LINE (owner, 2026-12-22: "adjust them so that the outlet comes out tangently
       * from the casing of the pump like they do in a real centrifugal pump"). The suction runs to the shaft and the outlet
       * leaves `e` px to one side of it (comp_pump.js GEOM: 12 small, 18 medium, 15 large), so of the two pipes at a pump one
       * keeps its line and the other moves with the shaft. Every run stays straight; the centres below are whole px.
       *   RCP         shaft (970,590)  outlet off the TOP edge, left, on the cold leg's line (y 575). A mirror pump. The run from
       *               the steam generator is 15 px lower, as the crossover leg of a real loop is; 15 is what clears the ECCS panel (y 600).
       *   charging    shaft (882,620)  outlet off the LEFT edge, up, under its tee (x 870)
       *   ECCS        shaft (787,620)  outlet off the LEFT edge, up, under its cross (x 775)
       *   feed        shaft (1245,475) outlet off the TOP edge, left (y 457); the suction comes in at the bottom, so a mirror pump
       *   condensate  shaft (1315,475) outlet off the LEFT edge, down (x 1297). A mirror pump: the right edge meets the ATMOS DUMP card. */
      imrobpq4a70: { props: { suctionAngle: 0, dischargeAngle: 180, mirror: true, left: 930, top: 564, width: 80, height: 52 } },
      imrqp87ueqb: { props: { left: 862, top: 598, width: 40, height: 44 } },
      imrobnzlha1: { props: { left: 767, top: 598, width: 40, height: 44 } },
      imrobph7xrq: { props: { left: 1215, top: 445, width: 60, height: 60 } },
      imrqvzbd9hd: { props: { mirror: true, left: 1285, top: 445, width: 60, height: 60 } },
      ims2k3q7ehq: { props: { top: 575 } },                                     // the letdown tee, on the suction run
      ims3x01kvp4: { props: { left: 874, nudge: false } },                      // the tee under the charging pump (x 882)
      imrmsjta95r: { props: machine('Volume Control Tank', 'VOL CONTROL TANK'), ports: { ptmrqtdq8ikl: { off: 47 } } },                    // and the riser under that
      imrqrnclhn: { props: machine('Condensate Polisher', '', { beds: [60, 103] }), ports: { ptmrqteexd9e: { off: 91 }, ptmrqted2hiw: { off: 39 } } },   // the polisher's inlet, under the condensate pump's outlet
      // the RCP's card and its buttons, 10 px down with the pump
      imrsjyqoq6t: { props: { top: 555 } },
      imrsjy59pnu: { props: { top: 615 } },
      imrsjy1m9g: { props: { top: 615 } },
      imsgteavgid: { props: { top: 652 } },
      // SG FEED card title, shortened from 'STEAM GEN FEED' to free its top-right corner
      // for the feed controller status word (#214, bdFeedStatus in EXTRA_ITEMS). MEASURED:
      // the full title runs to x=1812 and the longest status word (ISOLATED, 73 px at
      // fontSize 15) starts at 1782 — a 30 px overlap. Owner's call, 2026-07-31: "you could
      // shorten STEAM GEN to SG and fit it in the corner just like steam dump." A patch
      // rather than a builder edit because pwr_board_data.js is REGENERATED — the same
      // change made in the builder is lost the next time anyone re-exports.
      imrqxsodu5j: { props: { title: 'SG FEED' } },
      // LETDOWN card, 150 -> 175 px tall, to carry the status word `bdLetdownStatus` adds in
      // its bottom band (#624 item 24). MEASURED: the card runs 1345-1435 x 605-755 and its
      // four buttons end at y 750; its sibling on the same panel, CHARGING (imrmslginf9), is
      // already 175 px (605-780), and the containing panel box (ims3l6k3mb0) runs to y 785, so
      // the new bottom matches the neighbour and stays inside the panel. Nothing — item or
      // pipe — occupies 1345-1435 x 755-780. A patch, not a builder edit: pwr_board_data.js is
      // REGENERATED, so the same change made in the builder is lost at the next re-export.
      // CHARGING card: AUTO / MANUAL / OFF and the demand group lifted (632 / 658 / 684, 24 px tall,
      // 2 px apart; demand 635 -> 711) so the SEAL INJ readout has the bottom band at LETDOWN's
      // status baseline (755). Was 635 / 665 / 695 at 25 px, demand at 725.
      // REACTOR/ROD CONTROL card title, shortened. A patch and not a builder edit for the
      // same reason as the SG FEED one above — pwr_board_data.js is REGENERATED.
      //
      // THE ORIGINAL REASON IS GONE and this comment is deliberately not left saying
      // otherwise: #306 shortened it to free the top-right corner for a rod controller
      // status word, and that word was removed 2026-08-03 as redundant (see the `rodStatus`
      // removal note). The corner is now empty. The short title is KEPT on the merit the
      // measurement already established — nothing is lost by dropping 'REACTOR/', since
      // everything on this card is a rod action, SCRAM included; it drops the banks. Keeping
      // it also avoids a re-measure: at the authored 'REACTOR/ROD CONTROL' the title renders
      // 161 px at fontSize 12 in a 195 px card, and any future corner item inherits that
      // 34 px problem the moment someone adds one.
      ims14ylw4az: { props: { title: 'ROD CONTROL' } },
      // The bottom of the rod card re-spaced *(OWNER, 2026-08-02: "Can you adjust the speed
      // buttons down so they have equal spacing above and below?", then "Shift the rod auto
      // and trip blocks down slightly to give equal spacing above and below them.")*.
      //
      // THE TWO ASKS INTERACT, which is why this is one patch and not two. Centring SLOW/MED/
      // FAST alone fixes its gaps at 5/5; centring ROD AUTO alone puts it at 427.5, which
      // re-opens the speed row's lower gap to 7.5 and un-centres what the first ask just
      // centred. Both are satisfied only by spacing the whole stack at once.
      //
      // MEASURED, as authored: INSERT ends at 395, the speed row was 395..415 (h 20), ROD AUTO
      // 425..455 (h 30), card bottom 465. So the speed row sat FLUSH against INSERT — 0 px
      // above, 10 below — and it STRADDLED the CONTROL/SHUTDOWN sub-boxes, whose bottom edge
      // is 400, half in and half out. ROD AUTO had 10 above and 10 below but the 10 above was
      // measured from a row that was itself in the wrong place.
      //
      // The band 395 → 465 is 70 px and holds 50 px of buttons, so the three gaps want 20/3 =
      // 6.67 px each. Integers cannot do that, so they are 7 / 6 / 7 — symmetric top and
      // bottom, one pixel tighter in the middle, which is the arrangement that reads level.
      //
      // RE-SOLVED 2026-08-05: the re-export moved the whole card up and shortened it, so the
      // band is now 356 → 425 — 69 px holding the same 50 px of buttons. The arithmetic is
      // the same shape and the answer is the same rhythm: 3g = 19, so 6 / 6 / 7. Only the
      // three tops move (402 → 362, 428 → 388); the reasoning above is unchanged, which is
      // why it is re-solved here rather than replaced.
      // SCRAM gives up the right of its row to the ROD MG trip (#903, EXTRA_ITEMS `bdRodMg`):
      // 335..451, a 5 px gap, ROD MG 456..520 — the card's own 5 px inset on the right. SCRAM's
      // armed caption is PRESS AGAIN (design review: PRESS AGAIN TO TRIP had zero margin).
      /* #964 (2026-12-19): THE ROD CARD'S UPPER STACK, RE-SOLVED TO OPEN A READOUT BAND. ΔREF (top 213, 15 px tall, 17 with
       * its box) sat over the SCRAM row (215..260): 83 % of it under the ROD MG button, and its HI/LO box ran onto SCRAM.
       * The title band cannot take it (the title ends x 441, the alarm box starts x 428). So the band 213..230 is the
       * readout's and SCRAM / ROD MG start at 232, giving up 7 px of height (45 -> 38, one line per caption); the bank
       * panels start at 275 (5 px under the row) and give up header slack (26 -> 20) and 3 px per button (30 -> 27, tops 297 / 329, so the panel title keeps clear of WITHDRAW).
       * INSERT still ends 356, so the speed row (362), the bottom row (388), the card bottom (425) and their 6/6/7 gaps
       * (the 2026-08-02 equal-spacing ask, pinned by pwr_board_selftest) are untouched. */
      imrqr8ecji6: { props: { fontSize: 15 } },   // 2026-12-19 CI 50530499141: 38 px / 16 px left the label's text box 0.6 px past the border at 1366x768 on CI's Linux font (Mac: 0.9-2.1 px inside)
      /* the SG PRESS reading nudged DOWN 2 px: its lit box touched the MAN / CLOSE buttons above it by 1.2 px (#964 critic) */
      imrr1gttt2l: { props: { left: 957 } },   // the STEAM tile, 8 px left of authored for the atmospheric dump's vent (2026-12-22)
      imsgt8to27x: { props: { height: 40, left: 957, width: 76 } },   // 24 px narrower on the right for the atmospheric dump's plume (2026-12-23). The STEAM tile's box, one reading since its temperature left (DOC_REMOVE)
      turbineGenerator: { props: { top: 203 } },   // 205 -> 203: the steam inlet meets the main steam line (y 230), no jog (gauntlet review 2026-12-22)
      steamGenerator: { props: { readingPlate: true } },   // the backing for the two readings inside it
      imsgt98wjjc: { props: { left: 1088, top: 279 } },   // inside the SG, over bdSgPress (owner, 2026-12-22); 4 px further apart than first drawn: CI's Linux font is taller, and the lit PRESS box met this line by 1.8 screen px (run 51177428016)
      // (ROD AUTO's `top: 388` rides on its colour entry above — same key, one object.)

      // ---- 2026-08-03, owner's board walk-round: three geometry corrections -----------
      //
      // 1. PRESSURIZER down 3 px, so the spray stub runs level *(OWNER, 2026-08-03: "the
      // top of the spray pipe is crooked going into the pressurizer. if you move the
      // pressurizer down a few pixles to make that pipe horizontal it would look
      // better.")*. MEASURED headless: `pressurizer/spray-in` scans at y=332 and the spray
      // run's first waypoint is authored at y=335, so the 17 px stub between them drops
      // 3 px — a 10° lean on the one segment the eye reads against the vessel top.
      //
      // The PRESSURIZER moves rather than the waypoint because its other three ports are
      // all on lines that stay plumb under a pure Y shift: surge and the PORV tap are
      // VERTICAL runs (the #231 plumb pins compare x, and x does not move), so they only
      // get 3 px longer. Verified by re-running board_check, not by arithmetic.

      // 2. CONDENSER left 2 px, so the drop into the condensate pump runs plumb *(OWNER,
      // 2026-08-03: "the line going into the condensate pump is not vertical. move the
      // condentate, feed pumps, and the polisher a few pixles to the right to make all
      // those pipes vertical.")*.
      //
      // MEASURED, and it is ONE pipe out of the three, not three: at the authored
      // positions `condenser/condensate-out` scans at x=1527 against a condensate-pump
      // suction at 1525, while pump-discharge↔polisher (both 1525) and
      // polisher↔feed-pump-suction (both 1455) were ALREADY plumb. So moving the three
      // tiles right would have straightened one drop and bent two that were fine.
      //
      // AND THE PUMPS CANNOT BE THE THING THAT MOVES (until 2026-12-22, when `Pump` left the list). `Pump` was in NUDGE_KINDS
      // (pwr_board.js), so its flange faces are snapped onto the doc grid (5 px) — every
      // pump port lands on a multiple of 5, which 1527 is not. Measured on the attempt:
      // condensate pump left 1480→1482 moved its suction 1525→1530, a 5 px jump, not 2.
      // The condenser is NOT a nudged kind, so it is the tile that can land on 1525.
      //
      // Collateral, checked: `bypass-in` takes a horizontal run from the steam-dump valve
      // (just shorter), and both CW lines run horizontally to the cooling tower on the
      // right (just longer). Only `steam-in` is on a vertical leg, and its waypoint is
      // already pinned in DOC_PATCHES.pipes above — moved with it.

      // 3. NIS CARD TITLE shortened, to stop bdDtMargin printing on top of it *(OWNER,
      // 2026-08-03: "The OP(delta)T indication is on top of the 'NUCLEAR INSTRUMENTATION'
      // text.")*. Same trade, and the same reason, as the SG FEED and ROD CONTROL titles
      // above: an rAnchor status word in a card corner needs the corner.
      //
      // MEASURED, and the #311 comment that placed the readout had this wrong by 84 px —
      // it recorded the title as ending "near x=905" (authored) when it runs to x≈989, i.e.
      // essentially the full 255 px card. The readout's authored left is 927, so it landed
      // 62 px INSIDE the title and the overlap was 58.8 rendered px.
      //
      // WHY NOTHING CAUGHT IT: board_check's overlap pin skips `box` and `component` kinds
      // (a readout deliberately sits inside its card), and a card title is not an item — it
      // is rendered as a `.bd-box-title` child OF the box. So the one element it could
      // collide with was the one element the ruler was told to ignore. board_check now pins
      // the TITLE rect specifically.
      //
      // 'NUC INSTR (NIS)' and not something longer, sized against the WIDEST value rather
      // than the current one: 'OPΔT 8.3' renders 59.8 px but the field is
      // `bindName + ' ' + margin.toFixed(1)` over a [-500, 1500] instrument, so 11
      // characters ('OTΔT -125.4') is the bound — 74.7 px, left edge 859.8. Measured ends:
      // 'NUCLEAR INSTRUMENTATION' 887.1 (still overlaps), 'NUCLEAR INSTR (NIS)' 856.1
      // (3.7 px — one retune of the readout from clearing), 'NUC INSTR (NIS)' 825.1.
      // 'NUC INSTR (NIS)' -> 'NUC INSTR' (2026-12-18, critic round 3): an alarm's HI/LO tag widens the margin
      // readout leftward and at 1920x1080 it ran 11 px over the title's "(NIS)". The full name stays in the hover
      // card (pwr_board_inspect.js: 'Nuclear Instrumentation System (NIS)').
      ims175lciah: { props: { title: 'NUC INSTR' } },

      // ---- 2026-08-05: two alignment nudges RE-DERIVED against the re-exported doc -------
      // Both of these were authored here as ABSOLUTE tops/lefts, and that is what made them
      // dangerous: the owner moved both tiles in the re-export, so the absolute values stopped
      // being small corrections and became large displacements *(OWNER, 2026-08-05: "The
      // condenser is shifted to the right. the pressurizer is shifted down.")* — 208 px and
      // 43 px respectively. The fix is not to delete them: each still corrects a real 2-3 px
      // lean that the re-export did not touch. They are re-derived from the NEW authored
      // position, and written as authored + delta so the next re-export makes the arithmetic
      // visible instead of silently re-displacing the tile.
      //
      // PRESSURIZER +3. `pressurizer/spray-in` sits 3 px above the spray run's first
      // waypoint (MEASURED: port y 292, waypoint y 295), so the 17 px stub leans about 10°
      // — the one segment the eye reads flat against the vessel top. Authored top 190 + 3.
      // Nudging the vessel rather than the waypoint keeps the surge, relief and PORV-tap
      // runs (all pinned plumb against this same tile) moving as one body.
      pressurizer: { props: { top: 193, reliefDx: PZR_RELIEF_DX } },   // reliefDx: the two relief nozzles (see SAFETY_MARK_L)
      // CONDENSER -2. `condenser/condensate-out` sits 2 px right of the condensate pump's
      // suction (MEASURED: outlet x 1317, suction 1315), and `Pump` was in NUDGE_KINDS (until 2026-12-22) so the
      // pump's flange snaps to the 5 px doc grid and can never meet it halfway. Authored
      // left 1195 - 2. The turbine-exhaust riser waypoint above rides on this number.
      condenser: { props: { left: 1193 } },
      /* ---- LAYOUT PASS 2026-12-22 (owner: "a review of the layout of the diagram might be beneficial, even if we just make some
       * slight tweaks a few pixels here in there"). Every number MEASURED in the page with getBoundingClientRect, canvas px. ----
       * ACCUMULATORS: the title ended 0.6 px from its "100 %" (title 561-679.6, reading from 680.2). Title 13 -> 12 px like the other
       * cards; card 15 px wider to the LEFT (550 -> 535: the reactor vessel's and the NUC INSTR tiles' left edge, 10 px off the PZR card,
       * the same gap as to ECCS on its right). The pipe port keeps x 700 (off 150 -> 165); the pressure reading follows the edge. */
      imrppx5n1ay: { props: machine('Accumulator', 'ACCUMULATORS'), ports: { ptmrqtduj11d: { off: 185 } } },   // under its own valve (x 720)
      /* AUX FEED WATER status word, off the title row (it sat 0.3 px from the title's last letter) into the empty third button slot,
       * level with STOP and AUTO. All four words are 7 letters (STANDBY / RUNNING / HOLDING / SECURED). */
      ims31ngjkf8: { props: { left: 1026 } },   // STEAM flow, 4 px right of its place in the tile: "1000" began 1.7 px inside the box, left of its own STEAM caption
      reactorVessel: { props: { top: 374 } },   // 375 - 1: hot-out 536 and cold-in 576 each sat 1 px under their tees (535, 575)
      ims2k81zwi8: { props: machine('AFW Pumps', 'AFW'), ports: { ptmrqtdx1sos: { off: 48 } } },
      ims3vqox0fc: { props: machine('Refueling Water Tank', 'ECCS TANK'), ports: { ptms3x17rrim: { off: 52 } /* under the ECCS pump's shaft */, ptms3x1d13ra: { off: 8 } } }   // 10 -> 8: the 36 px run to the charging tee (y 663) fell 2 px
    }
  };
  /* WHERE EVERYTHING ON A CARD SITS (owner, 2026-12-22, the card mock-ups). ONE table, applied after DOC_PATCHES, and it
   * WINS: a left / top / width / height / fontSize authored above for an id listed here is history. Absolute and idempotent.
   * The cards keep their outer rectangles (the diagram's pipes end on them); inside, keys share one column grid, captions
   * are 13 px, and readings are 15 px, right-aligned with the unit in a fixed slot so digits line up down a card.
   *   card(x, y, w, h, loop)         loop P primary / S steam and feed / C cooling water: the tint (pwr_board.css .bd-loop-*);
   *                                  notch [w, h] = its lower right corner cut away (pwr_board.js notchCard)
   *   cell(x, y, w, h, loop)         a column or square inside a card: a rule, no box of its own
   *   key(x, y, w, h, fontSize)      a button
   *   cap(x, y, 'c')                 a caption; 'c' = x is its middle
   *   read(x, y, anchor, fontSize)   a reading; anchor 'r' right edge, 'l' left edge, 'c' middle
   *   box(x, y, w)                   a number box; labelAt = where its range line goes, from the box's corner
   * BORON STATUS is on the BORON card and SEAL INJ on the flows card (owner 2026-12-22, the two approved moves). */
  function mix(o, x) { for (var k in (x || {})) o[k] = x[k]; return o; }
  function card(x, y, w, h, loop) { return { left: x, top: y, width: w, height: h, loop: loop, surface: 'card', fontSize: 12 }; }
  function cell(x, y, w, h, loop) { return { left: x, top: y, width: w, height: h, loop: loop, surface: 'cell', fontSize: 12 }; }
  function key(x, y, w, h, fs) { return mix({ left: x, top: y, width: w, height: h }, fs ? { fontSize: fs } : null); }
  function scram(x, y, w, h) { return { left: x, top: y, width: w, height: h }; }
  function cap(x, y, anchor) { return { left: x, top: y, fontSize: 13, cardCap: true, anchor: anchor || 'l' }; }
  function small(x, y, fs) { return mix(cap(x, y), { fontSize: fs || 12 }); }   // a caption on a machine
  function read(x, y, anchor, fs, more) { return mix({ left: x, top: y - 2, fontSize: fs, unitSize: fs >= 17 ? 11 : 10, cardRead: true, anchor: anchor }, more); }
  function box(x, y, w, more) { return mix({ left: x, top: y, width: w, fontSize: 14, unitSize: 11, boxH: 30 }, more); }
  function plant(x, y, w, h, loop) { return { left: x, top: y, width: w, height: h, loop: loop }; }   // a machine's tile: no card surface
  var CARD_LAYOUT = {
    // ROD CONTROL
    ims14ylw4az: card(330, 190, 195, 235, 'P'),
    imrqr8ecji6: scram(340, 214, 108, 44),
    bdRodMg: scram(453, 214, 62, 44),
    imrpk3wvydp: cell(335, 267, 90, 84, 'P'),
    imrpny66npx: cell(430, 267, 90, 84, 'P'),
    imrpk6qzjq8: key(340, 289, 80, 28),
    imrpk79mwng: key(340, 321, 80, 28),
    imrpnyaxsb3: key(435, 289, 80, 28),
    imrpnyf37ju: key(435, 321, 80, 28),
    imrpk8169ds: key(340, 356, 55, 22),
    imrpk8grvcz: key(400, 356, 55, 22),
    imrpk8kjsjs: key(460, 356, 55, 22),
    bdOneOverM: key(340, 385, 85, 33),
    imrsk4xz2dm: key(430, 385, 85, 33),
    bdTrefLbl: cap(672, 420),
    bdTrefDev: read(672, 439, 'l', 14),
    // BORON
    imrmtlyf64y: card(330, 430, 195, 115, 'P'),
    imrqp6avzkw: key(340, 456, 55, 28),
    imrpq29jo7t: box(405, 455, 110, { labelAt: [110,-18,'r'] }),
    /* the status word has a line of its own (2026-12-23): beside its caption "DILUTING 749→" ran 15 to 28 px into BORON STATUS */
    ims2jv3wydh: cap(340, 490),
    ims2jva1ff5: read(515, 489, 'r', 15, { unitSlot: 22 }),
    ims3wxqn8e2: cap(340, 508),
    ims3wy5oym4: read(515, 524, 'r', 12, { unitSize: 9 }),
    // PRESSURIZER (PZR)
    ims1518jad4: card(330, 550, 195, 235, 'P'),
    imro8ymb0jw: cell(335, 575, 90, 170, 'P'),
    imro94kec8b: cell(430, 575, 90, 170, 'P'),
    imro8zestdm: key(340, 600, 80, 25),
    imro900yzeq: key(340, 630, 80, 25),
    imro901sddd: key(340, 660, 80, 25),
    imro929i738: box(340, 706, 80, { labelAt: [80,-16,'r'], labelSize: 12 }),
    imro969lnex: key(435, 600, 80, 25),
    imro96ei9hd: key(435, 630, 80, 25),
    imro96h8lip: key(435, 660, 80, 25),
    imro96mj15p: box(435, 706, 80, { labelAt: [80,-16,'r'], labelSize: 12 }),
    ims152h29ju: cap(340, 750),
    imsgtgacdhu: cap(340, 765),
    imrsg8b7b9o: box(415, 749, 100),
    // NUC INSTR
    ims175lciah: card(530, 190, 255, 218, 'P'),   // 7 px short of the row beside it, clear of the rod drives (owner, 2026-12-23)
    bdDtMargin: read(775, 196, 'r', 12, { unitSize: 9 }),
    ims175ay22g: cell(535, 220, 120, 55, 'P'),
    ims175yp3k8: cell(660, 220, 120, 55, 'P'),
    ims176nions: cell(535, 280, 120, 55, 'P'),
    ims176t4e8s: cell(660, 280, 120, 55, 'P'),
    ims2hvqbvee: cell(535, 340, 120, 63, 'P'),
    ims2hvv0wgo: cell(660, 340, 120, 63, 'P'),
    imrsho1qu6t: cap(595, 227, 'c'),
    imro6qpci2d: read(595, 246, 'c', 17, { unitSize: 11 }),
    imrshos9w20: cap(720, 227, 'c'),
    imro6qsncb9: read(720, 246, 'c', 17, { unitSize: 11 }),
    imrshofh36b: cap(595, 287, 'c'),
    imro6qutiht: read(595, 306, 'c', 17, { unitSize: 11 }),
    imrshosegml: cap(720, 287, 'c'),
    imro6rctcgm: read(720, 306, 'c', 17, { unitSize: 11 }),
    ims15i4eyhf: cap(595, 347, 'c'),
    ims2hnpzc1t: cap(595, 362, 'c'),
    imrpk4pjcpd: read(595, 381, 'c', 17, { unitSize: 11 }),
    ims15i60dd8: cap(720, 347, 'c'),
    ims2hnyt0jk: cap(720, 362, 'c'),
    imrpnzfsfcx: read(720, 381, 'c', 17, { unitSize: 11 }),
    // ACCUMULATORS
    imrppx5n1ay: plant(535, 716, 192, 69, 'P'),
    imrppyp0wfo: read(544, 754, 'l', 14),
    imrpq0n2ujv: read(661, 754, 'r', 14),
    imrppztrng1: read(661, 771, 'r', 12, { unitSize: 9 }),
    // ECCS
    ims3vqox0fc: plant(735, 655, 90, 130, 'P'),
    ims3w19984s: small(741, 698),
    ims3w1cb6jc: read(804, 710, 'r', 14, { unitSlot: 20, unit: 'gpm' }),
    ims3w1hf6n: small(741, 726),
    ims3w1lj7n6: read(804, 738, 'r', 14, { unitSlot: 20 }),
    ims3w5t6q2u: small(741, 754),
    ims3w61jjbi: read(804, 767, 'r', 12, { unitSize: 9 }),
    // imrmsjta95r
    imrmsjta95r: plant(835, 680, 205, 105, 'P'),
    // rows 16 to 17.5 px apart and 12 px digits: the CHARGING HIGH alarm draws a box round its reading, with HI in front
    imsgti5l6ib: small(893, 711, 11),
    imsgti1p0rm: read(1014, 711, 'r', 12, { unitSlot: 18 }),
    imsgti5glbn: small(893, 728.5, 11),
    imsgti0gnpf: read(1014, 728.5, 'r', 12, { unitSlot: 18 }),
    bdSealInjectionLabel: small(893, 742.5, 11),
    bdSealInjection: read(1014, 742.5, 'r', 12, { unitSlot: 18 }),
    /* RHR / ECCS / CHARGING / LETDOWN, L-shaped: the corner under CHARGING and LETDOWN is CONTAINMENT's. The charging demand box
     * stood in that corner (it shows in MANUAL only), so it takes COOLDOWN RATE's place under ECCS, and COOLDOWN RATE, an RHR
     * reading, takes RHR's empty third row. */
    ims3l6k3mb0: mix(card(1055, 600, 385, 185, 'P'), { notch: [186, 63] }),
    bdCtmtCard: card(1263, 731, 177, 54, 'P'),
    bdCtmtLbl: cap(1274, 762),
    bdCtmtPress: read(1437, 762, 'r', 13, { unitSlot: 24 }),
    ims3xf18pk8: cell(1060, 605, 90, 175, 'P'),
    ims3wg27iif: key(1065, 632, 80, 25),
    ims3xfeye1q: key(1065, 662, 80, 25),
    ims3xtrobbq: cap(1065, 728),
    ims3xu86zm5: box(1065, 744, 80),
    imrzpfd4qox: cell(1155, 605, 90, 117, 'P'),
    imrle1mc0lk: key(1160, 632, 80, 25),
    imrldymb837: key(1160, 662, 80, 25),
    imrldz0wqds: key(1160, 692, 80, 25),
    bdRhrCooldownRate: { left: 1060, top: 689, width: 92, labelSize: 10, fontSize: 12, unitSize: 9, cardRead: true },
    imrmslginf9: cell(1250, 605, 90, 117, 'P'),
    imrmtg3r8ez: key(1255, 632, 80, 25),
    imrprbi6ui1: key(1255, 662, 80, 25),
    imrqn630s3b: key(1255, 692, 80, 25),
    imrpq48hn3t: box(1160, 744, 80, { labelAt: [80,-15,'r'], labelSize: 10, fontSize: 13, unitSize: 9 }),
    imrmslvu2c0: cell(1345, 605, 90, 117, 'P'),
    imrmtimyxef: key(1350, 632, 80, 25),
    imrmtin8wm3: key(1350, 662, 80, 25),
    bdLetdownStatus: read(1430, 695, 'r', 12, { unitSize: 9 }),
    // TURBINE-GENERATOR
    imro8k5pzem: card(1455, 190, 195, 170, 'S'),
    imrppvnburd: cap(1465, 221),
    imro8rmka2y: box(1517, 214, 123),
    bdLoadRateLbl: cap(1465, 253),
    bdLoadRate: box(1517, 246, 123),
    imro8ktzs3u: key(1465, 284, 55, 25),
    imro8lddxi: key(1525, 284, 55, 25),
    imro8len0oi: key(1585, 284, 55, 25, 11),
    imrppilyy52: cap(1465, 317),
    imrppeh5hkb: read(1640, 316, 'r', 15, { unitSlot: 26 }),
    imrppim9gdg: cap(1465, 338),
    imrppej8ulo: read(1640, 337, 'r', 15, { unitSlot: 26 }),
    // STEAM DUMP
    imrop5ouw7h: card(1455, 365, 195, 135, 'S'),
    imrppq5r7kw: read(1640, 371, 'r', 12, { unitSize: 9 }),
    imrppqg6mcc: key(1465, 392, 55, 25),
    imrppquqg16: key(1525, 392, 55, 25),
    imrppqxggbj: key(1585, 392, 55, 25),
    ims3wu2kxnl: cap(1465, 425),
    imrr1gwi93j: read(1640, 421, 'r', 15, { unitSlot: 26 }),
    ims3wm9sud7: cap(1465, 462),
    ims3wmlmmg0: cap(1465, 477),
    ims31tq7mgc: box(1537, 463, 103, { labelAt: [103,-17,'r'], labelSize: 14 }),
    // SG FEED
    imrqxsodu5j: card(1455, 505, 195, 140, 'S'),
    ims89lnqmip: read(1640, 511, 'r', 12, { unitSize: 9 }),
    imrsgjmrjfg: key(1465, 532, 55, 25),
    imrsgjuh7l0: key(1525, 532, 55, 25),
    imrsgjwq1q0: key(1585, 532, 55, 25),
    bdMfwRestore: key(1465, 565, 66, 26, 11),
    imro8xhy2me: box(1537, 563, 103),
    ims3wlt33dv: cap(1465, 601),
    ims3wm0d0bu: read(1640, 600, 'r', 15, { unitSlot: 26 }),
    ims3wv8ph9p: cap(1465, 622),
    imrsgkz4lq0: read(1640, 621, 'r', 15, { unitSlot: 26 }),
    // AUX FEED WATER
    imrmssto6d: card(1455, 650, 195, 60, 'S'),
    imrmssoa137: key(1465, 677, 55, 25),
    imrmssr9ihq: key(1525, 677, 55, 25, 12),
    ims3xw3vue6: read(1640, 681, 'r', 12, { unitSize: 9 }),
    // CONDENSER COOLING
    ims3v3lpw5v: card(1455, 715, 195, 70, 'C'),
    ims3xoryten: cap(1465, 737),
    ims3xp168iy: read(1463, 757, 'l', 15),
    bdWaterTempLbl: cap(1550, 737),
    ims3v42jghn: box(1550, 753, 90, { boxH: 28 }),
    // ATMOS DUMP
    imsgt1ebv1d: card(1346, 434, 100, 155, 'S'),
    bdAdvAuto: key(1352, 458, 41, 22),
    bdAdvClose: key(1396, 458, 44, 22),
    bdAdvSp: box(1352, 503, 88, { labelAt: [0,-18,'cap'] }),
    bdAdvMan: key(1352, 543, 36, 22),
    bdAdvPct: read(1441, 545, 'r', 15, { unitSlot: 8 }),
    // AFW: "1204 psi" printed over DISCG, so the panel is 10 px wider to the left and the readings are 13 px
    ims2k81zwi8: plant(1092, 485, 110, 106, 'S'),
    imrmsti6p7h: small(1099, 554, 11),
    imrmstovyli: read(1199, 554, 'r', 13, { unitSlot: 19, unit: 'gpm' }),
    imrmstve93r: small(1099, 572, 11),
    imrmsu1bl4r: read(1199, 572, 'r', 13, { unitSlot: 19 }),
    // on the diagram, not re-laid out: the tint only
    imrsjyqoq6t: { loop: 'P', surface: 'card' },
    imrqrnclhn: plant(1206, 510, 138, 87, 'S'),
    // three lines under the vessels; side by side the two words ran together and reached the ATMOS DUMP card
    imrqrnzbm6h: mix(small(1275, 564, 11), { anchor: 'c' }), imrqro8k68f: mix(small(1275, 575, 11), { anchor: 'c' }), imrqrouhrdr: read(1278, 587, 'c', 11),
    imsgt8to27x: { loop: 'S', surface: 'card' }
  };
  /* THIN LINES FROM A READING TO ITS PART (owner, 2026-12-24: "it would be beneficial to add leaders like you just did for the spray
   * and water to most other indications"). [reading, the item or pipe the line ends on, its data-role there ('' = anywhere), points]:
   * canvas px, the last point on the part. pwr_board.js draws them once; verify_board_leaders.js holds every row to the drawing.
   * WITHOUT A LINE, on purpose: a reading inside its part or on its part's card (vessel, tanks, polisher, AFW, RCP); the DUMP and ADV
   * tags, named, with no room for a line at 100 %; turbine speed, which stands on the generator; the PORV and SAFETY words (the OPEN button is
   * between); ΔREF, which is calculated. */
  var LEADERS = [
    ['imsgt6qmdgx', 'pressurizer', 'pzr-nozzle', [[881, 331], [859, 331], [848, 300]]],
    ['ims5gq44zgr', 'pressurizer', 'pzr-water', [[881, 401], [859, 401]]],
    ['ims5gprvl7n', 'pressurizer', 'pzr-rod', [[881, 466], [863, 466]]],
    ['imrsgch20pv', 'pms3tdwi5n9', '', [[949, 244], [902, 244]]],            // the tailpipe
    ['bdPrtPress', 'imrsi2svtgn', '', [[925, 301], [925, 281]]],             // the relief tank
    ['imrr4fnxhlc', 'pms2ktktnan', '', [[760, 516], [770, 516], [770, 534]]],   // hot leg
    ['imrr4g29a7c', 'ims3yt5oyp8', '', [[760, 556], [770, 556], [770, 573]]],   // cold leg (its ECCS tee)
    ['ims31ngjkf8', 'pmsgu7y5cn4', '', [[1035, 230], [1048, 230]]],   // steam line; low on the tile, under the atmospheric dump's plume
    ['imsgupfprkp', 'pmrr499yfkb', '', [[1278, 213], [1278, 228]]],          // steam into the turbine
    ['imrqzuhzre3', 'condenser', '', [[1306, 321], [1306, 337]]]
  ];
  /* the driver's own tiles join the document after docPatches ran, so they take their places here */
  EXTRA_ITEMS.forEach(function (it) { if (CARD_LAYOUT[it.id]) mix(it, CARD_LAYOUT[it.id]); });
  function applyDocPatches(doc) {
    if (!doc) return;
    if (doc.items) {
      doc.items = doc.items.filter(function (it) { return !DOC_REMOVE[it.id]; });
    }
    if (doc.pipes) doc.pipes = doc.pipes.filter(function (p) { return !DOC_REMOVE[p.id]; });
    function setProps(target, props) {
      for (var k in props) {
        if (!Object.prototype.hasOwnProperty.call(props, k)) continue;
        if (props[k] === null) delete target[k];
        else target[k] = props[k];
      }
    }
    (doc.pipes || []).forEach(function (p) {
      var patch = DOC_PATCHES.pipes[p.id];
      if (!patch) return;
      if (patch.waypoints) p.waypoints = patch.waypoints.map(function (q) { return [q[0], q[1]]; });
      if (patch.props) setProps(p, patch.props);
    });
    (doc.items || []).forEach(function (it) {
      var patch = DOC_PATCHES.items[it.id];
      if (patch && patch.props) setProps(it, patch.props);
      if (CARD_LAYOUT[it.id]) setProps(it, CARD_LAYOUT[it.id]);
      if (!patch || !patch.ports) return;
      (it.ports || []).forEach(function (pt) {
        var pp = patch.ports[pt.id];
        if (pp && pp.off != null) pt.off = pp.off;
      });
    });
  }

  // ---- latched full-travel rod drive (the shutdown bank) ----------------------------
  // Press once → the bank drives to that limit on its own; press again → it stops where it
  // is. `latchedRod` is the UI's memory of "I asked for this and it has not finished yet",
  // which is what the yellow light reports. It is deliberately NOT plant state: the engine
  // owns the motion, and clearLatchIfDone() below retires the latch as soon as the plant
  // says the travel is over — including a scram, which drives the bank in without the
  // operator asking and must not leave a stale light on the WITHDRAW button.
  var latchedRod = null;   // { group, direction } | null
  function rodAtLimit(s, group, direction) {
    var g = rodGroup(s, group);
    if (!g) return false;
    var pct = g.position_pct;
    if (pct == null) return false;
    /* THE END OF TRAVEL, NOT NEAR IT. The latch's `rod_stop` cut the drive at the old 99.9 %, step 626.4 of 627: the shutdown bank
     * parked at 626 and startup step 1 ("reads 627 of 627") could not be met after the heatup (layman pass 2026-12-22, S-1).
     * The engine clamps to the target exactly, so the end is reached. */
    return direction > 0 ? pct >= 100 - 1e-6 : pct <= 1e-6;
  }
  function simT(s) { return (s && s.metadata && s.metadata.sim_time) || 0; }
  var latchT = null;   // when the latch last changed by a press: the snapshot of that moment still shows the rods as they were
  function toggleLatchRod(group, direction) {
    latchT = simT(snapNow());
    var wasSame = !!(latchedRod && latchedRod.group === group && latchedRod.direction === direction);
    if (latchedRod && latchedRod.group === group) {
      cmd({ action: 'rod_stop', group_id: group });
      latchedRod = null;
      if (wasSame) return;              // second press on the SAME button = stop here
    }
    latchedRod = { group: group, direction: direction };
    cmd({ action: 'rod_start', group_id: group, direction: direction, speed: rodSpeed });
  }
  function latchActive(group, direction) {
    return !!(latchedRod && latchedRod.group === group && latchedRod.direction === direction);
  }
  function clearLatchIfDone(s) {
    /* A LIT KEY IS TRUE (gauntlet, 1.12.0-rc7: INSERT pressed, then a new plant from the menu: 627 and still, INSERT lit). The light follows the plant: it goes when the rods do not move that way any more (a new plant, a Rewind, a loaded game),
     * and comes when they move without a press on this page */
    var t = simT(s), g = rodGroup(s, latchedRod ? latchedRod.group : 'shutdown_rods'), dir = g && g.moving ? g.direction || 0 : 0;
    if (g && (latchT == null || t < latchT - 1e-6 || t > latchT + 1)) {
      if (latchedRod && dir !== latchedRod.direction && !rodAtLimit(s, latchedRod.group, latchedRod.direction)) latchedRod = null;
      if (!latchedRod && dir && g.id === 'shutdown_rods') latchedRod = { group: g.id, direction: dir };
    }
    if (!latchedRod) return;
    var done = rodAtLimit(s, latchedRod.group, latchedRod.direction) || !!IN(s).rps_scrammed;
    if (!done) return;
    cmd({ action: 'rod_stop', group_id: latchedRod.group });
    latchedRod = null;
  }

  // The momentary WITHDRAW/INSERT button for a rod group + direction (for keyboard drive).
  function rodButtonId(group, direction) {
    for (var id in BUTTONS) {
      var b = BUTTONS[id];
      if (b && b.hold && b.hold.group === group && b.hold.direction === direction) return id;
    }
    return null;
  }

  /* ---- "YOUR PRESS DID NOTHING": the refused rod press (#752) --------------------------------
   * *(OWNER, 2026-09-14: "what if we have the rod insert/withdraw buttons flash red a few times
   * if to indicate no more rod travel when the rod reaches the end or is at the end of travel and
   * the user hits the button??")*
   *
   * THERE IS NO REFUSAL TO OBSERVE, SO THE TRIGGER IS READ OFF THE PUBLISHED GROUP. Measured
   * 2026-09-14 against pwr2_shell: at 627/627 `rod_nudge` returns a normal snapshot, throws
   * nothing, and moves 0.0000 steps; same at 0/627 on the insert end. The engine clamps in
   * silence (`pwr2_engine.js` case 'rod_target': `Math.max(0, Math.min(BANK(), +value))`), and
   * nothing downstream of that ever learns the command was a no-op. So this is an inference from
   * live plant state - and it types NO bank size: a hard-coded 627 is how the retired engine's
   * 912 survived for months (#746), which is why `bankFullScale` exists further up this file.
   *
   * position_pct, NOT `steps`. `steps` is `Math.round(e.rodSteps)` at the shell boundary, so it
   * reads 627 with up to half a step of travel still available and would cross out a press that
   * DID move the bank. `position_pct` is `100 * e.rodSteps / bankSteps()`, unrounded.
   *
   * EXACT BOUNDS, NOT `rodAtLimit`'s 99.9/0.1. That test asks "close enough to drop the shutdown
   * bank's latch" and is right to be loose about it. This one asks "would this press have moved
   * anything at all", where 0.1 % is 0.63 steps of real travel - a flash there is a lie about a
   * press that worked.
   *
   * IT NEVER SUPPRESSES THE COMMAND. The cue is added and the press goes down exactly as before.
   * If the inference is ever wrong the player gets a spurious flash; suppressing on a wrong
   * inference would take the control away from them instead, which is much the worse failure.
   * A second boundary worth knowing: the cue does NOT fire when the bank merely ARRIVES at its
   * stop unpressed. A standing rod-at-limit indication is a different feature (an annunciator
   * window) and is deliberately out of scope - arriving without a press means the player drove it
   * there on purpose. */
  function rodPressRefused(s, group, direction) {
    var g = rodGroup(s, group);
    if (!g) return false;
    var pct = g.position_pct;
    /* `== null` FIRST and on its own: `isFinite(null)` is TRUE, so a null-at-the-boundary field
     * would sail through a bare isFinite guard and then compare as 0 - i.e. every INSERT press on
     * a plant that publishes no position would be crossed out. It is the retired engine's safety
     * too: a plant that publishes no `position_pct` gets no cue rather than a wrong one. */
    if (pct == null || !isFinite(pct)) return false;
    return direction > 0 ? pct >= 100 : pct <= 0;
  }

  /* How long the cue stands, blink included. See the bdRefusedFlash note in pwr_board.css for why
   * this is longer than the animation (0.22 s x 3 = 0.66 s): the tail is what a player who looked
   * away during the blink still sees, and it is the WHOLE cue under prefers-reduced-motion. */
  var REFUSE_MS = 1100;

  /* WHICH BANK'S READING FLASHES WITH THE BUTTON *(OWNER, 2026-09-14: "We could flash the step
   * indication red as well to show the relationship.")*. The player pressed a button and a number
   * did not move; flashing BOTH says which number the dead button was about, which is the whole
   * relationship. CONTROL BANK ONLY, and the map is one entry for exactly that reason — the
   * shutdown bank takes no red at all (see its buttons' note, and the 2026-09-14 ruling there).
   * A map rather than a literal so the exclusion is a visible line of code instead of an absence. */
  var ROD_REFUSE_READOUT = { control_rods: 'imrpk4pjcpd' };

  /* ONE FLASHER FOR THE BUTTON AND THE READING, so they cannot drift out of step — the cue is a
   * single event with two faces, and two copies of this timing is how the faces disagree.
   *
   * RESTART THE FINITE ANIMATION, or the SECOND press at the stop is silent — re-adding a class
   * that is already on the element re-runs nothing, and a player pressing WITHDRAW over and over
   * is exactly what #752 measured (358 of them). Remove, read a layout property to force the
   * style flush, re-add. The `void el.offsetWidth` is load-bearing rather than a tidy-up: without
   * it the two class changes coalesce into no change at all.
   *
   * THE TIMER LIVES ON THE ELEMENT, not in module state, so the reading and the button each expire
   * on their own clock and neither can strand the other. */
  function flashRefused(el, cls) {
    /* `!el.classList` IS NOT BELT-AND-BRACES — run_pwr2_board calls `onButton(item, btn)` with a
     * Node stand-in for the element and the first cut of this threw `Cannot read properties of
     * undefined (reading 'remove')` right through that gate. A cue is decoration: it must never be
     * able to break the command path it decorates, on any caller. */
    if (!el || !el.classList) return false;
    if (el._rdRefuseT) { clearTimeout(el._rdRefuseT); el._rdRefuseT = null; }
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
    el._rdRefuseT = setTimeout(function () {
      el.classList.remove(cls); el._rdRefuseT = null;
    }, REFUSE_MS);
    return true;
  }

  function cueRodRefusal(id, btn) {
    var b = BUTTONS[id], d = b && b.hold;
    /* `!btn.classList` IS NOT BELT-AND-BRACES - run_pwr2_board calls `onButton(item, btn)` with a
     * Node stand-in for the element and the first cut of this threw `Cannot read properties of
     * undefined (reading 'remove')` right through that gate. A cue is decoration: it must never be
     * able to break the command path it decorates, on any caller. */
    if (!d || !btn || !btn.classList) return false;
    var s = (RD.PwrBoard && RD.PwrBoard.lastSnapshot) ? RD.PwrBoard.lastSnapshot() : null;
    if (!s || !rodPressRefused(s, d.group, d.direction)) return false;
    flashRefused(btn, 'bd-refused');
    /* …AND THE NUMBER THAT DID NOT MOVE, in the same call so the two start on the same frame. */
    var roId = ROD_REFUSE_READOUT[d.group];
    var ro = (roId && refs && refs.values && refs.values[roId]) ? refs.values[roId].el : null;
    if (ro) flashRefused(ro, 'bd-val-refused');
    return true;
  }

  /* ---- YELLOW WHILE THE BANK IS DRIVEN, ON THE READING TOO (#752) ------------------------------
   * *(OWNER, 2026-09-14: "The shutdown bank button and indication should be yellow when in
   * motion.")* — BOTH banks, button AND indication. The buttons already carried it (the IN-OUT
   * lamps, WTSM 8.1 §8.1.7, ML11223A252); the two step readouts carried no state styling at all.
   *
   * IT READS THE LAMPS' OWN PREDICATE — literally, out of the BUTTONS table, rather than a second
   * copy of "is it moving". The two banks do not share one notion of motion and that is deliberate:
   * the control bank's lamp is the PLANT's (`rodDriving` — g.moving, whoever asked, the automatic
   * rod channel included), the shutdown bank's is the BOARD's latch (`latchActive`), because a
   * latched full-travel drive is a board-held demand. Re-deriving either here would have produced a
   * reading that disagrees with the buttons six inches away; calling `b.warn(s)` cannot.
   *
   * STEADY TINT, NEVER A PULSE. A 200-step withdrawal at MED runs for minutes and a number blinking
   * for minutes is noise, not a cue — the same argument #738's amber makes about motion, applied to
   * the one signal on this board that is legitimately long-lived. */
  var ROD_MOVING_READOUT = { imrpk4pjcpd: 'control_rods', imrpnzfsfcx: 'shutdown_rods' };
  var ROD_LAMP_IDS = {
    control_rods:  ['imrpk6qzjq8', 'imrpk79mwng'],
    shutdown_rods: ['imrpnyaxsb3', 'imrpnyf37ju']
  };
  function bankDriven(s, group) {
    var ids = ROD_LAMP_IDS[group] || [];
    for (var i = 0; i < ids.length; i++) {
      var b = BUTTONS[ids[i]];
      if (b && b.warn && b.warn(s)) return true;      // the lamp's own answer, not a second one
    }
    return false;
  }

  // ================================================================ driver API
  RD.PwrBoardDriver = {
    dropAsk: function () { askOff(); if (msivArm) disarmMsiv(); },   // the panel with the question is gone (ui/board_parts.js)
    /* the MSIV's close cause for the alarm tile (ui/app.js) — one word list, here */
    msivCause: function (s, reg) { return msivCause(s, reg); },
    onMount: function (doc, ctx, r) {
      ctxRef = ctx; refs = r; closePop(); loopFillReset();
      _almDeps = {}; _almCue = { snap: null, out: {} };   // a new plant may wire its readings differently
      tbReset();      // a new world — see tbReset (#738 quality pass: 2 false messages on a plant switch)
    },
    onButton: function (item, btn) {
      var b = BUTTONS[item.id];
      if (b && b.press) b.press(RD.PwrBoard.lastSnapshot() || {}, btn);
      /* ⚰ `cueRodRefusal(item.id, btn)` WAS HERE and is deleted with the shutdown bank's `rodCue`
       * (#752, 2026-09-14 ruling). It could only ever have fired for a button carrying `hold`, and
       * pwr_board.js gives a `hold` button pointerdown/keydown handlers and NO click handler
       * (`buttonMomentary`, :355-378) — so this line reached the cue for the latched shutdown pair
       * and for nothing else. Left in place it would be a dark wire pointing at a cue the ruling
       * removed. The control bank is cued from `onButtonDown` and `driveRod`, which is where a
       * momentary press actually arrives. */
    },
    // Momentary (press-and-hold) buttons — the rod drive. buttonMomentary tells the
    // board to route these through pointer/keyboard down+up instead of click.
    buttonMomentary: function (item) { var b = BUTTONS[item.id]; return !!(b && b.hold); },
    onButtonDown: function (item) {
      var b = BUTTONS[item.id];
      if (!b || !b.hold) return;
      armRodTap(b.hold.group, b.hold.direction);
      /* THE CUE GOES ON THE PRESS, NOT THE RELEASE (#752). A tap at the stop fires its
       * `rod_nudge` from endHoldRod ~220 ms later and a hold fires `rod_start` there instead;
       * hanging the cue off that would delay the answer to a question the player has already
       * asked, and a hold would never get one at all. */
      cueRodRefusal(item.id, (refs && refs.buttons) ? refs.buttons[item.id] : null);
    },
    onButtonUp: function () { endHoldRod(); },
    // Programmatic rod drive (keyboard ↑/↓) — mirrors the momentary buttons' tap-or-hold
    // (tap = 1 step, hold = drive at the S/M/F speed). down=true begins, down=false releases.
    // Returns false if the matching rod button is disabled (e.g. after a scram) so the
    // caller can no-op. Also reflects the button's pressed cue for parity with a click.
    driveRod: function (group, direction, down) {
      if (down) {
        var id = rodButtonId(group, direction);
        var btn = (refs && refs.buttons && id) ? refs.buttons[id] : null;
        if (btn && btn.disabled) return false;
        if (btn) btn.classList.add('bd-pressed');
        armRodTap(group, direction);
        if (id) cueRodRefusal(id, btn);        /* keyboard drive gets the same answer (#752) */
        return true;
      }
      if (refs && refs.buttons) Object.keys(refs.buttons).forEach(function (k) { refs.buttons[k].classList.remove('bd-pressed'); });
      endHoldRod();
      return true;
    },
    // The operator types in the DISPLAY unit; NUMBERS.set works in the box's base unit.
    onNumber: function (item, value) {
      var n = NUMBERS[item.id];
      if (!n || !n.set) return;
      var m = numFam(item);
      n.set(m ? m.from(value) : value);
      /* the pressure is the AUTO heaters' number: a player on MANUAL typed 2235 here and waited for the heaters (playtest, 2026-12-28). OFF says nothing: a cooldown sets it with the heaters off */
      var cs = item.id === 'imrsg8b7b9o' ? CS(snapNow() || {}) : {};
      if (cs.heater_auto === false && cs.heater_power_pct > 0 && typeof document !== 'undefined' && document.dispatchEvent)
        document.dispatchEvent(new CustomEvent('rd-box-note', { detail: 'The heaters are not on AUTO, so they do not follow this pressure.' }));
    },
    // Valid [min, max] for an editable box, in the ACTIVE display unit, so the renderer
    // clamps out-of-range entries. Rounded INWARD at the box's display resolution — ceil the
    // minimum, floor the maximum — so the box can never accept a value the engine would then
    // silently clamp. (In US this reproduces the old inline arithmetic exactly: the pressure
    // setpoint is still 15..2484 psi and the dump 30..1350.)
    /* row 3: the BORON target box doses on Enter only (pwr_board.js reads this) */
    commitOnEnterOnly: function (item) { return item.id === 'imrpq29jo7t'; },
    boundsFor: function (item) {
      if (numPct(item)) return [0, 100];             /* MANUAL position demand, % open */
      var b = NUM_BOUNDS_BASE[item.id];
      if (!b) return null;
      /* The charging box's ceiling is THE RUNNING PLANT'S, not the authored config's (#516
       * item 11). `lastSnapshot()` is the established idiom for a state-free callback here
       * (see the button press path); absent a snapshot chargingMaxGpm falls back to the
       * literal, so the retired engine and a cold board are unchanged. */
      if (item.id === 'imrpq48hn3t') {
        b = [b[0], chargingMaxGpm(RD.PwrBoard && RD.PwrBoard.lastSnapshot
                                  ? RD.PwrBoard.lastSnapshot() : null)];
      }
      /* Same law for the circulating-water box (#591 item 1) — the running plant's band, not
       * the authored config's. */
      if (item.id === 'ims3v42jghn') {
        b = cwRangeC(RD.PwrBoard && RD.PwrBoard.lastSnapshot
                     ? RD.PwrBoard.lastSnapshot() : null);
      }
      /* And the pressurizer pressure setpoint (#598 item 3) — same law again. */
      if (item.id === 'imrsg8b7b9o') {
        b = pressSpRangeMpa(RD.PwrBoard && RD.PwrBoard.lastSnapshot
                            ? RD.PwrBoard.lastSnapshot() : null);
      }
      var m = numFam(item);
      if (!m) return [b[0], b[1]];
      var p = Math.pow(10, m.d);
      return [Math.ceil(m.to(b[0]) * p) / p, Math.floor(m.to(b[1]) * p) / p];
    },
    /* THE BOX SAYS NO OUT LOUD (#755 item 11) — `boundsFor` above already refuses an
     * out-of-span entry, and until now it did it silently: the number the player typed was
     * replaced by the nearest legal one with nothing to say a limit had been met. Same
     * flasher as the refused rod press (#752), so the board has ONE answer to "that did not
     * take" rather than two that drift apart. The renderer decides WHEN (it is the only thing
     * that knows the clamp bit); the driver owns WHAT IT LOOKS LIKE, which is why this is a
     * hook and not a class name hard-coded in pwr_board.js. */
    cueNumberRefusal: function (item, el) { return flashRefused(el, 'bd-num-refused'); },
    /* WHERE A NUMBER OUTSIDE THE RANGE STILL BECOMES THE NEAREST LIMIT: Load rate and Cooling water, whose limits move the plant slowly. Every other box refuses it: pressure, Dump setting, Boron target, Feed by hand, Charging,
     * Load and the percent boxes, where the jump trips the reactor, drains or floods something (2026-12-29) */
    nearestLimit: function (item) { return item.id === 'bdLoadRate' || item.id === 'ims3v42jghn'; },
    numberTaken: function () { if (typeof document !== 'undefined' && document.dispatchEvent) document.dispatchEvent(new CustomEvent('rd-box-taken')); },
    /* THE BOX SAYS WHY (2026-12-28). Every number a box does not take as it was typed comes here: the red flash, and one sentence where a refused button puts its reason (ui/app.js listens). `q.k`, what was wrong:
     *   unit  another unit behind the number (`got`)     text  no plain number (`raw`)     minus  a minus sign where the box has none     over  outside the range: nothing changed     enter  left without Enter: nothing changed
     *   far   an arrow pressed on a typed number outside the range     limit  outside the range of a `nearestLimit` box: the nearest number went in (`set`)     arrow  an arrow at the end of the range: the flash alone */
    refuseNumber: function (item, el, q) {
      flashRefused(el, 'bd-num-refused');
      if (q.k === 'arrow' || typeof document === 'undefined' || !document.dispatchEvent) return;
      var num = function (v) { return q.digits ? v.toFixed(q.digits) : trimNum(v); }, unit = q.unit === 'F' || q.unit === 'C' ? '\u00b0' + q.unit : q.unit;
      var range = q.b ? num(q.b[0]) + ' to ' + num(q.b[1]) + ' ' + unit : '', type = range ? ' Type a number from ' + range : '';
      var pct = (item.id === 'imro96mj15p' || item.id === 'imro929i738') && (q.k === 'over' || /psi|pa$/i.test(q.got || '')) ? ' To set a pressure, type it in Pressure setting.' : '';
      var say = q.k === 'unit' ? 'Nothing was changed. This box takes ' + unit + ', not ' + q.got + '.' + (type && type + '.')
        : q.k === 'text' ? 'Nothing was changed. "' + String(q.raw).slice(0, 20) + '" is not a number this box can read.' + (type && type + '.')
        : q.k === 'minus' ? 'Nothing was changed. This box takes no minus sign.' + (type && type + '.')
        : q.k === 'enter' ? 'Nothing was changed. Press Enter after typing the number.'
        : q.k === 'far' ? 'The number you typed is outside ' + range + ', so the arrow started from the old number.'
        : q.k === 'limit' ? 'This box takes ' + range + ', so it was set to ' + num(q.set) + ' ' + unit + '.'
        : 'Nothing was changed. This box takes ' + range + '.';
      document.dispatchEvent(new CustomEvent(q.k === 'limit' || q.k === 'far' ? 'rd-box-note' : 'rd-box-locked', { detail: say + pct }));
    },
    /* a press on a box that takes no number now: the same red flash, and the reason where a refused button puts it (ui/app.js listens) */
    pressLocked: function (item, el, s) {
      flashRefused(el, 'bd-num-refused');
      var why = item.id === 'ims31tq7mgc' ? 'After a turbine trip, press AUTO under Steam dump, then type here. Until then the steam dump holds Coolant temp and does not use this number.'
        : item.id === 'bdAdvSp' ? 'Press MAN under Steam to air to set a position here. The pressure at which AUTO opens the valve cannot be changed.' : 'This box takes no number now.';
      if (typeof document !== 'undefined' && document.dispatchEvent) document.dispatchEvent(new CustomEvent('rd-box-locked', { detail: why }));
    },
    // ▲/▼ step for an editable number box (null = use the authored it.step). NUM_STEP is an
    // absolute override and outranks the family — both boxes in it are unit-neutral.
    stepFor: function (item) {
      if (numPct(item)) return 1;
      if (NUM_STEP[item.id] != null) return NUM_STEP[item.id];
      var m = numFam(item);
      return m ? m.step : null;
    },
    // Display decimals for an editable box (null = the authored it.digits). Only moves in
    // SI, and only where the converted range needs the resolution — a pressure setpoint
    // typed to whole MPa would be a 145 psi granularity on a box the operator trims.
    numberDigits: function (item) {
      if (numPct(item)) return 0;
      var m = numFam(item);
      return m ? m.d : null;
    },
    // The unit string beside an editable box. Authored in US, converted in SI.
    numberUnit: function (item) {
      if (numPct(item)) return item.unit == null ? null : '%';   /* the ADV box draws no unit; its hint says % */
      var n = NUM_UNIT[item.id];
      return n ? uStr(n.fam, item.unit) : (item.unit == null ? null : item.unit);
    },
    // The box's range HINT (the small caption above it), which bakes in a unit on the two
    // boxes that have one. In US the authored string stands, except for CHARGING and DUMP
    // SETPOINT: their authored numbers are not the plant's. The dump box read "29-1350 psi" while it takes 30 to
    // 1099, and since 1.12.2 a number outside the range is refused, so the caption stood against its own box. In SI
    // the hint is DERIVED from boundsFor(), so it cannot drift from the bounds it describes. A box with no authored hint stays without one in both modes.
    numberHint: function (item) {
      if (numPct(item)) return item.id === 'bdAdvSp' ? 'POS 0-100 %' : '0-100 %';
      var lab = item.label == null ? '' : item.label;
      var n = NUM_UNIT[item.id];
      /* THE CHARGING CAPTION IS DERIVED IN BOTH MODES (#516 item 11). Its authored label is
       * the literal string "0-60 gpm" — the RETIRED plant's ceiling, baked into generated
       * board data, and the exact thing the owner read off the board while the box refused
       * anything over 30. This is NOT the dump box's case two comments down: that one is a
       * one-unit rounding slip in a caption that still describes its own plant, and leaving
       * it put the fix where someone would look. This caption describes a DIFFERENT PLANT,
       * `pwr_board_data.js` is generated so it cannot be hand-corrected, and the number moves
       * with the volume basis — so it is derived from boundsFor(), like the SI hints. */
      if (item.id === 'imrpq48hn3t' && n) {
        var cb = RD.PwrBoardDriver.boundsFor(item);
        /* CHG: the box stands under the ECCS column, so its range line says whose it is */
        if (cb) return 'CHG ' + trimNum(cb[0]) + '-' + trimNum(cb[1]) + ' ' + uStr(n.fam, item.unit);
      }
      if (!lab || !n || (U() !== 'SI' && item.id !== 'ims31tq7mgc')) return lab;
      var b = RD.PwrBoardDriver.boundsFor(item);
      if (!b) return lab;
      return trimNum(b[0]) + '-' + trimNum(b[1]) + ' ' + uStr(n.fam, item.unit);
    },
    onControl: function (item, action, value) {
      // Only clickable valves emit control now — every pump is rendered art-only.
      // A click on a disc acts on what is DRAWN (`value` is the art's own opposite): drawn open sends close, so a valve stuck open is never
      // opened further. The key beside it goes by the indication (VALVE_KEYS).
      if (action === 'toggle' && VALVE_TOGGLE[item.id]) VALVE_TOGGLE[item.id](!!value);
    },
    onScram: function (it) { cmd({ action: it && it.id === 'bdRodMg' ? 'trip_rod_mg' : 'scram' }); },
    // The button has drawn "PRESS TO RESET" since it was built, and until #75 this handler
    // was empty with a comment claiming no engine reset command existed. One does — the
    // engine has had `reset_rps` (with its rods-in interlock) and the kernel its permissive
    // for as long as the button has. Pressing it simply did nothing, silently, which is
    // worse than the button not offering the reset at all.
    onScramReset: function (it) { cmd({ action: it && it.id === 'bdRodMg' ? 'reset_rod_mg' : 'reset_rps' }); },
    scramFired: function (s, it) { return it && it.id === 'bdRodMg' ? IN(s).rod_mg_tripped : IN(s).rps_scrammed; },
    // Caption under SCRAMMED: whether a reset will be accepted, and if not, why — read
    // from the kernel's permissive so the board never re-derives protection logic. The
    // operator should not have to press an inert button to discover the plant is not ready.
    /* The TRIP BLOCKS panel's row state (#564 item 2) — exposed so a gate can assert what the
     * popover will draw without rendering one. Three rows shipped permanently enabled and
     * permanently throwing precisely because this was DOM-only. */
    tripBlockRows: function (s) { return tripBlockRows(s); },
    /* The message state as DATA (#738). The flash is a claim about state; a check that can only
     * read a class off a button is testing the renderer rather than the rule, which is how the
     * #727 row glow shipped with no gate at all. */
    tripBlockMessages: function () { return tbMessages(); },
    tripBlockUnacked: function () { return tbUnacked(); },
    /* The acknowledge as a FUNCTION, so it is testable without a rendered popover. `closePop(true)`
     * is the only production caller path and this is the same assignment it makes — a harness with
     * no stage cannot open the card, and a check that skipped the acknowledge for that reason
     * would be testing half the feature. Read-accessor category, like ports()/lastSnapshot(). */
    __ackTripBlocks: function () { tbAck = tbSeq; },
    /* Drop the whole message state. Production calls `tbReset` from onMount; a gate calls this so
     * its own section starts from a known state — and so the mutation self-test stops carrying
     * state between mutants (10 of 33 mutations were reporting a spurious red from a leftover
     * lineup, measured by the #738 quality pass). */
    __resetTripBlocks: function () { tbReset(); },
    /* Mark a row as one the BOARD just commanded, so a harness can exercise the (c) branch — the
     * player's own release — without a rendered popover to click. Same assignment the row's click
     * handler makes; see `tbSelf` at the top of this section for why it is a countdown. */
    __markTripBlockSelf: function (id, want) { tbMarkSelf(id, want === undefined ? false : want); },
    scramResetNote: function (s, it) {
      /* the MG restore's one permissive is the RPS reset's rod-bottom one (pwr2_shell reset_rod_mg) */
      if (it && it.id === 'bdRodMg') {
        if (!IN(s).rod_mg_tripped) return null;
        return IN(s).rods_fully_in ? { text: 'RESTORE', ready: true } : { text: 'RODS OUT', ready: false };
      }
      var rps = (s && s.rps_state) || {};
      if (!rps.scrammed) return null;
      if (rps.reset_block) return { text: SCRAM_RESET_NOTE[rps.reset_block.reason] || 'RESET BLOCKED', ready: false };
      return { text: 'PRESS TO RESET', ready: true };
    },
    valueFor: function (item, s) {
      var f = VALUES[item.id];
      if (!f) return null;
      var v = f(s);
      if (v == null) return null;
      // A formatter may return { text, color, unit } to drive per-value colouring (e.g. the
      // SR indication going amber at the SR→IR handoff); otherwise it returns a plain value.
      var out = (typeof v === 'object') ? v : { text: String(v) };
      // #238: unless the formatter named its own unit (the boron sample's blank, the reactor
      // period's 's'), the unit follows the display mode — VALUE_UNIT for the convertible
      // indications, the AUTHORED string for everything else. Emitting the authored string
      // rather than nothing is what RESTORES it when the operator switches SI → US: the unit
      // span is a live text node, so leaving it alone would strand "MPa" over a psi reading.
      if (out.unit == null) {
        var famName = VALUE_UNIT[item.id];
        out.unit = famName ? uStr(famName, item.unit) : (item.unit == null ? '' : item.unit);
      }
      return out;
    },
    // Reflects sim state into the box, converted from the box's base unit to the display one.
    numberFor: function (item, s) {
      var n = NUMBERS[item.id];
      if (!n || !n.get) return null;
      var v = n.get(s);
      if (v == null) return null;
      var m = numFam(item);
      return m ? m.to(v) : v;
    },
    // True when a number box is currently AUTO-driven — the value is being set by an
    // automatic controller, so the operator can't meaningfully type into it. The renderer
    // greys these out (cyan = user-editable). The two SETPOINT boxes (boron target, pressure
    // setpoint) are always the operator's to set even under auto, so they stay editable.
    /* THE CHARGING FLOW BOX IS SHOWN ONLY IN MAN (2026-12-14, inventory row #69). The demand it types is read
     * only while charging is in MANUAL (AUTO make-up owns the valve; OFF has no pump), so in AUTO and OFF the
     * box was a field that took a number and did nothing with it. Hidden, not removed: the tile keeps its
     * place, and pressing MAN brings it back with the demand standing. Absent `cvcs_auto` (an engine with no
     * auto make-up) = always shown. */
    numberHidden: function (item, s) {
      if (item.id !== 'imrpq48hn3t') return false;
      var cs = CS(s);
      if (cs.cvcs_auto === undefined) return false;
      return !(cs.charging_pump_running && !cs.cvcs_auto);
    },
    numberAuto: function (item, s) {
      var cs = CS(s);
      switch (item.id) {
        case 'imro8rmka2y': return cs.load_mode === 'follow';                         // generator load auto-tracks in FOLLOW
        case 'imro8xhy2me': return feedAutoOn(s);                                      // SG feed in AUTO (kernel channel or PWR2's feed_coupled, #809)
        case 'imro929i738': return !!cs.spray_auto;                                    // pressurizer spray AUTO
        case 'imro96mj15p': return !!cs.heater_auto;                                   // pressurizer heater AUTO
        case 'imrsg8b7b9o': return cs.heater_auto === false && cs.spray_auto === false;   // the pressure setting: the AUTO heaters and the AUTO spray follow it; with neither it goes gray (owner, 2026-12-28). It is not dead then: the relief valve still opens 100 psi above it
        case 'imrpq48hn3t': return !!cs.cvcs_auto;                                     // charging AUTO make-up
        default: return false;
      }
    },
    // #358: a colour (or null) for a number box whose DEMAND is not being delivered —
    // it outranks both the grey auto tint and the cyan editable one, because "this
    // number is not happening" matters more than who is allowed to type. Today exactly
    // the SG feed rate box: a blackout winds the demand against a dead plant (no cue at
    // all for the first ~10 minutes), and after a LOOP the latched demand outlives the
    // isolation — 355 gpm on a plant with no main feed for 28 minutes. The corner word
    // carries NO FLOW for the engaged case; this marks the NUMBER, which is the thing
    // designed to look like a flow, in every case including MANUAL. Since #809 item 13 the box
    // reads the MEASURED feed flow in AUTO, so there the amber sits on a near-zero reading and
    // says "the controller is asking for feed the plant is not delivering" — kept on purpose:
    // `board_check` func:blackout asserts it (#358), and nothing has ruled it away.
    numberWarn: function (item, s) {
      return item.id === 'imro8xhy2me' && feedNoFlow(s) ? BD_WARN : null;
    },
    /* what a LIT button says about the setting: 'g' as it should be, 'w' off and right, 'y' abnormal, 'r' off when it
     * should not be; null = not lit. The table is BUTTON_FIT. */
    buttonFit: function (item, s) {
      var b = BUTTONS[item.id];
      if (!b) return null;
      if (b.warn && b.warn(s)) return 'y';
      if (!b.active || !b.active(s)) return null;
      var f = BUTTON_FIT[item.id];
      return f ? (typeof f === 'string' ? f : f(fitConditions(s))) : 'g';
    },
    buttonSelects: function (item) { var b = BUTTONS[item.id]; return !!(b && b.active); },   // a selector position, not a push
    buttonActive: function (item, s) {
      var b = BUTTONS[item.id];
      return b && b.active ? !!b.active(s) : false;
    },
    // Neutral (grey) state: the TRIP BLOCKS button greys out while any trip is blocked —
    // a standing lineup note, not an alarm (green/yellow/red is reserved for real severity).
    buttonInfo: function (item, s) {
      return item.id === 'imrsk4xz2dm' && blockedTripCount(s) > 0;
    },
    /* THE FLASH *(OWNER RULING, 2026-09-13: "flash the permissive button amber when there's a
     * message … When the user opens the card and then closes it the permissive card opening
     * button stops flashing")*. #738/#716.
     *
     * ⚠ THE COLOUR IS THE CUE TOO, AND SPLITTING IT OFF SHIPPED THE DEFECT TWICE. This read
     * `tbMessages().some(r => r.msg)` — "a message EXISTS" — so the acknowledge stopped the
     * animation and left the button amber for ever after. #752 rewrote the acknowledge and did
     * not touch this line, so the amber survived that fix untouched and the owner played it again:
     *
     *   *(OWNER, 2026-09-14, #755 item 17: "The TRIP BLOCKS button stayed yellow after opening and
     *   closing the card.")*, which is the second telling of *(OWNER, 2026-09-14, #752: "The yellow
     *   permissives button should stop being yellow after being opened.")*
     *
     * MEASURED on a REAL P-11 revoke, not a doctored snapshot — a real depressurization to
     * 1839 psia (12.68 MPa), both cooldown blocks placed through the command path, a real
     * repressurization revoking them at 2021 psia (13.93 MPa): after open-and-close the button
     * read `bd-btn bd-msg`, `color: rgb(255, 209, 102)`, `background: rgb(58, 36, 8)`. Amber,
     * exactly as reported. #752's own gate asserted that amber as CORRECT, which is how it passed.
     *
     * SO THE STATE AND THE MOTION HAVE ONE LIFETIME ON THIS BUTTON, and the reason is what the
     * cue is ABOUT. The alarm panel's two-class grammar (`ui/shell.css`: "Only unacked critical
     * tiles flash") is right there because an alarm tile's colour reports a CONDITION that is
     * still live — acknowledging says "I know", not "it stopped". A trip-block message is not a
     * condition, it is an EVENT that already finished: the plant took a block, once. The standing
     * facts — which rows are blocked, what the lineup is, what happened to a row — are the count
     * badge, `bd-info`'s grey, and the card's own text, none of which this acknowledge touches.
     * Colouring the button after the player has read the event is the board shouting about
     * something already dealt with, which is the whole of the owner's complaint.
     *
     * The renderer's split stays as it is — it is generic, the alarm panel uses it properly, and
     * `verify_reduced_motion` keys its static fallback on `.bd-msg.bd-unack`. On THIS button the
     * two predicates simply coincide. */
    buttonMsg: function (item, s) {
      return item.id === 'imrsk4xz2dm' && tbUnacked();
    },
    buttonUnack: function (item, s) {
      return item.id === 'imrsk4xz2dm' && tbUnacked();
    },
    /* A STATE CLASS ON A READING (#752) — the yellow "this bank is being driven" tint on the two
     * rod-step numbers. See ROD_MOVING_READOUT / bankDriven above for why it reads the lamps' own
     * predicate rather than a second notion of motion, and why it is a steady tint.
     *
     * A CLASS, NOT A COLOUR, deliberately. The value tile carries its authored colour as an INLINE
     * style (pwr_board.js buildValue), so a stylesheet rule has to be `!important` to reach it —
     * and once it is a class, the red refusal flash (`bd-val-refused`) can be declared after it and
     * win by source order. Had the tint gone through `valueFor`'s `out.color` instead, it would be
     * an inline write on the same element and NOTHING in CSS could out-rank it: the tint would
     * strand the flash for as long as the bank was moving, which is exactly when a refused press at
     * the stop happens. */
    /* The alarm cue on a reading (see readoutAlarms): { cls, tag } or null. A second hook rather
     * than a second answer from valueCue, so the rod tint or the HFAS flash and an alarm cue can be
     * on one reading together without either renderer slot stranding the other. */
    valueAlarm: function (item, s) { return readoutAlarms(s)[item.id] || null; },
    /* For the gates: the reading map for a snapshot, and one instrument's measured dependents
     * (`raw` = before the declared exclusions). */
    readoutAlarms: function (s) { return readoutAlarms(s); },
    dampedInstruments: function (s) { return IN(s); },   // what the board draws; ui/app.js shows it on the Indications tab and the chart's number rows
    readingNoise: function (id) { return _dampSigma(id); },   // how far the noise of a reading goes (one sigma): the gauges' trend leaves it out
    readoutDeps: function (inst, s, raw) { return readoutDeps(inst, s, raw); },
    alarmReadoutExclude: function () { return ALARM_READOUT_EXCLUDE; },
    valueCue: function (item, s) {
      if (item.id === 'ims3wy5oym4') return boronHfasFlash(s) ? 'bd-val-hfas' : null;   /* #904 */
      var g = ROD_MOVING_READOUT[item.id];
      return (g && bankDriven(s, g)) ? 'bd-val-moving' : null;
    },
    /* Exposed for the gate: the tint is a CLAIM about the bank, and a check that can only read a
     * class off a rendered tile is testing the renderer rather than the rule (#727's lesson). */
    rodBankDriven: function (s, group) { return bankDriven(s, group); },
    // Count badge: how many trips are currently blocked, on the TRIP BLOCKS button.
    buttonBadge: function (item, s) {
      if (item.id !== 'imrsk4xz2dm') return null;
      var n = blockedTripCount(s);
      return n > 0 ? n : null;
    },
    // Yellow "in motion" light — currently the latched shutdown-rod drive. Distinct from
    // bd-active (a selected mode) and bd-info (a standing lineup note): this one means
    // something is MOVING right now because you asked it to.
    buttonWarn: function (item, s) {
      var b = BUTTONS[item.id];
      return b && b.warn ? !!b.warn(s) : false;
    },
    // ACTUATED (amber, #512 — owner design): a PROTECTION latch is holding this system.
    // The lamp sits on the panel's mode/reset button; the panel's own securing click is
    // the unlatch (the shell refuses it while the actuating signal is live, and resets
    // then executes once it clears). Keyed off published control_state flags, so any
    // engine that publishes them gets the lamps — the old engine publishes none today
    // and simply shows nothing new. The heater row is the idiom's in-house precedent
    // (the NUREG-0737 shed latch has always cleared on the operator's heater click).
    /* A button's caption when its state has words of its own (#35); null = the authored label. */
    buttonLabel: function (item, s) { var b = BUTTONS[item.id]; return b && b.label ? b.label(s) : PANEL_WORD[item.id] && panelTile(item.id) ? PANEL_WORD[item.id] : null; },
    // what a press does, for the buttons whose word alone does not say of what (VALVE_KEYS); null = no hover text of its own
    buttonTitle: function (item, s) { return item.id === 'bdVlvAfw' && !VALVE_OPEN.imrpp2g2m8k(s) ? valveKeyTitle(item.id, s) : askTitle(item.id, s) || valveKeyTitle(item.id, s); },
    // the tag hung on the AFW block valve covers its button too (setTag)
    tagHides: function () { return 'bdVlvAfw'; },
    buttonActuated: function (item, s) {
      var f = ACTUATED_BUTTONS[item.id];
      return f ? lampOn(item.id, CS(s)[f] === true, s) : false;
    },
    // Disabled: an ESF AUTO re-arm button whose system the RUNNING ENGINE does not declare.
    // The kernel writes automation.esf keys only for config-listed systems, so a missing key
    // means set_esf_auto would be refused ('unknown esf system') with nothing visible — the
    // orphan-control case (#503: PWR2 declares only afw, and the HPI AUTO press ate the
    // owner's click in silence). Keyed off the snapshot, not the engine name, so any engine
    // that declares the arm gets the button back for free.
    buttonDisabled: function (item, s) {
      if (valveKeyFixed(item.id, s)) return true;
      var sys = ESF_ARM_BUTTONS[item.id];
      if (sys) {
        var e = s.automation && s.automation.esf;
        return !(e && (sys in e));
      }
      // A channel button with no kernel channel behind it (#506: the boron panel / rod AUTO
      // on an engine whose channels list is empty — the press was a silent no-op).
      var chId = CHANNEL_BUTTONS[item.id];
      if (chId) return !chan(s, chId);
      // RHR align/isolate: the engine declares the system by publishing rhr_hx_fraction
      // (pwr always does); absent = the align command does not exist yet (#458 class).
      if (RHR_BUTTONS[item.id]) return CS(s).rhr_hx_fraction === undefined;
      // (The grid FOLLOW dispatch gate retired with the tile — imro8ktzs3u is the turbine
      //  LATCH now, #567. When #529 builds load following its control gates on `load_modes`
      //  the same way; the pattern is kept here, not the stale id.)
      // (SR DET's disable branch retired with the button itself — #598 item 7 DELETES it
      //  rather than drawing a control that can never be pressed. The plant's
      //  `sr_detector_fixed` flag is still published and still right; nothing reads it here.)
      // (STEAM DUMP OPEN's #570 darkening retired 2026-12-09: the button is MAN now, a working
      //  manual position station, and the plant no longer publishes steam_dump_open_fixed.)
      /* THE TWO MAN STATIONS need the plant to publish the selection they light (critic round 1,
       * 2026-12-09). The retired engine publishes neither `steam_dump_mode` nor `adv_mode`: its MAN
       * would send the present position (usually 0, a hidden CLOSE), never light, and leave the box
       * a pressure setpoint. Absent = no machinery, as everywhere else on this board. */
      if (item.id === 'imrppquqg16') return CS(s).steam_dump_mode === undefined;
      if (item.id === 'bdAdvMan') return CS(s).adv_mode === undefined;
      return false;
    },
    // The number-box mirror of buttonDisabled (#506): a setpoint box whose machinery the
    // running engine does not carry reads dark and refuses typing.
    numberDisabled: function (item, s) {
      if (item.id === 'imrpq29jo7t') return !chan(s, 'boron_conc');          /* boron ppm */
      if (item.id === 'ims3xu86zm5') return CS(s).rhr_hx_fraction === undefined; /* RHR HX % */
      if (item.id === 'bdAdvSp') return CS(s).adv_setpoint_fixed === true && !numPct(item, s);   /* sourced constant; live as a position in MAN */
      /* DUMP SETPOINT IN TAVG MODE (OWNER RULING 2026-12-09, "Grey the box in Tavg"): the Tavg
       * controllers never read it (pwr2_dumpctl.js header, WTSM 11.2), so a live box there is a
       * control that silently does nothing. Live in 'pressure', 'off' (a value typed there is the
       * one AUTO walks to once the turbine is off line — the heatup walkthrough types it cold)
       * and 'manual' (the position). An absent mode (retired engine) leaves it live. */
      if (item.id === 'ims31tq7mgc') return CS(s).steam_dump_mode === 'tavg';
      /* WATER TEMP (circulating-water inlet): dark on a plant that does not publish the sink (#591 item 1 replaced
       * the #567 `condenser_cw_temp_fixed` flag, which was true only because the action was
       * refused for the RETIRED plant's reason). PWR2 publishes it and the box is live. */
      if (item.id === 'ims3v42jghn') return CS(s).cw_inlet_temp_c === undefined;
      return false;
    },
    /* WHY A BOX IS DARK, OR WHAT IT DOES, ON HOVER (2026-12-09). The renderer puts this in the
     * box's `title` (on the input AND its tile, because a disabled input swallows the hover in
     * some browsers), after the span it already shows. null = the span alone. */
    numberNote: function (item, s) {
      var c = CS(s || {});
      if (item.id === 'ims31tq7mgc') {
        var m = c.steam_dump_mode;
        if (m === 'tavg') return DUMP_SP_TAVG_NOTE;
        if (m === 'manual') return 'Manual dump position, 0-100 % open. Needs condenser vacuum (C-9) or the valves stay shut.';
        if (m === 'pressure') return 'Steam pressure the dump holds. Lower it and the plant walks steam pressure down to it at about 60 °F/hr (33.3 °C/hr) of cooling, never in one jump; the status reads RAMPING until it gets there. A raised value takes effect at once.';
        if (m === 'off') return 'Steam pressure AUTO will hold once the turbine is off line (steam-pressure mode).';
        return null;
      }
      if (item.id === 'bdAdvSp') {
        if (c.adv_mode === 'manual') return 'Manual ADV position, 0-100 % open. Auto relief at 1040 psig (7.27 MPa absolute) still opens it further if steam pressure climbs.';
        if (c.adv_mode === 'closed') return 'The ADV is held shut. Press AUTO for relief at 1040 psig (7.27 MPa absolute), or MAN to set a position.';
        if (c.adv_setpoint_fixed === true) return 'Auto setpoint, 1040 psig (7.27 MPa absolute), fixed. Press MAN to set a position instead.';
      }
      return null;
    },
    // Control tiles to append to the board that aren't in the generated board_data.js.
    // No driver-injected items and no doc patching since V2 — see EXTRA_ITEMS above for
    // what used to be here and where each piece is authored now.
    cardSkin: true,   // the card surfaces and keys of pwr_board.css .bd-cards (the arcade board's driver does not ask for them)
    extraItems: function () { return EXTRA_ITEMS; },
    // Tiles a highlight ring takes in beside its own art (pwr_board.js measureHalos): the PORV ring keeps enclosing
    // its OPEN/CLOSED word now that the word sits left of the valve, over the SAFETY word (owner #684 §B; 2026-12-11).
    /* canvas px off the top of a reading's ring where its caption stands close above it (layman 2026-12-22: the ring ran through the
     * feet of STARTUP RATE and SHUTDOWN ROD POSITION) */
    haloTrim: function () { return { imro6qsncb9: 4, imro6qutiht: 4, imro6rctcgm: 4, imrpk4pjcpd: 4, imrpnzfsfcx: 4 }; },
    haloWith: function () { return { bdCtmtPress: ['bdCtmtLbl'], bdTrefDev: ['bdTrefLbl'],   // each reading with its caption
                                  imsgt6qmdgx: ['imsgt6tl11c'], ims5gq44zgr: ['ims5gp0aicx'], ims5gprvl7n: ['ims5gpdv96m'],
                                  porv: ['ims2jf7fv7m', 'imsgurhunn9', 'bdVlvPorv'],
                                  imrppb3kuav: ['bdVlvBlock'], imrppxt2aqd: ['bdVlvAccum'], imrpp2g2m8k: ['bdVlvAfw'], imrpp99kx2y: ['bdVlvMsiv'] }; },   // the PORV block: word, caption, button (critic M1)
    /* Lit with an item under a spotlight, but outside its ring: the tailpipe reading stands right of the valve since 2026-12-24, and a
     * ring round both ran through the STEAM tile. */
    litWith: function () { return { porv: ['imrsgch20pv'] }; },
    leaders: function () { return LEADERS; },
    // Absolute, idempotent geometry corrections to the generated doc — see DOC_PATCHES.
    docPatches: function (doc) {
      applyDocPatches(doc);
      /* The code safeties' discharge into the relief tank (bdSafetyValve), a pipe the builder export does not carry.
       * Idempotent: a second mount finds it already there. */
      // The piece of cold leg between the spray line's tee (bdSprayTee, EXTRA_ITEMS) and the ECCS tee (see pms3ytzwwqw in DOC_PATCHES), same rule.
      if (doc.pipes && !doc.pipes.some(function (p) { return p.id === 'pmColdSpray'; })) {
        var leg = doc.pipes.map(function (p) { return p.id; }).indexOf('pms3yu50gqp');
        if (leg >= 0) doc.pipes.splice(leg + 1, 0, Object.assign({}, doc.pipes[leg], { id: 'pmColdSpray', from: 'bdSprayTee/a', to: 'ims3yt5oyp8/b', waypoints: [], name: 'COLD LEG SPRAY TEE → ECCS TO COLD LEG B' }));
      }
      if (doc.pipes && !doc.pipes.some(function (p) { return p.id === 'pmSafetyDisch'; })) {
        // Out of the valve and level into the tank's left wall (owner 2026-12-13: "have the relief valve outlet pipe horizontal
        // so it goes into the tank from the left"). The tank's 8 px move right makes the run ~25 px, not the 13 the old wall gave.
        doc.pipes.push({ id: 'pmSafetyDisch', from: 'bdSafetyValve/out', to: 'imrsi2svtgn/safety', fluid: 'steam', phase: 'steam',
          temp: 60, size: 'small', waypoints: [], name: 'PZR SAFETY VALVES → RELIEF TANK' });
      }
      /* DEGREE SIGN ON BOARD TEMPERATURES (quick win 5, owner 2026-10-10): the board printed `581 F`
       * while the chart and the manual say `581 °F`. The authored doc spells the unit `F`; one pass
       * here rewrites it for every readout, number box and tile (the dynamic path goes through
       * uStr, below). Nothing in the driver compares a unit string -- they are display only. */
      (doc.items || []).forEach(function (it) { if (it && it.unit != null) it.unit = degU(it.unit); });
    },
    // Live fluid temperature (°C) for a pipe id, or null to keep its authored temp.
    // Lets the renderer repaint pipe fluid color each snapshot (see PIPE_TEMP).
    pipeTemp: function (id, s) { var f = PIPE_TEMP[id]; return f ? f(s) : null; },
    // Live dash velocity / run-state / phase / direction for a pipe id, or null to leave the
    // pipe exactly as the diagram authored it (#350 — see PIPE_SYSTEM above).
    pipeFlow: function (id, s) { return pipeFlowOf(id, s); },
    // Steam in the loop as drawn, {hot, cold, strat}: the simplified board's own pipes read it too.
    loopFill: loopFill,
    loopFillReset: loopFillReset,
    drawn: DR,           // what a drawing reads, by the instrument's name (the simplified board and pwr_failart.js use it too)
    drawnFrom: DRAWN_FROM,
    /* the word beside a valve's key in the control panel: by the same indication that names the key (HR1), so the two never disagree; the relief valve's is its light */
    valveSays: function (key, s) { return key === 'bdVlvAccum' ? VALUES.imrppztrng1(s) : VALVE_KEYS[key] ? VALVE_OPEN[VALVE_KEYS[key][0]](s) ? 'Open' : 'Shut' : ''; },
    cutaway: cutaway,
    pzrSolid: pzrSolid,  // water, not steam, at the relief valves: one answer for the valve, its line, the tank and pwr_failart.js
    /* also with AUTO not lit at all (CLOSE or MANUAL pressed): it never turns yellow then, and the player needs AUTO now */
    dumpAutoYellow: function (s) { return CS(s).steam_dump_auto === false || dumpAutoWrong(s); },   // STEAM DUMP AUTO is yellow: a walkthrough's ring waits for it (ui/app.js cklHlWhenMet)
    compProps: function (item, s) {
      var f = COMPPROPS[item.id] || COMPPROPS[item.comp === undefined ? item.id : item.id];
      // fall back to comp-name keyed entries for the singletons
      if (!f && item.comp) f = COMPPROPS[item.id];
      if (!f) return null;
      return f(s);
    },
    afterRender: function (s) {
      // Boron target-seeking now lives in the control/automation layer (the
      // 'boron_conc' channel) — the ON/OFF buttons and target number engage and set it.
      /* BEFORE refreshTripBlocks, and OUTSIDE it: refreshTripBlocks returns immediately when the
       * card is closed, and a message that only exists while the player is already looking at the
       * card is not an annunciator. This is the every-broadcast half (#738). */
      rodStopNote(s);
      noteTripBlockEvents(s);
      refreshTripBlocks(s);
      clearLatchIfDone(s);
    },
    // instructor highlight vocabulary (consumed by pwr_board.revealControl / highlightLabels)
    controlLabelItem: function (label) { return CONTROL_LABEL_MAP[label] || null; },
    controlLabels: function () { return Object.keys(CONTROL_LABEL_MAP); },
    /* THE FOCUS VOCABULARY (#811, owner 2026-09-28: an outline "that follows the detailed
     * silhouette of the object … to point out what parts of the plant we are talking about").
     * A chat line's `point` names COMPONENTS — the big art the text talks about, by the name the
     * inspect panel gives them — or any highlight label above; a beat's `scope` names REGIONS
     * (focusRegions) or any of these. Components first, so 'Steam Dump' stays the CARD (the
     * highlight vocabulary's meaning) and the valve is 'Steam Dump Valve'. */
    focusItem: function (name) { return FOCUS_COMPONENT_MAP[name] || CONTROL_LABEL_MAP[name] || null; },
    focusLabels: function () { return Object.keys(FOCUS_COMPONENT_MAP).concat(Object.keys(CONTROL_LABEL_MAP)); },
    focusRegion: function (name) { return FOCUS_REGIONS[name] ? FOCUS_REGIONS[name].slice() : null; },
    focusRegions: function () { return Object.keys(FOCUS_REGIONS); },
    // Board items the operator can actually WORK — a press handler or a tap-or-hold drive.
    // Introspection for run_manual_controls, which fails if a manual calls a control
    // "read-only" while this list says otherwise (#304). Entries carrying only `active`,
    // `warn` or `badge` are indication and are deliberately excluded: those decorate a
    // control, they are not one.
    pressableIds: function () {
      return Object.keys(BUTTONS).filter(function (k) {
        return !!(BUTTONS[k] && (BUTTONS[k].press || BUTTONS[k].hold));
      });
    },
    /* EVERY WAY THE PLAYER CAN ACT ON THIS BOARD, not just the ones that are buttons (#748).
     *
     * `pressableIds()` above answers a NARROWER question than its name suggests, and the
     * narrowness is load-bearing for #304 (it must not call a decoration a control) but WRONG
     * for anything asking "can the player do something here?". It reads `BUTTONS`, so the four
     * things a player works that are not buttons come back as read-only indication:
     *
     *   - a TYPED NUMBER BOX (`NUMBERS`) — `Boron Target`, `Pressure SP`, `Dump Setpoint`,
     *     `Load Setpoint`, charging, spray, heaters. The player types a value and presses
     *     Enter, or clicks the arrows; `set` is the command that goes down. Four walkthrough
     *     steps name one of these as the control to press.
     *   - a CLICKABLE VALVE SYMBOL (`VALVE_TOGGLE`) — the accumulator shutoff, the MSIV, the
     *     PORV block valve, the PORV itself. N4 in the walkthrough guide exists because these
     *     are not buttons and a step has to say so.
     *   - the SCRAM item, whose `kind` is its own renderer (`buildScram`) and which therefore
     *     appears in no button map at all.
     *   - a shell-owned control that is not a board item — today only the 1/M panel's
     *     `Plot point`. It is not in the doc, so it is not answerable here; the caller
     *     resolves that one through `RD.Highlight.SHELL_TARGETS` (see run_manual_controls).
     *
     * SELF-MAINTAINING BY CONSTRUCTION: each clause reads the map the renderer itself
     * dispatches from, so wiring a new number box or valve widens this list in the same edit.
     * Returns SELF ids only — the caller walks `parentOf` if it wants "inside something
     * workable", exactly as the #304 scan does. */
    actionableIds: function () {
      var out = {}, gone = DOC_REMOVE || {};
      /* A REMOVED TILE IS NOT A CONTROL (#748 quality pass). `applyDocPatches`/DOC_REMOVE run at
       * BROWSER MOUNT, so a Node caller sees the raw doc: an id whose tile was deleted but whose
       * `BUTTONS`/`NUMBERS`/`VALVE_TOGGLE` entry was left behind would be reported as something
       * the player can work, and a gate built on that would go quietly optimistic. Measured
       * today: zero removed ids reach this list and zero CONTROL_LABEL_MAP labels resolve to
       * one, so this filter changes nothing now — it is here so the next deletion cannot. */
      var add = function (k) { if (!gone[k]) out[k] = true; };
      /* The BUTTONS clause is spelled out rather than calling `this.pressableIds()`: a caller
       * that lifts this function off the driver (`var f = DRV.actionableIds`) would lose `this`
       * and throw, and an introspection helper must not be fragile about how it is invoked. */
      Object.keys(BUTTONS).forEach(function (k) {
        if (BUTTONS[k] && (BUTTONS[k].press || BUTTONS[k].hold)) add(k);
      });
      Object.keys(NUMBERS).forEach(function (k) { if (NUMBERS[k] && NUMBERS[k].set) add(k); });
      Object.keys(VALVE_TOGGLE).forEach(function (k) { add(k); });
      ((window.RD_PWR_BOARD_DOC && window.RD_PWR_BOARD_DOC.items) || []).forEach(function (it) {
        if (it && it.kind === 'scram') add(it.id);
      });
      (EXTRA_ITEMS || []).forEach(function (it) { if (it && it.kind === 'scram') add(it.id); });
      return Object.keys(out);
    },
    // Inspection copy (#96) — what an item IS, in two tiers, resolved through the
    // registry's containment fallback so an unnamed sub-frame describes its card.
    // Kept in pwr_board_inspect.js rather than here: it is prose about the plant,
    // not wiring, and it is long enough to bury this file.
    inspectItem: function (id) {
      var I = RD.PwrBoardInspect;
      return (I && I.entry) ? I.entry(id) : null;
    },
    // Live automation-channel status for an item, or null if it owns no channel (#214).
    // Returns the mode word plus the channel's own note, so the scanner can say
    // "MANUAL — off — main feedwater isolated (AFW has the SGs)" rather than leaving
    // the player to infer a stand-down from an unlit lamp. This is CONTROL state (what
    // the automation is doing), the same class as the AUTO lamp two pixels away — not
    // an instrument reading, so HR1's instruments-vs-truth line is not crossed here.
    liveNote: function (id, s) { return liveNoteFor(id, s); },
    tagItem: function () { return TAG_ITEM; },
    // pumps rendered art-only (built-in control box suppressed) — see ART_ONLY_PUMPS
    suppressBuiltInControls: function (id) { return !!ART_ONLY_PUMPS[id]; },
    // the module scope the acceptance harness reads (ui/test_panel/pwr_board_selftest.js)
    __dev: function () {
      return { ctx: ctxRef, BD_OK, BD_WARN, BUTTONS, COMPPROPS, CONTROL_LABEL_MAP, DOC_PATCHES, EXTRA_ITEMS,
        ITEM_CHANNEL, NIS_IDLE_COLOR, NIS_TRIP_COLOR, NUMBERS, PIPE_TEMP, SR_HANDOFF_COLOR, SR_NORMAL_COLOR,
        TILE_BANDS, VALUES, feedStatus, liveNoteFor, rodDriving, rodDrivingSpeed, surAlarmDpm, surBlockDpm };
    }
  };
})();
