/* FEEDBACK on the Analytics page (owner, 2026-12-15: "Has anybody actually clicked on the feedback
 * button and seen that screen? If we don't know, we should probably track that.").
 *
 * Before this the form filed nothing (MEASURED by the coordinator: zero feedback events in 90 days,
 * and openModal is not a panel_open), so a zero here before the release that ships
 * feedback_open / feedback_send / feedback_close is NO DATA, not nobody — the block says so.
 *
 * A small funnel in sessions: opened the form (and from which button), tried to send, sent
 * (accepted), closed without sending; beside it the bug reports the bucket actually received in the
 * window, which counts every route that POSTs a report, tracked build or not. Never the message:
 * the events carry none (site/telemetry.js).
 *
 * Read from Analytics Engine (3-month retention, the page's 90-day preset); blob5 carries the same
 * keys into the rollup for later. Dev rows and bot sessions are excluded like Returning players. */
import { channelSql, siteOf } from './report_site.js';
import { sql, DATASET } from './cfapi.js';
import { botFilter, botNote } from './filters.js';
import { etDayStartMs, esc, table, pctBar } from './render.js';
import { nextDay } from './stats.js';
import { windowClause } from './returning.js';
import { fold } from './charts.js';
import { nameOf } from './walkthroughs.js';

export const FROM_LABELS = {
  header: 'the feedback button in the header',
  settings: 'Settings → Send feedback',
  level_complete: 'the "Send feedback" button on a finished level',
  nudge: 'the one-time note pointing at the Feedback button',
  rating: '"Tell us more" after a 👍/👎',
  step_rating: '"Leave feedback" on a walkthrough or scenario step, after a 👎 there until Dec 21',
};
/* The nudge and the rating (owner, 2026-12-15: "Implement your three suggestions") ride the same two
 * reads: feedback_nudge keys its act, rating keys id:kind:v (worker/src/index.js KEY_OF). */
const EVENTS = "('feedback_open', 'feedback_send', 'feedback_close', 'feedback_nudge', 'rating')";
const NUDGE_GONE = { timeout: 'went away on its own after 10 s', x: 'closed with ✕', outside: 'dismissed by a click elsewhere' };

/* "WAS THIS CLEAR?" per walkthrough / guided scenario: sessions that tapped 👍 and 👎, and the share
 * that was 👍. Keys that do not split into id:kind:v (none should) are left out rather than guessed. */
export function ratingRows(byKey) {
  const by = new Map();
  for (const r of byKey) {
    if (r.ev !== 'rating') continue;
    const m = /^(.+):(walkthrough|guided|lesson|mission):(up|down)$/.exec(String(r.k || ''));   // 'step' has its own table
    if (!m) continue;
    const id = m[1] + ':' + m[2];
    const o = by.get(id) || { id: m[1], kind: m[2], up: 0, down: 0 };
    o[m[3]] += Number(r.n || 0);
    by.set(id, o);
  }
  return [...by.values()].sort((a, b) => (b.up + b.down) - (a.up + a.down) || a.id.localeCompare(b.id))
    .map((o) => ({ what: esc(nameOf((o.kind === 'guided' ? 'scenario:' : o.kind === 'walkthrough' ? '' : 'lesson:') + o.id)) + ' <span class="muted">' + ({ guided: 'scenario', lesson: 'lesson', mission: 'mission' }[o.kind] || 'walkthrough') + '</span>',
      up: o.up, down: o.down, pct: Math.round((100 * o.up) / (o.up + o.down)) + '%' }));
}

/* PER STEP (owner, 2026-12-16: "We should add the "what this clear" thumbs up/down to each walkthrough step
 * discreetly below everything"). Key `<leg id>.<step number>:step:<up|down>` (ui/app.js renderChecklist; the
 * number is 1-based, as the card prints it). Sorted by 👎, most first, so the steps that confuse people lead;
 * ties by total, then leg and step in order. The step's words are not on the wire (an open enum carries no
 * spaces), so the row names the walkthrough and the number: the card itself is the lookup. */
/* `kind` 'scenario_step' (owner, 2026-12-16: "...we never added them to the scenarios"): a guided scenario's list
 * row, `<start id>.<row number>` (1-based down the whole list), rated from the line at the foot of the list. */
export function stepRatingRows(byKey, kind = 'step') {
  const by = new Map();
  const re = kind === 'scenario_step' ? /^(.+)\.(\d+):scenario_step:(up|down)$/ : /^(.+)\.(\d+):step:(up|down)$/;
  for (const r of byKey) {
    if (r.ev !== 'rating') continue;
    const m = re.exec(String(r.k || ''));
    if (!m) continue;
    const id = m[1] + '.' + Number(m[2]);
    const o = by.get(id) || { leg: m[1], step: Number(m[2]), up: 0, down: 0 };
    o[m[3]] += Number(r.n || 0);
    by.set(id, o);
  }
  return [...by.values()].sort((a, b) => b.down - a.down || (b.up + b.down) - (a.up + a.down) || a.leg.localeCompare(b.leg) || a.step - b.step)
    .map((o) => ({ leg: esc(nameOf((kind === 'scenario_step' ? 'scenario:' : '') + o.leg)), step: o.step, up: o.up, down: o.down,
      pct: Math.round((100 * o.up) / (o.up + o.down)) + '%' }));
}

