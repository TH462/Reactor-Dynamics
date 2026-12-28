/*
 * verify_walkthrough_board_ui.js: every control, reading and tab a walkthrough names is on the running card board where the player is told to look, on the desktop (a small and a large window) and on the phone.
 * run_walkthrough_names.js checks the words against the board's tables; this one opens the board, reads what is drawn on each tab in two states (cold shutdown, full power) and goes through the numbered actions, the closed phone lines
 * and the words behind More. A label may be drawn in its short form ("Aux. feed" for Auxiliary feed): the pairs are the board's own (board_names.js `short`).
 *   0 the phone's closed line has a tab over it only when something the line names stands there;  1 each action: a reading or box stands in sight at all times or on the tab open by then;  2 a key "under X" is in the section X of that tab;  3 More: on some tab;  4 the Instructor's sentences: on some tab.
 * Each is run again on a wrong name and must red.
 * Run: node test/verify_walkthrough_board_ui.js
 */
'use strict';
var path = require('path'), BASE = 'file://' + path.join(__dirname, '..', 'ui', 'shell.html') + '?engine=pwr2&board=new&dev=1&init=', pass = 0, fail = 0;
require('../ui/manual_procedures.js'); require('../layers/instructor_rules.js'); require('../scenarios/pwr_instructor_rules.js');
var B = require('./board_names.js'), RD = globalThis.RD, S = RD.CklShort, TABS = Object.keys(B.tabKey), KEY = {}; TABS.forEach(function (k) { KEY[B.tabKey[k]] = k; });
function ck(n, ok, d) { ok ? pass++ : fail++; console.log((ok ? 'PASS' : 'FAIL') + '  ' + n + (!ok && d && d.length ? '\n      ' + d.slice(0, 60).join('\n      ') : '')); }
/* what is drawn: words in sight with no tab open, and per tab the words, the section titles and the keys of each section */
function look(tabs) {
  document.querySelectorAll('.mission-overlay').forEach(function (o) { o.hidden = true; }); var s = RD.__dev.service(); s.stop();
  function paint() { var n = s._assembleWithInstructor(); RD.PwrBoard.render(n); RD.BoardCards.tick(n); }
  function vis(e) { return e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && !e.closest('.bd-halo, .bd-pop, .cc-name'); }
  function words(root, not) { var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), x, o = []; while (x = w.nextNode()) { var t = x.nodeValue.trim(); if (t && vis(x.parentElement) && !(not && x.parentElement.closest(not))) o.push(t); } return o; }
  var side = document.getElementById('ctlCol'); RD.BoardCards.show(null); paint(); var out = { always: words(document.querySelector('.pwr-board-stage'), '.cc-slot, .pp-more, .pp-list').concat(side ? words(side, '.cc-slot, .cc-store, .pp-step') : []), tab: {}, pin: words(document.querySelector('.cc-pin')).concat(words(document.querySelector('.cc-top') || document.createElement('i')), [].concat.apply([], [].map.call(document.querySelectorAll('.bp-gauges, .bd-instrument-panel, [data-gauge]'), function (e) { return words(e); }))) };
  tabs.forEach(function (k) { RD.BoardCards.show(k); paint(); var T = out.tab[k] = { words: words(document.querySelector('.cc-slot')), sec: {} };
    document.querySelectorAll('.cc-slot .cc-sec').forEach(function (c) { if (!vis(c)) return; var H = side ? [].filter.call(c.querySelectorAll('.cc-title'), vis) : []; if (H.length) { /* the desktop's sections hold more than one heading: a key belongs to the last one before it */ H.forEach(function (h) { T.sec[h.textContent.trim()] = []; }); [].filter.call(c.querySelectorAll('button'), vis).forEach(function (b) { var h = H.filter(function (q) { return q.compareDocumentPosition(b) & 4; }).pop(); if (h) T.sec[h.textContent.trim()].push(b.textContent.trim()); }); return; } var h = c.querySelector('.cc-title, .cc-lab'); if (!h) return; T.sec[h.textContent.trim()] = [].filter.call(c.querySelectorAll('button'), vis).map(function (b) { return b.textContent.trim(); }); }); });
  RD.BoardCards.show(null); return out;
}
function merge(a, b) { a.pin = a.pin.concat(b.pin); a.always = a.always.concat(b.always); TABS.forEach(function (k) { a.tab[k].words = a.tab[k].words.concat(b.tab[k].words); Object.keys(b.tab[k].sec).forEach(function (h) { a.tab[k].sec[h] = (a.tab[k].sec[h] || []).concat(b.tab[k].sec[h]); }); }); return a; }
function forms(n) { return [n].concat(B.short[n] || []); }
var esc = function (n) { return n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); };
/* the names of the board in a sentence, longest first. "Water", "Load", "Spray" ... are also plain words, so a name counts with its capital, not as the first word of the sentence unless "reads" or a unit of the board follows */
var PLAIN = ['Water', 'Speed', 'Target', 'Pressure', 'State', 'Valve', 'Core', 'Turbine', 'Pressurizer', 'Containment', 'Temperature', 'Charging', 'Spray', 'Heaters', 'Boron', 'Trips', 'To air', 'Injection', 'Vacuum', 'Condenser', 'Polisher', 'Holds', 'Works by itself'];
var ALLN = B.names.slice().sort(function (a, b) { return b.length - a.length; }), RE = new RegExp('(?:' + ALLN.map(esc).join('|') + ')(?![a-z])', 'g');
function named(t) { var o = [], m; RE.lastIndex = 0; while ((m = RE.exec(t))) { var n = m[0], pre = t.slice(0, m.index), start = !pre || /[.:!?] $/.test(pre), rest = t.slice(m.index + n.length); if (/[A-Za-z]$/.test(pre)) continue; if (start && PLAIN.indexOf(n) >= 0 && !/^ (does not )?reads?\b/.test(rest)) continue; if (/^ (alarm|Part|Pressure High|Level High|Rate High)/.test(rest)) continue; if (o.indexOf(n) < 0) o.push(n); } return o; }
function drawn(words, n) { return forms(n).some(function (f) { return words.indexOf(f) >= 0; }); }
function clean(t) { return t.trim().replace(/(?:Expect|You may see|The|If the)[^.]*\balarms?\b[^.]*\.?/g, '').trim(); }
/* THE TAB OVER A LINE belongs to the line: something the line names stands on that tab and is not in sight without it */
function heads(P, D) { var bad = []; P.forEach(function (p) { p.steps.forEach(function (s, i) { if (!S.is(s)) return; s.do.forEach(function (d) { [d.line || d.t, d.t_1m, d.t_num].forEach(function (t) { if (!t) return; var id = p.id + ' ' + (i + 1), tab = S.lineTab(s, t), q = clean(t.replace(/\bLeave [^.]*/g, ''));
  var here = function (k) { var T = D.tab[k], keys = [].concat.apply([], Object.keys(T.sec).map(function (h) { return T.sec[h]; })); return named(q).filter(function (n) { return !drawn(D.pin, n) && drawn(T.words, n); }).concat((q.match(/\b(?:SLOW|MED|FAST|TRIP BLOCKS|BLOCK|1\/M PLOT|Plot point|LATCH|UNLOAD|TRIP|ISOLATE|ALIGN)\b/g) || []).filter(function (w) { return /BLOCK$|^Plot/.test(w) ? k === 'reactor' : T.words.indexOf(w) >= 0 && D.pin.indexOf(w) < 0 || keys.indexOf(w) >= 0; })); };
  if (tab && !here(KEY[tab]).length) bad.push(id + ' the line says "' + tab + ' tab" and nothing in it stands there: ' + t);
  if (!tab && s.tab && !/ tab\b/.test(t) && here(KEY[s.tab]).length) bad.push(id + ' the line needs the ' + s.tab + ' tab (' + here(KEY[s.tab]).join(', ') + ') and does not say it: ' + t); }); }); }); }); return bad; }
