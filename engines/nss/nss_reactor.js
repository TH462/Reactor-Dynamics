/* nss_reactor.js: NS Savannah reactor. Point kinetics, feedback, 21 rods, fuel, decay heat, xenon.
 * NSS_ENGINE_SPEC.md 5.1 to 5.4 (§ alone). Numbers: nss_data_reactor.js. No protection here: a drop is an order.
 *
 * COPIED FROM engines/pwr2/pwr2_kinetics.js at commit 4201e29d (owner's rule, §3.4 item 2): the matrix exponential, the
 * analytic advance with a neutron source, the decay heat groups. Changed: the ship's six groups and lifetime, and a ninth
 * state that carries the energy released in the step. A later fix to the PWR file does not arrive here by itself.
 *
 * WHY ANALYTIC: PWR2_PHYSICS.md 15. The prompt term here is -278 /s, so a plain 0.02 s step diverges; the
 * exponential is exact for any step while reactivity is fixed. step() splits a long step only because reactivity itself
 * moves inside it (falling rods, Doppler in a fast rise), never for stability.
 * Limit: against 1e-5 s steps the heat of a prompt burst in 0.5 s steps is 1 % low at +1.5 dollars and 5 % low
 * at +2, counted over 10 s; over the first 3 s it is up to 13 % low at +2.
 *
 * Inside: power as a fraction of 80 MW, reactivity in cents, rod heights in inches withdrawn, temperatures in C at the
 * interface and F in the ship's coefficient tables.
 */
