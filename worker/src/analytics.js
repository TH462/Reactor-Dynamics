/* analytics.js — GET /dashboard?view=analytics, the VISITORS page: how many come, are they new, and where from.
 *
 * TWO SOURCES, joined by day. CLOSED DAYS come from the first-party store (`traffic_daily`, written nightly by
 * rollup.js, exact and kept for years); TODAY comes live from Cloudflare and is unfinished. A window that ends before
 * today makes no Cloudflare query at all. New against returning comes from the simulator's own events (returning.js).
 *
 * WORDS. A VISIT is a landing: the page a session started on. A PAGE VIEW is any load, moving around included. A
 * ROUNDED row (`si` over 1) was captured late and Cloudflare had already rounded it: it prints its own ± step. A day
 * with NO DATA is not a zero and is never drawn as one.
 *
 * EVERY READ RUNS AT ONCE through attempt() (OWNER, 2026-12-23: the page took 9 to 21 s one read after another): a
 * failed read costs its own box. Speed, throttling and the nightly job are on health.js; ratings are on the Feedback page. */
import { html, PAGE_HEAD, nav, siteBar, readSite, siteQs, table, etDay, etDayStartMs, esc } from './render.js';
import { gql, sql, ACCOUNT, SITE_TAG, DATASET } from './cfapi.js';
import { channelSql, NO_TRAFFIC } from './report_site.js';
import { returningSection, windowClause } from './returning.js';
import { playersSection, PLAYERS_CSS } from './players_view.js';
import { botFilter, botNote } from './filters.js';
import { referrerKind, RETAIN_DAYS } from './rollup.js';
import { storeRange, dailyTotals, groupBy, referrerBreakdown, dayCountryReferrer, deepLinkLandings,
  deepLinkLandingsByDay, periodDelta, priorRange, dayRange, prevDay } from './stats.js';
import { trend, rankBars, fold, CHART_CSS, CHART_JS } from './charts.js';
import { readRange, rangeBar, wantsAll, attempt, failed, back, shortDate, keptNote } from './range.js';
import { readReturnDays, returnDays } from './daily.js';
import { countryName, pageName, spelled } from './names.js';


// ---------------------------------------------------------------- RUM helpers
const num = (v) => (v == null || v === '' ? 0 : Number(v));

/* `dims` always carries `bot`, even when the caller did not ask for it — the dashboard's
 * closed-day figures (`stats.js`) are `bot = 0` for every traffic figure they return, with
 * one deliberate exemption for `groupBy('bot', …)` (see that function's header). The live
 * "today" half of every RUM query here used to carry NO bot filter at all, so a window
 * reaching today silently mixed bot-included live rows into bot-excluded closed-day totals
 * — the page's own Bots section says it is the ONLY section including bot traffic, which
 * was false for the live half of every other one.
 *
 * The exclusion happens HERE-side, on the RETURNED rows (`rumRows`' `excludeBots` option),
 * rather than as a GraphQL filter term. This file's own Web Vitals introspection note is
 * the only confirmed schema check this account has done, and it was for the quantile
 * fields, not a `bot:` filter clause on this dataset — writing an unconfirmed filter key
 * would be exactly the guess `stats.js`'s header warns against. Deduped so a caller that
 * already names `bot` itself (the dedicated Bots section) does not select it twice. */
function rumGroup(dims, order, limit, from, to) {
  const fullDims = /\bbot\b/.test(dims) ? dims : (dims ? dims + ' bot' : 'bot');
  return `{ viewer { accounts(filter: {accountTag: "${ACCOUNT}"}) {
    rumPageloadEventsAdaptiveGroups(limit: ${limit},
      filter: {datetime_geq: "${from}", datetime_leq: "${to}", siteTag: "${SITE_TAG}"},
      orderBy: [${order}]) {
      count
      avg { sampleInterval }
      sum { visits }
      dimensions { ${fullDims} }
    } } } }`;
}

