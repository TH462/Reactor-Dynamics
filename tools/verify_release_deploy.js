/* verify_release_deploy.js — IS THE RELEASED COMMIT ACTUALLY LIVE?
 *
 *   node tools/verify_release_deploy.js            # checks origin/main, freshly fetched
 *   node tools/verify_release_deploy.js <sha>      # explicit argument always wins
 *
 * Exit 0 = a successful PRODUCTION deployment of that commit exists on Cloudflare Pages,
 * the host that serves the site. Exit 1 = it does not, or could not be established.
 * Never guesses.
 *
 * ---------------------------------------------------------------- why this is a script
 * The rule ("a release is not done until a Production deployment exists") has existed
 * since Alpha 1.0.0 shipped without going live — main was correct, the tag was correct,
 * CI was green, and the only deployment Vercel made for that commit was a Preview. The
 * production domain served the previous release for half an hour and nothing said so.
 *
 * The rule was written as prose plus a command to paste, and it has now failed SIX ways.
 * Five of them were in this file; all six are recorded because the shapes recur:
 *
 *   1. CLAUDE.md wrote the command as `?sha=<SHA>`. The GitHub API needs the FULL
 *      40-character sha — `?sha=c918667` returns ZERO deployments for a commit that has
 *      two. An empty result is indistinguishable from "production is missing", and the
 *      documented remedy for that is to go promote a deployment by hand. A false alarm
 *      whose fix is an unnecessary intervention.
 *
 *   2. It only knew Vercel, so after the move to Cloudflare Pages it returned nothing on
 *      every release — and the procedure read nothing as failure, for ever.
 *
 *   3. The Cloudflare half, added to fix (2), read API field names (`d.environment`,
 *      `d.deployment_trigger.metadata.commit_hash`) against wrangler's TABLE output. Every
 *      lookup was `undefined`, so it could never PASS. It surfaced only because the two
 *      hosts disagreed about a release known to be good.
 *
 *   4. The Vercel half could never FAIL: it filtered on `environment` and never read the
 *      build OUTCOME. A deployment resource is created when the build is REQUESTED and
 *      keeps `environment: "Production"` whatever happens next. Measured on Alpha 1.5.1,
 *      it reported PRODUCTION for a deployment whose only status was
 *      `failure — "Deployment was blocked"`.
 *
 *   5. It read wrangler's OAuth in a comment and the ENVIRONMENT in practice. Wrangler
 *      prefers `CLOUDFLARE_API_TOKEN` over its stored OAuth whenever that variable exists,
 *      and the token this project keeps there is the ANALYTICS ENGINE token from the ops
 *      runbook — no Pages permission. Measured on Alpha 1.6.1, same shell, one variable
 *      apart: with the variable set, `Authentication error [code: 10000]` and a yellow
 *      "could not query" line; with `env -u CLOUDFLARE_API_TOKEN`, PRODUCTION found.
 *      Same shape as (2) and (4): the check had no reachable state in which it could say
 *      NOT LIVE and mean it, for every agent who had followed the telemetry setup. #494.
 *
 *   6. With no argument it defaulted to LOCAL HEAD — and the §5b procedure runs this check
 *      at the one moment HEAD is guaranteed to be the wrong commit. §5b confirms production
 *      BEFORE fast-forwarding `develop` (the fix for (1) above's ancestor incident), which
 *      means at check time `develop` is still checked out, sitting on the RELEASE COMMIT,
 *      while Cloudflare Pages built `main`'s MERGE COMMIT one commit later. Measured live,
 *      Alpha 1.7.4, 2026-09-15: release commit `58edbefe` (local HEAD, what the tool
 *      checked) reported NOT LIVE; merge commit `42a7490c` (what Cloudflare actually built
 *      and the site served) reported LIVE, given explicitly. The site was correct the whole
 *      time. Worse than an ordinary false negative: the file's OWN printed remedy for a
 *      missing deploy is "wait, it may still be building" — which never clears, because the
 *      sha is simply wrong — immediately followed by "do NOT push develop to retrigger it,
 *      that is the suspected cause of the (1)-class failure". The guard rail pointed at the
 *      cliff. #763. Fixed: default to `origin/main`, freshly fetched, never local HEAD — see
 *      `resolveSha()` below, and its self-test rows.
 *
 * (3) and (4) are the same bug mirrored, and the pair is the lesson: a verifier with no
 * true-positive on record is not a verifier, and neither is one with no true-negative.
 * Exercise BOTH directions against real data before believing either.
 *
 * -------------------------------------------------------- one host, deliberately (2026-08-10)
 * The Vercel half is GONE. The owner disconnected Vercel's GitHub integration once the
 * Cloudflare cutover settled, so no `vercel[bot]` deployment record is created for any new
 * commit — verified before removing the code: `develop`'s tip had ZERO deployment records
 * where every earlier tip had one, and Vercel's own `latestDeployment` had stopped moving.
 * Keeping a branch that can only ever say "nothing here" would be the (2) failure again,
 * pointed at the other host. The Vercel project itself survives a while as the two-DNS-record
 * rollback; that does not need this check, because a rollback serves the LAST GOOD build
 * rather than the one being released.
 *
 * ------------------------------------------------------------------- what it does NOT do
 * It does not check that the deployed bytes are correct, that the site renders, or that
 * the version strings agree — `run_release.js` covers the bookkeeping and nothing covers
 * the rendering. It answers exactly one question: did a production deployment of THIS
 * commit happen. That is the question that was silently answered "no" once.
 */
