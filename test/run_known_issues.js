/* run_known_issues.js: known-issues.html (#353) says what tools/known_issues.json says, in plain words, and names nothing that has shipped as fixed.
 * No network: whether the issues are still open is asked by tools/check_known_issues.js at a release. INJECTED: every rule is also run on a broken copy. */
'use strict';
var fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), pass = 0, fail = 0;
var K = require('../tools/check_known_issues.js'), D = K.data(), html = fs.readFileSync(K.PAGE, 'utf8').replace(/\r\n/g, '\n');
function ck(n, ok, d) { ok ? pass++ : fail++; console.log((ok ? 'PASS' : 'FAIL') + '  ' + n + (ok || d == null ? '' : '   (' + d + ')')); }
var REL = /RD_RELEASE\s*=\s*"([^"]+)"/.exec(fs.readFileSync(path.join(ROOT, 'site/release.js'), 'utf8'))[1];
function num(v) { var m = /^(\d+)\.(\d+)\.(\d+)/.exec(v); return m ? m[1] * 1e6 + m[2] * 1e3 + +m[3] : NaN; }
/* a release candidate of 1.12.1 may still say "fixed in the next version"; 1.12.1 itself may not */
function shipped(v, rel) { return !(num(v) > num(rel) || (num(v) === num(rel) && /-rc\d+$/.test(rel))); }
function wrong(d, rel) {   // everything wrong with a list, in words
  var bad = [], seen = {};
  d.issues.forEach(function (i) {
    var no = function (w) { bad.push('#' + i.issue + ': ' + w); }, all = [i.text, i.meanwhile].filter(Boolean).join(' ');
    if (!(i.issue > 0) || seen[i.issue]) no('number'); seen[i.issue] = 1;
    if (d.not_listed[i.issue]) no('listed and not listed');
    if (!/^[A-Z].*[^.]\.$/.test(i.text || '') || /[.!?] /.test(i.text)) no('text: one sentence');
    if (i.meanwhile != null && (!/^[A-Z].*\.$/.test(i.meanwhile) || /[.!?] /.test(i.meanwhile))) no('meanwhile: one sentence');
    if (/\b(RBMK|BWR|PWR2?|Alpha|Tavg|ADV|SG|RCP|pcm|severity|audit|model|engine|seed|commit)\b|[—!#`_]|\.js/.test(all)) no('a word of ours, not the player\'s');
    if (i.fixed_in != null && shipped(i.fixed_in, rel)) no('fixed in ' + i.fixed_in + ', and this is ' + rel + ': take it out, or raise fixed_in if the fix is not in this release');
  });
  Object.keys(d.not_listed).forEach(function (n) { if (!/\w.*\.$/.test(d.not_listed[n])) bad.push('#' + n + ': not_listed without a reason'); });
  return bad;
}
ck('every line is one plain sentence with a number (' + D.issues.length + ')', !wrong(D, REL).length, wrong(D, REL).join('; '));
ck('the page shows the list as it is written', K.render(html, D) === html, 'node tools/check_known_issues.js --write');
/* INJECTED */
function one(o) { return { issues: [Object.assign({ issue: 1, text: 'The level is wrong.' }, o)], not_listed: {} }; }
ck('INJECTED: the entry the others are made from is accepted', !wrong(one({}), '1.12.0').length, wrong(one({}), '1.12.0').join());
[['no number', { issue: 0 }, /number/], ['two sentences', { text: 'One. Two.' }, /text/], ['no text', { text: '' }, /text/], ['a word of ours', { text: 'The ADV is small.' }, /word/],
  ['a reactor type on hold', { text: 'The BWR is wrong.' }, /word/], ['two sentences of advice', { meanwhile: 'Wait. Then go.' }, /meanwhile/], ['fixed in the version that is out', { fixed_in: '1.12.0' }, /take it out/],
].forEach(function (b) { var w = wrong(one(b[1]), '1.12.0').join(); ck('INJECTED ' + b[0] + ': refused', b[2].test(w), w || 'accepted'); });
ck('INJECTED: "fixed in 1.12.1" stands in 1.12.0 and in 1.12.1-rc2, not in 1.12.1 or 1.13.0',
  !shipped('1.12.1', '1.12.0') && !shipped('1.12.1', '1.12.1-rc2') && shipped('1.12.1', '1.12.1') && shipped('1.12.1', '1.13.0'));
ck('INJECTED: one number twice is refused', /number/.test(wrong({ issues: [one({}).issues[0], one({}).issues[0]], not_listed: {} }, '1.12.0').join()));
ck('INJECTED: a changed sentence, and a line taken out of the page, are both seen',
  K.render(html, one({})) !== html && K.render(html.replace(/ *<li>.*<\/li>\n/, ''), D) !== html.replace(/ *<li>.*<\/li>\n/, ''));
/* THE COMPARISON WITH GITHUB, on made-up answers */
var bug = function (n, l) { return { number: n, title: 't' + n, labels: l || ['type-bug', 'plant-pwr'] }; }, base = { issues: one({}).issues, not_listed: { 2: 'Why.' } };
ck('open and listed, or open with a reason: nothing to say', !K.compare(base, [bug(1), bug(2), bug(3, ['type-feature', 'plant-pwr']), bug(4, ['type-bug', 'plant-bwr'])]).length);
ck('INJECTED: a listed issue that is closed is named', /^#1 is listed and closed/.test(K.compare(base, [bug(2)]).join()));
ck('INJECTED: an open bug that nobody listed is named', /^#5 is an open bug/.test(K.compare(base, [bug(1), bug(2), bug(5)]).join()));
ck('INJECTED: an open bug in a shared part (saving, the phone) is named', /^#6 is an open bug/.test(K.compare(base, [bug(1), bug(2), bug(6, ['type-bug', 'plant-shared'])]).join()));
ck('INJECTED: a reason for a closed issue is named', /^#2 is in not_listed and closed/.test(K.compare(base, [bug(1)]).join()));
console.log('\nKNOWN ISSUES: ' + (fail ? 'FAIL' : 'OK') + '  ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
