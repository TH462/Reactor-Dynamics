/* run_lesson_controls.js: Lesson 1 with every control of the board used once, before each of four steps, then played to its end.
 * Nothing the lesson says may be contradicted by the plant's own state (the rules: CLAIMS in lesson_harness.js).
 *
 *   node test/run_lesson_controls.js [--all-steps] [--sweep=<part of a ride's name>]
 *   node test/run_lesson_controls.js --inject=<name>    breaks one thing; exits 0 only when the gate CAUGHT it
 *
 * WHAT IT DOES NOT PROVE. A rule checks what its words claim, not the rest of the sentence. The sentences no rule matches are
 * listed in NO_RULE: somebody read them and accepted them, and nothing here checks them against the plant.
 * Each ride starts from a point saved at its step. One ride per step is also replayed from the start of the lesson and must be the same to the last digit. */
'use strict';
const fs = require('fs'), path = require('path');
const { DEF, CLAIMS, MATCHED, LINES, ck, play, right, ride, done } = require('./lesson_harness.js');
const CTRL = [{ action: 'close_msiv' }, { action: 'open_msiv' }, { action: 'set_afw_block', open: false }, { action: 'set_afw', active: false }, { action: 'set_afw', active: true, pump: 'mdafw' }, { action: 'set_esf_auto', system: 'afw', auto: true },
  { action: 'set_rcp', running: false }, { action: 'trip_turbine' }, { action: 'latch_turbine' }, { action: 'disconnect_grid' }, { action: 'set_load_target', mwe: 40 }, { action: 'set_load_rate', mwe_per_min: 1 }, { action: 'scram' }, { action: 'reset_rps' }, { action: 'trip_rod_mg' }, { action: 'reset_rod_mg' },
  { action: 'set_steam_dump', mode: 'closed' }, { action: 'set_steam_dump', mode: 'manual', pct: 20 }, { action: 'set_steam_dump', mode: 'auto' }, { action: 'set_steam_dump_setpoint', mpa: 6 }, { action: 'set_adv', mode: 'manual', pct: 30 }, { action: 'set_adv', mode: 'closed' }, { action: 'set_adv_setpoint', mpa: 6 },
  { action: 'set_feed_pump_speed', pct: 0, secure: true }, { action: 'set_feed_pump_speed', pct: 100 }, { action: 'isolate_feedwater', active: false }, { action: 'set_auto_channel', channel_id: 'boron_conc', engaged: false }, { action: 'set_feed_coupled', active: true }, { action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 900, engage: true },
  { action: 'rod_nudge', group_id: 'control_rods', steps: -1, speed: 'med' }, { action: 'rod_nudge', group_id: 'control_rods', steps: 1, speed: 'med' }, { action: 'rod_start', group_id: 'shutdown_rods', direction: -1, speed: 'med' }, { action: 'rod_speed', speed: 'slow' },
  { action: 'set_hpi', active: true }, { action: 'set_hpi', active: false }, { action: 'set_rhr', active: true }, { action: 'set_rhr_hx', pct: 50 }, { action: 'set_charging_pump', running: false }, { action: 'set_cvcs_auto', active: false }, { action: 'set_charging_flow', normalized: 0 }, { action: 'set_letdown', open: false },
  { action: 'set_spray', pct: 50 }, { action: 'set_heater', power_pct: 0 }, { action: 'set_pressure_setpoint', mpa: 14 }, { action: 'set_condenser_cw_temp', c: 29 }, { action: 'set_trip_block', trip_id: 'ir_high', blocked: true }];

/* THE SENTENCES NO RULE MATCHES, as they stand in the lesson's file ({readings} and all; a text that is put together from parts is here in its parts).
 * A new or changed sentence is not in this list, so the gate is red until it has a rule in CLAIMS or a person has read it and put it here. */