'use strict';
const cp = require('child_process');
const https = require('https');
const G = '\x1b[32m', R = '\x1b[31m', Y = '\x1b[33m', B = '\x1b[1m', D = '\x1b[2m', X = '\x1b[0m';

const PROJECT = 'reactor-dynamics';          // Cloudflare Pages project
const SITE = 'https://reactordynamics.com';  // the production domain

function run(cmd, args, env, timeoutMs) {
  const r = cp.spawnSync(cmd, args, {
    encoding: 'utf8', shell: process.platform === 'win32', env: env || process.env,
    timeout: timeoutMs,
  });
  return { ok: r.status === 0, out: (r.stdout || '').trim(), err: (r.stderr || '').trim() };
}

// The message this returns is the ONLY thing that tells the next reader whether "could not
// query" means an expired login, a wrong-scope token, or Cloudflare being down — and
// "could not query" is defined here as not-a-failure, so a useless message is how a real
// outage gets waved through. Two things a stderr scan for /error/ misses, both measured:
// wrangler prints part of the diagnosis on STDOUT, and its actual API failures carry no
// such word at all — the real line is `- Invalid format for Authorization header
// [code: 6111]`. So take a `[code: NNNN]` line first, and fall back to the word.
function firstError(r) {
  const lines = ((r.err || '') + '\n' + (r.out || '')).split('\n')
    .map((l) => l.replace(/\x1b\[[0-9;]*m/g, '').replace(/^[\s-]+/, '').trim())
    .filter(Boolean);
  return lines.filter((l) => /\[code: \d+\]/.test(l))[0] ||
    lines.filter((l) => /error/i.test(l))[0] ||
    'wrangler not authenticated?';
}

// CREDENTIAL variables wrangler will use INSTEAD of its stored OAuth if they are present.
// `CLOUDFLARE_ACCOUNT_ID` is deliberately NOT here: it is a disambiguator, not a credential,
// and dropping it would make a multi-account OAuth session ambiguous in non-interactive mode.
const CREDENTIAL_VARS = ['CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_API_KEY', 'CLOUDFLARE_EMAIL',
  'CF_API_TOKEN', 'CF_API_KEY', 'CF_EMAIL'];

// CI=1 forces wrangler non-interactive: with no credentials at all it must ERROR rather than
// wait on a login prompt this script would never answer.
function wranglerEnv(keepCredentials) {
  const e = Object.assign({}, process.env, { CI: '1' });
  if (!keepCredentials) CREDENTIAL_VARS.forEach((k) => { delete e[k]; });
  return e;
}

// -------------------------------------------------------------------------------- --self-test
// `node tools/verify_release_deploy.js --self-test` — no network, no wrangler, no Cloudflare.
//
// SIX recorded failures, and every one was found by a person running this at a release, which is
// the worst place to discover it. Five of the six were decision logic or parsing, and both of
// those are pure functions of their input, so they can be pinned. What CANNOT be pinned here is
// whether wrangler's output shape or the site's stamp format have MOVED — that is what failure
// (3) was, and the fixtures below are copies of real output taken on 2026-08-19, so they will go
// stale silently. Read this as "the logic still does what it was proved to do", never as "the
// check still works". Only a real release proves the second one.
if (process.argv.includes('--self-test')) selfTest();

function selfTest() {
  let pass = 0; const fails = [];
  function ok(name, cond, detail) {
    if (cond) { pass++; console.log(G + '  ✓' + X + ' ' + name); }
    else { fails.push(name); console.log(R + '  ✗' + X + ' ' + name + (detail ? D + '  ' + detail + X : '')); }
  }

  console.log(B + '\n════════ RELEASE DEPLOY CHECK — SELF TEST ════════' + X);

  // ---- the verdict table. Every combination, so neither direction can go missing.
  console.log(D + '\n  decide(record, served)' + X);
  const T = [
    ['record + serving          → LIVE',            'cloudflare', true,  0],
    ['NO record + serving       → LIVE   (#494)',   '',           true,  0],
    ['record + serving OTHER    → NOT LIVE (1.0.0)', 'cloudflare', false, 1],
    ['NO record + serving OTHER → NOT LIVE',        '',           false, 1],
    ['record + origin unread    → LIVE, caveated',  'cloudflare', null,  0],
    ['NO record + origin unread → NOT LIVE',        '',           null,  1],
  ];
  T.forEach((row) => {
    const v = decide(row[1], row[2]);
    ok(row[0], v.code === row[3], 'got exit ' + v.code + ', expected ' + row[3]);
  });
  // The two rows above that carry history are not enough on their own — assert the WORDING that
  // makes the caveated pass honest, because a LIVE with no caveat is the failure, not the exit code.
  ok('the unread-origin pass SAYS it is the record, not proof',
    /deployment RECORD/.test(decide('cloudflare', null).note || ''));
  ok('a serving verdict never claims a record it does not have',
    !/deployment exists/.test(decide('', true).headline));

  // ---- wrangler's table shape. Failure (3) was reading API field names against this.
  console.log(D + '\n  matchDeployments(list, short)   fixture: wrangler pages deployment list --json' + X);
  const ROWS = [
    { Id: 'a', Environment: 'Production', Branch: 'main', Source: '8265291',
      Deployment: 'https://1e7d899f.reactor-dynamics.pages.dev', Status: '8 hours ago' },
    { Id: 'b', Environment: 'Production', Branch: 'main', Source: 'bb67a83',
      Deployment: 'https://21a83a5a.reactor-dynamics.pages.dev', Status: 'Failure' },
  ];
  ok('a success row matches on the SHORT sha', matchDeployments(ROWS, '8265291').good.length === 1);
  ok('Status is a relative TIME on success, so success is "not Failure"',
    (matchDeployments(ROWS, '8265291').good[0] || {}).Status === '8 hours ago');
  ok('a Failure row is FOUND but not GOOD', matchDeployments(ROWS, 'bb67a83').forSha.length === 1 &&
    matchDeployments(ROWS, 'bb67a83').good.length === 0);
  ok('an unrelated sha matches nothing', matchDeployments(ROWS, '0000000').forSha.length === 0);
  ok('an empty list is handled, not thrown at', matchDeployments(null, '8265291').good.length === 0);

  // ---- the site stamp. Fixture is the real body served on 2026-08-19.
  console.log(D + '\n  parseVersion(body)             fixture: GET ' + SITE + '/site/version.js' + X);
  const BODY = '/* Generated at deploy by site/stamp_version.js. Repo copy is a placeholder. */\n' +
    'window.RD_VERSION = "alpha · 8265291";\n';
  ok('the released stamp yields the short sha', (parseVersion(BODY) || {}).stamped === '8265291');
  ok('the OFF-CHANNEL stamp yields "dev", and must never match a sha',
    (parseVersion('window.RD_VERSION = "alpha · dev";') || {}).stamped === 'dev');
  ok('the plain stamp since 1.12.0 yields the short sha',
    (parseVersion('window.RD_VERSION = "8265291";') || {}).stamped === '8265291');
  ok('the plain OFF-CHANNEL stamp yields "dev"',
    (parseVersion('window.RD_VERSION = "dev";') || {}).stamped === 'dev');
  ok('a page that is not version.js yields null, not a false match',
    parseVersion('<!doctype html><title>404</title>') === null);

  // ---- the diagnostic message. Failure (5)'s second half: the scan found nothing to say.
  console.log(D + '\n  firstError(r)                  fixtures: real wrangler failures' + X);
  ok('a [code: NNNN] line wins, and loses its leading "- "',
    firstError({ err: '  - Invalid format for Authorization header [code: 6111]\n', out: '' }) ===
      'Invalid format for Authorization header [code: 6111]');
  ok('it reads STDOUT too — wrangler puts part of the diagnosis there',
    /10000/.test(firstError({ err: '', out: 'Getting User settings...\nAuthentication error [code: 10000]' })));
  ok('an ANSI-coloured [ERROR] line with no code is still reported',
    /non-interactive/.test(firstError({ err: '\x1b[31mX [ERROR]\x1b[0m In a non-interactive environment, ...', out: '' })));
  ok('nothing to report falls back to a guess that READS like one',
    firstError({ err: '', out: '' }) === 'wrangler not authenticated?');

  // ---- which sha to check. Failure (6): defaulting to local HEAD at the one moment §5b
  // guarantees it is the wrong commit (#763). No network — every ctx below is fabricated.
  console.log(D + '\n  resolveSha(arg, ctx)           #763 — never silently fall back to HEAD' + X);
  const HEAD = 'aaaa000000000000000000000000000000aaaa';
  const MAIN = 'bbbb111111111111111111111111111111bbbb';
  ok('an explicit argument wins even when origin/main disagrees',
    resolveSha(MAIN, { fetchOk: true, originMain: { ok: true, out: HEAD }, headSha: HEAD }).sha === MAIN);
  ok('explicit-argument source is reported, not confused with the default path',
    resolveSha(MAIN, { fetchOk: null, originMain: null, headSha: HEAD }).source === 'explicit argument');
  ok('no argument defaults to a freshly fetched origin/main, not HEAD',
    resolveSha('', { fetchOk: true, originMain: { ok: true, out: MAIN }, headSha: HEAD }).sha === MAIN);
  ok('the default path is LABELLED origin/main, never silently "HEAD"',
    /origin\/main/.test(resolveSha('', { fetchOk: true, originMain: { ok: true, out: MAIN }, headSha: HEAD }).source));
  ok('resolved-sha-differs-from-HEAD is announced when they diverge (the #763 shape)',
    resolveSha('', { fetchOk: true, originMain: { ok: true, out: MAIN }, headSha: HEAD }).differsFromHead === true);
  ok('no announcement when the resolved sha and HEAD happen to be the same commit',
    resolveSha('', { fetchOk: true, originMain: { ok: true, out: HEAD }, headSha: HEAD }).differsFromHead === false);
  ok('a fetch failure with a usable stale ref still resolves, but is marked stale',
    (function () {
      const r = resolveSha('', { fetchOk: false, originMain: { ok: true, out: MAIN }, headSha: HEAD });
      return r.ok === true && r.sha === MAIN && r.stale === true && /STALE/.test(r.source);
    }()));
  ok('a fetch failure with NO origin/main ref at all refuses to guess rather than falling back to HEAD',
    (function () {
      const r = resolveSha('', { fetchOk: false, originMain: null, headSha: HEAD });
      return r.ok === false && r.sha === null && r.error && !new RegExp(HEAD).test(r.source + r.error);
    }()));
  ok('no origin remote and no fetch attempted (e.g. a bare clone) also refuses, never HEAD',
    (function () {
      const r = resolveSha('', { fetchOk: null, originMain: { ok: false, out: '' }, headSha: HEAD });
      return r.ok === false && r.sha !== HEAD;
    }()));

  console.log('');
  if (fails.length) {
    console.log(B + R + 'SELF TEST: ' + fails.length + ' failed' + X + D + '  ' + (pass + fails.length) + ' checks' + X + '\n');
    process.exit(1);
  }
  console.log(B + G + 'SELF TEST: OK' + X + D + '  ' + pass + ' checks, 0 failed' + X);
  console.log(D + 'OK means the LOGIC still does what it was proved to do on 2026-08-19. It says\n' +
    'nothing about whether wrangler’s output or the site’s stamp format have moved since —\n' +
    'the fixtures here are copies, and copies go stale quietly. Only a release proves that.' + X + '\n');
  process.exit(0);
}

// ---------------------------------------------------------------- which commit are we checking?
// Never local HEAD by default — see failure (6) in the header. `git rev-parse HEAD` is read
// unconditionally (no network) only to power the "differs from HEAD" line below; it never picks
// the sha. When no argument is given, `origin/main` is fetched fresh and used; a fetch failure
// falls back to the last-known `origin/main` ref and SAYS it may be stale, and only when even
// that ref does not exist does the script refuse to guess and exit.
const explicitArg = process.argv[2] || '';
const headSha = (run('git', ['rev-parse', 'HEAD']).out || '').trim();
let fetchOk = null, originMain = null;
if (!explicitArg) {
  fetchOk = run('git', ['fetch', 'origin', 'main', '--quiet'],
    Object.assign({}, process.env, { GIT_TERMINAL_PROMPT: '0' }), 30000).ok;
  originMain = run('git', ['rev-parse', 'origin/main']);
}
const resolved = resolveSha(explicitArg, { fetchOk: fetchOk, originMain: originMain, headSha: headSha });
if (!resolved.ok) {
  console.error(R + 'Could not determine which commit to check.' + X + D + '  ' + resolved.source + X);
  console.error(D + resolved.error + X);
  process.exit(1);
}
const sha = resolved.sha.trim();
if (!/^[0-9a-f]{40}$/.test(sha)) {
  console.error(R + 'Not a full 40-character sha: ' + JSON.stringify(sha) + X);
  console.error(D + 'The GitHub API returns ZERO deployments for an abbreviated sha, which reads\n' +
    'exactly like "production is missing". Pass the full one, or nothing at all.' + X);
  process.exit(1);
}

console.log(B + '\nRelease deploy check' + X + D + '  ' + sha.slice(0, 12) + '…  via ' +
  resolved.source + X);
if (resolved.stale) {
  console.log(Y + '  fetch failed — this is the LAST-KNOWN origin/main, may be behind' + X);
}
if (resolved.differsFromHead) {
  console.log(Y + '  differs from local HEAD' + X + D + '  HEAD=' + headSha.slice(0, 7) +
    '  checking=' + sha.slice(0, 7) + X);
}

const found = [];

// ---------------------------------------------------------------- Cloudflare Pages
// Uses wrangler, which carries its own OAuth — no API token needed. That sentence used to
// end "and nothing to put in an environment variable", which was a claim about the
// ENVIRONMENT dressed as a claim about this script (#494). Wrangler prefers a credential
// variable over its stored OAuth whenever one exists, so the OAuth path is now taken
// DELIBERATELY, by scrubbing those variables from the child env, with a credential retry
// behind it for an environment that genuinely has one and no OAuth.
//
// A deployment counts only if it is BOTH environment=production AND finished successfully;
// a queued or failed build is not a live site.
(function cloudflare() {
  // `wrangler pages deployment list --json` DOES NOT return the API shape. It returns the
  // TABLE it would have printed, with capitalised keys:
  //     { Id, Environment: "Production", Branch: "main", Source: "5df6315",
  //       Deployment: "https://…", Status: "8 minutes ago" | "Failure", Build: "https://…" }
  // The first version of this function read `d.environment` and
  // `d.deployment_trigger.metadata.commit_hash` — API field names that do not exist here —
  // so it found nothing, always, and reported "not live" for a deployment that was live.
  // A check that can never pass is worse than no check, because it looks like coverage.
  // Caught only because Vercel and Cloudflare disagreed on a release known to be good.
  //
  // Two consequences of the real shape, both counter-intuitive:
  //   * `Source` is the SHORT sha, so the full sha this script insists on must be
  //     truncated to compare. (Insisting on the full one is still right — it is what the
  //     GitHub half needs, and it makes the input unambiguous.)
  //   * `Status` is a RELATIVE TIME on success ("8 minutes ago") and the literal string
  //     "Failure" on failure. So success is "not Failure", not a status match.
  const ARGS = ['--yes', 'wrangler', 'pages', 'deployment', 'list',
    '--project-name', PROJECT, '--environment', 'production', '--json'];
  const present = CREDENTIAL_VARS.filter((k) => process.env[k]);

  // OAuth FIRST, credentials scrubbed; the environment's own credentials only as a FALLBACK.
  // That ordering is the whole fix: a CI box with a properly scoped token and no OAuth still
  // works, while a wrong-scope token sitting in a developer's shell can no longer outvote a
  // working login. Reporting which path answered matters — "could not query" is defined here
  // as not-a-failure, so a silent degrade to it is the same hole as (2) and (4).
  let r = run('npx', ARGS, wranglerEnv(false));
  let via = 'oauth';
  if (!r.ok && present.length) {
    const oauthErr = firstError(r);
    r = run('npx', ARGS, wranglerEnv(true));
    via = 'credentials';
    if (!r.ok) {
      console.log(Y + '  cloudflare ' + X + D + 'could not query Pages — BOTH auth paths failed. ' +
        'oauth: ' + oauthErr + '  |  ' + present.join(', ') + ': ' + firstError(r) + X);
      return;
    }
  } else if (!r.ok) {
    console.log(Y + '  cloudflare ' + X + D + 'could not query Pages (' + firstError(r) + ')' + X);
    return;
  }
  if (via === 'credentials') {
    console.log(D + '  cloudflare  wrangler OAuth was unusable; answered via ' +
      present.join(', ') + X);
  }
  let list;
  try {
    list = JSON.parse(r.out.slice(r.out.indexOf('[')));
  } catch (e) {
    console.log(Y + '  cloudflare ' + X + D + 'could not parse wrangler output' + X);
    return;
  }
  const short = sha.slice(0, 7);
  const m = matchDeployments(list, short);
  const forSha = m.forSha, good = m.good;
  if (good.length) {
    found.push('cloudflare');
    console.log(G + '  cloudflare PRODUCTION' + X + D + '  ' + (good[0].Deployment || '') +
      '  ' + (good[0].Status || '') + X);
  } else {
    console.log(D + '  cloudflare no successful production deployment (' + forSha.length +
      ' for this sha' + (forSha.length ? ', all Failure' : '') +
      ', ' + (list || []).length + ' production deployment(s) total)' + X);
  }
}());

// ---------------------------------------------------------------- the verdict, as a FUNCTION
// Extracted so `--self-test` can drive every combination without a network. That is not tidiness:
// FIVE of this file's six recorded failures were decision-logic or parsing errors — could never
// pass, could never fail, record outranking the domain — and every one of them was found by a
// human running it at a release, which is the worst possible place to discover it.
//
//   record  — a successful PRODUCTION deployment exists for this commit
//   served  — true / false / null, where NULL means the origin could not be read at all
//
// The two rows that carry the history: (record, served=false) must be NOT LIVE — a build that
// succeeded over a domain still serving the previous release is the Alpha 1.0.0 shape, and this
// file reported LIVE for it until 2026-08-19. (no record, served=true) must be LIVE — that is
// #494, where the only host we could ask had locked us out and the domain answered anyway.
function decide(record, served) {
  if (served === true) {
    return { code: 0, headline: B + G + 'LIVE' + X + '  ' + SITE + ' is serving this commit' +
      (record ? ' — and a successful production deployment exists (' + record + ')' : '') };
  }
  if (served === null && record) {
    return { code: 0,
      headline: B + G + 'LIVE' + X + '  a successful production deployment exists for this commit — ' + record,
      note: D + 'The live origin could not be read, so this is the deployment RECORD, not\n' +
        'proof of what the domain serves. Re-run with a network, or curl ' + SITE +
        '/site/version.js.' + X };
  }
  return { code: 1, headline: B + R + 'NOT LIVE' + X + '  ' + (served === false
    ? 'the production domain is not serving this commit.'
    : 'no successful production deployment found for this commit.') };
}

// `Source` is the SHORT sha, and `Status` is a RELATIVE TIME on success ("8 minutes ago") and the
// literal string "Failure" on failure — so success is "not Failure", never a status match.
function matchDeployments(list, short) {
  const forSha = (list || []).filter((d) => String(d.Source || '').slice(0, 7) === short);
  return { forSha: forSha, good: forSha.filter((d) => !/^failure$/i.test(String(d.Status || ''))) };
}

// ------------------------------------------------------------- which SHA are we checking? (#763)
// Extracted for the same reason as `decide()`: pure, so `--self-test` can drive every path
// (explicit argument, the origin/main default, a fetch that fails with and without a usable
// stale ref) with no network. This is where failure (6) in the header lived — defaulting to
// local HEAD, which is provably the wrong commit at the one moment §5b runs this check.
//
//   arg — process.argv[2], or '' if none was given. Wins unconditionally over everything below.
//   ctx.fetchOk    — null if no fetch was attempted (arg was given, so none was needed);
//                    otherwise whether `git fetch origin main` succeeded.
//   ctx.originMain — { ok, out } from `git rev-parse origin/main`, or null/falsy `out` if that
//                    ref cannot be read at all (no `origin` remote, or `main` never fetched once).
//   ctx.headSha    — local HEAD's full sha. Read unconditionally in the real script (one local
//                    `git rev-parse HEAD`, no network) purely so the "differs from HEAD" line
//                    below has something to compare against — it does NOT influence which sha
//                    is chosen.
//
// On fetch failure: a stale `origin/main` is used and SAID to be stale, rather than silently
// falling back to HEAD — a silent HEAD fallback here would reintroduce failure (6) wearing a
// fallback label. With no `origin/main` ref at all, it refuses to guess and exits, matching the
// file's one-line promise: "never guesses".
function resolveSha(arg, ctx) {
  const headSha = (ctx.headSha || '').trim();
  function withHead(r) {
    r.headSha = headSha;
    r.differsFromHead = !!(r.ok && r.sha && headSha && r.sha !== headSha);
    return r;
  }
  if (arg) return withHead({ ok: true, sha: arg.trim(), source: 'explicit argument' });

  if (ctx.originMain && ctx.originMain.ok && ctx.originMain.out) {
    const sha = ctx.originMain.out.trim();
    if (ctx.fetchOk) return withHead({ ok: true, sha: sha, source: 'origin/main (fetched)' });
    return withHead({ ok: true, sha: sha, stale: true,
      source: 'origin/main (STALE — fetch failed, using the last-known ref)' });
  }
  return withHead({ ok: false, sha: null,
    source: ctx.fetchOk === false ? 'fetch failed and no origin/main ref exists to fall back on'
      : 'no origin/main ref exists',
    error: 'refusing to guess the release commit. Pass one explicitly:\n' +
      '  node tools/verify_release_deploy.js <sha>' });
}

function parseVersion(bodyText) {
  const m = /RD_VERSION\s*=\s*"([^"]*)"/.exec(bodyText);
  if (!m) return null;
  return { label: m[1], stamped: (m[1].split('·').pop() || '').trim() };
}

