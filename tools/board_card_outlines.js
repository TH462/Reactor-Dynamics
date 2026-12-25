#!/usr/bin/env node
/* Works out, for every arrangement in ui/board_layout.js, the backing behind each system and the place of every reading, and writes them to
 * ui/board_layout_made.js. Run it after moving a part, a name or a card: node tools/board_card_outlines.js
 * Backings: every part grown by one MARGIN, gaps up to 2 x (MARGIN + CLOSE) between its own parts filled, enclosed holes filled, corners rounded,
 * a GAP kept to the next system, the cards and (for the parts inside it) the containment wall. A reading is never a part: it may stand outside.
 * Readings: the nearest free place to the point that is measured, clear of every part, pipe, name, card and other reading, on a straight line if one exists. */
'use strict';
const fs = require('fs'), path = require('path'), UI = path.join(__dirname, '..', 'ui'), OUT = path.join(UI, 'board_layout_made.js');
global.window = global.window || globalThis; require(path.join(UI, 'phone_layout.js')); require(path.join(UI, 'board_layout.js'));
let X0 = 505, W = 965, H = 705;
const Y0 = 100, MARGIN = 11, CLOSE = 26, ROUND = 10, GAP = 7;
const HALF = { small: 5, medium: 7, large: 8 };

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

function outlines(L) {
  const wall = L.wall.join(' '), K = ['primary', 'secondary', 'turbine', 'inventory'], raw = {}, near = {}, bld = poly(wall), house = grid((x, y) => inside(bld, x, y)), deep = dist(house, 0), out = {};
  const CARDS = Object.values(L.cards).concat([[500, 90, 970, L.top - 96], [500, 798, 970, 20], [1462, 100, 20, 710]]), card = grid((x, y) => CARDS.some(c => x >= c[0] && x <= c[0] + c[2] && y >= c[1] && y <= c[1] + c[3])), far = dist(card, 1);
  K.forEach(k => {
    const r = Object.values(L.parts).filter(p => p[0] === k).map(p => p.slice(1)), n = L.names[k], p = L.poly[k] || [], l = L.pipes.map((q, i) => L.whose[q[0]] === k ? [HALF[q[4]]].concat(...L.ways[i].slice(1)) : null).filter(Boolean); r.push(n[2] === 'r' ? [n[0] - n[3], n[1], n[3], 34] : [n[0], n[1], n[3] || 110, 34]);
    r.push(...held(L, k, r));
    raw[k] = grid((x, y) => r.some(a => x >= a[0] && x <= a[0] + a[2] && y >= a[1] && y <= a[1] + a[3]) || p.some(a => inside(a, x, y)) || l.some(a => { for (let i = 1; i < a.length - 3; i += 2) if (seg(x, y, a[i], a[i + 1], a[i + 2], a[i + 3]) <= a[0]) return true; return false; })); near[k] = dist(raw[k], 1);
  });
  K.forEach(k => {
    const others = K.filter(j => j !== k); let m = where(near[k], d => d <= MARGIN + CLOSE); m = where(dist(m, 0), d => d > CLOSE);
    m = holes(m, where(near[k], (d, i) => card[i] || others.some(j => raw[j][i]) || (k === 'primary' && !house[i])));
    m = where(near[k], (d, i) => m[i] && far[i] > 4 && others.every(j => near[j][i] - d >= GAP || near[j][i] > MARGIN + GAP + 4) && (k !== 'primary' || deep[i] > 7));
    m = where(dist(m, 0), d => d > ROUND); m = where(dist(m, 1), d => d <= ROUND);   // round what the cuts left sharp
    out[k] = trace(m).map(p => thin(smooth(p, 7), 0.2));
  });
  return out;
}
/* A reading that stands always and would have its own system's edge through it is held by the backing: both sizes of its text. (The others of a system, seen only
 * while it is open, stand clear of the edge.) */
const HELD = ['imrppyp0wfo', 'imrpq0n2ujv', 'ims3w1lj7n6', 'ims5gq44zgr', 'bdPrtPress'];   // these too: they stand in a gap of their system. Not the coolant flow, which stands among the injection lines
function held(L, k, r) {
  const out = []; Object.entries(L.o.hand || {}).forEach(([size, H]) => Object.entries(H).forEach(([id, h]) => { const q = RD.BoardLayout.READS[id], sm = size === 'small'; if (q[0] !== k || id === 'imsgteavgid' || !(q[1] || HELD.indexOf(id) >= 0)) return;
    const n = NAMES[id].split('|'), lh = sm ? 20 : 17, a = (sm && n[1] || n[0]).length * (sm ? 9.4 : 6.6), b = q[6].length * (sm ? 10.4 : 8), one = /1/.test(h[2]), w = one ? a + b + 6 : Math.max(a, b), x = /r/.test(h[2]) ? h[0] - w : h[0]; out.push([x, h[1] + 2, w, (one ? 1 : 2) * lh - 4]); }));
  return out;
}
const NAMES = (() => { const s = fs.readFileSync(path.join(UI, 'board_cards.js'), 'utf8'), a = s.indexOf('var NAME = {'), b = s.indexOf('};', a); return Function('return ' + s.slice(a + 11, b + 1))(); })();

