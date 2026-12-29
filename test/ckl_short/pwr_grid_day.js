/* What A Day on the Grid adds to run_ckl_short.js and run_style.js; keys are step numbers. Fields: Blueprint/SHORT_STEP_GUIDE.md. One range and the same two rules in every step from 2 on (#529). */
module.exports = function (h) { return {
  /* the range, both rules and the numbers */ over: { 2: 103, 3: 94, 4: 115, 5: 91, 6: 103, 7: 151, 8: 109 },   /* 2026-12-28, writing review: the range line says what ΔREF is (a player can start here), and step 7 says why it waits 40 minutes */   /* 8: 88 -> 92, 2026-12-28: the line says that the chart now shows the whole day */
  known: {},
  /* goal lines that print "MW" as the turbine card does (run_style, the bare-MW rule) */
  exempt: ['Lower the load to 50 MW for the night.', 'Raise the load to 100 MW for the morning.'],
  breaks: [
    { name: 'the ΔREF range on the tick is not the graded one', check: 'numbers', step: 2, run: function (x) { x.s.accs[2].tol += 1; } },
    { name: 'the night is longer than the card says', check: 'numbers', step: 5, run: function (x) { x.s.accs[0].v = 14400; } },
    { name: 'the load the time counts at is not the one the card names', check: 'numbers', step: 5, run: function (x) { x.s.accs[0].at = 60; } },
    { name: 'the boron number the card names is not the graded one', check: 'numbers', step: 4, run: function (x) { x.s.cmd.value = 553; x.s.do[0].until.v = 553; } }]
}; };
