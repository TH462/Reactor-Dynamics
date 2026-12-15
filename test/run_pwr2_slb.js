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
  ['the inside break never stops (no one-generator stop)', 'engines/pwr2/pwr2_engine.js',
   'if (b.inside && b.m0 > 0 && b.out_kg >= 0.5 * b.m0) return 0;', ''],
  ['a slider move restarts the inside break\'s count (keepB dropped)', 'engines/pwr2/pwr2_engine.js',
   'var keepB = prevB && prevB.inside === inB;', 'var keepB = false;'],
  ['a cleared inside break forgets what it drained (second half drains)', 'engines/pwr2/pwr2_engine.js',
   '          eng.slbRec = { m0: prevB.m0, out_kg: prevB.out_kg || 0 };', '          ;'],
  ['severity ignored', 'engines/pwr2/pwr2_shell.js',
   'area_m2: Math.max(1e-5, sevB * SLB_FULL_M2)', 'area_m2: 0.3 * SLB_FULL_M2'],
  ['clear does nothing', 'engines/pwr2/pwr2_shell.js',
   "          EN.command(e, 'steam_break', false);", '          ;'],
  ['detector never lists it', 'engines/pwr2/pwr2_shell.js',
   "if (eng.slb) out.push(eng.slb.inside ? 'steam_line_break_upstream' : 'steam_line_break');", ''],
  ['save drops the break', 'engines/pwr2/pwr2_shell.js',
   'slb: e.slb || null, _slbKgs', 'slb: null, _slbKgs'],
  ['second location silently replaces the first', 'engines/pwr2/pwr2_shell.js',
   'if (e.slb && e.slb.inside !== inside) {', 'if (false) {']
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
  var m = mk('hot_zero_power');
  run(m, 2);
  inj(m, 'steam_line_break', 0.3);
  run(m, 60);
  ck('...and a 30 % break (between the unmodelled high-steam-flow function and 1.55x) leaves the MSIV ' +
     'open at 60 s, still blowing down',
     m.eng.msiv.open === true && m.eng._slbKgs > 1,
     'MSIV open ' + m.eng.msiv.open + ', break ' + m.eng._slbKgs.toFixed(1) + ' kg/s, SI ' + m.eng.pt.si);
});

head('G -- THE INSIDE BREAK STOPS AFTER ONE GENERATOR\'S WORTH  [Ginna ch15 §15.1.5.3.1; option A, derived]');
wrapErr(function () {
  var e = mk('hot_full_power');
  run(e, 2);
  var m0 = e.eng.sg.mass;
  inj(e, 'steam_line_break_upstream', 1.0);
  run(e, 10);
  var out10 = e.eng.slb.out_kg;
  inj(e, 'steam_line_break_upstream', 0.5);   /* the slider: same location, new size */
  ck('a severity change on an open inside break keeps its count (same starting mass, kg already out kept)',
     e.eng.slb.m0 === m0 && e.eng.slb.out_kg === out10 && out10 > 0,
     'm0 ' + (e.eng.slb.m0 === m0) + ', out ' + out10.toFixed(0) + ' -> ' + e.eng.slb.out_kg.toFixed(0) + ' kg');
  inj(e, 'steam_line_break_upstream', 1.0);
  var pk = 0, mMin = 1e9;
  for (var i = 0; i < 300 / 0.5; i++) { run(e, 0.5); pk = Math.max(pk, e.eng._ctP || 0); mMin = Math.min(mMin, e.eng.sg.mass); }
  ck('100 % inside break at full power: the break stops once half the generator\'s starting mass is out; ' +
     'the generator keeps more than 30 % of its mass and containment peaks under the 60 psig (0.515 MPa) ' +
     'design pressure (Ginna limiting case 59.6 psig); without the stop it peaks at 78.5 psig',
     e.eng._slbKgs === 0 && e.eng.slb.out_kg >= 0.5 * m0 && mMin > 0.3 * m0 && pk < 0.101325 + 60 / 145.0377,
     'out ' + (e.eng.slb.out_kg / m0).toFixed(3) + ' of m0, min mass ' + (mMin / m0).toFixed(3) + ' of m0, ctmt peak ' + PSIG(pk) +
     ', break ' + e.eng._slbKgs.toFixed(2) + ' kg/s');
  e.applyCommand({ action: 'clear_failure', failure_id: 'steam_line_break_upstream' });
  run(e, 5);
  var st = e.saveState(), e2 = mk('hot_full_power');
  e2.loadState(st);
  inj(e2, 'steam_line_break_upstream', 1.0);
  run(e2, 30);
  ck('...and the faulted generator drains once: cleared, saved, loaded and re-injected, the break carries nothing',
     e2.eng._slbKgs === 0 && e2.eng.slbRec && e2.eng.slbRec.out_kg >= 0.5 * e2.eng.slbRec.m0,
     'break ' + e2.eng._slbKgs.toFixed(2) + ' kg/s, record ' + JSON.stringify(e2.eng.slbRec && { m0: Math.round(e2.eng.slbRec.m0), out: Math.round(e2.eng.slbRec.out_kg) }));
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
