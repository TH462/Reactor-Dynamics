#!/usr/bin/env node
/* Draws the backings of the card board (?board=cards, ui/board_cards.js SYS[k].d) from the parts and pipes of each system, so an outline follows the
 * equipment and not a hand-made box. Run it after moving a part or a name: node tools/board_card_outlines.js  (it rewrites the lines between the
 * OUTLINES marks in ui/board_cards.js). Coordinates are the diagram's own pixels.
 * Each system: every part grown by one MARGIN, gaps up to 2 x (MARGIN + CLOSE) between its own parts filled, enclosed holes filled, corners rounded,
 * a GAP kept to the next system, the cards and (for the parts inside it) the containment wall. A reading is never a part: it may stand outside. */
'use strict';
const fs = require('fs'), path = require('path'), F = path.join(__dirname, '..', 'ui', 'board_cards.js');
const X0 = 505, Y0 = 100, W = 965, H = 705, MARGIN = 12, CLOSE = 29, ROUND = 10, GAP = 7;
/* r: box [x, y, w, h], p: outline, l: pipe [half width, x, y, x, y, ...] */
const PARTS = {
  primary: { r: [[816, 288, 59, 217], [815, 213, 36, 38], [850, 240, 18, 50], [895, 208, 50, 26], [894, 261, 48, 31], [932, 566, 78, 48], [668, 424, 95, 40]],
    p: [[585, 418, 662, 418, 668, 462, 690, 485, 701, 497, 701, 515, 696, 515, 696, 695, 665, 722, 625, 727, 585, 722, 556, 695, 556, 515, 548, 515, 548, 497, 560, 485, 580, 462], [994, 506, 1099, 506, 1095, 535, 1072, 558, 1046, 563, 1020, 558, 998, 535]],
    l: [[8, 696, 534, 996, 534], [8, 696, 575, 932, 575], [5, 792, 575, 792, 295, 820, 295], [7, 845, 500, 845, 534], [6, 832, 288, 832, 219, 900, 219], [4, 858, 268, 895, 268], [5, 903, 230, 903, 262], [8, 1000, 590, 1060, 590, 1072, 578, 1072, 555]] },
  secondary: { r: [[1080, 187, 26, 44], [1116, 209, 56, 45], [1170, 258, 48, 46], [1125, 430, 30, 38], [1116, 491, 84, 42], [1224, 449, 47, 48], [1290, 449, 49, 50], [1252, 520, 32, 40], [1295, 520, 31, 40], [1056, 124, 116, 40]],
    p: [[987, 312, 994, 285, 1012, 265, 1036, 252, 1058, 252, 1082, 265, 1100, 285, 1107, 312, 1107, 428, 1099, 446, 1099, 497, 994, 497, 994, 446, 987, 428]],
    l: [[7, 1048, 255, 1048, 234, 1060, 231, 1205, 231], [7, 1190, 231, 1190, 350, 1200, 358], [6, 1107, 395, 1180, 395, 1191, 405, 1191, 445, 1204, 457, 1226, 457], [5, 1138, 395, 1138, 495], [5, 1245, 490, 1245, 563, 1310, 563], [5, 1268, 515, 1296, 515, 1297, 495]] },
  turbine: { r: [[1212, 124, 226, 40], [1218, 203, 40, 48], [1289, 206, 156, 66], [1202, 334, 151, 89], [1372, 322, 72, 96]], p: [], l: [[6, 1258, 230, 1290, 230], [7, 1362, 270, 1360, 288, 1342, 302, 1340, 335], [5, 1353, 360, 1392, 342], [5, 1353, 386, 1372, 412]] },
  inventory: { r: [[676, 716, 31, 66], [703, 612, 32, 34], [735, 674, 74, 108], [770, 607, 33, 34], [865, 607, 33, 34], [889, 684, 126, 96], [1050, 638, 240, 40]], p: [],
    l: [[4, 690, 780, 718, 780, 718, 598], [4, 787, 640, 787, 658, 818, 662, 818, 775, 806, 775], [4, 818, 662, 880, 662], [4, 881, 640, 881, 779, 950, 779], [5, 1040, 612, 1040, 640, 1026, 656, 1026, 706]] }
};
const CARDS = [[530, 118, 248, 192], [530, 316, 248, 48], [1056, 692, 194, 100], [1258, 692, 198, 100], [500, 90, 970, 18], [500, 798, 970, 20], [1460, 100, 20, 710]];
const src = fs.readFileSync(F, 'utf8'), wall = /var BUILDING = '([^']+)'/.exec(src)[1];

