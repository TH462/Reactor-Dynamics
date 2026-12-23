/* odds.js — is a difference between two versions more than chance? Plain arithmetic, no reads (2026-12-23).
 *
 * WHY: the first "What got worse" box compared the newest version with ONE earlier version by fixed margins. A reviewer
 * MEASURED it on versions with nothing different between them: a false "fewer finish" on 32 to 42 % of pages, a false
 * slower step on up to 48 %. A page makes dozens of comparisons, so each has to clear a much higher bar.
 *
 * worst(): the bar is ALPHA shared by the comparisons that could clear it at all (Tarone 1990, Biometrics 46:515).
 * One with too few visits to clear it whatever they did is not counted, and is reported as too small to judge. It holds
 * for comparisons that depend on each other, as the steps of one walkthrough do. test/run_dashboard_odds.js measures it. */

const LG = [0];
function lgFact(n) {
  for (let i = LG.length; i <= n; i++) LG[i] = LG[i - 1] + Math.log(i);
  return LG[n];
}
const lgC = (n, k) => lgFact(n) - lgFact(k) - lgFact(n - k);

/* Fisher's exact test, one-sided: the chance of b or fewer finishing out of m, when a of n did before and nothing changed. */
export function fisherLower(a, n, b, m) {
  const all = lgC(n + m, a + b);
  let p = 0;
  for (let k = Math.max(0, a + b - n); k <= b; k++) p += Math.exp(lgC(m, k) + lgC(n, a + b - k) - all);
  return Math.min(1, p);
}
// The smallest value that test could give with these starts and this many finishes in all.
export const fisherBest = (a, n, b, m) => fisherLower(Math.min(n, a + b), n, Math.max(0, a + b - n), m);

// The upper tail of the normal curve (Abramowitz and Stegun 26.2.17, error under 1e-7).
function tail(z) {
  if (z < 0) return 1 - tail(-z);
  const t = 1 / (1 + 0.2316419 * z);
  return Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI) * t * (0.319381530 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
}

/* How many ways there are to pick m of the values with a rank sum at most `slack` (in half ranks) under the highest one,
 * as a share of all ways. Walked from the top rank down, so it is short exactly where a small p needs it to be exact. */
function topShare(ranks2, m, slack) {
  const N = ranks2.length, top = ranks2.slice(N - m).reduce((a, x) => a + x, 0);
  const ways = Array.from({ length: m + 1 }, () => new Float64Array(slack + 1));
  ways[0][0] = 1;
  // A pick is scored by how far it lies under the value it displaces, so every partial score stays at 0 or more.
  for (let i = N - 1; i >= 0; i--) {
    if (ranks2[N - m] - ranks2[i] > slack) break;
    for (let j = Math.min(m, N - i) - 1; j >= 0; j--) {
      const cost = ranks2[N - 1 - j] - ranks2[i], from = ways[j], to = ways[j + 1];
      for (let d = 0; d + cost <= slack; d++) to[d + cost] += from[d];
    }
  }
  return { top, share: Math.min(1, ways[m].reduce((a, x) => a + x, 0) * Math.exp(-lgC(N, m))) };
}
const EXACT_M = 12, EXACT_SLACK = 300;

/* The rank test (Mann-Whitney), one-sided: the chance that `now` ranks this high among `was` when nothing changed. Ranks,
 * so one tab left open overnight counts as one long time and no more. Counted exactly for a few values near the top, where
 * the normal curve is far off (4 values among 100: ten times too large); the normal curve with ties and the half-step for
 * the rest. -> { p, best }, best being the p if every `now` were the longest. */
export function rankUpper(was, now) {
  const n = was.length, m = now.length, N = n + m;
  if (!n || !m) return { p: 1, best: 1 };
  const v = was.map((x) => [x, 0]).concat(now.map((x) => [x, 1])).sort((x, y) => x[0] - y[0]);
  const ranks2 = new Array(N);
  let r2 = 0, ties = 0;
  for (let i = 0; i < N;) {
    let j = i;
    while (j < N && v[j][0] === v[i][0]) j++;
    for (let k = i; k < j; k++) { ranks2[k] = i + 1 + j; if (v[k][1]) r2 += ranks2[k]; }
    ties += (j - i) ** 3 - (j - i);
    i = j;
  }
  const sd = Math.sqrt(n * m / 12 * (N + 1 - ties / (N * (N - 1))));
  if (!(sd > 0)) return { p: 1, best: 1 };
  const at = (sum2) => tail((sum2 / 2 - m * (m + 1) / 2 - n * m / 2 - 0.5) / sd);
  const b = topShare(ranks2, m, 0), slack = b.top - r2;
  if (m > EXACT_M) return { p: at(r2), best: at(b.top) };
  return { p: slack <= EXACT_SLACK ? topShare(ranks2, m, slack).share : at(r2), best: b.share };
}

/* tests: [{ p, best, ... }] -> { bar, hit: the ones past the bar, blind: the ones that could not have reached it }. */
export function worst(tests, alpha) {
  let k = 1;
  while (k < tests.length && tests.filter((t) => t.best <= alpha / k).length > k) k++;
  const bar = alpha / k;
  return { bar, hit: tests.filter((t) => t.p <= bar), blind: tests.filter((t) => t.best > bar) };
}
