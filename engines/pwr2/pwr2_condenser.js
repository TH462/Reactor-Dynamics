/* pwr2_condenser.js — Layer 5: THE MAIN CONDENSER. (#479)
 *
 * The steam dump's destination, and the reason it can be taken away. `pwr2_relief.js` currently
 * takes `condenser_available` as a DRIVER — a boolean somebody hands it — so a loss of vacuum
 * cannot drive this plant onto the relief ladder the way it drives a real one. This computes the
 * vacuum instead, so that availability becomes a consequence rather than an assertion.
 *
 * It also unlocks four instrument channels (D4 §30.1): `condenser_vacuum`, `cw_inlet_temp`,
 * `condensate_flow`, `fw_flow` — the joint-largest block of the twenty-four still blocked.
 *
 * ---------------------------------------------------------------------------------------
 * SOURCED, all Ginna UFSAR ch10 §10.4.3 (ML20339A040) — this plant's anchor:
 *
 *   *"Each condenser has a heat transfer area of 125,000 ft2 of 1-in. O.D. No. 22 BWG type 316
 *   stainless steel tubes. The tubes are 40 ft long… The condensers are designed for a circulating
 *   water temperature of 50F with an approximate 24.5F temperature rise… The condensers contain a
 *   total of 24,004 tubes."*
 *
 *   TWO SHELLS, so 250,000 ft2 at Ginna's 1775 MWt. Power-scaled to this plant's 300 MWt that is
 *   42,254 ft2 — the POWER basis, because a condenser is sized to reject heat and heat rejection
 *   is a power quantity. (`run_pwr2_bases.js` pins which system uses which basis and why; this is
 *   the same reasoning ECCS and RHR use.)
 *
 *   C-9 INTERLOCK: the permissive needs *"two of two condenser vacuum switches… shut (< 5 in. Hg
 *   backpressure)"*, and *"if backpressure in the condenser increases to 7.6 in. Hg, then the C-9
 *   interlock is removed."* ⚠ INHERITED / UNVERIFIED (#530 critic, 2026-12-13): neither quote
 *   is in this machine's corpus (find_source "7\.6 in" and "vacuum switches" exit 3; grep -r of
 *   inbox/sources finds no 5.0 / 7.6 inHg; WTSM 11.2 ML11223A294 p. 11.2-7 gives C-9's two terms,
 *   "a sufficient vacuum ... and at least one operating condenser circulating water pump", with
 *   no number). Workbench/backshop corpora not scanned. Both are REPORTED here, never enforced —
 *   an interlock is a control-layer actuation on an instrument (HR5); the band is a latch.
 *
 * ---------------------------------------------------------------------------------------
 * THE MODEL
 *
 *     T_cw_out   = T_cw_in + Q / (m_cw * cp)      circulating water carries the heat away
 *     T_cond     = T_cw_out + Q / UA               the gap the exchanger needs to pass Q
 *     P_cond     = P_sat(T_cond)                   SATURATION sets the vacuum
 *     vacuum     = P_atm - P_cond
 *
 * ⚠ Q IS THE CYCLE'S REJECTED HEAT AND THE CALLER SUPPLIES IT. The first version computed it as
 * `steam_kgs * h_fg(P_cond)` and got 395 MW out of a 300 MWt plant -- because steam arriving at a
 * condenser has ALREADY done work in the turbine, and the feedwater heating that returns it to
 * h_feed happens downstream. The heat actually rejected is what the cycle did not convert,
 * Q_in * (1 - eta) = 200 MW, and the layer that knows both is the turbine. So this layer takes it
 * rather than deriving it, the same refusal every other pwr2 layer makes.
 *
 * **The vacuum is not a parameter; it is a saturation temperature.** That is the whole point of
 * building this rather than carrying a constant: a condenser fouls, loses circulating water, or is
 * handed warmer lake water, and the backpressure follows — which is what makes the C-9 permissive
 * something the player can lose rather than something the scenario asserts.
 *
 * ⚠ DECLARED SIMPLIFICATIONS:
 *   AIR IN-LEAKAGE IS ONE FITTED INVENTORY (#530). A real vacuum is held by air ejectors
 *   against in-leakage, and air raises backpressure both by blanketing tubes and by its own
 *   partial pressure. Both are carried, off ONE state (`cd.air_frac`, driven by
 *   `drivers.air_leak` on a fitted first-order law — COND.air_*, DESIGN_COMPANION §8.50): the
 *   blanket degrades UA (it matters at load), the partial pressure adds to the shell (Dalton;
 *   it is what still takes the vacuum at hot zero power). The ejectors are always available
 *   (no steam-supply or power dependency) and have no capacity limit — their removal is
 *   proportional to the air present. `air_binding_frac` remains a bare DRIVER for harnesses.
 *
 * ---------------------------------------------------------------------------------------
 * THE HOTWELL (2026-12-16, owner ruling #950 — RULINGS.md "A hotwell on the secondary"):
 * MASS-ONLY, one state (`cd.hotwell_kg`). Until this the secondary was open at both ends —
 * condensed steam vanished and main feed came from an unlimited source, so a feed/steam
 * mismatch piled up in the steam generator with nothing anywhere showing where it came from.
 *
 *   IN:   the steam the generator actually delivered to the TURBINE and the DUMPS (both end in
 *         this shell). OUT: delivered main feed. The SG code safeties, the ADV and a steam line
 *         break discharge to atmosphere and LEAVE the loop; AFW draws on its own source (the
 *         CSTs, pwr2_afw — unchanged) and the SGTR stream comes from the primary, so those three
 *         are the secondary's only external terms. The engine does the bookkeeping (it is the
 *         layer that knows where each kilogram went); this module owns the inventory.
 *   ⚠ THE SIMPLIFIED PWR IS A CLOSED SECONDARY (#950) — coordinator proposal 2026-12-16 on the
 *         owner's "simpler is better", not an owner ruling: there the safeties and the ADV
 *         discharge to THIS shell while it is available (mass to the hotwell, heat with the dump
 *         steam; the shell is sized up by drivers.capacity_scale) and makeup is
 *         forced off, so only the break leaves (pwr2_engine, the hotwell ledger). The full PWR
 *         is as written above.
 *
 *   SOURCED, Ginna UFSAR ch10 (ML20339A040):
 *     Table 10.1-1, auxiliary feedwater sources: *"28,000 gal in each of two condenser
 *     hotwells"* — the NORMAL INVENTORY, 56,000 gal at 1775 MWt, power-scaled on the same
 *     300/1775 basis as the steam generator's mass (pwr2_sg SG.mass_nominal) and this shell's
 *     area: 9,465 gal (35.8 m3), 35,540 kg at the shell's ~40 C condensate density.
 *     §10.4.3: *"The hotwell is the deaerating type with storage sufficient for 2 1/2 minutes
 *     of operation at maximum throttle flow with an equal free volume for surge protection."*
 *     — so the gauge span is TWICE the normal inventory and normal sits at 50 %.
 *     §10.4.3: *"Hotwell water level is controlled by either rejecting water when the level is
 *     high or making up water when the level is low ... High and low hotwell levels produce
 *     alarms in the main control room. Hotwell level is displayed in the main control room and
 *     locally."* — the reject/makeup is modelled only while `cd.makeup_enabled` (default on;
 *     coordinator recommendation pending owner ruling 2026-12-16 — see MAKEUP AND REJECT below).
 *     §10.1 principal alarms: *"Low pressure at feedwater pump suction"*, *"Low water level in
 *     condenser hotwell"* — ALARMS, not trips. Ginna names no main feed pump trip on suction;
 *     WTSM 7.2 (ML11223A246) does for its four-loop reference plant (*"Low suction pressure
 *     (195 psig)"* trips both MFPs). The anchor plant governs: NO TRIP is added here.
 *   READING (2026-12-16 critic M2): Table 10.1-1 lists the 28,000 gal per hotwell as an
 *   AUXILIARY FEEDWATER SOURCE — water that can be drawn — so the whole normal inventory is
 *   taken as USABLE: the suction knee sits at 10 % of it and delivery reaches zero at empty.
 *   ⚠ UNVERIFIED, the two sourced figures disagree and are not reconciled: Table 10.1-1 gives
 *   35,541 kg (2 x 28,000 gal, power-scaled); §10.4.3's 2.5 min at this plant's rated steam
 *   (164.25 kg/s) gives 24,640 kg — 0.69 of it (Ginna's own 7.7e6 lbm/hr at 1775 MWt gives the
 *   same ratio). The table's volume is the one carried.
 *
 *   [UNVERIFIED, design basis] THE SUCTION LAW: full delivery while the hotwell holds more
 *   than 10 % of its normal inventory (5 % of span); below that the feed pumps' deliverable
 *   flow falls linearly with the inventory to zero at empty — loss of NPSH, then of suction.
 *   No document in the corpus gives the shape; `find_source "hotwell"` (2026-12-16) returns the
 *   quotes above and nothing on a level-to-NPSH relation.
 *   ⚠ DECLARED: no high-level consequence. Above span the gauge pegs at 100 % and the TRUE mass
 *   keeps rising — a real hotwell rejects to the CSTs long before it floods the tubes; this one
 *   does only while makeup/reject is on (below), and tube flooding / lost vacuum is not modelled.
 *   ⚠ DECLARED: one constant density (liquid at ~40 C); the level is mass over span.
 *
 * MAKEUP AND REJECT — COORDINATOR RECOMMENDATION PENDING OWNER RULING 2026-12-16. Switchable:
 * `cd.makeup_enabled` (default true); false is the no-makeup hotwell above, bit for bit, and then
 * AFW keeps its unlimited source. With it on:
 *   THE CST, SOURCED (Ginna UFSAR ch10 §10.4.10): CSTs A and B *"provide water to the suction of
 *   the preferred auxiliary feedwater pumps, water for hotwell makeup, and storage capacity for
 *   rejected hotwell water"*; *"Each has a nominal capacity of 30,000 gallons"*; one header *"supplies
 *   the preferred auxiliary feedwater pump suctions"*, the other *"is used for hotwell rejection or
 *   makeup"*. So ONE tank serves both, and AFW draws from it here. 60,000 gal power-scaled 300/1775
 *   is 10,141 gal (38.4 m3), 38,311 kg. The TS minimum, *"a minimum of 24,350 total gallons"*
 *   (40.6 % of nominal), is the CST LO line. Initial level 80 % [UNVERIFIED].
 *   THE VALVES: WTSM 7.2's travel (makeup 21 -> 8 in., reject 28 -> 40 in. against 24 in.
 *   normal), as ratios of normal; full-open flow 10 % of rated steam [UNVERIFIED, see COND].
 *   §10.4.3's makeup is driven by *"the condenser vacuum and the level head in the condensate
 *   storage tanks"* and reject by *"the condensate system pressure"* — both modelled as valve
 *   flow alone (no head term).
 *   AFW draws on the CST first; what the CST cannot supply comes from service water, *"Unlimited
 *   service water"* (Table 10.1-1), so AFW never loses suction. ⚠ DECLARED: that switchover is
 *   instant (a real crew aligns it) — the engine's AFW block says why.
 *   CLOSURE: hotwell + CST + SG change = integral(tube leak + AFW from service water - vented).
 */
