/* What the lower power walkthrough adds to run_ckl_short.js and run_style.js; keys are step numbers. Fields: Blueprint/SHORT_STEP_GUIDE.md. */
module.exports = function (h) { return {
  /* steps over the word limit, and what they may hold: five actions, one press or one condition each, with nine numbers and limits the player must keep to */
  over: { 2: 77, 3: 72, 4: 85, 5: 91 },   /* the words over the rules say what to do while none is lit */   /* 2: the words over the rule and its pace */   /* 4: the goal says why this cut is slower */
  /* sentences behind More with an order or a limit the player does not need: [the sentence, why it may stay there, the words the face must say (one, or a list)] */
  known: {
  2: [
    ['INSERT is in the CONTROL column.', 'where a button is; the step lights it', 'tap INSERT'],
    ['The inserts keep AVG COOLANT TEMPERATURE under about 593 °F.', 'what the inserts do, not a limit to act on', '577 °F or more, tap INSERT 3 times'],
    ['You may see three alarms as OUTPUT nears 75 MW: Pressurizer Level Above Program, Pressurizer Level High and Coolant Temperature Above Program.', 'the names of the alarms on the alarm line', ['high pressurizer level', 'high coolant temperature']],
    ['If you insert faster, PRIMARY PRESSURE falls toward 1775 psi, where low pressure trips the reactor.', 'why the pace matters; the face sets the pace', ['INSERT 3 times', 'Then wait a plant-minute']],
    ['Press Continue when the last check ticks: the boron keeps cooling the water.', 'Continue lights and the card says Press Continue', ''],
    ['If the load falls faster than 5 MW/min, the plant takes it for a lost load and makes the steam dump ready to open (Industry: C-7, the loss-of-load arming signal).', 'the reason for the RATE limit, which is a check and an action while RATE is above it', 'Type 5 in RATE']],
  3: [
    ['COOLDOWN RATE (in the RHR column) reads below zero for most of steps 3 to 5, down to about −95 °F/hr, because the inserts are cooling the water on purpose, from 580 °F toward about 550 °F.', 'what the player sees', 'tap INSERT 5 times'],
    ['The inserts keep AVG COOLANT TEMPERATURE under about 582 °F.', 'what the inserts do, not a limit to act on', '569 °F or more, tap INSERT 5 times'],
    ['If AVG COOLANT TEMPERATURE reads below 559 °F, leave the rods: the boron is still cooling the water, and the next load drop warms it.', 'the face inserts only at 569 °F or more', '569 °F or more, tap INSERT']],
  4: [
    ['The inserts keep AVG COOLANT TEMPERATURE under about 570 °F.', 'what the inserts do, not a limit to act on', '562 °F or more, tap INSERT 5 times'],
    ['If AVG COOLANT TEMPERATURE reads below 552 °F, leave the rods: the boron is still cooling the water, and the next load drop warms it.', 'the face inserts only at 562 °F or more', '562 °F or more, tap INSERT']],
  5: [
    ['15 MW, about 11 to 16 % power, is where the shutdown walkthrough trips the reactor.', 'the next walkthrough', '15 MW'],
    ['The inserts keep AVG COOLANT TEMPERATURE under about 562 °F.', 'what the inserts do, not a limit to act on', '555 °F or more, tap INSERT 4 times'],
    ['If COOLDOWN RATE reads below −30 °F/hr here, the last inserts left REACTOR POWER below what 15 MW of load needs.', 'the reason for the WITHDRAW action', 'below −30 °F/hr, tap WITHDRAW 5 times'],
    ['If the load is cut faster than 5 MW/min, the steam dump becomes ready to open (ARMED) and stays that way until AUTO resets it.', 'the reason for the AUTO action', 'When AUTO turns yellow, press it']]
  },
  /* goal lines that print "MW" as the turbine card does (run_style, the bare-MW rule) */
  exempt: ['Lower the load to 75 MW. The reactor follows the turbine.', 'Lower the load to 50 MW. Insert rods to cool the water.', 'Lower the load to 30 MW at 2 MW/min. At low load the reactor is slower to follow.', 'Lower the load to 15 MW. Steady the temperature.']
}; };
