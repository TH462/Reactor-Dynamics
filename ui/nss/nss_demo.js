/* nss_demo.js: made up readings for the drawing. This is NOT a plant.
 * The page talks to it only through send, read, alarms and step (the contract is in COMPONENTS.md); the engine will take its place behind the same names.
 * raise, askScram, callOrder and reset are for the Demo menu alone. */
(function (root) {
  'use strict';
  var NSS = root.RD.nss, GROUPS = ['A', 'B', 'C', 'D', 'E'];
  /* readings without a gauge, for the data display: made up, as everything here */
  var MORE = { relief_line_temp: 128, letdown_temp: 108, seal_water_temp: 104, cooling_water_temp: 87, cont_dome_temp: 118, cont_lower_temp: 98, drain_well_fwd: 6, drain_well_aft: 5 };
  NSS.Demo = function () {
    var C = NSS.console, v = this.v = {}, tgt = {}, base = this.base = {}, q = {}, BY = {}, pos, valve, cut, hold, held, T = 0, scram, trip, disT, shut, fast, emerg, bridge, order, ahead, astern, revs;
    C.ITEMS.forEach(function (it) { BY[it.id] = it; (it.g || []).forEach(function (g) { if (g.sc && g.norm != null) { q[g.id] = g; v[g.id] = tgt[g.id] = base[g.id] = g.norm; } }); });
    var ORDERS = BY.telegraph ? BY.telegraph.pos : [];
    this.reset = function () { pos = {}; valve = {}; cut = {}; hold = {}; held = {}; scram = trip = disT = shut = fast = emerg = bridge = 0; order = 8; ahead = 0.83; astern = 0; revs = 1204377; C.ITEMS.forEach(function (i) { if (i.init >= 0) pos[i.id] = i.init; }); Object.keys(base).forEach(function (k) { v[k] = tgt[k] = base[k]; }); };
    this.reset();

    /* ---------- lamps: what is lit now, by number from the left (or the top) ---------- */
    function words(it) { return it.pos || it.parts.map(function (p) { return p.l; }); }
    var LAMP = { 'wrong-dir': function () { var o = order > 5 ? 1 : order < 3 ? -1 : 0, r = v.shaft_rpm; return (o > 0 && r < -5) || (o < 0 && r > 5) ? [0, 1] : []; }, 'bridge-scram': function () { return bridge ? [0] : []; },
      'pzr-lamps': function () { return [1, 2, 3, 4, 5].filter(function (n) { var p = pos['heater-' + n]; return p === 2 || (p === 1 && n < 3); }); }, 'iso-byp': function () { return pos['iso-bypass'] ? [0, 1, 2] : []; }, 'hv-12-l': function () { return [pos['hv-12']]; },
      'ahead-pos': function () { return [ahead > 0.01 ? 1 : 0]; }, 'astern-pos': function () { return [astern > 0.01 ? 1 : 0]; }, 'dump-l': function () { return [tgt['st-dump-m'] > 1 ? 1 : 0]; }, 'rod_single-l': function () { return pos['rod-sel'] ? [0] : []; }, 'rod-cut': function () { return [0, 1, 2, 3, 4].filter(function (k) { return cut[GROUPS[k]]; }); },
      'circ-l': function () { return [pos.circ]; }, 'cp-1-l': function () { return [pos['cond-1']]; }, 'cp-2-l': function () { return [pos['cond-2']]; }, 'vl-scoop': function () { return [pos['scoop-valve']]; }, 'vl-over': function () { return [pos.overboard]; }, 'vl-PR-2V': function () { return [tgt['st-pr2-m'] > 1 ? 1 : 0]; } };
    function lamps(it) { var m, f = it.follows, p = pos[it.id], id = it.id;
      if (LAMP[id]) return LAMP[id](); if (f) return f[1] === 'swap' ? [pos[f[0]] ? 0 : 1] : pos[f[0]] === f[1] ? [0] : [];
      if (/^dk-/.test(id)) return [emerg ? 1 : 0]; if ((m = /^charge-(\d)-l$/.exec(id))) return [2 - pos['charge-' + m[1]]]; if ((m = /^((?:cnt|sur)_\d+)-l$/.exec(id))) { p = pos[m[1] + '-b']; return [p >= 0 ? words(it).indexOf(words(BY[m[1] + '-b'])[p]) : 0]; }
      if ((m = /^rod-(\w+)-l$/.exec(id))) return v['rod-' + m[1]] == null ? [] : (v['rod-' + m[1]] < 0.5 ? [0] : v['rod-' + m[1]] > 57.5 ? [1] : []).concat(disT && T - disT < 240 ? [2] : []);
      if ((m = /^vl-(.+)$/.exec(id)) && valve[m[1]]) return [valve[m[1]] === 'OPEN' ? 1 : 0]; if (id === 'backflush') return ['PP-32V', 'PP-33V'].reduce(function (a, t, k) { return valve[t] === 'OPEN' ? a.concat(k) : a; }, []); if (id === 'backflush-2') return [];
      if (it.act === 'mom') return []; if (it.act === 'lamp') return it.on || (it.init >= 0 ? [it.init] : []);
      if (!(p >= 0)) return []; var L = it.parts.map(function (x, k) { return x.lamp && x.l === it.parts[p].l ? k : -1; }).filter(function (k) { return k >= 0; }); return L.length ? L : [p]; }

    /* ---------- the contract ---------- */
    this.read = function (id) { var m, it = BY[id]; if (id in v) return v[id]; if ((m = /^(bus_volts|shore_amps)_\d$/.exec(id))) return v[m[1]]; if (id === 'thr-ahead') return ahead * 100; if (id === 'thr-astern') return astern * 100; if (id === 'bridge_order') return ORDERS[order]; if (id === 'shaft_revs') return revs; if (id === 'ship_clock') return 8 * 3600 + T; if (id === 'display_power') return 1; if (MORE[id]) return MORE[id]; if (it && (it.kind === 'set' || it.kind === 'heaters')) return lamps(it); };
    /* numbers of the windows whose condition is true now */
    this.alarms = function () { var a = Object.keys(hold).map(Number); if (scram) a.push(68); if (fast) a.push(70); if (v.loop_flow_stbd < 42) a.push(52); if (v.loop_flow_port < 42) a.push(60); return a; };
    this.send = function (id, command, d) { var it = BY[id], p = it && (it.pos || it.parts) && d.position ? words(it).indexOf(d.position) : -1;
      if (command === 'throttle' && d.demand != null) { if (shut && d.demand > 0) return 'The throttle is held shut after a scram or fast insertion. Press THROTTLE VALVE RESET first.'; if (d.target === 'AHEAD') ahead = d.demand / 100; else astern = d.demand / 100; return; }
      if (d.demand != null) { tgt[id + '-m'] = d.demand; return; }
      if (command === 'channel_select' && d.position === 'HIGHER') pos[id] = -1; else if (p >= 0 && !it.spring && it.act !== 'tog') pos[id] = p;
      if (command === 'valve' && /^(OPEN|CLOSE)$/.test(d.position)) valve[d.target] = d.position;
      if (command === 'rod_lockout') { if (d.position === 'OUT') cut[d.target] = 1; else delete cut[d.target]; }
      if ((command === 'throttle' && d.down) || d.position === 'FAST CLOSE') { if (d.target === 'AHEAD') ahead = 0; else astern = 0; }
      if (id === 'rod-ctl-1' || id === 'rod-ctl-2') { held = {}; if (d.down) { if (id === 'rod-ctl-1' && pos['start-run']) return 'In RUN the desk does not move a single rod.'; held[d.target] = d.position === 'OUT' ? 1 : d.position === 'IN' ? -1 : 0; } return; }
      if (!d.down) return;
      if (command === 'scram') { scram = 1; trip = trip || T + 0.001; disT = T + 0.001; } if (command === 'fast_insert') fast = 1; if (command === 'scram' || command === 'fast_insert') { ahead = astern = 0; shut = 1; }
      if (command === 'scram_reset') scram = 0; if (command === 'fast_insert_stop') fast = 0; if (command === 'throttle_reset') shut = 0; if (command === 'emergency_cooling') emerg = 1; };
    this.step = function (dt) {
      T += dt; Object.keys(hold).forEach(function (n) { if (hold[n] < T) delete hold[n]; });
      var amp = [0, 0.125, 1], fl = [0, 25, 50], out = 0, full = 0, rate = [5, 10, 15][pos['rod-speed'] || 0] / 60, p = [0, 1, 2, 3, 4].map(function (n) { return pos['pump-' + n + '-b'] || 0; });
      GROUPS.forEach(function (G) { out += v['grp_' + G] || 0; full += base['grp_' + G] || 0; }); var in2 = Math.min(1, out / (full || 1)); if (trip && !scram && in2 > 0.5) trip = 0;
      var f = Math.min(trip ? 0.06 + 0.25 * Math.exp(-(T - trip) / 25) : 1, trip ? 1 : 0.06 + 0.94 * in2 * in2);
      /* the dial shows the winding its selector picks: the other one carries nothing */
      for (var n = 1; n < 5; n++) tgt['pump_amps_' + n] = p[n] && pos['amps-sel-' + n] === p[n] ? base['pump_amps_' + n] * amp[p[n]] : 0; tgt.loop_flow_stbd = (fl[p[3]] + fl[p[4]]) * 0.99; tgt.loop_flow_port = (fl[p[1]] + fl[p[2]]) * 1.01;
      ['power_nuclear', 'power_heat', 'pwr_ch8', 'pwr_ch9', 'pwr_ch10', 'dt_stbd', 'dt_port'].forEach(function (k) { tgt[k] = base[k] * f; }); ['sur_12', 'sur_34', 'sur_567'].forEach(function (k) { tgt[k] = trip ? -0.3 * Math.exp(-(T - trip) / 90) : 0; });
      tgt.cnt_567 = base.cnt_567 * (trip ? Math.max(1e-5, Math.pow(10, -(T - trip) / 80)) : f);
      var sp = Math.max(0, ahead) / 0.83, rp = base.shaft_rpm * Math.sqrt(sp) - 75 * Math.sqrt(astern); tgt.shaft_rpm = Math.max(-115, Math.min(118, rp)); tgt.thr_ahead_pos = ahead * 100; tgt.thr_astern_pos = astern * 100; revs += Math.abs(v.shaft_rpm) * dt / 60;
      var load = 0.12 + 0.88 * Math.min(1.15, sp + astern * 0.5); ['stm_flow_stbd', 'stm_flow_port', 'stm_flow_total', 'fw_flow_stbd', 'fw_flow_port'].forEach(function (k) { tgt[k] = base[k] * load; });
      /* a scram drops every rod; a fast insertion drives them, 58 in in about 4 minutes */
      function rod(k, m) { if (tgt[k] != null) tgt[k] = scram ? 0 : Math.max(0, Math.min(58, tgt[k] + (fast ? -58 / 240 * dt : m * rate * dt))); }
      GROUPS.forEach(function (G) { var m = cut[G] ? 0 : held[G] || 0, k, id; rod('grp_' + G, m); for (k = 1; k < 6; k++) { id = G + k; rod('rod-' + id, (m || held[id] || 0) + ((pos['rodsw-' + id] == null ? 1 : pos['rodsw-' + id]) - 1)); } }); rod('rod-X', (held.X || 0) + (pos['rodsw-X'] == null ? 0 : pos['rodsw-X'] - 1));
      var one = BY['rod-sel'] && pos['rod-sel'] ? 'rod-' + BY['rod-sel'].pos[pos['rod-sel']] : ''; tgt.rod_single = one ? tgt[one] : 0;
      if (fast && Object.keys(tgt).every(function (k) { return !/^rod-|^grp_/.test(k) || tgt[k] === 0; })) fast = 0;
      var i = 0; Object.keys(tgt).forEach(function (k) { i++; if (!q[k]) return; var sc = q[k].sc, rd = /^(rod|grp)/.test(k), tau = rd ? 0.5 : /amps/.test(k) ? 0.8 : /power|pwr/.test(k) ? 1.2 : /flow|rpm/.test(k) ? 3 : 2, w = 0, t = tgt[k]; if (!rd && base[k] && t && !sc.log) w = (sc.max - sc.min) * 0.006 * (Math.sin(T * 0.21 + i * 1.7) + 0.6 * Math.sin(T * 0.077 + i * 2.9)); if (sc.log) t *= Math.pow(10, 0.03 * Math.sin(T * 0.3 + i)); if (/amps/.test(k)) w *= t > 100 ? 0.3 : 0.05;
        v[k] += (t + w - v[k]) * Math.min(1, dt / tau); }); };

    /* ---------- the Demo menu ---------- */
    this.raise = function (n, sec) { hold[n] = T + sec; }; this.askScram = function () { bridge = !bridge; }; this.callOrder = function (o) { order = o; };
    this.step(0);
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
