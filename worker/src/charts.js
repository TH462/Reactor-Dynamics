/* charts.js — the charts of the 2026-12-23 rebuild (OWNER, 2026-12-23: "Need better charts and
 * organization"). Server-drawn SVG and HTML, no library, no outside request.
 *
 * TWO DRAWINGS PER CHART, one for a phone and one for a wide screen, and CSS shows one: a single
 * drawing scaled down to 390 px has 5 px letters. The hidden one is out of the reading order too
 * (display:none).
 *
 * A NULL IS A GAP, never a zero: the line breaks and a tick stands on the baseline. A day marked `rough` ('±10') was
 * already rounded by the source: a square stands round its points and the reading line says it. The last,
 * unfinished day is a hollow point joined by a dashed line.
 *
 * VALUES ON TAP, HOVER AND ARROW KEYS: CHART_JS writes the day under the finger into the line above
 * the chart. Without the script the table under the chart holds every number. */
import { esc } from './render.js';

// Order is fixed; the triple passes the dataviz validator on #111823 (see the README).
export const COLORS = ['#3987e5', '#d95926', '#a374db'];
const RELEASE = '#e0c451';
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const fmt = (n) => Math.round(n).toLocaleString('en-US');
const shortDay = (d) => ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(d.slice(5, 7)) - 1] + ' ' + Number(d.slice(8, 10));

export function niceMax(v) {
  if (!(v > 4)) return 4;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  // Four equal steps of whole numbers: a label rounded from 1.5 to 2 would lie.
  return [1, 1.2, 1.6, 2, 2.4, 3.2, 4, 6, 8, 10, 12].map((k) => Math.round(k * p)).find((m) => m >= v && m % 4 === 0);
}

/* One drawing. days: [{ day, partial, v: [n|null, ...], rel: [versions]|null, rough: '±10'|'' }] */
function draw(days, series, W, H, cls, label) {
  const L = 38, R = 20, T = 26, B = 24, pw = W - L - R, ph = H - T - B;
  const top = niceMax(Math.max(0, ...days.flatMap((d) => d.v.map((x) => x || 0))));
  const x = (i) => L + (days.length === 1 ? pw / 2 : (pw * i) / (days.length - 1));
  const y = (v) => T + ph - (ph * v) / top;
  const f = (n) => n.toFixed(1);
  let s = '';
  for (let k = 0; k <= 4; k++) {
    const g = (top * k) / 4;
    s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + f(y(g)) + '" y2="' + f(y(g)) + '" class="' + (k ? 'g' : 'b') + '"/>'
      + '<text x="' + (L - 6) + '" y="' + f(y(g) + 4) + '" text-anchor="end">' + fmt(g) + '</text>';
  }
  // Every label stands under its own day, so two are never closer than 52 units (about 48 px on a phone).
  const every = Math.ceil(days.length / Math.max(2, Math.floor(pw / 52)));
  for (let i = days.length - 1; i >= 0; i -= every) {
    s += '<text x="' + f(x(i)) + '" y="' + (H - 6) + '" text-anchor="middle" class="dl">' + shortDay(days[i].day) + '</text>';
  }
  // Release lines: every one is drawn, a name only where it has room (the reading line names all).
  let free = -Infinity;
  days.forEach((d, i) => {
    if (!d.rel || !d.rel.length) return;
    s += '<line class="rel" x1="' + f(x(i)) + '" x2="' + f(x(i)) + '" y1="' + (T - 6) + '" y2="' + (T + ph) + '"/>';
    const name = d.rel[d.rel.length - 1].replace(/^Alpha /, ''), at = Math.min(Math.max(x(i), L + 16), W - R - 18);
    if (at - free < 46) return;
    free = at;
    s += '<text class="rl" x="' + f(at) + '" y="' + (T - 11) + '" text-anchor="middle">' + esc(name) + '</text>';
  });
  series.forEach((name, k) => {
    const c = COLORS[k];
    let path = '', open = false;
    days.forEach((d, i) => {
      const v = d.v[k];
      if (v == null) { open = false; return; }
      if (d.partial && open) s += '<line x1="' + f(x(i - 1)) + '" y1="' + f(y(days[i - 1].v[k])) + '" x2="' + f(x(i)) + '" y2="' + f(y(v))
        + '" stroke="' + c + '" stroke-width="2" stroke-dasharray="3 4"/>';
      else path += (open ? 'L' : 'M') + f(x(i)) + ' ' + f(y(v));
      const alone = !open && (i === days.length - 1 || days[i + 1].v[k] == null);
      if (d.partial || alone || days.length <= 31) s += '<circle cx="' + f(x(i)) + '" cy="' + f(y(v)) + '" r="' + (d.partial ? 4 : 3) + '" fill="'
        + (d.partial ? '#111823' : c) + '" stroke="' + c + '" stroke-width="2"' + (d.partial ? ' data-partial="1"' : '') + '/>';
      if (d.rough) s += '<rect class="rough" x="' + f(x(i) - 6) + '" y="' + f(y(v) - 6) + '" width="12" height="12"/>';
      open = !d.partial;
    });
    s += '<path d="' + path + '" fill="none" stroke="' + c + '" stroke-width="2" stroke-linejoin="round" data-series="' + k + '"/>';
  });
  days.forEach((d, i) => {
    if (!d.partial && d.v.some((v) => v == null)) s += '<line class="gap" x1="' + f(x(i) - 3) + '" x2="' + f(x(i) + 3) + '" y1="' + (T + ph) + '" y2="' + (T + ph) + '"/>';
  });
  s += '<line class="cur" x1="0" x2="0" y1="' + T + '" y2="' + (T + ph) + '" visibility="hidden"/>';
  return '<svg class="tc ' + cls + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" tabindex="0" data-l="' + L + '" data-r="' + (W - R)
    + '" aria-label="' + esc(label) + '. Use the left and right arrow keys to read each day; the table below has every number.">' + s + '</svg>';
}

