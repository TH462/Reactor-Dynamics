/*
 * run_reactivity.js — REACTIVITY-MODEL ANCHOR GATE (PWR).
 *
 *   node test/run_reactivity.js
 *
 * Manuals/09 section 7.5 (the operator's critical-boron table) and the live pwr_startup creep
 * are recomputed from the shipped plant's kinetics. STATIC: nothing is stepped. The kinetics'
 * own sourced anchors are run_pwr2_kinetics. (The retired engine's half went with it.)
 */
'use strict';
var path = require('path');
var fs = require('fs');
function load(p) { require(path.join(__dirname, '..', p)); }
['pwr2_water', 'pwr2_vtable', 'pwr2_geometry', 'pwr2_core', 'pwr2_loop', 'pwr2_kinetics']
  .forEach(function (f) { load('engines/pwr2/' + f + '.js'); });
/* The LIVE checklists — the creep derivation at the bottom reads its inputs out of the
 * authored procedure rather than keeping a second copy of them (#618). */
load('ui/manual_procedures.js');

var RD = globalThis.RD;
var GREEN = '\x1b[32m', RED = '\x1b[31m', DIM = '\x1b[2m', RST = '\x1b[0m', BOLD = '\x1b[1m';
var nPass = 0, nFail = 0;
function ck(desc, ok, obs) {
  if (ok) { nPass++; console.log(GREEN + '  ✓' + RST + ' ' + desc + DIM + '  (' + obs + ')' + RST); }
  else    { nFail++; console.log(RED   + '  ✗' + RST + ' ' + desc + DIM + '  (' + obs + ')' + RST); }
}
function near(a, b, tol) { return Math.abs(a - b) <= tol; }
function F2C(f) { return (f - 32) * 5 / 9; }
function F(c) { return c * 9 / 5 + 32; }
// ---------------------------------------------------------------------------
// The published ECC curve must match the plant.
//
// This is the part that matters most for #260's actual lesson. The reactivity
// numbers were right in the config and WRONG in the prose for weeks, and no gate
// covered prose: run_manual_units checks unit CONVERSIONS, run_campaign checks
// mission BEHAVIOUR, and neither notices a manual table that quotes a critical
// boron the plant does not have. Manuals/09 §7.5 is the operator's ECC reference —
// if it drifts, an operator dilutes to a number the plant does not agree with,
// which is the whole of the #260 event. So parse it and compare every cell.
console.log('\n' + BOLD + 'check:ecc — the published ECC curve vs the plant' + RST);
/* Both tables are found by marker, in any chapter: check:ecc and check:rod-drive (tools/manual_tables.js). */
var MT = require('../tools/manual_tables.js'), eccLines = MT.table('ecc');
/* ⚠ (#618, 2026-09-03)
 *
 * It used to read `COLS = [0, 228, 456, 684, 912]` and compare against `pwr_engine`'s
 * reactivity model. Both halves named the retired plant, which no public build ships
 * (#523) — so `Manuals/09 §7.5` described a 912-step bank, and this gate agreed with it,
 * to 1 ppm, for months. A check can be real, tight AND pointed at the wrong plant; that
 * combination reads exactly like a working gate. The columns are now DERIVED from the
 * shipped bank rather than written down, so the scale cannot drift out from under them
 * again. */
