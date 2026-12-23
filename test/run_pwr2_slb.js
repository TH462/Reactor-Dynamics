/* run_pwr2_slb.js — THE STEAM LINE BREAK (owner ruling, 2026-12-14: "We should add a steam line
 * break failure.").
 *
 * Two catalog ids, one engine lever (`steam_break {area_m2, inside}`, pwr2_engine steamBreakKgs):
 *   steam_line_break           location (ii): downstream of the MSIV, outside containment
 *   steam_line_break_upstream  location (i):  inside containment, upstream of the MSIV
 * The teaching point is the contrast: shutting the MSIV ends (ii) and cannot touch (i).
 *
 * Engine + shell layer (PWR2Engine.applyCommand), stepped at 0.02 s. The full-stack measurement
 * table lives in Diagnostic/TUNING_LOG.md 2026-12-14-develop-p (probe inbox/slb_probe.js).
 *
 * Every check is held by at least one MUTATION below, run in a child process; a mutation the
 * checks cannot see fails the gate ("BLIND TO").
 *
 *   node test/run_pwr2_slb.js
 */
'use strict';
var fs = require('fs'), path = require('path'), cp = require('child_process');
var MUT = require('./mut_flags.js');
var ROOT = path.join(__dirname, '..');

var FILES = [
  'engines/load_mode.js', 'engines/pwr/pwr_config.js', 'layers/control/control_kernel.js',
  'layers/control/pwr_control.js', 'engines/pwr/pwr_instruments.js'
].concat(['water', 'vtable', 'geometry', 'core', 'loop', 'kinetics', 'fuel', 'reactor', 'sources',
  'sg', 'turbine', 'relief', 'condenser', 'cvcs', 'eccs', 'afw', 'damage', 'protection',
  'pressurizer', 'dumpctl', 'break', 'containment', 'rhr', 'true_state', 'instruments',
  'feedwater', 'engine', 'shell'].map(function (f) { return 'engines/pwr2/pwr2_' + f + '.js'; }));

