/* What the raise power walkthrough adds to run_ckl_short.js and run_style.js; keys are step numbers. Fields: Blueprint/SHORT_STEP_GUIDE.md. Five steps since 2026-12-24. */
module.exports = function (h) {
  var act = function (x, w) { var d = x.s.do.filter(function (q) { return q.t.indexOf(w) >= 0; })[0]; if (!d) throw new Error('no action "' + w + '"'); return d; };
  return {
  over: { 3: 92, 4: 80 },   /* the load once, then both rod buttons and when to let go */
  known: {
  1: [['On the way up the reactor trips at 25 % or 35 % if a startup trip is still on, so check first.', 'why the check is there; the goal under the title', 'rows read BLOCKED'],
      ['IR HIGH FLUX trips it at 25 % power, and PR HIGH (LOW SETPT) at 35 %.', 'why the check is there', 'rows read BLOCKED'],
      ['LATCH does not work while the cause of the turbine trip remains.', 'the card names the cause, and the Instructor says it when a press is refused', 'Press LATCH']],
  3: [['Hold INSERT until ΔREF is back in its range, then type the Load again.', 'the face says both when they are needed: the rule above +7.0, and the Load action, which stays marked until the board reads the number', ['above +7.0, hold INSERT', 'in Load and press Enter']]],
  4: [['Hold INSERT until ΔREF is back in its range, then type the Load again.', 'the face says both when they are needed: the rule above +7.0, and the Load action, which stays marked until the board reads the number', ['above +7.0, hold INSERT', 'in Load and press Enter']],
      ['The rods stop withdrawing at 103 % Reactor power.', 'the plant stops the rods by itself', 'hold WITHDRAW'],
      ['Keep holding WITHDRAW: they move again when Reactor power falls below 103 %.', 'it explains the hold on the face', 'hold WITHDRAW until it reads above +2.0']],
  5: [['The rods stop withdrawing at 103 % Reactor power.', 'the plant stops the rods by itself', 'hold WITHDRAW'],
      ['Keep holding WITHDRAW: they move again when Reactor power falls below 103 %.', 'it explains the hold on the face', 'hold WITHDRAW until it reads above −3.0']]
  },
  /* goal lines that print "MW" as the turbine card does (run_style, the bare-MW rule) */
  exempt: ['Raise the load to 90 MW and lower the boron again.', 'Raise the last 10 MW at half speed.', 'Let the plant settle at 100 MW.'],
  breaks: [
    { name: 'ΔREF band on the tick is not the graded one', check: 'numbers', step: 5, run: function (x) { x.s.accs[2].tol += 1; } },
    { name: 'the Letdown rule left behind More', check: 'taps', step: 3, run: function (x) { x.s.do = x.s.do.filter(function (d) { return !/Letdown/.test(d.t); }); x.s.accs[3].note += ' If Letdown reads ISOLATED, press OPEN as soon as Pressurizer level is above 20 %.'; } },
    { name: 'the rule that says when to let go left behind More', check: 'hidden', step: 4, run: function (x) { ['hold WITHDRAW', 'hold INSERT'].forEach(function (w) { var d = act(x, w), t = d.t; x.s.do.splice(x.s.do.indexOf(d), 1); x.s.accs[3].note += ' ' + t; }); } },
    { name: 'the boron dose left behind More', check: 'taps', step: 5, run: function (x) { var d = act(x, 'The rods are at 619'), t = d.t; x.s.do.splice(x.s.do.indexOf(d), 1); x.s.accs[2].note += ' ' + t; } },
    { name: 'the Load rate limit has no action', check: 'kept', step: 3, run: function (x) { x.s.do.splice(x.s.do.indexOf(act(x, 'Load rate on the Turbine tab does not read 2')), 1); } }]
}; };
