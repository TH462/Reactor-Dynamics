/* nss_data_protection.js: scrams, cutouts and interlocks of the NS Savannah, as data. NSS_ENGINE_SPEC 6 and 9.
 * Values in the source's units: psig, F, gpm, MW, decades per minute, in. Tags as in the other data files. */
(function (root) {
  'use strict';
  /* channel: what it sees, its lag [sourced] 1260 where a number is sourced in spec 9; range: ends of its scale; stop: what "low", "high" read */
  var CHANNELS = {
    CH1: { sees: 'power', cps_per_fp: 1e12 }, CH2: { sees: 'power', cps_per_fp: 1e12 },      /* counts a second: 1e5 at 1e-7 of full power [sourced] spec 9 */
    CH3: { sees: 'power', cps_per_fp: 1e9 }, CH4: { sees: 'power', cps_per_fp: 1e9 },        /* 1e5 at 1e-4 */
    CH5: { sees: 'power', low: 1e-6, high: 1.5 }, CH6: { sees: 'power', low: 1e-6, high: 1.5 }, CH7: { sees: 'power', low: 1e-6, high: 1.5 },
    CH8: { sees: 'power', low: 0, high: 1.5 }, CH9: { sees: 'power', low: 0, high: 1.5 }, CH10: { sees: 'power', low: 0, high: 1.5 },
    pressure: { sees: 'P_psig', low: 0, high: 2500 },                                         /* electric, apart from the gauge [sourced] 40.1; scale [estimate] */
    outlet_1: { sees: 'hot_1_f', lag_s: 2, low: 50, high: 650 }, outlet_2: { sees: 'hot_1_f', lag_s: 2, low: 50, high: 650 },
    outlet_3: { sees: 'hot_2_f', lag_s: 2, low: 50, high: 650 }, outlet_4: { sees: 'hot_2_f', lag_s: 2, low: 50, high: 650 },   /* two a loop [estimate] */
    flow_port: { sees: 'dp_1', lag_s: 1.6, root: true, low: 0, high: 15000 }, flow_stbd: { sees: 'dp_2', lag_s: 1.6, root: true, low: 0, high: 15000 },
    oil_1: { sees: 'oil_psig', low: 0, high: 5000 }, oil_2: { sees: 'oil_psig', low: 0, high: 5000 }, oil_3: { sees: 'oil_psig', low: 0, high: 5000 },
    level: { sees: 'level_in', air: true, low: 0, high: 60 },                                 /* the heater cutout: pneumatic [sourced] 40.1 */
    drum: { sees: 'drum_psig', low: 0, high: 1000 }, condenser: { sees: 'cond_psig', low: -14.7, high: 30 }        /* for the dump */
  };
  var FULL_MW = 80, RATE_LAG_S = 1;                          /* rate meter's lag [estimate] */
  /* dir: in when above (1) or below (-1) set; back: clears this far on the safe side. Clearing at 1 % of scale [estimate] spec 6, but low
   * pressure [sourced] 13.2. votes of channels; nuclear: one out of service makes it 1 of the other two [sourced] Technical Specifications p 26 */
  var TRIPS = [
    { id: 'power_run', mode: 'run', channels: ['CH8', 'CH9', 'CH10'], votes: 2, nuclear: true, dir: 1, set: 96 / FULL_MW, back: 0.015 },
    { id: 'power_start', mode: 'start', channels: ['CH8', 'CH9', 'CH10'], votes: 2, nuclear: true, dir: 1, set: 16 / FULL_MW, back: 0.015 },
    { id: 'rate', channels: ['CH5', 'CH6', 'CH7'], rate: true, votes: 2, nuclear: true, dir: 1, set: 2.8, back: 0.1, off_above: 5 / FULL_MW },
    { id: 'rate_source', channels: ['CH3', 'CH4'], rate: true, votes: 1, dir: 1, set: 2.8, back: 0.1 },
    { id: 'pressure_low', channels: ['pressure'], votes: 1, dir: -1, set: 1505, back: 80 },
    { id: 'pressure_high', channels: ['pressure'], votes: 1, dir: 1, set: 2000, back: 25 },
    { id: 'outlet_temp', channels: ['outlet_1', 'outlet_2', 'outlet_3', 'outlet_4'], votes: 2, votes_single: 1, dir: 1, set: 535, back: 6 },
    { id: 'flow_low', channels: ['flow_port', 'flow_stbd'], votes: 2, dir: -1, set: 3000, back: 150 },
    { id: 'oil_low', channels: ['oil_1', 'oil_2', 'oil_3'], votes: 2, dir: -1, set: 2700, back: 50 }
  ];
  /* pumps, valves [sourced] 1961 Standard Operations PDF p 99, spec 6 */
  var PUMP = { hot_open: 0.8, cold_open: 0.5, cold_s: 165, full_open: 0.95 /* "both valves open" [estimate] */, within_f: 75, waived_f: 450, cold_shut: 0.002 };
  var ROD = { counts: 1.5, lift_psig: 600, wait_channels: ['CH1', 'CH2', 'CH3', 'CH4'] };                       /* [sourced] SOP 1101 */
  var CUTOUT = { heaters_in: 6, heaters_back_in: 1, dump_drum_psig: 410, dump_cond_psig: 5 };                  /* [sourced] spec 5.7, 6; the 1 in [estimate] */
  root.RD.nss.data.protection = { CHANNELS: CHANNELS, FULL_MW: FULL_MW, RATE_LAG_S: RATE_LAG_S, TRIPS: TRIPS, PUMP: PUMP, ROD: ROD, CUTOUT: CUTOUT };
})(typeof globalThis !== 'undefined' ? globalThis : this);
