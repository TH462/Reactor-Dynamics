/* RD.Procedures: a numbered procedure made from a walkthrough's own steps (owner, 2026-12-28: "I think the manual and walkthrough steps should essentially be the same. I see the walkthroughs as walking
 * the player through the steps in the manual."; "We should use the 1.1.1 format for steps"; "The beginning of a procedure could have prerequisites or conditions that have to be met").
 * No DOM and no plant here: ui/procedures_view.js draws it (the Procedures tab), markdown() writes it for the manual. The steps have ONE source, RD.MANUAL_PROCEDURES (ui/manual_procedures.js), and the
 * troubles one, RD.INSTRUCTOR_RULES. Nothing is copied here; test/run_procedures_tab.js goes red when a step is changed on one side only.
 *
 * build(id) -> { id, title, group, purpose, start: { kind, title, rows }, steps: [{ no, goal, tab, minutes, why, lines }], wrong: [{ no, goal, why, lines }], outcome }
 *   start.kind 'conditions' (1.1 ...: what has to be so before you begin) or 'signs' (an emergency begins with what the player sees; INDEX entry `signs`, none written yet)
 *   a line: { no, kind, t, hl }.  kind 'do' = to be done, in order;  'keep' = holds until the step is over (the walkthrough's Continuous action);  'if' = only when its words are true
 *
 * THE RULE: what a walkthrough step's entries become. The same for every walkthrough:
 *   text                          the goal, 2.n
 *   do, numbered                  a line, 2.n.m, in the same order
 *   stand                         a 'keep' line before the wait it belongs to (`band`)
 *   do with `when` (a rule)       an 'if' line. `pace`: an 'if' line that starts "Each time"
 *   any do with `written`         that text: the live line fills in a number, or leaves out a reading it was shown for
 *   do with `fix`                 an 'if' line: its first sentence says what is wrong, so "RATE does not read 5. Type 5 in it" becomes "If RATE does not read 5, type 5 in it". A `fix` that begins with
 *                                 "Then" goes on the line before it; a repair of an action that stands below it comes after that action.
 *   more_if                       an 'if' line at the end of the step, unless an entry under 3 begins with the same words
 *   left out                      a `fix` that asks for the same press on the same reading as a rule of its step, later in it; a `fix` whose trouble stands under 3 in the same words; a sentence about the clock or Rewind.
 *                                 "press Continue" is said "go on"
 *   under 3, "If something goes wrong": the shutdown rods and lost trip blocks, one entry each (`sd`, `block`); the Instructor's rules for this walkthrough that can happen in more than one step and are said again
 *                                 when the trouble comes back (`quiet_s`): a number typed wrong is no trouble of the plant, and neither is a gauge that reads wrong; the alarms the steps expect; a trip, unless the steps trip the reactor themselves.
 *                                 `troubles` in INDEX: rules that are said once and belong there too. An entry that cannot happen in every step carries the steps it belongs to (`span`)
 * What is left out of all nine is written down by name in test/run_procedures_tab.js (OMITTED). */