// Returns {rows, coarse} — `coarse` is the largest sampleInterval seen, i.e. how rounded
// these numbers are. 1 means exact. `si` is the row's own interval as a NUMBER, needed here
// even though it is no longer rendered as a per-row column (#764 Unit 1 killed that) — the
// by-day view combines intervals across a bucket and reading "±10" back out of a display
// string would be reading a rendering as data.
// `opts.excludeBots` drops bot rows before summing — every call site sets it true except
// the dedicated Bots section, which needs the bot flag intact to split on. `rumGroup`
// always requests the `bot` dimension so there is something here to filter on.
function rumRows(group, map, key, opts) {
  let coarse = 0;
  const excludeBots = !!(opts && opts.excludeBots);
  const raw = group[key || 'rumPageloadEventsAdaptiveGroups'] || [];
  const filtered = excludeBots ? raw.filter((r) => !((r.dimensions || {}).bot)) : raw;
  const rows = filtered.map((r) => {
    const si = num((r.avg || {}).sampleInterval) || 1;
    if (si > coarse) coarse = si;
    return Object.assign(map(r.dimensions || {}), {
      pageloads: num(r.count),
      visits: num((r.sum || {}).visits),
      si,
    });
  });
  return { rows, coarse: coarse || 1 };
}
/* RELEASE MARKERS ON THE BY-DAY CHART (#797 item 5 — the owner asked "why did traffic spike
 * on 2026-09-19?" and nothing on the page could answer it).
 *
 * SOURCED FROM THE DATA, NOT THE REPO. Every telemetry event carries the release in blob3
 * (worker/src/index.js's own column map), so `MIN(timestamp) GROUP BY blob3` is the moment
 * each release first reached a real user — it needs no coupling between this Worker and the
 * repo, it cannot go stale, and it marks when users actually GOT the release rather than when
 * it was tagged.
 *
 * PUBLIC CHANNEL ONLY (the test side of the switch asks for its own versions) (`blob2 = 'public'`), not merely `<> 'dev'` (the standing ruling this
 * page's other queries follow). This chart's traffic IS Cloudflare Web Analytics RUM for
 * reactordynamics.com — a preview build reaching the tester site
 * (develop.reactor-dynamics.pages.dev) is a different domain and contributes NONE of the
 * traffic being graphed here, so a preview marker would sit on the chart explaining nothing
 * about a spike in the series underneath it. Only a public release is a candidate cause of a
 * spike a reader can see on THIS chart, so only public releases are drawn.
 *
 * SPLIT FROM THE QUERY on purpose, same idiom as `renderThrottleLine` above: `markersByDay`
 * is a pure function of the SQL rows and the day range, testable with no fake transport. */
export function markersByDay(releaseRows, days) {
  const inWindow = new Set(days);
  const by = new Map();
  (releaseRows || []).forEach((r) => {
    const version = String((r && r.release) || '').trim();
    if (!version) return;
    const day = etDay(r.first_seen);
    if (!day || !inWindow.has(day)) return;
    if (!by.has(day)) by.set(day, []);
    by.get(day).push(version);
  });
  return by;
}

export async function fetchReleaseMarkers(apiToken, site) {
  const mine = channelSql(site, "blob2 = 'public'");
  return sql(apiToken, `SELECT blob3 AS release, min(timestamp) AS first_seen
     FROM ${DATASET} WHERE ${mine} AND blob3 <> '' GROUP BY release`);
}

const RUM_COLS = [{ key: 'pageloads', label: 'Page views', num: true }, { key: 'visits', label: 'Visits', num: true }];
const SHOWN = 5, KEYS = 1000, ROWS = 500;
const count = (n) => Math.round(n).toLocaleString('en-US');
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const dayWords = (d) => WEEKDAYS[new Date(d + 'T00:00:00Z').getUTCDay()] + ', ' + MONTHS[Number(d.slice(5, 7)) - 1] + ' ' + Number(d.slice(8, 10));
const rounded = (r) => (r.coarse ? '±' + (r.si > 1 ? Math.round(r.si * 10) / 10 : 10) : '');

/* THE PAGE KEEPS UP WITH THE DATE (OWNER, 2026-12-16). A phone can show this page as last drawn, days later, without
 * asking the server; back in view on a later Eastern day, with no end date pinned in the address, it reloads. The
 * browser compares its clock ONLY WITH ITSELF (`n0`): against the server's day, a fast clock reloaded forever.
 * `pageshow` also re-enables To, which a submit disabled. */
