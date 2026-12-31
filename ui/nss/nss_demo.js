/* nss_demo.js: made up readings for the drawing. This is NOT a plant.
 * The page talks to it only through v, alarms, press, refuse, reset and step; the engine will take its place behind the same names. */
(function (root) {
  'use strict';
  var NSS = root.RD.nss, C = NSS.console;
  var GROUPS = ['A', 'B', 'C', 'D', 'E'];
  NSS.Demo = function () {
    var v = this.v = {}, tgt = {}, T = 0, q = {}, scram = 0, hold = {};
    C.ITEMS.forEach(function (it) { (it.g || []).forEach(function (g) { if (g.sc) { q[g.id] = g; v[g.id] = tgt[g.id] = g.norm; } }); });
    var base = {}; Object.keys(v).forEach(function (k) { base[k] = v[k]; }); this.base = base;
    var ahead = 0.83, astern = 0, shut = 0, fast = 0;
    this.read = function (id) { return v[id]; };
    /* numbers of the windows whose condition is true now */
    this.alarms = function () { var a = Object.keys(hold).map(Number); if (scram) a.push(68); if (v.loop_flow_stbd < 45) a.push(52); if (v.loop_flow_port < 45) a.push(60); return a; };
    this.raise = function (n, sec) { hold[n] = T + sec; };
    this.press = function (it, pos, S) { var c = it.cmd || '';
      if (it.id === 'scram' || it.id === 'fast-insert') { if (it.id === 'scram') scram = scram || T + 0.001; else fast = 1; ahead = astern = 0; S.dem['thr-ahead'] = S.dem['thr-astern'] = 0; shut = 1; }
      if (it.id === 'fast-stop') fast = 0; if (it.id === 'thr-reset') shut = 0;
      if (it.id === 'thr-ahead') ahead = pos / 100; if (it.id === 'thr-astern') astern = pos / 100;
      if (it.id === 'close-ahead' || (it.id === 'fc-ahead' && pos === 1)) { ahead = 0; S.dem['thr-ahead'] = 0; } if (it.id === 'close-astern' || (it.id === 'fc-astern' && pos === 1)) { astern = 0; S.dem['thr-astern'] = 0; }
      return c; };
    this.refuse = function (it, v) { return shut && it.kind === 'lever' && v > 0 ? 'The throttle is held shut after a scram or fast insertion. Press THROTTLE VALVE RESET first.' : ''; };
    this.reset = function (S) { scram = shut = fast = 0; hold = {}; ahead = 0.83; astern = 0; Object.keys(base).forEach(function (k) { v[k] = tgt[k] = base[k]; }); };
    this.step = function (dt, S) {
      T += dt; Object.keys(hold).forEach(function (n) { if (hold[n] < T) delete hold[n]; });
      var amp = [0, 0.125, 1], fl = [0, 25, 50], f = scram ? 0.06 + 0.25 * Math.exp(-(T - scram) / 25) : 1, p = [0, 1, 2, 3, 4].map(function (n) { return n ? S.sw['pump-' + n + '-b'] || 0 : 0; });
      for (var n = 1; n < 5; n++) tgt['pump_amps_' + n] = base['pump_amps_' + n] * amp[p[n]]; tgt.loop_flow_stbd = (fl[p[3]] + fl[p[4]]) * 0.99; tgt.loop_flow_port = (fl[p[1]] + fl[p[2]]) * 1.01;
      ['power_nuclear', 'power_heat', 'pwr_ch8', 'pwr_ch9', 'pwr_ch10', 'dt_stbd', 'dt_port'].forEach(function (k) { tgt[k] = base[k] * f; }); ['sur_12', 'sur_34', 'sur_567'].forEach(function (k) { tgt[k] = scram ? -0.3 * Math.exp(-(T - scram) / 90) : 0; });
      tgt.cnt_567 = base.cnt_567 * (scram ? Math.max(1e-5, Math.pow(10, -(T - scram) / 80)) : 1);
      var sp = Math.max(0, ahead) / 0.83, rp = base.shaft_rpm * Math.sqrt(sp) - 75 * Math.sqrt(astern); tgt.shaft_rpm = Math.max(-115, Math.min(118, rp)); tgt.thr_ahead_pos = ahead * 100; tgt.thr_astern_pos = astern * 100;
      var load = 0.12 + 0.88 * Math.min(1.15, sp + astern * 0.5); ['stm_flow_stbd', 'stm_flow_port', 'stm_flow_total', 'fw_flow_stbd', 'fw_flow_port'].forEach(function (k) { tgt[k] = base[k] * load; });
      GROUPS.forEach(function (G, gi) { var m = 0, k, id, r; if (tgt['grp_' + G] == null) return; if (!scram && S.held && S.sw['grp-sel'] === gi) m = S.held * dt * 0.25; tgt['grp_' + G] = scram || fast ? 0 : Math.max(0, Math.min(58, tgt['grp_' + G] + m)); for (k = 1; k < 6; k++) { id = 'rod-' + G + k; if (tgt[id] == null) continue; r = S.sw['rodsw-' + G + k]; tgt[id] = scram || fast ? 0 : Math.max(0, Math.min(58, tgt[id] + m + (r === 0 ? -1 : r === 2 ? 1 : 0) * dt * 0.25)); } });
      if (tgt['rod-X'] != null && scram) tgt['rod-X'] = 0;
      var i = 0; Object.keys(tgt).forEach(function (k) { i++; var sc = q[k].sc, rod = /^(rod|grp)/.test(k), tau = rod ? 0.5 : /amps/.test(k) ? 0.8 : /power|pwr/.test(k) ? 1.2 : /flow|rpm/.test(k) ? 3 : 2, w = 0, t = tgt[k]; if (!rod && base[k] && t && !sc.log) w = (sc.max - sc.min) * 0.006 * (Math.sin(T * 0.21 + i * 1.7) + 0.6 * Math.sin(T * 0.077 + i * 2.9)); if (sc.log) t *= Math.pow(10, 0.03 * Math.sin(T * 0.3 + i)); if (/amps/.test(k)) w *= 0.3;
        v[k] += (t + w - v[k]) * Math.min(1, dt / tau); }); };
    this.step(0, { sw: { 'pump-1-b': 2, 'pump-2-b': 2, 'pump-3-b': 2, 'pump-4-b': 2 }, dem: {} });
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