function steps(P, D) { var bad = []; P.forEach(function (p) { p.steps.forEach(function (s, i) { if (!S.is(s)) return; var id = p.id + ' ' + (i + 1), tab = s.tab ? KEY[s.tab] : null, last = tab, so = s.stand ? s.stand.t : '', rt = KEY[(/\b([A-Z][a-z]+(?: pressure| inventory)?) tab\b/.exec(s.rules || so) || [])[1]];
  s.do.forEach(function (d) { var from = tab; [d.t, d.line, d.t_1m, d.t_num].forEach(function (t, j) { if (!t) return; var cur = from;
    if (/^Then /.test(t)) cur = last; if (d.when && !d.fix && j === 0 && rt) cur = rt; t = t.replace(/\b(?:Leave|Do not) [^.]*/g, '');   /* what is to be left alone needs no tab; the words over the rules may name theirs */
    t.split(/(?=\b[A-Z][a-z]+(?: pressure| inventory)? tab: )/).forEach(function (q) { var m = /^([A-Z][a-z]+(?: pressure| inventory)?) tab: /.exec(q); if (m) { cur = KEY[m[1]]; if (!cur) { bad.push(id + ' no tab ' + m[1]); return; } q = q.slice(m[0].length); }
      var on = (q.match(/\bon the [A-Z][a-z]+(?: pressure| inventory)? tab\b/g) || []).map(function (w) { return KEY[w.slice(7, -4)]; }), open = on.length ? on : cur ? [cur] : [], W = D.always.concat.apply(D.always, open.map(function (k) { return D.tab[k].words; }));
      named(q).forEach(function (n) { if (j !== 1 && so && rt && so.indexOf(n) >= 0 && drawn(D.tab[rt].words, n)) return;   /* the standing order over the worksteps says where its reading is; the closed phone line stands alone */ if (!drawn(W, n)) bad.push(id + ' "' + n + '" is not in sight' + (open.length ? ' with ' + open.join(', ') + ' open' : ' and no tab is named') + ': ' + t); });
      var re = /\b([A-Z][A-Z0-9 \/]*[A-Z])\b[^.,]*? under ([A-Z][a-z]+(?:[ .][A-Za-z()]+)*)/g; while ((m = re.exec(q))) { var h = Object.keys(B.short).concat(B.names).filter(function (n) { return m[2].indexOf(n) === 0; }).sort(function (a, b) { return b.length - a.length; })[0]; if (!h || h === 'Control rods') continue;
        var ks = null; open.forEach(function (k) { forms(h).forEach(function (f) { ks = ks || D.tab[k].sec[f]; }); }); if (!ks) bad.push(id + ' no section "' + h + '": ' + t); else if (m[1] !== 'RESTORE' && ks.indexOf(m[1]) < 0) bad.push(id + ' no key ' + m[1] + ' under "' + h + '": ' + t); }
      if (j === 0) last = cur; if (!d.fix && !d.when && j === 0) tab = cur; }); }); });
  }); }); return bad; }
