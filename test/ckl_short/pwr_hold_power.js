/* What the hold full power walkthrough adds to run_ckl_short.js and run_style.js; keys are step numbers. Fields: Blueprint/SHORT_STEP_GUIDE.md. One range and the same two rules in every step (2026-12-25). */
module.exports = function (h) { return {
  /* over the word limit: the range, both rules and the dose */
  over: { 4: 85, 5: 85 },
  known: {
  1: [['It falls to 100 % over the next plant-day.', 'what the reading does by itself', ''],
      ['Below about 574 °F the GOVERNOR reaches 100 % and OUTPUT starts to fall.', 'why the temperature matters; the next step keeps it at 575 °F or more', '']],
  2: [['Below about 574 °F the GOVERNOR reaches 100 % and OUTPUT starts to drop.', 'why the temperature matters; the face keeps it at 575 °F or more', '575 and 588 °F'],
      ['HOLD means the dilution is finished.', 'what the word on the board means', 'BORON STATUS reads HOLD']],
  3: [['The rods stop by themselves above 103 % REACTOR POWER.', 'the plant does it', 'Hold WITHDRAW until it reads 577 °F'],
      ['Keep holding: they move again when the power falls below it.', 'it explains the hold on the face', 'Hold WITHDRAW until it reads 577 °F']]
  },
  breaks: [
    { name: 'the top of the temperature band moved', check: 'numbers', step: 2, run: function (x) { x.s.accs[1].tol += 1; } },
    { name: 'the 580 °F limit moved', check: 'numbers', step: 4, run: function (x) { x.s.accs[2].tol += 1; } },
    { name: 'the dose the card sums up is not the dose it names', check: 'numbers', step: 4, run: function (x) { x.s.do[0].num.plus = -30; } },
    { name: 'the last dose left behind More', check: 'hidden', step: 5, run: function (x) { var d = x.s.do.filter(function (q) { return /The rods read 610/.test(q.t); })[0]; x.s.do.splice(x.s.do.indexOf(d), 1); x.s.accs[2].note = d.t; } }]
}; };
