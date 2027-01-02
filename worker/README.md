# Usage-data receiver

The server half of "what do people actually do in the sim". Deployed **separately from
the site** — the site is Cloudflare Pages, this is a Worker.

The client is `site/telemetry.js`; read the invariants at the top of that file first.
Between them they make the promises on `privacy.html`. **If you change what is kept
here, change that page in the same commit.**

---

## Setup, once

```bash
cd worker
npm i -g wrangler        # if you do not have it
wrangler login

wrangler r2 bucket create reactor-dynamics-bundles
wrangler deploy
```

The Analytics Engine dataset and the rate-limit namespace are created on first use —
there is nothing to provision for either.

Then set a **lifecycle rule** on the bucket so recordings expire. 90 days matches the
three months Analytics Engine keeps events, so the two halves of the data age out
together:

```bash
wrangler r2 bucket lifecycle add reactor-dynamics-bundles \
  --name expire-bundles --prefix bundles/ --expire-days 90
```

Finally, point the site at it. In the **Pages** project (not this Worker), add a build
environment variable:

```
RD_TELEMETRY_ENDPOINT = https://reactor-dynamics-telemetry.<your-subdomain>.workers.dev
```

`site/stamp_version.js` stamps it into `site/telemetry_endpoint.js` at build. **Until
that variable is set, the whole feature is dormant**: the consent prompt never opens,
the in-sim report form stays hidden, and nothing is collected. That is deliberate —
the safe state is the one that needs no action.

---

## Shipping a change — and proving it shipped

```bash
env -u CLOUDFLARE_API_TOKEN npx wrangler deploy \
  --config ~/dev/Reactor_Dynamics/worker/wrangler.toml
node tools/verify_worker_deploy.js             # exit 0 = live is at or ahead of worker/src
```

**Name the config by absolute path; do not rely on being in this directory.** Run from the repo
root, `wrangler deploy` finds the **Pages** project instead, warns that it has, **auto-answers the
confirmation "yes"** in any non-interactive shell, and invents a Worker name from the directory —
measured 2026-08-31, `eactor--ynamics`. Only the missing entry-point stopped it there; a root that
happened to carry a Wrangler config would have deployed something.

`env -u` is not decoration. `CLOUDFLARE_API_TOKEN` is an Account-Analytics-Read token and
wrangler prefers it to its OAuth session, then finds it has no Workers permission at all.

**Nothing in the repo build deploys this Worker, and no gate could see that it was stale.**
`test/run_dashboard_time.js` went green on 2026-08-17 and stayed green while the fix it covers
sat undeployed for fifteen days — the live dashboard kept rounding every traffic figure to the
nearest 10 for four hours a night, the issue was closed `status-work-complete`, and the owner
reported the same symptom a second time on 2026-08-31. A green suite proves the source; only
`tools/verify_worker_deploy.js` proves the deployment. **Run it after any `worker/` change, and
before a release.** It exits 2 when it cannot read the deployment at all — an unknown is not a
pass.

---

## Checking it works

The client is gated (`test/run_telemetry.js`, 103 checks — read the count off the runner,
not off this line, which said 50 for a gate that had reached 84) but **nothing in this repo can
test the server**. Treat the first deploy as a test:

```bash
# an event batch — expect 204
curl -i -X POST "$EP" -H 'Origin: https://reactordynamics.com' \
  -d '{"v":1,"session":"test","channel":"dev","release":"Alpha 1.3.0",
       "events":[{"e":"session_start","p":{"plant":"pwr","initial_state":"cold_shutdown"}}]}'

# a bundle — expect {"ok":true,"id":"..."}
echo '{"kind":"test"}' | gzip | curl -i -X POST "$EP?kind=bundle" \
  -H 'Origin: https://reactordynamics.com' -H 'Content-Type: application/json' \
  -H 'Content-Encoding: gzip' --data-binary @-

# the size cap — expect 413
head -c 3000000 /dev/zero | curl -s -o /dev/null -w '%{http_code}\n' \
  -X POST "$EP?kind=bundle" -H 'Origin: https://reactordynamics.com' --data-binary @-

# EVERY ORIGIN IN ALLOWED_ORIGINS, not just the live one — expect 204 from each.
# An empty `events` array writes NOTHING, so this is safe to run against production.
for O in https://reactordynamics.com https://www.reactordynamics.com \
         https://develop.reactor-dynamics.pages.dev; do
  printf '%s -> ' "$O"
  curl -s -o /dev/null -w '%{http_code}\n' -X POST "$EP" \
    -H "Origin: $O" -H 'Content-Type: application/json' -d '{"events":[]}'
done
```

