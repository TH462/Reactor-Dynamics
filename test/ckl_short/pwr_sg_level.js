/* What the steam generator level walkthrough adds to run_ckl_short.js and run_style.js; keys are step numbers. Fields: Blueprint/SHORT_STEP_GUIDE.md. */
module.exports = function (h) { return {
  name: { fw_flow_normalized: ['Feed flow', function (v) { return Math.round(v * 1000); }], feed_asked_pct: ['Main feed', function (v) { return Math.round(v * 10); }], sg_level_pct: ['Steam gen. level', Math.floor] },
  /* an alarm whose name stands in the text, because the text says what to do when it lights (run_ckl_short 9) */
  typed: { 3: ['sg_level_high'] },
  known: {
  2: [['A low level trips the reactor (an automatic shutdown) at 17 %, because the steam generator is what carries the core heat away.', 'the step ends at 60 %, far above it', 'read 60 % or lower']],
  3: [['Match the flows first, then check whether the level is where you want it.', 'the lesson; the action matches the flows', 'Type 500 in Feed by hand'],
    ['Type 450 until the level is back near 65 %, then 500.', 'the leg finishes without it: 500 typed at the alarm, then straight on (route feed_high_75)', 'Type 500 in Feed by hand']],
  4: [['Left alone, the reactor trips about 6 plant-minutes after the load change.', 'the reason to go on at once', 'go on at once']],
  5: [['Feed flow jumps above 600 gpm at first, then falls back as the level recovers.', 'what the player sees', 'Press AUTO under Main feed']]
  },
  breaks: [
    { name: 'another feed to type', check: 'numbers', step: 2, run: function (x) { x.s.do[0].t = x.s.do[0].t.replace('450', '400'); } },
    { name: 'another feed to type, read off its row', check: 'numbers', step: 1, run: function (x) { x.s.do[1].t = x.s.do[1].t.replace('Type 500', 'Type 550'); } },
    { name: 'a tick at another level', check: 'numbers', step: 4, run: function (x) { x.s.accs[2].tick = x.s.accs[2].tick.replace('60', '65'); } },
    { name: 'the hurry taken off the face', check: 'hidden', step: 4, run: function (x) { x.s.do[3].t = 'Wait for Steam gen. level to read 60 % or lower.'; } }]
}; };