// Bug reports the bucket received in the window, from one site when one is picked (the stamped Origin; a report without one is on neither side): key bundles/<utc day>/<base36 ms>-<rand>.json[.gz].
export async function bundlesInWindow(env, from, to, site) {
  if (!env || !env.BUNDLES) return { n: null, err: 'no bucket bound' };
  const lo = etDayStartMs(from), hi = etDayStartMs(nextDay(to));
  try {
    /* R2 list() is ASCENDING by key, so one list({limit:1000}) over 'bundles/' reads the OLDEST 1000
     * (critic, 2026-12-15). List each UTC day the Eastern window touches, following the cursor. */
    /* At most the last 92 UTC days: reports expire at 90 days, so an "All" window older than that
     * has nothing to list. Days run 10 at a time in parallel; with one page per day that is <= 92
     * list calls, well under the Worker's 1000-subrequest limit (a day past 1000 reports adds a page). */
    const days = [];
    for (let day = from; day <= nextDay(to); day = nextDay(day)) days.push(day);
    const use = days.slice(-92);
    const countDay = async (day) => {
      let n = 0, cursor;
      do {
        const listed = await env.BUNDLES.list({ prefix: 'bundles/' + day + '/', limit: 1000, cursor, ...(site ? { include: ['customMetadata'] } : {}) });
        for (const o of listed.objects) {
          const id = (String(o.key).split('/')[2] || '');
          const ms = parseInt(id.split('-')[0], 36);
          if (Number.isFinite(ms) && ms >= lo && ms < hi && (!site || siteOf(o.customMetadata && o.customMetadata.origin) === site)) n++;
        }
        cursor = listed.truncated ? listed.cursor : undefined;
      } while (cursor);
      return n;
    };
    let n = 0;
    for (let k = 0; k < use.length; k += 10) {
      n += (await Promise.all(use.slice(k, k + 10).map(countDay))).reduce((a, b) => a + b, 0);
    }
    return { n, capped: false, err: '' };
  } catch (e) {
    return { n: null, err: String((e && e.message) || e).slice(0, 200) };
  }
}

