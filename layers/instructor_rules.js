/* instructor_rules.js — the Instructor's rule evaluator (owner, 2026-12-19: "I never intended it to be ai I meant the complex logic tree").
 * PURE: no DOM, no clock, no command, no service. `step(rules, state, snapshot, ctx)` returns { state, message }; `state` is plain JSON.
 * The rules are data (scenarios/pwr_instructor_rules.js). NOT WIRED to the simulator yet: no page loads this file.
 *
 * INSTRUMENTS ONLY (Hard Rule 1; the approved teaching plan: "Use a value the player's instruments do not show" is forbidden).
 * READ below takes instruments, switch and lamp positions, and trip blocks. It never touches `snapshot.true_state`, and a reading that
 * is missing or not finite makes its condition FALSE, so a blank gauge silences a rule. Values are in the board's own US units.
 *
 * A RULE
 *   id, leg, steps [first, last]      where it listens
 *   row_met / row_unmet               optional, indices of the present step's lines that must be / must not be checked off
 *   row_unmet_at { step: [i...] }     the same, for one step of several
 *   when [pred...]                    ALL must hold for `hold_s` plant-seconds, then it speaks
 *   unless [pred...]                  when ALL hold, the rule is silent
 *                                     `clear: []` means it never clears by itself (only a Rewind undoes it)
 *   clear [pred...], clear_hold_s     ALL must hold before the message goes away: set with a margin beyond `when`
 *   priority                          the highest speaks when two are true; a tie goes to the one that spoke first
 *   pause                             asks the card to pause the present step while the message stands
 *   quiet_s                           how long it stays silent after "Leave it"; null = until the walkthrough reaches another step
 *   say, why  { learning, industry }  what is wrong, and why it matters
 *   next [{ say, done [pred...], press [command...], every_s, hl [label...] }]   the message shows ONE: the first whose `done` is not met.
 *                                     `press` is what the sentence means in commands. The evaluator never sends it; the gate follows it.
 *   notes [id...]                     the walkthrough notes it is meant to replace
 * A PRED is { r: reading, op: '<' | '<=' | '>' | '>=', v } or { r, op: 'flat', v, in_s }: moved less than v over the last in_s seconds (the mean
 * of the first third against the mean of the last third, so gauge noise does not hide it). */
