/* What the startup walkthrough adds to run_ckl_short.js and run_style.js; keys are step numbers. Fields: Blueprint/SHORT_STEP_GUIDE.md. */
var DO = function (x, words) { var d = x.s.do.filter(function (q) { return q.t.indexOf(words) >= 0; })[0]; if (!d) throw new Error('no action "' + words + '"'); return d; };
module.exports = function () { return {
  /* seven separate actions: four presses on two cards, two numbers for the feed and the recovery when the level stops */
  /* 16: the goal says why the two trips are blocked */
  over: { 10: 80, 11: 78, 12: 71, 13: 89, 16: 80 },   /* 10: and how soon to go on (review of 1.12.0-rc1); 10, 11: each rule says its gauge; 13: SG FEED named at every number typed there */
  name: { feed_asked_pct: ['SG FEED box', function (v) { return Math.round(v * 10); }], power_pct: ['REACTOR POWER', function (v) { return v === 5.05 ? 5 : v; }] },   /* 12: the gauge shows 5.0 up to 5.05 */
  known: {
  1: [
    ['The turbine is not running and the TURBINE-GENERATOR card shows no OUTPUT, so the Turbine Trip / Low Steam Demand alarm is lit.', 'why the alarm on the alarm line is normal', 'Turbine Trip / Low Steam Demand']],
  2: [
    ['At 920 ppm the reactor goes critical near step 492 of 627, with plenty of rod still above the core to shut it down.', 'why 920', 'Type 920 in the BORON box']],
  5: [
    ['Keep the button held down.', 'the face says hold', 'hold CONTROL WITHDRAW until'],
    ['The CONTROL rods stop when you let go, unlike the SHUTDOWN rods.', 'how the button works', 'hold CONTROL WITHDRAW until']],
  6: [
    ['Close to critical each rod step has a bigger effect, so the line gets steeper and the predicted rod position usually moves lower.', 'an explanation; "Close" is not an order', '']],
  7: [
    ['At MED the rods move faster than the count can follow, so stop on the rod position.', 'why the face stops on the position', 'until CONTROL ROD POSITION reads 465']],
  8: [
    ['Any STARTUP RATE that stays above zero with the rods still means the chain reaction is growing.', 'an explanation', ''],
    ['Check that SLOW is lit first: at MED the reactor trips here.', 'the face says it', 'Press SLOW, because MED trips the reactor here'],
    ['Keep the clock at 5× while you hold the button.', 'the clock does it by itself; the time warp line says it', '5× while the rods move'],
    ['If SOURCE RANGE passes 2.0e4, the rods went too far: press MED, insert to 485, then plot once STARTUP RATE rises back to 0.00 or more.', 'the line drawn beside More above 2.0e4 says it; the face plots at 0.00 to +0.03 only', 'STARTUP RATE to read 0.00 to +0.03']],
  9: [
    ['When INTER RANGE reads 1.0e-10 A, both gauges can see the reactor, so the plant lets you block the SOURCE RANGE trip.', 'the reason for the first check', 'INTER RANGE reads 1.0e-10 A or more'],
    ['If you skip this, the reactor trips on SR HIGH FLUX about 2 plant-minutes after the rods start moving in the next step.', 'what happens without the block, which Continue waits for', 'BLOCK on the SR HIGH FLUX row']],
  10: [
    ['A crew calls the reactor critical when STARTUP RATE stays steady above zero with the rods still.', 'an explanation', ''],
    ['Below about 1 % power nothing slows the reaction by itself, so where you stop the rods decides how fast power rises.', 'an explanation', ''],
    ['Crews keep the rate under 1.0, usually near 0.5.', 'the face gives the target and the limit', ['reads +0.5', 'above +1.0, tap INSERT']],
    ['Expect to hold WITHDRAW for about 10 to 15 seconds at 10×.', 'how long it takes', 'until STARTUP RATE reads +0.5']],
  11: [
    ['Insert the rods back to the critical position, and power stays level.', 'the aim', 'hold INSERT'],
    ['If INTER RANGE settles lower, tap WITHDRAW until it rises past 1.0e-8 A.', 'the face says it', 'If it settles lower, tap WITHDRAW.'],
    ['Read STARTUP RATE two plant-minutes after the rods stop.', 'the face says it', 'When the rods have been still 2 plant-minutes, read STARTUP RATE'],
    ['Expect INTER RANGE to settle near 1.0e-8 to 2.0e-8 A, or higher if you start inserting late or stop early.', 'what the player sees', '']],
  12: [
    ['Expect about 7 taps, over 8 to 10 plant-minutes.', 'how long it takes', ''],
    ['Do not tap while you wait.', 'the face sets the pace', 'once a plant-minute'],
    ['Press Continue within 5 plant-minutes.', 'the face says it', 'Go on within 5 plant-minutes'],
    ['Power is still rising, and auxiliary feed cannot hold STEAM GENERATOR LEVEL for long.', 'the reason for the 5 plant-minutes', 'within 5 plant-minutes']],
  13: [
    ['Switched on far below that, it pumps in cold water so fast that power jumps from 1 % to about 4 %.', 'why the level comes up by hand first', 'Wait for STEAM GENERATOR LEVEL to read 60 %'],
    ['If REACTOR POWER reads above 5 %, type 100.', 'the line drawn beside More above 5 % says it', ''],
    ['Then tap INSERT 5 times in one go, wait a plant-minute, and repeat until it reads under 5 %.', 'the same line', ''],
    ['If STEAM GENERATOR LEVEL stops rising for 3 plant-minutes, type 100.', 'the face says it', 'If the level stops rising for 3 plant-minutes, type 100 in SG FEED']],
  14: [
    ['Expect about 4 withdrawals over 3 to 5 plant-minutes.', 'how long it takes', '']],
  16: [
    ['If they stay active, these trips shut the reactor down at 25 % and 35 % on the way up.', 'why they are blocked', 'BLOCK on the PR HIGH (LOW SETPT) row'],
    ['Above 8 % power the 115 % trip protects against power rising out of control, so neither is needed.', 'an explanation', '']]
  },
  breaks: [
    { name: 'step 1 without its alarm line', check: 'hidden', step: 1, run: function (x) { delete x.s.alarm; } },
    { name: 'step 1 temperature band moved on the face', check: 'numbers', step: 1, run: function (x) { DO(x, '544 to 549').t = 'Check AVG COOLANT TEMPERATURE reads 540 to 549 °F.'; } },
    { name: 'step 2 boron number', check: 'numbers', step: 2, run: function (x) { DO(x, 'Type 920').t = 'Type 719 in the box on the BORON card.'; } },
    { name: 'step 8 plot with no lower limit on the rate', check: 'hidden', step: 8, run: function (x) { DO(x, '0.00 to +0.03').t = 'Wait for STARTUP RATE to read +0.03 or less, then press 1/M PLOT, then Plot point.'; } },
    { name: 'step 8 speed line gone', check: 'lost', step: 8, run: function (x) { delete x.s.speed_text; } },
    { name: 'step 10 without its predicted stop', check: 'lost', step: 10, run: function (x) { delete DO(x, 'No 1/M').t_1m; } },
    { name: 'step 11 without its predicted position', check: 'lost', step: 11, run: function (x) { delete DO(x, 'hold INSERT').t_1m; } },
    { name: 'step 13 insert taps', check: 'taps', step: 13, run: function (x) { x.s.more_if[0].say = x.s.more_if[0].say.replace('5 times', '15 times'); } },
    { name: 'step 17 LOAD', check: 'numbers', step: 17, run: function (x) { x.s.do.pop(); } }]
}; };