const NO_RULE = [
  "Does a reactor stop when you switch it off?",
  "About 5 minutes",
  "See where the heat goes, shut the reactor down, and find out what still has to be cooled.",
  "Fuel in the reactor heats water by a nuclear reaction.",
  "Click the pipe where the water leaves.",
  "This is loop one.",
  "It is the upper pipe.",
  "That pipe reads {tcold} °F.",
  "Water comes out hotter than it went in.",
  "Click the other pipe.",
  "One outlined pipe takes the water out of the reactor and the other brings it back.",
  "The temperature is beside each pipe.",
  "That is not one of the two pipes.",
  "Click one of the two outlined pipes beside the reactor.",
  "Compare the two temperatures beside the pipes.",
  "The hotter pipe is the way out.",
  "Loop one: water left the reactor at {thot} °F and came back at {tcold} °F.",
  "In the steam generator that heat boils the water of loop two.",
  "Click where the steam goes first.",
  "Steam turns the turbine, and that makes electricity, but the turbine has just been stopped.",
  "Output reads {mwe} MW.",
  "This is loop two.",
  "It is the outlined machine.",
  "Steam gets there second.",
  "Follow the pipe from the top of the steam generator.",
  "Steam never reaches the tower.",
  "The hot water of loop one flows inside thin tubes.",
  "The water of loop two boils around them.",
  "Output stands above the generator.",
  "MW means megawatts.",
  "One megawatt is a million watts.",
  "That is the steam pipe, so you are going the right way.",
  "Click the machine at its far end.",
  "That is not one of the outlined parts.",
  "The steam pipe leaves the top of the steam generator.",
  "Loop two: steam turns the turbine, is cooled to water and is pumped back.",
  "Loop three carries the heat out of the condenser.",
  "Click where that heat goes into the air.",
  "It is the outlined tower.",
  "Three loops pass the heat on to the air.",
  "Their water never mixes.",
  "In the tower the heat goes into the air.",
  "Three loops pass the heat on.",
  "That part is in loop two.",
  "Follow the pipes that leave the right side of the condenser.",
  "Cold water from loop three flows through the condenser and cools the used steam back to water.",
  "The condenser is where loop three collects the heat.",
  "Click where it lets that heat go.",
  "That is the pipe of loop three.",
  "Click the tall part it leads to.",
  "Follow the pipes on the right side of the condenser.",
  "Two pipes leave the right side of the condenser.",
  "Click the tall part they lead to.",
  "Loop three: the cooling tower puts the heat into the air.",
  "The water of the three loops never mixes.",
  "SCRAM shuts the reactor down.",
  "Rods drop between the fuel and stop the reaction.",
  "Press it twice.",
  "The rods are dropping between the fuel.",
  "The button went back.",
  "Press SCRAM twice, with less than 3 seconds between the presses.",
  "The reaction needs small particles called neutrons, and the control rods absorb them.",
  "Press SCRAM again within 3 seconds.",
  "Alarms will come on, and they are expected.",
  "The Control rods number counts small steps up from the bottom.",
  "It read {rods0} before the shutdown and reads {rods} now.",
  "Rewind is the button above the graph.",
  "If you press it, the lesson goes back to the step you were on.",
  "That is not SCRAM.",
  "It is the outlined button at the top of the control panel.",
  "Take your time.",
  "If you would like it pressed for you, press Show me.",
  "Primary pressure tab: press ON under Reactor coolant pump.",
  "Reactor shut down.",
  "The alarms are expected.",
  "Rewind brings back the loops you skipped.",
  "The alarms are expected and need no action.",
  "You shut the reactor down with SCRAM.",
  "The rods went from {rods0} steps to {rods}.",
  "The plant shut the reactor down by itself.",
  "You dropped the rods with ROD MG TRIP.",
  "The lesson pressed SCRAM for you.",
  "Wait until ADV opens, or press Go on.",
  "The three steam valves with numbers all read 0 % now.",
  "Wait until one opens, or press Go on.",
  "Click that valve.",
  "Click the valve that is open.",
  "It read {=dump} % when you clicked.",
  "It read {=adv} % when you clicked.",
  "It reads {=dump} % and sends steam past the turbine to the condenser.",
  "It reads {=adv} % and lets the steam out to the air.",
  "It reads {",
  "Try another.",
  "That valve reads {",
  "} %, so it is shut.",
  "Find the valve that reads more than 0 %.",
  "That valve has no number beside it.",
  "Find the one that reads more than 0 %.",
  "Look for an open valve on the pipe before it.",
  "To let the plant adjust it again, press AUTO under its name on the Secondary tab.",
  "The number keeps changing, because the plant adjusts the valve by itself.",
  "That is not one of the three outlined valves.",
  "Click the open valve that stands before the main steam valve.",
  "Each outlined valve has a number beside it.",
  "Click the one that reads more than 0 %.",
  "The steam dump",
  "The atmospheric dump",
  "let the steam out.",
  "opened by itself.",
  "It read {",
  "} % open.",
  "The clock runs at 5× for this wait.",
  "Watch Reactor power fall.",
  "{left} of plant time left.",
  "Watch Reactor power fall until one minute after the shutdown.",
  "The clock at the top right shows plant time.",
  "There is nothing to click in this wait.",
  "Watch Reactor power in the top row.",
  "{=Since} after shutdown Reactor power read {=power} %.",
  "It read {power0} % before the shutdown.",
  "Reactor power read {power} % {since} after shutdown.",
  "In 2 plant-minutes, will the reactor water be warmer, cooler or the same?",
  "Press what you expect to happen to the water of loop one.",
  "Press Warmer, Cooler or The same.",
  "Press the one you expect.",
  "The plant shows what happens.",
  "The clock runs at 5×.",
  "Watch Coolant temp.",
  "Watch Coolant temp for 2 plant-minutes.",
  "You expect {expect}.",
  "Coolant temp read {tavg0} °F at the start.",
  "More heat left than the plant made this time.",
  "Less heat left than the plant made this time.",
  "Watch Coolant temp in the top row.",
  "Coolant temp was {tavg0} °F and is {=tavg} °F now",
  "You expected {expect} and were right.",
  "You expected {expect}.",
  ", about the same.",
  "Coolant temp stayed near {tavg} °F for {waited}",
  "Coolant temp went from {tavg0} °F to {tavg} °F in {waited}.",
  "Something still makes heat.",
  "Click where.",
  "Yes, the fuel.",
  "It keeps making heat after the reaction stops.",
  "The name for it is decay heat.",
  "It is the fuel in the reactor.",
  "It keeps making heat after the reaction stops, called decay heat.",
  "Most of it comes from somewhere else.",
  "Another part is still making heat.",
  "The steam generator is where the heat leaves.",
  "Click where the heat is made.",
  "Its heaters add a little heat, to the water inside it.",
  "Most of it comes from elsewhere.",
  "The reaction splits atoms, and the pieces stay in the fuel.",
  "They go on giving off heat after the reaction has stopped.",
  "The heat does not come from there.",
  "Click one of the three outlined parts.",
  "The heat is made where it was made at full power.",
  "Click that part.",
  "The fuel keeps making heat after the reaction stops.",
  "Decay heat is about {=decay} % of full power now.",
  "That is {=decayMw} MW, or {=kettles} electric kettles.",
  "Decay heat is less than 1 % of full power now.",
  "That is still about {=kettles} electric kettles.",
  "It fades for days, and no control stops it.",
  "Reactor power reads {power} %, because it counts the reaction only.",
  "A kettle here is 1,500 watts.",
  "Nothing to click here.",
  "Press Go on.",
  "Decay heat was about {decay} % of full power, {decayMw} MW, {since} after shutdown.",
  "Decay heat was less than 1 % of full power {since} after shutdown.",
  "Suppose the steam generator got no water.",
  "How soon would the fuel be damaged?",
  "Feed flow reads 0, but",
  "aux (auxiliary) feed pump, a second feed pump, is running and adds water when the level gets low.",
  "To open it, click the outlined valve on the diagram.",
  "To start one, press AUTO under Auxiliary feed on the Secondary tab.",
  "To open it, click the outlined valve.",
  "Nothing would take the heat from loop one.",
  "Its water would boil away and leave the fuel dry.",
  "On this plant, with no water added to either loop, the top of the fuel was dry after 80 minutes and damaged after 4 hours and 40 minutes.",
  "Press Minutes, Hours or Days.",
  "The next line has the answer.",
  "With no water fed at all, the fuel would be damaged in about 5 hours.",
  "With no water fed at all, the fuel would be damaged about 5 hours after the shutdown.",
  "With no water fed at all, loop one would boil away and the fuel would be damaged in about 5 hours.",
  "Lesson complete.",
  "A reactor that is shut down still has to be cooled.",
  "At Three Mile Island in 1979 the fuel was damaged after the reactor had shut down.",
  "What to try next: run that accident here and save the plant.",
  "The lesson is complete and the plant is yours.",
  "The buttons are in the lesson panel.",
  "That is just beside it.",
  "Click the part itself, inside its outline.",
  "The lesson can go on.",
  "WITHDRAW does nothing now, because the shutdown holds the rods in.",
  "LATCH does nothing now.",
  "RESTORE does nothing now.",
  "The plant keeps the main feed water off after this shutdown.",
  "Upper pipe",
  "The temperature of the water in the upper pipe.",
  "A pipe to the pressurizer joins it here.",
  "Lower pipe",
  "The temperature of the water in the lower pipe.",
  "A pipe for emergency water joins it here.",
  "The pipe from the emergency water pump joins it here.",
  "The pipe to the spray at the top of the pressurizer leaves it here.",
  "A pipe that adds water joins it here.",
  "A pipe that takes water out leaves it here.",
  "Turbine and generator",
  "Turbine speed",
  "How many times the turbine turns in a minute.",
  "It cools the used steam back to water.",
  "Cooling tower",
  "Water is cooled by air in it.",
  "Feed pump",
  "It pumps the water of loop two back to the steam generator.",
  "It drops all the rods into the reactor.",
  "Atmospheric dump",
  "A valve that lets steam out to the air.",
  "How far this valve is open.",
  "Steam dump",
  "A valve that sends steam past the turbine to the condenser.",
  "Turbine valve",
  "It sets how much steam goes to the turbine.",
  "How much steam goes to the turbine.",
  "Main steam valve",
  "It can shut off the steam pipe.",
  "Aux feed valve",
  "Water from the aux feed pump passes through it.",
  "Reactor power",
  "How strong the nuclear reaction is.",
  "Full power is 100 %.",
  "Average coolant temperature",
  "The average of the two pipes of loop one.",
  "The fuel, the rods and the water of loop one are inside.",
  "Coolant pump",
  "It moves the water of loop one around.",
  "Steam generator",
  "Loop one heats the water of loop two here.",
  "Feed flow",
  "How much water the feed pump sends to the steam generator.",
  "Aux feed water",
  "The buttons of the second feed pump.",
  "The reactor is running again.",
  "The lesson goes on from the step you were on.",
  "The plant does not allow that now.",
  "The reason is in the lesson panel.",
  "The plant is paused.",
  "Press Play beside the clock.",
  "You changed Load.",
  "That is fine.",
  "To put it back, type 100 in Load.",
  "You moved the rods.",
  "The lesson can go on as it is.",
  "You used a rod control.",
  "ROD MG TRIP cut the power to the rods, and they dropped.",
  "The lesson goes on with SCRAM.",
  "You changed the boron.",
  "It acts slowly, so the lesson can go on as it is.",
  "You changed the steam dump.",
  "To put it back, press AUTO under Steam dump on the Secondary tab.",
  "You stopped the coolant pump.",
  "You shut the main steam valve, so the plant shuts down soon.",
  "To reopen it, click the valve.",
  "You shut the main steam valve.",
  "To open it again, click the same valve.",
  "You shut the valve after the aux feed pump.",
  "You reset SCRAM.",
  "You moved the rods out.",
  "To put them back in, hold INSERT under Control rods.",
  "You used another control.",
];
{
  const src = fs.readFileSync(path.join(__dirname, '../ui/diagram/board/pwr_board_wiring.js'), 'utf8'), acts = [...new Set([...src.matchAll(/cmd\(\{ action: '(\w+)'/g)].map(m => m[1]))].filter(x => x !== 'rod_stop');
  ck('sweep: every command the board can send is in it', acts.length > 30 && acts.every(x => CTRL.some(c => c.action === x)), acts.filter(x => !CTRL.some(c => c.action === x)).join());
  const only = (process.argv.find(a => a.startsWith('--sweep=')) || '').slice(8), all = process.argv.includes('--all-steps'), t0 = Date.now(), bad = {}, ends = [];
  const steps = all ? DEF.steps.map(s => s.id).filter(x => x !== 'end') : ['steam', 'valve', 'hold', 'nocool'], saved = {};
  const O = { quiet: true, sweep: true, pace: 2.2, retry: true, max: 400 }, opt = x => Object.assign({}, O, x);
  const base = play('the lesson as asked', right, opt({ marks: steps, saved }));
  ck('sweep: a start is saved at each step', base.end && steps.every(s => saved[s]), steps.every(s => saved[s]) ? '' : Object.keys(saved).join());
  const use = (c, at) => (id, ph, a) => {
    if (id === at && ph === 'ask' && !a.did) {
      a.did = 1; a.L.command(c); let why = null; try { const r = a.svc.handleCommand(c); if (r && /blocked|error/.test(r.type)) why = r.message; } catch (e) { why = e.message; }
      if (why) a.L.refused(why); a.after(at === 'steam' ? 12 : 4, () => a.L.clearAside()); return false;
    }
    right(id, ph, a);
  };
  const rides = [];
  for (const c of CTRL) for (const at of steps) rides.push({ nm: c.action + ' ' + Object.values(c).slice(1).join(' ') + ' @' + at, on: use(c, at), at });
  /* sentences the rides above never reach: the pump clicked while it runs, and step 11 left open until the plant feeds again (MEASURED: the aux
   * feed pump about 15 minutes after the shutdown). With the main steam valve shut low Tavg starts that pump within 4 to 5 minutes since the atmospheric dump valve
   * passes 9 % (#876; 9 minutes before), so that ride waits 10 s at 1x: the sentence for a stopped pump behind a shut valve stands only until then. */
  const waits = (first, s, slow) => (id, ph, a) => {
    if (id === 'nocool' && ph === 'ask' && !a.did) { a.did = 1; if (first) { a.cmd(first); a.after(2, () => a.L.clearAside()); } if (!slow) a.svc.handleCommand({ action: 'set_speed', value: 60 }); a.after(s, () => { a.left = 1; }); return false; }
    if (id === 'nocool' && ph === 'ask' && !a.left) return false; right(id, ph, a);
  };
  const shutWait = waits({ action: 'set_afw_block', open: false }, 10, true);
  rides.push({ nm: 'the coolant pump clicked @source', at: 'nocool', from: 'hold', on: (id, ph, a) => { if (id === 'source' && ph === 'ask' && !a.did) { a.did = 1; a.point('rcp'); return false; } right(id, ph, a); } });
  rides.push({ nm: 'twenty minutes @nocool', at: 'nocool', on: waits(null, 20) }, { nm: 'main steam valve shut @steam, aux feed valve shut @nocool', at: 'steam', on: (id, ph, a) => {
    if (id === 'steam' && ph === 'ask' && !a.shut) { a.shut = 1; a.cmd({ action: 'close_msiv' }); a.after(12, () => a.L.clearAside()); return false; }
    return shutWait(id, ph, a); } });
  const chosen = rides.filter(x => !only || x.nm.indexOf(only) !== -1);
  for (const x of chosen) {
    const R = play(x.nm, x.on, opt({ start: saved[x.from || x.at] }));
    R.untrue.concat(R.bad).forEach(t => { const k = t.replace(/^T\+\d+ /, ''); (bad[k] = bad[k] || []).push(x.nm); });
    if (!R.end) ends.push(x.nm + ' stops on ' + R.last);
  }
  ck('sweep: ' + chosen.length + ' rides, each control once before a step: no rule finds a false sentence', !Object.keys(bad).length, Object.keys(bad).map(k => k + ' <= ' + bad[k].join(', ')).slice(0, all ? 60 : 5).join('\n     '));
  ck('sweep: each of them reaches the end', !ends.length, ends.slice(0, 6).join(' | '));
  if (!only) ck('sweep: each of the ' + CLAIMS.length + ' rules was used on at least one sentence', MATCHED.every(n => n > 0), CLAIMS.filter((c, k) => !MATCHED[k]).map(c => String(c[0])).join(' | '));
  /* the saved start against the replayed one, with a control that changes what follows */
  const pair = { steam: { action: 'close_msiv' }, valve: { action: 'set_steam_dump', mode: 'manual', pct: 20 }, hold: { action: 'set_rcp', running: false }, nocool: { action: 'latch_turbine' } };
  for (const at of steps) { const c = pair[at] || pair.steam, a = ride(play('replayed', use(c, at), O)), b = ride(play('saved', use(c, at), opt({ start: saved[at] })));
    let i = 0; while (i < a.length && a[i] === b[i]) i++; ck('a ride saved at ' + at + ' is the replayed ride, every line, clock and plant value', a === b && a.length > 5000, a === b ? '' : a.slice(Math.max(0, i - 50), i + 40) + ' <> ' + b.slice(Math.max(0, i - 50), i + 40)); }
  if (LINES || all) console.log('sweep ' + ((Date.now() - t0) / 1000).toFixed(0) + ' s');
}
{
  /* every text of the lesson, also inside its functions, cut into sentences. Not the board's names of things: labels, items, outlines */
  const texts = []; const SKIP = /^(id|items|pipes|frame|scope|scopeYes|omit|outline|names|move|until|follows|right|ready|lit|choices|targets|plant_id|initial_state|widest|title)$/;
  (function walk(x) {
    if (typeof x === 'string') texts.push(x);
    else if (typeof x === 'function') { const re = /'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"/g, s = String(x).replace(/\/\*[\s\S]*?\*\//g, ''); let m; while ((m = re.exec(s))) texts.push(m[1] || m[2] || ''); }
    else if (x && typeof x === 'object') Object.keys(x).forEach(k => { if (Array.isArray(x) || !SKIP.test(k)) walk(x[k]); });
  })(DEF);
  const said = [...new Set([].concat(...texts.map(t => t.split(/(?<=[.?]) +/))).map(t => t.trim()).filter(t => / /.test(t)))];
  const bare = said.filter(t => !CLAIMS.some(([re]) => re.test(t))), more = bare.filter(t => !NO_RULE.includes(t)), gone = NO_RULE.filter(t => !bare.includes(t));
  if (process.argv.includes('--no-rule')) console.log(bare.map(t => '  ' + JSON.stringify(t) + ',').join('\n'));
  ck('words: every sentence has a rule or is accepted in NO_RULE', said.length > 100 && !more.length, more.join(' | '));
  ck('words: NO_RULE holds nothing the lesson no longer says', !gone.length, gone.join(' | '));
}
done();
