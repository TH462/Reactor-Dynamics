/* players_view.js — "Players who come back" on the Visitors page. What the numbers are: players.js. */
import { esc, table, pctBar } from './render.js';
import { fold } from './charts.js';
import { windowClause } from './returning.js';
import { KEPT_DAYS, back, shortDate } from './range.js';
import { countryName, spelled, walkthroughName, SCENARIOS } from './names.js';
import { DAY_MARKS, MINUTE_MARKS, readVisits, tally, guessPlayers } from './players.js';

export const SMALL = 20;          // under this many, a share says little
const LARGEST = 10, SHOWN = 6;
export const PLAYERS_CSS = `<style>
  .pl { display:grid; grid-template-columns:1fr 1fr; gap:4px 28px; } .pl > div { min-width:0; } .pl .bar { min-width:60px; margin-right:54px; } .pl .bar b { position:absolute; left:100%; top:0; white-space:nowrap; } .ppl td { overflow-wrap:normal; }
  @media (max-width:720px) { .pl { grid-template-columns:1fr; } .ppl td, .ppl th { padding-left:5px; padding-right:5px; } .ppl .top td { white-space:nowrap; } }
</style>`;

const count = (n) => Math.round(n).toLocaleString('en-US');
const BEGAN = { none: 'Nothing yet', walkthrough: 'A walkthrough', scenario: 'A scenario', free_play: 'Free play', earlier: 'Not known (here before the count)' };
const began = (k) => BEGAN[k] || k;
const from = (h) => (h === 'direct' ? 'Typed, bookmark or app' : h ? h.replace(/^www\./, '') : 'Not known');
const BROWSERS = { chrome: 'Chrome', edge: 'Edge', firefox: 'Firefox', safari: 'Safari', opera: 'Opera', samsung: 'Samsung Internet', other: 'Another browser' };
const browser = (k) => BROWSERS[k] || spelled(k === 'unknown' ? '' : k);
const device = (k) => spelled(k === 'unknown' ? '' : k);
const used = (k) => {
  const i = k.indexOf(':'), id = k.slice(i + 1);
  return k.slice(0, i) === 'scenario' ? 'Scenario: ' + (SCENARIOS[id] || id) : 'Walkthrough: ' + walkthroughName(id);
};
export const time = (min) => (min < 1 ? 'under 1 min' : min < 60 ? Math.round(min) + ' min' : Math.floor(min / 60) + ' h ' + Math.round(min % 60) + ' min');
const share = (n, of) => (of > 0 ? Math.round((1000 * n) / of) / 10 + '%' : '–');
const bar = (n, of) => pctBar(of > 0 ? (100 * n) / of : 0, share(n, of));

/* The marks as bands: whoever passed 10 minutes and not 30 is between them. */
export function bands(mark) {
  const m = (k) => mark.get(k) || 0, edge = [m('new'), m('t10'), m('t30'), m('t60'), m('t180'), m('t600'), 0];
  return ['Under 10 minutes', '10 to 30 minutes', '30 to 60 minutes', '1 to 3 hours', '3 to 10 hours', 'Over 10 hours']
    .map((name, i) => ({ name, n: Math.max(0, edge[i] - edge[i + 1]) }));
}

