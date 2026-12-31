/* nss_protection.js: scrams, cutouts and interlocks of the NS Savannah. NSS_ENGINE_SPEC 6; numbers in nss_data_protection.js.
 * It moves nothing. It is shown the plant, reads it through its own channels, and answers with signals; nss_whole.js acts on them.
 * Its channels are electric and are not the gauges: losing control air trips nothing here (spec 9), but it cuts the heaters out.
 *
 * step(state, dt, view) -> state.out. view: power (share of full), P_psig, hot_f [2], flow_gpm [2], oil_psig, level_in, air 0..1,
 *   drum_psig, cond_psig, pumps ['off' | 'half' | 'full' x 4], gates [{hot, cold} x 2], rods_drive, rods_safety (power there), dropped (a rod
 *   driven in by its own valve), fast_insert
 * out: scram, throttle_shut, no_withdrawal ('' or why), start_dk, pumps_off { index: why }, heaters_cut, dump_shut
 * order(state, id, value): mode start | run; logic single | coincidence; scram; scram_reset; throttle_reset; service {channel, on}
 * fault(state, channel, how): stuck | high | low | a number in its own unit | false
 * pumpRefused(state, index, speed, view): '' or a code */
(function (root) {
  'use strict';
  var D = root.RD.nss.data.protection, CH = Object.keys(D.CHANNELS), PU = D.PUMP;
  function truth(v, c) {
    switch (D.CHANNELS[c].sees) {
      case 'hot_1_f': return v.hot_f[0]; case 'hot_2_f': return v.hot_f[1];
      case 'dp_1': return v.flow_gpm[0] * Math.abs(v.flow_gpm[0]); case 'dp_2': return v.flow_gpm[1] * Math.abs(v.flow_gpm[1]);
      default: return v[D.CHANNELS[c].sees];
    }
  }
  function create(o) {
    o = o || {};
    var st = { t: 0, mode: o.mode || 'start', logic: o.logic || 'coincidence', lag: {}, reads: {}, rate: {}, out_of_service: {}, stuck: {}, in: {}, scram: null, throttle: false, manual: false,
      cold_s: [0, 0], gates: null, heaters_cut: false, dump_shut: false, dk: false, was_fast: false, out: null };
    st.out = answer(st, {}, '');
    return st;
  }
  function sight(st, dt, v) {
    CH.forEach(function (c) {
      var d = D.CHANNELS[c], x = truth(v, c), was = st.reads[c], y;
      if (d.lag_s) { st.lag[c] = x = st.lag[c] === undefined ? x : x + (st.lag[c] - x) * Math.exp(-dt / d.lag_s); }
      if (d.root) x = Math.sqrt(Math.max(0, x));
      if (d.air) x *= v.air;
      y = d.cps_per_fp ? Math.max(0, Math.min(1e5, x * d.cps_per_fp)) : Math.max(d.low, Math.min(d.high, x));
      if (st.stuck[c] !== undefined) y = st.stuck[c];
      st.reads[c] = y;
      /* rate, decades per minute, from the channel's own reading while it is on its scale */
      if (d.sees !== 'power') return;
      var lo = d.cps_per_fp ? 1 : d.low, hi = d.cps_per_fp ? 1e5 : d.high, on = was > lo && was < hi && y > lo && y < hi, r = on ? 60 * Math.log(y / was) / Math.LN10 / dt : 0;
      st.rate[c] = r + ((st.rate[c] || 0) - r) * Math.exp(-dt / D.RATE_LAG_S);
    });
  }
  /* one trip: its channels each with their own latch of set and clear, then the vote */
  function vote(st, T) {
    var n = 0, gone = 0, need = st.logic === 'single' && T.votes_single ? T.votes_single : T.votes;
    if (T.mode && T.mode !== st.mode) { T.channels.forEach(function (c) { delete st.in[T.id + c]; }); return false; }
    T.channels.forEach(function (c) {
      var k = T.id + c, x = T.rate ? st.rate[c] : st.reads[c], edge = T.set - T.dir * (st.in[k] ? T.back : 0);
      if (st.out_of_service[c]) { gone++; delete st.in[k]; return; }
      if (T.off_above !== undefined && st.reads[c] > T.off_above) { delete st.in[k]; return; }
      if (T.dir * (x - edge) > 0) { st.in[k] = true; n++; } else delete st.in[k];
    });
    return n >= (T.nuclear && gone ? 1 : need);
  }
  function step(st, dt, v) {
    var why = [], k, off = {};
    st.t += dt; sight(st, dt, v);
    D.TRIPS.forEach(function (T) { if (vote(st, T)) why.push(T.id); });
    var none = v.pumps.every(function (p) { return p === 'off'; }), full = v.pumps.some(function (p) { return p === 'full'; }), lost = none || (st.mode === 'run' && !full);
    if (lost) why.push('pump_monitor');
    if (!v.rods_drive || !v.rods_safety) why.push('rod_power');
    if (v.dropped) why.push('rod_scrammed');
    if (st.manual) why.push('manual');
    st.manual = false;
    if (why.length && !st.scram) st.scram = { t: st.t, first: why[0] };
    if (st.scram || (v.fast_insert && !st.was_fast)) st.throttle = true;
    st.was_fast = !!v.fast_insert;

    /* pumps already running */
    for (k = 0; k < 2; k++) {
      var on = v.pumps[2 * k] !== 'off' || v.pumps[2 * k + 1] !== 'off', g = v.gates[k], w = st.gates ? st.gates[k] : g, code = '';
      st.cold_s[k] = on && g.cold < PU.cold_open ? st.cold_s[k] + dt : 0;
      if (g.hot < PU.hot_open) code = 'hot_valve'; else if (st.cold_s[k] > PU.cold_s) code = 'cold_valve_late'; else if (g.hot < w.hot - 1e-9 || g.cold < w.cold - 1e-9) code = 'valve_closing';
      if (on && code) off[2 * k] = off[2 * k + 1] = code;
    }
    st.gates = v.gates.map(function (g) { return { hot: g.hot, cold: g.cold }; });
    st.heaters_cut = st.reads.level < D.CUTOUT.heaters_in + (st.heaters_cut ? D.CUTOUT.heaters_back_in : 0);
    st.dump_shut = st.reads.drum < D.CUTOUT.dump_drum_psig || st.reads.condenser > D.CUTOUT.dump_cond_psig;
    st.dk = lost; st.why = why;
    var up = st.scram ? 'scram' : !D.ROD.wait_channels.some(function (c) { return !st.out_of_service[c] && st.reads[c] >= D.ROD.counts; }) ? 'counts' : st.reads.pressure < D.ROD.lift_psig ? 'pressure' : '';
    return st.out = answer(st, off, up);
  }
  function answer(st, off, up) {
    return { scram: !!st.scram, first: st.scram ? st.scram.first : '', standing: (st.why || []).slice(), throttle_shut: st.throttle, no_withdrawal: up, start_dk: st.dk, pumps_off: off, heaters_cut: st.heaters_cut, dump_shut: st.dump_shut,
      mode: st.mode, logic: st.logic, reads: Object.assign({}, st.reads), rates: Object.assign({}, st.rate) };
  }

  function order(st, id, x) {
    if (id === 'mode') { if (x !== 'start' && x !== 'run') return 'position'; st.mode = x; return ''; }
    if (id === 'logic') { if (x !== 'single' && x !== 'coincidence') return 'position'; st.logic = x; return ''; }
    if (id === 'scram') { st.manual = true; return ''; }
    if (id === 'scram_reset') { if (st.manual || (st.why && st.why.length)) return 'still in: ' + (st.manual ? 'manual' : st.why.join(', ')); st.scram = null; return ''; }
    if (id === 'throttle_reset') { if (st.scram) return 'scram not reset'; st.throttle = false; return ''; }
    if (id === 'service') { if (!x || !D.CHANNELS.hasOwnProperty(x.channel)) return 'no such channel'; if (x.on) delete st.out_of_service[x.channel]; else st.out_of_service[x.channel] = true; return ''; }
    return 'no such order';
  }
  function fault(st, c, how) {
    if (!D.CHANNELS.hasOwnProperty(c)) return 'no such channel';
    var d = D.CHANNELS[c];
    if (how === false) delete st.stuck[c];
    else if (how === 'stuck') st.stuck[c] = st.reads[c];
    else if (how === 'high' || how === 'low') st.stuck[c] = d.cps_per_fp ? (how === 'high' ? 1e5 : 0) : d[how];
    else if (typeof how === 'number' && isFinite(how)) st.stuck[c] = how;
    else return 'how';
    return '';
  }
  /* i: 0..3; to: half | full | off. view also rods_bottomed, loop_f [2], core_f */
  function pumpRefused(st, i, to, v) {
    var k = i >> 1, now = v.pumps[i], mate = v.pumps[i ^ 1] !== 'off', g = v.gates[k];
    if (to === 'off') return '';
    if (g.hot < PU.hot_open) return 'hot_valve';
    if (to === 'full') { if (now === 'off' && !mate) return 'not_at_half'; return g.hot < PU.full_open || g.cold < PU.full_open ? 'valves_not_open' : ''; }
    if (mate || now !== 'off') return '';
    if (!v.rods_bottomed) return 'rods';
    if (g.cold > PU.cold_shut) return 'cold_valve_open';
    if (v.core_f < PU.waived_f && Math.abs(v.loop_f[k] - v.core_f) > PU.within_f) return 'loop_temperature';
    return '';
  }
  root.RD.nss.protection = { create: create, step: step, order: order, fault: fault, pumpRefused: pumpRefused };
})(typeof globalThis !== 'undefined' ? globalThis : this);
