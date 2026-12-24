/* What the raise power walkthrough adds to run_ckl_short.js and run_style.js; keys are step numbers. Fields: Blueprint/SHORT_STEP_GUIDE.md. */
module.exports = function (h) {
  var PAUSE = 'Continue is lit by then, and a player who stops says so to the clock; the pause is behind More', ROD_STOP = 'why the withdrawing is done early; the plant stops the rods by itself';
  var act = function (x, w) { var d = x.s.do.filter(function (q) { return q.t.indexOf(w) >= 0; })[0]; if (!d) throw new Error('no action "' + w + '"'); return d; };
  return {
  /* the words over the rules say what to do while none is lit (2026-12-24). Steps over the word limit. All but 9 carry the two ΔREF rules with their pace, which the replay reads and the player needs in every stage */
  over: { 4: 87,   /* the ΔREF goal, the temperature first, then the load, then hands off, then both rod buttons and how to tap */
    5: 84, 6: 81,  /* the reason in the goal line, both rod buttons and how to tap; three alarms that are normal */
    7: 100,       /* + the boron wait and a fourth alarm */
    8: 82, 9: 93, 10: 72 },/* 9: two load increases with the warming between them */
  known: {
  1: [['If these two are active, the reactor trips at 25 %, or at 35 %.', 'why the check is there', 'rows read BLOCKED']],
  2: [['LATCH does not work while the cause of the trip remains.', 'the card names the cause, and the Instructor says it when a press is refused', 'Press LATCH']],
  4: [['If it is below −1.5 before you raise the load, wait: the falling boron warms the water in about 5 plant-minutes.', 'the action says to wait, and to tap INSERT only', ['Wait for it to rise', 'ΔREF is above +1.5. Tap INSERT']],
      ['If you stop here, press ⏸ (Pause), or keep tapping INSERT whenever ΔREF reads above +5.0 °F.', PAUSE, 'above +5.0, tap INSERT']],
  5: [['One move from 10 to 30 MWe with the rods left alone would take the level under 17 %, where letdown shuts off.', 'why the load goes up in two steps', 'Type 30 in LOAD'],
      ['If you stop here, press ⏸ (Pause), or keep tapping INSERT whenever ΔREF reads above +5.0 °F.', PAUSE, 'above +5.0 with OUTPUT steady, tap INSERT'],
      ['In every stage, keep AVG COOLANT TEMPERATURE under 590 °F, because high temperature trips the reactor.', 'ΔREF at +5.0 °F or less keeps it at 585 °F or below in every stage', 'above +5.0 with OUTPUT steady, tap INSERT']],
  6: [['If you step away, press ⏸ (Pause) first.', 'advice for a player who leaves; nothing in the step waits on it', ''],
      ['If you leave the clock running, tap INSERT whenever ΔREF reads above +5.0 °F.', 'the face has the INSERT rule', 'above +5.0 with OUTPUT steady, tap INSERT']],
  7: [['Lower boron now means the rods do not run out of travel later.', 'why the step waits', 'Wait for BORON CHEM'],
      ['You may see four alarms here: Pressurizer Pressure Low as the turbine draws more steam and cools the water, Coolant Temperature Below Program when ΔREF falls to −20 °F, then Heatup Rate High and Pressurizer Level Below Program as the water warms back up.', 'the names of the alarms on the alarm line', ['low pressurizer pressure', 'high heatup rate', 'coolant temperature below program', 'pressurizer level below program']],
      ['If you stop here, press ⏸ (Pause).', PAUSE, ''],
      ['If you leave the clock running, tap INSERT whenever ΔREF reads above +5.0 °F.', 'the face has the INSERT rule', 'above +5.0 with OUTPUT steady, tap INSERT']],
  8: [['The rods stop withdrawing at 103 % REACTOR POWER, so do most of the withdrawing here, below that.', ROD_STOP, 'tap WITHDRAW'],
      ['Above 103 % power the plant stops the rods from withdrawing.', ROD_STOP, 'tap WITHDRAW'],
      ['At 115 % it trips the reactor.', 'the rods stop 12 % before it', 'tap WITHDRAW']],
  9: [['At full load the rods stop withdrawing at 103 % power, so you withdraw them at 95 MWe instead.', ROD_STOP, 'Type 95 in LOAD'],
      ['Keep AVG COOLANT TEMPERATURE under 590 °F.', 'the face has the INSERT action above 588 °F', 'The water is above 588 °F'],
      ['If the rods reach 619, lower the boron instead of tapping WITHDRAW, and wait at 10×.', 'the action appears when the rods read 619', ['Lower the BORON number by 20 ppm, once.', 'Then wait up to 40 plant-minutes']],
      ['Lower the target another 20 ppm only if ΔREF is still short after the wait.', 'the action says once, and how long to wait', ['20 ppm, once', 'Then wait up to 40 plant-minutes']]],
  10: [['The rods stop withdrawing at 103 % REACTOR POWER.', 'why there is a one-tap limit', 'REACTOR POWER above 100.5 %, tap WITHDRAW once only'],
       ['If a tap does nothing, wait a plant-minute and tap again.', 'the pace on the face is a set of taps a plant-minute', 'at most 8']]
  },
  /* goal lines that print "MW" as the turbine card does (run_style, the bare-MW rule) */
  exempt: ['Raise the load to 15 MW. ΔREF shows how far the water is above (+) or below (−) target.', 'Raise the load to 30 MW. ΔREF falls to −11 to −22 °F and is back within 9 plant-minutes.',
    'Raise the load to 50 MW. ΔREF falls again, to between −11 and −26 °F, then comes back.', 'Lower the boron first, then raise the load to 75 MW. ΔREF falls less this time.',
    'Raise the load to 90 MW. ΔREF falls to about −20 °F, then comes back.', 'Raise the load to 100 MW. First warm the water to ΔREF +7.0 °F: the last 5 MW cools it.'],
  breaks: [
    { name: 'ΔREF band on the tick is not the graded one', check: 'numbers', step: 5, run: function (x) { x.s.accs[2].v += 1; } },
    { name: 'the top of the temperature band moved', check: 'numbers', step: 7, run: function (x) { x.s.accs[5].tol += 1; } },
    { name: 'the LETDOWN rule left behind More', check: 'taps', step: 4, run: function (x) { x.s.do = x.s.do.filter(function (d) { return !/LETDOWN/.test(d.t); }); x.s.accs[5].note += ' If LETDOWN reads ISOLATED, press OPEN as soon as PRESSURIZER LEVEL is above 20 %.'; } },
    { name: 'the set of 8 left behind More', check: 'taps', step: 8, run: function (x) { var d = act(x, 'at most 8'); x.s.do.splice(x.s.do.indexOf(d), 1); x.s.do.forEach(function (q) { delete q.line; }); x.s.accs[2].note += ' One set is up to 8 in one go.'; } },
    { name: 'the boron dose left behind More', check: 'taps', step: 9, run: function (x) { var d = act(x, 'The rods are at 619'), t = d.t; x.s.do.splice(x.s.do.indexOf(d), 1); x.s.accs[2].note += ' ' + t; } },
    { name: 'the way back from a cold landing left behind More', check: 'taps', step: 10, run: function (x) { var d = act(x, 'Type 95 in LOAD'), t = d.t; x.s.do.splice(x.s.do.indexOf(d), 1); x.s.accs[2].note += ' ' + t; } },
    { name: 'the rod limit has no action', check: 'kept', step: 9, run: function (x) { x.s.do.pop(); act(x, 'Wait for OUTPUT').rows.push(6); } }]
}; };
