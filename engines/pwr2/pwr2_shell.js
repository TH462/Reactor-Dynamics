/* pwr2_shell.js — PWR2Engine: THE SHELL-FACING CLASS (Option B stage B2, 2026-08-20, owner
 * ruling "Next: option B"). The parallel-phase engine the M4/M5/M8 stack can hold exactly the
 * way it holds RD.PWREngine — same method surface, same `instruments.reading` member, same
 * command door — wrapped around the pwr2_engine facade, which stays the single place the
 * plant is assembled and stepped.
 *
 * THE SURFACE (from the D4 interface design + the M5/M4 call-site inventory):
 *   step(dt) · getTrueState() · getInstruments() · instruments.reading ·
 *   getControlState() · getProtectionConfig() · getActiveFailures() · applyCommand(cmd) ·
 *   reset() · getStartupLineup() · saveState()/loadState()   [schema pwr2-1.0]
 *
 * INSTRUMENTS: the class carries a REUSED `RD.PWRInstruments` instance (D4: "reuse
 * pwr_instruments.js unchanged — it consumes published truth"), fed the shim's true_state
 * each step. That reuse is exactly why stage B1 had to complete the contract first: the
 * SOURCE map's inputs are contract fields. PWR2's own internal channels (pwr2_instruments)
 * keep serving the internal RPS — two instrument layers over one truth is the declared
 * parallel-phase shape, and unifying them is future work.
 *
 * PROTECTION CONFIG: `pwr_control.js:1730` WRITES `RD.PWR_CONFIG.protection` and the engine
 * hands the same object back (the inverted coupling D4 flags). This class is the same
 * courier. Consequence, DECLARED: under the shell, M4's protection channels run over this
 * plant alongside PWR2's own internal RPS — two protection systems whose actions converge
 * (both scram; the internal RPS usually first, since its setpoints are this plant's own).
 *
 * COMMANDS: every action in the current engine's applyCommand switch is in EXACTLY ONE of
 * three registries below — MAPPED (translates to the facade's door or a system state),
 * REHOMED (the D4 class: a command that wrote a derived quantity now sets the actuator that
 * produces it), or REFUSED (the target machinery does not exist in PWR2; the entry says
 * why). A REFUSED command is a no-op that reports itself — never a silent swallow. The gate
 * asserts the partition against the current engine's own switch, so a new old-engine action
 * cannot appear unaccounted.
 *
 * SAVE: schema 'pwr2-1.0'. Per the D4 §5 owner-facing recommendation, PWR2 does NOT load
 * 'pwr-1.0' saves — the two engines have genuinely different state, and any rule inventing
 * node-level distribution from lumped values would be fabrication wearing physics' name.
 * The save is a deep copy of the native state with the two non-serializable links (the
 * pressurizer's extraMass closure on sys, the channel-spec references in the internal
 * instruments) re-established on load. The gate's round-trip check is bit-exactness: save,
 * run N steps, record; load, run N steps, compare EXACTLY — determinism is the contract.
 */
