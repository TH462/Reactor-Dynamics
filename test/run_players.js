/*
 * run_players.js — the play counters, end to end (owner, 2026-12-31: "Let's add the day count. Can we also see
 * how long time wise people play?"): site/telemetry.js `play` and ui/app.js TEL in a made-up browser with its
 * own clock, the Worker's columns (worker/src/index.js), the daily totals and the section "Players who come
 * back" (worker/src/players.js, players_view.js) from made-up rows, and the switch on privacy.html.
 *
 *   node test/run_players.js [--inject=<name>] [--list-injections] [--html=<file>]
 */
'use strict';
process.env.TZ = 'America/New_York';   // the player's own days are tested against a zone that is not UTC
var fs = require('fs'), path = require('path'), vm = require('vm');
var ROOT = path.join(__dirname, '..'), ARG = process.argv.slice(2).join(' ');
var INJECT = (/--inject=([\w-]+)/.exec(ARG) || [])[1] || null, nPass = 0, nFail = 0;
function ck(name, ok, note) { ok ? nPass++ : nFail++; console.log((ok ? '  PASS  ' : '  FAIL  ') + name + (note != null && !ok ? '  -- ' + note : '')); }
function head(s) { console.log('\n' + s); }
var T = 'site/telemetry.js', A = 'ui/app.js', W = 'worker/src/index.js', P = 'worker/src/players.js', V = 'worker/src/players_view.js', H = 'privacy.html', RO = 'worker/src/rollup.js';
var INJECTIONS = {
  'day-every-visit': [T, 'if (!r.last || t > r.last)', 'if (true)'],
  'day-never': [T, 'r.days = Math.min(DAYS_CAP, r.days + 1); r.last = t;', 'r.days = 1; r.last = t;'],
  'day-utc': [T, "return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate());", 'return d.toISOString().slice(0, 10);'],
  'day-clock-back-stuck': [T, '> 86400000) r.last = t;', '> 86400000) { /* stuck */ }'],
  'midnight-missed': [T, '      countDay(r);\n      r.at = now;', '      r.at = now;'],
  'days-no-cap': [T, 'r.days = Math.min(DAYS_CAP, r.days + 1)', 'r.days = r.days + 1'],
  'minutes-no-cap': [T, 'r.ms = Math.min(MINUTES_CAP * 60000, r.ms + add)', 'r.ms = r.ms + add'],
  'idle-counts': [T, 'Math.min(m, input + IDLE_MS) - prev', 'm - prev'],
  'pause-counts': [T, 'if (m - input > IDLE_MS) { settle(seen); prev = m; }', ''],
  'hidden-counts': [T, "settle(was); prev = mono();", 'seen = true; settle(true); prev = mono();'],
  'tabs-double': [T, 'if (r.at && r.at <= now) add = Math.min(add, now - r.at);', ''],
  'clock-back-freezes': [T, 'if (r.at && r.at <= now) add =', 'if (r.at) add ='],
  'sleep-counts': [T, 'add = Math.min(add, GAP_MS);', ''],
  'reload-new-visit': [T, "visit = v && typeof v.ms === 'number' && v.start ? v\n          :", 'visit ='],
  'old-looks-new': [T, "first: returning ? 'earlier' : 'none'", "first: 'none'"],
  'first-overwritten': [T, "if (r.first === 'none') r.first = kind;", 'r.first = kind;'],
  'marks-every-visit': [T, 'r.rep = true; r.rd = r.days; r.rm = minutes(r);', ''],
  'gpc-ignored': [T, "granted() && !gpc() && raw()", 'granted() && raw()'],
  'off-ignored': [T, " && raw() !== 'off'; }", '; }'],
  'opt-out-keeps': [T, 'openRun = null; play.forget(); }', 'openRun = null; }'],
  'refused-counts-anyway': [T, 'if (!r) return {};\n        for (k', 'r = r || { ms: 0, days: 1 };\n        for (k'],
  'end-no-minutes': [A, "}, play('endProps')))) play('reported');", '}, {}))) {}'],
  'app-no-finish': [A, "if (reason === 'complete') play('finished');", ''],
  'app-free-before-scenario': [A, "if (!(m && m.start_script)) play('pressed'", "play('pressed'"],
  'app-settings-are-play': [T, 'if (NOT_PLAY.indexOf(action) === -1) begun', 'begun'],
  'lists-differ': [P, "'checklist_check',\n", "\n"],
  'list-forgets-service': [T, "'set_windows', ", ''],
  'mark-waits': [A, "try { api().flush(); } catch (e) {}", ''],
  'every-start-flushes': [A, "if (pendingStart.passed && pendingStart.passed !== 'none')", 'if (true)'],
  'app-no-scenario': [A, "steps: total });\n          play('first', 'scenario');", 'steps: total });'],
  'worker-days-dropped': [W, 'capped(p.days_played, 365),', '-1,'],
  'worker-zero-not-reported': [W, 'num(v) < 0 ? -1 :', 'num(v) < 0 ? 0 :'],
  'worker-list-as-text': [W, "/.test(text(p.passed)) ?", '/.test(p.passed) ?'],
  'worker-list-as-kind': [W, "/.test(text(p.first_kind)) ?", '/.test(p.first_kind) ?'],
  'worker-any-text': [W, "/^(none|new|[dt]\\d{1,3})(\\.[dt]\\d{1,3}){0,11}$/.test(text(p.passed)) ? p.passed : ''", "String(p.passed || '')"],
  'worker-any-kind': [W, "/^(none|walkthrough|scenario|free_play|earlier)$/.test(text(p.first_kind)) ? p.first_kind : ''", "String(p.first_kind || '')"],
  'worker-no-cap': [W, 'Math.min(cap, Math.floor(v))', 'Math.floor(v)'],
  'worker-end-as-total': [W, "name === 'session_end' ? p.active_minutes : p.minutes_played", 'p.minutes_played'],
  'page-test-site': [P, 'AND ${channelSql(site)} AND', "AND blob2 <> 'dev' AND"],
  'page-bots': [P, " AND double11 < 1 AND `", ' AND `'],
  'page-mark-per-row': [P, "marks.set(r.s + ' ' + m,", "marks.set(r.s + ' ' + m + marks.size,"],
  'page-any-error-is-empty': [P, 'if (absent(e)) return []; throw e;', 'return [];'],
  'page-absent-is-error': [P, 'if (absent(e)) return []; throw e;', 'throw e;'],
  'page-settings-are-play': [P, "blob5 NOT IN (", "blob5 NOT IN ('x') OR blob5 IN ("],
  'sampled-visit-is-one': [P, 't: r.t, w: weight(r),', 't: r.t, w: 1,'],
  'sampled-mark-is-one': [P, 'mark: m, w: weight(r) }', 'mark: m, w: 1 }'],
  'sampled-heaviest': [P, 'Math.min(seen.w, weight(r))', 'Math.max(seen.w, weight(r))'],
  'sampled-not-read': [P, 'double13 AS back, _sample_interval AS si', 'double13 AS back'],
  'sampled-mark-not-read': [P, 'blob18 AS passed, _sample_interval AS si', 'blob18 AS passed'],
  'sampled-not-said': [V, " + thin(rows, 'mark', 'new', all) + ", ' + '],
  'sampled-kinds-not-said': [V, " + thin(inRange, 'visit', '', nBack + nNew) + ", ' + '],
  'sampled-always-said': [P, 'if (w > 1) { add(', '{ add('],
  'sampled-visit-taints-players': [V, "thin(rows, 'mark', 'new', all)", "thin(rows, 'visit', '', all)"],
  'sampled-any-mark-taints-players': [V, "thin(rows, 'mark', 'new', all)", "thin(rows, 'mark', '', all)"],
  'sampled-size-wrong': [P, "add(day, 'sampled', key, who, w)", "add(day, 'sampled', key, who, 1)"],
  'sampled-reports-wrong': [P, "add(day, 'sampled_reports', key, who, 1)", "add(day, 'sampled_reports', key, who, w)"],
  'sampled-later-mark-unsaid': [V, 'also.length ?', 'false ?'],
  'sampled-always-a-little': [V, '4 * k > of', 'false'],
  'offline-page-error': [T, 'if (sent && sent.catch) sent.catch(function () {', 'if (false) (function () {'],
  'exactly-again': [V, 'counts players without having', 'counts players exactly, without having'],
  'rollup-sampled-silent': [RO, "if (si > 1) notes.push('players-sampled:' + si);", ''],
  'health-alarms-on-refill': ['worker/src/health.js', '|players-sampled:\\d+|players-refilled:\\d+', ''],
  'refill-never': [RO, 'if (first < 0) return', 'if (true) return'],
  'refill-stored-again': [RO, '.filter((r) => own.includes(r.day))', ''],
  'refill-no-end': [RO, 'days.slice(first, first + REFILL_DAYS)', 'days.slice(first)'],
  'refill-newest-first': [RO, '  days.reverse();\n', ''],
  'refill-cut-off-stored': [RO, "if (r.capped) return { rows: [], notes: ['players-refill-capped'] };", ''],
  'refill-empty-day-again': [RO, ".concat(own.map((day) => ({ day, what: 'read', key_str: '', who: '', n: 1 })))", ''],
  'page-internal-origin': [P, "blob10 <> 'internal' AND ", ''],
  'guess-ignores-country': [P, 'p.country === v.country && ', ''],
  'guess-days-fall': [P, 'c.days >= p.days && ', ''],
  'guess-minutes-fall': [P, "c.minutes >= p.minutes - 1 && ", ''],
  'guess-days-too-fast': [P, "c.days - p.days <= day(v.t) - day(p.t) + 1", 'true'],
  'guess-one-each': [P, 'if (p) Object.assign(p, next); else players.push(next);', 'players.push(next);'],
  'guess-this-visit-lost': [P, 'minutes: c.minutes + v.active', 'minutes: c.minutes'],
  'bands-not-between': [V, 'edge[i] - edge[i + 1]', 'edge[i]'],
  'funnel-of-visits': [V, "mark.get('d' + n) || 0 }", '2 * (mark.get("d" + n) || 0) }'],
  'old-days-lost': [V, 'old.concat(tally(read))', 'tally(read)'],
  'old-days-twice': [V, 'WHERE day < ?', 'WHERE day <> ?'],
  'range-ignored': [V, 'r.day >= fromDay && r.day <= toDay', 'true'],
  'no-guess-said': [V, 'One line per player is a guess.', 'One line per player.'],
  'small-not-said': [V, 'n < SMALL ?', 'false ?'],
  'empty-silent': [V, 'if (!since) {', 'if (false) {'],
  'rollup-not-stored': ['worker/src/rollup.js', "batch.push(...upsert(db, 'players_daily', PLAYERS_KEY, pl.rows));", ''],
  'rollup-per-visit': [P, "add(v.day, 'visit', '', who, v.w);", "add(v.day, 'visit', v.s, who, v.w);"],
  'rollup-kept-forever': ['worker/src/rollup.js', "batch.push(db.prepare('DELETE FROM players_daily WHERE day < ?').bind(horizon));", ''],
  'scenario-renamed': ['worker/src/names.js', "three_mile_island: 'Three Mile Island'", "three_mile_island: 'TMI'"],
  'switch-dead': [H, "p.setOff(p.state() !== 'off'); show();", 'show();'],
  'privacy-old-claim': [H, 'no code follows you from one visit to the next', 'two visits cannot be linked together'],
  'privacy-only-heavy-players': [H, 'But from your second visit on, these numbers', 'But if you play a lot, your numbers are unusual. These numbers'],
  'privacy-very-regular': [H, 'can still show which visits belong together', 'can still give a very regular player away'],
  'privacy-anonymous': [H, 'send usage data, so', 'send anonymous usage data, so'],
  'privacy-no-guess': [H, 'makes that guess', 'adds them up'],
  'privacy-never-know-who': [H, 'I do not know who you are unless you tell me, for example in a feedback message.', 'I do not know who you are.'],
  'privacy-no-report-match': [H, 'so I could match it to your visit', 'so it is quick'],
  'privacy-sent-stays-unsaid': [H, "is deleted. The other usage data is still sent.'", "is deleted.'"],
  'privacy-totals-unsaid': [H, ' The daily totals made from them stay for two years; those are only counts.', ''],
  'privacy-button-stops-all': [H, 'The other usage data above is still sent. To play', 'To play'],
  'privacy-opening-silent': [H, 'but I can often tell which visits come from the same browser', 'so nobody can be told apart'],
  'privacy-progress-not-sent': [H, 'Saved plants are not uploaded', 'They are not uploaded'],
  'site-anonymous-again': [T, 'numbers about use, never a code. They', 'anonymous. They'],
  'privacy-no-reason': [H, 'I use this data for one thing: to make the simulator better.', ''],
  'about-no-reason': ['about.html', 'I use them to make it better', 'I read them'],
  'about-no-address': ['about.html', 'or you have an idea for the simulator, press <strong>Feedback</strong> in the simulator or email me at', 'or you have an idea, tell me:'],
  'privacy-blocked-silent': [H, "if (t) t.textContent = 'The script that counts did not load", "if (0) t.textContent = 'The script that counts did not load"],
  'privacy-refused-silent': [H, "if (stop && p.state() === 'on')", 'if (0)'],
  'stop-needs-room': [T, "if (off) { forget(); store('localStorage').setItem(PLAY_KEY, 'off'); }", "if (off) { store('localStorage').setItem(PLAY_KEY, 'off'); forget(); }"],
  'privacy-minutes-undisclosed': [H, ' session_start.minutes_played', ''],
};
if (/--list-injections/.test(ARG)) { Object.keys(INJECTIONS).forEach(function (k) { console.log(k); }); process.exit(0); }
if (INJECT && !INJECTIONS[INJECT]) throw new Error('unknown injection ' + INJECT);
function src(rel) {
  var s = fs.readFileSync(path.join(ROOT, rel), 'utf8'), x = INJECT && INJECTIONS[INJECT];
  if (!x || x[0] !== rel) return s;
  if (s.indexOf(x[1]) < 0) throw new Error('injection "' + INJECT + '" did not match its anchor in ' + rel);
  return s.split(x[1]).join(x[2]);
}