(function () {
  'use strict';
  var RD = globalThis.RD = globalThis.RD || {};
  function num(v) { if (v && typeof v === 'object') v = v.value; if (typeof v === 'boolean') return v ? 1 : 0; return typeof v === 'number' && isFinite(v) ? v : null; }
  function I(id, k, off) { return function (s) { var v = num((s.instruments || {})[id]); return v == null ? null : v * (k || 1) + (off || 0); }; }
  function C(id, k) { return function (s) { var v = num((s.control_state || {})[id]); return v == null ? null : v * (k || 1); }; }
  function B(id) { return function (s) { return num(((s.rps_state || {}).trip_blocks || {})[id]); }; }
  function rod(id) { return function (s) { var g = ((s.control_state || {}).rod_groups || []).filter(function (x) { return x && x['function'] === id; })[0]; return g ? num(g.steps) : null; }; }
  var PSI = 145.0377;
  var READ = {
    TAVG: I('tavg', 1.8, 32), DREF: I('tavg_tref_dev', 1.8), PRESSURE: I('primary_pressure', PSI), SUBCOOLING: I('subcooling_margin', 1.8),
    PZR_LEVEL: I('pzr_level'), SG_LEVEL: I('sg_level'), SG_PRESS: I('steam_pressure', PSI), POWER: I('power_range'), OUTPUT: I('mwe_output'),
    SOURCE_RANGE: I('source_range'), SR_ON: I('sr_energized'), INTER_RANGE: I('intermediate_range'), STARTUP_RATE: I('startup_rate'),
    BORON_CHEM: I('boron_analyzer'), SPRAY: I('pzr_spray_flow'), RATE_F_HR: I('tavg_rate', 1.8), DUMP: I('steam_dump_valve'),
    TANKS_EMPTYING: I('accumulators_discharging'), ACC_OPEN: I('accum_valve_open'), TURBINE_TRIP: I('turbine_tripped'), SCRAMMED: I('rps_scrammed'),
    RHR_ALIGN: I('rhr_valve_open'), GOVERNOR: I('governor_valve'),
    HEATER_AUTO: C('heater_auto'), HEATER_ON: function (s) { var a = C('heater_auto')(s), d = C('heater_demand_pct')(s); return a == null ? null : a > 0 || d > 0 ? 1 : 0; },   // OFF is dark
    SPRAY_AUTO: C('spray_auto'), 
    LETDOWN_SHUT: function (s) { var o = C('letdown_open')(s), i = C('letdown_isolated')(s); return o == null ? null : o < 1 || i > 0 ? 1 : 0; },
   
    FEED_AUTO: C('feed_coupled'), LOAD: C('load_target_mwe'), LOAD_TYPED: C('load_cmd_mwe'), LOAD_RATE: C('load_rate_mwe_min'), DUMP_ARMED: C('steam_dump_c7'),
    DUMP_AUTO: C('steam_dump_auto'), DUMP_SETPOINT: C('steam_dump_setpoint', PSI), HX_SPLIT: C('rhr_hx_fraction', 100), PZR_SETPOINT: C('pressure_setpoint', PSI),
    ROD_POSITION: rod('control'), SHUTDOWN_ROD: rod('shutdown'),
    SR_BLOCKED: B('sr_high'), IR_BLOCKED: B('ir_high'), PR_BLOCKED: B('pr_low_setpoint'),
    BORON_TARGET: function (s) { var c = (((s.automation || {}).channels) || []).filter(function (x) { return x && x.id === 'boron_conc'; })[0]; return c ? num(c.setpoint) : null; }
  };
  function read(s, r) { return READ[r] ? READ[r](s) : null; }
  function holds(s, p, hist, t) {
    var v = read(s, p.r);
    if (v == null) return false;
    if (p.op === 'flat') {
      var h = (hist || {})[p.r] || [], a = [0, 0], b = [0, 0];
      if (!h.length || t - h[0][0] < p.in_s) return false;
      h.forEach(function (q) { if (t - q[0] >= p.in_s * 2 / 3) { a[0] += q[1]; a[1]++; } else if (t - q[0] <= p.in_s / 3) { b[0] += q[1]; b[1]++; } });
      return a[1] > 0 && b[1] > 0 && Math.abs(b[0] / b[1] - a[0] / a[1]) < p.v;
    }
    return p.op === '<' ? v < p.v : p.op === '<=' ? v <= p.v : p.op === '>' ? v > p.v : p.op === '>=' ? v >= p.v : false;
  }
  function all(s, ps, hist, t) { return (ps || []).every(function (p) { return holds(s, p, hist, t); }); }
  function fresh() { return { t: null, rules: {}, hist: {} }; }
  function listens(r, ctx) {
    var rows = ctx.rows || [];
    return r.leg === ctx.leg && ctx.step >= r.steps[0] && ctx.step <= r.steps[1] &&
      (r.row_met || []).every(function (i) { return !!rows[i]; }) && !((r.row_unmet_at ? r.row_unmet_at[ctx.step] : r.row_unmet) || []).some(function (i) { return !!rows[i]; });
  }
  /* ctx: { leg, step (1-based), rows [checked off?], t (plant seconds) } */
  function step(rules, prev, s, ctx) {
    var t = ctx.t, st = prev ? JSON.parse(JSON.stringify(prev)) : fresh(), best = null;
    if (st.t != null && t < st.t) st = fresh();   // a Rewind or a load: forget everything that came after
    st.t = t;
    rules.forEach(function (r) { r.when.forEach(function (p) {   // the trail a 'flat' test reads: it starts when the rule starts to listen
      if (p.op !== 'flat') return;
      var h = st.hist[r.id] = st.hist[r.id] || {}, v = read(s, p.r);
      if (!listens(r, ctx) || v == null) { delete st.hist[r.id]; return; }
      h = h[p.r] = h[p.r] || [];
      if (!h.length || t - h[h.length - 1][0] >= 5) h.push([t, v]);
      while (h.length > 2 && t - h[1][0] > p.in_s) h.shift(); }); });
    rules.forEach(function (r) {
      var q = st.rules[r.id] || { since: null, on: false, at: null, ok: null, quiet: null };
      if (q.quiet && (q.quiet.step != null ? q.quiet.step !== ctx.step : t >= q.quiet.until)) q.quiet = null;
      if (!listens(r, ctx)) q = { since: null, on: false, at: null, ok: null, quiet: q.quiet };
      else if (!q.on) {
        var bad = all(s, r.when, st.hist[r.id], t) && !(r.unless && all(s, r.unless, null, t));
        q.since = bad ? (q.since == null ? t : q.since) : null;
        if (bad && t - q.since >= r.hold_s) { q.on = true; q.at = t; q.ok = null; }
      } else {
        var good = r.clear.length > 0 && all(s, r.clear, null, t);
        q.ok = good ? (q.ok == null ? t : q.ok) : null;
        if (good && t - q.ok >= (r.clear_hold_s || 0)) q = { since: null, on: false, at: null, ok: null, quiet: null };
      }
      st.rules[r.id] = q;
      if (q.on && !q.quiet && (!best || r.priority > best.r.priority || (r.priority === best.r.priority && q.at < best.q.at))) best = { r: r, q: q };
    });
    if (!best) return { state: st, message: null };
    var n = 0, nx = best.r.next;
    n = Math.min(best.q.n || 0, nx.length - 1);   // it moves forward only: an earlier sentence never comes back while the message stands
    while (n < nx.length - 1 && nx[n].done.length && all(s, nx[n].done, null, t)) n++;
    best.q.n = n;
    return { state: st, message: { id: best.r.id, since: best.q.at, pause: !!best.r.pause, say: best.r.say, why: best.r.why, next: nx[n].say, next_index: n, hl: (nx[n].hl || []).slice() } };
  }
  /* the "Leave it" button */
  function leave(rules, prev, id, ctx) {
    var st = JSON.parse(JSON.stringify(prev)), r = rules.filter(function (x) { return x.id === id; })[0];
    if (r && st.rules[id]) st.rules[id].quiet = r.quiet_s == null ? { step: ctx.step } : { until: ctx.t + r.quiet_s };
    return st;
  }
  RD.InstructorRules = { READ: READ, read: read, step: step, leave: leave, fresh: fresh };
})();
