/* What the hold full power walkthrough adds to run_ckl_short.js and run_style.js; keys are step numbers. Fields: Blueprint/SHORT_STEP_GUIDE.md. One range and the same two rules in every step (2026-12-25). */
module.exports = function (h) { return {
  /* over the word limit: the range, both rules and the dose */
  /* raised 2026-12-26: the checks left the card and what they ask for stands in the actions (owner: "We could just make the check a part of the workstep"); the words of the ticks, up to 36 a step, are gone */
  over: { 2: 81, 3: 95, 4: 96, 5: 103 },   /* 4 and 5 two words more since 2026-12-29: which two numbers are compared, and which one the new number is counted from */
  known: {
  1: [
      ],
  2: [],
  3: [
      ]
  },
  breaks: [
    { name: 'the top of the temperature band moved', check: 'numbers', step: 2, run: function (x) { x.s.accs[1].tol += 1; } },
    { name: 'the 580 °F limit moved', check: 'numbers', step: 4, run: function (x) { x.s.accs[2].tol += 1; } },
    { name: 'the dose the card sums up is not the dose it names', check: 'numbers', step: 4, run: function (x) { x.s.do[0].num.plus = -30; } },
    { name: 'the last dose left behind More', check: 'hidden', step: 5, run: function (x) { var d = x.s.do.filter(function (q) { return /Control rods read 610/.test(q.t); })[0]; x.s.do.splice(x.s.do.indexOf(d), 1); x.s.accs[2].note = d.t; } }]
}; };
