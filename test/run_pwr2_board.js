/*
 * run_pwr2_board.js — the BOARD DRIVER over the PWR2 engine, headless (issue #506).
 *
 * The owner's second playtest reported ten systems of dead buttons, frozen pumps and a
 * power tile pinned red — and NO gate stood between the pwr board wiring and the pwr2
 * shell: verify_board_check mounts the board over pwr1 only, and the pwr2 gates stop at
 * the shell's own surface. This runner drives RD.PwrBoardDriver against a REAL pwr2
 * SimulationService with no browser (the run_inspect pattern: window = global, a tiny
 * document stub), so every seam #506 broke is pinned at the layer that broke:
 *
 *   1. THE NO-ORPHAN SWEEP (DESIGN_CRITERIA Q4 as a check): every button item on the doc
 *      either has a live press handler whose command is ACKNOWLEDGED (ok / blocked / error
 *      WITH a message — the app surfaces all three since the #505 fix), is a momentary rod
 *      drive, or reads DISABLED. A press that silently does nothing is the defect class.
 *   2. Pump props are NUMBERS — the RCP froze because a missing flow_pct made the spin
 *      speed NaN, and NaN froze the impeller AND darkened its pipe ports.
 *   3. The power tile carries the AUTHORED bands — the 25 % startup trip must not read as
 *      armed out of a kernel that carries no trips ("TRIP 25%" at 99.8 % power, measured).
 *   4. The payload fixes land THROUGH the stack: STOP secures HPI, heater MANUAL holds,
 *      letdown lamps latch, dump CLOSED reads, charging OFF reads.
 *   5. THE TRIP RIDE (#509/#512): an ENGINE-owned automatic trip must reach the kernel's
 *      rps latch (before the mirror, resetRps returned null for ever); a securing click
 *      inside the sourced 45-60 s reset window refuses OUT LOUD with the time remaining,
 *      and AFTER the relay ONE click resets the function and secures the pump — signal
 *      present or not (the WTSM 12.3.2.3 circuit; what keeps a deliberate TMI-style
 *      termination reachable). RPS RESET is trip-only. The AFW block valve round-trips;
 *      charging OFF zeroes the FLOW; the #511 valves (MSIV, accumulator) are OPERABLE
 *      machinery — the MSIV trips the turbine, the accumulator valve carries its
 *      at-power administrative lock.
 *
 * Injection self-test: the kernel merge/mirror, the reset snapshot patch and two payload
 * mappers are reverted from source and the matching checks must go red — a check born
 * beside its fix is not green until it has been made to fail (house rule).
 *
 *   node test/run_pwr2_board.js
 */
'use strict';
var fs = require('fs');
var path = require('path');
var MUT = require('./mut_flags.js');   /* requireCleanRun (#644); this runner takes no --mut flags */
var SRC = path.join(__dirname, '..', 'engines', 'pwr2');

global.window = global;
/* the driver touches the DOM only inside mount/popup paths this gate never renders; the
 * stub answers just enough for load + closePop */
function el() {
  return { style: {}, classList: { add: function () {}, remove: function () {}, toggle: function () {} },
           setAttribute: function () {}, removeAttribute: function () {}, appendChild: function () {},
           removeChild: function () {}, addEventListener: function () {}, remove: function () {} };
}
global.document = {
  createElement: el, createElementNS: el,
  getElementById: function () { return null; },
  querySelector: function () { return null; },
  querySelectorAll: function () { return []; },
  addEventListener: function () {}, removeEventListener: function () {},
  body: el(), head: el()
};

require(path.join(__dirname, '..', 'engines', 'load_mode.js'));
require(path.join(__dirname, '..', 'engines', 'pwr', 'pwr_config.js'));
require(path.join(__dirname, '..', 'layers', 'control', 'control_kernel.js'));
require(path.join(__dirname, '..', 'layers', 'control', 'pwr_control.js'));
require(path.join(__dirname, '..', 'engines', 'pwr', 'pwr_instruments.js'));
['pwr2_water', 'pwr2_vtable', 'pwr2_geometry', 'pwr2_core', 'pwr2_loop', 'pwr2_kinetics',
 'pwr2_fuel', 'pwr2_reactor', 'pwr2_sources', 'pwr2_sg', 'pwr2_turbine', 'pwr2_relief',
 'pwr2_condenser', 'pwr2_cvcs', 'pwr2_eccs', 'pwr2_afw', 'pwr2_damage', 'pwr2_protection',
 'pwr2_pressurizer', 'pwr2_dumpctl', 'pwr2_break', 'pwr2_containment', 'pwr2_rhr',
 'pwr2_true_state', 'pwr2_instruments', 'pwr2_feedwater', 'pwr2_engine', 'pwr2_shell'
].forEach(function (f) { require(path.join(SRC, f + '.js')); });
require(path.join(__dirname, '..', 'layers', 'instructor_layer.js'));
require(path.join(__dirname, '..', 'layers', 'simulation_service.js'));
require(path.join(__dirname, '..', 'ui', 'manual_procedures.js'));   /* the TMI-2 polisher step */
require(path.join(__dirname, '..', 'ui', 'diagram', 'board', 'pwr_board_data.js'));
require(path.join(__dirname, '..', 'ui', 'diagram', 'board', 'board_h.js'));
require(path.join(__dirname, '..', 'ui', 'diagram', 'board', 'std_pipe.js'));   /* the real colours and the real easer */
var WIRING_PATH = path.join(__dirname, '..', 'ui', 'diagram', 'board', 'pwr_board_wiring.js');
require(WIRING_PATH);
require(path.join(__dirname, '..', 'ui', 'diagram', 'board', 'pwr_simple_board.js'));   /* its start lineup only (#576) */
require(path.join(__dirname, '..', 'ui', 'diagram', 'board', 'components', 'comp_steam_generator.js'));
require(path.join(__dirname, '..', 'ui', 'diagram', 'board', 'components', 'comp_pump.js'));
require(path.join(__dirname, '..', 'ui', 'diagram', 'board', 'components', 'comp_reactor_vessel.js'));
require(path.join(__dirname, '..', 'ui', 'diagram', 'board', 'components', 'comp_porv.js'));   /* built in a fake DOM, buildSG() */

var RD = globalThis.RD;
var BOLD = '[1m', RED = '[31m', GREEN = '[32m', RST = '[0m';
var nPass = 0, nFail = 0;
function ck(name, cond, note) {
  var ok = !!cond;
  if (ok) nPass++; else nFail++;
  console.log((ok ? '  ' + GREEN + 'PASS' + RST + '  ' : '  ' + RED + 'FAIL' + RST + '  ') + name +
    (note ? '  -- ' + note : ''));
  return ok;
}
function head(s) { console.log('\n' + BOLD + s + RST); }
function CS0(sn) { return (sn && sn.control_state) || {}; }
function IN0(sn) { return (sn && sn.instruments) || {}; }

/* ---- the live plant + the app-shaped cmd path -------------------------------------------- */
function mkWorld(ic) {
  var svc = new RD.SimulationService({ seed: 0xB0A2D });
  svc.selectPlant('pwr2', ic || 'hot_full_power', null, undefined);
  svc.running = true; svc.timeAcceleration = 10; svc.attentionStops = false;
  var snap = null;
  var log = [];                                   /* every command's fate, app-cmd()-shaped */
  function cmd(c) {
    var r;
    try { r = svc.handleCommand(c); }
    catch (e) { r = { type: 'error', code: 'COMMAND_ERROR', message: String(e && e.message || e) }; }
    log.push({ action: c && c.action, result: r });
    return r;
  }
  function tick(n) { for (var i = 0; i < (n || 1); i++) snap = svc.tick(); return snap; }
  tick(10);                                       /* 10 s at 10x — the settled IC needs no more */
  var world = { svc: svc, cmd: cmd, tick: tick, log: log, snap: function () { return snap; } };
  bindWorld(world);
  return world;
}

/* POINT THE DRIVER AT A WORLD. Extracted so that a check needing a SECOND plant can put the
 * first one back — the driver keeps ONE ctxRef, and the section-header note above records what
 * leaving it pointed at the newcomer costs (five "silent" buttons in the no-orphan sweep,
 * measured, twice: once when that note was written and again by #598 item 11's Mode 5 check). */
function bindWorld(world) {
  RD.PwrBoard = { lastSnapshot: world.snap };
  /* `protection` is the RUNNING plant's config (#556) — the same accessor ui/app.js passes at
   * mount. Without it the board falls back on RD.PWR_CONTROL.protection, the retired plant's
   * table captured at script load, and the pressurizer tile's alarm edges are 8 points out. */
  RD.PwrBoardDriver.onMount(global.document, {
    cmd: world.cmd, units: function (u) { return u === undefined ? bindWorld.units : u; },
    protection: function () { return world.svc.layer && world.svc.layer.config; }
  }, {});
}

/* ---- a tiny fake DOM, just enough to BUILD comp_steam_generator.js and read back what it drew.
 * The component is an IIFE over window.RD that needs h(), uid(), StdPipe.createKit/phaseTempColor/
 * watchScale and RD.BoardH.softGlow. phaseTempColor here is a TAGGED fake: the colour string names
 * the phase and the temperature it was asked for, so "steam ignores the temperature ramp" is a
 * string comparison rather than a guess at RGB. */
function fakeNode(tag, attrs) {
  var n = { tag: tag, attrs: {}, style: { setProperty: function () {} }, children: [], nodeType: 1, parent: null };
  Object.keys(attrs || {}).forEach(function (k) { if (k !== 'style') n.attrs[k] = attrs[k]; });
  if (attrs && attrs.style) Object.keys(attrs.style).forEach(function (k) { n.style[k] = attrs.style[k]; });
  n.setAttribute = function (k, v) { n.attrs[k] = v; };
  n.getAttribute = function (k) { return n.attrs[k] != null ? String(n.attrs[k]) : null; };
  n.removeAttribute = function (k) { delete n.attrs[k]; };
  n.appendChild = function (c) { c.parent = n; n.children.push(c); return c; };
  n.removeChild = function (c) { var i = n.children.indexOf(c); if (i >= 0) n.children.splice(i, 1); return c; };
  Object.defineProperty(n, 'firstChild', { get: function () { return n.children[0] || null; } });
  Object.defineProperty(n, 'lastChild', { get: function () { return n.children[n.children.length - 1] || null; } });
  Object.defineProperty(n, 'childNodes', { get: function () { return n.children; } });
  Object.defineProperty(n, 'nextSibling', { get: function () {
    if (!n.parent) return null; var i = n.parent.children.indexOf(n); return n.parent.children[i + 1] || null; } });
  return n;
}
function fakeH(tag, attrs) {
  var n = fakeNode(tag, attrs);
  (function add(list) {
    list.forEach(function (c) {
      if (c == null || c === false) return;
      if (Array.isArray(c)) return add(c);
      if (typeof c === 'string' || typeof c === 'number') { n.text = String(c); return; }
      n.appendChild(c);
    });
  })(Array.prototype.slice.call(arguments, 2));
  return n;
}
function fakeWalk(n, fn) { fn(n); n.children.forEach(function (c) { fakeWalk(c, fn); }); }
/* the pipe kit as a component sees it, colours tagged: `mix0.90@320` is 90 % steam in 320 C water. The marks themselves are graded
 * on the real kit, in run_pwr2_board_art. */
function fakeKit(extra) {
  var tag = function (ph, t) { return { bore: ph + '@' + t, flow: ph + '~' + t }; }, no = function () {};
  var kit = { flange: function () { return fakeNode('g'); }, flowLine: function () { return fakeH('polyline'); }, sheen: function () { return fakeH('g'); }, setFlowSpeed: no, SIZES: { large: 12, medium: 8 }, DASH_CYCLE_S: 1,
    pipe: function () { return fakeH('g', null, [fakeH('polyline'), fakeH('polyline'), fakeH('polyline')]); } };
  return Object.assign({ createKit: function () { return kit; }, watchScale: function () { return function () {}; }, phaseTempColor: tag,
    fluidAt: function (ph, t, v) { return ph === 'water' && v > 0 ? tag('mix' + v.toFixed(2), t) : tag(ph, t); },
    settledAt: function (t, v, k) { return Object.assign(window.StdPipe.settledAt(t, v, k), { body: (v > 0 ? 'mix' + v.toFixed(2) : 'water') + '@' + t }); },   // its layers are real, a part drawn in one colour is tagged
    steamShare: window.StdPipe.steamShare, pointsAttr: window.StdPipe.pointsAttr, BUBBLE: window.StdPipe.BUBBLE, dress: no, follow: no, seat: no,
    streakPath: function () { return fakeH('g', { 'data-role': 'streaks' }); },
    /* what a machine draws its own streams with, real (2026-12-27); a mark's colour is the tag of its water with `+` */
    STEAM: window.StdPipe.STEAM, steamFlow: window.StdPipe.steamFlow, frothAt: window.StdPipe.frothAt, measure: window.StdPipe.measure, apart: window.StdPipe.apart, comets: window.StdPipe.comets, tailOf: window.StdPipe.tailOf,
    markOf: function (c) { return c + '+'; }, LANES: window.StdPipe.LANES, lane: function () { return null; }, beat: function () { return no; } }, extra || {});
}
function buildSG() {
  var comp = RD.BoardComps && RD.BoardComps['Steam Generator'];
  if (!comp) return null;
  RD.BoardH = RD.BoardH || {};
  RD.BoardH.softGlow = function () { return { def: fakeNode('g'), paint: 'glow', setColor: function () {} }; };
  var uidN = 0;
  var env = { h: fakeH, uid: function (b) { return b + '_' + (++uidN); }, StdPipe: fakeKit() };
  var inst = comp.build({}, env);
  var all = [];
  fakeWalk(inst.el, function (n) { all.push(n); });
  var waterId = null;
  all.forEach(function (n) { if (n.tag === 'linearGradient' && /^sgWater/.test(n.attrs.id)) waterId = n.attrs.id; });
  var tubeGrad = all.filter(function (n) { return n.tag === 'linearGradient' && /^sgTube_/.test(n.attrs.id); })[0];
  return {
    inst: inst, all: all,
    waterRect: all.filter(function (n) { return n.tag === 'rect' && n.attrs.fill === 'url(#' + waterId + ')'; })[0],
    tubeStopNodes: tubeGrad.children,
    bracket: all.filter(function (n) { return n.attrs && n.attrs['data-sg-nr-bracket']; })[0]
  };
}

function buildVessel() {
  var comp = RD.BoardComps && RD.BoardComps['Reactor Vessel v2'];
  if (!comp) return null;
  RD.BoardH = RD.BoardH || {};
  RD.BoardH.softGlow = function () { return { def: fakeNode('g'), paint: 'glow', setColor: function () {} }; };
  var uidN = 0;
  var env = { h: fakeH, uid: function (b) { return b + '_' + (++uidN); }, onControl: function () {}, StdPipe: fakeKit() };
  var inst = comp.build({}, env);
  var all = []; fakeWalk(inst.el, function (n) { all.push(n); });
  function byAttr(k) { return all.filter(function (n) { return n.attrs && n.attrs[k]; })[0]; }
  var froth = byAttr('data-rv-froth');
  return { inst: inst, all: all, froth: froth,
           glowIdx: all.indexOf(all.filter(function (n) { return n.attrs && n.attrs['class'] === 'rv-core-pulse'; })[0]),
           frothIdx: all.indexOf(froth) };
}

function buildPump() {
  var comp = RD.BoardComps && RD.BoardComps['Pump'];
  if (!comp) return null;
  var uidN = 0;
  var env = { h: fakeH, uid: function (b) { return b + '_' + (++uidN); }, onControl: function () {},
    StdPipe: fakeKit({ phaseTempColor: function () { return { bore: '#102030' }; }, fluidAt: function (p, t, v) { return { bore: v ? '#203040' : '#102030' }; } }) };
  var inst = comp.build({}, env);
  var all = []; fakeWalk(inst.el, function (n) { all.push(n); });
  return { inst: inst, svg: all.filter(function (n) { return n.tag === 'svg'; })[0],
           arcs: all.filter(function (n) { return n.attrs && n.attrs['data-rcp-cav-arcs']; })[0],
           ring: all.filter(function (n) { return n.attrs && n.attrs['data-rcp-cav-ring']; })[0] };
}

