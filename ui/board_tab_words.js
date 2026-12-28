/* RD.BoardTabWords: where a text says a control stands. The texts are written once, with the tabs of the board before 1.13 ("Secondary tab: press AUTO under Main feed"; the phone still has those tabs). This one table says which box each
 * named control stands in; which tab holds the box comes from RD.BoardCol.IN, so moving a box to another tab changes every text with it.
 *
 * Then the names (owner's brief, 2026-12-27: a line names a control as the panel prints it): "under Heaters" is "under HEATER" there, because the panel's boxes are the old board's own tiles. SAID and NAMES below; a name that is only talked about stays.
 * tab(s, home)    the tabs alone.   text(s, home)   the tabs, then the names. home: the tab the walkthrough is at home in; a control that stands there is said to stand there. Else the first tab that holds it. A control over the tabs needs no tab: the word goes.
 * step(st, home)  a workstep: the one tab that holds every control of its actions stands over the list (`tab`), or none when all of them are over the tabs or no tab holds them all; then each action names its own.
 * all(o, home)    every text of an authored table, in place; KEEP are ids, commands and numbers. Twice changes nothing.
 * list(o)         for a check (test/run_tab_names13.js): every phrase that names a tab the board does not have, a tab that does not hold the control, or a name the panel does not print. */
