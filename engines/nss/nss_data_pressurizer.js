/* nss_data_pressurizer.js: the numbers of the NS Savannah's pressurizer and quench tank. NSS_ENGINE_SPEC 5.5.
 * Each row: value in the source's unit, unit, tag, where it comes from. nss_pressurizer.js converts to SI.
 * "record" is Blueprint/NS_SAVANNAH.md. Only an [estimate] may move, and only with a note here (3.4 item 9). */
(function (root) {
  'use strict';
  function N(value, unit, tag, src) { return { value: value, unit: unit, tag: tag, src: src }; }
  var S = 'sourced', D = 'derived', E = 'estimate';

  var CONV = {
    ft3: 0.028316847, inch: 0.0254, lb: 0.45359237, psi: 6.894757e-3, atm_psi: 14.696,
    gpm: 6.30901964e-5, lb_hr: 0.45359237 / 3600,
    psig: function (p) { return (p + 14.696) * 6.894757e-3; },      /* to MPa absolute */
    psia: function (p) { return p * 6.894757e-3; },
    F2C: function (f) { return (f - 32) / 1.8; }
  };

  var VESSEL = {
    volume:    N(154, 'ft3', S, '5.5; record 15.2'),
    inside_d:  N(54, 'in', S, '5.5; record 22.4'),
    water_normal: N(62, 'ft3', S, '5.5; record 15.2: 92 steam, 62 water'),
    level_normal: N(27, 'in', S, '5.5; record 18.1'),            /* with the 62 ft3 it fixes where the gauge has its zero */
    wall:      N(3.625, 'in', S, 'record 22.4'),
    head_wall: N(2.875, 'in', S, 'record 22.4')
  };
  var STEEL = {                                                    /* textbook low alloy steel near 600 F */
    density:   N(490, 'lb/ft3', D, '5.5: gives the 23,000 lb'),
    cp:        N(0.12, 'Btu/lb F', E, 'textbook'),
    k:         N(40, 'W/m K', E, 'textbook')
  };
  var PRESSURE = { normal: N(1735, 'psig', S, '4.1; record 18.1') };

  var GAUGE = {                                                    /* record 37.2: true only at 617 F */
    tap:       N(75.5, 'in', S, 'record 37.2, where the chart\'s lines meet'),
    true_at:   N(617, 'F', S, 'record 37.2')
  };

  var HEATERS = {
    total:     N(222, 'kW', S, '5.5'),
    rods:      N([12, 12, 24, 40, 72], 'rods', S, 'record 26.3; bank 1 varies smoothly, 27.3'),
    cutout:    N(6, 'in', S, '5.5: heaters off below this level'),
    covered:   N(34, 'ft3', S, 'record 26.3: this much water just covers them'),
    foot:      N(10, 'in', E, 'above the inside bottom, where the hot part of the rods starts; no drawing gives it')
  };

  /* Both fitted to T7 on this file's vessel, all steel layers followed (test/run_nss_pressurizer.js). */
  var LOSS = {
    ref:       N(7.8, 'kW', D, '5.5 has "about 8"; 7.8 gives 1720 to 1555 psi in 4 h with the surge line shut'),
    ref_steam: N(1640, 'psig', D, 'middle of that test'),
    air:       N(120, 'F', E, '5.11 keeps containment under 140 F above and 115 F below')
  };
  var SPRAY = {
    full:      N(29, 'gpm', D, '5.5: 27 to 35, all pumps at full speed. 29 meets T7 with 496 F water; 508 F water would need 31')
  };

  var SURGE_LINE = {
    node:      'stbd_hot_reactor',                                 /* [sourced] record 21.2, 4.6: starboard hot leg, reactor side */
    volume:    N(2, 'ft3', E, 'a 4 in pipe about 23 ft long; no drawing gives its size. Carries the surge line temperature gauge')
  };
  var SPRAY_NODE = 'stbd_cold_reactor';                            /* [sourced] record 21.2 */

  /* No rate for the water surface or for mixing is known for this ship. */
  var MIXING = {
    surface_s: N(20, 's', E, 'time for the water surface to bring steam and pool to saturation. Set so that the 21 ft3 surge in 90 s'
      + ' peaks at 1,880 psia, midway between the two sources (1,825 and 1,930). At once would give 1,850, 100 s 1,955'),
    layer_s:   N(600, 's', E, 'time for surge water lying at the bottom to mix into the pool')
  };

  var SAFETY = {
    opens:     N(2000, 'psig', S, '5.5; record 19.2. In the 1962 tests it opened at 1967 to 1975'),
    reseats:   N(1890, 'psig', S, 'tests of 1962, record 12.6: "about"'),
    capacity:  N(18000, 'lb/hr', S, '5.5, of steam; taken at the opening pressure')
  };
  var RELIEF = {                                                   /* PR-3V. Its set points belong to the control layer */
    capacity:  N(18000, 'lb/hr', E, '5.5'),
    full_at:   N(2000, 'psig', S, 'record 19.2: full open by this pressure')
  };

  var QUENCH = {
    volume:    N(135, 'ft3', S, 'record 15.2'),
    water:     N(60, 'ft3', S, '5.5'),
    level:     N(30.5, 'in', S, 'record 19.2, normal'),            /* with 60 of 135 ft3 a lying cylinder is 67 in across [derived] */
    temp:      N(100, 'F', E, '"ambient", record 19.2; containment is near this'),
    relief:    N(50, 'psig', S, '5.5; record 19.2. Record 15.2 has 100 psi'),
    relief_full: N(55, 'psig', E, 'full open 10 % over its setting'),
    relief_capacity: N(36000, 'lb/hr', E, 'all that the safety and PR-3V together can bring, at relief_full')
  };

  root.RD = root.RD || {};
  root.RD.nss = root.RD.nss || {};
  root.RD.nss.data = root.RD.nss.data || {};
  root.RD.nss.data.pressurizer = {
    CONV: CONV, VESSEL: VESSEL, STEEL: STEEL, PRESSURE: PRESSURE, GAUGE: GAUGE, HEATERS: HEATERS, LOSS: LOSS, SPRAY: SPRAY,
    SURGE_LINE: SURGE_LINE, SPRAY_NODE: SPRAY_NODE, MIXING: MIXING, SAFETY: SAFETY, RELIEF: RELIEF, QUENCH: QUENCH
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
