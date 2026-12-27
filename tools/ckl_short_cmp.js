#!/usr/bin/env node
/* ckl_short_cmp.js — a walkthrough before and after it is written in the short form (Blueprint/SHORT_STEP_GUIDE.md).
 *   node tools/ckl_short_cmp.js <base commit> [procedure id ...]      no id: every walkthrough of the shipped plant
 * 1. GRADING: everything except the display fields must be the same. A difference exits 1.
 * 2. LOST TEXT: each sentence of an old ask, ask_1m, note, speed_text or step text whose words are not on the new step any more, with its step and row.
 *    A sentence is "said" when all its numbers and names in capitals and most of its words are on the new face or ticks, or when it stands whole behind More. Read the list: it is not a failure. */
var cp = require('child_process'), fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), base = process.argv[2], ids = process.argv.slice(3);
if (!base) { console.log('usage: node tools/ckl_short_cmp.js <base commit> [procedure id ...]'); process.exit(2); }
function load(src) { var g = { RD: {} }; new Function('globalThis', src)(g); return g.RD; }
var A = load(cp.execFileSync('git', ['-C', ROOT, 'show', base + ':ui/manual_procedures.js'], { maxBuffer: 1e9 }).toString()), B = load(fs.readFileSync(path.join(ROOT, 'ui', 'manual_procedures.js'), 'utf8'));
var STEP = ['text', 'do', 'rules', 'alarm', 'more_if', 'note', 'why', 'learn', 'aim', 'speed_text'], ROW = ['tick', 'keep', 'ask', 'ask_1m', 'note', 'speed_text'], S = B.CklShort, bad = 0, lost = 0;
/* only the step's and the row's own display fields: the same names inside `strand`, `overtaken` or `watch` are compared */
function graded(p) { var q = JSON.parse(JSON.stringify(p)); q.steps.forEach(function (s) { STEP.forEach(function (k) { delete s[k]; }); (s.accs || []).forEach(function (e) { ROW.forEach(function (k) { delete e[k]; }); }); }); return q; }
function diff(a, b, at, out) { if (JSON.stringify(a) === JSON.stringify(b)) return; if (!a || !b || typeof a !== 'object' || typeof b !== 'object') { out.push(at + ': ' + JSON.stringify(a) + ' -> ' + JSON.stringify(b)); return; } Object.keys(Object.assign({}, a, b)).forEach(function (k) { diff(a[k], b[k], at + '.' + k, out); });
  if (JSON.stringify(Object.keys(a)) !== JSON.stringify(Object.keys(b)) && !out.length) out.push(at + ': same fields in another order'); }
/* six in ten of the sentence's longer words are on the face too: "If 10a is ticked, leave the rods" is not said by a stray "10" */
var near = function (x, face) { var w = (x.toLowerCase().match(/[a-z]{4,}/g) || []), f = face.toLowerCase(); return w.filter(function (y) { return f.indexOf(y) >= 0; }).length >= 0.6 * w.length; };
var sent = function (t) { return typeof t === 'string' ? t.split(/(?<=[.!?])\s+/).filter(Boolean) : []; }, keysOf = function (t) { return t.match(/[−+-]?\d+(?:\.\d+)?|\b[A-Z][A-Z]+\b|\{\w+\}/g) || []; };
A.MANUAL_PROCEDURES.pwr2.forEach(function (p) {
  if (ids.length && ids.indexOf(p.id) < 0) return;
  var q = B.MANUAL_PROCEDURES.pwr2.filter(function (x) { return x.id === p.id; })[0]; if (!q) { bad++; return console.log(p.id + ': GONE'); }
  var d = []; diff(graded(p), graded(q), p.id, d); bad += d.length ? 1 : 0;
  console.log(p.id + ': grading ' + (d.length ? 'DIFFERS\n   ' + d.slice(0, 12).join('\n   ') : 'the same') + ', ' + q.steps.filter(S.is).length + ' of ' + q.steps.length + ' steps short');
  p.steps.forEach(function (s, i) { var n = q.steps[i]; if (!n || JSON.stringify(s) === JSON.stringify(n)) return;
    var face = (S.is(n) ? S.face(n, true) + ' ' + S.warps(n).join(' ') + ' ' + n.do.map(function (o) { return o.t_1m || ''; }).join(' ') : n.text) + ' ' + (n.accs || []).map(function (e) { return e.tick || e.ask || ''; }).join(' '),
      more = [n.aim, n.learn, n.note, n.why].concat((n.accs || []).map(function (e) { return e.note; })).filter(Boolean).join(' ');
    var say = function (where, t) { sent(t).forEach(function (x) { var ks = keysOf(x); if (more.indexOf(x) >= 0 || face.indexOf(x) >= 0 || (ks.length && ks.every(function (k) { return face.indexOf(k) >= 0; }) && near(x, face))) return; lost++; console.log('   lost? step ' + (i + 1) + where + ': ' + x); }); };
    ['text', 'aim', 'note', 'why', 'speed_text', 'alarm'].forEach(function (k) { say(' ' + k, s[k]); });
    if (S.is(s)) s.do.forEach(function (o, k) { say(' action ' + (k + 1), o.t); });
    (s.accs || []).forEach(function (e, k) { ['ask', 'ask_1m', 'note', 'speed_text', 'tick'].forEach(function (f) { say(String.fromCharCode(97 + k) + ' ' + f, e[f]); }); }); });
});
console.log('\n' + (bad ? bad + ' walkthrough(s) GRADE DIFFERENTLY' : 'grading unchanged') + '; ' + lost + ' sentence(s) to read'); process.exit(bad ? 1 : 0);