// ------------------------------------------------------- the live origin (HOST-INDEPENDENT)
// The deployment record above is evidence about Cloudflare's build queue. THIS is evidence
// about what the public domain actually serves, and it is the question the file's title asks.
//
// It exists because every previous failure of this check was the same mistake in a different
// costume: trusting one host's bookkeeping. (2) knew only Vercel after the move to Pages; (5)
// asked Pages with credentials that could not answer. As of 2026-08-19 the project ALSO builds
// as a Worker — `Workers Builds: reactor-dynamics` reports on every PR alongside
// `Cloudflare Pages`, and a Worker of that name has been deploying since 2026-08-12 — so
// "which product serves the site" is a live question with a moving answer.
//
// This check does not care. `site/version.js` is stamped at deploy with the COMMIT
// (`site/stamp_version.js`: `window.RD_VERSION = "<7-char sha>"`, "alpha · " in front before 1.12.0, and "dev"
// off the released channel), so fetching it from the production domain proves the released
// commit is what a visitor gets — whichever host got it there, and whether or not any
// deployment API can be reached.
//
// Cache: the file is served `Cache-Control: max-age=14400` (4 h, measured), so a plain GET can
// be answered from an edge or connection cache and report the PREVIOUS release. The sha in the
// query string plus `Cache-Control: no-cache` is what makes the answer about now.
function liveOrigin(done) {
  const url = SITE + '/site/version.js?_=' + sha.slice(0, 12);
  const req = https.get(url, {
    headers: { 'Cache-Control': 'no-cache', 'Pragma': 'no-cache' },
    timeout: 20000,
  }, (res) => {
    if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
      res.resume();
      return https.get(res.headers.location, {
        headers: { 'Cache-Control': 'no-cache' }, timeout: 20000,
      }, (r2) => body(r2, done)).on('error', (e) => done({ err: e.message }));
    }
    body(res, done);
  });
  req.on('timeout', () => { req.destroy(new Error('timed out after 20 s')); });
  req.on('error', (e) => done({ err: e.message }));

  function body(res, cb) {
    let s = '';
    res.setEncoding('utf8');
    res.on('data', (c) => { s += c; });
    res.on('end', () => {
      if (res.statusCode !== 200) return cb({ err: 'HTTP ' + res.statusCode });
      const v = parseVersion(s);
      if (!v) return cb({ err: 'no RD_VERSION in the response' });
      cb(v);
    });
  }
}

