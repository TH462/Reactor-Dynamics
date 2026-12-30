/* pwr_board_inspect.js — RD.PwrBoardInspect: what every object on the PWR board IS.
 *
 * The inspection system (GitHub #96). Hovering anything on the board writes a
 * one-line summary into the inspection block; expanding that block turns the same
 * hover into a fuller account. This file is the copy for both tiers, plus the
 * manual section each object is documented in.
 *
 * ---- two tiers, one entry -----------------------------------------------
 *   brief  — one sentence. What it is / what it does. Fits the collapsed block.
 *   detail — the paragraph a new operator needs: how it behaves, what it is
 *            wired to, and the trap that catches people. Shown when expanded.
 *
 * Both are AUTHORED, not generated: a summary derived from the item's label would
 * only ever say "SPRAY — spray", which teaches nothing.
 *
 * ---- fallback by containment --------------------------------------------
 * Board tiles are absolutely-positioned SIBLINGS, not nested DOM (pwr_board.js
 * buildStage), so "which card is this button on?" is a GEOMETRY question, not a
 * DOM one. `boxOf()` answers it from the generated doc: the smallest box item
 * whose rect contains the item's centre. An item with no entry of its own
 * inherits its card's entry, marked `inherited` so the UI can say so — which is
 * why the board is fully covered without an entry per authored text label.
 *
 * ---- ids are the fragile part -------------------------------------------
 * Keys are diagram item ids, the same contract as CONTROL_LABEL_MAP and
 * PIPE_TEMP in pwr_board_wiring.js: stable across a re-export for ITEMS, but a
 * deleted or re-drawn item leaves an orphan key that fails silently (the object
 * just stops describing itself). `test/run_inspect.js` and the driver selfTest
 * both assert every key resolves to a live item, and that every interactive
 * item resolves to some entry.
 *
 * ---- accuracy ------------------------------------------------------------
 * Numbers here are quoted from Manuals/03 + 09 and the wiring's own semantics,
 * NOT recalled: the manual is the operator-facing record of the same setpoints
 * the control layer holds. `sec` points at the manual section that owns the
 * object, so a reader can go from the board to the procedure in one click. When
 * a number moves in the engine, this text is stale in the same way the manual is
 * — fix both.
 *
 * Plain global-namespace script (CLAUDE.md, "Code conventions"): browser via
 * <script> in ui/shell.html, Node via require() in test/run_inspect.js.
 */