/* ---------------------------------------------------------------- a browser with its own clock */
var MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;
function store() { var m = {}; return { getItem: function (k) { return k in m ? m[k] : null; }, setItem: function (k, v) { m[k] = String(v); }, removeItem: function (k) { delete m[k]; }, all: m }; }
var telJs = src(T), appJs = src(A);
var i0 = appJs.indexOf('  var TEL = (function () {'), telSrc = appJs.slice(i0, appJs.indexOf('\n  }());', i0) + 8);
function Browser(opts) {
  opts = opts || {};
  var B = { now: new Date(2027, 0, 4, 10, 0, 0).getTime(), mono: 0, local: opts.local || store(), tabs: [], opts: opts };
  B.tab = function (session) {
    var L = {}, timers = [], posted = [], RealDate = Date, t0 = B.mono;
    function D(a) { return arguments.length ? new RealDate(a) : new RealDate(B.now); }
    D.now = function () { return B.now; }; D.parse = RealDate.parse;
    var doc = { visibilityState: 'visible', addEventListener: function (n, f) { (L['d:' + n] = L['d:' + n] || []).push(f); } };
    var g = { RD: {}, Date: D, document: doc, location: { pathname: '/ui/shell.html' }, sessionStorage: session || store(), console: console,
      performance: { now: function () { return B.mono - t0; } }, navigator: { globalPrivacyControl: !!opts.gpc, sendBeacon: function () { return true; } },
      RD_TELEMETRY_ENDPOINT: 'endpoint' in opts ? opts.endpoint : 'https://x.invalid/', RD_CHANNEL: 'public',
      addEventListener: function (n, f) { (L[n] = L[n] || []).push(f); }, setInterval: function (f, ms) { timers.push({ f: f, ms: ms, at: B.mono + ms }); },
      setTimeout: function () { return 1; }, clearTimeout: function () {},
      fetch: function (u, o) { posted.push(JSON.parse(o.body).events.map(function (e) { return e.e; }).join()); return opts.offline ? Promise.reject(new TypeError('Failed to fetch')) : Promise.resolve({}); } };
    Object.defineProperty(g, 'localStorage', { get: function () { if (opts.blocked) throw new Error('blocked'); return B.local; } });
    g.window = g; g.globalThis = g; vm.createContext(g);
    vm.runInContext(telJs, g);
    vm.runInContext('var ui = { plant: "pwr" }, latest = null;\n' + telSrc, g);
    var tab = { g: g, timers: timers, play: g.RD.Telemetry.play, TEL: g.TEL, session: g.sessionStorage, sent: [], posted: posted,
      touch: function (n) { (L[n || 'pointermove'] || []).forEach(function (f) { f({}); }); },
      show: function (v) { doc.visibilityState = v ? 'visible' : 'hidden'; (L['d:visibilitychange'] || []).forEach(function (f) { f(); }); },
      open: function (ic) { g.TEL.sessionStart('load', { initial_state: ic || 'hot_full_power' }); return tab.last('session_start'); },
      close: function () { g.TEL.end(); tab.gone = true; return tab.last('session_end'); },
      last: function (n) { var q = tab.sent.filter(function (e) { return e.e === n; }); return q.length ? q[q.length - 1].p : null; } };
    var ev = g.RD.Telemetry.event;
    g.RD.Telemetry.event = function (n, p) { var ok = ev(n, p); if (ok) tab.sent.push({ e: n, p: JSON.parse(JSON.stringify(g.RD.Telemetry._clean(n, p))) }); return ok; };
    B.tabs.push(tab);
    return tab;
  };
  // Time passes in 1 s steps; `touch` = tabs being used, once every 20 s.
  B.run = function (ms, touch) {
    for (var t = 0; t < ms; t += 1000) {
      if (t % 20000 === 0) (touch || []).forEach(function (x) { x.touch(); });
      B.now += 1000; B.mono += 1000;
      B.tabs.forEach(function (x) { if (!x.gone) x.timers.forEach(function (m) { if (B.mono >= m.at) { m.at += m.ms; m.f(); } }); });
    }
  };
  B.rec = function () { try { return JSON.parse(B.local.getItem('rd_play')); } catch (e) { return null; } };
  B.min = function () { B.tabs.forEach(function (x) { if (!x.gone && x.play._settle) x.play._settle(); }); var r = B.rec(); return r ? r.ms / MIN : -1; };
  return B;
}
var near = function (a, b, tol) { return Math.abs(a - b) <= tol; };

