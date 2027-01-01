/* nss_data_boiler.js: the numbers of the NS Savannah's two boilers and the stand-in steam header.
 * NSS_ENGINE_SPEC 5.6 and 5.7; "record" is Blueprint/NS_SAVANNAH.md. Values are in the source's units; CONV makes them SI.
 * Rule 3.4 item 9: only an [estimate] may move, and only with a note here. Each boiler unless it says pair. */
(function (root) {
  'use strict';

  var CONV = {
    ft: 0.3048, ft3: 0.028316847, inch: 0.0254, lb: 0.45359237, lbhr: 0.45359237 / 3600,
    btulb: 2.326,                /* kJ/kg per Btu/lb */
    btuF: 1.899101,              /* kJ/K per Btu/F */
    psi: 6.894757e-3, atm_psi: 14.696,
    ua: 1055.056 * 1.8 / 3.6     /* kW/K per million Btu/hr-F (527.5) */
  };

  var RATED = {
    power_mw_pair: 80,           /* [sourced] 4.1 */
    steam_lbhr: 307400 / 2,      /* [sourced] 5.7 */
    primary_Mlbhr: 9.38 / 2,     /* [sourced] 4.1: the flow that counts as 1 */
    primary_psig: 1735           /* [sourced] 4.1 */
  };

  /* 5.6 "Tried on paper 2026-12-30" [derived]: per boiler, in million Btu/hr-F,
   *   1/UA = base + flow x (loop flow share)^flow_exp + load x (MW / load_ref)^load_exp
   * fitted to the five fit points on paper. NOT to be tuned to 55 MW, 38 MW or run 3D: those are the tests. */
  var UA = {
    base: 0.198, flow: 0.013, flow_exp: -0.8, load: 0.096, load_ref_mw: 38, load_exp: -0.7,
    /* [estimate] 5.6: flow share never taken below this. With the three term rule it has almost no effect: by the time a
     * loop is this slow, its load is so small that the floor below decides. */
    flow_min: 0.02,
    /* [estimate] 5.6, 4.6: a still loop keeps 11 % of full UA. In the older flow-only rule 0.02 gave the 11 %;
     * the three term rule has no such floor (it goes to zero with load), so the 11 % is written out. */
    floor_share: 0.11
  };
  var CELLS = 8;                 /* 4.2: tube cells per boiler, as the loop has them */

  var WATER = {
    program_lb: 8500,            /* [sourced], disputed (9,700); 5.6 says why this one */
    dry_share: 0.5               /* [estimate] 5.6: drum empty at about half the water; below it UA falls with the water */
  };

  var VOLUME = {
    full_ft3: 355,               /* [sourced] 5.6 */
    drum_od_in: 55.7, drum_wall_in: 1.85, drum_straight_in: 144,  /* [derived] 5.6: SA1 Figure 23, HAER sheet 15; 2:1 ends */
    zero_below_center_in: 2.8,   /* [derived] 5.6: midway between the nozzle pairs */
    tap_span_in: 30.6            /* [derived] 5.6: the gauge cannot read past its taps */
  };

  /* Steam below the surface. Two points [derived] 5.6: what 8,500 lb leaves under the program level, 1.85 in wall, at the
   * pressures and steam flows (share of rated) this drum has at 16 and 64 MW, 20 and 80 %. Colder feed at part load
   * makes less steam per MW. (5.6's 84 ft3 was worked at 490 psia, the drum near 76 MW.) Between and beyond them the void goes as
   * a power of the steam volume made per second [estimate]: the two points give the power. */
  var VOID = {
    points: [{ load: 0.185, psia: 646, ft3: 25 }, { load: 0.777, psia: 526, ft3: 83 }],
    /* [estimate]: steam never takes more than this share of the space below the drum, nor of the steam and water under
     * the surface. The power rule was read off 20 to 80 % load and runs away far above it. */
    max_share: 0.8,
    tau_s: 10,                   /* [estimate] 5.6: fitted to a 2012 model's curve, not the ship's */
    /* [estimate]: share of the steam flashed by falling pressure that forms in the exchanger and risers and so lifts the
     * level; the rest forms in the drum and leaves at once. 0.6 is the share of the water below the drum at mid-range. */
    flash_share: 0.6
  };

  /* 4.5: boiler shell and drum, on the steam side at drum temperature. Weight [sourced], split [estimate]. One wall as
   * thick as the drum's, dry side insulated, in equal layers; k and density of carbon steel at 500 F, cp as 4.5 counts it. */
  var STEEL = {
    on: true,                    /* false: no steel, for comparison */
    btuF: 3500, wall_in: 1.85, layers: 12, k_W_mK: 45, rho_kg_m3: 7850, cp_btu: 0.13,
    film_wet_W_m2K: 5000, film_dry_W_m2K: 50     /* [estimate]: boiling or condensing on it; still steam once the water is gone */
    /* Known fault: the film stays wet until 425 lb are left, a tenth of what the tubes hold, though the drum is empty at
     * about 4,250. So the drum's steel follows the steam too closely while a boiler boils dry. */
  };

  var SAFETY = {
    /* [sourced] record 12.6: they open at 795 to 805. Which one is first is an [estimate]. */
    open_psig: [795, 805], reseat_psig: 760,     /* [sourced] 5.6 */
    pair_lbhr: 108000, rated_psig: 800           /* [sourced] 5.6: both valves of one boiler */
  };

  var STEAM = {
    stop_shut_s: 0.5,            /* [sourced] 5.6 */
    stop_open_s: 0.5,            /* [estimate]: no opening time in hand, taken the same */
    /* [estimate]: drum to header at rated flow. 8 in pipe (record 21.8), 35 m/s, loss factor about 10. */
    line_loss_psi: 15,
    break_flow: 0.667,           /* [derived]: choked saturated steam, root(gamma) x (2 / (gamma + 1)) ^ ((gamma + 1) / (2 (gamma - 1))), gamma 1.3 */
    choke_share: 0.45,           /* [estimate]: the line passes no more than this share of drum pressure can drive */
    /* Stand-in throttle, 5.7: opening 1 passes the pair's rated flow at this header pressure [estimate]:
     * the drums at 80 MW less the line loss. Flow then goes as root(pressure x density). */
    valve_ref_psig: 460,
    back_psia: 0.7,              /* [sourced] 5.7: condenser at 28.5 in Hg. Nothing flows below it */
    /* [estimate]: the steam line starts to take water when steam space falls under this share of the drum */
    wet_share: 0.05
  };

  var BLOWDOWN = { share_of_steam: 0.01, ref_psig: 480 };   /* [sourced] 5.6; at the 76 MW drum pressure */

  root.RD = root.RD || {};
  root.RD.nss = root.RD.nss || {};
  root.RD.nss.data = root.RD.nss.data || {};
  root.RD.nss.data.boiler = {
    CONV: CONV, RATED: RATED, UA: UA, CELLS: CELLS, WATER: WATER, VOLUME: VOLUME, VOID: VOID, STEEL: STEEL, SAFETY: SAFETY,
    STEAM: STEAM, BLOWDOWN: BLOWDOWN,
    psig: function (p) { return (p + CONV.atm_psi) * CONV.psi; },   /* psig -> MPa */
    toPsig: function (P) { return P / CONV.psi - CONV.atm_psi; }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
