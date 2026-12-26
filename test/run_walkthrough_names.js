/* run_walkthrough_names.js — every control, tab and reading a walkthrough names is one the new board prints (test/board_names.js reads them out of the board).
 * Static. 1 "<name> tab:" is one of the six;  2 a tab is named before each control under a heading, and that heading is on that tab;  3 the box a number is typed in;
 * 4 the name in front of "reads";  5 no word in capitals that is a card or reading of the board before it;  6 no word for a place (card, column, beside, tile ...);
 * 7 a control outside the always visible rows has its tab named in the step. Each is run again on a broken copy and must red. */
'use strict';
require('../ui/manual_procedures.js');
var B = require('./board_names.js'), S = globalThis.RD.CklShort, pass = 0, fail = 0, esc = function (n) { return n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); };
function ck(n, ok, note) { if (ok) pass++; else fail++; console.log((ok ? '  PASS  ' : '  FAIL  ') + n + (note && !ok ? '\n        ' + note : '')); }
var KEY = {}; Object.keys(B.tabKey).forEach(function (k) { KEY[B.tabKey[k]] = k; });
var ALL = [].concat.apply([], Object.keys(B.heads).map(function (k) { return B.heads[k]; }));
/* a machine or alarm in the step text may share a word with an old card; the player's reading of a CARD is what is looked for */
var OLD = B.OLD;
var PLACE = /\b(card|cards|column|tile|tiles|beside|above the|below the|left of|right of|on the diagram)\b/;
function texts(o, k, path, cb) { if (typeof o === 'string') cb(o, k, path); else if (o && typeof o === 'object') Object.keys(o).forEach(function (i) { if (['industry', 'cmd', 'hl', 'hl_watch', 'until', 'when', 'id', 'category', 'manual_ref', 'next', 'from', 'p', 'op', 'guard', 'replay_then', 'ramp', 'num', 'trend'].indexOf(i) < 0) texts(o[i], i, path + '.' + i, cb); }); }
function find(P) { var b = []; P.forEach(function (p) { texts(p, '', p.id, function (t, k, at) {
    var m, re = /\b([A-Za-z]+) tab\b/g; while ((m = re.exec(t))) if (!KEY[m[1]] && !/^(same|this|a|the|its|each)$/.test(m[1])) b.push(at + ' names a tab "' + m[1] + '": ' + t);
    OLD.forEach(function (n) { var o = new RegExp('\\b' + n + '\\b'); if (o.test(t)) b.push(at + ' names "' + n.replace(/\(.*/, '') + '" of the old board: ' + t); });
    if ((m = PLACE.exec(t)) && /card|column|tile|beside/.test(m[1])) b.push(at + ' says a place, "' + m[1] + '": ' + t);
    re = /\bunder ([A-Z][a-z]+)/g; while ((m = re.exec(t))) { var rest = t.slice(m.index + 6); if (!/^Checks\)/.test(rest) && !ALL.some(function (n) { return rest.indexOf(n) === 0; })) b.push(at + ' has no heading "' + rest.slice(0, 30) + '"'); }
    re = /\b[Tt]ype (?:\d+|\{num\}) (?:in|under) ([^,.]*?)(?: and press|,|\.|$)/g; while ((m = re.exec(t))) if (m[1] !== 'it' && B.boxes.indexOf(m[1]) < 0) b.push(at + ' types in "' + m[1] + '": ' + t);
    /* the name in front of "reads": from the last capital that begins a name */
    re = /([A-Z][a-z]+(?:\.?(?: [a-z]+| [A-Z][a-z]+)\.?){0,3}) reads?\b/g; while ((m = re.exec(t))) { var q = m[1].replace(/( (to|does not|already|now|can|usually|still|may|will|then|both|box|not|also))+$/, ''); if (/ tab$/.test(q)) { q = t.slice(0, m.index + m[1].length).replace(/ on the [A-Z][a-z]+ tab( does not| do not)?$/, ''); } q = q.replace(/ do( not)?$/, ''); if (q !== 'It' && !B.names.some(function (n) { return q.slice(-n.length) === n; }) && !/^(Check|Wait|If|When|After|Once|Until|Then|Leave|It|The|A|This|Both|Below|Above|Reading|Setting|Type)\b.*\b(it|rows|level|box|reading|still|number|button)$/.test(q) && !/ (Setting|state|pressure)$/.test(q)) b.push(at + ' reads "' + q + '": ' + t); }
  });
  /* ON A PHONE SLOW and ΔREF stand on the Reactor tab only (played 2026-12-26: Startup Part 3 step 4 asked for both with the Turbine tab open). The tab the list has open is the step's own, then the last one an action
   * named; an action or closed line that comes at any time (`fix`, `when`) names the tab itself unless the list never leaves the Reactor tab */
  p.steps.forEach(function (s, i) { if (!S.is(s)) return; var open = s.tab || null, only = !s.do.some(function (d) { var m = /\b([A-Z][a-z]+) tab\b/.exec(d.t); return m && !d.fix && m[1] !== 'Reactor'; });
    s.do.forEach(function (d) { var m = /^([A-Z][a-z]+) tab: /.exec(d.t), any = d.fix || d.when; if (m && !any) open = m[1];
      [any && !d.fix ? '' : d.t, d.line || ''].forEach(function (t) { if (/\bSLOW\b|ΔREF/.test(t) && !/Reactor tab|^Then /.test(t) && !(any ? open === 'Reactor' && only : open === 'Reactor')) b.push(p.id + ' step ' + (i + 1) + ' does not name the tab a phone has it on: ' + t); }); }); });
  p.steps.forEach(function (s, i) { if (!S.is(s)) return; if (s.tab && !KEY[s.tab]) { b.push(p.id + ' step ' + (i + 1) + ' names a tab "' + s.tab + '"'); return; } var tab = s.tab ? KEY[s.tab] : null, seen = {}, id = p.id + ' step ' + (i + 1); if (s.tab) { seen[tab] = 1; s.do.forEach(function (d) { if (!d.fix && / tab\b/.test(d.t)) b.push(id + ' has one tab over the list and names another in an action: ' + d.t); }); } s.do.forEach(function (d) {
    d.t.split(/(?=\b[A-Z][a-z]+ tab: )/).forEach(function (t) { var m = /^([A-Z][a-z]+) tab: /.exec(t); if (m) { tab = KEY[m[1]]; seen[tab] = 1; } (t.match(/\bon the [A-Z][a-z]+ tab\b/g) || []).forEach(function (w) { seen[KEY[w.split(' ')[2]]] = 1; });
      ALL.forEach(function (h) { if (new RegExp('under ' + esc(h) + '(?![a-z])').test(t) && !Object.keys(seen).some(function (k) { return B.heads[k] && B.heads[k].indexOf(h) >= 0; })) b.push(id + ' does not name the tab of "' + h + '": ' + d.t); });
      if (/Boron target/.test(t) && !/^Do not/.test(t) && !seen.reactor) b.push(id + ' does not name the tab of "Boron target": ' + d.t);   /* it stands on the Reactor tab (2026-12-25); Boron on the diagram needs no tab */
      if (/TRIP BLOCKS, then|press 1\/M PLOT(?!, then)/.test(t) && !seen.reactor) b.push(id + ' does not name the Reactor tab: ' + d.t);
      if (/press (LATCH|UNLOAD)/.test(t) && !seen.turbine) b.push(id + ' does not name the Turbine tab: ' + d.t);
      if (/ype \d+ in (Load rate|Pressure setting|Cooler flow|Feed by hand|Spray by hand|Power by hand|Dump setting)/.test(t)) { var bx = / in (Load rate|Pressure setting|Cooler flow|Feed by hand|Spray by hand|Power by hand|Dump setting)/.exec(t)[1], w = { 'Load rate': 'turbine', 'Feed by hand': 'secondary', 'Dump setting': 'secondary', 'Cooler flow': 'inventory' }[bx] || 'primary';
        if (!seen[w] && !s.do.some(function (e) { return e.t.indexOf(B.tabKey[w] + ' tab') >= 0; })) b.push(id + ' does not name the tab of the box "' + bx + '": ' + d.t); } }); }); }); }); return b; }
