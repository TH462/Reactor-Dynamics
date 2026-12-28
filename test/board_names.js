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
if (names.indexOf('Control valve') >= 0) names.push('Turbine control valve');   // the reading's full name, as the text under the pointer gives it: a walkthrough says it whole (owner, 2026-12-28)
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
/* long name -> the forms a small window or the phone draws, out of the same tables (NAME, CAP, DUO, the headings, and the phone's own gauges) */
var short = {}, pair = function (l, s) { if (l && s && l !== s) (short[l] = short[l] || []).indexOf(s) < 0 && short[l].push(s); };
var X = new Function(cut('  var CAP = {', '};') + cut('  var DUO = {', '};') + ' return { CAP: CAP, DUO: DUO };')();
Object.keys(T.NAME).forEach(function (i) { var g = GAUGE_IDS.indexOf(i) >= 0 ? GAUGE(i) : long(T.NAME[i]); T.NAME[i].split('|').slice(1).forEach(function (s) { pair(g, s); }); (X.CAP[i] || '').split('|').concat(X.DUO[i] || [], X.DUO['~' + i] || []).forEach(function (s) { pair(g, s); }); });
Object.keys(T.PARTS).forEach(function (k) { T.PARTS[k].parts.forEach(function (m) { m[2].forEach(function (r) { var a = r[0].split('|'); pair(a[0], a[1]); }); }); });
rd('ui/board_gauges.js').replace(/name: '([^']*)', phone: '([^']*)'/g, function (a, l, s) { pair(l, s); });
/* every key, status and list row in capitals, as one phrase ('PRESS TO RESET'): the labels of the tiles the board keeps and the phrases the driver writes */
var keys = {}, WIRE = rd('ui/diagram/board/pwr_board_wiring.js').replace(/\/\*[\s\S]*?\*\//g, '');
g.window.RD_PWR_BOARD_DOC.items.forEach(function (i) { if (SRC.indexOf(i.id) >= 0 && i.label && (i.kind === 'button' || i.kind === 'scram')) keys[i.label] = 1; });
(WIRE.match(/'[A-Z0-9][A-Z0-9 /()-]*'/g) || []).forEach(function (q) { keys[q.slice(1, -1)] = 1; });
/* where each key stands: under[heading] and on[tab] hold the words of its keys, at[tab] its headings and boxes. A tile's words are its label and what it changes to; a valve's key reads OPEN or CLOSE */
var under = {}, on = {}, at = {}, WORDS = {};
var word = function (id, s) { (WORDS[id] = WORDS[id] || []).push(s); };
g.window.RD_PWR_BOARD_DOC.items.forEach(function (i) { if (i.label && i.kind === 'button') word(i.id, i.label); });
WIRE.replace(/\{ id: '(bd\w+)', kind: '(?:button|scram)'([\s\S]*?)\}/g, function (_, id, body) { body.replace(/(?:label|firedLabel|subFired|subIdle): '([A-Z][A-Z0-9 /]*)'/g, function (_, w) { word(id, w); }); if (/^bdVlv/.test(id)) { word(id, 'OPEN'); word(id, 'CLOSE'); } });
WIRE.replace(/(im\w+|bd\w+):\s+\{ props: \{ label: '([A-Z]+)'/g, function (_, id, w) { WORDS[id] = [w]; });   // the driver's own word replaces the drawing's
var EMERG = new Function(cut('  var EMERGENCY = [', '\n  ];') + ' return EMERGENCY;')();
Object.keys(T.PARTS).concat('emergency').forEach(function (k) { on[k] = {}; at[k] = []; (k === 'emergency' ? EMERG : T.PARTS[k].parts).forEach(function (m) { var h = null; m[2].forEach(function (r) { var l = r[0] && long(r[0]);
  if (r[2] === 'head' && l) h = l; if (l && r[2] !== 'text') at[k].push(l);
  r[1].forEach(function (i) { (WORDS[i] || []).forEach(function (w) { on[k][w] = 1; [h, l].forEach(function (n) { if (n) (under[n] = under[n] || {})[w] = 1; }); }); }); }); }); });
/* what a sentence names that the board does not have. `also`: names that are not the board's, such as a failure of the failure list.
 * Phrases in capitals are keys; "X tab" is a tab; a name with a capital inside a sentence is a name of the board, and after "under" a heading; "... valve" is one of its valves; no name of the board before it. */
function unknown(text, also) {
  var bad = [], t = text, m, re, all = [].concat.apply([], Object.keys(heads).map(function (k) { return heads[k]; })), low = names.map(function (n) { return n.toLowerCase(); });
  (also || []).forEach(function (a) { t = t.split(a).join('~'); });
  if ((m = new RegExp('(?<![A-Za-z-])(' + OLD.join('|') + '|ECCS|feedwater|isolation valve|[Rr]esidual heat removal)(?![A-Za-z])|\\b(card|panel|tile)\\b').exec(t))) bad.push('old name "' + m[0] + '"');
  re = /(?<![A-Za-z])[A-Z][A-Z0-9/]*[A-Z](?: [A-Z][A-Z0-9/]*[A-Z])*(?![A-Za-z])/g; while ((m = re.exec(t))) if (!keys[m[0]]) bad.push('no key "' + m[0] + '"');
  /* a key named with its heading ("RESTORE under Main feed", "Set Main feed to AUTO") stands under that heading */
  var head = function (s) { return Object.keys(under).filter(function (n) { return s.indexOf(n) === 0 && !/^[a-z]/.test(s.slice(n.length)); }).sort(function (a, b) { return b.length - a.length; })[0]; };
  var pair = function (k, h) { var n = head(h); if (n && keys[k] && !under[n][k]) bad.push('no key "' + k + '" under "' + n + '"'); };
  re = /([A-Z][A-Z0-9/]*[A-Z](?: [A-Z][A-Z0-9/]*[A-Z])*) (?:under|beside) (?=([A-Z][a-z][^.,;:]*))/g; while ((m = re.exec(t))) pair(m[1], m[2]);
  re = /(?:[Ss]et|and) ([A-Z][a-z]+(?: [a-z]+)*) to ([A-Z]{2,})/g; while ((m = re.exec(t))) pair(m[2], m[1]);
  /* a tab named holds what its sentence names; a sentence that names nothing else goes by the whole message. The rows of the trip list are no keys of a tab */
  var places = function (s) { var o = []; s = s.replace(/[A-Z][a-z]+(?: pressure| inventory)? tab\b/g, '');   // "Turbine tab" is not the heading Turbine
    (s.match(/[A-Z][A-Z0-9/]*[A-Z](?: [A-Z][A-Z0-9/]*[A-Z])*/g) || []).forEach(function (w) { var k = Object.keys(on).filter(function (q) { return on[q][w]; }); if (k.length) o.push([w, k]); });
    var L = all.concat(boxes, 'Rod drive power').filter(function (n) { return new RegExp('(?<![A-Za-z])' + n.replace(/[()]/g, '\\$&') + '(?![a-z])').test(s); }); L.forEach(function (n) { var k = Object.keys(at).filter(function (q) { return at[q].indexOf(n) >= 0; }); if (k.length) o.push([n, k]); }); return o; };
  t.split(/(?<=\.) /).forEach(function (s) { (s.match(/[A-Z][a-z]+(?: pressure| inventory)? tab\b/g) || []).forEach(function (w) { var k = Object.keys(T.TABS).filter(function (q) { return T.TABS[q] === w.slice(0, -4); })[0]; if (!k) return;
    var here = places(s), wrong = here.filter(function (p) { return p[1].indexOf(k) < 0; }), whole = places(t);
    if (here.length ? wrong.length : whole.length && whole.every(function (p) { return p[1].indexOf(k) < 0; })) bad.push('"' + (here.length ? wrong : whole)[0][0] + '" is not on the ' + w); }); });
  re = /([A-Z][a-z]+(?: pressure| inventory)?) tab\b/g; while ((m = re.exec(t))) if (Object.keys(T.TABS).every(function (k) { return T.TABS[k] !== m[1]; })) bad.push('no tab "' + m[1] + '"');
  re = /(\w+) ([A-Z][a-z]+(?: [a-z]+)*)(?! tab)/g; while ((m = re.exec(t))) if (!(m[1] === 'under' ? all : names).some(function (n) { return (m[2] + ' ').indexOf(n + ' ') === 0; })) bad.push('no ' + (m[1] === 'under' ? 'heading' : 'name') + ' "' + m[2] + '"');
  re = /((?:[a-z]+ )+)valve\b/g; while ((m = re.exec(t))) { var w = m[1].replace(/^.*\b(the|a|that|this)\b ?/, ''); if (w && low.indexOf(w + 'valve') < 0) bad.push('no "' + w + 'valve"'); }
  return bad;
}
module.exports = { unknown: unknown, short: short, keys: keys, under: under, on: on, OLD: OLD, tabs: Object.keys(T.TABS).map(function (k) { return T.TABS[k]; }), tabKey: T.TABS, heads: heads, boxes: uniq(boxes), names: names, caps: caps, status: W,
  reading: new RegExp('(?:' + names.slice().sort(function (a, b) { return b.length - a.length; }).map(function (n) { return n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('|') + ')(?![a-z])') };
