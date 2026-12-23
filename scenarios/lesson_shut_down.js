/* lesson_shut_down.js: Lesson 1, "Shut it down" (owner, 2026-12-23: "scrap the old lessons completely and come up with a
 * novel lesson design"; "start with a quick tour of the three loops and then a scram").
 *
 * Content only. ui/lesson_runner.js runs it, ui/lesson_view.js draws it, test/run_lesson.js plays it on three routes.
 * Every line stands alone in the Scanner's place under the diagram, so it is at most 96 characters once its {readings} are
 * filled in. A {reading} is read off the board when the line appears; the names are in RD.LessonRunner.read.
 *
 * A step: `ask` the line, `targets` the parts that can be clicked ({ id, rect: [x, y, w, h] in board px, items: what the
 * part is drawn with }), `right` the ids that answer it, `yes` / `no` the answers, `any` the answer to a click anywhere
 * else, `hint` after 40 s, `scope` what stays lit (null: all of it), `found` the line for the list, `more` / `moreYes` the longer
 * text on the Instructor tab, `names` the names written on the picture ({ t, at: [centre x, top y] in board px }). A value may be
 * a function of the readings. {power} follows the board while the line stands; {=power} stays as it was when the line appeared. No
 * step ends on a timer except a `wait`.
 *
 * SOURCES for what the lesson says of real reactors:
 *   DOE-HDBK-1019/2-93 Vol. 2 (OSTI 10144945): "Most reactors contain control rods made of neutron absorbing materials" (module 3);
 *     "the fission products created by the fission process continue to generate heat"; "When a reactor is shut down, fission
 *     essentially ceases, but decay energy is still being produced"; it "diminishes to less than 1 % ... after about one hour"
 *     and still "requires the continued removal of heat for an appreciable time after shutdown" (module 4, Decay Heat).
 *   NRC glossary, Decay heat: "The heat produced by the decay of radioactive fission products after a reactor has been shut down."
 *   NUREG/CR-1250 Vol. 1 (Rogovin), the narrative of Three Mile Island, 1979: the "radioactive waste in the fuel continues to
 *     produce a considerable, though diminishing, amount of this decay heat in the hours and days following", and "the reactor
 *     core was damaged" after the shutdown.
 * The numbers on the lines are this plant's own, measured. */
