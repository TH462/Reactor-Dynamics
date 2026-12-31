/* nss_data_reactor.js: NS Savannah reactor data, NSS_ENGINE_SPEC.md 5.1 to 5.4 (§ alone = that spec; §R = NS_SAVANNAH.md).
 *
 * Every number is N(value, unit, tag, where). Tags: [sourced] read from a ship or design document,
 * [derived] worked out from sourced numbers, [estimate] chosen; only an [estimate] may be moved.
 * Units are the source's. SI converters are at the end. Nothing here comes from engines/pwr or engines/pwr2,
 * except the decay heat fit, which is generic physics with its own citation (§5.1 allows any cited set).
 */
(function (root) {
  'use strict';
  function N(value, unit, tag, where) { return { value: value, unit: unit, tag: tag, where: where }; }

  var D = {};

  D.plant = {
    rated_mw:         N(80, 'MW thermal', '[sourced]', '§4.1, §R16.1'),
    tavg_f:           N(508, 'F', '[sourced]', '§4.1: average temperature at all powers; zero of all feedback'),
    rated_inlet_f:    N(495.7, 'F', '[sourced]', '§4.1, 1264'),
    rated_outlet_f:   N(520.3, 'F', '[sourced]', '§4.1, 1264'),
    pressure_psig:    N(1735, 'psig', '[sourced]', '§4.1, §R18.1; zero of the pressure term'),
    fuel_flow_frac:   N(0.88, 'of vessel flow', '[sourced]', '§4.3')
  };

  D.kinetics = {
    lambda_per_s:     N([3.0890, 1.1566, 0.3057, 0.1134, 0.0306, 0.0125], '1/s', '[sourced]', '§5.1, 1260 beginning of life'),
    beta:             N([0.000354, 0.001000, 0.002958, 0.001431, 0.001543, 0.000223], 'fraction', '[sourced]', '§5.1'),
    beta_total:       N(0.007509, 'fraction', '[sourced]', '§5.1'),
    lifetime_s:       N(2.7e-5, 's', '[sourced]', '§5.1'),
    /* Source level, so a shut down core holds a level instead of dying away. The spec gives none. New core shut down reads
     * 30 counts/s on a meter whose 1e5 counts/s is about 1e-7 of full power, so 3e-11 of full power, 364 cents down. */
    shutdown_level:   N(3e-11, 'of full power', '[estimate]', '§R26.8, from the two ends of channels 1 and 2'),
    shutdown_cents:   N(364, 'cents below critical', '[derived]', '§5.3, all rods in at 85 F')
  };

  /* Six groups fitted to ANSI/ANS 5.1-1971 (WCAP-16009, ADAMS ML050910161, Table 8-3, its 20 % margin taken off) plus
   * U-239 and Np-239. The fit is the one in engines/pwr2/pwr2_kinetics.js DECAY, good to 90 days. */
  D.decay_heat = {
    fraction:         N([0.0268319, 0.0193747, 0.00772324, 0.00597980, 0.00179550, 0.00077507], 'of rated', '[sourced]', '§5.1; ML050910161 Table 8-3'),
    lambda_per_s:     N([0.0303948, 0.00130630, 0.0000794659, 0.000004476, 3.2932e-7, 2.7328e-8], '1/s', '[sourced]', 'same fit')
  };

  D.feedback = {
    /* Measured with the whole plant at one temperature and A in: Doppler is inside it. Values are minus cents per F. */
    isothermal:       N([[96, 0.28], [182, 0.74], [256, 1.0], [271, 1.2], [323, 1.3], [348, 1.4], [423, 1.9], [475, 2.5], [491, 2.5], [506, 2.7]],
                        '[F, -cents/F]', '[sourced]', '§5.2, §R12.4'),
    iso_rise_above:   N(0.013, '-cents/F per F above 506 F', '[estimate]', '§5.2, §13'),
    /* Below 96 F the first segment is carried on until it reaches zero; the spec is silent, S6 needs 85 F. */
    moderator_split:  N([0.442, 0.558], 'pass 2, pass 3', '[sourced]', '§5.2: 1260 ratio 0.856 / 1.080, printed there as 44 / 56'),
    doppler_nominal:  N([-0.33e-5, -0.81e-5], 'dk per F', '[sourced]', '§5.2, 1260'),
    doppler_factor:   N(1.41, '-', '[derived]', '§5.2, §13: brings the power coefficient to -1.2, with equal fuel in both passes'),
    a_group_cents_f:  N(0.7, '-cents/F, A banked', '[estimate]', '§5.2, §13'),
    a_group_from_f:   N(475, 'F', '[estimate]', '§5.2'),
    a_group_full_in:  N(25.5, 'in', '[sourced]', '§5.2, §5.3 base load position'),
    void_dk_pct:      N(-1.7e-4, 'dk per % void, whole core', '[sourced]', '§5.2, §R12.3'),
    void_split:       N([0.442, 0.558], 'pass 2, pass 3', '[estimate]', 'spec silent: shared like the moderator, both being density'),
    /* §5.2 lists the 508 F value only; the ship's second point keeps a cold plant from being charged for hot water. */
    pressure_cents:   N([[250, 0.009], [508, 0.03]], '[F, cents/psi]', '[sourced]', '§5.2 and §R12.4'),
    pressure_outside: N('flat', 'outside those two temperatures', '[estimate]', 'spec silent')
  };

  D.fuel = {
    rise_f_per_mw:    N(5.0, 'F per MW, core average', '[derived]', '§5.2, §13'),
    tau_s:            N(5.7, 's', '[derived]', '§5.2'),
    power_split:      N([0.436, 0.564], 'pass 2, pass 3', '[sourced]', '§5.2, 1260'),
    fuel_split:       N([0.5, 0.5], 'of the fuel, pass 2, pass 3', '[sourced]', '§4.2: 16 elements each; §R 1260: 540 Btu/F each')
  };

  D.rods = {
    stroke_in:        N(58, 'in', '[sourced]', '§5.3'),
    speed_min:        N(5, 'in/min', '[sourced]', '§5.3, §R26.9'),
    speed_max:        N(15, 'in/min', '[sourced]', '§5.3, §R26.9'),
    speed_default:    N(10, 'in/min', '[estimate]', 'switch positions not known, §13'),
    carriage_run_s:   N(240, 's for the full stroke', '[sourced]', '§5.3 "about 4 min", §R17.2'),
    fast_insert_s:    N(240, 's for the full stroke', '[sourced]', '§5.3 "about 4 min", §R13.6'),
    lift_psig:        N(600, 'psig', '[sourced]', '§5.3, §R16.1'),
    /* A drop is three points: still, two-thirds in, all in; seconds from the signal. */
    drop_share:       N([0, 2 / 3, 1], 'of the stroke in', '[derived]', '§5.3: the tests are read as time to two-thirds'),
    drop_test_delay:  N(0.24, 's', '[sourced]', '§5.3, §R42.1'),
    drop_test_most:   N(0.5, 's to two-thirds', '[derived]', '§5.3, §R42.1: 0.48 to 0.52 s, read as two-thirds'),
    drop_test_all:    N(1.6, 's', '[sourced]', '§5.3'),
    drop_lic_delay:   N(0.5, 's', '[sourced]', '§5.3, §R12.3'),
    drop_lic_most:    N(1.5, 's to two-thirds', '[sourced]', '§5.3, p 25'),
    drop_lic_all:     N(4.0, 's', '[estimate]', 'from the "scram over 4 s" of R6'),
    drop_part_height: N('same times', 'for a rod starting part way out', '[estimate]', 'spec silent: slower than the tests, never faster'),
    /* Core map, §R27.1: [row, column]. The numbers within a group are ours. */
    map:              N({ A1: [2, 3], A2: [3, 4], A3: [4, 3], A4: [3, 2], B1: [2, 2], B2: [2, 4], B3: [4, 4], B4: [4, 2],
                          C1: [1, 3], C2: [3, 5], C3: [5, 3], C4: [3, 1], D1: [1, 4], D2: [4, 5], D3: [5, 2], D4: [2, 1],
                          E1: [1, 2], E2: [2, 5], E3: [5, 4], E4: [4, 1], X1: [3, 3] }, '[row, column]', '[sourced]', '§R27.1')
  };

  /* Worth, [in withdrawn, cents]. pull(): the SOP 1104 table, 8 cents a listed step (§5.3, §R17.1). */
  function pull(low, step, to, high) {
    var p = [[0, 0]], c = 0, x = low[low.length - 1], i;
    for (i = 0; i < low.length; i++) p.push([low[i], c += 8]);
    for (i = 1; i <= Math.round((to - x) / step); i++) p.push([x + i * step, c += 8]);
    for (i = 0; i < high.length; i++) p.push([high[i], c += 8]);
    return p;
  }
  var C_PULL = pull([2, 4, 5.5, 7, 8, 9, 9.5, 10], 0.5, 34, [35.5, 37, 38.5, 40, 43, 46, 50, 58]);
  D.worth = {
    A: { points: N([[0, 0], [2.5, 9], [5, 18], [6, 27], [7, 36], [8, 45], [18, 203], [27, 293], [36, 376], [46, 427], [50, 435], [58, 435]],
                   '[in, cents]', '[sourced]', '§5.3 calibration, §R12.4'), total: N(435, 'cents', '[sourced]', '§5.3') },
    B: { points: N(C_PULL, '[in, cents]', '[estimate]', '§5.3 "same shape as C"'), total: N(400, 'cents', '[sourced]', '§5.3, design worth §R14.1') },
    C: { points: N(C_PULL, '[in, cents]', '[sourced]', '§5.3 pull table'), total: N(512, 'cents', '[sourced]', '§5.3') },
    D: { points: N(pull([4, 6, 7.5, 9, 10, 11], 1, 30, [31.5, 33, 34.5, 36, 38, 40, 42, 45, 50, 58]), '[in, cents]', '[sourced]', '§5.3 pull table'), total: N(280, 'cents', '[sourced]', '§5.3') },
    E: { points: N(pull([2, 4, 5.5, 7, 8, 9], 1, 27, [28.5, 30, 31.5, 33, 35, 37, 40, 43, 48, 58]), '[in, cents]', '[sourced]', '§5.3 pull table'), total: N(272, 'cents', '[sourced]', '§5.3') },
    X: { points: N([[0, 0], [9, 35], [18, 133], [27, 239], [36, 285], [47, 300], [58, 300]], '[in, cents]', '[sourced]', '§5.3 calibration, §R12.4'), total: N(260, 'cents', '[sourced]', '§5.3') }
  };

  /* The one point the clean core excess is fitted to (§5.3, critical positions, first row). */
  D.fit = {
    temp_f:           N(85, 'F', '[sourced]', '§5.3, §R12.4'),
    rods_in:          N({ A: 0, B: 0, C: 0, D: 16.5, E: 58, X: 0 }, 'in withdrawn', '[sourced]', '§5.3, §R12.4')
  };

  D.xenon = {
    worth_cents:      N(160, 'cents at 80 MW equilibrium', '[sourced]', '§5.4: 1.2 % dk'),
    burnup_ratio:     N(0.6, 'burnup over decay at 80 MW', '[derived]', '§5.4'),
    iodine_half_h:    N(6.57, 'h', '[sourced]', 'DOE-HDBK-1019/2-93, NP-03 p 34'),
    xenon_half_h:     N(9.10, 'h', '[sourced]', 'DOE-HDBK-1019/2-93, NP-03 p 34'),
    iodine_yield:     N(0.06, 'per fission', '[sourced]', 'DOE-HDBK-1019/2-93, NP-03 p 34: "about 6%"'),
    xenon_yield:      N(0.003, 'per fission', '[sourced]', 'DOE-HDBK-1019/2-93, NP-03 p 34: "about 0.3%"')
  };

  D.convert = {
    f_from_c:    function (c) { return c * 1.8 + 32; },
    c_from_f:    function (f) { return (f - 32) / 1.8; },
    psig_from_mpa: function (p) { return p / 6.894757e-3 - 14.696; },
    mpa_from_psig: function (g) { return (g + 14.696) * 6.894757e-3; }
  };

  root.RD = root.RD || {};
  root.RD.nss = root.RD.nss || {};
  root.RD.nss.data = root.RD.nss.data || {};
  root.RD.nss.data.reactor = D;
})(typeof globalThis !== 'undefined' ? globalThis : this);