var MUTATIONS = [
  ['location (ii) ignores the MSIV', 'engines/pwr2/pwr2_engine.js',
   'return b.inside ? mdot : mdot * eng.msiv.pos;', 'return mdot;'],
  ['location (i) stopped by the MSIV too', 'engines/pwr2/pwr2_engine.js',
   'return b.inside ? mdot : mdot * eng.msiv.pos;', 'return mdot * eng.msiv.pos;'],
  ['steam-flow isolation never reaches the MSIV (coincidence removed)', 'engines/pwr2/pwr2_engine.js',
   'if (ptr.msli_ctmt || ptr.msli_steam_flow) eng.msiv.open = false;',
   'if (ptr.msli_ctmt) eng.msiv.open = false;'],
  ['the MSIV records no close cause (2026-12-16)', 'engines/pwr2/pwr2_engine.js',
   "      eng.msiv.cause = ptr.msli_steam_flow ? 'msli_steam_flow' : 'msli_ctmt';", '      ;'],
  ['an isolation signal renames a valve the operator shut (not first out)', 'engines/pwr2/pwr2_engine.js',
   '(ptr.msli_ctmt || ptr.msli_steam_flow) && (eng.msiv.open || !eng.msiv.cause))',
   "(ptr.msli_ctmt || ptr.msli_steam_flow) && (eng.msiv.open || !eng.msiv.cause || eng.msiv.cause === 'operator'))"],
  ['the venturi does not see the break', 'engines/pwr2/pwr2_true_state.js',
   '(tb.steam_kgs + rl.total_kgs + (ctx.steam_break_kgs || 0))', '(tb.steam_kgs + rl.total_kgs)'],
  ['high-high row reads the turbine channel again', 'engines/pwr2/pwr2_engine.js',
   'steam_flow_frac: rd.sg_steam_flow !== undefined ? rd.sg_steam_flow',
   'steam_flow_frac: rd.steam_flow !== undefined ? rd.steam_flow'],
  ['the break carries no mass out of the generator', 'engines/pwr2/pwr2_engine.js',
   'var out = steam + rr.total_kgs + slbDemand;', 'var out = steam + rr.total_kgs;'],
  ['location (i) never reaches containment', 'engines/pwr2/pwr2_engine.js',
   'var mSlb = eng.slb && eng.slb.inside && eng._slbKgs > 0', 'var mSlb = false && eng._slbKgs > 0'],
  ['flow independent of steam pressure', 'engines/pwr2/pwr2_engine.js',
   'var mdot = b.area_m2 * Math.sqrt(Math.max(0, G2));', 'var mdot = b.area_m2 * 8000;'],
  ['the inside break discharges water, not steam, into containment', 'engines/pwr2/pwr2_engine.js',
   'var hSlb = mSlb > 0 ? W.h_g(sr.P_sec) : 0;', 'var hSlb = mSlb > 0 ? W.h_f(sr.P_sec) : 0;'],
  ['severity ignored', 'engines/pwr2/pwr2_shell.js',
   'area_m2: Math.max(1e-5, sevB * SLB_FULL_M2)', 'area_m2: 0.3 * SLB_FULL_M2'],
  ['clear does nothing', 'engines/pwr2/pwr2_shell.js',
   "          EN.command(e, 'steam_break', false);", '          ;'],
  ['detector never lists it', 'engines/pwr2/pwr2_shell.js',
   "if (eng.slb) out.push(eng.slb.inside ? 'steam_line_break_upstream' : 'steam_line_break');", ''],
  ['save drops the break', 'engines/pwr2/pwr2_shell.js',
   'slb: e.slb || null, _slbKgs', 'slb: null, _slbKgs'],
  ['second location silently replaces the first', 'engines/pwr2/pwr2_shell.js',
   'if (e.slb && e.slb.inside !== inside) {', 'if (false) {'],
  ['the last steam merges into a pool too cold to carry it (2026-12-23)', 'engines/pwr2/pwr2_pressurizer.js',
   ' && V_lost <= STRATIFY.v_merge_lost_frac * V) {', ') {'],
  ['a pool of dry steam loses its superheat when it flashes (2026-12-23)', 'engines/pwr2/pwr2_pressurizer.js',
   'if (pz.m_sat > 0 && pz.h_sat >= hg) {', 'if (false) {']
];

var argv = process.argv.slice(2);
var MUTANT = null;
argv.forEach(function (a) { if (a.indexOf('--mutant=') === 0) MUTANT = +a.slice(9); });
var QUIET = MUTANT !== null;

function load() {
  FILES.forEach(function (f) {
    var src = fs.readFileSync(path.join(ROOT, f), 'utf8');
    if (MUTANT !== null && MUTATIONS[MUTANT][1] === f) {
      var m = MUTATIONS[MUTANT];
      if (src.indexOf(m[2]) === -1) throw new Error('mutation anchor not found: ' + m[0]);
      src = src.split(m[2]).join(m[3]);
    }
    (0, eval)(src);
  });
  return globalThis.RD;
}

var rec = [];
function ck(name, ok, note) {
  rec.push({ name: name, ok: !!ok });
  if (!QUIET) console.log((ok ? '  PASS  ' : '  FAIL  ') + name + (note ? '  -- ' + note : ''));
}
function head(s) { if (!QUIET) console.log('\n' + s); }

var RD;
try { RD = load(); } catch (e) {
  if (QUIET) { console.log(JSON.stringify({ fail: 1, threw: String(e.message) })); process.exit(0); }
  throw e;
}
var SH = RD.pwr2.shell;
var DT = 0.02;
var PSIG = function (m) { return ((m - 0.101325) * 145.0377).toFixed(1) + ' psig (' + m.toFixed(3) + ' MPa)'; };
function mk(ic) { return new SH.PWR2Engine({ initial_state: ic || 'hot_full_power', seed: 42 }); }
function run(e, sec) { var ts; for (var i = 0, n = Math.round(sec / DT); i < n; i++) ts = e.step(DT); return ts; }
function inj(e, id, sev) { e.applyCommand({ action: 'inject_failure', failure_id: id, severity: sev }); }
function wrapErr(fn) { try { return fn(); } catch (e) { ck('group threw: ' + String(e && e.message).slice(0, 120), false); return null; } }

