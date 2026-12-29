/* experiment_load.js: "Who sets the power?", the words and conditions of one experiment. Nothing here runs: ui/experiment_runner.js holds the rules,
 * ui/experiment_view.js draws it. To change the text, change it here; test/run_experiment.js --text prints it as the player reads it.
 *
 * HOW A TEXT IS WRITTEN. One string per paragraph, **bold**, [cold:Cold leg] a reading's name that shows its place under the pointer. {now.power} is the reading
 * now, {after.power} the one kept under that name, {after-start.temp} the difference of the two printed numbers, without a sign, {diff:5} a difference of 5 degC.
 * Readings: power, temp, target, dref, steam, cold, mwe, load, rods. Units come with the number and follow the player's setting. In a sentence a number is whole
 * and gets "about" when the board still moves; a table shows it as the board does.
 * WHEN A READING IS KEPT. start: before the load was touched. A step's `enter`: at the moment its text appears, so text and board show the same: it is
 *   the number the board draws, which it steadies, not the instrument's own (the conditions use that, as every acceptance does). A step's `keep`:
 * at the press of Continue. `low`: the lowest power of the step.
 * A CONDITION is [reading, least, most]; a list of them must all hold. A step's `until` must hold for `hold` seconds of plant time. Of `notes` the first that
 * holds is shown over the keys. Neither ever changes the text above. `parts` come one at a time, by Continue, each with the frame on its reading.
 * A step with `only` is left out when that does not hold as it would begin.
 *
 * MEASURED 2026-12-25, full stack, free-play lineup at full power, rods and boron untouched, seeds 1, 7, 42, 99, 777, 4242:
 *   100 to 80 MW at 5 MW a minute: power 100 -> 77.7 to 79.9 %, average coolant 580 -> 588 to 591 degF (304 -> 309 to 311 degC), temperature minus target 0 -> +14.5 to +17.4 degF
 *   (+8 to +10 degC), steam 825 -> 978 to 990 psi (5.69 -> 6.74 to 6.83 MPa). No alarm. Settled about 5 minutes after the press.
 *   80 to 90 MW: power 88.8 to 90.7 %, coolant 582.5 to 584.7 degF, +5.7 to +7.9 degF, steam about 893 psi (6.16 MPa). No alarm. In the range about 3 minutes after the press.
 *   100 to 75 MW brings two caution alarms, to 70 MW also a warning (coolant temperature high): 80 MW is the largest round step without one.
 *   Faster than 5 MW a minute (10, 20 and 200 tried) the steam dump opens and power stays near 92 %.
 *   AT 2 MW A MINUTE, the default since 2026-12-28, same seeds: 80 MW after 10 minutes, power 78.8 to 79.0 %, coolant 589 to 590 degF, +15.4 to +16.2 degF (peak +16.6), steam 983 psi;
 *   90 MW after 5: power 89.7 to 90.1 %, coolant 582 to 583 degF, +5.4 to +6.5 degF, steam 886 psi. No alarm. Settled 10.3 and 6.1 minutes after the presses.
 *   Rods 20 steps in at 80 MW: power back at 79 %, coolant 589 -> 584 degF. Rods 10 steps in at 90 MW: power back at 89 to 90 %, coolant 584 -> 581.5 degF.
 *   Rods at 90 MW, INSERT held at MED until the yellow goes out (about 47 s, 36 to 40 steps), seeds as above: power 89.5 -> 83.3 to 83.8 % -> back within 0.9 % of where
 *   it was two minutes after the rods stop; coolant 584 -> 574 to 575 degF; temperature minus target +7 -> -1.3 to -2.8 degF. No alarm, no trip; 60 steps, and FAST until -2 degF, neither.
 *   FAST held at 10x until -2 degF, seed 42: the low pressurizer pressure caution, no trip.
 *   So the goal is +/-3 degF (1.7 degC). Those runs stopped at the old board's yellow, 1.4 degF (0.8 degC); on the board of 1.13 the yellow of this lesson starts at the goal itself (ui/experiment_view.js NEAR).
 *   Two hours at 80 MW: coolant 589 -> 580 degF while xenon rises 100 -> 107 % of its full-power amount.
 *
 * SOURCES for what is said of real plants:
 *   steam pressure rises as the turbine's valves close, and in a load decrease the rods go in: NRC HRTD WAT 05, ML11216A094, Transient 5.02, points 2 and 10
 *     ("Steam pressure increases as the control valves close.")
 *   the temperature target follows turbine power and the rods return the temperature to it: NRC HRTD 8.1, ML11223A252, 8.1.4.3 ("returns Tavg to Tref after a transient")
 *   warmer water, less reactivity: DOE-HDBK-1019/2-93, NP-03 p. 21 ("an increase in moderator temperature will cause a decrease in the reactivity of the core"); fuel, p. 26
 *   what a coolant above its target is closer to: Ginna Technical Specification Bases, ML20339A221, B 3.4.1 ("A higher average temperature will cause the core to
 *     approach DNB limits"; "It is assumed that nominal Tavg is maintained within +/- 1.5 degF of the nominal Tavg"). DNB, departure from nucleate boiling, is the layer of steam. */
