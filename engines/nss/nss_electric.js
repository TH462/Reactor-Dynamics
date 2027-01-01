/* nss_electric.js: the NS Savannah's electric plant: generators, buses, transfer switches, motors, batteries. NSS_ENGINE_SPEC 5.9.
 * kW, volts, s. Index 0 is section 1 (starboard) or machine 1, index 1 section 2 (port) or machine 2.
 *
 * ONE GRID. Relays, switches and books move only on ticks of 0.1 s, counted from the start of the state, whatever step the
 * caller takes: so 0.02, 0.1 and 0.5 s give the same answer. Between ticks the last answer stands, at most 0.1 s old.
 * VOLTAGE. While the machines on a bus can carry it, it is at 450. When they cannot, every load draws as volts squared and the
 * volts fall until the machines give just what is drawn: overload shows as low voltage, and the relays see it.
 * BOOKS. What the machines give is worked out from their ratings, what the loads take is added up load by load. The two are
 * compared on every live bus at every tick (books.worst_kW).
 * SWITCHES. sw[id] is where the operator left the switch. Losing power never moves it; it only stops the motor.
 * Relays are data (nss_data_services.js: RELAY, SIGNALS). Each reads its own sensor, which can fail (sense(), fail()). */
(function (root) {
  'use strict';
  var RD = root.RD || {}, D = RD.nss && RD.nss.data && RD.nss.data.services;
  if (!D) throw new Error('nss_electric: load nss_data_services first');
  var G = D.GENERATORS, R = D.RELAY, V = D.VOLTS, VT = D.VITAL, FN = D.FINAL, C = D.CONV, H = D.TICK_S;
  var MIDS = Object.keys(D.MOTORS), HIDS = Object.keys(D.HEATERS), KIDS = Object.keys(D.BLOCKS), BIDS = Object.keys(D.BOARDS);
  var EPS = 1e-9;
  /* names used at every tick, made once */
  var TGN = ['tg_1', 'tg_2'], DGN = ['dg_1', 'dg_2'], BUSN = ['bus_1', 'bus_2'], ACDC = ['acdc_1', 'acdc_2'], HN = HIDS.map(function (b) { return 'heater_' + b; });
  var MOVE = BIDS.filter(function (b) { return D.BOARDS[b].feed.length > 1; }), MOVEN = MOVE.map(function (b) { return 'board_' + b; });
  /* the sensors, spec 3.4 item 8: under_ diesel start and load shedding; edg_ start of the emergency diesel; dead_bus_ a diesel's closing
   * relay; over_, reverse_ of each machine; exhaust_tg_ its back pressure trip; starter_<pump>, starter_machinery_1, _2 the undervoltage release of the starters that wait for a hand; transfer_<board>_1, _2 its normal and other feed (EM: port A, starboard B, diesel) */
  function pair(n) { return [n + '_1', n + '_2']; }
  var UNDER = pair('under'), EDGV = pair('edg'), DEADV = pair('dead_bus'), OTG = pair('over_tg'), ODG = pair('over_dg'), REV = pair('reverse'), EXH = pair('exhaust_tg');
  var MOVES = MOVE.map(function (b) { return pair('transfer_' + b); }), EMS = pair('transfer_EM').concat('transfer_EM_3'), SCALE = {};
  function scale(kind, list) { list.forEach(function (n) { SCALE[n] = D.SENSORS[kind]; }); }
  scale('volts', UNDER.concat(EDGV, DEADV, EMS)); MOVES.forEach(function (m) { scale('volts', m); }); scale('amps', OTG.concat(ODG, 'over_edg', 'over_shore'));
  scale('volts', Object.keys(D.NO_RESTART).concat(KIDS.filter(function (b) { return D.BLOCKS[b].restart === false; })).map(function (m) { return 'starter_' + m; })); scale('power', REV); scale('exhaust', EXH); scale('final', ['transfer_final']);
  scale('control_air', ['switch_NI-P1', 'switch_NI-P2']); scale('start_air', ['switch_SA-P1', 'switch_SA-P2']); scale('water', ['CW-29V']);

  /* what a device sees. undefined: a dead sensor, and the device does nothing */
  function sense(st, name, truth) {
    var f = st.sensors[name]; if (!f) return truth;
    if (f.mode === 'stuck') { if (f.at === undefined) f.at = truth; return f.at; }
    return f.mode === 'dead' ? undefined : f.at;
  }
  /* fail(st, sensor, 'stuck' | 'high' | 'low' | 'dead' | number | false). '' or why it was refused */
  function fail(st, name, how) {
    var s = SCALE[name]; if (!s) return 'unknown sensor';
    if (how === false || how === undefined || how === null) { delete st.sensors[name]; return ''; }
    if (typeof how === 'number' && isFinite(how)) st.sensors[name] = { mode: 'value', at: how };
    else if (how === 'high' || how === 'low') st.sensors[name] = { mode: how, at: s[how === 'high' ? 1 : 0] };
    else if (how === 'stuck' || how === 'dead') st.sensors[name] = { mode: how };
    else return 'how';
    return '';
  }

  function machine() { return { on: false, speed: 0, closed: false, tripped: '', over: 0, over_s: 0, rev_s: 0, kW: 0, max_kW: 0 }; }
  function diesel() { return { mode: 'auto', on: false, call: false, run_s: 0, sync_s: 0, want: false, closed: false, since_s: 0, tripped: '', over: 0, kW: 0, starts: 0, why: '' }; }

  /* create({ sources: 'tg' | 'dg' | 'shore' | 'none', switches: {id: position}, heaters: {bank: 0..1}, scram: true if one stands at
   * the start, so that it is no new signal }) */
  function create(o) {
    o = o || {};
    var src = o.sources || 'tg', st = {
      t: 0, ticks: 0, V: [0, 0], V_em: 0, tie: { closed: true }, tg: [machine(), machine()], dg: [diesel(), diesel()],
      edg: { mode: 'auto', on: false, run_s: 0, closed: false, tripped: '', over: 0, kW: 0 }, shore: { closed: false, over: 0, kW: 0 },
      em: { prefer: 0, at: 0, lost_s: 0, back_s: 0 },         /* at: 0, 1 main sections (breakers 52-A, 52-B), 2 its diesel (52-C) */
      boards: {}, sw: {}, pos: {}, dropped: {}, in: {}, heaters: {}, shed: false, was: { scram: !!o.scram }, out: {}, sensors: {}, under_s: [0, 0], sag_s: {}, both_s: 0,
      vital_live: true, final_live: true, dcac: [true, true], acdc: [true, true], vital_kWh: 0, final_kWh: FN.battery_kWh, final_battery: false,
      take_home: 0, faults: {}, kW: {}, root: {}, ledger: { made_kWh: 0, used_kWh: 0 }, books: { worst_kW: 0, now_kW: 0 }
    };
    st.vital_kWh = vitalCap();
    BIDS.forEach(function (b) { if (D.BOARDS[b].feed.length > 1) st.boards[b] = { at: 0, auto: D.BOARDS[b].auto, lost_s: 0, back_s: 0 }; });
    MIDS.forEach(function (m) { st.sw[m] = (o.switches || {})[m] || 'off'; st.in[m] = true; });
    HIDS.forEach(function (b) { st.heaters[b] = (o.heaters || {})[b] || 0; });
    if (src === 'tg') st.tg.forEach(function (g) { g.on = true; g.speed = 1; g.closed = true; });
    if (src === 'dg') st.dg.forEach(function (g) { g.on = g.call = g.want = g.closed = true; g.run_s = g.since_s = 1e3; });
    if (src === 'shore') st.shore.closed = true;
    if (src !== 'none') { st.V = [V.bus, V.bus]; st.V_em = V.bus; }
    else { MIDS.forEach(function (m) { st.in[m] = false; }); st.dg.forEach(function (g) { g.mode = 'manual'; }); st.edg.mode = 'manual'; }
    st.shed = src === 'dg' || src === 'shore' || src === 'none';
    return st;
  }

  /* ---------------------------------------------------------------- orders. Returns '' or why it was refused */
  function order(st, id, pos) {
    var k, g;
    if (D.MOTORS[id]) {
      if (['off', 'on', 'half', 'full', 'auto'].indexOf(pos) < 0) return 'position';
      if ((pos === 'half' || pos === 'on') && !speeds(id)[pos]) return 'position';
      if (pos === 'full' && !speeds(id).full) return 'position';
      st.sw[id] = pos; delete st.dropped[id]; return '';
    }
    k = +/\d?$/.exec(id)[0] - 1;
    switch (id) {
      case 'tg_1': case 'tg_2':                       /* steam to the set: start | stop. start also resets a trip */
        g = st.tg[k];
        if (pos === 'start') { g.on = true; g.tripped = ''; g.over = 0; } else { g.on = false; g.closed = false; }
        return '';
      case 'tg_breaker_1': case 'tg_breaker_2':
        g = st.tg[k];
        if (pos !== 'close') { g.closed = false; return ''; }
        if (g.speed < 0.98) return 'not up to speed';
        if (st.shore.closed) return 'shore power is on';
        if (faulted(st, k)) return 'bus fault';
        g.closed = true; g.rev_s = 0; return '';
      case 'dg_1': case 'dg_2':                       /* auto | manual | start | stop | close | open | reset (clears a trip, starts nothing) */
        g = st.dg[k];
        if (pos === 'auto') { g.mode = 'auto'; g.tripped = ''; } else if (pos === 'manual') { g.mode = 'manual'; g.call = false; }
        else if (pos === 'start') { g.call = true; g.tripped = ''; g.over = 0; }
        else if (pos === 'stop') { g.mode = 'manual'; g.call = g.on = g.want = g.closed = false; if (st.take_home === k + 1) st.take_home = 0; }
        else if (pos === 'reset') { g.tripped = ''; g.over = 0; }
        else if (pos === 'close') { if (!g.on) return 'not running'; if (st.take_home === k + 1) return 'on the take-home motor'; g.want = true; }
        else if (pos === 'open') { g.want = g.closed = false; } else return 'position';
        return '';
      case 'edg': g = st.edg;
        if (pos === 'auto') { g.mode = 'auto'; g.tripped = ''; } else if (pos === 'start') { g.on = true; g.tripped = ''; g.over = 0; }
        else if (pos === 'stop') { g.mode = 'manual'; g.on = g.closed = false; g.run_s = 0; } else return 'position';
        return '';
      case 'tie':                                     /* close | open. Open by hand drops no loads (FSR p 102). By itself it opens only on a fault */
        if (pos === 'open') { st.tie.closed = false; return ''; }
        if (faulted(st, 0) || faulted(st, 1)) return 'bus fault';
        if (st.shore.closed && machinesOn(st)) return 'shore power is on';
        st.tie.closed = true; return '';
      case 'shore_power':
        if (pos !== 'on') { st.shore.closed = false; return ''; }
        if (machinesOn(st)) return 'a generator is on the bus';     /* [estimate]: the ship has no gear to run in step with the shore */
        if (faulted(st, 0)) return 'bus fault';
        st.shore.closed = true; st.shore.over = 0; return '';
      case 'shed_load':
        if (pos === 'shed') { st.shed = true; return ''; }
        if (st.under_s[0] > 0 || st.under_s[1] > 0 || st.V[0] < R.under_V || st.V[1] < R.under_V) return 'a main section is dead or low';   /* its relay would drop them again */
        st.shed = false; return '';
      case 'machinery_1': case 'machinery_2':         /* small auxiliaries, BLOCKS: on | off */
        if (pos !== 'on') { st.out[id] = true; return ''; }
        if (!has(st, D.BLOCKS[id].board)) return 'no power';
        delete st.out[id]; return '';
      case 'take_home':                               /* off | diesel1 | diesel2 */
        k = pos === 'diesel1' ? 1 : pos === 'diesel2' ? 2 : 0;
        if (k && !st.dg[k - 1].on) return 'diesel not running';
        if (k) { st.dg[k - 1].closed = false; st.dg[k - 1].want = false; }    /* interlock, FIG: one diesel, one place */
        st.take_home = k; return '';
      case 'emergency_board_select': if (pos !== 'A' && pos !== 'B') return 'position'; st.em.prefer = pos === 'A' ? 0 : 1; return '';
      case 'acdc_1': case 'acdc_2': st.acdc[k] = pos === 'on'; return '';
      case 'dcac_1': case 'dcac_2': st.dcac[k] = pos === 'on'; return '';
    }
    if (/^board_/.test(id) && st.boards[id.slice(6)]) {             /* board_F2: normal | alternate | auto */
      g = st.boards[id.slice(6)];
      if (pos === 'auto') { if (!D.BOARDS[id.slice(6)].auto) return 'by hand only'; g.auto = true; return ''; }
      g.auto = false; g.at = pos === 'alternate' ? 1 : 0; return '';
    }
    if (/^heater_/.test(id) && D.HEATERS[id.slice(7)]) { st.heaters[id.slice(7)] = Math.max(0, Math.min(1, +pos || 0)); return ''; }
    return 'unknown';
  }
  function speeds(id) {
    var m = D.MOTORS[id];
    if (m.half) return { half: m.kW_half, full: m.kW };
    var f = m.hp * C.hp / D.EFF;
    return m.hp_half ? { half: m.hp_half * C.hp / D.EFF, full: f } : { on: f };
  }
  var SPEEDS = {}; MIDS.forEach(function (id) { SPEEDS[id] = speeds(id); });
  function machinesOn(st) { return st.tg[0].closed || st.tg[1].closed || st.dg[0].closed || st.dg[1].closed; }
  /* faults: bus_1, bus_2, tie (a fault in the tie's own section takes both, EOP 2 D c), tg_1, tg_2, dg_1, dg_2, edg,
   * board_A1 .. (that transfer switch sticks), dcac_1, dcac_2, acdc_1, acdc_2, f_bus, motor ids */
  function known(id) { return !!D.MOTORS[id] || TGN.concat(DGN, BUSN, ACDC, MOVEN, 'dcac_1', 'dcac_2', 'tie', 'edg', 'f_bus').indexOf(id) >= 0; }
  function faulted(st, k) { return !!(st.faults[BUSN[k]] || st.faults.tie); }

  /* where a motor should run now: '' or a speed. auto: runs when called (its pressure switch, or the module that owns it) */
  function wanted(st, id, calls) {
    var p = st.sw[id];
    if (p === 'auto') { p = calls && calls[id]; if (p && !SPEEDS[id][p]) p = SPEEDS[id].on ? 'on' : 'half'; }
    return !p || p === 'off' || st.faults[id] ? '' : p;
  }
  function boardOf(id, pos) { var m = D.MOTORS[id]; return m.board || m[pos]; }

  /* which live thing feeds a board: 0, 1 main sections, 2 the emergency diesel */
  function emRoot(st) { return st.em.at; }
  function rootOf(st, b) {
    var f = D.BOARDS[b].feed, s = st.boards[b], x = f[s ? s.at : 0];
    return x === 'E' ? emRoot(st) : x - 1;
  }

  /* ---------------------------------------------------------------- one tick */
  /* dr: steam_mpa: pressure at the turbine generators; tg_trip: [reason or '', ..] low oil, overspeed;
   * tg_exhaust_psig: pressure behind each set, for its back pressure trip; tg_can_kW: what steam can make of it now; scram: true while in;
   * emergency_cooling: its actuator also starts the emergency diesel (EOP 4 B6); start_air: true if the bottles can turn a diesel over;
   * calls: {motor: speed or true} for switches on auto; load: {motor or block: share of its normal power}; take_home: 0..1 load */
  function tick(st, dr) {
    var i, k, g, act = false, x, load = dr.load || {}, Pg = dr.steam_mpa !== undefined ? D.toPsig(dr.steam_mpa) : G.tg.full_psig;

    /* Signals. Each machine and each section has its own, so one that stands hides no other. signal: acts when it comes in */
    function raise(kind) { if (D.SIGNALS[kind]) act = true; }
    function signal(key, kind, on) { if (on && !st.was[key]) raise(kind); st.was[key] = on; }

    /* relays look at the last tick */
    for (k = 0; k < 2; k++) {
      st.under_s[k] = sense(st, UNDER[k], st.V[k]) < R.under_V ? st.under_s[k] + H : 0;
      if (st.under_s[k] > R.under_s - EPS) raise('undervoltage');      /* asks for as long as it lasts */
    }
    st.both_s = sense(st, EDGV[0], st.V[0]) < R.under_V && sense(st, EDGV[1], st.V[1]) < R.under_V ? st.both_s + H : 0;

    /* faults open breakers */
    for (k = 0; k < 2; k++) if (faulted(st, k)) {
      st.tie.closed = false; if (st.tg[k].closed) { st.tg[k].closed = false; st.tg[k].tripped = 'bus fault'; raise('tg_trip'); }
      st.dg[k].closed = false; if (k === 0) st.shore.closed = false;
    }

    if (dr.shore === false) st.shore.closed = false;                  /* the cable is dead or gone */

    /* turbine generators */
    for (k = 0; k < 2; k++) {
      g = st.tg[k];
      var why = st.faults[TGN[k]] ? 'fault' : (dr.tg_trip && dr.tg_trip[k]) || '';
      if (!why && g.on && dr.tg_exhaust_psig && sense(st, EXH[k], dr.tg_exhaust_psig[k]) > R.exhaust_trip_psig) why = 'back pressure';
      var share = sense(st, OTG[k], amps(g.kW / G.tg.kW, st.V[k])) || 0;
      g.over_s = share > R.over_share + EPS ? g.over_s + H : 0;
      g.over = Math.max(0, g.over + (share - R.trip_share) * H); if (share < 1) g.over = 0;
      if (g.over > R.trip_sum) why = why || 'overload';
      if (g.rev_s > R.reverse_s - EPS) { why = why || 'reverse power'; raise('tg_reverse'); }
      signal(OTG[k], 'tg_overcurrent', g.over_s > R.over_s - EPS);
      if (why && (g.closed || g.on)) { g.tripped = why; g.on = false; g.closed = false; g.rev_s = 0; raise('tg_trip'); }
      g.max_kW = Pg < G.tg.least_psig ? 0 : Math.min(G.tg.most, G.tg.overload * (Pg + C.atm_psi) / (G.tg.full_psig + C.atm_psi)) * G.tg.kW;
      if (dr.tg_can_kW) g.max_kW = Math.min(g.max_kW, dr.tg_can_kW[k]);
      g.speed = g.on && g.max_kW > 0 ? Math.min(1, g.speed + H / G.tg.runup_s) : g.closed ? g.speed : Math.max(0, g.speed - H / G.tg.coast_s);
    }
    signal('scram', 'scram', !!dr.scram);
    /* a diesel in manual does not hear them */
    if (act) { st.shed = true; st.dg.forEach(function (d) { if (d.mode === 'auto' && !d.tripped) d.call = true; }); }

    /* auxiliary diesels: start needs air and either control supply (FSR p 102) */
    var ctl = st.vital_live !== false || st.final_live !== false;
    for (k = 0; k < 2; k++) {
      g = st.dg[k];
      var dead = sense(st, DEADV[k], st.V[k]);                       /* looked at every tick, or 'stuck' would hold what it read much later */
      if (g.over > R.trip_sum) { g.tripped = 'overload'; g.over = 0; }
      if (g.tripped || (g.on && st.faults[DGN[k]])) { g.on = g.closed = g.call = g.want = false; if (st.take_home === k + 1) st.take_home = 0; }
      if (g.call && !g.on) {
        g.why = st.faults[DGN[k]] ? 'fault' : dr.start_air === false ? 'no start air' : !ctl ? 'no control power' : '';
        if (!g.why) { g.on = true; g.run_s = 0; g.sync_s = 0; g.starts++; if (g.mode === 'auto') g.want = true; }
      }
      if (!g.on) { g.run_s = g.since_s = 0; if (st.take_home === k + 1) st.take_home = 0; continue; }
      g.run_s += H; g.since_s = g.closed ? g.since_s + H : 0;
      if (g.call && g.mode === 'auto' && st.take_home !== k + 1) g.want = true;
      if (!g.want || g.closed || g.run_s < G.dg.dead_bus_s - EPS || faulted(st, k)) continue;
      var j = 1 - k, near = st.tie.closed && st.dg[j].closed;
      if (dead === undefined) continue;                               /* a relay that sees nothing closes nothing */
      if (dead < 1 && !near) g.closed = true;                       /* dead bus: nothing to match */
      else if (st.shore.closed && (k === 0 || st.tie.closed)) continue;
      else if (near ? st.dg[j].since_s > G.dg.second_s - EPS : g.run_s > G.dg.live_bus_s - EPS || (g.sync_s += H) > G.dg.live_bus_s - G.dg.dead_bus_s) g.closed = true;
      if (g.closed) g.since_s = 0;
    }

    /* emergency diesel */
    g = st.edg;
    if (g.over > R.trip_sum) { g.tripped = 'overload'; g.over = 0; }
    if (g.tripped || st.faults.edg) { g.on = false; }
    else if (g.mode === 'auto' && (st.both_s > R.under_s - EPS || dr.emergency_cooling)) g.on = true;
    g.run_s = g.on ? g.run_s + H : 0;

    /* what each section can have now, then the switches that choose between them */
    var live = supply(st);
    transferEmergency(st, live);
    var ready = [live[0], live[1], st.em.at === 2 ? st.edg.closed : live[st.em.at]];
    MOVE.forEach(function (b, n) {
      var s = st.boards[b], f = D.BOARDS[b].feed;
      if (!s.auto || st.faults[MOVEN[n]]) return;
      function volts(x) { return x === 'E' ? (ready[2] ? st.V_em : 0) : ready[x - 1] ? st.V[x - 1] : 0; }
      var v0 = sense(st, MOVES[n][0], volts(f[0])), v1 = sense(st, MOVES[n][1], volts(f[1])), ok0 = v0 > R.under_V, ok1 = v1 > R.under_V;
      if (v0 === undefined || v1 === undefined) return;
      if (s.at === 0) { s.lost_s = ok0 ? 0 : s.lost_s + H; if (s.lost_s > R.transfer_s - EPS && ok1) { s.at = 1; s.lost_s = s.back_s = 0; } }
      else { s.back_s = ok0 ? s.back_s + H : 0; s.lost_s = ok1 ? 0 : s.lost_s + H;
        if (s.back_s > R.return_s - EPS || (ok0 && s.lost_s > R.transfer_s - EPS)) { s.at = 0; s.lost_s = s.back_s = 0; } }
    });

    /* loads at 450 V, by the thing that feeds them in the end */
    var list = [], P = st.kW, root = st.root;        /* kW taken, and what feeds it: 0, 1, 2, or -1 while switched off */
    P.acdc_1 = P.acdc_2 = P.final_bus = P.final_charger = 0;
    var lastV = [st.V[0], st.V[1], st.edg.closed ? st.V_em : 0], can = [live[0], live[1], st.edg.closed];
    function put(id, b, kW) { var r = rootOf(st, b); root[id] = r; if (can[r] && kW > 0) list.push([id, r, kW]); else P[id] = 0; }
    function sagged(id, on, v) {                                       /* undervoltage release: low for starter_s, it lets go */
      st.sag_s[id] = on && sense(st, 'starter_' + id, v) < R.starter_V ? (st.sag_s[id] || 0) + H : 0;
      return st.sag_s[id] > R.starter_s - EPS;
    }
    MIDS.forEach(function (id) {
      var pos = wanted(st, id, dr.calls), full = pos === 'full' && D.NO_RESTART[id];
      st.pos[id] = pos;
      if (!pos) { st.in[id] = false; P[id] = 0; root[id] = -1; return; }
      var r = rootOf(st, boardOf(id, pos)), v = can[r] ? lastV[r] : 0;
      if (D.NO_RESTART[id] && sagged(id, full && st.in[id], v)) { st.dropped[id] = true; st.in[id] = false; }
      if (st.in[id] ? v < V.contactor_out : v < V.contactor_in) { if (full && (st.in[id] || v < V.contactor_out)) st.dropped[id] = true; st.in[id] = false; }
      else if (!(full && st.dropped[id])) st.in[id] = true;
      put(id, boardOf(id, pos), st.in[id] ? SPEEDS[id][pos] * (load[id] === undefined ? 1 : load[id]) : 0);
    });
    HIDS.forEach(function (b, n) { put(HN[n], D.HEATERS[b].board, D.HEATERS[b].kW * st.heaters[b] * (load[HN[n]] === undefined ? 1 : load[HN[n]])); });
    KIDS.forEach(function (b) {
      var B = D.BLOCKS[b], r = rootOf(st, B.board); if (B.restart === false && (sagged(b, !st.out[b], can[r] ? lastV[r] : 0) || !(can[r] && lastV[r] >= V.contactor_out))) st.out[b] = true;
      put(b, B.board, (B.shed && st.shed) || st.out[b] ? 0 : B.kW * (load[b] === undefined ? 1 : load[b]));
    });

    /* instrument supply: two sets from the mains to direct current with the battery on it, two sets back to 120 V */
    var acOut = [st.dcac[0] && !st.faults.dcac_1, st.dcac[1] && !st.faults.dcac_2];
    var setIn = [0, 1].filter(function (n) { return st.acdc[n] && !st.faults[ACDC[n]] && can[n] && lastV[n] > V.contactor_out; });
    var dcAlive = setIn.length > 0 || st.vital_kWh > 1e-6;
    var dcLoad = dcAlive ? VT.dc_load_kW + (acOut[0] || acOut[1] ? VT.ac_load_kW / VT.eff : 0) : 0;
    var room = (vitalCap() - st.vital_kWh) / VT.charge_eff * 3600 / H, chg = setIn.length ? Math.max(0, Math.min(VT.charge_kW, room, setIn.length * VT.acdc_kW - dcLoad)) : 0;
    setIn.forEach(function (n) { put(ACDC[n], n ? 'S2' : 'S1', (dcLoad + chg) / setIn.length / VT.eff); });

    /* final bus: emergency light and talk, alternating current from the switchboard or the ship's emergency battery */
    var er = emRoot(st), emV = (can[er] ? lastV[er] : 0) * V.final / V.bus;
    x = sense(st, 'transfer_final', emV); if (x < R.final_down_V) st.final_battery = true; else if (x > R.final_up_V) st.final_battery = false;
    var fchg = st.final_battery ? 0 : Math.max(0, Math.min(FN.charge_kW, (FN.battery_kWh - st.final_kWh) / FN.charge_eff * 3600 / H));
    if (!st.final_battery) { put('final_bus', 'EM', FN.load_kW); put('final_charger', 'EM', fchg); }

    /* solve the main sections, joined or apart, and the emergency diesel */
    var tied = st.tie.closed, volts = [0, 0, 0], miss = 0, made = 0, used = 0;
    st.tg.forEach(function (x) { x.kW = 0; }); st.dg.forEach(function (x) { x.kW = 0; }); st.edg.kW = st.shore.kW = 0;
    (tied ? [[0, 1]] : [[0], [1]]).concat([[2]]).forEach(function (part) {
      var src = [], ask = 0, motoring = 0, n;
      part.forEach(function (r) {
        if (r === 2) { if (st.edg.closed) src.push([st.edg, G.edg.kW, G.edg.kW * G.edg.most]); return; }
        if (st.tg[r].closed) src.push([st.tg[r], G.tg.kW, st.tg[r].max_kW]);
        if (st.dg[r].closed) src.push([st.dg[r], G.dg.kW, G.dg.kW * G.dg.most]);
        if (r === 0 && st.shore.closed) src.push([st.shore, G.shore.kW, G.shore.kW * G.shore.most]);
      });
      if (!src.length) return;
      list.forEach(function (l) { if (part.indexOf(l[1]) >= 0) ask += l[2]; });
      src.forEach(function (s) { if (s[2] <= 0) motoring += G.tg.motoring_kW; });
      var most = src.reduce(function (a, s) { return a + s[2]; }, 0), D450 = ask + motoring;
      var f = most <= 0 ? 0 : D450 > most ? most / D450 : 1, give = Math.min(D450, most), left = give, open = src.slice(), again = true;
      part.forEach(function (r) { volts[r] = V.bus * Math.sqrt(f); });
      while (again && open.length) {                                   /* machines share by rating; one at its limit stays there */
        again = false; var rate = open.reduce(function (a, s) { return a + s[1]; }, 0), lam = rate > 0 ? left / rate : 0;
        for (n = open.length - 1; n >= 0; n--) if (open[n][1] * lam > open[n][2]) { open[n][0].kW = open[n][2]; left -= open[n][2]; open.splice(n, 1); again = true; break; }
      }
      open.forEach(function (s) { s[0].kW = s[1] * lam; });
      src.forEach(function (s) { if (s[2] <= 0) s[0].kW = -G.tg.motoring_kW * f; });
      var got = src.reduce(function (a, s) { return a + s[0].kW; }, 0), took = 0;
      list.forEach(function (l) { if (part.indexOf(l[1]) >= 0) { P[l[0]] = l[2] * f; took += P[l[0]]; } });
      miss = Math.max(miss, Math.abs(got - took)); made += got; used += took;
    });
    st.V = [volts[0], volts[1]];
    st.V_em = st.em.at === 2 ? volts[2] : st.V[st.em.at];
    /* the take-home motor hangs on its diesel ahead of the bus breaker */
    var th = st.take_home ? st.dg[st.take_home - 1] : null, thk = 0;
    if (th && th.on && th.run_s > G.dg.dead_bus_s - EPS) { thk = Math.min(D.TAKE_HOME.kW * Math.max(0, Math.min(1, dr.take_home || 0)), G.dg.kW * G.dg.most); th.kW = thk; made += thk; used += thk; }
    P.take_home = thk;

    /* overload and reverse power counters read what just flowed */
    st.dg.forEach(function (x, n) { var s = sense(st, ODG[n], amps(x.kW / G.dg.kW, st.take_home === n + 1 ? V.bus : st.V[n])) || 0; x.over = s < 1 ? 0 : Math.max(0, x.over + (s - R.trip_share) * H); });
    g = st.edg; k = sense(st, 'over_edg', amps(g.kW / G.edg.kW, st.V_em)) || 0; g.over = k < 1 ? 0 : Math.max(0, g.over + (k - R.trip_share) * H);
    g = st.shore; k = sense(st, 'over_shore', amps(g.kW / G.shore.kW, st.V[0])) || 0; g.over = k < 1 ? 0 : g.over + Math.max(0, k - R.trip_share) * H; if (g.over > R.trip_sum) g.closed = false;
    st.tg.forEach(function (x, n) {                 /* a set without steam is driven by the bus, as a share of its rating */
      x.rev_s = x.closed && sense(st, REV[n], (x.max_kW <= 0 ? -G.tg.motoring_kW : x.kW) / G.tg.kW) < 0 ? x.rev_s + H : 0;
    });

    /* batteries: what the sets gave less what was taken */
    var toDC = setIn.reduce(function (a, n) { return a + (P[ACDC[n]] || 0); }, 0) * VT.eff, b0 = st.vital_kWh, f0 = st.final_kWh, net = toDC - dcLoad;
    st.vital_kWh = Math.max(0, Math.min(vitalCap(), b0 + (net > 0 ? net * VT.charge_eff : net) * H / 3600));
    if (st.final_battery) st.final_kWh = Math.max(0, f0 - FN.load_kW * H / 3600);
    else st.final_kWh = Math.min(FN.battery_kWh, f0 + (P.final_charger || 0) * FN.charge_eff * H / 3600);
    st.vital_dc_V = setIn.length && toDC > 0 ? V.dc : st.vital_kWh > 1e-6 ? VT.empty_V + (V.dc - VT.empty_V) * st.vital_kWh / vitalCap() : 0;
    st.vital_battery = net < -1e-6 && st.vital_dc_V > 0;
    st.vital_live = st.vital_dc_V > 0 && (acOut[0] || acOut[1]);
    st.final_live = st.final_battery ? st.final_kWh > 1e-6 : st.V_em * V.final / V.bus > R.final_down_V;
    st.ledger.made_kWh += made * H / 3600; st.ledger.used_kWh += used * H / 3600;
    st.books.now_kW = miss; st.books.worst_kW = Math.max(st.books.worst_kW, miss);
    st.t += H; st.ticks++;
  }
  /* Overload relays read current: at low volts the same power is more of it. share: of the rating, at 450 V */
  function amps(share, v) { return v > 1 ? share * V.bus / v : 0; }
  function vitalCap() { return (VT.dc_load_kW + VT.ac_load_kW / VT.eff) * VT.battery_s / 3600; }

  /* is there a machine that can hold each main section */
  function supply(st) {
    var own = [0, 1].map(function (k) { return (st.tg[k].closed && st.tg[k].max_kW > 0) || st.dg[k].closed || (k === 0 && st.shore.closed); });
    if (st.tie.closed) own[0] = own[1] = own[0] || own[1];
    return own.map(function (x, k) { return x && !faulted(st, k); });
  }
  /* Emergency switchboard: the chosen section, the other, then its own diesel, and back again as power returns (RST p 67). One
   * breaker of the three at a time. */
  function transferEmergency(st, live) {
    var e = st.em, p = e.prefer, up = st.edg.on && st.edg.run_s > G.edg.ready_s - EPS;
    var see = [live[0] ? st.V[0] : 0, live[1] ? st.V[1] : 0, up ? V.bus : 0].map(function (v, n) { return sense(st, EMS[n], v); }), ok = see.map(function (v) { return v > R.under_V; });
    if (!st.edg.on) st.edg.closed = false;
    if (st.faults.board_EM || see[e.at] === undefined) return;       /* blind on its own feed it stays; a blind sensor on another only rules that one out */
    var best = ok[p] ? p : ok[1 - p] ? 1 - p : ok[2] ? 2 : -1;
    e.lost_s = ok[e.at] ? 0 : e.lost_s + H;
    e.back_s = best >= 0 && best !== e.at && ok[e.at] ? e.back_s + H : 0;
    if (best >= 0 && best !== e.at && (e.lost_s > R.transfer_s - EPS || e.back_s > R.return_s - EPS)) { e.at = best; e.lost_s = e.back_s = 0; }
    st.edg.closed = e.at === 2 && up;
  }

  /* step(state, dt, drivers): for use by itself. nss_services.js calls tick() on the same grid instead. */
  function step(st, dt, dr) {
    st.due = (st.due || 0) + dt;
    while (st.due > H - 1e-7) { tick(st, dr || {}); st.due -= H; }
    return read(st);
  }

  /* ---------------------------------------------------------------- answers */
  function motor(st, id) {
    var kW = st.kW[id] || 0, r = st.root[id], v = !(r >= 0) ? 0 : r === 2 ? (st.edg.closed ? st.V_em : 0) : st.V[r];
    var run = st.in[id] && r >= 0 && v > 0;
    return { sw: st.sw[id], powered: v >= V.contactor_out, volts: v, running: !!run, speed: !run ? 0 : st.pos[id] === 'half' ? 0.5 : 1, kW: kW,   /* pos: what ran in the last tick */
      amps: v > 0 ? kW * 1000 / (1.7320508 * v * V.power_factor) : 0, dropped: !!st.dropped[id] };
  }
  function has(st, b) { var r = rootOf(st, b); return (r === 2 ? (st.edg.closed ? st.V_em : 0) : st.V[r]) >= V.contactor_out; }
  function read(st) {
    var motors = {}, heat = {}, steam = 0; MIDS.forEach(function (id) { motors[id] = motor(st, id); });
    HIDS.forEach(function (b) { heat[b] = st.kW['heater_' + b] || 0; });
    var boards = {}; BIDS.forEach(function (b) { boards[b] = { live: has(st, b), from: rootOf(st, b) === 2 ? 'E' : rootOf(st, b) + 1, alternate: !!(st.boards[b] && st.boards[b].at) }; });
    var tg = st.tg.map(function (g) {
      var full = G.tg.kW * G.tg.steam_lb_kWh * 0.45359237 / 3600, w = g.on && g.max_kW > 0 ? full * (G.tg.noload_share * g.speed + (1 - G.tg.noload_share) * Math.max(0, g.kW) / G.tg.kW) : 0;
      steam += w; return { running: g.speed >= 0.98, closed: g.closed, kW: g.kW, tripped: g.tripped, steam_kgs: w, max_kW: g.max_kW };
    });
    return {
      t: st.t, volts: st.V.slice(), volts_emergency: st.V_em, main_dead: st.V[0] < V.contactor_out && st.V[1] < V.contactor_out, tie: st.tie.closed,
      tg: tg, steam_kgs: steam,
      dg: st.dg.map(function (g) { return { running: g.on && g.run_s >= G.dg.dead_bus_s - EPS, starting: g.on && g.run_s < G.dg.dead_bus_s - EPS, closed: g.closed, kW: g.kW, tripped: g.tripped, why: g.call && !g.on ? g.why : '', starts: g.starts }; }),
      edg: { running: st.edg.on && st.edg.run_s >= G.edg.ready_s - EPS, closed: st.edg.closed, kW: st.edg.kW, tripped: st.edg.tripped },
      shore: { closed: st.shore.closed, kW: st.shore.kW }, emergency_from: ['A', 'B', 'diesel'][st.em.at], boards: boards, motors: motors, heaters_kW: heat,
      shed: st.shed, machinery_out: [!!st.out.machinery_1, !!st.out.machinery_2], take_home_kW: st.kW.take_home || 0, take_home: st.take_home, sensors: Object.keys(st.sensors),
      vital: { live: st.vital_live !== false, volts: st.vital_live === false ? 0 : V.vital, dc_volts: st.vital_dc_V, on_battery: !!st.vital_battery, battery_share: st.vital_kWh / vitalCap() },
      final: { live: st.final_live !== false, on_battery: st.final_battery, battery_share: st.final_kWh / FN.battery_kWh },
      /* what the reactor's protection needs to know */
      rods: { f_bus: st.vital_live !== false && !st.faults.f_bus, drive: has(st, 'RD'), cubicle_120: has(st, 'V3') },
      valves: { throttle: has(st, 'EM'), gate: has(st, 'S1') || has(st, 'S2'), emergency_cooling: has(st, 'EM') },
      capacity_kW: st.tg.reduce(function (a, g) { return a + (g.closed && g.max_kW > 0 ? Math.min(G.tg.kW, g.max_kW) : 0); }, 0) + st.dg.reduce(function (a, g) { return a + (g.closed ? G.dg.kW : 0); }, 0),
      books: { now_kW: st.books.now_kW, worst_kW: st.books.worst_kW, made_kWh: st.ledger.made_kWh, used_kWh: st.ledger.used_kWh }
    };
  }

  RD.nss.electric = { create: create, known: known, order: order, tick: tick, step: step, read: read, motor: motor, sense: sense, fail: fail, SPEEDS: SPEEDS, vitalCap: vitalCap };
})(typeof globalThis !== 'undefined' ? globalThis : this);
