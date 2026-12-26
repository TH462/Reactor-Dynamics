/* What the heat-up walkthrough adds to run_ckl_short.js and run_style.js; keys are step numbers. Fields: Blueprint/SHORT_STEP_GUIDE.md. */
module.exports = function (h) {
  var psi = function (v) { return v * 145.0377; }, act = function (s, w) { return s.do.filter(function (d) { return d.t.indexOf(w) >= 0; })[0]; };
  return {
  /* 8: five separate actions in a fixed order, and the four alarms of 350 °F; 14: seven separate checks of eleven readings */
  over: { 8: 84, 14: 86 },
  no_rods: [1, 14],
  name: { mwe_output: ['Output', Math.floor], pressure_mpa: ['Primary pressure', function (v) { return Math.ceil(psi(v)); }], rhr_hx_fraction: ['Cooler flow', function (v) { return Math.floor(v * 100); }], steam_dump_setpoint: ['Dump setting', function (v) { return Math.round(psi(v)); }], pressure_setpoint: ['Pressure setting', function (v) { return Math.round(psi(v)); }] },
  /* rows that must rise to a number: the words the tick must hold for the number graded */
  floor: {
    pump_flow_pct: function (v) { return 'Coolant flow above ' + v + ' %'; },
    shutdown_bank_steps: function (v) { return v ? 'Shutdown rods ' + v + ' or more' : 'counting up'; },
    tavg_c: function (v) { return 'Coolant temp ' + Math.ceil(v * 9 / 5 + 32 - 0.1) + ' °F or more'; },
    pressure_mpa: function (v) { return 'Primary pressure ' + (psi(v) > 1000 ? 'above ' + Math.floor(psi(v) / 10) * 10 : Math.round(psi(v))) + ' psi'; },
    subcooling_c: function (v) { return 'Subcooling above ' + Math.round(v * 9 / 5) + ' °F'; },
    accumulator_volume_pct: function (v) { return Math.round(v + 0.01) + ' %'; }
  },
  /* sentences behind More with an order or a limit the player does not need: [the sentence, why it may stay there, the words the face must say] */
  known: {
  1: [
    ['In Cold Shutdown (Mode 5) the water is far below boiling and pressure is low.', 'what the plant is like', ''],
    ['If Primary pressure reads under about 25 psi, you may see an alarm: Low Subcooling Margin.', 'only after a cooldown to nearly no pressure; no measured route lights it (2026-12-24)', '']],
  2: [
    ['It stays fully out while the plant runs, so a trip (SCRAM, a fast shutdown) can drop it in and stop the reactor.', 'what the bank is for', 'Withdraw the shutdown bank all the way out'],
    ['If SCRAM reads SCRAMMED / PRESS TO RESET, press it once first.', 'an action that shows while SCRAM needs it', 'SCRAM reads SCRAMMED. Press it once']],
  4: [
    ['AUTO holds the level near 33 % and lets water in only when the level reads below 38 %.', 'what AUTO does by itself', 'Press AUTO']],
  6: [
    ['Above 600 psi, letdown is the only way for water to leave the reactor coolant loop.', 'the reason for the step', 'Press OPEN under Letdown']],
  8: [
    ['While you wait, Primary pressure stays under 425 psi.', 'what the player sees while the heaters are off', 'Leave the heaters off until Coolant temp reads 330 °F'],
    ['Below 322 °F the relief valve (PORV) opens by itself at 425 psi to protect the vessel, so the heaters stay off until 330 °F.', 'why the heaters wait', 'Leave the heaters off until Coolant temp reads 330 °F'],
    ['Expect four alarms at 350 °F: Low Coolant Temperature, Pressurizer Pressure Low, Pressurizer Pressure Very Low, and Turbine Trip / Low Steam Demand.', 'the alarms on the alarm line', ['Low Coolant Temperature', 'Pressurizer Pressure Very Low', 'Turbine Trip / Low Steam Demand']]],
  9: [
    ['Above 1615 psi you can still open it, but you cannot close it again.', 'the goal gives the range', 'between 665 and 1615 psi']],
  10: [
    ['Steam pressure, the steam generator\'s pressure, rises toward 1020 psi, and in step 12 you set the steam dump to hold it there.', 'a later step', ''],
    ['You may see an alarm near 400 °F: Pressurizer Level Above Program.', 'the alarm on the alarm line', 'Pressurizer Level Above Program'],
    ['Expect four alarms, lit since Coolant temp passed 350 °F and the plant entered Mode 3, Hot Standby: Low Coolant Temperature (it clears near 533 °F), Pressurizer Pressure Very Low, Pressurizer Pressure Low, and Turbine Trip / Low Steam Demand.', 'the alarms on the alarm line', ['Low Coolant Temperature', 'Pressurizer Pressure Very Low', 'Turbine Trip / Low Steam Demand']],
    ['Pressurizer Pressure Very Low stays lit while Primary pressure is under 1800 psi, even while pressure rises.', 'when that alarm clears', 'Pressurizer Pressure Very Low']],
  13: [
    ['Above 1972 psi, safety injection turns back on by itself, and it starts if Steam pressure falls to 328 psi.', 'why this waited until now', 'AUTO is lit under Safety injection'],
    ['Steam pressure now reads near 1020 psi, far above that, so it is safe to raise pressure.', 'why this waited until now', ''],
    ['Just above 1972 psi, TRIP BLOCKS on the Reactor tab turns amber and flashes until you press it to open the list.', 'the face says to leave it', 'If TRIP BLOCKS on the Reactor tab flashes, leave it alone']],
  14: [
    ['If Source range rises or Reactor power is above 0 %, stop and find what moved: the control rods or the boron.', 'the face checks all four readings, and the check that fails stays open', ['Source range is steady', 'Control rods read 0', 'Boron target reads HOLD', 'Reactor power reads 0.0 %']],
    ['The signs of a shut-down reactor are a steady Source range count, Startup rate at zero, the control bank in, and boron on HOLD.', 'the same four checks', 'Startup rate reads −0.02 to +0.02'],
    ['Reactor power above 0 % would mean the reactor did some of the heating.', 'what a failed check means', 'Reactor power reads 0.0 %']]
  },
  breaks: [
    { name: 'the 330 °F wait graded elsewhere', check: 'numbers', step: 8, run: function (x) { x.s.accs[2].v += 5; } },
    { name: '665 psi typed wrong in the tick', check: 'numbers', step: 8, run: function (x) { x.s.accs[4].tick = x.s.accs[4].tick.replace('665', '655'); } },
    { name: '542 °F typed wrong in the tick', check: 'numbers', step: 10, run: function (x) { x.s.accs[1].tick = x.s.accs[1].tick.replace('542', '552'); } },
    { name: '2200 psi graded elsewhere', check: 'numbers', step: 13, run: function (x) { x.s.accs[3].v -= 0.5; } },
    { name: '725 psi graded elsewhere', check: 'numbers', step: 1, run: function (x) { x.s.accs[1].v = 5.5; } },
    { name: 'another setpoint to type', check: 'numbers', step: 13, run: function (x) { act(x.s, 'Pressure setting').t = act(x.s, 'Pressure setting').t.replace('2235', '2225'); } },
    { name: '544 °F typed wrong in the tick', check: 'numbers', step: 14, run: function (x) { x.s.accs[0].tick = x.s.accs[0].tick.replace('544', '534'); } },
    { name: 'the 330 °F wait taken off the face', check: 'hidden', step: 8, run: function (x) { act(x.s, 'Leave the heaters off').t = 'Wait for the pumps.'; } },
    { name: 'the TRIP BLOCKS words taken off the face', check: 'hidden', step: 13, run: function (x) { x.s.do = x.s.do.filter(function (d) { return d !== act(x.s, 'TRIP BLOCKS'); }); } },
    { name: 'the alarm line of step 8 without turbine trip', check: 'hidden', step: 8, run: function (x) { x.s.alarm = x.s.alarm.replace(' and Turbine Trip / Low Steam Demand', ''); } },
    { name: 'an `until` the layer cannot read', check: 'readable', step: 2, run: function (x) { act(x.s, 'SCRAMMED').until.p = 'scram_latched'; } }]
  }; };
