/* run_start_row_time.js — the guided lists' time column, read back (simulation_service.js RD.startRowTime,
 * RD.startRowDue). The text review of 2026-12-15 (inbox/fable_text_review.md (a)) gave the column six forms:
 * `5 min` a moment, `from 5 min` a state that starts, `by 5 min` a trend that ends, `1–5 min` a spread,
 * `~1 h 50 min` a step cued on a reading, `if` a step most players never reach. The amber "late" mark reads the
 * same parse: a clock step falls due its time plus 1 min or 10 %, a range at its upper end, a cued or `if` step
 * never. Then every row of every shipped list must parse. Run: node test/run_start_row_time.js
 * INJECTIONS (by hand, 2026-12-15): `startDur` ignoring the ½ -> the 2½ min case red; the range branch returning
 * the lower end -> the range cases red; dropping the cue/if exemption in startRowDue -> the due cases red. */
'use strict';
var path = require('path');
var ROOT = path.join(__dirname, '..');
global.window = global;
require(path.join(ROOT, 'layers', 'simulation_service.js'));
['start_tmi2', 'start_davis_besse', 'start_slb_outside', 'start_slb_inside', 'start_sbloca'].forEach(function (f) { require(path.join(ROOT, 'scenarios', f + '.js')); });
var RD = globalThis.RD, pass = 0, fail = 0;
function ck(name, ok, note) { ok ? pass++ : fail++; console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (note != null ? '   (' + note + ')' : '')); }
function j(x) { return JSON.stringify(x); }

[['0 s', { kind: 'at', t: 0 }], ['40 s', { kind: 'at', t: 40 }], ['2½ min', { kind: 'at', t: 150 }], ['1 h 50 min', { kind: 'at', t: 6600 }], ['1 min 20 s', { kind: 'at', t: 80 }], ['1 min 75 s', null],
 ['15 h 50 min', { kind: 'at', t: 57000 }], ['2 h', { kind: 'at', t: 7200 }],
 ['from 40 s', { kind: 'from', t: 40 }], ['from 3 h 39 min', { kind: 'from', t: 13140 }], ['by 30 s', { kind: 'by', t: 30 }], ['by 27 min', { kind: 'by', t: 1620 }],
 ['1–5 min', { kind: 'range', t: 300, lo: 60 }], ['25–30 min', { kind: 'range', t: 1800, lo: 1500 }], ['40 s–2 min', { kind: 'range', t: 120, lo: 40 }],
 ['8–9 min', { kind: 'range', t: 540, lo: 480 }], ['~1 h 50 min', { kind: 'cue', t: 6600 }], ['~3 h 39 min', { kind: 'cue', t: 13140 }],
 ['if', { kind: 'if', t: null }], ['any time', { kind: 'if', t: null }], ['', null], ['soon', null], ['5', null], ['5–1 min', null]
].forEach(function (c) { var got = RD.startRowTime(c[0]); ck('"' + c[0] + '" reads ' + j(c[1]), j(got) === j(c[1]), j(got)); });

function due(t, o) { return RD.startRowDue([t, 'x', '', Object.assign({ done: {} }, o)]); }
ck('a DO row at 8 min falls due at 9 min (printed + 1 min)', due('8 min', { act: true }) === 540, due('8 min', { act: true }));
ck('a DO row "by 20 min" falls due at 22 min (printed + 10 %)', due('by 20 min', { act: true }) === 1320, due('by 20 min', { act: true }));
ck('a DO row "from 2 min" falls due at 3 min', due('from 2 min', { act: true }) === 180, due('from 2 min', { act: true }));
ck('a DO row "1–5 min" falls due at its upper end + 1 min', due('1–5 min', { act: true }) === 360, due('1–5 min', { act: true }));
ck('a cued DO row "~1 h 50 min" never falls due', due('~1 h 50 min', { act: true }) === null, due('~1 h 50 min', { act: true }));
ck('an "if" DO row never falls due', due('if', { act: true }) === null, due('if', { act: true }));
ck('a WATCH row never falls due, whatever its time', due('by 30 s', {}) === null && due('5 min', {}) === null);
ck('`due: false` and a numeric `due` still override', due('8 min', { act: true, due: false }) === null && due('if', { act: true, due: 99 }) === 99);

