/* nss_plant.js: the ship's engine (engines/nss/nss_desk.js) behind the console. NSS.Plant has the contract of COMPONENTS.md: send, read, alarms, step.
 * It holds no plant and no rule: it turns the engraved words into the engine's words, a refusal into a sentence, and the engine's state into lamps.
 * A LAMP SHOWS WHAT THE THING DID, never what the switch asks: a motor that runs, a breaker that is closed, a valve at its end (both lamps burn while it
 * stands between [estimate]). What the engine does not model stays dark, and its button says so. */
(function (root) {
  'use strict';
  var NSS = root.RD.nss, NOT = 'not built';

  /* ---------------------------------------------------------------- why not, in words */
  var WHY = {
    'not built': 'Not simulated yet. Nothing moved.', 'outside man': 'This is done by hand, away from the console. Send the Outside Man.', 'busy': 'The Outside Man is still on another job.',
    'throttle not reset': 'The throttle is held shut after a scram or fast insertion. Press THROTTLE VALVE RESET first.', 'fast close is on': 'FAST CLOSE holds this throttle shut. Turn it to NORMAL first.', 'other throttle open': 'The other throttle is open. Shut it first.', 'turning gear in': 'The turning gear holds the shaft. Send the Outside Man to take it off: Beside the console, the phone.',
    'not in RUN': 'In RUN the console does not move a single rod. Move the group, or send the Outside Man.', 'counts': 'Rods cannot be pulled: no counting channel shows enough neutrons.', 'scram': 'Rods cannot be pulled while the scram stands. Clear its cause, then press SCRAM RESET.',
    'pressure': 'Rods cannot be pulled below 600 psig in the primary.', 'fast insertion': 'Rods cannot be pulled during a fast insertion.', 'scram not reset': 'Reset the scram first.', 'signal': 'The cause of the isolation is still there.', 'a generator is on the bus': 'A generator is on the bus. Shore power and the ship\'s own cannot run together.', 'shore power is on': 'Shore power is on the bus. Open its breaker first.',
    'diesel not running': 'That diesel is not running.', 'not running': 'It is not running.', 'not up to speed': 'It is not up to speed yet.', 'no power': 'There is no power for it.', 'bus fault': 'That bus has a fault.', 'on the take-home motor': 'That diesel feeds the take-home motor.', 'stop the shaft first': 'Stop the shaft first.',
    'not the order': 'That is not the order the bridge gave.', 'no rod': 'No rod is picked. Turn the ROD DIAL SELECTOR to one.', 'cold_valve_open': 'The cold leg valve of that loop is not open.', 'hot_valve': 'The hot leg valve of that loop is not right for this.', 'loop_temperature': 'That loop is too cold beside the reactor.', 'isolated': 'That loop is isolated.', 'alike': 'Here the handle always moves one group. Nothing changes.', 'not_at_half': 'A primary pump must run at half speed first.',
    'a main section is dead or low': 'A main bus is dead or low.', 'by hand only': 'This is worked by hand, on the spot. Send the Outside Man.', 'position': 'It has no such place.', 'by hand at the valve': 'The Outside Man set this valve by hand and has not given it back. Send him to hand it back: Jack a feed regulator open.',
    'still hot': 'The oil pump motors are still too hot. Let them cool with fan A-105-1 running.', 'seized': 'That pump has seized: it ran too long without cooling water. It stays out.'
  };
  /* what can scram her, in words: the trips of nss_data_protection.js and the ones nss_protection.js adds */
  var TRIP = {
    power_run: 'reactor power is too high', power_start: 'reactor power is above 16 MW with START-RUN at START', rate: 'power is rising too fast', rate_source: 'power is rising too fast at low power', pressure_low: 'primary pressure is too low', pressure_high: 'primary pressure is too high',
    outlet_temp: 'the water leaving the reactor is too hot', flow_low: 'too little primary flow', oil_low: 'rod drive oil pressure is too low', pump_monitor: 'too few primary pumps run: RUN needs one at FULL, START needs one at all', rod_power: 'the rod drives have no power', rod_scrammed: 'a rod has dropped', manual: 'the SCRAM button is pressed'
  };
  function trips(ids) { return ids.map(function (i) { return TRIP[i] || i.replace(/_/g, ' '); }).join('; '); }
  function why(w) { if (!w) return; if (WHY[w]) return WHY[w]; if (/^still in: /.test(w)) return 'The cause is still there: ' + trips(w.slice(10).split(/, */)) + '.'; return 'Refused: ' + w.replace(/_/g, ' ') + '.'; }

  /* ---------------------------------------------------------------- the console's words into the engine's */
  function pen(s, chs) { var c = chs.filter(function (k) { return !s.out_of_service[k] && (k === 'CH5' || s.reads[k] < 99900); })[0] || chs[chs.length - 1], v = s.reads[c]; return Math.max(0, Math.min(10, c === 'CH5' ? 10 * (Math.log10(Math.max(v, 1e-9) * NSS.data.desk.AMPS_FULL_POWER) + 10) / 6 : 2 * Math.log10(Math.max(v, 1)))); }
  function low(w) { return w === undefined ? undefined : w.toLowerCase(); }
  function last(t) { var m = /(\d)\D*$/.exec(t); return m ? m[1] : t; }                                      /* "MAIN FEED PUMP NO. 2", "SL-P2", "P2", "DG2" */
  var ID = {
    diesel: function (t) { return { BOTH: 'both', EDG: '3' }[t] || last(t); }, feed_pump: function (t) { return /^PORT/.test(t) ? 'port' : last(t); }, letdown: function (t) { return low(t).replace(/[-v]/g, ''); },
    air_compressor: function (t) { return /STARTING/.test(t) ? 'start1' : '1'; }, service_pump: function (t) { return (/SALT/.test(t) ? 'sw' : /OIL/.test(t) ? 'lo' : 'drain') + last(t); }
  };
  ['pump', 'pump_meter_select', 'charge_pump', 'booster_pump', 'cw_pump', 'condensate_pump', 'containment_fan', 'evaporator', 'tg_breaker'].forEach(function (c) { ID[c] = last; });
  ['throttle', 'throttle_emergency', 'steam_stop', 'feed_valve', 'drum_level_select'].forEach(function (c) { ID[c] = low; });
  var TWIN = { 'PP-26V': 1, 'PP-27V': 1, 'PP-28V': 1, 'PP-37V': 1, 'PP-38V': 1 };                                /* the far valve of a bed or filter: in the engine it goes with the near one */
  var WORD = {
    pump: function (w) { return w === 'STOP' ? 'off' : low(w); },
    pressure_select: last, reactor_pressure_select: last, pzr_level_select: last, spray_select: function (w) { return low(w).replace('-', ''); }, safety_select: function (w) { return low(w).replace('-', ''); }, rod_mode: function (w) { return w === 'MAN' ? 'manual' : 'auto'; },
    shed_load: function (w) { return w === 'TRIP' ? 'shed' : 'restore'; }, throttle_emergency: function (w) { return w === 'NORMAL' ? 'normal' : 'fast_close'; }, exhaust_fan: function (w) { return /^BOTH/.test(w) ? 'both' : low(w.slice(0, 2)); }, rod_dial_select: function (w) { return w === 'OFF' ? 'off' : w; }
  };
  /* handles that the engine remembers and that change nothing it shows: said when they are turned */
  var ALIKE = {
    pressure_select: 'Both transmitters read alike here. Nothing else changes.', safety_select: 'Only the lamps show this choice. Both safety valves stay in service.', tavg_select: 'This picks what automatic rod control follows. That is not simulated yet, so only the lamp changes.'
  };
  ALIKE.reactor_pressure_select = ALIKE.pzr_level_select = ALIKE.drum_level_select = ALIKE.pressure_select;
  function bell(w) { var m = /^(FULL|HALF|SLOW) (AHEAD|ASTERN)$/.exec(w); return m ? { id: low(m[2]), position: low(m[1]) } : { id: 'ahead', position: { STOP: 'stop', 'STAND BY': 'stand_by', 'FINISHED WITH ENGINE': 'finished' }[w] }; }
  /* the few that are not one word for one word */
  var ODD = {
    channel_hv: function (P, t, q) { return ['1', '2'].map(function (c) { return P.ask('channel_hv', { id: c, position: q.position === 'IN' ? 'on' : 'off' }); }).join(''); },
    channel_select: function (P, t, q, id) { return P.ask('channel_select', { id: id.replace(/-b$/, ''), position: q.position === 'HIGHER' ? 'high' : 'CH' + q.position }); },
    set_rod_group: function (P, t, q, id) { if (id === 'rod-single') return 'alike'; if (id === 'grp-sel') return P.ask('set_rod_group', { id: q.position }); return P.ask('set_rod_group', { id: t, position: low(q.position), down: !q.up }); },
    set_rod: function (P, t, q, id) { if (t === 'OFF') return q.up ? '' : 'no rod'; return P.ask('set_rod', { id: t, position: low(q.position), down: !q.up }); },
    telegraph_answer: function (P, t, q) { return P.ask('telegraph_answer', bell(q.position)); },
    station_select: function (P, t, q, id) { return id === 'tel-station' ? P.ask('station_select', { position: q.position === 'LOCAL THROT.' ? 'local' : 'console' }) : q.position === 'DOCKING BRIDGE' ? NOT : ''; },
    valve: function (P, t, q) { return TWIN[t] ? '' : P.ask('valve', q.position === 'AUTO' ? { id: t, position: 'auto' } : q.position === 'STOP' ? { id: 'none' } : t === 'PP-32V' || t === 'PP-33V' ? { id: t, position: low(q.position) } : { id: t, demand: /OPEN/.test(q.position) || (t === 'BUS_TIE' && q.position === 'CLOSE') ? 1 : 0 }); },
    service_pump: function (P, t, q) { var i = ID.service_pump(t); return /^drain/.test(i) ? NOT : P.ask('service_pump', { id: i, position: low(q.position) }); },
    throttle: function (P, t, q) { var v = q.demand === undefined ? 0 : q.demand / 100, was = P.d.lever.astern, w = P.ask('throttle', { id: low(t), demand: v }); if (!w && low(t) === 'astern' && v > 0 && !(was > 0) && P.s.steam.orders.astern_guard < 0.5) P.note = 'No astern steam yet: the ASTERN GUARDIAN VALVE below the throttles is shut. Press its OPEN button.'; return w; }
  };

  /* ---------------------------------------------------------------- lamps: P gives n (the engine's last step), s (its state), d (the desk) */
  function ends(v, shut, open) { shut = shut === undefined ? 0 : shut; open = open === undefined ? 1 : open; return !(v >= 0) ? [] : v < 0.01 ? [shut] : v > 0.99 ? [open] : [shut, open]; }
  function lit(on) { return on ? [0] : []; }
  function mot(P, id) { return P.n.services.electric.motors[id]; }
  function run(id) { return function (P) { return [mot(P, id).running ? 1 : 0]; }; }
  function pos(P, tag) { return P.s.aux.pos[tag]; }
  function each(o, f) { Object.keys(o).forEach(function (k) { f(k, o[k]); }); }
  function pair(tags) { return function (P) { var a = tags.map(function (t) { return pos(P, t); }).filter(function (v) { return v >= 0; }); return a.every(function (v) { return v > 0.99; }) ? [1] : a.every(function (v) { return v < 0.01; }) ? [0] : [0, 1]; }; }
  function meter(id, first, auto) { return function (P) { var s = P.d.sel[id], n = s === 'high' ? 0 : +s.slice(2) - first + 1, r = P.s.prot.reads; if (auto) return [n]; return [n ? n - 1 : r['CH' + first] >= r['CH' + (first + 1)] ? 0 : 1]; }; }
  function button(id, first) { return function (P) { var s = P.d.sel[id]; return s === 'high' ? [] : [+s.slice(2) - first]; }; }
  function mains(P) { return P.n.services.electric; }
  var LAMP = {
    'fan-l': function (P) { return [1, 2].filter(function (k) { return mot(P, 'CC-P' + k).running; }).map(function (k) { return k - 1; }); }, 'iso-byp': function (P) { return P.s.aux.iso.bypass ? [0, 1, 2] : []; }, 'iso-bypass': function (P) { return [P.s.aux.iso.bypass ? 1 : 0]; }, 'iso-open': function (P) { return lit(!P.n.aux.isolation.shut); },
    'sl-8v': function (P) { return ends(pos(P, 'SL-8V')); }, 'cw39-l': function (P) { return ends(pos(P, 'CW-39V')); }, 'cw29-l': function (P) { var v = P.s.services.cw.valve; return v === 'auto' ? [0, 1] : ends(v); }, 'pd-32v': function (P) { return ends(pos(P, 'PD-32V'), 0, 2).concat(P.s.aux.want['PD-32V'] === 'auto' ? [1] : []); },
    'spray-stop': function (P) { return [P.d.spray_stop ? 0 : 1]; }, 'safety-sel': function (P) { return [P.d.sel.safety === 'pr1v' ? 0 : 1]; }, 'vl-PE-1V': function (P) { return ends(P.d.sel.spray === 'pe1v' ? P.d.spray : 0); }, 'vl-PE-3V': function (P) { return ends(P.d.sel.spray === 'pe3v' ? P.d.spray : 0); }, 'vl-PR-2V': function (P) { return ends(P.s.core.orders.relief_block); },
    'makeup-p': function (P) { return [P.s.aux.pump === 'on' ? 1 : 0]; }, backflush: function (P) { return P.s.aux.backflush ? [0, 1] : []; }, 'backflush-2': function (P) { return P.s.aux.backflush ? [] : [0, 1]; },
    'pzr-lamps': function (P) { var k = mains(P).heaters_kW; return [1, 2, 3, 4, 5].filter(function (b) { return b === 5 ? k['5A'] + k['5B'] > 0 : k[b] > 0; }); },
    'tavg-l-stbd': function (P) { return lit(P.d.sel.tavg === 'stbd'); }, 'tavg-l-port': function (P) { return lit(P.d.sel.tavg === 'port'); }, 'tavg-l-plant': function (P) { return lit(P.d.sel.tavg === 'plant'); },
    'hv-12-l': function (P) { return [P.s.prot.out_of_service.CH1 && P.s.prot.out_of_service.CH2 ? 1 : 0]; }, 'cnt_12-l': meter('cnt_12', 1), 'sur_12-l': meter('sur_12', 1), 'cnt_34-l': meter('cnt_34', 3, 1), 'sur_34-l': meter('sur_34', 3, 1), 'cnt_567-l': meter('cnt_567', 5, 1), 'sur_567-l': meter('sur_567', 5, 1),
    'cnt_12-b': button('cnt_12', 1), 'sur_12-b': button('sur_12', 1), 'cnt_34-b': button('cnt_34', 3), 'sur_34-b': button('sur_34', 3), 'cnt_567-b': button('cnt_567', 5), 'sur_567-b': button('sur_567', 5),
    'bridge-scram': function (P) { return lit(P.bridge); }, 'start-run-l': function (P) { return [P.s.prot.mode === 'run' ? 0 : 1]; }, 'man-auto': function () { return [0]; }, 'rod_single-l': function (P) { return lit(P.d.sel.rod !== 'off'); }, 'fast-stop': function (P) { return lit(P.d.rods.fast); },
    'rodl-1': function (P) { return P.d.rods.one && P.d.rods.dir ? [P.d.rods.dir < 0 ? 0 : 1] : []; }, 'rodl-2': function (P) { return !P.d.rods.one && P.d.rods.dir ? [P.d.rods.dir < 0 ? 0 : 1] : []; }, 'rod-cut': function (P) { return ['A', 'B', 'C', 'D', 'E'].map(function (g, i) { return P.d.rods.lock.filter(function (r) { return r[0] === g; }).length === 4 ? i : -1; }).filter(function (i) { return i >= 0; }); },
    'dump-l': function (P) { return ends(P.n.steam.valves.dump); }, 'circ-l': run('MCP'), 'cp-1-l': run('COND-1'), 'cp-2-l': run('COND-2'), 'feed-port': run('PFP'), 'cond-1': run('COND-1'), 'cond-2': run('COND-2'), circ: run('MCP'),
    'feed-main-1': function (P) { return [P.n.steam.feed_pump_speed[0] > 0.01 ? 1 : 0]; }, 'feed-main-2': function (P) { return [P.n.steam.feed_pump_speed[1] > 0.01 ? 1 : 0]; },
    'wrong-dir': function (P) { return P.r.bell.wrong_way ? [0, 1] : []; }, 'turning-gear': function (P) { return lit(P.s.brake > 0); }, 'thr-reset': function (P) { return lit(P.s.prot.throttle); }, 'scram-reset': function (P) { return lit(P.s.prot.scram); },
    'ahead-pos': function (P) { return ends(P.n.steam.valves.ahead); }, 'astern-pos': function (P) { return ends(P.n.steam.valves.astern); }, 'astern-guard': function (P) { return ends(P.n.steam.valves.guard, 0, 3); }, 'fstop-port': function (P) { return [P.d.stop[0] ? 2 : 0]; }, 'fstop-stbd': function (P) { return [P.d.stop[1] ? 2 : 0]; },
    'sstop-port': function (P) { return ends(P.s.core.orders.stop_open[0]); }, 'sstop-stbd': function (P) { return ends(P.s.core.orders.stop_open[1]); }, blowdown: function (P) { return ends(P.s.core.orders.blowdown); },
    'brl-em1': function (P) { return lit(mains(P).emergency_from === 'A' && !mains(P).edg.closed); }, 'brl-em3': function (P) { return lit(mains(P).emergency_from === 'B' && !mains(P).edg.closed); }, 'brl-em2': function (P) { return lit(mains(P).edg.closed); }, 'brl-tie': function (P) { return lit(mains(P).tie); }, 'brl-shore': function (P) { return lit(mains(P).shore.closed); },
    'bus-tie': function (P) { return [mains(P).tie ? 1 : 0]; }, 'shore-brk': function (P) { return [mains(P).shore.closed ? 1 : 0]; }, shed: function (P) { return lit(mains(P).shed); },
    'th-1': function (P) { return lit(mains(P).take_home === 1); }, 'th-2': function (P) { return lit(mains(P).take_home === 2); }, 'th-c': function (P) { return lit(P.n.ship.home_on); }, 'air-1': run('NI-P1'), 'air-2': run('SA-P1')
  };
  [1, 2].forEach(function (k) {
    LAMP['tg-brk-' + k] = function (P) { return [mains(P).tg[k - 1].closed ? 1 : 0]; }; LAMP['brl-tg' + k] = function (P) { return lit(mains(P).tg[k - 1].closed); }; LAMP['brl-dg' + k] = function (P) { return lit(mains(P).dg[k - 1].closed); }; LAMP['run-tg' + k] = function (P) { return lit(mains(P).tg[k - 1].running); }; LAMP['run-dg' + k] = function (P) { return lit(mains(P).dg[k - 1].running); };
    LAMP['cw-p' + k] = run('CW-P' + k); LAMP['sw-p' + k] = run('SW-' + k); LAMP['lo-p' + k] = run('LO-' + k); LAMP['evap-' + k] = function (P) { return [P.d.evap[k - 1] ? 1 : 0]; }; LAMP['cont-fan-' + k] = function (P) { return [mot(P, 'CC-P' + k).running ? 2 : 0]; };
  });
  [1, 2, 3, 4].forEach(function (k) { LAMP['pump-' + k + '-b'] = function (P) { var m = mot(P, 'PS-P' + k); return [!m.running ? 0 : P.s.services.el.pos['PS-P' + k] === 'full' ? 2 : 1]; }; });
  [1, 2, 3].forEach(function (k) { LAMP['charge-' + k + '-l'] = function (P) { var m = mot(P, 'SL-P' + k); return [!m.running ? 2 : P.s.services.el.pos['SL-P' + k] === 'full' ? 0 : 1]; }; }); [4, 5].forEach(function (k) { LAMP['booster-' + k] = run('SL-P' + k); });
  ['A', 'B', 'C', 'D', 'E'].forEach(function (g) { LAMP['grp_' + g + '-l'] = function (P) { return lit(P.d.rods.group === g); }; });
  each({ 'PS-3V': [0, 'gate_hot'], 'PS-4V': [0, 'gate_cold'], 'PS-5V': [1, 'gate_hot'], 'PS-6V': [1, 'gate_cold'] }, function (t, w) { LAMP['gate-' + t] = function (P) { return ends(P.n.core.loop.loops[w[0]][w[1]], 0, 2); }; });
  each({ 'pp-e1': ['PP-11V'], 'pp-e2': ['PP-12V'], 'pp-e3': ['PP-13V'], 'pp-e4': ['PP-30V'], 'pp-e5': ['PP-31V'], 'pp-c12': ['PP-1V', 'PP-3V'], 'pp-c34': ['PP-2V', 'PP-4V'] }, function (id, t) { LAMP[id] = pair(t); });
  each({ 'pp-e1': 'PP-11V', 'pp-e2': 'PP-12V', 'pp-e3': 'PP-13V', 'pp-e4': 'PP-30V', 'pp-e5': 'PP-31V' }, function (id, t) { each({ 'PP-11V': 'PP-26V', 'PP-12V': 'PP-27V', 'PP-13V': 'PP-28V', 'PP-30V': 'PP-37V', 'PP-31V': 'PP-38V' }, function (a, b) { if (a === t) LAMP['vl-' + b] = function (P) { return ends(pos(P, a)); }; }); });      /* a bed's or filter's two valves work as one in the engine */
  ['PP-32V', 'PP-33V'].forEach(function (t) { LAMP['vl-' + t] = function (P) { return [P.s.aux.backflush ? 1 : 0]; }; });

  function lamps(P, it) {
    var m, id = it.id, v; if (LAMP[id]) return LAMP[id](P);
    if ((m = /^rod-(\w+)-l$/.exec(id))) { v = P.r.gauges['rod-' + m[1]]; var r = P.r.truth.rods[m[1]]; return (v < 0.5 ? [0] : v > 57.5 ? [1] : []).concat(r.carriage_in - r.height_in > 1 ? [2] : []); }
    if ((m = /^vl-(.+)$/.exec(id))) return ends(pos(P, m[1])); if ((m = /^dk-DK-(\d+V)$/.exec(id))) return lit(pos(P, 'DK-' + m[1]) > 0.5); if ((m = /^dk-(DK-P\d)$/.exec(id))) return lit(mot(P, m[1]).running);
    if ((m = /^rm-(\d+)$/.exec(id))) return lit(P.n.radiation.channels['R' + m[1]].alarm);
    if (/^iso-..-/.test(id)) return [P.n.aux.isolation.shut ? 0 : 1]; if (/^brl-[a-l]$/.test(id)) return it.on || [];      /* feeder breakers: the engine never opens one */
    return [];
  }

  /* ---------------------------------------------------------------- strips and levers, 0 to 100 */
  function aux(tag) { return function (P) { return 100 * pos(P, tag); }; }
  var STRIP = { 'st-spray': function (P) { return 100 * P.s.core.orders.spray; }, 'st-pr3': function (P) { return 100 * P.s.core.orders.relief; }, 'st-pr2': function (P) { return 100 * P.s.core.orders.relief_block; }, 'st-sl6': aux('SL-6V'), 'st-sl121': aux('SL-121V'), 'st-sl9': aux('SL-9V'), 'st-pp6': aux('PP-6V'), 'st-pp7': aux('PP-7V'), 'st-pp8': aux('PP-8V'), 'st-cw39': aux('CW-39V'),
    'st-cw29': function (P) { return 100 * P.r.desk.cw_open; }, 'st-freg-port': function (P) { return 100 * P.n.steam.valves.feed[0]; }, 'st-freg-stbd': function (P) { return 100 * P.n.steam.valves.feed[1]; }, 'st-dump': function (P) { return 100 * P.n.steam.valves.dump; } };
  var SAMPLE = { containment: 'CONTAINMENT', shield: 'SHIELD AREA', manifold: 'WASTE GAS' }, MORE = { relief_line_temp: 'relief_line_f', letdown_temp: 'letdown_f', seal_water_temp: 'seal_tank_f', cooling_water_temp: 'cw_out_f', cont_dome_temp: 'containment_dome_f', cont_lower_temp: 'containment_lower_f' };

  /* alarms that hear a state, not a channel [estimate] */
  var EXPLAIN = { 32: ['surge_level'], 59: ['pump_amps_1', 'pump_amps_2', 'pump_amps_3', 'pump_amps_4'] };
  function explain(n) {
    var I = NSS.data.instruments, G = NSS.data.desk.GAUGES, chain = function (c) { var a = [c]; while (I.CHANNELS[c] && I.CHANNELS[c].sees) a.push(c = I.CHANNELS[c].sees); return a; }, root = function (c) { return chain(c).pop(); }, word = function (c) { return c.split('_')[0]; }, o = [];
    I.WINDOWS.forEach(function (w) { if (w.n !== +n) return; [w.ch, w.or].forEach(function (c) { if (!c) return; var amp = /^amps_p(\d)$/.exec(c); if (amp) o.push('pump_amps_' + amp[1]); /* the gauge named like the switch comes first */ var L = Object.keys(G).filter(function (g) { return root(G[g]) === root(c); }), far = function (g) { return G[g] === c ? 0 : word(G[g]) === word(c) ? 1 : 2; }; o = o.concat(L.sort(function (a, b) { return far(a) - far(b); })); }); });
    return o;
  }

  /* where the handles stand when the watch takes over: the word engraved there, or 0 to 100 */
  function handles(P) {
    var o = {}, d = P.d, sw = P.s.services.el.sw, up = function (w) { return w.toUpperCase(); }, C = NSS.console;
    C.ITEMS.forEach(function (it) { if (it.kind === 'set' && it.cmd && it.act === 'sel' && LAMP[it.id]) { var l = LAMP[it.id](P), w = it.parts.map(function (p) { return p.l; }); if (l.length) o[it.id] = w[l[l.length - 1]]; } if (STRIP[it.id]) o[it.id] = it.id === 'st-cw29' && P.s.services.cw.valve === 'auto' ? 'AUTO' : STRIP[it.id](P); });
    [1, 2, 3].forEach(function (k) { o['charge-' + k] = { half: 'HALF', full: 'FULL' }[sw['SL-P' + k]] || 'OFF'; o['diesel-' + k] = k === 3 ? up(P.s.services.el.edg.mode === 'auto' ? 'auto' : 'stop') : P.s.services.el.dg[k - 1].mode === 'auto' ? 'AUTO' : P.s.services.el.dg[k - 1].on ? 'START' : 'STOP'; });
    [1, 2, 3, 4, 5].forEach(function (k) { var h = P.s.services.el.heaters; var v = k === 5 ? (h['5A'] + h['5B']) / 2 : h[k]; o['heater-' + k] = v > 0.99 ? 'ON' : v > 0 ? 'AUTO' : 'OFF'; }); [1, 2, 3, 4].forEach(function (k) { o['amps-sel-' + k] = up(d.sel['amps_' + k]); });
    o['start-run'] = up(P.s.prot.mode); o['hi-temp-logic'] = up(P.s.prot.logic); o['hv-12'] = P.s.prot.out_of_service.CH1 ? 'OUT' : 'IN'; o['rod-speed'] = '' + d.rods.speed; o['rod-sel'] = d.sel.rod === 'off' ? 'OFF' : d.sel.rod; o['grp-sel'] = d.rods.group; o['tavg-sel'] = up(d.sel.tavg); o['pzr-lvl-sel'] = d.sel.pzr_level; o['press-sel'] = 'NO. ' + d.sel.pressure; o['rx-press-sel'] = 'NO. ' + d.sel.reactor_pressure;
    o['drum-port'] = up(d.sel.drum_port); o['drum-stbd'] = up(d.sel.drum_stbd); o['fc-ahead'] = d.fast.ahead ? 'FAST CLOSE' : 'NORMAL'; o['fc-astern'] = d.fast.astern ? 'FAST CLOSE' : 'NORMAL'; o['thr-ahead'] = 100 * d.lever.ahead; o['thr-astern'] = 100 * d.lever.astern; o.telegraph = P.order(d.answer); return o;
  }

  /* ---------------------------------------------------------------- the Outside Man: [what the button says, the desk's job, what of, place or share]. A job that is not here is not simulated */
  function onoff(j, on, off) { return [[on, j, , 'on'], [off, j, , 'off']]; }
  var JOBS = {
    fan: onoff('fan', 'Start it', 'Stop it'), b109: [['To its normal feed', 'fan_board', , 'normal'], ['To the other feed', 'fan_board', , 'alternate']], turning: onoff('turning_gear', 'Turning gear on', 'Turning gear off'), rodoil: onoff('third_oil_unit', 'Start it', 'Stop it').concat([['Top up the tank and reset the oil units after a trip', 'oil_reset']]), auxblr: onoff('aux_boiler', 'Boiler on', 'Boiler off'),
    mfp: [['Start pump 1', 'start_main_feed', '1'], ['Start pump 2', 'start_main_feed', '2'], ['Stop pump 1', 'stop_main_feed', '1'], ['Stop pump 2', 'stop_main_feed', '2']], takehome: [['On, fed by diesel 1', 'take_home', , 'diesel1'], ['On, fed by diesel 2', 'take_home', , 'diesel2'], ['Off', 'take_home', , 'off']],
    ni8: [['Open', 'service_air', , 'open'], ['Shut', 'service_air', , 'close']], emboard: [['Side A first', 'emergency_board', , 'A'], ['Side B first', 'emergency_board', , 'B']], radpoint: [['Containment air', 'sample_point', , 'containment'], ['Shield area', 'sample_point', , 'shield'], ['Waste gas manifold', 'sample_point', , 'manifold']],
    emcool: [['Stop emergency cooling', 'emergency_cooling_stop']].concat([0, 0.25, 0.5, 1].map(function (v) { return ['Cooler valve DK-20V to ' + 100 * v + ' %', 'emergency_cooling_valve', , v]; })).concat([['Start its slow makeup pump, DK-P3', 'emergency_makeup', , 'on'], ['Stop DK-P3', 'emergency_makeup', , 'off']]), backfl: [['Start', 'backflush', , 'open'], ['Stop', 'backflush', , 'close']],
    jackreg: [].concat.apply([], ['port', 'stbd'].map(function (k) { var n = k === 'port' ? 'Port' : 'Starboard'; return [0, 0.25, 0.5, 1].map(function (v) { return [n + ' feed by hand, ' + 100 * v + ' %', 'feed_by_hand', k, v]; }).concat([[n + ' feed back to the console', 'feed_by_hand', k, 'release']]); })),
    valve: [].concat.apply([], [['SL-60V', 'round SL-9V, seal pressure by hand'], ['SL-113V', 'flushing water to the primary pumps'], ['PD-35V', 'makeup from the waste tanks'], ['DK-25V', 'emergency cooling water to the pressurizer spray'], ['SP-3V', 'boric acid tank to emergency cooling']].map(function (q) { var t = q[0]; return [['Open ' + t + ', ' + q[1], 'hand_valve', t, 1], ['Shut ' + t + ', ' + q[1], 'hand_valve', t, 0]]; })),
    boron: [['Mix the 175 lb kept there into its tank. Then open SP-3V (Set a hand valve) and start DK-P3 (Run emergency cooling)', 'boric_acid', , 175]],
    tg: [].concat.apply([], ['1', '2'].map(function (k) { return [['Start number ' + k, 'generator', k, 'start'], ['Stop number ' + k, 'generator', k, 'stop']]; })), rodrun: [['The rod on the dial selector, 1 in out', 'single_rod', 'DIAL', 1], ['The rod on the dial selector, 1 in in', 'single_rod', 'DIAL', -1]],
    purge: [['With air', 'purge', , 'air'], ['With nitrogen', 'purge', , 'nitrogen'], ['Stop it', 'purge', , 'off']]
  };

  NSS.Plant = function (opts) {
    var K = NSS.desk, P = this, BY = {}, STEP = 0.25; opts = opts || {}; NSS.console.ITEMS.forEach(function (i) { BY[i.id] = i; });
    function look(r) { P.r = r; P.n = P.d.now; P.s = P.d.ship; if (P.s.prot.scram) P.bridge = false; }
    P.order = function (b) { return { stop: 'STOP', stand_by: 'STAND BY', finished: 'FINISHED WITH ENGINE' }[b.order] || (b.order === 'sea' ? 'FULL' : b.order.toUpperCase()) + ' ' + b.direction.toUpperCase(); };
    P.ask = function (name, a) { var w = K.command(P.d, name, a); return w; };
    P.load = function (d) { P.d = d; P.bridge = false; P.told = d.report; P.sent = ''; look(K.read(d)); P.why = P.s.prot.scram ? P.s.prot.scram.t : null; };
    P.jobs = function (id) { return (JOBS[id.slice(4)] || []).map(function (j) { return j[0]; }); };
    /* how long he takes: the engine's own times, the shortest and the longest of what the job can be */
    P.minutes = function (id) { var t = (JOBS[id.slice(4)] || []).map(function (j) { return NSS.data.desk.JOBS[j[1]]; }); if (!t.length) return ''; var a = Math.min.apply(null, t), b = Math.max.apply(null, t); return a === b ? '' + a : a + ' to ' + b; };
    P.job = function (id, i) {
      var j = JOBS[id.slice(4)][i], a = { id: j[1], target: j[2] === 'DIAL' ? P.d.sel.rod : j[2] }, w; if (j[2] === 'DIAL' && a.target === 'off') return WHY['no rod']; if (typeof j[3] === 'number') a.demand = j[3]; else a.position = j[3];
      w = P.ask('outside_man', a); if (!w) P.sent = j[0]; look(K.read(P.d)); return why(w) || 'He is on his way: ' + j[0] + '. About ' + Math.round(P.d.man.left_s / 60) + ' minutes.';
    };
    P.knots = function () { return Math.abs(P.n.ship.knots) < 0.05 ? 0 : P.n.ship.knots; };
    /* said once: the Outside Man's report, or that the engine has stopped */
    P.news = function () {
      var h = P.r.held ? 'The simulation has stopped: ' + P.r.held_why + '. Choose Start over in the Start menu.' : ''; if (h) { if (P.dead) return; P.dead = true; return h; } P.dead = false;
      if (P.note) { h = P.note; P.note = ''; return h; }
      var r = P.d.report; if (!r || r === P.told) return; P.told = r; return 'The Outside Man reports: ' + (P.sent || 'the job') + (r.why ? '. Could not do it. ' + why(r.why) : ': done.');
    };
    /* why she scrammed, once for each scram; '' for a scram by hand */
    P.cause = function () { var s = P.s.prot.scram; if (!s) { P.why = null; return; } if (P.why === s.t) return; P.why = s.t; return s.first === 'manual' ? '' : 'The reactor scrammed: ' + trips([s.first]) + '.'; };
    /* the instructor: break a thing, or mend it (want false); without a wish, the other of the two. What is broken is read from the ship, so that Start over mends it too */
    P.broken = function () { var s = P.d.ship, hole = function (l) { var b = s.breaks.filter(function (q) { return q.node === l + '_cold_reactor'; })[0]; return { in2: b ? b.in2 : 0, inside: true }; }, t = { primary_line: { port: hole('port'), stbd: hole('stbd') }, steam_line: s.torn, feed_line: s.feed_torn }; return NSS.console.CASUALTIES.filter(function (c) { var n = t[c[3]][c[4]]; return n.in2 === c[5].in2 && n.inside === !!c[5].inside && !!n.metered === !!c[5].metered; }).map(function (c) { return c[0]; }); };
    P.casualty = function (id, want) { var c = NSS.console.CASUALTIES.filter(function (q) { return q[0] === id; })[0]; if (!c) return; var on = want === undefined ? P.broken().indexOf(id) >= 0 : !want, w = K.fault(P.d, c[3], c[4], on ? { in2: 0 } : c[5]); return w ? why(w) : on ? 'mended' : 'broken'; };
    P.reset = function () { P.load(K.restore(P.zero)); };
    /* another starting point; each is settled once, in about 3 s, and kept. Start over then goes back to this one */
    P.begin = function (name) { P.zero = kept[name] || (kept[name] = K.save(K.create({ lineup: name }))); P.from = name; P.reset(); }; P.askScram = function () { P.bridge = true; };
    P.callOrder = function (i) { P.ask('telegraph_order', bell(BY.telegraph.pos[i])); look(K.read(P.d)); };
    P.send = function (id, command, q) {
      var up = q.up, w; if (up && !/^rod-ctl/.test(id)) return;      /* a push button acts when it goes down */
      if (command === 'alarm_silence' || command === 'alarm_ack' || command === 'alarm_reset') w = P.ask(command, {});
      else if (ODD[command]) w = ODD[command](P, q.target, q, id);
      else { var a = { id: ID[command] ? ID[command](q.target) : q.target }; if (q.demand !== undefined) a.demand = q.demand / 100; else if (q.position !== undefined) a.position = WORD[command] ? WORD[command](q.position) : low(q.position); w = P.ask(command, a) || ALIKE[command]; if (w && w === ALIKE[command]) { look(K.read(P.d)); return w; } }
      look(K.read(P.d)); return why(w);
    };
    P.read = function (id) {
      var it = BY[id], g = P.r.gauges, m; if (id === 'display_power') return P.s.ins.live; if (id === 'bridge_order') return P.order(P.d.bell); if (id === 'rm-point') return SAMPLE[P.n.radiation.sample]; if (id === 'shaft_revs') return P.n.ship.turns; if (id === 'ship_clock') return (8 * 3600 + P.s.t) % 86400;
      /* the startup recorder's pens: the lowest of their channels still on its scale, whose whole range is 0 to 10 [both estimates] */
      if (id === 'start_red' || id === 'start_green') return !P.s.ins.live ? null : id === 'start_red' ? pen(P.s.prot, ['CH2', 'CH4']) : pen(P.s.prot, ['CH1', 'CH3', 'CH5']);
      if (Object.prototype.hasOwnProperty.call(g, id)) return g[id]; if (MORE[id]) return P.n.instruments.gauges[MORE[id]];
      if ((m = /^(st-.+)-m$/.exec(id)) && STRIP[m[1]]) return STRIP[m[1]](P); if (id === 'st-cw29') return STRIP[id](P); if (id === 'st-freg-port' || id === 'st-freg-stbd') return 100 * P.r.desk.feed[id === 'st-freg-port' ? 0 : 1]; if (id === 'thr-ahead') return 100 * P.d.lever.ahead; if (id === 'thr-astern') return 100 * P.d.lever.astern;
      if (it && (it.kind === 'set' || it.kind === 'heaters' || it.limit)) return P.s.ins.live ? lamps(P, it) : [];      /* the lamps burn on the supply of the instruments [estimate] */
    };
    P.alarms = function () { return P.n.instruments.lit.map(Number); };
    /* the gauges that explain an alarm: those on the channel its switch hears, or on what that channel sees */
    P.explain = function (n) { return EXPLAIN[n] || (EXPLAIN[n] = explain(n)); };
    P.step = function (sec) { var n = Math.max(1, Math.ceil(sec / STEP - 1e-9)), r; for (var i = 0; i < n; i++) r = K.step(P.d, sec / n); look(r); };
    P.handles = function () { return handles(P); };
    /* the reactor as it is, not as the gauges say: for the drawing beside the board (nss_reactor_pane.js) */
    P.cut = function () { var c = P.n.core, L = c.loop, v = Math.max.apply(null, [L.pass2, L.pass3].map(function (q) { return root.RD.pwr2.water.voidFraction(q.h_out, L.P); })); return { rods: P.r.truth.rods, pick: P.d.rods.group, power: c.thermal_mw / NSS.data.protection.FULL_MW, water: { in: c.T_in_c, mid: L.T.lower_plenum, out: c.T_out_c }, level_in: L.vessel.water < 0.999 ? L.vessel.level_in : null, flow: Math.abs(L.flow_frac) < 0.002 ? 0 : L.flow_frac, scram: !!P.s.prot.scram, boils: v > 0.005 && L.vessel.level_in > NSS.data.loop.VESSEL_LEVEL.in[1] }; };
    var kept = {}; P.from = opts.desk ? '' : opts.lineup || 'in_port'; P.load(opts.desk || K.create({ lineup: P.from })); P.zero = K.save(P.d); if (P.from) kept[P.from] = P.zero;
  };
  NSS.Plant.WHY = WHY; NSS.Plant.TRIP = TRIP; NSS.Plant.ALIKE = ALIKE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
