/* RD.BoardGauges: the six gauges at the top of the new desktop board (ui/board_cards.js), and, at a small size, the row of six for the phone.
 *
 * Owner, 2026-12-25: "My reasoning for the bar at the bottom is so the player who is unfamiliar with nuc plants knows when they are in the correct parameters and if they
 * are going out of them or getting close to a trip."; "They grey sections are acceptable but not optimal. Green is optimal. Yellow is when you get alerts and red area is a
 * trip."; "I like dull green with bright green"; "Putting the zones in the trend line area would let people know how fast they are approaching the next zone."
 *
 * THE RULE OF THE ZONES: bright green best, dull green acceptable, yellow from where an alarm comes, red from where a trip comes. The alarms and trips are the running
 * plant's own tables, read with every snapshot (limits()); none is typed here. Two critical alarms that are no trip are red as well: RED below.
 *
 * It stands in for the Indicator Panel, with the same build / update / reset, only while the new board is on (ui/board_choice.js: ?board=new, for 1.13).
 * Bar, bands, number, word, marker and dot all come from ONE list of zones and ONE held zone, so they cannot say two things. */
(function () {
  'use strict';
  var RD = window.RD = window.RD || {}, NS = 'http://www.w3.org/2000/svg';
  var BAR = { best: '#43b57c', ok: '#1f5a3e', alarm: '#d0a238', trip: '#b5432c' }, NUM = { best: '#74dc9c', ok: '#4b9f72', alarm: '#ffd166', trip: '#ff6a4d' };
  var BACK = { best: 0.26, ok: 0.5, alarm: 0.3, trip: 0.42 }, EDGE = { ok: '#3f8a66', alarm: '#d0a238', trip: '#d9583c' }, RANK = { best: 0, ok: 1, alarm: 2, trip: 3 };
  /* a critical alarm that is no trip, drawn red all the same. The pressurizer line waits for the owner's word (2026-12-25): take it out and an empty pressurizer is yellow */
  var RED = {
    ims2immxl2s: 'subcooling_lost',
    ims2immon9z: 'pzr_level_lolo'
  };
  var K_IR = 8.333e-3, SR = K_IR / 2.6e11;   // amps at 100 % power, and amps per count of the source range (engines/pwr2/pwr2_true_state.js NIS)
  var WIN = 180, HIST = 600, /* the line under the number shows the last ten minutes too (owner, 2026-12-27: "I think the vital gauge strip charts should show 10 minutes"); while the run is younger it is as long as the run, three minutes at least */ NB = 60, SHOW = 0.72, LEAST = 0.15, NOALARM = 5;   // s: the least the trend shows, and the most, for the large view as well; parts of the trend; the part of its height data and edges take; its least span of the bar; points of yellow before a trip that has no alarm
  var G = {
    imrzl4b7g9m: { name: 'Reactor power', phone: 'Power', ins: 'power_range', dead: 1, say: 'The rate of fission in the core, as a share of full power.' },
    ims2immk7ks: { name: 'Coolant temp', phone: 'Coolant', ins: 'tavg', dev: 'tavg_tref_dev', ref: function (s) { return s.instruments.tref; }, fam: 'temp', dead: 1, say: 'The average temperature of the water entering and leaving the reactor.' },
    ims2immxl2s: { name: 'Subcooling', phone: 'Subcool', ins: 'subcooling_margin', fam: 'tempd', dead: 1.5, word: 'BOILING', to: ' to boiling', toPh: ' to boil', say: 'How far the reactor coolant is below its boiling temperature.' },
    ims2immsvn6: { name: 'Primary pressure', phone: 'Pressure', ins: 'primary_pressure', fam: 'press', dead: 8, block: 'lo_press', say: 'Pressure keeps the hot coolant from boiling.' },
    ims2immon9z: { name: 'Pressurizer level', phone: 'Pressurizer', ins: 'pzr_level', dev: 'pzr_level_dev', ref: function (s) { return (s.control_state || {}).pzr_level_program_pct; }, dead: 1.5, word: 'TOO LOW', say: 'Normally shows how much water the reactor coolant system holds.' },
    ims2imn1nny: { name: 'Steam gen. level', phone: 'Steam gen.', ins: 'sg_level', dead: 1.5, say: 'Water here carries the reactor heat away.' }
  };
  /* two readings beside the rods' keys (ui/board_ctl.js): the same limits and colours. Not enumerable: whoever goes through G means the six */
  Object.defineProperty(G, 'pp_dref', { value: { name: 'ΔREF', ins: 'tavg_tref_dev', fam: 'tempd1', dead: 1, say: 'Coolant temp minus its target. The target rises with the load.' } });
  Object.defineProperty(G, 'pp_sur', { value: { name: 'Startup rate', ins: 'startup_rate', fam: 'dpm', dead: 9, say: 'How fast the neutrons multiply.' } });
  var SAY_LOW = 'Below 1 % power, a neutron detector shows what the reactor does.';
  var FAM = {
    temp: { US: { u: '°F', f: function (v) { return v * 1.8 + 32; }, q: 1, d: 0, r: 0 }, SI: { u: '°C', f: function (v) { return v; }, q: 0.5, d: 0, r: 0 } },
    tempd: { US: { u: '°F', f: function (v) { return v * 1.8; }, q: 1, d: 0, r: 0 }, SI: { u: '°C', f: function (v) { return v; }, q: 0.5, d: 0, r: 0 } },
    tempd1: { US: { u: '°F', f: function (v) { return v * 1.8; }, q: 1, d: 1, r: 0 }, SI: { u: '°C', f: function (v) { return v; }, q: 0.5, d: 1, r: 1 } },
    dpm: { US: { u: 'DPM', f: function (v) { return v; }, q: 0.05, d: 2, r: 1 }, SI: { u: 'DPM', f: function (v) { return v; }, q: 0.05, d: 2, r: 1 } },
    press: { US: { u: 'psi', f: function (v) { return v * 145.0377; }, q: 1, d: 0, r: 0 }, SI: { u: 'MPa', f: function (v) { return v; }, q: 0.01, d: 2, r: 2 } },
    pct: { u: '%', f: function (v) { return v; }, q: 1, d: 0, r: 0 }
  };
  function famOf(id, si) { var g = G[id]; return g.fam ? FAM[g.fam][si ? 'SI' : 'US'] : FAM.pct; }
  function fin(v) { return typeof v === 'number' && isFinite(v); }
  function lg(v) { return Math.log(Math.max(v, 1e-13)) / Math.LN10; }

  /* ---- the plant's own limits ---- */
  /* the plant's alarm table says when a row counts and when it is only expected; read as layers/control/control_kernel.js reads it */
  function holds(c, I) {
    if (!c) return true; if (Array.isArray(c)) return c.every(function (x) { return holds(x, I); });
    if (typeof c === 'string') return c.charAt(0) === '!' ? !holds(c.slice(1), I) : !!I[c];
    if (c.instrument && c.in) return c.in.indexOf(I[c.instrument]) >= 0;
    return !c.instrument || !c.direction || (c.direction === 'low' ? I[c.instrument] < c.setpoint : I[c.instrument] > c.setpoint);
  }
  function expected(a, I) { var r = (a.reclassify || []).filter(function (x) { return holds(x.condition || x, I); })[0]; return ((r && r.priority) || a.priority) === 'status'; }
  /* where alarm and trip start, in the plant's units: al / ah the first alarm below / above, tl / th the first trip, loTrip whether the low red is a trip */
  function limits(id, s, rows) {
    var g = G[id], I = s.instruments || {}, ref = g.ref ? g.ref(s) : null, o = { al: null, ah: null, tl: null, th: null, loTrip: false }, low = function (k, v) { o[k] = o[k] == null ? v : Math.max(o[k], v); }, high = function (k, v) { o[k] = o[k] == null ? v : Math.min(o[k], v); };
    (rows || []).forEach(function (a) {
      var v = a.instrument === g.ins ? a.setpoint : g.dev && a.instrument === g.dev && fin(ref) ? ref + a.setpoint : null;
      if (!fin(a.setpoint) || !fin(v) || !/^(low|high)$/.test(a.direction) || !holds(a.condition, I) || expected(a, I)) return;
      if (a.direction === 'low') { low('al', v); if (a.id === RED[id]) low('tl', v); } else high('ah', v);
    });
    ((s.rps_state || {}).trip_setpoints || []).forEach(function (r) {
      if (r.instrument !== g.ins || !r.armed || !fin(r.setpoint)) return;
      if (r.direction === 'low') { if (o.tl == null || r.setpoint >= o.tl) o.loTrip = true; low('tl', r.setpoint); } else high('th', r.setpoint);
    });
    return o;
  }
  /* everything the drawing needs of one gauge, in the units shown: limits, best and the bar's ends. p: the props of today's tile, whose best range and ends are kept */
  function frame(id, s, rows, p, si, startup) {
    var L = limits(id, s, rows), f = famOf(id, si), I = s.instruments || {}, B = (s.rps_state || {}).trip_block_status || {}, mode = I.plant_mode, o = { loTrip: L.loTrip, off: I.rps_scrammed === true, span: 0 }, k;
    if (startup) {   // the intermediate range, in amps on a logarithmic scale; the source range trip comes first until it is blocked
      o = { log: true, nl: null, nh: lg(0.08 * K_IR), al: null, tl: null, th: null, ah: null, lo: -11, hi: -2 };
      var ir = B.ir_high || {}, sr = B.sr_high || {}, srOn = I.sr_energized && !sr.blocked && fin(sr.setpoint);
      if (!ir.blocked && fin(ir.setpoint)) { o.th = lg(ir.setpoint / 100 * K_IR); o.ah = lg((ir.setpoint - NOALARM) / 100 * K_IR); o.end = Math.round(ir.setpoint) + '%'; }
      if (srOn && (o.th == null || lg(sr.setpoint * SR) < o.th)) { o.th = lg(sr.setpoint * SR); o.ah = o.th; (rows || []).forEach(function (a) { if (a.instrument === 'source_range' && a.direction === 'high' && fin(a.setpoint)) o.ah = Math.min(o.ah, lg(a.setpoint * SR)); }); o.end = amps(sr.setpoint * SR, 0); o.hi = Math.ceil(o.th) + 0.5; }
      if (o.ah != null) o.nh = Math.min(o.nh, o.ah);
      return o;
    }
    ['al', 'ah', 'tl', 'th'].forEach(function (q) { o[q] = L[q] == null ? null : f.f(L[q]); });
    o.nl = p.normLo; o.nh = p.normHi; o.lo = p.min; o.hi = p.max;
    if (id === 'imrzl4b7g9m') { o.nl = null; o.nh = 101; var irT = B.ir_high || {}; if (!irT.blocked && fin(irT.setpoint)) o.th = o.th == null ? irT.setpoint : Math.min(o.th, irT.setpoint);   /* the intermediate range trip reads its own detector, in the same percent; until it is blocked it comes first */ if (o.th != null && o.th < 50) { k = (B.pr_low_setpoint || {}).permissive_pct; o.nh = fin(k) ? k : 8; } }
    if (id === 'ims2immk7ks') { if (mode >= 5) o.nl = null; else { o.lo = f.f(mode >= 4 ? 65.6 : 274.44); o.hi = f.f(315.56); } }   // 526 to 600 °F, so that both alarms stand on the bar; 150 to 600 in Mode 4
    if (id === 'ims2immxl2s') { o.nh = null; if (mode >= 4) o.hi = f.f(222.2); }   // a cold plant stands far from boiling: up to 400 °F
    if (o.th != null && (o.ah == null || o.ah >= o.th)) o.ah = Math.max(o.th - (G[id].fam ? 0.05 * (o.hi - o.lo) : NOALARM), o.nh == null ? -Infinity : o.nh);   // a trip with no alarm before it: the last points before it are yellow
    if (o.tl != null && (o.al == null || o.al <= o.tl)) o.al = o.tl + (G[id].fam ? 0.05 * (o.hi - o.lo) : NOALARM);
    if (o.nl != null && o.al != null) o.nl = Math.max(o.nl, o.al); if (o.nh != null && o.ah != null) o.nh = Math.min(o.nh, o.ah); if (o.nl != null && o.nh != null && o.nh < o.nl) o.nh = o.nl;
    if (G[id].block && L.tl == null && (s.rps_state || {}).trip_blocks && s.rps_state.trip_blocks[G[id].block]) o.blocked = true;   // not while another low trip (safety injection) still stands
    return o;
  }
  /* the zones from low to high, without gaps; q says on which side of best a zone stands */
  function zonesOf(o) {
    var Z = [], at = -Infinity, add = function (b, c, q) { if (b > at) { Z.push({ a: at, b: b, c: c, q: q }); at = b; } };
    if (o.tl != null) add(o.tl, 'trip', -1); if (o.al != null) add(o.al, 'alarm', -1); if (o.nl != null) add(o.nl, 'ok', -1);
    add(o.nh == null ? Infinity : o.nh, 'best', 0); if (o.ah != null) add(o.ah, 'ok', 1); else add(Infinity, 'ok', 1); if (o.th != null) { add(o.th, 'alarm', 1); add(Infinity, 'trip', 1); } else add(Infinity, 'alarm', 1);
    return Z;
  }
  /* The zone of the reading. A worse one counts at once, with the alarm; the way back only when the reading is clear of the edge by 1 % of the bar, or noise at an edge would flicker. */
  function zoneAt(Z, v, held, hy) {
    var i = 0, h; while (i < Z.length - 1 && v >= Z[i].b) i++;
    if (held && (Z[i].c !== held.c || Z[i].q !== held.q)) { h = Z.filter(function (z) { return z.c === held.c && z.q === held.q; })[0]; if (h && RANK[Z[i].c] < RANK[h.c] && v >= h.a - hy && v < h.b + hy) return h; }
    return Z[i];
  }
  function amps(v, d) { var t = v.toExponential(d == null ? 1 : d); return t.replace('e+0', '').replace('e+', 'e'); }
  function whole(v) { return String(Math.round(v)).replace('-0', '0'); }
  function show(v, d) { return d ? v.toFixed(d) : whole(v); }
  /* n: the difference of the two figures as they are read on the board, at least one step */
  function off(v, x, f) { var k = Math.pow(10, f.d), n = Math.max(1, Math.abs(Math.round(v * k) - Math.round(x * k))); return f.d ? (n / k).toFixed(f.d) : String(n); }
  /* WHICH ALARM "N to low" COUNTS TO (play-test 2026-12-26: with the setting at 2180 psi, pressure falling through 2210, it counted to the high alarm, 90 away, and the low one was 61 away and coming): the one
   * the reading moves toward; at rest, or with no alarm on that side, the nearer one. was: the side counted now, kept until the other is nearer by 2 % of the bar. dir: the sign of the rate, which has its own play. */
  function aimOf(o, v, dir, was) {
    if (o.al == null || o.ah == null) return o.al != null ? -1 : 1; if (dir) return dir < 0 ? -1 : 1;
    var d = (o.ah - v) - (v - o.al), play = was ? 0.02 * (o.hi - o.lo) : 0; return d > play ? -1 : d < -play ? 1 : was || (d > 0 ? -1 : 1);
  }
  /* aim: the side of that alarm, -1 low, 1 high; without it the side the zone stands on. After a trip no trip is counted down to: the reactor has tripped */
  function wordOf(id, o, z, v, f, ph, wd, aim) {
    var g = G[id], lim, low = z.q < 0;
    if (o.log) return z.c === 'trip' ? 'PAST TRIP' : z.c === 'alarm' ? 'NEAR TRIP' : '';
    if (z.c === 'trip') return low && !o.loTrip ? g.word : 'PAST TRIP';
    if (z.c === 'alarm') { lim = low ? o.tl : o.th; if (low && g.to) return off(v, o.tl, f) + (ph ? g.toPh : g.to); return lim != null && !o.off && (!low || o.loTrip) ? off(v, lim, f) + ' to trip' : low ? 'LOW' : 'HIGH'; }
    if (o.blocked) return ph || wd ? 'BLOCKED' : 'TRIP BLOCKED';
    if (z.c === 'ok') { var dn = aim ? aim < 0 : low; lim = dn ? o.al : o.ah; return lim == null ? '' : off(v, lim, f) + (dn ? ' to low' : ' to high'); }
    return '';
  }
  /* slope of a straight line through the last 60 s of plant time, per minute */
  function slope(H, t) {
    var n = 0, a = 0, b = 0, c = 0, d = 0, i, x, y; for (i = H.length - 1; i >= 0 && H[i].t >= t - 60; i--) { x = H[i].t - t; y = H[i].v; n++; a += x; b += y; c += x * x; d += x * y; }
    var q = n * c - a * a; return n < 3 || !(q > 1e-6) || H[Math.max(0, i + 1)].t > t - 10 ? 0 : 60 * (n * d - a * b) / q;
  }
  function rateText(r, f) { var a = Math.abs(r), t = f.r ? a.toFixed(f.r) : a >= 100 ? String(Math.round(a / 10) * 10) : String(Math.max(1, Math.round(a))); return (r < 0 ? '−' : '+') + t + '/min'; }

  /* ---- THE WINDOW OF THE TREND ----
   * w: the window now ({ lo, hi } or null). Data and the next edge take SHOW of its height. It is set anew only when the reading comes into another zone, the line would
   * leave it, or, after a long calm, when the line fills little of it. Then the edge that is next in the direction of travel is in it, or at rest the nearest one. */
  function want(Z, mn, mx, v, dir, span, log) {
    var E = [], S = [mn, mx], up, dn; Z.forEach(function (z) { if (isFinite(z.b)) E.push(z.b); }); E.forEach(function (e) { if (e > v && (up == null || e < up)) up = e; if (e <= v && (dn == null || e > dn)) dn = e; });
    if (dir > 0 && up != null) S.push(up); else if (dir < 0 && dn != null) S.push(dn); else { var near = up == null ? dn : dn == null ? up : up - v < v - dn ? up : dn, far = near === up ? dn : up; if (near != null) S.push(near); if (far != null && Math.abs(far - near) <= 0.3 * span) S.push(far); }
    var lo = Math.min.apply(0, S), hi = Math.max.apply(0, S), sp = Math.max((hi - lo) / SHOW, log ? 2 : LEAST * span), m = (lo + hi) / 2;
    return { lo: m - sp / 2, hi: m + sp / 2 };
  }
  /* Tried in motion on five recorded runs (at rest, raising power, cold leg break, tube rupture, slow pressure fall) at 1x to 600x, all six gauges together: setting it anew on every change of
   * direction as well moved it 16 times while power was raised, without that 5 times; 11 against 3 in the slow fall. So the direction is only asked when it is set anew. */
  var CALM = 30, AIM = 3;   // s of the player's time; AIM: the alarm counted to does not change sooner
  function windowOf(W, Z, z, mn, mx, v, dir, span, log, now) {
    var n = W && W.n, why = null, t, half; W = W || { quiet: now, count: 0 };
    if (!n || W.log !== !!log || W.span !== span) why = 'new'; else {
      t = want(Z, mn, mx, v, dir, span, log); half = t.hi - t.lo < 0.55 * (n.hi - n.lo);
      if (mn < n.lo || mx > n.hi) why = 'data'; else if (W.c !== z.c + z.q) { if (half || t.lo + 0.14 * (t.hi - t.lo) < n.lo || t.hi - 0.14 * (t.hi - t.lo) > n.hi) why = 'zone'; else W.c = z.c + z.q; }   // the next edge is in the picture already: it stays
      if (!half) W.quiet = now; else if (!why && now - W.quiet > CALM) why = 'calm';
    }
    if (why) {
      t = want(Z, mn, mx, v, dir, span, log);
      if (why === 'data') { var lead = 0.2 * (t.hi - t.lo); if (mx > n.hi) t.hi = Math.max(t.hi, mx + lead); if (mn < n.lo) t.lo = Math.min(t.lo, mn - lead); }   // room ahead, so that a line on its way does not ask again at once
      W.n = t; W.c = z.c + z.q; W.span = span; W.log = !!log; W.quiet = now; W.why = why; W.count++;
    }
    return W;
  }

  /* ---- THE LOOK ON THE DESKTOP: AN ARC, THE NUMBER IN IT, THE TREND ----
   * Owner, 2026-12-26: "the new vital gauges seem hard to see in some ways.the stirps are small, the bands at the bottom are sometimes very narrow."; "what about a round gauge with a number in the middle
   * and the trendline under? the gauge would be kind of like the strip but in an arc". The zones are stretched on the arc, where no time is drawn, so that none is under ZMIN px; the pointer is exact at every
   * limit. The scale of the trend is straight, so that a steady fall is a straight line. arcOf() and trendOf() know nothing of the six gauges: other panels may use them. The phone keeps bar and bands. */
  var ZMIN = 11, CYAN = '#5fe0ff', TALLER = { stack: 20, mini: 33 };   /* how much higher than 720 the board is for it: ui/board_cards.js */
  /* places from P to R for the zones: in proportion, but none under the length min; on1: the place of a value, exact at every limit */
  function spread(Z, lo, hi, P, R, min) {
    var V = Z.map(function (z) { return { z: z, a: Math.max(lo, z.a), b: Math.min(hi, z.b) }; }).filter(function (q) { return q.b > q.a; }), free = V.slice(), full = R - P, k, go = true, at = P; min = Math.min(min, full / Math.max(1, V.length));
    while (go && free.length) { go = false; k = full / free.reduce(function (q, e) { return q + e.b - e.a; }, 0); free = free.filter(function (e) { if ((e.b - e.a) * k < min) { e.w = min; full -= min; go = true; return false; } return true; }); }
    free.forEach(function (e) { e.w = (e.b - e.a) * k; }); V.forEach(function (e) { e.x = at; at += e.w; }); return V;
  }
  function on1(V, lo, hi) { return function (v) { v = Math.max(lo, Math.min(hi, v)); var e = V.filter(function (q) { return v <= q.b; })[0] || V[V.length - 1]; return e.x + (v - e.a) / (e.b - e.a) * e.w; }; }

  /* AN ARC. arcOf(g) draws into the SVG group g; draw(q): cx, cy, r (middle of the band), w (its width); zones [{ a, b, c }] from low to high; lo, hi the ends; top: the value at 12 o'clock, or null;
   * value, or null; color: of the pointer; range { lo, hi }: the step's, either may be missing; tick: a value marked in white; min: least length of a zone; deg: 140. at(v): the place of a value, [x, y] on the band */
  function arcOf(host) {
    var band = sv('g', { 'class': 'bg-bar', fill: 'none' }, host), goal = sv('g', { 'class': 'bg-goal', 'stroke-linejoin': 'round', fill: 'none' }, host), mark = sv('path', { 'class': 'bg-mark', stroke: '#05080b', 'stroke-width': 1, 'stroke-linejoin': 'round' }, host), was = '', me = { at: null, draw: draw };
    function draw(q) {
      var A = (q.deg || 140) * Math.PI / 180, a0 = (Math.PI + A) / 2, len = q.r * A, min = q.min || 0, none = q.value == null, R = q.range, mid = q.top != null && q.top > q.lo && q.top < q.hi, w = q.w;
      var pt = function (x, r) { var g = a0 - x / q.r; return n1(q.cx + r * Math.cos(g)) + ' ' + n1(q.cy - r * Math.sin(g)); }, arc = function (a, b, r) { return pt(a, r) + 'A' + n1(r) + ' ' + n1(r) + ' 0 ' + (b - a > q.r * Math.PI ? 1 : 0) + ' 1 ' + pt(b, r); };
      var key = [q.cx, q.cy, q.r, w, A, q.lo, q.hi, q.top, min, none, q.tick == null ? '' : Math.round(q.tick * 2), R && [R.lo, R.hi], q.zones.map(function (z) { return z.c + z.b; })].join();
      if (key !== was) {
        was = key; var V = mid ? spread(q.zones, q.lo, q.top, 0, len / 2, min).concat(spread(q.zones, q.top, q.hi, len / 2, len, min)) : spread(q.zones, q.lo, q.hi, 0, len, min), own = function (j) { return V[j] && V[j + 1] && V[j].z === V[j + 1].z; }, n = 0; me.on = on1(V, q.lo, q.hi);
        V.forEach(function (e, j) { var p = pool(band, n++, 'path'); put(p, 'd', 'M' + arc(e.x + (j && !own(j - 1) ? 0.6 : 0), e.x + e.w - (j < V.length - 1 ? own(j) ? -0.3 : 0.6 : 0), q.r)); put(p, 'stroke-width', w); put(p, 'stroke', none ? '#263644' : BAR[e.z.c]); put(p, 'data-zone', none ? 'none' : e.z.c); put(p, 'data-len', n1(e.w)); }); trim(band, n); n = 0;
        if (R) { var a = R.lo == null ? 0 : me.on(R.lo), b = R.hi == null ? len : me.on(R.hi), g = pool(goal, n++, 'path'), o = q.r + w / 2 + w * 0.16; put(g, 'd', 'M' + pt(a, q.r - w * 0.55) + 'L' + arc(a, b, o) + 'L' + pt(b, q.r - w * 0.55)); put(g, 'stroke', CYAN); put(g, 'stroke-width', n1(w * 0.2)); }
        if (q.tick != null && !none) { var t = me.on(q.tick), k = pool(goal, n++, 'path'); put(k, 'd', 'M' + pt(t, q.r - w / 2) + 'L' + pt(t, q.r + w / 2)); put(k, 'stroke', '#dfe7ec'); put(k, 'stroke-width', n1(w * 0.18)); } trim(goal, n);
      }
      if (none) { put(mark, 'd', ''); return me; }
      var x = me.on(q.value), t0 = a0 - x / q.r, h = w * 0.44, r = q.r - w * 0.8, bx = q.cx + r * Math.cos(t0), by = q.cy - r * Math.sin(t0), dx = Math.sin(t0) * h, dy = Math.cos(t0) * h; put(mark, 'd', 'M' + pt(x, q.r + w * 0.34) + 'L' + n1(bx + dx) + ' ' + n1(by + dy) + 'L' + n1(bx - dx) + ' ' + n1(by - dy) + 'z');
      put(mark, 'fill', q.color || '#fff'); put(mark, 'data-out', q.value < q.lo ? -1 : q.value > q.hi ? 1 : 0); me.angle = t0; return me;
    }
    return me;
  }

  /* THE SCALE OF A TREND: the whole line, the step's range, and the next alarm or trip if it is not far */
  function limitsIn(Z) { var c = []; Z.forEach(function (z, i) { if (!i) return; var y = Z[i - 1]; if (z.q > 0 && RANK[z.c] > 1) c.push({ v: z.a, c: z.c }); else if (y.q < 0 && RANK[y.c] > 1) c.push({ v: z.a, c: y.c }); }); return c; }
  function nextOf(Z, v, dir) { var w = function (e) { return Math.abs(e.v - v) * (dir && (e.v - v) * dir < 0 ? 3 : 1); }; return limitsIn(Z).sort(function (p, q) { return w(p) - w(q); })[0] || null; }
  function plain(Z, v, mn, mx, dir, span, log, R, zero) {
    var S = [v, mn, mx], c = nextOf(Z, v, dir); if (R) S.push(R.lo == null ? v : R.lo, R.hi == null ? v : R.hi); if (c && Math.abs(c.v - v) < (log ? 3 : 0.25 * span)) S.push(c.v);
    var lo = Math.min.apply(0, S), hi = Math.max.apply(0, S), h = Math.max((hi - lo) / 0.74, log ? 2 : 0.12 * span), k = (lo + hi) / 2; if (!dir && !R && mx - mn < 0.1 * span) { h = 2.7 * Math.max(hi - v, v - lo, 0.044 * span); k = v; } lo = k - h / 2; if (zero && lo < -0.1 * h) lo = -0.1 * h; return { lo: lo, hi: lo + h };
  }
  /* set anew only when the line nears the edge, the reading comes into another zone whose next limit is not in the picture, the step asks for another range, or after a long calm */
  function fitted(W, Z, zone, mn, mx, v, dir, span, log, R, zero, wall) {
    var n = W && W.n, why = null, t = plain(Z, v, mn, mx, dir, span, log, R, zero), h, rk = R ? [R.lo == null, R.hi == null, R.id].join() : ''; W = W || { quiet: wall, count: 0 };
    if (!n || W.log !== !!log || W.span !== span || W.rk !== rk) why = 'new'; else {
      h = n.hi - n.lo; var other = t.lo < n.lo - 0.1 * h || t.hi > n.hi + 0.1 * h || t.hi - t.lo < 0.7 * h, gone = function (e) { return e != null && (e < n.lo || e > n.hi); };
      if (v < n.lo + 0.05 * h && !(zero && n.lo < 0) || v > n.hi - 0.05 * h || mn < n.lo || mx > n.hi) why = 'edge'; else if (W.c !== zone) { if (other) why = 'zone'; else W.c = zone; } else if (R && other && (gone(R.lo) || gone(R.hi)) && wall - W.quiet > 3) why = 'step';
      if (!why) { if (!other) W.quiet = wall; else if (wall - W.quiet > CALM) why = 'calm'; }
    }
    if (why === 'edge') { var ahead = 0.2 * (t.hi - t.lo); if (mx > n.hi || v > n.hi - 0.05 * h) t.hi += ahead; if (mn < n.lo || v < n.lo + 0.05 * h) t.lo = zero ? Math.max(Math.min(t.lo, -0.1 * (t.hi - t.lo)), t.lo - ahead) : t.lo - ahead; }   // room ahead, or a line on its way asks again at once
    if (why) { if (n && t.lo === n.lo && t.hi === n.hi) return W; W.n = t; W.c = zone; W.rk = rk; W.span = span; W.log = !!log; W.quiet = wall; W.why = why; W.count++; }
    return W;
  }
  /* A TREND. trendOf(g) draws into the SVG group g; draw(q): box [x0, y0, x1, y1]; t: plant time, s; sec: how long; parts: Memory.last(t, sec); F: from what is remembered to what is shown; value (shown), zone: any key of the
   * zone it is in; zones; span: the whole scale, hi - lo; dir: -1, 0, 1, the way the reading goes; range { lo, hi, id } and past [Memory, Memory]: where its two edges stood; color: of the dot; fig: size of the figures at the right,
   * 0 for none; show(v): a figure; log, zero (nothing under 0); wall: the player's clock, s; still: no glide */
  function trendOf(host) {
    var ground = sv('rect', { fill: '#0a1118' }, host), edge = sv('g', { 'class': 'bg-edges', fill: 'none' }, host), goal = sv('g', { 'class': 'bg-keep', fill: 'none', stroke: CYAN, 'stroke-linejoin': 'round' }, host), cast = sv('polyline', { fill: 'none', stroke: '#05080b', 'stroke-opacity': 0.75, 'stroke-width': 4.4, 'stroke-linejoin': 'round' }, host);
    var line = sv('polyline', { 'class': 'bg-line', fill: 'none', stroke: '#f2f7fa', 'stroke-width': 2.1, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, host), figs = sv('g', { 'class': 'bg-figs', 'text-anchor': 'end', stroke: '#081018', 'stroke-width': 3, 'stroke-opacity': 0.8, 'paint-order': 'stroke' }, host), dot = sv('circle', { 'class': 'bg-dot', stroke: '#05080b', 'stroke-width': 0.8 }, host);
    var win = null, view = null, ease = null, lineT = null, lineY = 0, was = '', me = { draw: draw, state: function () { return { window: view, count: win && win.count, why: win && win.why }; }, reset: function () { win = view = ease = lineT = null; } };
    function draw(q) {
      var x0 = q.box[0], a = q.box[1], xr = q.box[2], b = q.box[3], v = q.value, R = q.range, F = q.F || function (e) { return e; }, fs = q.fig || 0, n = 0, m = 0; put(ground, 'x', n1(x0)); put(ground, 'y', n1(a)); put(ground, 'width', n1(xr - x0)); put(ground, 'height', n1(b - a));
      if (v == null || !q.parts.length) { [line, cast].forEach(function (e) { put(e, 'points', ''); }); trim(edge, 0); trim(goal, 0); trim(figs, 0); put(dot, 'r', 0); lineT = null; return me; }
      var mn = v, mx = v; q.parts.forEach(function (e) { var g = F(e.v / e.n); mn = Math.min(mn, g); mx = Math.max(mx, g); }); var c0 = win && win.count; win = fitted(win, q.zones, q.zone, mn, mx, v, q.dir || 0, q.span, q.log, R, q.zero, q.wall);
      if (win.count !== c0) { ease = view && !q.still ? { from: view, at: q.wall } : null; if (!ease) view = win.n; }
      if (ease) { var e = Math.min(1, (q.wall - ease.at) / 0.5), k = e * e * (3 - 2 * e); view = { lo: ease.from.lo + (win.n.lo - ease.from.lo) * k, hi: ease.from.hi + (win.n.hi - ease.from.hi) * k }; if (e >= 1) { ease = null; view = win.n; } else if (mn < view.lo || mx > view.hi) view = { lo: Math.min(view.lo, mn), hi: Math.max(view.hi, mx) }; }   // the line is never cut
      var Y = function (e) { return Math.max(a, Math.min(b, b - (e - view.lo) / (view.hi - view.lo) * (b - a))); }, inside = function (e) { return e != null && e > view.lo - 1e-9 && e < view.hi + 1e-9; }, lim = limitsIn(q.zones).filter(function (l) { return inside(l.v); }), nx = lim.length ? nextOf(q.zones, v, q.dir) : null; if (nx && !inside(nx.v)) nx = lim[0];
      var L = []; if (R) ['lo', 'hi'].forEach(function (s) { if (inside(R[s])) L.push({ v: R[s], f: CYAN, w: 700 }); }); if (nx) L.push({ v: nx.v, f: nx.c === 'trip' ? '#ffab98' : '#ffdc8c', w: 500, lim: nx.c });
      var room = fs ? Math.max.apply(0, L.map(function (l) { return q.show(l.v).length; }).concat(3)) * 0.62 * fs + 5 : 3, x1 = xr - room - (R ? 5 : 1), y = Y(v), key = [view.lo, view.hi, x0, x1, a, b, R && [R.lo, R.hi], nx && nx.v].join(), at = [];
      if (key !== was || lineT == null || q.t < lineT || q.t - lineT >= q.sec / 260 || Math.abs(y - lineY) > 0.4) {
        lineT = q.t; lineY = y; var pts = cut(q.parts, q.t, q.sec, F, x0, x1, Y, v, view); put(line, 'points', pts); put(cast, 'points', pts);
        if (nx) { var d = pool(edge, 0, 'path'); put(d, 'd', 'M' + n1(x0) + ' ' + n1(Y(nx.v)) + 'H' + n1(fs ? xr - q.show(nx.v).length * 0.62 * fs - 4 : xr)); put(d, 'stroke', nx.c === 'trip' ? '#e0644a' : '#d0a238'); put(d, 'stroke-width', 1.4); put(d, 'stroke-dasharray', '4 3'); put(d, 'data-zone', nx.c); } trim(edge, nx ? 1 : 0);
        /* the range to keep: where its two edges stood while the step ran, and a bracket at the reading's side */
        if (R) {
          ['lo', 'hi'].forEach(function (s, i) {
            if (R[s] == null) return; var p = '', on = false; (q.past && q.past[i] ? q.past[i].last(q.t, q.sec) : []).forEach(function (w) { var g = F(w.v / w.n); if (!inside(g)) { on = false; return; } p += (on ? 'L' : 'M') + n1(Math.max(x0, Math.min(x1, x1 + ((w.k + 0.5) * STEP - q.t) / q.sec * (x1 - x0)))) + ' ' + n1(Y(g)); on = true; });
            if (inside(R[s])) p += (on ? 'L' : 'M' + n1(x0) + ' ' + n1(Y(R[s])) + 'L') + n1(fs ? xr - 6 - q.show(R[s]).length * 0.62 * fs : xr - 2) + ' ' + n1(Y(R[s])); if (!p) return; var h = pool(goal, m++, 'path'); put(h, 'd', p); put(h, 'stroke-width', 1.8);
          });
          var ya = R.hi == null ? a : Y(R.hi), yb = R.lo == null ? b : Y(R.lo); if (yb - ya > 0.5) { var g2 = pool(goal, m++, 'path'); put(g2, 'd', 'M' + n1(xr - 3) + ' ' + n1(ya) + 'H' + n1(xr) + 'V' + n1(yb) + 'H' + n1(xr - 3)); put(g2, 'stroke-width', 2.4); }
        } trim(goal, m);
        if (fs) L.forEach(function (l) { var p = Math.max(a + fs * 0.4, Math.min(b - fs * 0.4, Y(l.v))); if (at.some(function (o) { return Math.abs(o - p) < fs * 0.95; })) return; at.push(p); var h = pool(figs, n++, 'text'); put(h, 'text', q.show(l.v)); put(h, 'fill', l.f); put(h, 'font-weight', l.w); put(h, 'font-size', fs.toFixed(2)); put(h, 'x', n1(xr - (R ? 5 : 1))); put(h, 'y', n1(p + fs * 0.36)); }); trim(figs, n);
        put(dot, 'cx', n1(x1)); put(dot, 'cy', n1(y));
      }
      was = key; put(dot, 'r', 2.6); put(dot, 'fill', q.color); return me;
    }
    return me;
  }

  /* TIME TO THE NEXT LIMIT ON THE PRESENT COURSE: "low in 4 min", and "low soon" for less than about 90 s. It is said only when it can be right: the way of the last 1.25 times as long as the way still to go must have been straight
   * (the straight and the bent line through it arrive within 10 % of each other). The distance to the limit is followed, not the reading: the limits of a program move. Not for the two levels: their controllers catch them.
   * MEASURED 2026-12-26, 27 runs with nobody at the board (trips, load changes, leaks, spray, boron): right within a third of the true time in all 1684 pictures that showed one, never for a limit that did not come; of 13 alarms that took
   * more than 90 s to come 7 were forecast.
   * Nothing is held by the clock: a rewind and a trip take it away in the same picture, a pause changes nothing. It comes after 3 s, goes after 4 s of doubt, and not again within 15 s, so it does not blink */
  var QUIET = 60, PAST = 1.25, TOL = 0.1, OFF = 0.15, LONG = 1200;   // above 60x a forecast is over before it is read; part of the time still to go that must lie behind; how far bent (log) to come and to go; s
  function Course() { this.h = []; this.k = ''; this.on = false; this.at = -99; this.n = null; this.since = 0; this.end = 0; this.raw = null; this.rawT = null; }
  Course.prototype.back = function () { Course.call(this); };
  Course.prototype.say = function (t, x, L, dir, warp, wall) {
    var me = this, h = this.h, last = h[h.length - 1], lim = null; if (t == null || x == null) { this.back(); return null; } if (last && t < last.t) { this.back(); h = this.h; last = null; }
    var fresh = !last || t - last.t >= 3; if (fresh) { h.push({ t: t, x: x, L: L }); while (h.length > 2 && h[1].t < t - 600) h.shift(); }
    L.forEach(function (l) { if (!lim && (l.v - x) * l.d > 0 && l.d === dir) lim = l; }); if (!lim) { this.k = ''; if (this.on) this.at = wall; this.on = false; this.since = wall; return null; }
    if (lim.w !== this.k) { fresh = true; this.k = lim.w; if (this.on) this.at = wall; this.on = false; this.since = wall; }
    var P = [], i, l; if (fresh) for (i = h.length - 1; i >= 0; i--) { l = h[i].L.filter(function (e) { return e.w === lim.w; })[0]; if (!l) break; P.push([h[i].t - t, (l.v - h[i].x) * l.d]); }
    var fit = function (a, b) { var n = 0, p = 0, q = 0, c = 0, d = 0, e; P.forEach(function (o) { if (o[0] < a || o[0] > b) return; n++; p += o[0]; q += o[1]; c += o[0] * o[0]; d += o[0] * o[1]; }); e = n * c - p * p; if (n < 4 || !(e > 1e-9)) return null; var s = (n * d - p * q) / e; return { s: s, y: (q - s * p) / n }; };
    var left = function () { var f = fit(-30, 0), H, a, b, r; if (!f) return null; if (f.s >= 0 || f.y <= 0) return -1; H = Math.max(30, PAST * f.y / -f.s); if (H > 600 || P[P.length - 1][0] > -H) return null; a = fit(-H, -H / 2); b = fit(-H / 2, 0); if (!a || !b || a.s >= 0 || b.s >= 0) return null; var q = (b.s - a.s) / (H / 2), s0 = b.s + q * H / 4, y = Math.max(b.y, 0.01 * a.y), D = s0 * s0 - 2 * q * y, tl = y / -b.s; if (s0 >= 0 || D < 0) return null; var tq = Math.abs(q) < 1e-9 ? tl : (-s0 - Math.sqrt(D)) / q; if (!(tq > 0)) return null; r = Math.abs(Math.log(tq / tl)); if (r > (me.on ? OFF : TOL)) return null; return Math.sqrt(tq * tl); };
    if (fresh) { this.raw = left(); this.rawT = t; }   // worked out anew every 3 s of plant time; between, the clock runs down
    var to = this.raw == null || this.raw === -1 ? this.raw : Math.max(0, this.raw - (t - this.rawT)), turned = to === -1, sure = to != null && !turned && to <= LONG && to >= (me.on ? 0 : 60) && warp <= QUIET && to / Math.max(1, warp) >= 4;
    if (sure === this.on) this.since = wall; if (sure) this.end = t + to; else if (this.on && !turned) to = this.end - t;
    if (!this.on && sure && wall - this.since >= 3 && wall - this.at >= 15) { this.on = true; this.at = this.since = wall; this.n = null; } else if (this.on && (warp > QUIET || turned || to < -20 || !sure && wall - this.since >= 4)) { this.on = false; this.at = this.since = wall; } if (!this.on) return null;
    var m = Math.max(1, Math.floor(to / 60)), n = to < 95 ? 0 : Math.max(2, to / 60 > Math.sqrt(m * (m + 1)) ? m + 1 : m); if (this.n == null || (n ? Math.abs(this.n * 60 - to) > 0.2 * to : to < 90)) this.n = n;
    return { w: lim.w, v: lim.v, sec: this.n * 60, text: lim.w + (this.n ? ' in ' + this.n + ' min' : ' soon') };
  };
  /* WHAT THE STEP ASKS OF THIS GAUGE, in the units shown: the range to keep (`out` of a numbered action), else the target of the first check not met. Tavg minus Tref stands on Coolant temp: Tref is added. word: how it is said */
  var ASKS = { power_pct: ['imrzl4b7g9m'], tavg_c: ['ims2immk7ks'], tavg_tref_dev_c: ['ims2immk7ks', 1], subcooling_c: ['ims2immxl2s'], pressure_mpa: ['ims2immsvn6'], pzr_level_pct: ['ims2immon9z'], sg_level_pct: ['ims2imn1nny'], startup_rate_dpm: ['pp_sur'] }, step0 = {};
  function stepNow(ck) {
    var k = ck.procedure_id + ck.step_index; if (step0.k === k) return step0.st; var P = RD.MANUAL_PROCEDURES || {}, pr = null; [ck.profile_key, 'pwr2'].forEach(function (q) { pr = pr || (P[q] || []).filter(function (x) { return x.id === ck.procedure_id; })[0]; });
    step0 = { k: k, st: pr && pr.steps[ck.step_index] || null }; return step0.st;
  }
  function asked(id, s, f, drawn) {
    var ck = (s.instructor || {}).checklist, st = ck && !ck.complete ? stepNow(ck) : null, I = drawn || s.instruments || {}, o = null, X = RD.ExperimentView; if (!st && id === 'pp_dref' && X && X.runner()) return { lo: f.f(-X.NEAR), hi: f.f(X.NEAR), keep: true, id: 'xp', word: 'keep ' + show(f.f(-X.NEAR), f.d) + '\u2013' + show(f.f(X.NEAR), f.d) };   /* the test lesson speaks of yellow outside its own goal */ if (!st) return null;
    var here = function (p) { if (p === 'tavg_tref_dev_c' && id === 'pp_dref') return [id]; var a = ASKS[p]; return a && a[0] === id && (!a[1] || fin(I.tref)) ? a : null; }, set = function (p, lo, hi, keep, n) { var q = here(p)[1] ? I.tref : 0; o = { lo: lo == null || lo <= -900 ? null : f.f(lo + q), hi: hi == null || hi >= 900 ? null : f.f(hi + q), keep: keep, id: ck.procedure_id + ck.step_index + (keep ? 'k' : 'a' + n) }; if (o.lo == null && o.hi == null) o = null; };
    /* the continuous action of the step (1.12.0-rc5 keeps the range there: `stand`), from the moment it counts: before that nothing is asked */
    var sd = st.stand, hf = sd && sd.hi_from, C = s.control_state || {}, on = sd && sd.out && !ck.trip_notice && (ck.stand || {}).s !== 'idle' ? [{ out: { p: sd.out.p, lo: sd.out.lo, hi: hf && fin(C[hf.p]) && !(C[hf.p] > hf.v) ? null : sd.out.hi } }] : [];   // the upper limit from its own load on (hi_from)
    on.concat(st.do || []).some(function (d) { if (d.out && here(d.out.p)) { set(d.out.p, d.out.lo, d.out.hi, true); return true; } });
    if (!o) (st.accs || (st.acc ? [st.acc] : [])).some(function (a, i) { if ((ck.row_now || [])[i] || !here(a.p) || !fin(a.v)) return false; var t = a.tol || 0; if (a.op === '~') set(a.p, a.v - t, a.v + t, false, i); else if (/^>/.test(a.op)) set(a.p, a.v, null, false, i); else if (/^</.test(a.op)) set(a.p, null, a.v, false, i); return !!o; });
    if (o) { var n = function (v) { return show(v, f.d); }, w = o.keep ? 'keep ' : 'goal '; o.word = w + (o.lo == null ? 'below ' + n(o.hi) : o.hi == null ? 'above ' + n(o.lo) : n(o.lo) === n(o.hi) ? n(o.lo) : n(o.lo) + '–' + n(o.hi)); }
    return o;
  }

  /* ---- drawing ---- */
  function sv(t, a, host) { var e = document.createElementNS(NS, t); for (var k in a) e.setAttribute(k, a[k]); if (host) host.appendChild(e); return e; }
  function put(e, k, v) { var c = e.__w || (e.__w = {}); if (c[k] !== v) { c[k] = v; if (k === 'text') e.textContent = v; else e.setAttribute(k, v); } }
  function pool(g, i, t) { return g.childNodes[i] || sv(t, {}, g); }
  function trim(g, n) { while (g.childNodes.length > n) g.removeChild(g.lastChild); }
  function n1(v) { return v.toFixed(1); }
  /* widths of the figures, measured once for each shape of number (every digit is as wide as the next one) */
  var WIDE = {};
  function wide(e, size) { if (!e.textContent) return 0; var k = size + e.textContent.replace(/\d/g, '0'); if (!WIDE[k]) { var w = 0; try { w = e.getComputedTextLength(); } catch (x) { w = 0; } if (!w) return e.textContent.length * size * 0.58; WIDE[k] = w; } return WIDE[k]; }
  /* Places in the gauge's own px; it is scaled to its tile. stack: the arc over the trend, in a large window. mini: the same at 98 px a tile (1366x768), its trend as high as the flat gauge's was. phone: figure, bands and bar */
  var SIZE = {
    stack: { w: 138, h: 130, p: 8, name: [13, 16], num: [24, 60.5], unit: [12, 74.5], ends: 74.5, row: 89, arc: [88, 62, 12], deg: 124, foot: 54, trend: [93, 125], tag: 6, r: 8 },
    mini: { w: 98, h: 86, p: 5, name: [11, 10.5], num: [16.4, 43.4], unit: [11, 54], ends: 54, row: 63.5, arc: [54.5, 36, 7], deg: 124, foot: 34, trend: [66, 83], tag: 53, r: 6 },
    phone: { w: 62, h: 80, p: 4, name: [10, 13], num: [15, 29], unit: 10, sub: 10, rate: [0, 41], word: [0, 41], top: 45, low: 19, bar: [5, 9], mark: [8, 6], lim: 0, line: 1.4, r: 5 }
  };
  var STEP = 3;   // s of plant time in one part of the trend, on a fixed grid: a part once drawn keeps its shape

  /* what one gauge remembers: 10 minutes in parts of 3 s, each with its lowest and highest reading; for the large view and the trend alike. Not in a saved game */
  function Memory() { this.b = []; }
  Memory.prototype.add = function (t, v, lo, hi) {
    var k = Math.floor(t / STEP), b = this.b, q = b[b.length - 1]; if (!q || q.k !== k) { if (q && k < q.k) return; b.push(q = { k: k, n: 0, v: 0, t: 0, lo: v, hi: v }); while (b.length && b[0].k < k - HIST / STEP) b.shift(); }
    q.n++; q.v += v; q.t += t; q.lo = Math.min(q.lo, lo == null ? v : lo); q.hi = Math.max(q.hi, hi == null ? v : hi);
  };
  Memory.prototype.back = function (t) { var k = Math.floor(t / STEP); this.b = this.b.filter(function (q) { return q.k < k; }); };
  Memory.prototype.last = function (t, sec) { return this.b.filter(function (q) { return q.k * STEP >= t - sec - STEP; }); };

  /* THE LIMITS OF THEIR TIME. A trip comes into force or goes out of it, a program moves: behind the line stand the zones that were in force when that stretch was drawn, so a calm hour at
   * 100 % stays on green after the 35 % trip is back. h: [{ t: from when, k: key, Z: zones in the plant's own units }] */
  function Limits() { this.h = []; }
  Limits.prototype.note = function (t, Z, inv) {
    var h = this.h, k = Z.map(function (z) { return z.c + z.q + (isFinite(z.b) ? Math.round(inv(z.b) * 1e4) / 1e4 : z.b); }).join(); if (h.length && h[h.length - 1].k === k) return;
    h.push({ t: h.length ? t : -Infinity, k: k, Z: Z.map(function (z) { return { a: inv(z.a), b: inv(z.b), c: z.c, q: z.q }; }) }); while (h.length > 1 && h[1].t < t - HIST) h.shift();
  };
  Limits.prototype.back = function (t) { this.h = this.h.filter(function (q) { return q.t < t; }); };
  /* what stood behind the last sec seconds, oldest first, in the units shown; the last one is what is in force now */
  Limits.prototype.last = function (t, sec, F, Z) {
    var h = this.h, o = []; h.forEach(function (q, i) { var to = i < h.length - 1 ? h[i + 1].t : t; if (to > t - sec && i < h.length - 1) o.push({ from: Math.max(0, 1 - (t - q.t) / sec), Z: q.Z.map(function (z) { return { a: F(z.a), b: F(z.b), c: z.c, q: z.q }; }) }); });
    o.push({ from: o.length ? Math.max(0, 1 - (t - h[h.length - 1].t) / sec) : 0, Z: Z }); return o;
  };

  /* the line of a trend: one path through the middle of each part, by its lowest and highest where they stand apart, so that a short spike is seen */
  function path(parts, t, sec, f, x0, x1, Y, v, clip) {
    if (clip) return cut(parts, t, sec, f, x0, x1, Y, v, clip); var out = [], per = (x1 - x0) / sec, group = Math.max(1, Math.round(sec / STEP / NB)), i = 0, last = null;
    while (i < parts.length) {
      var g = Math.floor(parts[i].k / group), lo = Infinity, hi = -Infinity, s = 0, n = 0; for (; i < parts.length && Math.floor(parts[i].k / group) === g; i++) { lo = Math.min(lo, parts[i].lo); hi = Math.max(hi, parts[i].hi); s += parts[i].v; n += parts[i].n; }
      var x = Math.max(x0, x1 + ((g + 0.5) * group * STEP - t) * per), m = Y(f(s / n)), a = Y(f(lo)), b = Y(f(hi)); if (x > x1 - 0.5) x = x1 - 0.5;
      if (a - b > 2) { if (last != null && Math.abs(last - a) > Math.abs(last - b)) out.push([x, b], [x, a]); else out.push([x, a], [x, b]); } out.push([x, m]); last = m;
    }
    if (v != null) out.push([x1, Y(v)]); if (out.length === 2) out.splice(1, 0, [(out[0][0] + out[1][0]) / 2, (out[0][1] + out[1][1]) / 2]);   /* Safari loses the color of a line of two points: StdPipe.pointsAttr */ return out.map(function (q) { return n1(q[0]) + ',' + n1(q[1]); }).join(' ');
  }
  /* the same line for a range that may leave some of it out: it comes in from the edge, with its true slope. Points: x,y */
  function cut(parts, t, sec, f, x0, x1, Y, v, w) {
    /* over ten minutes a point each 3 s is three to a pixel: of each group of them the highest and the lowest stay, so a short spike does. Groups stand on the plant's clock, so the line does not shimmer as it moves */
    var G = Math.max(1, Math.round(sec / STEP / NB)); if (G > 1) { var by = [], g = null; parts.forEach(function (q) { var k = Math.floor(q.k / G), e = q.v / q.n; if (!g || g.k !== k) by.push(g = { k: k, a: q, b: q }); if (e < g.a.v / g.a.n) g.a = q; if (e > g.b.v / g.b.n) g.b = q; }); parts = []; by.forEach(function (g) { if (g.a === g.b) parts.push(g.a); else parts.push(g.a.k < g.b.k ? g.a : g.b, g.a.k < g.b.k ? g.b : g.a); }); }
    var P = parts.map(function (q) { return [Math.max(x0, x1 + ((q.k + 0.5) * STEP - t) / sec * (x1 - x0)), f(q.v / q.n)]; }).filter(function (q) { return q[0] < x1 - 0.8; }), out = []; P.push([x1, v]); if (P.length === 2) P.splice(1, 0, [(P[0][0] + P[1][0]) / 2, (P[0][1] + P[1][1]) / 2]);
    for (var i = P.length - 1; i >= 0; i--) { var q = P[i], o = q[1] < w.lo ? w.lo : q[1] > w.hi ? w.hi : null; if (o == null) { out.unshift([q[0], q[1]]); continue; } var n = P[i + 1]; if (n) { var k = (o - q[1]) / (n[1] - q[1]); out.unshift([q[0] + k * (n[0] - q[0]), o]); } break; }
    return out.map(function (q) { return n1(q[0]) + ',' + n1(Y(q[1])); }).join(' ');
  }
  /* zones and their edges behind a trend; the edge has the color of the worse of its two zones */
  var LIT = { best: 0.7, ok: 0.72, alarm: 0.58, trip: 0.7 };
  function bands(g, lines, L, X0, X1, a, b, Y, end, lit) {
    var n = 0, m = 0; L.forEach(function (s, i) { var from = function (j) { return Math.min(j === L.length - 1 && j ? X1 - 3 : X1, X0 + L[j].from * (X1 - X0)); }, Z = s.Z, x0 = from(i), x1 = i < L.length - 1 ? from(i + 1) : end || X1;   /* the dot always stands on the zones of now */ if (x1 - x0 < 0.05) return; Z.forEach(function (z, j) {
      var t = isFinite(z.b) ? Math.max(a, Math.min(b, Y(z.b))) : a, u = isFinite(z.a) ? Math.max(a, Math.min(b, Y(z.a))) : b, e; if (u - t < 0.3) return;
      e = pool(g, n++, 'rect'); put(e, 'x', n1(x0)); put(e, 'width', lit ? n1(+n1(x1) - +n1(x0)) : n1(x1 - x0)); put(e, 'y', n1(t)); put(e, 'height', n1(u - t)); put(e, 'fill', BAR[z.c]); put(e, 'fill-opacity', (lit || BACK)[z.c]); put(e, 'data-zone', z.c);
      if (j < Z.length - 1 && t > a + 0.5) { var w = RANK[Z[j + 1].c] > RANK[z.c] ? Z[j + 1].c : z.c; e = pool(lines, m++, 'path'); put(e, 'd', 'M' + n1(x0) + ' ' + n1(t) + 'H' + n1(x1)); put(e, 'stroke', EDGE[w]); }
    }); }); trim(g, n); trim(lines, m);
  }

  var now = function () { return performance.now() / 1000; }, calm = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  function rows(ctx) { var p = ctx && typeof ctx.protection === 'function' ? ctx.protection() : null; return (p && p.alarms) || ((RD.PWR_CONTROL || {}).protection || {}).alarms || []; }
  function live() { var D = RD.PwrBoardDriver; return D && D.__dev ? D.__dev().ctx : null; }

  /* THE CLOCK HAS STOPPED (ui/app.js syncPlayBtn): every gauge on the page is drawn once more from the same reading, without the 3 s hold of the range's colour. MEASURED: back in range 1 s before a pause, the figure stayed yellow for the whole pause */
  var all = [];
  function settle() { all = all.filter(function (g) { return g.el.isConnected; }); all.forEach(function (g) { g.settle(); }); }
  function build(cfg, env, opt) {
    opt = opt || {}; var id = cfg.id, g = G[id], ph = opt.size === 'phone', root = document.createElement('div'), S = null, W = 0, H = 0, mu = 11, ask = null, askLo = new Memory(), askHi = new Memory(), least = 0, small = 0;   // least: 12 px on the screen, in the gauge's own px
    root.className = 'bg-gauge'; root.tabIndex = 0; root.setAttribute('role', 'button');
    var svg = sv('svg', { 'aria-hidden': 'true' }, root), box = sv('rect', { fill: '#0e1620' }, svg), name = sv('text', { fill: '#96abbb', 'font-weight': 500 }, svg); name.textContent = ph ? g.phone : g.name;
    var tag = sv('g', { 'class': 'bg-tag' }, svg), tagBox = sv('rect', { rx: 2 }, tag), tagText = sv('text', { 'text-anchor': 'middle', 'font-weight': 700 }, tag);
    var num = sv('text', { 'class': 'bd-ip-val', 'font-weight': 700, 'letter-spacing': -0.2 }, svg), unit = sv('text', { 'class': 'bd-ip-unit', fill: '#9ab0c0', 'font-weight': 500 }, svg), rate = sv('text', { 'class': 'bg-rate', fill: '#d5e0e8' }, svg), word = sv('text', { 'class': 'bg-word' }, svg);
    var arc = null, trend = null, endLo = null, endHi = null, course = new Course(), way = null, off = 0, offAt = -9, halt = false;
    if (!ph) { arc = arcOf(sv('g', { 'class': 'bg-arc' }, svg)); trend = trendOf(sv('g', { 'class': 'bg-trend' }, svg)); endLo = sv('text', { 'class': 'bg-end', 'text-anchor': 'middle', 'font-weight': 500 }, svg); endHi = sv('text', { 'class': 'bg-end', 'text-anchor': 'middle', 'font-weight': 500 }, svg); [num, unit, tag].forEach(function (e) { svg.appendChild(e); }); put(num, 'text-anchor', 'middle'); put(unit, 'text-anchor', 'middle'); }
    if (ph) { var ground = sv('rect', { fill: '#0a1118' }, svg), back = sv('g', { 'class': 'bg-back' }, svg), edges = sv('g', { 'stroke-width': 1 }, svg), line = sv('polyline', { 'class': 'bg-line', fill: 'none', stroke: '#f2f7fa', 'stroke-linejoin': 'round' }, svg), dot = sv('circle', { r: 2.4, stroke: '#05080b', 'stroke-width': 0.8 }, svg);
      var bar = sv('g', { 'class': 'bg-bar' }, svg), mark = sv('path', { 'class': 'bg-mark', fill: '#fff', stroke: '#05080b', 'stroke-width': 1 }, svg); }
    var mem = new Memory(), memLog = new Memory(), lim = new Limits(), limLog = new Limits(), lastT = null, epoch = null, startup = false, held = null, win = null, view = null, ease = null, keys = {}, shownRate = 0, rateAt = null, rateWall = -9, lineT = null, slot = '', slotAt = 0, st = {}, X = null, big = null, keep = {}, aim = 0, aimAt = -9;
    /* the board is made again when the phone is turned or the window changes: the ten minutes behind go with it, in the plant's units. Another plant or start has another epoch, and update() drops them */
    if (opt.from) { mem = opt.from.mem; memLog = opt.from.memLog; lim = opt.from.lim; limLog = opt.from.limLog; lastT = opt.from.lastT; if (opt.from.askLo) { askLo = opt.from.askLo; askHi = opt.from.askHi; ask = opt.from.ask; } epoch = opt.from.epoch; }

    var cx = 0, tagged = false;
    /* sizes: the tile's own, asked for only when the board has given it others */
    function size() {
      var t = opt.w ? null : root.parentNode && root.parentNode.parentNode, sc = t && t.parentNode ? parseFloat(t.parentNode.style.getPropertyValue('--bd-s')) || 1 : 1, k = opt.w ? opt.w + 'x' + opt.h : t ? t.style.width + t.style.height + sc : ''; if (k === keys.size && W) return false; keys.size = k;
      var w = opt.w || root.offsetWidth, h = opt.h || root.offsetHeight; if (!w || !h) { keys.size = null; if (W) return false; w = 145; h = 112; }
      S = ph ? SIZE.phone : w * sc < 130 ? SIZE.mini : SIZE.stack; var P = S.p, u = ph ? Math.min(h / S.h, w / S.w) : Math.min(h / S.h, w / (S === SIZE.stack && id === 'imrzl4b7g9m' ? 155 : S.w)), R; W = w / u; H = h / u; R = W - P;
      least = ph ? 0 : (S === SIZE.mini ? 11.05 : 12.05) / (u * sc); mu = ZMIN / (u * sc); small = ph ? S.sub : least; keys.bar = keys.win = null; lineT = null; course.back();
      put(svg, 'viewBox', '0 0 ' + W.toFixed(2) + ' ' + H.toFixed(2)); put(box, 'rx', S.r); put(name, 'x', P); put(name, 'y', S.name[1]); put(name, 'font-size', Math.max(S.name[0], least).toFixed(2)); [name, unit, endLo, endHi].forEach(function (e) { if (e) put(e, 'letter-spacing', S === SIZE.mini ? -0.4 : 0); }); if (S === SIZE.mini) { name.textContent = g.name; if (name.getComputedTextLength() > W - 2 * P - 1) name.textContent = g.phone; }
      put(tag, 'transform', 'translate(' + n1((!ph && S === SIZE.stack && id === 'imrzl4b7g9m' && RD.BoardCtl ? P + wide(name, Math.max(S.name[0], least)) + 8 : ph ? R - 10 : S === SIZE.mini ? P - 2 + 10 * least / 12 : R - 20 * least / 24) + (!ph && S === SIZE.stack && id === 'imrzl4b7g9m' && RD.BoardCtl ? 10 : 0)) + ' ' + (ph ? S.num[1] - 11 : S.tag) + ')' + (ph ? '' : ' scale(' + (least / 12).toFixed(2) + ')')); put(tagBox, 'x', -10); put(tagBox, 'y', -1); put(tagBox, 'width', 20); put(tagBox, 'height', 13); put(tagText, 'y', 9.5); put(tagText, 'font-size', ph ? 11 : 12);
      if (ph) {
        var at = function (e, q, z) { put(e, 'x', n1(q[0] ? R : P)); put(e, 'y', q[1]); put(e, 'font-size', z); put(e, 'text-anchor', q[0] ? 'end' : 'start'); };
        put(num, 'x', P); put(num, 'y', S.num[1]); put(unit, 'y', S.num[1]); put(unit, 'font-size', S.unit); at(rate, S.rate, small); at(word, S.word, small); put(line, 'stroke-width', S.line); put(ground, 'x', P); put(ground, 'y', S.top); put(ground, 'width', n1(W - 2 * P)); put(ground, 'height', n1(H - S.low - S.top)); return true;
      }
      cx = W / 2 - (S === SIZE.stack && id === 'imrzl4b7g9m' ? 9 : 0);   /* room for To trip beside the arc */ put(num, 'x', n1(cx)); put(num, 'y', S.num[1]); put(unit, 'x', n1(cx)); put(unit, 'y', S.unit[1]); put(unit, 'font-size', Math.max(S.unit[0], least).toFixed(2)); [rate, word].forEach(function (e, i) { put(e, 'x', n1(i ? R : P)); put(e, 'y', S.row); put(e, 'font-size', small.toFixed(2)); put(e, 'text-anchor', i ? 'end' : 'start'); });
      return true;
    }
    /* limits taken from a program that moves drift by a step to and fro: a new value counts when it is a full step away */
    function still(o, f) { ['nl', 'nh', 'al', 'ah'].forEach(function (k) { var v = o[k], h = keep[k]; if (v != null && h != null && Math.abs(v - h) <= f.q * 1.01 && keep.u === f.u && !o.log) o[k] = h; else keep[k] = v; }); keep.u = f.u; return o; }

    /* figure, unit, rate and word. Where rate and word do not both fit in their line the word stays: the slope says the rest */
    function texts(fig, u, rt, say, color, hot) {
      var amp = /e/.test(fig), z = !ph ? Math.max(least, S.num[0] * (fig.length > 6 ? 0.68 : fig.length > 5 ? 0.8 : 1)) : fig.length > 6 ? 11 : amp || u === 'MPa' ? 12.5 : S.num[0], w, wall = now(); put(num, 'text', fig); put(num, 'font-size', z); put(unit, 'text', u);
      if (ph) { w = wide(num, z); if (!slot || w >= slot) { slot = w; slotAt = wall; } else if (wall - slotAt > 10) slot = w; put(unit, 'x', n1(S.p + slot + 2)); }
      if (S === SIZE.mini) { say = say.replace(/ in (\d+) min$/, ' $1 min').replace(/ to boiling$/, ' to boil').replace(/^boiling (?=\d)/, 'boil ').replace(/^(keep|goal) (?=[\d.]+–)/, ''); if (say || tagged) rt = tagged || wide(rate, small) + wide(word, small) > W - 2 * S.p ? '' : rt; } put(word, 'text', say); put(word, 'fill', color); put(word, 'font-weight', hot ? 700 : 500); if (!ph) put(word, 'font-style', /( \d+ min| soon)$/.test(say) ? 'italic' : 'normal');   /* a forecast is drawn unlike a reading (NUREG-0700 Rev. 2, 1.2.5-11) */ put(rate, 'text', rt);
      if (rt && say && !ph && wide(rate, small) + wide(word, small + (hot ? 100 : 0)) + 5 > W - 2 * S.p) put(rate, 'text', '');
    }

    var hb = null;
    function hourBar(a, lim) {
      if (a == null) { if (hb) trim(hb, 0); return; } if (!hb) hb = sv('g', { 'class': 'bg-hour' }, svg); var y = S.row - least * 0.6, w = Math.min(52, W * 0.33), x = W - S.p - w, k = w / (1.3 * lim), over = a > lim, q = [[x, w, '#263644', 0], [x, Math.min(w, a * k), over ? NUM.alarm : '#9fb4c4', 0], [x + lim * k, w - lim * k, BAR.alarm, 0], [x + lim * k - 0.8, 1.6, '#fff', 3]];
      q.forEach(function (b, i) { var e = pool(hb, i, 'rect'); put(e, 'x', n1(b[0])); put(e, 'y', n1(y - b[3])); put(e, 'width', n1(Math.max(0, b[1]))); put(e, 'height', 6 + 2 * b[3]); put(e, 'fill', b[2]); if (i === 2) put(e, 'fill-opacity', over ? 1 : 0.55); });
    }
    function drawBar(o, Z) {
      var P = S.p, R = W - P, y = H - S.bar[1], h = S.bar[0], x0 = P, x1 = R, n = 0, xs = function (v) { return x0 + (Math.max(o.lo, Math.min(o.hi, v)) - o.lo) / (o.hi - o.lo) * (x1 - x0); };
      Z.forEach(function (z) { var a = xs(z.a), b = xs(z.b), e; if (b - a < 0.05) return; e = pool(bar, n++, 'rect'); put(e, 'x', n1(a)); put(e, 'width', n1(Math.max(1, b - a - (b < x1 - 0.1 ? 1 : 0)))); put(e, 'y', n1(y - h / 2)); put(e, 'height', h); put(e, 'fill', BAR[z.c]); put(e, 'data-zone', z.c); });
      if (st.v == null) { e_(); } trim(bar, st.v == null ? 1 : n); X = { x0: x0, x1: x1, at: xs, y: y, h: h };
      function e_() { var e = pool(bar, 0, 'rect'); put(e, 'x', n1(x0)); put(e, 'width', n1(x1 - x0)); put(e, 'y', n1(y - h / 2)); put(e, 'height', h); put(e, 'fill', '#263644'); put(e, 'data-zone', 'none'); }
    }

    /* WHAT STANDS AT 12 O'CLOCK: the normal value, so that six pointers straight up mean all is well (NUREG-0700 Rev. 2, 1.2.11-2: a round meter that is only checked has its normal position at 12 or 9 o'clock).
     * The middle of best: the program of temperature and level, 2235 psi. Reactor power has no normal value of its own, it follows the load: full power stands at the top, and a tick shows the load. Subcooling has no
     * upper side: best begins at the top, so up or to the right is well. A startup scale and a plant without a best range on both sides have no top */
    function topOf(o) { return o.log ? null : id === 'imrzl4b7g9m' ? Math.min(100, o.nh) : id === 'ims2immxl2s' ? o.nl : o.nl != null && o.nh != null ? (o.nl + o.nh) / 2 : null; }
    /* what the arc says, for the gauge and for its large view */
    function arcOn(o, Z, x, I) { return { lo: o.lo, hi: o.hi, zones: Z, top: topOf(o), value: x, color: tint, range: ask, tick: id === 'imrzl4b7g9m' && !o.log && fin(I.mwe_output) && I.mwe_output > 1 ? I.mwe_output : null }; }
    function endsOf(o, f) { return [[o.tl != null ? o.tl : o.al, o.tl != null], [o.th != null ? o.th : o.ah, o.th != null]].map(function (q) { return q[0] == null || q[0] <= o.lo || q[0] >= o.hi ? null : { t: o.log ? amps(Math.pow(10, q[0]), 0) : show(q[0], S === SIZE.mini ? Math.min(1, f.d) : f.d), c: q[1] ? '#ffab98' : '#ffdc8c' }; }); }
    /* THE STEP'S RANGE COLORS THE READING (owner, 2026-12-26, "where they should keep plant conditions during the walkthrough"): outside it yellow, inside it green. As the figures are read: 549 is in 549 to 563. It turns at most every 3 s, and at once when the clock stops: no picture comes after that one (settle) */
    function outside(x, f, wall) {
      if (!ask || !ask.keep || x == null) { off = 0; offAt = -9; return 0; } var k = Math.pow(10, f.d), n = Math.round(x * k), s = ask.lo != null && n < Math.round(ask.lo * k) ? -1 : ask.hi != null && n > Math.round(ask.hi * k) ? 1 : 0;
      if (s !== off && (halt || offAt < 0 || wall - offAt >= 3 || wall < offAt)) { off = s; offAt = wall; } else if (offAt < 0) offAt = wall; return off;
    }
    var tint = '#fff';
    function drawDesk(o, Z, z, x, t, F, log, wall, I, f) {
      var Q = arcOn(o, Z, x, I), E = endsOf(o, f), R = W - S.p; Q.deg = S.deg; Q.cx = cx; Q.cy = S.arc[0]; Q.r = S.arc[1]; Q.w = S.arc[2]; Q.min = mu; arc.draw(Q);
      [endLo, endHi].forEach(function (e, i) { var q = E[i]; put(e, 'text', q ? q.t : ''); if (!q) return; var hw = wide(e, least) / 2 || q.t.length * least * 0.3, d = S.foot; put(e, 'fill', q.c); put(e, 'font-size', least.toFixed(2)); put(e, 'y', S.ends); put(e, 'x', n1(i ? Math.min(R - hw + (S === SIZE.mini ? 1 : 3), cx + d) : Math.max(S.p - 1 + hw, cx - d))); });
      var x0 = S.p; trend.draw({ box: [x0, S.trend[0], R, S.trend[1]], t: t, sec: st.sec, parts: t == null || x == null ? [] : (log ? memLog : mem).last(t, st.sec), F: F, value: x, zone: z ? z.c + z.q : '', zones: Z, span: o.hi - o.lo, dir: Math.sign(log ? (I.startup_rate || 0) : shownRate), range: ask, past: [askLo, askHi],
        color: num.getAttribute('fill'), fig: S === SIZE.mini ? 0 : least, show: function (v) { return log ? amps(Math.pow(10, v), 0) : show(v, f.d); }, log: log, zero: !log && f === FAM.pct, wall: wall, still: calm || opt.still });
    }

    function update(p) {
      if (!p) return; var s = p.snap; if (!s) return;
      var I = s.instruments || {}, M = s.metadata || {}, t = fin(M.sim_time) ? M.sim_time : null, si = p.unitKey === 'SI', f = famOf(id, si), v = p.value, raw = (p.drawn || I)[g.ins], fresh = size(), wall = now();
      if (v != null && !fin(v) || !fin(raw)) v = null;
      if (epoch !== M.timeline_epoch) { mem = new Memory(); memLog = new Memory(); lim = new Limits(); limLog = new Limits(); epoch = M.timeline_epoch; lastT = null; win = view = held = null; slot = ''; shownRate = 0; rateAt = null; lineT = null; again(); }
      if (t != null && lastT != null && t < lastT) { again(t); mem.back(t); memLog.back(t); lim.back(t); limLog.back(t); win = view = held = null; lineT = null; rateAt = null; lastT = null; }   // a rewind: what came before that moment did happen
      if (keys.si !== si) { keys.si = si; again(1e12); win = view = ease = held = null; keep = {}; slot = ''; lineT = null; }   // what is remembered is in the plant's units
      var sg = p.noise > 0 ? 4 * p.noise : 0, quiet = function (q) { return Math.abs(q - raw) <= sg ? raw : q; };   // the line keeps what the plant did between two paints, not the noise about the figure
      if (t != null && (lastT == null || t > lastT)) {
        var inv = function (x) { return (x - f.f(0)) / (f.f(1) - f.f(0)); }; (lastT == null ? [] : p.fine || []).forEach(function (q) { if (fin(q.t) && q.t < t && (lastT == null || q.t > lastT)) mem.add(q.t, quiet(inv(q.v)), quiet(inv(q.lo)), quiet(inv(q.hi))); });
        if (v != null) mem.add(t, raw); if (id === 'imrzl4b7g9m' && fin(I.intermediate_range) && I.intermediate_range > 0) memLog.add(t, lg(I.intermediate_range)); lastT = t;
      }
      if (id === 'imrzl4b7g9m') { var was = startup; startup = v != null && !I.rps_scrammed && fin(I.intermediate_range) && I.intermediate_range > 0 && v < (startup ? 1.5 : 1); if (was !== startup) { again(1e12); win = view = held = null; lineT = null; slot = ''; keep = {}; } }
      var o = still(frame(id, s, opt.rows || rows(live()), p, si, startup), f), Z = zonesOf(o), log = !!o.log, x = v == null ? null : log ? lg(I.intermediate_range) : f.f(raw), id0 = function (q) { return q; }, F = log ? id0 : f.f, Mm = log ? memLog : mem, d = p.decimals != null ? p.decimals : id === 'imrzl4b7g9m' ? 1 : f.d;
      var inv0 = function (q) { return isFinite(q) ? (q - f.f(0)) / (f.f(1) - f.f(0)) : q; }, Lm = log ? limLog : lim, past = [{ from: 0, Z: Z }], SEC = t == null || !mem.b.length ? WIN : Math.max(WIN, Math.min(HIST, t - mem.b[0].k * STEP));
      if (t != null) { Lm.note(t, Z, log ? id0 : inv0); if (id === 'imrzl4b7g9m') (log ? lim : limLog).note(t, zonesOf(frame(id, s, opt.rows || rows(live()), p, si, !log)), id0); past = Lm.last(t, SEC, F, Z); }   // power has two scales: each keeps its own limits
      if (!ph) { var was0 = ask && ask.id; ask = log ? null : asked(id, s, f, p.drawn); if ((ask && ask.id) !== was0) { askLo = new Memory(); askHi = new Memory(); } if (ask && t != null) { if (ask.lo != null) askLo.add(t, inv0(ask.lo)); if (ask.hi != null) askHi.add(t, inv0(ask.hi)); } }
      st = { v: x, si: si, o: o, Z: Z, log: log, f: f, past: past, lim: Lm, sec: SEC };
      var z = held = x == null ? null : zoneAt(Z, x, held, 0.01 * (o.hi - o.lo)), c = z ? NUM[z.c] : '#8499a9', hue = z && RANK[z.c] > 1, away = ph ? 0 : outside(x, f, wall); if (!ph && z && !hue && ask && ask.keep) c = away ? NUM.alarm : NUM.best;   // an alarm or a trip has its own color, always
      tint = hue || away || ask && ask.keep ? c : '#fff';

      /* the figure and its unit: the unit gives way at once and comes back after ten seconds, so a digit that comes and goes does not throw it about */
if (num.style.color !== c && keys.c !== c) { keys.c = c; num.style.color = c; num.setAttribute('fill', c); }
      var fig = x == null ? '—' : log ? amps(I.intermediate_range) : show(x, ph && f.d ? 1 : d);
      /* no hold of its own: the drawn reading (IN, pwr_board_wiring.js) already stands still at a steady plant. A second one here showed a trip up to 1 s late and stood over a pause, a Rewind and another plant (critic 2026-12-26);
       * MEASURED without it: the same 0.33 changes a second at most at a steady plant */

      /* rate: at most every 2 s, of plant time and for the eye; comes at its threshold, goes at half of it */
      if (t != null && (rateAt == null || t - rateAt >= 2 && wall - rateWall >= 2 || t < rateAt)) { rateAt = t; rateWall = wall; var r = log ? 0 : slope(Mm.last(t, 60).map(function (q) { return { t: q.t / q.n, v: q.v / q.n }; }), t), D = g.dead / (g.fam ? FAM[g.fam].US.f(1) - FAM[g.fam].US.f(0) : 1); shownRate = Math.abs(r) >= D || shownRate && r * shownRate > 0 && Math.abs(r) >= D / 2 ? r : 0; }
      if (z && z.c === 'ok' && !log) { var a1 = aimOf(o, x, Math.sign(shownRate), aim); if (a1 !== aim && (!aim || o.al == null || o.ah == null || wall - aimAt >= AIM)) { aim = a1; aimAt = wall; } } else aim = 0;
      var stands = alarms(s, z), say = z && !(z.c === 'ok' && stands[(aim || z.q) < 0 ? 'low' : 'high']) ? wordOf(id, o, z, x, f.d ? { d: 1 } : f, ph, S === SIZE.mini, aim) : '', sur = (p.drawn || I).startup_rate, rt = x == null ? '' : log ? (fin(sur) ? (sur < -0.05 ? '−' : '+') + Math.abs(sur).toFixed(1) + ' DPM' : '') : shownRate ? rateText(shownRate * (f.f(1) - f.f(0)), f) : '';
      /* while the plant is heated up or cooled down (Mode 3 to 5) the rate stands per hour, as its limit does, with a small bar and a mark at the limit (the plant's own alarm on that rate) */
      var hr = !ph && RD.BoardCtl && RD.BoardCtl.col() && id === 'ims2immk7ks' && I.plant_mode >= 3 && fin(I.tavg_rate), hl = null, rh = 0; if (hr) { (opt.rows || rows(live())).forEach(function (a) { if (a.instrument === 'tavg_rate' && fin(a.setpoint)) hl = hl == null ? Math.abs(a.setpoint) : Math.min(hl, Math.abs(a.setpoint)); }); rh = I.tavg_rate * (si ? 1 : 1.8); var r1 = Math.round(rh); rt = (r1 < 0 ? '−' : '+') + Math.abs(r1) + ' ' + f.u + '/h'; if (hl != null) hl = hl * (si ? 1 : 1.8); }
      if (ph && say) rt = ''; if (log && !say && !ph) say = v.toFixed(1) + (S === SIZE.mini ? ' %' : ' % power');   // the steps of a startup name this figure
      var hot = !!z && (z.c === 'alarm' || z.c === 'trip'); if (!ph) {
        var tripped = I.rps_scrammed === true; if (tripped !== keys.tripped) { keys.tripped = tripped; course.back(); }
        way = log || !z || id === 'ims2immon9z' || id === 'ims2imn1nny' ? (course.back(), null) : course.say(t, x, [[o.al, -1, 'low'], [o.tl, -1, o.loTrip ? 'trip' : id === 'ims2immxl2s' ? 'boiling' : 'too low'], [o.ah, 1, 'high'], [o.th, 1, 'trip']].filter(function (q) { return q[0] != null && !(q[2] === 'trip' && o.off); }).map(function (q) { return { v: q[0], d: q[1], w: q[2] }; }), Math.sign(shownRate), M.time_acceleration || 1, wall);
        if (z && z.c === 'ok') say = say.indexOf('BLOCKED') < 0 ? '' : say; if (way && !(way.w === 'low' && stands.low || way.w === 'high' && stands.high) && (!z || z.c !== 'trip') && !(away && way.w !== 'trip')) say = way.text; else if (ask && !hot && say.indexOf('BLOCKED') < 0) say = ask.word;
      }
      if (!ph) hourBar(hr && hl != null && !say ? Math.abs(rh) : null, hl);
      texts(fig, log ? 'A' : f.u, rt, say, hot ? c : ask && say === ask.word ? CYAN : say === 'TRIP BLOCKED' || say === 'BLOCKED' || log ? '#8499a9' : '#dfe7ec', hot);
      put(box, 'stroke', hot ? c : '#22323e'); var bw = hot ? 1.5 : 1; put(box, 'stroke-width', bw); put(box, 'x', bw / 2); put(box, 'y', bw / 2); put(box, 'width', (W - bw).toFixed(2)); put(box, 'height', (H - bw).toFixed(2)); if (root.classList.contains('bd-alarm-hue') !== hot) root.classList.toggle('bd-alarm-hue', hot);

      if (!ph) { drawDesk(o, Z, z, x, t, F, log, wall, I, f); if (big) grow(); return; }

      /* bar */
      var bk = JSON.stringify([o.tl, o.al, o.nl, o.nh, o.ah, o.th, o.lo, o.hi, o.end, x == null, si]); if (bk !== keys.bar || fresh) { keys.bar = bk; drawBar(o, Z); keys.win = null; }
      if (x == null) put(mark, 'd', ''); else {
        var out = x < o.lo ? -1 : x > o.hi ? 1 : 0, px = Math.max(X.x0 + 2, Math.min(X.x1 - 2, X.at(x))), q = ph ? [8, 5] : [11, 7];
        put(mark, 'd', out ? 'M' + n1(out < 0 ? X.x0 - 1 : X.x1 + 1) + ' ' + n1(X.y) + 'l' + -out * q[0] + ' ' + -q[1] + 'v' + 2 * q[1] + 'z' : 'M' + n1(px) + ' ' + n1(X.y - X.h / 2 + 1) + 'l' + -S.mark[0] / 2 + ' ' + -S.mark[1] + 'h' + S.mark[0] + 'z'); put(mark, 'data-out', out);
      }

      /* trend */
      var parts = t == null ? [] : Mm.last(t, SEC); if (x == null || !parts.length) { put(dot, 'r', 0); if (parts.length && view) { var y0 = S.top, y1 = H - S.low; put(line, 'points', path(parts, t, SEC, F, S.p, W - S.p - 4, function (q) { return Math.max(y0, Math.min(y1, y1 - (q - view.lo) / (view.hi - view.lo) * (y1 - y0))); }, null)); lineT = null; } else { put(line, 'points', ''); trim(back, 0); trim(edges, 0); } }
      else {
        var mn = x, mx = x; parts.forEach(function (b) { mn = Math.min(mn, F(b.lo)); mx = Math.max(mx, F(b.hi)); }); var n0 = win && win.count; win = windowOf(win, Z, z, mn, mx, x, Math.sign(log ? (I.startup_rate || 0) : shownRate), o.hi - o.lo, log, wall);
        if (win.count !== n0) { ease = view && !calm && !opt.still ? { from: view, at: wall } : null; if (!ease) view = win.n; }
        if (ease) { var e = Math.min(1, (wall - ease.at) / 0.5), k = e * e * (3 - 2 * e); view = { lo: ease.from.lo + (win.n.lo - ease.from.lo) * k, hi: ease.from.hi + (win.n.hi - ease.from.hi) * k }; if (e >= 1) { ease = null; view = win.n; } else if (mn < view.lo || mx > view.hi) view = { lo: Math.min(view.lo, mn), hi: Math.max(view.hi, mx) }; }   // the line is never cut
        if (p.view) view = p.view; var strip = p.view ? -1e9 : 0.1 * (view.hi - view.lo); if (z.b < view.lo + strip) view = { lo: z.b - strip, hi: view.hi }; else if (z.a > view.hi - strip) view = { lo: view.lo, hi: z.a + strip };   // and the zone it is in is always seen
        var a = S.top, b = H - S.low, x0 = S.p, x1 = W - S.p, Y = function (q) { return Math.max(a, Math.min(b, b - (q - view.lo) / (view.hi - view.lo) * (b - a))); }, wk = view.lo + '|' + view.hi, moved = wk !== keys.win;
        
        var turn = keys.past !== past.length || past.length > 1 && Math.abs(past[past.length - 1].from - keys.from) > 0.004; if (moved || turn) { keys.win = wk; keys.past = past.length; keys.from = past[past.length - 1].from; bands(back, edges, past, x0, x1 - 4, a, b, Y, x1); }
        if (moved || turn || lineT == null || t < lineT || t - lineT >= 0.7 || Math.abs(Y(x) - keys.y) > 0.4) { lineT = t; keys.y = Y(x); put(line, 'points', path(parts, t, SEC, F, x0, x1 - 4, Y, x)); put(dot, 'cx', n1(x1 - 4)); put(dot, 'cy', n1(Y(x))); }
        put(dot, 'r', 2.4); put(dot, 'fill', c);
      }
      if (big) grow();
    }

    function again(t) { askLo.back(t == null ? -1 : t); askHi.back(t == null ? -1 : t); if (trend) trend.reset(); course.back(); offAt = -9; off = 0; }
    function grow() { var f = st.f, o = st.o; big.draw(st, st.log ? memLog : mem, lastT, st.log ? function (q) { return q; } : f.f, held, word.textContent || rate.textContent, num.textContent, unit.textContent, { color: num.getAttribute('fill'), way: way, ask: ask, past: [askLo, askHi], arc: arc ? arcOn(o, st.Z, st.v, last.snap.instruments || {}) : null, ends: arc ? endsOf(o, f) : null }); }
    /* what the alarm list says of this reading: HI or LO beside the name, filled until it is acknowledged; the alarm's own name and state for the pointer and the ear. No flashing */
    function alarms(s, z) {
      var R = opt.rows || rows(live()), on = [], new_ = false, dir = {}; (s.alarms || []).forEach(function (a) {
        if (!a || a.state === 'clear' || a.priority === 'status') return; var r = R.filter(function (q) { return q.id === a.id; })[0]; if (!r || r.instrument !== g.ins && r.instrument !== g.dev || !/^(low|high)$/.test(r.direction)) return;
        var un = /unack/.test(a.state); if (un) new_ = true; dir[r.direction] = 1; on.push([a.tile_label || r.label_learning, a.priority, un]);
      });
      var w = !on.length || dir.low && dir.high ? '' : dir.low ? 'LO' : 'HI', k = w + new_ + JSON.stringify(on) + (z && z.c); if (keys.al === k) return dir; keys.al = k;
      var c = z && z.c === 'trip' ? NUM.trip : NUM.alarm; tagged = !!w; put(tag, 'visibility', w && !ph ? 'visible' : 'hidden'); put(tagText, 'text', w); put(tagBox, 'fill', new_ ? c : 'none'); put(tagText, 'fill', new_ ? '#0e1620' : c);
      var worst = on.some(function (q) { return q[1] === 'critical'; }) ? 'critical' : on.length ? 'caution' : ''; if (worst) root.setAttribute('data-alarm', worst); else root.removeAttribute('data-alarm'); if (on.length) root.setAttribute('data-ack', new_ ? 'no' : 'yes'); else root.removeAttribute('data-ack');
      root.title = on.map(function (q) { return (q[1] === 'critical' ? 'Critical alarm: ' : 'Alarm: ') + q[0] + (q[2] ? ' (not acknowledged)' : ' (acknowledged)'); }).join('\n'); root.setAttribute('aria-label', g.name + '. Show the last ten minutes.' + (on.length ? ' ' + root.title : '')); return dir;   // the sides on which an alarm stands: there no "12 to alarm" while the reading comes back
    }

    function open() { if (big) { big.close(); return; } big = large(id, root, function () { big = null; }, !ph); if (last) update(last); }
    var last = null; root.addEventListener('click', function (e) { e.stopPropagation(); open(); }); root.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); open(); } });
    var me = {
      settle: function () { if (!last) return; halt = true; try { update(last); } finally { halt = false; } },
      el: root, update: function (p) { if (p && p.snap) last = p; update(p); }, reset: function () { epoch = undefined; }, destroy: function () { if (big) big.close(); },
      memory: function () { return { askLo: askLo, askHi: askHi, ask: ask, mem: mem, memLog: memLog, lim: lim, limLog: limLog, lastT: lastT, epoch: epoch }; },
      texts: function () { slot = ''; texts.apply(null, arguments); }, state: function () { return { at: arc && arc.on, zone: held && held.c, side: held && held.q, frame: st.o, zones: st.Z, value: st.v, window: trend ? trend.state().window : view, count: trend ? trend.state().count : win && win.count, why: trend ? trend.state().why : win && win.why, ask: ask, away: off, way: way, rate: shownRate, startup: startup, parts: mem.b.length, seconds: st.sec, limits: Math.max(lim.h.length, limLog.h.length) }; }
    };
    all.push(me); return me;
  }

  /* ---- THE LARGE VIEW: ten minutes, the zones by name and limit, one sentence. Over the board, nothing under it moves ---- */
  var openOne = null;
  function large(id, from, gone, desk) {
    if (openOne) openOne.close(); var small = window.innerWidth < 700, k = small ? 1 : Math.max(1, Math.min(1.5, window.innerWidth / 1680)), W = small ? Math.min(377, window.innerWidth - 12) : desk ? 500 : 470, dy = desk ? 60 : 0, H = 270 + (desk ? 44 : 0), g = G[id], e = document.createElement('div'), r = from.getBoundingClientRect(); e.className = 'bg-large'; e.setAttribute('role', 'dialog'); e.setAttribute('aria-label', g.name + ', the last ten minutes');
    e.style.width = W * k + 'px'; e.style.height = H * k + 'px'; var pn = document.querySelector('.cc-panel'), edge = pn ? pn.getBoundingClientRect().left : 0; if (edge < r.right) edge = window.innerWidth; e.style.left = Math.max(6, Math.min(edge - W * k - 6, r.left)) + 'px'; e.style.top = Math.max(6, Math.min(window.innerHeight - H * k - 6, r.bottom + 6)) + 'px';
    /* beside the controls, not on them, where the gauge stands beside them */
    var x = document.createElement('button'); x.type = 'button'; x.className = 'bg-close'; x.textContent = '×'; x.setAttribute('aria-label', 'Close'); x.style.fontSize = 20 * k + 'px'; x.style.width = x.style.height = 32 * k + 'px';
    var s = sv('svg', { viewBox: '0 0 ' + W + ' ' + H, 'aria-hidden': 'true' }, e), box = sv('rect', { x: 0.75, y: 0.75, width: W - 1.5, height: H - 1.5, rx: 8, fill: '#0e1620', 'stroke-width': 1.5 }, s), tx = function (c, z, o) { return sv('text', Object.assign({ fill: c, 'font-size': z }, o || {}), s); };
    var name = tx('#96abbb', 14, { x: 14, y: 24 }); name.textContent = g.name; var num = tx('#fff', 30, { x: 14, y: 55, 'font-weight': 700 }), unit = tx('#9ab0c0', 14, { y: 55 }), word = tx('#dfe7ec', 14, { y: 55, 'font-weight': 500 }), x0 = 48, x1 = W - 138, a = 70 + dy, b = 220 + dy, arc = null, ends = [], more = [];
    /* the same arc as on the board, the words beside it */
    if (desk) { arc = arcOf(sv('g', { 'class': 'bg-arc' }, s)); s.appendChild(num); s.appendChild(unit); [num, unit].forEach(function (q) { q.setAttribute('text-anchor', 'middle'); }); put(num, 'x', 86); put(num, 'y', 84); put(num, 'font-size', 26); put(unit, 'x', 86); put(unit, 'y', 98); put(word, 'x', 178); put(word, 'y', 46);
      ends = [32, 140].map(function (q) { return tx('#ffab98', 12.5, { x: q, y: 109, 'text-anchor': 'middle', 'font-weight': 500 }); }); more = [0, 1, 2, 3].map(function (i) { return tx(i < 2 ? '#dbe5ec' : '#dfe7ec', 13, { x: 178, y: 64 + i * 16.5 + (i > 1 ? 4 : 0) }); }); }
    function twoRows(i, t) { var p = '', q = '', E = more[i]; t.split(' ').forEach(function (w) { if (q) { q += ' ' + w; return; } put(E, 'text', p ? p + ' ' + w : w); if (p && E.getComputedTextLength() > W - 178 - 14) q = w; else p = E.textContent; }); put(E, 'text', p); put(more[i + 1], 'text', q); }
    sv('rect', { x: x0, y: a, width: x1 - x0, height: b - a, fill: '#0a1118' }, s); var back = sv('g', { 'class': 'bg-back' }, s), lines = sv('g', { 'stroke-width': 1 }, s), bar = sv('g', {}, s), names = sv('g', {}, s), scale = sv('g', {}, s), keepG = sv('g', { 'class': 'bg-keep', fill: 'none', stroke: CYAN, 'stroke-linejoin': 'round' }, s), line = sv('polyline', { 'class': 'bg-line', fill: 'none', stroke: '#f2f7fa', 'stroke-width': 1.8, 'stroke-linejoin': 'round' }, s), dot = sv('circle', { r: 3, stroke: '#05080b' }, s);
    [10, 8, 6, 4, 2, 0].forEach(function (m) { var t = tx('#8499a9', 11, { x: x1 - m / 10 * (x1 - x0), y: b + 16, 'text-anchor': 'middle' }); t.textContent = m ? '−' + m + (m === 10 ? ' min' : '') : 'now'; }); var say = tx('#dbe5ec', 13, { x: 14, y: 259 + dy });
    e.appendChild(x); document.body.appendChild(e); var key = '', ago = '', done = false, told = '';
    function draw(st, mem, t, F, z, w, n, u, Q) {
      var o = st.o, f = st.f, parts = mem.last(t, HIST), lo = o.lo, hi = o.hi, sz = Q.color, R = Q.ask, hot = z && RANK[z.c] > 1; 
      parts.forEach(function (q) { lo = Math.min(lo, F(q.lo)); hi = Math.max(hi, F(q.hi)); }); if (R) { if (R.lo != null) lo = Math.min(lo, R.lo); if (R.hi != null) hi = Math.max(hi, R.hi); } var Y = function (v) { return b - (v - lo) / (hi - lo) * (b - a); }, k2 = [lo, hi, o.tl, o.al, o.nl, o.nh, o.ah, o.th, f.u, o.log].join(), L = st.lim ? st.lim.last(t, HIST, F, st.Z) : [{ from: 0, Z: st.Z }], lk = L.map(function (q) { return Math.round(q.from * 400); }).join();
      put(num, 'text', n); put(num, 'fill', sz); put(unit, 'text', u); put(word, 'text', w); put(word, 'fill', hot ? NUM[z.c] : R && w === R.word ? CYAN : '#dfe7ec'); put(box, 'stroke', hot ? NUM[z.c] : '#34495a'); var about = o.log ? SAY_LOW : g.say;
      if (!desk) { var ex = 14 + wide(num, 30) + 5; put(unit, 'x', n1(ex)); put(word, 'x', n1(ex + wide(unit, 14) + 14)); put(say, 'text', about); put(say, 'font-size', Math.min(13, 13 * (W - 28) / Math.max(1, wide(say, 13))).toFixed(2)); }
      else {
        var q = Q.arc; q.cx = 86; q.cy = 106; q.r = 57; q.w = 12; q.min = 11; arc.draw(q); put(num, 'font-size', n.length > 6 ? 18 : n.length > 5 ? 21 : 26); ends.forEach(function (e, i) { var v = Q.ends[i]; put(e, 'text', v ? v.t : ''); if (v) put(e, 'fill', v.c); });
        /* what "low in 4 min" means, in words; else what the light blue marks are */
        var y = Q.way, lab0 = function (v) { return show(v, f.d) + ' ' + u; }, tell = y ? '“' + y.text + '”: at this rate it reaches ' + (y.w === 'trip' ? 'the reactor trip at ' : y.w === 'boiling' ? 'boiling at ' : 'the ' + (y.w === 'high' ? 'high' : 'low') + ' alarm at ') + lab0(y.v) + (y.sec ? ' in about ' + y.sec / 60 + ' minutes.' : ' within two minutes.')
          : R ? 'Light blue: ' + (R.keep ? 'keep it ' : 'this step takes it ') + (R.lo == null ? (R.keep ? 'below ' : 'below ') + lab0(R.hi) : R.hi == null ? 'above ' + lab0(R.lo) : (R.keep ? 'between ' : 'to between ') + show(R.lo, f.d) + ' and ' + lab0(R.hi)) + (R.keep ? ' in this step.' : '.') : '';
        if (about + tell !== told) { told = about + tell; twoRows(0, about); twoRows(2, tell); }
      }
      if (k2 !== key || lk !== ago) bands(back, lines, L, x0, x1, a, b, Y); ago = lk;
      if (k2 !== key) {
        key = k2; trim(bar, 0); trim(names, 0); trim(scale, 0); var ls = [], lab = function (v) { return o.log ? amps(Math.pow(10, v), 0) + ' A' : show(v, f.d); };
        st.Z.forEach(function (q) {
          var p = Math.max(a, isFinite(q.b) ? Y(q.b) : a), r = Math.min(b, isFinite(q.a) ? Y(q.a) : b); if (r - p < 0.5) return; sv('rect', { x: x1 + 6, y: n1(p), width: 10, height: n1(Math.max(1, r - p - 0.8)), fill: BAR[q.c] }, bar);
          var t0 = q.c === 'ok' ? 'acceptable' : q.c === 'best' ? 'best ' + (o.nl == null ? 'up to ' + lab(o.nh) : o.nh == null ? 'above ' + lab(o.nl) : lab(o.nl) + (st.f.d ? '–' : ' to ') + lab(o.nh)) : (q.c === 'alarm' ? 'alarm ' : q.q < 0 && !o.loTrip ? (id === 'ims2immxl2s' ? 'boiling ' : 'too low ') : 'trip ') + lab(q.q < 0 ? q.b : q.a);
          ls.push({ y: (p + r) / 2, t: t0 });
        });
        ls.sort(function (p, q) { return p.y - q.y; }); ls.forEach(function (l, j) { l.l = Math.max(l.y, j ? ls[j - 1].l + 14 : a + 2); }); for (var j = ls.length - 1, m = b; j >= 0; j--) { ls[j].l = Math.min(ls[j].l, m); m = ls[j].l - 14; }
        ls.forEach(function (l) { sv('path', { d: 'M' + (x1 + 18) + ' ' + n1(l.y) + 'L' + (x1 + 24) + ' ' + n1(l.l), stroke: '#5f7587', fill: 'none' }, names); sv('text', { x: x1 + 27, y: n1(l.l + 4), 'font-size': 11.5, fill: '#dfe7ec' }, names).textContent = l.t; });
        var sp = hi - lo, stp = o.log ? 3 : [0.5, 1, 2, 5, 10, 25, 50, 100, 200, 500, 1000].filter(function (q) { return sp / q <= 6; })[0]; for (var v = Math.ceil(lo / stp) * stp; v <= hi - sp * 0.02; v += stp) sv('text', { x: x0 - 6, y: n1(Y(v) + 4), 'font-size': 11, fill: '#8499a9', 'text-anchor': 'end' }, scale).textContent = o.log ? amps(Math.pow(10, v), 0) : show(v, stp < 1 ? 1 : 0);
      }
      /* the step's range: its two edges while it ran, and a bracket at the side of the reading */
      var nk = 0; if (R) { ['lo', 'hi'].forEach(function (k, i) { if (R[k] == null) return; var d = '', y0 = n1(Y(R[k])); Q.past[i].last(t, HIST).forEach(function (q) { d += (d ? 'L' : 'M') + n1(Math.max(x0, Math.min(x1, x1 + ((q.k + 0.5) * STEP - t) / HIST * (x1 - x0)))) + ' ' + n1(Y(F(q.v / q.n))); }); var p = pool(keepG, nk++, 'path'); put(p, 'd', (d ? d + 'L' : 'M' + n1(x1 - 12) + ' ' + y0 + 'L') + x1 + ' ' + y0); put(p, 'stroke-width', 2); });
        var br = pool(keepG, nk++, 'path'); put(br, 'd', 'M' + (x1 - 3) + ' ' + n1(R.hi == null ? a : Y(R.hi)) + 'H' + (x1 + 3) + 'V' + n1(R.lo == null ? b : Y(R.lo)) + 'H' + (x1 - 3)); put(br, 'stroke-width', 2.4); } trim(keepG, nk);
      put(line, 'points', parts.length && st.v != null ? path(parts, t, HIST, F, x0, x1 - 4, Y, st.v) : ''); put(dot, 'cx', x1 - 4); put(dot, 'cy', st.v == null ? 0 : n1(Y(st.v))); put(dot, 'r', st.v == null ? 0 : 3); put(dot, 'fill', sz);
    }
    function close() { if (done) return; done = true; if (openOne === me) openOne = null; document.removeEventListener('keydown', esc, true); document.removeEventListener('pointerdown', off_, true); e.remove(); gone(); }
    function esc(q) { if (q.key === 'Escape') { q.stopPropagation(); q.preventDefault(); close(); } }
    function off_(q) { if (!from.isConnected) close(); }
    x.addEventListener('click', function (q) { q.stopPropagation(); close(); from.focus({ preventScroll: true }); }); if (small) e.addEventListener('click', close);
    document.addEventListener('keydown', esc, true); document.addEventListener('pointerdown', off_, true); var me = { draw: draw, close: close, el: e }; openOne = me; return me;
  }

  /* ---- in place of today's tile, on the new board only ---- */
  function on() { var c = RD.BoardCards; return !!(c && c.state && c.state().on); }
  var old = RD.BoardComps && RD.BoardComps['Indicator Panel'], made = {}, D = RD.PwrBoardDriver;
  if (old && !(RD.BoardChoice && RD.BoardChoice.classic)) {
    RD.BoardComps['Indicator Panel'] = { build: function (cfg, env) { if (openOne) openOne.close(); return on() && G[cfg.id] ? made[cfg.id] = build(cfg, env, { size: RD.BoardPhone && RD.BoardPhone.active() ? 'phone' : null, from: made[cfg.id] && made[cfg.id].memory() }) : old.build(cfg, env); } };
    var props = D.compProps; D.compProps = function (item, s) { var p = props.apply(D, arguments); if (p && item && G[item.id] && on()) { p.snap = s; p.drawn = D.dampedInstruments(s); p.noise = D.readingNoise(G[item.id].ins); }   /* the figure of the whole board, not the instrument's own: this row read the instrument and turned a digit 2 to 8 times a second */ return p; };
  }
  RD.BoardGauges = { G: G, taller: TALLER, arc: arcOf, trend: trendOf, Memory: Memory, Course: Course, asked: asked, RED: RED, K_IR: K_IR, limits: limits, rows: function () { return rows(live()); }, frame: frame, zones: zonesOf, zoneAt: zoneAt, aim: aimOf, word: wordOf, slope: slope, rate: rateText, window: windowOf, build: build, settle: settle, made: made, tune: function (q) { if (q.now) now = q.now; if (q.still != null) calm = q.still; }, fam: famOf, colors: { bar: BAR, num: NUM, back: BACK, edge: EDGE } };
})();
