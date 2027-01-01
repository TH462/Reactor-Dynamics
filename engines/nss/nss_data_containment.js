/* nss_data_containment.js: the numbers of the NS Savannah's containment. NSS_ENGINE_SPEC 5.11. FSR = final safety report rev. VI, PDF pages;
 * SA1, SA4 = Safety Assessments I and IV 1960; RST = Reactor Systems Tests 1962. Source units; the module makes them SI. */
(function (root) {
  'use strict';
  root.RD.nss.data.containment = {
    free_ft3: 31200,                     /* [sourced] FSR 4.2.1; RST PDF p 75. SA1 p 133 has 32,300 */
    dia_ft: 35, long_ft: 45,             /* 35 [sourced]; 45 [estimate]: flat length that holds the volume of the rounded ends, for the water level */
    start_psig: 0.8, start_f: 128, start_rh: 0.58, start_o2: 0.08,      /* [sourced] SA1 p 133; FSR 9.2.7.2; record 30.2 */
    upper_f: 12, lower_f: -13,           /* [sourced] FSR 9.2.7.2: 140 above and 115 below at 128 average, fan running */
    dome_f: 8,                           /* over the upper part [estimate] */
    still_share: 3,                      /* with no fan the layers spread this many times as far [estimate] */
    load_kW: 140, load_at_f: 508,        /* [sourced] 477,000 Btu/hr, design heat load; taken in proportion to primary less air temperature [estimate] */
    water_f: 95,                         /* of the coils' water when both coils just carry the load [sourced] record 698 */
    one_coil: 0.9,                       /* [estimate]. FSR: either coil alone carries the design load */
    dk_coil_kW: 117, dk_sea_f: 75,       /* [sourced] 400,000 Btu/hr; its sea water [estimate] */
    fan_none: 0.15,                      /* share with natural draught only [estimate] */
    /* what takes heat in an accident: weights [sourced] SA4 PDF p 81 Table IX. Shell: 590,000 lb over 5,550 ft2 (35 ft across, 50.5 long)
     * is 2.6 in [derived]. Inside steel 79,700 lb: its thickness [estimate], moved to Table X (p 82), 1,148,000 Btu in the blowdown.
     * Lead and polyethylene behind the shell, as one mass: how well they touch [estimate], moved to the curve of Fig. 30 (p 114) at an hour */
    shell: { ft2: 5550, lb: 590000, n: 12 }, inside: { ft2: 3300, lb: 79700, n: 4 },
    lead: { btuF: 1036000 * 0.031 + 82200 * 0.55, touch_btuhrft2F: 20 },      /* specific heats [estimate], common values */
    /* a jet stirs the air: walls take this much more for each kg/s that comes in, up to a doubling [estimate], moved to Table X, 2,150,000 Btu into the shell */
    stir_per_kgs: 0.8e-3,
    steel: { k_btuhrftF: 27, rho_lbft3: 490, c_btulbF: 0.12 },          /* [sourced] CSB 6-1 Table 2 */
    /* condensing on walls, Btu/hr-ft2-F by pounds of air a pound of steam [sourced] CSB 6-1 (ML052070492) Table 3, Uchida */
    film: [[0.1, 280], [0.5, 140], [0.8, 98], [1.3, 63], [1.8, 46], [2.3, 37], [3, 29], [4, 24], [5, 21], [7, 17], [10, 14], [14, 10], [18, 9], [20, 8], [50, 2]],
    isolate_psig: 5, clear_psig: 4.5,    /* [sourced] record 17.8; the ship's test read 5.2 (RST p 69). Clears 0.5 lower [estimate] */
    purge_cfm: 500                       /* [estimate]: air or nitrogen through the purge valves */
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