head('A -- THE STEAM-FLOW INSTRUMENT SEES THE BREAK  [hot zero power, inside break: the turbine draws nothing and the MSIV cannot stop it]');
wrapErr(function () {
  var e = mk('hot_zero_power');
  run(e, 2);
  var sf0 = e.eng.ins.reading.sg_steam_flow;
  inj(e, 'steam_line_break_upstream', 1.0);
  run(e, 5);
  var r = e.eng.ins.reading, kgs = e.eng._slbKgs / e.eng.rated_steam;
  ck('a 100 % inside break at hot zero power reads on the venturi channel (sg_steam_flow) within 5 s, ' +
     'engine and board layers alike, while the turbine channel stays near 0',
     r.sg_steam_flow > 0.8 && e.instruments.reading.sg_steam_flow > 0.8 && r.steam_flow < 0.05 &&
     Math.abs(r.sg_steam_flow - kgs) < 0.15,
     'before ' + sf0.toFixed(3) + ', after ' + r.sg_steam_flow.toFixed(3) + ' (board ' +
     e.instruments.reading.sg_steam_flow.toFixed(3) + '), break ' + kgs.toFixed(3) + ' of rated, turbine ' + r.steam_flow.toFixed(3));
  /* the flow law, sampled at the first steps (no starving generator yet): flow / sqrt(P * rho_g) is a
   * constant of the break area for choked flow, so it is the same at two pressures and scales with
   * severity */
  var W = RD.pwr2.water;
  function law(x) { return x.eng._slbKgs / Math.sqrt(x.eng.sg.P * W.rho_v_sat(x.eng.sg.P)); }
  var e2 = mk('hot_zero_power'), e3 = mk('hot_zero_power');
  inj(e2, 'steam_line_break_upstream', 0.14); inj(e3, 'steam_line_break_upstream', 1.0);
  run(e2, 0.2); run(e3, 0.2);
  var c14 = law(e2), c100 = law(e3), P0 = e3.eng.sg.P;
  ck('severity is honoured: a 14 % break carries 14 % of the 100 % flow at the same pressure (+/-2 %)',
     Math.abs(c14 / c100 - 0.14) < 0.003,
     'ratio ' + (c14 / c100).toFixed(4) + ', ' + e2.eng._slbKgs.toFixed(1) + ' vs ' + e3.eng._slbKgs.toFixed(1) + ' kg/s');
  run(e3, 10);
  var c100b = law(e3);
  ck('...and the flow falls with steam pressure, as choked flow (flow / sqrt(P rho) constant within 3 % from ' +
     (P0 * 145.04).toFixed(0) + ' to ' + (e3.eng.sg.P * 145.04).toFixed(0) + ' psia; the sourced shape: "decreases during the accident as the steam pressure falls")',
     e3.eng.sg.P < 0.9 * P0 && Math.abs(c100b / c100 - 1) < 0.03,
     'law ratio ' + (c100b / c100).toFixed(4));
});

head('B -- THE LOCATION DECIDES  [operator shuts the MSIV at 30 s; 30 % break, hot full power -- a size the plant does not isolate by itself]');
var ctmt = {};
wrapErr(function () {
  ['steam_line_break', 'steam_line_break_upstream'].forEach(function (id) {
    var e = mk('hot_full_power');
    run(e, 2);
    inj(e, id, 0.3);
    run(e, 30);
    var before = e.eng._slbKgs;
    e.applyCommand({ action: 'close_msiv' });
    run(e, 30);
    ctmt[id] = { before: before, after: e.eng._slbKgs, msiv: e.eng.msiv.pos, ct: e.eng._ctP,
                 sgMass: e.eng.sg.mass, listed: e.getActiveFailures().indexOf(id) >= 0 };
  });
  var dn = ctmt.steam_line_break, up = ctmt.steam_line_break_upstream;
  ck('location (ii), downstream of the MSIV: shutting the valve stops the break (0 kg/s 30 s later)',
     dn.before > 10 && dn.msiv === 0 && dn.after === 0,
     dn.before.toFixed(1) + ' -> ' + dn.after.toFixed(2) + ' kg/s, MSIV ' + dn.msiv.toFixed(2));
  ck('location (i), inside containment: the same closure does not stop it',
     up.msiv === 0 && up.after > 5,
     up.before.toFixed(1) + ' -> ' + up.after.toFixed(2) + ' kg/s, MSIV ' + up.msiv.toFixed(2));
  ck('both stay listed as active failures while open', dn.listed && up.listed);
});

