/*
 * run_news.js: the entries of site/news.js, the Announcements at the top of the Main Menu (owner, 2026-12-26). Every entry has its fields; every link goes somewhere;
 * nothing unreleased is shown on the public site; the two names a press reports by have plain names on the usage page. INJECTED: each rule is also run on a broken entry and must
 * complain, and the public rule on a broken copy of the file. The menu itself: verify_news_ui.js. Run: node test/run_news.js
 */
'use strict';
var fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), G = globalThis, pass = 0, fail = 0;
function read(p) { return fs.readFileSync(path.join(ROOT, p), 'utf8'); }
function ck(n, ok, d) { ok ? pass++ : fail++; console.log((ok ? 'PASS' : 'FAIL') + '  ' + n + (ok || d == null ? '' : '   (' + d + ')')); }
G.window = G; ['site/release.js', 'site/flags.js', 'site/news.js'].forEach(function (f) { require(path.join(ROOT, f)); });
var RD = G.RD, N = RD.News, REL = G.RD_RELEASE;
function wrong(list) {   // everything wrong with a list of entries, in words
  var bad = [], ids = {};
  list.forEach(function (it, i) {
    var at = it.id || '#' + i, no = function (w) { bad.push(at + ': ' + w); };
    if (!/^[a-z0-9.-]+$/.test(it.id || '')) no('id'); if (ids[it.id]) no('id used twice'); ids[it.id] = 1;
    if (!/^\d+\.\d+(\.\d+)?$/.test(it.version || '')) no('version');
    if (!it.title || it.title.length > 40) no('title');
    if (!it.text || !/\.$/.test(it.text) || it.text.length > 160 || (it.text.match(/\.(?= |$)/g) || []).length > 2) no('text: one or two sentences, 160 characters');
    if (/[—!]|&|</.test((it.title || '') + it.text)) no('text: a dash, an exclamation mark or markup');
    if (['public', 'preview', 'off'].indexOf(it.stage) < 0) no('stage');
    if (it.stage === 'public' && N.newer(it.version, REL)) no('public, but newer than this build (' + REL + ')');
    if (it.flag && !RD.Flags.entry(it.flag)) no('flag ' + it.flag + ' is not in site/flags.js');
    if (i && N.newer(it.version, list[i - 1].version)) no('newer than the entry above it');
    if ((it.links || []).length > 2) no('more than two links');
    (it.links || []).forEach(function (l) {
      if (!l.label) no('a link without a label');
      if (!N.TARGETS[l.to] && !(/^[\w./-]+\.html$/.test(l.to || '') && fs.existsSync(path.join(ROOT, l.to)))) no('link to ' + l.to);
    });
  });
  return bad;
}
ck('there is something to announce', N.ITEMS.length > 0);
ck('every entry is whole (' + N.ITEMS.length + ')', !wrong(N.ITEMS).length, wrong(N.ITEMS).join('; '));
/* INJECTED */
var good = { id: 'x', version: '1.12', stage: 'public', title: 'T', text: 'A fact.', links: [] };
[['id', { id: '' }], ['version', { version: 'soon' }], ['title', { title: '' }], ['text', { text: '' }], ['text', { text: 'One. Two. Three.' }], ['text', { text: 'Now even better!' }], ['stage', { stage: undefined }], ['newer than this build', { version: '99.0' }],
  ['flag', { flag: 'no_such' }], ['link to', { links: [{ label: 'a', to: 'nowhere.html' }] }], ['label', { links: [{ to: 'tour' }] }], ['more than two', { links: [1, 2, 3].map(function () { return { label: 'a', to: 'tour' }; }) }], ['link to classic', { links: [{ label: 'a', to: 'classic' }] }]
].forEach(function (b) { var w = wrong([Object.assign({}, good, b[1])]); ck('INJECTED ' + b[0] + ' ' + JSON.stringify(b[1]).slice(0, 60) + ': refused', w.length && w.join().indexOf(b[0]) >= 0, w.join()); });
ck('INJECTED: the whole entry the others are made from is accepted', !wrong([good]).length, wrong([good]).join());
ck('INJECTED: two entries with one id are refused', /twice/.test(wrong([good, good]).join()));
ck('INJECTED: an older entry on top is refused', /entry above/.test(wrong([Object.assign({}, good, { id: 'y', version: '1.11' }), good]).join()));

