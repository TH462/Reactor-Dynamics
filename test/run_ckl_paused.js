/* run_ckl_paused.js -- THE CLOCK IS PAUSED WHEN THE PLAYER DOES WHAT THE STEP ASKS (play-test of rc36, 2026-12-24). All nine walkthroughs are played by the closed phone line; where a step
 * opens the game is saved, and for every numbered action that types a number or presses a button a copy does that action before the clock has moved once, then plays on by the line. It fails when the
 * step comes to stand on a check that only a press can meet, with no action marked that asks for a press, no count running and Continue dark, for a plant-minute.
 *   node test/run_ckl_paused.js [--only=<procedure id>]      nine rides, then Raise Power with the fix taken out, which must fail */
var cp = require('child_process'), IDS = 'pwr_heatup pwr_startup pwr_raise_power pwr_hold_power pwr_grid_day pwr_lower_power pwr_shutdown pwr_cooldown pwr_pressure_control pwr_sg_level'.split(' ');
var one = (process.argv.filter(function (a) { return /^--ride=/.test(a); })[0] || '').slice(7), only = (process.argv.filter(function (a) { return /^--only=/.test(a); })[0] || '').slice(7);
if (one) {
  var P = require('./run_ckl_phone_line.js'), RD = globalThis.RD, S = RD.CklShort, id = one.replace(/!$/, ''), broken = one !== id, pr = RD.MANUAL_PROCEDURES.pwr2.filter(function (p) { return p.id === id; })[0];
  /* the break needs a step whose LOAD row carries its own command; the five-step Raise Power has none, and no other walkthrough goes red in its first steps (MEASURED 2026-12-24, all nine). So it rides a
   * frozen copy of the ten-step card's first five steps (c06fad4e), which is green with the rule in place: the case is about the rule, not the card */
  if (broken) { var od = JSON.parse(require('fs').readFileSync(__dirname + '/fixtures/raise_power_ten_step.json', 'utf8')); Object.keys(pr).forEach(function (k) { delete pr[k]; }); Object.assign(pr, od);
    var g = RD.InstructorLayer.prototype._gradeAccs; RD.InstructorLayer.prototype._gradeAccs = function (h, st, sn) { var d = st.do; st.do = null; try { return g.call(this, h, st, sn); } finally { st.do = d; } }; }
  var ORDER = /\b(type|tap|press|hold|raise|lower|insert|withdraw)\b/i, bad = [], tried = 0, seen = -1, svc = P.boot(pr.from);
  var stands = function (s) { var c = s.instructor.checklist, st = pr.steps[c.step_index]; if (!st || !st.do || c.awaiting_ack || c.trip_notice || c.do_wait) return false;
    var r = S.nextRow(st, c.accs), e = st.accs[r]; if (!e || !(e.drop || (e.cmd && (!e.p || e.exact)))) return false;
    return !S.now(st, r, c.do_met, c.when_on, null).some(function (i) { return ORDER.test(st.do[i].t); }); };
  var r = P.play(svc, id, { react_s: 3, max_min: 1500, scrammed: pr.trip_ok === true || id === 'pwr_shutdown' /* it asks for SCRAM */, watch: function (s, out, step) {
    if (step === seen || broken && step > 4) return; seen = step; var st = pr.steps[step]; if (!st.do) return; var sv = JSON.stringify(svc.saveState());
    st.do.forEach(function (d) { if (d.fix || d.when || d.pace || !ORDER.test(d.t) || /^(Wait|Check [^.]*\.$|Leave)/.test(d.t)) return; tried++;
      var v = P.boot(pr.from), since = null, stuck = 0; v.loadState(JSON.parse(sv));
      var q = P.play(v, id, { resume: true, first: d.t, snap: s, react_s: 3, max_min: 5, to_step: step + 1, scrammed: true, watch: function (s2) { if (stuck) return; if (!stands(s2)) { since = null; return; } var t = s2.metadata.sim_time; if (since == null) since = t; else if (t - since >= 60) stuck = 1; } });
      if (!q.presses && !q.held) out.unread = (out.unread || []).concat((step + 1) + ' ' + d.t);
      if (stuck) bad.push('step ' + (step + 1) + ': ' + d.t); }); }, to_step: broken ? 4 : undefined });
  console.log(JSON.stringify({ end: r.end, tried: tried, bad: bad, unread: r.unread || [] })); process.exit(0);
}
var L = (only ? [only] : IDS.concat('pwr_raise_power!')), out = {}, live = 0, pass = 0, fail = 0, POOL = Math.max(1, +process.env.RD_FORK_JOBS || 4);
/* the line run_ci_shards reads to prove the runner keeps to the children run_all gives it; a --route that names no ride stops here */
var route = (process.argv.filter(function (a) { return /^--route=/.test(a); })[0] || '').slice(8); if (route) L = L.filter(function (x) { return x.indexOf(route) >= 0; });
console.log(L.length + ' runs, ' + POOL + ' at a time'); if (!L.length) process.exit(1);
(function next() {
  while (live < POOL && L.length) (function (id) { live++; cp.execFile(process.execPath, [__filename, '--ride=' + id], { maxBuffer: 1 << 26 }, function (e, so, se) { live--; var o; try { o = JSON.parse(so.trim().split('\n').pop()); } catch (x) { o = { end: 'no result: ' + String(se).slice(0, 300), bad: [], tried: 0, unread: [] }; }
    var br = /!$/.test(id), good = o.end === 'complete' && o.tried > 0 && !o.bad.length, ok = br ? o.bad.length > 0 : good; if (ok) pass++; else fail++;
    console.log((ok ? '  PASS  ' : '  FAIL  ') + (br ? '   red when broken: a press that came before its turn is not credited' : id + ': every action done while paused leaves something to do') + '\n        ' + o.end + ', ' + o.tried + ' actions tried' + (o.bad.length ? '; stands still after ' + o.bad.join(' | ') : '') + (o.unread.length ? '; not played: ' + o.unread.join(' | ') : ''));
    next(); }); })(L.shift());
  if (!live && !L.length) { console.log(pass + ' passed  ' + fail + ' failed'); process.exit(fail ? 1 : 0); }
})();
