/*
 * opener_pwr2_hfp.js — the FULL-POWER OPENER for the PWR (engine pwr2), issue #811.
 *
 * WHAT AN OPENER IS. A short, optional instructor chat offered on the default Instructor tab
 * when the player sits at one starting condition with nothing else loaded. It reads like a
 * message thread from an instructor: it says what the board is doing, asks for one control at
 * a time, highlights it, and runs the clock faster between moves — saying so every time
 * (OWNER, 2026-09-28: "should control time warp and be transparent about it", "should not be
 * wordy", "target 5 minutes … end with a SCRAM").
 *
 * ONE FILE PER STARTING CONDITION. Openers live in `RD.OPENERS`, NOT `RD.SCENARIOS`: they are
 * not missions (no campaign slot, no flag row per item, no mission-window card), and the
 * scenario gates walk RD.SCENARIOS. The UI offers the opener whose `plant_id` and
 * `initial_state` match the running plant, so a second opener is another file like this one.
 *
 * THE PLANT IS THE FREE-PLAY PLANT. `start_opener` (simulation_service.js) resets to
 * `initial_state` WITH the free-play automation lineup — unlike `start_scenario`, which starts
 * from a clean board (`noDefaults`). The opener teaches the plant the player gets.
 *
 * GRADING. Every ask advances on the EFFECT reaching the board (mwe_output, power_range,
 * pzr_spray_flow, the spray AUTO light, the trip), never on a timer alone. Every ask also has
 * an inaction branch where the instructor does it for the player and says so — no silent
 * strand. Watch beats fall through on a time limit so a player who did less than asked still
 * moves on; their text is written to be true on both routes.
 *
 * NUMBERS. Measured full stack, `test/run_opener.js` (typical, mistake and hands-off routes).
 * US units only (checklists carry no SI — OWNER RULING 2026-09-06; applied here too).
 */
