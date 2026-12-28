/* What the shutdown walkthrough adds to run_ckl_short.js; keys are step numbers. Fields: Blueprint/SHORT_STEP_GUIDE.md. */
module.exports = function (h) { return {
  /* graded just under the number the tile rounds to: 4.95 % is "5 %", 4.5 MW is "5" */
  over: { 2: 80 },   /* where the status word is, and what it reads after the press (OWNER, 2026-12-26: "we don't want to cut important info just to meet an arbitrary length") */
  /* sentences behind More with an order or a limit the player does not need: [the sentence, why it may stay there, the words the face must say (one, or a list)] */
  known: {
  1: [
    ],
  2: [
    ]
  },
  name: { power_pct: ['Reactor power', Math.ceil], mwe_output: ['Output', Math.ceil] },
  breaks: [{ name: 'the 5 % row read as 6', check: 'numbers', step: 1, run: function (x) { x.s.accs[3].tick = 'Reactor power below 6 %'; } },
    { name: 'the steam dump press taken off the face', check: 'hidden', step: 2, run: function (x) { x.s.do.shift(); } }]
}; };