Object.keys(RD.FREE_PLAY_STARTS).forEach(function (id) {
  var bad = [];
  RD.FREE_PLAY_STARTS[id].list.parts.forEach(function (p) { p.rows.forEach(function (r) { if (!RD.startRowTime(r[0])) bad.push(r[0]); }); });
  ck(id + ': every row\'s time parses', !bad.length, bad.join(' | ') || null);
});

/* A SAVE KEEPS CHECKED ROWS BY NUMBER (simulation_service.js renumberDone), so a list whose rows change order must bump
 * `list.rev` and give `list.renumber` (critic, 2026-12-15). The fingerprint is the order of the rows' `done` channels
 * (p and id; text and thresholds may change freely). A new order with the same rev is red: bump rev, add the old -> new
 * map, then record the new fingerprint here. INJECTION, by hand 2026-12-15: Davis-Besse rows 6 and 7 swapped -> red. */ /* 2026-12-15 round 3: DB and outside fingerprints re-recorded for a channel change (true state -> the tile's instrument), order unchanged. Three Mile Island re-recorded (layman pass 2026-12-15): the RCP ON row took the id 'rcp_on' for its verdict, order unchanged. 2026-12-21 (#851 critic M1): outside re-recorded, the tell row's channel true STEAM -> the tile's instrumented steam_flow, order unchanged. */
/* 2026-12-23: Davis-Besse re-recorded. Its restart cue became the subcooling margin, so row 9 reads that channel and not the level, and the last STOP
 * carries an `and`; the 12 rows stand in the same order (MEASURED: a saved tick keeps its row), so rev stays 1. */