head('C -- CONTAINMENT  [location (i) discharges into the building; (ii) does not]');
wrapErr(function () {
  var up = ctmt.steam_line_break_upstream, dn = ctmt.steam_line_break;
  ck('the inside break raises containment past the 3.5 psig SI setpoint within 60 s; the outside break leaves it near 1 psig',
     up.ct > 0.101325 + 3.5 / 145.0377 && dn.ct < 0.101325 + 1.5 / 145.0377,
     'inside ' + PSIG(up.ct) + ', outside ' + PSIG(dn.ct));
});

head('D -- HIGH-HIGH STEAM FLOW COINCIDENT WITH SI SHUTS THE MSIV ON A BREAK  [Ginna B 3.3.2 Fn 4e]');
wrapErr(function () {
  /* A 100 % break at hot full power: turbine + break pass 1.55 on the venturi; then SI latched (a
   * fixture, as in run_pwr2_engine group S — manual SI is unmodeled) while the row still trips,
   * and the coincidence shuts the valve with no operator. The measured free-play ride does NOT get here on its own
   * (the turbine trips before SI arrives; TUNING_LOG develop-p) — this pins the wire. */
  var e = mk('hot_full_power');
  run(e, 2);
  inj(e, 'steam_line_break', 1.0);
  run(e, 4);                         /* turbine + break on the venturi, past the row's 2.0 s delay */
  var armed = e.eng.rpsReport && e.eng.rpsReport.msli_asserted_now;
  e.eng.pt.si = true; e.eng.pt.si_cause = 'fixture';
  run(e, 11);
  var shut = e.eng.msiv.open === false, why = e.eng.rpsReport && e.eng.rpsReport.msli_steam_flow;
  run(e, 30);
  ck('with SI standing, a 100 % break trips the high-high row and the MSIV shuts; 30 s later the break carries 0 kg/s',
     shut && e.eng._slbKgs === 0,
     'row tripping before SI ' + armed + ', MSIV demanded shut ' + shut + ' (msli_steam_flow ' + why + '), break ' + e.eng._slbKgs.toFixed(2) + ' kg/s');
});

