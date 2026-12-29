/* What A Day on the Grid adds to run_ckl_short.js and run_style.js; keys are step numbers. Fields: Blueprint/SHORT_STEP_GUIDE.md. One range and the same two rules in every step (#529). */
module.exports = function (h) { return {
  /* the range, both rules and the numbers */ over: { 1: 111, 2: 94, 3: 115, 4: 91, 5: 103, 6: 151, 7: 109 },   /* 2026-12-29, 1.12.2 merged in: the range line says what ΔREF is (a player can start here), and step 6 why it waits 40 minutes */   /* 7: 88 -> 92, 2026-12-28: the line says that the chart now shows the whole day */
  known: {},
  /* goal lines that print "MW" as the turbine card does (run_style, the bare-MW rule) */
  exempt: ['Lower the load to 50 MW for the night.', 'Raise the load to 100 MW for the morning.'],
  breaks: [
    { name: 'the ΔREF range on the tick is not the graded one', check: 'numbers', step: 1, run: function (x) { x.s.accs[2].tol += 1; } },
    { name: 'the night is longer than the card says', check: 'numbers', step: 4, run: function (x) { x.s.accs[0].v = 14400; } },
    { name: 'the load the time counts at is not the one the card names', check: 'numbers', step: 4, run: function (x) { x.s.accs[0].at = 60; } },
    { name: 'the boron number the card names is not the graded one', check: 'numbers', step: 3, run: function (x) { x.s.cmd.value = 553; x.s.do[0].until.v = 553; } }]
}; };
