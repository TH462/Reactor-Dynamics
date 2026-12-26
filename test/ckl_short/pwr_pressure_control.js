/* What the pressure control walkthrough adds to run_ckl_short.js; keys are step numbers. Fields: Blueprint/SHORT_STEP_GUIDE.md. */
module.exports = function (h) { var psi = function (v) { return v * 145.0377; }; return {
  name: { pressure_mpa: ['Primary pressure', function (v) { return Math.floor(psi(v)); }], pressure_setpoint: ['Pressure setting', function (v) { return Math.round(psi(v)); }],
    subcooling_c: ['Subcooling', function (v) { return Math.floor(v * 9 / 5); }] },
  known: {
  1: [],
  2: [['Press OFF at once.', 'for a player already past 2200 psi; the action holds below it too, and the leg finishes (route spray_late_120)', '2200 psi or lower, press OFF under Spray']],
  3: [],
  5: [
    ],
  6: []
  },
  breaks: [
    { name: 'a wait four phone lines long', check: 'twoLines', step: 5, run: function (x) { x.s.do[1].t = 'Wait for the spray valve to open by itself, and then for Primary pressure to read 2215 psi or lower, which takes a few plant-minutes while the heaters go on heating the water.'; } },
    { name: 'another number to type', check: 'numbers', step: 5, run: function (x) { x.s.do[0].t = x.s.do[0].t.replace('2180', '2200'); } },
    { name: 'a tick at another pressure', check: 'numbers', step: 2, run: function (x) { x.s.accs[1].tick = x.s.accs[1].tick.replace('2205', '2200'); } },
    { name: 'a moved margin row', check: 'numbers', step: 2, run: function (x) { x.s.accs[3].v += 1; } },
    { name: 'OFF only at exactly 2200 psi', check: 'hidden', step: 2, run: function (x) { var d = x.s.do.filter(function (q) { return /^When Primary/.test(q.t); })[0]; d.t = d.t.replace(' or lower', ''); d.line = ''; } }]
}; };
