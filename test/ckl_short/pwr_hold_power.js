/* What the hold full power walkthrough adds to run_ckl_short.js and run_style.js; keys are step numbers. Fields: Blueprint/SHORT_STEP_GUIDE.md. */
module.exports = function (h) { return {
  /* over the word limit: the boron, then the rods in, then the rods out, in one step (4); the same with five things to read at the end (5) */
  over: { 1: 81,   /* what xenon is, and both rod buttons for a start that is off */
    3: 72, 4: 101, 5: 100 },
  known: {
  1: [['It falls to 100 % over the next plant-day.', 'what the reading does by itself', ''],
      ['Below about 574 °F the GOVERNOR reaches 100 % and OUTPUT starts to fall.', 'why the temperature matters; the face keeps it at 575 °F or more', '575 to 584 °F']],
  2: [['Below about 574 °F the GOVERNOR reaches 100 % and OUTPUT starts to drop.', 'why the temperature matters; the water warms in this step, and step 3 has the WITHDRAW rule', ''],
      ['HOLD means the dilution is finished.', 'what the word on the board means', 'BORON STATUS to read HOLD']],
  3: [['The rods stop by themselves above 103 % REACTOR POWER.', 'the plant does it', 'tap WITHDRAW 3 times'],
      ['If that happens, wait a plant-minute.', 'the next look at the temperature is minutes away', 'Withdraw by the rule below']],
  5: [['You dilute, insert the rods and withdraw them, and the plant is back where it started.', 'a summary of the actions', ['Lower the BORON number', 'hold INSERT for 10 steps', 'tap WITHDRAW 3 times']]]
  },
  breaks: [
    { name: 'the top of the temperature band moved', check: 'numbers', step: 1, run: function (x) { x.s.accs[2].tol += 1; } },
    { name: 'the 580 °F limit moved', check: 'numbers', step: 3, run: function (x) { x.s.accs[2].v += 1; } },
    { name: 'the replay types another boron target than the face', check: 'numbers', step: 4, run: function (x) { x.s.cmd.value = 835; } },
    { name: 'a wrong tap count', check: 'taps', step: 3, run: function (x) { x.s.do[1].t = x.s.do[1].t.replace('3 times', '30 times'); } },
    { name: 'the second dose left behind More', check: 'taps', step: 5, run: function (x) { var d = x.s.do.filter(function (q) { return /below 572/.test(q.t); })[0]; x.s.do.splice(x.s.do.indexOf(d), 1); x.s.accs[2].note = d.t; } }]
}; };
