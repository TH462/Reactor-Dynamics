/* Plant Display control-bar labels per profile/view.
 * Source of truth for manual procedure ↔ on-screen control audit.
 *
 * PWR IS NOT MIRRORED HERE ANY MORE (#224). Its `primary`/`secondary` lists used to be a
 * hand copy of `ui/app.js` PD[].controls, and by 2026-07-31 they were a copy of a display
 * that no longer exists: the PWR plant display is the learning BOARD, with no view bar, and
 * app.js resolves a control through `RD.PwrBoard.revealControl`. Nine labels the authored
 * procedures use — `RCP ON/OFF` (renamed from `RCP Run/Stop` at #670's operator pass: the
 * board engraves ON and OFF and prints "Run/Stop" nowhere), `Dump SP`, `Pressure SP`,
 * `Accumulator valve`,
 * `Trip Blocks`, `Boron control`, `1/M Plot`, `Turbine — Connect Grid`, `Rod AUTO` — were
 * absent from the copy while being perfectly reachable on the board, so the copy could only
 * ever produce false failures. `pwrLabels()` reads the board's own `CONTROL_LABEL_MAP`
 * instead, which is the authority `revealControl` resolves against and the one
 * `run_campaign` already validates campaign beat highlights against. One source, three
 * consumers.
 *
 * `view` is therefore decorative for PWR — recorded as `'board'`. `verify_manual_follow`
 * already ignored it on this plant, and the `&view=` URL parameter it used to navigate with
 * is read by nothing in `ui/app.js`. RBMK and BWR still have real view bars and are still
 * listed below; those are on hold and their procedures have not moved.
 */
'use strict';

var _pwrLabels = null;
function pwrLabels() {
  if (_pwrLabels) return _pwrLabels;
  var path = require('path');
  var ROOT = path.join(__dirname, '..');
  // Board scripts attach to window.RD; in Node the two are the same object. Same
  // preamble run_campaign.js uses to reach this vocabulary.
  if (!global.window) global.window = global;
  ['ui/diagram/board/pwr_board_data.js', 'ui/diagram/board/pwr_board_inspect.js',
   'ui/manual_md.js', 'ui/diagram/board/pwr_board_wiring.js'].forEach(function (p) {
    require(path.join(ROOT, p));
  });
  _pwrLabels = globalThis.RD.PwrBoardDriver.controlLabels();
  return _pwrLabels;
}

var VIEW_CONTROLS = {
  pwr: {
    // Derived — see pwrLabels(). Kept as getters so requiring this file stays cheap for
    // consumers that only want STEP_UI.
    get primary() { return pwrLabels(); },
    get secondary() { return pwrLabels(); },
    get board() { return pwrLabels(); },
    scram: 'SCRAM',
  },
  pwr2: {
    // The SHIPPED plant (#523) drives the same learning board as pwr — one vocabulary,
    // the board's own CONTROL_LABEL_MAP, exactly as the header describes for pwr.
    get primary() { return pwrLabels(); },
    get secondary() { return pwrLabels(); },
    get board() { return pwrLabels(); },
    scram: 'SCRAM',
  },
  rbmk_pre: {
    primary: ['Control Bank', 'Rod Speed', 'Shutdown Bank', 'MCP / Channel Flow', 'Emergency Core Cooling (ECCS)', 'EPS'],
    secondary: ['Feedwater', 'Turbine Load', 'Steam Dump'],
    scram: 'AZ-5',
  },
  rbmk_post: {
    primary: ['Control Bank', 'Rod Speed', 'Shutdown Bank', 'MCP / Channel Flow', 'Emergency Core Cooling (ECCS)', 'EPS'],
    secondary: ['Feedwater', 'Turbine Load', 'Steam Dump'],
    scram: 'AZ-5',
  },
  bwr: {
    primary: ['Control Bank', 'Rod Speed', 'Shutdown Bank', 'Recirc Drive'],
    secondary: ['RCIC', 'Isolation Condenser (IC)', 'HPCI', 'ADS', 'LPCI', 'Core Spray (LPCS)', 'Manual SRV',
      'Standby Liquid Control (SLC)', 'Steam Dump', 'Turbine Load', 'Feedwater'],
    scram: 'SCRAM',
  },
};