**Run that loop over the WHOLE list, every time.** Until 2026-08-09 every smoke test above
used the live origin only — the one that was always going to work — so nobody exercised the
test site, whose entry named `dev.reactordynamics.com`, a subdomain that was planned during
the Cloudflare migration and never created. Measured then: the test-site origin got
`403 origin not allowed` while the live one got `204`, and the preflight handed the test site
`Access-Control-Allow-Origin: https://reactordynamics.com`, so a browser blocked the response
regardless of status. Every bug report and event from the test site had been discarded
silently — and a checklist that only tests the passing case cannot see that, ever. (#413)

Then open the sim, answer **yes**, run a startup, close the tab, and check a row arrived.
A browser exercises the CORS preflight that curl above does not.

---

## The ops dashboard

`GET /dashboard` — a viewer behind a password form and an HttpOnly session cookie, rather
than the CORS origin check the ingestion routes use. Views:

| | |
|---|---|
| `/dashboard` | **Overview** — visits over time, new and returning over time (`&days=7, 30, 90 or all`; `src/charts.js`, `src/daily.js`), and the last seven full Eastern days against the seven before: played, came back, finished by part, top countries and referrers, the step people quit at, new feedback, whether data is arriving. `src/home.js`; walkthrough names in `src/names.js`. Repeats the Walkthroughs page's "What got worse", over the last 30 days, only when there is something to say |
| `?view=walkthroughs` | **Walkthroughs** — rewinds, check-offs, scenario rows and lesson parts in folds (`src/details.js`); what got worse in the newest version, finish rate by version, step-by-step loss and time; scenarios and lessons by version below. The newest version (by number) against all earlier ones in the range together, by exact tests that share one bar, so that a page with nothing wrong warns less than 1 time in 10. `src/walkthroughs.js`, `src/odds.js` (`test/run_dashboard_odds.js`) |
| `?view=reports` | **Feedback** — bug reports newest first, then reports per day, ratings and form use over the range. Reports of BOTH sites, always, each with its site and version; `&only=public` or `&only=test` is this page's own filter. Ratings and form use are numbers and count one site; “about” is worked out from the day (`src/report_site.js`). Reports expire after 90 days: an older day is a gap. `src/dashboard.js`, `src/feedback.js` |
| `?view=analytics` | **Visitors** — visits and page views per day, new against returning, countries, referrers, pages, devices, browsers; closed days from the daily store, today live. `src/analytics.js` |
| `?view=health` | **Health** — is data arriving, days without data, refused requests, page speed by Google's limits, slowest pages by the 75th percentile with at least 10 measurements (fixed windows, no range). `src/health.js` |
| `?view=sessions` | **Visits one by one** — visits per day, what they did, then one card a visit: when, how long, where from, what they did in words, how it ended. One read takes every visit of the range, so sorting and filters (`&sort= did= country= device= ref= scram= v=`) are over all of them, 50 a page. `?view=session&sid=` is one visit: a time line, with every row in a fold. 3 reads. `src/sessions.js` |
| `?view=usage` | **Playing** — visits that played and the middle visit length per day, then four questions: how do they start, what do they use, how long do they stay, what goes wrong. All versions unless one is picked (listed by most recent event, never by the version string). 16 reads, side by side. A mode, a grid connection or a trip that came with a loaded, reset or rewound plant is not counted (`src/states.js`). `src/usage.js`, names in `src/controls.js` |
| `?view=pending` | **Pending** — decisions waiting on the owner and reports on work not built yet (`&report=<id>`), with **Leave a note** boxes. Content is in R2 under `pending/` (the expiry rule is on `bundles/` only), uploaded from a folder outside the repo: `node tools/push_pending.js <folder> [--dry-run]` (format in that file's header). Notes are read with `env -u CLOUDFLARE_API_TOKEN node tools/read_pending_notes.js [--mark-read]`. `src/pending.js` |
| `?view=features` | **Features** — what the live sim gates, and the control that changes it. `src/features.js` |

**One range for every page** (`src/range.js`, 2026-12-23): `&days=7, 30, 90 or all`, or `&from=&to=`, in whole Eastern days;
the menu carries it. `readRange` reads it, `rangeBar` draws the control, `attempt` gives a read its own 8 s limit.
**The public site only, except feedback** (owner, 2027-01-01: "It should exclude results from the dev site except for feedback."; `siteBar` and `readSite` in
`src/render.js`, `channelSql` in `src/report_site.js`). Every page counts the public site and says so; `&site=test` shows the test site alone, carried like the
range. The two are never added together, and a query that names no site gets the public one. Both at once: the reports on Feedback and on the
Overview, and on Health the nightly job and the refused requests, which say so. Simulator rows are split by `blob2` (`public`, `preview`), reports by
their stamped Origin.

**Old days are split too; nothing stored is changed.**

| Where | How it is split | Since |
|---|---|---|
| Event rows (Analytics Engine, 90 days) | `blob2`, on every row since the first receiver of 2026-08-07 | every day still kept |
| `usage_daily` | its column `channel`; `usageTotals` reads `public` unless another is named | 2026-09-01, its first day |
| `own_traffic_daily` | its column `channel`; no page reads it yet | 2026-09-20, its first day |
| `players_daily` | NO column: only the public site was ever written to it, so there is nothing to take out and no history of the test site | its first day |
| `traffic_daily` and Cloudflare's live counts | NO column and no filter on the host: the query names the site tag alone. Measured 2026-09-21: one host, `reactordynamics.com`. A second host is noted by the nightly job (`host-collision:`) and Health then warns | cannot be split; public as far as measured |

Rows with no mark, or a made-up one, are on neither side; every page says that they are left out, and Health says how many visits that is.

`&days=14` and other old addresses still open; more than 90 days opens as All. Page, browser and system names in plain words: `src/names.js`.

**No secret goes in the URL.** The bookmark is the clean path; the address bar, browser
history and any pasted link carry nothing. That was not true before 2026-09-18: the token
was a query parameter on every internal link, so the bookmark *was* the credential.

**TWO Worker secrets** (never a repo file, never RD_Ops — that directory syncs off-site and
is deliberately secret-free):

```bash
cd worker
wrangler secret put DASHBOARD_PASSWORD   # what you type, once per device
wrangler secret put DASHBOARD_HMAC_KEY   # signs the session cookie; 32+ random chars
```

**Rotating `DASHBOARD_HMAC_KEY` is the revoke-all-devices switch** — it invalidates every
outstanding cookie. There is no other way to log out a lost phone.

**`DASHBOARD_TOKEN` IS GONE** (2026-09-20). The two-stage cutover this section used to
describe is finished: `LEGACY_TOKEN_EXCHANGE` is deleted from `src/dashboard.js`, nothing
reads `env.DASHBOARD_TOKEN`, and the secret itself was deleted from the Worker. It went a
week before its own deadline for a measured reason — it was the ONE credential check here
with **no rate limit**: a wrong password burns 1 of 5 per minute through `LOGIN_LIMITER`, a
wrong token cost nothing and could be guessed indefinitely. The migration it existed for
had already happened. `run_dashboard_auth.js` now asserts the inverse — that `?token=` is
ignored, and that a right and a wrong token return byte-identical responses, since the old
exchange answered them differently and that difference was an oracle. **Do not reintroduce
a bearer token in a URL.**

The analytics view needs a **second** secret, because the `EVENTS` binding is write-only —
**a Worker cannot read its own Analytics Engine dataset through the binding.** Both the SQL
API and the RUM GraphQL API are read over HTTPS with an account token (Account Analytics /
Read — the same one `tools/site_report.js` uses):

```bash
wrangler secret put CF_ANALYTICS_TOKEN
```

Without it the analytics view still loads and says which secret is missing, rather than
rendering an empty page that looks like zero traffic. The bug-report view does not need it.

**The session view still cannot answer "they never pressed X."** Its limits are in the
header of `src/sessions.js`: the rows are **sampled** (measured 2026-08-10: `command`
stored 42 raw against 64 estimated — a third of the presses are not there), a session is
a **tab** rather than a sitting (one live session spans 14:02 to 00:36 the next day;
`session_end` is missing for half of them), and **-1 is "not reported", never a zero**.
The complete record of one session exists only where somebody filed a bug report — that
bundle carries every command with its own timestamp.

**Ordering within a batch is solved** as of 2026-08-10. Each event carries `t_page`, and
the view sorts by the batch write time first and the client stamp within it. Verified in
a real browser against the preview site: six events sharing one write time of 03:11:51,
ordered 0:01 / 0:01 / 0:01 / 0:05 / 0:06 / 0:06. `t_page` resets on reload while the
session id survives one, so a **drop** in it is a positive detection of a page reload and
the view draws a band there rather than letting a backwards clock read as noise.

### Analytics Engine SQL, the parts that bite

All of these fail at **422** rather than degrading, and two of them produce the *same*
message from different causes:

- **No subqueries** (`unsupported expression type`).
- **`max()` refuses a String column** (`cannot use the String type as argument 1`), and
  there is no `any()`/`argMax()`. String columns come from a second query keyed on the
  event that carries them, never from an aggregate.
- **Columns are typed PER RESULT SET.** If no row matching the WHERE clause carries
  `double6`, naming it at all is `unable to find type of column` — so a session made
  entirely of pre-column rows cannot mention the new columns. Ask first whether any
  qualifying row exists; a try/catch would swallow every other 422 with it.
- **`ORDER BY` resolves against the SELECT PROJECTION**, not the table. `ORDER BY double6`
  is a 422 on the same query whose SELECT reads `double6 AS t_sess` — the projection is
  called `t_sess`. Same message for `ORDER BY timestamp` the moment `timestamp` leaves
  the SELECT list, which is what pinned the rule down.
- **`timestamp >= '<string>'`** is a 422; the `toDateTime()` cast is required.

### Feature flags: the dashboard sets them, the BUILD applies them

`GET /flags-stages` (open, unauthenticated) returns the queued stages;
`site/stamp_version.js` fetches it at build and freezes the result into the generated
`site/channel.js` as `RD_FLAG_STAGES`, which `site/flags.js` reads in place of its own
literals. Writes are a form POST to the dashboard behind the session cookie — `SameSite=Lax`
is what stops a foreign site submitting it, which is why the cookie must never become
`SameSite=None`.

**A change is queued, not live — it ships on the next deploy of `main`.** That is a
consequence of the offline promise, not an oversight: the sim must load nothing at
runtime (`test/run_portable.js`), which is the only reason the emailable single-file
build works, and the offline download could not honour a runtime value anyway.

The read is open because a stage is **not a secret** — every one ships inside `flags.js`
to every visitor — so gating it would protect nothing while forcing a token into the
Pages build environment.

**`free_play` and `manual` cannot be set below `public`**, refused by the dashboard *and*
ignored by `flags.js`. `run_flags.js` already forbids it in source; a remote control able
to do what the gate forbids would make that gate decorative.

**Not active until `RD_FLAGS_ENDPOINT` is set in the Pages build environment.** Unset,
the stamper writes an empty map and records `RD_FLAG_SOURCE = "none"` — today's exact
behaviour. A failed fetch is the same fallback but records `"fallback"` and warns in the
build log, because a deploy that silently discarded a queued change would be worse than
one that says it did.

### A row older than a column reads back as 0, not -1

The receiver writes `-1` for "this client had no opinion". That cannot help with a row
written *before* the column existed: a short `doubles` array reads back as **0**, exactly
like a genuine "not blocked". Measured — Alpha 1.5.1 rows report `min(double7) = 0` and
`max(double5) = 0`. So every query over a new column needs **both** `>= 0` **and**
`timestamp >= COLUMNS_SINCE` (`src/cfapi.js`), and that constant has a real expiry:
three-month retention means it can be deleted once nothing older than 2026-11-11 survives.

**NINE COLUMNS WERE APPENDED ON 2026-09-20-21** and the map in `src/index.js` is the
authority — POSITION IS THE SCHEMA, so append, never insert or reuse. `blobs[8..14]` are
`ref_host`, `ref_kind`, `country`, `bot_kind`, `device`, `browser`, `os`; `doubles[10..11]`
are `bot` and `count`. All are derived AT THE WORKER from the request, not sent by the
client, except `ref_host`, which the client sends as a bare host and the receiver re-cuts
anyway (the endpoint is open, so the client's cut is not what the promise rests on).

Two of them need care when querying:

- **`ref_kind` distinguishes `unknown` from `direct`.** Absent field means the client never
  reported one; `direct` means the browser reported no referrer. Conflating them would have
  recorded the entire pre-field site as typed-in traffic — a wrong number, not a missing
  one, and unrecoverable afterwards.
- **`count` is presses in a COALESCED RUN.** Repeats of one command inside 250 ms collapse
  into a single row carrying the count, because the controls in question are number boxes
  with arrows: the count is user EFFORT, not pointer noise. A differing `blocked` always
  breaks a run, so a refusal is never folded into accepted presses.

`ref_kind` and `device` are each never empty on a row this Worker wrote, which is what lets
`rollup.js` tell a pre-column row from a real one without consulting a clock. It requires
BOTH, because the two commits deployed separately and a row can carry the first without the
second.

**The two sampling conventions are opposite** and the header of `src/analytics.js` is the
long version: Analytics Engine `count()` undercounts (use `sum(_sample_interval)`), RUM
`count` is already sample-adjusted (never multiply it), and a window over 7 days is answered
from a coarser tier — measured on the live account, 7d reads an exact 29 pageloads where 30d
reads 40, rounded to the nearest 10. Every RUM row carries the interval it was answered at
and the page warns when the window crossed the seam.

If wrangler auths via a scoped `CLOUDFLARE_API_TOKEN` in the environment (Analytics-read
only, per `RD_Ops/runbook.md`), that token lacks permission to write Worker secrets —
unset it for this one command so wrangler falls back to its own OAuth login:
`env -u CLOUDFLARE_API_TOKEN wrangler secret put DASHBOARD_PASSWORD`.

Bookmark `https://reactor-dynamics-telemetry.<subdomain>.workers.dev/dashboard` — no
secret in it. You are asked for the password once per device and the cookie lasts 30 days.
Changing the password is `secret put` again followed by `wrangler deploy`; that does not
sign anyone out, because existing cookies are signed with `DASHBOARD_HMAC_KEY` — rotate
that instead when you want every device logged out.

### Bug reports

```bash
node tools/fetch_bug_reports.js            # list every report, newest first
node tools/fetch_bug_reports.js --latest   # download the newest and summarise it
```

**Do not reach for `wrangler r2 object …` here.** There is no CLI way to LIST an R2
bucket — `r2 object` has only `get`/`put`/`delete`, and a key is `<base36 ms>-<8 random
chars>`, so `get` has nothing to be pointed at. This file and `RD_Ops/runbook.md` both
documented a `wrangler r2 object list` that has never existed, which is how the first real
report arrived with no way to read it (2026-08-10). `tools/fetch_bug_reports.js` runs a
throwaway reader Worker under `wrangler dev --remote` instead; its header explains why that
is the only route that needs no new credential.

The bundle is the same structure the Dev tab downloads — `manifest`, `timeseries`, `events`,
`commands`, `performance`, `snapshot_end` — but WRAPPED for the wire: the stored object is
`{v, kind, note, bundle}`, so all of that sits under `.bundle` and the reporter's typed
`note` is at the top (`site/telemetry.js:248`).

**`timeseries` is COLUMNAR from schema 1.1** — `{fields, t, accel, v[], lo[], hi[]}`, one
inner array per field, with `lo`/`hi` the min/max over each sample's interval. Schema 1.0 was
an array of row objects with `true_<field>` keys, ONE POINT SAMPLE PER BROADCAST and no
extremes, under a manifest that always claimed `sample_hz: 1` — so a bundle from a
fast-forwarded session had 180 s between rows and a whole LOCA could fall between two of them
(#432). There is no `sample_hz` any more and no scalar replaced it: the grid moves with
acceleration inside one session, so the row timestamps are the only honest answer, and
`manifest.sampling` declares just the floor and the source. `tools/fetch_bug_reports.js`
reads both versions and prints the derived rate.

### The questions this was built to answer

Query Analytics Engine over the SQL API. `blob1` is the event name — the column map
is documented in `src/index.js` and is **append-only**, because position is the schema.

**Where do people stop?** The single most useful query here.

```sql
SELECT blob5 AS last_panel, COUNT() AS sessions, AVG(double1) AS median_seconds
FROM reactor_dynamics_usage
WHERE blob1 = 'session_end' AND timestamp > NOW() - INTERVAL '30' DAY
GROUP BY last_panel ORDER BY sessions DESC
```

**How far through a startup do they get?** Mode 5 → 3 → 2 → 1. A cliff between two
modes is a part of the plant that is too hard, stated as a number.

```sql
SELECT double3 AS mode, COUNT(DISTINCT blob4) AS sessions_reaching
FROM reactor_dynamics_usage
WHERE blob1 = 'plant_mode' GROUP BY mode ORDER BY mode DESC
```

**Which controls does nobody touch?** Compare against the board: a control with zero
rows is either undiscoverable or pointless, and the two need different fixes.

```sql
SELECT blob5 AS action, COUNT() AS uses, COUNT(DISTINCT blob4) AS sessions
FROM reactor_dynamics_usage
WHERE blob1 = 'command' GROUP BY action ORDER BY uses ASC
```

**Do missions get finished?**

```sql
SELECT blob5 AS mission,
       countIf(blob1 = 'mission_start')    AS started,
       countIf(blob1 = 'mission_complete') AS completed,
       countIf(blob1 = 'mission_abandon')  AS abandoned
FROM reactor_dynamics_usage
WHERE blob1 LIKE 'mission_%' GROUP BY mission ORDER BY started DESC
```

---

## What it stores, and what throttles it

**Five D1 tables**, all created by `src/rollup.js`'s `ensureSchema` on first run — there is
no migration step, so `CREATE TABLE IF NOT EXISTS` CANNOT add a column to a table that
already exists. Adding one to a primary key means a rebuild; `migrateOwnTraffic` is the
worked example (it probes for the new columns and drops only when they are absent, so it is
a no-op once migrated).

| table | what |
|---|---|
| `traffic_daily` | The **Cloudflare-derived** series: one row per Eastern day × dimension tuple, mirrored nightly from RUM while it is still inside Cloudflare's 7-day exact window. Two years' retention, pruned by the job. |
| `own_traffic_daily` | **Our own** beacon's equivalent (2026-09-20). A SEPARATE table on purpose: `traffic_daily` has to stay comparable with itself. **Authority has not moved** — the dashboard still reports the Cloudflare numbers, and the two run side by side until a comparison decides. Expect ours to read HIGHER once the site ships the client half, because content blockers block Cloudflare's injected beacon and not a request to our own domain. That rise is the block rate becoming visible, not new traffic. |
| `usage_daily` | In-sim usage, rolled from Analytics Engine. |
| `players_daily` | Daily counts of marks passed, and of first and returning visits by country, device, browser and so on (1.12.5). Two years. See *Players who come back*. |
| `rollup_runs` | One row per nightly run, with a `note` on failure. **Read by the analytics page's pipeline-health line**, which warns on a stale tail, a bad note or a gap — and renders nothing when healthy. An unrecognised note warns by default. |

**`traffic_daily`'s key omits `requestHost`.** Two Cloudflare groups differing only by host
collapse onto one primary key and `INSERT OR REPLACE` keeps the last. Measured 2026-09-21:
one host, zero collisions, so it is LATENT — and a key migration on the only exact history
we hold is not worth the risk. The run NOTES a second host if one ever appears, which the
pipeline-health line then surfaces.

**Three rate limiters, three namespaces, three budgets** — sized separately because their
costs differ by orders of magnitude:

| binding | ns | limit | why |
|---|---|---|---|
| `LIMITER` | 1001 | 300 / 60s | Event ingest. The client batches every 60 s, so a session is ~1 request/minute: this covers ~300 concurrent users behind ONE address. It used to be 60 — one person's budget — which for an educational sim silently lost a whole classroom behind a NAT. |
| `BUNDLE_LIMITER` | 1003 | 5 / 60s | Bug-report uploads. A report is one human POST of up to 2 MB into R2; it used to share the ingest budget, so an upload cost the same as a tiny event batch. |
| `LOGIN_LIMITER` | 1002 | 5 / 60s | Dashboard password, charged by EVERY attempt and checked before the password is compared (2026-12-15): four sign-ins plus a typo per minute; an IP over budget has no guess compared. |

**None of these is the cost protection** and the config says so: the Workers daily ceiling
(100,000/day on the free plan) and, on paid, the bill are. A limiter's job is to stop one
address burning the day.

**A throttle is recorded, because the client cannot tell you about one.** `flush()` in
`site/telemetry.js` splices its queue out BEFORE sending, posts `mode: 'no-cors'`, and never
reads the response — so a 429 discards those events permanently and silently. The Worker
writes a `rate_limited` row (never the IP) and the analytics page says the telemetry was
dropped, not delayed.

## Players who come back (1.12.5, 2026-12-31)

**Order of going live. The Worker first, then the site.**

1. Deploy the Worker (command at the top of this file), then `node tools/verify_worker_deploy.js`.
2. Release 1.12.5 (site and simulator, `privacy.html` with it).

The new Worker takes an old simulator: its rows say "not reported" (-1, or an empty text). The old Worker takes the
new simulator too but throws the counters away, and **a browser says `new` and each mark only once**, so every player
who came between a site release and a late Worker deployment would be missing for good. The nightly job makes
`players_daily` on its first run; nothing has to be created by hand.

**What the browser sends** (`site/telemetry.js`, THE PLAY COUNTERS; columns in `src/index.js`):

| property | on | column | what |
|---|---|---|---|
| `days_played` | start | `double18` | days this browser used the simulator, today included, at most 365 |
| `minutes_played` / `active_minutes` | start / end | `double19` | start: active minutes before this visit, at most 60,000. End: of this visit |
| `first_kind` | start | `blob16` | `none`, `walkthrough`, `scenario`, `free_play`, or `earlier`: here before the count began |
| `walkthroughs_done` | start | `blob17` | walkthroughs finished so far |
| `passed` | both | `blob18` | marks passed since the last report: `new`, `d2 d3 d5 d10 d20 d30`, `t10 t30 t60 t180 t600`, joined with `.` |

**Count players by adding up marks, never by linking visits.** A mark whose report was lost is missing, so the counts
are a little low. The store samples, so marks and visits are sums of `_sample_interval`; with any above 1 the page says
how much of the count comes from such reports, players and visits apart (rows `sampled` and `sampled_reports`), and the nightly run notes `players-sampled:N`. The marks are written in the client and in `src/players.js`; `test/run_players.js` keeps them equal.

`players_daily` (D1) holds one row per day, kind and value, never one per player. A row `read` marks a day as done;
the nightly job makes up for days without one, oldest first, 7 a night, while the rows are kept (`players-refilled:N`). The page reads it only for days
older than the 90 the rows are kept. The table of the most time played needs the rows, so it covers 90 days, and
putting visits together there is a guess: the page says so. Public site only; the test site's visits are left out.

Two blobs and one double are left in Analytics Engine's 20 and 20.

## Two things that will bite

**Position is the schema.** Analytics Engine has none, and Cloudflare's docs require
values "in consistent order across all writes". Adding a field means taking the next
free slot. Reordering or reusing one silently mixes old and new rows in every query
already written — no migration, no error, just numbers that quietly stop meaning what
they say.

**A bundle is not an event.** Session recordings are 63 KB–504 KB gzipped; the
Analytics Engine blob cap is 16 KB per data point, which a 30-minute session exceeds
by 44×. That is why there are two stores, and why they must not be merged for tidiness.