var K2 = globalThis.RD.pwr2.kinetics;
var R2 = K2.RODS, kin2 = K2.createKinetics({ P: 1e-9 });
var ECC_P_MPA = 15.41;                       // NOP — the table declares this; see the marker
var COLS = [0, 0.25, 0.50, 0.75, 1.00].map(function (f) { return Math.round(R2.max_steps * f); });
function eccGroups(steps) {
  return [{ steps: R2.max_steps, max_steps: R2.max_steps, worth: R2.worth_shutdown },
          { steps: steps,        max_steps: R2.max_steps, worth: R2.worth_control }];
}
var rows = [], bad = [], seenMarker = eccLines.length > 0 && eccLines.every(function (l) { return l.player; });
eccLines.forEach(function (l) {
  var line = l.text;
  // | 122 °F (50.0 °C) | 834 | 870 | 982 | 1094 | 1130 |
  var m = line.match(/^\|\s*([\d.]+)\s*°F\s*\([\d.]+\s*°C\)\s*\|([^|]+\|){5}\s*$/);
  if (!m) return;
  var cells = line.split('|').slice(2, 7).map(function (c) { return parseFloat(c.trim()); });
  if (cells.some(isNaN)) return;
  rows.push({ Tf: parseFloat(m[1]), cells: cells });
});
rows.forEach(function (r) {
  COLS.forEach(function (steps, i) {
    var Tc = F2C(r.Tf);
    var live = K2.criticalBoron(kin2, Tc, ECC_P_MPA, eccGroups(steps), 0, Tc);
    if (Math.abs(live - r.cells[i]) > 1.0) {
      bad.push(r.Tf + ' °F / ' + steps + ' steps: table ' + r.cells[i]
               + ' vs plant ' + live.toFixed(1));
    }
  });
});
ck('the ECC table carries its do-not-hand-edit marker', seenMarker,
   seenMarker ? 'present' : 'MISSING — no table under check:ecc in the player\'s manual');
ck('the ECC table was found and has all ten temperature rows', rows.length === 10,
   rows.length + ' rows parsed');
ck('every published critical-boron cell matches the plant within 1 ppm', bad.length === 0,
   bad.length ? bad.slice(0, 3).join(' · ') : (rows.length * COLS.length) + ' cells verified');

