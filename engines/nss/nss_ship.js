/* nss_ship.js: the NS Savannah's shaft, propeller and straight-line motion. NSS_ENGINE_SPEC 5.8, 11.4. SI inside: N, m, kg, s, rad/s;
 * ahead is plus. No steering (1, row 4).
 *
 * The turbines come in as a straight line, torque = T0 - slope x speed, as nss_steam.js gives it for the steam now flowing.
 * Propeller: thrust and torque are each a n|n| - b |n|V in all four quarters, plus a stopped propeller's drag, c V|V|, which
 * fades out as the shaft turns up and is gone in ordinary running.
 * Hull resistance is whatever balances that thrust at the six points of the trial table, so the table is met by construction.
 * Work is booked at the mean speed of each sub-step, so the energy of the turning parts closes exactly.
 * The bell is an input only: it is kept and shown, and nothing here acts on it. */
(function (root) {
  'use strict';
  var RD = root.RD || {}, A = RD.nss && RD.nss.data && RD.nss.data.steam;
  if (!A) throw new Error('nss_ship: load nss_data_steam first');
  var S = A.SHIP, C = A.CONV, TAU = 2 * Math.PI, H = 0.05;            /* s, longest sub-step */
  var RPM = TAU / 60, RHO = 1025, D = S.D_ft * C.ft;
  var TON = 1016.047 * (1 + S.carried), DEDUCT = 1 - S.deduct;
  var HP_SPEED = C.hp * 1000 / Math.pow(RPM, 1);

  /* ---- torque, in shp = n (a n|n| - b |n|V), n in rpm and V in knots: a and b by least squares on the trial table */
  var QA, QB;
  (function () {
    var s11 = 0, s12 = 0, s22 = 0, r1 = 0, r2 = 0;
    S.rpm.forEach(function (n, i) {
      var v = S.kn[i], p = S.shp[i], x = n * n * n / p, y = -n * n * v / p, z = 1;
      s11 += x * x; s12 += x * y; s22 += y * y; r1 += x * z; r2 += y * z;
    });
    var det = s11 * s22 - s12 * s12;
    QA = (r1 * s22 - r2 * s12) / det; QB = (s11 * r2 - s12 * r1) / det;
  })();
  /* 1 with the shaft stopped, 0 once a turn carries the propeller 1/fade diameters or less through the water */
  function locked(w, Va) { return Va === 0 ? 0 : Math.max(0, 1 - Math.abs(w / TAU) * D / Math.abs(Va) / S.lock_fade); }
  /* going astern the propeller leads and meets undisturbed water */
  function inflow(V) { return V > 0 ? V * (1 - S.wake) : V; }
  function propTorque(w, V) {
    var n = w / RPM, Va = inflow(V), v = Va / (1 - S.wake) / C.kn;
    return (n < 0 ? QASTERN : 1) * HP_SPEED * (QA * n * Math.abs(n) - QB * Math.abs(n) * v) - S.lock_torque * locked(w, Va) * RHO * D * D * D * Va * Math.abs(Va);
  }
  var QASTERN = 1;
  QASTERN = -S.astern_shp * HP_SPEED / S.astern_rpm / propTorque(-S.astern_rpm * RPM, -S.astern_kn * C.kn);
  /* ---- thrust on the hull, N */
  function propThrust(w, V) {
    var r = w / TAU, Va = inflow(V), k = r < 0 ? S.astern_thrust : 1;
    return DEDUCT * RHO * D * D * (k * S.KT0 * (D * D * r * Math.abs(r) - D * Math.abs(r) * Va / S.J_zero) - S.lock_drag * locked(w, Va) * Va * Math.abs(Va));
  }
  /* ---- hull resistance over speed squared, from the same table; flat outside it */
  var RK = S.rpm.map(function (n, i) { var V = S.kn[i] * C.kn; return propThrust(n * RPM, V) / (V * V); });
  var HULL = 1;
  function resistance(V) {
    var v = Math.abs(V) / C.kn, k = S.kn, i = 1, a;
    while (i < k.length - 1 && v > k[i]) i++;
    a = Math.max(0, (v - k[i - 1]) / (k[i] - k[i - 1]));                 /* beyond the last point the last slope goes on */
    return (V < 0 ? HULL : 1) * V * Math.abs(V) * (RK[i - 1] + a * (RK[i] - RK[i - 1]));
  }

  HULL = propThrust(-S.astern_rpm * RPM, -S.astern_kn * C.kn) / resistance(-S.astern_kn * C.kn);

  var BRAKE = S.brake_kNm * 1000;
  var HOME_W = S.home_rpm * RPM, HOME_P = S.home_kW * 1000;
  function friction(w) { var w0 = S.friction_rpm * RPM; return S.friction_hp * C.hp * 1000 / (w0 * w0) * w; }

  function create(o) {
    o = o || {};
    return { t: 0, w: (o.rpm || 0) * RPM, V: (o.knots || 0) * C.kn, x: 0, turns: 0, tons: o.tons || S.tons, bell: o.bell ? { direction: o.bell.direction, order: o.bell.order } : { direction: 'ahead', order: 'stop' }, home_on: false,
      ledger: { rotor0: 0.5 * S.inertia_kgm2 * Math.pow((o.rpm || 0) * RPM, 2), turbine_J: 0, home_J: 0, prop_J: 0, friction_J: 0 } };
  }

  /* step(state, dt, inputs): advances by exactly dt.
   *   T0_Nm, slope_Nms       turbine torque line (nss_steam.js: out.torque)
   *   brake                  0..1 shaft brake
   *   take_home_kW           electric power the motor may draw, 0 = off. It goes in only with the shaft stopped (its clutch)
   *   bell {direction, order}   the bridge's order: stored, not obeyed
   * Returns read(state) and turbine_kJ, what the turbine really gave: hand it to the next steam step. */
  function step(st, dt, inp) {
    var n = Math.max(1, Math.ceil(dt / H - 1e-9)), h = dt / n, L = st.ledger, T0 = inp.T0_Nm || 0, sl = inp.slope_Nms || 0, tb = 0, hp = 0;
    if (inp.bell) st.bell = { direction: inp.bell.direction, order: inp.bell.order };
    for (var i = 0; i < n; i++) {
      var w = st.w, V = st.V, home = 0, share = Math.min(1, (inp.take_home_kW || 0) * 1000 / (HOME_P / 0.8556));
      if (!(share > 0)) st.home_on = false; else if (Math.abs(w) < 0.02 * RPM) st.home_on = true;
      if (st.home_on) home = Math.min(S.home_torque * HOME_P / HOME_W, HOME_P / Math.max(Math.abs(w), 1e-3)) * share;
      var Q = propTorque(w, V), hold = (inp.brake || 0) * BRAKE, free = T0 - sl * w + home - Q - friction(w);
      /* implicit in the parts that grow with shaft speed */
      var dn = 0.01, stiff = sl + friction(1) + Math.max(0, (propTorque(w + dn, V) - Q) / dn);
      var dw = free * h / (S.inertia_kgm2 + stiff * h), wn = w + dw, br = 0;
      if (hold > 0) {
        var lim = hold * h / S.inertia_kgm2;
        br = Math.abs(wn) <= lim ? -wn : -lim * (wn > 0 ? 1 : -1); wn += br;
      }
      var wm = (w + wn) / 2, Tt = T0 - sl * wm, Tf = friction(wm);
      /* the propeller takes what is left: the change of speed is what it is, so the books cannot drift */
      var Tq = Tt + home - Tf + S.inertia_kgm2 * (br - (wn - w)) / h;
      L.turbine_J += Tt * wm * h; L.home_J += home * wm * h; L.friction_J += (Tf - S.inertia_kgm2 * br / h) * wm * h; L.prop_J += Tq * wm * h;
      tb += Tt * wm * h; hp += Tq * wm * h;
      var F = propThrust(wm, V) - resistance(V), dv = 0.01, damp = Math.max(0, (resistance(V + dv) - resistance(V) - propThrust(wm, V + dv) + propThrust(wm, V)) / dv);
      var Vn = V + F * h / (st.tons * TON + damp * h);
      st.x += (V + Vn) / 2 * h; st.turns += wm / TAU * h; st.w = wn; st.V = Vn; st.t += h;
    }
    var out = read(st);
    out.turbine_kJ = tb / 1000; out.shp = hp / dt / 1000 / C.hp; out.home_kW = st.home_on ? HOME_P / 0.8556 / 1000 * share : 0;
    return out;
  }
  function read(st) {
    var L = st.ledger;
    return { rpm: st.w / RPM, knots: st.V / C.kn, speed_ms: st.V, distance_m: st.x, turns: st.turns, bell: st.bell, bell_rpm: bellRpm(st.bell),
      shp: propTorque(st.w, st.V) * st.w / 1000 / C.hp, home_on: st.home_on,
      closure_J: 0.5 * S.inertia_kgm2 * st.w * st.w - L.rotor0 - (L.turbine_J + L.home_J - L.prop_J - L.friction_J) };
  }
  function bellRpm(b) { return (A.BELL[b.order] || 0) * (b.direction === 'astern' ? -1 : 1); }

  RD.nss.ship = { create: create, step: step, read: read, propTorque: propTorque, propThrust: propThrust, resistance: resistance, RPM: RPM,
    fit: { a: QA, b: QB, astern_torque: QASTERN, astern_hull: HULL } };
})(typeof globalThis !== 'undefined' ? globalThis : this);