/* id -> [x, y, system, always, line, how], as board_cards.js reads it */
function place(L, small, backs) {
  const lh = small ? 20 : 17, cw = small ? 10.2 : 6.9, vw = small ? 11.6 : 8.6, R = RD.BoardLayout.READS, bld = poly(L.wall.join(' ')), solid = [], segs = [], out = {}, sys = Object.values(backs || {}).flat().map(p => p.flat());
  Object.entries(L.parts).forEach(([i, p]) => solid.push([i, p[1], p[2], p[1] + p[3], p[2] + p[4]]));
  const rv = L.at.reactorVessel, sg = L.at.steamGenerator, fr = L.flip.reactorVessel, fs2 = L.flip.steamGenerator; solid.push(['reactorVessel', rv.x + (fr ? 14 : 21), rv.y + 88, rv.x + (fr ? 159 : 166), rv.y + 353], ['rods', rv.x + (fr ? 53 : 45), rv.y + 5, rv.x + (fr ? 135 : 127), rv.y + 88], ['steamGenerator', sg.x + (fs2 ? 4 : 26), sg.y + 20, sg.x + (fs2 ? 123 : 145), sg.y + 316]);
  Object.entries(L.jets).forEach(([k, j]) => solid.push(['jet ' + k, ...j]));   // where a leak is drawn
  L.ways.forEach((w, i) => { for (let j = 2; j < w.length; j++) segs.push([w[0], w[j - 1][0], w[j - 1][1], w[j][0], w[j][1], HALF[L.pipes[i][4]]]); });
  if (L.o.fans) { const m = L.o.mirror, x = L.o.fans.map(f => m ? 1978 - f[0] : f[0]); { const c = L.o.mirror ? 1978 - (L.o.wall[0] + L.o.wall[1]) / 2 : (L.o.wall[0] + L.o.wall[1]) / 2, y = L.o.wall[2] + 34; solid.push(['ring', c - 102, y - 2, c + 102, y + 7]); } solid.push(['fans', Math.min(...x) - 10, L.o.fans[0][1] - 10, Math.max(...x) + 10, L.o.fans[0][1] + 10]); }
  const fixed = Object.values(L.cards).map(c => [c[0], c[1], c[0] + c[2], c[1] + c[3]]); Object.values(L.names).forEach(n => { const w = small ? n[4] || n[3] : n[3]; fixed.push(n[2] === 'r' ? [n[0] - w, n[1], n[0], n[1] + (small ? 44 : 38)] : [n[0], n[1], n[0] + w, n[1] + (small ? 44 : 38)]); });
  const rds = Object.entries(R).map(([id, r]) => {
    const nm = (NAMES[id] || '').split('|'), name = small || /k/.test(r[2]) ? nm[1] || nm[0] : nm[0], a = name.length * cw, b = r[6].length * vw, one = /1/.test(r[2]), o = { id, r, w: one ? a + b + 6 : Math.max(a, b), h: one ? lh : 2 * lh, w1: a + b + 6, target: r[3] };
    const hd = ((L.o.hand || {})[small ? 'small' : 'big'] || {})[id]; if (hd) { if (/1/.test(hd[2])) { o.w = o.w1; o.h = lh; } o.hand = hd; return o; }
    if (/i/.test(r[2])) { o.fix = [sg.x + (fs2 ? 108 : 130), sg.y + r[5] - (small ? 4 : 0)]; return o; }
    if (r[3] === '@cold') { const c = ['pms3x37ze9p', 'pms3yu3x86i', 'pmColdSpray', 'pms3yu50gqp', 'pms2kp1148p'].map(q => L.ways.find(z => z[0] === q)).map(z => [z[1], z[z.length - 1]]).sort((p, q) => Math.abs(q[0][0] - q[1][0]) - Math.abs(p[0][0] - p[1][0]))[0]; o.a = [(c[0][0] + c[1][0]) / 2, c[0][1]]; o.free = 1; o.a2 = [L.at.reactorVessel.p.cold[0], c[0][1], L.at[RCPID].p.discharge[0]]; return o; }
    const w = L.ways.find(z => z[0] === r[3]); if (w) { const p = w[1 + r[4]], q = w[2 + r[4]]; o.a = [p[0] + (q[0] - p[0]) * r[5], p[1] + (q[1] - p[1]) * r[5]]; o.seg = [p, q]; return o; }
    const p = L.parts[r[3]] || ['', rv.x + 21, rv.y + 123, 145, 220], f = L.flip[r[3]]; o.a = [p[1] + p[3] * (f ? 1 - r[4] : r[4]), p[2] + p[4] * r[5]]; return o;
  });
  const hit = (a, b, m) => a[0] < b[2] + m && b[0] < a[2] + m && a[1] < b[3] + m && b[1] < a[3] + m, put = {};
  function cost(o, b, line) {
    let c = 0; if (b[0] < (L.o.x0 || 524) || b[2] > (L.o.x1 || 1460) || b[1] < L.top - 2 || b[3] > (L.o.y1 || 794)) return 1e9;
    for (const f of fixed) if (hit(b, f, 3)) return 1e8; for (const k in put) if (k !== o.id) { if (hit(b, put[k].b, 2)) c += 3000; const q = put[k].line; if (q) for (let i = 1; i < q.length; i++) if (hit(b, [Math.min(q[i - 1][0], q[i][0]), Math.min(q[i - 1][1], q[i][1]), Math.max(q[i - 1][0], q[i][0]), Math.max(q[i - 1][1], q[i][1])], 3)) c += 200; }
    for (const s of solid) if (hit(b, [s[1], s[2], s[3], s[4]], 1)) c += 2500; for (const s of segs) if (hit(b, [Math.min(s[1], s[3]) - s[5], Math.min(s[2], s[4]) - s[5], Math.max(s[1], s[3]) + s[5], Math.max(s[2], s[4]) + s[5]], 2)) c += 2500;
    const pts = [[b[0], b[1]], [b[2], b[1]], [b[0], b[3]], [b[2], b[3]], [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]], n = pts.filter(p => inside(bld, p[0], p[1])).length; if (n && n < 5) c += 400; if (c > 2000) return c;
    for (const p of sys) { const m = pts.filter(q => inside(p, q[0], q[1])).length; if (m && m < 5) c += 160; }
    if (line) for (let i = 1; i < line.length; i++) { const [p, q] = [line[i - 1], line[i]], d = Math.hypot(q[0] - p[0], q[1] - p[1]), N = Math.max(1, Math.ceil(d / 4)); c += d; for (let k = 0; k < N; k++) { const x = p[0] + (q[0] - p[0]) * k / N, y = p[1] + (q[1] - p[1]) * k / N;
      for (const s of solid) if (s[0] !== o.target && !/^jet/.test(s[0]) && x > s[1] && x < s[3] && y > s[2] && y < s[4]) c += 22; for (const s of segs) if (s[0] !== o.target && x > Math.min(s[1], s[3]) - s[5] && x < Math.max(s[1], s[3]) + s[5] && y > Math.min(s[2], s[4]) - s[5] && y < Math.max(s[2], s[4]) + s[5]) c += 14; for (const k2 in put) if (k2 !== o.id && x > put[k2].b[0] - 5 && x < put[k2].b[2] + 5 && y > put[k2].b[1] - 2 && y < put[k2].b[3] + 2) c += 60; } }
    return c;
  }
  function best(o) {
    let B = null; const tryIt = (x, y, w, h, line, s, how) => { const c = cost(o, [x, y, x + w, y + h], line) + (line.length > 2 ? 22 : 0) + (how ? 8 : 0); if (!B || c < B.c) B = { c, b: [x, y, x + w, y + h], line, s, how }; };
    const spots = [o.a]; if (o.seg) for (const t of [0.12, 0.3, 0.5, 0.7, 0.88]) spots.push([o.seg[0][0] + (o.seg[1][0] - o.seg[0][0]) * t, o.seg[0][1] + (o.seg[1][1] - o.seg[0][1]) * t]); if (o.a2) for (let x = Math.min(o.a2[0], o.a2[2]) + 6; x < Math.max(o.a2[0], o.a2[2]); x += 8) spots.push([x, o.a2[1]]);
    const forms = [[o.w, o.h, /1/.test(o.r[2])]]; if (!/1/.test(o.r[2])) forms.push([o.w1, lh, true]);
    for (const a of spots) for (const [w, h, one] of forms) { const how = one && !/1/.test(o.r[2]);
      for (let d = 8; d < (small ? 210 : 150); d += small ? 5 : 4) {
        tryIt(a[0] + d, a[1] - h / 2, w, h, [[a[0] + d - 4, a[1]], a], 'l', how); tryIt(a[0] - d - w, a[1] - h / 2, w, h, [[a[0] - d + 4, a[1]], a], 'r', how);
        for (let u = 0; u <= 1; u += 0.125) { const x = a[0] - 6 - u * (w - 12); tryIt(x, a[1] - d - h, w, h, [[a[0], a[1] - d + 1], a], 'b', how); tryIt(x, a[1] + d, w, h, [[a[0], a[1] + d - 1], a], 't', how); }
        for (const e of [-1, 1]) for (let v = 16; v < 110; v += 6) for (const g of [-1, 1]) { const y = a[1] + e * v, x = g > 0 ? a[0] + d : a[0] - d - w; tryIt(x, y - h / 2, w, h, [[g > 0 ? x - 4 : x + w + 4, y], [a[0], y], a], g > 0 ? 'l' : 'r', how); }
      } }
    return B;
  }
  rds.filter(o => o.fix).forEach(o => { put[o.id] = { b: [o.fix[0] - o.w, o.fix[1], o.fix[0], o.fix[1] + lh], fix: 1, c: 0 }; });
  rds.filter(o => o.hand).forEach(o => { const q = o.hand, x = /r/.test(q[2]) ? q[0] - o.w : q[0]; put[o.id] = { b: [x, q[1], x + o.w, q[1] + o.h], fix: 1, c: 0, line: q[3] }; });
  const first = o => o.r[1] + (small && o.id === 'imrr4g29a7c' ? 4 : small && /imrppyp0wfo|imrpq0n2ujv/.test(o.id) ? 2 : 0);   // the crowded corners choose first in a small window
  const go = rds.filter(o => !o.fix && !o.hand).sort((a, b) => first(b) - first(a)); for (let n = 0; n < 4; n++) go.forEach(o => { delete put[o.id]; put[o.id] = best(o); });
  let len = 0, bad = []; rds.forEach(o => { const p = put[o.id], f = v => +v.toFixed(1); if (o.hand) { out[o.id] = [o.hand[0], o.hand[1], o.r[0], o.r[1], o.hand[3], o.r[2] + o.hand[2]]; return; } if (p.fix) { out[o.id] = [f(o.fix[0]), f(o.fix[1]), o.r[0], o.r[1], null, o.r[2]]; return; } if (p.c > 1500) bad.push(o.id); for (let i = 1; i < p.line.length; i++) len += Math.hypot(p.line[i][0] - p.line[i - 1][0], p.line[i][1] - p.line[i - 1][1]); const r = p.s === 'r'; out[o.id] = [f(r ? p.b[2] : p.b[0]), f(p.b[1]), o.r[0], o.r[1], p.line.map(q => q.map(f)), o.r[2] + (p.how ? '1' : '') + (r ? 'r' : '')]; });
  return { tags: out, put, len, bad };
}
const RCPID = 'imrobpq4a70';
module.exports = { span: (x, w, h) => { X0 = x; W = w; H = h; }, outlines, place, poly, inside, seg };
if (require.main === module) {
  const made = {}; Object.keys(RD.BoardLayout.SETS).filter(k => !process.env.ONLY || k === process.env.ONLY).forEach(k => { const L = RD.BoardLayout.build(k), o = outlines(L), d = {}; Object.keys(o).forEach(i => { d[i] = o[i].map(p => 'M' + p.map(q => q.map(v => +v.toFixed(1)).join(' ')).join('L') + 'Z').join(''); }); const big = place(L, false, o), sm = place(RD.BoardLayout.build(k, true), true, o);
    console.log(k, Object.keys(o).map(i => i + ' ' + o[i].length).join(', '), 'lines', big.len.toFixed(0), sm.len.toFixed(0), 'no free place:', big.bad.concat(sm.bad.map(i => i + ' (small)')).join() || 'none'); made[k] = { outline: d, tags: big.tags, tagsSmall: sm.tags }; });
  fs.writeFileSync(OUT, '/* Written by tools/board_card_outlines.js from ui/board_layout.js. Do not edit. */\nRD.BoardLayout.made = {\n' + Object.keys(made).map(k => k + ': {\n outline: {\n' + Object.entries(made[k].outline).map(([i, v]) => '  ' + i + ": '" + v + "'").join(',\n') + ' },\n tags: ' + JSON.stringify(made[k].tags) + ',\n tagsSmall: ' + JSON.stringify(made[k].tagsSmall) + ' }').join(',\n') + '\n};\n');
}