function browserPart() {
  head('1. days and visits');
  var b = Browser(), t = b.tab(), p = t.open();
  ck('a first visit: day 1, 0 minutes, nothing begun, and the mark "new"', p.days_played === 1 && p.minutes_played === 0 && p.first_kind === 'none' && p.walkthroughs_done === 0 && p.passed === 'new', JSON.stringify(p));
  b.run(12 * MIN, [t]);
  var e = t.close();
  ck('12 minutes of play: session_end says 12 and passes the 10-minute mark', e.active_minutes === 12 && e.passed === 't10', JSON.stringify(e));
  b.now += 2 * HOUR; t = b.tab(); p = t.open();
  ck('back the same day: still day 1, the 12 minutes are in the total, no mark again', p.days_played === 1 && p.minutes_played === 12 && p.passed === 'none', JSON.stringify(p));
  var re = b.tab(t.session), p2 = (t.gone = true, re.open('cold_shutdown'));
  ck('another start in the same visit: same numbers, no mark', p2.days_played === 1 && p2.minutes_played === 12 && p2.passed === 'none', JSON.stringify(p2));
  b.run(6 * MIN, [re]); re.gone = true; re = b.tab(re.session); p2 = re.open('low_power'); b.run(6 * MIN, [re]); e = re.close();
  ck('a reload is the same visit: it still began at 12 minutes, and its end says 12 for both halves', p2.minutes_played === 12 && e.active_minutes === 12, JSON.stringify([p2, e]));
  b.now += DAY; t = b.tab(); p = t.open();
  ck('the next day: day 2, mark d2, once', p.days_played === 2 && p.passed === 'd2' && t.open('cold_shutdown').passed === 'none', JSON.stringify(p));
  t.gone = true; b.now += 30 * DAY; t = b.tab(); p = t.open();
  ck('a month later is day 3, not day 33', p.days_played === 3 && p.passed === 'd3', JSON.stringify(p));

  b = Browser(); t = b.tab(); t.open();
  ck('a start that says a mark is sent at once, not after the minute the queue waits', t.posted.join('|') === 'session_start', JSON.stringify(t.posted));
  t.gone = true; b.now += HOUR; t = b.tab(); t.open();
  ck('... and one that says none waits as before', t.posted.length === 0, JSON.stringify(t.posted));

  b = Browser(); b.now = new Date(2027, 0, 4, 22, 0, 0).getTime(); t = b.tab(); t.open(); t.gone = true;
  b.now = new Date(2027, 0, 5, 7, 0, 0).getTime(); var a1 = b.tab(), d1 = a1.open().days_played; a1.gone = true;
  b.now = new Date(2027, 0, 5, 21, 0, 0).getTime(); a1 = b.tab(); a1.open();
  ck('days are the player\'s own calendar days (10 pm, next 7 am, that 9 pm: 1, 2, 2)', d1 === 2 && a1.last('session_start').days_played === 2, d1 + ',' + a1.last('session_start').days_played);

  b = Browser(); b.now = new Date(2027, 0, 4, 23, 50, 0).getTime(); t = b.tab(); t.open(); b.run(20 * MIN, [t]); t.gone = true;
  b.now = new Date(2027, 0, 6, 10, 0, 0).getTime(); p = b.tab().open();
  ck('played past midnight: two days, the next visit is day 3 and says d2 and d3', p.days_played === 3 && /^d2\.d3/.test(p.passed), JSON.stringify(p));

  head('2. active minutes');
  b = Browser(); t = b.tab(); t.open(); b.run(3 * MIN, [t]);
  ck('nothing is lost when the end is not reported: 3 minutes are in the browser at once', near(b.min(), 3, 0.05), b.min());
  b.run(60 * MIN + 7000);
  ck('left alone: 5 minutes more after the last touch, then nothing', near(b.min(), 7.67, 0.05), b.min());
  t.touch(); b.run(1 * MIN, [t]);
  ck('back from the pause: only the minute since', near(b.min(), 8.67, 0.05), b.min());
  t.show(false); b.run(4 * MIN);
  ck('a hidden tab does not count', near(b.min(), 8.67, 0.05), b.min());
  t.show(true); b.run(1 * MIN, [t]);
  ck('in view again: counts again', near(b.min(), 9.67, 0.05), b.min());
  b.now += 8 * HOUR; b.mono += 8 * HOUR; t.touch(); b.run(20000, [t]);
  ck('a computer asleep for 8 hours adds no hours', b.min() < 11.5, b.min());
  b = Browser(); t = b.tab(); t.open(); b.run(5000); var before = b.min(); b.run(10 * MIN);
  ck('opened and never touched: 0 minutes', before === 0 && b.min() === 0, b.min());
  b = Browser(); var x = b.tab(), y = b.tab(); x.open(); b.run(7000); y.open(); b.run(10 * MIN, [x, y]);
  ck('two tabs in use for 10 minutes are 10 minutes, not 20', near(b.min(), 10, 0.1), b.min());
  b = Browser(); t = b.tab(); t.open(); b.run(5 * MIN, [t]); b.now -= 3 * DAY; b.run(5 * MIN, [t]);
  ck('clock set back 3 days in the middle: 10 minutes all the same', near(b.min(), 10, 0.1), b.min());
  t.gone = true; b.now += DAY; p = b.tab().open();
  ck('... and the day after is counted as a new day', p.days_played === 2, JSON.stringify(p));

  head('3. caps, damaged and refused storage');
  b = Browser(); t = b.tab(); t.open(); t.gone = true;
  var r = b.rec(); r.days = 365; r.ms = 60000 * MIN; r.rd = 365; r.rm = 60000; b.local.setItem('rd_play', JSON.stringify(r));
  b.now += DAY; t = b.tab(); p = t.open(); b.run(5 * MIN, [t]);
  ck('365 days and 60,000 minutes are the most', p.days_played === 365 && b.rec().days === 365 && p.minutes_played === 60000 && b.min() === 60000, JSON.stringify(b.rec()));
  b = Browser(); b.local.setItem('rd_play', '{"days":-4,"ms":"x"'); p = b.tab().open();
  ck('a damaged count starts again and breaks nothing', p.days_played === 1 && p.minutes_played === 0, JSON.stringify(p));
  b = Browser({ blocked: true }); t = b.tab(); p = t.open(); b.run(2 * MIN, [t]); e = t.close();
  ck('storage blocked: the visit is sent without any of the counters', p && !('days_played' in p) && !('passed' in p) && e && !('active_minutes' in e), JSON.stringify([p, e]));
  var dead = store(); dead.setItem = function () {}; b = Browser({ local: dead }); p = b.tab().open();
  ck('storage that forgets what is written: no counters', p && !('days_played' in p), JSON.stringify(p));

  head('4. who began with what');
  b = Browser(); b.local.setItem('rd_first_seen', '1'); b.local.setItem('rd_last_seen', String(b.now - 9 * DAY)); t = b.tab(); p = t.open();
  ck('a browser that was here before the count says "earlier", not a new player\'s "none"', p.first_kind === 'earlier' && p.returning === true && p.days_played === 1, JSON.stringify(p));
  function did(f) { var B = Browser(), q = B.tab(); q.open(); f(q); q.gone = true; B.now += HOUR; return B.tab().open(); }
  function wt(q, i, done) { q.TEL.walkthrough({ procedure_id: 'pwr_heatup', step_total: 3, step_index: i, complete: !!done, done_by: [] }); }
  p = did(function (q) { q.TEL.command({ action: 'start_checklist' }); wt(q, 0); q.TEL.command({ action: 'set_rods' }); wt(q, 3, true); });
  ck('a walkthrough first: walkthrough, 1 finished; its controls are not free play', p.first_kind === 'walkthrough' && p.walkthroughs_done === 1, JSON.stringify(p));
  p = did(function (q) { ['set_attention_stops', 'acknowledge_alarm', 'acknowledge_all_alarms', 'rewind', 'stop_scenario', 'stop_checklist', 'set_speed'].forEach(function (a) { q.TEL.command({ action: a }); }); wt(q, 0); });
  ck('a setting, an alarm button, rewind and stop are not free play', p.first_kind === 'walkthrough', JSON.stringify(p));
  p = did(function (q) { wt(q, 0); wt(q, 1); q.TEL.walkthrough(null); });
  ck('a walkthrough left half way is not a finished one', p.first_kind === 'walkthrough' && p.walkthroughs_done === 0, JSON.stringify(p));
  p = did(function (q) { vm.runInContext('latest = { metadata: { start_script: { id: "s1", armed_at: null } } }', q.g); q.TEL.command({ action: 'set_rods' }); });
  ck('controls moved while a scenario waits for its start button are not free play', p.first_kind === 'none', JSON.stringify(p));
  p = did(function (q) { q.TEL.command({ action: 'set_rods' }); wt(q, 0); });
  ck('a control first, then a walkthrough: free play stays', p.first_kind === 'free_play', JSON.stringify(p));
  p = did(function (q) { q.g.RD.FREE_PLAY_STARTS = { s1: { list: { parts: [{ rows: [['a']] }] } } };
    q.TEL.command({ action: 'begin_start_script' }); q.TEL.guided({ metadata: { sim_time: 1, start_script: { id: 's1', armed_at: 0, done: [] } } }); });
  ck('a scenario first: scenario', p.first_kind === 'scenario', JSON.stringify(p));

  head('5. saying no');
  b = Browser({ gpc: true }); b.local.setItem('rd_play', '{"days":3,"last":"2027-01-01","ms":60000}'); t = b.tab(); p = t.open(); b.run(MIN, [t]);
  ck('Global Privacy Control: nothing sent, and an earlier count is deleted', p && !('days_played' in p) && b.local.getItem('rd_play') === null, JSON.stringify([p, b.local.all]));
  b = Browser(); t = b.tab(); t.open(); b.run(MIN, [t]); t.play.setOff(true); b.run(MIN, [t]);
  t.gone = true; t = b.tab(); p = t.open();
  ck('stopped on the privacy page: the count is deleted, only the word "off" stays, later visits send none', b.local.getItem('rd_play') === 'off' && p && !('days_played' in p) && t.play.state() === 'off', JSON.stringify([p, b.local.all]));
  t.play.setOff(false); t.gone = true;
  ck('switched on again: starts at day 1', b.tab().open().days_played === 1);
  b = Browser(); t = b.tab(); t.open(); b.run(MIN, [t]);
  var put = b.local.setItem; b.local.setItem = function (k, v) { if (b.local.getItem('rd_play') !== null) throw new Error('QuotaExceededError'); put(k, v); }; t.play.setOff(true);
  ck('stopped with the storage full: the count goes first and makes room for the word "off"', b.local.getItem('rd_play') === 'off' && t.play.state() === 'off', b.local.getItem('rd_play'));
  b = Browser(); t = b.tab(); t.open(); t.g.RD.Telemetry.setConsent('denied');
  ck('usage data declined: the count is deleted', b.local.getItem('rd_play') === null, b.local.getItem('rd_play'));
  b = Browser({ endpoint: '' }); t = b.tab(); t.open(); b.run(MIN, [t]);
  ck('no address to send to (offline, a local copy): nothing is kept', b.local.getItem('rd_play') === null);
  b = Browser(); t = b.tab(); t.open(); var all = JSON.stringify(t.sent) + JSON.stringify(b.local.all.rd_play);
  ck('no code or date is sent, and none but the last day is kept', !/20\d\d-/.test(JSON.stringify(t.sent)) && Object.keys(b.rec()).sort().join() === 'at,days,done,first,last,ms,rd,rep,rm', all);
}

