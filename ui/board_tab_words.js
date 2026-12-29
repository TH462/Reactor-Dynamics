/* RD.BoardTabWords: where a text says a control stands. The texts are written once, with the tabs of the board before 1.13 ("Secondary tab: press AUTO under Main feed"; the phone still has those tabs). This one table says which box each
 * named control stands in; which tab holds the box comes from RD.BoardCol.IN, so moving a box to another tab changes every text with it.
 *
 * Then the names (owner's brief, 2026-12-27: a line names a control as the panel prints it): "under Heaters" is "under HEATER" there, because the panel's boxes are the old board's own tiles. SAID and NAMES below; a name that is only talked about stays.
 * tab(s, home)    the tabs alone.   text(s, home)   the tabs, then the names. home: the tab the walkthrough is at home in; a control that stands there is said to stand there. Else the first tab that holds it. A control over the tabs needs no tab: the word goes.
 * step(st, home)  a workstep: the one tab that holds every control of its actions stands over the list (`tab`), or none when all of them are over the tabs or no tab holds them all; then each action names its own.
 * all(o, home)    every text of an authored table, in place; KEEP are ids, commands and numbers. Twice changes nothing.
 * undo()          the authored texts again, before all() goes over them for the other arrangement of the tabs (Settings, Control tabs; RD.BoardCol.arrange).
 * place(s, how)   a text that already has the panel's own names (`proc` lines, ui/procedures.js, the manual of the new board): its tabs are those of the arrangement in use; with how.add a control in no named tab gets its own; "the same tab" becomes a name where it is another one. So nobody writes a second list.
 * list(o)         for a check (test/run_tab_names13.js): every phrase that names a tab the board does not have, a tab that does not hold the control, or a name the panel does not print. */
