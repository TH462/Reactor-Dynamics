/* experiment_load.js: "Who sets the power?", the words and conditions of one experiment. Nothing here runs: ui/experiment_runner.js holds the rules,
 * ui/experiment_view.js draws it. To change the text, change it here; test/run_experiment.js --text prints it as the player reads it.
 *
 * HOW A TEXT IS WRITTEN. One string per paragraph, **bold**. {now.power} is the reading now; {after.power} is the reading kept when that step's goal was
 * met; {after-start.temp} is the difference of the two printed numbers, without a sign. Kept: start (before the load was touched), after, goal, end.
 * Readings: power, temp, target, dref, steam, mwe, load, rods. Units come with the number and follow the player's setting.
 * A CONDITION is [reading, least, most]; a list of them must all hold. A step's `until` must hold for `hold` seconds of plant time. Of `notes` the first that
 * holds is shown over the keys. Neither ever changes the text above.
 *
 * MEASURED 2026-12-25, full stack, free-play lineup at full power, rods and boron untouched, seeds 1, 7, 42, 99, 777, 4242:
 *   100 to 80 MW at 5 MW a minute: power 100 -> 77.7 to 79.9 %, average coolant 580 -> 588 to 591 degF (304 -> 309 to 311 degC), temperature minus target 0 -> +14.5 to +17.4 degF
 *   (+8 to +10 degC), steam 825 -> 978 to 990 psi (5.69 -> 6.74 to 6.83 MPa). No alarm. Settled about 5 minutes after the press.
 *   80 to 90 MW: power 88.8 to 90.7 %, coolant 582.5 to 584.7 degF, +5.7 to +7.9 degF, steam about 893 psi (6.16 MPa). No alarm. In the range about 3 minutes after the press.
 *   100 to 75 MW brings two caution alarms, to 70 MW also a warning (coolant temperature high): 80 MW is the largest round step without one.
 *   Faster than 5 MW a minute (10, 20 and 200 tried) the steam dump opens and power stays near 92 %.
 *   Rods 20 steps in at 80 MW: power back at 79 %, coolant 589 -> 584 degF. Rods 10 steps in at 90 MW: power back at 89 to 90 %, coolant 584 -> 581.5 degF.
 *   Two hours at 80 MW: coolant 589 -> 580 degF while xenon rises 100 -> 107 % of its full-power amount.
 *
 * SOURCES for what is said of real plants:
 *   steam pressure rises as the turbine's valves close, and in a load decrease the rods go in: NRC HRTD WAT 05, ML11216A094, Transient 5.02, points 2 and 10
 *     ("Steam pressure increases as the control valves close.")
 *   the temperature target follows turbine power and the rods return the temperature to it: NRC HRTD 8.1, ML11223A252, 8.1.4.3 ("returns Tavg to Tref after a transient")
 *   warmer water, less reactivity: DOE-HDBK-1019/2-93, NP-03 p. 21 ("an increase in moderator temperature will cause a decrease in the reactivity of the core"); fuel, p. 26 */
