/* WHICH SITE AND WHICH VERSION A FEEDBACK REPORT CAME FROM (owner, 2026-12-28: "add option to view feedback from either
 * preview site or release. Show version on feedback").
 *
 * SITE: the Origin the Worker stamped on the stored object (index.js handleBundle), which the bucket's list hands over without
 * opening a report, so the filter covers every kept report and not only the opened ones. The channel the page itself names
 * is the fallback.
 *
 * VERSION: `release` in the report since 1.12.2 (site/telemetry.js). An older report carries only the build's commit id, so its
 * version is worked out: the newest version that site had shown by then, from the simulator's own event rows. The page marks
 * it with "about", because a tab left open over an update still ran the version before. */
import { sql, DATASET } from './cfapi.js';

export const SITE_NAME = { public: 'Public', test: 'Test' };
/* WHAT A SIMULATOR ROW SAYS (blob2, from site/channel.js, which the build writes): 'public' is the main branch, 'preview' every other branch, in practice
 * the test site, 'dev' a copy on somebody's own computer. A row can also say nothing, or a word of its own, for the receiver takes any: such a row is
 * counted where both sites are, as it always was, and on neither side of the switch. health.js says how many visits that is. */
export const CHANNEL_OF = { public: 'public', test: 'preview' };
/* The condition for one side; `before` is what the page asked before there was a switch, and still does when no side is picked. */
export const channelSql = (site, before) => (site ? `blob2 = '${CHANNEL_OF[site]}'` : before || "blob2 <> 'dev'");
/* Cloudflare's own count holds reactordynamics.com alone (measured 2026-09-21, rollup.js, fetchTraffic), so there is nothing in it to split. */
export const NO_TRAFFIC = 'Not counted for the test site. Cloudflare counts the visits to the website, and it counts the public site only.';
export const UNMARKED = "blob2 NOT IN ('public', 'preview', 'dev')";

export function siteOf(origin, channel) {
  const host = String(origin || '').replace(/^https?:\/\//, '').replace(/^www\./, '');
  if (host === 'reactordynamics.com') return 'public';
  if (host === 'develop.reactor-dynamics.pages.dev') return 'test';
  return channel === 'public' ? 'public' : channel === 'preview' ? 'test' : '';
}

/* "1.12.0-rc9" -> [1, 12, 0, 9]; the finished version sorts after its candidates. "Alpha 1.11.2" reads the same way. */
function parts(rel) {
  const m = /(\d+)\.(\d+)\.(\d+)(?:-rc(\d+))?/.exec(String(rel));
  return m ? [Number(m[1]), Number(m[2]), Number(m[3]), m[4] ? Number(m[4]) : Infinity] : null;
}
function newer(a, b) {
  for (let i = 0; i < 4; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return false;
}

/* -> { public: [{ t, rel }], preview: [...] }, oldest first, only versions newer than the one before: an old tab that comes
 * back after an update is not a new version. */
export async function readVersions(apiToken) {
  const rows = await sql(apiToken, `SELECT blob2 AS ch, blob3 AS rel, min(timestamp) AS since FROM ${DATASET}
      WHERE blob2 IN ('public', 'preview') AND blob3 <> '' GROUP BY ch, rel LIMIT 1000`);
  const out = { public: [], preview: [] };
  rows.map((r) => ({ ch: r.ch, rel: String(r.rel || ''), p: parts(r.rel), t: Date.parse(String(r.since).replace(' ', 'T') + 'Z') }))
    .filter((r) => out[r.ch] && r.p && Number.isFinite(r.t)).sort((a, b) => a.t - b.t)
    .forEach((r) => { const l = out[r.ch], last = l[l.length - 1]; if (!last || newer(r.p, last.p)) l.push(r); });
  return out;
}

/* The number alone, and nothing else a report may hold in that field. */
const plain = (rel) => (typeof rel === 'string' && (/\d{1,3}\.\d{1,3}\.\d{1,3}(?:-rc\d{1,3})?/.exec(rel) || [])[0]) || '';
/* The report's version in words; '' when neither the report nor the rows can say. */
export function versionOf(bundle, site, ms, versions) {
  const own = plain(bundle && bundle.release);
  if (own) return own;
  const hit = ((versions && versions[CHANNEL_OF[site]]) || []).filter((v) => v.t <= ms).pop();
  return hit ? 'about ' + plain(hit.rel) : '';
}
export const reportMs = (key) => parseInt((String(key).split('/')[2] || '').split('-')[0], 36);