export async function playersSection(run, db, fromDay, toDay, today, site) {
  const kept = back(today, KEPT_DAYS - 1), test = site === 'test';
  const [read, old] = await Promise.all([
    readVisits(run, windowClause(kept, today), site),
    /* The stored totals are the public site's alone: the test side has only the rows. Only the days the rows no longer reach. The table is made by the first nightly job after the deployment. */
    (async () => {
      if (!db || test) return [];
      try { return (await db.prepare('SELECT day, what, key_str, who, n FROM players_daily WHERE day < ?').bind(kept).all()).results || []; }
      catch (e) { if (/no such table/i.test(String((e && e.message) || e))) return []; throw e; }
    })(),
  ]);
  const rows = old.concat(tally(read)).map((r) => ({ ...r, n: Number(r.n) }));
  const mark = new Map();
  let since = '';
  rows.filter((r) => r.what === 'mark').forEach((r) => {
    mark.set(r.key_str, (mark.get(r.key_str) || 0) + r.n);
    if (!since || r.day < since) since = r.day;
  });
  const all = mark.get('new') || 0, warn = read.capped ? '<p class="warn">Too many rows to read; these counts are short.</p>' : '';
  const small = (n, what) => (n < SMALL ? '<p class="sub">Only ' + count(n) + ' ' + what + ' so far: too few to read much into the shares.</p>' : '');

  /* How much of a count comes from reports that stand for more than one. Marks and visits apart: a visit that says no mark is not in the players. */
  const part = (list, what, key, who) => list.reduce((a, r) => a + (r.what === what && r.key_str === key && (!who || r.who === who) ? r.n : 0), 0);
  const thin = (list, key, who, of) => {
    const k = part(list, 'sampled', key, who), reports = part(list, 'sampled_reports', key, who);
    return k ? ' ' + count(k) + ' of them come from ' + (reports > 1 ? count(reports) + ' reports that stand for several each' : 'one report that stands for ' + count(k))
      + ', so the true number can be ' + (4 * k > of ? 'quite' : 'a little') + ' different.' : '';
  };
  let players;
  if (!since) {
    players = '<p>Nobody has been counted yet. The simulator counts days and minutes from version 1.12.5 on; a player shows up here with the first visit after that version is ' + (test ? 'on the test site' : 'public') + '.</p>';
  } else {
    const days = DAY_MARKS.map((n) => ({ what: 'Day ' + n, n: mark.get('d' + n) || 0 })), b = bands(mark);
    /* Whoever is counted exactly can still pass a later mark in a report that stands for several. */
    const also = DAY_MARKS.map((n) => ['d' + n, 'day ' + n]).concat(MINUTE_MARKS.map((n) => ['t' + n, n < 60 ? n + ' minutes' : n === 60 ? '1 hour' : n / 60 + ' hours']))
      .map(([k, name]) => [name, part(rows, 'sampled', 'mark', k), mark.get(k)]).filter((x) => x[1]).map(([name, k, of]) => name + ' (' + count(k) + ' of ' + count(of) + ')');
    const top = guessPlayers(read.visits.values()).slice(0, LARGEST);
    players = '<p><b>' + count(all) + ' players</b> counted since ' + esc(shortDate(since, today)) + ', whatever dates are picked above.' + thin(rows, 'mark', 'new', all) + ' A player is one browser.</p>'
      + (also.length ? '<p class="sub">Counted below from reports that stand for several: ' + also.join(', ') + '.</p>' : '') + small(all, 'players')
      + '<div class="pl"><div><h3>How many came on another day</h3>' + table(days.map((d) => ({ what: d.what, n: count(d.n), bar: bar(d.n, all) })),
        [{ key: 'what', label: 'Reached' }, { key: 'n', label: 'Players', num: true }, { key: 'bar', label: 'Of all counted', raw: true }]) + '</div>'
      + '<div><h3>How long they have played in all</h3>' + table(b.map((d) => ({ what: d.name, n: count(d.n), bar: bar(d.n, all) })),
        [{ key: 'what', label: 'Time in all' }, { key: 'n', label: 'Players', num: true }, { key: 'bar', label: 'Of all counted', raw: true }]) + '</div></div>'
      + '<h3>The most time played</h3><div class="top">' + (top.length ? table(top.map((p) => ({ time: time(p.minutes), days: p.days, country: countryName(p.country), device: device(p.device) + ', ' + browser(p.browser),
        kind: began(p.kind), done: p.done, last: shortDate(p.day, today) })),
      [{ key: 'time', label: 'Time' }, { key: 'days', label: 'Days', num: true }, { key: 'country', label: 'Country' }, { key: 'device', label: 'Device' },
        { key: 'kind', label: 'Began with' }, { key: 'done', label: 'Walkthroughs finished', num: true }, { key: 'last', label: 'Last visit' }]) : '<p class="sub">No visit in the last ' + KEPT_DAYS + ' days.</p>') + '</div><p class="sub"><b>One line per player is a guess.</b> Visits are put together when country, device, browser and beginning are the same and the days and minutes go on where the last visit stopped. '
      + 'Two similar players can become one line, and one player can be two. Only visits of the last ' + KEPT_DAYS + ' days are in it.</p>';
  }

  /* ---- what kind of people: visits in the picked dates, returning against first */
  const inRange = rows.filter((r) => r.day >= fromDay && r.day <= toDay);
  const total = (who) => inRange.reduce((a, r) => a + (r.what === 'visit' && r.who === who ? r.n : 0), 0);
  const nBack = total('back'), nNew = total('new');
  const kind = (title, what, name, note, max) => {
    const by = new Map();
    let ofBack = 0, ofNew = 0;
    inRange.forEach((r) => {
      if (r.what !== what) return;
      const k = name(r.key_str), o = by.get(k) || { k, back: 0, new: 0 };
      o[r.who] += r.n; by.set(k, o);
      if (r.who === 'back') ofBack += r.n; else ofNew += r.n;
    });
    /* A visit can use several walkthroughs, so those shares are of all visits, not of the uses. */
    if (what === 'used') { ofBack = nBack; ofNew = nNew; }
    const s = [...by.values()].sort((a, b) => b.back - a.back || b.new - a.new || (a.k < b.k ? -1 : 1));
    const t = (list) => table(list.map((o) => ({ k: o.k, back: count(o.back) + ' (' + share(o.back, ofBack) + ')', first: count(o.new) + ' (' + share(o.new, ofNew) + ')' })),
      [{ key: 'k', label: title }, { key: 'back', label: 'Returning', num: true }, { key: 'first', label: 'First visits', num: true }]);
    return '<div>' + (s.length ? t(s.slice(0, max || SHOWN)) + (s.length > (max || SHOWN) ? fold('All ' + s.length, t(s)) : '') : '<h3>' + title + '</h3><p class="sub">Nothing in these dates.</p>')
      + (note ? '<p class="sub">' + note + '</p>' : '') + '</div>';
  };
  const visits = (n, w) => count(n) + ' ' + w + (n === 1 ? ' visit' : ' visits');
  const people = '<h3>What kind of people come back</h3>' + (!(nBack + nNew) ? '<p>No visits in these dates.</p>' : '<p>' + visits(nBack, 'returning') + ' against ' + visits(nNew, 'first') + ', ' + esc(shortDate(fromDay, today)) + ' to ' + esc(shortDate(toDay, today))
    + '.' + thin(inRange, 'visit', '', nBack + nNew) + ' These are visits, so a regular player counts each time. A share larger under Returning than under First visits means those people come back more, or that one of them comes very often.</p>' + small(nBack, 'returning visits')
    + '<div class="pl">' + kind('Country', 'country', countryName) + kind('Began with', 'first', began, since ? 'For a returning visit: the first thing that browser ever did, counted since ' + esc(shortDate(since, today)) + '.' : 'For a returning visit this is counted from version 1.12.5 on.')
    + kind('Device', 'device', device) + kind('Browser', 'browser', browser) + kind('Where from', 'from', from)
    + kind('Used on the visit', 'used', used, 'A visit can use more than one, so these do not add up to 100%.', 8) + '</div>');

  return '<div class="ppl">' + warn + players + people + '</div>' + fold('How players are counted without a name',
    '<p class="sub">There is no player code. A browser counts its own days and minutes and says once when it passes a mark: its 2nd day, its 10th, an hour in all. Adding up those reports counts players without having to know which visits belong together. '
    + 'At busy moments the store keeps only some of the reports and says how many each one stands for; the page then says how many players or visits come from such reports. '
    + 'A report that never arrived is missing, so the real numbers are a little higher. A visit whose end was not reported adds its minutes at the next visit, so someone who came once and closed the browser suddenly can stand under 10 minutes. '
    + 'The same person on a phone and a computer is two players, and clearing the browser starts again at day 1. Someone who was here before the count began also starts at day 1, marked “here before the count”. '
    + 'A minute counts while the simulator is in view and was used in the last five minutes. Only the ' + (test ? 'test site, and only its last ' + KEPT_DAYS + ' days: the daily totals that reach further back are kept for the public site alone. Bots' : 'public site; test copies and bots') + ' are left out.</p>');
}