/* WHO SEES WHAT */
function shown(News, channel, list, release) {
  var c = G.RD_CHANNEL, r = G.RD_RELEASE; G.RD_CHANNEL = channel; if (release) G.RD_RELEASE = release;
  try { return News.items(list).map(function (x) { return x.id; }).join(); } finally { G.RD_CHANNEL = c; G.RD_RELEASE = r; }
}
var mix = [Object.assign({}, good, { id: 'prev', stage: 'preview' }), Object.assign({}, good, { id: 'typo', stage: 'pubic' }), Object.assign({}, good, { id: 'off', stage: 'off' }), Object.assign({}, good, { id: 'gated', flag: 'campaign' }), Object.assign({}, good, { id: 'future', version: '1.13' }), good];
var publicOk = function (News) { return shown(News, 'public', mix, '1.12.0') === 'x'; };
ck('the public site shows the released entry and none of the five that are not', publicOk(N), shown(N, 'public', mix, '1.12.0'));
ck('a test build shows them, two at most, never one that is off', shown(N, 'preview', mix, '1.12.0') === 'prev,typo' && shown(N, 'preview', mix.slice(2), '1.12.0') === 'gated,future', shown(N, 'preview', mix.slice(2), '1.12.0'));
ck('the 1.12 entries are hidden on a public 1.11.2 and shown on a public 1.12.0', shown(N, 'public', null, 'Alpha 1.11.2') === '' && shown(N, 'public', null, '1.12.0') === 'short-walkthroughs-1.12,phone-1.12');
[["it.stage !== 'public'", 'false', 'the stage'], ["if (pub && newer(", 'if (false && newer(', 'the version'], ["!it.flag ||", 'true ||', 'the flag']].forEach(function (b) {
  var src = read('site/news.js'), keep = RD.News; if (src.indexOf(b[0]) < 0) { ck('INJECTED ' + b[2] + ' is in the file', false); return; }
  (0, eval)(src.replace(b[0], b[1])); var ok = publicOk(RD.News); RD.News = keep; ck('INJECTED, ' + b[2] + ' ignored: the public check goes red', !ok);
});

/* LINKS */
var one = N.ITEMS[0], to = function () { return N.links(one).map(function (l) { return l.to; }).join(); };
ck('the first entry offers the tour, and no entry speaks of another board (owner, 2026-12-26: the new board waits for 1.13)', to() === 'tour' && !/classic|new board/i.test(JSON.stringify(N.ITEMS)), to());
G.RD_OFFLINE = true; ck('the offline single file leaves out what needs the site', to() === 'tour' && !N.links({ links: [{ label: 'a', to: 'physics.html' }] }).length, to()); delete G.RD_OFFLINE;
var html = require(path.join(ROOT, 'tools', 'make_portable.js')).build().html;
ck('the offline single file says that it is one, before the entries', html.indexOf('window.RD_OFFLINE = true') > 0 && html.indexOf('window.RD_OFFLINE = true') < html.indexOf('/* ===== ../site/news.js ===== */'));

/* COUNTED */
var app = read('ui/app.js'), names = read('worker/src/controls.js'), sent = (app.match(/'news_(?!item)[a-z_]+'/g) || []).map(function (s) { return s.slice(1, -1); }), enumOf = (/cta_click: [\s\S]*?\]/.exec(read('site/telemetry.js')) || [''])[0];
var asCommand = function (src) { return /TEL\.command\(\{ action: [^}]*'news_/.test(src); };
ck('no press here is sent as a control of the plant: who only presses Hide has not played', !asCommand(app) && sent.every(function (s) { return enumOf.indexOf("'" + s + "'") > 0; }), enumOf.slice(0, 200));
ck('INJECTED, Hide sent as a command again: goes red', asCommand(app.replace("menuCta(fold ? 'news_fold' : 'news_unfold')", "TEL.command({ action: fold ? 'news_fold' : 'news_unfold' })")));
ck('every press has a plain name on the usage page (' + sent.length + ')', sent.length === 5 && sent.every(function (s) { return new RegExp('\\b' + s + ": '[A-Z]").test(names); }), sent.join());
console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