/* Per-step: which view hosts the control group (scram = status-bar button, not pdCtlRow;
 * `board` = the PWR learning board, which has no view bar — see the header).
 *
 * THIS TABLE IS THE COVERAGE LIST FOR TWO GATES, not just a lookup, and that is why it
 * going stale mattered (#224). `verify_manual_follow.js` iterates THIS, not the procedure
 * steps — so a step with no entry here is not merely unmapped, it is **unverified**, and
 * nothing said so. When `pwr_heatup` and `pwr_startup` were re-authored (#197 1/M rebuild,
 * #202 Mode 3 → Mode 1, #206 heatup repairs) the table did not move with them: measured
 * 2026-07-31, it covered **17 of the 45 controlled PWR steps**, with `pwr_heatup` at zero,
 * and the browser gate reported a confident PASS over that slice.
 *
 * Filled below. Every one of the 45 was checked against the board vocabulary first, and
 * **all 45 resolve** — there was never a step pointing at a control the player cannot
 * reach. The 32 audit lines were the map's absence, not the plant's.
 *
 * Two entries were also positively WRONG, both from steps being inserted above them:
 * `pwr_startup` i:3 said `Control Bank` where the pill reads `1/M Plot`, and i:7 said
 * `SR detector` where it reads `Control Bank`. Corrected in place.
 *
 * MAINTENANCE: add an entry when you add a controlled step. `run_manual_controls.js`
 * fails until you do — it is in `run_all` as of #224, which is what stops this table
 * rotting a second time. */