function runSuite(quietRec) {
  var D = RD.PwrBoardDriver;
  var w = mkWorld();
  var rec = quietRec || null;
  function q(name, cond, note) { if (rec) { rec.push({ ok: !!cond }); return !!cond; } return ck(name, cond, note); }

  /* ---- 1. pump props are numbers ---------------------------------------------------------- */
  if (!rec) head('PUMP PROPS  [the spin speed must be a number — NaN froze the RCP, #506.5]');
  var pumpIds = ['imrobpq4a70', 'imrqvzbd9hd', 'imrobph7xrq', 'imrqp87ueqb', 'imrobnzlha1'];
  var badPump = [];
  pumpIds.forEach(function (id) {
    var p = D.compProps({ id: id }, w.snap());
    if (!p || typeof p.running !== 'boolean' ||
        (p.speed != null && !isFinite(p.speed))) badPump.push(id + '=' + JSON.stringify(p && p.speed));
  });
  q('every pump prop is finite (running boolean, speed number-or-null)', badPump.length === 0,
    badPump.join(',') || 'rcp speed ' + D.compProps({ id: 'imrobpq4a70' }, w.snap()).speed.toFixed(2));


  /* ---- 1b. THE ECCS PUMP ON THE RHR BRANCH (#699) ------------------------------------------
   * RHR has no pump of its own — it is a suction alignment on this shared ECCS train — and the
   * impeller keyed on injection flow, which is zero on a cooldown. So the ONE pump on the mimic
   * was drawn STOPPED through the whole of Mode 4 and Mode 5, the back half of the authored
   * round trip. Measured on the shipped wiring: cold_shutdown, RHR aligned, HX split 25 %,
   * `rhr_active` true, `eccs_mode` 'rhr', `hpi_flow` 0, `pumpProps` running FALSE.
   *
   * TWO CHECKS, AND THE SECOND IS THE LOAD-BEARING ONE. Gating on the alignment BUTTON would
   * satisfy the first and re-create the defect #350 items 7/13/15 took out of three other pumps
   * — a rotor turning on a dead bus. So the blackout leg asserts the impeller stops WHILE
   * `rhr_valve_open` is still true: the valve does not move in a blackout, only the power does,
   * which makes the two signals separable in exactly the way a commanded-flag regression is not. */
  if (!rec) head('ECCS PUMP / RHR  [RHR is an alignment on the ECCS train — the impeller must follow DELIVERY, #699]');
  var wRhr = mkWorld('cold_shutdown');
  wRhr.cmd({ action: 'set_rhr', active: true }); wRhr.tick(5);
  wRhr.cmd({ action: 'set_rhr_hx', pct: 25 }); wRhr.tick(20);
  var sRhr = wRhr.snap(), pRhr = D.compProps({ id: 'imrobnzlha1' }, sRhr);
  var hpiRhr = sRhr.instruments.hpi_flow || 0;
  q('the ECCS pump TURNS on a shutdown cooldown with no injection at all',
    !!(pRhr && pRhr.running) && hpiRhr <= 1e-4 &&
    sRhr.instruments.rhr_running === true && (sRhr.control_state || {}).eccs_mode === 'rhr',
    'running ' + (pRhr && pRhr.running) + ', speed ' + (pRhr && pRhr.speed) +
    ', hpi_flow ' + hpiRhr + ', eccs_mode ' + (sRhr.control_state || {}).eccs_mode);

  /* #934: RHR holds the mode word, so the ECCS lamps and lines must not read it. */
  wRhr.cmd({ action: 'set_hpi', active: true }); wRhr.tick(20);
  var sSt = wRhr.snap(), on = function (id) { return D.buttonActive({ id: id }, sSt); };
  q('START with RHR aligned lights START, not STOP, and draws the injection, with MODE still rhr',
    on('imrldymb837') === true && on('imrldz0wqds') === false && sSt.instruments.hpi_flow > 1e-4 &&
    D.compProps({ id: 'ims3x01kvp4' }, sSt).legC === 'in' && sSt.control_state.eccs_mode === 'rhr',
    'START ' + on('imrldymb837') + ', STOP ' + on('imrldz0wqds') + ', hpi_flow ' + sSt.instruments.hpi_flow + ', ' + sSt.control_state.eccs_mode);
  wRhr.cmd({ action: 'set_hpi', active: false }); wRhr.tick(10);

  wRhr.cmd({ action: 'inject_failure', failure_id: 'station_blackout' }); wRhr.tick(30);
  var sBo = wRhr.snap(), pBo = D.compProps({ id: 'imrobnzlha1' }, sBo);
  q('...and it STOPS on a dead bus, with the suction valve still showing OPEN (the discriminator)',
    !!(pBo && pBo.running === false) && sBo.instruments.rhr_valve_open === true &&
    sBo.instruments.rhr_running === false,
    'running ' + (pBo && pBo.running) + ', rhr_valve_open ' + sBo.instruments.rhr_valve_open +
    ', rhr_running ' + sBo.instruments.rhr_running);
  bindWorld(w);                    /* PUT THE DRIVER BACK — see bindWorld and the note above */

  /* ---- 2. the power tile ------------------------------------------------------------------ */
  if (!rec) head('POWER TILE  [the startup trip is blocked here, #506.7]');
  var tile = D.compProps({ id: 'imrzl4b7g9m' }, w.snap());
  q('power tile shows the at-power bands, red at the 115 % trip, not the startup window',
    tile && tile.tripHi === Math.round(globalThis.RD.pwr2.protection.RPS.hi_flux_hi_frac * 100) && tile.max > 100 && tile.note !== 'TRIP 25%',
    tile && ('tripHi ' + tile.tripHi + ', max ' + tile.max.toFixed(0) + ', note ' + JSON.stringify(tile.note)));

  /* ---- 2b. THE SCALES AND BANDS COME FROM THIS PLANT (#557, #556) -------------------------
   * Both defects are the board holding its own second copy of a plant constant, and both were
   * invisible to every gate: nothing cross-checked a rendered gpm against delivered kg/s, and
   * the only band assertion in this file was on the power tile. */
  if (!rec) head('DNB / OTdT MARGIN  [the gauge and the trip are ONE equation, #561]');
  /* The reused pwr instrument layer drew this gauge from the retired plant's fitted DNB surface
   * (rated delta-T 33.0 degC, margin 8.0 degC, factor 0.60 — the last two UNVERIFIED) while this
   * plant's trip uses the sourced Ginna Table 15.0-7 coefficients on a 31.1 degC split. MEASURED
   * before the fix: board overtemperature setpoint 122.91 % against the plant's 132.21 %, and on
   * a depressurization the tile went RED 356 s before the trip with 13.70 margin points still
   * standing — while the OTdT ROD STOP annunciator, which reads this same channel, latched 436 s
   * early. Asserted at the SETPOINT, not the margin: the margin also carries instrument lag, and
   * a band loose enough to absorb lag would absorb the defect too.
   *
   * FIRST in this section, on the plant as mkWorld left it. A SECOND mkWorld() here would have
   * been the natural way to get a pristine plant and is a trap: onMount rebinds the driver's
   * single ctxRef, so every later press in the FIRST world routes its command into the second
   * world's log — measured, it reds the no-orphan sweep with five "silent" buttons that were
   * working fine. */
  var rpD = w.svc.engine.eng.rpsReport || {};
  var sD = w.snap(), otRow = null, opRow = null;
  (rpD.functions || []).forEach(function (f) {
    if (f.id === 'ot_delta_t') otRow = f; if (f.id === 'op_delta_t') opRow = f;
  });
  /* 2 points of slack, and it is INSTRUMENT LAG, not tolerance: the gauge is fed indicated Tavg
   * and pressure (HR1) and the trip reads true values, so on a settled plant they differ by the
   * RTD's residual only. The defect was 9.30 points on the overtemperature setpoint and 7.00 on
   * the overpower one — both far outside this. */
  q('the board\'s overtemperature setpoint is the PLANT\'s, not the retired DNB surface',
    otRow && Math.abs(sD.instruments.otdt_setpoint - otRow.setpoint * 100) < 2.0,
    otRow && ('board ' + sD.instruments.otdt_setpoint.toFixed(2) + ' vs trip ' +
      (otRow.setpoint * 100).toFixed(2)));
  q('the board\'s overpower setpoint is the PLANT\'s sourced K4, not the retired 108 %',
    opRow && Math.abs(sD.instruments.opdt_setpoint - opRow.setpoint * 100) < 2.0 &&
    Math.abs(sD.instruments.opdt_setpoint - 115) < 0.01,
    opRow && ('board ' + sD.instruments.opdt_setpoint.toFixed(2) + ' vs trip ' +
      (opRow.setpoint * 100).toFixed(2)));
  /* And the DENOMINATOR, which is the half a setpoint check cannot see: loop delta-T is
   * normalized on THIS plant's own rated split, not the retired plant's 33.0 degC, so the two
   * channels agree in LEVEL too.
   * ⚠ THE SPLIT IS READ, NOT TYPED (#650). This line and the comment above used to name it as
   * "31.1 degC" — and that constant turned out to be sourced to nothing and 5 % below what the
   * plant reads, so a check whose whole subject is the denominator was quoting the defect in its
   * own title while its assertion, which compares two live channels, was correctly indifferent
   * to it. The number now comes from the one place it is defined. */
  q('loop delta-T is normalized on THIS plant\'s rated split (' +
    RD.pwr2.sources.DESIGN.dt_c.toFixed(2) + ' degC), not the retired 33.0',
    otRow && Math.abs(sD.instruments.loop_delta_t - otRow.value * 100) < 2.0,
    otRow && ('board ' + sD.instruments.loop_delta_t.toFixed(2) + ' vs trip ' +
      (otRow.value * 100).toFixed(2)));

  if (!rec) head('PLANT-PUBLISHED SCALES  [the AFW full scale is this plant\'s, #557]');
  /* Start ONE pump. A single motor-driven pump is the discriminating fixture: at both pumps
   * running the indication is 1.0 and any full scale reads its own value back, so the ratio
   * check would pass against the wrong constant — the vacuous shape #477 records. */
  w.cmd({ action: 'set_afw', active: true, pump: 'mdafw' });
  /* THE THROTTLE MUST BE OPENED, AND THE FIXTURE MUST SAY SO (#562). Delivery stopped being a
   * function of pump state alone the day the flow control valves landed: the `afw_level`
   * channel ships engaged and holds the valve SHUT above its band, so at power this check saw
   * a board correctly rendering 0.0 gpm against an expectation of 86.20 and reddened. That is
   * the fixture being stale, not the board. Take the channel to MANUAL and open the valve so
   * there is a flow to scale at all — a zero indication would make the ratio vacuous. */
  w.cmd({ action: 'set_auto_channel', channel_id: 'afw_level', engaged: false });
  w.cmd({ action: 'set_afw_flow', pct: 100 });
  w.tick(30);
  var sAfw = w.snap();
  var GPM_PER_KGS = 264.172 * 60 / 1000;         /* rho 1000 — pwr2_afw's own convention */
  var eAfw = w.svc.engine.eng;
  /* READ THE PLANT'S OWN DELIVERED FLOW, do not re-derive it. The old form summed the RATED
   * flows of whichever pumps were running — a second copy of the delivery law, which went
   * wrong the moment the law gained a throttle term. That is the same class of defect #557 is
   * about, in the check rather than the board. */
  var trueKgs = (sAfw.true_state.afw_flow_normalized || 0) *
                (RD.pwr2.afw.mdafwRatedKgs() + RD.pwr2.afw.tdafwRatedKgs());
  var trueGpm = trueKgs * GPM_PER_KGS;
  /* ...and the fixture still has to be DISCRIMINATING: one pump only, so the indication is
   * 0.333 rather than 1.0 and a wrong full scale cannot read its own value back (#477). */
  q('the AFW fixture is discriminating — ONE pump, valve open, so the indication is not 1.0',
    Math.abs((sAfw.true_state.afw_flow_normalized || 0) - 1 / 3) < 0.02,
    'afw_flow_normalized ' + (sAfw.true_state.afw_flow_normalized || 0).toFixed(4));
  var rrAfw = D.valueFor({ id: 'imrmstovyli' }, sAfw);
  var shownGpm = rrAfw ? parseFloat(String(rrAfw.text).replace(/[^0-9.\-]/g, '')) : NaN;
  q('AUX FEED WATER FLOW renders the flow the plant DELIVERS, not the retired plant\'s scale',
    isFinite(shownGpm) && trueGpm > 0 && Math.abs(shownGpm / trueGpm - 1) < 0.05,
    'board ' + (isFinite(shownGpm) ? shownGpm.toFixed(1) : '??') + ' gpm vs true ' +
    trueGpm.toFixed(2) + ' gpm (' + trueKgs.toFixed(4) + ' kg/s) = ' +
    (shownGpm / trueGpm).toFixed(3) + 'x');
  q('the plant publishes its own AFW full scale, and it is the sourced rating',
    Math.abs((sAfw.control_state.afw_flow_gpm_full || 0) - RD.pwr2.afw.ratedGpm()) < 1e-9 &&
    Math.abs(RD.pwr2.afw.ratedGpm() - 86.197) < 0.01,
    'control_state.afw_flow_gpm_full = ' + sAfw.control_state.afw_flow_gpm_full);
  w.cmd({ action: 'set_afw', active: false });
  w.cmd({ action: 'set_auto_channel', channel_id: 'afw_level', engaged: true });
  w.tick(5);

  if (!rec) head('AFW PANEL LAMPS + STATUS  [owner playtest 2026-12-09: AUTO "running but its not", STOP "says it\'s in auto"]');
  /* THE SELECTOR (owner, 2026-12-23), pressed through the BOARD's own handlers at hot full power, main feed in service: the pump
   * the fixture above started by hand goes to standby on AUTO, STOP disarms, AUTO arms again. */
  function afLook() { var s = w.snap(); return { st: (D.valueFor({ id: 'ims3xw3vue6' }, s) || {}).text, run: s.instruments.afw_pump_running,
    auto: D.buttonActive({ id: 'imrmssr9ihq' }, s), stop: D.buttonActive({ id: 'imrmssoa137' }, s), arm: (s.automation.esf || {}).afw, sel: s.control_state.afw_auto }; }
  D.onButton({ id: 'imrmssr9ihq' }, {}); w.tick(20);
  var afA = afLook();
  q('AFW AUTO at power, main feed in service: no pump runs, AUTO is lit, STOP is dark, and the status says STANDBY',
    afA.run === false && afA.st === 'STANDBY' && afA.auto === true && afA.stop === false && afA.arm === 'auto' && afA.sel === true, JSON.stringify(afA));
  D.onButton({ id: 'imrmssoa137' }, {}); w.tick(20);
  var afS = afLook();
  q('AFW STOP: no pump runs, STOP lights, AUTO goes dark, the status says SECURED, and the arm is off in the plant',
    afS.run === false && afS.stop === true && afS.auto === false && afS.st === 'SECURED' && afS.arm === 'manual' && afS.sel === false, JSON.stringify(afS));
  D.onButton({ id: 'imrmssr9ihq' }, {}); w.tick(20);

  if (!rec) head('PZR LEVEL TILE  [the trip line is THIS plant\'s, #556]');
  /* AT POWER the at-power permissive P-7 is met, so the 87 % high-level scram is armed and the
   * tile must draw its red edge there — not at the retired table's 100, which put the measured
   * 87.7 % scram inside an AMBER band with 12.3 points of apparent headroom. */
  var pz = D.compProps({ id: 'ims2immon9z' }, w.snap());
  function tripLine(id) { return (w.snap().rps_state.trip_setpoints || []).filter(function (r) { return r.id === id; })[0] || {}; }
  var setp = tripLine('hi_pzr_level').setpoint;
  q('the tile arms at the ENGINE-carried high-level setpoint (87 %), not the static 100',
    pz && pz.tripHi === 87 && setp === 87,
    pz && ('tripHi ' + pz.tripHi + ', published setpoint ' + setp));
  q('no low-level trip band — PWR2 carries no low pressurizer-level scram',
    pz && pz.tripLo === 0, pz && ('tripLo ' + pz.tripLo));
  /* The third edge, unfiled and found while fixing the other two: the tile read the retired
   * table's 25 % low alarm while PWR2's own annunciator fired somewhere else entirely.
   *
   * THE CLAIM CHANGED SHAPE AT #500 (2026-08-29) AND IS NOW STRONGER, not merely renumbered.
   * The old form pinned a NUMBER (17), which any fixed setpoint satisfies by existing; the
   * alarm is program-relative now, so the edge is `program + setpoint` and the thing worth
   * asserting is that it MOVES with the program — a claim the old form could not make and
   * which no static table can pass. */
  var progAtPower = w.svc.engine.getControlState().pzr_level_program_pct;
  var lowSp = (w.svc.layer.config.alarms.filter(function (a) {
    return a.id === 'pzr_level_low'; })[0] || {});
  q('the low ALARM edge is the running plant\'s PROGRAM plus its own deviation setpoint',
    pz && lowSp.instrument === 'pzr_level_dev' && progAtPower != null &&
    Math.abs(pz.alarmLo - (progAtPower + lowSp.setpoint)) < 0.51,
    pz && ('alarmLo ' + pz.alarmLo + ' vs program ' +
      (progAtPower == null ? '?' : progAtPower.toFixed(1)) + ' + ' + lowSp.setpoint));
  /* THE HIGH EDGE, same claim mirrored (#706). It was a fixed 75 % — the absolute PZR LVL HI,
   * which is LIVE (forcing the channel to 76 % lights it) but fifty points above a plant running
   * genuinely high on a 25 % program. The shipped Mode 5 -> Mode 3 heatup ran +20.4 points above
   * program for 11.6 of its 13.4 plant-hours inside that gap. The edge is now the same
   * program-relative construction as the low one, capped by the absolute row so it can never
   * arrive after PZR LVL HI. Asserted as MOVEMENT, not a number, for the #500 reason: a fixed
   * setpoint satisfies a number by existing. The Mode 5 case below is the discriminator. */
  var devHiSp = (w.svc.layer.config.alarms.filter(function (a) {
    return a.id === 'pzr_level_dev_high'; })[0] || {});
  var absHiSp = (w.svc.layer.config.alarms.filter(function (a) {
    return a.id === 'pzr_level_high'; })[0] || {});
  q('the high ALARM edge is the PROGRAM plus its own deviation setpoint, capped by the absolute rung',
    pz && devHiSp.instrument === 'pzr_level_dev' && absHiSp.instrument === 'pzr_level' &&
    progAtPower != null &&
    Math.abs(pz.alarmHi - Math.min(absHiSp.setpoint, progAtPower + devHiSp.setpoint)) < 0.51,
    pz && ('alarmHi ' + pz.alarmHi + ' vs min(' + absHiSp.setpoint + ', program ' +
      (progAtPower == null ? '?' : progAtPower.toFixed(1)) + ' + ' + devHiSp.setpoint + ')'));
  /* AND THE NORMAL BAND MOVES WITH THE PROGRAM TOO (#598 item 11). The authored band is a flat
   * 40-70 %, a FULL-POWER band applied to every mode — so a Mode 3 or Mode 5 plant whose level
   * program is 25 % drew its perfectly-on-program level 15 points BELOW "normal", and the owner
   * read that as "CHARGING in AUTO doesn't try to hold a decent PZR level". Measured: charging
   * in AUTO tracks the program to within 0.11 % in all four initial conditions.
   *
   * The claim is CENTRING, not width: asserted against the plant's published program, never a
   * retyped 57.6 — a check that named the number would pass on the flat 40-70 band at full
   * power, where the program happens to sit inside it. That is why the Mode 5 case below is the
   * discriminator and this one alone would not be enough. */
  q('the NORMAL band is centred on the running plant\'s level PROGRAM, not the authored 40-70',
    pz && progAtPower != null &&
    Math.abs((pz.normLo + pz.normHi) / 2 - progAtPower) < 0.51 && pz.normHi > pz.normLo,
    pz && ('normLo/normHi ' + pz.normLo + '/' + pz.normHi + ' about a program of ' +
      (progAtPower == null ? '?' : progAtPower.toFixed(1)) + ' %'));
  /* THE DISCRIMINATOR, and the check that actually pins the defect. At full power the program
   * (57.6 %) sits INSIDE the authored 40-70 band, so the check above would pass on the shipped
   * bug. Mode 5 is where the two answers separate: program 25 %, authored band 40-70, and the
   * plant holding 25 % drawn below "normal" on its own board. A cold world costs one boot. */
  var wCold = mkWorld('cold_shutdown');
  var pzC = D.compProps({ id: 'ims2immon9z' }, wCold.snap());
  var progCold = wCold.svc.engine.getControlState().pzr_level_program_pct;
  var lvlCold = wCold.snap().true_state.pzr_level_pct;
  bindWorld(w);                    /* PUT THE DRIVER BACK — see bindWorld and the note above */
  q('and at Mode 5 the band follows it DOWN — a plant holding 25 % does not read below normal',
    pzC && progCold != null && Math.abs((pzC.normLo + pzC.normHi) / 2 - progCold) < 0.51 &&
    lvlCold >= pzC.normLo && lvlCold <= pzC.normHi && pzC.normHi < 40,
    pzC && ('Mode 5: level ' + (lvlCold == null ? '?' : lvlCold.toFixed(1)) + ' %, program ' +
      (progCold == null ? '?' : progCold.toFixed(1)) + ' %, band ' + pzC.normLo + '..' +
      pzC.normHi + ' (authored was 40..70)'));
  /* …and the same discriminator for the HIGH ALARM edge (#706). The shipped edge is a fixed 75,
   * which is ALSO what the capped rule returns at any program above 65 — so full power alone
   * cannot tell the two apart once the program is near its ceiling. Mode 5 can: program 25 puts
   * the edge at 35, forty points below the absolute row, and no fixed number reads both. */
  q('and the high alarm edge moves with it — Mode 5 program 25 % puts it at 35, not 75',
    pzC && progCold != null && devHiSp.setpoint != null &&
    Math.abs(pzC.alarmHi - (progCold + devHiSp.setpoint)) < 0.51 && pzC.alarmHi < 40,
    pzC && ('Mode 5: alarmHi ' + pzC.alarmHi + ' against a program of ' +
      (progCold == null ? '?' : progCold.toFixed(1)) + ' % (the absolute rung is ' +
      absHiSp.setpoint + ')'));

  /* PRIMARY PRESSURE TILE (#576c). run_pwr2_board's only band assertion used to be the power
   * tile's, so nothing in the tree ever checked this one against a PWR2 plant — and the half
   * that was wrong is invisible to a source read, because the tile's CENTRE was already live
   * off `pressure_setpoint` while its two HALF-WIDTHS came from `RD.PWR_CONFIG.pressurizer`
   * captured at script load, i.e. the retired engine's -30/+50 psi. Right middle, wrong width.
   *
   * PWR2's ladder is sourced and asymmetric (pwr2_pressurizer CONTROL, WTSM Fig 10.2-3):
   * backup heaters in at -25 psi, spray starting at +25. The tile takes those two edges
   * because each is an actuation the player can see the plant take, which is what the tile's
   * own comment says NORMAL means. Asserted against the PLANT'S numbers, never retyped —
   * retyping them here would be the second copy this whole family of defects is made of. */
  if (!rec) head('PRIMARY PRESSURE TILE  [the control band is THIS plant\'s, #576c]');
  var pr = D.compProps({ id: 'ims2immsvn6' }, w.snap());
  var csP = w.svc.engine.getControlState();
  var PZC = globalThis.RD.pwr2.pressurizer.CONTROL;
  /* the tile's props arrive in its DISPLAY unit (psia); the control state is engine-internal
   * SI (MPa). Converting the setpoint once, here, keeps both sides in the tile's currency. */
  var PSI = 145.0377, spPsi = csP.pressure_setpoint * PSI;
  q('the NORMAL band is the running plant\'s own ladder, not the retired -30/+50 psi',
    pr && csP.pressure_band_psi &&
    Math.abs(pr.normLo - (spPsi + PZC.backup_on_psi)) < 0.1 &&
    Math.abs(pr.normHi - (spPsi + PZC.spray_start_psi)) < 0.1,
    pr && ('normLo/normHi ' + pr.normLo.toFixed(1) + '/' + pr.normHi.toFixed(1) +
      ' psia about a ' + spPsi.toFixed(1) + ' psia setpoint'));
  q('the red edge is the running plant\'s high-pressure trip, not the retired 2384 psi (#933)',
    pr && Math.abs(pr.tripHi - globalThis.RD.pwr2.protection.RPS.hi_pzr_press_psia) < 0.1,
    pr && ('red from ' + pr.tripHi.toFixed(1) + ' psia'));
  /* EVERY OTHER RED AND AMBER EDGE (#916), against the plant's own tables, never retyped. The retired
   * plant's drew power red at 120, SG amber at 85, pressure red under 1800, Tavg red at 635, flow red at 90. */
  var PRPS = globalThis.RD.pwr2.protection.RPS, PSG = globalThis.RD.pwr2.protection.SGLL;
  var tileOf = function (id) { return D.compProps({ id: id }, w.snap()); };
  var sgT = tileOf('ims2imn1nny'), tv = tileOf('ims2immk7ks');
  var sgHi = w.svc.layer.config.alarms.filter(function (a) { return a.id === 'sg_level_high'; })[0].setpoint;
  q('the pressure tile goes red at the low-pressure trip', Math.abs(pr.tripLo - PRPS.lo_pzr_press_psia) < 0.6, 'red under ' + pr.tripLo);
  q('the SG level tile goes amber at its own high alarm and red at the two level trips',
    sgT.alarmHi === sgHi && sgT.normHi <= sgHi && sgT.tripLo === Math.round(PSG.lolo_frac * 100) && sgT.tripHi === Math.round(PSG.hi_hi_frac * 100),
    JSON.stringify([sgT.tripLo, sgT.normHi, sgT.alarmHi, sgT.tripHi]));
  q('the Tavg tile draws no red: this plant has no Tavg trip', tv.tripHi > tv.max || tv.tripHi === 660, 'red from ' + tv.tripHi + ', window to ' + tv.max);
  var flowCol = function (v) {
    var s = JSON.parse(JSON.stringify(w.snap())); s.metadata.sim_time -= 1e6; s.instruments.rcs_flow = v;
    return D.valueFor({ id: 'imsgteavgid' }, s).color;
  };
  q('RCP FLOW goes red at the low-flow trip, not 3 points early',
    flowCol(PRPS.lo_flow_frac * 100 + 1) === flowCol(PRPS.lo_flow_frac * 100 + 4) &&
    flowCol(PRPS.lo_flow_frac * 100 - 1) === '#ff6a4d' && flowCol(PRPS.lo_flow_frac * 100 + 1) !== '#ff6a4d',
    '86 % ' + flowCol(86) + ', 88 % ' + flowCol(88));
  /* #923: in Mode 4/5 the pumps may be secured by design — RCP FLOW and the delta-from-reference
   * readout stay neutral there, and the at-power colours are untouched above (Mode 1 here). */
  var coldCol = function (id, mode, mut) {
    var s = JSON.parse(JSON.stringify(w.snap())); s.metadata.sim_time -= 1e6; s.instruments.plant_mode = mode; mut(s.instruments);
    return (D.valueFor({ id: id }, s) || {}).color;
  };
  var lowFlow = function (I) { I.rcs_flow = 3; }, coldRef = function (I) { I.tavg_tref_dev = -60; };
  q('RCP FLOW and delta-REF are neutral in Mode 5 and Mode 4, and still red / amber in Mode 1 (#923)',
    coldCol('imsgteavgid', 5, lowFlow) === '#9fb3c4' && coldCol('imsgteavgid', 4, lowFlow) === '#9fb3c4' &&
    coldCol('bdTrefDev', 5, coldRef) === '#9fb3c4' &&
    coldCol('imsgteavgid', 1, lowFlow) === '#ff6a4d' && coldCol('bdTrefDev', 1, coldRef) !== '#9fb3c4',
    JSON.stringify([coldCol('imsgteavgid', 5, lowFlow), coldCol('bdTrefDev', 5, coldRef), coldCol('imsgteavgid', 1, lowFlow), coldCol('bdTrefDev', 1, coldRef)]));
  /* #923: the gauge's own wander is not a rate. degF/hr in, text out; the last is a real slow cooldown */
  var rateTxt = [0.9, -1.4, 3.9, -3.9, 4.1, -30].map(function (f) { var v = D.valueFor({ id: 'bdRhrCooldownRate' }, { instruments: { tavg_rate: f / 1.8 } }); return v.text + v.unit; }).join(' ');
  q('COOLDOWN RATE reads 0 inside its own 4 degF/hr wander and the rate itself outside it (#923)', rateTxt === '0F/hr 0F/hr 0F/hr 0F/hr 4F/hr -30F/hr' || rateTxt === '0°F/hr 0°F/hr 0°F/hr 0°F/hr 4°F/hr -30°F/hr', rateTxt);
  /* #904 (OWNER RULING 2026-12-13, option 1; and "Do the startup rate color"): the boron status
   * word and the startup-rate readout against the board's "reactor shut down" test — source range
   * live AND control bank on the bottom, the two indications that arm HI FLUX AT SHUTDOWN. The
   * "rods out" case keeps the source range LIVE, so a test that forgot the control bank shows. */
  var hfasBack = 0;
  var hfasSnap = function (o) {
    var s = JSON.parse(JSON.stringify(w.snap())); s.metadata.sim_time -= 1e6 * (1000 + ++hfasBack);
    s.instruments.sr_energized = o.sr !== false; s.instruments.control_bank_in = !!o.cbIn;
    s.instruments.startup_rate = o.sur || 0;
    s.control_state.boron_adjust = o.adj || 0;
    s.alarms = (s.alarms || []).filter(function (a) { return a.id !== 'hi_flux_shutdown'; })
      .concat([{ id: 'hi_flux_shutdown', state: o.alarm ? 'active_unacknowledged' : 'clear' }]);
    return s;
  };
  var bw = function (o) { var s = hfasSnap(o); var v = D.valueFor({ id: 'ims3wy5oym4' }, s);
    return { col: v && v.color, text: v && v.text, cue: D.valueCue({ id: 'ims3wy5oym4' }, s) }; };
  var bAtPow = bw({ adj: -0.05, cbIn: false }), bShut = bw({ adj: -0.05, cbIn: true }),
      bHfas = bw({ adj: -0.05, cbIn: true, alarm: true }), bHold = bw({ adj: 0, cbIn: true, alarm: true }),
      bBor = bw({ adj: 0.05, cbIn: true });
  q('BORON word: AMBER diluting with the reactor shut down, its normal green diluting with the control bank out (#904)',
    bShut.col === '#d8a657' && bAtPow.col === '#5aad7c' && bShut.text.indexOf('DILUTING') === 0,
    JSON.stringify([bShut, bAtPow]));
  q('BORON word: RED and FLASHING while HI FLUX AT SHUTDOWN is in and the dose dilutes (#904)',
    bHfas.col === '#ff6a4d' && bHfas.cue === 'bd-val-hfas', JSON.stringify(bHfas));
  q('BORON word: back to green, no flash, once the dose stops with the alarm still in — and borating stays green',
    bHold.col === '#5aad7c' && !bHold.cue && bBor.col === '#5aad7c' && !bBor.cue, JSON.stringify([bHold, bBor]));
  var sw = function (o) { return (D.valueFor({ id: 'imro6qsncb9' }, hfasSnap(o)) || {}).color; };
  var surShutPos = sw({ sur: 0.06, cbIn: true }), surShutNoise = sw({ sur: 0.04, cbIn: true }),
      surRodsOut = sw({ sur: 0.06, cbIn: false }), surShutAlarm = sw({ sur: 1.2, cbIn: true });
  q('STARTUP RATE: AMBER while positive past the 0.05 DPM noise floor with the reactor shut down; normal at +0.04 and with rods out (#904)',
    surShutPos === '#d8a657' && surShutNoise === '#5aad7c' && surRodsOut === '#5aad7c' && surShutAlarm === '#D9A441',
    JSON.stringify([surShutPos, surShutNoise, surRodsOut, surShutAlarm]));
  /* #917: both readouts come off the plant's saturation curve, below the old fit's range too. */
  var degF = function (id, s) { return parseFloat((D.valueFor({ id: id }, s) || {}).text); };
  var back = 0;   /* each reading at an earlier clock: the board's damping restarts on a step back */
  var steamF = function (mpa) {
    var s = JSON.parse(JSON.stringify(w.snap())); s.metadata.sim_time -= 1e6 * ++back; s.instruments.steam_pressure = mpa; return degF('imsgt98wjjc', s);
  };
  var satF = function (mpa) { return RD.pwr2.water.T_sat(mpa) * 9 / 5 + 32; };
  q('PZR TEMP is saturation at the indicated pressure (652 F, was 665) (#917)',
    Math.abs(degF('ims5gq44zgr', w.snap()) - satF(w.snap().instruments.primary_pressure)) < 1.5, degF('ims5gq44zgr', w.snap()) + ' F');
  q('SG TEMP is the generator\'s own temperature at power, and saturation down to a cold 0.0124 MPa (122 F, was 143)',
    Math.abs(degF('imsgt98wjjc', w.snap()) - (w.snap().true_state.t_sg_c * 9 / 5 + 32)) < 1.5 &&
    [7.03, 0.2, 0.0124].every(function (p) { return Math.abs(steamF(p) - satF(p)) < 0.6; }) && isFinite(steamF(0)),
    JSON.stringify([degF('imsgt98wjjc', w.snap()), steamF(7.03), steamF(0.2), steamF(0.0124), steamF(0)]));
  /* THE DISCRIMINATOR. Width, not position — the previous check would still pass if the band
   * were centred right and 30/50 wide, because both edges move with the setpoint. This one
   * fails on exactly that, and it is the shipped defect's own signature: SYMMETRIC at the
   * plant's 25 psi, against the retired plant's 30 below / 50 above. */
  q('and it is SYMMETRIC (+-25 psi), which the retired -30/+50 band is not',
    pr && Math.abs((spPsi - pr.normLo) - (pr.normHi - spPsi)) < 0.1 &&
    Math.abs((pr.normHi - pr.normLo) - 50) < 0.2,
    pr && ('below ' + (spPsi - pr.normLo).toFixed(1) +
      ' psi, above ' + (pr.normHi - spPsi).toFixed(1) + ' psi'));

  /* ---- 2b. THE CHARGING BOX'S CEILING (#516 item 11) --------------------------------------
   * The owner read "0-60 gpm" off the board and found the box refused anything over 30. Both
   * halves came from `RD.PWR_CONFIG.reactivity.charging_max` captured at script load — the
   * RETIRED engine — while `set_charging_flow` clamps the demand to [0,1] against THIS plant's
   * 26.31 gpm (#679 corrected the scale basis; was 30.14), so the top half of the range was
   * one indistinguishable value. */
  if (!rec) head('CHARGING SETPOINT BOX  [the ceiling belongs to THIS plant, #516 item 11]');
  var CVC = globalThis.RD.pwr2.cvcs.CVCS;
  var chgMax = CVC.charging_max_gpm();
  var cb = D.boundsFor({ id: 'imrpq48hn3t', unit: 'gpm' });
  q('the bound is this plant CHARGING CAPACITY, not the retired 60 gpm',
    cb && Math.abs(cb[1] - chgMax) <= 1 && cb[0] === 0,
    cb ? (cb[0] + '-' + cb[1] + ' gpm against CVCS ' + chgMax.toFixed(2)) : 'no bounds');
  /* THE DISCRIMINATOR: a box that still carried the retired 60 would pass nothing here, and a
   * box bounded at some OTHER wrong number would pass the check above only if it happened to
   * sit within 1 gpm of the plant. This one names the defect's own signature — the shipped
   * ceiling was exactly 2x the plant's. */
  q('and it is NOT the retired 60 gpm, which is 2x what this plant can charge',
    cb && cb[1] < 45,
    cb ? ('max ' + cb[1] + ' gpm; retired board bound was 60') : 'no bounds');
  /* The CAPTION is the half the owner actually read. Its authored label is the literal string
   * "0-60 gpm" in generated board data, so a bound fixed without the caption leaves the lie on
   * the screen. */
  var dspB = D.boundsFor({ id: 'ims31tq7mgc', unit: 'psi', label: '29-1350 psi' }), dspH = D.numberHint({ id: 'ims31tq7mgc', unit: 'psi', label: '29-1350 psi' });
  q('the range over DUMP SETPOINT is what the box takes, not the authored 29-1350', !!dspB && dspH === Math.round(dspB[0]) + '-' + Math.round(dspB[1]) + ' psi', dspH + ' for ' + dspB);
  var chgHint = D.numberHint({ id: 'imrpq48hn3t', unit: 'gpm', label: '0-60 gpm' });
  q('the range caption is DERIVED, so it cannot still read the authored "0-60 gpm"',
    typeof chgHint === 'string' && chgHint.indexOf('60') === -1 &&
    chgHint.indexOf(String(Math.round(chgMax))) !== -1,
    'caption "' + chgHint + '"');

  /* ---- 2c. THE SG FEED BOX WALKS (#516 item 1) --------------------------------------------
   * The owner: the arrows "don't like to change the number". The box read back
   * `feed_pump_speed_pct` — the DELIVERED feed fraction, behind the feed pump lag — so each
   * click re-anchored the operator's demand onto a value still trailing the previous click.
   * Measured on the shipped plant: eight +1 gpm clicks moved the box +0.5 gpm in total.
   *
   * THIS DRIVES THE RENDERER'S OWN PATH, numberFor -> onNumber, not the NUMBERS map directly,
   * so it covers the unit layer and the driver seam the operator actually goes through. */
  if (!rec) head('SG FEED SETPOINT BOX  [an arrow click must move it one step, #516 item 1]');
  var fbItem = { id: 'imro8xhy2me', unit: 'gpm' };
  var fbStart = D.numberFor(fbItem, w.snap());
  var fbN = 8, fbStep = 1;
  for (var fbI = 0; fbI < fbN; fbI++) {
    D.onNumber(fbItem, D.numberFor(fbItem, w.snap()) + fbStep);
    w.tick(1);
  }
  var fbEnd = D.numberFor(fbItem, w.snap());
  var fbMoved = fbEnd - fbStart;
  q('eight +1 gpm arrow clicks move the box +8 gpm, not a fraction of one',
    fbStart != null && fbEnd != null && Math.abs(fbMoved - fbN * fbStep) < 0.5,
    'moved ' + fbMoved.toFixed(2) + ' gpm of ' + (fbN * fbStep) + ' asked');
  /* THE DISCRIMINATOR. A box reading the DELIVERY is not merely slow — it CONVERGES, because
   * each click's increment is eaten by the lag the previous click has not worked off. The
   * shipped defect moved 6 % of what was asked; anything reading a lagging channel lands far
   * below one step per click however long the ride. */
  q('and the walk is monotone per click (a delivery-reading box converges instead)',
    fbStart != null && fbEnd != null && fbMoved > fbN * fbStep * 0.9,
    'per click ' + (fbMoved / fbN).toFixed(3) + ' gpm (shipped defect: 0.06)');

  /* ---- 2b2. THE CIRCULATING-WATER BOX (#591 item 1) ---------------------------------------
   * The owner: "changing condenser cooling temp didn't affect anything notably." It could not:
   * the action sat in the shell's REFUSED registry carrying the RETIRED plant's reason, and the
   * board drew the box dark off the capability flag that refusal justified — while
   * pwr2_condenser has computed the vacuum from this temperature since it was written. Two
   * halves, and the second is the one a fix to the first would have left behind: the box's
   * BOUNDS came from `RD.PWR_CONFIG.turbine` (35-85 degF), which stops BELOW the C-9 removal
   * point at 93 degF, so a live box would still have hidden the casualty. */
  if (!rec) head('WATER TEMP BOX  [live, and bounded by THIS plant, #591 item 1]');
  var cwItem = { id: 'ims3v42jghn', unit: 'F' };
  var CDm = globalThis.RD.pwr2.condenser;
  q('the box is LIVE on the plant the site runs (it was dark behind a refusal)',
    D.numberDisabled(cwItem, w.snap()) === false, '');
  var cwB = D.boundsFor(cwItem);
  q('its bounds are the CONDENSER MODULE own band, not the retired config',
    cwB && Math.abs(cwB[0] - CDm.COND.cw_min_f) < 0.6 &&
    Math.abs(cwB[1] - CDm.COND.cw_max_f) < 0.6,
    cwB ? (cwB[0] + '-' + cwB[1] + ' degF against the module ' +
           CDm.COND.cw_min_f + '-' + CDm.COND.cw_max_f) : 'no bounds');
  /* THE DISCRIMINATOR. The band happens to be the same 35-85 degF the retired config carries, so
   * "the numbers match" proves nothing on its own — what is asserted is PROVENANCE: mutate what
   * the plant publishes and the box must follow it, which a board reading `_TB` at script load
   * cannot do. The ceiling itself is SOURCED (Ginna TS Bases B 3.7.8, service water OPERABLE at
   * <= 85 degF) and must not be widened to put the C-9 removal point in reach. */
  q('...and the bound FOLLOWS the plant, not a config captured at script load',
    (function () {
      var snap = w.snap();
      var moved = { true_state: snap.true_state, instruments: snap.instruments,
                    control_state: Object.assign({}, snap.control_state,
                                                 { cw_inlet_range_c: [0, 40] }),
                    rod_groups: [] };
      var saved = RD.PwrBoard.lastSnapshot;
      RD.PwrBoard.lastSnapshot = function () { return moved; };
      var b2 = D.boundsFor(cwItem);
      RD.PwrBoard.lastSnapshot = saved;
      return b2 && Math.abs(b2[1] - 104) < 1.5;   /* 40 degC = 104 degF */
    })(),
    'a plant publishing 0-40 degC must move the box to 32-104 degF');
  q('and the box READS BACK the running plant sink',
    Math.abs(D.numberFor(cwItem, w.snap()) - 50) < 1.0,
    'reads ' + D.numberFor(cwItem, w.snap()) + ' degF against the sourced 50 degF design inlet');

  /* ---- 2b3. THE PZR SPRAY BOX READS THE DEMAND (#564 item 1) -------------------------------
   * `control_state.spray_valve_pct` is DELIVERED flow on this plant, after the stuck-valve
   * override and the water-solid gate — and the board read it TWICE: as the operator's own
   * demand box and as the `asked` half of the SPRAY FLOW readout's "demanded and not arriving"
   * amber, which made that amber an identity that is always zero. Both directions measured on
   * the shipped plant: a standing 60 % demand read 0.0 in the box once the pressurizer went
   * solid, and with the operator demanding 0 a stuck valve read back 100 %. */
  if (!rec) head('PZR SPRAY BOX  [the operator DEMAND, never the delivery, #564 item 1]');
  function sprayView(demandPct, deliveredPct) {
    var snap = { true_state: {}, instruments: { pzr_spray_flow: deliveredPct }, control_state: {
      spray_demand_pct: demandPct, spray_valve_pct: deliveredPct }, rod_groups: [] };
    return { box: D.numberFor({ id: 'imro929i738', unit: '%' }, snap),
             read: D.valueFor({ id: 'imsgt6qmdgx' }, snap) };
  }
  var svGap = sprayView(60, 0), svStuck = sprayView(0, 100);
  q('a standing demand SURVIVES the plant refusing it (the box does not erase the player)',
    Math.abs(svGap.box - 60) < 0.01,
    'demand 60 %, delivery 0 % -> box reads ' + svGap.box);
  /* THE STATE THE READOUT EXISTS FOR. Reading the delivery made `asked && v < 20` an identity
   * that can never be true, so this rendered green — "nothing to see" — in the one case the
   * indication was built to flag. */
  q('...and SPRAY FLOW goes AMBER on demanded-and-not-arriving, which was unreachable',
    svGap.read && svGap.read.color !== '#5aad7c' &&
    svStuck.read && svGap.read.color !== svStuck.read.color,
    'gap ' + (svGap.read && svGap.read.color) + ' against healthy ' +
    (svStuck.read && svStuck.read.color) + ' — the colour constant itself lives in the ' +
    'wiring; the claim here is that the two states RENDER DIFFERENTLY, which they could not');
  /* THE OTHER DIRECTION, which the issue did not name: a stuck valve was attributed to the
   * player, their own box reading a 100 % they never asked for. */
  q('...and a STUCK valve is not attributed to the operator (box stays at their 0 %)',
    Math.abs(svStuck.box - 0) < 0.01 &&
    svStuck.read && svStuck.read.color === '#5aad7c',
    'demand 0 %, delivery 100 % -> box ' + svStuck.box + ', readout ' +
    (svStuck.read && svStuck.read.color));

  /* THE SAME FOR THE HEATERS (#576): stuck on, they draw 100 % with OFF pressed. The buttons and the box read what was asked. */
  function heatView(ask, power) { return { true_state: {}, instruments: {}, rod_groups: [], control_state: { heater_auto: false, heater_ask_pct: ask, heater_power_pct: power } }; }
  var hvS = heatView(0, 100), hvO = heatView(undefined, 40), hLit = function (id, s) { return !!D.buttonActive({ id: id }, s); };
  q('heaters stuck on: OFF stays lit, MANUAL dark, the box reads the 0 % asked, and the reading 100',
    hLit('imro96h8lip', hvS) && !hLit('imro96ei9hd', hvS) && D.numberFor({ id: 'imro96mj15p', unit: '%' }, hvS) === 0 && +D.valueFor({ id: 'ims5gprvl7n' }, hvS).text === 100, '');
  q('...a plant that publishes no ask reads its power as before', !hLit('imro96h8lip', hvO) && hLit('imro96ei9hd', hvO) && D.numberFor({ id: 'imro96mj15p', unit: '%' }, hvO) === 40, '');

  /* ...the walkthrough's "OFF is lit" row reads the same lamp, and the Simplified board's start lineup sends the same number */
  var offRow = function (s) { return RD.InstructorLayer.paramValue(s, 'heater_off_lit'); };
  q('...a step that grades the OFF lamp says lit too, and dark at 40 %', offRow(hvS) === 1 && offRow(hvO) === 0, offRow(hvS) + ' / ' + offRow(hvO));
  var lineHeat = function (s) { var o = null, had = window.RD_PWR_SIMPLE_BOARD_DOC; window.RD_PWR_SIMPLE_BOARD_DOC = {};
    try { RD.PwrSimpleBoard.lineup(function (c) { if (c.action === 'set_heater') o = c.power_pct; }, s); } finally { window.RD_PWR_SIMPLE_BOARD_DOC = had; } return o; };
  q('...the Simplified board sets its heaters by hand to what was asked, not to the stuck power', lineHeat(hvS) === 0 && lineHeat(hvO) === 40, lineHeat(hvS) + ' / ' + lineHeat(hvO));

  /* WHY NOTHING FLOWS (#973): the reason stands in place of the 0; with water flowing from the charging pumps a small number is right, not amber. */
  [['charging', 'NO CHARGING'], ['auto', 'MANUAL ONLY'], ['solid', 'PZR FULL'], [null, '12']].forEach(function (w) {
    var r = D.valueFor({ id: 'imsgt6qmdgx' }, { true_state: {}, instruments: { pzr_spray_flow: w[0] ? 0 : 12 }, rod_groups: [],
      control_state: { spray_demand_pct: 100, spray_valve_pct: w[0] ? 0 : 12, spray_no_flow: w[0], spray_source: 'charging' } });
    q('PZR SPRAY reads ' + w[1] + (w[0] ? ' when the plant names that cause' : ' in green on charging water'),
      !!r && r.text === w[1] && (w[0] ? r.color === svGap.read.color : r.color === svStuck.read.color), JSON.stringify(r));
  });

  /* ---- 2b4. THE TRIP BLOCKS PANEL (#564 item 2, closed out by #600/#601) --------------------
   * The history, because it is the whole reason these checks are shaped the way they are.
   * FIVE rows were drawn against a plant publishing THREE blocks. `lo_flow`, `rcp_breaker` and
   * `ir_high` had no `trip_block_status` entry, so `ts.can_block === false` was false and all
   * three rendered ENABLED in every plant state — each press throwing. #564 made them go dark
   * and read N/A, which stopped the throw and left a different lie standing: a row offering an
   * action the plant does not have is still a claim about the plant. #600/#601 adjudicated them
   * one at a time and NONE of the three ends as a dark row:
   *   lo_flow, rcp_breaker  DELETED — WTSM 12.2 §12.2.3.12 makes the low-flow block AUTOMATIC
   *                         below P-7, so neither was ever an operator action anywhere.
   *   ir_high               BUILT — the sourced 25 % intermediate-range trip the row had been
   *                         drawing for a plant that did not carry it.
   * So on the shipped plant every drawn row is now a published one, and the SUPPORTED predicate
   * has no live subject. It is kept and PROVEN BY INJECTION below rather than deleted: the
   * preview channel still boots the retired engine, which publishes a different set, and this
   * predicate is the only thing between that mismatch and a button that throws on press. */
  if (!rec) head('TRIP BLOCKS PANEL  [the plant publishes, the board offers, #564/#600/#601]');
  var tbRows = D.tripBlockRows(w.snap()), tbById = {};
  tbRows.forEach(function (r) { tbById[r.id] = r; });
  var tbPub = (w.snap().rps_state && w.snap().rps_state.trip_block_status) || {};
  q('every row the panel draws IS one this plant publishes — no dark rows left (#600)',
    tbRows.length > 0 &&
    tbRows.every(function (r) {
      return Object.prototype.hasOwnProperty.call(tbPub, r.id) && r.supported === true;
    }) &&
    ['lo_flow', 'rcp_breaker'].every(function (id) { return !tbById[id]; }),
    'published ' + Object.keys(tbPub).sort().join(',') + ' — rows ' +
    tbRows.map(function (r) { return r.id + ':' + r.text; }).join(' '));
  /* THE PREDICATE STILL WORKS, and only an injection can say so now that nothing on the shipped
   * plant exercises it. A snapshot with one row's entry REMOVED must dark that row and leave
   * the others alone — the shape a preview-channel mismatch would produce. */
  var snapMiss = JSON.parse(JSON.stringify(w.snap()));
  delete snapMiss.rps_state.trip_block_status.ir_high;
  var missRows = D.tripBlockRows(snapMiss), missById = {};
  missRows.forEach(function (r) { missById[r.id] = r; });
  q('...and a row the plant STOPS publishing goes dark and reads N/A, its neighbours untouched',
    missById.ir_high && missById.ir_high.supported === false &&
    missById.ir_high.disabled === true && missById.ir_high.text === 'N/A' &&
    missById.pr_low_setpoint && missById.pr_low_setpoint.supported === true &&
    missById.lo_press && missById.lo_press.supported === true,
    'ir_high reads "' + (missById.ir_high ? missById.ir_high.text : 'NO ROW') +
    '" with its status entry removed — the guard is live even though the shipped plant no ' +
    'longer trips it');
  /* ---- THE CAPTIONS (#600) — every setpoint in one comes from the SNAPSHOT ------------------
   * `PR HIGH (LOW SETPT)` was the literal string "STARTUP TRIP · 25%" over a plant at 35 %, and
   * `PZR PRESS LO-LO` read the static pwr1 table's 12.41 MPa (1800 psi) over a published 1775.
   * The power TILE was already drawing 35 from this same snapshot, so the popover contradicted
   * the tile on the same board. Neither could be caught because the caption existed only as a
   * DOM write; it is a field on the row now, and these are the checks that were impossible. */
  q('the flux captions carry the PLANT setpoints, not a literal (#600)',
    / 35% · /.test(tbById.pr_low_setpoint.sub) && !/25%/.test(tbById.pr_low_setpoint.sub) &&
    / 25% · /.test(tbById.ir_high.sub),
    'PR "' + tbById.pr_low_setpoint.sub + '" | IR "' + tbById.ir_high.sub + '"');
  q('...and the pressure caption reads the published setpoint, not the retired table',
    /175[0-9]|17[0-8][0-9]/.test(tbById.lo_press.sub) && !/1800/.test(tbById.lo_press.sub),
    'lo_press "' + tbById.lo_press.sub + '" — the static table would say 1800 psi');
  q('...and it says the block waits on power as well as pressure (#842)',
    /P-11 PERMISSIVE/.test(tbById.lo_press.sub) && / ONLY BELOW 8% POWER$/.test(tbById.lo_press.sub),
    tbById.lo_press.sub);
  /* AND A SNAPSHOT THAT PUBLISHES NO SETPOINT PRINTS NO NUMBER — never a hard-coded fallback.
   * That path is live: the retired engine's kernel publishes trip_block_status entries with no
   * `setpoint` field, and printing this plant's 35/25 there would be the #557 defect wearing
   * the fix's clothes. */
  var snapBare = JSON.parse(JSON.stringify(w.snap()));
  Object.keys(snapBare.rps_state.trip_block_status).forEach(function (k) {
    delete snapBare.rps_state.trip_block_status[k].setpoint;
  });
  var bareById = {};
  D.tripBlockRows(snapBare).forEach(function (r) { bareById[r.id] = r; });
  q('...and a plant that publishes NO setpoint gets no number at all, not a borrowed one',
    !/[0-9]+%/.test(bareById.pr_low_setpoint.sub) && !/[0-9]+%/.test(bareById.ir_high.sub) &&
    /P-10 PERMISSIVE/.test(bareById.ir_high.sub) && bareById.ir_high.supported === true,
    'IR reads "' + bareById.ir_high.sub + '" with no published setpoint');

  /* THE INTERMEDIATE RANGE ROW IS THE ONE #601 BUILT — supported, live, and carrying the
   * plant's own 25 %, not the retired plant's 20 % rod-stop number. */
  q('...and IR HIGH FLUX is a LIVE row now, at the plant\'s own 25 % (#601)',
    tbById.ir_high && tbById.ir_high.supported === true && tbById.ir_high.text !== 'N/A' &&
    tbPub.ir_high && tbPub.ir_high.setpoint === 25 &&
    tbById.pr_low_setpoint && tbById.pr_low_setpoint.supported === true,
    tbById.ir_high ? ('ir_high reads "' + tbById.ir_high.text + '", published setpoint ' +
                      (tbPub.ir_high && tbPub.ir_high.setpoint)) : 'NO ROW');
  q('and SI ACTUATION — a block this plant carries — now HAS a row, and it is live',
    tbById.si_trip && tbById.si_trip.supported === true && tbById.si_trip.text !== 'N/A',
    tbById.si_trip ? ('si_trip reads "' + tbById.si_trip.text + '", disabled ' +
                      tbById.si_trip.disabled) : 'NO ROW');
  /* ---- RELEASING A BLOCK THAT SCRAMS ON THE SPOT (#598 item 15) ------------------------------
   * The owner: "I shouldn't be able to unblock a trip that will immediately cause a trip. SI
   * reactor trip can do this for example." It stays LEGAL — clearing a block that is holding a
   * trip off scrams in a real plant, control_kernel.js says so verbatim, and three gates pin it
   * — but the panel could not TELL the two cases apart, because both P-11 rows shipped
   * `asserted: false` HARD-CODED. So it offered a harmless release and a scram with the same
   * single click. `would_assert` (pwr2_protection) is the ungated crossing; the row now carries
   * `will_trip` and a caption, and the press takes a confirming second click.
   *
   * MODE 5 IS THE CASE, and it is the owner's own: a cold plant sits at 363 psia with both
   * P-11 blocks taken, and BOTH lines are crossed — releasing either scrams. Asserted against
   * the plant's published `asserted`, never a retyped pressure. */
  var wCold15 = mkWorld('cold_shutdown');
  var coldRows = {};
  D.tripBlockRows(wCold15.snap()).forEach(function (r) { coldRows[r.id] = r; });
  var coldPub = (wCold15.snap().rps_state || {}).trip_block_status || {};
  bindWorld(w);                    /* PUT THE DRIVER BACK — see bindWorld */
  q('the plant now says whether a blocked trip WOULD assert — it was hard-coded false (#598 item 15)',
    coldPub.lo_press && coldPub.si_trip &&
    coldPub.lo_press.blocked === true && coldPub.lo_press.asserted === true &&
    coldPub.si_trip.blocked === true && coldPub.si_trip.asserted === true,
    'Mode 5: lo_press blocked=' + (coldPub.lo_press && coldPub.lo_press.blocked) +
    ' asserted=' + (coldPub.lo_press && coldPub.lo_press.asserted) +
    ', si_trip blocked=' + (coldPub.si_trip && coldPub.si_trip.blocked) +
    ' asserted=' + (coldPub.si_trip && coldPub.si_trip.asserted));
  q('...and the ROW warns: will_trip set, the button reads RELEASE?, the caption says why',
    coldRows.lo_press && coldRows.lo_press.will_trip === true &&
    coldRows.lo_press.text === 'RELEASE?' && /WILL TRIP THE REACTOR NOW/.test(coldRows.lo_press.sub) &&
    coldRows.si_trip && coldRows.si_trip.will_trip === true &&
    coldRows.si_trip.text === 'RELEASE?' && /Releasing takes two presses/.test(coldRows.si_trip.sub) &&
    !/Press again/.test(coldRows.si_trip.sub),   /* a standing caption must not claim a first press (layman 2026-09-28, S-3) */
    coldRows.lo_press ? ('lo_press "' + coldRows.lo_press.text + '" — ' + coldRows.lo_press.sub)
                      : 'NO ROW');
  q('...and the release is still PERMITTED — the warning replaced the surprise, not the action',
    coldRows.lo_press && coldRows.lo_press.disabled === false &&
    coldRows.si_trip && coldRows.si_trip.disabled === false &&
    coldPub.lo_press && coldPub.lo_press.can_clear === true &&
    coldPub.si_trip && coldPub.si_trip.can_clear === true,
    'can_clear lo_press=' + (coldPub.lo_press && coldPub.lo_press.can_clear) +
    ' si_trip=' + (coldPub.si_trip && coldPub.si_trip.can_clear) +
    ', row disabled=' + (coldRows.lo_press && coldRows.lo_press.disabled));
  /* THE DISCRIMINATOR. A row that is blocked but NOT crossed must stay an ordinary one-click
   * release — otherwise "warn" degenerates into "warn always", which trains the operator to
   * click through it and is worse than no warning at all. At power the two flux rows are the
   * unblocked case and the P-11 pair is revoked, so nothing on a healthy plant warns. */
  /* rc8f (2026-09-27) — THIS CHECK USED TO SAY "NOTHING warns at power", and it was pinning the
   * defect. Since OWNER RULING 2026-09-26 "B" every at-power IC boots with SR HIGH FLUX BLOCKED,
   * and releasing it TRIPS THE REACTOR (measured before the fix: 0.52 s after one
   * set_trip_block sr_high blocked:false at Hot Full Power) — yet the row read an ordinary
   * one-click BLOCKED, because the de-energized source range can never report its own would-trip.
   * The plant now derives it off the intermediate range (pwr2_shell getTripBlocks). HR10: on the
   * OLD build this form reads the SR row as BLOCKED and FAILS; the discriminator half (no OTHER row
   * warns) still holds on both. */
  var srRow = tbById.sr_high || {};
  q('...and at power ONLY the SR HIGH FLUX row warns — releasing it trips the reactor (rc8f)',
    srRow.will_trip === true && srRow.text === 'RELEASE?' &&
    /WILL TRIP THE REACTOR NOW/.test(srRow.sub || '') &&
    tbRows.every(function (r) { return r.id === 'sr_high' || r.will_trip !== true; }),
    'at power: ' + tbRows.map(function (r) { return r.id + ':' + r.text; }).join(' '));

  /* A LEGACY snapshot — no trip_block_status at all — must say NOTHING about capability, or
   * every old recording and minimal fixture would render the whole panel dead. */
  q('a snapshot with no trip_block_status leaves every row live (the legacy shape)',
    D.tripBlockRows({ true_state: {}, instruments: {}, control_state: {},
                      rps_state: { trip_blocks: {} } })
     .every(function (r) { return r.supported === true; }), '');

  /* ---- 2b5. THE ROD STOP AND THE TURBINE RUNBACK ARE VISIBLE (#578) ------------------------
   * `pwr2_engine.js:1324-1325` has published `ts.rod_stop` and `ts.runback_active` since the
   * delta-T pair was built, and a tree-wide grep of `ui/diagram/board/` found NEITHER read —
   * lamps existed only on the dev page. The delta-T margin tile's amber came from comparing the
   * margin against `RD.PWR_CONFIG` (the RETIRED plant's constant) and was blind to both FLUX
   * rod stops and to the runback outright. It now reads the plant's own signals.
   *
   * THE FIXTURES ARE HAND-BUILT SNAPSHOTS, deliberately: the flux stops are what the derived
   * colour could never see, and holding the margin HEALTHY in every row is the only way to show
   * that the word comes from the signal rather than from the arithmetic. */
  if (!rec) head('ROD STOP / RUNBACK (#578)  [read from the plant, not re-derived]');
  function dtTile(ts) {
    return D.valueFor({ id: 'bdDtMargin' },
      { true_state: ts || {}, instruments: { otdt_margin: 31.2, opdt_margin: 40.0 },
        control_state: {}, rod_groups: [] });
  }
  var dtClear = dtTile({}), dtStop = dtTile({ rod_stop: true }),
      dtRb = dtTile({ rod_stop: true, runback_active: true });
  q('a healthy plant with a wide margin reads NORMAL',
    dtClear && dtClear.color === '#5aad7c',
    dtClear ? ('"' + dtClear.text + '" ' + dtClear.color) : 'no tile');
  /* THE DISCRIMINATOR, and the whole point: the margin is 31.2 % — nowhere near the 3 % rod-stop
   * line — in EVERY row here. A tile that still derives the state from the margin cannot tell
   * these three snapshots apart, which is exactly how both FLUX rod stops (which have no
   * delta-T margin at all) were invisible on this board. */
  q('a standing ROD STOP lights it with the delta-T margin wide open (31.2 %)',
    dtStop && dtStop.color !== dtClear.color,
    dtStop ? ('"' + dtStop.text + '" ' + dtStop.color) : 'no tile');
  q('...and so does a RUNBACK on its own signal',
    dtRb && dtRb.color === dtStop.color,
    dtRb ? ('"' + dtRb.text + '" ' + dtRb.color) : 'no tile');
  /* The margin NUMBER is untouched: it is what the player acts on, and this change is a colour
   * source, not a re-authoring of the readout. */
  q('...and the margin number itself is unchanged in every state',
    dtStop && /31\.2/.test(dtStop.text) && dtRb && /31\.2/.test(dtRb.text) &&
    dtClear && /31\.2/.test(dtClear.text), '');

  /* ---- 2d. THE VESSEL DRAWS A LEVEL, NOT A MASS FRACTION (#516 item 6) ----------------------
   * `core_inventory_pct` is `M_total / M_nominal` RCS-wide, and early in a blowdown the mass
   * collapses because the water FLASHES while the column does not fall anything like as fast.
   * Measured on a 20 cm2 break with injection secured: at 90 s the mass fraction read 17.3 %
   * against a core 69 % uncovered, and by 630 s it read 0.74 % — an essentially dry vessel —
   * while the plant said 9 % of the core was still covered. */
  if (!rec) head('REACTOR VESSEL LEVEL  [the art is fed a LEVEL, not an inventory, #516 item 6]');
  function vesselInv(unc, hlv, massPct) {
    return D.compProps({ id: 'reactorVessel' },
      { true_state: { core_uncovered_frac: unc, primary_void_fraction: hlv,
                      core_inventory_pct: massPct, core_void_fraction: 0 },
        instruments: {}, control_state: {}, rod_groups: [] }).coreInv;
  }
  var vFull = vesselInv(0, 0, 100), vHalf = vesselInv(0.5, 1, 0.5), vDry = vesselInv(1, 1, 0.5);
  q('a covered core with a full upper plenum draws a FULL vessel',
    Math.abs(vFull - 100) < 0.01, 'coreInv ' + vFull);
  /* THE DISCRIMINATOR: all three of these carry the SAME `core_inventory_pct`, so a vessel still
   * reading the mass fraction returns one identical number for a covered core and a dry one. */
  q('...and uncovery MOVES it while the RCS mass fraction is held constant — the old wiring ' +
    'returned the same number for a covered core and a dry one',
    vHalf > vDry && vDry < 1 && Math.abs(vHalf - 25) < 0.01,
    'half-uncovered ' + vHalf + ', fully uncovered ' + vDry + ', both at mass fraction 0.5');
  /* AN UNCOVERING CORE UNDER A PLENUM THAT IS NOT YET VOID (layman pass 2026-10-15, TMI-2 step 9).
   * The probes above all set the hot-leg void to 1 whenever the core uncovers, which is the one regime
   * where summing the two halves is harmless. MEASURED in the browser on TMI-2 step 9: core 37 %
   * uncovered with the hot leg 70 % voided drew the core 93 % covered. The water in an uncovered
   * core is below its top, so the drawn level is the core half alone. */
  var vMid = vesselInv(0.37, 0.70, 50), vWet = vesselInv(0.3, 0, 50);
  q('...and a core that is uncovering draws its water BELOW the core top whatever the plenum void ' +
    '(37 % uncovered draws 63 % of the core pool, not 93 %)',
    Math.abs(vMid - 31.5) < 0.01 && Math.abs(vWet - 35) < 0.01,
    '37 % uncovered / 70 % void ' + vMid + ', 30 % uncovered / no void ' + vWet);
  /* a re-flood's tail: a trace of uncovery does not hold the level at the core top. INJECTION: `uc > 0` -> red (49.9) */
  var vTrace = vesselInv(0.003, 0.6, 50);
  q('...and a trace of uncovery (0.3 %) draws the plenum, so the level does not stick and snap',
    vTrace > 60 && vTrace <= 70, 'coreInv ' + vTrace);
  /* ONE CONTINUOUS DRAIN (owner, 2026-12-10: "not a continuous drain"). The engine's own uncovery law (RD.fuel) over a
   * stalled loop, the hot leg lagging the core as it does on a blackout with a stuck relief valve: the old level dropped
   * 66.5 -> 49.7 in one frame. INJECTION: take `core` out of the Math.max -> red. */
  (function () {
    var worst = 0, lo = null, prev = null, rec1 = null;
    for (var k = 0; k <= 400; k++) {
      var cv = k / 400, uk = RD.pwr2.fuel.uncoveredFrac(0, cv);
      var lv = D.compProps({ id: 'reactorVessel' }, { true_state: { core_uncovered_frac: uk, primary_void_fraction: cv * 0.97,
        core_void_fraction: cv }, instruments: { rcp_running: false }, control_state: {}, rod_groups: [] }).coreInv;
      if (prev !== null) { if (Math.abs(lv - prev) > worst) worst = Math.abs(lv - prev); if (lv > prev + 1e-9) rec1 = cv; }
      prev = lv;
    }
    q('...and a stalled core drains in ONE fall, plenum into core, with no jump',
      worst < 2 && rec1 === null && prev < 0.5, 'largest step ' + worst.toFixed(2) + ', ends ' + prev.toFixed(1));
  })();

  /* ---- 2d'. THE VESSEL DRAWS CORE DAMAGE FROM THE PLANT, AND ONLY FROM THE PLANT (2026-11-12) ----
   * *(OWNER: "add a core melting animation to the diagram")*. The art advances nothing itself: the
   * four props are the four things the engine publishes about its fuel, so a drawing that shows a
   * melt the plant is not having is a wiring defect and reddens here. */
  if (!rec) head('REACTOR VESSEL DAMAGE  [the art is fed the plant\'s fuel state and nothing else]');
  function vesselDmg(ts) {
    var t = { core_uncovered_frac: 1, primary_void_fraction: 1, core_inventory_pct: 10, core_void_fraction: 1 };
    for (var k in ts) t[k] = ts[k];
    return D.compProps({ id: 'reactorVessel' }, { true_state: t, instruments: {}, control_state: {}, rod_groups: [] });
  }
  var dOk = vesselDmg({ clad_temp_c: 346, oxidation_frac: 0, fuel_damaged: false, melted: false });
  var dHot = vesselDmg({ clad_temp_c: 1310.5, oxidation_frac: 0.12, fuel_damaged: true, melted: false });
  var dMelt = vesselDmg({ clad_temp_c: 2900, oxidation_frac: 0.22, fuel_damaged: true, melted: true });
  q('an intact core hands the vessel an intact core: no damage, no melt, the cladding\'s own temperature',
    dOk.cladC === 346 && dOk.oxFrac === 0 && dOk.damaged === false && dOk.melted === false,
    JSON.stringify({ cladC: dOk.cladC, oxFrac: dOk.oxFrac, damaged: dOk.damaged, melted: dOk.melted }));
  q('...a damaged core hands it the peak cladding temperature, the oxidised fraction and the damage latch — and NOT a melt',
    dHot.cladC === 1310.5 && dHot.oxFrac === 0.12 && dHot.damaged === true && dHot.melted === false,
    JSON.stringify({ cladC: dHot.cladC, oxFrac: dHot.oxFrac, damaged: dHot.damaged, melted: dHot.melted }));
  q('...and the molten pool is drawn on the engine\'s melt latch alone',
    dMelt.melted === true && dOk.melted === false && dHot.melted === false, 'melted ' + dMelt.melted);
  /* the same stages in words, on the new board's vessel (2026-12-29) */
  var stage = function (t, classic) { var was = RD.BoardChoice; RD.BoardChoice = { classic: !!classic }; var n = D.liveNote('reactorVessel', { true_state: t, instruments: {}, control_state: {} }); RD.BoardChoice = was; return n ? n.text : ''; };
  var said = [{ core_uncovered_frac: 0 }, { core_uncovered_frac: 0.4 }, { core_uncovered_frac: 0.7, fuel_damaged: true }, { core_uncovered_frac: 0.7, fuel_damaged: true, clad_melted: true }, { core_uncovered_frac: 1, fuel_damaged: true, clad_melted: true, melted: true }, { core_uncovered_frac: 0, fuel_damaged: true }].map(function (t) { return stage(t); });
  q('the vessel\'s text names the stage the core is in, says nothing of a whole covered one, and the classic board has none',
    said[0] === '' && /in steam/.test(said[1]) && /split/.test(said[2]) && /cladding, have melted.*still solid/.test(said[3]) && /fuel itself has melted/.test(said[4]) && /split.*damage stays/.test(said[5]) && stage({ core_uncovered_frac: 1, fuel_damaged: true }, true) === '', JSON.stringify(said));
  q('...and the wiring hands the drawing how far each has gone', (function () { var v = vesselDmg({ damaged_core_frac: 0.7, clad_damage_share: 0.3, clad_melt_share: 0.02, fuel_melt_share: 0.1 }); return v.dmgLen === 0.7 && v.cladDmg === 0.3 && v.cladMelt === 0.02 && v.fuelMelt === 0.1 && dOk.cladDmg === null; })(), '');
  /* the component itself, read as source: the geometry is a function of the props and holds no latch */
  var RVSRC = fs.readFileSync(path.join(__dirname, '..', 'ui', 'diagram', 'board', 'components', 'comp_reactor_vessel.js'), 'utf8');
  q('the vessel component keeps no damage state of its own: the rods\' height is recomputed from the props every update (rewind the plant and the drawing rewinds)',
    /var slump = \(dmg \|\| melted\) \? clamp\(st\.oxFrac \/ 0\.17, 0, 1\) : 0;/.test(RVSRC) &&
    !/Math\.max\(\s*last\.(slump|melted|dmg)/.test(RVSRC) && /prefers-reduced-motion: reduce\)\{\.rv-core-pulse\{animation:none/.test(RVSRC),
    'slump from oxFrac against the 0.17 criterion, and only once the plant has latched damage; reduced-motion rule present');

  /* ---- 2e. THE PIPES SAY WHAT IS IN THEM (#516 item 7) --------------------------------------
   * The primary runs declared `contents: 'water'` unconditionally, so the board drew liquid
   * coolant through a voided loop — and temperature could not say otherwise, because once the
   * loop saturates BOTH legs sit at T_sat(P). That equality is CORRECT physics (measured: thot
   * and tcold equal to the decimal through a whole loss-of-coolant accident, legs differing by
   * 0.35 in quality); it is the reason the phase has to come from the void instead. */
  if (!rec) head('PRIMARY PIPE CONTENTS  [a voided loop must not draw as water, #516 item 7]');
  /* ⚠ BEHAVIOURAL, NOT A SOURCE SCAN. A first draft grepped the wiring for `legContents` and
   * `cold_leg_void_fraction`, which is the hollow shape the standing trap list names: a source
   * scan cannot tell you the rule is REACHED. `ims2kt7fu64` is the hot leg at the surge-line
   * branch and takes its contents from the hot-leg void; the plant end is asserted separately
   * below, because a rule keyed on a field nothing publishes is a rule that never fires. */
  /* (2026-12-22: the run no longer switches phase, it carries its steam fraction; the old form of this check read `contents` 'water'
   * against 'steam' at the same two points.) */
  function hotLegContents(v) {
    return D.compProps({ id: 'ims2kt7fu64' },
      { true_state: { primary_void_fraction: v }, instruments: {}, control_state: {},
        loop_flow: {} }).v;
  }
  var cWet = hotLegContents(0.0), cVoid = hotLegContents(0.95);
  q('a water-solid loop draws no steam and a voided one draws what is in it',
    cWet === 0 && cVoid === 0.95,
    'void 0.00 -> ' + cWet + ', void 0.95 -> ' + cVoid);
  /* THE DISCRIMINATOR is the plant end: once the loop saturates, TEMPERATURE cannot separate the
   * legs (both sit at T_sat by definition), so the board needs a per-leg void — and the cold leg
   * published none. A rule keyed on a field nothing emits never fires. */
  var tsV = w.svc.engine.getTrueState();
  q('...and the plant publishes a COLD-leg void, which it did not before — the hot leg had one ' +
    'and the cold leg did not',
    typeof tsV.cold_leg_void_fraction === 'number' && isFinite(tsV.cold_leg_void_fraction),
    'cold_leg_void_fraction ' + tsV.cold_leg_void_fraction);


  /* ---- THE RCS RUNS DRAW STEAM, AND STEAM IS NOT ON THE TEMPERATURE RAMP (owner playtest
   * 2026-11-13, items 13 + 14) ---------------------------------------------------------------
   * Item 13: no RCS pipe or U-tube showed steam; only the fittings did. Item 14: with the leg
   * voided the hot-leg NODE temperature swings 494 -> 826 degF and back every 3-8 plant minutes
   * (MEASURED, full stack), and a pipe painted on the temperature ramp flickered cold/red with it.
   * Steam has one tone of its own, so the swing cannot reach it.
   *
   * THE SWITCH IS GONE (owner, 2026-12-22): the 0.55-on / 0.45-off latch drew a run as all water or all steam. A run now carries
   * its steam fraction, with no memory, and only its first few paints after a jump are eased. The checks that asserted the latch
   * (0.5 after steam is steam, after water is water) are replaced by "0.5 is 0.5 whatever came before"; run against the old
   * wiring every one of the new ones is red. */
  if (!rec) head('RCS PIPES AND U-TUBES SHOW THEIR STEAM  [fraction from the leg void, no switch, no ramp, owner 13/14 and 2026-12-22]');
  var legBase = w.snap();
  /* THE DRAWING READS THE PLANT, NOT ITS GAUGES (owner, 2026-12-25; the default since 1.12): these fixtures move true_state and leave the instruments where they stood, so a drawing that
   * went back to its gauge does not follow. The words and figures are asserted on the instruments below, with the truth elsewhere. */
  function legSnap(hv, cv, thot, tcold) {
    var ts = {}; Object.keys(legBase.true_state).forEach(function (k) { ts[k] = legBase.true_state[k]; });
    ts.primary_void_fraction = hv; ts.cold_leg_void_fraction = cv;
    var ins = {}; Object.keys(legBase.instruments || {}).forEach(function (k) { ins[k] = legBase.instruments[k]; });
    if (thot != null) ts.thot_c = thot;
    if (tcold != null) ts.tcold_c = tcold;
    var o = {}; Object.keys(legBase).forEach(function (k) { o[k] = legBase[k]; });
    o.true_state = ts; o.instruments = ins;
    o.metadata = Object.assign({}, legBase.metadata, { running: false });   // a stopped clock shows the plant as it is, uneased
    return o;
  }
  /* the spray line and the ECCS line each have their own tee (owner, 2026-12-23), so a leg moves only with its own system */
  (function () {
    function legs(spray, hpi) { var o = Object.assign({}, legBase); o.control_state = Object.assign({}, legBase.control_state, { spray_valve_pct: spray }); o.true_state = Object.assign({}, legBase.true_state, { hpi_flow_normalized: hpi });
      return ['bdSprayTee', 'ims3yt5oyp8'].map(function (id) { var q = D.compProps({ id: id }, o) || {}; return q.legC + (q.legD === undefined ? '' : '+D'); }).join(); }
    var got = [legs(0, 0), legs(40, 0), legs(0, 0.02), legs(40, 0.02)].join(' ');
    q('cold leg: the spray tee\'s branch moves with the spray valve, the ECCS tee\'s with injection, neither with the other', got === 'off,off out,off off,in out,in', got);
  })();
  /* THE COOLDOWN SYSTEM ALONE (#876): it moves 3.9 % of the flow through the reactor and none through the generator, and the flow meter reads 0.3 %.
   * So the reactor's side of the loop moves, and the generator's pipes stand still, on this board and in the cutaway drawing. */
  (function () {
    var bc = RD.BoardChoice, got = [true, false].map(function (classic) {
      RD.BoardChoice = Object.assign({}, bc, { classic: classic });
      var o = Object.assign({}, legBase), T = function (ring, tap) { o.true_state = Object.assign({}, legBase.true_state, { pump_flow_pct: ring, rcs_tap_flow_pct: tap }); o.instruments = Object.assign({}, legBase.instruments, { rcs_flow: tap }); o = Object.assign({}, o);
        return ['pms2ktktnan', 'pms3yu3x86i', 'pms3x37ze9p', 'pms2ktjq4ma', 'pms2kovvgnh', 'pms2kozvu94', 'pms2kp1148p'].map(function (id) { return D.pipeFlow(id, o).active ? 1 : 0; }).join(''); };
      return [T(3.87, 0.34), T(3.24, 3.24), T(100, 100)].join();
    }); RD.BoardChoice = bc;
    q('cooldown system alone: the reactor\'s side of the loop moves, the steam generator\'s pipes stand still; natural circulation and full flow move all of it', got[0] === '1110000,1111111,1111111' && got[1] === got[0], got.join(' | '));
  })();
  var HOT_PIPES = ['pms2ktktnan', 'pms2ktjq4ma', 'pms2kupl3b2'];
  var COLD_PIPES = ['pms2kovvgnh', 'pms2kozvu94', 'pms2kp1148p', 'pms3yu50gqp', 'pmColdSpray', 'pms3yu3x86i', 'pms3x37ze9p', 'pms3ytzwwqw'];   // ...and the spray line off it
  function phases(ids, sn) { return ids.map(function (i) { return (D.pipeFlow(i, sn) || {}).phase; }); }
  function allOf(arr, v) { return arr.every(function (x) { return x === v; }); }
  function voids(ids, sn) { return ids.map(function (i) { return (D.pipeFlow(i, sn) || {}).v; }); }
  var wrong = [], pc;
  for (pc = 0; pc <= 100; pc++) {
    var pcS = legSnap(pc / 100, 1 - pc / 100);
    if (!allOf(voids(HOT_PIPES, pcS), pc / 100) || !allOf(voids(COLD_PIPES, pcS), 1 - pc / 100)) wrong.push(pc);
  }
  q('every hot-leg and surge run carries the hot leg\'s steam, every cold-leg run and the spray line the cold leg\'s, at each per cent from 0 to 100',
    !wrong.length, wrong.length + ' of 101 wrong');
  var aft = [0, 1].map(function (first) { voids(HOT_PIPES, legSnap(first, first)); return voids(HOT_PIPES.concat(COLD_PIPES), legSnap(0.5, 0.5)).join(); });
  q('no memory: half steam is half steam after a full pipe and after an empty one, on both legs', aft[0] === aft[1] && /^(0\.5,?)+$/.test(aft[0]), aft.join(' / '));
  q('a run that carries a steam fraction reports no phase of its own to switch on', allOf(phases(HOT_PIPES.concat(COLD_PIPES), legSnap(0.9, 0.9)), null), '');
  /* NO RAMP: at full steam the colour must not move with the leg temperature (item 14), through the real colours */
  var paintAt = function (hv, t) { var sn = legSnap(hv, hv, t, t); return window.StdPipe.fluidAt('water', D.pipeTemp('pms2ktjq4ma', sn), D.pipeFlow('pms2ktjq4ma', sn).v).bore; };
  q('a pipe full of STEAM takes the steam colour, not the ramp: hot-leg node 257 vs 441 C paints the same; water still tracks it',
    paintAt(1, 257) === paintAt(1, 441) && paintAt(0, 257) !== paintAt(0, 441) && paintAt(1, 257) !== paintAt(0, 257),
    'steam ' + paintAt(1, 257) + '/' + paintAt(1, 441) + ', water ' + paintAt(0, 257) + '/' + paintAt(0, 441));
  /* settling follows the flow (15 % and 5 %: a drawing choice, wiring settled) */
  var stratAt = function (fl) { var sn = legSnap(0.4, 0.4); sn.true_state.pump_flow_pct = sn.true_state.rcs_tap_flow_pct = fl * 100; return +D.pipeFlow('pms2ktjq4ma', sn).strat.toFixed(3); };
  var strs = [1, 0.15, 0.1, 0.05, 0].map(stratAt).join();
  q('steam and water ride mixed at 15 % flow and above, half settled at 10 %, settled at 5 % and below', strs === '0,0,0.5,1,1', strs);

  /* the SG U-tubes: hot-side / cold-side void props, and the drawing */
  var sgP = D.compProps({ id: 'steamGenerator' }, legSnap(0.9, 0.1));
  q('the steam generator is told the hot-side and cold-side void (true_state fields, no new field)',
    sgP.hotVoid === 0.9 && sgP.coldVoid === 0.1, 'hotVoid ' + sgP.hotVoid + ', coldVoid ' + sgP.coldVoid);
  var sg = buildSG();
  q('the steam generator component builds in the fake DOM (the harness itself)', !!sg && !!sg.waterRect && sg.tubeStopNodes.length === 3,
    sg ? 'water rect ' + !!sg.waterRect + ', tube stops ' + sg.tubeStopNodes.length : 'component missing');
  if (sg) {
    var base = { power: 0, level: 59, narrowLevel: 62, boil: 0, temp: 285, showFlow: false };
    function sgUp(extra) { var p = {}; Object.keys(base).forEach(function (k) { p[k] = base[k]; }); Object.keys(extra).forEach(function (k) { p[k] = extra[k]; }); sg.inst.update(p); return sg.tubeStopNodes.map(function (st) { return st.attrs['stop-color']; }); }
    var stWater = sgUp({ thot: 320, tcold: 290, hotVoid: 0.1, coldVoid: 0.1 });
    var stHot = sgUp({ thot: 320, tcold: 290, hotVoid: 0.9, coldVoid: 0.1 });
    var stHot2 = sgUp({ thot: 600, tcold: 290, hotVoid: 0.9, coldVoid: 0.1 });
    var stCold = sgUp({ thot: 320, tcold: 290, hotVoid: 0.1, coldVoid: 0.9 });
    var stBoth = sgUp({ thot: 320, tcold: 290, hotVoid: 0.9, coldVoid: 0.9 });
    var stMid = sgUp({ thot: 320, tcold: 290, hotVoid: 0.5, coldVoid: 0.5 });
    q('U-tubes: a hot -> mean -> cold gradient, at the same steam all along when both sides hold the same',
      stWater.join() === 'mix0.10@320,mix0.10@305,mix0.10@290',
      stWater.join(' | '));
    q('U-tubes: each side shows its own leg\'s steam, and the top of the bend the mean of the two',
      stHot.join() === 'mix0.90@320,mix0.50@305,mix0.10@290' && stCold.join() === 'mix0.10@320,mix0.50@305,mix0.90@290', stHot.join(' | ') + ' ; ' + stCold.join(' | '));
    q('U-tubes: no memory, half steam after full steam is half steam', stBoth[0] === 'mix0.90@320' && stMid.join() === 'mix0.50@320,mix0.50@305,mix0.50@290', stMid.join(' | '));
    q('the hot leg\'s temperature still reaches the tube until it is all steam', stHot2[0] === 'mix0.90@600', stHot2[0]);
    /* SG level: no water at all at wide <= 0.5 % */
    sg.inst.update({ level: 0.4, narrowLevel: 0, boil: 0 });
    var dryHidden = sg.waterRect.style.display === 'none';
    sg.inst.update({ level: 0.6, narrowLevel: 0, boil: 0 });
    var wetShown = sg.waterRect.style.display !== 'none';
    sg.inst.update({ level: 0, narrowLevel: 0, boil: 0 });
    var zeroHidden = sg.waterRect.style.display === 'none';
    q('SG draws NO water at wide level 0 (and 0.4), and draws it again at 0.6 (owner 11, the residual strip)',
      dryHidden && wetShown && zeroHidden, 'wide 0.4 hidden ' + dryHidden + ', 0.6 shown ' + wetShown + ', 0 hidden ' + zeroHidden);
    /* the narrow-range bracket sits at wide 30 % / 75 % */
    var txt = {}; fakeWalk(sg.bracket || fakeNode('g'), function (n) { if (n.tag === 'text') txt[n.text] = n; });
    /* the short tick lines are the marks; "100" is written UNDER its tick since 2026-12-22 (the board's SG pressure reading
     * sits just above it), "0" still beside its own */
    var ticks = []; fakeWalk(sg.bracket || fakeNode('g'), function (n) { if (n.tag === 'line' && +n.attrs.y1 === +n.attrs.y2) ticks.push(+n.attrs.y1); });
    ticks.sort(function (a, b) { return a - b; });
    var y0 = txt['0'] && +txt['0'].attrs.y - 6, y100 = ticks[0], under = txt['100'] && +txt['100'].attrs.y - y100;
    var wideY = function (wide) { return 435 - wide / 100 * (435 - 48); };
    q('the SG shell carries an NR bracket: ticks "0" and "100" at the wide-30 % and wide-75 % heights',
      !!txt.NR && !!txt['0'] && !!txt['100'] && Math.abs(y0 - wideY(30)) < 0.5 && ticks.length === 2 && Math.abs(ticks[1] - wideY(30)) < 0.5 &&
      Math.abs(y100 - wideY(75)) < 0.5 && under > 12 && under < 24,
      'NR ' + !!txt.NR + ', "0" at y ' + y0 + ' (wide 30 = ' + wideY(30).toFixed(1) + '), "100" at y ' + y100 + ' (wide 75 = ' + wideY(75).toFixed(1) + ')');
  }

  /* ---- A JUMP IS DRAWN OVER A FEW PAINTS (owner's brief, 2026-12-22): at 3600x one update carries six plant minutes. Everything on the
   * loop reads the one eased number. It is history, not state of the plant (critic L-5): a rewind, a load, a stopped clock or
   * another plant shows the truth at once. ------------- */
  function timedSnap(t, hv, cv, run) { var sn = legSnap(hv, cv); sn.metadata = Object.assign({}, sn.metadata, { sim_time: t, running: run !== false }); return sn; }
  function r3(v) { return typeof v === 'number' ? +v.toFixed(3) : null; }   // a missing number is a red check, not a crash of the run
  function hotV(sn) { return r3(D.pipeFlow('pms2ktjq4ma', sn).v); }
  var from0 = function (t) { hotV(timedSnap(t, 0, 0, false)); };
  from0(100);
  var seq = [], j; for (j = 1; j <= 12; j++) seq.push(hotV(timedSnap(100 + j, 0.8, 0.8)));
  var jumpMax = seq.reduce(function (m, v, i) { return Math.max(m, v - (i ? seq[i - 1] : 0)); }, 0), arrive = seq.indexOf(0.8) + 1;
  q('a jump of 80 points is drawn over a few paints: no step over 20 points, never back, there within 10', jumpMax <= 0.2001 && arrive >= 3 && arrive <= 10 &&
    seq.every(function (v, i) { return !i || v >= seq[i - 1]; }), seq.join(' '));
  from0(200); var small = hotV(timedSnap(201, 0.02, 0.02));
  q('an ordinary change (2 points) is drawn as it comes', small === 0.02, String(small));
  from0(300); var mid1 = timedSnap(301, 0.8, 0.6), md2 = [hotV(mid1), D.compProps({ id: 'ims2kt7fu64' }, mid1).v, D.compProps({ id: 'reactorVessel' }, mid1).hotVoid, D.compProps({ id: 'steamGenerator' }, mid1).hotVoid, D.loopFill(mid1).hot].map(r3);
  var cm = [D.pipeFlow('pms2kovvgnh', mid1).v, D.pipeFlow('pms3ytzwwqw', mid1).v, D.compProps({ id: 'imrobpq4a70' }, mid1).v, D.compProps({ id: 'steamGenerator' }, mid1).coldVoid].map(r3);
  q('part way through a jump the pipe, the tee, the vessel, the steam generator and the pump all show the same steam',
    allOf(md2, md2[0]) && md2[0] > 0 && md2[0] < 0.8 && allOf(cm, cm[0]) && cm[0] > 0 && cm[0] < 0.6, md2.join() + ' / ' + cm.join());
  var snaps = { rewind: function () { return hotV(timedSnap(40, 0.8, 0.8)); }, 'stopped clock': function () { return hotV(timedSnap(501, 0.8, 0.8, false)); },
    'a day\'s jump': function () { return hotV(timedSnap(500 + 86401, 0.8, 0.8)); }, load: function () { D.loopFillReset(); return hotV(timedSnap(501, 0.8, 0.8)); },
    'another plant': function () { bindWorld(w); return hotV(timedSnap(501, 0.8, 0.8)); } };
  var snapGot = Object.keys(snaps).map(function (k) { from0(500); return k + ' ' + snaps[k](); });
  q('a rewind, a stopped clock, a load, a jump past a day and another plant show the new steam at once', snapGot.every(function (g) { return / 0\.8$/.test(g); }), snapGot.join(', '));
  D.loopFillReset();
  /* the highlight vocabulary: the two labels the checklists use reach their components */
  q('highlight labels "Pressurizer" and "Steam Generator" resolve through the control-label map',
    D.controlLabelItem('Pressurizer') === 'pressurizer' && D.controlLabelItem('Steam Generator') === 'steamGenerator',
    D.controlLabelItem('Pressurizer') + ' / ' + D.controlLabelItem('Steam Generator'));


  /* ---- RCP CAVITATION ON THE BOARD (owner 2026-11-13: "a vibration effect or ... cartoon indication around the RCP") ---------
   * The prop is the plant's own rcp_cavitating, and only while the pump is TURNING. Three cases through compProps, then the
   * art in the fake DOM: it gets its class and its marks only when told, and a stopped rotor never draws them. */
  if (!rec) head('RCP CAVITATION  [prop = plant flag AND turning; the art draws the shake ring + arcs]');
  function rcpSnap(cav, running, speedPct, coldVoid) {
    var sn = legSnap(0.1, coldVoid == null ? 0.1 : coldVoid);
    var ts = {}; Object.keys(sn.true_state).forEach(function (k) { ts[k] = sn.true_state[k]; }); ts.rcp_cavitating = cav; ts.pump_running = running; sn.true_state = ts;
    var ins = {}; Object.keys(sn.instruments || {}).forEach(function (k) { ins[k] = sn.instruments[k]; }); ins.rcp_running = running; sn.instruments = ins;
    var cs = {}; Object.keys(sn.control_state || {}).forEach(function (k) { cs[k] = sn.control_state[k]; });
    cs.pumps = [{ id: 'rcp', speed_pct: speedPct, flow_pct: speedPct }]; sn.control_state = cs;
    return sn;
  }
  var cvRun = D.compProps({ id: 'imrobpq4a70' }, rcpSnap(true, true, 100)).cavitating;
  var cvStop = D.compProps({ id: 'imrobpq4a70' }, rcpSnap(true, false, 0)).cavitating;
  var cvOff = D.compProps({ id: 'imrobpq4a70' }, rcpSnap(false, true, 100)).cavitating;
  q('RCP cavitating prop: true when cavitating AND turning; false when cavitating but stopped; false when not cavitating',
    cvRun === true && cvStop === false && cvOff === false, 'run ' + cvRun + ', stopped ' + cvStop + ', not cavitating ' + cvOff);
  /* ADAPTIVE SMOOTHING (owner, 2026-12-22) on the driver's own reading, a synthetic instrument: calm when steady, close behind a ramp, at once
   * on a step, at the step sizes of 1x, 5x, 10x and 60x (critic round 1: tuned at 1x only, it was twice as jumpy at 5x and 10x). The limits sit between
   * the filter and its faults, both MEASURED here: rms with a fixed threshold 0.111 / 0.151 / 0.192 at 0.5 / 1 / 6 s; the old fixed filter trails by 0.17. */
  (function () {
    var seed = 7, T = 1e6, base = rcpSnap(false, true, 100);
    function U() { seed = (seed * 1664525 + 1013904223) >>> 0; return (seed + 0.5) / 4294967296; }
    function G() { return Math.sqrt(-2 * Math.log(U())) * Math.cos(2 * Math.PI * U()); }
    function rd(id, v, dt) { var i = {}; Object.keys(base.instruments).forEach(function (q) { i[q] = base.instruments[q]; }); i[id] = v; T += dt;
      return D.dampedInstruments({ metadata: { sim_time: T }, instruments: i, true_state: base.true_state, control_state: base.control_state })[id]; }
    var ok = true, say = [];
    [[0.1, 0.04, 0.12], [0.5, 0.085, 0.13], [1, 0.115, 0.13], [6, 0.175, 0.13]].forEach(function (c) {
      var dt = c[0], v = 80, i, e = 0, m = 0, w = 0, x, per = Math.round(120 / dt), skip = Math.ceil(20 / dt);
      rd('power_range', v, dt);
      for (i = 0; i < 6000; i++) { x = rd('power_range', v + 0.2 * G(), dt); if (i > 600) w += (x - v) * (x - v); }
      for (i = 0; i < 6000; i++) { if (i % per === 0) { v = 80; rd('power_range', 20, dt); rd('power_range', v, dt); } v += 0.0833 * dt; x = rd('power_range', v + 0.2 * G(), dt); if (i % per > skip) { e += v - x; m++; } }
      var rms = Math.sqrt(w / 5399), lag = e / m, step = rd('power_range', 20, dt);
      if (!(rms < c[1] && Math.abs(lag) < c[2] && step === 20)) ok = false;
      say.push(dt + ' s: rms ' + rms.toFixed(3) + ', behind ' + lag.toFixed(3) + ', step ' + step);
    });
    q('board smoothing is adaptive at 1x, 5x, 10x and 60x: calm at steady power, close behind a 5 % a minute ramp, no delay on a trip', ok, say.join(' | '));
  })();
  /* THE FIGURES STAND STILL (owner, 2026-12-26: "a lot of noise in the readings. Check the filters"): ten broadcasts a second, the instruments' own noise, a steady
   * plant. The figure as the board rounds it changes at most once in 2 s at every speed, whatever the last digit sits on; a step and a ramp still show. ΔREF moves with Coolant temp */
  (function () {
    var seed = 11, T = 5e6, base = rcpSnap(false, true, 100), say = [], ok = true, same = 0, C = globalThis.RD.PWR_CONFIG.instruments;
    function U() { seed = (seed * 1664525 + 1013904223) >>> 0; return (seed + 0.5) / 4294967296; }
    function G() { return Math.sqrt(-2 * Math.log(U())) * Math.cos(2 * Math.PI * U()); }
    var R = { power_range: [99.65, function (v) { return v.toFixed(1); }], tavg: [304.72, function (v) { return Math.round(v * 1.8 + 32); }], primary_pressure: [2235.5 / 145.0377, function (v) { return Math.round(v * 145.0377); }], pzr_level: [61.5, Math.round] };
    [1, 5, 10, 60].forEach(function (acc) {
      var last = {}, n = {}, worst = 0, off = 0;
      for (var i = 0; i < 1400; i++) {
        T += 0.1 * acc; var ins = {}; Object.keys(base.instruments).forEach(function (q) { ins[q] = base.instruments[q]; });
        Object.keys(R).forEach(function (k) { ins[k] = R[k][0] + C[k].noise * G(); }); ins.tref = 304; ins.tavg_tref_dev = ins.tavg - 304; if (i >= 1300) ins.power_range -= (i - 1299) * 0.25;
        var o = D.dampedInstruments({ metadata: { sim_time: T, time_acceleration: acc }, instruments: ins, true_state: base.true_state, control_state: base.control_state });
        if (Math.abs(o.tavg - 304 - o.tavg_tref_dev) > 1e-9) same++;
        if (i >= 1300) { if (i > 1310) off = Math.max(off, Math.abs(o.power_range - (99.65 - (i - 1299) * 0.25))); continue; }
        Object.keys(R).forEach(function (k) { var x = R[k][1](o[k]); if (i > 100 && x !== last[k]) n[k] = (n[k] || 0) + 1; last[k] = x; });
      }
      Object.keys(R).forEach(function (k) { worst = Math.max(worst, (n[k] || 0) / 119.9); }); if (worst > 0.55 || off > 1.3) ok = false;
      say.push(acc + 'x: ' + worst.toFixed(2) + ' changes/s, ramp behind ' + off.toFixed(2));
    });
    q('a figure at a steady plant changes at most once in 2 s at 1x, 5x, 10x and 60x, and a falling power is followed within 1.3 %', ok, say.join(' | '));
    q('ΔREF is the drawn Coolant temp less its program, in every broadcast', same === 0, same + ' apart');
  })();
  function surTxt(v) { var sn = rcpSnap(false, true, 100), i = {}; Object.keys(sn.instruments).forEach(function (k) { i[k] = sn.instruments[k]; }); i.startup_rate = v; sn.instruments = i; sn.metadata = {};   /* no time: the display damping starts fresh */ return D.valueFor({ id: 'imro6qsncb9' }, sn).text; }
  var st = [surTxt(-0.004), surTxt(0.004), surTxt(-0.02), surTxt(0.02)].join(' ');
  q('STARTUP RATE that rounds to zero has no sign, a real rate keeps it', st === '0.00 0.00 -0.02 +0.02', st);
  /* the bubbles' two drives: the coolant pump's suction margin, the condensate pump's hotwell */
  function bubRcp(f, c, v, on) { var sn = rcpSnap(c, on !== false, on === false ? 0 : 100); sn.true_state.rcp_cavitation_frac = f; sn.true_state.cold_leg_void_fraction = v; return D.compProps({ id: 'imrobpq4a70' }, sn).bubbles; }
  var br = [bubRcp(0, false, 0), bubRcp(0.05, false, 0), bubRcp(0.3, false, 0), bubRcp(0.05, false, 0), bubRcp(0.01, false, 0), bubRcp(0.8, true, 0), bubRcp(1, true, 0.3), bubRcp(1, true, 0.3, false)].join('');
  q('RCP bubbles: none far from boiling, one ring from the onset (held to 3 %), two when it cavitates, three when the loop voids, none stopped', br === '00110230', br);
  function bubCd(hw, f) { var sn = rcpSnap(false, true, 100), i = {}; Object.keys(sn.instruments).forEach(function (k) { i[k] = sn.instruments[k]; }); sn.instruments = i; sn.true_state.condensate_flow_normalized = f; sn.true_state.hotwell_level_pct = hw; return D.compProps({ id: 'imrqvzbd9hd' }, sn).bubbles; }
  var bc = [bubCd(50, 1), bubCd(5.2, 1), bubCd(4.8, 1), bubCd(5.2, 1), bubCd(5.5, 1), bubCd(3, 0.6), bubCd(1, 0.2), bubCd(1, 0)].join('');
  q('condensate pump bubbles: none above the 5 % suction knee, more as the hotwell empties, none with no flow', bc === '00110230', bc);
  var pm = buildPump();
  q('the pump component builds in the fake DOM (the harness itself)', !!pm && !!pm.arcs && !!pm.ring && !!pm.svg, pm ? 'ok' : 'component missing');
  if (pm) {
    var up = function (cav, run, lv) { pm.inst.update({ running: run, speed: 1, temp: 290, cavitating: cav, shake: lv }); return { cls: pm.svg.attrs['class'], arcs: pm.arcs.style.display, ring: pm.ring.style.display }; };
    var aOn = up(true, true), aOff = up(false, true), aStop = up(true, false);
    q('the pump art draws the rcp-cav class, shake ring and vibration arcs when cavitating, and clears them after',
      aOn.cls === 'rcp-cav lv1' && aOn.arcs === '' && aOn.ring === '' && aOff.cls === '' && aOff.arcs === 'none' && aOff.ring === 'none',
      JSON.stringify(aOn) + ' / ' + JSON.stringify(aOff));
    q('a stopped pump never draws cavitation even if told to', aStop.cls === '' && aStop.arcs === 'none', JSON.stringify(aStop));
    var a2 = up(true, true, 2).cls, a3 = up(true, true, 3).cls;
    q('the shake level reaches the art as its severity class', a2 === 'rcp-cav lv2' && a3 === 'rcp-cav lv3', a2 + ' / ' + a3);
  }
  /* THREE LEVELS OF SHAKE (owner 2026-12-11), off the cold-leg void, stepping down 5 points lower than they step up.
   * INJECTION: drop the hysteresis terms in the wiring -> the 0.47 and 0.17 steps read 2 and 1 and this goes red. */
  var shk = function (cav, v) { return D.compProps({ id: 'imrobpq4a70' }, rcpSnap(cav, true, 100, v)).shake; };
  var lvls = [shk(false, 0.6), shk(true, 0.05), shk(true, 0.25), shk(true, 0.6), shk(true, 0.47), shk(true, 0.44), shk(true, 0.17), shk(true, 0.14), shk(false, 0.3)].join();
  q('RCP shake: none without cavitation, 1 / 2 / 3 at 5 / 25 / 60 % void, held at 47 and 17 %, down at 44 and 14 %', lvls === '0,1,2,3,3,2,2,1,0', lvls);


  /* ---- THE RCP SHOWS WHAT IT PUMPS; THE VESSEL SHOWS WHAT FILLS IT; THE LEAK SHOWS (owner 2026-11-13) ------------------------
   * The pump holds the cold-leg pipes' own steam fraction, so casing and run cannot disagree. The vessel is fed froth (pumps turning
   * over a mostly-void core) and hotVoid (the hot leg's). The relief line and the quench tank pass only when the valve is
   * TRULY open AND the block valve is open, whatever the lamp says (owner, 2026-12-25: "The drawing shows the real flow ... the
   * indication in TMI is what is wrong"; amends #943, whose rows held the reverse until 2026-12-26). The lamp's own word and
   * color stay on `porv_indicator`: asserted beside each row. */
  if (!rec) head('PUMP CONTENTS, VESSEL FROTH/STEAM, RELIEF FLOW  [owner 2026-11-13]');
  var pumpPhase = function (cv) { return D.compProps({ id: 'imrobpq4a70' }, rcpSnap(false, true, 100, cv)).v; };
  var coldPipe = function (cv) { return D.pipeFlow('pms2kovvgnh', legSnap(0.1, cv)).v; };
  var pa = pumpPhase(0.2), pb = pumpPhase(0.9), pc = pumpPhase(0.5);
  var ca = coldPipe(0.2), cb = coldPipe(0.9), cc = coldPipe(0.5);
  q('the coolant pump holds the cold leg\'s own steam: 0.2, 0.9, 0.5, with no memory of the last', pa === 0.2 && pb === 0.9 && pc === 0.5, pa + '/' + pb + '/' + pc);
  q('...and the pump agrees with the cold-leg pipe at each of those voids',
    pa === ca && pb === cb && pc === cc, 'pump ' + [pa, pb, pc] + ' pipe ' + [ca, cb, cc]);
  var pmc = buildPump();
  if (pmc) {
    pmc.inst.update({ running: true, speed: 1, temp: 300, contents: 'steam' });
    var cSteam = pmc.svg.attrs['data-contents'];
    pmc.inst.update({ running: true, speed: 1, temp: 290, contents: 'water' });
    q('the pump art records steam vs water contents', cSteam === 'steam' && pmc.svg.attrs['data-contents'] === 'water', cSteam + ' / ' + pmc.svg.attrs['data-contents']);
  }

  function vSnap(pumpsOn, coreVoid, unc, hotVoid) {
    var sn = rcpSnap(false, pumpsOn, pumpsOn ? 100 : 0, 0.1);
    var ts = {}; Object.keys(sn.true_state).forEach(function (k) { ts[k] = sn.true_state[k]; });
    ts.core_void_fraction = coreVoid; ts.core_uncovered_frac = unc; ts.primary_void_fraction = hotVoid; sn.true_state = ts;
    return sn;
  }
  /* RE-FORMED 2026-12-22 (owner: "We should add bottom of the vessel able to drain. We could add a froth layer."), HR10. The old
   * checks held a FLAG: froth true with the pumps turning, core void over 0.5 and nothing uncovered. MEASURED on live rides, the
   * drawing hid the layer in every state that flag allowed, so they were green over a layer nobody ever saw. These build the art
   * through the real wiring and read the drawn heights.
   *   KEPT, stronger: rods the fuel model publishes uncovered (#947, #896) stand in STEAM above the froth, pumps on AND off.
   *   DROPPED: "no froth with the pumps stopped". A stopped core still boils up over its water (pwr2_fuel `swell_void`); what
   *   stopping the pumps changes is how high the mixture stands, and that is asserted. */
  var rvA = buildVessel();
  q('the reactor vessel component builds in the fake DOM (the harness itself)', !!rvA && !!rvA.froth, rvA ? 'ok' : 'component missing');
  if (rvA) {
    var role = function (r) { return rvA.all.filter(function (n) { return n.attrs && n.attrs['data-role'] === r; })[0]; };
    var nFroth = role('rv-froth-clip'), nPool = role('rv-pool-clip'), nBody = role('rv-downcomer-clip'), nLine = role('rv-surface'), nBf = role('rv-body-froth-clip');
    var shownN = function (n) { return n.attrs.display !== 'none'; };
    /* lp, dc, core, hot: node voids; unc: published uncovery. The driver keeps no level of its own; a second call is the same answer */
    var vessel = function (o) {
      var sn = vSnap(o.pumps !== false, o.core, o.unc, o.hot == null ? o.core : o.hot);
      delete sn.true_state.lower_plenum_void_fraction; delete sn.true_state.downcomer_void_fraction;
      if (o.lp != null) { sn.true_state.lower_plenum_void_fraction = o.lp; sn.true_state.downcomer_void_fraction = o.dc == null ? o.lp : o.dc; }
      Object.keys(o.ts || {}).forEach(function (k) { sn.true_state[k] = o.ts[k]; });
      rvA.inst.update(D.compProps({ id: 'reactorVessel' }, sn));
      var on = shownN(rvA.froth), top = +nLine.attrs.y1;
      return { froth: on, dens: +rvA.froth.attrs.opacity, top: top, line: shownN(nLine), frothTop: on ? +nFroth.attrs.y : null,
               inner: on ? +nFroth.attrs.y + +nFroth.attrs.height : top, pool: +nPool.attrs.height, dc: +nBody.attrs.y, body: +nBody.attrs.height,
               bodyFroth: +nBf.attrs.height };
    };
    var J = JSON.stringify, FUEL_TOP = 280, FUEL_FOOT = 452, PLATE = 472, HEAD = 590;
    var aPow = vessel({ lp: 0, core: 0.01, hot: 0, unc: 0 });
    q('vessel at power: full to the brim, no froth, no water line', !aPow.froth && !aPow.line && aPow.dc === 240 && aPow.body === HEAD - 240, J(aPow));
    var aPump = vessel({ lp: 0.85, core: 0.85, unc: 0 });
    q('vessel, pumps on, every node 85 % steam, rods covered: froth from above the fuel down past the core plate, water only in the lower head',
      aPump.froth && aPump.frothTop < FUEL_TOP && aPump.inner >= PLATE && aPump.dc > PLATE && aPump.dc < HEAD && aPump.bodyFroth > 200, J(aPump));
    /* the height follows the engine: more steam, less water under the froth */
    var hts = [0.1, 0.3, 0.5, 0.7, 0.9].map(function (v) { return vessel({ lp: v, core: v, unc: 0 }); });
    q('...and the water under it falls as the steam grows, in both legs, which stand level with each other at equal void',
      hts.every(function (o, i) { return o.froth && (!i || (o.dc > hts[i - 1].dc && o.inner >= hts[i - 1].inner)) && (o.dc >= PLATE || o.dc === 240 || o.dc === o.inner); }),
      J(hts.map(function (o) { return [o.inner, o.dc]; })));
    var aStop = vessel({ pumps: false, lp: 0.56, core: 0.7, unc: 0.4 }), aDryout = vessel({ lp: 0.9, core: 0.98, unc: 0.4 });
    q('vessel, 40 % of the rods published uncovered: they stand ABOVE the froth, pumps stopped or turning (#947, #896)',
      [aStop, aDryout].every(function (o) { return o.froth && Math.abs(o.frothTop - (FUEL_TOP + 0.4 * (FUEL_FOOT - FUEL_TOP))) < 0.5 && o.top === o.frothTop; }), J([aStop, aDryout]));
    var pOn = vessel({ lp: 0.6, core: 0.7, unc: RD.pwr2.fuel.uncoveredFrac(1, 0.7) }), pOff = vessel({ pumps: false, lp: 0.6, core: 0.7, unc: RD.pwr2.fuel.uncoveredFrac(0, 0.7) });
    q('...so stopping the pumps over a core 70 % steam drops the froth off the top of the fuel, by the fuel model\'s own law',
      pOn.froth && pOff.froth && pOn.frothTop < FUEL_TOP && pOff.frothTop > FUEL_TOP + 60, J([pOn, pOff]));
    var aDrain = [0.2, 0.5, 0.8].map(function (v) { return vessel({ pumps: false, lp: v, dc: 1, core: 1, unc: 1 }); });
    q('the bottom of the vessel drains: a dry core over a lower plenum 20 / 50 / 80 % steam draws one line falling through the lower head, no froth',
      aDrain.every(function (o, i) { return !o.froth && o.line && o.pool === 0 && Math.abs(o.dc - o.top) < 0.5 && Math.abs((o.dc - PLATE) / (HEAD - PLATE) - [0.2, 0.5, 0.8][i]) < 0.03; }), J(aDrain));
    var aEmpty = vessel({ pumps: false, lp: 1, core: 1, unc: 1 });
    q('...and an empty vessel holds no water, no froth and no water line', !aEmpty.froth && !aEmpty.line && aEmpty.pool === 0 && aEmpty.body === 0, J(aEmpty));
    var aLag = vessel({ pumps: false, lp: 1, core: 1, unc: 0.9 });
    q('...nor foam while the published uncovery is still settling over a vessel already empty', aLag.dens === 0 && !aLag.line, J(aLag));
    var aRefill = vessel({ lp: 0, dc: 0.06, core: 0.9, unc: 0.2 });
    q('a refill: the downcomer stands full while the core is still mostly froth', aRefill.dc === 240 && aRefill.froth && aRefill.inner > 400, J(aRefill));
    /* ONE SURFACE, NO JUMP: the engine's own uncovery law over a stalled loop, dried to the last drop and refilled the same way */
    (function () {
      var prev = null, worst = 0, up = 0, seq = [];
      for (var k = 0; k <= 8000; k++) {
        var cv = k / 8000, lo = Math.max(0, Math.min(1, (cv - 0.05) / 0.95)), o = vessel({ pumps: false, lp: lo, core: cv, unc: RD.pwr2.fuel.uncoveredFrac(0, cv) });
        if (prev) { worst = Math.max(worst, Math.abs(o.top - prev.top), Math.abs(o.dc - prev.dc)); if (o.top < prev.top - 0.3 || o.dc < prev.dc - 0.3) up++; }
        prev = o; seq.push(o.top);
      }
      q('a vessel that dries empties in one fall from the plenum to the bottom of the head: never up, no jump at the core plate',
        worst < 3 && up === 0 && prev.top > 580 && Math.max.apply(null, seq) === prev.top, 'largest step ' + worst + ' of 430 units, reversals ' + up + ', ends ' + prev.top);
    })();
    var b1 = J(vessel({ lp: 0, core: 0.01, hot: 0, unc: 0 }));
    q('...and a rewind out of a dry vessel draws the full one again', b1 === J(aPow), b1);
    var aOld = vessel({ core: 0.8, unc: 0.5 });
    q('a snapshot without the lower voids (an older save) keeps the lower plenum full and draws no froth', !aOld.froth && aOld.top === 366 && aOld.dc === 366 && aOld.body === HEAD - 366, J(aOld));
    /* the water at 60 % steam everywhere, worked from the ENGINE's volumes: 40 % of each node, the lower plenum topped up first */
    var gv = function (id) { return RD.pwr2.geometry.NODES.filter(function (n) { return n.id === id; })[0].V; };
    var gIn = gv('core') + gv('upper_plenum'), keep = 1 - 0.6 * gv('lower_plenum') / (0.4 * (gIn + gv('downcomer')));
    var gWant = PLATE - (PLATE - FUEL_TOP) * 0.4 * gIn * keep / gv('core'), aVol = vessel({ lp: 0.6, core: 0.6, unc: 0 });
    q('the drawing stacks the water in the engine\'s own node volumes', Math.abs(aVol.inner - gWant) < 0.4 && Math.abs(aVol.dc - gWant) < 0.4, aVol.inner + ' / ' + aVol.dc + ' against ' + gWant.toFixed(2));
    var sH = function (hot, on) { return D.compProps({ id: 'reactorVessel' }, vSnap(on, 0.8, 0, hot)).hotVoid; };
    q('the plenum is told the hot leg\'s own steam, pumps on or off', sH(1, true) === 1 && sH(0.4, false) === 0.4 && sH(0, true) === 0, '');
    var thr = rvA.all.filter(function (n) { return n.attrs && n.attrs['data-role'] === 'hot-outlet'; })[0], thF = [0, 0.3, 0.56, 1].map(function (v) { rvA.inst.update({ thot: 320, hotVoid: v }); return thr.attrs.fill; }).join();
    q('the outlet nozzle is painted at that same steam, 0 to 100 %, with no switch', thF === 'water@320,mix0.30@320,mix0.56@320,mix1.00@320', thF);
    var glowEl = rvA.all.filter(function (n) { return n.attrs && n.attrs['class'] === 'rv-core-pulse'; })[0];
    vessel({ lp: 0.7, core: 0.9, unc: 0.6, ts: { clad_temp_c: 1300, fuel_damaged: true, oxidation_frac: 0.1 } });
    q('the damage glow still applies over the froth, and is drawn AFTER it (never under the steam/froth overlay)',
      shownN(rvA.froth) && glowEl && shownN(glowEl) && rvA.frothIdx < rvA.all.indexOf(glowEl), 'froth z ' + rvA.frothIdx + ' < glow z ' + rvA.all.indexOf(glowEl));
  }

  /* relief line + quench tank: four cases of (indicated open, block valve open) */
  function reliefSnap(popen, blockOpen) {
    var sn = legSnap(0.1, 0.1);
    var ts = {}; Object.keys(sn.true_state).forEach(function (k) { ts[k] = sn.true_state[k]; }); ts.porv_open = popen; ts.porv_stuck = ts.porv_manual_open = false; sn.true_state = ts;   /* the lamp is always the OPPOSITE of the disc: the drawing must not read it */
    var cs = {}; Object.keys(sn.control_state || {}).forEach(function (k) { cs[k] = sn.control_state[k]; }); cs.porv_block_open = blockOpen; sn.control_state = cs;
    var ins = {}; Object.keys(sn.instruments || {}).forEach(function (k) { ins[k] = sn.instruments[k]; }); ins.porv_indicator = popen ? 'closed' : 'open'; sn.instruments = ins;
    return sn;
  }
  var rl = [[true, true], [true, false], [false, true], [false, false]].map(function (c) {
    var sn = reliefSnap(c[0], c[1]);
    return { pipe: !!(D.pipeFlow('pms3tdwi5n9', sn) || {}).active, tank: D.compProps({ id: 'imrsi2svtgn' }, sn).receiving };
  });
  q('relief line and quench tank pass ONLY when the valve is TRULY open AND the block valve is open (the lamp says the opposite throughout)',
    rl[0].pipe === true && rl[0].tank === true && !rl[1].pipe && rl[1].tank === false && !rl[2].pipe && rl[2].tank === false && !rl[3].pipe && rl[3].tank === false,
    JSON.stringify(rl));
  /* The drawn PORV is the real disc: disc, block-valve line, relief line and quench tank. With stuck_porv_open and the lamp CLOSED all four draw the flow, and the lamp's word still
   * reads CLOSED. INJECTION: any one of the four reads (porv, imrppb3kuav, reliefFlowing, lineFrac) back on the lamp -> red (mutations 'schematic PORV ... reads the lamp' below). */
  function porvSnap(ind, trueOpen, tail) {
    var sn = reliefSnap(true, true), ts = {}, ins = {};
    Object.keys(sn.true_state).forEach(function (k) { ts[k] = sn.true_state[k]; }); ts.porv_open = trueOpen; ts.porv_tailpipe_temp_c = tail; sn.true_state = ts;
    Object.keys(sn.instruments).forEach(function (k) { ins[k] = sn.instruments[k]; }); ins.porv_indicator = ind; sn.instruments = ins;
    return sn;
  }
  function porvRead(sn) {
    var p = D.compProps({ id: 'porv' }, sn), v = D.compProps({ id: 'imrppb3kuav' }, sn);
    return { disc: !!p.open, discFlow: !!p.flowing, valveFlow: !!v.flow, pipe: !!(D.pipeFlow('pms3tdwi5n9', sn) || {}).active,
      tank: !!D.compProps({ id: 'imrsi2svtgn' }, sn).receiving, tail: D.pipeTemp('pms3tdwi5n9', sn), word: (D.valueFor({ id: 'ims2jf7fv7m' }, sn) || {}).text };
  }
  /* the porv comp's `flowing` takes the block valve from control_state.porv_block_open: disc open (porv_open is false behind a shut block valve, porv_manual_open says it) + block valve SHUT = open, not flowing.
   * INJECTION: hard-code the block valve open in the porv comp -> red. */
  var pvBlk = porvRead((function () { var sn = porvSnap('closed', false, 80), cs = {}; sn.true_state.porv_manual_open = true; Object.keys(sn.control_state || {}).forEach(function (k) { cs[k] = sn.control_state[k]; }); cs.porv_block_open = false; sn.control_state = cs; return sn; })());
  q('disc truly OPEN with the block valve SHUT: the disc is drawn open, nothing flows (disc, valve, line, tank)',
    pvBlk.disc && !pvBlk.discFlow && !pvBlk.valveFlow && !pvBlk.pipe && !pvBlk.tank, JSON.stringify(pvBlk));
  var pvStuck = porvRead(porvSnap('closed', true, 150)), pvHealthy = porvRead(porvSnap('open', true, 150)), pvSeated = porvRead(porvSnap('closed', false, 80));
  q('stuck-open PORV, lamp CLOSED (commanded open then closed): disc, line and tank draw the real flow, the word reads CLOSED; tailpipe at the leak\'s temperature',
    pvStuck.disc && pvStuck.discFlow && pvStuck.valveFlow && pvStuck.pipe && pvStuck.tank && pvStuck.word === 'CLOSED' && Math.round(pvStuck.tail) === 150, JSON.stringify(pvStuck));
  q('healthy PORV commanded open (lamp OPEN): disc open, line and tank flowing; seated and shut: nothing draws',
    pvHealthy.disc && pvHealthy.discFlow && pvHealthy.valveFlow && pvHealthy.pipe && pvHealthy.tank &&
    !pvSeated.disc && !pvSeated.discFlow && !pvSeated.valveFlow && !pvSeated.pipe && !pvSeated.tank, JSON.stringify([pvHealthy, pvSeated]));
  /* A SHUT BLOCK VALVE CUTS THE LINE ABOVE IT OFF THE PRESSURIZER (owner 2026-12-11: "With the PORV block valve closed the
   * line above it still showed water the same temperature as the line below it"). Solid pressurizer, valve stuck open: the
   * leg below reads water at saturation, the leg above and the tailpipe read steam at the tailpipe temperature.
   * INJECTION: drop blockShut from the pms3tcop5ni temperature and phase -> red. */
  var solidSnap = function (blockOpen) { var sn = reliefSnap(true, blockOpen);   /* reliefSnap's true_state is its own copy */
    Object.assign(sn.true_state, { pzr_level_pct: 100, porv_tailpipe_temp_c: 60, pressure_mpa: 15 }); return sn; };
  var blk = [false, true].map(function (o) { var sn = solidSnap(o); return ['pms3tda86bw', 'pms3tcop5ni', 'pms3tdwi5n9'].map(function (id) {
    return (D.pipeFlow(id, sn) || {}).phase + '@' + Math.round(D.pipeTemp(id, sn)); }).join(' '); });
  q('PORV block valve shut: the leg above it and the tailpipe hold steam at the tailpipe temperature; open, the solid pressurizer\'s water',
    /^water@342 steam@60 steam@60$/.test(blk[0]) && /^water@342 water@342 water@60$/.test(blk[1]), blk.join(' / '));
  /* THE PRESSURIZER CODE SAFETIES (owner 2026-12-11, "Build it it sounds good": a valve symbol marked SAFETY beside the
   * PORV, shut, open with steam flow while lifting; a SAFETY SHUT/OPEN word under the PORV word; no controls).
   * One signal drives all four pieces. The frames below are a 60x ride's: a lift shorter than a frame shows only as the
   * plant's opening count moving (1050), and OPEN holds 20 plant-seconds past the last moment seen open.
   * INJECTIONS: drop the count, the hold or the rewind reset in safetyLifting -> the word sequence goes red; stop the shell
   * publishing safety_lift_count -> the live-plant check goes red. */
  var sfLive = w.snap();
  var sfSnap = function (t, on, n, acc) { var sn = {}; Object.keys(sfLive).forEach(function (k) { sn[k] = sfLive[k]; });
    var ins = {}; Object.keys(sfLive.instruments).forEach(function (k) { ins[k] = sfLive.instruments[k]; });
    ins.safety_relief_active = on; ins.safety_lift_count = n; sn.instruments = ins;
    var md = {}; Object.keys(sfLive.metadata || {}).forEach(function (k) { md[k] = sfLive.metadata[k]; }); md.sim_time = t; md.time_acceleration = acc || 10; sn.metadata = md; return sn; };
  var sfWord = function (sn) { return D.valueFor({ id: 'bdSafetyStatus' }, sn); };
  q('the healthy plant publishes its safety-valve opening count, 0, and the SAFETY word reads SHUT in the PORV word\'s green',
    IN0(sfLive).safety_lift_count === 0 && IN0(sfLive).safety_relief_active === false && sfWord(sfLive).text === 'SHUT' && sfWord(sfLive).color === '#5aad7c',
    JSON.stringify({ n: IN0(sfLive).safety_lift_count, w: sfWord(sfLive) }));
  var sfSeq = [[1000, false, 0], [1010, true, 1], [1020, false, 1], [1029, false, 1], [1031, false, 1], [1037, false, 2], [1050, false, 2], [1058, false, 2],
    [1200, false, 3], [900, false, 3]]
    .map(function (x) { return sfWord(sfSnap(x[0], x[1], x[2])).text; }).join();
  q('SAFETY word at 10x: OPEN while lifting and 20 s after; a lift between two updates lights it; not after a jump; a rewind clears it',
    sfSeq === 'SHUT,OPEN,OPEN,OPEN,SHUT,OPEN,OPEN,SHUT,SHUT,SHUT', sfSeq);
  /* 3600x: one update is 360 plant-s, so every lift falls between two (critic M2). Held 2.5 updates (900 s); a 2700 s jump
   * with no update between lights nothing; a count that FALLS (a load) lights nothing. */
  var sfFast = [[20000, false, 3], [20360, false, 4], [21000, false, 4], [21300, false, 4], [24000, false, 5], [24360, false, 2]]
    .map(function (x) { return sfWord(sfSnap(x[0], x[1], x[2], 3600)).text; }).join();
  q('SAFETY word at 3600x: a lift between two updates lights it and holds 900 s; a jump and a falling count do not',
    sfFast === 'SHUT,OPEN,OPEN,SHUT,SHUT,SHUT', sfFast);
  var sfOn = sfSnap(2000, true, 3), sfOff = sfSnap(2100, false, 3), sfPipe = function (sn) { var f = D.pipeFlow('pmSafetyDisch', sn) || {}; return (f.active ? 'flow' : 'still') + ' ' + f.phase; };
  var sfDisc = function (sn) { var p = D.compProps({ id: 'bdSafetyValve' }, sn); return JSON.stringify({ open: p.open, flowing: p.flowing }); };
  var sfOnAll = [sfWord(sfOn).text, sfWord(sfOn).color, sfDisc(sfOn), sfPipe(sfOn), D.compProps({ id: 'imrsi2svtgn' }, sfOn).receiving].join(' ');
  var sfOffAll = [sfWord(sfOff).text, sfDisc(sfOff), sfPipe(sfOff), D.compProps({ id: 'imrsi2svtgn' }, sfOff).receiving].join(' ');
  q('lifting: the word reads OPEN in amber, the valve opens and vents, its line to the relief tank flows steam, the tank receives (PORV shut)',
    sfOnAll === 'OPEN #d8a657 {"open":true,"flowing":true} flow steam true', sfOnAll);
  q('reseated: SHUT, the valve shut and still, the line still steam, the tank quiet', sfOffAll === 'SHUT {"open":false,"flowing":false} still steam false', sfOffAll);
  /* THE RELIEF TANK PRESSURE (owner request 2026-12-12): a value drawn INSIDE the tank art that reads the INSTRUMENT (HR1).
   * Fixture where instrument and truth DIFFER: instrument 0.1 MPa gauge (15 psig), truth 0.6 MPa (87 psig). INJECTION: the
   * wiring reads true_state.prt_pressure_mpa -> red. (Presence and placement inside the tank: verify_board_check / the
   * screenshot; this is the driver half.) */
  var prtSn = sfSnap(2300, false, 4), prtIns = {}, prtTs = {};
  Object.keys(prtSn.instruments).forEach(function (k) { prtIns[k] = prtSn.instruments[k]; });
  Object.keys(prtSn.true_state).forEach(function (k) { prtTs[k] = prtSn.true_state[k]; });
  prtIns.prt_pressure = 0.1; prtTs.prt_pressure_mpa = 0.6; prtSn.instruments = prtIns; prtSn.true_state = prtTs;
  var prtV = D.valueFor({ id: 'bdPrtPress' }, prtSn) || {}, prtLive = D.valueFor({ id: 'bdPrtPress' }, sfOff) || {};
  var prtAll = prtV.text + ' ' + prtV.unit + ' | live ' + prtLive.text;
  q('the relief tank pressure reads the INSTRUMENT, in psig (instrument 15 psig, truth 87 psig); the live plant reads the 3 psig normal tank',
    prtV.text === '15' && prtV.unit === 'psig' && prtLive.text === '3', prtAll);
  /* THE HOTWELL LEVEL (#950, 2026-12-16): the condenser drawing's water is the REAL level, % of span (the instrument until the
   * cutaway, 2026-12-26). Fixture where they differ: instrument 30 %, truth 80 %; the live plant opens at the
   * 50 % normal. INJECTION: the constant 55 restored, or the instrument -> red. */
  prtIns.hotwell_level = 30; prtTs.hotwell_level_pct = 80;
  var hwV = (D.compProps({ id: 'condenser' }, prtSn) || {}).hotwellLevel, hwLive = (D.compProps({ id: 'condenser' }, sfOff) || {}).hotwellLevel;
  q('the condenser hotwell level is the REAL one (instrument 30 %, truth 80 %); the live plant reads about its 50 % normal',
    hwV === 80 && Math.abs(hwLive - 50) < 2, hwV + ' | live ' + hwLive);
  /* CONTAINMENT PRESSURE (#100, 2026-12-14): one number beside the relief tank, the INSTRUMENT as gauge. Fixture where
   * instrument and truth differ: instrument 0.2 MPa abs (14.3 psig), truth 0.5 MPa. INJECTION: read true_state -> red. */
  prtIns.containment_pressure = 0.2; prtTs.containment_pressure_mpa = 0.5;
  var ctV = D.valueFor({ id: 'bdCtmtPress' }, prtSn) || {}, ctLive = D.valueFor({ id: 'bdCtmtPress' }, sfOff) || {};
  q('#100: containment pressure reads the INSTRUMENT as psig (instrument 14.3 psig, truth 58.0 psig); the live plant reads a number',
    ctV.text === '14.3' && ctV.unit === 'psig' && /^-?\d+\.\d$/.test(String(ctLive.text)),
    ctV.text + ' ' + ctV.unit + ' | live ' + ctLive.text);
  /* CHARGING FLOW BOX ONLY IN MAN (#69): shown with the pump running in manual, hidden in AUTO and in OFF; an engine that
   * publishes no cvcs_auto keeps it. INJECTION: numberHidden always false -> red. */
  var chH = function (cs) { return D.numberHidden({ id: 'imrpq48hn3t' }, { control_state: cs }); };
  var chAll = [chH({ charging_pump_running: true, cvcs_auto: false }), chH({ charging_pump_running: true, cvcs_auto: true }),
               chH({ charging_pump_running: false, cvcs_auto: false }), chH({ charging_pump_running: true })].join(',');
  q('#69: the charging flow box is shown in MAN only (MAN, AUTO, OFF, no-auto engine)', chAll === 'false,true,true,false', chAll);
  /* Lifting off a water-solid pressurizer the line takes the PORV tailpipe's colour rule (critic H1): water, at the tailpipe
   * temperature. INJECTION: drop safetyLifting from the pmSafetyDisch phase -> red. */
  var sfSolid = sfSnap(2200, true, 4); sfSolid.true_state = Object.assign({}, sfSolid.true_state, { pzr_level_pct: 100, porv_tailpipe_temp_c: 140 });
  var sfSolidPipe = sfPipe(sfSolid) + '@' + Math.round(D.pipeTemp('pmSafetyDisch', sfSolid));
  q('lifting off a solid pressurizer the safety line flows water at the tailpipe temperature, the PORV tailpipe\'s colour', sfSolidPipe === 'flow water@140', sfSolidPipe);
  /* The two relief valves are drawn passing what their own lines carry (critic M1, 2026-12-22: both drew steam between water
   * lines on a solid pressurizer). INJECTION: reliefSides hands the inlet or the outlet 'steam' -> red. */
  var rvSide = function (id, sn) { var p = D.compProps({ id: id }, sn); return p.contents + '@' + Math.round(p.temp) + ' ' + p.outContents + '@' + Math.round(p.outTemp); };
  var rvAll = [rvSide('porv', solidSnap(true)), rvSide('porv', solidSnap(false)), rvSide('bdSafetyValve', sfSolid).replace(/@\d+/, ''), rvSide('bdSafetyValve', sfOff).replace(/@\d+/g, '')].join(' / ');
  q('the relief and safety valves take the phase and temperature of the lines on each side of them (solid, block valve shut, solid, bubble)',
    rvAll === 'water@342 water@60 / steam@60 steam@60 / water water@140 / steam steam', rvAll);
  var rtB = RD.BoardComps['Relief Tank'];
  if (rtB) {
    var rtN = rtB.build({}, { h: fakeH, uid: function (b) { return b; } });
    var rtAll = []; fakeWalk(rtN.el, function (n) { rtAll.push(n); });
    var rim = rtAll.filter(function (n) { return n.attrs && n.attrs['class'] === 'rt-rim'; })[0];
    rtN.inst = rtN; rtN.update({ receiving: true, contents: 'steam' }); var rOn = rim.style.display;
    rtN.update({ receiving: false }); var rOff = rim.style.display;
    q('the quench tank art shows its receiving treatment only while receiving', rOn === '' && rOff === 'none', 'on ' + JSON.stringify(rOn) + ', off ' + JSON.stringify(rOff));
  }

  /* ---- 3. the payload fixes, through the whole stack -------------------------------------- */
  if (!rec) head('ROUND TRIPS  [the #506.1 payload fixes land through service+kernel+shell]');
  /* WHITE-BOX on the pump switch: at 2235 psia a started HHSI pump is DEADHEADED (zero flow
   * against its shutoff head), so every published field (hpi_active, eccs_mode) keys on
   * flow and reads standby either way — the RUNNING state is the thing the STOP fix has to
   * move, and only the engine carries it */
  w.cmd({ action: 'set_hpi', active: true }); w.tick(1);
  var hpiOn = w.svc.engine.eng.ec.hhsiRunning === true;
  var lpiOn = w.svc.engine.eng.ec.lhsiRunning === true;   /* #829: one switch, both trains */
  w.cmd({ action: 'set_hpi', active: false }); w.tick(1);
  q('HPI START starts the pump and STOP secures it (STOP used to START it)',
    hpiOn && lpiOn && w.svc.engine.eng.ec.hhsiRunning === false && w.svc.engine.eng.ec.lhsiRunning === false,
    'hhsiRunning ' + hpiOn + ' -> ' + w.svc.engine.eng.ec.hhsiRunning +
    ', lhsiRunning ' + lpiOn + ' -> ' + w.svc.engine.eng.ec.lhsiRunning);
  w.cmd({ action: 'set_heater', power_pct: 40 }); w.tick(1);
  q('heater MANUAL 40 % lands (used to re-select AUTO)',
    w.snap().control_state.heater_auto === false,
    'heater_auto ' + w.snap().control_state.heater_auto);
  w.cmd({ action: 'set_heater', auto: true }); w.tick(1);
  w.cmd({ action: 'set_letdown', open: true }); w.tick(1);
  var csL = w.snap().control_state;
  q('the letdown lamps latch the commanded OPEN/SHUT (were absent — CLOSED lit forever; row 4 2026-12-14)',
    csL.letdown_open === true,
    'open=' + csL.letdown_open);

  /* ---- THE 17 % LETDOWN ISOLATE ON THE BOARD (#624 / #619 item 24) -------------------------
   * `control_state.letdown_isolated` — the pressurizer low-level protective cut — had ZERO
   * consumers in `ui/`. So while the cut stood, the four lineup lamps kept lighting the
   * operator's last SELECTION over two shut valves, LETDOWN FLOW read 0 gpm, and the only cue
   * on the whole board was the PZR LTDN ISOL annunciator. A dark wire in the direction nobody
   * checks: the field was published correctly and nothing read it.
   *
   * WHITE-BOX ON THE LATCH, deliberately. The PLANT end — level reaching 17 %, the cut latching
   * `cv.letdownIsolated`, the letdown flow going to zero, and an orifice press clearing it once
   * level is back above the 20 % restore point — is pinned in run_pwr2_engine's group Q. What is
   * unpinned, and what shipped wrong, is whether the BOARD reads the flag at all. Driving the
   * plant to 17 % here would spend two plant-hours to establish a boolean that group Q already
   * owns, and would test the drain rather than the lamps.
   *
   * The POSITIVE half is asserted too (a selected lineup still lights): a check that only ever
   * demands darkness passes on a board whose lamps are all dead. */
  var oriIds = ['imrmtin8wm3', 'imrmtimyxef'];   /* SHUT, OPEN (row 4: A and B removed) */
  var litNormal = oriIds.filter(function (id) { return D.buttonActive({ id: id }, w.snap()); });
  var wordNormal = D.valueFor({ id: 'bdLetdownStatus' }, w.snap());
  w.svc.engine.eng.cv.letdownIsolated = true;
  w.tick(1);
  var litIso = oriIds.filter(function (id) { return D.buttonActive({ id: id }, w.snap()); });
  var warnIso = D.buttonWarn({ id: 'imrmtin8wm3' }, w.snap());
  var fitIso = D.buttonFit({ id: 'imrmtin8wm3' }, w.snap());
  var wordIso = D.valueFor({ id: 'bdLetdownStatus' }, w.snap());
  /* 2026-12-22 (owner, the button colour table): SHUT now LIGHTS, white, while the cut stands. It says where the valves
   * are and that shut is right at a low level; it was dark with an amber warn. OPEN still goes dark. */
  q('a standing 17 % letdown isolate darkens OPEN and lights SHUT — the valves are ' +
    'shut whatever the operator last selected (the field had no consumer in ui/ at all)',
    litNormal.length === 1 && litNormal[0] === 'imrmtimyxef' && litIso.join() === 'imrmtin8wm3',
    'lit before: ' + (litNormal.join(',') || 'none') + ' -> lit while isolated: ' +
    (litIso.join(',') || 'none'));
  q('...SHUT is white (off and right), with no caution on it, and the card\'s status word reads ISOLATED',
    fitIso === 'w' && warnIso === false && !!wordIso && wordIso.text === 'ISOLATED' &&
    !!wordNormal && wordNormal.text === 'NORMAL',
    'SHUT colour ' + fitIso + ', warn ' + warnIso + ', word "' + (wordIso && wordIso.text) + '" (was "' +
    (wordNormal && wordNormal.text) + '")');
  /* AND THE CONTROL IS STILL REACHABLE. Dark lamps must not read as a dead panel: pressing any
   * orifice re-lines letdown, because the engine clears the isolate once the level latch itself
   * is gone (`14d9f20`). Driven through the driver's own press handler, not the command. */
  var preIso = w.svc.engine.eng.cv.letdownIsolated === true &&
               w.svc.engine.eng.pz.lowLevelCut !== true;
  D.onButton({ id: 'imrmtimyxef' }, {});
  w.tick(2);
  q('...and the dark lamps are not a dead panel: pressing OPEN re-lines letdown and the ' +
    'lamp comes back',
    preIso && w.svc.engine.eng.cv.letdownIsolated === false &&
    D.buttonActive({ id: 'imrmtimyxef' }, w.snap()) === true &&
    D.buttonWarn({ id: 'imrmtin8wm3' }, w.snap()) === false,
    'pre ' + preIso + ' -> isolated ' + w.svc.engine.eng.cv.letdownIsolated + ', OPEN lit ' +
    D.buttonActive({ id: 'imrmtimyxef' }, w.snap()));
  w.cmd({ action: 'set_letdown', open: true }); w.tick(1);
  w.cmd({ action: 'set_steam_dump', mode: 'closed' }); w.tick(1);
  var dumpOff = w.snap().control_state.steam_dump_auto === false;
  w.cmd({ action: 'set_steam_dump', mode: 'auto' }); w.tick(1);
  q('steam dump CLOSED/AUTO round-trips through the dump_mode door (was refused)',
    dumpOff && w.snap().control_state.steam_dump_auto === true,
    'closed ' + dumpOff + ' -> auto ' + w.snap().control_state.steam_dump_auto);
  /* RAMPING (OWNER RULING 2026-09-28: "Does the steam dump have a status indication on it? If
   * so, we could just have that say ramping."). The card's word says the controller is still
   * walking a lowered DUMP SETPOINT down (pwr2_dumpctl RAMP), and STM PRESS once it has arrived —
   * read off the board driver over a full stack, so a dark wire in either half reddens. The
   * arrival leg types a target 0.002 MPa (0.3 psi) under the working setpoint: about 2 plant-s
   * of walk at 60 degF/hr, arrived well inside the 30 s ridden. */
  (function () {
    var DS = { id: 'imrppq5r7kw' };
    function word(sn) { var r = D.valueFor(DS, sn); return r && r.text !== undefined ? String(r.text) : String(r); }
    var wR = mkWorld('hot_zero_power');
    var w0 = word(wR.snap());
    wR.cmd({ action: 'set_steam_dump_setpoint', mpa: 0.8274 }); wR.tick(30);
    var wMid = word(wR.snap()), flagMid = wR.snap().control_state.steam_dump_ramping;
    var work = wR.svc.engine.eng.dc.pressure_setpoint_mpa;
    wR.cmd({ action: 'set_steam_dump_setpoint', mpa: work - 0.002 }); wR.tick(30);
    var wEnd = word(wR.snap()), flagEnd = wR.snap().control_state.steam_dump_ramping;
    bindWorld(w);
    q('the steam dump status word reads RAMPING while a lowered DUMP SETPOINT is being walked ' +
      'down, and STM PRESS once the walk arrives (2026-09-28 rulings)',
      w0 === 'STM PRESS' && wMid === 'RAMPING' && flagMid === true && wEnd === 'STM PRESS' && flagEnd === false,
      'hold "' + w0 + '" -> 120 psi typed, +30 s "' + wMid + '" (working ' +
      (work * 145.038).toFixed(0) + ' psia) -> arrived "' + wEnd + '"');
    /* ...BUT ONLY WITH THE DUMP OPEN (2026-12-16). MEASURED full stack before the fix: hot zero power, both aux feed
     * pumps at full manual flow, 145 psi lower target, and the card read RAMPING over a 0 % opening for the whole
     * 1103 s walk — the plant outran the walk and the valve stayed shut. Graded on the opening tag's own rounding
     * (r0 of the indicated position): 0 and 0.4 % draw "0" and read STM PRESS, 3 % reads RAMPING, mid-walk. */
    var mid = JSON.parse(JSON.stringify(wR.snap())), at = function (v) {
      var sn = JSON.parse(JSON.stringify(mid)); sn.metadata.sim_time += 1e6;
      sn.control_state.steam_dump_mode = 'pressure'; sn.control_state.steam_dump_ramping = true; sn.instruments.steam_dump_valve = v;
      return word(sn) + '/' + String((D.valueFor({ id: 'imsgunuyvon' }, sn) || {}).text !== undefined ? D.valueFor({ id: 'imsgunuyvon' }, sn).text : D.valueFor({ id: 'imsgunuyvon' }, sn)); };
    var a0 = at(0), a04 = at(0.4), a3 = at(3);
    q('...and only while the dump is open: mid-walk with the valve shut (the opening tag drawing 0) it reads STM PRESS, open 3 % RAMPING',
      a0 === 'STM PRESS/0' && a04 === 'STM PRESS/0' && a3 === 'RAMPING/3', [a0, a04, a3].join(', '));
  })();
  /* ---- STEAM DUMP + ADV MANUAL, AND THE DARK DUMP SETPOINT IN TAVG (OWNER RULINGS 2026-12-09:
   * "Grey the box in Tavg (Recommended)"; "Add manual % control (Recommended)"; "When selecting
   * manual, it could change the pressure setpoint box to whatever setting input it needs"; "Can
   * we make the steam dump Manual button work?"). Driven through the DRIVER's own press and
   * number handlers over a full stack, so a dark wire in the board, the shell or the engine reds. */
  (function () {
    var DSP = { id: 'ims31tq7mgc' }, ASP = { id: 'bdAdvSp' }, WORD = { id: 'imrppq5r7kw' };
    var DAUTO = { id: 'imrppqg6mcc' }, DMAN = { id: 'imrppquqg16' }, DCLOSE = { id: 'imrppqxggbj' };
    var AAUTO = { id: 'bdAdvAuto' }, AMAN = { id: 'bdAdvMan' }, ACLOSE = { id: 'bdAdvClose' };
    function word(sn) { var r = D.valueFor(WORD, sn); return r && r.text !== undefined ? String(r.text) : String(r); }
    function lamps(sn, ids) { return ids.map(function (b) { return D.buttonActive(b, sn) ? 1 : 0; }).join(''); }
    var wH = mkWorld('hot_full_power');
    var sH = wH.snap(), noteT = D.numberNote(DSP, sH);
    q('DUMP SETPOINT is dark in TAVG mode at power, and says why on hover (the ruling\'s own words)',
      CS0(sH).steam_dump_mode === 'tavg' && D.numberDisabled(DSP, sH) === true &&
      noteT === 'Used in steam-pressure mode (after a turbine trip, or at hot standby/cooldown)',
      'mode ' + CS0(sH).steam_dump_mode + ', disabled ' + D.numberDisabled(DSP, sH) + ', note "' + noteT + '"');
    /* #881: the word says ARMED, and AUTO -- already lit -- is the reset. The flag is set by hand:
     * run_pwr2_dumpreset rides the load cut that sets it. */
    /* AMBER AUTO (OWNER RULING 2026-12-14, row 2): `amb` reads the lamp as green (g), amber (a) or dark (-). */
    function amb(sn) { return D.buttonWarn(DAUTO, sn) ? 'a' : (D.buttonActive(DAUTO, sn) ? 'g' : '-'); }
    var w1 = word(sH), l1 = amb(sH); wH.svc.engine.eng.dc.c7Armed = true; wH.tick(2);
    var w2 = word(wH.snap()); amb(wH.snap()); wH.tick(5);   // the lamp turns after the dump has stood shut and armed 3 s
    var l2 = amb(wH.snap());
    D.onButton(DAUTO, {}); wH.tick(2);
    q('the steam dump word reads ARMED while the loss-of-load arm stands, AUTO turns amber, and pressing ' +
      'the amber AUTO resets it to TAVG and green (#881; row 2, 2026-12-14)',
      w1 === 'TAVG' && w2 === 'ARMED' && word(wH.snap()) === 'TAVG' &&
      l1 === 'g' && l2 === 'a' && amb(wH.snap()) === 'g',
      '"' + w1 + '" ' + l1 + ' -> "' + w2 + '" ' + l2 + ' -> "' + word(wH.snap()) + '" ' + amb(wH.snap()));
    /* MAN: bumpless (the present 0 %), then a typed 20 % opens the dumps 20 % */
    D.onButton(DMAN, {}); wH.tick(2);
    var sM = wH.snap();
    var manBox = !D.numberDisabled(DSP, sM) && JSON.stringify(D.boundsFor(DSP)) === '[0,100]' &&
                 D.numberUnit({ id: 'ims31tq7mgc', unit: 'psi' }) === '%' && D.numberHint(DSP) === '0-100 %';
    D.onNumber(DSP, 20); wH.tick(20);
    var sM2 = wH.snap(), cM = CS0(sM2);
    q('steam dump MAN selects manual (MAN lamp alone), the setpoint box becomes a live 0-100 % ' +
      'position, and a typed 20 % opens the dumps 20 %',
      CS0(sM).steam_dump_mode === 'manual' && lamps(sM, [DAUTO, DMAN, DCLOSE]) === '010' && manBox &&
      Math.abs(cM.steam_dump_manual_pct - 20) < 1e-9 && Math.abs(cM.steam_dump_pct - 20) < 0.5 &&
      D.numberFor(DSP, sM2) === 20 && word(sM2) === 'MAN 20%',
      'mode ' + CS0(sM).steam_dump_mode + ', lamps A/M/C ' + lamps(sM, [DAUTO, DMAN, DCLOSE]) + ', box ' + manBox +
      ', demand ' + cM.steam_dump_manual_pct + ' %, valve ' + (+cM.steam_dump_pct).toFixed(2) + ' %, word "' + word(sM2) + '"');
    D.onButton(DCLOSE, {}); wH.tick(2);
    var sC = wH.snap();
    q('...and CLOSE leaves manual with zero demand: dumps shut, CLOSE lamp alone, box back to the setpoint',
      CS0(sC).steam_dump_mode === 'off' && CS0(sC).steam_dump_manual_pct === 0 &&
      lamps(sC, [DAUTO, DMAN, DCLOSE]) === '001' && D.numberHint(DSP) !== '0-100 %' &&
      !D.numberDisabled(DSP, sC),
      'mode ' + CS0(sC).steam_dump_mode + ', demand ' + CS0(sC).steam_dump_manual_pct + ', lamps ' +
      lamps(sC, [DAUTO, DMAN, DCLOSE]) + ', hint "' + D.numberHint(DSP) + '"');
    /* ADV: three lamps, one selection; the box is a 0-100 % position only in MAN */
    var aDark = D.numberDisabled(ASP, sC) === true;
    D.onButton(AMAN, {}); wH.tick(1);
    var sA = wH.snap();
    var aLive = !D.numberDisabled(ASP, sA) && JSON.stringify(D.boundsFor(ASP)) === '[0,100]' &&
                D.numberHint(ASP) === 'POS 0-100 %';
    D.onNumber(ASP, 30); wH.tick(10);
    var sA2 = wH.snap(), dem30 = +wH.svc.engine.eng.advDemand;
    var pctTile = D.valueFor({ id: 'bdAdvPct' }, sA2), pctText = pctTile && pctTile.text !== undefined ? String(pctTile.text) : String(pctTile);
    var lampsMan = lamps(sA2, [AAUTO, AMAN, ACLOSE]);
    D.onButton(AAUTO, {}); wH.tick(3);
    var sA3 = wH.snap();
    q('ADV MAN: the dark 1040 psig box becomes a live 0-100 % position, 30 % opens the ADV 30 % ' +
      'with the MAN lamp alone lit, and AUTO zeroes the demand and darkens the box again',
      aDark && CS0(sA).adv_mode === 'manual' && aLive &&
      Math.abs(dem30 - 0.30) < 1e-9 && pctText === '30' &&
      lampsMan === '010' && CS0(sA3).adv_mode === 'auto' && +wH.svc.engine.eng.advDemand === 0 &&
      lamps(sA3, [AAUTO, AMAN, ACLOSE]) === '100' && D.numberDisabled(ASP, sA3) === true &&
      D.numberFor(ASP, sA3) > 1000,
      'dark ' + aDark + ', mode ' + CS0(sA).adv_mode + ', live ' + aLive + ', ADV % tile "' + pctText +
      '" (demand ' + dem30 + '), lamps A/M/C ' + lampsMan + ' -> ' + lamps(sA3, [AAUTO, AMAN, ACLOSE]) + ', box reads ' +
      (+D.numberFor(ASP, sA3)).toFixed(0));
    /* pressure mode: the box is live and its hover says the walk (coordinator addendum, 2026-12-09) */
    var wP = mkWorld('hot_zero_power');
    var sP = wP.snap(), noteP = D.numberNote(DSP, sP) || '';
    q('DUMP SETPOINT is live in steam-pressure mode and its hover says the plant walks down at about ' +
      '60 °F/hr and reads RAMPING until it arrives',
      CS0(sP).steam_dump_mode === 'pressure' && D.numberDisabled(DSP, sP) === false &&
      /RAMPING/.test(noteP) && /60 °F\/hr/.test(noteP),
      'mode ' + CS0(sP).steam_dump_mode + ', note "' + noteP.slice(0, 60) + '..."');
    /* C-9: a manual demand with no condenser vacuum moves nothing, and the word says why */
    wP.cmd({ action: 'inject_failure', failure_id: 'loss_of_condenser_vacuum' }); wP.tick(60);
    /* 2026-12-14 (owner: "Make the dump-interlock change"): C-9 lost reads on the card in AUTO as well */
    amb(wP.snap()); wP.tick(25);   // the lamp turns after the condenser has been out 20 s
    var sPA = wP.snap(), wPA = D.valueFor(WORD, sPA);
    q('C-9 lost shows in AUTO too: the dump in steam-pressure mode with the circulating water lost reads NO CIRC WTR in amber, not STM PRESS',
      CS0(sPA).steam_dump_mode === 'pressure' && CS0(sPA).steam_dump_c9 === false && amb(sPA) === 'a' &&
      wPA && wPA.text === 'NO CIRC WTR' && wPA.color === '#d8a657',
      'mode ' + CS0(sPA).steam_dump_mode + ', c9 ' + CS0(sPA).steam_dump_c9 + ', word ' + JSON.stringify(wPA));
    var sPT = JSON.parse(JSON.stringify(sPA)); sPT.control_state.steam_dump_mode = 'tavg'; sPT.control_state.steam_dump_p12 = true;
    var sPO = JSON.parse(JSON.stringify(sPA)); sPO.control_state.steam_dump_mode = 'off';
    var wPT = D.valueFor(WORD, sPT), wPO = D.valueFor(WORD, sPO);
    q('...in Tavg mode C-9 outranks the P-12 LO TAVG word, and a dump the operator CLOSED keeps CLOSED',
      wPT && wPT.text === 'NO CIRC WTR' && (wPO && wPO.text !== undefined ? wPO.text : wPO) === 'CLOSED', 'tavg ' + JSON.stringify(wPT) + ', off ' + JSON.stringify(wPO));
    D.onButton(DMAN, {}); wP.tick(1); D.onNumber(DSP, 20); wP.tick(10);
    var sV = wP.snap(), wv = D.valueFor(WORD, sV);
    /* #874 critic H1: the casualty stops the circulating-water pumps and the shell now HOLDS its
     * vacuum, so C-9 blocks on the PUMP term — the word must say NO CIRC WTR, not NO VACUUM */
    q('C-9 still gates the manual dump: 20 % demanded with the circulating water lost leaves the ' +
      'valves shut and the status word names the pump term, NO CIRC WTR, in amber',
      CS0(sV).steam_dump_mode === 'manual' && CS0(sV).steam_dump_manual_pct === 20 &&
      CS0(sV).steam_dump_c9_cause === 'circ_water' &&
      (+CS0(sV).steam_dump_pct) < 0.01 && wv && wv.text === 'NO CIRC WTR' && wv.color === '#d8a657',
      'demand ' + CS0(sV).steam_dump_manual_pct + ', valve ' + (+CS0(sV).steam_dump_pct).toFixed(3) + ' %, word ' + JSON.stringify(wv));
    var sB = JSON.parse(JSON.stringify(sV)); sB.control_state.steam_dump_c9_cause = 'vacuum';
    var wb = D.valueFor(WORD, sB);
    q('...and a C-9 lost on BACKPRESSURE reads NO VACUUM (the other term)',
      wb && wb.text === 'NO VACUUM', 'word ' + JSON.stringify(wb));
    /* P-12 (#893): hot standby, the dump in TAVG, the Tavg gauge stuck at 608 degF asking for all of it. Five
     * plant-minutes on, the plant has not been cooled away and the card says what is holding the dump. */
    var wL = mkWorld('hot_zero_power'), loSeen = null;
    wL.cmd({ action: 'set_steam_dump', mode: 'tavg' });
    wL.cmd({ action: 'set_instrument_failure', instrument_id: 'tavg', mode: 'stuck', value: 320 });
    for (var iL = 0; iL < 300; iL++) { wL.tick(1); var wdL = D.valueFor(WORD, wL.snap()); if (wdL && wdL.text === 'LO TAVG') loSeen = wdL; }
    var tL = wL.snap().true_state.tavg_c;
    q('a Tavg gauge stuck high cannot cool the plant away on the dump: P-12 holds it and the word reads LO TAVG in amber (#893)',
      tL > 270 && tL < 287 && loSeen && loSeen.color === '#d8a657',
      'true Tavg ' + (tL * 1.8 + 32).toFixed(1) + ' degF, word ' + JSON.stringify(loSeen));
    bindWorld(wP);
    /* CRITIC ROUND 1 (2026-12-09). (a) The checklist's "CLOSE lit" rows grade the CLOSED mode, not
     * "not auto": MAN is also not auto. Read through the grader's own resolver. */
    var IL = RD.InstructorLayer;
    var offOnMan = IL.paramValue(sV, 'steam_dump_off_mode');
    wP.cmd({ action: 'set_steam_dump', mode: 'closed' }); wP.tick(1);
    var offOnClose = IL.paramValue(wP.snap(), 'steam_dump_off_mode');
    q('the checklist\'s "STEAM DUMP CLOSE lit" parameter is 0 on MAN and 1 on CLOSE (MAN is not "not auto = closed")',
      offOnMan === 0 && offOnClose === 1 && IL.paramValue({ control_state: {} }, 'steam_dump_off_mode') === undefined,
      'MAN ' + offOnMan + ', CLOSE ' + offOnClose);
    /* (b) Both MAN stations read dark on a plant that publishes no mode (the retired engine). */
    var bare = { control_state: {}, instruments: {}, automation: {} };
    q('both MAN stations are dark on a plant that publishes no dump/ADV mode, live on PWR2',
      D.buttonDisabled(DMAN, bare) === true && D.buttonDisabled(AMAN, bare) === true &&
      D.buttonDisabled(DMAN, sV) === false && D.buttonDisabled(AMAN, sV) === false,
      'bare ' + D.buttonDisabled(DMAN, bare) + '/' + D.buttonDisabled(AMAN, bare) + ', pwr2 ' +
      D.buttonDisabled(DMAN, sV) + '/' + D.buttonDisabled(AMAN, sV));
    /* (c) AFW HOLDING names the level hold, so it needs the hold: engaged + throttle 0 reads
     * HOLDING, disengaged + throttle 0 reads RUNNING. */
    var AFW = { id: 'ims3xw3vue6' };
    function aw(sn) { var r = D.valueFor(AFW, sn); return r && r.text !== undefined ? String(r.text) : String(r); }
    var wF = mkWorld('cold_shutdown');
    wF.cmd({ action: 'set_afw', active: true, pump: 'mdafw' }); wF.tick(30);
    var hEng = aw(wF.snap()), thrEng = CS0(wF.snap()).afw_throttle_pct;
    wF.cmd({ action: 'set_auto_channel', channel_id: 'afw_level', engaged: false });
    wF.cmd({ action: 'set_afw_flow', normalized: 0 }); wF.tick(5);
    var hDis = aw(wF.snap()), thrDis = CS0(wF.snap()).afw_throttle_pct;
    q('AFW reads HOLDING only while the afw_level hold is engaged; disengaged at throttle 0 it reads RUNNING',
      hEng === 'HOLDING' && thrEng <= 0 && hDis === 'RUNNING' && thrDis <= 0 && IN0(wF.snap()).afw_pump_running,
      'engaged "' + hEng + '" (throttle ' + thrEng + ') -> disengaged "' + hDis + '" (throttle ' + thrDis + ')');
    /* MAIN FEED'S WORD WHILE AUTO BRINGS THE LEVEL TO 65 % (#810), from below and from above, and after */
    var wG = mkWorld('hot_zero_power'), FWD = { id: 'ims89lnqmip' }, fwd = function () { var r; try { r = D.valueFor(FWD, wG.snap()); } catch (e) { r = e.message; } return r && r.text !== undefined ? String(r.text) : String(r); };
    wG.cmd({ action: 'set_feed_coupled', active: false }); wG.tick(3); var fMan = fwd();
    wG.cmd({ action: 'set_feed_coupled', active: true }); wG.tick(3); var spG = CS0(wG.snap()).feed_level_sp_pct, fUp = fwd(), fwE = wG.svc.engine.eng.fw;
    /* read as the page reads it: no RD.feedwater there (MEASURED: the word threw at every paint in the browser, and every node check was green) */
    function at(sp) { var sn = JSON.parse(JSON.stringify(wG.snap())), keep = RD.feedwater, r; sn.control_state.feed_level_sp_pct = sp; RD.feedwater = undefined;
      try { r = D.valueFor(FWD, sn); } catch (e) { r = e.message; } finally { RD.feedwater = keep; } return r && r.text !== undefined ? String(r.text) : String(r); }
    var fDown = at(72), fHold = at(65);
    q('main feed reads TO 65 % while AUTO brings the level there, from below and above, then HOLDING; by hand it reads neither (#810)',
      spG > 30 && spG < 60 && spG === fwE.lvlSp && fUp === 'TO 65 %' && fDown === 'TO 65 %' && fHold === 'HOLDING' && fMan !== 'HOLDING' && fMan !== 'TO 65 %',
      'set point ' + spG + ': ' + [fMan, fUp, fDown, fHold].join(' / '));
    /* THE TURBINE TRIP: Tavg mode follows the trip by itself (the C-8 trip controller) and AUTO stays green
     * (amber until 2026-12-22, row 2); the press selects STM PRESS, still green. Then the
     * startup-14c state: steam-pressure mode with the turbine on line is amber, and the press gives TAVG and
     * green. Own worlds, bound and re-bound (`bindWorld`). INJECTION: `steam_dump_off_normal: false` in
     * pwr2_shell reds it. */
    var wT = mkWorld('hot_full_power'); bindWorld(wT); wT.tick(2);
    var tA = amb(wT.snap()); wT.cmd({ action: 'trip_turbine' }); wT.tick(3);
    var sT = wT.snap(), tB = amb(sT), mB = CS0(sT).steam_dump_mode;
    D.onButton(DAUTO, {}); wT.tick(3);
    var sT2 = wT.snap();
    var wZ = mkWorld('hot_full_power'); bindWorld(wZ); wZ.tick(2);
    wZ.cmd({ action: 'set_steam_dump', mode: 'pressure' }); wZ.tick(2);
    var zB = amb(wZ.snap()), zmB = CS0(wZ.snap()).steam_dump_mode;
    D.onButton(DAUTO, {}); wZ.tick(3);
    q('a turbine trip leaves the Tavg-mode AUTO green (2026-12-22: it is doing its job); pressing it gives STM PRESS and green. ' +
      'Steam-pressure mode with the turbine on line is amber, and the press gives TAVG and green (row 2)',
      tA === 'g' && tB === 'g' && mB === 'tavg' && amb(sT2) === 'g' && CS0(sT2).steam_dump_mode === 'pressure' &&
      zB === 'a' && zmB === 'pressure' && amb(wZ.snap()) === 'g' && CS0(wZ.snap()).steam_dump_mode === 'tavg',
      'trip: ' + tA + ' -> ' + tB + ' (' + mB + ') -> ' + amb(sT2) + ' (' + CS0(sT2).steam_dump_mode + '); on line: ' +
      zB + ' (' + zmB + ') -> ' + amb(wZ.snap()) + ' (' + CS0(wZ.snap()).steam_dump_mode + ')');
    
    /* CRITIC ROUND 1 (2026-12-14): an ACTIVE C-7 transient keeps AUTO green with the word ARMED — a press
     * then would disarm C-7 and shut the dumps mid-transient (measured 100 -> 0 %, Tavg 588.5 -> 595.7 degF).
     * A real cut to 50 MWe from full power. INJECTION: drop the demand terms of the C-7 clause in
     * `steam_dump_off_normal` (pwr2_shell) -> amber while the dumps are open. #959: the dial now WALKS a
     * cut under C-7, so the rejection is the engine door's step (`immediate`, the automatic paths' form). */
    var wC = mkWorld('hot_full_power'); bindWorld(wC); wC.tick(2);
    wC.cmd({ action: 'set_load_target', mwe: 50, immediate: true });
    var cSeen = null;
    for (var ic = 0; ic < 40 && !cSeen; ic++) { wC.tick(1); var sc = wC.snap(); if (CS0(sc).steam_dump_c7 === true && (CS0(sc).steam_dump_pct || 0) > 5) cSeen = sc; }
    q('during an active loss-of-load dump (C-7 armed, dumps open) AUTO stays green and the word reads ARMED (critic round 1)',
      !!cSeen && amb(cSeen) === 'g' && word(cSeen) === 'ARMED',
      cSeen ? ('dump ' + (CS0(cSeen).steam_dump_pct || 0).toFixed(0) + ' %, lamp ' + amb(cSeen) + ', word "' + word(cSeen) + '"') : 'no C-7 transient seen in 40 ticks');
    bindWorld(w);
  })();
  /* ---- RCP SEAL INJECTION ON THE CHARGING CARD (2026-12-11) -----------------------------------
   * 5 gpm enters the cold leg whenever the charging pump is powered and CVCS is not isolated, and
   * the card's number box is DEMAND: the card read 0 gpm on a plant taking 5. The readout reads the
   * INSTRUMENT seal_injection_flow (HR1). Demand is driven to 0 so a readout wired to the demand box
   * (the mutation) reads 0 where the plant delivers 5 — that is the discriminator. */
  w.cmd({ action: 'set_cvcs_auto', active: false }); w.cmd({ action: 'set_charging_flow', normalized: 0 }); w.tick(10);
  var sealOn = D.valueFor({ id: 'bdSealInjection' }, w.snap());
  /* the OFF button stops the pump, and with it the seal injection; AUTO restarts the pump and restores it */
  w.cmd({ action: 'set_charging_pump', running: false }); w.tick(10);
  var sealPumpOff = D.valueFor({ id: 'bdSealInjection' }, w.snap());
  w.cmd({ action: 'set_charging_pump', running: true }); w.cmd({ action: 'set_cvcs_auto', active: true }); w.tick(10);
  var sealRestart = D.valueFor({ id: 'bdSealInjection' }, w.snap());
  q('the charging OFF button stops seal injection (it stopped the pump in name only) and AUTO restores it',
    !!sealPumpOff && sealPumpOff.text === '0' && !!sealRestart && sealRestart.text === '5',
    'OFF: "' + (sealPumpOff && sealPumpOff.text) + '"; AUTO: "' + (sealRestart && sealRestart.text) + '"');
  w.cmd({ action: 'set_cvcs_auto', active: false }); w.cmd({ action: 'set_charging_flow', normalized: 0 }); w.tick(10);
  w.svc.engine.eng.cv.isolated = true; w.tick(10);                      /* CVCS isolated: the plant stops it */
  var sealOff = D.valueFor({ id: 'bdSealInjection' }, w.snap());
  w.svc.engine.eng.cv.isolated = false; w.cmd({ action: 'set_cvcs_auto', active: true }); w.tick(10);
  q('the CHARGING card reads the 5 gpm of seal injection at zero charging demand, and 0 with CVCS isolated',
    !!sealOn && sealOn.text === '5' && sealOn.unit === 'gpm' && !!sealOff && sealOff.text === '0',
    'demand 0: "' + (sealOn && sealOn.text) + '"; CVCS isolated: "' + (sealOff && sealOff.text) + '"');
  bindWorld.units = 'SI'; var sealSI = D.valueFor({ id: 'bdSealInjection' }, w.snap()); bindWorld.units = undefined;
  q('with SI units the seal injection reads in m³/h, as charging and letdown do (5 gpm is 1.1)', sealSI && sealSI.text === '1' && sealSI.unit === 'm³/h', JSON.stringify(sealSI));
  /* ---- LETDOWN REFUSES OUT LOUD UNDER THE 17 % CUT ---------------------------------------------
   * White-box on the latch like the isolate block below (group Q of run_pwr2_engine owns the latch). */
  w.svc.engine.eng.pz.lowLevelCut = true; w.svc.engine.eng.cv.letdownIsolated = true;   /* no tick: the step would re-evaluate the latch from a 62 % level */
  var rLdA = w.cmd({ action: 'set_letdown', open: true });
  var rLdB = w.cmd({ action: 'set_letdown_flow', normalized: 12 / 450000 });
  var rLdX = w.cmd({ action: 'set_letdown', open: false });
  var stillIso = w.svc.engine.eng.cv.letdownIsolated === true;
  w.svc.engine.eng.pz.lowLevelCut = false;
  var rLdOk = w.cmd({ action: 'set_letdown', open: true });
  q('under the 17 % cut an orifice press and a letdown flow demand are REFUSED with a reason naming the 20 % re-open; a close is not; above 20 % the press takes',
    rLdA && rLdA.type === 'blocked' && /above 20 % with charging, then open letdown again.*Letdown was shut off/.test(rLdA.message || '') &&
    rLdB && rLdB.type === 'blocked' && rLdX && !/error|blocked/.test(rLdX.type) && stillIso &&
    rLdOk && !/error|blocked/.test(rLdOk.type) && w.svc.engine.eng.cv.letdownIsolated === false,
    'OPEN under cut: ' + JSON.stringify(rLdA && (rLdA.message || rLdA.type)) + '; flow: ' + (rLdB && rLdB.type) +
    '; close: ' + (rLdX && rLdX.type) + '; after restore: ' + (rLdOk && rLdOk.type));
  w.cmd({ action: 'set_charging_pump', running: false }); w.tick(1);
  q('charging OFF lands and the lamp field follows (was refused; field was a constant)',
    w.snap().control_state.charging_pump_running === false,
    'charging_pump_running ' + w.snap().control_state.charging_pump_running);
  w.cmd({ action: 'set_cvcs_auto', active: true }); w.tick(1);

  /* rod speed reaches the engine: S/F selections give measurably different slew */
  w.cmd({ action: 'rod_nudge', group_id: 'control_rods', steps: -30, speed: 'slow' });
  w.tick(5);                                     /* 5 s at slow (8 steps/min): ~0.7 steps */
  var slowPos = w.snap().control_state.rod_groups[0].steps;
  w.cmd({ action: 'rod_start', group_id: 'control_rods', direction: -1, speed: 'fast' });
  w.tick(5);                                     /* 5 s at fast (72 steps/min): ~6 steps */
  var fastPos = w.snap().control_state.rod_groups[0].steps;
  w.cmd({ action: 'rod_stop', group_id: 'control_rods' });
  q('rod S/F speeds are DIFFERENT rates through the stack (selection was discarded)',
    (200 - slowPos) <= 2 && (slowPos - fastPos) >= 3,
    'slow moved ' + (200 - slowPos) + ' steps/5s, fast ' + (slowPos - fastPos) + ' steps/5s');

  /* ---- 4. the no-orphan sweep ------------------------------------------------------------- */
  if (!rec) head('NO ORPHANS  [every button: handled+acknowledged, momentary, or disabled — Q4]');
  var doc = JSON.parse(JSON.stringify(globalThis.RD_PWR_BOARD_DOC));
  D.docPatches(doc);
  var items = doc.items.concat(D.extraItems());
  /* deliberately UI-LOCAL presses — no service command is the correct behavior: the trip
   * popover OPENS a panel, S/M/F set the driver's rod-speed selection (it rides out on the
   * next rod command), and the scram tile is a renderer-managed press-to-arm confirm */
  var LOCAL = { imrsk4xz2dm: 1, imrpk8169ds: 1, imrpk8grvcz: 1, imrpk8kjsjs: 1,
                bdOneOverM: 1 /* opens the 1/M plot window */,
                bdVlvMsiv: 1 /* the first press only arms; both presses are graded under #924 below */ };
  var buttons = items.filter(function (it) { return it.kind === 'button'; });
  var orphans = [], disabled = 0, momentary = 0, local = 0, unreasoned = [], refused = [];
  var alwaysThrows = [];
  var SH_REFUSED = (globalThis.RD.pwr2.shell && globalThis.RD.pwr2.shell.REFUSED) || {};
  /* CONDITIONAL REFUSALS — a press that refuses HERE, at hot full power, but works in a state the
   * player can reach. Each entry names the condition, because an entry without one is indis-
   * tinguishable from a control that can never work, which is the defect this list exists beside. */
  var CONDITIONAL = {
    ims3wg27iif: 'RHR ALIGN — the sourced 425 psig suction-valve permissive; works on a cooldown',
    bdVlvAccum: 'accumulator valve CLOSE — power is off its operator above 1600 psig; works on a cooldown',
    ims3xfeye1q: 'RHR ISOLATE — the mirror of the above',
    imro8ktzs3u: 'TURBINE LATCH — refuses while any of the six trip conditions stands (#551)',
    imrmssoa137: 'AFW STOP — refuses inside the sourced actuation reset window / under a standing SI',
    /* #545. The reactor trip breakers are in the supply line to the control rod drive
     * mechanisms, so a LATCHED trip is rod drive power removed — both banks, both directions
     * [sourced, Ginna TS Bases B 3.3.1 ML20339A221]. Reset the RPS and both work again, which
     * is the state the player reaches on every post-trip recovery. Only the SHUTDOWN pair is
     * listed: the control bank's WITHDRAW/INSERT are `hold` buttons and this sweep classes
     * them momentary, so it never presses them. */
    imrpnyaxsb3: 'SHUTDOWN WITHDRAW — refuses while the reactor trip is LATCHED; works once the ' +
                 'RPS is reset (#545)',
    imrpnyf37ju: 'SHUTDOWN INSERT — the mirror of the above; the breakers take power off the ' +
                 'drive in BOTH directions (#545)'
  };
  buttons.forEach(function (it) {
    if (LOCAL[it.id]) { local++; return; }
    if (D.buttonDisabled(it, w.snap())) { disabled++; return; }
    if (D.buttonMomentary(it)) { momentary++; return; }
    var before = w.log.length;
    D.onButton(it, {});
    var burst = w.log.slice(before);
    if (!burst.length) { orphans.push(it.id + ' "' + (it.label || it.name || '') + '"'); return; }
    burst.forEach(function (b) {
      var r = b.result;
      if (r && (r.type === 'error' || r.type === 'blocked') && !r.message) {
        unreasoned.push(it.id + ':' + b.action);
      }
      /* A CONTROL THAT CAN ONLY THROW IS NOT A LIVE CONTROL (#567). This sweep used to accept
       * a press as acknowledged when the result was ok / blocked / ERROR WITH A MESSAGE, on the
       * reasoning that the app surfaces all three since #505 — and a button whose action is in
       * PWR2's REFUSED registry satisfies that third clause with developer jargon. Five did:
       * Grid MANUAL (twice per press), Grid FOLLOW, the SR detector toggle, the condenser CW
       * temp box and the ADV setpoint box. The sweep was doing what it said; what it said was
       * too weak for this class, which is the hollow-check pattern in the GATE rather than the
       * plant. A REFUSED action is fine — the plant is right to refuse it — but the control
       * that sends it must be DARK, and this loop only reaches enabled buttons. */
      if (SH_REFUSED[b.action] !== undefined) refused.push(it.id + ':' + b.action);
      /* ...AND THE REGISTRY IS NOT THE ONLY PLACE A REFUSAL COMES FROM (#570). The check above
       * asks whether the ACTION is in REFUSED; `set_steam_dump` is MAPPED and raises its refusal
       * INSIDE the handler for `mode:'open'`, so the STEAM DUMP OPEN button — live on the board —
       * could only ever throw and neither this sweep nor run_pwr2_kernel band 4 could see it. It
       * was found by a round-trip prototype, not by either gate that exists for the class.
       *
       * So: an enabled button that ERRORS is dead unless its refusal is CONDITIONAL — true now,
       * false in a state the player can reach. That distinction cannot be measured cheaply here
       * (it would mean driving the plant to each permissive), so it is DECLARED, with the
       * condition named. An entry with no condition is a control that can never work. */
      if (r && (r.type === 'error' || r.type === 'blocked')) {
        var why = CONDITIONAL[it.id];
        if (!why) alwaysThrows.push(it.id + ':' + b.action);
      }
    });
    w.tick(1);
  });
  q('every enabled button press produces at least one command (' + buttons.length + ' buttons: ' +
    disabled + ' disabled, ' + momentary + ' momentary, ' + local + ' UI-local)',
    orphans.length === 0, orphans.slice(0, 5).join(', ') || 'no silent presses');
  q('every refused/errored press carries a MESSAGE the scanner bar can show',
    unreasoned.length === 0, unreasoned.slice(0, 5).join(', ') || 'all reasoned');
  q('no ENABLED button sends an action in the PWR2 REFUSED registry — a control that can only ' +
    'throw is a dead button wearing an error message (#567)',
    refused.length === 0, refused.slice(0, 6).join(', ') || 'no enabled button can only throw');
  q('...and no ENABLED button THROWS from inside a MAPPED handler either, unless its refusal is ' +
    'declared CONDITIONAL with the condition named (#570)',
    alwaysThrows.length === 0,
    alwaysThrows.slice(0, 6).join(', ') || 'every refusing button is conditional and says so');
  /* #507 waves 1-2 re-enabled the boron panel (a real channel now) and RHR ALIGN/ISOLATE
   * (a real align command) — the deliberate set is now HPI AUTO, FOLLOW, ROD AUTO */
  q('the disables are the deliberate set, not everything and not nothing',
    /* 2 -> 1 at the floor (2026-12-09): the steam dump OPEN button, darkened by #570 because it
     * could only throw, is the working MAN station now (owner ruling). The band still reds on
     * zero (nothing deliberately dark) and on a mass darkening. */
    /* 1 -> 0 at the floor (2026-12-14): the one deliberately dark button left, ECCS AUTO, WORKS now (owner ruling);
     * the floor's job (a dark control nobody meant) passes to the ceiling and to the e2e sweep's exact count of 0. */
    disabled <= 6, disabled + ' disabled buttons');

  /* ---- 5. the ENGINE-OWNED block surface, merged through the kernel (#507 wave 7) --------
   * PWR2's RPS lives in the engine; the kernel's snapshot must carry its block state WITH
   * the trip's own 35 % setpoint (the power tile's armed band reads it), and the board's
   * set_trip_block must round-trip service -> kernel-forward -> shell -> engine. The
   * unblock-at-power leg is LAST on purpose: clearing a block that is holding a trip off
   * scrams on the spot (the kernel's own documented rule), which ends this world. */
  /* a FRESH world: the button sweep above scrammed this one (its RCP-stop press earns a
   * lo_flow trip), and an already-scrammed plant would satisfy the unblock leg vacuously */
  var w2 = mkWorld();
  var rpsS = w2.snap().rps_state;
  q('the kernel snapshot merges the engine-owned block (standing at power, setpoint 35)',
    rpsS && rpsS.trip_blocks && rpsS.trip_blocks.pr_low_setpoint === true &&
    rpsS.trip_block_status && rpsS.trip_block_status.pr_low_setpoint &&
    rpsS.trip_block_status.pr_low_setpoint.setpoint === 35,
    rpsS ? JSON.stringify(rpsS.trip_block_status && rpsS.trip_block_status.pr_low_setpoint)
         : 'no rps_state');
  var preUB = w2.snap().true_state.scrammed;
  var rUB = w2.cmd({ action: 'set_trip_block', trip_id: 'pr_low_setpoint', blocked: false });
  w2.tick(2);
  q('UNBLOCKING the low-flux trip at 100 % power scrams the plant on the spot (cause ' +
    'hi_flux_lo) — the whole button path is live (service -> kernel forward -> shell -> ' +
    'engine RPS)',
    preUB === false && (!rUB || rUB.type !== 'error') &&
    w2.snap().true_state.scrammed === true &&
    w2.svc.engine.eng.pt.trip_cause === 'hi_flux_lo',
    'pre ' + preUB + ', cause ' + (w2.svc.engine.eng.pt.trip_cause || '?'));

  /* ---- 6. the trip ride (#509 items 1/5/6/10/11) ------------------------------------------ */
  if (!rec) head('TRIP RIDE  [#509: the kernel learns an ENGINE trip; seal-ins refuse OUT LOUD; reset works]');
  var w3 = mkWorld();

  /* item 10: charging OFF zeroes the delivered FLOW — the old check read only the lamp, so
   * a physics path that kept pumping would have passed it */
  w3.cmd({ action: 'set_charging_pump', running: false }); w3.tick(30);
  var chgF = w3.snap().instruments.charging_flow;
  q('charging OFF zeroes the delivered flow (< 0.5 gpm within 30 s, not just the lamp)',
    chgF != null && isFinite(chgF) && chgF * 450000 < 0.5,
    'charging_flow ' + (chgF != null ? (chgF * 450000).toFixed(2) : '?') + ' gpm');
  w3.cmd({ action: 'set_cvcs_auto', active: true }); w3.tick(1);

  /* item 6: the AFW block valve round-trips BOTH ways off the board's own {open} payload
   * and the lamp is live (the mapper read a key nothing sends, its fallback tested the
   * payload OBJECT so every click shut the valve, and the lamp was pinned OPEN) */
  D.onControl({ id: 'imrpp2g2m8k' }, 'toggle', 0); w3.tick(1);
  var blkShut = w3.svc.engine.eng.aw.blocked === true &&
                w3.snap().instruments.afw_block_open === false;
  D.onControl({ id: 'imrpp2g2m8k' }, 'toggle', 1); w3.tick(1);
  q('AFW block valve: close click BLOCKS + the lamp follows, open click UNBLOCKS',
    blkShut && w3.svc.engine.eng.aw.blocked === false &&
    w3.snap().instruments.afw_block_open === true,
    'shut leg ' + blkShut + ' -> reopened ' + (w3.svc.engine.eng.aw.blocked === false));

  /* item 11 FLIPPED at #511: the MSIV and the accumulator are real machinery now, so all
   * four clickable valves read OPERABLE (the *_fixed flags retired exactly as designed) */
  var vMsiv = D.compProps({ id: 'imrpp99kx2y' }, w3.snap());
  var vAcc  = D.compProps({ id: 'imrppxt2aqd' }, w3.snap());
  var vAfw  = D.compProps({ id: 'imrpp2g2m8k' }, w3.snap());
  q('all four clickable valves read OPERABLE on PWR2 (#511 — the disabled statics retired)',
    vMsiv && vMsiv.disabled !== true && vAcc && vAcc.disabled !== true &&
    vAfw && vAfw.disabled !== true,
    'msiv ' + (vMsiv && vMsiv.disabled) + ', accum ' + (vAcc && vAcc.disabled) +
    ', afw ' + (vAfw && vAfw.disabled));

  /* #511: the MSIV round-trips from the diagram and closing it at power trips the turbine
   * (B 3.7.2; the ADV/MSSVs upstream keep the SG relievable — the engine gate measures) */
  /* #924: the FIRST close click only arms (CONFIRM?); it sends nothing and the valve stays open */
  var beforeArm = w3.log.length;
  D.onControl({ id: 'imrpp99kx2y' }, 'toggle', 0); w3.tick(8);
  var armSent = w3.log.slice(beforeArm).length, stillOpen = w3.snap().control_state.msiv_open === true;
  q('MSIV: the first close click arms and sends nothing; the valve stays open (#924, two-press)',
    armSent === 0 && stillOpen && w3.snap().true_state.turbine_tripped !== true,
    armSent + ' command(s) sent, open ' + stillOpen);
  D.onControl({ id: 'imrpp99kx2y' }, 'toggle', 0); w3.tick(8);
  var msivShut = w3.snap().control_state.msiv_open === false &&
                 w3.snap().true_state.turbine_tripped === true;
  D.onControl({ id: 'imrpp99kx2y' }, 'toggle', 1); w3.tick(8);
  /* THE BUTTON BESIDE EACH VALVE (owner, 2026-12-23): it names the action, from the indication and never the true position */
  var VK = { bdVlvPorv: ['instruments', 'porv_indicator', 'open', 'closed'], bdVlvBlock: ['control_state', 'porv_block_open', true, false], bdVlvAccum: ['control_state', 'accumulator_valve_open', true, false], bdVlvAfw: ['instruments', 'afw_block_open', true, false], bdVlvMsiv: ['instruments', 'msiv_open', true, false] };
  var vkBad = Object.keys(VK).filter(function (id) {
    var k = VK[id], s = JSON.parse(JSON.stringify(w3.snap())), t = s.true_state, say = function (v) { s = JSON.parse(JSON.stringify(s)); s[k[0]][k[1]] = v; /* a new object each time: the driver keeps its smoothed readings per snapshot */ return D.buttonLabel({ id: id }, s) + '/' + D.buttonTitle({ id: id }, s).split(' ')[0]; };
    var a = [say(k[2]), say(k[3])]; t = s.true_state; Object.keys(t).forEach(function (n) { if (/open|valve/.test(n)) t[n] = typeof t[n] === 'boolean' ? !t[n] : 100; }); return a.concat(say(k[2]), say(k[3])).join() !== 'CLOSE/Close,OPEN/Open,CLOSE/Close,OPEN/Open';
  });
  q('valve buttons: each reads CLOSE while its valve is indicated open and OPEN while it is shut, whatever the true position', !vkBad.length, vkBad.join());
  /* THE ATMOSPHERIC DUMP NEEDS STEAM TO SHOW ANY (critic, 2026-12-23): cold shutdown, manual 100 %, 1.8 psia, was lit with a full plume */
  var dry = function (psia, pct) { var s = JSON.parse(JSON.stringify(w3.snap())); s.true_state.steam_pressure_mpa = psia / 145.038; s.true_state.adv_valve_pct = pct; var v = D.compProps({ id: 'imsgu6qi776' }, s), t = D.compProps({ id: 'imsgu622dld' }, s); return [v.openFrac, v.flowing, t.legC].join(); };
  var dr = [dry(1.8, 100), dry(14.7, 100), dry(60, 100), dry(900, 0), dry(900, 100)];
  q('atmospheric dump: open below the pressure of the air outside it shows no steam, by the real pressure; above it, it does', dr.join(' ') === '1,false,off 1,false,off 1,true,out 0,false,off 1,true,out', dr.join(' '));
  var vkLog = w3.log.length, vkMsiv = { id: 'bdVlvMsiv' };
  D.onButton(vkMsiv, {}); var vk1 = [w3.log.length - vkLog, D.buttonLabel(vkMsiv, w3.snap()), D.buttonFit(vkMsiv, w3.snap())]; D.onButton(vkMsiv, {}); w3.tick(8);
  var vk2 = [w3.log.length - vkLog, w3.snap().instruments.msiv_open, D.buttonLabel(vkMsiv, w3.snap())]; D.onButton(vkMsiv, {}); w3.tick(8);
  q('valve buttons: the MSIV one closes on the second press, reading CONFIRM? in yellow between; opening takes one', vk1.join() === '0,CONFIRM?,y' && vk2.join() === '1,false,OPEN' && w3.snap().instruments.msiv_open === true, vk1.join() + ' then ' + vk2.join());
  q('MSIV: the confirming close click shuts it through the stack and trips the turbine; open click restores',
    msivShut && w3.snap().control_state.msiv_open === true,
    'shut leg ' + msivShut + ' -> reopened ' + (w3.snap().control_state.msiv_open === true));

  /* #511: the accumulator valve refuses AT POWER with the sourced administrative lock */
  var before511 = w3.log.length;
  D.onControl({ id: 'imrppxt2aqd' }, 'toggle', 0);
  var accBurst = w3.log.slice(before511);
  q('accumulator valve close AT POWER refuses with the >1600 psig power-removed lock (B 3.5.1)',
    accBurst.length === 1 && accBurst[0].result && accBurst[0].result.type === 'blocked' &&
    /Above that the valve has no power/.test(accBurst[0].result.message || ''),
    String(accBurst[0] && accBurst[0].result && accBurst[0].result.message).slice(0, 70));
  /* THE ECCS PUMP SWITCH WORKS (owner, 2026-12-14: "Why not have the ECCS auto button actually work?"). Was "reads
   * disabled" (#503) and then, for one commit, a lamp. Two worlds driven to a real SI signal (large LOCA):
   * STOP first (switch MAN) -> the signal latches and the pumps stay OFF, no injection; AUTO first -> the pumps start.
   * Both press through the BOARD. INJECTIONS: the engine starts the pumps whatever the switch -> the STOP world reds;
   * AUTO press no longer arms -> the AUTO world reds. */
  var eccsWorld = function (btn) {
    var w = mkWorld(); w.tick(3);
    D.onButton({ id: 'imrldz0wqds' }, null); w.tick(2);                 /* STOP: pumps off, switch MAN */
    if (btn) { D.onButton({ id: btn }, null); w.tick(2); }               /* then AUTO, in the armed world */
    var armed = w.snap().control_state.eccs_auto;
    w.cmd({ action: 'inject_failure', failure_id: 'large_loca' }); w.tick(40);
    var e = w.svc.engine.eng, sn = w.snap();
    return { armed: armed, si: e.pt.si === true, run: e.ec.hhsiRunning || e.ec.lhsiRunning,
             sn: sn, md: sn.control_state.eccs_mode, word: D.valueFor({ id: 'ims3w61jjbi' }, sn) || {},
             inj: e.ec.injected_kg, auto: D.buttonActive({ id: 'imrle1mc0lk' }, sn), dis: D.buttonDisabled({ id: 'imrle1mc0lk' }, sn) };
  };
  /* ONE PRESS OF SHUTDOWN WITHDRAW DRIVES THE BANK TO 627 (layman pass 2026-12-22, S-1): the latch cut the drive at 99.9 %, step 626,
   * and startup step 1 asks for 627. INJECTION: the 99.9 % edge back -> red. */
  var wSd = mkWorld('cold_shutdown'), sdN = 0;
  var sdOf = function () { return wSd.snap().control_state.rod_groups.filter(function (g) { return g.id === 'shutdown_rods'; })[0]; };
  D.onButton({ id: 'imrpk8kjsjs' }, null); D.onButton({ id: 'imrpnyaxsb3' }, null);
  var sdLit = D.buttonWarn ? D.buttonWarn({ id: 'imrpnyaxsb3' }, wSd.snap()) : null;
  for (; sdN < 900 && sdOf().steps < 627 && !(sdN > 5 && wSd.log[wSd.log.length - 1].action === 'rod_stop'); sdN++) { wSd.tick(1); D.afterRender(wSd.snap()); }
  for (var sdT = 0; sdT < 3; sdT++) { wSd.tick(1); D.afterRender(wSd.snap()); }
  q('one press of SHUTDOWN WITHDRAW takes the bank to 627 of 627, and the button lets go there',
    sdOf().steps === 627 && sdOf().position_pct === 100 && wSd.log[wSd.log.length - 1].action === 'rod_stop',
    sdOf().steps + ' of 627 after ' + sdN + ' ticks; lit ' + sdLit + '; last command ' + wSd.log[wSd.log.length - 1].action);
  var eMan = eccsWorld(null), eAuto = eccsWorld('imrle1mc0lk');
  /* MODE word with the pumps RUNNING under the re-arm block: it names the running mode, not BLOCKED (critic round 1).
   * INJECTION: drop the standby/off condition -> red. */
  var mSn = JSON.parse(JSON.stringify(eAuto.sn));
  mSn.control_state.si_rearm_blocked = true; mSn.control_state.si_actuated = false;
  var mWord = D.valueFor({ id: 'ims3w61jjbi' }, mSn) || {};
  var mSn2 = JSON.parse(JSON.stringify(mSn)); mSn2.control_state.eccs_mode = 'standby';
  var mWord2 = D.valueFor({ id: 'ims3w61jjbi' }, mSn2) || {};
  /* M7: a save from before the switch has no ec.auto and must load as AUTO (absent = AUTO). INJECTION: drop the
   * loadState migration line -> red. */
  var wM = mkWorld(); wM.tick(2); var engM = wM.svc.engine;
  var svM = JSON.parse(JSON.stringify(engM.saveState()));
  (function strip(o) { if (o && typeof o === 'object') { if (o.ec && 'auto' in o.ec && 'hhsiRunning' in o.ec) delete o.ec.auto; Object.keys(o).forEach(function (k) { strip(o[k]); }); } })(svM);
  engM.eng.ec.auto = false; engM.loadState(svM);
  q('M7: a pre-switch save (no ec.auto) loads with the ECCS switch in AUTO', engM.eng.ec.auto === true, 'auto ' + engM.eng.ec.auto);
  q('ECCS MODE word under the re-arm block: pumps running -> the running mode, not BLOCKED; standby -> NO AUTO',
    mSn.control_state.eccs_mode !== 'standby' && mSn.control_state.eccs_mode !== 'off' &&
    !/BLOCKED|NO AUTO/.test(mWord.text || '') && mWord2.text === 'NO AUTO',
    'mode ' + mSn.control_state.eccs_mode + ' -> ' + mWord.text + '; standby -> ' + mWord2.text);
  /* critic round 2: SI latched in MAN, pumps off -> 'man' (a caution), never ARMED over idle pumps. INJECTIONS: the
   * true-state word back to `pt.si -> armed`; the board line for 'man' dropped (green MAN). */
  q('ECCS SI latched in MAN with the pumps off: MODE reads NOT AUTO (Learning) in yellow, never ARMED',
    eMan.md === 'man' && eMan.word.text === 'NOT AUTO' && eMan.word.color === '#d8a657' && eAuto.md !== 'man',
    'man world ' + eMan.md + ' -> ' + JSON.stringify(eMan.word) + '; auto world ' + eAuto.md);
  /* NO POWER (2026-12-27): blackout, switch in AUTO, the signal in (low steam pressure and a leak bring it in minutes); with START by
   * hand the same; in MAN still NOT AUTO. INJECTION: the true-state 'no power' line out -> the word is ARMED. */
  var sboWorld = function (btn, si) {
    var w = mkWorld(); if (btn) { D.onButton({ id: btn }, null); w.tick(2); }
    w.cmd({ action: 'inject_failure', failure_id: 'station_blackout' });
    if (si) w.cmd({ action: 'inject_failure', failure_id: 'large_loca', severity: 0.3 });
    w.tick(si ? 40 : 3); if (!si) { D.onButton({ id: 'imrldymb837' }, null); w.tick(2); }
    var sn = w.snap(), v = D.valueFor({ id: 'ims3w61jjbi' }, sn) || {};
    return { si: sn.true_state.hpi_active, ac: sn.true_state.ac_available, run: sn.true_state.eccs_pumps_running, w: v.text, c: v.color };
  };
  var bAuto = sboWorld(null, true), bMan = sboWorld('imrldz0wqds', true), bHand = sboWorld(null, false);
  q('ECCS MODE in a blackout: NO POWER in red with the signal in AUTO and after START by hand; NOT AUTO only with the switch in MAN',
    bAuto.si && !bAuto.ac && !bAuto.run && bAuto.w === 'NO POWER' && bAuto.c === '#ff6a4d' &&
    bMan.si && bMan.w === 'NOT AUTO' && !bHand.si && bHand.w === 'NO POWER',
    JSON.stringify([bAuto, bMan, bHand]));
  /* INJ FLOW against the water the pumps put in (kg/s to gpm by hand, no scale shared with the board). INJECTION: the retired
   * plant's 324 back -> 9 % low. */
  var fw = mkWorld(); fw.cmd({ action: 'inject_failure', failure_id: 'large_loca' }); fw.tick(60);
  var fSn = JSON.parse(JSON.stringify(fw.snap())), fE = RD.pwr2.eccs, fP = fSn.true_state.pressure_mpa;
  fSn.instruments.hpi_flow = fSn.true_state.hpi_flow_normalized;                      /* the gauge's lag is not the subject */
  var fTrue = (fE.hhsiFlow(fP) + fE.lhsiFlow(fP)) / 1000 * 264.172 * 60, fRead = D.valueFor({ id: 'ims3w1cb6jc' }, fSn);
  fRead = parseFloat(fRead && fRead.text !== undefined ? fRead.text : fRead);
  q('INJ FLOW reads the gallons a minute the pumps deliver, within 2 %', fTrue > 50 && Math.abs(fRead / fTrue - 1) < 0.02,
    fRead + ' gpm on the board, ' + fTrue.toFixed(1) + ' delivered at ' + (fP * 145.038).toFixed(0) + ' psia');
  /* critic round 2, LOW 3: cooldown 3c's sense, and heatup's re-arm row before P-11, graded through the instructor's own
   * resolver on the two worlds. INJECTION: invert either predicate -> red. */
  var procOf = function (id) { return RD.MANUAL_PROCEDURES.pwr2.filter(function (x) { return x.id === id; })[0]; };
  var rowWith = function (pr, act) { var hit = null; pr.steps.forEach(function (st) { (st.accs || []).forEach(function (r) {
    if (r.cmd && r.cmd.action === 'set_hpi' && act(r.cmd)) hit = r; }); }); return hit; };
  var met = function (r, sn) { var v = RD.InstructorLayer.paramValue(sn, r.p); return v !== undefined && (r.op === '>' ? v > r.v : r.op === '<' ? v < r.v : false); };
  var r3c = rowWith(procOf('pwr_cooldown'), function (c) { return c.active === false; });
  var rHu = rowWith(procOf('pwr_heatup'), function (c) { return c.auto === true; });
  var snBoot = mkWorld().snap();
  q('cooldown 3c is open on an AUTO plant and met after STOP; heatup\'s AUTO row the reverse',
    r3c && rHu && !met(r3c, snBoot) && met(r3c, eMan.sn) && met(rHu, snBoot) && !met(rHu, eMan.sn) && met(rHu, eAuto.sn),
    '3c boot ' + (r3c && met(r3c, snBoot)) + ' / after STOP ' + (r3c && met(r3c, eMan.sn)) +
    '; heatup boot ' + (rHu && met(rHu, snBoot)) + ' / after STOP ' + (rHu && met(rHu, eMan.sn)));
  q('ECCS STOP puts the switch in MAN: an SI signal then latches but does NOT start the pumps, no injection',
    eMan.armed === false && eMan.si && !eMan.run && eMan.inj < 1 && eMan.auto === false,
    JSON.stringify(eMan));
  q('ECCS AUTO (a working control, enabled) arms the switch: the same SI signal starts the pumps and they inject',
    eAuto.armed === true && eAuto.si && eAuto.run && eAuto.inj > 1 && eAuto.auto === true && eAuto.dis === false,
    JSON.stringify(eAuto));

  /* item 1 root: an ENGINE-owned AUTOMATIC trip must reach the kernel's rps latch */
  w3.cmd({ action: 'inject_failure', failure_id: 'large_loca' }); w3.tick(30);
  var e3 = w3.svc.engine.eng;
  var rs3 = w3.snap().rps_state;
  q('an engine-owned automatic trip reaches rps_state (scrammed true, reason = the cause)',
    e3.pt.reactor_trip === true && rs3.scrammed === true && !!rs3.last_trip_reason,
    'scrammed ' + (rs3 && rs3.scrammed) + ', reason ' + JSON.stringify(rs3 && rs3.last_trip_reason));

  /* item 1 (reworked at #512 — the owner's per-system unlatch, on the SOURCED reset
   * permissive): ECCS STOP inside the 45-60 s time-delay window refuses with the time
   * remaining, and the pump keeps running (precondition asserted — the pump IS on the
   * latch and the relay is still running, #510 lesson). The board lamp flags publish. */
  var pre3 = e3.ec.hhsiRunning === true && e3.pt.si === true && e3.pt.si_t < 60;
  var rStop = w3.cmd({ action: 'set_hpi', active: false });
  /* #829: read the low-head train BEFORE the step — the SI latch re-starts both trains every
   * step, so after tick() a refused STOP that had already written lhsi would look healed */
  var lowKept = e3.ec.lhsiRunning === true;
  w3.tick(1);
  q('ECCS STOP inside the reset time-delay window refuses with the time remaining',
    pre3 && rStop && rStop.type === 'blocked' &&
    /STOP again in \d+ s/.test(rStop.message || '') && e3.ec.hhsiRunning === true && lowKept,
    'pre ' + pre3 + ' (si_t ' + e3.pt.si_t.toFixed(1) + ' s), msg ' +
    String(rStop && rStop.message).slice(0, 60));
  var csAct = w3.snap().control_state;
  q('the per-system ACTUATED lamps publish (#512: the panel buttons carry the latch color)',
    csAct.si_actuated === true && csAct.afas_actuated === true &&
    D.buttonActuated({ id: 'imrle1mc0lk' }, w3.snap()) === true &&
    D.buttonActuated({ id: 'imrmssr9ihq' }, w3.snap()) === true,
    'si ' + csAct.si_actuated + ', afas ' + csAct.afas_actuated);

  /* item 5: the held SI isolates feedwater (the module's own 32 s hold — MEASURED: it
   * lands ~65 s after the SI latch at this cadence, and pt.fwi never latches on this
   * path), and MFW RESTORE refuses out loud */
  w3.tick(80);
  q('feedwater is isolated by the held SI signal (the restore refusal\'s precondition)',
    e3.fw.isolated === true, 'isolated ' + e3.fw.isolated);
  var rMfw = w3.cmd({ action: 'isolate_feedwater', active: false });
  q('MFW RESTORE while the isolation signal stands REFUSES with the signal named',
    rMfw && rMfw.type === 'blocked' && /Safety injection shuts off main feed/.test(rMfw.message || ''),
    String(rMfw && rMfw.message).slice(0, 70));

  /* RESET UNDER A STANDING SIGNAL — REWRITTEN AT #571, and the original check's concern is
   * KEPT rather than dropped. It read "accepted and the protection RE-LATCHES within 3 s —
   * not refused, not a wedge", and the second half of that is the real requirement: a reset
   * that can never be satisfied is the #509 defect class, a button with no way out. The first
   * half was PINNING THE DEFECT. `control_kernel.rpsResetBlock` refuses against a live trip
   * signal by iterating `config.trips`, which PWR2 hands over EMPTY (§98), so the refusal
   * could never fire — and `Manuals/03` §3.5.1 documented it as one of TWO live permissives
   * with its own board caption. What the operator actually got was an accepted reset that
   * undid itself one 0.1 s protection step later: the SCRAMMED lamp blinking, and nothing
   * saying why.
   *
   * So the claim splits in two, and BOTH have to hold. Note that the pair fails on the old
   * build for the right reason — the refusal check reds because the reset was accepted — so
   * this is a strengthening, not a refit of the test to the change (HR10). */
  var rRe = w3.cmd({ action: 'reset_rps' }); w3.tick(3);
  q('#571: reset under a standing LOCA is REFUSED by name — the caption the board has had ' +
    'wired since #75 finally has a reason behind it',
    !!rRe && rRe.type === 'blocked' && rRe.reason === 'TRIP_SIGNAL_PRESENT' &&
    w3.snap().rps_state.scrammed === true && e3.pt.si === true,
    'resp ' + JSON.stringify(rRe && rRe.reason) + ', scrammed ' + w3.snap().rps_state.scrammed);
  q('...and the board can say so BEFORE the press — rps_state.reset_block carries the reason ' +
    'the SCRAM tile\'s caption maps to "TRIP SIGNAL STANDING"',
    !!(w3.snap().rps_state.reset_block &&
       w3.snap().rps_state.reset_block.reason === 'TRIP_SIGNAL_PRESENT') &&
    w3.snap().rps_state.reset_permitted === false,
    'reset_block ' + JSON.stringify((w3.snap().rps_state.reset_block || {}).reason));
  /* THE ORIGINAL CHECK'S OWN CONCERN, kept and now actually asserted rather than implied: it
   * must not be a WEDGE. The way out is the sourced cooldown action — block the low-pressure
   * reactor trip inside P-11 — and it works because the permissive reads each channel the way
   * the protection system does, gates included. A refusal with no reachable exit would be the
   * dead-button class this whole cluster (#503/#506/#509/#558) exists to kill. */
  /* #800: SI now trips the reactor off its LATCH, so a latched SI is a standing trip signal
   * and the exit gains the sourced step between: reset SI at its own panel (P-4 is met — the
   * reactor is tripped — and the 45-60 s relay has run), then the press takes. */
  w3.cmd({ action: 'set_trip_block', trip_id: 'lo_press', blocked: true }); w3.tick(2);
  var rReSI = w3.cmd({ action: 'reset_rps' }); w3.tick(1);
  q('#800: with the trip blocked but SI still latched the reset is REFUSED, not accepted and re-latched',
    !!rReSI && rReSI.type === 'blocked' && rReSI.reason === 'TRIP_SIGNAL_PRESENT' &&
    e3.pt.si === true && w3.snap().rps_state.scrammed === true,
    'resp ' + JSON.stringify(rReSI && rReSI.reason) + ', si ' + e3.pt.si);
  w3.cmd({ action: 'set_hpi', active: false }); w3.tick(2);
  /* #35 (2026-12-14): THE POST-RESET LATCH IS DRAWN. Right after the STOP above reset SI with the reactor still
   * tripped, automatic SI is held off until P-4 clears; the shell publishes it and the ECCS MODE word says so.
   * Sampled BEFORE the RPS reset's own effects land. INJECTION: publish si_rearm_blocked false -> red. */
  /* STOP above left the ECCS switch in MAN (2026-12-14); AUTO re-arms it, and the block still holds the signal off */
  var latchMan = D.buttonLabel({ id: 'imrle1mc0lk' }, w3.snap());
  w3.cmd({ action: 'set_hpi', auto: true }); w3.tick(1);
  var latchSn = w3.snap(), latchW = D.valueFor({ id: 'ims3w61jjbi' }, latchSn) || {};
  q('#35: after the SI reset the board draws the re-arm block, in yellow (Learning: MODE NO AUTO; AUTO, once armed, RESET SCRAM)',
    latchSn.control_state.si_rearm_blocked === true && e3.pt.si_rearm_block === true &&
    latchW.text === 'NO AUTO' && latchW.color === '#d8a657' &&
    D.buttonLabel({ id: 'imrle1mc0lk' }, latchSn) === 'RESET SCRAM' && D.buttonWarn({ id: 'imrle1mc0lk' }, latchSn) === true &&
    latchMan === null && e3.ec.hhsiRunning === false,   /* in MAN the button keeps AUTO; armed, the block keeps the pumps off */
    'published ' + latchSn.control_state.si_rearm_blocked + ', word ' + JSON.stringify(latchW) + ', lamp ' + D.buttonLabel({ id: 'imrle1mc0lk' }, latchSn));
  q('#35: ...and the Industry register reads BLOCKED / RESET TRIP; with no block the plain mode word, green, and the authored AUTO',
    (function () { var r0 = RD.uiRegister; RD.uiRegister = function () { return 'industry'; };
      var w = (D.valueFor({ id: 'ims3w61jjbi' }, latchSn) || {}).text, wl = D.buttonLabel({ id: 'imrle1mc0lk' }, latchSn); RD.uiRegister = r0;
      var cs2 = {}; Object.keys(latchSn.control_state).forEach(function (k) { cs2[k] = latchSn.control_state[k]; });
      cs2.si_rearm_blocked = false; var sn2 = {}; Object.keys(latchSn).forEach(function (k) { sn2[k] = latchSn[k]; }); sn2.control_state = cs2;
      var w2 = D.valueFor({ id: 'ims3w61jjbi' }, sn2) || {};
      return w === 'BLOCKED' && wl === 'RESET TRIP' && w2.text === String(cs2.eccs_mode || 'off').toUpperCase() && w2.color === '#5aad7c' &&
             D.buttonLabel({ id: 'imrle1mc0lk' }, sn2) === null && D.buttonWarn({ id: 'imrle1mc0lk' }, sn2) === false; })(),
    '');
  var rRe2 = w3.cmd({ action: 'reset_rps' }); w3.tick(3);
  /* SPLIT 2026-10-14 (the SI re-arm fix). This check asserted the press takes AND stays
   * (scrammed false), which held only because the SI reset's re-arm block outlived the RPS
   * reset while an SI signal still stood. WTSM 12.3.2.3 (ML11223A310): after the SI reset,
   * automatic SI is disabled "until ... (permissive P-4) is cleared by closing the reactor trip
   * breakers ... Otherwise ... the actuation sequence restarts." So the press is still ACCEPTED
   * (not a wedge — the #509 concern), and the standing signal then restarts SI, which re-trips.
   * There is no breaker-closing exit while containment stands over 3.5 psig: that SI channel is
   * unblockable (WTSM 12.3), so this fixture's way out is the plant recovering, not a button. */
  q('...and it is NOT A WEDGE: blocking the low-pressure trip (P-11) and resetting SI releases ' +
    'the permissive and the same press is ACCEPTED',
    (rRe2 == null || !rRe2.type),
    'resp ' + JSON.stringify(rRe2));
  q('...but with an SI signal still STANDING the breakers closing restart SI, which re-trips ' +
    '(WTSM 12.3.2.3: "Otherwise ... the actuation sequence restarts")',
    e3.pt.si_live === true && e3.pt.si === true && e3.pt.reactor_trip === true &&
    e3.pt.trip_cause === 'safety_injection',
    'si_live ' + e3.pt.si_live + ', si ' + e3.pt.si + ' (' + e3.pt.si_cause + '), trip ' +
    e3.pt.trip_cause);

  /* items 1/5 recovery: manual scram -> blocked during the drop -> accepted at the seat */
  var w4 = mkWorld();
  w4.cmd({ action: 'scram' }); w4.tick(1);
  var rDrop = w4.cmd({ action: 'reset_rps' });
  q('reset DURING the rod drop refuses RODS_NOT_INSERTED (the permissive, live via the mirror)',
    rDrop && rDrop.type === 'blocked' && rDrop.reason === 'RODS_NOT_INSERTED',
    JSON.stringify(rDrop));
  w4.tick(15);
  var rOk = w4.cmd({ action: 'reset_rps' }); w4.tick(2);
  q('reset with rods seated is ACCEPTED and rps_state clears (the stale-snapshot lie retired)',
    rOk == null && w4.snap().rps_state.scrammed === false &&
    w4.svc.engine.eng.pt.reactor_trip === false,
    'resp ' + JSON.stringify(rOk) + ', scrammed ' + w4.snap().rps_state.scrammed);

  /* #512: with the reset permissive MET (the 45-60 s relay run down + P-4 standing), the
   * panel's own securing click is the unlatch — ONE click resets the function and secures
   * the pump, SIGNAL PRESENT OR NOT (the sourced circuit; this is what keeps a deliberate
   * TMI-style termination reachable — owner requirement, 2026-08-25). Hand-latched with
   * the reactor re-tripped for P-4; the timer accrues through REAL steps so the
   * timer-severed mutation cannot hide. RPS RESET is trip-only and must NOT clear SI. */
  var e4 = w4.svc.engine.eng;
  w4.cmd({ action: 'scram' }); w4.tick(2);              /* P-4: the trip contact made */
  e4.pt.si = true; e4.pt.si_cause = 'probe';
  var g512 = 0;
  while (e4.pt.si_t < 61 && g512++ < 400) w4.tick(2);   /* run the relay down in sim time */
  /* (RPS RESET's trip-only narrowing is pinned in the standing-LOCA leg above, where
   * e3.pt.si survives the accepted reset.) */
  var preHeld = e4.ec.hhsiRunning === true && e4.pt.reactor_trip === true && e4.pt.si_t >= 60;
  var preLow = e4.ec.lhsiRunning === true;
  var rOne = w4.cmd({ action: 'set_hpi', active: false });
  var rearmSet = e4.pt.si_rearm_block === true;   /* read before the step — a clear live
                                                   * signal releases the block, correctly */
  w4.tick(2);
  q('relay met: ONE securing click resets SI and stops the pump; auto re-actuation blocks',
    preHeld && rOne && rOne.ok === true && rearmSet &&
    e4.pt.si === false && e4.ec.hhsiRunning === false,
    'held ' + preHeld + ' (si_t ' + e4.pt.si_t.toFixed(0) + ') -> si ' + e4.pt.si +
    ', running ' + e4.ec.hhsiRunning + ', re-arm blocked at reset ' + rearmSet);
  /* THE BOARD'S ONE ECCS STOP SECURES BOTH TRAINS (2026-12-09, owner: "One button, both pumps").
   * The board draws one ECCS pump and sends `set_hpi`; it has no low-head control. Before the
   * fix the click stopped only the high-head pump, and the low-head pump injected 4.5-5.8 kg/s
   * below its 214.7 psia shutoff head with the OFF lamp lit (owner playtest, 2026-12-09). */
  q('relay met: the same ECCS STOP also secures the low-head train (no board control left it running)',
    preLow && e4.ec.lhsiRunning === false,
    'low-head running before ' + preLow + ' -> after ' + e4.ec.lhsiRunning);

  /* ---- 7. THE TRIP-BLOCK MESSAGE (#738 / #716) ---------------------------------------------
   * *(OWNER RULING, 2026-09-13: "flash the permissive button amber when there's a message and put
   * the permissive messages and status inside the popup permissive card. When the user opens the
   * card and then closes it the permissive card opening button stops flashing.")*
   *
   * WHY THE TRANSITIONS ARE SYNTHETIC AND THE FIELD IS NOT, stated plainly because the split is
   * the only thing that makes this affordable. The rule is "a block went away and the player did
   * not do it", which is a claim about a TRANSITION between two broadcasts. Producing a real one
   * costs thousands of ticks — the plant has to be depressurized below P-11, blocked, and then
   * driven back up through it (measured in inbox/738/deviation.js, which does exactly that and is
   * far too slow to live in a gate). So the RULE is driven with crafted snapshots through the real
   * `afterRender`, which is the same entry point the live board uses, and the PLANT half — that
   * `permissive` is published, and is not merely `can_block` under another name — is asserted
   * against the real running plant, where it is free.
   *
   * What that does NOT cover is stated rather than implied: no check here rides a real revoke end
   * to end. inbox/738/deviation.js and inbox/738/probe_routes.js do, and their numbers are in
   * TUNING_LOG. */
  if (!rec) head('TRIP-BLOCK MESSAGE  [#738/#716 — the plant took your block and said nothing]');
  (function () {
    /* A FRESH WORLD, AND THE FIRST DRAFT DID NOT HAVE ONE. By this point in the suite section 6
     * has ridden a trip and moved blocks, so `w` is a scrammed plant with ir_high unblocked —
     * `blocked false permissive false can_block false`, which made the "permissive is not
     * can_block" check fail for a reason that had nothing to do with the field. The plant half of
     * this section needs the settled at-power lineup it is describing. `bindWorld` is put back at
     * the end for the reason this file's own header gives: the driver keeps ONE ctxRef and
     * leaving it pointed at a newcomer costs five "silent" buttons in the no-orphan sweep. */
    var w7 = mkWorld();
    /* START FROM A KNOWN MESSAGE STATE. The module-level message vars outlive a `runSuite()` call,
     * and the mutation self-test calls runSuite once per mutant — so a lineup left behind by the
     * previous mutant leaked in and made 10 of 33 mutations carry a spurious red that had nothing
     * to do with them (measured, #738 quality pass). None was FALSELY caught, but three were down
     * to a single genuine red, so the next refactor that blinded that one would have been reported
     * as caught. Production gets the same reset from `onMount`; this is the harness end of it. */
    RD.PwrBoardDriver.__resetTripBlocks();
    var snapNow = w7.snap();
    var st = (snapNow.rps_state && snapNow.rps_state.trip_block_status) || {};

    /* (1) THE PLANT HALF, on the real plant. `permissive` has to be a DIFFERENT question from
     * `can_block`, and at hot_full_power the flux rows prove it: both are BLOCKED, so can_block is
     * false by construction, while the interlock plainly still permits them. Before this field
     * existed the card could not tell that from "the interlock has gone", which is the half of
     * #716 the player needed. */
    q('msg: the plant publishes a per-row `permissive` for every blockable trip',
      ['lo_press', 'ir_high', 'pr_low_setpoint', 'si_trip'].every(function (id) {
        return st[id] && typeof st[id].permissive === 'boolean';
      }),
      JSON.stringify(Object.keys(st).map(function (k) { return k + ':' + (st[k] || {}).permissive; })));
    q('msg: …and it is NOT a copy of can_block — a blocked row with a live interlock reads permissive TRUE, can_block FALSE',
      !!(st.ir_high && st.ir_high.blocked === true && st.ir_high.permissive === true &&
         st.ir_high.can_block === false),
      st.ir_high ? ('blocked ' + st.ir_high.blocked + ' permissive ' + st.ir_high.permissive +
                    ' can_block ' + st.ir_high.can_block) : 'no ir_high row');

    /* (2) THE RULE, on crafted transitions through the real afterRender. */
    /* THE FIXTURE CARRIES STATE FORWARD, and the first draft did not — it reset every row not
     * named in the call back to the real plant's value, so an unmentioned row flipped on every
     * feed and raised messages of its own. A transition fixture whose unmentioned rows move is
     * not a fixture, it is a second source of events. `held` is the lineup; a feed mutates it. */
    var held = {};
    Object.keys(st).forEach(function (id) { held[id] = (st[id] || {}).blocked === true; });
    function snapWith(blocks, perm) {
      Object.keys(blocks).forEach(function (id) { held[id] = blocks[id]; });
      perm = perm || {};
      var c = { metadata: snapNow.metadata, instruments: snapNow.instruments,
                true_state: snapNow.true_state, control_state: snapNow.control_state,
                automation: snapNow.automation, alarms: snapNow.alarms,
                rps_state: { scrammed: false, trip_blocks: {}, trip_block_status: {} } };
      Object.keys(st).forEach(function (id) {
        var src = st[id] || {}, b = held[id] === true;
        var pm = Object.prototype.hasOwnProperty.call(perm, id) ? perm[id] : src.permissive;
        c.rps_state.trip_block_status[id] = { blocked: b, asserted: false, permissive: pm,
                                              can_block: !b && pm, can_clear: b, setpoint: src.setpoint };
        if (b) c.rps_state.trip_blocks[id] = true;
      });
      return c;
    }
    var D2 = RD.PwrBoardDriver;
    function feed(blocks, perm) { D2.afterRender(snapWith(blocks, perm)); }
    function msgFor(id) {
      var m = D2.tripBlockMessages().filter(function (r) { return r.id === id; })[0];
      return m || null;
    }

    /* settle two identical broadcasts first — a rule keyed on a transition must not fire on the
     * first snapshot it ever sees, when there is no previous one to compare against. */
    feed({ lo_press: true }); feed({ lo_press: true });
    var quiet = D2.tripBlockMessages().length;
    q('msg: a steady lineup raises nothing (the rule is an EDGE, not a level)', quiet === 0,
      quiet + ' messages on two identical broadcasts');

    feed({ lo_press: false });                       /* the plant took it — nobody pressed anything */
    var m1 = msgFor('lo_press');
    q('msg: a block released BY THE PLANT raises a message naming the interlock',
      !!(m1 && m1.msg && /P-11/.test(m1.msg) && /RELEASED BY THE PLANT/.test(m1.msg)),
      m1 ? m1.msg : 'no message');
    q('msg: …and it names the CONDITION, never the setpoint (the revoke fires at 1965 psia indicated against a 1972 psia setpoint — HR1)',
      !!(m1 && m1.msg && !/\d{3,}/.test(m1.msg)), m1 ? m1.msg : 'no message');
    q('msg: …and the button is UNACKNOWLEDGED, which is what flashes', D2.tripBlockUnacked() === true);

    /* #842: the same row, taken back by POWER. The message must not blame pressure. */
    feed({ lo_press: true });
    var up = snapWith({ lo_press: false });
    (up.rps_state.trip_block_status.lo_press || {}).at_power = true;
    D2.afterRender(up);
    var mP = msgFor('lo_press');
    q('msg: …and a release by rising POWER names the at-power permissive instead (#842)',
      !!(mP && /power rose/.test(mP.msg) && /P-7/.test(mP.msg)), mP ? mP.msg : 'no message');

    /* (3) THE ACKNOWLEDGE. Closing the card stops the flash and KEEPS the message — the row must
     * go on saying the trip is live after the player has looked at it. */
    D2.__ackTripBlocks();
    var m2 = msgFor('lo_press');
    q('msg: acknowledging stops the flash', D2.tripBlockUnacked() === false);
    q('msg: …but the message SURVIVES it — an acked message still says the trip is live',
      !!(m2 && m2.msg), m2 ? m2.msg : 'message was destroyed by the acknowledge');

    /* (3b) THE REASON CLEARS WHEN IT STOPS BEING TRUE *(OWNER RULING, 2026-09-26, selected "Clear
     * it": "The message disappears once the permissive allows blocking again, so the panel only
     * shows reasons that are currently true.")*. Still unblocked, P-11 back (a cooldown under
     * 1972 psia): the message goes. INJECTION: without the clear, m2b still carries the text. */
    feed({ lo_press: false }, { lo_press: true });
    var m2b = msgFor('lo_press');
    q('msg: the message CLEARS once the permissive allows blocking again (the reason is no longer true)',
      !(m2b && m2b.msg), m2b ? m2b.msg : 'cleared');

    /* (4) A NEW EVENT AFTER AN ACKNOWLEDGE FLASHES AGAIN. This is the check that fails if the
     * acknowledge is ever written as a time window or as a global "seen" flag. */
    feed({ lo_press: true, si_trip: true }); feed({ lo_press: true, si_trip: true });
    feed({ lo_press: true, si_trip: false });
    q('msg: a NEW release after an acknowledge is unacknowledged again (a sequence, not a window)',
      D2.tripBlockUnacked() === true && !!msgFor('si_trip'),
      'unacked ' + D2.tripBlockUnacked() + ', si_trip ' + JSON.stringify(msgFor('si_trip')));

    /* (5) THE PLAYER'S OWN RELEASE IS NOT A MESSAGE. They did it a second ago; flashing at them
     * is the noise the incidence measurement disqualified rule (d) for. It becomes standing
     * status instead, because #738's harm is a release the player made and then FORGOT. */
    D2.__ackTripBlocks();
    feed({ pr_low_setpoint: true }); feed({ pr_low_setpoint: true });
    D2.__markTripBlockSelf('pr_low_setpoint');
    feed({ pr_low_setpoint: false });
    var m3 = msgFor('pr_low_setpoint');
    q('msg: a release the PLAYER made raises no message and does not flash',
      !!(m3 && !m3.msg) && D2.tripBlockUnacked() === false,
      m3 ? JSON.stringify(m3) : 'no row at all');
    q('msg: …but it leaves standing status saying the trip is live again (#738 — the green step that stopped being true)',
      !!(m3 && m3.note && /live again/i.test(m3.note)), m3 ? m3.note : 'no note');

    /* (6) RE-BLOCKING CLEARS THE ROW. The lineup is what the player asked for again. */
    feed({ pr_low_setpoint: true });
    q('msg: re-blocking a row clears what it was saying', !msgFor('pr_low_setpoint'),
      JSON.stringify(msgFor('pr_low_setpoint')));
    /* ============ THE WORLD SEAM (#738 quality pass) ============
     * The message state is session state over ONE world and must be dropped when the world is
     * replaced. MEASURED before `tbReset` existed: a board on `cold_shutdown` with all four trips
     * blocked, then a plant switch to `hot_full_power` and one render, raised TWO false messages
     * ("RELEASED BY THE PLANT — pressure rose above the shutdown permissive (P-11)"),
     * unacknowledged, so the button flashed amber on a brand-new plant for an event that never
     * happened. Reachable in production by the RESET button and by any plant or engine switch —
     * both go reset -> rebuildPlantUI -> render — and by loading a save.
     *
     * The fixture has to go from a MORE-blocked plant to a LESS-blocked one or there is no false
     * transition to raise: cold_shutdown blocks all four, hot_full_power holds two. Asserting the
     * precondition rather than trusting it, because a seam check between two identical lineups
     * would pass on a completely broken reset. */
    (function () {
      var cold = mkWorld('cold_shutdown');
      D2.__resetTripBlocks();
      D2.afterRender(cold.snap()); D2.afterRender(cold.snap());
      /* COUNT TRUTHY VALUES, NOT KEYS. `trip_blocks` always carries all four ids — the shell
       * publishes `{ pr_low_setpoint: <bool>, ir_high: <bool>, lo_press: <bool>, si_trip: <bool> }`
       * — so `Object.keys().length` is 4 on every plant in every state, and the first cut of this
       * precondition compared 4 against 4 and reddened. A key count over a map of booleans is not
       * a count of anything. */
      function blockedIds(w2) {
        var tb = (w2.snap().rps_state || {}).trip_blocks || {};
        return Object.keys(tb).filter(function (k) { return !!tb[k]; }).sort();
      }
      var idsCold = blockedIds(cold);
      var hot = mkWorld();
      var idsHot = blockedIds(hot);
      /* THE REQUIREMENT IS A ROW THAT WAS BLOCKED AND IS NOT, not a smaller count — and the two
       * are different here in a way that would have made a count precondition pass while testing
       * nothing. Both plants block exactly TWO rows: cold_shutdown holds the pressure pair
       * (lo_press, si_trip) below P-11, hot_full_power holds the flux pair (ir_high,
       * pr_low_setpoint) above P-10. 2 -> 2, and every row in the old lineup still drops. */
      var dropped = idsCold.filter(function (id) { return idsHot.indexOf(id) < 0; });
      q('msg: the seam fixture really does drop blocks across the switch (no dropped row would prove nothing)',
        dropped.length > 0,
        'cold [' + idsCold.join(',') + '] -> hot [' + idsHot.join(',') + '], dropped [' + dropped.join(',') + ']');
      bindWorld(hot);                      /* onMount — the production seam */
      D2.afterRender(hot.snap());
      q('msg: a new world clears the message state — no false "the plant took your block" at a reset or plant switch',
        D2.tripBlockMessages().length === 0 && D2.tripBlockUnacked() === false,
        JSON.stringify(D2.tripBlockMessages()));
    })();

    D2.__ackTripBlocks();
    bindWorld(w);                 /* put the driver back on the suite's world — see above */
  })();

  /* ---- THE TMI-2 POLISHER (owner ruling 2026-10-10, #670) ----------------------------------
   * *("The condensate polisher failure should be a scripted event and we can have the indicator
   * on the condensate polisher show that it has failed and we also should narrate what's going
   * on so kind of a hybrid of both.")*. Driven through the WALKTHROUGH, not a bare inject: the
   * claim is that step 2 lights POLISHER STATUS, pauses, moves no plant time, is not a Failures
   * tab row, and leaves with the walkthrough (Stop) and with a plant reset. The pre-check is the
   * control: the lamp reads IN SERVICE in green before anything fires. */
  if (!rec) head('CONDENSATE POLISHER  [the TMI-2 initiator lights the lamp, and goes with the walkthrough]');
  (function () {
    var BD_OK = '#5aad7c', BD_WARN = '#d8a657';
    function lamp(s) { var v = s && D.valueFor({ id: 'imrqrouhrdr' }, s); return v ? v.text + '/' + v.color : 'null'; }
    function polActive(s) { return s.active_failures.some(function (f) { return f.id === 'condensate_polisher_trip'; }); }
    /* tick, keeping the last snapshot — a paused service's tick() returns null */
    function run(P, n, last) { for (var i = 0; i < n; i++) { var s = P.svc.tick(); if (s) last = s; } return last; }
    /* walk the leg to the polisher's fire: since the #670 redesign it is STEP 1 (old steps 1-3 merged),
     * so start, take the entry tick, then tick */
    /* No shipped walkthrough injects this failure since 2026-12-22 (the Three Mile Island walkthrough was removed; the
     * `three_mile_island` start fires it itself). The walkthrough `inject` path is driven by a synthetic leg. */
    RD.MANUAL_PROCEDURES.pwr2.push({ id: 'zz_inject_probe', category: 'incident', title: 'probe', from: 'hot_full_power', steps: [
      { text: 'Look.' },
      { text: 'Watch.', inject_delay_s: 4, inject: [{ failure: 'condensate_polisher_trip' }, { failure: 'loss_of_feedwater', delay_s: 4 },
        { failure: 'stuck_porv_open' }], acc: { p: 'porv_open', op: '>', v: 0 } },
      { text: 'Watch.', acc: { p: 'scrammed', op: '>', v: 0 } },
      { text: 'Watch.', acc: { p: 'hpi_active', op: '>', v: 0 } },
    ] });
    function toPolisher() {
      var P = mkWorld(); bindWorld(P);
      var pre = lamp(P.snap()), s = P.snap(), i, c;
      P.cmd({ action: 'start_checklist', procedure_id: 'zz_inject_probe' });
      s = run(P, 1, s);
      P.cmd({ action: 'checklist_check', index: 0 });   /* step 1 is a look-over: Continue starts step 2, which arms the fault */
      var t0 = P.svc.simTime, lofAtLamp = null;
      for (i = 0; i < 12; i++) {
        s = run(P, 1, s);
        if (lofAtLamp === null && polActive(s)) lofAtLamp = s.active_failures.some(function (f) { return f.id === 'loss_of_feedwater'; });
      }
      c = s.instructor && s.instructor.checklist;
      return { P: P, s: s, pre: pre, step: c && c.step_index, paused: !!(c && c.paused), lofAtLamp: lofAtLamp,
               dt: P.svc.simTime - t0, running: P.svc.running };
    }
    var A = toPolisher();
    q('polisher: before the walkthrough fires it the lamp reads IN SERVICE in green (the control)',
      A.pre === 'IN SERVICE/' + BD_OK, A.pre);
    q('polisher: the step that injects it lights POLISHER STATUS FAILED in amber',
      A.step === 1 && lamp(A.s) === 'FAILED/' + BD_WARN && A.running !== false,
      'step ' + A.step + ', lamp ' + lamp(A.s) + ', running ' + A.running);
    q('polisher: the lamp lights BEFORE the feed loss (the stuck-valve arm lands inside its 21 s window)',
      A.lofAtLamp === false, 'loss_of_feedwater already active when the lamp lit: ' + A.lofAtLamp);
    var cat = A.P.svc.layer.getFailureCatalog().map(function (f) { return f.id; });
    q('polisher: it is NOT a Failures-tab row (a lamp with no consequence in free play)',
      cat.indexOf('condensate_polisher_trip') < 0 && cat.indexOf('loss_of_feedwater') >= 0,
      cat.length + ' catalog rows');
    var sA = A.P.cmd({ action: 'stop_checklist' });
    A.P.svc.running = true; sA = run(A.P, 2, sA);
    q('polisher: Stop clears it — no stale FAILED (or amber) left behind in free play',
      !polActive(sA) && lamp(sA) === 'IN SERVICE/' + BD_OK, lamp(sA));
    var B = toPolisher();
    var sB = B.P.cmd({ action: 'reset', plant_id: 'pwr2', initial_state: 'hot_full_power' });
    B.P.svc.running = true; sB = run(B.P, 2, sB && sB.active_failures ? sB : B.s);
    q('polisher: a plant reset clears it too',
      !polActive(sB) && lamp(sB) === 'IN SERVICE/' + BD_OK, lamp(sB));
    /* THE RESTORE BOUNDARY (quality pass, 2026-10-10). The control layer's block carries the
     * failure in every save and checkpoint; it must come back only WITH its walkthrough. Control
     * first: a save of the running walkthrough restores both (lamp still FAILED). Then the two
     * shapes that used to orphan it — measured before the fix: polisher active, no checklist. */
    var C = toStep2Save();
    var Cs = mkWorld(); Cs.svc.loadState(JSON.parse(JSON.stringify(C.save)));
    q('polisher: a save of the running walkthrough restores it WITH the walkthrough (the control)',
      polActive(Cs.svc.assembleSnapshot()) && !!Cs.svc.instructor.checklist,
      'checklist ' + !!Cs.svc.instructor.checklist);
    var strip = JSON.parse(JSON.stringify(C.save)); strip.instructor.checklist = null;
    var Co = mkWorld(); Co.svc.loadState(strip);
    var sCo = Co.svc.assembleSnapshot();
    q('polisher: a restore that brings back no walkthrough drops it (no FAILED lamp free play cannot clear)',
      !polActive(sCo) && lamp(sCo) === 'IN SERVICE/' + BD_OK, lamp(sCo));
    var E = toPolisher();
    E.P.cmd({ action: 'checklist_check', index: 1 }); run(E.P, 5, E.s);   /* step 3: a checkpoint WITH it */
    E.P.cmd({ action: 'stop_checklist' });
    E.P.cmd({ action: 'rewind', steps: 1, exact: true, scope: 'world' });
    var sE = E.P.svc.assembleSnapshot();
    q('polisher: Stop, then a plant-only rewind to a checkpoint that held it, does not bring it back',
      !polActive(sE) && !E.P.svc.instructor.checklist && lamp(sE) === 'IN SERVICE/' + BD_OK, lamp(sE));
    function toStep2Save() { var X = toPolisher(); return { save: X.P.svc.saveState() }; }
    bindWorld(w);
  })();

  return rec;
}

/* THE SPLIT (2026-12-16, CI run 49688200078: this runner 1914.7 s on a 3-way pool, over the 1890 s shard bound
 * alone). The cost is (1 + one replay per mutation) x the suite, so the cut is in the mutation table: PART A
 * (the bare file) runs the counted clean pass -- every check this file asserts -- and mutations [0, MUT_SPLIT);
 * PART B (run_pwr2_board_b.js) re-rides the clean pass QUIET (nothing counted, it only feeds the #644 clean-run
 * guard) and replays mutations [MUT_SPLIT, end). `--all` is the unsplit whole. Every mutation row is replayed by
 * exactly one part: the printed tallies sum to the table length. PART C (run_pwr2_board_c.js, 2026-12-23: part A alone
 * took 2178 s in CI run 51422223339) takes [MUT_MID, MUT_SPLIT) the way B takes its rows.
 * PART D (run_pwr2_board_d.js, 2026-12-24: part B alone took 2374 s in CI run 51560118400) takes [MUT_LATE, end) from B. */
var BPART = globalThis.__PWR2_BOARD_PART || 0;         // 0 = A (default), 1 = B, 2 = C, 3 = D
var BALL = process.argv.indexOf('--all') >= 0;
console.log('\nPWR2 x THE BOARD DRIVER — the #506 seams, pinned headless');
if (BPART && !BALL) { var cleanRec = []; runSuite(cleanRec); nFail = cleanRec.filter(function (r) { return !r.ok; }).length; }
else runSuite(null);

/* ---- injection self-test ------------------------------------------------------------------ */
var WSRC = fs.readFileSync(WIRING_PATH, 'utf8').replace(/\r\n/g, '\n');
var SGPATH = path.join(__dirname, '..', 'ui', 'diagram', 'board', 'components', 'comp_steam_generator.js');
var SGSRC = fs.readFileSync(SGPATH, 'utf8').replace(/\r\n/g, '\n');
var RVPATH = path.join(__dirname, '..', 'ui', 'diagram', 'board', 'components', 'comp_reactor_vessel.js');
var RVSRC = fs.readFileSync(RVPATH, 'utf8').replace(/\r\n/g, '\n');
var PORVPATH = path.join(__dirname, '..', 'ui', 'diagram', 'board', 'components', 'comp_porv.js');
var PORVSRC = fs.readFileSync(PORVPATH, 'utf8').replace(/\r\n/g, '\n');
var PMPATH = path.join(__dirname, '..', 'ui', 'diagram', 'board', 'components', 'comp_pump.js');
var PMSRC = fs.readFileSync(PMPATH, 'utf8').replace(/\r\n/g, '\n');
var SHPATH = path.join(SRC, 'pwr2_shell.js');
var ENGPATH = path.join(SRC, 'pwr2_engine.js');
var ENGSRC = fs.readFileSync(ENGPATH, 'utf8').replace(/\r\n/g, '\n');
var TSPATH = path.join(SRC, 'pwr2_true_state.js');
var TSSRC = fs.readFileSync(TSPATH, 'utf8').replace(/\r\n/g, '\n');
var SHSRC = fs.readFileSync(SHPATH, 'utf8').replace(/\r\n/g, '\n');
var KPATH = path.join(__dirname, '..', 'layers', 'control', 'control_kernel.js');
var KSRC = fs.readFileSync(KPATH, 'utf8').replace(/\r\n/g, '\n');
var PTPATH = path.join(SRC, 'pwr2_protection.js');
var PTSRC = fs.readFileSync(PTPATH, 'utf8').replace(/\r\n/g, '\n');
var SBPATH = path.join(__dirname, '..', 'ui', 'diagram', 'board', 'pwr_simple_board.js');
var SBSRC = fs.readFileSync(SBPATH, 'utf8').replace(/\r\n/g, '\n');
var IPATH = path.join(__dirname, '..', 'layers', 'instructor_layer.js');
var ISRC = fs.readFileSync(IPATH, 'utf8').replace(/\r\n/g, '\n');
var SVCPATH = path.join(__dirname, '..', 'layers', 'simulation_service.js');
var SVCSRC = fs.readFileSync(SVCPATH, 'utf8').replace(/\r\n/g, '\n');
var MPPATH = path.join(__dirname, '..', 'ui', 'manual_procedures.js');
var MPSRC = fs.readFileSync(MPPATH, 'utf8').replace(/\r\n/g, '\n');
var MUTS = [
  ['an SI signal starts the ECCS pumps whatever the switch (MAN ignored)', ENGPATH, ENGSRC,
   "if (ptr.si && eng.ec.auto !== false) {", "if (ptr.si) {", [SHSRC]],   /* the shell captures RD.engine at load: re-eval it */
  ['an old save loads with the ECCS switch undefined (no migration)', SHPATH, SHSRC,
   "    if (e.ec && e.ec.auto === undefined) e.ec.auto = true;", ""],
  ['the AUTO button no longer arms the ECCS switch', SHPATH, SHSRC,
   "if (c.auto === true) { EN.command(e, 'eccs_auto', true); return; }", "if (c.auto === true) { return; }"],
  ['the true-state word reads ARMED over idle pumps when SI latches in MAN (critic round 2)', TSPATH, TSSRC,
   "      else if (pt.si === true) mode = 'man';",
   "      else if (pt.si === true) mode = 'armed';", [ENGSRC, SHSRC]],
  ['the board draws MAN in green, no caution (critic round 2)', WIRING_PATH, WSRC,
   "      if (md === 'man') return", "      if (false) return"],
  ['cooldown 3c graded inverted (lit instead of dark)', MPPATH, MPSRC,
   "                   p: 'eccs_auto_off', op: '>', v: 0,", "                   p: 'eccs_auto_off', op: '<', v: 1,"],
  ['heatup AUTO row graded inverted', MPPATH, MPSRC,
   "                   p: 'eccs_auto_on', op: '>', v: 0, wait_speed: 1,", "                   p: 'eccs_auto_on', op: '<', v: 1, wait_speed: 1,"],
  ['the MODE word says BLOCKED over running pumps (critic round 1)', WIRING_PATH, WSRC,
   "if (rearmBlocked(s) && (md === 'standby' || md === 'off'))", "if (rearmBlocked(s))"],
  ['the AUTO lamp never says RESET TRIP under the re-arm block (#35)', WIRING_PATH, WSRC,
   "? (REG() === 'industry' ? 'RESET TRIP' : 'RESET SCRAM') : null; } },", "? null : null; } },"],
  ['the shell never publishes the SI re-arm block (#35)', SHPATH, SHSRC,
   "      si_rearm_blocked: e.pt.si_rearm_block === true,", "      si_rearm_blocked: false,"],
  ['the containment readout reads true_state, not the instrument (HR1, #100)', WIRING_PATH, WSRC,
   "      var p = IN(s).containment_pressure; if (p == null", "      var p = s.true_state.containment_pressure_mpa; if (p == null"],
  ['the charging flow box is never hidden (#69)', WIRING_PATH, WSRC,
   "      if (item.id !== 'imrpq48hn3t') return false;", "      return false;"],
  ['the hotwell level is a constant again (#950: the gauge that could not move)', WIRING_PATH, WSRC,
   "hotwellLevel: DR(s).hotwell_level,", "hotwellLevel: 55,"],
  ['the relief tank readout reads true_state, not the instrument (HR1)', WIRING_PATH, WSRC,
   "bdPrtPress: function (s) { var g = IN(s).prt_pressure;", "bdPrtPress: function (s) { var g = s.true_state.prt_pressure_mpa;"],
  ['a rewind eases the old steam out instead of showing the truth', WIRING_PATH, WSRC,
   "t < was || t - was > LEG_JUMP_S;", "t - was > LEG_JUMP_S;"],
  ['a load keeps easing from the plant before it', WIRING_PATH, WSRC,
   "function loopFillReset() { _fill = { snap: null, t: null, out: null, ease: null }; }", "function loopFillReset() {}"],
  /* pump contents / vessel froth / relief flow (2026-11-13) */
  ['the pump is always full of water', WIRING_PATH, WSRC,
   "    pr.v = loopFill(s).cold;", "    pr.v = 0;"],
  ['the pump holds the hot leg\'s steam (disagrees with the cold-leg pipe)', WIRING_PATH, WSRC,
   "    pr.v = loopFill(s).cold;", "    pr.v = loopFill(s).hot;"],
  ['a stopped clock is eased', WIRING_PATH, WSRC,
   "var now = md.running !== true || ", "var now = "],
  ['the vessel is never told what its lower plenum holds', WIRING_PATH, WSRC,
   "lpVoid: t.lower_plenum_void_fraction != null ? t.lower_plenum_void_fraction : null,", "lpVoid: null,"],
  ['the vessel is told the downcomer holds what the core holds', WIRING_PATH, WSRC,
   "dcVoid: t.downcomer_void_fraction,", "dcVoid: voidFrac,"],
  ['the vessel is never told what the hot leg holds', WIRING_PATH, WSRC,
   "        hotVoid: loopFill(s).hot,\n", "        hotVoid: 0,\n"],
  ['the vessel art never draws the froth layer', RVPATH, RVSRC,
   "show(R.froth, frothBot - topY > 0);", "show(R.froth, false);"],
  ['the water stops at the foot of the fuel (the bottom of the vessel cannot drain)', RVPATH, RVSRC,
   "if (k && pool < DRAIN) topY +=", "if (false) topY +="],
  ['the surface drops to the lower plenum in one step', RVPATH, RVSRC,
   "(1 - pool / DRAIN) * (Math.max", "(pool > 0 ? 0 : 1) * (Math.max"],
  ['an empty vessel keeps its water line', RVPATH, RVSRC, "var wet = k ? !dry : pool > 0.005", "var wet = true"],
  ['#947: the froth is drawn over rods published uncovered', RVPATH, RVSRC,
   "R.frothClipRect.setAttribute('y', String(topY));", "R.frothClipRect.setAttribute('y', String(Math.min(topY, 280)));"],
  ['foam over an empty vessel while the published uncovery settles', RVPATH, RVSRC, "body: Math.min(1, (lp + have) / 5)", "body: 1"],
  ['the downcomer empties before the lower plenum has filled (each leg on its own)', RVPATH, RVSRC,
   "var keep = 1 - need / have;", "var keep = 1;"],
  ['a node volume in the drawing drifts from the engine', RVPATH, RVSRC, "VOL = { lp: 49,", "VOL = { lp: 59,"],
  ['the vessel art puts the froth layer on top of the damage art (z-order moved after the rods)', RVPATH, RVSRC,
   "svgKids.push(R.meltGlow = h(", "svgKids.unshift(R.meltGlow = h("],
  ['the quench tank receives with the valve shut (block valve ignored)', WIRING_PATH, WSRC,
   "    return porvDrawnOpen(s) && CS(s).porv_block_open !== false;\n  }",
   "    return porvDrawnOpen(s);\n  }"],
  ['the quench tank reads the lamp, not the disc', WIRING_PATH, WSRC,
   "    return porvDrawnOpen(s) && CS(s).porv_block_open !== false;\n  }",
   "    return porvIndOpen(s) && CS(s).porv_block_open !== false;\n  }"],
  ['the schematic PORV disc (porv) reads the lamp', WIRING_PATH, WSRC,
   "      var open = porvDrawnOpen(s);", "      var open = porvIndOpen(s);"],
  ['the porv comp hard-codes the block valve open (#943)', WIRING_PATH, WSRC,
   "      var blockOpen = CS(s).porv_block_open !== false;   // the same", "      var blockOpen = true;   // the same"],
  ['the relief-line valve (imrppb3kuav) reads the lamp', WIRING_PATH, WSRC,
   "      var pOpen = porvDrawnOpen(s);", "      var pOpen = porvIndOpen(s);"],
  ['the drawn relief line flow (lineFrac) reads the lamp', WIRING_PATH, WSRC,
   "    var porvFlowing = porvDrawnOpen(s) && c.porv_block_open !== false;", "    var porvFlowing = porvIndOpen(s) && c.porv_block_open !== false;"],
  ['the whole drawing goes back to its gauges (cutaway off)', WIRING_PATH, WSRC,
   "function cutaway() { return !(RD.BoardChoice && RD.BoardChoice.classic); }", "function cutaway() { return false; }"],
  /* the pressurizer code safeties (owner 2026-12-11): one mutation per claim of the SAFETY checks */
  ['the SAFETY word ignores the opening count (a lift between two frames never shows)', WIRING_PATH, WSRC,
   "if (_sfN != null && n > _sfN && _sfT != null && t != null) {", "if (false) {"],
  ['a jump is taken for an ordinary update (a fast-forward lights the word for a lift long over)', WIRING_PATH, WSRC,
   "_sfLast = Math.max(_sfLast == null ? -Infinity : _sfLast, normal ? t : _sfT);", "_sfLast = t;"],
  ['every lift is dated to the earlier update (above 200x the word never lights)', WIRING_PATH, WSRC,
   "_sfLast = Math.max(_sfLast == null ? -Infinity : _sfLast, normal ? t : _sfT);", "_sfLast = Math.max(_sfLast == null ? -Infinity : _sfLast, _sfT);"],
  ['a falling count (a load) lights the word', WIRING_PATH, WSRC,
   "if (_sfN != null && n > _sfN && _sfT != null && t != null) {", "if (_sfN != null && n !== _sfN && _sfT != null && t != null) {"],
  ['the hold does not grow with speed (an OPEN lasts one update at 3600x)', WIRING_PATH, WSRC,
   "function safetyHoldS(s) { return Math.max(SAFETY_HOLD_S, 2.5 * snapStepS(s)); }", "function safetyHoldS(s) { return SAFETY_HOLD_S; }"],
  ['the SAFETY word has no hold (a 0.3 s lift strobes the lamp)', WIRING_PATH, WSRC,
   "return _sfLast != null && t != null && t - _sfLast < hold;", "return false;"],
  ['a rewind leaves the SAFETY hold standing', WIRING_PATH, WSRC,
   "if (t != null && _sfT != null && (t < _sfT || t - _sfT > LEG_JUMP_S)) { _sfN = null; _sfLast = null; }", ""],
  ['the plant stops publishing safety_lift_count', SHPATH, SHSRC,
   "    ex.safety_lift_count = e.pz.safetyLifts || 0;", ""],
  ['the safety line never takes the tailpipe phase (grey steam while a solid pressurizer lifts it)', WIRING_PATH, WSRC,
   "    pmSafetyDisch: function (s) { return safetyLifting(s) && pzrSolid(s) ? 'water' : 'steam'; }", "    pmSafetyDisch: function (s) { return 'steam'; }"],
  ['the relief tank ignores the safeties', WIRING_PATH, WSRC,
   "receiving: reliefFlowing(s) || safetyLifting(s),", "receiving: reliefFlowing(s),"],
  ['the safety discharge line never flows', WIRING_PATH, WSRC,
   "      safety:   safetyLifting(s) ? 1 : 0,", "      safety:   0,"],
  ['the quench tank art never shows its receiving treatment', PORVPATH, PORVSRC,
   "var recv = props.receiving === true, contents", "var recv = false, contents"],

  /* RCP cavitation (2026-11-13): one mutation per claim, both directions of the gate */
  ['the RCP never reports cavitation (the plant flag is not read)', WIRING_PATH, WSRC,
   "pr.cavitating = ((s && s.true_state) || {}).rcp_cavitating === true && turning;",
   "pr.cavitating = false;"],
  ['the RCP reports cavitation on a stopped pump (turning gate dropped)', WIRING_PATH, WSRC,
   "pr.cavitating = ((s && s.true_state) || {}).rcp_cavitating === true && turning;",
   "pr.cavitating = ((s && s.true_state) || {}).rcp_cavitating === true;"],
  ['the RCP reports cavitation when the plant is not cavitating (flag ignored)', WIRING_PATH, WSRC,
   "pr.cavitating = ((s && s.true_state) || {}).rcp_cavitating === true && turning;",
   "pr.cavitating = turning;"],
  ['the pump art ignores the cavitating prop (no class, ring or arcs)', PMPATH, PMSRC,
   "var cav = props.cavitating === true && spd > 2 ? (props.shake || 1) : 0;", "var cav = 0;"],
  ['the pump art draws cavitation on a stopped rotor (speed gate dropped)', PMPATH, PMSRC,
   "var cav = props.cavitating === true && spd > 2 ? (props.shake || 1) : 0;", "var cav = props.cavitating === true ? (props.shake || 1) : 0;"],

  /* ============ OWNER PLAYTEST 11/13/14 (2026-11-13): the RCS shows steam, steam is not on the ramp,
   * the SG draws no water when empty. One mutation per claim. ============ */
  ['the hot-leg pipes lose their steam (an RCS pipe never shows any)', WIRING_PATH, WSRC,
   "    pms2ktktnan: 'hot', pms2ktjq4ma: 'hot', pms2kupl3b2: 'hot',",
   ""],
  ['the cold-leg pipes read the HOT-leg void (a cold-leg void never paints)', WIRING_PATH, WSRC,
   "    pms2kovvgnh: 'cold', pms2kozvu94: 'cold', pms2kp1148p: 'cold',",
   "    pms2kovvgnh: 'hot', pms2kozvu94: 'hot', pms2kp1148p: 'hot',"],
  ['the old switch: a leg is all water or all steam', WIRING_PATH, WSRC,
   "return typeof v === 'number' && isFinite(v) ? Math.max(0, Math.min(1, v)) : 0; }",
   "return v > 0.5 ? 1 : 0; }"],
  ['steam settles at any flow', WIRING_PATH, WSRC,
   "function settled(frac) { return Math.max(0, Math.min(1, (0.15 - (frac || 0)) / 0.10)); }",
   "function settled(frac) { return 1; }"],
  ['the steam generator is never told the tube voids', WIRING_PATH, WSRC,
   "hotVoid: loopFill(s).hot, coldVoid: loopFill(s).cold, strat: loopFill(s).strat };",
   "hotVoid: 0, coldVoid: 0 };"],
  ['the highlight map loses the Steam Generator label', WIRING_PATH, WSRC,
   "'Pressurizer': 'pressurizer', 'Steam Generator': 'steamGenerator',\n    /* TWO LABELS",
   "'Pressurizer': 'pressurizer',\n    /* TWO LABELS"],
  ['the U-tube hot side ignores its steam', SGPATH, SGSRC,
   "var hotFl = StdPipe.fluidAt('water', thot, hq),", "var hotFl = StdPipe.fluidAt('water', thot, 0),"],
  ['the U-tube cold side ignores its steam', SGPATH, SGSRC,
   "coldFl = StdPipe.fluidAt('water', tcold, cq)", "coldFl = StdPipe.fluidAt('water', tcold, 0)"],
  ['the reactor outlet flips to grey at 55 %, as it did', RVPATH, RVSRC,
   "env.StdPipe.fluidAt('water', st.thot, st.hotVoid).bore",
   "env.StdPipe.fluidAt(st.hotVoid > 0.55 ? 'steam' : 'water', st.thot, 0).bore"],
  ['the top of the U-tubes takes the hot side\'s steam', SGPATH, SGSRC,
   "(thot + tcold) / 2, (hq + cq) / 2)", "(thot + tcold) / 2, hq)"],
  ['the SG keeps drawing its water at wide 0 (the residual strip)', SGPATH, SGSRC,
   "var dry = level <= DRY_WIDE;",
   "var dry = false;"],
  ['the NR bracket "0" tick sits at the wrong height', SGPATH, SGSRC,
   "brEls.push(h('text', Object.assign({ x: brx + 12, y: brY0 + 6 }, brTxt), '0'));",
   "brEls.push(h('text', Object.assign({ x: brx + 12, y: brY100 + 6 }, brTxt), '0'));"],
  /* THE VESSEL'S CORE DAMAGE (2026-11-12) — one mutation per prop the art is fed */
  ['the vessel is never told the cladding temperature (the rods never glow)', WIRING_PATH, WSRC,
   'cladC: t.clad_temp_c, oxFrac: t.oxidation_frac,', 'oxFrac: t.oxidation_frac,'],
  ['the vessel draws a melt on the DAMAGE latch (a pool the plant is not having)', WIRING_PATH, WSRC,
   "melted: t.melted === true", "melted: t.fuel_damaged === true"],
  ['the vessel\'s text calls melted cladding melted fuel', WIRING_PATH, WSRC, "var say = t.melted ?", "var say = t.melted || t.clad_melted ?"],
  ['the vessel never hears how far the cladding has gone', WIRING_PATH, WSRC, "cladDmg: fin(t.clad_damage_share, null)", "cladDmg: null"],
  ['the vessel never hears the damage latch', WIRING_PATH, WSRC,
   "damaged: t.fuel_damaged === true,", "damaged: false,"],
  /* THE TMI-2 POLISHER (owner ruling 2026-10-10) — one mutation per claim */
  ['the polisher lamp ignores the scripted failure (step 2 lights nothing)', WIRING_PATH, WSRC,
   "if (af[i].id === 'condensate_polisher_trip') return", "if (false) return"],
  ['the polisher lamp drops its colour on the normal path (amber outlives the clear)', WIRING_PATH, WSRC,
   "'IN SERVICE' : 'STANDBY', color: BD_OK };", "'IN SERVICE' : 'STANDBY' };"],
  ['the scripted-only failure becomes a Failures-tab row', KPATH, KSRC,
   "      if (def.scripted_only) continue;\n", ""],
  ['Stop leaves the scripted failure standing (stale FAILED in free play)', IPATH, ISRC,
   "    this._clearScriptedFailures();\n    this.checklist = null;", "    this.checklist = null;"],
  ['a restore keeps a walkthrough-only failure with no walkthrough to own it (orphan FAILED lamp)', SVCPATH, SVCSRC,
   "    if (!this.startScript && this.instructor.releaseOrphanScriptedFailures) this.instructor.releaseOrphanScriptedFailures();\n", ""],
  /* THE WORLD SEAM (#738 quality pass). Without the reset at onMount the message state from the
   * previous plant is compared against the new one, which raised two false "RELEASED BY THE PLANT"
   * messages and a flashing button on a brand-new plant. Reachable from the RESET button. */
  ['the message state survives a plant switch (false "the plant took your block" on a new plant)',
   WIRING_PATH, WSRC,
   '      tbReset();      // a new world',
   '      // a new world'],


  /* ============ #738/#716, the trip-block message. Four mutations, one per claim. ============
   * The feature is a RULE, not a rendering, so every mutation below breaks the rule rather than
   * the class it eventually sets. A check that could only read `bd-unack` off a button would be
   * testing the renderer, which is how #727's row glow shipped with no gate at all. */

  /* THE DISCRIMINATION IS THE WHOLE FEATURE. With `tbSelf` always truthy every plant revoke reads
   * as a release the player made, so nothing ever flashes — the shipped defect exactly, and the
   * one the owner reported as "nothing on the board saying the trip is live". */
  ['the board can no longer tell a plant revoke from the player releasing it (nothing ever flashes)',
   WIRING_PATH, WSRC,
   '        var mine = !!(tbSelf[id] && tbSelf[id].want === false);',
   '        var mine = true;'],

  /* AN ACKNOWLEDGE THAT DESTROYS THE MESSAGE. Plausible, smaller, and wrong: the flash must stop
   * while the row goes on saying the trip is live. This is the difference between an
   * acknowledgement and a dismissal. */
  ['acknowledging DESTROYS the message instead of only stopping the flash',
   WIRING_PATH, WSRC,
   '    __ackTripBlocks: function () { tbAck = tbSeq; },',
   '    __ackTripBlocks: function () { tbAck = tbSeq; tbMsg = {}; },'],

  /* THE SEQUENCE, REPLACED BY A LATCH. `tbAck` as a boolean "the player has looked once" passes
   * every check about the first message and fails the one that matters: a NEW release after an
   * acknowledge must flash again. This is the mutation that would catch a rewrite to a time
   * window, which is the shape the design note warns against. */
  ['the acknowledge becomes a one-shot latch, so a NEW release after it never flashes',
   WIRING_PATH, WSRC,
   '      if (m && m.seq > tbAck) return true;',
   '      if (m && tbAck === 0) return true;'],

  /* THE PLANT END. The board can only tell "you may put this back" from "the interlock has gone"
   * because pwr2_shell publishes `permissive` separately from `can_block`; severing it puts the
   * card back to where #716 found it. Mutated at the PUBLISH, not at the consumer, for the reason
   * every paired publish/consume mutation in this file is separate — a consumer that happened to
   * agree by luck still has to redden. */
  ['the plant stops publishing `permissive` (the card cannot tell "you may re-block" from "you may not")',
   SHPATH, SHSRC,
   'permissive: rp.p10_met === true,',
   ''],


  /* #699, the BOARD end: the ECCS impeller goes back to keying on injection flow alone, which
   * is the shipped defect exactly — a pump drawn stopped through the whole shutdown cooldown. */
  ['the ECCS impeller keys on injection flow only again (stopped through all of Mode 4/5)',
   WIRING_PATH, WSRC,
   '      var rhr = DR(s).rhr_running === true;',
   '      var rhr = false;'],
  /* #699, the PLANT end, and it is the one that matters: the shell stops publishing the
   * DELIVERED flag, so the board has nothing but the alignment button to key on. Distinct from
   * the board mutation above for the reason every paired publish/consume mutation in this file
   * is distinct — a board that agreed with the valve by luck would still have to redden, and
   * the blackout leg is what makes it. */
  ['the plant stops publishing rhr_running (only the alignment button is left to key on)',
   SHPATH, SHSRC,
   '    ex.rhr_running = e.rh ? e.rh.running === true : undefined;',
   '    ex.rhr_running = e.rh ? e.rh.valve_open === true : undefined;'],
  /* RETIRED (#507 wave 7): the tile-presence mutation went blind the day the kernel began
   * MERGING the engine-owned block status — the live pwr2 snapshot always carries
   * pr_low_setpoint now (with its own 35 % setpoint overriding the static row), so deleting
   * the presence skip changes nothing this ride can see. The defect class it guarded — the
   * static table's 25 % painted over the engine's RPS — is carried by verify_board_check's
   * TRIP-35 fixture check, the shell gate's setpoint-dropped mutation, and the merge
   * mutation below. */
  ['the kernel merge is severed (the board reads an RPS with no block surface)', KPATH, KSRC,
   '      if (engTB && engTB.trip_block_status) Object.assign(status, engTB.trip_block_status);',
   ''],
  /* #557: the board goes back to holding the retired plant's AFW full scale as a literal —
   * the exact shipped defect, 213 gpm rendered against 28.8 gpm delivered */
  ['the AFW full scale is a board literal again (7.4x the flow the plant delivers)', WIRING_PATH, WSRC,
   '(CS(s).afw_flow_gpm_full || GPM_AFW)',
   'GPM_AFW'],
  /* #556: the tile's live-arming branch is severed, so it falls back on the retired plant's
   * static table — red edge at 100 for an 87 % scram, red band to 12 % for no scram at all */
  ['the pzr level tile loses its live-arming path (static bands: 100 / 12 / 25)', WIRING_PATH, WSRC,
   ', ims2immon9z: pzrLevelBand };',
   ' };'],
  /* #500, the ENGINE end: the plant stops publishing its live level program, so the tile has
   * nothing to hang the deviation edge on. Distinct from the branch mutation above and from
   * the setpoint mutation below, for the same reason those two are distinct — this one proves
   * the edge is computed from the PLANT'S program and not from a number the board happens to
   * agree with. Falls to the meter bottom, which is the honest failure. */
  ['the plant stops publishing its live level program (the deviation edge has no anchor)',
   SHPATH, SHSRC,
   /* ⚠ the field is killed OUTRIGHT, not gated. A first attempt falsified the ternary's
    * condition — and went BLIND, because the else-branch is the working `PZ.levelProgram`
    * fallback, so "breaking" it just selected the equivalent path. A mutation has to remove
    * the CAPABILITY, not pick between two spellings of it. */
   '      pzr_level_program_pct: (e._pzr && e._pzr.level_program_pct !== undefined)\n                             ? e._pzr.level_program_pct : 100 * PZ.levelProgram(ts.tavg_c),',
   '      pzr_level_program_pct: undefined,'],
  /* #598 item 15, the PLANT end: the two P-11 rows go back to hard-coding `asserted: false`, so
   * the panel cannot tell a harmless release from one that scrams on the spot and offers both
   * with the same single click — the shipped defect exactly. Mutating the SHELL rather than the
   * board proves the warning is computed from what the plant says, not from the board agreeing
   * with itself. */
  ['the plant stops publishing the low-pressure block\'s power limit (#842)',
   SHPATH, SHSRC, 'max_power_pct: root.RD.pwr2.protection.P7.frac * 100', ''],
  ['a release by power is blamed on pressure (#842)',
   WIRING_PATH, WSRC, 'if (r && r.at_power) return', 'if (false) return'],
  ['the P-11 rows hard-code asserted:false again (the panel cannot see a release that scrams)',
   SHPATH, SHSRC,
   '        lo_press: { blocked: loB, asserted: loAsserted,',
   '        lo_press: { blocked: loB, asserted: false,'],
  /* #598 item 15, the BOARD end: the row stops deriving `will_trip`, so the plant is telling the
   * truth and nothing renders it. Distinct from the mutation above for the reason every paired
   * publish/consume mutation in this file is distinct — a board agreeing with a constant by luck
   * still has to redden. */
  ['the row stops deriving will_trip (the plant warns and the panel does not listen)',
   WIRING_PATH, WSRC,
   'var willTrip = blocked && ts.asserted === true;',
   'var willTrip = false;'],
  /* #598 item 11: the level tile's NORMAL band reverts to the authored flat 40-70, a full-power
   * band on every mode. Distinct from the two program mutations around it — those kill the
   * ANCHOR, this one keeps the program published and stops the band using it, which is exactly
   * the shipped shape. The Mode 5 check is what must catch it: at full power the program sits
   * inside 40-70 and the centring check alone would still pass. */
  ['the level tile\'s normal band reverts to the authored flat 40-70 (a full-power band on every mode)',
   WIRING_PATH, WSRC,
   '    if (prog != null && isFinite(prog)) {\n      out.normLo = qz(prog - 5);\n      out.normHi = qz(prog + 5);\n    }',
   ''],
  /* #576c: the plant stops publishing its pressure control band, so the primary-pressure tile
   * falls back on the RETIRED engine's -30/+50 psi against PWR2's sourced -25/+25 — the exact
   * shipped defect, and invisible to a source read because the fallback IS the old code. */
  ['the plant stops publishing its pressure control band (the tile reverts to -30/+50 psi)',
   SHPATH, SHSRC,
   '      pressure_band_psi: [PZ.CONTROL.backup_on_psi, PZ.CONTROL.spray_start_psi],',
   '      pressure_band_psi: undefined,'],
  ['the plant stops publishing its trip lines (the tiles draw no red, #916)',
   SHPATH, SHSRC, '      trip_setpoints: tripSetpoints,', ''],
  ['the board reads trip lines whether or not they are armed (#556)', WIRING_PATH, WSRC,
   '      if (!r.armed) return;\n', ''],
  ['the SG level tile goes back to a typed 85 % alarm (#916)', WIRING_PATH, WSRC,
   "alarmHi: 'sg_level_high' }", 'alarmHi: 85 }'],
  ['the saturation readouts go back to the private fit (#917)', WIRING_PATH, WSRC,
   'var W = RD.pwr2.water; return W.T_sat(Math.max(W.LIMITS.P_MIN, pMPa || 0)); }', 'return pMPa > 0 ? 180 * Math.pow(pMPa, 0.245) : 15; }'],
  /* #516 item 11: the plant stops publishing its charging ceiling, so the setpoint box falls
   * back on the RETIRED engine's 60 gpm against PWR2's 26.31 (#679; was 30.14) — the exact
   * shipped defect, and
   * invisible to a source read for the same reason #576c was: the fallback IS the old code. */
  ['the plant stops publishing its charging ceiling (the box reverts to 60 gpm)',
   SHPATH, SHSRC,
   '      charging_max_gpm: RD.cvcs.CVCS.charging_max_gpm(),',
   '      charging_max_gpm: undefined,'],
  /* #516 item 1: the SG feed setpoint box goes back to reading the DELIVERED feed fraction —
   * the shipped defect exactly. Not a severed publication but a swapped READ, because that is
   * the shape the defect had: `feed_demand_pct` can be published perfectly and the box still
   * ignore it. Falls to the old channel, which is the working fallback, so a source read sees
   * nothing wrong — the arrows just stop walking. */
  ['the SG feed box reads DELIVERED flow again (the arrows stop walking)', WIRING_PATH, WSRC,
   "var d = c.feed_asked_pct != null ? c.feed_asked_pct : c.feed_demand_pct; return ((d != null && isFinite(d)) ? d : (c.feed_pump_speed_pct || 0)) * GPM_FEED_PER_PCT;",
   'return (c.feed_pump_speed_pct || 0) * GPM_FEED_PER_PCT;'],
  /* #516 item 6: the vessel goes back to reading the RCS-wide mass fraction, so its water level
   * is a mass number and stops tracking uncovery — the shipped defect. */
  ['the vessel reads the RCS mass fraction again (its level stops tracking uncovery)',
   WIRING_PATH, WSRC,
   '          if (unc == null) return fin(t.core_inventory_pct, 100);',
   '          return fin(t.core_inventory_pct, 100);'],
  /* #516 item 7: the primary runs go back to declaring liquid water unconditionally, so a
   * voided loop draws as coolant — the shipped defect. Not a severed publication but a swapped
   * READ, the #516-item-1 shape: the void can be published perfectly and the pipe ignore it. */
  ['a jump is drawn in one paint (a flash at high time warp)', WIRING_PATH, WSRC,
   "_fill.ease = window.StdPipe && window.StdPipe.easer ? window.StdPipe.easer() : ", "_fill.ease = "],
  /* #561: the plant stops handing its own delta-T equation to the reused instrument layer, so
   * the gauge falls back on the retired plant's fitted DNB surface — the shipped defect */
  ['the plant stops publishing its delta-T setpoint form (the gauge reverts to the DNB surface)',
   SHPATH, SHSRC,
   '    ex.otdt_form = otdtForm();',
   '    ex.otdt_form = null; void otdtForm();'],
  /* RE-ANCHORED at #512 (the guard moved into eccsStop/afwUnlatch): the payload misread
   * hits every stop's `on` line at once — same defect class, same red (the round trip) */
  ['the stop payload is misread again (STOP starts the pump)', SHPATH, SHSRC,
   "    var on = (c.active !== undefined ? c.active : c.running) !== false;",
   "    var on = c.running !== false;"],
  /* #509 item 1/5 root: the kernel never learns an ENGINE-owned automatic trip */
  ['the scram mirror is severed (an automatic trip never reaches rps_state)', KPATH, KSRC,
   '      var engScram = this.lastInstruments.rps_scrammed === true;',
   '      var engScram = false;'],
  /* #509 item 1: the reset is judged against the PREVIOUS step\'s snapshot */
  ['the reset snapshot patch is severed (a good reset reports "rods not inserted")', SHPATH, SHSRC,
   "      if (a === 'reset_rps' && this._ts) this._ts.scrammed = this.eng.pt.reactor_trip === true;",
   ''],
  /* #509 item 6: the mapper reads a key nothing sends; its fallback is always-truthy */
  ['set_afw_block reads c.blocked again (every click shuts the valve)', SHPATH, SHSRC,
   "      EN.command(e, 'afw_block', (c && c.open !== undefined ? c.open : c) === false);",
   "      EN.command(e, 'afw_block', (c && c.blocked !== undefined ? c.blocked : c) !== false);"],
  /* #512: the reset time-delay relay deleted — ECCS securable at t=0 of a valid SI (the
   * un-resisted defeat); the in-window refusal check must red */
  ['the reset time-delay relay is deleted (delay 0 — securable at actuation)', PTPATH, PTSRC,
   '    delay_s: 60,',
   '    delay_s: 0,'],
  /* NO timer-accrual mutation, and the absence is deliberate: this harness re-evals a
   * module into RD, but pwr2_engine CAPTURES the protection module at ITS load (PT = ...),
   * so a stepProtection mutation never reaches the running plant — measured BLIND here.
   * The timer wire is defended by the relay-met check itself, whose fixture only turns
   * green after REAL si_t accrual (a zeroed timer reds the CLEAN run). The delay-0
   * mutation above works because the SHELL reads RESET.delay_s through a live lookup. */
  /* #512: the one-click unlatch severed — the securing click stops but never resets, so
   * the level-held latch restarts the pump one tick later */
  ['the securing click stops resetting (stop accepted, pump re-asserted next tick)', SHPATH, SHSRC,
   "      EN.command(e, 'reset_si', true);   /* permissive met: reset + secure, one click */",
   '']
,
  /* #591 item 1, the BOARD end: the box goes back to the retired config's 35-85 degF band.
   * Deliberately NOT a severed publication — the box stays live and the sink still moves, so
   * every other check here is happy; what is lost is the ten degrees containing the C-9
   * removal point, which is exactly how a fix to the refusal alone would have shipped. */
  ['the CW box takes the retired 35-85 degF band (the turbine trip falls outside it)',
   WIRING_PATH, WSRC,
   "    var r = CS(s || {}).cw_inlet_range_c;",
   '    var r = null; if (0) r = CS(s || {}).cw_inlet_range_c;'],
  /* #591 item 1, the DARKENING end: the board reverts to the #567 capability flag, which the
   * shell no longer publishes — so `=== true` is false and the box would stay live. It must
   * therefore be mutated to the shape that DOES darken it, or the mutation proves nothing. */
  ['the CW box is darkened again (the control the owner found inert)', WIRING_PATH, WSRC,
   "      if (item.id === 'ims3v42jghn') return CS(s).cw_inlet_temp_c === undefined;",
   "      if (item.id === 'ims3v42jghn') return true;"],
  /* #564 item 1: the spray box reads DELIVERED flow again. A swapped READ, not a severed
   * publication — the same shape as the SG feed mutation above, and the reason the defect was
   * invisible to a source scan: the fallback IS the old code. */
  ['the PZR spray box reads DELIVERED flow again (the demand is erased from the player)',
   WIRING_PATH, WSRC,
   "    var d = CS(s).spray_demand_pct;\n    return (d != null && isFinite(d)) ? d : CS(s).spray_valve_pct;",
   '    return CS(s).spray_valve_pct;'],
  /* #564 item 2: presence stops gating the rows, so the three the plant does not publish go
   * live again — the shipped defect, three BLOCK buttons that could only throw. */
  ['the trip rows stop asking whether the plant carries them (three inert BLOCKs return)',
   WIRING_PATH, WSRC,
   "    return Object.prototype.hasOwnProperty.call(st, id);",
   '    return true;'],
  /* #578: the delta-T tile goes back to DERIVING the stop from the margin, so both flux rod
   * stops and the runback are invisible again — the shipped state. */
  ['the delta-T tile derives the rod stop from the margin again (the flux stops go dark)',
   WIRING_PATH, WSRC,
   "    var held = t.rod_stop === true || t.runback_active === true;",
   '    var held = false;'],
  /* #624 / #619 item 24: the four lineup lamps go back to reading the operator's SELECTION —
   * the shipped state exactly, and one a source read cannot see, because every `active`
   * function is individually correct about the pair it names. Only the isolate is missing. */
  ['the orifice lamps read the SELECTION again (a lineup lamp over two shut valves)',
   WIRING_PATH, WSRC,
   /* ALL FOUR at once, because that is the shipped state and because reverting one is not
    * enough to be seen: with only CLOSED reverted the standing selection is A, so CLOSED stays
    * dark for the right reason by accident and the check passes on a mutated board. Measured —
    * that first attempt came back BLIND. The `warn` goes with them; it did not exist either. */
   /* re-anchored 2026-12-22: SHUT has no warn of its own any more, it is lit (white) while the cut stands */
   "    imrmtin8wm3: { press: function () { cmd({ action: 'set_letdown', open: false }); },\n" +
   "                   /* also when the low-level cut shut it: SHUT is where the valves are, and white says that is right (BUTTON_FIT);\n" +
   "                    * the card's word says ISOLATED */\n" +
   "                   active: function (s) { return ltdnIsolated(s) || CS(s).letdown_open === false; } },\n" +
   "    imrmtimyxef: { press: function () { cmd({ action: 'set_letdown', open: true }); }, active: function (s) { return !ltdnIsolated(s) && CS(s).letdown_open === true; } },",
   "    imrmtin8wm3: { press: function () { cmd({ action: 'set_letdown', open: false }); }, active: function (s) { return CS(s).letdown_open === false; } },\n" +
   "    imrmtimyxef: { press: function () { cmd({ action: 'set_letdown', open: true }); }, active: function (s) { return CS(s).letdown_open === true; } },"],
  /* the WORD, mutated separately from the LAMPS, for the reason every paired mutation in this
   * file is separate: the lamps can go dark correctly and leave the player with no way to know
   * WHY, which is the state the PZR LTDN ISOL annunciator alone already produced. */
  ['the plant stops publishing steam_dump_ramping (the word reads STM PRESS through a whole walk)',
   SHPATH, SHSRC,
   "      steam_dump_ramping: dumpMode(e) === 'pressure' && !!e.dc &&",
   "      steam_dump_ramping: false && !!e.dc &&"],
  ['the dump status word ignores the walk (RAMPING never drawn)', WIRING_PATH, WSRC,
   "return CS(s).steam_dump_ramping && dumpOpen ? 'RAMPING' : 'STM PRESS';",
   "return 'STM PRESS';"],
  ['the dump status word says RAMPING over a shut dump again (2026-12-16)', WIRING_PATH, WSRC,
   "return CS(s).steam_dump_ramping && dumpOpen ? 'RAMPING' : 'STM PRESS';",
   "return CS(s).steam_dump_ramping ? 'RAMPING' : 'STM PRESS';"],
  ['the ramping flag never clears (RAMPING stays up after the walk arrives)', SHPATH, SHSRC,
   "          ? e.dcDrivers.pressure_setpoint_mpa : e.dc.pressure_target_mpa) > 1e-6,",
   "          ? e.dcDrivers.pressure_setpoint_mpa : e.dc.pressure_target_mpa) > -1,"],
  /* 2026-12-09 owner rulings: dark DUMP SETPOINT in TAVG, steam dump + ADV MANUAL */
  ['the DUMP SETPOINT box stays live in TAVG mode (the control that silently does nothing)', WIRING_PATH, WSRC,
   "      if (item.id === 'ims31tq7mgc') return CS(s).steam_dump_mode === 'tavg';",
   "      if (item.id === 'ims31tq7mgc') return false;"],
  ['the dark DUMP SETPOINT box loses its hover note', WIRING_PATH, WSRC,
   "        if (m === 'tavg') return DUMP_SP_TAVG_NOTE;", "        if (m === 'tavg') return null;"],
  ['the pressure-mode hover stops saying the walk', WIRING_PATH, WSRC,
   "never in one jump; the status reads RAMPING until it gets there.", "never in one jump."],
  ['the shell never selects the manual dump mode (MAN is a dead button again)', SHPATH, SHSRC,
   "        EN.command(e, 'dump_mode', 'manual');\n        return;", "        return;"],
  ['the DUMP SETPOINT box never becomes a position (it stays a psi setpoint in MAN)', WIRING_PATH, WSRC,
   "    if (item.id === 'ims31tq7mgc') return c.steam_dump_mode === 'manual';",
   "    if (item.id === 'ims31tq7mgc') return false;"],
  ['AUTO/CLOSED stop zeroing the manual dump demand (a stale position waits in MAN)', SHPATH, SHSRC,
   "        EN.command(e, 'dump_manual_frac', 0);\n      }", "      }"],
  ['the dump status word stops saying P-12 holds it shut (#893)', WIRING_PATH, WSRC,
   "      if (CS(s).steam_dump_p12) return { text: 'LO TAVG', color: BD_WARN };   // P-12 is holding it shut (#893)\n", ""],
  ['the shell stops publishing P-12 (#893)', SHPATH, SHSRC, '!!(e._dcr && e._dcr.p12)', 'false'],
  ['the dump status word never says the loss-of-load arm stands (#881)', WIRING_PATH, WSRC,
   "CS(s).steam_dump_c7 === true ? 'ARMED' : 'TAVG';", "'TAVG';"],
  ['the readouts ignore the plant mode again (#923)', WIRING_PATH, WSRC,
   "    return m != null && m >= 4;", "    return false;"],
  ['the PORV button reads the true disc, not the indication', WIRING_PATH, WSRC,
   "porv: function (s) { return porvIndOpen(s); },", "porv: function (s) { return !!s.true_state.porv_open; },"],
  ['the atmospheric dump shows steam with none behind it', WIRING_PATH, WSRC,
   "return (i.adv_valve || 0) > 2 && hyst('advSteam', i.steam_pressure, 0.108, 0.104);", "return (i.adv_valve || 0) > 2;"],
  ['the armed MSIV button does not say CONFIRM?', WIRING_PATH, WSRC,
   "id === 'bdVlvMsiv' && msivArmed(s) ? 'CONFIRM?' :", ""],
  ['the MSIV closes on the first click again (#924)', WIRING_PATH, WSRC,
   "else armMsivClose();", "else fireMsivClose();"],
  ['the plant stops publishing the loss-of-load arm (#881)', SHPATH, SHSRC,
   "      steam_dump_c7: ts.dump_c7 === true,", "      steam_dump_c7: false,"],
  ['AUTO no longer resets the loss-of-load arm (#881)', SHPATH, SHSRC,
   "      if (c.mode === 'auto') EN.command(e, 'dump_c7_reset');", "        "],
  ['the dump status word stops saying C-9 holds it shut (MAN and AUTO)', WIRING_PATH, WSRC,
   "        if (CS(s).steam_dump_c9 === false) return { text: CS(s).steam_dump_c9_cause === 'circ_water' ? 'NO CIRC WTR' : 'NO VACUUM', color: BD_WARN };\n", ""],
  ['the manual-dump word stops naming WHICH C-9 term blocks (NO VACUUM beside a good gauge, #874)', WIRING_PATH, WSRC,
   "text: CS(s).steam_dump_c9_cause === 'circ_water' ? 'NO CIRC WTR' : 'NO VACUUM'", "text: 'NO VACUUM'"],
  ['the C-9 word is MANUAL-only again (AUTO reads STM PRESS with the condenser lost)', WIRING_PATH, WSRC,
   "if (m !== undefined && m !== 'off') {", "if (m === 'manual') {"],
  ['the ADV CLOSE lamp reads "not auto and under 50 %" again (lit by a manual 30 %)', WIRING_PATH, WSRC,
   "return m !== undefined ? m === 'closed' : (!CS(s).adv_auto && (CS(s).adv_pct || 0) <= 50); } },",
   "return !CS(s).adv_auto && (CS(s).adv_pct || 0) <= 50; } },"],
  ['main feed reads HOLDING while AUTO is still bringing the level up (#810)', WIRING_PATH, WSRC,
   "Math.abs(sp - to) > 0.5", "false"],
  ['main feed\'s word reads the engine module, which the page has not got (#810)', WIRING_PATH, WSRC,
   "to = cs.feed_level_program_pct;", "to = RD.feedwater.FW.program_pct;"],
  ['main feed reads TO 65 % only on the way up (#810)', WIRING_PATH, WSRC,
   "Math.abs(sp - to) > 0.5", "to - sp > 0.5"],
  ['AFW HOLDING stops asking whether the level hold is engaged (critic round 1)', WIRING_PATH, WSRC,
   "      if (IN(s).afw_pump_running && lvl && lvl.engaged && CS(s).afw_throttle_pct !== undefined &&",
   "      if (IN(s).afw_pump_running && CS(s).afw_throttle_pct !== undefined &&"],
  ['the MAN stations stay live on a plant with no mode (the retired-engine hidden CLOSE)', WIRING_PATH, WSRC,
   "      if (item.id === 'imrppquqg16') return CS(s).steam_dump_mode === undefined;\n      if (item.id === 'bdAdvMan') return CS(s).adv_mode === undefined;\n", ""],
  ['the checklist CLOSE-lit parameter goes back to "not auto" (MAN ticks "CLOSE lit")', IPATH, ISRC,
   "      return typeof m === 'string' ? (m === 'off' ? 1 : 0) : undefined;",
   "      return typeof m === 'string' ? (m !== 'tavg' && m !== 'pressure' ? 1 : 0) : undefined;"],
  ['the ADV MAN press latches no selection (the box stays a dark setpoint)', SHPATH, SHSRC,
   "e._advMode = 'manual';", "e._advMode = null;"],
  ['the seal-injection readout reads the charging DEMAND again (0 gpm on a plant taking 5)',
   WIRING_PATH, WSRC,
   "    var f = IN(s).seal_injection_flow;", "    var f = CS(s).charging_flow_normalized;"],
  ['the letdown commands stop refusing under the 17 % cut (accepted, silently does nothing)',
   SHPATH, SHSRC,
   "    if (!opening || !e.pz || e.pz.lowLevelCut !== true) return;", "    return;"],
  /* #904 — the boron word and the startup rate */
  ['the boron word is never amber while diluting shut down (#904)', WIRING_PATH, WSRC,
   "    if (diluting && reactorShutDown(s)) return BD_WARN;\n", ""],
  ['the boron word never goes red under HI FLUX AT SHUTDOWN (#904)', WIRING_PATH, WSRC,
   "    if (diluting && alarmIn(s, 'hi_flux_shutdown')) return NIS_TRIP_COLOR;\n", ""],
  ['the boron word never flashes (#904)', WIRING_PATH, WSRC,
   "      if (item.id === 'ims3wy5oym4') return boronHfasFlash(s) ? 'bd-val-hfas' : null;   /* #904 */\n", ""],
  ['the boron word flashes after the dose stops (#904)', WIRING_PATH, WSRC,
   "    return (CS(s).boron_adjust || 0) < 0 && alarmIn(s, 'hi_flux_shutdown');", "    return alarmIn(s, 'hi_flux_shutdown');"],
  ['the startup rate is never amber shut down (#904)', WIRING_PATH, WSRC,
   "                : (v > SUR_SHUTDOWN_POSITIVE_DPM && reactorShutDown(s)) ? BD_WARN   /* #904 */\n", ""],
  ['"shut down" forgets the control bank (#904)', WIRING_PATH, WSRC,
   "    return i.sr_energized === true && i.control_bank_in === true;", "    return i.sr_energized === true;"],
  ['the startup-rate amber sits on zero, inside the noise (#904)', WIRING_PATH, WSRC,
   "  var SUR_SHUTDOWN_POSITIVE_DPM = 0.05;", "  var SUR_SHUTDOWN_POSITIVE_DPM = 0;"],
  ['the status word stops reading the isolate (dark lamps with nothing saying why)',
   WIRING_PATH, WSRC,
   "    if (ltdnIsolated(s)) return { text: 'ISOLATED', color: BD_WARN };",
   ''],
  ['the relief and safety valve inlets are always steam (critic M1, 2026-12-22)', WIRING_PATH, WSRC,
   "p.contents = PIPE_PHASE[inPipe](s);", "p.contents = 'steam';"],
  ['the relief and safety valve outlets are always steam (critic M1, 2026-12-22)', WIRING_PATH, WSRC,
   "p.outContents = PIPE_PHASE[outPipe](s);", "p.outContents = 'steam';"],
  ['the coolant pump bubbles are not held between onset and 3 % (critic LOW 1, 2026-12-22)', WIRING_PATH, WSRC,
   "|| (rcpBub && cf >= 0.03) ? 1 : 0;", "? 1 : 0;"],
  ['the condensate pump bubbles start at 7 % hotwell instead of 5 % (critic LOW 1, 2026-12-22)', WIRING_PATH, WSRC,
   "under(5, 1) ? 1 : 0;", "under(7, 1) ? 1 : 0;"],
  ['the shutdown bank latch lets go at 99.9 %, step 626 (layman pass S-1, 2026-12-22)', WIRING_PATH, WSRC,
   "pct >= 100 - 1e-6", "pct >= 99.9"],
  ['the board smoothing never speeds up when the reading moves (2026-12-22)', WIRING_PATH, WSRC,
   "DAMP_GAP_GAIN = 4;", "DAMP_GAP_GAIN = 0;"],
  ['the board smoothing has no heavy damping when steady (critic round 1, 2026-12-22)', WIRING_PATH, WSRC,
   "DAMP_STEADY = 2.5", "DAMP_STEADY = 1"],
  ['INJ FLOW scales by the retired plant\'s 324 gpm again (2026-12-27)', WIRING_PATH, WSRC,
   "_ECCS2 ? _ECCS2.ratedGpm()", "false ? 0"],
  ['an injection called for with no power reads ARMED (2026-12-27)', TSPATH, TSSRC,
   "      else if (due && ec.powered === false) mode = 'no power';\n", "", [ENGSRC, SHSRC]],
  ['the board smoothing reads noise as movement above 1x (critic round 1, 2026-12-22)', WIRING_PATH, WSRC,
   "DAMP_GAP_NOISE = 2.75", "DAMP_GAP_NOISE = 0"],
  ['the drawn figures are renewed in every broadcast (owner, 2026-12-26)', WIRING_PATH, WSRC, "HOLD_S = 2,", "HOLD_S = 0,"],
  ['a held figure is never let go when the plant moves', WIRING_PATH, WSRC,
   "if (due || Math.abs(_dampZ(k, g, b)) > 1 || Math.abs(prev - _damp.held[k]) > HOLD_SIGMA * sig) _damp", "if (due) _damp"],
  ['ΔREF reads its own instrument beside a smoothed Coolant temp', WIRING_PATH, WSRC, "raw.tavg_tref_dev + (out.tavg - raw.tavg)", "raw.tavg_tref_dev"],
  ['the heater buttons and box read the power drawn, not what was asked (#576)', WIRING_PATH, WSRC,
   "    var d = CS(s).heater_ask_pct;\n    return (d != null && isFinite(d)) ? d : CS(s).heater_power_pct;", '    return CS(s).heater_power_pct;'],
  ['the graded OFF lamp reads the power drawn (#576)', IPATH, ISRC,
   'cs.heater_ask_pct !== undefined ? cs.heater_ask_pct : cs.heater_power_pct', 'cs.heater_power_pct'],
  ['the Simplified start lineup sends the power drawn (#576)', SBPATH, SBSRC,
   'fin(c.heater_ask_pct) ? c.heater_ask_pct : fin(c.heater_power_pct)', 'fin(c.heater_power_pct)'],
  ['the seal-injection readout stays in gpm with SI units', WIRING_PATH, WSRC,
   "{ text: fmtNum(F.to(g), F.d), unit: F.u, color: g > 0.5 ? BD_OK : BD_WARN }", "{ text: g.toFixed(0), unit: 'gpm', color: g > 0.5 ? BD_OK : BD_WARN }"],
  ['the generator\'s pipes creep on the cooldown system alone (#876)', WIRING_PATH, WSRC,
   "primary:  (i.rcs_flow || 0) / 100,", "primary:  ((i.rcs_flow || 0) + round) / 100,"],
  ['the reactor stands still on the cooldown system alone (#876)', WIRING_PATH, WSRC,
   "core:     ((i.rcs_flow || 0) + round) / 100,", "core:     (i.rcs_flow || 0) / 100,"]
];
/* ---- THE CLEAN-RUN GUARD (#644) -------------------------------------------------------------
 * REFUSE TO SCORE on a red clean run. The replay below counts ABSOLUTE reds in the mutant, so an
 * already-red check is red in every mutant too and EVERY mutation reads as caught — the coverage
 * instrument reporting full coverage exactly when the runner is not green. This runner keeps
 * COUNTERS rather than a record for its clean pass, so the guard gets the count and the banner
 * names no checks; the FAIL lines are already on screen above it. Rationale, the measured case
 * and the refuse-vs-subtract ruling: mut_flags.requireCleanRun's header. */
MUT.requireCleanRun(nFail, '  run_pwr2_board' + (BPART && !BALL ? ['', '_b', '_c', '_d'][BPART] : '') + ': ' + nPass + ' passed, ' + nFail +
  ' failed  (' + (nPass + nFail) + ' checks)');
var MUT_MID = 30, MUT_SPLIT = 70, MUT_LATE = 114;   // part A replays [0, 30), part C [30, 70), part B [70, 114), part D [114, end)
var MUTS_ALL = MUTS.length;
var MUT_LO = BALL ? 0 : [0, MUT_SPLIT, MUT_MID, MUT_LATE][BPART], MUT_HI = BALL ? MUTS_ALL : [MUT_MID, MUT_LATE, MUT_SPLIT, MUTS_ALL][BPART];
MUTS = MUTS.slice(MUT_LO, MUT_HI);
if (MUT_SPLIT <= 0 || MUT_LATE >= MUTS_ALL || MUTS.length === 0) throw new Error('run_pwr2_board: the mutation split leaves a part empty');

/* Counted, not written down: the number went stale the first time a mutation was added. */
console.log('\ninjection self-test (' + MUTS.length + ' mutations):');
var blind = 0;
MUTS.forEach(function (m) {
  var mutated = m[2].replace(m[3], m[4]);
  if (mutated === m[2]) { console.log('  ANCHOR MISS ' + m[0]); blind++; return; }
  (0, eval)(mutated);                             /* re-evals the module, reassigning its RD entry */
  if (m[5]) m[5].forEach(function (src) { (0, eval)(src); });   /* dependants that captured the module at load */
  var rec = runSuite([]);
  var reds = rec.filter(function (r) { return !r.ok; }).length;
  if (reds === 0) { console.log('  BLIND TO  ' + m[0]); blind++; }
  else console.log('  caught    ' + m[0].padEnd(70) + reds + ' checks red');
  /* restore the real module before the next mutation */
  (0, eval)(m[2]);
  if (m[5]) m[5].forEach(function (src) { (0, eval)(src); });
});

console.log('\n' + '='.repeat(70));
console.log('  injection self-test: ' + (MUTS.length - blind) + '/' + MUTS.length + ' mutations caught' +
  (blind ? '  ** ' + blind + ' BLIND SPOTS -- GATE FAILS **' : ', no blind spots'));
console.log(BPART && !BALL
  ? '  run_pwr2_board_' + 'bcd'[BPART - 1] + ': ' + (MUTS.length - blind) + '/' + MUTS.length + ' mutations caught, rows ' + MUT_LO + ' to ' + (MUT_HI - 1) + ' of ' + MUTS_ALL + ' (the counted clean pass is part A)'
  : '  run_pwr2_board: ' + nPass + ' passed, ' + nFail + ' failed  (' + (nPass + nFail) + ' checks)');
console.log('='.repeat(70) + '\n');
process.exit(nFail > 0 || blind > 0 ? 1 : 0);