/* A line chart over days with its key, its reading line and its table.
 * dayText(day) is the day in words; table replaces the plain table with a fuller one; gapText says what a missing value means for series k;
 * empty is said instead of a chart when no day has a value. */
export function trend(days, series, opts) {
  const o = opts || {};
  if (!days.length) return '<p>No days in this range.</p>';
  if (o.empty && days.every((d) => d.v.every((v) => v == null))) return '<p>' + esc(o.empty) + '</p>' + (o.beside || '');
  const val = (n) => (o.digits ? n.toLocaleString('en-US', { minimumFractionDigits: o.digits, maximumFractionDigits: o.digits }) : fmt(n));
  const say = (d, k) => (d.v[k] == null ? (o.gapText ? o.gapText(d, k) : 'no data') : val(d.v[k]));
  const reads = days.map((d) => o.dayText(d.day) + (d.partial ? ' (so far today)' : '') + (d.rough ? ' (rounded, ' + d.rough + ')' : '') + ': '
    + series.map((n, k) => n + ' ' + say(d, k)).join(', ') + (d.rel && d.rel.length ? '. Released ' + d.rel.join(', ') : ''));
  const key = series.map((n, k) => '<span class="ck"><i style="background:' + COLORS[k] + '"></i>' + esc(n) + '</span>').join('')
    + (days.some((d) => d.rel && d.rel.length) ? '<span class="ck"><i class="r"></i>new version</span>' : '')
    + (days.some((d) => d.rough) ? '<span class="ck"><i class="q"></i>rounded day</span>' : '');
  const rows = days.slice().reverse().map((d) => '<tr><td>' + esc(o.dayText(d.day)) + (d.partial ? ' (so far)' : '') + '</td>'
    + series.map((n, k) => '<td class="num">' + esc(say(d, k)) + '</td>').join('')
    + '<td>' + esc((d.rel || []).join(', ')) + '</td></tr>').join('');
  return '<div class="chart" data-reads="' + esc(JSON.stringify(reads)) + '"><div class="cks">' + key + '</div>'
    + '<p class="read" role="status">' + esc(reads[reads.length - 1]) + '</p>'
    + draw(days, series, 1100, 300, 'wide', o.label) + draw(days, series, 360, 230, 'slim', o.label)
    + '</div><div class="two">' + (o.table || '<details class="fold"><summary>Every day as a table</summary><table><tr><th>Day</th>'
    + series.map((n) => '<th class="num">' + esc(n) + '</th>').join('') + '<th>New version</th></tr>' + rows + '</table></details>') + (o.beside || '') + '</div>';
}