(function (root) {
  'use strict';

  var RD = root.RD && root.RD.pwr2;
  if (!RD || !RD.engine) throw new Error('pwr2_shell: load the pwr2 stack (incl. pwr2_engine) first');
  var EN = RD.engine, PZ = RD.pressurizer, IN = RD.instruments, CD = RD.condenser;

  /* THE ACCUMULATOR VALVE'S ADMINISTRATIVE LOCK (#511) [sourced — Ginna TS Bases B 3.5.1:
   * the motor operated isolation valves "are maintained open with AC power removed under
   * administrative control when pressurizer pressure is > 1600 psig"; WTSM 5.2.4.1: "During
   * a deliberate plant depressurization, power to the valve motor operators is temporarily
   * restored so that the valves can be closed"]. Power removed means the motor cannot move
   * the valve in EITHER direction — both commands refuse, out loud (#505), while INDICATED
   * pressurizer pressure (HR1, the M-2 lesson; absent means truth) is above the lock. */
  /* THE LOCK READS ITS OWN NAMED CONSTANT (#608). `admin_lock_psig` was defined in pwr2_eccs.js
   * beside the same sourced quote and read NOWHERE, while this function carried the literal 1600
   * and the message string carried it twice more — three copies of one sourced number, which is
   * the written-down-twice class the standing trap list names. One home now; the message builds
   * its figures from it.
   *
   * THE REFUSAL NAMES A TOOL THE PLAYER HAS *(OWNER, 2026-09-02 playtest, #608 item 3: "I tried
   * to lower the pressure to 1500 but it would not let me lower it below 1700psi. should we block
   * the player from controlling this pressure at this point? why cant i lower it below 1700
   * psi?")*. It used to end "Depressurize below 1600 psig first" — an instruction the Pressure SP
   * dial CANNOT carry out, because its sourced WTSM 10.2 floor is 1700 psig, 85 psi above this
   * lock. So the refusal sent the player to a control that refuses them again, silently. It now
   * names the depressurization that actually works, the same one the Scanner card and the cooldown
   * checklist already teach: heaters off, spray held open. */
  var ACC_LOCK_PSIG = (RD.pwr2 && RD.pwr2.eccs && RD.pwr2.eccs.ACC
                       && RD.pwr2.eccs.ACC.admin_lock_psig) || 1600;
  /* ONE DIRECTION ONLY (#845). The source removes power so an OPEN valve cannot close
   * undetected: "Verification that power is removed from each accumulator isolation valve
   * operator when the pressurizer pressure is > 1600 psig ensures that an active failure could
   * not result in the undetected closure of an accumulator motor operated isolation valve"
   * (Ginna TS Bases B 3.5.1, ML20339A221), and above that pressure the valve is required open:
   * "SR 3.5.1.1 Verify each accumulator isolation valve is fully open" (NUREG-1431 Rev 4,
   * ML12100A222). A heatup that crosses the line with the valve still shut is out of that
   * requirement, and the way back is to open it, so OPEN is not refused; CLOSE stays locked.
   * The tanks' check valves hold against an RCS above the cover gas, so an open at pressure
   * moves no water. MEASURED before the fix: crossed 1620 psig shut, open refused at 2321 psig. */
  function accValve(e, open) {
    var psig = (e.ins.reading.primary_pressure !== undefined
                ? e.ins.reading.primary_pressure : e.sys.P) * 145.038 - 14.7;
    if (psig > ACC_LOCK_PSIG && open !== true) {
      var lockPsi = EN.boardPsi((ACC_LOCK_PSIG + 14.7) / 145.038);
      throw EN.blocked('ACCUMULATOR VALVE BLOCKED: power is removed from the valve operator ' +
        'above ' + ACC_LOCK_PSIG + ' psig pressurizer pressure (administrative lock, ' +
        'TS Bases B 3.5.1) — indicated ' + psig.toFixed(0) + ' psig. The Pressure SP dial ' +
        'floors at 1700 psig and cannot take you back down: to get under the lock, put the ' +
        'pressurizer heaters in MANUAL and off, then hold spray open until pressure is below ' +
        ACC_LOCK_PSIG + ' psig.',
        'Set Heaters to OFF and Spray to MANUAL until primary pressure is below ' + lockPsi +
        ', then press CLOSE. Above that the valve has no power, so that a fault cannot close it unnoticed. The pressure setting ' +
        'does not go that low. Primary pressure reads ' + EN.boardPsi((psig + 14.7) / 145.038) + '.',
        'ACCUMULATOR VALVE BLOCKED: power is removed above ' + lockPsi + ', indicated ' + EN.boardPsi((psig + 14.7) / 145.038) +
        '. Heaters off, spray open.');
    }
    EN.command(e, 'accumulator_valve', open);
  }

  /* THE #512 UNLATCH GUARDS (helpers, deliberately NOT MAPPED keys: a key would be a
   * dispatchable action). Each securing click asks the sourced reset permissive — the
   * 45-60 s time-delay relay (pt.*_t against RESET.delay_s) plus P-4 for SI — refuses
   * with the reason inside the window, and resets-then-executes after it, signal present
   * or not (the WTSM 12.3.2.3 circuit; the re-arm block stops automatic re-actuation). */
  function resetDelayS() { return root.RD.pwr2.protection.RESET.delay_s; }
  /* THE BANK SCALE (#602 phase 1) — the same live read the engine uses, for the same reason.
   * Twelve literal 200s lived in this file, four of them inside `(24 / 912) * 200` rate
   * conversions where the number is doing real work and reads like arithmetic. */
  function bankSteps() { return root.RD.pwr2.kinetics.RODS.max_steps; }
  /* the rod stop that keeps the control bank from moving out now, the cause the engine's own refusal names; none acts on the simplified plant */
  function withdrawBlock(e) {
    var c = e._rodStopSig && e.simplified !== true && e.rpsReport && e.rpsReport.rod_stop_causes;
    return !c ? null : c.ir_high_flux ? 'ir_high_flux' : c.pr_high_flux ? 'pr_high_flux' : c.delta_t ? 'delta_t' : null;
  }

  /* MIRROR-ONLY: a NUMERIC board reading the reused pwr instrument layer publishes and this
   * engine has no internal twin for. Such a failure is landed by _mirrorInstr on the board
   * layer alone; the engine command would throw first, before applyCommand ever reached the
   * mirror. #507 wave 6 built that path for exactly one id (porv_indicator) and hard-coded it,
   * which is the whole of #563 item 1.
   *
   * MEASURED 2026-08-30, both engines at hot full power, over the shell's own published list:
   *   RETIRED  85 channels, 85 accept a set_instrument_failure,  0 throw
   *   PWR2     86 channels, 16 accept,                          70 THROW
   * — `pwr2_instruments: no channel "rcs_flow"` in the player's face, on the Hard Rule 1
   * teaching tool, for 35 of the advanced panel's own 50-row dropdown. A regression, not a gap.
   *
   * The test is `specs[id]`, the NUMERIC map, and the two exclusions it leaves are deliberate:
   *   - An id that is not a board channel at all still THROWS. That property is what stops a
   *     typo landing silently, and it is why this is not simply `if (!e.ins.channels[id])`.
   *   - A STATUS boolean still throws, and that is BETTER than the retired engine, which
   *     accepted all 35 and did nothing with any of them (measured: `_applyFailure` runs only
   *     over the numeric SOURCE loop, and `_copyStatus` overwrites the reading unconditionally
   *     afterwards). Making them accept here would ship a 35-wide dark wire to match. */
  /* ONE FLOW SIGNAL, TWO IDS (#849). The board's `rcs_flow` and the RPS's `loop_flow` are the
   * SAME transmitter: WTSM 3.2 (ML11223A213), *"Reactor coolant flow is measured by elbow flow
   * monitors ... This flow signal is used for indication and protection."* The board id used to
   * be mirror-only, so failing it froze a gauge the RPS never read (MEASURED, audit #832 F10:
   * rcs_flow fail_low at Hot Full Power, board 100.5 -> 100.5 %, no actuation; loop_flow
   * fail_low, lo_flow trip at 1.10 s). A board id here routes to its plant transmitter, and the
   * gauge shows that transmitter's failed reading (`failed_readings`, #899). */
  var BOARD_TWIN = { rcs_flow: 'loop_flow' };
  var TWIN_OF_INTERNAL = { loop_flow: 'rcs_flow' };
  function boardNumericChannel(id) {
    var sp = root.RD.PWR_CONFIG && root.RD.PWR_CONFIG.instruments;
    return !!(sp && typeof id === 'string' && sp[id]);
  }
  /* WHICH CASUALTY THE OPEN BREAK IS, by catalog id, or null (#895). One reader for the detector,
   * the injection door and the clear, so the three cannot disagree about what is open. The node
   * settles it: rcp is a seal leak (#507 wave 3), sg_primary a tube rupture (wave 5). On the cold
   * leg `injected_id`, set at injection, breaks the tie (#671): `large_loca` and a plain
   * `primary_leak` open the same node, and an untagged break falls back to `primary_leak`. */
  function openBreakId(e) {
    if (!e.brk || !e.brk.open) return null;
    return e.brk.node === 'rcp' ? 'rcp_seal_leak'
         : e.brk.node === 'sg_primary' ? 'sgtr'
         : (e.brk.injected_id || 'primary_leak');
  }
  /* The two cold-leg ids are ONE casualty to a clear: a save from before the #671 tag
   * reports its LOCA as `primary_leak`, and must still answer to its own clear. */
  function sameBreak(a, b) {
    function coldLeg(id) { return id === 'primary_leak' || id === 'large_loca'; }
    return a === b || (coldLeg(a) && coldLeg(b));
  }
  /* ONE BREAK AT A TIME, AND SAID SO (#895). The engine has one break slot, so a second casualty
   * used to REPLACE the first: a seal leak shrank an open LOCA 417 times over and the plant
   * refilled, with both still listed. Re-injecting the SAME id is the severity slider and passes. */
  function refuseSecondBreak(e, id) {
    var cur = openBreakId(e);
    if (cur === null || cur === id) return;
    /* An untagged cold-leg break (a save from before #671) IS the catalog's LOCA, so that row's
     * slider may move it. Not the reverse: a bare primary_leak over a listed LOCA would resize it
     * and drop its tag, which is the defect this door closes. */
    if (cur === 'primary_leak' && id === 'large_loca') return;
    var defs = root.RD.PWR_CONFIG && root.RD.PWR_CONFIG.protection && root.RD.PWR_CONFIG.protection.failures;
    var def = defs && defs[cur];
    var nm = def ? def.display : 'primary leak';
    throw EN.blocked('BREAK BLOCKED: one leak or break at a time, and one is already open: ' + nm + '. Clear that failure first.',
      'Clear the open leak or break first: ' + nm + '. Only one can be open at a time.',
      'BREAK BLOCKED: ' + nm + ' already open. Clear it first.');
  }
  function refuseLetdownUnderCut(e, opening) {
    if (!opening || !e.pz || e.pz.lowLevelCut !== true) return;
    var rd = e.ins && e.ins.reading && e.ins.reading.pzr_level;
    var cfg = root.RD.pwr2.pressurizer.LEVEL;
    var lvl = rd !== undefined && isFinite(rd) ? rd.toFixed(1) + ' %' : null;
    throw EN.blocked('LETDOWN BLOCKED: the pressurizer low-level cut (' + cfg.low_cut_pct + ' %) is holding ' +
      'letdown isolated. You can ' +
      'open letdown again once pressurizer level is above ' + cfg.low_cut_restore_pct + ' %' +
      (rd !== undefined && isFinite(rd) ? ' (indicating ' + rd.toFixed(1) + ' %)' : '') +
      '. Raise level with charging first.',
      'Raise the pressurizer level above ' + cfg.low_cut_restore_pct + ' % with charging, then open letdown again. ' +
      'Letdown was shut off because the level fell below ' + cfg.low_cut_pct + ' %.' + (lvl ? ' The level reads ' + lvl + '.' : ''),
      'LETDOWN BLOCKED: low PZR level cut (' + cfg.low_cut_pct + ' %)' + (lvl ? ', level ' + lvl : '') + '. Restore level above ' +
      cfg.low_cut_restore_pct + ' %.');
  }
  /* THE STEAM DUMP MODE IN SERVICE (#629). One resolver, two readers: `steam_dump_auto` (the
   * boolean the lamps have always read) and `steam_dump_mode` (the word the card's status
   * readout renders). The commanded DRIVER wins — `dcDrivers.mode` is forwarded into the
   * controller every step, so it is what the plant will act on next; the controller's own
   * `dc.mode` is the fallback for an engine that has not stepped since a load, and 'tavg' the
   * module default. Two samplers of one selection is how the lamps and the word would come to
   * disagree, which is #606's shape. */
  function dumpMode(e) {
    if (e.dcDrivers && e.dcDrivers.mode !== undefined) return e.dcDrivers.mode;
    return e.dc ? e.dc.mode : 'tavg';
  }
  /* THE ECCS PUMP SWITCH DRIVES BOTH TRAINS (2026-12-09, owner: "One button, both pumps").
   * `set_hpi` is the shared vocabulary's MERGED HPI/LPI system — pwr_control.js lists it as
   * "HPI/LPI emergency injection" with `set_lpi` as its alias, and the board draws ONE ECCS pump
   * whose readout sums both trains. This plant has two trains (pwr2_eccs: HHSI + LHSI), and the
   * door used to move only the high-head one. MEASURED before the fix (large LOCA + failure to
   * scram, accumulator isolated, charging off, STOP at 100 s once the reset permissive was met):
   * high-head secured, the low-head pump kept running, and below its 214.7 psia shutoff head it
   * injected 4.5-5.8 kg/s (71-92 gpm) for the rest of the run with the board's OFF lamp lit and
   * no control on the board that could stop it (owner playtest report, 2026-12-09). The engine's
   * two doors ('hhsi', 'lhsi') stay per train; this switch is what the board and content press. */
  /* THE REACTOR TRIP BREAKERS ARE STILL SHUT (#829, OWNER RULING 2026-12-26: "829: yes"). Permissive
   * P-4 is a breaker contact, not the trip signal: WTSM 12.3.2.2-3 (ML11223A310), the SI reset needs
   * "the P4 contact being closed by the reactor trip". A failure to scram latches the trip
   * (`pt.reactor_trip`) and leaves the breakers shut, so the latch alone is not P-4.
   * DECLARED: with both banks on the bottom the crew has opened the breakers locally, and the reset
   * works. Ginna's procedures dispatch an operator for it: "Verify Rx Trip breakers open" / "Dispatch
   * AO to locally open reactor trip breakers" (ML023390115, step 25). The board has no such control,
   * and without this a player who put the rods in with ROD MG could never stop injection. */
  function tripBreakersShut(e) {
    return e.scramBlocked === true && !(e.rodSteps <= 0.5 && e.sdSteps <= 0.5);
  }
  /* what stands between STOP and a safety injection that started by itself: the breakers, the relay, P-4; null when STOP works.
   * `eccs_stop_ready` in the control state is its answer (the Davis-Besse list lights its STOP row on it) */
  function eccsStopHeld(e) {
    if (!e.pt.si) return null;
    if (tripBreakersShut(e)) return 'breakers';
    if (resetDelayS() - e.pt.si_t > 0) return 'delay';
    return e.pt.reactor_trip ? null : 'trip';
  }
  function eccsStop(e, c) {
    /* AUTO (owner, 2026-12-14: "We have AUTO, MAN, OFF. Why not have it put it it auto when it's off or in
     * man?"): arm the switch, so a safety injection signal starts the pumps; the running state is left alone.
     * The post-reset re-arm block (pt.si_rearm_block) still holds the SIGNAL off until P-4 clears. */
    if (c.auto === true) { EN.command(e, 'eccs_auto', true); return; }
    var on = (c.active !== undefined ? c.active : c.running) !== false;
    if (!on && e.pt.si) {
      var held = eccsStopHeld(e);
      if (held === 'breakers') {
        throw EN.blocked('ECCS STOP BLOCKED: the reactor trip breakers are still closed after the failed ' +
          'scram, so safety injection cannot be reset. Get the rods in first: press ROD MG twice, or ' +
          'insert both banks. STOP works once both banks read 0.',
          'Press ROD MG twice (TRIP, then CONFIRM), or insert both banks. Press STOP again when both read 0. ' +
          'The rods did not drop when the reactor tripped. Safety injection cannot be stopped while they are out.',
          'ECCS STOP BLOCKED: reactor trip breakers closed (no P-4). ROD MG, or insert both banks to 0.');
      }
      var left = resetDelayS() - e.pt.si_t;
      if (held === 'delay') {
        throw EN.blocked('ECCS STOP BLOCKED: the SI reset permissive is not yet satisfied — ' +
          'the reset time-delay relay has ' + Math.ceil(left) + ' s to run (45-60 s class, ' +
          'WTSM 12.3.2.3). Actuated on ' + (e.pt.si_cause || 'SI') + '.',
          'Press STOP again in ' + Math.ceil(left) + ' s. Safety injection cannot be stopped in its first minute.',
          'ECCS STOP BLOCKED: SI reset delay, ' + Math.ceil(left) + ' s remaining.');
      }
      if (held) {
        throw EN.blocked('ECCS STOP BLOCKED: the SI reset requires P-4 (a reactor trip) — ' +
          'the trip contact is not made (WTSM 12.3.2.3).',
          'Press SCRAM first, then STOP. Safety injection cannot be stopped until the reactor has tripped.',
          'ECCS STOP BLOCKED: SI reset needs P-4 (reactor trip).');
      }
      EN.command(e, 'reset_si', true);   /* permissive met: reset + secure, one click */
    }
    EN.command(e, 'hhsi', on);
    EN.command(e, 'lhsi', on);
    EN.command(e, 'eccs_auto', false);   /* START or STOP takes the switch to MAN */
  }
  /* AUXILIARY FEEDWATER LEVEL HOLD — PWR2's SECOND automation channel (#562, 2026-08-27).
   *
   * IT LIVES HERE, NOT IN pwr_control.js's PWR_CHANNELS, and that is deliberate. The retired
   * engine ALREADY holds level inside its own steam-generator module (pwr_steam_generator.js
   * afw_flow = capacity x throttle x hold, target pwr_config's afw_level_target 32.0). Adding
   * a channel to the shared table would give that plant a SECOND authority over one valve —
   * the duplicate-authority veto, DESIGN_CRITERIA Q4 — for no gain, on an engine #523 retired.
   * PWR2 is the plant that has the valve and no hold, so PWR2 carries the def. Every other
   * field follows the PWR_CHANNELS shape exactly; the kernel does not care where a def came
   * from (config.channels is just a list).
   *
   * WHY IT QUALIFIES UNDER getProtectionConfig's OWN RULE. That filter admits a pwr channel
   * only when its whole vocabulary is a command PWR2 really has and its input is live. Both
   * hold as of this change: `set_afw_flow {pct}` lands on the engine's `afw_throttle` door,
   * and `instruments.sg_level` has been live since the AFAS build. The rule is not being
   * bent — the second qualifying channel simply now exists.
   *
   * THE CONTRACT DESCRIBED THIS BEFORE IT EXISTED. Blueprint/CONTEXT.md defines
   * afw_flow_normalized as "capacity x throttle x LEVEL HOLD"; the Indications tab told the
   * player "this plant's auxiliary feed is level-controlled and delivers nothing until
   * generator level falls into its band"; the board's AFW AUTO button was already rendered.
   * None of it was true: measured on a loss of offsite power, the generator reached 186.8 %
   * of nominal inventory one hour AFTER the operator pressed STOP.
   *
   * OWNER RULING, 2026-08-27 (selected "Throttle in engine + AUTO channel"): the hold is a
   * CHANNEL, not an engine term, because the sourced action is the OPERATOR'S — WAT 05
   * Transients (ML11216A094): *"It is necessary to throttle AFW flow to control RCS
   * temperature at this point. One symptom that AFW flow needs to be throttled is closure of
   * all steam dump valves."* Baking the hold in, as the retired plant did, deletes that task
   * and teaches the very thing #562 says the plant currently teaches — that auxiliary feed is
   * fire-and-forget. As a channel the player takes it to MANUAL and does the real job, and
   * AUTO is what holds what manual proved (the MANUAL-FIRST directive, 2026-08-12).
   *
   * THE TARGET IS SOURCED, not the retired engine's unattributed 32.0. Westinghouse Technology
   * Systems Manual sec 19.0 (ML11223A342), plant startup step 15: *"Maintain steam generator
   * levels at 33 +/- 5% narrow-range level indication during secondary plant startup BY
   * THROTTLING the feedwater bypass regulating valves."* DECLARED EXTENSION: that source
   * throttles the FEEDWATER BYPASS valves, not the auxiliary feed valves. What it gives is
   * this plant's own narrow-range target and band in the low-power throttled-feed regime,
   * which is the regime auxiliary feedwater works in; the hardware doing the throttling here
   * is WTSM 7.2's (*"the AFW flow control valves are throttled closed. The steam generator
   * water levels are maintained at the appropriate values"*), which names no number. Neither
   * source alone gives both halves, and that is stated rather than blended away.
   *
   * ff 100 + kp 20 REPRODUCES THE RETIRED ENGINE'S SHAPE — full flow below the band, tapering
   * to zero across it — with ki 0, because an integrator on a level auxiliary feedwater itself
   * moves winds up through every dry-out. 28 % narrow range (33-5) clips the demand at 100;
   * 38 % (33+5) reaches 0. NOTHING HERE STARTS OR STOPS A PUMP: the throttle is delivery, the
   * pumps stay latched where protection put them (HR5). */
  var AFW_LEVEL_CHANNEL = {
    id: 'afw_level', kind: 'pid', group: 'Secondary',
    label: 'Aux feedwater → SG level (throttle)',
    hint: 'Holds steam-generator narrow-range level with the auxiliary feedwater flow control valves — full flow below the band, tapering shut across it. It throttles; it never starts or stops a pump. MANUAL hands you the valve, which is the real post-trip task: too much auxiliary feed overcools the primary.',
    pv: function (s) { return s.instruments.sg_level; },
    ff: function () { return 100; },
    cmd: function (u) { return { action: 'set_afw_flow', pct: u }; },
    manual_overrides: ['set_afw_flow'],
    /* STANDBY, not stood-down. The channel stays ACTIVE with no pump running, deliberately:
     * that is what pre-positions the valve shut so an AFAS start delivers nothing until level
     * falls into the band — the behaviour the Indications tab has always described and the
     * retired engine's always-on hold had. `offWhen` would instead leave the valve wherever it
     * was last, and a loss of offsite power would open both pumps wide for one 3 s period
     * before the controller caught up. DECLARED COSMETIC RESIDUE: the kernel consults
     * `standby` for the snapshot flag and, in the note path, only for `kind:'rods'` — so a
     * healthy at-power plant shows this channel `saturated:'lo'` with "at minimum output — no
     * authority to correct". True (shut valve, no pump), but it reads like a fault. Fixing it
     * means teaching the PID path about standby, which is a kernel change touching every
     * plant; not taken here, and not worth pretending is absent. */
    standby: function (s) { return !(s.instruments && s.instruments.afw_pump_running); },
    standbyNote: 'standing by — no auxiliary feed pump running',
    defaultOn: function () { return true; },
    /* THE SETTLED DEADBAND (#908, audit #838 A-06). `db` freezes the output only about the 33 %
     * SETPOINT, and a proportional-only law parks off it (36.0 % NR post-trip, 36.7 % at hot zero
     * power), so it never applied: with minDelta 1.0 and a 1.5 s lag the valve moved on instrument
     * noise every few periods — MEASURED, full stack, 30 min hands-off: 303 throttle reversals
     * 30-60 min after a trip (25-60 %), 295 at hot zero power (10-39 %). MANUAL FIRST: the same
     * plant with the throttle held at 40.7 % kept true level 34.86-35.13 % NR over 10 min — there is
     * nothing on that timescale for AUTO to chase. Two changes, each with its reason:
     *   pvTau 1.5 -> 5.0 [sourced, DECLARED EXTENSION] WAT 05 §5.3.2 (ML11216A094): the SG level
     *     signal is "lag compensated", 5 s, so the output "reaches a specific value 5 seconds after
     *     the actual parameter" and "prevents an inappropriate response to shrink and swell" — the
     *     source's lag is the main feed controller's (pwr2_feedwater level_lag_s); the level here is
     *     the same narrow-range channel.
     *   minDelta 1.0 -> 5 [tuned, DECLARED] — the output moves only once the lagged level has moved
     *     0.25 % NR (half the channel's own 0.5 % db) since the last move: an output deadband about
     *     where the law parks, which is what `db` was meant to be. A rail is still always sent (the
     *     #210 rule in _stepPid). kp x db = 10 measured quieter (12 post-trip) but blinded the
     *     cooldown walkthrough's cooldown11_spray_30 injection, as did nothing else; 5 keeps every
     *     walkthrough probe live. MEASURED after, full stack, 30 min: 56 reversals post-trip (seed
     *     4242; 64 seed 1), 45 at hot zero power; true level 35.62-36.24 % NR (was 35.62-36.19).
     *     TUNING_LOG #908. */
    uMin: 0, uMax: 100, kp: 20, ki: 0, db: 0.5, minDelta: 5, period: 3.0, pvTau: 5.0,
    program: function () { return 33; },      /* [sourced] WTSM 19.0 step 15 — 33 +/- 5 % NR */
    spSlew: 0.1,
    sp: { capture: function () { return 33; }, min: 20, max: 60, unit: '%', dp: 0, step: 1 }
  };

  /* THE STANDING TRIP SIGNAL (#571) — the ONE derivation behind three consumers: the
   * instrument the board's caption reads, the kernel's reset permissive, and this shell's own
   * reset refusal. A second copy of a protection test is the defect class #294, #303 and #557
   * are all instances of, so there is exactly one.
   *
   * WHY IT HAD TO BE BUILT HERE. `control_kernel.rpsResetBlock` implements this refusal by
   * iterating `this.config.trips` — and `getProtectionConfig` hands PWR2 an EMPTY trips list,
   * correctly, because this plant's protection lives in the engine (#546/#547, validation §98).
   * So the loop ran zero times and TRIP_SIGNAL_PRESENT could never be returned, while
   * `Manuals/03` §3.5.1 documented it as one of TWO live permissives with its own board
   * caption. MEASURED: a large LOCA holding lo_pzr_press at 1074 psia against its 1775 psia
   * setpoint, asserted and tripping — `rpsResetBlock()` returned null, `resetRps()` returned
   * null, the latch cleared, and ONE 0.1 s protection step later it re-latched on the same
   * signal. An accepted reset that undoes itself, with the SCRAMMED lamp blinking and nothing
   * saying why.
   *
   * IT READS `asserted`, NOT `tripping`, to mirror the kernel's own semantics exactly: that
   * version tests the raw `crossed(...)` with no delay, and skips blocked and condition-gated
   * rows. `asserted` is already false under every gate this plant has (the operator's block,
   * P-7, P-11), so the two agree by construction rather than by a second copy of the gate
   * tests. It is also the conservative half — a channel past its setpoint but not yet through
   * its delay will re-latch, and the breakers would not hold in against it either.
   *
   * `turbine_trip` and the manual pushbutton are deliberately NOT reachable here: both are
   * latch INPUTS in pwr2_protection, not table rows, so they never appear in `functions`.
   * That is load-bearing — the turbine stays tripped until it is latched, and `latch_turbine`
   * itself refuses under a standing reactor trip, so a turbine row here would deadlock the
   * two commands against each other.
   *
   * A LATCHED SAFETY INJECTION IS A STANDING TRIP SIGNAL (#800). Since SI trips the reactor
   * (pwr2_protection, WTSM 12.3.2.2 item 1) off the SI LATCH, an RPS reset under it was accepted
   * and re-latched one protection step later — this block's own defect class, back through the
   * new wire. It cannot deadlock the other way: the SI reset needs P-4, a reactor trip, which is
   * exactly the state this refusal holds. Named AFTER the table rows, which are more specific. */
  function standingTrip(e) {
    var fns = (e.rpsReport && e.rpsReport.functions) || [];
    for (var i = 0; i < fns.length; i++) {
      if (fns[i].kind === 'rps' && fns[i].asserted) return fns[i];
    }
    if (e.pt && e.pt.si) return { id: 'safety_injection', name: 'safety injection', siLatch: true };
    return null;
  }

  /* the causes of a reactor trip as the player reads them, in the board's own names */
  var TRIP_SAY = {
    hi_pzr_press: 'high primary pressure', lo_pzr_press: 'low primary pressure', hi_pzr_level: 'high pressurizer level',
    sr_high_flux: 'high source range reading', ir_high_flux: 'high intermediate range reading',
    hi_flux_lo: 'reactor power above the startup limit', hi_flux_hi: 'high reactor power', lo_flow: 'low coolant flow',
    sg_lolo_level: 'low steam generator level', ot_delta_t: 'core too close to boiling',
    op_delta_t: 'high core temperature rise'
  };
  /* WHY THE REACTOR TRIP CANNOT BE RESET NOW, or null. One text for the facade's throw and for the kernel's own refusal,
   * which comes first on the board and named no cause (2026-12-26). */
  function resetRefusal(e) {
    /* ORDER IS THE MESSAGE (#571): the standing-trip check runs FIRST, matching the kernel's
     * own ordering and its reason — a breaker will not hold in against a live trip signal,
     * which is the more fundamental refusal. Rod bottom is the second one. */
    if (e.pt.reactor_trip) {
      var live = standingTrip(e);
      if (live && live.siLatch) {
        return EN.blocked('RPS RESET BLOCKED: safety injection is latched (actuated on ' +
          (e.pt.si_cause || 'SI') + ') and a safety injection trips the reactor — a breaker ' +
          'will not hold in against it. Reset SI at its own panel first, then reset the RPS.',
          'Press STOP under Safety injection first, then press SCRAM again to reset the trip. Safety injection trips the reactor, so ' +
          'the trip cannot be reset while it is active.',
          'RPS RESET BLOCKED: SI latched. Reset SI first.');
      }
      if (live) {
        return EN.blocked('RPS RESET BLOCKED: the ' + live.name + ' trip signal is still ' +
          'asserted (' + live.value.toFixed(3) + ' against a setpoint of ' +
          live.setpoint.toFixed(3) + ' ' + (live.unit || '') + ') — a breaker will not hold ' +
          'in against a live trip signal. Clear the condition first.',
          'Correct the cause of the trip first: ' + (TRIP_SAY[live.id] || live.name) + '. Then press SCRAM again. The trip cannot be reset while its cause is present.',
          'RPS RESET BLOCKED: ' + live.name + ' still asserted.');
      }
    }
    if (e.pt.reactor_trip && !(e.rodSteps <= 0.5 && e.sdSteps <= 0.5)) {
      return EN.blocked('RPS RESET BLOCKED: the rods are not at the bottom of their travel ' +
        '(control ' + e.rodSteps.toFixed(0) + ', shutdown ' + e.sdSteps.toFixed(0) +
        ' of ' + bankSteps() + ' steps) — the reactor trip breakers reset with the rods in.',
        'Wait until both rod banks are at the bottom, or insert them, then press SCRAM again. The reactor trip cannot be reset until then.',
        'RPS RESET BLOCKED: rods not at bottom.');
    }
    return null;
  }

  /* NOTE the dependency: a standing SI LATCH is itself an AFW start signal (the SGLL
   * block's si line), so AFW cannot be unlatched from under it — secure the ECCS first. */
  function afwUnlatch(e) {
    if (!(e.pt.afas_mdafw || e.pt.afas_tdafw)) return;
    if (e.pt.si) {
      throw EN.blocked('AFW STOP BLOCKED: a latched safety injection is a standing aux feed ' +
        'start signal — secure the ECCS first, then stop the aux feed pumps.',
        'Press STOP under Safety injection first, then stop auxiliary feed. Safety injection starts auxiliary feed and keeps it on.',
        'AFW STOP BLOCKED: SI latched. Reset SI at the ECCS panel first.');
    }
    var left = resetDelayS() - e.pt.afas_t;
    if (left > 0) {
      throw EN.blocked('AFW STOP BLOCKED: the actuation reset permissive is not yet satisfied — ' +
        'the reset time-delay relay has ' + Math.ceil(left) + ' s to run (45-60 s class, the ' +
        'WTSM 12.3.2.3 logic family). Actuated on ' +
        (e.pt.afas_mdafw_cause || e.pt.afas_tdafw_cause || 'AFAS') + '.',
        'Press STOP again in ' + Math.ceil(left) + ' s. Auxiliary feed started by itself and cannot be stopped in its first minute.',
        'AFW STOP BLOCKED: actuation reset delay, ' + Math.ceil(left) + ' s remaining.');
    }
    EN.command(e, 'reset_afas', true);
  }

  /* MAIN FEED PUMP START/STOP, driven off the selector (#605) — see set_feed_pump_speed.
   * `startFeedPumps` is what AUTO and any non-zero MAN demand do; a MAN demand of exactly zero
   * is the OFF position and secures them. The zero test is on the DEMAND, not on delivered flow:
   * a pump train coasting down still reads flow for a while, and the operator's selector is the
   * thing being obeyed here (#200 — take the delivered power away, leave the demand alone). */
  function startFeedPumps(e) {
    EN.command(e, 'feed_pump_a', true);
    EN.command(e, 'feed_pump_b', true);
  }
  /* A ZERO DEMAND IS NOT A PUMP STOP — securing is its own act, and it needs `secure: true`.
   * Two measured reasons, both regressions the first cut of this caused:
   *   · the `feed_sg` automation channel emits set_feed_pump_speed every evaluation and its
   *     computed demand passes through zero, so an inferred stop would secure the feed train
   *     from inside AUTO;
   *   · the operator's corrective command against an SG overfeed IS "demand 0" (#510 M-12,
   *     run_pwr2_kernel 2d), and turning that into a pump stop both defeats the casualty and
   *     takes an action bigger than the one asked for.
   * The board's OFF button is what carries `secure` — see the FEED PUMPS wiring. */
  function feedSelect(e, frac, secure) {
    var f = +frac;
    if (!isFinite(f)) f = 0;
    if (f > 0) startFeedPumps(e);
    else if (secure) { EN.command(e, 'feed_pump_a', false); EN.command(e, 'feed_pump_b', false); }
    EN.command(e, 'feed_manual_frac', f);
  }

  /* ---- THE OPERATOR'S LOAD DIAL, RATE-LIMITED (#624 / #619 item 24, 2026-09-04) -------------
   *
   * WHAT IT IS. `set_load_target` was ONE ASSIGNMENT: whatever the player typed became the
   * turbine's steam demand in the same instant. MEASURED from `low_power` (10 MWe on the grid,
   * the state the startup checklist hands the player), dialling 30 MWe with no rod motion:
   * indicated pressurizer level 27.5 % -> 16.11 % in 0.78 plant-min, THROUGH the 17 % low-level
   * cut, which isolates letdown and sheds the heaters. The plant then fills on 5 gpm of seal
   * injection to a high-level reactor trip at 67 min. Charging AUTO was saturated at its program
   * and correct throughout; MANUAL charging did worse (15.86 %). The defect was not the level
   * controller — it was that a real operator cannot make that disturbance at all.
   *
   * WHERE IT LIVES, AND WHY HERE. `pwr2_turbine`'s ENVELOPE is REPORTED, NOT ENFORCED (HR5) and
   * says so in its own header: "Rate limiting is a control-layer actuation — the current engine
   * puts its `load_rate_pct_per_min` in config and enforces it in `load_mode.js`, which is the
   * control side, and that division is the house rule." This IS the control side. The engine's
   * `load_mwe` door is untouched and still steps instantly, which is what the automatic paths
   * need (see NOT LIMITED below); the operator's dial is the only thing that walks.
   *
   * THIS IS PARITY, NOT A NEW CONTROL. The retired plant carried `load_rate_pct_per_min: 30.0`
   * (`engines/pwr/pwr_config.js`), enforced RAISES ONLY in `engines/load_mode.js`
   * *(OWNER RULING, 2026-08-08: "Do the 30% increase.")*. PWR2 never inherited any of it —
   * #534's standing trap, an engine that took the old plant's tables by reference and lost the
   * ones it did not copy. No new board control, no new tile.
   *
   * THE RATE FOLLOWS THE SOURCE, NOT THE RETIRED TUNE *(coordinator's call, 2026-09-04, on the
   * measurement; owner review requested on #624)*. [sourced] Ginna UFSAR chapter 10, section
   * 10.1.2.1 (ML20339A040): "load changes up to generation step load increases of 10% of full
   * power and ramp increases of 5% of full power per min within the load range of 12.8% to 100%
   * of full power without reactor trip… Similar step and ramp load reductions are possible within
   * the range of 100% to 12.8%." MEASURED at the same 10 -> 30 MWe, no rods: instant 16.92 % true
   * (cut); 30 %/min still reaches the cut (a 20-point step arrives in 40 s and the shrink
   * completes in 47 s); 10 %/min 18.29 %; 5 %/min 21.52 % and back on program by 90 min;
   * 2.5 %/min 22.92 %. The sourced ramp keeps 4.5 points of margin over the cut; the retired tune
   * keeps none.
   *
   * REDUCTIONS WALK TOO, AT A RATE THE OPERATOR SELECTS — RULED 2026-12-18, twice, reversing the
   * raises-only design of #624 *(OWNER RULINGS, 2026-12-18, Blueprint/RULINGS.md: "We are ramping
   * load up so it would make sense to ramp load down. It does feel very abrupt to cut load and it
   * instantly drops." — then "1. Let's add the load rate setting.", selecting "A loading-rate
   * setting on the turbine card, defaulting to the procedure's 5 %/min, with the valves' physical
   * speed as the ceiling. Walkthroughs grade the rate you use.")*. [sourced] WAT 05 (ML11216A094)
   * §5.4.4: "A load change can be input gradually by the operator with the selection of a new
   * demanded load and loading rate or rapidly via operation of the control valve position
   * limiter." The dial and LOAD RATE are the first; UNLOAD and the trip are the second, and stay
   * instant. WAT 05 Transients 5.01/5.02 are the procedure's pair: "Ramp Load Increase, 50 - 100%,
   * 5%/min" and "Ramp Load Decrease, 100 - 50%, 5%/min".
   *
   * THE RATE BOX, `LOAD_RATE` (MWe per minute — this plant is rated 100 MWe, so 1 MWe/min is
   * 1 %/min of rated), RE-RULED THE SAME DAY *(OWNER RULINGS, 2026-12-18, Blueprint/RULINGS.md:
   * "Don't make each click worth more than 1, I can type in the larger steps."; "Put the rate box
   * under load box and shift the other elements down."; "Default starting  ramp speed should be
   * 5.")*: a typed box like LOAD, free entry, whole MWe/min (the arrows step 1, the value is
   * rounded to the whole number the box draws), clamped to [`min`, `max`]. The default is the
   * envelope's sourced 5 %/min of rated, read live (never retyped): Ginna UFSAR 10.1.2.1
   * (ML20339A040) "ramp increases of 5% of full power per min ... Similar step and ramp load
   * reductions are possible". `max` 200 MWe/min is the CEILING, and it is [sourced] as an
   * OPERATOR-SETTABLE EHC LOAD RATE, not as a valve stroke time: Watts Bar 1 power ascension test
   * 1-PAT-1.3 (ML073600888), the 50 % large load reduction, "the load rate was set to 200 %/min"
   * and step [10] "ADJUST the EHC Turbine Control to provide a 50% Load Reduction at a rate of
   * 200% per minute" — a Westinghouse EHC panel accepting 200 %/min as a typed rate. Corroborated
   * by the OTdT/OPdT runback driving this same machine's load reference at "200%/min for 1.5 sec"
   * (WTSM 11.3, `pwr2_engine` runback). The VALVES' stroke time is a different question and is
   * still in no lane's corpus (find_source, 2026-12-18). Electrical output then trails the valve
   * through the steam path (pwr2_turbine TURB.tau_reheat_s, owner 2026-12-18). `min` 1 MWe/min is [derived]: the
   * smallest step the arrows make; a zero rate would freeze the turbine with a LOAD box ahead of it.
   *
   * THE PROCEDURE'S 5 %/min IS WHAT KEEPS THE DUMP OUT OF A CUT, MEASURED (full power, rods
   * untouched, seed-free shell). The steam dump's loss-of-load arm is "a ramp load decrease at a
   * rate GREATER THAN 5 %/min" (`pwr2_dumpctl`, WTSM 11.2) through a 120 s lag whose fixed point IS
   * the ramp rate, so a 5 %/min walk converges on the threshold from underneath:
   *
   *      100 -> 75 MWe at  5 %/min   5.00 min   peak C-7 signal 4.589 %/min    never arms, power 74.0 %
   *      100 ->  0 MWe at  5 %/min  20.00 min   peak C-7 signal 4.99977 %/min  never arms
   *      100 -> 75 MWe at  6 MWe/min                                          ARMS (the first whole RATE over it)
   *      100 -> 75 MWe at 10 %/min                                            ARMS (dump opens)
   *      the one-step cut this replaced: 100 -> 75 armed C-7, dump 54 %, power 91.1 % at 2.5 min
   *
   * The 5 %/min margin on the longest ramp is 2.3e-4 %/min — fifteen orders above an ulp, and no
   * ramp on this plant is longer than 20 min, so it is a property of the lag, not a coin toss; it
   * is pinned in run_pwr2_shell group L. Raising: the same 5 %/min keeps the low-power pressurizer
   * clear of its 17 % cut (the note above); a faster raise is the player's procedural violation and
   * the plant answers it honestly.
   *
   * THE 10 % STEP ALLOWANCE IS NOT MODELLED, in either direction. A pure ramp is one rule the
   * player can hold in their head; a step allowance is a second regime needing its own measurement.
   * Recorded as a deliberate simplification.
   *
   * THE DEFAULT IS 2 MWe/min SINCE 2026-12-28 *(OWNER RULING, 2026-12-28: "we should change the default turbine rate to 2mw/min
   * instead of 5")*, a house number: the envelope's 5 stays the sourced allowance, and what a player may still type without a steam
   * dump. MEASURED, full stack, 100 to 15 MWe with 1 ppm of boron added for each MWe: at 2 the water stays within 6.2 degF of its target
   * and no alarm comes; at 5, up to 16.8 degF, three alarms, and no time saved, because boron arrives at 2 to 3 ppm a minute.
   * SAVES: a rate the save carries stays. A save WITHOUT one was made while an untouched box read 5, and it reads 5 again
   * (`before`), so nobody's ramp changes under them. From this build on every save carries its rate.
   *
   * WHAT IS NOT LIMITED, and why each one:
   *  - THE OTdT/OPdT TURBINE RUNBACK (`pwr2_engine`, sourced 200 %/min for 1.5 s every 30 s).
   *    It is an automatic protective action on its own path and far faster than an operator can
   *    drive the machine. `syncLoadDial` below then pulls the DIAL DOWN to follow it — the
   *    retired plant's `immediate` law ("it moves the ASK as well so the ramp has nothing to
   *    undo"). Without that the limiter would walk the load back up out of the runback. The
   *    control layer's runback form, `set_load_target` with `immediate: true`, is honoured too.
   *  - `disconnect_grid` — the board's UNLOAD button. A planned offline is the breaker opening,
   *    not a dial change; it zeroes both numbers in the SAME step rather than the next one.
   *  - A TURBINE TRIP, which stops the machine rather than moving its demand — and a cut dialled
   *    WHILE the turbine is tripped lands whole: no steam is drawn, so the walk would protect
   *    nothing. A RAISE dialled while tripped does not move the reference: it walks from LATCH on.
   *  - The engine's `load_mwe` door itself, which every automatic path writes.
   */
  function loadRampMweS(e) {
    /* MWe per SECOND, from the operator's loading rate (MWe per minute). */
    return loadRateMweMin(e) / 60;
  }
  /* THE OPERATOR'S LOADING RATE, MWe/min — see the note above. Unset = `def` (the envelope's sourced
   * 5 %/min of rated until 2026-12-28); set only through `set_load_rate`, which rounds and clamps. `before`: a save that carries none. */
  var LOAD_RATE = { min: 1, max: 200, def: 2, before: 5 };
  function loadRateMweMin(e) {
    var r = e && e._loadRateMweMin;
    return (typeof r === 'number' && isFinite(r) && r > 0) ? r : LOAD_RATE.def;
  }
  function clampLoadRate(v) {
    return Math.max(LOAD_RATE.min, Math.min(LOAD_RATE.max, Math.round(v)));
  }
  /* the operator's ASK. Clamped the same way the engine door clamps, so the dial cannot hold a
   * number the plant would refuse and then walk toward it for ever. */
  function dialLoad(e, mwe) {
    var v = +mwe;
    if (!isFinite(v)) v = 0;
    e._loadDialMwe = Math.max(0, Math.min(RD.turbine.TURB.mwe_rated, v));
  }
  /* an AUTOMATIC path moved the load: the dial follows, instantly, in both numbers. */
  function setLoadImmediate(e, mwe) { dialLoad(e, mwe); EN.command(e, 'load_mwe', e._loadDialMwe); }
  /* THE WALK. Called once per shell step, BEFORE the engine steps. */
  function stepLoadDial(e, dt) {
    if (e._loadDialMwe === undefined || !isFinite(e._loadDialMwe)) {
      /* a fresh plant, or a save taken before this existed: the dial IS where the machine is,
       * which is the pre-limiter state exactly */
      e._loadDialMwe = e.tb.load_target_mwe;
      return;
    }
    var gap = e._loadDialMwe - e.tb.load_target_mwe;
    if (gap === 0) return;
    /* both directions walk at the operator's loading rate — see the note above. */
    if (!(dt > 0)) return;
    if (gap < 0) {
      /* a TRIPPED turbine draws no steam (load_frac 0) and C-8, not C-7, owns its dump: there is
       * nothing for a walk to protect, so a cut lands whole — the reference resets with the trip. */
      /* THE SIMPLIFIED PWR (arcade board) keeps its own measured dial: a cut lands whole, as its spec rows were
       * measured (run_arcade_parity rows 1-5). #959's rulings name the PWR board's turbine card; the arcade board has
       * no RATE box. Declared, not decided for it — owner review on #959. */
      if (e.tb.tripped || e.simplified === true) { EN.command(e, 'load_mwe', e._loadDialMwe); return; }
      var downMwe = loadRampMweS(e) * dt;
      EN.command(e, 'load_mwe', -gap <= downMwe ? e._loadDialMwe
                                                : e.tb.load_target_mwe - downMwe);
      return;
    }
    /* a raise typed while the turbine is TRIPPED waits for LATCH (2026-12-26): the reference stays, the box keeps the number.
     * It climbed unseen until then, and the whole of it arrived at LATCH in one step (MEASURED: 100 typed, LATCH 10 min
     * later, 50 MW at once and a reactor trip on low pressure in 33 s). */
    if (e.tb.tripped) return;
    var stepMwe = loadRampMweS(e) * dt;
    EN.command(e, 'load_mwe', gap <= stepMwe ? e._loadDialMwe
                                             : e.tb.load_target_mwe + stepMwe);
  }
  /* AFTER the engine steps: if the plant itself took the load DOWN past where the limiter put
   * it — the runback is the only such path today — the ask follows it down. See the note above. */
  function syncLoadDial(e, wasMwe) {
    if (e._loadDialMwe === undefined) return;
    if (e.tb.load_target_mwe < wasMwe - 1e-9 && e.tb.load_target_mwe < e._loadDialMwe)
      e._loadDialMwe = e.tb.load_target_mwe;
  }

  /* ---- the command registries (see header). value: a mapper fn or a reason string. ---- */

  /* stuck_porv_open's severity IS the stuck fraction of the disc's travel (#408, ruled
   * 2026-08-06; `PWR_FAILURES.stuck_porv_open.severity_meta`). Absent = fully stuck, which is
   * what every injection that names no severity has always meant. */
  function stickFrac(c) {
    var s = c && c.severity;
    return (typeof s === 'number' && isFinite(s)) ? Math.max(0, Math.min(1, s)) : true;
  }
  var MAPPED = {
    /* THE #511 VALVES — real machinery behind the two diagram symbols #509 item 11 had to
     * disable. The MSIV strokes ~5 s and closing it at load trips the turbine (engine). */
    open_msiv:        function (e, c) { EN.command(e, 'msiv', true); },
    /* `cause: 'auto'` — a SCRIPTED close standing in for the plant's own isolation (start_davis_besse: "the full trip
     * at 0:58 shut the MSIVs"). Without it the engine stamps a close of an open valve 'operator', and the player who
     * pressed nothing read "MSIV SHUT — Manual" beside the list's "The MSIV shuts by itself" (critic round 1,
     * 2026-12-16). Only this value is taken; the board never sends a cause. */
    close_msiv:       function (e, c) {
      var was = e.msiv && e.msiv.open;
      EN.command(e, 'msiv', false);
      if (c.cause === 'auto' && was && e.msiv) e.msiv.cause = 'auto';
    },
    open_accumulator_valve:  function (e, c) { accValve(e, true); },
    /* `lineup: true` — A STANDING LINEUP, NOT AN OPERATOR STROKE (2026-12-11). The lock above refuses
     * the player's press at power; a start's `setup` (scenarios/start_tmi2.js) describes valves found
     * shut before the clock starts, as TMI-2's were: "At some time before this incident occurred, the
     * core flood tanks had been valved off" (NUREG/CR-1250 Vol. II Pt 2, Section II.A). Isolate only:
     * there is no lineup door for OPEN. No board control sends the key. */
    close_accumulator_valve: function (e, c) {
      if (c && c.lineup === true) { EN.command(e, 'accumulator_valve', false); return; }
      accValve(e, false);
    },
    scram:            function (e, c) { EN.command(e, 'scram', true); },
    /* THE RESET NEEDS THE RODS IN, ON EVERY PATH (#545). The engine's `reset_protection` door
     * clears the latch unconditionally, and until this guard the kernel's RODS_NOT_INSERTED
     * permissive was the ONLY thing enforcing it — so the facade reset the trip at 200/200
     * (measured), and on the ATWS path it reset with the shutdown bank fully withdrawn. The
     * guard lives HERE rather than in the engine because this is the operator's door, which
     * is where `latch_turbine` and `afwUnlatch` put theirs; the engine door stays raw for the
     * gates. The retired engine enforces the same interlock in its own `reset_rps`.
     *
     * `e.pt.reactor_trip &&` is load-bearing: an un-tripped plant sits at 200/200 and there
     * is nothing to reset, so an unconditional guard would refuse a harmless no-op (run_pwr2_
     * kernel sweeps this action against exactly that plant).
     *
     * THE DEMAND SNAP is the manual's own sentence — Manuals/03 §3.5.1, "The rods stay where
     * they are until you deliberately withdraw them". The breakers re-close with no standing
     * motion demand; without it a target latched before the trip would drive the bank the
     * instant power came back, with no press behind it. This is the one place a latched demand
     * may legitimately be cleared — everywhere else, rewriting it is the heals-itself trap. */
    reset_rps:        function (e, c) {
      var no = resetRefusal(e); if (no) throw no;
      EN.command(e, 'reset_protection', true);
      e.rodTarget = e.rodSteps; e.sdTarget = e.sdSteps;
      /* THE SIMPLIFIED PLANT'S RESET PULLS THE SHUTDOWN RODS (OWNER RULING 2026-12-16, "Go with your
       * proposals", item 3): out in ~3 s, whatever the warning says — the board has no shutdown-rod
       * control. The full PWR keeps them where they are. */
      if (e.simplified === true) EN.command(e, 'sd_target', bankSteps());
    },
    /* THE ROD DRIVE MG SETS (#903; OWNER RULING 2026-12-14, "2. A") — trip their supply, and
     * restore it. The trip is the Ginna EOP action "trip the buses feeding the rod drive
     * motor-generator sets after failure of the control rods to insert" (Ginna UFSAR ch15
     * §15.8.3.2, ML20339A101); the engine door drops both banks by gravity.
     *
     * THE RESTORE IS DECLARED, NOT SOURCED: no document in the corpus describes re-energizing
     * the MG sets. It takes the RPS reset's own rods-in permissive, refused by name with a bank
     * still falling, and leaves both demands at exactly 0, so restoring power drives nothing
     * with no press behind it. Restored WITH A FAILURE TO SCRAM STILL STANDING, the drive does
     * come back — the breakers are shut, and rod motion during an ATWS is ruled allowed
     * (OWNER RULING 2026-12-14, "1. A"); the operator can then withdraw. That is the declared
     * rule, kept. */
    trip_rod_mg:      function (e, c) { EN.command(e, 'rod_mg_trip', true); },
    reset_rod_mg:     function (e, c) {
      if (!e.rodMgTripped) return;
      if (!(e.rodSteps <= 0.5 && e.sdSteps <= 0.5)) {
        throw EN.blocked('ROD MG RESTORE BLOCKED: the rods are not at the bottom of their travel ' +
          '(control ' + e.rodSteps.toFixed(0) + ', shutdown ' + e.sdSteps.toFixed(0) + ' of ' +
          bankSteps() + ' steps). The MG sets are restored with both banks in.',
          'Wait until both rod banks are at the bottom, then press RESTORE beside Rod drive power. The power cannot be restored until then.',
          'ROD MG RESTORE BLOCKED: rods not at bottom.');
      }
      EN.command(e, 'rod_mg_trip', false);
      e.rodTarget = 0; e.sdTarget = 0;   /* on the bottom: the demand is the bottom, exactly */
    },
    /* GROUP-ROUTED since #506.3-4 (two real banks): before this, group_id was DROPPED, so
     * the board's shutdown drive silently moved the CONTROL bank. The S/M/F selection rides
     * on the command (the board's convention) and lands in the engine's rod_speed door. */
    /* SLOW, MED or FAST pressed beside the rods, before any rod moves (2026-12-25): a walkthrough reads which one is lit (`rod_groups[].speed`) */
    rod_speed:        function (e, c) { EN.command(e, 'rod_speed', c.speed); },
    rod_nudge:        function (e, c) {
      if (c.speed) EN.command(e, 'rod_speed', c.speed);
      var sd = c.group_id === 'shutdown_rods';
      var d = c.steps !== undefined ? c.steps : (c.direction > 0 ? 1 : -1);
      EN.command(e, sd ? 'sd_target' : 'rod_target', (sd ? e.sdTarget : e.rodTarget) + d);
    },
    rod_start:        function (e, c) {
      if (c.speed) EN.command(e, 'rod_speed', c.speed);
      EN.command(e, c.group_id === 'shutdown_rods' ? 'sd_target' : 'rod_hold',   /* held until rod_stop: it waits out a rod stop */
        c.direction > 0 ? bankSteps() : 0);
    },
    rod_stop:         function (e, c) {
      if (c.group_id === 'shutdown_rods') EN.command(e, 'sd_target', e.sdSteps);
      else EN.command(e, 'rod_release');
    },
    rod_stop_all:     function (e, c) {
      EN.command(e, 'rod_release');
      EN.command(e, 'sd_target', e.sdSteps);
    },
    /* THE DIAL, not the reference — the walk is in step() (see THE OPERATOR'S LOAD DIAL above). */
    /* `immediate: true` is the control layer's AUTOMATIC runback (pwr_control PWR_RUNBACKS `command`):
     * an automatic path, so it bypasses the operator's walk in both directions. No board control sends it. */
    /* the RATE box (OWNER RULINGS 2026-12-18): MWe/min, typed, whole numbers, clamped to LOAD_RATE. */
    set_load_rate:    function (e, c) {
      var v = +(c.mwe_per_min !== undefined ? c.mwe_per_min : c.value);
      if (isFinite(v)) e._loadRateMweMin = clampLoadRate(v);
    },
    set_load_target:  function (e, c) {
      var v = c.mwe !== undefined ? c.mwe : c.value;
      /* optional `mwe_per_min` (#959, 2026-12-18): RATE then LOAD in one command, so a step's single replay `cmd` can carry
       * "type 2 in RATE and 30 in LOAD". Same clamp as `set_load_rate`; the live card never issues it (the player types both). */
      if (c.mwe_per_min !== undefined && isFinite(+c.mwe_per_min)) e._loadRateMweMin = clampLoadRate(+c.mwe_per_min);
      if (c.immediate === true) setLoadImmediate(e, v); else dialLoad(e, v);
    },
    trip_turbine:     function (e, c) { EN.command(e, 'turbine_trip', true); },
    turbine_trip:     function (e, c) { EN.command(e, 'turbine_trip', true); },
    /* LATCH THE TURBINE (#551/#559, 2026-08-27) — the verb the real plant uses, and the half
     * of this pair that did not exist. Both mappers above hard-code `true`; NO key in MAPPED
     * (48) or REHOMED (16) ever passed false, `connect_grid` and `set_load_mode` are REFUSED,
     * and `clear_failure {turbine_trip}` fell off the end of its if-chain. Measured: 896
     * command/payload combinations against a tripped plant, NONE cleared `tb.tripped`. One
     * scram ended electrical generation for the session, while `load_target_mwe` read back the
     * MWe the operator typed so the board looked like it was obeying.
     *
     * [sourced] WTSM 11.3 (ML11223A295): *"If the turbine is latched (not tripped), it is
     * controlled in one of two operational modes"* — LATCHED is the plant's own word for the
     * state this command establishes, and its opposite is TRIPPED. Ginna UFSAR ch10
     * (ML20339A040): *"The defeat switch is automatically bypassed when the turbine is
     * latched."*
     *
     * IT REFUSES OUT LOUD RATHER THAN BEING OVERWRITTEN, which is the whole design. A bare
     * un-latch would be accepted and then undone on the next step by whichever of the six
     * level-holds is standing — the #509 §79 defect, where the plant agrees and nothing
     * happens. `turbineTripCauses` enumerates them and this names them back to the operator,
     * the same shape `afwUnlatch` above uses for the aux feed and safety-injection latches.
     *
     * DELIBERATELY NOT BUILT: turbine roll and generator synchronisation. WTSM 11.3 describes
     * a real sequence (latch closes the throttle and governor valves, speed control rolls the
     * machine, then load control), and this plant's turbine is binary — rpm is `tripped ? 0 :
     * rated`. Modelling the roll is #307, CLOSED and `status-deliberate` as "open by design"
     * (CURRICULUM PWR-N05). Latching puts the machine back on the line
     * *(OWNER RULING, 2026-08-27: selected "Latch = back on the line" over modelling the roll
     * and over a timed ramp — a menu selection, cited in that form)*. */
    latch_turbine:    function (e, c) {
      if (!e.tb.tripped) return;                          /* already latched — a no-op, not an error */
      var causes = EN.turbineTripCauses(e);
      if (causes.length) {
        throw EN.blocked('TURBINE LATCH BLOCKED: ' +
          causes.map(function (x) { return x.why; }).join('; and ') +
          '. Clear it and latch again.',
          causes.map(function (x) { return x.act; }).filter(function (a, i, all) { return all.indexOf(a) === i; }).join(' ') + ' Then press LATCH. ' +
            causes.map(function (x) { return x.say; }).join(' '),
          'TURBINE LATCH BLOCKED: ' + causes.map(function (x) { return x.say; }).join(' '));
      }
      EN.command(e, 'turbine_trip', false);
    },
    set_pressure_setpoint: function (e, c) { EN.command(e, 'pzr_setpoint_mpa', c.mpa !== undefined ? c.mpa : c.value); },
    /* PAYLOAD KEYS ARE THE BOARD'S, FIRST (#506.1, 2026-08-22): the board's heater panel
     * sends `power_pct` (pwr_board_wiring MANUAL/OFF/% box) — the shipped mapper read only
     * `pct`/`value`, so MANUAL, OFF and the % box all fell through to null and re-selected
     * AUTO. Same class as the #408 currency below: the command lands, does the wrong thing,
     * and no error says so. */
    set_heater:       function (e, c) {
      var p = c.power_pct !== undefined ? c.power_pct : c.pct;
      var v = p !== undefined ? p / 100 : (c.auto ? null : c.value);
      EN.command(e, 'pzr_heaters_manual', v === undefined ? null : v);
    },
    set_spray:        function (e, c) {
      var p = c.power_pct !== undefined ? c.power_pct : c.pct;
      /* `open` IS A DOCUMENTED PAYLOAD KEY and was being dropped (#537 adjacent, 2026-08-28):
       * Manuals/03's command table lists `set_spray {open}` and the Mode 1 pressure-control
       * procedure sends exactly that — which fell through to `null` and selected AUTO, so the
       * step that says "open the spray" handed control back to the controller instead. Same
       * class as the #506.1 payload-key defect three lines up, and precisely the blind spot
       * run_manual_commands names in its own header: it can check that an action EXISTS, never
       * that the plant reads the key the manual prints. */
      if (p === undefined && c.open !== undefined) p = c.open ? 100 : 0;
      var v = p !== undefined ? p / 100 : (c.auto ? null : c.value);
      EN.command(e, 'pzr_spray_manual', v === undefined ? null : v);
    },
    open_block_valve:  function (e, c) { EN.command(e, 'block_valve', true); },
    close_block_valve: function (e, c) { EN.command(e, 'block_valve', false); },
    stuck_porv_open:   function (e, c) { EN.command(e, 'porv_stick', stickFrac(c)); },
    /* THE #408 CURRENCY, both directions (2026-08-21): the board's charging/letdown SET
     * controls send `normalized` = gpm / 450,000 (pwr_board_wiring's GPM_CHARGING literal).
     * The shipped B2 mapper read that as a 0..1 pump-demand fraction, so any board setpoint
     * became ~zero flow — the control was effectively dead. Converted through the module's
     * own sourced-scaled ratings. */
    set_charging_flow: function (e, c) {
      e._plcsAuto = false;
      var gpm = (c.normalized !== undefined ? c.normalized : c.value) * 450000;
      e.cv.chargingDemand = Math.max(0, Math.min(1, gpm / RD.cvcs.CVCS.charging_max_gpm()));
    },
    /* the board sends `active` (charging AUTO/MAN panel); `enabled` kept for the old callers */
    set_cvcs_auto:     function (e, c) {
      var on = c.active !== undefined ? c.active : c.enabled;
      e._plcsAuto = on === false ? false : true;
    },
    /* THE LETDOWN COMMANDS REFUSE OUT LOUD WHILE THE 17 % LOW-LEVEL CUT STANDS. The engine's
     * `letdown` command re-lines only above the cut (pwr2_engine.js), and used to swallow the press
     * with {ok:true}: the lamps stayed dark and nothing said why. Closing (a zero demand) is never
     * refused. Quotes the INDICATED level (HR1), the way the RHR refusal quotes indicated pressure. */
    set_letdown_flow:  function (e, c) {
      var gpmL = (c.normalized !== undefined ? c.normalized : c.value) * 450000;
      refuseLetdownUnderCut(e, gpmL > 0);
      var ratedL = RD.cvcs.CVCS.charging_normal_gpm() + RD.cvcs.sealInjectionGpm();
      EN.command(e, 'letdown', gpmL / ratedL);
    },
    /* LETDOWN OPEN / SHUT (OWNER RULING 2026-12-14, row 4, "Yes" to OPEN/SHUT in place of
     * OFF/A/B/A+B). The engine keeps one fraction, and A-only and B-only were the same plant
     * under different "3 % / 4 %" labels (fact-check 2026-12-14). OPEN is the old A+B flow
     * (fraction 1), SHUT is 0. `_letdownOpen` is the selection, latched for the lamps. */
    set_letdown: function (e, c) {
      var open = c.open === true;
      refuseLetdownUnderCut(e, open);
      e._letdownOpen = open;
      EN.command(e, 'letdown', open ? 1 : 0);
    },
    /* the retired orifice-pair command, kept so an old replay or bug-report log still runs:
     * any orifice in = OPEN, the same map the save migration in loadState uses */
    set_letdown_orifices: function (e, c) {
      var open = !!(c.a || c.b);
      refuseLetdownUnderCut(e, open);
      e._letdownOpen = open;
      EN.command(e, 'letdown', open ? 1 : 0);
    },
    /* the kernel and every real caller send {rate} in ppm/s — the shipped mapper read
     * c.mode (always undefined) and landed every dose as a no-shift 'match' lineup, the
     * silent-wrong payload class (#507 wave 1). A mode payload still reaches the makeup
     * door for direct lineup selection. */
    set_boron_adjust:  function (e, c) {
      if (c.mode !== undefined) EN.command(e, 'makeup', c.mode);
      else EN.command(e, 'boron_rate', c.rate || 0);
    },
    take_boron_sample: function (e, c) { EN.command(e, 'boron_sample', true); },
    /* THE RHR ALIGN (#507 wave 2). Two REASONED refusals on the way in, both surfaced by
     * the #505 path; ISOLATE is never refused (the ruled asymmetry):
     * — the #458 shape verbatim *(OWNER RULING, 2026-08-12: "A'" — a refusal, NOT a plant
     *   interlock; the pumps are the low-head injection pumps and the message says
     *   "lineup", never "interlock"; declared Manuals/12 §12.20)*;
     * — the sourced 425 psig suction-valve permissive (WTSM 5.1), which pwr1 refuses
     *   silently and this plant refuses out loud. */
    set_rhr:           function (e, c) {
      if (c.active === false) { EN.command(e, 'rhr_align', false); return; }
      if (e.ec.hhsiRunning || e.ec.lhsiRunning) {
        /* #510 LOW: the old message claimed "(SI actuated)" — the pumps can be running on a
         * manual start with no ESFAS signal — and named "RHR pumps" for a condition that
         * also covers the high-head set. Say what is TRUE: injection pumps are running. */
        throw EN.blocked('RHR ALIGN BLOCKED: injection pumps are running (the low-head pumps ' +
          'ARE the shutdown-cooling pumps — the #458 lineup rule). Hot-leg suction ' +
          'unavailable until injection is secured.',
          'Press STOP under Safety injection first, then press ALIGN again. The cooldown system uses the same pumps as safety injection.',
          'RHR ALIGN BLOCKED: injection pumps running. Secure the ECCS first.');
      }
      /* INDICATED pressure, quoted to the player as such (#510 M-2 — HR1: the refusal used
       * to read AND quote true pressure while the P-11 guards forty lines away correctly
       * read the channel; absent means truth, the house fallback) */
      var psig = (e.ins.reading.primary_pressure !== undefined
                  ? e.ins.reading.primary_pressure : e.sys.P) * 145.038 - 14.7;
      if (psig >= RD.rhr.RHR.permissive_open_psig) {
        var openPsi = EN.boardPsi((RD.rhr.RHR.permissive_open_psig + 14.7) / 145.038), nowPsi = EN.boardPsi((psig + 14.7) / 145.038);
        throw EN.blocked('RHR ALIGN BLOCKED: RCS pressure indicates ' + psig.toFixed(0) +
          ' psig, above the ' + RD.rhr.RHR.permissive_open_psig +
          ' psig suction-valve permissive (WTSM 5.1). Depressurize below it, then align.',
          'Lower primary pressure below ' + openPsi + ', then press ALIGN again. The cooldown system cannot be connected above that ' +
          'pressure. Primary pressure reads ' + nowPsi + '.',
          'RHR ALIGN BLOCKED: RCS pressure ' + nowPsi + ', suction valve permissive ' + openPsi + '.');
      }
      EN.command(e, 'rhr_align', true);
    },
    set_dhr:           function (e, c) { MAPPED.set_rhr(e, c); },
    set_rhr_hx:        function (e, c) {
      EN.command(e, 'rhr_hx', c.fraction !== undefined ? c.fraction : (c.pct !== undefined ? c.pct / 100 : 1));
    },
    /* CIRCULATING-WATER INLET TEMPERATURE (#591 item 1, owner playtest 2026-08-30: "changing
     * condenser cooling temp didn't affect anything notably").
     *
     * IT WAS A DARK WIRE, NOT A MISSING FEATURE. `pwr2_condenser` has computed the vacuum from
     * this temperature since it was written — its own header says so ("handed warmer lake
     * water, and the backpressure follows — which is what makes the C-9 permissive something
     * the player can lose rather than something the scenario asserts") — and `cw_inlet_c` is
     * real state on the module. Nothing wrote it after `createCondenser`. This action sat in
     * REFUSED carrying the retired plant's reason, "the condenser model has CW pumps on/off
     * only", which was FALSE for this engine, and the board drew the box dark off the
     * capability flag that refusal justified. Same shape as #540 and the #507 wave-6 rows: a
     * driver documented, read, and never passed.
     *
     * MEASURED through this door, hot full power, 600 s, DT 0.02 — the sweep and the two
     * sourced C-9 crossings are in `pwr2_condenser.js` beside the range it clamps to. Payload
     * is `c` in degC, matching the board and the retired engine's command shape. */
    set_condenser_cw_temp: function (e, c) { EN.command(e, 'cw_inlet_temp', c.c); },
    /* the board sends `active` (HPI/AFW START/STOP) — reading only `running` made STOP
     * evaluate `undefined !== false` = true, so STOP STARTED the pump (#506.1, measured)
     *
     * THE PER-SYSTEM UNLATCH (#512, owner design — supersedes #509's reset-then-act):
     * the panel's own securing click IS the reset, gated by the SOURCED reset permissive —
     * WTSM 12.3.2.3 (ML11223A310): the reset circuit's time-delay relay ("usually 45 - 60
     * sec") plus, for SI, the P-4 reactor-trip contact. Inside that window the click
     * refuses out loud with the reason; after it, ONE click resets the function and
     * secures the pump EVEN WITH THE SIGNAL STILL PRESENT — the source is explicit that
     * the reset removes only the start signal, automatic re-actuation is then blocked,
     * and the operator "can ... start or stop equipment as needed". That window is what
     * makes a deliberate TMI-style termination REACHABLE (owner requirement, 2026-08-25)
     * while the first minute of a valid actuation stays protected. Starts always pass. */
    set_hpi:           function (e, c) { eccsStop(e, c); },
    set_lpi:           function (e, c) { eccsStop(e, c); },   /* the alias (pwr_control.js), same switch */
    /* THE PUMP SWITCHES ARE PER PUMP [sourced] — Ginna TS Bases B 3.3.2 (a), "one switch for
     * each pump", which pwr2_afw.js has cited since it was written and which the ENGINE has
     * always honoured with two doors (`afw`, `afw_tdafw`). THE SHELL WIRED ONLY THE FIRST
     * (#541): `afw_tdafw` was in no registry, so it threw "unknown action", and the board's
     * one AFW panel sent `set_afw` — which returned {ok:true}, cleared BOTH actuation latches
     * and secured only the motor-driven pump. Measured on a loss of offsite power, one hour
     * after the operator pressed STOP: 52,643 lbm (23,879 kg) in a shell rated for 28,186 —
     * 186.8 % of nominal, +22,107 lbm added AFTER the stop, run lamp still lit.
     *
     * `pump` selects: 'mdafw' | 'tdafw' | absent = BOTH. Absent-means-both keeps every
     * existing caller (the board's old panel, the instructor, saved missions) meaning what it
     * meant, while the new per-pump switches say which one they are. The unlatch runs ONCE for
     * either, because the actuation latch is per FUNCTION, not per pump. */
    /* ONE SELECTOR, SAVED (owner, 2026-12-23: "Shouldnt AUX FEED WATER be in AUTO when the plant is running?"). MEASURED before:
     * STOP lit at full power, and a loss of feed started the pump 0.1 s later whatever had been pressed.
     *   STOP {active:false}  stops both pumps and disarms every automatic start.
     *   AUTO {auto:true}     arms them. With main feed in service a pump started by hand goes back to standby; without it the
     *                        motor-driven pump starts on its level hold (the heatup needs it; DECLARED: a real switch has START).
     * A start by command {active:true} arms too: no lamp says STOP over a running pump. One pump named: the selector stays. */
    set_afw:           function (e, c) {
      if (c.auto === true) {
        EN.command(e, 'afw_auto', true);
        if (e.pt.afas_mdafw || e.pt.afas_tdafw) return;   /* an automatic start stands: it keeps its pumps */
        var standby = EN.mainFeedInService(e);
        EN.command(e, 'afw', !standby);
        if (standby) EN.command(e, 'afw_tdafw', false);
        return;
      }
      var on = (c.active !== undefined ? c.active : c.running) !== false;
      var p = c.pump;
      if (p !== undefined && p !== 'mdafw' && p !== 'tdafw')
        throw new Error('pwr2_shell: set_afw pump "' + p + '" — this plant has one ' +
          'motor-driven ("mdafw") and one turbine-driven ("tdafw") auxiliary feed pump.');
      if (!on) afwUnlatch(e);
      if (p !== 'tdafw') EN.command(e, 'afw', on);
      if (p !== 'mdafw') EN.command(e, 'afw_tdafw', on);
      if (on || p === undefined) EN.command(e, 'afw_auto', on);
    },
    /* THE THROTTLE (#562). `pct` is what layers/control/control_kernel.js declares as this
     * action's value field, what Blueprint/CONTEXT.md names (`afw_throttle_pct`), what the
     * manual documents and what ui/app.js's own handler sends. THIS READ ONLY `c.normalized`,
     * so `{pct: 0}` fell through to the `: 1` default, evaluated `1 > 0` = true and RE-STARTED
     * the pump — the payload-key-mismatch class from #506 and #507 wave 6, on the plant the
     * site runs. Both keys are accepted; `pct` wins because it is the declared one.
     *
     * THROTTLING IS NOT SECURING. Closing the valve leaves the pumps running, which is the
     * plant's own idiom and the reason `afwUnlatch` is NOT called here: a throttled-shut pump
     * is available to re-open instantly, and making the throttle secure the pumps would make
     * it refuse inside the actuation reset window for no physical reason. */
    set_afw_flow:      function (e, c) {
      var frac = c.pct !== undefined ? +c.pct / 100
               : c.normalized !== undefined ? +c.normalized
               : c.fraction !== undefined ? +c.fraction : 1;
      if (!isFinite(frac))
        throw new Error('pwr2_shell: set_afw_flow needs a numeric pct (0-100) or normalized (0-1).');
      EN.command(e, 'afw_throttle', frac);
    },
    /* THE FEED TRAIN (2026-08-21, pwr2_feedwater) — the old refusals retired. Payload shapes
     * are the current engine's: pct 0-120, delta_pct, {active}. */
    /* THE FEED PUMPS ARE THE SELECTOR (#605). Mode 5 and Mode 4 now boot with the main feed
     * pumps SECURED *(OWNER RULING, 2026-09-02, on the playtest note "In mode 5 it should start
     * w/ turbine tripped, SG feed off": "Feed pumps secured")*, and before this the pumps had
     * NO operator command at all — `feed_pump_a`/`feed_pump_b` were reachable only through the
     * loss_of_feedwater failure and its clear. Booting them secured with no way to start them
     * would have made the heatup unplayable, which is the half of the ruling that had to ship
     * with it.
     *
     * The board's FEED PUMPS card already carries the three-position selector this needs, so it
     * IS the control: OFF secures the pumps, AUTO and MAN start them. That reading is honest on
     * this board — OFF has always meant "no feed" to the player — and it beats a fourth pair of
     * buttons for a plant with no per-pump lineup to manage. `startPumps` is deliberately not
     * conditional: a selector moved to a running position with a dead pump train underneath it
     * is the dark-wire shape (#507 wave 6), and the FWI latch is untouched here — an isolated
     * feed train still delivers nothing, which is its own state and its own reset. */
    set_feed_pump_speed: function (e, c) { feedSelect(e, (c.pct !== undefined ? c.pct : 100) / 100, c.secure === true); },
    set_feedwater_flow:  function (e, c) { feedSelect(e, (c.pct !== undefined ? c.pct : 100) / 100, c.secure === true); },
    feed_pump_nudge:     function (e, c) {
      feedSelect(e, e.fw.feed_frac + (c.delta_pct || 0) / 100);
    },
    set_feed_coupled:    function (e, c) {
      var on = c.active !== false;
      if (on) startFeedPumps(e);
      EN.command(e, 'feed_auto', on);
    },
    isolate_feedwater:   function (e, c) {
      /* the RESTORE click is the FWI unlatch (#512, same per-system law as the stops
       * above). TWO drivers, both would re-isolate silently on the next step (#509 item
       * 5): the pt.fwi latch (hi-hi level), and the feed module's own held-SI isolation
       * (SI held 32 s — pt.fwi never latches on that path, MEASURED). While either DRIVER
       * still stands the click refuses with the cause; a standing SI latch must be
       * secured at the ECCS panel first (it is the isolation's own driver). Once clear,
       * one click resets the latch and restores. */
      if (c.active === false) {
        if (e.pt.si && e.fw.isolated) {
          throw EN.blocked('MFW RESTORE BLOCKED — feedwater is isolated by the latched ' +
            'safety injection (' + (e.pt.si_cause || 'SI') + '). Secure the ECCS first, ' +
            'then restore main feed.',
            'Press STOP under Safety injection first, then press RESTORE again. Safety injection shuts off main feed.',
            'MFW RESTORE BLOCKED: isolated on SI. Reset SI first.');
        }
        if (e.pt.fwi_lo_tavg) {
          throw EN.blocked('MFW RESTORE BLOCKED — feedwater isolation on reactor trip with low ' +
            'Tavg is standing (Tavg below the 554 °F (290 °C) setpoint with the reactor trip ' +
            'breakers open). It clears when the reactor trip is reset or Tavg recovers.',
            'Reset the reactor trip (SCRAM, once it reads PRESS TO RESET), then press RESTORE again. Main feed is shut off because the ' +
            'reactor tripped and the average coolant temperature is below 554 °F.',
            'MFW RESTORE BLOCKED: P-4 with low Tavg (554 °F). Reset the RPS or recover Tavg.');
        }
        if (e.pt.fwi) {
          var leftF = resetDelayS() - e.pt.fwi_t;
          if (leftF > 0) {
            throw EN.blocked('MFW RESTORE BLOCKED — the isolation reset permissive is not yet ' +
              'satisfied: the reset time-delay relay has ' + Math.ceil(leftF) + ' s to run ' +
              '(45-60 s class, the WTSM 12.3.2.3 logic family). Isolated on ' +
              (e.pt.fwi_cause || 'FWI') + '.',
              'Press RESTORE again in ' + Math.ceil(leftF) + ' s. The plant shut off main feed by itself, and it cannot be restored in the first minute.',
              'MFW RESTORE BLOCKED: isolation reset delay, ' + Math.ceil(leftF) + ' s remaining.');
          }
          EN.command(e, 'reset_fwi', true);   /* permissive met: reset + restore, one click */
        }
      }
      EN.command(e, 'isolate_feedwater', c.active !== false);
    },
    /* THE PUMPS BECOME UNAVAILABLE, the selectors do not move (#605, #200). Writing the
     * operator's selector meant the casualty healed itself the moment the player touched the
     * FEED PUMPS card — and since #605 gave that card a real pump start, it would have healed
     * on the first AUTO press. */
    loss_of_feedwater:   function (e, c) {
      EN.command(e, 'feed_pump_a_avail', 0); EN.command(e, 'feed_pump_b_avail', 0);
    },
    /* #510 M-12: the row is the SEAT now, not a rewrite of the operator's demand — the
     * selector and manual_frac stay put, and the clear releases the valve instead of
     * force-selecting AUTO */
    sg_overfeed:         function (e, c) { EN.command(e, 'feed_overfeed', true); },
    coast_down_pumps:  function (e, c) { EN.command(e, 'pump_trip', true); },
    stop_pump:         function (e, c) { EN.command(e, 'pump_trip', true); },
    set_steam_dump_setpoint: function (e, c) {
      EN.command(e, 'dump_pressure_setpoint_mpa', c.mpa !== undefined ? c.mpa : c.value);
    },
    /* the board's ADV buttons send `mode` ('auto'/'closed'); both command zero demand (the
     * auto setpoint logic lives in the engine) — the shell latches WHICH was chosen so the
     * AUTO and SHUT lamps can disagree (they read the same demand otherwise) */
    set_adv:           function (e, c) {
      /* MANUAL (OWNER RULINGS 2026-12-09: "Add manual % control", then "When selecting manual,
       * it could change the pressure setpoint box to whatever setting input it needs"). Ginna TS
       * Bases B 3.7.4 (ML20339A221): the ARVs "can also be remote manually operated". `{mode:
       * 'manual'}` latches the selection (with `pct`, that position; without, the demand stands);
       * a bare `{pct}` is manual too. AUTO and CLOSED zero the manual demand. In MANUAL the auto relief
       * path (1040 psig) stays in parallel (max(auto, manual) in pwr2_relief). CLOSED shuts the block
       * valve, so it holds against that too (#875, OWNER RULING 2026-12-11). */
      if (c.mode === 'manual' || (c.mode === undefined && c.pct !== undefined)) {
        e._advMode = 'manual'; EN.command(e, 'adv_block', true);
        if (c.pct !== undefined) {
          var ap = +c.pct;
          if (!isFinite(ap)) throw new Error('pwr2_shell: set_adv pct must be a number, got ' + JSON.stringify(c.pct));
          EN.command(e, 'adv_demand', ap / 100);
        }
        return;
      }
      if (c.mode === 'auto' || c.mode === 'closed') {
        e._advMode = c.mode; EN.command(e, 'adv_demand', 0);
        EN.command(e, 'adv_block', c.mode !== 'closed'); return;
      }
      /* EVERYTHING ELSE WAS SILENTLY ACCEPTED (#875) — `{mode:'isolated'}` even became the
       * published selection. Refuse by name, as set_steam_dump does (#570). */
      throw new Error('pwr2_shell: set_adv ' + JSON.stringify(c) + ' REFUSED — the modes are ' +
        'auto, manual (with pct) and closed.');
    },
    /* the dump-mode door existed in the engine all along (dump_mode: tavg/pressure/off) —
     * the refusal predated it (#506.1). 'open' stays refused: the dump is controller-driven
     * and no manual full-open lever is modeled.
     *
     * ⚠ AUTO IS TWO MODES, AND WHICH ONE IS THE TURBINE'S QUESTION (#629, 2026-09-05). Until
     * this change `auto` mapped unconditionally to 'tavg', and the consequence was that STEAM
     * PRESSURE mode was UNREACHABLE from the board on any plant not booted in it. The Mode 5
     * initial condition boots `dump_mode: 'off'`, so a player heating the plant up had no route
     * to the mode the source calls the heatup/cooldown/hot-standby mode — and the DUMP SETPOINT
     * box was an orphan on every plant a player produces. MEASURED on the heatup checklist's own
     * ride (full stack, 600x): pressing AUTO changed NOTHING — a byte-identical trace, ADV 7.6 %,
     * dumps 0.0 %.
     *
     * ⚠ THE REASON #629 GAVE FOR THAT NO-OP IS REFUTED — RE-MEASURED 2026-09-08 (#646). It read:
     * the tavg-mode turbine-trip controller only opens above `tavg_noload_c` = 557 °F (291.67 °C),
     * which is ABOVE the ATMOSPHERIC DUMP VALVE already relieving at 1040 psig / 551.6 °F, so Tavg
     * mode is a dump that never opens on a heating plant. #508 and #645 moved that anchor to
     * 547 °F (286.11 °C) — 4.2 °F (2.3 °C) BELOW the valve's 551.2 °F saturation — and the
     * ORDERING INVERTED. Same heatup ride, three lineups, cold plant to Mode 3 plus two
     * plant-hours of hands-off park (`inbox/646/heatup.js`):
     *
     *     pressure mode    547.2 °F / 1005 psig · ADV SHUT   · dumps 0.0-3.4 % ·      0 lbm vented
     *     tavg mode        547.4 °F / 1006 psig · ADV SHUT   · dumps 0.1-2.5 % ·      0 lbm vented
     *     never selected   551.6 °F / 1042 psig · ADV 8.1 %  · dumps 0.0 %     · 11,005 lbm vented
     *
     * The two modes now park 0.2 °F (0.1 °C) apart and NEITHER rides the valve. What rides it is a
     * dump left OUT OF SERVICE — which is what the Mode 5 IC boots, and what the old unconditional
     * mapping was indistinguishable from, because below 557 °F that controller had no output. So
     * the mapping below is still right and the argument it shipped with is not.
     *
     * WHAT KEEPS IT RIGHT is the source plus one thing the park cannot show: pressure mode is the
     * ONLY mode that reads the DUMP SETPOINT box, so walking that setpoint down is how a cooldown
     * is driven. Tavg mode has no setpoint to walk — it would hold the plant on the no-load knot
     * and nothing else.
     *
     * SOURCED, not chosen for convenience: WTSM 11.2 (ML11223A294) — "Tavg mode at power, steam
     * pressure mode at hot standby / startup / cooldown" (quoted in pwr2_dumpctl.js's header).
     * The TURBINE is the discriminator this plant already has for "at power" vs "not": C-8 (the
     * trip relay) is the sourced signal that auto-selects the turbine-trip controller inside
     * tavg mode, so keying the operator's AUTO selection on the same latch puts the selector
     * where the source puts the plant. On line -> 'tavg' (unchanged: every at-power initial
     * condition and `engageDefaults`' `steam_dump` channel land here exactly as before).
     *
     * MY CALL, not an owner ruling (#629 work order, 2026-09-05) — declared as such because it
     * changes what a shipped button does. What it does NOT do is add a control: there is one
     * AUTO button and it now selects the mode the plant conditions call for, which is the Q4
     * user-complexity veto answered rather than argued. */
    set_steam_dump:    function (e, c) {
      /* MANUAL (OWNER RULING 2026-12-09: "Can we make the steam dump Manual button work?") —
       * the steam-pressure controller's manual station, WTSM 11.2.2.1 (ML11223A294): "With the
       * controller in manual, the operator inputs a signal to modulate the steam dump valves
       * open to maintain the desired cooldown rate." `{mode:'manual'}` selects it, `{pct:N}`
       * (with or without the mode) sets the position demand and selects it. The board's MAN
       * press sends the PRESENT valve position as `pct`, so the transfer is bumpless — my call,
       * not a sourced one. AUTO and CLOSED leave manual with the manual demand zeroed, so a
       * later MANUAL never inherits a stale position. C-9 still gates actuation (pwr2_dumpctl). */
      if (c.mode === 'manual' || (c.mode === undefined && c.pct !== undefined)) {
        var pc = c.pct !== undefined ? +c.pct : (e.dcDrivers.manual_frac || 0) * 100;
        if (!isFinite(pc)) throw new Error('pwr2_shell: set_steam_dump pct must be a number, got ' + JSON.stringify(c.pct));
        EN.command(e, 'dump_manual_frac', pc / 100);
        EN.command(e, 'dump_mode', 'manual');
        return;
      }
      if (c.mode === 'auto' || c.mode === 'closed' || c.mode === 'pressure' || c.mode === 'tavg') {
        EN.command(e, 'dump_manual_frac', 0);
      }
      if (c.mode === 'auto') EN.command(e, 'dump_c7_reset');   /* #881: the press is also the loss-of-load reset */
      if (c.mode === 'auto') EN.command(e, 'dump_mode', e.tb.tripped ? 'pressure' : 'tavg');
      /* the explicit modes are the API for a checklist, a scenario or a gate that means ONE of
       * them — the board never sends these, and they exist so a test can say which it asserts */
      else if (c.mode === 'pressure' || c.mode === 'tavg') EN.command(e, 'dump_mode', c.mode);
      else if (c.mode === 'closed') EN.command(e, 'dump_mode', 'off');
      else if (c.mode === 'open') {
        throw new Error('pwr2_shell: set_steam_dump "open" REFUSED — there is no full-open lever. ' +
          'Press MAN and type the position (0 to 100 %) in Dump setting, or press AUTO or CLOSE.');
      }
      /* ...AND EVERYTHING ELSE USED TO FALL OFF THE END, silently accepted (#570) — the #506
       * dead-command class. Refuse by name. */
      else if (c.mode !== undefined) {
        throw new Error('pwr2_shell: set_steam_dump ' + JSON.stringify(c.mode) +
          ' REFUSED — the modes are auto, manual (with pct) and closed; the setpoint AUTO ' +
          'controls to in steam-pressure mode is set_steam_dump_setpoint.');
      }
    },
    set_instrument_failure: function (e, c) {
      /* the pwr1 instrument ids and pwr2 channel ids largely coincide (deliberately);
       * unknown ids throw inside the module, which is the behavior we want. The board's
       * advanced panel sends `instrument_id` (measured — reading only `instrument` made
       * every panel injection land on undefined and throw, #507 wave 3); the SHELL layer's
       * mirror lives in applyCommand, where `this` can reach it.
       * Wave 6: drift and dead pass THROUGH (they used to collapse to 'stuck' silently),
       * and the value rides under EITHER key — the advanced panel sends `value`, the
       * failure defs send `stuck_value`; reading only the latter dropped every typed
       * freeze-at value from the panel. */
      var id = c.instrument_id !== undefined ? c.instrument_id : c.instrument;
      if (typeof id === 'string' && BOARD_TWIN[id]) id = BOARD_TWIN[id];   /* #849 */
      /* AN UNKNOWN MODE IS REFUSED (#899): it used to fall through to 'stuck', so a typo froze
       * the channel and reported success. */
      if (['stuck', 'drift', 'noisy', 'dead', 'fail_low', 'fail_high'].indexOf(c.mode) < 0) {
        throw new Error('pwr2_shell: instrument failure mode ' + JSON.stringify(c.mode) + ' REFUSED — ' +
          'the modes are stuck, drift, noisy, dead, fail_low and fail_high');
      }
      var mode = c.mode === 'fail_low' ? 'low' : c.mode === 'fail_high' ? 'high'
               : c.mode === 'noisy' ? 'noisy' : c.mode === 'drift' ? 'drift'
               : c.mode === 'dead' ? 'dead' : 'stuck';
      var val = c.stuck_value !== undefined ? c.stuck_value : c.value;
      /* MIRROR-ONLY channels (#507 wave 6, generalised at #563 item 1): a numeric board
       * reading with no internal twin — skip the engine command (which would throw before the
       * applyCommand mirror ran) and let the mirror land it on the board layer alone. The
       * derivation, the measurement and what is deliberately still refused: boardNumericChannel
       * above. porv_indicator is one of these, not a special case any more. */
      if (!e.ins.channels[id] && boardNumericChannel(id)) return;
      EN.command(e, 'instrument_fail', { id: id, mode: mode, value: val });
    },
    clear_instrument_failure: function (e, c) {
      var cid = c.instrument_id !== undefined ? c.instrument_id : c.instrument;
      if (typeof cid === 'string' && BOARD_TWIN[cid]) cid = BOARD_TWIN[cid];   /* #849 */
      /* mirror-only — the mirror clears it. Same set as the failure side (#563 item 1); a
       * per-id clear on a channel the engine never knew about would throw on the way out. */
      if (typeof cid === 'string' && !e.ins.channels[cid] && boardNumericChannel(cid)) return;
      EN.command(e, 'instrument_restore', typeof cid === 'string' ? cid : true);
    },
    clear_all_failures: function (e, c) {
      EN.command(e, 'instrument_restore', true);
      /* EVERY ACTIVE row through its own per-id clear (#510 M-3: the old three-command
       * version left nine wave-3/4/6 levers set — a green "all clear" over a still-broken
       * plant). The list is engineActiveFailures — the SAME detection the Failures tab
       * draws — so a new casualty joins this sweep by teaching the detector and the per-id
       * clear, never by being remembered here (the hand-maintained-map trap). A blackout
       * row hides the LOOP row underneath it (the detector's replace rule), so clear the
       * blackout first and re-scan — the layered clear, #510 M-13. */
      engineActiveFailures(e).forEach(function (id) {
        if (id.indexOf('instrument:') !== 0) REHOMED.clear_failure(e, { failure_id: id });
      });
      engineActiveFailures(e).forEach(function (id) {
        if (id.indexOf('instrument:') !== 0) REHOMED.clear_failure(e, { failure_id: id });
      });
    },
    /* THE LOW-FLUX BLOCK (#507 wave 7 — the HZP startup's own action). The kernel forwards
     * set_trip_block here when ITS trips list is empty (PWR2's RPS lives in the engine);
     * the board's button uses the pwr1 id for the class. One blockable function. */
    set_trip_block: function (e, c) {
      if (c.trip_id === 'sr_high' || c.trip_id === 'sr_high_flux') {
        /* the P-6 row (OWNER RULING 2026-09-26, "B"): SR trip + detector high voltage, one lever */
        EN.command(e, 'sr_block', c.blocked !== false);
      } else if (c.trip_id === 'pr_low_setpoint' || c.trip_id === 'hi_flux_lo') {
        EN.command(e, 'low_flux_block', c.blocked !== false);
      } else if (c.trip_id === 'ir_high' || c.trip_id === 'ir_high_flux') {
        /* the other half of the startup net (#601) — the pwr1 board's id and this engine's own */
        EN.command(e, 'ir_high_block', c.blocked !== false);
      } else if (c.trip_id === 'lo_press') {
        /* the P-11 pair (#507 wave 10) — the pwr1 board's own ids for the cooldown blocks */
        EN.command(e, 'lo_press_trip_block', c.blocked !== false);
      } else if (c.trip_id === 'si_trip') {
        EN.command(e, 'si_block', c.blocked !== false);
      } else {
        throw new Error('pwr2_shell: trip block "' + c.trip_id + '" REFUSED — this RPS ' +
          'blocks the 35 % low-flux setting and the 25 % intermediate-range trip (both P-10), ' +
          'the low-pressure trip and the SI actuation (both P-11); nothing else');
      }
    }
  };

  /* REHOMED (D4 §3): the old command wrote a derived quantity; the new one sets the actuator
   * that produces it. Each entry documents the re-homing. */
  /* cold_water_injection's slider rows with the plant's own ceilings (see getProtectionConfig):
   * flow max = CVCS.charging_max_gpm(), default = Ginna's 120 gpm limiting dilution rate
   * (UFSAR §15.4.4.1) volume-scaled; boron max = CVCS.boric_acid_ppm. One derivation, two
   * callers (the menu and the engine-door clamp). */
  function cwiMeta() {
    var CVm = root.RD.pwr2.cvcs.CVCS;
    var base = root.RD.PWR_CONFIG.protection.failures.cold_water_injection.params_meta;
    return base.map(function (m) {
      var c = { key: m.key, label: m.label, unit: m.unit, min: m.min, max: m.max,
                step: m.step, default: m.default };
      if (m.key === 'flow_gpm') {
        c.max = +CVm.charging_max_gpm().toFixed(1);
        c.default = +(120 * root.RD.pwr2.cvcs.volumeScale()).toFixed(1);
      }
      if (m.key === 'boron_ppm') c.max = CVm.boric_acid_ppm;
      return c;
    });
  }

  /* the steam line break's full-scale area: Ginna's 1.4 ft2 (0.1301 m2, UFSAR ch15 §15.1.5.4.1 I —
   * "limited to the 1.4 ft2 throat area of the steam generators") blows down ONE of Ginna's two
   * generators (§15.1.5.3.1: "These four valves prevent blowdown of more than one steam generator").
   * This plant's one lumped generator is BOTH of them power-scaled (pwr2_sg mass_nominal = 2 x 85,359
   * lbm x 300/1775), so the break that empties it on Ginna's clock is twice the area: 2 x 1.4 x
   * 300/1775 = 0.473 ft2 (0.0440 m2). The 300/1775 is the pwr2_afw / pwr2_condenser POWER_SCALE.
   * [derived; critic HIGH-1 on lane/slb, 2026-12-14 — the first cut used one generator's area] */
  var SLB_FULL_M2 = 2 * 1.4 * 0.09290304 * (300 / 1775);
  /* The pump seal leak at severity 1.0. [derived] the area that passes 1.817 kg/s (28.8 gpm of cold
   * water) at full power through the CHOKED law. Until 2026-12-23 (#946) the leak followed the
   * square root of the pressure difference with 1.2e-5 m2; MEASURED on the hot_full_power plant
   * (2236 psia, 550.8 degF at the pump) that law passes SEAL_REFIT times the critical flux, so the
   * area grew by it and the leak at operating pressure did not move. */
  var SEAL_REFIT = 1.3615, SEAL_FULL_M2 = 1.2e-5 * SEAL_REFIT;

  /* THE HOLE EACH BREAK OPENS: its area at severity 1, the smallest the engine takes, and where it is. The injection, the size field on
   * the Inject Failure tab and its flow line all read this table. Sources for the areas: SLB_FULL_M2 and SEAL_FULL_M2 above,
   * the LOCA and tube rows at their injections below. */
  var HOLES = {
    large_loca:                { full_m2: 0.002, min_m2: 1e-5, node: 'cold_leg' },
    sgtr:                      { full_m2: 4.33e-4, min_m2: 1e-6, node: 'sg_primary' },
    rcp_seal_leak:             { full_m2: SEAL_FULL_M2, min_m2: 1e-6 * SEAL_REFIT, node: 'rcp' },
    steam_line_break:          { full_m2: SLB_FULL_M2, min_m2: 1e-5, inside: false },
    steam_line_break_upstream: { full_m2: SLB_FULL_M2, min_m2: 1e-5, inside: true }
  };
  function holeArea(id, sev) { return Math.max(HOLES[id].min_m2, sev * HOLES[id].full_m2); }

  /* THE SIZE FIELD OF EACH FAILURE (owner, 2026-12-26: "a fill in field and tells the range that can be entered"). The player's number
   * runs linearly from `v0` at severity 0 to `v1` at severity 1; the command and the saves keep the severity. `lo`..`hi` is what the
   * field takes, `dp` its decimals, `si` the second unit and its factor, `flow` a live flow line. */
  var IN2 = 1550.0031, CM2 = { unit: 'cm²', k: 6.4516 }, GPM_PER_KGS = 60 * 264.172 / 1000;
  function sizeMeta() {
    var B = root.RD.pwr2.break_, W = root.RD.pwr2.water, rs = EN.ROD_SPEEDS;
    function hole(id, dp, siDp, note) {
      var h = HOLES[id], v1 = h.full_m2 * IN2, u = Math.pow(10, dp);
      return { label: 'Hole size', unit: 'in²', v0: 0, v1: v1, lo: Math.max(1, Math.ceil(h.min_m2 * IN2 * u - 1e-6)) / u,
               hi: Math.round(v1 * u) / u, dp: dp, si: { unit: CM2.unit, k: CM2.k, dp: siDp }, round_hole: true, note: note, flow: true };
    }
    /* the seal leak in gallons a minute at normal operating pressure, through the break law itself (SEAL_REFIT's plant state) */
    var P = 2236 / 145.0377, h = W.h_l((550.8 - 32) / 1.8, P);
    var seal = SEAL_FULL_M2 * B.chokedFlux(h, P, B.BREAK.backpressure_mpa, B.BREAK.slip) * GPM_PER_KGS;
    var pct = { v0: 0, v1: 100, lo: 1, hi: 100, dp: 0 };
    return {
      large_loca: hole('large_loca', 2, 1),
      sgtr: Object.assign(hole('sgtr', 3, 2, 'The largest is one tube broken right through.'), { round_hole: false }),
      rcp_seal_leak: { label: 'Leak at normal pressure', unit: 'gpm', v0: 0, v1: seal, dp: 1,
        lo: Math.ceil(seal * HOLES.rcp_seal_leak.min_m2 / SEAL_FULL_M2 * 10 - 1e-6) / 10, hi: Math.round(seal * 10) / 10,
        si: { unit: 'm³/h', k: 0.2271247, dp: 2 }, flow: true },
      steam_line_break: hole('steam_line_break', 1, 0),
      steam_line_break_upstream: hole('steam_line_break_upstream', 1, 0),
      stuck_porv_open: Object.assign({ label: 'How far open it sticks', unit: '%', flow: true }, pct),
      condenser_air_leak: Object.assign({ label: 'Leak size', unit: '% of the largest' }, pct),
      stuck_pzr_heaters: Object.assign({ label: 'Heaters that stick on', unit: '% of all heaters' }, pct),
      degraded_hpi: { label: 'Injection flow that is left', unit: '% of normal', v0: 100, v1: 0, lo: 0, hi: 100, dp: 0 },
      continuous_rod_withdrawal: { label: 'Rod speed', unit: 'steps a minute', v0: rs.slow * 60, v1: rs.fast * 60,
        lo: Math.ceil(rs.slow * 60 - 1e-6), hi: Math.floor(rs.fast * 60 + 1e-6), dp: 0 }
    };
  }

  var REHOMED = {
    /* severity was a fitted leak scalar; PWR2's break takes an AREA and a LOCATION. The scale
     * [derived]: severity 1.0 = 20 cm2 (0.002 m2), the run_pwr2_coredamage class of small
     * break; location defaults to the old implicit cold leg (D4: "default to the current
     * implicit location so existing scenarios keep working"). */
    primary_leak: function (e, c) {
      refuseSecondBreak(e, c.injected_id || 'primary_leak');
      var sev = c.severity !== undefined ? c.severity : 0.5;
      EN.command(e, 'break_open', { area_m2: holeArea('large_loca', sev), node: c.node || 'cold_leg' });
    },
    /* THE OPERATOR'S PORV (2026-08-25): a real manual open demand on one valve. Until this
     * date the button was routed through the STICK lever, so "open PORV" was a failure
     * injection and the stick could never wait for a lift — see pwr2_pressurizer step 3. The
     * close is ineffective while the stick latch holds (the manual's "close_porv overridden;
     * PORV remains open"); the block valve is the operator's isolation. */
    open_porv_manual: function (e, c) { EN.command(e, 'porv_manual', true); },
    close_porv:       function (e, c) { EN.command(e, 'porv_manual', false); },
    /* grid disconnect is a load rejection: the actuator is the load target. NOT rate-limited —
     * the breaker opens, it is not a dial change — so it moves BOTH numbers in one step
     * (#624 item 24), which is also what keeps the C-7 graded ride-out reachable in free play. */
    disconnect_grid:  function (e, c) { setLoadImmediate(e, 0); },
    /* set_rcp: OFF secures the pump (the trip actuator + the SECURED display latch), ON is
     * a real motor start since #507 wave 9 (offsite-bus gated in the engine — the refusal
     * surfaces through #505's path when the grid is down) */
    /* #950 the simplified plant's PRIMARY AUTO-FILL switch (coordinator proposal 2026-12-16 on the
     * owner's words); the engine refuses it on the full PWR by name */
    set_primary_auto_fill: function (e, c) { EN.command(e, 'primary_auto_fill', c.on !== false); },
    /* #953 PRT SPRAY: no operator action since 2026-12-18 — the spray is automatic (engine
     * prt_spray_auto; the engine-level prt_spray / prt_spray_auto commands serve scripts and tests). */
    set_rcp:          function (e, c) {
      if (c.running === false) {
        EN.command(e, 'pump_trip', true);
        e._rcpSecured = true;               /* the OPERATOR stopped it — the handswitch
                                             * reads SECURED, not LOST (#200's split) */
      } else {
        EN.command(e, 'rcp_start', true);
        e._rcpSecured = false;
      }
    },
    /* the old effect name for a station blackout — REHOMED onto the real electrical state
     * (#507 wave 4); false is the old engine's recovery case */
    full_blackout:    function (e, c) {
      EN.command(e, 'station_blackout', c === false || c === 0 ? false : true);
    },
    /* the wave-6 effect names, REHOMED onto their levers (#507) */
    set_afw_block:    function (e, c) {
      /* The board's VALVE_TOGGLE sends {open:<bool>} — read it the way pwr_engine does
       * (blocked iff open === false). The old mapper read c.blocked, which no caller sends,
       * and its fallback tested the payload OBJECT (always truthy) — so every click shut the
       * valve and none reopened it (#509 item 6). */
      EN.command(e, 'afw_block', (c && c.open !== undefined ? c.open : c) === false);
    },
    block_afw:        function (e, c) { EN.command(e, 'afw_block', c !== false); },
    /* the retired engine's effect name (#530): its condenser lost its cooling outright; here
     * it is the air leak — {severity} or a bare value, false/0 seals it */
    vacuum_decay:     function (e, c) {
      var v = (c && typeof c === 'object') ? (c.severity !== undefined ? c.severity : 1.0)
            : (c === false ? 0 : (c === true || c === undefined ? 1.0 : +c));
      EN.command(e, 'condenser_air_leak', v);
    },
    degrade_hpi:      function (e, c) {
      e.ec.hhsiAvail = Math.max(0, 1 - (c && c.severity !== undefined ? c.severity : 0.5));
    },
    failed_pzr_heaters: function (e, c) { EN.command(e, 'pzr_heaters_failed', c !== false); },
    stuck_pzr_heaters: function (e, c) {
      EN.command(e, 'pzr_heaters_stuck_on', c === false ? 0 : c && c.severity !== undefined ? c.severity : 1);
    },
    failure_to_scram: function (e, c) { EN.command(e, 'scram_block', c !== false); },
    stuck_open_spray: function (e, c) { EN.command(e, 'spray_stick', c !== false); },
    rod_withdrawal_runaway: function (e, c) {
      /* #662: the drive's own band, not a fraction of travel — EN.runawayRodSpeed carries the
       * two sources. One derivation, two callers (this REHOMED effect name and the casualty
       * row below); they used to be two copies of the same arithmetic. */
      EN.command(e, 'rod_runaway',
                 EN.runawayRodSpeed(c && c.severity !== undefined ? c.severity : 0.5));
    },
    /* the old command toggled a discrete pump; PWR2's actuator is charging DEMAND — OFF is
     * demand 0 in manual, ON restores nothing by itself (dial a flow or re-select AUTO).
     * The shell latches the selection so the AUTO/MAN/OFF lamps can read it (#506.1). */
    set_charging_pump: function (e, c) {
      var on = (c.running !== undefined ? c.running : c.active) !== false;
      e._chargingPumpOn = on;
      if (!on) { e._plcsAuto = false; e.cv.chargingDemand = 0; }
    },
    inject_failure:   function (e, c) {
      /* the INSTRUMENT rows are data-driven off the pwr defs (type/instrument_id/mode/
       * stuck_value ride through the keep-list by reference); the shell-layer mirror is
       * applied in applyCommand (#507 wave 3) */
      var def = root.RD.PWR_CONFIG && root.RD.PWR_CONFIG.protection &&
                root.RD.PWR_CONFIG.protection.failures &&
                root.RD.PWR_CONFIG.protection.failures[c.failure_id];
      if (def && def.type === 'instrument') {
        MAPPED.set_instrument_failure(e, { instrument_id: def.instrument_id,
          mode: def.mode, stuck_value: def.stuck_value !== undefined ? def.stuck_value : c.stuck_value });
      }
      /* ARMS the latch (owner design, 2026-08-25): the valve stays shut until the plant or
       * the operator lifts it, then it never reseats — pwr2_pressurizer step 3 */
      else if (c.failure_id === 'stuck_porv_open') EN.command(e, 'porv_stick', stickFrac(c));
      else if (c.failure_id === 'primary_leak') REHOMED.primary_leak(e, c);
      else if (c.failure_id === 'rcp_trip') {
        EN.command(e, 'pump_trip', true);
        /* #671: the SEAT, same precedent as #551's turbine row (:1743). `sys.pumpTripped`
         * alone cannot tell this casualty from a LOOP/blackout trip or the operator's own
         * stop_pump/set_rcp OFF (all three set the same flag) — inferring the casualty from
         * that shared state would never fire once any of those held it first. */
        e._rcpTripInjected = true;
      }
      else if (c.failure_id === 'turbine_trip') EN.command(e, 'turbine_trip_failed', true);
      else if (c.failure_id === 'loss_of_feedwater') {
        MAPPED.loss_of_feedwater(e, c);
        /* #785: the SEAT, same precedent as #671's rcp_trip (:1046). The detector used to read
         * `fw.pumpA`/`fw.pumpB` — the operator's RUN flags (#605, #200) — while this injection
         * deliberately leaves them alone and zeroes `fw.pumpAAvail`/`pumpBAvail` instead, so an
         * injected LOFW (Loss Of FeedWater) never appeared in the failures list, and the board's
         * own FEED PUMPS OFF (`set_feedwater_flow {pct:0, secure:true}`, which DOES clear
         * pumpA/pumpB) filed a casualty nobody injected. MEASURED before the fix: inject ->
         * getActiveFailures() [], power 99.6 -> 0.1 %, plant trips on SG level; FEED PUMPS OFF
         * with no injection -> ["loss_of_feedwater"]. */
        e._lofwInjected = true;
      }
      /* #507 wave 3 — the rows PWR2's existing machinery honestly injects */
      else if (c.failure_id === 'sg_overfeed') MAPPED.sg_overfeed(e, c);
      else if (c.failure_id === 'loss_of_offsite_power') {
        /* the REAL sourced LOOP since #507 wave 4 *(OWNER RULING, 2026-08-22: "Full LOOP +
         * clear" — selected from options I wrote)*: nonvital buses die (RCPs, main feed,
         * condensate/CW), the diesels carry the vital loads, the AFW pumps auto-start
         * (ch10), and the row is clearable — the grid coming back. RCPs stay tripped. */
        EN.command(e, 'offsite_power', false);
      }
      else if (c.failure_id === 'station_blackout') {
        /* the LOOP the diesels did not answer (WTSM 5.7.5) — everything above plus the
         * vital loads; the steam-driven TDAFW pump is the sourced survivor */
        EN.command(e, 'station_blackout', true);
      }
      else if (c.failure_id === 'loss_of_condenser_vacuum') EN.command(e, 'cw_pumps', false);
      /* the SLOW loss (#530): air in-leakage the ejectors cannot keep up with — pwr2_condenser */
      else if (c.failure_id === 'condenser_air_leak')
        EN.command(e, 'condenser_air_leak', c.severity !== undefined ? c.severity : 1.0);
      else if (c.failure_id === 'degraded_hpi') {
        /* LATENT DEFECT FIXED (#507 wave 6): wave 3 wrote e.ec.avail, which NOTHING in the
         * physics reads — stepECCS consumes hhsiAvail (pwr2_eccs.js) — so the row was inert
         * on flow through two green gate runs. The regression probe now measures the flow. */
        e.ec.hhsiAvail = Math.max(0, 1 - (c.severity !== undefined ? c.severity : 0.5));
      }
      else if (c.failure_id === 'large_loca') {
        REHOMED.primary_leak(e, { severity: c.severity !== undefined ? c.severity : 1.0,
                                  injected_id: 'large_loca' });
        /* #671: TAG the break with the catalog id that opened it. A plain `primary_leak`
         * injection (no catalog def, menu-invisible — see the `keep` comment at ~:1498) lands
         * on the same cold_leg node with the same area formula, so the node alone cannot
         * tell them apart; the detector below reads this to report the id the Failures tab
         * row is actually keyed on. */
        if (e.brk) e.brk.injected_id = 'large_loca';
      }
      else if (c.failure_id === 'steam_line_break' || c.failure_id === 'steam_line_break_upstream') {
        /* THE STEAM LINE BREAK (owner ruling 2026-12-14). One physics, two LOCATIONS: the plain id
         * is downstream of the MSIV, outside containment (the valve stops it); `_upstream` is
         * inside containment between the generator and the valve (nothing stops it). Severity
         * 1.0 = Ginna's analysed 1.4 ft2 break on one of two generators, scaled to this plant's one (SLB_FULL_M2). One break at a time: re-injecting
         * the same id is the slider; the other location is refused, not silently moved. */
        var inside = c.failure_id === 'steam_line_break_upstream';
        if (e.slb && e.slb.inside !== inside) {
          throw EN.blocked('BREAK BLOCKED: one steam line break at a time, and one is already open ' +
            (e.slb.inside ? 'inside containment' : 'downstream of the MSIV') + '. Clear that failure first.',
            'Clear the open steam line break first. Only one can be open at a time, and this one is ' +
            (e.slb.inside ? 'inside containment' : 'outside containment') + '.',
            'BREAK BLOCKED: steam line break already open ' + (e.slb.inside ? 'inside containment' : 'downstream of the MSIV') + '.');
        }
        var sevB = c.severity !== undefined ? c.severity : 0.3;
        EN.command(e, 'steam_break', { area_m2: holeArea(c.failure_id, sevB), inside: inside });
      }
      else if (c.failure_id === 'rcp_seal_leak') {
        /* [derived] scale, MEASURED: two thirds of SEAL_FULL_M2 leaks ~1.2 kg/s at operating pressure
         * against the sourced-scaled 1.85 kg/s max charging — holdable with margin, the row's
         * teaching point. ⚠ #894, re-measured 2026-12-18 with the four fan coolers: 40 % holds
         * containment (15.86 psia at 3 h, no SI); 100 % trips SI at 7-8 h and its pressurizer
         * level falls to 19.5 % at 30 min, past what charging holds — the numbers are in
         * pwr_control.js's catalog row. Wave 6: the SLIDER IS HONORED (wave 3 discarded it — a rendered
         * control that did nothing); linear in area, and sev 1.0 sits at the edge of what charging can carry. */
        refuseSecondBreak(e, 'rcp_seal_leak');
        var sevS = c.severity !== undefined ? c.severity : 2 / 3;
        EN.command(e, 'break_open', { area_m2: holeArea('rcp_seal_leak', sevS), node: 'rcp' });
        e.brk.choked = true;   /* marks the refitted area, so loadState can tell an older save's */
      }
      /* ---- the wave-6 rows (#507): each an engine lever, each with its own probe ---- */
      else if (c.failure_id === 'afw_failure') {
        EN.command(e, 'afw_block', true);
        /* #787: the SEAT, same precedent as #785's `_lofwInjected` and #671's `_rcpTripInjected`
         * (:1046, :1059). `eng.aw.blocked` cannot tell this casualty from the board's own AFW
         * (Auxiliary FeedWater) block valve — an ordinary VALVE_TOGGLE at
         * ui/diagram/board/pwr_board_wiring.js:2706, reachable via `set_afw_block`/`block_afw` —
         * which sets the SAME flag through the SAME `afw_block` command. MEASURED before the
         * fix: `set_afw_block {open:false}` with no injection -> getActiveFailures()
         * ["afw_failure"]; reopening -> []. The TMI-2 (Three Mile Island Unit 2) walkthrough has
         * the player close and reopen this exact valve, so every normal use of it filed a
         * casualty against the player. */
        e._afwFailureInjected = true;
      }
      else if (c.failure_id === 'failure_to_scram') EN.command(e, 'scram_block', true);
      else if (c.failure_id === 'failed_pzr_heaters') EN.command(e, 'pzr_heaters_failed', true);
      else if (c.failure_id === 'stuck_pzr_heaters')
        EN.command(e, 'pzr_heaters_stuck_on', c.severity !== undefined ? c.severity : 1);
      else if (c.failure_id === 'stuck_open_spray') EN.command(e, 'spray_stick', true);
      else if (c.failure_id === 'continuous_rod_withdrawal') {
        /* THE RATE IS A SPEED THE DRIVE CAN RUN AT (#662) — severity across ROD_SPEEDS'
         * slow→fast band, sourced in EN.runawayRodSpeed (NRC HRTD ML11216A094 Transients
         * 5.22/5.23: *"Rod control system controller failure withdraws bank D rods at 72
         * steps/min"*). Since #668 severity 1.0 lands EXACTLY on that sourced 72, because the
         * drive's own fast setting is now the sourced maximum rather than 12.25 % under it —
         * no edit here, which is what reading the band off ROD_SPEEDS bought.
         * It replaces a fraction-of-travel scaling of the retired engine's
         * fine-step ceiling that ran 495 steps/min at severity 0.5. NOTE: the shipped
         * hot-full-power IC parks the bank fully out, so the failure only has travel on a
         * plant whose rods are inserted — declared, not hidden. */
        EN.command(e, 'rod_runaway', EN.runawayRodSpeed(c.severity));
      }
      else if (c.failure_id === 'sgtr') {
        /* A break AT the sg_primary node — the facade routes it into the SECONDARY with the
         * SG's own backpressure (#507 wave 5). Severity is the sourced slider's fraction of
         * a FULL double-ended rupture. THE AREA IS [UNVERIFIED]: no SG tube geometry document
         * is in any lane's corpus (find_source.js verdict, 2026-08-22), so a typical
         * Westinghouse tube is declared *(OWNER RULING, 2026-08-22: "Declare UNVERIFIED" —
         * a selection from options I wrote)* — 0.75 in OD x 0.048 in wall, ID 0.654 in,
         * double-ended = 2 x pi/4 x ID^2 = 4.33e-4 m2. The break location is SOURCED:
         * "located at the top of the tube sheet on the outlet (cold leg) side" (§15.6.3) —
         * sg_primary is that side of the loop. MEASURED at full severity: 51.8 kg/s initial
         * (#510 M-15: this line shipped saying "~47", understating its own measurement in a
         * way that flattered the anchor). The "1982 Ginna event ~48 kg/s" comparison is
         * ⚠ [recalled] UNVERIFIED — no document in any lane's corpus carries the event's
         * flow figure (find_source.js verdict, 2026-08-24); the break model's declared ~2x
         * subcooled overstatement (pwr2_break.js) is the honest error bar either way. */
        refuseSecondBreak(e, 'sgtr');
        var sevT = c.severity !== undefined ? c.severity : 0.4;
        EN.command(e, 'break_open', { area_m2: holeArea('sgtr', sevT), node: 'sg_primary' });
      }
      /* INDICATOR ONLY (owner ruling 2026-10-10, pwr_control.js): no polisher model, so the
       * engine has nothing to break. The board reads the control layer's active_failures. */
      else if (c.failure_id === 'condensate_polisher_trip') { /* accepted; no plant effect */ }
      /* RETIRED (#933): it failed the turbine-trip reactor trip, which no longer exists. An old
       * script's inject is accepted and does nothing. */
      else if (c.failure_id === 'anticipatory_trip_failure') { /* accepted; no plant effect */ }
      /* COLD WATER INJECTION (owner request 2026-12-09): the three settings, clamped to the
       * catalog's own bounds (the kernel clamps too; this is the engine-door copy for a caller
       * that comes straight here). A re-inject replaces the settings and keeps the running
       * total. US units at the door (the slider's), SI inside pwr2_cvcs.coldWaterStream. */
      else if (c.failure_id === 'cold_water_injection') {
        var metaC = cwiMeta(), p = c.params || {}, prevC = e.cwi || {}, cw = {};
        metaC.forEach(function (m) {
          var v = p[m.key] != null ? +p[m.key] : NaN;
          if (!isFinite(v)) v = isFinite(prevC[m.key]) ? prevC[m.key] : m.default;
          cw[m.key] = Math.max(Math.min(m.min, m.max), Math.min(Math.max(m.min, m.max), v));
        });
        cw.injected_kg = prevC.injected_kg || 0;
        e.cwi = cw;
      }
      else throw new Error('pwr2_shell: failure "' + c.failure_id + '" REFUSED — not in ' +
        'PWR2\'s failure set yet (PORV stick, primary leak, instrument failures exist)');
    },
    clear_failure:    function (e, c) {
      var def = root.RD.PWR_CONFIG && root.RD.PWR_CONFIG.protection &&
                root.RD.PWR_CONFIG.protection.failures &&
                root.RD.PWR_CONFIG.protection.failures[c.failure_id];
      if (def && def.type === 'instrument') {
        /* mirror-only channels (#507 wave 6): the internal table cannot host porv_indicator,
         * so its restore — like its injection — is the applyCommand mirror's alone */
        var rid = BOARD_TWIN[def.instrument_id] || def.instrument_id;   /* #849 */
        if (e.ins.channels[rid]) {
          EN.command(e, 'instrument_restore', rid);
        }
      }
      else if (c.failure_id === 'stuck_porv_open') EN.command(e, 'porv_stick', false);
      else if (c.failure_id === 'steam_line_break' || c.failure_id === 'steam_line_break_upstream') {
        /* only the location that IS open closes (the #895 rule) */
        if (e.slb && e.slb.inside === (c.failure_id === 'steam_line_break_upstream'))
          EN.command(e, 'steam_break', false);
      }
      else if (c.failure_id === 'primary_leak' || c.failure_id === 'large_loca' ||
               c.failure_id === 'rcp_seal_leak' || c.failure_id === 'sgtr') {
        /* only the break that IS open closes (#895): clearing a tube rupture nobody injected used
         * to shut a LOCA. */
        if (sameBreak(openBreakId(e), c.failure_id)) EN.command(e, 'break_close', true);
      }
      else if (c.failure_id === 'loss_of_feedwater') {
        EN.command(e, 'feed_pump_a_avail', 1); EN.command(e, 'feed_pump_b_avail', 1);
        /* #785: unset the SEAT only — the run flags (`fw.pumpA`/`pumpB`) are the operator's, and
         * this clear does not touch them, same rule as rcp_trip's clear one block down. */
        e._lofwInjected = false;
      }
      /* #671: unset the SEAT only — do NOT restart the pump. `pump_trip` is unconditional and
       * shared with the operator's own stop_pump/set_rcp OFF, and the real restart (rcp_start)
       * is gated on live offsite power; auto-restoring here would either throw on a dead bus
       * or silently un-secure a pump the operator (or a standing LOOP/blackout) independently
       * stopped. Same rule the LOOP/blackout clears already follow one function up (:1055 "the
       * operator restarts with rcp_start") — the board's rcp-run handler (ui/app.js) already
       * follows this clear with a real set_rcp {running:true}, which stays the restart path. */
      else if (c.failure_id === 'rcp_trip') e._rcpTripInjected = false;
      else if (c.failure_id === 'sg_overfeed') EN.command(e, 'feed_overfeed', false);
      else if (c.failure_id === 'loss_of_condenser_vacuum') EN.command(e, 'cw_pumps', true);
      /* seals the leak; the ejectors draw the blanket down at their own (fitted) pace (#530) */
      else if (c.failure_id === 'condenser_air_leak') EN.command(e, 'condenser_air_leak', 0);
      /* #551: this row fell off the end of the chain — the instructor could inject a turbine
       * trip and neither clear it nor see it listed. Clearing it LATCHES the machine, and it
       * goes through the same permissive as the operator's own command: a clear that silently
       * failed because something else was holding the trip would be the original defect wearing
       * an instructor's hat. */
      else if (c.failure_id === 'turbine_trip') {
        EN.command(e, 'turbine_trip_failed', false);
        if (EN.turbineTripCauses(e).length === 0) EN.command(e, 'turbine_trip', false);
      }
      else if (c.failure_id === 'degraded_hpi') e.ec.hhsiAvail = 1;
      else if (c.failure_id === 'cold_water_injection') { e.cwi = null; e._cwiKgs = 0; }
      else if (c.failure_id === 'afw_failure') {
        EN.command(e, 'afw_block', false);
        /* #787: unset the SEAT only — leaves the operator's own valve position untouched, same
         * rule as loss_of_feedwater's and rcp_trip's clears above. If the operator independently
         * blocked the valve by hand, this clear (correctly) reopens it too, same as the
         * pre-#787 behavior, because `afw_block` is one lever shared by both. */
        e._afwFailureInjected = false;
      }
      else if (c.failure_id === 'failure_to_scram') EN.command(e, 'scram_block', false);
      else if (c.failure_id === 'failed_pzr_heaters') EN.command(e, 'pzr_heaters_failed', false);
      else if (c.failure_id === 'stuck_pzr_heaters') EN.command(e, 'pzr_heaters_stuck_on', 0);
      else if (c.failure_id === 'stuck_open_spray') EN.command(e, 'spray_stick', false);
      else if (c.failure_id === 'continuous_rod_withdrawal') EN.command(e, 'rod_runaway', 0);
      /* the grid comes back (#507 wave 4). The buses re-energize; the RCPs stay tripped
       * until the OPERATOR restarts them (rcp_start — real since wave 9) and every selector
       * sits where it was left — recovery gives the plant back, it does not re-line it up. */
      else if (c.failure_id === 'loss_of_offsite_power') EN.command(e, 'offsite_power', true);
      else if (c.failure_id === 'station_blackout') EN.command(e, 'station_blackout', false);
      /* clearing an unknown failure is a no-op: there is nothing to clear */
    }
  };

  /* REFUSED: the machinery does not exist in PWR2. A refusal THROWS with its reason —
   * a command that silently does nothing reads exactly like a plant that survived it
   * (the same rule pwr2_instruments applies to misspelled failures). */
  var REFUSED = {
    open_porv:        'the PORV is its controller\'s; the operator path is open_porv_manual / close_porv (porv_manual, one valve) and the block valve',
    open_pzr_safety:  'code safeties are spring-loaded metal with no lever — deliberate (§55)',
    close_pzr_safety: 'code safeties are spring-loaded metal with no lever — deliberate (§55)',
    set_load_mode:    'one dispatch mode exists (operator load target); Follow/Disconnected are the old engine\'s',
    /* #551: this text's recipe named an action that DID NOT EXIST for as long as the refusal
     * did — "un-trip the turbine" had no command behind it anywhere in the tree, so the one
     * message telling the player what to do instead sent them hunting the board for a control
     * that was never built. `latch_turbine` exists now and the recipe is true; the verb is the
     * plant's own (WTSM 11.3: "if the turbine is LATCHED (not tripped)"). */
    connect_grid:     'reconnection is three real commands, not one synthetic verb: reset_rps, latch_turbine, set_load_target',
    set_adv_setpoint: 'the ADV auto setpoint is a sourced constant (1040 psig, §48); only demand is an operator lever',
    set_sr_detector:  'the SR detector high voltage goes with the SR trip block at P-6 — use the TRIP BLOCKS panel (set_trip_block sr_high)',
    set_condensate_pump: 'no discrete condensate pump lever — the feed train (pwr2_feedwater) models the pumps as the feed module\'s own A/B pair',
    set_containment_spray: 'containment spray is modelled but automatic only — no operator command (registered static)',
    set_ctmt_fans:    'the fan coolers are modelled but automatic only — no operator command (registered static)',
    set_ctmt_recombiners: 'recombiners are unmodeled (registered static)',
    set_steam_demand: 'the turbine is dispatched by load target only',
    /* open/close_msiv and open/close_accumulator_valve moved to MAPPED at #511 — the MSIV
     * and the accumulator are real machinery now */
    stuck_control_rod: 'one lumped bank; a single stuck rod has no representation'
    /* secondary_depressurize(_upstream) retired 2026-12-14: the steam line break is the
     * catalog rows steam_line_break / steam_line_break_upstream (inject_failure) */
    /* vacuum_decay moved to REHOMED at #530 — the condenser air leak is the lever now */
  };

  /* #851: the service seed reaches the engine's own per-channel instrument noise (the RPS reads
   * these), not only the reused board layer. A caller's explicit opts.instruments.seed wins. */
  function engineOpts(opts) {
    if (opts.seed === undefined || opts.seed === null) return opts;
    return Object.assign({}, opts, { instruments: Object.assign({ seed: opts.seed }, opts.instruments || {}) });
  }

  function PWR2Engine(opts) {
    opts = opts || {};
    this._opts = opts;                         /* reset() rebuilds with THESE (#502 — it used
                                                * to pass {}, silently dropping the seed) */
    this.eng = EN.createEngine(engineOpts(opts));
    this.schema = 'pwr2-1.0';
    this._ts = EN.step(this.eng, 0.02);        /* prime: one step so every consumer has a state */
    /* the REUSED shell instrument layer (see header). Requires the pwr1 files loaded — the
     * parallel-phase shell loads both engines; a standalone harness must too, or say why not. */
    if (root.RD.PWRInstruments && root.RD.PWR_CONFIG) {
      this.instruments = new root.RD.PWRInstruments(root.RD.PWR_CONFIG, opts.seed);
      /* THE CHANNEL CURRENCY OVERRIDE (#510 LOW): rod_limit_margin's shared range top is
       * pwr1's 912 FINE steps (4 per step); this bank's own 0..200 steps ARE the currency
       * here, so the no-limit reading and the rail ceiling are 200 — the same physical
       * number, the #500 override pattern, copied so the shared table is untouched. */
      this.instruments.specs = Object.assign({}, this.instruments.specs, {
        rod_limit_margin: Object.assign({}, this.instruments.specs.rod_limit_margin,
                                        { range: [0, bankSteps()] }),
        /* ONE NAME ADDED TO THE STATUS LIST (#571), the same copy-don't-touch pattern.
         * `_copyStatus` reads ONLY this array — `this.reading[st[i]] = ex[st[i]]` — so a key
         * `_instrExtras` publishes but the list does not name never reaches the reading at all.
         * MEASURED when this was first written against the SHARED list: the permissive read
         * `undefined`, `crossed(undefined, 'is_true')` is FALSE, and every reset was refused
         * including the ordinary post-scram one. A silent-undefined that reads as a working
         * interlock, which is why it is worth the two lines to keep the array explicit.
         * PWR1 is deliberately untouched: it needs no such instrument, because on that plant
         * the kernel's own `config.trips` loop supplies this refusal. */
        status: (this.instruments.specs.status || []).filter(function (k) {
          return k !== 'above_p9';   /* PWR2 has no P-9 (#933); the shared list is the retired engine's */
        }).concat(['no_trip_signal_standing', 'otdt_rod_stop', 'opdt_rod_stop'])
      });
      /* reset() PRIMES the lag buffers from truth — update() alone leaves the linear-lag
       * branch integrating from undefined (measured: every reading NaN) */
      this.instruments.reset(this._ts, this._instrExtras());
      this.instruments.update(this._ts, 0.02, this._instrExtras());
      // #769: engine.seed used to be a silent `undefined` — the seed was consumed by the
      // instrument constructor and never stored on the engine. Read back the EFFECTIVE
      // seed (post-defaulting: PWRInstruments falls through `(seed >>> 0) || 0x9E3779B9`
      // on a falsy seed) rather than opts.seed, so this is never a second, differently-wrong
      // number.
      this.seed = this.instruments.seed;
    } else {
      throw new Error('pwr2_shell: RD.PWRInstruments/RD.PWR_CONFIG not loaded — the shell ' +
        'class REUSES the published instrument layer (D4) and cannot honestly run without it');
    }
  }

  PWR2Engine.prototype.step = function (dt) {
    /* THE OPERATOR'S LOAD DIAL WALKS HERE, on the control side of the engine door — see the
     * long note over `stepLoadDial`. Before the step, so the turbine draws steam for the
     * reference the operator's ramp has actually reached; after it, the dial follows any
     * AUTOMATIC cut (the runback) down. */
    stepLoadDial(this.eng, dt);
    var loadWas = this.eng.tb.load_target_mwe;
    this._ts = EN.step(this.eng, dt);
    syncLoadDial(this.eng, loadWas);
    this.eng._loadWasMwe = loadWas;
    this.instruments.update(this._ts, dt, this._instrExtras());
    return this._ts;
  };

  /* The extras dict pwr_instruments derives its STATUS passthroughs and derived channels
   * from. _copyStatus reads ONLY this dict — for months of the parallel phase the shell
   * passed {}, so all 35 status readings (rcp_running, afw_pump_running, msiv_open,
   * condensate_pump_running…) were undefined and the board's every status word defaulted:
   * the RCP handswitch lit OFF over a running pump, AUX FEED read SECURED, the polisher
   * STANDBY. 21 of the 35 names are contract fields the B1 shim already emits — those pass
   * through verbatim. The rest are computed here from the same sources the class's other
   * surfaces use, or are honest constants for hardware PWR2 does not model. */
  /* THE CONSTANT HALF OF THE EXTRAS (#935 item 7). The two setpoint equations and the level
   * program never change, and were rebuilt as three fresh closures plus an object every physics
   * step. Built once, on first use (the protection module is loaded by then, as it always was at
   * call time); `delta_t_rated_c` is still read from the sources each call. Every reader
   * (pwr_instruments' _levelDev / _deltaTChannels) calls these and keeps nothing. */
  var _otdtForm = null;
  function levelProgramPct(tavg_c) {
    return 100 * root.RD.pwr2.pressurizer.levelProgram(tavg_c);
  }
  function otdtForm() {
    if (!_otdtForm) {
      var OT = root.RD.pwr2.protection.OTDT, PSIA = root.RD.pwr2.protection.PSIA_PER_MPA;
      _otdtForm = {
        delta_t_rated_c: 0,
        otSp: function (tavg_c, p_mpa) {
          return OT.k1 + OT.k2_per_psi * (p_mpa * PSIA - OT.p_ref_psia)
                       - OT.k3_per_f * ((tavg_c * 9 / 5 + 32) - OT.t_ref_f);
        },
        opSp: function (tavg_c) {
          return OT.k4 - OT.k6_per_f * ((tavg_c * 9 / 5 + 32) - OT.t_ref_f);
        }
      };
    }
    _otdtForm.delta_t_rated_c = root.RD.pwr2.sources.DESIGN.dt_c;
    return _otdtForm;
  }

  PWR2Engine.prototype._instrExtras = function () {
    /* ONE EXTRAS DICT AND ONE FAILED-READINGS DICT PER ENGINE, refilled in full every call (#935
     * item 7). Safe because the layer reads `extras` inside the call that was handed it and keeps
     * only `failed_readings`, which it re-takes on the next update; a status name the true state
     * lacks is written as undefined, which `_copyStatus` reads exactly as an absent key. */
    var e = this.eng, ts = this._ts, ex = this._exScratch || (this._exScratch = {});
    /* the readings of FAILED plant transmitters, for the gauges to show (#899) */
    var fr = this._frScratch || (this._frScratch = {}), k;
    if (this._frHas) { for (k in fr) delete fr[k]; this._frHas = false; }
    var fl = e.ins.failure;
    for (k in fl) if (Object.prototype.hasOwnProperty.call(fl, k) && fl[k]) {
      fr[TWIN_OF_INTERNAL[k] || k] = e.ins.reading[k];   /* #849: the board id shows its transmitter */
      this._frHas = true;
    }
    ex.failed_readings = fr;
    var st = this.instruments.specs.status;
    for (var i = 0; i < st.length; i++) ex[st[i]] = ts[st[i]];
    ex.rps_scrammed = ts.scrammed === true;
    /* the MG set supply breaker position (#903) — a switch-state lamp, like rcp_running below */
    ex.rod_mg_tripped = e.rodMgTripped === true;
    /* the breaker, as ts.pump_running reads it */
    ex.rcp_running = !e.sys.pumpTripped;
    /* SECURED vs LOST is a real distinction since #507 wave 9: the operator's set_rcp OFF
     * latches secured; a trip that arrived any other way (casualty, LOOP) reads LOST */
    ex.rcp_secured = e._rcpSecured === true && e.sys.pumpTripped === true;
    ex.steam_demand_low = ts.turbine_tripped === true || (ts.steam_flow_normalized || 0) < 0.05;
    /* LIVE since #507 wave 8 — the RIL consumers: rod_at_limit feeds ROD LIMIT LO-LO,
     * rod_limit_margin feeds ROD LIMIT LO (in THIS bank's steps; the alarm row's setpoint
     * is overridden to the sourced RIL+10 in this currency — see getProtectionConfig) */
    ex.rod_at_limit = e._rodAtLimit === true;
    ex.rod_limit_margin = e._rodLimitMargin === undefined ? bankSteps() : e._rodLimitMargin;
    /* THE HIGH END OF THE SAME BANK (#752) — the control bank on its TOP stop, which is the
     * half of the travel nothing on this board has ever indicated. The two lines above are
     * the INSERTION limit; this one says the operator has no rod authority left in the
     * withdraw direction. See the ROD BANK FULL OUT row in layers/control/pwr_control.js for
     * why this plant annunciates a position a real board treats as normal.
     *
     * `e.rodSteps`, RAW, against `bankSteps()` — the SAME predicate the refused-press flash
     * uses (`rodPressRefused` in pwr_board_wiring.js: `position_pct >= 100`, and position_pct
     * is `100 * e.rodSteps / bankSteps()` unrounded). They must agree: a press crossed out in
     * red while the annunciator is dark, or lit while the press still moves the bank, is the
     * board disagreeing with itself about the same fact. NOT the shell's `steps`, which is
     * `Math.round(e.rodSteps)` and reads 627 with half a step of travel still there.
     *
     * The equality is EXACT and that is measured, not assumed: driven out in 10-step nudges
     * from hot_full_power, `e.rodSteps === bankSteps()` is true (627 === 627) — the drive
     * clamps its target at BANK() and the last move lands on it, so no epsilon is needed and
     * none is added, because an epsilon here would light the lamp over travel that remains.
     *
     * THE CONTROL BANK ONLY, BY RULING *(OWNER RULING, 2026-09-14: "Do not alarm or color
     * code the shutdown bank since it's used differently")*. The shutdown bank is parked
     * fully withdrawn by design — Ginna Tech Spec Bases (ML20339A221): it *"is maintained
     * either in the fully inserted or fully withdrawn position"* — and measures 627/627 in
     * four of the six initial conditions (hot_full_power, 50_percent, low_power,
     * hot_zero_power), so a row on it would stand through normal operation: a nuisance alarm
     * that annunciates correct practice, which is worse than the silence it would replace. */
    ex.rod_at_max_travel = e.rodSteps >= bankSteps();
    /* BOTH BANKS (#545). The retired engine has had this right since #75 —
     * `this.rod_groups.every(g => g.position_pct <= RODS_IN_PCT)` — and this was a second
     * copy that lost the `every`, so the kernel's RODS_NOT_INSERTED reset permissive was
     * judging the reset on the CONTROL bank alone. Invisible under a normal trip, where the
     * shutdown bank seats FIRST (SD_SCRAM_S 2.0 s against SCRAM_S 2.5 s); measured wrong on
     * the failure-to-scram path, where rods 0/200 published `rods_fully_in: true`. */
    ex.rods_fully_in = e.rodSteps <= 0.5 && e.sdSteps <= 0.5;
    /* THE CONTROL BANK ALONE IS ON THE BOTTOM (#904) — the High Flux at Shutdown alarm's arming
     * indication, and the board's "reactor shut down" test for the boron and startup-rate
     * colours. The control bank, not both banks: the shutdown bank is parked fully withdrawn in
     * Mode 3 (hot_zero_power measures it out with the control bank in), and the real procedures
     * block the alarm only at the start of the CONTROL-bank pull — North Anna 1-OP-1.5
     * (ML042330022) 5.25 "Withdraw the Shutdown Rod Banks", then 5.26 "Block the High Flux at
     * Shutdown Alarm". Same 0.5-step test as rods_fully_in beside it. */
    ex.control_bank_in = e.rodSteps <= 0.5;
    /* THE RESET'S OTHER PERMISSIVE (#571), published in the POSITIVE so a `direction:
     * 'is_true'` row reads as the condition that must HOLD, like rods_fully_in beside it.
     * The board's caption (`SCRAM_RESET_NOTE.TRIP_SIGNAL_PRESENT` -> "TRIP SIGNAL STANDING")
     * has been wired and waiting for a reason PWR2 never sent — this is what sends it, with
     * no board change at all. See standingTrip() for why the kernel's own version is dead
     * here and why this reads `asserted`. */
    ex.no_trip_signal_standing = !standingTrip(e);
    /* THE ΔT ROD-STOP TILES READ THE ENGINE'S OWN BISTABLE (#966). They used to recompute the
     * margin from this facade's instrument object — a second noise stream, a 3 % light and a 6 %
     * clear — so the OTΔT ROD STOP tile and the engine's actual refusal of withdrawal disagreed
     * by 0 to ~170 s (MEASURED, #966). HR1 holds: the bistable is computed from the engine's
     * instrumented ΔT and setpoint (pwr2_protection, the held approach rows). One signal. */
    var dtRows = (e.rpsReport && e.rpsReport.functions) || [];
    ex.otdt_rod_stop = false; ex.opdt_rod_stop = false;
    for (var dri = 0; dri < dtRows.length; dri++) {
      if (dtRows[dri].id === 'ot_delta_t') ex.otdt_rod_stop = dtRows[dri].approach === true;
      if (dtRows[dri].id === 'op_delta_t') ex.opdt_rod_stop = dtRows[dri].approach === true;
    }
    ex.afw_block_open = e.aw.blocked !== true;      /* LIVE since #507 wave 6 made aw.blocked
                                                     * real state; the pinned `true` here kept
                                                     * the valve icon OPEN forever (#509 item 6) */
    ex.accum_valve_open = ts.accumulator_valve_open === true;   /* LIVE since #511 */
    /* THE RHR PUMPS ARE TURNING (#699). `rh.running` is the engine's own `valve_open &&
     * powered` (pwr2_rhr.js), the same flag it gates the heat-exchanger duty and the
     * forced-circulation floor on — read, not recomputed, so the board cannot drift from the
     * physics. It is NOT `rhr_valve_open`: WTSM 5.7.5's blackout takes every decay-heat
     * removal system except the turbine-driven AFW pump, and an impeller drawn off the
     * alignment button would keep spinning on a dead bus. */
    ex.rhr_running = e.rh ? e.rh.running === true : undefined;
    ex.safety_relief_active = !!e.pz.safetyOpen;
    /* LTOP ARMED (#854): the arming logic's own output, itself computed from the instrumented
     * leg temperatures and level (pwr2_pressurizer ltopArmState) — the status bit a real panel's
     * LTOP lamp would carry. No board lamp yet (owner layout question); published for grading. */
    ex.ltop_armed = e.pz.ltopArmed === true;
    /* LTOP LIFT (#854, owner 2026-12-12): the LTOP CONTROLLER is commanding a PORV open — armed
     * AND pz.porvOpen (the controller's demand), not pz.porvManual (the operator's lever). It is
     * the command, like porv_indicator, so a stuck disc shows no lift tile (the TMI lie kept, HR1).
     * Splits LTOP PORV OPEN from PORV OPEN: a hand-opened valve while armed is the operator's. */
    ex.ltop_lift = e.pz.ltopArmed === true && e.pz.porvOpen === true;
    ex.safety_lift_count = e.pz.safetyLifts || 0;   /* openings so far: a lift between two frames still lights the board's SAFETY word */
    ex.tref_c = ts.tref_c;   /* #818: the Tavg program the rods and dump hold to — tavg_tref_dev */
    ex.mfw_isolated = this.eng.fw.isolated === true;   /* REAL since the feed train (2026-08-21) */
    /* LIVE since #507 wave 1 — the CVCS lab sample (they were pinned null/false/0 while no
     * sample machinery existed) */
    ex.boron_sample = this.eng.cv.sample_ppm;
    ex.boron_sample_pending = this.eng.cv._sample_timer > 0;
    ex.boron_sample_seq = this.eng.cv.sample_seq || 0;
    /* COMMANDED, not the disc: BOTH demands — the controller's ladder (pz.porvOpen) and the
     * OPERATOR's lever (pz.porvManual) — while porvStuck stays out of it, which is the TMI-2
     * indicator lie kept exactly (HR1). The comment used to say "controller/operator" while
     * the code carried only the controller (#552): a hand-opened PORV blew 1,145 psi (7.90 MPa)
     * out of the RCS with this lamp, the PORV OPEN annunciator and control_state.porv_demand
     * all reading CLOSED, and the Indications pane flagging a permanent divergence on a plant
     * whose instruments were fine. The stuck disc is what this channel must MISS; the
     * operator's own hand is not. */
    ex.porv_commanded_open = !!(e.pz.porvOpen || e.pz.porvManual);
    /* PWR2's own level-program anchor, not the old engine's computed _tavg_fp */
    ex.tavg_fp = root.RD.pwr2.pressurizer.LEVEL.tavg_full_c;
    /* …and the program LINE itself, so the deviation gauge measures against the plant's own
     * sourced 25..61.5 % program rather than the old engine's — still evaluated at the
     * INDICATED Tavg inside _levelDev (HR1). Measured: +6.4 % standing dev without this. */
    ex.level_program_fn = levelProgramPct;
    /* …and the OVERTEMPERATURE / OVERPOWER SETPOINT EQUATION (#561), for the same reason and by
     * the same route. The reused instrument layer drew its delta-T margin gauge from the retired
     * plant's fitted DNB surface on a 33.0 degC rated split, while THIS plant's trip is the
     * sourced Ginna Table 15.0-7 form on what was then a 31.1 degC split — so the tile went red
     * with 13.70 margin points still standing and the "OTdT ROD STOP" annunciator, which reads
     * the same channel, latched 436 s before the trip. Same coefficients the trip uses, read
     * from the protection module rather than retyped; the layer feeds them the INDICATED Tavg
     * and pressure, so HR1 is untouched.
     *
     * ⚠ THE SPLIT IS NOW 32.71 degC (#650) and this line needs no edit BECAUSE IT READS THE
     * CONSTANT — the second-copy trap, avoided by construction. Worth noting what the 33.0 above
     * actually was: the retired engine's `delta_T_rated`, and the number THIS engine's own
     * `PUMP.mdot_rated` was derived from. The 31.1 was the outlier all along, and this comment
     * had the two figures side by side for nine days without either of us seeing it. */
    ex.otdt_form = otdtForm();
    /* THE SG SHRINK/SWELL SHIFT (#872) — the engine's own number (pwr2_instruments
     * `stepSwell`, a band-pass on steam flow), so the board gauge and the channel protection
     * and the feed controller read cannot disagree. Until #872 this layer drew it from its own
     * 2 s smoother on REACTOR POWER (`power_rate`), a variable no source names as the driver. */
    ex.sg_level_shift = this.eng._sgShift || 0;
    return ex;
  };

  PWR2Engine.prototype.getTrueState = function () { return this._ts; };
  PWR2Engine.prototype.rpsResetRefusal = function () { var r = resetRefusal(this.eng); return r ? r.refusal : null; };
  /* The loop's numerical-stress report from the last step (#625): the Courant limit the ring
   * measured BEFORE it stepped, how many sub-steps it took, whether it refused. Read by the
   * service's WARP tier; optional on the engine interface (a plant without one is never warped
   * on that ground). Not part of true_state on purpose — it describes the integrator, not the
   * plant. */
  PWR2Engine.prototype.getStepReport = function () {
    var pr = this.eng && this.eng._lastPlant;
    if (!pr) return null;
    return { courant_limit_s: pr.courantLimit_s, sub_steps: pr.subSteps, held: pr.held === true };
  };
  /* THE LONGEST WARP STEP THIS PLANT CAN TAKE RIGHT NOW, s, or null for no limit (#911). The 0.5 s
   * WARP step was measured on quiet plants. MEASURED against 0.02 s, instrument noise off: an open
   * relief valve reaches 50 % inventory at 3698.6 s (0.02), 3699 (0.25), 4035 (0.5), so 0.25 s; a
   * large break is held beyond the model inside the hour at 0.5 and 0.25 s and not at 0.1 or 0.02,
   * so 0.1 s. Tube rupture and seal leak show no step error and ride the 0.25. BELOW HALF
   * INVENTORY, 0.02 s whatever let the water out (#928, the loop's own `halfEmpty` flag): at a steady 0.1 s
   * 6 of 14 large breaks with a blackout froze. Integrator's business, not an indication (Hard Rule 1 does not apply). */
  PWR2Engine.prototype.warpStepLimit = function () {
    var e = this.eng;
    var leak = !!(e.brk && e.brk.open);   // a CLOSED leak keeps its record until reset, and passes nothing
    if (e.sys.halfEmpty) return 0.02;
    if (leak && e.brk.node !== 'sg_primary' && e.brk.node !== 'rcp') return 0.1;
    if (leak || e._pzRelief > 0 || (e.pt && e.pt.si)) return 0.25;
    return null;
  };
  PWR2Engine.prototype.getInstruments = function () { return this.instruments.reading; };
  /* The kernel's engine-owned-RPS mirror (#509 items 1/5) asks the engine WHY it is
   * scrammed so rps_state.last_trip_reason is the plant's own cause, not a placeholder. */
  PWR2Engine.prototype.getTripCause = function () {
    return this.eng.pt.reactor_trip ? (this.eng.pt.trip_cause || 'reactor trip') : null;
  };
  PWR2Engine.prototype.getProtectionConfig = function () {
    var self = this;                                  /* the aux feed arm reads the live engine */
    /* SUPERSEDES THE COURIER READING OF D4 (stage B3): handing back the pwr protection object
     * verbatim would run M4's pwr trip/actuation/automation DATA over this plant — and M4's
     * automation channels issue commands PWR2 REFUSES (set_feed_pump_speed and kin), which
     * would throw inside the service tick. PWR2's config keeps the pwr object's SHAPE (alarms,
     * permissives, labels ride along — annunciators only READ instruments) and empties the
     * ACTING parts: trips, actuations, ESF, runbacks, interlocks and automation channels are
     * PWR2's own, inside the engine (pwr2_protection + the internal control systems), where
     * they are sourced to this plant and gated. The failures table is the subset the class
     * can actually inject — a menu entry for a lever that throws would be a lie. */
    if (!this._protCfg) {
      var base = root.RD.PWR_CONFIG.protection;
      this._protCfg = Object.assign({}, base, {
        trips: [], actuations: [], interlocks: [], runbacks: [],
        /* ONE HOME FOR P-10 (#753, 2026-09-14). The pwr table's own `trip_block_permissive` is
         * `power_range high 10.0` -- the RETIRED plant's kernel-trip datum -- and it rode in here
         * on the Object.assign above, so this plant's config announced a permissive at 10 % while
         * its RPS revokes the block at 8 % (P10.frac, Ginna TS Bases B 3.3.1). Nothing caught it
         * because the kernel never TESTS this for PWR2: `trips` is empty one line up, so
         * set_trip_block forwards to the engine's own door and this row is read only by surfaces
         * that DRAW the permissive. Derived from the engine's constant, never re-typed -- a
         * second copy of a permissive is wrong within the hour (the #716 note further down
         * measured 16 phantom events from exactly that). Same instrument and direction as the
         * law it mirrors: the RPS reads the INSTRUMENTED power-range channel (pwr2_engine's HR1
         * driver block), not true power. */
        trip_block_permissive: { instrument: 'power_range', direction: 'high',
                                 setpoint: root.RD.pwr2.protection.P10.frac * 100 },
        /* THE RESET'S FIRST PERMISSIVE, RESTORED (#571). The kernel implements this refusal by
         * iterating `trips` — which is empty two lines up, correctly — so TRIP_SIGNAL_PRESENT
         * could never fire on this plant while `Manuals/03` §3.5.1 documented it as one of two.
         * It rides here instead, on the instrument the shell publishes from the engine's own
         * report, PREPENDED to the pwr table's rows because order is the message the operator
         * gets and the kernel's own comment says why: a breaker will not hold in against a live
         * trip signal, so that is the more fundamental refusal and is named first.
         *
         * The message is GENERIC where the kernel's names the channel, because a permissive row
         * carries static text and teaching the kernel to interpolate would be a shared-code
         * change for one plant (HR3). The annunciators name which trip is in — that is what
         * they are for — and the shell's own reset refusal quotes the channel, its value and
         * its setpoint. Since 2026-12-26 the player reads the shell's words here too: the kernel asks
         * `rpsResetRefusal`, so the cause has its name. The text below is the fallback. */
        rps_reset_permissive: [{
          instrument: 'no_trip_signal_standing', direction: 'is_true',
          reason: 'TRIP_SIGNAL_PRESENT',
          message_learning: 'Correct the cause of the trip first, then press SCRAM again. The trip cannot be reset while its cause is present.',
          message_industry: 'RPS RESET BLOCKED — trip signal still asserted'
        }].concat(base.rps_reset_permissive || []),
        /* EXACTLY ONE automation channel rides through (#507 wave 1): the boron batch-dose
         * panel. The emptying rationale above ("channels issue commands PWR2 REFUSES") no
         * longer bars this one — its whole vocabulary is set_boron_adjust {rate} and
         * take_boron_sample, both real commands now, and its analyzer input
         * (instruments.boron_analyzer) has been live all along. Every other pwr channel
         * stays out: their actuators are PWR2's own internal controllers. By reference,
         * like the alarms — the def is the pwr table's own. */
        channels: (base.channels || []).filter(function (ch) { return ch.id === 'boron_conc'; })
                    .concat([AFW_LEVEL_CHANNEL]),
        /* ONE esf entry, and its arm IS the engine's aux feed selector (2026-12-23), read and set through `arm`, so
         * automation.esf.afw, set_esf_auto and the board cannot disagree with the plant. commands stays empty: set_afw moves
         * the selector itself, and the kernel's manual-override scan would be a second hand on it. */
        esf_systems: [{ id: 'afw', label: 'Auxiliary feedwater', commands: [],
                        arm: { get: function () { return self.eng.aw.auto !== false; },
                               set: function (on) { EN.command(self.eng, 'afw_auto', on); } } }],
        /* THE ONE ALARM OVERRIDE LEFT, every other row riding through BY REFERENCE.
         *
         * ⚠ THE #500 OVERRIDE IS GONE (2026-08-29). It rebuilt `pzr_level_low` at 17 %, the
         * sourced heater-cutoff level, because the pwr table's fixed 25.0 % IS this plant's own
         * sourced no-load level program point (WTSM 10.3) and a healthy Mode 3, Hot Standby
         * plant therefore rode its indicated level right on the annunciator. That fixed the
         * NUMBER; the ruling reversed the SHAPE *(OWNER RULING, 2026-08-28: "go with as
         * recommended for all")*, and the shared row is now program-relative — it reads
         * `pzr_level_dev` at -20 points, which is correct on BOTH plants, so there is nothing
         * left for this plant to override. The 17 % cutoff did not lose its voice: it is a fixed
         * ELEVATION, it still fires `lowLevelCut` -> `heatersShed` in pwr2_pressurizer, and that
         * annunciates as PZR HTRS SHED (raised to `caution` by #577 in the same change).
         *
         * The deviation channel is this plant's own: `extras.level_program_fn` below hands
         * pwr_instruments PWR2's 25..61.5 % program line, so the alarm measures against the
         * program the plant actually runs, not the retired engine's. */
        alarms: (base.alarms || []).map(function (a) {
          /* rod_limit_approach 40 -> 10 (#507 wave 8): the shared 40 is the sourced
           * "RIL + 10 steps" in pwr1's FINE-step currency (4 fine per step) — this bank's
           * steps ARE the currency, so the same physical number is 10. */
          if (a.id === 'rod_limit_approach') return Object.assign({}, a, { setpoint: 10 });
          /* THE ΔT ROD-STOP PAIR (#966): the tile ARRIVES on the engine's own held bistable
           * (published as otdt_rod_stop / opdt_rod_stop by _instrExtras), not on a recomputed
           * margin crossing 3 % on this facade's second noise stream — MEASURED before, the tile
           * and the engine's refusal disagreed for 96 s of a 2720 s ride. The reset keeps the
           * owner's turn-off margin on the reading the board boxes (clears above 6 %, OWNER
           * RULING 2026-12-16 "2. Yes, add a turn off margin"), and `instrument` stays the
           * margin so the alarming-number cue on the core ΔT margin reading still finds it. */
          if (a.id === 'otdt_approach' || a.id === 'opdt_approach') {
            return Object.assign({}, a, {
              arrive_on: a.id === 'otdt_approach' ? 'otdt_rod_stop' : 'opdt_rod_stop' });
          }
          /* THE SECOND OVERRIDE IS RETIRED (#784, OWNER RULING 2026-09-21 "Drop the
           * override"). It stood here from #783 (OWNER RULING 2026-09-18 "Containment as you
           * recommend") and rewrote the two containment-pressure captions to name their
           * SETPOINT -- "(3.5 psig)" and "(30 psig)" -- because the shared table names their
           * MITIGATIONS, "(SI signal)" and "(spray/MSLI)", and PWR2 performed none of them.
           *
           * ITS OWN COMMENT SAID WHAT WOULD RETIRE IT, and that is the whole reason this
           * removal is a measurement rather than a preference: "If #784 models spray and the
           * fan coolers inside this engine the parenthetical is earned back, and
           * run_pwr2_kernel band 6 grades the PLANT rather than the string, so it will say
           * so." #784 landed on 2026-09-21 and the plant now performs all four off exactly
           * these two setpoints -- measured on a large loss-of-coolant accident at severity
           * 1.0, full power: safety injection 5.56 s (re-measured after #800's 2.0 s hold; the 3.5 psig backup, ahead of the
           * low-pressure path), fan coolers 49.5 s, steam-line isolation 59.6 s, spray
           * demanded 59.6 s and delivering 88.2 s. The shared text is TRUE on this plant, so
           * PWR2 takes it back and the board teaches what the signal DOES rather than
           * restating the number already on the gauge.
           *
           * THE THING TO KNOW IF YOU ARE TEMPTED TO PUT IT BACK: the override's own mutation
           * in run_pwr2_kernel -- "the PWR2 caption override is reverted, the shared
           * containment text comes back" -- went BLIND the moment #784 shipped, because the
           * restored text stopped being a false promise. A mutation going blind is the gate
           * reporting that the thing it guarded no longer exists; it was retired with its
           * reason, not re-anchored. Band 6's caption ban still holds the claim, and it holds
           * it from the POSITIVE side now: cap-no-false-promise cannot red while all four
           * mitigations measure as firing, so the ban is carried by cap-ride-mitigates --
           * regress any mitigation and that check reds AND the ban re-arms behind it.
           *
           * A STATION BLACKOUT still defeats spray and the fan coolers (they are
           * alternating-current loads) while the main steam isolation valve, which is not a
           * motor load, still shuts. The caption promises the SIGNAL's function, not that
           * every consumer has power, so that is not a false promise either. */
          return a;
        }),
        failures: (function () {
          /* the pwr failures table is an OBJECT keyed by id (measured — an array filter
           * threw at boot); keep only the levers the class can actually inject */
          /* the menu = the defs the class can honestly HOST from the pwr table (there is
           * no 'primary_leak' def — the leak arrives as a command, not a menu row).
           * #507 wave 3 grew it by the rows EXISTING machinery injects: the break family
           * (large_loca, rcp_seal_leak), the feed/condenser/ECCS doors, and the two
           * stuck-level instrument rows (both instrument layers, see the applyCommand
           * mirror). Wave 4 made loss_of_offsite_power the REAL sourced LOOP and added
           * station_blackout — the two-bus electrical model. */
          var keep = ['stuck_porv_open', 'rcp_trip', 'turbine_trip', 'loss_of_feedwater',
                      'sg_overfeed', 'loss_of_offsite_power', 'station_blackout',
                      'loss_of_condenser_vacuum',
                      /* #530: the slow loss — the condenser air leak */
                      'condenser_air_leak',
                      'degraded_hpi', 'large_loca', 'rcp_seal_leak', 'sgtr',
                      /* owner ruling 2026-12-14: the steam line break, two locations */
                      'steam_line_break', 'steam_line_break_upstream',
                      /* owner request 2026-12-09: the three-setting stream (pwr2_engine) */
                      'cold_water_injection',
                      /* wave 6 (#507): the failure levers + the two instrument rows the
                       * drift mode and the mirror-only porv channel unlocked */
                      'afw_failure', 'failure_to_scram', 'failed_pzr_heaters',
                      'stuck_pzr_heaters',   /* #576 */
                      'stuck_open_spray', 'continuous_rod_withdrawal',
                      'tavg_sensor_failure', 'porv_indicator_stuck_closed',
                      'pzr_level_sensor_stuck', 'pzr_level_sensor_low',
                      /* indicator-only, scripted, not a menu row (getFailureCatalog skips it) */
                      'condensate_polisher_trip'], out = {};
          /* THE INTERCEPTION IS THE RETIRED PLANT'S, AND IT IS STRIPPED (#546/#547, the
           * #534 systemic pattern). Seven kept rows are `command_override` — a mechanism
           * that has the KERNEL drop or rewrite the operator's command before it reaches
           * the engine (control_kernel.js:339-350), using the OLD plant's action names and
           * payload keys. PWR2 models every one of the seven inside its own engine
           * (scram_block, porv_stick, pzr_heaters_failed, spray_stick, turbine_trip,
           * feed_pump_a/b, feed_overfeed — see REHOMED.inject_failure above), so the
           * kernel's copy was a SECOND authority speaking a vocabulary this plant does not
           * have. Measured, all ten intercepted action names: `connect_grid` and
           * `set_steam_demand` are in REFUSED and could only THROW; `close_porv` was
           * rewritten into `open_porv`, also REFUSED (#547); `scram` was DROPPED outright
           * and the #509 mirror then erased the kernel's own manual-trip latch inside the
           * same evaluate, so the ATWS pushbutton did nothing at all (#546); `set_spray`
           * was handed an `open` key set_spray never reads. HR9: the plant is the ground
           * truth, so the engine keeps the failure and the kernel keeps out of it.
           *
           * WHAT SURVIVES is the MENU: getFailureCatalog (control_kernel.js:1302) reads
           * id/display/category/severity_meta and the Failures tab reads exactly those.
           * `type` stays as it is — nothing outside the kernel's `:344` interception test
           * reads a PWR2 failure's type except `=== 'instrument'` (three sites in this
           * file), and gen_manual_reference runs against the retired plant.
           *
           * VERIFIED BEFORE STRIPPING (the #295 trap — a two-part fix whose parts are each
           * sufficient makes a one-sided injection lie). Each row armed at the engine door
           * with the kernel NOT intercepting, then attacked with the command the kernel
           * used to eat: loss_of_feedwater holds (pumps stopped, flow 0.0111 either way),
           * sg_overfeed holds (1.2000 either way), turbine_trip holds (0.00 MWe), the
           * heaters hold (0.00 kW), the spray holds (100 % stuck, 2020.7 psia either way),
           * the PORV holds (open, 1624.5 psia either way), and the ATWS produces the
           * DECLARED row instead of nothing. Not one is defeated by removing this. */
          keep.forEach(function (id) {
            var def = base.failures && base.failures[id];
            if (!def) return;
            out[id] = def.type === 'command_override'
              ? { type: def.type, category: def.category, display: def.display,
                  severity_meta: def.severity_meta,
                  /* the Inject Failure tab's player copy rides through the strip (#818) */
                  blurb: def.blurb, armed_text: def.armed_text, fired_text: def.fired_text }
              : def;
          });
          /* THE ONE SEVERITY_META OVERRIDE (#662) — copied-with-one-override, the same idiom
           * the alarm table uses at #500. The shared row's slider says *"Withdrawal Rate,
           * steps/s, 0–24, default 12"*: that is the RETIRED plant's 912-fine-step currency and
           * it is correct THERE, so the shared table is not touched. On this plant it was the
           * #580 Break Size trap exactly — the label promised 12 steps/s at the default slider
           * and the engine drove 8.25, and both numbers were nonsense against a drive whose own
           * maximum was then 1.053 steps/s (the sourced 1.2 since #668). The band is READ OFF
           * ROD_SPEEDS — which is why #668's move to 8–72 steps/min needed no edit here — so a
           * drive retune moves
           * the label with the plant; the UI renders `min + severity x (max - min)`, which is
           * runawayRodSpeed's own map in steps/min, so the label and the plant agree by
           * construction rather than by maintenance. Rounded to 0.1 for display only. */
          /* COLD WATER INJECTION'S TWO CEILINGS ARE THE PLANT'S OWN (owner request 2026-12-09):
           * flow to the volume-scaled three-pump charging maximum (Ginna UFSAR §15.5: "can
           * deliver a maximum of 180 gpm"), boron to the plant's one sourced tank concentration
           * (pwr2_cvcs boric_acid_ppm, ML11223A220). Read here, not typed, so a CVCS retune moves
           * the slider with the plant — the #662 idiom below. The temperature row stands as the
           * shared table has it: 40 degF floor = the sourced makeup water ("The reactor makeup
           * water is initially 40ºF", Ginna §15.4.4.4.5.1), 212 degF ceiling = an atmospheric
           * tank boils there (every suction this stream can stand for is atmospheric). */
          if (out.cold_water_injection) {
            var cw = out.cold_water_injection;
            out.cold_water_injection = {
              type: cw.type, category: cw.category, effect: cw.effect, display: cw.display,
              blurb: cw.blurb, pwr2_only: cw.pwr2_only,
              params_meta: cwiMeta()
            };
          }
          if (out.continuous_rod_withdrawal) {
            var rs = EN.ROD_SPEEDS;
            out.continuous_rod_withdrawal = {
              type: out.continuous_rod_withdrawal.type,
              category: out.continuous_rod_withdrawal.category,
              effect: out.continuous_rod_withdrawal.effect,
              severity_scales: out.continuous_rod_withdrawal.severity_scales,
              display: out.continuous_rod_withdrawal.display,
              blurb: out.continuous_rod_withdrawal.blurb,
              armed_text: out.continuous_rod_withdrawal.armed_text,
              fired_text: out.continuous_rod_withdrawal.fired_text,
              severity_meta: { label: 'Withdrawal Rate', unit: 'steps/min',
                               min: +(rs.slow * 60).toFixed(1),
                               max: +(rs.fast * 60).toFixed(1),
                               default: +((rs.slow + rs.fast) * 30).toFixed(1) }
            };
          }
          var sizes = sizeMeta();
          Object.keys(sizes).forEach(function (id) { if (out[id]) out[id] = Object.assign({}, out[id], { size_meta: sizes[id] }); });
          return out;
        })()
      });
    }
    return this._protCfg;
  };
  PWR2Engine.prototype.getStartupLineup = function () { return []; };
  /* THE ENGINE-OWNED BLOCK SURFACE (#507 wave 7). PWR2's RPS lives in the engine, so the
   * kernel's getRpsState merges THIS into its (empty-trip) snapshot: the board's block
   * button then reads and toggles one fact, and the power tile's armed band carries the
   * ENGINE's own 35 % setpoint rather than the static pwr1 table's 25 % (#506.7's shape,
   * completed rather than reversed). `blocked` is the REQUEST — P-10 gates the effect and
   * auto-revokes the request itself below 8 % (pwr2_protection), so the toggle stays
   * symmetric. */
  /* protection function id -> [the board reading it is drawn on, scale to that reading's unit] */
  var DRAWN_TRIPS = {
    hi_flux_lo: ['power_range', 100], hi_flux_hi: ['power_range', 100],
    hi_pzr_press: ['primary_pressure', 1], lo_pzr_press: ['primary_pressure', 1], si_lo_pzr_press: ['primary_pressure', 1],
    hi_pzr_level: ['pzr_level', 100], sg_lolo_level: ['sg_level', 100], hi_hi_sg_level: ['sg_level', 100],
    lo_flow: ['rcs_flow', 100]
  };
  PWR2Engine.prototype.getTripBlocks = function () {
    var e = this.eng, rp = e.rpsReport || {};
    var PROT_P10_PCT = root.RD.pwr2.protection.P10.frac * 100;
    var blocked = !!e.pt.blockLowFlux;
    var asserted = false, sp = 35;
    /* the SECOND P-10 request (#601) — the 25 % intermediate-range trip, its own lever */
    var irB = !!e.pt.blockIrHigh, irAsserted = false, spIr = 25;
    /* the P-6 request (2026-09-26) — the source-range trip and detector high voltage. Its
     * setpoint is in CPS, the channel's own unit; `would_assert` for the same reason as the
     * P-11 rows below: releasing a block above 1e5 cps trips the reactor on the spot. */
    var srB = e.pt.blockSR === true, srAsserted = false,
        spSr = root.RD.pwr2.protection.SR_TRIP.cps;
    /* ⚠ WHILE BLOCKED THE SOURCE RANGE IS DE-ENERGIZED and reads its 1 cps floor, so its own
     * `would_assert` can never be true and the row's two-click RELEASE? warning (#598 item 15)
     * never appeared — MEASURED at Hot Full Power before rc8f: {blocked:true, asserted:false},
     * and one release tripped the reactor on sr_high_flux 0.52 s later. The would-trip is read
     * off the INTERMEDIATE-RANGE instrument (HR1) at the SR setpoint's IR equivalent. */
    var irRd = e.ins && e.ins.reading ? e.ins.reading.intermediate_range : undefined;
    if (srB && typeof irRd === 'number' && irRd >= root.RD.pwr2.protection.srTripIrAmps())
      srAsserted = true;
    (rp.functions || []).forEach(function (f) {
      if (f.id === 'sr_high_flux' && f.would_assert === true) srAsserted = true;
      if (f.id === 'hi_flux_lo') {
        asserted = f.asserted === true;
        if (typeof f.setpoint === 'number') sp = f.setpoint * 100;   /* frac -> % */
      }
      if (f.id === 'ir_high_flux') {
        irAsserted = f.asserted === true;
        /* the row is in AMPS since #844 (it reads the IR channel); the card caption is in
         * percent current equivalent, so publish the constant it came from */
        spIr = root.RD.pwr2.protection.IR_TRIP.frac * 100;
      }
    });
    /* the P-11 pair (#507 wave 10): same surface, the pwr1 board ids, the engine's own
     * setpoints attached so the pressure tile arms at THIS plant's numbers */
    var loB = !!e.pt.blockLoPress, siB = !!e.pt.blockSI;
    var p11 = rp.p11_permit === true;
    var spLo = 12.24, spSi = 11.83;
    /* WOULD THE LINE FIRE IF THE BLOCK CAME OFF? (#598 item 15) Both these rows shipped
     * `asserted: false` HARD-CODED, which was not a placeholder anybody noticed: it is the
     * literal answer to "is this function tripping", and a blocked function never is. The cost
     * was that the panel could not tell a harmless release from one that scrams on the spot, so
     * it offered both with the same single click. `would_assert` is the ungated crossing
     * (pwr2_protection) and is the field this needs. The ESFAS row is the whole SI kind — the
     * block disarms the pressure initiating rows together (high-high steam flow is kind 'msli' since 2026-12-14) — so ANY of them crossing is the answer. */
    var loAsserted = false, siAsserted = false;
    (rp.functions || []).forEach(function (f) {
      if (f.id === 'lo_pzr_press') {
        if (typeof f.setpoint === 'number') spLo = f.setpoint;
        if (f.would_assert === true) loAsserted = true;
      }
      if (f.id === 'si_lo_pzr_press' && typeof f.setpoint === 'number') spSi = f.setpoint;
      if (f.kind === 'esfas' && f.would_assert === true) siAsserted = true;
    });
    /* THE INDICATION SETPOINTS (#556, #916): every trip line a board tile draws, in that reading's own
     * unit. `armed` is the protection module's own, NOT re-derived: a red edge is drawn only where it is
     * true, and a side with no armed row draws none. */
    var tripSetpoints = [];
    (rp.functions || []).forEach(function (f) {
      var d = DRAWN_TRIPS[f.id];
      if (d) tripSetpoints.push({ id: f.id, instrument: d[0], direction: f.dir > 0 ? 'high' : 'low',
                                  setpoint: f.setpoint * d[1], armed: f.armed === true,
                                  /* asserted PAST its delay — protection's own flag, not re-derived */
                                  tripping: f.tripping === true });
    });
    /* THE WOULD-TRIP LIST (#950, OWNER 2026-12-16: "when we would be hitting an automatic trip it
     * should start flashing the scram button"). Every function standing past its delay whose
     * latch trips the reactor: kind 'rps' directly, kind 'esfas' through the SI latch (the SI
     * signal trips the reactor, pwr2_protection). A LIST, not only the row flag above, because
     * `trip_setpoints` carries just the rows a tile draws (DRAWN_TRIPS): OTΔT/OPΔT, the first
     * functions to stand on a small LOCA, are not drawn and would be missed. Truthful on the
     * shipped plant too: there it is non-empty on the step the reactor trip latches. */
    var wouldTrip = [];
    (rp.functions || []).forEach(function (f) {
      if (f.tripping === true && (f.kind === 'rps' || f.kind === 'esfas')) wouldTrip.push(f.id);
    });

    return {
      trip_blocks: { sr_high: srB, pr_low_setpoint: blocked, ir_high: irB, lo_press: loB,
                     si_trip: siB },
      trip_setpoints: tripSetpoints,
      would_trip: wouldTrip,
      si_cause: e.pt.si_cause || null,   // which signal started the emergency pumps: 'safety_injection' alone does not say why the reactor tripped
      /* `permissive` IS PUBLISHED SEPARATELY FROM `can_block`, AND THE REASON IS THAT
       * `can_block` CANNOT ANSWER IT (#716/#738, 2026-09-13).
       *
       * `can_block` is `!blocked && permissive`. For any row that IS blocked it is therefore
       * false BY CONSTRUCTION, whatever the permissive is doing — so a consumer holding a block
       * could not tell "the interlock still permits this" from "the interlock has gone" and had
       * no way to say either. The TRIP BLOCKS card needs exactly that distinction: #716 is a
       * player losing a block to the P-11 revoke and being told nothing about whether they may
       * put it back. Do NOT "simplify" this away by deriving it from can_block again; the two
       * are different questions and one of them is unanswerable from the other.
       *
       * IT IS EXPOSED, NOT RECOMPUTED. `rp.p10_met` / `rp.p11_permit` are the protection
       * module's own (pwr2_protection.js:945-946) and are the same values `can_block` folds in
       * two lines below. A SECOND COPY OF A PERMISSIVE IS WRONG WITHIN THE HOUR — measured
       * 2026-09-13: a harness that re-derived P-10 as "power >= 10 %" against this plant's
       * sourced 8 % (P10.frac = 0.08, Ginna TS Bases B 3.3.1, ML20339A221) manufactured 16
       * phantom events on one leg before the constant was checked.
       *
       * No `run_contract` obligation: that gate guards §6.3 `true_state` only, and this is a
       * shell payload under `rps_state`, whose CONTEXT.md §6.2 entry does not enumerate
       * `trip_block_status` at all. Confirmed against test/run_contract.js, not assumed. */
      trip_block_status: {
        pr_low_setpoint: {
          blocked: blocked, asserted: asserted,
          permissive: rp.p10_met === true,
          can_block: !blocked && rp.p10_met === true,
          can_clear: blocked,
          setpoint: sp,
          /* THE PERMISSIVE'S OWN NUMBER, in the % the `power_range` instrument speaks (#753).
           * `permissive` says whether it is satisfied NOW; a surface that draws WHERE it sits --
           * the power tile's block window -- had no source for the number and read it out of the
           * retired plant's static table, which says 10 % against this plant's 8 %. Published
           * from P10.frac like `trip_block_permissive` above, so the band and the law are one
           * constant. Both P-10 rows carry it; the P-11 rows do not (their permissive is a
           * PRESSURE and no surface draws it yet -- publish it when one does, with a
           * measurement, not by looping). */
          permissive_pct: PROT_P10_PCT
        },
        /* the intermediate-range trip (#601) — SAME permissive as the row above, separate
         * request. The board id is the pwr1 board's `ir_high`, like every other row here. */
        ir_high: {
          blocked: irB, asserted: irAsserted,
          permissive: rp.p10_met === true,
          can_block: !irB && rp.p10_met === true,
          can_clear: irB,
          setpoint: spIr,
          permissive_pct: PROT_P10_PCT      /* see the row above */
        },
        /* below P-11 AND below P-7 (#842); the two P-7 fields are what the card's words read */
        lo_press: { blocked: loB, asserted: loAsserted, permissive: rp.lo_press_permit === true,
                    can_block: !loB && rp.lo_press_permit === true, can_clear: loB, setpoint: spLo,
                    at_power: rp.p7_met === true, max_power_pct: root.RD.pwr2.protection.P7.frac * 100 },
        si_trip:  { blocked: siB, asserted: siAsserted, permissive: p11,
                    can_block: !siB && p11, can_clear: siB, setpoint: spSi },
        /* THE P-6 ROW (OWNER RULING 2026-09-26, "B"). The pwr1 board's id `sr_high`, like every
         * row here. `permissive` is the protection module's own p6_met, never re-derived. LAST,
         * like its board row: consumers that pick "the first free row" keep picking the rows they
         * always did (verify_board_cues' ROW_A). */
        sr_high: {
          blocked: srB, asserted: srAsserted,
          permissive: rp.p6_met === true,
          can_block: !srB && rp.p6_met === true,
          can_clear: srB,
          setpoint: spSr,
          permissive_amps: root.RD.pwr2.protection.P6.amps
        }
      }
    };
  };
  /* THE ENGINE-DERIVED CASUALTY DETECTOR — one function, two consumers (#510 M-3): the
   * Failures tab (getActiveFailures below) and MAPPED.clear_all_failures both read it, so
   * "what is broken" and "what a clear-all clears" cannot drift apart. */
  function engineActiveFailures(eng) {
    var out = [];
    /* ARMED or LATCHED — the injection is present (and clearable) before the valve has lifted */
    if (eng.pzDrivers.porv_stick || eng.pz.porvStuck) out.push('stuck_porv_open');
    var brkId = openBreakId(eng);   /* the break family reports by node and tag */
    if (brkId) out.push(brkId);
    /* THE LOFW (Loss Of FeedWater) ROW (#785, same precedent as the RCP row below). Read the
     * SEAT (was `loss_of_feedwater` injected), not `fw.pumpA`/`fw.pumpB` — those are the
     * operator's own RUN flags (#605, #200), reachable by the board's FEED PUMPS OFF
     * (`set_feedwater_flow {pct:0, secure:true}`) with no casualty involved. Reading them here
     * made an injected LOFW invisible (the injection zeroes pumpAAvail/pumpBAvail instead, by
     * design) and made the operator's own OFF click file a casualty against itself. */
    if (eng._lofwInjected) out.push('loss_of_feedwater');
    if (eng.slb) out.push(eng.slb.inside ? 'steam_line_break_upstream' : 'steam_line_break');
    if (eng.fw.overfeed) out.push('sg_overfeed');   /* the seat reports (#510 M-12) */
    if (!eng.cwPumps) out.push('loss_of_condenser_vacuum');
    if (eng.airLeak > 0) out.push('condenser_air_leak');   /* the seat (#530) */
    if (eng.ec.hhsiAvail < 1) out.push('degraded_hpi');
    /* the electrical pair (#507 wave 4) — a blackout REPLACES the LOOP row rather than
     * stacking with it (it IS a LOOP plus dead diesels; one row, the worse one) */
    if (eng.elec.blackout) out.push('station_blackout');
    else if (!eng.elec.offsite) out.push('loss_of_offsite_power');
    /* THE AFW (Auxiliary FeedWater) BLOCK ROW (#787, same precedent as the LOFW and RCP rows
     * above). Read the SEAT (was `afw_failure` injected), not `eng.aw.blocked` — that flag is
     * set by the SAME `afw_block` command the board's own AFW block valve uses
     * (`set_afw_block`/`block_afw`, an ordinary VALVE_TOGGLE), so reading it here filed a
     * casualty against a normal operator action (the TMI-2 walkthrough closes and reopens this
     * exact valve). */
    if (eng._afwFailureInjected) out.push('afw_failure');
    if (eng.scramBlocked) out.push('failure_to_scram');
    /* THE RCP ROW (#671, same precedent as the turbine row below). Read the SEAT (was
     * `rcp_trip` injected), not `sys.pumpTripped` — the plant reaches a tripped pump by
     * itself (LOOP, blackout, the operator's own stop_pump/set_rcp OFF), so inferring the
     * casualty from that shared state would never fire once any of those held it first. */
    if (eng._rcpTripInjected) out.push('rcp_trip');
    /* THE TURBINE ROW (#551, the half buried in its verification note). `inject_failure
     * {turbine_trip}` has been in the keep-list and has set the trip since the menu was built,
     * but this detector had NO turbine branch — so the row never appeared in the Failures tab
     * and `clear_failure` / `clear_all_failures`, which both read this one function (#510 M-3),
     * could not clear it. Measured: inject -> tripped=true, getActiveFailures()=[], clear ->
     * still tripped, 0.00 MWe. An instructor could inject a casualty that was invisible and
     * unclearable.
     *
     * IT READS A SEAT, NOT THE TRIP STATE, and the first draft got that wrong in a way worth
     * recording: it reported `tb.tripped && no other cause`, which is empty in the very case an
     * instructor uses it — injecting a turbine trip at 100 % power tripped the REACTOR too
     * (until #933), so "another cause" is instantly standing and the row vanishes. Inferring a casualty
     * from a state the plant reaches by itself cannot work. Every other lever here is a seat
     * (`porv_stick`, `overfeed`), so this is one too: it says the trip was
     * INJECTED, which is the only thing the Failures tab is asking. */
    if (eng.tbTripFailed) out.push('turbine_trip');
    if (eng.pzDrivers.heaters_failed) out.push('failed_pzr_heaters');
    if (eng.pzDrivers.heaters_stuck_on > 0) out.push('stuck_pzr_heaters');
    if (eng.pzDrivers.spray_stick) out.push('stuck_open_spray');
    if (eng.runaway) out.push('continuous_rod_withdrawal');
    if (eng.cwi) out.push('cold_water_injection');   /* the settings object IS the seat */
    var f = eng.ins.failure;
    Object.keys(f).forEach(function (id) { if (f[id]) out.push('instrument:' + (TWIN_OF_INTERNAL[id] || id)); });
    return out;
  }

  PWR2Engine.prototype.getActiveFailures = function () {
    var out = engineActiveFailures(this.eng);
    /* the SHELL layer can carry a failure the internal table cannot host (the mirror-only
     * porv_indicator, #507 wave 6) — report those too, without doubling the shared ids */
    var f = this.eng.ins.failure;
    var sf = this.instruments && this.instruments.failed;
    if (sf) Object.keys(sf).forEach(function (id) {
      if (sf[id] && !f[BOARD_TWIN[id] || id]) out.push('instrument:' + id);
    });
    return out;
  };

  /* ARMED OR FIRED (#818). Some injected failures change nothing until the plant does
   * something: the PORV stick latches on the first lift (pwr2_pressurizer step 3), and at full
   * power the first lift never comes — measured 2026-10-01, 15 plant-minutes at 2237-2247 psia
   * (15.42-15.50 MPa) with the valve shut. The Failures tab showed only a red Clear button.
   *
   * Returns { id: true (armed, still waiting for its trigger) | false (fired) } for the
   * injected rows whose effect waits on a plant event, and NOTHING for a failure that acts at
   * once. Derived from plant state on every call, no latch — so a rewind or a file load
   * reports what the restored plant is doing, and a condition that ends (high-pressure
   * injection secured) honestly reads as waiting again. */
  PWR2Engine.prototype.getFailureArming = function () {
    var e = this.eng, on = engineActiveFailures(e), out = {};
    function has(id) { return on.indexOf(id) >= 0; }
    if (has('stuck_porv_open')) out.stuck_porv_open = !e.pz.porvStuck;
    /* the trip latch stands under an ATWS — only the rod drop is failed (pwr2_engine :1861) */
    if (has('failure_to_scram')) out.failure_to_scram = !e._lastTrip;
    if (has('afw_failure')) out.afw_failure = !(e.aw.mdafwRunning || e.aw.tdafwRunning);
    if (has('degraded_hpi')) out.degraded_hpi = !e.ec.hhsiRunning;
    /* the runaway has no travel while the bank sits fully out (the shipped full-power IC), and
     * no drive power while the reactor trip is latched — the breakers are open, the rods cannot
     * move (pwr2_engine's !rodDrivePowered branch). Measured before (#818 review): injected after
     * a trip it read "Acting — the control rods are pulling out" with the rods at 0. */
    /* ...and none with the rod drive MG sets tripped (#903): the supply upstream of the breakers
     * is gone, whatever the breakers or a failure to scram did. `true` here is "waiting", so the
     * MG trip is OR-ed in — the Failures tab must not say "pulling out" with the rods at 0. */
    if (has('continuous_rod_withdrawal')) {
      out.continuous_rod_withdrawal = e.rodMgTripped === true || e.rodSteps >= bankSteps() - 0.5 ||
        (e.pt.reactor_trip === true && !e.scramBlocked);   /* ATWS: the breakers are shut (#903) */
    }
    return out;
  };

  /* THE FLOW A FAILURE OF THIS SIZE HAS, OR WOULD HAVE, AT THE CONDITIONS NOW (owner, 2026-12-26: "it could give more info like gpm at
   * current conditions"). { kgs, fluid, waits, shut }: `waits` = the relief valve has not lifted yet, `shut` = the valve that stops the flow
   * now. null for a failure with no flow of its own. Reads only. */
  PWR2Engine.prototype.getFailureFlow = function (id, severity) {
    var e = this.eng, sev = Math.max(0, Math.min(1, +severity)), h = HOLES[id];
    if (!isFinite(sev)) return null;
    if (id === 'stuck_porv_open') {
      var p = EN.breakFlowNow(e, { porv: sev });
      p.waits = !e.pz.porvStuck;
      if (!e.pz.blockOpen) p.shut = 'block_valve';
      return p;
    }
    if (!h) return null;
    var r = EN.breakFlowNow(e, h.node ? { area_m2: holeArea(id, sev), node: h.node } : { area_m2: holeArea(id, sev), inside: h.inside });
    if (!h.node && !h.inside && e.msiv.pos <= 0) r.shut = 'msiv';
    return r;
  };

  PWR2Engine.prototype.getControlState = function () {
    var e = this.eng, ts = this._ts;
    return {
      /* TWO groups in the old engine's field shape — the board looks them up BY ID
       * ('control_rods'/'shutdown_rods') and prints .steps, so the earlier one-entry
       * id:'control' left both position readouts at 0. BOTH GROUPS ARE REAL since #506.3:
       * two banks on the native 0..200 step scale (max_steps says so; the board renders the
       * unit from it), each with its own scram ramp (control 2.5 s, shutdown 2.0 s) and its
       * own manual drive. moving/direction feed the IN-OUT lamps (#306); scram is excluded
       * there by the board itself. */
      rod_groups: [
        { id: 'control_rods', name: 'Control Rods', function: 'control',
          steps: Math.round(e.rodSteps), max_steps: bankSteps(),
          position_pct: 100 * e.rodSteps / bankSteps(),
          moving: !ts.scrammed && e.rodSteps !== e.rodTarget && !(withdrawBlock(e) && e.rodTarget > e.rodSteps),
          /* which rod stop keeps WITHDRAW from moving the rods now ('pr_high_flux', 'ir_high_flux', 'delta_t'), or null; `held`: the button is down */
          withdraw_block: withdrawBlock(e), held: !!e.rodHeld && e.rodSteps !== e.rodTarget,
          direction: e.rodTarget > e.rodSteps ? 1 : (e.rodTarget < e.rodSteps ? -1 : 0),
          speed: e.rodSpeedSel || 'normal', scrammed: !!ts.scrammed,
          /* LIVE since #507 wave 8: the facade's power-dependent RIL — null below its 5 %
           * applicability floor, the pwr1 shape */
          insertion_limit_steps: e._rilSteps === undefined ? null : e._rilSteps,
          at_insertion_limit: e._rodAtLimit === true },
        { id: 'shutdown_rods', name: 'Shutdown Rods', function: 'shutdown',
          steps: Math.round(e.sdSteps), max_steps: bankSteps(),
          position_pct: 100 * e.sdSteps / bankSteps(),
          moving: !ts.scrammed && e.sdSteps !== e.sdTarget,
          direction: e.sdTarget > e.sdSteps ? 1 : (e.sdTarget < e.sdSteps ? -1 : 0),
          speed: e.rodSpeedSel || 'normal', scrammed: !!ts.scrammed,
          insertion_limit_steps: null, at_insertion_limit: false },
      ],
      /* the OPERATOR's lever counts as a demand here too (#552 — same union as the lamp
       * above), and the word is the CONTRACT's: §6.3 and WIRING_REFERENCE both say
       * "open" | "closed", while this line shipped "shut" — a second, separate divergence
       * from the retired plant on the same line */
      porv_demand: (e.pz.porvOpen || e.pz.porvManual) ? 'open' : 'closed',
      porv_block_open: e.pz.blockOpen !== false,
      /* LTOP (#854): the low PORV setpoint is live — the control system's own state, armed off
       * the instrumented cold leg below 322 F (pwr2_pressurizer RELIEF.ltop_*) */
      ltop_armed: e.pz.ltopArmed === true,
      ltop_lift: e.pz.ltopArmed === true && e.pz.porvOpen === true,   /* the controller, not the hand, has the valve open */
      /* DERIVED, not retyped (#538): this was the literal 157.8 — a second written-down copy
       * of the two bank constants, the protection-cadence failure mode. Deriving it makes the
       * drift structurally impossible instead of merely gated, and it is now the SAME currency
       * the manual demand speaks, so the round trip is the identity and the board's MANUAL
       * capture is bumpless. */
      heater_power_pct: ts.pzr_heater_kw !== undefined
        ? 100 * ts.pzr_heater_kw / (PZ.HEATERS.prop_kW + PZ.HEATERS.backup_kW) : 0,
      /* WHAT THE HEATER CONTROLS ARE ASKING FOR, % of the bank (#576). Equal to heater_power_pct
       * unless heaters are stuck on. The buttons and the % box read THIS: off the delivered power,
       * OFF would never light and MANUAL would re-send the stuck heat as the player's own demand. */
      /* a save from before #576, loaded and not yet stepped, has no ask: what they drew IS what was asked */
      heater_ask_pct: 100 * (ts.pzr_heater_ask_kw !== undefined ? ts.pzr_heater_ask_kw : ts.pzr_heater_kw || 0) /
                      (PZ.HEATERS.prop_kW + PZ.HEATERS.backup_kW),
      spray_valve_pct: ts.spray_flow_pct !== undefined ? ts.spray_flow_pct : 0,
      /* THE DEMAND, PUBLISHED SEPARATELY (#564 item 1). `spray_valve_pct` above is DELIVERED
       * flow, and the board was reading it twice — as the operator's own demand box and as
       * the `asked` half of the SPRAY FLOW readout's amber. So the readout's stated purpose,
       * "called for and not arriving", was an identity that is always zero, and the player's
       * setting was erased from the box they typed it into. MEASURED on this plant, both
       * directions: with a standing 60 % demand the pressurizer going SOLID drove the box to
       * 0.0 while the demand stood; and with the operator demanding 0, `stuck_open_spray` drove
       * the box to 100.0 — the board attributing a failed valve to the player. This is the
       * demand BEFORE the physical gates, and it excludes
       * the stuck-valve override on purpose (#200). */
      spray_demand_pct: ts.spray_demand_pct,
      /* WHERE THE SPRAY WATER COMES FROM, and why none arrives (#973): 'loop' | 'charging' | '';
       * 'solid' | 'auto' | 'charging' | ''. Plain names the board turns into words. */
      spray_source: (e._pzr && e._pzr.spray_source) || '',
      spray_no_flow: (e._pzr && e._pzr.spray_no_flow) || '',
      /* THE HEATER BANK'S ELEVATION, so the board draws it where the model loses authority
       * (#473/#573). The plant publishes; the board reads — the #557 shape. There is
       * deliberately no second copy of these two numbers anywhere: `comp_pressurizer.js` draws
       * the band it is handed, so moving `HEATERS.elev_*_pct` moves the drawn bank with it and
       * the modelled and drawn elevations cannot drift apart. */
      heater_elev_pct: [PZ.HEATERS.elev_bot_pct, PZ.HEATERS.elev_top_pct],
      /* WHICH NEUTRON RANGE THE OPERATOR SHOULD BE READING (#598 item 8) — forwarded, never
       * recomputed. Both bands are derived in pwr2_true_state from the P-6/P-10 permissives and
       * the gauge scales; the board colours the two indications green inside their band and
       * grey outside it. Absent on a plant that does not publish them, and the board then keeps
       * its old trip-proximity colouring, byte-identical. */
      nis_sr_inuse_cps: ts.nis_sr_inuse_cps,
      nis_ir_inuse_a:   ts.nis_ir_inuse_a,
      heater_auto: e.pzDrivers.heaters_manual === undefined,
      /* THE OPERATOR'S MANUAL HEATER DEMAND, % of the full bank (#950 Phase 1b, critic M1); null in AUTO.
       * `heater_power_pct` is DELIVERY (zero under a shed); a slider's thumb is the demand. */
      heater_demand_pct: e.pzDrivers.heaters_manual === undefined ? null : 100 * e.pzDrivers.heaters_manual,
      primary_auto_fill: e.primary_auto_fill === true,   /* #950 PRIMARY AUTO-FILL; always false on the full PWR */
      simplified: e.simplified === true,   /* which PWR this is: the Instructor's report after a trip names other controls there (it has no auxiliary feed and no Safety injection) */
      /* #953 PRT SPRAY (automatic 2026-12-18): the demand (the controller's latch, or the manual
       * selector with auto off), whether water is actually going in (vital AC), and the mode */
      prt_spray: e.prtSprayDemand === true,
      prt_spray_auto: e.prtSprayAuto !== false,
      prt_spray_isolated: e.prtSprayIsolated === true,   /* SI closed the makeup line (containment isolation, latched past the SI reset) */
      prt_spray_active: !!(e._lastCtr && e._lastCtr.prt && e._lastCtr.prt.spray_kgs > 0),
      spray_auto: e.pzDrivers.spray_manual === undefined,
      pressure_setpoint: e.pz.setpoint_mpa,
      /* THE DIAL'S OWN SPAN (#598 item 3), 1700-2500 psig. The board's setpoint box declared
       * `[0.1 MPa, pzr safety]` — 15..2484 psi, the RETIRED engine's band captured at script
       * load — so it ACCEPTED an entry this engine will not honour: the operator typed the
       * Mode 5 pressure, `pzr_setpoint_mpa` clamped it to 1700 psig at pwr2_pressurizer.js:686,
       * and the next snapshot snapped the box back with no explanation. The owner read that as
       * "once pressure was set to normal operating pressure, it couldn't be lowered again".
       *
       * The CLAMP is right and stays: WTSM 10.2's operator span is the AT-POWER pressure-control
       * dial, and the cold lineup's sub-floor setpoint is a constructor seed — a standing lineup,
       * not a dialled value (pwr2_engine.js:197-204). Below permissive-11 this plant depressurizes
       * the way the real one does, on spray with the heaters off, not by winding the dial down.
       * What was wrong was a box advertising a span the engine refuses. The plant publishes, the
       * board reads — the #557 shape, and the same law the steam-dump and ADV boxes already
       * follow: "the box refuses anything the engine would silently clamp." */
      pressure_setpoint_range_mpa: [PZ.CONTROL.setpoint_min_mpa, PZ.CONTROL.setpoint_max_mpa],
      /* THE PRESSURE CONTROL BAND'S HALF-WIDTHS, in psi about whatever setpoint the operator
       * has dialled (#576c). Same "the plant publishes, the board reads" shape as
       * `heater_elev_pct` above and for the same reason: `pwr_board_wiring` drew the primary
       * pressure tile's NORMAL band as setpoint -30/+50 psi out of `pwr_config.pressurizer`,
       * captured at SCRIPT LOAD from the RETIRED engine. The centre was already live off
       * `pressure_setpoint` on the line above, so the tile was drawn around the right middle
       * with the wrong width — the #556/#557 family, with this the last member standing on
       * the plant the site runs.
       *
       * -25/+25 psi, and the pair is chosen rather than merely copied: PWR2's sourced ladder
       * (pwr2_pressurizer CONTROL, WTSM Fig 10.2-3, spray corroborated by Ginna ch15 Model 1)
       * is asymmetric and four-tiered — proportional heaters over -15..+15, BACKUP heaters in
       * at -25, spray starting at +25, spray full at +75. A tile has one band, so it gets the
       * two edges that are each an ACTUATION the player can see the plant take, which is what
       * the tile's own comment says NORMAL means. Read from CONTROL, never retyped, so moving
       * the ladder moves the band. */
      pressure_band_psi: [PZ.CONTROL.backup_on_psi, PZ.CONTROL.spray_start_psi],
      /* THE LIVE LEVEL PROGRAM, % of span at the current Tavg (#500). Already computed every
       * step by pwr2_pressurizer and, until now, read by exactly one test — so the board drew
       * the pressurizer level tile's low red edge from a FIXED alarm setpoint while the alarm
       * itself went program-relative. Publishing it lets the tile draw `program + N`, which is
       * the only way an absolute 0-100 % scale can show a deviation alarm at all. */
      pzr_level_program_pct: (e._pzr && e._pzr.level_program_pct !== undefined)
                             ? e._pzr.level_program_pct : 100 * PZ.levelProgram(ts.tavg_c),
      /* the #408 currency (gpm / 450,000) — the board multiplies back to gpm. Demand is a
       * fraction of THIS plant's sourced-scaled max; letdown lineup of its rated point. */
      charging_flow_normalized: (e.cv.chargingDemand === null ? 0 : e.cv.chargingDemand) *
                                RD.cvcs.CVCS.charging_max_gpm() / 450000,
      /* THIS PLANT'S CHARGING CEILING, gpm (#516 item 11, 2026-08-29) — the #576c pattern, and
       * the same defect one system over. The board bounded its charging box at
       * `GPM_CHARGING * RD.PWR_CONFIG.reactivity.charging_max` = the RETIRED engine's 60 gpm,
       * and captured it at SCRIPT LOAD, while `set_charging_flow` two hundred lines up clamps
       * `gpm / CVCS.charging_max_gpm()` into [0,1]. So everything the operator typed between
       * 30.14 and 60 gpm landed on the same full-open valve, under a caption reading "0-60 gpm".
       * #579 derived 30.1 gpm and corrected the MANUAL; the board was left on the retired
       * plant's number. Read from CVCS, never retyped, so a re-derived volume basis moves the
       * box and its caption together. */
      charging_max_gpm: RD.cvcs.CVCS.charging_max_gpm(),
      /* THE FLOW THE PLANT IS ACTUALLY PASSING (#624 item 14), not `letdownOpen x rated`. The
       * lineup-derived form was a board lie on both sides of the letdown split: a cold plant
       * letting down through the RHR cross-connect with the orifices OUT would read 0 while
       * passing the full normal magnitude, and a plant under the 17 % protective isolate would
       * read normal while passing nothing. `_letdownKgs` is the stepped result. */
      letdown_flow_normalized: RD.cvcs.kgsToGpm(e._letdownKgs || 0) / 450000,
      /* the protective isolate, distinct from the orifice lamps below — a shut lineup and an
       * isolated one look identical on those two booleans (#624 item 14) */
      letdown_isolated: e.cv.letdownIsolated === true,
      /* the RHR lineup — real since #507 wave 2 (the valve, not the permissive; the split
       * re-enables the board's ALIGN/ISOLATE/HX controls, which key on hx_fraction) */
      rhr_active: e.rh.running === true,
      rhr_valve_open: e.rh.valve_open === true,
      rhr_hx_fraction: e.rh.hx_fraction,
      /* the OPEN/SHUT selection from the shell latch (row 4, 2026-12-14); before the first
       * command, derived from the boot letdownOpen. The lamps read it — the lineup was once
       * simply absent, so CLOSED was permanently lit (#506.2). */
      letdown_open: typeof e._letdownOpen === 'boolean' ? e._letdownOpen : e.cv.letdownOpen > 0,
      charging_pump_running: e._chargingPumpOn !== false,
      cvcs_auto: this.eng._plcsAuto !== false,
      /* the commanded boron rate — the board's BORATING/DILUTING/HOLD word and the
       * boron_trim channel's read-back both key on this one field (#507 wave 1) */
      boron_adjust: e.cv.boron_rate_cmd || 0,
      /* the simplified plant's shutdown-rod pull warning (owner 2026-12-16; null when safe, absent on the full PWR) */
      sd_pull_warning: e.simplified === true ? EN.ARCADE.sdPullWarning(e) : undefined,
      /* what the makeup path is actually DELIVERING, ppm/s signed (#654) — the batch
       * totalizer counts this, not the command, because the blender clamps at pure water /
       * the acid tank and the plant then delivers less than it was asked */
      boron_rate_delivered: e.cv.boron_rate_delivered || 0,
      /* WHAT HAS BEEN METERED AND HAS NOT YET ARRIVED, ppm signed (#807 review, 2026-09-26) — the
       * boron the blender has put into the VCT and charging line that the RCS has not received
       * (pwr2_cvcs `boron_in_transit_ppm`). ACTUATOR bookkeeping, not a plant measurement (HR1):
       * the makeup integrator knows what it metered and the charging flow says how much has been
       * pushed through, exactly as it knows `boron_rate_delivered` above. The batch-dose books
       * need it to compare against the analyzer, which only sees what has ARRIVED; the board's
       * BORON STATUS reads MIXING while it is non-zero. */
      boron_in_transit_ppm: e.cv.boron_in_transit_ppm || 0,
      /* REAL since the feed train (2026-08-21): the delivered main-feed fraction — the
       * "speed" gauge presentation the board's five reader tiles expect (measured) */
      feed_pump_speed_pct: Math.min(120, e.fw.feed_frac * 100),
      /* THE DEMAND, beside the delivery (#516 item 1). `feed_pump_speed_pct` above is what the
       * pumps are DELIVERING, and it must stay that way — five reader tiles are calibrated to
       * it. This is what the feed train is being ASKED for, which is what a setpoint box has to
       * read back or its arrows fight the pump lag. In MANUAL it is the operator's own number;
       * in AUTO it is the controller's, so the box tracks the channel instead of going stale. */
      feed_demand_pct: Math.min(120, (e._fwDemandFrac !== undefined
                                      ? e._fwDemandFrac : e.fw.feed_frac) * 100),
      /* WHAT FEED IS BEING ASKED FOR, BEFORE THE PUMPS LIMIT IT (#358). `feed_demand_pct` above
       * is clipped to the capacity of the running pumps, so a dead feed train reads as a demand
       * of ZERO there and "asked for, not delivered" cannot be seen. This is the controller's
       * valve call in AUTO and the operator's own number in MANUAL, left standing (#329). Feed
       * isolation shuts the valve in AUTO, so there it is 0: nothing is being asked. */
      feed_asked_pct: Math.min(120, (e.fw.auto ? e.fw.valve * 2 * RD.feedwater.FW.pump_frac_each
                                              : e.fw.manual_frac) * 100),
      feed_coupled: e.fw.auto === true,
      /* the level AUTO is working to now, % (#810): it walks to 65 after a take-over. The controller's own setting, not a plant
       * truth. Null while AUTO is not in control; an old save has none and is on the program. */
      feed_level_sp_pct: e.fw.lvlSp === undefined ? RD.feedwater.FW.program_pct : e.fw.lvlSp,
      feed_level_program_pct: RD.feedwater.FW.program_pct,
      /* THE PER-SYSTEM LATCH LAMPS (#512, owner design): the panel's button carries an
       * ACTUATED color while its function is latched; the panel's own securing click is
       * the unlatch (refused while the live signal stands). fwi_actuated covers BOTH
       * isolation drivers (the hi-hi latch and the feed module's held-SI isolation). */
      si_actuated: e.pt.si === true,
      /* the post-reset re-arm block (2026-12-14, #35): automatic SI is held off until P-4 clears — the board's
       * ECCS MODE word draws it */
      si_rearm_blocked: e.pt.si_rearm_block === true,
      eccs_stop_ready: e.ec.hhsiRunning === true && eccsStopHeld(e) === null,   /* STOP would be taken now */
      mfw_shut_again: e.pt.fwi === true && e.pt.fwi_again === true,   /* the high level shut main feed a second time after a RESTORE (2026-12-28) */
      eccs_auto: e.ec.auto !== false,   /* the ECCS pump switch in AUTO (2026-12-14) */
      afw_auto: e.aw.auto !== false,    /* the aux feed selector in AUTO: standing by or running (2026-12-23) */
      afas_actuated: e.pt.afas_mdafw === true || e.pt.afas_tdafw === true,
      fwi_actuated: e.pt.fwi === true || e.pt.fwi_lo_tavg === true ||
                    (e.pt.si === true && e.fw.isolated === true),
      heaters_shed: ts.pzr_heaters_shed === true,
      condensate_pump_running: ts.condensate_pump_running === true,
      steam_demand_mwe: e.tb.load_target_mwe,
      load_mode: 'manual',
      /* the CAPABILITY list — one dispatch mode exists; the board disables FOLLOW off this
       * (absent list = the old engine, everything enabled) */
      load_modes: ['manual'],
      /* THE EFFECTIVE REFERENCE — what the machine is being asked for RIGHT NOW, which since
       * #624 item 24 WALKS toward the dial at the sourced 5 %/min. This is the plant's readback:
       * the generator MW gauge follows it. */
      /* A trip zeroes the reference at the end of the step, one reading before `turbine_tripped` says so: for that one
       * reading the plant looked UNLOADED and the button's lamp flashed (a large break, 4 of 9 seeds). Both turn together. */
      load_target_mwe: e.tb.tripped && ts.turbine_tripped === false && e._loadWasMwe !== undefined ? e._loadWasMwe : e.tb.load_target_mwe,
      /* the DEMANDED load, distinct from the ramping reference — the board's MW box reads
       * this first so a press computes cur+1 from a number that is not itself moving
       * *(OWNER DIRECTIVE, 2026-08-11: "The generator load increase button doesn't let the user
       * go up more than one press due to the rate increase limit. Let the user raise to the
       * desired level before starting the climb/rate limit.")*. Until #624 item 24 the two
       * fields were the SAME number on this engine, because nothing ramped; the owner's
       * directive was written against the retired plant and is honoured here for the first
       * time. Falls back to the reference for a plant that has not stepped yet. */
      load_cmd_mwe: e._loadDialMwe !== undefined ? e._loadDialMwe : e.tb.load_target_mwe,
      /* the operator's loading rate, MWe/min (#959) — what the turbine card's RATE box reads */
      load_rate_mwe_min: loadRateMweMin(e),
      steam_dump_pct: ts.steam_dump_valve_pct !== undefined ? ts.steam_dump_valve_pct : 0,
      /* real since #506: the dump-mode door is commanded from the board — the DRIVER is the
       * commanded selection (dcDrivers.mode, forwarded each step); the controller default
       * is tavg = auto */
      steam_dump_auto: dumpMode(e) === 'tavg' || dumpMode(e) === 'pressure',   /* not 'off', not 'manual' (2026-12-09) */
      /* THE AMBER AUTO (OWNER RULING 2026-12-14, row 2: "Turbine trip: what if auto mode turns amber when
       * in trip mode and pressing it switches it back to normal (green) mode."). AUTO is OFF-NORMAL, and
       * draws amber, when the mode in service is not the one the turbine calls for — WTSM 11.2
       * (ML11223A294): "Tavg mode at power, steam pressure mode at hot standby / startup / cooldown":
       *   · Tavg mode with the turbine TRIPPED is the C-8 turbine-trip controller (pwr2_dumpctl), which
       *     the trip selects by itself. Kept, not bypassed: the dump follows the trip on its own and
       *     the amber says so.
       *   · steam-pressure mode with the turbine ON LINE is a startup that has latched (startup 14c).
       *   · C-7 (loss of load) armed WITH NO DUMP DEMAND — the stale arm lower power 5e resets (#881).
       *     NOT while the loss-of-load controller is dumping (critic round 1, 2026-12-14, MEASURED: a
       *     cut to 50 % lit amber at once with the dumps 100 % open, and the first press that took
       *     disarmed C-7 mid-transient, dumps 100 -> 0 %, Tavg 588.5 -> 595.7 degF). While it dumps
       *     the lamp stays green and the word says ARMED. The C-7 reset and the mode choice stay two
       *     mechanisms behind one press (set_steam_dump above); the lamp only reports them.
       * NORMAL WITH THE TURBINE STILL TRIPPED IS STEAM-PRESSURE MODE (STM PRESS): the source's hot-standby
       * mode, and the mode the shutdown and cooldown walkthroughs already ask for after the trip. The
       * press selects it (`e.tb.tripped ? 'pressure' : 'tavg'`), so pressing amber AUTO gives green. */
      steam_dump_off_normal: (dumpMode(e) === 'tavg' || dumpMode(e) === 'pressure') &&
        ((ts.dump_c7 === true && !!e._dcr && !(e._dcr.controller_output > 0) && !(e._dcr.dump_demand > 0)) ||
         (dumpMode(e) === 'tavg') === (e.tb.tripped === true)),
      /* THE MODE ITSELF (#629): 'tavg' | 'pressure' | 'off'. `steam_dump_auto` is a boolean
       * over three states, and the two it collapses are the two that behave differently —
       * pressure mode holds the secondary at the DUMP SETPOINT, tavg mode ignores that box
       * entirely. Published so the card's status word can say WHICH controller is in service;
       * the retired engine publishes no such field and the board falls back to its old word. */
      steam_dump_mode: dumpMode(e),
      /* RAMPING (OWNER RULING 2026-09-28: "Does the steam dump have a status indication on it? If
       * so, we could just have that say ramping."). True while pressure mode is still walking its
       * WORKING setpoint down to a lower typed TARGET (pwr2_dumpctl.js RAMP); the walk clamps onto
       * the target exactly, so any gap above 1e-6 MPa (0.00015 psi) is a walk still in progress.
       * The target is the one the DUMP SETPOINT box shows (driver first, as below), so a fresh
       * entry reads RAMPING on the same frame the box reads it. */
      steam_dump_ramping: dumpMode(e) === 'pressure' && !!e.dc &&
        e.dc.pressure_setpoint_mpa - (e.dcDrivers.pressure_setpoint_mpa !== undefined
          ? e.dcDrivers.pressure_setpoint_mpa : e.dc.pressure_target_mpa) > 1e-6,
      adv_pct: ts.adv_valve_pct !== undefined ? ts.adv_valve_pct : 0,
      /* from the latched selection (AUTO vs SHUT command both zero demand); a manual %
       * demand clears the latch */
      adv_auto: e._advMode !== undefined && e._advMode !== null ? e._advMode === 'auto'
                : e.advDemand === 0,
      /* THE SELECTION ITSELF (2026-12-09): 'auto' | 'closed' | 'manual'. A save from before the
       * latch carried `null` (a bare % demand) and reads back as manual when a demand stands. */
      adv_mode: e._advMode === 'auto' || e._advMode === 'closed' || e._advMode === 'manual' ? e._advMode
                : (e.advDemand > 0 ? 'manual' : 'auto'),
      adv_manual_pct: (e.advDemand || 0) * 100,
      adv_setpoint: 1040 / 145.03774,
      adv_setpoint_fixed: true,        /* a sourced constant (§48) — the board darkens its box */
      /* TWO MORE CAPABILITY FLAGS (#567, 2026-08-27), same law as the one above: the board
       * darkens a control the running plant does not carry, and an engine that later grows the
       * machinery stops publishing the flag and gets its control back for free. They exist
       * because both controls were rendered LIVE in front of a refusal — a press could only
       * throw, which is the dead-button class wearing an error message. The refusal texts stay
       * (they are correct and they teach); what changes is that the player is no longer invited
       * to press. */
      sr_detector_fixed: true,         /* no separate detector switch: the P-6 SR block row carries the high voltage (2026-09-26) */
      /* `condenser_cw_temp_fixed` RETIRED at #591 item 1 — the flag was true because the action
       * was refused, and the action was refused for a reason that belonged to the retired
       * plant. The box is live and the sink moves; the board keeps its numberDisabled law for
       * any engine that does not publish `cw_inlet_temp_c`. */
      cw_inlet_temp_c: e.cd.cw_inlet_c,
      /* AND THE RANGE, published rather than left to the board (#591 item 1). The board's
       * NUM_BOUNDS_BASE entry read `RD.PWR_CONFIG.turbine.cw_inlet_min_c/max_c` captured at
       * script load — the RETIRED plant's 35-85 degF — against this plant's 35-95 degF, so
       * the box would have refused the ten degrees that contain the C-9 removal point and
       * the turbine trip: the whole reason the control teaches anything. Same shape as the
       * charging ceiling (#516 item 11) and the pressure band (#576c). Derived from
       * pwr2_condenser's own constants, never retyped. */
      cw_inlet_range_c: [(CD.COND.cw_min_f - 32) * 5 / 9, (CD.COND.cw_max_f - 32) * 5 / 9],
      /* the design inlet, for the service's walkthrough reset (#968) */
      cw_inlet_design_c: (CD.COND.cw_design_in_f - 32) * 5 / 9,
      /* the condenser's factor on the turbine's work, 1 at the design inlet (#968): the instructor tells an OUTPUT the
       * water holds off a row from one LOAD does. A pre-#968 save has none until its first step. */
      work_frac: typeof e.cd.work_frac === 'number' && isFinite(e.cd.work_frac) ? e.cd.work_frac : 1,
      /* `steam_dump_open_fixed` RETIRED 2026-12-09 (owner ruling: "Can we make the steam dump
       * Manual button work?"). The #570 OPEN button that could only throw is now MAN, a working
       * manual position station (set_steam_dump {mode:'manual', pct}); the flag that darkened it
       * is no longer published. The manual demand, in per cent: */
      steam_dump_manual_pct: (e.dcDrivers.manual_frac || 0) * 100,
      /* C-9 (condenser available) gates actuation in every mode (pwr2_dumpctl); published so a
       * manual demand that moves nothing says why on the card instead of reading as a dead box. */
      steam_dump_c9: ts.dump_c9 !== false,
      steam_dump_c9_cause: ts.dump_c9_cause || null,   /* #874: circ_water | vacuum | null */
      steam_dump_p12: !!(e._dcr && e._dcr.p12),   /* held shut on low temperature (#893) */
      steam_dump_c7: ts.dump_c7 === true,   /* loss-of-load armed, until AUTO resets it (#881) */
      /* the CONTROLLER's live setpoint, not the driver override: dcDrivers only carries a
       * value after the operator sets one, so the box read 0 psi until first touched —
       * dc.pressure_setpoint_mpa holds the 7.03 MPa (1019 psi) Ginna no-load anchor */
      steam_dump_setpoint: e.dcDrivers.pressure_setpoint_mpa !== undefined
        ? e.dcDrivers.pressure_setpoint_mpa
        : (e.dc && e.dc.pressure_target_mpa !== undefined ? e.dc.pressure_target_mpa   /* typed */
          : (e.dc && e.dc.pressure_setpoint_mpa !== undefined ? e.dc.pressure_setpoint_mpa : 7.03)),
      governor_valve_pct: ts.governor_valve_pct !== undefined ? ts.governor_valve_pct : 0,
      hpi_active: ts.hpi_active === true,
      eccs_mode: ts.eccs_mode,
      eccs_pumps_running: ts.eccs_pumps_running === true,
      /* LIVE since #511 — the tank and the MSIV are real machinery; the #509 item 11
       * *_fixed capability flags retired exactly as designed (an engine that grows the
       * model stops publishing the flag and the valve symbol comes back operable). */
      accumulator_valve_open: ts.accumulator_valve_open === true,
      /* THE REAL VALVE POSITION since #562 — this used to be `running ? 100 : 0`, a second
       * name for the run lamp. It reported 100 through the whole unbounded fill and 0 for a
       * running pump against a shut throttle, so the one readback that could have told the
       * player their throttle command had not landed agreed with the command that had not
       * landed. VALVE POSITION, not delivered flow: `afw_flow_normalized` is the delivery,
       * and the two disagreeing is the diagnosis (a shut block valve, a dead motor). */
      afw_throttle_pct: 100 * (e.aw.throttle === undefined ? 1 : e.aw.throttle),
      /* THE FULL SCALE `afw_flow_normalized` IS NORMALIZED ON (#557). This plant's combined
       * sourced rating, 86.2 gpm — NOT the 640 gpm the board used to hold as a literal, which
       * was the retired plant's fraction-of-rated-feed basis. Same shape as `load_modes`
       * above: a capability/scale the consumer reads, absent on an engine that does not
       * publish it. The number is the plant's, so the plant says it. */
      afw_flow_gpm_full: RD.afw.ratedGpm(),
      sr_energized: ts.sr_energized === true,
      msiv_open: ts.msiv_open === true,
      /* WHY THE MSIV IS SHUT (MSLI board cause): 'msli_steam_flow' (high-high steam flow with SI,
       * Ginna B 3.3.2 Fn 4e) | 'msli_ctmt' (high-high containment pressure) | 'auto' (a scripted
       * automatic close, close_msiv {cause:'auto'}) | 'operator' | null
       * (open, or shut with no record — an old save or a starting lineup). Protection state, the
       * si_actuated class: what the logic did, not a plant reading. */
      msiv_close_cause: e.msiv && e.msiv.open === false && e.msiv.cause ? e.msiv.cause : null,
      /* flow_pct is what the board's pump animation SPINS on (pumpProps speed) — without it
       * the driver computed NaN and the RCP impeller froze with its pipe ports dark
       * (#506.5, measured). pump_flow_pct is the true-state's own loop-flow fraction. */
      /* speed_pct is the ROTOR's own speed (omega / rated, the inertia coastdown in pwr2_sources), what the pump art spins on
       * (#825). flow_pct is TOTAL loop flow and never reaches zero (natural circulation: 3.9 % in cold shutdown with the pump
       * off), so an animation driven by it kept turning a stopped pump. */
      pumps: [{ id: 'rcp', running: !e.sys.pumpTripped,
                speed_pct: (e.sys.omega !== undefined && RD.sources.PUMP.w_rated) ? 100 * e.sys.omega / RD.sources.PUMP.w_rated : undefined,
                flow_pct: ts.pump_flow_pct !== undefined ? ts.pump_flow_pct
                          : (e.sys.pumpTripped ? 0 : 100) }]
    };
  };

  /* THE TWO-LAYER MIRROR (#507 wave 3). PWR2 runs two instrument layers over one truth —
   * the engine's internal channels (the RPS's) and the reused pwr1 layer (the BOARD's,
   * `this.instruments`) — the declared parallel-phase shape. The mappers can only reach the
   * engine, so an injected instrument failure corrupted the internal channels and was
   * INVISIBLE on the board (measured, #507 recon). This mirror applies the same failure to
   * the shell layer.
   *
   * ONE DEFINITION PER FAILURE (#899). Applying it twice gave two different faults: `noisy` was
   * x12 on one sigma and x5 on another, and protection's pressure swung 305 psi behind a gauge
   * that moved 29. So where the plant has its own transmitter for the channel, THAT is the
   * failure and the gauge shows its reading, pegged at the end of its own scale
   * (`failed_readings` in _instrExtras); what this
   * mirror sets is then only the board's "failed" flag. It still owns the board-only channels
   * (rcs_flow, boron_analyzer, porv_indicator...), which have no twin to read. */
  PWR2Engine.prototype._mirrorInstr = function (cmd) {
    var a = cmd.action, sIns = this.instruments;
    function idOf(c) {
      var i = c.instrument_id !== undefined ? c.instrument_id : c.instrument;
      return (typeof i === 'string' && TWIN_OF_INTERNAL[i]) || i;   /* #849: flag the board id */
    }
    if (a === 'set_instrument_failure') {
      var id = idOf(cmd), mode = cmd.mode;
      var mval = cmd.stuck_value !== undefined ? cmd.stuck_value : cmd.value;
      if (mode === 'noisy') sIns.setFailure(id, 'noisy', mval);        /* value = sigma multiplier */
      else if (mode === 'drift') sIns.setFailure(id, 'drift', mval);   /* value = rate */
      else if (mode === 'dead') sIns.setFailure(id, 'dead');
      else if (mode === 'fail_low' || mode === 'fail_high') {
        /* a board-only channel rails on its own spec (#899): it used to have no range here, so
         * fail_low / fail_high froze it at its healthy reading */
        var fr = boardNumericChannel(id) ? root.RD.PWR_CONFIG.instruments[id].range : undefined;
        sIns.setFailure(id, 'stuck', fr && fr[mode === 'fail_low' ? 0 : 1]);
      } else sIns.setFailure(id, 'stuck', mval);
    } else if (a === 'clear_instrument_failure') {
      var cid = idOf(cmd);
      if (typeof cid === 'string') sIns.clearFailure(cid);
      else Object.keys(sIns.failed || {}).forEach(function (k) { sIns.clearFailure(k); });
    } else if (a === 'clear_all_failures') {
      Object.keys(sIns.failed || {}).forEach(function (k) { sIns.clearFailure(k); });
    } else if (a === 'inject_failure' || a === 'clear_failure') {
      var def = root.RD.PWR_CONFIG && root.RD.PWR_CONFIG.protection &&
                root.RD.PWR_CONFIG.protection.failures &&
                root.RD.PWR_CONFIG.protection.failures[cmd.failure_id];
      if (def && def.type === 'instrument') {
        if (a === 'inject_failure') sIns.setFailure(def.instrument_id, def.mode, def.stuck_value);
        else sIns.clearFailure(def.instrument_id);
      }
    }
  };

  var MIRRORED = { set_instrument_failure: 1, clear_instrument_failure: 1,
                   clear_all_failures: 1, inject_failure: 1, clear_failure: 1 };

  /* "STUCK, at the current reading" MEANS THE GAUGE'S READING (#899) — the one the player is
   * looking at. Each layer used to freeze at its own, half a percent of level apart. */
  PWR2Engine.prototype._freezeAtGauge = function (cmd) {
    var def = cmd.action === 'inject_failure' && root.RD.PWR_CONFIG && root.RD.PWR_CONFIG.protection &&
              root.RD.PWR_CONFIG.protection.failures && root.RD.PWR_CONFIG.protection.failures[cmd.failure_id];
    var src = def && def.type === 'instrument' ? def : cmd.action === 'set_instrument_failure' ? cmd : null;
    if (!src || src.mode !== 'stuck' || src.stuck_value != null || cmd.value != null) return cmd;
    var rd = this.instruments.reading[src.instrument_id !== undefined ? src.instrument_id : src.instrument];
    return typeof rd === 'number' ? Object.assign({}, cmd, { stuck_value: rd }) : cmd;
  };

  PWR2Engine.prototype.applyCommand = function (cmd) {
    if (!cmd || !cmd.action) throw new Error('pwr2_shell: a command needs an action');
    cmd = this._freezeAtGauge(cmd);
    var a = cmd.action;
    /* `lineup` IS A START'S, NOT A COMMAND'S (critic round 2, 2026-12-11): honoured only while the service applies a
     * free-play start's `setup` (simulation_service `_beginStartScript` opens `_startSetupOpen` around that loop). From
     * the instructor, a mission or the console it is stripped, so the 1600 psig lock still refuses the close. */
    if (cmd.lineup !== undefined && this._startSetupOpen !== true) {
      var cl = {}; for (var kk in cmd) if (kk !== 'lineup') cl[kk] = cmd[kk]; cmd = cl;
    }
    if (MAPPED[a])  {
      MAPPED[a](this.eng, cmd);
      if (MIRRORED[a]) this._mirrorInstr(cmd);
      /* reset_rps: the kernel reads back getTrueState() to judge the reset (control_kernel
       * resetRps), and _ts is the PREVIOUS step's snapshot — judged against it, a reset
       * that just succeeded was reported "rods not inserted" (#509 item 1, measured). Patch
       * the one field the reset changed; ts.scrammed IS pt.reactor_trip (pwr2_true_state),
       * so no re-step and nothing else can have moved. */
      if (a === 'reset_rps' && this._ts) this._ts.scrammed = this.eng.pt.reactor_trip === true;
      return { ok: true, action: a };
    }
    if (REHOMED[a]) { REHOMED[a](this.eng, cmd); if (MIRRORED[a]) this._mirrorInstr(cmd); return { ok: true, action: a, rehomed: true }; }
    if (REFUSED[a] !== undefined) {
      throw new Error('pwr2_shell: "' + a + '" REFUSED — ' + REFUSED[a]);
    }
    throw new Error('pwr2_shell: unknown action "' + a + '" — not in any registry');
  };

  PWR2Engine.prototype.reset = function () {
    var opts = this._opts || {};
    this.eng = EN.createEngine(engineOpts(opts));
    this._ts = EN.step(this.eng, 0.02);
    this.instruments = new root.RD.PWRInstruments(root.RD.PWR_CONFIG, opts.seed);
    this.instruments.reset(this._ts, this._instrExtras());
    this.instruments.update(this._ts, 0.02, this._instrExtras());
    this.seed = this.instruments.seed;   // #769: keep the stored copy in sync with a reset
  };

  /* ---- save/load: schema pwr2-1.0 (see header — pwr-1.0 is deliberately NOT loadable) ---- */
  PWR2Engine.prototype.saveState = function () {
    var e = this.eng;
    /* strip the two non-serializable links; JSON round-trips the rest (plain data by design) */
    var extraMass = e.sys.extraMass;
    delete e.sys.extraMass;
    var chs = {};
    Object.keys(e.ins.channels).forEach(function (id) {
      var c = e.ins.channels[id];
      chs[id] = { lag1: c.lag1, lag2: c.lag2, noise: c.noise, rngState: c.rngState };
    });
    /* the READINGS dict itself rides along: the facade's control/RPS drivers read it one step
     * old, and a load that left it empty would hand them the first-step truth fallback for one
     * step — measured as a 6th-decimal divergence that cascades (bit-exactness is the bar) */
    var insReading = {}, insNonFinite = [];
    Object.keys(e.ins.reading).forEach(function (id) {
      var v = e.ins.reading[id];
      insReading[id] = v;
      /* #555: the JSON round trip below maps NaN to null, and isFinite(null) is TRUE — so a
       * channel with no true driver (Mode 4, Hot Shutdown's steam_flow) came back as a hard
       * ZERO that every finite guard in the tree accepts, and the three-element feed
       * controller's flow element read a standing -0.0750 error that drove the regulating
       * valve shut. NAME the non-finite ids and re-install NaN on load: a dead channel stays
       * dead, which is what bit-exactness means here. */
      if (typeof v === 'number' && !isFinite(v)) insNonFinite.push(id);
    });
    var body = {
      sys: e.sys, rx: e.rx, sg: e.sg, tb: e.tb, rl: e.rl, cd: e.cd, dc: e.dc, cv: e.cv,
      ec: e.ec, aw: e.aw, fw: e.fw, dm: e.dm, pt: e.pt, pz: e.pz, ctm: e.ctm, rh: e.rh,
      brk: e.brk || null,
      ins: { noiseScale: e.ins.noiseScale, failure: e.ins.failure, channels: chs,
             reading: insReading, nonFinite: insNonFinite },
      ts: this._ts,                                   /* the published snapshot, restored as-is */
      shellIns: this.instruments.save(),              /* pwr_instruments' own documented API */
      scalars: {
        rodTarget: e.rodHeld ? e.rodSteps : e.rodTarget, rodSteps: e.rodSteps, simTime: e.simTime,
        /* the second bank + the S/M/F selection + the shell display latches (#506) — an old
         * save without them lands on the constructor's withdrawn/normal defaults, which is
         * the pre-#506 state exactly */
        /* `rodTarget` of a held button is the end of travel: above, it is saved as the position, for nobody holds a button in a loaded game (critic, 2026-12-25) */
        sdTarget: e.sdTarget, sdSteps: e.sdSteps, rodSpeedSel: e.rodSpeedSel,
        _advMode: e._advMode, _chargingPumpOn: e._chargingPumpOn, _letdownOpen: e._letdownOpen,
        _rcpSecured: e._rcpSecured,   /* the handswitch's SECURED/LOST split (#507 wave 9) */
        /* THE OPERATOR'S DIALLED LOAD TARGET (#624 item 24) — the ask, distinct from the
         * ramping reference in `tb`. An old save without it lands on undefined and the first
         * step seeds the dial from the restored reference, i.e. effective = dialled, which is
         * the pre-limiter state exactly. */
        _loadDialMwe: e._loadDialMwe,
        /* the operator's LOAD RATE (#959), always written since the default changed (2026-12-28); a save without it reads LOAD_RATE.before */
        _loadRateMweMin: loadRateMweMin(e),
        _scramT: e._scramT, _manualTrip: e._manualTrip, _lastTrip: e._lastTrip,
        _rodStopSig: e._rodStopSig, _runbackSig: e._runbackSig, _rbT: e._rbT,
        _rbActive: e._rbActive, _pzRelief: e._pzRelief, _pzReliefH: e._pzReliefH,
        /* the runback's cycle latch (#907) — an old save carries none; restore migrates it from
         * `_rbT` (see the restore below) */
        _rbOn: e._rbOn,
        /* the outsurge-heat and SI-boron one-step carriers (#510 batches 1+3) — old saves
         * land on 0, healthy */
        _pzSurgeHeat: e._pzSurgeHeat, _pzSprayHeat: e._pzSprayHeat, _pzAuxKgs: e._pzAuxKgs, _eccsKgs: e._eccsKgs,
        /* the stepped letdown flow the board reads back (#624 item 14) — an old save lands on
         * the constructor's 0 and the first step overwrites it, so a restored plant shows a
         * zero letdown for the length of one broadcast at worst */
        _letdownKgs: e._letdownKgs,
        /* the SGTR stream's one-step carriers (#507 wave 5) — old saves land on 0, healthy */
        _sgtrKgs: e._sgtrKgs, _sgtrH: e._sgtrH,
        /* the break's live containment backpressure carrier (#543) — an old save lands on
         * undefined and the break rides the sourced 0 psig default for ONE step, the
         * pre-fix constant exactly */
        _ctP: e._ctP,
        /* CONTAINMENT ESF: the spray and fan response clocks and the one-shot fan realign (#910).
         * Unsaved, a load or Rewind inside a large break re-ran both sourced response times:
         * the fans off 43.9 s and spray started over; and with SI already reset the realign
         * never came back at all. An old save carries none of them and restarts the clocks,
         * its pre-fix behaviour. */
        _spray_t: e._spray_t, _fan_t: e._fan_t, ctmtFanDemand: e.ctmtFanDemand,
        /* the wave-6 failure levers (#507) — old saves land on the healthy defaults;
         * aw.blocked and the pzDrivers seats ride their own saved objects */
        scramBlocked: e.scramBlocked, runaway: e.runaway,
        /* #903: the rod drive MG set trip. An old save has none: MG sets running (migrated below). */
        rodMgTripped: e.rodMgTripped === true,
        /* THE SIMPLIFIED PWR PROFILE (#950): the plant's identity, not a lineup — a save made on the
         * Simplified PWR must load as one. An old save has none: the shipped plant (migrated below). */
        simplified: e.simplified === true,
        /* #950 PRIMARY AUTO-FILL (coordinator proposal 2026-12-16). An old save has none: ON on the
         * simplified plant, off on the full PWR (migrated below). */
        primary_auto_fill: e.primary_auto_fill === true,
        /* #953 PRT SPRAY latch/selector and (2026-12-18) the auto mode. An old save has neither:
         * latch OFF, auto ON (migrated below). */
        prtSprayDemand: e.prtSprayDemand === true,
        prtSprayAuto: e.prtSprayAuto !== false,
        prtSprayIsolated: e.prtSprayIsolated === true,
        /* COLD WATER INJECTION's settings + running total (owner request 2026-12-09). An old
         * save lands on undefined: no injection, the pre-row plant exactly. */
        cwi: e.cwi || null, _cwiKgs: e._cwiKgs || 0,
        /* THE STEAM LINE BREAK (2026-12-14) — the break itself is the seat. An old save has none:
         * no break (migrated below). */
        slb: e.slb || null, _slbKgs: e._slbKgs || 0,
        /* THE CASUALTY SEATS THAT READ NOTHING ELSE (#551, #671 — added on the #671 quality
         * pass, 2026-09-18; joined by `_lofwInjected` on #785 and `_afwFailureInjected` on #787,
         * both 2026-09-18). Every other row in `engineActiveFailures` is derived from plant
         * state that is already in this blob; these four are seats PRECISELY because the state
         * they stand for (`tb.tripped`, `sys.pumpTripped`, `fw.pumpA`/`pumpB`, `aw.blocked`) is
         * reached by the plant — or the operator — on its own, so a save that dropped them came
         * back with the casualty INVISIBLE and its row gone from the Failures tab while the
         * underlying state stayed exactly as injected.
         * MEASURED before the #671 fix: inject -> ["rcp_trip"] / ["turbine_trip"], save, load ->
         * [] for both, pumpTripped still true. An old save without them lands on undefined,
         * i.e. the pre-seat state exactly. */
        _rcpTripInjected: e._rcpTripInjected, tbTripFailed: e.tbTripFailed,
        _lofwInjected: e._lofwInjected, _afwFailureInjected: e._afwFailureInjected,
        _Qox: e._Qox, _cdAvail: e._cdAvail, _plcsAuto: e._plcsAuto,
        /* the SG shrink/swell filter state (#872) — BOTH gauges' driver (the shell reads the
         * engine's `_sgShift`). #548's lesson: measured 7.48 % NR high after a rewind inside a
         * scram when the old driver was left out. A save without it PRIMES to the present
         * flow (stepSwell) — loadState empties the fresh shell's full-power prime first, else the
         * save's own flow reads as a flow drop (a false ~40 % NR shrink, H1) — i.e. a quiet gauge. */
        swell: e.swell,
        _tavgPrev: e._tavgPrev, _tavgRate: e._tavgRate, advDemand: e.advDemand,
        advBlock: e.advBlock, cwPumps: e.cwPumps,
        /* the condenser air leak's severity (#530 critic H1) — an old save without it loads the
         * constructor's 0, i.e. no leak; the air already in the shell rides cd.air_frac */
        airLeak: e.airLeak,
        /* the electrical state (#507 wave 4) — an old save without it lands on the
         * constructor's healthy grid, which is the pre-wave-4 plant exactly */
        elec: e.elec,
        /* the MSIV (#511) — an old save without it lands on the constructor's open valve,
         * which is the pre-#511 plant exactly (the accumulator rides inside ec) */
        msiv: e.msiv,
        pzDrivers: e.pzDrivers, dcDrivers: e.dcDrivers,
        /* THE RATED SCALE (#563 item 3) — every secondary normalization's denominator. Its
         * twin `M_nominal` rode the save too while it was the booting IC's own mass; since #862
         * it is the rated inventory on every preset, so it is a constant, and an old save's
         * copy is dropped at load (an old Mode 4 save would otherwise read 100 % for ever). */
        rated_steam: e.rated_steam
      }
    };
    var out = JSON.parse(JSON.stringify(body));      /* deep copy, and PROVES serializability */
    e.sys.extraMass = extraMass;
    return { schema: this.schema, state: out };
  };

  PWR2Engine.prototype.loadState = function (saved) {
    if (!saved || saved.schema !== 'pwr2-1.0') {
      throw new Error('pwr2_shell: schema "' + (saved && saved.schema) + '" REFUSED — pwr2-1.0 ' +
        'only. pwr-1.0 saves are not loadable BY DESIGN (D4 §5): inventing node-level ' +
        'distribution from lumped values would be fabrication indistinguishable from physics.');
    }
    var st = JSON.parse(JSON.stringify(saved.state));
    var e = this.eng;
    ['sys', 'rx', 'sg', 'tb', 'rl', 'cd', 'dc', 'cv', 'ec', 'aw', 'fw', 'dm', 'pt', 'pz', 'ctm', 'rh']
      .forEach(function (k) { e[k] = st[k]; });
    e.brk = st.brk || null;
    /* #946 MIGRATION (2026-12-23): a pump seal leak saved before it choked carries the area fitted to
     * the old law; the same leak at operating pressure needs the refitted one. */
    if (e.brk && e.brk.node === 'rcp' && !e.brk.choked) { e.brk.area_m2 *= SEAL_REFIT; e.brk.choked = true; }
    /* #515 MIGRATION (2026-08-25): a pre-two-region save carries m_pzr/h_bar/V_liq and no
     * region states — reconstruct the vessel the HEM enthalpy implied (pwr2_pressurizer
     * migrateState), BEFORE the seat is re-linked to it */
    PZ.migrateState(e.pz, e.sys.P);
    /* M7 MIGRATION (2026-12-14): a save from before the ECCS AUTO/MAN switch has no `ec.auto`; it was AUTO
     * then (every SI signal started the pumps), so absent = AUTO. */
    if (e.ec && e.ec.auto === undefined) e.ec.auto = true;
    /* 2026-12-23 MIGRATION: a save from before the aux feed selector was armed whatever was pressed, in every mode */
    if (e.aw && e.aw.auto === undefined) e.aw.auto = true;
    /* #810 MIGRATION: a save from before AUTO's take-over has no `fw.lvlSp`. Main feed in control was on the program; anything else
     * takes over when AUTO is pressed (left absent, AUTO pressed before the first step went straight to the program: the old cold shock) */
    if (e.fw && e.fw.lvlSp === undefined) e.fw.lvlSp = e.fw.auto && !e.fw.isolated && !e.fw.overfeed ? RD.feedwater.FW.program_pct : null;
    /* #544 MIGRATION: a pre-air-ledger save carries the water-only U_water_kJ — reconstruct
     * the total at the saved temperature (exact residual continuity), same pattern */
    root.RD.pwr2.containment.migrateState(e.ctm);
    /* #866 MIGRATION: xenon on the old burnout scale */
    root.RD.pwr2.kinetics.migrateState(e.rx && e.rx.kin);
    /* #864 MIGRATION: the RHR exchanger is hardware, a constant now, never the save's (204.1 kW/K before) */
    if (e.rh) e.rh.UA = root.RD.pwr2.rhr.designUA();
    /* re-link 1: the pressurizer's seat on the conservation core */
    e.sys.extraMass = PZ.extraMassFn(e.pz);
    e.sys.M_rated = e.M_nominal;         /* #928: an old save's loop has no rated inventory */
    /* #929 MIGRATION: the half-inventory flag's old name; and the cooling #928's fill rate still owed a node (52 MJ at
     * most, about a second of decay heat), which nothing pays any more, is dropped */
    if (e.sys.flowCeiling !== undefined) { e.sys.halfEmpty = e.sys.flowCeiling; delete e.sys.flowCeiling; }
    e.sys.nodes.forEach(function (n) { delete n.owed_kJ; });
    /* re-link 2: the internal channels' saved dynamic state onto fresh spec references */
    e.ins = IN.createInstruments({ noise_scale: st.ins.noiseScale });
    Object.keys(st.ins.channels).forEach(function (id) {
      if (!e.ins.channels[id]) return;
      var c = e.ins.channels[id], sc = st.ins.channels[id];
      c.lag1 = sc.lag1; c.lag2 = sc.lag2; c.noise = sc.noise; c.rngState = sc.rngState;
    });
    e.ins.failure = st.ins.failure;
    /* VOTE-REMOVAL MIGRATION (owner ruling 2026-12-14, "B."): an rc23-rc25 save carries the
     * retired 2-of-3 pressure channels (failure slot, reading) and the PORV pair's two flags.
     * Drop them; the single valve's own `porvOpen` was already "either of the pair open". */
    ['primary_pressure_2', 'primary_pressure_3'].forEach(function (id) {
      if (e.ins.failure) delete e.ins.failure[id];
      if (st.ins.reading) delete st.ins.reading[id];
    });
    if (e.pz) { delete e.pz.porvOpenA; delete e.pz.porvOpenB; }
    Object.keys(st.ins.reading || {}).forEach(function (id) { e.ins.reading[id] = st.ins.reading[id]; });
    /* #555: JSON wrote every non-finite reading out as null. Put the NaN back — the save
     * NAMES which ids were non-finite precisely so the load does not have to guess, and a
     * restored null would otherwise pass isFinite() and be read as a hard zero for ever. */
    (st.ins.nonFinite || []).forEach(function (id) { e.ins.reading[id] = NaN; });
    delete st.scalars.M_nominal;               /* #862 — a constant now, never the save's */
    Object.keys(st.scalars).forEach(function (k) { e[k] = st.scalars[k]; });
    e.rodHeld = false;   /* a load or a Rewind lets go of the rods */
    /* ROW 4 MIGRATION (2026-12-14, letdown OPEN/SHUT): a save from the four-lineup board carries
     * `_letdownAB`, and an A-only or B-only lineup left the half fraction. Any orifice in loads
     * OPEN at the full fraction; both out stays SHUT. */
    if (st.scalars._loadRateMweMin == null) e._loadRateMweMin = LOAD_RATE.before;   /* made while an untouched box read 5 (default 2 since 2026-12-28) */
    if (st.scalars._letdownAB && typeof e._letdownOpen !== 'boolean') e._letdownOpen = !!(e._letdownAB.a || e._letdownAB.b);
    delete e._letdownAB;
    if (st.scalars._letdownAB && e.cv && e.cv.letdownOpen > 0 && e.cv.letdownOpen < 1) e.cv.letdownOpen = 1;   /* old saves only: set_letdown_flow still makes fractions */
    /* #907 MIGRATION: a pre-#907 save has no `_rbOn`. Its `_rbT` only ever ran while the signal
     * stood (it reset to 0 the step the signal dropped), so `_rbT > 0` means a cycle was running:
     * resume it at that point in the window. `_rbT` 0 lands on an idle cycle. */
    if (st.scalars._rbOn === undefined) e._rbOn = st.scalars._rbT > 0;
    /* #903 MIGRATION: a save from before the MG set trip has the MG sets running. Explicit,
     * because a missing scalar would otherwise keep whatever the live session held. */
    if (st.scalars.rodMgTripped === undefined) e.rodMgTripped = false;
    /* #950 MIGRATION: a save from before the Simplified PWR profile is the shipped plant. Explicit,
     * like the MG set above. The profile also rides `_opts`, so a reset() after the load rebuilds
     * the SAME plant rather than the constructor's. */
    if (st.scalars.simplified === undefined) e.simplified = false;
    /* #950 PRIMARY AUTO-FILL MIGRATION: a save from before the switch loads ON on the simplified
     * plant (the rc9 behaviour it was saved with), false on the full PWR. */
    if (st.scalars.primary_auto_fill === undefined) e.primary_auto_fill = e.simplified === true;
    /* #953 PRT SPRAY MIGRATION: a save from before the spray existed loads it OFF — the only state
     * the tank could have been in when it was saved. */
    if (st.scalars.prtSprayDemand === undefined) e.prtSprayDemand = false;
    /* AUTOMATIC PRT SPRAY MIGRATION (2026-12-18): every save from before it loads AUTO — the board
     * has no manual control left. A pre-auto save with the operator's spray ON keeps the latch, so the
     * controller carries it down to 120 degF and drops it there. */
    if (st.scalars.prtSprayAuto === undefined) e.prtSprayAuto = true;
    if (st.scalars.prtSprayIsolated === undefined) e.prtSprayIsolated = false;   /* pre-isolation saves: open (an active SI re-closes it next step) */
    /* #950 DUMP MODE MIGRATION (2026-12-17): a Simplified save from before the steam-pressure dumps carries no selection
     * (its board has no dump control, so no player ever chose one) and would load in Tavg mode -- the load cut that lowered
     * Tavg. It loads in steam pressure mode with the dump anti-windup, as a new Simplified plant boots (pwr2_engine create). */
    if (e.simplified === true && e.dcDrivers && e.dcDrivers.mode === undefined) e.dcDrivers.mode = 'pressure';
    if (e.simplified === true && e.dcDrivers) e.dcDrivers.pressure_int_floor_zero = true;
    this._opts = Object.assign({}, this._opts, { simplified: e.simplified === true });
    /* STEAM LINE BREAK MIGRATION (2026-12-14): a save from before the break has none. Explicit,
     * for the same reason as the MG set above. */
    if (st.scalars.slb === undefined) { e.slb = null; e._slbKgs = 0; }
    /* a save from the short-lived option A (2026-12-14, removed by the owner's ruling "B") may
     * carry `slbRec` and `slb.m0` / `slb.out_kg`: nothing reads them now, so drop them */
    delete e.slbRec;
    if (e.slb) { delete e.slb.m0; delete e.slb.out_kg; }
    /* #872 MIGRATION: a save from before the swell filter carries no `scalars.swell`. The fresh
     * shell's reset() PRIMED eng.swell at ITS full-power flow (f_dev = f_rec = 1), and the next
     * step against the saved plant's own flow read that as a rapid flow drop: MEASURED a false
     * shrink of about 40 % NR on a hot_zero_power save (sg_lolo_level trip). Emptying it lets
     * stepSwell prime at the saved plant's OWN flow, i.e. a quiet gauge. */
    if (!st.scalars.swell) { e.swell = {}; e._sgShift = 0; }
    /* FLOW METER MIGRATION (2026-12-27): an older save has no flow past the taps. The loop's own flow, or 0 where the
     * cooldown system was moving the water (pwr2_engine's hold): at or below the hold with it running. */
    if (e.sys.mdot_tap === undefined) {
      e.sys.mdot_tap = e.rh && e.rh.running && e.sys.mdot_loop < 1.01 * root.RD.pwr2.rhr.RHR.circulation_kgs ? 0 : e.sys.mdot_loop;
      e.sys.h_tap_credit = 0;
    }
    if (e._advMode === 'closed') e.advBlock = false;   /* a save from before #875: CLOSED did not hold */
    /* #511 MIGRATIONS (the CHANGELOG migration-note pattern): a pre-#511 save carries no
     * MSIV and no accumulator — both land on the constructor's healthy at-power lineup
     * (valve open, full tank), which is the pre-#511 plant plus the new machinery. */
    if (!e.msiv) e.msiv = { open: true, pos: 1 };
    if (e.ec && !e.ec.acc && root.RD.pwr2.eccs.createAccumulator) {
      e.ec.acc = root.RD.pwr2.eccs.createAccumulator({});
    }
    this._ts = st.ts;                          /* the same step's own snapshot — no re-derive */
    /* a save from before the vessel head was published (1.12.0): worked out from the saved plant, or the head is drawn wrong until the first step */
    if (this._ts && this._ts.vessel_head_temp_c === undefined) root.RD.pwr2.trueState.putHead(this._ts, e.sys.nodes.filter(function (n) { return n.id === 'vessel_heads'; })[0], e.sys.P);
    this.instruments.load(st.shellIns);
    this.seed = this.instruments.seed;   // #769: keep the stored copy in sync with a restore
    /* VOTE-REMOVAL MIGRATION (owner ruling 2026-12-14, "B."): an rc23-rc25 save's class
     * instruments carry the retired channel check and the two retired channels; drop them so
     * nothing republishes a frozen value */
    ['lagged', 'reading', 'failed'].forEach(function (k) {
      var o = this.instruments[k];
      if (o) ['pzr_press_channel_dev', 'primary_pressure_2', 'primary_pressure_3'].forEach(function (id) { delete o[id]; });
    }, this);
    /* #548's `shell._pwrRate` block retired with the power-rate swell term (#872); an old save
     * still carrying it loads — the field is ignored. The swell state rides `scalars.swell`. */
  };

  root.RD = root.RD || {};
  root.RD.pwr2 = root.RD.pwr2 || {};
  root.RD.pwr2.shell = {
    PWR2Engine: PWR2Engine, SEAL_FULL_M2: SEAL_FULL_M2, LOAD_RATE: LOAD_RATE, loadRateMweMin: loadRateMweMin,
    MAPPED: MAPPED, REHOMED: REHOMED, REFUSED: REFUSED
  };
})(globalThis);