function poly(d) {   // the wall's path as points: M H V L C Q Z, absolute
  const t = d.match(/[A-Z]|-?[\d.]+/g), out = []; let i = 0, c = '', x = 0, y = 0; const n = () => +t[i++];
  while (i < t.length) { if (/[A-Z]/.test(t[i])) c = t[i++]; if (c === 'Z') break;
    if (c === 'H') x = n(); else if (c === 'V') y = n(); else if (c === 'M' || c === 'L') { x = n(); y = n(); }
    else { const a = c === 'C' ? [n(), n(), n(), n(), n(), n()] : (() => { const q = [n(), n(), n(), n()]; return [x + 2 / 3 * (q[0] - x), y + 2 / 3 * (q[1] - y), q[2] + 2 / 3 * (q[0] - q[2]), q[3] + 2 / 3 * (q[1] - q[3]), q[2], q[3]]; })();
      for (let k = 1; k < 24; k++) { const s = k / 24, m = 1 - s; out.push(m * m * m * x + 3 * m * m * s * a[0] + 3 * m * s * s * a[2] + s * s * s * a[4], m * m * m * y + 3 * m * m * s * a[1] + 3 * m * s * s * a[3] + s * s * s * a[5]); } x = a[4]; y = a[5]; }
    out.push(x, y); }
  return out;
}
const inside = (p, x, y) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > y) !== (p[j + 1] > y) && x < (p[j] - p[i]) * (y - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; };
const seg = (x, y, a, b, c, d) => { const u = c - a, v = d - b, t = Math.max(0, Math.min(1, ((x - a) * u + (y - b) * v) / (u * u + v * v || 1))); return Math.hypot(x - a - t * u, y - b - t * v); };
const grid = f => { const m = new Uint8Array(W * H); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) m[j * W + i] = f(X0 + i, Y0 + j) ? 1 : 0; return m; };
function dist(m, v) {   // to the nearest cell equal to v (Felzenszwalb and Huttenlocher)
  const g = new Float64Array(W * H), I = 1e9; for (let i = 0; i < g.length; i++) g[i] = m[i] === v ? 0 : I;
  const line = (get, set, n) => { const f = new Float64Array(n), q = new Int32Array(n), z = new Float64Array(n + 1); for (let i = 0; i < n; i++) f[i] = get(i); let k = 0; q[0] = 0; z[0] = -Infinity; z[1] = Infinity;
    for (let i = 1; i < n; i++) { let s; do { const r = q[k]; s = (f[i] + i * i - f[r] - r * r) / (2 * i - 2 * r); } while (s <= z[k] && --k > -1); k++; q[k] = i; z[k] = s; z[k + 1] = Infinity; } k = 0; for (let i = 0; i < n; i++) { while (z[k + 1] < i) k++; set(i, (i - q[k]) * (i - q[k]) + f[q[k]]); } };
  for (let i = 0; i < W; i++) line(j => g[j * W + i], (j, x) => { g[j * W + i] = x; }, H); for (let j = 0; j < H; j++) line(i => g[j * W + i], (i, x) => { g[j * W + i] = x; }, W);
  return g.map(Math.sqrt);
}
const where = (d, f) => { const m = new Uint8Array(W * H); for (let i = 0; i < m.length; i++) m[i] = f(d[i], i) ? 1 : 0; return m; };
function holes(m, no) {   // whatever the outside cannot reach belongs to the shape, unless another system or a card is in it
  const lab = new Int32Array(W * H); let n = 0; for (let s = 0; s < m.length; s++) { if (m[s] || lab[s]) continue; n++; const q = [s]; lab[s] = n; let edge = false, bad = false; for (let h = 0; h < q.length; h++) { const c = q[h], x = c % W, y = (c / W) | 0; if (!x || !y || x === W - 1 || y === H - 1) edge = true; if (no[c]) bad = true; for (const d of [x && c - 1, x < W - 1 && c + 1, y && c - W, y < H - 1 && c + W]) if (d && !m[d] && !lab[d]) { lab[d] = n; q.push(d); } } if (!edge && !bad) q.forEach(c => { m[c] = 1; }); } return m;
}
function trace(m) {
  const a = dist(m, 1), b = dist(m, 0), f = new Float64Array(W * H); for (let i = 0; i < f.length; i++) f[i] = m[i] ? b[i] - 0.5 : 0.5 - a[i];
  const E = new Map(), k = p => p[0].toFixed(3) + ',' + p[1].toFixed(3), v = (i, j) => f[j * W + i], mid = (i, j, u, w) => { const p = v(i, j), q = v(u, w), t = p / (p - q); return [X0 + i + t * (u - i), Y0 + j + t * (w - j)]; };
  for (let j = 0; j < H - 1; j++) for (let i = 0; i < W - 1; i++) { const c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], up = [], dn = []; for (let s = 0; s < 4; s++) { const p = c[s], q = c[(s + 1) % 4], A = v(...p) > 0, B = v(...q) > 0; if (A !== B) (A ? up : dn).push(mid(...p, ...q)); } if (up.length === 1) E.set(k(up[0]), [up[0], dn[0]]); else up.forEach((u, s) => E.set(k(u), [u, dn[s]])); }
  const out = []; while (E.size) { let [key, e] = E.entries().next().value; const p = []; while (e) { p.push(e[0]); E.delete(key); key = k(e[1]); e = E.get(key); } if (p.length > 60) out.push(p); } return out;
}
function thin(p, tol) { const keep = new Uint8Array(p.length); const go = (a, b) => { let w = 0, h = -1; for (let i = a + 1; i < b; i++) { const d = seg(p[i][0], p[i][1], ...p[a], ...p[b]); if (d > w) { w = d; h = i; } } if (w > tol) { keep[h] = 1; go(a, h); go(h, b); } }; let far = 0; p.forEach((q, i) => { if (Math.hypot(q[0] - p[0][0], q[1] - p[0][1]) > Math.hypot(p[far][0] - p[0][0], p[far][1] - p[0][1])) far = i; }); keep[0] = keep[far] = 1; go(0, far); go(far, p.length - 1); return p.filter((_, i) => keep[i]); }