/* Ranked bars: [{ name, n, note, small }] in the order given; `small` is printed small beside the name. The number is printed, so no tap is needed. */
export function rankBars(rows, opts) {
  const o = opts || {};
  if (!rows.length) return '<p>' + esc(o.none || 'None in this range.') + '</p>';
  const max = o.max || Math.max(1, ...rows.map((r) => r.n));
  return '<div class="rank">' + rows.map((r) => '<div class="rk"><div><span>' + esc(r.name) + (r.small ? ' <small>' + esc(r.small) + '</small>' : '') + '</span><span>' + esc(own(r, 'note') ? r.note : fmt(r.n))
    + '</span></div><i><u style="width:' + Math.max(0, Math.min(100, (100 * r.n) / max)).toFixed(1) + '%"></u></i></div>').join('') + '</div>';
}

export const fold = (summary, body) => '<details class="fold"><summary>' + esc(summary) + '</summary>' + body + '</details>';

export const CHART_CSS = `<style>
  .cks { display:flex; flex-wrap:wrap; gap:4px 16px; font-size:13px; }
  .ck i { display:inline-block; width:14px; height:3px; margin-right:6px; vertical-align:middle; }
  .ck i.q { width:9px; height:9px; border:1px solid #d7e0e8; } svg.tc .rough { fill:none; stroke:#d7e0e8; }
  .rk small, td small { color:#8fa2b3; font-size:12px; }
  .ck i.r { width:0; height:12px; border-left:2px dashed ${RELEASE}; }
  .chart .read { min-height:1.5em; margin:6px 0 2px; font-variant-numeric:tabular-nums; }
  svg.tc { display:block; width:100%; height:auto; min-height:0; touch-action:pan-y; }
  svg.tc:focus-visible { outline:2px solid #5fb3d9; }
  svg.tc text { fill:#8fa2b3; font:12px -apple-system,Segoe UI,sans-serif; }
  svg.tc text.rl { fill:#d7e0e8; }
  svg.tc .g { stroke:#1c2531; } svg.tc .b { stroke:#3a4757; }
  svg.tc .rel { stroke:${RELEASE}; stroke-dasharray:3 4; opacity:.6; }
  svg.tc .gap { stroke:#d7e0e8; stroke-width:4; } svg.tc .cur { stroke:#d7e0e8; }
  svg.slim { display:none !important; }
  .rk { margin:0 0 9px; } .rk div { display:flex; justify-content:space-between; gap:10px; }
  .rk div span:first-child { min-width:0; overflow-wrap:anywhere; }
  .rk div span:last-child { white-space:nowrap; font-variant-numeric:tabular-nums; text-align:right; }
  .rk i { display:block; height:8px; margin-top:3px; border-radius:0 4px 4px 0; background:#1d3350; }
  .rk i u { display:block; height:8px; border-radius:0 4px 4px 0; background:#3987e5; }
  .two { display:flex; flex-wrap:wrap; gap:0 28px; } .two > details { min-width:0; max-width:100%; } .two > details[open] { flex-basis:100%; }
  details.fold { margin:4px 0; } details.fold summary { cursor:pointer; color:#8fa2b3; padding:6px 0; }
  @media (max-width:720px) { .chart .read { min-height:3em; } svg.wide { display:none !important; } svg.slim { display:block !important; } }
</style>`;

export const CHART_JS = `<script>(function(){document.querySelectorAll('.chart').forEach(function(c){
var t=JSON.parse(c.getAttribute('data-reads')),p=c.querySelector('.read'),n=t.length,at=n-1;
c.querySelectorAll('svg.tc').forEach(function(s){var l=+s.dataset.l,r=+s.dataset.r,w=s.viewBox.baseVal.width,k=s.querySelector('.cur');
function go(i){at=Math.max(0,Math.min(n-1,i));p.textContent=t[at];var x=n===1?(l+r)/2:l+(r-l)*at/(n-1);k.setAttribute('x1',x);k.setAttribute('x2',x);k.setAttribute('visibility','visible');}
function pt(e){var b=s.getBoundingClientRect(),x=(e.clientX-b.left)*w/b.width;go(n===1?0:Math.round((x-l)/(r-l)*(n-1)));}
s.addEventListener('pointermove',pt);s.addEventListener('pointerdown',pt);
s.addEventListener('keydown',function(e){var d={ArrowLeft:-1,ArrowRight:1}[e.key];if(d){e.preventDefault();go(at+d);}});});});})();</script>`;