(function (g) {
  'use strict';
  var RD = g.RD = g.RD || {};
  RD.EXPERIMENTS = RD.EXPERIMENTS || {};
  var REWIND = 'Press Rewind on the chart and pick an earlier moment, or start the lesson again.';
  /* what the plant may be doing instead, on every step that waits for it */
  var OFF = [
    { when: [['scram', 1, 1]], text: 'The reactor is shut down, so the experiment cannot go on from here. ' + REWIND },
    { when: [['tripped', 1, 1]], text: 'The turbine has stopped, so the experiment cannot go on from here. ' + REWIND },
    { when: [['boronMoved', 4, 9999]], text: 'The boron has changed, and that changes the temperature too. ' + REWIND },
    { when: [['boronMoved', -9999, -4]], text: 'The boron has changed, and that changes the temperature too. ' + REWIND }
  ];
  var RODS_OFF = [
    { when: [['rodsMoved', 3, 999]], text: 'The control rods are at {now.rods} steps. They change the temperature too, so the experiment needs them back at {start.rods}.' },
    { when: [['rodsMoved', -999, -3]], text: 'The control rods are at {now.rods} steps. They change the temperature too, so the experiment needs them back at {start.rods}.' }
  ];
  RD.EXPERIMENTS.experiment_load = {
    id: 'experiment_load', plant_id: 'pwr2', initial_state: 'hot_full_power', number: 1,
    title: 'Who sets the power?', mins: 'About 8 minutes',
    desc: 'Lower the turbine\'s load, leave the control rods alone, and see what the reactor does.',
    steps: [
      { id: 'question', kind: 'choice', head: 'Question',
        text: [
          'The reactor is at full power. It heats water, called the coolant, under so much pressure that it does not boil. The coolant flows through the steam generator, gives its heat to a second, separate water, and returns to the reactor. The second water boils, and its steam drives the turbine, which makes 100 megawatts (MW) of electricity.',
          'You are about to lower the turbine to 80 MW, so it will take about a fifth less steam. The control rods, which slow the reactor when they go in, stay where they are.',
          '**What will the reactor\'s power do?**'],
        choices: [
          { id: 'stay', text: 'Stay at 100 %. The rods control the reactor, and they have not moved.' },
          { id: 'match', text: 'Fall to about 80 %, to match the turbine.' },
          { id: 'part', text: 'Fall part of the way. The rest of the heat goes into the coolant.' }],
        skip: 'Skip the guess', chosen: 'You expect: ' },

      { id: 'cut', kind: 'do', head: 'Try it',
        text: [
          '**Set Load to 80 MW.** Load is the electric power the turbine is asked to make. The box is outlined in the control panel. Type 80 and press Enter.',
          'The turbine lowers its load by 2 MW a minute, so this takes ten minutes. Press 10× under Time warp to pass them in about one minute.',
          'Watch these three readings while it happens. Rest the pointer on a name to see where it is.'],
        table: ['power', 'temp', 'steam'], from: 'start', keep: 'after', cols: ['Start', 'Now', 'Settled'],
        mark: [['load', [['load', 99.5, 100.5]]], ['speed', [['load', 79.5, 80.5], ['mwe', 82, 999], ['speed', 0, 5]]]],
        until: [['load', 79.5, 80.5], ['mwe', 78, 82], ['power', 76, 83], ['rodsMoved', -2, 2], ['boronMoved', -4, 4], ['scram', 0, 0], ['tripped', 0, 0]], hold: 60,
        met: 'The plant has settled, and time is back at 1×.',
        notes: OFF.concat(RODS_OFF, [
          { when: [['load', 99.5, 100.5]], text: 'Waiting for Load to be set to 80 MW.' },
          { when: [['load', 80.6, 999]], text: 'Load is set to {now.load}. The experiment needs 80 MW.' },
          { when: [['load', -1, 79.4]], text: 'Load is set to {now.load}. The experiment needs 80 MW.' },
          { when: [['dump', 2, 100]], text: 'The steam dump is open. It opens when load falls faster than 5 MW a minute, and the reactor makes its steam too. Press CLOSE under Steam dump, on the Secondary tab.' },
          { when: [['mwe', 82, 999]], text: 'The turbine is on its way to 80 MW.' },
          { when: [], text: 'The turbine has arrived. Waiting for the reactor to settle.' }]) },

      { id: 'why', kind: 'read', head: 'Why it happened', leadOf: 'question',
        lead: {
          stay: 'You expected the rods to hold the reactor at 100 %. They stayed at {start.rods} steps, but power fell to about {after.power}.',
          match: 'You expected power to match the turbine. It settled at about {after.power}, with the turbine at {after.mwe}, though nobody touched the reactor.',
          part: 'You expected the coolant to take up heat. It did, and got about {after-start.temp} hotter, but that cannot go on without end. Power fell to about {after.power}.',
          none: 'Power settled at about {after.power}, close to the turbine\'s {after.mwe}, and nobody touched the reactor.' },
        text: [],
        parts: [
          { mark: 'steam', enter: 'why1', text: 'The turbine took less steam, so [steam:steam pressure] rose from {start.steam} to about {why1.steam}. Steam at a higher pressure is hotter, so it took less heat from the coolant.' },
          { mark: 'cold', enter: 'why2', text: 'So the coolant went back to the reactor warmer. [cold:Cold leg] shows it: {start.cold} before, about {why2.cold} now.' },
          { mark: 'power', text: 'Warmer water is less dense, so it slows down fewer neutrons, the particles that split uranium atoms. Fast neutrons split far fewer atoms than slow ones, so [power:reactor power] fell.' },
          { mark: 'temp', text: 'Power and [temp:coolant temperature] settled when the reactor made only as much heat as the steam took away.' }],
        more: ['Why did the coolant have to get about {after-start.temp} hotter, and not just one degree? As power falls, the uranium fuel cools, and cooler fuel absorbs fewer neutrons without splitting. That pushes power back up. The coolant has to warm until the two effects cancel.'] },

      { id: 'cost', kind: 'read', head: 'What the yellow number means', mark: ['dref'], enter: 'look',
        text: [
          'Now look at [dref:ΔREF], above the reactor. It is the coolant temperature minus its target, and it says the coolant is about {look.dref} too hot. The target depends on the load: {start.target} at 100 MW, but only {look.target} at 80 MW. So the target went down while the coolant got hotter.',
          'Here yellow means more than {diff:1.7} from the target. Nothing is damaged here. But the hotter the coolant is, the closer it is to forming a layer of steam on the fuel, and steam carries heat away poorly. A power plant\'s safety studies count on the coolant being near its target if a fault happens.',
          'So after a change of load, operators or an automatic control move the rods until the temperature is back at its target. You will do that too, after one more change of load.'],
        more: ['Boron, a neutron absorber dissolved in the coolant, can do the same job more slowly. And if you left the plant at 80 MW for two hours, the temperature would fall about {diff:5} by itself. The cause is xenon, a gas that forms from split atoms and absorbs neutrons. It builds up for hours after power goes down.'] },

      { id: 'ask', kind: 'choice', head: 'Your turn', enter: 'goal',
        text: [
          'Your goal is to bring the reactor from about {goal.power} to 90 % and keep it there, without the rods and without boron.',
          '**What will the coolant temperature do on the way?**'],
        choices: [
          { id: 'rise', text: 'Rise. More power means more heat.' },
          { id: 'same', text: 'Stay the same. More heat goes in, and more is taken out.' },
          { id: 'fall', text: 'Fall. It rose when power went down.' }],
        skip: 'Skip the guess', chosen: 'You expect: ' },

      { id: 'goal', kind: 'do', head: 'Go to 90 %',
        text: ['**Bring the reactor to 90 % and keep it there.** Anything from 88 to 92 % counts. Leave the rods and the boron alone.'],
        table: ['power', 'temp', 'dref'], from: 'goal', keep: 'end', cols: ['Before', 'Now', 'Settled'],
        until: [['power', 88, 92], ['loadGap', -1.5, 1.5], ['rodsMoved', -2, 2], ['boronMoved', -4, 4], ['scram', 0, 0], ['tripped', 0, 0]], hold: 90,
        met: 'The plant has settled at the goal, and time is back at 1×.',
        help: ['Power came down because the turbine took less steam. It goes up when the turbine takes more.',
          'Set Load to 90 MW. The turbine needs five minutes to get there from 80, and the reactor follows it.'],
        notes: OFF.concat(RODS_OFF, [
          { when: [['power', 88, 92]], text: 'Power is in the range. Hold it there.' },
          { when: [], text: 'The goal is 88 to 92 %.' }]) },

      { id: 'cooler', kind: 'read', head: 'What the coolant did', leadOf: 'ask', leadIf: [['cooler', 1, 99]],
        lead: {
          rise: 'You expected the coolant to get hotter with more power. It got about {end-goal.temp} cooler.',
          same: 'You expected the coolant to stay at the same temperature. It got about {end-goal.temp} cooler.',
          fall: 'You expected the coolant to get cooler. It did, by about {end-goal.temp}, while the reactor makes more power than before.',
          none: 'The reactor makes more power than before, and its coolant is about {end-goal.temp} cooler.' },
        cases: [
          { when: [['end.load', 86, 94], ['cooler', 1, 99]], text: ['Each step ran the other way. The turbine took more steam, so steam pressure fell from {goal.steam} to {end.steam}, and the coolant went back to the reactor cooler. Cooler water is denser and slows more neutrons, so power rose until it matched the steam again.'] },
          { when: [['end.load', 86, 94]], text: ['Power is at about {end.power}, the turbine is at {end.mwe}, and nobody touched the reactor. It makes as much heat as the turbine\'s steam takes away, as it did at 80 MW.'] },
          { when: [], text: ['Power is at about {end.power} while the turbine makes {end.mwe}, so other steam is leaving the plant, through the steam dump or to the air. To the reactor it makes no difference where the steam goes. Its power follows all of it.'] }],
        text: [] },

      /* only while the coolant is far enough above its target to have something to correct */
      { id: 'rods', kind: 'do', head: 'Now the rods', enter: 'held', only: [['held.dref', 1.8, 99]], mark: ['dref'],
        text: [
          '[dref:ΔREF] is still yellow: the coolant is about {held.dref} above its target.',
          '**Move the control rods until ΔREF is within {diff:1.7} of zero.** Leave Load and the boron as they are.',
          'Watch what reactor power does while the rods move, and where it ends.'],
        table: ['power', 'temp', 'dref'], from: 'held', keep: 'done', low: 'low', cols: ['Before', 'Now', 'Settled'],
        until: [['dref', -1.7, 1.7], ['rodsQuiet', 100, 1e9], ['powerBack', -1.4, 1.4], ['loadMoved', -0.5, 0.5], ['boronMoved', -4, 4], ['scram', 0, 0], ['tripped', 0, 0]], hold: 20,
        met: 'The plant has settled, and time is back at 1×.',
        help: ['The coolant is too hot. Rods that go in absorb neutrons, so the reactor makes less heat for a while and the coolant cools.',
          'Hold INSERT until ΔREF reaches about {diff:2}, then let go. The coolant goes on cooling for a minute. If it ends too cool, press WITHDRAW for a few steps.'],
        notes: OFF.concat([
          { when: [['loadMoved', 0.6, 999]], text: 'Load has changed, and power follows it. Set Load back to {held.load} to see what the rods do.' },
          { when: [['loadMoved', -999, -0.6]], text: 'Load has changed, and power follows it. Set Load back to {held.load} to see what the rods do.' },
          { when: [['rodsQuiet', 0, 6]], text: 'The rods are moving. The coolant follows them about a minute later.' },
          { when: [['rodsQuiet', 0, 60]], text: 'Waiting for the coolant to follow the rods.' },
          { when: [['dref', 1.71, 999]], text: 'The coolant is still too hot for its target.' },
          { when: [['dref', -999, -1.71]], text: 'The coolant is now too cool for its target.' },
          { when: [], text: 'ΔREF is in the range. Waiting for the plant to settle.' }]) },

      { id: 'found', kind: 'end', head: 'What you found',
        cases: [
          { when: [['done.power', 0, 200], ['rodsIn', 1, 999]], text: [
            'Power was about {held.power}. It fell to about {low.power} while the rods went in, and then it came back to about {done.power}. The coolant did not come back: it is about {done-held.temp} cooler.',
            'Rods that go in absorb neutrons, so power falls at first. But the turbine still takes the same steam, so the coolant cools. Cooler coolant slows more neutrons, and that brings power back up until it matches the steam.'] },
          { when: [], text: ['At both loads the reactor settled where it made as much heat as the steam took away.'] }],
        text: ['**The turbine sets the power: the reactor follows the steam that is taken from it. The rods set the temperature.**'] }
    ]
  };
})(typeof window !== 'undefined' ? window : globalThis);