function smooth(p, R) {   // a soft average along the line: the small waves between one part's margin and the next go
  const q = []; p.forEach((a, i) => { const b = p[(i + 1) % p.length], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]))); for (let s = 0; s < n; s++) q.push([a[0] + (b[0] - a[0]) * s / n, a[1] + (b[1] - a[1]) * s / n]); });
  const w = []; for (let i = -3 * R; i <= 3 * R; i++) w.push(Math.exp(-i * i / 2 / R / R)); const sum = w.reduce((a, b) => a + b); return q.map((_, i) => { let x = 0, y = 0; w.forEach((g, k) => { const c = q[(i + k - 3 * R + 9 * q.length) % q.length]; x += g * c[0]; y += g * c[1]; }); return [x / sum, y / sum]; });
}

const K = Object.keys(PARTS), raw = {}, near = {}, bld = poly(wall), house = grid((x, y) => inside(bld, x, y)), deep = dist(house, 0), card = grid((x, y) => CARDS.some(c => x >= c[0] && x <= c[0] + c[2] && y >= c[1] && y <= c[1] + c[3])), far = dist(card, 1);
K.forEach(k => { const P = PARTS[k]; raw[k] = grid((x, y) => P.r.some(a => x >= a[0] && x <= a[0] + a[2] && y >= a[1] && y <= a[1] + a[3]) || P.p.some(a => inside(a, x, y)) || P.l.some(a => { for (let i = 1; i < a.length - 3; i += 2) if (seg(x, y, a[i], a[i + 1], a[i + 2], a[i + 3]) <= a[0]) return true; return false; })); near[k] = dist(raw[k], 1); });
const lines = K.map(k => {
  const others = K.filter(j => j !== k); let m = where(near[k], d => d <= MARGIN + CLOSE); m = where(dist(m, 0), d => d > CLOSE);
  const foreign = where(near[k], (d, i) => card[i] || others.some(j => raw[j][i]) || (k === 'primary' && !house[i])); m = holes(m, foreign);
  m = where(near[k], (d, i) => m[i] && far[i] > 4 && others.every(j => near[j][i] - d >= GAP || near[j][i] > MARGIN + GAP + 4) && (k !== 'primary' || deep[i] > 7));
  m = where(dist(m, 0), d => d > ROUND); m = where(dist(m, 1), d => d <= ROUND);   // round what the cuts left sharp
  const d = trace(m).map(p => 'M' + thin(smooth(p, 7), 0.2).map(q => q.map(v => +v.toFixed(1)).join(' ')).join('L') + 'Z').join(''); console.log(k, 'pieces', (d.match(/M/g) || []).length, 'characters', d.length); return "    " + k + ": '" + d + "'";
});
if (!/OUTLINES[^\n]*\n[\s\S]*?\/\* END OUTLINES/.test(src)) throw new Error('no OUTLINES marks');
fs.writeFileSync(F, src.replace(/(\/\* OUTLINES[^\n]*\n)[\s\S]*?( *\/\* END OUTLINES)/, (_, a, b) => a + '  var OUTLINE = {\n' + lines.join(',\n') + '\n  };\n' + b));