(function () {
  'use strict';
  var RD = (typeof window !== 'undefined' ? window : globalThis).RD =
           (typeof window !== 'undefined' ? window : globalThis).RD || {};

  // Manual documents these entries cite (ids from ui/manual_md.js).
  var RX = 'ch2_board_reactor';            // rods, pressurizer, boron, pump, emergency systems
  var ST = 'ch3_board_steam';              // feedwater, steam, turbine, condenser
  var RUN = 'ch5_running';
  var TMI = 'ch7_three_mile_island';

  // On the new board (1.13) the drawing is the plant itself; on the one 1.12 ships it is not (pwr_board_wiring cutaway()): these lines go with it.
  /* the card board: every control is in the panel, a click on a valve in the diagram only opens its tab */
  var CARDS = !(RD.BoardChoice && RD.BoardChoice.classic), TABBED = 'A click on the valve in the diagram shows this button. It does not move the valve. ';
  var CUTAWAY = CARDS;

  /* the new board says what the level shows and why it moves; it makes no theme of a gauge that misleads (owner, 2026-12-25) */
  var STEAM = 'When steam forms in the hot leg, as in a loss-of-coolant accident (LOCA), the steam pushes water into the pressurizer. Its level then rises while the system loses water. Read it together with the subcooling margin. ';

  // entry(title, brief, detail, manualDoc, manualSection)
  function e(t, b, d, doc, sec) {
    return { title: t, brief: b, detail: d, doc: doc || null, sec: sec || null };
  }

  // ==================================================================== ITEMS
  // Keyed by diagram item id. Grouped by board card, in roughly the order the
  // eye travels: reactor → NIS → pressurizer → relief → RCS → CVCS → ECCS →
  // steam generator/feed → secondary → the vital-parameter strip.
  var ITEMS = {

    // ------------------------------------------------------------ rod control
    ims14ylw4az: e('Reactor / Rod Control',
      'The reactivity station: both rod banks, rod speed, the SCRAM — and no automatic rod control.',
      'Everything that moves neutrons by hand is here. The control bank is the one ' +
      'you steer with, the shutdown bank is the protection group that is parked fully out at power, and ' +
      'SCRAM drives them all in. Reactivity you cannot see directly — you infer it from Startup ' +
      'rate under Neutrons on the Reactor tab, and from Reactor power and Coolant temp. ' +
      'THERE IS NO AUTOMATIC ROD CONTROL ON THIS PLANT, deliberately. A real plant hands the ' +
      'control bank to a controller that holds average coolant temperature on a programmed ' +
      'reference while the operator watches; this simulator does not, and that is a teaching ' +
      'decision rather than a missing feature *(OWNER DIRECTIVE, 2026-08-30: "I want to keep rod ' +
      'control manual. This is a learning plant not an actual power plant and I think making the ' +
      'player move rods manually will help their learning.")*. So the coupling stays yours: THE ' +
      'RODS SET TEMPERATURE AND THE TURBINE SETS POWER. Drop load and the plant follows on ' +
      'moderator feedback alone — power walks down and parks itself in about three and a half ' +
      'minutes — but it settles with Tavg well above program, and closing that gap is the part a ' +
      'controller would have hidden from you. Roughly 0.1 °F (0.06 °C) of Tavg per fine step, ' +
      'linear over the useful range.', RX, '2.2'),

    imrpk3wvydp: e('Control Bank',
      'The operable rod group — the reactivity trim control. WITHDRAW adds reactivity, INSERT removes it.',
      'Position reads 0 steps fully inserted to 627 fully withdrawn, and sits at 606 steps — ' +
      '96.7 % withdrawn — at hot full power (#704: the sourced full-power position, and it is ' +
      'deliberately NOT the stop, so you have 21 steps of withdrawal left as well as the whole ' +
      'bank below you). A quick click steps one step (about 9 pcm near the startup band); holding ' +
      'drives continuously at the selected speed until you let go. No startup-rate interlock ' +
      'stops withdrawal; the rod stops are intermediate-range flux, overtemperature ΔT and overpower ΔT. Insertion ' +
      'is never blocked.', RX, '2.2.3'),
    imrpk6qzjq8: e('WITHDRAW (control bank)',
      'Drives the control bank out — adds reactivity. Tap for one step, hold to drive.',
      'Tap-or-hold: a click is a single step, a press-and-hold runs the bank at the selected rod ' +
      'speed until release. This is the control you raise power with below rated load, and the one ' +
      'to ease off as startup rate (decades per minute, DPM) rises: no startup-rate interlock blocks it. On approach to criticality use single taps at ' +
      'SLOW — held withdrawals are what push the rate past 1 DPM.', RX, '2.2.3'),
    imrpk79mwng: e('INSERT (control bank)',
      'Drives the control bank in — removes reactivity. Tap for one step, hold to drive.',
      'The mirror of WITHDRAW, and never interlocked: insertion is always available, whatever the ' +
      'startup rate is doing. Inserting is how you catch a rising rate before it becomes a trip, ' +
      'and how you trim Tavg down without touching boron.', RX, '2.2.3'),
    imrpk8169ds: e('SLOW (rod speed)',
      'Slowest rod drive speed — the approach-to-criticality and fine-trim setting.',
      'Rod speed applies to a HELD control-bank drive; a single tap is one step whatever the speed. ' +
      'SLOW is the setting for the final approach to criticality and for fine power trim, where the ' +
      'target is startup rate at or below 1 decade per minute (DPM).', RX, '2.2.4'),
    imrpk8grvcz: e('MED (rod speed)',
      'Middle rod drive speed — routine power manoeuvring.',
      'The everyday setting for load changes at power, where you are moving the bank tens of steps ' +
      'and watching Tavg rather than counting pcm.', RX, '2.2.4'),
    imrpk8kjsjs: e('FAST (rod speed)',
      'Fastest rod drive speed — large deliberate moves. Watch startup rate.',
      'Reserved for intentional large moves. At low power a fast held withdrawal will run the ' +
      'startup rate past 1 decade per minute (DPM); no startup-rate interlock stops the drive, so the rate keeps ' +
      'climbing until you let go and insert.', RX, '2.2.4'),
    imrpk4pjcpd: e('Control rods — position',
      'Control bank position in steps — 0 fully inserted, 627 fully withdrawn.',
      'Reads the rod group position from the control state, in drive steps rather than percent, ' +
      'because steps are what the operator commands. 606 of 627 — 96.7 % withdrawn — is the normal ' +
      'full-power position; parked low it means the plant is holding power with rods instead of boron, which ' +
      'costs shutdown margin and trips the insertion-limit alarm.', RX, '2.2.3'),
    ims2hvqbvee: e('Control rods — position',
      'The control bank\'s step-count indication.',
      'Frame around the control-bank step readout. See WITHDRAW and INSERT for what the number ' +
      'means and where it should sit.', RX, '2.2.3'),

    imrpny66npx: e('Shutdown Bank',
      'The protection rod group — carries shutdown margin. Parked fully withdrawn at power.',
      'Not a trim control: one click drives the whole bank the whole way, at fast speed, and a ' +
      'second click stops it wherever it has got to (the button holds a yellow in-motion light ' +
      'while it travels). Normal position at power is fully withdrawn; parking it in gives up ' +
      'shutdown margin. A SCRAM drives it fully in and overrides any manual command.', RX, '2.2.5'),
    imrpnyaxsb3: e('WITHDRAW (shutdown bank)',
      'Drives the shutdown bank fully out — one click, full travel.',
      'A latched full-stroke command, not a step or a held drive: press once to start, press again ' +
      'to stop it part-way, and it clears itself at the limit. Withdrawing the shutdown bank is a ' +
      'startup step — it must be fully out before the control bank takes the plant critical.', RX, '2.2.5'),
    imrpnyf37ju: e('INSERT (shutdown bank)',
      'Drives the shutdown bank fully in — one click, full travel.',
      'The planned-shutdown direction. Inserting the shutdown bank at power is abnormal: it turns ' +
      'the group that exists to guarantee shutdown margin into a reactivity control. Do it as part ' +
      'of a shutdown, not as a substitute for control-bank trim.', RX, '2.2.5'),
    imrpnzfsfcx: e('Shutdown rods — position',
      'Shutdown bank position in steps — should read fully withdrawn at power.',
      'Same scale as the control bank. Anything short of fully withdrawn during power operation is ' +
      'abnormal and shows red: the bank is meant to be banked out, ready to fall in.', RX, '2.2.5'),
    ims2hvv0wgo: e('Shutdown rods — position',
      'The shutdown bank\'s step-count indication.',
      'Frame around the shutdown-bank step readout. See its WITHDRAW and INSERT for what the number ' +
      'should read.', RX, '2.2.5'),

    /* THIS BUTTON IS DARK ON PURPOSE AND STAYS THAT WAY (#528, 2026-08-30). The card used to
     * describe the RETIRED engine's `rods_tavg` channel in full — programmed T-ref, the
     * deadband, the numbers — a behaviour the plant the site runs has never had and now never
     * will. Player-facing copy promising a feature that does not exist is the trap this repo
     * keeps re-learning; the fix is not to delete the control but to let it carry the contrast,
     * which is the whole point of the ruling. */
    imrqr8ecji6: e('SCRAM',
      'Manual reactor trip — drives every rod in. Arm, then confirm.',
      'Two-press by design: the first press arms, the second inserts all rods. Power collapses in ' +
      'seconds, the turbine goes offline and decay heat remains — which is why the steps that follow ' +
      'a trip are about the heat sink (Steam Generator (SG) level, Auxiliary Feedwater (AFW)) and inventory, not about the reactor. The ' +
      'line beside SCRAM names the first cause.', RX, '2.2.6'),
    bdRodMg: e('ROD MG',
      'Cuts power to the rod drive motor-generator sets, so every rod falls in. Arm, then confirm.',
      'SCRAM opens the reactor trip breakers; this trips the supply that feeds them. Use it when ' +
      'SCRAM did not put the rods in: in a failure to scram the breakers stayed shut. With the MG ' +
      'sets off the rods cannot be driven either way. RESTORE once both banks are on the bottom. ' +
      'It does not trip the reactor protection system: pressed at power, the reactor trip comes ' +
      'about 25 s later on low pressurizer pressure, because this plant, like Ginna, has no ' +
      'negative flux-rate trip.', RX, '2.2.6'),
    imrsk4xz2dm: e('TRIP BLOCKS',
      'Opens the startup trip-block panel — deliberately blocking a protection trip during startup.',
      'On the way up three trips stand in the way of a normal ascent and are blocked on purpose: the ' +
      'source-range high-flux trip (1e5 cps) above P-6, 1e-10 A on the intermediate range — taking ' +
      'that block also switches the source-range detector off — then the intermediate-range ' +
      'high-flux trip and the 35 % power-range trip above P-10, 8 % power. The badge counts how ' +
      'many are blocked. A block is an ENABLE, not a switch: it is accepted only while the plant is ' +
      'inside that trip\'s permissive — above P-6 or P-10 for the startup trips, below P-11 for the pressure trips ' +
      'on a cooldown, and below 8 % power as well for the low-pressure trip — and refused anywhere else, whoever you are. That is why the reactor trips ' +
      'cannot be switched off at power. Clearing is never refused, so clearing a block that is ' +
      'holding a trip off scrams the plant on the spot. Every block reinstates itself the moment its ' +
      'permissive drops, including one you set by hand.', RX, '2.3.2'),

    // -------------------------------------------------- nuclear instrumentation
    ims175lciah: e('Nuclear Instrumentation System (NIS)',
      'The flux instruments: source range, intermediate range, startup rate, ΔT and the 1/M plot.',
      'Three overlapping detector ranges cover twelve decades of neutron flux, because no single ' +
      'instrument can. Startup is a handoff up that chain — source range to intermediate range to ' +
      'power range — and this is where you watch it happen. Everything here reads an ' +
      'instrument, so a failed detector ' + (CARDS ? 'shows' : 'lies') + ' here first.', RX, '2.3'),
    ims176nions: e('Source Range',
      'The lowest flux range — counts per second, the only instrument that reads a shutdown core.',
      'A proportional counter reading 1 to 1e6 cps. It is the instrument for approach to criticality ' +
      'and the input to the 1/M plot. It hands over on the way up: once the intermediate range reads ' +
      '1e-10 A (P-6) you BLOCK it on the TRIP BLOCKS panel, which also switches the detector off. ' +
      'It turns amber at 5e4 cps to say the block is due; miss it and it trips the reactor at 1e5 ' +
      'cps. Below 5e-11 A on the way down the block clears itself and the detector comes back on.', RX, '2.3.1'),
    imro6qutiht: e('Source range',
      'Neutron counts per second — the shutdown-core flux instrument. Amber at the source-range to intermediate-range handoff.',
      'Logarithmic, 1 to 1e6 cps. Watch it double as rods come out: the doubling rate IS the ' +
      'approach to criticality, which is what the 1/M plot formalises. The number itself carries ' +
      'the limits: amber at 5e4 cps is the cue to complete the handoff, RED at 1e5 cps is the ' +
      'high-flux trip that ends the ascent if the block has not been taken, and once the block ' +
      'switches the detector off it goes grey — a blocked trip is no live limit. GREEN ON THIS CARD MEANS "read this one": the source range is the instrument ' +
      'you are on from a shutdown core up to the handoff, and grey means another range has it.',
      RX, '2.3.1'),
    ims176t4e8s: e('Intermediate Range',
      'The middle flux range — a compensated ion chamber reading in amps.',
      'Overlaps the source range at the bottom and the power range at the top, covering the gap ' +
      'between counting individual neutrons and measuring a current. It is the range you read ' +
      'between those two: it comes on scale at the P-6 permissive, 1e-10 A, and the power range ' +
      'takes over at P-10, 8 % rated. The indication is green over exactly that span and grey ' +
      'outside it.', RX, '2.3.1'),
    imro6rctcgm: e('Intermediate range',
      'Intermediate-range detector current in amps — 1e-11 to 2.5e-3, logarithmic.',
      'Reads amps, not percent: the scale is logarithmic because flux is. Its high-flux trip is one ' +
      'of the two blocked deliberately during a startup, since a normal ascent walks straight ' +
      'through the setpoint below P-10. GREEN means this is the range to be reading — from P-6 ' +
      '(1e-10 A) up to P-10 (8 % rated) — and grey means it is not: below P-6 the channel is not ' +
      'yet on scale, and above P-10 the power range has it. Red still wins over both: an armed ' +
      'trip you are standing on is the reason to look. This is the middle rung of the startup ' +
      'net: P-10 at 8 %, this trip at 25 % current equivalent, the power-range low setpoint at ' +
      '35 %.', RX, '2.3.1'),
    ims175yp3k8: e('Startup Rate',
      'How fast power is changing, in decades per minute — the rate instrument for a startup.',
      'Startup rate is the operator\'s real-time reactivity feedback. Target 1 DPM or less on ' +
      'approach to criticality; the SUR HI alarm comes in at 1 DPM. No interlock stops the rods on ' +
      'startup rate.', RX, '2.3'),
    imro6qsncb9: e('Startup rate',
      'Startup rate in decades per minute — positive is rising power, negative falling.',
      'A 2-second lag sits between the core and this number, which is why a big held withdrawal is ' +
      'already too much by the time the meter shows it. Watch the trend, not the instant value. ' +
      'Amber at 1.0 DPM is the SUR HI alarm. There is no startup-rate rod block on this plant, ' +
      'so no band means the rods are stopped.', RX, '2.3'),
    ims175ay22g: e('ΔT Average',
      'Core temperature rise: hot leg minus cold leg. A direct read on thermal power.',
      'With flow constant, ΔT is proportional to core power — and unlike the flux instruments it ' +
      'measures the heat actually being removed. On natural circulation (Reactor Coolant Pumps (RCPs) stopped) it widens ' +
      'sharply, which is the tell that flow has fallen rather than that power has risen.', RX, '2.3'),
    imro6qpci2d: e('Core temperature rise',
      'Thot − Tcold across the core — the rise the coolant picks up on its way through.',
      'Runs 59.4 °F (33.0 °C) at full power on this plant, near zero when the reactor is shut down and the ' +
      'pumps are running. Both legs carry a 4-second instrument lag, so ΔT lags a load change.', RX, '2.3'),
    // (The REACTIVITY readout went 2026-08-04 and the PERIOD readout 2026-12-09, owner ruling "Remove
    // PERIOD (Recommended)": startup rate is the PWR's one rate indication; their entries went with them.)
    imsgteavgid: e('Coolant flow',
      'Reactor Coolant System (RCS) loop flow, as a percentage of rated flow.',
      'Measured at an elbow tap in the loop, and it is the same channel the low-flow reactor trip ' +
      'acts on — so this is the gauge the protection is watching. It is not the same fact as the ' +
      'Reactor Coolant Pump (RCP) run lamps: those show the breaker, this shows flow. Stop the pumps ' +
      'and flow does not fall to zero — it settles at a few percent on natural circulation, driven by ' +
      'the density difference between the hot and cold legs, which is enough to carry decay heat but ' +
      'nothing like enough for power operation. With the cooldown system cooling the plant and the pump ' +
      'off, it reads about 0: that water goes from the hot leg to the cold leg and does not pass this ' +
      'meter.', RX, '2.3'),
    imsgt6qmdgx: e('Spray — flow',
      'Spray water actually reaching the pressurizer, as a percentage of maximum spray flow.',
      'Different from the spray demand in the box above it. While the Reactor Coolant Pump (RCP) runs, the ' +
      'water comes off the cold leg and this reads the demand. With the pump stopped the water comes from ' +
      'the charging pumps instead, about a tenth as much. Three messages take the place of the number when ' +
      'spray is asked for and cannot flow. NO CHARGING: no charging pump is delivering water. MANUAL ONLY: ' +
      'AUTO works only the cold-leg spray, so press MANUAL. PZR FULL: there is no steam to spray into. Spray ' +
      'stops working when the pressurizer is full of water, because there is no steam left to condense. ' +
      'Once the loop itself boils, cooling the coolant lowers pressure and spray does not.', RX, '2.4.1'),
    bdOneOverM: e('1/M PLOT',
      'Opens the inverse-count-rate plot — the standard approach-to-criticality tool.',
      'Plot the inverse of source-range count rate against rod position: as the core approaches ' +
      'critical the curve extrapolates to zero, and that extrapolation is your estimate of the ' +
      'critical rod position before you get there. The fit uses the trailing points, so it tightens ' +
      'as you close in.', RX, '2.3.1'),

    // -------------------------------------------------------------- pressurizer
    ims1518jad4: e('Pressurizer Control',
      'The pressure station: heaters, spray and the pressure setpoint they work toward.',
      'The pressurizer is the only place in the primary where steam and water coexist, and pressure ' +
      'is set by what happens there: heaters boil water to raise pressure, spray condenses steam to ' +
      'lower it. Everything here is about holding the Reactor Coolant System (RCS) well above saturation so the ' +
      'coolant stays liquid.', RX, '2.4'),
    imro94kec8b: e('Heaters',
      'Electric heaters in the pressurizer water space — the way you RAISE primary pressure.',
      'AUTO runs them proportionally when pressure is below the setpoint band; MANUAL holds the ' +
      'percentage you type; OFF removes heater power. Heaters are how you restore subcooling after ' +
      'an overcooling event and how you pressurize on a heatup. The % box shows live output — greyed ' +
      'while AUTO owns it.', RX, '2.4.1'),
    imro969lnex: e('AUTO (heaters)',
      'Heaters follow the pressure controller toward the setpoint.',
      'The normal lineup at power. The controller modulates heater power against the pressure ' +
      'Pressure setting box, so raising that setpoint on a heatup makes the heaters pressurize ' +
      'the plant to the new target.', RX, '2.4.1'),
    imro96ei9hd: e('MANUAL (heaters)',
      'Heaters run at the percentage you set, ignoring pressure.',
      'A fixed-demand mode: the heaters do exactly what you asked and nothing else. Useful to force ' +
      'a pressure rise or hold a bubble in Mode 4/5, but it will happily drive pressure into the ' +
      'relief band if you leave it there.', RX, '2.4.1'),
    imro96h8lip: e('OFF (heaters)',
      'No heater power.',
      'Pressure then drifts with ambient losses and whatever spray or relief is doing. On a cooldown ' +
      'this is the deliberate setting; at power it means pressure control is one-sided.', RX, '2.4.1'),
    imro96mj15p: e('Power by hand (heaters)',
      'Heater output demand, 0–100 %. Typing here takes the heaters to MANUAL.',
      'Under AUTO this box shows the controller\'s live demand, greyed, because it is an indication ' +
      'and not your command. Type a number and you take the heaters manual at that power.', RX, '2.4.1'),
    imrsg8b7b9o: e('Pressure setting',
      'The primary pressure the AUTO heaters and spray drive toward.',
      'Normal operating pressure is 2235 psi (15.41 MPa). Raise the setpoint during a heatup ' +
      'and the heaters pressurize toward it; lower it on a cooldown and spray brings pressure down. ' +
      'Above about 2250 psi (15.51 MPa) the reactor trips on high pressure before the relief valve opens. ' +
      'THE DIAL BOTTOMS OUT AT 1700 psig (11.72 MPa) — that is the operator span of the pressure ' +
      'control system, not the whole range the plant can sit at. Below it you do not wind the dial ' +
      'down: you take the heaters off and hold spray open, which is how the cooldown walkthrough ' +
      'depressurizes to the Mode 5 point near 363 psi (2.50 MPa). A cold plant boots holding a ' +
      'setpoint under the span; once you dial the box, you are in the span and the floor applies.',
      RX, '2.4.4'),

    imro8ymb0jw: e('Spray',
      'Cooler water sprayed into the steam space — the way you LOWER primary pressure.',
      'AUTO sprays when pressure is above the setpoint band; MANUAL opens the valve to the percentage ' +
      'you set; OFF shuts it. The Reactor Coolant Pump (RCP) drives this water. With the pump stopped, ' +
      'MANUAL sprays water from the charging pumps instead: the percentage is the share of the Charging ' +
      'flow, so it is weaker, and more charging makes it stronger. AUTO does not do this, as on a real ' +
      'plant. With no charging flow there is no spray. After the pump stops on a cooldown this box is ' +
      'your pressure control: the heaters are off, and Pressure setting cannot be typed lower than ' +
      '1700 psi. A spray valve stuck open depressurizes continuously.', RX, '2.4.1'),
    imro8zestdm: e('AUTO (spray)',
      'Spray follows the pressure controller — opens above the setpoint band.',
      'The normal lineup at power, and the half of pressure control that fights a pressure rise. ' +
      'Paired with the heaters in AUTO it holds the plant inside a narrow band around the setpoint.', RX, '2.4.1'),
    imro900yzeq: e('MANUAL (spray)',
      'Spray valve holds the percentage you set.',
      'Use it to bring pressure down deliberately — during a cooldown, or to restore the pressure ' +
      'band after heater overshoot. Return to AUTO once you are on target; manual spray with no ' +
      'attention is how plants overshoot into low-pressure alarms.', RX, '2.4.1'),
    imro901sddd: e('OFF (spray)',
      'Spray valve shut.',
      'The correct setting whenever you want pressure to rise, and the first thing to check if ' +
      'pressure is falling with no obvious leak.', RX, '2.4.1'),
    imro929i738: e('Spray by hand',
      'Spray valve position demand, 0–100 %. Typing here takes spray to MANUAL.',
      'With the Reactor Coolant Pump (RCP) running, spray flow follows this number. With the pump stopped, ' +
      'it is the share of the Charging flow sent to the spray instead of the cold leg.', RX, '2.4.1'),

    pressurizer: e('Pressurizer',
      'The steam bubble that sets primary pressure. Water below, steam above, heaters and spray inside.',
      CARDS ? 'The level normally shows how much water the Reactor Coolant System (RCS) holds: about 61.5 % at full power (25 % at no load). ' + STEAM + 'The water color follows the saturation temperature at the present ' +
      'pressure. The drawing shows the real water level.' :
      'Level here is inventory\'s most visible proxy, normally about 61.5 % at full power (25 % at no load) — but it is a ' +
      'proxy and it can lie: during a loss-of-coolant accident (LOCA) a void in the hot leg pushes water INTO the pressurizer, so ' +
      'level rises while the plant is emptying. That is the Three Mile Island Unit 2 (TMI-2) trap. The water colour tracks live ' +
      'saturation temperature at Reactor Coolant System (RCS) pressure.' +
      (CUTAWAY ? ' The drawing shows the real water level. Pressurizer level in the top row is a gauge, and a gauge can be wrong.' : ''), RX, '2.4.2'),
    ims5gq44zgr: e('Pressurizer Temperature',
      'Saturation temperature at current Reactor Coolant System (RCS) pressure — how hot the pressurizer water is.',
      'Not a separate measurement: the pressurizer sits at saturation, so its temperature IS the ' +
      'saturation temperature of the pressure you are holding. It falls as the plant depressurizes ' +
      'and is the same source that colours the pressurizer water on the mimic.', RX, '2.4'),
    ims5gprvl7n: e('Heaters — power',
      'Live heater output as a percentage — what the heaters are actually doing.',
      'This is the indication half of the heater panel: under AUTO it shows the controller\'s demand, ' +
      'under MANUAL it shows your setting. Read it against pressure trend to see whether the heaters ' +
      'are winning. FOUR things can put this at zero while the selector stays where you left it — ' +
      'you chose OFF, the heaters were SHED by a safety injection or a loss of offsite power ' +
      '(PZR HTRS SHED), level fell below the 17 % cutoff, or a blackout took the bus. Only the ' +
      'shed is undone with one button, and securing injection does not undo it. One failure does the ' +
      'reverse: heaters stuck on keep this above zero with OFF lit, and the spray has to hold the pressure.', RX, '2.4.1'),

    // ------------------------------------------------------------ relief valves
    porv: e('Relief valve (PORV)',
      'Power-operated relief valve — the pressurizer\'s controlled steam vent.',
      'Opens automatically near 2335 psi (16.10 MPa) and reseats about 2320 psi (15.996 MPa), relieving primary pressure ' +
      'into the relief line. ' + (CUTAWAY
        ? 'The drawing shows the real valve; the Relief valve reading shows only what the valve was told to do. '
        : 'The schematic symbol and the flow drawn on the relief line follow the COMMANDED position, like the PORV ' +
      'status reading; neither shows the disc itself. ') + 'At Three Mile Island Unit 2 (TMI-2) the light read closed while the valve stuck open ' +
      'for over two hours and drained the core. The tailpipe temperature is the direct tell; a pressure that will not recover corroborates it.', RX, '2.4.1'),
    bdSafetyValve: e('Pressurizer Safety Valves',
      'Spring-loaded code safeties on top of the pressurizer, the last relief. No switch: they lift on pressure alone.',
      'They open at 2500 psi (17.24 MPa), the 2485 psig nominal setpoint, and reseat 5 % lower, ' +
      'about 2375 psi (16.375 MPa). Unlike the power-operated relief valve (PORV) they do not follow Press SP, ' +
      'the block valve does not isolate them, and nothing on the board opens, shuts or blocks them. Their discharge ' +
      'joins the PORV\'s, to the relief tank (the flow is modelled, not the tank\'s level). Shown open, with steam ' +
      'in the line, while they lift and for 20 s after the last lift, so a valve chattering on a water-solid ' +
      'pressurizer reads as lifting, not as a blinking lamp.', RX, '2.4.2'),
    bdSafetyStatus: e('Safety valves',
      'SHUT, or OPEN while the code safeties are lifting.',
      'Reads the valves themselves, not a command: they have none. OPEN means primary pressure reached ' +
      '2500 psi (17.24 MPa) and coolant is going to the relief tank. It holds OPEN for 20 s past the last lift. ' +
      'On a healthy plant, a reactor trip or a turbine trip it stays SHUT; the power-operated relief valve (PORV) ' +
      'and the high-pressure trip act first.', RX, '2.4.2'),
    ims2jf7fv7m: e('Relief valve — state of the Power-Operated Relief Valve (PORV)',
      'The PORV position light — it shows the COMMANDED position, not the disc.',
      'It reports what the valve was told to do, not what the disc did. A valve that fails to reseat ' +
      'leaves this reading CLOSED while steam keeps leaving the plant — so read it against what the ' +
      'plant is doing: pressure that will not come back up, and the tailpipe temperature next to it ' +
      'climbing. Indications and protection read instruments, not truth (HR1).', TMI, '7.1.3'),
    imrsgch20pv: e('Relief pipe — temperature after the Power-Operated Relief Valve (PORV)',
      'Discharge-line temperature downstream of the PORV — the tell that the valve is passing.',
      /* 120 °F, NOT 180 (#670 Phase 3). Measured on the shipped plant at 100 % power with the
       * valve seated: 122 °F. The 180 °F was the retired engine's baseline and it reached the
       * walkthrough's step 4 as well, where the layman pass caught it against a board reading
       * 122 °F on the same screen. */
      'A seated valve leaves the tailpipe at a leaky-seat baseline around 120 °F (48.9 °C); a passing ' +
      'valve drives it up, amber as it climbs and pegged at 482 °F (250 °C) within a minute if it stays open. The Three Mile Island Unit 2 (TMI-2) crew had this reading and ' +
      'read it as normal residual heat. Compare it against the PORV light, never in isolation.', TMI, '7.1.3'),
    imrppb3kuav: e('Block valve — ahead of the Power-Operated Relief Valve (PORV)',
      'Motor-operated isolation valve upstream of the PORV. Normally open.',
      'The recovery action when the PORV will not reseat: closing this stops all flow through the ' +
      'relief line even with the PORV stuck open. Closing it also removes the relief path, so ' +
      'pressure control falls to spray and the spring safeties — which this valve does NOT isolate. ' +
      /* THERE IS NO TWO-PRESS CONFIRM ON THIS VALVE (#670 Phase 3, layman pass S-1). This card
       * said "Two-press confirm on isolate." and it was the ONLY place a player could read that,
       * so the walkthrough's "then confirm" appeared corroborated. Measured headless with the
       * shell's handleCommand instrumented: ten clicks on the symbol emit ten commands,
       * close/open/close/open — `comp_valve_vertical`'s hit circle is a plain toggle. */
      'One click shuts it; a second click opens it again.', RX, '2.4.1'),
    imrsi2svtgn: e('Relief tank',
      'Where the PORV (power-operated relief valve) and the code safety valves discharge. Steam is condensed under water inside it.',
      'The number under it is the tank pressure above containment, about 3 psig (0.02 MPa) normally. It climbs while a relief valve passes ' +
      'and holds after the valve shuts. A cooling spray starts by itself when the tank water reaches 200 °F (93.3 °C), ' +
      'the PRT HI TEMP alarm, and stops at 120 °F (48.9 °C); it needs AC power and cannot keep up with a relief valve ' +
      'that keeps lifting. At 100 psig (0.69 MPa) the rupture disc blows, the tank ' +
      'opens to containment and the reading falls to about 1 psig while containment pressure rises.', RX, '2.4'),
    bdPrtPress: e('Relief tank — pressure',
      'The pressurizer relief tank pressure, measured above containment pressure.',
      'About 3 psig (0.02 MPa) normally. A steady climb means a relief valve is still passing, even with its lamp shut. ' +
      'At 100 psig (0.69 MPa) the rupture disc blows and the reading falls to about 0.1 psig on a stuck PORV (power-operated relief valve) while relief continues. In a break that pressurizes containment it goes negative and pegs at -15 psig (-0.10 MPa), because the sealed tank is below the building. There is no alarm on it.', RX, '2.4'),

    bdCtmtPress: e('Containment Pressure',
      'The pressure inside the containment building, above atmosphere.',
      'About 1 psig (0.007 MPa) at power. A leak inside the building raises it as the water flashes to steam; a leak into a ' +
      'steam generator does not, which is how you tell the two apart.', RX, '2.8'),
    // ------------------------------------------------------------- reactor / RCS
    reactorVessel: e('Reactor Vessel',
      'The core, its control rods and the coolant flowing through them.',
      'Coolant enters cold, is heated by fission and decay in the fuel, and leaves through the hot ' +
      'leg to the steam generator. The art is live: rod banks move with their groups (cyan for control, steel for shutdown). This plant has one control bank: the drawing shows its position as two rods that leave ' +
      'one after the other, the way a real plant\'s several banks overlap. The water ' +
      'colour tracks leg temperatures, and bubbles appear when the core actually voids. The loop pipes show what is in them: thin straight streaks ' +
      'in water, white bubbles that grow and join as the water boils away, soft curling wisps in steam. With little flow the steam lies ' +
      'along the top of the level pipes. Decay heat ' +
      'continues after a trip — a shut-down reactor still needs a heat sink.', RX, '2.3'),
    imrzl4b7g9m: e('Reactor power',
      'Neutron power as a percentage of rated — the power-range instrument. The line shows the last 10 minutes.',
      'The scale and the coloured bands follow WHICH POWER TRIP IS ARMED. Through a startup the ' +
      'power-range LOW SETPOINT trip sits at 25 %, so the meter reads to 27 % and shows green to ' +
      'P-10 (10 %), amber from there up to the trip, and red above — the amber band is the stretch ' +
      'you have to get the block in by, and above P-10 is the only place you are allowed to set it. ' +
      'Block it and the meter reopens to the at-power scale with the 120 % trip at the top — and the ' +
      '25 % band comes back the moment power falls under P-10 again, because the block reinstates ' +
      'itself down there. It measures FLUX, which leads thermal power — after a trip flux ' +
      'collapses while decay heat does not.', RX, '2.3'),
    imrobpq4a70: e('Reactor coolant pump',
      'The RCP — forced primary flow. One representative pump on this plant.',
      'Running, it circulates coolant through the core and steam generator and provides the driving ' +
      'head for pressurizer spray. Stopped, the plant falls back to natural circulation: flow drops, ' +
      'ΔT widens, and spray stops working. At power a loss of flow is an immediate trip condition. ' +
      'White bubbles in the wheel mean the water at its inlet is close to boiling (cavitation): a few at first, more as it gets worse. A pump full of steam shows none, but it still shakes. The casing shows how much of the coolant in it is steam: ' +
      'pale pockets among the water while it flows, steam above a flat water surface when it hardly does.', RX, '2.6'),
    imrsjyqoq6t: e('Reactor coolant pump — keys',
      'Start and stop the reactor coolant pump.',
      'ON starts the pump and clears an RCP trip failure; OFF secures it. Starting the RCPs is the ' +
      'first step of the Mode 5→3 heatup — pump heat alone will warm the plant. Do not stop them at ' +
      'power except under an emergency procedure.', RX, '2.6'),
    imrsjy1m9g: e('ON (reactor coolant pump)',
      'Starts the reactor coolant pump.',
      'Also clears a previously injected RCP trip. Blocked while the station is blacked out — the ' +
      'pump needs AC power, which is exactly what a station blackout removes.', RX, '2.6'),
    imrsjy59pnu: e('OFF (reactor coolant pump)',
      'Stops the reactor coolant pump.',
      'Deliberate on a cooldown (it decouples the steam generator once Residual Heat Removal (RHR) is carrying the plant), ' +
      'catastrophic at power. Expect flow to coast down, ΔT to widen, and spray to stop working.', RX, '2.6'),
    imrr4fnxhlc: e('Hot leg temperature (T-hot)',
      'Hot-leg temperature — coolant leaving the core.',
      'The hotter half of the pair that makes Tavg and ΔT. It is the temperature closest to ' +
      'saturation, so it is the leg that flashes first when pressure falls — which is why subcooling ' +
      'margin is computed against it.', RX, '2.3'),
    imrr4g29a7c: e('Cold leg temperature (T-cold)',
      'Cold-leg temperature — coolant returning from the steam generator.',
      'Set by how much heat the secondary side is removing. On a load increase T-cold falls first, ' +
      'and the reactor answers through moderator feedback before you touch a rod.', RX, '2.3'),
    ims2kt7fu64: e('Surge Line Tee',
      'Where the pressurizer joins the hot leg — the surge line branch.',
      'Always open: this connection is how the pressurizer sees, and sets, Reactor Coolant System (RCS) pressure. Surge flow ' +
      'in and out of it is what moves pressurizer level when the plant heats or cools.', RX, '2.4'),
    ims2k1rhzh3: e('Cold Leg — charging connection',
      'Where Chemical and Volume Control System (CVCS) charging flow enters the cold leg.',
      'Make-up joins the reactor coolant here. The branch only animates when the charging pump is ' +
      'actually delivering — a secured pump leaves a still, empty branch rather than implying flow ' +
      'that is not there.', RX, '2.5.1'),
    ims2k3q7ehq: e('Cold Leg — letdown connection',
      'Where letdown leaves the cold leg for the Chemical and Volume Control System (CVCS).',
      'Letdown taps the cold leg and sends coolant to the letdown heat exchanger and volume control ' +
      'tank. Flow here is pressure-driven, so the branch quietens as the plant depressurizes.', RX, '2.5.4'),
    ims3x2n4o2p: e('Cold Leg — accumulator connection',
      'Where the accumulators discharge into the cold leg.',
      'Dry unless the accumulators are actually injecting — which happens on its own when cold-leg ' +
      'pressure falls below the check-valve setpoint. Nothing on the board commands it.', RX, '2.7.2'),
    ims3yt5oyp8: e('Cold Leg — Emergency Core Cooling System (ECCS) connection',
      'Where the ECCS pump injects into the cold leg.',
      'The branch moves only while the pump is actually injecting. Standing water in it means the ' +
      'pump is off, or the loop pressure is above what the pump can push against.', RX, '2.7.2'),
    bdSprayTee: e('Cold Leg — pressurizer spray connection',
      'Where the pressurizer spray line leaves the cold leg.',
      'Spray water is the coldest water in the loop, which is why it condenses steam in the ' +
      'pressurizer and lowers the pressure. The branch moves only while the spray valve is open.', RX, '2.4.1'),

    // ------------------------------------------------------------------- CVCS
    ims3l6k3mb0: e('Chemical and Volume Control System (CVCS) and Safety Injection Panel',
      'The four systems that hold primary inventory: Residual Heat Removal (RHR), Emergency Core Cooling System (ECCS), charging and letdown.',
      'Inventory is a balance — charging in, letdown out, with ECCS and RHR as the emergency and ' +
      'shutdown-cooling paths on the same train. Grouped here because in practice you operate them ' +
      'against each other: what one adds, another removes.', RX, '2.5'),
    imrmslginf9: e('Charging',
      'The Chemical and Volume Control System (CVCS) charging pump — make-up INTO the primary. Raises inventory and pressurizer level.',
      'AUTO runs the pump with inventory make-up modulating the flow; MAN runs it at the flow you set; ' +
      'OFF secures it. Charging is also the carrier for boron: a boration or dilution is only ' +
      'delivered while this pump runs. The band runs to 26 gpm (6.0 m³/h) — the charging '  +
      'capacity of THIS plant, volume-scaled from the sourced Ginna basis.', RX, '2.5.1'),
    imrmtg3r8ez: e('AUTO (charging)',
      'Charging pump runs with automatic inventory make-up.',
      'The controller modulates charging flow to hold inventory, which in practice holds pressurizer ' +
      'level against normal letdown. The everyday lineup at power.', RX, '2.5.1'),
    imrprbi6ui1: e('MANUAL (charging)',
      'Charging pump runs at the flow you set.',
      'You own the balance: set a charging flow against the letdown lineup and watch pressurizer ' +
      'level respond over minutes, not seconds.', RX, '2.5.1'),
    imrqn630s3b: e('OFF (charging)',
      'Stops the charging pump.',
      'Stops make-up AND stops any boron dose in progress — the dose pauses and resumes when the pump ' +
      'restarts. With letdown still lined up, securing charging is a net drain on the primary.', RX, '2.5.1'),
    imrpq48hn3t: e('Charging flow',
      'Charging flow setpoint — how fast make-up enters the cold leg.',
      'The band runs to 26 gpm (6.0 m³/h). Maximum charging is a lot of make-up: against an ' +
      'isolated letdown it raises pressurizer level about 4.4 % a minute, so from a normal 61.5 % it ' +
      'trips the reactor on high pressurizer level (87 %) in about six minutes. Letdown does NOT ' +
      'hold it — with both orifices open the same flow still gains about 2.5 % a minute and trips ' +
      'in under ten, because this plant charges at 26 gpm against a 12 gpm letdown lineup. ' +
      'Typing here takes Chemical and Volume Control System (CVCS) inventory control to ' +
      'manual.', RX, '2.5.1'),
    imrqp87ueqb: e('Charging Pump',
      'The positive-displacement pump that injects make-up into the primary.',
      'Drawn from the volume control tank, cold. Its art follows the pump\'s run state — the controls ' +
      'are under Charging on the Primary inventory tab.', RX, '2.5.1'),
    /* parts only the desktop board of 1.13 draws (ui/board_systems.js) */
    pvAcidTank: e('Boric Acid Tank', 'Strong boric acid, for adding boron to the coolant.',
      'When boron is added, acid from this tank mixes with makeup water and the charging pump sends the mix into the coolant. Boron absorbs neutrons, so power falls. ' +
      'When lost water is replaced, both run too, mixed to the boron the coolant already has. The simulator does not calculate a level for this tank.', RX, '2.5'),
    pvAcidTee: e('Makeup Water', 'Plain water with no boron in it, from a tank outside the picture.',
      'It runs alone when boron is lowered, and together with boric acid when boron is added or lost water is replaced.', RX, '2.5'),
    pvRhrPump: e('Cooldown Pump', 'Pumps coolant from the hot leg through the cooler and back, once the reactor is shut down.',
      'The cooldown procedure changes over to it below 350 °F (176.7 °C). It runs while the cooldown valve is open and there is power, and that valve cannot be opened above 440 psi (3.03 MPa).', RX, '2.7.3'),
    pvFlow: e('Coolant flow',
      'The water the reactor coolant pump moves round the loop, in gallons per minute, with the percent of full flow beside it.',
      'A running pump moves about 34,500 gpm (7,840 m³/h), cold or hot: that is 100 %. The board works this out from two instruments, ' +
      'the flow meter and the temperature of the water going back into the reactor (cold leg), so if one of them fails, this reading is wrong too. The low-flow reactor trip uses the flow meter alone. At power ' +
      'the meter\'s percent and the percent shown here are the same. With the pump stopped, a few percent still flow: hot water rises to the steam generator and cooled water sinks back. ' +
      'That carries away the heat left in the fuel after a shutdown, and is far too little for power operation.', RX, '2.3'),
    pvCooler: e('Cooldown Cooler', 'Takes the remaining heat of the fuel out of the coolant during a shutdown.',
      'Cooler flow sets how much of the water goes through the cooler, and so how fast the plant cools. At 0 % the pump still runs, but nothing is cooled.', RX, '2.7.3'),
    pvRhrValve: e('Cooldown Valve', 'Opens the cooldown system to the hot leg. ALIGN opens it, ISOLATE shuts it.',
      'It cannot be opened above 440 psi (3.03 MPa), and shuts by itself at 600 psi (4.14 MPa), because the pipes behind it are not made for more pressure.', RX, '2.7.3'),
    pvRhr: e('Cooldown suction pipe', 'Takes hot water from the hot leg to the cooldown pump and the cooler.', 'It crosses in front of the cold leg without joining it. It carries water only while the cooldown valve is open and the cooldown pump runs.', RX, '2.7.3'),
    pvRhrBack: e('Cooldown return pipe', 'Returns cooled water to the cold leg, through the same pipe emergency injection uses.', 'How cool the water is depends on Cooler flow: at 0 % it comes back as hot as it left the hot leg.', RX, '2.7.3'),
    /* the two heat exchangers and the pipes at them (owner, 2026-12-28). MEASURED at full power, normal lineup: letdown 551 to 210 °F, charging 140 to 515 °F */
    pvCheck: e('Check valve (injection pipe)',
      'It lets water into the reactor loop and never back out.',
      'The water works it: there is no motor and no control. The flap opens only when the pumps push harder than the pressure in the loop. While the loop pressure is ' +
      'higher, it holds the flap shut. That is why at first no water goes in during the Three Mile Island accident, although the injection pump runs: the water starts to flow when ' +
      'the pressure in the loop has fallen far enough. When the cooldown system runs, its water comes back into the loop through this valve too.', RX, '2.7.1'),
    pvRegen: e('Regenerative Heat Exchanger', 'Here the hot water leaving the reactor loop warms the cold water going in. The two never mix.',
      'The water leaving the loop (letdown) arrives at about 550 °F (287.8 °C) and flows round a tube. Inside the tube is the water going in (charging water). In normal operation it reaches the cold leg at about 515 °F (268.3 °C). ' +
      'That saves heat, and it spares the hot metal of the cold leg a stream of cold water. With letdown shut there is nothing to warm it: the charging water arrives cold.', RX, '2.5'),
    pvHeater: e('Feedwater Heater', 'Warms the water on its way to the steam generator. The steam round its tubes comes from the turbine.',
      'Water that arrives warm needs less heat in the steam generator, so the plant makes more electricity from the same fuel. A real plant has several heaters one after the other, some before the feed pump and some after it. ' +
      'This one stands for all of them, and the steam pipe from the turbine is not drawn. In this simulator the water leaves the heater at 435 °F (223.9 °C) at every load. In a real plant it gets cooler as the load falls.', ST, '3.1'),
    pvLetHot: e('Letdown pipe', 'Takes water out of the loop at the cold leg, the pipe that goes back into the reactor, and carries it to the regenerative heat exchanger.', 'That water is still about 550 °F (287.8 °C). It flows here while letdown is open. With letdown shut the pipe stands gray.', RX, '2.5.4'),
    pms3l18h7og: e('Letdown pipe', 'Takes the water that leaves the reactor loop to the volume control tank.',
      'The water has given most of its heat to the charging water in the regenerative heat exchanger. A cooler outside the containment, which is not drawn, takes the rest of the heat.', RX, '2.5.4'),
    pvChgCold: e('Charging pipe', 'Takes cold water from the charging pump to the regenerative heat exchanger inside the containment.', 'The charging pump pushes this water in against the pressure of the reactor loop. The same pump feeds the seals of the coolant pump.', RX, '2.5.1'),
    pms3l178g39: e('Charging pipe', 'Brings the charging water into the cold leg.', 'Letdown has warmed this water in the regenerative heat exchanger. With letdown shut, it is as cold here as at the pump.', RX, '2.5.1'),
    ims3x01kvp4: e('Charging Pump Suction',
      'Where the charging pump takes suction — the volume control tank and the Emergency Core Cooling System (ECCS) cross-tie.',
      'The cross-tie is why the Chemical and Volume Control System (CVCS) and safety-injection trains appear on the same panel: they share ' +
      'water sources. The branch animates only when the pump is running.', RX, '2.5.1'),

    imrmslvu2c0: e('Letdown',
      'The letdown orifices — coolant OUT of the primary. Lowers inventory and pressurizer level.',
      'Two buttons: OPEN puts letdown in service, SHUT takes it out. Flow is pressure-driven, not a ' +
      'throttled setpoint, so it tails off as Reactor Coolant System (RCS) pressure falls during a cooldown. ' +
      'OPEN with the charging pump off walks level down about 2 % a minute. The word beside Letdown reads NORMAL while letdown is ' +
      'flowing, SHUT when it is not, and ISOLATED when the automatic low-level cut has shut it for you.',
      RX, '2.5.4'),
    imrmtin8wm3: e('SHUT (letdown)',
      'Letdown out of service — no flow through the orifices.',
      'The lineup for raising level quickly, and the automatic response to a low pressurizer level ' +
      '(17 %), which isolates letdown to protect inventory. When that cut is standing, OPEN goes ' +
      'dark — the valves are shut whatever you last selected — SHUT lights white ' +
      'because shut is right at a low level, and the status word reads ISOLATED: the plant did it, not you. Press OPEN ' +
      'to line letdown back up once level is above 20 %.', RX, '2.5.4'),
    imrmtimyxef: e('OPEN (letdown)',
      'Letdown in service — coolant leaves the primary through the orifices.',
      'Normal letdown, about 11.7 gpm at full pressure. Against normal charging the Chemical and Volume ' +
      'Control System (CVCS) Inventory Control holds level; with charging in MANUAL it is a net drain, so watch it. ' +
      'A real plant picks among several orifices; this plant has one letdown flow, so one button.', RX, '2.5.4'),
    imrmsjta95r: e('Volume Control Tank',
      'This tank holds water between letdown and charging. Letdown runs into it, and the charging pump draws from it.',
      'The three readings on the tank belong to the Chemical and Volume Control System (CVCS): charging flow, letdown flow and ' +
      'seal injection flow. When charging and seal injection together are above letdown, the plant fills and pressurizer level ' +
      'rises. When they are below letdown, the plant drains and the level falls. The simulator does not calculate a level for ' +
      'this tank, so none is drawn.', RX, '2.5'),

    // ------------------------------------------------------------------- boron
    imrmtlyf64y: e('Boron Control',
      'Sets the boron concentration target — the slow reactivity control. Borate down, dilute up.',
      'Raising the target BORATES (removes reactivity, adds shutdown margin); lowering it DILUTES ' +
      '(adds reactivity). Typing a target and pressing Enter meters the change as a batch dose at about 0.05 ppm/s and ' +
      'stops itself on arrival. It needs the charging pump running to deliver. At full power dilution ' +
      'moves Tavg, not power — the reactor self-regulates back to rated.', RX, '2.5.5'),
    imrqp6avzkw: e('STOP (boron)',
      'Stops the boron dose — no dose in progress.',
      'A running dose stops here; boron concentration stays wherever it got to. The next target you ' +
      'type and Enter starts a new dose. Direct borate/dilute commands from a procedure also take the ' +
      'channel out of automatic.', RX, '2.5.5'),
    imrpq29jo7t: e('Boron target',
      'Target Reactor Coolant System (RCS) boron concentration in ppm. Type it and press Enter: the batch dose starts.',
      'This is what you ASKED for, not what is in the water — the measurement is Boron on the diagram, ' +
      'which tracks the loop continuously. Watch the two converge as a dose runs: the ' +
      'target stands still and Boron moves toward it. A real control room has no continuous boron ' +
      'display at all, so this pairing is a teaching departure from the real board, recorded in ' +
      'Simulator Physics and Simplifications.', RX, '2.5.5'),
    ims3wy5oym4: e('Boron target — status',
      'Whether a dose is running: BORATING, DILUTING, MIXING or HOLD, with the ppm remaining.',
      'The arrow figure counts down the metered ppm still to deliver. It pauses if the charging pump ' +
      'stops and resumes when it restarts — a dose is a delivery, not a timer. MIXING means the ' +
      'metering has stopped but the last of the dose is still in the volume control tank and charging ' +
      'line, reaching the loop; the figure is the ppm still to arrive. After a long dilution that ' +
      'tail takes about half an hour.', RX, '2.5.5'),
    /* The SAMPLE button's entry went with the button itself (#698, 2026-09-11) — see
     * DOC_REMOVE in pwr_board_wiring.js. It is deleted rather than left: `run_inspect`
     * reads DOC_REMOVE and fails an entry with no live item behind it. */
    ims2jva1ff5: e('Boron in the coolant',
      'Measured boron concentration in the loop, in ppm — live and continuous.',
      'This is the number the dose controller works from, shown to you as well. It lags the loop ' +
      'by about a minute of sensing time, so through a steady dilution it trails the true ' +
      'concentration by 1 to 2 ppm — close enough that the gap never decides anything. Compare it ' +
      'with the target above: target is the ask, this is the answer. A REAL control room has no ' +
      'continuous boron display and works from periodic grab samples instead; this simulator shows ' +
      'the reading deliberately, and Simulator Physics and Simplifications records why.', RX, '2.5.5'),

    // ---------------------------------------------------------- ECCS / SIT / RHR
    imrzpfd4qox: e('Safety injection — Emergency Core Cooling System (ECCS)',
      'Starts, stops or arms emergency core cooling — high and low pressure injection on one train.',
      'START and STOP are manual operation; AUTO arms the system to actuate on its own when primary ' +
      'pressure falls to about 1799 psi (12.4 MPa). Manual action takes the system out of AUTO — press AUTO to ' +
      're-arm. The pump delivers a high-head trickle at operating pressure and real volume once the ' +
      'plant is below about 653 psi (4.5 MPa).', RX, '2.7.1'),
    imrldymb837: e('START (safety injection, Emergency Core Cooling System (ECCS))',
      'Starts emergency injection by hand.',
      'Takes the system to MANUAL, which disarms the automatic actuation until you press AUTO again. ' +
      'On a small-break loss-of-coolant accident (LOCA) do not throttle injection just because pressurizer level is rising — ' +
      'check subcooling.', RX, '2.7.1'),
    imrldz0wqds: e('STOP (safety injection, Emergency Core Cooling System (ECCS))',
      'Stops emergency injection by hand.',
      'Also takes the system to MANUAL. Stopping injection with subcooling eroding is the Three Mile Island Unit 2 (TMI-2) error ' +
      /* §3.2, NOT §5.5 (#670 Phase 3). Phase 2 rewrote Manuals/08 against PWR2 and renumbered it;
       * this citation kept pointing at a section that stopped existing, and `run_inspect` has been
       * red at 55/56 ever since against a 56/56 baseline. §3.2 "What they did" is the throttling
       * this card describes. Found by the verification pass, not by the gate — the gate DID say
       * so, and nothing read it. */
      'in one button — the crew throttled injection on a rising level while the core was uncovering.', TMI, '7.1.2'),
    imrle1mc0lk: e('AUTO (safety injection, Emergency Core Cooling System (ECCS))',
      'Puts the injection pumps in AUTO: a safety injection signal starts them.',
      'START and STOP take the pumps to MAN, where a signal leaves them as you set them. AUTO is the normal lineup. ' +
      'It flashes orange while safety injection is actuated. After a reset no signal can start the pumps until the ' +
      'reactor trip is reset: then the button turns yellow and reads RESET TRIP, and the word beside Safety injection reads NO AUTO.', RX, '2.7.1'),
    ims3vqox0fc: e('Refueling Water Storage Tank',
      'This tank holds the cold borated water that the emergency core cooling pump sends into the reactor.',
      'The readings on the tank belong to the Emergency Core Cooling System (ECCS), whose pump is drawn beside it: injection flow, pump pressure and the word beside Safety injection. The simulator does not calculate a level for this ' +
      'tank, so none is drawn. One pump serves two suctions on this plant, so that word is what tells you what it is ' +
      'doing: High Pressure Injection (HPI)/Low Pressure Injection (LPI) on the injection alignment, Residual Heat Removal (RHR) when the hot-leg suction valve is open, OFF ' +
      'when it is neither.', RX, '2.7.1'),
    ims3w1cb6jc: e('Injection — flow from the Emergency Core Cooling System (ECCS)',
      'Emergency injection flow — nothing at operating pressure, more and more as the pressure falls.',
      'The pumps cannot push water in above 1390 psi (9.58 MPa), so at the operating pressure of 2235 psi (15.41 MPa) ' +
      'they run and deliver nothing. At 1000 psi (6.895 MPa) they deliver about 81 gpm (307 L/min), and below ' +
      '515 psi (3.55 MPa) 118 gpm (447 L/min). Below 215 psi (1.48 MPa) a second pump adds up to 237 gpm (897 L/min). ' +
      'A small number here means the pressure is high, not that the pump is failing. IT READS ZERO ' +
      'THROUGHOUT A SHUTDOWN COOLDOWN, BY DESIGN: this is the INJECTION gauge, a cooldown injects ' +
      'nothing, and the same pumps are meanwhile circulating the plant in their Residual Heat Removal ' +
      '(RHR) lineup, which a real board indicates separately and this one does not indicate at all. ' +
      'The word beside Safety injection is the cue — it reads RHR when that is what the train is ' +
      'doing.', RX, '2.7.1'),
    ims3w1lj7n6: e('Safety injection pump — outlet pressure, Emergency Core Cooling System (ECCS)',
      'Injection pump discharge pressure — the pump\'s head, not the plant\'s.',
      'A running pump against a closed system sits at its shutoff head. Discharge high with flow at ' +
      'zero means the pump is healthy and the plant is simply at higher pressure than it can inject ' +
      'against.', RX, '2.7.1'),
    ims3w61jjbi: e('Safety injection — State, Emergency Core Cooling System (ECCS)',
      'Which alignment the shared injection train is in: HPI, LPI, RHR or OFF.',
      'The single most useful Emergency Core Cooling System (ECCS) readout on this plant, because one ' +
      'pump serves both the injection and the shutdown-cooling suctions. High Pressure Injection (HPI) ' +
      'and Low Pressure Injection (LPI) are the two injection alignments; Residual Heat Removal (RHR) ' +
      'here means the hot-leg suction valve is open and the system is carrying decay heat, not ' +
      'injecting. NO POWER in red means the pumps are called for and have no electric power.', RX, '2.7.3'),
    pms3ytv6lm2: e('Injection and cooldown return pipe', 'Brings water into the cold leg: from the injection pump in an accident, or the cooled water of the cooldown system during a shutdown.', 'At power it is still: neither system runs, and the coolant pump alone moves the water in the cold leg.', RX, '2.7.3'),
    pvSiPump: e('Safety injection pump — Emergency Core Cooling System (ECCS)', 'The emergency injection pump. It takes cold borated water from the injection tank, which stands outside the picture.',
      'The pipe marked Injection water comes from that tank. The pump turns when injection starts, but no water moves while primary pressure is higher than the pump can reach: the word beside Injection then reads NO FLOW. Its controls are under Safety injection on the Emergency tab.', RX, '2.7.1'),
    imrobnzlha1: e('Safety injection pump — Emergency Core Cooling System (ECCS)',
      'The emergency injection pump — drawn from the refuelling water storage tank, cold.',
      'A dedicated train, not the charging pump doing double duty, which is why ECCS and charging read ' +
      'on different flow scales. Its controls are under Safety injection on the Primary inventory tab. The drawing moves when water is really flowing.', RX, '2.7.1'),

    imrppx5n1ay: e('Accumulator',
      'Passive safety injection tanks — nitrogen-pressurized borated water. No pump, no command.',
      'They inject on their own when cold-leg pressure falls below the check-valve setpoint, and stop ' +
      'when they empty. Nothing on this panel starts them; the only operator action is the isolation ' +
      'valve. The water is cold and heavily borated, so a discharge cools Tavg as well as refilling ' +
      'the plant.', RX, '2.7.2'),
    imrppyp0wfo: e('Accumulator — nitrogen pressure',
      'Cover-gas pressure in the accumulators — the driving head for passive injection.',
      'It falls as the tanks empty, because the nitrogen expands into the space the water leaves. ' +
      'It is an absolute pressure, like every pressure on this board (about 665 psi when full). ' +
      'A dash means the save predates the field rather than a pressure of zero.', RX, '2.7.2'),
    imrppztrng1: e('Accumulator — State',
      'ARMED, INJECTING or ISOLATED.',
      'ARMED is the normal standing state — lined up and waiting on pressure. ISOLATED means the ' +
      'discharge valve is shut and they cannot inject at any pressure, which is the correct lineup ' +
      'before a planned depressurization below the check-valve setpoint.', RX, '2.7.2'),
    imrpq0n2ujv: e('Accumulator — Water left',
      'How much borated water is left in the tanks, as a percentage.',
      'A finite resource: once discharged they do not refill during the event. Watching this fall is ' +
      'watching a passive system spend itself.', RX, '2.7.2'),
    imrppxt2aqd: e('Accumulator valve',
      'Motor-operated valve in series with the accumulator check valves. Normally open.',
      'Shut it before deliberately depressurizing below the check-valve setpoint on a normal cooldown, ' +
      'or the tanks will dump into a plant that does not need them. A shut valve blocks discharge at ' +
      'any pressure. The Three Mile Island scenario starts with it open. In 1979 the crew shut it during ' +
      'the first hour or so of the accident; the reports do not settle the exact time.', RX, '2.7.2'),

    ims3xf18pk8: e('RHR',
      'Residual heat removal — the shutdown cooling path. An alignment, not a separate pump.',
      /* THE NUMBERS ARE THIS PLANT'S, NOT THE RETIRED ONE'S (#701). This read "400 psi
       * (2.76 MPa)" — `emergency.rhr_valve_interlock_mpa` out of the RETIRED engine's config.
       * The shipped plant refuses at the sourced 425 psig (WTSM 5.1), which is 440 psi
       * (3.03 MPa) absolute, and `Manuals/04` §PWR-N02 has printed 440 psi all along. The
       * wiring's copy of the same pair was corrected under #524 and this one was missed —
       * two files holding one constant, one of them updated.
       * The autoclosure figure is NOT changed: PWR2's `permissive_close_psig` 585 is
       * 599.7 psia, which is the 600 psi (4.14 MPa) already written here. It reads as a
       * survivor of the same stale pair and is not one — measured, not assumed.
       * AND THERE IS NO AUTO. #453 removed the RHR ESF arm ("with nothing left to arm, an
       * AUTO button would light for a function no plant has"), the board draws no AUTO
       * button on this card, and this sentence was still teaching one. */
      'ALIGN opens the hot-leg suction valve and puts the shared train on decay-heat removal; ISOLATE ' +
      'shuts it. There is no AUTO: placing shutdown cooling in service is an operator evolution on ' +
      'this plant, as it is on a real one. Two setpoints, not one: ' +
      'the valve will not open above 440 psi (3.03 MPa), and force-closes only if pressure comes back ' +
      'up past 600 psi (4.14 MPa) — the low-pressure piping cannot take Reactor Coolant System (RCS) pressure. The gap between ' +
      'them is deliberate, so the valve does not chatter on a plant hunting around one number.', RX, '2.7.3'),
    ims3wg27iif: e('ALIGN (cooldown system, Residual Heat Removal (RHR))',
      'Opens the RHR hot-leg suction valve — puts the plant on shutdown cooling.',
      /* 440 psi, not 400 — see the RHR card's entry above (#701). */
      'Refused above the 440 psi (3.03 MPa) interlock; ' + (CARDS ? 'the button does not light.' : 'the button visibly fails to latch rather than lying about ' +
      'the lineup.') + ' Below it, aligning RHR is the step that carries the plant from Mode 4 to Cold ' +
      'Shutdown and holds it there. NOTHING ALIGNS RHR FOR YOU — placing shutdown cooling in service ' +
      'is an operator evolution, and on a real plant a deliberate, throttled one: set the heat-exchanger ' +
      'flow split low BEFORE you open this, or you shock the plant with a cooldown rate far past the limit.', RX, '2.7.3'),
    ims3xfeye1q: e('ISOLATE (cooldown system, Residual Heat Removal (RHR))',
      'Shuts the RHR suction valve — takes the train off shutdown cooling.',
      'Necessary before repressurizing: the interlock will force the valve shut anyway once you pass ' +
      '600 psi (4.14 MPa), but doing it deliberately is how a heatup starts.', RUN, '5.2'),
    ims3xu86zm5: e('Cooler flow — Residual Heat Removal (RHR) heat-exchanger split',
      'How much RHR flow goes through the heat exchanger rather than the bypass — it sets how fast the plant cools.',
      'This sets cooling rate without disturbing inventory: heat removed scales straight off this number, ' +
      'so it is a rate lever with a percent sign on it, not a valve position. Type a figure here and read ' +
      'the consequence on Cooldown rate — that pairing is what the box is for. Walk it up ' +
      'slowly: full heat-exchanger flow on a hot plant overshoots the 100 °F/h (55.6 °C/h) cooldown limit ' +
      'long before you notice.', RX, '2.7.3'),
    /* The readout that closes the loop on the box above (#700). Its numbers are the plant's own
     * constants (the alarm setpoint) and a measured noise floor, NOT copied from the retired
     * engine — `run_inspect` does not gate the figures in this copy, so they are measured here
     * and the measurement is in the commit. */
    bdRhrCooldownRate: e('Heatup or cooldown rate',
      'How fast average coolant temperature is actually moving, in degrees per hour. Negative is cooling.',
      'This is the consequence of the Cooler flow box, and it is the same signal the cooldown and ' +
      'heatup alarms watch — they annunciate at 100 °F/hr in either direction, and the working limit you ' +
      'are taught to hold is 90 °F/hr. It is a measured trend, not a calculation: it differentiates ' +
      'indicated average coolant temperature and damps the result, so it lags a change by the better part ' +
      'of a minute. It reads 0 below 4 °F/hr, because the gauge wanders that much on a plant that is ' +
      'holding steady. Read the direction and the magnitude, not the last digit.', RX, '2.7.3'),

    // -------------------------------------------------- steam generator and feed
    steamGenerator: e('Steam Generator',
      'Where primary heat becomes steam — the plant\'s heat sink and the boundary between the loops.',
      /* First, so a 1366x768 screen shows it without a scroll. MEASURED 2026-12-25, trip from full power:
       * 33.7 points at 23 s (36.6 with the cutaway), over 10 points for 105 s. */
      'For about two minutes after a trip from full power, Steam gen. level reads up to about 35 points below the water drawn here. ' +   // true on both: the old board draws the wide range (33.8 points at the lowest, over 10 for 106 s)
      'Primary water flows through the U-tubes; secondary water boils around them. The tube boundary ' +
      'is what keeps the two sides separate, and a tube rupture is what breaches it. If the primary boils, the tubes and the bowl under ' +
      'them show it: white bubbles while it flows, steam over standing water when it hardly does. Level, pressure ' +
      'and steam flow are the three numbers that say whether the heat sink is working.', ST, '3.1'),
    imrr1gwi93j: e('SG Pressure',
      'Steam generator pressure — the secondary side\'s working pressure.',
      'About 825 psi (5.69 MPa) at full power. It rises when steam demand falls (a turbine trip bottles the ' +
      'generator) and falls when demand exceeds boiling. Its saturation temperature sets how much heat ' +
      'the primary can dump into it.', ST, '3.1'),
    bdSgPress: e('Steam Generator (SG) Pressure',
      'Pressure of the steam in the generator, the same reading as Pressure under Steam dump.',
      'About 825 psi (5.69 MPa) at full power. The temperature above it is the boiling point at this pressure, so ' +
      'the two always move together.', ST, '3.1'),
    ims31ngjkf8: e('Steam flow',
      'Total main-steam-line flow, on the same scale as feed flow — everything leaving the generator.',
      'Turbine plus steam dump plus any lifted safety, not turbine flow alone. Through a turbine trip ' +
      'the turbine control valve shuts and the dump opens, and this number barely moves — which is exactly why feed ' +
      'must follow it rather than the control valve.', ST, '3.1'),

    imrqxsodu5j: e('Main feed',
      'Main feedwater control — AUTO is the three-element controller, MAN is a fixed pump speed.',
      'AUTO regulates level on three inputs: level, steam flow and feed flow. MAN holds the speed you ' +
      'set, with no level feedback at all, which is safe only while you keep feed matched to steam. ' +
      'There is no speed that is safe at every power — matching flow is about 1000 gpm (227 m³/h) at full load ' +
      'and 50 gpm (11 m³/h) at 6 %.', ST, '3.1'),
    ims89lnqmip: e('Main feed — status',
      'What the feedwater controller is doing: HOLDING, TO 65 %, NO FLOW, SAT HI/LO, ISOLATED, MANUAL or OFF.',
      'The AUTO and MAN lamps tell you WHICH mode the controller is in; this tells you whether it is ' +
      'actually regulating. HOLDING (green) means it keeps the level at 65 %. TO 65 % (green) means it is ' +
      'bringing the level there. It goes up slowly, so that the cold feedwater does not cool the reactor coolant. In every other state nobody ' +
      'looks after the level for you. NO FLOW means the controller is commanding real pump speed and the plant is delivering ' +
      'none of it — a dead feed train, not a control problem; the demand number above goes amber on ' +
      'the same fact. ISOLATED means the controller stood itself down because main feedwater shut — ' +
      'auxiliary feedwater has the generators and nobody is trimming level. SAT HI / SAT LO is the ' +
      'trap: the lamp still reads AUTO, but the pump is against a stop with no authority left to ' +
      'correct with, so level keeps going the way it is already going. Hover any feed control for ' +
      'the full sentence.', RX, '2.1'),
    bdSealInjection: e('Seal water',
      'Water the charging pump is forcing into the reactor coolant pump seals, which enters the primary.',
      'About 5 gpm (0.32 kg/s) per pump (5 gpm on this one-pump plant) flows whenever the charging pump ' +
      'is powered and the chemical and volume control system is not isolated, whatever the charging demand box above says: the box is ' +
      'what you ASKED for, this is what is arriving through the seals. It reads 0 only when the ' +
      'supply is lost (charging pump OFF, no power to it, or the chemical and volume control system isolated) — ' +
      'the case to watch, because seal injection is what keeps hot coolant out of the seals.',
      RX, '2.3'),
    bdSealInjectionLabel: e('Seal injection caption',
      'The label for the Seal water reading.',
      'See Seal water: the flow actually entering the reactor coolant pump seals, as opposed ' +
      'to the charging demand you typed.', RX, '2.3'),
    bdLetdownStatus: e('Letdown status',
      'Whether letdown is flowing: NORMAL, SHUT, or ISOLATED by the automatic low-level cut.',
      'NORMAL (green) means coolant is leaving the primary through the letdown path — which is not ' +
      'the same as an orifice being selected, because on a cold plant letdown runs through the ' +
      'residual heat removal cross-connect with both orifices out. SHUT means no flow and nothing ' +
      'holding it shut but your own lineup. ISOLATED is the one to know: pressurizer level reached ' +
      'the 17 % low-level cut, the plant shut letdown to stop the drain, and it also shed the ' +
      'pressurizer heaters. While that stands OPEN goes dark and SHUT lights white, because shut is ' +
      'right at a low level. Press ' +
      'OPEN to line back up once level is above 20 %.', RX, '2.5.4'),
    // (A `bdRodStatus` entry stood here for the #306 rod status word, removed 2026-08-03 as
    // redundant against the IN-OUT lamps. This file is a THIRD independent copy of the
    // board's meaning — an orphan entry here describes an item nobody can click, which is
    // the rot `run_inspect` exists to catch, so it goes out with the item.)
    bdTrefDev: e('ΔREF — coolant temperature minus target',
      'How far average coolant temperature (Tavg) sits above (+) or below (−) its programmed value for this load (Tref).',
      'The plant has a temperature PROGRAM: the reference (Tref) slides from 547 °F with no load to ' +
      '580 °F at full load, set by turbine load. You move the rods to bring Tavg back to Tref, and the ' +
      'steam dump opens when Tavg runs above it, so this number is what both you and the dump are acting on. Zero means ' +
      'the plant is on program. Positive means the coolant is hotter than the program wants — after a ' +
      'load cut, for example, Tavg stays about 10 °F above Tref until you insert rods or borate. ' +
      'It turns amber more than about 1.4 °F off program, the band an operator holds Tavg inside. ' +
      'Tavg is the indicated value, so a failed Tavg transmitter moves this number with it.', RX, '2.2.3'),
    bdDtMargin: e('Margin to trip',
      'Loop ΔT left before the nearer of the two core-protection trips, and which trip. MGN means margin: distance to the trip, not ΔT.',
      'The reactor has two trips computed from the temperature RISE across the core rather than from ' +
      'any single reading: Overtemperature ΔT (OTΔT) protects against departure from nucleate boiling, Overpower ΔT (OPΔT) against ' +
      'excessive heat rate in the fuel. Neither has a fixed setpoint — the trip line MOVES with ' +
      'average temperature and with reactor coolant pressure, so the same ΔT can be perfectly safe at ' +
      'one condition and a trip at another. That is exactly what no single-parameter gauge can show ' +
      'you, and it is why this number exists: it is the distance to whichever line is closer, so if it ' +
      'falls while ΔT holds steady, the LIMIT moved toward you. The name tells you which one is ' +
      'binding, and that is the diagnosis — OTΔT closing means you are heading toward boiling in the ' +
      'hot channel, OPΔT closing means the core is simply making more heat than it is rated for. It ' +
      'turns amber at the ROD STOP line, three percent out, where the plant refuses to withdraw rods ' +
      'any further and lights OTΔT or OPΔT ROD STOP on Panel A; insertion always works. Neither trip ' +
      'can be blocked.', ST, '3.1'),
    imrsgjmrjfg: e('AUTO (feed)',
      'Engages the three-element feedwater controller.',
      'It regulates to the programmed level — 65 %, the plant\'s normal operating point — walking ' +
      'there gently from wherever level is when you engage it, which is what a real three-element ' +
      'controller does. To hold a different level on purpose, use MAN and match feed to steam ' +
      'yourself. This is the free-play default and the plant\'s real level backbone.', RX, '2.1'),
    imrsgjuh7l0: e('MAN (feed)',
      'Feed pump runs at the speed you set — no level feedback.',
      'A fixed-demand device: it does exactly what you asked and nothing else. Set it to match steam ' +
      'flow and level holds indefinitely; set it wrong and level ramps to a trip in whichever ' +
      'direction the error points.', ST, '3.1'),
    imrsgjwq1q0: e('OFF (feed)',
      'Stops main feedwater.',
      'Level then falls at whatever rate the generator is boiling. Auxiliary Feedwater (AFW) is the backup path: at ' +
      'power its loss-of-feed-flow start brings it in almost at once when the flow collapses, and ' +
      'the 17 % low-low level backstop is the same signal that scrams the reactor — one signal ' +
      'for both, as in the real plant. Both need the AFW arm in AUTO.', ST, '3.1'),
    bdMfwRestore: e('RESTORE (main feedwater)',
      'Re-opens main feedwater after an automatic isolation. Lit while feed is isolated.',
      'Three signals isolate main feed automatically: a reactor trip with Tavg low, steam generator ' +
      'level high, and safety injection. Any of them latches the isolation, and Auxiliary Feedwater (AFW) becomes the only ' +
      'feed path — Main feed reads ISOLATED. This button is the operator\'s way back, and it ' +
      'is REFUSED while the signal that closed the valves is still present; the plant will tell you ' +
      'so. After a trip, that usually means resetting the reactor protection system first, which is ' +
      'what clears the trip half of the low-Tavg signal. Restoring full feed into a generator that ' +
      'is already recovering will overfill it and isolate you again at 90 % level.', ST, '3.1'),
    imro8xhy2me: e('Feed by hand',
      'MANUAL: commanded feed pump speed. AUTO: measured feed flow. 0–1200 gpm (0–273 m³/h). Typing takes feed to MANUAL.',
      'The scale is pump speed expressed as flow: 1200 gpm (273 m³/h) is 120 % speed. Arrows step by 20 gpm (4.5 m³/h). ' +
      'Compare your setting against the Steam flow reading — matching them is what stops ' +
      'level moving. In MANUAL this number is a DEMAND, not a measurement: when it goes amber, the plant is ' +
      'delivering none of it (dead feed train — the Feed flow reading has the truth). ' +
      'In AUTO the controller sets the demand and the box shows the measured Feed flow instead; a dead ' +
      'feed train reads near 0 gpm there, still in amber, and Main feed reads NO FLOW.', ST, '3.1'),
    imrsgkz4lq0: e('Feed flow',
      'MEASURED feedwater flow — what is actually reaching the generator.',
      'Not pump demand. Through a feed pump trip the demand stays where you left it while this falls ' +
      'to zero, and that divergence is the point of having both numbers.', ST, '3.1'),
    ims3wm0d0bu: e('Steam flow',
      'Total steam leaving the generator, on the same scale as feed flow.',
      'Shown with Feed flow so matching them in MANUAL is a visual comparison rather ' +
      'than arithmetic. Feed below steam means level is falling, whatever level currently reads.', ST, '3.1'),
    imrobph7xrq: e('Feed Pump',
      'The main feedwater pump — secondary-side water back into the generator.',
      'Its speed is what the Main feed keys command. The water reaches it already warm, from the feedwater heater.', ST, '3.1'),
    ims31q71cmu: e('Feedwater Junction',
      'Where main feed and auxiliary feed join on the way to the generator.',
      'Two separate trains, one line into the generator. The Auxiliary Feedwater (AFW) branch animates only when AFW is ' +
      'actually delivering — pumps running behind a shut block valve deliver nothing.', ST, '3.2'),

    imrmssto6d: e('Auxiliary feed — Auxiliary Feedwater (AFW)',
      'The emergency feed path — starts, stops or arms AFW to the steam generator.',
      'AFW is the heat sink of last resort after main feed is lost. The pumps start by themselves on low-low SG ' +
      'level (17 % of narrow range) while AUTO is lit; STOP stops them and turns that start off. It delivers far less than main ' +
      'feed — enough to remove decay heat, not enough to run the plant. How much of that flow reaches ' +
      'the generator is the flow control valves\' business, and on this board they are the automation ' +
      'channel\'s, not yours: it holds narrow-range level in a band. Your levers are STOP and AUTO.',
      ST, '3.2'),
    /* START (AFW) and the AFW THROTTLE box were REMOVED from the board at #591 item 2 (owner
     * ruling) — their entries go with them. `run_inspect` fails on an entry whose item is not
     * on the board, which is what caught these: a Scanner description for a control nobody can
     * point at is copy that can never be read. */
    imrmssoa137: e('STOP (auxiliary feed, Auxiliary Feedwater (AFW))',
      'Stops BOTH auxiliary feed pumps and turns off their automatic start. State reads SECURED.',
      'While STOP is lit nothing starts the pumps: not low-low steam generator level, not a safety ' +
      'injection, not a loss of main feed or of offsite power. In Modes 1 to 3 the button is red, because ' +
      'the plant needs that start; in Modes 4 and 5 it is white, because residual heat removal carries ' +
      'the heat. It works the turbine-driven pump as well as the motor-driven one. If a safety injection is standing, it will refuse and say so: an SI ' +
      'signal is itself an aux feed start, so secure the injection first.', ST, '3.2'),
    imrmssr9ihq: e('AUTO (auxiliary feed, Auxiliary Feedwater (AFW))',
      'Lets the aux feed pumps start by themselves. Lit whenever that start is on.',
      'The pumps then start on low-low steam generator level, a safety injection, loss of main feed ' +
      'above 5 % power, loss of offsite power, or a reactor trip with low Tavg. With main feed in service a ' +
      'press starts nothing, and a pump you started goes back to STANDBY. With main feed off, a press ' +
      'also starts the motor-driven pump, as in Hot Standby: its level hold lets water in only while ' +
      'steam generator level is below 38 %.', ST, '3.2'),
    ims2k81zwi8: e('Auxiliary feed pumps — Auxiliary Feedwater (AFW)',
      'Water for the steam generator when main feedwater is lost. The plant has two of these pumps; one needs no electricity.',
      'The wheel turns when either pump runs. The panel below shows the flow and the discharge pressure. Read them together. High pressure with no flow means a pump is running against a shut valve. ' +
      'At Three Mile Island Unit 2 the valves behind its auxiliary feed pumps were shut: the lamps said the pumps ran, and no water reached the steam generators.', TMI, '7.1.3'),
    imrmstovyli: e('Auxiliary feed — flow, Auxiliary Feedwater (AFW)',
      'Measured auxiliary feed flow — what AFW is actually delivering.',
      'The honest number in the AFW system: it reads what is being delivered, not what was demanded. ' +
      'If this is zero with the pump running, water is not reaching the generator.', ST, '3.2'),
    imrmsu1bl4r: e('Auxiliary feed — pump pressure, Auxiliary Feedwater (AFW)',
      'AFW pump discharge pressure — read it against the Auxiliary feed flow, never alone.',
      'A pump with nowhere to send water pins at its shutoff head — 1204 psia (8.3 MPa). High discharge ' +
      'with zero flow is the signature of a shut block valve, and it is also the ordinary ' +
      'post-trip picture once the level controller throttles the valve shut.', ST, '3.2'),
    ims3xw3vue6: e('Auxiliary feed — State, Auxiliary Feedwater (AFW)',
      'RUNNING, HOLDING, STANDBY or SECURED.',
      'HOLDING means a pump is running and the AUTO level hold is keeping its valve shut (level above ' +
      'the hold band), so FLOW reads 0 on purpose. With the level hold out of service it reads RUNNING instead. ' +
      'RUNNING reads pump demand, not delivery — deliberately, because that is the divergence the ' +
      'Three Mile Island Unit 2 (TMI-2) lesson turns on. STANDBY means armed and waiting for a low-level signal; SECURED means ' +
      'stopped and disarmed.', TMI, '7.1.3'),
    imrpp2g2m8k: e('Auxiliary feed valve — Auxiliary Feedwater (AFW)',
      'The AFW discharge valve — independent of the pump start/stop buttons.',
      'Shut it with the pumps running and you recreate Three Mile Island Unit 2 (TMI-2): run lights on, discharge pressure at ' +
      'shutoff, and no water reaching the generator. It is the valve the 1979 crew found closed eight ' +
      'minutes into the accident.', TMI, '7.1.1'),

    // -------------------------------------------------------- steam and turbine
    imrpp99kx2y: e('Main steam valve (MSIV)',
      'Main steam isolation valve — the steam path from generator to turbine and dump.',
      'Open is the normal lineup. Closing it cuts the steam off: the turbine trips, and pressure in the steam generator rises until its safety valves let the steam out to the air. ' +
      'If feedwater is lost too, the level can fall until the reactor trips. It stops a break in the steam line after the valve. A break between the steam generator ' +
      'and the valve cannot be shut off on this plant. It asks CONFIRM? before it closes.' + (CARDS ? ' In the drawing a flap hangs from a hinge at the top. The cylinder underneath turns it by a lever ' +
      'that is not drawn: air, in blue, holds the flap up, and without the air it drops shut.' : ''), ST, '3.1'),
    // --- ADV (#371) — the condenser-independent steam path -------------------
    // ---- indications authored in the 2026-08-05 diagram (#371) --------------
    // the ADV branch hardware, and the two header tees the 2026-08-05 diagram added
    imsgu6qi776: e('Steam to air valve (atmospheric dump)',
      'The relief valve on the main steam pipe. It lets steam out to the air.',
      'It sits on the steam-generator side of the isolation valve, so it keeps working when the ' +
      'main steam line is isolated and when the condenser is gone. It opens part way or all the way: the disc ' +
      'rises off its seat and the plume grows as it opens. Steam leaving here is heat leaving the plant, and ' +
      'water leaving the steam generator, which feed has to make up. Its keys are under Steam to air on the Secondary tab.', ST, '3.3'),
    pvSgSafe: e('Steam safety (steam generator safety valve)',
      'A spring-loaded valve on the main steam pipe, the last protection of the steam generator against too much pressure.',
      'A strong spring holds it shut. At 1099 psi (7.58 MPa) the steam lifts it by itself and blows out to the air. It shuts again at 1063 psi (7.33 MPa). ' +
      'The plant has four of these valves and the drawing shows one for all of them: the other three open at 1155 psi (7.96 MPa). While one is open the ' +
      'spring in the drawing is short and blue, and steam leaves the pipe beside it. It has no control. It stands before the main steam valve, so it still works ' +
      'while that valve is shut. The steam it lets out is water lost from the steam generator, and feed has to replace it.', ST, '3.3'),
    // --- the OPEN / CLOSE button beside each valve the player can work (owner, 2026-12-23)
    bdVlvPorv: e('Relief valve: OPEN / CLOSE',
      'Opens or closes the power-operated relief valve (PORV). The word on it is what a press does.',
      'It reads CLOSE while the valve is indicated open and OPEN while it is indicated shut. ' +
      (CARDS ? TABBED : CUTAWAY ? 'A click on the valve itself closes it if it is drawn open and opens it if it is drawn shut. '
        : 'A click on the valve itself does the same. ') +
      'The indication is the commanded position: a valve that has stuck open can still offer you OPEN.', RX, '2.4.1'),
    bdVlvBlock: e('Block valve: OPEN / CLOSE',
      'Opens or closes the block valve upstream of the power-operated relief valve (PORV). The word on it is what a press does.',
      'Closing it stops the flow through the relief line, even with the PORV stuck open.' + (CARDS ? ' ' + TABBED.trim() : ' A click on the valve itself does the same.'), RX, '2.4.1'),
    bdVlvAccum: e('Accumulator valve: OPEN / CLOSE',
      'Opens or closes the accumulator isolation valve. The word on it is what a press does.',
      'Above 1600 psig (11.0 MPa) the valve has no power and a press is refused.' + (CARDS ? ' ' + TABBED.trim() : ' A click on the valve itself does the same.'), RX, '2.7.2'),
    bdVlvAfw: e('Auxiliary feed valve: OPEN / CLOSE',
      'Opens or closes the auxiliary feedwater (AFW) block valve. The word on it is what a press does.',
      'With this valve shut the auxiliary feed pumps run and no water reaches the steam generator.' + (CARDS ? ' ' + TABBED.trim() : ' A click on the valve itself does the same.'), TMI, '7.1.1'),
    bdVlvMsiv: e('Main steam valve: OPEN / CLOSE',
      'Opens or closes the main steam isolation valve (MSIV). The word on it is what a press does.',
      'Closing takes two presses, because it trips the turbine and the reactor. After the first press the button turns yellow and reads ' +
      'CONFIRM? for 3 seconds. Press again in that time to close the valve. Opening takes one press.', ST, '3.1'),
    imsgu622dld: e('Main Steam Tee (generator side)',
      'Splits generator steam between the isolation valve and the atmospheric dump.',
      'Everything upstream of the isolation valve. Shutting the isolation valve dead-ends the ' +
      'left leg and leaves this tee feeding the atmospheric dump only.', ST, '3.3'),
    imsgu024ehh: e('Main Steam Tee (turbine side)',
      'Splits main steam between the turbine and the condenser dump.',
      'Everything downstream of the isolation valve. Both legs die when the valve shuts, which ' +
      'is why an isolated generator has only its safeties and the atmospheric dump.', ST, '3.3'),
    imsguptyg16: e('Steam to air — valve position',
      'How far the atmospheric dump valve is open, in per cent.',
      'This is the valve on the steam-generator side of the isolation valve — the one that vents ' +
      'to atmosphere. It reads position, not demand. At zero it is seated and nothing is leaving ' +
      'the plant.', ST, '3.3'),
    imsgunuyvon: e('Steam dump — valve position',
      'How far the turbine-bypass dump valve is open, in per cent.',
      'The dump that discharges to the condenser, downstream of the isolation valve. It goes to ' +
      'zero whenever the condenser is unavailable, which is exactly when the atmospheric dump ' +
      'becomes your only steam path.', ST, '3.3'),
    imsgupfprkp: e('Steam to the turbine',
      'Steam admitted to the turbine, as a percentage of rated flow.',
      'Follows the turbine control valve. It falls to zero on a turbine trip or an isolation, ' +
      'while total generator output can still be leaving through the dumps.', ST, '3.3'),
    imsgt98wjjc: e('Steam temperature',
      'Saturation temperature of the steam in the generator.',
      'Derived from steam pressure — the secondary is saturated, so pressure and temperature ' +
      'are one measurement in two units. Watching it fall is watching a cooldown happen.', RX, '2.6'),
    imsgti1p0rm: e('Charging Flow',
      'Chemical and volume control system make-up flow into the reactor coolant system.',
      'The make-up half of the inventory balance. A charging flow that climbs on its own means ' +
      'the level controller is chasing something — usually a leak.', RX, '2.3'),
    imsgti0gnpf: e('Letdown Flow',
      'Chemical and volume control system letdown flow out of the reactor coolant system.',
      'The removal half of the inventory balance, set by which letdown orifices are open. It ' +
      'isolates automatically at low pressurizer level.', RX, '2.3'),
    imsgt1ebv1d: e('Atmospheric Dump Valves (ADV)',
      'Vents steam straight to atmosphere — the cooldown path that does not need the condenser.',
      'The turbine bypass dumps to the condenser and dies with it. These valves vent outside instead, ' +
      'sit upstream of the isolation valve, and work whether the condenser is there or not. They ship ' +
      'in AUTO, which holds a bottled generator at the ADV setpoint instead of parking it on the code ' +
      'safeties — but that caps pressure, it does not cool the plant. After a loss of vacuum or a ' +
      'blackout, opening the valves with MAN is what starts a cooldown.', ST, '3.3'),
    bdAdvAuto: e('AUTO (steam to air)',
      'ADV opens when Steam Generator (SG) pressure passes its fixed 1040 psig (7.27 MPa absolute) setpoint.',
      'Relief only: it caps a bottled generator below the code safeties, it does not cool the plant. ' +
      'The setpoint is a plant constant; to walk a cooldown down without a condenser, press MAN and ' +
      'set a position.', ST, '3.3'),
    bdAdvClose: e('CLOSE (steam to air)',
      'Shuts the atmospheric dump valves and holds them shut until you press AUTO or MAN.',
      'With the valves shut the plant behaves exactly as it did before they existed — the code ' +
      'safeties are the only relief on a bottled generator. Shut them when the cooldown is done or ' +
      'when the rate needs arresting.', ST, '3.3'),
    bdAdvSp: e('Opens at (steam to air)',
      'In AUTO or CLOSE: the 1040 psig (7.27 MPa absolute) automatic setpoint, fixed. In MAN: the valve position you ask for, 0-100 %.',
      'The automatic setpoint is a plant constant, so the box is dark until you press MAN. Then it ' +
      'takes a position (the caption reads POS 0-100 %). In MAN the automatic relief stays in parallel: if ' +
      'steam pressure climbs past 1040 psig the valve opens further than your position, never less. ' +
      'Opening it cools the plant through the steam generator; watch the cooldown rate.', ST, '3.3'),
    bdAdvMan: e('MAN (steam to air)',
      'Manual position control: the box above becomes the valve position, 0-100 %.',
      'Remote-manual ADV operation is how a cooldown is paced without a condenser (Ginna Tech Spec ' +
      'Bases B 3.7.4). Pressing MAN starts from where the valve already is. AUTO or CLOSE returns ' +
      'the manual demand to zero.', ST, '3.3'),
    bdAdvPct: e('Steam to air — valve position',
      'How far the atmospheric dump valves are open, in per cent.',
      'Reads the valve position, not the demand. At zero the valves are seated and nothing is venting ' +
      'to atmosphere.', ST, '3.3'),
    imrop5ouw7h: e('Steam dump',
      'Dumps steam straight to the condenser, bypassing the turbine — the secondary heat sink.',
      'AUTO holds SG pressure at the dump setpoint; CLOSE shuts it. The dump is what ' +
      'carries the plant after a turbine trip, and lowering its setpoint is how you cool the primary ' +
      'through the steam generator on a controlled cooldown.', ST, '3.3'),
    imrppqg6mcc: e('AUTO (steam dump)',
      'Picks the dump mode when pressed: STM PRESS with the turbine tripped, TAVG with it on line.',
      'STM PRESS holds Steam Generator (SG) pressure at the dump setpoint; in TAVG the dump stays shut ' +
      'unless a load cut of more than 10 % armed it, or the turbine trips. The status line shows which. ' +
      'Green means it is doing its job, and that includes holding temperature after a turbine trip. It turns ' +
      'YELLOW with the turbine on line in STM PRESS, or while ARMED with the dump shut: press it to go back to TAVG. ' +
      'It is also yellow when the condenser is lost, because the dump cannot open; a press does not fix that. ' +
      'It is also the reset: a load cut of more than 10 % arms the dump, the status reads ARMED, and it ' +
      'stays armed until you press AUTO; wait about 3 minutes after the cut, or the press does nothing. ' +
      'Insert rods first: reset with the coolant still hot and the dump ' +
      'shuts, so steam pressure climbs to the safeties. MAN reopens it. ' +
      'At power the generator sits about 825 psi (5.69 MPa) against a setpoint near 1020 psi (7.03 MPa), which is why the ' +
      'dump is shut: there is nothing to relieve. Drop the setpoint below actual pressure and it ' +
      'opens. A lowered setpoint is a target: the dump walks the pressure it holds down to it at ' +
      'about 60 °F/hr (33.3 °C/hr) of cooling, never in one jump; the status reads RAMPING until it ' +
      'arrives.', ST, '3.3'),
    imrppquqg16: e('MAN (steam dump)',
      'Manual position: the Dump setting box becomes the dump valve position, 0-100 %.',
      'The steam-pressure controller\'s manual station: you set the opening, nothing paces it. A ' +
      'small opening cools fast — 20 % at hot standby measured about 110 °F (61.1 °C) in 10 minutes, ' +
      'far past the 100 °F/hr limit, and the boiling-off level tripped the reactor on low-low steam ' +
      'generator level after about 6 minutes; at full power the same 20 % pulls reactor power up about ' +
      '5 %. It needs condenser vacuum (C-9): without it the valves stay shut and the status reads ' +
      'NO VACUUM. Pressing MAN starts from the present position; AUTO or CLOSE zeroes the demand.', ST, '3.3'),
    imrppqxggbj: e('CLOSE (steam dump)',
      'Shuts the dump manually.',
      'Stops secondary heat removal through the bypass path. On a plant with the turbine offline, ' +
      'closing the dump with no other sink is how Steam Generator (SG) pressure climbs to the safeties.', ST, '3.3'),
    ims31tq7mgc: e('Dump setting',
      'Steam pressure AUTO holds (ramps ~60 °F/hr); valve % in MAN; dark in TAVG.',
      'In steam-pressure mode this is the steam pressure the AUTO dump holds. In MAN it is the dump ' +
      'valve position, 0-100 %. In TAVG mode the box is dark: that controller never reads it. ' +
      'The cooldown handle: lower it and the dump vents the generator, pulling primary temperature ' +
      'down through the tubes; raise it back toward the no-load point on a heatup. A lowered value ' +
      'is a target the dump approaches at about 60 °F/hr (33.3 °C/hr) of cooling; a raised one takes ' +
      'effect at once. The engine clamps the entry into the steam generator (SG) safety band.', RX, '2.7.3'),
    imrppq5r7kw: e('Steam dump — what it Holds',
      'STM PRESS, RAMPING, TAVG, ARMED, MAN n%, NO VACUUM, NO CIRC WTR, LO TAVG or CLOSED.',
      'STM PRESS means AUTO is holding steam pressure at the dump setpoint (turbine off). RAMPING means ' +
      'AUTO is still walking steam pressure down to a lowered setpoint with the dump open, about 60 °F/hr (33.3 °C/hr) ' +
      'of cooling, and reads STM PRESS once it arrives, or while something else is cooling the plant faster and ' +
      'the dump has nothing to vent. TAVG means the ' +
      'turbine is on line and the dump stays shut unless a load cut of more than 10 % arms it, or the turbine ' +
      'trips; the Dump setting box is dark then. ARMED means such a cut has armed it: it opens if the ' +
      'coolant runs hot, until AUTO resets it. MAN n% is ' +
      'the manual position you set with MAN. NO VACUUM means the condenser interlock (C-9) is holding the dump shut, ' +
      'in AUTO or MAN, because the condenser has lost its vacuum; NO CIRC WTR means the same with no circulating-water ' +
      'pump running. Either outranks LO TAVG. LO TAVG means the plant has cooled below 543 °F (283.9 °C) and the ' +
      'low-low temperature interlock (P-12) is holding the dump shut until it warms. CLOSED means CLOSE is pressed and the dump ' +
      'stays shut, whatever pressure does.', ST, '3.3'),
    imrprmm4u5q: e('Steam dump valve',
      'The bypass valve itself — steam from the main line to the condenser.',
      'Position follows the dump command. Its schematic fills and animates only when it is actually ' +
      'passing steam.', ST, '3.3'),
    imrr45syy4v: e('Turbine control valve',
      'The turbine control valve, also called the governor valve: how much steam the turbine is allowed to take.',
      'Position follows the turbine\'s load command until the valve is wide open; past that the turbine ' +
      'can take no more steam at this pressure and its output falls short of the load target. ' +
      'A tripped or unloaded turbine shuts it to a crack, so ' +
      'the inlet line goes still even though the valve is not fully closed.', ST, '3.4.2'),

    imro8k5pzem: e('Turbine-Generator',
      'The load station: LATCH, TRIP and UNLOAD, plus the MWe target the machine holds.',
      'LATCH and TRIP are the two states of the machine itself — tripped means the stop valves are ' +
      'shut and it takes a deliberate LATCH, with every trip cause cleared, to get back. UNLOAD is ' +
      'the third thing and is not a state at all: it walks the MWe target to zero and leaves the ' +
      'machine latched and rolling, which is how you come off line on purpose. Load target is the ' +
      'box below.', ST, '3.4.1'),
    imro8ktzs3u: e('LATCH (turbine)',
      'Latches the turbine back up after a trip — the way back onto the grid.',
      'Latched and tripped are the two states of the machine, and this is the operator action ' +
      'that moves it from one to the other. It will REFUSE, and say why, while anything is still ' +
      'holding the trip: the reactor trip latched, the main steam isolation valve shut, both main ' +
      'feed pumps gone, the condenser unavailable, or the high-high level isolation standing. ' +
      'That refusal is the useful part — the recipe after a scram is reset the protection, latch ' +
      'the turbine, set a load target, in that order. Latching does not by itself make power: the ' +
      'reactor has to be making steam.', ST, '3.4.1'),
    imro8lddxi: e('TRIP (turbine)',
      'Trips the turbine by hand — shuts the stop valves and drops load.',
      'The deliberate version of what the plant does for you on a reactor trip, a lost condenser, ' +
      'a shut main steam isolation valve, loss of both feed pumps, or high-high generator level. ' +
      'It does not trip the reactor itself: the core keeps making heat and the steam dumps take what ' +
      'they can, so from full power pressure opens the relief valve, then trips the reactor.', ST, '3.4.1'),
    imro8len0oi: e('UNLOAD (generator)',
      'Takes the whole load off the turbine at once. The turbine keeps turning and stays ready, so this is not a trip.',
      'UNLOAD sets the load to zero in one move. The steam dump then has to take the reactor\'s heat. From full power it cannot take it fast enough, and high pressure ' +
      'trips the reactor in about 8 seconds, so lower the load in steps with the Load box first. To come back, type a number in Load. TRIP is different: it shuts the turbine\'s steam valves, ' +
      'and you need LATCH before the turbine takes steam again. The lamp is lit while the load is set to zero.',
      ST, '3.4.1'),
    imro8rmka2y: e('Load',
      'Electrical load target in MWe, up to about 100 MWe rated. The plant will drive this number down itself if the core gets close to a ΔT limit.',
      'Setting a target forces MANUAL mode. Raise load before, or together with, adding reactivity — ' +
      'load and reactor power have to move together, or the water temperature drifts away from the temperature that fits the load. ' +
      'AND THE PLANT CAN MOVE THIS NUMBER WITHOUT YOU: if the core ΔT margin falls to the rod stop, ' +
      'a turbine runback starts walking load down and keeps walking it down until the margin ' +
      'recovers — so if you see the target falling on its own, check Margin to trip under Trips on the Reactor tab ' +
      'and the Overtemperature / Overpower ΔT (OTΔT / OPΔT) ROD STOP annunciators. It is not reducing reactor power directly; it is ' +
      'reducing Load, and the reactor follows the load down on its own through the moderator ' +
      'coefficient. That is why it works, and also why it is not instant. Type a higher number and ' +
      'it will be walked back down while the condition stands — fix the condition, not the number.', ST, '3.4.1'),
    bdLoadRate: e('Load rate',
      'How fast the load moves to the number you typed in Load, in MWe per minute, up and down. It starts at 2, the number the procedures use.',
      'Load says where; Load rate says how fast. Type a number and press Enter; the arrows move it 1 MWe/min. ' +
      'When the load falls by 5 MWe a minute or less, the steam dump stays shut, and the reactor follows part of the way by itself, to about 75 MWe. Boron and the rods do the rest, and boron is slow: at 2 it can keep up. ' +
      'When the load falls faster than 5, the plant makes the steam dump ready to open (it then reads ARMED), and the dump opens. ' +
      'From low power a fast RAISE can empty the pressurizer. The ceiling, 200 MWe/min, stands for how fast the turbine valves can move. ' +
      'UNLOAD and TRIP do not use this rate: they take the load off at once.', ST, '3.4.1'),
    turbineGenerator: e('Turbine and Generator',
      'Steam turbine driving the generator — where thermal power becomes electrical power.',
      'Steam admitted through the turbine control valve turns the rotor; the generator converts that to ' +
      'megawatts on the grid. Blade motion tracks shaft speed (~1800 rpm when synchronized), so after ' +
      'a trip or planned offline you can watch it coast down rather than freeze.' +
      (CARDS ? ' Steam enters the high-pressure part in the middle and leaves it at both ends, up into the drum above. The drum (moisture separator reheater) ' +
      'dries the steam and heats it again before the low-pressure turbine, because water drops would damage the blades. The steam needs about 5 seconds ' +
      'to fill or empty the drum, so the low-pressure part follows a load change that much later. A real plant has several of these drums; here one stands for all.' : ''), ST, '3.4'),
    bdTurbRpm: e('Turbine Speed',
      'How fast the turbine and generator shaft is turning, in revolutions per minute.',
      'The generator turns in step with the grid, so this holds 1800 rpm whenever the plant is making power. After a turbine trip ' +
      'the steam is shut off and you can watch the shaft slow down.', ST, '3.4'),
    imrppeh5hkb: e('Output',
      'Gross electrical output in MWe.',
      'The plant\'s product, and the honest measure of how much heat the secondary side is removing. ' +
      'It is also the number the grid sees, so a load rejection is this number going away suddenly.', ST, '3.4.2'),
    imrppej8ulo: e('Control valve',
      'How far the turbine control valve, also called the governor valve, is open, 0–100 %.',
      'The turbine\'s throttle. It shuts on a trip and opens to take load; watching it against steam ' +
      'flow tells you whether the turbine or the dump is carrying the generator. About 95 % at full ' +
      'power; pinned at 100 % with MWe below the target means low steam pressure is limiting the turbine.', ST, '3.4.2'),

    // ------------------------------------------------------------- condenser
    condenser: e('Condenser',
      'Turns turbine steam back to water under vacuum. The scale is the hotwell level, 0 to 100 %; below about 5 % the feed pumps lose suction.',
      'The vacuum is what makes the turbine efficient: the lower the backpressure, the more work the ' +
      'steam does. Warmer circulating water means less vacuum and fewer MWe from the same steam. Losing vacuum trips the turbine. The water collects in the hotwell at the bottom, which main feed draws from. ' +
      'The bracket on the scale is the normal band, between the hotwell low and high alarms. Level falls when steam leaves the plant ' +
      'instead of coming back: the safeties, the atmospheric dump or a break. Empty, it stops main feed.', ST, '3.5'),
    imrqzuhzre3: e('Condenser Vacuum',
      'Condenser vacuum — turbine backpressure.',
      'Deep vacuum is healthy. It degrades when circulating water warms or cooling is lost, and the ' +
      'turbine trips at the low-vacuum setpoint. It is also a slow instrument — about a 5-second lag.', ST, '3.5'),
    ims3v3lpw5v: e('Condenser Cooling',
      'Circulating water temperature and the vacuum it produces.',
      'Paired deliberately: circulating-water temperature is the variable that MOVES vacuum. Warmer ' +
      'water means the condenser can only pull down to a warmer saturation, so vacuum falls ' +
      'and the turbine trip gets closer. Output falls too: at full power, 85 °F (29.4 °C) water costs ' +
      'about 6 MWe, with the reactor unchanged.', ST, '3.5'),
    ims3v42jghn: e('Cooling water — inlet temperature',
      'Sets how cold the water entering the condenser is.',
      'Raise it and vacuum falls: MWe drops within a minute and the low-vacuum turbine trip gets closer. The turbine control valve holds steam flow, so reactor power stays put. ' +
      'Residual Heat Removal (RHR) cooling does not read this water. It is the one number here that represents the weather.', ST, '3.5'),
    ims3xp168iy: e('Condenser Vacuum',
      'Condenser vacuum, and the water temperature that drives it.',
      'The same instrument as on the condenser itself, repeated here so cause and effect sit together ' +
      'in one place.', ST, '3.5'),
    coolingTower: e('Cooling Tower',
      'Rejects the plant\'s waste heat to atmosphere — the end of the line for every joule.',
      'Roughly two thirds of the reactor\'s thermal power leaves here rather than through the ' +
      'generator; that is thermodynamics, not inefficiency in this plant. The plume follows heat ' +
      'load.', ST, '3.5'),
    imrqvzbd9hd: e('Condensate Pump',
      'Takes suction on the condenser hotwell and returns water to the feed train.',
      'The first pump in the secondary loop\'s return path. It has no board control — it runs with the ' +
      'plant. When the hotwell is nearly empty (below about 5 %) it starts to lose suction: bubbles show in the wheel, more as the level drops. Close to empty, its flow falls.', ST, '3.5'),
    imrqrnclhn: e('Condensate Polisher',
      'Cleans condensate before it returns to the steam generator.',
      'Secondary chemistry protects the steam generator tubes from corrosion. There is no polisher ' +
      'model here, so the readout reports the one thing that IS modelled — whether condensate is ' +
      'flowing through it.', ST, '3.5'),
    imrqrouhrdr: e('Polisher Status',
      'IN SERVICE with condensate flowing through it, STANDBY without. FAILED in the Three Mile Island scenario, once the accident starts.',
      'Deliberately not a resin-condition readout: the plant does not model polisher chemistry, and a ' +
      'hard-coded NORMAL would be an instrument that cannot ever tell you anything.', ST, '3.5'),

    // ------------------------------------------------- vital parameter tile strip
    ims2immk7ks: e('Coolant temp — average',
      'Tavg — the average of hot and cold leg. The plant\'s thermal state in one number. The line shows the last 10 minutes.',
      'Tavg is programmed against load: it is what the rod controller holds and what tells you ' +
      'whether reactor power and turbine load are matched. The coloured bands behind the trace are ' +
      'the live alarm and trip setpoints, so the gauge agrees with the annunciator.', RX, '2.3'),
    ims2immsvn6: e('Primary pressure',
      'Reactor Coolant System (RCS) pressure — normally about 2235 psi (15.41 MPa) at power. The line shows the last 10 minutes.',
      'Pressure keeps the coolant liquid. Read it with temperature rather than alone: the same ' +
      'pressure is comfortable at 550 °F (287.8 °C) and boiling at 620 °F (326.7 °C), which is what the subcooling margin ' +
      'gauge computes for you. The bands follow the protection that is actually in force: at power ' +
      'the low-pressure reactor trip sits at 1800 psi (12.41 MPa) in red, but on a depressurized plant the P-11 ' +
      'permissive has BLOCKED that trip and the Safety Injection (SI) signal with it, so the low band goes away, the ' +
      'gauge reads ' + (CARDS ? 'TRIP BLOCKED (BLOCKED in a small window)' : 'LO TRIP BLKD') + ' and rescales to the pressure you are actually holding on heaters. ' +
      'Pressurize past 1972 psi (13.60 MPa) and the block reinstates itself and the red band comes back. This ' +
      'is why a cold plant at 363 psi (2.50 MPa) reads green and a loss-of-coolant accident (LOCA) at 363 psi (2.50 MPa) reads hard red — same ' +
      'number, opposite meanings, and the difference is which trips are armed.', RX, '2.4'),
    ims2immxl2s: e('Subcooling',
      'How far the coolant is from boiling. The primary accident diagnostic. The line shows the last 10 minutes.',
      'It combines pressure and temperature into the one question that matters during a loss-of-coolant accident (LOCA): is the ' +
      'coolant still liquid? Green is healthy, amber is approaching saturation, and below zero the ' +
      'core is boiling. Do not throttle injection while this is eroding, whatever pressurizer level ' +
      'says.', TMI, '7.1.3'),
    ims2immon9z: e('Pressurizer level',
      CARDS ? 'Water level in the pressurizer. Normally it shows how much water the reactor coolant system holds. The line shows the last 10 minutes.' :
      'Water level in the pressurizer — the usual inventory proxy, and the one that can lie. The line shows the last 10 minutes.',
      CARDS ? 'About 61.5 % at full power (25 % at no load), controlled by charging and letdown. ' + STEAM.trim() :
      'About 61.5 % at full power (25 % at no load), controlled by charging and letdown. During a loss-of-coolant accident (LOCA) it can RISE while ' +
      'the plant empties, because voiding in the hot leg pushes water into the pressurizer. Confirm ' +
      'inventory against subcooling before you believe it.', TMI, '7.1.3'),
    ims2imn1nny: e('Steam gen. level — Steam Generator (SG)',
      'Narrow-range SG level — the heat sink, and the fastest way to lose one. The line shows the last 10 minutes.',
      'About 65 % nominal. The ladder above and below matters: at 17 % low-low the reactor trips ' +
      'AND Auxiliary Feedwater (AFW) auto-starts — one signal for both, as in the real plant — and at 90 % you get a ' +
      'turbine trip and feed isolation. On a fast load change indicated level briefly moves the ' +
      'WRONG way (shrink and swell) — do not chase it.', ST, '3.1')
  };

  // ==================================================================== ALIASES
  // A caption that sits OUTSIDE any card frame describes the reading beside it,
  // but containment cannot see that — the label's centre is in no box, so it
  // would resolve to nothing. Point it at the item it labels rather than
  // duplicating the copy. (Captions inside a card need no alias: they inherit
  // the card, which is the right answer.)
  var ALIASES = {
    ims5gp0aicx: 'ims5gq44zgr',         // "PZR TEMP" caption beside the pressurizer
    ims5gpdv96m: 'ims5gprvl7n',         // "HTR PWR" caption beside the pressurizer
    // Captions and their surrounds from the 2026-08-05 diagram — each inspects as the
    // reading it labels, so hovering the word explains the number (#371).
    imsgt6tl11c: 'imsgt6qmdgx',         // "PZR SPRAY"
    imrr1gttt2l: 'imsgupfprkp',         // "STEAM"
    imsgt8to27x: 'imsgupfprkp',         // its surround
    imsgurhunn9: 'imrsgch20pv',         // "PORV" caption beside the relief-line temperature
    bdSafetyLbl: 'bdSafetyStatus',      // "SAFETY" caption of the safety status word
    bdCtmtLbl: 'bdCtmtPress', bdCtmtCard: 'bdCtmtPress',   // the CONTAINMENT card is its one reading (#100)
    bdTrefLbl: 'bdTrefDev',             // "ΔREF" caption over the reading (#818)
    bdSafetyMark: 'bdSafetyValve',      // "SAFETY" mark on the valve symbol
    bdWaterTempLbl: 'ims3v42jghn',     // "WATER TEMP" caption over the condenser water temperature box
    bdLoadRateLbl: 'bdLoadRate',        // "RATE" caption of the turbine card's RATE box (#959)
    ims3wu2kxnl: 'imrr1gwi93j'          // "SG PRESS" caption over the SG pressure reading
  };

  // ================================================================ containment
  // Item -> the smallest box item that geometrically contains its centre. Built
  // once, lazily, from the generated doc: the DOM cannot answer this (tiles are
  // absolutely-positioned siblings), and hard-coding parents would rot on the
  // next re-export while the geometry stays true by construction.
  var parent = null, itemById = {};
  function build() {
    if (parent) return parent;
    parent = {}; itemById = {};
    var G = (typeof window !== 'undefined' ? window : globalThis);
    var doc = G.RD_PWR_BOARD_DOC;
    if (!doc) return parent;                 // board data not loaded — no fallback
    var items = (doc.items || []).slice();
    var extra = (RD.PwrBoardDriver && RD.PwrBoardDriver.extraItems) ? RD.PwrBoardDriver.extraItems() : [];
    items = items.concat(extra || []);
    var boxes = items.filter(function (i) { return i.kind === 'box' || i.machine; });   // a machine carries its captions as a card did
    items.forEach(function (it) { itemById[it.id] = it; });
    items.forEach(function (it) {
      var cx = it.left + (it.width || 0) / 2, cy = it.top + (it.height || 0) / 2;
      var best = null;
      boxes.forEach(function (b) {
        if (b.id === it.id) return;
        if (cx < b.left || cx > b.left + b.width || cy < b.top || cy > b.top + b.height) return;
        if (!best || (b.width * b.height) < (best.width * best.height)) best = b;
      });
      if (best) parent[it.id] = best.id;
    });
    return parent;
  }

  /* ============================================================ THE OLD BOARD'S WORDS (1.12; the texts above are the new board's, for 1.13)
   * Its cards carry other names, and some sentences say where a thing stands. `title` is the whole title there; `say` puts a sentence in the place of one above, and every other name goes
   * through ui/board_words.js in entry(). A pair whose first sentence is no longer in the text above is a text that was edited here and not there: test/run_board_names_old.js reports it (oldMissing). */
  var OLD = {
    bdVlvPorv: { title: 'PORV: OPEN / CLOSE' },
    turbineGenerator: { say: [['through the turbine control valve turns', 'through the governor valve turns']] },
    steamGenerator: { say: [['Steam gen. level reads up', 'STEAM GENERATOR LEVEL reads up']] },
    ims14ylw4az: { say: [
      ['Everything that moves neutrons by hand is here.',
        'Everything that moves neutrons by hand lives on this card.'],
      ['The control bank is the one you steer with, the shutdown bank is the protection group that is parked fully out at power, and SCRAM drives them all in.',
        'The control bank is the trim control, the shutdown bank is the protection group that is parked fully out at power, and SCRAM drives them all in.'],
      ['Reactivity you cannot see directly — you infer it from Startup rate under Neutrons on the Reactor tab, and from Reactor power and Coolant temp.',
        'Reactivity you cannot see directly — you infer it from startup rate, power and Tavg on the Nuclear Instrumentation System (NIS) card beside it.']] },
    imrpk4pjcpd: { title: 'Control Rod Position' },
    ims2hvqbvee: { title: 'Control Rod Position', say: [
      ['See WITHDRAW and INSERT for what the number means and where it should sit.',
        'See the Control Bank card for what the number means and where it should sit.']] },
    imrpnzfsfcx: { title: 'Shutdown Rod Position' },
    ims2hvv0wgo: { title: 'Shutdown Rod Position', say: [
      ['See its WITHDRAW and INSERT for what the number should read.',
        'See the Shutdown Bank card for what the number should read.']] },
    imrqr8ecji6: { say: [
      ['The line beside SCRAM names the first cause.',
        'The REACTOR TRIP tile names the first-out cause.']] },
    ims175lciah: { say: [
      ['Startup is a handoff up that chain — source range to intermediate range to power range — and this is where you watch it happen.',
        'Startup is a handoff up that chain — source range to intermediate range to power range — and this card is where you watch it happen.']] },
    imro6qutiht: { title: 'Source Range indication' },
    imro6rctcgm: { title: 'Intermediate Range indication' },
    imro6qsncb9: { title: 'Startup Rate indication' },
    imro6qpci2d: { title: 'ΔT Average indication' },
    imsgteavgid: { title: 'Reactor Coolant Flow (RCP FLOW)' },
    imsgt6qmdgx: { title: 'Pressurizer Spray Flow' },
    ims1518jad4: { say: [
      ['Everything here is about holding the Reactor Coolant System (RCS) well above saturation so the coolant stays liquid.',
        'Everything on this card is about holding the Reactor Coolant System (RCS) well above saturation so the coolant stays liquid.']] },
    imro94kec8b: { title: 'Pressurizer Heaters' },
    imro969lnex: { say: [
      ['The controller modulates heater power against the pressure Pressure setting box, so raising that setpoint on a heatup makes the heaters pressurize the plant to the new target.',
        'The controller modulates heater power against the pressure setpoint box on this card, so raising that setpoint on a heatup makes the heaters pressurize the plant to the new target.']] },
    imro96mj15p: { title: 'Heater power %' },
    imrsg8b7b9o: { title: 'Pressure Setpoint' },
    imro8ymb0jw: { title: 'Pressurizer Spray' },
    imro929i738: { title: 'Spray valve %' },
    ims5gprvl7n: { title: 'Heater Power' },
    porv: { title: 'PORV', say: [
      ['The schematic symbol and the flow drawn on the relief line follow the COMMANDED position, like the PORV status reading; neither shows the disc itself.',
        'The schematic symbol and the flow drawn on the relief line follow the COMMANDED position, like the PORV status light beside it; neither shows the disc itself.']] },
    bdSafetyStatus: { title: 'Pressurizer Safety Valve Status' },
    ims2jf7fv7m: { title: 'Power-Operated Relief Valve (PORV) Status' },
    imrsgch20pv: { title: 'Power-Operated Relief Valve (PORV) Tailpipe Temperature' },
    imrppb3kuav: { title: 'Power-Operated Relief Valve (PORV) Block Valve' },
    imrsi2svtgn: { title: 'Pressurizer Relief Tank' },
    bdPrtPress: { title: 'Relief Tank Pressure' },
    imrzl4b7g9m: { title: 'Reactor Power' },
    imrobpq4a70: { title: 'Reactor Coolant Pump' },
    imrsjyqoq6t: { title: 'RCP Control' },
    imrsjy1m9g: { title: 'ON (RCP)' },
    imrsjy59pnu: { title: 'OFF (RCP)' },
    imrr4fnxhlc: { title: 'T-hot' },
    imrr4g29a7c: { title: 'T-cold' },
    ims3l6k3mb0: { say: [
      ['The four systems that hold primary inventory: Residual Heat Removal (RHR), Emergency Core Cooling System (ECCS), charging and letdown.',
        'The four cards that own primary inventory: Residual Heat Removal (RHR), Emergency Core Cooling System (ECCS), charging and letdown.']] },
    imrqp87ueqb: { say: [
      ['Its art follows the pump\'s run state — the controls are under Charging on the Primary inventory tab.',
        'Its art follows the pump\'s run state — the controls live on the CHARGING card rather than on the pump itself.']] },
    imrmslvu2c0: { say: [
      ['The word beside Letdown reads NORMAL while letdown is flowing, SHUT when it is not, and ISOLATED when the automatic low-level cut has shut it for you.',
        'The status word at the bottom of the card reads NORMAL while letdown is flowing, SHUT when it is not, and ISOLATED when the automatic low-level cut has shut it for you.']] },
    imrpq29jo7t: { title: 'Boron target', say: [
      ['This is what you ASKED for, not what is in the water — the measurement is Boron on the diagram, which tracks the loop continuously.',
        'This is what you ASKED for, not what is in the water — the measurement is the CHEM reading below it, which tracks the loop continuously.'],
      ['Watch the two converge as a dose runs: the target stands still and Boron moves toward it.',
        'Watch the two converge as a dose runs: the target stands still and CHEM walks toward it.']] },
    ims3wy5oym4: { title: 'Boron Status' },
    ims2jva1ff5: { title: 'CHEM (boron)' },
    imrzpfd4qox: { title: 'Emergency Core Cooling System (ECCS) Control' },
    imrldymb837: { title: 'START (Emergency Core Cooling System (ECCS))' },
    imrldz0wqds: { title: 'STOP (Emergency Core Cooling System (ECCS))' },
    imrle1mc0lk: { title: 'AUTO (Emergency Core Cooling System (ECCS))', say: [
      ['After a reset no signal can start the pumps until the reactor trip is reset: then the button turns yellow and reads RESET TRIP, and the word beside Safety injection reads NO AUTO.',
        'After a reset no signal can start the pumps until the reactor trip is reset: then the button turns yellow and reads RESET TRIP, and MODE reads BLOCKED.']] },
    ims3vqox0fc: { say: [
      ['The readings on the tank belong to the Emergency Core Cooling System (ECCS), whose pump is drawn beside it: injection flow, pump pressure and the word beside Safety injection.',
        'The readings on the tank belong to the Emergency Core Cooling System (ECCS), whose pump is drawn above it: injection flow, pump discharge pressure and MODE.'],
      ['One pump serves two suctions on this plant, so that word is what tells you what it is doing: High Pressure Injection (HPI)/Low Pressure Injection (LPI) on the injection alignment, Residual Heat Removal (RHR) when the hot-leg suction valve is open, OFF when it is neither.',
        'One pump serves two suctions on this plant, so MODE is the readout that tells you what it is doing: High Pressure Injection (HPI)/Low Pressure Injection (LPI) on the injection alignment, Residual Heat Removal (RHR) when the hot-leg suction valve is open, OFF when it is neither.']] },
    ims3w1cb6jc: { title: 'INJ FLOW — Emergency Core Cooling System (ECCS) injection flow', say: [
      ['The word beside Safety injection is the cue — it reads RHR when that is what the train is doing.',
        'The MODE word beside this number is the cue — it reads RHR when that is what the train is doing.']] },
    ims3w1lj7n6: { title: 'Emergency Core Cooling System (ECCS) Discharge Pressure' },
    ims3w61jjbi: { title: 'Emergency Core Cooling System (ECCS) Mode' },
    imrobnzlha1: { title: 'Emergency Core Cooling System (ECCS) Pump' },
    imrppx5n1ay: { title: 'Accumulators (SIT)' },
    imrppyp0wfo: { title: 'Accumulator N₂ Pressure' },
    imrppztrng1: { title: 'Accumulator Status' },
    imrpq0n2ujv: { title: 'Accumulator Fill' },
    imrppxt2aqd: { title: 'Accumulator Isolation Valve' },
    ims3wg27iif: { title: 'ALIGN (Residual Heat Removal (RHR))' },
    ims3xfeye1q: { title: 'ISOLATE (Residual Heat Removal (RHR))' },
    ims3xu86zm5: { title: 'HX SPLIT — Residual Heat Removal (RHR) heat-exchanger split', say: [
      ['How much RHR flow goes through the heat exchanger rather than the bypass — it sets how fast the plant cools.',
        'How much RHR flow goes through the heat exchanger rather than the bypass — the cooldown RATE knob.'],
      ['Type a figure here and read the consequence on Cooldown rate — that pairing is what the box is for.',
        'Type a figure here and read the consequence on COOLDOWN RATE beside it — that pairing is what the box is for.']] },
    bdRhrCooldownRate: { title: 'COOLDOWN RATE', say: [
      ['This is the consequence of the Cooler flow box, and it is the same signal the cooldown and heatup alarms watch — they annunciate at 100 °F/hr in either direction, and the working limit you are taught to hold is 90 °F/hr.',
        'This is the consequence of the HX SPLIT box beside it, and it is the same signal the cooldown and heatup alarms watch — they annunciate at 100 °F/hr in either direction, and the working limit you are taught to hold is 90 °F/hr.']] },
    bdSgPress: { say: [
      ['Pressure of the steam in the generator, the same reading as Pressure under Steam dump.',
        'Pressure of the steam in the generator, the same reading as SG PRESS on the STEAM DUMP card.']] },
    ims31ngjkf8: { title: 'Steam Flow', say: [['the turbine control valve shuts and the dump opens', 'the governor shuts and the dump opens'],
      ['rather than the control valve.', 'rather than the governor.']] },
    imrqxsodu5j: { title: 'Steam Generator Feed' },
    ims89lnqmip: { title: 'Steam Generator (SG) FEED status' },
    bdSealInjection: { title: 'Seal injection' },
    bdSealInjectionLabel: { say: [
      ['The label for the Seal water reading.',
        'The label for the seal injection reading beside it.'],
      ['See Seal water: the flow actually entering the reactor coolant pump seals, as opposed to the charging demand you typed.',
        'See the SEAL INJ reading: the flow actually entering the reactor coolant pump seals, as opposed to the charging demand you typed above it.']] },
    bdTrefDev: { title: 'Tavg minus Tref (ΔREF)' },
    bdDtMargin: { title: 'Core ΔT margin' },
    bdMfwRestore: { say: [
      ['Any of them latches the isolation, and Auxiliary Feedwater (AFW) becomes the only feed path — Main feed reads ISOLATED.',
        'Any of them latches the isolation, and Auxiliary Feedwater (AFW) becomes the only feed path — the SG FEED corner reads ISOLATED.']] },
    imro8xhy2me: { title: 'Steam Generator (SG) Feed Rate setpoint', say: [
      ['Compare your setting against the Steam flow reading — matching them is what stops level moving.',
        'Compare your setting against the STEAM FLOW indication above — matching them is what stops level moving.'],
      ['In MANUAL this number is a DEMAND, not a measurement: when it goes amber, the plant is delivering none of it (dead feed train — the Feed flow reading has the truth).',
        'In MANUAL this number is a DEMAND, not a measurement: when it goes amber, the plant is delivering none of it (dead feed train — the FEED FLOW readout below has the truth).'],
      ['In AUTO the controller sets the demand and the box shows the measured Feed flow instead; a dead feed train reads near 0 gpm there, still in amber, and Main feed reads NO FLOW.',
        'In AUTO the controller sets the demand and the box shows the measured FEED FLOW instead; a dead feed train reads near 0 gpm there, still in amber, and the SG FEED corner reads NO FLOW.']] },
    imrsgkz4lq0: { title: 'Feed Flow', say: [
      ['Through a feed pump trip the demand stays where you left it while this falls to zero, and that divergence is the point of having both numbers.',
        'Through a feed pump trip the demand stays where you left it while this falls to zero, and that divergence is the point of having both numbers on the card.']] },
    ims3wm0d0bu: { title: 'Steam Flow', say: [
      ['Shown with Feed flow so matching them in MANUAL is a visual comparison rather than arithmetic.',
        'Deliberately stacked above FEED FLOW so matching them in MANUAL is a visual comparison rather than arithmetic.']] },
    imrobph7xrq: { say: [
      ['Its speed is what the Main feed keys command. The water reaches it already warm, from the feedwater heater.',
        'Its speed is what the Steam Generator (SG) FEED card commands, and its discharge temperature tracks load because the feedwater heater train is warmed by turbine extraction steam.']] },
    imrmssto6d: { title: 'Auxiliary Feedwater' },
    imrmssoa137: { title: 'STOP (Auxiliary Feedwater (AFW))', say: [
      ['State reads SECURED.',
        'The card reads SECURED.']] },
    imrmssr9ihq: { title: 'AUTO (Auxiliary Feedwater (AFW))' },
    ims2k81zwi8: { title: 'Auxiliary Feedwater (AFW) Pumps' },
    imrmstovyli: { title: 'Auxiliary Feedwater (AFW) Flow' },
    imrmsu1bl4r: { title: 'Auxiliary Feedwater (AFW) Discharge Pressure', say: [
      ['AFW pump discharge pressure — read it against the Auxiliary feed flow, never alone.',
        'AFW pump discharge pressure — read it against AFW FLOW, never alone.']] },
    ims3xw3vue6: { title: 'Auxiliary Feedwater (AFW) Status' },
    imrpp2g2m8k: { title: 'Auxiliary Feedwater (AFW) Block Valve' },
    imrpp99kx2y: { title: 'MSIV' },
    imsgu6qi776: { title: 'Atmospheric Dump Valve', say: [
      ['Its keys are under Steam to air on the Secondary tab.',
        'Work it from the ATMOS DUMP card.']] },
    bdVlvBlock: { title: 'PORV Block Valve: OPEN / CLOSE' },
    bdVlvAccum: { title: 'Accumulator Isolation Valve: OPEN / CLOSE' },
    bdVlvAfw: { title: 'Auxiliary feed valve: OPEN / CLOSE' },
    bdVlvMsiv: { title: 'MSIV: OPEN / CLOSE' },
    imsguptyg16: { title: 'Atmospheric Dump Position' },
    imsgunuyvon: { title: 'Steam Dump Position' },
    imsgupfprkp: { title: 'Turbine Steam Flow' },
    imsgt98wjjc: { title: 'Steam Generator (SG) Temperature' },
    bdAdvAuto: { title: 'AUTO (atmospheric dump)' },
    bdAdvClose: { title: 'CLOSE (atmospheric dump)' },
    bdAdvSp: { title: 'ADV Set Point / Position' },
    bdAdvMan: { title: 'MAN (atmospheric dump)' },
    bdAdvPct: { title: 'ADV Position' },
    imrop5ouw7h: { title: 'Steam Dump' },
    ims31tq7mgc: { title: 'Dump Setpoint' },
    imrppq5r7kw: { title: 'Dump Status' },
    imrprmm4u5q: { title: 'Steam Dump Valve' },
    imrr45syy4v: { title: 'Turbine Control Valve', say: [
      ['The turbine control valve, also called the governor valve: how much steam the turbine is allowed to take.', 'The governor valve — how much steam the turbine is allowed to take.']] },
    imro8rmka2y: { title: 'Generator Load', say: [
      ['AND THE PLANT CAN MOVE THIS NUMBER WITHOUT YOU: if the core ΔT margin falls to the rod stop, a turbine runback starts walking load down and keeps walking it down until the margin recovers — so if you see the target falling on its own, check Margin to trip under Trips on the Reactor tab and the Overtemperature / Overpower ΔT (OTΔT / OPΔT) ROD STOP annunciators.',
        'AND THE PLANT CAN MOVE THIS NUMBER WITHOUT YOU: if the core ΔT margin falls to the rod stop, a turbine runback starts walking load down and keeps walking it down until the margin recovers — so if you see the target falling on its own, check the ΔT margin on the Nuclear Instrumentation System (NIS) card and the Overtemperature / Overpower ΔT (OTΔT / OPΔT) ROD STOP annunciators.']] },
    bdLoadRate: { title: 'Load Rate', say: [
      ['Load says where; Load rate says how fast.',
        'LOAD says where; RATE says how fast.']] },
    imrppeh5hkb: { title: 'Generator Output' },
    imrppej8ulo: { title: 'Governor Valve', say: [
      ['How far the turbine control valve, also called the governor valve, is open, 0–100 %.', 'Steam admission valve position, 0–100 %.']] },
    imrqzuhzre3: { title: 'Condenser Vacuum' },
    ims3v42jghn: { title: 'WATER TEMP — circulating-water inlet temperature', say: [['The turbine control valve holds steam flow', 'The governor holds steam flow']] },
    ims3xp168iy: { title: 'Condenser Vacuum', say: [
      ['Condenser vacuum, and the water temperature that drives it.',
        'Condenser vacuum, beside the water temperature that drives it.'],
      ['The same instrument as on the condenser itself, repeated here so cause and effect sit together in one place.',
        'The same instrument as on the condenser itself, repeated here so cause and effect sit together on one card.']] },
    ims2immk7ks: { title: 'Average Coolant Temperature', say: [
      ['The coloured bands behind the trace are the live alarm and trip setpoints, so the gauge agrees with the annunciator.',
        'The coloured bands behind the trace are the live alarm and trip setpoints, so the tile agrees with the annunciator.']] },
    ims2immsvn6: { title: 'Primary Pressure', say: [
      ['Read it with temperature rather than alone: the same pressure is comfortable at 550 °F (287.8 °C) and boiling at 620 °F (326.7 °C), which is what the subcooling margin gauge computes for you.',
        'Read it with temperature rather than alone: the same pressure is comfortable at 550 °F (287.8 °C) and boiling at 620 °F (326.7 °C), which is what the subcooling margin tile computes for you.'],
      ['The bands follow the protection that is actually in force: at power the low-pressure reactor trip sits at 1800 psi (12.41 MPa) in red, but on a depressurized plant the P-11 permissive has BLOCKED that trip and the Safety Injection (SI) signal with it, so the low band goes away, the gauge reads LO TRIP BLKD and rescales to the pressure you are actually holding on heaters.',
        'The bands follow the protection that is actually in force: at power the low-pressure reactor trip sits at 1800 psi (12.41 MPa) in red, but on a depressurized plant the P-11 permissive has BLOCKED that trip and the Safety Injection (SI) signal with it, so the low band goes away, the tile reads LO TRIP BLKD and rescales to the pressure you are actually holding on heaters.']] },
    ims2immxl2s: { title: 'Subcooling Margin' },
    ims2immon9z: { title: 'Pressurizer Level' },
    ims2imn1nny: { title: 'Steam Generator Level' }
  };
  var oldMissing = [];
  function toOld() {
    Object.keys(OLD).forEach(function (id) {
      var o = OLD[id], it = ITEMS[id]; if (!it) { oldMissing.push(id); return; }
      if (o.title) it.title = o.title;
      (o.say || []).forEach(function (p) {
        var k = it.brief && it.brief.indexOf(p[0]) >= 0 ? 'brief' : it.detail && it.detail.indexOf(p[0]) >= 0 ? 'detail' : null;
        if (k) it[k] = it[k].replace(p[0], function () { return p[1]; }); else oldMissing.push(id + ': ' + p[0]);
      });
    });
  }
  if (!CARDS) { ['pvCheck', 'pvRegen', 'pvHeater', 'pvLetHot', 'pms3l18h7og', 'pvChgCold', 'pms3l178g39'].forEach(function (id) { delete ITEMS[id]; }); toOld(); }   // the classic board draws neither heat exchanger
  function said(t) { return t && RD.BoardWords ? RD.BoardWords.say(t) : t; }

  // ======================================================================= API
  RD.PwrBoardInspect = {
    // The entry an item shows, following containment when it has none of its own.
    // `inherited` is true when the text describes the CARD rather than the item —
    // the UI says so, so a group summary is never mistaken for a per-item one.
    entry: function (id) {
      if (!id) return null;
      if (ALIASES[id] && ITEMS[ALIASES[id]]) id = ALIASES[id];
      if (ITEMS[id]) return { title: ITEMS[id].title, brief: said(ITEMS[id].brief), detail: said(ITEMS[id].detail),
                              doc: ITEMS[id].doc, sec: ITEMS[id].sec, inherited: false, id: id };
      var p = build(), seen = {}, cur = p[id];
      while (cur && !seen[cur]) {
        seen[cur] = 1;
        if (ITEMS[cur]) return { title: ITEMS[cur].title, brief: said(ITEMS[cur].brief), detail: said(ITEMS[cur].detail),
                                 doc: ITEMS[cur].doc, sec: ITEMS[cur].sec, inherited: true, id: cur };
        cur = p[cur];
      }
      return null;
    },
    // Entry authored for this exact id (no containment walk) — used by the gates.
    own: function (id) { return ITEMS[id] || null; },
    ids: function () { return Object.keys(ITEMS); },
    aliases: function () { return ALIASES; },
    toOld: function () { toOld(); return oldMissing; }, oldMissing: function () { return oldMissing; },   // for the gate
    parentOf: function (id) { return build()[id] || null; },
    // What a walkthrough highlight label IS, for the glow it wears (#809) — see glowRole below.
    glowRole: function (label) { return glowRole(label); },
    panelOf: function (id) { return panelOf(id); }
  };

  /* ============================================================ walkthrough glow roles (#809)
   * *(OWNER, 2026-09-27, #809 items 3/4: "Lets make a dimmer glow thats for the panel that contains
   * the control. keep the brighter solid glow for indications." / "in steps that have you check a
   * button the button should have a dashed glow.")*. The DRAWN SHAPE follows what the element IS,
   * so it is decided here, from the board's own item kinds, and never authored per step:
   *   'control'    — kind button / scram / number (a setpoint box), or a component the board wires
   *                  a player action to (the accumulator and AFW block valves, the PORV). Measured
   *                  2026-09-27: every other `component` a walkthrough names is a readout tile
   *                  (Tavg, PRIMARY PRESSURE, REACTOR POWER, SG LEVEL), so kind alone cannot tell.
   *   'panel'      — kind box, a card.
   *   'indication' — everything else (value, readout, text, a non-actionable component).
   * `panel` is the card a CONTROL sits on: the OUTERMOST TITLED box containing it (a rod WITHDRAW
   * button is in CONTROL inside REACTOR/ROD CONTROL, and the owner's "rod control panel" is the
   * outer one — #809 item 1), else the nearest box when no enclosing box carries a title (the RCP
   * ON/OFF card). Null for a label the board map does not carry (a shell target such as Plot point). */
  var actionable = null;
  function isActionable(id) {
    if (!actionable) {
      var d = RD.PwrBoardDriver;
      var ids = d ? (d.actionableIds ? d.actionableIds() : (d.pressableIds ? d.pressableIds() : [])) : null;
      if (!ids) return false;
      actionable = {};
      ids.forEach(function (x) { actionable[x] = true; });
    }
    return !!actionable[id];
  }
  var CONTROL_KINDS = { button: true, scram: true, number: true };
  function roleOf(id) {
    build();
    var it = itemById[id];
    if (!it) return 'indication';
    if (it.kind === 'box') return 'panel';
    if (CONTROL_KINDS[it.kind]) return 'control';
    if (it.kind === 'component' && isActionable(id)) return 'control';
    return 'indication';
  }
  function panelOf(id) {
    var p = build(), cur = p[id], nearest = cur || null, titled = null, guard = 0;
    while (cur && guard++ < 12) {
      if (itemById[cur] && itemById[cur].title) titled = cur;
      cur = p[cur];
    }
    return titled || nearest;
  }
  function glowRole(label) {
    var d = RD.PwrBoardDriver;
    var id = d && d.controlLabelItem ? d.controlLabelItem(label) : null;
    if (!id) return null;
    var role = roleOf(id);
    return { id: id, role: role, panel: role === 'control' ? panelOf(id) : null };
  }

  // Node (test/run_inspect.js) reaches the registry the same way the browser does,
  // through globalThis.RD — no module exports (CLAUDE.md, "Code conventions").
})();