var EVERY = function (D) { return D.always.concat.apply(D.always, TABS.map(function (k) { return D.tab[k].words; })); };
function more(P, D) { var bad = [], W = EVERY(D); P.forEach(function (p) { p.steps.forEach(function (s, i) { [s.text, s.aim, s.learn, s.note, s.why, s.rules].concat((s.more_if || []).map(function (m) { return m.say; }), s.accs.map(function (a) { return a.note; }), s.accs.map(function (a) { return a.tick; })).forEach(function (t) { if (t) named(clean(t)).forEach(function (n) { if (!drawn(W, n)) bad.push(p.id + ' ' + (i + 1) + ' "' + n + '": ' + t); }); }); }); }); return bad; }
function says(D, R) { var bad = [], W = EVERY(D), n = 0; (function go(o, at) { if (typeof o === 'string') return; if (o && typeof o === 'object') Object.keys(o).forEach(function (k) { if (typeof o[k] === 'string') { if (/^(say|why|plain|learning|industry)$/.test(k) || /^W$/.test(k)) { n++; named(clean(o[k])).forEach(function (x) { if (!drawn(W, x)) bad.push(at + ' "' + x + '": ' + o[k]); }); B.OLD.forEach(function (x) { if (new RegExp('\\b' + x + '\\b').test(o[k])) bad.push(at + ' the old board\'s ' + x + ': ' + o[k]); }); (o[k].match(/\b[A-Z][a-z]+(?: pressure| inventory)? tab\b/g) || []).forEach(function (w) { if (!KEY[w.slice(0, -4)] && !/^(The|This|That|Its|Same)/.test(w)) bad.push(at + ' ' + w + ': ' + o[k]); }); } } else go(o[k], o.id || at); }); })(R, 'rules'); return { bad: bad, n: n }; }
function copy() { return JSON.parse(JSON.stringify(RD.MANUAL_PROCEDURES.pwr2)); }
(async function () {
  var pw; try { pw = require('playwright'); } catch (e) { console.log('SKIP  playwright is not installed'); process.exit(2); }
  var b = await pw.chromium.launch({ headless: true, args: ['--mute-audio'] }), SIZES = { 'desktop 1600x900': { viewport: { width: 1600, height: 900 } }, 'desktop 2560x1440': { viewport: { width: 2560, height: 1440 } }, 'phone 393x852': { viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } }, D = {}, R = RD.INSTRUCTOR_RULES || (RD.PWR_INSTRUCTOR_RULES);
  async function read(z, swap) { var D = {}, c = await b.newContext(SIZES[z]), p = await c.newPage(); for (var ic of ['cold_shutdown', 'hot_full_power']) { await p.goto(BASE + ic); await p.waitForFunction('window.RD && RD.__dev && RD.BoardCards && document.querySelector(".cc-slot")'); if (swap) await p.evaluate(function (s) { document.querySelectorAll('.pwr-board-stage *').forEach(function (e) { [].forEach.call(e.childNodes, function (n) { if (n.nodeType === 3 && n.nodeValue.trim() === s[0]) n.nodeValue = s[1]; }); }); }, swap); var l = await p.evaluate(look, TABS); D[z] = D[z] ? merge(D[z], l) : l; } await c.close(); return D[z]; }
  for (var z in SIZES) D[z] = await read(z);
  /* two names changed on the drawn page itself, the title of a section and a reading */
  var T2 = [['Letdown', 'no section "Letdown"'], ['Cooler flow', '"Cooler flow" is not in sight']], BR = []; for (var q2 of T2) BR.push(await read('phone 393x852', [q2[0], 'Other name']));
  await b.close();
  Object.keys(D).forEach(function (z) { var P = copy(), d = D[z], x;
    ck(z + ': the board was read: seven tabs, each with words', TABS.length === 7 && TABS.every(function (k) { return d.tab[k].words.length > 5; }));
    x = steps(P, d); ck(z + ': every control and reading of an action is in sight or on the tab open by then', !x.length, x);
    if (/^phone/.test(z)) { x = heads(P, d); ck(z + ': the tab over a closed line is the home of something the line names, and no line lacks it', !x.length, x); }   /* on the desktop SLOW and a rate stand under SCRAM as well */
    x = more(P, d); ck(z + ': every reading named in a goal, a check or behind More is on the board', !x.length, x);
    x = says(d, R); ck(z + ': every reading the Instructor names is on the board (' + x.n + ' sentences)', x.n > 100 && !x.bad.length, x.bad); });
  var W = D['phone 393x852'];
  function red(n, want, run, f) { var P = copy(); run(P); ck('   red when broken: ' + n, (f || steps)(P, W).some(function (x) { return x.indexOf(want) >= 0; })); }
  var st = function (P, id, n) { return P.filter(function (p) { return p.id === id; })[0].steps[n - 1]; };
  red('the wrong tab over the list', '"Letdown" is not in sight', function (P) { st(P, 'pwr_heatup', 6).tab = 'Turbine'; st(P, 'pwr_heatup', 6).do[0].t = 'Check Letdown reads 13 gpm.'; });
  red('a key the section does not have', 'no key START under "Letdown"', function (P) { st(P, 'pwr_heatup', 6).do[0].t = 'Press START under Letdown.'; });
  red('a closed line that leaves the tab to the standing order, which it does not show (Raise Power 4, 2026-12-26)', '"ΔREF" is not in sight', function (P) { st(P, 'pwr_raise_power', 4).do.forEach(function (d) { if (d.line) d.line = d.line.replace('Reactor tab: keep', 'Keep'); }); });
  red('a section of another tab', 'no section "Spray"', function (P) { st(P, 'pwr_heatup', 6).do[0].t = 'Press AUTO under Spray.'; });
  red('"Inventory tab" over "Type 15 in Load" (Lower Power 5 as it was)', 'nothing in it stands there: Type 15 in Load', function (P) { st(P, 'pwr_lower_power', 5).tab = 'Primary inventory'; }, function (P, D) { var k = S.lineTab; S.lineTab = function (s, t) { return s.tab && !/ tab\b/.test(t) ? s.tab : ''; }; var o = heads(P, D); S.lineTab = k; return o; });
  red('a line that needs its tab and does not say it', 'and does not say it', function () { }, function (P, D) { var k = S.lineTab; S.lineTab = function () { return ''; }; var o = heads(P, D); S.lineTab = k; return o; });
  var q = B.short['Water left']; B.short['Water left'] = []; red('a label the board no longer draws', '"Water left"', function () { }, more); B.short['Water left'] = q;
  ck('   red when broken: an Instructor sentence with an old name', says(W, [{ id: 'x', say: 'Lower HX SPLIT.' }]).bad.length > 0);
  T2.forEach(function (t, i) { var f = function (d) { return steps(copy(), d).some(function (x) { return x.indexOf(t[1]) >= 0; }); }; ck('   red when broken: "' + t[0] + '" has another name on the drawn board', f(BR[i]) && !f(W)); });
  console.log('\n' + pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0);
})();