;(function (RD) {
  'use strict';

  function say(learning, industry) { return { speaker: 'instr', learning: learning, industry: industry }; }
  // A line that POINTS at board components: outlined briefly when the line appears (#811).
  function sayAt(point, learning, industry) { var l = say(learning, industry); l.point = point; return l; }
  function inst(id, dir, v) { return { type: 'instrument', instrument: id, direction: dir, value: v }; }
  function delay(s) { return { type: 'delay', value: s }; }
  function did(command, params) { return { type: 'operator_action', command: command, params: params }; }

  // Rods OUT this far past where they sat at the ask = the wrong way (see o4_wrong). Held at MED
  // the bank moves ~23 steps per 30 s at 1x (QA pass, headless Edge), so this is ~6 s of holding OUT.
  var WRONG_WAY_STEPS = 5;
  // ...and the ask is met only once the bank is actually IN 30 steps from where it stood when the line
  // was said (the text says "about 40"; 30 is the floor of 'did it', the help tiers below start at 15).
  // MEASURED (reviewer, head a7b1ba6f, steps 3): met at 13-16 steps in, power then held ~90 % with the
  // dump 35-40 % open, so "power drops toward the load" in o5 was barely true. The power < 90 test is
  // kept as a cheap guard on the boundary case (a bank already IN at the ask); it is not what grades.
  // Measured on the 90 MWe route: power is already 89.0 % at the ask, so "power < 90 and a
  // release" alone accepted the release of an OUT hold and moved on to "Rods in means fewer
  // neutrons" over a bank that had gone out.
  var IN_SINCE_ASK = { type: 'rod_travel', group_id: 'control_rods', direction: 'in', steps: 30 };
  // ...and no hold may still be in progress. A release EARLIER in the ask (a 3 s probe hold) stays in
  // the action memory, so without this a second, longer hold was accepted mid-hold the moment power
  // crossed 90 % (#811 layman pass, measured: the 5x watch at +115.4 s and the spray ask at +145.4 s,
  // both with INSERT still held). Every ask's inaction exit is `quiet` for the same player: the help
  // waits for the player to stop touching controls, never overtakes a hold.
  var NO_HOLD = { type: 'no_hold' };

  /* HELP SOONER (#811, OWNER RULING 2026-10-09, "do 1,2" — approving "a 'Show me' chat button that
   * does the step for the player, plus help after ~30 s regardless of fiddling, not 90 s quiet").
   * MEASURED before it (live telemetry, 30 days to 2026-10-09, 29 opener sessions): the help beats
   * fired 0 times — `quiet` restarted the window on every click, so a player clicking around never
   * got it — and ~5 players closed the tab on the load ask at 54-93 s.
   *
   * Every ask now carries SHOW_ME (a chat button, `ask_buttons`, rendered while the ask's branches
   * are watched) and a HELP exit `helpAfter(n)`: plain time since the ask, NOT restarted by clicks,
   * but still never under a held rod button (`no_hold`, see NO_HOLD above). THE WINDOW is the ask's
   * own READING time plus 30 s: the reading hold (pace: 'reading') keeps every branch shut until the
   * lines have been read, so 30 s from the ask itself would be ~15 s of real time on a two-line
   * ask. run_opener.js asserts each window minus its lines' reading time is 28..35 s.
   * Branch ORDER is the success rule: the success branch is listed first and an inaction exit is
   * always evaluated after every other branch, so a player who does the step in the same pass wins. */
  var SHOW_ME = [{ style: 'show_me', label_learning: 'Show me', label_industry: 'Show me' }];
  function showMe(help) { return { trigger: { type: 'manual', button: 'show_me' }, goto: help }; }
  function helpAfter(window, help) { return { trigger: { type: 'inaction', window: window, no_hold: true }, goto: help }; }

  /* THE ROD HELP COUNTS WHAT THE PLAYER ALREADY DID. A plain -40 on top of a partial insert overshoots
   * the text that follows. MEASURED (80 MWe, a -20 nudge at +38 s, help -40 at +46 s: 60 steps in):
   * o5_settled said "Power settles near 84 %" at 82.6 % and power went on to 78.3 % with the dump
   * shut by o6. So, by travel since the ask: 30+ steps in -> the player did it, no help, on to the
   * watch (power follows within seconds); 15-29 -> 20 more (o4_help_more); under 15 -> the full 40.
   * "Show me" with 15+ in also gives the 20. Every `all` below sits AFTER the success branch, and
   * names the travel FIRST: `all` stops at its first false term, and the travel's baseline is taken
   * on the first pass that evaluates it (instructor_layer.js rod_travel), which must be the ask's. */
  function inSince(n) { return { type: 'rod_travel', group_id: 'control_rods', direction: 'in', steps: n }; }
  function rodHelp(window) {
    var wait = { type: 'inaction', window: window, no_hold: true };
    return [
      { trigger: { type: 'all', triggers: [inSince(15), { type: 'manual', button: 'show_me' }] }, goto: 'o4_help_more' },
      showMe('o4_help'),
      { trigger: { type: 'all', triggers: [inSince(30), wait] }, goto: 'o5_rods_watch' },
      { trigger: { type: 'all', triggers: [inSince(15), wait] }, goto: 'o4_help_more' },
      helpAfter(window, 'o4_help'),
    ];
  }

  /* BOARD SCOPE AND POINTERS (#811, OWNER RULING 2026-09-28: "we use dimming to isolate the part
   * of the board we are focusing on and only use the outline as a pointer to briefly show what the
   * instructor is describing"). A beat's `scope` names board REGIONS (pwr_board_wiring.js
   * FOCUS_REGIONS) plus any single items; everything else is dimmed, and the beat's highlighted
   * control is always lit. Sticky until a beat sets another; `scope: null` is the whole board. Only
   * a beat changes it — an alarm or a trip does not (OWNER RULING 2026-09-28: "we should give the
   * instructor exclusive control"); the early-trip `watch` below is the worked example of content
   * lifting it on the unexpected. A line's `point` (sayAt) is the brief outline. */
  var LOAD_SCOPE = ['secondary', 'pressurizer', 'Reactor Power', 'Tavg'];
  var RODS_SCOPE = ['primary', 'rods'];
  var SPRAY_SCOPE = ['pressurizer'];

  RD.OPENERS = RD.OPENERS || {};
  RD.OPENERS.opener_pwr2_hfp = {
    id: 'opener_pwr2_hfp',
    title: 'Full-power opener',
    offer: 'New here? A 5-minute guided look at the plant: cut load, move rods, move pressure, trip the reactor.',
    plant_id: 'pwr2',
    initial_state: 'hot_full_power',
    chat: true,
    chat_clock: 'elapsed',
    // READING CADENCE (#811, OWNER 2026-09-28: "the cadence is a little fast"): every line owes
    // 0.3 s a word + 2.5 s of WALL time before the next line or beat (InstructorLayer.readingSeconds).
    pace: 'reading',

    /* THE UNEXPECTED TRIP (#811, OWNER RULING 2026-09-28). A trip before the SCRAM ask — the player
     * pressing SCRAM early, or a protection trip — jumps to ox_trip_early, which lifts the scope
     * (the whole board back) and says so, then carries on into the trip explanation: o11's figures
     * are a property of any trip from power, not of the planned one. Disarmed once o10 fires. */
    watch: [
      { id: 'w_early_trip', trigger: { type: 'scram' }, goto: 'ox_trip_early', until: 'o10_scram' },
    ],

    beats: [
      { id: 'o0_hello',
        trigger: { type: 'time', value: 0.5 },
        speed: 1,
        highlight: { control_label: 'Plant Pressure' },
        dialogue: [
          say('Fresh start at full power. I\'ll show you a few cause-and-effect moves, about five minutes. Press End anytime to stop.',
              'Plant reset to 100 % power for a five-minute familiarization. End terminates it at any time.'),
          say('Right now: reactor 100 %, generator 100 MW, pressure 2235 psi, Avg Coolant Temperature (Tavg) 580 °F. Everything is steady.',
              'Initial conditions: 100 % power, 100 MW, RCS 2235 psi, Tavg 580 °F, steady state.'),
        ],
        advance: 'wait_for_trigger' },

      // ---------------------------------------------------------------- 1. load cut
      { id: 'o1_load',
        trigger: { type: 'manual' },
        chat_button: { style: 'ack', label_learning: 'Ready', label_industry: 'Ready' },
        speed: 1,
        highlight: { control_label: 'Turbine Load' },
        scope: LOAD_SCOPE,
        trend: ['tavg', 'pressure', 'dump', 'power'],
        dialogue: [
          sayAt('Turbine and Generator', 'First move: set Turbine Load to 80 MW. That asks the turbine for less steam.',
              'Reduce turbine load to 80 MW.'),
          say('I put Tavg, Pressure, Steam Dump and Power on the strip chart so you can watch.',
              'Strip chart: Tavg, Pressure, Steam Dump, Power.'),
        ],
        ask_buttons: SHOW_ME,
        branches: [
          /* #959: LOAD walks at the turbine card's RATE (2 MW a plant-minute since 2026-12-28, 5 before), so OUTPUT leaves 100
           * within seconds but takes 10 plant-minutes to reach 80; the watch starts on the first megawatt, not the fourth. */
          { trigger: inst('mwe_output', 'below', 99), goto: 'o2_watch' },
          showMe('o1_help'),
          helpAfter(44, 'o1_help'),                  // lines read 14.3 s, + 30
        ] },
      { id: 'o1_help',
        trigger: delay(0),
        commands: [{ action: 'set_load_target', mwe: 80 }],
        dialogue: [say('I\'ll set it to 80 MW for you so we keep moving.', 'Instructor setting turbine load to 80 MW.')],
        advance: 'wait_for_trigger' },
      { id: 'o2_watch',
        trigger: delay(1),
        speed: 10,   /* 5 until 2026-12-28: at 2 MW a minute the same rise takes 2.5 times the plant time (delay 225, was 90). About 23 real seconds, as before */
        highlight: { control_label: 'Tavg' },
        dialogue: [
          say('Clock to 10× so this moves along. Less steam leaves, so the primary heats up. Watch Tavg climb.',
              'Clock 10×. Steam demand reduced; RCS heating up. Monitor Tavg.'),
        ],
        // Two endings, because the plant has two. Since #959 a cut walks at the turbine card's RATE: at the default
        // 2 MW/min, and up to 5, the steam dump never arms and the reactor follows by itself (o3_small, the route the board defaults to);
        // a player who raised RATE first gets the loss-of-load dump (o3_dump). The text must be true on the route taken.
        branches: [
          { trigger: { type: 'all', triggers: [inst('steam_dump_valve', 'above', 15), delay(15)] }, goto: 'o3_dump' },
          { trigger: inst('mwe_output', 'below', 81), goto: 'o3_small' },   /* the walk's end, for a player who raised RATE to 5 */
          { trigger: delay(225), goto: 'o3_small' },
        ] },
      { id: 'o3_small',
        trigger: delay(0),
        highlight: { control_label: 'Tavg' },
        dialogue: [
          sayAt('Pressurizer', 'Warmer water swelled into the pressurizer and raised pressure a little. The turbine unloads at 2 MW a minute, so the steam dump stays shut.',
              'Tavg up, pressure up about 10 psi; ramp load decrease at 2 %/min, below the C-7 arming rate, steam dumps not armed.'),
          say('Warmer water also trimmed reactor power a few percent by itself. That is moderator temperature feedback.',
              'Negative moderator temperature coefficient has reduced power several percent.'),
        ],
        branches: [{ trigger: delay(0), goto: 'o4_rods' }] },
      { id: 'o3_dump',
        trigger: delay(0),
        highlight: { control_label: 'Steam Dump' },
        dialogue: [
          sayAt('Steam Dump Opening', 'Warmer water swelled into the pressurizer and pushed pressure up. The steam dump opened; its % is the number right of its valve.',
              'Tavg and pressure up; steam dump open, position on the DUMP tag right of the dump valve.'),
          say('Warmer water also trimmed reactor power a few percent by itself. That is moderator temperature feedback.',
              'Negative moderator temperature coefficient has reduced power several percent.'),
        ],
        advance: 'wait_for_trigger' },

      // ---------------------------------------------------------------- 2. rods
      { id: 'o4_rods',
        trigger: delay(40),
        speed: 1,
        highlight: { control_label: 'Control Bank' },
        scope: RODS_SCOPE,
        trend: ['power', 'rod_steps', 'tavg'],
        ask_buttons: SHOW_ME,
        dialogue: [
          sayAt('Reactor Vessel', 'Clock back to 1×. Your turn: press FAST, then hold INSERT under CONTROL about 35 seconds. Rods go in about 40 steps; watch power follow.',
              'Clock 1×. Select FAST rod speed; hold INSERT under CONTROL approximately 35 seconds, approximately 40 steps in. Monitor reactor power.'),
          say('The strip chart now shows Power, Control Rod Steps and Tavg.',
              'Strip chart: Power, Control Rod Steps, Tavg.'),
        ],
        // A board HOLD sends rod_start on press and rod_stop on release; a tap sends rod_nudge on
        // release. Grading on the RELEASE, not the press: measured in headless Edge (QA pass),
        // holding INSERT at the default (MED) speed at 1× moves ~23 steps in 30 s, and power
        // crosses 90 % mid-hold — on `rod_start` the 5× watch and the spray ask both fired while
        // the player was still holding the button.
        branches: [
          { trigger: { type: 'all', triggers: [inst('power_range', 'below', 90), IN_SINCE_ASK,
              { type: 'any', triggers: [did('rod_nudge'), did('rod_stop')] }, NO_HOLD] }, goto: 'o5_rods_watch' },
          { trigger: { type: 'rod_travel', group_id: 'control_rods', direction: 'out', steps: WRONG_WAY_STEPS }, goto: 'o4_wrong' },
        ].concat(rodHelp(46)) },                     // lines read 15.8 s, + 30
      // WITHDRAWN, NOT INSERTED (#811 QA: power 93.7 -> 98.2 %, bank to 627/627 and 120 s of silence
      // before the help beat). One line, then the same ask continues from here — its own inaction
      // exit, and no second wrong-way branch, so the line is said once.
      { id: 'o4_wrong',
        trigger: delay(0),
        highlight: { control_label: 'Control Bank' },
        ask_buttons: SHOW_ME,
        dialogue: [
          say('Those rods went out, the wrong way, so power rose. Drive Control Bank in instead.',
              'Rods withdrawn; power increasing. Insert control rods.'),
        ],
        branches: [
          { trigger: { type: 'all', triggers: [inst('power_range', 'below', 90), IN_SINCE_ASK,
              { type: 'any', triggers: [did('rod_nudge'), did('rod_stop')] }, NO_HOLD] }, goto: 'o5_rods_watch' },
        ].concat(rodHelp(37)) },                     // line read 7.0 s, + 30
      { id: 'o4_help',
        trigger: delay(0),
        commands: [{ action: 'rod_nudge', group_id: 'control_rods', steps: -40 }],
        dialogue: [say('I\'ll drive the rods in 40 steps for you.', 'Instructor inserting control rods 40 steps.')],
        advance: 'wait_for_trigger' },
      { id: 'o5_rods_watch',
        trigger: delay(1),
        speed: 5,
        highlight: { control_label: 'Tavg' },
        dialogue: [
          say('Clock to 5×. Rods in: power dips below the load, the water cools toward its target, then power climbs back to the load.',
              'Clock 5×. Power undershoots load; Tavg restoring toward program; power returns to match load.'),
        ],
        // #959 (MEASURED, shell, the 5 %/min walk to 80 MWe then 40 steps FAST at 235 s): power 81.0 -> 73.3 % at +20 s, back
        // to 78.1 % at +90 s and 79.1 % at +300 s; Tavg 588.9 -> 580.4 degF (Tref 573.5); dump 0.0 % throughout. Hence the
        // "dips ... climbs back" line, and o5_settled (a dump-open line) is no longer said on the default-RATE routes.
        // The settled-power line is said only where it is TRUE (#811 layman pass 2, OWNER RULING
        // 2026-09-28): power near 82 % with the steam dump still open. Measured: typical route
        // 83.2-84.8 % with the dump 15-24 % open through this watch (Tavg 7 °F over Tref); the
        // 90 MWe route never opens the dump (0.0 %), and hands-off is still at 93.5 % / 46 % as the
        // instructor's rods finish moving. Otherwise straight on to the spray ask, on the timing
        // the spray ask always had (dump under 30 % and 30 s, or 75 s).
        // #768 (owner ruling 2026-11-18, Doppler logarithmic in fuel temperature): the full-power
        // Doppler coefficient is weaker (-1.08 vs -1.39 pcm/°F), so the same 40 steps take power
        // further down. MEASURED, run_opener routes, seed 42, the same bank 566: typical 84.0-84.3 %
        // on the linear term, 81.7-82.1 % on the 1/T term (dump 8-15 %). The band moved with the
        // plant, 82-86 -> 80-84, and the line with it (84 -> 82).
        branches: [
          { trigger: { type: 'all', triggers: [delay(6), inst('power_range', 'above', 80), inst('power_range', 'below', 84),
              inst('steam_dump_valve', 'above', 5)] }, goto: 'o5_settled' },
          { trigger: { type: 'all', triggers: [inst('steam_dump_valve', 'below', 30), delay(30)] }, goto: 'o6_spray' },
          { trigger: delay(75), goto: 'o6_spray' },
        ] },
      // Measured on the typical route (80 MWe, 40 steps in): 15 more steps close the dump; Tavg
      // is still ~6 °F over Tref then, and ~2 °F at 30 more steps 100 s later (rod worth ~0.22 °F
      // a step at power). The text names no count: "more rods in" is the whole claim.
      { id: 'o5_settled',
        trigger: delay(0),
        highlight: { control_label: 'Tavg' },
        dialogue: [
          say('Power settles near 82 %: Tavg is still above its target, so the steam dump stays a little open. More rods in would close it.',
              'Power steady near 82 %; Tavg above program, steam dump partly open. Further rod insertion would close the dumps.'),
        ],
        // The 6 s already spent in o5 comes off the spray ask's 30 s / 75 s, so the watch is as long.
        branches: [
          { trigger: { type: 'all', triggers: [inst('steam_dump_valve', 'below', 30), delay(24)] }, goto: 'o6_spray' },
          { trigger: delay(69), goto: 'o6_spray' },
        ] },

      // ---------------------------------------------------------------- 3. pressure
      { id: 'o6_spray',
        trigger: delay(0),                            // timed by the o5 / o5_settled branches
        speed: 1,
        highlight: { control_label: 'Pressurizer Spray (PZR)' },
        scope: SPRAY_SCOPE,
        trend: ['pressure', 'spray'],
        dialogue: [
          sayAt('Pressurizer Spray (PZR)', 'Clock back to 1×. Now pressure. Put Pressurizer Spray in MANUAL, type 100 in its % box and press Enter.',
              'Clock 1×. Place pressurizer spray in manual; enter 100 % and confirm.'),
          say('The strip chart now shows Pressure and Spray.',
              'Strip chart: Pressure, PZR Spray.'),
        ],
        ask_buttons: SHOW_ME,
        branches: [
          { trigger: inst('pzr_spray_flow', 'above', 30), goto: 'o7_spray_watch' },
          showMe('o6_help'),
          helpAfter(43, 'o6_help'),                  // lines read 13.4 s, + 30
        ] },
      { id: 'o6_help',
        trigger: delay(0),
        commands: [{ action: 'set_spray', pct: 100 }],
        dialogue: [say('I\'ll open the spray for you.', 'Instructor opening pressurizer spray.')],
        advance: 'wait_for_trigger' },
      { id: 'o7_spray_watch',
        trigger: delay(1),
        highlight: { control_label: 'Plant Pressure' },
        dialogue: [
          sayAt('Pressurizer', 'Spray showers cooler water into the pressurizer\'s steam bubble. Steam condenses and pressure falls. Watch Primary Pressure.',
              'Spray condensing pressurizer steam; RCS (Primary) pressure decreasing.'),
        ],
        // "That's enough" on the Pressurizer Pressure Low ALARM, which the line names (#811 layman
        // pass 2): the old 2150 psi trigger sat a hundredth of a psi above the alarm's 2149.5 psi,
        // so on the hands-off route the line came 0.6 s before the alarm and on the 90 MWe route
        // 3.2 s. A spray closed early may never reach the alarm: then the plain ask, at 45 s.
        branches: [
          { trigger: { type: 'alarm', alarm_id: 'pzr_pressure_low' }, goto: 'o8_auto' },
          { trigger: delay(45), goto: 'o8_late' },
        ] },
      { id: 'o8_late',
        trigger: delay(0),
        highlight: { control_label: 'Pressurizer Spray (PZR)' },
        dialogue: [say('That\'s enough. Put the spray back in AUTO.', 'Return pressurizer spray to automatic.')],
        ask_buttons: SHOW_ME,
        branches: [
          { trigger: { type: 'control_state', field: 'spray_auto', direction: 'is_true' }, goto: 'o9_heaters' },
          showMe('o8_help'),
          helpAfter(35, 'o8_help'),                  // line read 4.9 s, + 30
        ] },
      { id: 'o8_auto',
        trigger: delay(0),
        highlight: { control_label: 'Pressurizer Spray (PZR)' },
        dialogue: [say('That\'s enough. Put the spray back in AUTO. The Pressurizer Pressure Low alarm is the pressure drop you just made.',
                       'Return pressurizer spray to automatic. PZR PRESS LO is the spray-induced pressure decrease.')],
        ask_buttons: SHOW_ME,
        branches: [
          { trigger: { type: 'control_state', field: 'spray_auto', direction: 'is_true' }, goto: 'o9_heaters' },
          showMe('o8_help'),
          helpAfter(39, 'o8_help'),                  // line read 8.5 s, + 30
        ] },
      { id: 'o8_help',
        trigger: delay(0),
        commands: [{ action: 'set_spray', auto: true }],
        dialogue: [say('I\'ve put the spray back in AUTO.', 'Instructor returned spray to automatic.')],
        advance: 'wait_for_trigger' },
      { id: 'o9_heaters',
        trigger: delay(1),
        speed: 5,
        highlight: { control_label: 'Pressurizer Heaters (PZR)' },
        dialogue: [
          say('Clock to 5×. Spray is back in AUTO. The heaters came on full when pressure fell, and slowly boil water to rebuild pressure.',
              'Clock 5×. Spray returned to AUTO; pressurizer heaters full on since the pressure fall, rebuilding pressure.'),
        ],
        advance: 'wait_for_trigger' },

      // ---------------------------------------------------------------- 4. trip
      // 80 s, not 40 (#768): o9 says the heaters "slowly" rebuild pressure, and on the hands-off
      // route (power 78.5-79 % on the 1/T Doppler plant) pressure sits flat for the first ~50 s
      // after the spray shuts. MEASURED o9 -> +40 s / +80 s, rise from the low: see run_opener's o10 check.
      { id: 'o10_scram',
        trigger: delay(80),
        speed: 1,
        highlight: { control_label: 'SCRAM' },
        scope: null,                                   // the whole board for the trip
        dialogue: [say('Clock back to 1×. Last move: trip the reactor. Press SCRAM, then press it again within 3 seconds to confirm.',
                       'Clock 1×. Manually trip the reactor: SCRAM, then SCRAM again within 3 seconds to confirm.')],
        ask_buttons: SHOW_ME,
        branches: [
          { trigger: { type: 'scram' }, goto: 'o11_trip' },
          showMe('o10_help'),
          helpAfter(39, 'o10_help'),                 // line read 8.5 s, + 30
        ] },
      { id: 'o10_help',
        trigger: delay(0),
        commands: [{ action: 'scram' }],
        dialogue: [say('I\'ll trip it for you.', 'Instructor tripping the reactor.')],
        advance: 'wait_for_trigger' },
      // Held 12 s after the trip so the figures are the settled ones. DECAY heat, not core heat
      // (QA pass, measured on all three routes at this beat): decay_heat_pct 5.0-5.2 %, while
      // core_heat_pct 7.0-7.3 % is decay PLUS the ~2 % fission the same line already names.
      { id: 'o11_trip',
        trigger: { type: 'all', triggers: [inst('power_range', 'below', 5), delay(12)] },
        highlight: { control_label: 'Tavg' },
        trend: ['power', 'decay', 'tavg'],
        dialogue: [
          say('All rods dropped. Neutron power fell to about 2 % in seconds, but the fuel still makes about 5 % of full heat from decay.',
              'Reactor tripped. Neutron power about 2 %; decay heat about 5 %.'),
          say('The strip chart now shows Power, Decay Heat and Tavg. Decay Heat falls slowly, over minutes; Power keeps falling toward zero.',
              'Strip chart: Power, Decay Heat, Tavg. Decay heat decreasing slowly over minutes; neutron power continuing toward zero.'),
        ],
        advance: 'wait_for_trigger' },
      // #872 (rc3): main feed chases the post-trip shrink, so Tavg now UNDERSHOOTS no-load and comes
      // back. MEASURED, run_opener, every route, o12 -> o13: low 549.1-550.1 °F (550.8 on the 60 s
      // carry-on) within 4-28 s of this line, end 551.2-552.0 °F; at o12 it reads 550.3-554.0 °F,
      // already under 552 on the prompt carry-on. Was "Tavg drops toward about 552 °F" (rc2: low
      // 550.8-552.0, late, at +75..+92 s; o12 552.8-556.3).
      { id: 'o12_settle',
        trigger: delay(5),
        speed: 5,
        highlight: { control_label: 'Steam Dump' },
        dialogue: [
          sayAt('Steam Dump Opening', 'Clock to 5×. The turbine tripped, so the steam dump takes the decay heat. Tavg dips just under 552 °F, then settles back near it.',
              'Clock 5×. Turbine tripped; steam dumps removing decay heat; Tavg settling near 552 °F.'),
          say('These alarms are expected after a trip; no need to acknowledge them. Cooldown Rate averages over minutes, so it stays high after Tavg levels off.',
              'Post-trip alarms expected; acknowledgement not required. RCS COOLDOWN RATE is damped over minutes and stays in after Tavg stabilizes.'),
        ],
        advance: 'wait_for_trigger' },
      { id: 'o13_end',
        trigger: delay(50),
        speed: 1,
        dialogue: [
          say('That\'s the loop: load, rods, pressure, trip. Clock back to 1×. The Walkthroughs tab goes deeper.',
              'Familiarization complete. Clock 1×. Walkthroughs cover the full procedures.'),
        ],
        level_complete: {
          title: 'Full-power opener',
          outcome_learning: 'Continue leaves you in free play on this tripped plant. Retry starts over at full power.',
          outcome_industry: 'Continue: free play from the tripped plant. Retry: restart at 100 % power.',
          actions: ['continue', 'retry'],
        },
        advance: 'end' },

      // Reached only through the scenario `watch` (a trip before o10). Lifts the scope and says so,
      // and takes the clock back to 1× (QA: an early SCRAM during a 5× watch left the trip
      // explanation running at 5×).
      { id: 'ox_trip_early',
        trigger: delay(0),
        speed: 1,
        scope: null,
        highlight: { control_label: 'Tavg' },
        /* RESTART OR CARRY ON (#811, OWNER RULING 2026-10-09, "do 1,2" — approving "on an early
         * trip, offer 'Restart the opener' instead of jumping straight to the trip ending").
         * MEASURED before it (live telemetry, 30 days): 6 of 29 opener sessions tripped early, 1 of
         * those 6 finished. `restart` is handled by the PAGE (ui/app.js: the same startOpener the
         * finish card's Retry uses — a fresh plant at full power, untripped, back at o0); it is
         * the primary button. Carry on goes to ox_trip_explain, NOT o11_trip: o11's "about 2 %" is
         * true only ~12-25 s after a trip (measured, early SCRAM at o1: 2.15 % at +15 s, 1.24 % at
         * +30, 0.55 % at +60), and a player may sit on this choice. The quiet exit carries on for a
         * player who touches nothing (no strand). */
        dialogue: [
          say("The reactor tripped before the planned trip step. Clock back to 1×, and I've brought the full board back.",
              'Reactor tripped before the planned manual trip. Clock 1×. Full board display restored.'),
          say('Restart the opener from full power, or carry on and I\'ll explain what the trip did.',
              'Restart the familiarization at 100 % power, or continue with the post-trip review.'),
        ],
        ask_buttons: [
          { style: 'restart', label_learning: 'Restart the opener', label_industry: 'Restart at 100 % power' },
          { style: 'carry_on', label_learning: 'Carry on', label_industry: 'Continue' },
        ],
        branches: [
          { trigger: { type: 'manual', button: 'carry_on' }, goto: 'ox_trip_explain' },
          { trigger: { type: 'inaction', window: 60, quiet: true }, goto: 'ox_trip_explain' },
        ] },

      // APPENDED, not inserted: telemetry files `opener_beat` as the INDEX in beats[], so every
      // earlier beat keeps its index. The early trip's own explanation, true at ANY time after the
      // trip (it names no number): o11's figures are a property of +12 s, not of "after a trip".
      // Then the same settle and finish as the planned trip.
      { id: 'ox_trip_explain',
        trigger: delay(0),
        highlight: { control_label: 'Tavg' },
        trend: ['power', 'decay', 'tavg'],
        dialogue: [
          say('All rods dropped, so neutron power fell fast and keeps falling toward zero. The fuel still makes decay heat, which falls slowly.',
              'Reactor tripped. Neutron power decreasing toward zero; decay heat decreasing slowly.'),
          say('The strip chart now shows Power, Decay Heat and Tavg. Decay Heat stays well above Power.',
              'Strip chart: Power, Decay Heat, Tavg. Decay heat remains well above neutron power.'),
        ],
        branches: [{ trigger: delay(5), goto: 'o12_settle' }] },

      // APPENDED (index-stable, as above). The rod help for a player already 15-29 steps in.
      { id: 'o4_help_more',
        trigger: delay(0),
        commands: [{ action: 'rod_nudge', group_id: 'control_rods', steps: -20 }],
        dialogue: [say('You have some rods in already. I\'ll drive them in 20 more steps for you.',
                       'Instructor inserting control rods a further 20 steps.')],
        branches: [{ trigger: delay(0), goto: 'o5_rods_watch' }] },
    ],
  };
})(globalThis.RD || (globalThis.RD = {}));