/* ---------------------------------------------------------------- the Worker, its rows, the page */
var MODS = {};
function esm(entry) {                // one copy of the modules for the whole run, with cfapi.js replaced
  return MODS[entry] || (MODS[entry] = require('./esm_dir.js')(entry, function (f) { return f === 'cfapi.js' ? CF : src('worker/src/' + f); }));
}
var CF = "export const DATASET = 'd'; export const ACCOUNT = 'a'; export const SITE_TAG = 't'; export const COLUMNS_SINCE = '0'; export const COLUMNS_SINCE_TS = '0';\n"
  + 'export const sql = () => { throw new Error("no sql"); }; export const gql = sql;\n';
var ROWS = [], NOCOL = false, BREAK = false;
function b(r, n) { return r.blobs[n - 1] || ''; }
function d(r, n) { return n - 1 < r.doubles.length ? r.doubles[n - 1] : 0; }
function run(q) {                     // the four reads, honouring the filters each carries
  var win = /timestamp >= toDateTime\('([^']+)'\) AND timestamp < toDateTime\('([^']+)'\)/.exec(q), names = /blob1 IN \(([^)]*)\)/.exec(q)[1];
  if (/double18/.test(q)) { if (NOCOL) return Promise.reject(new Error('unable to find type of column: double18')); if (BREAK) return Promise.reject(new Error('HTTP 500')); }
  var not = /blob5 NOT IN \(([^)]*)\)( OR)?/.exec(q), left = not && !not[2] && new RegExp('^(' + not[1].replace(/[' ]/g, '').split(',').join('|') + ')$'), si = / _sample_interval AS si/.test(q);
  var rows = ROWS.filter(function (r) {
    return names.indexOf("'" + b(r, 1) + "'") >= 0 && r.t >= win[1] && r.t < win[2] && (q.indexOf("blob2 = 'public'") < 0 || b(r, 2) === 'public')
      && (q.indexOf('double11 < 1') < 0 || d(r, 11) < 1) && (q.indexOf("blob18 <> ''") < 0 || b(r, 18)) && (q.indexOf("blob10 <> 'internal'") < 0 || b(r, 10) !== 'internal')
      && (q.indexOf('double13 >= 0') < 0 || d(r, 13) >= 0) && (b(r, 1) !== 'command' || !left || left.test(b(r, 5)) === false);
  }).sort(function (x, y) { return x.t < y.t ? -1 : 1; });
  return Promise.resolve(rows.map(function (r) {
    return /double18/.test(q) ? { s: b(r, 4), t: r.t, e: b(r, 1), days: d(r, 18), minutes: d(r, 19), kind: b(r, 16), done: b(r, 17), passed: b(r, 18), si: si ? r.si : undefined }
      : /double13/.test(q) ? { s: b(r, 4), t: r.t, country: b(r, 11), device: b(r, 13), browser: b(r, 14), back: d(r, 13), si: si ? r.si : undefined }
        : /blob8/.test(q) ? { s: b(r, 4), e: b(r, 1), id: b(r, 8), t: r.t } : { s: b(r, 4), host: b(r, 9), kind: b(r, 10) };
  }));
}
var CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36';
var PHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
async function post(mod, t, s, events, o) {
  o = o || {};
  var env = { EVENTS: { writeDataPoint: function (r) { r.t = t; r.si = o.si || 1; ROWS.push(r); } } };
  var res = await mod.default.fetch(new Request('https://t.example/', { method: 'POST', headers: { Origin: 'https://reactordynamics.com', 'User-Agent': o.ua || CHROME, 'CF-IPCountry': o.c || 'US' },
    body: JSON.stringify({ channel: o.ch || 'public', release: '1.12.5', session: s, ref: o.ref == null ? 'reactordynamics.com' : o.ref, events: events }) }), env);
  return res.status;
}
var n = 0;
/* One made-up visit through the real Worker. */
async function visit(mod, t, o) {
  var s = 'v' + (++n), start = { plant: 'pwr', initial_state: 'hot_full_power', returning: !!o.back, days_since_last: 0 };
  if (o.days) Object.assign(start, { days_played: o.days, minutes_played: o.min || 0, walkthroughs_done: o.done || 0, first_kind: o.kind || 'none', passed: o.passed || 'none' });
  if (o.ref != null) await post(mod, t, s, [{ e: 'page_view', p: { page: 'home' } }], o);
  await post(mod, t, s, [{ e: 'session_start', p: start }].concat(o.use || []), { c: o.c, ua: o.ua, ch: o.ch, si: o.si });
  if (o.end != null) await post(mod, t, s, [{ e: 'session_end', p: { seconds: 60, sim_seconds: 1, last_panel: 'none', active_minutes: o.end, passed: o.endPassed || 'none' } }], { c: o.c, ua: o.ua, ch: o.ch });
  return s;
}
var td = function (h, a, c) { return new RegExp('<td>' + a + '</td><td class="num">' + c + '</td>').test(h); };

async function offlinePart() {
  var errors = 0, on = function () { errors++; }; process.on('unhandledRejection', on);
  var t = Browser({ offline: true }).tab(); t.open(); await new Promise(function (r) { setTimeout(r, 30); });
  process.removeListener('unhandledRejection', on);
  ck('a browser that is offline or blocks the report: sent once, no page error', t.posted.length === 1 && errors === 0, t.posted.length + ' sent, ' + errors + ' errors');
}

async function workerPart() {
  head('6. the Worker\'s columns');
  var mod = await esm('index.js');
  await post(mod, '2027-01-04 15:00:00', 'a', [
    { e: 'session_start', p: { plant: 'pwr', days_played: 7, minutes_played: 95, walkthroughs_done: 2, first_kind: 'walkthrough', passed: 'd5.t60' } },
    { e: 'session_end', p: { seconds: 900, minutes_played: 3, active_minutes: 14, passed: 'none' } },
    { e: 'session_start', p: { plant: 'pwr' } },
    { e: 'session_start', p: { days_played: 9999, minutes_played: 1e9, walkthroughs_done: 1e9, first_kind: 'Tim', passed: 'my name is Tim' } },
    { e: 'panel_open', p: { panel: 'x' } },
    { e: 'session_start', p: { first_kind: ['walkthrough'], passed: ['new'] } }]);
  var R = ROWS;
  ck('session_start: 7 days, 95 minutes, walkthrough, 2 finished, d5.t60, in new columns', d(R[0], 18) === 7 && d(R[0], 19) === 95 && b(R[0], 16) === 'walkthrough' && b(R[0], 17) === '2' && b(R[0], 18) === 'd5.t60', JSON.stringify(R[0]));
  ck('session_end: the visit\'s own 14 minutes', d(R[1], 19) === 14 && d(R[1], 18) === -1, JSON.stringify(R[1].doubles));
  ck('an older simulator that sends none of them is accepted and reads "not reported" (-1, empty)', d(R[2], 18) === -1 && d(R[2], 19) === -1 && b(R[2], 16) + b(R[2], 17) + b(R[2], 18) === '', JSON.stringify(R[2]));
  ck('the open address cannot store free text or a wild number', d(R[3], 18) === 365 && d(R[3], 19) === 60000 && b(R[3], 17) === '999' && b(R[3], 16) === '' && b(R[3], 18) === '', JSON.stringify(R[3]));
  ck('a list instead of a text is not stored', b(R[5], 16) === '' && b(R[5], 18) === '', JSON.stringify(R[5].blobs));
  ck('every row has the same shape, 19 numbers and 18 texts, within the store\'s 20', R.every(function (r) { return r.doubles.length === 19 && r.blobs.length === 18; }), R.map(function (r) { return r.doubles.length + '/' + r.blobs.length; }).join());
  ck('the older columns did not move', d(R[0], 17) === -1 && b(R[0], 15) === 'windows' && b(R[0], 13) === 'desktop');

  head('7. the marks are the same list on both sides');
  var PM = await esm('players.js'), VM = await esm('players_view.js'), play = Browser().tab().play;
  ck('days 2, 3, 5, 10, 20, 30 and minutes 10, 30, 60, 180, 600', play.DAY_MARKS.join() === PM.DAY_MARKS.join() && play.MINUTE_MARKS.join() === PM.MINUTE_MARKS.join() && PM.DAY_MARKS.join() === '2,3,5,10,20,30' && PM.MINUTE_MARKS.join() === '10,30,60,180,600');

  var svc = fs.readFileSync(path.join(ROOT, 'layers/simulation_service.js'), 'utf8'), h0 = svc.indexOf('prototype.handleCommand = function'), own = [];
  svc.slice(h0, svc.indexOf('      default:', h0)).replace(/^      case '(\w+)':/gm, function (_, k) { own.push(k); });
  ck('the presses that are not free play are one list on both sides', play.NOT_PLAY.length >= 25 && play.NOT_PLAY.join() === PM.NOT_PLAY.join(), play.NOT_PLAY.join() + ' / ' + PM.NOT_PLAY.join());
  ck('... with every command the simulator answers itself, without the plant', own.length >= 20 && own.every(function (k) { return play.NOT_PLAY.indexOf(k) >= 0; }), own.filter(function (k) { return play.NOT_PLAY.indexOf(k) < 0; }).join());

  var NM = await esm('names.js'), us = src('worker/src/usage.js'), gs = {};
  us.slice(us.indexOf('GUIDED_STARTS = {'), us.indexOf('FAILURE_NAMES = {')).replace(/^  (\w+): \{ title: "([^"]+)"/gm, function (_, k, v) { gs[k] = v; });
  ck('a scenario has the same name here as on the usage page', Object.keys(gs).length >= 5 && Object.keys(gs).sort().map(function (k) { return k + gs[k]; }).join() === Object.keys(NM.SCENARIOS).sort().map(function (k) { return k + NM.SCENARIOS[k]; }).join(), JSON.stringify(gs));

  head('8. the page');
  ROWS = [];
  var none = await VM.playersSection(run, null, '2027-01-01', '2027-01-30', '2027-01-30');
  ck('nothing counted yet: says so and since which version, no table of zeros', /No visits in these dates/.test(none) && /Nobody has been counted yet/.test(none) && /version 1\.12\.5/.test(none) && !/Reached/.test(none), none.slice(0, 200));
  await visit(mod, '2026-12-20 15:00:00', { back: true, c: 'NO' });
  NOCOL = true; none = await VM.playersSection(run, null, '2026-12-15', '2027-01-30', '2027-01-30').catch(function (e) { return String(e); }); NOCOL = false;
  ck('before the first counted visit (the store does not know the columns): the kinds are shown, the players say "nobody yet"', /Nobody has been counted yet/.test(none) && /Norway/.test(none), none.slice(0, 200));
  BREAK = true; var threw = false; try { await VM.playersSection(run, null, '2026-12-15', '2027-01-30', '2027-01-30'); } catch (e) { threw = true; } BREAK = false;
  ck('a real failure is not shown as "nobody"', threw);

  ROWS = [];
  var W1 = [{ e: 'walkthrough_start', p: { id: 'pwr_heatup', steps: 3 } }], G1 = [{ e: 'guided_start', p: { id: 'davis_besse', steps: 3 } }], C1 = [{ e: 'command', p: { action: 'set_rods' } }];
  // One regular from Canada: 4 visits on 4 days, 20 -> 75 -> 200 minutes, the last visit 30 more.
  await visit(mod, '2027-01-05 15:00:00', { c: 'CA', days: 1, passed: 'new', end: 20, endPassed: 't10', use: W1, ref: 'www.google.com' });
  await visit(mod, '2027-01-06 15:00:00', { c: 'CA', back: 1, days: 2, min: 20, kind: 'walkthrough', passed: 'd2', use: W1 });
  await visit(mod, '2027-01-07 15:00:00', { c: 'CA', back: 1, days: 3, min: 75, kind: 'walkthrough', done: 1, passed: 'd3.t30.t60', use: G1 });
  await visit(mod, '2027-01-20 15:00:00', { c: 'CA', back: 1, days: 4, min: 200, kind: 'walkthrough', done: 1, passed: 't180', end: 30, use: W1.concat(G1) });
  // Another Canadian, same device and beginning, who cannot be the same one: fewer days and minutes.
  await visit(mod, '2027-01-21 15:00:00', { c: 'CA', back: 1, days: 2, min: 45, kind: 'walkthrough', done: 1, passed: 'd2.t30' });
  // Five days a day later: too many days for the regular above. Here before the count began.
  await visit(mod, '2027-01-21 16:00:00', { c: 'CA', back: 1, days: 12, min: 210, kind: 'walkthrough', done: 1, passed: 'd5.d10' });
  await visit(mod, '2027-01-21 17:00:00', { c: 'DE', back: 1, days: 1, min: 0, kind: 'earlier', passed: 'new', end: 5 });
  for (var k = 0; k < 6; k++) await visit(mod, '2027-01-2' + k + ' 15:30:00', { c: 'US', ua: PHONE, days: 1, passed: 'new', end: 2, use: C1, ref: '' });
  // Must not count: the test site, a bot, and the same mark twice in one visit.
  await visit(mod, '2027-01-22 15:00:00', { c: 'FR', ch: 'preview', days: 30, min: 999, kind: 'free_play', passed: 'new.d2.d3.d5.d10.d20.d30' });
  await visit(mod, '2027-01-22 15:00:00', { c: 'CN', ua: 'curl/8', days: 30, min: 999, kind: 'free_play', passed: 'new.d2.d3.d5.d10.d20.d30' });
  await post(mod, '2027-01-24 15:31:00', 'v' + (n - 3), [{ e: 'session_start', p: { plant: 'pwr', days_played: 1, minutes_played: 0, first_kind: 'none', passed: 'new', returning: false, days_since_last: 0 } }], { c: 'US', ua: PHONE });
  var D1 = [['2026-10-01', 'mark', 'new', '', 12], ['2026-10-01', 'mark', 'd2', '', 5], ['2026-10-01', 'mark', 't10', '', 6], ['2026-10-01', 'visit', '', 'new', 12], ['2027-01-05', 'mark', 'new', '', 500]];
  var bound = null, db = { prepare: function (q) { return { bind: function (x) { bound = x; return { all: function () { return Promise.resolve({ results: D1.filter(function (r) { return /day < \?/.test(q) ? r[0] < x : r[0] !== x; })
    .map(function (r) { return { day: r[0], what: r[1], key_str: r[2], who: r[3], n: r[4] }; }) }); } }; } }; } };
  var h = await VM.playersSection(run, db, '2027-01-01', '2027-01-30', '2027-01-30').catch(function (e) { return String(e); });
  // new: 12 stored + Canada 1 + Germany 1 + six phones = 20. d2: 5 + 2 = 7. t10: 6 + 1 = 7. t30: 2, t60: 1, t180: 1.
  ck('20 players: 12 from the daily totals and 8 from the rows; the totals only for days the rows no longer reach', /<b>20 players<\/b> counted since Oct 1/.test(h) && bound === '2026-11-02', bound + ' ' + h.slice(0, 160));
  ck('days reached: 7 on day 2, 1 on day 3, 1 each on 5 and 10, none on 20 and 30', td(h, 'Day 2', 7) && td(h, 'Day 3', 1) && td(h, 'Day 5', 1) && td(h, 'Day 10', 1) && td(h, 'Day 20', 0) && td(h, 'Day 30', 0), h.slice(300, 1500));
  ck('a share is of all players counted (7 of 20 is 35%)', /Day 2<\/td><td class="num">7<\/td><td><div class="bar"><i style="width:35\.0%"><\/i><b>35%/.test(h));
  ck('time in all: 13, 5, 1, 0, 1, 0 players by band', td(h, 'Under 10 minutes', 13) && td(h, '10 to 30 minutes', 5) && td(h, '30 to 60 minutes', 1) && td(h, '1 to 3 hours', 0) && td(h, '3 to 10 hours', 1) && td(h, 'Over 10 hours', 0),
    (h.match(/<td>[^<]*(minutes|hours)<\/td><td class="num">\d+/g) || []).join(' | '));
  var g = PM.guessPlayers((await PM.readVisits(run, "timestamp >= toDateTime('2027-01-01 00:00:00') AND timestamp < toDateTime('2027-02-01 00:00:00')")).visits.values());
  var ca = g.filter(function (p) { return p.country === 'CA'; });
  ck('the regular\'s four visits are one line: 230 minutes, 4 days', ca.some(function (p) { return p.minutes === 230 && p.days === 4 && p.visits === 4; }), JSON.stringify(ca));
  ck('a visit with fewer days and minutes, and one with too many days, are other players', ca.length === 3, JSON.stringify(ca));
  await visit(mod, '2027-01-23 15:00:00', { c: 'CA', back: 1, days: 5, min: 60, kind: 'walkthrough', done: 1 });
  await visit(mod, '2027-01-24 15:00:00', { c: 'CA', back: 1, days: 3, min: 900, kind: 'walkthrough', done: 1 });
  await visit(mod, '2027-01-25 15:00:00', { c: 'NO', back: 1, days: 5, min: 230, kind: 'walkthrough', done: 1 });
  g = PM.guessPlayers((await PM.readVisits(run, "timestamp >= toDateTime('2027-01-19 00:00:00') AND timestamp < toDateTime('2027-02-01 00:00:00')")).visits.values()).filter(function (p) { return p.country === 'CA'; });
  ck('neither days nor minutes may fall within a line', g.map(function (p) { return p.days + '/' + p.minutes + '/' + p.visits; }).join() === '3/900/1,4/230/1,12/210/1,5/60/2', JSON.stringify(g));
  ROWS = ROWS.slice(0, -3);
  ck('the largest first, with its time in hours, days, country, device and beginning', /<td>3 h 50 min<\/td><td class="num">4<\/td><td>Canada<\/td><td>Computer, Chrome<\/td><td>A walkthrough<\/td><td class="num">1<\/td><td>Jan 20/.test(h)
    && h.indexOf('3 h 50 min') < h.indexOf('3 h 30 min'), h.slice(h.indexOf('The most time'), h.indexOf('The most time') + 700));
  ck('the page says a line is a guess', /One line per player is a guess/.test(h));
  ck('6 returning visits against 7 first ones; small numbers said to be small', /6 returning visits against 7 first visits/.test(h) && /Only 6 returning visits so far/.test(h), (h.match(/\d+ returning visits against \d+/) || [])[0]);
  var row = function (name, r, f) { return h.indexOf('<td>' + name + '</td><td class="num">' + r + '</td><td class="num">' + f + '</td>') >= 0; };
  ck('country and device, returning against first', row('Canada', '5 (83.3%)', '1 (14.3%)') && row('United States', '0 (0%)', '6 (85.7%)') && row('Computer', '6 (100%)', '1 (14.3%)') && row('Phone', '0 (0%)', '6 (85.7%)'), h.slice(h.indexOf('What kind'), h.indexOf('What kind') + 900));
  ck('where from is the page before the site, never the site itself', row('google.com', '0 (0%)', '1 (14.3%)') && !/reactordynamics\.com/.test(h), h.slice(0, 200));
  ck('began with, and what a returning visit uses', row('A walkthrough', '5 (83.3%)', '1 (14.3%)') && row('Free play', '0 (0%)', '6 (85.7%)') && row('Scenario: Davis-Besse, 1977', '2 (33.3%)', '0 (0%)') && row('Walkthrough: Heat up the plant', '2 (33.3%)', '1 (14.3%)'), h.slice(h.indexOf('Began with'), h.indexOf('Began with') + 700));
  ck('the test site and bots are left out', !/France|China/.test(h));
  var h2 = await VM.playersSection(run, db, '2027-01-20', '2027-01-20', '2027-01-30');
  ck('the kinds follow the picked dates, the players do not', /1 returning visit against 1 first visit,/.test(h2) && /<b>20 players<\/b>/.test(h2), (h2.match(/\d+ returning visits against \d+/) || [])[0]);

  head('8a. a store that keeps only some of the rows');
  ck('every row kept: no word of reports that stand for several, and none of "exact"', !/stands? for|different\./.test(h.replace(/<details[^>]*><summary>How players[\s\S]*$/, '')) && !/exact/i.test(h), (h.match(/.{40}(stands? for|different\.)/) || [])[0]);
  var keep = ROWS; ROWS = [];
  await visit(mod, '2027-01-10 15:00:00', { c: 'CA', days: 1, passed: 'new', use: [{ e: 'command', p: { action: 'acknowledge_alarm' } }] });
  var two = await visit(mod, '2027-01-11 15:00:00', { c: 'DE', days: 1, passed: 'new', si: 2 });
  await post(mod, '2027-01-11 15:05:00', two, [{ e: 'session_start', p: { plant: 'pwr', days_played: 1, minutes_played: 0, first_kind: 'none', passed: 'none', returning: false, days_since_last: 0 } }], { c: 'DE', si: 5 });
  var hs = await VM.playersSection(run, null, '2027-01-01', '2027-01-30', '2027-01-30'), hc = await VM.playersSection(run, null, '2027-01-10', '2027-01-10', '2027-01-30');
  ck('a kept report that stands for 2 counts as 2 players', /<b>3 players<\/b> counted since Jan 10, whatever dates are picked above\. 2 of them come from one report that stands for 2, so the true number can be quite different\./.test(hs), hs.slice(0, 200));
  ck('... and as 2 visits, by its lightest row', /0 returning visits against 3 first visits, Jan 1 to Jan 30\. 2 of them come from one report that stands for 2,/.test(hs) && /<td>Germany<\/td><td class="num">0 \([^)]*\)<\/td><td class="num">2 /.test(hs), (hs.match(/\d+ returning visits against [^,]+/) || [])[0]);
  ck('dates without such a report do not speak of one', /against 1 first visit, Jan 10 to Jan 10\. These are/.test(hc), (hc.match(/\d+ returning visits against [^,]+/) || [])[0]);
  ck('a first visit that only answered an alarm began nothing', /<td>Nothing yet<\/td><td class="num">0 \([^)]*\)<\/td><td class="num">3 /.test(hs), hs.slice(hs.indexOf('Began with'), hs.indexOf('Began with') + 400));
  var sampledRows = ROWS, all = function () { return VM.playersSection(run, null, '2027-01-01', '2027-01-30', '2027-01-30'); }, cutAt = function (x) { return x.split('What kind of people'); };
  ROWS = []; await visit(mod, '2027-01-04 15:00:00', { c: 'NO', si: 10 });
  for (var f = 0; f < 5; f++) await visit(mod, '2027-01-1' + f + ' 15:00:00', { c: 'US', days: 1, passed: 'new' });
  var ha = cutAt(await all());
  ck('(a) an old visit that stands for 10 and five new players: "5 players", with no doubt cast on it', /<b>5 players<\/b> counted since Jan 10, whatever dates are picked above\. A player is one browser\.<\/p><p class="sub">Only 5/.test(ha[0]) && !/stands? for/.test(ha[0]), ha[0].slice(0, 300));
  ck('... and the visits say it: 15, of which 10 are that one report', /against 15 first visits, Jan 1 to Jan 30\. 10 of them come from one report that stands for 10, so the true number can be quite different\./.test(ha[1]), ha[1].slice(0, 300));
  await sixty(mod); var hb = cutAt(await all());
  ck('(b) 60 reports, one of them for 10: 69 players, and how many of them come from it', /<b>69 players<\/b> counted since Jan 1, whatever dates are picked above\. 10 of them come from one report that stands for 10, so the true number can be a little different\. A player/.test(hb[0]), hb[0].slice(0, 300));
  await visit(mod, '2027-01-20 15:00:00', { c: 'US', days: 1, passed: 'new', si: 4 }); await visit(mod, '2027-01-21 15:00:00', { c: 'US', back: 1, days: 5, min: 70, kind: 'free_play', passed: 'd5.t60', si: 3 });
  hb = cutAt(await all());
  ck('two such reports are counted as two; a later mark is said by its own line', /<b>73 players<\/b>[^<]*\. 14 of them come from 2 reports that stand for several each, so the true number can be a little different\./.test(hb[0]) && /Counted below from reports that stand for several: day 5 \(3 of 3\), 1 hour \(3 of 3\)\./.test(hb[0]), hb[0].slice(0, 600));
  ROWS = keep;

  head('8b. the nightly totals');
  var RU = await esm('rollup.js'), puts = [], READ = null, prep = function (q) { var o = { q: q, a: [], all: function () { return Promise.resolve({ results: READ || EVERY }); }, bind: function () { return { q: q, a: [].slice.call(arguments) }; }, run: function () { return Promise.resolve({}); } }; return o; };
  var EVERY = [], asked = 0, cut = false;
  for (var dd = Date.parse('2026-09-01T12:00:00Z'); dd < Date.parse('2027-03-01T12:00:00Z'); dd += DAY) EVERY.push({ day: new Date(dd).toISOString().slice(0, 10) });
  function night(at) {
    asked = 0;
    return RU.runRollup({ CF_ANALYTICS_TOKEN: 't', STATS: { prepare: prep, batch: function (l) { puts = l; return Promise.resolve(); } } }, Date.parse(at),
      { gql: function () { return Promise.resolve({}); }, sql: function (t, q) {
        if (!/double18|double13|blob8|blob10 <> 'internal'/.test(q) || /sum\(_sample_interval\)/.test(q)) return Promise.resolve([]);
        asked++; return run(q).then(function (r) { if (cut && asked > 4) while (r.length <= PM.CAP) r.push(r[0] || { s: 'x', t: '2027-01-05 15:00:00' }); return r; }); } });
  }
  function stored() { return puts.filter(function (x) { return /INTO players_daily/.test(x.q); }).map(function (x) { return x.a.join('|'); }); }
  var done = await night('2027-01-22T06:00:00Z');
  var pl = puts.filter(function (x) { return /INTO players_daily/.test(x.q); }).map(function (x) { return x.a.join('|'); });
  ck('the night after Jan 21: that day\'s marks and kinds are stored', done.day === '2027-01-21' && pl.indexOf('2027-01-21|mark|d2||1') >= 0 && pl.indexOf('2027-01-21|mark|new||2') >= 0 && pl.indexOf('2027-01-21|country|CA|back|2') >= 0 && pl.indexOf('2027-01-21|country|US|new|1') >= 0, JSON.stringify([done, pl]));
  ck('... as counts only: day, what, value, new or returning, number', puts.filter(function (x) { return /INTO players_daily/.test(x.q); }).every(function (x) { return /\(day, what, key_str, who, n\)/.test(x.q); }) && !/v\d+/.test(pl.join()), pl.join(' '));
  ck('... and what is older than two years is deleted', puts.some(function (x) { return /DELETE FROM players_daily WHERE day < \?/.test(x.q) && x.a[0] === '2025-01-21'; }));

  ck('... and that the day was read, with nothing to make up for', pl.indexOf('2027-01-21|read|||1') >= 0 && asked === 4 && done.notes.join() === 'own:0', JSON.stringify([asked, done.notes]));

  READ = EVERY.filter(function (r) { return r.day !== '2027-01-05' && r.day !== '2027-01-09'; });
  done = await night('2027-01-22T06:00:00Z'); pl = stored();
  ck('a night that failed is made up for later: Jan 5 and Jan 9, and no other day again', pl.indexOf('2027-01-05|mark|new||1') >= 0 && pl.indexOf('2027-01-05|read|||1') >= 0 && !/2027-01-0[678]/.test(pl.join()) && /players-refilled:2/.test(done.notes.join()), JSON.stringify([done.notes, pl]));
  ck('... a day when nobody came is marked as read, so it is not asked for every night', pl.filter(function (x) { return /^2027-01-09/.test(x); }).join() === '2027-01-09|read|||1', pl.join(' '));
  READ = [{ day: '2020-01-01' }];
  done = await night('2027-01-22T06:00:00Z'); pl = stored().filter(function (x) { return /\|read\|/.test(x); }).map(function (x) { return x.slice(0, 10); }).sort();
  ck('nothing stored yet: the 7 oldest days the page still reads as rows, in one read', pl.length === 8 && pl[0] === '2026-10-25' && pl[6] === '2026-10-31' && pl[7] === '2027-01-21' && asked === 8, JSON.stringify([asked, pl]));
  READ = EVERY.filter(function (r) { return r.day !== '2027-01-05'; }); cut = true;
  done = await night('2027-01-22T06:00:00Z'); cut = false;
  ck('a read that was cut off stores nothing and says so', !/2027-01-05/.test(stored().join()) && /players-refill-capped/.test(done.notes.join()), JSON.stringify(done.notes));
  READ = null; ROWS = sampledRows;
  done = await night('2027-01-12T06:00:00Z'); pl = stored();
  ck('a day the store thinned out: weighed counts, a flag for the page and a note', pl.indexOf('2027-01-11|mark|new||2') >= 0 && pl.indexOf('2027-01-11|sampled|mark|new|2') >= 0 && pl.indexOf('2027-01-11|sampled_reports|mark|new|1') >= 0 && pl.indexOf('2027-01-11|sampled|visit|new|2') >= 0 && !/2027-01-10\|sampled/.test(pl.join()) && /players-sampled:2/.test(done.notes.join()), JSON.stringify([done.notes, pl]));
  var old = { prepare: function () { return { bind: function () { return { all: function () { return Promise.resolve({ results: [{ day: '2026-10-01', what: 'mark', key_str: 'new', who: '', n: 4 }, { day: '2026-10-01', what: 'sampled', key_str: 'mark', who: 'new', n: 2 }, { day: '2026-10-01', what: 'sampled_reports', key_str: 'mark', who: 'new', n: 1 }, { day: '2026-10-01', what: 'read', key_str: '', who: '', n: 1 }] }); } }; } }; } };
  ROWS = [];
  ck('... and the page still says so when it has only the stored day', /<b>4 players<\/b>[^<]* 2 of them come from one report that stands for 2,/.test(await VM.playersSection(run, old, '2027-01-01', '2027-01-30', '2027-01-30')));
  var quiet = /const QUIET_NOTE = (\/.*\/);/.exec(src('worker/src/health.js')), q = quiet ? vm.runInNewContext(quiet[1]) : /x/;
  ck('the health page stays quiet for both notes and warns for the others', q.test('players-sampled:5') && q.test('players-refilled:2') && !q.test('players-refill-capped') && !q.test('players-capped') && !q.test('players refill failed: x'));

  var out = /--html=(\S+)/.exec(ARG);
  if (out) await picture(mod, out[1]);
}