head('F -- THE PLANT ISOLATES A LARGE DOWNSTREAM BREAK ITSELF; A MID-SIZE ONE WAITS FOR THE OPERATOR');
wrapErr(function () {
  /* Ginna Table 15.1-6: low steam line pressure SI and the high-high coincidence at 1.4 s. Ginna TS
   * Bases B 3.3.2 Fn 4d: "Steam line breaks which result in < 1.50E6 lbm/hr do not require automatic
   * action to isolate" -- and Fn 4d itself is not modelled here, so a mid-size break waits. */
  var e = mk('hot_zero_power');
  run(e, 2);
  inj(e, 'steam_line_break', 1.0);
  run(e, 10);
  var shutAt10 = e.eng.msiv.open === false, cause = e.eng.pt.si_cause;
  run(e, 20);
  ck('hot zero power, 100 % downstream break: SI on low steam pressure and the MSIV shut within 10 s, ' +
     'no operator; no break flow 30 s in',
     shutAt10 && cause === 'si_lo_steam_press' && e.eng._slbKgs === 0,
     'MSIV shut by 10 s ' + shutAt10 + ', SI cause ' + cause + ', break ' + e.eng._slbKgs.toFixed(2) + ' kg/s');
  /* WHO SHUT IT (2026-12-16, the MSLI board cause): the cause rides on the valve after the live coincidence has gone,
   * a close pressed on the shut valve does not rename it, and an operator's own close reads 'operator', an open none. */
  var cs1 = e.getControlState().msiv_close_cause, live = !!(e.eng.rpsReport && e.eng.rpsReport.msli_steam_flow);
  e.applyCommand({ action: 'close_msiv' });
  var cs2 = e.getControlState().msiv_close_cause;
  var o = mk('hot_full_power'); run(o, 1);
  o.applyCommand({ action: 'close_msiv' }); run(o, 1);
  var cs3 = o.getControlState().msiv_close_cause;
  o.applyCommand({ action: 'open_msiv' });
  var cs4 = o.getControlState().msiv_close_cause;
  ck('...and the board is told why: control_state.msiv_close_cause reads msli_steam_flow 30 s in with the coincidence gone, ' +
     'still after a close pressed on the shut valve; an operator close reads operator, an open none',
     cs1 === 'msli_steam_flow' && !live && cs2 === 'msli_steam_flow' && cs3 === 'operator' && cs4 === null,
     [cs1, 'coincidence ' + live, cs2, cs3, cs4].join(', '));
  /* FIRST OUT (critic round 1, 2026-12-16): the operator shuts the MSIV, then an inside break brings the isolation
   * signals; the cause stays the operator's, as a reactor trip keeps its first-out. */
  var f = mk('hot_full_power'); run(f, 1);
  f.applyCommand({ action: 'close_msiv' }); run(f, 2);
  inj(f, 'steam_line_break_upstream', 1.0);
  var sawIso = false;
  for (var k = 0; k < 150; k++) { run(f, 1); var rr = f.eng.rpsReport || {}; if (rr.msli_steam_flow || rr.msli_ctmt) sawIso = true; }
  var cs5 = f.getControlState().msiv_close_cause;
  ck('...first out: a valve the operator shut stays the operator\'s when an isolation signal arrives later',
     sawIso && cs5 === 'operator', 'isolation signal seen ' + sawIso + ', cause ' + cs5);
  var m = mk('hot_zero_power');
  run(m, 2);
  inj(m, 'steam_line_break', 0.3);
  run(m, 60);
  ck('...and a 30 % break (between the unmodelled high-steam-flow function and 1.55x) leaves the MSIV ' +
     'open at 60 s, still blowing down',
     m.eng.msiv.open === true && m.eng._slbKgs > 1,
     'MSIV open ' + m.eng.msiv.open + ', break ' + m.eng._slbKgs.toFixed(1) + ' kg/s, SI ' + m.eng.pt.si);
});

