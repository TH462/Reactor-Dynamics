/* What the shutdown walkthrough adds to run_ckl_short.js; keys are step numbers. Fields: Blueprint/SHORT_STEP_GUIDE.md. */
module.exports = function (h) { return {
  /* graded just under the number the tile rounds to: 4.95 % is "5 %", 4.5 MW is "5" */
  over: { 3: 80 },   /* where the status word is, and what it reads after the press (OWNER, 2026-12-26: "we don't want to cut important info just to meet an arbitrary length") */
  /* sentences behind More with an order or a limit the player does not need: [the sentence, why it may stay there, the words the face must say (one, or a list)] */
  known: {
  1: [
    ['Expect two alarms at the scram: Reactor Trip and Turbine Trip / Low Steam Demand.', 'the alarms on the alarm line', ['Reactor Trip', 'Turbine Trip / Low Steam Demand']],
    ['This reactor trip also trips the turbine, so Output falls to 0, and the steam dump takes the steam the turbine was using.', 'what happens by itself', 'Output below 5 MW'],
    ['The trip stops main feed and auxiliary feed starts by itself, so Auxiliary feed reads RUNNING, or HOLDING while the level is still high.', 'nothing to press: the face asks for nothing on Main feed', '']],
  2: [
    ['The trip stopped the generator, but Load still reads the 10 to 15 it had before the trip.', 'why there is a load to clear', 'Type 0 in Load']],
  3: [
    ['With the turbine tripped, AUTO makes the steam dump hold steam pressure, and the dump carries that heat to the condenser.', 'what AUTO does', 'Press AUTO under Steam dump'],
    ['You may see an alarm about a minute after the trip: Cooldown Rate High (>100 °F/hr).', 'behind More only: no measured route lights it (8 seeds each on typical, dump_auto_late and chain down, 2026-12-24)', '']]
  },
  name: { power_pct: ['Reactor power', Math.ceil], mwe_output: ['Output', Math.ceil] },
  breaks: [{ name: 'the 5 % row read as 6', check: 'numbers', step: 1, run: function (x) { x.s.accs[3].tick = 'Reactor power below 6 %'; } },
    { name: 'the steam dump press taken off the face', check: 'hidden', step: 3, run: function (x) { x.s.do.shift(); } }]
}; };