/* 60 first visits, one of them kept for ten. */
async function sixty(mod) {
  ROWS = [];
  for (var i = 0; i < 60; i++) await visit(mod, '2027-01-' + ('0' + (1 + i % 28)).slice(-2) + ' 15:00:00', { c: 'US', days: 1, passed: 'new', si: i === 30 ? 10 : 1 });
}

/* Two pages of made-up data, to look at: 140 players, and the 60 reports above. */
async function picture(mod, file) {
  ROWS = []; var seed = 7; function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
  function pick(a) { return a[Math.floor(rnd() * a.length)]; }
  var kinds = ['walkthrough', 'walkthrough', 'free_play', 'scenario'], wts = ['pwr_heatup', 'pwr_startup', 'pwr_raise_power', 'pwr_lower_power'], gs = ['davis_besse'];
  for (var i = 0; i < 140; i++) {
    var c = pick(['US', 'US', 'US', 'CA', 'GB', 'DE', 'NO', 'BR', 'IN', 'JP']), ua = rnd() < 0.35 ? PHONE : CHROME, kind = pick(kinds), min = 0, rd = 0, rm = 0, done = 0, stay = ua === PHONE ? 0.25 : kind === 'walkthrough' ? 0.8 : 0.55;
    for (var day = 1, date = 1 + Math.floor(rnd() * 12); date < 30 && day < 26; day++, date += 1 + Math.floor(rnd() * 2)) {
      var pass = day === 1 ? ['new'] : []; [2, 3, 5, 10, 20, 30].forEach(function (x) { if (day >= x && rd < x) pass.push('d' + x); }); [10, 30, 60, 180, 600].forEach(function (x) { if (min >= x && rm < x) pass.push('t' + x); });
      rd = day; rm = min; var add = Math.round(rnd() * rnd() * 90);
      var ep = [10, 30, 60, 180, 600].filter(function (x) { return min + add >= x && rm < x; }).map(function (x) { return 't' + x; }).join('.') || 'none';
      var use = rnd() < 0.5 ? [{ e: 'walkthrough_start', p: { id: pick(wts), steps: 9 } }] : rnd() < 0.3 ? [{ e: 'guided_start', p: { id: pick(gs), steps: 5 } }] : [{ e: 'command', p: { action: 'set_rods' } }];
      await visit(mod, '2027-01-' + ('0' + date).slice(-2) + ' ' + (13 + Math.floor(rnd() * 9)) + ':10:00', { c: c, ua: ua, back: day > 1, days: day, min: min, kind: day > 1 ? kind : 'none', done: done, passed: pass.join('.') || 'none', end: add, endPassed: ep, use: use, ref: pick(['', '', 'www.google.com', 'www.reddit.com', 'chatgpt.com']) });
      rm = min + add; min += add; if (rnd() < 0.2) done++;
      if (rnd() > stay) break;
    }
  }
  var VM = await esm('players_view.js'), RM = await esm('render.js'), CM = await esm('charts.js');
  var style = /const STYLE = `([\s\S]*?)`;/.exec(src('worker/src/analytics.js'))[1];
  var body = await VM.playersSection(run, null, '2027-01-01', '2027-01-30', '2027-01-30'); await sixty(mod);
  fs.writeFileSync(file, '<!doctype html><html lang="en"><head><meta charset="utf-8">' + RM.PAGE_HEAD + style + CM.CHART_CSS + VM.PLAYERS_CSS + '</head><body><div class="vp"><div class="box"><h2>Players who come back</h2>' + body + '</div>'
    + '<div class="box"><h2>Players who come back</h2>' + (await VM.playersSection(run, null, '2027-01-01', '2027-01-30', '2027-01-30')) + '</div></div></body></html>');
}

