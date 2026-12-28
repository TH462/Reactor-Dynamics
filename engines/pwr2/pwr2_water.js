/* pwr2_water.js — Layer 0: water/steam properties for the PWR2 engine. (#479)
 *
 * PURE FUNCTIONS. No state, no config, no dependencies. This file is the bottom of the
 * dependency stack (Blueprint/PWR2_DESIGN.md §7) and must stay that way — every layer
 * above reads it and nothing it reads exists.
 *
 * ---------------------------------------------------------------------------------------
 * REBUILT 2026-08-14 after an adversarial review measured the first version against
 * IAPWS-95 and found it wrong in ways its own 56/56 gate could not see. What was wrong,
 * recorded so the same shape is recognisable next time:
 *
 *   - FOUR of the gate's reference values were wrong by MORE than the tolerance asserted
 *     against them, all at the hot end where the plant runs. Two were traceable: they are
 *     the 15.0 MPa (2176 psia) steam-table row used at the plant's 15.41 MPa (2235 psia)
 *     operating point. h_f 1610.2 and rho_g 96.73 belong to 15.0 MPa; at 15.41 MPa the
 *     true values are 1626.33 and 100.97.
 *   - A wrong reference does not merely fail to reject — it CONCEALS. h_l_sat at 343.4 degC
 *     passed by 1.81 kJ/kg while the fit was 11.23 kJ/kg from truth against a +/-5 claim.
 *   - Every accuracy claim was stated THREE times with THREE different numbers (function
 *     header, inline residual comment, gate tolerance) and five of six were false off-node,
 *     because the fits were validated only at the 9-10 points they were built on.
 *   - Deleting the compressed-liquid term, deleting the compressibility term, or scaling
 *     cp_l by 1.5x all left the gate at 56/56 GREEN. All three are terms the file's own
 *     comments called load-bearing.
 *
 * THE RULE THAT FOLLOWS, and it is why this header reads the way it does:
 *   **ONE accuracy number per function, stated ONCE, measured against an EXTERNAL source
 *   over the WHOLE declared range — never at the points the fit was built on.**
 *
 * ---------------------------------------------------------------------------------------
 * SOURCE OF TRUTH. Every coefficient below is [derived] by least squares from [sourced]
 * IAPWS-95 data: the NIST Chemistry WebBook (SRD 69, Wagner & Pruss 2002), fetched
 * 2026-08-14 as 354 saturation points by temperature, 220 by pressure, and 11 isobars of
 * 159 points each spanning compressed liquid and superheated vapour; EXTENDED 2026-08-29
 * (#586) with 24 isobars to 1000 degC, 1,814 vapour rows, for the superheated refit;
 * EXTENDED AGAIN 2026-08-31 (#524) below 0.1 MPa — 136 saturation rows 0.002-0.1 MPa plus
 * 9 low-pressure isobars (0.002-0.07 MPa) to 1000 degC and 5 off-grid validation isobars,
 * for the low-pressure refit that makes Mode 5 representable.
 * Provenance and the fetch queries: Blueprint/PWR2_L0_REBUILD.md (extensions are 3a, 3b).
 *
 * This is NOT IAPWS-95. It is a correlation set fitted over this plant's envelope, and
 * every function declares the error MEASURED against IAPWS-95 across its whole range.
 * An educational lumped/nodal sim does not need full IAPWS; it does need to know how
 * wrong it is, and to be unable to lie about it.
 *
 * PROVENANCE TAGS (D1 §2 — this file is the first artifact to actually apply them):
 *   [sourced]  IAPWS-95 via NIST SRD 69.
 *   [derived]  least-squares fit of [sourced] data; change only by refitting.
 *   [ruled]    none in this file. There are no [tune] values and there must never be.
 *
 * VALID RANGE — outside it, inputs are CLAMPED to the envelope, never extrapolated.
 *     pressure     0.002 .. 18.0 MPa      (0.29 .. 2611 psia)  — floor LOWERED from 0.1 for
 *                                                     #524, so Mode 5 (Cold Shutdown) exists
 *     liquid T     20 .. 358 degC         (68 .. 676 degF)
 *     vapour T     T_sat .. 1000 degC     (.. 1832 degF)  — core uncovery needs this; raised
 *                                                     from 800 for #586, IAPWS-95's own limit
 * rangeOK() reports whether a call was inside. **It has no internal callers, and saying
 * otherwise was this file's own version of the defect it accused its predecessor of** — the
 * first rebuild's header claimed "it is CALLED INTERNALLY, not decorative" while nothing
 * called it (independent review, 2026-08-14). What is actually true, and is what matters:
 * every public function CLAMPS its arguments to the envelope, so an out-of-range call returns
 * the boundary value rather than a divergent extrapolation, and rangeOK lets a caller that
 * cares find out that the clamp engaged.
 *
 * UNITS ARE SI THROUGHOUT (CLAUDE.md: engine internals stay SI; US-customary is a
 * display/reporting concern).
 *     P   MPa        T   degC        h   kJ/kg
 *     rho kg/m3      cp  kJ/kg-K
 */
