/* What the hold full power walkthrough adds to run_ckl_short.js and run_style.js; keys are step numbers. Fields: Blueprint/SHORT_STEP_GUIDE.md. One range and the same two rules in every step (2026-12-25). */
module.exports = function (h) { return {
  /* over the word limit: SLOW, the range, both rules and the first dilution (1); two readings that end the step (3) */
  over: { 1: 84, 3: 74, 4: 82, 5: 89 },
  known: {
  1: [['It falls to 100 % over the next plant-day.', 'what the reading does by itself', ''],
      ['Below about 574 °F the GOVERNOR reaches 100 % and OUTPUT starts to fall.', 'why the temperature matters; the face keeps it at 575 °F or more', '575 and 588 °F']],
  2: [['Below about 574 °F the GOVERNOR reaches 100 % and OUTPUT starts to drop.', 'why the temperature matters; the face keeps it at 575 °F or more', '575 and 588 °F'],
      ['HOLD means the dilution is finished.', 'what the word on the board means', 'BORON STATUS reads HOLD']],
  3: [['The rods stop by themselves above 103 % REACTOR POWER.', 'the plant does it', 'hold WITHDRAW until it reads 575 °F'],
      ['Keep holding: they move again when the power falls below it.', 'it explains the hold on the face', 'hold WITHDRAW until it reads 575 °F']]
  },
  breaks: [
    { name: 'the top of the temperature band moved', check: 'numbers', step: 1, run: function (x) { x.s.accs[2].tol += 1; } },
    { name: 'the 580 °F limit moved', check: 'numbers', step: 3, run: function (x) { x.s.accs[1].v += 1; } },
    { name: 'the replay types another boron target than the face', check: 'numbers', step: 4, run: function (x) { x.s.cmd.value = 835; } },
    { name: 'the second dose left behind More', check: 'hidden', step: 5, run: function (x) { var d = x.s.do.filter(function (q) { return /rods near the top/.test(q.t); })[0]; x.s.do.splice(x.s.do.indexOf(d), 1); x.s.accs[2].note = d.t; } }]
}; };
