/*
 * run_pending.js — the dashboard's Pending page (worker/src/pending.js; OWNER, 2026-12-22: "Add a
 * page to the analytics site for your reports for pending work ..." and "add a feedback button
 * like we have in the sim to the reports page. This way I could leave you notes"), its uploader
 * (tools/push_pending.js) and its note reader (tools/read_pending_notes.js).
 *
 * Drives handleDashboard itself with a real sign-in and a fake R2 bucket. No network.
 *
 *   node test/run_pending.js [--inject=<name>] [--list-injections]
 */
'use strict';
var fs = require('fs');
var os = require('os');
var path = require('path');

var ROOT = path.join(__dirname, '..');
var nPass = 0, nFail = 0;
function ck(name, cond, note) {
  if (cond) nPass++; else nFail++;
  console.log((cond ? '  PASS  ' : '  FAIL  ') + name + (!cond && note ? '  -- ' + note : ''));
}

var INJECT = (/--inject=([\w-]+)/.exec(process.argv.join(' ')) || [])[1] || null;
var INJECTIONS = {
  'no-auth': ['dashboard.js', "if (!session) return loginPage('', {}, 200,", "if (!session && url.searchParams.get('view') !== 'pending') return loginPage('', {}, 200,"],
  'note-not-carried': ['dashboard.js', "+ hidden('next', c.next) + hidden('about', c.about) + hidden('text', c.text)", ''],
  'carry-any-site': ['dashboard.js', "const ours = !!request.headers.get('Origin') && request.headers.get('Origin') === url.origin;", 'const ours = true;'],
  'login-no-referrer': ['dashboard.js', "carry ? { 'Referrer-Policy': 'same-origin' } : {}", '{}'],
  'outage-loses-text': ['pending.js', 'if (o.draft) return listPage(env, o); ', ''],
  'carry-raw': ['dashboard.js', `value="' + esc(v) +`, `value="' + v +`],
  'no-post-auth': ['dashboard.js', "if (!await authed(env, request)) return loginPage(carry.text ?", "if (false) return loginPage(carry.text ?"],
  'no-origin': ['pending.js', "if (request.headers.get('Origin') !== url.origin)", 'if (false)'],
  'no-escape': ['pending.js', "const lines = esc(String(source == null ? '' : source).replace(/\\u0000/g, ''))", "const lines = (String(source == null ? '' : source).replace(/\\u0000/g, ''))"],
  'raw-note': ['pending.js', "'<div>' + esc(n.text) + '</div></div>'", "'<div>' + n.text + '</div></div>'"],
  'any-link': ['pending.js', '/^https?:\\/\\/[^\\u0000]+$/i.test(href)', 'true'],
  'any-img-name': ['pending.js', 'if (!IMG_NAME.test(name)) return none();', ''],
  'any-report-id': ['pending.js', 'if (!isId(id)) return notFound();', ''],
  'any-target': ['pending.js', 'const found = m && isId(m[2]) ? list.find((x) => x.id === m[2]) : null;', "const found = m ? { title: '' } : null;"],
  'one-key-a-second': ['pending.js', "Array.from(rnd, (b) => b.toString(16).padStart(2, '0')).join('')", "''"],
  'draft-lost': ['pending.js', "(mine ? esc(draft.text) : '')", "''"],
  'no-referrer': ['pending.js', "'Referrer-Policy': 'same-origin'", "'Referrer-Policy': 'no-referrer'"],
};
if (process.argv.indexOf('--list-injections') !== -1) { console.log(Object.keys(INJECTIONS).join('\n')); process.exit(0); }

function loadEsm(entry) {
  var built = {};
  function build(rel) {
    if (built[rel]) return built[rel];
    var src = fs.readFileSync(path.join(ROOT, 'worker', 'src', rel), 'utf8');
    var inj = INJECT && INJECTIONS[INJECT];
    if (inj && inj[0] === rel) {
      if (src.indexOf(inj[1]) === -1) throw new Error('injection anchor not found: ' + INJECT);
      src = src.replace(inj[1], function () { return inj[2]; });
    }
    src = src.replace(/from\s+'\.\/([\w.]+\.js)'/g, function (_, dep) { return "from '" + build(dep) + "'"; });
    built[rel] = 'data:text/javascript;base64,' + Buffer.from(src, 'utf8').toString('base64');
    return built[rel];
  }
  return import(build(entry));
}

