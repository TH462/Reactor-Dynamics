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
  /* No analysis of her steel is in hand. The two formulas are those for carbon steel, in C, taken at 600 F (315.6 C):
   * EN 1993-1-2:2005, 3.4.1.2 (PDF p 27): 425 + 0.773 T - 1.69e-3 T^2 + 2.22e-6 T^3 = 570 J/kg K
   * and 3.4.1.3 (PDF p 28): 54 - 3.33e-2 T = 43.5 W/m K.
   * With the 23,200 lb that the wall sizes give, the shell holds about 3,160 Btu/F (6,000 kJ/K). */
  var STEEL = {
    density:   N(490, 'lb/ft3', D, '5.5: gives the 23,000 lb'),
    cp:        N(0.136, 'Btu/lb F', S, 'EN 1993-1-2, 3.4.1.2, at 600 F'),
    k:         N(43.5, 'W/m K', S, 'EN 1993-1-2, 3.4.1.3, at 600 F')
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
    ref:       N(8.15, 'kW', D, '5.5 has "about 8"; 8.15 gives 1720 to 1555 psi in 4 h with the surge line shut'),
    ref_steam: N(1640, 'psig', D, 'middle of that test'),
    air:       N(120, 'F', E, '5.11 keeps containment under 140 F above and 115 F below')
  };
  var SPRAY = {
    full:      N(31, 'gpm', D, '5.5: 27 to 35, all pumps at full speed. 31 meets T7 in the rig of the vessel alone and on the whole ship at sea (run_nss_voyage): as pressure falls the loop water swells into the pressurizer and holds it up. 29 met it only against a rigid loop')
  };

  var SURGE_LINE = {
    node:      'stbd_hot_reactor',                                 /* [sourced] record 21.2, 4.6: starboard hot leg, reactor side */
    volume:    N(2, 'ft3', E, 'PE-1 is a 4 in line [sourced] record 21.2; 23 ft of it is assumed. Carries the surge line temperature gauge')
  };
  var SPRAY_NODE = 'stbd_cold_reactor';                            /* [sourced] record 21.2: line PE-2 */
  var AUX_NODE = 'port_hot_reactor';                               /* [sourced] record 21.2: emergency cooling sucks from the port hot leg, by DK-22 */

  /* No rate for the water surface or for mixing is known for this ship.
   * Record 22.4 describes a tall open funnel: surge water rises inside it and spray falls over it. The funnel is not modelled
   * (spec 13). Surge water lies at the bottom here, and the surface term stands in for what condenses at the funnel. */
  var MIXING = {
    surface_s: N(20, 's', E, 'time for the water surface to bring steam and pool to saturation. Set so that the 21 ft3 surge in 90 s'
      + ' peaks at 1,880 psia, midway between the two sources (1,825 and 1,930). At once would give 1,850, 100 s 1,955'),
    layer_s:   N(600, 's', E, 'time for surge water lying at the bottom to mix into the pool. THE PWR FILE\'S OWN TUNED CONSTANT, not this ship\'s:'
      + ' nothing to replace it with. From 300 s to never, the design surge moves by about 40 psi')
  };

  var SAFETY = {
    opens:     N(2000, 'psig', S, '5.5; record 19.2. In the 1962 tests it opened at 1967 to 1975'),
    reseats:   N(1890, 'psig', S, 'tests of 1962, record 12.6: "about". That valve had opened at 1967 to 1975, so it closed'
      + ' about 80 psi down; with 2000 the blowdown here is 110'),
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
    SURGE_LINE: SURGE_LINE, SPRAY_NODE: SPRAY_NODE, AUX_NODE: AUX_NODE, MIXING: MIXING, SAFETY: SAFETY, RELIEF: RELIEF, QUENCH: QUENCH
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
