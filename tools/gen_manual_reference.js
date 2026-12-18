/*
 * tools/gen_manual_reference.js — Operator's-manual REFERENCE generator (v2).
 *
 * Produces `ui/manual_data.js` (→ globalThis.RD.MANUAL): the PWR instrument reference
 * (display names, what each measures, range, lag, linked alarms) the Failures tab's picker and the
 * Indications tab read. Generated from the live PWR config, so it cannot drift. The RBMK and BWR
 * profiles (controls, setpoints, alarm response, glossary, normal values) were deleted 2026-12-11.
 *
 * Re-run after any engine/config change:  node tools/gen_manual_reference.js
 * Procedures are authored + engine-validated separately (ui/manual_procedures.js).
 */
'use strict';

require('../engines/load_mode.js');
// Only the PWR stub is generated since 2026-12-11 (owner: "Yes" to deleting the on-hold plants' manual
// data). The RBMK and BWR reference profiles, and the authored text behind them, were removed with it;
// recover them with `git show <commit>^:tools/gen_manual_reference.js` (Blueprint/RETIRED.md).
['engines/pwr/pwr_config.js', 'layers/control/pwr_control.js'].forEach(function (f) { require('../' + f); });
var RD = globalThis.RD, fs = require('fs'), path = require('path');

// ============================================================ authored layer (single voice)
// Indications: n=display name, m=what it measures (integrated), u=unit.
var IND = {
  power_range:       { n: 'Reactor Power', m: 'Reactor power (from neutron flux), as a percent of rated.', u: '%' },
  source_range:      { n: 'Source Range (SR) Counts', m: 'Startup neutron counter, counts per second on a log scale — the shutdown/startup flux indication. Reads the range floor when de-energized.', u: 'cps' },
  intermediate_range:{ n: 'Intermediate Range (IR) Current', m: 'Compensated ion chamber current, amperes on a log scale — carries the indication from the SR handoff up to ~10 % power.', u: 'A' },
  tavg:             { n: 'Average Coolant Temp (Tavg)', m: 'Average primary-coolant temperature.', u: '°C' },
  thot:             { n: 'Hot-Leg Temp (Thot)', m: 'Coolant temperature leaving the core.', u: '°C' },
  tcold:            { n: 'Cold-Leg Temp (Tcold)', m: 'Coolant temperature returning to the core.', u: '°C' },
  primary_pressure: { n: 'Primary Pressure', m: 'Primary-loop (Reactor Coolant System, RCS) pressure — kept high to prevent boiling.', u: 'MPa' },
  pzr_level:        { n: 'Pressurizer Level', m: 'Water level in the Pressurizer (PZR). Can rise misleadingly during a loss-of-coolant (the TMI trap).', u: '%' },
  sg_level:         { n: 'Steam Generator Level', m: 'Water level in the Steam Generators (SG). Briefly moves the "wrong way" on fast power changes (shrink/swell).', u: '%' },
  steam_flow:       { n: 'Steam Flow', m: 'Steam flow to the turbine (1.0 = rated).', u: '×rated' },
  fw_flow:          { n: 'Feedwater Flow', m: 'Feedwater flow (1.0 = rated).', u: '×rated' },
  mwe_output:       { n: 'Electrical Output', m: 'Gross electrical power to the grid.', u: 'MWe' },
  turbine_rpm:      { n: 'Turbine Speed', m: 'Turbine/generator speed; locked to the grid when synchronized.', u: 'RPM' },
  condenser_vacuum: { n: 'Condenser Vacuum', m: 'Condenser vacuum — needed for the turbine to run.', u: 'kPa' },
  subcooling_margin:{ n: 'Subcooling Margin', m: 'How far the coolant is from boiling (from indicated pressure & temperature). The truth-teller at TMI.', u: '°C' },
  porv_indicator:   { n: 'PORV Position Light', m: 'Relief-valve indicator. Shows the COMMANDED position, which can differ from reality (TMI).', u: '' },
  porv_tailpipe_temp:{ n: 'PORV Tailpipe Temperature', m: 'Temperature of the relief-valve discharge line. Runs warm (~80 °C) on normal seat leakage; a HOT line (~150 °C) behind a "closed" PORV means the valve is passing steam — the indication that finally revealed TMI.', u: '°C' },
  cw_inlet_temp:    { n: 'Circulating-Water Inlet Temperature', m: 'Temperature of the cooling water entering the condenser from the tower/river. Sets the achievable condenser vacuum, so it is the outside-world input to how much power the turbine can make on a given day.', u: '°C' },
  steam_pressure:   { n: 'Steam-Drum Pressure', m: 'Steam-drum pressure.', u: 'MPa' },
  drum_level:       { n: 'Steam-Drum Level', m: 'Water level in the steam drum.', u: '%' },
  channel_flow:     { n: 'Channel Flow', m: 'Coolant flow through the fuel channels, percent of rated.', u: '%' },
  void_fraction:    { n: 'Void Fraction', m: 'Fraction of the coolant that is steam bubbles — drives RBMK power.', u: 'frac' },
  fuel_temp:        { n: 'Fuel Temperature', m: 'Fuel temperature.', u: '°C' },
  orm_display:      { n: 'Operating Reactivity Margin (ORM)', m: 'Shutdown capacity currently in hand, in equivalent rods. The Chernobyl precondition when too low.', u: 'rods' },
  vessel_pressure:  { n: 'Vessel Pressure', m: 'Reactor-vessel pressure.', u: 'MPa' },
  vessel_level:     { n: 'Vessel Level', m: 'Water level in the vessel — the central safety parameter.', u: '%' },
  recirc_flow:      { n: 'Recirc / Core Flow', m: 'Core flow from the recirculation system, percent of rated.', u: '%' },
  core_void_fraction:{ n: 'Core Void Fraction', m: 'Steam-bubble fraction in the core.', u: 'frac' },
  rcic_status:      { n: 'RCIC Status', m: 'Whether the steam-driven RCIC pump is running.', u: '' },
  // PWR indications that used to fall through to `{ n: id, m: id }` below and print
  // their raw instrument id as both name and description (#145 / I-12).
  startup_rate:     { n: 'Startup Rate (SUR)', m: 'How fast power is changing, in decades per minute — positive is rising. The rate indication the approach to criticality is flown on.', u: 'DPM' },
  charging_flow:    { n: 'Charging Flow', m: 'CVCS flow being pumped INTO the primary (make-up). Balanced against letdown to hold pressurizer level.', u: '×rated' },
  letdown_flow:     { n: 'Letdown Flow', m: 'CVCS flow being drawn OUT of the primary through the letdown orifices. Balanced against charging.', u: '×rated' },
  seal_injection_flow: { n: 'RCP Seal Injection Flow', m: 'Seal-injection water actually delivered to the Reactor Coolant Pump seals, as read by its flow instrument. Zero when the charging pump is stopped, power is lost or CVCS is isolated, so it reads what the seals receive, not what the charging demand asks for.', u: '×rated' },
  boron_analyzer:   { n: 'Boron Concentration (lab sample)', m: 'Boron concentration in the primary coolant, from a chemistry sample — NOT a live board indication. Real plants sample; they do not trust an online boronometer. Take a sample to refresh it.', u: 'ppm' },
  governor_valve:   { n: 'Turbine Governor Valve', m: 'Position of the turbine governor valve — how much steam the turbine is being allowed to take.', u: '%' },
  steam_dump_valve: { n: 'Steam Dump Valve', m: 'Position of the steam dump (turbine bypass) to the condenser — the heat sink when the turbine cannot take the steam.', u: '%' },
  sg_steam_flow:    { n: 'Total Steam Flow', m: 'TOTAL flow leaving the steam generator on the main steam line — turbine plus dump plus safeties. This is the number feedwater must match; the turbine-only Steam Flow reads ~0 when the dump is carrying the plant.', u: '×rated' },
  sg_level_wide:    { n: 'Steam Generator Level (wide range)', m: 'Steam-generator level on the WIDE-range scale — stays on scale during heatup, cooldown and post-trip drain, where the narrow range pegs.', u: '%' },
  condensate_flow:  { n: 'Condensate Flow', m: 'Flow from the condensate pump feeding the main feedwater pump suction. No condensate, no main feed.', u: '×rated' },
  afw_flow:         { n: 'Auxiliary Feedwater Flow', m: 'Flow delivered by the auxiliary feedwater (AFW) pumps — the post-trip heat sink when main feed is gone.', u: '×rated' },
  afw_discharge_pressure: { n: 'AFW Discharge Pressure', m: 'Auxiliary-feedwater pump discharge pressure. Pumps can run against shut valves: pressure up, flow zero (the TMI-2 trap).', u: 'MPa' },
  hpi_flow:         { n: 'Emergency Injection Flow', m: 'Flow delivered by the merged HPI/LPI emergency injection system.', u: '×rated' },
  hpi_discharge_pressure: { n: 'Emergency Injection Discharge Pressure', m: 'HPI/LPI pump discharge pressure — read with flow to tell "running but blocked" from "running and delivering".', u: 'MPa' },
  accumulator_flow: { n: 'Accumulator Flow', m: 'Flow from the passive safety-injection accumulators, which discharge on their own once primary pressure falls below their cover-gas pressure.', u: '×rated' },
  primary_leak_flow:{ n: 'Primary Leak Rate', m: 'Indicated leakage out of the primary system.', u: '×rated' },
  rcs_flow:         { n: 'RCS Loop Flow', m: 'Reactor coolant flow through the loop, percent of rated, from the elbow taps on the crossover-leg elbow (a differential-pressure measurement — nothing is inserted into the flow path). This is the channel the low-flow reactor trip reads, so it can lag, drift or fail like any other transmitter.', u: '%' },
  // Instruments added between the 2026-07-31 regeneration and #387 — they were live in
  // the engine but absent here, so the Failures-tab picker could not offer them (and a
  // bare regeneration would have printed raw ids as names, the I-12 failure re-run).
  pzr_spray_flow:   { n: 'Pressurizer Spray Flow', m: 'Flow through the pressurizer spray line, percent of the line\'s maximum — cold-leg water sprayed into the steam space to condense steam and lower pressure. Zero with the valve shut; pinned at zero when the RCPs that drive it are off.', u: '%' },
  containment_pressure: { n: 'Containment Pressure', m: 'Containment building pressure. Sits at atmospheric on a healthy plant; rises when a break or open relief valve discharges into the building — the direct evidence that primary inventory is leaving through a containment-side hole (a tube rupture bypasses it into the steam generator instead).', u: 'MPa' },
  prt_pressure: { n: 'Relief Tank Pressure', m: 'Pressurizer relief tank pressure, measured above containment. About 3 psig normally; it climbs while the PORV or a code safety valve discharges into the tank and holds after, until the automatic spray starts at 200 °F (93.3 °C). The rupture disc blows at 100 psig and the tank then vents to containment, so a sudden drop with containment pressure rising means the disc has gone. A sealed tank in a pressurized building reads negative.', u: 'MPa' },
  prt_temp:         { n: 'Relief Tank Temp', m: 'Pressurizer relief tank water temperature. 120 °F (48.9 °C) at every start; it rises with every PORV or safety lift. PRT HI TEMP comes in at 200 °F (93.3 °C), the end of one design discharge, and the automatic spray starts with it and runs until 120 °F (48.9 °C).' },
  cst_level:        { n: 'CST Level', m: 'Water in the condensate storage tanks, as a percent of their capacity. Aux feed draws from them, hotwell makeup comes from them and hotwell reject goes back to them. CST LVL LO comes in at 40.6 %, the technical-specification minimum kept for aux feed.', u: '%' },
  hotwell_level:    { n: 'Hotwell Level', m: 'Water in the condenser hotwell, as a percent of the gauge span. Condensed turbine and dump steam fill it and main feed draws from it; steam the safeties, the relief valve or a break vent leaves the plant. Normal is 50 %, the band 43.75-58.3 %. Below 5 % the feed pumps lose suction.', u: '%' },
  containment_temp: { n: 'Containment Temperature', m: 'Containment atmosphere temperature. A steam release drives it with pressure (the atmosphere runs at the steam\'s saturation temperature); the channel is slow — a building RTD, not a pipe probe.', u: '°C' },
  containment_sump_level: { n: 'Containment Sump Level', m: 'Water level in the containment sump, from a float gauge. Break liquid and condensed spray drain here, so a rising sump with falling pressurizer level is the inventory-balance confirmation of a containment-side leak.', u: '%' },
  core_exit_temp:   { n: 'Core-Exit Temperature', m: 'Core-exit thermocouple reading — the post-TMI inadequate-core-cooling channel. Equals the bulk hot-leg reading on a covered core; climbs above it when the core uncovers and the exit reads superheated steam instead of water.', u: '°C' },
  pzr_level_dev:    { n: 'Pressurizer Level Deviation', m: 'Indicated pressurizer level MINUS the programmed level for the current Tavg. Load changes move level and program together, so this stays near zero through them — a sustained deviation is an inventory signal (leak or unmatched charging/letdown), which an absolute level alarm cannot separate from a load swing.', u: '%' },
  rod_limit_margin: { n: 'Rod Insertion Limit Margin', m: 'Control-bank steps remaining above the rod insertion limit — the shutdown-authority-remaining signal the ROD LIMIT LO annunciator reads. Reads full scale when the limit does not apply.', u: 'steps' },
  tavg_rate:        { n: 'Heatup/Cooldown Rate', m: 'Rate of change of indicated Tavg, damped to the hourly scale the Tech-Spec-class 100 °F/hr limit is written in. After a trip from full power it reads past the alarm for about three minutes while the coolant really does cool fast; a sustained overcooling holds it there.', u: '°C/hr' },
  tref:             { n: 'Tref (Tavg Program)', m: 'The average coolant temperature the plant is programmed to hold at the present turbine load: 547 °F with no load, rising to 580 °F at full load. Not a sensor — it follows the load.', u: '°C' },
  tavg_tref_dev:    { n: 'Tavg − Tref (ΔREF)', m: 'Indicated Tavg minus its program. Zero is on program; positive means the coolant is hotter than the load calls for, which is what the steam dump and your rod moves act on. A failed Tavg transmitter moves it. TAVG DEV LO / HI come in at 20 °F (11.1 °C) either side, Mode 1/2 with the turbine latched.', u: '°C' },
  loop_delta_t:     { n: 'Loop ΔT', m: 'Indicated hot-leg minus cold-leg temperature, percent of rated ΔT — the power-as-the-coolant-sees-it signal the OTΔT/OPΔT protection compares against its computed setpoints.', u: '%' },
  otdt_setpoint:    { n: 'OTΔT Setpoint', m: 'The overtemperature-ΔT trip line, computed live from indicated Tavg and pressure — it moves as the plant moves, which is the point: it protects the DNB limit wherever the plant currently sits.', u: '%' },
  opdt_setpoint:    { n: 'OPΔT Setpoint', m: 'The overpower-ΔT trip line, computed live from indicated Tavg — the linear-power (fuel melt) companion to OTΔT.', u: '%' },
  otdt_margin:      { n: 'OTΔT Margin', m: 'OTΔT setpoint minus loop ΔT, percent of rated ΔT. Trips at zero; rod stop at the 3 % offset. Because both sides are computed from indicated channels, a failed transmitter moves this exactly as it would in a real protection rack.', u: '%' },
  opdt_margin:      { n: 'OPΔT Margin', m: 'OPΔT setpoint minus loop ΔT, percent of rated ΔT. Trips at zero; rod stop at the 3 % offset.', u: '%' },
  adv_valve:        { n: 'Atmospheric Dump Valve Position', m: 'Position of the atmospheric dump valve (ADV) — the steam path to atmosphere that carries decay heat when the condenser is unavailable. The board\'s indication of where the secondary heat sink actually is.', u: '%' },
  ctmt_h2:          { n: 'Containment Hydrogen Concentration', m: 'Hydrogen concentration in the containment atmosphere, volume percent, from a slow sampling analyzer. Nonzero only when an overheated core has been oxidizing AND the primary is discharging into the building. The lower flammability limit is 4.1 volume percent.', u: '% vol' },
};

