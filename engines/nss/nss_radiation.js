/* nss_radiation.js: where activity is on the NS Savannah and what her 13 channels read. NSS_ENGINE_SPEC 5.11, simple.
 * Two kinds: rust (activated metal, particles) and fission (from fuel, gas). Each is made in proportion to power, decays, goes through the
 * resin, and leaves the primary with the water that leaves. The channels read places, never the name of a fault.
 *
 * step(state, dt, { power_mw, primary_kg, letdown_kgs, to_air_kg (into containment this step), out_kg (lost elsewhere), tube_kg (into the
 *   boilers), cooling_kg (into cooling water), steam_kgs, air_m3, purge_cfm })
 * orders: sample containment | shield | manifold. fault: fuel_leak (times the normal fission activity), 'see:R1' .. (a stuck reading) */
(function (root) {
  'use strict';
  var RD = root.RD, D = RD.nss.data.radiation, KIND = ['rust', 'fission'], CFM = 0.3048 * 0.3048 * 0.3048 / 60, KGS = 3.785411784 / 60;
  function rate(k) { return Math.LN2 / (D[k].half_h * 3600); }
  /* microcuries a second at full power that hold the measured concentration, for w kg of primary water at 0.75 kg/l and cold samples of 1 kg/l */
  function made(k, w) { return D[k].conc * 1000 * w * (rate(k) + D.letdown_gpm * KGS * D[k].resin / w); }
  /* o: history { power_mw, hours, down_h } as for the reactor, letdown running all the time; or power_mw for one steady power; primary_kg */
  function create(o) {
    o = o || {};
    var w = o.primary_kg || 28000, s = { t: 0, kg0: w, sample: 'manifold', fuel_leak: 1, stuck: {}, water: {}, air: {}, steam: {}, cooling: {}, filter: 0, made: 0, gone: 0, start: 0, ch: {} };
    KIND.forEach(function (k) {
      var full = D[k].conc * 1000 * w, y = o.history, a = (o.power_mw || 0) / D.full_mw, go = rate(k) + D.letdown_gpm * KGS * D[k].resin / w;
      if (y) a = y.power_mw / D.full_mw * (1 - Math.exp(-go * y.hours * 3600)) * Math.exp(-go * y.down_h * 3600);
      s.water[k] = full * a; s.air[k] = s.steam[k] = s.cooling[k] = 0;
    });
    s.start = sum(s); s.last = {}; see(s, 0, { power_mw: o.power_mw || 0, air_m3: 883, steam_kgs: 0 });
    return s;
  }
  function sum(s) { var a = s.filter; KIND.forEach(function (k) { a += s.water[k] + s.air[k] + s.steam[k] + s.cooling[k]; }); return a; }
  function step(s, dt, d) {
    var w = Math.max(d.primary_kg, 1);
    s.stackd = { rust: 0, fission: 0 };
    KIND.forEach(function (k) {
      var keep = Math.exp(-rate(k) * dt), a0, x, y, m = made(k, s.kg0) * d.power_mw / D.full_mw * (k === 'fission' ? s.fuel_leak : 1) * dt;
      ['water', 'air', 'steam', 'cooling'].forEach(function (p) { a0 = s[p][k]; s[p][k] = a0 * keep; s.gone += a0 - s[p][k]; });
      s.water[k] += m; s.made += m;
      function take(kg) { var q = Math.min(1, Math.max(0, kg) / w) * s.water[k]; s.water[k] -= q; return q; }
      s.gone += take((d.letdown_kgs || 0) * dt * D[k].resin) + take(d.out_kg || 0);
      x = take(d.to_air_kg || 0); s.air[k] += x * D.airborne[k]; s.gone += x * (1 - D.airborne[k]);
      x = take(d.tube_kg || 0); s.steam[k] += x * D.steam[k]; s.gone += x * (1 - D.steam[k]);
      s.cooling[k] += take(d.cooling_kg || 0);
      x = s.steam[k] * (1 - Math.exp(-dt / D.steam_hold_s)); s.steam[k] -= x; s.gone += x;                 /* to the condenser and its ejector */
      if (k === 'rust') { x = s.air[k] * (1 - Math.pow(2, -dt / (D.settle_h * 3600))); s.air[k] -= x; s.gone += x; }
      x = s.air[k] * (1 - Math.exp(-(d.purge_cfm || 0) * CFM * dt / d.air_m3)); s.air[k] -= x; y = x * D.stack[k]; s.filter += x - y; s.gone += y;
      s.stackd[k] = y / dt / (D.stack.cfm * CFM * 1e6);
    });
    x0(s, dt); s.t += dt; see(s, dt, d);
    return read(s);
  }
  function x0(s, dt) { var x = s.filter * (1 - Math.exp(-rate('rust') * dt)); s.filter -= x; s.gone += x; }
  function see(s, dt, d) {
    var cc = d.air_m3 * 1e6, air = { rust: s.air.rust / cc, fission: s.air.fission / cc }, st = s.stackd || { rust: 0, fission: 0 }, in_ = s.sample === 'containment';
    var held = (d.steam_kgs || 0) > 0.05 ? (s.steam.rust + s.steam.fission) / (d.steam_kgs * D.steam_hold_s * 1000) : 0;       /* microcurie per gram of steam; as gas at some 0.6 kg/m3 */
    var at = { R1: (air.rust + air.fission) * D.cloud_mr, R2: 0, R3: s.filter * D.filter_mr * 0.1, R4: s.filter * D.filter_mr, R5: (s.cooling.rust + s.cooling.fission) / (D.cooling_m3 * 1e6), R6: 0, R7: held * 6e-4 * D.gland_dilution,
      R8: st.rust, R9: st.fission, R10: in_ ? air.rust : 0, R11: in_ ? air.fission : 0, R12: 0, R13: 0 };
    D.channels.forEach(function (c) {
      var v = c.rest + c.power * d.power_mw / D.full_mw + at[c.id] / (c.per || 1), lag = c.id === 'R10' || c.id === 'R11' ? D.sample_lag_s : D.lag_s;
      s.last[c.id] = dt ? s.last[c.id] + (v - s.last[c.id]) * (1 - Math.exp(-dt / lag)) : v;
    });
  }
  function read(s) {
    var o = { sample: s.sample, channels: {}, water_uci_cc: {}, containment_uci: s.air.rust + s.air.fission };
    D.channels.forEach(function (c) { var v = s.stuck[c.id] === undefined ? s.last[c.id] : s.stuck[c.id]; o.channels[c.id] = { value: Math.max(c.lo, Math.min(c.hi, v)), alarm: v >= c.alarm }; });
    KIND.forEach(function (k) { o.water_uci_cc[k] = s.water[k] / (s.kg0 * 1000); });
    return o;
  }
  function order(s, id, v) { if (id !== 'sample') return 'no such order'; if (D.points.indexOf(v) < 0) return 'position'; s.sample = v; return ''; }
  function fault(s, id, v) {
    if (id === 'fuel_leak') { if (!(v >= 1) || !isFinite(v)) return 'how'; s.fuel_leak = v; return ''; }
    var c = id.replace('see:', ''); if (id.indexOf('see:') !== 0 || !D.channels.some(function (x) { return x.id === c; })) return 'no such fault';
    if (v === false) delete s.stuck[c]; else if (typeof v === 'number' && isFinite(v)) s.stuck[c] = v; else return 'how';
    return '';
  }
  function closure(s) { return { uci: sum(s) + s.gone - s.made - s.start }; }
  RD.nss.radiation = { create: create, step: step, read: read, order: order, fault: fault, closure: closure };
})(typeof globalThis !== 'undefined' ? globalThis : this);