var ORDER = { three_mile_island: [5, 'e0l8h2.21'], davis_besse: [1, '1sjambm.12'], steam_break_outside: [2, '1wsahyv.10'], steam_break_inside: [1, 'ovsr48.10'], small_break_loca: [3, '1kug88h.11'] };
function orderFp(L) { var a = [], h = 5381, i, t; L.parts.forEach(function (p) { p.rows.forEach(function (r) { var d = r[3].done; a.push(d.p + ':' + (d.id || '')); }); });
  t = a.join('|'); for (i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0; return h.toString(36) + '.' + a.length; }
if (process.env.INJECT === 'swap') { var R0 = RD.FREE_PLAY_STARTS.davis_besse.list.parts[0].rows, x = R0[6]; R0[6] = R0[7]; R0[7] = x; }
Object.keys(RD.FREE_PLAY_STARTS).forEach(function (id) {
  var L = RD.FREE_PLAY_STARTS[id].list, rec = ORDER[id], f = orderFp(L), rev = L.rev || 1;
  ck(id + ': row order matches its recorded revision (rev ' + rev + ')', !!rec && rec[0] === rev && rec[1] === f,
     'fingerprint ' + f + (rec ? ', recorded rev ' + rec[0] + ' ' + rec[1] : ', none recorded'));
  if (L.renumber) Object.keys(L.renumber).forEach(function (k) { var m = L.renumber[k], n = 0; L.parts.forEach(function (p) { n += p.rows.length; });
    var t = m.filter(function (i) { return i !== null; });   // null: a row the new list dropped (rev 4 of Three Mile Island, 2026-12-23: rows may be dropped or added, not two sent to one)
    ck(id + ': renumber from rev ' + k + ' sends no two rows to one, and none off the list of ' + n, m.length > 0 && new Set(t).size === t.length && t.every(function (i) { return i >= 0 && i < n; })); });
});

/* THE SENTENCE BEFORE THE PRESS AND THE CLOSING LINE (played 2026-12-27: the first lines of three lists passed faster than they can be read, and a list ended without a word).
 * INJECTIONS: INJECT=no_open, INJECT=no_done. */
Object.keys(RD.FREE_PLAY_STARTS).forEach(function (id) {
  var L = RD.FREE_PLAY_STARTS[id].list, n = 0, soon = 0, last = null; L.parts.forEach(function (p) { p.rows.forEach(function (r, i) { n++; last = r; var w = RD.startRowTime(r[0]); if (w && w.t != null && w.t <= 60 && n === soon + 1) soon = n; }); });
  var WORD = { three: 3, five: 5, six: 6 }, m = /first (\w+) lines/.exec(process.env.INJECT === 'no_open' ? '' : L.open || '');
  if (/^(small_break|steam_break)/.test(id)) ck(id + ': the sentence before the press names as many lines as fall in the first minute, and says to pause', !!m && WORD[m[1]] === soon && /pause/.test(L.open), (L.open || 'none') + ' / ' + soon + ' lines');
  var all = []; L.parts.forEach(function (p) { p.rows.forEach(function () { all.push(all.length); }); });
  var done = process.env.INJECT === 'no_done' ? null : RD.startVerdict(L, { letdown_flow_actual: 1 }, {}, all), before = RD.startVerdict(L, {}, {}, all.slice(0, -1).filter(function (i) { return id !== 'three_mile_island' || i < 19; }));
  ck(id + ': the last line checked, the list closes with a line of its own, and not before', typeof done === 'string' && /^(Done|Result)[.:] /.test(done) && before === null, done);
});

/* A STEP SAYS WHAT TO PRESS, ON WHAT, AND WHY (owner, 2026-12-29: "press stop on what?"; "a lot of these steps are a little vague trying to be concise"). Every row the player acts on names its tab and, with each key, the thing it
 * belongs to; every row gives a reason of at least one full sentence. INJECTION: INJECT=bare puts the wording of 1.12.1 back -> red. */
if (process.env.INJECT === 'bare') { var RB = []; RD.FREE_PLAY_STARTS.three_mile_island.list.parts.forEach(function (p) { RB = RB.concat(p.rows); }); RB[18][1] = 'Subcooling over 50 \u00b0F, level over 5 %: press STOP.'; RB[18][2] = 'The water is enough.'; }
Object.keys(RD.FREE_PLAY_STARTS).forEach(function (id) {
  var bad = [], thin = [];
  RD.FREE_PLAY_STARTS[id].list.parts.forEach(function (p) { p.rows.forEach(function (r) { var t = r[1];
    if (((r[2] || '').match(/[\w\u00c0-\u024f%-]+/g) || []).length < 7) thin.push(r[0] + ' ' + (r[2] || 'no reason'));
    if (!r[3].act) return;
    var key = /\b(STOP|START|OPEN|CLOSE|ON|OFF|AUTO)\b(?!, )/g, m, own = 0; if (!/\b(Reactor|Primary( pressure)?|Primary inventory|Inventory|Containment|Secondary|Turbine|Emergency) tab: /.test(t)) bad.push(r[0] + ' no tab: ' + t);
    while ((m = key.exec(t))) { own++; if (!/^ (?:under|beside) [A-Z]/.test(t.slice(m.index + m[0].length)) && !/\bOpen the auxiliary feed valve\. .*yellow tag|Letdown reads ISOLATED|under Heaters lights/.test(t)) bad.push(r[0] + ' ' + m[0] + ' on what: ' + t); }
    if (!own) bad.push(r[0] + ' no key: ' + t); }); });
  ck(id + ': every step names its tab, the key and what the key belongs to', !bad.length, bad.join(' | ') || null);
  ck(id + ': every row gives its reason in a full sentence', !thin.length, thin.join(' | ') || null);
});

/* THE SHORT LINE OF A STEP (`line`; owner, 2026-12-29: "for every step, create a very short version of the actions the player should do ... the short version is "when x is y press z""). It is written by hand, so it can part from the full step: here every number in
 * it is one the full step prints, its keys and what they belong to are the full step's, in the same words, its tab is the full step's, and a number it waits for is the one the row is lit by (`cue`) or checked by (`done`). An action says when and what to press; a row to watch says Watch
 * (or Leave). How many lines it takes on a phone: verify_phone_cover_ui.js. INJECTIONS, each run here on a copy: another number, another key, another tab, a line left out, a dash. */
var KEYW = /\b(STOP|START|OPEN|CLOSE|ON|OFF|AUTO|CONFIRM\?|ISOLATED|CLOSED|NO FLOW)(?:( (?:under|beside) )([A-Z][a-z]+(?: [a-z]+)*(?: \(MSIV\))?))?/g, nums = function (t) { return (t.match(/\d[\d,]*(?:\u00bd)?/g) || []).map(function (x) { return x.replace(/,/g, ''); }); };
function shortBad(r) {
  var o = r[3], t = o.line, full = r.slice(0, 3).join(' '), b = [], m; if (!t) return ['none']; if (/[\u2013\u2014]|\.\.\.|;/.test(t) || !/\.$/.test(t)) b.push('dash, or no full stop');
  nums(t).forEach(function (n) { if (nums(full).indexOf(n) < 0) b.push(n + ' is not in the full step'); }); KEYW.lastIndex = 0;
  while ((m = KEYW.exec(t))) { if (full.indexOf(m[1]) < 0) b.push(m[1] + ' is no key of the full step'); else if (m[3] && full.indexOf(m[1] + m[2] + m[3].split(' ').slice(0, 2).join(' ')) < 0 && !(full.indexOf('Letdown reads ISOLATED, press OPEN') >= 0 && m[3] === 'Letdown')) b.push(m[0] + ' is not in the full step'); }
  if (!o.act) { if (!/^(Watch|Leave) /.test(t)) b.push('does not say what to watch'); if (o.tab) b.push('a tab, but nothing to press'); return b; }
  if (!/^(When|At) .*\bpress\b/.test(t) && !/^[A-Z].*: press [A-Z]/.test(t)) b.push('not "when x is y, press z"'); if (!o.tab || full.indexOf(o.tab + ' tab') < 0) b.push('tab ' + o.tab);
  var w = RD.startRowTime(r[0]), at = /^At (.+?),? (?:with |when )?(?=press|tap|Primary|Subcooling)/.exec(t); if (at) { var c = RD.startRowTime(at[1].replace(/,.*/, '')); if (!c || c.t !== w.t) b.push(at[1] + ' is not the time of the row'); } else if (w.kind === 'at' && o.due !== false) b.push('the row has a time, the line none');
  /* the numbers of a cue, as the board prints them */
  (function walk(c) { if (Array.isArray(c)) return c.forEach(walk); if (!c || c.any || c.clock != null) return; var lim = c.min != null ? c.min : c.max, p = c.p, v = /pressure/.test(p) ? lim * 145.038 : /subcooling/.test(p) ? lim * 1.8 : lim; if (typeof v !== 'number') return; if (/hydrogen alarm/.test(t)) return; if (!nums(t).some(function (n) { return Math.abs(+n - v) <= Math.max(1.6, v * 0.002); })) b.push('waits for ' + p + ' ' + v.toFixed(1)); })(o.cue && !/When Safety injection is stopped/.test(t) ? o.cue : []);
  return b;
}
var SHORT = {}; Object.keys(RD.FREE_PLAY_STARTS).forEach(function (id) { var bad = [], n = 0; RD.FREE_PLAY_STARTS[id].list.parts.forEach(function (p) { p.rows.forEach(function (r) { n++; SHORT[id + ' ' + r[0] + ' ' + r[1].slice(0, 30)] = r; shortBad(r).forEach(function (x) { bad.push(r[0] + ' "' + r[3].line + '": ' + x); }); }); }); ck(id + ': all ' + n + ' rows have a short line that says what the full step says', !bad.length, bad.join(' | ') || null); });
(function () { var R = Object.keys(SHORT).map(function (k) { return SHORT[k]; }), of = function (re) { return R.filter(function (r) { return re.test(r[3].line); })[0]; }, bent = function (r, ch) { return shortBad([r[0], r[1], r[2], Object.assign({}, r[3], ch)]).length; }, a = of(/over 1,300 psi/), d = of(/^At 2 h 18/), e = of(/^Watch Subcooling fall/);
  var got = [bent(a, { line: a[3].line.replace('1,300', '1,200') }), bent(a, { line: a[3].line.replace('STOP', 'START') }), bent(a, { tab: 'Secondary' }), bent(d, { line: undefined }), bent(d, { line: d[3].line.replace('2 h 18', '2 h 10') }), bent(e, { line: 'The water boils.' }), bent(e, { line: 'Watch Subcooling fall to 0 \u2013 the water boils.' }), bent(a, { cue: { p: 'primary_pressure', min: 1500 / 145.038 } })];
  ck('INJECTED another number, key, tab, time or cue, a line left out, nothing to watch, a dash: each noticed', got.every(Boolean), got.join()); })();

console.log('\n' + (pass + fail) + ' checks ' + fail + ' failed');
process.exit(fail ? 1 : 0);