function bucket(store) {
  var asked = [];
  return {
    asked: asked,
    store: store,
    get: async function (key) {
      asked.push(key);
      if (!Object.prototype.hasOwnProperty.call(store, key)) return null;
      var v = store[key];
      return { body: v, text: async function () { return String(v); } };
    },
    put: async function (key, v) { store[key] = String(v); },
    list: async function (o) {
      return { objects: Object.keys(store).filter(function (k) { return k.indexOf(o.prefix) === 0; }).sort()
        .map(function (k) { return { key: k }; }), truncated: false };
    },
  };
}
var notesIn = function (b) { return Object.keys(b.store).filter(function (k) { return k.indexOf('pending/notes/') === 0; }); };

var HOSTILE = [
  '# Hostile title', '', '<script>alert(1)</script>', '', '<img src=x onerror=alert(2)>', '',
  '[js](javascript:alert(3)) [data](data:text/html,x) [rel](/dashboard?x) [ok](https://example.com/a_b_c?x=1&y=2)', '',
  '![a" onerror="alert(4)](img/pic.png) ![bad](https://example.com/t.png) ![up](img/../index.json)', '',
  '[q](https://example.com/"onmouseover="alert(5))', '', '> <b onclick=x>quoted</b>', '',
  '```', '<iframe src=javascript:alert(6)>', '```', '', '- `<svg onload=alert(7)>`',
].join('\n');

var NORMAL = ['# Sound for the sim', '', '## Options', '', 'A **bold** and *italic* line with `a_b` code.', '',
  '- one', '- two', '  - nested', '', '1. first', '2. second', '', '> quoted', '', '---', '',
  '![the board](img/pic.png)'].join('\n');

var INDEX = {
  waiting: [{ id: 'pick-sound', title: 'Pick a sound', decide: 'Which sound set', options: ['Clicks', 'Alarms'],
    pick: 'Alarms', default: 'I build nothing', report: 'sound' }],
  reports: [{ id: 'sound', title: 'Sound for the sim', date: '2026-12-22', status: 'planned' },
    { id: 'hostile', title: '<script>t</script>', date: '2026-12-22', status: 'being built' }],
};

// Every tag in the page body must be one the renderer writes, with only its own attributes.
function badMarkup(body) {
  var tags = body.match(/<[^>]*>/g) || [];
  return tags.filter(function (t) {
    return !/^<\/?(p|h[1-4]|ul|ol|li|strong|em|code|pre|blockquote|hr|div)>$/.test(t)
      && !/^<\/(a|span)>$/.test(t)
      && !/^<img src="\?view=pending&amp;img=[a-z0-9._-]+" alt="[^"<>]*">$/.test(t)
      && !/^<a href="https?:\/\/[^"<>\s]*" rel="noopener noreferrer">$/.test(t);
  });
}
var column = function (page) { return page.slice(page.indexOf('<div class="pd">'), page.indexOf('</body>')); };

