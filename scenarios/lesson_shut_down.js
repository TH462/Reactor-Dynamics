/* lesson_shut_down.js: Lesson 1, "Shut it down" (owner, 2026-12-23: "scrap the old lessons completely and come up with a
 * novel lesson design"; "start with a quick tour of the three loops and then a scram").
 *
 * Content only. ui/lesson_runner.js runs it, ui/lesson_view.js draws it, test/run_lesson.js plays it on three routes.
 * Every line stands alone in the Scanner's place under the diagram, so it is at most 96 characters once its {readings} are
 * filled in. A {reading} is read off the board when the line appears; the names are in RD.LessonRunner.read.
 *
 * A step: `ask` the line, `targets` the parts that can be clicked ({ id, rect: [x, y, w, h] in board px, items: what the
 * part is drawn with }), `right` the ids that answer it, `yes` / `no` the answers, `any` the answer to a click anywhere
 * else, `hint` after 40 s, `scope` what stays lit (null: all of it), `found` the line for the list. A value may be a function of
 * the readings. No step ends on a timer except a `wait`. */
(function (g) {
  'use strict';
  var RD = g.RD = g.RD || {};
  /* the top row of readings is never dimmed */
  var TOP = ['imrzl4b7g9m', 'ims2immk7ks', 'ims2immxl2s', 'ims2immsvn6', 'ims2immon9z', 'ims2imn1nny'];
  var LOOP1 = ['reactorVessel', 'steamGenerator', 'imrobpq4a70', 'imrr4fnxhlc', 'imrr4g29a7c', 'ims2kt7fu64', 'ims2k3q7ehq',
    'ims2k1rhzh3', 'ims3yt5oyp8', 'bdSprayTee', 'ims3x2n4o2p'].concat(TOP);
  /* drawn over the rod drives, so the vessel's art would light them */
  var OVER_VESSEL = ['ims2hnpzc1t', 'imrpk4pjcpd', 'ims15i4eyhf', 'ims2hnyt0jk', 'imrpnzfsfcx', 'bdCtmtLbl', 'bdCtmtPress'];
  var LOOP2 = ['steamGenerator', 'imsgu622dld', 'imrpp99kx2y', 'imsgu024ehh', 'imrr45syy4v', 'imsgupfprkp', 'turbineGenerator',
    'bdTurbRpm', 'condenser', 'coolingTower', 'imrqvzbd9hd', 'imrqrnclhn', 'imrqrouhrdr', 'imrobph7xrq', 'ims31q71cmu'].concat(TOP);
  var TURBINE_CARD = ['imro8k5pzem', 'imrppeh5hkb', 'imrppej8ulo'];
  var STEAM = ['imsgu622dld', 'imrpp99kx2y', 'imsgu024ehh', 'imrr45syy4v', 'imsgupfprkp', 'imrprmm4u5q', 'imsgunuyvon',
    'imsgu6qi776', 'imsgujvh6iw', 'imsguptyg16', 'steamGenerator', 'turbineGenerator', 'condenser'].concat(TOP);

  RD.LESSONS = RD.LESSONS || {};
  RD.LESSONS.lesson_shut_down = {
    id: 'lesson_shut_down', number: 1, title: 'Shut it down', question: 'Does a reactor stop when you switch it off?',
    mins: 'About 5 minutes', desc: 'See where the heat goes, shut the reactor down, and find out what still has to be cooled.',
    plant_id: 'pwr2', initial_state: 'hot_full_power',
    steps: [
      { id: 'hot_leg', move: 'point', now: 'find the pipe where the water leaves the reactor.',
        ask: 'The reactor heats the water that flows through it. Click the pipe where the water comes out.',
        scope: LOOP1, omit: OVER_VESSEL,
        targets: [{ id: 'hot', label: 'Upper pipe, {thot} °F', rect: [697, 503, 180, 42], items: ['imrr4fnxhlc', 'ims2kt7fu64'] },
                  { id: 'cold', label: 'Lower pipe, {tcold} °F', rect: [697, 546, 230, 41], items: ['imrr4g29a7c', 'ims3x2n4o2p', 'ims3yt5oyp8', 'bdSprayTee', 'ims2k1rhzh3'] }],
        right: ['hot'],
        yes: 'It leaves at {thot} °F, heats the steam generator and comes back at {tcold} °F. This is loop one.',
        no: { cold: 'That pipe reads {tcold} °F. Water comes out hotter than it went in. Click the other pipe.' },
        any: 'That is not one of the two pipes. Click one of the two outlined pipes beside the reactor.',
        hint: 'Compare the two temperatures beside the pipes. The hotter pipe is the way out.',
        found: 'Loop one: water leaves the reactor at {thot} °F and comes back at {tcold} °F.' },

      { id: 'steam', move: 'point', now: 'find where the steam goes first.',
        ask: 'Inside the steam generator that heat boils other water. Click where the steam goes first.',
        scope: LOOP2, scopeYes: LOOP2.concat(TURBINE_CARD),
        targets: [{ id: 'turbine', label: 'Turbine and generator', rect: [1286, 195, 159, 78], items: ['turbineGenerator', 'bdTurbRpm'] },
                  { id: 'condenser', label: 'Condenser', rect: [1196, 325, 160, 100], items: ['condenser'] },
                  { id: 'tower', label: 'Cooling tower', rect: [1367, 278, 83, 143], items: ['coolingTower'] }],
        right: ['turbine'],
        yes: 'The steam turns the turbine. OUTPUT reads {mwe} MW. Then it is cooled to water and pumped back.',
        no: { condenser: 'Steam gets there second. Follow the pipe from the top of the steam generator.',
              tower: 'Steam never reaches the tower. Follow the pipe from the top of the steam generator.' },
        any: 'That is not one of the outlined parts. Follow the pipe from the top of the steam generator.',
        hint: 'The steam pipe leaves the top of the steam generator. Click the machine at its far end.',
        found: 'Loop two: steam turns the turbine, is cooled to water and is pumped back.' },

      { id: 'tower', move: 'point', now: 'find where the third loop takes the heat.',
        ask: 'The condenser cools the steam back to water. A third loop takes that heat away. Click where to.',
        scope: ['condenser', 'coolingTower', 'turbineGenerator', 'bdTurbRpm', 'imrobph7xrq'].concat(TOP), scopeYes: null,
        targets: [{ id: 'turbine', label: 'Turbine and generator', rect: [1286, 195, 159, 78], items: ['turbineGenerator', 'bdTurbRpm'] },
                  { id: 'pump', label: 'Feed pump', rect: [1192, 441, 90, 68], items: ['imrobph7xrq'] },
                  { id: 'tower', label: 'Cooling tower', rect: [1367, 278, 83, 143], items: ['coolingTower'] }],
        right: ['tower'],
        yes: 'In the tower the heat goes into the air. Three loops pass the heat on. Their water never mixes.',
        no: { '*': 'That part is in loop two. Follow the pipes that leave the right side of the condenser.' },
        any: 'That is not one of the outlined parts. Follow the pipes on the right side of the condenser.',
        hint: 'Two pipes leave the right side of the condenser. Click the tall part they lead to.',
        found: 'Loop three: the cooling tower puts the heat into the air. The water of the three loops never mixes.' },

      { id: 'scram', move: 'do', now: 'press SCRAM twice.',
        ask: 'Press SCRAM on the ROD CONTROL card, then press it again within 3 seconds. Alarms are normal.',
        scope: null, outline: [{ rect: [333, 230, 120, 44] }],
        lapsed: 'The button went back. Press SCRAM twice, with less than 3 seconds between the presses.',
        any: 'That is not SCRAM. It is the outlined button at the top left, on the ROD CONTROL card.',
        hint: 'Take your time. If you would like it pressed for you, press Show me.',
        found: 'You shut the reactor down with SCRAM.', foundShown: 'The lesson pressed SCRAM for you.' },

      { id: 'rods', move: 'point', now: 'find the reading that shows where the control rods are.',
        ask: 'All the rods dropped into the core. Click the reading that shows where the control rods are.',
        scope: ['ims14ylw4az', 'bdTrefDev', 'ims175lciah', 'imrpk4pjcpd', 'imrpnzfsfcx', 'imro6qsncb9', 'imro6rctcgm', 'bdDtMargin'].concat(TOP),
        targets: [{ id: 'dt', label: 'Delta temp average', rect: [537, 222, 116, 51], items: ['ims175ay22g', 'imro6qpci2d'] },
                  { id: 'sur', label: 'Startup rate', rect: [662, 222, 116, 51], items: ['ims175yp3k8', 'imro6qsncb9'] },
                  { id: 'src', label: 'Source range', rect: [537, 282, 116, 51], items: ['ims176nions', 'imro6qutiht'] },
                  { id: 'inter', label: 'Inter range', rect: [662, 282, 116, 51], items: ['ims176t4e8s', 'imro6rctcgm'] },
                  { id: 'control', label: 'Control rod position', rect: [537, 342, 116, 66], items: ['ims2hvqbvee', 'imrpk4pjcpd'] },
                  { id: 'shutdown', label: 'Shutdown rod position', rect: [662, 342, 116, 66], items: ['ims2hvv0wgo', 'imrpnzfsfcx'] }],
        right: ['control'],
        yes: 'CONTROL ROD POSITION reads {rods} of {rodsFull}. Before the shutdown it read {rods0}. The rods are all in.',
        no: { shutdown: 'Those rods dropped too. This lesson follows the other set. Click CONTROL ROD POSITION.',
              '*': 'That reading is not a rod position. Look for the word POSITION.' },
        any: 'That is not a rod position. Look for the word POSITION in the outlined readings.',
        hint: 'Two readings have the word POSITION in their names. Click CONTROL ROD POSITION.',
        found: 'CONTROL ROD POSITION went from {rods0} to {rods}.' },

      { id: 'valve', move: 'point', now: 'find the valve that opened by itself.',
        /* the answer is whichever valve reads open: with the steam dump shut by the player it is the atmospheric dump */
        ready: function (r) { return r.dump > 0 || r.adv > 0; },
        waiting: 'The three steam valves with numbers all read 0 % now. Wait until one opens, or press Go on.',
        ask: 'Steam is still leaving through a valve that opened by itself. Click the valve that is open.',
        scope: STEAM,
        targets: [{ id: 'adv', label: 'ADV valve, {adv} %', rect: [1102, 268, 77, 62], items: ['imsgu6qi776', 'imsgujvh6iw', 'imsguptyg16'] },
                  { id: 'dump', label: 'DUMP valve, {dump} %', rect: [1181, 257, 84, 69], items: ['imrprmm4u5q', 'imsgunuyvon'] },
                  { id: 'tcv', label: 'Turbine valve, {tcv} %', rect: [1212, 192, 77, 61], items: ['imrr45syy4v', 'imsgupfprkp'] }],
        right: function (r) { return r.dump > 0 ? ['dump'] : ['adv']; },
        yes: function (r) {
          return r.dump > 0 ? 'This is the steam dump. It reads {dump} % open. The steam goes past the turbine to the condenser.'
            : 'This is the ADV, the atmospheric dump. It reads {adv} % open and lets the steam out to the air.';
        },
        no: { '*': function (r, id) {
          return r[id] > 0 ? 'That valve is open too, at {' + id + '} %. Look for the valve named DUMP.'
            : 'That valve reads 0 %, so it is shut. Find the valve that reads more than 0 %.';
        } },
        anyItem: { imrpp99kx2y: 'That valve has no number beside it. Find the one that reads more than 0 %.' },
        any: 'That is not one of the three outlined valves. Find the one that reads more than 0 %.',
        hint: 'Each outlined valve has a number beside it. Click the one that reads more than 0 %.',
        found: function (r) { return r.dump > 0 ? 'The steam dump opened by itself. It read {dump} % open.' : 'The atmospheric dump opened by itself. It read {adv} % open.'; } },

      { id: 'minute', move: 'wait', now: 'watch REACTOR POWER for the first minute.', until: 'trip', seconds: 60, scope: null,
        ask: function (r) {
          return r.fast ? 'The clock goes to 5× until one minute after shutdown. Watch REACTOR POWER fall.'
            : 'The lesson goes on one minute after shutdown. Watch REACTOR POWER fall.';
        },
        any: 'There is nothing to click in this wait. Watch REACTOR POWER at the top left.',
        yes: function (r) { return r.power < 1 ? '{Since} after shutdown REACTOR POWER reads {power} %. The reaction has almost stopped.'
          : '{Since} after shutdown REACTOR POWER reads {power} %. It read {power0} % before the shutdown.'; },
        found: 'REACTOR POWER read {power} % {since} after shutdown.' },

      { id: 'output', move: 'wait', now: 'find the reading for electricity, and watch AVG COOLANT TEMPERATURE.', until: 'start', seconds: 180, scope: null,
        ask: function (r) {
          return r.fast ? 'The clock goes to 5× for 3 minutes. Click the reading that shows the electricity made.'
            : 'Wait here for 3 minutes. Click the reading that shows the electricity made.';
        },
        targets: [{ id: 'output', label: 'OUTPUT', rect: [1460, 308, 187, 23], items: ['imrppeh5hkb', 'imrppilyy52'] },
                  { id: 'governor', label: 'GOVERNOR', rect: [1460, 333, 187, 23], items: ['imrppej8ulo', 'imrppim9gdg'] },
                  { id: 'sgpress', label: 'SG PRESS', rect: [1460, 420, 189, 22], items: ['imrr1gwi93j', 'ims3wu2kxnl'] }],
        right: ['output'],
        mid: 'OUTPUT reads {mwe} MW, so no electricity is made now. Watch AVG COOLANT TEMPERATURE.',
        no: { '*': 'Not that one. The reading is on the TURBINE-GENERATOR card, and its name is OUTPUT.' },
        any: 'Not that one. The reading is on the TURBINE-GENERATOR card, and its name is OUTPUT.',
        yes: function (r) {
          return Math.abs(r.moved) <= 5 ? 'AVG COOLANT TEMPERATURE reads {tavg} °F and has held for {waited}. Heat is still leaving.'
            : r.moved < 0 ? 'AVG COOLANT TEMPERATURE fell to {tavg} °F. More heat left than usual this time.'
              : 'AVG COOLANT TEMPERATURE rose to {tavg} °F. Less heat left than usual this time.';
        },
        found: function (r) { return Math.abs(r.moved) <= 5 ? 'AVG COOLANT TEMPERATURE held at {tavg} °F for {waited} with steam still leaving.'
          : 'AVG COOLANT TEMPERATURE went from {tavg0} °F to {tavg} °F in {waited}.'; } },

      { id: 'source', move: 'point', now: 'find the part that is still making heat.',
        ask: function (r) {
          return Math.abs(r.moved) <= 5 ? 'Heat is leaving, but the water is not cooling. Something still makes heat. Click where.'
            : 'The reaction has stopped, but one part of the plant still makes heat. Click where.';
        },
        scope: LOOP1, omit: OVER_VESSEL,
        targets: [{ id: 'reactor', label: 'Reactor', rect: [533, 456, 162, 273], items: ['reactorVessel'] },
                  { id: 'rcp', label: 'Coolant pump', rect: [926, 556, 72, 56], items: ['imrobpq4a70'] },
                  { id: 'sg', label: 'Steam generator', rect: [1000, 243, 112, 312], items: ['steamGenerator'] }],
        right: ['reactor'],
        yes: 'Yes, the fuel. It keeps making heat after the reaction stops. The name for it is decay heat.',
        no: { rcp: function (r) {
                return r.rcp ? 'The pump does add a little heat as it moves the water. Most of it comes from somewhere else.'
                  : 'This pump is stopped, so it adds almost no heat. Another part is still making heat.';
              },
              sg: 'The steam generator is where the heat leaves. Click where the heat is made.' },
        anyItem: { pressurizer: 'Its heaters add a little heat, to the water inside it. Most of it comes from elsewhere.' },
        any: 'The heat does not come from there. Click one of the three outlined parts.',
        hint: 'The heat is made where it was made at full power. Click that part.',
        found: 'The fuel keeps making heat after the reaction stops. The name for it is decay heat.' },

      { id: 'unseen', move: 'go', now: 'read about decay heat.', scope: null,
        ask: 'REACTOR POWER reads {power} %. It counts the reaction only. No reading here shows decay heat.',
        any: 'Nothing to click here. Press Go on at the right end of this line.' },

      { id: 'fades', move: 'go', now: 'read about decay heat.', scope: null,
        /* {decay} is the plant's own decay heat at the moment the line appears, whole per cent */
        ask: function (r) {
          return (r.decay >= 1 ? 'Decay heat is about {decay} % of full power now.' : 'Decay heat is less than 1 % of full power now.') +
            ' It fades for days. No control stops it.';
        },
        any: 'Nothing to click here. Press Go on at the right end of this line.',
        found: function (r) { return r.decay >= 1 ? 'Decay heat was about {decay} % of full power {since} after shutdown. No reading on this board shows it.'
          : 'Decay heat was less than 1 % of full power {since} after shutdown. No reading on this board shows it.'; } },

      { id: 'end', move: 'end', now: null, scope: null,
        ask: 'A reactor that is shut down still has to be cooled.',
        any: 'The lesson is over and the plant is yours. The buttons are on the Instructor tab.',
        found: 'A reactor that is shut down still has to be cooled.' }
    ],

    /* WHAT THE PLAYER DID OFF THE PATH: said once each, never blocks. `early` before the shutdown, `late` after it. */
    aside: {
      tripped: 'The reactor is shut down already. That is fine. The lesson carries on from here.',
      rewound: 'The reactor is running again. The lesson goes on from SCRAM.',
      refused: 'That control did not work. The reason is on the Instructor tab.',
      paused: 'The plant is paused. Press Play beside the clock.',
      load: { early: 'You changed LOAD. That is fine. To put it back, type 100 in the LOAD box.',
              late: 'LOAD does nothing now, because the turbine has stopped. The lesson can go on.' },
      rods: { early: 'You moved the rods. That is fine. The lesson can go on as it is.',
              late: 'You used a rod control. The lesson can go on as it is.' },
      boron: 'You changed the boron. It acts slowly, so the lesson can go on as it is.',
      dump: 'You changed the steam dump. To put it back, press AUTO on the STEAM DUMP card.',
      rcp: 'You stopped the coolant pump. To start it again, press ON beside the pump.',
      other: 'You used another control. That is fine. The lesson can go on as it is.'
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