const RELOAD_JS = '<script>(function(){function e(){try{return new Date().toLocaleDateString("en-CA",{timeZone:"America/New_York"});}catch(x){return null;}}'
  + 'var n0=e();function c(){var t=document.querySelector(\'input[name="to"]\');if(t)t.disabled=false;'
  + 'if(document.visibilityState!=="visible"||!n0)return;if(/[?&]to=\\d/.test(location.search))return;'
  + 'var n=e();if(n&&n>n0)location.reload();}document.addEventListener("visibilitychange",c);window.addEventListener("pageshow",c);})();</script>';

const STYLE = `<style>
  .vp { max-width:1500px; margin:0 auto; font-size:15px; } .vp h1 { font-size:22px; margin:0; } .vp p { margin:6px 0; }
  .vp h2 { font-size:16px; color:#d7e0e8; text-transform:none; margin:0 0 8px; } .vp h3 { font-size:13px; color:#8fa2b3; margin:12px 0 6px; } .vp .sub { color:#8fa2b3; font-size:13px; }
  .box { background:#111823; border:1px solid #1c2531; border-radius:8px; padding:12px 14px; margin:0 0 10px; min-width:0; overflow-wrap:anywhere; }
  .box table { display:block; overflow-x:auto; max-width:100%; } .box th, .box td.num { overflow-wrap:normal; white-space:nowrap; }
  .kpis { display:grid; grid-template-columns:repeat(3,1fr); gap:10px; } .vp .kpis h2, .vp .kpis p { margin:0; }
  .kpis .n { font-size:32px; line-height:1.15; font-weight:600; font-variant-numeric:tabular-nums; }
  .vg { columns:3; column-gap:10px; margin-bottom:10px; } .vg .box { break-inside:avoid; }
  @media (max-width:1100px) { .vg { columns:2; } }
  @media (max-width:720px) { .vp { font-size:16px; } .vp h1 { font-size:19px; } .vg { columns:1; } .kpis { gap:6px; } .kpis .box { padding:7px 8px; } .vp .kpis h2, .vp .kpis p { font-size:13px; } .kpis .n { font-size:25px; } }
</style>`;

/* Closed days plus today, by key. `live` is null when today is outside the window or could not be read. */
export function merge(closed, live, keyOf) {
  const by = new Map(closed.map((r) => [keyOf(r), { ...r, si: r.si || 1 }]));
  (live || []).forEach((r) => {
    const cur = by.get(keyOf(r)) || { ...r, pageloads: 0, visits: 0, coarse: false, si: 1 };
    cur.pageloads += r.pageloads; cur.visits += r.visits;
    /* This row's own `si`, never the batch's: one rounded country in today's answer must not mark the exact ones. */
    if (r.si > 1) cur.coarse = true;
    cur.si = Math.max(cur.si || 1, r.si || 1);
    by.set(keyOf(r), cur);
  });
  return [...by.values()];
}

const nameCell = (r) => esc(r.name) + (r.small ? ' <small>' + esc(r.small) + '</small>' : '');
/* Five bars, then every row with both counts in a fold. `m` is what the bars count. */
function ranked(rows, m, label, unit) {
  const s = rows.filter((r) => r[m] > 0).sort((a, b) => b[m] - a[m] || (a.name < b.name ? -1 : 1));
  const all = rows.slice().sort((a, b) => b[m] - a[m] || b.pageloads - a.pageloads);
  return rankBars(s.slice(0, SHOWN).map((r) => ({ name: r.name, small: r.small, n: r[m], note: count(r[m]) + (rounded(r) ? ' (' + rounded(r) + ')' : '') })))
    + (all.length ? fold(s.length > SHOWN ? 'All ' + all.length + ' ' + unit : 'As a table', table(all.map((r) => ({ name: nameCell(r), pageloads: r.pageloads, visits: r.visits, note: rounded(r) })),
      [{ key: 'name', label, raw: true }, ...RUM_COLS, { key: 'note', label: 'Rounded' }])) : '');
}

