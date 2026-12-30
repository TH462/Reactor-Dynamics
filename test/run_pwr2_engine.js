/* run_pwr2_engine.js — the facade gate (2026-08-19, owner ruling "A": the preview-page route).
 *
 * THE CENTRAL CLAIM is equivalence: pwr2_engine assembles and steps the SAME plant the gates
 * wire by hand, so its settled state must match a hand-wired ride to tight tolerance — the
 * facade proven against the independent wiring, not against itself. After that: every command
 * reaches its system with an observable effect; the caller-half of HR5 (a protection trip
 * inserts the rods with no command; SI starts the ECCS lineup); and the wiring mutations a
 * facade makes possible for the first time (drop the relief sink, unhook the level controller,
 * delete the scram-on-trip) each red.
 *
 * Run: node test/run_pwr2_engine.js            part A (the default — see THE PARTITION below)
 *      node test/run_pwr2_engine_b.js          part B
 *      node test/run_pwr2_engine_c.js          part C
 *      node test/run_pwr2_engine_d.js          part D (group J, split out of I 2026-10-15)
 *      node test/run_pwr2_engine.js --all      the unsplit whole, for local debugging
 */
'use strict';
var path = require('path');
var MUT = require('./mut_flags.js');   /* --no-mutations / --mut= / --grp= (#602) */
var SRC = path.join(__dirname, '..', 'engines', 'pwr2');
var fs = require('fs');

/* ---- THE PARTITION (#637, on the run_campaign A/B/C precedent of #513) ----------------------
 * SPLIT IN THREE 2026-09-05. This runner was the CI tail — #637 reads 1388 s from the green
 * #630 run and 2094.6 s from a red one, a 1.51x runner-class spread on the same commit list.
 * Measured here the same day: the whole file is 1550.9 s. Once `run_all` is sharded across
 * matrix jobs (Phase S of #637) the wall stops being total-CPU-over-lanes and becomes the
 * LONGEST RUNNER, so this file alone decided the gate's length. Measured after the split, each
 * part alone on the shipped file: A 321.4 s · B 326.5 s · C 830.2 s (a second sample of the
 * same three, taken an hour earlier, read 323.5 / 329.0 / 839.2 — within 1 %).
 *
 * A SCHEDULING CHANGE, NOT A TEST CHANGE: every check and every mutation still runs, in
 * exactly one part. Proved rather than asserted — the union of the three parts' check NAMES
 * was diffed against the unsplit run's and is identical, 156 for 156; the ownership audit at
 * the bottom fails the run if any mutation falls between the parts; and the split was
 * injection-tested by deleting the rod-stop line the group-I mutation anchors (part C reds 3
 * checks, parts A and B stay green at 79 and 61).
 *
 * THE COST IS THE MUTATION REPLAY, NOT THE CHECKS — 1312.4 s of 1550.9 s. The whole clean
 * pass is 218.9 s measured solo; the other 85 % is 86 scoped replays, and a replay costs
 * whatever ITS OWN GROUP'S rides cost. So a group's true cost is (its clean pass) + (its
 * mutations x that ride), which spans three orders of magnitude across the seventeen groups.
 * That is why this is a MEASURED-COST list and not a count split, the same finding as #513's,
 * where parity alternation landed 25 s / 229 s: a partition that cannot see cost cannot
 * balance it. Measured 2026-09-05 with `--groups=<g>`, `MUTTIME=1`, two concurrent streams on
 * a 12-core box at 12-34 % idle load (the I stream against the rest; group I's replays read
 * 92 s under contention against a 91.0 s solo clean pass, so contention is inside the noise):
 *
 *     grp  checks muts   clean    replays  mean/replay   TOTAL s   part
 *      I     16     9    94.8      768.6      85.4        863.4     C
 *      E     11     7    24.2      153.6      21.9        177.8     A
 *      K     19    10    18.5      133.7      13.4        152.2     B
 *      D     12     7    15.6       88.6      12.7        104.2     B
 *      F      9     6    13.7       37.8       6.3         51.5     A
 *      A     20     7     7.7       28.3       4.0         36.0     A
 *      R      6     3    16.2       18.6       6.2         34.8     B
 *      L      7     4     5.9       20.3       5.1         26.2     A
 *      Q      8     6     5.2       16.3       2.7         21.5     B
 *      N      8     4     6.4       11.0       2.8         17.4     A
 *      O      7     3    14.4        2.6       0.9         17.0     A
 *      H      7     5     3.3       11.4       2.3         14.7     B
 *      G     11     6     2.9       10.9       1.8         13.8     A
 *      B      5     5     3.8        8.4       1.7         12.2     B
 *      C      4     1     3.2        1.3       1.3          4.5     B
 *      M      2     1     1.6        0.6       0.6          2.2     A
 *      P      4     2     1.1        0.4       0.2          1.5     A
 *                                                        ------
 *   predicted from the cells:  A 343.4 s (79 checks, 40 mutations) · B 344.1 (61 / 37) ·
 *   C 863.4 (16 / 9).  Measured as three whole runs: 321.4 · 326.5 · 830.2 — each 4-6 % under
 *   its prediction, because a part pays ONE process start and one water/vtable build for all
 *   of its groups where seventeen separate --groups= runs paid seventeen.
 *
 * ⚠ GROUP I IS 56 % OF THE RUNNER ON ITS OWN, so the 830 s part C measures is the FLOOR for
 * any split that cuts on group boundaries, and #637's target of ~700 s per part — under
 * run_checklist_pwr2's 681 s, so that this stops being the tail — is NOT reachable this way. It is
 * in its own part rather than buried in a mixed one precisely so that stays visible in a
 * baseline. The cheap next move is NOT another partition: it is that each of I's nine
 * mutations re-rides the WHOLE group (85.4 s), so halving group I halves its replay bill.
 * That is a coverage-scoping change, not a scheduling one — a mutation whose only red check
 * lands in the other half goes BLIND, which this runner would say out loud — so it is filed
 * work, not something to do while re-balancing.
 *
 * THE NULL SELF-TEST ADDS ONE REPLAY PER GROUP (#657) — the convention and its rationale are
 * in mut_flags.nullSelfTest, the wiring is beside the MUTATIONS table below. It costs one mean
 * replay per group, so it reads straight off the mean/replay column above. MEASURED 2026-09-21,
 * one `--grp=<g> --mut=NULL` process per group, two streams contending: A 6.7 · B 1.8 · C 2.4 ·
 * D 15.3 · E 24.8 · F 9.4 · G 1.9 · H 2.5 · I 103.9 · K 18.6 · L 4.8 · M 0.6 · N 2.8 · O 1.3 ·
 * P 0.2 · Q 3.5 · R 6.9 = 207.4 s, i.e. part A +52.5 · part B +51.0 · part C +103.9. Every one
 * came back BLIND with 0 red, so no group's coverage figure was resting on a short-ride red.
 * GROUP O IS THE ONE ASYMMETRY the measurement exposed: its clean pass records 7 checks and its
 * replay 5, because O4 is `if (!quiet)` by cost (see the note there). Two checks therefore run
 * in NO replay, and a mutation only they could catch would report BLIND — that is documented and
 * deliberate, and the null line is the first place the gate says it out loud.
 *
 * PART A KEEPS EVERYTHING UNLISTED. A new grp() block lands in part A by default and moves
 * part A's check tally — so the partition cannot drift silently (the #513 property). GROUPS is
 * DERIVED from this file's own source, so a group letter in PART_B/PART_C that no longer
 * exists is an error, not a silence. */
var SELF_SRC = fs.readFileSync(__filename, 'utf8');
var GROUPS = (function () {
  /* the `if (` is load-bearing: a bare /grp\('X'\)/ also matches the PROSE in this file (the
   * note at the head of the audit below, and the group-order note inside group A), and a
   * letter mentioned in a comment would become a group nothing runs */
  var seen = {}, re = /if \(grp\('([A-Z])'\)/g, m;
  while ((m = re.exec(SELF_SRC)) !== null) seen[m[1]] = true;
  return Object.keys(seen).sort();
})();
/* PART_B / PART_C: the groups those parts OWN; part A is everything else. Longest-processing-
 * time greedy over the table above, with I taken out first because nothing balances it.
 * The rule for moving one: re-measure with --groups=, do not guess. */
var PART_B = ['B', 'C', 'D', 'H', 'K', 'Q', 'R'];
var PART_C = ['I', 'S', 'T'];   /* S: the governor valves (#873), ~1000 s of engine-direct plant time */
/* PART_D: group J, the IR rod stop block, cut out of group I (CI 38700124714: part C alone ran
 * 1754 s and set the shard wall). I and J are one section 8 and were ONE group until 2026-10-15. */
var PART_D = ['J'];
var PART_NAMES = ['A', 'B', 'C', 'D'];
function partOf(g) {
  return PART_B.indexOf(g) >= 0 ? 1 : PART_C.indexOf(g) >= 0 ? 2 : PART_D.indexOf(g) >= 0 ? 3 : 0;
}
/* the lists are hand-written, so they are CHECKED against the derived groups — a letter that
 * names no block, or one claimed by both parts, would quietly move checks out of every part
 * or run them twice, and either way `run_all` would go on scoring three green baselines. */
PART_B.concat(PART_C, PART_D).forEach(function (g) {
  if (GROUPS.indexOf(g) < 0)
    throw new Error('run_pwr2_engine: PART_B/PART_C/PART_D names group ' + g +
      ', which no `if (grp(...))` block in this file defines (groups: ' + GROUPS.join(' ') + ')');
  if ((PART_B.indexOf(g) >= 0) + (PART_C.indexOf(g) >= 0) + (PART_D.indexOf(g) >= 0) > 1)
    throw new Error('run_pwr2_engine: group ' + g + ' is claimed by MORE THAN ONE of parts B, C, D');
});
var PART = globalThis.__PWR2_ENGINE_PART || 0;
/* `--mut=<substring>` widens to the whole file, the same reasoning as --grp= below: the
 * substring names a mutation the caller wants replayed, and in a part that does not own its
 * group the answer would be "0 of 86" — a flag that silently does nothing. The run is forced
 * non-zero by mut_flags either way, so scoping is a convenience question, not a correctness one. */
var ALL = process.argv.indexOf('--all') >= 0 || process.env.RD_PWR2_ALL === '1' ||
          (!!MUT.mutTag() && !MUT.grpTag());
/* --groups=A,D  — the DEV flag that produced the cost table and is how the next re-balance
 * re-measures it. It overrides the partition, so like every mut_flags filter it can never be
 * a baseline: the exit is forced non-zero for the rest of the process.
 * `--grp=X` (mut_flags, #602) implies it: that flag replays one group's mutations, and in a
 * PART that does not own X it would otherwise replay nothing and silently look like a fast
 * clean run. Scoping the clean pass to X as well is also what the flag is for — iterating. */
var GROUPS_FLAG = process.argv.filter(function (s) { return s.indexOf('--groups=') === 0; });
var GROUP_OVERRIDE = GROUPS_FLAG.length
  ? GROUPS_FLAG[0].slice(9).split(',').map(function (s) { return s.trim(); })
  : (MUT.grpTag() ? [MUT.grpTag()] : null);
var MY = {};
GROUPS.forEach(function (g) {
  if (GROUP_OVERRIDE) { if (GROUP_OVERRIDE.indexOf(g) >= 0) MY[g] = true; }
  else if (ALL || partOf(g) === PART) MY[g] = true;
});
if (GROUPS_FLAG.length) {   /* --grp= arms mut_flags' own guard already; do not banner twice */
  var _realExit = process.exit.bind(process);
  process.exit = function (c) { _realExit(c ? c : 1); };
  process.on('exit', function () {
    console.log('\n' + '!'.repeat(70));
    console.log('  PARTIAL RUN — --groups= OVERRODE THE PARTITION. Forced non-zero; never a baseline.');
    console.log('!'.repeat(70));
  });
}
var MY_GROUPS = GROUPS.filter(function (g) { return MY[g]; });
var ORDER = ['pwr2_water', 'pwr2_vtable', 'pwr2_geometry', 'pwr2_core', 'pwr2_loop',
  'pwr2_kinetics', 'pwr2_fuel', 'pwr2_reactor', 'pwr2_sources', 'pwr2_sg', 'pwr2_turbine',
  'pwr2_relief', 'pwr2_condenser', 'pwr2_cvcs', 'pwr2_eccs', 'pwr2_afw', 'pwr2_damage',
  'pwr2_protection', 'pwr2_pressurizer', 'pwr2_dumpctl', 'pwr2_break', 'pwr2_containment', 'pwr2_rhr',
  'pwr2_true_state', 'pwr2_instruments', 'pwr2_feedwater'];

function loadAll(engSource, coreSource) {
  ORDER.forEach(function (f) {
    if (f === 'pwr2_core' && coreSource !== undefined) { (0, eval)(coreSource); return; }
    /* pwr2_water + pwr2_vtable stay CACHED across replays (#513): neither is ever this
     * gate's mutation target, and re-executing pwr2_vtable throws away its lazily-built
     * ~0.5 s GRID once per replay (56 passes here ≈ 28 s). Kept as a PAIR — the vtable
     * closes over RD.pwr2.water at its own load (pwr2_vtable.js:57), so a fresh water
     * must never meet a stale vtable. run_pwr2_vtable.js owns mutations of those two
     * and replays via new Function, which this does not touch. */
    if (f !== 'pwr2_water' && f !== 'pwr2_vtable')
      delete require.cache[require.resolve(path.join(SRC, f + '.js'))];
    require(path.join(SRC, f + '.js'));
  });
  if (engSource === undefined) {
    delete require.cache[require.resolve(path.join(SRC, 'pwr2_engine.js'))];
    require(path.join(SRC, 'pwr2_engine.js'));
  } else {
    (0, eval)(engSource);
  }
  return globalThis.RD.pwr2;
}

/* runSuite(RD, rec, quiet, only) — `only` scopes a MUTATION REPLAY to the section group that
 * can see that mutation: 'A' equivalence/door/pushbutton (one engine chain), 'B' the
 * P-9/lying-channel family (eng4-6), 'C' the runback (eng7), 'D' the break + drain (eng2-3),
 * 'E' the AFW starts, 'F' the feed train, 'G' the electrical pair (#507 wave 4), 'H' the
 * SGTR (#507 wave 5), 'I' the failure levers + trip breakers (#507 wave 6), 'J' the IR rod stop (#572), 'K' the initial conditions
 * (#507 §F, wave 7), 'L' the rod insertion limit (#507 §B, wave 8), 'M' the RCP restart
 * (#507 wave 9), 'N' the shutdown IC (#507 wave 10), 'O' the neutron-source construction
 * (#536), 'P' the heater-elevation seam (#573), 'Q' the letdown split (#624 items 14/25),
 * 'R' the Mode 5 pressure-control lineup (#624 / #619 item 14).
 * The CLEAN pass runs THIS PART'S groups (#637 — it ran everything until the split; the
 * union of the three parts is still every group, and `--all` still is one process). Measured
 * before the `only` scoping existed: 17 mutations x the whole suite = 1074 s of contention in
 * the aggregate gate — the replay cost scales with every fixture ever added, and a mutation
 * only needs the checks built to see it. The same arithmetic is what the parts divide. */
/* #808: hot_zero_power now boots on AUX feed (main feed secured, SG at the 33 % hold). The probes
 * that CLIMB from it (the IR rod stop rides to ~21 %, the dilution ride to 38 %) test rods and flux,
 * not feed, and on the aux pump (~1 % capacity) they end on SG lo-lo instead. This puts back the
 * pre-#808 boot exactly -- nominal SG mass, main feed AUTO on both pumps, aux feed off, valve open --
 * so the numbers those probes pin stay the ones they were measured on. */
function mainFeedLineup(e, EN, G) {
  e.sg.mass = G.SG.mass_nominal;
  EN.command(e, 'feed_pump_a', true); EN.command(e, 'feed_pump_b', true); EN.command(e, 'feed_auto', true);
  e.aw.mdafwRunning = false; e.aw.throttle = 1;
  return e;
}
function runSuite(RD, rec, quiet, only) {
  /* THE BANK'S OWN CURRENCY (#602 phase 2). Every step count below used to be a literal that
   * happened to equal a fraction of a 200-step bank; when the scale moved to the sourced 627
   * they all became wrong at once — sixteen checks in this file, and every one of them was a
   * FRACTION spelled as an absolute. `bank()` is the scale, `frac()` turns the fraction the
   * check always meant into this plant's steps. A literal here is now a claim that the number
   * does NOT scale, which is true of exactly none of them. */
  var bank = function () { return RD.kinetics.RODS.max_steps; };
  var frac = function (f) { return Math.round(f * bank()); };
  /* A RIDE THAT WALKS THE BANK scales with the bank. `walk(seconds)` converts a duration
   * that was measured on the 200-step bank into this one's. Durations set by a THERMAL or
   * CONTROL process (settling, xenon, a dump ramp) are NOT scaled — they have nothing to do
   * with rod travel, and putting them through here would launder an unrelated number. */
  var walk = function (secs) { return Math.round(secs * bank() / 200); };
  var EN = RD.engine, W = RD.water, S = RD.sources, G = RD.sg, TB = RD.turbine,
      RL = RD.relief, CD = RD.condenser, DC = RD.dumpctl, PZ = RD.pressurizer,
      K = RD.kinetics, R = RD.reactor;
  var DT = 0.02;

  function ck(name, got, want, tol, unit) {
    var d = Math.abs(got - want), ok = d <= tol && isFinite(got);
    rec.push({ name: name, ok: ok });
    if (!quiet) console.log((ok ? '  PASS  ' : '  FAIL  ') + name.padEnd(58) +
      'got ' + (typeof got === 'number' ? got.toFixed(3) : got) + ' want ' + want +
      ' (tol ' + tol + ') ' + (unit || ''));
  }
  function ckT(name, cond, note) {
    rec.push({ name: name, ok: !!cond });
    if (!quiet) console.log((cond ? '  PASS  ' : '  FAIL  ') + name + (note ? '  -- ' + note : ''));
  }
  function head(s) { if (!quiet) console.log('\n' + s); }
  /* SET MEMBERSHIP, not a scalar compare (#637). The CLEAN pass runs the groups THIS PART
   * owns; a mutation REPLAY still runs exactly the one group that can see it, and a part only
   * ever replays mutations tagged with a group it owns — so `only` is always in MY here. */
  function grp(g) { return only === undefined ? MY[g] === true : only === g; }
  function run(eng, secs) {
    var ts = null;
    for (var i = 0; i < secs / DT; i++) ts = EN.step(eng, DT);
    return ts;
  }

  var SETTLE = quiet ? 120 : 300;

  if (grp('A')) {
  /* ---- 1. EQUIVALENCE: the facade against the gates' own hand wiring ----------------------- */
  head('EQUIVALENCE  [the facade must BE the hand wiring, proven against it]');
  var eng = EN.createEngine({});
  var tsE = run(eng, SETTLE);
  /* the hand-wired plant, retyped from run_pwr2_loadfollow's ride() — the independent copy.
   * The IC comes from the facade's own designHmap (#502): the equivalence claim is about the
   * WIRING, so both sides must boot the same plant — a hand-typed scalar here would re-create
   * the isothermal-boot defect on one side only and turn the check into an IC comparison. */
  var pz = PZ.createPressurizer({});
  var sys = S.createPlant({ h: EN.designHmap(), P: 15.41, extraMass: PZ.extraMassFn(pz) });
  var rx = R.createReactor({ P: 1.0, coolTemp_c: 304.5 });
  var B = K.criticalBoron(rx.kin, 304.5, 15.41, null, rx.kin.X / rx.kin.X_eq_full,
                          rx.fuel.T_fuel_c);
  var sg = G.createSG({}), tb = TB.createTurbine({ load_target_mwe: 100 });
  var rl = RL.createRelief({}), cd = CD.createCondenser({}), dc = DC.createDumpCtl({});
  var rated = TB.steamDemand(tb, sg.P, G.SG.h_feed);
  var rH = null;
  for (var i = 0; i < SETTLE / DT; i++) {
    var steam = TB.steamDemand(tb, sg.P, G.SG.h_feed);
    var cr = CD.stepCondenser(cd, DT, {
      duty_kW: steam * (W.h_g(sg.P) - G.SG.h_feed) * (1 - TB.etaCycle()),
      cw_pumps_running: true });
    var dcr = DC.stepDumpCtl(dc, DT, { tavg_c: G.primaryTavg(sys), load_frac: 1,
      turbine_tripped: false, condenser_available: cr.available });
    var rr = RL.stepRelief(rl, sg.P, DT, { rated_steam_kgs: rated,
      dump_demand: dcr.dump_demand, condenser_available: cr.available });
    var out = steam + rr.total_kgs;
    var sr = G.stepSG(sg, G.primaryTavg(sys), DT, { feed: out, steam: out });
    TB.stepTurbine(tb, DT, { steam_kgs: steam, P_mpa: sr.P_sec, h_feed: G.SG.h_feed });
    rH = R.stepReactor(rx, sys, DT, { boron_ppm: B, rodGroups: null });
    S.stepPlant(sys, DT, { heats: rH.heats, sgDuty: sr.duty_kW });
    PZ.stepPressurizer(pz, sys, DT, {});
  }
  /* ⚠ NOT EXACT, and the differences are DECLARED, each one a facade feature: the facade runs
   * CVCS (letdown/charging/seal reshape the inventory), a 200-step rod bank at its own worth,
   * and its boron trim solves against that lineup. The claim is same-plant-same-regime, bands
   * a facade wiring error (a dropped system, a doubled heat) blows through. */
  ckT('the settled facade sits in the hand-wired plant\'s regime',
      Math.abs(tsE.pressure_mpa - sys.P) < 0.15 &&
      Math.abs(tsE.tavg_c - G.primaryTavg(sys)) < 1.5 &&
      Math.abs(tsE.power_pct - rH.power_pct) < 2.0,
      'P ' + tsE.pressure_mpa.toFixed(3) + ' vs ' + sys.P.toFixed(3) + ' MPa, Tavg ' +
      tsE.tavg_c.toFixed(2) + ' vs ' + G.primaryTavg(sys).toFixed(2) + ' degC, power ' +
      tsE.power_pct.toFixed(1) + ' vs ' + rH.power_pct.toFixed(1) + ' %');
  ckT('...critical, at pressure, subcooled, level near program — the §43 plant through one door',
      Math.abs(tsE.reactivity_pcm) < 15 && tsE.pressure_mpa > 15.2 &&
      tsE.subcooling_c > 10 && Math.abs(tsE.pzr_level_pct - 61.5) < 8,
      tsE.reactivity_pcm.toFixed(1) + ' pcm, ' + (tsE.pressure_mpa * 145.04).toFixed(0) +
      ' psia, subcool ' + (tsE.subcooling_c * 1.8).toFixed(1) + ' degF, level ' +
      tsE.pzr_level_pct.toFixed(1) + ' %');
  ckT('the true_state passes through whole — the shim fields a page will read are all present',
      typeof tsE.thot_c === 'number' && typeof tsE.steam_pressure_mpa === 'number' &&
      typeof tsE.mwe_output === 'number' && tsE.scrammed === false &&
      tsE.porv_stuck === false && typeof tsE.core_void_fraction === 'number',
      '');

  /* ---- 1b. THE IC IS SETTLED (#502) --------------------------------------------------------- */
  /* A FRESH engine, NO commands, 60 s. Before the design-point enthalpy map this red at
   * power min 76.6 % (t = 2.9 s) with Thot 580 -> 622 degF and a 64 psi sag — the isothermal
   * boot developing its own loop split on every free-play start. The bounds are the ring's
   * absence, not a pin on today's numbers — RE-CENTRED 2026-09-08 (#652) on `S.DESIGN`
   * (tavg_c +/- dt_c/2) instead of typed 319.0/287.6, which described the pre-#583 plant and
   * had drifted to 80 % of its own 2.5 degC band by #650 without either change touching it.
   *
   * The old comment here claimed "the settle drifts ~1.3 degC below the constants" — #647
   * FALSIFIED that: the drift was a fuel-seed defect (createReactor seeded the fuel from the
   * leg average, 18.1 degC cooler than the `core` node stepFuel actually drives; fixed, the
   * plant now LANDS on the design point). Measured here, a 60 s no-command ride off
   * `hot_full_power` settles at Thot 321.00 degC / 609.8 degF (centre 320.86 / 609.5, residual
   * +0.14 degC / +0.25 degF) and Tcold 288.30 degC / 550.9 degF (centre 288.15 / 550.7,
   * residual +0.16 degC / +0.29 degF) — stable (+/-0.02 degC) from t = 60 s through t = 360 s,
   * so this is the settled reading, not one still converging.
   *
   * `icLegTol` is that residual with ~6x margin: loose enough to absorb the pump-heat residual
   * every future DESIGN retune carries (#647 measured a different, smaller +0.13 degF on this
   * same shape pre-#650), tight enough that the pre-designHmap ring (tens of degrees) or a
   * fuel-seed-class defect still red — replayed against this tree with the pre-#647 seed
   * reverted (source-substitution, not a checked-out tree): settles at Thot 319.55 degC /
   * 607.2 degF, Tcold 286.75 degC / 548.2 degF, residual 1.30 / 1.39 degC against TODAY's
   * centre — over `icLegTol` where the OLD typed band (319.0/287.6 +/- 2.5) passed it clean.
   * The rated-point identity check below (1c) is the tight (0.5 %) pin on the leg SPLIT; this
   * one only has to prove the ride does not ring or wander off the point. */
  head('SETTLED IC  [a no-command ride from construction does not ring]');
  var engIC = EN.createEngine({});
  var icMin = 1e9, icPMin = 1e9, icTs = null;
  for (var ici = 0; ici < 60 / DT; ici++) {
    icTs = EN.step(engIC, DT);
    if (icTs.power_pct < icMin) icMin = icTs.power_pct;
    if (icTs.pressure_mpa < icPMin) icPMin = icTs.pressure_mpa;
  }
  var icThotDesign = S.DESIGN.tavg_c + S.DESIGN.dt_c / 2,
      icTcoldDesign = S.DESIGN.tavg_c - S.DESIGN.dt_c / 2, icLegTol = 1.0;   /* degC, see above */
  ckT('60 s untouched: power holds, legs near settled, pressure inside the park',
      icMin >= 97.0 && icPMin > 15.17 &&
      Math.abs(icTs.thot_c - icThotDesign) < icLegTol &&
      Math.abs(icTs.tcold_c - icTcoldDesign) < icLegTol,
      'power min ' + icMin.toFixed(1) + ' %, P min ' + (icPMin * 145.04).toFixed(0) +
      ' psia, legs ' + (icTs.thot_c * 1.8 + 32).toFixed(1) + '/' +
      (icTs.tcold_c * 1.8 + 32).toFixed(1) + ' degF vs design ' +
      (icThotDesign * 1.8 + 32).toFixed(1) + '/' + (icTcoldDesign * 1.8 + 32).toFixed(1) + ' degF');

  /* ---- 1c. THE RATED-POINT IDENTITY (#650) -------------------------------------------------
   * ⚠ THIS IS THE CHECK WHOSE ABSENCE LET A 5 % OFFSET SHIP FOR THREE WEEKS.
   *
   * `DESIGN.dt_c` is BOTH the construction input (`designHmap`, and `rhoRated`'s cold-leg
   * reference) AND the divisor of `delta_t_frac`, which is the ONLY quantity the
   * overtemperature and overpower delta-T trips compare against. The sourced definition of
   * that divisor is not a design figure — it is what the plant READS at rated ("ΔT0 =
   * indicated ΔT at rated thermal power", WTSM 12.2 ML11223A301; NUREG-1431 Rev 4
   * ML12100A222 "ΔT0 is the indicated ΔT at RTP"). So on a HEALTHY plant at rated the
   * fraction must be 1.000, and until #650 it was **1.050**: the plant stood 5.0 % inside
   * both trip bands with nothing wrong with it, invisible because it CANCELLED against an
   * equal, opposite K3 credit that #647 removed.
   *
   * TWO CLAUSES, because they can fail apart — and the asymmetry is deliberate:
   *   - clause 1 divides the TRUE loop split by `DESIGN.dt_c`, the SHARED constant, which is
   *     the CONSTRUCTION being consistent with where the plant lands;
   *   - clause 2 takes the fraction the RPS was actually HANDED, which is divided by the
   *     engine's own `DT0_C`. They are the same object today; a SECOND COPY appearing between
   *     them (the PROTECTION_DT trap class) makes exactly one of these two clauses red, which
   *     is the whole reason they are not one comparison.
   * The mean is not fussiness. `thot` and `tcold` carry the sourced RTD noise (sigma 0.2 and
   * 0.15 degC) and this is their DIFFERENCE, so the instantaneous fraction ripples +/- 2.9 %
   * about its mean — measured, min 0.97316 / max 1.03040 over 300 s. A single sample would be
   * a check that SAMPLES THE NOISE and calls it the claim. Measured on this build: TRUE
   * 0.99960, INDICATED mean 1.00012.
   *
   * WHEN THIS REDDENS, THE CONSTANT IS STALE, NOT THE CHECK. `dt_c` is a fixed point — it
   * feeds the construction that feeds the settle — so re-derive it by booting candidates and
   * riding them (32.7100 in gives 32.7101 settled), and do not widen the band. */
  head('RATED-POINT IDENTITY  [a healthy rated plant reads delta_t_frac = 1.000]');
  for (var idi = 0; idi < 240 / DT; idi++) EN.step(engIC, DT);   /* engIC is at t = 60 s */
  var idSum = 0, idN = 0;
  for (idi = 0; idi < 60 / DT; idi++) {
    EN.step(engIC, DT);
    var idF = engIC.rpsReport.functions.filter(function (f) { return f.id === 'ot_delta_t'; })[0];
    idSum += idF.value; idN++;
  }
  var idMean = idSum / idN;
  var idTh = RD.water.T_from_h(engIC.sys.nodes.filter(function (n) { return n.id === 'hot_leg'; })[0].h, engIC.sys.P),
      idTc = RD.water.T_from_h(engIC.sys.nodes.filter(function (n) { return n.id === 'cold_leg'; })[0].h, engIC.sys.P);
  var idSplit = idTh - idTc, idDt0 = RD.sources.DESIGN.dt_c;
  ckT('the settled rated split IS the constant both delta-T trips normalise against — ' +
      'true and indicated, within 0.5 %',
      Math.abs(idSplit / idDt0 - 1) < 0.005 && Math.abs(idMean - 1) < 0.005,
      'true split ' + (idSplit * 1.8).toFixed(3) + ' degF vs DESIGN.dt_c ' +
      (idDt0 * 1.8).toFixed(3) + ' degF -> ' + (idSplit / idDt0).toFixed(5) +
      '; indicated mean over 60 s ' + idMean.toFixed(5) +
      ' — a plant that reads 1.05 here starts 5 % into both trip bands doing nothing');

  /* ---- 2. EVERY COMMAND REACHES ITS SYSTEM -------------------------------------------------- */
  head('THE ONE DOOR  [each command lands with an observable effect]');
  EN.command(eng, 'load_mwe', 80);
  var t80 = run(eng, quiet ? 60 : 120);
  ckT('load_mwe moves the turbine and the plant follows',
      Math.abs(t80.mwe_output - 80) < 1 && t80.power_pct < 97, 'MWe ' +
      t80.mwe_output.toFixed(1) + ', power ' + t80.power_pct.toFixed(1) + ' %');
  /* ⚠ READ THE BOOT POSITION OFF THE PLANT, not off `bank()` (#704). This pair assumed the
   * at-power initial condition opens on the bank's upper stop, which it did until the design
   * point was re-anchored at 606 of 627. The CLAIM is that the drive SLEWS rather than
   * teleporting — a statement about travel from wherever it started — so the start belongs in a
   * variable. Byte-identical on the old plant, where rod0 === bank(). */
  var rod0 = eng.rodSteps;
  EN.command(eng, 'rod_target', frac(0.95));
  var tRod = run(eng, 5);
  /* THE EXPECTED TRAVEL IS READ OFF `ROD_SPEEDS` (#668), not typed. It shipped as a literal
   * 0.702 and reddened when the drive moved to the sourced band — a stale fixture: the claim
   * is that the drive SLEWS rather than teleporting, which is speed-independent. */
  var nrmT = EN.ROD_SPEEDS.normal;
  ckT('rod_target SLEWS — five seconds at normal speed moves the drive\'s own ' +
      (nrmT * 5).toFixed(1) + ' steps, not the whole demand',
      Math.abs(tRod.rod_steps - (rod0 - nrmT * 5)) < 1.0,
      tRod.rod_steps.toFixed(1) + ' steps, from ' + rod0 + ' toward ' + frac(0.95) +
      ' — instant rods are a lever no real plant has');
  EN.command(eng, 'rod_target', rod0); run(eng, quiet ? 20 : 40);
  /* THE STICK IS A LATCH (owner design, 2026-08-25): arming it moves nothing; the first lift
   * latches it; a manual close then does nothing; only the clear releases it. Each clause
   * pinned, because the pre-latch build opened the valve on arming. */
  EN.command(eng, 'porv_stick', true);
  var tArm = run(eng, 1);
  ckT('porv_stick ARMS without lifting: a shut valve stays shut, stuck reads false',
      tArm.porv_stuck === false && tArm.porv_open === false && eng._pzr.relief_kgs === 0,
      'stuck ' + tArm.porv_stuck + ', open ' + tArm.porv_open);
  EN.command(eng, 'porv_manual', true);
  var tStick = run(eng, 1);
  ckT('the operator lift LATCHES the armed stick and the contract reports it',
      tStick.porv_stuck === true && tStick.porv_open === true, '');
  EN.command(eng, 'porv_manual', false);
  var tHeld = run(eng, 1);
  var PZL = globalThis.RD.pwr2.pressurizer;
  var lawHeld = (PZL.reliefAreas().auto_m2 / 2) * PZL.criticalFlux(eng._pzr.relief_h, eng.sys.P);
  ckT('a manual close does NOT move a latched valve (one valve still passing, at the choked law)',
      tHeld.porv_stuck === true && tHeld.porv_open === true &&
      Math.abs(eng._pzr.relief_kgs - lawHeld) < 1e-9 && eng._pzr.relief_kgs > 0,
      eng._pzr.relief_kgs.toFixed(2) + ' kg/s at ' + (eng.sys.P * 145.04).toFixed(0) + ' psia');
  EN.command(eng, 'block_valve', false);
  var tBlock = run(eng, 1);
  ckT('block_valve isolates the stuck valve', tBlock.block_valve_open === false &&
      eng._pzr.relief_kgs === 0, '');
  EN.command(eng, 'porv_stick', false); EN.command(eng, 'block_valve', true);
  var tClr = run(eng, 1);
  ckT('clearing the failure is the only release: unlatched, shut, no discharge',
      tClr.porv_stuck === false && tClr.porv_open === false && eng._pzr.relief_kgs === 0, '');
  ckT('an unknown command THROWS — one door, spelled right',
      (function () { try { EN.command(eng, 'porv_stik', true); return false; }
                     catch (e) { return /unknown command/.test(e.message); } })(), '');

  /* ---- 2b. A MANUAL SCRAM IS A REACTOR TRIP -------------------------------------------------
   * Both checks REDDED on the pre-fix build (measured 2026-08-19): 'scram' bypassed the RPS
   * (scrammed stayed false, cause null), the turbine kept pulling 100 MWe from a 2 % core, the
   * -240 F/min cooldown drained the pressurizer at 1724 psia and the plant NaN'd at t=54.5 s
   * (#499 thread). Sources: manual trip = Ginna TS Bases B 3.3.1 Fn 1 (ML20339A221); turbine
   * trip on reactor trip = Ginna UFSAR ch15 (ML20339A101), "zero delay is assumed". */
  head('THE PUSHBUTTON  [a manual scram latches the RPS and trips the turbine]');
  EN.command(eng, 'scram', true);
  var tsS = run(eng, 10);
  ckT('scram latches the RPS (cause: manual) and the turbine trips with it, zero delay',
      tsS.scrammed === true && eng.pt.trip_cause === 'manual' &&
      tsS.turbine_tripped === true && tsS.rod_steps === 0,
      'cause ' + eng.pt.trip_cause + ', turbine_tripped ' + tsS.turbine_tripped +
      ', rods ' + tsS.rod_steps);
  tsS = run(eng, quiet ? 120 : 240);
  ckT('...and the tripped plant rides to no-load on the steam dumps, finite',
      isFinite(tsS.pressure_mpa) && tsS.power_pct < 1.0 &&
      /* #508: was the literal 557. The no-load anchor is DC.DUMP.tavg_noload_c and it moved to
       * Ginna\'s 547 degF; the 6 degF band is expressed in degC so the constant is read once. */
      Math.abs(tsS.tavg_c - DC.DUMP.tavg_noload_c) < 6 / 1.8,
      'Tavg ' + (tsS.tavg_c * 1.8 + 32).toFixed(1) + ' degF vs no-load ' +
      (DC.DUMP.tavg_noload_c * 1.8 + 32).toFixed(0) + ', power ' +
      tsS.power_pct.toFixed(2) + ' %, P ' + (tsS.pressure_mpa * 145.04).toFixed(0) + ' psia');

  /* ---- 1c. THE QUIET WIRES (#502 follow-through) --------------------------------------------
   * Three group-A mutations went BLIND the day the IC settled: the relief sink, the
   * level-controller charging hook and the dump-to-relief wire were only ever exercised by
   * the STARTUP RING — the defect's own transient was doing the gate's sensing. A settled
   * plant never lifts a relief, never corrects level, never opens a dump in these rides, so
   * each wire gets a deliberate probe. Bands from a measured healthy/mutated A/B
   * (2026-08-21): dM -136 vs -11 kg · |dDemand| 0.074 vs 0.000 · dump 75.7 vs 0.0 %.
   * (This block's first landing was inside the FIRST grp('D') section — the group order in
   * this file is A, D, B, C, D — where the three grp('A')-scoped replays never ran it and
   * they stayed blind; the group tag on the mutation and the block hosting its probe have
   * to agree, and the blind count is what says so.) */
  head('THE QUIET WIRES  [relief sink, level-to-charging, dump-to-relief — probed, not ridden]');
  var engQ1 = EN.createEngine({});
  run(engQ1, 30);
  var mQ0 = engQ1.sys.M_total;
  EN.command(engQ1, 'porv_stick', true); EN.command(engQ1, 'porv_manual', true);   /* arm + lift */
  run(engQ1, 30);
  ckT('a stuck PORV takes REAL mass out of the loop (the relief sink is connected)',
      engQ1.sys.M_total - mQ0 < -80,
      'M_total ' + (engQ1.sys.M_total - mQ0).toFixed(1) + ' kg over 30 s (sink dropped: -11)');

  /* #563 item 5 — THE RELIEF DEBITS THE LOOP ONCE. The pressurizer removes the discharge
   * from its own regions at the discharge's enthalpy; the loop-side sink then removes the
   * refill mass at the HOT LEG's h. Booked at the discharge enthalpy instead, the energy
   * left twice: measured pre-fix, |residual + relief energy| = 1,062.7 MJ over 300 s of
   * hot-standby relief (post-fix 265.2 MJ, the old
   * enthalpy ledger's own flow-work term). The ride is
   * HOT ZERO POWER on purpose — there the PORV passes ~2,750 kJ/kg steam against a
   * ~1,240 kJ/kg hot leg; at full power the two enthalpies nearly agree and the defect
   * (and this check) go blind. The claim: energy leaves the plant ONLY with the mass
   * that carries it, so the ledger residual must equal minus the relieved stream's own
   * energy. */
  /* THE LEDGER IS STRICT SINCE #857 (2026-12-23). It holds the plant's INTERNAL energy, loop,
   * pressurizer and metal, against ONLY what crosses the plant's boundary. The form before it worked
   * in enthalpy (a flow-work term of ~145 MJ it could not see, so a 250 MJ band) and subtracted the
   * spray's duty as if it left the plant, which is how a destroyed 1.1 MW passed. The two heats the
   * pressurizer hands the hot leg are internal, so they come back out of `heats`. */
  var eaC = RD.core;
  var eaU = function (e) {
    var p = e.pz, U = eaC.internalEnergy(e.sys) + p.m_stm * p.h_stm + p.m_sub * p.h_sub +
                      p.m_sat * p.h_sat - 1000 * e.sys.P * p.V;
    if (p.wall) for (var j = 0; j < p.wall.n; j++) U += p.wall.C * p.wall.T[j];
    return U + ((e._pzSurgeHeat || 0) + (e._pzSprayHeat || 0)) * DT;     /* handed over, landing next step */
  };
  var eaRide = function (e, secs) {
    var A = { ext: 0, spray: 0, reliefKg: 0, reliefE: 0, sinkN: 0, sinkAtHot: 0 };
    var plant0 = S.stepPlant, pz0 = PZ.stepPressurizer;
    S.stepPlant = function (sy, dt, d) {
      var q = -(e._pzSurgeHeat || 0) - (e._pzSprayHeat || 0), hh = 0, k;
      sy.nodes.forEach(function (n) { if (n.id === 'hot_leg') hh = n.h; });
      for (k in (d.heats || {})) q += d.heats[k];
      (d.sources || []).forEach(function (s) {
        if (s.tag === 'aux_spray') { A.hc = d.sources[0].h; q += s.mdot * A.hc; return; }   /* the vessel took it last step, off the cold-leg stream */
        q += (s.mdot || 0) * (s.h || 0);
        if (s.node === 'hot_leg' && s.mdot < 0) { A.sinkN++; if (s.h === hh) A.sinkAtHot++; }
      });
      /* a relief leaves the VESSEL at its own enthalpy, booked below. The loop's sink is the refill
       * that follows it, and at the hot leg's enthalpy that is internal too */
      if (e._pzRelief > 0) q += e._pzRelief * hh;
      var r = plant0(sy, dt, d);
      A.ext += (q - (d.sgDuty || 0) + (r.pumpWork_kW || 0)) * dt + (r.sgRefused_kJ || 0);
      return r;
    };
    PZ.stepPressurizer = function (pz, sy, dt, d) {
      var r = pz0(pz, sy, dt, d);
      A.loss = (A.loss || 0) + (r.ambient_loss_kW || 0) * dt;
      A.ext += ((r.heater_kW || 0) - (r.ambient_loss_kW || 0) - (r.relief_kgs || 0) * (r.relief_h || 0)) * dt;
      A.spray += (r.spray_duty_kW || 0) * dt;
      if (r.aux_spray_kgs > 0) { A.aux = (A.aux || 0) + r.aux_spray_kgs * dt; A.auxE = (A.auxE || 0) + r.aux_spray_kgs * d.charging_h * dt; }
      A.reliefKg += (r.relief_kgs || 0) * dt;
      A.reliefE += (r.relief_kgs || 0) * (r.relief_h || 0) * dt;
      return r;
    };
    var U0 = eaU(e), ax0 = (e._pzAuxKgs || 0) * DT;
    try { run(e, secs); }
    finally { S.stepPlant = plant0; PZ.stepPressurizer = pz0; }
    A.resid = eaU(e) - U0 - A.ext - ((e._pzAuxKgs || 0) * DT - ax0) * (A.hc || 0);   /* the step still in hand */
    return A;
  };
  var MJ = function (kJ) { return (kJ / 1000).toFixed(1) + ' MJ'; };
  var engEA = EN.createEngine({ initial_state: 'hot_zero_power' });
  run(engEA, 30);
  EN.command(engEA, 'porv_stick', true); EN.command(engEA, 'porv_manual', true);
  var eaA = eaRide(engEA, 60);
  ckT('the relief sink is booked at the HOT LEG\'s own enthalpy, every push',
      eaA.sinkN > 100 && eaA.sinkAtHot === eaA.sinkN,
      eaA.sinkAtHot + ' of ' + eaA.sinkN + ' sink pushes at the hot leg\'s h — booked at the ' +
      'DISCHARGE h (~2,700 vs ~1,240 kJ/kg here) the discharge enthalpy leaves twice');
  ckT('the relief debits the plant ONCE: the energy ledger closes',
      eaA.reliefKg > 50 && Math.abs(eaA.resid) < 2000,
      'ledger ' + MJ(eaA.resid) + ' against ' + MJ(eaA.reliefE) + ' relieved, ' +
      eaA.reliefKg.toFixed(1) + ' kg');
  /* #857 — audit #833 F-D4: the vessel paid the spray's condensing duty and nothing received it. */
  var engSP = EN.createEngine({});
  run(engSP, 10);
  EN.command(engSP, 'pzr_spray_manual', 1);
  var spA = eaRide(engSP, 60);
  ckT('the spray\'s condensing duty reaches the loop: the energy ledger closes at full spray (#857)',
      spA.spray > 60000 && Math.abs(spA.resid) < 1000,
      'ledger ' + MJ(spA.resid) + ' against ' + MJ(spA.spray) + ' of spray duty in 60 s (undelivered, ' +
      'the ledger reads minus the duty)');
  /* #973 — pump stopped, the spray IS charging water. It enters the vessel, so it must leave the cold-leg
   * stream: both ledgers, over ten minutes at full demand and full charging, after the coastdown. */
  var engAX = EN.createEngine({ initial_state: 'hot_zero_power' });
  EN.command(engAX, 'pump_trip', true); run(engAX, 200);
  engAX._plcsAuto = false; engAX.cv.chargingDemand = 1;
  EN.command(engAX, 'pzr_heaters_manual', 0); EN.command(engAX, 'pzr_spray_manual', 1);
  run(engAX, 1);
  var axIn = 0, axM0 = engAX.sys.M_total, CVx = RD.cvcs, cv0 = CVx.stepCVCS;
  CVx.stepCVCS = function () { var r = cv0.apply(null, arguments); axIn += (r.net_kgs + (engAX._eccsKgs || 0)) * DT; return r; };
  var axA; try { axA = eaRide(engAX, 600); } finally { CVx.stepCVCS = cv0; }
  ckT('spray from the charging pumps is counted once: the MASS ledger closes over 600 s (#973)',
      axA.aux > 500 && Math.abs(engAX.sys.M_total - axM0 - axIn) < 0.5,
      'sprayed ' + axA.aux.toFixed(0) + ' kg; plant gained ' + (engAX.sys.M_total - axM0).toFixed(2) + ' of ' + axIn.toFixed(2) + ' kg supplied');
  ckT('...and so does the ENERGY ledger',
      Math.abs(axA.resid) < 3000, 'ledger ' + MJ(axA.resid) + ' against ' + MJ(axA.auxE) + ' carried by the spray water');
  var axB = eaRide(engAX, 60);
  /* #855: the heat lost through the insulation leaves the plant ONCE, heaters failed */
  var engLS = EN.createEngine({});
  run(engLS, 10);
  EN.command(engLS, 'pzr_heaters_failed', true);
  var lsA = eaRide(engLS, 600);
  ckT('...and with the heaters failed the heat lost through the insulation leaves the plant once (#855)',
      lsA.loss > 5000 && Math.abs(lsA.resid) < 100,
      'ledger ' + lsA.resid.toFixed(1) + ' kJ against ' + MJ(lsA.loss) + ' lost in 10 min');
  /* PUMPS OFF, FULL SPRAY, 1,500 s (reviewer's ride, 2026-12-23): the hot leg voids and superheats, the vessel fills, and the surge
   * line carries water colder than the hot leg. MEASURED: +1,142 MJ with the outsurge's cooling dropped (hot leg 717 degF, pressure
   * climbing against an open spray); -4.2 with superheated steam arriving at saturation; under 0.5 now at 0.01, 0.02 and 0.05 s. */
  var engNC = EN.createEngine({ initial_state: 'hot_zero_power' });
  run(engNC, 10);
  EN.command(engNC, 'pump_trip', true); EN.command(engNC, 'pzr_heaters_manual', 0); EN.command(engNC, 'pzr_spray_manual', 1);
  /* A FIXTURE STATE, NOT A PLANT STATE, since #973: full LOOP spray with the pumps stopped, which is what voids the leg inside the
   * window. The vessel alone is shown a rotor at speed; the charging pumps' spray is weaker and never gets there. */
  var pzNC = PZ.stepPressurizer;
  PZ.stepPressurizer = function (pz, sy, dt, d) { return pzNC(pz, Object.create(sy, { omega: { value: S.PUMP.w_rated } }), dt, d); };
  var ncA; try { ncA = eaRide(engNC, 1500); } finally { PZ.stepPressurizer = pzNC; }
  ckT('...and over 1,500 s with the pumps off and the spray full open, through a voided hot leg',
      ncA.spray > 1e6 && Math.abs(ncA.resid) < 1000,
      'ledger ' + MJ(ncA.resid) + ' against ' + MJ(ncA.spray) + ' of spray duty, ' + (engNC.sys.P * 145.0377).toFixed(0) + ' psia');
  /* the shell's metal: only the part of it that touches steam or the bottom water exchanges heat, and
   * it must be charged for that part alone. MEASURED on the auxiliary spray ride, metal cooling with
   * the falling pressure: 0.03 kJ off now, 80 to 100 kJ when the whole area was charged. */
  /* the surge line carries heat BOTH ways: two identical plants, one told that cold water left */
  var twoWay = function (kW) {
    var e = EN.createEngine({}); run(e, 1); e._pzSurgeHeat = kW; EN.step(e, DT);
    return eaU(e);
  };
  var swC = twoWay(-50000) - twoWay(0), swH = twoWay(50000) - twoWay(0);
  ckT('...and water leaving the vessel COLDER than the hot leg cools the loop as warmer water heats it',
      Math.abs(swC + 1000) < 20 && Math.abs(swH - 1000) < 20,
      '50 MW for one step: ' + swC.toFixed(0) + ' and +' + swH.toFixed(0) + ' kJ (dropped, the first reads 0)');
  ckT('...and the shell gives up exactly what the water and steam receive: both spray ledgers close to 10 kJ',
      Math.abs(axB.resid) < 10 && Math.abs(spA.resid) < 10,
      'main ' + spA.resid.toFixed(2) + ' kJ, charging ' + axB.resid.toFixed(2) + ' kJ');
  var engQ2 = EN.createEngine({});
  var tsQ0 = run(engQ2, 30);
  var cdQ0 = engQ2.cv.chargingDemand, chQ0 = tsQ0.charging_flow_actual;
  /* ⚠ THIS PROBE WAS HOLLOW UNTIL #645 (2026-09-06), IN TWO WAYS AT ONCE, and only the level
   * re-anchor exposed it. It used to command `letdown` to 1.0 and assert that charging demand
   * MOVED by more than 0.03 in the next 60 s.
   *   (1) THE COMMAND WAS A NO-OP. `cv.letdownOpen` defaults to 1 (pwr2_cvcs createCVCS), so
   *       "drains the vessel" set 1 to 1 and changed nothing. Letdown ran at its normal 12.7 gpm
   *       before and after, and the vessel did not drain: level went 59.46 to 59.21 %.
   *   (2) WHAT IT ACTUALLY MEASURED was the level PI unwinding a CONSTRUCTION OFFSET. The engine
   *       builds the vessel at levelProgram(tavg0) and the plant then settles a little off it;
   *       under the old 291.67 degC knot that left level 0.79 points ABOVE program, and the
   *       integral walking that out moved demand 0.361 to 0.219. Move the knot to 286.11 and the
   *       vessel opens ON program (dev -0.03), the PI has nothing to unwind, and the same probe
   *       reads 0.393 to 0.375 — 0.018, under its own threshold. The check went red on a change
   *       that made the plant MORE correct, which is the signature of an artifact fixture.
   * REPLACED with a stimulus the operator can actually make and a claim with a SIGN. Isolating
   * letdown stops the only outflow; the vessel fills above program; the level controller must
   * CUT charging. MEASURED at both knots (HR10 — the new form has to hold on the OLD plant too,
   * or it is a refit): demand falls 0.361 -> 0.000 at 291.67 and 0.393 -> 0.000 at 286.11 over
   * 120 s, with charging flow 11.0 -> 0.0 and 11.9 -> 0.0 gpm.
   * BOTH HALVES ARE ASSERTED — the demand AND the delivered flow — because the demand alone is
   * satisfied by a variable nothing reads (the dark-wire class). */
  EN.command(engQ2, 'letdown', 0);
  var tsQ1 = run(engQ2, 120);
  /* the note is NULL-SAFE on purpose: under the wire-cut mutation chargingDemand stays at
   * its construction value null, and a .toFixed on it THROWS — which aborts the replay with
   * every already-recorded check green, and the harness reads that as BLIND ("a crash counts
   * as caught" is only true when the crash lands before the first check records) */
  var cdFmt = function (v) { return v === null || v === undefined ? String(v) : v.toFixed(3); };
  /* ⚠ AND THE #645 REWRITE KEPT ONE FOOT IN THE ARTIFACT (#650, 2026-09-06). Its criterion was
   * `(cdQ0 - demand) > 0.25` — a threshold on the SIZE OF THE DROP, and cdQ0 is the demand the
   * PI happens to be carrying 30 s after construction, i.e. the very construction offset the
   * paragraph above says this probe must stop measuring. Measured: cdQ0 was 0.393 when #645
   * wrote it, 0.2631 one day later on the same constants, and 0.2198 once #650 made the
   * construction consistent. The check was standing 5 % above its own threshold and went red on
   * a change that moved the plant CLOSER to its program — the same signature, one rewrite on.
   * ASSERT THE CUT, NOT ITS SIZE: demand goes to zero from a non-trivial start, and the flow
   * follows. Holds at 0.393, at 0.2631 and at 0.2198, all three -> 0.0000. */
  ckT('the level controller CUTS charging when an isolated letdown fills the vessel above ' +
      'program (the hook exists, and its sign is right)',
      engQ2.cv.chargingDemand !== null && cdQ0 !== null &&
      cdQ0 > 0.05 && engQ2.cv.chargingDemand < 0.02 &&
      tsQ1.charging_flow_actual < 0.2 * chQ0,
      'demand ' + cdFmt(cdQ0) + ' -> ' + cdFmt(engQ2.cv.chargingDemand) + ', charging ' +
      (chQ0 * 450000).toFixed(1) + ' -> ' + (tsQ1.charging_flow_actual * 450000).toFixed(1) +
      ' gpm, level ' + tsQ0.pzr_level_pct.toFixed(2) + ' -> ' + tsQ1.pzr_level_pct.toFixed(2) +
      ' % — the claim is the WIRE and its SIGN, not the control law (that is ' +
      'run_pwr2_pressurizer\'s)');
  var engQ3 = EN.createEngine({});
  run(engQ3, 30);
  EN.command(engQ3, 'turbine_trip', true);
  EN.command(engQ3, 'scram', true);   /* the trip carried the scram until #933: the same ride as before */
  var dumpQ = 0, steamQ = 0, tsQ = null;
  for (var q3 = 0; q3 < 30 / DT; q3++) {
    tsQ = EN.step(engQ3, DT);
    if (tsQ.steam_dump_valve_pct > dumpQ) dumpQ = tsQ.steam_dump_valve_pct;
    if (tsQ.steam_pressure_mpa > steamQ) steamQ = tsQ.steam_pressure_mpa;
  }
  ckT('a turbine trip OPENS the dumps — demand reaches the relief valves, steam stays bounded',
      dumpQ > 30 && steamQ < 7.75,
      'dump max ' + dumpQ.toFixed(1) + ' %, steam max ' + (steamQ * 145.04).toFixed(0) + ' psia');

  }

  if (grp('D')) {
  /* ---- 3. THE CALLER-HALF OF HR5 ------------------------------------------------------------ */
  head('THE CALLER\'S HALF  [the RPS reports; THIS file inserts the rods]');
  var eng2 = EN.createEngine({});
  run(eng2, quiet ? 60 : 120);
  EN.command(eng2, 'break_open', { area_m2: 0.004, node: 'cold_leg' });
  /* 30 s: the trip (lo_pzr 1775 psia) and SI (1715) both latch inside ~5 s on a 40 cm2 break —
   * the CALLER-HALF claim needs the latching window, not the endgame. Riding deeper finds a
   * REAL engine defect outside this gate's subject: with the FULL lineup (ECCS + CVCS fighting
   * the blowdown) the plant oscillates h between the envelope walls near-but-not-AT the floor
   * (~0.115 MPa) and NaNs at ~68 s — the #487 class at a pressure the beyond-model latch's
   * flooredLow condition cannot see. Filed as #499; not this gate's to fix. */
  var tsB = run(eng2, 30);
  ckT('a 40 cm2 break trips the plant and the FACADE scrams the rods, uncommanded',
      tsB.scrammed === true && tsB.rod_steps === 0 && eng2.pt.trip_cause !== null,
      'trip on ' + eng2.pt.trip_cause + ', rods ' + tsB.rod_steps + ' — pwr2_protection only ' +
      'reports; the caller half lived nowhere until this file');
  /* ⚠ #543's BACKPRESSURE WIRING, ASSERTED DIRECTLY (added #574). Two mutations that had been
   * caught for weeks — the frozen-constant backpressure and the severed containment stash —
   * went BLIND when the metal walls moved the ride's trajectory: they were only ever caught
   * incidentally, by trajectory checks that happened to diverge. That is the standing trap
   * about a NEIGHBOUR's change blinding a mutation, and the repair is not to restore the old
   * trajectory but to assert the WIRING, which no trajectory can take away.
   * The break sees LIVE containment pressure, one step behind, and containment is pressurising:
   * a frozen constant or a severed stash both fail this outright. */
  ckT('the break sees LIVE containment pressure, one step behind — not a frozen constant (#543)',
      eng2._ctP !== undefined && eng2._ctP > 0.1082 &&
      Math.abs(eng2._ctP - tsB.containment_pressure_mpa) < 1e-9,
      'stash ' + (eng2._ctP === undefined ? 'UNDEFINED' : eng2._ctP.toFixed(5)) +
      ' MPa against containment ' + tsB.containment_pressure_mpa.toFixed(5) +
      ', up from the 0.1082 initial condition — the coolant climbs a REAL gradient');
  /* ⚠ ONE STEP BEHIND, NOT EQUAL — the stash is a one-step-lag carrier by design, so the break
   * used the PREVIOUS step's containment pressure and an exact comparison fails by 8e-5. The
   * claim is that it used a LIVE one: far off the 0.1082 MPa default it falls back to, and
   * within a single step's containment rise of the current value. */
  ckT('...and the break ACTUALLY USED it — the stash reaching the door, not just existing',
      eng2._brkBackP !== undefined && eng2._brkBackP > 0.15 &&
      Math.abs(eng2._brkBackP - eng2._ctP) < 5e-3,
      'break discharged against ' +
      (eng2._brkBackP === undefined ? 'NOTHING' : eng2._brkBackP.toFixed(5)) + ' MPa, stash ' +
      eng2._ctP.toFixed(5) + ', default 0.10820 — a stash that is set and never passed is the ' +
      'dark wire again');

  /* ---- #543: THE BREAK SEES LIVE CONTAINMENT PRESSURE. Against the frozen 1.0 psig
   * constant, a sev-1 LOCA's containment passed RCS pressure at 995 s and the hole KEPT
   * FLOWING — 12,857 kg moved up a 19.6 psi adverse gradient by 1800 s. Coupled, the two
   * approach equilibrium and the gradient never inverts. The invariant is checked every
   * step because it is the effect, not the wire: both the reverted ternary and a severed
   * stash reproduce the adverse flow well inside this ride. ---- */
  var engBP = EN.createEngine({});
  run(engBP, quiet ? 10 : 30);
  EN.command(engBP, 'break_open', { area_m2: 0.002, node: 'cold_leg' });
  var bpN = Math.round(1200 / DT), bpAdverse = 0, bpWorst = 0, bpTs = null;   /* adverse hit at 995 s pre-fix */
  var bpPeak = 0, bpPeakT = 0;                       /* #784 — see the precondition note below */
  for (var bpI = 0; bpI < bpN; bpI++) {
    bpTs = EN.step(engBP, DT);
    if (bpTs.containment_pressure_mpa > bpPeak) {
      bpPeak = bpTs.containment_pressure_mpa; bpPeakT = (bpI + 1) * DT;
    }
    /* ⚠⚠ THE GRADIENT IS GRADED AT THE INSTANT THE FLOW WAS COMPUTED, NOT AT THE END OF
     * THE STEP (#588). This read `bpTs.containment_pressure_mpa - bpTs.pressure_mpa` -- the
     * END-of-step RCS pressure -- against a leak the break computed MID-step, and the two are
     * different plants. It was an invisible defect for as long as the intra-step pressure
     * motion stayed small beside the gradient, and #588's heat-exchange limiter moved the ride
     * into a 1.4 %-inventory regime where it does not. MEASURED on this exact ride, working
     * tree, t = 514.18 s: the break computed its flow against 70.08 psia of containment at an
     * RCS pressure of 220.87 psia -- +150.8 psi of driving head -- and the step ENDED at
     * 45.53 psia, so the old expression scored +47.8 psi of `adverse flow` on a step that
     * discharged downhill the whole time. Six such steps of 60,000, none of them adverse.
     * THE FLOW WAS NEVER ADVERSE AND THAT IS MEASURED, NOT ARGUED: instrumenting every one of
     * the 26,580 calls in which the break moved mass, the MINIMUM driving head was +10.10 psi
     * (0.0697 MPa) at t = 514.40 s. `pwr2_break`'s `dP > 0` was never once bypassed.
     *
     * ⚠ IT IS STILL THE EFFECT, NOT THE WIRE, and it still reds under both #543 mutations --
     * which is the whole point of grading a gradient rather than asserting `dP > 0`, a
     * tautology the frozen constant satisfies at every pressure. `_brkP` is the RCS pressure
     * the break saw and `containment_pressure_mpa` is the building's, one step apart, and
     * THAT lag is negligible where the RCS's is not: measured over t = 500-540 s on this ride
     * the building moves 0.24 psi in 2,000 steps, 1.2e-4 psi a step, against the RCS's 175 psi
     * in one. With the backpressure frozen or the stash severed the hole keeps flowing after
     * the building passes the RCS, and that is what this counts.
     *
     * VALIDATED ON BOTH PLANTS (HR10), 1200 s, 0.002 m2 cold leg, the two #543 mutations:
     *
     *     plant                    clean      frozen constant     severed stash
     *     a33a9685 (HEAD)          0/60000    0/60000  BLIND      0/60000  BLIND
     *     this tree                0/60000    17  RED             17  RED
     *
     * ⚠ THE OLD FORM WAS BLIND ON HEAD TOO -- 0 adverse under BOTH mutations, and the end
     * clause passed as well, so on a33a9685 this check could not red for either defect it
     * exists to catch. The trajectory is why: with the backpressure frozen HEAD's containment
     * peaks at 71.5 psia and its RCS never falls below 103.6, so the gradient never inverts
     * for the count to see. The limiter's deeper depressurization is what gives it teeth back.
     * The two WIRING checks above (`_ctP` live, `_brkBackP` used) are what actually held those
     * mutations in the meantime; this is the effect-level third guard, working again.
     *
     * ⚠ A SEVERED `_brkP` REDS THIS, it does not go quiet: the fallback is the OLD end-of-step
     * pressure, which on this ride scores 6 of 60,000 (worst +47.8 psi). Measured, same run. */
    var bpRcs = engBP._brkP === undefined ? bpTs.pressure_mpa : engBP._brkP;
    var bpGap = bpTs.containment_pressure_mpa - bpRcs;
    if (bpGap > 1e-6 && engBP.brk && bpTs.leak_flow > 0) {
      bpAdverse++;
      if (bpGap > bpWorst) bpWorst = bpGap;
    }
  }
  /* ⚠ THE PRECONDITION TRACKS THE PEAK, NOT THE LAST SAMPLE (#784). It read
   * `bpTs.containment_pressure_mpa > 0.5` — the value at 1200 s — and that WAS the peak, for
   * as long as containment could do nothing but climb. Spray and the fan coolers turn it over,
   * so the end sample now measures the RECOVERY and the clause reported "containment never
   * pressurised" about a ride whose containment reached 55.7 psig. MEASURED both ways on this
   * exact ride (0.002 m2 cold-leg break, 1200 s, engine-direct):
   *
   *     build            adverse steps   ctmt PEAK                       ctmt at 1200 s
   *     pre-#784             0/60000     0.6888 MPa (99.9 psia) @1200s   99.9 psia (climbing)
   *     #784 built           0/60000     0.4852 MPa (70.4 psia) @349.0s  58.3 psia (falling)
   *
   * ⚠ THE INVARIANT ITSELF NEVER MOVED and is not what was failing: 0 adverse steps of 60,000
   * on BOTH builds. Only the precondition is re-cut, and it is re-cut to the quantity it always
   * meant — "containment really did pressurise, so the gradient COULD have inverted".
   *
   * ⚠ BANDED ON THE SOURCED 30 psig HIGH-HIGH (0.3081 MPa absolute, WTSM 12.3 / ML11223A310),
   * not on a round 0.5 and not on either measurement. A band cut to fit the new peak would be a
   * refit; this one PASSES ON BOTH BUILDS — 0.6888 unmitigated, 0.4852 mitigated — which is
   * what makes it a better check rather than the same check refitted (HR10). It is also the
   * only number on this plant that MEANS "pressurised": it is the setpoint at which the
   * building's own mitigation is called for. */
  var BP_HIHI_MPA = 0.3081;              /* 30 psig absolute — WTSM 12.3, the hi-hi actuation */
  ckT('a full LOCA blowdown NEVER discharges up the pressure gradient (live backpressure)',
      bpAdverse === 0 && bpPeak > BP_HIHI_MPA &&
      /* ⚠ THE END CLAUSE IS "THE HOLE IS SHUT, OR THE RCS IS STILL ABOVE THE BUILDING" --
       * IT WAS THE SECOND HALF ALONE, AND THAT HALF PINNED A BIFURCATION (#543, #588). Swept
       * five ulps of the initial RCS pressure on this ride, working tree: the per-step count
       * above reads 0 of 60,000 on ALL SIX branches, but the bare `RCS >= containment` end
       * sample PASSES on +0/+3/+4 and FAILS on +1/+2/+5 -- it was green on the nominal branch
       * by luck of the branch, not because the plant held an invariant. On those three the
       * ride ends with `leak_flow` at exactly 0.000000 and the RCS at 35.9 psia (0.2475 MPa)
       * under a 70.3 psia (0.4847 MPa) building: the hole is SHUT, `pwr2_break`'s `dP > 0`
       * refused it, and the RCS then fell further on its own. A shut hole under a higher
       * building is not coolant climbing a gradient -- it is the guard working.
       * IT IS NOT LOOSENED: with the backpressure frozen or the stash severed the ride ends
       * at 0.3 psia RCS against 71.1 psia of containment WITH THE HOLE STILL FLOWING
       * (leak 0.000312 kg/s), so this clause reds on both mutations, as it did before. Six of
       * six branches PASS clean; both mutations FAIL. */
      (bpTs.leak_flow === 0 ||
       bpTs.pressure_mpa >= bpTs.containment_pressure_mpa - 1e-6),
      bpAdverse + ' adverse-flow steps of ' + bpN + ' (worst +' +
      (bpWorst * 145.038).toFixed(1) + ' psi); ctmt peaked ' +
      (bpPeak * 145.038).toFixed(1) + ' psia at ' + bpPeakT.toFixed(1) + ' s (past the ' +
      (BP_HIHI_MPA * 145.038).toFixed(1) + ' psia hi-hi); ends RCS ' +
      (bpTs.pressure_mpa * 145.038).toFixed(1) + ' vs ctmt ' +
      (bpTs.containment_pressure_mpa * 145.038).toFixed(1) +
      ' psia (the break last saw ' +
      (engBP._brkP === undefined ? 'NOTHING' : (engBP._brkP * 145.038).toFixed(1)) +
      ') — the frozen constant gave 88.0 vs 95.6 at 1200 s with the hole still flowing');
  ckT('...and the SI latch STARTS the ECCS lineup, uncommanded',
      eng2.pt.si === true && eng2.ec.hhsiRunning === true && eng2.ec.lhsiRunning === true,
      'SI on ' + eng2.pt.si_cause);
  ckT('...and the plant is finite through the latching window, ECCS answering',
      isFinite(tsB.pressure_mpa) && isFinite(tsB.fuel_temp_c) &&
      tsB.core_inventory_pct > 30,
      (tsB.pressure_mpa * 145.04).toFixed(0) + ' psia, inventory ' +
      tsB.core_inventory_pct.toFixed(1) + ' % at 30 s');
  /* #499 first instance, now GUARDED: ridden deeper, the near-floor h-oscillation (nodes
   * pinned on BOTH envelope walls at once) must latch beyond_model and hold — the pre-guard
   * build threw NaN out of pwr2_damage at t = 68.5 s. Measured post-guard: latches 46.9 s. */
  var latchA = false, threwA = null, qoxSeen = false, nonFiniteA = 0;
  try {
    for (var kk = 0; kk < 180 / DT; kk++) {
      /* ⚠ THE EMERGENCY INJECTION IS STOPPED FOR THIS RIDE (#518), and it has to be for the
       * check below to mean what it says. Until #518 this fixture reached the 0.1 MPa floor
       * WITH injection running — but that blowdown was a donor-cell transport instability, not
       * a plant running out of water, and once the ring sub-steps the injection does its job:
       * measured, the same break now sits at 62.9 psia and alive at 600 s. A latch check that
       * passed only because the transport was unstable was testing the defect, not the guard.
       * Stop the injection and the plant genuinely runs dry — latch at 171.8 s at the floor,
       * finite — so the guard is still reachable, still tested, and now for the right reason. */
      eng2.ec.hhsiRunning = false; eng2.ec.lhsiRunning = false;
      if (eng2.ec.acc) eng2.ec.acc.valve_open = false;
      tsB = EN.step(eng2, DT);
      /* EVERY STEP, not just the last (2026-08-28) — the filed defect's NaN appeared MID-RIDE
       * at 68.5 s, so an end-of-ride finiteness test could only ever see it by luck. */
      if (!isFinite(tsB.pressure_mpa) || !isFinite(tsB.fuel_temp_c)) nonFiniteA++;
      /* the oxidation WIRING's designed observable: once the damage layer reports heat, the
       * reactor must RECEIVE it next step (eng._Qox is that wire). Chaos used to catch the
       * zeroed-wire mutation incidentally; this sees it deterministically. */
      if (eng2.dm && eng2._Qox > 0) qoxSeen = true;
      if (eng2.sys.beyond_model) { latchA = true; break; }
    }
  } catch (eA) { threwA = eA.message; }
  ckT('...ridden deeper the plant DECLARES beyond-model and holds — no NaN (#499)',
      /* EITHER guard family may latch. Measured (2026-08-20g): since the RPS moved to
       * instruments this trajectory's escape is a KINETICS RUNAWAY (power 7.5e51 while every
       * node h sits inside the envelope — no clamp, no floor pin, so no inner latch), and the
       * facade screen is the guard family that covers it. A `!_dead` condition here asserted
       * inner-only and redded on the clean build. The guard MUTATIONS stay discriminated by
       * their other observables (maxStep pins the root-jump; the SI/finite checks move).
       * RE-MEASURED 2026-08-26 (#515 Build 3): the runaway was the two-phase moderator
       * REFERENCE (+6,400..6,800 pcm at 700 ppm) riding a thermodynamic event; with the
       * reference liquid the reactivity stays at -20,000 pcm and the INNER guard latches with
       * the blowdown at the 0.1 MPa floor (this fixture 199.6 s, P 14.5 psia; the facade probe
       * with a 120 s settle 79.6 s) — the latch stands, the family moved.
       * RE-MEASURED AGAIN 2026-08-26 (#518): that blowdown was the transport instability. With
       * the ring sub-stepped the plant no longer reaches the floor on injection at all (600 s,
       * 62.9 psia, alive), so the fixture now stops the injection above and latches at 171.8 s
       * on a plant that has actually run out of water. THE CHECK IS UNCHANGED — only the
       * condition it is asserted under, which is the point: the guard was never the defect. */
      /* RE-SCOPED 2026-08-28 (#543): the claim is NEVER NaN, NOT "latches by second 180".
       * This fixture BIFURCATES, and it is a cliff rather than a drift — perturbing the break
       * area by 1..16 ulp latches at exactly 160.0 s every time, and by 32 ulp the plant never
       * latches at all and stabilizes finite at 100.6 psia out to 900 s. A last-bit difference
       * therefore decides the BRANCH, which is why this passed here at 160.0 s and failed on
       * the CI runner (a different platform and Node build) at the full window with the plant
       * sitting finite at 110.9 psia — the other side of the same cliff. Neither branch is a
       * defect: one runs dry and says so, one equilibrates against a containment that is now
       * allowed to push back (that is #543's fix). What the filed defect DID do is go
       * non-finite mid-ride at 68.5 s, so finiteness at every step is the discriminating
       * claim and is strictly stronger than the old end-of-ride test. The latch MECHANISM is
       * pinned deterministically, with its own mutations, on hand-built fixtures in
       * run_pwr2_core — it does not need a chaotic full-plant ride to be tested. */
      threwA === null && nonFiniteA === 0 &&
      isFinite(tsB.pressure_mpa) && isFinite(tsB.fuel_temp_c),
      threwA ? ('THREW: ' + threwA.slice(0, 60)) :
      (nonFiniteA + ' non-finite steps; ' +
       (latchA ? 'latched at ' + tsB.sim_time_s.toFixed(1) + ' s' : 'stabilized, no latch') +
       ', P ' + (tsB.pressure_mpa * 145.04).toFixed(1) + ' psia — the pre-guard build went ' +
       'NaN out of pwr2_damage at 68.5 s, which is what this reds on'));
  ckT('...and the oxidation heat the damage layer reported REACHED the reactor on the way down',
      qoxSeen, 'eng._Qox > 0 observed during the ride — the wiring, seen directly');

  /* ---- 3c. THE RHR ALIGN, THROUGH THE PLANT (#507 wave 2) -----------------------------------
   * A 60 cm2 cold-leg break (20 before #946: the choked break takes 577 s to pass the permissive at 20 cm2 and
   * 146 s at 60, MEASURED) depressurizes below the sourced 425 psig suction permissive; the
   * align door opens the valve and the module's heats map MERGES into stepPlant (it used to
   * feed only true_state — an aligned system removed exactly zero heat, the Q4 orphan the
   * #458 ruling names). TRAJECTORY RE-MEASURED (#510 batch 1): with reverse SG transfer
   * signed instead of |Q|-removed, the hot secondary now SLOWS the blowdown — real
   * small-break physics — so the permissive crossing moved ~74 s → 187.5 s. Measured A/B at
   * t = 200.0 s: aligned tavg 205.7 degC vs secured 257.0 — the 51 degC gap is the wiring, and
   * that GAP is what the merge-dropped mutation reds against (its removed_kJ ledger still
   * climbs; only the PLANT tells the truth). Both legs are now RUN, not quoted — see the note
   * on the check itself for what a pinned absolute cost here. */
  head('THE RHR ALIGN  [below the 425 psig permissive, the heat actually leaves the loop]');
  var engR = EN.createEngine({});
  run(engR, 10);
  /* ISOLATE THE ACCUMULATOR FIRST (#511) — the sourced cooldown step (Ginna TS Bases
   * B 3.5.1: the isolation valves are closed for "RCS cooldown and depressurization
   * without discharging the accumulators"). Left open, the tank dumps into this fixture's
   * blowdown at ~650 psig, re-pressurizes the loop and breaks the alignment — which is
   * EXACTLY why the real procedure closes it, so the fixture does what the operator does.
   * The engine door is used directly: at this point the fixture is still >1600 psig and
   * the shell's administrative lock would (correctly) refuse the shell command. */
  engR.ec.acc.valve_open = false;
  EN.command(engR, 'break_open', { area_m2: 0.006, node: 'cold_leg' });
  var tsR = null, tR = 0, alignedR = false;
  while (tR < 200.001) {
    tsR = EN.step(engR, DT); tR += DT;
    /* RETRY until the valve lands (#510 M-2): the door reads the INDICATED channel now,
     * which lags ~0.5 s behind a fast blowdown — a one-shot command exactly at the true
     * 420 psig crossing met an indicated ~425 and was silently refused for ever. An
     * operator holds the switch; so does the probe. */
    if (!alignedR && (engR.sys.P * 145.038 - 14.7) < 420) {
      EN.command(engR, 'rhr_align', true); alignedR = engR.rh.valve_open === true;
    }
    if (engR.sys.beyond_model) break;
  }
  /* THE SECURED COMPANION, RUN HERE RATHER THAN QUOTED FROM PROSE (#588, 2026-09-22).
   *
   * This check's plant half was the PINNED ABSOLUTE `tavg_c < 230`, sitting 24.3 degC under a
   * measured 205.7 with the secured reference written only in the comment above. The #588
   * steam-generator primary-film term moved the aligned ride to 182.5 degC -- legitimately, and
   * symmetrically: on this fixture the SG is HOTTER than the primary and is SLOWING the
   * blowdown (the note above says so), so degrading the tube-side film degrades the REVERSE
   * transfer too and the primary cools faster. Margin went 24.3 -> 47.5 degC and the
   * merge-dropped mutation landed inside the band: **BLIND, on a gate that had caught it since
   * #507 wave 2.** A neighbour's change blinding a mutation is the documented trap; the band was
   * the thing that aged, not the claim.
   *
   * SO THE CLAIM IS ASSERTED AS THE DIFFERENCE IT ALWAYS WAS. `removed_kJ` is the RHR module's
   * OWN ledger and climbs whether or not the heats map ever reaches the plant -- that is exactly
   * the Q4 orphan -- so only a PLANT-to-PLANT comparison can speak. The secured leg is the same
   * fixture with the align never commanded.
   *
   * NOT REFITTED, and validated on the OLD behaviour (HR10): with the #588 term severed this
   * pair measures 205.7 aligned against 257.0 secured, a 51.3 degC gap, and passes the same
   * 25 degC bar. With the term it is 182.5 against a secured leg measured in the same run. Under
   * the merge-dropped mutation the two legs are the SAME PLANT and the gap goes to ~0, which is
   * the only thing this bar has ever been about. */
  var engRS = EN.createEngine({});
  run(engRS, 10);
  engRS.ec.acc.valve_open = false;
  EN.command(engRS, 'break_open', { area_m2: 0.006, node: 'cold_leg' });
  var tsRS = null, tRS = 0;
  while (tRS < 200.001) {
    tsRS = EN.step(engRS, DT); tRS += DT;
    if (engRS.sys.beyond_model) break;
  }
  var rhrGap = tsRS.tavg_c - tsR.tavg_c;
  /* THE GAP IS THE PLANT'S STORED ENERGY, WATER AND METAL, NOT Tavg (#858/#859, 2026-12-09).
   * The old 25 degC Tavg bar was mostly reading HOT-LEG SUPERHEAT: on the plant with no vessel
   * head flow the secured leg's hot leg dries at ~155 s and reads 253.5 degC against a
   * saturated 190.5 degC cold leg at 200 s, while the aligned leg's exchanger keeps it saturated. The two
   * plants' saturation temperatures were only 6.7 degC apart; 31.6 of the 38.3 was half the
   * superheat. The head's water now flashes into the loop, so the secured hot leg stays
   * saturated to ~190 s (207.6 against 198.2) and the Tavg gap reads 11.7 with MORE heat gone.
   * Measured: 392 MJ apart on the old plant, 667 on this one, and 0 with the merge dropped. */
  var uGapMJ = (RD.core.internalEnergy(engRS.sys) - RD.core.internalEnergy(engR.sys)) / 1000;
  ckT('aligned below the permissive: valve open, mode rhr, real energy removed, and the plant ' +
      'HOLDS LESS HEAT THAN THE SAME PLANT SECURED -- the merge reaching stepPlant, not the ledger',
      alignedR && engR.rh.valve_open === true && tsR.eccs_mode === 'rhr' &&
      engR.rh.removed_kJ > 50000 && uGapMJ > 200 && rhrGap > 0,
      'stored energy ' + uGapMJ.toFixed(0) + ' MJ below secured at t=200 (bar 200); tavg ' +
      tsR.tavg_c.toFixed(1) + ' degC against ' + tsRS.tavg_c.toFixed(1) + '; removed ' +
      (engR.rh.removed_kJ / 1000).toFixed(0) + ' MJ, mode ' + tsR.eccs_mode);
  /* the door refuses an at-power align (the 425 psig permissive), and the autoclose is the
   * valve hardware: a valve forced open above 585 psig shuts on the next step */
  var engR2 = EN.createEngine({});
  run(engR2, 2);
  EN.command(engR2, 'rhr_align', true);
  var refusedAtPower = engR2.rh.valve_open === false;
  engR2.rh.valve_open = true;
  EN.step(engR2, DT);
  ckT('the door refuses an at-power align, and the 585 psig autoclose shuts a forced valve',
      refusedAtPower && engR2.rh.valve_open === false,
      'align at ~2220 psig refused (permissive 425); forced-open valve autoclosed in one step');

  }

  if (grp('B')) {
  /* ---- 2c. A TURBINE TRIP THROUGH THE DOOR ---------------------------------------------------
   * The P-9 reactor trip was removed (owner, 2026-12-10, #933): the turbine goes, the reactor
   * stays at power. */
  head('A TURBINE TRIP THROUGH THE DOOR  [the turbine trips, the reactor does not]');
  var eng4 = EN.createEngine({});
  run(eng4, quiet ? 60 : 120);   /* the boron/xenon regime settle. (An older note here said
                                  * the margin check needed this to ride OUT the startup ring
                                  * — margin 0.013 at t = 5 s; since #502 the IC opens on its
                                  * split and the margin reads ~0.31 from the first seconds) */
  /* the delta-T pair's WIRING half (their setpoint logic is run_pwr2_protection's): the
   * facade computes delta_t_frac and tavg_c, so the rows must be AVAILABLE with a sane
   * at-power margin — measured 0.305 at the settled design point, ~0.29 this early. */
  var fRep = null;
  eng4.rpsReport.functions.forEach(function (f) { if (f.id === 'ot_delta_t') fRep = f; });
  /* the NOTE tolerates an unavailable row (#510 LOW): with the delta-T wire cut the row
   * reads available:false and margin undefined — the old note's .toFixed(3) THREW while
   * formatting, so the wire-cut mutation was "caught" by a TypeError with zero checks
   * recorded instead of by THIS check going red (the 2026-08-21 note-string crash class,
   * back for a second visit) */
  ckT('overtemperature delta-T is LIVE through the facade wiring, margin at power ~0.3',
      fRep !== null && fRep.available === true &&
      typeof fRep.margin === 'number' && fRep.margin > 0.15 && fRep.margin < 0.45,
      fRep === null ? 'row missing'
        : fRep.margin === undefined ? ('available ' + fRep.available + ', margin undefined')
        : ('margin ' + fRep.margin.toFixed(3)));

  EN.command(eng4, 'turbine_trip', true);
  var ts4 = run(eng4, 5);
  ckT('a turbine trip at 100 % leaves the reactor up, 5 s on (#933)',
      eng4.tb.tripped === true && ts4.scrammed === false && eng4.pt.reactor_trip !== true,
      'cause ' + eng4.pt.trip_cause + ', scrammed ' + ts4.scrammed);
  /* ---- 2d. HARD RULE 1'S PAYOFF: THE RPS BELIEVES THE INSTRUMENTS ---------------------------
   * Fail the pressure channel LOW on a HEALTHY plant: the RPS must trip and inject on the
   * lying channel (measured: lo_pzr_press + SI within seconds, true pressure untouched at
   * ~2224 psia until the trip's own contraction moves it). To test an HR1 wiring you have to
   * FAIL the channel — a healthy instrument is indistinguishable from truth (#220's lesson,
   * and the reads-truth mutation is exactly the wiring this check exists to red). */
  head('THE LYING CHANNEL  [a failed-low pressure channel trips a healthy plant]');
  /* a FRESH plant — eng4's turbine is tripped by now, and this check's whole point is that the
   * PLANT is healthy while the channel lies */
  var eng5 = EN.createEngine({});
  run(eng5, quiet ? 20 : 60);
  /* THE LADDER'S WIRE, probed with a HIGH lie. A LOW lie cannot discriminate whenever true
   * pressure sits at or below the setpoint — the truth-fed ladder has the heaters
   * legitimately full there too, which kept the wire-cut mutation blind through two fixture
   * attempts (originally via the startup dip's ~330 s at −72 psi; the settled IC (#502)
   * still parks a few psi under the setpoint, so the asymmetry stands). Spray and the PORV
   * answer only a HIGH error: on the lie they open; on truth they cannot. */
  EN.command(eng5, 'instrument_fail', { id: 'primary_pressure', mode: 'high' });
  var tsH = run(eng5, 1);
  ckT('...and SPRAY + PORV open on a HIGH lie, pre-trip (the ladder reads the instrument)',
      tsH.spray_flow_pct > 50 && tsH.porv_open === true,
      'spray ' + tsH.spray_flow_pct.toFixed(0) + ' %, PORV ' + tsH.porv_open +
      ' — true P below the setpoint the whole time');
  EN.command(eng5, 'instrument_restore', 'primary_pressure');
  EN.command(eng5, 'reset_protection', true);   /* hi_pzr may have latched on the railed lie */
  run(eng5, quiet ? 5 : 10);
  var trueP = eng5.sys.P;
  EN.command(eng5, 'instrument_fail', { id: 'primary_pressure', mode: 'low' });
  run(eng5, 10);
  ckT('the RPS trips and injects on the LYING channel, the plant itself healthy',
      eng5.pt.reactor_trip === true && eng5.pt.trip_cause === 'lo_pzr_press' &&
      eng5.pt.si === true && trueP > 14.5,
      'cause ' + eng5.pt.trip_cause + ', SI ' + eng5.pt.si + ', true P was ' +
      (trueP * 145.04).toFixed(0) + ' psia when the channel failed');

  /* the DUMP side of the switchover: a lying-high Tavg opens the dumps on a healthy plant —
   * and the common-mode tail is DECLARED, not hidden: the same lumped channel feeds OTdT,
   * whose setpoint collapses on the railed reading, so the plant also trips (the TS Bases'
   * own control/protection-interaction discussion; a real plant's 2/4 channel logic keeps a
   * single failure from doing this, and this model has one lumped channel per parameter). */
  /* The dump controller's wire, seen through a STUCK channel — measured: a fail-high lie
   * cannot discriminate here (OTdT trips on the same railed channel within 2 s and the C-8
   * controller then opens the dumps with or without the Tavg wire; the pre-trip window is
   * shorter than C-7's arming). A STUCK channel through a turbine trip is the clean case:
   * C-8 chases the stuck 578 degF reading and drags the TRUE plant below the no-load program
   * until P-12 (#893), the middle of three gauges, shuts the dump at 543 degF (it ran on to 406
   * before) — where the wire-cut mutant walks honestly to ~555 and P-12 has nothing to hold. */
  var eng6 = EN.createEngine({});
  run(eng6, quiet ? 20 : 60);
  EN.command(eng6, 'instrument_fail', { id: 'tavg', mode: 'stuck' });
  EN.command(eng6, 'turbine_trip', true);
  EN.command(eng6, 'scram', true);   /* the trip carried the scram until #933: the same ride as before */
  var ts6, heldP12 = false;
  for (var i6 = 0; i6 < 24; i6++) { ts6 = run(eng6, 10); heldP12 = heldP12 || !!eng6._dcr.p12; }
  var eng6b = EN.createEngine({}), lowP12 = false;
  EN.command(eng6b, 'instrument_fail', { id: 'tcold', mode: 'low' });
  EN.command(eng6b, 'turbine_trip', true);
  for (i6 = 0; i6 < 4; i6++) { run(eng6b, 5); lowP12 = lowP12 || !!eng6b.dc.lowTavg; }
  ckT('a STUCK Tavg channel drives the dumps until P-12 shuts them, and one leg failed low does not (#893)',
      heldP12 && !lowP12 && (ts6.tavg_c * 1.8 + 32) > 530 && (ts6.tavg_c * 1.8 + 32) < 550,
      /* #646: the note used to name a literal 557 program. Read the constant — #508 moved it. */
      'true Tavg ' + (ts6.tavg_c * 1.8 + 32).toFixed(1) + ' degF vs the ' +
      (DC.DUMP.tavg_noload_c * 1.8 + 32).toFixed(0) + ' program, dumps ' +
      ts6.steam_dump_valve_pct.toFixed(0) + ' % chasing a reading stuck at ' +
      (eng6.ins.reading.tavg * 1.8 + 32).toFixed(1));

  }

  if (grp('C')) {
  /* ---- 2e. THE RUNBACK AND THE ROD STOP (ch7 sec 7.2.3.2.1, the full sourced loop) ---------
   * A quasi-static dilution (-1 ppm per 5 s of the CVCS's own boron field — a STEP of any
   * size prompt-jumps power into the hi-flux trip, measured at -15 ppm already) walks the
   * OTdT margin into the 3 % band at ~+193 s. Then the sourced sequence: the runback nibbles
   * the turbine, the rod stop refuses OUTWARD motion, and the operator's "appropriate
   * adjustments" (rods IN — always allowed) BUY TIME against the trip. Measured plant identity,
   * recorded: the runback's load cut raises Tavg ~1.1 degF/MWe (the load-follow character) and
   * erodes the setpoint via K3 faster than the delta-T term recovers, so the runback buys the
   * operator TIME on this plant; it does not buy an equilibrium. That is the source's own
   * framing, measured. Until #647 the operator's insertion did avoid the trip outright — on a
   * plant standing 2.4 degF below its own design Tavg, i.e. below OTdT's own T'. See the
   * measurements at the last check in this block. */
  head('THE RUNBACK  [3 % from the OTdT trip: nibble the turbine, hold the rods, buy time]');
  var eng7 = EN.createEngine({});
  /* ⚠ 60 s ON BOTH RIDES (2026-09-25, workbench-h): the quiet ride's 30 s settle was a CLIFF.
   * With the pressurizer's layer-mixing term (tau_mix_s 600 s), the rods-IN plant settled 30 s
   * trips OTdT +19.3 s after onset (pressure 11 psi lower, power +1.6 % at +18 s) — and settled
   * 20 / 25 / 35 / 40 / 50 / 60 / 70 / 90 s it does not trip in 240 s; without the term no
   * settle trips. One isolated point on the replay ride, not the claim: the fixture moved off
   * it, the check untouched. */
  run(eng7, 60);
  var onset7 = false, ts7 = null;
  for (var d7 = 0; d7 < 120 && !onset7; d7++) {
    eng7.cv.boron_ppm -= 1;         /* quasi-static: -1 ppm per 2.5 s. The old -2 ppm block
                                     * overshot the 3 % band WITHIN the detection block, so
                                     * the signal asserted with the OTdT margin already at
                                     * ~0 — on the settled IC (#502) that standing condition
                                     * matured its trip delay during the rod-stop test below,
                                     * which is a statement about the SCRIPT's dilution rate,
                                     * not the plant (a bigger step prompt-jumps power toward
                                     * the hi-flux trip; a finer one enters the band with the
                                     * margin the band is FOR) */
    for (var k7 = 0; k7 < 2.5 / DT; k7++) {
      ts7 = EN.step(eng7, DT);
      if (ts7.runback_signal) { onset7 = true; break; }
    }
  }
  ckT('the approach signal asserts on a slow dilution, before any trip',
      onset7 && ts7.scrammed === false, 'after ' + d7 + ' ppm of dilution');
  /* TIMING [measured]: with no operator action this rods-MANUAL plant trips within about a
   * minute of onset (the runback's load cut RAISES Tavg ~1.1 degF/MWe — the load-follow
   * character — and erodes the setpoint via K3 faster than the delta-T term recovers; the
   * runback buys TIME here, not an equilibrium). So: rod-stop test in the first ~3 s,
   * rods-in right after. */
  /* ONE STEP IN FROM WHERE THE BANK ACTUALLY IS (#704) — this read `bank() - 1` and called it
   * "one step IN from full out", which stopped being an insertion the moment the design point
   * came off the stop: at 606 it is a WITHDRAWAL, and the standing power-range high-flux rod
   * stop refuses it at the door, so the probe threw instead of measuring. Byte-identical on the
   * old plant, where rod07 === bank(). */
  var rod07 = eng7.rodSteps;
  EN.command(eng7, 'rod_target', rod07 - 1);     /* one step IN from where it sits */
  run(eng7, 2);                                  /* inward: always allowed */
  var rodsIn = eng7.rodSteps;
  /* OUTWARD IS REFUSED — and since #572 it is refused OUT LOUD, at the door, rather than
   * silently clamped in the step block. The check's claim is unchanged and its name was always
   * "refused"; what changed is that the plant now says so. Before, this command returned
   * normally and the rods simply did not move, which is the accepted-then-discarded shape
   * #545/#558 spent two days removing everywhere else. */
  var thr7 = null;
  try { EN.command(eng7, 'rod_target', bank()); } catch (e7x) { thr7 = e7x.message; }
  run(eng7, 1);                                  /* one second shows zero motion; three bought
                                                  * nothing but trip-delay maturity */
  ckT('the ROD STOP: inward moves, outward is REFUSED BY NAME while the signal stands',
      rodsIn < rod07 - 0.5 && eng7.rodSteps <= rodsIn + 1e-9 &&
      thr7 !== null && /ROD WITHDRAWAL BLOCKED/.test(thr7) &&
      /Inward motion is still available/.test(thr7),
      'in to ' + rodsIn.toFixed(1) + ', then held at ' + eng7.rodSteps.toFixed(1) +
      '; refusal: ' + (thr7 ? thr7.slice(22, 80) : 'NONE — accepted silently'));
  /* the operator's half [sourced: "appropriate adjustments"]: rods IN, at FAST, 18 steps.
   * Re-scripted with the two-bank build (#506.3): the control bank now carries its real
   * 4068 pcm worth — HALF the old lumped 8000 — so the pre-#506 "12 steps at the old
   * always-fast rate" buys half the reactivity and (measured, dt 0.02 only) the standing
   * OTdT condition matured its delay before the margin recovered. Same physical action,
   * real units: FAST (the sourced 72 steps/min class — what an operator staring at an
   * approach alarm selects) and ~2x the steps for the same pcm. Measured: clears at
   * +6.3 s (dt 0.02) / +2.8 s (0.05), no trip, both dt values. */
  var load0 = eng7.tb.load_target_mwe;
  EN.command(eng7, 'rod_speed', 'fast');
  EN.command(eng7, 'rod_target', 182);
  var WIN7 = (quiet ? 120 : 240);
  var clear7 = false, trip7 = false, minLoad7 = 1e9, tAct7 = WIN7;
  for (k7 = 0; k7 < WIN7 / DT; k7++) {
    ts7 = EN.step(eng7, DT);
    if (eng7.tb.load_target_mwe < minLoad7) minLoad7 = eng7.tb.load_target_mwe;
    if (!ts7.runback_signal) clear7 = true;
    if (ts7.scrammed) { trip7 = true; tAct7 = k7 * DT; break; }
  }
  ckT('the RUNBACK nibbled the turbine: 200 %/min for 1.5 s per 30 s window',
      minLoad7 <= 100 - 4,
      '100 -> ' + minLoad7.toFixed(1) + ' MWe (load0 at rods-in ' + load0.toFixed(1) + ')');
  /* ⚠ THE OPERATOR'S HALF IS AN A/B AGAINST DOING NOTHING, AND THAT IS #647's DOING.
   * This used to assert `no trip comes`, and it passed only because the plant was standing
   * 2.4 degF BELOW its own design Tavg — a construction defect in the initial conditions,
   * fixed at #647. OTdT's T' IS that design Tavg (`OTDT.t_ref_f` = 580.1 degF, and the
   * source's own footnote requires T' "equal to or less than the full power operating TAVG"),
   * so a plant sitting under it collected an unearned K3 credit of 0.0185/degF x 2.44 =
   * +0.045 of delta-T0 on its own trip setpoint. The check was pinning that credit.
   *
   * MEASURED both ways, same dilution to the same onset (2026-09-06):
   *     no operator action   trip at +20.3 s (before)   +12.3 s (after)
   *     rods IN at FAST      no trip in 240 s           trip at +20.1 s
   * The extension is real on both plants and is what the source actually claims — Ginna ch7
   * 7.2.3.2.1, "gives the operator the opportunity to make appropriate adjustments before a
   * reactor trip occurs" — it is an OPPORTUNITY, not a guarantee of recovery. So the check
   * asserts the opportunity, measured against this plant's own do-nothing trajectory in the
   * same run rather than against a literal that a plant change can overtake. It passes on the
   * OLD build (an extension of >220 s) and on this one (7.8 s), and fails if the operator's
   * insertion buys nothing.
   *
   * ⚠ THE 7.8 s WAS NOT THE PLANT'S NUMBER, AND #650 IS WHY. When this paragraph was written
   * `delta_t_frac` at rated was (Thot-Tcold)/DESIGN.dt_c = 58.75/55.98 = **1.049** — the plant
   * standing 4.9 % inside both delta-T bands with nothing wrong with it, because the divisor was
   * an unsourced 31.1 degC. It was flagged here as separate and pre-existing (58.98/55.98 =
   * 1.054 before #647, so nothing in #647 caused it) and it was: the same size as, and opposite
   * in sign to, the K3 credit #647 removed. THE TWO WERE CANCELLING, which is the only reason
   * either survived. #650 removed the second half. On this build the same ride reads:
   *     onset needs 40 ppm (was 34); untouched, the trip comes +22.4 s after onset (was +12.3);
   *     rods IN at FAST, NO TRIP in 240 s (was a trip at +20.0 s)
   * so the operator's extension is >217.6 s where it was 7.8 s, and the check — which asserts
   * the extension against this plant's OWN do-nothing trajectory in the same run, not against a
   * literal — passes unchanged on all three builds. That is the whole argument for writing it
   * that way. Do not "fix" this check by widening it.
   *
   * ⚠ #907 MOVED BOTH RIDES, AND THE OLD NUMBERS WERE THE DEFECT'S (2026-12-12, MEASURED dt 0.02).
   * The runback timer restarted on every flicker of the signal, so this ride's first 20 s ran the
   * turbine 99.1 -> 63.3 MWe: 36.3 MWe in one 30 s window, 7.3x the sourced 5 MWe nibble. That
   * unsourced load cut is what held the rods-IN plant untripped for 240 s. On the sourced cycle:
   *     untouched            trip +28.0 s (before)   +73.1 s (after)
   *     rods IN at FAST      no trip in 240 s        trip +209.1 s on LOW PRESSURIZER PRESSURE,
   *                                                  1763 psia (12.13 MPa): the bank driven to 354
   *                                                  steps with the turbine still at 95 MWe
   * The opportunity is still bought (+136 s); the check is unchanged and passes both ways.
   * #966 (2026-12-20, MEASURED): the approach now needs 2.0 s continuously in its band, so the
   * onset is the REAL approach — 43 ppm of dilution, was 38 (a noise sample asserted ~12 s early):
   *     untouched            trip +73.2 s (before)   +28.0 s after the held onset
   *     rods IN at FAST      trip +221.5 s           trip +219.9 s
   * Measured from a later onset, so the untouched figure shrinks; the check is unchanged. */
  var eng7c = EN.createEngine({});
  run(eng7c, 60);                               /* same settle as eng7 -- see there */
  var onset7c = false, ts7c = null, d7c;
  for (d7c = 0; d7c < 120 && !onset7c; d7c++) {
    eng7c.cv.boron_ppm -= 1;
    for (var k7c = 0; k7c < 2.5 / DT; k7c++) {
      ts7c = EN.step(eng7c, DT);
      if (ts7c.runback_signal) { onset7c = true; break; }
    }
  }
  var tNo7 = WIN7;
  for (k7c = 0; k7c < WIN7 / DT; k7c++) {
    ts7c = EN.step(eng7c, DT);
    if (ts7c.scrammed) { tNo7 = k7c * DT; break; }
  }
  ckT('the ROD STOP + the RUNBACK buy the operator TIME: the signal clears and rods IN push ' +
      'the trip well past where the same plant, untouched, would have taken it',
      clear7 && tAct7 > tNo7 + 5 && onset7c,
      'untouched, this plant trips +' + tNo7.toFixed(1) + ' s after onset; with rods IN at ' +
      'FAST it ' + (trip7 ? 'trips +' + tAct7.toFixed(1) + ' s' : 'has not tripped at +' +
      tAct7.toFixed(1) + ' s') + ' — the sourced purpose verbatim: "gives the operator the ' +
      'opportunity to make appropriate adjustments before a reactor trip occurs"');

  /* #907 (a): THE RUNBACK RUNS ITS SOURCED CYCLE ON ITS OWN CLOCK. Ginna ch7 7.2.2.4.1: "200%/min
   * for 1.5 sec every 30 sec"; WAT_05 (ML11216A094) point 6: "each runback is accomplished by the
   * reduction of the load demand by ~ 5% ... runbacks continue every 30 sec as long as the
   * runback condition persists." WHITE-BOX on the signal (the run_pwr2_shell precedent): the
   * subject is the facade's timer, so the signal is DRIVEN — a flicker (0.2 s on in every 0.5 s,
   * the shape a signal at its line takes) and a lone 0.2 s blip. Before the fix the timer reset
   * whenever the signal dropped: the flicker read as a 0.2 s burst every 0.5 s, the blip as one
   * 0.2 s burst (MEASURED full stack on the issue's ride: 28 bursts of 0.1-0.5 s in 19 min). */
  function rbRide(sigAt, secs) {
    var e = EN.createEngine({});
    run(e, 10);
    var bursts = [], cur = null;
    for (var q = 0; q < secs / DT; q++) {
      e._runbackSig = sigAt(q * DT);
      var l0 = e.tb.load_target_mwe;
      EN.step(e, DT);
      if (e._rbActive) {
        if (!cur) cur = { t: q * DT, n: 0, cut: 0 };
        cur.n++; cur.cut += l0 - e.tb.load_target_mwe;
      } else if (cur) { bursts.push(cur); cur = null; }
    }
    if (cur) bursts.push(cur);
    return bursts;
  }
  function rbShape(b) {
    return b.length + ' bursts: ' + b.slice(0, 4).map(function (x) {
      return (x.n * DT).toFixed(2) + ' s/' + x.cut.toFixed(2) + ' MWe at ' + x.t.toFixed(1) + ' s';
    }).join(', ') + (b.length > 4 ? ', ...' : '');
  }
  var rbFlick = rbRide(function (t) { return (t % 0.5) < 0.2 - 1e-9; }, 65);
  var rbBlip = rbRide(function (t) { return t < 0.2 - 1e-9; }, 40);
  var nibble = function (x) { return Math.abs(x.n * DT - 1.5) <= DT + 1e-9 && Math.abs(x.cut - 5.0) < 0.1; };
  ckT('the RUNBACK keeps its own 30 s clock: a flickering signal gets one whole 1.5 s, 5 MWe nibble ' +
      'per 30 s, never a fresh window per flicker (#907)',
      rbFlick.length === 3 && rbFlick.every(nibble) &&
      rbFlick.slice(1).every(function (x, i) { return x.t - rbFlick[i].t >= 30 - DT - 1e-9; }),
      'flicker 0.2 s in 0.5 s for 65 s -> ' + rbShape(rbFlick));
  ckT('...and a started nibble completes: a 0.2 s blip gets the whole 1.5 s, 5 MWe, and no second ' +
      'nibble once the signal has gone',
      rbBlip.length === 1 && nibble(rbBlip[0]),
      'blip 0.2 s, ride 40 s -> ' + rbShape(rbBlip));

  /* #907 (b): THE POWER-RANGE ROD STOP (103 %) HOLDS AGAINST A HELD PRESS. The issue's own ride,
   * engine-direct: hot full power, CONTROL WITHDRAW to full out at FAST. WTSM 8.1 (ML11223A252):
   * "These interlocks or rod stops only prevent outward rod motion." Two invariants, each read
   * per step against the signal the step itself saw (one step old): NO outward motion on a step
   * that began with the stop standing, and NO outward motion at all after the stop first stood —
   * the demand is cancelled, so a resume needs a new press. Before #907's first half: 66
   * assertions and the bank to 627 (MEASURED full stack, the clamp-only form). */
  var eS = EN.createEngine({});
  run(eS, 10);
  EN.command(eS, 'rod_speed', 'fast');
  EN.command(eS, 'rod_target', bank());
  var stS = false, edgesS = 0, underS = 0, afterS = 0, atS = null, prS = false, pkS = 0, byPR = false;
  for (var qS = 0; qS < 60 / DT; qS++) {
    var sig0 = eS._rodStopSig === true, r0 = eS.rodSteps;
    var tsS = EN.step(eS, DT);
    var dS = eS.rodSteps - r0;
    if (sig0 && dS > 1e-9) underS += dS;
    if (stS && !sig0 && dS > 1e-9) afterS += dS;
    if (eS._rodStopSig && !prS) edgesS++;
    if (eS._rodStopSig && !stS) {
      stS = true; atS = eS.rodSteps;
      byPR = !!(eS.rpsReport.rod_stop_causes && eS.rpsReport.rod_stop_causes.pr_high_flux);
    }
    prS = eS._rodStopSig === true;
    if (tsS.power_pct > pkS) pkS = tsS.power_pct;
    if (tsS.scrammed) break;
  }
  ckT('the 103 % ROD STOP holds a held withdrawal: no outward step while it stands, none after it ' +
      'first stood, the demand cancelled (#907)',
      stS && byPR && underS === 0 && afterS === 0 && eS.rodSteps < bank() - 5 &&
      Math.abs(eS.rodTarget - eS.rodSteps) < 1e-9 && !tsS.scrammed,
      'stop at ' + (atS === null ? '--' : atS.toFixed(1)) + ' steps (power range ' + byPR + '), ' +
      edgesS + ' assertion(s); ' +
      'moved ' + underS.toFixed(3) + ' steps under the stop and ' + afterS.toFixed(3) +
      ' after it; bank ' + eS.rodSteps.toFixed(1) + ' of ' + bank() + ', peak ' +
      pkS.toFixed(2) + ' % true power');

  }

  if (grp('D')) {
  /* ---- 3b. THE DRAIN ROOT-JUMP (#499 second instance) ---------------------------------------
   * The pre-fix facade let a scram leave the turbine loaded; the -240 F/min cooldown drained
   * the pressurizer at 54 kg/s and ONE step teleported the solve 1724 -> 2611 psia (surge
   * +20,085 kg/s). The facade fix makes that unreachable through the door, so this fixture
   * FORCES the pre-fix wiring (tb.tripped = false every step) to keep the trajectory reachable
   * — the subject is pwr2_core's root-tracking limit, which must REFUSE the far root and
   * declare beyond_model. maxStep pins the teleport itself: with the limit deleted, some step
   * moves > 2 MPa whether or not a later latch fires. */
  head('THE DRAIN ROOT-JUMP  [a vanished near root is declared, never adopted]');
  var eng3 = EN.createEngine({});
  run(eng3, 36);
  EN.command(eng3, 'scram', true);
  var latch3 = false, threw3 = null, ts3 = null, maxStep = 0, Pp3 = eng3.sys.P;
  try {
    for (kk = 0; kk < 120 / DT; kk++) {
      eng3.tb.tripped = false;                 /* the PRE-FIX wiring, forced */
      ts3 = EN.step(eng3, DT);
      var d3 = Math.abs(eng3.sys.P - Pp3); if (d3 > maxStep) maxStep = d3;
      Pp3 = eng3.sys.P;
      if (eng3.sys.beyond_model) { latch3 = true; break; }
    }
  } catch (e3) { threw3 = e3.message; }
  /* REFIT 2026-08-25 (#515, the two-region pressurizer): the near root no longer VANISHES on
   * this drain — the equilibrium vessel's vapour-dominated projection collapsed its
   * compliance at ~9 % level; the two-region seat's regimes are continuous (measured: latched
   * false, max |dP|/step 0.038 MPa, P 1037 psia at 120 s). The core's root-tracking guard keeps
   * its own unit test (run_pwr2_core, the hand-built root jump); THIS fixture's claim is now
   * representability under the drain: finite, no throw, no step near P_JUMP_MAX. The old
   * clause `latch3` is reported, not asserted. */
  ckT('a fast drain rides FINITE and representable — never teleported (max |dP|/step < 2.0), no throw',
      threw3 === null && maxStep < 2.0 &&
      ts3 !== null && isFinite(ts3.pressure_mpa) && ts3.power_pct < 500,
      threw3 ? ('THREW: ' + threw3.slice(0, 60)) :
      ('latched ' + latch3 + ' (reported), max |dP|/step ' + maxStep.toFixed(3) + ' MPa, P ' +
       (ts3 === null ? '?' : (ts3.pressure_mpa * 145.04).toFixed(0)) + ' psia'));

  /* ---- THE HOLD IS THE WHOLE PLANT (#585, owner-ruled 2026-08-29) --------------------------
   * Once beyond_model latches, the facade must stop stepping EVERY subsystem — before this,
   * only the primary froze while the 19-system ladder kept its own clocks: the break booked
   * ~49 kg/s into containment out of nothing, and AFW went on feeding a frozen plant (measured
   * on this ride with the short-circuit reverted: +18 kg of delivered_kg in 10 held seconds —
   * AFW is the ONE ledger only the facade guard protects, since break/ECCS carry their own
   * held-plant doors and the containment intake rides dt_accepted). Clock still runs; the
   * held snapshot stays stamped. */
  /* ⚠⚠ THE LATCH IS NOW FORCED, NOT RIDDEN TO — REFIT 2026-09-21 (#588), and the reason is the
   * whole point of this note. This fixture used to open an 80 cm2 break and run
   * `while (tH < 300) { ...; if (model_held) break; }`. That loop has TWO exits and the check
   * only ever named one: once the Courant limiter (#588) stopped the ring going unstable on
   * near-empty nodes, the plant STOPPED LATCHING and the loop fell out at its 300 s horizon with
   * `model_held` false — so the check went on comparing ledgers across 500 steps of a plant that
   * was still running, correctly booking 153.3 kg of break discharge, and read that as the hold
   * failing. The PRECONDITION had evaporated silently. MEASURED the same day, engine-direct:
   * 5, 20, 80, 200 and 500 cm2 breaks all ride 1,200 s with NO latch at all, so there is no
   * break size that restores the old fixture.
   *
   * The subject here is the FACADE GUARD — "once beyond_model is up, does every one of the 19
   * subsystems stop?" — and `run_pwr2_core` owns whether the latch itself fires. So the latch is
   * set directly, on a plant whose ledgers are demonstrably IN MOTION, which is the condition
   * #585 is actually about and is no longer hostage to how deep the blowdown happens to go.
   *
   * THE VACUITY GUARD IS THE OTHER HALF. "No ledger moved" is trivially true of a plant where
   * nothing was moving, which is exactly the non-event CLAUDE.md warns a negative check can pin.
   * The ledgers are therefore asserted to have MOVED over the ride before the latch is set. */
  var engH = EN.createEngine({});
  EN.command(engH, 'break_open', { area_m2: 0.008, node: 'cold_leg' });
  var tsH = null, tH = 0;
  var hDis0 = engH.brk.discharged_kg, hCtm0 = engH.ctm.mass_in_kg, hM0 = engH.sys.M_total;
  while (tH < 300) { tsH = EN.step(engH, DT); tH += DT; if (tsH.model_held) break; }
  var hMoved = Math.min(Math.abs(engH.brk.discharged_kg - hDis0),
                        Math.abs(engH.ctm.mass_in_kg - hCtm0),
                        Math.abs(engH.sys.M_total - hM0));
  engH.sys.beyond_model = true;                 /* THE PRECONDITION, set rather than hoped for */
  tsH = EN.step(engH, DT);
  var hDis = engH.brk.discharged_kg, hCtm = engH.ctm.mass_in_kg, hAfw = engH.aw.delivered_kg,
      hAcc = engH.ec.acc.water_m3, hM = engH.sys.M_total, hSim = engH.simTime;
  for (var hh = 0; hh < 500; hh++) tsH = EN.step(engH, DT);
  var hDrift = Math.max(
    Math.abs(engH.brk.discharged_kg - hDis), Math.abs(engH.ctm.mass_in_kg - hCtm),
    Math.abs(engH.aw.delivered_kg - hAfw), Math.abs(engH.ec.acc.water_m3 - hAcc),
    Math.abs(engH.sys.M_total - hM));
  ckT('the ledgers this hold must freeze were MOVING first — the no-drift claim is not a non-event',
      hMoved > 1.0, 'smallest of break / containment / M_total moved ' + hMoved.toFixed(1) +
      ' kg over the ' + tH.toFixed(0) + ' s ride before the latch');
  ckT('a latched plant is held WHOLE: 500 more steps move no ledger, and the clock still runs',
      tsH !== null && tsH.model_held === true && hDrift === 0 &&
      Math.abs(engH.simTime - hSim - 500 * DT) < 1e-9,
      'latch FORCED at t=' + tH.toFixed(1) + ' s (#588: no break size latches on its own any ' +
      'more); max ledger drift ' + hDrift.toFixed(6) +
      ' kg over 10 held s (break, containment, AFW, accumulator, M_total) — exact zero required');
  }

  if (grp('E')) {
  /* ---- 4. THE AFW STARTS (2026-08-20) — protection latch to pump to SG water ---------------
   * The layer gate proves the latches; THIS section proves the caller's half: the latch starts
   * the real pumps, the pumps' water reaches the real SG, and the operator's switches obey the
   * latch discipline. The lying-gauge route is the only one that can reach lo-lo today — the
   * feed ≡ steam construction freezes true SG mass, a DECLARED gap the feed-train work order
   * owns — which is also why it is the right probe: HR1's both-ways payoff, same as eng5. */
  head('THE AFW STARTS  [a lying gauge starts real pumps; the cold water is real water]');
  var eng8 = EN.createEngine({});
  run(eng8, quiet ? 20 : 60);
  ckT('settled: both pumps secured, nothing latched',
      eng8.aw.mdafwRunning === false && eng8.aw.tdafwRunning === false &&
      eng8.pt.afas_mdafw === false && eng8.pt.afas_tdafw === false, '');
  var sgM0 = eng8.sg.mass;
  EN.command(eng8, 'instrument_fail', { id: 'sg_level', mode: 'low' });
  var ts8 = run(eng8, 5);
  ckT('a failed-LOW SG level channel starts BOTH pumps and trips the reactor, all on the lie',
      eng8.aw.mdafwRunning === true && eng8.aw.tdafwRunning === true &&
      eng8.pt.reactor_trip === true && eng8.pt.trip_cause === 'sg_lolo_level' &&
      ts8.afw_pump_running === true && ts8.afw_flow_normalized > 0.99,
      'cause ' + eng8.pt.trip_cause + ', flow ' + ts8.afw_flow_normalized.toFixed(2) +
      ', true level was healthy the whole time');
  /* isolate MAIN feed for the mass window: since the feed train landed (2026-08-21) the
   * three-element controller believes the same lying gauge and drives the valve full open —
   * measured +11,558 kg in 60 s with main feed swamping the AFW term this check names.
   * (That response is itself correct physics — the controller-believes-the-lie payoff.) */
  EN.command(eng8, 'isolate_feedwater', true);
  /* 5 pump taus: the valve was RAILED open on the lie (capacity 1.2 = 198 kg/s), and a 20 s
   * drain left a ~130 kg decaying tail inside the window — measured as "AFW delivered 440
   * of 326". The tail is the module's own 8 s lag working; the fixture just has to outwait it. */
  run(eng8, 40);
  var sgMafter5 = eng8.sg.mass, steamKg = 0, ts8x = null;
  for (var k8 = 0; k8 < 60 / DT; k8++) {
    ts8x = EN.step(eng8, DT);
    steamKg += (ts8x.steam_out_total || 0) * eng8.rated_steam * DT;   /* the dump draw */
  }
  var dM60 = eng8.sg.mass - sgMafter5;
  EN.command(eng8, 'isolate_feedwater', false);
  /* rated AFW: (170 + 340) gpm x 300/1775 = 86.2 gpm = 5.44 kg/s -> ~326 kg in 60 s. The
   * window measures NET mass, and post-trip the dumps still draw (measured +144 net under
   * ~180 kg of dump steam), so the AFW term is net + steam — asserted directly. */
  ckT('...and the AFW water is REAL: net mass + the dump draw equals the rated delivery',
      Math.abs(dM60 + steamKg - 326) < 60,
      'net +' + dM60.toFixed(0) + ' kg, dumps drew ' + steamKg.toFixed(0) +
      ' kg -> AFW delivered ~' + (dM60 + steamKg).toFixed(0) + ' of ~326 expected');
  EN.command(eng8, 'afw', false);
  run(eng8, 1);
  ckT('the operator CANNOT secure an actuated pump while the latch stands',
      eng8.aw.mdafwRunning === true, 'the level-held SI pattern, same law');
  EN.command(eng8, 'instrument_restore', 'sg_level');
  run(eng8, quiet ? 5 : 10);
  /* RE-POINTED at #512 (per-system resets): reset_protection is TRIP-ONLY now — the AFW
   * start latches clear through their own door, reset_afas, which the shell's securing
   * click drives behind the sourced 45-60 s permissive. Driven directly here (this is the
   * engine gate; the permissive is the shell's) — the CLAIM is unchanged: clearing a
   * latch is not securing a pump. */
  EN.command(eng8, 'reset_afas', true);
  run(eng8, 1);
  ckT('reset_afas clears the start latches but does NOT secure the pumps',
      eng8.pt.afas_mdafw === false && eng8.pt.afas_tdafw === false &&
      eng8.aw.mdafwRunning === true && eng8.aw.tdafwRunning === true,
      'clearing a latch is not securing a pump');
  EN.command(eng8, 'afw', false);
  var threwT = null;
  try { EN.command(eng8, 'afw_tdafw', false); } catch (eT) { threwT = eT.message; }
  var ts8b = run(eng8, 5);
  /* THIS CHECK PROVED THE WRONG LAYER FOR MONTHS (#541). It drives the FACADE doors `afw` and
   * `afw_tdafw` directly and passed green — while pwr2_shell exposed only the first, so
   * `afw_tdafw` was in NO registry and `applyCommand` threw "unknown action". The board's one
   * AFW panel sent `set_afw`, which returned {ok:true}, cleared both actuation latches and
   * secured only the motor-driven pump: measured on a loss of offsite power, the generator held
   * 52,643 lbm (186.8 % of nominal) an hour AFTER the operator pressed STOP, run lamp lit. A
   * green check on a control the player does not have — CLAUDE.md's trap 4 exactly.
   *
   * It stays HERE because the facade doors are this gate's subject, but the claim is narrowed
   * to what an engine-direct fixture can honestly make: the two doors exist and each secures
   * its own pump. THE REACHABILITY CLAIM IS run_pwr2_shell's, where the shell's registry is,
   * and it is asserted there against `set_afw {pump}`. Do not re-broaden this wording. */
  ckT('...then each pump\'s own FACADE DOOR secures it (TS Bases: one switch per pump). ' +
      'REACHABILITY through the shell is run_pwr2_shell\'s claim, not this one — #541',
      threwT === null && eng8.aw.mdafwRunning === false && eng8.aw.tdafwRunning === false &&
      ts8b.afw_pump_running === false && eng8.pt.afas_mdafw === false,
      threwT ? ('THREW: ' + threwT.slice(0, 60)) : 'secured, and no re-latch on the healed gauge');
  /* SI's start, through the facade: the eng5 lying-pressure casualty gains its sourced AFW leg */
  var eng9 = EN.createEngine({});
  run(eng9, quiet ? 20 : 40);
  /* PLANT THE OTHER HALF OUT OF REACH (#818). SI trips the reactor, Tavg falls under 554 degF and
   * the P-4 + low-Tavg feedwater isolation (WTSM 12.3.6.1) would isolate main feed on its own —
   * which left the SI-wire mutation below BLIND (measured: 6/7 in group E). The Tavg channel is
   * held at its at-power reading, so the only isolation that can arrive is the SI one. */
  EN.command(eng9, 'instrument_fail', { id: 'tavg', mode: 'stuck' });
  EN.command(eng9, 'instrument_fail', { id: 'primary_pressure', mode: 'low' });
  run(eng9, 10);
  ckT('a safety injection starts the motor-driven pump ONLY (ch10\'s distinction, kept)',
      eng9.pt.si === true && eng9.aw.mdafwRunning === true && eng9.aw.tdafwRunning === false,
      'si ' + eng9.pt.si + ', mdafw ' + eng9.aw.mdafwRunning + ', tdafw ' + eng9.aw.tdafwRunning);
  /* ...and the same SI, held the sourced 32 s, ISOLATES main feed (Table 15.0-6; the delay
   * itself is pinned at the module gate — here the WIRE) */
  run(eng9, 50);   /* #872: 32 s hold + ~2 pump lags — the feed the controller added chasing the trip shrink decays through the 8 s pump lag (measured 0.091 at 40 s) */
  ckT('...and the held SI isolates main feedwater through the facade wire',
      eng9.fw.isolated === true && eng9.fw.feed_frac < 0.05,
      'isolated ' + eng9.fw.isolated + ', delivered ' + eng9.fw.feed_frac.toFixed(3));
  /* THE TDAFW NEEDS STEAM (#877, 2026-12-21). The layer gate pins the shape; THIS pins the
   * WIRE — the engine handing stepAFW the generator's true pressure. Before: a TDAFW started on
   * a Mode 5 generator at 1.8 psia (0.0124 MPa) delivered its rated 57.5 gpm (MEASURED full
   * stack, 4,715 lbm in 590 s). Both pumps are commanded by their own facade doors, the motor
   * pump secured, so the delivery ledger is the turbine train's alone. */
  var AWm = globalThis.RD.pwr2.afw;
  var engCs = EN.createEngine({ initial_state: 'cold_shutdown' });
  run(engCs, 2);
  EN.command(engCs, 'afw', false);
  EN.command(engCs, 'afw_tdafw', true);
  var dCs0 = engCs.aw.delivered_kg;
  run(engCs, 10);
  var dCs = engCs.aw.delivered_kg - dCs0;
  ckT('#877: a demanded TDAFW on a Mode 5 generator delivers NOTHING — no steam to spin it',
      engCs.aw.tdafwRunning === true && engCs.aw.mdafwRunning === false &&
      engCs.sg.P < AWm.AFW.P_atm_mpa && dCs === 0,
      'SG ' + (engCs.sg.P * 145.038).toFixed(2) + ' psia (' + engCs.sg.P.toFixed(4) +
      ' MPa), delivered ' + dCs.toFixed(3) + ' kg in 10 s');
  var engHs = EN.createEngine({ initial_state: 'hot_zero_power' });
  run(engHs, 2);
  EN.command(engHs, 'afw', false);
  EN.command(engHs, 'afw_tdafw', true);
  var dHs0 = engHs.aw.delivered_kg;
  run(engHs, 10);
  var dHs = engHs.aw.delivered_kg - dHs0;
  var wantHs = AWm.tdafwRatedKgs() * engHs.aw.throttle * 10;
  ckT('...and the same door at Hot Standby (1020 psia) delivers its rated flow — the gate is ' +
      'the steam, not the mode',
      engHs.aw.tdafwRunning === true && engHs.aw.mdafwRunning === false && wantHs > 0 &&
      Math.abs(dHs - wantHs) < 0.01 * wantHs,
      'SG ' + (engHs.sg.P * 145.038).toFixed(0) + ' psia, delivered ' + dHs.toFixed(2) +
      ' kg in 10 s against ' + wantHs.toFixed(2) + ' kg rated x throttle');
  /* A STEAM-LINE BREAK DOES NOT STARVE IT (#877 critic H1). Ginna UFSAR ch10 (ML20339A040): the
   * turbine's supply taps EACH steam line, so one broken line leaves it on the intact generator;
   * this plant lumps both into one, so the engine flags the break and the turbine takes full
   * steam (pwr2_afw.js header). MEASURED before the flag: inside break, 30 min, SG level 5.5 %
   * against 29.0 % (run_start_slb). Full-area inside break from Hot Standby, motor pump secured,
   * ridden until the lumped generator is below the 134.6 psia (0.928 MPa) full-steam point. */
  var engSl = EN.createEngine({ initial_state: 'hot_zero_power' });
  run(engSl, 2);
  EN.command(engSl, 'afw', false);
  EN.command(engSl, 'afw_tdafw', true);
  EN.command(engSl, 'steam_break', { area_m2: 2 * 1.4 * 0.09290304 * (300 / 1775), inside: true });
  var tSl = 0;
  while (engSl.sg.P >= AWm.tdafwFullSteamMpa() / 2 && tSl < 900) { run(engSl, 5); tSl += 5; }
  /* the break's SI / lo-lo level auto-starts the motor pump; hold it off step by step so the
   * ledger is the turbine train's alone (the window measures the train, not the start logic) */
  var mdSlAuto = engSl.aw.mdafwRunning === true;
  var dSl0 = engSl.aw.delivered_kg;
  for (var iSl = 0; iSl < 10 / DT; iSl++) { engSl.aw.mdafwRunning = false; EN.step(engSl, DT); }
  var dSl = engSl.aw.delivered_kg - dSl0;
  var wantSl = AWm.tdafwRatedKgs() * engSl.aw.throttle * 10;
  ckT('#877 H1: a steam-line break blows the lumped generator down, and the TDAFW still delivers ' +
      'rated off the intact line',
      engSl.slb !== null && engSl.sg.P < AWm.tdafwFullSteamMpa() / 2 && wantSl > 0 &&
      Math.abs(dSl - wantSl) < 0.01 * wantSl,
      'SG ' + (engSl.sg.P * 145.038).toFixed(1) + ' psia at ' + tSl + ' s, delivered ' +
      dSl.toFixed(2) + ' kg in 10 s against ' + wantSl.toFixed(2) + ' kg (motor pump auto-started: ' +
      mdSlAuto + ', held off)');
  }

  if (grp('F')) {
  /* ---- 5. THE FEED TRAIN (2026-08-21) — feed ≡ steam retired, the casualties end to end ----
   * The R6 arc: real feed dynamics move the TRUE mass ledger. Rides are long because a
   * boil-down is long; the quiet replays shorten the settle, not the casualty. */
  head('THE FEED TRAIN  [the mass ledger is finally driven; the feed casualties run whole]');
  var engA = EN.createEngine({});
  var tsA = run(engA, SETTLE);
  ckT('the three-element controller HOLDS the ruled 65 % program at power',
      Math.abs(tsA.sg_level_pct - 65) < 3 && Math.abs(tsA.fw_flow_normalized - 1.0) < 0.06 &&
      engA.fw.valve > 0.6 && engA.fw.valve < 1.0,
      'level ' + tsA.sg_level_pct.toFixed(1) + ' %, fw ' + tsA.fw_flow_normalized.toFixed(2) +
      ', valve ' + engA.fw.valve.toFixed(2));
  /* THE LOAD SWING — the exact A/B ride (100 -> 70 MWe). The TRUE level must transient and
   * return: the R6 divergence PWR2 used to suppress by construction. */
  EN.command(engA, 'load_mwe', 70);
  var lmin = 100, lmax = 0, tsw = null;
  for (var kf = 0; kf < (quiet ? 300 : 600) / DT; kf++) {
    tsw = EN.step(engA, DT);
    if (tsw.sg_level_pct < lmin) lmin = tsw.sg_level_pct;
    if (tsw.sg_level_pct > lmax) lmax = tsw.sg_level_pct;
  }
  /* ⚠ THE FLOOR WAS RE-ANCHORED AT #516 item 2 (2026-08-29) AND THE REASON MATTERS. It was
   * `> 3`, fitted to a feed controller whose flow loop was a pure INTEGRATOR — the module
   * header says the source gives two PI controllers and only the integral half of the second
   * was built. Building the proportional half is what a three-element controller is FOR, and a
   * tighter flow loop means a SMALLER level excursion on a load change. Measured both ways on
   * the same ride: kp_flow 0 spans 3.56 points, kp_flow 1.6 spans 1.95, and BOTH settle at
   * 64.5 %.
   *
   * So this is a re-anchor, not a refit, and the distinction is testable: the CLAIM here has
   * always been that the true level TRANSIENTS AND RETURNS rather than reading the flat line
   * `feed ≡ steam` produced (that was ~0 points). `> 1.2` passes on the OLD build and the NEW
   * one and still fails a flat line — which is what makes it a better check than the number it
   * replaces, since `> 3` would have RED-flagged a controller improvement. */
  /* ⚠ THE FLOOR WAS A LITERAL TWICE AND ROTTED TWICE, SO IT IS NOW AN A/B (#647, 2026-09-06).
   * `> 1.2` reddened on a change that had nothing to do with the feed train: #647 fixed the
   * initial conditions' fuel seed, the plant settled at its own design point instead of 2.4 degF
   * under it, and the swing's span fell 1.31 -> 1.01 points at this SETTLE (1.47 -> 1.16 fully
   * settled at 1500 s) because the swell/shrink at 826 psia of steam is smaller than at 808.
   * The DRIFT was ruled out first: the same plant left alone over the same 600 s window wanders
   * 0.313 (after) against 0.314 (before), so none of the change is the old build's residual
   * settling being counted as swing.
   *
   * The CLAIM has never been the size of the number. It is that the TRUE level transients and
   * returns rather than reading the flat line `feed ≡ steam` produced (~0 points). So the check
   * now measures that plant's OWN quiet wander over the same window and asserts the swing is
   * several times it — a discriminator that moves with the operating point instead of being
   * overtaken by it — plus an absolute floor that a flat line still cannot clear.
   * VERIFIED ON THE OLD BEHAVIOUR TOO, which is what makes this a re-anchor and not a refit:
   * before 1.312 vs 0.314 quiet = 4.2x, after 1.005 vs 0.313 = 3.2x, and both clear 0.8. */
  var engAq = EN.createEngine({});
  run(engAq, SETTLE);
  var qmin = 100, qmax = 0, tsq = null;
  for (var kq = 0; kq < (quiet ? 300 : 600) / DT; kq++) {
    tsq = EN.step(engAq, DT);
    if (tsq.sg_level_pct < qmin) qmin = tsq.sg_level_pct;
    if (tsq.sg_level_pct > qmax) qmax = tsq.sg_level_pct;
  }
  var swing7 = lmax - lmin, wander7 = qmax - qmin;
  ckT('a 30 MWe swing moves the TRUE level and the controller brings it home — several times ' +
      'the same plant\'s own quiet wander, not the flat line feed ≡ steam read',
      swing7 > 2.5 * wander7 && swing7 > 0.8 && Math.abs(tsw.sg_level_pct - 65) < 4,
      'swing ' + lmin.toFixed(2) + '-' + lmax.toFixed(2) + ' = ' + swing7.toFixed(3) +
      ' pts against a no-command wander of ' + wander7.toFixed(3) + ' (' +
      (wander7 > 0 ? (swing7 / wander7).toFixed(2) : 'inf') + 'x), settled ' +
      tsw.sg_level_pct.toFixed(1) + ' — feed ≡ steam read a flat line here');
  /* ONE PUMP: the ch10 60 % ceiling against 100 % steaming — a real boil-down to the lo-lo
   * bistable, the trip + both AFW starts arriving on PHYSICS for the first time (until now
   * only a lying gauge could reach 17 %). */
  var engB = EN.createEngine({});
  run(engB, SETTLE);
  EN.command(engB, 'feed_pump_a', false);
  var tTripB = null, tsB = null;
  for (var kb = 0; kb < 200 / DT; kb++) {
    tsB = EN.step(engB, DT);
    if (tTripB === null && engB.pt.reactor_trip) { tTripB = kb * DT; }
  }
  ckT('one feed pump at full power boils the SG down to a REAL lo-lo trip + both AFW starts',
      tTripB !== null && engB.pt.trip_cause === 'sg_lolo_level' &&
      engB.pt.afas_mdafw === true && engB.aw.mdafwRunning === true &&
      engB.aw.tdafwRunning === true,
      'trip at ' + (tTripB === null ? 'never' : tTripB.toFixed(1) + ' s') + ' (measured 97.6 s ' +
      'from the settled plant), cause ' + engB.pt.trip_cause);
  run(engB, quiet ? 100 : 200);
  ckT('...and the recovery does NOT overfill — the anti-windup pair holds the refill honest',
      engB.sg.mass < 15000,
      'SG mass ' + engB.sg.mass.toFixed(0) + ' kg (the pre-fix windup refilled to 17,033)');
  /* BOTH PUMPS: the sourced chain whole — "the turbine will be tripped and the MDAFW will
   * start automatically. If the reactor is operating above 50% of full power at this time,
   * the reactor will trip" — turbine trip and MDAFW on the loss; the reactor trip is removed on
   * this plant (owner, #933). */
  var engC = EN.createEngine({});
  run(engC, quiet ? 60 : SETTLE);
  EN.command(engC, 'feed_pump_a', false); EN.command(engC, 'feed_pump_b', false);
  var tsC = run(engC, 5);
  ckT('loss of BOTH pumps: turbine trips, the reactor does NOT (#933), the MDAFW starts on the loss',
      engC.tb.tripped === true && engC.pt.reactor_trip !== true &&
      engC.pt.afas_mdafw === true && engC.pt.afas_mdafw_cause === 'loss_of_main_feed',
      'the ch10 sentence, less its reactor trip');
  /* ...AND THE SAME LINEUP ON RHR IS NOT A CASUALTY (#605). The check above drives the operator's
   * SELECTORS, deliberately: no real breaker-position signal can tell a securing from a failure,
   * so at power both must fire the chain. What decides it is whether main feed is the heat sink.
   * Mode 4 and Mode 5 boot with the pumps secured and the RCS on RHR — the NORMAL lineup — and
   * the chain must stay quiet there. Measured before the arming existed: AFAS actuated at t=0 and
   * pulled the settled Mode 4 plant down 21 degF/hr (run_pwr2_endurance saw it).
   * BOTH DIRECTIONS ARE ASSERTED, here and above, because either one alone is satisfiable by a
   * chain that never fires at all — the #605 first attempt passed this half and broke that one. */
  var engC5 = EN.createEngine({ initial_state: 'cold_shutdown' });
  EN.command(engC5, 'afw_auto', true);   // the plant boots with the aux feed selector in STOP (2026-12-23), which holds every start: in AUTO only the arming keeps it quiet
  var tsC5 = run(engC5, 60);
  ckT('a cold plant on RHR with its main feed pumps secured does NOT fire the ch10 chain',
      engC5.rh.running === true && engC5.fw.pumpA === false && engC5.fw.pumpB === false &&
      engC5.pt.afas_mdafw === false && engC5.aw.mdafwRunning !== true &&
      /* #808: with the AFW start now a Mode 1 function, the RHR arming's remaining effect is the
       * TURBINE half — so the latch must not be held off by a loss that is the normal lineup */
      EN.turbineTripCauses(engC5).every(function (c) { return c.id !== 'main_feed'; }),
      'RHR running ' + engC5.rh.running + ', pumps ' + engC5.fw.pumpA + '/' + engC5.fw.pumpB +
      ', AFAS ' + engC5.pt.afas_mdafw + ', Tavg ' + tsC5.tavg_c.toFixed(1) + ' degC');
  /* And securing RHR re-arms the TURBINE half (the latch refuses on the standing loss) — but NOT
   * the AFW start, which is a MODE 1 function (#808). This half used to assert AFAS fired here,
   * on the #605 declared simplification "the arming is the heat sink, not the mode label"; the
   * source it lacked says otherwise — Ginna TS Bases B 3.3.2 Function 6.f (ML20339A221): "This
   * Function must be OPERABLE in MODE 1 ... In MODES 2, 3, 4, 5, and 6 the MFW pumps may not be
   * in operation, and thus pump trip is not indicative of a condition requiring automatic AFW
   * initiation." Adjudicated per-probe: the old form pinned the simplification, not the plant. */
  EN.command(engC5, 'rhr_align', false);
  run(engC5, 5);
  var causesC5 = EN.turbineTripCauses(engC5).map(function (c) { return c.id; });
  ckT('...taking RHR out of service re-arms the turbine half on the standing loss, not the AFW start',
      engC5.rh.running === false && causesC5.indexOf('main_feed') >= 0 &&
      engC5.pt.afas_mdafw === false && engC5.aw.mdafwRunning !== true,
      'latch causes [' + causesC5.join(',') + '], AFAS ' + engC5.pt.afas_mdafw);
  /* HI-HI: an overfeed walks the level to the P-14 class function — main feed isolated AND
   * the turbine tripped (moisture carryover), while the AFW path stays open. */
  var engD = EN.createEngine({});
  run(engD, quiet ? 60 : SETTLE);
  EN.command(engD, 'feed_manual_frac', 1.2);
  var tFwi = null, tsD = null;
  for (var kd = 0; kd < 400 / DT; kd++) {
    tsD = EN.step(engD, DT);
    if (tFwi === null && engD.pt.fwi) { tFwi = kd * DT; break; }
  }
  ckT('a manual overfeed reaches hi-hi: fwi latches, main feed isolates, the turbine trips',
      tFwi !== null && engD.fw.isolated === true && engD.tb.tripped === true &&
      engD.pt.fwi_cause === 'hi_hi_sg_level',
      tFwi === null ? 'never reached hi-hi in 400 s'
                    : 'fwi at ' + tFwi.toFixed(1) + ' s, indicated level ' +
                      (engD.ins.reading.sg_level || 0).toFixed(1) + ' %');
  /* SHRINK AND SWELL FOLLOW STEAM FLOW, NOT REACTOR POWER (#872). WAT 05 §5.2.3: "with an
   * increase in steam flow, indicated level inherently rises ... With a drop in steam flow,
   * indicated level inherently drops." Driven at STEADY REACTOR POWER on purpose — the ADV
   * moves steam flow and nothing else — because the retired term (0.8 x smoothed power rate)
   * read ZERO here at every power level the audit tried, and only a scram showed it. AT LOW
   * POWER on purpose too: at full power the ADV is ~5 % of the steam and the overcooling lifts
   * reactor power ~3 %, enough that a POWER-keyed term passed the same check (measured, the
   * mutation below was BLIND); at `low_power` the ADV is +48 % of the steam and the reactor
   * holds. The claim is the SIGN, on the GAUGE, not the inventory (HR1): indicated minus true. */
  var engE2 = EN.createEngine({ initial_state: 'low_power' });
  /* NOISE OFF: at the plot-fitted gain the ADV's swell is ~3 % NR against a +/-1 % noise band,
   * so the claim is read on the clean channel and the threshold sits clear of both sides: clean +2.2 / -1.9 against
   * +/-1.0 (critic L1); both mutations (shrink dropped, power-keyed driver) still turn both checks red (re-proved). */
  engE2.ins.noiseScale = 0;
  run(engE2, 60);
  EN.command(engE2, 'adv_block', true);
  EN.command(engE2, 'adv_demand', 1);
  var maxSwell = -Infinity, ke, tsE2, gap;
  for (ke = 0; ke < 40 / DT; ke++) {
    tsE2 = EN.step(engE2, DT);
    gap = engE2.ins.reading.sg_level - tsE2.sg_level_pct;
    if (gap > maxSwell) maxSwell = gap;
  }
  var pSw = tsE2.power_pct;
  run(engE2, 240);                                   /* let the gauge come home first */
  EN.command(engE2, 'adv_demand', 0);
  var maxShrink = Infinity;
  for (ke = 0; ke < 40 / DT; ke++) {
    tsE2 = EN.step(engE2, DT);
    gap = engE2.ins.reading.sg_level - tsE2.sg_level_pct;
    if (gap < maxShrink) maxShrink = gap;
  }
  ckT('a steam-flow RISE at steady power SWELLS the indicated level above true (A9, #872)',
      maxSwell > 1.0,
      'ADV opened: max indicated-minus-true +' + maxSwell.toFixed(1) + ' % NR in 40 s, reactor ' +
      'at ' + pSw.toFixed(1) + ' % — the shift, not the inventory');
  ckT('a steam-flow DROP at steady power SHRINKS the indicated level below true (A9, #872)',
      maxShrink < -1.0,
      'ADV closed: max indicated-minus-true ' + maxShrink.toFixed(1) + ' % NR in 40 s, reactor ' +
      'at ' + tsE2.power_pct.toFixed(1) + ' %');
  }

  if (grp('G')) {
  /* ---- 6. THE ELECTRICAL PAIR (#507 wave 4) — every wire its own probe (the 2026-08-21
   * lesson: fix the defect, and give each orphaned wire a probe of its own). Measured
   * fixture values 2026-08-22: LOOP at 120 s reads afw_flow_normalized 1.000 (both pumps),
   * SBO reads 0.667 — exactly the TDAFW-only fraction, which makes the ratio itself the
   * MDAFW power wire's gauge. ---- */
  head('THE ELECTRICAL PAIR  [LOOP: nonvital dead, vital alive; SBO: the TDAFW carries it]');
  var engL = EN.createEngine({});
  run(engL, quiet ? 20 : 30);
  EN.command(engL, 'offsite_power', false);
  var tsL = run(engL, 120);
  ckT('a LOOP kills every NONVITAL load with its selectors standing: RCPs tripped, feed 0 ' +
      'with both pumps selected, condenser lost — and ac_available stays TRUE (diesels)',
      engL.sys.pumpTripped === true && engL.fw.feed_frac < 0.01 &&
      engL.fw.pumpA === true && engL.fw.pumpB === true &&
      engL._cdAvail === false && tsL.ac_available === true && tsL.station_blackout === false,
      'feed ' + engL.fw.feed_frac.toFixed(4) + ', cd ' + engL._cdAvail);
  ckT('...starts BOTH AFW pumps on the sourced ch10 condition, delivering rated flow — and ' +
      'the MDAFW cause is loss_of_main_feed (the same-step race: the dead feed train reports ' +
      'first, which is ALSO the feed grid wire\'s own gauge)',
      engL.pt.afas_tdafw === true && engL.pt.afas_tdafw_cause === 'loss_of_offsite_power' &&
      engL.pt.afas_mdafw_cause === 'loss_of_main_feed' &&
      engL.aw.mdafwRunning === true && tsL.afw_flow_normalized > 0.99,
      'td cause ' + engL.pt.afas_tdafw_cause + ', md cause ' + engL.pt.afas_mdafw_cause +
      ', afw ' + tsL.afw_flow_normalized.toFixed(3));
  ckT('...and SHEDS the heaters on the NUREG-0737 latch, vital bus notwithstanding',
      engL.pz.shedLatch === true && (engL._pzr.heater_kW || 0) === 0, '');
  /* the operator re-loads the heaters DURING the LOOP: the vital bus carries them — this
   * pair (with the SBO twin below) is the ac_available wire's own gauge */
  EN.command(engL, 'pzr_heaters_manual', 1.0);
  var tsLh = run(engL, 5);
  ckT('the heater re-load during a LOOP delivers real watts — the vital bus is ALIVE',
      engL.pz.shedLatch === false && engL._pzr.heater_kW > 100,
      engL._pzr.heater_kW.toFixed(0) + ' kW on manual full');
  /* the charging pump through the facade wire, demand forced non-zero (the PLCS wants 0
   * here — level sits above the post-trip program, measured 40 % vs 25 — so the demand is
   * taken manual to make the probe non-vacuous) */
  engL._plcsAuto = false; engL.cv.chargingDemand = 1.0;
  var tsLc = run(engL, 2);
  ckT('...and full manual charging DELIVERS during the LOOP (vital bus, ~1.8 kg/s)',
      engL.cv.chargingDemand === 1.0 && tsLc.charging_flow_actual > 3e-5,
      'charging ' + tsLc.charging_flow_actual.toExponential(2) + ' frac/s');

  var engS = EN.createEngine({});
  run(engS, quiet ? 20 : 30);
  EN.command(engS, 'station_blackout', true);
  var tsS = run(engS, 120);
  ckT('an SBO reads on the contract (ac_available false, station_blackout true) and the ' +
      'demanded MDAFW delivers NOTHING while the steam-driven TDAFW carries the plant',
      tsS.ac_available === false && tsS.station_blackout === true &&
      engS.aw.mdafwRunning === true && engS.aw.tdafwRunning === true &&
      Math.abs(tsS.afw_flow_normalized - 2 / 3) < 0.01,
      'afw ' + tsS.afw_flow_normalized.toFixed(3) + ' = the TDAFW-only fraction');
  EN.command(engS, 'pzr_heaters_manual', 1.0);
  engS._plcsAuto = false; engS.cv.chargingDemand = 1.0;
  var tsSh = run(engS, 5);
  ckT('the SAME re-load and charging lineup under SBO delivers zero — the vital bus is DEAD',
      engS.pz.shedLatch === false && (engS._pzr.heater_kW || 0) === 0 &&
      engS.cv.chargingDemand === 1.0 && tsSh.charging_flow_actual === 0,
      'heaters 0 kW, charging 0 at full manual demand');
  EN.command(engS, 'station_blackout', false);
  var tsSr = run(engS, 5);
  ckT('clearing the SBO restores both buses: heaters live (latch was re-loaded), charging ' +
      'delivers at the standing demand, RCPs stay tripped',
      tsSr.ac_available === true && engS._pzr.heater_kW > 100 &&
      tsSr.charging_flow_actual > 3e-5 && engS.sys.pumpTripped === true, '');

  /* SI under blackout, on a plant whose pressure would otherwise take injection: the ECCS
   * wire's own probe — the module gate proves the module, THIS proves the facade passes it */
  var engB = EN.createEngine({});
  run(engB, quiet ? 20 : 30);
  EN.command(engB, 'break_open', { area_m2: 0.002, node: 'cold_leg' });
  var tsB = null, tSI = null;
  for (var kb = 0; kb < 240 / DT; kb++) {
    tsB = EN.step(engB, DT);
    if (tSI === null && tsB.hpi_flow_normalized > 0.05) { tSI = (kb + 1) * DT; break; }
  }
  ckT('fixture: the 20 cm2 break brings SI flow on its own', tSI !== null,
      tSI !== null ? ('flowing at t=' + tSI.toFixed(1) + ' s') : 'no SI flow in 240 s');
  EN.command(engB, 'station_blackout', true);
  var tsB2 = run(engB, 2);
  ckT('a station blackout STOPS the safety injection mid-LOCA (the facade\'s ECCS wire)',
      tsB2.hpi_flow_normalized === 0 && engB.ec.hhsiRunning === true,
      'flow 0 with the run flag standing');
  EN.command(engB, 'station_blackout', false);
  var tsB3 = run(engB, 2);
  ckT('...and restoring the buses resumes it at the standing lineup',
      tsB3.hpi_flow_normalized > 0.05, 'flow ' + tsB3.hpi_flow_normalized.toFixed(2));
  /* THE OPERATOR'S CHARGING PUMP OFF STOPS SEAL INJECTION (2026-12-11, critic H2). The shell latched
   * `_chargingPumpOn` and the lamp read it, but the engine never passed it to stepCVCS, so OFF stopped
   * the pump in name only: measured 5 gpm entering with the pump off for 300 cycles. */
  var engP = EN.createEngine({});
  var tsP0 = run(engP, 5);
  engP._chargingPumpOn = false;
  var tsP1 = run(engP, 5);
  engP._chargingPumpOn = true;
  var tsP2 = run(engP, 5);
  ckT('the operator stopping the charging pump stops seal injection, and starting it restores it',
      Math.abs(tsP0.seal_injection_flow_actual * 450000 - 5) < 0.05 && tsP1.seal_injection_flow_actual === 0 &&
      Math.abs(tsP2.seal_injection_flow_actual * 450000 - 5) < 0.05,
      'running ' + (tsP0.seal_injection_flow_actual * 450000).toFixed(2) + ' gpm, stopped ' +
      (tsP1.seal_injection_flow_actual * 450000).toFixed(2) + ', restarted ' + (tsP2.seal_injection_flow_actual * 450000).toFixed(2));

  /* ---- THE CONDENSER WIRES (#874) — one probe per half, each with its own injection. ---- */
  head('THE CONDENSER WIRES  [dump heat reaches the shell; the two sourced turbine trips]');
  var IHG = 0.2953;
  /* (b) a turbine trip onto the dumps: the shell must feel the dump steam. No heat would put
   * it at the circulating-water saturation value (the 29.57 inHg the audit measured). */
  var engV = EN.createEngine({});
  run(engV, 10);
  EN.command(engV, 'turbine_trip', true);
  var tsV = run(engV, 10);
  var vNoHeat = 101.325 - W.P_sat(engV.cd.cw_inlet_c) * 1000;
  ckT('a turbine trip onto the dumps: the dump steam HEATS the shell (vacuum well short of the ' +
      'no-heat value) — #874 b',
      engV.cd.last_dump_kgs > 1 && tsV.condenser_vacuum_kpa < vNoHeat - 2 &&
      engV._lastCr.dump_duty_kW > engV.cd.last_dump_kgs * 2000,
      'dumps ' + engV.cd.last_dump_kgs.toFixed(1) + ' kg/s, ' + (engV._lastCr.dump_duty_kW / 1000).toFixed(1) + ' MW to the shell, vacuum ' + (tsV.condenser_vacuum_kpa * IHG).toFixed(2) +
      ' inHg (' + tsV.condenser_vacuum_kpa.toFixed(2) + ' kPa) vs no-heat ' + (vNoHeat * IHG).toFixed(2) + ' inHg');
  /* (a1) the solenoid: losing ALL circulating water trips the turbine at once, with the vacuum
   * still good — the shell has a heat capacity now, so it is NOT the vacuum that trips it */
  var engW = EN.createEngine({});
  run(engW, 10);
  EN.command(engW, 'cw_pumps', false);
  var tsW = run(engW, 0.5);
  ckT('loss of ALL circulating water trips the turbine by itself (Ginna ch10 solenoid), the ' +
      'vacuum still above the 20 inHg diaphragm',
      engW.tb.tripped === true && tsW.condenser_vacuum_kpa * IHG > 25,
      'tripped ' + engW.tb.tripped + ' at ' + (tsW.condenser_vacuum_kpa * IHG).toFixed(2) + ' inHg true');
  /* (a2) a slow loss: C-9 goes first, the turbine at the sourced 20 inHg of TRUE vacuum */
  var engX = EN.createEngine({}), tX = 0, c9At = null, trAt = null, vAt = null;
  run(engX, 5);
  while (tX < 420 && trAt === null) {
    engX.cd.fouling = Math.min(0.97, tX / 400);
    var tsX = EN.step(engX, DT); tX += DT;
    if (c9At === null && engX._cdAvail === false) c9At = tX;
    if (trAt === null && engX.tb.tripped) { trAt = tX; vAt = tsX.condenser_vacuum_kpa * IHG; }
  }
  ckT('a slow vacuum loss removes C-9 BEFORE the turbine trips, and the trip comes at the sourced ' +
      '20 inHg — the old wire tripped on C-9 itself',
      c9At !== null && trAt !== null && trAt - c9At > 1 && Math.abs(vAt - 20) < 0.3,
      'C-9 removed ' + (c9At === null ? '-' : c9At.toFixed(1)) + ' s, trip ' +
      (trAt === null ? '-' : trAt.toFixed(1)) + ' s at ' + (vAt === null ? '-' : vAt.toFixed(2)) + ' inHg');
  /* (c) THE AIR LEAK (#530) — the injectable slow loss. One ride to the trip: the true vacuum
   * crosses the COND VAC LO setpoint (84.7 kPa, layers/control/pwr_control.js cond_vac_low),
   * then C-9 goes with dump_c9_cause 'vacuum' (null on every step before — the #874 critic's
   * open LOW: the engine's vacuum branch had never been reached with the pumps running), then
   * the turbine at the sourced 20 inHg. The pace is FITTED (DESIGN_COMPANION §8.50). */
  var engY = EN.createEngine({}), tY = 0, loY = null, c9Y = null, trY = null, vtrY = null,
      causeBefore = 'none-seen', causeAt = null;
  run(engY, 5);
  EN.command(engY, 'condenser_air_leak', 1);
  while (tY < 700 && trY === null) {
    var tsY = EN.step(engY, DT); tY += DT;
    if (loY === null && tsY.condenser_vacuum_kpa <= 84.7) loY = tY;
    if (c9Y === null) {
      if (tsY.dump_c9 === false) { c9Y = tY; causeAt = tsY.dump_c9_cause; }
      else if (tsY.dump_c9_cause !== null) causeBefore = tsY.dump_c9_cause;
      else if (causeBefore === 'none-seen') causeBefore = null;
    }
    if (trY === null && engY.tb.tripped) { trY = tY; vtrY = tsY.condenser_vacuum_kpa * IHG; }
  }
  ckT('an air leak takes the vacuum in order: COND VAC LO level, then C-9, then the 20 inHg trip, ' +
      'each at least a minute apart (#530)',
      loY !== null && c9Y !== null && trY !== null && c9Y - loY > 60 && trY - c9Y > 60 &&
      Math.abs(vtrY - 20) < 0.3,
      'LO level ' + (loY === null ? '-' : loY.toFixed(1)) + ' s, C-9 ' + (c9Y === null ? '-' : c9Y.toFixed(1)) +
      ' s, trip ' + (trY === null ? '-' : trY.toFixed(1)) + ' s at ' + (vtrY === null ? '-' : vtrY.toFixed(2)) + ' inHg');
  ckT('the dump card names the cause: dump_c9_cause null while C-9 stands, \'vacuum\' when an air ' +
      'leak takes it with the pumps running (#874 critic LOW)',
      causeBefore === null && causeAt === 'vacuum',
      'before ' + JSON.stringify(causeBefore) + ', at the loss ' + JSON.stringify(causeAt));
  /* (d) RECOVERY: the same leak cleared a minute after C-9 goes — the ejectors draw the air
   * down and the turbine is saved, C-9 comes back. */
  var engZ = EN.createEngine({}), tZ = 0, c9Z = null, clrZ = null, backZ = null, vMinZ = 99, tsZ;
  run(engZ, 5);
  EN.command(engZ, 'condenser_air_leak', 1);
  while (tZ < 900) {
    tsZ = EN.step(engZ, DT); tZ += DT;
    if (c9Z === null && tsZ.dump_c9 === false) c9Z = tZ;
    if (c9Z !== null && clrZ === null && tZ >= c9Z + 60) { EN.command(engZ, 'condenser_air_leak', 0); clrZ = tZ; }
    if (clrZ !== null) vMinZ = Math.min(vMinZ, tsZ.condenser_vacuum_kpa * IHG);
    if (clrZ !== null && backZ === null && tsZ.dump_c9 !== false) backZ = tZ;
  }
  ckT('clearing the leak a minute after C-9 is lost saves the turbine: the ejectors recover the ' +
      'vacuum and C-9 returns (#530)',
      clrZ !== null && !engZ.tb.tripped && backZ !== null && vMinZ > 20 &&
      tsZ.condenser_vacuum_kpa * IHG > 25,
      'cleared ' + (clrZ === null ? '-' : clrZ.toFixed(1)) + ' s, lowest ' + vMinZ.toFixed(2) + ' inHg, C-9 back ' +
      (backZ === null ? '-' : backZ.toFixed(1)) + ' s, tripped ' + engZ.tb.tripped + ', ' +
      (tsZ.condenser_vacuum_kpa * IHG).toFixed(2) + ' inHg at 900 s');
  /* (e) THE C-9 BAND IS A LATCH (#530 critic H2): the leak plus a cut to 50 MWe at 100 s parks
   * the shell near the removal point. With the removal point used both ways the dumps cycled
   * 0 <-> 100 %: MEASURED 224 C-9 transitions in 600 s (full stack). Latched, a handful. */
  var engC = EN.createEngine({}), tC = 0, flipsC = 0, prevC = true, tsC;
  run(engC, 5);
  EN.command(engC, 'condenser_air_leak', 1);
  while (tC < 600) {
    if (tC >= 100 && tC < 100 + DT) EN.command(engC, 'load_mwe', 50);
    tsC = EN.step(engC, DT); tC += DT;
    if (tsC.dump_c9 !== prevC) { flipsC++; prevC = tsC.dump_c9; }
  }
  ckT('an air leak with a load cut does not chatter C-9: at most 3 changes of state in 600 s ' +
      '(out at 7.6 inHg abs, back only below 5.0) — #530 critic H2',
      flipsC >= 1 && flipsC <= 3, flipsC + ' C-9 transitions, vacuum ' + (tsC.condenser_vacuum_kpa * IHG).toFixed(2) + ' inHg at 600 s');
  /* (f) THE DUMP VALVE STROKES (#945). A turbine trip from full power puts the turbine-trip
   * controller at 100 % and both trip-open bistables in: the valve the relief layer passes steam
   * through must take the sourced trip-open stroke (3 s; Ginna UFSAR 10.7.1 "within 5 sec", WTSM
   * 11.2.2.5 "within two to three seconds"), not land in one 20 ms step as it did before #945. */
  var engS = EN.createEngine({}), tS = 0, at1 = null, fullS = null, tsS;
  run(engS, 5);
  EN.command(engS, 'turbine_trip', true);
  while (tS < 5) {
    tsS = EN.step(engS, DT); tS += DT;
    if (at1 === null && tS >= 1 - 1e-9) at1 = tsS.steam_dump_valve_pct;
    if (fullS === null && tsS.steam_dump_valve_pct >= 99.9) fullS = tS;
  }
  ckT('a turbine trip strokes the dumps open over the trip-open stroke, not in one step (#945)',
      at1 !== null && at1 > 25 && at1 < 45 && fullS !== null && fullS > 2.5 && fullS < 3.5,
      'dump ' + (at1 === null ? '-' : at1.toFixed(1)) + ' % at 1 s, full at ' + (fullS === null ? '-' : fullS.toFixed(2)) + ' s');

  }

  if (grp('H')) {
  /* ---- 7. THE SGTR (#507 wave 5) — a break whose destination is the SG. Area [UNVERIFIED]
   * (no tube geometry in any lane's corpus): typical Westinghouse 0.75 in OD x 0.048 in wall,
   * double-ended 4.33e-4 m2. Measured 2026-08-22 at sev 0.4: initial 20.9 kg/s, 6.3 at
   * 300 s tracking the sqrt(dP) drive; OTdT trip 55.2 s, SI (lo pzr press) 69.7 s;
   * containment NEVER moves — the bypass signature. ---- */
  head('THE SGTR  [primary mass lands in the SG; containment sees nothing; the dP is the EOP]');
  var engT = EN.createEngine({});
  run(engT, quiet ? 20 : 30);
  var ctP0 = EN.step(engT, DT).containment_pressure_mpa;
  var dP0 = engT.sys.P - engT.sg.P;
  EN.command(engT, 'break_open', { area_m2: 0.4 * 4.33e-4, node: 'sg_primary' });
  run(engT, 1);
  var leak0 = engT._sgtrKgs;
  ckT('a 40 % double-ended tube rupture leaks primary water at the sourced-shape rate',
      leak0 > 15 && leak0 < 30, leak0.toFixed(1) + ' kg/s initial (full DER measures ~52; ' +
      'the "1982 Ginna ~48" comparison is RECALLED and in no corpus — UNVERIFIED, #510 M-15 ' +
      '— the declared ~2x break-model overstatement is the honest error bar)');
  /* THE SG LEDGER, not a level (#872 critic M3): dM_sg - integral(main feed + aux feed - steam delivered) is what the
   * LEAK added, whatever the feed controller did with the gauge. Wrapped around stepSG for the 300 s. */
  var sgRaw = G.stepSG, sgLeakIn = 0, sgNet = 0, sgM0 = engT.sg.mass;
  G.stepSG = function (sgx, tav, dtx, d) {
    var m0 = sgx.mass, leakNow = engT._sgtrKgs || 0;
    var r = sgRaw(sgx, tav, dtx, d);
    sgNet += (sgx.mass - m0) - dtx * ((d.feed || 0) + (d.afw_kgs || 0) - r.steam_delivered_kgs);
    sgLeakIn += dtx * leakNow;
    return r;
  };
  var tsT;
  try { tsT = run(engT, 300); } finally { G.stepSG = sgRaw; }
  var leak300 = engT._sgtrKgs, dP300 = engT.sys.P - engT.sg.P;
  /* #872: 1.34, not 1.1. Since the steam-flow shrink, main feed chases the trip's indicated
   * shrink until isolation and adds ~0.29 of nominal mass ON ITS OWN — MEASURED 2026-12-12:
   * 1.39 with the leak, 1.29 with the leak severed (the 'SG never consumes the stream' mutation),
   * so a level threshold sat on a bifurcation (0.05 each side). Re-cast as the SG's own mass ledger
   * (critic M3): the claim is unchanged, the LEAK's mass lands in the SG, and it no longer depends
   * on what the feed controller does with the gauge. */
  ckT('the leak\'s mass LANDS IN the SG ledger — the sourced overfill hazard (§15.6.3): dM - int(feed + AFW - steam) >= 0.8 x int(leak) over 300 s',
      sgLeakIn > 1000 && sgNet >= 0.8 * sgLeakIn,
      'leaked ' + sgLeakIn.toFixed(0) + ' kg, SG ledger gained ' + sgNet.toFixed(0) + ' kg beyond feed - steam (' +
      (sgNet / Math.max(1, sgLeakIn)).toFixed(3) + ' of it), mass frac ' + tsT.sg_mass_frac.toFixed(2));
  ckT('the plant answers unscripted: reactor trip and safety injection both latched',
      tsT.scrammed === true && engT.pt.si === true,
      'trip ' + engT.pt.trip_cause + ', SI ' + engT.pt.si_cause);
  ckT('CONTAINMENT NEVER MOVES — the bypass signature that diagnoses an SGTR',
      Math.abs(tsT.containment_pressure_mpa - ctP0) < 1e-6,
      'ctmt ' + (ctP0 * 145.038).toFixed(2) + ' psia before and after ' +
      engT.brk.discharged_kg.toFixed(0) + ' kg discharged');
  ckT('the leak TAPERS on the sqrt(dP) drive — depressurizing toward the ruptured SG is ' +
      'the sourced EOP, and the physics rewards it',
      Math.abs(leak300 / leak0 - Math.sqrt(dP300 / dP0)) < 0.1,
      'leak ratio ' + (leak300 / leak0).toFixed(3) + ' vs sqrt(dP ratio) ' +
      Math.sqrt(dP300 / dP0).toFixed(3));
  /* the one-break slot: a LOCA REPLACES the SGTR (declared — one break at a time) */
  EN.command(engT, 'break_open', { area_m2: 2e-4, node: 'cold_leg' });
  var tsT2 = run(engT, 5);
  ckT('a new break REPLACES the tube rupture (one-break slot, declared): the SGTR stream ' +
      'stops and containment starts receiving',
      engT.brk.node === 'cold_leg' && engT._sgtrKgs === 0 &&
      tsT2.containment_pressure_mpa > ctP0 + 1e-5,
      'ctmt now ' + (tsT2.containment_pressure_mpa * 145.038).toFixed(2) + ' psia');

  /* ---- #566: TWO STREAMS, EACH AT ITS OWN ENTHALPY. A small break plus a lifted PORV is
   * the compound casualty (seal leak + feed-and-bleed); reconstruct containment's energy
   * ledger from each stream's OWN carrier and require the module's ledger to match. Under
   * the pick-one form the relief (~2,700 kJ/kg steam) is booked at the break's ~1,240 and
   * the tallies diverge by MJ within seconds. ---- */
  var engCT = EN.createEngine({});
  run(engCT, 10);
  EN.command(engCT, 'porv_stick', true); EN.command(engCT, 'porv_manual', true);
  EN.command(engCT, 'break_open', { area_m2: 2e-5, node: 'cold_leg' });
  var ctBK = RD.break_, ctRawBreak = ctBK.stepBreak, ctRawPz = PZ.stepPressurizer;
  var ctExp = 0, ctBoth = 0, ctSteps = 0, ctBrH = 0, ctPzH = 0;
  ctBK.stepBreak = function (bk, sy, dt, d) {
    var r = ctRawBreak(bk, sy, dt, d);
    ctBrH = r.mdot_kgs > 0 ? r.mdot_kgs * r.source.h * dt : 0;
    return r;
  };
  PZ.stepPressurizer = function (pz, sy, dt, d) {
    var r = ctRawPz(pz, sy, dt, d);
    ctPzH = (r.relief_kgs || 0) * (r.relief_h || 0) * dt;
    ctSteps++;
    if (ctBrH > 0 && ctPzH > 0) ctBoth++;
    ctExp += ctBrH + ctPzH;
    return r;
  };
  /* SINCE THE RELIEF TANK (owner request 2026-12-12) the relief no longer reaches containment
   * directly: it lands in the tank, and containment receives the break plus what the tank VENTS.
   * The #566 claim is unchanged and asserted on both receivers — each stream at its OWN enthalpy:
   * containment = break + tank vent, and the tank = the relief. Old form re-checked: the sum of the
   * two ledgers' receipts minus the vent is the old containment expectation exactly. */
  var ctE0 = engCT.ctm.energy_in_kJ, prE0 = engCT.ctm.prt.energy_in_kJ, prV0 = engCT.ctm.prt.vent_kJ;
  var ctBrSum = 0, ctPzSum = 0, ctWrapBr = ctBK.stepBreak;
  ctBK.stepBreak = function (bk, sy, dt, d) { var r = ctWrapBr(bk, sy, dt, d); ctBrSum += ctBrH; return r; };
  var ctWrapPz = PZ.stepPressurizer;
  PZ.stepPressurizer = function (pz, sy, dt, d) { var r = ctWrapPz(pz, sy, dt, d); ctPzSum += ctPzH; return r; };
  try { run(engCT, 60); }
  finally { ctBK.stepBreak = ctRawBreak; PZ.stepPressurizer = ctRawPz; }
  var ctGot = engCT.ctm.energy_in_kJ - ctE0, prGot = engCT.ctm.prt.energy_in_kJ - prE0,
      prVent = engCT.ctm.prt.vent_kJ - prV0;
  ckT('containment books the break and the relief TANK\'s vent, and the tank the relief, each at its OWN enthalpy (both flowing)',
      ctBoth > 0.9 * ctSteps && ctExp > 0 && ctPzSum > 0 &&
      Math.abs(ctGot - (ctBrSum + prVent)) < 1e-6 * ctExp &&
      Math.abs(prGot - ctPzSum) < 1e-6 * ctPzSum &&
      Math.abs((ctGot + prGot - prVent) - ctExp) < 1e-6 * ctExp,
      'containment ' + (ctGot / 1000).toFixed(2) + ' MJ vs break ' + (ctBrSum / 1000).toFixed(2) + ' + vent ' +
      (prVent / 1000).toFixed(2) + '; tank ' + (prGot / 1000).toFixed(2) + ' MJ vs relief ' + (ctPzSum / 1000).toFixed(2) +
      ' over 60 s, both streams live on ' + ctBoth + '/' + ctSteps + ' steps');
  /* SINGLE-STREAM BREAK ACCOUNTING (#140, spill removed 2026-12-14). A 20 cm2 cold-leg break, safety injection on:
   * containment's mass intake must equal the break's booked discharge + the relief tank's vent, to the gram --
   * every injected kg reaches the vessel and nothing else rides the break into the building. */
  var engSp = EN.createEngine({});
  run(engSp, 10);
  EN.command(engSp, 'break_open', { area_m2: 2e-3, node: 'cold_leg' });
  engSp.ec.hhsiRunning = true; engSp.ec.lhsiRunning = true;
  var spM0 = engSp.ctm.mass_in_kg, spB0 = engSp.brk.discharged_kg, spV0 = engSp.ctm.prt.vent_kg, spI0 = engSp.ec.injected_kg;
  run(engSp, 240);
  var spIn = engSp.ctm.mass_in_kg - spM0, spBr = engSp.brk.discharged_kg - spB0, spV = engSp.ctm.prt.vent_kg - spV0,
      spI = engSp.ec.injected_kg - spI0;
  ckT('a cold-leg break with safety injection on: containment intake = break + tank vent, to the gram (no second stream)',
      engSp.sys.beyond_model !== true && spI > 0 && spBr > 0 && Math.abs(spIn - (spBr + spV)) < 1e-6 * spIn,
      'over 240 s: containment took ' + spIn.toFixed(1) + ' kg = break ' + spBr.toFixed(1) + ' + vent ' + spV.toFixed(1) +
      ' kg; SI injected ' + spI.toFixed(1) + ' kg');
  /* A HELD STEP (critic round 1, L1): the plant accepted none of the step, so the relief tank must
   * not step either — the old form stepped it over `dt` while containment booked its vent only on an
   * accepted step, so a held step's vent left the tank and arrived nowhere. Fixture: an OPEN, hot
   * tank (venting every step), one step forced held. Then the ledger across ordinary steps: every
   * kg the tank vents arrives in containment (no break open). */
  var engHS = EN.createEngine({});
  run(engHS, 2);
  engHS.ctm.prt.ruptured = true; engHS.ctm.prt.h_w = RD.water.h_f(0.5); engHS.ctm.prt.T_c = RD.water.T_sat(0.5);
  var hsRaw = S.stepPlant, hsHold = 1;
  S.stepPlant = function (sy, dt, d) { var r = hsRaw(sy, dt, d); if (hsHold-- > 0) { r.dt_accepted = 0; } return r; };
  var hsV0 = engHS.ctm.prt.vent_kg, hsC0 = engHS.ctm.mass_in_kg, hsW0 = engHS.ctm.prt.m_w;
  try { EN.step(engHS, 0.02); } finally { S.stepPlant = hsRaw; }
  var hsHeldOk = engHS.ctm.prt.vent_kg === hsV0 && engHS.ctm.mass_in_kg === hsC0 && engHS.ctm.prt.m_w === hsW0;
  var hsV1 = engHS.ctm.prt.vent_kg, hsC1 = engHS.ctm.mass_in_kg;
  run(engHS, 2);
  var hsDv = engHS.ctm.prt.vent_kg - hsV1, hsDc = engHS.ctm.mass_in_kg - hsC1;
  ckT('a HELD step moves the relief tank not at all, and across ordinary steps every kg it vents arrives in containment',
      hsHeldOk && hsDv > 1 && Math.abs(hsDc - hsDv) < 1e-9 * hsDv,
      'held step: tank vent +' + (engHS.ctm.prt.vent_kg - hsV0 - hsDv).toExponential(1) + ' kg; then vented ' + hsDv.toFixed(3) +
      ' kg, containment received ' + hsDc.toFixed(3) + ' kg');
  }

  if (grp('S')) {
  /* ---- THE GOVERNOR VALVES (#873) ------------------------------------------------------------
   * The defect: 50 % Power, load demand to 100 MWe, rods untouched — the plant made 100.0 MWe at
   * 492 psia (3.394 MPa) with the governor reading 99 %, because the turbine was admitted
   * whatever flow its demand needed at any pressure. The claim pinned here is the INVARIANT the
   * defect violated: steam flow can never exceed what the wide-open valves pass at the steam
   * pressure there is, and when that is the limit the valves read wide open and output falls
   * short of demand. Ginna UFSAR ch10 §10.2.2; WAT 05 (ML11216A094) §5.4.4. */
  head('THE GOVERNOR VALVES  [short of steam pressure the valves go wide open and output falls short]');
  var engS = EN.createEngine({ initial_state: 'hot_full_power' });
  var tsS0 = run(engS, 30);
  ckT('at rated the valves have the sourced VWO margin and the plant makes rated',
      Math.abs(tsS0.mwe_output - 100) < 0.1 &&
      Math.abs(tsS0.governor_valve_pct - 100 / TB.TURB.vwo_margin) < 0.5,
      'MWe ' + tsS0.mwe_output.toFixed(3) + ', governor ' + tsS0.governor_valve_pct.toFixed(2) +
      ' % (want ' + (100 / TB.TURB.vwo_margin).toFixed(2) + ')');
  var engS2 = EN.createEngine({ initial_state: '50_percent' });
  EN.command(engS2, 'load_mwe', 100);
  var tsS = run(engS2, quiet ? 600 : 900);
  var capS = TB.TURB.vwo_margin * tsS.steam_pressure_mpa / TB.TURB.P_rated_mpa;
  ckT('50 % Power dialled to 100 MWe on untouched rods: valves wide open, output short of demand',
      tsS.governor_valve_pct > 99.9 && tsS.mwe_output < 95 && tsS.load_imbalance_mwe > 5 &&
      tsS.steam_pressure_mpa < TB.TURB.P_rated_mpa,
      'MWe ' + tsS.mwe_output.toFixed(1) + ' against 100, governor ' +
      tsS.governor_valve_pct.toFixed(1) + ' %, steam ' + (tsS.steam_pressure_mpa * 145.038).toFixed(0) +
      ' psia (' + tsS.steam_pressure_mpa.toFixed(3) + ' MPa)');
  ckT('...and the steam flow is the wide-open capacity at that pressure, not the demand',
      Math.abs(tsS.steam_flow_normalized - capS) < 0.01 * capS,
      'flow ' + tsS.steam_flow_normalized.toFixed(4) + ' of rated, capacity ' + capS.toFixed(4));

  /* ---- HIGH-HIGH STEAM FLOW IS STEAM-LINE ISOLATION WITH SI (2026-12-14) ---------------------
   * Ginna TS Bases B 3.3.2 Fn 4e (ML20339A221): "The main steam lines isolate only if the
   * high-high steam flow signal occurs coincident with an SI signal." The defect: one steam-flow
   * channel failed high started SI and tripped the reactor at 2.1 s (MEASURED, TUNING_LOG
   * develop-n). Here the ENGINE half: the failed channel alone moves nothing; with the SI latch
   * standing (a fixture — manual SI is unmodeled) the MSIV strokes shut. The logic half rides
   * run_pwr2_protection. */
  head('HIGH-HIGH STEAM FLOW  [alone: nothing; with SI standing: the MSIV shuts]');
  var engH = EN.createEngine({ initial_state: 'hot_full_power' });
  run(engH, 2);
  /* the row reads the VENTURI channel since the hhsf critic (MEDIUM-1): sg_steam_flow */
  EN.command(engH, 'instrument_fail', { id: 'sg_steam_flow', mode: 'high' });
  var tsH = run(engH, 10);
  ckT('one steam-flow channel failed high, 10 s: no SI, no reactor trip, MSIV open',
      engH.pt.si === false && engH.pt.reactor_trip === false && engH.msiv.pos === 1 &&
      engH.rpsReport.msli_asserted_now === true,
      'si ' + engH.pt.si + ', trip ' + engH.pt.reactor_trip + ' (' + engH.pt.trip_cause + '), MSIV ' +
      engH.msiv.pos.toFixed(2) + ', bistable ' + engH.rpsReport.msli_asserted_now);
  engH.pt.si = true; engH.pt.si_cause = 'fixture';
  run(engH, 8);
  ckT('...and with the SI latch standing the MSIV strokes shut (eng.msiv.pos < 0.05 in 8 s)',
      engH.rpsReport.msli_steam_flow === true && engH.msiv.open === false && engH.msiv.pos < 0.05,
      'msli_steam_flow ' + engH.rpsReport.msli_steam_flow + ', MSIV ' + engH.msiv.pos.toFixed(2));
  }

  if (grp('I')) {
  /* ---- 8. THE FAILURE LEVERS (#507 wave 6): the two that live in THIS file's caller's-half
   * and rod-drive logic — ATWS and the withdrawal runaway. The rows themselves ride the
   * shell gate; here the MECHANISM is pinned. ---- */
  head('THE FAILURE LEVERS  [ATWS: the latch stands, the rods do not; gravity beats a drive]');
  var engI = EN.createEngine({});
  run(engI, quiet ? 20 : 30);
  /* THE CLAIM IS THAT THE RODS DID NOT MOVE, so read where they were (#704). This asserted
   * `=== bank()`, which was the same thing only while the at-power initial condition booted on
   * its upper stop; the check's own name still said "at 200", two bank scales out of date. */
  var rodI0 = engI.rodSteps;
  EN.command(engI, 'scram_block', true);
  EN.command(engI, 'scram');
  var tsI = run(engI, 5);
  ckT('a blocked scram LATCHES the trip — annunciated, turbine tripped — with the rods exactly ' +
      'where the operator left them',
      engI.pt.reactor_trip === true && engI.pt.trip_cause === 'manual' &&
      engI.tb.tripped === true && engI.rodSteps === rodI0 && tsI.scrammed === true,
      'the failure is the DROP, not the logic — which is what an ATWS is');
  EN.command(engI, 'scram_block', false);
  EN.command(engI, 'reset_protection', true);
  EN.command(engI, 'scram');
  run(engI, 5);
  ckT('...and after the block clears, reset + scram drops the rods (a fresh edge — the ' +
      'spent one is not retroactive, declared)',
      engI.rodSteps < 100 && engI.pt.reactor_trip === true, '');

  /* the fixture is the SHELL gate's measured one — 60 MWe, a shallow 25-step insert. The
   * first draft inserted 50 steps at FULL load and the RPS terminated the excursion mid-ride
   * (150 -> 0.0 measured): the plant answering an uncontrolled withdrawal is UFSAR 15.4's
   * own credited story, but it is a different claim than "the drive moves", and this check
   * asserts the drive. */
  var engJ = EN.createEngine({});
  run(engJ, quiet ? 20 : 30);
  EN.command(engJ, 'load_mwe', 60);
  run(engJ, 120);
  EN.command(engJ, 'rod_target', 175);
  run(engJ, 60);
  var sJ0 = engJ.rodSteps;
  EN.command(engJ, 'rod_runaway', 2.63);
  run(engJ, 10);
  var thrJ = false;
  try { EN.command(engJ, 'rod_target', 100); } catch (eJ) { thrJ = /REFUSED/.test(eJ.message); }
  ckT('a rod runaway drives OUTWARD at its own rate, target ignored, rod commands REFUSED',
      engJ.rodSteps > sJ0 + 20 && thrJ === true,
      sJ0.toFixed(0) + ' -> ' + engJ.rodSteps.toFixed(1) + ' steps in 10 s at 2.63/s');
  EN.command(engJ, 'scram');
  run(engJ, 5);
  ckT('...and a WORKING scram beats the drive: rods drop, the runaway clears',
      engJ.rodSteps < 50 && engJ.runaway === null, 'gravity wins');

  /* ---- 8b. THE TRIP BREAKERS TAKE THE DRIVE'S POWER (#545) ----------------------------------
   * [sourced] Ginna TS Bases B 3.3.1 (ML20339A221): "Opening of the RTBs interrupts power to
   * the CRDMs, which allows the shutdown rods and control rods to fall into the core by
   * gravity". So a LATCHED trip means no drive power, either bank, either direction.
   *
   * WHAT THIS REPLACES. Measured on the pre-fix tree, full facade: scram from hot_full_power,
   * rods 0/0 and 2.71 % at t+10 s, then `rod_start {direction:1}` ACCEPTED on both groups and
   * the plant back at 61.18 % true power / 61.93 % core heat / 598.4 degF at t+910 s, rods
   * 200/200 — with `scrammed` true on the true state, on the instrument and in the kernel at
   * once, while hi_flux_lo sat at 0.6170 against its 0.350 setpoint, asserted, TRIPPING, held
   * 751.6 s, and could not act because the latch it would set was already set. The rods were
   * the one trip consumer wired to the latch's rising EDGE; every other one below it is
   * level-held.
   *
   * THE POWER CHECK IS THE POINT, not the step count: a hold that stopped the rods but left a
   * critical core would read identically at 0/0 for the first minute. */
  head('THE TRIP BREAKERS  [a latched trip is rod drive power removed, both banks, both ways]');
  var engT = EN.createEngine({});
  run(engT, quiet ? 20 : 60);
  EN.command(engT, 'scram');
  var tsT10 = run(engT, 10);
  var sT0 = engT.rodSteps, sdT0 = engT.sdSteps;
  var thrTc = false, thrTs = false;
  try { EN.command(engT, 'rod_target', bank()); } catch (eT1) { thrTc = /ROD DRIVE BLOCKED/.test(eT1.message); }
  try { EN.command(engT, 'sd_target', 200); } catch (eT2) { thrTs = /ROD DRIVE BLOCKED/.test(eT2.message); }
  ckT('under a latched trip BOTH bank doors refuse by name — not silently clamped (#551 law)',
      thrTc === true && thrTs === true && engT.rodTarget === 0 && engT.sdTarget === 0,
      'targets untouched at ' + engT.rodTarget + '/' + engT.sdTarget);
  /* THE DEMAND IS PLANTED PAST THE DOOR, AND IT HAS TO BE. The hold and the door are each
   * SUFFICIENT for the operator's own sequence, so a one-sided injection lies (#295): with the
   * door refusing, `rodTarget` never reaches 200, so deleting the level hold moves nothing and
   * its mutation goes blind. Measured — that is exactly what the first draft of this section
   * did. Writing the field directly is the honest reproduction of the OTHER arrival: a standing
   * withdrawal demand already latched when the trip lands (the operator holding WITHDRAW, or an
   * ATWS, where the trip edge never zeroes the targets). */
  engT.rodTarget = 200; engT.sdTarget = 200;
  var tsT = run(engT, 900);
  ckT('...and 900 s of standing withdrawal demand moves neither bank and the core stays down',
      engT.rodSteps === sT0 && engT.sdSteps === sdT0 &&
      tsT.power_pct < 0.5 && tsT.scrammed === true,
      'rods ' + engT.rodSteps.toFixed(1) + '/' + engT.sdSteps.toFixed(1) + ' against a 200/200 ' +
      'demand, power ' + tsT10.power_pct.toFixed(2) + ' -> ' + tsT.power_pct.toFixed(2) +
      ' % (pre-fix: 0/0 -> 200/200 and 2.71 -> 61.18 %)');
  engT.rodTarget = engT.rodSteps; engT.sdTarget = engT.sdSteps;
  /* the RELEASE verbs must survive the guard: the board sends rod_stop on EVERY button
   * release and its mapper sets target := current position. A flat refusal would make
   * letting go of the button an error, which is why the door tests for MOTION. */
  var thrStop = null;
  try { EN.command(engT, 'rod_target', engT.rodSteps); EN.command(engT, 'sd_target', engT.sdSteps); }
  catch (eT3) { thrStop = eT3.message; }
  ckT('...while rod_stop / rod_stop_all still take — the door refuses MOTION, not the press',
      thrStop === null, thrStop ? ('THREW: ' + thrStop.slice(0, 50)) : 'target := position accepted');
  /* THE RESET IS THE WAY OUT, and it must leave no standing motion demand behind — Manuals/03
   * §3.5.1: "The rods stay where they are until you deliberately withdraw them." */
  EN.command(engT, 'reset_protection', true);
  engT.rodTarget = engT.rodSteps; engT.sdTarget = engT.sdSteps;   /* the shell's reset does this */
  EN.command(engT, 'rod_target', 40);
  run(engT, 60);
  ckT('...and after the reset the drive works again — 60 s at normal speed is ~40 steps out',
      engT.rodSteps > 35 && engT.rodSteps <= 42 && engT.pt.reactor_trip === false,
      engT.rodSteps.toFixed(1) + ' steps (' + EN.ROD_SPEEDS.normal.toFixed(3) +
      '/s x 60 s, capped by the 40-step demand)');

  /* THE SHUTDOWN BANK DROPS FROM THE LINEUP IT EXISTS FOR (#902): control bank at 0, shutdown bank
   * out — Hot Standby. The drop used to end when the CONTROL bank was at 0, which here is at once. */
  var engV = EN.createEngine({ initial_state: 'hot_zero_power' });
  EN.step(engV, DT);
  var sdV0 = engV.sdSteps, cV0 = engV.rodSteps;
  EN.command(engV, 'scram');
  run(engV, 10);
  ckT('a trip from Hot Standby (control bank at 0, shutdown bank out) drops the SHUTDOWN bank too',
      cV0 === 0 && sdV0 === bank() && engV.rodSteps === 0 && engV.sdSteps === 0,
      'control ' + cV0 + ' -> ' + engV.rodSteps.toFixed(1) + ', shutdown ' + sdV0 + ' -> ' +
      engV.sdSteps.toFixed(1) + ' (pre-fix: 627 -> 620.7)');

  /* UNDER AN ATWS THE BREAKERS ARE SHUT, SO THE DRIVE STILL WORKS (#903, 2026-12-14) [sourced,
   * Ginna UFSAR ch15 §15.8.3.1-2, ML20339A101: the failure is "dominated by common mode failures
   * of the trip breakers", and the operator action assumed is "Manual rod insertion initiated
   * within the first 60 seconds"]. This check refused INSERT under the 2026-08-28 menu selection
   * "Refuse both directions", put on the premise that an ATWS leaves the breakers open; the
   * normal-trip half of that ruling is the engT block above, unchanged. MEASURED before: the
   * command threw ROD DRIVE BLOCKED and the bank held. */
  var engU = EN.createEngine({});
  run(engU, quiet ? 20 : 30);
  var rodU0 = engU.rodSteps;                     /* where the bank sits, not where the stop is (#704) */
  EN.command(engU, 'scram_block', true);
  EN.command(engU, 'scram');
  run(engU, 5);
  var thrU = false, thrBoron = null;
  try { EN.command(engU, 'rod_target', 0); } catch (eU) { thrU = /ROD DRIVE BLOCKED/.test(eU.message); }
  try { EN.command(engU, 'boron_rate', 0.05); } catch (eU2) { thrBoron = eU2.message; }
  run(engU, 30);
  var expU = EN.ROD_SPEEDS.normal * 30, dU = rodU0 - engU.rodSteps;
  ckT('ATWS: the INWARD command is accepted and drives the bank in at the selected speed (48 steps/min)',
      thrU === false && Math.abs(dU - expU) < 0.1 * expU && engU.pt.reactor_trip === true,
      rodU0.toFixed(1) + ' -> ' + engU.rodSteps.toFixed(1) + ' steps in 30 s (expected ' + expU.toFixed(1) + ')');
  ckT('...and emergency boration is reachable alongside it',
      thrBoron === null, thrBoron ? ('THREW: ' + thrBoron.slice(0, 50)) : 'boron_rate accepted, ' + engU.cv.boron_rate_cmd + ' ppm/s');
  /* ...AND CLEARING THE FAILURE LETS THEM FALL (#903). The breakers are open and the failure was
   * all that held the rods up; the drop used to start only on the trip's rising edge, long past.
   * The paired arm keeps it honest: clearing with NO trip standing must move nothing. */
  var engW = EN.createEngine({});
  run(engW, 5);
  var rodW0 = engW.rodSteps;
  EN.command(engW, 'scram_block', true); run(engW, 1);
  EN.command(engW, 'scram_block', false); run(engW, 5);
  EN.command(engU, 'scram_block', false);
  run(engU, 5);
  ckT('clearing a failure to scram under a standing trip drops BOTH banks; with no trip it moves nothing (#903)',
      engU.rodSteps === 0 && engU.sdSteps === 0 && engW.rodSteps === rodW0 && engW.sdSteps === bank(),
      'tripped: control ' + rodU0 + ' -> ' + engU.rodSteps.toFixed(1) + ', shutdown -> ' +
      engU.sdSteps.toFixed(1) + '; untripped: ' + rodW0 + ' -> ' + engW.rodSteps.toFixed(1));
  /* a continuous-withdrawal DRIVE fault is downstream of the same power supply. Under an ATWS
   * that supply is NOT interrupted (#903: the breakers failed shut), so the fault keeps driving —
   * which is why the source's long-term action is "Tripping rod drive motor-generator sets"
   * (Ginna UFSAR ch15 §15.8.3.2 D). Was: held by the latch, 175.0 -> 175.1 steps over 120 s. */
  var engV = EN.createEngine({});
  run(engV, quiet ? 20 : 30);
  EN.command(engV, 'load_mwe', 60);
  run(engV, 120);
  EN.command(engV, 'rod_target', 175);
  run(engV, 60);
  EN.command(engV, 'scram_block', true);
  EN.command(engV, 'rod_runaway', 5.0);
  var sV0 = engV.rodSteps;
  EN.command(engV, 'scram');
  run(engV, 120);
  ckT('ATWS + rod runaway: the breakers are shut, so the DRIVE FAULT keeps withdrawing',
      engV.runaway !== null && engV.rodSteps >= bank() - 0.5 && engV.rodSteps - sV0 > 50 &&
      engV.pt.reactor_trip === true,
      sV0.toFixed(1) + ' -> ' + engV.rodSteps.toFixed(1) + ' steps in 120 s at 5.0/s (full out is ' + bank() + ')');

  /* #898: the ADV's automatic demand reads the GAUGE. Both directions, at power, true steam 827 psia. */
  var engAdv = EN.createEngine({});
  run(engAdv, 5);
  EN.command(engAdv, 'instrument_fail', { id: 'steam_pressure', mode: 'stuck', value: 7.6 });
  var advHi = run(engAdv, 60).adv_valve_pct;
  EN.command(engAdv, 'instrument_fail', { id: 'steam_pressure', mode: 'stuck', value: 5.0 });
  EN.command(engAdv, 'dump_mode', 'off');
  EN.command(engAdv, 'turbine_trip', true);
  var tsAdv = run(engAdv, 60), advLo = tsAdv.adv_valve_pct;
  ckT('the ADV opens on a steam gauge stuck at 1102 psia and stays shut on one stuck at 725, the safeties lifting on true (#898)',
      advHi > 99 && advLo === 0 && tsAdv.steam_pressure_mpa > 7.28 && tsAdv.sg_safety_open === true,
      advHi.toFixed(1) + ' % then ' + advLo.toFixed(1) + ' % at true ' + (tsAdv.steam_pressure_mpa * 145.038).toFixed(0) + ' psia');

  }

  if (grp('J')) {
  /* ---- 8c. THE INTERMEDIATE-RANGE ROD STOP HOLDS A STARTUP (#572) ---------------------------
   * The protection suite pins the SIGNAL; this pins what the plant does with it, which is the
   * claim that matters: a rod stop that reports and does not hold is the wiring gap this file's
   * header exists to catch.
   *
   * THE REGIME IS THE POINT. At FAST the excursion is steep enough that a flux trip terminates
   * it anyway — which is correct and prototypical, and is exactly why a rod stop is not a
   * substitute for a trip. The stop's own regime is a CONTROLLED withdrawal.
   *
   * ⚠ RE-AIMED FOR #601, AND THE RE-AIM IS ITSELF A MEASUREMENT. This block used to
   * ride ONE PRESS HELD TO 200 and assert the stop parked the bank "short of the trip" for
   * 900 s. That passed because the next trip above the 20 % stop was the 35 % low setting — a
   * 15-point gap. The sourced intermediate-range trip sits at 25 %, so the gap is 5 points, and
   * the standing reactivity already in the core when the stop asserts carries the flux straight
   * through it.
   *
   * MEASURED, with the trip's own setpoint pushed aside so the STOP could be watched alone
   * (blocking the request would have cleared the stop too — that is the #601 pairing):
   *   the stop asserts at 20.08 % / 88.1 steps, the bank goes 88.1 -> 88.2 (the one-step lag)
   *   and STAYS there for 1200 s — the hold is real — while the flux coasts up to a peak of
   *   28.24 % and reads 27.13 % at the end of those 20 plant-minutes.
   * So on THIS core the stop holds the rods and does not hold the power, and the 25 % trip is
   * what ends a held press. That is the sources' own framing rather than a defect — Ginna TS
   * Bases B 3.3.1 Fn 3: limiting further withdrawal *"MAY terminate the transient and eliminate
   * the need to trip the reactor"* — but it is tight: measured, an 86-step target settles at
   * 22.59 % (peak 24.28) and does NOT trip, and 88 steps does. Two steps of bank is the whole
   * margin, because this core's step worth is large against a 5-point window.
   *
   * Both halves are pinned below: the stop's OWN regime (it holds, and the plant survives), and
   * the held press (it holds the bank, and the trip ends it anyway). */
  var engW = mainFeedLineup(EN.createEngine({ initial_state: 'hot_zero_power' }), EN, G);
  run(engW, 120);
  EN.command(engW, 'rod_speed', 'slow');
  EN.command(engW, 'rod_target', frac(0.43));     /* the stop's own regime — an operator step */
  var onsetW = null, tsW = null;
  for (var kW = 0; kW < walk(2400) / DT; kW++) {
    tsW = EN.step(engW, DT);
    /* the P-6 source-range block, taken the moment the permissive allows (OWNER RULING
     * 2026-09-26, "B") — unblocked, the 1e5 cps SR trip ends this ride before the IR rung */
    if (!engW.pt.blockSR && engW.rpsReport && engW.rpsReport.p6_met) EN.command(engW, 'sr_block', true);
    if (!onsetW && engW.rpsReport.rod_stop_causes.ir_high_flux) {
      onsetW = { pwr: engW.ins.reading.power_range, steps: engW.rodSteps, k: kW };
    }
    /* 20 plant-minutes past the stop, then read. This ride and the held press below used to run on for up to
     * 2.5 plant-hours, long enough for xenon to take the power back under 20 % once it burns at the sourced
     * rate (19.76 %, #866) -- which clears the stop the next checks need standing. The stop's own excursion is over in minutes. What these two
     * checks prove is the 20 minutes: over hours xenon pulls the power down, and nothing here reads that. */
    if (onsetW && (kW - onsetW.k) * DT > 1200) break;
    if (tsW.scrammed) break;
  }
  ckT('the IR rod stop asserts ON its sourced 20 % setpoint during a controlled withdrawal',
      !!onsetW && Math.abs(onsetW.pwr - 20.0) < 1.5,
      onsetW ? ('asserted at ' + onsetW.pwr.toFixed(2) + ' % indicated, ' +
                onsetW.steps.toFixed(1) + ' steps — the gap is the one-step channel lag')
             : 'NEVER ASSERTED');
  ckT('...and in its OWN regime the plant rides it out UNTRIPPED — the stop earns its keep',
      tsW.scrammed === false && engW.pt.reactor_trip === false &&
      engW.ins.reading.power_range > 20 && engW.ins.reading.power_range < 25,
      '20 plant-minutes after the stop, ' + engW.ins.reading.power_range.toFixed(2) + ' % under the 25 % ' +
      'intermediate-range trip, bank at ' + engW.rodSteps.toFixed(1) + ' steps');
  var thrW = null;
  try { EN.command(engW, 'rod_target', bank()); } catch (eW) { thrW = eW.message; }
  var thrWin = null;
  try { EN.command(engW, 'rod_target', engW.rodSteps - 5); } catch (eW2) { thrWin = eW2.message; }
  ckT('...outward REFUSES by name and INWARD still takes — the source\'s own scope',
      thrW !== null && /INTERMEDIATE RANGE/.test(thrW) && thrWin === null,
      thrW ? ('out: ' + thrW.slice(22, 70) + ' | in: accepted') : 'outward was ACCEPTED');

  /* THE HELD PRESS — and since #602 phase 2 the answer DEPENDS ON THE RATE, which is what a rod
   * stop is supposed to be sensitive to. On the 200-step bank one step spanned the whole
   * 20 %->25 % flux window, so no pull rate could sit inside it and this was a single check.
   * Measured on the 627-step bank, one press held from hot_zero_power:
   *
   *     slow    stop at 254 st / 19.8 %  ->  NO TRIP, settles 21.7 %   the stop HOLDS
   *     normal  stop at 269 st / 20.7 %  ->  coasts to 26.8 %, trips on ir_high_flux
   *     fast    stop at 273 st / 20.3 %  ->  coasts to 29.3 %, trips on ir_high_flux
   *
   * Both halves are pinned. That pair IS the sourced relationship — WTSM has the stop act first
   * and the trip catch what it does not hold, and Ginna TS Bases B 3.3.1 Fn 3 says limiting
   * withdrawal *"MAY terminate the transient and eliminate the need to trip the reactor"*. A stop
   * that held at every rate would make the trip behind it unreachable; one that held at no rate
   * would be decoration. The bank freeze is asserted in both, so a stop that REPORTS and does not
   * HOLD — the wiring gap this section exists for — still reds either way. */
  function heldPress(speed, secs) {
    var e2 = mainFeedLineup(EN.createEngine({ initial_state: 'hot_zero_power' }), EN, G);
    run(e2, 120);
    EN.command(e2, 'rod_speed', speed);
    EN.command(e2, 'rod_target', bank());       /* one press, held — the board's own idiom */
    var atStop = null, tgt = null, t = null, qStop = 0;
    for (var q = 0; q < secs / DT; q++) {
      t = EN.step(e2, DT);
      if (!e2.pt.blockSR && e2.rpsReport && e2.rpsReport.p6_met) EN.command(e2, 'sr_block', true);  /* P-6, as above */
      if (atStop === null && e2.rpsReport.rod_stop_causes.ir_high_flux) {
        qStop = q; atStop = e2.rodSteps; tgt = e2.rodTarget;   /* the demand AT the stop: a scram zeroes
                                                     * rodTarget, so reading it afterwards reads
                                                     * the trip, not the operator */
      }
      if (atStop !== null && (q - qStop) * DT > 1200) break;   /* #866, as above */
      if (t.scrammed) break;
    }
    return { e: e2, ts: t, atStop: atStop, tgt: tgt,
             /* THE TOLERANCE IS THE FLUX CHANNEL'S LAG, and it grew with the flatter curve
              * (#602 phase 2): measured 1.081 steps of run-on at Slow, against 0.1 on the
              * old bank. Indicated flux crosses 20 % later in STEPS when each step is worth
              * less, so the stop bites a step further out. 2.0 is the lag with room; the
              * claim is that the bank FREEZES rather than running on to the demanded 627,
              * and 1 step against 373 remaining is a freeze by any reading. */
             held: atStop !== null && e2.rodSteps - atStop < 2.0,
             pw: e2.ins.reading.power_range };
  }
  var hpSlow = heldPress('slow', 9000);
  ckT('a HELD press at SLOW: the stop parks the bank and the plant rides it out UNTRIPPED',
      hpSlow.held && hpSlow.tgt === bank() && hpSlow.ts.scrammed === false &&
      hpSlow.pw > 20 && hpSlow.pw < 25,
      'bank frozen at ' + (hpSlow.atStop === null ? '--' : hpSlow.atStop.toFixed(1)) +
      ' of a demanded ' + bank() + ', 20 plant-minutes on ' + hpSlow.pw.toFixed(1) +
      ' % under the 25 % trip — the stop earns its keep at this rate');
  /* #907: THE STOP CANCELS THE WITHDRAWAL DEMAND. Clear the stop (the operator's own P-10 block)
   * with no rod command at all: the bank must stay where the stop put it. Before the fix the
   * latched target was still full out and the bank withdrew itself. The second half is that the
   * drive is not dead: a NEW press withdraws. */
  var wasStop = hpSlow.e._rodStopSig === true, at907 = hpSlow.e.rodSteps;
  EN.command(hpSlow.e, 'ir_high_block', true);
  run(hpSlow.e, 20);
  var off907 = hpSlow.e._rodStopSig === false, still907 = hpSlow.e.rodSteps - at907;
  EN.command(hpSlow.e, 'rod_target', at907 + 2);
  run(hpSlow.e, 20);
  ckT('...and when the stop CLEARS the bank does not resume withdrawing by itself; a new press does (#907)',
      wasStop && off907 && Math.abs(still907) < 1e-9 && hpSlow.e.rodSteps > at907 + 1,
      'stop standing ' + wasStop + ', cleared ' + off907 + '; bank moved ' + still907.toFixed(2) +
      ' steps in 20 s unattended, then ' + (hpSlow.e.rodSteps - at907).toFixed(2) + ' on a new press');
  /* A BUTTON HELD DOWN WAITS OUT THE STOP (2026-12-25, the owner's Startup Part 3 at 102 %: "i couldnt hold the control rod button"). `rod_hold` is what the shell's rod_start
   * sends. At full power the 103 % stop stands and clears on the gauge's noise; the bank must go on afterwards, never move while it stands, and stop at the release. */
  var eH = EN.createEngine({}); run(eH, 10); EN.command(eH, 'rod_speed', 'normal'); EN.command(eH, 'rod_hold', bank());
  var stH = null, aftH = 0, undH = 0, pkH = 0;
  for (var qH = 0; qH < 40 / DT; qH++) { var sH = eH._rodStopSig === true, rH = eH.rodSteps, tH = EN.step(eH, DT); if (sH && eH.rodSteps > rH + 1e-9) undH++; if (stH !== null && eH.rodSteps > rH) aftH += eH.rodSteps - rH; if (stH === null && eH._rodStopSig) stH = eH.rodSteps; pkH = Math.max(pkH, tH.power_pct); }
  EN.command(eH, 'rod_target', eH.rodSteps); var relH = eH.rodSteps; run(eH, 5);
  ckT('a HELD withdrawal goes on when the 103 % stop clears, never moves under it, and ends at the release',
      stH !== null && aftH > 3 && undH === 0 && pkH < 104 && eH.rodSteps === relH && eH.rodHeld === false,
      'stop at ' + (stH === null ? '--' : stH.toFixed(1)) + ', ' + aftH.toFixed(1) + ' steps after it, ' + undH + ' under it, power at most ' + pkH.toFixed(1) + ' %');
  var hpNorm = heldPress('normal', 3000);
  ckT('...and at NORMAL the withdrawal OUTRUNS it — the bank still freezes, the 25 % rung ends it',
      hpNorm.held && hpNorm.tgt === bank() && hpNorm.ts.scrammed === true &&
      hpNorm.e.pt.trip_cause === 'ir_high_flux',
      'bank frozen at ' + (hpNorm.atStop === null ? '--' : hpNorm.atStop.toFixed(1)) +
      ', tripped on ' + hpNorm.e.pt.trip_cause + ' — the standing reactivity carries the flux ' +
      'through a window the stop cannot close by holding the rods');
  }

  if (grp('K')) {
  /* ---- 8d. THE BANK SCALE IS ONE CONSTANT, AND EVERY CONSUMER FOLLOWS IT (#602 phase 1) ----
   *
   * ⚠ THIS IS A FUNCTIONAL CHECK, NOT A SOURCE SCAN, and the difference is the point.
   * `200` was TWENTY-TWO bare literals across pwr2_engine.js and pwr2_shell.js — the
   * rod-insertion-limit percent-to-steps map, the initial conditions, BOTH target clamps, the
   * scram insertion profile for each bank, the runaway cap, the rod-limit margin default, the
   * published rod_groups, and two `(24 / 912) * 200` rate conversions where the number reads
   * as arithmetic. A grep cannot tell those from an unrelated 200, and a check that counted
   * them would be testing the grep.
   *
   * So this MOVES THE CONSTANT and rides the plant. Every assertion below is a consumer that
   * used to hold its own copy: leave one behind and its literal disagrees with the scale and
   * this reds. Measured before the hoist — a harness that patched three sites and missed the
   * target clamp held the bank at 200 of a demanded 627 and reported "never critical",
   * silently, on three plants in a row. That is what an unhoisted scale buys.
   *
   * The scale is RESTORED in a `finally`, so nothing downstream in this file sees a moved
   * plant even if an assertion throws. */
  /* ---- 8c-bis. THE DRIVE'S TWO ENDS ARE THE SOURCED ONES (#668) ------------------------------
   *
   * *(OWNER RULING, 2026-09-08: "A — adopt the sourced 8 and 72; keep 48 as normal, marked
   * [UNVERIFIED]".)* Westinghouse Technology Systems Manual §8.1 (ML11223A252), the rod speed
   * program: *"the reactor control unit produces an output demanding a minimum speed of eight
   * steps per minute"*; *"With an error of 5°F or greater… a maximum rod speed of 72 steps/min.
   * The maximum rod speed is based upon a maximum response to a large error signal and upon the
   * physical limitations of the rod drive mechanism, with the latter being the limiting
   * factor."* §8.1.8 adds the shutdown-bank pulser potentiometer *"normally set at 72 steps per
   * minute"*.
   *
   * ⚠ THE LITERALS 8 AND 72 HERE ARE THE DECISION, NOT A COPY OF THE CODE. This is the one
   * check in the tree that may type them: every other consumer reads `ROD_SPEEDS`, so nothing
   * else can tell the sourced band from a plausible one. It shipped for a year as pwr1's same
   * 8/48/72 re-expressed as a FRACTION OF TRAVEL onto a 200-step bank — 7.02 / 42.12 / 63.18,
   * every one 12.25 % under its own original, and green everywhere.
   *
   * NORMAL IS NOT ASSERTED AGAINST A SOURCE because it has none: `find_source` over 39
   * documents in three lanes finds 8 and 72 and no 48. What is asserted is that it stays
   * strictly INSIDE the sourced band and that the three are ordered — the shape a three-position
   * selector must have — plus the [UNVERIFIED] marking at the constant, so the gap cannot be
   * quietly re-sourced by editing a number. */
  /* ---- #885: NO START BOOTS AS A LOAD REJECTION. C-7's load references were built at 100 %, so
   * the first step of a part-power start read a 50 or 90 % load drop and latched the arm. */
  (function () {
    var bad = [];
    ['hot_full_power', '50_percent', 'low_power', 'hot_zero_power'].forEach(function (ic) {
      var e885 = EN.createEngine({ initial_state: ic });
      run(e885, 1);
      if (e885._dcr.c7) bad.push(ic);
    });
    ckT('no initial condition boots with the loss-of-load interlock C-7 latched (#885)',
        bad.length === 0, bad.length ? 'latched at boot: ' + bad.join(', ') : 'four starts, 1 s each');
  })();
  head('THE DRIVE BAND  [#668: slow and fast are the sourced 8 and 72 steps/min]');
  (function () {
    var RSK = EN.ROD_SPEEDS;
    ckT('SLOW is the sourced minimum — WTSM 8.1 "a minimum speed of eight steps per minute"',
        Math.abs(RSK.slow * 60 - 8) < 1e-9,
        (RSK.slow * 60).toFixed(3) + ' steps/min (was 7.02 — pwr1\'s 8 scaled by 200/228)');
    ckT('FAST is the sourced maximum, and the source calls it a limit of the MECHANISM — ' +
        '"a maximum rod speed of 72 steps/min… the physical limitations of the rod drive ' +
        'mechanism, with the latter being the limiting factor"',
        Math.abs(RSK.fast * 60 - 72) < 1e-9,
        (RSK.fast * 60).toFixed(3) + ' steps/min (was 63.18 — pwr1\'s 72 scaled by 200/228)');
    ckT('NORMAL is [UNVERIFIED] and stays strictly inside the sourced band, ordered ' +
        'slow < normal < fast — no source in three lanes\' corpus carries a 48',
        RSK.normal > RSK.slow && RSK.normal < RSK.fast,
        (RSK.normal * 60).toFixed(3) + ' steps/min, band ' + (RSK.slow * 60).toFixed(0) + '-' +
        (RSK.fast * 60).toFixed(0));
    /* A DOCUMENTATION GUARD, and it says so: it reads the file off DISK, so a mutation replay
     * cannot red it and it is not evidence about the plant. What it does catch is the one
     * thing no numeric check can — the marking going quietly missing while 48 stays. */
    var srcK = fs.readFileSync(path.join(SRC, 'pwr2_engine.js'), 'utf8');
    ckT('...and the constant still SAYS normal is unverified, so the gap cannot be lost to an ' +
        'edit (a documentation guard on the file, not a claim about the plant)',
        /\[UNVERIFIED\]/.test(srcK.slice(srcK.indexOf('THE SOURCED QUANTITY IS'),
                                         srcK.indexOf('var ROD_SPEEDS'))),
        '[UNVERIFIED] present in the ROD_SPEEDS comment block');
    /* THE CASUALTY FOLLOWS BY CONSTRUCTION (#662): severity 1.0 IS the drive's maximum, which
     * is the rate the sourced accident states in its own initiating-event line (NRC HRTD
     * "Westinghouse Technology Advanced Transients" ML11216A094, Transients 5.22 and 5.23:
     * *"Rod control system controller failure withdraws bank D rods at 72 steps/min"*). Asserted
     * against the LITERAL 72 here, and against ROD_SPEEDS in run_pwr2_shell group O — so the
     * two agree only while the drive really carries the sourced maximum. */
    ckT('the continuous-withdrawal casualty\'s severity 1.0 IS the sourced accident\'s own ' +
        '72 steps/min, because it is a point on this band and not a rate of its own',
        Math.abs(EN.runawayRodSpeed(1) * 60 - 72) < 1e-9 &&
        Math.abs(EN.runawayRodSpeed(0) * 60 - 8) < 1e-9,
        'severity 0 / 1.0 = ' + (EN.runawayRodSpeed(0) * 60).toFixed(2) + ' / ' +
        (EN.runawayRodSpeed(1) * 60).toFixed(2) + ' steps/min');
  })();

  head('THE BANK SCALE  [one constant, and every consumer reads it — #602]');
  (function () {
    var RODS = RD.kinetics.RODS, was = RODS.max_steps, PROBE = 313;   /* deliberately not 200 */
    /* THE REFERENCE PLANT, built BEFORE the probe touches the constant (#704). The restore check
     * at the bottom of this block asserted `rodSteps === was`, which read "the control bank is
     * fully out" — true only while the at-power initial condition booted on its upper stop. It
     * boots at its own declared `ctrl_steps` now, so the honest claim ("nothing latched the probe
     * value") is that a plant built after the restore is identical to one built before it. That
     * is a STRONGER assertion than the old one and it holds on either plant. */
    var e0 = EN.createEngine({ initial_state: 'hot_full_power' });
    EN.step(e0, DT);
    var refC = e0.rodSteps, refS = e0.sdSteps;
    ckT('the scale is declared ONCE, in RODS, beside the worths it has to be solved with',
        typeof was === 'number' && was > 0,
        'RODS.max_steps = ' + was + ' (worths ' + (RODS.worth_control * 1e5).toFixed(0) +
        ' / ' + (RODS.worth_shutdown * 1e5).toFixed(0) + ' pcm)');
    try {
      RODS.max_steps = PROBE;
      var eB = EN.createEngine({ initial_state: 'hot_full_power' });
      EN.step(eB, DT);
      ckT('...the at-power INITIAL CONDITION opens on the new scale, both banks',
          eB.rodSteps === PROBE && eB.sdSteps === PROBE && eB.rodTarget === PROBE,
          'control ' + eB.rodSteps + ', shutdown ' + eB.sdSteps + ', target ' + eB.rodTarget);
      ckT('...and the rod GROUPS the reactivity solve reads carry it too',
          eB.rodBank && eB.rodBank[0].max_steps === PROBE && eB.rodBank[1].max_steps === PROBE,
          eB.rodBank ? ('max_steps ' + eB.rodBank[0].max_steps + ' / ' + eB.rodBank[1].max_steps)
                     : 'NO rodBank');
      /* THE TARGET CLAMP — the site the harness missed, and the one that fails silently. */
      EN.command(eB, 'rod_target', 99999);
      ckT('...the rod target CLAMPS at the new scale, not at a stale 200',
          eB.rodTarget === PROBE,
          'demanded 99999, clamped to ' + eB.rodTarget + ' (a stale literal would say 200)');
      /* THE SCRAM PROFILE — a CEILING of `scale * (1 - t/T)` per bank, so what a stale copy
       * breaks is the FIRST INSTANT, not the endpoint. Measured: with a literal 200 against a
       * 313-step bank the ceiling already sits below the rods at t=0, so the bank TELEPORTS
       * 113 steps on the first tick and then ramps normally to zero. Sampling at 20 s reads
       * 0.00 either way — the first form of this check did exactly that, and the gate reported
       * the mutation BLIND. That is the hollow-check trap catching itself. Sample tick one. */
      EN.command(eB, 'scram');
      /* TWO ticks, not one, and the difference is measured not assumed: tick 1 reads 313.0 on
       * BOTH builds because the ramp has not engaged yet, and the divergence is at tick 2 —
       * clean 310.5, stale-ceiling 198.4. The one-tick form of this check sampled the frame
       * where the two are identical by construction and the gate reported the mutation BLIND. */
      EN.step(eB, DT); EN.step(eB, DT);
      var firstC = eB.rodSteps, firstS = eB.sdSteps;
      for (var i = 0; i < 20 / DT; i++) EN.step(eB, DT);
      ckT('...the scram RAMPS from the new scale rather than teleporting to a stale ceiling',
          firstC > PROBE * 0.98 && firstS > PROBE * 0.97,
          'two ticks after the trip: control ' + firstC.toFixed(1) + ', shutdown ' +
          firstS.toFixed(1) + ' of ' + PROBE + ' — a stale 200 ceiling drops both to 200 at ' +
          'once, ' + (PROBE - 200) + ' steps of free fall in a single tick');
      ckT('...and still drives BOTH banks fully in',
          eB.rodSteps < 0.5 && eB.sdSteps < 0.5,
          'after 20 s: control ' + eB.rodSteps.toFixed(2) + ', shutdown ' + eB.sdSteps.toFixed(2));
      /* THE ROD INSERTION LIMIT — a percent-of-withdrawn floor mapped onto steps. */
      var eR = EN.createEngine({ initial_state: 'hot_full_power' });
      EN.step(eR, DT);
      ckT('...and the rod insertion limit maps its percent floor onto the new scale',
          eR._rodLimitMargin !== undefined && eR._rodLimitMargin > 0 &&
          eR._rodLimitMargin < PROBE,
          'margin ' + eR._rodLimitMargin + ' steps of a ' + PROBE +
          '-step bank (the limit is a percentage, so it must scale)');
    } finally {
      RODS.max_steps = was;
    }
    var eZ = EN.createEngine({ initial_state: 'hot_full_power' });
    EN.step(eZ, DT);
    ckT('...and restoring the constant restores the plant — nothing latched the probe value',
        RODS.max_steps === was && eZ.rodSteps === refC && eZ.sdSteps === refS,
        'back to ' + eZ.rodSteps + '/' + eZ.sdSteps + ' of ' + was +
        ', against the pre-probe reference ' + refC + '/' + refS);
  })();

  /* ---- 9. THE INITIAL CONDITIONS (#507 §F, wave 7) — each a SETTLED construction, each
   * ride measured 2026-08-22 before these checks were written. ---- */
  head('THE INITIAL CONDITIONS  [50 % and Hot Standby open settled; the startup is real]');
  var engK = EN.createEngine({ initial_state: '50_percent' });
  var tsK = EN.step(engK, DT);
  /* THREE LITERALS HERE MOVED WITH THE #508 RE-ANCHOR, AND THEY ARE NOT ONE CLASS.
   * Tavg: 298.08 was tref(0.5) at the 557 degF anchor. Re-pointed at DC.tref(0.5) so it cannot
   *   go stale again -- a STALE FIXTURE, and the re-point holds on the OLD plant too (298.085).
   * SG pressure 945-975 -> 903-933 psia (measured 918): a cooler primary at 50 % load makes a
   *   cooler secondary. Downstream of the ruled change; correct new behaviour.
   * Pressurizer level 43.2 -> 35.3 -> 43.2 %: THE SCOPE SPLIT OPENED IT AND #645 CLOSED IT.
   *   #508 moved Tavg's knot to 286.11 and left pwr2_pressurizer's at 291.67, so at 50 % dispatch
   *   the level program read only 28.3 % of its own span and this literal was re-valued to 35.3 --
   *   pinning the DEFECT, deliberately and with a note saying so, because it was an owner call.
   *   The owner then made it *(OWNER RULING, 2026-09-06: "Move the pressurizer copy too")*, #645,
   *   and the level program is back on the same knot as Tavg. MEASURED across the dispatch range
   *   against the intended program (25 + 36.5f), before -> after:
   *     f 0.00  25.0 % (0.0 low) -> 25.0 % (0.0) | 0.30  25.0 % (11.0 low, the MAXIMUM) -> 36.0
   *     (0.0) | 0.50  35.3 % (7.9 low) -> 43.2 (0.0) | 0.80  51.0 % (3.2 low) -> 54.2 (0.0) |
   *     1.00  61.5 % (0.0 low) -> 61.5 (0.0)
   *   43.2 % is levelProgram(tref(0.5)) and stays a LITERAL rather than a call to that function:
   *   pwr2_engine constructs the vessel BY calling it (`level_frac: PZ.levelProgram(tavg0)`), so
   *   asserting the two agree is a tautology, and the number is the claim. */
  ckT('50 % opens ON its point: power 50, Tavg at the program\'s own tref(0.5), 50 MWe, ' +
      'the secondary landed where the duty puts it',
      Math.abs(tsK.power_pct - 50) < 0.5 && Math.abs(tsK.tavg_c - DC.tref(0.5)) < 0.15 &&
      Math.abs(tsK.mwe_output - 50) < 1 &&
      engK.sg.P * 145.038 > 903 && engK.sg.P * 145.038 < 933 &&
      Math.abs(tsK.pzr_level_pct - 43.2) < 1.5,
      tsK.power_pct.toFixed(1) + ' %, ' + tsK.tavg_c.toFixed(2) + ' degC, SG ' +
      (engK.sg.P * 145.038).toFixed(0) + ' psia, level ' + tsK.pzr_level_pct.toFixed(1) + ' %');
  var minK = 101;
  for (var kk = 0; kk < (quiet ? 60 : 120) / DT; kk++) {
    tsK = EN.step(engK, DT);
    if (tsK.power_pct < minK) minK = tsK.power_pct;
  }
  ckT('...and rides untouched without a ring (measured 120 s: min 48.79 %, Tavg -0.9 degC)',
      minK > 48 && Math.abs(tsK.tavg_c - DC.tref(0.5)) < 1.8 && tsK.scrammed === false,   /* #508 */
      'min ' + minK.toFixed(2) + ' %, Tavg ' + tsK.tavg_c.toFixed(2));

  var engH = EN.createEngine({ initial_state: 'hot_zero_power' });
  var tsH = EN.step(engH, DT);
  ckT('Hot Standby opens at the plant\'s OWN no-load point — Tsat of the sourced 1005 psig ' +
      /* #646: "the 557 degF program anchor" was the LIVE anchor when this was written and is
       * not since #508/#645 — the program now sits on this same Ginna pair. Kept as the reason
       * the anchor moved, in the past tense. */
      '(547.9 degF, the Ginna pair, and since #508/#645 the Tavg program\'s anchor too; the ' +
      '557 degF anchor it replaced saturates ABOVE the 1085 psig MSSV pop, measured — the ' +
      'ICS header), level at the 25 % no-load program',
      tsH.power_pct < 1e-3 && Math.abs(tsH.tavg_c - 286.11) < 0.15 &&
      engH.sg.P * 145.038 > 1012 && engH.sg.P * 145.038 < 1028 &&
      Math.abs(tsH.pzr_level_pct - 25) < 1.0,
      tsH.tavg_c.toFixed(2) + ' degC, SG ' + (engH.sg.P * 145.038).toFixed(0) + ' psia, ' +
      'level ' + tsH.pzr_level_pct.toFixed(1) + ' %');
  ckT('...with the sourced no-load LINEUP: control bank IN, shutdown bank OUT (WTSM 8.1.1), ' +
      'dumps in STEAM PRESSURE mode at 1005 psig, feed at no-load, subcritical boron',
      engH.rodSteps === 0 && engH.sdSteps === bank() &&
      engH.dcDrivers.mode === 'pressure' &&
      Math.abs(engH.dcDrivers.pressure_setpoint_mpa - 7.03) < 1e-9 &&
      engH.fw.feed_frac === 0 && tsH.boron_ppm > 700 && tsH.boron_ppm < 740,
      'boron ' + tsH.boron_ppm.toFixed(0) + ' ppm (the 1000 pcm margin = +100 ppm)');
  var driftH = 0, tsH2 = tsH;
  for (kk = 0; kk < (quiet ? 60 : 120) / DT; kk++) {
    tsH2 = EN.step(engH, DT);
    if ((tsH2.sg_safety_kgs || 0) > driftH) driftH = tsH2.sg_safety_kgs;
  }
  ckT('...and HOLDS: power stays at source level, Tavg drift measured +0.05 degC/120 s ' +
      '(pump heat, the dumps carry it), the MSSVs never lift',
      tsH2.power_pct < 1e-2 && Math.abs(tsH2.tavg_c - 286.11) < 0.4 &&
      driftH === 0 && tsH2.scrammed === false,
      'Tavg ' + tsH2.tavg_c.toFixed(2) + ', safeties ' + driftH);

  /* the startup ACCIDENT: a continuous fast pull is uncontrolled withdrawal from subcritical,
   * and the startup net's FIRST rung terminates it. Since #601 that is the 25 % INTERMEDIATE
   * RANGE trip, not the 35 % power-range low setting — and it is the Function the sources
   * credit for exactly this event (Ginna TS Bases B 3.3.1 Fn 3: *"ensures that protection is
   * provided against an uncontrolled RCCA bank rod withdrawal accident from a subcritical
   * condition"*). Measured: peak 91.9 % indicated at the trip, against 100.8 % when the 35 %
   * setting was the first rung — the earlier setpoint buys back ~9 points of overshoot, and
   * what remains is the sourced 0.5 s analysis delay at a fast period. */
  var engA2 = EN.createEngine({ initial_state: 'hot_zero_power' });
  EN.command(engA2, 'rod_speed', 'fast');
  EN.command(engA2, 'rod_target', bank());
  var tsA2 = null;
  for (kk = 0; kk < walk(200) / DT && !(tsA2 && tsA2.scrammed); kk++) tsA2 = EN.step(engA2, DT);
  /* THE FIRST RUNG MOVED DOWN ONE (OWNER RULING 2026-09-26, "B"): the source range no longer
   * switches itself off, so from hot zero power with nobody taking the P-6 block its 1e5 cps trip
   * is the first rung, and it catches the pull before any power at all (measured: peak 0.0 %;
   * the full-stack normal-speed runaway trips at 304 s). The IR rung is still exercised, with
   * the block taken, by run_pwr2_shell's group O ride. HR10: the CLAIM ("the startup net's first
   * rung answers it") is unchanged; which rung is first is what the plant changed. */
  ckT('a continuous fast pull from subcritical IS the startup accident, and the startup ' +
      'net FIRST rung answers it',
      tsA2.scrammed === true && engA2.pt.trip_cause === 'sr_high_flux' && tsA2.power_pct < 0.1,
      'cause ' + engA2.pt.trip_cause + ' at ' + tsA2.power_pct.toFixed(1) + ' % (the ' +
      'overshoot is the sourced 0.5 s delay at a fast period)');

  /* THE CONTROLLED STARTUP — a MEASURED operator profile, RE-DERIVED for the 627-step bank
   * (#602 phase 2) and NOT rescaled from the old one. Scaling it by the bank ratio produced a
   * fixture that scrammed mid-ladder and threw, because criticality is set by boron against rod
   * worth and the worth CURVE moved too (curve_flatten 0.8 -> 0.36): the same FRACTION of travel
   * is now a different amount of reactivity. A measured profile has to be re-measured.
   *
   * Measured settled at Normal from hot_zero_power, 719 ppm:
   *   224 -> 0.36 %  (critical, below P-10) · 232 -> 10.75 % (P-10 MET) · 235 -> 12.97 %
   *   250 -> 20.80 % (IR rod stop asserts) · 258 -> 24.13 % · 261 -> SCRAM on ir_high_flux
   *   and with both blocks taken, 295 -> 38.0 % untripped, past the 35 % power-range setting. */
  var engS2 = mainFeedLineup(EN.createEngine({ initial_state: 'hot_zero_power' }), EN, G);
  EN.command(engS2, 'rod_speed', 'normal');
  EN.command(engS2, 'rod_target', 224);
  /* THE OPERATOR TAKES THE P-6 SOURCE-RANGE BLOCK on the way (OWNER RULING 2026-09-26, "B"),
   * the moment the permissive allows — unblocked, this ride trips on the 1e5 cps SR trip and
   * the profile below never runs. Same total ride time as before. */
  var tS2 = 0, tsS2 = null;
  while (tS2 < walk(180) + 400) {
    tsS2 = EN.step(engS2, DT); tS2 += DT;
    if (!engS2.pt.blockSR && engS2.rpsReport && engS2.rpsReport.p6_met) EN.command(engS2, 'sr_block', true);
  }   /* + SETTLING: on the flatter curve power lags
                                             * the bank by minutes, and the old holds were sized
                                             * for a bank 3x shorter. Measured: 224 steps settles
                                             * at 0.36 %, and it takes ~400 s to get there. */
  var p84 = tsS2.power_pct;
  EN.command(engS2, 'rod_target', 235);
  tsS2 = run(engS2, walk(30) + 400);
  /* BOTH P-10 blocks, in the order the procedure takes them (#601). The intermediate-range one
   * first: it clears the 20 % C-1 rod stop as well as its own 25 % trip, and without it the
   * `rod_target 96` below is REFUSED by the stop — measured, this fixture threw on arrival. */
  EN.command(engS2, 'ir_high_block', true);      /* above P-10 here — measured 18.2 % */
  EN.command(engS2, 'low_flux_block', true);
  var pBlk = tsS2.power_pct;
  tsS2 = run(engS2, walk(90));
  EN.command(engS2, 'rod_target', 295);
  tsS2 = run(engS2, walk(180) + 600);
  ckT('a CONTROLLED startup works end to end: critical partway up the bank, the block ' +
      'taken above P-10, and the ascension passes the 35 % setpoint UNTRIPPED',
      /* ⚠ THE LOWER BOUND WAS PINNED TO A CLIFF (#590, 2026-08-29), and #602 moved it again —
       * 0.05 -> 0.005, because the critical leg on this bank measures 0.02 %. The CLAIM has not
       * changed and neither has the trap: pin the claim, not the number. Original note follows.
       * It read `p84 > 0.2` while
       * the fixture measured 0.2115 — passing by 5 % on a quantity instrument NOISE moves. The
       * #590 noise re-derivation shifted it to 0.1994 and this reddened, on a plant whose
       * startup is unchanged in every way the check claims to be about: the block still comes
       * at 17.8 % above P-10, the ascension still passes 35 % untripped, and the ordering is
       * intact. The standing trap in one line — a check can pin a NUMBER instead of a CLAIM.
       * The claim is that the critical leg is measurably above zero and far below the block
       * point; 0.05 says that and holds on both builds (0.2115 and 0.1994). */
      p84 > 0.005 && p84 < 8 && pBlk > 8 &&
      tsS2.power_pct > 36 && tsS2.scrammed === false &&
      engS2.rpsReport.low_flux_blocked === true && engS2.rpsReport.ir_high_blocked === true,
      'critical leg ' + p84.toFixed(2) + ' %, blocked at ' + pBlk.toFixed(1) +
      ' %, now ' + tsS2.power_pct.toFixed(1) + ' % unscrammed');

  /* P-10 owns the request: a block taken at source level is revoked automatically.
   *
   * ⚠ RE-TIMED 2026-09-14 (#752, OWNER RULING "Confirmation time (Recommended)"). This read
   * `EN.step(); revoked on the NEXT STEP` — it was pinning the one-sample revoke itself, which
   * is the defect: `power_frac` is an instrument reading and ONE stray sample below 8 % took a
   * standing block away (measured on the real plant, a block taken at 8.250 % true power was
   * gone 0.04 s later). The CLAIM is unchanged and is the sourced asymmetry — the operator has
   * no say in the unblock — so the revoke half is asserted over the plant's own dwell rather
   * than at a step count, and is written in terms of P10.confirm_s so it tracks it.
   *
   * THE SINGLE-STEP HALF IS NEW AND FAILS ON THE OLD BUILD, deliberately (HR10: say when a
   * check is asserting the change). Without it the re-timed half passes on the defect too. */
  var engR2 = EN.createEngine({ initial_state: 'hot_zero_power' });
  EN.step(engR2, DT);
  /* a request STANDING from above P-10 (since #848 the door refuses one taken below it — the
   * claim here is the automatic revoke, which needs no door) */
  engR2.pt.blockLowFlux = true;
  var reqAt = engR2.pt.blockLowFlux;
  EN.step(engR2, DT);
  var afterOne = engR2.pt.blockLowFlux;
  var confS = globalThis.RD.pwr2.protection.P10.confirm_s;
  for (var iR2 = 0; iR2 < Math.round((Math.min(confS, 30) + 1) / DT); iR2++) EN.step(engR2, DT);
  ckT('below P-10 the block request is AUTO-REVOKED (the sourced asymmetric gate)',
      reqAt === true && afterOne === true && engR2.pt.blockLowFlux === false,
      'one step does not do it (#752: that was a single noisy sample defeating a block); ' +
      (Math.min(confS, 30) + 1).toFixed(2) + ' s of continuous sub-P-10 does');

  /* RE-AIMED 2026-08-31 (#524): `cold_shutdown` EXISTS now — the old form of this check
   * pinned the refusal to that name and flipped red the day the IC landed. The claim is the
   * refusal MECHANISM (#502: an accepted-then-ignored preset is a menu that lies), so it is
   * asserted with a name no registry will ever carry — and the flip side is asserted too:
   * the five real names all construct. */
  var threwIC = null;
  try { EN.createEngine({ initial_state: '5_percent' }); }
  catch (eIC) { threwIC = /unknown initial_state/.test(eIC.message); }
  ckT('an IC this engine does not carry THROWS (5_percent is the retired engine\'s — ' +
      'declared refusal, not silently hot-full-power)',
      threwIC === true, '');
  ckT('cold_shutdown CONSTRUCTS — Mode 5 exists (#524; it threw here until 2026-08-31)',
      (function () {
        var e5 = EN.createEngine({ initial_state: 'cold_shutdown' });
        var t5 = EN.step(e5, DT);      /* step returns the true state directly */
        return t5.plant_mode === 5 && /Cold Shutdown/.test(t5.plant_mode_name) &&
               Math.abs(t5.tavg_c - 50) < 2;
      })(), 'boots Mode 5 at ~122 degF');

  /* ---- THE RATED SCALE IS FROZEN (#539) --------------------------------------------------
   * `rated_steam` is every secondary normalization's denominator, and PWR2_VALIDATION.md:3808
   * declares it "frozen at the RATED scale" whatever the IC's own dispatch is. It was frozen
   * on NEITHER of steamDemand's two axes: the literal read each preset's OWN sg.P (50 % and
   * Hot Standby drifted +0.57 % / +0.88 %) and a second recompute in the cold branch ran after
   * the dispatch had been zeroed, so Mode 4 booted at 0.0000 kg/s.
   *
   * THIS ASSERTS THE INVARIANT ITSELF, not one of its consequences — which is why the defect
   * lived through 93 green runners: every existing check measured a consequence at a single
   * preset, and a denominator that is wrong at every preset in a DIFFERENT way is invisible
   * that way. Four presets, one number, and the number is re-derived here from the rated
   * dispatch and the design pressure rather than read back off the engine. */
  var RATED_ICS = ['hot_full_power', '50_percent', 'hot_zero_power', 'hot_shutdown',
                   'cold_shutdown'];
  var ratedVals = RATED_ICS.map(function (n) {
    return EN.createEngine({ initial_state: n }).rated_steam;
  });
  var ratedRef = TB.steamDemand(TB.createTurbine({ load_target_mwe: TB.TURB.mwe_rated }),
                                G.createSG({}).P, G.SG.h_feed);
  var ratedSpread = Math.max.apply(null, ratedVals) - Math.min.apply(null, ratedVals);
  ckT('the RATED SCALE is FROZEN: all five presets carry one rated_steam, and it is ' +
      'steamDemand at the rated dispatch and the DESIGN steam pressure',
      ratedSpread === 0 && ratedVals.every(function (v) { return v === ratedRef; }) &&
      ratedVals[0] > 0,
      ratedVals.map(function (v) { return v.toFixed(4); }).join(' / ') +
      ' kg/s, spread ' + ratedSpread.toExponential(1) + ', reference ' + ratedRef.toFixed(4));
  }

  if (grp('L')) {
  /* ---- 10. THE ROD INSERTION LIMIT (#507 §B, wave 8) — display/annunciator only on this
   * plant. THE CURVE RECEDES WITH POWER by design (deep insertion is legal at low power),
   * so a plain insertion never closes the margin — measured: the honest approach is rods
   * IN while power is RESTORED (dilution), which is exactly the operational story the RIL
   * exists for. ---- */
  head('THE ROD INSERTION LIMIT  [null below 5 %; 70 % floor at rated; the margin closes on dilution]');
  /* THE CURVE IS PERCENTAGES, AND ONLY ITS RENDERING MOVED (#602 phase 2). This asserted
   * `=== 140` and `~72`, which were 70 % and 35.8 % of a 200-step bank spelled as absolutes
   * — so the check reddened on a scale change that left the curve itself untouched. RIL is
   * `(lo_pct + (hi_pct - lo_pct) * f) / 100 * BANK()` and always was; the percentages are
   * the claim. 35.79 % at 50 % power is the curve's own arithmetic: f = 45/95. */
  ckT('the curve is the adopted pwr1 shape: null at and below 5 %, a 70 %-withdrawn floor ' +
      'at rated, monotone between',
      EN.insertionLimitSteps(0) === null && EN.insertionLimitSteps(5) === null &&
      EN.insertionLimitSteps(100) === frac(0.70) &&
      EN.insertionLimitSteps(50) > EN.insertionLimitSteps(20) &&
      Math.abs(EN.insertionLimitSteps(50) - frac(0.3579)) <= 1,
      'rated -> ' + EN.insertionLimitSteps(100) + ' of ' + bank() + ' steps (70 %); ' +
      '50 %% -> ' + EN.insertionLimitSteps(50) + ' (35.8 %)');
  var engL = EN.createEngine({});
  var tsL = run(engL, 20);
  /* ⚠ THE MARGIN BOUND MOVED ONCE, WITH THE NUMBER THAT MOVED IT (#704). It was `> 0.27` and
   * that figure was the OLD boot position minus the limit: 627 - 437 = 190 steps = 30.3 % of the
   * bank. The design point is now 606 of 627 (the sourced full-power bank position), so the same
   * healthy plant reads 169 steps = 27.0 % — BY CONSTRUCTION, 21 steps lower because the bank is
   * 21 steps lower, not because anything about the limit changed. Re-banded to 0.25, and the
   * IDENTITY is asserted alongside it so the band is not the only thing standing here: the
   * margin IS `rodSteps - rilSteps`, which holds on either plant and is what a mis-wired margin
   * would break. Do not re-band this again without saying what moved. */
  ckT('at hot full power the limit is LIVE and generous: the floor near 70 % withdrawn, a ' +
      'margin a quarter of the bank, not at limit, and the margin IS position minus the floor',
      engL._rilSteps / bank() > 0.66 && engL._rilSteps / bank() < 0.71 &&
      engL._rodLimitMargin === Math.max(0, Math.round(engL.rodSteps - engL._rilSteps)) &&
      engL._rodLimitMargin / bank() > 0.25 && engL._rodAtLimit === false,
      'RIL ' + engL._rilSteps + ' (' + (100 * engL._rilSteps / bank()).toFixed(1) +
      ' %), margin ' + engL._rodLimitMargin + ' (' +
      (100 * engL._rodLimitMargin / bank()).toFixed(1) + ' %)');
  var engZ = EN.createEngine({ initial_state: 'hot_zero_power' });
  EN.step(engZ, DT);
  ckT('at Hot Standby the limit does NOT APPLY — a bank parked at 0 stands NO limit alarm ' +
      '(the 5 % floor is what keeps every startup from opening annunciated)',
      engZ._rilSteps === null && engZ._rodAtLimit === false && engZ._rodLimitMargin === bank(),
      '');
  /* #510 LOW: a SCRAM exempts too — during every trip's decay seconds the rods drive to 0
   * while power is still above the 5 % floor, and both ROD LIMIT annunciators fired on
   * every scram as if a tripped reactor were violating its insertion limit */
  ckT('a SCRAM exempts the limit — mid-decay (rods driving in, power still above 5 %) the ' +
      'limit reads null and no ROD LIMIT alarm stands on a tripped reactor',
      (function () {
        var engS = EN.createEngine({});
        run(engS, 5);
        EN.command(engS, 'scram', true);
        var okAll = true, sawBand = false;
        for (var q = 0; q < Math.round(8 / DT); q++) {
          var tsS = EN.step(engS, DT);
          if (tsS.scrammed === true && tsS.power_pct > 5) {
            sawBand = true;
            if (engS._rilSteps !== null || engS._rodAtLimit !== false) okAll = false;
          }
        }
        return sawBand && okAll;
      })(), 'the pre-fix ladder read atLimit TRUE through the decay band of every trip');
  /* ---- THE LIMIT TRACKS POWER (#602 phase 2, re-aimed) --------------------------------------
   * This pair used to ride a bigger story: insert, power sags a long way, the limit recedes and
   * the margin opens wide, then dilute — power recovers, the limit climbs, the margin closes past
   * RIL+10 to the limit itself. That needed an insert that could sag power to ~85.8 %, which the
   * 200-step bank at curve_flatten 0.8 could deliver. On the sourced 627-step bank at 0.36 there
   * is very little worth in the TOP of the travel: the same fractional insert reaches only 98.3 %,
   * and inserting deep enough to sag power that far TRIPS on the way (measured: 66 % -> 87.6 %
   * and scram, 67 % -> 91.7 % and scram). That is not a regression — it is the reason a real
   * bank D sits near 210 of 231 and boron carries the bulk.
   *
   * ⚠ AND THE DILUTION IS NOT BROKEN, which is exactly what this looked like at first. Measured
   * over 600 s at -0.10 ppm/s from a 72 %-withdrawn insert:
   *     t=0    boron 625.8  power  98.32  Tavg 272.1  RIL 432  margin 19
   *     t=60   boron 620.9  power 100.66  Tavg 273.3  RIL 439  margin 12
   *     t=600  boron 611.8  power  96.16  Tavg 278.6  RIL 422  margin 29
   * Boron falls and power RISES first — the dilution lands. It then settles near 96 % while boron
   * keeps dropping, because at a HELD LOAD the negative moderator coefficient takes the added
   * reactivity as TEMPERATURE (Tavg 272 -> 279), not as power. A rods-manual plant at fixed load
   * reaches equilibrium where dilution buys degrees. Correct physics — and the reason the old
   * assertion has no window, rather than a reason to go looking for a defect.
   *
   * SO THE SURVIVING CLAIM IS THE ONE THE INTERLOCK IS ACTUALLY ABOUT: the limit CHASES POWER.
   * It is read from the same ride, and it never depended on how far an insert could sag the
   * plant. */
  EN.command(engL, 'rod_speed', 'fast');
  EN.command(engL, 'rod_target', frac(0.72));
  /* SAMPLED THROUGH THE INSERT (#768, 2026-11-18): the same 219 s, the same steps, in 3 s pieces, so
   * the sag the insert drives is part of what the limit is read against (see the chase check). */
  var swL = { lo: null, hi: null }, insT = 0, insEnd = walk(70);
  while (insT < insEnd) {
    var dtI = Math.min(3, insEnd - insT); tsL = run(engL, dtI); insT += dtI;
    if (!swL.lo || tsL.power_pct < swL.lo.p) swL.lo = { p: tsL.power_pct, r: engL._rilSteps };
    if (!swL.hi || tsL.power_pct > swL.hi.p) swL.hi = { p: tsL.power_pct, r: engL._rilSteps };
  }
  var rilIns = engL._rilSteps, marginIns = engL._rodLimitMargin, pwrIns = tsL.power_pct;
  /* ⚠ RE-POINTED 2026-12-13 (#873), the claim kept, the plant changed. This check and the
   * AT-LIMIT one below read the margin off THIS insert ride, and both were measured on a turbine
   * that took its load at any steam pressure: the insert cooled the plant and the turbine held
   * power near 98 % by overcooling it, so the bank closed on a limit that stayed put. With the
   * governor valves limited (#873) the same insert drops steam pressure, the valves go wide open
   * and power follows the reactor down — 79.9 % at the insert end, RIL 353, margin 98 — and the
   * limit recedes with it. No held load keeps the valves off their limit through an insert this
   * deep (measured at 80-100 MWe: a 40-65 degF cooldown every time), and a direct placement
   * prompt-drops power 99.6 -> 30.8 % in one step.
   * So the limit is reached THE WAY A PLANT REACHES IT AT POWER: boron too low, rods deep.
   * engR is hot_full_power with boron 90 ppm lower and the bank built at 450, at 95 MWe, settled
   * 300 s (MEASURED: 94.4 %, Tavg 585.1 degF, governor 84.9 %, RIL 415, margin 35). HR10, both
   * plants: the same fixture on the PRE-#873 engine also passes both checks (margin 35, at limit
   * at +75 s) — the re-point does not depend on the fix. */
  var engR = EN.createEngine({});
  run(engR, 5);
  engR.cv.boron_ppm -= 90; engR.rodSteps = 450; engR.rodTarget = 450;
  EN.command(engR, 'load_mwe', 95);
  var tsR = run(engR, 300);
  ckT('the limit is LIVE under a deep insert: the bank is inside it, the margin is finite',
      engR._rilSteps > 0 && engR._rodLimitMargin > 0 && engR._rodLimitMargin < 60 &&
      engR._rodLimitMargin === Math.max(0, Math.round(engR.rodSteps - engR._rilSteps)) &&
      engR._rodAtLimit === false && tsR.scrammed === false && tsR.governor_valve_pct < 99,
      'RIL ' + engR._rilSteps + ', margin ' + engR._rodLimitMargin + ' at ' + tsR.power_pct.toFixed(1) +
      ' % power, governor ' + tsR.governor_valve_pct.toFixed(1) + ' % (off the valve limit)');
  /* DILUTE, and watch the LIMIT follow the power — up while power rises, down as it settles.
   *
   * ⚠ THIS TOOK TWO INSTANTS OF A NON-MONOTONE TRAJECTORY AND CALLED THEM THE CLAIM (#650,
   * 2026-09-06). The old form read the limit at t+60 and again at t+600 and required
   * rilLo < rilHi. But the boration keeps running for the whole 540 s, so the tail is a V: power
   * dips as the negative moderator coefficient banks the reactivity as temperature, then climbs
   * again as the dilution keeps arriving. WHERE THE BOTTOM OF THAT V SITS is a plant property,
   * and it moved when #650 made the construction consistent — measured on the same ride:
   *     dt_c 31.10   98.01 -> 100.77 -> 97.20 -> 96.5 (flat 240-540 s) -> 96.83 at t+600
   *     dt_c 32.71   98.01 -> 100.78 -> 100.38 -> 99.6 (flat 240-480 s) -> 100.24 at t+600
   * Both trajectories are the SAME SHAPE and both show the limit chasing power exactly. The old
   * plant's t+600 sample happened to land before the turn; the new plant's lands after it. The
   * claim was never about t+600.
   * ASSERT THE FUNCTION OVER THE WHOLE TAIL: sample it, and require the limit at the ride's
   * LOWEST power to be below the limit at its HIGHEST. That is what "the limit is a function of
   * power" means, it cannot be satisfied by a constant, and it holds on both plants (424 < 439
   * at dt_c 31.1; 437 < 439 at 32.71). */
  EN.command(engL, 'boron_rate', -0.10);
  tsL = run(engL, 60);
  var rilHi = engL._rilSteps, pwrHi = tsL.power_pct;
  var lo = swL.lo.p < pwrHi ? swL.lo : { p: pwrHi, r: rilHi }, hi = swL.hi.p > pwrHi ? swL.hi : { p: pwrHi, r: rilHi };
  for (var lk = 0; lk < 9; lk++) {
    tsL = run(engL, 60);
    if (tsL.power_pct < lo.p) lo = { p: tsL.power_pct, r: engL._rilSteps };
    if (tsL.power_pct > hi.p) hi = { p: tsL.power_pct, r: engL._rilSteps };
  }
  /* RE-POINTED 2026-11-18 (#768), NOT RE-BANDED. This required the limit to step UP between the end
   * of the insert and t+60 of the dilution (`rilHi > rilIns`) — two instants of an INTEGER output
   * one step apart. MEASURED on both Doppler forms, same fixture: linear 98.90 % / RIL 434 -> 99.14 /
   * 435 (passed by one step); 1/T 99.09 / 435 -> 99.20 / 435 (red by none). The V the note above
   * describes (98.3 -> 100.7 -> 96 %) happens on NEITHER plant any more. What both DO show is the
   * claim: the insert sags power to 85.5 % (linear) / 84.8 % (1/T) with the limit at 377 / 374 (this runner's own
   * ride, 3 s samples), and
   * it climbs back to 99.8 % at 438. So the function is read over the WHOLE ride, insert included:
   * a span of at least 5 points of power, the limit lower at the lowest, and the dilution still
   * raising power. A constant limit cannot pass it; neither can a plant that does not move. */
  ckT('...and the LIMIT CHASES POWER — across the insert and the dilution the limit stands lower at ' +
      'the ride\'s lowest power than at its highest',
      pwrHi > pwrIns && hi.p - lo.p >= 5 && lo.r < hi.r && tsL.scrammed === false,
      'insert end ' + pwrIns.toFixed(1) + ' % / RIL ' + rilIns + '; dilution t+60 ' + pwrHi.toFixed(1) +
      ' % / RIL ' + rilHi + '; over the ride power spans ' + lo.p.toFixed(1) + '-' +
      hi.p.toFixed(1) + ' % and the limit ' + lo.r + '-' + hi.r +
      ' — the limit is a FUNCTION of power, which is the whole interlock');
  /* ⚠ AT-LIMIT ITSELF, and this check exists because the MUTATION HARNESS CAUGHT ITS ABSENCE.
   * The re-aim above dropped the only ride that ever drove `_rodAtLimit` TRUE — the old story's
   * final "five more steps reaches the limit" — and `at-limit is never computed` immediately
   * came back BLIND. That flag is the ROD LIMIT LO-LO annunciator's whole basis, so losing its
   * coverage while re-aiming the checks around it would have been a silent trade.
   *
   * Driven DIRECTLY instead of through the dilution story that no longer has a window: put the
   * bank under the live limit and read the flag. The fact does not need the story. */
  /* on engR, the low-boron plant above (#873 re-point) — see the note at the LIVE check */
  EN.command(engR, 'rod_speed', 'normal');
  EN.command(engR, 'rod_target', engR._rilSteps - 5);
  var tAL = 0;
  while (tAL < 300 && !engR._rodAtLimit && !tsR.scrammed) { tsR = run(engR, 5); tAL += 5; }
  ckT('...and AT-LIMIT is a real computed fact: park the bank under the live limit and the ' +
      'flag sets (the ROD LIMIT LO-LO row reads it)',
      engR._rodAtLimit === true && engR.rodSteps <= engR._rilSteps && tsR.scrammed === false,
      'bank ' + engR.rodSteps.toFixed(0) + ' <= RIL ' + engR._rilSteps + ' at ' +
      tsR.power_pct.toFixed(1) + ' %, governor ' + tsR.governor_valve_pct.toFixed(1) + ' % (t=+' + tAL + ' s)');
  }

  if (grp('M')) {
  /* ---- 11. THE RCP RESTART (#507 wave 9) — the one-way trip retired. Measured: from rest,
   * rated speed at +13 s, flow >90 % at +10 s — the real RCP start class. ---- */
  head('THE RCP RESTART  [the motor spins the coasted rotor back; the grid gates the start]');
  var engM = EN.createEngine({});
  run(engM, quiet ? 20 : 30);
  EN.command(engM, 'pump_trip', true);
  run(engM, 60);
  var flowLow = engM.sys.mdot_loop;
  EN.command(engM, 'rcp_start', true);
  var tM = 0;
  while (tM < 60 && engM.sys.mdot_loop < 0.9 * 1630) { run(engM, 1); tM += 1; }
  ckT('a coasted pump RESTARTS on the operator command: flow back above 90 % of rated ' +
      'inside the start class',
      flowLow < 0.5 * 1630 && engM.sys.mdot_loop > 0.9 * 1630 && tM <= 30,
      'coasted to ' + flowLow.toFixed(0) + ' kg/s, recovered at +' + tM + ' s');
  var engN = EN.createEngine({});
  run(engN, 2);
  EN.command(engN, 'station_blackout', true);
  EN.step(engN, DT);
  var thrM = false;
  try { EN.command(engN, 'rcp_start', true); } catch (eM) { thrM = /REFUSED/.test(eM.message); }
  EN.command(engN, 'station_blackout', false);
  EN.command(engN, 'rcp_start', true);
  ckT('the start is REFUSED out loud on a dead nonvital bus (WTSM 3.2 — no diesel feed) ' +
      'and LANDS once the grid is back: recovery hands back a stopped pump, the operator ' +
      'starts it',
      thrM === true && engN.sys.pumpTripped === false, '');
  }

  if (grp('N')) {
  /* ---- 12. THE SHUTDOWN IC (#507 wave 10) — Mode 4, Hot Shutdown: 250 degF / 350 psig,
   * RHR-held, RCPs secured, both banks in, the P-11 blocks taken. Mode 5 is deliberately
   * unbuilt (Layer 0's 0.1 MPa floor — Tsat 211 degF — see the ICS header). ---- */
  head('THE SHUTDOWN IC  [Mode 4 opens held; the #468 boron inversion cannot return; the heatup is real]');
  var engC = EN.createEngine({ initial_state: 'hot_shutdown' });
  var tsC = EN.step(engC, DT);
  ckT('opens ON its point: Mode 4 at 250 degF / 350 psig class, level 25 % (#510 batch 1, ' +
      'owner-ruled: the level PROGRAM\'s own value at 250 degF — the old 30 booted the ' +
      'controller 5 points above program), RCPs SECURED, ' +
      'RHR aligned with the HX at 1.7 % to carry the decay heat (a HOLD, #863), the P-11 blocks taken, nothing latched',
      tsC.plant_mode === 4 && /Hot Shutdown/.test(tsC.plant_mode_name) &&
      Math.abs(tsC.tavg_c - 121.1) < 0.2 &&
      tsC.pressure_mpa * 145.038 > 358 && tsC.pressure_mpa * 145.038 < 370 &&
      Math.abs(tsC.pzr_level_pct - 25) < 1.5 &&
      engC.sys.pumpTripped === true && engC.sys.omega === 0 &&
      engC.rh.valve_open === true && Math.abs(engC.rh.hx_fraction - 0.017) < 1e-9 &&
      engC.pt.blockLoPress === true && engC.pt.blockSI === true &&
      tsC.scrammed === false && engC.pt.si === false,
      tsC.tavg_c.toFixed(1) + ' degC / ' + (tsC.pressure_mpa * 145.038).toFixed(0) + ' psia');
  var bCold = tsC.boron_ppm;
  var engZ3 = EN.createEngine({ initial_state: 'hot_zero_power' });
  var bHzp = EN.step(engZ3, DT).boron_ppm;
  /* the DIRECT discriminator: what the INVERTED order would have produced is criticalBoron
   * at the AS-BUILT lineup (shutdown bank IN) + the margin — the bank's boron-equivalent at
   * cold is only ~84 ppm through the density coupling, which slid under this check's first
   * (+100 vs hot standby) form and made the inversion mutation BLIND; measured 999 correct
   * vs 915 inverted, so the gap is asserted against the model's own arithmetic, not a
   * remembered threshold */
  var K10 = globalThis.RD.pwr2.kinetics;
  var bInverted = K10.criticalBoron(engC.rx.kin, 121.1, 2.51, engC.rodBank,
                    engC.rx.kin.X / engC.rx.kin.X_eq_full, engC.rx.fuel.T_fuel_c) +
                  0.01 / K10.BORON.worth_per_ppm;
  ckT('THE #468 ORDER HOLDS: the cold boron is the trim-with-bank-OUT figure — measurably ' +
      'ABOVE what trimming with the bank IN would give (999 vs 915 measured), and above ' +
      'hot standby\'s (719): the bank\'s worth is margin in RODS, not paid in boron',
      bCold > bInverted + 40 && bCold > bHzp + 100,
      bCold.toFixed(0) + ' vs inverted-order ' + bInverted.toFixed(0) + ' vs HZP ' +
      bHzp.toFixed(0) + ' ppm');
  var tsC2 = run(engC, quiet ? 120 : 300);
  /* ⚠ THIS IS A BOOT CHECK, NOT A SETTLEDNESS CLAIM (#510 M-7): its first form was named
   * "HOLDS" off a 300 s Tavg band — the first 6 % of a monotone 75-minute transient the
   * band could never see. Settledness is run_pwr2_endurance's (equilibrium DERIVATIVES
   * over the ride's last window, ridden past the failure horizon); this window only pins
   * that the construction opens quiet. */
  ckT('...and the BOOT is quiet for 300 s: no trips, no SI, Mode 4 (settledness is ' +
      'run_pwr2_endurance\'s claim, not this window\'s)',
      Math.abs(tsC2.tavg_c - 121.1) < 2.5 && tsC2.scrammed === false &&
      engC.pt.si === false && tsC2.plant_mode === 4,
      'tavg ' + tsC2.tavg_c.toFixed(2));
  EN.command(engC, 'rcp_start', true);
  var tHeat0 = tsC2.tavg_c;
  var tsC3 = run(engC, quiet ? 300 : 600);
  var ratePerHr = (tsC3.tavg_c - tHeat0) * 9 / 5 * (3600 / (quiet ? 300 : 600));
  /* RE-BANDED, #510 H-7 (2026-08-24): the honest rate at the RATED rotor is 113.7 degF/hr —
   * the old 87.9 "under the 100 degF/hr limit" was the STALLED 93 % rotor's artifact (the
   * review's prediction, confirmed). The claim here is PHYSICS — pump heat warms the held
   * plant in its class, untripped — and the 100 degF/hr ADMINISTRATIVE limit is the
   * OPERATOR's to manage (RHR trim is on the same board); PWR2_VALIDATION §77 carries the
   * story and the §74 compliance sentence is retired there. */
  ckT('the HEATUP is real: pump heat alone warms the held plant in the sourced class ' +
      '(113.7 degF/hr at the rated rotor — ABOVE the 100 degF/hr admin limit, which is now ' +
      'the operator\'s procedure, not the plant\'s accident), untripped, no SI',
      ratePerHr > 40 && ratePerHr < 150 && tsC3.scrammed === false &&
      engC.pt.si === false && engC.sys.beyond_model !== true,
      ratePerHr.toFixed(1) + ' degF/hr, flow ' + engC.sys.mdot_loop.toFixed(0) + ' kg/s');
  /* the unblock cascade: clearing the SI block at shutdown pressure INJECTS — the mirror
   * of the board's unblock-at-power scram, and the reason the blocks are procedure */
  var engU = EN.createEngine({ initial_state: 'hot_shutdown' });
  EN.step(engU, DT);
  EN.command(engU, 'si_block', false);
  EN.command(engU, 'lo_press_trip_block', false);
  var tsU = run(engU, 10);
  ckT('clearing the P-11 blocks at 350 psig CASCADES: the low-pressure trip and SI both ' +
      'latch and the pumps start — protection working, and why the blocks are a procedure',
      tsU.scrammed === true && engU.pt.si === true && engU.ec.hhsiRunning === true, '');
  var thrP11 = false;
  try { EN.command(EN.createEngine({}), 'si_block', true); }
  catch (eP) { thrP11 = /P-11/.test(eP.message); }
  ckT('engaging either block ABOVE P-11 is REFUSED (the #295 defeatable-trip lesson)',
      thrP11 === true, '');
  /* ...AND THE LOW-PRESSURE ONE ABOVE P-7 (#842). Pressure is under P-11 on both plants. */
  function tryBlock(power) {
    var e = EN.createEngine({});
    e.ins.reading.primary_pressure = 13.0; e.ins.reading.power_range = power;
    try { EN.command(e, 'lo_press_trip_block', true); return 'taken'; }
    catch (eB) { return eB.message; }
  }
  ckT('the low-pressure trip block is REFUSED in words at 50 % power and taken at 5 % (#842)',
      /BLOCKED above 8% reactor power/.test(tryBlock(50)) && tryBlock(5) === 'taken', tryBlock(50));
  /* THE P-10 PAIR'S DOORS (#848): engaging either below P-10 is REFUSED on the indicated power
   * range (it used to be accepted and stood 2.0 s on a fresh plant before the revoke). */
  function tryP10(cmd, power) {
    var e = EN.createEngine({}); e.ins.reading.power_range = power;
    try { EN.command(e, cmd, true); return 'taken'; } catch (eB) { return eB.message; }
  }
  ckT('the low-flux and IR trip blocks are REFUSED in words below P-10 and taken above it (#848)',
      ['low_flux_block', 'ir_high_block'].every(function (c) {
        return /BLOCKED below P-10/.test(tryP10(c, 5)) && tryP10(c, 12) === 'taken'; }),
      tryP10('low_flux_block', 5) + ' | ' + tryP10('ir_high_block', 5));

  /* ---- MODE 4's SECONDARY IS REAL (#539) -------------------------------------------------
   * Both checks assert the EFFECT — kilograms into the vessel, kilograms out of the valve —
   * never the demand. That distinction is the whole defect: the feed gauge read back exactly
   * what was dialled (25.1 / 50.1 / 100.0 %) while 0.0000 kg/s crossed the tube bundle, and
   * the code-safety annunciator lit OPEN while nothing left. A check on either indication
   * would have passed on the broken plant. */
  var engF = EN.createEngine({ initial_state: 'hot_shutdown' });
  var mF0 = engF.sg.mass;
  EN.command(engF, 'feed_auto', false);
  /* THE PUMPS ARE SECURED IN THIS INITIAL CONDITION SINCE #605, so start them — a demand with no
   * pump running correctly delivers nothing, and asserting flow without this line would be
   * asserting that a secured train feeds. (The shell's FEED PUMPS selector does this for the
   * player: AUTO or a non-zero MAN demand starts them.) */
  EN.command(engF, 'feed_pump_a', true); EN.command(engF, 'feed_pump_b', true);
  EN.command(engF, 'feed_manual_frac', 0.5);
  for (var ff = 0; ff < (quiet ? 60 : 120) / DT; ff++) EN.step(engF, DT);
  ckT('Mode 4 MAIN FEED DELIVERS: 50 % manual demand puts real mass in the steam generator ' +
      '(it delivered 0.0000 kg/s at every demand while rated_steam was 0)',
      engF.sg.mass - mF0 > 500 && isFinite(engF.ins.reading.steam_flow),
      'SG mass +' + (engF.sg.mass - mF0).toFixed(0) + ' kg (+' +
      ((engF.sg.mass - mF0) * 2.20462).toFixed(0) + ' lbm), steam_flow reading ' +
      engF.ins.reading.steam_flow);

  /* the code safeties. Hot Standby is the CONTROL arm: it always lifted to the shipped bank
   * scale, so a Mode 4 that matches it is the scale being right rather than the valve being
   * re-tuned.
   *
   * ⚠ THIS COMMENT USED TO SAY "with the ADV isolated so it cannot mask them" and then set
   * `e.advBlock = true`, which in pwr2_relief means the block valve is OPEN — the opposite
   * (#643's evidence pass). The check is unaffected either way because it reads `sg_safety_kgs`
   * and nothing else, but a false statement about a fixture is inherited by whoever reads it
   * next, which is this issue's own subject. What the line actually does is leave the ADV in its
   * normal lineup; the bank is held at 8.3 MPa regardless, so the ADV cannot suppress it. */
  function safetyPeak(icName) {
    var e = EN.createEngine({ initial_state: icName });
    EN.step(e, DT);
    e.advBlock = true;
    var pk = 0, op = false, t;
    for (var i = 0; i < 50; i++) {
      /* 8.3 MPa = 1189.1 psig, ABOVE the sourced 1174.2 psig at which the bank's top three
       * valves reach full lift (#542, Ginna UFSAR ch10 §10.3.2.4 + table: 1140 psig +3 %
       * accumulation). It was 8.2 MPa = 1174.6 psig, which clears that point by 0.4 psi —
       * measured green, but a fixture standing 0.4 psi from the thing it asserts is a fixture
       * waiting to go red on a rounding change. Measured on BOTH the pre-#542 lumped ramp and
       * the staggered bank, 8.3 MPa read the shipped scale x rated, so this is a better fixture
       * rather than one refitted to the change (HR10). */
      e.sg.P = 8.3;
      t = EN.step(e, DT);
      if (t.sg_safety_open) op = true;
      if (t.sg_safety_kgs > pk) pk = t.sg_safety_kgs;
    }
    return { peak: pk, open: op, rated: e.rated_steam };
  }
  var sfM4 = safetyPeak('hot_shutdown'), sfHZP = safetyPeak('hot_zero_power');
  /* ⚠ THE EXPECTATION IS PRESSURE-SCALED SINCE #633, and the fixture is at 8.3 MPa, not at any
   * stage's quoted condition. Each stage's capacity is quoted at its OWN set pressure + 3 %
   * accumulation (Ginna UFSAR ch10's equipment table), so a bank at full lift passes exactly
   * `scale` x rated only if every stage happens to sit at its own reference — which staggered
   * setpoints make impossible. At 8.3 MPa the sourced shares give 1.0247 x the scale.
   *
   * ⚠ THE SCALE IS NOW DIVIDED FOR, NOT TYPED (#643, OWNER RULING 2026-09-08: "A — 1.0062 x
   * rated, the sourced design basis"). This line carried a hard `0.84` — the retired figure,
   * which was Ginna's ratio after its 1775 MWt uprate and had no document behind it at all. The
   * bank's own sourced per-line capacity over the source's own per-line DESIGN steam flow is the
   * design basis B 3.7.1 states in words ("passing 100% of design steam flow"): Ginna UFSAR ch10
   * (ML20339A040) equipment table, main steam line row, verbatim "Flow design capacity, lb/hr
   * 3.29 x 106 at 770 psia". Every figure below is retyped from the documents, NOT read off the
   * engine — this check's whole value is that it is a second, independent derivation, and a
   * check that imports the constant it is testing can only prove it equals itself (HR10).
   *
   * NEITHER LOAD-BEARING ARM MOVED across either change: the bank still OPENS in both modes, and
   * the two peaks are still bit-identical — which is the #539 claim this check exists for (Mode 4
   * booting with rated_steam 0 made the annunciator light over 0.0000 kg/s). Only the magnitude
   * anchor moved, and it is asserted on the same 0.5 kg/s tolerance. */
  var bankAt83 = (function () {
    var l1 = 797689.0, l2 = 3 * 837600.0, tot = l1 + l2, PSI = 145.0377, out = 0;
    var scale = tot / 3.29e6;                           /* the sourced design-basis ratio, #643 */
    [[1085.0, l1], [1140.0, l2]].forEach(function (s) {
      var ref = (s[0] * 1.03 + 14.7) / PSI;             /* set pressure + 3 % accumulation */
      out += (s[1] / tot) * (8.3 / ref);                /* choked: W proportional to P1 */
    });
    return scale * sfM4.rated * out;
  })();
  ckT('Mode 4 CODE SAFETIES PASS FLOW at the designed capacity, scaled to 8.3 MPa (#633) — ' +
      'the annunciator used to light OPEN while 0.0000 kg/s left',
      sfM4.open && sfHZP.open &&
      Math.abs(sfM4.peak - bankAt83) < 0.5 &&
      Math.abs(sfM4.peak - sfHZP.peak) < 1e-6,
      'Mode 4 ' + sfM4.peak.toFixed(4) + ' kg/s vs Hot Standby ' + sfHZP.peak.toFixed(4) +
      '; Napier-scaled expectation ' + bankAt83.toFixed(2) +
      ' (a flat sourced-scale x rated would be ' +
      ((797689.0 + 3 * 837600.0) / 3.29e6 * sfM4.rated).toFixed(2) + ')');
  }

  if (grp('O')) {
  /* ---- 13. THE NEUTRON SOURCE, ON THE REAL PLANT (#536) ------------------------------------
   * `pwr2_kinetics` owns the term and its own gate proves the physics. What THIS gate owns is
   * everything the term touches once a plant is built around it: the subcritical initial
   * conditions are CONSTRUCTED at their own source equilibrium rather than at a literal, the
   * approach to criticality reads forwards, and a tripped plant stops falling.
   *
   * WHAT IT LOOKED LIKE BEFORE (measured on the shipped shell): hot standby untouched for 300 s
   * fell 3.6031e-5 % -> 6.3798e-8 % with the board reading -0.341 dpm and -76 s; pulling the
   * bank from there took the neutron level DOWN for another 60 s and 42 of the first 200 steps
   * before it turned; and an hour after a scram the board still read -0.322 dpm / -81 s. */
  head('THE NEUTRON SOURCE  [a subcritical plant HOLDS; the approach reads forwards; a trip levels off]');
  var SUBHOLD = quiet ? 60 : 300;
  function subLevel(eng) {          /* the equilibrium THIS plant's own reactivity implies */
    return K.sourceLevel(EN.step(eng, DT).reactivity_pcm / 1e5);
  }
  /* O1. SETTLED CONSTRUCTION (#502's bar). The seed used to be the retired engine's 1e-6 —
   * three decades above where this plant's source holds it — so free play opened with a
   * five-minute ring down, which is the defect's own symptom wearing a transient's face. */
  var engNS = EN.createEngine({ initial_state: 'hot_zero_power' });
  var nsEq = subLevel(engNS), nsOpen = EN.step(engNS, DT).power_pct / 100;
  var nsHeld = run(engNS, SUBHOLD).power_pct / 100;
  ckT('hot standby OPENS at its own source equilibrium — no ring, no literal',
      Math.abs(nsOpen / nsEq - 1) < 0.02,
      'opened at ' + nsOpen.toExponential(4) + ' against S·Lambda/(-rho) = ' +
      nsEq.toExponential(4) + '; the old seed was 1e-6, three decades high');
  ckT('...and HOLDS it untouched, instead of decaying to nothing',
      Math.abs(nsHeld / nsOpen - 1) < 0.02,
      nsOpen.toExponential(4) + ' -> ' + nsHeld.toExponential(4) + ' over ' + SUBHOLD +
      ' s; the sourceless plant fell by a factor of 568 over 300 s here');
  /* O2. THE LEVEL IS THE PLANT'S, NOT A CONSTANT. Mode 4 sits ~4,500 pcm deeper than hot
   * standby, so it must indicate LOWER — and by the ratio of the two reactivities. A hard-coded
   * seed passes O1 and fails this; that is the whole point of asserting two initial conditions. */
  var engNS4 = EN.createEngine({ initial_state: 'hot_shutdown' });
  var ns4Eq = subLevel(engNS4), ns4Open = EN.step(engNS4, DT).power_pct / 100;
  var ns4Held = run(engNS4, SUBHOLD);
  ckT('Mode 4 sits DEEPER and therefore indicates LOWER — the level tracks reactivity',
      Math.abs(ns4Open / ns4Eq - 1) < 0.02 && ns4Open < nsOpen * 0.5 &&
      Math.abs(ns4Held.power_pct / 100 / ns4Open - 1) < 0.02,
      'Mode 4 ' + ns4Open.toExponential(3) + ' (' + ns4Held.sr_counts_cps.toFixed(0) +
      ' cps) against hot standby ' + nsOpen.toExponential(3) + ' — a seeded literal would ' +
      'give both the same number');
  /* O3. THE APPROACH READS FORWARDS. The symptom a player meets: pulling rods while the meter
   * falls. Counted over the whole withdrawal, not sampled — a sample can straddle the dip. */
  var engAP = EN.createEngine({ initial_state: 'hot_zero_power' });
  run(engAP, 30);
  EN.command(engAP, 'rod_target', bank());
  var apFell = 0, apPrev = EN.step(engAP, DT).power_pct, apTs = null, apSteps = 0;
  for (var ap = 0; ap < Math.round((quiet ? 60 : 200) / DT); ap++) {
    apTs = EN.step(engAP, DT); apSteps++;
    if (apTs.power_pct < apPrev * 0.999999) apFell++;
    apPrev = apTs.power_pct;
    if (apTs.power_pct > 1) break;
  }
  ckT('the approach to criticality RISES from the first rod step — the meter never runs backwards',
      apFell === 0,
      apFell + ' of ' + apSteps + ' withdrawal steps fell; the sourceless plant took the level ' +
      'DOWN for 60 s and 42 of its first 200 steps before turning');
  ckT('...and the source range climbs with it, which is what makes 1/M readable',
      apTs.power_pct > 100 * nsOpen,
      'from ' + (nsOpen * 100).toExponential(2) + ' % to ' + apTs.power_pct.toExponential(2) +
      ' % over the withdrawal');
  /* O4. THE TRIPPED PLANT LEVELS OFF — WTSM 2.1 §2.1.10: the level "begins to decrease
   * exponentially with a startup rate of -1/3 decade per minute", which this plant already did,
   * and then "the neutron population eventually levels off". It was the levelling that was
   * missing: -0.322 dpm and -81 s at every sample of a 20 h ride, until kin.P underflowed to
   * exactly 0.0 at 16.62 h and the board read "steady" on a core with no neutrons in it.
   *
   * ⚠ LIVE-PASS ONLY, BY COST, AND SAYING SO. The decay from rated to source level is ~25 min of
   * plant — 90,000 steps — and running it inside every group-O mutation replay would put minutes
   * on this gate for a claim the three checks above already carry at the construction end. The
   * MUTATION-VISIBLE half of #536 is O1-O3; this is the end-to-end witness. */
  if (!quiet) {
    var engTR = EN.createEngine({});
    run(engTR, 60);
    EN.command(engTR, 'scram');
    var trMid = run(engTR, 540);                      /* 600 s: still on the decade rate */
    var trEnd = run(engTR, 1200);                     /* 1800 s: levelled */
    var trEq = K.sourceLevel(trEnd.reactivity_pcm / 1e5);
    ckT('a tripped plant falls at the sourced -1/3 decade per minute and THEN LEVELS OFF',
        trMid.startup_rate_dpm < -0.25 && trMid.startup_rate_dpm > -0.40 &&
        Math.abs(trEnd.startup_rate_dpm) < 0.02 &&
        Math.abs(trEnd.power_pct / 100 / trEq - 1) < 0.05,
        'SUR ' + trMid.startup_rate_dpm.toFixed(3) + ' dpm at 600 s (WTSM -1/3), ' +
        trEnd.startup_rate_dpm.toFixed(5) + ' dpm at 1800 s, holding ' +
        (trEnd.power_pct / 100).toExponential(3) + ' against S·Lambda/(-rho) = ' +
        trEq.toExponential(3) + ' — the board read -0.322 dpm and -81 s here for ever');
    ckT('...and the source range reads it, in the hundreds of counts rather than pinned at zero',
        trEnd.sr_counts_cps > 50 && trEnd.sr_counts_cps < 200 && trEnd.sr_energized === true,
        trEnd.sr_counts_cps.toFixed(0) + ' cps on a tripped plant');
  }
  }

  if (grp('P')) {
  /* ---- 14. HEATER ELEVATION, END TO END (#573) ---------------------------------------------
   * `pwr2_pressurizer`'s gate owns the derate itself. What THIS gate owns is the seam: the
   * plant publishes the ENERGIZED bank as `pzr_heater_kw` while the vessel receives the
   * DELIVERED heat, and the two are different numbers the moment the bank uncovers.
   *
   * ⚠ PUBLISHING THE DERATED NUMBER LOOKS RIGHT AND IS #538 ARRIVING BY A NEW ROAD: the shell
   * turns this field into `heater_power_pct` and the board's MANUAL button re-sends that
   * readback as the new demand, so the operator's demand would halve on every press over a
   * half-dry bank. A heater kW indication is ELECTRICAL — an uncovered element still draws
   * full current — so the energized value is also the prototypical one. */
  head('HEATER ELEVATION  [the plant publishes the BUS LOAD; the vessel receives the wetted heat]');
  var engHE = EN.createEngine({});
  run(engHE, 20);
  EN.command(engHE, 'pzr_heaters_manual', 1.0);
  var tsCov = run(engHE, 2);
  var covKw = engHE._pzr.heater_kW, covEn = engHE._pzr.heater_energized_kW;
  ckT('covered, the two agree — which is why nothing before this could tell them apart',
      Math.abs(covKw - covEn) < 1e-9 && covEn > 100 &&
      Math.abs(tsCov.pzr_heater_kw - covEn) < 1e-9,
      covEn.toFixed(2) + ' kW energized and delivered, wetted ' +
      engHE._pzr.heater_wetted_frac.toFixed(3));
  /* HE-3: stick the level channel HIGH so the 17 % bistable is fooled, then put the TRUE level
   * in the band. Straight into the state deliberately — draining through the CVCS would take
   * plant-minutes and would be measuring the charging controller, not this seam. */
  EN.command(engHE, 'instrument_fail',
             { id: 'pzr_level', mode: 'stuck', value: 55 });
  var HEB2 = RD.pressurizer.HEATERS.elev_bot_pct, HET2 = RD.pressurizer.HEATERS.elev_top_pct;
  /* ⚠ TWO TRAPS IN GETTING THE PLANT INTO THIS STATE, BOTH OF WHICH THIS PROBE WALKED INTO.
   *
   * FIRST: scale the vessel's LIQUID MASS, not `V_liq`. `V_liq` is DERIVED at the end of every
   * step from m_sub/m_sat and their densities, so an assignment to it survives one step and the
   * check then measures a COVERED bank while printing the level it had asked for — it passed
   * against a plant with no derate at all.
   *
   * SECOND: THE STATE DOES NOT HOLD, and that is physics rather than a fixture defect. Taking
   * ~1,400 kg out of the vessel drops RCS pressure, the subcooled loop expands, and the
   * pressurizer refills within a couple of steps. A pressurizer genuinely sitting in the heater
   * band means a genuinely drained RCS — which is the LOCA regime, and far more plant than this
   * seam needs. So the probe ADVANCES UNTIL THE STATE ARRIVES and asserts THERE, bounded, and
   * fails loudly if it never does. That is robust to the propagation delay changing; a hard
   * "step exactly twice" was not. */
  var lvlRatio = ((HEB2 + HET2) / 2) / (100 * engHE.pz.V_liq / RD.pressurizer.GEOM.V_pzr_m3);
  engHE.pz.m_sub *= lvlRatio; engHE.pz.m_sat *= lvlRatio;
  var tsDry = null, wetSeen = 1;
  for (var kHE = 0; kHE < 20 && tsDry === null; kHE++) {
    var rHE = EN.step(engHE, DT);
    if (engHE._pzr.heater_wetted_frac < 0.9) { tsDry = rHE; wetSeen = engHE._pzr.heater_wetted_frac; }
  }
  ckT('the bank really does uncover (the premise, MEASURED — the level is derived state)',
      tsDry !== null && wetSeen > 0.05 && wetSeen < 0.9,
      'wetted ' + wetSeen.toFixed(3) + (tsDry === null ? ' — NEVER REACHED' : ''));
  ckT('uncovered with the latch FOOLED: the BUS LOAD published, the WETTED heat delivered',
      tsDry !== null && engHE.pz.lowLevelCut === false && engHE.pz.heatersShed === false &&
      Math.abs(engHE._pzr.heater_energized_kW - covEn) < 1e-6 &&
      Math.abs(tsDry.pzr_heater_kw - covEn) < 1e-6 &&
      Math.abs(engHE._pzr.heater_kW - wetSeen * covEn) < 1e-6 &&
      engHE._pzr.heater_kW < 0.9 * covEn,
      'published ' + (tsDry ? tsDry.pzr_heater_kw.toFixed(2) : '?') + ' kW (the full bank), ' +
      'delivered ' + engHE._pzr.heater_kW.toFixed(2) + ' kW at wetted ' + wetSeen.toFixed(3) +
      ', cut ' + engHE.pz.lowLevelCut + ' — the gauge reads full and the pressure does not ' +
      'follow it, which is the whole of HE-3');
  /* THE OTHER END OF THE SAME FIELD, and without it "publish the energized bank" is satisfied
   * by publishing the INSTALLED bank — a constant, which reads full through a shed. The
   * published number has to be able to reach zero, and a bus-loading shed is what takes it
   * there (NUREG-0737 II.E.3.1, the latch group G exercises on the module side). */
  EN.command(engHE, 'offsite_power', false);
  var tsShed = run(engHE, 1);
  ckT('...and a SHED bank publishes zero — the field is the bus load, not the installed rating',
      engHE.pz.heatersShed === true && tsShed.pzr_heater_kw === 0 &&
      engHE._pzr.heater_energized_kW === 0,
      'shed ' + engHE.pz.heatersShed + ', published ' + tsShed.pzr_heater_kw + ' kW');
  }

  if (grp('Q')) {
  /* ---- 15. THE LETDOWN SPLIT (#624 items 14/25, owner-ruled 2026-09-04) --------------------
   * THREE THINGS USED TO BE ONE FIELD, and every fixture in this tree booted `letdownOpen = 1`,
   * so nothing could tell them apart:
   *   · the OPERATOR'S ORIFICE LINEUP (`cv.letdownOpen`) — the board's four-button selector;
   *   · the RHR-to-CVCS CROSS-CONNECT (HCV-128), which the source has FULLY OPEN whenever the
   *     plant is on shutdown cooling and which is not an orifice at all;
   *   · the 17 % low-pressurizer-level PROTECTIVE ISOLATE, which used to be written INTO the
   *     operator's selection — a de-energization in the demand, which never heals (#200).
   * The cold initial conditions now boot with the orifices OUT, which is what makes the
   * selector a control the player has a reason to touch (item 25: it was an orphan).
   *
   * ⚠ THE 17 % CUT CANNOT BE REACHED BY SCALING THE VESSEL — measured, and it is the HE-3 trap
   * one door along. Scaling `m_sub`/`m_sat` to a 12 % level at hot full power reddens nothing:
   * the subcooled loop expands into the drained vessel and the TRUE level was back at 58.3 %
   * before the instrument's lag had moved, so `lowLevelCut` never latched in 120 s. It takes a
   * SUSTAINED DRAIN, so this group opens a 2 cm2 cold-leg break and advances until the latch
   * arrives, bounded, failing loudly if it never does. */
  head('THE LETDOWN SPLIT  [lineup, cross-connect and protective isolate are three things]');
  var CVQ = RD.cvcs;

  /* 1. THE COLD BOOT. Orifices OUT, and the inventory balance still closes — on the
   * cross-connect, which is where the source puts low-pressure letdown. */
  var engQ = EN.createEngine({ initial_state: 'cold_shutdown' });
  var tsQ0 = run(engQ, 1);
  ckT('Mode 5 boots with the letdown orifices OUT (item 25: the selector had no job before)',
      engQ.cv.letdownOpen === 0 && engQ.cv.letdownIsolated === false,
      'letdownOpen ' + engQ.cv.letdownOpen + ' — WTSM ch.19 puts shutdown letdown on the ' +
      'RHR cross-connect HCV-128, not on the orifices');
  ckT('...and letdown still flows, at the NORMAL magnitude, through the cross-connect',
      Math.abs(engQ._letdownKgs - CVQ.normalLetdownKgs()) < 1e-12 && engQ.rh.running === true,
      engQ._letdownKgs.toFixed(4) + ' kg/s against a normal ' +
      CVQ.normalLetdownKgs().toFixed(4) + ' — a SHUT orifice lineup passing full letdown, ' +
      'which is the whole of the split');
  /* THE INVENTORY CLAIM, and the one that would have caught the shipped defect. On the
   * pre-split engine this same lineup (letdownOpen 0) passes NOTHING and the plant fills on its
   * own seal injection: measured 25.0 -> 35.3 % of pressurizer level in 20 plant-minutes, the
   * #510 H-2 water-solid path. Here it must sit still. */
  var lvlQ0 = tsQ0.pzr_level_pct;
  /* 10 plant-min loud, 5 quiet — NOT 20: the 20-min loud ride put this runner at 1708 s under
   * run_all contention (a 420 s hint) and made it the aggregate gate's tail. The fill is seal
   * injection at a fixed rate, so the pre-split figure scales: +10.2 points in 20 min is ~+5 in
   * 10 [extrapolated from the 20-min measurement, not re-measured] against a 1.0-point band,
   * while the split plant moves 0.02. */
  var tsQ1 = run(engQ, quiet ? 300 : 600);
  ckT('the cold plant\'s inventory CLOSES — level sits where it booted, not climbing to solid',
      Math.abs(tsQ1.pzr_level_pct - lvlQ0) < 1.0,
      lvlQ0.toFixed(2) + ' -> ' + tsQ1.pzr_level_pct.toFixed(2) + ' % over ' +
      (quiet ? 5 : 10) + ' plant-min (pre-split, same lineup: 25.0 -> 35.3 % in 20 min)');

  /* 2. THE 17 % CUT ISOLATES AND LEAVES THE SELECTION ALONE. */
  var engQ2 = EN.createEngine({});
  run(engQ2, 20);
  EN.command(engQ2, 'break_open', { area_m2: 0.0002, node: 'cold_leg' });
  var cutAtQ = null;
  for (var kQ = 0; kQ < Math.round(600 / DT) && cutAtQ === null; kQ++) {
    EN.step(engQ2, DT);
    if (engQ2.pz.lowLevelCut === true) cutAtQ = kQ * DT;
  }
  /* one more step: the CVCS steps BEFORE the pressurizer, so the flow on the latching step is
   * still last step's — the isolate reaches the flow on the next one (the house lag) */
  EN.step(engQ2, DT);
  ckT('a sustained drain reaches the 17 % cut (the premise, MEASURED — a scaled vessel refills)',
      cutAtQ !== null, cutAtQ === null ? 'NEVER REACHED in 600 s' :
      'latched at ' + cutAtQ.toFixed(1) + ' s on a 2 cm2 cold-leg break');
  ckT('the cut ISOLATES letdown and leaves the operator\'s orifice lineup exactly where it was',
      cutAtQ !== null && engQ2._letdownKgs === 0 && engQ2.cv.letdownIsolated === true &&
      engQ2.cv.letdownOpen === 1,
      'flow ' + engQ2._letdownKgs.toFixed(5) + ' kg/s, isolated ' + engQ2.cv.letdownIsolated +
      ', letdownOpen ' + engQ2.cv.letdownOpen + ' — the pre-split engine wrote 0 into the ' +
      'selection here and the player\'s A+B lineup was gone for good');

  /* 3. AND IT IS REFUSED WHILE THE CUT STANDS — the interlock's own shape. */
  EN.command(engQ2, 'break_close');
  EN.command(engQ2, 'letdown', 1);
  EN.step(engQ2, DT);
  ckT('an operator re-line while the cut still stands is REFUSED (WTSM §4.1.3.1 interlock)',
      engQ2.pz.lowLevelCut === true && engQ2.cv.letdownIsolated === true &&
      engQ2._letdownKgs === 0,
      'cut ' + engQ2.pz.lowLevelCut + ', still isolated, flow ' + engQ2._letdownKgs.toFixed(5));

  /* 4. NO AUTOMATIC RESTORATION. The latch clears at 20 %; letdown does not come back. */
  var clearAtQ = null;
  for (var jQ = 0; jQ < Math.round(900 / DT) && clearAtQ === null; jQ++) {
    EN.step(engQ2, DT);
    if (engQ2.pz.lowLevelCut === false) clearAtQ = jQ * DT;
  }
  EN.step(engQ2, DT);
  ckT('the latch clears at 20 % and letdown STAYS SHUT — there is no automatic restoration',
      clearAtQ !== null && engQ2.cv.letdownIsolated === true && engQ2._letdownKgs === 0,
      clearAtQ === null ? 'the latch never cleared in 900 s' :
      'cleared ' + clearAtQ.toFixed(1) + ' s after the break shut; still isolated, flow ' +
      engQ2._letdownKgs.toFixed(5) + ' — `Manuals/06` PWR-A13a: "letdown stays shut until you ' +
      're-open an orifice by hand"');

  /* 5. THE OPERATOR'S RE-LINE IS WHAT RESTORES IT. */
  EN.command(engQ2, 'letdown', 1);
  EN.step(engQ2, DT); EN.step(engQ2, DT);
  ckT('...and the operator\'s own re-line restores it, once the latch has gone',
      engQ2.cv.letdownIsolated === false && engQ2._letdownKgs > 0,
      'isolated ' + engQ2.cv.letdownIsolated + ', flow ' + engQ2._letdownKgs.toFixed(5) +
      ' kg/s — restoration is an ACT, which is the ruling');
  }

  if (grp('R')) {
  /* ---- 16. THE COLD PRESSURE-CONTROL LINEUP (#624 / #619 item 14, 2026-09-04) ---------------
   * *(OWNER, 2026-09-04: "next", to the recommendation "measure the heaters-OFF drift from
   * cold_shutdown and land item 14's remaining halves"; Mode 4 followed the same hour —
   * coordinator's call, 2026-09-04, on the measured Mode 4 numbers below.)*
   *
   * BOTH COLD INITIAL CONDITIONS boot with the pressurizer HEATERS AND SPRAY IN HAND, the spray
   * SHUT. Before #624 the engine set `pzDrivers: {}` for every initial
   * condition, i.e. heaters AUTO and spray AUTO on a plant whose reactor coolant pumps are
   * secured (the loop spray has no head, and AUTO does not open the charging-pump spray, #973).
   *
   * ⚠ THIS GROUP WAS BUILT WITH MODE 4 ON THE OTHER SIDE OF THE LINE, and the reversal is worth
   * keeping in view: R1b asserted `hot_shutdown` in AUTO as a deliberate scope boundary, because
   * the ruling named the Mode 5 lineup. Then Mode 4 was measured — +12.2 psi/hr in AUTO against
   * +0.2 psi/hr off, the same defect at the same size — and the boundary went. A boundary drawn
   * from the WORDING of a ruling rather than from a measurement is the thing to distrust here.
   *
   * SINCE THE VESSEL LOSES HEAT (#855, 2026-12-23) heaters OFF falls 28 psi in the first hour, so both
   * boot in hand at the idle that holds them (#865). The claim asserted is THE BUBBLE SURVIVES. */
  head('THE COLD PRESSURE-CONTROL LINEUP  [both cold ICs: heaters in hand at the idle, spray in hand; the ' +
       'bubble survives; the setpoint is inert until AUTO]');

  /* R1. THE BOOT LINEUP, AND THE SCOPE IN THE SAME BREATH: BOTH cold initial conditions follow,
   * at-power does NOT. The `ic.cold` predicate is what makes that true, and it is asserted from
   * both sides — a check on Mode 5 alone passes on the `icName === 'cold_shutdown'` form this
   * group shipped with for an hour, and a check on at-power alone passes on a plant that boots
   * every IC with the heaters off. */
  var engR5 = EN.createEngine({ initial_state: 'cold_shutdown' });
  var engR4 = EN.createEngine({ initial_state: 'hot_shutdown' });
  var engR1 = EN.createEngine({});
  var tsR5 = EN.step(engR5, DT);
  var tsR4 = EN.step(engR4, DT);
  /* #865: heaters OFF was no equilibrium once the vessel lost heat (#855): -28 psi in the first hour. Asserted
   * against the vessel's OWN reported loss: the idle covers it, with at most 5 kW over for the surge line. */
  var loss5 = engR5._pzr.ambient_loss_kW, loss4 = engR4._pzr.ambient_loss_kW;
  ckT('Mode 5 boots HEATERS IN HAND AT THE IDLE and SPRAY IN HAND, SHUT (#865)',
      engR5.pzDrivers.heaters_manual > 0 && engR5.pzDrivers.spray_manual === 0 && loss5 > 5 &&
      tsR5.pzr_heater_kw > loss5 && tsR5.pzr_heater_kw < loss5 + 5,
      'heaters_manual ' + engR5.pzDrivers.heaters_manual + ', spray_manual ' +
      engR5.pzDrivers.spray_manual + ', ' + tsR5.pzr_heater_kw.toFixed(1) + ' kW against ' + loss5.toFixed(1) + ' lost — ' +
      'the AUTO boot delivered 18.2 kW at zero error and crept the IC off its own point');
  ckT('...and so does MODE 4 — both cold ICs follow, at-power does not',
      engR4.pzDrivers.heaters_manual > 0 && engR4.pzDrivers.spray_manual === 0 &&
      tsR4.pzr_heater_kw > loss4 && tsR4.pzr_heater_kw < loss4 + 5 &&
      engR1.pzDrivers.heaters_manual === undefined &&
      engR1.pzDrivers.spray_manual === undefined,
      'Mode 4 ' + JSON.stringify(engR4.pzDrivers) + ' at ' + tsR4.pzr_heater_kw.toFixed(1) +
      ' kW, hot full power ' + JSON.stringify(engR1.pzDrivers) + ' — Mode 4 in AUTO walked ' +
      '364.04 -> 376.28 psia in 60 min (+12.2 psi/hr), which is why the scope boundary went');

  /* R2. THE BUBBLE SURVIVES THE ALIGNMENT WINDOW. 15 plant-minutes is roughly where the heatup
   * checklist's heater step lands (pump start 30 s + the shutdown-bank withdrawal 660 s + the
   * small holds), so this is the question a player's plant actually asks: is there still a
   * pressurizer when I get there? Measured on the new boot: +0.012 psi over 15 min and
   * -0.026 points of level. On the OLD heaters-AUTO boot the same window reads +9.02 psi
   * (362.59 -> 371.62 psia), which the 3-psi band of the time excluded. Since #865 (heat loss): +3.2 shipped, OFF -6.9, AUTO +40 psi;
   * the band is 5 (quiet mode rides 5 min and may miss OFF; the heater power check above it does not). */
  var pR0 = tsR5.pressure_mpa * 145.0377, lR0 = tsR5.pzr_level_pct;
  var tsR15 = run(engR5, (quiet ? 300 : 900) - DT);
  var pR15 = tsR15.pressure_mpa * 145.0377;
  ckT('the bubble SURVIVES the alignment window: pressure holds, stays clear of the 300 psia ' +
      'orifice backpressure, level sits still and the 17 % cut never comes near',
      Math.abs(pR15 - pR0) < 5.0 &&   /* 3 -> 5 (#865): the idle is set on the full stack; heaters OFF here is -7, AUTO over +50 */ pR15 > 300 &&
      Math.abs(tsR15.pzr_level_pct - lR0) < 3.0 && engR5.pz.lowLevelCut === false,
      pR0.toFixed(2) + ' -> ' + pR15.toFixed(2) + ' psia over ' + (quiet ? 5 : 15) +
      ' plant-min (' + ((pR15 - pR0) * 60 / (quiet ? 5 : 15)).toFixed(2) + ' psi/hr), level ' + lR0.toFixed(2) + ' -> ' +
      tsR15.pzr_level_pct.toFixed(2) + ' %');

  /* R2b. AND SO DOES MODE 4's, WHICH IS THE CLAIM THAT MOVED THE SCOPE. Asserted separately
   * rather than folded into R2 with a loop: the two states differ in temperature by 128 degF
   * and their bubbles are at different saturation points, so "cold plants hold" is two
   * measurements, not one generalised from the colder. Measured on the new boot: 364.04 ->
   * 364.05 psia over 15 plant-min, 364.21 at 60 min (+0.2 psi/hr). On the AUTO boot the same
   * window reads 373.10 psia, +9.06 psi — outside this band, so this check catches the revert
   * from the Mode 4 side just as R2 does from the Mode 5 side. */
  var engR4b = EN.createEngine({ initial_state: 'hot_shutdown' });
  var ts4b0 = EN.step(engR4b, DT);
  var p4b0 = ts4b0.pressure_mpa * 145.0377, l4b0 = ts4b0.pzr_level_pct;
  var ts4b1 = run(engR4b, (quiet ? 300 : 900) - DT);
  var p4b1 = ts4b1.pressure_mpa * 145.0377;
  ckT('...and MODE 4\'s bubble survives its own window on the same lineup — the measurement ' +
      'that took hot_shutdown across the scope line',
      Math.abs(p4b1 - p4b0) < 5.0 && p4b1 > 300 &&
      Math.abs(ts4b1.pzr_level_pct - l4b0) < 3.0 && engR4b.pz.lowLevelCut === false,
      p4b0.toFixed(2) + ' -> ' + p4b1.toFixed(2) + ' psia over ' + (quiet ? 5 : 15) +
      ' plant-min (' + ((p4b1 - p4b0) * 60 / (quiet ? 5 : 15)).toFixed(2) + ' psi/hr), level ' +
      l4b0.toFixed(2) + ' -> ' + ts4b1.pzr_level_pct.toFixed(2) + ' %');

  /* R3. THE NEXT CHECKLIST STEP IS INERT UNTIL THE HEATERS ARE IN AUTO — which is the whole
   * reason the heatup gains a step, and the claim its deletion-injection proves at the replay
   * level. Both arms, because either alone passes on the wrong plant: "the setpoint does
   * nothing" is satisfied by a plant whose heaters are broken, and "AUTO pressurizes" is
   * satisfied by the old boot, where the heaters were in AUTO all along. */
  function spRide(pressAuto, noDial) {
    var e = EN.createEngine({ initial_state: 'cold_shutdown' });
    var a = EN.step(e, DT);
    if (pressAuto) {
      EN.command(e, 'pzr_heaters_manual', null);   /* the board's AUTO button on PZR HEATERS */
      EN.command(e, 'pzr_spray_manual', null);     /* ...and on PZR SPRAY */
    }
    /* 11.72 MPa is 1700 psig, the floor of the dial's sourced span (WTSM 10.2) and exactly what
     * the heatup's next step asks for. A lower entry clamps to it — see pwr2_shell's span note. */
    if (!noDial) EN.command(e, 'pzr_setpoint_mpa', 11.72);
    var b = run(e, quiet ? 300 : 600);
    return { d: (b.pressure_mpa - a.pressure_mpa) * 145.0377, kw: b.pzr_heater_kw, kw0: a.pzr_heater_kw,
             hm: e.pzDrivers.heaters_manual, sm: e.pzDrivers.spray_manual, shed: e.pz.shedLatch };
  }
  var spOff = spRide(false), spNone = spRide(false, true), spOn = spRide(true);
  ckT('the Pressure SP alone is INERT with the heaters in hand — dialling 1700 psig on the cold ' +
      'board moves nothing, which is why the heatup needs a step and not a comment',
      /* against a twin nobody dialled: the plant itself drifts a little on its idle (#865) */
      Math.abs(spOff.d - spNone.d) < 0.01 && spOff.kw > 0 && spOff.kw === spOff.kw0,
      spOff.d.toFixed(3) + ' psi, undialled ' + spNone.d.toFixed(3) + ', over ' + (quiet ? 5 : 10) + ' plant-min at ' +
      spOff.kw.toFixed(1) + ' kW');
  ckT('...and pressing AUTO puts the ladder back in service: full bank, and the plant climbs',
      spOn.hm === undefined && spOn.sm === undefined && spOn.shed === false &&
      spOn.kw > 150 && spOn.d > 40,
      '+' + spOn.d.toFixed(1) + ' psi over ' + (quiet ? 5 : 10) + ' plant-min at ' +
      spOn.kw.toFixed(1) + ' kW (measured +63.9 psi at 5 min, +133.4 at 10), heaters_manual ' +
      spOn.hm + ' — the AUTO press clears the shed latch on its way through');
  }

  /* ⚠ SKIPPED IN MUTATION REPLAY UNLESS TARGETED, and that is a COST decision with a number.
   * These are two 35-minute rides, ~20 s of wall. A mutation with no `grp` tag replays EVERY
   * group, so the untagged entries in this file were each paying for both rides: measured, the
   * gate went 478 s -> 983 s when this group landed. No mutation targets group E (see the note
   * in MUTATIONS), so in replay it can only cost. `only === 'E'` keeps the door open for one. */
  if (grp('T')) {
  /* ---- THE FLOW METER BESIDE THE COOLDOWN SYSTEM (2026-12-27) ----
   * The taps stand between steam generator and pump (WTSM 3.2, ML11223A213); the cooldown system's water goes from the hot
   * leg to the cold leg and round them. Before, the meter read the ring's hold: 3.37 % in cold shutdown. */
  if (!quiet) console.log('\nTHE FLOW METER AND THE COOLDOWN SYSTEM');
  var pT = function (t) { return t.rcs_flow_dp_pct.toFixed(2) + ' %, loop ' + t.pump_flow_pct.toFixed(2) + ' %'; };
  var eT = EN.createEngine({ initial_state: 'cold_shutdown' }), T1 = run(eT, 300), rT = eT.ins.reading.loop_flow;
  ckT('cold shutdown, cooldown running, pump off: the meter reads about 0 while the ring still carries the cooldown flow',
      T1.rcs_flow_dp_pct < 0.4 && T1.pump_flow_pct > 3.8 && rT < 2.4, pT(T1) + ', instrument ' + rT.toFixed(2));
  EN.command(eT, 'rhr_align', false); var T2 = run(eT, 600);
  ckT('...cooldown stopped: the loop circulates by itself and the meter follows it', T2.rcs_flow_dp_pct > 0.9 &&
      Math.abs(T2.rcs_flow_dp_pct - T2.pump_flow_pct / Math.sqrt(RD.sources.densityRatio(eT.sys))) < 0.05, pT(T2));
  EN.command(eT, 'rhr_align', true); run(eT, 60); EN.command(eT, 'rcp_start'); var T3 = run(eT, 60);
  ckT('...the pump started with cooldown running: the whole loop flow, and no cooling credited while the pump makes the flow',
      T3.rcs_flow_dp_pct > 110 && Math.abs(T3.rcs_flow_dp_pct - T3.pump_flow_pct / Math.sqrt(RD.sources.densityRatio(eT.sys))) < 0.05 &&
      eT.sys.h_tap_credit < 0.02, pT(T3) + ', credit ' + eT.sys.h_tap_credit.toFixed(3) + ' kJ/kg');
  EN.command(eT, 'pump_trip', true);
  var lastT = T3.rcs_flow_dp_pct, jumpT = 0, upT = 0, T4 = null;
  for (var iT = 0; iT < 400 / DT; iT++) { T4 = EN.step(eT, DT); jumpT = Math.max(jumpT, lastT - T4.rcs_flow_dp_pct); upT = Math.max(upT, T4.rcs_flow_dp_pct - lastT); lastT = T4.rcs_flow_dp_pct; }
  ckT('...the pump stopped with cooldown running: down to about 0 with no step', T4.rcs_flow_dp_pct < 0.5 && jumpT < 0.5 && upT < 0.05,
      pT(T4) + ', largest fall in one step ' + jumpT.toFixed(3) + ', largest rise ' + upT.toFixed(4));
  /* natural circulation AND the cooldown system: decay heat of 48 h, the cooler at 0, so the generator takes the heat */
  var wasT = EN.ICS.hot_shutdown.shutdown_h; EN.ICS.hot_shutdown.shutdown_h = 48;
  var eN2 = EN.createEngine({ initial_state: 'hot_shutdown' }); EN.ICS.hot_shutdown.shutdown_h = wasT;
  EN.command(eN2, 'rhr_align', false); var N1 = run(eN2, 600);
  EN.command(eN2, 'rhr_hx', 0); EN.command(eN2, 'rhr_align', true); var N2 = run(eN2, 300);
  ckT('a loop that really circulates still reads with the cooldown system running', N1.rcs_flow_dp_pct > 2.2 && N2.rcs_flow_dp_pct > 1.8 && N2.rcs_flow_dp_pct < 3,
      N1.rcs_flow_dp_pct.toFixed(2) + ' % alone, ' + pT(N2) + ' with it');
  }

  if (grp('E') && (!quiet || only === 'E')) {
  /* ---- STEADY STATE: THE PLANT MUST SIT STILL WHEN NOTHING IS HAPPENING (#590) -------------
   * NOTHING IN THIS TREE ASSERTED THIS, on any variable, which is why the feed loop shipped
   * limit-cycling. The RETIRED engine carried a whole family of such checks for its own limit
   * cycles (#378, #394, #418 — see `test/behavior_pwr.js`, "…and STAYS settled — 25-35 min p2p
   * <= 6 pts"); PWR2 inherited none of them. That is the gap, and it is the same shape as every
   * other thing this plant inherited by reference and never re-measured.
   *
   * *(OWNER RULING, 2026-08-29: selected "0.5 % peak-to-peak narrow range" from options I wrote
   * — a selection, not verbatim words.)* The number is a judgement: WTSM 11.1 gives only the
   * TRANSIENT bounds the level program exists to satisfy (shrink on a 50 % load reduction must
   * not trip low-low; swell on a 10 % step must not back water into the separators) and says
   * nothing about steady state.
   *
   * ⚠ DETRENDED, AND THAT IS NOT A REFINEMENT. A plain peak-to-peak cannot tell a limit cycle
   * from a DRIFT, and the manual control below is almost entirely drift — reading it with a raw
   * span reports 1.6 % of "oscillation" on a plant whose level is flat to three decimals. That
   * mistake made my first reading of #590 wrong, in the direction of blaming the steam generator
   * instead of the controller. */
  head('STEADY STATE  [a plant doing nothing must LOOK like it, #590]');
  function detrendP2P(a) {
    var N = a.length, sx = 0, sy = 0, sxx = 0, sxy = 0, i;
    for (i = 0; i < N; i++) { sx += i; sy += a[i]; sxx += i * i; sxy += i * a[i]; }
    var b = (N * sxy - sx * sy) / (N * sxx - sx * sx), a0 = (sy - b * sx) / N;
    var lo = Infinity, hi = -Infinity;
    for (i = 0; i < N; i++) { var r = a[i] - (a0 + b * i); if (r < lo) lo = r; if (r > hi) hi = r; }
    return hi - lo;
  }
  /* 35 min, sampled at 1 Hz, and the claim is read off the LAST TEN MINUTES — a window far
   * enough from the boot that a settling transient cannot be mistaken for a cycle. Measured
   * cost: ~10 s of wall for the ride, which is why this is affordable at all. */
  function quietRide(manualPct) {
    var e = EN.createEngine({}), lvl = [], pwr = [], t;
    var N = Math.round(2100 / DT), s1 = Math.round(1 / DT);
    for (var i = 1; i <= N; i++) {
      t = EN.step(e, DT);
      if (i === Math.round(300 / DT) && manualPct !== undefined)
        EN.command(e, 'feed_manual_frac', manualPct / 100);
      if (i % s1 === 0) { lvl.push(t.sg_level_pct); pwr.push(t.power_pct); }
    }
    return { lvl: detrendP2P(lvl.slice(1500)), pwr: detrendP2P(pwr.slice(1500)) };
  }
  var ssAuto = quietRide(undefined);
  ckT('SG level sits still at constant full power — <= 0.5 % peak-to-peak over the 25-35 min ' +
      'window, detrended (owner-ruled criterion; 1.975 % before #590)',
      ssAuto.lvl <= 0.5,
      'level ' + ssAuto.lvl.toFixed(3) + ' % p2p');
  ckT('...and so does reactor power, with the rods STATIC — a plant with no automatic rod ' +
      'control (#528) has nothing that should be moving it',
      ssAuto.pwr <= 0.25,
      'power ' + ssAuto.pwr.toFixed(3) + ' % p2p');
  /* THE CONTROL, and it is what makes the two above mean anything. A quiet plant and a DEAD
   * plant look identical from a p2p reading; this one proves the ride is live and that the
   * feed CONTROLLER is the energy source, because the same plant with the valve pinned is
   * flat to three decimals. Without it the checks could be satisfied by an engine that had
   * stopped integrating. */
  var ssMan = quietRide(100);
  ckT('...and the MANUAL ride is quieter still, which is what says the loop is the source',
      ssMan.lvl < ssAuto.lvl && ssMan.lvl < 0.05,
      'manual ' + ssMan.lvl.toFixed(4) + ' % p2p against auto ' + ssAuto.lvl.toFixed(3));
  }
}

/* the tally line names the FILE that was run, because run_all scores each part against its own
 * BASELINES entry and a human reading a red needs to know which one to re-run */
var RUNNER_NAME = 'run_pwr2_engine' + (PART && !ALL && !GROUP_OVERRIDE ?
  '_' + PART_NAMES[PART].toLowerCase() : '');
var PART_LABEL = GROUP_OVERRIDE ? '--groups=' + MY_GROUPS.join(',')
               : ALL ? 'the UNSPLIT whole (--all)'
               : 'part ' + PART_NAMES[PART] + ' of 4 (#637)';
console.log('\nPWR2 -- THE ENGINE FACADE: one door, the gates\' wiring written once');
console.log('  ' + PART_LABEL + ' -- groups ' + MY_GROUPS.join(' ') +
  ' of ' + GROUPS.join(' '));
var rec = [];
runSuite(loadAll(), rec, false);
var pass = rec.filter(function (r) { return r.ok; }).length, fail = rec.length - pass;

var ENSRC = fs.readFileSync(path.join(SRC, 'pwr2_engine.js'), 'utf8').replace(/\r\n/g, '\n');
var MUTATIONS = [
  /* ⚠ THE STEADY-STATE CHECKS (group E, #590) CARRY NO MUTATION, DELIBERATELY, and the reason
   * belongs here rather than in a silence. This harness can only mutate `pwr2_engine.js` and
   * `pwr2_core.js`; the constants those checks are about live in `pwr2_instruments.js` and
   * `pwr2_feedwater.js`, so any entry here would ANCHOR MISS and read as a blind spot.
   *
   * They have the stronger proof instead: **they were RED on the pre-fix build and are green on
   * the fix** — level 1.975 % and power 0.567 % against 0.361 % and 0.141 % now, with the
   * criterion unchanged between the two runs. A check that failed on the real defect and passes
   * on the real repair has been injection-verified by the defect itself, which is worth more
   * than a synthetic revert. The mutation that DOES pin the cause lives where the cause lives:
   * `run_pwr2_instruments`'s "the noise correlation reverts to a flat 8 s". */
  ['the facade hold is unwired — every subsystem keeps stepping a held plant (#585)',
   'if (eng._dead || (eng.sys && eng.sys.beyond_model === true)) {',
   'if (eng._dead) {', { grp: 'D' }],
  /* #650: the delta-T pair's DIVISOR. This is the shipped defect itself, restored — 31.1/32.71
   * is 0.951, so the mutant plant reads delta_t_frac 1.050 at rated exactly as the pre-#650
   * build did. It pins the RATED-POINT IDENTITY check to the thing it is about, and it is the
   * one anchor in this file that reaches a `pwr2_sources` constant. */
  ['the delta-T normalizer reverts to the unsourced 31.1 degC (#650 — a 5 % head start)',
   'var DT0_C = S.DESIGN.dt_c;', 'var DT0_C = 31.1;', { grp: 'A' }],
  ['the pressurizer relief sink is dropped (mass relieves without leaving)',
   "srcs.push({ node: 'hot_leg', mdot: -eng._pzRelief, h: sys.nodes[iHL].h });",
   '', { grp: 'A' }],
  ['the surge line hands over only the warm half of its heat (2026-12-23)',
   'if (eng._pzSurgeHeat) {', 'if (eng._pzSurgeHeat > 0) {', { grp: 'A' }],
  ['the spray duty is paid by the vessel and delivered nowhere (#857 undone)',
   'heats.hot_leg = (heats.hot_leg || 0) + eng._pzSprayHeat;', 'heats.hot_leg = heats.hot_leg;',
   { grp: 'A' }],
  ['the spray\'s charging water still enters the cold leg too: counted twice (#973)',
   'mdot: srcs[0].mdot - eng._pzAuxKgs', 'mdot: srcs[0].mdot', { grp: 'A' }],
  ['the plant total never receives the water the vessel took (#973)',
   "srcs.push({ node: 'hot_leg', mdot: eng._pzAuxKgs,", "srcs.push({ node: 'hot_leg', mdot: 0,", { grp: 'A' }],
  ['the pressurizer is told of charging water at the cold leg\'s heat (#973: energy made)',
   'charging_h: cvr.sources[0].h,', "charging_h: PZ.nodeH(sys, 'cold_leg'),", { grp: 'A' }],
  ['the vessel stands in air as hot as itself, so the pressurizer loses no heat (#855; the steel side is run_pwr2_pressurizer 5a)',
   'vessel_air_c: eng.ctm ? eng.ctm.T_c : undefined', 'vessel_air_c: 345', { grp: 'A' }],
  ['the cold plants boot with the heaters OFF again (#865)',
   'heaters_manual: PZ.idleHeaterFrac(icP)', 'heaters_manual: 0', { grp: 'R' }],
  ['the relief sink is booked at the DISCHARGE enthalpy again (#563 item 5 — the double debit)',
   "srcs.push({ node: 'hot_leg', mdot: -eng._pzRelief, h: sys.nodes[iHL].h });",
   "srcs.push({ node: 'hot_leg', mdot: -eng._pzRelief, h: eng._pzReliefH });",
   { grp: 'A' }],
  ['the level controller is unhooked from charging',
   'eng.cv.chargingDemand = pzr.charging_demand;',
   '', { grp: 'A' }],
  /* anchor moved with the wave-6 ATWS gate (#507): the caller's half grew !scramBlocked */
  ['the scram-on-trip is deleted (the RPS reports into a void)',
   "if (ptr.reactor_trip && !eng._lastTrip && !eng.scramBlocked) {\n      eng.rodTarget = 0; eng._scramT = 0; eng.runaway = null;\n    }",
   '', { grp: 'A' }],
  ['SI never starts the ECCS',
   'if (ptr.si && eng.ec.auto !== false) { eng.ec.hhsiRunning = true; eng.ec.lhsiRunning = true; }',
   '', { grp: 'D' }],
  ['the oxidation heat is never fed back',
   'eng._Qox = dr.Q_ox_kW;',
   'eng._Qox = 0;', { grp: 'D' }],
  ['the RHR heats merge is dropped (an aligned system removes zero heat — the #458 orphan)',
   "    var heats = rrx.heats;\n    if (rhrR.duty_kW > 0) {\n      heats = Object.assign({}, rrx.heats);\n      Object.keys(rhrR.heats).forEach(function (n) { heats[n] = (heats[n] || 0) + rhrR.heats[n]; });\n    }",
   '    var heats = rrx.heats;', { grp: 'D' }],
  /* anchor re-pointed #510 M-2: the door reads the INSTRUMENT with the truth fallback */
  ['the align door ignores the 425 psig permissive (a valve that opens at power)',
   "        else if ((eng.ins.reading.primary_pressure !== undefined\n                  ? eng.ins.reading.primary_pressure : eng.sys.P) * 145.038 - 14.7\n                 < RD.rhr.RHR.permissive_open_psig) eng.rh.valve_open = true;",
   '        else eng.rh.valve_open = true;', { grp: 'D' }],
  ['the rod slew is deleted (commands teleport the bank)',
   '      eng.rodSteps += move;',
   '      eng.rodSteps = eng.rodTarget;', { grp: 'A' }],
  /* #545, the three halves of the trip-breaker hold. The level hold and the door are
   * SEPARATELY sufficient for the normal-trip case — a one-sided injection would lie (#295) —
   * so each is anchored on its own and the checks discriminate them: kill the level hold and
   * the standing-demand ride moves the bank; kill the door and the refusal checks go quiet. */
  ['the control bank ignores the open trip breakers (the #545 rising-edge plant)',
   '    } else if (!rodDrivePowered) {',
   '    } else if (false) {', { grp: 'I' }],
  ['the rod drop ends on the control bank alone, so a Hot Standby trip leaves the shutdown bank out (#902)',
   'if (eng.rodSteps === 0 && eng.sdSteps === 0 && eng.rodTarget === 0) eng._scramT = null;',
   'if (eng.rodSteps === 0 && eng.rodTarget === 0) eng._scramT = null;', { grp: 'I' }],
  ['clearing a failure to scram under a standing trip leaves the rods out (#903)',
   '        if (eng.scramBlocked && !value && eng.pt.reactor_trip) {',
   '        if (false) {', { grp: 'I' }],
  ['clearing a failure to scram drops the rods with no trip standing (#903, the other direction)',
   '        if (eng.scramBlocked && !value && eng.pt.reactor_trip) {',
   '        if (eng.scramBlocked && !value) {', { grp: 'I' }],
  ['the SHUTDOWN bank ignores them (the half a control-bank-only check cannot see)',
   'if (eng._scramT === null && rodDrivePowered && eng.sdSteps !== eng.sdTarget) {',
   'if (eng._scramT === null && eng.sdSteps !== eng.sdTarget) {', { grp: 'I' }],
  /* anchor RE-POINTED at #572: rodDriveDoor grew the rod-stop branch, so the one-line trip
   * guard this named no longer exists. It went ANCHOR MISS rather than blind, which is the
   * louder of the two failures and the reason the runner reports them separately. */
  ['the rod drive door accepts silently instead of refusing by name',
   "    if (eng.pt.reactor_trip && !eng.scramBlocked) {\n      if (!moving) return;",
   "    if (false) {\n      if (!moving) return;", { grp: 'I' }],
  /* #903: the ATWS halves — the breakers are shut, so the door and the integrator both let the
   * drive work. Each anchored on its own; the INSERT ride discriminates both. */
  ['the ATWS door refuses INSERT by the latch again (#903)',
   "    if (eng.pt.reactor_trip && !eng.scramBlocked) {\n      if (!moving) return;",
   "    if (eng.pt.reactor_trip) {\n      if (!moving) return;", { grp: 'I' }],
  ['the ATWS integrator holds the drive unpowered (#903)',
   'var rodDrivePowered = !eng.rodMgTripped && (!eng.pt.reactor_trip || eng.scramBlocked);',
   'var rodDrivePowered = !eng.rodMgTripped && !eng.pt.reactor_trip;', { grp: 'I' }],
  /* #572: the ROD STOP half of the same door. Separate anchor because it fails separately —
   * the trip branch above refuses BOTH directions and this one refuses OUTWARD only, and a
   * single mutation could not tell the two apart. */
  ['the rod stop is clamped silently again (accepted, then discarded by the integrator)',
   '    if (!(target > steps + 1e-9)) return;',
   '    return;', { grp: 'J' }],
  ['the rod stop refuses INWARD motion too (the source says it never may)',
   '    if (!(target > steps + 1e-9)) return;',
   '    if (!(Math.abs(target - steps) > 1e-9)) return;', { grp: 'J' }],
  ['the dump controller never reaches the relief valves',
   'dump_demand: dcr.dump_demand,',
   'dump_demand: 0,', { grp: 'A' }],
  ['the manual-trip pushbutton wire is cut before the RPS',
   'manual_trip: eng._manualTrip',
   'manual_trip: false', { grp: 'A' }],
  ['a turbine trip trips the reactor through the facade again (#933)',
   'manual_trip: eng._manualTrip',
   'manual_trip: eng._manualTrip || eng.tb.tripped', { grp: 'B' }],
  ['the runback never reaches the turbine (the RPS warns into a void)',
   "        if (eng._rbActive) eng.tb.load_target_mwe = Math.max(0,\n          eng.tb.load_target_mwe - (2.0 * MWE_RATED / 60) * dt);",
   '', { grp: 'C' }],
  /* #907: the runback's two halves and the 103 % power-range stop's two halves, each reverted
   * alone. Anchored in group C, where the forced-signal rides and the held-press ride live. */
  ['every re-assertion of the runback signal restarts the 30 s cycle (the pre-#907 timer, #907)',
   '      if (!eng._rbOn && eng._runbackSig) { eng._rbOn = true; eng._rbT = 0; }',
   '      if (eng._runbackSig && !eng._rbPrevSig) { eng._rbOn = true; eng._rbT = 0; }\n' +
   '      eng._rbPrevSig = eng._runbackSig;', { grp: 'C' }],
  ['a runback nibble stops the moment the signal drops (no whole 5 % quantum, #907)',
   '        eng._rbActive = eng._rbT < 1.5 - 1e-9;',
   '        eng._rbActive = eng._rbT < 1.5 - 1e-9 && eng._runbackSig;', { grp: 'C' }],
  ['the 103 % rod stop only pauses a held withdrawal: the standing demand resumes it (#907)',
   'if (eng._rodStopSig && move > 0 && eng.simplified !== true) { move = 0; if (!eng.rodHeld) eng.rodTarget = eng.rodSteps; }',
   'if (eng._rodStopSig && move > 0 && eng.simplified !== true) move = 0;', { grp: 'C' }],
  ['the 103 % rod stop never blocks a held withdrawal (#907)',
   '      if (eng._rodStopSig && move > 0 && eng.simplified !== true) { move = 0; if (!eng.rodHeld) eng.rodTarget = eng.rodSteps; }',   /* re-pointed #950 arcade: the simplified plant has no rod stops */
   '', { grp: 'C' }],
  /* ⚠ RE-GROUPED C -> I at #574. The checks that catch this live in group I (the IR rod stop
   * during a controlled withdrawal); the tag said C, so the grp:-scoped replay ran a group with
   * no opinion about rod motion and reported BLIND. Verified by applying the mutation to the
   * engine by hand: it reddens TWO group-I checks. A wrong group tag is a mutation that scores
   * as uncovered while being covered — the mirror of one that scores as covered while not. */
  ['a held button is dead after its first rod stop (the owner\'s Startup Part 3, 2026-12-25)',
   'if (!eng.rodHeld) eng.rodTarget = eng.rodSteps; }', 'eng.rodTarget = eng.rodSteps; }', { grp: 'J' }],
  ['the rod stop never blocks (outward motion continues at 3 % from the trip)',
   '      if (eng._rodStopSig && move > 0 && eng.simplified !== true) { move = 0; if (!eng.rodHeld) eng.rodTarget = eng.rodSteps; }',   /* re-pointed #950 arcade: the simplified plant has no rod stops */
   '', { grp: 'J' }],
  ['the rod stop only pauses the bank: the standing demand resumes it when the stop drops (#907)',
   'if (eng._rodStopSig && move > 0 && eng.simplified !== true) { move = 0; if (!eng.rodHeld) eng.rodTarget = eng.rodSteps; }',
   'if (eng._rodStopSig && move > 0 && eng.simplified !== true) move = 0;', { grp: 'J' }],
  ['a part-power start boots the dump controller at 100 % load (C-7 latches on a rejection that never was, #885)',
   'dc: DC.createDumpCtl({ load_frac: ic.load_mwe / MWE_RATED }),',
   'dc: DC.createDumpCtl({}),', { grp: 'K' }],
  ['the pressurizer ladder wire is cut (control reads truth again; no lie can drive the heaters)',
   'indicated_pressure_mpa: eng.ins.reading.primary_pressure,',
   '', { grp: 'B' }],
  ['the dump controller wire is cut (a lying Tavg can no longer open the dumps)',
   "      tavg_c: eng.ins.reading.tavg !== undefined ? eng.ins.reading.tavg : tavg,\n      loop_tavg_c:",
   '      tavg_c: tavg,\n      loop_tavg_c:', { grp: 'B' }],
  ['P-12 reads the one failed Tavg gauge, not the middle of three (#893)',
   '[eng.ins.reading.thot, eng.ins.reading.tcold, eng.ins.reading.tavg].sort(function (a, b) { return a - b; })[1]', 'eng.ins.reading.tavg', { grp: 'B' }],
  ['P-12 reads the lowest gauge: one leg failed low shuts the dump for good (#893)',
   'sort(function (a, b) { return a - b; })[1]', 'sort(function (a, b) { return a - b; })[0]', { grp: 'B' }],
  ['the loop delta-T never reaches the RPS (both delta-T trips silently unavailable)',
   /* the first version replaced only the ternary CONDITION, leaving the truth branch live —
    * it built a truth-wire, not an absence, and nothing can see a truth-wire at steady state */
   "      delta_t_frac: rd.thot !== undefined ? (rd.thot - rd.tcold) / DT0_C\n                    : (tLeg(sys, 'hot_leg') - tLeg(sys, 'cold_leg')) / DT0_C,",
   '      delta_t_frac: undefined,', { grp: 'B' }],
  ['the RPS reads TRUTH, not the instruments (a failed channel can no longer lie to it)',
   'pressure_mpa: rd.primary_pressure !== undefined ? rd.primary_pressure : sys.P,',
   'pressure_mpa: sys.P,', { grp: 'B' }],
  /* The two INNER-GUARD core mutations MIGRATED to run_pwr2_core (2026-08-20g): the
   * control/instrument switchovers moved this gate's trajectories — both now escape through
   * the kinetics-runaway family first, so the inner thermodynamic guards never fire here and
   * the mutations went blind. The guards are pwr2_core's; they are now exercised there on
   * direct synthetic states (measure at the probe's own layer). The loadAll coreSource
   * machinery stays for future core mutations. */
  /* THE AFW STARTS (2026-08-20) */
  ['the facade never consumes the MDAFW start latch (the RPS reports, nobody acts)',
   '    if (ptr.afas_mdafw) eng.aw.mdafwRunning = true;',
   '', { grp: 'E' }],
  ['the facade never consumes the TDAFW start latch',
   '    if (ptr.afas_tdafw) eng.aw.tdafwRunning = true;',
   '', { grp: 'E' }],
  ['the AFW stream never reaches the SG — reported, hydraulically inert (the pre-build wiring)',
   /* anchor re-pointed #507 wave 5: the SG drivers grew the tube-leak pair after afw_h */
   'afw_kgs: awr.total_kgs, afw_h: awr.h_kJkg,',
   'afw_kgs: 0, afw_h: 0,', { grp: 'E' }],
  ['the protection never sees the SG level channel',
   '      sg_level_frac: rd.sg_level !== undefined ? rd.sg_level / 100 : undefined,',
   '      sg_level_frac: undefined,', { grp: 'E' }],
  ['reset_protection leaves the AFW-start latches standing (the pumps can never be secured)',
   '        eng.pt.afas_mdafw = false; eng.pt.afas_mdafw_cause = null;\n        eng.pt.afas_tdafw = false; eng.pt.afas_tdafw_cause = null;',
   '', { grp: 'E' }],
  ['the TDAFW switch is disconnected (one switch per pump, minus one)',
   "      case 'afw_tdafw':      eng.aw.tdafwRunning = !!value; break;",
   '', { grp: 'E' }],
  /* THE FEED TRAIN (2026-08-21) */
  ['feed ≡ steam quietly restored (the module computed, the SG fed what leaves it)',
   /* anchor re-pointed 2026-12-16 (#950): the SG is fed `feedKgs`, the delivered feed capped at the hotwell */
   'var sr = G.stepSG(eng.sg, tavg, dt, { feed: feedKgs, steam: out,',
   'var sr = G.stepSG(eng.sg, tavg, dt, { feed: out, steam: out,', { grp: 'F' }],
  ['loss of both pumps no longer trips the turbine (half the ch10 sentence)',
   '    if (mfLost) eng.tb.tripped = true;',
   '', { grp: 'F' }],
  /* #605: the arming, both ways. Severing it re-ships the defect that started this — a normal
   * Mode 4/5 lineup firing a casualty chain — and welding it ON re-ships the one the first fix
   * caused: a securing at power that never trips the turbine. An anchor on the arming expression
   * itself, so a refactor that moves the condition goes LOUD rather than blind. */
  ['the loss-of-main-feed chain is armed in every mode (a Mode 4/5 lineup fires the casualty)',
   '    var mfLost = fwr.main_feed_lost === true && !eng.rh.running;',
   '    var mfLost = fwr.main_feed_lost === true;', { grp: 'F' }],
  ['the loss-of-main-feed chain is never armed (securing both pumps at power does nothing)',
   '    var mfLost = fwr.main_feed_lost === true && !eng.rh.running;',
   '    var mfLost = false;', { grp: 'F' }],
  /* #808: the AFW start off the feed pumps is a Mode 1 function (Ginna TS B 3.3.2 6.f). */
  ['the AFW start off both feed pumps fires below Mode 1 (a cold plant off RHR latches AFAS)',
   '      main_feed_lost: mfLost && (rd.power_range !== undefined ? rd.power_range : rrx.power_pct) > 5,',
   '      main_feed_lost: mfLost,', { grp: 'F' }],
  ['the fwi latch is never consumed (hi-hi reports into a void)',
   '    if (ptr.fwi) { eng.fw.isolated = true; eng.tb.tripped = true; }',
   '', { grp: 'F' }],
  /* anchor re-pointed #507 wave 4: the drivers object grew power_ok after si_active */
  ['the SI wire to the feed module is cut (no isolation ever arrives)',
   '      si_active: eng.pt.si,\n      /* main feed pumps are NONVITAL loads',
   '      si_active: false,\n      /* main feed pumps are NONVITAL loads',
   { grp: 'E' }],
  ['the shrink/swell shift is dropped from the internal channel',
   "    IN.stepInstruments(eng.ins, dt, ts, { shift: { sg_level: eng._sgShift } });",
   '    IN.stepInstruments(eng.ins, dt, ts);', { grp: 'F' }],
  /* #872: the driver is STEAM flow — key it back to reactor power and both A9 checks redden */
  ['the shrink/swell is driven by reactor power instead of steam flow (#872 regression)',
   '    eng._sgShift = IN.stepSwell(eng.swell, ts.steam_out_total, dt);',
   '    eng._sgShift = IN.stepSwell(eng.swell, ts.power_pct / 100, dt);', { grp: 'F' }],
  /* THE ELECTRICAL PAIR (#507 wave 4) — one mutation per wire */
  ['the AFAS LOOP-start driver is cut (the sourced ch10 start never fires)',
   '      loss_of_offsite: !offsiteOk,',
   '      loss_of_offsite: false,', { grp: 'G' }],
  ['the feed train\'s grid wire is cut (blacked-out feed pumps keep feeding)',
   /* anchor re-pointed 2026-12-16 (#950): the hotwell's suction_frac now follows power_ok */
   '      power_ok: offsiteOk,\n      /* THE HOTWELL',
   '      power_ok: true,\n      /* THE HOTWELL', { grp: 'G' }],
  /* #874 — each half of the condenser fix reverted on its own */
  ['the dump flow never reaches the condenser call (dumps heat-free again, #874 b)',
   /* anchor re-pointed 2026-12-16 (#950 closed secondary: the simplified relief term follows);
    * again 2026-12-16 (vent plus instant makeup: the relief term is gone, the line ends in a comma) */
   '      dump_kgs: (eng.cd.last_dump_kgs || 0),', '      dump_kgs: 0,', { grp: 'G' }],
  ['the relief layer\'s dump flow is never stored for the next condenser step (#874 b)',
   '    eng.cd.last_dump_kgs = rr.dump_kgs;', '    eng.cd.last_dump_kgs = 0;', { grp: 'G' }],
  ['the turbine trips on the C-9 state again, not the sourced trips (#874 a)',
   '    if ((cr.cw_lost || cr.low_vacuum_trip) && !eng.tb.tripped) eng.tb.tripped = true;',
   '    if (!cr.available && !eng.tb.tripped) eng.tb.tripped = true;', { grp: 'G' }],
  ['the 20 inHg diaphragm trip is cut — only the CW solenoid remains (#874 critic L3)',
   '    if ((cr.cw_lost || cr.low_vacuum_trip) && !eng.tb.tripped) eng.tb.tripped = true;',
   '    if ((cr.cw_lost) && !eng.tb.tripped) eng.tb.tripped = true;', { grp: 'G' }],
  ['the circulating-water solenoid trip is cut (#874 a)',
   '    if ((cr.cw_lost || cr.low_vacuum_trip) && !eng.tb.tripped) eng.tb.tripped = true;',
   '    if ((cr.low_vacuum_trip) && !eng.tb.tripped) eng.tb.tripped = true;', { grp: 'G' }],
  /* #530 — the air leak, one mutation per half */
  ['the air leak never reaches the condenser call (#530)',
   '      air_leak: eng.airLeak || 0', '      air_leak: 0', { grp: 'G' }],
  ['the C-9 cause always reads circ_water (#874 critic LOW — the vacuum branch untested)',
   "      : ((eng._lastCr && eng._lastCr.cw_lost) ? 'circ_water' : 'vacuum');",
   "      : 'circ_water';", { grp: 'G' }],
  ['the air leak cannot be cleared — the command ignores 0 (#530)',
   "        eng.airLeak = isFinite(+value) ? Math.max(0, Math.min(1, +value)) : 0; break;",
   "        eng.airLeak = Math.max(eng.airLeak || 0, isFinite(+value) ? Math.max(0, Math.min(1, +value)) : 0); break;", { grp: 'G' }],
  ['the condenser\'s grid wire is cut (CW pumps spin with no electricity)',
   '      cw_pumps_running: eng.cwPumps && offsiteOk',
   '      cw_pumps_running: eng.cwPumps', { grp: 'G' }],
  /* anchor re-pointed #510 batches 1-3: the CVCS call grew rhr_letdown_ok + the SI boron pair */
  ['the CVCS and ECCS vital-bus wires are cut (charging and SI survive the blackout)',
   "    var cvr = CV.stepCVCS(eng.cv, sys, dt, { ac_available: acAvail, pump_running: eng._chargingPumpOn !== false, rhr_letdown_ok: eng.rh.running === true, si_kgs: eng._eccsKgs, si_ppm: EC.ECCS.rwst_boron_ppm,\n      /* ARCADE DRIVE (#950): the simplified profile's makeup boron moves x10; absent, the sourced path stands */\n      boron_speed: eng.simplified === true ? SIMPLE_BORON_SPEED : undefined });\n    var ecr = EC.stepECCS(eng.ec, sys, dt, { ac_available: acAvail });",   /* re-pointed #950 arcade: the call grew boron_speed */
   "    var cvr = CV.stepCVCS(eng.cv, sys, dt, { rhr_letdown_ok: eng.rh.running === true, si_kgs: eng._eccsKgs, si_ppm: EC.ECCS.rwst_boron_ppm,\n      /* ARCADE DRIVE (#950): the simplified profile's makeup boron moves x10; absent, the sourced path stands */\n      boron_speed: eng.simplified === true ? SIMPLE_BORON_SPEED : undefined });\n    var ecr = EC.stepECCS(eng.ec, sys, dt);", { grp: 'G' }],
  ['the operator\'s charging-pump state is not passed to the CVCS step (OFF stops the pump in name only)',
   'pump_running: eng._chargingPumpOn !== false, ', '', { grp: 'G' }],
  ['the pressurizer\'s electrical drivers are cut (the wire that was dark before wave 4)',
   '      ac_available: acAvail,\n      offsite_ok: offsiteOk,\n      /* the charging stream',   /* re-pointed #973: two drivers now sit between these and vessel_air_c */
   '      /* the charging stream', { grp: 'G' }],
  ['the MDAFW power wire is cut (a blacked-out motor pump keeps pumping)',
   /* anchor re-pointed #877 (twice: the steam-pressure wire, then the break wire) */
   "    var awr = AW.stepAFW(eng.aw, dt, { mdafw_power_ok: acAvail, sg_pressure_mpa: eng.sg.P,",
   '    var awr = AW.stepAFW(eng.aw, dt, { sg_pressure_mpa: eng.sg.P,', { grp: 'G' }],
  ['the TDAFW steam wire is cut (#877: the turbine pump runs a Mode 5 generator with no steam)',
   "    var awr = AW.stepAFW(eng.aw, dt, { mdafw_power_ok: acAvail, sg_pressure_mpa: eng.sg.P,",
   '    var awr = AW.stepAFW(eng.aw, dt, { mdafw_power_ok: acAvail,', { grp: 'E' }],
  ['the steam-line-break wire is cut (#877 critic H1: a one-line break starves the turbine pump the intact line drives)',
   '                                       steam_line_break: !!eng.slb });',
   '                                       steam_line_break: false });', { grp: 'E' }],
  ['the engine hands the relief layer the dump COMMAND, not the stroked valve position (#945)',
   '      dump_demand: dcr.dump_demand,', '      dump_demand: dcr.dump_command,', { grp: 'G' }],
  /* NO blackout-forgets-offsite mutation: `offsiteOk = offsite && !blackout` already makes
   * that write redundant, so the mutation could never red — the hollow-mutation trap the
   * house rule forbids. The write stays in the command as documented intent. */
  /* THE SGTR (#507 wave 5) — one mutation per seam */
  ['the SGTR backpressure driver is cut (the tube discharges against containment pressure)',
   'toSG ? { backpressure_mpa: sr.P_sec }\n                                         : { backpressure_mpa: eng._ctP,',
   'toSG ? { backpressure_mpa: eng._ctP }\n                                         : { backpressure_mpa: eng._ctP,', { grp: 'H' }],
  ['the break backpressure is the frozen constant again (#543 — coolant climbs the gradient)',
   '{ backpressure_mpa: eng._ctP,',   /* anchors re-aimed 2026-12-23: #946 put a second driver on this line, and both read ANCHOR MISS */
   '{', { grp: 'D' }],
  ['the containment-pressure stash is severed (#543 — the pass reads undefined for ever)',
   'eng._ctP = ctr.containment_pressure_mpa;',
   '', { grp: 'D' }],
  /* #784: the blowdown check's PRECONDITION, which had no injection of its own while it read
   * the last sample — the clause is what says "containment really did pressurise, so the
   * gradient COULD have inverted", and a precondition nothing can red is a precondition that
   * stops meaning anything the day the ride changes. Which is what happened: the ride's
   * containment now peaks at 349 s and recovers, and an end-sample clause graded the recovery.
   * Severed, the building never leaves its 1.0 psig initial condition (MEASURED: peak
   * 0.1082 MPa / 15.7 psia, against 0.4852 built and 0.6888 pre-#784) and the peak clause reds. */
  ['the discharge never reaches containment (the building stays at its initial condition)',
   '    var ctIn = mBr + mVent + mSlb;', '    var ctIn = 0;', { grp: 'D' }],
  /* #140: a second stream rides the break into containment (the withdrawn additive spill's shape) --
   * the single-stream intake check must red */
  ['a second stream rides ON TOP of the break into containment (intake exceeds break + vent)',
   '    var ctIn = mBr + mVent + mSlb;', '    var ctIn = mBr * 1.01 + mVent + mSlb;', { grp: 'H' }],
  ['the SGTR stash is severed (primary water leaves and never reaches the SG)',
   '    eng._sgtrKgs = toSG && br ? br.mdot_kgs : 0;',
   '    eng._sgtrKgs = 0;', { grp: 'H' }],
  ['the SG never consumes the stream (the old engine\'s own defect: mass landed nowhere)',
   '                                          tube_leak_kgs: eng._sgtrKgs || 0,',
   '                                          tube_leak_kgs: 0,', { grp: 'H' }],
  ['the containment exclusion is dropped (a tube rupture pressurizes containment)',
   '    var mBr = br && !toSG && br.mdot_kgs > 0 ? br.mdot_kgs : 0;',
   '    var mBr = br && br.mdot_kgs > 0 ? br.mdot_kgs : 0;',
   { grp: 'H' }],
  /* #566 since the relief tank (2026-12-12): the relief's enthalpy now lands in the TANK, so the one-enthalpy defect
   * is planted there — the relief booked at the break's h. (Planted at the containment inlet it would be blind on
   * this ride: the tank vents nothing before its disc, so containment receives one stream.) */
  ['a held step still steps the relief tank over dt (critic L1: its vent arrives nowhere)',
   '    var prtR = CT.stepPrt(eng.ctm.prt, dtAcc,', '    var prtR = CT.stepPrt(eng.ctm.prt, dtAcc > 0 ? dtAcc : dt,', { grp: 'H' }],
  ['the relief rides at the break\'s h again (#566 — ONE enthalpy, now at the relief tank inlet)',
   /* anchor re-pointed 2026-12-17 (#953: the call gained a spray_on driver on the next line) */
   '      { mdot_kgs: dtAcc > 0 ? mPz : 0, h_kJkg: eng._pzReliefH, ctmt_mpa: eng._ctP,\n',
   '      { mdot_kgs: dtAcc > 0 ? mPz : 0, h_kJkg: mBr > 0 ? br.source.h : eng._pzReliefH, ctmt_mpa: eng._ctP,\n',
   { grp: 'H' }],
  ['the ADV auto demand reads TRUE steam pressure again (#898)',
   '      adv_press_mpa: pSteamInd,', '', { grp: 'I' }],
  /* THE FAILURE LEVERS (#507 wave 6) */
  ['the ATWS gate is severed (a blocked scram drops the rods anyway)',
   'if (ptr.reactor_trip && !eng._lastTrip && !eng.scramBlocked) {\n      eng.rodTarget = 0; eng._scramT = 0; eng.runaway = null;\n    }',
   'if (ptr.reactor_trip && !eng._lastTrip) {\n      eng.rodTarget = 0; eng._scramT = 0; eng.runaway = null;\n    }',
   { grp: 'I' }],
  ['the runaway never drives (an injected withdrawal fault does nothing)',
   '      eng.rodSteps = Math.min(BANK(), eng.rodSteps + eng.runaway.rate * dt);',
   '', { grp: 'I' }],
  ['the rod-command refusal is severed (a faulted drive quietly obeys the lever)',
   "        if (eng.runaway) {\n          throw blocked('pwr2_engine: rod command REFUSED — continuous withdrawal failure ' +\n            'active; clear the failure first', RUNAWAY_SAY[0], RUNAWAY_SAY[1]);\n        }",
   '', { grp: 'I' }],
  /* THE INITIAL CONDITIONS (#507 §F, wave 7) */
  /* re-pointed 2026-08-27 (#539): the anchor quoted the whole two-line `sg` expression, and
   * hoisting `sgDesign` out of it orphaned the mutation — a green 94/94 with a blind spot.
   * It now quotes the ONE line that carries the claim (the non-full-power branch). */
  ['the 50 % secondary lands at the full-power literal (an IC whose SG fights its plant)',
   /* Re-anchored 2026-09-27 (#808): the line gained a `mass:` seed for the Mode 3 aux-feed
    * lineup, so the anchor is the pressure clause alone and the revert pins P to the design
    * point — the same claim (a part-power IC's SG at the full-power pressure). */
   "           : G.createSG({ P: W.P_sat(tavg0 - ic.pf * (TREF - W.T_sat(sgDesign.P))),",
   '           : G.createSG({ P: sgDesign.P,', { grp: 'K' }],
  /* THE RATED SCALE (#539) — one revert per axis steamDemand reads, because the shipped
   * defect got BOTH wrong and either alone is enough to break the invariant. */
  ['the rated scale reads the PRESET\'s own SG pressure again (the 0.57 / 0.88 % drift)',
   '      rated_steam: TB.steamDemand(tb, sgDesign.P, G.SG.h_feed),',
   '      rated_steam: TB.steamDemand(tb, sg.P, G.SG.h_feed),', { grp: 'K' }],
  /* scoped to K, not N: under this mutation Mode 4's rated_steam is 0 again, and pwr2_relief's
   * tightened `> 0` guard THROWS the moment such a plant is stepped — so in a stepping group it
   * scores "CRASH only, coverage untested". K's frozen-scale check only CONSTRUCTS, so the
   * mutation reds the claim itself. (The crash is the guard working; it is just not a test of
   * the check.) */
  ['the cold branch recomputes the rated scale after the dispatch is zeroed (Mode 4 back to 0)',
   '    if (ic.cold) {',
   '    if (ic.cold) {\n      eng.rated_steam = TB.steamDemand(tb, sgDesign.P, G.SG.h_feed);', { grp: 'K' }],
  ['the kinetics seed at full power regardless of the IC (the SS-6 class, re-armed)',
   '    var powf = ic.pf > 0 ? ic.pf : 1e-6;',
   '    var powf = 1.0;', { grp: 'K' }],
  ['the subcritical margin is dropped (an HZP that detonates on the first pull)',
   '    if (ic.subcritical) boron0 += 0.01 / RD.kinetics.BORON.worth_per_ppm;',
   '', { grp: 'K' }],
  /* anchor grew the cold branch in wave 10 */
  /* RE-AIMED (#508, 2026-09-05). It used to replace the no-load boot with DC.tref(0), and that
   * mutation is now BLIND -- VERIFIED BY RUN, not by arithmetic: re-anchored, DC.tref(0) =
   * 286.110 degC against W.T_sat(7.03) = 286.113, 0.003 degC apart, and the replay scores
   * 0 checks red. The claim it pinned -- the no-load IC boots on the STEAM SIDE, not on the
   * program's zero -- stopped being distinguishable BECAUSE the fix made the two agree;
   * run_pwr2_dumpctl now pins that agreement statically instead. Re-aimed at the branch
   * SELECTION, which still is: caught, 3 Hot Standby checks red.
   *
   * AND IT REPORTED 'caught' WHILE BLIND, WHICH WAS THE BIGGER FINDING (#644, FIXED 2026-09-08).
   * realReds below counts ABSOLUTE reds in the mutant run with no clean-run subtraction, so while
   * ANY check is red in this part's replay, EVERY mutation in it read as caught. The runner now
   * REFUSES TO SCORE on a red clean run (MUT.requireCleanRun, below) — proven by injection: with
   * this very mutation restored to its DC.tref(0) form and one group-K check deliberately red,
   * the old code printed 'caught 1 checks red' and the guarded code prints
   * 'MUTATION SELF-TEST SKIPPED'. */
  ['the no-load IC boots at the AT-POWER end of the program instead of the no-load one',
   "    var tavg0 = ic.cold ? ic.tavg_c\n              : ic.pf > 0 ? DC.tref(ic.load_mwe / MWE_RATED) : W.T_sat(G.SG.P_noload);",
   '    var tavg0 = ic.cold ? ic.tavg_c\n              : ic.pf > 0 ? DC.tref(ic.load_mwe / MWE_RATED) : DC.tref(1);', { grp: 'K' }],
  /* anchor grew the cold branch in wave 10 */
  ['the HZP dump lineup is dropped (nothing holds the no-load plant)',
   "      dcDrivers: ic.pf > 0 ? {}\n               : ic.cold ? { mode: 'off' }\n               : { mode: 'pressure', pressure_setpoint_mpa: G.SG.P_noload },",
   "      dcDrivers: ic.cold ? { mode: 'off' } : {},", { grp: 'K' }],
  /* THE ROD INSERTION LIMIT (#507 §B, wave 8) */
  ['the RIL curve is deleted (no limit at any power)',
   '    if (!(P_pct > RIL.min_power_pct)) return null;',
   '    return null;\n    if (!(P_pct > RIL.min_power_pct)) return null;', { grp: 'L' }],
  ['the applicability floor is deleted (a Hot Standby bank at 0 stands LO-LO forever)',
   '    if (!(P_pct > RIL.min_power_pct)) return null;',
   '    if (false) return null;', { grp: 'L' }],
  ['at-limit is never computed (the LO-LO fact pinned false)',
   '    eng._rodAtLimit = ril !== null && eng.rodSteps <= ril;',
   '    eng._rodAtLimit = false;', { grp: 'L' }],
  ['the margin is pinned wide (the LO approach can never annunciate)',
   "    eng._rodLimitMargin = ril === null ? BANK() : Math.max(0, Math.round(eng.rodSteps - ril));",
   '    eng._rodLimitMargin = BANK();', { grp: 'L' }],
  /* #668 — THE SHIPPED DRIVE RESTORED, exactly as it stood: pwr1's sourced 8 / 48 / 72 steps/min
   * re-expressed as a fraction of travel onto a 200-step bank, every one 12.25 % under its own
   * original. It is a plausible plant in every respect — the three are ordered, the ratios are
   * right, the drive slews, the casualty rides its band — which is why it stood for a year and
   * why the only thing that can catch it is a check that types the sourced numbers. */
  ['the rod drive goes back to the fraction-of-travel speeds (7.02 / 42.12 / 63.18 steps/min, ' +
   'the sourced 8 / 48 / 72 scaled by 200/228)',
   '  var ROD_SPEEDS = { slow: 8 / 60, normal: 48 / 60, fast: 72 / 60 };',
   '  var ROD_SPEEDS = { slow: 0.117, normal: 0.702, fast: 1.053 };', { grp: 'K' }],
  /* ...and the FAST END ALONE, which is the half a player reads: the withdrawal slider's top
   * and the sourced accident's own 72 steps/min. It leaves slow and normal correct, so nothing
   * that checks the band's SHAPE or its ordering can see it. */
  ['only the FAST end falls back to 63.18 steps/min (the slider top #662 had to explain away)',
   'fast: 72 / 60 };',
   'fast: 1.053 };', { grp: 'K' }],
  /* THE HOIST ITSELF (#602 phase 1) — put a stale literal back at the site the ride harness
   * actually missed, and see whether anything notices. This is the mutation that makes the
   * bank-scale block above evidence rather than decoration: a clamp frozen at 200 does not
   * throw, it silently holds a longer bank part-withdrawn and hands back a plausible plant. */
  ['a bank-scale consumer keeps its own stale 200 (the clamp the ride harness missed)',
   '        eng.rodTarget = Math.max(0, Math.min(BANK(), +value)); break;',
   '        eng.rodTarget = Math.max(0, Math.min(200, +value)); break;', { grp: 'K' }],
  ['the scram insertion profile keeps its own stale 200 (a long bank strands part-out)',
   '      eng.rodSteps = Math.max(0, Math.min(eng.rodSteps, BANK() * (1 - eng._scramT / SCRAM_S)));',
   '      eng.rodSteps = Math.max(0, Math.min(eng.rodSteps, 200 * (1 - eng._scramT / SCRAM_S)));',
   { grp: 'K' }],
  /* THE RCP RESTART (#507 wave 9) */
  ['the start\'s electrical gate is severed (a blacked-out bus starts a 6,000 hp motor)',
   '        if (!(eng.elec.offsite && !eng.elec.blackout)) {',
   '        if (false) {', { grp: 'M' }],
  /* THE SHUTDOWN IC (#507 wave 10) */
  ['the #468 order is INVERTED (the bank inserts before the trim; the margin is paid in boron)',
   '    var boron0 = RD.kinetics.criticalBoron(rx.kin, tavg0, icP, rodBank,',
   '    if (ic.cold) rodBank[1].steps = 0;\n    var boron0 = RD.kinetics.criticalBoron(rx.kin, tavg0, icP, rodBank,',
   { grp: 'N' }],
  ['the cold boot forgets the P-11 blocks (the shutdown plant injects at construction)',
   '                                blockSR: ic.load_mwe > 0,\n                                blockLoPress: !!ic.cold, blockSI: !!ic.cold }),',
   '                                blockSR: ic.load_mwe > 0 }),',
   { grp: 'N' }],
  /* #601: the at-power ICs must take the INTERMEDIATE RANGE block too, or a 50 %/100 %
   * plant boots with the 25 % trip armed and scrams on arrival. The mutation drops that
   * half only, so it cannot be caught by anything the P-11 anchor above covers. */
  ['an at-power IC boots WITHOUT the intermediate-range block (it scrams on arrival)',
   '      pt: PT.createProtection({ blockLowFlux: ic.load_mwe > 0, blockIrHigh: ic.load_mwe > 0,',
   '      pt: PT.createProtection({ blockLowFlux: ic.load_mwe > 0, blockIrHigh: false,',
   { grp: 'K' }],
  /* 2026-09-26 (OWNER RULING, "B"): an at-power IC must also boot with the SOURCE-RANGE block
   * taken, or its first SR reading (2.6e11 cps at rated) trips it on arrival */
  ['an at-power IC boots WITHOUT the source-range block (it scrams on the SR trip on arrival)',
   '                                blockSR: ic.load_mwe > 0,',
   '                                blockSR: false,', { grp: 'K' }],
  ['the RHR hold throttle is dropped (the "held" plant cools at 560 degF/hr and drains)',
   '      eng.rh.hx_fraction = ic.rhr_hx;',
   '      eng.rh.hx_fraction = 0.5;', { grp: 'N' }],
  ['the low-pressure block is accepted at power again (#842)',
   '          if (eng.ins.reading.power_range >= PT.P7.frac * 100) {',
   '          if (false) {', { grp: 'N' }],
  ['the low-flux trip block is accepted below P-10 again (#848)',
   "        if (value) refuseBelowP10('low-flux trip block');", '', { grp: 'N' }],
  ['the IR trip block is accepted below P-10 again (#848)',
   "        if (value) refuseBelowP10('intermediate-range trip block');", '', { grp: 'N' }],
  ['the P-11 engage refusal is severed on the SI block (an at-power bypass)',
   "          if (pInd2 >= PT.P11.mpa) {",
   '          if (false) {', { grp: 'N' }],
  /* THE NEUTRON SOURCE'S CONSTRUCTION HALF (#536). The term itself lives in pwr2_kinetics and
   * is mutated there; what these three guard is that the plant is BUILT at the level it holds. */
  ['the subcritical seed reverts to the retired engine\'s 1e-6 literal (free play opens ringing)',
   '      rx = R.createReactor({ P: pEq, coolTemp_c: tavg0, I: past.I, X: past.X, H: past.H });', '      rx = R.createReactor({ P: 1e-6, coolTemp_c: tavg0, I: past.I, X: past.X, H: past.H });',
   { grp: 'O' }],
  ['the seed is taken BEFORE the boron trim, so it is built at the wrong margin',
   '      var rho0 = RD.kinetics.reactivity(rx.kin, tavg0, rx.fuel.T_fuel_c, boron0, rodBank,\n' +
   '                                        icP, hCore0);',
   '      var rho0 = RD.kinetics.reactivity(rx.kin, tavg0, rx.fuel.T_fuel_c, 0, rodBank,\n' +
   '                                        icP, hCore0);',
   { grp: 'O' }],
  ['the seed ignores the plant and uses a fixed reactivity (both ICs get the same level)',
   '      var pEq = RD.kinetics.sourceLevel(rho0);',
   '      var pEq = RD.kinetics.sourceLevel(-0.011372);', { grp: 'O' }],
  /* THE HEATER SEAM (#573). The one that matters is the first: it is the change a reasonable
   * editor makes on purpose, and it re-opens #538 from the other end. */
  ['the DERATED heater power is published, so the board\'s MANUAL capture walks the demand down',
   '    ts.pzr_heater_kw = pzr.heater_energized_kW;',
   '    ts.pzr_heater_kw = pzr.heater_kW;', { grp: 'P' }],
  ['the published heater power is pinned to the installed bank (the shed reads full)',
   '    ts.pzr_heater_kw = pzr.heater_energized_kW;',
   '    ts.pzr_heater_kw = 157.8;', { grp: 'P' }],
  /* THE LETDOWN SPLIT (#624 items 14/25). The first is the SHIPPED DEFECT restored, and it is
   * the one that matters: a protective action written into the operator's own demand. */
  ['the 17 % cut writes itself into the operator\'s lineup again (the demand-rewrite defect)',
   '    if (pzr.letdown_isolated) eng.cv.letdownIsolated = true;',
   '    if (pzr.letdown_isolated) eng.cv.letdownOpen = 0;', { grp: 'Q' }],
  ['the cut never isolates anything (the 17 % protection reports into a void)',
   '    if (pzr.letdown_isolated) eng.cv.letdownIsolated = true;',
   '', { grp: 'Q' }],
  ['the flow meter reads the water the cooldown system moves again', '100 * sys.mdot_tap / 1630 / Math.sqrt', '100 * sys.mdot_loop / 1630 / Math.sqrt', { grp: 'T' }],
  ['the flow meter is stuck at 0 (natural circulation no longer reads)', '100 * sys.mdot_tap / 1630 / Math.sqrt', '0 * sys.mdot_tap / 1630 / Math.sqrt', { grp: 'T' }],
  ['the cooldown system\'s cooling is not told to the meter\'s flow', 'cooldownHeats: loopHeld && rhrR.duty_kW > 0 ? rhrR.heats : undefined });', 'cooldownHeats: undefined });', { grp: 'T' }],
  ['...or it is told while the pump makes the flow', 'cooldownHeats: loopHeld && rhrR.duty_kW > 0', 'cooldownHeats: rhrR.duty_kW > 0', { grp: 'T' }],
  ['the operator\'s re-line no longer clears the isolate (letdown can never come back)',
   '        if (eng.pz.lowLevelCut !== true) eng.cv.letdownIsolated = false;',
   '', { grp: 'Q' }],
  ['the re-line ignores the standing latch (a bypass of the interlock that closed the valves)',
   '        if (eng.pz.lowLevelCut !== true) eng.cv.letdownIsolated = false;',
   '        eng.cv.letdownIsolated = false;', { grp: 'Q' }],
  ['the cold boot opens the orifices again (item 25: the selector goes back to being an orphan)',
   'cv: CV.createCVCS({ boron_ppm: boron0, letdownOpen: ic.cold ? 0 : 1 }),',
   'cv: CV.createCVCS({ boron_ppm: boron0, letdownOpen: 1 }),', { grp: 'Q' }],
  ['the stepped letdown flow is never stashed (the board reads a permanent zero)',
   '    eng._letdownKgs = cvr.letdown_kgs;',
   '', { grp: 'Q' }],
  /* THE COLD PRESSURE-CONTROL LINEUP (#624 / #619 item 14). The first is the SHIPPED form
   * restored — heaters AUTO and spray AUTO on plants whose pumps are secured — and it is the
   * one that matters, because it looks like a working plant: the ladder holds a pressure, it
   * just holds it by doing the operator's job for him and creeping the IC off its own point
   * (+11.7 psi/hr at Mode 5, +12.2 at Mode 4). The second is the SCOPE BOUNDARY this group
   * shipped with for an hour — `icName === 'cold_shutdown'`, which drops Mode 4 back to AUTO
   * and is invisible to any check that only looks at Mode 5. */
  ['both cold ICs boot with the heaters in AUTO again (the ladder does the operator\'s job)',
   '      pzDrivers: ic.cold ? { heaters_manual: PZ.idleHeaterFrac(icP), spray_manual: 0 } : {},',
   '      pzDrivers: {},', { grp: 'R' }],
  ['MODE 4 drops back to AUTO (the Mode-5-only scope this group shipped with for an hour)',
   '      pzDrivers: ic.cold ? { heaters_manual: PZ.idleHeaterFrac(icP), spray_manual: 0 } : {},',
   '      pzDrivers: icName === \'cold_shutdown\' ? { heaters_manual: PZ.idleHeaterFrac(icP), spray_manual: 0 } : {},',
   { grp: 'R' }],
  ['the spray is left in AUTO on the cold plants (a valve armed with no pump head behind it)',
   '      pzDrivers: ic.cold ? { heaters_manual: PZ.idleHeaterFrac(icP), spray_manual: 0 } : {},',
   '      pzDrivers: ic.cold ? { heaters_manual: PZ.idleHeaterFrac(icP) } : {},', { grp: 'R' }],
  /* 2026-12-14 — high-high steam flow coincident with SI: the engine wire to the valve */
  ['the high-high steam flow isolation never reaches the MSIV',
   '    if (ptr.msli_ctmt || ptr.msli_steam_flow) eng.msiv.open = false;',
   '    if (ptr.msli_ctmt) eng.msiv.open = false;', { grp: 'S' }],
  /* THE GOVERNOR VALVES (#873) — the first is the shipped defect, restored exactly */
  ['THE TURBINE TAKES ITS DEMAND AT ANY PRESSURE (#873, the pre-fix line)',
   '    var steam = gov.steam_kgs * eng.msiv.pos;',
   '    var steam = TB.steamDemand(eng.tb, eng.sg.P, G.SG.h_feed) * eng.msiv.pos;', { grp: 'S' }],
  ['the valves size off the IC\'s own pressure instead of the true steam pressure',
   '    var gov = TB.governorAdmission(eng.tb, eng.sg.P, G.SG.h_feed, eng.rated_steam);',
   '    var gov = TB.governorAdmission(eng.tb, TB.TURB.P_rated_mpa, G.SG.h_feed, eng.rated_steam);', { grp: 'S' }],
  ['the governor position is not forwarded (the gauge falls back to steam flow)',
   '                                          valve_frac: gov.valve_frac, valve_limited: gov.limited });',
   '                                          valve_limited: gov.limited });', { grp: 'S' }]
];
var CORESRC = fs.readFileSync(path.join(SRC, 'pwr2_core.js'), 'utf8').replace(/\r\n/g, '\n');

/* ---- THE NULL MUTATION, ONE PER GROUP (#657, owner ruling 2026-09-21 option A) ---------------
 * The convention and the whole rationale live in mut_flags.nullSelfTest — deliberately, because
 * #644's finding was that this repo's test conventions exist as hand-copied paragraphs and the
 * eleventh copy is the one that silently lacks the guard. THIS runner is the reason it was
 * written: it runs the clean pass at `quiet = false` and every replay at `quiet = true`, and
 * `quiet` shortens 53 ride sites here (grep `quiet ?`; the issue named six) — the settle 120 s against 300, the
 * cooldown 300 against 600, the Mode 5 pressure ride 300 against 900. A check green on the long
 * ride and red on the short one is red in every mutant of its group and that group's whole
 * "caught, no blind spots" is a lie #644's clean-run guard cannot see.
 *
 * MUT_TOTAL freezes the REAL mutation count first: a null is a self-test OF the instrument, not
 * a unit of coverage, so it must never enter the caught/total arithmetic below. Entries are
 * built for EVERY group, not just this part's, so the ownership audit and the partition line
 * still reason over one whole list; `mine` scopes them to the part exactly as it does the rest. */
var NULLS = MUT.nullSelfTest({ groups: GROUPS, expect: MY_GROUPS, anchor: "'use strict';" });
var MUT_TOTAL = MUTATIONS.length;
MUTATIONS = MUTATIONS.concat(NULLS.entries);

/* ---- THE OWNERSHIP AUDIT (#637) -------------------------------------------------------------
 * The split's ONE new way to lose coverage: a mutation whose `grp` no part owns would simply
 * never replay, in any process, and every part would still print a green "no blind spots".
 * That is the #513 partition property applied to mutations, and it is asserted rather than
 * trusted — EVERY part evaluates it over the FULL list (not its own subset) and fails on it,
 * so the hole cannot hide in whichever part you did not run. Two ways to fall through: no
 * `grp` tag at all (the pre-split default replayed EVERY group, which the split cannot do),
 * and a tag naming a group that no `grp('X')` block in this file defines any more — the
 * mirror of the ANCHOR MISS the replay already reports, one level up. */
var unowned = [];
MUTATIONS.forEach(function (m) {
  var o = m[m.length - 1];
  var t = (o && typeof o === 'object' && o.grp) || null;
  if (!t) unowned.push(['NO grp TAG', m[0]]);
  else if (GROUPS.indexOf(t) < 0) unowned.push(['grp ' + t + ' IS NOT A GROUP IN THIS FILE', m[0]]);
});
var mine = MUT.select(MUTATIONS).filter(function (m) {
  var o = m[m.length - 1];
  var t = (o && typeof o === 'object' && o.grp) || null;
  return t !== null && MY[t] === true;
});
/* the caught/total arithmetic is over REAL mutations only (#657) — a null is the instrument
 * auditing itself, and counting it as coverage would inflate the figure it exists to audit */
var mineReal = mine.filter(function (m) { return !NULLS.is(m[0]); });
var ownedTotal = MUTATIONS.filter(function (m) {
  var o = m[m.length - 1];
  var t = (o && typeof o === 'object' && o.grp) || null;
  return !NULLS.is(m[0]) && t !== null && GROUPS.indexOf(t) >= 0;
}).length;

/* THE OWNERSHIP AUDIT IS PRINTED FIRST (#644) — it is a STATIC property of the MUTATIONS table
 * and has nothing to do with whether the plant checks passed, so it must survive the clean-run
 * refusal below. It used to print after the replay loop, which the refusal skips. */
if (unowned.length) {
  console.log('\n' + '!'.repeat(70));
  unowned.forEach(function (u) { console.log('  UNOWNED MUTATION (' + u[0] + '): ' + u[1]); });
  console.log('  A mutation no part owns NEVER REPLAYS — in this process or any other.');
  console.log('!'.repeat(70));
}

/* ---- THE CLEAN-RUN GUARD (#644) -------------------------------------------------------------
 * REFUSE TO SCORE if any check is red. `realReds` below counts ABSOLUTE reds in the mutant run
 * with no clean-run subtraction, so while ANY check this part's replay can see is red, EVERY
 * mutation in it reads as caught — the coverage instrument reporting full coverage exactly when
 * the runner is not green. The full rationale, the measured case and the refuse-vs-subtract
 * ruling are in mut_flags.requireCleanRun's header. This also SAVES the replay bill (321 / 327 /
 * 830 s per part) in the one case where it could only buy a lie. */
MUT.requireCleanRun(rec, '  ' + RUNNER_NAME + ': ' + pass + ' passed, ' + fail +
  ' failed  (' + rec.length + ' checks)',
  { hint: 'To measure a group that is GREEN while another is red, scope BOTH passes: ' +
          '--groups=' + MY_GROUPS.join(',') + ' (or --grp=<one tag>). Forced non-zero, never a baseline.' });

console.log('\ninjection self-test (' + mineReal.length + ' of ' + MUT_TOTAL +
  ' mutations + ' + (mine.length - mineReal.length) + ' null self-tests — this part owns groups ' +
  MY_GROUPS.join(' ') + '):');
var blind = 0;
var MUTTIME = !!process.env.MUTTIME;
mine.forEach(function (m) {
  var _t0 = Date.now();
  var isCore = m[3] === 'core';
  var opts = m[m.length - 1];
  var grpTag = (opts && opts.grp) || undefined;
  var base = isCore ? CORESRC : ENSRC;
  var mutated = base.replace(m[1], m[2]);
  if (mutated === base) {
    if (NULLS.is(m[0])) NULLS.score(m[0], { anchorMiss: true });
    else { console.log('  ANCHOR MISS ' + m[0]); blind++; }
    return;
  }
  var rec2 = [], crashed = false;
  try {
    runSuite(isCore ? loadAll(undefined, mutated) : loadAll(mutated), rec2, !process.env.MUTDBG, grpTag);
  } catch (e) { crashed = true; }
  /* A crash counts as caught NO MATTER how many checks recorded first. The old form
   * (`rec2.length ? fails : 1`) was only right for a crash BEFORE the first check: a
   * mutation that crashed mid-group left every already-recorded check green and read as
   * BLIND — measured 2026-08-21, a null-crash in a probe's own note string wore the
   * blind-spot verdict through two full reruns. */
  var realReds = rec2.filter(function (r) { return !r.ok; }).length;
  var f2 = crashed ? 1 : (rec2.length ? realReds : 1);
  /* A NULL MUTATION INVERTS EVERY VERDICT BELOW (#657): BLIND is the pass and any red names a
   * check that is red on the replay's own short ride rather than on a mutation. The scoring
   * lives in mut_flags so the eleventh runner inherits it instead of re-deriving it. */
  if (NULLS.is(m[0])) {
    NULLS.score(m[0], { base: base, mutated: mutated, rec: rec2, crashed: crashed });
  }
  else if (f2 === 0) { console.log('  BLIND TO  ' + m[0] + '   <-- THIS GATE CANNOT SEE IT'); blind++; }
  /* a crash-only catch is REPORTED AS ITSELF (#510 LOW): by this suite's own principle a
   * mutation that throws is worthless as coverage — the verdict stays "caught" (the crash
   * rationale above holds), but the label no longer lets it wear a physics check's face */
  else if (crashed && realReds === 0) {
    console.log('  caught    ' + m[0].padEnd(64) + 'CRASH only — no check red (coverage untested)');
  }
  else console.log('  caught    ' + m[0].padEnd(64) + f2 + ' checks red');
  if (MUTTIME) console.log('            [MUTTIME] ' + ((Date.now() - _t0) / 1000).toFixed(1) +
    ' s  grp ' + grpTag + '  ' + m[0].slice(0, 50));
});
loadAll();

console.log('\n' + '='.repeat(70));
console.log('  injection self-test: ' + (mineReal.length - blind) + '/' + mineReal.length +
  ' mutations caught' + (blind ? '  ** ' + blind + ' BLIND SPOTS -- GATE FAILS **' : ', no blind spots'));
/* printed BEFORE the tally line, never after: run_all scrapes the LAST token-bearing line. */
var nullFail = NULLS.report();
/* the partition's own arithmetic, printed every run: this part's share + the other parts' =
 * the whole list, with nothing unowned. `mine` is filtered by mut_flags too, so this line is
 * about OWNERSHIP and reads off the unfiltered totals. */
console.log('  partition: ' + ownedTotal + ' of ' + MUT_TOTAL +
  ' mutations owned by a part' + (unowned.length ? '  ** ' + unowned.length +
  ' UNOWNED -- GATE FAILS **' : '') + '; this part owns ' +
  MUTATIONS.filter(function (m) {
    var o = m[m.length - 1];
    return !NULLS.is(m[0]) && o && o.grp && MY[o.grp] === true;
  }).length);
console.log('  ' + RUNNER_NAME + ': ' + pass + ' passed, ' + fail + ' failed  (' +
  rec.length + ' checks)');
console.log('='.repeat(70) + '\n');
process.exit(fail > 0 || blind > 0 || unowned.length > 0 || nullFail > 0 ? 1 : 0);