function privacyPart() {
  head('9. privacy.html');
  var html = src(H), text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  ck('no old claim: visits that cannot be linked, only for those who play a lot, anonymous', !/cannot be linked|if you play a lot|very regular|anonym/i.test(text), (text.match(/.{40}(cannot be linked|if you play a lot|very regular|anonym).{20}/i) || [])[0]);
  ck('it says that from the second visit on the numbers often show which visits are one player\'s, and that my page makes that guess', /from your second visit on, these numbers, together with your country, device and browser, often show which visits belong to the same player/.test(text) && /The page I use to read them makes that guess/.test(text));
  ck('... that I do not know who it is unless told, and that a message can be matched to a visit', /I do not know who you are unless you tell me, for example in a feedback message/.test(text) && /I could match it to your visit/.test(text));
  ck('it says so at the top, and what the button and the browser setting leave running', /It sends me counts of how it is used\. There is no name in them, but I can often tell which visits come from the same browser\./.test(text) && /with the button below\. The other usage data above is still sent\. To play without sending any of it, use the offline download/.test(text));
  ck('... how long numbers and totals stay, and that progress is sent though saved plants are not', /stay for up to three months\. The daily totals made from them stay for two years; those are only counts\./.test(text) && /Saved plants are not uploaded/.test(text) && /What is sent about your progress is listed under Usage data/.test(text));
  var said = ['index.html', 'about.html', 'download.html', 'legal.html', 'known-issues.html', 'roadmap.html', 'physics.html', 'changelog.html', 'README.md', 'worker/README.md', 'ui/shell.html', 'ui/app.js'].filter(function (f) { return /anonymous|cannot be linked|very regular/i.test(src(f)); });
  var tl = src(T).split('\n').filter(function (l) { return /anonymous|cannot be linked|very regular/i.test(l) && !/the data being anonymous and session-scoped, AND SINCE 1\.12\.5 IT IS NOT/.test(l); });
  ck('nor anywhere else on the site, in the simulator, or in the comments of telemetry.js', !said.length && !tl.length, said.concat(tl).join());
  var play = ['days_played', 'minutes_played', 'walkthroughs_done', 'first_kind', 'passed'];
  ck('every counter is on the page', play.every(function (k) { return html.indexOf('session_start.' + k) >= 0; }) && /session_end\.active_minutes/.test(html));
  var js = /<script>(\(function \(\) \{\s*var b = document\.getElementById\('playCountBtn'\)[\s\S]*?)<\/script>/.exec(html), st = 'on', el = { hidden: true, addEventListener: function (n, f) { el.press = f; } }, note = {};
  var g = { document: { getElementById: function (i) { return i === 'playCountBtn' ? el : note; } }, RD: { Telemetry: { play: { state: function () { return st; }, setOff: function (o) { st = o ? 'off' : 'on'; } } } } }; g.window = g;
  vm.runInNewContext(js ? js[1] : '', g);
  var a = el.textContent; if (el.press) el.press();
  ck('the button stops the count, says so, and starts it again', !el.hidden && a === 'Stop counting my days and minutes' && st === 'off' && /^Stopped\. The count in this browser is deleted\. The other usage data is still sent\.$/.test(note.textContent) && (el.press(), st === 'on'), st + ' ' + note.textContent);
  g.RD.Telemetry.play.setOff = function () {}; st = 'on'; el.press(); var refused = note.textContent;
  delete g.RD.Telemetry; note.textContent = ''; vm.runInNewContext(js ? js[1] : '', g);
  ck('... and says so when the browser refuses to save it, or blocks the script that counts', /^Your browser refused to save this.*Press the button again when there is room\.$/.test(refused) && /^The script that counts did not load/.test(note.textContent), refused + ' | ' + note.textContent);
  var why = /to make the simulator better\. It shows me where people get stuck/.test(text), ab = src('about.html').replace(/\s+/g, ' '), help = (/<h2 id="help">[\s\S]*?<\/section>/.exec(ab) || [''])[0];
  ck('Privacy, at the top, and About say why the numbers are kept, and ask for feedback with the address (owner, 2026-12-31)', why && text.indexOf('to make the simulator better. It shows') < text.indexOf('What stays on your machine') && /I use them to make it better/.test(help) && /href="privacy\.html"/.test(help) && /<strong>Feedback<\/strong> in the simulator or email me at <a href="mailto:reactordynamics@gmail\.com">/.test(help));
  ck('nothing opens by itself: no dialog, banner or alert for it', !/<dialog|role="(alert)?dialog"|alert\(|confirm\(/.test(html));
}

(async function () {
  browserPart(); await offlinePart(); await workerPart(); privacyPart();
  console.log('\n' + (nFail ? 'FAIL' : 'PASS') + '  PLAYERS: ' + nPass + ' passed, ' + nFail + ' failed, ' + (nPass + nFail) + ' checks');
  process.exit(nFail ? 1 : 0);
}()).catch(function (e) { console.error(e); process.exit(1); });
