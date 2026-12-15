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
import { sql, DATASET } from './cfapi.js';
import { botFilter, botNote } from './filters.js';
import { etDayStartMs, esc, table, pctBar } from './render.js';
import { nextDay } from './stats.js';
import { windowClause } from './returning.js';

export const FROM_LABELS = {
  header: 'the feedback button in the header',
  settings: 'Settings → Send feedback',
  level_complete: 'the "Send feedback" button on a finished level',
};
const EVENTS = "('feedback_open', 'feedback_send', 'feedback_close')";

// Bug reports the bucket received in the window: key bundles/<utc day>/<base36 ms>-<rand>.json[.gz].
export async function bundlesInWindow(env, from, to) {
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
        const listed = await env.BUNDLES.list({ prefix: 'bundles/' + day + '/', limit: 1000, cursor });
        for (const o of listed.objects) {
          const id = (String(o.key).split('/')[2] || '');
          const ms = parseInt(id.split('-')[0], 36);
          if (Number.isFinite(ms) && ms >= lo && ms < hi) n++;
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

export async function feedbackSection(apiToken, env, from, to) {
  const since = windowClause(from, to);
  const bots = await botFilter(apiToken, since);
  const where = `WHERE blob1 IN ${EVENTS} AND blob2 <> 'dev' AND ${since}${bots.where}`;
  const byKey = await sql(apiToken, `SELECT blob1 AS ev, blob5 AS k, count(DISTINCT blob4) AS n
      FROM ${DATASET} ${where} GROUP BY ev, k LIMIT 100`);
  const byEv = await sql(apiToken, `SELECT blob1 AS ev, count(DISTINCT blob4) AS n
      FROM ${DATASET} ${where} GROUP BY ev LIMIT 10`);
  const evN = (ev) => Number((byEv.find((r) => r.ev === ev) || {}).n || 0);
  const keyN = (ev, test) => byKey.filter((r) => r.ev === ev && test(String(r.k || ''))).reduce((s, r) => s + Number(r.n || 0), 0);

  const opened = evN('feedback_open');
  const tried = evN('feedback_send');
  const sent = keyN('feedback_send', (k) => /:true$/.test(k));
  const failed = keyN('feedback_send', (k) => /:false$/.test(k));
  const quit = keyN('feedback_close', (k) => k === 'false');
  const bundles = await bundlesInWindow(env, from, to);

  const pc = (n) => (opened ? pctBar((100 * n) / opened, Math.round((100 * n) / opened) + '%') : '');
  const rows = [{ step: '<b>Opened the feedback form</b>', n: opened, bar: pc(opened) }];
  for (const k of Object.keys(FROM_LABELS)) {
    rows.push({ step: '&nbsp;&nbsp;&nbsp;from ' + esc(FROM_LABELS[k]), n: keyN('feedback_open', (x) => x === k), bar: '' });
  }
  rows.push({ step: 'Pressed Send', n: tried, bar: pc(tried) });
  rows.push({ step: '&nbsp;&nbsp;&nbsp;report accepted', n: sent, bar: pc(sent) });
  rows.push({ step: '&nbsp;&nbsp;&nbsp;send failed', n: failed, bar: pc(failed) });
  rows.push({ step: 'Closed it without sending', n: quit, bar: pc(quit) });

  const bundleLine = bundles.err
    ? '<p class="err">Bug reports received could not be counted: <span class="mono">' + esc(bundles.err) + '</span></p>'
    : '<p>Bug reports received in this window: <b>' + bundles.n + '</b>' 
      + ' <span class="muted">— every report the server stored, from any build, including ones sent before this was tracked.</span></p>';
  return (opened || tried || quit
    ? table(rows, [{ key: 'step', label: 'Simulator sessions that…', raw: true }, { key: 'n', label: 'Sessions', num: true },
      { key: 'bar', label: 'Of those that opened it', raw: true }])
    : '<p class="muted">No one opened the feedback form in this window — or the window is from before the '
      + 'simulator started recording it (2026-12-15 onward, once that release is live); a zero there is no data.</p>')
    + bundleLine + botNote(bots, esc)
    + '<p class="muted">Counts sessions, not people; never what anyone wrote. Dev builds and bot sessions are left out.</p>';
}
