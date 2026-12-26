/* experiment_runner.js: RD.ExperimentRunner, the rules of an experiment (scenarios/experiment_*.js has the words). No DOM, no clock of its own, and no command:
 * it reads snapshots, so a Node test plays what the player gets.
 *
 *   var X = new RD.ExperimentRunner(def, saved);     saved: what save() returned, or nothing
 *   X.feed(snapshot, running, drawn)   every broadcast, with the instruments as the board draws them (it steadies them; a kept number is the drawn one); returns true at the moment a step's goal is met (the page then puts the clock at 1x)
 *   X.choose(id | null) · X.go() · X.askHelp()       the only things that move the text on
 *   X.canGo() · X.note(fmt) · X.sections(fmt) · X.table(k, fmt) · X.marks()
 *   fmt(reading, value, how) -> text with its unit (the page's own converter). how: '' whole, for a sentence; 'board' as the board shows it, for a table;
 *   'gap' [a, b] the difference of the two whole numbers; 'diff' a difference in the plant's own unit
 *
 * WHAT WAS SAID STAYS: every step up to the present one is a section, and its numbers are the ones kept when it was written. */
(function (g) {
  'use strict';
  var RD = g.RD = g.RD || {}, MEAN_S = 15;
  var DP = { dref: 1, power: 1 };   // the decimals the board shows
  function read(s, drawn) {
    var i = drawn || s.instruments, c = s.control_state || {}, rg = (c.rod_groups || []).filter(function (x) { return x.id === 'control_rods'; })[0] || {};
    return { t: s.metadata.sim_time, power: i.power_range, temp: i.tavg, target: i.tref, dref: i.tavg_tref_dev, steam: i.steam_pressure, cold: i.tcold, speed: s.metadata.time_acceleration, mwe: i.mwe_output,
             load: c.load_cmd_mwe != null ? c.load_cmd_mwe : c.load_target_mwe,   // what the Load box shows, not the walk behind it
             rods: rg.steps, boron: s.true_state.boron_ppm, dump: i.steam_dump_valve || 0, scram: s.rps_state && s.rps_state.scrammed ? 1 : 0, tripped: i.turbine_tripped ? 1 : 0 };
  }
  function X(def, saved) {
    this.def = def; this.n = 0; this.part = 0; this.picks = {}; this.mv = null; this.kept = {}; this.base = null; this.met = {}; this.helped = {}; this.ring = []; this.r = this.d = null; this.since = null; this.running = true;
    var at = saved && saved.id === def.id ? def.steps.map(function (q) { return q.id; }).indexOf(saved.at) : -1;
    if (at >= 0) { this.n = at; this.part = saved.part || 0; this.picks = saved.picks || {}; this.kept = saved.kept || {}; this.base = saved.base || null; this.met = saved.met || {}; this.helped = saved.helped || {}; }
  }
  var P = X.prototype;
  P.save = function () { return JSON.parse(JSON.stringify({ id: this.def.id, at: this.step().id, part: this.part, picks: this.picks, kept: this.kept, base: this.base, met: this.met, helped: this.helped })); };
  P.step = function () { return this.def.steps[this.n]; };
  P.val = function (k) {
    var r = this.r, b = this.base, a = k.split('.');
    if (a.length > 1) return (this.kept[a[0]] || {})[a[1]];
    if (k === 'rodsMoved') return r.rods - b.rods;
    if (k === 'boronMoved') return r.boron - b.boron;
    if (k === 'loadGap') return r.mwe - r.load;
    if (k === 'cooler') return this.kept.goal.temp - this.kept.end.temp;
    if (k === 'loadMoved') return r.load - this.kept.held.load;
    if (k === 'powerBack') return r.power - this.kept.held.power;
    if (k === 'rodsIn') return this.kept.held.rods - this.kept.done.rods;
    if (k === 'rodsQuiet') return r.t - this.mv.t;
    return r[k];
  };
  P.holds = function (list) { var self = this; return !!this.r && list.every(function (c) { var v = self.val(c[0]); return v >= c[1] && v <= c[2]; }); };
  /* what the gauges showed over the last quarter minute, without their flicker */
  P.mean = function () {
    var o = {}, L = this.ring, k; for (k in this.r) o[k] = this.r[k];
    ['power', 'temp', 'dref', 'target', 'steam', 'cold', 'mwe'].forEach(function (q) { o[q] = L.reduce(function (a, b) { return a + b[q]; }, 0) / L.length; });
    return o;
  };
  /* the reading of this moment under a name: the one the board shows too */
  P.keep = function (name) { var o = {}, k; for (k in this.d) o[k] = Math.round(this.d[k] * 1e4) / 1e4; this.kept[name] = o; };
  P.feed = function (s, running, drawn) {
    this.running = running !== false;
    var r = this.r = read(s), last = this.ring[this.ring.length - 1], st = this.step(); this.d = drawn ? read(s, drawn) : r;
    if (last && r.t < last.t) { this.ring = []; this.since = null; last = null; this.mv = null; if (st.low) delete this.kept[st.low]; }              // a rewind
    if (!last || r.t > last.t) this.ring.push(r);
    while (this.ring.length > 1 && r.t - this.ring[0].t > MEAN_S) this.ring.shift();
    if (!this.mv || this.mv.rods !== r.rods) this.mv = { rods: r.rods, t: r.t };
    if (!this.base) this.base = { rods: r.rods, boron: r.boron, load: r.load };
    /* the start is what the plant reads until the player touches it, also when that is before the question is answered */
    if (this.n < 2 && !Object.keys(this.met).length && r.load === this.base.load && r.rods === this.base.rods && !r.scram && Math.abs(r.mwe - r.load) < 2) this.kept.start = this.mean();
    if (st.kind !== 'do') return false;
    if (this.met[st.id]) { if (this.holds(st.until)) this.keep(st.keep); return false; }       // up to the press of Continue
    if (st.low && (!this.kept[st.low] || this.d.power < this.kept[st.low].power)) this.keep(st.low);
    if (!this.holds(st.until)) { this.since = null; return false; }
    if (this.since == null) this.since = r.t;
    if (r.t - this.since < st.hold) return false;
    this.met[st.id] = 1; this.keep(st.keep); this.since = null; return true;
  };
  P.canGo = function () { var st = this.step(); return st.kind === 'read' || (st.kind === 'do' && !!this.met[st.id]); };
  P.next = function () { do { this.n++; this.part = 0; this.since = null; this.enter(); } while (this.out(this.step())); };
  P.enter = function () { var st = this.step(), q = st.parts && st.parts[this.part]; if (st.enter && !this.part) this.keep(st.enter); if (q && q.enter) this.keep(q.enter); };
  P.out = function (st) { return !!st.only && !this.holds(st.only); };
  P.go = function () {
    if (!this.canGo()) return false; var st = this.step();
    if (st.parts && this.part < st.parts.length - 1) { this.part++; this.enter(); } else this.next();
    return true;
  };
  P.choose = function (id) {
    var st = this.step(); if (st.kind !== 'choice') return false;
    this.picks[st.id] = st.choices.some(function (c) { return c.id === id; }) ? id : null; this.next(); return true;
  };
  P.askHelp = function () { if (!this.canHelp()) return false; var id = this.step().id; this.helped[id] = (this.helped[id] || 0) + 1; return true; };
  P.canHelp = function () { var st = this.step(); return !!st.help && !this.met[st.id] && (this.helped[st.id] || 0) < st.help.length; };
  P.over = function () { return this.step().kind === 'end'; };

  /* one rounding: the whole number is that of the number on the board */
  function num(k, v, board) { v = +(+v).toFixed(DP[k] || 0); return board ? v : Math.round(v); }
  P.fill = function (t, fmt) {
    var self = this;
    return t.replace(/\{diff:([\d.]+)\}/g, function (m, d) { return fmt('temp', +d, 'diff'); }).replace(/\{(\w+)(?:-(\w+))?\.(\w+)\}/g, function (m, a, b, k) {
      var u = a === 'now' ? self.d : self.kept[a], w = b && self.kept[b]; if (!u || (b && !w)) return '…';
      /* a difference is that of the two printed numbers, so the reader can check it */
      return b ? fmt(k, [u[k], w[k]], 'gap') : fmt(k, u[k], '');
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
    return this.def.steps.slice(0, this.n + 1).filter(function (st) { return !self.out(st); }).map(function (st) {
      var here = st === self.step(), p = [], c = null;
      if (st.lead && (!st.leadIf || self.holds(st.leadIf))) p.push(F(st.lead[self.picks[st.leadOf]] || st.lead.none));
      if (st.cases) { c = st.cases.filter(function (q) { return self.holds(q.when); })[0]; p = p.concat(c.text.map(F)); }
      p = p.concat(st.text.map(F));
      if (st.parts) p = p.concat(st.parts.slice(0, here ? self.part + 1 : 99).map(function (q) { return F(q.text); }));
      var got = st.kind === 'choice' && !here ? st.choices.filter(function (q) { return q.id === self.picks[st.id]; })[0] : null;
      return { id: st.id, head: st.head, paras: p, more: st.more && !(here && st.parts && self.part < st.parts.length - 1) ? st.more.map(F) : null, choices: st.kind === 'choice' && here ? st.choices : null,
               chosen: got ? st.chosen + got.text : null, help: st.help ? st.help.slice(0, self.helped[st.id] || 0).map(F) : [], table: !!st.table };
    });
  };
  /* a step's readings: before, and now or as they settled */
  P.table = function (id, fmt) {
    var st = this.def.steps.filter(function (q) { return q.id === id; })[0], a = this.kept[st.from], done = this.met[st.id], b = done ? this.kept[st.keep] : this.d;
    return { cols: [st.cols[0], done ? st.cols[2] : st.cols[1]], rows: st.table.map(function (k) { return [k, a ? fmt(k, a[k], 'board') : '…', b ? fmt(k, b[k], 'board') : '…']; }) };
  };
  /* the parts to frame: always, or [part, condition] */
  P.marks = function () {
    var st = this.step(), self = this; if (st.parts) return [st.parts[this.part].mark];
    return (st.mark || []).filter(function (m) { return typeof m === 'string' || self.holds(m[1]); }).map(function (m) { return typeof m === 'string' ? m : m[0]; });
  };
  X.read = read; X.num = num;
  RD.ExperimentRunner = X;
})(typeof window !== 'undefined' ? window : globalThis);