function copy() { return JSON.parse(JSON.stringify(globalThis.RD.MANUAL_PROCEDURES.pwr2)); }
ck('the board gives its names: seven tabs, their headings, boxes and readings', B.tabs.length === 7 && ALL.length > 20 && B.boxes.length > 8 && B.names.indexOf('Coolant temp') >= 0 && B.names.indexOf('Steam gen. level') >= 0, JSON.stringify(B));
var bad = find(copy()); ck('every control, tab and reading of the walkthroughs is one the new board prints', !bad.length, bad.length + '\n        ' + bad.slice(0, 40).join('\n        '));
function red(name, want, run) { var P = copy(); run(P); var n = find(P).filter(function (x) { return x.indexOf(want) >= 0; }).length; ck('   red when broken: ' + name, n > 0); }
var act = function (P, id, n, w) { var s = P.filter(function (p) { return p.id === id; })[0].steps[n - 1], d = s.do.filter(function (q) { return q.t.indexOf(w) >= 0; })[0]; if (!d) throw new Error(id + ' ' + n + ' has no "' + w + '"'); return d; };
red('boron with no tab', 'does not name the tab of "Boron target"', function (P) { delete P.filter(function (p) { return p.id === 'pwr_cooldown'; })[0].steps[0].tab; });
red('boron with no tab in an action put right', 'does not name the tab of "Boron target"', function (P) { var d = act(P, 'pwr_raise_power', 5, 'near the top'); d.t = d.t.replace('Reactor tab: lower', 'Lower'); });
red('a tab the board does not have', 'names a tab "Pressurizer"', function (P) { var d = act(P, 'pwr_heatup', 8, 'Primary tab'); d.t = d.t.replace('Primary tab', 'Pressurizer tab'); });
red('the wrong tab', 'does not name the tab of "Spray"', function (P) { P[0].steps[6].tab = 'Inventory'; });
red('a wrong name in front of "on the X tab"', 'reads "Load speed"', function (P) { var d = act(P, 'pwr_raise_power', 3, 'on the Turbine tab does'); d.t = d.t.replace('Load rate', 'Load speed'); });
red('the wrong tab after "on the"', 'does not name the tab of "Spray"', function (P) { var d = act(P, 'pwr_cooldown', 11, 'OFF is lit under Spray'), D = P.filter(function (p) { return p.id === 'pwr_cooldown'; })[0].steps[10].do; d.t = d.t.replace('Primary', 'Turbine'); D.forEach(function (e) { e.t = e.t.replace('Primary tab: ', ''); }); });
red('ΔREF asked for with the Turbine tab open', 'does not name the tab a phone has it on: ΔREF', function (P) { act(P, 'pwr_raise_power', 4, 'hold WITHDRAW').line = 'ΔREF went below 0.0. Hold WITHDRAW until it reads above +2.0, then let go.'; });
red('SLOW with no tab', 'does not name the tab a phone has it on: SLOW', function (P) { act(P, 'pwr_raise_power', 5, 'SLOW').line = 'SLOW is not lit. Press SLOW under Control rods.'; });
red('no tab', 'does not name the tab of "Letdown"', function (P) { delete P[0].steps[5].tab; });
red('a header the board does not have', 'names a tab "Pressurizer"', function (P) { P[0].steps[6].tab = 'Pressurizer'; });
red('a second tab under a header', 'names another in an action', function (P) { act(P, 'pwr_heatup', 7, 'Press AUTO').t = 'Inventory tab: press AUTO under Spray.'; });
red('a heading the board does not have', 'has no heading "Emergency cooling', function (P) { var d = act(P, 'pwr_cooldown', 3, 'Safety injection'); d.t = d.t.replace('Safety injection', 'Emergency cooling'); });
red('a card of the old board', 'names "SG FEED"', function (P) { act(P, 'pwr_sg_level', 5, 'Main feed').t = 'Secondary tab: press AUTO on SG FEED.'; });
red('a reading under its old name in the fold', 'names "PRIMARY PRESSURE"', function (P) { P[0].steps[7].learn += ' PRIMARY PRESSURE rises.'; });
red('a box the board does not have', 'types in "Rate"', function (P) { var d = act(P, 'pwr_raise_power', 2, 'Load rate'); d.t = d.t.replace('Load rate', 'Rate'); });
red('a reading the board does not have', 'reads "Check Loop temperature"', function (P) { act(P, 'pwr_heatup', 1, 'Coolant temp').t = 'Check Loop temperature reads below 200 °F.'; });
red('a place', 'says a place, "beside"', function (P) { act(P, 'pwr_heatup', 1, 'press ON').t += ' It is beside the pump.'; });
red('a tab the board renames', 'names a tab "Secondary"', function () { var k = KEY.Secondary; delete KEY.Secondary; red.k = k; }); KEY.Secondary = red.k;
red('a gauge the board renames', 'Coolant temp', function () { red.n = B.names; B.names = B.names.filter(function (n) { return n !== 'Coolant temp'; }); }); B.names = red.n;
/* the note sentences the Instructor replaces are found by how they begin (RD.INSTRUCTOR_NOTES, insNote in ui/app.js): one that no longer begins so stays on the card beside the message */
require('../layers/instructor_rules.js'); require('../scenarios/pwr_instructor_rules.js');
var src = require('fs').readFileSync(require('path').join(__dirname, '../ui/app.js'), 'utf8'), fn = /function insNote\(pr, i, text\) \{[\s\S]*?\n  \}/.exec(src)[0], NOTES = globalThis.RD.INSTRUCTOR_NOTES;
var insNote = new Function('insOn', 'RD', fn + '; return insNote;')(function () { return true; }, globalThis.RD);
function notesLeft() { var b = []; Object.keys(NOTES).forEach(function (k) { var q = /^(.*)-(\d+)$/.exec(k), p = copy().filter(function (x) { return x.id === q[1]; })[0], s = p.steps[q[2] - 1], T = [s.note].concat(s.accs.map(function (e) { return e.note; })).filter(Boolean);
  NOTES[k].forEach(function (g) { if (!T.some(function (t) { return t.indexOf(g) >= 0; })) b.push(k + ' has no sentence "' + g + '"'); });
  T.forEach(function (t) { var o = insNote(p, q[2] - 1, t); if (NOTES[k].some(function (g) { return o.indexOf(g) >= 0; }) || /^[a-z]/.test(o) || /[.] [a-z]/.test(o.replace(/(gen|Interm)\. /g, ''))) b.push(k + ' is not taken off whole: ' + o); }); }); return b; }
