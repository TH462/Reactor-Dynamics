/* tools/check_known_issues.js: keeps known-issues.html true (#353).
 *
 *   node tools/check_known_issues.js            the page against tools/known_issues.json, then the list against the open issues
 *                                               (gh). Names every listed issue that is closed and every open bug of the
 *                                               plant or its shared parts (type-bug with plant-pwr or plant-shared) that is neither listed nor in `not_listed`.
 *   node tools/check_known_issues.js --write    writes the list into the page first
 *
 * Exit 0: nothing to do. 1: something is named above. 2: GitHub could not be asked, which is not "all is well".
 * It never edits the list: whether a player sees a bug, and in which words, is judgement. The page and the CI test
 * (test/run_known_issues.js) use no network. */
'use strict';
var fs = require('fs'), path = require('path'), cp = require('child_process');
var ROOT = path.join(__dirname, '..'), PAGE = path.join(ROOT, 'known-issues.html');
var REPO = 'TH462/Reactor-Dynamics', MARK = /(<!-- LIST -->\n)[\s\S]*?( *<!-- \/LIST -->)/;

function data() { return JSON.parse(fs.readFileSync(path.join(__dirname, 'known_issues.json'), 'utf8')); }
function esc(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
function list(d) {
  if (!d.issues.length) return '  <p>No known problems at the moment.</p>\n';
  return '  <ul>\n' + d.issues.map(function (i) {
    return '    <li>' + esc([i.text, i.meanwhile, i.fixed_in ? 'This is fixed in the next version.' : ''].filter(Boolean).join(' ')) +
      ' <a class="iss" href="https://github.com/' + REPO + '/issues/' + i.issue + '" rel="noopener">#' + i.issue + '</a></li>\n';
  }).join('') + '  </ul>\n';
}
/* the page with the list of `d` in it */
function render(html, d) {
  if (!MARK.test(html)) throw new Error('known-issues.html has no LIST marks');
  return html.replace(MARK, function (_, a, b) { return a + list(d) + b; });
}
/* open: [{ number, title, labels: [name] }], every open issue */
function compare(d, open) {
  var isOpen = {}, known = {}, out = [];
  open.forEach(function (o) { isOpen[o.number] = o; });
  d.issues.forEach(function (i) { known[i.issue] = 1; if (!isOpen[i.issue]) out.push('#' + i.issue + ' is listed and closed: take it out, "' + i.text + '"'); });
  Object.keys(d.not_listed).forEach(function (n) { known[n] = 1; if (!isOpen[n]) out.push('#' + n + ' is in not_listed and closed: take it out'); });
  open.forEach(function (o) {
    if (o.labels.indexOf('type-bug') >= 0 && (o.labels.indexOf('plant-pwr') >= 0 || o.labels.indexOf('plant-shared') >= 0) && !known[o.number])
      out.push('#' + o.number + ' is an open bug and not listed: "' + o.title + '". List it if a player sees it, else give the reason in not_listed');
  });
  return out;
}
module.exports = { data: data, list: list, render: render, compare: compare, PAGE: PAGE };

if (require.main === module) {
  var d = data(), html = fs.readFileSync(PAGE, 'utf8').replace(/\r\n/g, '\n'), want = render(html, d), said = [];
  if (process.argv.indexOf('--write') >= 0) { fs.writeFileSync(PAGE, want); console.log('wrote known-issues.html, ' + d.issues.length + ' problems'); }
  else if (want !== html) said.push('known-issues.html is not what tools/known_issues.json says: node tools/check_known_issues.js --write');
  var r = cp.spawnSync('gh', ['issue', 'list', '--repo', REPO, '--state', 'open', '--limit', '1000', '--json', 'number,title,labels'], { encoding: 'utf8' }), open = null;
  if (r.status === 0) open = JSON.parse(r.stdout).map(function (o) { return { number: o.number, title: o.title, labels: o.labels.map(function (l) { return l.name; }) }; });
  if (open && open.length) said = said.concat(compare(d, open));
  said.forEach(function (s) { console.log(s); });
  if (!open || !open.length) { console.log('GitHub could not be asked: ' + ((r.error && r.error.message) || r.stderr || 'no open issue came back').trim()); process.exit(2); }
  if (!said.length) console.log('known issues: ' + d.issues.length + ' listed, all open; no open bug is missing');
  process.exit(said.length ? 1 : 0);
}
