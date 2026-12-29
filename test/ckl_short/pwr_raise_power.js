/* What the raise power walkthrough adds to run_ckl_short.js and run_style.js; keys are step numbers. Fields: Blueprint/SHORT_STEP_GUIDE.md. Five steps since 2026-12-24. */
module.exports = function (h) {
  var act = function (x, w) { var d = x.s.do.filter(function (q) { return q.t.indexOf(w) >= 0; })[0]; if (!d) throw new Error('no action "' + w + '"'); return d; };
  return {
  /* raised 2026-12-26: the checks left the card and what they ask for stands in the actions (owner: "We could just make the check a part of the workstep"); the words of the ticks, up to 36 a step, are gone */
  over: { 1: 79, 3: 122, 4: 127, 5: 88 },   /* 1, 3 and 4 raised 2026-12-27 (owner's play test): the TRIP BLOCKS rows are not to be pressed, and why Load must follow at once; a reason is not cut for length */ /* 4 and 5: + "on the Reactor tab", 2026-12-26, where the new board has ΔREF */   /* the load once, then both rod buttons and when to let go */
  known: {
  1: [
      ],
  3: [],
  4: [],
  5: []
  },
  /* goal lines that print "MW" as the turbine card does (run_style, the bare-MW rule) */
  exempt: ['Raise the load to 90 MW and lower the boron again.', 'Raise the last 10 MW at half speed.', 'Let the plant settle at 100 MW.'],
  breaks: [
    { name: 'ΔREF band on the tick is not the graded one', check: 'numbers', step: 5, run: function (x) { x.s.accs[2].tol += 1; } },
    { name: 'the Letdown rule left behind More', check: 'taps', step: 3, run: function (x) { x.s.do = x.s.do.filter(function (d) { return !/Letdown/.test(d.t); }); x.s.learn += ' If Letdown reads ISOLATED, press OPEN as soon as Pressurizer level is above 20 %.'; } },
    { name: 'the rule that says when to let go left behind More', check: 'hidden', step: 4, run: function (x) { ['hold WITHDRAW', 'hold INSERT'].forEach(function (w) { var d = act(x, w), t = d.t; x.s.do.splice(x.s.do.indexOf(d), 1); x.s.learn += ' ' + t; }); } },
    { name: 'the boron dose left behind More', check: 'taps', step: 5, run: function (x) { var d = act(x, 'The rods are at 619'), t = d.t; x.s.do.splice(x.s.do.indexOf(d), 2);   /* and the line after it, which says to do it again */ x.s.learn += ' ' + t; } },
    { name: 'the Load rate limit has no action', check: 'kept', step: 3, run: function (x) { x.s.do.splice(x.s.do.indexOf(act(x, 'Load rate on the Turbine tab does not read 2')), 1); } }]
}; };
