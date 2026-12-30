/* RD.BoardWords: the texts name the controls of the board that is drawn. Every text is WRITTEN in the new board's names ("Primary pressure tab: press AUTO under Heaters"); while the old board is on
 * (RD.BoardChoice.classic) this table puts that board's names in their place ("Press AUTO under HEATER"). So a text has one source, a lane that changes one needs no second version, and 1.13 only turns the switch.
 *
 * text(s)      one sentence or paragraph, plain or with <b> tags. Running it twice changes nothing.
 * all(o)       every text in an authored table, in place; the fields in KEEP are ids, commands and numbers, never words.
 * SAID         whole phrases the table cannot turn by name, first; then the tabs; then NAMES, longest first.
 * A name that is also a plain word (PLAIN) is turned inside a sentence, where its capital says it is a name; as the first word only before "reads", "is lit" and the like.
 * Gate: test/run_board_names_old.js: every text turned, no tab and no name of the new board left, every name on the old board. */
;(function (RD) {
  'use strict';
  var TAB = '(?:Reactor|Primary pressure|Primary inventory|Primary|Secondary|Turbine|Inventory|Containment|Emergency) tab';
  var SAID = [
    /* the accident lists, the report after a trip and the lesson: valves and pump stand on the diagram, not under a tab */
    [/\b[Pp]ress (CLOSE|OPEN) beside Main steam valve \(MSIV\), then CONFIRM\? within 3 s/g, 'press CLOSE at the main steam isolation valve, then press CONFIRM? there within 3 s'],
    [/\b[Cc]lick the yellow tag, then press OPEN(?: beside Valve)?\b/g, 'click the yellow tag above AFW FLOW, then the valve'],
    [/\bUnder Auxiliary feed, press OPEN beside Valve\b/g, 'Click the AFW block valve on the diagram to open it'],
    [/\b([Pp])ress (CLOSE|OPEN) beside Block valve\b/g, function (m, p, b) { return (b === 'OPEN' ? 'open' : 'close') + ' the PORV block valve (left of the PORV)'; }],
    [/\bPress CLOSE, Block valve\b/g, 'Close the PORV block valve'],
    [/\bbeside Coolant pump\b/g, 'beside the reactor coolant pump'], [/\bCoolant pump on:/g, 'coolant pump on:'],
    [/\bOn the chart, Xenon (rises|falls) and Coolant temp (rises|falls)\b/g, 'On the chart, Xenon $1 and Tavg, the average coolant temperature, $2'],   /* the chart's own name for that line on this board (#529) */
    [/\bContainment pressure\b/g, 'CONTAINMENT PRESSURE'], [/\bSteam flow drops under\b/g, 'STEAM FLOW drops under'], [/\bPrimary pressure is back\b/g, 'PRIMARY PRESSURE is back'],
    [/\bOutput stands above the generator\b/g, 'OUTPUT is on the TURBINE-GENERATOR card at the right'],
    [/\bat the top of the control panel\b/g, 'at the top left, on the ROD CONTROL card'],
    [/\bunder its name on the Secondary tab\b/g, 'on its card'],
    [/\bCooling water on the Turbine tab\b/g, 'WATER TEMP on the CONDENSER COOLING card'], [/\bCooling water was reset\b/g, 'WATER TEMP was reset'],
    [/\bHot leg and Cold leg are the two pipe temperatures on the diagram\./g, 'The hot leg and cold leg temperatures are the two numbers to the right of the reactor on the diagram: the hot leg on the upper pipe, the cold leg on the lower pipe.'],
    [/\bThe Hot leg gauge or the Cold leg gauge\b/g, 'The hot leg gauge or the cold leg gauge'], [/\bSubcooling and Pressurizer level\b/g, 'SUBCOOLING MARGIN and PRESSURIZER LEVEL'], [/\bPrimary pressure and Pressurizer level\b/g, 'PRIMARY PRESSURE and PRESSURIZER LEVEL'],
    [/\bHot leg and Cold leg, the two pipe temperatures on the diagram\b/g, 'the hot leg and cold leg temperatures, the two numbers to the right of the reactor on the diagram'],
    [/\bHot leg (and|or) Cold leg\b/g, function (m, o) { return 'the hot leg ' + o + ' cold leg temperature' + (o === 'and' ? 's' : ''); }],
    [/: (Output|Reactor power|Primary pressure) (?=above|below|at or)/g, function (m, n) { return ': ' + n.toUpperCase() + ' '; }], [/\bMain feed in AUTO\b/g, 'SG FEED in AUTO'], [/\bCoolant flow about\b/g, 'RCP FLOW about'],
    [/\b(Control|Shutdown) rods (?=below \d+ of|\d+ of 627[;.])/g, function (m, n) { return n.toUpperCase() + ' ROD POSITION '; }],
    [/\bLoad (was already raised|went down)\b/g, 'LOAD $1'], [/\bthe steam generator level fell to\b/g, 'STEAM GENERATOR LEVEL fell to'], [/\bControl rods have to read\b/g, 'CONTROL ROD POSITION has to read'], [/\bControl rods (?=3 steps short)/g, 'CONTROL ROD POSITION '], [/\bCoolant temp (?=\d)/g, 'AVG COOLANT TEMPERATURE '],
    [/\bReactor power (has not moved|doesn't show)\b/g, 'REACTOR POWER $1'], [/\bSubcooling has not moved\b/g, 'SUBCOOLING MARGIN has not moved'], [/\bLoad is set (above|below)\b/g, 'LOAD is set $1'], [/\bMain feed is not in AUTO\b/g, 'SG FEED is not in AUTO'],
    [/\bCheck Control rods and\b(?! Shutdown)/g, 'Check CONTROL ROD POSITION and'], [/\bBoron reading\b/g, 'BORON STATUS'],
    [/\bSteam dump holds Coolant temp\b/g, 'The STEAM DUMP card reads TAVG'], [/\bSteam dump holds Steam pressure\b/g, 'The STEAM DUMP card reads STM PRESS'],
    [/\bthe steam dump holds steam pressure \(Holds reads Steam pressure, or Steam dump reads RAMPING\)/g, 'the steam dump holds steam pressure (its card reads STM PRESS or RAMPING)'],
    [/\bTRIP is lit on the Turbine tab\b/g, 'The TURBINE-GENERATOR card reads TRIP'],
    [/\bCheck TRIP is lit\. Do not press it/g, 'Check TRIP is lit on the TURBINE-GENERATOR card. Do not press it'],
    [/\bSteam dump reads ARMED on the Secondary tab\b/g, 'The STEAM DUMP card reads ARMED'],
    [/\bHolds (?:under Steam dump )?((?:then )?reads?) Steam pressure\b/g, 'the STEAM DUMP card $1 STM PRESS'],
    [/\bHolds (?:under Steam dump )?((?:then )?reads?) Coolant temp\b/g, 'the STEAM DUMP card $1 TAVG'],
    [/\bPressure under Steam dump\b/g, 'SG PRESS'],
    [/\bBoron target ((?:to |then |does not |no longer |still )*reads?) (HOLD|BORATING|DILUTING|STOP)\b/g, 'BORON STATUS $1 $2'],
    [/\bBoron target (\S+ )?(then )?reads (HOLD|BORATING|DILUTING)\b/g, 'BORON STATUS $1$2reads $3'],
    [/"In the coolant"/g, 'BORON CHEM'],
    [/\band Water left 100 %/g, 'and 100 %'], [/\bWater left\b/g, 'the % on the ACCUMULATORS tile'],
    [/\b([Pp])ress (OPEN|CLOSE) under Accumulator\b/g, '$1ress $2 at the accumulator valve (just above the ACCUMULATORS tile)'],
    [/\bunder (<b>|\*\*)?(?:Reactor c|C)oolant pump\b/g, 'beside the $1reactor coolant pump'],
    [/\bCheck Steam dump reads\b/g, 'Check the % beside the STEAM DUMP valve on the diagram reads'],
    [/\b(SLOW|MED|FAST)(<\/b>|\*\*)? under (<b>|\*\*)?Rod speed(<\/b>|\*\*)?/g, '$1$2 beside the rods'],   // the phone's row of the three keys
    [/\b(SLOW|MED|FAST)(<\/b>|\*\*)? under (<b>|\*\*)?Control rods(<\/b>|\*\*)?/g, '$1$2 beside the rods'],
    [/\b(SLOW|MED|FAST), then (hold )?(WITHDRAW|INSERT)\b/g, '$1, then $2$3'],
    [/\bControl rods and Shutdown rods both read\b/g, 'CONTROL and SHUTDOWN ROD POSITION both read'],
    [/\bControl rods (do not )?read\b/g, function (m, no) { return 'CONTROL ROD POSITION ' + (no ? 'does not read' : 'reads'); }],
    [/\bShutdown rods (do not )?read\b/g, function (m, no) { return 'SHUTDOWN ROD POSITION ' + (no ? 'does not read' : 'reads'); }],
    [/\b(near|compare|for|with) (Control|Shutdown) rods\b(?= (?:\d|to read|with the|at))/g, function (m, a, b) { return a + ' ' + b.toUpperCase() + ' ROD POSITION'; }],
    [/\bThe (Control|Shutdown) rods number\b/g, function (m, a) { return a.toUpperCase() + ' ROD POSITION'; }],
    [/(\u0394REF,|a reading) under (<b>|\*\*)?Control rods(<\/b>|\*\*)?/g, '$1 beside the rod drives'],
    [/\bunder (<b>|\*\*)?(Control|Shutdown) rods\b/g, function (m, a, b) { return 'under ' + (a || '') + b.toUpperCase(); }],
    [/\bRod drive power\b/g, 'ROD MG'],
    [/\b([Tt]ype \d+ (?:in|under)) (<b>|\*\*)?(Boron target|Feed by hand|Spray by hand|Power by hand)\b/g, function (m, a, b, n) { return a + ' the ' + (b || '') + BOX[n]; }],
    [/\b(in|and) (<b>|\*\*)?(Boron target|Feed by hand|Spray by hand|Power by hand)(?=(?:<\/b>|\*\*)?(?:,| and press))/g, function (m, a, b, n) { return a + ' the ' + (b || '') + BOX[n]; }],
    [/\b(Set|set) (Spray|Power|Feed) by hand\b/g, function (m, a, b) { return a + ' ' + { Spray: 'SPRAY', Power: 'HEATER', Feed: 'SG FEED' }[b]; }],
    [/\b(Spray|Power|Feed) by hand (will read|then reads|reads)\b/g, function (m, b, r) { return 'The ' + { Spray: 'SPRAY', Power: 'HEATER', Feed: 'SG FEED' }[b] + ' box ' + r; }],
    [/\b[Uu]nder Cooldown system \(RHR\)/g, 'on the RHR card'], [/\b[Uu]nder (<b>|\*\*)?(Steam dump|Main feed|Auxiliary feed|Safety injection|Letdown|Charging|Steam to air)(<\/b>|\*\*)?(?![a-z])/g, function (m, a, n, c) { return (m[0] === 'U' ? 'On' : 'on') + ' the ' + (a || '') + CARD[n] + (c || '') + ' card'; }],
    [/\bon the TRIP BLOCKS list\b/g, 'on the TRIP BLOCKS panel'], [/\b(close|open) the list\b/g, '$1 the panel']
  ];
  var BOX = { 'Boron target': 'BORON box', 'Feed by hand': 'SG FEED box', 'Spray by hand': 'SPRAY box', 'Power by hand': 'HEATER box' };
  var CARD = { 'Steam dump': 'STEAM DUMP', 'Main feed': 'SG FEED', 'Auxiliary feed': 'AUX FEED WATER', 'Safety injection': 'ECCS', Letdown: 'LETDOWN', Charging: 'CHARGING', 'Steam to air': 'ATMOS DUMP' };
  var NAMES = { 'Reactor power': 'REACTOR POWER', 'Coolant temp': 'AVG COOLANT TEMPERATURE', 'Subcooling': 'SUBCOOLING MARGIN', 'Primary pressure': 'PRIMARY PRESSURE', 'Pressurizer level': 'PRESSURIZER LEVEL', 'Steam gen. level': 'STEAM GENERATOR LEVEL',
    'Coolant flow': 'RCP FLOW', 'Source range': 'SOURCE RANGE', 'Intermediate range': 'INTER RANGE', 'Startup rate': 'STARTUP RATE', 'Cooldown rate': 'COOLDOWN RATE', 'Cooler flow': 'HX SPLIT', 'Steam pressure': 'SG PRESS', 'Dump setting': 'DUMP SETPOINT',
    'Steam to air': 'ATMOS DUMP', 'Opens at': 'ADV SP', 'Pressure setting': 'SET PZR PRESSURE', 'Auxiliary feed': 'AUX FEED WATER', 'Main feed': 'SG FEED', 'Steam dump': 'STEAM DUMP', 'Load rate': 'RATE', 'Feed flow': 'FEED FLOW', 'Steam flow': 'STEAM FLOW',
    'Safety injection': 'ECCS', 'Cooldown system (RHR)': 'RHR', 'Boron target': 'the BORON target', 'Feed by hand': 'the SG FEED box', 'Spray by hand': 'the SPRAY box', 'Power by hand': 'the HEATER box', 'Seal water': 'SEAL INJ', 'Relief valves': 'PORV', 'Relief valve': 'PORV',
    'Letdown': 'LETDOWN', 'Charging': 'CHARGING', 'Heaters': 'HEATER', 'Spray': 'SPRAY', 'Load': 'LOAD', 'Output': 'OUTPUT', 'Turbine control valve': 'GOVERNOR', 'Accumulator': 'ACCUMULATORS', 'Injection': 'INJ FLOW', 'Vacuum': 'COND VAC' };
  var PLAIN = { Subcooling: 1, 'Seal water': 1, Letdown: 1, Charging: 1, Heaters: 1, Spray: 1, Load: 1, Output: 1, 'Turbine control valve': 1, Accumulator: 1, Injection: 1, Vacuum: 1, 'Relief valve': 1, 'Relief valves': 1, 'Safety injection': 1, 'Steam pressure': 1, 'Auxiliary feed': 1, 'Main feed': 1, 'Steam dump': 1, 'Coolant flow': 1, 'Steam flow': 1, 'Feed flow': 1, 'Primary pressure': 1, 'Reactor power': 1 };
  var RE = new RegExp('(^|[^A-Za-z-])(' + Object.keys(NAMES).sort(function (a, b) { return b.length - a.length; }).map(function (n) { return n.replace(/[.()]/g, '\\$&'); }).join('|') + ')(?![A-Za-z])', 'g');
  var KEEP = {}; ['cmd', 'hl', 'hl_watch', 'until', 'id', 'category', 'manual_ref', 'next', 'from', 'p', 'op', 'guard', 'replay_then', 'ramp', 'num', 'trend', 'inject', 'plant', 'ic', 'key', 'kind', 'title', 'control', 'proc', 'outcome_proc'].forEach(function (k) { KEEP[k] = 1; });
  var cache = {};
  function cap(t) { return t.replace(/(^|[.!?:]["”)]?\s+)((?:<b>|\*\*)?)([a-z])/g, function (m, a, b, c, at) { return /:/.test(a) || (at && /\b(?:vs|approx|e\.g|i\.e|gen|temp|[Aa]ux)\.\s*$|(?:CONFIRM|RELEASE)\?\s*$/.test(t.slice(0, at + a.length))) ? m : a + b + c.toUpperCase(); }); }
  /* a check's tick or label is no sentence: "Primary pressure below 725 psi" names the gauge */
  var TICK = /^(?: (?:below|above|under|about|near|still|steady|falling|counting|left alone|left at \d|held|settled|at \d|open,|set to|AUTO|CLOSE|STOP|OFF|pump stopped|\d)|$)/, TICKS = { tick: 1, label: 1, target: 1, read: 1 };
  function text(s, tick) {
    if (typeof s !== 'string' || !/[A-Z]/.test(s)) return s; tick = tick === true; var key = (tick ? '1' : '0') + s; if (cache.hasOwnProperty(key)) return cache[key];
    var t = s, low = /^\s*(?:<b>|\*\*)?[a-z]/.test(s);
    if (tick) t = t.replace(/(^|; )(Control|Shutdown) rods (?=(?:\d+ (?:or more )?of|counting|steady)|0$)/g, function (m, a, b) { return a + b.toUpperCase() + ' ROD POSITION '; });
    if (tick) t = t.replace(/(^|; )Boron (?=\d)/g, '$1BORON CHEM ');   // the gauge's own name there, as in the workstep above it
    SAID.forEach(function (r) { t = t.replace(r[0], r[1]); });
    t = t.replace(new RegExp('(^|[.!?:] )On the ' + TAB + ', ', 'g'), '$1');
    t = t.replace(new RegExp(' ?\\((?:(?:on|in) the )?' + TAB + '(?:\\)|, )', 'g'), function (m) { return /\)$/.test(m) ? '' : ' ('; });   // "TRIP BLOCKS (Reactor tab)", "(Reactor tab, on the right)"
    t = t.replace(new RegExp('(^|[^A-Za-z])' + TAB + '([:,]) (\\S)', 'g'), function (m, a, c, b, at) { return c === ',' && /\bthe $/.test(t.slice(0, at) + a) ? m : a + b; });
    t = t.replace(new RegExp(',? (?:and, )?(?:with|on|in|open) the ' + TAB + '\\b,?', 'g'), function (m) { return /and,/.test(m) ? ' and' : /^[^,].*,$/.test(m) ? ',' : ''; });
    t = t.replace(RE, function (m, a, n, at) {
      var pre = t.slice(0, at) + a, rest = t.slice(at + m.length), start = /(?:^|[.!?:]["”)]?\s+)(?:<b>|\*\*)?$/.test(pre), name = NAMES[n];
      if (/^ (?:alarm|High|Low|Rate)\b/.test(rest) || (n === 'Injection' && /\b(?:Pressure|Safety|Seal) $/.test(pre)) || (n === 'Spray' && /\bContainment $/.test(pre))) return m;
      if (PLAIN[n] && start && !(tick && TICK.test(rest)) && !/^(?:<\/b>|\*\*)?(?: (?:then |does not |still |now |may |already )?(?:reads?|shows?|falls?|fell|rises?|jumps|settles|follows|first)\b|, the gap\b| is (?:still )?(?:lit|over|under|above|below|too low)\b| does nothing\b| stays? (?:at|near)\b| has (?:fallen|risen)\b| keeps (?:falling|rising)\b| rose (?:to|past|too)\b| was (?:below|so)\b| (?:near|over \d|[\d−])|:)/.test(rest)) return m;
      if (/^the /.test(name) && /\b(?:[Tt]he|its|your|a) (?:<b>|\*\*)?$/.test(pre)) name = name.slice(4);
      return a + name; });
    t = low ? t : cap(t); if (tick) t = t.replace(/(^|; |; then )[Tt]he (?=BORON target )/g, '$1'); cache[key] = t; return t;
  }
  function all(o, k) { if (!o || typeof o !== 'object') return o; Object.keys(o).forEach(function (i) { if (i === 'watch' && Array.isArray(o[i]) && typeof o[i][0] === 'string') return;   // the gauges S.trimWatch leaves a check: labels of the board's controls, as in hl_watch
    if (KEEP[i] && !(i === 'next' && (typeof o[i] === 'object' || / /.test(o[i])))) return;   // a rule's `next` holds sentences, a walkthrough's an id
    if (typeof o[i] === 'string') o[i] = text(o[i], !!TICKS[i]); else all(o[i], i); }); return o; }
  function off() { return !(RD.BoardChoice && RD.BoardChoice.classic); }
  /* the authored tables of the walkthroughs, their messages and the accident starts, once, when the page has loaded them. The step's tab heading goes: the old board has no tabs */
  function turn() {
    if (off()) return; var P = (RD.MANUAL_PROCEDURES || {}).pwr2 || []; walk(P); all(RD.INSTRUCTOR_RULES || RD.PWR_INSTRUCTOR_RULES); all(RD.FREE_PLAY_STARTS);
  }
  function walk(P) { P.forEach(function (p) { all(p.steps); ['purpose', 'outcome', 'intro', 'open', 'prereq', 'precond'].forEach(function (k) { if (typeof p[k] === 'string') p[k] = text(p[k]); else all(p[k]); }); p.steps.forEach(function (s) { delete s.tab; }); }); return P; }
  /* a table of labels: a whole name first, then as a sentence */
  var LABEL = { 'Control rods': 'CONTROL ROD POSITION', 'Shutdown rods': 'SHUTDOWN ROD POSITION', 'Boron target': 'BORON target', 'Boron': 'BORON CHEM', 'RCS inventory': 'RCS INVENTORY' };
  function names(o) { Object.keys(o).forEach(function (k) { if (typeof o[k] === 'string' && (k === 'label' || k === 'bool' || !/^(dim|u|suffix)$/.test(k))) o[k] = LABEL[o[k]] || NAMES[o[k]] || text(o[k]); }); }
  /* the control's name on a mark of the chart (ui/event_stream.js) */
  var ACT = { 'Boron target': 'BORON', 'Load rate': 'RATE', 'Coolant pump': 'RCP', 'Auxiliary feed valve': 'AFW BLOCK VALVE', 'Cooldown system (RHR)': 'RHR', 'Cooler flow': 'RHR HX SPLIT', 'Pressure setting': 'PZR PRESSURE', 'Steam to air opens at': 'ADV SP', 'Main steam valve': 'MSIV',
    'Block valve': 'PORV BLOCK VALVE', 'Accumulator valve': 'ACCUMULATOR VALVE', 'Cooling water': 'WATER TEMP', 'Control rods': 'CONTROL RODS', 'Shutdown rods': 'SHUTDOWN RODS', 'Turbine': 'TURBINE' };
  function plain() { return off() || !!(RD.BoardWords.skip && RD.BoardWords.skip()); }   // skip(): the plant in play is not this PWR (the simplified one has a board of its own)
  /* the new board's panel on the desktop: four tabs and the names printed there (ui/board_tab_words.js) */
  function panel() { return !(RD.BoardWords.skip && RD.BoardWords.skip()) && RD.BoardTabWords && RD.BoardCtl && RD.BoardCtl.col && RD.BoardCtl.col(); }
  function act(s) { return plain() ? s : ACT[s] || NAMES[s] || s; }
  RD.BoardWords = { act: act, names: names, text: text, all: all, walk: walk, turn: turn, say: function (s) { return !plain() ? text(s) : panel() ? RD.BoardTabWords.text(s, 'emergency') : s; }, NAMES: NAMES };
})(globalThis.RD || (globalThis.RD = {}));
