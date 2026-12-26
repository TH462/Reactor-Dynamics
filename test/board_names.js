/* board_names.js — what the new board (ui/board_cards.js) prints, read out of the board's own tables and tiles. Not a runner.
 * tabs: the six tabs.  heads: tab -> its headings.  boxes: the labels of the number boxes.  names: every reading and heading.
 * caps: every word in capitals on a key, a status or a list the panel keeps.  reading: a regular expression of the names. */
'use strict';
var fs = require('fs'), path = require('path'), R = path.join(__dirname, '..'), rd = function (f) { return fs.readFileSync(path.join(R, f), 'utf8'); };
var SRC = rd('ui/board_cards.js');
function cut(from, to) { var a = SRC.indexOf(from); if (a < 0) throw new Error('board_cards.js has no "' + from + '"'); return SRC.slice(a, SRC.indexOf(to, a) + to.length); }
var T = new Function(cut('  var NAME = {', '\n  };') + cut('  var RODS = [[', '\n  };') + ' return { NAME: NAME, PARTS: PARTS, TABS: TABS, PINNED: PINNED };')();
var long = function (x) { return x.split('|')[0]; }, uniq = function (a) { return a.filter(function (x, i) { return x && a.indexOf(x) === i; }); };
var heads = {}, boxes = [], names = [];
/* mounted() words four of the six gauges its own way: its own replacements, run on the names */
var GAUGE = new Function('nm', 'small', 'return function (g) { return ' + /W = (nm\(g\)[^;]*);/.exec(SRC)[1] + '; };')(function (i) { return long(T.NAME[i]); }, false);
new Function(cut('var GAUGES = [', '];') + ' return GAUGES;')().forEach(function (g) { names.push(GAUGE(g)); });
Object.keys(T.PARTS).forEach(function (k) { heads[k] = []; T.PARTS[k].parts.forEach(function (m) { m[2].forEach(function (r) { var how = r[2] || '', l = r[0] && long(r[0]); if (how === 'text' || !l) return; (how === 'head' ? heads[k] : how === 'box' ? boxes : names).push(l); }); }); });
/* a box the board labels only "Target" goes by its heading: Boron target */
Object.keys(T.PARTS).forEach(function (k) { T.PARTS[k].parts.forEach(function (m) { var h = m[2].filter(function (r) { return r[2] === 'head'; })[0]; if (h && / target$/.test(long(h[0])) && m[2].some(function (r) { return r[0] === 'Target' && r[2] === 'pair'; })) boxes.push(long(h[0])); }); });
T.PINNED.forEach(function (r) { if (r[2] === 'box') boxes.push(long(r[0])); });
T.PINNED.forEach(function (r) { if (r[2] === 'cap') boxes.push(long(r[0])); });   // the boxes under the headings of the block under SCRAM: Boron target, Load
names.push('Pressure');   // steam pressure in the heading of Steam dump (CAP)
var GAUGE_IDS = SRC.slice(SRC.indexOf('var GAUGES = ['), SRC.indexOf('];', SRC.indexOf('var GAUGES = [')));
Object.keys(T.NAME).forEach(function (i) { if (GAUGE_IDS.indexOf(i) < 0) names.push(long(T.NAME[i])); });
names.push('\u0394REF');   // the board prints "ΔREF, temp minus target"
Object.keys(heads).forEach(function (k) { names = names.concat(heads[k]); }); names = uniq(names.concat(boxes)).filter(function (n) { return n !== 'ΔREF, temp minus target'; });
/* capitals: the keys and lists of the tiles board_cards.js keeps (a number box's old caption is not drawn), and the status words the driver writes */
var words = function (s, o) { (s.match(/\b[A-Z][A-Z0-9/]+\b/g) || []).forEach(function (w) { o[w] = 1; }); }, caps = {}, W = {}, g = { window: {} };
new Function('window', rd('ui/diagram/board/pwr_board_data.js'))(g.window);
g.window.RD_PWR_BOARD_DOC.items.forEach(function (i) { if (SRC.indexOf(i.id) >= 0 && i.kind !== 'number' && i.kind !== 'gauge' && i.kind !== 'value') words(JSON.stringify([i.text, i.label, i.sub, i.name, i.caption, i.options]), caps); });
var DRV = rd('ui/diagram/board/pwr_arcade_board.js').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/mg, ''); (DRV.match(/'[^'\n]*'/g) || []).forEach(function (q) { words(q, W); });
/* the names of the board before it, written by hand (regular expressions) */
var OLD = ['AVG COOLANT TEMPERATURE', 'SUBCOOLING MARGIN', 'PRESSURIZER LEVEL', 'STEAM GENERATOR LEVEL', 'PRIMARY PRESSURE', 'REACTOR POWER', 'RCP FLOW', 'ROD POSITION', 'SOURCE RANGE', 'INTER RANGE', 'STARTUP RATE', 'COOLDOWN RATE', 'HX SPLIT', 'SG PRESS(?! HI)', 'DUMP SETPOINT',
  'ATMOS DUMP', 'SET PZR PRESSURE', 'AUX FEED WATER', 'SG FEED', 'STEAM DUMP', 'LETDOWN', 'BORON', 'ACCUMULATORS', 'HEATER', 'SPRAY', 'RATE', 'LOAD', 'OUTPUT', 'GOVERNOR', 'FEED FLOW', 'STEAM FLOW', 'ROD CONTROL', 'TURBINE-GENERATOR', 'ECCS card', 'VOL CONTROL TANK', 'CONTROL column'];
/* every key, status and list row in capitals, as one phrase ('PRESS TO RESET'): the labels of the tiles the board keeps and the phrases the driver writes */
var keys = {}, WIRE = rd('ui/diagram/board/pwr_board_wiring.js').replace(/\/\*[\s\S]*?\*\//g, '');
g.window.RD_PWR_BOARD_DOC.items.forEach(function (i) { if (SRC.indexOf(i.id) >= 0 && i.label && (i.kind === 'button' || i.kind === 'scram')) keys[i.label] = 1; });
(WIRE.match(/'[A-Z0-9][A-Z0-9 /()-]*'/g) || []).forEach(function (q) { keys[q.slice(1, -1)] = 1; });
/* what a sentence names that the board does not have. `also`: names that are not the board's, such as a failure of the failure list.
 * Phrases in capitals are keys; "X tab" is a tab; a name with a capital inside a sentence is a name of the board, and after "under" a heading; "... valve" is one of its valves; no name of the board before it. */
function unknown(text, also) {
  var bad = [], t = text, m, re, all = [].concat.apply([], Object.keys(heads).map(function (k) { return heads[k]; })), low = names.map(function (n) { return n.toLowerCase(); });
  (also || []).forEach(function (a) { t = t.split(a).join('~'); });
  if ((m = new RegExp('(?<![A-Za-z-])(' + OLD.join('|') + '|ECCS|feedwater|isolation valve|[Rr]esidual heat removal)(?![A-Za-z])|\\b(card|panel|tile)\\b').exec(t))) bad.push('old name "' + m[0] + '"');
  re = /(?<![A-Za-z])[A-Z][A-Z0-9/]*[A-Z](?: [A-Z][A-Z0-9/]*[A-Z])*(?![A-Za-z])/g; while ((m = re.exec(t))) if (!keys[m[0]]) bad.push('no key "' + m[0] + '"');
  re = /([A-Z][a-z]+) tab\b/g; while ((m = re.exec(t))) if (Object.keys(T.TABS).every(function (k) { return T.TABS[k] !== m[1]; })) bad.push('no tab "' + m[1] + '"');
  re = /(\w+) ([A-Z][a-z]+(?: [a-z]+)*)(?! tab)/g; while ((m = re.exec(t))) if (!(m[1] === 'under' ? all : names).some(function (n) { return (m[2] + ' ').indexOf(n + ' ') === 0; })) bad.push('no ' + (m[1] === 'under' ? 'heading' : 'name') + ' "' + m[2] + '"');
  re = /((?:[a-z]+ )+)valve\b/g; while ((m = re.exec(t))) { var w = m[1].replace(/^.*\b(the|a|that|this)\b ?/, ''); if (w && low.indexOf(w + 'valve') < 0) bad.push('no "' + w + 'valve"'); }
  return bad;
}
module.exports = { unknown: unknown, keys: keys, OLD: OLD, tabs: Object.keys(T.TABS).map(function (k) { return T.TABS[k]; }), tabKey: T.TABS, heads: heads, boxes: uniq(boxes), names: names, caps: caps, status: W,
  reading: new RegExp('(?:' + names.slice().sort(function (a, b) { return b.length - a.length; }).map(function (n) { return n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('|') + ')(?![a-z])') };
