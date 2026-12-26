/* What the hold full power walkthrough adds to run_ckl_short.js and run_style.js; keys are step numbers. Fields: Blueprint/SHORT_STEP_GUIDE.md. One range and the same two rules in every step (2026-12-25). */
module.exports = function (h) { return {
  /* over the word limit: the range, both rules and the dose */
  over: { 4: 85, 5: 85 },
  known: {
  1: [['Reactor power counts only fission, so it falls from near 101 % to 100 % over the next plant-day as decay heat builds up.', 'what the reading does by itself', ''],
      ['Below about 574 °F Governor reaches 100 % and Output starts to fall.', 'why the temperature matters; the next step keeps it at 575 °F or more', '']],
  2: [['HOLD means the boron has stopped changing.', 'what the word on the board means', 'Boron target reads HOLD']],
  3: [['The rods stop withdrawing at 103 % Reactor power.', 'the plant does it', 'Hold WITHDRAW until Coolant temp reads 577 °F'],
      ['Keep holding WITHDRAW: they move again when Reactor power falls below 103 %.', 'it explains the hold on the face', 'Hold WITHDRAW until Coolant temp reads 577 °F']]
  },
  breaks: [
    { name: 'the top of the temperature band moved', check: 'numbers', step: 2, run: function (x) { x.s.accs[1].tol += 1; } },
    { name: 'the 580 °F limit moved', check: 'numbers', step: 4, run: function (x) { x.s.accs[2].tol += 1; } },
    { name: 'the dose the card sums up is not the dose it names', check: 'numbers', step: 4, run: function (x) { x.s.do[0].num.plus = -30; } },
    { name: 'the last dose left behind More', check: 'hidden', step: 5, run: function (x) { var d = x.s.do.filter(function (q) { return /Control rods read 610/.test(q.t); })[0]; x.s.do.splice(x.s.do.indexOf(d), 1); x.s.accs[2].note = d.t; } }]
}; };