(function () {
  'use strict';
  var RD = window.RD = window.RD || {}, OLD = '(Reactor|Primary pressure|Primary inventory|Containment|Secondary|Turbine|Emergency) tab';
  /* the first name that stands in the sentence decides; so the longer and the rarer ones first */
  var BOX = [['under RCP', 'rcp'], ['beside AUX VALVE', 'afwv'], ['beside BLOCK VALVE', 'block'], ['beside MSIV', 'msiv'], ['beside PORV', 'porv'], ['AUX FEED', 'afw'], ['SG FEED', 'feed'], ['under HEATER', 'pzr'], ['HEATER box', 'pzr'], ['under SPRAY', 'pzr'], ['SPRAY box', 'pzr'], ['SET PZR', 'pzr'], ['DUMP SETPOINT', 'dump'], ['STEAM DUMP', 'dump'], ['ATMOS DUMP', 'adv'],
    ['HX SPLIT', 'rhr'], ['COOLDOWN', 'rhr'], ['under RHR', 'rhr'], ['ACCUMULATORS', 'accum'], ['accumulator reads', 'accum'], ['under ECCS', 'eccs'], ['LETDOWN', 'ltd'], ['under CHARGING', 'chg'], ['OUTSIDE WATER', 'cond'], ['under SHUTDOWN', 'shut'], ['SHUTDOWN reads', 'shut'], ['SHUTDOWN does', 'shut'], ['CONTROL and SHUTDOWN', 'shut'], ['RATE', 'turbine'],   // the panel's own names first: a text already turned stays as it is
    ['1/M', 'om'], ['TRIP BLOCKS', 'blocks'], ['does not read BLOCKED', 'blocks'], ['ROD MG', 'mg'], ['Shutdown rod', 'shut'], ['WITHDRAW under Shut', 'shut'], ['Load rate', 'turbine'], ['LATCH', 'turbine'], ['UNLOAD', 'turbine'], ['Feed by hand', 'feed'], ['Main feed', 'feed'], ['RESTORE', 'feed'],
    ['yellow tag', 'afwv'], ['Steam to air reads', ''], ['Steam to air 0', ''], ['Pressure under Steam dump', ''], ['Auxiliary feed', 'afw'], ['Block valve', 'block'], ['Relief valve', 'porv'], ['Main steam valve', 'msiv'], ['Dump setting', 'dump'], ['Steam dump', 'dump'], ['Steam to air', 'adv'], ['Opens at', 'adv'], ['oolant pump', 'rcp'], ['Coolant flow', 'rcp'], ['Margin to trip', ''],
    ['Pressure setting', 'pzr'], ['Primary pressure', 'pzr'], ['Heaters', 'pzr'], ['Spray', 'pzr'], ['Cooler flow', 'rhr'], ['Cooldown rate', 'rhr'], ['ALIGN', 'rhr'], ['ISOLATE is', 'rhr'], ['Cooldown system', 'rhr'], ['Accumulator', 'accum'], ['Safety injection', 'eccs'], ['Letdown', 'ltd'], ['Charging', 'chg'], ['Cooling water', 'cond'],
    ['Boron target', 'boron'], ['BORON', 'boron'], ['\u0394REF', 'rod'], ['Control rods', 'rod'], ['Rod speed', 'rod'], ['WITHDRAW', 'rod'], ['INSERT', 'rod'], ['Startup rate', 'rod'], ['Source range', 'om'], ['TRIP is lit', 'load'], ['STOP', 'eccs']];
  var HOME = { pwr_heatup: 'cooldown', pwr_cooldown: 'cooldown', pwr_startup: 'startup', pwr_raise_power: 'power', pwr_lower_power: 'power', pwr_hold_power: 'power', pwr_grid_day: 'power', pwr_sg_level: 'power', pwr_pressure_control: 'power', pwr_shutdown: 'startup' };
  var KEEP = {}; 'cmd hl hl_watch until id category manual_ref from p op guard replay_then ramp num trend inject plant ic key kind control'.split(' ').forEach(function (k) { KEEP[k] = 1; });
  var EACH = new RegExp('(^|[^.;\\n]*?)(\\b[Oo]n the |\\b)' + OLD + '(: |, | |)([^.;\\n]*)', 'g');
  /* the names as the panel prints them */
  var UNDER = { 'Reactor coolant pump': 'RCP', 'Coolant pump': 'RCP', Heaters: 'HEATER', Spray: 'SPRAY', 'Main feed': 'SG FEED', 'Auxiliary feed': 'AUX FEED', 'Steam dump': 'STEAM DUMP', 'Steam to air': 'ATMOS DUMP', 'Safety injection': 'ECCS', Letdown: 'LETDOWN', Charging: 'CHARGING', 'Cooldown system (RHR)': 'RHR', 'Control rods': 'CONTROL', 'Shutdown rods': 'SHUTDOWN', Accumulator: 'ACCUMULATORS' },
    BOXES = { 'Boron target': 'the BORON box', 'Feed by hand': 'the SG FEED box', 'Spray by hand': 'the SPRAY box', 'Power by hand': 'the HEATER box', 'Opens at': 'the ATMOS DUMP box', 'Pressure setting': 'SET PZR PRESSURE', 'Dump setting': 'DUMP SETPOINT', 'Load rate': 'RATE', 'Cooler flow': 'HX SPLIT', 'Cooling water': 'OUTSIDE WATER', Load: 'LOAD' },
    STATES = { 'Steam dump': 1, 'Main feed': 1, 'Auxiliary feed': 1, Letdown: 1, Charging: 1, 'Safety injection': 1 };
  function alt(o) { return Object.keys(o).sort(function (a, b) { return b.length - a.length; }).map(function (n) { return n.replace(/[()]/g, '\\$&'); }).join('|'); }
  function cap(b, w) { return /(^|[.!?:]\s+)$/.test(b) ? up(w) : w; }
  var SAID = [
    [/\b([Pp]ress STOP under (?:Auxiliary feed|Safety injection))\.$/, '$1, then CONFIRM? if it asks.'],   // on this panel the key asks while the pumps run (TWICE, ui/diagram/board/pwr_board_wiring.js); the other boards take one press
    [/\bBoron target and "In the coolant" are over\b/g, 'The BORON box and Boron on the diagram are over'], [/"In the coolant" (?=(?:plus|minus) \d)/g, 'the diagram\'s number '],
    [/\bThe line named Holds then reads Steam pressure\b/g, 'STEAM DUMP then reads HOLDS PRESSURE'], [/\bSteam dump holds Coolant temp, not ARMED\b/g, 'STEAM DUMP reads HOLDS TEMP, not ARMED'],
    [/\bTAVG, ARMED, MAN n%, NO VACUUM, NO CIRC WTR, LO TAVG or CLOSED\b/g, 'HOLDS TEMP, ARMED, MAN n%, NO VACUUM, NO CIRC WTR, TOO COLD or CLOSED'], [/\bLO TAVG\b/g, 'TOO COLD'], [/\bSTM PRESS\b/g, 'HOLDS PRESSURE'], [/\b((?:in|to) )TAVG\b/g, '$1HOLDS TEMP'], [/\bTAVG means\b/g, 'HOLDS TEMP means'], [/\bTAVG (?=with it on line)/g, 'HOLDS TEMP '], [/\bAUX FEED WATER\b/g, 'AUX FEED'], [/\bMAN\b/g, 'MANUAL'],   // the dump's words and the short name on this panel
    [/\bbeside Safety injection\b/g, 'beside ECCS'], [/\bThe line beside SCRAM names the first cause\b/g, 'The alarm list names the first cause'], [/\bGREEN ON THIS CARD MEANS\b/g, 'GREEN MEANS'], [/\bThe panel below shows the flow\b/g, 'The diagram shows the flow'], [/ ROD STOP on Panel A\b/g, ' ROD STOP in the alarm list'],
    [/ under (?:Neutrons|Trips|Core)\b/g, ''], [/"In the coolant"/g, 'Boron on the diagram'],
    [/\bHolds (?:under Steam dump )?((?:then )?reads?) Steam pressure\b/g, 'STEAM DUMP $1 HOLDS PRESSURE'], [/\bHolds (?:under Steam dump )?((?:then )?reads?) Coolant temp\b/g, 'STEAM DUMP $1 HOLDS TEMP'],
    [/\bPressure under Steam dump\b/g, 'Steam pressure'], [/\b[Cc]lick the yellow tag, then press OPEN\b/g, 'press OPEN beside AUX VALVE'], [/\bUnder Auxiliary feed, press OPEN beside Valve\b/g, 'Press OPEN beside AUX VALVE'],
    [/\bbeside Block valve\b/g, 'beside BLOCK VALVE'], [/\bunder Rod speed\b/g, 'under CONTROL'] /* the three keys have a row of their own on the phone */, [/\bCLOSE, Block valve\b/g, 'CLOSE beside BLOCK VALVE'], [/\bbeside Main steam valve(?: \(MSIV\))?/g, 'beside MSIV'], [/\bbeside Coolant pump\b/g, 'under RCP'], [/\bunder Accumulator\b/g, 'beside ACCUMULATORS'],
    [new RegExp('\\b([Uu]nder) (' + alt(UNDER) + ')(?![a-z])', 'g'), function (m, u, n) { return u + ' ' + UNDER[n]; }],
    [/\bControl rods and Shutdown rods both\b/g, 'CONTROL and SHUTDOWN both'],
    [/\b(Control|Shutdown) rods ((?:then |still |now )?)(reads?|do not read)\b/g, function (m, a, t, r) { return a.toUpperCase() + ' ' + t + (r === 'do not read' ? 'does not read' : 'reads'); }],
    [/\b(Control|Shutdown) rods (?=to read\b|\d)/g, function (m, a) { return a.toUpperCase() + ' '; }], [/\b(near|compare|Check|[Tt]he) (Control|Shutdown) rods (?=\d|with\b|and Boron|number)/g, function (m, b, a) { return b + ' ' + a.toUpperCase() + ' '; }],
    [new RegExp('(^|[.!?:]\\s+|, )?\\b(in|above|below|[Ss]et|and|then) (' + alt(BOXES) + ')(?=[,.]| and press| above| below|$)', 'g'), function (m, a, b, n) { return n === 'Boron target' && !/^(in|[Ss]et)$/.test(b) ? m : (a || '') + b + ' ' + BOXES[n]; }],
    [/\b(Spray|Power|Feed) by hand (will read|then reads|reads)\b/g, function (m, b, r) { return 'The ' + { Spray: 'SPRAY', Power: 'HEATER', Feed: 'SG FEED' }[b] + ' box ' + r; }],
    [/(\u0394REF(?:, | is a reading ))under (?:Control rods|CONTROL)(?![A-Za-z])/g, '$1under SCRAM'],   // its bar stands between SCRAM and CONTROL
    [/(?<!\b[Aa] )\bCooldown rate\b/g, 'COOLDOWN'], [/\bunder CONTROL until they read\b/g, 'under CONTROL until it reads'],
    [/\bBoron target\b/g, 'BORON'], [/\bPressure setting\b/g, 'SET PZR PRESSURE'], [/\bDump setting\b/g, 'DUMP SETPOINT'], [/\bLoad rate\b/g, 'RATE'], [/\bCooler flow\b/g, 'HX SPLIT'], [/\bSpray by hand\b/g, 'the SPRAY box'], [/\bPower by hand\b/g, 'the HEATER box'], [/\bFeed by hand\b/g, 'the SG FEED box'],
    [/(?<!\bTurbine )(?<!\bTURBINE )\bLoad\b(?! (?:the|it|Setpoint|Rejection|Limit)\b)/g, 'LOAD'],   // everywhere: one step wrote "Type 50 in LOAD" and "Leave Load alone" of the same box (writing review, 2026-12-28)
    [/\bAccumulator (?=(?:then )?reads?\b)/g, 'the accumulator '],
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
  /* ---- place(): the names the panel prints, each with its box. What stands in brackets or quotes names nothing to press */
  var AT = [[/(?:\b(?:beside|under) )?\bAUX VALVE\b/g, 'afwv'], [/(?:\b(?:beside|under) )?\bBLOCK VALVE\b/g, 'block'], [/\b(?:beside|under) MSIV\b/g, 'msiv'], [/\b(?:beside|under) PORV\b/g, 'porv'], [/\bAUX FEED(?: WATER)?\b/g, 'afw'], [/\bSG FEED(?: box)?\b|(?<!\breads )\bRESTORE\b/g, 'feed'], [/\b(?:HEATER|SPRAY)\b(?: box)?|\bSET PZR PRESSURE\b/g, 'pzr'], [/\bSTEAM DUMP\b|\bDUMP SETPOINT\b/g, 'dump'],
    [/\bATMOS DUMP\b(?: box)?/g, 'adv'], [/\bHX SPLIT\b|\bCOOLDOWN\b|\b(?:under|beside) RHR\b|\bALIGN\b/g, 'rhr'], [/\bACCUMULATORS\b/g, 'accum'], [/\bECCS\b/g, 'eccs'], [/\bLETDOWN\b/g, 'ltd'], [/\bunder CHARGING\b/g, 'chg'], [/\bOUTSIDE WATER\b/g, 'cond'], [/(?:\b(?:under|beside) )?\bSHUTDOWN\b/g, 'shut'], [/\bRATE\b|\bLATCH\b|\bUNLOAD\b/g, 'turbine'], [/\b1\/M PLOT\b(?! window)/g, 'om'],
    [/\bTRIP BLOCKS\b(?: list)?/g, 'blocks'], [/\bROD MG\b/g, 'mg'], [/\b(?:beside|under) RCP\b/g, 'rcp'], [/\bBORON\b(?: box)?/g, 'boron']];
  function every() { var A = RD.BoardCol.ARR, L = []; Object.keys(A).forEach(function (a) { Object.keys(A[a].TABS).forEach(function (k) { L.push(A[a].TABS[k]); }); }); return L.sort(function (a, b) { return b.length - a.length; }); }
  var ALSO = [[/\bCHARGING\b/g, 'chg'], [/\bRHR\b/g, 'rhr'], [/\bPORV\b/g, 'porv'], [/\bMSIV\b/g, 'msiv'], [/\bRCP\b/g, 'rcp']];   // names that prose uses without "under"; a line to do says where to press
  var NAME, GROUP;
  function found(q, prose) {   // the boxes named in a sentence, in order: [box, from, to]. "HEATER and SPRAY" is one
    var m = q.replace(/\([^)]*\)|"[^"]*"/g, function (x) { return x.replace(/[^]/g, '\u0001'); }), L = []; (prose ? AT.concat(ALSO) : AT).forEach(function (a) { m = m.replace(a[0], function (x) { var i = arguments[arguments.length - 2]; L.push([a[1], i, i + x.length]); return x.replace(/[^]/g, '\u0001'); }); });
    L.sort(function (a, b) { return a[1] - b[1]; }); return L.reduce(function (A, b) { var p = A[A.length - 1]; if (p && p[0] === b[0] && /^(?: and |, )(?:under )?$/.test(q.slice(p[2], b[1]))) p[2] = b[2]; else A.push(b); return A; }, []);
  }
  function groups(q) { var L = [], m; GROUP.lastIndex = 0; while ((m = GROUP.exec(q))) { var names = [], n; NAME.lastIndex = 0; while ((n = NAME.exec(m[0]))) names.push(n[0]); L.push({ a: m.index, b: m.index + m[0].length, names: names, t: m[0] }); } return L; }
  function place(s, how) {
    how = how || {}; var C = RD.BoardCol; if (typeof s !== 'string' || !/[A-Z]/.test(s)) return s; if (!NAME) { var alts = every().join('|'); NAME = new RegExp(alts, 'g'); GROUP = new RegExp('(?:\\b[Oo]n )?\\bthe same tab\\b|(?:\\b[Oo]n the |\\bthe )?(?:' + alts + ')(?: tab)?(?:(?:, (?:and |or )?| and | or )(?:on )?(?:the )?(?:' + alts + ')(?: tab)?)* tabs?\\b|\\bon every tab\\b', 'g'); }
    var T = C.TABS, IN = C.IN, over = function (b) { return C.TOP.indexOf(b) >= 0; }, holds = function (name, b) { return Object.keys(T).some(function (k) { return T[k] === name && IN[k].indexOf(b) >= 0; }); }, here = how.tab ? [how.tab] : how.last && how.last.here || [], src = how.last && how.last.src || [], A0 = C.ARR.activity, held = function (L, b) { return Object.keys(A0.TABS).some(function (k) { return L.indexOf(A0.TABS[k]) >= 0 && A0.IN[k].indexOf(b) >= 0; }); }, known = (how.known || []).slice(), first = true, last0 = how.last && how.last.b;
    var best = function (b, near) { var L = Object.keys(T).filter(function (k) { return IN[k].indexOf(b) >= 0; }), n = near.concat(here).filter(function (x) { return holds(x, b); })[0]; return n || (L.length ? T[L.indexOf(how.home) >= 0 ? how.home : L[0]] : null); };
    return s.split(/((?<=[a-z)%\d"A-Z][.])\s+(?=[A-Z\u0394"(])|\n)/).map(function (q) {
      if (!/[A-Za-z]/.test(q)) return q; var G = groups(q), B = found(q, !how.add).filter(function (b) { return !over(b[0]); }), own = [];
      var cur = here; G.forEach(function (g, i) {
        g.src = g.names.length ? g.names : null; var lead = /^(?:: |, )/.test(q.slice(g.b, g.b + 2)) && /(?:^|[,;:.] |\b(?:and|then) )$/.test(q.slice(0, g.a)), next = i + 1 < G.length ? G[i + 1].a : q.length, last = i ? G[i - 1].b : 0;
        var after = B.filter(function (b) { return b[1] >= g.b && b[1] < next; }), before = B.filter(function (b) { return b[2] <= g.a && b[1] >= last; }), mine = lead && after.length ? after : before.length ? before.slice(-1) : after.length ? after : last0 ? [last0] : [], one = C.by === 'system' || !g.names.some(function (n) { return mine.some(function (b) { return holds(n, b[0]); }); });
        if (/same tab$/.test(g.t)) {   // "the same tab" is the one named last; where the control beside it stands on another, that one's name
          var m = mine[0] && best(mine[0][0], cur); g.mine = mine; if (!m) return; g.names = [m]; if (cur.indexOf(m) < 0) g.to = (/^[Oo]n /.exec(g.t) || [''])[0] + 'the ' + m + ' tab'; else g.names = cur; own = own.concat(m); cur = g.names; return; }
        g.names = g.names.filter(function (n) { return Object.keys(T).some(function (k) { return T[k] === n; }); });
        if (mine.length && (one || !g.names.length)) { var n = best(mine[0][0], g.names); if (n) { g.names = [n]; g.to = (/^[Oo]n the |^the /.exec(g.t) || [/^on /.test(g.t) ? 'on the ' : ''])[0] + n + ' tab'; } }
        else if (!g.names.length) { g.to = ''; if (q.slice(g.b, g.b + 2) === ': ') g.b += 2; }
        own = own.concat(g.names); if (g.names.length) cur = g.names;
      });
      var put = []; G.forEach(function (g) { if (g.to != null && g.to !== g.t) put.push([g.a, g.b, g.to]); });
      if (how.add && !/^(?:Do not|Leave|Never)\b/.test(q)) { var at = own.length ? own : here; B.forEach(function (b) {
        if (known.indexOf(b[0]) >= 0 || /\b(?:do not|never) [^,;:]*$/i.test(q.slice(0, b[1])) || at.some(function (n) { return holds(n, b[0]); })) return; var n = best(b[0], []); if (!n) return; known.push(b[0]);
        if (!own.length && b === B[0] && !/\b(?:CONTROL|LOAD|SCRAM|FAST|MED|SLOW)\b/.test(q.slice(0, b[1])) && /^(?:Press|Type|Check|Wait|Read|Watch|Set|Lower|Raise|Hold|Open|Close)\b/.test(q)) { put.push(first ? [0, 1, n + ' tab: ' + q.charAt(0).toLowerCase()] : [0, 1, 'On the ' + n + ' tab, ' + q.charAt(0).toLowerCase()]); own.push(n); at = own; }
        else { put.push([b[2], b[2], ' on the ' + n + ' tab']); if (at === here) at = here.concat(n); }
      }); }
      /* the manual, by system: a control to press that the text leaves to the tab named before it ("On the Emergency tab, press OPEN beside PORV. ... press STOP under ECCS") gets the name of its own tab, where that is another one now */
      if (how.gaps) { var now = here, was = src; B.forEach(function (b, i) { G.forEach(function (g) { if (g.b <= b[1] && (!i || g.b > B[i - 1][1])) { if (g.names.length) now = g.names; if (g.src) was = g.src; } }); var next = G.filter(function (g) { return g.a >= b[2]; })[0], has = function (L) { return L.some(function (n) { return holds(n, b[0]); }); };
        if (next && has(next.names) || has(now) || !held(was, b[0]) || !/\b(?:press|type|set|open|click|check|hold|use)\b/i.test(q.slice(0, b[1]))) return; var n = best(b[0], []); put.push([b[2], b[2], ' on the ' + n + ' tab']); now = [n]; own.push(n); cur = now; });
        G.forEach(function (g) { if (g.src) src = g.src; }); if (cur !== here) { here = cur; own = []; } how.last.here = here; how.last.src = src; }
      if (own.length) here = own; if (B.length) last0 = how.last && (how.last.b = B[B.length - 1]) || B[B.length - 1]; B.forEach(function (b) { known.push(b[0]); }); first = false;
      put.sort(function (a, b) { return b[0] - a[0]; }).forEach(function (p) { q = q.slice(0, p[0]) + p[2] + q.slice(p[1]); }); return q;
    }).join('');
  }
  /* the manual of the new board is written By activity. The table of the tabs is made anew from RD.BoardCol.IN; the part about the phone keeps the phone's tabs */
  var SHOWN = { boron: '**BORON**', om: '**1/M PLOT**', blocks: '**TRIP BLOCKS**', mg: '**ROD MG**', shut: '**SHUTDOWN** rods', rcp: '**RCP**', turbine: '**TURBINE**', pzr: '**PRESSURIZER (PZR)** with **SPRAY** and **HEATER**', feed: '**SG FEED**', dump: '**STEAM DUMP**', afw: '**AUX FEED**', adv: '**ATMOS DUMP**', cond: '**OUTSIDE WATER**, the temperature of the water that cools the condenser', ltd: '**LETDOWN**', accum: '**ACCUMULATORS**', rhr: '**RHR**', eccs: '**ECCS**', chg: '**CHARGING**', porv: '**PORV**', block: '**BLOCK VALVE**', msiv: '**MSIV**', afwv: '**AUX VALVE**' };
  function row(a, k) { var A = RD.BoardCol.ARR[a]; return '| **' + A.TABS[k] + '** | ' + Object.keys(A.LETTER).filter(function (l) { return A.LETTER[l] === k; })[0].toUpperCase() + ' | ' + A.IN[k].map(function (b) { return SHOWN[b]; }).join(', ') + ' |'; }
  function manual(md) {
    if (RD.BoardCol.by !== 'system' || !/\| \*\*At power\*\* \| P \||\bAt power tab\b|\bHeatup, cooldown\b|\bStartup tab\b|\bEmergency tab\b/.test(md)) return md; var phone = false, last = {}, S = Object.keys(RD.BoardCol.ARR.system.TABS), n = 0;
    return md.split('\n').map(function (l) { if (/^#/.test(l)) phone = /^### 2\.1\.7\b/.test(l); if (phone) return l; if (/^#/.test(l)) last = {}; if (/^\| \*\*[^*]+\*\* \| [A-Z] \| /.test(l) && n < S.length) return row('system', S[n++]); if (/one for each kind of work/.test(l)) return l.replace('one for each kind of work', 'one for each part of the plant');
      var bold = [], bare = '', w = l.split('**'), to; w.forEach(function (x, i) { if (i % 2) bold.push([x, bare.split(x).length - 1]); bare += x; }); if (!/[A-Z]/.test(bare)) return l; to = place(bare, { last: last, gaps: 1 }); if (to === bare) return l;
      /* the bold marks back: each at the same occurrence of its word */ bold.reverse().forEach(function (b) { var i = -1, k = b[1]; do i = to.indexOf(b[0], i + 1); while (i >= 0 && k--); if (i >= 0) to = to.slice(0, i) + '**' + b[0] + '**' + to.slice(i + b[0].length); }); return to; }).join('\n');
  }
  function text(s, home) { if (typeof s !== 'string' || !/[A-Z"]/.test(s)) return s; var t = tab(s.replace(/\bTRIP is lit on the Turbine tab\. Press LATCH\b/g, 'TRIP is lit. On the Turbine tab, press LATCH'), home), low = /^[a-z]/.test(s); SAID.forEach(function (r) { t = t.replace(r[0], r[1]); }); t = low ? t : t.replace(/(^|[.!?] )(the|press)\b/g, function (m, a, b) { return a + up(b); }); return RD.BoardCol.by === 'system' ? place(t, { home: home }) : t; }
  /* the boxes the actions of a step press, type in or read */
  function boxes(st, most) { var o = {}; (st.do || []).forEach(function (d) { if (most && (d.sd || d.block)) return; [d.t, d.line, d.t_1m, d.t_num].forEach(function (t) { if (!t) return; t.replace(/\b(?:Leave|Do not) [^.]*/g, '').split(/(?:[.;]|, then) /).forEach(function (q) { var b = boxOf(q); if (b && RD.BoardCol.TOP.indexOf(b) < 0) o[b] = 1; }); }); }); return Object.keys(o); }
  function step(st, home) {
    var C = RD.BoardCol, B = boxes(st), M = boxes(st, 1), K = Object.keys(C.IN), n = function (t, L) { return (L || B).filter(function (b) { return C.IN[t].indexOf(b) >= 0; }).length; };   // M: without the lines that lead back from a slip (a shutdown rod pressed in, a trip block lost). They are seldom shown and do not choose the tab
    var best = K.slice().sort(function (a, b) { return n(b, M) - n(a, M) || (b === home) - (a === home) || n(b) - n(a) || K.indexOf(a) - K.indexOf(b); })[0];
    keep(st, 'at', B.length ? best : home);   // the tab this step is at: its texts and the light on the tabs prefer it
    if (!st.tab) return st.at;
    if (M.length && n(best, M) === M.length) { keep(st, 'tab', C.TABS[best]); var W = BOX.filter(function (q) { return q[1] && C.IN[best].indexOf(q[1]) >= 0; }).map(function (q) { return q[0].replace(/[\/()]/g, '\\$&'); }); if (RD.CklShort) keep(RD.CklShort.ON_TAB, st.tab, new RegExp(W.concat(['BLOCK', 'Plot point', 'OPEN', 'CLOSE', 'AUTO', 'ECCS', 'RCP', 'SG FEED', 'AUX FEED', 'STEAM DUMP', 'DUMP SETPOINT', 'HX SPLIT', 'RATE\\b', 'HEATER', 'SPRAY', 'SET PZR', 'LETDOWN', 'RHR', 'SHUTDOWN']).join('|'))); return best; }
    keep(st, 'tab'); if (B.length) st.do.forEach(function (d) { ['t', 'line', 't_1m', 't_num'].forEach(function (k) { if (!d[k] || / tab\b/.test(d[k])) return; var w = where(d[k], st.at); if (w) keep(d, k, /^(Press|Type|Check|Wait|Read|Watch|Set|Lower|Raise|Hold|If|When)\b/.test(d[k]) ? w + ' tab: ' + d[k].charAt(0).toLowerCase() + d[k].slice(1) : w + ' tab: ' + d[k]); }); });
    return st.at;
  }
  var DONE = new WeakSet(), LOG = [];
  function keep(o, k, v) { LOG.push([o, k, o.hasOwnProperty(k), o[k]]); if (v === undefined) delete o[k]; else o[k] = v; }
  function undo() { LOG.reverse().forEach(function (q) { if (q[2]) q[0][q[1]] = q[3]; else delete q[0][q[1]]; }); LOG = []; DONE = new WeakSet(); }
  function all(o, home) { if (DONE.has(o)) return o; DONE.add(o); var h = o.id && HOME[o.id] || HOME[o.leg] || home; if (o.steps && o.steps.forEach && o.steps[0] && typeof o.steps[0] === 'object') o.steps.forEach(function (st) { step(st, h); }); if (o.at && RD.BoardCol.IN[o.at]) h = o.at;
    Object.keys(o).forEach(function (k) { var v = o[k]; if (typeof v === 'string') { if (KEEP[k] || k === 'tab' || k === 'at' || k === 'next' && !/ /.test(v)) return; var t = text(v, h); if (t !== v) keep(o, k, t); } else if (v && typeof v === 'object' && !KEEP[k]) all(v, h); }); return o; }
  RD.BoardTabWords = { text: text, tab: tab, place: place, manual: manual, row: row, found: function (t) { return found(t).map(function (b) { return b[0]; }); }, undo: undo, all: all, step: step, boxOf: boxOf, BOX: BOX, UNDER: UNDER, BOXES: BOXES, list: list };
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
