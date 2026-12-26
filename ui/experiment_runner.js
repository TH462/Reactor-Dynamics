/* experiment_runner.js: RD.ExperimentRunner, the rules of an experiment (scenarios/experiment_*.js has the words). No DOM, no clock of its own, and no command:
 * it reads snapshots, so a Node test plays what the player gets.
 *
 *   var X = new RD.ExperimentRunner(def, saved);     saved: what save() returned, or nothing
 *   X.feed(snapshot, running)    every broadcast; returns true at the moment a step's goal is met (the page then puts the clock at 1x)
 *   X.choose(id | null) · X.go() · X.askHelp()       the only things that move the text on
 *   X.canGo() · X.note(fmt) · X.sections(fmt) · X.table(k, fmt) · X.marks()
 *   fmt(reading, value, how) -> text with its unit (the page's own converter). how: '' a reading, 'sign' with its sign, 'gap' [a, b] the difference of the two
 *   printed numbers, 'diff' a difference in the plant's own unit
 *
 * WHAT WAS SAID STAYS: every step up to the present one is a section, and its numbers are the ones kept when it was written. */
(function (g) {
  'use strict';
  var RD = g.RD = g.RD || {}, MEAN_S = 15;
  var DP = { dref: 1 };
  function read(s) {
    var i = s.instruments, c = s.control_state || {}, rg = (c.rod_groups || []).filter(function (x) { return x.id === 'control_rods'; })[0] || {};
    return { t: s.metadata.sim_time, power: i.power_range, temp: i.tavg, target: i.tref, dref: i.tavg_tref_dev, steam: i.steam_pressure, mwe: i.mwe_output,
             load: c.load_cmd_mwe != null ? c.load_cmd_mwe : c.load_target_mwe,   // what the Load box shows, not the walk behind it
             rods: rg.steps, boron: s.true_state.boron_ppm, dump: i.steam_dump_valve || 0, scram: s.rps_state && s.rps_state.scrammed ? 1 : 0, tripped: i.turbine_tripped ? 1 : 0 };
  }
  function X(def, saved) {
    this.def = def; this.n = 0; this.choice = undefined; this.kept = {}; this.base = null; this.met = {}; this.help = 0; this.ring = []; this.r = null; this.since = null; this.running = true;
    if (saved && saved.id === def.id && def.steps[saved.n]) { this.n = saved.n; this.choice = saved.choice; this.kept = saved.kept || {}; this.base = saved.base || null; this.met = saved.met || {}; this.help = saved.help || 0; }
  }
  var P = X.prototype;
  P.save = function () { return JSON.parse(JSON.stringify({ id: this.def.id, n: this.n, choice: this.choice, kept: this.kept, base: this.base, met: this.met, help: this.help })); };
  P.step = function () { return this.def.steps[this.n]; };
  P.val = function (k) {
    var r = this.r, b = this.base, a = k.split('.');
    if (a.length > 1) return (this.kept[a[0]] || {})[a[1]];
    if (k === 'rodsMoved') return r.rods - b.rods;
    if (k === 'boronMoved') return r.boron - b.boron;
    if (k === 'loadGap') return r.mwe - r.load;
    if (k === 'cooler') return this.kept.goal.temp - this.kept.end.temp;
    return r[k];
  };
  P.holds = function (list) { var self = this; return !!this.r && list.every(function (c) { var v = self.val(c[0]); return v >= c[1] && v <= c[2]; }); };
  /* what the gauges showed over the last quarter minute, without their flicker */
  P.mean = function () {
    var o = {}, L = this.ring, k; for (k in this.r) o[k] = this.r[k];
    ['power', 'temp', 'dref', 'target', 'steam', 'mwe'].forEach(function (q) { o[q] = L.reduce(function (a, b) { return a + b[q]; }, 0) / L.length; });
    return o;
  };
  P.feed = function (s, running) {
    this.running = running !== false;
    var r = this.r = read(s), last = this.ring[this.ring.length - 1], st = this.step();
    if (last && r.t < last.t) { this.ring = []; this.since = null; last = null; }              // a rewind
    if (!last || r.t > last.t) this.ring.push(r);
    while (this.ring.length > 1 && r.t - this.ring[0].t > MEAN_S) this.ring.shift();
    if (!this.base) this.base = { rods: r.rods, boron: r.boron, load: r.load };
    /* the start is what the plant reads until the player touches it, also when that is before the question is answered */
    if (this.n < 2 && !Object.keys(this.met).length && r.load === this.base.load && r.rods === this.base.rods && !r.scram && Math.abs(r.mwe - r.load) < 2) this.kept.start = this.mean();
    if (st.kind !== 'do' || this.met[st.id]) return false;
    if (st.enter && !this.kept[st.enter]) this.kept[st.enter] = this.mean();
    if (!this.holds(st.until)) { this.since = null; return false; }
    if (this.since == null) this.since = r.t;
    if (r.t - this.since < st.hold) return false;
    this.met[st.id] = 1; this.kept[st.keep] = this.mean(); this.since = null; return true;
  };
  P.canGo = function () { var st = this.step(); return st.kind === 'read' || (st.kind === 'do' && !!this.met[st.id]); };
  P.go = function () { if (!this.canGo()) return false; this.n++; this.since = null; return true; };
  P.choose = function (id) {
    var st = this.step(); if (st.kind !== 'choice') return false;
    this.choice = st.choices.some(function (c) { return c.id === id; }) ? id : null; this.n++; return true;
  };
  P.askHelp = function () { var h = this.step().help; if (!h || this.met[this.step().id] || this.help >= h.length) return false; this.help++; return true; };
  P.canHelp = function () { var st = this.step(); return !!st.help && !this.met[st.id] && this.help < st.help.length; };
  P.over = function () { return this.step().kind === 'end'; };

  function num(k, v) { return +(+v).toFixed(DP[k] || 0); }
  P.fill = function (t, fmt) {
    var self = this;
    return t.replace('{delta5C}', fmt('temp', 5, 'diff')).replace(/\{(\w+)(?:-(\w+))?\.(\w+)\}/g, function (m, a, b, k) {
      var u = a === 'now' ? self.r : self.kept[a], w = b && self.kept[b]; if (!u || (b && !w)) return '…';
      /* a difference is that of the two printed numbers, so the reader can check it */
      return b ? fmt(k, [u[k], w[k]], 'gap') : fmt(k, u[k], k === 'dref' ? 'sign' : '');
    });
  };
  P.note = function (fmt) {
    var st = this.step(), self = this;
    if (st.kind !== 'do' || !this.r) return '';
    if (this.met[st.id]) return st.met;
    if (!this.running) return 'The plant is paused. Press Play to go on.';
    var hit = st.notes.filter(function (q) { return self.holds(q.when); })[0];
    return hit ? this.fill(hit.text, fmt) : '';
  };
  /* [{ id, head, paras, more, choices, chosen, help, table }], the present step last */
  P.sections = function (fmt) {
    var self = this, F = function (t) { return self.fill(t, fmt); };
    return this.def.steps.slice(0, this.n + 1).map(function (st, k) {
      var here = k === self.n, p = [], c = null;
      if (st.lead) p.push(F(st.lead[self.choice] || st.lead.none));
      if (st.cases) { c = st.cases.filter(function (q) { return self.holds(q.when); })[0]; p = p.concat(c.text.map(F)); }
      p = p.concat(st.text.map(F));
      var got = st.kind === 'choice' && !here ? st.choices.filter(function (q) { return q.id === self.choice; })[0] : null;
      return { id: st.id, head: st.head, paras: p, more: st.more ? st.more.map(F) : null, choices: st.kind === 'choice' && here ? st.choices : null, skip: st.skip,
               chosen: got ? st.chosen + got.text : null, help: st.help ? st.help.slice(0, self.help) : [], table: !!st.table };
    });
  };
  /* a step's readings: before, and now or as they settled */
  P.table = function (id, fmt) {
    var st = this.def.steps.filter(function (q) { return q.id === id; })[0], a = this.kept[st.from], done = this.met[st.id], b = done ? this.kept[st.keep] : this.r;
    return { cols: [st.cols[0], done ? st.cols[2] : st.cols[1]], rows: st.table.map(function (k) { var s = k === 'dref' ? 'sign' : ''; return [k, a ? fmt(k, a[k], s) : '…', b ? fmt(k, b[k], s) : '…']; }) };
  };
  P.marks = function () { var st = this.step(); return !st.mark || (st.markWhile && !this.holds(st.markWhile)) ? [] : st.mark; };
  X.read = read; X.num = num;
  RD.ExperimentRunner = X;
})(typeof window !== 'undefined' ? window : globalThis);
