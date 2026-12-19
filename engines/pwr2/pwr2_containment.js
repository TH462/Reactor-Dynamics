/* pwr2_containment.js — Layer 5: CONTAINMENT. (#479)
 *
 * Where a break discharges to. D4 §31.3 argued this was the WRONG system to build before
 * `pwr2_break.js` existed, because with nothing entering it a containment reports its initial
 * condition for ever — two constants where the condenser produced a coupling. The break landed, so
 * this is now worth having.
 *
 * ---------------------------------------------------------------------------------------
 * SOURCED, both Ginna UFSAR ch15 (ML20339A101) — the anchor plant:
 *   NET FREE VOLUME **1×10⁶ ft³**  — *"Containment net free volume, ft3 1E6"*
 *   INITIAL CONDITION **125 °F and 0 psig (14.7 psia)**, normal operation, UFSAR ch6 §6.2.2.1.2.2 (owner
 *   ruling 2026-12-15) — NOT the analysis' *"initial (pre-accident) containment conditions of 125ºF and
 *   1.0 psig"* (ch15; TS Bases B 3.6.4). See CTMT.initial_psig.
 *
 * ⚠ THERE IS NO SOURCED DESIGN PRESSURE, and the near-miss is worth recording. The only hit in the
 * corpus is NUREG-1431 Rev 4 Bases: *"[44.1] psig results from the LOCA analysis… maximum peak
 * containment atmosphere temperature of [385]°F"* — both **bracketed template placeholders**, the
 * plant-specific number a licensee fills in. That is the trap #380 records, where a bracketed
 * "~30–32 %" SG lo-lo survived two evidence passes because both verdicted the mechanism and
 * inherited the figure. So this file has **no failure pressure and no design limit**, and it does
 * not invent one.
 *
 * ---------------------------------------------------------------------------------------
 * THE VOLUME BASIS, and it is deliberately NOT the power basis its neighbours use.
 *
 * `run_pwr2_bases.js` pins which system scales how and why: CVCS on VOLUME because charging moves
 * a fraction of inventory; ECCS and RHR on POWER because they carry decay heat; the condenser on
 * POWER because it rejects heat. **Containment is sized to hold the primary INVENTORY when it
 * flashes** — the mass and its stored energy, not a power — so it scales on VOLUME, with CVCS.
 * That is a third system on the volume basis and the first one added since the gate was written;
 * `run_pwr2_bases.js` should be extended to pin it.
 *
 * ---------------------------------------------------------------------------------------
 * THE MODEL — a lumped air/steam atmosphere over a liquid sump.
 *
 *     air     an IDEAL GAS of fixed mass, from the sourced initial condition
 *     steam   whatever the break has delivered and not condensed
 *     P       = P_air + P_steam, the partial pressures summed (Dalton)
 *     T       from the energy the break delivered against the atmosphere heat capacity
 *
 * ⚠ SPRAY AND THE FAN COOLERS ARE BUILT (#784, 2026-09-21). THE PARAGRAPH THIS REPLACES WAS A
 *   PREMISE THAT HAD EXPIRED, and the expiry is the lesson. It read "NO SPRAY. NO FAN COOLERS.
 *   NO RECOMBINERS. Their capacities are not in the corpus — searched, nothing numeric". A
 *   `find_source` pass on 2026-09-21 turned up BOTH system capacities in the anchor plant's own
 *   documents — flow, temperature and response time, all quoted verbatim in the CS block below —
 *   so the sentence had been telling readers a search had failed for a month after it stopped
 *   being true. That is #460's trap, caught in this file's header exactly as `pwr2_protection.js`
 *   caught it in its own. What is genuinely still unsourced is ONE number: the fan coolers'
 *   heat-transfer coefficient, which is [fitted] and says so at its declaration (#894 found one
 *   unit's accident DUTY in UFSAR ch6 — a check point for the fit, quoted there, not yet adopted).
 *   THE FANS RUN IN NORMAL OPERATION TOO (#894, 2026-12-11) — see `crfc_units_normal`.
 *   RECOMBINERS ARE STILL NOT BUILT and their contract fields stay static-false — the ruling
 *   authorising this work *(OWNER RULING, 2026-09-21: "Authorise it — auto-only (Recommended)")*
 *   named containment spray, the fan coolers and the steam-line isolation that goes with them,
 *   and nothing else.
 *   NO SUMP GEOMETRY, so `containment_sump_pct` stays missing: the mass is tracked, but turning it
 *   into a level needs a sump map this engine does not have and the corpus does not give.
 *   THE STRUCTURAL HEAT SINKS ARE BUILT (#799, owner 2026-12-15: "Add the containment heat sinks"):
 *   Ginna UFSAR ch6 Tables 6.2-19/6.2-20, the Uchida coefficient — see the HS block. Until then this
 *   header said "NO STRUCTURAL HEAT SINK", and the peaks it overstated are re-measured there.
 */
