/* What the lower power walkthrough adds to run_ckl_short.js and run_style.js; keys are step numbers. Fields: Blueprint/SHORT_STEP_GUIDE.md. */
module.exports = function (h) { return {
  /* steps over the word limit, and what they may hold: five actions, one press or one condition each, with nine numbers and limits the player must keep to */
  /* raised 2026-12-26: the checks left the card and what they ask for stands in the actions (owner: "We could just make the check a part of the workstep"); the words of the ticks, up to 36 a step, are gone */
  over: { 2: 109, 3: 94, 4: 114, 5: 169 },   /* the words over the rules say what to do while none is lit */   /* 4: the goal says why this cut is slower */
  /* sentences behind More with an order or a limit the player does not need: [the sentence, why it may stay there, the words the face must say (one, or a list)] */
  known: {
  2: [
    ],
  3: [
    ],
  4: [
    ],
  5: [
    ]
  },
  /* goal lines that print "MW" as the turbine card does (run_style, the bare-MW rule) */
  exempt: ['Lower the load to 75 MW. The reactor follows the turbine.', 'Lower the load to 50 MW. Insert rods to cool the water.', 'Lower the load to 30 MW at 2 MW/min. At low load the reactor is slower to follow.', 'Lower the load to 15 MW. Steady the temperature.']
}; };
