/* What the cooldown walkthrough adds to run_ckl_short.js; keys are step numbers. Fields: Blueprint/SHORT_STEP_GUIDE.md. */
module.exports = function (h) {
  var psi = function (v) { return Math.ceil(v * 145.0377 - 0.05); };
  return {
  /* six actions with seven numbers and limits: the pressure to wait for, the pressure to stop at, and the cooldown rate band */
  over: { 11: 108 },
  /* the rods are in: nothing on these steps is cooled with INSERT */
  no_rods: [4, 11, 13],
  /* sentences behind More with an order or a limit the player does not need: [the sentence, why it may stay there, the words the face must say (one, or a list)] */
  known: {
  2: [
    ['They act at 1775 psi and 1715 psi, the figures on the TRIP BLOCKS rows.', 'what the two protections are for', ''],
    ['The plant only lets you block its low-pressure protection below 1972 psi.', 'why the pressure comes down; the wait is on the face', 'below 1972 psi'],
    ['Pressure Relief Valve Open lights as you lower the setpoint, because the valve opens when pressure is 100 psi above the setpoint.', 'the alarm on the alarm line', 'Pressure Relief Valve Open'],
    ['Pressurizer Pressure Low lights below 2150 psi and stays on, because you are lowering the pressure on purpose.', 'the alarm on the alarm line', 'Pressurizer Pressure Low']],
  3: [
    ['Blocking SI REACTOR TRIP keeps the injection signal off, and blocking PZR PRESS LO-LO keeps the reactor from tripping.', 'what the two presses do', ['PZR PRESS LO-LO row', 'SI REACTOR TRIP row']],
    ['STOP takes the injection pumps out of AUTO, as a second safeguard.', 'what the press does', 'Press STOP on the ECCS card']],
  4: [
    ['At 120 psi steam boils at about 341 °F, where RHR can take over.', 'why 120', 'Type 120 in DUMP SETPOINT'],
    ['The controller holds about 60 °F per hour, under the 100 °F per hour limit.', 'the controller keeps the limit, not the player', '']],
  5: [
    ['Below 1700 psi the heaters have no target to hold.', 'why the setpoint stops there', 'Type 1700 in SET PZR PRESSURE'],
    ['The valve opens when pressure is 100 psi above the setpoint, and you just lowered the setpoint by 200 psi.', 'the alarm on the alarm line', 'Pressure Relief Valve Open']],
  6: [
    ['Lower pressure also shrinks SUBCOOLING MARGIN, how far the reactor water is below boiling.', 'what the player sees later', ''],
    ['At 50 % spray, pressure falls about 3 psi a second, so this takes under a minute.', 'how long it takes', ''],
    ['The clock drops to 1× just below 1615 psi and stays there until step 7.', 'the clock does this by itself', '']],
  7: [
    ['The valve symbol is just above the ACCUMULATORS tile, left of ECCS INJ FLOW.', 'where the valve is; the face says it too', 'just above the ACCUMULATORS tile'],
    ['Above 1615 psi their valve has no power.', 'step 6 ended below 1615 psi, so the valve has power', ''],
    ['Below 665 psi the nitrogen pushes the water into the plant.', 'why the range ends there', ['before 665 psi', 'Below 665 psi']]],
  8: [
    ['You cannot connect RHR above 440 psi.', 'why the wait; the face waits for less', 'below 413 psi'],
    ['ALIGN on the RHR card does not work above 440 psi, so leave the spray running.', 'why the spray stays on; the face says it', 'Leave the spray on'],
    ['SUBCOOLING MARGIN stays above 100 °F in this step.', 'what the player sees', '']],
  9: [
    ['ALIGN opens RHR\'s inlet valve, which the plant allows only below 440 psi.', 'step 8 ended below 413 psi, under this limit', 'Press ALIGN'],
    ['It may read 100 %, so you turn it down to 7 %, a gentle start, before you connect RHR.', 'why 7 comes first', 'Type 7 in HX SPLIT']],
  11: [
    ['COOLDOWN RATE averages over a shorter time and reads higher, so its alarm is an early warning and does not mean you passed the limit.', 'what the alarm means; the face asks for less at −90', 'below −90 °F/hr, lower the HX SPLIT number by 3'],
    ['If the Cooldown Rate High alarm lights, lower HX SPLIT by 3.', 'the face asks for it earlier, at −90', 'below −90 °F/hr, lower the HX SPLIT number by 3'],
    ['The limit is 100 °F in any one hour.', 'the goal line has the limit', 'under 100 °F/hr'],
    ['That is normal, and it stays under the 440 psi RHR limit.', 'what the player sees after OFF', 'press OFF under SPRAY']],
  12: [
    ['The heaters are off and the spray is shut, so PRIMARY PRESSURE changes slowly, by less than 1 psi a plant-minute.', 'what the player sees', '']],
  13: [
    ['In Cold Shutdown the water is below 199 °F, the pumps are off, RHR carries the heat, and pressure is low with the spray shut.', 'what the four checks are for', 'below 199 °F'],
    ['PRIMARY PRESSURE usually reads 330 to 380 psi, lower if you took your time in step 11.', 'what the player sees', ''],
    ['It changes by less than 1 psi a plant-minute.', 'what the player sees', ''],
    ['RHR stays on, because the 440 psi limit applies only to pressing ALIGN.', 'why the 440 psi limit does not matter here', 'ALIGN is lit']],
  14: [
    ['CLOSE keeps the dump shut until Startup Part 1 presses AUTO at Hot Standby.', 'what the press does', 'Press CLOSE on the STEAM DUMP card']]
  },
  name: { pressure_mpa: ['PRIMARY PRESSURE', psi], pressure_setpoint: ['SET PZR PRESSURE', psi], steam_dump_setpoint: ['DUMP SETPOINT', psi],
    rhr_hx_fraction: ['HX SPLIT', function (v) { return Math.round(v * 100); }], tavg_c: ['AVG COOLANT TEMPERATURE', function (c) { return Math.ceil(c * 9 / 5 + 32 - 1e-9); }] },
  breaks: [{ name: 'the wrong setpoint in step 5', check: 'numbers', step: 5, run: function (x) { x.s.do[0].t = x.s.do[0].t.replace('1700', '1750'); } },
    { name: 'the wrong HX SPLIT in step 9', check: 'numbers', step: 9, run: function (x) { x.s.do[0].t = x.s.do[0].t.replace('Type 7 ', 'Type 9 '); } },
    { name: 'the 330 psi row moved', check: 'numbers', step: 11, run: function (x) { x.s.accs[1].v = 2.96; } },
    { name: 'the 199 °F row moved by a degree', check: 'numbers', step: 11, run: function (x) { x.s.accs[3].v += 0.6; } },
    { name: 'the steering without its lower-it half', check: 'hidden', step: 11, run: function (x) { x.s.do = x.s.do.filter(function (d) { return !/below −90/.test(d.t); }); } }]
  };
};
