/* What A Day on the Grid adds to run_ckl_short.js and run_style.js; keys are step numbers. Fields: Blueprint/SHORT_STEP_GUIDE.md. One range and the same two rules in every step from 2 on (#529). */
module.exports = function (h) { return {
  over: { 2: 200, 3: 200, 4: 200, 5: 200, 6: 200, 7: 200, 8: 200 },
  known: {},
  /* goal lines that print "MW" as the turbine card does (run_style, the bare-MW rule) */
  exempt: ['Lower the load to 50 MW for the night.', 'Raise the load to 100 MW for the morning.'],
  breaks: [
    { name: 'the ΔREF range on the tick is not the graded one', check: 'numbers', step: 2, run: function (x) { x.s.accs[2].tol += 1; } },
    { name: 'the night is longer than the card says', check: 'numbers', step: 5, run: function (x) { x.s.accs[0].v = 14400; } },
    { name: 'the boron number the card names is not the graded one', check: 'numbers', step: 4, run: function (x) { x.s.cmd.value = 553; x.s.do[0].until.v = 553; } }]
}; };
