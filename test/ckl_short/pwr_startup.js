/* What the startup walkthrough adds to run_ckl_short.js and run_style.js; keys are step numbers. Fields: Blueprint/SHORT_STEP_GUIDE.md. */
var DO = function (x, words) { var d = x.s.do.filter(function (q) { return q.t.indexOf(words) >= 0; })[0]; if (!d) throw new Error('no action "' + words + '"'); return d; };
module.exports = function () { return {
  /* seven separate actions: four presses on two cards, two numbers for the feed and the recovery when the level stops */
  /* 16: the goal says why the two trips are blocked */
  over: { 10: 81, 11: 79, 12: 105, 13: 89, 16: 97, 5: 72, 6: 75 },   /* 12: the long wait at 0.0 %, that it is normal, and the hotwell alarm a plant brought up from cold lights (#863); 16: IR and PR spelled out (OWNER, 2026-12-26: "we don't want to cut important info just to meet an arbitrary length") */   /* 10: and how soon to go on (review of 1.12.0-rc1); 10, 11: each rule says its gauge; 13: SG FEED named at every number typed there */
  name: { feed_asked_pct: ['Main feed box', function (v) { return Math.round(v * 10); }], power_pct: ['Reactor power', function (v) { return v === 5.05 ? 5 : v; }] },   /* 12: the gauge shows 5.0 up to 5.05 */
  known: {
  1: [
    ['The turbine is not running and makes no power, so the Turbine Trip / Low Steam Demand alarm is lit.', 'why the alarm on the alarm line is normal', 'Turbine Trip / Low Steam Demand']],
  5: [
    ],
  6: [
    ],
  15: [
    ],
  2: [
    ],
  7: [
    ],
  8: [
    ],
  9: [
    ],
  10: [
    ],
  11: [
    ],
  12: [
    ['Do not tap WITHDRAW because of the 0.0 %.', 'the face says to leave the rods alone, and that the 0.0 % is normal', 'the reading stays at 0.0 %. This is normal.'],
    ],
  13: [
    ],
  14: [
    ],
  16: [
    ]
  },
  breaks: [
    { name: 'step 12 without the long wait at 0.0 %', check: 'hidden', step: 12, run: function (x) { var d = DO(x, 'Leave the rods alone'); d.t = d.t.replace(/ For more than half.*/, ''); } },
    { name: 'step 1 without its alarm line', check: 'hidden', step: 1, run: function (x) { delete x.s.alarm; } },
    { name: 'step 1 temperature band moved on the face', check: 'numbers', step: 1, run: function (x) { DO(x, '544 to 549').t = 'Check Coolant temp reads 540 to 549 °F.'; } },
    { name: 'step 2 boron number', check: 'numbers', step: 2, run: function (x) { DO(x, 'Type 920').t = 'Type 719 in the box on the Boron card.'; } },
    { name: 'step 8 plot with no lower limit on the rate', check: 'hidden', step: 8, run: function (x) { DO(x, '0.00 to +0.03').t = 'Wait for Startup rate to read +0.03 or less, then press 1/M PLOT, then Plot point.'; } },
    { name: 'step 8 speed line gone', check: 'lost', step: 8, run: function (x) { delete x.s.speed_text; } },
    { name: 'step 10 without its predicted stop', check: 'lost', step: 10, run: function (x) { delete DO(x, 'no 1/M').t_1m; } },
    { name: 'step 10 with a phone line over its prediction', check: 'twoLines', step: 10, run: function (x) { DO(x, 'no 1/M').line = 'Hold WITHDRAW at SLOW.'; } },
    { name: 'step 11 without its predicted position', check: 'lost', step: 11, run: function (x) { delete DO(x, 'hold INSERT').t_1m; } },
    { name: 'step 13 insert taps', check: 'taps', step: 13, run: function (x) { x.s.more_if[0].say = x.s.more_if[0].say.replace('5 times', '15 times'); } },
    { name: 'step 17 Load', check: 'numbers', step: 17, run: function (x) { x.s.do.pop(); } }]
}; };
