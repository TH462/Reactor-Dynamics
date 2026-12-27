/* RD.BoardGauges: the six gauges at the top of the new desktop board (ui/board_cards.js), and, at a small size, the row of six for the phone.
 *
 * Owner, 2026-12-25: "My reasoning for the bar at the bottom is so the player who is unfamiliar with nuc plants knows when they are in the correct parameters and if they
 * are going out of them or getting close to a trip."; "They grey sections are acceptable but not optimal. Green is optimal. Yellow is when you get alerts and red area is a
 * trip."; "I like dull green with bright green"; "Putting the zones in the trend line area would let people know how fast they are approaching the next zone."
 *
 * THE RULE OF THE ZONES: bright green best, dull green acceptable, yellow from where an alarm comes, red from where a trip comes. The alarms and trips are the running
 * plant's own tables, read with every snapshot (limits()); none is typed here. Two critical alarms that are no trip are red as well: RED below.
 *
 * It stands in for the Indicator Panel, with the same build / update / reset, only while the new board is on; with ?board=classic nothing here draws anything.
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
  var WIN = 180, HIST = 600, NB = 60, SHOW = 0.72, LEAST = 0.15, NOALARM = 5;   // s of the trend and of the large view; parts of the trend; the part of its height data and edges take; its least span of the bar; points of yellow before a trip that has no alarm
  var G = {
    imrzl4b7g9m: { name: 'Reactor power', phone: 'Power', ins: 'power_range', dead: 1, say: 'The rate of fission in the core, as a share of full power.' },
    ims2immk7ks: { name: 'Coolant temp', phone: 'Coolant', ins: 'tavg', dev: 'tavg_tref_dev', ref: function (s) { return s.instruments.tref; }, fam: 'temp', dead: 1, say: 'The average temperature of the water entering and leaving the reactor.' },
    ims2immxl2s: { name: 'Subcooling', phone: 'Subcool', ins: 'subcooling_margin', fam: 'tempd', dead: 1.5, word: 'BOILING', to: ' to boiling', toPh: ' to boil', say: 'How far the reactor coolant is below its boiling temperature.' },
    ims2immsvn6: { name: 'Primary pressure', phone: 'Pressure', ins: 'primary_pressure', fam: 'press', dead: 8, block: 'lo_press', say: 'Pressure keeps the hot coolant from boiling.' },
    ims2immon9z: { name: 'Pressurizer level', phone: 'Pressurizer', ins: 'pzr_level', dev: 'pzr_level_dev', ref: function (s) { return (s.control_state || {}).pzr_level_program_pct; }, dead: 1.5, word: 'TOO LOW', say: 'Normally shows how much water the reactor coolant system holds.' },
    ims2imn1nny: { name: 'Steam gen. level', phone: 'Steam gen.', ins: 'sg_level', dead: 1.5, say: 'Water here carries the reactor heat away.' }
  };
  /* the gauges in the control panel (ui/board_ctl.js): the same drawing, limits and colours */
  G.pp_dref = { name: 'ΔREF', ins: 'tavg_tref_dev', fam: 'tempd1', dead: 1, say: 'Coolant temp minus its target. The target rises with the load.' };
  G.pp_sgp = { name: 'Steam pressure', ins: 'steam_pressure', fam: 'press', dead: 8, say: 'Pressure of the steam in the steam generator.' };
  G.pp_vac = { name: 'Vacuum', ins: 'condenser_vacuum', fam: 'vac', dead: 0.2, say: 'The condenser pulls steam through the turbine.' };
  G.pp_sur = { name: 'Startup rate', ins: 'startup_rate', fam: 'dpm', dead: 9, say: 'How fast the neutrons multiply.' };
  var SAY_LOW = 'Below 1 % power, a neutron detector shows what the reactor does.';
  var FAM = {
    temp: { US: { u: '°F', f: function (v) { return v * 1.8 + 32; }, q: 1, d: 0, r: 0 }, SI: { u: '°C', f: function (v) { return v; }, q: 0.5, d: 0, r: 0 } },
    tempd: { US: { u: '°F', f: function (v) { return v * 1.8; }, q: 1, d: 0, r: 0 }, SI: { u: '°C', f: function (v) { return v; }, q: 0.5, d: 0, r: 0 } },
    tempd1: { US: { u: '°F', f: function (v) { return v * 1.8; }, q: 1, d: 1, r: 0 }, SI: { u: '°C', f: function (v) { return v; }, q: 0.5, d: 1, r: 1 } },
    vac: { US: { u: 'inHg', f: function (v) { return v * 0.2953; }, q: 0.1, d: 1, r: 1 }, SI: { u: 'kPa', f: function (v) { return v; }, q: 0.5, d: 0, r: 0 } },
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

  /* ---- drawing ---- */
  function sv(t, a, host) { var e = document.createElementNS(NS, t); for (var k in a) e.setAttribute(k, a[k]); if (host) host.appendChild(e); return e; }
  function put(e, k, v) { var c = e.__w || (e.__w = {}); if (c[k] !== v) { c[k] = v; if (k === 'text') e.textContent = v; else e.setAttribute(k, v); } }
  function pool(g, i, t) { return g.childNodes[i] || sv(t, {}, g); }
  function trim(g, n) { while (g.childNodes.length > n) g.removeChild(g.lastChild); }
  function n1(v) { return v.toFixed(1); }
  /* widths of the figures, measured once for each shape of number (every digit is as wide as the next one) */
  var WIDE = {};
  function wide(e, size) { if (!e.textContent) return 0; var k = size + e.textContent.replace(/\d/g, '0'); if (!WIDE[k]) { var w = 0; try { w = e.getComputedTextLength(); } catch (x) { w = 0; } if (!w) return e.textContent.length * size * 0.58; WIDE[k] = w; } return WIDE[k]; }
  /* places in the gauge's own px: spec sheet of 2026-12-25. The bar hangs from the bottom, the trend takes what is between */
  var SIZE = {
    tall: { w: 138, h: 107, p: 8, name: [13, 18], num: [26, 43], unit: 12, sub: 11.5, rate: [0, 57], word: [1, 57], top: 62, low: 25, bar: [7, 12], mark: [11, 8], lim: 11, line: 1.7, r: 8 },
    wide: { w: 168, h: 92, p: 8, name: [13, 16], num: [24, 42], unit: 12, sub: 11.5, rate: [1, 30], word: [1, 43.5], top: 49, low: 25, bar: [7, 11], mark: [11, 8], lim: 11, line: 1.7, r: 8 },
    panel: { w: 190, h: 118, p: 8, name: [13, 17], num: [22, 40], unit: 12, sub: 12, rate: [1, 17], word: [1, 39], top: 48, low: 27, bar: [8, 14], mark: [12, 9], lim: 11, line: 1.8, r: 6 },
    flat: { w: 190, h: 52, p: 8, name: [13, 19], num: [18, 19], unit: 12, sub: 12, rate: [0, -20], word: [1, 19], top: 27, low: 25, bar: [8, 14], mark: [12, 9], lim: 11, line: 0, r: 6 },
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
  function path(parts, t, sec, f, x0, x1, Y, v) {
    var out = [], per = (x1 - x0) / sec, group = Math.max(1, Math.round(sec / STEP / NB)), i = 0, last = null;
    while (i < parts.length) {
      var g = Math.floor(parts[i].k / group), lo = Infinity, hi = -Infinity, s = 0, n = 0; for (; i < parts.length && Math.floor(parts[i].k / group) === g; i++) { lo = Math.min(lo, parts[i].lo); hi = Math.max(hi, parts[i].hi); s += parts[i].v; n += parts[i].n; }
      var x = Math.max(x0, x1 + ((g + 0.5) * group * STEP - t) * per), m = Y(f(s / n)), a = Y(f(lo)), b = Y(f(hi)); if (x > x1 - 0.5) x = x1 - 0.5;
      if (a - b > 2) { if (last != null && Math.abs(last - a) > Math.abs(last - b)) out.push([x, b], [x, a]); else out.push([x, a], [x, b]); } out.push([x, m]); last = m;
    }
    if (v != null) out.push([x1, Y(v)]); if (out.length === 2) out.splice(1, 0, [(out[0][0] + out[1][0]) / 2, (out[0][1] + out[1][1]) / 2]);   /* Safari loses the color of a line of two points: StdPipe.pointsAttr */ return out.map(function (q) { return n1(q[0]) + ',' + n1(q[1]); }).join(' ');
  }
  /* zones and their edges behind a trend; the edge has the color of the worse of its two zones */
  function bands(g, lines, L, X0, X1, a, b, Y, end) {
    var n = 0, m = 0; L.forEach(function (s, i) { var from = function (j) { return Math.min(j === L.length - 1 && j ? X1 - 3 : X1, X0 + L[j].from * (X1 - X0)); }, Z = s.Z, x0 = from(i), x1 = i < L.length - 1 ? from(i + 1) : end || X1;   /* the dot always stands on the zones of now */ if (x1 - x0 < 0.05) return; Z.forEach(function (z, j) {
      var t = isFinite(z.b) ? Math.max(a, Math.min(b, Y(z.b))) : a, u = isFinite(z.a) ? Math.max(a, Math.min(b, Y(z.a))) : b, e; if (u - t < 0.3) return;
      e = pool(g, n++, 'rect'); put(e, 'x', n1(x0)); put(e, 'width', n1(x1 - x0)); put(e, 'y', n1(t)); put(e, 'height', n1(u - t)); put(e, 'fill', BAR[z.c]); put(e, 'fill-opacity', BACK[z.c]); put(e, 'data-zone', z.c);
      if (j < Z.length - 1 && t > a + 0.5) { var w = RANK[Z[j + 1].c] > RANK[z.c] ? Z[j + 1].c : z.c; e = pool(lines, m++, 'path'); put(e, 'd', 'M' + n1(x0) + ' ' + n1(t) + 'H' + n1(x1)); put(e, 'stroke', EDGE[w]); }
    }); }); trim(g, n); trim(lines, m);
  }

  var now = function () { return performance.now() / 1000; }, calm = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  function rows(ctx) { var p = ctx && typeof ctx.protection === 'function' ? ctx.protection() : null; return (p && p.alarms) || ((RD.PWR_CONTROL || {}).protection || {}).alarms || []; }
  function live() { var D = RD.PwrBoardDriver; return D && D.__dev ? D.__dev().ctx : null; }

  function build(cfg, env, opt) {
    opt = opt || {}; var id = cfg.id, g = G[id], ph = opt.size === 'phone', root = document.createElement('div'), S = null, W = 0, H = 0, nx = 0, least = 0, small = 0, lims = 0;   // least: 11 px on the screen, in the gauge's own px
    root.className = 'bg-gauge'; root.tabIndex = 0; root.setAttribute('role', 'button');
    var svg = sv('svg', { 'aria-hidden': 'true' }, root), box = sv('rect', { fill: '#0e1620' }, svg), name = sv('text', { fill: '#96abbb', 'font-weight': 500 }, svg); name.textContent = ph ? g.phone : g.name;
    var tag = sv('g', { 'class': 'bg-tag' }, svg), tagBox = sv('rect', { rx: 2 }, tag), tagText = sv('text', { 'text-anchor': 'middle', 'font-weight': 700 }, tag);
    var num = sv('text', { 'class': 'bd-ip-val', 'font-weight': 700, 'letter-spacing': -0.2 }, svg), unit = sv('text', { 'class': 'bd-ip-unit', fill: '#9ab0c0', 'font-weight': 500 }, svg), rate = sv('text', { 'class': 'bg-rate', fill: '#d5e0e8' }, svg), word = sv('text', { 'class': 'bg-word' }, svg);
    var ground = sv('rect', { fill: '#0a1118' }, svg), back = sv('g', { 'class': 'bg-back' }, svg), edges = sv('g', { 'stroke-width': 1 }, svg), line = sv('polyline', { 'class': 'bg-line', fill: 'none', stroke: '#f2f7fa', 'stroke-linejoin': 'round' }, svg), dot = sv('circle', { r: 2.4, stroke: '#05080b', 'stroke-width': 0.8 }, svg);
    var bar = sv('g', { 'class': 'bg-bar' }, svg), limLo = sv('text', { fill: '#8499a9' }, svg), limHi = sv('text', { fill: '#8499a9', 'text-anchor': 'end' }, svg), mark = sv('path', { 'class': 'bg-mark', fill: '#fff', stroke: '#05080b', 'stroke-width': 1 }, svg);
    var mem = new Memory(), memLog = new Memory(), lim = new Limits(), limLog = new Limits(), lastT = null, epoch = null, startup = false, held = null, win = null, view = null, ease = null, keys = {}, shownRate = 0, rateAt = null, rateWall = -9, lineT = null, slot = '', slotAt = 0, st = {}, X = null, big = null, keep = {}, aim = 0, aimAt = -9;
    /* the board is made again when the phone is turned or the window changes: the ten minutes behind go with it, in the plant's units. Another plant or start has another epoch, and update() drops them */
    if (opt.from) { mem = opt.from.mem; memLog = opt.from.memLog; lim = opt.from.lim; limLog = opt.from.limLog; lastT = opt.from.lastT; epoch = opt.from.epoch; }

    /* sizes: the tile's own, asked for only when the board has given it others */
    function size() {
      var t = opt.w ? null : root.parentNode && root.parentNode.parentNode, sc = t && t.parentNode ? parseFloat(t.parentNode.style.getPropertyValue('--bd-s')) || 1 : 1, k = opt.w ? opt.w + 'x' + opt.h : t ? t.style.width + t.style.height + sc : ''; if (k === keys.size && W) return false; keys.size = k;
      var w = opt.w || root.offsetWidth, h = opt.h || root.offsetHeight; if (!w || !h) { keys.size = null; if (W) return false; w = 145; h = 112; }
      var fix = opt.size === 'panel' || opt.size === 'flat'; S = fix ? SIZE[opt.size] : ph ? SIZE.phone : (opt.size ? opt.size === 'wide' : w / h > 1.6 || !!(!(RD.BoardCtl && RD.BoardCtl.col()) && RD.BoardCards && RD.BoardCards.state && RD.BoardCards.state().small)) ? SIZE.wide : SIZE.tall;
      var u = fix ? 1 : Math.min(h / S.h, w / (S === SIZE.tall && id === 'imrzl4b7g9m' ? 155 : S.w)); W = w / u; H = h / u; least = ph || fix ? 0 : 11.05 / (u * sc); small = Math.max(S.sub, least); lims = S.lim && Math.max(S.lim, least); keys.bar = keys.win = null; lineT = null;
      put(svg, 'viewBox', '0 0 ' + W.toFixed(2) + ' ' + H.toFixed(2)); var P = S.p, R = W - P, at = function (e, q, z) { put(e, 'x', n1(q[0] ? R : P)); put(e, 'y', q[1]); put(e, 'font-size', z); put(e, 'text-anchor', q[0] ? 'end' : 'start'); };
      put(name, 'x', P); put(name, 'y', S.name[1]); put(name, 'font-size', Math.max(S.name[0], least).toFixed(2)); put(num, 'x', P); put(num, 'y', S.num[1]); put(unit, 'y', S.num[1]); put(unit, 'font-size', Math.max(S.unit, least).toFixed(2)); at(rate, S.rate, small.toFixed(2)); at(word, S.word, small.toFixed(2));
      nx = opt.size === 'flat' ? S.p + wide(name, 13) + 9 : S.p; put(num, 'x', n1(nx)); put(box, 'rx', S.r); put(line, 'stroke-width', S.line); put(tag, 'transform', 'translate(' + n1(R - 10) + ' ' + (S === SIZE.tall ? S.num[1] - 11 : S.name[1] - 10) + ')'); put(tagBox, 'x', -10); put(tagBox, 'y', -1); put(tagBox, 'width', 20); put(tagBox, 'height', 13); put(tagText, 'y', 9.5); put(tagText, 'font-size', 11);
      put(ground, 'x', P); put(ground, 'y', S.top); put(ground, 'width', n1(W - 2 * P)); put(ground, 'height', n1(Math.max(0, H - S.low - S.top))); return true;
    }
    /* limits taken from a program that moves drift by a step to and fro: a new value counts when it is a full step away */
    function still(o, f) { ['nl', 'nh', 'al', 'ah'].forEach(function (k) { var v = o[k], h = keep[k]; if (v != null && h != null && Math.abs(v - h) <= f.q * 1.01 && keep.u === f.u && !o.log) o[k] = h; else keep[k] = v; }); keep.u = f.u; return o; }

    /* figure, unit, rate and word. Where rate and word do not both fit in their line the word stays: the slope says the rest */
    function texts(fig, u, rt, say, color, hot) {
      var amp = /e/.test(fig), z = S === SIZE.flat || S === SIZE.panel ? S.num[0] : ph ? (fig.length > 6 ? 11 : amp || u === 'MPa' ? 12.5 : S.num[0]) : S !== SIZE.wide ? (u === 'MPa' ? 23 : S.num[0]) : amp ? 21 : u === 'MPa' ? 19 : S.num[0], w, wall = now(); put(num, 'text', fig); put(num, 'font-size', z); put(unit, 'text', u); w = wide(num, z);
      if (!slot || w >= slot) { slot = w; slotAt = wall; } else if (wall - slotAt > 10) slot = w; put(unit, 'x', n1(nx + slot + (ph ? 2 : 4)));
      put(word, 'text', say); put(word, 'fill', color); put(word, 'font-weight', hot ? 700 : 500); put(rate, 'text', rt);
      if (rt && say && S === SIZE.tall && wide(rate, small) + wide(word, small + (hot ? 100 : 0)) + 5 > W - 2 * S.p) put(rate, 'text', '');
    }

    var hb = null;
    function hourBar(a, lim) {
      if (a == null) { if (hb) trim(hb, 0); return; } if (!hb) hb = sv('g', { 'class': 'bg-hour' }, svg); var y = S.word[1] - 7, w = Math.min(52, W * 0.33), x = W - S.p - w, k = w / (1.3 * lim), over = a > lim, q = [[x, w, '#263644', 0], [x, Math.min(w, a * k), over ? NUM.alarm : '#9fb4c4', 0], [x + lim * k, w - lim * k, BAR.alarm, 0], [x + lim * k - 0.8, 1.6, '#fff', 3]];
      q.forEach(function (b, i) { var e = pool(hb, i, 'rect'); put(e, 'x', n1(b[0])); put(e, 'y', n1(y - b[3])); put(e, 'width', n1(Math.max(0, b[1]))); put(e, 'height', 6 + 2 * b[3]); put(e, 'fill', b[2]); if (i === 2) put(e, 'fill-opacity', over ? 1 : 0.55); });
    }
    function drawBar(o, Z) {
      var ends = [o.tl != null && o.tl > o.lo ? show(o.tl, f_().d) : '', o.end || (o.th != null && o.th < o.hi ? show(o.th, f_().d) : '')], P = S.p, R = W - P, y = H - S.bar[1], h = S.bar[0];
      put(limLo, 'text', S.lim ? ends[0] : ''); put(limHi, 'text', S.lim ? ends[1] : ''); [limLo, limHi].forEach(function (e, i) { put(e, 'x', n1(i ? R : P)); put(e, 'y', n1(y + 4)); put(e, 'font-size', (lims || 1).toFixed(2)); });
      var x0 = P + (S.lim && ends[0] ? wide(limLo, lims) + 5 : 0), x1 = R - (S.lim && ends[1] ? wide(limHi, lims) + 5 : 0), n = 0, xs = function (v) { return x0 + (Math.max(o.lo, Math.min(o.hi, v)) - o.lo) / (o.hi - o.lo) * (x1 - x0); };
      Z.forEach(function (z) { var a = xs(z.a), b = xs(z.b), e; if (b - a < 0.05) return; e = pool(bar, n++, 'rect'); put(e, 'x', n1(a)); put(e, 'width', n1(Math.max(1, b - a - (b < x1 - 0.1 ? 1 : 0)))); put(e, 'y', n1(y - h / 2)); put(e, 'height', h); put(e, 'fill', BAR[z.c]); put(e, 'data-zone', z.c); });
      if (st.v == null) { e_(); } trim(bar, st.v == null ? 1 : n); X = { x0: x0, x1: x1, at: xs, y: y, h: h };
      function e_() { var e = pool(bar, 0, 'rect'); put(e, 'x', n1(x0)); put(e, 'width', n1(x1 - x0)); put(e, 'y', n1(y - h / 2)); put(e, 'height', h); put(e, 'fill', '#263644'); put(e, 'data-zone', 'none'); }
    }
    function f_() { return famOf(id, st.si); }
    /* the range a walkthrough step names, in its own colour (cyan), on the bar and behind the line; p.mid: the target in the middle */
    var gl = null;
    function goal(o, view, p) {
      var q = (RD.PanelGoals || {})[id], on_ = q && X && st.v != null && !o.log; if (!on_ && p.mid == null) { if (gl) trim(gl, 0); return; } if (!gl) gl = sv('g', { 'class': 'bg-goal' }); if (gl.nextSibling !== line) svg.insertBefore(gl, line);
      var n = 0, a = S.top, b = H - S.low, Y = view && b - a > 8 ? function (v) { return b - (v - view.lo) / (view.hi - view.lo) * (b - a); } : null, P = S.p, R = W - P, el_ = function (t, at) { var e = gl.childNodes[n]; if (!e || e.tagName !== t) { if (e) trim(gl, n); e = sv(t, {}, gl); } n++; for (var k in at) put(e, k, at[k]); };
      if (p.mid != null) { if (Y) el_('path', { d: 'M' + n1(P) + ' ' + n1(Y(p.mid)) + 'H' + n1(R), stroke: '#dfe7ec', 'stroke-width': 1, 'stroke-dasharray': '2 4', fill: 'none', opacity: .8 }); if (X) el_('path', { d: 'M' + n1(X.at(p.mid)) + ' ' + n1(X.y - X.h / 2 - 1) + 'v' + (X.h + 2), stroke: '#fff', 'stroke-width': 1.6, fill: 'none' }); }
      if (on_) {
        var x0 = X.at(q.lo), x1 = X.at(q.hi), y = X.y + X.h / 2 + 3, one = q.lo === q.hi;
        if (Y) { var t = Math.max(a, Math.min(b, Y(q.hi))), u = Math.max(a, Math.min(b, Y(q.lo))); if (u - t > 0.5) el_('rect', { x: n1(P), y: n1(t), width: n1(R - P), height: n1(u - t), fill: '#4fe3ff', 'fill-opacity': .13 }); [[q.hi, t], [q.lo, u]].forEach(function (k) { if (k[1] > a + 0.3 && k[1] < b - 0.3) el_('path', { d: 'M' + n1(P) + ' ' + n1(k[1]) + 'H' + n1(R), stroke: '#4fe3ff', 'stroke-width': 1.3, fill: 'none' }); }); }
        el_('path', { d: one ? 'M' + n1(x0) + ' ' + n1(X.y - X.h / 2 - 2) + 'V' + n1(y + 1) : 'M' + n1(x0) + ' ' + n1(X.y - X.h / 2) + 'V' + n1(y) + 'H' + n1(x1) + 'V' + n1(X.y - X.h / 2), stroke: '#4fe3ff', 'stroke-width': 2, fill: 'none' });
      } trim(gl, n);
    }

    function update(p) {
      if (!p) return; var s = p.snap; if (!s) return;
      var I = s.instruments || {}, M = s.metadata || {}, t = fin(M.sim_time) ? M.sim_time : null, si = p.unitKey === 'SI', f = famOf(id, si), v = p.value, raw = I[g.ins], fresh = size(), wall = now();
      if (v != null && !fin(v) || !fin(raw)) v = null;
      if (epoch !== M.timeline_epoch) { mem = new Memory(); memLog = new Memory(); lim = new Limits(); limLog = new Limits(); epoch = M.timeline_epoch; lastT = null; win = view = held = null; slot = ''; shownRate = 0; rateAt = null; lineT = null; }
      if (t != null && lastT != null && t < lastT) { mem.back(t); memLog.back(t); lim.back(t); limLog.back(t); win = view = held = null; lineT = null; rateAt = null; lastT = null; }   // a rewind: what came before that moment did happen
      if (keys.si !== si) { keys.si = si; win = view = ease = held = null; keep = {}; slot = ''; lineT = null; }   // what is remembered is in the plant's units
      if (t != null && (lastT == null || t > lastT)) {
        var inv = function (x) { return (x - f.f(0)) / (f.f(1) - f.f(0)); }; (lastT == null ? [] : p.fine || []).forEach(function (q) { if (fin(q.t) && q.t < t && (lastT == null || q.t > lastT)) mem.add(q.t, inv(q.v), inv(q.lo), inv(q.hi)); });
        if (v != null) mem.add(t, raw); if (id === 'imrzl4b7g9m' && fin(I.intermediate_range) && I.intermediate_range > 0) memLog.add(t, lg(I.intermediate_range)); lastT = t;
      }
      if (id === 'imrzl4b7g9m') { var was = startup; startup = v != null && !I.rps_scrammed && fin(I.intermediate_range) && I.intermediate_range > 0 && v < (startup ? 1.5 : 1); if (was !== startup) { win = view = held = null; lineT = null; slot = ''; keep = {}; } }
      var o = still(frame(id, s, opt.rows || rows(live()), p, si, startup), f), Z = zonesOf(o), log = !!o.log, x = v == null ? null : log ? lg(I.intermediate_range) : f.f(raw), id0 = function (q) { return q; }, F = log ? id0 : f.f, Mm = log ? memLog : mem, d = p.decimals != null ? p.decimals : id === 'imrzl4b7g9m' ? 1 : f.d;
      var inv0 = function (q) { return isFinite(q) ? (q - f.f(0)) / (f.f(1) - f.f(0)) : q; }, Lm = log ? limLog : lim, past = [{ from: 0, Z: Z }];
      if (t != null) { Lm.note(t, Z, log ? id0 : inv0); if (id === 'imrzl4b7g9m') (log ? lim : limLog).note(t, zonesOf(frame(id, s, opt.rows || rows(live()), p, si, !log)), id0); past = Lm.last(t, WIN, F, Z); }   // power has two scales: each keeps its own limits
      st = { v: x, si: si, o: o, Z: Z, log: log, f: f, past: past, lim: Lm };
      var z = held = x == null ? null : zoneAt(Z, x, held, 0.01 * (o.hi - o.lo)), c = z ? NUM[z.c] : '#8499a9';
      /* a range the walkthrough step says to keep: green in it, yellow outside, wherever the reading stands. An alarm or a trip keeps its own colour */
      var kq = !log && x != null && (RD.PanelGoals || {})[id], k10 = Math.pow(10, d), kx = Math.round(x * k10) / k10, kOut = !!kq && !!kq.keep && (kq.out != null ? kq.out : kx < Math.round(kq.lo * k10) / k10 || kx > Math.round(kq.hi * k10) / k10); if (kq && kq.keep && (!z || RANK[z.c] < 2)) c = kOut ? NUM.alarm : NUM.best;

      /* the figure and its unit: the unit gives way at once and comes back after ten seconds, so a digit that comes and goes does not throw it about */
if (num.style.color !== c && keys.c !== c) { keys.c = c; num.style.color = c; num.setAttribute('fill', c); }
      var fig = x == null ? '—' : log ? amps(I.intermediate_range) : show(x, ph && f.d ? 1 : d);

      /* rate: at most every 2 s of plant time and once a second for the eye; comes at its threshold, goes at half of it */
      if (t != null && (rateAt == null || t - rateAt >= 2 && wall - rateWall >= 1 || t < rateAt)) { rateAt = t; rateWall = wall; var r = log ? 0 : slope(Mm.last(t, 60).map(function (q) { return { t: q.t / q.n, v: q.v / q.n }; }), t), D = g.dead / (g.fam ? FAM[g.fam].US.f(1) - FAM[g.fam].US.f(0) : 1); shownRate = Math.abs(r) >= D || shownRate && r * shownRate > 0 && Math.abs(r) >= D / 2 ? r : 0; }
      if (z && z.c === 'ok' && !log) { var a1 = aimOf(o, x, Math.sign(shownRate), aim); if (a1 !== aim && (!aim || o.al == null || o.ah == null || wall - aimAt >= AIM)) { aim = a1; aimAt = wall; } } else aim = 0;
      var stands = alarms(s, z), say = z && !(z.c === 'ok' && stands[(aim || z.q) < 0 ? 'low' : 'high']) ? wordOf(id, o, z, x, f.d && S !== SIZE.tall ? { d: 1 } : f, ph, S === SIZE.wide, aim) : '', rt = x == null ? '' : log ? (fin(I.startup_rate) ? (I.startup_rate < -0.05 ? '−' : '+') + Math.abs(I.startup_rate).toFixed(1) + ' DPM' : '') : shownRate ? rateText(shownRate * (f.f(1) - f.f(0)), f) : '';
      /* while the plant is heated up or cooled down (Mode 3 to 5) the rate stands per hour, as its limit does, with a small bar and a mark at the limit (the plant's own alarm on that rate) */
      var hr = !ph && RD.BoardCtl && RD.BoardCtl.col() && id === 'ims2immk7ks' && I.plant_mode >= 3 && fin(I.tavg_rate), hl = null; if (hr) { (opt.rows || rows(live())).forEach(function (a) { if (a.instrument === 'tavg_rate' && fin(a.setpoint)) hl = hl == null ? Math.abs(a.setpoint) : Math.min(hl, Math.abs(a.setpoint)); }); var rh = I.tavg_rate * (si ? 1 : 1.8), r1 = Math.round(rh); rt = (r1 < 0 ? '−' : '+') + Math.abs(r1) + ' ' + f.u + '/h'; if (hl != null) { hl = hl * (si ? 1 : 1.8); if (!z || RANK[z.c] < 2) say = ''; } }
      hourBar(hr && hl != null && !say ? Math.abs(rh) : null, hl);
      if (ph && say) rt = ''; if (log && !say && !ph) say = v.toFixed(1) + (S === SIZE.wide ? ' %' : ' % power');   // the steps of a startup name this figure
      var gq = p.sayGoal && (RD.PanelGoals || {})[id]; if (gq && x != null) say = x > gq.hi ? off(x, gq.hi, f) + ' above range' : x < gq.lo ? off(x, gq.lo, f) + ' below range' : 'in range';
      var hot = !!z && (z.c === 'alarm' || z.c === 'trip'); texts(fig, log ? 'A' : f.u, rt, say, hot ? c : say === 'TRIP BLOCKED' || say === 'BLOCKED' || log ? '#8499a9' : gq && say !== 'in range' ? (gq.keep ? NUM.alarm : '#4fe3ff') : '#dfe7ec', hot);
      put(box, 'stroke', hot ? c : '#22323e'); var bw = hot ? 1.5 : 1; put(box, 'stroke-width', bw); put(box, 'x', bw / 2); put(box, 'y', bw / 2); put(box, 'width', (W - bw).toFixed(2)); put(box, 'height', (H - bw).toFixed(2)); if (root.classList.contains('bd-alarm-hue') !== hot) root.classList.toggle('bd-alarm-hue', hot);

      /* bar */
      var bk = JSON.stringify([o.tl, o.al, o.nl, o.nh, o.ah, o.th, o.lo, o.hi, o.end, x == null, si]); if (bk !== keys.bar || fresh) { keys.bar = bk; drawBar(o, Z); keys.win = null; }
      if (x == null) put(mark, 'd', ''); else {
        var out = x < o.lo ? -1 : x > o.hi ? 1 : 0, px = Math.max(X.x0 + 2, Math.min(X.x1 - 2, X.at(x))), q = ph ? [8, 5] : [11, 7];
        put(mark, 'd', out ? 'M' + n1(out < 0 ? X.x0 - 1 : X.x1 + 1) + ' ' + n1(X.y) + 'l' + -out * q[0] + ' ' + -q[1] + 'v' + 2 * q[1] + 'z' : 'M' + n1(px) + ' ' + n1(X.y - X.h / 2 + 1) + 'l' + -S.mark[0] / 2 + ' ' + -S.mark[1] + 'h' + S.mark[0] + 'z'); put(mark, 'data-out', out);
      }

      /* trend */
      var parts = t == null ? [] : Mm.last(t, WIN); if (x == null || !parts.length) { put(dot, 'r', 0); if (parts.length && view) { var y0 = S.top, y1 = H - S.low; put(line, 'points', path(parts, t, WIN, F, S.p, W - S.p - 4, function (q) { return Math.max(y0, Math.min(y1, y1 - (q - view.lo) / (view.hi - view.lo) * (y1 - y0))); }, null)); lineT = null; } else { put(line, 'points', ''); trim(back, 0); trim(edges, 0); } }
      else {
        var mn = x, mx = x; parts.forEach(function (b) { mn = Math.min(mn, F(b.lo)); mx = Math.max(mx, F(b.hi)); }); var n0 = win && win.count; win = windowOf(win, Z, z, mn, mx, x, Math.sign(log ? (I.startup_rate || 0) : shownRate), o.hi - o.lo, log, wall);
        if (win.count !== n0) { ease = view && !calm && !opt.still ? { from: view, at: wall } : null; if (!ease) view = win.n; }
        if (ease) { var e = Math.min(1, (wall - ease.at) / 0.5), k = e * e * (3 - 2 * e); view = { lo: ease.from.lo + (win.n.lo - ease.from.lo) * k, hi: ease.from.hi + (win.n.hi - ease.from.hi) * k }; if (e >= 1) { ease = null; view = win.n; } else if (mn < view.lo || mx > view.hi) view = { lo: Math.min(view.lo, mn), hi: Math.max(view.hi, mx) }; }   // the line is never cut
        if (p.view) view = p.view; var strip = p.view ? -1e9 : 0.1 * (view.hi - view.lo); if (z.b < view.lo + strip) view = { lo: z.b - strip, hi: view.hi }; else if (z.a > view.hi - strip) view = { lo: view.lo, hi: z.a + strip };   // and the zone it is in is always seen
        var a = S.top, b = H - S.low, x0 = S.p, x1 = W - S.p, Y = function (q) { return Math.max(a, Math.min(b, b - (q - view.lo) / (view.hi - view.lo) * (b - a))); }, wk = view.lo + '|' + view.hi, moved = wk !== keys.win;
        
        var turn = keys.past !== past.length || past.length > 1 && Math.abs(past[past.length - 1].from - keys.from) > 0.004; if (moved || turn) { keys.win = wk; keys.past = past.length; keys.from = past[past.length - 1].from; bands(back, edges, past, x0, x1 - 4, a, b, Y, x1); }
        if (moved || turn || lineT == null || t < lineT || t - lineT >= 0.7 || Math.abs(Y(x) - keys.y) > 0.4) { lineT = t; keys.y = Y(x); put(line, 'points', path(parts, t, WIN, F, x0, x1 - 4, Y, x)); put(dot, 'cx', n1(x1 - 4)); put(dot, 'cy', n1(Y(x))); }
        put(dot, 'r', 2.4); put(dot, 'fill', c);
      }
      goal(o, view, p);
      if (big) big.draw(st, Mm, t, F, z, say || rt, num.textContent, unit.textContent);
    }

    /* what the alarm list says of this reading: HI or LO beside the name, filled until it is acknowledged; the alarm's own name and state for the pointer and the ear. No flashing */
    function alarms(s, z) {
      var R = opt.rows || rows(live()), on = [], new_ = false, dir = {}; (s.alarms || []).forEach(function (a) {
        if (!a || a.state === 'clear' || a.priority === 'status') return; var r = R.filter(function (q) { return q.id === a.id; })[0]; if (!r || r.instrument !== g.ins && r.instrument !== g.dev || !/^(low|high)$/.test(r.direction)) return;
        var un = /unack/.test(a.state); if (un) new_ = true; dir[r.direction] = 1; on.push([a.tile_label || r.label_learning, a.priority, un]);
      });
      var w = !on.length || dir.low && dir.high ? '' : dir.low ? 'LO' : 'HI', k = w + new_ + JSON.stringify(on) + (z && z.c); if (keys.al === k) return dir; keys.al = k;
      var c = z && z.c === 'trip' ? NUM.trip : NUM.alarm; put(tag, 'visibility', w && !ph ? 'visible' : 'hidden'); put(tagText, 'text', w); put(tagBox, 'fill', new_ ? c : 'none'); put(tagText, 'fill', new_ ? '#0e1620' : c);
      var worst = on.some(function (q) { return q[1] === 'critical'; }) ? 'critical' : on.length ? 'caution' : ''; if (worst) root.setAttribute('data-alarm', worst); else root.removeAttribute('data-alarm'); if (on.length) root.setAttribute('data-ack', new_ ? 'no' : 'yes'); else root.removeAttribute('data-ack');
      root.title = on.map(function (q) { return (q[1] === 'critical' ? 'Critical alarm: ' : 'Alarm: ') + q[0] + (q[2] ? ' (not acknowledged)' : ' (acknowledged)'); }).join('\n'); root.setAttribute('aria-label', g.name + '. Show the last ten minutes.' + (on.length ? ' ' + root.title : '')); return dir;   // the sides on which an alarm stands: there no "12 to alarm" while the reading comes back
    }

    function open() { if (big) { big.close(); return; } big = large(id, root, function () { big = null; }); if (last) update(last); }
    var last = null; root.addEventListener('click', function (e) { e.stopPropagation(); open(); }); root.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); open(); } });
    return {
      el: root, update: function (p) { if (p && p.snap) last = p; update(p); }, reset: function () { epoch = undefined; }, destroy: function () { if (big) big.close(); },
      memory: function () { return { mem: mem, memLog: memLog, lim: lim, limLog: limLog, lastT: lastT, epoch: epoch }; },
      texts: function () { slot = ''; texts.apply(null, arguments); }, state: function () { return { zone: held && held.c, side: held && held.q, frame: st.o, zones: st.Z, value: st.v, window: view, count: win && win.count, why: win && win.why, startup: startup, parts: mem.b.length, limits: Math.max(lim.h.length, limLog.h.length) }; }
    };
  }

  /* ---- THE LARGE VIEW: ten minutes, the zones by name and limit, one sentence. Over the board, nothing under it moves ---- */
  var openOne = null;
  function large(id, from, gone) {
    if (openOne) openOne.close(); var small = window.innerWidth < 700, k = small ? 1 : Math.max(1, Math.min(1.5, window.innerWidth / 1680)), W = small ? Math.min(377, window.innerWidth - 12) : 470, H = 270, g = G[id], e = document.createElement('div'), r = from.getBoundingClientRect(); e.className = 'bg-large'; e.setAttribute('role', 'dialog'); e.setAttribute('aria-label', g.name + ', the last ten minutes');
    e.style.width = W * k + 'px'; e.style.height = H * k + 'px'; var pn = document.querySelector('.cc-panel'), edge = pn ? pn.getBoundingClientRect().left : 0; if (edge < r.right) edge = window.innerWidth; e.style.left = Math.max(6, Math.min(edge - W * k - 6, r.left)) + 'px'; e.style.top = Math.max(6, Math.min(window.innerHeight - H * k - 6, r.bottom + 6)) + 'px';
    /* beside the controls, not on them, where the gauge stands beside them */
    var x = document.createElement('button'); x.type = 'button'; x.className = 'bg-close'; x.textContent = '×'; x.setAttribute('aria-label', 'Close'); x.style.fontSize = 20 * k + 'px'; x.style.width = x.style.height = 32 * k + 'px';
    var s = sv('svg', { viewBox: '0 0 ' + W + ' ' + H, 'aria-hidden': 'true' }, e), box = sv('rect', { x: 0.75, y: 0.75, width: W - 1.5, height: H - 1.5, rx: 8, fill: '#0e1620', 'stroke-width': 1.5 }, s), tx = function (c, z, o) { return sv('text', Object.assign({ fill: c, 'font-size': z }, o || {}), s); };
    var name = tx('#96abbb', 14, { x: 14, y: 24 }); name.textContent = g.name; var num = tx('#fff', 30, { x: 14, y: 55, 'font-weight': 700 }), unit = tx('#9ab0c0', 14, { y: 55 }), word = tx('#dfe7ec', 14, { y: 55, 'font-weight': 500 }), x0 = 48, x1 = W - 138, a = 70, b = 220;
    sv('rect', { x: x0, y: a, width: x1 - x0, height: b - a, fill: '#0a1118' }, s); var back = sv('g', {}, s), lines = sv('g', { 'stroke-width': 1 }, s), bar = sv('g', {}, s), names = sv('g', {}, s), scale = sv('g', {}, s), line = sv('polyline', { fill: 'none', stroke: '#f2f7fa', 'stroke-width': 1.8, 'stroke-linejoin': 'round' }, s), dot = sv('circle', { r: 3, stroke: '#05080b' }, s);
    [10, 8, 6, 4, 2, 0].forEach(function (m) { var t = tx('#8499a9', 11, { x: x1 - m / 10 * (x1 - x0), y: b + 16, 'text-anchor': 'middle' }); t.textContent = m ? '−' + m + (m === 10 ? ' min' : '') : 'now'; }); var say = tx('#dbe5ec', 13, { x: 14, y: 259 });
    e.appendChild(x); document.body.appendChild(e); var key = '', ago = '', done = false;
    function draw(st, mem, t, F, z, w, n, u) {
      var o = st.o, f = st.f, parts = mem.last(t, HIST), lo = o.lo, hi = o.hi, sz = z ? NUM[z.c] : '#8499a9', hot = z && RANK[z.c] > 1; 
      parts.forEach(function (q) { lo = Math.min(lo, F(q.lo)); hi = Math.max(hi, F(q.hi)); }); var Y = function (v) { return b - (v - lo) / (hi - lo) * (b - a); }, k2 = [lo, hi, o.tl, o.al, o.nl, o.nh, o.ah, o.th, f.u, o.log].join(), L = st.lim ? st.lim.last(t, HIST, F, st.Z) : [{ from: 0, Z: st.Z }], lk = L.map(function (q) { return Math.round(q.from * 400); }).join();
      put(num, 'text', n); put(num, 'fill', sz); put(unit, 'text', u); var ex = 14 + wide(num, 30) + 5; put(unit, 'x', n1(ex)); put(word, 'text', w); put(word, 'fill', hot ? sz : '#dfe7ec'); put(word, 'x', n1(ex + wide(unit, 14) + 14)); put(box, 'stroke', hot ? sz : '#34495a'); put(say, 'text', o.log ? SAY_LOW : g.say); put(say, 'font-size', Math.min(13, 13 * (W - 28) / Math.max(1, wide(say, 13))).toFixed(2));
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
    var props = D.compProps; D.compProps = function (item, s) { var p = props.apply(D, arguments); if (p && item && G[item.id] && on()) p.snap = s; return p; };
  }
  RD.BoardGauges = { G: G, RED: RED, K_IR: K_IR, limits: limits, frame: frame, zones: zonesOf, zoneAt: zoneAt, aim: aimOf, word: wordOf, slope: slope, rate: rateText, window: windowOf, build: build, made: made, tune: function (q) { if (q.now) now = q.now; if (q.still != null) calm = q.still; }, fam: famOf, colors: { bar: BAR, num: NUM, back: BACK, edge: EDGE } };
})();