head('G -- THE INSIDE BREAK BLOWS THE GENERATOR DOWN INTO CONTAINMENT  [OWNER RULING 2026-12-14: "B"]');
wrapErr(function () {
  /* No stop: the generator blows down to containment pressure. Containment's real capacity above its
   * 60 psig design is UNVERIFIED (no Ginna ultimate-capacity figure in the corpus), so the peak is held
   * to the MEASURED value band, 70.0 psig +/- 5 psi. #799 (2026-12-15) moved it: 78.5 psig with no structural
   * heat sink (TUNING_LOG 2026-12-14-develop-p), 70.0 psig (0.584 MPa) with the Ginna Table 6.2-19 sinks;
   * still above the 60 psig design, and the licensed Ginna MSLB peak is 59.6 psig (UFSAR ch6 6.2.1.2.3.11). */
  var e = mk('hot_full_power');
  run(e, 2);
  inj(e, 'steam_line_break_upstream', 1.0);
  var pk = 0, pSgMin = 99, m0 = e.eng.sg.mass, c0 = e.eng.ctm.mass_in_kg;
  var mFeed = 0, mSlb = 0, tsF;   /* feed (main + aux) pumped INTO the generator during the ride, kg (critic round 3 LOW 5) */
  for (var i = 0; i < 600 / 0.5; i++) { for (var j = 0; j < Math.round(0.5 / DT); j++) { tsF = e.step(DT); mFeed += (tsF.fw_flow_normalized || 0) * e.eng.rated_steam * DT; mSlb += (e.eng._slbKgs || 0) * DT; } pk = Math.max(pk, e.eng._ctP || 0); pSgMin = Math.min(pSgMin, e.eng.sg.P); }
  var fBlow = mSlb / (m0 + mFeed), mEnd = e.eng.sg.mass, fClose = mSlb / (m0 + mFeed - mEnd);
  var PS = function (x) { return 0.101325 + x / 145.0377; };
  ck('100 % inside break at full power: containment peaks in the measured band, 65.0-75.0 psig (0.549-0.618 MPa), ' +
     'above the 60 psig design (capacity UNVERIFIED)',
     pk > PS(65.0) && pk < PS(75.0), 'peak ' + PSIG(pk));
  /* WHY ABOVE THE LICENSED 59.6 psig (critic L5, 2026-12-15). Ginna's limiting MSLB (UFSAR ch6 §6.2.1.2.3.11,
   * "a peak containment pressure of 59.6 psig") blows down ONE of TWO generators; this plant has one, and the
   * owner's "B" blows it down whole, so the containment receives the plant's WHOLE secondary inventory per
   * unit of free volume. Paired here: the peak sits above 59.6 AND the break carried most of what the generator held or was fed
   * (critic round 3: the old form, containment mass over the initial generator mass, read 112 % because feed
   * passes straight through). MEASURED: break 12,663 kg = 69.3 % of 12,786 kg initial + 5,480 kg main and aux feed;
   * 5,062 kg still in the generator at 10 min; the ledger closes to 95.9 % (the missing 4 % is not apportioned; the
   * steam line before the MSIV shut is a candidate, UNMEASURED). The containment's own mass_in_kg reads 14,342 kg, 1,679 kg more than the break:
   * the other inflows (PRT vent, partial-step scaling) are not apportioned here. MISSING: Ginna's per-generator inventory is not in the corpus
   * (find_source "steam generator mass|secondary inventory", 2026-12-15: no figure), so how much of the
   * 10.6 psi excess the inventory explains is UNVERIFIED. */
  ck('...above Ginna\'s licensed 59.6 psig because the generator blows down: the break carried 65-75 % of what it held or was fed (initial mass + main and aux feed), the rest still in it at 10 min (ledger within 6 %)',
     pk > PS(59.6) && fBlow > 0.65 && fBlow < 0.75 && Math.abs(fClose - 1) < 0.06,
     'peak ' + PSIG(pk) + '; break ' + mSlb.toFixed(0) + ' kg = ' + (100 * fBlow).toFixed(1) + ' % of ' + m0.toFixed(0) + ' kg initial + ' + mFeed.toFixed(0) +
     ' kg feed; ' + mEnd.toFixed(0) + ' kg left at 10 min; closure ' + (100 * fClose).toFixed(1) + ' %');
  ck('...the generator blows down to near containment pressure (steam pressure under 100 psia, 0.69 MPa, within 10 min) ' +
     'and the core stays covered',
     pSgMin < 0.69 && !((e._ts && e._ts.core_uncovered_frac) > 0),
     'SG minimum ' + (pSgMin * 145.04).toFixed(0) + ' psia, uncovered ' + (e._ts && e._ts.core_uncovered_frac));
});

head('E -- ONE BREAK, CLEAR, SAVE');
wrapErr(function () {
  var e = mk('hot_full_power');
  inj(e, 'steam_line_break', 0.5);
  var threw = false;
  try { inj(e, 'steam_line_break_upstream', 0.5); } catch (x) { threw = /BREAK BLOCKED/.test(x.message); }
  ck('injecting the other location while one is open is refused, not silently moved',
     threw && e.eng.slb && e.eng.slb.inside === false);
  run(e, 2);
  var st = e.saveState(), e2 = mk('hot_full_power');
  e2.loadState(st);
  ck('a save round trip keeps the break and its row',
     e2.eng.slb && Math.abs(e2.eng.slb.area_m2 - e.eng.slb.area_m2) < 1e-12 &&
     e2.getActiveFailures().indexOf('steam_line_break') >= 0);
  var old = JSON.parse(JSON.stringify(st));
  delete old.state.scalars.slb; delete old.state.scalars._slbKgs;
  var e3 = mk('hot_full_power');
  e3.applyCommand({ action: 'inject_failure', failure_id: 'steam_line_break_upstream', severity: 0.2 });
  e3.loadState(old);
  ck('an old save without the field migrates to no break (not the live session\'s)',
     e3.eng.slb === null && e3.getActiveFailures().indexOf('steam_line_break_upstream') < 0);
  e.applyCommand({ action: 'clear_failure', failure_id: 'steam_line_break_upstream' });
  var stillOpen = !!e.eng.slb;
  e.applyCommand({ action: 'clear_failure', failure_id: 'steam_line_break' });
  run(e, 1);
  ck('clearing the other location leaves the break open; clearing its own closes it',
     stillOpen && e.eng.slb === null && e.eng._slbKgs === 0 && e.getActiveFailures().indexOf('steam_line_break') < 0);
});

