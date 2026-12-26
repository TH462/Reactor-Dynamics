/* What the shutdown walkthrough adds to run_ckl_short.js; keys are step numbers. Fields: Blueprint/SHORT_STEP_GUIDE.md. */
module.exports = function (h) { return {
  /* graded just under the number the tile rounds to: 4.95 % is "5 %", 4.5 MW is "5" */
  /* sentences behind More with an order or a limit the player does not need: [the sentence, why it may stay there, the words the face must say (one, or a list)] */
  known: {
  1: [
    ['Expect two alarms at the scram: Reactor Trip and Turbine Trip / Low Steam Demand.', 'the alarms on the alarm line', ['Reactor Trip', 'Turbine Trip / Low Steam Demand']],
    ['The reactor trip also trips the turbine, so Output and Load both go to 0 MWe, and the steam dump takes the steam the turbine was using.', 'what happens by itself', 'Output below 5 MW'],
    ['Leave RESTORE under Main feed alone.', 'nothing to press: the face asks for nothing on Main feed', '']],
  2: [
    ['With the turbine tripped, AUTO makes the steam dump hold steam pressure, and the dump carries that heat to the condenser.', 'what AUTO does', 'Press AUTO under Steam dump'],
    ['You may see an alarm about a minute after the trip: Cooldown Rate High (>100 °F/hr).', 'behind More only: no measured route lights it (8 seeds each on typical, dump_auto_late and chain down, 2026-12-24)', '']]
  },
  name: { power_pct: ['Reactor power', Math.ceil], mwe_output: ['Output', Math.ceil] },
  breaks: [{ name: 'the 5 % row read as 6', check: 'numbers', step: 1, run: function (x) { x.s.accs[3].tick = 'Reactor power below 6 %'; } },
    { name: 'the steam dump press taken off the face', check: 'hidden', step: 2, run: function (x) { x.s.do.shift(); } }]
}; };