(function (root) {
  'use strict';

  /* ---------------------------------------------------------------- envelope */
  /* P_MIN LOWERED 0.1 -> 0.002 on 2026-08-31 (#524), the floor's own #586 story: 0.1 was the
   * fetch query's `PLow=0.1`, never an argued limit, and its T_sat of 99.6 degC (211 degF) was
   * the wall Mode 5, Cold Shutdown died against — an SG at or below the 200 degF boundary
   * could not exist, and a pegged secondary would pour ~61 MW of false heat into a colder
   * primary for ever (PWR2_VALIDATION §74). 0.002 MPa (T_sat 17.5 degC / 63.5 degF) lets a
   * secondary sit at ambient; the P-domain fits below were REFITTED over the extension against
   * freshly fetched IAPWS-95 data, never extrapolated — measured before trusting, the shipped
   * rho_v_sat read 1e27 % wrong at 0.002 MPa with its clip lifted. */
  var P_MIN = 0.002, P_MAX = 18.0;      // MPa
  var T_MIN = 20.0, T_MAX = 358.0;      // degC, LIQUID branch (must cover T_sat at P_MAX)
  /* degC, vapour branch. RAISED 800 -> 1000 on 2026-08-29 (#586) so the core-damage chain can
   * complete inside the envelope: every unmitigated break was latching beyond_model on the
   * CEILING-PERSISTENCE arm with the core node pinned at h_v(800, P), at 15.7 psia — above the
   * pressure floor, so the wall was this constant and not #524's. 1000 degC is IAPWS-95's own
   * documented upper limit (and the NIST SRD 69 table's), so it is the last ceiling this
   * library can claim to be VALIDATED at rather than extrapolated to; the fits were refitted
   * against fetched reference data over the whole extended range, never extrapolated (see the
   * superheated-vapour block below for the measured before/after). */
  var TV_MAX = 1000.0;
  /* THE EXTENSION CEILING (#516 item 9, owner ruling 2026-08-29), degC, vapour branch.
   *
   * TV_MAX above is the last temperature this library is VALIDATED at: 1000 degC is IAPWS-95's
   * own documented upper limit, so there is no more reference data to refit against and #586
   * said so explicitly. But the core-damage chain does not end there. The 10 CFR 50.46 clad
   * limit is reached at 2229 degF (1220 degC) and the sourced uranium-dioxide melting point is
   * 3100 K = **2827 degC**; measured on the 20 cm2 unmitigated break, the fuel peaks 1,609 degC
   * SHORT of that latch because the plant hits the CEILING-PERSISTENCE arm of `beyond_model` at
   * 596 s with the core node pinned at h_v(TV_MAX, P) — the same wall #586 moved once already.
   *
   * *(OWNER RULING, 2026-08-29: selected "Build a melt path, extrapolating properties" from
   * options I wrote — a selection, not verbatim words. The option was presented WITH the caveat
   * that this is unvalidated extrapolation and that #586 measured the previous fit running
   * 34.8 % out on cp just past its range.)*
   *
   * SO THE EXTENSION IS NOT AN EXTRAPOLATION OF THE FIT — that is exactly what #586 proved
   * fails. Above TV_MAX the vapour is treated as an IDEAL GAS with constant specific heat,
   * which is a documented licensing-basis simplification rather than a curve walked off the end
   * of its data: **WCAP-16009-NP-A (ML050910161)**, the NRC-approved WCOBRA/TRAC best-estimate
   * large-break model — already this file's source for the transport properties below —
   * defines superheated vapour that way in §10-2-1-2, *"Cp,ideal is defined by ideal gas
   * behavior"*, with *"Rs ... (461.7 J/kg-K) and gamma_ideal = 1.3"*.
   *
   * THE CONSTANT IS THE SEAM'S, NOT THE SOURCE'S 2.0007 kJ/kg-K, and that is a continuity
   * argument. Measured: the refitted correlation gives cp = 2.419-2.484 kJ/kg-K at 1000 degC
   * across 0.1-15 MPa, so adopting the source's flat gamma = 1.3 value would put a **23 % STEP
   * in cp at the seam** — a kink in the energy balance exactly where the interesting physics
   * starts. Holding `cp_v(TV_MAX, P)` instead makes h continuous in value AND slope by
   * construction, and it is nearer the truth as well: NIST puts real steam at 1000 degC near
   * 2.29 kJ/kg-K, so the fit is ~7 % high and the source's ideal value ~13 % low.
   *
   * WHAT IS AND IS NOT CLAIMED. Real steam cp keeps rising slowly with temperature (~2.6
   * kJ/kg-K by 2000 degC) and then dissociation begins, which this does not model at all. A
   * constant cp is therefore within roughly 10 % over the extension and OPTIMISTIC about the
   * heat the steam absorbs at the top of it. That is declared, `rangeOK` still reports FALSE
   * out here, and `waterRegime()` below exists so a caller — and the board — can say which side
   * of 1000 degC the plant is on rather than presenting the two as equally sound.
   *
   * TRANSPORT PROPERTIES ARE NOT EXTENDED: `k_v` and `mu_v` keep clipping at TV_MAX, because
   * their sourced correlations are polynomials that go physically wrong rather than merely
   * inaccurate — `k1`'s -4.51e-8 T^3 term alone reaches -1218 mW/m-K at 3000 degC, i.e. a
   * NEGATIVE conductivity. Held at the ceiling value, declared here and at both sites. */
  var TV_EXT_MAX = 3000.0;
  var P_CRIT = 22.064, T_CRIT = 373.946, TK_CRIT = T_CRIT + 273.15;   // [sourced] IAPWS-95

  function clip(x, lo, hi) { return x < lo ? lo : (x > hi ? hi : x); }
  function poly(c, x) { var s = 0; for (var i = c.length - 1; i >= 0; i--) s = s * x + c[i]; return s; }

  /* rangeOK — the honesty guard, and it is WIRED IN. Every public function clamps its
   * arguments to the envelope; this tells a caller whether that clamp engaged. A caller
   * that cares (the gate, diagnostics, the node model's sanity check) asks. */
  function rangeOK(T_c, P_MPa) {
    return (P_MPa >= P_MIN && P_MPa <= P_MAX && T_c >= T_MIN && T_c <= TV_MAX);
  }
  /* WHICH SIDE OF THE VALIDATED CEILING IS THIS STATE ON (#516 item 9)? `rangeOK` deliberately
   * does NOT soften — it still answers false above TV_MAX, because a state out there is not
   * validated and every caller that asked before must keep getting the same answer. This is the
   * finer question the extension makes worth asking, and it exists so a consumer can DISTINGUISH
   * "outside the envelope" from "outside the envelope and outside the extension too":
   *   'ok'        inside IAPWS-95's validated range
   *   'extended'  above TV_MAX, on the sourced ideal-gas branch — usable, declared, not validated
   *   'out'       outside pressure, below T_MIN, or above TV_EXT_MAX — genuinely beyond model */
  function waterRegime(T_c, P_MPa) {
    if (P_MPa < P_MIN || P_MPa > P_MAX || T_c < T_MIN) return 'out';
    if (T_c <= TV_MAX) return 'ok';
    return T_c <= TV_EXT_MAX ? 'extended' : 'out';
  }

  /* ---------------------------------------------------------------- saturation line
   * T_sat(P) — [derived] degree-9 in ln(P), fitted to 395 IAPWS-95 points 0.0017-22 MPa.
   * MEASURED max error, OFF-GRID: 0.065 degC (0.12 degF).
   *
   * *** ITS RANGE DELIBERATELY EXCEEDS THE PRESSURE ENVELOPE, AND THAT IS A BUG FIX. ***
   * The first rebuild fitted 0.1-22 MPa and clipped its argument at P_MIN, so T_sat was FLAT
   * below 0.1 MPa. P_sat inverts T_sat by bisection, so the bracket collapsed and
   * **P_sat returned ~1e-4 MPa (a vacuum) for EVERY temperature below 99.6 degC (211 degF)** —
   * the whole cold end, which is exactly where Cold Shutdown (Mode 5) lives. Measured before the
   * fix: P_sat(50 degC) = 1.0e-4 against a true 0.01235, wrong by 100x. Internal impact was small
   * (the compressed-liquid term moves < 0.1 kJ/kg there) but the EXPORT was broken, and the gate
   * could not see it because its round-trips all started at 1 MPa.
   * Found by independent adversarial review, 2026-08-14. */
  var C_TSAT = [1.7989231544e+2, 4.3488524369e+1, 4.5765597716e+0, 4.3613638013e-1,
                4.7985258863e-2, 7.7779466301e-3, -7.0540150743e-4, -7.1499854545e-4,
                -1.2159302709e-4, -6.6178509438e-6];
  function T_sat_direct(P_MPa) { return poly(C_TSAT, Math.log(clip(P_MPa, 1.0e-5, P_CRIT))); }
  /* A step asks for the same few pressures (primary, steam generator, containment) dozens of times. A small table keyed
   * by the EXACT argument answers those: same input, same bits. NaN never equals itself, so it is always worked out. */
  var _tsP = new Float64Array(64).fill(NaN), _tsT = new Float64Array(64);
  function T_sat(P_MPa) {
    var k = (P_MPa * 65536) & 63;
    if (_tsP[k] === P_MPa) return _tsT[k];
    var T = T_sat_direct(P_MPa); _tsP[k] = P_MPa; _tsT[k] = T;
    return T;
  }

  /* P_sat(T) — the inverse by bisection on T_sat, not a second fit. An independent inverse
   * fit is a second source of truth for one physical curve and they drift. Bisection rather
   * than Newton: T_sat is monotone in P, so a bracket always exists and cannot fail to
   * converge, and this is not a hot-path function. */
  /* keyed by the exact argument, as T_sat above: the tank and refueling water temperatures are the same every step */
  var _psT = new Float64Array(64).fill(NaN), _psV = new Float64Array(64);
  function P_sat(T_c) {
    var k = (T_c * 1024) & 63;
    if (_psT[k] === T_c) return _psV[k];
    var T = clip(T_c, 0.0, T_CRIT), lo = 1.0e-5, hi = P_CRIT, mid = lo;
    for (var i = 0; i < 80; i++) { 
      mid = 0.5 * (lo + hi);
      if (T_sat_direct(mid) < T) { if (mid === lo) break; lo = mid; }     /* no number left between lo and hi: every */
      else { if (mid === hi) break; hi = mid; }                           /* further halving returns this same mid */
    }
    _psT[k] = T_c; _psV[k] = mid;
    return mid;
  }

  /* ---------------------------------------------------------------- saturated liquid
   * h_l_sat(T) — [derived] degree-10 in T, fitted to 339 IAPWS-95 points 20-358 degC.
   * MEASURED max error, OFF-GRID: 0.63 kJ/kg (0.27 Btu/lb) at 357.4 degC.
   * (The previous quartic measured 10.57 kJ/kg in range against a +/-5 claim.)
   *
   * Why the range stops at 358 degC and not the critical point: cp diverges toward the
   * critical point, so a polynomial's error explodes there. 358 degC is not arbitrary — it is
   * what T_sat(P_MAX = 18 MPa) demands. Set it lower and h_f/h_g silently CLAMP above about
   * 15.5 MPa, which is inside the plant's own relief range; that was caught by this file's
   * off-node reference at 17 MPa reading 19.7 kJ/kg low. */
  var C_HLSAT = [-5.5434290974e+0, 4.7967034558e+0, -2.4950236953e-2, 5.1884181536e-4,
                 -6.2364423884e-6, 4.5884760783e-8, -2.0845109365e-10, 5.7116465235e-13,
                 -8.6476580012e-16, 5.5622106434e-19];
  function h_l_sat(T_c) { return poly(C_HLSAT, clip(T_c, 0.0, T_MAX)); }

  /* rho_l_sat(T) — [derived] degree-10, same 339 points.
   * MEASURED max error, OFF-GRID: 0.51 kg/m3 (0.032 lb/ft3) at 357.4 degC.
   * (The previous quartic measured 5.68 kg/m3 against a +/-4 claim.) */
  var C_RLSAT = [1.0045015111e+3, -4.3373956628e-1, 1.1748906995e-2, -3.5121709960e-4,
                 4.5291019834e-6, -3.4248214475e-8, 1.5789993024e-10, -4.3662760518e-13,
                 6.6510152049e-16, -4.2957661761e-19];
  function rho_l_sat(T_c) { return poly(C_RLSAT, clip(T_c, 0.0, T_MAX)); }

  /* cp_l(T) — the EXACT analytic derivative of h_l_sat, so cp and h cannot disagree.
   * The node model integrates h; cp is used for the enthalpy inverse and for reporting.
   * Consistency is the property that matters and it is exact by construction.
   *
   * ACCURACY, MEASURED BY BAND against IAPWS-95 — stated honestly because the previous
   * version claimed "-5%" and measured -19.6% at 340 degC (644 degF):
   *     20-300 degC (68-572 degF)    -2.7 %
   *     300-330    (572-626)         -8.1 %
   *     330-345    (626-653)        -16.0 %
   *     345-350    (653-662)        -21.2 %
   * The degradation is PHYSICAL, not a fit defect: true cp_f runs 4.18 -> 8.57 kJ/kg-K over
   * this span as the critical point is approached, and the derivative of a least-squares fit
   * cannot follow a divergence. Anything needing accurate cp above 330 degC (626 degF) must
   * not use this — and nothing in the design does. */
  var C_CPL = (function () {
    var d = []; for (var i = 1; i < C_HLSAT.length; i++) d.push(C_HLSAT[i] * i); return d;
  })();
  function cp_l(T_c) { return poly(C_CPL, clip(T_c, 0.0, T_MAX)); }

  /* ---------------------------------------------------------------- latent heat
   * h_fg(T) — [derived] (1 - T/Tc)^0.38 * quartic(T), fitted to 351 points 20-370 degC.
   * MEASURED max error: 2.24 kJ/kg (0.96 Btu/lb).
   *
   * The exponent 0.38 is the standard near-critical scaling for the saturation property
   * difference. It is what makes the next sentence TRUE, and the previous version's version
   * of it FALSE: h_fg goes to EXACTLY ZERO at the critical point, by construction, because
   * the prefactor does. The old file derived h_fg = h_v - h_l "because it must go to zero at
   * the critical point and an independent fit will not" — measured, that construction gave
   * h_fg(22.064 MPa) = 643.7 kJ/kg. The justification was sound; the implementation did not
   * deliver it. Here the direction is reversed: h_fg is fitted and h_v is derived from it. */
  var C_HFG = [3.0714483618e+3, 6.0359589946e-1, -1.8380547092e-3, 2.0316602698e-5,
               -5.3538955598e-8];
  function h_fg_T(T_c) {
    var T = clip(T_c, 0.0, T_CRIT);
    return Math.pow(Math.max(0, 1 - (T + 273.15) / TK_CRIT), 0.38) * poly(C_HFG, T);
  }
  function h_fg(P_MPa) { return h_fg_T(T_sat(P_MPa)); }

  /* h_f(P) / h_g(P) — the saturation enthalpies as functions of PRESSURE, which is how the
   * node model asks (it holds h and P, never T). h_g is DERIVED as h_f + h_fg so the three
   * can never disagree with each other.
   * MEASURED max error of the composed h_g over 0.002-17 MPa: 3.14 kJ/kg (1.35 Btu/lb), at
   * the 0.002 MPa cold corner where h_fg extrapolates 2.5 degC below its 20 degC fit corpus;
   * over the pre-#524 0.1-17 MPa band the old 1.16 kJ/kg (0.50 Btu/lb) still holds. */
  function h_f(P_MPa) { return h_l_sat(T_sat(P_MPa)); }
  var _hgP = new Float64Array(64).fill(NaN), _hgV = new Float64Array(64);
  function h_g(P_MPa) {
    var k = (P_MPa * 65536) & 63;
    if (_hgP[k] === P_MPa) return _hgV[k];
    var t = T_sat(P_MPa), h = h_l_sat(t) + h_fg_T(t); _hgP[k] = P_MPa; _hgV[k] = h;
    return h;
  }

  /* rho_v_sat(P) — [derived] log-log degree-9 in ln(P), 0.002-18 MPa, 278 points.
   * MEASURED max error, OFF-GRID (133 rows incl. the fine 0.002-0.02 sweep): 0.74 %.
   * REFITTED 2026-08-31 (#524) when the floor moved 0.1 -> 0.002: the old degree-6 fit did
   * NOT extrapolate — 1e27 % at 0.002 MPa with the clip lifted (rho_g spans five decades and
   * the poly tail runs away) — and degree 9 over the longer ln(P) span is T_sat's own
   * precedented shape. The refit is BETTER on the old band too (old claim 1.25 %).
   * MONOTONE in P over the whole envelope, checked on a dense grid — the pressure solve
   * brackets through this function. The envelope stops at 18 MPa deliberately: measured,
   * extending to 22 MPa takes the error to 16.8 % because rho_g turns sharply upward toward
   * the critical point. */
  var C_RVSAT = [1.6364587109e+0, 9.4953169301e-1, 1.7108214279e-2, 7.6099175329e-3,
                 -5.5353309083e-4, -7.8882201911e-4, 1.0217141617e-4, 1.1568786892e-4,
                 2.1242463499e-5, 1.2289911935e-6];
  function rho_v_sat(P_MPa) { return Math.exp(poly(C_RVSAT, Math.log(clip(P_MPa, P_MIN, P_MAX)))); }

  /* ---------------------------------------------------------------- compressed liquid
   * B(T) — isothermal bulk modulus, [derived] as ln(B) = quartic(T) from 445 adjacent-isobar
   * density differences, B = rho*dP/drho.
   *
   * ACCURACY, STATED HONESTLY: B is fitted in T ALONE, but the true isothermal bulk modulus
   * depends on (T,P) and collapses as a state approaches its saturation line. MEASURED:
   * ~15 % away from saturation, but **46 % at 344 degC / 15.41 MPa (saturation at the operating
   * pressure), 66 % at 350/16.5, and 120 % at 357/18** — all liquid states inside the declared
   * envelope. The first rebuild claimed a flat 15.3 %, which is false near saturation; found by
   * independent adversarial review, 2026-08-14. A (T,P) surface is the fix and is NOT built —
   * anything depending quantitatively on compressibility within ~10 degC of saturation must not
   * use this. The 5.5x correction to the old 2200-3T value is unaffected and independently
   * confirmed by the sound-speed route.
   *
   * *** THIS REPLACES A VALUE THAT WAS WRONG BY 5.5x AT OPERATING TEMPERATURE. ***
   * The previous version used B = 2200 - 3*T, "the same physical constant the old engine
   * calls solid_bulk_mpa (1300 MPa)". Measured against IAPWS-95:
   *     100 degC (212 degF)   2086 MPa  vs 1900  — the cold end was about right
   *     288     (550)          440      vs 1336  —  3.0x too stiff
   *     321     (610)          225      vs 1237  —  5.5x too stiff
   *     340     (644)          135      vs 1180  —  8.7x too stiff
   * Water near the critical point is far more compressible than a linear decline from the
   * cold value suggests. This matters for exactly one thing and that thing is load-bearing:
   * a water-solid RCS, where dP/drho IS the pressure response (D2 §25.3 — the regime where
   * "system compressibility collapses to the liquid bulk modulus" and where the stability
   * margin is thinnest). A 5.5x error there is a plant that pressurises 5.5x too fast per
   * unit mass added. NOTE for whoever revisits the old engine: its 1300 MPa may have been
   * intended as an EFFECTIVE stiffness including vessel elasticity, which is legitimate
   * practice — but this function is a pure water property and must be the water value. */
  var C_B = [7.5923202309e+0, 6.9051299602e-3, -9.2888173401e-5, 3.4873645503e-7,
             -5.9882991765e-10];
  function bulk_modulus(T_c) { return Math.exp(poly(C_B, clip(T_c, 0.0, T_MAX))); }

  /* k_comp(T) — [derived] the compressed-liquid enthalpy departure per MPa, degree-5 in T,
   * fitted to 417 isobar points.
   *
   * *** THIS TERM WAS WRONG IN SIGN AT OPERATING TEMPERATURE. ***
   * The previous version used the incompressible-liquid form dh = +v*(P-Psat), and its header
   * claimed "at 288 degC and 15.41 MPa it is worth about +9 kJ/kg … dropping it would bias the
   * energy balance the whole engine is built to check." D1 §4 cites that term as one of the
   * rewrite's improvements. Measured against IAPWS-95:
   *
   *      T           TRUE k        the assumed v      true departure at 2235 psia
   *    100 degC   +0.795 kJ/kg-MPa   +1.044            +11.5 kJ/kg
   *    250        +0.085             +1.252             +0.4
   *    288 (550 degF)  -0.642        +1.360             -5.3   <-- SIGN IS WRONG
   *    321 (610 degF)  -2.519        +1.504             -9.0   <-- and the error is 15.2
   *
   * The incompressible form drops the -v*alpha*T part of (dh/dP)_T = v*(1 - alpha*T). Near the
   * critical point alpha*T exceeds 1, so the true derivative goes NEGATIVE. Water at PWR
   * hot-leg temperature is nowhere near incompressible, and the textbook form fails there.
   *
   * NO REGIME BRANCH. The previous version carried `if (P <= Ps) return h_sat;`, which made
   * dh/dP jump across the saturation line — a derivative discontinuity in a function the
   * pressure solver differentiates through. This form is continuous in value AND slope. */
  var C_K = [1.5210673618e+0, -3.5574368985e-2, 6.4539206322e-4, -5.2755307450e-6,
             1.9089285803e-8, -2.5616979426e-11];
  function k_comp(T_c) { return poly(C_K, clip(T_c, 0.0, T_MAX)); }
  function h_l(T_c, P_MPa) {
    var T = clip(T_c, 0.0, T_MAX), P = clip(P_MPa, 0.0, P_MAX);
    return h_l_sat(T) + k_comp(T) * (P - P_sat(T));
  }

  /* rho_l(T,P) — saturated density with the compressibility correction. Same unbranched
   * convention as h_l, which the previous version did not have (h_l branched, rho_l did
   * not — two opposite conventions for one saturation line). */
  function rho_l(T_c, P_MPa) {
    var T = clip(T_c, 0.0, T_MAX), P = clip(P_MPa, 0.0, P_MAX);
    return rho_l_sat(T) * (1.0 + (P - P_sat(T)) / bulk_modulus(T));
  }

  /* ---------------------------------------------------------------- superheated vapour
   * THE REGIME THE PREVIOUS VERSION COULD NOT EXPRESS AT ALL. h_v and rho_v were functions
   * of P only; T_from_h(h_g + 200, 7 MPa) returned 373.95 degC — the critical-temperature
   * clip — silently. D2 §23.4 rules a three-regime property layer because the [0,1] quality
   * clip "foreclosed every meltdown path", and SBO (E04/E05), loss of shutdown cooling
   * (#287) and ATWS (E13) are all Tier C CORE casualties that reach core uncovery.
   *
   * cp_v(dT,P) = c_inf(P) + g(P)*dT + (c_sat(P) - c_inf(P)) * exp(-dT/tau(P))
   * integrating to
   * h(T,P) = h_g(P) + c_inf*dT + g*dT^2/2 + (c_sat - c_inf)*tau*(1 - exp(-dT/tau))
   *
   * The relaxation shape is not cosmetic: measured, cp_v runs 18.3 kJ/kg-K just above
   * saturation at 17 MPa and relaxes to 2.6 by dT = 300 degC, and no polynomial in dT fits
   * that (a 7-term one measured 134 kJ/kg error). The g*dT term carries the slow rise of
   * steam cp at high temperature, without which the far field drifts 84 kJ/kg.
   *
   * All four parameters are [derived] polynomials in ln(P), fitted per isobar and then
   * smoothed across pressure.
   *
   * ⚠ REFITTED 2026-08-29 (#586) WHEN THE CEILING MOVED 800 -> 1000 degC, AND THE OLD FIT DID
   * NOT EXTRAPOLATE — which is the finding, because the form looks like it should. `g*dT` rises
   * LINEARLY for ever while real steam cp flattens toward its ideal-gas value, so evaluating the
   * old coefficients past their fitted range (clip lifted) measured **cp 10.5 % out at 800 degC
   * and 34.8 % at 1000**, h_v 130.5 kJ/kg at 1000 against 19.7 at 800. A ceiling raised without
   * a refit would have published those numbers as physics.
   *
   * The FORM survived the refit — the far field genuinely is a gentle near-linear rise, measured
   * 0.00063 kJ/kg-K per degC at 0.1 MPa and 0.00022 at 17 — so this is the same four parameters
   * over the longer range, not a new model. Two things changed: the polynomial went CUBIC ->
   * QUARTIC in ln(P) (`rho_v`'s Z_sat was already 5-term, so the shape is precedented), because
   * with the per-isobar fits at 19.6 kJ/kg the CUBIC SMOOTHING was the binding error at 42.7;
   * and the isobar set went 11 -> 24 to pin the high-pressure end where the parameters move
   * fastest.
   *
   * ⚠ REFITTED AGAIN 2026-08-31 (#524) WHEN THE PRESSURE FLOOR MOVED 0.1 -> 0.002 MPa — the
   * same lesson at the other wall. The smoothing went QUARTIC -> SEXTIC in ln(P) (the span
   * grew from 5.1 to 9.1 natural-log units) and the isobar set 24 -> 33 (9 new low-pressure
   * isobars 0.002-0.07 MPa); the per-isobar extraction now fits the H-FORM directly rather
   * than cp (cp stays its exact derivative), which is what recovered the shipped fit's own
   * 19.6 kJ/kg per-isobar floor over the wider range (19.3 measured).
   *
   * MEASURED over 3,133 superheated points, 38 isobars (5 of them off-grid validation),
   * 0.002-17 MPa, T_sat..1000 degC (IAPWS-95, NIST SRD 69, fetched 2026-08-29 + 2026-08-31):
   * **h_v max 21.4 kJ/kg (9.2 Btu/lb, 0.8 %)**, worst just above saturation at 17 MPa.
   * The pre-#524 fit's own claim was 32.8 kJ/kg over the NARROWER range — the floor moved
   * 50x down in pressure and the error fell. cp_v (the derivative) keeps the known
   * near-saturation collapse at high pressure: **38 % right at T_sat / 17 MPa** (the old fit
   * measured 31.5 % at the same point), falling to **10.5 % by 30 degC of superheat** —
   * anything needing accurate cp_v within a few degC of saturation above ~15 MPa must not
   * use this, which is cp_l's own honesty idiom at its critical-point end. */
  var C_CI  = [1.9641704390e+0, 6.7586674249e-2, 1.1189738572e-2, 6.4950768838e-3,
               3.7083238438e-3, 7.9061168648e-4, 5.5307892896e-5];
  var C_G   = [6.2133491744e-4, -4.3278132888e-5, 1.4926657312e-7, -8.1976347354e-6,
               -7.3316855626e-6, -1.7133868410e-6, -1.2381550171e-7];
  var C_CS  = [9.6163467480e-1, 1.5757743281e-1, 2.5963501769e-2, 9.7179185442e-3,
               5.3131506636e-3, 1.1332349322e-3, 8.0195031536e-5];
  var C_TAU = [4.2072652161e+0, 3.8403466941e-2, 2.2181762860e-2, -2.7561663290e-2,
               -4.6904672003e-3, 3.3362527709e-4, 4.6443667845e-5];
  var _shP = NaN, _shV = null;
  function shParams(P_MPa) {
    if (P_MPa === _shP) return _shV;
    var lp = Math.log(clip(P_MPa, P_MIN, P_MAX));
    _shV = { ci: poly(C_CI, lp), g: poly(C_G, lp),
             cs: Math.exp(poly(C_CS, lp)), tau: Math.exp(poly(C_TAU, lp)) };
    _shP = P_MPa; return _shV;
  }
  /* THE FITTED BRANCH, T_sat..TV_MAX — untouched, and BIT-IDENTICAL below the ceiling by
   * construction: both functions below clip to TV_MAX exactly as they always did, and the
   * extension is a separate term added only when the argument is above it. */
  function cp_v_fit(T_c, P_MPa) {
    var p = shParams(P_MPa), dT = Math.max(0, clip(T_c, 0, TV_MAX) - T_sat(P_MPa));
    return p.ci + p.g * dT + (p.cs - p.ci) * Math.exp(-dT / p.tau);
  }
  function h_v_fit(T_c, P_MPa) {
    var p = shParams(P_MPa), dT = Math.max(0, clip(T_c, 0, TV_MAX) - T_sat(P_MPa));
    return h_g(P_MPa) + p.ci * dT + 0.5 * p.g * dT * dT +
           (p.cs - p.ci) * p.tau * (1 - Math.exp(-dT / p.tau));
  }
  /* cp_v(T,P): vapour specific heat. At or below saturation returns the saturated value; above
   * TV_MAX it is HELD at the seam value — the sourced ideal-gas treatment (#516 item 9, see
   * TV_EXT_MAX). Constant, so h below stays C1-continuous across the seam. */
  function cp_v(T_c, P_MPa) {
    if (T_c <= TV_MAX) return cp_v_fit(T_c, P_MPa);
    return cp_v_fit(TV_MAX, P_MPa);
  }
  /* h_v(T,P): superheated-vapour enthalpy. At saturation it returns h_g exactly; above TV_MAX
   * it continues linearly at the seam's own cp, so h and dh/dT are both continuous there. */
  function h_v(T_c, P_MPa) {
    if (T_c <= TV_MAX) return h_v_fit(T_c, P_MPa);
    var T = clip(T_c, 0, TV_EXT_MAX);
    return h_v_fit(TV_MAX, P_MPa) + cp_v_fit(TV_MAX, P_MPa) * (T - TV_MAX);
  }
  /* rho_v(T,P): superheated-vapour density from the real gas law with a fitted compressibility
   * factor, Z relaxing from its saturated value toward 1 as the steam superheats:
   *     Z(dT,P) = 1 - (1 - Z_sat(P)) * exp(-dT/tau_z(P))
   *     rho     = P / (Z * R * T)
   * MEASURED max error over 3,133 IAPWS-95 points, 0.002-17 MPa, T_sat..1000 degC: 9.5 %,
   * worst just above saturation at 17 MPa (the pre-#524 fit measured 8.1 % at the same
   * point over its narrower range). Z_sat and tau_z REFITTED 2026-08-31 (#524) over the
   * extension — degree 4 -> 6 in ln(P), tau_z now fitted on the DIRECT Z residual so the
   * near-saturation region (where 1-Z is large) is what the fit serves. At the extreme low
   * end the Z_sat poly can read up to 1.003 against a true 0.9985 — (1-Zs) then flips sign
   * and Z relaxes down toward 1 instead of up, a 0.4 % effect the anchored form absorbs.
   *
   * Ideal-gas scaling off the saturated point — the obvious first choice, and what a first
   * draft of this file used — measures 55 % error. Saturated steam at 2235 psia has
   * Z = 0.536, so it is nowhere near ideal, and it approaches ideal AS IT SUPERHEATS; density
   * therefore falls FASTER than the ideal ratio, not at the same rate. */
  var R_STEAM = 0.4615;                                        // [sourced] kJ/kg-K
  var C_ZS = [9.2602636592e-1, -4.6369174782e-2, -1.1548854381e-2, -2.7871468806e-3,
              -1.2292417892e-3, -2.8487745523e-4, -2.1729074170e-5];
  var C_TZ = [4.8031233110e+0, 8.8854197721e-2, -1.4862259978e-2, -3.2531186045e-3,
              2.5032290918e-4, -3.0685477150e-4, -8.5996975307e-5];
  function rho_v(T_c, P_MPa) {
    var P = clip(P_MPa, P_MIN, P_MAX), lp = Math.log(P);
    /* #516 item 9: the clip follows the extension. `Z` here already relaxes toward 1 with
     * superheat, so past TV_MAX this IS the ideal-gas law the extension assumes — the branch
     * needs no special case, only room. Anchoring to rho_v_sat is unchanged. */
    var Ts = T_sat(P), T = Math.max(Ts, clip(T_c, 0, TV_EXT_MAX));
    var Zs = poly(C_ZS, lp);
    var Z = 1 - (1 - Zs) * Math.exp(-(T - Ts) / Math.exp(poly(C_TZ, lp)));
    // ANCHORED to rho_v_sat, so rho_v(T_sat, P) === rho_v_sat(P) EXACTLY and rho_from_h is
    // continuous at h_g by construction. The first rebuild returned P/(Z*R*T) directly, which
    // is a SECOND independent fit of the saturated vapour density -- the very pattern P_sat's
    // comment forswears -- and the two disagreed by up to 1.45 kg/m3 (1.10 % at 18 MPa). The
    // sign of that jump varied with pressure, so rho_from_h was NON-MONOTONE in h at ~1, 2, 10
    // and 13 MPa: density rising with enthalpy across the boundary, in a function the pressure
    // solve brackets through. Found by independent adversarial review, 2026-08-14.
    return rho_v_sat(P) * (Zs / Z) * (Ts + 273.15) / (T + 273.15);
  }

  /* ---------------------------------------------------------------- TRANSPORT properties
   * THERMAL CONDUCTIVITY AND VISCOSITY OF STEAM. Not thermodynamic — they buy exactly one
   * thing, and it is the reason they are here rather than fitted inside a consumer: the
   * Dittus-Boelter property group k^0.6 * cp^0.4 * mu^-0.4, which is how a film coefficient
   * knows what the fluid it is cooling with is DOING. `pwr2_fuel.js` already carries a
   * constant derived from that group at SATURATION (`vapor_ratio` 0.5, [derived] from this
   * same document's Table 10-3); above h_g it had nothing, so a core at 131 degC of superheat
   * read exactly like a core at saturation.
   *
   * [sourced] WCAP-16009-NP-A (ML050910161) §10-2-1-2 "Properties of Superheated Vapor",
   * which gives them as "equations given in the ASME Steam Tables (1968)":
   *
   *   Eq 10-21  k1 = 17.6 + 5.87e-2 T + 1.04e-4 T^2 - 4.51e-8 T^3          [mW/m-K]
   *   Eq 10-20  k  = k1 + (103.51 + 0.4198 T - 2.771e-5 T^2) rho + 2.1482e14 rho^2 / T_K^4.2
   *   Eq 10-23  mu1 = 0.407 T + 80.4                                       [micropoise]
   *   Eq 10-22  mu = mu1 - rho (1858 - 5.9 T)                    T < 340 degC
   *                = mu1 + 353 rho + 676.5 rho^2 + 102.1 rho^3   T > 365 degC
   *                  linearly interpolated between 340 and 365
   *
   * ⚠ THE UNITS ARE MIXED INSIDE ONE EQUATION and the document does not say so. T is degC in
   * k1 and in the density coefficient, and KELVIN in the rho^2 denominator; rho is g/cm3
   * throughout, not kg/m3. Transcribed with T in degC everywhere the whole correlation reads
   * 31 % high at 300 degC — plausible, wrong, and invisible without an independent check.
   * MEASURED against independent saturated-steam values: k 54.99 vs 54.7 mW/m-K (+0.5 %) and
   * mu 19.84 vs 20.0 uPa-s (-0.8 %) at 300 degC; k +4.1 % and mu -2.2 % at 200 degC. That is
   * the transcription check, and it is why those two lines are here rather than in a comment.
   * The #524 floor extension EXTENDS THEIR USE below 0.1 MPa (they clamp at the envelope), so
   * they were re-checked over the new band rather than assumed (#586's own precedent):
   * against the fetched low-pressure isobars' viscosity and conductivity columns, k_v 4.0 %
   * and mu_v 7.3 % max in 0.002-0.07 MPa, both worst at the 20 degC cold corner — well inside
   * the 43.7 % (k) they already carry near saturation in the operating band.
   *
   * RETURNED IN SI: k in W/m-K, mu in Pa-s. The correlations' own mW and micropoise are
   * converted at the return, once, where the source form is still in view. */
  function k_v(T_c, rho_kgm3) {
    var T = clip(T_c, 0.0, TV_MAX), r = (rho_kgm3 > 0 ? rho_kgm3 : 0) / 1000;   // g/cm3
    var TK = T + 273.15;
    var k1 = 17.6 + 5.87e-2 * T + 1.04e-4 * T * T - 4.51e-8 * T * T * T;
    var k = k1 + (103.51 + 0.4198 * T - 2.771e-5 * T * T) * r +
            2.1482e14 * r * r / Math.pow(TK, 4.2);
    return k / 1000;                                                            // mW/m-K -> W/m-K
  }
  function mu_v(T_c, rho_kgm3) {
    var T = clip(T_c, 0.0, TV_MAX), r = (rho_kgm3 > 0 ? rho_kgm3 : 0) / 1000;   // g/cm3
    var m1 = 0.407 * T + 80.4;
    var lo = m1 - r * (1858 - 5.9 * T);
    var hi = m1 + 353 * r + 676.5 * r * r + 102.1 * r * r * r;
    var m = T <= 340 ? lo : (T >= 365 ? hi : lo + (hi - lo) * (T - 340) / 25);
    return m * 1e-7;                                                            // micropoise -> Pa-s
  }

  /* THE DITTUS-BOELTER PROPERTY GROUP for vapour, k^0.6 * cp^0.4 * mu^-0.4 at fixed MASS FLUX.
   * The exponents are the correlation's own: h ~ Re^0.8 Pr^0.4 k/D, and Re = G*D/mu at fixed G
   * puts mu^-0.8 * mu^0.4 = mu^-0.4 — so this group IS the complete property dependence, the
   * Reynolds effect of a thickening vapour included. Same group `vapor_ratio` was derived from
   * (`pwr2_fuel.js`), so the two are one method evaluated at two states. */
  function vaporFilmGroup(T_c, P_MPa) {
    var rho = rho_v(T_c, P_MPa);
    return Math.pow(k_v(T_c, rho), 0.6) * Math.pow(cp_v(T_c, P_MPa), 0.4) *
           Math.pow(mu_v(T_c, rho), -0.4);
  }

  /* ---------------------------------------------------------------- mixture / inverses */
  function quality(h_kJkg, P_MPa) {
    var hf = h_f(P_MPa), hg = h_g(P_MPa);
    if (h_kJkg <= hf) return 0;
    if (h_kJkg >= hg) return 1;
    return (h_kJkg - hf) / (hg - hf);
  }

  /* voidFraction(h,P) — homogeneous (no-slip) void fraction, alpha = x*vg / (x*vg + (1-x)*vf).
   * NOT the same number as quality: specific volumes differ ~5-16x across this plant's pressure
   * range, so 1.53 % quality is 8.4 % void at 15.41 MPa and 24.0 % at 7 MPa. The engine shipped
   * three claims that HEM makes them "the same number by construction" — HEM makes alpha
   * COMPUTABLE from x in this one line; it does not make them equal (#490, audit #488 D10.2).
   * Same vf/vg construction as rho_from_h below, so alpha and the mixture density agree:
   * rho_from_h == (1-alpha)*rho_f + alpha*rho_g as an identity. */
  function voidFraction(h_kJkg, P_MPa) {
    var x = quality(h_kJkg, P_MPa);
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    var vf = 1.0 / rho_l(T_sat(P_MPa), P_MPa), vg = 1.0 / rho_v_sat(P_MPa);
    return x * vg / (x * vg + (1 - x) * vf);
  }

  /* T_from_h(h,P) — THREE REGIMES. The node model integrates enthalpy, so this is how a node
   * reports its temperature, and getting the regime wrong is how a dry node reads as boiling
   * water for ever. */
  function T_from_h(h_kJkg, P_MPa) {
    var hf = h_f(P_MPa), hg = h_g(P_MPa), Ts = T_sat(P_MPa);
    if (h_kJkg >= hf && h_kJkg <= hg) return Ts;               // two-phase: T IS T_sat
    if (h_kJkg > hg) {                                          // superheated: invert h_v
      /* #516 item 9: the bracket's top follows the extension, or an enthalpy out on the
       * ideal-gas branch would invert to a temperature pinned at the validated ceiling — which
       * is precisely the pin the extension exists to lift. */
      var lo = Ts, hi = TV_EXT_MAX, mid = Ts;
      var p = shParams(P_MPa), TsF = T_sat(P_MPa), hgF = h_g(P_MPa);
      var dTt = Math.max(0, TV_MAX - TsF);
      var hTop = hgF + p.ci * dTt + 0.5 * p.g * dTt * dTt + (p.cs - p.ci) * p.tau * (1 - Math.exp(-dTt / p.tau));
      var cpTop = p.ci + p.g * dTt + (p.cs - p.ci) * Math.exp(-dTt / p.tau);
      for (var k = 0; k < 60; k++) {
        mid = 0.5 * (lo + hi);
        var hv;
        if (mid <= TV_MAX) {
          var dTm = Math.max(0, clip(mid, 0, TV_MAX) - TsF);
          hv = hgF + p.ci * dTm + 0.5 * p.g * dTm * dTm + (p.cs - p.ci) * p.tau * (1 - Math.exp(-dTm / p.tau));
        } else {
          hv = hTop + cpTop * (clip(mid, 0, TV_EXT_MAX) - TV_MAX);
        }
        if (hv < h_kJkg) lo = mid; else hi = mid;
      }
      return mid;
    }
    var T = clip(h_kJkg / 4.2, 0.0, T_MAX), i, f, dfdT;         // subcooled: Newton on h_l
    for (i = 0; i < 40; i++) {
      f = h_l(T, P_MPa) - h_kJkg;
      if (Math.abs(f) < 1e-9) break;
      dfdT = cp_l(T);
      if (!isFinite(dfdT) || dfdT < 1e-9) break;
      T = clip(T - f / dfdT, 0.0, T_MAX);
    }
    return T;
  }

  /* rho_from_h(h,P) — THE function the pressure closure calls: F(P) = sum V_i*rho(h_i,P).
   * Homogeneous equilibrium in the two-phase regime: specific VOLUMES mix linearly in
   * quality, densities do not. Continuous across both saturation boundaries by construction,
   * which is what lets the bracketed solve in D2 §23.2 work through the kink. */
  function rho_from_h(h_kJkg, P_MPa) {
    var hf = h_f(P_MPa), hg = h_g(P_MPa);
    if (h_kJkg <= hf) return rho_l(T_from_h(h_kJkg, P_MPa), P_MPa);
    if (h_kJkg >= hg) return rho_v(T_from_h(h_kJkg, P_MPa), P_MPa);
    var x = (h_kJkg - hf) / (hg - hf);
    var vf = 1.0 / rho_l(T_sat(P_MPa), P_MPa), vg = 1.0 / rho_v_sat(P_MPa);
    return 1.0 / (vf + x * (vg - vf));
  }

  function subcooling(T_c, P_MPa) { return T_sat(P_MPa) - T_c; }

  /* SUPERHEAT — subcooling's mirror, and it takes ENTHALPY because that is what a node carries.
   * Both return 0 at or below h_g rather than a negative number: "how superheated" is not the
   * same question as "how subcooled", and a caller blending on it must not get a sign flip when
   * the node condenses. `quality` and `voidFraction` both clip at 1 — correctly, dry steam IS
   * quality 1 — so above h_g they are CONSTANT and these are the only functions that can tell a
   * node at h_g from one 300 kJ/kg above it. Measured on a 5 cm2 unmitigated break: void reaches
   * 1.0 at 580 s and says nothing for the next 1,220 s, over which superheat runs 0 -> 131 degC. */
  function superheat_kJkg(h_kJkg, P_MPa) {
    var d = h_kJkg - h_g(P_MPa);
    return d > 0 ? d : 0;
  }
  function superheat_c(h_kJkg, P_MPa) {
    if (h_kJkg <= h_g(P_MPa)) return 0;
    var d = T_from_h(h_kJkg, P_MPa) - T_sat(P_MPa);
    return d > 0 ? d : 0;
  }

  root.RD = root.RD || {};
  root.RD.pwr2 = root.RD.pwr2 || {};
  root.RD.pwr2.water = {
    T_sat: T_sat, P_sat: P_sat,
    h_l_sat: h_l_sat, rho_l_sat: rho_l_sat, cp_l: cp_l,
    h_l: h_l, rho_l: rho_l, bulk_modulus: bulk_modulus, k_comp: k_comp,
    h_fg: h_fg, h_fg_T: h_fg_T, h_f: h_f, h_g: h_g,
    rho_v_sat: rho_v_sat, h_v: h_v, rho_v: rho_v, cp_v: cp_v,
    k_v: k_v, mu_v: mu_v, vaporFilmGroup: vaporFilmGroup,
    quality: quality, voidFraction: voidFraction, T_from_h: T_from_h, rho_from_h: rho_from_h,
    subcooling: subcooling, superheat_kJkg: superheat_kJkg, superheat_c: superheat_c,
    rangeOK: rangeOK, waterRegime: waterRegime,
    LIMITS: { P_MIN: P_MIN, P_MAX: P_MAX, T_MIN: T_MIN, T_MAX: T_MAX, TV_MAX: TV_MAX,
              TV_EXT_MAX: TV_EXT_MAX, P_CRIT: P_CRIT, T_CRIT: T_CRIT }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
