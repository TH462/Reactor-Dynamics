/*
 * pwr_control.js — the PWR's control layer, as data (HR1/HR3/HR8).
 *
 * Everything plant-specific the Control Layer kernel (control_kernel.js) runs
 * for the PWR: protection trips, engineered-safety actuation, alarms, failure
 * definitions, and interlocks (originally engines/pwr/pwr_protection.js, M1 §9).
 * The engine itself acts on none of it — it only exposes the instruments these
 * rules read and the controls they drive.
 *
 * All setpoints read INSTRUMENTS (HR1), in SI units (MPa / °C / % / normalized).
 * There is no longer any exception: the low-flow trip's `__true_flow__` sentinel was
 * retired 2026-07-29 when the `rcs_flow` elbow-tap channel was built (#247).
 * Attaches RD.PWR_CONTROL, plus the legacy names RD.PWR_PROTECTION and
 * RD.PWR_CONFIG.protection (the engine's failure dispatch reads the latter);
 * loads after pwr_config.js.
 */
;(function (RD) {
  'use strict';

  // THE P-6 PERMISSIVE, ONE COPY (#642). Three rows below carry this setpoint — the auto
  // re-energize actuation and the de-energize/re-energize interlock pair — and one of them
  // SPELLED it into the operator's message as well, which is four places for one number. The
  // sourced value and the message's rendering of it now come from here, so a correction cannot
  // land in the row and miss the words the operator reads. Ginna TS Bases B 3.3.1
  // (ML20339A221), Intermediate Range Neutron Flux, P-6 Permissive: *"actuated when any NIS
  // intermediate range channel goes approximately one decade (1 E-10 amps) above the minimum
  // channel reading"*. See the actuation row for the full note and the PWR2 measurement.
  var P6_AMPS = 1.0e-10;
  var P6_TXT  = P6_AMPS.toExponential(0);        // "1e-10" — the operator-facing rendering

  // Trips — { instrument, direction, setpoint, action }. Any trip scrams.
  // Optional: id (referenced by set_trip_block), condition (evaluates only
  // while it holds), blockable (manually blockable above the P-10 permissive).
  var PWR_TRIPS = [
    { instrument: 'power_range',      direction: 'high', setpoint: 120.0,  action: 'scram' }, // % rated
    { instrument: 'tavg',             direction: 'high', setpoint: 335.0,  action: 'scram' }, // °C
    { instrument: 'primary_pressure', direction: 'high', setpoint: 16.44,  action: 'scram' }, // MPa
    // Low-pressure reactor trip. Bypassable in the cold/shutdown regime (the real
    // P-11 permissive, ~1970 psig / 13.6 MPa): a plant that INITIALIZES depressurized
    // (cold_shutdown) starts with this trip blocked, and it AUTO-REINSTATES the moment
    // pressure climbs back above P-11 during heatup. At power the permissive is not
    // satisfied, so the trip is never blocked — a LOCA/TMI depressurization still trips.
    { id: 'lo_press', instrument: 'primary_pressure', direction: 'low', setpoint: 12.41, action: 'scram', // MPa
      blockable: true, block_permissive: { instrument: 'primary_pressure', direction: 'low', setpoint: 13.6 } },
    { instrument: 'pzr_level',        direction: 'low',  setpoint: 12.0,   action: 'scram' }, // %
    // SG lo-lo — the loss-of-heat-sink scram, and since #380 ONE SIGNAL with the AFW
    // auto-start (PWR_ACTUATIONS, same instrument/direction/setpoint), the real design:
    // *"1. Low-low water level in any single steam generator…"* is the first of the five
    // AFW auto-start conditions (WTSM §5.7, ML11223A229), and the trip function *"also
    // performs the ESFAS function of starting the AFW pumps on low low SG level"* (Ginna
    // TS Bases ML20339A221; NUREG-1431 Bases ML12100A228, same sentence). The 20 % AFW
    // offset this plant used to carry (§8.19 declared departure, retired 2026-08-08) is
    // gone. Our other two starts already matched the real list — loss of main feed above
    // P-9 is their condition 3, and the SI start is their condition 4.
    //
    // THE VALUE IS SOURCED AT 17 — by this plant's own anchor: *"…will start if one
    // steam generator level decreases to a low-low level of 17%"* (Ginna UFSAR ch10,
    // ML20339A040; the #419 anchor plant). The W training plant sits lower still
    // (11.5 %, ML11223A293). The "~30–32 % real" this comment carried until #380 was a
    // MISREAD: NUREG-1431 Tables 3.3.1-1 / 3.3.2-1 print [30.4]% / [32.3]% in SQUARE
    // BRACKETS — the STS template's plant-specific placeholder, not any plant's setting
    // (and those tables are in Vol 1, ML12100A222; the Bases volume cited here before
    // #380 carries no numbers at all). Every plant-specific value in the corpus is at
    // or below the shipped 17.
    //
    // The teaching window survives in its REAL ordering: warning (30 %) → trip is the
    // ≥ 7 s board-reading window TR-14 pins (#135), and "AFW started, level still
    // falling" is a POST-trip observation — Ginna's own LOFW analysis has AFW delivering
    // ~60 s after the trip (UFSAR Table 15.2-4; assumption I, ML20339A101). That 60 s is
    // a licensing-conservative assumption, not hardware, so no extra start delay is
    // modeled — the existing pump/delivery lags are the honest model. The 2026-08-06
    // ladder measurement (TUNING_LOG 2026-08-06-workbench-d) stands as the record of
    // what a 30.5 % trip would have cost; the premise behind it is retired.
    { instrument: 'sg_level',         direction: 'low',  setpoint: 17.0,   action: 'scram' }, // % lo-lo (AFW auto-starts on this SAME signal — single-signal design, #380)
    // Low-flow reactor trip. Reads the `rcs_flow` ELBOW-TAP CHANNEL (% of rated) as of
    // 2026-07-29 (#247); until then it read true `pump_flow_pct` through a
    // `__true_flow__` sentinel, so it could not be lagged, fooled or drifted and the
    // trip was unteachable. Bypassable below the P-7 low-power permissive: the RCPs are
    // secured in cold shutdown (RHR provides circulation), so the trip is blocked at a
    // depressurized/low-power init and re-arms above P-7. At power it is never blocked —
    // a real RCP trip / loss of flow (pwr_lof) still scrams.
    //
    // SETPOINT: 90 % of rated, blocked below 10 % power (P-7). Both are the real
    // Westinghouse numbers — WTSM 12.2 Table 12.2-1 row 12 (ML11223A301): "Low Reactor
    // Coolant Flow · 2/3 per loop · < 90 % of rated flow", and "All the reactor coolant
    // low flow trips are automatically blocked below the P-7 setpoint (10 % power)".
    // Adopted 2026-07-29 (#248, owner ruling) replacing an unsourced 25 % / 5 % pair.
    //
    // MEASURED, not reasoned (HR12), on hot_full_power + RCP trip through the M5 stack:
    // the indication crosses 90 % at 1.8 s and 25 % at 16.2 s, and DNB onset
    // (core_void ≥ 0.02) is at 10.9 s. So 90 % trips ~9 s BEFORE the hot channel boils
    // and 25 % tripped ~5 s after it — the old setpoint's whole effect was to let DNB
    // happen. Scanned for spurious trips too: of the depressurizing casualties only the
    // large LOCA reaches 90 % (at 6 s, on RCP cavitation) and it has already scrammed at
    // 3 s on low pressure; small LOCA, stuck-open PORV (the TMI opener) and SGTR never
    // leave 100 %. The TMI flagship is untouched.
    //
    // ONE REMAINING IDENTITY DEPARTURE, recorded rather than quietly carried: this trip
    // is ONE channel, not 2/3 per loop (NUREG-1431 Bases B 3.3.1A Fn 10, ML12100A228:
    // "Each RCS loop has three flow detectors… The LCO requires three Reactor Coolant
    // Flow - Low channels per loop"). The plant is single-loop and every other protection
    // function here is single-channel, so 2/3 on flow alone would be inconsistent with
    // the whole instrument model — and 2/3 exists precisely to stop one lying transmitter
    // mattering, which would delete the stuck-high teaching case #247 built this for.
    { id: 'lo_flow', instrument: 'rcs_flow', direction: 'low', setpoint: 90.0, action: 'scram', // % of rated
      blockable: true, block_permissive: { instrument: 'power_range', direction: 'low', setpoint: 10.0 } },
    // RCP BREAKER POSITION reactor trip (#314). SOURCED, WTSM 12.2 §12.2.3.12 item 2
    // (ML11223A301): *"A contact associated with each reactor coolant pump power supply
    // breaker supplies a signal to the logic section of the reactor protection system.
    // The reactor trips if at least two reactor coolant pump breakers open."*
    //
    // WHY IT EXISTS ALONGSIDE lo_flow, and it is the whole point: this is a CONTACT, not
    // a process measurement. `lo_flow` is one elbow-tap channel and a stuck transmitter
    // defeats it completely — measured, `pwr_lof` rode 36 s of core boiling to peak void
    // 0.628 and fuel 1713 °F (934 °C) before an unrelated backstop caught it. A breaker
    // auxiliary contact cannot be fooled by that transmitter. Diverse protection paths,
    // which is why the real plant carries four loss-of-flow trips and not one.
    //
    // COINCIDENCE — 1/1, a DECLARED adaptation, not the real 2-of-4. The real rule means
    // "half the pumps are gone"; this plant is single-loop with one RCP, so its analog is
    // "the pump is gone". Inventing a second pump to vote with would be a fabricated
    // signal (the #220 class).
    //
    // BLOCKED BELOW P-7, and this half is sourced VERBATIM from the same section:
    // *"All the reactor coolant low flow trips are automatically blocked below the P-7
    // setpoint (10% power)."* It rides the identical permissive as `lo_flow` above, so
    // `_initialTripBlocks` auto-blocks it at any init where the pumps are legitimately
    // secured — Mode 5 cold shutdown ships `rcp_running` false and `rcs_flow` 0.0, and
    // would otherwise carry a standing trip.
    //
    // NOT BUILT, deliberately (DESIGN_COMPANION §8.24): the RCP bus UNDER-VOLTAGE (item 3)
    // and UNDER-FREQUENCY (item 4) trips. Both sense an RCP electrical bus this plant does
    // not model, so building them means inventing the signal rather than reading one.
    { id: 'rcp_breaker', instrument: 'rcp_running', direction: 'is_false', setpoint: null, action: 'scram',
      blockable: true, block_permissive: { instrument: 'power_range', direction: 'low', setpoint: 10.0 } },
    // Startup nuclear-instrumentation trips (the startup safety net):
    // SR high flux at shutdown — 1e5 cps ≈ 0.02 % power; live only while the
    // detector is energized (secure the SR during the SR→IR handoff or trip).
    { id: 'sr_high',         instrument: 'source_range',       direction: 'high', setpoint: 1.0e5,
      action: 'scram', condition: 'sr_energized' },
    // IR high flux — chamber current equivalent to ~20 % power (the chamber's
    // calibrated band tops out ~12 %; the trip sits in its over-range headroom).
    // The startup net ladders P-10 (10 %) < IR trip (20 %) < PR low setpoint
    // (25 %): stop the ascent above P-10, block both, then continue — miss the
    // blocks and the net trips you. Auto-reinstated below P-10.
    { id: 'ir_high',         instrument: 'intermediate_range', direction: 'high', setpoint: 1.67e-3,
      action: 'scram', blockable: true },
    // Power-range LOW SETPOINT — 25 % (vs the 120 % full-power trip); the
    // at-power backstop of the startup net, blockable above P-10.
    { id: 'pr_low_setpoint', instrument: 'power_range',        direction: 'high', setpoint: 25.0,
      action: 'scram', blockable: true },
    // High-high SG level (P-14) reactor trip — the reactor-trip half of P-14, via the
    // P-9 interlock: with the turbine tripped and main feed isolated at high power, the
    // lost heat sink would drive a rapid heatup/overpressure transient, so the reactor
    // trips too. Gated by the above_p9 power permissive (≥50 %); below it the SG hi-hi
    // isolates feed and trips the turbine but does NOT scram. Keyed on the SG-level cause
    // (not the turbine-trip status) so it stays scoped to the overfeed/level event — a
    // turbine trip from another cause (MSIV closure, overspeed, vacuum) does not scram here.
    { id: 'p14_reactor_trip', instrument: 'sg_level', direction: 'high', setpoint: 90.0,
      action: 'scram', condition: 'above_p9' },
  ];

  // ---- Reactor Trip on Turbine Trip (P-9) — the ANTICIPATORY trip. ON (RETIRED `pwr` engine). ----
  // The shipped plant (PWR2) does not have it: owner ruling 2026-12-10, #933.
  // SOURCED (#220 evidence pass; every claim below is quoted, none is recalled).
  // Real Westinghouse PWRs trip the reactor whenever the turbine trips above P-9 (~50 %
  // power) — sensed from 4/4 stop valves closed or 2/3 low autostop oil pressure, armed
  // above P-9 (or above P-7 at ~10 % in units with no P-9 installed; WTSM §12.2,
  // ML11223A301). It is classed ANTICIPATORY: *"provided to anticipate probable plant
  // transients and to minimize the resulting thermal transient on the RCS"*, and it is
  // NOT credited in the safety analyses — *"No credit was taken in the accident analyses
  // for operation of these trips"* (Salem TS Bases, ML18093A272).
  //
  // THE REAL PLANT'S REASON NOW APPLIES HERE TOO, and for two days it did not. Theirs is
  // dump capacity: P-9 sits at 50 % because *"for turbine trips from 50% power or less,
  // sufficient steam dump capacity is available for excess energy removal"* (WTSM §12.2)
  // — above that a 40 % dump cannot take it. This plant's dump was 105 %, so it could,
  // and the interlock was something a student had to be TOLD rather than shown. The dump
  // is **0.40** as of 2026-07-31 *(OWNER RULING: "Let's change it to 40%.")*, so the
  // premise above is this plant's premise: drive a full rejection and watch the dump hit
  // its stop.
  //
  // Two justifications stand alongside it and are worth keeping in view, because they are
  // what make the trip defence-in-depth rather than arithmetic:
  //   • the dump depends on the CONDENSER (real interlock C-9: vacuum + a circ-water
  //     pump, or the valves lose their air), and a turbine trip's cause frequently
  //     removes it — TR-8 is exactly that case, and it trips on a genuine limit instead;
  //   • the trip is uncredited in the real safety analyses, so "the plant could survive
  //     without it" was never the test.
  // Owner's question that produced this note (2026-07-26): *"If the steam dump can handle
  // a full load do we need the turbine trip? I thought those were related for some
  // reason."* They are related, that IS the real justification, and the answer at the time
  // was "kept for the residual two". Resizing the dump made the question moot instead of
  // answered, which is the better outcome — see #220 and the config comment.
  //
  // THIS PLANT NOW HAS IT — `protection.turbine_trip_reactor_trip: true`
  // (`pwr_config.js:763`), adopted 2026-07-26f after the #216 audit. This header said
  // "currently OFF … THIS PLANT DOES NOT HAVE IT" for a day after that flag flipped,
  // which is worth a moment: the comment narrating how a stale claim hardened into
  // "by design" had gone stale in precisely the same way. Corrected 2026-07-27b.
  // Keep the history below — it is why the trip exists, and it is the worked example
  // behind HR9.
  //
  // The absence had a tangled history (#216):
  //   • 2026-07-18 — a general P-9 WAS implemented, it broke the `pwr_msiv` mission, and
  //     it was narrowed to the SG-level cause for that reason; the realistic version was
  //     deferred because "it would require re-authoring pwr_msiv around a reactor trip".
  //   • The absence then hardened into "this plant has no turbine-trip reactor trip BY
  //     DESIGN", and that claim was used to reject adding it (#215).
  //   • TR-8's genuine "physics, not anticipation" ruling (2026-07-21) POSTDATES the
  //     scoping by three days, so it rationalised the gap rather than causing it.
  // Under HR9 ("err toward what real plants do") the presumption was that it belongs, and
  // that is how it was ruled. It was built here DEFAULT-OFF first, so the blast radius
  // could be measured by flipping one flag rather than guessed at — then turned ON, and
  // `pwr_msiv` was re-authored around the trip instead of the trip being narrowed around
  // the mission (#218). That ordering is the point: content followed the plant (HR9).
  //
  // NOT `blockable`, deliberately. `condition: 'above_p9'` IS the P-9 bypass: below 50 %
  // power the trip is bypassed AUTOMATICALLY, because there the plant genuinely can ride
  // a turbine trip out on the dump. That is the whole of the interlock — P-9 is a power
  // permissive, not an operator-selectable bypass like P-11/P-7/P-10 (which really are
  // operator-selectable). There are FIVE trips carrying `blockable` — `lo_press` and
  // `si_trip` (both P-11, below 13.6 MPa), `ir_high` and `pr_low_setpoint` (the default
  // P-10 permissive, above 10 % power) and `lo_flow` (below 10 % power). This comment
  // said "four" until 2026-08-03: `si_trip` is pushed further down this file rather than
  // into the array literal above, so a reader counting the literal gets four and stops
  // (#312). Count `blockable` across the whole file, not the first table in it.
  //
  // It was briefly shipped `blockable` with a redundant `power_range < 50` permissive.
  // Measured, that produced three defects, and the middle one is the reason the rule
  // "one interlock, one mechanism" matters:
  //   1. At full power `can_block` was TRUE, so an operator could defeat a reactor trip
  //      from the board and a subsequent turbine trip did NOT scram. No real plant lets
  //      you do that at power.
  //   2. Below P-9 the trip auto-blocked ON TOP of already being bypassed by its
  //      condition, so the board would report it "blocked" when it was merely N/A.
  //   3. A block set during startup was recorded as a MANUAL block, and manual blocks
  //      survive auto-reinstate by design — so it silently carried a defeated reactor
  //      trip all the way up to full power.
  // Defeating this trip is an out-of-fiction INSTRUCTOR action (the trips page), not a
  // control-board control. See #216.
  if ((RD.PWR_CONFIG.protection_options || {}).turbine_trip_reactor_trip) {
    PWR_TRIPS.push({ id: 'turbine_trip_reactor_trip', instrument: 'turbine_tripped',
      direction: 'is_true', setpoint: null, action: 'scram', condition: 'above_p9' });
  }

  // P-10, the nuclear at-power permissive: manual trip blocks are allowed only
  // above 10 % power-range power, and auto-clear (reinstate) below it.
  //
  // ⚠ THIS IS THE RETIRED ENGINE'S OWN DATUM AND IT IS NOT THE SHIPPED PLANT'S LAW (#753,
  // 2026-09-14). It governs the kernel trips in THIS file's table, which only the retired `pwr`
  // engine carries. PWR2's RPS lives in the engine and its P-10 is 8 % — Ginna TS Bases B 3.3.1
  // (ML20339A221), `P10.frac` in engines/pwr2/pwr2_protection.js — so the two numbers differ by
  // two points of power and the kernel never notices: `getProtectionConfig` hands PWR2 an EMPTY
  // trips list, `setTripBlock` forwards to the engine's own door, and `_permTest` is never
  // reached on that plant. Measured before the collapse: the block is accepted at 3.578 % power
  // and the ENGINE revokes it on the next protection step — no refusal ever came from here.
  //
  // DO NOT read this constant to draw the shipped plant's block window. PWR2 publishes the law
  // itself, derived from P10.frac and never re-typed: `getProtectionConfig().trip_block_permissive`
  // and `getTripBlocks().trip_block_status.<row>.permissive_pct`. Reaching the other way — this
  // file reading pwr2_protection — is the cross-plant coupling HR3 forbids and is refused
  // deliberately (see the P6.amps note above).
  var PWR_TRIP_BLOCK_PERMISSIVE = { instrument: 'power_range', direction: 'high', setpoint: 10.0 };

  // Operator-facing names for instrument channels (#75). Instrument ids are source
  // identifiers, not words to put in front of an operator: the first cut of the RPS-reset
  // refusal read *"turbine_tripped is still is_true"*, which is a sentence only a
  // programmer can parse. Measured on a hot-full-power scram — that really is the first
  // thing standing in the way of a reset, so it is the message an operator would have met.
  //
  // One map rather than a label per trip, because several trips share a channel
  // (`power_range` has two, `primary_pressure` three, `pzr_level` and `sg_level` two each)
  // and the channel is what the refusal is naming. Anything else that has to say an
  // instrument's name out loud should read this rather than inventing a second list.
  var PWR_INSTRUMENT_LABELS = {
    power_range:        'reactor power',
    source_range:       'source-range flux',
    intermediate_range: 'intermediate-range flux',
    tavg:               'average coolant temperature',
    primary_pressure:   'reactor coolant pressure',
    pzr_level:          'pressurizer level',
    sg_level:           'steam generator level',
    rcs_flow:           'reactor coolant flow',
    // No article and no trailing "trip" on any of these — the message template supplies
    // both, and a label carrying its own produced "the the turbine trip trip signal".
    turbine_tripped:    'turbine trip',
  };

  // RPS RESET PERMISSIVE (#75) — the conditions that must hold before the trip breakers
  // will re-close, as DATA so the shared kernel stays plant-agnostic (HR3). The kernel
  // evaluates these against instruments only (HR1) and exposes the result as state, so the
  // board can tell the operator whether a reset will be accepted BEFORE they press it —
  // rather than the operator pressing an inert button and learning nothing, which is what
  // the board did until this landed.
  //
  // Ordering is the message the operator gets when more than one condition fails, so the
  // physically-first one comes first: the rods drop in seconds, the trip signal may stand
  // for minutes. The standing-trip scan is separate and runs FIRST (it is derived from the
  // trip table itself, not listed here) — a breaker will not hold in against a live trip
  // signal, which is the more fundamental refusal.
  //
  // Prototypicality: a real reset is a two-part act — the trip signal must have cleared and
  // the operator then resets the RPS by hand; the rods stay in until deliberately withdrawn.
  // Rod bottom is the indication a crew checks before attempting it. NUREG-1431 Rev 4.0
  // Bases B 3.3.1 describes the reactor trip breakers and the manual reset; the rods-in
  // interlock is also enforced in the engine (`reset_rps`), which remains the authority —
  // this table is what makes it VISIBLE.
  var PWR_RPS_RESET_PERMISSIVE = [
    { instrument: 'rods_fully_in', direction: 'is_true', reason: 'RODS_NOT_INSERTED',
      message_learning: 'The control rods are not all the way in yet — wait for them to seat before resetting.',
      message_industry: 'RPS RESET BLOCKED — rods not at bottom' },
  ];

  // Main-feedwater isolation seals in: while ANY of the three actuating signals is still
  // present, the operator cannot restore main feed. SOURCED — WTSM 12.3.2.3
  // (ML11223A310): "The control room operator cannot interrupt any of the SI-initiated
  // functions until the reset logic is satisfied. This 'locking out' of the operator
  // prevents the interruption of a valid SI actuation."
  //
  // The three signals this plant models are exactly the three the primary lists. WTSM
  // 12.3.6.1 (ML11223A310): "Low Tavg (564°F) coincident with a reactor trip (permissive
  // P-4), High steam generator water level (permissive P-14) in any generator, and SI
  // actuation." WTSM 11.1.4 (ML11223A293) names the fourth override as "Manual control by
  // the operator" — which is the MFW RESTORE control this seal-in guards, added in the
  // same change (#341 / #319 item 2). They ship together on purpose: the guard alone would
  // protect a command no player can send, and the control alone would ship a defeatable
  // protection function.
  //
  // DEPARTURE, declared: the real reset also needs a 45-60 s time delay relay and P-4, and
  // is a separate pushbutton that removes the start signal WITHOUT realigning anything
  // ("Removing the 'ON' signal ... does not turn off any ESF equipment, realign any valves,
  // or change any functions"). This plant collapses that to one step — restore is refused
  // while the signal stands, allowed once it clears — because there is no SI-reset control
  // on this board at all, and adding a timer plus a second pushbutton for a two-step dance
  // is Q4 user complexity with no dynamics behind it. The refusal teaches the same fact.
  var FWI_SEAL_IN = {
    message_learning: 'Main feedwater is still being isolated automatically — the condition that closed it has not cleared yet.',
    message_industry: 'MFW RESTORE BLOCKED — feedwater isolation signal present',
  };

  // Auto-actuation — reads instruments, issues commands (which pass through M4
  // interception, so a stuck PORV defeats the reclose).
  //
  // ⚠ THE WHOLE ARRAY IS PWR-ENGINE-ONLY, MEASURED (#778) — not just some rows. It is
  // exported as `PWR_PROTECTION.actuations` below, but `pwr2_shell.getProtectionConfig`
  // Object.assigns `actuations: []` over that base, so the array PWR2's control kernel
  // holds is a DIFFERENT, EMPTY one: 21 rows here, 0 there. PWR2's actuations live inside
  // its own engine. Measured full stack, hot full power, large loss-of-coolant accident:
  // moving CTMT_HIHI_MPA from 0.3081 to 99.0 MPa (321x out of reach) stops the retired
  // engine closing its MSIV (12.60 s -> never) and starting containment spray (12.66 s ->
  // never), and changes PWR2's ride by NOTHING — same 0.6427147749359522 MPa containment
  // peak to the last digit, same hi-hi crossing at 58.64 s. ADDING A ROW HERE DOES NOT
  // GIVE PWR2 A PROTECTION. Gated: run_pwr2_kernel band 5 (group A), both legs injected.
  var PWR_ACTUATIONS = [
    { instrument: 'primary_pressure', direction: 'high', setpoint: 16.20,
      action: 'open_porv', reset_below: 15.86, reset_action: 'close_porv' },
    // SI setpoint raised 11.03 → 12.4 MPa (owner ruling 2026-07-21, TMI-clock-
    // gated): the plant calls for injection earlier in a depressurization.
    // Sits just below the 12.41 low-pressure trip, so trip and SI arrive
    // together in a fast LOCA — real-plant-like. Keep = SI_MPA below.
    { instrument: 'primary_pressure', direction: 'low',  setpoint: 12.4,
      action: 'set_hpi', active: true, reset_action: 'set_hpi', reset_active: false, arm: 'hpi' },
    // SI on pressurizer level LO-LO (P1(b), closed with the P7 CVCS retune): real
    // ESFAS protects INVENTORY, not just pressure — without this, a leak the
    // heaters can out-muscle (post-retune SGTR, where K_leak_depressurize no
    // longer overwhelms them) drains the RCS at full pressure with zero auto
    // injection, because the high-head pump is a trickle against 15 MPa until
    // the operator depressurizes. Fires with the 12 % low-level reactor trip.
    // Latched (letdown-isolation pattern): reset_below re-arms the fire latch
    // once level recovers past 20 %; NO reset_action — securing SI is a
    // deliberate operator/termination decision, not automatic. Rides the 'hpi'
    // ESF arm, so the cold depressurized lineup (P-11 disarm) and an operator
    // taking manual SI control both gate it. At TMI the deceived level instrument
    // reads HIGH, so this path stays silent there — the deception is untouched.
    { instrument: 'pzr_level', direction: 'low', setpoint: 12.0,
      action: 'set_hpi', active: true, reset_below: 20.0, arm: 'hpi' },
    // AFW auto-start on SG lo-lo — SAME SIGNAL, SAME SETPOINT as the reactor trip
    // (single-signal design; #380, OWNER RULING 2026-08-08: selected "Single-signal
    // AFW" — trip stays 17 %, AFW moves onto the same lo-lo signal, §8.19 departure
    // closed). Sources at the trip's comment block above. Was 20.0 — an invented
    // 3-point offset above the trip, declared as departure §8.19 until today.
    { instrument: 'sg_level',         direction: 'low',  setpoint: 17.0,
      action: 'set_afw', active: true, arm: 'afw' },
    // High-high SG level (P-14): moisture-carryover protection. Trip the turbine and
    // isolate MAIN feedwater (AFW is unaffected — it is added downstream of the
    // isolation gate and keeps feeding). The reactor then trips through the P-9
    // interlock above. reset_below re-arms the fire latch; there is no reset_action,
    // so the turbine stays tripped and feed stays isolated until an operator restore.
    { instrument: 'sg_level',         direction: 'high', setpoint: 90.0,
      action: 'trip_turbine', reset_below: 85.0 },
    { instrument: 'sg_level',         direction: 'high', setpoint: 90.0,
      action: 'isolate_feedwater', params: { active: true }, reset_below: 85.0,
      seal_in: FWI_SEAL_IN },
    // (The old 2.76 MPa set_lpi actuation is gone: HPI/LPI is one merged system
    // armed by the 12.4 MPa set_hpi actuation above — the low-head/high-flow
    // regime follows physically from the two-segment pump curve.)
    // THERE IS NO RHR AUTO-ENTRY ACTUATION, AND THAT IS THE POINT (#453, 2026-08-11).
    // A row used to live here that opened the RHR hot-leg suction valve by itself once the
    // reactor was tripped and indicated pressure fell below 2.70 MPa. No plant does that,
    // and the evidence is one-sided: every RHR suction interlock in the corpus is an
    // INHIBIT, never a command.
    //
    //   WTSM 5.1 §5.1.3.3 (ML11223A219): "These interlocks PREVENT THE VALVES FROM BEING
    //   OPENED UNLESS the reactor coolant system pressure is less than 425 psig … After the
    //   valves are open, another set of interlocks will cause the valves to automatically
    //   close when the reactor coolant system pressure increases to approximately 585 psig."
    //
    //   NUREG-1431 Rev 4 tests the two directions as SEPARATE surveillances — SR 3.4.14.2
    //   "prevents the valves from being opened" (425 psig) and SR 3.4.14.3 "causes the
    //   valves to close automatically" (600 psig). Neither says "opens".
    //
    // Placing RHR in service is a hand-throttled evolution, not a threshold event: WTSM 5.1
    // §5.1.4.1 gives it a warmup period with flow limited "to minimize thermal shock" and
    // the rate "manually controlled", and WTSM 19.0 writes it as numbered operator steps
    // under a 350 °F CAUTION. Ginna TS Bases B 3.4.6 defines an isolated RHR loop as
    // OPERABLE precisely when it "can be placed into service from the control room".
    //
    // WHERE THE DEFECT CAME FROM, so it is not re-derived: WTSM 5.1 gives RHR entry as
    // "approximately 350°F and 425 psig" and the open-permissive as "less than 425 psig" —
    // the SAME NUMBER. Read as a trigger rather than a gate, it yields a pressure-only
    // auto-open that looks right and is wrong in kind. It also had no temperature term and
    // no subcooling term, so every depressurization after a scram aligned shutdown cooling,
    // INCLUDING the ones where the depressurization was the casualty: measured on a
    // `large_loca` sev 0.05 it aligned at t+540 s into a saturated, still-leaking RCS and
    // became the largest heat sink in the plant.
    //
    // THE TWO REAL INTERLOCKS ARE UNCHANGED and both live in the engine, where they belong:
    // the block-open permissive `emergency.rhr_valve_interlock_mpa` (2.76 MPa) refuses an
    // open above it, and `emergency.rhr_autoclose_mpa` (4.14 MPa) shuts a standing-open
    // valve on repressurization. `test/run_m4.js` "#453" pins the absence of any automatic
    // open; `run_pwr`'s `rhr_valve_and_mode` pins both interlocks engine-direct.
    // SR auto re-energize: when the IR falls below P-6 (deep shutdown) the
    // source-range detector comes back on so the operator keeps a count rate.
    //
    // THE 1.0e-10 IS NOW SOURCED, AND IT WAS RIGHT ALL ALONG (#642). It shipped as a bare
    // literal here and in the manual while the PWR2 engine carried a `[sourced]` 5e-11, and
    // the natural reading — two unsourced copies agreeing with each other against the one
    // marked figure — had it backwards. Ginna TS Bases B 3.3.1 (ML20339A221): *"The
    // Intermediate Range Neutron Flux, P-6 permissive is actuated when any NIS intermediate
    // range channel goes approximately one decade (1 E-10 amps) above the minimum channel
    // reading."* 5E-11 A is the SR re-energize / SR trip enable point in the same passage,
    // which is a different thing, and is what the engine had adopted. PWR2's copy lives in
    // `pwr2_protection` (P6.amps); this row is NOT read from it, deliberately — a pwr-only
    // harness never loads pwr2, and reaching across would be the cross-plant coupling HR3
    // forbids. Two plants, one source, cited at both.
    //
    // ⚠ THIS ROW AND THE TWO INTERLOCKS BELOW ARE DEAD FOR PWR2, MEASURED (#642). PWR2's
    // `getProtectionConfig` hands the kernel `actuations: []` and `interlocks: []`, so the
    // control layer sees ZERO rows blocking `set_sr_detector` on that plant. Injected on the
    // full stack at six intermediate-range currents spanning 1.6e-11 -> 1.15e-10 A: mutating
    // this setpoint to 1.0e-3 (seven decades) changed nothing at all. The same mutation on the
    // retired engine flips `set_sr_detector {on:false}` from accepted to "blocked" — which is
    // what says the probe can see a live block, and that these rows are this plant's only.
    // PWR2 REFUSES the command by name (no operator lever, #598 item 7), so there is nothing
    // there to wire them to.
    { instrument: 'intermediate_range', direction: 'low', setpoint: P6_AMPS,
      action: 'set_sr_detector', params: { on: true } },
    // Letdown isolation on LOW pressurizer level (~17 %, real Westinghouse
    // interlock). Letdown is a bleed OUT of the RCS; if it keeps running while
    // level is falling it will empty the primary. Isolating both orifices here
    // makes it physically impossible to drain the plant through CVCS — the bleed
    // shuts before the 12 % pzr-level reactor trip, arresting the drop. Latched:
    // reset_below only re-arms the fire latch when level recovers past 20 %; there
    // is NO reset_action, so letdown stays isolated until the operator presses OPEN
    // again (letdown restoration is a deliberate operator action, not automatic).
    { instrument: 'pzr_level', direction: 'low', setpoint: 17.0,
      action: 'set_letdown', params: { open: false }, reset_below: 20.0 },
  ];

  // Mechanical protections moved in-stack (2026-07 ruling): relief-valve pops
  // and turbine trips are CONTROL decisions reading instruments, so they can be
  // manipulated and failed like every other actuation. Setpoints derive from
  // the engine config (single source — the engine keeps the valve hydraulics).
  //
  // NARROWED by #369 (audit #297 F2): the SG CODE SAFETIES are no longer here.
  // A spring safety senses nothing — it is opened by the fluid itself — so an
  // instrument-actuated one meant a stuck steam_pressure transmitter removed
  // the SG's only overpressure protection (measured: MSIV closure to clad
  // melt). The pop/reseat now lives in pwr_steam_generator.js on true
  // pressure. The pzr spring safeties below share the structure; they are
  // slice-2/4 audit scope and deliberately NOT moved in this change.
  var _pz = RD.PWR_CONFIG ? RD.PWR_CONFIG.pressurizer : {};
  var _sg = RD.PWR_CONFIG ? RD.PWR_CONFIG.steam_generator : {};
  var _tb = RD.PWR_CONFIG ? RD.PWR_CONFIG.turbine : {};
  PWR_ACTUATIONS.push(
    // Pressurizer spring safety valves: pop / reseat.
    { instrument: 'primary_pressure', direction: 'high', setpoint: _pz.safety_open_mpa || 17.13,
      action: 'open_pzr_safety', reset_below: _pz.safety_reseat_mpa || 16.55, reset_action: 'close_pzr_safety' },
    // (SG code safeties were the next entry until #369 — engine-side now, see above.)
    // Turbine protection: low condenser vacuum, and overspeed. reset_below
    // re-arms the latch once the reading recovers (no reset command — a trip
    // is one-way; the operator restores the machine via connect_grid).
    { instrument: 'condenser_vacuum', direction: 'low', setpoint: _tb.vacuum_trip_kpa || 74.5,
      action: 'trip_turbine', reset_below: 84.7 },
    { instrument: 'turbine_rpm', direction: 'high', setpoint: _tb.rpm_overspeed_trip || 1980.0,
      action: 'trip_turbine', reset_below: _tb.rpm_rated || 1800.0 }
  );

  // Alarms — every alarm setpoint is less extreme than the matching trip so the
  // alarm warns first; lo_lo escalates lo. Panel A = reactor/primary, B = secondary/systems.
  // { id, instrument, direction, setpoint, priority, panel, label_learning, label_industry }
  //
  // ALARM CONDITION PROCESSING (#240, owner ruling 2026-07-28: "Go with #1
  // Mode-dependent severity/suppression and number 2"). Some conditions are the
  // planned lineup rather than a casualty: a Mode 5 plant IS cold, IS
  // depressurized, and its RCPs ARE stopped. Annunciating those as a
  // depressurization event with tripped pumps trains the operator to normalize a
  // standing alarm flood — the TMI habit this sim exists to break. The `reclassify`
  // rules below (resolved in control_kernel.getAlarms) drop such an alarm to
  // `status` and reword it to say WHY. The alarm still annunciates and still shows:
  // nothing is filtered, only reclassified. Mechanism, sources and the HR1 argument
  // are documented over ControlLayer.prototype._reclassify.
  //
  // Two scope decisions worth having on record:
  //   * MODE 4 IS INCLUDED with Mode 5 on the cold-side alarms. A cooldown crosses
  //     both pressure setpoints long before Tavg reaches 93 °C (RHR entry is at
  //     2.76 MPa), so a Mode-5-only rule would still bury a planned cooldown in
  //     critical alarms. Mode 6 is not modelled (plantModeOf never returns it), so
  //     it is not listed — an unreachable rule is dead code, not caution.
  //   * MODE 3 IS DELIBERATELY EXCLUDED, and that is what keeps the rules honest.
  //     Hot Standby is where a plant sits after a trip and where a genuine
  //     depressurization or loss of the pumps must read at full severity. It is
  //     also the mode a hot casualty stays in: primary Tavg pins near 300 °C for
  //     every modelled break, so a LOCA cannot demote its own alarms by dragging
  //     the plant "cold". Residual risk, stated rather than hidden: a real
  //     depressurization DURING a cooldown (Modes 4/5) does read as status on
  //     these five. The inventory alarms that distinguish it — subcooling lost,
  //     PZR level lo-lo — carry no reclassify rule and stay critical.
  // Modes in which the RCS is deliberately below the hot operating band: 4 (Hot
  // Shutdown) and 5 (Cold Shutdown). Named once so the four cold-side rules cannot
  // drift apart, and so widening or narrowing the window is one edit with one
  // rationale (see the scope note above). The rules pair it with the instrument
  // that carries the mode — the kernel names neither (HR3), it just resolves
  // `instrument`/`in` against whatever this file gives it.
  var COLD_MODES = [4, 5];

  var PWR_ALARMS_A = [
    { id: 'reactor_trip',      instrument: 'rps_scrammed',     direction: 'is_true', setpoint: null,  priority: 'critical', panel: 'A', category: 'safety_system', label_learning: 'Reactor Trip',                     label_industry: 'REACTOR TRIP' },
    { id: 'high_flux',         instrument: 'power_range',      direction: 'high',    setpoint: 108.0, priority: 'critical', panel: 'A', category: 'reactivity', label_learning: 'High Neutron Flux',                label_industry: 'HI FLUX' },
    /* RESET BANDS (2026-12-27, play test of 1.12.0-rc6): an alarm that wavered out and in with its gauge. `clears_above` / `clears_below` on the temperature, subcooling and level rows below; the
     * arrival is the bare limit, as before. MEASURED over 28 rides (the five accident starts left alone and played as listed, a scram and a turbine trip from full power, seeds 42 and 7), the gauge's
     * noise (one sigma) and how far a reading went back past the limit while the plant under it stood still:
     *   Coolant temp       0.15 degC         0.68 degC   -> 1 degF (0.56 degC), as low_tavg
     *   Subcooling         0.10-0.32 degC    0.79 degC   -> 2 degF (1.11 degC)
     *   Pressurizer level  0.3 points (0.5 against its program)   0.9-2.5 points, the plant's own drift in it   -> 1.5 points
     *   SG level           0.25-0.3 points   0.3-1.4 points   -> 1.5 points
     * An alarm that still returns with the band is the plant crossing back: the small break's level surges 2 to 11 points at 91-110 min. Counts before and after: TUNING_LOG 2026-12-27-develop-g. */
    { id: 'high_tavg',         instrument: 'tavg',             direction: 'high',    setpoint: 312.2, clears_below: 312.2 - 5 / 9, priority: 'warning',  panel: 'A', category: 'coolant', label_learning: 'High Coolant Temperature',        label_industry: 'HI TAVG' },
    // LOW Tavg (#233 playtest): the board had a high alarm and a high scram and NOTHING on
    // the cold side, so the tile's low region ran unbounded to the bottom of the meter and
    // an overcooling transient annunciated nothing. 278 °C is
    // ~8 °C below the no-load program anchor (289 until #419 wave 3 moved the anchor
    // 297 → 286; same offset, re-derived), and below the P-12 interlock in
    // pwr2_dumpctl, which shuts the dump (#893) — so it is clear at hot standby (Tavg parks at ~286 after
    // a trip) and comes in as soon as you are genuinely
    // cooling below the hot operating band. It stands IN through a Mode 4/5 cooldown, which
    // is correct: you are deliberately outside the band, and a real board tells you so.
    // Deliberately an alarm and NOT a trip — a PWR does not scram on low Tavg. The real
    // cold-side protections are this interlock and low-temperature overpressure protection,
    // neither of which is a reactor trip.
    // …and once the plant is DELIBERATELY cold (Modes 4/5) it reads as the status
    // it is rather than a warning — the condition still stands in, exactly as the
    // comment above requires, but a cooldown is not a casualty (#240).
    { id: 'low_tavg',          instrument: 'tavg',             direction: 'low',     setpoint: 278.0, clears_above: 278.0 + 5 / 9, priority: 'warning',  panel: 'A', category: 'coolant', label_learning: 'Low Coolant Temperature',         label_industry: 'LO TAVG',
      reclassify: [{ instrument: 'plant_mode', in: COLD_MODES, priority: 'status', label_learning: 'Coolant Temperature Low — expected, plant is cold', label_industry: 'LO TAVG — EXPECTED' }] },
    // Cooldown / heatup RATE (#375, audit #297 F7): the 100 °F/hr Tech-Spec-class
    // heatup/cooldown limit. Measured before this alarm existed: one Dump SP entry
    // produced a 1939 °F/hr cooldown with no rate indication or annunciator anywhere
    // on the board. Reads the DERIVED tavg_rate channel (indicated tavg,
    // differentiated + damped) — HR1-clean. NOT reclassified in Modes 4/5: the limit
    // binds exactly during a planned cooldown — exceeding it there IS the error.
    // RESET DIFFERENTIAL (#811, owner 2026-09-28 "All as recommended"): comes in at -100 °F/hr,
    // clears only once the meter is back above -97 °F/hr (-53.9 °C/hr). The meter (tau 600 s) climbs
    // back through the setpoint ~0.2 °F/hr per second with ±8 °F/hr of noise on it, so a bare
    // setpoint clear re-lit the tile after every PWR2 trip. Measured on the opener's four trip
    // routes (typical / hands-off / mistake / early SCRAM), re-lights after the first clear:
    // 1 / 3-4 / 3 / 3 with no margin (hands-off varies with where the count starts); typical 0, hands-off 1 at 1-2 °F/hr; 0 / 0 / 0 / 0 at 3 °F/hr (chosen,
    // the smallest that clears all four once). Cost: the clear lands 6-13 s later.
    // TURN-OFF MARGIN IN TIME (owner 2026-12-16, "2. Yes, add a turn off margin"): lit, the tile drops
    // out only after the meter has read under the limit for 25 s straight (`clear_hold_s`, kernel
    // _evalAlarms). A VALUE margin cannot do it: the meter is the smaller of a 600 s and a 30 s filter,
    // so in a cooldown hovering at the limit it follows the fast one, swinging -100 to -30 degF/hr in a
    // ~30 s cycle. MEASURED (run_start_sbloca, all routes): 186 arrivals, 135 within 30 s of the last
    // clear, with the 3 degF/hr margin alone; a clear at -54 degF/hr (-30 degC/hr) still 151. With the
    // hold: 15 s 104, 20 s 75, 25 s 66 (45 within 30 s), 30 s 56, 40 s 24, 45 s 21.
    // THE CEILING IS THE LOWER-POWER WALKTHROUGH, SWEPT ON SIX SEEDS (42, 7, 99, 123, 1, 2024): its last
    // load stair really cools past 100 degF/hr (meter -108 to -110 degF/hr, 42-63 s under the line) and
    // ends 33-39 s before the card's last tick, so a hold of 30 s or more leaves the tile lit on the end
    // card ("stays put" check, seed 7 red at 30 s, five seeds red at 35-40 s). 25 s is green on all six,
    // on the leg and on part E. A longer hold needs that card's pacing changed first. TMI-2 list route
    // (ECCS START to STOP), seed 42: 6 arrivals, 3 re-lit 4-8 s after a clear, before. Arrival is
    // untouched: a real cooldown past the limit lights it on the evaluation it happens. DECLARED
    // SIMULATOR MARGIN, unsourced: find_source finds no annunciator reset delay or deadband in the corpus.
    { id: 'cooldown_rate_high', instrument: 'tavg_rate', direction: 'low',  setpoint: -55.6, clears_above: -53.9, clear_hold_s: 25, priority: 'warning', panel: 'A', category: 'coolant', label_learning: 'Cooldown Rate High (>100 °F/hr)', label_industry: 'RCS COOLDOWN RATE HI' },
    // HEATUP RATE HI TURN-OFF MARGIN (an agent call, applied by extension from the owner's 2026-12-16 Cooldown Rate High ruling, "2. Yes, add a turn off margin"): the same 25 s clear hold as
    // COOLDOWN RATE HI above, on the same meter. MEASURED arrivals, six seeds (42, 7, 99, 123, 1, 2024), re-lights within
    // 30 s of a clear in brackets, before -> after: Three Mile Island list route to 16 h 40 min 20 (2: 0 s and 0 s) -> 18 (0);
    // its late branch to 10 h 46 (2: 2 s and 4 s) -> 44 (0); steam break outside, MSIV shut at 3 min (seeds 42, 7) 3 (1: 2 s)
    // -> 2 (0). The TMI list route's other close pair (95-111 s apart with the hold, at the ECCS STOP) is two
    // reheat surges, left as two. A value margin (clear under 97 degF/hr, 53.9 degC/hr) on top moved nothing (the same counts),
    // so none is set. The lower-power walkthrough forbids this tile's arrival and the "stays put" end check does not read it.
    // DECLARED SIMULATOR MARGIN, unsourced: find_source finds no annunciator reset delay or deadband in the corpus (2026-12-16,
    // 0 hits in this lane's 43 documents; the workbench and backshop corpora were not on the machine to scan).
    { id: 'heatup_rate_high',   instrument: 'tavg_rate', direction: 'high', setpoint: 55.6,  clear_hold_s: 25, priority: 'warning', panel: 'A', category: 'coolant', label_learning: 'Heatup Rate High (>100 °F/hr)',   label_industry: 'RCS HEATUP RATE HI' },
    { id: 'pzr_pressure_high', instrument: 'primary_pressure', direction: 'high',    setpoint: 15.86, priority: 'warning',  panel: 'A', category: 'coolant', label_learning: 'Pressurizer Pressure High',       label_industry: 'PZR PRESS HI' },
    /* "— expected below Hot Standby", was "— expected, plant depressurized" (layman 2026-12-20 b): the relabel lands at
     * Mode 4 entry, MEASURED 257.2-257.3 plant-min into the cooldown walkthrough, 1916-1917 psia, Tavg 349.7 degF (routes
     * harness: typical seeds 42 and 7, spray at 40 degF, spray_off_late) -- "depressurized" read false at 1916 psi. Not
     * "plant cooling down": COLD_MODES also covers the heatup's Mode 5 and 4, where the plant is heating. */
    /* `clears_above` on both, 10 psi (0.07 MPa) past the limit (GitHub run 52184001699, 2026-12-27): the heatup brings pressure up at about 0.3 psi/s, and the gauge wavers 2.9 psi (one sigma). MEASURED on
     * the climb from 1742 psi, 60 seeds: in one the alarm went out at 1801 psi, came back within a second and went out again, and a walkthrough no longer called it Expected. Arrival is untouched. */
    { id: 'pzr_pressure_low',  instrument: 'primary_pressure', direction: 'low',     setpoint: 14.82, clears_above: 14.82 + 0.07, priority: 'warning',  panel: 'A', category: 'coolant', label_learning: 'Pressurizer Pressure Low',        label_industry: 'PZR PRESS LO',
      reclassify: [{ instrument: 'plant_mode', in: COLD_MODES, priority: 'status', label_learning: 'Pressurizer Pressure Low — expected below Hot Standby', label_industry: 'PZR PRESS LO — EXPECTED' }] },
    { id: 'pzr_pressure_lolo', instrument: 'primary_pressure', direction: 'low',     setpoint: 12.41, clears_above: 12.41 + 0.07, priority: 'critical', panel: 'A', category: 'coolant', label_learning: 'Pressurizer Pressure Very Low',   label_industry: 'PZR PRESS LO LO',
      reclassify: [{ instrument: 'plant_mode', in: COLD_MODES, priority: 'status', label_learning: 'Pressurizer Pressure Very Low — expected below Hot Standby', label_industry: 'PZR PRESS LO LO — EXPECTED' }] },
    // LTOP LIFT (#854, owner 2026-12-12: "What if we put a message in the alarm panel when it
    // lifts?"). The SAME open indication as PORV OPEN, split on `ltop_lift` (an instrument — HR1):
    // the LTOP controller itself is commanding the valve open (armed AND the controller's demand,
    // not the operator's lever). That is the cold-overpressure relief working, a different message
    // to a 2335 psi (16.10 MPa) hot lift or a valve opened by hand while armed, which stays PORV
    // OPEN. One of the two tiles shows (measured, no overlap; the 2 s alarm hold at the arming
    // edge is not separately measured; a standing duplicate is the flood #240 exists to break). Real
    // annunciator name: UNVERIFIED — `find_source.js 'LTOP|cold overpressure|COMS|overpressure
    // protection'` finds Ginna TS Bases B 3.4.12 (ML20339A221) and WCAP-14040 but no window text,
    // so the labels are plain-language wording, not a quoted legend. `ltop_lift` is the COMMAND, like
    // porv_indicator: a disc stuck open while the controller does not command it shows no LTOP tile.
    { id: 'porv_open',         instrument: 'porv_indicator',   direction: 'is_open', setpoint: null,  priority: 'warning',  panel: 'A', category: 'coolant', condition: '!ltop_lift', label_learning: 'Pressure Relief Valve Open',      label_industry: 'PORV OPEN' },
    { id: 'ltop_porv_lift',    instrument: 'porv_indicator',   direction: 'is_open', setpoint: null,  priority: 'warning',  panel: 'A', category: 'coolant', condition: 'ltop_lift', label_learning: 'Cold Overpressure Relief Lifted (LTOP)', label_industry: 'LTOP PORV OPEN' },
    // 2.0 → 1.0 DPM (issue #134): the alarm sat above the rate a real startup
    // ever reaches, so it never warned before the withdrawal block. 1.0 is the
    // admin startup-rate limit the checklist teaches, and lands one step below
    // the 1.5 DPM rod-withdrawal block — caution first, then the physical stop.
    { id: 'sur_high',          instrument: 'startup_rate',     direction: 'high',    setpoint: 1.0,   priority: 'caution',  panel: 'A', category: 'reactivity', label_learning: 'Startup Rate High',               label_industry: 'SUR HI' },
    // THE ALARM IS SOURCED; THE NUMBER IS NOT [UNVERIFIED] (#661, evidence pass 2026-09-08).
    // The ALARM's existence is real and prototypical — Ginna UFSAR ch7 (ML20339A027): the source
    // range channels "provide high flux level reactor trip AND ALARM signals"; UFSAR ch15
    // (ML20339A101) §15.4.4.3.1.2 lists "High flux at shutdown alarm" as one of three source-range
    // indications in Modes 3-6; and the startup procedure ML11223A342 has "Block the alarm for
    // source range high flux level at shutdown at both source range drawers" (an operator action
    // at the drawers — NOT modelled here, and this row is therefore unblockable).
    //
    // ITS SETPOINT IS NOT SOURCED. `find_source` over 39 documents in 3 lanes returns ZERO hits
    // for 5e4 / 50,000 cps; no source in the corpus publishes a source-range ALARM setpoint at
    // all. What the corpus does publish is the TRIP at 1e5 cps (Ginna UFSAR ch7), so 5.0e4 is
    // almost certainly "half the retired plant's trip" — and that trip is itself declared
    // UNSOURCED and NOT MODELLED on PWR2 (`Manuals/09` §2.0; #661 measured why: 1e5 cps is
    // 1.5 decades ABOVE the P-6 permissive that blocks it, so it could never fire).
    //
    // NOT RETUNED, deliberately. Moving it would need a derivation on THIS plant's flux scale,
    // which is the A3 option the owner declined at #661; and the row is doing honest work where
    // it stands — measured on the runaway withdrawal from hot zero power, it annunciates at
    // 396.8 s, 30 s after SUR HI and 46 s before the intermediate-range rod stop, which is the
    // "the handoff is about to happen by itself" cue `Manuals/06` PWR-A09 teaches. The number is
    // marked, not defended: re-derive it if a source-range alarm setpoint ever turns up.
    { id: 'sr_high_flux',      instrument: 'source_range',     direction: 'high',    setpoint: 5.0e4, priority: 'caution',  panel: 'A', category: 'reactivity', label_learning: 'Source Range Count Rate High',    label_industry: 'SR HI FLUX' },
    // HIGH FLUX AT SHUTDOWN (#904) *(OWNER RULING, 2026-12-13: "Add an alarm in the alarm
    // panel")*. The source-range alarm that warns of a boron dilution in Modes 3-6. Ginna UFSAR
    // ch15 (ML20339A101) §15.4.4.3.1.2: in Modes 3 to 6 the source-range channels give "1. High
    // flux at shutdown alarm 2. Audible count rate ... 3. Indicated source range neutron flux",
    // and "do not provide a reactor protective trip for boron dilution events" — the operator
    // must end the dilution (15 min, 30 min refuelling, §15.4.4.3.2). No interlock, no auto stop:
    // *(OWNER, 2026-12-11: "Leave it to the operator")*.
    //
    // THE SETPOINT IS SOURCED: WTSM 9.1 (ML11223A263), "The high flux at shutdown alarm setpoint
    // is normally set at approximately one decade above the steady-state shutdown flux level" —
    // so `factor: 10` over a baseline the kernel captures (control_kernel _trackBaseline:
    // captured on arming, follows the count rate down, never up). `arm_delay_s: 10` lets a
    // freshly energized detector climb off its range floor first — measured, it takes 1.9 s.
    //
    // ARMED while the source range is energized AND the control bank is on the bottom. A real
    // drawer is armed until the operator blocks it at the start of a startup ("The bistable alarm
    // function is manually blocked by deliberate operator action during a reactor startup",
    // WTSM 9.1); North Anna 1-OP-1.5 blocks it right after the shutdown banks are withdrawn and
    // before the control banks. Withdrawing the control bank is that block here — DECLARED in
    // DESIGN_COMPANION §8.46: no block switch, and so no BLOCKED annunciator.
    //
    // KEPT BESIDE `sr_high_flux`, not replacing it. That row is an ABSOLUTE 5e4 cps caution for
    // the source-to-intermediate handoff during a rod startup, the one moment this row is
    // disarmed; measured on a dilution from cold shutdown it arrives only after criticality
    // (Diagnostic/TUNING_LOG.md, 2026-12-13-develop-a). This one is relative, and arrives first.
    { id: 'hi_flux_shutdown',  instrument: 'source_range',     direction: 'rise',    setpoint: null,  factor: 10, arm_delay_s: 10, priority: 'warning',  panel: 'A', category: 'reactivity', condition: ['sr_energized', 'control_bank_in'], label_learning: 'Source Counts Rising at Shutdown', label_industry: 'HI FLUX AT SHUTDOWN' },
    { id: 'subcooling_low',    instrument: 'subcooling_margin', direction: 'low',    setpoint: 11.1, clears_above: 11.1 + 10 / 9,  priority: 'warning',  panel: 'A', category: 'coolant', label_learning: 'Low Subcooling Margin',           label_industry: 'LO SUBCOOL' },
    // RESET DIFFERENTIAL (owner's TMI-2 playtest 2026-12-15: "lots of things flashing ... pressing ack all ... stopped it
    // but it came back later ... and the ack all didn't help"). MEASURED, his bundle replayed (seed 4660, the commands at
    // their plant times): with the coolant saturated (true margin 0.00 for 59 samples, 11,083-11,385 s) the meter reads
    // -0.85 to +2.85 degF, so a bare 0 clear re-lit this CRITICAL tile unacknowledged every ~21 plant-seconds (7 arrivals
    // in 141 s; 0.35 s apart on the wall at 60x) -- each a fresh flash an ACK cannot hold, and the 2 s dropout cannot
    // bridge a 21 s cycle. Clears only above +5 degF (2.8 degC), past that band; arrival is untouched. UNSOURCED: a
    // simulator margin set past the measured meter swing; no source gives a plant reset differential (find_source: none).
    { id: 'subcooling_lost',   instrument: 'subcooling_margin', direction: 'low',    setpoint: 0.0,   clears_above: 2.8, priority: 'critical', panel: 'A', category: 'coolant', label_learning: 'Subcooling Lost — Coolant Boiling', label_industry: 'SUBCOOL LOST' },
    { id: 'pzr_level_high',    instrument: 'pzr_level',        direction: 'high',    setpoint: 75.0, clears_below: 75.0 - 1.5,  priority: 'caution',  panel: 'A', category: 'coolant', label_learning: 'Pressurizer Level High',          label_industry: 'PZR LVL HI' },
    // PROGRAM-RELATIVE SINCE 2026-08-29 (#500) *(OWNER RULING, 2026-08-28: "go with as
    // recommended for all")*. It was a FIXED 25 % and that number IS this plant's own sourced
    // no-load level program point (WTSM 10.3), so a healthy Mode 3, Hot Standby plant rode its
    // indicated level right on the annunciator: measured this session, hot zero power settles
    // at 23.6-26.4 % for an hour. The first fix moved the number (PWR2-only, 17 %); the ruling
    // reversed the SHAPE, because a fixed setpoint on a PROGRAMMED level re-collides the moment
    // the program moves.
    //
    // -20.0 POINTS OF DEVIATION, and the number is measured, not round. Healthy bands, hour-long
    // samples on the settled plant: hot zero power +-1.37, 50 percent -2.56..+2.38, hot full
    // power -2.77..+2.38. A 100 -> 90 MWe load change spans -2.71..+3.15 and ends at +0.34, the
    // program tracking. So -20 is 7.2x the worst healthy excursion and 6.4x the worst load
    // transient. Above it, every leak the shell can inject crosses it inside 30 min (1 cm2
    // reaches -37, 5 cm2 and up peg the channel's -40 clip).
    //
    // WHY IT SITS BELOW `pzr_level_dev_low` RATHER THAN REPLACING IT. Two rungs on one channel,
    // deeper deviation = higher priority: -10 caution says make-up is not holding, -20 warning
    // says it has lost. And the 17 % HEATER CUTOFF that the retired fixed rung was standing in
    // for is not lost with it — the cutoff is a fixed ELEVATION, not a program point, and it
    // annunciates on its own through PZR HTRS SHED (pwr2_pressurizer sets `heatersShed` from
    // `lowLevelCut`), which #577 raised to `caution` in the same change. A deviation alarm
    // cannot express "17 % absolute" at both ends of a program that runs 25 -> 61.5 %, and it
    // no longer has to.
    { id: 'pzr_level_low',     instrument: 'pzr_level_dev',    direction: 'low',     setpoint: -20.0, clears_above: -20.0 + 1.5, priority: 'warning',  panel: 'A', category: 'coolant', label_learning: 'Pressurizer Level Far Below Program — make-up has lost it', label_industry: 'PZR LVL LO' },
    // THE 17 % CUTOFF GETS A LAMP (#500 fallout, 2026-08-29) — and it should have had one long
    // before this. `PWR_ACTUATIONS` already isolates BOTH letdown orifices at 17 % indicated
    // level (latched, reset_below 20, no reset_action — the operator re-opens an orifice by
    // hand), and PWR2 honours it: `pwr2_pressurizer.lowLevelCut` -> `letdown_isolated` ->
    // `pwr2_engine:1160` zeroes `letdownOpen`. An automatic action the player cannot see is the
    // DESIGN_CRITERIA Q4 observability failure, and this one takes away a flow path the player
    // then has to restore by hand.
    //
    // IT IS ALSO WHAT `run_m7` WENT RED FOR, and the check was right. Its ladder rule is that
    // every instrument-based trip has a LESS EXTREME alarm on the SAME instrument, so the player
    // is annunciated before the scram. The 12 % pzr-level scram used to be covered by
    // `pzr_level_low` at an absolute 25 %; that row became program-relative, and a DEVIATION
    // setpoint cannot warn about an ABSOLUTE trip — there is no magnitude to compare. This row
    // restores the relationship with a number that is sourced rather than invented: 17 sits
    // above the 12 trip and 6.6 points below the measured Mode 3 no-load band (23.6-26.4 %),
    // which is the collision that filed #500 in the first place.
    //
    // NOT a duplicate of PZR HTRS SHED, which fires at the same level on PWR2. That lamp says
    // the HEATERS are off; this one says LETDOWN is isolated — different action, different
    // recovery (a button versus re-opening an orifice), and on the retired engine the shed lamp
    // is a safety-injection/blackout signal that does not fire here at all.
    { id: 'pzr_level_cutoff',  instrument: 'pzr_level',        direction: 'low',     setpoint: 17.0, clears_above: 17.0 + 1.5,  priority: 'warning',  panel: 'A', category: 'coolant', label_learning: 'Pressurizer Level Low — Letdown Isolated, Heaters Cut', label_industry: 'PZR LTDN ISOL' },
    { id: 'pzr_level_lolo',    instrument: 'pzr_level',        direction: 'low',     setpoint: 12.0, clears_above: 12.0 + 1.5,  priority: 'critical', panel: 'A', category: 'coolant', label_learning: 'Pressurizer Level Very Low',      label_industry: 'PZR LVL LO LO' },
    // ---- the insertion-limit PAIR (#306) ---------------------------------------------
    // A real board carries two, and we shipped only the second, so the first thing a player
    // learned about the limit was hitting it. WTSM 8.4 (ML11223A256): *"Rod Limit Low
    // setpoint = RIL + 10 steps"*, *"Rod Limit Low-Low setpoint = RIL"* — and the Lo-Lo is
    // the tech-spec violation, not merely a deeper warning: *"If the ROD LIMIT Lo-Lo alarm
    // is alarming, the technical specification limit for rod insertion has been violated."*
    //
    // 40 fine steps IS the real 10. This drive is 912 fine steps against a real bank's 228
    // (pwr_config §rods), so the prototypical 10-step approach band is 40 here. Do NOT
    // "correct" it to 10: that is 2.5 real steps of warning on a bank the auto channel can
    // move at 24 equivalent steps a minute — no warning at all. It reads `rod_limit_margin`,
    // which is in the same fine steps.
    { id: 'rod_limit_approach', instrument: 'rod_limit_margin', direction: 'low',     setpoint: 40,    priority: 'warning',  panel: 'A', category: 'reactivity', label_learning: 'Control Rods — Approaching Insertion Limit', label_industry: 'ROD LIMIT LO' },
    { id: 'rod_limit',         instrument: 'rod_at_limit',     direction: 'is_true', setpoint: null,  priority: 'warning',  panel: 'A', category: 'reactivity', label_learning: 'Control Rods — Insertion Limit',  label_industry: 'ROD LIMIT LO-LO' },
    // ---- the OTHER end of the same bank (#752) ---------------------------------------
    // *(OWNER, 2026-09-14: "I think we should still have a rod at max travel alarm.")* —
    // given AFTER the refused-press flash shipped (fc7fae62), so it is in addition to it.
    //
    // WHAT A REAL BOARD DOES, AND WHY WE DO SOMETHING ELSE. A DECLARED DEPARTURE
    // (DESIGN_CRITERIA Q2/Q3, DESIGN_COMPANION §8). An evidence pass over all three lanes'
    // corpora (`tools/find_source.js`) found NOTHING annunciating the high end of rod travel,
    // and the reason is structural rather than an omission: on a real plant fully-withdrawn is
    // a normal DESIGNED position. Ginna Tech Spec Bases (ML20339A221): *"The shutdown bank is
    // maintained either in the fully inserted or fully withdrawn position"*, and, of the
    // overlap pattern, *"Control bank A stops at the fully withdrawn position, and control
    // bank B continues to move out."* A bank on its top stop there means the NEXT bank has the
    // reactivity — nothing is lost, so nothing annunciates. The alarmed limits are the
    // INSERTION limits, which is what the pair above is: WTSM 8.4 (ML11223A256), *"Rod Limit
    // Low setpoint = RIL + 10 steps"*, *"Rod Limit Low-Low setpoint = RIL"*.
    //
    // THIS PLANT HAS ONE CONTROL BANK AND NO OVERLAP. So "bank at the top" means here what it
    // never means on a real board: there is no rod authority left at all, and the only lever
    // remaining is boron. MEASURED full stack, 2026-09-14 (#752): trimming rods as xenon builds
    // from the power-ascension leg's own end state, the bank pins at 627/627 at +24.37 h with
    // xenon only 84.8 % built, and the plant then makes full power 24.08–24.85 °F below its
    // Tavg programme PERMANENTLY (two independent routes, 0.8 °F apart). Over sixty plant-hours
    // the annunciator panel produced THREE events, the last at +9.27 h — an alarm CLEARING,
    // 15.1 hours before the player lost rod authority. Six instrumented hours sitting on the
    // stop: 358 WITHDRAW presses, 0 refused, 0 `rod_stop` ticks, 0 alarm transitions.
    // So the educational value is Q3-operational: the player can reach it on the board, and
    // something visible changes when they do. The annunciator ITSELF is UNVERIFIED — no source
    // is claimed for it, only for the practice it departs from.
    //
    // ONE ROW, NO APPROACH BAND, and the arithmetic is the reason — do NOT "fix" the asymmetry
    // with the low side later. The settled full-power point is 606 of 627 (#734, re-measured
    // here off the booted IC), i.e. 21 steps from the top, while the low side's approach band
    // is 40 fine steps. A band of that order would stand permanently in normal full-power
    // operation, and 606 itself drifts with xenon, so there is no quiet place to put one.
    //
    // CONTROL BANK ONLY, AND THAT IS A RULING, NOT AN OVERSIGHT — do not "fix" the asymmetry
    // by adding the shutdown bank later *(OWNER RULING, 2026-09-14: "Do not alarm or color
    // code the shutdown bank since it's used differently")*. It is used differently in the
    // sourced sense: Ginna Tech Spec Bases (ML20339A221) — the shutdown bank *"is maintained
    // either in the fully inserted or fully withdrawn position"* — so for THAT bank sitting on
    // a stop is the normal condition, and a row there would annunciate correct operation and
    // teach the player the opposite of the truth. Measured here before the ruling arrived and
    // agreeing with it: the shutdown bank reads 627/627 in four of the six initial conditions
    // (hot_full_power, 50_percent, low_power, hot_zero_power). See `ex.rod_at_max_travel` in
    // pwr2_shell.js.
    //
    // `warning`, not `critical`: the plant is not in danger and nothing is degrading. The
    // operator is out of one lever, which is a "go and do something about it" condition —
    // the same class as the insertion-limit rows it sits beside.
    { id: 'rod_max_travel',    instrument: 'rod_at_max_travel', direction: 'is_true', setpoint: null, priority: 'warning',  panel: 'A', category: 'reactivity', label_learning: 'Control Rods — Fully Withdrawn, No Rod Authority Left', label_industry: 'ROD BANK FULL OUT' },
    // ---- the small-leak cue pair (#262, owner ruling 2026-07-30) ----------------------
    // A leak inside CVCS make-up authority is HELD, and that is the problem: the plant
    // quietly loses inventory with charging near maximum and, before these two, nothing
    // annunciated. MEASURED full-stack across the whole holdable band, level parks between
    // 52.0 % and 54.1 % — the nearest existing alarm, `pzr_level_low`, is at 25 %, so it is
    // 27 to 29 points away and never fires. The exercise ("level drifting, charging has come
    // up to meet it, find your leak") had no cue at all.
    //
    // THE TWO DO DIFFERENT JOBS, and which does which was settled by measurement AGAINST the
    // recommendation that proposed them. The first cut set the deviation alarm at −2 % as the
    // small-leak cue. Measured full-stack, that is wrong: **a controller doing its job erases
    // the signal you wanted to alarm on.** With CVCS in AUTO holding level, the deviation
    // across the whole holdable band reaches only −1.77 %, against a −1.79 % settling excursion
    // with NO leak at all. Signal-to-noise ≈ 1:1. It is not a small-leak cue and cannot be made
    // into one by tightening, because tightening fires on the settle.
    //
    //   CHARGING FLOW is the small-leak cue — the sensitive channel by an order of magnitude.
    //   Measured at 30 min: 0.0383 / 0.0460 / 0.0585 across severities 0.0002 / 0.0004 / 0.0007,
    //   against 0.0297 steady and a 0.0323 maximum through a 100 → 90 MWe load change. 0.036
    //   (60 % of the 0.06 maximum) clears the load-change peak by 11 % and catches EVERY
    //   holdable leak including the smallest.
    //
    //   LEVEL DEVIATION says MAKE-UP IS NO LONGER HOLDING. It is useless while CVCS keeps up and
    //   unambiguous the moment it does not, because the gap either side is a factor of six:
    //       held, worst transient (sev 0.0007)   −4.42 %
    //       first unheld case  (sev 0.001)      −26.67 %
    //   −10.0 % sits in the middle of that gap — 2.3x clear of the worst held excursion, 2.7x
    //   below the first unheld one. It also beats `pzr_level_low` to it: at sev 0.001 the
    //   deviation is −26.7 while absolute level is still 28.0 %, above the 25 % alarm. And
    //   unlike an absolute setpoint it is load-independent: over 100 → 90 MWe indicated level
    //   moved 55.00 → 63.26 % while the program moved +8.25, leaving the deviation at 0.01.
    //
    // Together they are a diagnosis and not just a cue: charging high ALONE is a leak inside
    // make-up authority; both together mean make-up has lost it. Both `caution` — find-it-and-
    // fix-it conditions, not casualties. [tune]
    { id: 'pzr_level_dev_low', instrument: 'pzr_level_dev',    direction: 'low',     setpoint: -10.0, clears_above: -10.0 + 1.5, priority: 'caution',  panel: 'A', category: 'coolant', label_learning: 'Pressurizer Level Below Program — make-up is not holding', label_industry: 'PZR LVL DEV LO' },
    // ---- the HIGH half of that pair (#706, 2026-09-11) --------------------------------
    // THE DEFECT WAS A SHAPE, NOT A MISSING ALARM. `pzr_level_high` twenty lines up IS live on
    // PWR2 — proved by injection, not by reading: forcing the `pzr_level` channel to 76 %
    // lights PZR LVL HI `active_unacknowledged`, and 74 % leaves it clear. (#706's body says
    // that row "belongs to the retired PWR1 alarm table and is not a consumer of anything
    // pwr2_true_state publishes". It is wrong, and it is wrong in the direction this repo keeps
    // getting wrong — an inherited claim, repeated in a fresh voice. Grep for the EFFECT.)
    // It is FIXED at an absolute 75 %, and that is the whole problem: #706 measured the shipped
    // Mode 5 → Mode 3 heatup running level **+20.4 points above a 25.00 % program (peak 45.37 %)
    // for 11.6 of the leg's 13.4 plant-hours** — 30 points clear of 75 %, so nothing annunciated
    // and the player got no cue of any kind. Exactly the collision #500 fixed on the LOW side:
    // a fixed setpoint on a PROGRAMMED level is right in at most one place.
    //
    // WHY THE 75 % ROW IS NOT CONVERTED THE WAY `pzr_level_low` WAS. It cannot be. `pzr_hi_level`
    // (97 %, scram — the going-solid backstop, PI-8) reads the ABSOLUTE `pzr_level` channel, and
    // the ladder rule in layers/test_runner.js requires every instrument-based trip to have a
    // less-extreme alarm on the SAME instrument; the trip's own comment says so in words ("the
    // 75 % alarm warns first"). A deviation setpoint has no magnitude to compare against an
    // absolute trip — which is the run_m7 red #500 had to answer on the low side. So the high
    // side ends up with the same TWO-CHANNEL ladder the low side already has: an absolute rung
    // that guards the absolute trip, and a deviation rung that says level has left its program.
    //
    // +10.0 POINTS, and the number is measured. Full stack (RD.SimulationService + ControlLayer),
    // svc.tick() driven, ACCEL=10 / 1.0 s, seed 7 — the worst LEGITIMATE upward deviation:
    //     every shipped checklist leg that is not the fault:  pwr_startup +2.46, pwr_lower_power
    //       +4.16, pwr_raise_power +7.53 (momentary — 0.0 % of the leg above +8)
    //     steady state, all four free-play initial conditions, 2 h each:  +1.07 .. +1.17
    //     100 -> 90 -> 100 MWe load change:  +5.98 / +2.45
    //     +-15 ppm boration and dilution at power, 2 h:  +1.62 / +1.30
    // — against the FAULT: pwr_heatup +21.34 (this tree; #706 measured +20.37 on its own),
    // pwr_cooldown +43.07, pwr_shutdown +21.19, and the TMI-2 leg +75.00 (the level deception,
    // pegged at 100 % against a 25 % program). The separation is 2.8x between the worst honest
    // case and the nearest fault, and NOTHING sits in between.
    //
    // It is also the plant's own next rung: `pwr2_pressurizer` LEVEL.backup_above_program_pct
    // is 5 — at +5 the BACKUP HEATERS come on by themselves, an action with no annunciator. So
    // +5 the plant acts, +10 it tells you, 75 % absolute it tells you again, 97 % it trips. And
    // it is the mirror of `pzr_level_dev_low` above: one number, ten points, either way, which
    // is one thing for the player to learn rather than two (DESIGN_CRITERIA Q4).
    { id: 'pzr_level_dev_high', instrument: 'pzr_level_dev',   direction: 'high',    setpoint: 10.0, clears_below: 10.0 - 1.5, priority: 'caution',  panel: 'A', category: 'coolant', label_learning: 'Pressurizer Level Above Program', label_industry: 'PZR LVL DEV HI' },
    // ---- Tavg against its PROGRAM, both directions (#754) -------------------------------
    // THE DEFECT. LO TAVG above is ABSOLUTE (278 degC / 532.4 degF). Trimming rods only as xenon
    // builds, the plant settles 24.1-24.9 degF (13.4-13.8 degC) below its own programme at 100 MWe,
    // 23.6 degF above that line: sixty plant-hours, panel dark (#752 measured, #754). The level pair
    // above annunciates deviation-from-programme; temperature did not.
    //
    // CHANNEL: `tavg_tref_dev` (#818) — INDICATED Tavg minus the host plant's Tref (PWR2's sliding
    // programme off turbine load, the line its rods and dump hold to). Hard Rule 1: a failed Tavg
    // transmitter corrupts it exactly as it corrupts the rods.
    //
    // SETPOINT: +/-20 degF (11.1 degC) — UNVERIFIED, DERIVED, no source claimed. find_source
    // 2026-12-18 (develop lane only; workbench/backshop corpora absent on this box) finds no
    // Tavg-Tref deviation annunciator setpoint. What the corpus does give: WTSM 8.1 (ML11223A252)
    // "the average temperature of the reactor coolant remains within +/-5 degF of the temperature
    // program" during design transients WITH AUTOMATIC RODS; WAT 05 (ML11216A094) §5.4.8 the
    // loss-of-load dump controller acts on Tavg - Tref > 5 degF. This plant's free-play rods are
    // MANUAL, so the player's own excursions set the floor. MEASURED full stack, seed 7, ACCEL 10:
    //     steady 100 MWe, 12 h, rods untouched                  -1.2 .. +1.1 degF
    //     100 -> 70 -> 100 MWe, player trimming, 14 h            -18.4 .. +14.1 (load-change peaks; run_tavg_dev TD-3)
    //     100 -> 70 -> 100 MWe, hands off                         -8.0 .. +14.2
    //     the stranded state (#752)                              -24.1 / -24.9  (FAULT)
    // 20 clears the worst honest load-change peak by 1.6 degF and catches the stranded plant; it
    // is the AVG COOLANT TEMPERATURE gauge's cold edge (ui/app.js, #703, measured there against its
    // own set), which now READS THIS ROW rather than a second literal, so lamp and gauge cannot
    // disagree. One number, either way — the level pair's shape (DESIGN_CRITERIA Q4).
    //
    // GATED to Mode 1/2 with the turbine latched: with the turbine tripped Tref sits at the no-load
    // anchor and Tavg is the dump's to hold (heatup, cooldown, hot standby, after a trip), where a
    // programme deviation is not a rod-control question — hot_shutdown reads -297 degF. `caution`,
    // the level pair's class: find-it-and-fix-it, not a casualty.
    //
    // RESET DIFFERENTIAL 1 degF (the #811 idiom): Tavg drifts through the line at xenon pace with
    // its 0.17 degC (0.3 degF) noise on it. MEASURED without it, stranding the plant by boration:
    // six on/off cycles in 0.11 h at the crossing. 1 degF is 3.3 sigma of that noise.
    { id: 'tavg_dev_low',      instrument: 'tavg_tref_dev',    direction: 'low',     setpoint: -20 * 5 / 9, clears_above: -19 * 5 / 9, priority: 'caution', panel: 'A', category: 'coolant', condition: ['!turbine_tripped', { instrument: 'plant_mode', in: [1, 2] }], label_learning: 'Coolant Temperature Below Program', label_industry: 'TAVG DEV LO' },
    { id: 'tavg_dev_high',     instrument: 'tavg_tref_dev',    direction: 'high',    setpoint: 20 * 5 / 9,  clears_below: 19 * 5 / 9, priority: 'caution', panel: 'A', category: 'coolant', condition: ['!turbine_tripped', { instrument: 'plant_mode', in: [1, 2] }], label_learning: 'Coolant Temperature Above Program', label_industry: 'TAVG DEV HI' },
    { id: 'charging_high',     instrument: 'charging_flow',    direction: 'high',    setpoint: 8.0e-5, priority: 'caution',  panel: 'A', category: 'coolant', label_learning: 'Charging Flow High — make-up is working hard',            label_industry: 'CHG FLOW HI' },   // #408 real currency: 36 gpm, nominal letdown 30 + a sev-0.2 seal leak — keeps the documented "from about severity 0.2 up" cue; was 0.036, unreachable once max charging became 1.333e-4
  ];
  var PWR_ALARMS_B = [
    { id: 'sg_level_hihi',  instrument: 'sg_level',         direction: 'high',     setpoint: 88.0, clears_below: 88.0 - 1.5, priority: 'critical', panel: 'B', category: 'power', label_learning: 'Steam Generator Level High-High (P-14)', label_industry: 'SG LVL HI HI' },
    { id: 'sg_level_high',  instrument: 'sg_level',         direction: 'high',     setpoint: 75.0, clears_below: 75.0 - 1.5, priority: 'caution',  panel: 'B', category: 'power', label_learning: 'Steam Generator Level High',     label_industry: 'SG LVL HI' },
    { id: 'sg_level_low',   instrument: 'sg_level',         direction: 'low',      setpoint: 30.0, clears_above: 30.0 + 1.5, priority: 'warning',  panel: 'B', category: 'power', label_learning: 'Steam Generator Level Low',      label_industry: 'SG LVL LO' },
    { id: 'sg_level_lolo',  instrument: 'sg_level',         direction: 'low',      setpoint: 17.0, clears_above: 17.0 + 1.5, priority: 'critical', panel: 'B', category: 'power', label_learning: 'Steam Generator Level Critical Low', label_industry: 'SG LVL LO LO' },
    // RCP annunciator. Keyed on `rcp_running is_false`, so it comes in whenever the
    // pumps are stopped — but stopped BY COMMAND is a lineup, not a casualty, and
    // that distinction is not a mode question: securing the pumps in Mode 3 for
    // natural circulation is equally planned, and losing one in Mode 5 during a
    // heatup is equally a trip. So this rule reads the handswitch (`rcp_secured`,
    // cleared by every fault route in pwr_engine), not the plant mode (#240).
    { id: 'rcp_trip',       instrument: 'rcp_running',      direction: 'is_false', setpoint: null, priority: 'critical', panel: 'B', category: 'coolant', label_learning: 'Reactor Coolant Pump Trip',     label_industry: 'RCP TRIP',
      reclassify: [{ condition: 'rcp_secured', priority: 'status', label_learning: 'Reactor Coolant Pumps Secured', label_industry: 'RCP SECURED' }] },
    { id: 'rcp_cavitation', instrument: 'rcp_cavitating',   direction: 'is_true',  setpoint: null, priority: 'warning',  panel: 'B', category: 'coolant', label_learning: 'Reactor Coolant Pump Cavitation', label_industry: 'RCP CAVITATION' },
    // SAFETY INJECTION ACTUATED — and until #603 this tile could not say so twice over.
    //
    // IT WAS `status`, WHICH IS THE ONE CLASS THAT CANNOT ASK FOR ANYTHING. Same argument as
    // `pzr_heaters_shed` twenty lines below, which was raised off `status` at #577 for exactly
    // this: a status row is acknowledged on the operator's behalf the moment it arrives
    // *(OWNER RULING, 2026-07-28: "I want status-class alarms to spawn (and arrive)
    // pre-acknowledged")*, and the board sorts it last behind a grey dot. The single most
    // significant actuation this plant has was rendered as furniture.
    //
    // AND IT READ THE WRONG SIGNAL. `hpi_active` is RULED to be the SI signal (pwr_engine.js
    // step 4b, and the RHR interlock at the bottom of this file repeats it); PWR2 published it
    // as delivered pump flow, so it was FALSE through a real injection whenever RCS pressure sat
    // above the pump shutoff heads — which is every injection that is not a large break. Fixed
    // in pwr2_true_state.js; this row needed no change for it, which is the point: the row was
    // always asking the right question of a field that had stopped answering it.
    //
    // `critical`, not the `caution` its neighbour took *(my call, #603 — flagged for owner
    // review)*. An ESF actuation is the class of `reactor_trip`, `sbo` and `subcooling_lost`:
    // the plant has fired and put water in the core. `pzr_heaters_shed` is a CONSEQUENCE of this
    // event and sits at `caution`; a consequence outranking its cause is the wrong shape.
    // Fleet-wide deliberately — the signal and the meaning are identical on both plants.
    { id: 'hpi_active',     instrument: 'hpi_active',       direction: 'is_true',  setpoint: null, priority: 'critical', panel: 'B', category: 'safety_system', label_learning: 'Safety Injection Actuated (emergency core cooling)', label_industry: 'SAFETY INJECTION' },
    // WHY THIS TILE EXISTS AT ALL (#447). Delivered heater power reads a flat 0 % for
    // FOUR different reasons now — a blackout, the 17 % low-level cutoff, the
    // `failed_pzr_heaters` casualty, and this load shed — and until this row the board
    // could not tell them apart: the AUTO/MANUAL lamp stays wherever the operator left
    // it by design (#200), so all four look identical. The shed is the one the player is
    // expected to ACT on (the heaters come back with one button), so an invisible one
    // would be an orphan action — the DESIGN_CRITERIA Q4 observability test. The other
    // three still have no indication; that is filed, not fixed here.
    //
    // AND IT SHIPPED AT `status`, WHICH IS THE ONE CLASS THAT CANNOT ASK FOR ANYTHING (#577,
    // raised to `caution` 2026-08-29). A status row is acknowledged on the operator's behalf
    // the moment it arrives *(OWNER RULING, 2026-07-28: "I want status-class alarms to spawn
    // (and arrive) pre-acknowledged")* — control_kernel.js's status auto-ack — and the board
    // sorts it last behind a grey dot. So the tile written to say "the player must act" was
    // rendered as furniture: PWR2 really does shed on safety injection (pwr2_pressurizer's
    // shedLatch), the player loses pressurizer pressure control until they press HEATER AUTO,
    // and the only thing saying so arrived pre-acknowledged. `caution` is the rung that wants
    // an ACK without claiming a casualty — the same call `accum_aligned` below carries, and
    // for the same reason. Fleet-wide deliberately: the mechanism, the shed and the recovery
    // are identical on both plants, so a PWR2-only override would fork a row for no physics.
    { id: 'pzr_heaters_shed', instrument: 'pzr_heaters_shed', direction: 'is_true', setpoint: null, priority: 'caution', panel: 'B', category: 'coolant', label_learning: 'Pressurizer Heaters Shed (Safety Injection)', label_industry: 'PZR HTRS SHED' },
    // Containment (#386 stage 2). Pressure pair at the SOURCED actuation points
    // (3.5 psig SI backup / 30 psig hi-hi — WTSM 12.3), abs on this plant's ambient;
    // train-status pair on the DELIVERY booleans (AC-gated), not the demands.
    { id: 'ctmt_press_hi',   instrument: 'containment_pressure', direction: 'high',    setpoint: 0.1254, priority: 'warning',  panel: 'B', category: 'safety_system', label_learning: 'Containment Pressure High (SI signal)',    label_industry: 'CTMT PRESS HI' },
    { id: 'ctmt_press_hihi', instrument: 'containment_pressure', direction: 'high',    setpoint: 0.3081, priority: 'critical', panel: 'B', category: 'safety_system', label_learning: 'Containment Pressure High-High (spray/MSLI)', label_industry: 'CTMT PRESS HI HI' },
    { id: 'ctmt_spray_on',   instrument: 'ctmt_spray_active',    direction: 'is_true', setpoint: null,   priority: 'status',   panel: 'B', category: 'safety_system', label_learning: 'Containment Spray Running',                label_industry: 'CTMT SPRAY ON' },
    { id: 'ctmt_fans_si',    instrument: 'ctmt_fan_active',      direction: 'is_true', setpoint: null,   priority: 'status',   panel: 'B', category: 'safety_system', label_learning: 'Containment Fan Coolers — Safety Realign', label_industry: 'CTMT FANS SI' },
    // Hydrogen (#386 stage 3). H2 HI at the SOURCED 4.1 v/o lower flammability limit
    // (NUREG-1431 Bases, unbracketed — cfg.containment.h2_flammability_pct mirrors it);
    // the BURN annunciator keys on the latched event, so it comes in with the spike
    // and NEVER clears — the ruled one-time burn, standing on the panel; recombiner
    // status on the DELIVERY boolean like the other trains.
    { id: 'ctmt_h2_hi',      instrument: 'ctmt_h2',              direction: 'high',    setpoint: 4.1,    priority: 'warning',  panel: 'B', category: 'safety_system', label_learning: 'Containment Hydrogen Above Flammability Limit', label_industry: 'CTMT H2 HI' },
    { id: 'ctmt_h2_burn',    instrument: 'ctmt_h2_burned',       direction: 'is_true', setpoint: null,   priority: 'critical', panel: 'B', category: 'safety_system', label_learning: 'Containment Hydrogen Burn Occurred',            label_industry: 'CTMT H2 BURN' },
    { id: 'ctmt_recomb_on',  instrument: 'ctmt_recomb_active',   direction: 'is_true', setpoint: null,   priority: 'status',   panel: 'B', category: 'safety_system', label_learning: 'Hydrogen Recombiners In Service',               label_industry: 'H2 RECOMB ON' },
    // SI ACCUMULATORS STILL ALIGNED BELOW 1600 psig (1615 psia, 11.133 MPa) — the cooldown cue (#273).
    //
    // Why it exists. A by-the-book cooldown used to walk straight through the tanks'
    // 600 psi (4.14 MPa) cover gas with the discharge valve open and dump all four into
    // the RCS — measured endpoint accum_vol 0.0 %, boron 2310 ppm against a 2500 ppm
    // charge, the plant arriving at Mode 5 water-solid. The board could show it (SIT fill
    // and N2 pressure are both wired) but nothing SAID it, so the mission beat was the
    // only thing that ever caught it and free play repeated the dump every time.
    //
    // Why it is an annunciator and NOT an interlock. Every automatic signal a real plant
    // puts on this valve is an OPEN signal, and the hazard the design guards is spurious
    // CLOSURE: "Each isolation valve is interlocked to remain open above a specified RCS
    // pressure value" and "control power is removed from the valves to prevent inadvertent
    // closure" (U.S. EPR FSAR Tier 2 §7.6.1.2.2, ML091671514); "Verification that power is
    // removed from each accumulator isolation valve operator when the RCS pressure is
    // >= [2000] psig ensures that an active failure could not result in the undetected
    // closure" (NUREG-1431 Rev 4.0 Bases B 3.5.1 SR 3.5.1.5, ML12100A228). The closure
    // itself stays the OPERATOR's, off this indication — B 3.3.3 names that decision
    // exactly: RCS pressure is used "to determine whether to close accumulator isolation
    // valves during a controlled cooldown/depressurization". An autoclose would also be
    // unsafe here rather than merely unprototypical: discharge is gated on
    // `aligned && p_coldleg < 4.14 MPa` (pwr_primary.stepAccumulators), so any
    // pressure-keyed autoclose must fire at or above the cover gas to beat it — the same
    // condition every modelled LOCA satisfies.
    //
    // Setpoint: 1600 psig = 1614.7 psia (11.133 MPa absolute; `primary_pressure` reads
    // absolute, the shell's lock converts with the same -14.7). [sourced — Ginna TS Bases
    // B 3.5.1, ML20339A221, APPLICABILITY: "In MODE 3, with RCS pressure <= 1600 psig, and in
    // MODES 4, 5, and 6, the accumulator motor operated isolation valves are closed to isolate
    // the accumulators from the RCS. This allows RCS cooldown and depressurization without
    // discharging the accumulators"]. So "lined up below 1600 psig" is exactly the off-normal
    // lineup this tile names, and it is the same number as the valve-power lock in
    // pwr2_shell.js (ACC_LOCK_PSIG, #845): the tile lights where the close becomes possible.
    // It WAS 1000 psi (6.895 MPa), copied from NUREG-1431 Rev 4 LCO 3.5.1 ("MODE 3 with RCS
    // pressure > [1000] psig", ML12100A222) — a BRACKETED template placeholder (the #380 trap),
    // not a plant value. Consequence of the move (MEASURED in the CHANGELOG entry): a heatup that
    // opens the valve at the 665 psia cover gas carries the caution until 1615 psia, not 1000.
    //
    // GATED ON THE LINEUP, not on pressure alone — `accum_valve_open`. Isolate and it
    // clears; a Mode 5 plant that is already isolated never sees it, which is why it
    // needs no mode reclassify rule. It DOES stand in during a LOCA, and that is correct
    // and deliberate: there the same fact means "passive injection is about to start".
    // The label is therefore stated as a lineup, not as an order — the operator decides
    // which of the two situations they are in, which is the whole point of the cue.
    { id: 'accum_aligned',  instrument: 'primary_pressure', direction: 'low',      setpoint: 11.133, priority: 'caution',  panel: 'B', category: 'safety_system',
      condition: 'accum_valve_open',
      label_learning: 'Accumulators Still Lined Up — RCS Below Their Isolation Pressure', label_industry: 'SI ACCUM ALIGNED < 1600 PSIG' },
    // SHUTDOWN COOLING NOT IN SERVICE (#287) *(OWNER RULING, 2026-07-31: "Keep it and
    // enunciate")*. The RHR auto-entry permissive is deliberately ONE-SHOT — it fires on
    // the first crossing below the 400 psi (2.76 MPa) interlock and never re-arms — while
    // the engine AUTO-CLOSES the suction valve on any repressurization back above it. Both
    // halves are correct on their own and a real plant re-opens that valve deliberately,
    // not automatically; what was missing was any indication that it had gone. SOURCED
    // (evidence pass 2026-07-31, NUREG-0933 Issue 99, "RCS/RHR Suction Line Valve
    // Interlock on PWRs", Rev. 3): "Two basic features are incorporated in the interlock
    // design: (1) an automatic closure signal on high RCS pressure (typically 600 psig),
    // and (2) a block of the MANUAL OPEN SIGNAL at a lower RCS pressure (typically 425
    // psig)." A real plant has NO automatic open at all — the interlock only blocks the
    // operator's open — so this permissive is already more automatic than the real thing
    // and a one-shot is the closer of the two options. That issue's own resolution was
    // Generic Letter 88-17: improved INSTRUMENTATION, procedures and administrative
    // controls — i.e. tell the operator, which is what this annunciator does. Measured
    // before this: a cooldown whose pressure controller sat just above the interlock ended
    // scrammed at 1.95 MPa (283 psi) BELOW it with the arm still in AUTO, its permissive
    // condition still true, RHR shut — and the only tell on the board was the ECCS card
    // quietly reading LPI instead of RHR.
    //
    // Gated on the LINEUP plus the regime, like accum_aligned above: the reactor is
    // tripped and the RCS is below the entry pressure, so shutdown cooling is what should
    // be carrying decay heat, and it is not aligned. It stands in during a LOCA too, which
    // is true and deliberate — there it reads "you are on injection, not on shutdown
    // cooling", which is exactly what the operator needs to know before they stop injecting.
    { id: 'rhr_not_aligned', instrument: 'rhr_active', direction: 'is_false', setpoint: null, priority: 'warning', panel: 'B', category: 'safety_system',
      condition: { instrument: 'plant_mode', in: COLD_MODES },
      // LABEL NAMES THE PREDICATE (layman pass 4, 2026-09-24): it read "— RCS Is Below the RHR Entry
      // Pressure", which the predicate never tests (mode + valve only, Manuals/06 PWR-A33 "Why gated
      // on the mode"), so on the heatup it came in at 665 psi, ABOVE the 400 psi entry, and read backwards.
      label_learning: 'Shutdown Cooling Not In Service — RHR Not Aligned in Mode 4 or 5', label_industry: 'RHR NOT IN SERVICE' },
    { id: 'sbo',            instrument: 'station_blackout', direction: 'is_true',  setpoint: null, priority: 'critical', panel: 'B', category: 'safety_system', label_learning: 'Station Blackout — AC Power Lost', label_industry: 'SBO' },
    // Turbine trip / low steam demand. Reclassified in Modes 4/5 ONLY: below the
    // hot band the machine is secured by design and RHR is the heat sink, so zero
    // steam demand is the lineup. Mode 3 keeps the warning on purpose — that is
    // where the plant lands after a trip from power, and the annunciator is
    // carrying real news there.
    { id: 'turbine_trip',   instrument: 'steam_demand_low', direction: 'is_true',  setpoint: null, priority: 'warning',  panel: 'B', category: 'power', label_learning: 'Turbine Trip / Low Steam Demand', label_industry: 'TURB TRIP',
      reclassify: [{ instrument: 'plant_mode', in: COLD_MODES, priority: 'status', label_learning: 'Turbine Secured — no steam demand', label_industry: 'TURB SECURED' }] },
    // Reactor/turbine LOAD IMBALANCE — reactor power and turbine load have diverged by
    // more than 4 % of rated (load_mode.js IMBALANCE_FRAC, from INDICATED power). The SG
    // is filling or draining as a result. Manuals/09 §8 has documented this annunciator
    // since it was written; the control layer never implemented it, so the board stayed
    // silent while a rod-only power reduction in MANUAL dragged Tavg 304 → 130 °C with
    // no alarm and no trip anywhere (#211). Caution, not warning: on this ride-out plant
    // an imbalance is a cue to act, not a limit being approached.
    { id: 'load_imbalance', instrument: 'sg_imbalance_active', direction: 'is_true', setpoint: null, priority: 'caution', panel: 'B', category: 'power', label_learning: 'Reactor/Turbine Load Imbalance — SG filling or draining', label_industry: 'LOAD IMBAL' },
    { id: 'msiv_closed',    instrument: 'msiv_open',        direction: 'is_false', setpoint: null, priority: 'warning',  panel: 'B', category: 'power', label_learning: 'Main Steam Isolated (MSIV Shut)', label_industry: 'MSIV SHUT' },
    // RESET DIFFERENTIAL (#565, the #811 idiom): lit, the tile clears only under 7.31 MPa (1045.5 psig), 2 x the steam_pressure
    // channel's 0.01 MPa noise sigma under the setpoint. MEASURED full stack: an ordinary scram no longer reaches it (header
    // parks at 1005.8 psig on the condenser dump, 0 transitions in 8 h); a scram with no condenser (loss of offsite power)
    // puts the atmospheric relief valve's 1040-1065 psig band across the setpoint and the tile made 52-92 transitions in the
    // first 30 min (seeds 1/7/99/4242), half of them unacknowledged re-lights. With the line: 2-4. Arrival is untouched.
    // DECLARED SIMULATOR MARGIN, unsourced (no annunciator deadband in the corpus, the same finding as the rows above).
    { id: 'sg_press_high',  instrument: 'steam_pressure',   direction: 'high',     setpoint: 7.33, clears_below: 7.31, priority: 'caution',  panel: 'B', category: 'power', label_learning: 'Steam Generator Pressure High',   label_industry: 'SG PRESS HI' }, // = the safety reseat, same rung it has always ridden (9.0 on the old ladder; #419 wave 3)
    { id: 'cond_vac_low',   instrument: 'condenser_vacuum', direction: 'low',      setpoint: 84.7, priority: 'caution',  panel: 'B', category: 'power', label_learning: 'Condenser Vacuum Low',           label_industry: 'COND VAC LO' },
    { id: 'cond_vac_trip',  instrument: 'condenser_vacuum', direction: 'low',      setpoint: 74.5, priority: 'warning',  panel: 'B', category: 'power', label_learning: 'Condenser Vacuum Trip Level',    label_industry: 'COND VAC TRIP' },
    /* THE HOTWELL (#950) — Ginna UFSAR ch10 §10.4.3: "High and low hotwell levels produce alarms in the main
     * control room." Setpoints are the band edges in % of span, ONE authority: pwr2_condenser hotwellBand()
     * (low 50 x 21/24, high 50 x 28/24, WTSM 7.2's makeup/reject points as ratios — UNVERIFIED for Ginna);
     * run_pwr2_hotwell asserts these equal it. This file loads before the engines, so it cannot read them. */
    { id: 'hotwell_lvl_lo', instrument: 'hotwell_level',    direction: 'low',      setpoint: 43.75, priority: 'caution', panel: 'B', category: 'power', label_learning: 'Condenser Hotwell Level Low',   label_industry: 'HOTWELL LVL LO' },
    /* THE CST (coordinator recommendation pending owner ruling 2026-12-16) — Ginna ch10 §10.5: "Redundant level
     * indications and low level alarms in the control room are provided for the condensate storage tanks". The line is
     * the TS minimum, 24,350 of 60,000 gal = 40.58 % (pwr2_condenser cstLowPct(); run_pwr2_hotwell asserts it). */
    { id: 'cst_lvl_lo',     instrument: 'cst_level',        direction: 'low',      setpoint: 40.58, priority: 'caution', panel: 'B', category: 'power', label_learning: 'Condensate Storage Tank Level Low', label_industry: 'CST LVL LO' },
    { id: 'hotwell_lvl_hi', instrument: 'hotwell_level',    direction: 'high',     setpoint: 58.33, priority: 'caution', panel: 'B', category: 'power', label_learning: 'Condenser Hotwell Level High',  label_industry: 'HOTWELL LVL HI' },
    /* PRT HI TEMP (#953) — reads the INSTRUMENTED tank water temperature (HR1). No annunciator
     * setpoint for the relief tank is in the corpus (find_source 2026-12-17). [derived from a sourced
     * design figure]: 93.33 degC = 200 degF, WTSM §3.2.3.3's "final temperature of 200°F" — the tank
     * has absorbed one design discharge and the spray is sized to bring it back from there in about
     * an hour. NOT WTSM's 114 degF spray trigger: this plant's tank sits at the design-analysis
     * initial 120 degF on every initial condition (pwr2_containment PRT.initial_temp_f), so a 114 degF
     * line would stand lit from boot (measured 2026-12-17). On the heaters-on LTOP ride it comes in
     * about 72 min before the disc goes. PRT HI PRESS / HI LEVEL: not built — no sourced setpoint. */
    { id: 'prt_temp_hi',    instrument: 'prt_temp',         direction: 'high',     setpoint: 93.33, priority: 'caution', panel: 'A', category: 'coolant', label_learning: 'Pressurizer Relief Tank Temperature High', label_industry: 'PRT HI TEMP' },
  ];

  // Failures (kind per HR7). physics_parameter → implemented in the engine;
  // command_override / block → intercepted in M4; instrument → applied by the
  // instrument model (§8). severity_meta is the M4 slider metadata; category
  // groups the failure for the UI Failures tab (M4 §10).
  var PWR_FAILURES = {
    // #408 (ruled 2026-08-06): severity = the STUCK FRACTION of the disc's travel.
    stuck_porv_open:             { type: 'command_override', category: 'coolant', intercepts: ['close_porv'], override: 'open_porv',
                                   severity_meta: { label: 'Stuck Fraction', unit: '% open', min: 0, max: 100, default: 100 }, display: 'PORV Stuck Open' },
    porv_indicator_stuck_closed: { type: 'instrument', category: 'instrument', instrument_id: 'porv_indicator', mode: 'stuck', stuck_value: 'closed', display: 'PORV Indicator Stuck Closed' },
    loss_of_feedwater:           { type: 'command_override', category: 'power', intercepts: ['set_feedwater_flow', 'set_feed_pump_speed', 'feed_pump_nudge'], override_value: 0.0, display: 'Loss of Main Feedwater' },
    turbine_trip:                { type: 'command_override', category: 'power', intercepts: ['set_steam_demand', 'set_load_target', 'connect_grid'], override_value: 0.0, display: 'Turbine Trip' },
    loss_of_offsite_power:       { type: 'physics_parameter', category: 'power', effect: 'coast_down_pumps', display: 'Loss of Offsite Power' },
    station_blackout:            { type: 'physics_parameter', category: 'power', effect: 'full_blackout', display: 'Station Blackout' },
    // SGTR scale, re-derived for the P7 CVCS retune (2026-07-22; supersedes the
    // FG-6 "2× charging_max" anchor, whose premise — charging on the accident
    // inventory scale — the retune removed). A FULL-severity rupture is 0.03
    // inventory-frac/s = ½ the high-head SI rated flow: at pressure the leak
    // still outruns SI ~2× (forces the trip + SI + EOP — the FG-6 intent) and
    // dwarfs CVCS make-up authority (~40× charging_max·cvcs_inventory_gain),
    // while the subcooling-guarded EOP walk-down can WIN the inventory race it
    // lost at the old 0.12 (which silently leaned on AUTO charging doubling as
    // a second HPI — 0.06 frac/s of make-up that no longer exists post-retune).
    // leak_to_sg: the engine ΔP-modulates it (primary−SG pressure), so
    // depressurizing to SG pressure STOPS the leak — the single-SG EOP.
    sgtr:                        { type: 'physics_parameter', category: 'coolant', effect: 'primary_leak', severity_scales: 'leak_rate', leak_scale: 1.3e-3, leak_to_sg: true,
                                   // Severity semantics, kept transparent: severity is a fraction
                                   // of a FULL double-ended rupture; full = meta.max/100 · leak_scale
                                   // = 0.03 normalized ≈ ½ HPI's high-head rated flow. The label
                                   // reads an honest 0–100 % of full rupture.
                                   severity_meta: { label: 'Rupture Severity', unit: '% of full rupture', min: 0, max: 100, default: 40 }, display: 'Steam Generator Tube Rupture' },
    // RCP SEAL LEAK — the everyday leak, and the only one CVCS can hold (#262).
    //
    // WHY IT EXISTS. Until this entry the catalog had exactly two `primary_leak` failures and
    // BOTH are casualties: `sgtr` (a tube rupture, which teaches the SGTR EOP) and `large_loca`
    // (a cold-leg break, correctly far beyond make-up). There was no containment-side
    // "identified leakage" case at all — the bread-and-butter CVCS lesson the charging system
    // exists for. Worse, it was UNREACHABLE rather than merely missing: the severity slider is
    // `<input type="range" min="0" max="100">` with step 1, so the finest injectable
    // `large_loca` is severity 0.01 = 5.0e-3 frac/s, about 7x beyond what charging can hold.
    // You could not get there by turning the LOCA down; the control has no such position.
    //
    // ⚠ CONTAINMENT AND CHARGING, RE-MEASURED 2026-12-18 (#894) with the FOUR normal-operation fan
    // coolers (owner ruling 2026-12-12, Ginna UFSAR ch6 §6.2.2.1.2.1). Full stack, hot_full_power,
    // seed 4242, no operator action: 40 % (the default) levels containment at 15.86 psia
    // (0.1093 MPa) at 3 h with no SI, pressurizer level holding 61.4 %. 100 % reaches 18.16 psia
    // (0.1252 MPa) at 7 h and SI trips between 7 and 8 h; its pressurizer level falls to 19.5 % at
    // 30 min, so charging does NOT hold the top of the slider either. History: with two fans
    // (2026-12-11) 40 % tripped at 51.4 min and 100 % at 10.1 min; with none, every position
    // tripped (86.9 / 37.7 / 19.0 / 8.1 min). The "every position HOLDABLE" claim below fails at
    // 100 % (the level fall above); 0 % is the 1e-6 m2 area floor in pwr2_shell.js, not zero.
    //
    // THE RANGE IS THE WHOLE POINT: every position on this slider is HOLDABLE. leak_flow is
    // `severity · (meta.max/100) · leak_scale`, so 0–100 maps onto 0 → 3.5e-4 inventory-frac/s.
    //
    // That ceiling is MEASURED, and it is half the figure #262 was filed with. The issue derived
    // authority as `charging_max · cvcs_inventory_gain` = 7.2e-4, which assumes letdown is
    // ISOLATED. In the normal lineup letdown sits at 0.03, so net make-up authority is
    // `(0.06 − 0.03) · 0.012` = 3.6e-4. Measured full-stack at 30 min, leak injected at t=30 s:
    //     3.5e-4  level 52.8 %, charging 0.0585 of 0.0600  — HELD, at the edge
    //     5.0e-4  level 28.6 %, charging SATURATED          — not held
    //     7.0e-4  level 18.7 %                              — not held; only stabilises once
    //                                                          letdown isolates on low level
    // Sizing this 0–7.2e-4 would therefore have left the top HALF of its own slider unholdable,
    // which is the exact defect the issue was opened about.
    //
    // NOT ΔP-modulated (no `leak_to_sg`): this is a containment-side leak, so unlike an SGTR it
    // does not stop when you depressurize to steam-generator pressure. You fix it by finding it.
    //
    // The slider unit is "% of make-up capacity" deliberately — self-referential, and no gpm.
    // The repo's gpm are display flavour that do not reconcile with the mass balance, so quoting
    // one here would invite exactly the real-Tech-Spec comparison #262 had to retract. What the
    // player sees instead is the board's own charging gauge climbing to meet it.
    //
    // Cue: `charging_high` (PWR-A30) comes in from about severity 0.2 up; `pzr_level_dev_low`
    // (PWR-A31) does NOT anywhere on the range, because make-up is holding — that is the lesson.
    // Measured at 30 min: 0.25 → charging 0.0367, 0.50 → 0.0439, 0.75 → 0.0519, 1.00 → 0.0585,
    // level 55.0 / 54.3 / 53.0 / 52.8. Every position is held.
    //
    // THE BOTTOM ~20 % IS DELIBERATELY BELOW THE ALARM. At severity 0.15 charging reaches only
    // 0.0344 against the 0.036 setpoint — elevated on the gauge, not annunciated. That is a real
    // condition (leakage below the alarm point, found by trending rather than by a horn) and not
    // a gap to close: the load-change peak is 0.0323, so a setpoint low enough to catch 0.15
    // would sit within 5 % of normal load manoeuvring and start crying wolf.
    rcp_seal_leak:               { type: 'physics_parameter', category: 'coolant', effect: 'primary_leak', severity_scales: 'leak_rate', leak_scale: 6.5e-5,
                                   severity_meta: { label: 'Leak Rate', unit: '% of make-up capacity', min: 0, max: 100, default: 40 }, display: 'Reactor Coolant Pump Seal Leak' },
    rcp_trip:                    { type: 'physics_parameter', category: 'coolant', effect: 'stop_pump', display: 'RCP Trip' },
    loss_of_condenser_vacuum:    { type: 'physics_parameter', category: 'power', effect: 'vacuum_decay', display: 'Loss of Circulating Water' },   // id kept for saves/scripts; renamed #874 (the pumps stop, the shell holds its vacuum)
    // degraded_hpi and afw_failure are PHYSICS-side (HR7): both are persistent
    // physical states in the engine (a degraded pump curve; tagged-shut AFW
    // discharge valves), not command interceptions — the old command_override
    // typing intercepted nothing (self-flagged in M4 §7, now resolved).
    // severity_meta encodes the capacity↔severity inversion the way the BWR
    // battery meta does (min > max): severity 0 → 100 % capacity, 1 → 0 %.
    // The slider label then reads the true delivered capacity (was inverted —
    // "HPI Capacity: 100" used to mean zero flow; the old `invert` flag was
    // consumed by nothing).
    degraded_hpi:                { type: 'physics_parameter', category: 'safety_system', effect: 'degrade_hpi', severity_scales: 'hpi_flow_multiplier',
                                   severity_meta: { label: 'HPI Capacity', unit: '% rated', min: 100, max: 0, default: 50 }, display: 'Degraded HPI' },
    // set_afw still descends so the PUMP demand latches — the run lights honestly
    // show the pumps running while the shut valves deliver zero flow (TMI-2).
    afw_failure:                 { type: 'physics_parameter', category: 'safety_system', effect: 'block_afw', display: 'Auxiliary Feedwater Failure' },
    failure_to_scram:            { type: 'command_override', category: 'safety_system', intercepts: ['scram'], effect: 'block', display: 'Failure to Scram (ATWS)' },
    // THE TMI-2 INITIATOR AS A SCRIPTED EVENT *(OWNER RULING, 2026-10-10: "The condensate polisher
    // failure should be a scripted event and we can have the indicator on the condensate polisher
    // show that it has failed and we also should narrate what's going on so kind of a hybrid of
    // both.")*. INDICATOR ONLY: there is no polisher model, so this drives the board's POLISHER
    // STATUS to FAILED (pwr_board_wiring `imrqrouhrdr`) and nothing else — the plant consequence
    // is the walkthrough's next step (`loss_of_feedwater`). `scripted_only`: kept OUT of the
    // Failures tab (getFailureCatalog) — in free play it would be a lamp with no consequence, a
    // Design Criteria Q4 orphan — and cleared when the walkthrough stops (InstructorLayer).
    // COLD WATER INJECTION (owner request, 2026-12-09: "We should add a cold water injection
    // failure with settings for temperature, boration and flow."). A water stream pumped into the
    // COLD LEG at the CHARGING connection, at an instructor-set temperature, boron concentration
    // and flow — the one failure that stands for three sourced events at once (Ginna UFSAR ch15,
    // ML20339A101): the CVCS-malfunction BORON DILUTION (§15.4.4, the SRP 15.4.6 event: "feeding
    // unborated, primary grade water into the reactor coolant system"), the CVCS malfunction that
    // INCREASES INVENTORY (§15.5: "the charging pumps are capable of increasing RCS inventory"),
    // and, at a high boron setting, an inadvertent BORATION. PURE ADDITION: letdown is untouched,
    // and the plant's own pressurizer level control answers it (pwr2_engine, cold-water block).
    // `params_meta` is the three-setting form of `severity_meta` (control_kernel injectFailure
    // clamps to it; ui/app.js draws one slider per row). The flow and boron ceilings are
    // RE-DERIVED from pwr2_cvcs by the PWR2 shell's getProtectionConfig, so these two numbers are
    // the shipped values for reading, not the authority. NEW PHYSICS ENGINE ONLY (`pwr2_only`).
    // CONDENSER AIR LEAK (#530) — the SLOW loss of vacuum, beside loss_of_condenser_vacuum's fast one
    // (the circulating-water pumps stopping). The cause is sourced (Ginna UFSAR ch15 §15.2.4,
    // ML20339A101: "excessive air leakage through turbine gland packing"); the pace is NOT — the
    // air blanket's law and both its numbers are fitted (pwr2_condenser COND.air_*,
    // DESIGN_COMPANION §8.50). Severity = the leak as a fraction of the largest one the slider
    // offers, self-referential on purpose (no scfm: the corpus gives no in-leakage rate to quote).
    // Clearing it seals the leak and the air ejectors draw the vacuum back. NEW PHYSICS ENGINE ONLY.
    condenser_air_leak:          { type: 'physics_parameter', category: 'power', effect: 'air_leak', pwr2_only: true,
                                   severity_meta: { label: 'Air Leak Size', unit: '% of largest', min: 0, max: 100, default: 100 },
                                   display: 'Condenser Air Leak' },
    cold_water_injection:        { type: 'physics_parameter', category: 'coolant', effect: 'cold_water_injection', pwr2_only: true,
                                   params_meta: [
                                     { key: 'temp_f',    label: 'Water Temperature', unit: '°F',  min: 40, max: 212,  step: 1,   default: 40 },
                                     { key: 'boron_ppm', label: 'Boron',             unit: 'ppm', min: 0,  max: 2500, step: 10,  default: 0 },
                                     { key: 'flow_gpm',  label: 'Flow',              unit: 'gpm', min: 0,  max: 26.3, step: 0.1, default: 17.5 } ],
                                   display: 'Cold Water Injection' },
    condensate_polisher_trip:    { type: 'indicator_only', category: 'power', pwr2_only: true, scripted_only: true, display: 'Condensate Polisher Failure' },
    stuck_open_spray:            { type: 'command_override', category: 'coolant', intercepts: ['set_spray'], override_value: true, display: 'Pressurizer Spray Stuck Open' },
    failed_pzr_heaters:          { type: 'command_override', category: 'coolant', intercepts: ['set_heater'], override_value: 0.0, display: 'Pressurizer Heaters Failed' },
    // STUCK ON (#576): a share of the heaters stays energized whatever the switch or the pressure controller
    // asks. Ginna TS Bases B 3.4.12 (ML20339A221): "Inadvertent actuation of pressurizer heaters". What still
    // takes their power, and why, is at pwr2_pressurizer's stuck-on block. NEW PHYSICS ENGINE ONLY.
    stuck_pzr_heaters:           { type: 'physics_parameter', category: 'coolant', effect: 'stuck_pzr_heaters', severity_scales: 'heater_share' /* a load shows the slider where it was */, pwr2_only: true,
                                   severity_meta: { label: 'Heaters That Stick On', unit: '% of all heaters', min: 0, max: 100, default: 100 },
                                   display: 'Pressurizer Heaters Stuck On' },
    sg_overfeed:                 { type: 'command_override', category: 'power', intercepts: ['set_feedwater_flow', 'set_feed_pump_speed'], override_value: 120, display: 'SG Overfeed / Overcooling' },   // 120 % pump speed (was 1.2 — a pct-units slip)
    // #408 wave 1: the slider spans the full design-basis break in PLAIN LANGUAGE
    // *(OWNER RULING, 2026-08-06: "Yes. But can we name it something a non nuc engineer
    // will understand? Maybe something like % of full primary loop shear or something
    // like that.")* — 100 % = the complete shear of the primary loop pipe (the DEG).
    // leak_scale 0.04 is the #408 anchor: sev 1.0 empties the vessel in ~28 s against
    // the sourced 25-38 s blowdown (WCAP-16009 §12-4-3 / Ginna T15.6-15).
    //
    // ⚠ THE UNIT SAID "% OF A FULL PIPE SHEAR" AND THE PLANT THE SITE RUNS DELIVERS 0.75 % OF ONE
    // (#580 stage 1, relabelled 2026-08-29) *(OWNER RULING, 2026-08-28: "go with as recommended
    // for all")*. The wording above is true of the RETIRED engine's fitted leak_scale and of
    // nothing else: PWR2 re-homes this row to an AREA (pwr2_shell REHOMED.primary_leak,
    // severity 1.0 = 0.002 m2 = 20 cm2), and 20 cm2 measures against this plant's own cold leg
    // — 0.13336 m2 of flow area, 16.22 in bore, so a double-ended guillotine is 0.26671 m2
    // (2,667 cm2) — at 0.75 %. PWR2's own code calls 20 cm2 "the small break class".
    //
    // ⚠⚠ AND `max` IS NOT A DISPLAY SCALE. It reads like one — ui/app.js renders the slider's
    // raw 0-100 through min/max purely as text — but pwr_engine.js:1623 computes the RETIRED
    // plant's leak as `severity * (meta.max / 100) * leak_scale`, so `max` is a PHYSICS
    // MULTIPLIER on that engine and run_e2e_controls reconstructs the same law. Rescaling the
    // range to state an area in the number would have cut pwr1's design-basis LOCA by 16x
    // across behavior_pwr, meltdown_pwr, run_m4, run_m5 and run_meltdown_stack, silently and
    // in the right direction to look like a tuning result. So the AREA goes in the unit STRING
    // and the range does not move.
    //
    // STAGE 2, THE RESCALE, WAS PUT TO THE OWNER AND DECLINED — THE RANGE STAYS AT 20 cm2
    // *(OWNER RULING, 2026-08-29: "A" — selected from three options I costed, A being "leave the
    // range at 20 cm2, now honestly labelled")*. It supersedes the rescale half of the
    // 2026-08-28 ruling, which asked for 100 % to be a real double-ended shear against the
    // sourced 25-38 s blowdown, because that target is not buildable and the reason is MEASURED:
    // swept cold-leg break areas latch `beyond_model` before the blowdown completes above
    // ~46 cm2 (46 cm2 rides 900 s clean, 47 cm2 latches at 60.7 s), and the 2,667 cm2 shear
    // latches on step ONE with a 2.019 MPa root jump against pwr2_core's P_JUMP_MAX of 2.0.
    //
    // THE WALL IS THE PRESSURE SOLVE'S COMPLIANCE-COLLAPSE GUARD, NOT THIS SLIDER, and raising
    // it was offered as its own piece of work and NOT taken. So do not "fix" this range: a top
    // of 2,667 cm2 would be a button that freezes the plant on its first step, and anything
    // between 47 cm2 and there latches mid-blowdown. If a design-basis LOCA is ever wanted, the
    // work starts in pwr2_core, not here. Full measurements: PWR2_VALIDATION.md §119.
    large_loca:                  { type: 'physics_parameter', category: 'coolant', effect: 'primary_leak', severity_scales: 'leak_rate', leak_scale: 0.04,
                                   severity_meta: { label: 'Break Size', unit: '% (100 % = a 3.1 in² / 20 cm² hole)', min: 0, max: 100, default: 40 }, display: 'Small-break LOCA (cold leg)' },  /* #818: the name follows the RULED size (#580, 100 % = 20 cm2 / 3.1 in2, a small break); id `large_loca` kept for saves, campaigns and scenarios */
    continuous_rod_withdrawal:   { type: 'physics_parameter', category: 'reactivity', effect: 'rod_withdrawal_runaway', severity_scales: 'withdraw_rate',
                                   severity_meta: { label: 'Withdrawal Rate', unit: 'steps/s', min: 0, max: 24, default: 12 }, display: 'Continuous Rod Withdrawal' },
    stuck_rod_on_scram:          { type: 'physics_parameter', category: 'reactivity', effect: 'stuck_control_rod', severity_scales: 'worth_fraction_held',
                                   severity_meta: { label: 'Rod Worth Held', unit: '% of total', min: 0, max: 40, default: 20 }, display: 'Control Rod Stuck on Scram' },
    // Two steam-line breaks, distinguished by LOCATION relative to the MSIV (#199,
    // 2026-07-25). The plain id is the TURBINE-HALL break, downstream of the valve:
    // shutting the MSIV puts steel between the generator and the break and the
    // blowdown ends. The `_upstream` variant is inside containment, between SG and
    // valve, where no isolation this plant owns can reach it — the honest
    // single-loop answer to "isolate the faulted SG", which a one-generator plant
    // cannot do. Before the split the break ignored the MSIV entirely, so the
    // manual's "MSIV Close if it terminates break (as modeled)" hedge was a no-op.
    steam_line_break:            { type: 'physics_parameter', category: 'power', effect: 'secondary_depressurize', severity_scales: 'break_size',
                                   severity_meta: { label: 'Break Size', unit: '%', min: 0, max: 100, default: 30 }, display: 'Main Steam Line Break (Downstream — MSIV Isolable)' },
    steam_line_break_upstream:   { type: 'physics_parameter', category: 'power', effect: 'secondary_depressurize_upstream', severity_scales: 'break_size',
                                   severity_meta: { label: 'Break Size', unit: '%', min: 0, max: 100, default: 30 }, display: 'Main Steam Line Break (Upstream of MSIV — Not Isolable)' },
    tavg_sensor_failure:         { type: 'instrument', category: 'instrument', instrument_id: 'tavg', mode: 'drift', display: 'Tavg Sensor Drifting' },
    pzr_level_sensor_stuck:      { type: 'instrument', category: 'instrument', instrument_id: 'pzr_level', mode: 'stuck', display: 'Pressurizer Level Sensor Stuck' },
    // CA-4: fails LOW (reads 20 %) — auto make-up floods the plant chasing it, and
    // the single-channel PI-8 trip reads the same lie (the deception teaching point).
    pzr_level_sensor_low:        { type: 'instrument', category: 'instrument', instrument_id: 'pzr_level', mode: 'stuck', stuck_value: 20.0, display: 'Pressurizer Level Sensor Failed Low' },
  };

  /* WHAT EACH FAILURE DOES, IN ONE LINE (#818). The Inject Failure tab listed names only, and
   * several names are codes to a newcomer. `blurb` is the Learning-register line under the name
   * (about 15 words, no unexplained abbreviations). `armed_text` / `fired_text` exist only for
   * the failures that wait for a plant event before they act — the engine reports which state
   * each is in (PWR2Engine.getFailureArming), and the tab shows the matching line, so a
   * failure injected at full power that has not acted yet no longer looks like a dead button.
   * Each line describes the SHIPPED plant (PWR2), measured 2026-10-01 from hot full power. */
  var PWR_FAILURE_COPY = {
    continuous_rod_withdrawal: { blurb: 'The control rods pull out on their own and keep going. Slider sets the speed.',
      armed_text: 'Armed — pulls the control rods out whenever they can move and are not already fully out.',
      fired_text: 'Fired — the control rods are pulling out on their own.' },
    failure_to_scram: { blurb: 'The reactor trip signal comes in, but the control rods do not drop.',
      armed_text: 'Armed — keeps the rods out the next time the reactor trips.',
      fired_text: 'Fired — the reactor tripped and the rods did not drop.' },
    large_loca: { blurb: 'A reactor coolant pipe breaks and coolant pours into containment. Slider sets hole size.' },
    sgtr: { blurb: 'A steam generator tube breaks; reactor coolant leaks into the steam side.' },
    rcp_seal_leak: { blurb: 'The reactor coolant pump seal leaks a small, steady flow into containment.' },
    stuck_porv_open: { blurb: 'The pressurizer relief valve sticks open the next time it opens.',
      armed_text: 'Armed — sticks open the next time pressure lifts the valve.',
      fired_text: 'Fired — the relief valve has lifted and is stuck open.' },
    steam_line_break: { blurb: 'A main steam line breaks outside containment, past the steam line valve. Shutting the valve stops it.' },
    steam_line_break_upstream: { blurb: 'A main steam line breaks inside containment, before the valve. The steam generator blows down into containment.' },
    cold_water_injection: { blurb: 'Extra water is pumped into the reactor coolant. Set its temperature, boron and flow; unborated water adds reactivity.' },
    rcp_trip: { blurb: 'The reactor coolant pump stops, and flow through the core coasts down.' },
    stuck_open_spray: { blurb: 'The pressurizer spray valve sticks fully open, pulling pressure down.' },
    failed_pzr_heaters: { blurb: 'The pressurizer heaters stop working, so they cannot add heat to hold pressure.' },
    stuck_pzr_heaters: { blurb: 'The pressurizer heaters stay on after you switch them off and push the pressure up. The slider sets what share of them sticks.' },
    loss_of_feedwater: { blurb: 'The main feedwater pumps stop; the steam generator gets no more feed.' },
    sg_overfeed: { blurb: 'Main feedwater runs far too high, overfilling the steam generator.' },
    turbine_trip: { blurb: 'The turbine trips offline. From full power, high pressure trips the reactor seconds later.' },
    loss_of_condenser_vacuum: { blurb: 'Both circulating-water pumps stop: the turbine trips at once and the steam dumps are blocked (C-9).' },
    condenser_air_leak: { blurb: 'Air leaks into the condenser faster than the ejectors remove it; vacuum falls slowly. Slider sets leak size.' },
    loss_of_offsite_power: { blurb: 'The grid is lost: the main pumps stop and diesel generators power the safety equipment.' },
    station_blackout: { blurb: 'All AC power is lost — the grid and the diesel generators both.' },
    degraded_hpi: { blurb: 'High-pressure injection delivers only part of its flow. Slider sets how much is lost.',
      armed_text: 'Armed — takes effect the next time high-pressure injection starts.',
      fired_text: 'Fired — high-pressure injection is running at reduced flow.' },
    afw_failure: { blurb: 'Auxiliary feedwater cannot deliver any flow when it is needed.',
      armed_text: 'Armed — takes effect the next time auxiliary feedwater starts.',
      fired_text: 'Fired — the auxiliary feedwater pumps are running, but no flow gets through.' },
    porv_indicator_stuck_closed: { blurb: 'The relief valve position light reads CLOSED, whatever the valve is really doing.' },
    tavg_sensor_failure: { blurb: 'The average coolant temperature reading slowly drifts away from the real value.' },
    pzr_level_sensor_stuck: { blurb: 'The pressurizer level reading freezes where it is.' },
    pzr_level_sensor_low: { blurb: 'The pressurizer level reading fails to 20 %, whatever the real level.' },
  };
  Object.keys(PWR_FAILURE_COPY).forEach(function (id) {
    var d = PWR_FAILURES[id], c = PWR_FAILURE_COPY[id];
    if (!d) return;
    for (var k in c) d[k] = c[k];
  });

  // Interlocks (M4 §4b) — condition-latched command blocks, from instruments
  // (HR1). The rod-withdrawal block is the startup-forgiveness guard: when the
  // startup rate runs high the plant stops outward rod motion and refuses more
  // withdrawal until the rate settles — insertion always works. Real PWR rod
  // stops behave exactly this way.
  //
  // Setpoint 2.5 → 1.5 DPM (issue #134, 2026-07-25). At 2.5 the block was a
  // PROMPT-CRITICALITY backstop (~0.55 $) wearing a startup-rate label, and it
  // never fired on the evolution it exists for: a measured startup run to a
  // 19.8 % overshoot and an IR-high trip peaked at SUR 1.82 DPM — no block, no
  // alarm, zero refusals. SUR saturates near 1.4–1.8 DPM across a wide band of
  // positive reactivity (2.5 DPM ⇒ a ~10 s period ⇒ ρ ≈ +400 pcm), so the old
  // number sat above anything a startup reaches. 1.5 DPM / clear 0.8 makes it a
  // genuine rate control matching the ≤1 DPM the startup checklist already
  // teaches; the by-the-book ascent peaks at 0.92 DPM, so the block is real
  // margin, not a nuisance. [tune]
  //
  // SOURCED (#220 claim 7): the ≤1 DPM half is prototypical and procedurally binding —
  // *"Do not exceed a stable startup rate of 1 DPM."* (Duke McGuire OP/1/A/6100/05
  // Limits & Precautions 2.1, ML20077E732), echoed at Turkey Point (*"establish a steady
  // state SUR of 1.0 dpm or less"*, NRC Special Inspection ML20344A126). Our `sur_high`
  // alarm sits exactly there. But the WITHDRAWAL BLOCK below is OURS — a DECLARED
  // DEPARTURE (§8.18). Real plants have no automatic SUR trip or rate-based rod stop;
  // the administrative limit is enforced by the operator and the automatic backstop is a
  // flux level, not a rate. Turkey Point 2020 is the worked case: the crew went to 3.0
  // DPM indicated against the 1.0 limit and the plant tripped on SOURCE-RANGE HIGH FLUX
  // at 1e5 cps — which this plant also has. The block is a teaching aid that makes the
  // administrative limit enforceable by a single operator with no shift behind them.
  // Sustained setpoint drives held by a condition (#318). EMPTY unless the OTΔT/OPΔT trips
  // are enabled — the runback is half of their C-3/C-4 interlock and has nothing to hold
  // without them. Populated beside the rod stops below, where the source is quoted.
  var PWR_RUNBACKS = [];

  var PWR_INTERLOCKS = [
    { instrument: 'startup_rate', direction: 'high', setpoint: 1.5, clears_below: 0.8,
      blocks: ['rod_start', 'rod_nudge'], withdrawal_only: true,
      on_engage: { action: 'rod_stop_all' },
      message_learning: 'Rod withdrawal blocked — the reactor is already speeding up too fast (startup rate high). Let the rate settle below 0.8 DPM, then continue. You can always insert.',
      message_industry: 'ROD WITHDRAWAL BLOCK: SUR ≥ 1.5 DPM. Withdrawal inhibited until SUR < 0.8 DPM. Insertion available.' },
    // P-6 pair on the source-range detector switch (blocks_when picks the
    // guarded form of set_sr_detector). SOURCE + the PWR2 dark-wire measurement: see the
    // actuation row above, which carries the same setpoint and the same #642 note.
    // (a) can't DE-energize the SR until the IR is on scale — you'd go blind.
    { instrument: 'intermediate_range', direction: 'low', setpoint: P6_AMPS,
      blocks: ['set_sr_detector'], blocks_when: { field: 'on', equals: false },
      message_learning: 'Source-range detector stays on — the intermediate range is not reading yet (below P-6). Switching it off now would leave you blind at low power.',
      message_industry: 'SR DE-ENERGIZE BLOCKED: IR < ' + P6_TXT + ' A (P-6 not satisfied).' },
    // (b) can't RE-energize the SR at high flux — it would damage the counter.
    { instrument: 'intermediate_range', direction: 'high', setpoint: 1.0e-6, clears_below: P6_AMPS,
      blocks: ['set_sr_detector'], blocks_when: { field: 'on', equals: true },
      message_learning: 'Source-range detector stays off — the flux is far above its range (past P-6); energizing the counter here would burn it out.',
      message_industry: 'SR ENERGIZE BLOCKED: IR ≥ 1e-6 A — flux above SR detector limits.' },
    // SHUTDOWN COOLING AND LOW-HEAD INJECTION ARE THE SAME PUMPS (#458, 2026-08-12).
    // Blocks the ALIGN only (`blocks_when active:true`); ISOLATE is always available, the
    // same asymmetry as the engine's block-open permissive.
    //
    // THIS IS NOT A PLANT INTERLOCK AND MUST NEVER BE WRITTEN AS ONE. No document in any
    // lane's corpus gives 8701/8702 an SI-actuated inhibit — `find_source.js` finds the
    // pressure permissive and the autoclosure and nothing else — and inventing a third
    // would repeat #453's exact error of reading an operator/lineup fact as an automatic
    // function. What it IS: this trainer carries ONE `rhr_active` flag for what a real
    // plant runs as two mutually exclusive alignments of one set of pumps, so the refusal
    // is the model declining to be in both at once. Declared as a departure in
    // `Manuals/12` §12.20; the message says "lineup", never "interlock".
    //
    // SOURCED, on the lineups themselves (all three verified this tree, 34 docs / 3 lanes):
    //   WTSM 5.1 §5.1.2 (ML11223A219): "The RHR pump suction line from the reactor coolant
    //   system is normally isolated by two series motor-operated valves (8701&8702)";
    //   §5.1.2 again: "The residual heat removal system is normally aligned to perform its
    //   safety function. Therefore, no valves are required to change position."
    //   WTSM 5.1 §5.1.4.1: "The normal plant cooldown function of the residual heat removal
    //   system is INDEPENDENT of any engineered safety features function."
    //   WTSM 5.2 §5.2.4.5 (ML11223A220): "Upon receipt of a safety injection actuation
    //   signal, the RHR pumps start and recirculate water through the UNCOOLED RHR heat
    //   exchangers … the cold-leg recirculation lineup is completed by opening the component
    //   cooling water supplies to the RHR heat exchangers" — i.e. the heat exchangers do not
    //   remove heat in the injection lineup at all, and the CCW that makes them work is
    //   opened BY HAND at the sump swap-over, on RWST depletion.
    //   Ginna TS Bases B 3.5.3: the two are not merely separate but INTERFERING — "after the
    //   initiation of RHR shutdown cooling, there is a temperature range during which, if a
    //   shutdown loss-of-coolant-accident (LOCA) occurred, the RHR subsystem may not be fully
    //   capable of delivering water from the RWST to the reactor core."
    //
    // WHAT IT COSTS THE PLAYER TO NOT HAVE IT, measured full stack before the change
    // (#458 comment): aligning RHR into a `large_loca` removed 4.28 units of heat against
    // 0.49 units of decay heat — 8.8x — from heat exchangers WTSM says are uncooled, at a
    // primary void fraction of 0.788, i.e. a centrifugal pump taking suction on 79 % steam.
    // At severity 1.0 the block-open permissive is satisfied at t+20 s. It was REACHABLE by
    // following the board: PWR-A33 RHR NOT IN SERVICE comes in at t+191 s of that same run.
    //
    // `hpi_active` IS the SI signal on this plant (a ruling, `pwr_engine.js` step 4b) and is
    // a status instrument, so this reads instruments like every other interlock (HR1).
    // Note the CLEAR path: this is the first interlock in the codebase keyed on a boolean,
    // and `_evalInterlocks` could not release one until this change — see the comment there.
    { instrument: 'hpi_active', direction: 'is_true', setpoint: null,
      blocks: ['set_rhr', 'set_dhr'], blocks_when: { field: 'active', equals: true },
      message_learning: 'Shutdown cooling cannot be placed in service while safety injection is running — the RHR pumps are the low-head injection pumps, and they are lined up to the refueling water tank, not to the hot leg. Secure injection first, then align RHR.',
      message_industry: 'RHR ALIGN BLOCKED: RHR pumps in ECCS injection lineup (SI actuated). Hot-leg suction unavailable until injection is secured.' },
  ];

  // Automation channels (M4b automation) — operator-selectable controllers the
  // control layer runs at physics rate. Kinds: mode (passthrough to an
  // engine-internal auto), pid, rods, bang. Callbacks receive a snapshot-shaped
  // ctx { instruments, control_state, true_state, rps_state, metadata }; all
  // read INSTRUMENTS (HR1). Groups are display sections in the Automate tab.
  function clip(x, lo, hi) { return x < lo ? lo : (x > hi ? hi : x); }

  // Sliding Tavg program (SS-2, catalog §8.1). The rod controller's reference
  // temperature Tref is a LINEAR function of turbine load (steam flow), NOT a value
  // captured at engage: no-load Tref = Tsat(steam-dump setpoint) ≈ 286 °C (the Ginna
  // anchor since #419 wave 3; this comment read "≈ 292" through two anchor moves — the
  // stale-comment find of the stage-1 table), full-power Tref = the full-power coolant
  // equilibrium ≈ 304-305 °C. Endpoints derive from the
  // SAME config the engine's _buildState program uses, so channel and engine agree.
  // rods_tavg tracks this each step (control_kernel _trackChannel program hook), which
  // is what gives load-follow its real authority: as load falls, Tref falls and the
  // rods walk Tavg down the program (the old capture-and-hold froze Tavg flat — P4).
  function _tsat(P) { return 179.47 * Math.pow(Math.max(P, 1e-6), 0.239); }
  var _thm = RD.PWR_CONFIG ? RD.PWR_CONFIG.thermal : {};
  var TAVG_NOLOAD = _tsat((_sg && _sg.steam_dump_setpoint) || 7.03);
  var TAVG_FULLPOWER = _tsat((_sg && _sg.steam_p_rated) || 5.65)
    + (_thm.heat_gen_coeff * (1 + (_thm.pump_heat_frac || 0))) / _thm.h_sg;
  function trefProgram(loadFrac) { return TAVG_NOLOAD + (TAVG_FULLPOWER - TAVG_NOLOAD) * clip(loadFrac, 0, 1); }

  // Washout time constant for the rod channel's power-mismatch RATE comparator (#306).
  // TUNED, not sourced — WTSM 8.1.4.2 describes the circuit but publishes no time constant.
  //
  // SWEPT, 0.5 → 300 s, on the four load transients plus a 2 h soak (full table in
  // Diagnostic/TUNING_LOG.md 2026-08-02b). The usable band is 3–8 s and it is bounded at BOTH
  // ends, which is why this is not "as small as possible":
  //   - too LONG and the standing mismatch comes back — the 5 %/min ramp degrades steadily,
  //     6.25 °F at 45 s and 8.16 °F at 300 s against 12.55 °F for the old proportional term.
  //   - too SHORT and it differentiates instrument noise. At 1 s the bank travels **761 fine
  //     steps an hour** at a settled 75 % load (against 17 here) and the 50 % step gets WORSE
  //     than the term it replaced, 13.06 °F vs 10.59 °F. That is the cliff, and 5 s sits 5×
  //     above it.
  // At 5 s the 5 %/min ramp holds **4.77 °F**, inside the WTSM 8.1.1 ±5 °F duty, which the
  // proportional form missed by 2.5×. [tune]
  var TRIM_TAU_S = 5;
  // Rod-control gain schedule (#394). The reference is the full-power operating position:
  // at 92 % withdrawn the loop is the one every scenario was tuned against, so the schedule
  // is normalised to 1.0 there and the at-power plant is unchanged by construction.
  var _rods = RD.PWR_CONFIG ? RD.PWR_CONFIG.rods : {};
  var GAIN_REF_POS = (_rods.control_op_position_pct != null ? _rods.control_op_position_pct : 92) / 100;
  // Floor is a GUARD, not a tuning: the raw ratio bottoms at 0.166 mid-bank, so 0.15 never
  // binds on this curve. It exists so a future rod_worth_curve_flatten cannot hand the
  // controller an arbitrarily small gain without someone changing this line on purpose.
  var GAIN_SCALE_MIN = 0.15;
  var GAIN_SCALE_MAX = 1.0;    // never BOOST past the reference: see the def's comment
  function trefFromLoad(s) { return trefProgram(clip(s.instruments.steam_flow, 0, 1)); }

  // ---- Post-trip feedwater handoff + heat-sink protections (feel-plan P4) ----
  // P-4 analog (CC-3): with the reactor TRIPPED and Tavg down at the no-load
  // anchor, main feedwater isolates (cold 40 °C feed pumped against decay heat
  // overcools every post-trip) and AFW starts — the MFW→AFW handoff, a core TMI
  // teaching point. Latched (no reset_action): the operator restores feed.
  // PI-4: AFW also auto-starts on loss of main feed AT POWER (fw_flow collapsing
  // above P-9 means both MFW trains are gone) — heat-sink protection ahead of
  // the lo-lo level trip, so AFW is already coming in as the SG draws down.
  // PI-5: feedwater isolation on safety injection (an SI casualty is never one
  // where continued main feed is right); rides the 'hpi' ESF arm so the cold
  // P-11 lineup (SI disarmed) cannot spuriously isolate feed.
  var SI_MPA = 12.4;    // SI actuation pressure (raised 11.03 → 12.4, owner ruling, TMI-clock-gated) — shared by the ESF, PI-3 trip, and PI-5 FWI
  PWR_ACTUATIONS.push(
    { instrument: 'tavg', direction: 'low', setpoint: TAVG_NOLOAD + 3, condition: 'rps_scrammed',
      action: 'isolate_feedwater', params: { active: true }, seal_in: FWI_SEAL_IN },
    { instrument: 'tavg', direction: 'low', setpoint: TAVG_NOLOAD + 3, condition: 'rps_scrammed',
      action: 'set_afw', active: true, arm: 'afw' },
    { instrument: 'fw_flow', direction: 'low', setpoint: 0.10, condition: 'above_p9',
      action: 'set_afw', active: true, arm: 'afw' },
    { instrument: 'primary_pressure', direction: 'low', setpoint: SI_MPA,
      action: 'isolate_feedwater', params: { active: true }, arm: 'hpi', seal_in: FWI_SEAL_IN }
  );

  // ---------------------------------------------------------------- MSLI (#370)
  // AUTOMATIC MAIN STEAM LINE ISOLATION. The real function (WTSM §12.3.5.1,
  // ML11223A310): *"The main steam lines are isolated by (1) a high-high
  // containment pressure signal or (2) high steam flow coincident with low-low
  // Tavg or low steam pressure… this action should isolate the break from the
  // steam generators and end its effects on the plant."* — and, pointedly,
  // *"manually blocking the high steam flow SI actuation does NOT block the high
  // steam flow steam line isolation."* Until #370 this plant had none of it: the
  // MSIV was an operator control only, and an unattended downstream break ran to
  // completion (audit #297 F1 — secondary to the 0.1 MPa floor in six minutes).
  //
  // WHAT IS BUILT, AND WHAT DELIBERATELY IS NOT — both decided by measurement:
  //
  //  (1) HIGH-HIGH CONTAINMENT PRESSURE — BUILT at #386 stage 2 (this comment
  //      said "no containment model at all" from #370 until then, which was true
  //      when written and false after stage 1 landed — the premise-rot case
  //      CLAUDE.md names). The leg is the `containment_pressure` hi-hi row in the
  //      containment push block below, sharing MSLI_SEAL_IN with the pair here.
  //
  //  (2b) LO-LO TAVG is NOT built, and this one had to be MEASURED to know.
  //      The flow and temperature terms are ANTI-CORRELATED here: break flow
  //      scales with the pressure it is destroying, so by the time Tavg falls the
  //      flow has already decayed. Measured with the pressure leg disabled, the
  //      Tavg leg NEVER fires — not even on a 100 % break that reaches 168.7 °C,
  //      because at every instant flow exceeds its setpoint Tavg is still ≥ 302.
  //      A row that cannot arm is worse than an absent one: it reads as protection
  //      on the board and in this file while doing nothing. Declared, not shipped.
  //
  //  (2c) LOW STEAM PRESSURE is the coincidence partner that works, and the pair
  //      separates cleanly — measured across every normal evolution and both
  //      break locations (see the write-up): steady power, 50 % and full load
  //      rejection, turbine trip, MSIV closure, loss of condenser, loss of
  //      feedwater, a full operator cooldown to 1.36 MPa and an SGTR all peak at
  //      **1.02** indicated flow against a 1.25 setpoint, and the 15 %/30 % breaks
  //      that OTΔT's runback baselines are measured on peak 1.077/1.149 — so they
  //      still ride out, which is what makes them a runback case rather than an
  //      isolation case. An 80 % break reaches 1.366 and a full-area one 1.443,
  //      and both isolate ~1–2 s after the break opens.
  //
  // SETPOINTS ARE TUNED TO THIS PLANT, and say so. The real values are 600 psig
  // low steam pressure and a high-steam-flow setpoint that *"varies with turbine
  // load (impulse pressure)"* (Table 12.3-1). We build a FIXED flow setpoint —
  // there is no impulse-pressure signal here — which is a declared departure: it
  // under-protects at low load, where a break large in relative terms need not
  // reach 1.25 of RATED flow. 5.20 MPa is high for a "low steam pressure" trip
  // (normal is 5.65) because it is the CONFIRMING term, not the primary one: it
  // has to be crossed while the flow spike is still up, and every normal
  // evolution that takes pressure below it — the cooldown, the SGTR — holds flow
  // at or under 1.00, so the coincidence is what protects them, exactly as in the
  // real design. [tune]
  //
  // NO `arm`. An ESF system auto-disarms when the operator issues any command in
  // its list (_esfManualScan), so an 'msiv' system listing open_msiv would let an
  // operator silently take this isolation to MANUAL — precisely what the source
  // forbids. The FWI rows above carry no arm for the same reason.
  // THE SEAL-IN HAS TO LATCH, and finding out why is the measurement worth keeping:
  // this protection EXTINGUISHES ITS OWN SIGNAL. Shutting the MSIV stops the steam
  // flow that shut it, so a live-signal seal-in (the FWI kind) releases in the very
  // instant it engages. Measured on the first cut: the isolation fired at 31.2 s and
  // the operator reopened 1 s later with the command ACCEPTED, and because the plant
  // had already tripped, the re-opened break sat at 0.734 indicated flow — under the
  // setpoint — so it never re-isolated. The protection was defeatable the moment it
  // worked. `latched` blocks on the actuation's fired latch instead.
  //
  // WHICH SIGNAL IS THE ROW'S OWN decides where the release comes from, so the pair
  // is written pressure-primary / flow-confirming (the same coincidence either way).
  // `reset_below` then reads STEAM PRESSURE RECOVERING: once the bottled generator
  // has climbed back to 7.0 MPa it is demonstrably isolated and intact, which is a
  // physical release condition rather than a magic reset button. Reopening before
  // then is refused; after it, reopening is the operator's deliberate call on a
  // plant that has visibly recovered.
  var MSLI_SEAL_IN = {
    latched: true,
    // This protection is a PAIR OF ACTIONS, not one action with a param, so the
    // kernel is told which verb is the undo — the same shape an interlock's
    // `blocks` list already uses.
    undoes: ['open_msiv'],
    message_learning: 'The steam lines were isolated automatically on a steam line break. The valve stays shut until the generator has re-pressurized.',
    message_industry: 'MSIV OPEN BLOCKED — steam line isolation sealed in',
  };
  PWR_ACTUATIONS.push(
    // Setpoint 4.14 MPa = the SOURCED 600 psig, was 5.20 (#408 wave 1). WTSM 12.3
    // §12.3.5.1 / Table 12.3-1: isolation on "high steam flow coincident with
    // low-low Tavg or low steam pressure", low steam pressure "600 psig". The
    // 5.20 sat 8 % under rated (5.65) — inside the ordinary maneuvering band —
    // and a dump-OPEN equipment test on the real-flow plant crossed both signals
    // and SEALED IN a steam-line isolation during board_check's button sweep.
    // A protection that fires on an equipment test is reading a maneuver, not a
    // break; at the sourced 600 psig the test dips to ~5.0 and clears it by
    // 125 psi while a genuine SLB still collapses far past it.
    // The pressure leg is RATE-COMPENSATED (#433): WTSM Table 12.3-1 writes the
    // 600 psig setpoint as "(Rate sensitive)" (ML11223A310:647), and the anchor
    // plant's own SLB analysis models its low-steam-pressure channel with
    // "lead/lag=12/2" (Ginna UFSAR ch15, ML20339A101, Table 15.0-6, 15.1.5).
    // Those are the constants below. On a full-area break falling at
    // ~-0.065 MPa/s the compensated signal crosses 4.14 within seconds of the
    // break while the flow leg still reads ~1.5; without compensation the raw
    // crossing arrives ~103 s after the break — 43 s after the 60 s flow latch
    // has expired — and the isolation NEVER fires (#433, measured full-stack:
    // 825 → 212 psi, MSIV open the whole way). A dump/maneuver still cannot
    // fire it: its dip is slow (little rate advance) and bottoms ~5.0 MPa.
    // The flow leg keeps `held_within_s: 60` (#408): the real channel is a
    // LATCHED bistable, and the latch buys margin for slower breaks whose
    // compensated crossing lands after the flow spike has collapsed.
    { instrument: 'steam_pressure', direction: 'low', setpoint: 4.14,
      lead_lag: { lead_s: 20, lag_s: 2 },
      condition: { instrument: 'sg_steam_flow', direction: 'high', setpoint: 1.25, held_within_s: 60 },
      action: 'close_msiv', reset_below: 7.0, seal_in: MSLI_SEAL_IN }
  );
  // ================= Containment ESF (#386 stage 2) — AUTO-ONLY build =================
  // Owner ruling on the issue (2026-08-08): automated, controls not revealed to the
  // player yet — no board card; these rows plus the annunciators ARE the system's
  // whole surface. Setpoints SOURCED (ML11223A310, WTSM 12.3): SI backup 3.5 psig
  // ("cannot be blocked by the operator"), spray + steam-line isolation hi-hi 30 psig.
  // Gauge → abs on this plant's ambient: 0.1254 / 0.3081 MPa. Mirrors of the same
  // numbers live in cfg.containment (si_hi_pressure_mpa / spray_hihi_pressure_mpa)
  // for the engine-side consumers; both cite the same source lines.
  var CTMT_SI_MPA = 0.1254, CTMT_HIHI_MPA = 0.3081;
  // Spray extinguishes its own signal (the MSLI lesson above): a live-signal seal-in
  // would release the instant the spray works, so it LATCHES on the fired row.
  // Same-verb undo — the OFF command carries the reversed param, so the kernel's
  // params scan catches it (the rows use `params: {active:true}`, never the bare
  // key: `_sealInBlocking` iterates act.params only — measured trap, see the plan).
  var CTMT_SPRAY_SEAL_IN = {
    latched: true,
    message_learning: 'Containment spray started automatically on high-high building pressure and stays in until pressure falls back below the safety-injection signal.',
    message_industry: 'CTMT SPRAY SECURE BLOCKED — hi-hi actuation sealed in',
  };
  // ⚠ SUPERSEDED IN PART: PWR2 has modelled spray, the fan realign and the steam-line isolation in
  // its own engine since #784, and runs four fan coolers at power since #894 (two until 2026-12-12); the rows
  // below are still the retired engine's path. The #778 paragraph is kept as the record.
  // ⚠ ALL FOUR ROWS BELOW ARE DEAD FOR PWR2, MEASURED (#778) — the array declaration at the
  // top of this file says why, and the statement is the WHOLE array, not this section.
  // Full stack, hot full power, large loss-of-coolant accident: the retired engine crosses
  // the sourced 30 psig hi-hi at 11.52 s and realigns the fans at 3.72 s, closes the MSIV at
  // 12.60 s and starts spray at 12.66 s (peak 51.2 psia / 0.353 MPa = 36.5 psig). PWR2 under
  // the identical casualty crosses hi-hi at 58.64 s and peaks 93.2 psia (0.643 MPa) = 78.5
  // psig — higher, because NONE of these fire: `msiv_open` stays true, `ctmt_spray_active`
  // and `ctmt_fan_active` stay false throughout. PWR2 declares spray, fan coolers and
  // recombiners static 0 (#672); whether it should MODEL them is an open scope question for
  // the owner, not a wiring defect to fix here.
  PWR_ACTUATIONS.push(
    // (a) SI backup on high containment pressure. NO `arm` — in this kernel that IS
    // "cannot be blocked by the operator" (the MSLI/FWI reasoning above): it fires
    // even with the HPI ESF taken to MANUAL, which is also the discriminator against
    // the 12.4 MPa primary-pressure row. NO seal-in on set_hpi — deliberate and
    // load-bearing for TMI-2: securing/restoring SI against a standing containment
    // signal is the flagship's defining decision (the FWI got #341's seal-in;
    // set_hpi never had one). reset_below re-fires if pressure cycles back through.
    { instrument: 'containment_pressure', direction: 'high', setpoint: CTMT_SI_MPA,
      action: 'set_hpi', active: true, reset_below: 0.118 },
    // (b) Containment spray on hi-hi, sealed-in (latched), released — and in this
    // AUTO-ONLY build also SECURED — when the building has fallen back below the
    // SI signal: a physical release condition (declared inference: WTSM documents
    // SI reset only, no spray-reset logic), and with no operator surface the
    // securing has to be automatic or a fired spray runs forever (measured: it
    // held a 1/240 s sink and a climbing sump on a recovered plant). Re-fires if
    // pressure climbs back through hi-hi.
    { instrument: 'containment_pressure', direction: 'high', setpoint: CTMT_HIHI_MPA,
      action: 'set_containment_spray', params: { active: true }, reset_below: CTMT_SI_MPA,
      reset_action: 'set_containment_spray', reset_active: false,
      seal_in: CTMT_SPRAY_SEAL_IN },
    // (c) CRFC safety realign on any SI (Ginna TS B 3.6.6: fans "designed to start
    // automatically if not already running" post-SI). Keys on the `hpi_active`
    // status instrument so all three SI sources and a manual SI all realign them.
    // One-shot, no reset_action — realigned fans stay realigned until an operator
    // restores normal mode, which this build does not surface (auto-only).
    { instrument: 'hpi_active', direction: 'is_true', setpoint: null,
      action: 'set_ctmt_fans', params: { safety: true } },
    // (d) Steam-line isolation on hi-hi containment pressure — the third leg the
    // sourced MSLI pair above was missing (ML11223A310:468: isolation on "(1) a
    // high-high containment pressure signal or (2) high steam flow coincident
    // with…"). Shares MSLI_SEAL_IN: one latch, either signal, same refusal.
    { instrument: 'containment_pressure', direction: 'high', setpoint: CTMT_HIHI_MPA,
      action: 'close_msiv', reset_below: CTMT_SI_MPA, seal_in: MSLI_SEAL_IN }
  );
  // ---- Hydrogen recombiners (#386 stage 3) — the stage-2 spray row's shape, cloned
  // deliberately: no `arm` (nothing to take to MANUAL in an auto-only build, and an
  // armed row's own OFF would disarm before the seal-in evaluates), `params` form
  // (the _sealInBlocking undo scan iterates act.params only), LATCHED seal-in
  // (recombiners extinguish their own signal — a live-signal seal-in releases the
  // moment they work), auto-secure on the reset (no operator surface exists to
  // secure them). The whole auto-start/auto-secure package is a DECLARED INFERENCE:
  // real recombiners are MANUALLY placed in service post-accident (NUREG-0737
  // II.E.4.1, ML051400209) — declared in cfg.containment and Manuals/12 §12.4e.
  // Start setpoint sits BELOW the 4.1 v/o flammability alarm, so H2 HI firing
  // means the recombiners are already running and LOSING.
  var CTMT_RECOMB_SEAL_IN = {
    latched: true,
    message_learning: 'Hydrogen recombiners started automatically on rising containment hydrogen and stay in service until the concentration falls back to the securing point.',
    message_industry: 'H2 RECOMBINER SECURE BLOCKED — auto-start sealed in',
  };
  // ⚠ DEAD FOR PWR2 too (#778) — same reason as every other row in this array; see the
  // declaration at the top of the file. PWR2's recombiners are a static 0 (#672).
  PWR_ACTUATIONS.push(
    { instrument: 'ctmt_h2', direction: 'high',
      setpoint: (RD.PWR_CONFIG.containment && RD.PWR_CONFIG.containment.h2_recomb_on_pct) || 0.5,
      action: 'set_ctmt_recombiners', params: { active: true },
      reset_below: (RD.PWR_CONFIG.containment && RD.PWR_CONFIG.containment.h2_recomb_off_pct) || 0.2,
      reset_action: 'set_ctmt_recombiners', reset_active: false,
      seal_in: CTMT_RECOMB_SEAL_IN }
  );
  // PI-3: reactor trip on safety injection — SI actuating means a real casualty;
  // the reactor does not stay at power through it. Keyed on the same low-pressure
  // signal as the SI ESF; blockable in the cold/shutdown regime via the same P-11
  // permissive as lo_press (auto-blocked at a depressurized init, auto-reinstates
  // above 13.6 MPa on heatup).
  PWR_TRIPS.push(
    { id: 'si_trip', instrument: 'primary_pressure', direction: 'low', setpoint: SI_MPA, action: 'scram',
      blockable: true, block_permissive: { instrument: 'primary_pressure', direction: 'low', setpoint: 13.6 } },
    // PI-8 (feel-plan P4/P5, enabled by the MTC recalibration): high pressurizer
    // level trip — the going-solid backstop (CA-4: a sensed overfill trips before
    // the plant goes water-solid). 97 % clears the ride-out's thermal swell peak
    // (~94 %) so FG-4 keeps its no-scram character; the 75 % alarm warns first.
    // Single-channel honesty: a level sensor failed LOW defeats this trip too —
    // that deception is CA-4's teaching point, pinned in the battery.
    { id: 'pzr_hi_level', instrument: 'pzr_level', direction: 'high', setpoint: 97.0, action: 'scram' }
  );

  var PWR_CHANNELS = [
    { id: 'rods_tavg', kind: 'rods', group: 'Reactor',
      label: 'Rod control → Tavg (AUTO)',
      hint: 'Automatic rod control — the reference temperature Tref is PROGRAMMED on turbine load (a sliding 546.8 °F (286.0 °C) no-load → 580.1 °F (304.5 °C) full-power line), and the rods drive indicated Tavg to it: a Tavg−Tref mismatch (e.g. after a load change) computes the required rod direction and a Westinghouse-style variable speed (bigger error → faster drive), locking up inside a ±1.5 °F (±0.8 °C) deadband. As load changes Tref slides with it, so the rods walk Tavg along the program. Any manual rod motion takes it back to MAN. The shipped lineup is MANUAL — the plant load-follows on temperature feedback alone, and the rods are how YOU put Tavg back on program after a load change.',
      group_id: 'control_rods', offOnScram: true,
      // NO `defaultOn` — FREE PLAY STARTS WITH THE RODS IN MANUAL *(OWNER DIRECTIVE,
      // 2026-08-11: "lets start with rods in manual.")*. This REVERSES the 2026-08-01 ruling
      // ("Let's start the rods in auto. Might as well, everything else starts in auto"), whose
      // stated premise had since expired: the free-play Mode 1 lineup puts generator load in
      // MANUAL (`pwr_engine.js` getStartupLineup), so "everything else" no longer held.
      //
      // The channel is UNCHANGED and still reachable — ROD AUTO on the board, `board_check`-
      // pinned, and Manuals 02/03/04 already treat engaging it as a deliberate optional step.
      // Only the free-play preset moved. Instructed content (noDefaults) never read this.
      //
      // WHY, and it is measured (2026-08-11, `measure_stack`, hot_full_power, 100 -> 80 MWe):
      //   * The plant load-follows WITHOUT the rods. Negative MTC alone takes power 100 ->
      //     81.8 % and parks it, monotone, settled at 3 min 30 s. Rods in AUTO ring the same
      //     step — Tavg 586.8 -> 567.2 °F, power 62 -> 88 % — and are still +-1.5 pts at 10 min.
      //     Manual is the BETTER-behaved plant here, not the harder one.
      //   * Manual rod control is linear and forgiving: -20 fine steps -> -1.8 °F, -60 -> -6.2 °F
      //     (~0.1 °F/step), no overshoot at either size.
      //   * It is the Tier A lesson. Inserting 60 steps moved Tavg -6.2 °F and power 81.9 ->
      //     81.1 %: RODS SET TEMPERATURE, THE TURBINE SETS POWER. In AUTO the rods absorb that
      //     demonstration and the player never sees it.
      // The board already draws the sliding Tref band on Tavg (`pwr_board_wiring.js`), so the
      // off-program park is visible without a new indication, and HI TAVG (594.0 °F) sits 3.6 °F
      // above where it parks — a cue, not a nag.
      //
      // IF YOU EVER RE-ADD `defaultOn` HERE, GATE IT ON THE POWER RANGE. A blanket `true`
      // engages the channel in Mode 5 and during `pwr_heatup`, where Tavg (~60 °C cold) is
      // hundreds of degrees below the no-load Tref the load program asks for, so the channel
      // withdraws rods to close the error and takes the plant critical: `run_procedures_stack`
      // `pwr_heatup` SCRAMMED at step 6 on `source_range high`, and `run_behavior` SS-9 (cold
      // shutdown hands-off) tripped the same way. A real plant does not put rod control in
      // automatic below the power range either. And read the POWER-RANGE INSTRUMENT, not
      // `true_state.power_pct` (HR1) — the first cut read truth and `run_hardrules` failed it,
      // the same defect class as #220, where the P-9 permissive read the plant not the gauge.
      //
      // HR10 VALIDATION, run rather than asserted (2026-08-11). The five probes that moved with
      // this change (TR-1g/h/i/k, TR-18) now state `rodsAuto()` instead of inheriting the
      // preset. To prove that is a BETTER test and not a refit, `defaultOn` was temporarily
      // restored here and the new probe forms re-run against the OLD plant: **71 pass / 1 xfail
      // both ways**, identical to the recorded baseline. They are preset-independent, so the
      // next lineup change moves neither.
      manual_overrides: ['rod_nudge', 'rod_start'],   // operator rod motion on this group → MAN
      pv: function (s) { return s.instruments.tavg; },
      // T-ref := the load program (HR1: reads indicated steam flow). Re-evaluated each
      // step by the kernel's program hook, so it tracks load rather than a captured value.
      program: trefFromLoad,
      sp: { capture: trefFromLoad, min: 285, max: 315, dim: 'temp', unit: '°C', dp: 1, step: 0.5 },
      // Two-term control like a real rod controller: a DOMINANT steam-vs-power
      // mismatch term (power chases the turbine draw — fast, self-stable, the
      // real system's power-mismatch channel) with the Tavg−Tref error as the
      // slow trim. Tavg integrates the mismatch, so a Tavg-dominant loop
      // limit-cycles for minutes; mismatch-dominant glides.
      // The mismatch term is a RATE COMPARATOR (#306, 2026-08-02), which is what the real one
      // is — and WTSM 8.1.4.2 (ML11223A252) states the reason in as many words: *"The rate
      // comparator of the power mismatch circuit monitors the two power inputs and provides an
      // output if, and only if, there is a rate of change of the difference between the inputs.
      // **This rate comparator prevents the power mismatch circuit from responding to steady
      // state calibration differences between nuclear and turbine power.**"*
      //
      // Ours was PROPORTIONAL to the standing mismatch and the measured consequence was not
      // subtle: through a 5 %/min ramp the standing term grew until it CANCELLED the
      // temperature error outright — at t = 360 s the two were −4.64 and +4.41, leaving
      // eEff = −0.04, so the channel commanded ZERO rod steps with Tavg 8.6 °F off program.
      //
      // Implementation is a washout. `trimSlow` follows the standing part of the mismatch with
      // time constant TRIM_TAU_S; the controller sees only what is LEFT, i.e. the part that is
      // changing. A steady mismatch decays to nothing; a changing one passes through. Seeded on
      // the first evaluation — and re-seeded on engage and on restore — which outputs zero that
      // step: engaging mid-transient must not hand the controller a phantom rate signal.
      //
      // GAIN IS UNCHANGED at 1.25, deliberately. A STEP change in mismatch still produces the
      // same initial push it always did, so the step-change response every scenario is tuned
      // around is preserved; only the STANDING component is removed. TRIM_TAU_S is the one new
      // number, and it is TUNED, not sourced — WTSM describes the circuit but gives no time
      // constant. The sweep behind the value is in Diagnostic/TUNING_LOG.md 2026-08-02b.
      trim: function (s, c, dt) {
        var d = s.instruments.steam_flow * 100 - s.instruments.power_range;
        if (c.trimSlow == null) { c.trimSlow = d; return 0; }
        var a = dt / (TRIM_TAU_S + dt);
        c.trimSlow += a * (d - c.trimSlow);
        return 1.25 * (d - c.trimSlow);
      },
      // GAIN SCHEDULED ON DIFFERENTIAL ROD WORTH (#394, 2026-08-09). MEASURED cause of the
      // part-power limit cycle: this plant lumps all 4068 pcm into ONE control bank on the
      // S-curve, so one fine step is worth 4.657 pcm at 74.8 % withdrawn and 0.892 at the
      // rails — a 5.2x range — while `gain` below is a CONSTANT. The loop gain therefore
      // swings 5.2x across the operating band and the equilibrium is locally unstable at
      // the high end, where noise grows into a limit cycle. The incidence curve is monotone
      // in bank position over six measured points (p2p 15.05 / 10.97 / 5.91 / 2.35 / 1.31 /
      // 0.78 pts at 74.8 / 78.1 / 82.1 / 87.8 / 91.7 / 98.0 % withdrawn), and scaling `gain`
      // by the same ratio kills it (10.97 -> 1.42 pts at the 50 % point). A real plant does
      // not need this: four overlapping banks give a far flatter differential worth, so the
      // schedule is compensating a DECLARED simplification, not modelling a real circuit.
      //
      // CLIPPED AT 1.0 — the schedule only ever de-gains. Above the reference the raw ratio
      // rises again (rods are weak near the rail too, 1.495 at 100 %), but boosting gain past
      // the point every scenario was tuned at is a change to at-power behaviour with no
      // defect asking for it. The floor is a [tune] guard against the mid-bank 0.166.
      //
      // AND ONLY WHILE THE PROGRAM IS PARKED. Measured: the schedule costs the sourced
      // TR-1i ramp duty 5.28 -> 5.97..6.52 °F at EVERY floor from 0.75 down to 0.15, while
      // TR-18 needs a floor at or below 0.60 to settle at all — so no single constant does
      // both, exactly the collision that rejected the travel-cancel in 2026-08-06. The two
      // are separable in TIME, not in magnitude: the instability is a STEADY-STATE property
      // (it grows from instrument noise at equilibrium) and the duty is a TRANSIENT one.
      // The separator is measured — d(spEff)/dt is 1.54e-2 °C/s through TR-1i's 5 %/min ramp
      // and 1.07e-4 °C/s through the limit cycle, a 144x gap — so `progStill.rate` at 2e-3
      // sits 7.7x under the ramp and 19x over the cycle, near the geometric mean. Blended
      // linearly rather than switched, so there is no discontinuity in the loop gain.
      //
      // Reads the rod group the kernel already fetched for its limit checks — the same class
      // of read, and a real rod controller does know bank demand position.
      progStill: { rate: 0.002, tau: 20 },   // °C/s, s — both [tune]; the 144x is measured
      gainScale: function (ctx, g, c) {
        if (!g || !g.max_steps || !RD.pwrScruveSlope) return 1;
        var K = (RD.PWR_CONFIG.reactivity || {}).rod_worth_curve_flatten;
        var w = RD.pwrScruveSlope(1 - g.steps / g.max_steps, K);
        if (!(w > 1e-6)) return 1;
        var r = RD.pwrScruveSlope(1 - GAIN_REF_POS, K) / w;
        if (r < GAIN_SCALE_MIN) r = GAIN_SCALE_MIN;
        if (r > GAIN_SCALE_MAX) r = GAIN_SCALE_MAX;
        // stillness 1 = program parked (schedule fully applied), 0 = sliding (shipped gain)
        var still = 1 - Math.abs((c && c.spRate) || 0) / this.progStill.rate;
        if (!(still > 0)) return 1;
        if (still > 1) still = 1;
        return 1 + (r - 1) * still;
      },
      // ±0.8 °C (±1.5 °F) lockup band; speed-ladder thresholds SOURCED at #419 wave 3 and
      // the document is now IN THE CORPUS (#394 evidence pass, 2026-08-09 — WTSM 8.1
      // ML11223A252 was quoted from an unarchived session fetch until then, so `find_source`
      // returned zero on every phrasing). §8.1.4.5 verbatim: *"A deadband of ±1.5°F, which
      // includes a 0.5°F lock-up"*; *"For small error signals, ±1.5°F to ±3°F … a minimum
      // speed of eight steps per minute"*; *"As the temperature error signal increases from
      // ±3°F to ±5°F, the rod speed program enters a proportional speed region. This region
      // calls for 32 steps/min/°F"*; *"With an error of 5°F or greater … a maximum rod speed
      // of 72 steps/min"*. Every recalled number checked out. The old [tune] ladder engaged
      // 'fast' only above 7.2 °F — slack the shallow program never exercised.
      //
      // DECLARED DEPARTURE, now positively sourced rather than suspected (#420): the real
      // middle rung is a PROPORTIONAL ramp (32 steps/min/°F), ours is a discrete third
      // speed. Measured not to matter for the duty — `maxStep` 8/16/32 leaves TR-1i at 5.28
      // to the digit, so rod authority is not what that band is limited by (#306, re-confirmed
      // 2026-08-09). Building it needs an engine change: `pwr_engine.js` looks the speed up in
      // a three-key map and a numeric speed SILENTLY falls back to 'normal'.
      //
      // Also sourced and NOT matched: *"Automatic rod control below 15% turbine power is not
      // provided."* This build does not enforce a low-power lockout at all — the player may
      // engage the channel at any power. It used to be approximated by the auto-engage gate at
      // 10 % power range, which #460 removed along with the rest of `defaultOn`; the gap was 5
      // points then and is the whole range now. Still filed rather than changed on a whim, but
      // note what moved: the old note described a DEFAULT, and a default was never the lockout
      // the source is describing.
      speeds: [{ above: 0.8, speed: 'slow' }, { above: 1.67, speed: 'normal' }, { above: 2.78, speed: 'fast' }],
      // gain/maxStep are in FINE steps (912-step drive, 2026-07-23): ×4 the old
      // 228-step values, so the channel's authority in %-of-travel is unchanged.
      // NO pvTau, AND NO STOP-EXIT TRAVEL CANCEL — both measured against the sourced TR-1i
      // duty and both REJECTED (#378, 2026-08-06). The post-step limit cycle (TR-18, xfail)
      // has two fixes that work and neither is shippable:
      //   * pvTau breaks the duty at EVERY value tried — 0.5-3.0 s in the first diagnosis
      //     (ramp 5.04-5.30 vs ≤ 5.00 °F) and even 0.2 s (5.38, step return 1.64 vs
      //     < 1.5 °F). The instrument noise DITHERS the plant through the ±0.8 °C deadband,
      //     so the raw-PV plant parks closer to program on average than the honest deadband
      //     allows; filtered, it parks at the deadband edge, just outside the sourced bands.
      //   * cancelling in-flight `rod_nudge` travel at the kernel's deadband exit kills the
      //     cycle completely (13.8 pts p2p → 2.0, settles 14.6 min vs never) — and takes
      //     the ramp duty 4.34 → 5.26 vs the sourced ≤ 5.00 °F, because the uncancelled
      //     overshoot travel was silently helping the bank chase a sliding Tref. Same
      //     collision as pvTau, arrived at from the opposite side: the duty is currently
      //     met PARTLY BY the defect. Candidate that threads it (untried): gate the cancel
      //     on the PROGRAM being stationary, so step-settling gets it and ramp-chasing
      //     does not — see #378.
      gain: 1.6, db: 0.8, maxStep: 8, period: 5.0, fastAt: 4.0, kd: 5, spSlew: 0.05 },

    { id: 'boron_trim', kind: 'bang', group: 'Reactor',
      label: 'Boron → rod position trim',
      hint: 'CVCS chemistry trim — borates when the auto rods sit too deep, dilutes when they run out of travel, so rod control keeps its authority through xenon and load drifts. Needs the rod channel engaged and the charging pump running.',
      requires: 'rods_tavg', offOnScram: true,
      busyNote: function (s) { return s.control_state.charging_pump_running === false ? ' (charging pump OFF)' : ''; },
      // Read-back of what the PLANT currently holds, so the kernel can notice its output has
      // been cancelled and re-assert it (#306). A per-plant callback, like `busyNote` above,
      // because the kernel may not name a plant field (HR3) — `run_hr3` caught the first
      // version of this doing exactly that.
      output: function (s) { return s.control_state.boron_adjust; },
      // `rate` 0.5 → 0.05 ppm/s (#306, 2026-08-02). 0.5 was never actually delivered: the
      // kernel's bang step was EDGE-triggered, so the channel sent one `set_boron_adjust` on
      // the mode change and never again, and anything that wrote that setting afterwards
      // cancelled it silently while the note still read "dilute…". Once the kernel was made to
      // re-assert, the real 0.5 ppm/s ran continuously — 5 pcm/s — and SCRAMMED the plant.
      // Measured: 0.5 scrams, 0.1 / 0.05 / 0.02 all hold. 0.05 is the rate this repo already
      // calls the tuned makeup rate (run_autoctl's own probe borates by hand at 0.05 and calls
      // 0.5 "a firehose that scrams the plant"), and it leaves 2× margin under the first value
      // that still works. Both halves were hidden until the #306 rod change stopped masking
      // them — see the TUNING_LOG entry. [tune]
      hi: 96.0, lo: 55.0, hiStop: 90.0, loStop: 62.0, rate: 0.05 },

    { id: 'boron_conc', kind: 'conc', group: 'Reactor',
      label: 'Boron concentration (target)',
      hint: 'Meters boron changes as a BATCH DOSE, the way a real makeup panel does: a new target computes the change and delivers it at charging-flow pace, stopped by the flow totalizer. Chemistry confirms every completed dose (CHEM SAMPLE posts the authoritative ppm after the lab turnaround). Any target change executes, however small. Needs the charging pump running. This is the board BORON CONTROL ON/OFF + target.',
      offOnScram: false,
      manual_overrides: ['set_boron_adjust'],   // an operator borate/dilute takes it to MAN
      // Free-play preset starts come up with boron control ON, holding whatever boron the
      // preset was trimmed to (sp.capture reads the current analyzer) — a sensible target per
      // mode without hardcoding. Instructed content (noDefaults) is unaffected.
      defaultOn: function () { return true; },
      // The analyzer is UI-REMOVED (owner ruling 2026-07-23) but stays the channel's
      // INTERNAL seed/re-anchor source — "the makeup panel knows roughly what's in
      // the loop" — while pvDisplay:false keeps it off the Automate tab.
      pv: function (s) { return s.instruments.boron_analyzer; }, pvDisplay: false,
      sp: { capture: function (s) { return s.instruments.boron_analyzer; }, min: 0, max: 2500, unit: 'ppm', dp: 0, step: 10 },
      // The dose rides charging flow, so with the charging pump stopped the
      // totalizer pauses — mirroring the engine's own injection gate. The kernel
      // asks the plant this rather than reading the CVCS field itself (HR3).
      // The `s.control_state &&` guard is carried over verbatim from the kernel code
      // this replaced — a missing control_state read as "not paused", and moving the
      // check into the plant must not quietly turn that into a throw.
      pausedWhen: function (s) { return !!(s.control_state && s.control_state.charging_pump_running === false); },
      pausedNote: 'idle — charging pump OFF',
      /* THE TOTALIZER COUNTS WHAT THE PLANT DELIVERS (#654, owner-ruled 2026-09-07). The
       * blender clamps at pure water and at the acid tank, so the delivered rate is below
       * `rate` whenever the charging lineup is small — measured at hot zero power, -0.036
       * against the -0.050 commanded — and books that count the command land the dose short
       * and then re-anchor the target to the shortfall. The plant publishes its own number
       * (control_state.boron_rate_delivered, pwr2 only); absent, the kernel falls back to the
       * command, which is the retired engine's flat-rate world and stays byte-identical. */
      deliveredRate: function (s) {
        var v = s.control_state ? s.control_state.boron_rate_delivered : null;
        return (v != null && isFinite(v)) ? v : null;
      },
      /* METERED BUT NOT YET ARRIVED (#807 review, 2026-09-26). The makeup path (VCT + charging
       * line) holds a dose for minutes after the blender stops — ~19 ppm of a long dilution,
       * measured — and the analyzer sees only what has reached the loop. A new target compared
       * the books with the bare analyzer, found them >15 ppm apart, re-anchored to the analyzer
       * and dosed the in-transit boron a SECOND time (measured: 894 -> 820 retargeted to 815
       * mid-dose landed 795.7; 840 set 30 s after an 850 dose landed 821.1). The plant publishes
       * its own path holdup (control_state.boron_in_transit_ppm, pwr2 only — actuator
       * bookkeeping, like the delivered rate above); the kernel compares analyzer + transit.
       * Absent (the retired engine has no path), the kernel reads 0: byte-identical. */
      inTransit: function (s) {
        var v = s.control_state ? s.control_state.boron_in_transit_ppm : null;
        return (v != null && Number.isFinite(v)) ? v : null;
      },
      // rate: 0.05 ppm/s. The old 0.5 was a firehose: ~5 pcm/s spiked power ~10 % per
      // 10 ppm asked (TUNING_LOG S9). [tune]
      //
      // ⚠ ITS STATED PROVENANCE WAS ANOTHER PLANT'S AND ITS VERDICT WAS BACKWARDS (#579,
      // corrected 2026-08-29). This comment read "real-plant scale — max RCS makeup
      // (~150 gpm into ~90 000 gal) changes concentration ~1.5 ppm/min ≈ 0.025 ppm/s; 0.05 is
      // deliberately generous". That benchmarks a full-size four-loop plant. The plant this
      // channel actually runs on — PWR2 keeps `boron_conc` as one of only two automation
      // channels it consumes — holds 6,418 gal and charges at 30.1 gpm plus 5 gpm of seal
      // injection, so the denominator was 14x the plant and the numerator 4x its pumps.
      //
      // MEASURED on the shipping plant instead of scaled from someone else's (Hard Rule 12,
      // hot full power, 600 s from a settled start): PWR2 has NO ppm/s constant at all — the
      // achievable rate is the mass balance's own, `inFlow x (C_in - C) / M`, clamped by the
      // 2,500 ppm boric-acid tank (pwr2_cvcs). Commanding a saturating +10 ppm/s from 626 ppm
      // delivers 0.047 ppm/s; commanding a saturating dilution delivers -0.026 ppm/s; and
      // THIS channel's 0.05 delivers 0.043. So 0.05 is not "deliberately generous" — it sits
      // essentially ON the plant's physical ceiling, and the honest reading is that the
      // channel asks for slightly more than the plant can give and the plant decides.
      // reAnchorPpm: a new target re-samples the analyzer for the dose books only
      // when they've drifted beyond this (e.g. ECCS boration) — beyond noise (±2σ≈4),
      // below any dose worth caring about.
      rate: 0.05, reAnchorPpm: 15, pvTau: 5.0, period: 2.0 },

    { id: 'pzr_pressure', kind: 'mode', group: 'Primary',
      label: 'Pressurizer pressure (heaters + spray)',
      hint: 'Returns the pressurizer heaters and spray to their proportional automatic control holding ~2235 psia. Manual = both freeze at their current output.',
      isOn: function (cs) { return !!(cs.heater_auto && cs.spray_auto); },
      engage: function () { return [{ action: 'set_heater', auto: true }, { action: 'set_spray', auto: true }]; },
      disengage: function (s) {
        var cs = s.control_state;
        return [{ action: 'set_heater', power_pct: cs.heater_ask_pct !== undefined ? cs.heater_ask_pct : cs.heater_power_pct }, { action: 'set_spray', pct: cs.spray_valve_pct }];
      } },

    { id: 'cvcs_makeup', kind: 'mode', group: 'Primary',
      label: 'CVCS make-up (inventory)',
      hint: 'Automatic make-up — charging modulates to hold primary inventory (compensates letdown and identified leakage).',
      isOn: function (cs) { return !!cs.cvcs_auto; },
      // Charging/CVCS make-up starts in AUTO on free-play preset starts (the charging pump
      // is already running); instructed content (noDefaults) sets its own lineup.
      defaultOn: function () { return true; },
      engage: function () { return [{ action: 'set_cvcs_auto', active: true }]; },
      disengage: function () { return [{ action: 'set_cvcs_auto', active: false }]; } },

    { id: 'feed_sg', kind: 'pid', group: 'Secondary',
      // CC-3: the channel stands down (visible note) when main feedwater is
      // isolated — P-4 post-trip handoff or P-14/SI isolation. AFW has the SGs.
      // Reads the MFIV POSITION INDICATION (HR1). It used to read
      // `ctx.true_state.feedwater_isolated`, which getTrueState() has never exposed —
      // so the value was always undefined and the stand-down never once fired (#247).
      offWhen: function (ctx) { return !!(ctx.instruments && ctx.instruments.mfw_isolated); },
      offNote: 'off — main feedwater isolated (AFW has the SGs)',
      label: 'Feed pump → SG level (three-element)',
      hint: 'Three-element feedwater control — steam-generator level (element 1) plus the steam-flow vs feed-flow mismatch (elements 2 & 3) drive the feed pump speed. Engaging takes the pump off the load coupling; a manual pump command (nudge/set) takes the channel back to MAN.',
      pv: function (s) { return s.instruments.sg_level; },
      // Elements 2 & 3 read `sg_steam_flow` — the MAIN STEAM LINE transmitter, which
      // sees turbine + dump + safeties — NOT `steam_flow`, which is governor/turbine
      // flow only. With the turbine offline (heatup, startup before sync) or tripped
      // (any ride-out where the dump carries decay heat) the dump is the entire steam
      // demand, so reading `steam_flow` left this controller commanding ZERO feed
      // while the generator boiled down. Measured on pwr_heatup: level fell 90 → 33 %
      // in 120 s with fw pinned at 0.000 and the channel still reporting "holding",
      // then scrammed on SG level low. The engine's own coupled-feed fallback already
      // matched steam_out_total (load_mode.js, FG-4) — this channel never got the
      // same fix. See pwr_steam_generator.js:139-143.
      ff: function (s) { return clip(s.instruments.sg_steam_flow * 100, 0, 120); },       // element 2: total steam draw sets the base demand
      trim: function (s) { return 25 * (s.instruments.sg_steam_flow - s.instruments.fw_flow); },   // element 3: steam−feed mismatch anticipation [tune]
      cmd: function (u) { return { action: 'set_feed_pump_speed', pct: u }; },
      manual_overrides: ['set_feed_pump_speed', 'feed_pump_nudge', 'set_feedwater_flow'],
      defaultOn: function () { return true; },   // the PWR's normal free-play lineup (replaces coupled feed as the level backbone)
      uMin: 0, uMax: 120, kp: 1.5, ki: 0.03, db: 0.3, minDelta: 1.0, period: 3.0, pvTau: 1.5,
      // #355 (OWNER RULING 2026-08-08: selected "Program to 65 %"): the target is the
      // PROGRAMMED nominal level — 65 % NR (= sg_level_nominal, pwr_config.js) — which
      // is what a real three-element controller holds, not whatever level the channel
      // happened to be engaged at. Capture still seeds the working setpoint at the
      // current reading so engage is bumpless; spEff then slews to the program (the
      // rods_tavg idiom). A player who wants to hold a different level uses MANUAL.
      program: function () { return 65; },
      spSlew: 0.1,   // %/s — engage 25 points off nominal walks in ~4 min; drain pace is 1.371 %/s, so the loop follows easily
      sp: { capture: function (s) { return s.instruments.sg_level; }, min: 30, max: 80, unit: '%', dp: 0, step: 1 } },

    { id: 'steam_dump', kind: 'mode', group: 'Secondary',
      label: 'Steam dump (turbine bypass)',
      hint: 'Automatic pressure-mode steam dump — opens proportionally above the no-load setpoint (carries a load rejection). Manual = freeze at the current valve position.',
      isOn: function (cs) { return !!cs.steam_dump_auto; },
      engage: function () { return [{ action: 'set_steam_dump', mode: 'auto' }]; },
      disengage: function (s) { return [{ action: 'set_steam_dump', pct: s.control_state.steam_dump_pct || 0 }]; } },

    // The ADV's channel exists so the condenser-independent cooldown can be run the
    // same way as any other — but note it ships OFF, unlike the dump's: the valve's
    // default lineup is AUTO since 2026-08-06 *(OWNER, 2026-08-06: "Amos dump should
    // start in auto" — ADV, dictated)*, reversing #371's SHUT default. Measured, AUTO
    // holds a bottled generator at 8.60 MPa instead of parking it on the 9.31 code
    // safeties for the whole event; the safeties still lift on the initial spike.
    // NOTE there is deliberately no `defaultOn` here — it would be redundant. This is a
    // `kind: 'mode'` channel, so `_isEngaged` reads the PLANT (`adv_auto`, i.e.
    // `adv_override == null`) rather than the channel's own flag, and the engine now
    // ships that null. A `defaultOn` would also only reach free play, missing instructed
    // content and migrated saves — see pwr_engine.js's initial state.
    { id: 'adv', kind: 'mode', group: 'Secondary',
      label: 'Atmospheric dump (ADV)',
      hint: 'Automatic pressure-mode atmospheric dump — vents steam to atmosphere above the ADV setpoint, and unlike the turbine bypass it does NOT need the condenser. This is the cooldown path when the condenser is gone. Manual = freeze at the current valve position. The shipped lineup is AUTO, which caps a bottled generator below its code safeties but does NOT cool the plant — lower the setpoint, or open the valve, to do that.',
      isOn: function (cs) { return !!cs.adv_auto; },
      engage: function () { return [{ action: 'set_adv', mode: 'auto' }]; },
      disengage: function (s) { return [{ action: 'set_adv', pct: s.control_state.adv_pct || 0 }]; } },

    { id: 'grid_follow', kind: 'mode', group: 'Secondary',
      label: 'Turbine / grid (load follow)',
      hint: 'Load-follow — turbine demand tracks reactor power (feedwater couples to load). Turn OFF to set grid demand yourself and let the other channels chase it.',
      isOn: function (cs) { return cs.load_mode === 'follow'; },
      engage: function () { return [{ action: 'set_load_mode', mode: 'follow' }]; },
      disengage: function () { return [{ action: 'set_load_mode', mode: 'manual' }]; } },
  ];

  // ESF AUTO/MAN arms (M4b ESF arms): each system is ARMED for its auto-actuation
  // by default; any of the listed OPERATOR commands flips it to MANUAL, and
  // set_esf_auto re-arms it (a standing condition then re-fires).
  var PWR_ESF_SYSTEMS = [
    { id: 'hpi', label: 'HPI/LPI emergency injection', commands: ['set_hpi', 'set_lpi'] },
    { id: 'afw', label: 'Auxiliary feedwater',         commands: ['set_afw', 'set_afw_flow'] },
    // set_rhr_hx (HX flow split) is a cooldown-rate adjustment, NOT an alignment
    // command — it deliberately does not disarm the RHR valve auto-open.
    // NO 'rhr' ESF SYSTEM (#453). An ESF arm exists to let the operator take an AUTOMATIC
    // actuation to MANUAL. With the RHR auto-entry actuation gone there is nothing to arm,
    // so an arm — and the board AUTO button that set it — would be a control that does
    // nothing: the orphan-control case DESIGN_CRITERIA Q4 vetoes. RHR is now ALIGN/ISOLATE
    // only, which is what the sources describe. `set_rhr`/`set_dhr` still descend through
    // M4 interception like any other command.
  ];

  // ---- Overtemperature ΔT and Overpower ΔT (#311) — the two missing Westinghouse trips ----
  //
  // RULED IN, in reduced form *(OWNER RULING, 2026-08-02: "311: a.")* — selecting option (a),
  // "no axial-offset (ΔI) term", from the three put to him. A one-node core cannot produce an
  // honest axial offset, and synthesizing one would be a fabricated signal presented as an
  // instrument: the thing HR1 and HR9 exist to stop.
  //
  // WHAT THESE TWO ARE FOR, and why no single-parameter trip substitutes. OTΔT is the DNB
  // protection and OPΔT the linear-heat-rate protection. Both are computed from loop ΔT with
  // Tavg and pressure compensation, so they trip on COMBINATIONS that no single gauge sees.
  // The setpoint equations, what is measured in them and what is not, and the three declared
  // departures all live in one place — `otdt_opdt` in pwr_config.js. Read that before moving
  // any number here; this file only wires the channels the instrument model computes.
  //
  // MEASURED, AND IT REDREW THE ISSUE (HR12; full survey Diagnostic/TUNING_LOG.md 2026-08-03a).
  // #311 files these as a pair and argues the plant "can be walked into a DNB-limited condition
  // with every individual gauge in band". Measured across 13 casualties and 8 normal
  // evolutions, full stack, that is NOT reproducible on this plant and the pair is NOT
  // symmetric:
  //
  //   · OTΔT has NOTHING TO CATCH as the plant stands. Its DNB line sits at ~197–218 % of
  //     rated ΔT at nominal T and P, and no measured casualty gets near it. The three that
  //     reach DNB at all (large LOCA, stuck-open PORV, 100 % steam line break) get there by
  //     DEPRESSURIZING, and each has already scrammed on low pressure first — LOCA scram 6.0 s
  //     against DNB onset 6.5 s, PORV 12.5 s against 18.0 s. OTΔT is here for prototypicality
  //     and because it is the function that BECOMES binding the moment Tavg or pressure moves;
  //     it is not closing a demonstrated hole, and saying otherwise would be the #220 class of
  //     claim all over again.
  //
  //   · OPΔT has FOUR live cases, and they are not marginal. A 30 % steam line break parks the
  //     core at 114.2 % power with loop ΔT peaking at 117.8 % of rated and holds it there for the full
  //     30-minute run with NO REACTOR TRIP, because the power-range high trip is at 120 %. A
  //     15 % break holds 107.8 % the same way. A continuous rod withdrawal at full power peaks
  //     at 114.8 % for ~17 s and recovers only because the bank runs out of travel. #295 F6
  //     independently found the fixed 635 °F Tavg-high trip standing in for both functions;
  //     what it is actually standing in for is THIS, and it does not reach.
  //
  // So the honest ordering, recorded because the next person will ask: OPΔT is the one with
  // measured bite, OTΔT is the one with the prototypical case. Both ship together because they
  // are one instrument set and one ruling, not because both were shown to be load-bearing.
  //
  // DEFAULT OFF (`protection_options.otdt_opdt_trips`), for the reason the P-9 comment above
  // gives: built default-OFF first so the blast radius is measured by flipping one flag rather
  // than guessed at (#216). The additional reason here is that K1 and K4 could NOT be sourced —
  // the session that built this had no route to ML11223A301 (nrc.gov and every mirror blocked
  // by egress policy), so the evidence-pass SOP could not run and the two intercepts are fitted
  // to this plant's measurement instead. Fitted is defensible; sourced it is not. Flipping the
  // flag is the owner's call once the equation form and the two intercepts are checked.
  if ((RD.PWR_CONFIG.protection_options || {}).otdt_opdt_trips) {
    var _ot = RD.PWR_CONFIG.otdt_opdt, _stop = _ot.rod_stop_offset_pct;
    // The trip channels are MARGIN readings (setpoint − indicated ΔT), so the trip itself is
    // the same plain data shape as every other trip here: cross zero from above and scram.
    // Computing the setpoint inside an instrument rather than teaching the kernel a new
    // `setpoint_fn` keeps HR3 intact — the kernel still names no instrument and still knows
    // only "compare a reading to a number" — and it means the board can show the operator the
    // same three numbers the trip is using (ΔT, the setpoint, the margin between them).
    PWR_TRIPS.push(
      { id: 'otdt', instrument: 'otdt_margin', direction: 'low', setpoint: 0.0, action: 'scram' },
      { id: 'opdt', instrument: 'opdt_margin', direction: 'low', setpoint: 0.0, action: 'scram' }
    );
    // Rod stops at (trip setpoint − 3 %). SOURCED, and this half genuinely is: WTSM 8.1
    // §8.1.7.3 (ML11223A252) — *"OTΔT rod stop and runback, 2/4, loop ΔT > (OTΔT trip setpoint
    // − 3 %)"*, and the same entry for OPΔT. `withdrawal_only` is that section's closing
    // sentence, not an invention: *"These interlocks or rod stops only prevent OUTWARD rod
    // motion. The rods can always be inserted into the core using either manual or automatic
    // rod control."* Same mechanism as the SUR withdrawal block above, so a plant with two
    // rate-limiting stops expresses them one way rather than two.
    //
    // THE RUNBACK HALF IS NOT BUILT, deliberately, and it is the open item on #311. The real
    // signal reduces TURBINE LOAD as well as stopping the rods, and this plant has no runback
    // mechanism at all — an actuation here fires ONCE (`actuationFired`), so a ramped load
    // reduction is a new actuation class rather than a setpoint. The ruling explicitly left
    // "whether the rod stop + runback pair ships with the trips or after them" open; building
    // a new actuation class in the same change as two new trips, on constants that are not yet
    // sourced, is the wrong order. Rod stop now, runback tracked separately.
    PWR_INTERLOCKS.push(
      { instrument: 'otdt_margin', direction: 'low', setpoint: _stop, clears_above: _stop * 2,
        blocks: ['rod_start', 'rod_nudge'], withdrawal_only: true,
        on_engage: { action: 'rod_stop_all' },
        message_learning: 'Rod withdrawal blocked — the loop temperature rise is close to the overtemperature trip. Withdrawing further would take the core toward boiling in the hot channel. Reduce load or insert rods; insertion always works.',
        message_industry: 'ROD WITHDRAWAL BLOCK: OTΔT rod stop — loop ΔT within ' + _stop + ' % of the OTΔT trip setpoint. Withdrawal inhibited. Insertion available.' },
      { instrument: 'opdt_margin', direction: 'low', setpoint: _stop, clears_above: _stop * 2,
        blocks: ['rod_start', 'rod_nudge'], withdrawal_only: true,
        on_engage: { action: 'rod_stop_all' },
        message_learning: 'Rod withdrawal blocked — the loop temperature rise is close to the overpower trip. The core is already making more heat than it is rated for. Reduce load or insert rods; insertion always works.',
        message_industry: 'ROD WITHDRAWAL BLOCK: OPΔT rod stop — loop ΔT within ' + _stop + ' % of the OPΔT trip setpoint. Withdrawal inhibited. Insertion available.' }
    );
    // Annunciation. Set at the ROD STOP line, not the trip line: an annunciator that first
    // lights as the breakers open teaches nothing. Panel A (reactor), category `reactivity` —
    // both are power-distribution protection, not a coolant fault.
    PWR_ALARMS_A.push(
      // TURN-OFF MARGIN (owner 2026-12-16, "2. Yes, add a turn off margin"): both tiles clear only once
      // the margin is back past twice the rod-stop line (6 %), the same reset the rod-stop interlocks
      // above carry. MEASURED with a bare-setpoint clear: OTΔT re-lit 0.1 s after a clear at ECCS START
      // on the TMI-2 list route; run_start_sbloca 17 OTΔT arrivals (8 within 10 s of a clear) and 15
      // OPΔT (9); run_start_tmi2 51 / 17 (23 / 2). With 6 %: run_start_sbloca 9 / 5 (0 / 0). DECLARED
      // SIMULATOR MARGIN for the annunciator, unsourced (WTSM 12.2 gives the 3 % rod stop, no reset).
      { id: 'otdt_approach', instrument: 'otdt_margin', direction: 'low', setpoint: _stop, clears_above: _stop * 2,
        priority: 'warning', panel: 'A', category: 'reactivity',
        label_learning: 'Overtemperature Limit Approaching', label_industry: 'OTΔT ROD STOP' },
      { id: 'opdt_approach', instrument: 'opdt_margin', direction: 'low', setpoint: _stop, clears_above: _stop * 2,
        priority: 'warning', panel: 'A', category: 'reactivity',
        label_learning: 'Overpower Limit Approaching', label_industry: 'OPΔT ROD STOP' }
    );
    // TURBINE RUNBACK (#318) — the other half of C-3/C-4, and it arrives with the rod stop
    // because they are one interlock. SOURCED: WTSM 12.2 §12.2.3.7/.8, *"both automatic and
    // manual control rod withdrawal is inhibited, and a cyclic turbine runback is initiated,
    // as long as the overtemperature condition exists"*, and Table 12.2-2 rows C-3/C-4,
    // *"Stops control rod outward motion (manual & automatic) and initiates a turbine
    // runback."* Same 3 % line as the rod stop, by the same source.
    //
    // WHY THIS TEACHES DYNAMICS, which is why it is here at all *(OWNER, 2026-08-03: "I'm
    // not sure if I want to add another thing for the player to learn if it doesn't teach
    // dynamics.")*: it is the only protection function on this plant that works THROUGH a
    // Tier A coupling instead of around it. It never touches the reactor — it takes load
    // off, and A1 (power follows load, via the negative MTC) brings the core down. And it
    // makes A1's TIME CONSTANT visible, which nothing else does: measured, it saves the
    // 15 % steam line break (scram at 200 s → no scram, settling at 80 % load) and CANNOT
    // save the 30 % break or a continuous rod withdrawal — and a 5 %/2 s runback is no
    // better than 2 %/2 s on those, because the limit is how fast power follows load, not
    // the ramp rate. That is why WTSM classes both ΔT trips as "relatively slow transients".
    //
    // NO REFUSAL, NO CEILING — it just drives the load setpoint down, visibly, in the box
    // the player already uses *(OWNER RULING, 2026-08-03: "Go with your recommendation",
    // choosing the shape with zero new player-facing rules)*. A refusal message would teach an
    // interface rule rather than a coupling. If the operator types a higher load, the next
    // step reads it and walks it back down where they can watch it happen. `set_load_target`
    // also forces MANUAL, so a unit in FOLLOW visibly drops to MAN — the load-mode lamp and
    // the moving number carry the whole story between them, using two indications the player
    // already knows.
    //
    // DECLARED DEPARTURE: the real signal is *cyclic* (discrete pulses on the EHC load
    // reference); this is a continuous ramp. Same effect, and it reads better on a number
    // box that would otherwise jump. Rate 1.0 %/s of rated = the measured 2 %/2 s.
    // SOURCED LAW, WTSM 11.3 (ML11223A295): 5 % of rated delivered at 200 %/min (so 1.5 s),
    // then hold 28.5 s, then re-assess and repeat while the condition stands. The 3 % trigger
    // is the same C-3/C-4 line as the rod stop, from WTSM 12.2.
    ['otdt', 'opdt'].forEach(function (which) {
      PWR_RUNBACKS.push({
        id: which + '_runback',
        instrument: which + '_margin', direction: 'low',
        setpoint: _stop, clears_above: _stop * 2,
        step_pct_of_rated: 5.0,      // "a 5% load change"
        step_s: 1.5,                 // "at 200%/min for 1.5 sec"
        cycle_s: 30.0,               // "then holds the load constant for 28.5 sec" (1.5 + 28.5)
        // PERSISTENCE — and it is a SOURCED substitute, not the invention I twice called it.
        // The real signal needs *"dT in TWO OUT OF FOUR reactor coolant loops"* within 3 % of the
        // setpoint (WTSM 12.2 §12.2.3.7/.8). That 2/4 coincidence IS the law's noise immunity, and
        // a single-loop plant structurally cannot have it. A dwell requirement is the substitute
        // for the voting we cannot do — which makes it a declared ADAPTATION of a sourced feature
        // rather than a departure invented to paper over a tuning problem.
        //
        // I deleted this on the reasoning that the 10 %/min load rate limit "removes that
        // excursion at source, so the CYCLE is the only restraint". MEASURED, that is half right
        // and the wrong half is fatal: the rate limit shrinks the normal-ramp dwell below the
        // trigger from 6.40 s to 0.10 s — 64x — but it cannot remove the NOISE, and the engage
        // test fires on a single physics step below the line. One 0.1 s clip at margin 2.90 =
        // one permanent 5 % load cut, because `immediate` moves the operator's ask too and
        // nothing ramps it back. That is the whole of run_autoctl's 91.5 % (load parked at 91.6
        // MWe) and of run_ops SGTR's 53.7 % inventory (the runback engaged twice, not once).
        //
        // THE PARAGRAPH ABOVE IS HISTORY, NOT THE SHIPPED PLANT (#379, audit #297 F10 —
        // re-measured 2026-08-06 at rate 0, re-measured again 2026-08-08 with the limit
        // back ON at 30 %/min, raises only, owner-ruled). At rate 0 the gap was real but
        // narrow: an instantaneous 70 -> 100 MWe step peaked the dwell accumulator
        // (accumulate below 3.0, HOLD between 3.0 and 6.0, reset only above 6.0 — the
        // naive contiguous-time reading under-counts) at 3.0 s vs the 8.5 s trigger, min
        // OPdT margin 2.35 — 2.8x of separation, not orders of magnitude. With the 30
        // %/min raise limit the one-box step never reaches the accumulate line at all
        // (margin floor 3.49 at 5 s sampling; a 35-min full-stack ride ends with the load
        // target uncut, i.e. zero engages by the kernel's own accounting), while the 15 %
        // steam line break — a failure path no operator ramp touches — still reaches 8.5 s
        // of dwell 40 s after the break and takes its 5 % cut (min margin 1.55, no trip).
        // 8.5 is still load-bearing from BOTH sides: below ~3 s the RATE-0 step would
        // engage a permanent 5 % cut (the #318 defect returns if the limit is ever turned
        // off again), and the only noise immunity this signal has is the dwell itself,
        // since the 2/4 coincidence above cannot be built. If either constant of the pair
        // moves, re-measure this gap — the other half of the pair is annotated at
        // `load_rate_pct_per_min` in pwr_config.js.
        persist_s: 8.5,
        rated: RD.PWR_CONFIG.turbine.mwe_rated,
        floor: 0,
        // Per-plant callbacks keep the kernel plant-agnostic (HR3). `read` is command
        // READ-BACK of a setpoint the layer issues, so HR1 is untouched; re-reading it every
        // step is deliberate, so an operator who types a higher load has it walked back down.
        read: function (ctx) { return ctx.true_state ? ctx.true_state.load_target_mwe : null; },
        // `immediate`: the runback is 200 %/min by the source, far faster than the operator
        // load rate, so it must not be throttled by it. It moves the operator's ASK too, so
        // the ramp has nothing to undo — which is also why the number in the Generator Load
        // box is what the player sees falling.
        command: function (mwe) { return { action: 'set_load_target', mwe: mwe, immediate: true }; }
      });
    });
  }

  var PWR_PROTECTION = {
    trips: PWR_TRIPS,
    trip_block_permissive: PWR_TRIP_BLOCK_PERMISSIVE,
    // CONFIRMATION TIME on the trip-block revoke, sim seconds (#752, OWNER RULING 2026-09-14:
    // "Confirmation time (Recommended)"). The kernel's auto-reinstate reads an INSTRUMENT (HR1)
    // and used to act on ONE sample, so a stray reading below the permissive removed a standing
    // block. [derived], not sourced: `node tools/find_source.js` finds no confirmation or
    // time-delay figure for P-10 anywhere in the corpus — the Bases give the real plant's noise
    // immunity as three-out-of-four COINCIDENCE, which one lumped flux signal cannot carry.
    //
    // MEASURED on THIS plant's own power_range channel (sigma 0.2 x power/25, so 0.08 % at the
    // 10 % permissive; noise_tau 0, i.e. white; DT 0.1 s = PROTECTION_DT, 24 plant-hours a row):
    //   true power   first reading below 10.0 %   longest CONTINUOUS sub-10.0 run in 24 h
    //     10.02 %            0.30 s                            1.50 s
    //     10.05 %            0.50 s                            0.90 s
    //     10.10 %            5.00 s                            0.50 s
    //     10.20 %           26.20 s                            0.20 s
    // 2.0 s beats the worst of those. It is the same number PWR2's engine-side P-10 carries
    // (engines/pwr2/pwr2_protection.js P10.confirm_s), where it was chosen on that plant's own
    // measurements — deliberately one figure for one law, not two that drift apart the way the
    // 8 %/10 % setpoint pair above already did. A plant that declares NO confirm time keeps the
    // one-sample behaviour exactly, which is why RBMK and BWR do not move.
    trip_block_revoke_confirm_s: 2.0,
    rps_reset_permissive: PWR_RPS_RESET_PERMISSIVE,
    instrument_labels: PWR_INSTRUMENT_LABELS,
    actuations: PWR_ACTUATIONS,
    alarms: PWR_ALARMS_A.concat(PWR_ALARMS_B),
    // Annunciator MINIMUM ON-TIME, sim seconds. Once lit, an alarm stays lit at least this
    // long even if its condition has gone — the "fill" timer on a real annunciator cabinet.
    // See the measurement and the design argument over `_evalAlarms` in control_kernel.js.
    //
    // 2.0 s is chosen against READABILITY, not against the noise. The chatter it was measured
    // on has a median lit time of 0.06 s and a median DARK time of 0.10-0.20 s, so anything
    // comfortably above the dark gaps coalesces the burst into one steady indication; the
    // question is then only how long a genuinely momentary alarm should stay up to be read,
    // and 2 s is about the shortest that survives a glance away from the panel. It is the
    // WHOLE cost of the feature — nothing else changes — so it is cheap to retune.
    //
    // UPPER BOUND, and it is the real constraint: the hold delays the CLEAR, so an alarm that
    // has genuinely gone away stays lit for up to this long. Too long and the board lies in
    // the other direction — the operator fixes something and the annunciator does not
    // acknowledge it — which is worse than flicker because it breaks the feedback loop the
    // board exists to provide. Do not push this into the tens of seconds.
    alarm_min_on_s: 2.0,
    alarms_panel_a: PWR_ALARMS_A,
    alarms_panel_b: PWR_ALARMS_B,
    failures: PWR_FAILURES,
    interlocks: PWR_INTERLOCKS,
    runbacks: PWR_RUNBACKS,
    channels: PWR_CHANNELS,
    esf_systems: PWR_ESF_SYSTEMS,
  };

  // trefProgram is exported so the HMI can draw the SAME sliding Tavg program the rods are
  // driving to, instead of approximating it (#233). A tile whose green band disagreed with
  // the controller's reference would be worse than no band at all.
  RD.PWR_CONTROL = {
    protection: PWR_PROTECTION,
    trefProgram: trefProgram,
    TAVG_NOLOAD: TAVG_NOLOAD,
    TAVG_FULLPOWER: TAVG_FULLPOWER,
    TAVG_DEADBAND_C: 0.8   // rods_tavg lock-up band (±0.8 °C / ±1.5 °F)
  };
  RD.PWR_PROTECTION = PWR_PROTECTION;                              // legacy name
  if (RD.PWR_CONFIG) RD.PWR_CONFIG.protection = PWR_PROTECTION;    // engine failure dispatch reads this

})(globalThis.RD || (globalThis.RD = {}));