(async function () {
  var dash = await loadEsm('dashboard.js');
  var mod = await loadEsm('pending.js');
  var store = {
    'pending/index.json': JSON.stringify(INDEX), 'pending/sound.md': NORMAL, 'pending/hostile.md': HOSTILE,
    'pending/img/pic.png': 'PNGBYTES', 'pending/img/x.svg': '<svg/>', 'bundles/secret.png': 'NO',
  };
  var env = { DASHBOARD_PASSWORD: 'pw', DASHBOARD_HMAC_KEY: 'k'.repeat(32), BUNDLES: bucket(store) };
  var cookie = '';
  var ORIGIN = 'https://w.example';
  var answer = async function (res) {
    return { status: res.status, type: res.headers.get('Content-Type'), headers: res.headers, text: await res.text() };
  };
  var go = async function (query, e, c) {
    var url = new URL(ORIGIN + '/dashboard' + query);
    return answer(await dash.handleDashboard(e || env, url,
      new Request(url, { headers: { Cookie: c === undefined ? cookie : c } })));
  };
  var post = async function (fields, o) {
    o = o || {};
    var url = new URL(ORIGIN + '/dashboard?view=pending');
    var headers = { Cookie: o.cookie === undefined ? cookie : o.cookie };
    if (o.origin !== null) headers.Origin = o.origin === undefined ? ORIGIN : o.origin;
    return answer(await dash.handleDashboard(o.env || env, url,
      new Request(url, { method: 'POST', headers: headers, body: new URLSearchParams(fields) })));
  };
  var url = new URL(ORIGIN + '/dashboard');
  var login = await dash.handleDashboard(env, url, new Request(url, { method: 'POST',
    body: new URLSearchParams({ action: 'login', password: 'pw' }) }));
  var signedIn = String(login.headers.get('Set-Cookie')).split(';')[0];

  console.log('\nSigned out');
  var queries = ['?view=pending', '?view=pending&report=sound', '?view=pending&img=pic.png'];
  var forged = 'rd_dash=' + (Date.now() + 1e7) + '.0123456789abcdef.AAAA';
  for (var i = 0; i < queries.length; i++) {
    for (var c of ['', forged]) {
      env.BUNDLES.asked.length = 0;
      var out = await go(queries[i], null, c);
      ck((c ? 'forged cookie' : 'no cookie') + ' gets the sign-in page: ' + queries[i],
        /name="password"/.test(out.text) && !/Pick a sound|Sound for the sim|PNGBYTES|Pending/.test(out.text)
        && env.BUNDLES.asked.length === 0);
    }
  }
  for (var c2 of ['', forged]) {
    var p0 = await post({ action: 'note', about: 'general', text: 'hello' }, { cookie: c2 });
    ck((c2 ? 'forged cookie' : 'no cookie') + ' POST is refused and stores nothing',
      /name="password"/.test(p0.text) && notesIn(env.BUNDLES).length === 0);
  }
  cookie = signedIn;

  console.log('\nNormal page');
  var list = await go('?view=pending');
  ck('list: both parts, the pick, the default and the report link', list.status === 200
    && /Waiting on you \(1\)/.test(list.text) && /My pick<\/span><br>Alarms/.test(list.text)
    && /With no answer<\/span><br>I build nothing/.test(list.text)
    && list.text.indexOf('href="?view=pending&amp;report=sound"') !== -1);
  ck('list: says when notes are read', /read the next time Claude is working, not instantly/.test(list.text));
  ck('list: a note box for general and for the item', /name="about" value="general"/.test(list.text)
    && /name="about" value="item:pick-sound"/.test(list.text) && /\.note-form textarea \{[^}]*font:17px/.test(list.text));
  ck('the menu holds Pending and marks it, and only it', /<nav>.*<a class="on" href="\?view=pending">Pending<\/a>.*<\/nav>/s.test(list.text) && (list.text.match(/<a class="on"/g) || []).length === 1);
  ck('the page sends its own Origin on the form (not no-referrer)', list.headers.get('Referrer-Policy') === 'same-origin');
  ck('a title from index.json is escaped', list.text.indexOf('<script>') === -1 && /&lt;script&gt;t/.test(list.text));
  var rep = await go('?view=pending&report=sound');
  var col = column(rep.text);
  ck('report: title once, not repeated from the # line', (col.match(/Sound for the sim/g) || []).length === 1);
  ck('report: headings, bold, italic, code', /<h3>Options<\/h3>/.test(col) && /<strong>bold<\/strong>/.test(col)
    && /<em>italic<\/em>/.test(col) && /<code>a_b<\/code>/.test(col));
  ck('report: lists nest and close', /<ul><li>\none\n<\/li><li>\ntwo\n<ul><li>\nnested\n<\/li><\/ul>\n<\/li><\/ul>\n<ol><li>\nfirst/.test(col));
  ck('report: quote, rule, image through the Worker', /<blockquote><p>quoted<\/p><\/blockquote>/.test(col)
    && /<hr>/.test(col) && col.indexOf('<img src="?view=pending&amp;img=pic.png" alt="the board">') !== -1);
  ck('report: its own note box', /name="about" value="report:sound"/.test(col));
  ck('report: 17 px column and full-width pictures', /\.pd \{[^}]*font-size:17px/.test(rep.text) && /\.pd img \{[^}]*width:100%/.test(rep.text));
  var img = await go('?view=pending&img=pic.png');
  ck('image: type, nosniff, no-store', img.status === 200 && img.type === 'image/png' && img.text === 'PNGBYTES'
    && img.headers.get('X-Content-Type-Options') === 'nosniff' && img.headers.get('Cache-Control') === 'no-store');

  console.log('\nOdd names');
  for (var n of ['../index.json', '..%2Findex.json', 'a/b.png', '..%2F..%2Fbundles%2Fsecret.png', 'x.svg', '.png', 'PIC.PNG', 'pic.png%00', '']) {
    env.BUNDLES.asked.length = 0;
    var r = await go('?view=pending&img=' + n);
    ck('image refused without a read: "' + n + '"', r.status === 404 && env.BUNDLES.asked.length === 0);
  }
  for (var id of ['..', '..%2Findex', 'img%2Fpic', 'sound.md', 'Sound', '']) {
    env.BUNDLES.asked.length = 0;
    var r2 = await go('?view=pending&report=' + id);
    ck('report refused without a read: "' + id + '"', r2.status === 404 && env.BUNDLES.asked.length === 0);
  }

  console.log('\nHostile markdown');
  var h = column((await go('?view=pending&report=hostile')).text);
  h = h.slice(h.indexOf('</p>') + 4, h.indexOf('<hr><details'));
  var bad = badMarkup(h);
  ck('only the renderer\'s own tags and attributes come out', h.length > 100 && bad.length === 0, bad.slice(0, 3).join(' '));
  ck('script arrives as text', /&lt;script&gt;alert\(1\)&lt;\/script&gt;/.test(h));
  ck('on-handler arrives as text', /&lt;img src=x onerror=alert\(2\)&gt;/.test(h));
  ck('javascript:, data: and relative links are not links', !/href="(javascript|data|\/)/i.test(h) && /\[js\]\(javascript:/.test(h));
  ck('an https link works and keeps its underscores', h.indexOf('<a href="https://example.com/a_b_c?x=1&amp;y=2" rel=') !== -1);
  ck('a remote or traversing image is not an image', (h.match(/<img /g) || []).length === 1);
  ck('a NUL in the source cannot reach a held tag', mod.markdown('`a` \u00000\u0000').split('<code>').length === 2);

  console.log('\nNotes: refusals');
  for (var origin of ['https://evil.example', 'null', null]) {
    var f = await post({ action: 'note', about: 'general', text: 'hello' }, { origin: origin });
    ck('foreign or missing Origin refused, nothing stored: ' + origin, f.status === 403 && notesIn(env.BUNDLES).length === 0);
  }
  var long = 'x'.repeat(4001);
  var refusals = [['empty', 'general', '  \r\n '], ['oversized', 'general', long], ['unknown item', 'item:nope', 'keep me'],
    ['unknown report', 'report:nope', 'keep me'], ['report id as item', 'item:sound', 'keep me'],
    ['odd id', 'report:../x', 'keep me'], ['odd kind', 'bundles:x', 'keep me']];
  for (var rf of refusals) {
    var res = await post({ action: 'note', about: rf[1], text: rf[2] });
    ck(rf[0] + ' note refused, nothing stored', (res.status === 400 || res.status === 404) && notesIn(env.BUNDLES).length === 0, String(res.status));
  }
  ck('an oversized note comes back whole', (await post({ action: 'note', about: 'general', text: long })).text.indexOf(long) !== -1);
  ck('text for a vanished item comes back in the general box',
    /value="general"><textarea[^>]*>\nkeep me<\/textarea>/.test((await post({ action: 'note', about: 'item:nope', text: 'keep me' })).text));

  console.log('\nNotes: failed save');
  var broken = bucket(Object.assign({}, store));
  broken.put = async function () { throw new Error('r2 down'); };
  var benv = Object.assign({}, env, { BUNDLES: broken });
  for (var target of ['general', 'item:pick-sound', 'report:sound']) {
    var fl = await post({ action: 'note', about: target, text: 'line one\nline <two>' }, { env: benv });
    ck('failed save says so and keeps the text: ' + target, fl.status === 503 && /Not saved: r2 down/.test(fl.text)
      && fl.text.indexOf('value="' + target + '"><textarea') !== -1 && fl.text.indexOf('\nline one\nline &lt;two&gt;</textarea>') !== -1
      && !/Note saved/.test(fl.text));
  }

  console.log('\nNotes: saving');
  var script = '<script>alert(9)</script>\r\n"quoted" & more';
  var RealDate = Date;
  var at = '2026-12-22T15:00:00.000Z';         // the clock is pinned: order must not depend on today
  global.Date = class extends RealDate {
    constructor(...a) { super(...(a.length ? a : [at])); }
  };
  var s1 = await post({ action: 'note', about: 'general', text: script });
  var s2 = await post({ action: 'note', about: 'general', text: 'second' });
  ck('saved: a 303 back to the list', s1.status === 303 && s1.headers.get('Location') === '/dashboard?view=pending&saved=1');
  ck('two notes at the same instant both survive', s2.status === 303 && notesIn(env.BUNDLES).length === 2, String(notesIn(env.BUNDLES).length));
  at = '2026-12-22T15:01:00.000Z';
  var s3 = await post({ action: 'note', about: 'item:pick-sound', text: 'take the alarms' });
  at = '2026-12-22T15:02:00.000Z';
  var s4 = await post({ action: 'note', about: 'report:sound', text: 'on the report' });
  global.Date = RealDate;
  ck('saved from a report: back to that report', s4.headers.get('Location') === '/dashboard?view=pending&report=sound&saved=1' && s3.status === 303);
  var recs = notesIn(env.BUNDLES).map(function (k) { return JSON.parse(store[k]); });
  var item = recs.find(function (x) { return x.about === 'item'; });
  ck('the record carries what it is about, the text and the time', item && item.id === 'pick-sound' && item.title === 'Pick a sound'
    && item.text === 'take the alarms' && /^\d{4}-\d\d-\d\dT/.test(item.time));
  ck('the key is under pending/notes/ with a UTC stamp', notesIn(env.BUNDLES).every(function (k) {
    return /^pending\/notes\/\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d\.\d{3}Z-[0-9a-f]{16}\.json$/.test(k); }), notesIn(env.BUNDLES)[0]);
  var after = await go('?view=pending&saved=1');
  ck('the list says Note saved and shows the notes as New', /Note saved/.test(after.text)
    && /take the alarms/.test(after.text) && (after.text.match(/<b>New<\/b>/g) || []).length === 3);
  ck('script in a note is inert', after.text.indexOf('<script>') === -1 && /&lt;script&gt;alert\(9\)&lt;\/script&gt;\n&quot;quoted&quot; &amp; more/.test(after.text));
  ck('a report shows only its own note', /on the report/.test((await go('?view=pending&report=sound')).text)
    && !/take the alarms|on the report/.test(column((await go('?view=pending&report=hostile')).text)) && !/on the report/.test(after.text));
  store['pending/notes_read.json'] = JSON.stringify({ read: notesIn(env.BUNDLES) });
  ck('a read note loses its New mark', !/<b>New<\/b>/.test((await go('?view=pending')).text));
  delete store['pending/notes_read.json'];
  var gone = await go('?view=pending', Object.assign({}, env, { BUNDLES: bucket(Object.assign({}, store, { 'pending/index.json': '{"waiting":[],"reports":[]}' })) }));
  ck('notes on items since removed still show', /take the alarms/.test(gone.text) && /on the report/.test(gone.text));

  console.log('\nA note whose session ran out');
  var send = async function (fields, from, e) {
    var body = new URLSearchParams(fields);
    var h = from === null ? {} : { Origin: from || ORIGIN };
    return answer(await dash.handleDashboard(e || env, new URL(ORIGIN + '/dashboard'), new Request(ORIGIN + '/dashboard', { method: 'POST', headers: h, body: body })));
  };
  var typed = 'line one\n"><script>alert(9)</script>';
  var before = notesIn(env.BUNDLES).length;
  var out1 = await send({ action: 'note', about: 'item:pick-sound', text: typed });
  ck('signed out: a sign-in page that carries the text, escaped, and shows nothing pending',
    /name="password"/.test(out1.text) && out1.text.indexOf('name="about" value="item:pick-sound"') !== -1
    && out1.text.indexOf('&lt;script&gt;alert(9)') !== -1 && out1.text.indexOf('<script>alert(9)') === -1 && out1.text.indexOf('Pick a sound') === -1);
  var out2 = await send({ action: 'login', password: 'no', next: 'pending', about: 'item:pick-sound', text: typed });
  ck('a wrong password keeps the text and gives no cookie', out2.status === 401 && out2.text.indexOf('&lt;script&gt;alert(9)') !== -1 && !out2.headers.get('Set-Cookie'));
  var out3 = await send({ action: 'login', password: 'pw', next: 'pending', about: 'item:pick-sound', text: typed });
  ck('the right one signs in and puts the text back in its box', out3.status === 200 && /HttpOnly/.test(out3.headers.get('Set-Cookie') || '')
    && /<details class="note-form" open>[\s\S]*Press Send[\s\S]*value="item:pick-sound"[\s\S]*line one/.test(out3.text) && out3.text.indexOf('<script>alert(9)') === -1);
  ck('the sign-in page that carries a note posts its own Origin', out1.headers.get('Referrer-Policy') === 'same-origin' && out2.headers.get('Referrer-Policy') === 'same-origin');
  for (var bad2 of ['https://evil.example', 'null', null]) {
    var e1 = await send({ action: 'note', about: 'general', text: 'EVIL' }, bad2);
    var e2 = await send({ action: 'login', password: 'no', next: 'pending', about: 'general', text: 'EVIL' }, bad2);
    var e3 = await send({ action: 'login', password: 'pw', next: 'pending', about: 'general', text: 'EVIL' }, bad2);
    ck('text from another site is never carried: ' + bad2, (e1.text + e2.text + e3.text).indexOf('EVIL') === -1
      && e3.headers.get('Location') === '/dashboard?view=pending' && /HttpOnly/.test(e3.headers.get('Set-Cookie') || ''));
  }
  var lines = new Array(100).join('0123456789012345678901234567890123456789\r\n').slice(0, 4080) + 'THE END';
  var near = lines.replace(/\r\n/g, '\n').slice(-3990), raw = near.replace(/\n/g, '\r\n');
  ck('a near-limit note keeps its ending', raw.length > 4000 && /THE END/.test((await send({ action: 'note', about: 'general', text: raw })).text));
  var boom = async function () { throw new Error('R2 down'); };
  var dead = Object.assign({}, env, { BUNDLES: { get: boom, put: boom, list: boom } });
  var o1 = await post({ action: 'note', about: 'report:sound', text: 'keep this' }, { env: dead });
  ck('storage down: a report note is not saved, says so, keeps the text', o1.status === 503 && /Not saved/.test(o1.text) && /keep this<\/textarea>/.test(o1.text));
  var o2 = await send({ action: 'login', password: 'pw', next: 'pending', about: 'report:sound', text: 'keep this' }, ORIGIN, dead);
  ck('storage down at sign-in: the carried note is kept', /keep this<\/textarea>/.test(o2.text));
  var gone = Object.assign({}, env, { BUNDLES: bucket({ 'pending/index.json': JSON.stringify(INDEX) }) });
  var o3 = await send({ action: 'login', password: 'pw', next: 'pending', about: 'report:sound', text: 'keep this' }, ORIGIN, gone);
  ck('a report with no file: the carried note is kept', /keep this<\/textarea>/.test(o3.text));
  var left = Object.assign({}, env, { BUNDLES: bucket({ 'pending/index.json': '{"waiting":[],"reports":[]}', 'pending/sound.md': NORMAL }) });
  var o4 = await post({ action: 'note', about: 'report:sound', text: 'keep this' }, { env: left });
  ck('a report off the list: the text moves to the general box', o4.status === 400 && /value="general"[\s\S]*keep this<\/textarea>/.test(o4.text));
  ck('and saves nothing until Send', notesIn(env.BUNDLES).length === before);
  var land = async function (next) { var a = await send(Object.assign({ action: 'login', password: 'pw' }, next ? { next: next } : {})); return a.status + ' ' + a.headers.get('Location'); };
  ck('sign-in lands where it was asked from', await land('pending') === '303 /dashboard?view=pending' && await land('') === '303 /dashboard');
  ck('and never at another address', await land('https://evil.example') === '303 /dashboard');

  console.log('\nMissing and broken content');
  var empty = Object.assign({}, env, { BUNDLES: bucket({}) });
  var m0 = await go('?view=pending', empty);
  ck('no index.json: Nothing pending and a general note box, 200', m0.status === 200 && /Nothing pending/.test(m0.text) && /value="general"/.test(m0.text));
  for (var junk of ['{nope', '[]', 'null', '{"waiting":1,"reports":[]}']) {
    var m1 = await go('?view=pending', Object.assign({}, env, { BUNDLES: bucket({ 'pending/index.json': junk }) }));
    ck('broken index.json is an error line: ' + junk, m1.status === 200 && /Could not read the pending list/.test(m1.text));
  }
  var m2 = await go('?view=pending', Object.assign({}, env, { BUNDLES: bucket({ 'pending/index.json': '{"waiting":[null,{}],"reports":[5,{"id":"../x"}]}' }) }));
  ck('junk entries render, a bad id gets no link', m2.status === 200 && m2.text.indexOf('report=../x') === -1);
  var down = async function () { throw new Error('r2 down'); };
  var m3 = await go('?view=pending', Object.assign({}, env, { BUNDLES: { get: down, list: down } }));
  ck('a failing bucket is not a 500', m3.status === 200 && /r2 down/.test(m3.text));
  ck('a missing report is a 404', (await go('?view=pending&report=nope')).status === 404);

  console.log('\nNote reader');
  var reader = require('../tools/read_pending_notes.js');
  var fakeRead = async function (q) {
    var p = new URLSearchParams(q);
    if (p.has('key')) return Buffer.from(store[p.get('key')]);
    return Buffer.from(JSON.stringify(await env.BUNDLES.list({ prefix: p.get('prefix') })));
  };
  var got = await reader.collect(fakeRead);
  ck('newest first, all new before any mark', got.notes.length === 4 && got.notes[0].text === 'on the report'
    && got.notes.every(function (x) { return x.isNew; }));
  store['pending/notes_read.json'] = JSON.stringify({ read: [got.notes[0].key] });
  got = await reader.collect(fakeRead);
  ck('a marked note is not new', !got.notes[0].isNew && got.notes[1].isNew);
  ck('terminal control codes are stripped', reader.format({ about: 'general', text: 'a\u001b[2Jb', time: 't' }).indexOf('\u001b') === -1);

  console.log('\nUploader');
  var up = require('../tools/push_pending.js');
  ck('uploader and Worker share the allow-lists', String(up.REPORT_ID) === String(mod.REPORT_ID)
    && String(up.IMG_NAME) === String(mod.IMG_NAME) && String(up.STATUSES) === String(mod.STATUSES));
  var tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rd-pending-'));
  var write = function (rel, v) { fs.mkdirSync(path.dirname(path.join(tmp, rel)), { recursive: true }); fs.writeFileSync(path.join(tmp, rel), v); };
  var idx = { waiting: INDEX.waiting, reports: [INDEX.reports[0]] };
  write('index.json', JSON.stringify(idx)); write('sound.md', NORMAL); write('img/pic.png', 'x');
  var v = up.validate(tmp);
  ck('a good folder passes, index.json last', v.errors.length === 0 && v.files.map(function (x) { return x.key; }).join()
    === 'pending/sound.md,pending/img/pic.png,pending/index.json', v.errors.join('; '));
  var errs = function () { return up.validate(tmp).errors.join('; '); };
  write('index.json', JSON.stringify({ waiting: [Object.assign({}, INDEX.waiting[0], { id: undefined })], reports: idx.reports }));
  ck('a waiting item with no id is refused', /waiting\[0\]: bad or missing id/.test(errs()));
  write('index.json', JSON.stringify(idx));
  fs.rmSync(path.join(tmp, 'img/pic.png'));
  ck('a referenced image that is not there is refused', /missing file: img\/pic\.png/.test(errs()));
  write('img/pic.png', Buffer.alloc(2 * 1024 * 1024));
  ck('a 2 MB file is refused', /2 MB or larger: img\/pic\.png/.test(errs()));
  write('img/pic.png', 'x'); fs.rmSync(path.join(tmp, 'sound.md'));
  ck('a report with no file is refused', /missing file: sound\.md/.test(errs()));
  write('sound.md', '![x](../../etc/passwd)');
  ck('an image path outside img/ is refused', /image must be img\//.test(errs()));
  ck('a folder inside a git tree is refused', /inside the git tree/.test(up.validate(path.join(ROOT, 'test')).errors.join()));
  fs.rmSync(tmp, { recursive: true, force: true });

  console.log('\n' + nPass + ' passed  ' + nFail + ' failed  (' + (nPass + nFail) + ' checks)');
  if (INJECT) console.log(nFail ? 'INJECTION CAUGHT' : 'INJECTION NOT CAUGHT');
  process.exit(nFail ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(1); });