(function (root) {
  'use strict';
  var D = root.RD.nss.data.reactor, U = D.convert;

  /* ---------------------------------------------------------------- unpacked data */
  var LAM = D.kinetics.lambda_per_s.value, BET = D.kinetics.beta.value, BETA = D.kinetics.beta_total.value,
      LIFE = D.kinetics.lifetime_s.value, CENT = BETA / 100;
  var LAM_MEAN = BET.reduce(function (s, b, i) { return s + b * LAM[i]; }, 0) / BETA;
  var SOURCE = D.kinetics.shutdown_level.value * D.kinetics.shutdown_cents.value * CENT / LIFE;   /* of full power, per s */
  var H0 = D.decay_heat.fraction.value, HL = D.decay_heat.lambda_per_s.value, F0 = sum(H0);
  var MW = D.plant.rated_mw.value, T0 = D.plant.tavg_f.value, P0 = D.plant.pressure_psig.value;
  var SPLIT = D.fuel.power_split.value, TAU = D.fuel.tau_s.value;
  /* F of rise per MW in a pass: core average over the share of the fuel in that pass. */
  var RISE = D.fuel.fuel_split.value.map(function (s) { return D.fuel.rise_f_per_mw.value / s; });
  var DOP = D.feedback.doppler_nominal.value.map(function (d) { return d * D.feedback.doppler_factor.value / CENT; });
  var MODW = D.feedback.moderator_split.value, VOIDW = D.feedback.void_split.value;
  var STROKE = D.rods.stroke_in.value, IDS = Object.keys(D.rods.map.value), GROUPS = ['A', 'B', 'C', 'D', 'E', 'X'];
  var COUNT = {}; IDS.forEach(function (id) { COUNT[id[0]] = (COUNT[id[0]] || 0) + 1; });
  var SUB_QUIET = 0.1, SUB_DROP = 0.02, SUB_LEAST = 1e-4;   /* s: how finely moving reactivity is followed */

  function sum(a) { var s = 0; for (var i = 0; i < a.length; i++) s += a[i]; return s; }

  /* ---------------------------------------------------------------- a curve that never turns down (Fritsch and Carlson) */
  function curve(pts, scale) {
    var n = pts.length, x = [], y = [], d = [], m = [], i;
    for (i = 0; i < n; i++) { x.push(pts[i][0]); y.push(pts[i][1] * scale); }
    for (i = 0; i < n - 1; i++) d.push((y[i + 1] - y[i]) / (x[i + 1] - x[i]));
    m.push(d[0]);
    for (i = 1; i < n - 1; i++) {
      var w1 = 2 * (x[i + 1] - x[i]) + (x[i] - x[i - 1]), w2 = (x[i + 1] - x[i]) + 2 * (x[i] - x[i - 1]);
      m.push(d[i - 1] * d[i] <= 0 ? 0 : (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]));
    }
    m.push(d[n - 2]);
    return function (v) {
      if (v <= x[0]) return y[0];
      if (v >= x[n - 1]) return y[n - 1];
      var k = 0; while (v > x[k + 1]) k++;
      var h = x[k + 1] - x[k], t = (v - x[k]) / h, t2 = t * t, t3 = t2 * t;
      return y[k] * (2 * t3 - 3 * t2 + 1) + h * m[k] * (t3 - 2 * t2 + t) + y[k + 1] * (3 * t2 - 2 * t3) + h * m[k + 1] * (t3 - t2);
    };
  }
  var WORTH = {}, TOTAL = 0;
  GROUPS.forEach(function (g) {
    var p = D.worth[g].points.value, tot = D.worth[g].total.value;
    WORTH[g] = curve(p, tot / p[p.length - 1][1]);
    TOTAL += tot;
  });
  function dropCurve(delay, most, all) { var s = D.rods.drop_share.value; return curve([[delay.value, s[0]], [most.value, s[1]], [all.value, s[2]]], 1); }
  var DROP = { test: dropCurve(D.rods.drop_test_delay, D.rods.drop_test_most, D.rods.drop_test_all),
               licence: dropCurve(D.rods.drop_lic_delay, D.rods.drop_lic_most, D.rods.drop_lic_all) };

  /* ---------------------------------------------------------------- feedback, as reactivity from 508 F (§5.2) */
  /* Integral of the measured table: state function, so a round trip in temperature returns to zero. */
  var ISO = D.feedback.isothermal.value.slice(), ISO_AREA = [0];
  (function () {
    var a = ISO[0], b = ISO[1], zero = a[0] - a[1] * (b[0] - a[0]) / (b[1] - a[1]);
    ISO.unshift([zero, 0]);
    for (var i = 1; i < ISO.length; i++) ISO_AREA.push(ISO_AREA[i - 1] + (ISO[i][0] - ISO[i - 1][0]) * (ISO[i][1] + ISO[i - 1][1]) / 2);
  })();
  function isoArea(T) {
    var n = ISO.length - 1, x;
    if (T <= ISO[0][0]) return 0;
    if (T >= ISO[n][0]) { x = T - ISO[n][0]; return ISO_AREA[n] + x * (ISO[n][1] + D.feedback.iso_rise_above.value * x / 2); }
    var k = 0; while (T > ISO[k + 1][0]) k++;
    x = T - ISO[k][0];
    return ISO_AREA[k] + x * (ISO[k][1] + (ISO[k + 1][1] - ISO[k][1]) / (ISO[k + 1][0] - ISO[k][0]) * x / 2);
  }
  var ISO_508 = isoArea(T0), DOP_SUM = DOP[0] + DOP[1];
  /* The table holds Doppler already: take it out, or it counts twice. */
  function moderatorCents(T) { return -(isoArea(T) - ISO_508) - DOP_SUM * (T - T0); }
  function aGroupCents(T, a_in) {
    return -D.feedback.a_group_cents_f.value * (Math.max(T, D.feedback.a_group_from_f.value) - T0) *
           Math.min(1, a_in / D.feedback.a_group_full_in.value);
  }
  function pressureCents(T, psig) {
    var p = D.feedback.pressure_cents.value, x = Math.max(0, Math.min(1, (T - p[0][0]) / (p[1][0] - p[0][0])));
    return (p[0][1] + (p[1][1] - p[0][1]) * x) * (psig - P0);
  }

  /* A rod is worth its share of its group, read at its own height (§5.3: worth that changes with pattern is not modeled). */
  function withdrawnCents(rods) {
    var c = 0;
    for (var i = 0; i < IDS.length; i++) c += WORTH[IDS[i][0]](rods[IDS[i]].height_in) / COUNT[IDS[i][0]];
    return c;
  }
  function groupHeight(rods, g) {
    var h = 0;
    for (var i = 0; i < IDS.length; i++) if (IDS[i][0] === g) h += rods[IDS[i]].height_in;
    return h / COUNT[g];
  }

  /* Clean core excess: reactivity with every rod out, no xenon, 508 F, 1735 psig. Fitted to one critical point, 85 F (§5.3). */
  var EXCESS_FIT = (function () {
    var w = 0; GROUPS.forEach(function (g) { w += WORTH[g](D.fit.rods_in.value[g]); });
    return TOTAL - w + (isoArea(D.fit.temp_f.value) - ISO_508);
  })();

  /* Mean of inlet and outlet, whatever the cells inside (§5.2). */
  function passMeans_f(dr) {
    return [U.f_from_c((dr.pass2.in_c + dr.pass2.out_c) / 2), U.f_from_c((dr.pass3.in_c + dr.pass3.out_c) / 2)];
  }
  function slowTerms(s, dr) {
    var T = passMeans_f(dr), v2 = dr.pass2.void_pct || 0, v3 = dr.pass3.void_pct || 0;
    return {
      T: T,
      excess: s.clean_excess_cents,
      moderator: MODW[0] * moderatorCents(T[0]) + MODW[1] * moderatorCents(T[1]),
      'void': D.feedback.void_dk_pct.value / CENT * (VOIDW[0] * v2 + VOIDW[1] * v3),
      pressure: pressureCents((T[0] + T[1]) / 2, U.psig_from_mpa(dr.pressure_mpa)),
      xenon: -D.xenon.worth_cents.value * s.xenon,
      external: dr.external_cents || 0
    };
  }
  function rodTerms(rods, T) {
    var a = groupHeight(rods, 'A');
    return { rods: withdrawnCents(rods) - TOTAL, a_group: MODW[0] * aGroupCents(T[0], a) + MODW[1] * aGroupCents(T[1], a) };
  }
  function dopplerCents(fuel_f) { return DOP[0] * (fuel_f[0] - T0) + DOP[1] * (fuel_f[1] - T0); }
  /* The one sum of all that does not change inside a step; reactivity() and step() both use it. */
  function steadyCents(q) { return q.excess + q.moderator + q['void'] + q.pressure + q.xenon + q.external; }
  /* Reactivity by cause, cents. */
  function reactivity(s, dr) {
    var q = slowTerms(s, dr), r = rodTerms(s.rods, q.T);
    var o = { excess: q.excess, rods: r.rods, moderator: q.moderator, a_group: r.a_group, doppler: dopplerCents(s.fuel_f),
              'void': q['void'], pressure: q.pressure, xenon: q.xenon, external: q.external };
    o.total = steadyCents(q) + o.rods + o.a_group + o.doppler;
    return o;
  }

  /* ---------------------------------------------------------------- analytic advance: [P, C1..C6, energy, 1] */
  var N = 9;
  var _S = new Float64Array(N * N), _M = new Float64Array(N * N), _E = new Float64Array(N * N), _T = new Float64Array(N * N),
      _v = new Float64Array(N);
  function matmul(A, B, C) {
    for (var i = 0; i < N; i++) {
      for (var j = 0; j < N; j++) C[i * N + j] = 0;
      for (var k = 0; k < N; k++) {
        var a = A[i * N + k], ci = i * N, bk = k * N;
        if (a === 0) continue;
        C[ci] += a * B[bk]; C[ci + 1] += a * B[bk + 1]; C[ci + 2] += a * B[bk + 2]; C[ci + 3] += a * B[bk + 3]; C[ci + 4] += a * B[bk + 4];
        C[ci + 5] += a * B[bk + 5]; C[ci + 6] += a * B[bk + 6]; C[ci + 7] += a * B[bk + 7]; C[ci + 8] += a * B[bk + 8];
      }
    }
  }
  /* e^A by scaling, a 12 term series, and squaring. A is destroyed. */
  function expm(A, out) {
    var nrm = 0, i, j, k, q;
    for (i = 0; i < N; i++) { var r = 0; for (j = 0; j < N; j++) r += Math.abs(A[i * N + j]); if (r > nrm) nrm = r; }
    if (!isFinite(nrm)) { out.fill(NaN); return out; }
    var p = nrm > 0.5 ? Math.min(64, Math.ceil(Math.log2(nrm / 0.5))) : 0, sc = Math.pow(2, -p);
    for (q = 0; q < N * N; q++) { A[q] *= sc; out[q] = 0; _T[q] = 0; }
    for (i = 0; i < N; i++) { out[i * N + i] = 1; _T[i * N + i] = 1; }
    for (k = 1; k <= 12; k++) {
      /* T x A, using that A has only its first row, first column, diagonal and last column of row 0. */
      for (i = 0; i < N - 1; i++) {
        var o = i * N, t0 = _T[o], c0 = t0 * A[0];
        for (j = 1; j < N - 1; j++) { var t = _T[o + j]; c0 += t * A[j * N]; _M[o + j] = t0 * A[j] + t * A[j * N + j]; }
        _M[o] = c0; _M[o + N - 1] = t0 * A[N - 1];
      }
      for (j = 0; j < N; j++) _M[(N - 1) * N + j] = 0;
      for (q = 0; q < N * N; q++) { _T[q] = _M[q] / k; out[q] += _T[q]; }
    }
    for (i = 0; i < p; i++) { matmul(out, out, _M); out.set(_M); }
    return out;
  }
  /* Exact for constant reactivity: end power, precursors, and the mean power over dt. */
  function advance(P, C, cents, dt, source) {
    var i, r, c;
    if (source === undefined) source = SOURCE;
    _S.fill(0);
    _S[0] = (cents * CENT - BETA) / LIFE * dt;
    for (i = 0; i < 6; i++) {
      _S[1 + i] = LAM[i] * dt;
      _S[(1 + i) * N] = BET[i] / LIFE * dt;
      _S[(1 + i) * N + 1 + i] = -LAM[i] * dt;
    }
    _S[7 * N] = dt;                       /* energy: integral of power, so a prompt jump is not lost between two steps */
    _S[N - 1] = source * dt;
    expm(_S, _E);
    _v[0] = P; for (i = 0; i < 6; i++) _v[1 + i] = C[i];
    _v[7] = 0; _v[8] = 1;
    var out = [];
    for (r = 0; r < 8; r++) { var a = 0; for (c = 0; c < N; c++) a += _E[r * N + c] * _v[c]; out.push(a); }
    return { P: Math.max(0, out[0]), C: out.slice(1, 7), mean: Math.max(0, out[7] / dt) };
  }

  /* ---------------------------------------------------------------- xenon and decay heat, exact at constant power */
  var LI = Math.LN2 / (3600 * D.xenon.iodine_half_h.value), LX = Math.LN2 / (3600 * D.xenon.xenon_half_h.value),
      BURN = D.xenon.burnup_ratio.value * LX;
  /* Scaled so that xenon is 1 at 80 MW equilibrium; iodine in the same unit. */
  var YSUM = D.xenon.iodine_yield.value + D.xenon.xenon_yield.value, SCALE = (LX + BURN) / YSUM,
      GI = D.xenon.iodine_yield.value * SCALE, GX = D.xenon.xenon_yield.value * SCALE;
  function steadyPoisons(P) { return { iodine: GI * P / LI, xenon: (GI + GX) * P / (LX + BURN * P) }; }
  function advancePoisons(s, P, dt) {
    var k = LX + BURN * P, Ieq = GI * P / LI, eI = Math.exp(-LI * dt), eX = Math.exp(-k * dt), d = k - LI;
    var g = Math.abs(d * dt) < 1e-9 ? eI * dt : -eI * Math.expm1(-d * dt) / d;   /* equal rates happen near 65 % power */
    s.xenon = s.xenon * eX + (GX * P + LI * Ieq) / k * (1 - eX) + LI * (s.iodine - Ieq) * g;
    s.iodine = Ieq + (s.iodine - Ieq) * eI;
  }
  function advanceDecay(s, P, dt) {
    for (var j = 0; j < H0.length; j++) s.decay[j] += (H0[j] * P - s.decay[j]) * -Math.expm1(-HL[j] * dt);
  }

  /* ---------------------------------------------------------------- rods and carriages (§5.3) */
  function anyDropping(rods) { for (var i = 0; i < IDS.length; i++) if (rods[IDS[i]].drop_s >= 0) return true; return false; }
  function dropOrdered(o, id) { return o.drop === true || (Array.isArray(o.drop) && o.drop.indexOf(id) >= 0); }
  function startDrops(s, o) {
    if (!o.drop) return;
    for (var i = 0; i < IDS.length; i++) {
      var r = s.rods[IDS[i]];
      if (dropOrdered(o, IDS[i]) && r.latched && r.height_in > 0) { r.drop_s = 0; r.drop_from_in = r.height_in; r.latched = false; }
    }
  }
  function moveRods(s, o, psig, dt) {
    var v = Math.max(D.rods.speed_min.value, Math.min(D.rods.speed_max.value, typeof o.speed_in_min === 'number' ? o.speed_in_min : D.rods.speed_default.value)) / 60;
    var canLift = psig >= D.rods.lift_psig.value;
    for (var i = 0; i < IDS.length; i++) {
      var id = IDS[i], r = s.rods[id];
      if (r.drop_s >= 0) {
        r.drop_s += dt;
        var f = DROP[s.drop_curve](r.drop_s + 1e-9);
        r.height_in = r.drop_from_in * (1 - f);
        if (f >= 1) { r.height_in = 0; r.drop_s = -1; }
      }
      if (!r.latched) {
        /* The carriage follows by itself, and the rod cannot be pulled until it is back on it. */
        r.carriage_in = Math.max(r.height_in, r.carriage_in - STROKE / D.rods.carriage_run_s.value * dt);
        if (r.drop_s < 0 && r.carriage_in <= r.height_in) r.latched = true;
        continue;
      }
      var dir = (o.rod && o.rod[id] !== undefined) ? o.rod[id] : (o.group && o.group[id[0]]) || 0, dz = 0;
      if (s.fast_insert) dz = -STROKE / D.rods.fast_insert_s.value * dt;
      else if (dir < 0) dz = -v * dt;
      else if (dir > 0 && canLift && !dropOrdered(o, id)) dz = v * dt;
      r.height_in = Math.max(0, Math.min(STROKE, r.height_in + dz));
      r.carriage_in = r.height_in;
    }
  }

  /* ---------------------------------------------------------------- state */
  /* Pass temperatures for a steady core at rated flow (§4.1, §4.3): a start for create() and the tests, not a loop model. */
  function nominalDrivers(power_mw, tavg_f) {
    var T = tavg_f === undefined ? T0 : tavg_f;
    var dT = (D.plant.rated_outlet_f.value - D.plant.rated_inlet_f.value) * power_mw / MW;
    var a = T - dT / 2, r = dT / D.plant.fuel_flow_frac.value, b = a + r * SPLIT[0], c = a + r;
    return { pass2: { in_c: U.c_from_f(a), out_c: U.c_from_f(b), void_pct: 0 }, pass3: { in_c: U.c_from_f(b), out_c: U.c_from_f(c), void_pct: 0 },
             pressure_mpa: U.mpa_from_psig(P0) };
  }
  function thermalFrac(s, P) { return P * (1 - F0) + sum(s.decay); }
  function settle(s, dr) {   /* precursors and fuel in balance with the present power and coolant */
    var T = passMeans_f(dr), q = thermalFrac(s, s.power) * MW;
    for (var i = 0; i < 6; i++) s.precursors[i] = BET[i] / (LAM[i] * LIFE) * s.power;
    s.fuel_f = [T[0] + RISE[0] * SPLIT[0] * q, T[1] + RISE[1] * SPLIT[1] * q];
  }

  /* options: power_mw (0 = shut down, at its source level); rods { A: in, ... } or by rod { A1: in }; drivers; drop_curve
   * 'test' | 'licence'; clean_excess_cents; history { power_mw, hours, down_h }: xenon and decay heat from a run of that
   * length from clean, then shut down. With no history both are in balance at power_mw. */
  function create(options) {
    var o = options || {}, mw = o.power_mw === undefined ? MW : o.power_mw, P = mw / MW, given = o.rods || {};
    var dr = o.drivers || nominalDrivers(mw);
    var s = { power: P, precursors: [0, 0, 0, 0, 0, 0], decay: H0.map(function (h) { return h * P; }), iodine: 0, xenon: 0,
              fuel_f: [T0, T0], rods: {}, fast_insert: false, drop_curve: o.drop_curve || 'test',
              clean_excess_cents: o.clean_excess_cents === undefined ? EXCESS_FIT : o.clean_excess_cents, startup_rate_dpm: 0 };
    IDS.forEach(function (id) {
      var z = given[id] !== undefined ? given[id] : (given[id[0]] || 0);
      z = Math.max(0, Math.min(STROKE, z));
      s.rods[id] = { height_in: z, carriage_in: z, latched: true, drop_s: -1, drop_from_in: 0 };
    });
    if (!DROP[s.drop_curve]) throw new Error('nss_reactor: drop_curve is test or licence');
    if (o.history) {
      var h = o.history, Ph = h.power_mw / MW;
      if (h.hours === undefined) { var e = steadyPoisons(Ph); s.iodine = e.iodine; s.xenon = e.xenon; s.decay = H0.map(function (x) { return x * Ph; }); }
      else { s.decay = H0.map(function () { return 0; }); advancePoisons(s, Ph, h.hours * 3600); advanceDecay(s, Ph, h.hours * 3600); }
      if (h.down_h) { advancePoisons(s, 0, h.down_h * 3600); advanceDecay(s, 0, h.down_h * 3600); }
    } else { var q = steadyPoisons(P); s.iodine = q.iodine; s.xenon = q.xenon; }
    settle(s, dr);
    if (mw === 0) {
      var rho = reactivity(s, dr).total;
      if (!(rho < 0)) throw new Error('nss_reactor: power_mw 0 needs a subcritical core, this one is at ' + rho.toFixed(1) + ' cents');
      s.power = SOURCE * LIFE / (-rho * CENT);
      settle(s, dr);
    }
    return s;
  }

  /* Holds the state's power steady at its rod pattern by moving ONE constant, the clean core excess. off_fit_cents is how far
   * that is from the 85 F fit: the error of the rod and feedback tables at this point. */
  function setCritical(s, dr) {
    settle(s, dr);
    var want = -SOURCE * LIFE / s.power / CENT;   /* the source supplies the rest; nothing at power */
    s.clean_excess_cents += want - reactivity(s, dr).total;
    s.startup_rate_dpm = 0;
    return { clean_excess_cents: s.clean_excess_cents, fit_cents: EXCESS_FIT, off_fit_cents: s.clean_excess_cents - EXCESS_FIT };
  }

  /* ---------------------------------------------------------------- one step */
  /* Longest piece over which reactivity may be called constant. */
  function pieceLength(s, cents, left) {
    var h = Math.min(left, anyDropping(s.rods) ? SUB_DROP : SUB_QUIET);
    if (cents > 0) {
      var a = (cents * CENT - BETA) / LIFE, w = (a + Math.sqrt(a * a + 4 * LAM_MEAN * BETA / LIFE)) / 2;
      /* Only where the fuel can feel it: below 0.1 % power Doppler is nothing and the advance alone is exact. */
      if (s.power * Math.exp(Math.min(50, w * h)) > 1e-3) h = Math.min(h, Math.max(SUB_LEAST, 0.05 / w));
    }
    return h;
  }

  /* drivers: { pass2: { in_c, out_c, void_pct }, pass3: same, pressure_mpa, external_cents (optional),
   *   rods: { group: { A: 1 | 0 | -1 }, rod: { A1: 1 | 0 | -1 } (wins over its group), speed_in_min, drop: true | [ids],
   *           fast_insert: true starts, false stops } } */
  function step(s, dt, drivers) {
    var dr = drivers, o = dr.rods || {}, psig = U.psig_from_mpa(dr.pressure_mpa), q = slowTerms(s, dr), T = q.T;
    var base = steadyCents(q);
    var left = dt, pBefore = s.power, peak = s.power, heat = [0, 0], fission = 0, i;
    if (o.fast_insert !== undefined) s.fast_insert = !!o.fast_insert;
    startDrops(s, o);
    var r = rodTerms(s.rods, T), rodNow = r.rods + r.a_group;
    while (left > 1e-12) {
      var h = pieceLength(s, base + rodNow + dopplerCents(s.fuel_f), left);
      if (left - h < 1e-9) h = left;
      moveRods(s, o, psig, h);
      r = rodTerms(s.rods, T);
      var rodEnd = r.rods + r.a_group;
      /* Middle of the piece: rods are known there, fuel is carried half way at its present rate. */
      var gen = thermalFrac(s, s.power) * MW, mid = [0, 0];
      for (i = 0; i < 2; i++) mid[i] = s.fuel_f[i] + (T[i] + RISE[i] * SPLIT[i] * gen - s.fuel_f[i]) * h / 2 / TAU;
      var a = advance(s.power, s.precursors, base + (rodNow + rodEnd) / 2 + dopplerCents(mid), h);
      s.power = a.P; s.precursors = a.C; rodNow = rodEnd;
      if (s.power > peak) peak = s.power;
      fission += a.mean * h;
      var d0 = sum(s.decay); advanceDecay(s, a.mean, h);
      gen = (a.mean * (1 - F0) + (d0 + sum(s.decay)) / 2) * MW;
      /* Fuel is one lump a pass, exact over the piece. What it does not keep goes to the water, so no heat is lost. */
      for (i = 0; i < 2; i++) {
        var Tend = T[i] + RISE[i] * SPLIT[i] * gen, was = s.fuel_f[i];
        s.fuel_f[i] = Tend + (was - Tend) * Math.exp(-h / TAU);
        heat[i] += SPLIT[i] * gen * h - TAU / RISE[i] * (s.fuel_f[i] - was);
      }
      left -= h;
    }
    advancePoisons(s, fission / dt, dt);
    s.startup_rate_dpm = s.power > 0 && pBefore > 0 ? Math.log(s.power / pBefore) / Math.LN10 * 60 / dt : 0;
    return report(s, dr, [heat[0] / dt * 1000, heat[1] / dt * 1000], peak);
  }

  function report(s, dr, heat_kw, peak) {
    var g = {}; GROUPS.forEach(function (k) { g[k] = groupHeight(s.rods, k); });
    return {
      fission_mw: s.power * MW, fission_pct: s.power * 100,
      peak_mw: peak * MW,                              /* highest fission power inside the step, its start included */
      thermal_mw: thermalFrac(s, s.power) * MW,        /* made in the fuel now, decay heat included */
      decay_mw: sum(s.decay) * MW,
      heat_kw: heat_kw,                                /* to the water of pass 2 and pass 3, mean over the step */
      rho_cents: reactivity(s, dr),
      startup_rate_dpm: s.startup_rate_dpm,
      fuel_c: [U.c_from_f(s.fuel_f[0]), U.c_from_f(s.fuel_f[1])],
      xenon_pct_eq: s.xenon * 100,
      rods: s.rods, group_in: g                        /* rods: live state, read only. A rod at 0 in has sealed its shaft. */
    };
  }

  root.RD.nss.reactor = {
    create: create, step: step, setCritical: setCritical, reactivity: reactivity, nominalDrivers: nominalDrivers,
    advance: advance, advancePoisons: advancePoisons, advanceDecay: advanceDecay, steadyPoisons: steadyPoisons,
    groupWorth: function (g, inches) { return WORTH[g](inches); }, totalWorth_cents: TOTAL, excessFit_cents: EXCESS_FIT,
    rodIds: IDS.slice(), beta: BETA, equilibriumDecay: F0
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