(function (g) {
  'use strict';
  var RD = g.RD = g.RD || {};
  /* the top row of readings is never dimmed */
  var TOP = ['imrzl4b7g9m', 'ims2immk7ks', 'ims2immxl2s', 'ims2immsvn6', 'ims2immon9z', 'ims2imn1nny'];
  var LOOP1 = ['reactorVessel', 'steamGenerator', 'imrobpq4a70', 'imrr4fnxhlc', 'imrr4g29a7c', 'ims2kt7fu64', 'ims2k3q7ehq',
    'ims2k1rhzh3', 'ims3yt5oyp8', 'ims3x2n4o2p'].concat(TOP);
  /* drawn over the rod drives, so the vessel's art would light them */
  var OVER_VESSEL = ['ims2hnpzc1t', 'imrpk4pjcpd', 'ims15i4eyhf', 'ims2hnyt0jk', 'imrpnzfsfcx', 'bdCtmtLbl', 'bdCtmtPress'];
  var LOOP2 = ['steamGenerator', 'imsgu622dld', 'imrpp99kx2y', 'imsgu024ehh', 'imrr45syy4v', 'imsgupfprkp', 'turbineGenerator',
    'bdTurbRpm', 'condenser', 'coolingTower', 'imrqvzbd9hd', 'imrqrnclhn', 'imrqrouhrdr', 'imrobph7xrq', 'ims31q71cmu'].concat(TOP);
  var TURBINE_CARD = ['imro8k5pzem', 'imrppeh5hkb', 'imrppej8ulo'];
  var STEAM = ['imsgu622dld', 'imrpp99kx2y', 'imsgu024ehh', 'imrr45syy4v', 'imsgupfprkp', 'imrprmm4u5q', 'imsgunuyvon',
    'imsgu6qi776', 'imsguptyg16', 'steamGenerator', 'turbineGenerator', 'condenser'].concat(TOP);

  /* the names on the picture stand clear of every reading (verify_lesson_ui.js); a line break is a second row */
  var N = { reactor: { t: 'Reactor', at: [624, 700] }, fuel: { t: 'Fuel', at: [624, 600] }, rods: { t: 'Control\nrods', at: [552, 420] },
    sg: { t: 'Steam\ngenerator', at: [1060, 331] }, pump: { t: 'Coolant\npump', at: [888, 565] }, turbine: { t: 'Turbine', at: [1326, 275] },
    condenser: { t: 'Condenser', at: [1290, 404] }, tower: { t: 'Cooling tower', at: [1409, 426] }, feed: { t: 'Feed pump', at: [1238, 511] },
    adv: { t: 'Atmospheric\ndump', at: [1068, 241] }, dump: { t: 'Steam dump', at: [1316, 280] }, tcv: { t: 'Turbine valve', at: [1344, 234] } };
  /* MEASURED 2026-12-23, full stack, seeds 42 and 7: SCRAM from full power, no feedwater of any kind, nobody acting. The core began to uncover at 78 min, the fuel was damaged (2200 °F cladding) at 225 min. run_lesson.js rides it again. */
  RD.LESSONS = RD.LESSONS || {};
  RD.LESSONS.lesson_shut_down = {
    id: 'lesson_shut_down', number: 1, title: 'Shut it down', question: 'Does a reactor stop when you switch it off?',
    mins: 'About 5 minutes', desc: 'See where the heat goes, shut the reactor down, and find out what still has to be cooled.',
    plant_id: 'pwr2', initial_state: 'hot_full_power',
    steps: [
      { id: 'hot_leg', move: 'point',
        ask: 'Fuel in the reactor heats water by a nuclear reaction. Click the pipe where the water leaves.',
        scope: LOOP1, omit: OVER_VESSEL, names: [N.reactor, N.fuel, N.sg, N.pump],
        targets: [{ id: 'hot', label: 'Upper pipe, {thot} °F', rect: [697, 503, 180, 42], items: ['imrr4fnxhlc', 'ims2kt7fu64'] },
                  { id: 'cold', label: 'Lower pipe, {tcold} °F', rect: [697, 546, 150, 41], items: ['imrr4g29a7c', 'ims3x2n4o2p', 'ims3yt5oyp8', 'ims2k1rhzh3'] }],
        right: ['hot'],
        yes: 'It leaves at {thot} °F, heats the steam generator and comes back at {tcold} °F. This is loop one.',
        no: { cold: 'That pipe reads {tcold} °F. Water comes out hotter than it went in. Click the other pipe.' },
        more: 'The reaction in the fuel makes the heat, and the water carries it away. One outlined pipe takes the water out of the reactor and the other brings it back. The temperature is beside each pipe.',
        any: 'That is not one of the two pipes. Click one of the two outlined pipes beside the reactor.',
        hint: 'Compare the two temperatures beside the pipes. The hotter pipe is the way out.',
        found: 'Loop one: water left the reactor at {thot} °F and came back at {tcold} °F.' },

      { id: 'steam', move: 'point',
        ask: 'In the steam generator that heat boils the water of loop two. Click where the steam goes first.',
        scope: LOOP2, scopeYes: LOOP2.concat(TURBINE_CARD), names: [N.sg, N.turbine, N.condenser, N.tower],
        targets: [{ id: 'turbine', label: 'Turbine and generator', rect: [1286, 195, 159, 78], items: ['turbineGenerator', 'bdTurbRpm'] },
                  { id: 'condenser', label: 'Condenser', rect: [1196, 325, 160, 100], items: ['condenser'] },
                  { id: 'tower', label: 'Cooling tower', rect: [1367, 278, 83, 143], items: ['coolingTower'] }],
        right: ['turbine'],
        yes: 'The steam turns the turbine, and that makes electricity. OUTPUT reads {mwe} MW. This is loop two.',
        no: { condenser: 'Steam gets there second. Follow the pipe from the top of the steam generator.',
              tower: 'Steam never reaches the tower. Follow the pipe from the top of the steam generator.' },
        more: 'The hot water of loop one flows inside thin tubes. The water of loop two is outside the tubes, and it boils.',
        moreYes: 'OUTPUT is on the TURBINE-GENERATOR card at the right.',
        any: 'That is not one of the outlined parts. Follow the pipe from the top of the steam generator.',
        hint: 'The steam pipe leaves the top of the steam generator. Click the machine at its far end.',
        found: 'Loop two: steam turns the turbine, is cooled to water and is pumped back.' },

      { id: 'tower', move: 'point',
        ask: 'The condenser cools the used steam back to water. Click where loop three takes that heat.',
        scope: ['condenser', 'coolingTower', 'turbineGenerator', 'bdTurbRpm', 'imrobph7xrq'].concat(TOP), scopeYes: null, names: [N.turbine, N.condenser, N.tower, N.feed],
        targets: [{ id: 'turbine', label: 'Turbine and generator', rect: [1286, 195, 159, 78], items: ['turbineGenerator', 'bdTurbRpm'] },
                  { id: 'pump', label: 'Feed pump', rect: [1192, 441, 90, 68], items: ['imrobph7xrq'] },
                  { id: 'tower', label: 'Cooling tower', rect: [1367, 278, 83, 143], items: ['coolingTower'] }],
        right: ['tower'],
        yes: 'In the tower the heat goes into the air. Three loops pass the heat on. Their water never mixes.',
        no: { '*': 'That part is in loop two. Follow the pipes that leave the right side of the condenser.' },
        more: 'Cold water from loop three flows through the condenser and carries the heat away.',
        any: 'That is not one of the outlined parts. Follow the pipes on the right side of the condenser.',
        hint: 'Two pipes leave the right side of the condenser. Click the tall part they lead to.',
        found: 'Loop three: the cooling tower puts the heat into the air. The water of the three loops never mixes.' },

      { id: 'scram', move: 'do',
        ask: 'SCRAM shuts the reactor down. Rods drop between the fuel and stop the reaction. Press it twice.',
        scope: null, outline: [{ rect: [333, 230, 120, 44] }], names: [N.fuel, N.rods],
        falling: 'The rods are dropping between the fuel.',
        lapsed: 'The button went back. Press SCRAM twice, with less than 3 seconds between the presses.',
        more: 'The reaction needs small particles called neutrons, and the control rods absorb them. SCRAM is outlined at the top left. Press it, then press it again within 3 seconds. Alarms will come on, and they are expected.',
        moreYes: function (r) { return 'CONTROL ROD POSITION read {rods0} before the shutdown and reads {rods} now. At 0 the rods are all the way in.' +
          (r.skipped ? ' Rewind is the button above the graph. If you press it, the lesson goes back to the step you were on.' : ''); },
        any: 'That is not SCRAM. It is the outlined button at the top left, on the ROD CONTROL card.',
        hint: 'Take your time. If you would like it pressed for you, press Show me.',
        yes: function (r) { return r.skipped ? 'The reactor is shut down. The alarms are expected. Rewind brings back the loops you skipped.'
          : 'The rods are in and the reactor is shut down. The alarms are expected and need no action.'; },
        found: 'You shut the reactor down with SCRAM. CONTROL ROD POSITION went from {rods0} to {rods}.',
        /* a trip nobody asked for with SCRAM: coolant pump off, turbine tripped (critic round 4, 2026-12-23) */
        foundSelf: 'The plant shut the reactor down by itself. CONTROL ROD POSITION went from {rods0} to {rods}.',
        foundMg: 'You dropped the rods with ROD MG TRIP. CONTROL ROD POSITION went from {rods0} to {rods}.',
        foundShown: 'The lesson pressed SCRAM for you. CONTROL ROD POSITION went from {rods0} to {rods}.' },

      { id: 'valve', move: 'point',
        /* the answer is whichever valve reads open: with the steam dump shut by the player it is the atmospheric dump */
        ready: function (r) { return r.dump > 0 || r.adv > 0; },
        waiting: 'The three steam valves with numbers all read 0 % now. Wait until one opens, or press Go on.',
        ask: 'Steam is still leaving through a valve that opened by itself. Click the valve that is open.',
        scope: STEAM, names: [N.adv, N.dump, N.tcv, N.condenser, N.sg],
        targets: [{ id: 'adv', label: 'Atmospheric dump valve, ADV, {adv} %', rect: [1066, 181, 84, 40], items: ['imsgu6qi776', 'imsguptyg16'] },
                  { id: 'dump', label: 'Steam dump valve, DUMP, {dump} %', rect: [1163, 252, 92, 69], items: ['imrprmm4u5q', 'imsgunuyvon'] },
                  { id: 'tcv', label: 'Turbine valve, {tcv} %', rect: [1204, 194, 82, 57], items: ['imrr45syy4v', 'imsgupfprkp'] }],
        right: function (r) { return r.dump > 0 ? ['dump'] : ['adv']; },
        yes: function (r) {
          return r.dump > 0 ? 'It read {=dump} % when you clicked. The steam dump sends steam past the turbine to the condenser.'
            : 'It read {=adv} % when you clicked. The atmospheric dump lets the steam out to the air.';
        },
        no: { '*': function (r, id) {
          return r[id] > 0 ? 'That valve is open too, at {' + id + '} %. Look for the valve named DUMP.'
            : 'That valve reads {' + id + '} %, so it is shut. Find the valve that reads more than 0 %.';
        } },
        /* the main steam isolation valve, and the button that shuts it */
        anyItem: { imrpp99kx2y: 'That valve has no number beside it. Find the one that reads more than 0 %.',
                   bdVlvMsiv: 'That valve has no number beside it. Find the one that reads more than 0 %.' },
        more: 'The plant shut off the steam to the turbine, so it opened another valve to carry the heat away. The number beside each valve is how far it is open.',
        moreYes: 'The number keeps changing, because the plant adjusts the valve to hold its temperature.',
        any: 'That is not one of the three outlined valves. Find the one that reads more than 0 %.',
        hint: 'Each outlined valve has a number beside it. Click the one that reads more than 0 %.',
        found: function (r) { return r.dump > 0 ? 'The steam dump opened by itself. It read {dump} % open.' : 'The atmospheric dump opened by itself. It read {adv} % open.'; } },

      { id: 'minute', move: 'wait', until: 'trip', seconds: 60, scope: null,
        ask: function (r) {
          return r.fast ? 'The clock runs at 5× for this wait. Watch REACTOR POWER fall. {left} of plant time left.'
            : 'Watch REACTOR POWER fall until one minute after the shutdown. {left} of plant time left.';
        },
        more: 'The clock at the top right shows plant time. At 5×, five plant-minutes pass in one minute of yours.',
        any: 'There is nothing to click in this wait. Watch REACTOR POWER at the top left.',
        yes: function (r) { return r.power < 1 ? '{=Since} after shutdown REACTOR POWER read {=power} %. The reaction has almost stopped.'
          : '{=Since} after shutdown REACTOR POWER read {=power} %. It read {power0} % before the shutdown.'; },
        found: 'REACTOR POWER read {power} % {since} after shutdown.' },

      { id: 'expect', move: 'choose', scope: null,
        ask: 'In 3 plant-minutes, will the reactor water be warmer, cooler or the same?',
        choices: [{ id: 'warmer', label: 'Warmer' }, { id: 'cooler', label: 'Cooler' }, { id: 'same', label: 'The same' }],
        more: 'Steam is still carrying heat away. Press what you expect to happen to the water of loop one.',
        any: 'Press Warmer, Cooler or The same at the right end of this line.',
        hint: 'Press the one you expect. The plant shows what happens.' },

      { id: 'hold', move: 'wait', until: 'start', seconds: 180, scope: null,
        ask: function (r) {
          return r.fast ? 'The clock runs at 5×. Watch AVG COOLANT TEMPERATURE. {left} of plant time left.'
            : 'Watch AVG COOLANT TEMPERATURE for 3 plant-minutes. {left} of plant time left.';
        },
        more: 'You expect {expect}. AVG COOLANT TEMPERATURE is in the top row. It read {tavg0} °F when this wait began.',
        moreYes: function (r) { return Math.abs(r.moved) <= 5 ? 'Steam carried heat away all this time, and the water did not cool.' : r.moved < 0 ? 'More heat left than the plant made this time.' : 'Less heat left than the plant made this time.'; },
        any: 'There is nothing to click in this wait. Watch AVG COOLANT TEMPERATURE in the top row.',
        yes: function (r) {
          var is = Math.abs(r.moved) <= 5 ? 'same' : r.moved < 0 ? 'cooler' : 'warmer', t = 'AVG COOLANT TEMPERATURE was {tavg0} °F and is {=tavg} °F now';
          return r.choice === is ? 'You expected {expect} and were right. ' + t + '.' : 'You expected {expect}. ' + t + (is === 'same' ? ', about the same.' : '.');
        },
        found: function (r) { return 'You expected {expect}. ' + (Math.abs(r.moved) <= 5 ? 'AVG COOLANT TEMPERATURE stayed near {tavg} °F for {waited} with steam still leaving.'
          : 'AVG COOLANT TEMPERATURE went from {tavg0} °F to {tavg} °F in {waited}.'); } },

      { id: 'source', move: 'point',
        ask: function (r) {
          return Math.abs(r.moved) <= 5 ? 'Heat is leaving, but the water is not cooling. Something still makes heat. Click where.'
            : 'The reaction has almost stopped, but one part of the plant still makes heat. Click where.';
        },
        scope: LOOP1, omit: OVER_VESSEL, names: [N.reactor, N.sg, N.pump],
        targets: [{ id: 'reactor', label: 'Reactor', rect: [543, 452, 163, 280], items: ['reactorVessel'] },
                  { id: 'rcp', label: 'Coolant pump', rect: [922, 558, 94, 58], items: ['imrobpq4a70'] },
                  { id: 'sg', label: 'Steam generator', rect: [979, 243, 134, 324], items: ['steamGenerator'] }],
        right: ['reactor'],
        yes: 'Yes, the fuel. It keeps making heat after the reaction stops. The name for it is decay heat.',
        no: { rcp: function (r) {
                return r.rcp ? 'The pump does add a little heat as it moves the water. Most of it comes from somewhere else.'
                  : 'This pump is stopped, so it adds almost no heat. Another part is still making heat.';
              },
              sg: 'The steam generator is where the heat leaves. Click where the heat is made.' },
        anyItem: { pressurizer: 'Its heaters add a little heat, to the water inside it. Most of it comes from elsewhere.' },
        moreYes: 'The reaction splits atoms, and the pieces stay in the fuel. They go on giving off heat after the reaction has stopped.',
        any: 'The heat does not come from there. Click one of the three outlined parts.',
        hint: 'The heat is made where it was made at full power. Click that part.',
        found: 'The fuel keeps making heat after the reaction stops. The name for it is decay heat.' },

      { id: 'fades', move: 'go', scope: null,
        /* {decay} is the plant's own decay heat at the moment the line appears, whole per cent */
        ask: function (r) {
          return (r.decay >= 1 ? 'Decay heat is about {=decay} % of full power now.' : 'Decay heat is less than 1 % of full power now.') +
            ' It fades for days. No control stops it.';
        },
        more: 'No reading on this board shows decay heat. REACTOR POWER reads {power} %, because it counts the reaction only.',
        any: 'Nothing to click here. Press Go on at the right end of this line.',
        found: function (r) { return r.decay >= 1 ? 'Decay heat was about {decay} % of full power {since} after shutdown. No reading on this board shows it.'
          : 'Decay heat was less than 1 % of full power {since} after shutdown. No reading on this board shows it.'; } },

      { id: 'nocool', move: 'go', scope: null,
        ask: 'With no water fed to the steam generator, the fuel here would be damaged in about 4 hours.',
        more: 'That was measured on this plant, with nobody acting after the SCRAM. The top of the fuel was out of the water after 78 minutes. The fuel was damaged after 3 hours and 45 minutes.',
        any: 'Nothing to click here. Press Go on at the right end of this line.',
        found: 'With no water fed to the steam generator, the fuel would be damaged about 4 hours after shutdown.' },

      { id: 'end', move: 'end', scope: null,
        ask: 'Lesson complete. A reactor that is shut down still has to be cooled.',
        more: 'What to try next: at Three Mile Island in 1979 the fuel was damaged after the reactor had shut down. You can run that accident here, and then try to save the plant.',
        any: 'The lesson is complete and the plant is yours. The buttons are on the Instructor tab.',
        found: 'A reactor that is shut down still has to be cooled.' }
    ],

    /* WHAT THE PLAYER DID OFF THE PATH: said once each, never blocks. `early` before the shutdown, `late` after it. */
    aside: {
      rewound: 'The reactor is running again. The lesson goes on from the step you were on.',
      refused: 'That control did not work. The reason is on the Instructor tab.',
      paused: 'The plant is paused. Press Play beside the clock.',
      load: { early: 'You changed LOAD. That is fine. To put it back, type 100 in the LOAD box.',
              late: 'LOAD does nothing now, because the turbine has stopped. The lesson can go on.' },
      rods: { early: 'You moved the rods. That is fine. The lesson can go on as it is.',
              late: 'You used a rod control. The lesson can go on as it is.' },
      mg: 'ROD MG TRIP cut the power to the rods, and they dropped. The lesson goes on with SCRAM.',
      boron: 'You changed the boron. It acts slowly, so the lesson can go on as it is.',
      dump: 'You changed the steam dump. To put it back, press AUTO on the STEAM DUMP card.',
      rcp: 'You stopped the coolant pump. To start it again, press ON beside the pump.',
      other: 'You used another control. That is fine. The lesson can go on as it is.'
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