// ============================================================ extraction
// PER-PLANT OVERRIDES, because instrument ids COLLIDE ACROSS PLANTS and `IND` is keyed by id
// alone — so one plant's wording silently describes another plant's component. `steam_pressure`
// is a steam DRUM on the RBMK and a steam GENERATOR on the PWR, and the RBMK's entry won: the
// PWR reference read "Steam-Drum Pressure" for a plant that has no drum, a word that appears
// nowhere in the PWR manual set. Latent for as long as the text was only used by the Failures
// tab's picker; surfaced 2026-08-09 when the Indications tab began showing `measures` to the
// player. A per-plant entry wins over the shared table.
var IND_PLANT = {
  pwr: {
    steam_pressure: { n: 'Steam Generator Pressure',
      m: 'Secondary steam pressure at the steam generator. It sets the temperature the primary is rejecting its heat into, so it is what average coolant temperature ultimately rides on — open the turbine valves, this falls, the gradient across the tubes widens, and the reactor follows without a rod moving.',
      u: 'MPa' },
  },
};
function buildIndications(cfg, prot, plant) {
  var out = [], specs = cfg.instruments, per = (plant && IND_PLANT[plant]) || {};
  for (var id in specs) {
    if (id === 'status') continue; var s = specs[id]; if (!s || typeof s !== 'object') continue;
    var d = per[id] || IND[id] || { n: id, m: id, u: '' };
    out.push({ id: id, name: d.n, measures: d.m, unit: d.u, range: s.range || null, lag_s: s.lag != null ? s.lag : null,
      derived: !!s.computed, boolean: !!s.boolean, alarms: prot.alarms.filter(function (a) { return a.instrument === id; }).map(function (a) { return a.id; }) });
  }
  return out;
}