(function (g) {
  'use strict';
  var RD = g.RD = g.RD || {};
  RD.EXPERIMENTS = RD.EXPERIMENTS || {};
  var REWIND = 'Press Rewind on the chart and pick an earlier moment, or start the lesson again.';
  /* what the plant may be doing instead, on every step that waits for it */
  var OFF = [
    { when: [['scram', 1, 1]], text: 'The reactor is shut down, so the experiment cannot go on from here. ' + REWIND },
    { when: [['tripped', 1, 1]], text: 'The turbine has stopped, so the experiment cannot go on from here. ' + REWIND },
    { when: [['rodsMoved', 3, 999]], text: 'The control rods are at {now.rods} steps. They change the temperature too, so the experiment needs them back at {start.rods}.' },
    { when: [['rodsMoved', -999, -3]], text: 'The control rods are at {now.rods} steps. They change the temperature too, so the experiment needs them back at {start.rods}.' },
    { when: [['boronMoved', 4, 9999]], text: 'The boron has changed, and that changes the temperature too. ' + REWIND },
    { when: [['boronMoved', -9999, -4]], text: 'The boron has changed, and that changes the temperature too. ' + REWIND }
  ];
  RD.EXPERIMENTS.experiment_load = {
    id: 'experiment_load', plant_id: 'pwr2', initial_state: 'hot_full_power', number: 1,
    title: 'Who sets the power?', mins: 'About 6 minutes',
    desc: 'Lower the turbine\'s load, leave the control rods alone, and see what the reactor does.',
    steps: [
      { id: 'question', kind: 'choice', head: 'Question',
        text: [
          'The reactor is at full power. Its heat turns water into steam, and the steam drives the turbine, which makes 100 megawatts (MW) of electricity.',
          'You are about to lower the turbine to 80 MW, so it will take about a fifth less steam. The control rods stay where they are, and so does the boron, the neutron absorber dissolved in the reactor\'s water.',
          '**What will the reactor\'s power do?**'],
        choices: [
          { id: 'stay', text: 'Stay at 100 %. The rods control the reactor, and they have not moved.' },
          { id: 'match', text: 'Fall to about 80 %, to match the turbine.' },
          { id: 'part', text: 'Fall part of the way. The rest of the heat stays in the water, which gets hotter.' }],
        skip: 'Skip the guess', chosen: 'You expect: ' },

      { id: 'cut', kind: 'do', head: 'Try it',
        text: [
          '**Set Load to 80 MW.** The box is in the control panel, under Control rods. Type 80 and press Enter.',
          'The turbine lowers its load by 5 MW a minute, so this takes four minutes. Press 10× under Time warp to pass them in less than half a minute.',
          'Watch these three readings while it happens. Rest the pointer on a name to see where it is.'],
        table: ['power', 'temp', 'steam'], from: 'start', keep: 'after', cols: ['Start', 'Now', 'Settled'],
        mark: ['load'], markWhile: [['load', 99.5, 100.5]],
        until: [['load', 79.5, 80.5], ['mwe', 78, 82], ['power', 76, 83], ['rodsMoved', -2, 2], ['boronMoved', -4, 4], ['scram', 0, 0], ['tripped', 0, 0]], hold: 60,
        met: 'The plant has settled, and time is back at 1×. Compare the two columns, then press Continue.',
        notes: OFF.concat([
          { when: [['load', 99.5, 100.5]], text: 'Waiting for Load to be set to 80 MW.' },
          { when: [['load', 80.6, 999]], text: 'Load is set to {now.load}. The experiment needs 80 MW.' },
          { when: [['load', -1, 79.4]], text: 'Load is set to {now.load}. The experiment needs 80 MW.' },
          { when: [['dump', 2, 100]], text: 'The steam dump is open. It opens when load falls faster than 5 MW a minute, and the reactor makes its steam too. Press CLOSE under Steam dump, on the Secondary tab.' },
          { when: [['mwe', 82, 999]], text: 'The turbine is on its way to 80 MW.' },
          { when: [], text: 'The turbine has arrived. Waiting for the reactor to settle.' }]) },

      { id: 'why', kind: 'read', head: 'Why it happened',
        lead: {
          stay: 'You expected the rods to hold the reactor at 100 %. They stayed at {start.rods} steps, and power still fell to {after.power}.',
          match: 'You expected power to match the turbine. It settled at {after.power}, with the turbine at {after.mwe}. What is left to explain is what brought it down, because nobody touched the reactor.',
          part: 'You expected the water to take up part of the heat. It did get {after-start.temp} hotter, but that did not stop the fall: power settled at {after.power}, close to the turbine\'s {after.mwe}.',
          none: 'Power settled at {after.power}, close to the turbine\'s {after.mwe}, and nobody touched the reactor.' },
        text: ['When the turbine took less steam, steam pressure rose from {start.steam} to {after.steam}. Steam at a higher pressure is also hotter, so the steam generator drew less heat out of the reactor\'s water, and that water came back to the reactor warmer. Warmer water is less dense, and that matters because the water does more than carry heat. It slows down neutrons, the particles that split uranium atoms, and slow neutrons split far more atoms than fast ones. Less dense water slows fewer of them, so fewer atoms split and power fell. It went on falling until the reactor made only as much heat as the steam took away. From then on the water got no warmer, and power stayed where it was.'],
        more: ['Why did the water have to get {after-start.temp} hotter, and not just one degree? As power falls, the uranium fuel cools, and cooler fuel absorbs fewer neutrons without splitting. That pushes power back up. The water has to warm until the two effects cancel:', 'effect of warmer water + effect of cooler fuel = 0'] },

      { id: 'cost', kind: 'read', head: 'What it costs', mark: ['dref'],
        text: [
          'Now look at ΔREF, beside the rod keys. When the plant settled it read {after.dref}, and it is yellow. ΔREF is the coolant temperature minus its target, and the target depends on the load: {start.target} at 100 MW, but only {after.target} at 80 MW. So the target went down while the water got hotter.',
          'This is why a power plant does not leave the rods alone after a change of load. Operators, or an automatic control, move the rods in until the temperature is back at its target. The rods do not settle the power here. The turbine still does that. They settle how hot the water is while the reactor makes that power.'],
        more: ['Boron does the same job, more slowly. And if you left the plant at 80 MW for two hours, the temperature would fall about {delta5C} by itself. The cause is xenon, a gas that forms from split atoms and absorbs neutrons. It builds up for hours after power goes down.'] },

      { id: 'goal', kind: 'do', head: 'Your turn',
        text: [
          '**Bring the reactor to 90 % and hold it there for 90 seconds of plant time.** Anything from 88 to 92 % counts. Leave the rods and the boron alone.',
          'Before you start, decide what the coolant temperature will do: rise, fall or stay.'],
        table: ['power', 'temp', 'dref'], from: 'goal', enter: 'goal', keep: 'end', cols: ['Before', 'Now', 'Settled'],
        until: [['power', 88, 92], ['loadGap', -1.5, 1.5], ['rodsMoved', -2, 2], ['boronMoved', -4, 4], ['scram', 0, 0], ['tripped', 0, 0]], hold: 90,
        met: 'You held it, and time is back at 1×. Compare the two columns, then press Continue.',
        help: ['Power came down because the turbine took less steam. Which control sets how much steam the turbine takes?',
          'Set Load to 90 MW. The turbine needs two minutes to get there from 80, and the reactor follows it.'],
        notes: OFF.concat([
          { when: [['power', 88, 92]], text: 'Power is in the range. Hold it there.' },
          { when: [], text: 'The goal is 88 to 92 %.' }]) },

      { id: 'found', kind: 'end', head: 'What you found',
        cases: [
          { when: [['end.load', 86, 94], ['cooler', 1, 99]], text: ['Power is at {end.power}, and you never touched the reactor. This time each step ran the other way. The turbine took more steam, so steam pressure fell from {goal.steam} to {end.steam} and the water came back to the reactor cooler. Cooler water is denser and slows more neutrons, so power rose until it matched the steam again. The reactor now makes more power than before, and its water is {end-goal.temp} cooler. ΔREF went from {goal.dref} to {end.dref}, because the water cooled while its target rose with the load.'] },
          { when: [['end.load', 86, 94]], text: ['Power is at {end.power}, the turbine is at {end.mwe}, and you never touched the reactor. It made as much heat as the turbine\'s steam took away, as it did at 80 MW.'] },
          { when: [], text: ['Power is at {end.power} while the turbine makes {end.mwe}, so other steam is leaving the plant, through the steam dump or to the air. To the reactor it makes no difference where the steam goes. Its power follows all of it.'] }],
        text: [
          '**The reactor\'s power follows the steam that is taken from it, and the temperature of the water is what changes to make that happen.**',
          'One more to try: push the control rods in by 10 steps and leave the load where it is. Which reading comes back to where it was, power or temperature?'] }
    ]
  };
})(typeof window !== 'undefined' ? window : globalThis);