(function () {
  'use strict';
  var RD = window.RD = window.RD || {}, OLD = '(Reactor|Primary pressure|Primary inventory|Containment|Secondary|Turbine|Emergency) tab';
  /* the first name that stands in the sentence decides; so the longer and the rarer ones first */
  var BOX = [['under RCP', 'rcp'], ['beside AFW', 'valves'], ['beside BLOCK', 'valves'], ['beside MSIV', 'valves'], ['AUX FEED', 'afw'], ['SG FEED', 'feed'], ['under HEATER', 'pzr'], ['HEATER box', 'pzr'], ['under SPRAY', 'pzr'], ['SPRAY box', 'pzr'], ['SET PZR', 'pzr'], ['DUMP SETPOINT', 'dump'], ['STEAM DUMP', 'dump'], ['ATMOS DUMP', 'adv'],
    ['HX SPLIT', 'rhr'], ['COOLDOWN', 'rhr'], ['under RHR', 'rhr'], ['ACCUMULATORS', 'accum'], ['accumulator reads', 'accum'], ['under ECCS', 'eccs'], ['LETDOWN', 'ltd'], ['under CHARGING', 'chg'], ['WATER TEMP', 'cond'], ['under SHUTDOWN', 'shut'], ['SHUTDOWN reads', 'shut'], ['SHUTDOWN does', 'shut'], ['CONTROL and SHUTDOWN', 'shut'], ['RATE', 'turbine'],   // the panel's own names first: a text already turned stays as it is
    ['1/M', 'om'], ['TRIP BLOCKS', 'blocks'], ['does not read BLOCKED', 'blocks'], ['ROD MG', 'mg'], ['Shutdown rod', 'shut'], ['WITHDRAW under Shut', 'shut'], ['Load rate', 'turbine'], ['LATCH', 'turbine'], ['UNLOAD', 'turbine'], ['Feed by hand', 'feed'], ['Main feed', 'feed'], ['RESTORE', 'feed'],
    ['yellow tag', 'valves'], ['Steam to air reads', ''], ['Steam to air 0', ''], ['Pressure under Steam dump', ''], ['Auxiliary feed', 'afw'], ['Block valve', 'valves'], ['Relief valve', 'valves'], ['Main steam valve', 'valves'], ['Dump setting', 'dump'], ['Steam dump', 'dump'], ['Steam to air', 'adv'], ['Opens at', 'adv'], ['oolant pump', 'rcp'], ['Coolant flow', 'rcp'], ['Margin to trip', ''],
    ['Pressure setting', 'pzr'], ['Primary pressure', 'pzr'], ['Heaters', 'pzr'], ['Spray', 'pzr'], ['Cooler flow', 'rhr'], ['Cooldown rate', 'rhr'], ['ALIGN', 'rhr'], ['ISOLATE is', 'rhr'], ['Cooldown system', 'rhr'], ['Accumulator', 'accum'], ['Safety injection', 'eccs'], ['Letdown', 'ltd'], ['Charging', 'chg'], ['Cooling water', 'cond'],
    ['Boron target', 'boron'], ['BORON', 'boron'], ['\u0394REF', 'rod'], ['Control rods', 'rod'], ['WITHDRAW', 'rod'], ['INSERT', 'rod'], ['Startup rate', 'rod'], ['Source range', 'om'], ['TRIP is lit', 'load'], ['STOP', 'eccs']];
  var HOME = { pwr_heatup: 'cooldown', pwr_cooldown: 'cooldown', pwr_startup: 'startup', pwr_raise_power: 'power', pwr_lower_power: 'power', pwr_hold_power: 'power', pwr_grid_day: 'power', pwr_sg_level: 'power', pwr_pressure_control: 'power', pwr_shutdown: 'startup' };
  var KEEP = {}; 'cmd hl hl_watch until id category manual_ref from p op guard replay_then ramp num trend inject plant ic key kind control'.split(' ').forEach(function (k) { KEEP[k] = 1; });
  var EACH = new RegExp('(^|[^.;\\n]*?)(\\b[Oo]n the |\\b)' + OLD + '(: |, | |)([^.;\\n]*)', 'g');
  /* the names as the panel prints them */
  var UNDER = { 'Reactor coolant pump': 'RCP', 'Coolant pump': 'RCP', Heaters: 'HEATER', Spray: 'SPRAY', 'Main feed': 'SG FEED', 'Auxiliary feed': 'AUX FEED', 'Steam dump': 'STEAM DUMP', 'Steam to air': 'ATMOS DUMP', 'Safety injection': 'ECCS', Letdown: 'LETDOWN', Charging: 'CHARGING', 'Cooldown system (RHR)': 'RHR', 'Control rods': 'CONTROL', 'Shutdown rods': 'SHUTDOWN', Accumulator: 'ACCUMULATORS' },
    BOXES = { 'Boron target': 'the BORON box', 'Feed by hand': 'the SG FEED box', 'Spray by hand': 'the SPRAY box', 'Power by hand': 'the HEATER box', 'Opens at': 'the ATMOS DUMP box', 'Pressure setting': 'SET PZR PRESSURE', 'Dump setting': 'DUMP SETPOINT', 'Load rate': 'RATE', 'Cooler flow': 'HX SPLIT', 'Cooling water': 'WATER TEMP', Load: 'LOAD' },
    STATES = { 'Steam dump': 1, 'Main feed': 1, 'Auxiliary feed': 1, Letdown: 1, Charging: 1, 'Safety injection': 1 };
  function alt(o) { return Object.keys(o).sort(function (a, b) { return b.length - a.length; }).map(function (n) { return n.replace(/[()]/g, '\\$&'); }).join('|'); }
  function cap(b, w) { return /(^|[.!?:]\s+)$/.test(b) ? up(w) : w; }
  var SAID = [
    [/\bTAVG, ARMED, MAN n%, NO VACUUM, NO CIRC WTR, LO TAVG or CLOSED\b/g, 'HOLDS TEMP, ARMED, MAN n%, NO VACUUM, NO CIRC WTR, TOO COLD or CLOSED'], [/\bLO TAVG\b/g, 'TOO COLD'], [/\bSTM PRESS\b/g, 'HOLDS PRESSURE'], [/\b((?:in|to) )TAVG\b/g, '$1HOLDS TEMP'], [/\bTAVG means\b/g, 'HOLDS TEMP means'], [/\bTAVG (?=with it on line)/g, 'HOLDS TEMP '], [/\bAUX FEED WATER\b/g, 'AUX FEED'],   // the dump's words and the short name on this panel
    [/\bbeside Safety injection\b/g, 'beside ECCS'], [/\bThe line beside SCRAM names the first cause\b/g, 'The alarm list names the first cause'], [/\bGREEN ON THIS CARD MEANS\b/g, 'GREEN MEANS'], [/\bThe panel below shows the flow\b/g, 'The diagram shows the flow'], [/ ROD STOP on Panel A\b/g, ' ROD STOP in the alarm list'],
    [/ under (?:Neutrons|Trips|Core)\b/g, ''], [/"In the coolant"/g, 'Boron on the diagram'],
    [/\bHolds (?:under Steam dump )?((?:then )?reads?) Steam pressure\b/g, 'STEAM DUMP $1 HOLDS PRESSURE'], [/\bHolds (?:under Steam dump )?((?:then )?reads?) Coolant temp\b/g, 'STEAM DUMP $1 HOLDS TEMP'],
    [/\bPressure under Steam dump\b/g, 'Steam pressure'], [/\b[Cc]lick the yellow tag, then press OPEN\b/g, 'press OPEN beside AFW'], [/\bUnder Auxiliary feed, press OPEN beside Valve\b/g, 'Press OPEN beside AFW'],
    [/\bbeside Block valve\b/g, 'beside BLOCK'], [/\bCLOSE, Block valve\b/g, 'CLOSE beside BLOCK'], [/\bbeside Main steam valve(?: \(MSIV\))?/g, 'beside MSIV'], [/\bbeside Coolant pump\b/g, 'under RCP'], [/\bunder Accumulator\b/g, 'beside ACCUMULATORS'],
    [new RegExp('\\b([Uu]nder) (' + alt(UNDER) + ')(?![a-z])', 'g'), function (m, u, n) { return u + ' ' + UNDER[n]; }],
    [/\bControl rods and Shutdown rods both\b/g, 'CONTROL and SHUTDOWN both'],
    [/\b(Control|Shutdown) rods ((?:then |still |now )?)(reads?|do not read)\b/g, function (m, a, t, r) { return a.toUpperCase() + ' ' + t + (r === 'do not read' ? 'does not read' : 'reads'); }],
    [/\b(Control|Shutdown) rods (?=to read\b|\d)/g, function (m, a) { return a.toUpperCase() + ' '; }], [/\b(near|compare|Check|[Tt]he) (Control|Shutdown) rods (?=\d|with\b|and Boron|number)/g, function (m, b, a) { return b + ' ' + a.toUpperCase() + ' '; }],
    [new RegExp('(^|[.!?:]\\s+|, )?\\b(in|above|below|[Ss]et|and|then) (' + alt(BOXES) + ')(?=[,.]| and press| above| below|$)', 'g'), function (m, a, b, n) { return n === 'Boron target' && !/^(in|[Ss]et)$/.test(b) ? m : (a || '') + b + ' ' + BOXES[n]; }],
    [/\b(Spray|Power|Feed) by hand (will read|then reads|reads)\b/g, function (m, b, r) { return 'The ' + { Spray: 'SPRAY', Power: 'HEATER', Feed: 'SG FEED' }[b] + ' box ' + r; }],
    [/(\u0394REF(?:, | is a reading ))under (?:Control rods|CONTROL)(?![A-Za-z])/g, '$1under SCRAM'],   // its bar stands between SCRAM and CONTROL
    [/(?<!\b[Aa] )\bCooldown rate\b/g, 'COOLDOWN'], [/\bunder CONTROL until they read\b/g, 'under CONTROL until it reads'],
    [/\bBoron target\b/g, 'BORON'], [/\bPressure setting\b/g, 'SET PZR PRESSURE'], [/\bDump setting\b/g, 'DUMP SETPOINT'], [/\bLoad rate\b/g, 'RATE'], [/\bCooler flow\b/g, 'HX SPLIT'], [/\bSpray by hand\b/g, 'the SPRAY box'], [/\bPower by hand\b/g, 'the HEATER box'], [/\bFeed by hand\b/g, 'the SG FEED box'],
    [/\bLoad (?=reads?\b|does not read)/g, 'LOAD '], [/\bAccumulator (?=(?:then )?reads?\b)/g, 'the accumulator '],
    [new RegExp('\\b(' + alt(STATES) + ') (?=(?:then |does not |still |to )?reads? (?:[A-Z]{3}))', 'g'), function (m, n) { return UNDER[n] + ' '; }], [new RegExp('\\b(' + alt(STATES) + ') (?=on the [A-Z][a-z, ]+ tab\\b)', 'g'), function (m, n) { return UNDER[n] + ' '; }]
  ];
  function boxOf(t) { var b; BOX.some(function (q) { if (t.indexOf(q[0]) < 0) return false; b = q[1]; return true; }); return b; }
  function where(sentence, home) {   // undefined: it names no control; null: it needs no tab
    var C = RD.BoardCol, b = boxOf(sentence); if (b === undefined) return undefined; if (!b || C.TOP.indexOf(b) >= 0) return null;
    var L = Object.keys(C.IN).filter(function (t) { return C.IN[t].indexOf(b) >= 0; }); return C.TABS[L.indexOf(home) >= 0 ? home : L[0]];
  }
  function up(t) { return t.charAt(0).toUpperCase() + t.slice(1); }
  function tab(s, home) {
    if (typeof s !== 'string' || s.indexOf(' tab') < 0) return s;
    return s.replace(EACH, function (m, before, on, tab, sep, after) {
      var w = where(after, home); if (w === undefined || before.trim() && sep !== ': ') { var w1 = where(before, home); w = w1 === undefined ? w : w1; } if (w === undefined && tab === 'Emergency') return m; if (w === undefined) w = null;
      if (tab === 'Emergency' && RD.BoardCol.IN.emergency.some(function (b) { return BOX.some(function (q) { return q[1] === b && (after + before).indexOf(q[0]) >= 0; }); })) return m;
      if (w) return before + on + w + ' tab' + sep + after; if (sep === ': ' || !before.trim()) return before + up(after);
      return before.replace(/(,? and)?,? $/, function (q, and) { return and ? and + ' ' : ''; }) + (sep === ', ' && !/,? and,? $/.test(before) ? ' ' : /,? and,? $/.test(before) || sep === '' ? '' : sep) + after;
    });
  }
  function text(s, home) { if (typeof s !== 'string' || !/[A-Z"]/.test(s)) return s; var t = tab(s.replace(/\bTRIP is lit on the Turbine tab\. Press LATCH\b/g, 'TRIP is lit. On the Turbine tab, press LATCH'), home), low = /^[a-z]/.test(s); SAID.forEach(function (r) { t = t.replace(r[0], r[1]); }); return low ? t : t.replace(/(^|[.!?] )(the|press)\b/g, function (m, a, b) { return a + up(b); }); }
  /* the boxes the actions of a step press, type in or read */
  function boxes(st, most) { var o = {}; (st.do || []).forEach(function (d) { if (most && (d.sd || d.block)) return; [d.t, d.line, d.t_1m, d.t_num].forEach(function (t) { if (!t) return; t.replace(/\b(?:Leave|Do not) [^.]*/g, '').split(/(?:[.;]|, then) /).forEach(function (q) { var b = boxOf(q); if (b && RD.BoardCol.TOP.indexOf(b) < 0) o[b] = 1; }); }); }); return Object.keys(o); }
  function step(st, home) {
    var C = RD.BoardCol, B = boxes(st), M = boxes(st, 1), K = Object.keys(C.IN), n = function (t, L) { return (L || B).filter(function (b) { return C.IN[t].indexOf(b) >= 0; }).length; };   // M: without the lines that lead back from a slip (a shutdown rod pressed in, a trip block lost). They are seldom shown and do not choose the tab
    var best = K.slice().sort(function (a, b) { return n(b, M) - n(a, M) || (b === home) - (a === home) || n(b) - n(a) || K.indexOf(a) - K.indexOf(b); })[0];
    st.at = B.length ? best : home;   // the tab this step is at: its texts and the light on the tabs prefer it
    if (!st.tab) return st.at;
    if (M.length && n(best, M) === M.length) { st.tab = C.TABS[best]; var W = BOX.filter(function (q) { return q[1] && C.IN[best].indexOf(q[1]) >= 0; }).map(function (q) { return q[0].replace(/[\/()]/g, '\\$&'); }); if (RD.CklShort) RD.CklShort.ON_TAB[st.tab] = new RegExp(W.concat(['BLOCK', 'Plot point', 'OPEN', 'CLOSE', 'AUTO', 'ECCS', 'RCP', 'SG FEED', 'AUX FEED', 'STEAM DUMP', 'DUMP SETPOINT', 'HX SPLIT', 'RATE\\b', 'HEATER', 'SPRAY', 'SET PZR', 'LETDOWN', 'RHR', 'SHUTDOWN']).join('|')); return best; }
    delete st.tab; if (B.length) st.do.forEach(function (d) { ['t', 'line', 't_1m', 't_num'].forEach(function (k) { if (!d[k] || / tab\b/.test(d[k])) return; var w = where(d[k], st.at); if (w) d[k] = /^(Press|Type|Check|Wait|Read|Watch|Set|Lower|Raise|Hold|If|When)\b/.test(d[k]) ? w + ' tab: ' + d[k].charAt(0).toLowerCase() + d[k].slice(1) : w + ' tab: ' + d[k]; }); });
    return st.at;
  }
  var DONE = typeof WeakSet === 'function' ? new WeakSet() : null;
  function all(o, home) { if (DONE) { if (DONE.has(o)) return o; DONE.add(o); } var h = o.id && HOME[o.id] || HOME[o.leg] || home; if (o.steps && o.steps.forEach && o.steps[0] && typeof o.steps[0] === 'object') o.steps.forEach(function (st) { step(st, h); }); if (o.at && RD.BoardCol.IN[o.at]) h = o.at;
    Object.keys(o).forEach(function (k) { var v = o[k]; if (typeof v === 'string') { if (KEEP[k] || k === 'tab' || k === 'at' || k === 'next' && !/ /.test(v)) return; var t = text(v, h); if (t !== v) o[k] = t; } else if (v && typeof v === 'object' && !KEEP[k]) all(v, h); }); return o; }
  RD.BoardTabWords = { text: text, tab: tab, all: all, step: step, boxOf: boxOf, BOX: BOX, UNDER: UNDER, BOXES: BOXES, list: list };
  /* what is wrong in the finished texts of a table */
  function list(o) {
    var L = [], T = RD.BoardCol.TABS, IN = RD.BoardCol.IN, ID = {}; Object.keys(T).forEach(function (k) { ID[T[k]] = k; }); var TAB = '(' + Object.keys(ID).join('|') + ')', bad = new RegExp('\\b(?:under|beside|in|type [^ ]+ in) (' + alt(UNDER) + '|' + alt(BOXES) + ')(?=[,.;]| and press| reads|$)', 'g');
    function line(t, at) {
      (t.match(/\b[A-Z][a-z]+(?: pressure| inventory|, cooldown| power)? tab\b/g) || []).forEach(function (m) { if (!ID[m.slice(0, -4)] && !/^(The|This|That|Its|Same|Each|One)\b/.test(m) && !/^(Alarms|Failure|Failures|Walkthroughs|Walkthrough|Instructor|Indications) tab/.test(m)) L.push(at + ' no such tab: ' + m); });
      var m, re = new RegExp('([^.;]*?)(?:[Oo]n the )?' + TAB + ' tab((?:(?!' + TAB + ' tab)[^.;])*)', 'g'); while ((m = re.exec(t))) { var b = boxOf(m[3]); if (b === undefined || !/^:/.test(m[3]) && boxOf(m[1])) b = boxOf(m[1]) || b; if (!b || RD.BoardCol.TOP.indexOf(b) >= 0) { if (b !== undefined) L.push(at + ' needs no tab: ' + t); continue; } if (IN[ID[m[2]]].indexOf(b) < 0) L.push(at + ' ' + b + ' is not on ' + m[2] + ': ' + t); }
      while ((m = bad.exec(t))) L.push(at + ' the panel does not print "' + m[1] + '": ' + t);
    }
    (function go(o, at) { if (o.do && o.do.forEach && o.tab !== undefined) boxes(o, 1).forEach(function (b) { if (!ID[o.tab] || IN[ID[o.tab]].indexOf(b) < 0) L.push(at + ' ' + b + ' is not on the tab over the list, ' + o.tab); });
      Object.keys(o).forEach(function (k) { var v = o[k]; if (KEEP[k] || k === 'tab' || k === 'at') return; if (typeof v === 'string') line(v, at + '.' + k); else if (v && typeof v === 'object') go(v, at + '.' + (v.id || k)); }); })(o, ''); return L;
  }
})();