head('H -- THE VESSEL FILLS WITHOUT A PRESSURE STEP  [safety injection refills the pressurizer to solid after the break]');
wrapErr(function () {
  /* Steam that condenses takes time, so a filling vessel's pressure may not step. Two routes, because
   * the last steam sits over a cold pool on one and over no pool at all on the other. MEASURED,
   * worst 0.02 s step from 98 % level to solid, before -> after: hot zero power 101 -> 13-17 psi, full
   * power 134 -> 7 psi (0.70 -> 0.12, 0.92 -> 0.05 MPa). What is left is the full vessel stiffening,
   * and it halves with the step; the defects did not (89 psi at 0.005 s and at 0.02 s alike). */
  [['hot_zero_power', 'a cold pool under the last steam', 340],
   ['hot_full_power', 'no pool under the last steam', 430]].forEach(function (r) {
    var e = mk(r[0]), worst = 0, at = 0, filled = false;
    run(e, 2);
    inj(e, 'steam_line_break', 0.5);
    for (var i = 1, n = Math.round(r[2] / DT); i <= n; i++) {
      var P0 = e.eng.sys.P, near = e.eng.pz.V_liq > 0.98 * e.eng.pz.V; e.step(DT);
      var d = Math.abs(e.eng.sys.P - P0) * 145.0377;
      if (near && d > worst) { worst = d; at = i * DT; }
      if (e.eng.pz.waterSolid) filled = true;
    }
    ck('50 % break outside, MSIV open, ' + r[0] + ' (' + r[1] + '): the vessel goes solid and no 0.02 s step past ' +
       '98 % level moves pressure 30 psi (0.21 MPa)',
       filled && worst < 30, 'worst ' + worst.toFixed(1) + ' psi at ' + at.toFixed(1) + ' s, solid ' + filled);
  });
});

var fail = rec.filter(function (r) { return !r.ok; }).length, pass = rec.length - fail;
if (QUIET) { console.log(JSON.stringify({ fail: fail, names: rec.filter(function (r) { return !r.ok; }).map(function (r) { return r.name.slice(0, 60); }) })); process.exit(0); }

console.log('\nINJECTIONS');
var blind = 0, sel = MUT.select(MUTATIONS);
sel.forEach(function (m) {
  var i = MUTATIONS.indexOf(m);
  var out = cp.spawnSync(process.execPath, [__filename, '--mutant=' + i], { encoding: 'utf8', maxBuffer: 1 << 24 });
  var lines = String(out.stdout || '').trim().split('\n'), res = null;
  try { res = JSON.parse(lines[lines.length - 1]); } catch (e) { res = { fail: 0, threw: 'unparsed: ' + (out.stderr || '').slice(0, 200) }; }
  if (!(res.fail > 0)) { blind++; console.log('  BLIND TO  ' + m[0] + (res.threw ? '  (' + res.threw + ')' : '') + '   <-- THIS GATE CANNOT SEE IT'); }
  else console.log('  caught    ' + m[0].padEnd(66) + res.fail + ' red' + (res.threw ? ' (threw: ' + res.threw + ')' : ''));
});
console.log('\n' + '='.repeat(70));
console.log('  injection self-test: ' + (sel.length - blind) + '/' + sel.length + ' mutations caught' +
  (blind ? '  ** ' + blind + ' BLIND SPOTS -- GATE FAILS **' : ', no blind spots'));
console.log('  run_pwr2_slb: ' + pass + ' passed, ' + fail + ' failed  (' + rec.length + ' checks)');
console.log('='.repeat(70) + '\n');
process.exit(blind > 0 || fail > 0 ? 1 : 0);
