/* ckl_circle.js -- THE CIRCLES OF A SHORT STEP IN ONE STATE (owner, 2026-12-26: "It's showing circles for worksteps that are not in work. Only the in work workstep should have a circle."). Not a runner: the rides of
 * run_ckl_phone_line (and _b, _c) and run_walkthrough_routes (and its parts) ask it in every state they come through, run_ckl_short in drawn ones.
 * bad(S, pr, ck): '' or what is wrong. Never two open circles; never one on a line that is not drawn or not the marked one; none only when the step is done or the reactor has tripped; an X only on an action whose checks hold; never one on an action Continue does not need any more: each check it is there for is met, and none of them is out again (a wrong Load is still to be put right); the closed line has the same mark. */
/* for a ride: one look a tick, asked again only when the state is another one. `tally` { n, bad: [first few] } */
exports.watch = function (S, pr, ck, tally) {
  if (!ck || ck.complete || !pr.steps[ck.step_index] || !S.is(pr.steps[ck.step_index])) return;
  var k = [ck.step_index, !!ck.awaiting_ack, !!ck.trip_notice, (ck.accs || []).map(function (a) { return a.met ? 1 : 0; }).join(''), (ck.row_now || []).join(), (ck.do_met || []).join(), (ck.do_ever || []).join(), (ck.do_look || []).join(), (ck.when_on || []).join(), ck.do_wait ? ck.do_wait.k : ''].join('/');
  if (k === tally.k) return; tally.k = k; tally.n = (tally.n || 0) + 1; var b = exports.bad(S, pr, ck); if (b && (tally.bad = tally.bad || []).length < 3) tally.bad.push('step ' + (ck.step_index + 1) + ': ' + b);
};
exports.bad = function (S, pr, ck) {
  var st = pr.steps[ck.step_index]; if (!S.is(st) || ck.complete) return '';
  var row = ck.awaiting_ack ? -1 : S.nextRow(st, ck.accs), m = st.do.map(function (d, i) { return S.isRule(d) ? '' : S.mark(st, i, ck, false); }), open = [], b = [], line = /class="ckl-mark(?: ckl-mark-(\w+))?"/.exec(S.line(pr, ck));
  m.forEach(function (q, i) { if (q === 'now') open.push(i); });
  if (open.length > 1) b.push(open.length + ' open circles');
  /* a press that only opens or closes a list (`look`): with Continue lit the first one not made has the circle, and none of them has an X */
  var un = st.do.map(function (d, i) { return d.look && ck.do_look && !ck.do_look[i] ? i : -1; }).filter(function (i) { return i >= 0; });
  if (un.some(function (i) { return m[i] === 'done'; })) b.push('an X on a press that was not made');
  if (row < 0) { if (open.join() !== un.slice(0, 1).join()) b.push('Continue lit, the circle is on [' + open + '], the first press not made is [' + un.slice(0, 1) + ']'); if (st.do.some(function (d, i) { return !d.fix && !S.isRule(d) && un.indexOf(i) < 0 && m[i] !== 'done'; })) b.push('a finished step has an action with no X'); }
  else if (ck.trip_notice) { if (open.length) b.push('an open circle after a trip'); }
  else {
    if (!open.length) b.push('no open circle and Continue dark');
    var n = S.marked(st, ck, row), d = st.do[n[0]], i = open[0];
    if (open.length && !S.isRule(d) && n[0] !== i) b.push('the circle is on "' + st.do[i].t.slice(0, 40) + '", the marked line is "' + d.t.slice(0, 40) + '"');
    if (i >= 0 && !st.do[i].fix && !(st.do[S.home(st, row)] || {}).fix && !(ck.do_wait && ck.do_wait.k === i) && !((st.do[i].until || {}).p === 'load_cmd_mwe' && ck.do_ever && !ck.do_ever[i]) && st.do[i].rows.concat(S.own(st, i)).every(function (r) { var e = st.accs[r], out = (ck.row_now || [])[r] === false; return ((ck.accs || [])[r] || {}).met && !(out && (e.keep || e.cont)); })) b.push('the circle is on "' + st.do[i].t.slice(0, 40) + '", and Continue does not need it any more');
    if (i >= 0 && st.do[i].fix && !(d === st.do[i])) b.push('a circle on a line that is not drawn');
    m.forEach(function (q, k) { if (q === 'done' && S.own(st, k).some(function (r) { return !((ck.accs || [])[r] || {}).met && !(ck.row_now || [])[r]; })) b.push('an X with an open check: ' + st.do[k].t.slice(0, 40)); });
  }
  var want = row < 0 ? S.late && S.late(st, ck) >= 0 || un.length ? 'now' : 'done' : ck.trip_notice ? undefined : 'now'; if ((line || [])[1] !== want) b.push('the closed line has ' + (line || [])[1] + ', the card ' + want);
  return b.join('; ');
};