(function (root) {
  'use strict';

  var RD = root.RD && root.RD.pwr2;
  var W  = RD && RD.water;
  /* #514: the flash solve's residual pays P_sat on every evaluation — through the table
   * (pwr2_core's idiom) it is two array reads instead of pwr2_water's 80-iteration
   * bisection. Cold-started at 62 evaluations a step this module was 16 % of the whole
   * engine step (~174 us of 1090). */
  var VT = RD && RD.vtable;
  var PSAT = VT ? VT.P_sat_T : (W && W.P_sat);

  var FT3_PER_M3 = 35.3147;
  var PSI_PER_MPA = 145.0377;
  var R_AIR = 0.287;             /* kJ/kgK */
  var CV_AIR = 0.718;            /* kJ/kgK */

  var CTMT = {
    ginna_free_volume_ft3: 1.0e6,     /* [sourced] Ginna UFSAR ch15 */
    initial_temp_f:        125.0,     /* [sourced] pre-accident */
    /* [sourced, OWNER RULING 2026-12-15] 0 psig, the plant AS OPERATED: Ginna UFSAR ch6 (ML20339A065)
     * §6.2.2.1.2.2 item 2, "Normal operation atmosphere conditions are 125 °F, density of 0.0717 lb/ft3,
     * and pressure of 14.7 psia." DEPARTS from the analysis value, TS Bases B 3.6.4 (ML20339A221):
     * "The initial pressure condition used in the containment analysis was 15.7 psia (1.0 psig)" —
     * a conservative licensing bound, which made a 5 % small break trip on CONTAINMENT PRESSURE HIGH
     * before low pressurizer pressure, against UFSAR ch15 §15.6.4.1.3.4 (#799). Owner: "Yes" to
     * "Start containment at 0 psig (normal operation), so the small break trips on low pressure
     * first?" (RULINGS.md). 125 °F is common to both sources. */
    initial_psig:          0.0,
    src: 'Ginna UFSAR ch15 (ML20339A101) free volume; ch6 (ML20339A065) §6.2.2.1.2.2 normal-operation 125 °F, 14.7 psia'
  };

  /* ---- ACTIVE HEAT REMOVAL (#784) — CONTAINMENT SPRAY AND THE RECIRCULATION FAN COOLERS ----
   *
   * SOURCED, and the sourcing is why the "no capacity exists in the corpus" declaration above
   * could be retired. Two documents, quoted:
   *
   *   Ginna UFSAR ch15 (ML20339A101) Table 15.6-18a, "PARAMETERS FOR CONTAINMENT PRESSURE —
   *   DRY CONTAINMENT DATA": *"Spray system / Number of pumps operating 2 / Runout flow rate
   *   1800 gpm each"*, *"Refueling water storage tank (RWST) temperature 50F"*, *"Service water
   *   temperature 30F"*, *"Safeguards containment recirculation fan coolers (CRFCs) / Number of
   *   fan coolers operating 4"*. The same chapter's Table 15.6-11 item H repeats the flow:
   *   *"Maximum Containment Spray Flow 1800 gpm per pump"*.
   *
   *   Ginna TS Bases B 3.6.6 (ML20339A221): *"The CS System consists of two redundant, 100%
   *   capacity trains"*; *"The CRFC System consists of four fan units"*, *"During normal
   *   operation, at least two fan units are typically operating"*, *"In post accident operation
   *   following a SI actuation signal, the CRFC System fans are designed to start automatically
   *   if not already running"*; *"The CS System total response time is 28.5 seconds for one pump
   *   to the upper spray header and 26.5 seconds for two pumps"*; *"The CRFC System total
   *   response time of 44 seconds, includes signal delay, DG startup (for loss of offsite
   *   power), and service water pump and CRFC unit startup times"*.
   *
   * ⚠ ONE SPRAY TRAIN, NOT TWO, AND IT IS A SOURCED CHOICE RATHER THAN A CONSERVATISM. Table
   * 15.6-18a is the MINIMUM-containment-pressure analysis — its whole purpose is to maximise
   * cooling (2 pumps, 4 fans, 50 degF RWST, 30 degF service water, "Fastest post accident
   * initiation of fan coolers 0 seconds"), because ECCS reflood performance improves with
   * BACKPRESSURE and that case is conservative in the other direction. The configuration the
   * plant is licensed to RESPOND with is the post-single-failure one, and B 3.6.6 states it:
   * *"a LOCA mass and energy event with a loss of offsite power, and a single failure of an EDG,
   * which causes the loss of one of two containment spray pumps and two of four fan coolers"*,
   * *"at least one CS train, the NaOH System, and two CRFC units operate, assuming the worst case
   * single active failure"*. HR9 — this sim models the plant as operated — so ONE spray train
   * and TWO fan units are carried, and the response time taken is the ONE-pump 28.5 s rather
   * than the two-pump 26.5 s or the min-pressure case's 9 s.
   *
   * ⚠ THE SCALE IS THE VOLUME BASIS, the same one the free volume above uses, NOT the power
   * basis. Spray and the fan coolers cool an ATMOSPHERE whose mass is set by the free volume, so
   * scaling them on anything else would give this plant a spray of a different effectiveness from
   * the plant it is sourced from. `run_pwr2_bases.js` pins which system scales how.
   *
   * ⚠ NO RWST INVENTORY NODE EXISTS on this plant (declared, `Manuals/12` §13.0, the same
   * omission `pwr2_eccs.js` carries), so spray runs for as long as it is demanded. The anchor
   * plant's *"Minimum Usable RWST Volume 184,950 gal"* would feed one 1800 gpm pump for about
   * 103 minutes before the switchover to sump recirculation this engine does not model.
   */
  var CS = {
    kind: '[sourced]',
    spray_gpm_per_pump:  1800.0,   /* ch15 Table 15.6-18a "Runout flow rate 1800 gpm each" */
    spray_trains:        1,        /* TS Bases B 3.6.6 — the credited post-single-failure train */
    rwst_temp_f:         50.0,     /* ch15 Table 15.6-18a */
    spray_response_s:    28.5,     /* TS Bases B 3.6.6, ONE pump to the upper spray header */
    crfc_units:          2,        /* TS Bases B 3.6.6 — credited post-single-failure */
    crfc_response_s:     44.0,     /* TS Bases B 3.6.6, CRFC total response time */
    /* NORMAL-OPERATION FAN COOLERS (#894, owner 2026-12-11: "We should add containment cooling and
     * at least see how it affects things"). The fans are NOT a post-accident-only system — they
     * are the building's normal cooling, and the realign on SI only trips their dampers to the
     * accident position and opens the full-flow service-water bypass. Sourced:
     *   TS Bases B 3.6.6 (ML20339A221): *"During normal operation, at least two fan units are
     *   typically operating. The CRFC System, operating in conjunction with other containment
     *   ventilation and air conditioning systems, is designed to limit the ambient containment air
     *   temperature during normal plant operation"*.
     *   UFSAR ch6 Rev 29 (ML20339A065) §6.2.2.1.1.1: *"The cooling capacity of the CRFC system is
     *   sized to remove the normal heat loss from equipment and piping in the reactor containment
     *   during plant operation"*; §6.2.2.1.2.3: *"During normal operation, cooling water flow
     *   through the units is throttled for containment temperature control purposes by a valve on
     *   the common discharge header"*; §6.2.2.1.2.2 assumption 2: *"Normal operation atmosphere
     *   conditions are 125 F, density of 0.0717 lb/ft3, and pressure of 14.7 psia"*.
     * FOUR UNITS (OWNER RULING 2026-12-12: "two or four at power?" - "4"), the UFSAR design
     * statement, ch6 Rev 29 (ML20339A065) §6.2.2.1.2.1: *"Since all four CRFC units during MODES
     * 1 and 2 and two CRFC units during accident conditions discharge into a common distribution
     * header, no space in the containment is dependent on a single unit for cooling and
     * ventilation"*. It replaces the TS Bases B 3.6.6 floor "at least two fan units are typically
     * operating" (a minimum, not the design count). The post-SI realign still credits TWO units
     * (`crfc_units`, the licensed post-single-failure CREDIT, kept as the constant and the
     * `fanRemovalKW` default); the realign changes service-water flow and diverts two fans through
     * the charcoal filters, but their coils still cool (UFSAR ch6 L3024-3027 of the Rev 29 text;
     * two is the minimum-safeguards case, L2252-2263; L3205-3207), so the realign never drops a
     * running fan: with AC power either signal means FOUR (TS Bases: fans "start automatically if
     * not already running"). The coefficient is per unit and unchanged.
     * DECLARED (2026-12-12): the UFSAR says "MODES 1 and 2"; this model runs four in EVERY mode with
     * AC power, Mode 5 included. No effect without a break (the term is zero at the 125 F sink).
     * The throttled service water is a temperature controller holding the building at its
     * normal condition; the self-limiting term toward `fan_sink_temp_f` below IS that controller
     * (proportional, its full gain the coil's whole UA). The normal heat loss from piping it
     * removes has no model here (no source gives its size in the corpus), so with no break the
     * term is exactly zero and an intact containment is unchanged by this. AC-gated with the
     * rest: a blackout stops them. */
    crfc_units_normal:   4,        /* UFSAR ch6 §6.2.2.1.2.1 "all four CRFC units during MODES 1 and 2" (owner 2026-12-12) */
    /* ⚠ [fitted] — THE ONE NUMBER IN THIS BLOCK THAT IS NOT SOURCED, and it is isolated here so
     * a reader cannot mistake it for one that is. NO document in any lane's corpus gives a CRFC
     * heat-removal rate: `find_source` for "fan cooler", "Btu/hr.*fan", "heat removal rate" and
     * "recirculation fan" on 2026-09-21 returns the system description and no capacity. Two
     * sourced constraints bound the fit and both are recorded so it can be re-argued:
     *   ORDERING — GEND-061 (the TMI-2 hydrogen-burn report), verbatim: *"Heat transfer from the
     *   containment atmosphere to containment sprays is rapid compared to heat removal by
     *   containment coolers"*. So the fan term must be the SLOWER, diverse train. MEASURED at
     *   this value at the mitigated peak (141.6 degC / 286.9 degF): spray removes 9.2 MW against
     *   the fan coolers' 3.9 MW — a ratio of 2.3, spray ahead, as the source orders them.
     *   OUTCOME — TS Bases B 3.6.6: *"a minimum of two CRFC units and one CS train are required
     *   to maintain containment peak pressure and temperature below the design limits"*, with
     *   *"the highest peak containment pressure is 59.7 psig"*. MEASURED, this plant's large
     *   loss-of-coolant accident at severity 1.0, full stack, 600 s: 78.5 psig with neither
     *   system (the #778 figure), 70.0 psig on the fan coolers alone, 62.7 psig on spray and
     *   the isolation alone, 57.8 psig with both — and only the last TURNS OVER, peaking at
     *   402.7 s instead of still climbing at 600.
     * ⚠ DO NOT RETUNE THIS TO BUY MARGIN AGAINST THE 59.7 psig. The figures above were measured
     * with no structural heat sink; #799 (2026-12-15) built it (the HS block below), and the margin
     * it bought is the walls', sourced, not a fitted coefficient's. The fan value was NOT moved.
     * #894 (2026-12-11) — A SOURCED DUTY NOW EXISTS, one the 2026-09-21 search could not see because
     * the UFSAR chapter carrying it was not in the corpus. Ginna UFSAR ch6 Rev 29 (ML20339A065)
     * §6.2.2.1.1.2: *"Each of the containment recirculation fan coolers (CRFC) installed during the
     * 1993 refueling outage provides a minimum heat removal capability of 54.6 x 10^6 Btu/hr with
     * containment conditions of 74.7 psia, 286 F saturated steam and air mixture, with a minimum
     * service water (SW) system flow of 915 gpm at 80 F maximum inlet temperature"* (16.0 MW), and
     * the bounding minimum used in the design-basis transients was later REDUCED by Reference 43
     * (85 F lake, degraded SW) to a value the UFSAR text does not print. THIS value gives, per unit
     * at the anchor scale and 286 F, 150 x (141.1 - 51.7) = 13.4 MW (45.8 x 10^6 Btu/hr) — 84 % of
     * the printed minimum, possibly at or under the unprinted bounding one. Left as it is: moving it
     * reprices every LOCA number for a 16 % gap whose true target is unknown; the owner's call.
     * PER FAN UNIT, kW per K of atmosphere elevation, at the anchor plant's scale. */
    crfc_ua_kw_per_k_per_unit: 150.0,
    /* THE FANS' SINK TEMPERATURE IS THE PRE-ACCIDENT CONTAINMENT CONDITION, NOT SERVICE WATER,
     * and that is a deliberate modelling choice with its own reason. Driving the removal off the
     * sourced 30 degF service water would let a realigned fan drag a RECOVERED containment ~95
     * degF below the state the source says it normally sits in — because this engine has no
     * normal heat load from hot piping to hold it there (the structural heat sinks, #799, would
     * only slow the fall: they give their heat back at the declared 2 Btu/hr-ft2-F), the thing that
     * makes a real fan cooler park at 125 degF instead of at the service-water temperature. #894: it is ALSO the normal-operation controller's setpoint — UFSAR ch6
     * §6.2.2.1.2.3, service water *"throttled for containment temperature control purposes"*, and
     * §6.2.2.1.2.2 *"Normal operation atmosphere conditions are 125 F"*. Taking the sourced 125 degF as the sink makes the term
     * self-limiting at exactly the condition the plant is documented to sit at, which is what
     * the missing models would have done. The realign is a ONE-SHOT with no automatic securing
     * (the retired engine's row is the same), so a term that did not self-limit would run for
     * ever. DECLARED as a simplification, not sourced. */
    fan_sink_temp_f:     125.0,
    src: 'Ginna UFSAR ch15 (ML20339A101) Table 15.6-18a + Table 15.6-11H; Ginna TS Bases ' +
         'B 3.6.6 (ML20339A221). CRFC UA is [fitted] — see its own comment.'
  };
  /* ONE PATCH POINT for the gate's A/B legs and its mutation set (`run_pwr2_ctmt_esf.js`). The
   * decomposition that proves spray and the fan coolers are SEPARATELY sufficient has to neuter
   * one at a time, and it must neuter them at the SAME line the mutations do or the two would be
   * measuring different plants. Inert in production — the marker is a comment. */
  /*__CS_PATCH__*/

  function f2c(f) { return (f - 32) * 5 / 9; }
  function psigToMpa(p) { return (p + 14.696) / PSI_PER_MPA; }

  /* VOLUME basis — see the header. Uses CVCS's scale so the two cannot drift apart. */
  function volumeScale() {
    return RD.cvcs ? RD.cvcs.volumeScale() : 1;
  }
  function freeVolumeM3() {
    return CTMT.ginna_free_volume_ft3 * volumeScale() / FT3_PER_M3;
  }

  /* SPRAY MASS FLOW, kg/s, on this plant's scale. gpm -> m3/s -> kg/s at the RWST's own sourced
   * temperature, the same convert-once-at-the-constant discipline `pwr2_afw.js` uses for gpm. */
  var GPM_PER_M3S = 15850.32;
  /* ⚠ THE TEMPERATURE-KEYED PROPERTIES, NOT THE PRESSURE-KEYED ONES — the #524 envelope-wall
   * trap. `W.P_sat(10 degC)` is 0.0012 MPa, an order of magnitude below Layer 0's own
   * `LIMITS.P_MIN` of 0.1, so routing 50 degF RWST water through `h_f(P_sat(T))` would evaluate
   * the whole liquid branch at a clipped pressure. `rho_l_sat(T)` / `h_l_sat(T)` take T
   * directly and are valid from 0 degC. */
  function sprayFlowKgs() {
    var v = CS.spray_gpm_per_pump * CS.spray_trains / GPM_PER_M3S;   /* m3/s at Ginna scale */
    return v * W.rho_l_sat(f2c(CS.rwst_temp_f)) * volumeScale();
  }
  /* The enthalpy the spray stream carries in, kJ/kg. */
  function sprayEnthalpy() { return W.h_l_sat(f2c(CS.rwst_temp_f)); }
  /* FAN-COOLER REMOVAL, kW, at an atmosphere temperature of T_c. Self-limiting at the sourced
   * pre-accident condition — see the CS block for why the sink is that and not service water. */
  function fanRemovalKW(T_c, units) {
    var dT = T_c - f2c(CS.fan_sink_temp_f);
    if (!(dT > 0)) return 0;
    return CS.crfc_ua_kw_per_k_per_unit * (units === undefined ? CS.crfc_units : units) *
           dT * volumeScale();
  }

  /* ---- STRUCTURAL HEAT SINKS (#799) — THE WALLS AND THE STEEL INSIDE THE BUILDING ----------------
   *
   * OWNER RULING 2026-12-15: "Add the containment heat sinks". The concrete, the steel liner and the
   * crane, beams and grating inside the building take heat out of the atmosphere from the first
   * second of a break; the term this file's header declared missing.
   *
   * SOURCED, Ginna UFSAR ch6 Rev 29 (ML20339A065), the anchor plant's licensing containment model:
   *   §6.2.1.2.2 (LOCA GOTHIC model): *"The containment structural heat sink input is provided in
   *   Table 6.2-19, and the corresponding material properties are listed in Table 6.2-20."*
   *   *"The heat sink data is based on conservatively low surface areas"*.
   *   Table 6.2-19 "CONTAINMENT STRUCTURAL HEAT SINK INPUT" — area (ft2) and each layer's material
   *   and thickness (inches), transcribed row by row in `HS.sinks`.
   *   Table 6.2-20 "MATERIAL PROPERTIES FOR CONTAINMENT STRUCTURAL HEAT SINKS" — conductivity
   *   (Btu/hr-ft-F) and, in the column printed "Specific Heat (Btu/lbm-F)", the VOLUMETRIC heat
   *   capacity in Btu/ft3-F: the text says so, *"The volumetric heat capacity and thermal conductivity
   *   for the heat sink materials is summarized in Table 6.2-20"* (31.5 for concrete is about 145
   *   lb/ft3 x 0.22 Btu/lb-F; no solid has a specific heat of 31.5 Btu/lb-F).
   *   The gap rows are AIR at the table's thickness, which reproduces the text's conductances:
   *   *"A gap conductance of 10 Btu/hr/ft2/F is assumed between steel and concrete. A gap of 20
   *   Btu/hr-ft2/F is assumed for the minimum gap conductance between layers of insulation and steel
   *   or concrete"* — 0.0174 / (0.021/12) = 9.9 and 0.0174 / (0.010/12) = 20.9.
   * EXCLUDED, sourced: sinks 3-7, the basement floor and the sumps. The same section, assumption 3:
   *   *"For the GOTHIC LOCA model, all of the sump heat sinks (3, 4, 5, 6 and 7) are considered to be
   *   submerged"*, *"The conductors assumed submerged are essentially insulated from the vapor after
   *   the pools develop."* This model has no sump geometry to say when that happens, so it takes the
   *   licensing model's choice — the smaller sink (9,192 ft2 left out of 153,210; 144,018 ft2 modelled).
   * ⚠ SINK 11's AREA is printed "18.846" in the text extraction; read as 18,846 ft2 (the table's other
   *   areas use a comma, and 18.8 ft2 of loop-compartment wall is not a structure). The older ch15
   *   Table 15.6-18b gives 10,370 ft2 for the same row. DECLARED.
   *
   * THE CONDENSING COEFFICIENT — the UCHIDA data, as the U.S. NRC Standard Review Plan tabulates it.
   *   Ginna's GOTHIC model uses the Diffusion Layer Model (§6.2.1.2.2: *"The DLM correlation does not
   *   require the user to specify a revaporization input value, as was done in previous analyses using
   *   the Uchida correlation"*), a mechanistic mass-transfer model with no closed form this file could
   *   carry. Its predecessor, Uchida, is a table, and NUREG-0800 SRP 6.2.1.5 Draft Rev. 3 (April 1996,
   *   ML052070492), Branch Technical Position CSB 6-1 Table 3 "UCHIDA HEAT TRANSFER COEFFICIENTS",
   *   prints it (lb air / lb steam : Btu/hr-ft2-F): 50:2, 20:8, 18:9, 14:10, 10:14, 7:17, 5:21, 4:24,
   *   3:29, 2.3:37, 1.8:46, 1.3:63, 0.8:98, 0.5:140, 0.1:280. Interpolated log-log, clamped at the ends.
   *   ⚠ TAKEN AT 1.0x, NOT THE SRP's 1.2x, AND WITHOUT ITS TAGAMI BLOWDOWN PEAK. BTP CSB 6-1 B.3.b is
   *   the MINIMUM-pressure analysis (it wants the walls to take as much as is credible, because ECCS
   *   reflood improves with backpressure): *"assume condensing heat transfer coefficients 1.2 times
   *   greater than those predicted by the Uchida data"* and, in blowdown, *"a peak value four times
   *   greater than the maximum calculated condensing heat transfer coefficient at the end of blowdown,
   *   using the Tagami correlation"*. Both point the other way from a plant as operated, so neither is
   *   taken. Uchida is the low-turbulence, post-blowdown coefficient, so during a large break's first
   *   ~20 s this UNDERSTATES what the walls take (the peak reads high). DECLARED.
   *   Applied to every exposed surface, metal and concrete, painted or not — the SRP's *"The calculated
   *   condensing heat transfer coefficients based on the above method should be applied to all exposed
   *   passive heat sinks, both metal and concrete, and for both painted and unpainted surfaces"*; the
   *   paint is in Table 6.2-19's layer stack as its own resistance.
   *   WHEN THE WALL IS HOTTER THAN THE AIR (the atmosphere cooling below structures it heated) nothing
   *   condenses and Uchida does not apply. The return path uses the table's 50:1 value, 2 Btu/hr-ft2-F,
   *   the nearly-dry end of the same data. DECLARED, [open].
   *
   * THE MODEL: each sink is a one-dimensional slab, layered as the table gives it, with an adiabatic
   *   back face (the outside of a 3.5 ft wall sees nothing for days). Backward-Euler conduction, so any
   *   step size is stable and the energy the atmosphere loses equals, to rounding, the energy the slabs
   *   gain — the implicit node equations sum to the surface flux. Condensation needs no term of its
   *   own: the heat is debited from the atmosphere ledger and the flash solve below finds the colder,
   *   lower-pressure state, condensing the vapour into the sump — the path the fan coolers take.
   *   Mesh: steel, stainless, paint and gap layers under 1 inch are one node (Biot under 0.25 at the
   *   table's top coefficient), thicker steel two; concrete and insulation are graded from 1 mm at the
   *   face, x1.5 per node, because a minute's heat reaches about 8 mm into concrete and an hour's 5 cm.
   *   AREA SCALES ON THE CONTAINMENT'S OWN FREE VOLUME (ct.V_m3 over the anchor's 1x10^6 ft3), the
   *   free volume's basis, so the surface per cubic foot is the anchor's on any volume a caller builds.
   *   The surface reads LAST STEP's atmosphere temperature — the house lag, as the fans do. */
  var BTU_HR_FT2_F = 5.678263e-3;   /* kW/m2-K */
  var BTU_HR_FT_F  = 1.730735e-3;   /* kW/m-K */
  var BTU_FT3_F    = 67.0661;       /* kJ/m3-K */
  var HS = {
    kind: '[sourced]',
    /* Table 6.2-20: k Btu/hr-ft-F, rho*cp Btu/ft3-F */
    mat: {
      concrete: [0.81, 31.5], steel: [28.0, 54.4], insulation: [0.0208, 1.11], ss: [8.8, 54.6],
      overcoat: [0.1, 20.0], primer: [1.0, 20.0],
      /* AIR's row prints 0.241, which is air's PER-POUND specific heat (Btu/lbm-F), not volumetric like the
       * rows above it. Converted at the source's own density, UFSAR ch6 §6.2.2.1.2.2 "125 F, density of
       * 0.0717 lb/ft3": 0.241 x 0.0717 = 0.0173 Btu/ft3-F. (Its capacity is negligible either way — a
       * 0.021-inch gap; the conductance is what matters.) */
      gap: [0.0174, 0.241 * 0.0717]
    },
    /* Table 6.2-19 (sinks 3-7 excluded, see above): [number, ft2, [[material, inches], ...]] */
    sinks: [
      [1,  36285, [['ss', 0.019], ['gap', 0.010], ['insulation', 1.250], ['gap', 0.010], ['steel', 0.375], ['gap', 0.021], ['concrete', 42.0]]],
      [2,  12370, [['overcoat', 0.008], ['primer', 0.002], ['steel', 0.375], ['gap', 0.021], ['concrete', 30.0]]],
      [8,   6132, [['overcoat', 0.005], ['concrete', 35.28]]],
      [9,   5609, [['ss', 0.250], ['gap', 0.021], ['concrete', 24.0]]],
      [10,  1143, [['ss', 0.250], ['gap', 0.021], ['concrete', 48.0]]],
      [11, 18846, [['overcoat', 0.005], ['concrete', 16.938]]],
      [12,  9672, [['overcoat', 0.005], ['concrete', 3.0]]],
      [13, 15570, [['overcoat', 0.005], ['concrete', 12.0]]],
      [14,  7225, [['overcoat', 0.004], ['primer', 0.002], ['steel', 0.750]]],
      [15,  3374, [['overcoat', 0.004], ['primer', 0.002], ['steel', 0.415]]],
      [16,  7678, [['overcoat', 0.004], ['primer', 0.002], ['steel', 0.260]]],
      [17,  5536, [['overcoat', 0.004], ['primer', 0.002], ['steel', 0.703]]],
      [18,   342, [['overcoat', 0.004], ['primer', 0.002], ['steel', 2.000]]],
      [19,   236, [['overcoat', 0.004], ['primer', 0.002], ['steel', 1.440]]],
      [20, 14000, [['overcoat', 0.004], ['primer', 0.002], ['steel', 0.062]]]
    ],
    /* SRP 6.2.1.5 BTP CSB 6-1 Table 3: [lb air / lb steam, Btu/hr-ft2-F] */
    uchida: [[0.1, 280], [0.5, 140], [0.8, 98], [1.3, 63], [1.8, 46], [2.3, 37], [3, 29], [4, 24],
             [5, 21], [7, 17], [10, 14], [14, 10], [18, 9], [20, 8], [50, 2]],
    uchida_mult: 1.0,          /* not the SRP's 1.2 — see above */
    reverse_btu: 2.0,          /* wall hotter than the air: the table's 50:1 value [open] */
    src: 'Ginna UFSAR ch6 Rev 29 (ML20339A065) Tables 6.2-19, 6.2-20; NUREG-0800 SRP 6.2.1.5 ' +
         'Draft Rev 3 (ML052070492) BTP CSB 6-1 Table 3 (Uchida)'
  };
  /* ONE PATCH POINT for the heat-sink gate's mutations (`run_pwr2_ctmt_hsink.js`). Inert. */
  /*__HS_PATCH__*/

  /* Uchida, kW/m2-K, at an air-to-steam mass ratio r */
  function uchidaKW(r) {
    var U = HS.uchida, h = U[U.length - 1][1];
    if (!(r > U[0][0])) h = U[0][1];
    else {
      for (var i = 1; i < U.length; i++) {
        if (r <= U[i][0]) {
          var f = Math.log(r / U[i - 1][0]) / Math.log(U[i][0] / U[i - 1][0]);
          h = Math.exp(Math.log(U[i - 1][1]) + f * Math.log(U[i][1] / U[i - 1][1]));
          break;
        }
      }
    }
    return h * HS.uchida_mult * BTU_HR_FT2_F;
  }

  /* The mesh, built once: per sink, its area at the ANCHOR's scale (m2), node capacities C (kJ/K
   * per m2) and the conductances G between node i and i+1 (kW/m2-K), surface node first. The
   * caller's area factor is ct.V_m3 / the anchor free volume — `hsAreaFactor`. */
  var _mesh = null;
  function hsAreaFactor(ct) { return ct.V_m3 / (CTMT.ginna_free_volume_ft3 / FT3_PER_M3); }
  function hsMesh() {
    if (_mesh) return _mesh;
    _mesh = HS.sinks.map(function (s) {
      var cells = [];   /* [thickness m, k kW/m-K, rhoCp kJ/m3-K] */
      s[2].forEach(function (ly) {
        var m = HS.mat[ly[0]], L = ly[1] * 0.0254, k = m[0] * BTU_HR_FT_F, rc = m[1] * BTU_FT3_F;
        var graded = ly[0] === 'concrete' || ly[0] === 'insulation';
        if (!graded && ly[1] < 1.0) { cells.push([L, k, rc]); return; }
        if (!graded) { cells.push([L / 2, k, rc]); cells.push([L / 2, k, rc]); return; }
        var d = 0.001, done = 0;
        while (done < L - 1e-9) {
          var w = Math.min(d, L - done);
          if (L - done - w < 0.5 * d) w = L - done;   /* no sliver at the back */
          cells.push([w, k, rc]); done += w; d *= 1.5;
        }
      });
      var C = cells.map(function (c) { return c[0] * c[2]; });
      var G = [];
      for (var i = 0; i < cells.length - 1; i++) {
        G.push(1 / (cells[i][0] / (2 * cells[i][1]) + cells[i + 1][0] / (2 * cells[i + 1][1])));
      }
      /* the face node's own half-thickness sits between the surface film and its centre */
      return { n: s[0], A: s[1] / 10.7639, C: C, G: G, Rface: cells[0][0] / (2 * cells[0][1]) };
    });
    return _mesh;
  }
  function createHeatSinks(T) {
    return { T: hsMesh().map(function (m) { return m.C.map(function () { return T; }); }),
             energy_kJ: 0 };
  }

  /* One backward-Euler step of every slab against an atmosphere at T_atm with condensing film
   * coefficient h_cond (kW/m2-K), areas multiplied by fA. Returns the kW the atmosphere gave the
   * structures (negative when the structures give heat back). Updates hs.T in place. */
  function stepHeatSinks(hs, dt, T_atm, h_cond, fA) {
    var mesh = hsMesh(), q = 0, hRev = HS.reverse_btu * BTU_HR_FT2_F;
    for (var s = 0; s < mesh.length; s++) {
      var m = mesh[s], T = hs.T[s], n = T.length;
      var h = T_atm >= T[0] ? h_cond : hRev;
      var Hs = 1 / (1 / h + m.Rface);            /* film + the face node's half-thickness */
      /* tridiagonal: a_i T_{i-1} + b_i T_i + c_i T_{i+1} = d_i (Thomas algorithm) */
      var a = new Array(n), b = new Array(n), c = new Array(n), d = new Array(n), i;
      for (i = 0; i < n; i++) {
        var Cdt = m.C[i] / dt, gl = i > 0 ? m.G[i - 1] : 0, gr = i < n - 1 ? m.G[i] : 0;
        a[i] = -gl; c[i] = -gr; b[i] = Cdt + gl + gr; d[i] = Cdt * T[i];
      }
      b[0] += Hs; d[0] += Hs * T_atm;
      for (i = 1; i < n; i++) { var w = a[i] / b[i - 1]; b[i] -= w * c[i - 1]; d[i] -= w * d[i - 1]; }
      T[n - 1] = d[n - 1] / b[n - 1];
      for (i = n - 2; i >= 0; i--) T[i] = (d[i] - c[i] * T[i + 1]) / b[i];
      q += Hs * (T_atm - T[0]) * m.A * fA;
    }
    hs.energy_kJ += q * dt;
    return q;
  }
  /* What the slabs hold above a reference temperature, kJ — the conservation check's other side. */
  function heatSinkContent(hs, Tref, fA) {
    var mesh = hsMesh(), E = 0;
    for (var s = 0; s < mesh.length; s++) {
      for (var i = 0; i < mesh[s].C.length; i++) E += mesh[s].C[i] * mesh[s].A * fA * (hs.T[s][i] - Tref);
    }
    return E;
  }
  function hsSurfaceC(hs) {
    var mesh = hsMesh(), x = 0, A = 0;
    for (var s = 0; s < mesh.length; s++) { x += hs.T[s][0] * mesh[s].A; A += mesh[s].A; }
    return x / A;
  }
  function heatSinkArea(fA) {
    return hsMesh().reduce(function (x, m) { return x + m.A; }, 0) * fA;
  }

  function createContainment(opts) {
    opts = opts || {};
    var V = opts.free_volume_m3 === undefined ? freeVolumeM3() : opts.free_volume_m3;
    var T = opts.temp_c === undefined ? f2c(CTMT.initial_temp_f) : opts.temp_c;
    var P = opts.pressure_mpa === undefined ? psigToMpa(CTMT.initial_psig) : opts.pressure_mpa;
    /* AIR MASS IS DERIVED FROM THE SOURCED INITIAL CONDITION, not chosen. The atmosphere starts at
     * 125 degF and 0 psig (normal operation, CTMT.initial_psig), and the air that produces that in this volume is m = PV/RT. Steam
     * partial pressure at 125 degF is small but not zero, and it is subtracted rather than ignored
     * so the air mass is the air's. */
    var Pv0 = W.P_sat(T);
    var Pa0 = Math.max(0, P - Pv0);
    var m_air = Pa0 * 1000 * V / (R_AIR * (T + 273.15));
    return {
      V_m3: V,
      T_c: T,
      m_air: m_air,
      m_water: Pv0 * 1000 * V / (0.4615 * (T + 273.15)),   /* steam, R_v = 0.4615 kJ/kgK */
      /* ⚠ SEEDED WITH INTERNAL ENERGY, NOT ENTHALPY. The residual below works in u, and seeding
       * this with h_g overstated it by the flow-work term R_v*T -- about 150 kJ/kg, 6 % -- which
       * was enough to push the INITIAL condition past the solver bound and report 392 degF for a
       * containment the source says starts at 125. Incoming break flow IS added as enthalpy,
       * which is correct: what a stream carries in is h. Only the seed is a state.
       * ⚠ THE LEDGER IS THE WHOLE ATMOSPHERE'S, WATER AND AIR (#544). The 4,697 kg of air is
       * 3,372 kJ/K -- larger than the steam's own capacity for most of an event -- and a
       * residual that hands the solved T to the air without debiting it walks straight to the
       * solver bound: measured, a stuck-open PORV read 392.0 degF (the 200 degC clamp itself)
       * at 154.6 s and then FELL 229.8 degF as the sump formed, a first-law violation on a
       * sealed volume still gaining mass. Air energy is m_air*cv*T on the same absolute-Kelvin
       * reference here and in the residual -- the air mass never changes, so the reference
       * cancels and the seed still solves the sourced 125 degF exactly. */
      U_total_kJ: (Pv0 * 1000 * V / (0.4615 * (T + 273.15))) *
                  (W.h_g(Pv0) - 0.4615 * (T + 273.15)) +
                  m_air * CV_AIR * (T + 273.15),
      energy_in_kJ: opts.energy_in_kJ === undefined ? 0 : opts.energy_in_kJ,
      mass_in_kg: opts.mass_in_kg === undefined ? 0 : opts.mass_in_kg,
      /* the relief tank rides INSIDE containment's state, so it saves, loads and rewinds with it */
      prt: createPrt({ ctmt_mpa: P }),
      /* #799: the structural heat sinks start at the atmosphere's own temperature — an intact
       * building is in equilibrium with its walls, so the term is exactly zero until something heats
       * the air. Rides the save and rewind inside `ctm` like the relief tank. */
      hs: createHeatSinks(T)
    };
  }

  /* An old save's containment carries the water-only ledger under its old name (#544 renamed
   * it when the air's energy entered the residual). Reconstruct the total at the SAVED
   * temperature -- residual continuity is exact, so a migrated plant re-solves the T it was
   * saved at rather than stepping. Absent-tolerant, the #553-555/§95 pattern. */
  function migrateState(ct) {
    if (ct && ct.U_total_kJ === undefined && ct.U_water_kJ !== undefined) {
      ct.U_total_kJ = ct.U_water_kJ + ct.m_air * CV_AIR * (ct.T_c + 273.15);
      delete ct.U_water_kJ;
    }
    /* owner request 2026-12-12: a save from before the relief tank existed carries no `prt`. It
     * lands on a NORMAL tank (three-quarters full, 120 degF, 3 psig, disc intact) — the state every
     * pre-tank plant implicitly had, since the discharge went nowhere that could fill one. */
    if (ct && !ct.prt) ct.prt = createPrt({});
    /* #799: a save from before the structural heat sinks carries no `hs`. They are seeded at the
     * SAVED atmosphere temperature, so a plant loaded mid-event resumes the pressure it was saved at
     * (walls in equilibrium, zero flux) and the sinks start working from there — not at 125 degF,
     * which would hand a hot building a cold wall it never had and drop the pressure on load. */
    if (ct && !ct.hs) ct.hs = createHeatSinks(ct.T_c);
    return ct;
  }

  /* ---- THE PRESSURIZER RELIEF TANK, PRT (owner request 2026-12-12: "Add the pressure indication
   * inside the tank on the diagram.") ----------------------------------------------------------
   *
   * Until this block the PORV and code-safety discharge went STRAIGHT into the containment
   * atmosphere — "the tank itself is unmodelled, declared" (pwr2_engine.js). A real tank sits in
   * between: it condenses the steam under water, its cover gas compresses, and when its rupture
   * disc blows it opens to the building. The pressure on that tank was the TMI-2 crew's other
   * tell. Rogovin NUREG/CR-1250 Vol 2 Pt 2 p. 318: "sufficient evidence of the failure of the
   * PORV to reclose was now available: the rapid rise in RCDT pressure and temperature, the fact
   * that the rupture disk had blown".
   *
   * SOURCED — USNRC HRTD Westinghouse Technology Systems Manual §3.2 (ML11223A213), the generic
   * 4-loop plant; the anchor plant's own chapter 5 is NOT in the corpus (find_source, 2026-12-12):
   *   "The tank is maintained approximately three quarters full of water with a nitrogen cover gas."
   *   "Steam is discharged through a sparger at the bottom of the tank below the water level."
   *   "with an initial water temperature of 120°F and increasing to a final temperature of 200°F"
   *   "The nitrogen gas overpressure inside this tank is selected to limit the maximum pressure
   *    following a design discharge to 50 psig."
   *   "The design pressure of the PRT (and the rupture discs setting) is twice the calculated
   *    pressure produced by the design relief volume" — Table 3.2-6: Volume 1,800 ft3, design
   *    pressure 100 psig, rupture disc release pressure 100 psig, relieving capacity 1.6x10^6 lb/hr.
   *   "The rupture discs have a relief capacity equal to the combined capacity of all three
   *    pressurizer safety valves" — Table 3.2-4: 3 valves, 420,000 lb/hr each.
   * DERIVED:
   *   VOLUME = the pressurizer's. The tank is sized on the pressurizer ("110 percent of the volume
   *   above the zero power pressurizer water level set point"), and WTSM's two volumes are equal:
   *   "The volume of the pressurizer (1800 ft3)" and Table 3.2-6 "Volume 1,800 ft3". So this plant's
   *   tank is its own 4.176 m3 (147.5 ft3) pressurizer volume, the same ratio.
   *   NORMAL PRESSURE 3 psig — Table 3.2-4 "Normal backpressure 3 psig" on the code safeties, whose
   *   discharge line equalizes with the tank through the vacuum-breaker hole ("will allow the PRT
   *   and the discharge line pressure to equalize"). Gauge on the CONTAINMENT atmosphere, the way
   *   TMI-2's transmitter read: "The pressure instrument on the tank actually measures the
   *   difference in pressure between the tank and the reactor building" (Rogovin, p. 318).
   *   DISC CAPACITY = this plant's code-safety rating x 1.6e6 / (3 x 420,000), the WTSM ratio.
   * [open]: the vent law after the disc goes (dp = 100 psi x (flow / disc capacity)^2 — the disc
   *   rating read as "this much flow at the release pressure", solved with the step's own flow),
   *   the 98 % overflow fraction.
   * UNVERIFIED: the disc's REVERSE strength. When a break pressurizes the building the sealed tank
   *   sits below it (measured, large LOCA: 41 psi outside-over-inside) and this model holds it; no
   *   source gives the disc's reverse rating or a vacuum breaker's setting.
   * ⚠ DECLARED SIMPLIFICATIONS, each one stated where it understates:
   *   - PERFECT QUENCH: every kg arriving mixes into the water (sparger). The vapour in the gas
   *     space is carried only as its partial pressure, P_sat(T_water), never as mass.
   *   - THE TANK KEEPS ITS HEAT UNTIL THE AUTOMATIC SPRAY STARTS (#953; automatic 2026-12-18, at
   *     200 degF, off at 120 degF). With the spray off there is no cooling of any kind: no vent to
   *     waste gas, no loss to the building through the shell, so after a lift the pressure HOLDS
   *     below 200 degF. With it on, the spray-and-drain
   *     below is the ONLY heat path; the waste-gas vent and the nitrogen makeup are still unbuilt,
   *     and the operator's drain to restore LEVEL (as against the drain that carries the spray
   *     away) is unbuilt — a tank the relief keeps filling still fills.
   *   - HYDROGEN still passes straight to containment (h2Account) — a real tank would hold it in
   *     its cover gas until the disc went.
   *   - The cover gas that leaves when the disc blows (about 1.5 kg) is not added to the
   *     containment air.
   */
  /* ---- PRT SPRAY AND DRAIN (#953). SOURCED — WTSM §3.2.3.3 (ML11223A213), verbatim:
   *   "If the temperature inside the PRT rises above 114°F during plant operation, the tank is cooled
   *    by spraying in cool primary makeup water and draining the warm mixture to the reactor coolant
   *    drain tank."
   *   "The spray rate inside the PRT is designed to cool the tank from 200°F to 120°F in approximately
   *    one hour following the design discharge of pressurizer steam."
   *   "This tank is not designed to accept a continuous discharge from the pressurizer."
   * Ginna TS Bases (ML20339A221) names the indication the crew watches: safety-valve flow "is
   * indicated by ... increase in the pressurizer relief tank temperature or level".
   * THE MODEL: spray water at spray_water_f enters and mixes perfectly (the sparger quench's own
   * assumption); the same mass, plus whatever the relief brought this step (up to one more spray
   * rate), leaves to the drain tank at the mixed enthalpy, so the level holds and the cooling is the
   * well-mixed exponential T -> T_spray with time constant M / mdot.
   * SPRAY RATE, DERIVED (prtSprayKgs): the design case is the tank AFTER the design discharge —
   *   M0 = 0.75 x V x rho(120 degF) (createPrt), heated 120 -> 200 degF by pressurizer steam at h_g of
   *   the code-safety set pressure: m_steam = M0 (h(200) - h(120)) / (h_g - h(200)), M = M0 + m_steam.
   *   For the well-mixed exponential, (T - Ts) = (T0 - Ts) exp(-mdot t / M), so 200 -> 120 degF in
   *   3600 s needs mdot = (M / 3600) ln((200 - Ts) / (120 - Ts)). With this plant's 4.176 m3 tank:
   *   M0 = 3,096 kg, m_steam ~ 262 kg, M ~ 3,358 kg; Ts = 80 degF gives ln(120/40) = ln 3 = 1.0986,
   *   mdot = 3358 x 1.0986 / 3600 = 1.02 kg/s (16.3 gpm). The function recomputes it from the
   *   live water tables; the comment's figures are the check, not the authority.
   * DECLARED: spray_water_f 80 degF (26.7 degC) — NO SOURCE in the corpus for the primary makeup
   *   water temperature (find_source 2026-12-17: "makeup water storage|RMWST", "makeup.{0,40}°F" —
   *   zero hits). WTSM says only "cool"; 80 degF is a storage tank indoors. The 1 h design time holds
   *   for any Ts by construction (the rate is solved for it); Ts moves where a CONTINUOUS discharge
   *   settles, T_eq = Ts + Q / (mdot cp).
   * DECLARED: AC-gated on the vital buses (the makeup water pump is a motor load; the caller passes
   *   delivery, the selector stays — the #200/#329 rule). A blackout stops the spray.
   * DECLARED: THE DISC DOES NOT STOP THE SPRAY. The spray header and the bottom drain do not pass
   *   through the disc; after a rupture the spray still cools the water, which stops the flashing
   *   (the vent law below sees a lower h_w) — that is all the physics gives it. It cannot reseat the
   *   disc or bring the cover gas back. */
  var PRT_SPRAY = {
    kind: '[derived from sourced design time]',
    spray_water_f: 80,                  /* DECLARED, UNVERIFIED — see above */
    design_from_f: 200,                 /* [sourced] WTSM §3.2.3.3 */
    design_to_f: 120,                   /* [sourced] */
    design_time_s: 3600,                /* [sourced] "approximately one hour" */
    design_steam_mpa: 17.24,            /* the code-safety set pressure, 2485 psig — h_g of the design discharge */
    hi_temp_f: 114,                     /* [sourced operating threshold] WTSM's spray trigger — NOT the controller's, see below */
    /* AUTOMATIC SPRAY BAND (2026-12-18, owner: "Could we make it automatic?"). ON at 200 degF, the
     * PRT HI TEMP line; OFF at 120 degF, the tank's own starting temperature. The two numbers are
     * WTSM's sourced design cooldown span ("cool the tank from 200°F to 120°F"), used as a band.
     * DECLARED DEPARTURE (DESIGN_COMPANION §8.58): (1) no source in the corpus says whether a
     * Westinghouse PRT spray is manual or automatic (find_source 2026-12-18; WTSM is passive voice,
     * Ginna UFSAR Table 6.2 lists the makeup-to-PRT line 121a, valve 508, as remote-operated, fails
     * closed — remote, not necessarily automatic); (2) WTSM's operating trigger is 114 degF, but this
     * tank boots at WTSM's 120 degF design-initial temperature, so a 114 degF trigger would spray from
     * every start. The band understates the real crew's care: the tank runs hotter (up to 200 degF)
     * before anything cools it.
     * ISOLATED ON SI (sourced; the latch is in pwr2_engine before the stepPrt call): Ginna UFSAR §6.2.4.3 "A
     * containment isolation signal is generated by any automatic safety injection signal", Table 6.2 line 121a (valve
     * 508 "Fails closed" is its loss-of-air position); TECo Davis-Besse 1977-09-24 (ML19322C362): "the quench tank
     * cooling being isolated by the SFAS actuation, the quench tank pressure increased and the rupture disc ruptured." */
    auto_on_f: 200,                     /* [sourced design span, used as a setpoint] = PRT HI TEMP */
    auto_off_f: 120,                    /* [sourced design span, used as a setpoint] = PRT.initial_temp_f */
    src: 'WTSM §3.2.3.3 (ML11223A213); Ginna TS Bases (ML20339A221)'
  };
  var _sprayKgs = null;
  function prtSprayKgs() {
    if (_sprayKgs !== null) return _sprayKgs;
    var V = prtVolume(), T0 = f2c(PRT.initial_temp_f);
    var Tf = f2c(PRT_SPRAY.design_from_f), Tt = f2c(PRT_SPRAY.design_to_f), Ts = f2c(PRT_SPRAY.spray_water_f);
    var M0 = PRT.water_frac * V * W.rho_l_sat(T0);
    var mSteam = M0 * (W.h_l_sat(Tf) - W.h_l_sat(T0)) / (W.h_g(PRT_SPRAY.design_steam_mpa) - W.h_l_sat(Tf));
    var M = M0 + mSteam;
    _sprayKgs = M / PRT_SPRAY.design_time_s *
      Math.log((W.h_l_sat(Tf) - W.h_l_sat(Ts)) / (W.h_l_sat(Tt) - W.h_l_sat(Ts)));
    return _sprayKgs;
  }

  var PRT = {
    kind: '[derived from sourced anchors]',
    volume_ratio_to_pzr: 1800 / 1800,   /* WTSM §3.2.3.1 and Table 3.2-6 */
    pzr_volume_m3: 4.176,               /* fallback only: pressurizer GEOM.V_pzr_m3 when loaded */
    water_frac: 0.75,                   /* [sourced] "approximately three quarters full" */
    initial_temp_f: 120,                /* [sourced] the design discharge's initial water temp */
    normal_psig: 3,                     /* [derived] Table 3.2-4 normal backpressure */
    disc_psig: 100,                     /* [sourced] Table 3.2-6 rupture disc release pressure */
    disc_capacity_frac: 1.6e6 / (3 * 420000),   /* [sourced ratio] disc vs the code safeties */
    overflow_frac: 0.98,                /* [open] liquid past this fraction of V spills out */
    src: 'WTSM §3.2 (ML11223A213) Tables 3.2-4 and 3.2-6; Rogovin NUREG/CR-1250 Vol 2 Pt 2'
  };
  var R_N2 = 0.2968;                    /* kJ/kgK */

  function prtVolume() {
    var PZ = root.RD && root.RD.pwr2 && root.RD.pwr2.pressurizer;
    var v = PZ && PZ.GEOM && PZ.GEOM.V_pzr_m3 > 0 ? PZ.GEOM.V_pzr_m3 : PRT.pzr_volume_m3;
    return v * PRT.volume_ratio_to_pzr;
  }
  function prtDiscKgs() {
    var PZ = root.RD && root.RD.pwr2 && root.RD.pwr2.pressurizer;
    var sv = PZ && PZ.RELIEF && PZ.RELIEF.safety_kgs > 0 ? PZ.RELIEF.safety_kgs : 14.33;
    return sv * PRT.disc_capacity_frac;
  }
  /* liquid temperature from enthalpy — Newton on the saturated-liquid curve (the tank's water is
   * at a few bar, where h_l(T,P) and h_l_sat(T) differ by well under 1 kJ/kg) */
  function liquidT(h, T0) {
    var T = T0 > 0 && T0 < 350 ? T0 : 50;
    for (var i = 0; i < 4; i++) T += (h - W.h_l_sat(T)) / W.cp_l(T);
    return Math.max(0.5, Math.min(350, T));
  }
  function prtGasPressure(p, T) {
    var Vg = Math.max(1e-3 * p.V_m3, p.V_m3 - p.m_w / W.rho_l_sat(T));
    return p.m_n2 * R_N2 * (T + 273.15) / Vg / 1000 + PSAT(T);
  }

  function createPrt(opts) {
    opts = opts || {};
    var V = prtVolume();
    var T = f2c(PRT.initial_temp_f);
    var Pct = opts.ctmt_mpa === undefined ? psigToMpa(CTMT.initial_psig) : opts.ctmt_mpa;
    var P0 = Pct + PRT.normal_psig / PSI_PER_MPA;
    var m_w = PRT.water_frac * V * W.rho_l_sat(T);
    var Vg = V - m_w / W.rho_l_sat(T);
    /* COVER-GAS MASS IS DERIVED, the containment air's pattern: the nitrogen that gives 3 psig at
     * 120 degF in the gas space, the water's own vapour pressure subtracted */
    var m_n2 = Math.max(0, P0 - PSAT(T)) * 1000 * Vg / (R_N2 * (T + 273.15));
    return { V_m3: V, m_w: m_w, h_w: W.h_l_sat(T), T_c: T, m_n2: m_n2, P_mpa: P0,
             ruptured: false,
             mass_in_kg: 0, energy_in_kJ: 0, vent_kg: 0, vent_kJ: 0 };
  }

  /* stepPrt(p, dt, drivers) — drivers.mdot_kgs / h_kJkg: the PORV + code-safety discharge;
   * drivers.ctmt_mpa: the building pressure the tank sits in (ABSOLUTE; last step's, the house lag).
   * Returns the tank's pressure (absolute and gauge-on-containment), temperature, the latch, and
   * the stream it VENTS to containment — zero until the disc goes. */
  function stepPrt(p, dt, drivers) {
    drivers = drivers || {};
    var Pct = drivers.ctmt_mpa > 0 ? drivers.ctmt_mpa : psigToMpa(CTMT.initial_psig);
    /* A HELD OR REFUSED STEP (dt 0, critic L1): nothing arrives, nothing leaves, the state stands. */
    if (!(dt > 0)) {
      return { pressure_mpa: p.P_mpa, gauge_mpa: p.P_mpa - Pct, temp_c: p.T_c, ruptured: p.ruptured,
               burst: false, vent_kgs: 0, vent_h: 0, m_water_kg: p.m_w,
               level_frac: p.m_w / W.rho_l_sat(p.T_c) / p.V_m3, spray_kgs: 0 };
    }
    var mdot = drivers.mdot_kgs > 0 ? drivers.mdot_kgs : 0;
    var dm = mdot * dt;
    if (dm > 0) {
      if (drivers.h_kJkg === undefined) throw new Error('pwr2_containment.stepPrt: h_kJkg is REQUIRED when mass arrives');
      p.h_w = (p.m_w * p.h_w + dm * drivers.h_kJkg) / (p.m_w + dm);
      p.m_w += dm;
      p.mass_in_kg += dm; p.energy_in_kJ += dm * drivers.h_kJkg;
    }
    /* PRT SPRAY AND DRAIN (#953, PRT_SPRAY above): cool water in, the same mass out at the mixed
     * enthalpy — the level holds, the heat leaves. OFF touches nothing (not even the audit fields,
     * so a tank that was never sprayed is the pre-#953 object bit for bit). */
    var sprayM = 0;
    if (drivers.spray_on === true) {
      sprayM = prtSprayKgs() * dt;
      var hS = W.h_l_sat(f2c(PRT_SPRAY.spray_water_f));
      p.h_w = (p.m_w * p.h_w + sprayM * hS) / (p.m_w + sprayM);
      /* THE DRAIN HOLDS THE LEVEL: it carries the spray away AND this step's relief arrivals, the
       * latter up to one more spray-rate's worth (drain capacity 2 x spray, DECLARED). Measured
       * 2026-12-17 with a spray-only drain on the heaters-on LTOP ride: the water held at 141 degF
       * but the relief water filled the tank and the cover gas climbed 3.0 -> 22.8 psig in 2.5 h
       * toward the disc anyway. A discharge bigger than the drain (a stuck-open PORV) still fills
       * the tank — WTSM: "not designed to accept a continuous discharge". */
      var drainM = sprayM + Math.min(dm, sprayM);
      p.m_w += sprayM - drainM;
      p.spray_kg = (p.spray_kg || 0) + sprayM; p.spray_kJ = (p.spray_kJ || 0) + sprayM * hS;
      p.drain_kg = (p.drain_kg || 0) + drainM; p.drain_kJ = (p.drain_kJ || 0) + drainM * p.h_w;
    }
    p.T_c = liquidT(p.h_w, p.T_c);
    var ventM = 0, ventE = 0, burst = false;
    var discDp = PRT.disc_psig / PSI_PER_MPA;
    if (!p.ruptured) {
      p.P_mpa = prtGasPressure(p, p.T_c);
      /* THE DISC: one-way and PERSISTENT — nothing in the engine re-seats it (a burst disc is
       * replaced in an outage). It rides the save inside `ctm`. */
      if (p.P_mpa - Pct >= discDp) { p.ruptured = true; burst = true; p.m_n2 = 0; }
    }
    if (p.ruptured) {
      /* OPEN TO THE BUILDING (critic round 1, M1). What can leave this step is the water above
       * saturation at the tank's pressure (it flashes, at h_g) plus the water that no longer fits
       * (it spills, TMI-2: "overflows the tank onto the reactor containment building floor",
       * Rogovin Vol 1 p. 17). Two rules make it physical:
       *   - THE FLOW IS LIMITED BY THE PRESSURE IT TAKES, dp = 100 psi x (flow / rating)^2: a tank
       *     that bursts hot flashes at the flow its own pressure supports, not all at once. (The
       *     first draft flashed 201 kg in one 0.1 s step — 2,010 kg/s through an 18 kg/s disc.)
       *   - THE PRESSURE IS SOLVED WITH THIS STEP'S FLOW, not a lagged one: the tank pressure is
       *     building + disc_dp x (vent / capacity)^2, and the vent is what saturation AT THAT
       *     pressure releases. Vent falls as pressure rises, so the residual is monotone and one
       *     bisection finds the single root. (A 2 s filter on the vent chattered 0 -> 23 -> 0 -> 35
       *     kg/s and held the gauge at 100 psig while nothing vented — the #348 trap.) */
      var cap = prtDiscKgs(), Vmax = PRT.overflow_frac * p.V_m3;
      /* the spill is decided on the water AS IT STANDS (this step's arrivals in), so it does not
       * depend on the pressure being solved: a spill computed after the flash grew with the
       * pressure (less flash, hotter, lighter water) and gave the residual two roots — measured,
       * a 414 s limit cycle, 4.78 -> 7.04 kg/s. With it fixed the flash alone carries the
       * pressure, it only shrinks as the pressure rises, and the root is single. */
      var over = Math.max(0, p.m_w - Vmax * W.rho_l_sat(p.T_c));
      var mPool = p.m_w - over;
      var avail = function (m) {   /* kg that leave at a vent of m kg/s, and the pressure it holds */
        var Pq = Pct + discDp * (m / cap) * (m / cap);
        var hfq = W.h_f(Pq), hgq = W.h_g(Pq);
        var bq = p.h_w > hfq ? mPool * (p.h_w - hfq) / (hgq - hfq) : 0;
        return { P: Pq, boil: bq, hg: hgq };
      };
      /* WATER PASSES THE OPENING ~sqrt(rho_f / rho_g) TIMES DENSER than the steam the 1.6e6 lb/hr is
       * rated in (same dp, orifice law), so a kg of spill counts 1/LIQ of a kg of steam toward the
       * disc's dp and its capacity. [derived]: measured, counting it 1:1 drove a spill -> pressure ->
       * less flash -> hotter, lighter water -> more spill cycle. */
      var Pr = Pct + discDp, LIQ = Math.sqrt(W.rho_l_sat(W.T_sat(Pr)) / W.rho_v_sat(Pr));
      /* THE RATING IS A FLOW AT 100 psi, NOT A LIMIT (critic round 2, N1): more flow passes at a higher
       * dp, so there is no cap. Capping it pinned the tank at 100 psig under 25 kg/s while the water
       * climbed to the 350 degC clamp (MEASURED) — reachable, PORV 8.90 + safeties 14.33 kg/s. The
       * bracket's top is everything that could leave at the building's pressure; the residual there
       * is >= 0 because the flash only shrinks as the pressure rises. */
      var lim = Infinity;
      var resid = function (m) { return m - Math.min(lim, (avail(m).boil + over / LIQ) / dt); };
      var a0 = avail(0), lo = 0, hi = Math.min(lim, (a0.boil + over / LIQ) / dt), mSol = 0;
      if (resid(0) < 0) {
        for (var it = 0; it < 50; it++) { var mid = 0.5 * (lo + hi); if (resid(mid) < 0) lo = mid; else hi = mid; }
        mSol = 0.5 * (lo + hi);
      }
      var aS = avail(mSol);
      var eq = mSol * dt;                                  /* steam-equivalent kg the disc passes */
      var to = Math.min(over, eq * LIQ), tb = Math.min(aS.boil, Math.max(0, eq - to / LIQ));
      if (to > 0) { p.m_w -= to; ventM += to; ventE += to * p.h_w; }   /* spill at the water's h */
      if (tb > 0) {           /* flash: steam at h_g leaves, the water keeps whatever superheat is left */
        p.h_w = (p.m_w * p.h_w - tb * aS.hg) / (p.m_w - tb);
        p.m_w -= tb; ventM += tb; ventE += tb * aS.hg;
      }
      p.T_c = liquidT(p.h_w, p.T_c);
      p.P_mpa = aS.P;
    }
    p.vent_kg += ventM; p.vent_kJ += ventE;
    return {
      pressure_mpa: p.P_mpa,
      gauge_mpa: p.P_mpa - Pct,
      temp_c: p.T_c,
      ruptured: p.ruptured,
      burst: burst,
      vent_kgs: dt > 0 ? ventM / dt : 0,
      vent_h: ventM > 0 ? ventE / ventM : 0,
      m_water_kg: p.m_w,
      level_frac: p.m_w / W.rho_l_sat(p.T_c) / p.V_m3,
      spray_kgs: sprayM / dt
    };
  }

  /* stepContainment(ct, dt, drivers) -> pressure and temperature.
   *
   *   drivers.mdot_kgs      mass arriving from the break
   *   drivers.h_kJkg        the enthalpy it carries
   *   drivers.spray_active  containment spray is DELIVERING (#784) — the caller owns the
   *                         actuation, the response delay and the AC gate; this layer owns
   *                         only how much water that is and what it does to the atmosphere
   *   drivers.fan_active    the fan coolers are DELIVERING in the safety realign (#784)
   *   drivers.fan_normal    the fan coolers are running in NORMAL operation (#894) — the caller
   *                         owns the AC gate; either signal runs the same one count
   */
  function stepContainment(ct, dt, drivers) {
    drivers = drivers || {};
    var mdot = drivers.mdot_kgs || 0;
    if (mdot > 0 && drivers.h_kJkg === undefined) {
      throw new Error('pwr2_containment: drivers.h_kJkg is REQUIRED when mass arrives — the ' +
                      'energy a discharge carries is the whole of what pressurises containment, ' +
                      'and this layer will not assume an enthalpy for it.');
    }
    var dm = mdot * dt;
    if (dm > 0) {
      ct.mass_in_kg += dm;
      ct.energy_in_kJ += dm * drivers.h_kJkg;
      ct.m_water += dm;
      ct.U_total_kJ += dm * drivers.h_kJkg;
    }

    /* ---- ACTIVE HEAT REMOVAL (#784) ---------------------------------------------------------
     *
     * ⚠ SPRAY IS A MASS STREAM, NOT A SINK TERM, and that is the whole point. The retired engine
     * models spray as an extra 1/tau on a normalized steam inventory because its containment is
     * a one-state gain model with nowhere to put water. This one carries a real mass and energy
     * ledger closed by a flash equilibrium, so cold RWST water can be handed to it exactly the
     * way break discharge is — as kg/s at an enthalpy — and the existing solve does the physics:
     * the ledger's energy per unit mass falls, the solved temperature falls, the saturation
     * pressure falls with it, vapour condenses into the sump and BOTH partial pressures drop.
     * Nothing about the knockdown is fitted; it is the sourced flow at the sourced temperature
     * through the closure this file already had.
     *
     * DECLARED SIMPLIFICATION: the drops are assumed to reach thermal equilibrium with the
     * atmosphere, i.e. a spray efficiency of 1.0. Real drops fall a finite distance and leave a
     * little short of it, so this is OPTIMISTIC. (Until #799 this sentence set it against the
     * then-absent structural heat sink; the sinks are now modelled, on the Uchida coefficient,
     * which UNDERSTATES what the walls take in blowdown — the opposite direction again.)
     *
     * ⚠ THE FANS READ LAST STEP'S TEMPERATURE. One-step lag, the house convention, and here it
     * is also what keeps the explicit removal from fighting the implicit solve below: the
     * removal is booked into the ledger and the solver then finds the temperature that ledger
     * implies, rather than two terms chasing each other inside one step. */
    var spray_kgs = 0, fan_kW = 0;
    if (drivers.spray_active) {
      spray_kgs = sprayFlowKgs();
      var dms = spray_kgs * dt;
      ct.m_water += dms;
      ct.U_total_kJ += dms * sprayEnthalpy();
      ct.spray_mass_kg = (ct.spray_mass_kg || 0) + dms;
    }
    /* #894: ONE shared count — the realign and the normal operation are the same fans, so either
     * signal runs `crfc_units_normal` (four) and both together never add a second set. */
    var fanUnits = (drivers.fan_active || drivers.fan_normal) ? CS.crfc_units_normal : 0;
    if (fanUnits > 0) {
      fan_kW = fanRemovalKW(ct.T_c, fanUnits);
      ct.U_total_kJ -= fan_kW * dt;
      ct.fan_energy_kJ = (ct.fan_energy_kJ || 0) + fan_kW * dt;
    }

    /* #799: THE STRUCTURAL HEAT SINKS, on last step's atmosphere (the fans' lag). The coefficient
     * is Uchida's at the air-to-steam mass ratio the atmosphere holds now; the vapour mass is the
     * last solve's, recomputed from the state (saturation-capped, as the solve caps it). */
    var hs_kW = 0, hs_h = 0, hs_ratio = Infinity;
    if (ct.hs && dt > 0) {
      var TKh = ct.T_c + 273.15;
      var mvh = Math.min(ct.m_water, PSAT(ct.T_c) * 1000 * ct.V_m3 / (0.4615 * TKh));
      hs_ratio = mvh > 0 ? ct.m_air / mvh : Infinity;
      hs_h = uchidaKW(hs_ratio);
      hs_kW = stepHeatSinks(ct.hs, dt, ct.T_c, hs_h, hsAreaFactor(ct));
      ct.U_total_kJ -= hs_kW * dt;
    }

    /* ⚠ THE ATMOSPHERE IS SOLVED AS A FLASH EQUILIBRIUM, and the first version was not.
     *
     * That version heated a lumped capacity with the full incoming enthalpy and computed the
     * vapour split afterwards, from a temperature the split had not been allowed to influence.
     * Nothing ever condensed -- MEASURED, the sump stayed at 0 kg for the whole event -- so all
     * the latent heat went into sensible temperature and containment read **530 degF at 60 s**
     * against a real peak near 270. It was not a declared simplification; it was a missing
     * closure.
     *
     * The correct statement is that the incoming water FLASHES: it splits between vapour and sump
     * at whatever temperature makes the energy balance, and the vapour it can hold is capped by
     * saturation. So T is found by a bisection on the energy residual, using Layer 0's own
     * saturation properties -- the same shape of closure Layer 2 runs for the primary. */
    var m_vapour = 0, m_sump = 0, P_v = 0;
    (function solveT() {
      function residual(T) {
        var TK = T + 273.15;
        var Ps = PSAT(T);
        var mv_max = Ps * 1000 * ct.V_m3 / (0.4615 * TK);
        var mv = Math.min(ct.m_water, mv_max);
        var ml = ct.m_water - mv;
        /* internal energy: liquid at h_f, vapour at h_g less the flow work it no longer does,
         * and the AIR at m*cv*T on the same absolute reference the seed used (#544) — the
         * 3,372 kJ/K the first build handed the solved temperature without debiting */
        var U = mv * (W.h_g(Ps) - Ps * 1000 / (Ps * 1000 / (0.4615 * TK)))
              + ml * W.h_f(Ps)
              + ct.m_air * CV_AIR * TK;
        return U - ct.U_total_kJ;
      }
      /* ⚠ THE SEARCH IS BOUNDED AT 200 degC BECAUSE THE RESIDUAL IS NOT MONOTONE ABOVE IT.
       * h_g peaks near 235 degC and FALLS toward the critical point, so the energy residual rises
       * and then falls, and a bisection over the full range latches onto the wrong branch.
       * MEASURED with hi = 370: the INITIAL condition solved to 370 degC / 698 degF instead of the
       * sourced 125 degF -- the solver ran to its own upper bound on a state with almost no water
       * in it. 200 degC was above any pressure this containment reached before spray and the fan
       * coolers were built; the whole-generator inside steam line break did reach it (392.0 degF,
       * 2026-12-14) until the structural heat sinks (#799) brought that peak to 317.7 degF. Reaching
       * the clamp is REPORTED rather than hidden. */
      var lo = 20, hi = 200;
      if (residual(lo) > 0) { ct.T_c = lo; }
      else if (residual(hi) < 0) { ct.T_c = hi; }
      else {
        /* WARM-STARTED FROM LAST STEP'S SOLUTION (#514): containment temperature moves
         * ~nothing in 0.02 s, so the root is almost always inside a bracket a fraction of a
         * degree wide around ct.T_c — the same warm-start-tight reasoning as pwr2_core's
         * solveP. The bracket expands 4x on a miss and the cold full-range [20, 200] search
         * remains the fallback, so a violent transient (or the first call) behaves exactly
         * as before. The non-monotone-above-200 clamp above is untouched. */
        var k, span = 0.05;
        if (ct.T_c > lo && ct.T_c < hi) {
          for (k = 0; k < 6; k++) {
            var wlo = Math.max(lo, ct.T_c - span), whi = Math.min(hi, ct.T_c + span);
            if (residual(wlo) < 0 && residual(whi) >= 0) { lo = wlo; hi = whi; break; }
            span *= 4;
          }
        }
        for (k = 0; k < 60; k++) {
          var mid = 0.5 * (lo + hi);
          if (residual(mid) < 0) lo = mid; else hi = mid;
          if (hi - lo < 1e-7) break;
        }
        ct.T_c = 0.5 * (lo + hi);
      }
      var TK2 = ct.T_c + 273.15;
      var Ps2 = PSAT(ct.T_c);
      var mvmax = Ps2 * 1000 * ct.V_m3 / (0.4615 * TK2);
      m_vapour = Math.min(ct.m_water, mvmax);
      m_sump = ct.m_water - m_vapour;
      P_v = m_vapour * 0.4615 * TK2 / ct.V_m3 / 1000;
    })();

    var T_K = ct.T_c + 273.15;
    var P_a = ct.m_air * R_AIR * T_K / ct.V_m3 / 1000;             /* MPa */

    return {
      containment_pressure_mpa: P_a + P_v,
      containment_temp_c: ct.T_c,
      pressure_psig: (P_a + P_v) * PSI_PER_MPA - 14.696,
      /* the split, REPORTED so a reader can see why the pressure is what it is */
      P_air_mpa: P_a, P_steam_mpa: P_v,
      saturated: m_sump > 0,
      /* REPORTED: the solver hit its physical bound, which means this model is out of the range
       * it can speak to rather than that containment is at 200 degC. */
      solver_clamped: ct.T_c >= 199.999,
      /* THE OTHER BOUND, REPORTED FOR THE SAME REASON (#784). The bisection's lower bound is
       * 20 degC and spray injects water at 10 degC (50 degF), so for the first time a run CAN
       * drive the ledger under the search range — at which point the reported temperature is the
       * bound and energy stops being conserved. Reported rather than hidden, the twin of the
       * clamp above. The bound itself is NOT moved: `run_pwr2_containment`'s mutation set names
       * the literal `var lo = 20, hi = 200;`, and a bound edited out from under an anchor makes
       * a caught mutation BLIND instead of failing loudly. Not reached on any ride measured for
       * #784 (spray auto-secures at 3.5 psig, decades above the state this would need). */
      solver_floored: ct.T_c <= 20.001,
      /* what the active systems did this step — the EFFECT, so a gate can assert the removal
       * rather than that a driver was passed (the dark-wire rule, #507 wave 6 / #540) */
      spray_kgs: spray_kgs, fan_kW: fan_kW, fan_units: fanUnits,
      spray_mass_kg: ct.spray_mass_kg || 0, fan_energy_kJ: ct.fan_energy_kJ || 0,
      /* #799: the structures' EFFECT this step and in total, the coefficient and the ratio it was
       * read at, and the mean face temperature (area-weighted) */
      hs_kW: hs_kW, hs_energy_kJ: ct.hs ? ct.hs.energy_kJ : 0, hs_h_kw_m2k: hs_h,
      hs_air_steam_ratio: hs_ratio, hs_surface_c: ct.hs ? hsSurfaceC(ct.hs) : undefined,
      m_air: ct.m_air, m_water: ct.m_water,
      m_vapour_kg: m_vapour, m_sump_kg: m_sump,
      V_m3: ct.V_m3,
      mass_in_kg: ct.mass_in_kg, energy_in_kJ: ct.energy_in_kJ,
      /* the relief tank's published face (owner request 2026-12-12) — its state is stepped by the
       * caller (stepPrt) before this; pressure is GAUGE on this step's building, as the transmitter reads */
      prt_pressure_mpa: ct.prt ? ct.prt.P_mpa - (P_a + P_v) : undefined,
      prt_temp_c: ct.prt ? ct.prt.T_c : undefined,
      prt_disc_ruptured: ct.prt ? ct.prt.ruptured === true : undefined
      /* NOTE there is no `containment_sump_pct` here. The sump MASS is known; turning it into a
       * level needs a geometry this engine does not have, and a percentage invented from the mass
       * would be a fabricated gauge. It stays declared-missing in pwr2_true_state.js. */
    };
  }

  root.RD = root.RD || {};
  root.RD.pwr2 = root.RD.pwr2 || {};
  root.RD.pwr2.containment = {
    CTMT: CTMT, CS: CS, freeVolumeM3: freeVolumeM3, volumeScale: volumeScale,
    sprayFlowKgs: sprayFlowKgs, sprayEnthalpy: sprayEnthalpy, fanRemovalKW: fanRemovalKW,
    createContainment: createContainment, stepContainment: stepContainment,
    migrateState: migrateState,
    HS: HS, uchidaKW: uchidaKW, hsMesh: hsMesh, createHeatSinks: createHeatSinks,
    stepHeatSinks: stepHeatSinks, heatSinkContent: heatSinkContent, heatSinkArea: heatSinkArea, hsAreaFactor: hsAreaFactor,
    PRT: PRT, PRT_SPRAY: PRT_SPRAY, prtSprayKgs: prtSprayKgs, createPrt: createPrt, stepPrt: stepPrt, prtVolume: prtVolume, prtDiscKgs: prtDiscKgs,
    f2c: f2c, PSI_PER_MPA: PSI_PER_MPA
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