const TOP = (w) => '<!doctype html><html lang="en"><head><meta charset="utf-8">' + PAGE_HEAD + STYLE + CHART_CSS + PLAYERS_CSS
    + '<title>Visitors — Reactor Dynamics</title></head><body>' + RELOAD_JS + nav('analytics', w) + '<div class="vp"><h1>Visitors</h1>'
    + siteBar('analytics', w.site, w.dates, { mixed: 'New and returning visits are counted from both sites together here. Everything else is the public site alone.' });

/* The boxes that come from the events of the simulator, which both sides have. */
const retTile = (ret, newN, backN) => '<div class="box"><h2>Returning</h2>' + (ret.err ? failed('This number', ret) : newN + backN ? '<div class="n">' + Math.round((100 * backN) / (newN + backN)) + '%</div><p>of simulator visits</p>'
  : '<div class="n">–</div><p>No simulator visits</p>') + '</div>';
const retBody = (ret, retRows, retText, bots) => (ret.err ? failed('New and returning visits', ret)
  : trend(retRows, ['New', 'Returning'], { dayText: dayWords, label: 'New and returning simulator visits per day', empty: 'Nothing was recorded in these dates.' })
    + (ret.v.capped ? '<p class="warn">Too many rows to read; these counts are short.</p>' : ''))
  + '<p class="sub">Simulator visits. A returning visitor on another browser counts as new, so Returning is a low count.</p>'
  + fold('How long they were away', retText.err ? failed('Returning visits', retText) : retText.v)
  + botNote(bots.v || { err: bots.err }, esc);

/* THE TEST SIDE. Visits to the website come from Cloudflare, live and through the nightly store, and it counts the public site alone: none of it is
 * read here, and the page says what is missing. What is left is the events of the simulator. */
async function testVisitors(env, url, ask) {
  const t = env.CF_ANALYTICS_TOKEN, today = etDay(Date.now()), w = readRange(url, today), { from, to, site } = w;
  const botsP = ask(() => botFilter(t, windowClause(priorRange(from, to).from, to), site)), list = botsP.then((b) => b.v || { where: '', err: b.err });
  const [people, bots, ret, retText] = await Promise.all([ask(() => playersSection((q) => sql(t, q), null, from, to, today, site)), botsP,
    list.then((b) => ask(() => readReturnDays(t, from, to, b.where, site))), list.then((b) => ask(() => returningSection(t, from, to, b, site)))]);
  const rows = ret.v ? returnDays(from, to, today, ret.v) : [], n = (i) => rows.reduce((a, d) => a + (d.v[i] || 0), 0), box = (title, body) => '<div class="box"><h2>' + title + '</h2>' + body + '</div>';
  return html(TOP(w) + '<p class="sub">' + esc(shortDate(from, today)) + ' to ' + esc(shortDate(to, today)) + (to === today ? ', today included' : '') + '.</p>' + rangeBar('analytics', w, today) + keptNote(w, today)
    + '<div class="kpis">' + (ret.err ? '' : box('Simulator visits', '<div class="n">' + count(n(0) + n(1)) + '</div><p>that said whether they were new</p>')) + retTile(ret, n(0), n(1)) + '</div>'
    + box('New and returning visits over time', retBody(ret, rows, retText, bots))
    + box('Website visits, page views, countries, referrers, pages and devices', '<p>' + NO_TRAFFIC + ' <a href="?view=analytics' + w.dates + siteQs('public') + '">Show the public site</a></p>')
    + box('Players who come back', people.err ? failed('Players who come back', people) : people.v) + '</div>' + CHART_JS + '</body></html>');
}