// ---------------------------------------------------------------------------------
// THE DERIVATION BEHIND `pwr_startup`'s CREEP STEP (#263 item 2; repointed at the shipped
// plant and the LIVE ladder, #618, 2026-09-03).
//
// The approach to criticality plots 1/CR points on a series of decreasing bursts and then
// creeps onto criticality. The creep is not a swept number — it is
//     (critical position − the plotted bursts) + (the excess you want behind it)
// so if the plant moves and the procedure does not, the derivation is silently wrong.
//
// ⚠ IT WAS PINNED TO A PROCEDURE THAT NO LONGER EXISTED, AND STAYED GREEN. This block read
// `PLOTTED = 306, CREEP = 26` — the retired 138/90/44/22/12 ladder — and computed against
// `RD.PWREngine`, the retired 912-step plant. The live checklist has used 94/63/31/14/9 with
// a 15-step creep for a long time. Both halves were consistently retired, so the arithmetic
// closed and the check passed while certifying a derivation for a startup nobody can run.
// A hard-coded copy of authored content is a SECOND COPY, and the gate cannot tell you when
// the first one moved. So every input below is now READ FROM THE LIVE PROCEDURE — the boron
// from its own dilution command, the bursts from the steps that plot a point, the creep from
// the withdrawal after them. Change the checklist and this re-derives; it cannot go stale
// again without also going red.
//
// STATIC: the kinetics model is read, never stepped.
console.log('\n' + BOLD + 'the derivation behind pwr_startup\'s creep onto criticality' + RST);
(function () {
  var POOL = globalThis.RD.MANUAL_PROCEDURES && globalThis.RD.MANUAL_PROCEDURES.pwr2;
  var proc = POOL && POOL.filter(function (p) { return p.id === 'pwr_startup'; })[0];
  if (!proc) { ck('the live pwr_startup procedure was found', false, 'missing from RD.MANUAL_PROCEDURES.pwr2'); return; }

  var B = null, PLOTTED = 0, CREEP = null, nBursts = 0;
  proc.steps.forEach(function (s) {
    if (s.cmd && s.cmd.action === 'set_auto_setpoint' && s.cmd.channel_id === 'boron_conc' && B === null) B = s.cmd.value;   // step 2's; step 18 starts the climb's dilution
    if (!s.cmd || s.cmd.action !== 'rod_nudge' || s.cmd.steps <= 0) return;
    if ((s.accs || []).some(function (a) { return a.cmd === 'plot_1m_point'; })) { PLOTTED += s.cmd.steps; nBursts++; }
    else if (CREEP === null && PLOTTED > 0) CREEP = s.cmd.steps;      // the first pull after the last plot
  });

  /* ⚠ THIS BLOCK EVALUATED THE PLANT AT A TEMPERATURE NO INITIAL CONDITION OCCUPIES, AND
   * PUBLISHED THE ANSWER AS THE PLANT'S NUMBER (#749, 2026-09-14).
   *
   * It read `K2.HZP` — {975 ppm, 291.67 °C, 15.5 MPa}, the BEAVRS / Watts Bar U1 Cycle 1 HZP
   * physics-test anchor the kinetics model is CALIBRATED against (OSTI 1991715). That is a
   * benchmark, not an operating point. The shipped plant's `hot_zero_power` boots at
   * 547.0 °F (286.11 °C) and 15.41 MPa — **10 °F colder and 0.09 MPa lower** — and dρ/dT here
   * is −20.9 pcm/°C (−11.6 pcm/°F), so the whole approach came out 10 °F hot.
   *
   * SIX PUBLISHED FIGURES CAME FROM THIS LINE, and every one of them reproduces to four
   * significant digits when you evaluate at 291.67 °C / 15.5 MPa (measured, both columns):
   *
   *                        at K2.HZP (what shipped)     at the plant (547 °F / 15.41 MPa)
   *   ρ @ bank 0, 719 ppm       −1257.2  ("−1257")            −1136.2
   *   ρ @ bank 0, 857 ppm       −2772.4  ("−2772")            −2706.6
   *   critical, 719 ppm             223  ("223 steps")            207
   *   critical, 857 ppm             400  ("400 steps")            392
   *   ±750 pcm band             111/311  ("111–310")           88/297
   *   differential, crit..+15      8.06  ("8.1 pcm / 1.24 ¢")   7.764  (1.19 ¢)
   *
   * That is where `Manuals/04`'s and `09 §7.5.1`'s numbers came from, and the walkthrough's
   * "230" with them. It is HR10 in its purest form: the check was real, tight, and pointed at
   * the wrong plant — the same sentence the ECC block above this one already carries about
   * the 912-step bank, made twice in one file. The ECC block gets it right sixty lines up
   * (`ECC_P_MPA`, a per-row temperature); only this block did not.
   *
   * THE FIX IS NOT A NEW CONSTANT. The temperature is taken from the hottest row of the
   * §7.5 table this runner has just verified against the plant to 1 ppm — so it cannot drift
   * without that check reddening first, and there is no second written-down copy of the
   * no-load anchor to go stale (the PROTECTION_DT trap).
   *
   * 207, NOT 208, AND BOTH ARE THIS PLANT. Static at the table's 546.8 °F the crossing is at
   * 207; measured full-stack the plant settles 0.14 °C above its boot T-avg and the crossing
   * is at 208. One control-bank step is 0.66 °F of T-avg here, so a step of spread is the
   * honest resolution of the number, not a disagreement.
   *
   * PROVEN BY INJECTION, both directions, one line. Put `HZP2 = K2.HZP` back and this runner
   * prints, verbatim:
   *
   *   ✗ the approach is evaluated at the PLANT's no-load point ...   (557 °F / 15.5 MPa)
   *   ✓ the plotted 1/CR bursts ... ending SUBCRITICAL               (leaving -88 pcm)
   *   ✓ criticality lies past the last plotted burst, inside the creep (critical at 223)
   *   ✓ the authored creep leaves a small positive excess             (24 pcm above critical)
   *
   * i.e. the anchor reproduces EXACTLY what shipped, including the 223, and the three ladder
   * checks below only pass there. Take the anchor away and they red at 207 / +33 / +148. The
   * composition of the failures changes; the 28/3 tally happens to be the same either way, so
   * read the NAMES, not the count. */
  if (!rows.length) { ck('the §7.5 table was parsed, so the startup block has a temperature', false, 'no rows'); return; }
  var HZP2 = { temp_c: F2C(rows[rows.length - 1].Tf), P_mpa: ECC_P_MPA, srcTf: rows[rows.length - 1].Tf };
  function groups(st) {
    return [{ steps: R2.max_steps, max_steps: R2.max_steps, worth: R2.worth_shutdown },
            { steps: st,           max_steps: R2.max_steps, worth: R2.worth_control }];
  }
  function rhoAt(st) { return K2.reactivity(kin2, HZP2.temp_c, HZP2.temp_c, B, groups(st), HZP2.P_mpa) * 1e5; }
  /* BOTH CLAUSES COMPARE AGAINST THE ANCHOR, not against themselves. The first draft of this
   * check asserted `HZP2.P_mpa === ECC_P_MPA`, which is how the line two above ASSIGNS it — a
   * tautology that could never fail, the `!range(x).max` shape. Proven by injection: restore
   * `var HZP2 = K2.HZP` and both clauses go red. */
  ck('the approach is evaluated at the PLANT\'s no-load point, not the BEAVRS benchmark anchor (#749)',
     Math.abs(HZP2.temp_c - K2.HZP.temp_c) > 1 && Math.abs(HZP2.P_mpa - K2.HZP.P_mpa) > 0.01,
     HZP2.srcTf + ' °F (' + HZP2.temp_c.toFixed(2) + ' °C) / ' + HZP2.P_mpa + ' MPa, from the §7.5 table\'s '
       + 'hottest verified row — the anchor is ' + K2.HZP.temp_c + ' °C');
  var crit = null;
  for (var s = 0; s <= R2.max_steps && crit == null; s++) if (rhoAt(s) >= 0) crit = s;

  ck('the live procedure still sets the 920 ppm estimated critical concentration (#870; was 719)',
     B === 920, B + ' ppm, read from the checklist\'s own boron command');
  /* ⚠ THESE THREE CHECKS WERE THE #749 TRACKED RED, AND #750 IS WHAT CLEARED THEM. They had
   * been green only because the block above evaluated the plant 10 °F hot; at the plant's own
   * no-load point the pre-#750 ladder was not what it was designed to be:
   *
   *   burst 4 lands at 202   ρ  −36.0   subcritical
   *   burst 5 lands at 211   ρ  +33.3   SUPERCRITICAL — and it plotted a 1/M point there
   *   creep  lands at 226    ρ +148.2 above critical, against this block's own `< 60` bound
   *
   * Criticality is at 207-208, INSIDE burst 5, so the last plotted point was taken on a
   * supercritical core — the one thing the comment below says the ladder exists to avoid.
   *
   * THE FIX IS A REMOVAL, NOT A RE-BAND *(OWNER RULING, 2026-09-14, #750: "I think there's one
   * too many 1/m plot steps. If we remove one it doesn't change the indicated criticality rod
   * step and it will let us slowly approach criticality for a lower point which will help reduce
   * overshoot.")*. Burst 5 is gone. The ladder is 94/63/31/14, the last point is plotted at 202
   * (ρ −35 static, −37.6 measured full stack, seed 42) and the creep is 11 steps to 213, +46 pcm.
   *
   * FOUR, NOT FIVE, AND THE COUNT IS PART OF THE CLAIM. `nBursts` pins the ladder's SHAPE: a
   * ladder that grew a sixth point again would satisfy "decreasing, ending subcritical" on any
   * ladder short enough, and this check is the only thing that would notice. It moves when the
   * authored ladder moves, and only then. */
  ck('the plotted 1/CR bursts are four and decreasing, ending SUBCRITICAL',
     nBursts === 4 && rhoAt(PLOTTED) < 0,
     nBursts + ' bursts summing ' + PLOTTED + ' steps, leaving ' + rhoAt(PLOTTED).toFixed(0) + ' pcm');
  // THE SAFETY HALF: going critical on a plotted burst would mean the player takes a 1/CR
  // point on a supercritical core, which is the one thing the whole ladder exists to avoid.
  ck('criticality lies past the last plotted burst, inside the creep',
     crit > PLOTTED && crit <= PLOTTED + CREEP,
     'critical at ' + crit + '; bursts end at ' + PLOTTED + ', creep of ' + CREEP + ' reaches ' + (PLOTTED + CREEP));
  var dw = (rhoAt(crit + 15) - rhoAt(crit)) / 15;
  // ±0.05 (0.6 %) — a deterministic static computation with no noise in it. Kept tight for the
  // reason the retired version recorded: at ±0.15 a 3.2 % rod-worth retune slid straight through.
  // 7.76, NOT 8.06 (#749): the rod worths did not move — the temperature this block reads did.
  // 8.06 was the same window measured 10 °F hot at the BEAVRS anchor; see the note above.
  // 5.81, NOT 7.76 (#870): the worths did not move; the startup boron (719 -> 920 ppm) moved the critical position 207 -> 492.
  ck('differential bank worth through the critical band is 5.81 pcm/step', near(dw, 5.81, 0.05),
     dw.toFixed(2) + ' pcm/step (' + (dw / (K2.DELAYED.beta * 1e5 / 100)).toFixed(2) + ' ¢)');
  // AND THE CONTENT MUST SAY THE SAME NUMBER. This is the check that would have caught #618's
  // headline defect: four documents quoted this worth at three different values (6.5 / 8 / 9
  // pcm) and nothing compared any of them to the plant.
  //
  // ⚠ IT READ THE CHECKLIST'S `cautions` UNTIL 2026-09-14 (#755 item 2), AND THAT SUBJECT NO
  // LONGER EXISTS: the owner's authored walkthrough source carries no caution block, so every
  // pwr2 leg's `cautions` array was removed and this check's `quoted` went null. It is RE-POINTED,
  // not deleted — deleting it would retire #618's target the first time the content moved, which
  // is exactly the failure it exists to catch. Manuals/09 §"Control bank max steps" is the
  // durable home for the figure (Manuals/04 and Manuals/12 quote it too, and `run_manual_units`
  // already walks that chapter), so the plant-vs-content comparison survives the caution's
  // removal and now guards the document a future agent is most likely to edit from recall.
  var quoted = null;
  var rd = MT.table('rod-drive').map(function (l) { return l.text; }), drive = rd.join('\n');
  var mch = /critical band it is \*{0,2}([\d.]+) pcm\/step/.exec(drive);
  if (mch) quoted = parseFloat(mch[1]);
  /* The other rows of the same table: the bank length and the two worths against the plant, the rest present. */
  var gone = [
    ['bank length', new RegExp('^\\| Control bank max steps \\| \\*\\*' + K2.RODS.max_steps + '\\*\\*', 'm')],
    ['speeds', /^\| Speed slow \/ normal \/ fast/m],
    ['scram time, control', /^\| Scram insertion time \(control\)/m],
    ['scram time, shutdown', /^\| Scram insertion time \(shutdown\)/m],
    ['insertion limit', /^\| Insertion limit/m],
    ['control worth', new RegExp('^\\| Control worth[^|]*\\| \\*\\*' + Math.round(K2.RODS.worth_control * 1e5) + ' pcm', 'm')],
    ['shutdown worth', new RegExp('^\\| Shutdown worth[^|]*\\| \\*\\*' + Math.round(K2.RODS.worth_shutdown * 1e5) + ' pcm', 'm')]
  ].filter(function (r) { return !r[1].test(drive); }).map(function (r) { return r[0]; });
  ck('the manual tables quote the critical-band worth the plant actually has',
     quoted !== null && Math.abs(quoted - dw) <= 0.1 && !gone.length,
     (gone.length ? 'ROWS LOST OR WRONG: ' + gone.join(', ') + '; ' : '') + 'the manual says ' + quoted + ' pcm/step, plant is ' + dw.toFixed(2));
  // The creep must land PAST critical but not far past: all the excess it leaves has to come
  // back out by hand, because below the point of adding heat there is no temperature feedback.
  var excess = rhoAt(PLOTTED + CREEP) - rhoAt(crit);
  ck('the authored creep leaves a small positive excess for a controlled rise',
     excess > 0 && excess < 60, excess.toFixed(0) + ' pcm above critical');
})();

console.log('\n' + BOLD + '──────────────────────────────────────────' + RST);
console.log(BOLD + (nFail ? RED : GREEN) + nPass + ' checks passed / ' + nFail + ' failed' + RST + '\n');
process.exit(nFail ? 1 : 0);
