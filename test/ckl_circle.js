/* ckl_circle.js -- THE CIRCLES OF A SHORT STEP IN ONE STATE (owner, 2026-12-26: "It's showing circles for worksteps that are not in work. Only the in work workstep should have a circle."). Not a runner: the rides of
 * run_ckl_phone_line, run_ckl_circles and run_walkthrough_routes ask it in every state they come through.
 * bad(S, pr, ck): '' or what is wrong. Never two open circles; never one on a line that is not drawn or not the marked one; none only when the step is done or the reactor has tripped; an X only on an action whose checks hold; the closed line has the same mark. */
exports.bad = function (S, pr, ck) {
  var st = pr.steps[ck.step_index]; if (!S.is(st) || ck.complete) return '';
  var row = ck.awaiting_ack ? -1 : S.nextRow(st, ck.accs), m = st.do.map(function (d, i) { return S.isRule(d) ? '' : S.mark(st, i, ck, false); }), open = [], b = [], line = /class="ckl-mark(?: ckl-mark-(\w+))?"/.exec(S.line(pr, ck));
  m.forEach(function (q, i) { if (q === 'now') open.push(i); });
  if (open.length > 1) b.push(open.length + ' open circles');
  if (row < 0) { if (open.length) b.push('an open circle on a finished step'); if (st.do.some(function (d, i) { return !d.fix && !S.isRule(d) && m[i] !== 'done'; })) b.push('a finished step has an action with no X'); }
  else if (ck.trip_notice) { if (open.length) b.push('an open circle after a trip'); }
  else {
    if (!open.length) b.push('no open circle and Continue dark');
    var n = S.marked(st, ck, row), d = st.do[n[0]], i = open[0];
    if (open.length && !S.isRule(d) && n[0] !== i) b.push('the circle is on "' + st.do[i].t.slice(0, 40) + '", the marked line is "' + d.t.slice(0, 40) + '"');
    if (i >= 0 && st.do[i].fix && !(d === st.do[i])) b.push('a circle on a line that is not drawn');
    m.forEach(function (q, k) { if (q === 'done' && S.own(st, k).some(function (r) { return !(ck.accs[r] || {}).met && !(ck.row_now || [])[r]; })) b.push('an X with an open check: ' + st.do[k].t.slice(0, 40)); });
  }
  var want = row < 0 ? 'done' : ck.trip_notice ? undefined : 'now'; if ((line || [])[1] !== want) b.push('the closed line has ' + (line || [])[1] + ', the card ' + want);
  return b.join('; ');
};
