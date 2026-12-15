/* filters.js — the two population filters every in-sim page shares (dashboard review 2026-12-15).
 *
 * 1. SIMULATOR SESSIONS ONLY. Since #764 the site pages send page_view / cta_click under the same
 *    session id, so `count(DISTINCT blob4)` over all events counts a homepage visit that never
 *    opened the sim as a "session": 1225 in 7 days, of which 744 sent session_start, and
 *    "touched nothing in 60 s" read 699/1225. `SIM_ROWS` drops the two site-page events, so a
 *    session counts only if it has a simulator row. Chosen over "has a session_start row" because
 *    that needs a per-session join this SQL cannot do and because sampling can drop a session's
 *    start row while keeping its other rows; a shell cta_click is dropped from the counts but its
 *    session still has its session_start. Site visits are on the Analytics page.
 *
 * 2. NO BOTS. The Worker stores its own bot verdict on every row (double11, index.js), and the
 *    traffic pages exclude it; the in-sim pages did not (28 headless sessions in 7 days). The
 *    verdict is read ONCE per page as a session list and excluded by id, because naming double11
 *    in each query risks the per-result-set typing 422 (cfapi.js) on an empty window. Guarded by
 *    OWN_COLUMNS_SINCE like every other use of that column generation.
 */
import { sql, DATASET } from './cfapi.js';
import { OWN_COLUMNS_SINCE } from './rollup.js';

/* AND NO EMPTY SESSION ID (critic, 2026-12-15): a rate_limited throttle row (index.js recordThrottle)
 * carries blob4 = '', which `count(DISTINCT blob4)` counted as one extra session. */
export const SIM_ROWS = " AND blob1 NOT IN ('page_view', 'cta_click') AND blob4 <> ''";
const BOT_CAP = 500;
const q = (s) => "'" + String(s).replace(/'/g, "''") + "'";

// -> { where: ' AND blob4 NOT IN (...)' | '', n, capped, err }
export async function botFilter(apiToken, since) {
  try {
    const rows = await sql(apiToken, `SELECT blob4 AS s FROM ${DATASET}
        WHERE double11 = 1 AND blob2 <> 'dev' AND ${since} AND timestamp >= ${OWN_COLUMNS_SINCE}
        GROUP BY s LIMIT ${BOT_CAP + 1}`);
    const ids = rows.map((r) => String(r.s || '')).filter(Boolean);
    const capped = ids.length > BOT_CAP;
    const use = ids.slice(0, BOT_CAP);
    return { where: use.length ? ' AND blob4 NOT IN (' + use.map(q).join(', ') + ')' : '', n: use.length, capped, err: '' };
  } catch (e) {
    return { where: '', n: 0, capped: false, err: String((e && e.message) || e).slice(0, 200) };
  }
}

// The one line a page prints about it.
export function botNote(b, esc) {
  if (b.err) return '<p class="warn">The bot filter could not be read, so headless/bot sessions may be counted: '
    + '<span class="mono">' + esc(b.err) + '</span></p>';
  return b.capped ? '<p class="warn">⚠ More than ' + BOT_CAP + ' bot sessions in this window; only the first '
    + BOT_CAP + ' are excluded.</p>' : '';
}