var STEP_UI = {
  /* THE pwr2 POOL (#244/#254/#526, 2026-08-31) — profile-PREFIXED keys, because the two
   * pools share procedure ids with different steps. `run_manual_controls` resolves
   * `<prof>:<id>` first, and a profile listed in OWN_POOL_PROFILES never falls back to
   * another pool's rows — a coincidental pill match is not coverage. Rows generated from
   * the pool and then each control verified against the board vocabulary by the gate's own
   * check 3 (the value here is the vocabulary resolution + drift detection, as for pwr).
   * verify_manual_follow still walks the pwr profile only — these rows are the STATIC
   * gate's coverage, not the browser gate's. */
  'pwr2:pwr_heatup': [
    /* #823 (2026-11-02): steps 1 and 2 folded into one (the cold-state checks became rows of the pump
     * start), so every row below moved down by one: RCP ON/OFF is i:0 now. The i: numbers quoted in the
     * dated notes below are the 17-step layout. */
    { i: 0, view: 'board', control: 'RCP ON/OFF' },
    { i: 1, view: 'board', control: 'Shutdown Bank' },
    { i: 2, view: 'board', control: 'Turbine Load' },
    /* i:4 RENAMED IN PLACE (#808, 2026-09-27): Mode 3 now runs on aux feed, so the step presses
     * AUX FEED WATER AUTO and its pill reads AFW. Nothing shifts. */
    { i: 3, view: 'board', control: 'AFW' },
    /* i:5 (Dump SP) DELETED, not renumbered (#608 item 1, 2026-09-02): that step became an
     * observation — it commanded the setpoint the Mode 5 initial condition already boots at, and
     * the setpoint is inert in this mode anyway. An obs step carries no `control`, so it owns no
     * row here. The step keeps its ARRAY position, so i:6/i:7/i:9 below are unchanged: this map
     * has been broken three times by INSERTING a step and re-deriving instead of renumbering
     * (run_all.js records the six-mismatch cascade), and a deletion is the safe direction only if
     * you resist the urge to close the gap. */
    /* THE LETDOWN TRANSFER INSERTED AT i:6 (#624 items 14/25, 2026-09-04) — and the three rows
     * below MOVED WITH THEIR STEPS rather than being re-derived: 6->7, 7->8, 9->11. The ride
     * step is followed by a new letdown-transfer CONFIRMATION which carries no `control`, so it
     * owns no row here and only shifts what comes after it. */
    /* AND "PLACE PRESSURE CONTROL IN SERVICE" INSERTED AT i:7 (#624 / #619 item 14, hours
     * later the same day) — the three rows below MOVED AGAIN, 7->8, 8->9, 11->12, by shifting
     * the numbers rather than re-reading the array. The step carries
     * `control: 'Pressurizer Heaters (PZR)'`; its second card (PZR SPRAY) is a `cmd`-kind accs
     * entry, and a step owns exactly one row here, so the spray is covered by `hl` and the board
     * vocabulary, not by a row of its own. */
    /* AND "PRESS AUTO ON THE STEAM DUMP CARD" INSERTED AT i:12 (#629, 2026-09-05) — the ONE row
     * below it moved 12->13 by shifting the number, not by re-reading the array. Fourth insertion
     * into this table and the fourth time the cascade looked like independent errors: the gate
     * reported *pill "Steam Dump" != STEP_UI "Pressure SP"* at step 13 plus one unmapped tail
     * step at 14, which is the INSERTION signature run_all.js's note describes. RENUMBER, DO NOT
     * RE-DERIVE. */
    { i: 5, view: 'board', control: 'Letdown Orifices (CVCS)' },
    /* i:7 and i:8 RENAMED IN PLACE, not inserted or deleted (#755 item 11, 2026-09-15). The one
     * "place pressure control in service" step became two — i:7 presses SPRAY, i:8 presses
     * HEATER — and the SET PZR PRESSURE dial step is retired, so 'Pressure SP' leaves i:8 while
     * the step COUNT is unchanged and every row below stays where it is. This is the one edit
     * shape the four cascade notes above do NOT warn about: nothing shifts, so do not renumber.
     * The gate names both halves if you get it wrong ("pill X != STEP_UI Y" on 7 and 8). */
    { i: 6, view: 'board', control: 'Pressurizer Spray (PZR)' },
    { i: 7, view: 'board', control: 'Pressurizer Heaters (PZR)' },
    { i: 8, view: 'board', control: 'Accumulator valve' },
    { i: 11, view: 'board', control: 'Steam Dump' },
    { i: 12, view: 'board', control: 'Pressure SP' },
  ],
  /* #750 (2026-09-14) DELETED the 2.0e4 1/M plot step, which sat at i:8, so every row below it
   * shifts UP by one and its own row goes with it — the second time this map has shrunk (see the
   * #698 note below). Moved one at a time, not re-derived, for the reason those notes give. */
  'pwr2:pwr_startup': [
    { i: 1, view: 'board', control: 'Boron control' },
    { i: 2, view: 'board', control: 'AFW' },   // renamed in place (#808): the aux feed check
    { i: 3, view: 'board', control: '1/M Plot' },
    { i: 4, view: 'board', control: 'Control Bank' },
    { i: 5, view: 'board', control: 'Control Bank' },
    { i: 6, view: 'board', control: 'Control Bank' },
    { i: 7, view: 'board', control: 'Control Bank' },
    /* 2026-09-27-develop-a: i:8 is the new SR block at P-6 (owner ruling 2026-09-26 "B"); old 10 and 11 merged
     * into 12 and the level-off became 11, so the count and every other row stay. */
    { i: 8, view: 'board', control: 'Trip Blocks' },
    { i: 9, view: 'board', control: 'Control Bank' },
    /* 2026-09-23: old step 9 split into 9 + 10 and old step 11 (no `control`) folded away, so
     * i:10 is now a real Control Bank step (the old i:9, power 0.5 %) and i:11 onward keep
     * their indices. Added one row, moved none. */
    { i: 10, view: 'board', control: 'Control Bank' },
    { i: 11, view: 'board', control: 'Control Bank' },
    /* #808 (2026-09-27) INSERTED the feed transfer at i:12, so the four rows below it MOVED by one
     * (12->13, 13->14, 14->15, 15->16) -- moved, not re-derived, per the notes above. */
    { i: 12, view: 'board', control: 'Feed Pumps' },
    { i: 13, view: 'board', control: 'Control Bank' },
    { i: 14, view: 'board', control: 'Turbine Load' },
    /* TWO block steps since #601, taken in P-10's own order: the intermediate-range trip (which
     * also clears the C-1 rod stop) then the power-range low setting. Both land on the same
     * panel; they are separate rows because they are separate operator actions. */
    { i: 15, view: 'board', control: 'Trip Blocks' },
    { i: 16, view: 'board', control: 'Trip Blocks' },
  ],
  /* #619 item 27 (2026-09-04) inserted the boron SAMPLE step at i:2, so every row below it
   * shifted by one. Written out rather than re-derived: the indices are positional and this map
   * has been broken three times by renumbering it wholesale instead of moving the rows that
   * actually moved. The gate caught the shift immediately — both symptoms, a pill/row mismatch
   * at the insertion point and an UNVERIFIED tail step, are what an off-by-one looks like here. */
  /* #664 (2026-09-08) inserted the "turbine on line" step at i:1, so every row below it shifted
   * by one again. Moved, not re-derived, for the reason the note above gives. */
  /* #698 (2026-09-11) DELETED the boron SAMPLE step that #619 item 27 had inserted at i:3, so
   * every row below it shifts back UP by one — the first time this map has shrunk rather than
   * grown. Its own row goes with it. Moved one at a time, not re-derived, for the reason the
   * two notes above give. */
  'pwr2:pwr_raise_power': [
    { i: 1, view: 'board', control: 'Turbine Load' },    // latch + load after a turbine trip (#664)
    { i: 2, view: 'board', control: 'Boron control' },
    { i: 3, view: 'board', control: 'Control Bank' },
    { i: 4, view: 'board', control: 'Control Bank' },
    { i: 5, view: 'board', control: 'Control Bank' },
    { i: 6, view: 'board', control: 'Control Bank' },
    { i: 7, view: 'board', control: 'Control Bank' },
    { i: 8, view: 'board', control: 'Control Bank' },    // the verify step: the settled temperature (#931; was boron-bounded, #683)
    /* i:9 (the rod give-back) and i:10 (the first boron dose) LEFT 2026-09-26 with raise-power
     * steps 10-12 (owner directive: xenon is a different walkthrough). Nothing above them shifts. */
  ],
  'pwr2:pwr_hold_power': [
    { i: 0, view: 'board', control: 'Boron control' },
    { i: 2, view: 'board', control: 'Boron control' },
    { i: 3, view: 'board', control: 'Control Bank' },
    { i: 4, view: 'board', control: 'Boron control' },
    { i: 5, view: 'board', control: 'Boron control' },
  ],
  /* #736 — the 75 MWe stage is TWO steps now (lower load, then trim rods), so every later
   * index shifted by one. This table is `verify_manual_follow`'s COVERAGE LIST and it iterates
   * the table, not the pool: an entry left behind does not merely go stale, it silently moves
   * the gate's attention onto a step it was never written for. */
  /* #825 (2026-11-03): the rod trim is 2b of the load-drop step again (owner: "is step 3 redundant"), so its row went and
   * the three below it were RENUMBERED by hand, -1 each: 3->2, 4->3, 5->4. */
  'pwr2:pwr_lower_power': [
    { i: 0, view: 'board', control: 'Boron control' },
    { i: 1, view: 'board', control: 'Turbine Load' },
    { i: 2, view: 'board', control: 'Turbine Load' },
    { i: 3, view: 'board', control: 'Turbine Load' },
    { i: 4, view: 'board', control: 'Turbine Load' },
  ],
  'pwr2:pwr_shutdown': [
    { i: 0, view: 'board', control: 'Turbine Load' },
    { i: 1, view: 'board', control: 'SCRAM' },
  ],
  'pwr2:pwr_cooldown': [
    { i: 0, view: 'board', control: 'Boron control' },
    { i: 1, view: 'board', control: 'Pressure SP' },
    { i: 2, view: 'board', control: 'Trip Blocks' },
    { i: 3, view: 'board', control: 'Dump SP' },
    { i: 4, view: 'board', control: 'Pressure SP' },
    /* THE HEATER-OFF AND THE SPRAY ARE ONE STEP AGAIN (owner ruling 2026-09-13) — the
     * pressure-control handover, merged as one mechanical beat. Its `control` is the HEATER card
     * (the first action); the spray is covered by `hl` and the board vocabulary, because a step
     * owns exactly one row here.
     * ⚠ THE ROW BELOW IT WAS DELETED AND THE REST RENUMBERED BY HAND, -1 each: 7->6, 9->8,
     * 10->9, 11->10, 12->11. RENUMBER, DO NOT RE-DERIVE — this table has been broken five times
     * by re-reading the array after a change, and the signature is always the same, a "pill X !=
     * STEP_UI Y" cascade plus one unmapped tail step. A DELETION is the safe direction only if
     * you resist closing the gap by re-deriving; the numbers below were shifted, not rebuilt.
     * The gap at what is now i:7 is the observation step and it is still a gap. ⚠ NOT because that
     * step has no `control` — it carries `'(observe)'`, which is TRUTHY. `run_manual_controls`
     * skips it on the `/^\(observe/` test in the forward loop, while its REVERSE check keys on
     * `!!st.control`. So a row that lands on i:7 by an off-by-one is invisible to that gate:
     * measured, moving the i:8 row to i:7 reds exactly one check (coverage 147/148) and never
     * names the misdirected row. Renumbering by hand is what keeps this honest. */
    { i: 5, view: 'board', control: 'Pressurizer Heaters (PZR)' },
    { i: 6, view: 'board', control: 'Accumulator valve' },
    { i: 8, view: 'board', control: 'Residual Heat Removal (RHR)' },
    { i: 9, view: 'board', control: 'RCP ON/OFF' },
    { i: 10, view: 'board', control: 'Residual Heat Removal (RHR)' },
    /* the spray-off moved OUT of step 11 and became its own step at the END of the cooldown
     * (#729): shutting it beside the RCPs repressurized the plant on the pressurizer shell's
     * stored heat and cost the leg its RHR. It is still the last step; its index came down by
     * one with everything else when the handover merged, 12 -> 11. */
    { i: 11, view: 'board', control: 'Pressurizer Spray (PZR)' },
    /* step 16 APPENDED at i:15 (2026-09-25, owner ruling "Both A and B", option B): the closing
     * lineup — shutdown bank in, steam dump CLOSED, DUMP SETPOINT 1020 psi. Appended, so no row
     * above moved. Its `control` is the first action's card. */
    { i: 15, view: 'board', control: 'Shutdown Bank' },
  ],
  /* THE TMI-2 INCIDENT WALKTHROUGH (#670 Phase 2). Its own block, appended — the six cycle
   * legs above are untouched, because this table is POSITIONAL and the four historical
   * breakages were all somebody re-deriving instead of leaving existing rows alone. Seven of
   * its TWENTY steps carry a `control`; the rest are narration and verification and own no row.
   * ROWS MOVED +4 (#693, 2026-09-11): step 2 -- the lump that injected four failures in one
   * broadcast -- became FIVE narrated steps, so every index from 1 upward shifted by four. The
   * rows were MOVED, not re-derived, and none of the five new steps carries a `control`.
   * ROWS MOVED AGAIN (#670 redesign, OWNER RULING 2026-10-14): twenty steps became TWELVE (old
   * 1-3 -> 1, 4/7/8/16/17 folded or cut, 12+13 -> 7), so the seven control rows moved to 4,5,7-11.
   * Moved, not re-derived: the same seven controls in the same order. */
  'pwr2:pwr_tmi2_incident': [
    { i: 4,  view: 'board', control: 'Trip Blocks' },        // 04:03:50 — bypass the SI signal
    { i: 5,  view: 'board', control: 'ECCS' },               // 04:05:07 — throttle injection
    { i: 7,  view: 'board', control: 'AFW' },                // 04:08:37 — the found block valves
    { i: 8,  view: 'board', control: 'RCP ON/OFF' },         // 05:13:37 — secure the pumps
    { i: 9,  view: 'board', control: 'PORV Block Valve' },   // 06:18:37 — the first correct move
    { i: 10, view: 'board', control: 'ECCS' },               // 07:20:37 — injection restored
    { i: 11, view: 'board', control: 'RCP ON/OFF' },         // 19:50:37 — the epilogue restart
  ],
  /* THE SECOND TMI-2 LEG (OWNER, 2026-11-12), the chain to core damage. Its own block, appended.
   * Four of its eleven steps carry a `control`; the rest are watch beats and own no row. */
  'pwr2:pwr_tmi2_meltdown': [
    { i: 4, view: 'board', control: 'ECCS' },         // 04:05:07 — injection stopped
    { i: 6, view: 'board', control: 'AFW' },          // 04:08:37 — the found block valves
    { i: 7, view: 'board', control: 'Steam Dump' },   // AUTO after the trip = pressure mode
    { i: 9, view: 'board', control: 'RCP ON/OFF' },   // 05:41:37 — the pumps secured
    { i: 11, view: 'board', control: 'PORV Block Valve' },   // 06:18:37 — the recovery
    { i: 12, view: 'board', control: 'ECCS' },               // 07:20:37 — injection restored
  ],
  pwr_startup: [
    { i: 2,  view: 'board', control: 'Feed Pumps' },
    { i: 3,  view: 'board', control: '1/M Plot' },
    { i: 4,  view: 'board', control: 'Control Bank' },
    { i: 5,  view: 'board', control: 'Control Bank' },
    { i: 6,  view: 'board', control: 'Control Bank' },
    { i: 7,  view: 'board', control: 'Control Bank' },
    { i: 8,  view: 'board', control: 'Control Bank' },
    { i: 9,  view: 'board', control: 'SR detector' },
    { i: 10, view: 'board', control: 'Control Bank' },
    { i: 11, view: 'board', control: 'Control Bank' },
    { i: 12, view: 'board', control: 'Control Bank' },
    { i: 13, view: 'board', control: 'Trip Blocks' },
    { i: 14, view: 'board', control: 'Trip Blocks' },
    { i: 15, view: 'board', control: 'Turbine — Connect Grid' },
    { i: 16, view: 'board', control: 'Turbine Load' },
  ],
  // PWR-N01 pump-heat heatup (#255) — six controlled steps, then a long observe ride.
  // i:2 is the shutdown-bank withdrawal, inserted 2026-08-12 when the Mode 5 preset
  // started shipping with the bank INSERTED (#468) — and it shifted every entry below it
  // by one, which is the third time this table has been broken that exact way (see the
  // `pwr_startup` i:3 / i:7 cases in the header). The gate caught it as six consecutive
  // "pill X != STEP_UI Y" mismatches plus one unmapped tail step; a cascade shaped like
  // that is an INSERTION, not six independent errors. Renumber, do not re-derive.
  pwr_heatup: [
    { i: 1,  view: 'board', control: 'RCP ON/OFF' },
    { i: 2,  view: 'board', control: 'Shutdown Bank' },
    { i: 3,  view: 'board', control: 'Turbine Load' },
    { i: 4,  view: 'board', control: 'Feed Pumps' },
    { i: 5,  view: 'board', control: 'Dump SP' },
    { i: 6,  view: 'board', control: 'Pressure SP' },
    { i: 7,  view: 'board', control: 'Accumulator valve' },
  ],
  // PWR-N15 controlled cooldown (#310) — fourteen controlled steps. The four cooling
  // legs are RAMP steps, but a ramp is still one control on the board: the player is
  // walking the Dump SP box down, so the pill (and the browser gate's reachability
  // check) is the same as for a stepped setpoint.
  pwr_cooldown: [
    { i: 1,  view: 'board', control: 'Boron control' },
    { i: 2,  view: 'board', control: 'Pressure SP' },
    { i: 3,  view: 'board', control: 'Trip Blocks' },
    { i: 4,  view: 'board', control: 'Trip Blocks' },
    { i: 5,  view: 'board', control: 'HPI/LPI' },
    { i: 6,  view: 'board', control: 'Dump SP' },
    { i: 7,  view: 'board', control: 'Dump SP' },
    { i: 8,  view: 'board', control: 'Accumulator valve' },
    { i: 9,  view: 'board', control: 'Dump SP' },
    { i: 10, view: 'board', control: 'Dump SP' },
    { i: 11, view: 'board', control: 'Residual Heat Removal (RHR)' },
    { i: 12, view: 'board', control: 'Residual Heat Removal (RHR)' },
    { i: 13, view: 'board', control: 'RCP ON/OFF' },
    { i: 14, view: 'board', control: 'Residual Heat Removal (RHR)' },
  ],
  pwr_raise_power: [{ i: 0, view: 'primary', control: 'Rod Speed' }, { i: 1, view: 'secondary', control: 'Turbine Load' }],
  pwr_lower_power: [{ i: 0, view: 'secondary', control: 'Turbine Load' }, { i: 1, view: 'primary', control: 'Rod Speed' }],
  pwr_pressure_control: [{ i: 1, view: 'primary', control: 'Pressurizer Spray (PZR)' }],
  pwr_sg_level: [{ i: 1, view: 'secondary', control: 'Feed Pump' }],
  pwr_shutdown: [{ i: 0, view: 'secondary', control: 'Turbine Load' }, { i: 1, view: 'scram', control: 'SCRAM' }],
  pwr_loss_of_feedwater: [{ i: 1, view: 'scram', control: 'SCRAM' }, { i: 2, view: 'secondary', control: 'Turbine Load' }, { i: 3, view: 'secondary', control: 'AFW' }],
  pwr_rcp_trip: [{ i: 1, view: 'scram', control: 'SCRAM' }],
  pwr_stuck_porv: [{ i: 2, view: 'primary', control: 'PORV Block Valve' }],
  // PWR-T06 post-trip (#319). Steps 1 and 2 are the SAME control in its two states —
  // the dual SCRAM / PRESS-TO-RESET button (#75). Step 2 is the first authored content
  // anywhere to name `reset_rps`, which has been board-reachable and taught by nothing.
  // PWR-E23 seal leak (#319 item 3). Four of its five controlled steps are CVCS or
  // pressurizer readouts — this procedure is diagnosis, not manipulation: the only command
  // that changes the plant is putting CVCS in AUTO.
  // PWR-E06 SGTR (#319 item 2, authored after #322 was ruled). Step 1 is a parenthesised
  // observe label and is exempt, same as pwr_rcp_trip step 1.
  // PWR-E03 turbine trip (#319 item 1). Step 1 is a parenthesised observe label, exempt.
  // PWR-E17 rod withdrawal (#319 item 5). Step 1 is a parenthesised observe label, exempt.
  // Step 2 is the FAILED insertion attempt — a real control the player must reach, even
  // though the plant will refuse it.
  // PWR-E13 ATWS (#319 item 4). `stack_only` — the emergency boration runs through an M4-only
  // command, so run_procedures_stack owns the replay. Step 1 is a parenthesised observe label.
  pwr_atws: [{ i: 1, view: 'board', control: 'Main Breaker' },
             { i: 2, view: 'scram', control: 'SCRAM' },
             { i: 3, view: 'board', control: 'Boron control' },
             { i: 4, view: 'board', control: 'AFW' }],
  pwr_rod_withdrawal: [{ i: 1, view: 'board', control: 'Control Bank' },
                       { i: 2, view: 'scram', control: 'SCRAM' },
                       { i: 3, view: 'board', control: 'Control Bank' }],
  pwr_turbine_trip: [{ i: 1, view: 'scram', control: 'SCRAM' },
                     { i: 2, view: 'board', control: 'Steam Dump' },
                     { i: 3, view: 'board', control: 'SG Level' }],
  // i: 5 is the SI-termination step added at #348 — the walk-down at i: 6 does nothing
  // with injection still in, so the two are one action in two halves.
  pwr_sgtr: [{ i: 1, view: 'scram', control: 'SCRAM' },
             { i: 2, view: 'board', control: 'AFW' },
             { i: 3, view: 'board', control: 'HPI/LPI' },
             { i: 4, view: 'board', control: 'Plant Pressure' },
             { i: 5, view: 'board', control: 'HPI/LPI' },
             { i: 6, view: 'board', control: 'Pressure SP' }],
  pwr_seal_leak: [{ i: 0, view: 'board', control: 'CVCS Inventory Control' },
                  { i: 1, view: 'board', control: 'CVCS Inventory Control' },
                  { i: 2, view: 'board', control: 'Pressurizer Heaters (PZR)' },
                  { i: 3, view: 'board', control: 'Plant Pressure' },
                  { i: 4, view: 'board', control: 'CVCS Inventory Control' }],
  pwr_post_trip: [{ i: 0, view: 'scram',  control: 'SCRAM' },
                  { i: 1, view: 'scram',  control: 'SCRAM' },
                  { i: 2, view: 'board',  control: 'Main Breaker' },
                  { i: 3, view: 'board',  control: 'AFW' },
                  { i: 4, view: 'board',  control: 'Plant Pressure' }],
  rbmk_startup: [{ i: 1, view: 'primary', control: 'Control Bank' }],
  rbmk_raise_power: [{ i: 0, view: 'primary', control: 'MCP / Channel Flow' }],
  rbmk_shutdown: [{ i: 0, view: 'scram', control: 'AZ-5' }],
  rbmk_mcp_trip: [{ i: 1, view: 'scram', control: 'AZ-5' }],
  bwr_startup: [{ i: 1, view: 'primary', control: 'Control Bank' }],
  bwr_raise_power: [{ i: 0, view: 'primary', control: 'Recirc Drive' }],
  bwr_shutdown: [{ i: 0, view: 'scram', control: 'SCRAM' }],
  bwr_sbo_rcic: [{ i: 1, view: 'scram', control: 'SCRAM' }, { i: 2, view: 'secondary', control: 'RCIC' }],
};

function controlOnView(prof, view, control) {
  var vc = VIEW_CONTROLS[prof];
  if (!vc) return false;
  if (view === 'scram') return vc.scram === control;
  return (vc[view] || []).indexOf(control) >= 0;
}

/* Profiles that carry their OWN authored pool: no unprefixed STEP_UI fallback (#244). */
var OWN_POOL_PROFILES = ['pwr2'];

module.exports = { VIEW_CONTROLS: VIEW_CONTROLS, STEP_UI: STEP_UI, controlOnView: controlOnView,
                   OWN_POOL_PROFILES: OWN_POOL_PROFILES };