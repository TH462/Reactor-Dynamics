/* RD.BoardSystems: what runs and what does not, on the desktop board of 1.13 (owner, 2026-12-27: "I think if any system is running it has its running animation if its shut off then it goes dull grey.").
 * One place answers for pipes, pumps, valves, tanks and words: stateOf(system, snapshot) =
 *   run     water moves: its colour, its marks, a turning wheel
 *   noflow  the pump turns against a pressure it cannot reach: its colour, no marks, a turning wheel, NO FLOW
 *   ready   off, and would start by itself: grey, with its mode word
 *   fault   it should run and does not: grey, the pump ringed in the warning colour
 *   off     grey
 * hook() lays these over the board's own driver while the desktop board is on; the classic board and the phone never ask.
 * It also holds the parts only this board draws: the lying cooler, the boric acid tank and the ends of pipes that come from below the diagram. */
(function () {
  'use strict';
  var RD = globalThis.RD = globalThis.RD || {};
  /* THREE CHOICES of the owner's, each to be turned round here alone */
  var PICKS = {
    acidWithMakeup: true,       // the boric acid runs too while lost water is replaced: that water carries the plant's own boron
    returnByInjection: true,    // the cooldown system returns through the injection pipe, as in a real plant (WTSM 5.1, ML11223A219); false: a pipe of its own
    injectionTankOff: true      // the injection tank stands below the diagram and only its pipe comes in; false: a small tank beside the pump
  };
  var GREY = -400, ACID = -500;   // two "temperatures" std_pipe.js draws as a dull grey without marks, and as boric acid
  var SI = 'imrobnzlha1', CHG = 'imrqp87ueqb', FEED = 'imrobph7xrq', COND = 'imrqvzbd9hd', AFW = 'ims2k81zwi8', AFWV = 'imrpp2g2m8k', T_AFW = 'ims31q71cmu', ACCV = 'imrppxt2aqd', MIX = 'ims3x01kvp4';
  /* The drawing is the plant, the words are its gauges (owner, 2026-12-25: a true cutaway): the driver's own drawn values, and the instruments while a word is asked for */
  var gauges = false;
  function I(s) { return s ? (!gauges && base ? base.drawn(s) : s.instruments) || {} : {}; } function T(s) { return (s && s.true_state) || {}; } function C(s) { return (s && s.control_state) || {}; }
  var CHECK = 'pvCheck', SI_IN = 'pms3ytv6lm2';
  var MIN = 1e-6, GPM = 450000, base = null, topping = false;
  function chg(s) { return I(s).charging_flow || 0; }
  function net(s) { return ((T(s).charging_flow_actual || 0) + (T(s).seal_injection_flow_actual || 0) - (T(s).letdown_flow_actual || 0)) * GPM; }   // gpm the plant gains
  /* Lost water is being replaced: more goes in than comes out. The charging pump hunts by 2 gpm each second round its mean, so the mean is asked: half a minute of the plant's time, and never more than a tenth of one picture
   * (at 3600x one picture is six minutes). MEASURED 2026-12-27, two hours at rest, four starts, 1x to 3600x: the mean stays under 1.0 gpm. On above 1.2, off again below 0.6; a flow above 3 at the start of a plant is believed at once */
  var mean = 0, at = null;
  function refill(s) {
    var n = net(s), t = (s.metadata || {}).sim_time || 0, dt = t - at; if (at === null || dt < 0 || dt > 3600) { mean = n > 3 ? n : 0; topping = false; } else if (dt > 0) mean += (n - mean) * Math.min(0.1, 1 - Math.exp(-dt / 30));
    at = t; topping = mean > 1.2 || topping && mean > 0.6; return topping;
  }
  function stateOf(k, s) {
    var i = I(s), t = T(s), c = C(s), a;
    if (k === 'injection') return i.hpi_flow > 1e-4 ? 'run' : t.eccs_pumps_running ? 'noflow' : t.hpi_active ? 'fault' : 'ready';
    if (k === 'cooldown') return !i.rhr_valve_open ? 'off' : i.rhr_running === true ? 'run' : 'fault';   // not eccs_mode: it stays "rhr" with the pump dead (measured)
    if (k === 'seal') return (t.seal_injection_flow_actual || 0) > MIN ? 'run' : 'off';
    if (k === 'charging') return !c.charging_pump_running ? 'off' : chg(s) + (t.seal_injection_flow_actual || 0) > MIN ? 'run' : 'fault';
    a = stateOf('charging', s) === 'run';
    if (k === 'makeup') return c.boron_adjust ? a ? 'run' : 'fault' : a && refill(s) ? 'run' : 'off';
    if (k === 'acid') return c.boron_adjust > 0 ? a ? 'run' : 'fault' : !c.boron_adjust && a && PICKS.acidWithMakeup && refill(s) ? 'run' : 'off';
    if (k === 'aux') return i.afw_flow > 1e-4 ? 'run' : ((base && base.comp({ id: AFW }, s)) || {}).motor || ((base && base.comp({ id: AFW }, s)) || {}).turbine ? 'noflow' : 'ready';
    return '';
  }
  function wet(q) { return q === 'run' || q === 'noflow'; }
  /* pipe -> the system it goes with; '' = its own flow says it */
  var OF = { pvRhr: 'cooldown', pvRhrBack: 'cooldown', pvSiOut: 'injection', pms3x1rbkod: 'injection', pvMake: 'makeup', pvAcid: 'acid', pvLetHot: '', pvSeal: 'seal', pvChgCold: '', pvFwCold: '', pms3x29yoq0: 'charging', pms3x28fhhm: 'charging', pms31ro0qi0: 'aux', pms3kx59u4x: 'aux',
    pms3l178g39: '', pms3l18h7og: '', pms3x3czo4r: '', pms3l053p3x: '', pms2ihy5skm: '', pmrr0uryodr: '', pmrr0ustj2z: '', pms31qm4iqh: '', pms31qjbqhy: '', pms3l83etan: '', pms3l89l83h: '' };
  /* THE SAFETY VALVE ON THE STEAM PIPE (owner, 2026-12-28), drawn from the plant's own flag. It stands between the atmospheric dump and the main steam valve, so that short stretch also runs while it alone passes steam */
  var SG_SAFE = 'pvSgSafe', SAFE_TEE = 'pvSgSafeTee', TO_SAFE = 'pvToSafe', TO_MSIV = 'pmsgu7yzs7q', PAST = 'pmsgu7mar1c', T_ADV = 'imsgu622dld', ADV = 'imsgu6qi776', TO_AIR = 'pvToAir', FIRST = 'pmsgu7y5cn4'; function lifts(s) { return I(s).sg_safety_open === true; }
  var RUN = { pvRhr: ['rhr', 1], pvRhrBack: ['rhr', 1], pvMake: ['make', 0.6], pvAcid: ['acid', 0.4] };
  function line(s) { return stateOf('injection', s) === 'run' ? 'injection' : stateOf('cooldown', s) === 'run' && PICKS.returnByInjection ? 'cooldown' : 'injection'; }   // whose water stands in the shared pipe
  function shareSpeed(id, s) { var add = C(s).boron_adjust > 0 ? share(s) : 0.5; return Math.max(0.15, id === 'pvAcid' ? 1.2 * add : 1.2 * (1 - add)); }
  /* MEASURED at 613 ppm: the normal rate mixes 1762 ppm, 70 % acid and 30 % water; four times the rate is acid alone. In between by the rate asked for, at the charging flow there is (1.73: the same two measurements) */
  function share(s) { var f = (chg(s) + (T(s).seal_injection_flow_actual || 0)), cb = T(s).boron_ppm || 0, ask = C(s).boron_adjust || 0; if (!(f > MIN) || !(ask > 0)) return 0; return Math.max(0, Math.min(1, (cb + ask / (1.73 * f)) / 2500)); }
  /* THE COOLDOWN SYSTEM ALONE: its water goes from the hot leg to the cold leg and through the reactor, not through the steam generator. Ginna's own overpressure report (Westinghouse, 1991, ML17262A378, 1.3.2.3):
   * "when the reactor coolant has been cooled down without sufficient circulation, for instance by use of the residual heat removal loop not augmented by the flow from a reactor coolant pump. Under these circumstances the steam
   * generator secondary side water and the primary side water in the steam generator tubes will remain at an average temperature higher than that of the reactor coolant." The plant has one flow for the whole loop and holds it at the
   * cooldown pump's own 1000 gpm (63 kg/s) then (pwr2_engine.js, circulation_kgs): the published flow stands there (the meter, rcs_tap_flow_pct, reads about 0: this rule needs the ring), 3.867 to 3.870 % (MEASURED 2026-12-27, cold and hot shutdown; 1.3 % with the system isolated, 5.7 to 6.5 % in a blackout from full power, 132 % with the pump on). More natural circulation than that, and a turning coolant pump, read otherwise:
   * then the whole loop is drawn moving, as before. DECLARED: the drawing's rule, not the engine's */
  function alone(s) {
    var E = RD.pwr2 || {}, R = E.rhr && E.rhr.RHR, P = E.sources && E.sources.PUMP, q = T(s).pump_flow_pct;
    var tap = T(s).rcs_tap_flow_pct;   // the flow past the pump since 2026-12-27: beside a loop that circulates by itself the held figure is the same, and the pipes there do run
    if (tap != null) return stateOf('cooldown', s) === 'run' && !T(s).pump_running && tap <= 0.5 && q - tap > 0.5;
    return !!(R && P && q != null) && stateOf('cooldown', s) === 'run' && Math.abs(q - 100 * R.circulation_kgs / P.mdot_rated) < 0.02;
  }
  /* HYDROGEN LEAVING THROUGH THE RELIEF LINE (owner, 2026-12-29: "I don't see any gas going out on this step"): bubbles in its water only while the plant's own stock of hydrogen falls, and none before (MEASURED: with the block
   * valve opened at 7 h 30 min the line passes water alone for some 80 minutes). By volume at the line's own pressure: gas PV = nRT, water by its weight. With a break open as well the plant does not say which way the gas goes: then none */
  var VENT = { pms3tda86bw: 1, pms3tcop5ni: 1, pms3tdwi5n9: 1 }, stock = null;
  function vented(s) {
    var t = T(s), at = (s.metadata || {}).sim_time, kg = t.rcs_h2_kg, w = t.relief_flow_kgs; if (!num(kg) || !num(at)) return 0; var dt = stock ? at - stock.t : -1;
    if (!stock || dt < 0 || dt > 900) { stock = { t: at, kg: kg, v: 0 }; return 0; }
    /* the plant takes the gas out of its stock every few seconds (MEASURED: 15 g each 3 to 6 s at 9 h 27 min), so the rate is from one fall to the next, and 12 s without one is the end of it */
    if (kg < stock.kg - 1e-6 && dt > 0) { var p = Math.max(0.3, I(s).primary_pressure || 0) * 1e6, gas = (stock.kg - kg) / dt / 0.002016 * 8.314 * ((t.tavg_c || 290) + 273) / p, v = gas / (gas + Math.max(0.01, w) / 750), old = stock.r; v = old ? old + 0.3 * (v - old) : v;
      stock = { t: at, kg: kg, r: v, v: Math.max(0.15, Math.min(0.3, Math.round(v * 10) / 10)) }; }   // from 0.15 on: below it std_pipe.js draws a bubble too faint to see; to 0.3: above it draws long slugs, and one fall to the next swings between 0.2 and 0.5
    else if (kg > stock.kg || dt > 12) stock = { t: dt > 12 ? at : stock.t, kg: kg, r: dt > 12 ? 0 : stock.r, v: dt > 12 ? 0 : stock.v };
    if (!(w > 0) || t.leak_flow > 0) return 0;
    return stock.v;
  }
  /* the loop from the suction round through the steam generator and the pump to the return; the last one lies between charging and the return and carries the charging water */
  var BEYOND = { pvHotSg: 1, pms2kovvgnh: 1, pms2kozvu94: 1, pms2kp1148p: 1, pmColdSpray: 2 };
  var last = 0; function held(v) { if (Math.abs(v - last) > 0.15) last = v; return last; }   // charging at rest swings between two steps of speed every second (measured)
  /* between the steam dump's branch and the governor valve steam moves only while the turbine takes it: with the turbine tripped and the dump open that stretch was drawn running into a shut valve */
  var TO_GOV = 'pmsgu156z57', T_DUMP = 'imsgu024ehh'; function toTurbine(s) { return !!(base.flow('pmrr499yfkb', s) || {}).active; }
  function sprayed(s) { var f = base.flow(SPRAY, s); return f && charged(s) ? Object.assign({}, f, { v: 0, strat: 0 }) : f; }   // steam in the cold leg is not in the charging water
  function flow(id, s) {
    if (id === 'pms3ytv6lm2') { var q = line(s), f = base.flow('pms3ytv6lm2', s); return q === 'cooldown' ? { speed: 1, active: true, phase: null, dir: 1, sys: 'siline', v: null, strat: 0 } : Object.assign({}, f, { sys: 'siline' }); }
    if (id === 'pvSiOut') return base.flow('pms3ytv6lm2', s);
    if (id === 'pvSeal') return { speed: 0.3, active: stateOf('seal', s) === 'run', phase: null, dir: 1, sys: 'seal', v: null, strat: 0 };
    if (VENT[id]) { var gas = vented(s), rl = base.flow(id, s); return rl && gas && rl.phase === 'water' ? Object.assign({}, rl, { v: gas, strat: 0 }) : rl; }
    if (RUN[id]) { var on = stateOf(OF[id], s) === 'run'; if (id === 'pvMake' && C(s).boron_adjust > 0 && share(s) > 0.985) on = false; return { speed: OF[id] === 'cooldown' ? 1 : shareSpeed(id, s), active: on, phase: null, dir: 1, sys: RUN[id][0], v: null, strat: 0 }; }
    /* on this board the cooldown system leaves and enters at the outer ends of these two, so the reactor's side reaches as far, and the short piece at the pump carries the charging water: all at the reactor's speed */
    if (alone(s) && (id === 'pms2ktjq4ma' || id === 'pms3yu50gqp' || BEYOND[id] === 2 && chg(s) > MIN)) return base.flow('pms2ktktnan', s);
    if (BEYOND[id]) { var w = base.flow(id === 'pvHotSg' ? 'pms2ktjq4ma' : id, s); return w && alone(s) ? Object.assign({}, w, { active: false, speed: 0, sys: 'beyond' }) : w; }   // a name of its own: at speed 0 it would stop the clock of the rest of the loop
    /* the two pieces before the main steam valve: past the safety valve's branch steam moves only while the pipe behind the valve runs, up to that branch also while the safety valve blows. With one clock for the whole header both ran against a shut valve whenever only the relief to air was open */
    /* the branch down to the relief to air: on this board the valve stands at its end (owner, 2026-12-28), so the pipe runs while the valve passes steam, faster the wider it is open, in steps so that a small change writes nothing */
    if (id === TO_AIR) { var a = base.comp({ id: ADV }, s) || {}, am = base.flow(TO_MSIV, s); return am && Object.assign({}, am, { active: !!a.flowing, speed: 0.3 + 0.25 * Math.ceil(3 * (a.openFrac || 0) - 0.05), sys: 'toair' }); }
    /* the first pipe from the steam generator, whose break before the main steam valve stands at its very start: past the hole steam moves only toward something open (review, 2026-12-28: marks ran on into three shut valves) */
    if (id === FIRST) { var g = base.flow(FIRST, s); return g && Object.assign({}, g, { active: !!g.active && (!!(flow(TO_SAFE, s) || {}).active || !!(base.comp({ id: ADV }, s) || {}).flowing) }); }
    if (id === TO_SAFE || id === TO_MSIV) { var m = base.flow(TO_MSIV, s), past = !!(base.flow(PAST, s) || {}).active; return m && Object.assign({}, m, { active: past || id === TO_SAFE && lifts(s), speed: m.speed || 0.3, sys: id === TO_SAFE ? 'tosafe' : 'tomsiv' }); }
    if (id === SPRAY) return sprayed(s);
    if (TWIN[id]) return flow(TWIN[id], s);   // the same water on both sides of its heat exchanger
    var b = base.flow(id, s); if (id === TO_GOV && b) return Object.assign({}, b, { active: b.active && toTurbine(s), sys: 'togov' });   // a clock of its own, always, and its speed kept: the board hands a pipe over to another clock only at a new speed above 0
    if (b && OF[id] === 'charging') { var r = stateOf('charging', s) === 'run'; b = base.flow('pms3x29yoq0', s); /* one circuit, one speed: with two the marks were set back at every picture */ return Object.assign({}, b, { active: r, speed: r ? held(b.speed || 0.5) : 0, sys: 'chgsuct' }); }
    return b;
  }
  /* THE WATER ROUND THE TWO HEAT EXCHANGERS (owner, 2026-12-28): the plant's own temperature of each pipe, on the desktop and on the phone. In steps of 4 °C that let go late: charging hunts by a gpm or two each second. Main feed
   * past its heaters is 435 °F at every load, as the plant has it; the classic board's stand-in follows the load. What enters the steam generator is mixed with the auxiliary feed */
  var HEAT = { pvLetHot: 'tcold_c', pms3l18h7og: 'letdown_cooled_temp_c', pms3l178g39: 'charging_temp_c', pmrr0ustj2z: 'feedwater_temp_c', pms31qm4iqh: 'feedwater_temp_c', pms31qjbqhy: 'sg_feed_temp_c' },
    TWIN = { pvLetHot: 'pms3l18h7og', pvChgCold: 'pms3l178g39', pvFwCold: 'pmrr0ustj2z' }, COLD_OF = { pvChgCold: 'pms3x29yoq0', pvSeal: 'pms3x29yoq0', pvFwCold: 'pmrr0uryodr' }, step = {};
  /* charging hunts by a gpm or two each second, and with it both temperatures behind the regenerative heat exchanger: the drawn water takes some 8 s to follow. A jump in time (a rewind, a fast clock) goes straight to the plant's value */
  var warmth = {}; function calm(id, v, s) { var t = (s.metadata || {}).sim_time, h = warmth[id], dt = h ? t - h.t : -1; if (!(dt >= 0 && dt < 15)) { warmth[id] = { t: t, v: v }; return v; } h.v += (v - h.v) * (1 - Math.exp(-dt / 8)); h.t = t; return h.v; }
  /* THE SPRAY LINE carries the water that arrives. With the coolant pump stopped that is the charging pumps' (true since #973), and it comes from behind the regenerative heat exchanger: "the auxiliary spray line is routed from the
   * outlet of the regenerative heat exchanger to the pressurizer spray line" (WTSM 4.1, ML11223A214), so it has the charging water's own temperature: 140 F with letdown shut while the cold leg stands at 498 F (measured) */
  var SPRAY = 'pms3ytzwwqw'; function charged(s) { return C(s).spray_source === 'charging' && num(T(s).charging_temp_c); }
  function water(id, s) { if (id === SPRAY) return charged(s) ? water('pms3l178g39', s) : base.temp(SPRAY, s); if (COLD_OF[id]) return base.temp(COLD_OF[id], s); var v = HEAT[id] ? T(s)[HEAT[id]] : null; if (!num(v)) return base.temp(TWIN[id] || id, s); v = calm(id, v, s); if (step[id] == null || Math.abs(v - step[id]) > 3) step[id] = Math.round(v / 4) * 4; return step[id]; }
  /* what leaves the steam generator (comp_steam_generator.js steamOut): a break before the main steam valve takes its steam where the first pipe begins, so the dome and the nozzle run while that pipe stands */
  function leaves(s) { var g = base.flow(FIRST, s) || {}, f = flow(FIRST, s) || {}, F = RD.FailArt, hole = F && F.passes && F.passes('steam-in', s); return { moving: !!f.active || !!g.active && !!hole, speed: g.speed || 0.3 }; }
  function fed(id, p, s) { if (!p) return p; return Object.assign({}, p, id === 'steamGenerator' ? { feedC: water('pms31qjbqhy', s), steamOut: leaves(s) } : { temp: water(id === FEED ? 'pms31qm4iqh' : 'pms31qjbqhy', s) }); }
  function temp(id, s) {
    if (id === 'pms3ytv6lm2') { if (line(s) === 'cooldown') return I(s).tcold; return wet(stateOf('injection', s)) ? base.temp(id, s) : GREY; }
    if (id === 'pvHotSg') return base.temp('pms2ktjq4ma', s);
    if (id === SPRAY) return water(id, s);
    if (id === TO_SAFE || id === TO_AIR) return base.temp(TO_MSIV, s);
    if (!(id in OF)) return base.temp(id, s);
    var k = OF[id]; if (k ? id === 'pvMake' ? !flow(id, s).active : !wet(stateOf(k, s)) : !(flow(id, s) || {}).active) return GREY;
    return id === 'pvRhr' ? I(s).thot : id === 'pvRhrBack' ? I(s).tcold : id === 'pvAcid' ? ACID : id === 'pvSiOut' || id === 'pvMake' ? base.temp(id === 'pvSiOut' ? 'pms3ytv6lm2' : 'pms3x28fhhm', s) : water(id, s);
  }
  /* a tee runs at the speed of the pipe `of`: at another, both would write its marks at every picture */
  function legs(main, on, b, c, s, of) { return { temp: main, contents: 'water', flowing: on, speed: (flow(of, s) || {}).speed || 1, legB: b ? 'in' : 'off', legC: c ? 'in' : 'off' }; }
  function comp(item, s) {
    var id = item.id, p, q, o;
    if (id === 'pvRhrValve') { o = I(s).rhr_valve_open; q = stateOf('cooldown', s); return { openFrac: o ? 1 : 0, contents: 'water', temp: temp('pvRhr', s), flow: q === 'run', speed: 1, sys: 'rhr' }; }
    if (id === 'pvRhrPump') { q = stateOf('cooldown', s) === 'run'; return { running: q, speed: q ? 0.6 : 0, temp: temp('pvRhr', s) }; }
    if (id === 'pvCooler') { q = stateOf('cooldown', s) === 'run'; return { on: q && C(s).rhr_hx_fraction > 0, wet: q, temp: temp('pvRhrBack', s) }; }
    if (id === CHECK) { p = RD.PwrBoardDriver; return { open: !!(p.pipeFlow(SI_IN, s) || {}).active, temp: p.pipeTemp(SI_IN, s) }; }   // the water itself opens it, so it goes by the flow in its pipe: the cooldown system's water passes it too
    if (id === 'pvAcidTank') return { on: stateOf('acid', s) === 'run' };
    if (id === SG_SAFE) { p = base.comp({ id: 'imsgu6qi776' }, s); return p && { openFrac: lifts(s) ? 1 : 0, flowing: lifts(s), contents: p.contents, temp: p.temp }; }
    if (id === SAFE_TEE) { p = base.comp({ id: T_ADV }, s); q = flow(TO_SAFE, s) || {}; return p && Object.assign({}, p, { flowing: !!q.active, speed: q.speed || 0.3, legA: 'in', legC: lifts(s) ? 'out' : 'off' }); }
    if (id === T_ADV) { p = base.comp(item, s); return p && Object.assign({}, p, { flowing: !!(flow(FIRST, s) || {}).active }, lifts(s) ? { legB: 'out' } : null); }
    if (id === T_DUMP) { p = base.comp(item, s); return p && Object.assign({}, p, { legB: p.legB === 'out' && toTurbine(s) ? 'out' : 'off' }); }
    if (id === 'pvRhrTee') { p = base.comp({ id: 'ims2kt7fu64' }, s) || {}; return Object.assign({}, p, { legC: stateOf('cooldown', s) === 'run' ? 'out' : 'off' }); }
    if (id === 'pvRhrRet') { if (!PICKS.returnByInjection) return Object.assign({}, base.comp({ id: 'ims3yt5oyp8' }, s), { legC: stateOf('cooldown', s) === 'run' ? 'in' : 'off' }); q = flow('pms3ytv6lm2', s); return legs(temp('pms3ytv6lm2', s), q.active, stateOf('injection', s) === 'run', stateOf('cooldown', s) === 'run', s, 'pms3ytv6lm2'); }
    if (id === 'pvAcidTee') { q = flow('pvMake', s).active; o = stateOf('acid', s) === 'run'; return legs(q ? temp('pvMake', s) : o ? ACID : GREY, q || o, q, o, s, 'pvMake'); }
    if (id === 'pvSealA' || id === 'pvSealB' || id === 'pvEdgeSi' || id === 'pvEdgeMake' || id === 'pvRegen') return {};
    if (id === 'pvHeater') return { on: !!(flow('pmrr0ustj2z', s) || {}).active };
    p = base.comp(item, s); if (!p) return p;
    if (id === 'steamGenerator' || id === T_AFW) return fed(id, p, s); if (id === FEED) p = fed(id, p, s);
    if (id === SI) { q = stateOf('injection', s); o = wet(q); return Object.assign({}, p, { running: o, speed: q === 'run' ? p.speed || 0.3 : o ? 0.3 : 0, temp: temp('pvSiOut', s) }); }   // it turns when its motor does, not when water moves; the cooldown system has its own pump here
    if (id === CHG) { q = stateOf('charging', s) === 'run'; return Object.assign({}, p, { running: q, speed: q ? 0.8 : 0, temp: q ? p.temp : GREY }); }   // seal water counts: at charging 0 the pump still gives 5 gpm (measured)
    if (id === MIX) { q = stateOf('charging', s) === 'run'; return legs(q ? p.temp : GREY, q, flow('pvMake', s).active || stateOf('acid', s) === 'run', q, s, 'pms3x29yoq0'); }
    if (id === FEED && !(flow('pmrr0ustj2z', s) || {}).active) return Object.assign({}, p, { running: false, speed: 0, temp: GREY });   // the feed flow it goes by counts auxiliary feed too: with main feed isolated it stood blue between two gray pipes
    if (id === FEED || id === COND) return p.running ? p : Object.assign({}, p, { temp: GREY });
    if (id === AFWV) return Object.assign({}, p, { temp: temp('pms31ro0qi0', s) });
    if (id === ACCV) return Object.assign({}, p, { temp: temp('pms3x3czo4r', s) });
    return p;
  }
  /* on(): 'systems' = this arrangement, all of the above; 'steam' = the phone's, which has the desktop's safety valve and otherwise the driver's own rules */
  var STEAM = {}; Object.keys(HEAT).concat(Object.keys(TWIN), [FEED, T_AFW, 'steamGenerator', SPRAY, 'pvRegen', 'pvHeater', CHECK, 'pms3tda86bw', 'pms3tcop5ni', 'pms3tdwi5n9'], [SG_SAFE, SAFE_TEE, TO_SAFE, TO_MSIV, T_ADV, FIRST]).forEach(function (i) { STEAM[i] = 1; });
  function hook(d, on) {
    if (d.__sys) return; d.__sys = true; var f0 = d.pipeFlow, t0 = d.pipeTemp, c0 = d.compProps;
    base = { flow: function (i, s) { return f0.call(d, i, s); }, temp: function (i, s) { return t0.call(d, i, s); }, comp: function (i, s) { return c0.call(d, i, s); }, drawn: function (s) { return d.drawn ? d.drawn(s) : s.instruments; } };
    var mine = function (i, s) { var w = s && on(); return w === 'steam' ? !!STEAM[i] : !!w; };
    /* the phone keeps the driver's rules for what moves (no grey pipes): there the two exchangers only bring their temperatures */
    var warm = function (i, s) { return on() === 'steam' && (HEAT[i] || TWIN[i] || i === FEED || i === T_AFW || i === 'steamGenerator' || i === SPRAY); };
    d.pipeFlow = function (i, s) { return mine(i, s) ? warm(i, s) ? i === SPRAY ? sprayed(s) : f0.call(d, TWIN[i] || i, s) : flow(i, s) : f0.call(d, i, s); }; d.pipeTemp = function (i, s) { return mine(i, s) ? warm(i, s) ? water(i, s) : temp(i, s) : t0.call(d, i, s); };
    d.compProps = function (i, s) { return mine(i.id, s) ? warm(i.id, s) ? fed(i.id, c0.call(d, i, s), s) : i.id === 'pvHeater' && on() === 'steam' ? { on: !!(f0.call(d, 'pmrr0ustj2z', s) || {}).active } : comp(i, s) : c0.call(d, i, s); };
  }
  /* COOLANT FLOW IN GPM (owner, 2026-12-26: "should we add rcp flow in GPM along with the %?"; 2026-12-27, for the percent beside it: "Calculate it from gpm"). Made from the two instruments the player has, so a failed one fails it:
   * the flow meter, which reads mass flow by the root of the density (pwr2_engine.js rcs_flow_dp_pct), and Tcold, for the density of the water at the pump. 100 % is what the pump moves, 34,500 gpm, cold and hot. MEASURED 2026-12-27:
   * 34,400 gpm at 124 F, 34,650 at full power; the meter itself reads 115 % and 100 %. The low-flow trip, its alarm and the walkthrough checks keep the meter, but for step 1 of Startup Part 1, which is met in cold water (coolant_flow_pct, layers/instructor_layer.js); from hot zero to full power the two are 0.2 points apart or less.
   * Real plants convert with the cold leg too (Ginna UFSAR 4.4.5.8, ML20339A022: "specific volume of the reactor coolant system cold leg"). DECLARED: the density is taken at normal pressure, 0.3 % off at 360 psi */
  function thick(c) { var E = RD.pwr2 || {}, S = E.sources; return S.rhoRated() / E.water.rho_l(Math.max(5, Math.min(340, c)), S.DESIGN.P_mpa); }
  function full() { var S = (RD.pwr2 || {}).sources; return S ? Math.round(S.PUMP.mdot_rated / S.rhoRated() * 158.50323) * 100 : 34500; }   // kg/s over kg/m3 is m3/s; 15,850 gpm each
  function num(x) { return typeof x === 'number' && isFinite(x); }
  var LOOP = {
    full: full,
    gauge: function (i) { return !num(i.rcs_flow) ? null : i.rcs_flow / 100 * full() * (num(i.tcold) ? Math.sqrt(thick(i.tcold)) : 1); },
    plant: function (t) { var q = num(t.rcs_tap_flow_pct) ? t.rcs_tap_flow_pct : t.pump_flow_pct; return !num(q) ? null : q / 100 * full() * (num(t.tcold_c) ? thick(t.tcold_c) : 1); },
    /* 34,500 gpm, or to 20 m3/h. In a figure that stands on the board (hold) the last one stays until the value has left it: full power lies at 34,650, between two hundreds */
    text: function (g, si, hold) { var k = si ? 0.2271247 : 1, d = si ? 20 : 100, v = g * k, r = Math.round(v / d) * d; if (hold) { if (hold.si === si && num(hold.r) && Math.abs(v - hold.r) < 0.8 * d) r = hold.r; hold.r = r; hold.si = si; } return String(r).replace(/\B(?=(\d{3})+$)/g, ','); },
    /* full power is 100.4 to 100.6: 100, and it stays */
    pct: function (g, hold) { var p = 100 * g / full(), r = Math.floor(p + 0.35); if (hold) { if (num(hold.p) && Math.abs(p - hold.p) < 0.75) r = hold.p; hold.p = r; } return Math.max(0, r); }
  };
  var WARN = '#ffd166';
  /* The word beside a reading, where it is not the plain mode; null = the board's own word stands */
  function word(k, s) { gauges = true; try { return words(k, s); } finally { gauges = false; } }
  function words(k, s) {
    var q, c = C(s);
    if (k === 'injection') return stateOf(k, s) === 'noflow' ? { n: 'NO FLOW', c: WARN, odd: true } : stateOf('cooldown', s) !== 'off' && stateOf(k, s) === 'ready' ? { n: 'OFF', c: '', odd: false } : null;   // the board's word names the cooldown system then, which has a word of its own here
    if (k === 'cooldown') { q = stateOf(k, s); return { n: { run: 'RUNNING', fault: T(s).ac_available === false ? 'NO POWER' : 'STOPPED', off: 'OFF' }[q], c: q === 'fault' ? WARN : '', odd: q !== 'off' }; }
    if (k === 'cooler') { if (stateOf('cooldown', s) !== 'run') return { n: 'OFF', u: '', c: '', odd: false }; q = c.rhr_hx_fraction; return { n: q == null ? '\u2014' : Math.round(q * 100) + '', u: '%', c: '', odd: false }; }   // "100 %" beside a system that is off read as if it cooled
    if (k === 'charging') return stateOf(k, s) === 'fault' ? { n: T(s).ac_available === false ? 'NO POWER' : 'NOT RUNNING', c: WARN, odd: true } : null;
    if (k === 'boron') return c.boron_adjust && stateOf('charging', s) !== 'run' ? { n: 'NO CHARGING', c: WARN, odd: true } : null;
    if (k === 'letdown') return stateOf('cooldown', s) === 'run' && T(s).letdown_flow_actual * GPM > 0.5 ? { n: 'COOLDOWN', c: '', odd: false } : null;   // it comes from there, also with letdown shut (measured, 11.7 gpm)
    return null;
  }
  /* pumps that should run and do not: ringed */
  function faults(s) { var o = {}; o[SI] = stateOf('injection', s) === 'fault'; o.pvRhrPump = stateOf('cooldown', s) === 'fault'; o[CHG] = stateOf('charging', s) === 'fault' || !!C(s).boron_adjust && stateOf('charging', s) !== 'run'; return o; }
  function paint(s, tile, stage) { var f = faults(s); Object.keys(f).forEach(function (i) { var t = tile(i); if (t && t.classList.contains('cc-fault') !== f[i]) t.classList.toggle('cc-fault', f[i]); }); }

  /* ---- the parts ---- */
  RD.BoardComps = RD.BoardComps || {};
  function port(h, n, x, y, dir, out) { return h('circle', { cx: x, cy: y, r: 0.75, fill: 'none', 'data-port': n, 'data-dir': dir, 'data-size': 'small', 'data-out': out ? '1' : '0' }); }
  function svg(h, W, H, kids) { return h('svg', { viewBox: '0 0 ' + W + ' ' + H, style: { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', overflow: 'visible' } }, kids); }
  function steel(h, id, up) { return h('defs', null, h('linearGradient', Object.assign({ id: id }, up ? { x1: 0, y1: 0, x2: 0, y2: 1 } : {}), h('stop', { offset: 0, stopColor: '#33454f' }), h('stop', { offset: 0.35, stopColor: '#91a5b2' }), h('stop', { offset: 1, stopColor: '#26343e' }))); }
  /* water in at the left (b), out at the right (a) */
  RD.BoardComps['Cooldown Cooler Lying'] = { build: function (cfg, env) {
    var h = env.h, id = env.uid('cl'), W = cfg.width, H = cfg.height, t = [], n; for (n = 0; n < 3; n++) t.push(h('path', { d: 'M9,' + (H * (0.3 + n * 0.2)) + ' H' + (W - 9), stroke: '#46525c', strokeWidth: 2.4, fill: 'none' }));
    var g = h('g', null, t), was = null, el = svg(h, W, H, [steel(h, id, true), h('rect', { x: 0.5, y: 1, width: W - 1, height: H - 2, rx: 6, fill: 'url(#' + id + ')', stroke: '#8ea4b3', strokeWidth: 1 }), h('rect', { x: 6, y: 5, width: W - 12, height: H - 10, rx: 3, fill: '#0b141b' }), g,
      h('path', { d: 'M8,1 V' + (H - 1) + ' M' + (W - 8) + ',1 V' + (H - 1), stroke: '#7d92a0', strokeWidth: 2.4 }), port(h, 'b', 0, H / 2, 'left', false), port(h, 'a', W, H / 2, 'right', true)]);
    return { el: el, update: function (p) { var c = p.on ? '#4a94f0' : p.wet ? '#7d92a0' : '#46525c'; if (c === was) return; was = c; [].forEach.call(g.childNodes, function (e) { e.setAttribute('stroke', c); }); el.setAttribute('data-cooling', p.on ? '1' : '0'); } };
  } };
  /* full to the same mark always: the plant keeps no level for it. Its pipe leaves on the right */
  RD.BoardComps['Boric Acid Tank'] = { build: function (cfg, env) {
    var h = env.h, id = env.uid('ba'), W = cfg.width, H = cfg.height, B = H - 0.5, fill = h('path', { d: 'M4,11 H' + (W - 4) + ' V' + (B - 6) + ' Q' + (W - 4) + ',' + (B - 3) + ' ' + (W - 7) + ',' + (B - 3) + ' H7 Q4,' + (B - 3) + ' 4,' + (B - 6) + ' Z', fill: '#3a444d' }), was = null;
    var el = svg(h, W, H, [steel(h, id), h('path', { d: 'M1,9 Q' + W / 2 + ',-1 ' + (W - 1) + ',9 V' + (B - 6) + ' Q' + (W - 1) + ',' + B + ' ' + (W - 7) + ',' + B + ' H7 Q1,' + B + ' 1,' + (B - 6) + ' Z', fill: 'url(#' + id + ')', stroke: '#8ea4b3', strokeWidth: 1 }), h('rect', { x: 3.5, y: 9, width: W - 7, height: B - 11, rx: 4, fill: '#0b141b' }), fill,
      port(h, 'a', W, cfg.portY, 'right', true)]);
    return { el: el, update: function (p) { if (p.on === was) return; was = p.on; fill.setAttribute('fill', p.on ? '#8a6434' : '#3a444d'); el.setAttribute('data-running', p.on ? '1' : '0'); } };
  } };
  /* A CHECK VALVE IN A PIPE THAT RUNS UP, cut open: a flap on a hinge over a seat. Ginna has one in each injection line ("867A SI Pump Discharge and Accumulator A Check Valve to RCS Cold Leg B", TS Bases, ML20339A221). Shut, the flap lies across the
   * bore; open, it hangs aside. The middle of the drawing is left free, so the pipe's own marks run through it; the water beside them has the pipe's colour */
  RD.BoardComps['Check Valve'] = { build: function (cfg, env) {
    var h = env.h, id = env.uid('cv'), K = env.StdPipe.createKit(h), m = 16, b = 2.1, was = null, hue = null,
      side = function (k) { return h('path', { d: 'M' + (m + k * b) + ',6 L' + (m + k * 5) + ',6 Q' + (m + k * 11) + ',8 ' + (m + k * 11) + ',15 V25 Q' + (m + k * 10) + ',31 ' + (m + k * 5) + ',32 L' + (m + k * b) + ',32 Z', stroke: 'none' }); }, L = side(-1), R = side(1),
      flap = h('path', { d: 'M5.6,23.6 H25.4', stroke: '#eef4f8', strokeWidth: 4.4, strokeLinecap: 'round', fill: 'none' }), el = svg(h, 32, 38, [steel(h, id),
        h('path', { fillRule: 'evenodd', fill: 'url(#' + id + ')', stroke: '#8ea4b3', strokeWidth: 0.8, d: 'M9,0.5 H23 V4.5 Q30.5,7 30.5,15 V25 Q30.5,32 23,34 V37.5 H9 V34 Q1.5,32 1.5,25 V15 Q1.5,7 9,4.5 Z M' + (m - b) + ',0 V38 H' + (m + b) + ' V0 Z' }), L, R,
        h('path', { d: 'M5,28.6 H11.5 M20.5,28.6 H27', stroke: '#91a5b2', strokeWidth: 3.4, fill: 'none' }), flap, h('circle', { cx: 5.6, cy: 23.6, r: 2.5, fill: '#91a5b2', stroke: '#26343e', strokeWidth: 0.8 })]);
    flap.style.transition = 'transform .5s ease'; flap.style.transformOrigin = '5.6px 23.6px';
    return { el: el, update: function (p) {
      var c = K.phaseTempColor('water', p.temp).bore; if (c !== hue) { hue = c; L.setAttribute('fill', c); R.setAttribute('fill', c); }
      if (p.open === was) return; was = p.open; el.setAttribute('data-open', was ? '1' : '0'); flap.style.transform = was ? 'rotate(-78deg)' : 'none'; } };
  } };
  RD.BoardComps['Diagram Edge'] = { build: function (cfg, env) { var h = env.h; return { el: svg(h, cfg.width, cfg.height, [port(h, 'a', cfg.way === 'left' ? 0 : cfg.width / 2, cfg.way === 'left' ? cfg.height / 2 : 0, cfg.way || 'up', !cfg.end)]), update: function () {} }; } };

  /* new id -> the item or pipe of the board it is copied from */
  var LIKE = { pvLetHot: 'pms3l18h7og', pvChgCold: 'pms3l178g39', pvSeal: 'pms3l178g39', pvFwCold: 'pmrr0ustj2z', pvSgSafeTee: 'imsgu622dld', pvToSafe: 'pmsgu7yzs7q', pvToAir: 'pmsgu7yzs7q', pvHotSg: 'pms2ktjq4ma', pvRhrTee: 'bdSprayTee', pvRhrRet: 'ims3x01kvp4', pvAcidTee: 'ims3x01kvp4', pvRhrValve: 'imrppxt2aqd', pvRhrPump: SI, pvRhr: 'pms3l18h7og', pvRhrBack: 'pms3l18h7og', pvSiOut: 'pms3ytv6lm2', pvMake: 'pms3x28fhhm', pvAcid: 'pms3x28fhhm' };
  /* a part whose text is another one on this board */
  var HOVER = { imrobnzlha1: 'pvSiPump', imsgteavgid: 'pvFlow' };
  /* WHAT THE POINTER IS ON, for a reading, a gauge or a word that is a copy and no item of the board (newcomer, 2026-12-28: the round ΔREF gauge explained the Source range, TREF nothing). The place of the pointer says nothing about them: the board's own
   * tiles are hidden there, where the old board had them. A copy names its reading (`data-rd`); one that no reading of the board stands behind has its item here, or its own text. Gate: test/verify_gauges_ui.js */
  var SAY = { '=holds': 'imrppq5r7kw', '=trip': 'imrsk4xz2dm', '=way': 'bdLoadRate', '=flowpct': 'pvFlow', '=rhr': 'pvRhrPump', '=cool': 'pvCooler', '=w:boron': 'ims3wy5oym4', pvEdgeSi: 'ims3vqox0fc', pvEdgeMake: 'pvAcidTee' },
    TEXT = {
      '=tref': { title: 'TREF', brief: 'The coolant temperature that belongs to the load: 547 °F (286 °C) with no load, 580 °F (304 °C) at full load.', detail: 'TREF moves by itself when the load changes. Coolant temp minus TREF is ΔREF, so ΔREF reads 0 when Coolant temp equals TREF. You move Coolant temp toward TREF with the rods or the boron.' },
      '=temp': { title: 'Containment air', brief: 'The temperature of the air inside the containment, the building around the reactor.' },
      '=h2': { title: 'Hydrogen', brief: 'How much of the containment\'s air is hydrogen. It is made when the fuel\'s metal tubes get so hot that they react with steam, and a break lets it out into the building.', detail: 'It burns when there is enough of it in the air. The number turns yellow at 4.1 %, where the alarm comes on.' },
      '=rodroom': { title: 'Rods to limit', brief: 'How many steps the control rods can still go in before they reach their insertion limit.', detail: 'The limit keeps enough rod above the core for a SCRAM to shut the reactor down with room to spare. It moves with power, so the number changes even when the rods stand still. The number turns yellow below 10 steps. To get room back, add boron and let the rods come out.' },
      '=fans': { title: 'Containment fans', brief: 'They cool the air inside the containment, the building around the reactor.' },
      '=cspray': { title: 'Containment spray', brief: 'If a pipe breaks, steam fills the containment and raises the pressure there. The spray cools the steam back into water, which lowers the pressure. It starts by itself at 30 psig (207 kPa).' }
    }, ARC = { dref: 'bdTrefDev', sur: 'imro6qsncb9', dt: 'imro6qpci2d' };
  function real(i) { i = String(i || '').replace(/^~+/, ''); return TEXT[i] || SAY[i] || /^=[mw]:|^=turb$/.test(i) ? i : i.replace(/^=(?:v:)?/, ''); }   // =v: the state of a valve beside its key: the key's own text
  function sayAt(t, x, y) {
    var c = t.closest('[data-rd]'), g = t.closest('.cc-tag, .pp-ri, .pp-li'), i = c ? real(c.getAttribute('data-rd')) : '', own = function (e) { return real(e.getAttribute('data-tag') || e.getAttribute('data-li') || (e.querySelector('[data-rd]') || { getAttribute: function () { return ''; } }).getAttribute('data-rd')); };
    if (t.closest('.pp-dev')) return 'bdTrefDev';   // the bar over the rod keys, its word and its ends
    if (g && (!i || /^=[mw]:|^=turb$/.test(i) && !SAY[i])) i = own(g);   // the caption; or a word on what the system does, behind its reading
    if (!i && (c = t.closest('.cc-tank[data-of]'))) i = c.getAttribute('data-of');
    if (!i && (c = t.closest('.pp-cl'))) {   // a round gauge: its arc and the space inside it
      if (t.closest('.pp-w')) i = ARC.dref; else [].some.call(c.querySelectorAll('[data-gauge]'), function (q) { var r = q.getBoundingClientRect(), k = q.getAttribute('data-gauge'); if (!(x >= r.left - 4 && x <= r.right + 4 && y >= r.top - 4 && y <= r.bottom + 4)) return false; i = ARC[k] || (c.querySelector('.pp-use[data-li]') || c.querySelector('[data-li="imro6rctcgm"]')).getAttribute('data-li'); return true; });
    }
    if (!i && t.closest('.pp-col .bd-box-title') && t.textContent === 'BORON') i = 'ims2jva1ff5';   // the one box whose name stands before a figure as its caption
    /* the control panel: a caption belongs to what follows it in its box */
    if (!i && (c = t.closest('.pp-text, .bd-cap')) && t.closest('.pp-col')) { if (c.querySelector('[data-rd]')) i = own(c); for (var n = c.nextElementSibling; n && !i; n = n.nextElementSibling) i = n.getAttribute('data-item') || (n.querySelector('[data-rd]') ? own(n) : ''); }
    /* a drawing lies over the words (the arcs over Containment), or the words let the pointer through (the tanks) */
    if (!i && !t.closest('.pp-col, [data-item], [data-scanner-hint]')) [].some.call(t.closest('.pwr-board-stage').querySelectorAll('.cc-tag, .pp-li, .cc-tank[data-of]'), function (e) { var r = e.getBoundingClientRect(); if (!r.width || getComputedStyle(e).visibility === 'hidden' || x < r.left || x > r.right || y < r.top || y > r.bottom) return false; i = e.getAttribute('data-of') || own(e); return true; });
    return i ? SAY[i] || TEXT[i] || i : null;
  }
  RD.BoardSystems = { LOOP: LOOP, HOVER: HOVER, SAY: SAY, TEXT: TEXT, sayAt: sayAt, PICKS: PICKS, GREY: GREY, stateOf: stateOf, share: share, hook: hook, word: word, paint: paint, LIKE: LIKE };
})();
