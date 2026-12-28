/* lesson_runner.js: RD.LessonRunner, the rules of a lesson (scenarios/lesson_*.js). No DOM and no clock of its own, so a
 * Node test plays the lesson the player gets.
 *
 *   var L = new RD.LessonRunner(RD.LESSONS.lesson_shut_down);
 *   L.feed(snapshot, wallMs, { running, armed, warpOk })   every broadcast, and a few times a second while paused
 *   L.point(id) · L.elsewhere(itemId, pipeId, near) · L.goOn() · L.showMe() · L.choose(id) · L.command(c) · L.playerSpeed() · L.resume(wallMs)
 *   L.view() -> { line, more, keys, choices, targets, names, outline, scope, warn, step, steps, list, over }
 *   `line` is the one thing the lesson asks for: the bar and the Instructor tab both draw it.
 *   L.speed()  the clock the lesson wants, or null    L.take() -> commands Show me asks for
 *
 * THREE PHASES: 'ask' (the question stands), 'yes' (answered: Go on), and a wait's 'ask' that ends by the plant's clock.
 * A line that answers the player replaces the question and the question's targets stay live, so no answer closes a door. */
(function (g) {
  'use strict';
  var RD = g.RD = g.RD || {};
  var HINT_MS = 40000, NUDGE_MS = 20000, WARN_MS = 2000, READ_MS = 6000, LAPSE_MS = 500, FAST = 5, FAST_MIN_S = 20, ALL_IN_S = 5;
  var MWT = 300;                                  // this plant's full thermal power, megawatts (pwr2_reactor.js RATED_THERMAL_KW; run_lesson.js compares them)

  function F(c) { return Math.round(c * 9 / 5 + 32); }
  function mins(s) {
    if (s < 45) return Math.max(1, Math.round(s)) + ' seconds';
    var n = Math.round(s / 60);
    if (n < 90) return n === 1 ? 'one minute' : n + ' minutes';
    n = Math.round(s / 3600);
    return n < 48 ? n + ' hours' : Math.round(s / 86400) + ' days';
  }
  function clock(s) { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); }
  /* THE READINGS, rounded as the board draws them (pwr_board_wiring.js). `decay` alone is not on the board, and the line says so. */
  function read(s) {
    var i = s.instruments, rg = ((s.control_state || {}).rod_groups || []).filter(function (x) { return x.id === 'control_rods'; })[0] || {};
    return { t: s.metadata.sim_time, thot: F(i.thot), tcold: F(i.tcold), tavg: F(i.tavg), mwe: Math.round(i.mwe_output) || 0,
             power: Math.max(0, i.power_range), rods: rg.steps, rodsFull: rg.max_steps, dump: Math.round(i.steam_dump_valve) || 0,
             adv: Math.round(i.adv_valve) || 0, tcv: Math.round(i.steam_flow * 100) || 0,
             feed: (i.fw_flow || 0) + (i.afw_flow || 0), afw: i.afw_flow || 0, afwPump: !!i.afw_pump_running, afwOpen: i.afw_block_open !== false, sg: i.sg_level,
             msiv: i.msiv_open !== false, safety: !!i.sg_safety_open, tripped: !!i.turbine_tripped, dumpHand: /^manual/.test((s.control_state || {}).steam_dump_mode || ''), advHand: (s.control_state || {}).adv_mode === 'manual',
             rcp: !!i.rcp_running, mg: !!i.rod_mg_tripped, scrammed: !!(s.rps_state && s.rps_state.scrammed),
             byHand: /^manual/.test((s.rps_state && s.rps_state.last_trip_reason) || ''), decay: Math.round(s.true_state.decay_heat_pct),
             decayMw: Math.max(1, Math.round(s.true_state.decay_heat_pct / 100 * MWT)) };
  }

  function LessonRunner(def) {
    this.def = def; this.n = 0; this.phase = 'ask'; this.list = []; this.marks = []; this.over = false;
    this.r = null; this.base = {}; this.said = {}; this.out = []; this.aside = null; this.asideKind = null; this.reason = null;
    this.line = null; this.lineAt = 0; this.wall = 0; this.quietAt = 0; this.nudged = 0; this.hinted = false;
    this.tripT = null; this.shown = false; this.wait = null; this.mid = 0; this.unarmedAt = 0; this.over5 = false; this.paused = false; this.armed = false; this.flash = 0;
    this.tpl = null; this.choice = null; this.from = 0; this.hi = 0; this.skipped = false; this.mine = false; this.last = null; this.pointed = null; this.steamT = null;
  }
  var P = LessonRunner.prototype;
  P.step = function () { return this.def.steps[this.n]; };
  P.index = function (id) { for (var k = 0; k < this.def.steps.length; k++) if (this.def.steps[k].id === id) return k; return -1; };
  P.val = function (v, id) { var t = typeof v === 'function' ? v(this.facts(), id) : v; return typeof t === 'string' && / /.test(t) && RD.BoardWords ? RD.BoardWords.say(t) : t; };   // the names of the board drawn
  P.facts = function () {
    var f = {}, r = this.r, b = this.base, k;
    for (k in r) f[k] = r[k];
    /* steam that passes, not a valve that reads open: the steam dump is behind the main steam isolation valve. A valve that opens and shuts by turns still carries heat away. */
    f.dumpOn = r.dump > 0 && r.msiv; f.advOn = r.adv > 0; f.pointed = this.pointed;
    f.leaving = this.steamT != null && r.t - this.steamT < 60;
    f.rods0 = b.rods; f.power0 = b.power == null ? null : b.power.toFixed(1); f.tavg0 = b.tavg;
    var since = this.tripT == null ? 0 : r.t - this.tripT;
    f.since = mins(since); f.Since = f.since.charAt(0).toUpperCase() + f.since.slice(1);
    f.moved = b.tavg == null ? 0 : r.tavg - b.tavg;
    f.waited = this.wait ? mins(r.t - this.wait.t0) : '';
    f.fast = !!(this.wait && this.wait.fast);
    f.left = this.wait ? clock(this.wait.end - r.t) : '';
    f.choice = this.choice; f.expect = this.choice === 'same' ? 'the same' : this.choice; f.skipped = this.skipped; f.shown = this.shown;
    f.kettles = String(Math.round(r.decayMw * 1000 / 1.5 / 1000) * 1000).replace(/(\d)(?=(\d{3})+$)/g, '$1,');   // kettles of 1,500 watts
    return f;
  };
  P.live = function (t) { var f = this.facts(); return t.replace(/\{=?(\w+)\}/g, function (m, k) { return k === 'power' ? f.power.toFixed(1) : f[k]; }); };
  P.fill = function (v, id) { var t = this.val(v, id); return t == null ? null : this.live(t); };
  /* the words are settled when the line appears, and so is every {=reading}; the other readings follow the board */
  P.say = function (v, id) {
    var self = this;
    this.asked = v === this.step().ask || v === this.step().yes ? this.val(v) : null;
    this.tpl = (this.val(v, id) || '').replace(/\{=\w+\}/g, function (m) { return self.live(m); });
    this.line = this.live(this.tpl); this.lineAt = this.quietAt = this.wall; this.flash++;
  };
  P.record = function (v, at) { var t = this.fill(v); if (t) { this.list.push(t); this.marks.push(at == null ? this.n : at); } };
  /* what was found at step n and after it is gone: the plant is back before it */
  P.forget = function (n) { var m = this.marks; this.list = this.list.filter(function (t, k) { return m[k] < n; }); this.marks = m.filter(function (k) { return k < n; }); };

  P.enter = function (n) {
    this.n = n; this.phase = 'ask'; this.wait = null; this.mid = 0; this.hinted = false; this.nudged = 0; this.shown = false; this.pointed = null; this.holding = false; this.mine = false; this.armed = false; this.unarmedAt = 0;
    var st = this.step();
    if (st.move === 'wait') {
      var from = st.until === 'trip' && this.tripT != null ? this.tripT : this.r.t, left = from + st.seconds - this.r.t;
      this.wait = { t0: this.r.t, end: from + st.seconds, at: this.wall, fast: this.warpOk && !this.over5 && left > FAST_MIN_S };
      if (st.until === 'start') this.base.tavg = this.r.tavg;
      if (left <= 0) { this.answered(); return; }
    }
    if (st.move === 'end') { this.over = true; this.record(st.found); }
    if (st.ready && !this.val(st.ready)) { this.holding = true; this.say(st.waiting); return; }
    this.say(st.ask);
  };
  P.answered = function () { var st = this.step(); this.phase = 'yes'; this.mine = false; this.say(this.shown && st.yesShown ? st.yesShown : st.yes); this.record(st.found); };
  P.next = function () { this.enter(this.n + 1); };

  P.feed = function (s, wall, env) {
    env = env || {};
    this.wall = wall; this.warpOk = env.warpOk !== false;
    var r = this.r = read(s), st;
    if (this.steamT > r.t) this.steamT = null;
    if (r.dump > 0 && r.msiv || r.adv > 0 || r.safety) this.steamT = r.t;
    if (this.line == null) { this.base.rods = r.rods; this.base.power = r.power; this.enter(0); }
    else this.line = this.live(this.tpl);
    this.paused = env.running === false;
    if (this.paused) { this.quietAt = wall; return; }
    if (this.over) return;
    st = this.step();
    /* a rewind to before the shutdown (the checkpoint can stand on the very second of it), or a reactor started again */
    if (this.tripT != null && !r.scrammed && (r.t < this.hi || r.power > 5)) {
      var to = r.t < this.hi ? this.from : this.index('scram');      // back to the step the player was on when it was pressed
      this.tripT = null; this.over5 = false; this.skipped = false; this.choice = null; this.forget(to); this.enter(to); this.setAside('rewound', this.def.aside.rewound); return;
    }
    if (r.scrammed && this.tripT != null) this.hi = r.t;
    if (this.tripT == null) {
      if (!r.scrammed) { if (!r.mg && r.rods > 0) { this.base.rods = r.rods; this.base.power = r.power; } }   // the last readings at power; ROD MG TRIP drops the rods first
      else {
        var at = this.index('scram'), tour = this.index('tower');
        this.tripT = this.hi = r.t; this.from = this.n; this.skipped = this.n < tour || (this.n === tour && this.phase !== 'yes');
        this.clearAside(); this.n = at; this.wait = null; this.holding = false; this.armed = false; this.unarmedAt = 0; this.phase = 'falling'; this.say(this.step().falling);
        return;
      }
    }
    if (this.phase === 'falling') {              // the rods take a moment to reach the bottom
      if (r.rods === 0 || r.t - this.tripT > ALL_IN_S) { this.phase = 'yes'; this.say(st.yes); this.record(!r.byHand ? (r.mg ? st.foundMg : st.foundSelf) : this.shown ? st.foundShown : st.found); }
      return;
    }
    if (this.holding && this.val(st.ready)) { this.holding = false; this.say(st.ask); }
    /* a step that `follows` the plant: its question (or its answer) is another one once the player took the valve by hand or stopped the turbine */
    else if (!this.unready() && this.asked && (st.follows === this.phase) && this.asked !== this.val(st[this.phase])) this.say(st[this.phase]);
    /* the player took the clock during a wait: a line that promises 5x is no longer true */
    if (this.wait && this.wait.fast && this.phase === 'ask' && (this.over5 || !this.warpOk)) {
      var promised = this.line === this.fill(st.ask);
      this.wait.fast = false;
      if (promised) this.say(st.ask);
    }
    /* only while SCRAM is still asked for: after the trip the caption goes back too, and that is no lapse */
    if (st.id === 'scram' && this.phase === 'ask') {
      /* the caption goes back a broadcast before the trip shows, so a press that worked is not called a lapse */
      if (env.armed) { if (this.asideKind === 'rewound') this.clearAside(); this.armed = true; this.unarmedAt = 0; }
      else if (this.armed && !this.unarmedAt) this.unarmedAt = wall;
      else if (this.armed && wall - this.unarmedAt >= LAPSE_MS) { this.armed = false; this.clearAside(); this.say(st.lapsed); }
    }
    if (this.wait && this.phase === 'ask' && r.t >= this.wait.end && (!this.mid || wall - this.mid >= READ_MS)) {
      this.mid = 0; this.answered(); return;
    }
    if (this.phase === 'ask' && st.hint && !this.holding && !this.hinted && wall - this.quietAt >= HINT_MS) { this.hinted = true; this.say(st.hint); }
    if (this.phase === 'ask' && !this.nudged && wall - this.quietAt >= NUDGE_MS) this.nudged = 1;
  };

  /* the question has no answer any more (the open valve has shut): back to waiting for one */
  P.unready = function () {
    var st = this.step();
    if (this.phase !== 'ask' || this.holding || !st.ready || this.val(st.ready)) return false;
    this.holding = true; this.say(st.waiting); return true;
  };
  /* a control the plant refused. After a shutdown the lesson knows why and says it; otherwise a short line, and the plant's own reason under it */
  P.refused = function (why) {
    if (!this.line) return;
    var c = this.last || {}, K = this.def.refusals || {}, k = !this.r || this.tripT == null ? null : c.action === 'isolate_feedwater' ? 'restore' : !this.r.scrammed ? null
      : /^rod_(nudge|start)$/.test(c.action) ? ((c.direction || c.steps) < 0 ? 'insert' : 'withdraw') : c.action === 'latch_turbine' ? 'latch' : null;
    this.setAside('refused', k && K[k] || this.def.aside.refused); this.reason = k && K[k] ? null : why; this.flash++;
  };
  P.accepted = function (a) {
    if (this.asideKind === 'refused' && !/^(set_speed|rod_stop|pause|resume|set_retry_mark|acknowledge_\w+)$/.test(a)) this.clearAside();
  };
  P.setAside = function (kind, text) { this.aside = this.fill(text); this.asideKind = kind; this.reason = null; };
  P.clearAside = function () { this.aside = null; this.asideKind = null; this.reason = null; };
  P.asking = function () { return !this.over && this.phase === 'ask' && !this.holding; };

  P.targets = function () {
    var st = this.step();
    if (this.over || this.phase !== 'ask' || this.holding || this.midDone() || this.paused) return [];
    return st.targets || [];
  };
  P.midDone = function () { return this.step().move === 'wait' && !!this.mid; };
  P.point = function (id) {
    if (this.targets().every(function (t) { return t.id !== id; })) return this.elsewhere(null);
    this.clearAside();
    if (this.unready()) return false;
    var st = this.step(), no = st.no || {};
    if (this.val(st.right).indexOf(id) !== -1) {
      this.pointed = id;
      if (st.move === 'wait') { this.say(st.mid); this.mid = this.wall; return true; }
      this.answered(); return true;
    }
    this.say(no[id] != null ? no[id] : no['*'], id);
    return false;
  };
  /* a click on the board that hit no target: every one gets an answer */
  P.elsewhere = function (item, pipe, near) {
    var st = this.step(), said;
    if (this.paused) return false;
    if (this.phase === 'ask' && !this.midDone() && (item || pipe)) {
      var t = this.targets().filter(function (x) { return x.items.indexOf(item) !== -1 || pipe && (x.pipes || []).indexOf(pipe) !== -1; })[0];
      if (t) return this.point(t.id);
    }
    if (this.aside || this.phase !== 'ask' || this.midDone() || this.holding) { this.flash++; this.quietAt = this.wall; return false; }
    said = item && st.anyItem && st.anyItem[item] || pipe && st.anyPipe && st.anyPipe[pipe] || near && this.def.near;
    this.say(said || st.any);
    return false;
  };
  P.canShow = function () { var m = this.step().move; return this.asking() && (m === 'point' || m === 'do'); };
  P.showMe = function () {
    if (!this.canShow()) return;
    this.clearAside();
    if (this.step().move === 'do') { this.shown = true; this.out.push({ action: 'scram' }); return; }
    this.shown = true; if (!this.point(this.val(this.step().right)[0])) this.shown = false;
  };
  P.choices = function () { return this.asking() && !this.paused && !this.aside && this.step().choices || []; };
  P.choose = function (id) {
    if (!this.choices().some(function (c) { return c.id === id; })) return;
    this.choice = id;
    if (this.step().yes) this.answered(); else this.next();
  };
  /* the player left and came back to the same plant */
  P.resume = function (wall) {
    this.clearAside(); this.over5 = false; this.wall = this.lineAt = this.quietAt = wall; this.nudged = 0;
    if (this.wait) this.wait.at = wall;
  };
  P.goOn = function () {
    if (this.aside) { this.clearAside(); this.quietAt = this.wall; return; }
    var st = this.step();
    if (this.over || this.phase === 'falling') return;
    if (this.phase === 'yes') { this.next(); return; }
    if (this.holding) { this.next(); return; }                    // no valve opened: nothing to find, so nothing to wait for
    if (st.move === 'go') { this.record(st.found); this.next(); }
  };
  P.playerSpeed = function () { this.over5 = true; this.mine = true; };
  /* A control the player used. The lesson says what it was, once, and carries on. */
  P.command = function (c) {
    this.last = c;
    if (!c || this.over || !this.r || !this.line) return;
    var a = c.action, K = this.def.aside, late = this.tripT != null, kind = null, text;
    /* two valves on the diagram that a later step speaks of: shut, the line says how to open them; open again, there is nothing more to say */
    var valve = /_msiv$/.test(a) ? 'msiv' : a === 'set_afw_block' ? 'afwv' : null;
    if (valve && (a === 'open_msiv' || c.open === true)) { if (this.asideKind === valve) this.clearAside(); this.said[valve] = 0; return; }
    if (late && a === 'scram') { this.clearAside(); return; }
    if (valve) kind = valve;
    else if (a === 'trip_rod_mg' && !late) kind = 'mg';
    else if (a === 'reset_rps' && late) { kind = 'reset'; this.said.reset = 0; }
    else if (a === 'set_load_target') kind = 'load';
    else if (/^rod_(nudge|start)$/.test(a)) kind = 'rods';
    else if (a === 'set_boron_target' || (c.channel_id === 'boron_conc')) kind = 'boron';
    else if (a === 'set_steam_dump') {
      if (c.mode === 'auto') { if (this.asideKind === 'dump') this.clearAside(); this.said.dump = 0; return; }
      kind = 'dump';
    } else if (a === 'set_rcp') {
      if (c.running !== false) { if (this.asideKind === 'rcp') this.clearAside(); this.said.rcp = 0; return; }
      kind = 'rcp';
    } else if (/^(set_(load_rate|adv|adv_setpoint|afw|afw_block|auto_channel|auto_setpoint|charging_flow|charging_pump|condenser_cw_temp|cvcs_auto|esf_auto|feed_coupled|feed_pump_speed|heater|hpi|letdown|pressure_setpoint|rhr|rhr_hx|spray|steam_dump_setpoint|trip_block)|open_\w+|close_\w+|isolate_\w+|latch_turbine|disconnect_grid|trip_turbine)$/.test(a)) kind = 'other';
    /* INSERT with the rods down is taken by the plant and does nothing: said at every press. A tap sends steps, a hold sends direction. */
    if (kind === 'rods' && late && (c.direction || c.steps) < 0 && (this.def.refusals || {}).insert) {
      if (this.r.rods > 0) { if (this.asideKind === 'out') this.clearAside(); return; }          // the trip was reset and the rods were moved out: INSERT works
      this.setAside(kind, this.def.refusals.insert); return;
    }
    if (kind === 'rods' && late && !this.r.scrammed && c.group_id !== 'shutdown_rods') { kind = 'out'; this.said.out = 0; }
    if (!kind || this.said[kind]) return;
    this.said[kind] = 1;
    text = K[kind]; if (text.early) text = late ? text.late : text.early;
    this.setAside(kind, text);
  };
  P.take = function () { var o = this.out; this.out = []; return o; };

  /* 5x for a wait, two seconds after the line has said so, unless the player has chosen a speed in this wait. When the wait is
   * over the clock is 1x, whoever raised it, so the plant does not run on while the player reads. Null: leave the clock alone. */
  P.speed = function () {
    var w = this.wait;
    if (!this.r || !w || !this.warpOk || this.paused) return null;
    if (this.phase === 'yes') return this.mine ? null : 1;
    return w.fast && !this.over5 && this.phase === 'ask' && this.r.t < w.end && this.wall - w.at >= WARN_MS ? FAST : null;
  };

  P.view = function () {
    var st = this.step(), self = this, keys = [], line = this.line, yes = this.phase === 'yes';
    if (this.paused && !this.over) line = this.def.aside.paused;
    else if (this.aside) { line = this.aside; keys.push('go'); }
    else if (yes || st.move === 'go' || this.holding) keys.push('go');
    else if (this.canShow()) keys.push('show');
    var t = this.targets(), more = yes ? st.moreYes : st.more, quiet = this.aside || this.paused || this.phase === 'falling' || this.holding, scope = yes && st.scopeYes !== undefined ? st.scopeYes : st.scope;
    /* what is outlined: the readings to watch for as long as the step stands, SCRAM while it is asked for, and after Show me the part itself */
    var out = this.paused || this.over ? [] : (this.val(st.outline) || []).filter(function (o) { return o.yes !== false || self.phase === 'ask' || self.shown; });
    if (yes && this.shown && this.pointed) out = out.concat(st.targets.filter(function (x) { return x.id === self.pointed; }));
    /* a pump the player stopped stays named, lit and outlined until it runs again */
    var off = !!(this.r && !this.r.rcp && this.def.pumpOff), lit = (off ? this.def.lit.rcp : []).concat(this.def.lit && this.def.lit[this.asideKind] || []);
    if (off && !this.paused) out = out.concat([{ frame: this.def.lit.rcp }]);
    return { line: line, keys: keys, step: this.n + 1, steps: this.def.steps.length, stepId: st.id, phase: this.phase,
             targets: t.map(function (x) { return { id: x.id, label: self.fill(x.label), frame: x.frame || x.items }; }),
             outline: out.map(function (o) { return o.frame || o.items; }), scope: scope ? scope.concat(lit) : null, omit: st.omit || [], list: this.list.slice(),
             names: st.names || [], choices: this.choices(), more: quiet && !this.over || more == null ? '' : this.fill(more), over: this.over, shown: yes && this.shown,
             warn: off ? this.def.pumpOff : '', reason: this.reason, nudge: this.nudged, flash: this.flash };
  };
  LessonRunner.read = read;
  RD.LessonRunner = LessonRunner;
})(typeof window !== 'undefined' ? window : globalThis);