liveOrigin((live) => {
  const short = sha.slice(0, 7);
  let served = null;                                  // true / false / null = could not tell
  if (live.err) {
    // Unreachable is NOT wrong — the same rule this file already applies to wrangler. Say so
    // and fall back to the deployment record, rather than reporting a release as dead because
    // the machine running the check has no network.
    console.log(Y + '  live origin ' + X + D + 'could not read ' + SITE +
      '/site/version.js (' + live.err + ')' + X);
  } else if (live.stamped === short) {
    served = true;
    console.log(G + '  live origin SERVING' + X + D + '  ' + SITE + ' → ' + live.label + X);
  } else {
    served = false;
    console.log(R + '  live origin ' + X + D + SITE + ' is serving ' + live.label +
      ', not ' + short + X);
  }

  console.log('');

  // The live origin OUTRANKS the deployment record when both spoke: a build that succeeded and
  // a domain that serves it are different claims, and only the second one is the release.
  const v = decide(found.join(', '), served);
  console.log(v.headline + '\n');
  if (v.note) console.log(v.note + '\n');
  if (v.code === 0) process.exit(0);

  console.log(D +
    'Before assuming the deploy failed, rule out the things that look identical to it:\n' +
    '  1. It may still be building. A missing production deploy and a slow one are the same\n' +
    '     from outside, so WAIT and re-run rather than re-pushing.\n' +
    '  2. Cloudflare may not have been reachable — a `wrangler` auth failure prints a YELLOW\n' +
    '     line above and is NOT the same as "no deployment". Read which one you got.\n' +
    '  3. A deployment record WITHOUT the live origin agreeing is the interesting case: the\n' +
    '     build succeeded and the domain still serves the previous release. That is the\n' +
    '     Alpha 1.0.0 shape, and it is what promoting a deployment fixes.\n' +
    'If it is genuinely missing: promoting a deployment in the Pages dashboard is one click.\n' +
    'Do NOT push develop to the same commit to retrigger it — that is the suspected CAUSE of\n' +
    'the original Alpha 1.0.0 failure, not a remedy.' + X);
  process.exit(1);
});
