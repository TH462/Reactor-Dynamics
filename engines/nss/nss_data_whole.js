/* nss_data_whole.js: the starting points of the whole ship and the numbers of the hands that settle her. NSS_ENGINE_SPEC 8.
 * Every number carries its tag: [sourced], [derived], [estimate]. */
(function (root) {
  'use strict';
  var sea = root.RD.nss.data.services.SEA, dk = root.RD.nss.data.aux.SWITCHES;
  function sw(x) { return Object.assign({}, sea, dk, x); }
  var HALF = { 'PS-P1': 'half', 'PS-P2': 'half', 'PS-P3': 'half', 'PS-P4': 'half' };

  /* The hands: used only while a starting point settles [estimate], all of them: gains that bring it to rest without ringing */
  var HANDS = {
    feed: 0.02, feed_kgs: 15, level_s: 0.02,               /* feed valve share per s for 15 kg/s of error; kg/s per kg of boiler water missing */
    da_kg: 300, slow: 0.002, heater3_psig: 125, da_high_psig: 26, da_low_psig: 23,    /* set points [sourced] Sea Trials PDF p 120 */
    makeup_gpm_in: 2, makeup_most_gpm: 45, still_s: 120,    /* gpm per inch of pressurizer level, but not in the last 2 min */
    heat: 20, heat_rate: 40000                             /* kW per s for 1 C of average temperature; kW per C of its change in a step */
  };
  var FULL = { 'PS-P1': 'full', 'PS-P2': 'full', 'PS-P3': 'full', 'PS-P4': 'full' };
  var IN = { A: 0, B: 0, C: 0, D: 0, E: 0, X: 0 };
  /* Lineups [estimate] unless marked, from spec 8's table */
  /* boiler_lb: water in each boiler that puts its level on the program, -9.5 in at 20 % power and below [sourced] record 15.1; the pounds [derived] */
  var LINEUPS = {
    /* critical, 12.5 MW, both generators on, port feed pump [spec 8] */
    in_port: { boiler_lb: 8900, power_mw: 12.5, tavg_f: 508, sources: 'tg', switches: sw(Object.assign({ MCP: 'on', PFP: 'on', 'COND-1': 'on' }, HALF)), rpm: 0, knots: 0,
      steam: { feed_valve: [0.1, 0.1], main_feed: [false, false], evaporator: 1 }, aux: {} },
    /* 508 F, rods in, diesels carrying the load, 24 h after 100 h at 12.5 MW [spec 8]. The auxiliary boiler gives ship's steam, or the
     * generators' boilers would be drained by it. It does not stand still: decay heat is less than letdown takes */
    hot_shutdown: { boiler_lb: 9545, power_mw: 0, tavg_f: 508, sources: 'dg', switches: sw(Object.assign({ MCP: 'on', PFP: 'on', 'COND-1': 'on' }, HALF)), rpm: 0, knots: 0, rods: IN,
      history: { power_mw: 12.5, hours: 100, down_h: 24 }, steam: { feed_valve: [0, 0], main_feed: [false, false], evaporator: 0, aux_boiler: true }, aux: {} },
    /* 150 F and 125 psig, the 1961 start condition (13.1); two pumps a loop at half (SOP 1101 II 2f); no feed; the pressurizer
     * reads 30 in, 46 true [spec 8]; shut down 30 days. No seal water needed: SOP 1101 keeps it on */
    cold: { boiler_lb: 12060, scram: true /* low pressure stands in [spec 6] */, power_mw: 0, tavg_f: 150, P_psig: 125, level_in: 46, sources: 'dg', switches: sw(Object.assign({ MCP: 'on', 'COND-1': 'on' }, HALF)), rpm: 0, knots: 0, rods: IN, feed: 'none', da_c: 66 /* as warm as the boilers on its line: colder, it drew steam from them and their level sank 3 in in half an hour [derived] */, contain: { o2: 0.21 } /* nitrogen goes in before 400 F [sourced] record 30.2 */,
      history: { power_mw: 12.5, hours: 100, down_h: 720 }, steam: { feed_valve: [0, 0], main_feed: [false, false], evaporator: 0, aux_boiler: true }, aux: { tanks: { 'PD-T2': 1500, 'PD-T3': 200 } } },
    /* under way, ahead throttle wide open, RUN, pumps at full, both main feed pumps [spec 8: 70 MW, 108 rpm, 21 knots]. The steam the open throttle
     * draws decides where she settles: 68.7 MW, 109.5 rpm, 22.0 knots [derived]. Boiler level is left to the program's rise with load */
    at_sea: { power_mw: 70, tavg_f: 508, mode: 'run', sources: 'tg', switches: sw(Object.assign({ MCP: 'on', 'COND-1': 'on' }, FULL)), rpm: 108, knots: 21, bell: { direction: 'ahead', order: 'full' },
      steam: { feed_valve: [0.4, 0.4], main_feed: [true, true], evaporator: 1, throttle_ahead: 1 }, aux: {} }
  };
  root.RD.nss.data.whole = { HANDS: HANDS, LINEUPS: LINEUPS, sea_c: 12, settle_s: 2400, leg_fix_kJkg: 5, LINE_IN2: { port: 50.3, stbd: 50.3, header: 78.5 } /* [sourced] SA5 Part 1 p 115: 8 in from each boiler into a 10 in main, whose break BAW-1260 6.3 takes as the largest */, PRIMARY_IN2: 123.9 /* [sourced] 12.56 in bore, record 14.5 */, FEED_LINE: { in2: 11.5 /* [sourced] SA1 Figure 23: 4 in feed nozzle on each boiler; bore 3.83 in [estimate] schedule 80 */, inlet_in: -15.3, band_in: 4 /* [estimate] where the pipe enters the drum: at the lower tap of the level gauge, its own bore high. Below it steam follows the water */, loss: 3 /* [estimate] velocity heads from the drum to the break */ }, MAIN_KG: 25 /* [estimate] what the steam mains hold: about 60 ft3 at 455 psig */, TG_LIMIT: { owed_s: 1 } /* [estimate], numerical */ };
})(typeof globalThis !== 'undefined' ? globalThis : this);
