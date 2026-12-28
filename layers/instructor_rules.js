/* instructor_rules.js — the Instructor's rule evaluator (owner, 2026-12-19: "I never intended it to be ai I meant the complex logic tree").
 * PURE: no DOM, no clock, no command, no service. `step(rules, state, snapshot, ctx)` returns { state, message }; `state` is plain JSON.
 * The rules are data (scenarios/pwr_instructor_rules.js). layers/instructor_layer.js (`_rulesTick`) calls it once per plant-second of a running walkthrough,
 * only while the page's preview flag `instructor_rules` is on.
 *
 * INSTRUMENTS ONLY (Hard Rule 1; the approved teaching plan: "Use a value the player's instruments do not show" is forbidden).
 * READ below takes instruments, switch and lamp positions, and trip blocks. It never touches `snapshot.true_state`, and a reading that
 * is missing or not finite makes its condition FALSE, so a blank gauge silences a rule. Values are in the board's own US units.
 *
 * A RULE
 *   id, leg, steps [first, last]      where it listens
 *   row_met / row_unmet               optional, indices of the present step's lines that must be / must not be checked off
 *   row_met_at / row_unmet_at { step: [i...] }   the same, for one step of several
 *   not_in_wait                       silent, and forgets, while the card counts a wait after a change the player made (ctx.wait): the card says wait, so nothing else asks for a change
 *   after_trip                        it may speak while the reactor is scrammed. Every other rule is silent then, and forgets what it was saying.
 *   owns_trip                         the trip itself is the mistake, and the message cures it: the walkthrough's trip notice stands back while it speaks
 *   when [pred...]                    ALL must hold for `hold_s` plant-seconds, then it speaks
 *   unless [pred...]                  when ALL hold, the rule is silent, and forgets a message that stood
 *                                     `clear: []` means it never clears by itself (only a Rewind undoes it)
 *   clear [pred...], clear_hold_s     ALL must hold before the message goes away: set with a margin beyond `when`
 *   priority                          the highest speaks when two are true; a tie goes to the one that spoke first
 *   pause                             asks the card to pause the present step while the message stands
 *   quiet_s                           how long it stays silent after "Dismiss"; null = until the walkthrough reaches another step
 *   quiet_until_step                  or: silent until this step (a state no later step can cure, so it would only repeat)
 *   say, why  { learning, industry }  what is wrong, and why it matters
 *   next [{ say, done [pred...], press [command...], every_s, wait_s, again [pred...], steps [a, b], seen [a, b], hl [label...] }]
 *                                     the message shows ONE: the first whose `done` is not met, whose `steps` (if any) hold the present step, and
 *                                     whose `seen` (if any) holds the step in which the condition was first seen.
 *                                     every_s: the sentence asks for repeats this far apart, and only while `again` holds; wait_s: it asks for a wait first.
 *                                     {step} in a sentence, and step: '{step}' in a command: the step in which the condition was first seen.
 *                                     redo: true: a sentence for a switch or a lamp; when its `done` stops holding it comes back (a turbine that trips again). Not for a noisy gauge.
 *                                     `press` is what the sentence means in commands. The evaluator never sends it; the gate follows it.
 *   doubt { any [[pred...]...], hold_s, say, why, next }   when one of these lists holds for `hold_s` (120) while the message stands, the advice was followed and
 *                                     did not work: the first advice stops, this text takes its place, the step is no longer paused, and any other rule
 *                                     outranks it. Time alone is no reason: every list names what the PLAYER did (`did: 1`) or what the board shows now.
 *                                     The doubt goes when no list holds any longer; a `did` test counts for raising it only, since the doubt itself may
 *                                     ask the player to undo what they did.
 *   notes [id...]                     the walkthrough notes it is meant to replace
 * A PRED is { r: reading, op: '<' | '<=' | '>' | '>=', v } or { r, op: 'flat', v, in_s }: moved less than v over the last in_s seconds (the mean
 * of the first third against the mean of the last third, so gauge noise does not hide it);
 *   { r, op: 'fell', v }      v or more below the first value read in this walkthrough (a plant that STARTED there is not a mistake);
 *   { r, op: 'left', v }      v or more above that first value, the same way round;
 *   { r, op: 'moved', v }     since the message appeared, moved by v or more, in the direction of v's sign;
 *   { r, op: 'stuck', v | pct }   since the message appeared, moved less than v (or pct percent) either way;
 *   { r, op: 'rose', v, in_s }    moved by v or more over the last in_s seconds, in the direction of v's sign (means of thirds, as 'flat');
 *   { op: 'refused', action } the simulator refused this command since the message appeared (in `when`: since the rule began to listen). The caller fills ctx.refused { action: plant time of the last refusal }. */