// ---------------------------------------------------------------- the page
export async function analyticsPage(env, url) {
  const t = env.CF_ANALYTICS_TOKEN, db = env.STATS;
  const nowMs = Date.now(), today = etDay(nowMs);
  const store = (fn) => attempt(async () => { if (!db) throw new Error('no STATS binding'); return fn(); });
  const ask = (fn) => attempt(async () => { if (!t) throw new Error('no CF_ANALYTICS_TOKEN secret is set'); return fn(); });
  const site = readSite(url);
  if (site === 'test') return testVisitors(env, url, ask);

  const srP = store(() => storeRange(db));
  /* "All" is stopped at the retention floor: the nightly delete runs just after midnight, so for a moment the oldest
   * day can sit one past the widest span the store reads. */
  const picked = !!url.searchParams.get('from'), early = wantsAll(url) || picked ? await srP : {};
  const floor = back(today, RETAIN_DAYS - 1);
  const w = readRange(url, today, early.v && (early.v.first < floor ? floor : early.v.first));
  /* PICKED DATES THAT REACH PAST THE STORE: a start before its first day moves to that day and says so; a range that ends
   * before it has nothing to show. The menu keeps the dates as picked. */
  const store0 = picked && early.v && early.v.first, asked = w.from;
  if (store0 && w.key === '' && w.to < store0) {
    return html(TOP(w) + rangeBar('analytics', w, today) + '<div class="box"><p>There is nothing to show for these dates. The site’s own count begins ' + esc(shortDate(store0, today)) + '.</p></div></div></body></html>');
  }
  if (store0 && w.key === '' && w.from < store0) w.from = store0;
  const { from, to } = w, includesToday = to === today, closedTo = includesToday ? prevDay(today) : to;
  const closed = (fn, none) => store(async () => (from <= closedTo ? fn() : none));

  const todayFromIso = new Date(etDayStartMs(today)).toISOString(), todayToIso = new Date(nowMs).toISOString();
  const live = (dims, order, limit, map, opts) => (includesToday
    ? ask(async () => rumRows(await gql(t, rumGroup(dims, order, limit, todayFromIso, todayToIso)), map, undefined, opts || { excludeBots: true }).rows)
    : Promise.resolve({ v: null }));
  const by = (dims, map, opts) => live(dims, 'count_DESC', KEYS, map, opts);
  const dim = (d, cf, field) => Promise.all([closed(() => groupBy(db, d, from, closedTo, KEYS), []), by(cf, (x) => ({ key: field(x) }))]);

  const prior = priorRange(from, to);
  const botsP = ask(() => botFilter(t, windowClause(prior.from, to), site));
  /* The part of the window without today, against the same number of days before it: a part-day is never compared. */
  const cmp = from <= closedTo ? priorRange(from, closedTo) : null;
  const [people, sr, bots, totals, before, deepDays, hours, marks, ret, retText, path, country, device, browser, os, reach, botRows, deep, refs, cross] = await Promise.all([
    ask(() => playersSection((q) => sql(t, q), db, from, to, today)),
    srP, botsP, closed(() => dailyTotals(db, from, closedTo), []), cmp ? store(() => dailyTotals(db, cmp.from, cmp.to)) : { v: [] },
    closed(() => deepLinkLandingsByDay(db, from, closedTo), []),
    /* THE LIMIT IS SIZED OFF THE GROUPING: rumGroup adds `bot`, so this groups hour by bot. An Eastern day has at most
     * 25 hours, times 2. At 26 the evening was dropped without an error. */
    live('datetimeHour', 'datetimeHour_ASC', 50, () => ({})),
    ask(async () => markersByDay(await fetchReleaseMarkers(t, site), dayRange(from, to))),
    botsP.then((b) => ask(() => readReturnDays(t, from, to, (b.v || { where: '' }).where, site))),
    botsP.then((b) => ask(() => returningSection(t, from, to, b.v, site))),
    dim('path', 'requestPath', (d) => d.requestPath || ''), dim('country', 'countryName', (d) => d.countryName || ''),
    dim('device', 'deviceType', (d) => d.deviceType || ''), dim('browser', 'userAgentBrowser', (d) => d.userAgentBrowser || ''),
    dim('os', 'userAgentOS', (d) => d.userAgentOS || ''), dim('nav_type', 'navigationType', (d) => d.navigationType || ''),
    Promise.all([closed(() => groupBy(db, 'bot', from, closedTo, 10), []), by('bot', (d) => ({ key: d.bot ? 1 : 0 }), { excludeBots: false })]),
    Promise.all([closed(async () => (await deepLinkLandings(db, from, closedTo, KEYS)).byPath, []),
      by('requestPath refererHost requestHost', (d) => ({ path: d.requestPath || '', referrerKind: referrerKind(d.refererHost || '', d.requestHost) }))]),
    Promise.all([closed(() => referrerBreakdown(db, from, closedTo, KEYS), []),
      by('refererHost requestHost', (d) => ({ host: d.refererHost || '', kind: referrerKind(d.refererHost, d.requestHost) }))]),
    Promise.all([closed(() => dayCountryReferrer(db, from, closedTo, KEYS), []),
      by('countryName refererHost requestHost', (d) => ({ day: today, country: d.countryName || '', host: d.refererHost || '', kind: referrerKind(d.refererHost, d.requestHost) }))]),
  ]);

  /* ---- by day */
  const closedByDay = new Map((totals.v || []).map((r) => [r.day, r])), deepByDay = new Map((deepDays.v || []).map((r) => [r.day, r]));
  const isDeep = (r) => r.path !== '/' && r.referrerKind === 'direct';
  const sum = (rows, m) => rows.reduce((a, r) => a + r[m], 0);
  const rows = dayRange(from, to).map((day) => {
    if (day === today) {
      const h = hours.v;
      return h ? { day, partial: true, missing: false, pageloads: sum(h, 'pageloads'), visits: sum(h, 'visits'),
        deepLink: deep[1].v ? sum(deep[1].v.filter(isDeep), 'visits') : null, si: h.reduce((m, r) => Math.max(m, r.si), 1), coarse: h.some((r) => r.si > 1) }
        : { day, partial: true, missing: true, pageloads: 0, visits: 0, deepLink: null, si: 1, coarse: false };
    }
    const c = closedByDay.get(day) || { missing: true, pageloads: 0, visits: 0 }, d = deepByDay.get(day) || { missing: true };
    return { day, partial: false, missing: !!c.missing, pageloads: c.pageloads, visits: c.visits, coarse: !!(c.coarse || d.coarse),
      si: Math.max(c.si || 1, d.si || 1), deepLink: c.missing || d.missing ? null : d.deepLink };
  });
  const siteDays = rows.map((r) => ({ day: r.day, partial: r.partial, rough: r.missing ? '' : rounded(r), rel: (marks.v && marks.v.get(r.day)) || null,
    v: r.missing ? [null, null] : [r.visits, r.pageloads] }));
  const gone = rows.filter((r) => r.missing && !r.partial).map((r) => shortDate(r.day, today));

  /* ---- the change from the period before, closed days only */
  const cmpRows = rows.filter((r) => !r.partial);
  const change = (m) => {
    if (!cmpRows.length) return 'Today only: nothing to compare yet';
    if (before.err) return 'The days before could not be read';
    const d = periodDelta(sum(cmpRows, m), before.v, cmpRows, { storeFirst: sr.v && sr.v.first, metric: m });
    if (!d.ok) return 'Not compared: ' + esc(d.short);
    return d.direction === 'flat' ? 'Same as the ' + cmpRows.length + ' days before'
      : '<b>' + (d.direction === 'up' ? '▲ up ' : '▼ down ') + Math.abs(d.pct) + '%</b> from the ' + cmpRows.length + ' days before';
  };
  const retRows = ret.v ? returnDays(from, to, today, ret.v) : [];
  const newN = retRows.reduce((a, d) => a + (d.v[0] || 0), 0), backN = retRows.reduce((a, d) => a + (d.v[1] || 0), 0);
  const siteFail = totals.err ? totals : null;
  const tile = (name, m) => '<div class="box"><h2>' + name + '</h2>' + (siteFail ? failed('This number', siteFail)
    : rows.every((r) => r.missing) ? '<div class="n">–</div><p>No data in this range</p>'
      : '<div class="n">' + count(sum(rows, m)) + '</div><p>' + change(m) + '</p>') + '</div>';

  /* ---- the ranked boxes. A failed half is said in the box; the other half still counts. */
  const halves = (what, [a, b], keyOf, draw) => (a.err ? failed(what, a)
    : (b.err ? '<p class="warn">Today is missing here: <span class="mono">' + esc(b.err) + '</span></p>' : '') + draw(merge(a.v, b.v, keyOf)));
  const named = (rs, fn) => rs.map((r) => ({ ...r, name: fn(r) }));
  const box = (title, body) => '<div class="box"><h2>' + title + '</h2>' + body + '</div>';
  const simple = (title, r, m, label, unit, fn) => box(title, halves(title, r, (x) => x.key, (rs) => ranked(fn === pageName ? paged(rs, 'key') : named(rs, (x) => (fn || spelled)(x.key)), m, label, unit)));
  const host = (r) => (r.host || 'No referrer').replace(/^www\./, '');

  const paged = (rs, k) => rs.map((r) => ({ ...r, ...pageName(r[k]) }));

  const refBox = box('Referrers', halves('Referrers', refs, (r) => r.host, (rs) => {
    const ext = rs.filter((r) => r.kind !== 'internal'), inside = rs.filter((r) => r.kind === 'internal'), direct = ext.filter((r) => r.kind === 'direct');
    return ranked(named(ext.filter((r) => r.kind !== 'direct'), host), 'visits', 'Referrer', 'referrers')
      + (direct.length ? '<p class="sub">' + count(sum(direct, 'visits')) + ' more visits came with no referrer.</p>' : '')
      + (inside.length ? fold('Moving around inside the site', table(named(inside, host).sort((a, b) => b.pageloads - a.pageloads).map((r) => ({ name: r.name, pageloads: r.pageloads, note: rounded(r) })),
        [{ key: 'name', label: 'From' }, RUM_COLS[0], { key: 'note', label: 'Rounded' }])) : '');
  }));
  const deepBox = box('Came straight to an inner page', halves('Straight to an inner page', deep, (r) => r.path + '\u0000' + r.referrerKind, (rs) => {
    const total = sum(rs, 'visits'), d = rs.filter(isDeep), n = sum(d, 'visits');
    return '<p><b>' + count(n) + ' of ' + count(total) + ' visits</b>' + (total ? ' (' + Math.round((1000 * n) / total) / 10 + '%)' : '') + ' opened a page other than the home page with no referrer.</p>'
      + '<p class="sub">Usually a bookmark. This is not a count of returning people.</p>'
      + (d.length ? fold('Which pages', table(paged(d.sort((a, b) => b.visits - a.visits), 'path').map((r) => ({ name: nameCell(r), visits: r.visits, note: rounded(r) })),
        [{ key: 'name', label: 'Page', raw: true }, RUM_COLS[1], { key: 'note', label: 'Rounded' }])
        + '<p class="sub">Someone who comes back through the home page is not in it, and a first visit from a link a friend sent is.</p>') : '');
  }));
  const botBox = box('Bots', halves('Bots', botRows, (r) => r.key, (rs) => table(rs.map((r) => ({ who: Number(r.key) === 1 ? 'Bot' : 'Human', pageloads: r.pageloads, visits: r.visits, note: rounded(r) })),
    [{ key: 'who', label: 'Traffic' }, ...RUM_COLS, { key: 'note', label: 'Rounded' }]) + '<p class="sub">Only this box includes bots.</p>'));

  /* ---- the two long tables */
  const dayTable = fold('Every day as a table', table(rows.slice().reverse().map((r) => ({
    dateLabel: shortDate(r.day, today) + (r.partial ? ' (so far)' : ''), pageloads: r.missing ? '–' : r.pageloads, visits: r.missing ? '–' : r.visits,
    deepLink: r.deepLink == null ? '–' : r.deepLink, note: r.missing ? (r.partial ? 'could not be read' : 'no data') : [r.coarse ? 'rounded ' + rounded(r) : '', ((marks.v && marks.v.get(r.day)) || []).join(', ')].filter(Boolean).join('; '),
  })), [{ key: 'dateLabel', label: 'Date (ET)' }, ...RUM_COLS, { key: 'deepLink', label: 'Straight to an inner page', num: true }, { key: 'note', label: 'Note, new version' }]));
  const crossTable = fold('Country and referrer, day by day', halves('Country and referrer', cross, (r) => [r.day, r.country, r.host].join('\u0001'), (rs) => {
    const s = rs.sort((a, b) => (a.day === b.day ? b.pageloads - a.pageloads : a.day < b.day ? 1 : -1)), capped = s.length > ROWS || cross[0].v.length >= KEYS;
    return (capped ? '<p class="warn">Capped: showing ' + Math.min(ROWS, s.length) + ' rows of ' + (cross[0].v.length >= KEYS ? 'more than ' : '') + s.length + '. The others are missing, not zero. Pick a shorter range to see them all.</p>' : '')
      + (gone.length ? '<p class="warn">No data for ' + gone.join(', ') + '; that is not a zero.</p>' : '')
      + table(s.slice(0, ROWS).map((r) => ({ day: shortDate(r.day, today), country: countryName(r.country), referer: host(r), pageloads: r.pageloads,
        /* A visit is credited to the page that STARTS a session, so a load from inside the site cannot carry one. */
        visits: r.kind === 'internal' ? '–' : r.visits, note: rounded(r) })),
      [{ key: 'day', label: 'Date (ET)' }, { key: 'country', label: 'Country' }, { key: 'referer', label: 'Referrer' }, ...RUM_COLS, { key: 'note', label: 'Rounded' }]);
  }));

  const how = fold('How these are counted', '<p class="sub">A visit is the first page someone lands on. A page view is any page they open. Days are <b>Eastern</b>, midnight to midnight. '
    + 'Finished days come from the site’s own nightly count; today comes live from Cloudflare and is unfinished. Some browsers block the counter, so the real numbers are higher. '
    + 'A ± sign means Cloudflare had already rounded that count. Bots are left out, except in the Bots box at the end.</p>');
  const warn = (b) => (b ? '<p class="warn">⚠ ' + b + '</p>' : '');
  return html(TOP(w)
    + '<p class="sub">' + esc(shortDate(from, today)) + ' to ' + esc(shortDate(to, today)) + (includesToday ? ', today included' : '') + '.</p>' + rangeBar('analytics', w, today)
    + (asked < from ? '<p class="sub">You picked ' + esc(shortDate(asked, today)) + '. The site’s own count begins ' + esc(shortDate(from, today)) + ', so this page starts there.</p>' : '')
    + warn(siteFail || !gone.length ? '' : 'No data for ' + gone.length + ' of ' + rows.length + ' days, so these totals are short. '
      + (sr.v && from < sr.v.first ? 'The site’s own count begins ' + esc(shortDate(sr.v.first, today)) + '. ' : '') + '<a href="?view=health' + siteQs(site) + '">Health</a>')
    + warn(hours.err ? 'Today could not be read, so the website numbers end yesterday. <span class="mono">' + esc(hours.err) + '</span>' : '')
    + '<div class="kpis">' + tile('Website visits', 'visits') + tile('Page views', 'pageloads')
    + retTile(ret, newN, backN) + '</div>'
    + box('Visits over time', (siteFail ? failed('Website visits', siteFail) : trend(siteDays, ['Visits', 'Page views'], { dayText: dayWords, label: 'Website visits and page views per day',
      gapText: (d) => (d.partial ? 'could not be read' : 'no data'), table: dayTable, beside: how }))
      + '<p class="sub">' + (includesToday ? 'Today is unfinished (hollow point). ' : '') + 'A break in a line is a day without data, not a zero.</p>'
      + (marks.err ? failed('New versions', marks) : ''))
    + box('New and returning visits over time', retBody(ret, retRows, retText, bots))
    + box('Players who come back', people.err ? failed('Players who come back', people) : people.v)
    + '<div class="vg">' + simple('Countries', country, 'visits', 'Country', 'countries', countryName) + refBox
    + simple('Pages', path, 'pageloads', 'Page', 'pages', pageName) + simple('Devices', device, 'visits', 'Device', 'devices')
    + simple('Browsers', browser, 'visits', 'Browser', 'browsers') + simple('Operating systems', os, 'visits', 'System', 'systems') + deepBox
    + '</div>' + box('Every row', crossTable)
    + fold('Bots, and how the page was opened', '<div class="vg">' + botBox + simple('How the page was opened', reach, 'pageloads', 'Way', 'ways') + '</div>')
    + '</div>' + CHART_JS + '</body></html>');
}
