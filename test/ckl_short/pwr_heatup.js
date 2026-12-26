/* What the heat-up walkthrough adds to run_ckl_short.js and run_style.js; keys are step numbers. Fields: Blueprint/SHORT_STEP_GUIDE.md. */
module.exports = function (h) {
  var psi = function (v) { return v * 145.0377; }, act = function (s, w) { return s.do.filter(function (d) { return d.t.indexOf(w) >= 0; })[0]; };
  return {
  /* 8: five separate actions in a fixed order, and the four alarms of 350 °F; 14: seven separate checks of eleven readings */
  over: { 8: 84, 14: 75 },
  no_rods: [1, 14],
  name: { mwe_output: ['OUTPUT', Math.floor], pressure_mpa: ['PRIMARY PRESSURE', function (v) { return Math.ceil(psi(v)); }], rhr_hx_fraction: ['HX SPLIT', function (v) { return Math.floor(v * 100); }], steam_dump_setpoint: ['DUMP SETPOINT', function (v) { return Math.round(psi(v)); }], pressure_setpoint: ['SET PZR PRESSURE', function (v) { return Math.round(psi(v)); }] },
  /* rows that must rise to a number: the words the tick must hold for the number graded */
  floor: {
    pump_flow_pct: function (v) { return 'RCP FLOW above ' + v + ' %'; },
    shutdown_bank_steps: function (v) { return v ? 'SHUTDOWN ROD POSITION ' + v + ' or more' : 'counting up'; },
    tavg_c: function (v) { return 'AVG COOLANT TEMPERATURE ' + Math.ceil(v * 9 / 5 + 32 - 0.1) + ' °F or more'; },
    pressure_mpa: function (v) { return 'PRIMARY PRESSURE ' + (psi(v) > 1000 ? 'above ' + Math.floor(psi(v) / 10) * 10 : Math.round(psi(v))) + ' psi'; },
    subcooling_c: function (v) { return 'SUBCOOLING MARGIN above ' + Math.round(v * 9 / 5) + ' °F'; },
    accumulator_volume_pct: function (v) { return Math.round(v + 0.01) + ' %'; }
  },
  /* sentences behind More with an order or a limit the player does not need: [the sentence, why it may stay there, the words the face must say] */
  known: {
  1: [
    ['In Cold Shutdown (Mode 5) the water is far below boiling and pressure is low.', 'what the plant is like', ''],
    ['If PRIMARY PRESSURE reads under about 25 psi, you may see an alarm: Low Subcooling Margin.', 'only after a cooldown to nearly no pressure; no measured route lights it (2026-12-24)', '']],
  2: [
    ['It stays fully out while the plant runs, so a trip (SCRAM, a fast shutdown) can drop it in and stop the reactor.', 'what the bank is for', 'Withdraw the shutdown bank all the way out'],
    ['If SCRAM reads SCRAMMED / PRESS TO RESET, press it once first.', 'an action that shows while SCRAM needs it', 'SCRAM reads SCRAMMED. Press it once']],
  4: [
    ['AUTO holds the level near 33 % and lets water in only when the level reads below 38 %.', 'what AUTO does by itself', 'Press AUTO']],
  6: [
    ['Above 600 psi, letdown (the LETDOWN card) is the only way for water to leave the reactor coolant loop.', 'the reason for the step', 'Press OPEN on the LETDOWN card']],
  8: [
    ['While you wait, PRIMARY PRESSURE stays under 425 psi.', 'what the player sees while the heaters are off', 'Leave HEATER off until AVG COOLANT TEMPERATURE reads 330 °F'],
    ['Below 322 °F the relief valve (PORV) opens by itself at 425 psi to protect the vessel.', 'why the heaters wait', 'Leave HEATER off until AVG COOLANT TEMPERATURE reads 330 °F'],
    ['SET PZR PRESSURE reads 1700 psi, its lowest setting, so they run at full power until pressure is near it.', 'what the heaters do by themselves', 'Press AUTO under HEATER'],
    ['It holds there because emergency injection turns back on by itself above 1972 psi.', 'a later step', 'PRIMARY PRESSURE to read 665 psi'],
    ['Expect four alarms at 350 °F: Low Coolant Temperature, Pressurizer Pressure Low, Pressurizer Pressure Very Low, and Turbine Trip / Low Steam Demand.', 'the alarms on the alarm line', ['Low Coolant Temperature', 'Pressurizer Pressure Very Low', 'Turbine Trip / Low Steam Demand']]],
  9: [
    ['Above 1615 psi you can still open it, but you cannot close it again.', 'the goal gives the range', 'between 665 and 1615 psi'],
    ['Above 1615 psi an open valve cannot be shut.', 'the goal gives the range', 'between 665 and 1615 psi']],
  10: [
    ['In step 12 you set the steam dump to hold it there.', 'a later step', ''],
    ['You may see an alarm near 400 °F: Pressurizer Level Above Program.', 'the alarm on the alarm line', 'Pressurizer Level Above Program'],
    ['Expect four alarms, lit since AVG COOLANT TEMPERATURE passed 350 °F and the plant entered Mode 3, Hot Standby: Low Coolant Temperature (it clears near 533 °F), Pressurizer Pressure Very Low, Pressurizer Pressure Low, and Turbine Trip / Low Steam Demand.', 'the alarms on the alarm line', ['Low Coolant Temperature', 'Pressurizer Pressure Very Low', 'Turbine Trip / Low Steam Demand']],
    ['Pressurizer Pressure Very Low stays lit while PRIMARY PRESSURE is under 1800 psi, even while pressure rises.', 'when that alarm clears', 'Pressurizer Pressure Very Low']],
  13: [
    ['Above 1972 psi, emergency injection turns back on by itself, and it starts if SG PRESS falls to 328 psi.', 'why this waited until now', 'ECCS (emergency core cooling)'],
    ['SG PRESS now reads near 1020 psi, far above that, so it is safe to raise pressure.', 'why this waited until now', ''],
    ['Just above 1972 psi, TRIP BLOCKS on the ROD CONTROL card turns amber and flashes until you press it to open the panel.', 'the face says to leave it', 'If TRIP BLOCKS flashes on the way, leave it alone']],
  14: [
    ['If SOURCE RANGE rises or REACTOR POWER is above 0 %, stop and find what moved: the control bank or BORON.', 'the face checks all four readings, and the check that fails stays open', ['SOURCE RANGE is steady', 'CONTROL ROD POSITION reads 0', 'BORON STATUS reads HOLD', 'REACTOR POWER reads 0.0 %']],
    ['The signs of a shut-down reactor are a steady SOURCE RANGE count, STARTUP RATE at zero, the control bank in, and boron on HOLD.', 'the same four checks', 'STARTUP RATE reads −0.02 to +0.02'],
    ['REACTOR POWER above 0 % would mean the reactor did some of the heating.', 'what a failed check means', 'REACTOR POWER reads 0.0 %']]
  },
  breaks: [
    { name: 'the 330 °F wait graded elsewhere', check: 'numbers', step: 8, run: function (x) { x.s.accs[2].v += 5; } },
    { name: '665 psi typed wrong in the tick', check: 'numbers', step: 8, run: function (x) { x.s.accs[4].tick = x.s.accs[4].tick.replace('665', '655'); } },
    { name: '542 °F typed wrong in the tick', check: 'numbers', step: 10, run: function (x) { x.s.accs[1].tick = x.s.accs[1].tick.replace('542', '552'); } },
    { name: '2200 psi graded elsewhere', check: 'numbers', step: 13, run: function (x) { x.s.accs[3].v -= 0.5; } },
    { name: '725 psi graded elsewhere', check: 'numbers', step: 1, run: function (x) { x.s.accs[1].v = 5.5; } },
    { name: 'another setpoint to type', check: 'numbers', step: 13, run: function (x) { act(x.s, 'SET PZR').t = act(x.s, 'SET PZR').t.replace('2235', '2225'); } },
    { name: '544 °F typed wrong in the tick', check: 'numbers', step: 14, run: function (x) { x.s.accs[0].tick = x.s.accs[0].tick.replace('544', '534'); } },
    { name: 'the 330 °F wait taken off the face', check: 'hidden', step: 8, run: function (x) { act(x.s, 'Leave HEATER off').t = 'Wait for the pumps.'; } },
    { name: 'the TRIP BLOCKS words taken off the face', check: 'hidden', step: 13, run: function (x) { x.s.do = x.s.do.filter(function (d) { return d !== act(x.s, 'TRIP BLOCKS'); }); } },
    { name: 'the alarm line of step 8 without turbine trip', check: 'hidden', step: 8, run: function (x) { x.s.alarm = x.s.alarm.replace(' and Turbine Trip / Low Steam Demand', ''); } },
    { name: 'an `until` the layer cannot read', check: 'readable', step: 2, run: function (x) { act(x.s, 'SCRAMMED').until.p = 'scram_latched'; } }]
  }; };