(function (G) {
  'use strict';
  var RD = G.RD = G.RD || {};
  var GROUPS = [['run', 'Running the plant'], ['systems', 'Systems'], ['alarms', 'Alarms'], ['emergency', 'Emergencies']];
  /* The words here are the new board's own (ui/board_tab_words.js does not go over them). `walk`: the walkthrough it is made from; `part`: that one's name in the Main Menu. `ready`: written. `also`: a condition the walkthrough only says in words, with the reading that shows it.
   * `own`: its walkthrough was ridden from plants that are not its own start and finished. `unmet`: what to do about a condition that does not hold, by its reading; the first whose `when` is true (of a list, any), or that has none; not where `unless` is true. `go`: other procedures, the first that fits now is offered */
  var OFF = [{ p: 'scrammed', op: '>', v: 0 }, { p: 'power_pct', op: '<', v: 1 }];   // either: after a trip Reactor power still reads a few percent for a while
  var TRIP = { p: 'scrammed', op: '>=', v: 1 }, COOLS = { when: TRIP, say: 'The reactor has just been shut down. Wait for Reactor power to read below 1 %.' };
  var RUNS = { p: 'power_pct', op: '>=', v: 1 };
  /* THE LIMITS, by riding each walkthrough from good and bad starts (full stack, 2026-12-28; the numbers: Diagnostic/TUNING_LOG.md, 2026-12-28-develop-u). MEASURED = a start on each side was ridden; CHOSEN = it lies between them */
  var INDEX = [
    { id: 'heatup', group: 'run', walk: 'pwr_heatup', part: 'Startup Part 1', title: 'Heat the plant up', desc: 'Cold Shutdown to Hot Standby', troubles: ['heatup.tanks_locked_out'], ready: true, own: true,
      also: [{ p: 'pump_flow_pct', op: '<', v: 50, text: 'Reactor coolant pumps off: Coolant flow below 50 %', says: 1 }],
      unmet: {
        tavg_c: [{ when: RUNS, unless: TRIP, say: 'The reactor is running, so the plant is hot already.', go: ['raise', 'hold', 'lower', 'shutdown'] }, { when: { p: 'tavg_c', op: '>', v: 278 }, say: 'The plant is already hot.', go: ['startup', 'cooldown'] }, { say: 'The plant is partly warm. Read the steps and begin at the first one that is not done yet.' }],
        pressure_mpa: [{ when: { p: 'tavg_c', op: '>', v: 95 }, say: '' }, { say: 'Heatup, cooldown tab: press OFF under HEATER and lower the pressure with SPRAY.', hl: ['Pressurizer Heater — Off'] }],
        power_pct: [{ say: '' }],
        pump_flow_pct: [{ when: { p: 'tavg_c', op: '>', v: 95 }, say: '' }, { say: 'They run already. Leave out 2.1.3 and 2.1.5.' }] } },
    { id: 'startup', group: 'run', walk: 'pwr_startup', part: 'Startup Part 2', title: 'Start the reactor', desc: 'Hot Standby to 10 % power', troubles: ['startup.turbine_tripped', 'startup.feed_too_late'], ready: true, own: true,
      also: [{ p: 'pump_flow_pct', op: '>', v: 90, text: 'Coolant pumps running: Coolant flow above 90 %', says: 1 }, { p: 'control_bank_steps', op: '<', v: 0.5, text: 'CONTROL reads 0 of 627', says: 2 }, { p: 'shutdown_bank_steps', op: '>', v: 614.5, text: 'SHUTDOWN reads 615 of 627 or more', says: 2 }, { p: 'mfw_isolated', op: '<', v: 0.5, text: 'RESTORE under SG FEED is dark' }, { p: 'xenon_pct_eq', op: '<', v: 20, text: 'Xenon below 20 % on the Indications tab' }],
      unmet: {
        power_pct: [COOLS, { say: 'The reactor is already running.', go: ['raise', 'lower', 'shutdown', 'hold'] }],
        tavg_c: [{ when: RUNS, say: '' }, { when: { p: 'tavg_c', op: '<', v: 278 }, say: 'The water is too cold. Heat it first.', go: ['heatup'] }, { say: 'The water is too hot. Startup tab: press AUTO under STEAM DUMP and wait.', hl: ['Steam Dump — Auto'] }],
        pressure_mpa: [{ when: { p: 'tavg_c', op: '<', v: 278 }, say: '' }, { say: 'Heatup, cooldown tab: type 2235 in SET PZR PRESSURE, press AUTO under HEATER and SPRAY, and wait.', hl: ['Pressure SP'] }],
        pump_flow_pct: [{ say: 'Heatup, cooldown tab: press ON under RCP.', hl: ['RCP — On'] }],
        control_bank_steps: [{ when: RUNS, say: '' }, { say: 'Hold INSERT under CONTROL until it reads 0.', hl: ['Insert'] }],
        shutdown_bank_steps: [{ when: TRIP, say: 'Press SCRAM once to reset it. Then press FAST, and WITHDRAW under SHUTDOWN once. Wait about 9 plant-minutes.', hl: ['SCRAM'] }, { say: 'Startup tab: press FAST, then WITHDRAW under SHUTDOWN once. Wait about 9 plant-minutes.', hl: ['Shutdown Bank — Withdraw'] }],
        mfw_isolated: [{ when: RUNS, say: '' }, { say: 'The plant shut main feed off after the trip. Press SCRAM once to reset it. Then, on the At power tab, press RESTORE under SG FEED.', hl: ['MFW Restore'] }],
        xenon_pct_eq: [{ when: RUNS, say: '' }, { say: 'The reactor ran not long ago, and xenon still absorbs neutrons. With 920 ppm of boron it does not start, or the rods end too far out to raise power afterwards. Wait until most of the xenon is gone, a little over two plant-days after full power.' }] } },
    { id: 'raise', group: 'run', walk: 'pwr_raise_power', part: 'Startup Part 3', title: 'Raise power', desc: '10 % to full power', ready: true, own: true,
      also: [{ p: 'boron_ppm', op: '>', v: 900, text: 'Boron above 900 ppm, the first number you type' }, { p: 'ir_high_blocked', op: '>', v: 0.5, text: 'IR HIGH FLUX reads BLOCKED', says: 2 }, { p: 'pr_low_setpoint_blocked', op: '>', v: 0.5, text: 'PR HIGH (LOW SETPT) reads BLOCKED', says: 2 }],
      unmet: {
        power_pct: [{ when: OFF, say: 'The reactor is shut down.', go: ['startup', 'heatup'] }, { say: 'Reactor power is too low.', go: ['startup'] }],
        mwe_output: [{ when: OFF, say: '' }, { say: 'The turbine makes no power yet. Startup tab: press LATCH, then type 10 in LOAD.', hl: ['Turbine — Latch'] }],
        control_bank_steps: [{ when: { p: 'mwe_output', op: '>=', v: 98.5 }, say: 'The plant is already at full power.', go: ['hold', 'lower'] }, { say: 'The rods are almost out, so they cannot warm the water any more. This procedure needs the rods deeper and more boron.' }],
        boron_ppm: [{ when: OFF, say: '' }, { when: { p: 'mwe_output', op: '>=', v: 98.5 }, say: '' }, { say: 'The numbers in the steps do not fit this plant. Typing 900 would add boron and shut the reactor down.' }],
        ir_high_blocked: [{ when: OFF, say: '' }, { say: 'Startup tab: press TRIP BLOCKS, then BLOCK on that row.', hl: ['Trip Blocks'] }],
        pr_low_setpoint_blocked: [{ when: OFF, say: '' }, { say: 'Startup tab: press TRIP BLOCKS, then BLOCK on that row.', hl: ['Trip Blocks'] }] } },
    { id: 'hold', group: 'run', walk: 'pwr_hold_power', part: 'Hold Full Power', title: 'Hold full power', desc: 'While xenon builds up', ready: true, own: true,
      unmet: {
        mwe_output: [{ when: OFF, say: 'The reactor is shut down.', go: ['startup', 'heatup'] }, { say: 'The plant is not at full power yet.', go: ['raise'] }],
        boron_ppm: [{ when: { p: 'mwe_output', op: '<', v: 98.5 }, say: '' }, { say: 'Xenon has settled on this plant, so there is nothing to make up for. Leave the plant as it is.', go: ['lower'] }] } },
    { id: 'lower', group: 'run', walk: 'pwr_lower_power', part: 'Shutdown Part 1', title: 'Lower power', desc: 'Full power to 15 MW', ready: true, own: true,   // MEASURED 2026-12-28, the walkthrough on plants not its own: xenon not settled at 915 ppm, after Raise power, rods 60 steps in, from 80 MW: finished. From 50 MW and 10 MW: tripped, its first stage raises the load to 75. Six hours after Raise power, left alone, the water at 500 °F: tripped. 75 MW and 560 °F are CHOSEN between the starts that finished (80 MW, 566 °F) and those that did not; the edge itself was not looked for
      also: [{ p: 'load_cmd_mwe', op: '>', v: 75.5, text: 'Load above 75 MW, the first stage' }, { p: 'tavg_c', op: '>', v: 293.33, text: 'Coolant temp above 560 °F' }, { p: 'feed_coupled', op: '>', v: 0, text: 'Main feed in AUTO' }],
      unmet: {
        power_pct: [{ when: OFF, say: 'The reactor is already shut down.', go: ['cooldown', 'heatup', 'startup'] }, { say: 'Reactor power is already low.', go: ['shutdown', 'startup'] }],
        mwe_output: [{ when: OFF, say: 'The turbine stopped with the reactor.' }, { say: 'The turbine makes no power yet. Load it first.', go: ['startup'] }],
        load_cmd_mwe: [{ when: OFF, say: '' }, { when: { p: 'load_cmd_mwe', op: '<', v: 17 }, say: 'The load is already down to 15 MW or less.', go: ['shutdown'] },
          { say: 'Skip the stages above your Load: type no Load higher than the one you have.' }],
        tavg_c: [{ when: OFF, say: '' }, { when: { p: 'load_cmd_mwe', op: '<', v: 75.5 }, say: 'Normal at this load.' }, { say: 'The water is too cool. Warm it first.', go: ['hold'] }],
        feed_coupled: [{ when: OFF, say: 'Main feed is not used while the reactor is shut down.' }, { say: 'At power tab: press AUTO under SG FEED.', hl: ['SG Feed AUTO'] }] } },
    { id: 'shutdown', group: 'run', walk: 'pwr_shutdown', part: 'Shutdown Part 2', title: 'Shut the reactor down', desc: '15 MW to Hot Standby', ready: true, own: true,
      unmet: { power_pct: [{ when: OFF, say: 'The reactor is already shut down.', go: ['cooldown', 'startup', 'heatup'] }, { when: { p: 'power_pct', op: '>', v: 30 }, say: 'Lower the power first.', go: ['lower'] }, { say: 'Reactor power is below 9 % already. You can shut the reactor down from here too.' }] } },
    { id: 'cooldown', group: 'run', walk: 'pwr_cooldown', part: 'Shutdown Part 3', title: 'Cool the plant down', desc: 'Hot Standby to Cold Shutdown', troubles: ['cooldown.blocks_released'], ready: true, own: true,
      also: [{ p: 'pump_flow_pct', op: '>', v: 90, text: 'Coolant pumps running: Coolant flow above 90 %', says: 1 }, { p: 'sg_level_pct', op: '>', v: 30, text: 'Water in the steam generator: Steam gen. level above 30 %', says: 1 }, { p: 'steam_dump_press_mode', op: '>', v: 0.5, text: 'STEAM DUMP in AUTO, holding Steam pressure', says: 2 }],
      unmet: {
        power_pct: [COOLS, { say: 'The reactor is still running.', go: ['shutdown', 'lower'] }],
        tavg_c: [{ when: RUNS, say: '' }, { when: { p: 'tavg_c', op: '<', v: 95 }, say: 'The plant is already cold.', go: ['heatup'] }, { when: { p: 'tavg_c', op: '<', v: 278 }, say: 'The plant is partly cooled. Read the steps and begin at the first one that is not done yet.' }, { say: 'The water is still too hot. Startup tab: press AUTO under STEAM DUMP and wait.', hl: ['Steam Dump — Auto'] }],
        pump_flow_pct: [{ when: { p: 'tavg_c', op: '<', v: 278 }, say: '' }, { say: 'Heatup, cooldown tab: press ON under RCP.', hl: ['RCP — On'] }],
        sg_level_pct: [{ say: 'Startup tab: press AUTO under AUX FEED WATER and wait.', hl: ['AFW — Auto'] }],
        steam_dump_press_mode: [{ when: RUNS, say: '' }, { when: { p: 'tavg_c', op: '<', v: 278 }, say: '' }, { say: 'Startup tab: press AUTO under STEAM DUMP, even if it is already green. After a trip it still holds Coolant temp until you press it.', hl: ['Steam Dump — Auto'] }] } },
    { id: 'xenon', group: 'run', title: 'Start again after a trip', desc: 'With xenon in the core' },
    { id: 'pressure', group: 'systems', walk: 'pwr_pressure_control', part: 'Pressure Control', title: 'Control the pressure by hand', desc: 'Heaters and spray, then AUTO', ready: true, own: true,
      also: [{ p: 'mwe_output', op: '>', v: 98.5, text: 'Full load: Output 100 MW' }],
      unmet: {
        pressure_mpa: [{ when: { p: 'tavg_c', op: '<', v: 278 }, say: 'The plant is not hot.', go: ['heatup'] }, { say: 'At power tab: type 2235 in SET PZR PRESSURE, press AUTO under HEATER and SPRAY, and wait.', hl: ['Pressure SP'] }],
        pump_flow_pct: [{ say: 'Heatup, cooldown tab: press ON under RCP.', hl: ['RCP — On'] }],
        mwe_output: [{ say: 'The steps work here too, but Subcooling is higher than they say: it is 43 °F only at full load.' }] } },
    { id: 'sg_level', group: 'systems', walk: 'pwr_sg_level', part: 'Steam Generator Level', title: 'Control the steam generator level by hand', desc: 'Feed by hand, then AUTO', ready: true, own: true,
      unmet: {
        mwe_output: [{ when: OFF, say: 'The reactor is shut down.', go: ['startup', 'heatup'] }, { say: 'The feed numbers in the steps fit 50 MW. Bring the load there first.', go: ['raise', 'lower'] }],
        sg_level_pct: [{ when: OFF, say: '' }, { say: 'At power tab: press AUTO under SG FEED and wait for 65 %.', hl: ['SG Feed AUTO'] }] } },
    { id: 'boron', group: 'systems', title: 'Change the boron', desc: 'How much, and how long it takes' },
    { id: 'dump', group: 'systems', title: 'Use the steam dump', desc: 'Remove heat without the turbine' },
    { id: 'rhr', group: 'systems', title: 'Use the cooldown system (RHR)', desc: 'Remove heat from a cool plant' },
    { id: 'al_pzr', group: 'alarms', title: 'Low pressurizer level', desc: '' },
    { id: 'al_sg', group: 'alarms', title: 'Low steam generator level', desc: '' },
    { id: 'al_temp', group: 'alarms', title: 'High coolant temperature', desc: '' },
    { id: 'al_subcool', group: 'alarms', title: 'Low subcooling margin', desc: '' },
    { id: 'em_trip', group: 'emergency', title: 'After a reactor trip', desc: '' },
    { id: 'em_leak', group: 'emergency', title: 'Leak from the coolant loop', desc: '' },
    { id: 'em_tube', group: 'emergency', title: 'Leak in a steam generator tube', desc: '' },
    { id: 'em_steam', group: 'emergency', title: 'Steam line break', desc: '' },
    { id: 'em_feed', group: 'emergency', title: 'Main feed lost', desc: '' },
    { id: 'em_power', group: 'emergency', title: 'Electric power lost', desc: '' }
  ];
  function entry(id) { return INDEX.filter(function (e) { return e.id === id; })[0] || null; }
  function walk(e) { return e && e.walk && RD.MANUAL_PROCEDURES ? (RD.MANUAL_PROCEDURES.pwr2 || []).filter(function (p) { return p.id === e.walk; })[0] || null : null; }

  /* ---- words */
  var DOES = /^(?:Then |Now )?(?:Press|Type|Tap|Hold|Lower|Raise|Take|Open|Close|Set|Wait|Leave|Check|Read|Insert|Withdraw|Stop|Turn|Do not|On the|In the)\b/, LIVE = /\b(?:the clock|time warp|Rewind|at the speeds the steps give)\b/i;
  function low(s) { return /^(?:The|They|A|An|This|These|There|Then|On|In|If|When|Press|Type|Tap|Hold|Lower|Raise|Take|Open|Close|Set|Wait|Leave|Check|Read|Stop|Do)\b/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s; }
  function up(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function sentences(t) { return String(t).split(/(?<=[a-zA-Z)%°\d"][.!?])\s+(?=[A-Z\u0394"(])/); }
  function word(x) { return x && typeof x === 'object' ? x.learning : x || ''; }
  /* a walkthrough's words where they speak of the walkthrough: its step numbers, its name, the live card's own keys */
  function said(t) {
    t = String(t).replace(/\bpress Continue\b( when it lights)?/g, 'go on').split('\n').map(function (l) { return sentences(l).filter(function (s) { return !LIVE.test(s); }).join(' '); }).join('\n').replace(/\b([Ss])tep (\d+)\b/g, '$1tep 2.$2').replace(/\b([Ss])teps (\d+) (and|to) (\d+)\b/g, '$1teps 2.$2 $3 2.$4').replace(/\bnext walkthrough\b/g, 'next procedure').replace(/\b([Tt])his walkthrough\b/g, '$1his procedure');
    INDEX.forEach(function (e) { if (e.part && /Part \d/.test(e.part)) t = t.split(e.part).join('"' + e.title + '"'); }); return t;
  }
  /* "Startup tab: RATE reads above 2. Type 2 in it and press Enter." -> "Startup tab: if RATE reads above 2, type 2 in it and press Enter." */
  function ifLine(t) {
    var m = /^((?:[A-Z][a-z, ]+) tab: )/.exec(t), tab = m ? m[1] : '', S, i = 0, c, rest; t = t.slice(tab.length); if (/^(?:if|after|when)\b/i.test(t)) return tab + (tab ? low(t) : up(t));
    S = sentences(t); while (i < S.length && !DOES.test(S[i]) && !/^When\b/.test(S[i])) { if (/: [a-z]/.test(S[i])) { c = S[i].split(/: (?=[a-z])/); S.splice(i, 1, c[0] + '.', up(c.slice(1).join(': '))); } i++; }
    if (!i || i >= S.length) return tab + t;
    c = S.slice(0, i).map(function (s) { return low(s.replace(/[.!]$/, '')); }); rest = S.slice(i); rest[0] = rest[0].replace(/^On the ([^,.]+ tab), (.+)\.$/, '$2 on the $1.');
    return tab + (tab ? 'if ' : 'If ') + c.join(' and ') + (/^When\b/.test(rest[0]) ? ': ' : ', ') + low(rest[0]) + (rest.length > 1 ? ' ' + rest.slice(1).join(' ') : '');
  }
  function same(a, b) { return !!a && !!b && a.length > 0 && a.join('|') === b.join('|'); }
  function list(x) { return x ? [].concat(x) : []; }
  function covered(d, st) {   // the same press, later on the same reading
    var q = list(d.when)[0]; return !!q && d.n != null && st.do.some(function (r) { var w = list(r.when)[0]; return r !== d && !r.fix && w && r.n === d.n && same(r.hl, d.hl) && w.p === q.p && /^>/.test(w.op) === /^>/.test(q.op); });
  }
  /* the condition of a line in bare words: "If STEAM DUMP reads ARMED, it opens ..." and "STEAM DUMP reads ARMED." are the same trouble */
  function cond(t) { return sentences(t.replace(/^[A-Z][a-z, ]+ tab: /, ''))[0].split(', ')[0].toLowerCase().replace(/^if /, '').replace(/\b(?:the|a|an)\b/g, '').replace(/\b(?:reads|is|are)\b/g, '=').replace(/[^a-z0-9%=.]+/g, ' ').replace(/[. ]+$/, '').trim(); }
  function told(t, W3, n) { var c = cond(t); return W3.some(function (w) { if (w.span && (n < w.span[0] || n > w.span[1])) return false; var g = cond(w.goal); return g.indexOf(c) === 0 || c.indexOf(g) === 0; }); }
  function inSteps(s) { return s[0] === s[1] ? 'in step 2.' + s[0] : s[1] === s[0] + 1 ? 'in steps 2.' + s[0] + ' and 2.' + s[1] : 'in steps 2.' + s[0] + ' to 2.' + s[1]; }
  function rules(e) { var W = {}; return (RD.INSTRUCTOR_RULES || []).filter(function (r) { return r.leg === e.walk && r.steps && ((e.troubles || []).indexOf(r.id) >= 0 || r.quiet_s != null && r.steps[1] > r.steps[0]) && !/gauge_wrong$/.test(r.id) && !W[r.id] && (W[r.id] = 1); }).sort(function (a, b) { return b.priority - a.priority; }); }
  function hlOf(st, d) { if (d.hl) return d.hl; var a = st.accs && d.rows && st.accs[d.rows[0]]; return (a && a.hl) || st.hl || []; }

  function trouble(e, p) {
    var out = [], seen = {}, add = function (key, goal, lines, why, span) { var o = seen[key], a = span && span[0], b = span && span[1]; if (o) { if (o.span && span) o.span = [Math.min(o.span[0], a), Math.max(o.span[1], b)]; return; } out.push(seen[key] = { span: span || null, goal: goal.trim(), why: why || '', lines: lines.map(function (l) { return typeof l === 'string' ? { kind: 'do', t: l, hl: [] } : l; }) }); };
    p.steps.forEach(function (st, k) { (st.do || []).forEach(function (d) {
      if (!d.sd && !d.block) return; var t = ifLine(said(d.t)), tab = (/^([A-Z][a-z, ]+ tab: )/.exec(t) || [''])[0], m = /^(.*?), (press .*)$/.exec(t.slice(tab.length)); if (!m) return;
      var w = / and (can trip the reactor|they have to stay out)$/.exec(m[1]);   // the reason stands under the line, as with the other troubles
      add(d.sd ? 'sd' + list(d.when)[0].v : d.hl.join() + d.when[0].p, up(w ? m[1].slice(0, w.index) : m[1]), [{ kind: 'do', t: tab ? tab + m[2] : up(m[2]), hl: d.hl }], !w ? '' : /^can/.test(w[1]) ? (d.sd ? 'They' : 'It') + ' can trip the reactor.' : up(w[1]) + '.', [k + 1, k + 1]);
    }); });
    rules(e).forEach(function (r) { var q = sentences(said(word(r.say))); add(r.id, 'If ' + low(q[0].replace(/\.$/, '')), [].concat.apply([], r.next.map(function (n) { return said(n.written || n.say).split('\n').map(function (t) { var m = n.steps && /^([A-Z][a-z, ]+ tab: )?(.*)$/.exec(t), at = m && inSteps(n.steps); if (m) t = m[1] ? m[1] + at + ', ' + low(m[2]) : up(at) + ', ' + low(m[2]); return { kind: /\bif\b/i.test(t.split(',').slice(0, 3).join(',')) && /^(?:[A-Z][a-z, ]+ tab: )?(?:if|in steps? )/i.test(t) ? 'if' : 'do', t: t, hl: n.hl || [] }; }); })).filter(function (l, i, L) { return L.findIndex(function (x) { return x.t === l.t; }) === i; }), q.slice(1).concat(said(word(r.why))).join(' '), r.steps); });
    var N = function (a) { return '"' + (RD.CklShort && RD.CklShort.alarmName(a.id) || a.id) + '"'; };   // several alarms with one reason, as on the card: one entry
    p.steps.forEach(function (st, k) { RD.CklShort.alarmGroups(st.alarms || []).forEach(function (g) {
      var a = g[0], w = a.while, n = g.map(N); if (!a.why) return; var at = low(said(a.when || '')), on = /^on\b/.test(at); add('alarm ' + a.id, 'If the alarm' + (n[1] ? 's ' + n.slice(0, -1).join(', ') + ' or ' + n[n.length - 1] + (on ? ' are ' : ' come on ') : ' ' + n[0] + (on ? ' is ' : ' comes on ')) + at.replace(/^if /, 'and '), ['Leave ' + (n[1] ? 'them' : 'it') + ', ' + said(a.why) + (w && w.v > 0 ? ' This holds only while ' + (NAME[w.p] || w.p) + ' reads ' + (/>/.test(w.op) ? 'above ' : 'below ') + fmt(w.p, w.v) + '.' : '')], '', [k + 1, k + 1]);
    }); });
    var own = p.steps.some(function (st) { return (st.alarms || []).some(function (a) { return a.id === 'reactor_trip'; }); });   // the steps trip it themselves
    if (!p.trip_ok && !own) add('trip', 'If the reactor trips', ['Stop here. The steps above need a reactor that runs.']);
    out.forEach(function (w) { if (w.span && w.span[0] === 1 && w.span[1] === p.steps.length) w.span = null; }); return out;
  }

  function build(id) {
    var e = entry(id), p = walk(e); if (!p) return null; var W3 = trouble(e, p);
    var row = function (q) { return { text: q.text, check: { p: q.p, op: q.op, v: q.v, tol: q.tol } }; }, rows = e.signs || (p.precond || []).concat(e.also || []).map(row);
    var o = { id: id, walk: e.walk, title: e.title, group: e.group, purpose: said(p.purpose), from: p.from, outcome: said(p.outcome || ''),
      start: { kind: e.signs ? 'signs' : 'conditions', title: e.signs ? 'Signs' : 'Before you start', rows: rows.map(function (r, i) { return { no: '1.' + (i + 1), text: sentences(said(r.text))[0].replace(/\.$/, ''), check: r.check || null }; }) } };
    o.steps = p.steps.map(function (st, n) {
      var L = [], kept = false, no = '2.' + (n + 1), later = function (d) { return d.fix && !d.sd && !d.block && st.do.slice(st.do.indexOf(d) + 1).filter(function (x) { return !x.fix && !x.when && !x.pace && same(hlOf(st, x), d.hl); })[0]; }, push = function (kind, t, hl) { L.push({ kind: kind, t: t, hl: hl || [] }); }, keep = function () { if (st.stand && !kept) { kept = true; push('keep', said(st.stand.t), []); } };
      (st.do || []).filter(function (d) { return !later(d); }).reduce(function (A, d) { return A.concat(d, (st.do || []).filter(function (f) { return later(f) === d; })); }, []).forEach(function (d) {
        if (d.sd || d.block || d.fix && (covered(d, st) || told(said(d.t), W3, n + 1))) return; var t = said(d.written || d.t); if (!t) return;
        if (d.band) keep();
        if (d.pace) push('if', /^Wait\b/.test(t) ? 'Each time, ' + low(t) : t, []);
        else if (d.fix && d.written) push('if', t, d.hl);
        else if (d.fix && /^Then\b/.test(t) && L.length) L[L.length - 1].t += ' ' + t;
        else if (d.fix || d.when) push('if', ifLine(t), d.hl);
        else push('do', t, hlOf(st, d));
      });
      keep(); (st.more_if || []).forEach(function (m) { var t = said(m.say); if (/^If\b/.test(t) && !told(t, W3, n + 1) && !(m.once && n && (p.steps[n - 1].more_if || []).some(function (x) { return x.say === m.say; }))) push('if', t, []); });
      return { no: no, goal: said(st.text), tab: st.tab || '', minutes: st.takes || null, why: said(st.learn || ''), lines: number(L, no) };
    });
    o.wrong = W3.map(function (w, i) { return { no: '3.' + (i + 1), goal: w.goal, span: w.span ? up(inSteps(w.span)) : '', why: w.why, lines: number(w.lines, '3.' + (i + 1)) }; });
    return o;
  }
  function number(L, no) { return L.map(function (l, i) { return { no: no + '.' + (i + 1), kind: l.kind, t: l.t, hl: l.hl || [] }; }); }

  /* ---- readings, in US units; the page turns them where SI is chosen */
  var NAME = { power_pct: 'Reactor power', mwe_output: 'Output', load_cmd_mwe: 'Load', feed_coupled: 'Main feed', pzr_level_pct: 'Pressurizer level', tavg_c: 'Coolant temp', pressure_mpa: 'Primary pressure', control_bank_steps: 'Control rods', boron_ppm: 'Boron', pump_flow_pct: 'Coolant flow', sg_level_pct: 'Steam gen. level' };
  function fmt(p, v) {
    if (v == null || !isFinite(v)) return '\u2014'; if (/_coupled$|_auto$/.test(p)) return v ? 'AUTO' : 'not in AUTO'; if (/_blocked$/.test(p)) return v ? 'BLOCKED' : 'not blocked'; if (p === 'steam_dump_press_mode') return v ? 'Steam pressure' : 'not Steam pressure'; if (p === 'mfw_isolated') return v ? 'amber' : 'dark';
    return /_mpa$/.test(p) ? Math.round(v * 145.038) + ' psi' : /_c$/.test(p) ? Math.round(v * 9 / 5 + 32) + ' \u00b0F' : /mwe/.test(p) ? Math.round(v) + ' MW' : /_pct(?:_eq)?$/.test(p) ? (Math.abs(v) < 9.95 ? v.toFixed(1) : Math.round(v)) + ' %' : /_ppm$/.test(p) ? Math.round(v) + ' ppm' : String(Math.round(v));
  }

  /* ---- does it fit the plant now?  grade(pred) -> { met, value }: the Instructor layer's own (instrument first), given by the caller */
  function checks(id) { var e = entry(id), p = walk(e); return p ? (p.precond || []).concat(e.also || []) : []; }
  function fits(id, grade) { var C = checks(id); return !!C.length && C.every(function (q) { return grade(q).met; }); }
  function offer(go, grade) { if (!go || !go.length) return null; return go.filter(function (g) { return fits(g, grade); })[0] || go[0]; }
  /* the conditions as they stand: [{ met, value, say, go, hl }] */
  function state(id, grade) {
    var e = entry(id), linked = {};
    var R = checks(id).map(function (q) { var g = grade(q), u = g.met ? null : ((e.unmet || {})[q.p] || []).filter(function (x) { var is = function (L) { return list(L).some(function (w) { return grade(w).met; }); }; return (!x.when || is(x.when)) && !is(x.unless); })[0], go = u ? offer(u.go, grade) : null; if (go && linked[go]) go = null; if (go) linked[go] = 1;
      return { met: !!g.met, value: g.value, p: q.p, say: u ? u.say : '', go: go, hl: u && u.hl || [] }; });
    return { rows: R, ok: R.every(function (r) { return r.met; }) };
  }

  /* ---- the player's own marks: none -> a circle (1, started) -> an X (2, done) -> none. { of: how many lines the procedure had, m: { '2.3.1': 1 } } ; a save whose procedure has other lines since is dropped */
  var MARK = ['not started', 'started', 'done'];
  function lines(o) { var L = o.start.rows.slice(); o.steps.concat(o.wrong).forEach(function (s) { L = L.concat(s.lines); }); return L; }
  function marks(all, o) { var q = all && all[o.id]; return q && q.of === lines(o).length && q.m || {}; }
  function step(all, o, no) { var m = Object.assign({}, marks(all, o)), v = ((m[no] || 0) + 1) % 3; if (v) m[no] = v; else delete m[no]; if (Object.keys(m).length) all[o.id] = { of: lines(o).length, m: m }; else delete all[o.id]; return v; }
  /* what counts toward "4 of 11 done": the conditions and the lines to be done in order. An 'if' or 'keep' line, and what stands under 3, can be marked but may never come up */
  function counted(o) { return o.start.rows.concat([].concat.apply([], o.steps.map(function (s) { return s.lines.filter(function (l) { return l.kind === 'do'; }); }))); }
  function progress(all, o) { var m = marks(all, o), C = counted(o); return { any: Object.keys(m).length > 0, done: C.filter(function (l) { return m[l.no] === 2; }).length, of: C.length }; }
  function stepDone(all, o, s) { var m = marks(all, o), D = s.lines.filter(function (l) { return l.kind === 'do'; }); return D.length > 0 && D.every(function (l) { return m[l.no] === 2; }); }

  /* ---- the same procedure for the manual */
  function markdown(o) {
    var T = ['### ' + o.title, '', o.purpose, '', '**1 ' + o.start.title + '**', ''], sec = function (s, m) { T.push('**' + s.no + ' ' + s.goal.replace(/[.]?$/, '.') + '**' + (s.tab ? ' (' + s.tab + ' tab)' : s.span ? ' (' + s.span + ')' : '')); T.push(''); if (m) T.push(m, ''); s.lines.forEach(function (l) { T.push('- ' + l.no + ' ' + (l.kind === 'keep' ? '*Continuous action.* ' : '') + l.t); }); T.push(''); };
    o.start.rows.forEach(function (r) { T.push('- ' + r.no + ' ' + r.text + '.'); }); T.push('', '**2 Steps**', ''); o.steps.forEach(function (s) { sec(s); }); T.push('**3 If something goes wrong**', ''); o.wrong.forEach(function (s) { sec(s, s.why); }); T.push(o.outcome); return T.join('\n') + '\n';
  }
  RD.Procedures = { GROUPS: GROUPS, INDEX: INDEX, entry: entry, walk: walk, build: build, fits: fits, state: state, fmt: fmt, MARK: MARK, lines: lines, marks: marks, step: step, progress: progress, stepDone: stepDone, counted: counted, markdown: markdown, ifLine: ifLine };
}(typeof globalThis !== 'undefined' ? globalThis : this));
