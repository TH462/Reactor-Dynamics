/* What the cooldown walkthrough adds to run_ckl_short.js; keys are step numbers. Fields: Blueprint/SHORT_STEP_GUIDE.md. */
module.exports = function (h) {
  var psi = function (v) { return Math.ceil(v * 145.0377 - 0.05); };
  return {
  /* six actions with seven numbers and limits: the pressure to wait for, the pressure to stop at, and the cooldown rate band */
  over: { 4: 76, 11: 113 },
  /* the rods are in: nothing on these steps is cooled with INSERT */
  no_rods: [4, 11, 13],
  /* sentences behind More with an order or a limit the player does not need: [the sentence, why it may stay there, the words the face must say (one, or a list)] */
  known: {
  2: [
    ],
  3: [
    ],
  4: [
    ],
  5: [
    ],
  6: [
    ['At 50 % spray, pressure falls about 3 psi a second, so this takes under a minute.', 'how long it takes', ''],
    ['The clock drops to 1× just below 1615 psi and stays there until step 7.', 'the clock does this by itself', '']],
  7: [
    ],
  8: [
    ],
  9: [
    ],
  11: [
    
    ],
  12: [
    ],
  13: [
    ],
  14: [
    ]
  },
  name: { pressure_mpa: ['Primary pressure', psi], pressure_setpoint: ['Pressure setting', psi], steam_dump_setpoint: ['Dump setting', psi],
    rhr_hx_fraction: ['Cooler flow', function (v) { return Math.round(v * 100); }], tavg_c: ['Coolant temp', function (c) { return Math.ceil(c * 9 / 5 + 32 - 1e-9); }] },
  breaks: [{ name: 'the wrong setpoint in step 5', check: 'numbers', step: 5, run: function (x) { x.s.do[0].t = x.s.do[0].t.replace('1700', '1750'); } },
    { name: 'the wrong Cooler flow in step 9', check: 'numbers', step: 9, run: function (x) { x.s.do[0].t = x.s.do[0].t.replace('Type 7 ', 'Type 9 '); } },
    { name: 'the 330 psi row moved', check: 'numbers', step: 11, run: function (x) { x.s.accs[1].v = 2.96; } },
    { name: 'the 199 °F row moved by a degree', check: 'numbers', step: 11, run: function (x) { x.s.accs[3].v += 0.6; } },
    { name: 'the steering without its lower-it half', check: 'hidden', step: 11, run: function (x) { x.s.do = x.s.do.filter(function (d) { return !/below −90/.test(d.t); }); } }]
  };
};
