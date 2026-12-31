/* nss_data_radiation.js: activity and the 13 radiation channels of the NS Savannah. NSS_ENGINE_SPEC 5.11. Record sections 30.1, 40.4.
 * FSR = final safety report rev. VI, PDF pages; RST = Reactor Systems Tests 1962. Activity in microcuries, concentration in microcuries per cc. */
(function (root) {
  'use strict';
  root.RD.nss.data.radiation = {
    /* what is in the primary water at full power with 20 gpm of letdown. rust: activated metal and other impurities; fission: what leaks from fuel */
    rust: { conc: 5.0e-2, half_h: 2.58, resin: 0.99 },     /* [sourced] FSR p 73: 5.0E-2 over six years; p 81: 78 % manganese 56, whose half-life this is; resin: RST p 180 has far more, 3.8e-1 in and 2.7e-5 out */
    fission: { conc: 3.0e-3, half_h: 126, resin: 0 },      /* [estimate]: ten times the iodine measured, 3.0E-4 (FSR p 73), as gas; half-life of xenon 133; resin does not hold gas */
    full_mw: 80, letdown_gpm: 20,
    airborne: { rust: 0.1, fission: 1 },                   /* share of what leaks that stays in the air [estimate] */
    settle_h: 1,                                           /* particles settle out of still air, half in this time [estimate] */
    steam: { rust: 1e-3, fission: 1 },                     /* share of a tube leak that goes with the steam [estimate] */
    steam_hold_s: 120,                                     /* what the boilers and pipes hold, in seconds of steam flow [estimate] */
    gland_dilution: 0.5,                                   /* share of steam in what the gland seal exhauster draws [estimate]: a tube leak of 10 gpm then alarms, as EOP 1 expects of channel 7 */
    cooling_m3: 11,                                        /* cooling water going round [estimate] */
    stack: { cfm: 4000, rust: 1e-3, fission: 1 },          /* [sourced] lower void fan, SA1 PDF p 135; share past the filters [estimate] */
    cloud_mr: 2e4,                                         /* mR/hr for 1 microcurie/cc in containment, a cloud some 5 m across [estimate] */
    sample_lag_s: 30, lag_s: 5,                            /* [estimate] */
    /* id, unit, low and high end of scale, alarm at most: [sourced] RM-83, record 30.1. rest: reading with nothing wrong and shut down;
     * power: more at full power [both estimate, held by: 350 mR/hr at most inside at full power, under 10 after, RST p 181].
     * per: microcurie/cc for one count a minute [sourced] record 40.4 */
    channels: [
      { id: 'R1', at: 'containment entry', unit: 'mR/hr', lo: 0.1, hi: 1e5, alarm: 1500, rest: 1, power: 100 },
      { id: 'R2', at: 'secondary shield entry', unit: 'mR/hr', lo: 0.1, hi: 1e5, alarm: 1500, rest: 0.2, power: 20 },
      { id: 'R3', at: 'stack charcoal filter', unit: 'mR/hr', lo: 0.01, hi: 1e4, alarm: 5, rest: 0.05, power: 0 },
      { id: 'R4', at: 'stack absolute filter', unit: 'mR/hr', lo: 0.01, hi: 1e4, alarm: 5, rest: 0.05, power: 0 },
      { id: 'R5', at: 'cooling water', unit: 'cpm', lo: 10, hi: 1e6, alarm: 260000, rest: 200, power: 0, per: 2e-8 },
      { id: 'R6', at: 'containment neutrons', unit: 'cpm', lo: 10, hi: 1e6, alarm: 100000, rest: 0, power: 40000 },      /* 100 neutrons/cm2-s at full power [estimate] */
      { id: 'R7', at: 'gland exhauster particles', unit: 'uCi/cc', lo: 8e-10, hi: 8e-7, alarm: 8e-9, rest: 1e-9, power: 0, per: 1 },
      { id: 'R8', at: 'stack particles', unit: 'cpm', lo: 10, hi: 1e6, alarm: 88000, rest: 2000, power: 0, per: 3.5e-14 },
      { id: 'R9', at: 'stack gas', unit: 'cpm', lo: 10, hi: 1e6, alarm: 1800, rest: 60, power: 0, per: 1e-8 },
      { id: 'R10', at: 'sampled particles', unit: 'cpm', lo: 10, hi: 1e6, alarm: 180000, rest: 2000, power: 0, per: 3.5e-14 },
      { id: 'R11', at: 'sampled gas', unit: 'cpm', lo: 10, hi: 1e6, alarm: 16000, rest: 60, power: 0, per: 1e-8 },
      { id: 'R12', at: 'intake particles', unit: 'cpm', lo: 10, hi: 1e6, alarm: 88000, rest: 2000, power: 0, per: 3.5e-14 },
      { id: 'R13', at: 'intake gas', unit: 'cpm', lo: 10, hi: 1e6, alarm: 1000, rest: 60, power: 0, per: 1e-8 }
    ],
    points: ['containment', 'shield', 'manifold'],         /* where 10 and 11 can draw from; normally the last [sourced] record 30.1 */
    filter_mr: 1e-3                                        /* mR/hr at a filter for a microcurie caught on it [estimate] */
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