(function () {
  'use strict';
  var RD = globalThis.RD = globalThis.RD || {};
  function num(v) { if (v && typeof v === 'object') v = v.value; if (typeof v === 'boolean') return v ? 1 : 0; return typeof v === 'number' && isFinite(v) ? v : null; }
  function I(id, k, off) { return function (s) { var v = num((s.instruments || {})[id]); return v == null ? null : v * (k || 1) + (off || 0); }; }
  function C(id, k) { return function (s) { var v = num((s.control_state || {})[id]); return v == null ? null : v * (k || 1); }; }
  function B(id) { return function (s) { return num(((s.rps_state || {}).trip_blocks || {})[id]); }; }
  function rod(id) { return function (s) { var g = ((s.control_state || {}).rod_groups || []).filter(function (x) { return x && x['function'] === id; })[0]; return g ? num(g.steps) : null; }; }
  var PSI = 145.0377;
  function boils(mpa) { return (1810.94 / (8.14019 - Math.log(mpa * 7500.617) / Math.LN10) - 244.485) * 1.8 + 32; }   // degF, Antoine's equation for water, 99 to 374 degC
  var READ = {
    TAVG: I('tavg', 1.8, 32), DREF: I('tavg_tref_dev', 1.8), PRESSURE: I('primary_pressure', PSI), SUBCOOLING: I('subcooling_margin', 1.8),
    PZR_LEVEL: I('pzr_level'), SG_LEVEL: I('sg_level'), SG_PRESS: I('steam_pressure', PSI), POWER: I('power_range'), OUTPUT: I('mwe_output'),
    SOURCE_RANGE: I('source_range'), SR_ON: I('sr_energized'), INTER_RANGE: I('intermediate_range'), STARTUP_RATE: I('startup_rate'),
    BORON_CHEM: I('boron_analyzer'), SPRAY: I('pzr_spray_flow'), RATE_F_HR: I('tavg_rate', 1.8), DUMP: I('steam_dump_valve'),
    TANKS_EMPTYING: I('accumulators_discharging'), ACC_OPEN: I('accum_valve_open'), TURBINE_TRIP: I('turbine_tripped'), SCRAMMED: I('rps_scrammed'),
    RHR_ALIGN: I('rhr_valve_open'), GOVERNOR: I('governor_valve'),
    HEATER_AUTO: C('heater_auto'), HEATER_ON: function (s) { var a = C('heater_auto')(s), d = C('heater_demand_pct')(s); return a == null ? null : a > 0 || d > 0 ? 1 : 0; },   // OFF is dark
    /* the cold plant starts with its heaters holding at 8.9 % by hand, against the pressurizer's own heat loss: that is no mistake.
     * MEASURED 2026-12-23, one hand setting held from step 1 to 330 degF, seeds 42 and 7: up to 12.5 % the relief valve stayed shut (12 % peaked at 408 psi); 13 % opened it
     * after 3 plant-hours, 15 % after 141 plant-minutes, 20 % after 78, 40 % after 26. */
    HEATER_HIGH: function (s) { var a = C('heater_auto')(s), d = C('heater_demand_pct')(s); return a == null ? null : a > 0 || d > 12.5 ? 1 : 0; },
    /* what the player set under SPRAY, in %: the number in MANUAL, 0 when OFF is lit. With the coolant pump stopped nothing may flow for minutes with MANUAL lit (#973) */
    SPRAY_SET: C('spray_demand_pct'), SPRAY_AUTO: C('spray_auto'), FEED_ASKED: C('feed_asked_pct'),
    LETDOWN_SHUT: function (s) { var o = C('letdown_open')(s), i = C('letdown_isolated')(s); return o == null ? null : o < 1 || i > 0 ? 1 : 0; },
    /* second readings, for a rule that must not trust one gauge: T-HOT and T-COLD on the diagram, and how far the water is from boiling by
     * AVG COOLANT TEMPERATURE and PRIMARY PRESSURE instead of by the SUBCOOLING MARGIN gauge */
    LOOP_AVG: function (s) { var h = I('thot', 1.8, 32)(s), c = I('tcold', 1.8, 32)(s); return h == null || c == null ? null : (h + c) / 2; },
    /* AVG COOLANT TEMPERATURE as SG PRESS and REACTOR POWER give it: the boiling point at SG PRESS plus what it takes to push the heat across. The two
     * numbers are a fit to this plant: raise and lower power, seeds 42 and 7, 1428 readings, worst error -3.7 / +3.3 degF (2026-12-23). */
    TAVG_SG: function (s) { var p = I('steam_pressure')(s), w = I('power_range')(s); return p == null || w == null || p < 0.1 ? null : boils(p) + 2.58 + 0.562 * w; },
    /* above 0: AVG COOLANT TEMPERATURE is further from that than the middle of T-HOT and T-COLD is, so it is the one that is wrong */
    AVG_WORSE: function (s) { var a = I('tavg', 1.8, 32)(s), b = READ.LOOP_AVG(s), c = READ.TAVG_SG(s); return a == null || b == null || c == null ? null : Math.abs(a - c) - Math.abs(b - c); },
    LOOP_DIFF: function (s) { var a = I('tavg', 1.8, 32)(s), b = READ.LOOP_AVG(s); return a == null || b == null ? null : Math.abs(a - b); },
    MARGIN_2: function (s) { var p = I('primary_pressure')(s), a = I('tavg', 1.8, 32)(s); return p == null || a == null || p < 0.1 ? null : boils(p) - a; },
    FEED_AUTO: C('feed_coupled'), FEED_ISOLATED: I('mfw_isolated'), LOAD: C('load_target_mwe'), LOAD_TYPED: C('load_cmd_mwe'), LOAD_RATE: C('load_rate_mwe_min'), DUMP_ARMED: C('steam_dump_c7'),
    DUMP_AUTO: C('steam_dump_auto'), DUMP_SETPOINT: C('steam_dump_setpoint', PSI), HX_SPLIT: C('rhr_hx_fraction', 100), PZR_SETPOINT: C('pressure_setpoint', PSI),
    ROD_POSITION: rod('control'), SHUTDOWN_ROD: rod('shutdown'),
    SR_BLOCKED: B('sr_high'), IR_BLOCKED: B('ir_high'), PR_BLOCKED: B('pr_low_setpoint'),
    LO_PRESS_BLOCKED: B('lo_press'), SI_TRIP_BLOCKED: B('si_trip'),
    COOLDOWN_BLOCKED: function (s) { var a = B('lo_press')(s), b = B('si_trip')(s); return a == null || b == null ? null : Math.min(a, b); },
    BOTH_BLOCKED: function (s) { var a = B('ir_high')(s), b = B('pr_low_setpoint')(s); return a == null || b == null ? null : Math.min(a, b); },
    BORON_TARGET: function (s) { var c = (((s.automation || {}).channels) || []).filter(function (x) { return x && x.id === 'boron_conc'; })[0]; return c ? num(c.setpoint) : null; }
  };
  function read(s, r) { return READ[r] ? READ[r](s) : null; }
  function holds(s, p, hist, t, q) {
    if (p.op === 'refused') { var rt = (((hist || {}).refused) || {})[p.action]; var f0 = q ? q.from : (hist || {}).heard; return f0 != null && rt != null && rt >= f0 && rt <= t; }
    var v = read(s, p.r);
    if (v == null) return false;
    if (p.op === 'fell') { var f = ((hist || {}).first || {})[p.r]; return f != null && f - v >= p.v; }
    if (p.op === 'left') { var f1 = ((hist || {}).first || {})[p.r]; return f1 != null && v - f1 >= p.v; }
    if (p.op === 'moved' || p.op === 'stuck') { var b0 = ((q || {}).base || {})[p.r]; return b0 != null && (p.op === 'stuck' ? Math.abs(v - b0) < (p.pct ? Math.abs(b0) * p.pct / 100 : p.v) : p.v < 0 ? v - b0 <= p.v : v - b0 >= p.v); }
    if (p.op === 'flat' || p.op === 'rose') {
      var h = (hist || {})[p.r] || [], a = [0, 0], b = [0, 0];
      if (!h.length || t - h[0][0] < p.in_s) return false;
      h.forEach(function (q) { if (t - q[0] >= p.in_s * 2 / 3) { a[0] += q[1]; a[1]++; } else if (t - q[0] <= p.in_s / 3) { b[0] += q[1]; b[1]++; } });
      if (!a[1] || !b[1]) return false;
      var d = b[0] / b[1] - a[0] / a[1];
      return p.op === 'flat' ? Math.abs(d) < p.v : p.v < 0 ? d <= p.v : d >= p.v;
    }
    return p.op === '<' ? v < p.v : p.op === '<=' ? v <= p.v : p.op === '>' ? v > p.v : p.op === '>=' ? v >= p.v : false;
  }
  function all(s, ps, hist, t, q) { return (ps || []).every(function (p) { return holds(s, p, hist, t, q); }); }
  function fresh() { return { t: null, leg: null, rules: {}, hist: {}, first: {}, heard: {} }; }
  function within(st, a) { return !a || (st >= a[0] && st <= a[1]); }
  function fill(v, n) { return JSON.parse(JSON.stringify(v).replace(/"\{step\}"/g, String(n)).replace(/\{step\}/g, String(n))); }
  function listens(r, ctx) {
    var rows = ctx.rows || [], met = r.row_met_at ? r.row_met_at[ctx.step] : r.row_met;
    return r.leg === ctx.leg && ctx.step >= r.steps[0] && ctx.step <= r.steps[1] &&
      (met || []).every(function (i) { return !!rows[i]; }) && !((r.row_unmet_at ? r.row_unmet_at[ctx.step] : r.row_unmet) || []).some(function (i) { return !!rows[i]; });
  }
  /* ctx: { leg, step (1-based), rows [checked off?], wait: the card counts a wait, t (plant seconds), refused { action: time } } */
  function step(rules, prev, s, ctx) {
    var t = ctx.t, st = prev ? JSON.parse(JSON.stringify(prev)) : fresh(), best = null;
    if (st.leg !== ctx.leg) st = fresh();
    if (st.t != null && t < st.t) { var keep = st.first; st = fresh(); st.first = keep; }   // a Rewind: forget everything that came after, but not where this walkthrough began
    st.t = t; st.leg = ctx.leg;
    var tripped = read(s, 'SCRAMMED') > 0;
    if (tripped) rules.forEach(function (r) { if (!r.after_trip) { delete st.rules[r.id]; delete st.hist[r.id]; } });   // after a trip the walkthrough's own card speaks
    rules = rules.filter(function (r) { return r.leg === ctx.leg && (!tripped || r.after_trip); });
    rules.forEach(function (r) { r.when.forEach(function (p) { if ((p.op !== 'fell' && p.op !== 'left') || st.first[p.r] != null) return; var v = read(s, p.r); if (v != null) st.first[p.r] = v; }); });
    rules.forEach(function (r) { r.when.concat.apply(r.when, (r.doubt || { any: [] }).any).forEach(function (p) {   // the trail a 'flat' or 'rose' test reads: it starts when the rule starts to listen
      if (p.op !== 'flat' && p.op !== 'rose') return;
      var h = st.hist[r.id] = st.hist[r.id] || {}, v = read(s, p.r);
      if (!listens(r, ctx) || v == null) { delete st.hist[r.id]; return; }
      h = h[p.r] = h[p.r] || [];
      if (!h.length || t - h[h.length - 1][0] >= 5) h.push([t, v]);
      while (h.length > 2 && t - h[1][0] > p.in_s) h.shift(); }); });
    rules.forEach(function (r) { if (!r.when.some(function (p) { return p.op === 'refused'; })) return;
      if (!listens(r, ctx)) delete st.heard[r.id]; else if (st.heard[r.id] == null) st.heard[r.id] = t; });
    rules.forEach(function (r) {
      var q = st.rules[r.id] || off(null), hist = Object.assign({ first: st.first, heard: st.heard[r.id], refused: ctx.refused }, st.hist[r.id]);
      if (q.quiet && (q.quiet.till_step != null ? ctx.step >= q.quiet.till_step : q.quiet.step != null ? q.quiet.step !== ctx.step : t >= q.quiet.until)) q.quiet = null;
      delete q.hush;
      if (r.not_in_wait && ctx.wait) { q = off(q.quiet); q.hush = true; }   // `hush`: it went for the wait, not because it was cured
      else if (!listens(r, ctx) || (q.on && r.unless && all(s, r.unless, null, t))) q = off(q.quiet);   // `unless` takes a standing message down too: LATCH was asked for while main feed had isolated again
      else if (!q.on) {
        var bad = all(s, r.when, hist, t) && !(r.unless && all(s, r.unless, null, t));
        if (bad && q.since == null) q.step0 = ctx.step;
        q.since = bad ? (q.since == null ? t : q.since) : null;
        if (bad && t - q.since >= r.hold_s) { q.on = true; q.at = q.from = t; q.ok = null; q.base = {};
          ((r.doubt || {}).any || []).forEach(function (ps) { ps.forEach(function (p) { var b = p.r ? read(s, p.r) : null; if (b != null) q.base[p.r] = b; }); }); }
      } else {
        var good = r.clear.length > 0 && all(s, r.clear, null, t);
        q.ok = good ? (q.ok == null ? t : q.ok) : null;
        if (good && t - q.ok >= (r.clear_hold_s || 0)) q = off(null);
        else if (r.doubt) {   // for a while on end: a reading on its way through its first value is not a dead gauge
          var need = r.doubt.hold_s == null ? 120 : r.doubt.hold_s;
          if (r.doubt.any.some(function (ps) { return all(s, q.doubt ? ps.filter(function (p) { return !p.did; }) : ps, hist, t, q); }) === !!q.doubt) q.dsince = null;
          else if (q.dsince == null) q.dsince = t;
          else if (t - q.dsince >= (q.doubt ? Math.min(30, need) : need)) { q.doubt = !q.doubt; q.dsince = null; q.from = t; }
        }
      }
      st.rules[r.id] = q;
      var pr = q.doubt ? r.priority - 1000 : r.priority;
      if (q.on && !q.quiet && (!best || pr > best.pr || (pr === best.pr && q.at < best.q.at))) best = { r: r, q: q, pr: pr };
    });
    if (!best) return { state: st, message: null };
    var n = 0, nx = best.r.next, d = best.q.doubt ? best.r.doubt : null, m = { id: best.r.id, since: best.q.at, pause: !!best.r.pause && !d, doubt: !!d };
    if (d) { m.say = d.say; m.why = d.why; m.next = d.next; m.next_index = null; m.press = []; m.every_s = null; m.hl = []; return { state: st, message: m }; }
    function skip(x) { return !within(ctx.step, x.steps) || !within(best.q.step0, x.seen) || (x.done.length > 0 && all(s, x.done, null, t)); }
    n = Math.min(best.q.n || 0, nx.length - 1);   // it moves forward only: an earlier sentence never comes back while the message stands
    for (var b = 0; b < n; b++) if (nx[b].redo && !skip(nx[b])) n = b;   // ...except one marked `redo`: what it asked for was undone
    while (n < nx.length - 1 && skip(nx[n])) n++;
    best.q.n = n;
    m.say = best.r.say; m.why = best.r.why; m.next = fill(nx[n].say, best.q.step0); m.next_index = n; m.hl = (nx[n].hl || []).slice();
    m.press = fill(nx[n].press || [], best.q.step0); m.every_s = nx[n].every_s || null; m.wait_s = nx[n].wait_s || 0; m.again = !nx[n].again || all(s, nx[n].again, null, t);   // `press`, `every_s`, `again`: for the gate, never sent by the simulator
    return { state: st, message: m };
  }
  function off(quiet) { return { since: null, on: false, at: null, ok: null, quiet: quiet, step0: null }; }
  /* the "Dismiss" button */
  function leave(rules, prev, id, ctx) {
    var st = JSON.parse(JSON.stringify(prev)), r = rules.filter(function (x) { return x.id === id; })[0];
    if (r && st.rules[id]) st.rules[id].quiet = r.quiet_until_step ? (ctx.step < r.quiet_until_step ? { till_step: r.quiet_until_step } : { step: ctx.step }) : r.quiet_s == null ? { step: ctx.step } : { until: ctx.t + r.quiet_s };
    return st;
  }
  RD.InstructorRules = { READ: READ, read: read, step: step, leave: leave, fresh: fresh };
})();