// PWR: reference-only stub. The PWR operator's manual is the Manuals/*.md set
// (packed by tools/pack_manuals.js → RD.MANUAL_MD) — the generated profile was
// retired so there is exactly ONE PWR manual. The stub keeps only what the app
// consumes outside the manual overlay: instrument display names for the
// Failures tab's advanced-instrument picker.
function buildPwrStub() {
  return {
    id: 'pwr', plant: 'pwr', design_version: null,
    name: 'Pressurized Water Reactor (PWR)',
    reference_only: true,
    indications: buildIndications(RD.PWR_CONFIG, RD.PWR_CONFIG.protection, 'pwr'),
  };
}

var MANUAL = {
  _generated: 'by tools/gen_manual_reference.js — do not hand-edit; re-run after engine/config changes',
  pwr: buildPwrStub(),
};
var body = ';(function (RD) {\n  "use strict";\n  RD.MANUAL = ' + JSON.stringify(MANUAL, null, 2).replace(/\n/g, '\n  ') + ';\n})(globalThis.RD || (globalThis.RD = {}));\n';
fs.writeFileSync(path.join(__dirname, '..', 'ui', 'manual_data.js'), body);
console.log('Wrote ui/manual_data.js (' + (body.length / 1024).toFixed(1) + ' KB)');
console.log('  pwr: reference-only stub (' + MANUAL.pwr.indications.length + ' indications — full manual is Manuals/*.md via pack_manuals.js)');