(function (root) {
  'use strict';

  var RD = root.RD && root.RD.pwr2;
  var W  = RD && RD.water;

  var FT2_PER_M2 = 10.7639;
  var IN_HG_PER_KPA = 0.2953;
  var P_ATM_KPA = 101.325;

  var COND = {
    /* [sourced] 125,000 ft2 per shell x 2 shells at Ginna's 1775 MWt */
    ginna_area_ft2:   250000,
    ginna_mwt:        1775,
    /* [sourced] design circulating water inlet and its rise across the condenser */
    cw_design_in_f:   50.0,
    cw_design_rise_f: 24.5,
    /* [INHERITED/UNVERIFIED — see the header] C-9 permissive and its removal point, inches of
     * mercury ABSOLUTE backpressure; a latch: out at 7.6, back in below 5.0 (#530 critic H2) */
    c9_permissive_in_hg: 5.0,
    c9_removed_in_hg:    7.6,
    /* [derived] this plant against the anchor, on the POWER basis — a condenser rejects heat */
    POWER_SCALE: 300 / 1775,
    /* NO TERMINAL-TEMPERATURE-DIFFERENCE CONSTANT. The first version carried a recalled 3 degC
     * TTD, and it was both unsourced AND redundant: the gap between condensing steam and the
     * circulating water outlet IS Q/UA, which the model already has. A fixed TTD would also have
     * made fouling inert, because the thing fouling degrades is exactly that gap. */
    /* [recalled] overall heat-transfer coefficient, W/m2K, for a clean stainless condenser tube.
     * ALSO NOT SOURCED. It and the area appear only as their product, so an error in either is
     * indistinguishable from an error in the other — which is why the DESIGN POINT below is
     * checked rather than the coefficient. */
    U_w_m2k: 2800,
    /* THE OPERATOR'S RANGE for the circulating-water inlet (#591 item 1 / #592). The heat sink
     * the site is given, not a switch on the board — exposed so the coupling is demonstrable.
     *
     * ⚠ THESE ARE THE SAME TWO NUMBERS THE RETIRED ENGINE CLIPPED TO, AND THAT IS NOT AN
     * INHERITED CONSTANT — it is a SOURCED ceiling under a standing owner directive, and a
     * first draft of this change widened the ceiling to 95 degF before checking, on the
     * argument that the player should be able to reach the C-9 removal point. Wrong: the
     * source bounds the water, not the lesson.
     *   CEILING 85 degF [sourced] — Ginna TS Bases B 3.7.8 (ML20339A221 Rev 101): service-water
     *   OPERABILITY requires the screenhouse bay at "Temperature <= 85F", and the accident
     *   analyses bound the supply verbatim at "maximum ... 85F".
     *   FLOOR 35 degF *(OWNER DIRECTIVE, 2026-08-08: "lets make the floor 35F since its probably
     *   warmed some by the time tit gets to the condenser")* — the analyses' own bound is 30 degF,
     *   below freezing; the intake-transit warm-up is the owner's judgment and is UNVERIFIED.
     *
     * MEASURED across that band at hot full power, full stack (2026-12-22, with the lost work
     * rejected as heat, #968; backpressure in inches of mercury absolute, the form both C-9
     * numbers are in):
     *
     *   35 degF (floor)   1.49 in Hg   96.3 kPa vacuum   102.6 MWe
     *   50 degF (design)  2.40         93.2              100.0
     *   75 degF           4.98         the last step with C-9 MET
     *   76 degF           5.11         C-9 PERMISSIVE LOST (5.0 in Hg)
     *   85 degF (ceiling) 6.52         79.2               93.9
     *
     * SO THE BAND REACHES THE PERMISSIVE AND STOPS SHORT OF THE REMOVAL POINT (7.6 in Hg, which
     * this model crosses at 91 degF). That is the correct answer and `Manuals/03` §13.1 already
     * says so in prose: lake temperature ALONE cannot take the condenser away from you. Losing
     * it is an equipment casualty — the circulating-water pumps, air binding, fouling — and all
     * three are levers this module already carries.
     *
     * ⚠ ONE CONSUMER ONLY, unlike the retired plant. This raises the CONDENSER's sink and
     * nothing else: pwr2_rhr carries its own component-cooling temperature (`ccw_temp_c`,
     * 95 degF) and does not read this, so a cooldown floor does NOT move with it here. */
    cw_min_f: 35.0,
    cw_max_f: 85.0,
    /* THE SHELL'S HEAT CAPACITY (#874). The vacuum used to be an algebraic function of this
     * step's duty and flow, so losing the circulating water moved it 27.52 inHg -> 0 in ONE
     * step. A shell full of tubes full of water cannot do that: the heat it is handed raises the
     * temperature of that inventory first. The capacity is DERIVED from the sourced tube
     * geometry (§10.4.3: "1-in. O.D. No. 22 BWG ... The tubes are 40 ft long ... a total of
     * 24,004 tubes"), power-scaled on the same basis as the area:
     *   [sourced]     tube count, length and outside diameter
     *   [UNVERIFIED]  22 BWG = 0.028 in wall — the standard Birmingham gauge table, which is not
     *                 in the corpus; at 0.035 in the water term falls 1.6 %
     *   [recalled]    stainless 8000 kg/m3, 0.50 kJ/kgK; water 4.18 kJ/kgK (this file's cp)
     * MEASURED (computed) 617 MJ/K at Ginna, 104 MJ/K here — 90 % of it the water standing in
     * the tubes. DECLARED: the waterboxes, the shell steel and the hotwell are NOT counted, so
     * the capacity is UNDERSTATED and the vacuum moves faster than a real shell's would; the
     * whole inventory is one temperature (a lumped node, the shape chosen, not sourced). */
    tubes_total:      24004,
    tube_len_ft:      40,
    tube_od_in:       1.0,
    tube_wall_in:     0.028,
    rho_ss:           8000,
    cp_ss:            0.50,
    /* [sourced] Ginna's MECHANICAL low-vacuum turbine trip, ch10 §10.2 protective devices (D):
     * "a spring-loaded diaphragm will raise the protective trip dump relay, dumping oil to the
     * drain when vacuum decreases to 20 in. of mercury." A diaphragm on the shell reads TRUE
     * vacuum, the same law as the code safeties' springs. REPORTED here; the engine trips. */
    low_vac_trip_in_hg: 20.0,
    /* THE HOTWELL (2026-12-16, #950) — see the header.
     * [sourced] Ginna UFSAR ch10 Table 10.1-1: "28,000 gal in each of two condenser hotwells" */
    ginna_hotwell_gal: 28000,
    ginna_hotwells:    2,
    /* [derived] liquid water at ~40 C (104 F), the shell's condensing temperature near design */
    hotwell_rho_kgm3:  992.0,
    /* [sourced, §10.4.3] "an equal free volume for surge protection": span = 2 x normal */
    hotwell_span_per_normal: 2.0,
    /* [UNVERIFIED, design basis] feed pump suction degrades below this share of normal inventory */
    hotwell_suction_frac: 0.10,
    /* THE NORMAL OPERATING BAND, % OF SPAN, for the board's level gauge (owner, 2026-12-16: "This
     * indication could show the normal operating range on it as well"). Level is mass over span,
     * 0-100 %, the pressurizer/SG convention.
     *   NORMAL 50 % [sourced, §10.4.3]: normal inventory with "an equal free volume for surge".
     *   LOW / HIGH [ADOPTED, ratio — UNVERIFIED for Ginna]: Ginna names the reject/makeup control
     *   and its alarms but gives no numbers. WTSM 7.2 §7.2.3.5 (ML11223A246) does, for its
     *   reference plant: "The normal setpoint for the hotwell level of condenser B is 24 in. When
     *   the level reaches 28 in., the condensate reject valve ... begins to open ... The makeup
     *   valve begins to open when the hotwell level falls to 21 in." Carried as ratios to normal
     *   (28/24, 21/24) on a level proportional to inventory: 58.3 % and 43.75 %. Here they bound
     *   the band; with makeup on (coordinator recommendation pending owner ruling 2026-12-16) they are
     *   also where the makeup and reject valves start to open (makeup_start_pct / reject_start_pct).
     *   SUCTION KNEE 5 % (= hotwell_suction_frac x normal): the one setpoint that ACTS on the feed
     *   pumps — deliverable flow falls linearly from here to zero at 0 %. No trip. */
    hotwell_normal_pct:   50.0,
    /* ---- MAKEUP AND REJECT, AGAINST A FINITE CST (2026-12-16) — COORDINATOR RECOMMENDATION PENDING
     * OWNER RULING 2026-12-16; switchable, `cd.makeup_enabled` (default true; false is the
     * no-makeup hotwell exactly). See the header block "MAKEUP AND REJECT".
     * [sourced] Ginna UFSAR ch10 §10.4.10: "Each has a nominal capacity of 30,000 gallons" (CSTs A, B) */
    cst_gal_each:  30000,
    csts:          2,
    /* [derived] liquid water at ~70 F (21 C), the tanks sit in the service building */
    cst_rho_kgm3:  998.0,
    /* [sourced] TS minimum for preferred AFW: "a minimum of 24,350 total gallons" — the CST LO line */
    cst_ts_min_gal: 24350,
    /* [UNVERIFIED] the level every IC opens at — no source gives a normal CST level; 80 % leaves
     * room for reject and holds about twice the TS minimum */
    cst_initial_frac: 0.80,
    /* [ADOPTED, ratio — WTSM 7.2 §7.2.3.5, UNVERIFIED for Ginna] valve travel, % of hotwell span:
     * makeup "begins to open when the hotwell level falls to 21 in.; the valve is fully open with a
     * hotwell level of 8 in."; reject "reaches 28 in. ... begins to open; the valve is fully open
     * with a hotwell level of 40 in." — against the 24 in. normal, on a level proportional to mass */
    makeup_start_pct:  50.0 * 21 / 24,
    makeup_full_pct:   50.0 * 8 / 24,
    reject_start_pct:  50.0 * 28 / 24,
    reject_full_pct:   50.0 * 40 / 24,
    /* [UNVERIFIED] each valve's full-open flow, fraction of rated steam: 0.10 (16.4 kg/s, ~260 gpm).
     * No source in the corpus gives a makeup or reject capacity. Chosen to exceed the largest
     * steam/feed mismatch a load change makes here (A1: ~10 kg/s, held feed through 100 -> 80 MWe)
     * and to stay well under feed; chosen BEFORE any red was re-measured against it. */
    hw_valve_full_frac: 0.10,
    hotwell_band_low_pct:  50.0 * 21 / 24,
    hotwell_band_high_pct: 50.0 * 28 / 24,
    /* THE AIR LEAK (#530) — an air inventory the ejectors fight, carried as the fraction of
     * tube area it blankets (`cd.air_frac`). FITTED, NOT SOURCED: the corpus names the cause
     * (Ginna UFSAR ch15 §15.2.4: "excessive air leakage through turbine gland packing") and the
     * machinery (ch10 §10.4.3: "Air is drawn from this space by the air ejectors. This
     * maintains condenser vacuum."; WTSM 7.2, ML11223A246: the main air ejectors "maintain a
     * minimum condenser vacuum of 25 in. Hg") but no in-leakage rate, no ejector curve and no
     * decay rate. So the law is a declared shape — the leak adds air at severity x the
     * maximum, the ejectors remove it in proportion to what is there:
     *     d(air)/dt = s * air_leak_max_frac / tau  -  air / tau
     * an exact first-order approach to s * air_leak_max_frac on the ejectors' time constant,
     * and back to zero on the same constant when the leak is cleared. The air acts twice:
     * it blankets that fraction of the tubes, and it adds its partial pressure to the shell
     * (air_kpa_per_frac per unit blanket, Dalton). All three numbers are an
     * EDUCATIONAL DEPARTURE (DESIGN_COMPANION §8.50) chosen for the pace a player sees —
     * COND VAC LO, then C-9 lost, then the 20 inHg trip — never a real-plant rate. */
    air_leak_max_frac: 0.75,
    air_ejector_tau_s: 420,
    air_kpa_per_frac: 35,
    /* WHAT A WARMER CONDENSER COSTS THE TURBINE (#968): the fraction of output lost per degC of
     * condensing temperature above a clean condenser on the 50 degF design inlet at the same load.
     * [sourced] Webb, POWER magazine, "Enhanced condenser tube designs improve plant performance",
     * Table 1 (plain tube), a 946 MWe nuclear plant at a fixed 2,784 MW of reactor heat: condensing
     * at 40.3 / 49.4 / 61.8 C makes 949 / 937 / 885 MW. The end-to-end secant, 0.314 % per degC
     * (0.174 % per degF). A CALCULATED table, not plant data.
     * DECLARED SIMPLIFICATION: a STRAIGHT LINE. The source bends (0.14 %/C over the first pair,
     * 0.45 %/C over the second, flat in winter), so cold water is OVERSTATED: +2.6 % at 35 degF
     * here, about +0.2 % on the source's curve. No knee *(owner, 2026-08-08: "probably not worth it
     * i just want to show the relationship between this temperature and the plant")*. */
    work_loss_per_c: (949 - 885) / 949 / (61.8 - 40.3),
    src: 'Ginna UFSAR ch10 §10.4.3 (ML20339A040); C-9 from the same corpus'
  };

  function areaM2() { return COND.ginna_area_ft2 * COND.POWER_SCALE / FT2_PER_M2; }

  /* shellCapacity_kJK() — the lumped tube water + tube metal, from the sourced geometry. */
  function shellCapacity_kJK() {
    var IN3_PER_M3 = 61023.7;
    var len_in = COND.tube_len_ft * 12;
    var id_in = COND.tube_od_in - 2 * COND.tube_wall_in;
    var water_m3 = COND.tubes_total * len_in * Math.PI / 4 * id_in * id_in / IN3_PER_M3;
    var metal_m3 = COND.tubes_total * len_in * Math.PI / 4 *
                   (COND.tube_od_in * COND.tube_od_in - id_in * id_in) / IN3_PER_M3;
    var ginna = water_m3 * 1000 * 4.18 + metal_m3 * COND.rho_ss * COND.cp_ss;
    return ginna * COND.POWER_SCALE;
  }
  /* THE HOTWELL's inventory figures (#950). Normal = the sourced 2 x 28,000 gal, power-scaled. */
  var M3_PER_GAL = 3.785411784e-3;
  function hotwellNormalKg() {
    return COND.ginna_hotwell_gal * COND.ginna_hotwells * M3_PER_GAL * COND.hotwell_rho_kgm3 *
           COND.POWER_SCALE;
  }
  function hotwellSpanKg() { return COND.hotwell_span_per_normal * hotwellNormalKg(); }
  /* a save from before the hotwell carries no field: it lands at normal, which is what every
   * IC builds — the migration (#950) */
  function hotwellKg(cd) {
    if (!(typeof cd.hotwell_kg === 'number' && isFinite(cd.hotwell_kg))) cd.hotwell_kg = hotwellNormalKg();
    return cd.hotwell_kg;
  }
  /* the band, ONE place, for the board (#950): % of span */
  function hotwellBand() {
    return { normal_pct: COND.hotwell_normal_pct, low_pct: COND.hotwell_band_low_pct,
             high_pct: COND.hotwell_band_high_pct,
             suction_knee_pct: 100 * COND.hotwell_suction_frac / COND.hotwell_span_per_normal,
             suction_zero_pct: 0 };
  }
  /* ---- THE CST (coordinator recommendation pending owner ruling 2026-12-16) ---- */
  function makeupOn(cd) { return cd.makeup_enabled !== false; }
  function cstCapacityKg() {
    return COND.cst_gal_each * COND.csts * M3_PER_GAL * COND.cst_rho_kgm3 * COND.POWER_SCALE;
  }
  function cstKg(cd) {
    if (!(typeof cd.cst_kg === 'number' && isFinite(cd.cst_kg))) cd.cst_kg = COND.cst_initial_frac * cstCapacityKg();
    return cd.cst_kg;
  }
  function cstLevelPct(kg) { return Math.max(0, Math.min(100, 100 * kg / cstCapacityKg())); }
  function cstLowPct() { return 100 * COND.cst_ts_min_gal / (COND.cst_gal_each * COND.csts); }
  function valveFrac(x, start, full) { return Math.max(0, Math.min(1, (x - start) / (full - start))); }
  function hotwellLevelPct(kg) { return Math.max(0, Math.min(100, 100 * kg / hotwellSpanKg())); }
  /* the deliverable share of the feed pumps' flow the suction allows — see the header's law */
  function hotwellSuctionFrac(kg) {
    var knee = COND.hotwell_suction_frac * hotwellNormalKg();
    return kg >= knee ? 1 : Math.max(0, kg / knee);
  }
  /* stepHotwell(cd, dt, {condensate_kgs, feed_kgs}) — integrates the inventory. The CALLER
   * guarantees feed_kgs * dt <= hotwell_kg (it caps delivery at what is there); the floor at 0
   * is roundoff only. */
  function stepHotwell(cd, dt, flows) {
    var m = hotwellKg(cd), lvl0 = hotwellLevelPct(m);
    var inK = Math.max(0, flows.condensate_kgs || 0), outK = Math.max(0, flows.feed_kgs || 0);
    m += dt * (inK - outK);
    if (m < 0) m = 0;
    /* MAKEUP AND REJECT (coordinator recommendation pending owner ruling 2026-12-16): valve
     * positions off the level ENTERING the step (one step old, the house convention); makeup
     * limited by the CST water left after AFW's draw, reject by the CST's room and the hotwell's
     * own water. The CALLER caps AFW at the CST (afw_kgs * dt <= cst_kg). */
    var mk = 0, rj = 0, afw = 0, cst = null;
    if (makeupOn(cd) && dt > 0) {
      cst = cstKg(cd);
      afw = Math.max(0, flows.afw_kgs || 0);
      var cap = COND.hw_valve_full_frac * Math.max(0, flows.rated_kgs || 0);
      var cstAfter = Math.max(0, cst - afw * dt);
      mk = Math.min(cap * valveFrac(lvl0, COND.makeup_start_pct, COND.makeup_full_pct), cstAfter / dt);
      rj = Math.min(cap * valveFrac(lvl0, COND.reject_start_pct, COND.reject_full_pct),
                    (cstCapacityKg() - (cstAfter - mk * dt)) / dt, m / dt);
      m += dt * (mk - rj);
      cst = cst + dt * (rj - mk - afw);
      if (cst < 0) cst = 0;
      if (m < 0) m = 0;
      cd.cst_kg = cst;
    }
    cd.hotwell_kg = m;
    return { hotwell_kg: m, level_pct: hotwellLevelPct(m), suction_frac: hotwellSuctionFrac(m),
             condensate_kgs: inK, feed_kgs: outK, makeup_kgs: mk, reject_kgs: rj, afw_cst_kgs: afw,
             cst_kg: cst === null ? cstKg(cd) : cst, cst_level_pct: cstLevelPct(cst === null ? cstKg(cd) : cst) };
  }
  function f2c(f) { return (f - 32) * 5 / 9; }
  function dF2dC(d) { return d * 5 / 9; }

  /* CIRCULATING WATER FLOW IS DERIVED FROM THE SOURCED RISE, not chosen. At the design duty the
   * source says the water warms 24.5 degF, so m_cw = Q_design / (cp * dT) and nothing about the
   * flow is free. */
  function cwFlowKgs(rated_thermal_kW) {
    var dT = dF2dC(COND.cw_design_rise_f);
    var cp = 4.18;                                   /* kJ/kgK, cold water */
    /* The condenser rejects the cycle's REJECTED heat, not the reactor's output: what the turbine
     * did not convert. eta_cycle is the turbine's, so rejection is (1 - eta). */
    var eta = RD.turbine ? RD.turbine.etaCycle() : (1 / 3);
    return rated_thermal_kW * (1 - eta) / (cp * dT);
  }

  /* THE ONE AUTHORITY for the operator range (#591 item 1). The engine's command door calls
   * this rather than restating the bounds: a second copy of a clamp is how a control and its
   * caption come to disagree, which is the defect class #516 item 11 was. */
  function clampCwInlet(c) {
    if (c == null || !isFinite(c)) return null;
    return Math.max(f2c(COND.cw_min_f), Math.min(f2c(COND.cw_max_f), c));
  }

  function createCondenser(opts) {
    opts = opts || {};
    return {
      cw_inlet_c: opts.cw_inlet_c === undefined ? f2c(COND.cw_design_in_f) : opts.cw_inlet_c,
      cw_flow_kgs: opts.cw_flow_kgs === undefined ? null : opts.cw_flow_kgs,
      fouling: opts.fouling === undefined ? 0 : opts.fouling,
      rated_thermal_kW: opts.rated_thermal_kW === undefined ? 300000 : opts.rated_thermal_kW,
      /* THE SHELL STATE (#874): the lumped condensing temperature, degC. null = not yet
       * stepped; the first step lands it on that step's steady state (bumpless). A save from
       * before #874 carries no field, which reads the same way — that IS its migration. */
      T_cond_c: null,
      /* THE REFERENCE SHELL and the turbine's work factor (#968) — see stepCondenser */
      T_ref_c: null, work_frac: 1,
      /* THE AIR BLANKET (#530): fraction of tube area air blankets, 0 = none. A save from
       * before #530 carries no field and reads as none. */
      air_frac: 0,
      /* C-9 latched out on backpressure (#530 critic H2); a pre-#530 save reads false */
      c9_out: false,
      /* THE HOTWELL (#950): every IC opens at the sourced normal inventory (50 % of span) */
      hotwell_kg: opts.hotwell_kg === undefined ? hotwellNormalKg() : opts.hotwell_kg,
      /* MAKEUP/REJECT and the CST (coordinator recommendation pending owner ruling 2026-12-16):
       * on by default; a save without the field reads ON and its CST lands at the initial level */
      makeup_enabled: opts.makeup_enabled === undefined ? true : !!opts.makeup_enabled,
      cst_kg: COND.cst_initial_frac * cstCapacityKg()
    };
  }

  /* stepCondenser(cd, dt, drivers) -> the vacuum, and what it permits.
   *
   *   drivers.duty_kW          REQUIRED: the turbine exhaust's rejected heat (the cycle's)
   *   drivers.dump_kgs         steam the dumps pass to the shell (#874); default 0
   *   drivers.dump_h_kJkg      its enthalpy, REQUIRED when dump_kgs > 0 — dump steam did no
   *                            work, so it gives up h_steam - h_f(shell) in full
   *   drivers.cw_pumps_running default TRUE; false removes the circulating water entirely
   *   drivers.air_binding_frac 0..1, an unmodelled-mechanism handle — see the header
   *   drivers.air_leak         0..1, the AIR LEAK's severity (#530); 0 = sealed, the
   *                            ejectors draw any standing blanket down (COND.air_*)
   */
  function stepCondenser(cd, dt, drivers) {
    drivers = drivers || {};
    if (drivers.duty_kW === undefined) {
      throw new Error('pwr2_condenser: drivers.duty_kW is REQUIRED — the heat to reject belongs ' +
                      'to the CYCLE and is computed by the turbine that did the work. This layer ' +
                      'will not derive it from a steam flow that has already expanded.');
    }
    var cw = cd.cw_flow_kgs !== null ? cd.cw_flow_kgs : cwFlowKgs(cd.rated_thermal_kW);
    /* drivers.capacity_scale (#950): a profile's own condenser size, multiplying the circulating
     * water flow and the conductance together. Only the simplified PWR passes one (UNVERIFIED,
     * sized for its 100 % dump — pwr2_engine SIMPLE_COND_SCALE). Absent, the sourced condenser. */
    var capScale = drivers.capacity_scale > 0 ? drivers.capacity_scale : 1;
    if (capScale !== 1) cw *= capScale;
    var running = drivers.cw_pumps_running === undefined ? true : !!drivers.cw_pumps_running;
    if (!running) cw = 0;

    /* THE AIR BLANKET (#530): integrated exactly toward severity x the maximum on the
     * ejectors' time constant (COND.air_*, fitted — §8.50). A pre-#530 save has no field. */
    var leak = Math.max(0, Math.min(1, drivers.air_leak || 0));
    var air0 = isFinite(cd.air_frac) ? Math.max(0, cd.air_frac) : 0;
    var airSS = leak * COND.air_leak_max_frac;
    cd.air_frac = airSS + (air0 - airSS) * Math.exp(-dt / COND.air_ejector_tau_s);
    if (cd.air_frac < 1e-9) cd.air_frac = 0;

    /* Effective conductance: area degraded by fouling, by the air blanket, and by whatever
     * `air_binding_frac` stands in for. All are fractions REMOVED, so 0 is a clean condenser. */
    var degrade = 1 - Math.min(1, Math.max(0, cd.fouling) + cd.air_frac +
                                  Math.max(0, Math.min(1, drivers.air_binding_frac || 0)));
    if (degrade < 0) degrade = 0;
    var UA_kW = COND.U_w_m2k * areaM2() * degrade / 1000;
    if (capScale !== 1) UA_kW *= capScale;

    /* THE HEAT ARRIVING (#874 b). Two streams, and they are NOT the same kind of heat:
     *   the turbine EXHAUST has already done work, so it brings the cycle's rejection, which
     *   the turbine computes and hands in as duty_kW (see the header's 395 MW lesson);
     *   the DUMPS bypass the turbine, so every kg gives up its whole enthalpy above the
     *   shell's saturated liquid — h_steam - h_f(T_shell). It used to bring NOTHING: Mode 3
     *   with the dumps 100 % open read 29.57 inHg, BETTER than the 27.52 inHg design point,
     *   and a turbine trip onto the dumps improved the gauge. The liquid enthalpy is taken at
     *   the PREVIOUS shell temperature, one step old, the house convention. */
    var cp = 4.18;
    var dumpKgs = Math.max(0, drivers.dump_kgs || 0);
    if (dumpKgs > 0 && !(isFinite(drivers.dump_h_kJkg))) {
      throw new Error('pwr2_condenser: drivers.dump_h_kJkg is REQUIRED with dump_kgs — the ' +
                      'steam\'s enthalpy belongs to the steam generator that made it.');
    }
    var Csh = shellCapacity_kJK();
    var T0 = (cd.T_cond_c === null || cd.T_cond_c === undefined || !isFinite(cd.T_cond_c))
             ? null : cd.T_cond_c;
    var hLiq = W.h_f(W.P_sat(T0 === null ? cd.cw_inlet_c : T0));
    var Q_dump = dumpKgs > 0 ? dumpKgs * Math.max(0, drivers.dump_h_kJkg - hLiq) : 0;
    var Q = drivers.duty_kW + Q_dump;
    if (!(Q > 0)) Q = Math.max(0, Q || 0);

    /* THE SHELL (#874 a). One lumped node of capacity Csh at the condensing temperature:
     *
     *     Csh dT/dt = Q - (T - T_cw_in) / R,      R = 1/(m_cw cp) + 1/UA
     *
     * The rejection term is the exchanger the old algebraic model already had, inverted, so the
     * STEADY state is the old answer exactly: T_ss = T_cw_in + Q R is
     * T_cw_out = T_cw_in + Q/(m_cw cp) followed by T_cond = T_cw_out + Q/UA. Integrated EXACTLY
     * (exponential), so it is unconditionally stable at any dt. MEASURED tau = Csh R = 16.6 s on
     * the clean design condenser. With NO circulating water (or no conductance) nothing leaves:
     * the shell warms at Q/Csh and holds when nothing arrives.
     *
     * ⚠ DECLARED — UNVERIFIED, AND IT UNDERSTATES THE LOSS: with the water gone, the turbine
     * tripped and C-9 shut on the pump term, no stream in this model still reaches the shell,
     * so the vacuum HOLDS. A real one keeps losing it to heater and MSR drains, gland steam and
     * air in-leakage (the other cause UFSAR §15.2.4 names), at a rate the corpus does not give.
     * Above atmospheric the exhaust-hood relief is not modelled: the shell is capped at
     * T_sat(P_atm) and the vacuum floors at zero. */
    var T_cw_out, T_cond, P_cond, Q_rej;
    var R = (cw > 0 && UA_kW > 0) ? 1 / (cw * cp) + 1 / UA_kW : null;
    var T_ss = R !== null ? cd.cw_inlet_c + Q * R : null;
    if (T0 === null) {
      /* first step: the steady state — at the DESIGN flow if the pumps are off at birth */
      T0 = T_ss !== null ? T_ss : cd.cw_inlet_c + Q * (1 / (cwFlowKgs(cd.rated_thermal_kW) * cp) +
                                                     1 / (COND.U_w_m2k * areaM2() / 1000));
    }
    if (R !== null) {
      T_cond = T_ss + (T0 - T_ss) * Math.exp(-dt / (Csh * R));
    } else {
      T_cond = T0 + Q * dt / Csh;
    }
    var T_cap = W.T_sat(P_ATM_KPA / 1000);
    if (T_cond > T_cap) T_cond = T_cap;
    cd.T_cond_c = T_cond;
    Q_rej = R !== null ? (T_cond - cd.cw_inlet_c) / R : 0;
    T_cw_out = R !== null ? cd.cw_inlet_c + Q_rej / (cw * cp) : cd.cw_inlet_c;
    /* DALTON (#530): the shell pressure is the steam's saturation pressure PLUS the air's
     * partial pressure. The blanket above degrades the exchanger, which matters at load; the
     * partial pressure does not care about load, which is what still takes the vacuum at hot
     * zero power (measured without it: a full-severity leak left 29.55 inHg untouched there).
     * The air's pressure per unit blanket is fitted with the rest (COND.air_kpa_per_frac). */
    P_cond = W.P_sat(T_cond) + cd.air_frac * COND.air_kpa_per_frac / 1000;

    /* THE TURBINE'S WORK FACTOR (#968). The reference is the same shell on clean tubes, design
     * flow and the 50 degF design inlet, taking the SAME heat with the same lag. It carries the
     * load dependence, so the factor is EXACTLY 1 at 50 degF at every load and in every transient;
     * only warm or cold water, air, fouling or lost flow moves it. With air in, the exhaust feels
     * the total pressure, so the temperature compared is that pressure's saturation. A save from
     * before #968 has no reference: it starts as far from steady as the shell is (no bump). */
    var cwRef = cwFlowKgs(cd.rated_thermal_kW) * capScale;
    var UAref = COND.U_w_m2k * areaM2() / 1000 * capScale;
    var Rref = 1 / (cwRef * cp) + 1 / UAref;
    var TrefSS = f2c(COND.cw_design_in_f) + Q * Rref;
    var Tref0 = typeof cd.T_ref_c === 'number' && isFinite(cd.T_ref_c) ? cd.T_ref_c
              : TrefSS + (T_ss !== null ? T0 - T_ss : 0);
    cd.T_ref_c = Math.min(T_cap, TrefSS + (Tref0 - TrefSS) * Math.exp(-dt / (Csh * Rref)));
    var T_exh = cd.air_frac > 0 ? W.T_sat(P_cond) : T_cond;
    cd.work_frac = Math.max(0, 1 - COND.work_loss_per_c * (T_exh - cd.T_ref_c));

    var P_cond_kPa = P_cond * 1000;
    var vacuum_kPa = P_ATM_KPA - P_cond_kPa;
    if (vacuum_kPa < 0) vacuum_kPa = 0;
    var backpressure_in_hg = P_cond_kPa * IN_HG_PER_KPA;
    var c9Out = cd.c9_out === true;
    if (backpressure_in_hg >= COND.c9_removed_in_hg) c9Out = true;
    else if (backpressure_in_hg < COND.c9_permissive_in_hg) c9Out = false;
    cd.c9_out = c9Out;

    return {
      /* the indication the contract names */
      condenser_vacuum_kpa: vacuum_kPa,
      cw_inlet_temp_c:      cd.cw_inlet_c,
      /* the physics behind it, reported so a player can see WHY the vacuum moved */
      backpressure_in_hg:   backpressure_in_hg,
      P_cond_mpa:           P_cond,
      T_cond_c:             T_cond,
      T_ref_c:              cd.T_ref_c,
      work_frac:            cd.work_frac,   /* #968: the turbine applies it (stepTurbine drivers.work_frac) */
      cw_outlet_c:          T_cw_out,
      cw_rise_c:            T_cw_out - cd.cw_inlet_c,
      cw_flow_kgs:          cw,
      duty_kW:              Q,
      dump_duty_kW:         Q_dump,
      rejected_kW:          Q_rej,
      air_frac:             cd.air_frac,
      air_leak_frac:        leak,            /* the hole's size, 0..1 of the largest: the inflow in this law */
      /* ⚠ THE C-9 PERMISSIVE IS REPORTED, NEVER ENFORCED (HR5). This layer says whether the
       * condenser is in a state the interlock would accept; the control layer decides what to do
       * about it, and pwr2_relief.js takes availability as a driver precisely so that decision
       * stays where it belongs. */
      c9_permissive_met: backpressure_in_hg < COND.c9_permissive_in_hg,
      c9_removed:        backpressure_in_hg >= COND.c9_removed_in_hg,
      /* The honest availability signal a caller can hand to pwr2_relief.js. */
      /* THE BAND IS A LATCH (#530 critic H2). It used to be the removal point both ways, so a
       * plant sitting at 7.6 inHg abs (a load cut onto an air leak) cycled the dumps 0 <-> 100 %:
       * MEASURED 224 C-9 transitions in 600 s, the vacuum pinned at 22.32 inHg. Out at the
       * removal point, back in only below the permissive (cd.c9_out, carried in the save with
       * cd; a save without it reads false). Both points INHERITED/UNVERIFIED — see the header. */
      available:         !c9Out && cw > 0,
      /* THE TWO SOURCED TURBINE TRIPS the condenser owns (#874), reported for the engine to
       * act on: Ginna ch10 §10.2's solenoid trip on "Trip of all circulating water pumps" and
       * the mechanical diaphragm at "20 in. of mercury" (COND.low_vac_trip_in_hg). */
      cw_lost:           !(cw > 0),
      low_vacuum_trip:   vacuum_kPa * IN_HG_PER_KPA <= COND.low_vac_trip_in_hg,
      /* THE HOTWELL (#950), as it stands entering the step; the engine re-reports it after
       * stepHotwell has integrated this step's condensate and feed */
      hotwell_kg:        hotwellKg(cd),
      hotwell_level_pct: hotwellLevelPct(hotwellKg(cd)),
      cst_kg:            cstKg(cd),
      cst_level_pct:     cstLevelPct(cstKg(cd))
    };
  }

  root.RD = root.RD || {};
  root.RD.pwr2 = root.RD.pwr2 || {};
  root.RD.pwr2.condenser = {
    COND: COND, areaM2: areaM2, shellCapacity_kJK: shellCapacity_kJK, cwFlowKgs: cwFlowKgs, clampCwInlet: clampCwInlet,
    createCondenser: createCondenser, stepCondenser: stepCondenser,
    hotwellNormalKg: hotwellNormalKg, hotwellSpanKg: hotwellSpanKg, hotwellKg: hotwellKg,
    cstCapacityKg: cstCapacityKg, cstKg: cstKg, cstLevelPct: cstLevelPct, cstLowPct: cstLowPct,
    makeupOn: makeupOn,
    hotwellLevelPct: hotwellLevelPct, hotwellBand: hotwellBand, hotwellSuctionFrac: hotwellSuctionFrac, stepHotwell: stepHotwell,
    P_ATM_KPA: P_ATM_KPA, IN_HG_PER_KPA: IN_HG_PER_KPA
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