/* `received`: null when the caller lists the stored reports itself and prints their count; left out, they are counted here. */
export async function feedbackSection(apiToken, env, from, to, received, site) {
  const since = windowClause(from, to);
  const bots = await botFilter(apiToken, since, site);
  const where = `WHERE blob1 IN ${EVENTS} AND ${channelSql(site)} AND ${since}${bots.where}`;
  /* 2000: the per-step keys (2026-12-16) add up to 2 per step, 79 pwr2 steps then. */
  /* ONE VISIT COUNTS ONCE per answer: added up over the keys, a visit that sent with and without a recording counted twice
   * and more reports were accepted than sent. */
  const sentBy = (ok) => sql(apiToken, `SELECT count(DISTINCT blob4) AS n FROM ${DATASET}
      WHERE blob1 = 'feedback_send' AND blob5 LIKE '%:${ok}' AND ${channelSql(site)} AND ${since}${bots.where}`).then((r) => Number((r[0] || {}).n || 0));
  const [byKey, byEv, bundles, sent, failed] = await Promise.all([
    sql(apiToken, `SELECT blob1 AS ev, blob5 AS k, count(DISTINCT blob4) AS n
      FROM ${DATASET} ${where} GROUP BY ev, k LIMIT 2000`),
    sql(apiToken, `SELECT blob1 AS ev, count(DISTINCT blob4) AS n
      FROM ${DATASET} ${where} GROUP BY ev LIMIT 10`),
    received === null ? null : bundlesInWindow(env, from, to, site), sentBy('true'), sentBy('false')]);
  const evN = (ev) => Number((byEv.find((r) => r.ev === ev) || {}).n || 0);
  const keyN = (ev, test) => byKey.filter((r) => r.ev === ev && test(String(r.k || ''))).reduce((s, r) => s + Number(r.n || 0), 0);

  const opened = evN('feedback_open');
  const tried = evN('feedback_send');
  const quit = keyN('feedback_close', (k) => k === 'false');
  const shown = keyN('feedback_nudge', (k) => k === 'shown');
  const clicked = keyN('feedback_nudge', (k) => k === 'clicked');
  const rates = ratingRows(byKey);
  const stepRates = stepRatingRows(byKey);
  const scenStepRates = stepRatingRows(byKey, 'scenario_step');

  const pc = (n) => (opened ? pctBar((100 * n) / opened, Math.round((100 * n) / opened) + '%') : '');
  const rows = [{ step: '<b>Opened the feedback form</b>', n: opened, bar: pc(opened) }];
  for (const k of Object.keys(FROM_LABELS)) {
    rows.push({ step: '&nbsp;&nbsp;&nbsp;from ' + esc(FROM_LABELS[k]), n: keyN('feedback_open', (x) => x === k), bar: '' });
  }
  rows.push({ step: 'Pressed Send', n: tried, bar: pc(tried) });
  rows.push({ step: '&nbsp;&nbsp;&nbsp;report accepted', n: sent, bar: pc(sent) });
  rows.push({ step: '&nbsp;&nbsp;&nbsp;send failed', n: failed, bar: pc(failed) });
  rows.push({ step: 'Closed it without sending', n: quit, bar: pc(quit) });

  const bundleLine = !bundles ? '' : bundles.err
    ? '<p class="err">Bug reports received could not be counted: <span class="mono">' + esc(bundles.err) + '</span></p>'
    : '<p>Bug reports received in this window: <b>' + bundles.n + '</b>' 
      + ' <span class="muted">— every report the server stored, from any build, including ones sent before this was tracked.</span></p>';
  const form = (opened || tried || quit
    ? table(rows, [{ key: 'step', label: 'Simulator visits that…', raw: true }, { key: 'n', label: 'Visits', num: true },
      { key: 'bar', label: 'Of those that opened it', raw: true }])
    : '<p class="muted">No one opened the feedback form in this window — or the window is from before the '
      + 'simulator started recording it (2026-12-15 onward, once that release is live); a zero there is no data.</p>')
    + bundleLine;
  const nudge = '<h3>The one-time note pointing at the Feedback button</h3>'
    + (shown
      ? table([{ step: '<b>Saw the note</b>', n: shown, bar: pctBar(100, '100%') },
        { step: 'Pressed it (opened the form)', n: clicked, bar: pctBar((100 * clicked) / shown, Math.round((100 * clicked) / shown) + '%') }]
        .concat(Object.keys(NUDGE_GONE).map((k) => { const n = keyN('feedback_nudge', (x) => x === k);
          return { step: '&nbsp;&nbsp;&nbsp;' + esc(NUDGE_GONE[k]), n, bar: pctBar((100 * n) / shown, Math.round((100 * n) / shown) + '%') }; })),
        [{ key: 'step', label: 'Simulator visits that…', raw: true }, { key: 'n', label: 'Visits', num: true },
          { key: 'bar', label: 'Of those that saw it', raw: true }])
      : '<p class="muted">No session was shown the note in this window, or the window is from before it shipped; a zero there is no data.</p>');
  const clear = '<h3>Was this clear?</h3>'
    + (rates.length
      ? table(rates, [{ key: 'what', label: 'Walkthrough or scenario', raw: true }, { key: 'up', label: '👍', num: true },
        { key: 'down', label: '👎', num: true }, { key: 'pct', label: '% 👍', num: true }])
      : '<p class="muted">No ratings in this window, or the window is from before the 👍/👎 shipped; a zero there is no data.</p>');
  const steps = '<h3>Was this step clear?</h3>'
    + (stepRates.length
      ? table(stepRates, [{ key: 'leg', label: 'Walkthrough', raw: true }, { key: 'step', label: 'Step', num: true },
        { key: 'up', label: '👍', num: true }, { key: 'down', label: '👎', num: true }, { key: 'pct', label: '% 👍', num: true }])
        + '<p class="muted">Most 👎 first. Step numbers are as the card printed them in that release: a step added or removed renumbers the ones after it. The per-step 👍/👎 was retired 2026-12-21 for a "leave feedback" link, so no new rows come in.</p>'
      : '<p class="muted">No step ratings in this window, or the window is from before the per-step 👍/👎 shipped (2026-12-16 until 2026-12-21, when it became a "leave feedback" link); a zero there is no data.</p>')
    + '<h3>Was this scenario step clear?</h3>'
    + (scenStepRates.length
      ? table(scenStepRates, [{ key: 'leg', label: 'Scenario', raw: true }, { key: 'step', label: 'Row', num: true },
        { key: 'up', label: '👍', num: true }, { key: 'down', label: '👎', num: true }, { key: 'pct', label: '% 👍', num: true }])
        + '<p class="muted">Most 👎 first. Row numbers count down the scenario\'s whole list, as it stood in that release. Retired with the walkthrough steps\' 👍/👎 on 2026-12-21.</p>'
      : '<p class="muted">No scenario step ratings in this window, or the window is outside the days they ran (2026-12-16 until 2026-12-21); a zero there is no data.</p>');
  /* What still comes in stays open; the note's own numbers and the two retired step ratings fold. */
  return clear + '<h3>The feedback form</h3>' + form + fold('The one-time note about the Feedback button', nudge) + fold('Step ratings, retired Dec 21', steps)
    + (byKey.length >= 2000 ? '<p class="muted">Truncated at 2000 rows: some rows above are missing or short.</p>' : '')
    + botNote(bots, esc)
    + '<p class="muted">Counts visits, not people, and never what anyone wrote. Bots and copies on a developer’s own computer are left out.</p>';
}
