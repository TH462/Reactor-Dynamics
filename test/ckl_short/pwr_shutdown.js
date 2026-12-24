/* What the shutdown walkthrough adds to run_ckl_short.js; keys are step numbers. Fields: Blueprint/SHORT_STEP_GUIDE.md. */
module.exports = function (h) { return {
  /* five words over: four actions and the alarm line */
  over: { 3: 74 },
  /* graded just under the number the tile rounds to: 4.95 % is "5 %", 4.5 MW is "5" */
  /* sentences behind More with an order or a limit the player does not need: [the sentence, why it may stay there, the words the face must say (one, or a list)] */
  known: {
  1: [
    ['The reactor trip also trips the turbine, so OUTPUT falls to 0 MWe without touching LOAD, and the steam dump takes the steam the turbine was using.', 'what happens by itself', 'OUTPUT below 5 MW'],
    ['The trip stops main feed and auxiliary feed starts by itself, so AUX FEED WATER reads RUNNING (or HOLDING while the level is still high).', 'what happens by itself', ''],
    ['Leave it alone, because auxiliary feed now supplies the steam generator.', 'nothing to press: the face asks for nothing on SG FEED', '']],
  2: [
    ['The trip stopped the generator, but LOAD still holds the 10 to 15 MWe it had.', 'why there is a load to clear', 'Type 0 in LOAD']],
  3: [
    ['With the turbine tripped, AUTO makes the steam dump hold steam pressure, and the dump carries that heat to the condenser.', 'what AUTO does', 'Press AUTO on the STEAM DUMP card'],
    ['You may see an alarm about a minute after the trip: Cooldown Rate High (>100 °F/hr).', 'the alarm on the alarm line', 'high cooldown rate']]
  },
  name: { power_pct: ['REACTOR POWER', Math.ceil], mwe_output: ['OUTPUT', Math.ceil] },
  breaks: [{ name: 'the 5 % row read as 6', check: 'numbers', step: 1, run: function (x) { x.s.accs[3].tick = 'REACTOR POWER below 6 %'; } },
    { name: 'the alarm line without the cooldown rate', check: 'hidden', step: 3, run: function (x) { delete x.s.alarm; } }]
}; };