bad = notesLeft(); ck('every note sentence the Instructor replaces is found on its step and goes whole', !bad.length, bad.join('\n        '));
var kn = NOTES['pwr_cooldown-11']; NOTES['pwr_cooldown-11'] = ['If the COOLDOWN alarm']; ck('   red when broken: a sentence reworded on the step only', notesLeft().length > 0); NOTES['pwr_cooldown-11'] = kn;
/* "Steam gen." ends no sentence, on made-up words, since no note names it now */
var SG = 'If Steam gen. level drops, wait. Go on.', sgCut = function (f) { NOTES['pwr_cooldown-11'] = ['If Steam gen. level']; var o = f({ id: 'pwr_cooldown' }, 10, SG); NOTES['pwr_cooldown-11'] = kn; return o; };
ck('a sentence with "Steam gen." in it goes whole', sgCut(insNote) === 'Go on.', sgCut(insNote));
ck('   red when broken: "Steam gen." ends a sentence', sgCut(new Function('insOn', 'RD', fn.replace("replace(/\\b(gen|Interm)\\. /g, '$1.\\u0001').", '') + '; return insNote;')(function () { return true; }, globalThis.RD)) !== 'Go on.');
console.log('\n' + pass + ' passed  ' + fail + ' failed'); process.exit(fail ? 1 : 0);
