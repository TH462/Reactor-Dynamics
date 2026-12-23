/* lesson_shut_down.js: Lesson 1, "Shut it down" (owner, 2026-12-23: "scrap the old lessons completely and come up with a
 * novel lesson design"; "start with a quick tour of the three loops and then a scram").
 *
 * Content only. ui/lesson_runner.js runs it, ui/lesson_view.js draws it, test/run_lesson.js plays it on three routes.
 * Every line stands alone in the Scanner's place under the diagram, so it is at most 96 characters once its {readings} are
 * filled in. A {reading} is read off the board when the line appears; the names are in RD.LessonRunner.read.
 *
 * A step: `ask` the line, `targets` the parts that can be clicked ({ id, items: the board items it is, pipes: the pipes that
 * are the same part, frame: the items the outline stands round, when not all }), `outline` readings to watch ({ frame }), `right` the ids that answer it, `yes` / `no` the answers, `anyItem` / `anyPipe` the answer to one named thing beside them, `any` to a click anywhere
 * else, `hint` after 40 s, `scope` what stays lit (null: all of it), `found` the line for the list, `more` / `moreYes` the longer
 * text on the Instructor tab, `names` the names written on the picture ({ t, at: [centre x, top y] in board px }). `follows` ('ask' or 'yes'): that
 * line is said again when the plant makes it another one. A value may be
 * a function of the readings. An outline has no numbers here: ui/lesson_view.js takes it from the board's own drawing. {power} follows the board while the line stands; {=power} stays as it was when the line appeared. No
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
    'ims2k1rhzh3', 'ims3yt5oyp8', 'bdSprayTee', 'ims3x2n4o2p'].concat(TOP);
  /* drawn over the rod drives, so the vessel's art would light them */
  var OVER_VESSEL = ['ims2hnpzc1t', 'imrpk4pjcpd', 'ims15i4eyhf', 'ims2hnyt0jk', 'imrpnzfsfcx', 'bdCtmtLbl', 'bdCtmtPress'];
  var LOOP2 = ['steamGenerator', 'imsgu622dld', 'imrpp99kx2y', 'imsgu024ehh', 'imrr45syy4v', 'imsgupfprkp', 'turbineGenerator',
    'bdTurbRpm', 'condenser', 'coolingTower', 'imrqvzbd9hd', 'imrqrnclhn', 'imrqrouhrdr', 'imrobph7xrq', 'ims31q71cmu'].concat(TOP);
  var TURBINE_CARD = ['imro8k5pzem', 'imrppeh5hkb', 'imrppej8ulo'];
  var STEAM = ['imsgu622dld', 'imrpp99kx2y', 'imsgu024ehh', 'imrr45syy4v', 'imsgupfprkp', 'imrprmm4u5q', 'imsgunuyvon',
    'imsgu6qi776', 'imsguptyg16', 'steamGenerator', 'turbineGenerator', 'condenser'].concat(TOP);
  var RODS = ['ims14ylw4az', 'ims2hvqbvee', 'reactorVessel'].concat(TOP);                  // the ROD CONTROL card, its reading, the reactor
  var FEED = ['imrqxsodu5j', 'imrmssto6d', 'ims3wv8ph9p', 'imrsgkz4lq0', 'ims3xw3vue6', 'ims31q71cmu', 'imrobph7xrq', 'imrpp2g2m8k', 'ims2k81zwi8'];
  var AVG = { frame: ['ims2immk7ks'] }, DUMP = { frame: ['imrprmm4u5q', 'imsgunuyvon'] }, ADV = { frame: ['imsgu6qi776', 'imsguptyg16'] };
  /* the valve the answer is about: the one that was clicked, else the first that passes steam. The steam dump stands after the main steam
   * isolation valve, so with that shut it can read 100 % and pass nothing (MEASURED 2026-12-23): r.dumpOn and r.advOn count steam, not a reading. */
  function onDump(r) { return r.pointed ? r.pointed === 'dump' : r.dumpOn; }
  function byHand(r) { return onDump(r) ? r.dumpHand : r.advHand; }
  function fed(r) { return r.afw > 0.01 || r.feed > 0.01 || r.afwPump && r.afwOpen; }
  /* no water goes in and the aux feed valve is shut: the text of step 11 speaks of that valve, so it is outlined beside the question */
  function shutOff(r) { return !(r.afw > 0.01 || r.feed > 0.01 || r.afwOpen); }
  /* the steam pipe from the steam generator to the turbine: its fittings and valves, and its lengths */
  var STEAM_WAY = 'That is the steam pipe, so you are going the right way. Click the machine at its far end.';
  function each(ids, text) { var o = {}; ids.forEach(function (id) { o[id] = text; }); return o; }

  /* the names on the picture stand clear of every reading (verify_lesson_ui.js); a line break is a second row */
  var N = { reactor: { t: 'Reactor', at: [624, 700] }, fuel: { t: 'Fuel', at: [624, 600] }, rods: { t: 'Control\nrods', at: [552, 420] },
    sg: { t: 'Steam\ngenerator', at: [1060, 331] }, pump: { t: 'Coolant\npump', at: [888, 565] }, turbine: { t: 'Turbine', at: [1326, 275] },
    condenser: { t: 'Condenser', at: [1290, 404] }, tower: { t: 'Cooling tower', at: [1409, 426] }, feed: { t: 'Feed pump', at: [1238, 511] },
    adv: { t: 'Atmospheric\ndump', at: [1068, 241] }, dump: { t: 'Steam dump', at: [1316, 280] }, tcv: { t: 'Turbine valve', at: [1344, 234] } };
  /* MEASURED 2026-12-23, full stack, seeds 42 and 7: SCRAM from full power, no feedwater of any kind and charging off. The core began to uncover at 79 to 80 min, the fuel was damaged (2200 °F cladding) at 279 min (seed 1 too). With charging left in AUTO the falling pressurizer level makes it pump, and the fuel survives (since the pressurizer drains into a boiling loop, lane/phys); before that it was 78 and 225 min with charging in AUTO. run_lesson.js rides it again. */
  RD.LESSONS = RD.LESSONS || {};
  RD.LESSONS.lesson_shut_down = {
    id: 'lesson_shut_down', number: 1, title: 'Shut it down', question: 'Does a reactor stop when you switch it off?',
    mins: 'About 5 minutes', desc: 'See where the heat goes, shut the reactor down, and find out what still has to be cooled.',
    plant_id: 'pwr2', initial_state: 'hot_full_power',
    /* the widest line of the lesson: the bar takes its room from it, once (verify_lesson_ui.js holds every line to it) */
    widest: 'You expected warmer. AVG COOLANT TEMPERATURE was 555 °F and is 555 °F now, about the same.',
    steps: [
      { id: 'hot_leg', move: 'point',
        ask: 'Fuel in the reactor heats water by a nuclear reaction. Click the pipe where the water leaves.',
        scope: LOOP1, omit: OVER_VESSEL, names: [N.reactor, N.fuel, N.sg, N.pump],
        targets: [{ id: 'hot', label: 'Upper pipe, {thot} °F', items: ['imrr4fnxhlc', 'ims2kt7fu64'], pipes: ['pms2ktktnan', 'pms2ktjq4ma'] },
                  { id: 'cold', label: 'Lower pipe, {tcold} °F', items: ['imrr4g29a7c', 'ims3x2n4o2p', 'ims3yt5oyp8', 'bdSprayTee', 'ims2k1rhzh3', 'ims2k3q7ehq'],
                    pipes: ['pms3x37ze9p', 'pms3yu3x86i', 'pmColdSpray', 'pms3yu50gqp', 'pms2kp1148p', 'pms2kozvu94', 'pms2kovvgnh'], frame: ['imrr4g29a7c', 'ims3x2n4o2p', 'ims3yt5oyp8', 'bdSprayTee'] }],
        right: ['hot'],
        yes: 'It leaves at {thot} °F, heats the steam generator and comes back at {tcold} °F. This is loop one.',
        yesShown: 'It is the upper pipe. Water leaves at {thot} °F and comes back at {tcold} °F. This is loop one.',
        no: { cold: 'That pipe reads {tcold} °F. Water comes out hotter than it went in. Click the other pipe.' },
        more: 'One outlined pipe takes the water out of the reactor and the other brings it back. The temperature is beside each pipe.',
        any: 'That is not one of the two pipes. Click one of the two outlined pipes beside the reactor.',
        hint: 'Compare the two temperatures beside the pipes. The hotter pipe is the way out.',
        found: 'Loop one: water left the reactor at {thot} °F and came back at {tcold} °F.' },

      { id: 'steam', move: 'point', follows: 'yes',
        ask: 'In the steam generator that heat boils the water of loop two. Click where the steam goes first.',
        scope: LOOP2, scopeYes: LOOP2.concat(TURBINE_CARD), names: [N.sg, N.turbine, N.condenser, N.tower],
        targets: [{ id: 'turbine', label: 'Turbine and generator', items: ['turbineGenerator', 'bdTurbRpm'] },
                  { id: 'condenser', label: 'Condenser', items: ['condenser'] },
                  { id: 'tower', label: 'Cooling tower', items: ['coolingTower'] }],
        right: ['turbine'],
        yes: function (r) { return r.tripped ? 'Steam turns the turbine, and that makes electricity, but the turbine has just been stopped.'
          : 'The steam turns the turbine, and that makes electricity. OUTPUT reads {mwe} MW. This is loop two.'; },
        yesShown: 'It is the outlined machine. Steam turns it, and that makes electricity. This is loop two.',
        no: { condenser: 'Steam gets there second. Follow the pipe from the top of the steam generator.',
              tower: 'Steam never reaches the tower. Follow the pipe from the top of the steam generator.' },
        more: 'The hot water of loop one flows inside thin tubes. The water of loop two boils around them.',
        moreYes: 'OUTPUT is on the TURBINE-GENERATOR card at the right. MW means megawatts. One megawatt is a million watts.',
        /* the pipe the hint names, with its fittings and valves, as far as the turbine */
        anyItem: each(['imsgu622dld', 'imrpp99kx2y', 'bdVlvMsiv', 'imsgu024ehh', 'imrr45syy4v', 'imsgupfprkp'], STEAM_WAY),
        anyPipe: each(['pmsgu7y5cn4', 'pmsgu7yzs7q', 'pmsgu7mar1c', 'pmsgu156z57', 'pmrr499yfkb'], STEAM_WAY),
        any: 'That is not one of the outlined parts. Follow the pipe from the top of the steam generator.',
        hint: 'The steam pipe leaves the top of the steam generator. Click the machine at its far end.',
        found: 'Loop two: steam turns the turbine, is cooled to water and is pumped back.' },

      { id: 'tower', move: 'point',
        ask: 'Loop three carries the heat out of the condenser. Click where that heat goes into the air.',
        scope: ['condenser', 'coolingTower', 'turbineGenerator', 'bdTurbRpm', 'imrobph7xrq'].concat(TOP), scopeYes: null, names: [N.turbine, N.condenser, N.tower, N.feed],
        targets: [{ id: 'turbine', label: 'Turbine and generator', items: ['turbineGenerator', 'bdTurbRpm'] },
                  { id: 'pump', label: 'Feed pump', items: ['imrobph7xrq'] },
                  { id: 'tower', label: 'Cooling tower', items: ['coolingTower'] }],
        right: ['tower'],
        yesShown: 'It is the outlined tower. Three loops pass the heat on to the air. Their water never mixes.',
        yes: 'In the tower the heat goes into the air. Three loops pass the heat on. Their water never mixes.',
        no: { '*': 'That part is in loop two. Follow the pipes that leave the right side of the condenser.' },
        more: 'Cold water from loop three flows through the condenser and cools the used steam back to water.',
        anyItem: { condenser: 'The condenser is where loop three collects the heat. Click where it lets that heat go.' },
        anyPipe: each(['pms3l83etan', 'pms3l89l83h'], 'That is the pipe of loop three. Click the tall part it leads to.'),
        any: 'That is not one of the outlined parts. Follow the pipes on the right side of the condenser.',
        hint: 'Two pipes leave the right side of the condenser. Click the tall part they lead to.',
        found: 'Loop three: the cooling tower puts the heat into the air. The water of the three loops never mixes.' },

      { id: 'scram', move: 'do',
        ask: 'SCRAM shuts the reactor down. Rods drop between the fuel and stop the reaction. Press it twice.',
        scope: RODS, outline: [{ frame: ['imrqr8ecji6'], yes: false }], names: [N.fuel, N.rods],
        falling: 'The rods are dropping between the fuel.',
        lapsed: 'The button went back. Press SCRAM twice, with less than 3 seconds between the presses.',
        more: 'The reaction needs small particles called neutrons, and the control rods absorb them. Press SCRAM again within 3 seconds. Alarms will come on, and they are expected.',
        moreYes: function (r) { return 'CONTROL ROD POSITION counts small steps up from the bottom. It read {rods0} before the shutdown and reads {rods} now.' +
          (r.skipped ? ' Rewind is the button above the graph. If you press it, the lesson goes back to the step you were on.' : ''); },
        any: 'That is not SCRAM. It is the outlined button at the top left, on the ROD CONTROL card.',
        hint: 'Take your time. If you would like it pressed for you, press Show me.',
        yes: function (r) { return !r.rcp ? 'The reactor is shut down. The coolant pump is off. To start it, press ON beside the pump.'
          : r.skipped ? 'The reactor is shut down. The alarms are expected. Rewind brings back the loops you skipped.'
          : 'The rods are in and the reactor is shut down. The alarms are expected and need no action.'; },
        found: 'You shut the reactor down with SCRAM. CONTROL ROD POSITION went from {rods0} steps to {rods}.',
        /* a trip nobody asked for with SCRAM: coolant pump off, turbine tripped (critic round 4, 2026-12-23) */
        foundSelf: 'The plant shut the reactor down by itself. CONTROL ROD POSITION went from {rods0} steps to {rods}.',
        foundMg: 'You dropped the rods with ROD MG TRIP. CONTROL ROD POSITION went from {rods0} steps to {rods}.',
        foundShown: 'The lesson pressed SCRAM for you. CONTROL ROD POSITION went from {rods0} steps to {rods}.' },

      { id: 'valve', move: 'point', follows: 'ask',
        /* the answer is a valve that really passes steam, whichever the player left open */
        ready: function (r) { return r.dumpOn || r.advOn; },
        waiting: function (r) { return r.dump > 0 ? 'The main steam valve is shut, so no steam reaches DUMP. Wait until ADV opens, or press Go on.'
          : 'The three steam valves with numbers all read 0 % now. Wait until one opens, or press Go on.'; },
        ask: function (r) { return !r.msiv ? 'The main steam valve is shut. Steam still leaves through one other valve. Click that valve.'
          : byHand(r) ? 'Steam is still leaving through one of these valves. Click the valve that is open.'
          : 'Steam is still leaving through a valve that opened by itself. Click the valve that is open.'; },
        scope: STEAM, names: [N.adv, N.dump, N.tcv, N.condenser, N.sg],
        targets: [{ id: 'adv', label: 'Atmospheric dump valve, ADV, {adv} %', items: ['imsgu6qi776', 'imsguptyg16'] },
                  { id: 'dump', label: 'Steam dump valve, DUMP, {dump} %', items: ['imrprmm4u5q', 'imsgunuyvon'] },
                  { id: 'tcv', label: 'Turbine valve, {tcv} %', items: ['imrr45syy4v', 'imsgupfprkp'] }],
        right: function (r) { return (r.dumpOn ? ['dump'] : []).concat(r.advOn ? ['adv'] : []); },
        yes: function (r) {
          return onDump(r) ? 'It read {=dump} % when you clicked. The steam dump sends steam past the turbine to the condenser.'
            : 'It read {=adv} % when you clicked. The atmospheric dump lets the steam out to the air.';
        },
        yesShown: function (r) {
          return onDump(r) ? 'It is the one named DUMP. It reads {=dump} % and sends steam past the turbine to the condenser.'
            : 'It is the one named ADV. It reads {=adv} % and lets the steam out to the air.';
        },
        no: { '*': function (r, id) {
          return r[id] > 0 ? 'It reads {' + id + '} %, but the main steam valve before it is shut, so no steam passes. Try another.'
            : 'That valve reads {' + id + '} %, so it is shut. Find the valve that reads more than 0 %.';
        } },
        /* the main steam isolation valve, and the button that shuts it */
        anyItem: { imrpp99kx2y: 'That valve has no number beside it. Find the one that reads more than 0 %.',
                   bdVlvMsiv: 'That valve has no number beside it. Find the one that reads more than 0 %.' },
        more: function (r) { return !r.msiv ? 'No steam passes the main steam valve while it is shut. Look for an open valve on the pipe before it.'
          : byHand(r) ? 'The plant shut off the steam to the turbine, so the heat has to leave another way.'
          : 'The plant shut off the steam to the turbine, so it opened another valve to carry the heat away.'; },
        moreYes: function (r) { return byHand(r) ? 'You set this valve by hand. To let the plant adjust it again, press AUTO on its card.' : 'The number keeps changing, because the plant adjusts the valve by itself.'; },
        any: 'That is not one of the three outlined valves. Find the one that reads more than 0 %.',
        hint: function (r) { return !r.msiv ? 'Click the open valve that stands before the main steam valve. It is the one named ADV.'
          : 'Each outlined valve has a number beside it. Click the one that reads more than 0 %.'; },
        found: function (r) { return (onDump(r) ? 'The steam dump ' : 'The atmospheric dump ') + (byHand(r) ? 'let the steam out.' : 'opened by itself.') + ' It read {' + (onDump(r) ? 'dump' : 'adv') + '} % open.'; } },

      { id: 'minute', move: 'wait', until: 'trip', seconds: 60, scope: RODS, outline: [{ frame: ['imrzl4b7g9m'] }],
        ask: function (r) {
          return r.fast ? 'The clock runs at 5× for this wait. Watch REACTOR POWER fall. {left} of plant time left.'
            : 'Watch REACTOR POWER fall until one minute after the shutdown. {left} of plant time left.';
        },
        more: 'The clock at the top right shows plant time.',
        any: 'There is nothing to click in this wait. Watch REACTOR POWER at the top left.',
        yes: function (r) { return r.power < 1 ? '{=Since} after shutdown REACTOR POWER read {=power} %. The reaction has almost stopped.'
          : '{=Since} after shutdown REACTOR POWER read {=power} %. It read {power0} % before the shutdown.'; },
        found: 'REACTOR POWER read {power} % {since} after shutdown.' },

      { id: 'expect', move: 'choose', scope: LOOP1.concat(STEAM), omit: OVER_VESSEL, outline: [AVG],
        ask: 'In 2 plant-minutes, will the reactor water be warmer, cooler or the same?',
        choices: [{ id: 'warmer', label: 'Warmer' }, { id: 'cooler', label: 'Cooler' }, { id: 'same', label: 'The same' }],
        more: function (r) { return (r.leaving ? 'Steam is still carrying heat away. ' : '') + 'Press what you expect to happen to the water of loop one.'; },
        any: 'Press Warmer, Cooler or The same.',
        hint: 'Press the one you expect. The plant shows what happens.' },

      { id: 'hold', move: 'wait', until: 'start', seconds: 120, scope: LOOP1.concat(STEAM), omit: OVER_VESSEL, outline: function (r) { return [AVG, r.msiv ? DUMP : ADV]; },
        ask: function (r) {
          return r.fast ? 'The clock runs at 5×. Watch AVG COOLANT TEMPERATURE. {left} of plant time left.'
            : 'Watch AVG COOLANT TEMPERATURE for 2 plant-minutes. {left} of plant time left.';
        },
        /* true all the while, and it moves: the steam is still leaving */
        more: function (r) { return 'You expect {expect}. AVG COOLANT TEMPERATURE read {tavg0} °F at the start.' +
          (r.dumpOn ? ' The steam dump is still open, at {dump} %, so steam is taking heat away.'
            : r.leaving ? ' Steam is leaving through the atmospheric dump, and it takes heat away.' : ''); },
        moreYes: function (r) { return Math.abs(r.moved) <= 5 ? (r.leaving ? 'Steam carried heat away all this time, and the water did not cool.' : '') : r.moved < 0 ? 'More heat left than the plant made this time.' : 'Less heat left than the plant made this time.'; },
        any: 'There is nothing to click in this wait. Watch AVG COOLANT TEMPERATURE in the top row.',
        yes: function (r) {
          var is = Math.abs(r.moved) <= 5 ? 'same' : r.moved < 0 ? 'cooler' : 'warmer', t = 'AVG COOLANT TEMPERATURE was {tavg0} °F and is {=tavg} °F now';
          return r.choice === is ? 'You expected {expect} and were right. ' + t + '.' : 'You expected {expect}. ' + t + (is === 'same' ? ', about the same.' : '.');
        },
        found: function (r) { return 'You expected {expect}. ' + (Math.abs(r.moved) <= 5 ? 'AVG COOLANT TEMPERATURE stayed near {tavg} °F for {waited}' + (r.leaving ? ' with steam still leaving.' : '.')
          : 'AVG COOLANT TEMPERATURE went from {tavg0} °F to {tavg} °F in {waited}.'); } },

      { id: 'source', move: 'point',
        ask: function (r) {
          return Math.abs(r.moved) <= 5 && r.leaving ? 'Heat is leaving, but the water is not cooling. Something still makes heat. Click where.'
            : 'The reaction has almost stopped, but one part of the plant still makes heat. Click where.';
        },
        scope: LOOP1, omit: OVER_VESSEL, names: [N.reactor, N.sg, N.pump],
        targets: [{ id: 'reactor', label: 'Reactor', items: ['reactorVessel'] },
                  { id: 'rcp', label: 'Coolant pump', items: ['imrobpq4a70'] },
                  { id: 'sg', label: 'Steam generator', items: ['steamGenerator'] }],
        right: ['reactor'],
        yes: 'Yes, the fuel. It keeps making heat after the reaction stops. The name for it is decay heat.',
        yesShown: 'It is the fuel in the reactor. It keeps making heat after the reaction stops, called decay heat.',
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

      { id: 'fades', move: 'go', scope: RODS, outline: [{ frame: ['imrzl4b7g9m'] }],
        /* {decay} is the plant's own decay heat at the moment the line appears, whole per cent; {decayMw} is that share of its 300 MW of heat */
        ask: function (r) {
          return r.decay >= 1 ? 'Decay heat is about {=decay} % of full power now. That is {=decayMw} MW, or {=kettles} electric kettles.'
            : 'Decay heat is less than 1 % of full power now. That is still about {=kettles} electric kettles.';
        },
        more: 'It fades for days, and no control stops it. REACTOR POWER reads {power} %, because it counts the reaction only. A kettle here is 1,500 watts.',
        any: 'Nothing to click here. Press Go on.',
        found: function (r) { return r.decay >= 1 ? 'Decay heat was about {decay} % of full power, {decayMw} MW, {since} after shutdown.'
          : 'Decay heat was less than 1 % of full power {since} after shutdown.'; } },

      { id: 'nocool', move: 'choose', scope: LOOP1.concat(FEED), omit: OVER_VESSEL, outline: function (r) { return [{ frame: ['ims3wv8ph9p', 'imrsgkz4lq0'] }, { frame: ['imrmssto6d'] }].concat(shutOff(r) ? [{ frame: ['imrpp2g2m8k'], yes: false }] : []); },
        ask: 'Suppose the steam generator got no water. How soon would the fuel be damaged?',
        choices: [{ id: 'minutes', label: 'Minutes' }, { id: 'hours', label: 'Hours' }, { id: 'days', label: 'Days' }],
        /* MEASURED 2026-12-23, seeds 42 and 7: after SCRAM the level stands near 70 %, both feeds read 0, and the aux feed pump runs; it feeds from about 36 %, 15 minutes on.
         * With the main steam valve shut (seed 42) the level stands near 80 % and no feed pump runs; main feed starts again by itself 449 to 473 s after the shutdown. */
        more: function (r) {
          var full = r.sg > 45;
          return r.afw > 0.01 ? 'This is not happening now. The aux (auxiliary) feed pump, a second feed pump, is feeding the steam generator.'
            : r.feed > 0.01 ? 'This is not happening now. FEED FLOW shows water going to the steam generator.'
            : r.afwPump && r.afwOpen ? 'This is not happening now. FEED FLOW reads 0, but ' + (full ? 'the steam generator still holds plenty of water. The' : 'the') + ' aux (auxiliary) feed pump, a second feed pump, is running and adds water when the level gets low.'
            : r.afwPump ? 'No water can reach the steam generator now, because the valve after the aux (auxiliary) feed pump is shut. To open it, click the outlined valve on the diagram.'
            : 'No feed pump is running now' + (full ? ', but the steam generator still holds plenty of water.' : '.') + ' To start one, press AUTO on the AUX FEED WATER card.' +
              (r.afwOpen ? '' : ' The valve after that pump is shut too. To open it, click the outlined valve.');
        },
        moreYes: 'Nothing would take the heat from loop one. Its water would boil away and leave the fuel dry. On this plant, with no water added to either loop, the top of the fuel was dry after 80 minutes and damaged after 4 hours and 40 minutes.',
        any: 'Press Minutes, Hours or Days.',
        hint: 'Press the one you expect. The next line has the answer.',
        yes: function (r) { return fed(r) ? 'With no water fed at all, the fuel would be damaged in about 5 hours. That is not happening now.'
          : 'With no water fed at all, the fuel would be damaged about 5 hours after the shutdown.'; },
        found: 'With no water fed at all, loop one would boil away and the fuel would be damaged in about 5 hours.' },

      { id: 'end', move: 'end', scope: null,
        ask: 'Lesson complete. A reactor that is shut down still has to be cooled.',
        more: 'At Three Mile Island in 1979 the fuel was damaged after the reactor had shut down. What to try next: run that accident here and save the plant.',
        any: 'The lesson is complete and the plant is yours. The buttons are in the lesson panel.',
        found: 'A reactor that is shut down still has to be cooled.' }
    ],

    /* WHAT THE PLAYER DID OFF THE PATH: said once each, never blocks. `early` before the shutdown, `late` after it. */
    /* a click just beside an outlined part */
    near: 'That is just beside it. Click the part itself, inside its outline.',
    /* a control the shutdown has locked, said in the line itself */
    refusals: {
      insert: 'INSERT does nothing now, because SCRAM has already put all the rods in. The lesson can go on.',
      withdraw: 'WITHDRAW does nothing now, because the shutdown holds the rods in. The lesson can go on.',
      latch: 'LATCH does nothing now. The turbine stays stopped while the reactor is shut down.',
      restore: 'RESTORE does nothing now. The plant keeps the main feed water off after this shutdown.'
    },
    /* WHAT THE POINTER SAYS of a part the lesson names, [name, text], in place of the board's own words, which are for people who know the plant */
    plain: {
      imrr4fnxhlc: ['Upper pipe', 'The temperature of the water in the upper pipe.'],
      ims2kt7fu64: ['Upper pipe', 'A pipe to the pressurizer joins it here.'],
      imrr4g29a7c: ['Lower pipe', 'The temperature of the water in the lower pipe.'],
      ims3x2n4o2p: ['Lower pipe', 'A pipe for emergency water joins it here.'],
      ims3yt5oyp8: ['Lower pipe', 'The pipe from the emergency water pump joins it here.'],
      bdSprayTee: ['Lower pipe', 'The pipe to the spray at the top of the pressurizer leaves it here.'],
      ims2k1rhzh3: ['Lower pipe', 'A pipe that adds water joins it here.'],
      ims2k3q7ehq: ['Lower pipe', 'A pipe that takes water out leaves it here.'],
      turbineGenerator: ['Turbine and generator', 'Steam turns it, and that makes electricity.'],
      bdTurbRpm: ['Turbine speed', 'How many times the turbine turns in a minute.'],
      condenser: ['Condenser', 'It cools the used steam back to water.'],
      coolingTower: ['Cooling tower', 'Water is cooled by air in it.'],
      imrobph7xrq: ['Feed pump', 'It pumps the water of loop two back to the steam generator.'],
      imrqr8ecji6: ['SCRAM', 'It drops all the rods into the reactor.'],
      imsgu6qi776: ['Atmospheric dump', 'A valve that lets steam out to the air.'],
      imsguptyg16: ['Atmospheric dump', 'How far this valve is open.'],
      imrprmm4u5q: ['Steam dump', 'A valve that sends steam past the turbine to the condenser.'],
      imsgunuyvon: ['Steam dump', 'How far this valve is open.'],
      imrr45syy4v: ['Turbine valve', 'It sets how much steam goes to the turbine.'],
      imsgupfprkp: ['Turbine valve', 'How much steam goes to the turbine.'],
      imrpp99kx2y: ['Main steam valve', 'It can shut off the steam pipe.'],
      imrpp2g2m8k: ['Aux feed valve', 'Water from the aux feed pump passes through it.'],
      imrzl4b7g9m: ['Reactor power', 'How strong the nuclear reaction is. Full power is 100 %.'],
      ims2immk7ks: ['Average coolant temperature', 'The average of the two pipes of loop one.'],
      reactorVessel: ['Reactor', 'The fuel, the rods and the water of loop one are inside.'],
      imrobpq4a70: ['Coolant pump', 'It moves the water of loop one around.'],
      steamGenerator: ['Steam generator', 'Loop one heats the water of loop two here.'],
      ims3wv8ph9p: ['Feed flow', 'How much water the feed pump sends to the steam generator.'],
      imrsgkz4lq0: ['Feed flow', 'How much water the feed pump sends to the steam generator.'],
      imrmssto6d: ['Aux feed water', 'The buttons of the second feed pump.']
    },
    /* stands on the Instructor tab for as long as the pump is off */
    pumpOff: 'The coolant pump is off. To start it, press ON beside the pump.',
    /* lit while the lesson speaks of it */
    lit: { rcp: ['imrobpq4a70', 'imrsjy1m9g', 'imrsjy59pnu'], dump: ['imrop5ouw7h'], load: TURBINE_CARD, rods: ['ims14ylw4az'], refused: ['ims14ylw4az', 'imro8k5pzem', 'imrqxsodu5j'], reset: ['ims14ylw4az'], out: ['ims14ylw4az'], msiv: ['imrpp99kx2y', 'bdVlvMsiv'], afwv: ['imrpp2g2m8k'], boron: ['imrmtlyf64y'] },

    aside: {
      rewound: 'The reactor is running again. The lesson goes on from the step you were on.',
      refused: 'The plant does not allow that now. The reason is in the lesson panel.',
      paused: 'The plant is paused. Press Play beside the clock.',
      load: { early: 'You changed LOAD. That is fine. To put it back, type 100 in the LOAD box.',
              late: 'LOAD does nothing now, because the turbine has stopped. The lesson can go on.' },
      rods: { early: 'You moved the rods. That is fine. The lesson can go on as it is.',
              late: 'You used a rod control. The lesson can go on as it is.' },
      mg: 'ROD MG TRIP cut the power to the rods, and they dropped. The lesson goes on with SCRAM.',
      boron: 'You changed the boron. It acts slowly, so the lesson can go on as it is.',
      dump: 'You changed the steam dump. To put it back, press AUTO on the STEAM DUMP card.',
      rcp: 'You stopped the coolant pump. To start it again, press ON beside the pump.',
      msiv: { early: 'You shut the main steam valve, so the plant shuts down soon. To reopen it, click the valve.',
              late: 'You shut the main steam valve. To open it again, click the same valve.' },
      afwv: 'You shut the valve after the aux feed pump. To open it again, click the same valve.',
      reset: 'You reset SCRAM. The rods stay in and the reactor stays shut down. The lesson can go on.',
      out: 'You moved the rods out. To put them back in, hold INSERT on the ROD CONTROL card.',
      other: 'You used another control. That is fine. The lesson can go on as it is.'
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
