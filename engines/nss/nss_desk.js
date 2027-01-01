/* nss_desk.js: the interface of the NS Savannah's engine: every command of the console, the cutaway and the phone comes in here, and every
 * reading goes out here. NSS_ENGINE_SPEC 8 and 9, NSS_PANEL_SPEC 4 to 6. It holds no physics: it turns a handle's name into an order for the part that
 * owns the thing, and remembers what a handle remembers (which group is picked, which rod is locked out, what the Outside Man is doing).
 *
 *   create(options of nss_whole.js create)   step(d, dt) -> read(d)   save, restore
 *   command(d, name, a) -> '' or why it was refused. a: { id, position, demand 0..1, down }. A refusal changes nothing.
 *     Handles that are held (rods) send down true, then down false. "not built": step 3 or no model behind it.
 *   read(d): gauges { console id: number in the unit printed on the dial, null when nothing is behind it }, rods { A1 .. X: in, by the dials },
 *     windows { number: 'new' | 'ack' | 'clr' }, horn, log, desk (where the handles stand), man, truth (for the drawing only, never a gauge)
 *
 * A HANDLE AND ITS PLANT. Losing power moves no handle, and no automatic controller works before step 3: AUTO is refused where the engine has none. */
(function (root) {
  'use strict';
  var RD = root.RD || {}, N = RD.nss || {}, WH = N.whole, D = N.data && N.data.desk;
  if (!WH || !D) throw new Error('nss_desk: load nss_whole and nss_data_desk first');
  var RODS = N.data.aux.OIL.rods, WINDOWS = N.data.instruments.WINDOWS, SIDE = { port: 0, stbd: 1 }, NOT = 'not built', POS = 'position', MAN = 'outside man', GROUPS = ['A', 'B', 'C', 'D', 'E', 'X'];
  function rodId(x) { return x === 'X' ? 'X1' : x; }
  function outName(x) { return x === 'X1' ? 'X' : x; }
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function share(a) { var v = a.demand !== undefined ? a.demand : a.position === 'open' ? 1 : a.position === 'close' || a.position === 'shut' ? 0 : NaN; return typeof v === 'number' && v >= 0 && v <= 1 ? v : NaN; }
  function sh(d, part, id, v) { return WH.order(d.ship, part, id, v) || ''; }
  /* a station: a demand, or hand | auto. Taking it to HAND leaves the valve where it is */
  function station(part, id) { return function (d, a) { if (a.position === 'auto') return NOT; if (a.position === 'hand') return ''; var v = share(a); return v >= 0 ? sh(d, part, typeof id === 'function' ? id(a) : id, v) : POS; }; }
  /* how far CW-29V stands open, 0 to 1: its own controller works in resistances */
  function cwOpen(d) { var W = N.data.services.CW, kv = d.ship.services.cw.kv, v = d.ship.services.cw.valve; return v !== 'auto' ? v : kv > 0 ? Math.min(1, Math.sqrt(W.valve_open_psi / kv) / W.fresh_gpm) : 0; }
  function tag(ids) { return function (a) { return ids[a.id]; }; }
  function pick(name, of) { return function (d, a) { if (of.indexOf(a.position) < 0) return POS; d.sel[name] = a.position; return ''; }; }
  function motor(ids, words) { return function (d, a) { if (!has(ids, a.id)) return 'no such unit'; if (words.indexOf(a.position) < 0) return POS; return sh(d, 'services', ids[a.id], { stop: 'off', start: 'on' }[a.position] || a.position); }; }

  /* ---------------------------------------------------------------- rods: what the handles ask, worked out again at every change */
  function sendRods(d) {
    var r = d.rods, o = { speed_in_min: r.speed, fast_insert: r.fast };
    if (r.dir) { if (r.one) { o.rod = {}; o.rod[r.one] = r.dir; } else { o.group = {}; o.group[r.group] = r.dir; } }
    r.lock.forEach(function (id) { o.rod = o.rod || {}; o.rod[id] = 0; });
    return sh(d, 'core', 'rods', o);
  }
  function mode(d) { return d.ship.prot.mode; }
  function dirOf(a) { return a.down === false || a.position === 'off' || a.position === 'hold' ? 0 : a.position === 'in' ? -1 : a.position === 'out' ? 1 : NaN; }
  function whyNot(d, dir) { return dir > 0 ? d.ship.prot.out.no_withdrawal : ''; }

  /* regulator and stop in one line act as one, unless the line is torn between them: then the regulator still lets the pumps' water out */
  function feed(d) { var t = d.ship.feed_torn; d.ship.feed_stop = d.stop.slice(); return sh(d, 'steam', 'feed_valve', d.feed.map(function (v, k) { var z = t[k ? 'stbd' : 'port']; return d.stop[k] || (z.in2 > 0 && !z.inside) ? v : 0; })); }
  function spray(d) { return sh(d, 'core', 'spray', d.spray_stop ? 0 : d.spray); }
  function setPair(d, id, k, v) { var now = d.pair[id]; now[k] = v; return sh(d, id === 'stop_open' ? 'core' : 'steam', id, now.slice()); }

  var VALVES = {
    'PE-2V': function (d, v) { d.spray_stop = !v; return spray(d); }, 'SS-12V': function (d, v) { d.stop[0] = !!v; return feed(d); }, 'SS-13V': function (d, v) { d.stop[1] = !!v; return feed(d); },      /* port, starboard: as on the console */
    BLOWDOWN: function (d, v) { return sh(d, 'core', 'blowdown', v); }, BUS_TIE: function (d, v) { return sh(d, 'services', 'tie', v ? 'close' : 'open'); }      /* open the button: the way for current is made */
  };

  var CMD = {
    scram: function (d) { return sh(d, 'protection', 'scram'); }, scram_reset: function (d) { return sh(d, 'protection', 'scram_reset'); }, throttle_reset: function (d) { return sh(d, 'protection', 'throttle_reset'); },
    fast_insert: function (d) { d.rods.fast = true; return sendRods(d); }, fast_insert_stop: function (d) { d.rods.fast = false; return sendRods(d); },
    mode_switch: function (d, a) { var w = sh(d, 'protection', 'mode', a.position); if (!w && a.position === 'run' && d.rods.one) { d.rods.one = ''; d.rods.dir = 0; sendRods(d); } return w; },
    set_rod_group: function (d, a) {
      var g = a.id === undefined ? d.rods.group : a.id, dir = a.position === undefined ? 0 : dirOf(a), w;
      if (GROUPS.indexOf(g) < 0) return 'no such group'; if (dir !== dir) return POS; if ((w = whyNot(d, dir))) return w;
      d.rods.group = g; d.rods.one = ''; d.rods.dir = dir; return sendRods(d);
    },
    set_rod: function (d, a) {
      var id = rodId(a.id === undefined ? d.sel.rod : a.id), dir = dirOf(a), w;
      if (RODS.indexOf(id) < 0) return 'no such rod'; if (dir !== dir) return POS; if (dir && mode(d) === 'run') return 'not in RUN'; if ((w = whyNot(d, dir))) return w;
      d.rods.one = dir ? id : ''; d.rods.dir = dir; return sendRods(d);
    },
    rod_speed: function (d, a) { var v = +a.position; if (!(v >= D.ROD_SPEED[0] && v <= D.ROD_SPEED[1])) return POS; d.rods.speed = v; return sendRods(d); },
    rod_lockout: function (d, a) {
      var ids = GROUPS.indexOf(a.id) >= 0 ? RODS.filter(function (r) { return r[0] === a.id; }) : RODS.indexOf(rodId(a.id)) >= 0 ? [rodId(a.id)] : []; if (!ids.length) return 'no such rod'; if (a.position !== 'in' && a.position !== 'out') return POS;
      d.rods.lock = d.rods.lock.filter(function (r) { return ids.indexOf(r) < 0; }).concat(a.position === 'out' ? ids : []); return sendRods(d);
    },
    rod_mode: function (d, a) { return a.position === 'manual' ? '' : a.position === 'auto' ? NOT : POS; }, rod_sequence: function () { return NOT; },
    rod_dial_select: function (d, a) { if (a.position !== 'off' && RODS.indexOf(rodId(a.position)) < 0) return POS; d.sel.rod = a.position; return ''; },
    hi_temp_logic: function (d, a) { return sh(d, 'protection', 'logic', a.position); },
    channel_hv: function (d, a) { var c = { 1: 'CH1', 2: 'CH2' }[a.id]; if (!c) return 'no such channel'; if (a.position !== 'on' && a.position !== 'off') return POS; return sh(d, 'protection', 'service', { channel: c, on: a.position === 'on' }); },
    channel_select: function (d, a) { if (!has(D.NUCLEAR, a.id) && !has(D.RATE, a.id)) return 'no such meter'; var of = D.NUCLEAR[a.id] || D.RATE[a.id]; if (a.position !== 'high' && of.indexOf(a.position) < 0) return POS; d.sel[a.id] = a.position; return ''; },
    tavg_select: pick('tavg', ['stbd', 'plant', 'port']), pzr_level_select: pick('pzr_level', ['1', '2']), pressure_select: pick('pressure', ['1', '2']), reactor_pressure_select: pick('reactor_pressure', ['1', '2']), safety_select: pick('safety', ['pr1v', 'pr24v']), spray_select: pick('spray', ['pe1v', 'pe3v']),
    drum_level_select: function (d, a) { if (!has(SIDE, a.id)) return 'no such boiler'; if (['sea', 'port', 'stbd'].indexOf(a.position) < 0) return POS; d.sel['drum_' + a.id] = a.position; return ''; },
    pump_meter_select: function (d, a) { if (!/^[1-4]$/.test(a.id)) return 'no such pump'; if (['off', 'low', 'high'].indexOf(a.position) < 0) return POS; d.sel['amps_' + a.id] = a.position; return ''; },

    pump: motor({ 1: 'PS-P1', 2: 'PS-P2', 3: 'PS-P3', 4: 'PS-P4' }, ['off', 'half', 'full']), charge_pump: motor({ 1: 'SL-P1', 2: 'SL-P2', 3: 'SL-P3' }, ['off', 'half', 'full']), booster_pump: motor({ 4: 'SL-P4', 5: 'SL-P5' }, ['off', 'on', 'stop', 'start', 'auto']),
    cw_pump: motor({ 1: 'CW-P1', 2: 'CW-P2', 3: 'CW-P3', 4: 'CW-P4' }, ['off', 'on', 'stop', 'start', 'auto']), circ_pump: function (d, a) { return motor({ 1: 'MCP' }, ['stop', 'start'])(d, { id: 1, position: a.position }); }, condensate_pump: motor({ 1: 'COND-1', 2: 'COND-2' }, ['stop', 'start', 'auto']),
    containment_fan: motor({ 1: 'CC-P1', 2: 'CC-P2' }, ['stop', 'start']), service_pump: motor({ lo1: 'LO-1', lo2: 'LO-2', sw1: 'SW-1', sw2: 'SW-2' }, ['stop', 'start', 'auto']), air_compressor: motor({ 1: 'NI-P1', 2: 'NI-P2', start1: 'SA-P1', start2: 'SA-P2' }, ['stop', 'start', 'auto']),
    exhaust_fan: function (d, a) { return a.position === 'p1' ? sh(d, 'services', 'RS-P1', 'on') : a.position === 'p2' || a.position === 'both' ? NOT : POS; },
    gate_valve: function (d, a) { var g = D.GATES[a.id], o = {}; if (!g) return 'no such valve'; var p = { open: 'open', close: 'shut', stop: 'stop' }[a.position]; if (!p) return POS; o[g[0]] = {}; o[g[0]][g[1]] = p; return sh(d, 'core', 'gates', o); },
    heater_bank: function (d, a) { if (!/^[1-5]$/.test(a.id)) return 'no such bank'; if (a.position === 'auto') return NOT; if (a.position !== 'on' && a.position !== 'off') return POS; return (a.id + '' === '5' ? ['5A', '5B'] : [a.id]).map(function (b) { return sh(d, 'services', 'heater_' + b, a.position === 'on' ? 1 : 0); }).join(''); },
    spray: function (d, a) { if (a.position === 'auto') return NOT; if (a.position === 'hand') return ''; var v = share(a); if (!(v >= 0)) return POS; d.spray = v; return spray(d); },
    relief_block: function (d, a) { var v = share(a); return v >= 0 ? sh(d, 'core', 'relief_block', v >= 0.5 ? 1 : 0) : POS; }, relief_valve: station('core', 'relief'),
    letdown: station('aux', tag({ pp6: 'PP-6V', pp7: 'PP-7V', pp8: 'PP-8V' })), makeup: station('aux', 'SL-121V'), makeup_alt: station('aux', 'SL-6V'), seal_pressure: station('aux', 'SL-9V'), purif_temp: station('aux', 'CW-39V'),
    cw_valve: function (d, a) { if (a.position === 'hand') return d.ship.services.cw.valve === 'auto' ? sh(d, 'services', 'CW-29V', cwOpen(d)) : ''; if (a.position === 'auto') return sh(d, 'services', 'CW-29V', 'auto'); var v = share(a); return v >= 0 ? sh(d, 'services', 'CW-29V', v) : POS; },
    makeup_pump: function (d, a) { return sh(d, 'aux', 'makeup_pump', a.position); }, isolation_reset: function (d) { return sh(d, 'aux', 'isolation_reset'); }, isolation_bypass: function (d, a) { return sh(d, 'aux', 'isolation_bypass', a.position); },
    emergency_cooling: function (d, a) { return a.position === 'stop' ? MAN : sh(d, 'aux', 'emergency_cooling', 'start'); },
    valve: function (d, a) {
      if (has(VALVES, a.id)) { var v = share(a); return v >= 0 ? VALVES[a.id](d, v) : POS; }
      if (a.id === 'PP-32V' || a.id === 'PP-33V') return a.position === 'open' || a.position === 'close' ? sh(d, 'aux', 'backflush', a.position) : POS;      /* one backflush path in the model */
      if (!has(N.data.aux.VALVES, a.id)) return NOT; return a.position === 'auto' ? sh(d, 'aux', a.id, 'auto') : share(a) >= 0 ? sh(d, 'aux', a.id, share(a)) : POS;
    },

    throttle: function (d, a) {
      var other = a.id === 'ahead' ? 'astern' : 'ahead', v = share(a), w = d.ship.steam.orders; if (a.id !== 'ahead' && a.id !== 'astern') return 'no such throttle'; if (!(v >= 0)) return POS;
      if (v > 0 && d.ship.prot.throttle) return 'throttle not reset'; if (v > 0 && d.fast[a.id]) return 'fast close is on'; if (v > 0 && (d.lever[other] > 0 || w['throttle_' + other] > 0)) return 'other throttle open'; if (v > 0 && d.ship.brake > 0) return 'turning gear in';
      d.lever[a.id] = v; if (v > 0) sh(d, 'steam', 'throttle_fast', false); return sh(d, 'steam', 'throttle_' + a.id, v);
    },
    throttle_emergency: function (d, a) { if (a.id !== 'ahead' && a.id !== 'astern') return 'no such throttle'; if (a.position === 'normal') { d.fast[a.id] = false; return ''; } if (a.position !== 'fast_close') return POS; d.fast[a.id] = true; d.lever[a.id] = 0; sh(d, 'steam', 'throttle_fast', true); return sh(d, 'steam', 'throttle_' + a.id, 0); },
    astern_guard: function (d, a) { var v = share(a); return v >= 0 ? sh(d, 'steam', 'astern_guard', v) : POS; }, dump: station('steam', 'dump'),
    steam_stop: function (d, a) { if (!has(SIDE, a.id)) return 'no such stop'; var v = share(a); return v >= 0 ? setPair(d, 'stop_open', SIDE[a.id], v >= 0.5 ? 1 : 0) : POS; },
    feed_valve: function (d, a) { if (!has(SIDE, a.id)) return 'no such valve'; if (a.position === 'auto') return NOT; if (a.position === 'hand') return ''; var v = share(a); if (!(v >= 0)) return POS; if (d.pair.feed_local[SIDE[a.id]]) return 'by hand at the valve'; d.feed[SIDE[a.id]] = v; return feed(d); },
    feed_pump: function (d, a) { if (a.id === 'port') return motor({ port: 'PFP' }, ['stop', 'start'])(d, a); if (!/^[12]$/.test(a.id)) return 'no such pump'; if (a.position === 'start') return MAN; if (a.position !== 'stop') return POS; return setPair(d, 'main_feed', a.id - 1, false); },
    evaporator: function (d, a) { if (!/^[12]$/.test(a.id)) return 'no such unit'; if (a.position !== 'start' && a.position !== 'stop') return POS; d.evap[a.id - 1] = a.position === 'start' ? 1 : 0; return sh(d, 'steam', 'evaporator', (d.evap[0] + d.evap[1]) / 2); },
    tg_breaker: function (d, a) { if (!/^[12]$/.test(a.id)) return 'no such unit'; if (a.position !== 'close' && a.position !== 'trip') return POS; return sh(d, 'services', 'tg_breaker_' + a.id, a.position); },
    diesel: function (d, a) {
      if (a.id === 'both') { if (a.position === 'normal') return ''; if (a.position !== 'start') return POS; [1, 2].forEach(function (k) { sh(d, 'services', 'dg_' + k, 'start'); d.sync[k - 1] = true; }); return ''; }
      if (!/^[123]$/.test(a.id)) return 'no such unit'; if (['stop', 'auto', 'start'].indexOf(a.position) < 0) return POS; if (a.id + '' !== '3') d.sync[a.id - 1] = a.position === 'start'; return sh(d, 'services', a.id + '' === '3' ? 'edg' : 'dg_' + a.id, a.position);
    },
    shore_power: function (d, a) { return a.position === 'close' ? sh(d, 'services', 'shore_power', 'on') : a.position === 'trip' ? sh(d, 'services', 'shore_power', 'off') : POS; }, shed_load: function (d, a) { return a.position === 'restore' || a.position === 'shed' ? sh(d, 'services', 'shed_load', a.position) : POS; },
    take_home: function () { return MAN; }, emergency_board_select: function () { return MAN; }, station_select: function (d, a) { return a.position === 'console' || a.position === 'bridge' ? '' : NOT; },
    telegraph_order: function (d, a) { if (!has(N.data.steam.BELL, a.position)) return POS; d.bell = { direction: a.id === 'astern' ? 'astern' : 'ahead', order: a.position, answered: false }; return sh(d, 'ship', 'bell', { direction: d.bell.direction, order: a.position }); },
    telegraph_answer: function (d, a) { d.answer = { direction: a.id === 'astern' ? 'astern' : 'ahead', order: a.position }; if (a.position !== d.bell.order || d.answer.direction !== d.bell.direction) return 'not the order'; d.bell.answered = true; return ''; },
    alarm_ack: function (d) { Object.keys(d.win).forEach(function (n) { if (d.win[n] === 'new') d.win[n] = d.on[n] ? 'ack' : 'clr'; }); d.horn = false; return ''; }, alarm_silence: function (d) { d.horn = false; return ''; },
    alarm_reset: function (d) { Object.keys(d.win).forEach(function (n) { if (d.win[n] === 'clr') delete d.win[n]; }); return ''; },
    outside_man: function (d, a) {
      if (!has(D.JOBS, a.id)) return 'no such job'; if (d.man) return 'busy'; var w = JOB[a.id](d, a, true); if (w) return w;
      d.man = { job: a.id, a: { target: a.target, position: a.position, demand: a.demand }, left_s: D.JOBS[a.id] * 60 }; return '';
    }
  };
  /* ---------------------------------------------------------------- the Outside Man. JOB(d, a, look): look true asks only whether he can be sent */
  var RUN = 0.2;                                             /* rpm: a shaft that stands [estimate] */
  function handy(part, id, of) { return function (d, a, look) { if (of && of.indexOf(a.position) < 0) return POS; return look ? '' : sh(d, part, typeof id === 'function' ? id(a) : id, a.position); }; }
  function moving(d) { return Math.abs(d.now.ship.rpm) > RUN || d.lever.ahead > 0 || d.lever.astern > 0; }
  var JOB = {
    start_main_feed: function (d, a, look) { if (!/^[12]$/.test(a.target)) return 'no such pump'; return look ? '' : setPair(d, 'main_feed', a.target - 1, true); }, stop_main_feed: function (d, a, look) { if (!/^[12]$/.test(a.target)) return 'no such pump'; return look ? '' : setPair(d, 'main_feed', a.target - 1, false); },
    take_home: function (d, a, look) { if (['off', 'diesel1', 'diesel2'].indexOf(a.position) < 0) return POS; if (a.position !== 'off' && moving(d)) return 'stop the shaft first'; return look ? '' : sh(d, 'services', 'take_home', a.position); },
    /* the turning gear holds the shaft: in at the dock, out before the first bell. In only on a standing shaft with both throttles shut [estimate] P 4.5 */
    turning_gear: function (d, a, look) { if (a.position !== 'on' && a.position !== 'off') return POS; if (a.position === 'on' && moving(d)) return 'stop the shaft first'; return look ? '' : sh(d, 'ship', 'brake', a.position === 'on' ? 1 : 0); },
    fan: handy('services', 'A-105-1', ['on', 'off']), fan_board: handy('services', 'board_F2', ['normal', 'alternate']), service_air: handy('services', 'NI-8V', ['open', 'close']), third_oil_unit: handy('services', 'RH-3', ['on', 'off']), emergency_board: handy('services', 'emergency_board_select', ['A', 'B']), sample_point: handy('radiation', 'sample', ['containment', 'shield', 'manifold']),
    emergency_cooling_stop: function (d, a, look) { return look ? '' : sh(d, 'aux', 'emergency_cooling', 'stop'); }, emergency_cooling_valve: function (d, a, look) { var v = share(a); return !(v >= 0) ? POS : look ? '' : sh(d, 'aux', 'DK-20V', v); },
    hand_valve: function (d, a, look) { var v = share(a); if (['SL-60V', 'SL-113V', 'PD-35V', 'DK-25V', 'SP-3V'].indexOf(a.target) < 0) return 'no such valve'; return !(v >= 0) ? POS : look ? '' : sh(d, 'aux', a.target, v); },
    feed_by_hand: function (d, a, look) { var v = share(a), k = SIDE[a.target]; if (k === undefined) return 'no such valve'; if (a.position === 'release') { if (!look) setPair(d, 'feed_local', k, false); return ''; } if (!(v >= 0)) return POS; if (look) return ''; d.feed[k] = v; setPair(d, 'feed_local', k, true); return feed(d); },
    backflush: handy('aux', 'backflush', ['open', 'close']), aux_boiler: function (d, a, look) { if (a.position !== 'on' && a.position !== 'off') return POS; return look ? '' : sh(d, 'steam', 'aux_boiler', a.position === 'on'); },
    /* the rod oil units' trip reset at the units; the slow makeup pump of emergency cooling, from its own panel */
    oil_reset: function (d, a, look) { return look ? '' : sh(d, 'aux', 'oil_reset'); }, emergency_makeup: function (d, a, look) { if (a.position !== 'on' && a.position !== 'off') return POS; if (look) return ''; sh(d, 'aux', 'DK-17V', a.position === 'on' ? 1 : 0); return sh(d, 'services', 'DK-P3', a.position); },      /* its discharge valve is shut in standby [sourced] POS DK-48: he works both */
    generator: function (d, a, look) { if (!/^[12]$/.test(a.target)) return 'no such unit'; if (a.position !== 'start' && a.position !== 'stop') return POS; return look ? '' : sh(d, 'services', 'tg_' + a.target, a.position); },
    /* a single rod in RUN, from the rod control panel: he moves it by so many inches at the set speed, and it stops there */
    single_rod: function (d, a, look) { var id = rodId(a.target), x = +a.demand; if (RODS.indexOf(id) < 0) return 'no such rod'; if (!(Math.abs(x) > 0 && Math.abs(x) <= 58)) return POS; var w = whyNot(d, x); if (w) return w; if (look) return ''; d.trim = { id: id, to: Math.max(0, Math.min(58, d.ship.core.reactor.rods[id].height_in + x)), dir: x > 0 ? 1 : -1 }; return ''; },
    boric_acid: function (d, a, look) { return look ? (+a.demand > 0 ? '' : 'amount') : sh(d, 'aux', 'poison_add', a.demand); }, purge: handy('containment', 'purge', ['off', 'air', 'nitrogen'])
  };
  function command(d, name, a) { if (!has(CMD, name)) return 'no such command'; return CMD[name](d, a || {}) || ''; }

  /* ---------------------------------------------------------------- create, step */
  function create(o) {
    var s = WH.create(o), f = s.steam.orders;
    var d = { ship: s, now: null, rods: { group: 'A', one: '', dir: 0, speed: N.data.reactor.rods.speed_default.value, fast: false, lock: [] }, trim: null, feed: f.feed_valve.slice(), stop: [true, true], spray: 0, spray_stop: false, evap: [f.evaporator, f.evaporator], sync: [false, false],
      pair: { stop_open: s.core.orders.stop_open.slice(), main_feed: f.main_feed.slice(), feed_local: f.feed_local.slice() }, lever: { ahead: f.throttle_ahead, astern: f.throttle_astern }, fast: { ahead: false, astern: false },
      sel: { tavg: 'plant', pzr_level: '1', pressure: '1', reactor_pressure: '1', safety: 'pr1v', spray: 'pe1v', rod: 'off', drum_port: 'sea', drum_stbd: 'sea' }, bell: { direction: s.ship.bell.direction, order: s.ship.bell.order, answered: true }, answer: { direction: s.ship.bell.direction, order: s.ship.bell.order }, win: {}, on: {}, horn: false, log: [], man: null, report: null };
    [1, 2, 3, 4].forEach(function (k) { d.sel['amps_' + k] = 'high'; }); Object.keys(D.NUCLEAR).concat(Object.keys(D.RATE)).forEach(function (k) { d.sel[k] = 'high'; });
    d.now = WH.step(s, 0.1); [1, 2, 3, 4].forEach(function (k) { if (d.now.services.electric.motors['PS-P' + k].sw === 'half') d.sel['amps_' + k] = 'low'; });
    /* what is already in when the watch takes over has been seen by the last one */
    WINDOWSALL(d).forEach(function (n) { d.on[n] = true; d.win[n] = 'ack'; }); return d;
  }
  function WINDOWSALL(d) { return d.now.instruments.lit; }
  function windows(d) {
    var lit = {}; WINDOWSALL(d).forEach(function (n) { lit[n] = true; });
    Object.keys(lit).forEach(function (n) { if (!d.on[n]) { d.win[n] = 'new'; d.horn = true; d.log.push({ t: d.now.t, n: +n }); } });
    Object.keys(d.win).forEach(function (n) { if (!lit[n] && d.win[n] === 'ack') d.win[n] = 'clr'; else if (lit[n] && d.win[n] === 'clr') d.win[n] = 'ack'; });
    if (d.log.length > 200) d.log.splice(0, d.log.length - 200);
    if (!Object.keys(d.win).some(function (n) { return d.win[n] === 'new'; })) d.horn = false; d.on = lit;
  }
  function step(d, dt) {
    var m = d.man, r = d.ship.core.reactor.rods;
    if (d.ship.prot.throttle) { d.lever.ahead = d.lever.astern = 0; }
    if (d.trim) { var t = d.trim, o; if (d.ship.prot.scram || (r[t.id].height_in - t.to) * t.dir >= 0) { d.trim = null; sendRods(d); } else if (!d.rods.dir) { o = { speed_in_min: d.rods.speed, fast_insert: d.rods.fast, rod: {} }; d.rods.lock.forEach(function (id) { o.rod[id] = 0; }); o.rod[t.id] = t.dir; sh(d, 'core', 'rods', o); } }
    if (m && (m.left_s -= dt) <= 0) { d.man = null; d.report = { t: d.ship.t, job: m.job, why: JOB[m.job](d, m.a, false) || '' }; }
    d.sync.forEach(function (on, k) { if (on && d.now.services.electric.dg[k].running && sh(d, 'services', 'dg_' + (k + 1), 'close') === '') d.sync[k] = false; });
    d.now = WH.step(d.ship, dt); windows(d); return read(d);
  }

  /* ---------------------------------------------------------------- readings, in the units printed on the dials */
  function meter(d, id, of, from) { var s = d.sel[id], st = d.ship.prot, on = of.filter(function (c) { return !st.out_of_service[c]; }); if (s && s !== 'high') return st.out_of_service[s] ? 0 : from[s]; return on.length ? Math.max.apply(null, on.map(function (c) { return from[c]; })) : 0; }
  function gauges(d) {
    var i = d.now.instruments, g = i.gauges, o = {}, p = d.ship.prot, live = d.ship.ins.live;
    Object.keys(D.GAUGES).forEach(function (k) { o[k] = g[D.GAUGES[k]]; }); Object.keys(D.NO_GAUGE).forEach(function (k) { o[k] = null; });
    [1, 2, 3, 4].forEach(function (k) { var sw = d.now.services.electric.motors['PS-P' + k].sw, want = { low: 'half', high: 'full' }[d.sel['amps_' + k]]; o['pump_amps_' + k] = want === sw ? g['amps_p' + k] : 0; });      /* the wrong winding reads zero [estimate] P 4.2 */
    Object.keys(D.NUCLEAR).forEach(function (k) { var v = meter(d, k, D.NUCLEAR[k], p.reads); o[k] = !live ? 0 : /^pwr/.test(k) ? 100 * v : k === 'cnt_567' ? v * D.AMPS_FULL_POWER : v; });
    Object.keys(D.RATE).forEach(function (k) { o[k] = live ? meter(d, k, D.RATE[k], p.rate) || 0 : 0; }); o.power_nuclear = o.pwr_ch8 * N.data.protection.FULL_MW / 100;
    var rods = i.rods_in; GROUPS.slice(0, 5).forEach(function (q) { var ids = RODS.filter(function (r) { return r[0] === q; }); o['grp_' + q] = ids.reduce(function (a, r) { return a + rods[r]; }, 0) / ids.length; });
    o.rod_single = d.sel.rod === 'off' ? 0 : rods[rodId(d.sel.rod)]; o.bus_volts = o.bus_volts_1 = g.bus1_v; o.bus_volts_2 = g.bus2_v; var ch = d.now.radiation.channels; for (var n = 1; n <= D.RADIATION; n++) o['rm_' + n] = live ? ch['R' + n].value : 0;
    RODS.forEach(function (r) { o['rod-' + outName(r)] = rods[r]; }); return o;
  }
  /* the drawing's rods: true heights */
  function truthRods(d) { var r = d.ship.core.reactor.rods, o = {}, mean = {}; GROUPS.forEach(function (g) { var h = RODS.filter(function (i) { return i[0] === g; }).map(function (i) { return r[i].height_in; }).sort(function (a, b) { return a - b; }); mean[g] = (h[(h.length - 1) >> 1] + h[h.length >> 1]) / 2; });
    RODS.forEach(function (i) { o[outName(i)] = { height_in: r[i].height_in, carriage_in: r[i].carriage_in, stuck: Math.abs(r[i].height_in - mean[i[0]]) > 0.5 }; }); return o; }
  function wrongWay(d) { var w = d.bell.order === 'stop' ? '' : d.bell.direction; return !!w && d.lever[w === 'ahead' ? 'astern' : 'ahead'] > 0; }
  function read(d) {
    return { t: d.ship.t, held: d.ship.held, held_why: d.ship.held_why, gauges: gauges(d), windows: Object.assign({}, d.win), horn: d.horn, log: d.log.slice(-20), bell: Object.assign({ wrong_way: wrongWay(d) }, d.bell), man: d.man ? { job: d.man.job, left_s: d.man.left_s } : null, report: d.report,
      desk: { sel: Object.assign({}, d.sel), cw_open: cwOpen(d), feed: d.feed.slice(), group: d.rods.group, locked: d.rods.lock.map(outName), speed: d.rods.speed, fast_insert: d.rods.fast, turning_gear: d.ship.brake > 0, mode: mode(d), logic: d.ship.prot.logic, throttle: Object.assign({ shut: d.ship.prot.throttle }, d.lever), scram: !!d.ship.prot.scram, first: d.now.protection.first, standing: d.now.protection.standing, no_withdrawal: d.now.protection.no_withdrawal },
      truth: { rods: truthRods(d), ship: d.now } };
  }
  RD.nss.desk = { create: create, step: step, read: read, command: command, fault: function (d, part, id, v) { var w = WH.fault(d.ship, part, id, v); if (!w && part === 'feed_line') feed(d); return w; }, save: WH.save, restore: WH.restore, clone: WH.clone, COMMANDS: Object.keys(CMD), JOBS: Object.keys(JOB) };
})(typeof globalThis !== 'undefined' ? globalThis : this);
