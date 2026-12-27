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
  var SAY_LOW = 'Below 1 % power, a neutron detector shows what the reactor does.';
  var FAM = {
    temp: { US: { u: '°F', f: function (v) { return v * 1.8 + 32; }, q: 1, d: 0, r: 0 }, SI: { u: '°C', f: function (v) { return v; }, q: 0.5, d: 0, r: 0 } },
    tempd: { US: { u: '°F', f: function (v) { return v * 1.8; }, q: 1, d: 0, r: 0 }, SI: { u: '°C', f: function (v) { return v; }, q: 0.5, d: 0, r: 0 } },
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

  /* ---- PROTOTYPE, ?strip=a | b (owner, 2026-12-26: "the new vital gauges seem hard to see in some ways.the stirps are small, the bands at the bottom are sometimes very narrow.") ----
   * a: one drawing, the trend, three times as high, with its zones and limits; the bar goes. b: the bar is the main thing, thick, the trend small above it. c: a round gauge, the number in its middle, an arrow for the trend, no history (owner, 2026-12-26: "what about round gauges and a trend arrow?"). 
   * d: the zones as a flat arc, the number in it, the trend line across the width under it (owner, 2026-12-26: "what about a round gauge with a number in the middle and the trendline under? the gauge would be kind of like the strip but in an arc"). Without it: as before.
   * THE TREND'S SCALE IS ALWAYS STRAIGHT, so that a steady fall is a straight line. No zone is thinner than ZMIN px because the RANGE is chosen for that: a stretch round the reading, as many limits
   * in it as fit, first the next one in the direction of travel. What does not fit is left out whole, and the line may come in from the edge. Only the bar of b and the arc of c, where no time is drawn, are stretched. */
  var STRIP = (/[?&]strip=([abcd])\b/.exec(location.search || '') || [])[1] || '', TALLER = STRIP === 'd' ? 43 : STRIP ? 20 : 0, ZMIN = 8.8, CYAN = '#5fe0ff';
  /* is every zone that shows between lo and hi at least the share m of the height? */
  function clear(Z, lo, hi, m) { return Z.every(function (z) { var h = Math.min(hi, z.b) - Math.max(lo, z.a); return h <= 1e-9 * (hi - lo) || h >= 0.985 * m * (hi - lo); }); }
  /* R: the range the walkthrough step asks for ({ lo, hi }, either may be missing) */
  /* d draws no zones behind its line: the whole line, the range of the step, and the next alarm or trip if it is not far */
  function plain(Z, v, mn, mx, dir, span, log, R, zero) {
    var S = [v, mn, mx], c = []; if (R) S.push(R.lo == null ? v : R.lo, R.hi == null ? v : R.hi); Z.forEach(function (z, i) { if (i && (z.q > 0 && RANK[z.c] > 1 || Z[i - 1].q < 0 && RANK[Z[i - 1].c] > 1)) c.push(z.a); });
    c.sort(function (p, q) { var w = function (e) { return Math.abs(e - v) * (dir && (e - v) * dir < 0 ? 3 : 1); }; return w(p) - w(q); }); if (c.length && Math.abs(c[0] - v) < (log ? 3 : 0.25 * span)) S.push(c[0]);
    var lo = Math.min.apply(0, S), hi = Math.max.apply(0, S), h = Math.max((hi - lo) / 0.74, log ? 2 : 0.12 * span), k = (lo + hi) / 2; if (!dir && !R && mx - mn < 0.1 * span) { h = 2.7 * Math.max(hi - v, v - lo, 0.044 * span); k = v; } lo = k - h / 2; if (zero && lo < -0.1 * h) lo = -0.1 * h; return { lo: lo, hi: lo + h };
  }
  function fit(Z, v, mn, mx, dir, span, m, log, R, zero) {
    if (STRIP === 'd') return plain(Z, v, mn, mx, dir, span, log, R, zero);
    var E = [], best = null, top = -1e9, i, j; Z.forEach(function (z) { if (isFinite(z.b)) E.push(z.b); });
    var up = E.filter(function (e) { return e > v; })[0], dn = E.filter(function (e) { return e <= v; }).pop(), least = log ? 2 : (STRIP === 'b' ? 0.14 : LEAST) * span, far = log ? 2 : 0.42 * span, near = up == null ? dn : dn == null || up - v < v - dn ? up : dn;
    var test = function (S, bonus) {
      var lo = Math.min.apply(0, S), hi = Math.max.apply(0, S), a = lo === v ? 0.16 : m, b = hi === v ? 0.16 : m, H = Math.max((hi - lo) / (1 - a - b), least), over = H - (hi - lo) / (1 - a - b); lo -= a * H + over * 0.5; hi = lo + H; if (!E.some(function (e) { return e > lo && e < hi; }) && H < far) { lo -= (far - H) / 2; hi = lo + far; } if (zero && lo < -0.07 * (hi - lo)) { hi = Math.max(hi, v / 0.84, Math.min(hi - lo, far)); lo = -0.07 * hi; }
      [-1, 1].forEach(function (d) { E.forEach(function (e) { if (d < 0 && e > lo && e - lo < 0.98 * m * (hi - lo) && e < v) lo = e; if (d > 0 && e < hi && hi - e < 0.98 * m * (hi - lo) && e > v) hi = e; }); });   // a sliver at the edge is left out
      if (!clear(Z, lo, hi, m) || v < lo + 0.06 * (hi - lo) && !(zero && lo < 0) || v > hi - 0.06 * (hi - lo)) return;
      var c = bonus, wide = Math.max(mx - mn, 1e-9); E.forEach(function (e) { if (e <= lo + 1e-9 || e >= hi - 1e-9) return; c += 1; if (e === up) c += dir > 0 ? 6 : 3; if (e === dn) c += dir < 0 ? 6 : 3; if (e === near) c += 2; });
      c += 5 * (Math.min(hi, mx) - Math.max(lo, mn)) / wide; if (c > top + 1e-9) { top = c; best = { lo: lo, hi: hi }; }
    };
    var sets = [[v]]; for (i = 0; i < E.length; i++) for (j = i; j < E.length; j++) sets.push([v, E[i], E[j]]);
    sets.forEach(function (S) { test(S, 0); test(S.concat(mn, mx), 0.5); if (R) { var q = S.concat(R.lo == null ? [] : R.lo, R.hi == null ? [] : R.hi); test(q, 9); test(q.concat(mn, mx), 9.5); if (R.lo != null && v < R.lo) test(S.concat(R.lo), 5); if (R.hi != null && v > R.hi) test(S.concat(R.hi), 5); } });
    if (!best) { var z = Z.filter(function (q) { return v < q.b; })[0], k = Math.min(least, z.b - z.a), l0 = Math.max(z.a, Math.min(z.b - k, v - k / 2)); best = { lo: l0, hi: l0 + k }; }   // a zone too narrow for any neighbor: it alone
    return best;
  }
  /* set anew only when the reading nears the edge, comes into another zone whose next limit is not in the picture, a limit has moved so that a zone would be thin, the step asks for another range, or after a long calm */
  function fitted(W, Z, z, mn, mx, v, dir, span, m, log, R, zero, now) {
    var n = W && W.n, why = null, t, h; W = W || { quiet: now, count: 0 }; var rk = R ? [R.lo == null, R.hi == null, R.id].join() : ''; if (!n || W.log !== !!log || W.span !== span || W.rk !== rk) why = 'new'; else {
      h = n.hi - n.lo; t = fit(Z, v, mn, mx, dir, span, m, log, R, zero); var other = t.lo < n.lo - 0.1 * h || t.hi > n.hi + 0.1 * h || t.hi - t.lo < 0.7 * h;
      if (v < n.lo + 0.05 * h && !(zero && n.lo < 0) || v > n.hi - 0.05 * h || STRIP === 'd' && (mn < n.lo || mx > n.hi)) why = 'edge'; else if (STRIP !== 'd' && !clear(Z, n.lo, n.hi, m * 0.925)) why = 'thin'; else if (W.c !== z.c + z.q) { if (other) why = 'zone'; else W.c = z.c + z.q; } else if (R && other && (R.lo != null && (R.lo < n.lo || R.lo > n.hi) || R.hi != null && (R.hi > n.hi || R.hi < n.lo)) && now - W.quiet > 3) why = 'step';
      if (!why) { if (!other) W.quiet = now; else if (now - W.quiet > CALM) why = 'calm'; }
    }
    if (why) { t = fit(Z, v, mn, mx, dir, span, m, log, R, zero); if (n && t.lo === n.lo && t.hi === n.hi) return W; W.n = t; W.c = z.c + z.q; W.rk = rk; W.span = span; W.log = !!log; W.quiet = now; W.why = why; W.count++; }
    return W;
  }
  /* WHAT THE STEP ASKS OF THIS GAUGE, in the units shown: the range to keep (`out` of a numbered action), else the target of the first check not met. Tavg minus Tref stands on Coolant temp: Tref is added. word: how it is said */
  var ASKS = { power_pct: ['imrzl4b7g9m'], tavg_c: ['ims2immk7ks'], tavg_tref_dev_c: ['ims2immk7ks', 1], subcooling_c: ['ims2immxl2s'], pressure_mpa: ['ims2immsvn6'], pzr_level_pct: ['ims2immon9z'], sg_level_pct: ['ims2imn1nny'] }, step0 = {};
  function stepNow(ck) {
    var k = ck.procedure_id + ck.step_index; if (step0.k === k) return step0.st; var P = RD.MANUAL_PROCEDURES || {}, pr = null; [ck.profile_key, 'pwr2'].forEach(function (q) { pr = pr || (P[q] || []).filter(function (x) { return x.id === ck.procedure_id; })[0]; });
    step0 = { k: k, st: pr && pr.steps[ck.step_index] || null }; return step0.st;
  }
  function asked(id, s, f) {
    var ck = (s.instructor || {}).checklist, st = ck && !ck.complete ? stepNow(ck) : null, I = s.instruments || {}, o = null; if (!st) return null;
    var here = function (p) { var a = ASKS[p]; return a && a[0] === id && (!a[1] || fin(I.tref)) ? a : null; }, set = function (p, lo, hi, keep, n) { var q = here(p)[1] ? I.tref : 0; o = { lo: lo == null || lo <= -900 ? null : f.f(lo + q), hi: hi == null || hi >= 900 ? null : f.f(hi + q), keep: keep, id: ck.procedure_id + ck.step_index + (keep ? 'k' : 'a' + n) }; if (o.lo == null && o.hi == null) o = null; };
    (st.do || []).some(function (d) { if (d.out && here(d.out.p)) { set(d.out.p, d.out.lo, d.out.hi, true); return true; } });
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
  /* places in the gauge's own px: spec sheet of 2026-12-25. The bar hangs from the bottom, the trend takes what is between */
  var SIZE = {
    tall: { w: 138, h: 107, p: 8, name: [13, 18], num: [26, 43], unit: 12, sub: 11.5, rate: [0, 57], word: [1, 57], top: 62, low: 25, bar: [7, 12], mark: [11, 8], lim: 11, line: 1.7, r: 8 },
    wide: { w: 168, h: 92, p: 8, name: [13, 16], num: [24, 42], unit: 12, sub: 11.5, rate: [1, 30], word: [1, 43.5], top: 49, low: 25, bar: [7, 11], mark: [11, 8], lim: 11, line: 1.7, r: 8 },
    phone: { w: 62, h: 80, p: 4, name: [10, 13], num: [15, 29], unit: 10, sub: 10, rate: [0, 41], word: [0, 41], top: 45, low: 19, bar: [5, 9], mark: [8, 6], lim: 0, line: 1.4, r: 5 }
  };
  if (STRIP) { SIZE.tall.h = 126; SIZE.wide.h = 110; ['tall', 'wide'].forEach(function (k) { SIZE[k].low = STRIP === 'b' ? 41 : 6; }); if (STRIP === 'd') { SIZE.tall.h = 149; SIZE.tall.top = 102; SIZE.tall.rate = [0, 97]; SIZE.tall.word = [1, 97]; } }
  var SMALL = Object.assign({}, SIZE.tall, { top: 117, rate: [0, 111], word: [1, 111], flat: 5 });   // d in a small window (1366x768): the same type is twice as large here, so the figures of the ends stand beside the arc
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

  function build(cfg, env, opt) {
    opt = opt || {}; var id = cfg.id, g = G[id], ph = opt.size === 'phone', root = document.createElement('div'), S = null, W = 0, H = 0, mu = 8, ask = null, askLo = new Memory(), askHi = new Memory(), least = 0, small = 0, lims = 0;   // least: 11 px on the screen, in the gauge's own px
    root.className = 'bg-gauge'; root.tabIndex = 0; root.setAttribute('role', 'button');
    var svg = sv('svg', { 'aria-hidden': 'true' }, root), box = sv('rect', { fill: '#0e1620' }, svg), name = sv('text', { fill: '#96abbb', 'font-weight': 500 }, svg); name.textContent = ph ? g.phone : g.name;
    var tag = sv('g', { 'class': 'bg-tag' }, svg), tagBox = sv('rect', { rx: 2 }, tag), tagText = sv('text', { 'text-anchor': 'middle', 'font-weight': 700 }, tag);
    var num = sv('text', { 'class': 'bd-ip-val', 'font-weight': 700, 'letter-spacing': -0.2 }, svg), unit = sv('text', { 'class': 'bd-ip-unit', fill: '#9ab0c0', 'font-weight': 500 }, svg), rate = sv('text', { 'class': 'bg-rate', fill: '#d5e0e8' }, svg), word = sv('text', { 'class': 'bg-word' }, svg);
    var ground = sv('rect', { fill: '#0a1118' }, svg), back = sv('g', { 'class': 'bg-back' }, svg), edges = sv('g', { 'stroke-width': 1 }, svg), line = sv('polyline', { 'class': 'bg-line', fill: 'none', stroke: '#f2f7fa', 'stroke-linejoin': 'round' }, svg), dot = sv('circle', { r: 2.4, stroke: '#05080b', 'stroke-width': 0.8 }, svg);
    var bar = sv('g', { 'class': 'bg-bar' }, svg), limLo = sv('text', { fill: '#8499a9' }, svg), limHi = sv('text', { fill: '#8499a9', 'text-anchor': 'end' }, svg), mark = sv('path', { 'class': 'bg-mark', fill: '#fff', stroke: '#05080b', 'stroke-width': 1 }, svg), S2 = ph ? '' : STRIP;
    if (S2) { put(line, 'stroke-linecap', 'round'); var cast = sv('polyline', { fill: 'none', stroke: '#05080b', 'stroke-opacity': 0.75, 'stroke-linejoin': 'round' }), goal = sv('g', { 'class': 'bg-goal', 'stroke-linejoin': 'round', fill: 'none', stroke: CYAN }), figs = sv('g', { 'class': 'bg-figs' }); svg.insertBefore(goal, line); svg.insertBefore(cast, line); svg.insertBefore(figs, mark); put(back, 'shape-rendering', 'crispEdges'); }
    var mem = new Memory(), memLog = new Memory(), lim = new Limits(), limLog = new Limits(), lastT = null, epoch = null, startup = false, held = null, win = null, view = null, ease = null, keys = {}, shownRate = 0, rateAt = null, rateWall = -9, lineT = null, slot = '', slotAt = 0, st = {}, X = null, big = null, keep = {}, aim = 0, aimAt = -9;
    /* the board is made again when the phone is turned or the window changes: the ten minutes behind go with it, in the plant's units. Another plant or start has another epoch, and update() drops them */
    if (opt.from) { mem = opt.from.mem; memLog = opt.from.memLog; lim = opt.from.lim; limLog = opt.from.limLog; lastT = opt.from.lastT; if (opt.from.askLo) { askLo = opt.from.askLo; askHi = opt.from.askHi; ask = opt.from.ask; } epoch = opt.from.epoch; }

    /* sizes: the tile's own, asked for only when the board has given it others */
    function size() {
      var t = opt.w ? null : root.parentNode && root.parentNode.parentNode, sc = t && t.parentNode ? parseFloat(t.parentNode.style.getPropertyValue('--bd-s')) || 1 : 1, k = opt.w ? opt.w + 'x' + opt.h : t ? t.style.width + t.style.height + sc : ''; if (k === keys.size && W) return false; keys.size = k;
      var w = opt.w || root.offsetWidth, h = opt.h || root.offsetHeight; if (!w || !h) { keys.size = null; if (W) return false; w = 145; h = 112; }
      S = ph ? SIZE.phone : (opt.size ? opt.size === 'wide' : w / h > 1.6 || !!(RD.BoardCards && RD.BoardCards.state && RD.BoardCards.state().small)) ? SIZE.wide : SIZE.tall; if (S2 === 'c' || S2 === 'd') S = S2 === 'd' && w / h > 1.3 ? SMALL : SIZE.tall;
      var u = Math.min(h / S.h, w / (S !== SIZE.wide && !ph && id === 'imrzl4b7g9m' ? 155 : S.w)); W = w / u; H = h / u; least = ph ? 0 : (STRIP ? 12.05 : 11.05) / (u * sc); mu = ZMIN / (u * sc); small = Math.max(S.sub, least); lims = S.lim && Math.max(S.lim, least); keys.bar = keys.win = null; lineT = null;
      put(svg, 'viewBox', '0 0 ' + W.toFixed(2) + ' ' + H.toFixed(2)); var P = S.p, R = W - P, at = function (e, q, z) { put(e, 'x', n1(q[0] ? R : P)); put(e, 'y', q[1]); put(e, 'font-size', z); put(e, 'text-anchor', q[0] ? 'end' : 'start'); };
      put(name, 'x', P); put(name, 'y', S.name[1]); put(name, 'font-size', Math.max(S.name[0], least).toFixed(2)); put(num, 'x', P); put(num, 'y', S.num[1]); put(unit, 'y', S.num[1]); put(unit, 'font-size', Math.max(S.unit, least).toFixed(2)); at(rate, S.rate, small.toFixed(2)); at(word, S.word, small.toFixed(2));
      put(box, 'rx', S.r); put(line, 'stroke-width', S.line); put(tag, 'transform', 'translate(' + n1(R - 10) + ' ' + (S !== SIZE.wide && !ph ? S.num[1] - 11 : S.name[1] - 10) + ')'); put(tagBox, 'x', -10); put(tagBox, 'y', -1); put(tagBox, 'width', 20); put(tagBox, 'height', 13); put(tagText, 'y', 9.5); put(tagText, 'font-size', S2 ? least.toFixed(2) : 11);
      put(ground, 'x', P); put(ground, 'y', S.top); put(ground, 'width', n1(W - 2 * P)); put(ground, 'height', S2 === 'c' ? 0 : n1(H - S.low - S.top)); return true;
    }
    /* limits taken from a program that moves drift by a step to and fro: a new value counts when it is a full step away */
    function still(o, f) { ['nl', 'nh', 'al', 'ah'].forEach(function (k) { var v = o[k], h = keep[k]; if (v != null && h != null && Math.abs(v - h) <= f.q * 1.01 && keep.u === f.u && !o.log) o[k] = h; else keep[k] = v; }); keep.u = f.u; return o; }

    /* figure, unit, rate and word. Where rate and word do not both fit in their line the word stays: the slope says the rest */
    function texts(fig, u, rt, say, color, hot) {
      var amp = /e/.test(fig), z = ph ? (fig.length > 6 ? 11 : amp || u === 'MPa' ? 12.5 : S.num[0]) : S !== SIZE.wide ? (u === 'MPa' ? 23 : S.num[0]) : amp ? 21 : u === 'MPa' ? 19 : S.num[0], w, wall = now(); put(num, 'text', fig); put(num, 'font-size', z); put(unit, 'text', u); w = wide(num, z);
      if (!slot || w >= slot) { slot = w; slotAt = wall; } else if (wall - slotAt > 10) slot = w; put(unit, 'x', n1(S.p + slot + (ph ? 2 : 4)));
      put(word, 'text', say); put(word, 'fill', color); put(word, 'font-weight', hot ? 700 : 500); if (S2) put(word, 'font-style', / in \d+ min$/.test(say) ? 'italic' : 'normal');   /* a forecast is drawn unlike a reading (1.2.5-11) */ put(rate, 'text', rt);
      if (rt && say && S !== SIZE.wide && !ph && wide(rate, small) + wide(word, small + (hot ? 100 : 0)) + 5 > W - 2 * S.p) put(rate, 'text', '');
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

    /* ---- the prototype's drawing ---- */
    /* figures beside their limits: the step's own first, then trip, alarm, best; one that would touch another is left out. at(v): the place of its line */
    function figures(o, Z, at, a, b, upright, one) {
      var L = [], c = { tl: ['#ffab98', 3], th: ['#ffab98', 3], al: ['#ffdc8c', 2], ah: ['#ffdc8c', 2], nl: ['#b9ecce', 1], nh: ['#b9ecce', 1] }, n = S2 === 'd' ? figN : 0, f = f_(), put1 = []; if (ask) ['lo', 'hi'].forEach(function (k) { if (ask[k] != null) L.push([ask[k], CYAN, 9]); });
      Object.keys(c).forEach(function (k) { if (o[k] != null && Z.some(function (z) { return z.b === o[k]; })) L.push([o[k], c[k][0], c[k][1]]); }); L.sort(function (p, q) { return q[2] - p[2]; });
      if (one != null) { var d = Math.sign(shownRate), lim = L.filter(function (l) { return (l[2] === 2 || l[2] === 3) && at(l[0]) != null; }).sort(function (p, q) { var c = function (l) { return Math.abs(l[0] - one) * (d && (l[0] - one) * d < 0 ? 1e3 : 1); }; return c(p) - c(q); })[0]; L = L.filter(function (l) { return l[2] === 9 || l === lim; });
        if (lim) { var e0 = pool(edges, 0, 'path'), y9 = n1(at(lim[0])); put(e0, 'd', 'M' + S.p + ' ' + y9 + 'H' + n1(W - S.p - 8 - (o.log ? 5 : show(lim[0], f.d).length) * 0.62 * least)); put(e0, 'stroke', lim[2] === 3 ? '#e0644a' : '#d0a238'); put(e0, 'stroke-width', 1.4); put(e0, 'stroke-dasharray', '4 3'); } else trim(edges, 0); }
      L.forEach(function (l) {
        var y = at(l[0]), t = o.log ? amps(Math.pow(10, l[0]), 0) : show(l[0], f.d), w = t.length * least * 0.6; if (y == null || y < a - 0.1 || y > b + 0.1) return; var p = upright ? Math.max(a + w / 2, Math.min(b - w / 2, y)) : Math.max(a + least * 0.4, Math.min(b - least * 0.4, y)), r = upright ? w / 2 + 3 : least * 0.46;
        if (put1.some(function (q) { return Math.abs(q[0] - p) < q[1] + r - (upright ? 0 : 0); })) return; put1.push([p, r]); var e = pool(figs, n++, 'text'); put(e, 'text', t); put(e, 'fill', l[1]); put(e, 'font-size', least.toFixed(2)); put(e, 'font-weight', l[2] === 9 ? 700 : 500);
        put(e, 'x', n1(upright ? p : W - S.p - 5)); put(e, 'text-anchor', upright ? 'middle' : 'end'); put(e, 'y', n1(upright ? H - 5 : p + least * 0.36)); if (!upright) { put(e, 'stroke', '#081018'); put(e, 'stroke-width', 3); put(e, 'stroke-opacity', 0.8); put(e, 'paint-order', 'stroke'); }
      });
      /* a trip (or, without one, an alarm) out of the picture: its figure with an arrow, where nothing else stands */
      if (!upright && one == null) [[o.th != null ? o.th : o.ah, '▲', a, 1, o.th != null], [o.tl != null ? o.tl : o.al, '▼', b, -1, o.tl != null]].forEach(function (q) {
        if (q[0] == null || !q[4] && held && RANK[held.c] > 1 || (q[3] > 0 ? q[0] <= view.hi : q[0] >= view.lo)) return; var p = q[2] + q[3] * least * 0.6; if (put1.some(function (w) { return Math.abs(w[0] - p) < w[1] + least * 0.46; })) return; var e = pool(figs, n++, 'text');
        put(e, 'text', q[1] + (o.log ? amps(Math.pow(10, q[0]), 0) : show(q[0], f.d))); put(e, 'fill', q[4] ? '#ffab98' : '#ffdc8c'); put(e, 'font-size', least.toFixed(2)); put(e, 'font-weight', 500); put(e, 'x', n1(W - S.p - 5)); put(e, 'text-anchor', 'end'); put(e, 'y', n1(p + least * 0.36)); put(e, 'stroke', '#081018'); put(e, 'stroke-width', 3); put(e, 'stroke-opacity', 0.8); put(e, 'paint-order', 'stroke');
      }); trim(figs, n);
    }
    /* places from P to R for the zones: in proportion, but none under its least length; on1: the place of a value, exact at every limit */
    function spread(o, Z, P, R) {
      var V = Z.map(function (z) { return { z: z, a: Math.max(o.lo, z.a), b: Math.min(o.hi, z.b) }; }).filter(function (q) { return q.b > q.a; }), min = mu * 1.25, free = V.slice(), full = R - P, k, go = true, at = P;
      while (go) { go = false; k = full / free.reduce(function (q, e) { return q + e.b - e.a; }, 0); free = free.filter(function (e) { if ((e.b - e.a) * k < min) { e.w = min; full -= min; go = true; return false; } return true; }); }
      free.forEach(function (e) { e.w = (e.b - e.a) * k; }); V.forEach(function (e) { e.x = at; at += e.w; }); return V;
    }
    function on1(V, o) { return function (v) { v = Math.max(o.lo, Math.min(o.hi, v)); var e = V.filter(function (q) { return v <= q.b; })[0] || V[V.length - 1]; return e.x + (v - e.a) / (e.b - e.a) * e.w; }; }
    /* d: WHAT STANDS AT 12 O'CLOCK: the normal value, so that six pointers straight up mean all is well (NUREG-0700 Rev. 2, 1.2.11-2: a round meter that is only checked has its normal position at 12 or 9 o'clock).
     * The middle of best: the program of temperature and level, 2235 psi. Reactor power has no normal value of its own, it follows the load: full power stands at the top, and a tick shows the load. Subcooling has no
     * upper side: best begins at the top, so up or to the right is well. A startup scale and a plant without a best range on both sides have no top */
    function topOf(o) { return o.log ? null : id === 'imrzl4b7g9m' ? Math.min(100, o.nh) : id === 'ims2immxl2s' ? o.nl : o.nl != null && o.nh != null ? (o.nl + o.nh) / 2 : null; }
    function halves(o, Z, len) {
      var c = topOf(o); if (c == null || c <= o.lo || c >= o.hi) return null; var side = function (lo, hi, P, R) { return spread({ lo: lo, hi: hi }, Z, P, R); }; return side(o.lo, c, 0, len / 2).concat(side(c, o.hi, len / 2, len));
    }
    /* c: the round gauge. 220 degrees; the feet carry the two trips, or the alarms where there is no trip */
    function round(o, Z, x) {
      var D = S2 === 'd', cx = W / 2, sm = S.flat || 0, cy = D ? 88 + sm : 77, r0 = D ? 57 : 46, A = (D ? 140 : 220) * Math.PI / 180, a0 = (Math.PI + A) / 2, len = r0 * A, V = D && halves(o, Z, len) || spread(o, Z, 0, len), own = function (j) { return V[j] && V[j + 1] && V[j].z === V[j + 1].z; }, xs = on1(V, o), n = 0, i = 0, pt = function (s, r) { var g = a0 - s / r0; return n1(cx + r * Math.cos(g)) + ' ' + n1(cy - r * Math.sin(g)); }, arc = function (a, b, r) { return 'M' + pt(a, r) + 'A' + r + ' ' + r + ' 0 ' + (b - a > r0 * Math.PI ? 1 : 0) + ' 1 ' + pt(b, r); };
      V.forEach(function (e, j) { var q = pool(bar, n++, 'path'); put(q, 'd', arc(e.x + (j && !own(j - 1) ? 0.6 : 0), e.x + e.w - (j < V.length - 1 ? own(j) ? -0.3 : 0.6 : 0), r0)); put(q, 'fill', 'none'); put(q, 'stroke-width', 12); put(q, 'stroke', x == null ? '#263644' : BAR[e.z.c]); put(q, 'data-zone', e.z.c); put(q, 'data-len', n1(e.w)); }); trim(bar, n);
      if (ask) { var a = ask.lo == null ? 0 : xs(ask.lo), b = ask.hi == null ? len : xs(ask.hi), g = pool(goal, i++, 'path'); put(g, 'd', 'M' + pt(a, r0 - 7) + 'L' + pt(a, r0 + 7.8) + arc(a, b, r0 + 7.8).replace('M', 'L') + 'L' + pt(b, r0 - 7)); put(g, 'stroke-width', 2.4); } if (D && id === 'imrzl4b7g9m' && x != null && !o.log && load > 1) { var g2 = pool(goal, i++, 'path'), sl = xs(load); put(g2, 'd', 'M' + pt(sl, r0 - 6) + 'L' + pt(sl, r0 + 6)); put(g2, 'stroke-width', 2.2); put(g2, 'stroke', '#dfe7ec'); }
      goalN = i; if (!D) trim(goal, i); svg.insertBefore(goal, mark);
      if (x == null) put(mark, 'd', ''); else { var s = xs(x), t = a0 - s / r0, dx = Math.sin(t) * 5, dy = Math.cos(t) * 5, q0 = [cx + (r0 - 9) * Math.cos(t), cy - (r0 - 9) * Math.sin(t)]; put(mark, 'd', 'M' + pt(s, r0 + 4) + 'L' + n1(q0[0] + dx) + ' ' + n1(q0[1] + dy) + 'L' + n1(q0[0] - dx) + ' ' + n1(q0[1] - dy) + 'z'); put(mark, 'data-out', x < o.lo ? -1 : x > o.hi ? 1 : 0); }
      /* the figures: number and unit in the middle, the trips at the feet, the arrow between them */
      var f = f_(), wd = num.textContent.length; put(num, 'x', n1(cx)); put(num, 'text-anchor', 'middle'); put(num, 'y', D ? 69 + sm : cy + 4); put(num, 'font-size', wd > 6 ? 17 : wd > 5 ? 20 : 26); put(unit, 'x', n1(cx)); put(unit, 'text-anchor', 'middle'); put(unit, 'y', D ? sm ? 92 : 82 : cy + 18);
      if (!D) { put(rate, 'y', H - 5); put(word, 'y', H - 5); } put(tag, 'transform', 'translate(' + n1(W - S.p - 10) + ' ' + (sm ? 26 : 22) + ') scale(' + (least / 12).toFixed(2) + ')'); put(tagText, 'font-size', 12);
      n = 0; [[o.tl != null ? o.tl : o.al, 0, o.tl != null], [o.th != null ? o.th : o.ah, len, o.th != null]].forEach(function (q) { if (q[0] == null) return; var e = pool(figs, n++, 'text'), z = q[1] ? 1 : -1; put(e, 'text', o.log ? amps(Math.pow(10, q[0]), 0) : show(q[0], f.d)); put(e, 'fill', q[2] ? '#ffab98' : '#ffdc8c'); put(e, 'font-size', least.toFixed(2)); put(e, 'font-weight', 500); put(e, 'text-anchor', 'middle'); put(e, 'x', n1(cx + z * (D ? sm ? Math.min(88, W / 2 - 4 - e.textContent.length * least * 0.31) : 51 : r0 - 1))); put(e, 'y', D ? sm ? 84 : 85 : cy + 32); }); figN = n; if (!D) trim(figs, n); if (D) return;
      var tilt = x == null ? null : [0, 32, 66][Math.abs(pace)] * (pace < 0 ? 1 : -1); put(arrow, 'd', tilt == null ? '' : pace === 0 ? 'M-9 0H8M3 -5L8.5 0L3 5' : 'M-10 0H9M2.5 -6.5L9.5 0L2.5 6.5'); put(arrow, 'transform', 'translate(' + n1(cx) + ' ' + (cy + 26.5) + ') scale(0.72) rotate(' + (tilt || 0) + ')'); put(arrow, 'stroke', pace === 0 ? '#8499a9' : '#fff'); put(arrow, 'stroke-width', Math.abs(pace) === 2 ? 5 : 3.4);
    }
    /* TIME TO THE NEXT LIMIT ON THE PRESENT COURSE, a and c: the distance over the smoothed rate. It comes under 30 minutes and goes over 40; the figure changes at most every 3 s, and not for one minute up or down
     * unless it is short. A forecast stands 2.5 s before it is shown (a trip 1 s): a reading that wavers about a limit does not blink it. pace: the arrow, 0 steady, 1 slow, 2 a limit within 10 minutes (until it is over 14) */
    var pace = 0, soft = 0, softAt = null, eta = null, etaAt = -9, since = 0, etaK = '', arrow = S2 === 'c' ? sv('path', { 'class': 'bg-arrow', fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, svg) : null;
    function course(o, z, x, f, wall) {
      if (rateAt !== softAt) { softAt = rateAt; soft = !shownRate ? 0 : soft * shownRate > 0 ? soft + 0.3 * (shownRate - soft) : shownRate; }
      var v = soft * (f.f(1) - f.f(0)), d = Math.sign(v), lim = null, w = ''; if (!z || o.log || !d) { pace = 0; eta = null; etaK = ''; return ''; }
      var E = d < 0 ? [[o.al, 'low'], [o.tl, o.loTrip ? 'trip' : G[id].to ? 'boiling' : 'too low']] : [[o.ah, 'high'], [o.th, 'trip']]; E.forEach(function (q) { if (lim == null && q[0] != null && (q[0] - x) * d > 0 && !(q[1] === 'trip' && o.off)) { lim = q[0]; w = q[1]; } });
      var min = lim == null ? null : (lim - x) / v, fast = min != null ? min <= (Math.abs(pace) === 2 ? 14 : 10) : Math.abs(v) * 10 >= (Math.abs(pace) === 2 ? 0.25 : 0.35) * (o.hi - o.lo); pace = d * (fast ? 2 : 1);
      if (min == null || min > (eta != null && etaK === w ? 40 : 30)) { eta = null; etaK = ''; return ''; }
      var n = Math.max(1, Math.round(min)); if (etaK !== w) { since = wall; eta = n; etaK = w; etaAt = wall; } else if (wall - etaAt >= 3 && (Math.abs(n - eta) > 1 || n < 10 && n !== eta && Math.abs(min - eta) > 0.7 || Math.abs(min - eta) > 1.2)) { eta = n; etaAt = wall; }
      return wall - since >= (w === 'low' || w === 'high' ? 2.5 : 1) ? w + ' in ' + eta + ' min' : '';
    }
    /* b: the bar over the whole width, each zone at least ZMIN px wide: stretched, but exact at every limit. No time is drawn on it */
    function thickBar(o, Z, x) {
      var P = S.p, R = W - P, h = 14, y0 = H - 19 - h, V = spread(o, Z, P, R), n = 0;
      V.forEach(function (e, i) { var r = pool(bar, n++, 'rect'); put(r, 'x', n1(e.x)); put(r, 'width', n1(e.w - (i < V.length - 1 ? 1 : 0))); put(r, 'y', y0); put(r, 'height', h); put(r, 'fill', x == null ? '#263644' : BAR[e.z.c]); put(r, 'data-zone', e.z.c); }); trim(bar, n);
      var xs = on1(V, o); put(limLo, 'text', ''); put(limHi, 'text', ''); figures(o, Z, xs, P, R, true);
      var i = 0; if (ask) { var a = ask.lo == null ? P : xs(ask.lo), b = ask.hi == null ? R : xs(ask.hi), e = pool(goal, i++, 'path'); put(e, 'd', 'M' + n1(a) + ' ' + (y0 + h + 1.5) + 'V' + (y0 - 2.5) + 'H' + n1(b) + 'V' + (y0 + h + 1.5)); put(e, 'stroke-width', 2.2); } goalN = i; svg.insertBefore(goal, mark);
      if (x == null) put(mark, 'd', ''); else { var px = Math.max(P + 3, Math.min(R - 3, xs(x))); put(mark, 'd', 'M' + n1(px) + ' ' + (y0 + 4) + 'l-6.5 -11h13z'); put(mark, 'data-out', x < o.lo ? -1 : x > o.hi ? 1 : 0); }
    }
    var goalN = 0, figN = 0, load = 0, figAt = -9, figWas = '', figZone = '', keyT = '';
    function draw2(o, Z, z, x, t, parts, F, log, past, c, wall, I) {
      var a = S.top, b = H - S.low, P = S.p, R = W - P, AD = S2 !== 'b', x0 = P, x1 = R - (S2 === 'd' ? 6 + (id === 'ims2immsvn6' ? 4 : 3) * 0.62 * least : AD ? 12 + 5.2 * 0.6 * least : 4), m = mu / (b - a); goalN = 0;
      if (S2 === 'd') round(o, Z, x); else if (S2 === 'b') thickBar(o, Z, x); else { trim(bar, 0); put(limLo, 'text', ''); put(limHi, 'text', ''); }
      if (x == null || !parts.length) { [line, cast].forEach(function (e) { put(e, 'points', ''); }); trim(back, 0); trim(edges, 0); if (S2 === 'a') { trim(figs, 0); put(mark, 'd', ''); } if (S2 === 'd') trim(figs, figN); put(dot, 'r', 0); trim(goal, goalN); keyT = ''; return; }
      var mn = x, mx = x; parts.forEach(function (q) { var g = F(q.v / q.n); mn = Math.min(mn, g); mx = Math.max(mx, g); }); var n0 = win && win.count; win = fitted(win, Z, z, mn, mx, x, Math.sign(log ? (I.startup_rate || 0) : shownRate), o.hi - o.lo, m, log, ask, !log && f_() === FAM.pct, wall);
      if (win.count !== n0) { ease = view && !calm && !opt.still ? { from: view, at: wall } : null; if (!ease) view = win.n; }
      if (ease) { var e = Math.min(1, (wall - ease.at) / 0.5), k = e * e * (3 - 2 * e); view = { lo: ease.from.lo + (win.n.lo - ease.from.lo) * k, hi: ease.from.hi + (win.n.hi - ease.from.hi) * k }; if (e >= 1) { ease = null; view = win.n; } }
      var Y = function (q) { return Math.max(a, Math.min(b, b - (q - view.lo) / (view.hi - view.lo) * (b - a))); }, hide = function (Zs) { return Zs.filter(function (q) { return Y(q.a) - Y(q.b) >= mu * 0.92; }).map(function (q, i, L) { return { a: i ? L[i - 1].b : -Infinity, b: i < L.length - 1 ? q.b : Infinity, c: q.c, q: q.q }; }); };
      var key = [view.lo, view.hi, past.length, Math.round(past[past.length - 1].from * 200), JSON.stringify(ask), W, H].join('|'), y = Y(x);
      if (S2 === 'd') { if (key !== keyT) { trim(back, 0); trim(edges, 0); } figures(o, Z, function (v) { return v < view.lo || v > view.hi ? null : Y(v); }, a, b, false, x); } else if (key !== keyT) { bands(back, edges, past.map(function (q, i) { return i < past.length - 1 ? { from: q.from, Z: hide(q.Z) } : q; }), P, x1, a, b, Y, R, LIT); if (S2 === 'a') figures(o, Z, function (v) { return v < view.lo || v > view.hi ? null : Y(v); }, a, b, false); }
      if (S2 === 'd' || key !== keyT || lineT == null || t < lineT || t - lineT >= 0.7 || Math.abs(y - keys.y) > 0.4) {
        lineT = t; keys.y = y; var pts = path(parts, t, WIN, F, x0, x1, Y, x, view); put(line, 'points', pts); put(cast, 'points', pts); put(line, 'stroke-width', AD ? 2.1 : 1.8); put(cast, 'stroke-width', AD ? 4.4 : 3.4);
        /* the range to keep: where its two edges stood while the step ran, and a bracket at the reading's side */
        if (ask) [['lo', askLo, 1], ['hi', askHi, -1]].forEach(function (q) {
          if (ask[q[0]] == null) return; var L = q[1].last(t, WIN), lim = function (v) { return v > view.lo - 1e-9 && v < view.hi + 1e-9; }, d = '', on = false; L.forEach(function (w) { var v = F(w.v / w.n), xx = Math.max(x0, x1 + ((w.k + 0.5) * STEP - t) / WIN * (x1 - x0)); if (!lim(v)) { on = false; return; } d += (on ? 'L' : 'M') + n1(Math.min(x1, xx)) + ' ' + n1(Y(v)); on = true; });
          if (lim(ask[q[0]])) d += (on ? 'L' : 'M' + n1(x1 - 8) + ' ' + n1(Y(ask[q[0]])) + 'L') + n1(R - 8 - show(ask[q[0]], f_().d).length * 0.62 * least) + ' ' + n1(Y(ask[q[0]])); if (!d) return; var p = pool(goal, goalN++, 'path'); put(p, 'd', d); put(p, 'stroke-width', 1.8); });
        if (ask && AD) { var ya = ask.hi == null ? a : Y(ask.hi), yb = ask.lo == null ? b : Y(ask.lo); if (yb - ya > 0.5) { var p2 = pool(goal, goalN++, 'path'); put(p2, 'd', 'M' + n1(R - 3) + ' ' + n1(ya) + 'H' + n1(R) + 'V' + n1(yb) + 'H' + n1(R - 3)); put(p2, 'stroke-width', 2.4); } }
        trim(goal, goalN);
      }
      keyT = key;
      if (S2 === 'a') { put(dot, 'r', 0); put(mark, 'd', 'M' + n1(x1 - 1) + ' ' + n1(y) + 'l11 -6.5v13z'); put(mark, 'data-out', 0); } else { put(dot, 'r', 2.6); put(dot, 'cx', n1(x1)); put(dot, 'cy', n1(y)); put(dot, 'fill', NUM[z.c]); }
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
      if (S2) { var was0 = ask && ask.id; ask = log ? null : asked(id, s, f); if ((ask && ask.id) !== was0) { askLo = new Memory(); askHi = new Memory(); } if (ask && t != null) { if (ask.lo != null) askLo.add(t, inv0(ask.lo)); if (ask.hi != null) askHi.add(t, inv0(ask.hi)); } }
      st = { v: x, si: si, o: o, Z: Z, log: log, f: f, past: past, lim: Lm };
      var z = held = x == null ? null : zoneAt(Z, x, held, 0.01 * (o.hi - o.lo)), c = z ? NUM[z.c] : '#8499a9';

      /* the figure and its unit: the unit gives way at once and comes back after ten seconds, so a digit that comes and goes does not throw it about */
if (num.style.color !== c && keys.c !== c) { keys.c = c; num.style.color = c; num.setAttribute('fill', c); }
      var fig = x == null ? '—' : log ? amps(I.intermediate_range) : show(x, ph && f.d ? 1 : d);

      /* rate: at most every 2 s of plant time and once a second for the eye; comes at its threshold, goes at half of it */
      if (t != null && (rateAt == null || t - rateAt >= 2 && wall - rateWall >= 1 || t < rateAt)) { rateAt = t; rateWall = wall; var r = log ? 0 : slope(Mm.last(t, 60).map(function (q) { return { t: q.t / q.n, v: q.v / q.n }; }), t), D = g.dead / (g.fam ? FAM[g.fam].US.f(1) - FAM[g.fam].US.f(0) : 1); shownRate = Math.abs(r) >= D || shownRate && r * shownRate > 0 && Math.abs(r) >= D / 2 ? r : 0; }
      if (z && z.c === 'ok' && !log) { var a1 = aimOf(o, x, Math.sign(shownRate), aim); if (a1 !== aim && (!aim || o.al == null || o.ah == null || wall - aimAt >= AIM)) { aim = a1; aimAt = wall; } } else aim = 0;
      var stands = alarms(s, z), say = z && !(z.c === 'ok' && stands[(aim || z.q) < 0 ? 'low' : 'high']) ? wordOf(id, o, z, x, f.d && S !== SIZE.tall ? { d: 1 } : f, ph, S === SIZE.wide, aim) : '', rt = x == null ? '' : log ? (fin(I.startup_rate) ? (I.startup_rate < -0.05 ? '−' : '+') + Math.abs(I.startup_rate).toFixed(1) + ' DPM' : '') : shownRate ? rateText(shownRate * (f.f(1) - f.f(0)), f) : '';
      if (ph && say) rt = ''; if (log && !say && !ph) say = v.toFixed(1) + (S === SIZE.wide ? ' %' : ' % power');   // the steps of a startup name this figure
      var hot = !!z && (z.c === 'alarm' || z.c === 'trip'); var way = ''; if (S2) { if (figWas && figZone === (z && z.c) + f.u && wall - figAt < 1 && wall >= figAt && x != null) fig = figWas; else { figWas = fig; figZone = (z && z.c) + f.u; figAt = wall; } }   /* a figure to be read changes at most once a second (NUREG-0700 Rev. 2, 1.4-3) */
      if (S2 && S2 !== 'b') { load = fin(I.mwe_output) ? I.mwe_output : 0; way = course(o, z, x, f, wall); if (/ to /.test(say) || say === 'LOW' || say === 'HIGH') say = ''; if (way && z.c !== 'trip') say = way; }
      if (ask && !hot && say.indexOf('BLOCKED') < 0 && !(way && (S2 !== 'c' || !/^(low|high)/.test(way)))) say = ask.word; texts(fig, log ? 'A' : f.u, rt, say, hot ? c : ask && say === ask.word ? CYAN : say === 'TRIP BLOCKED' || say === 'BLOCKED' || log ? '#8499a9' : '#dfe7ec', hot);
      put(box, 'stroke', hot ? c : '#22323e'); var bw = hot ? 1.5 : 1; put(box, 'stroke-width', bw); put(box, 'x', bw / 2); put(box, 'y', bw / 2); put(box, 'width', (W - bw).toFixed(2)); put(box, 'height', (H - bw).toFixed(2)); if (root.classList.contains('bd-alarm-hue') !== hot) root.classList.toggle('bd-alarm-hue', hot);

      if (S2 === 'c') { round(o, Z, x); if (big) big.draw(st, Mm, t, F, z, say || rt, num.textContent, unit.textContent); return; }
      if (S2) { draw2(o, Z, z, x, t, t == null ? [] : Mm.last(t, WIN), F, log, past, c, wall, I); if (big) big.draw(st, Mm, t, F, z, say || rt, num.textContent, unit.textContent); return; }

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
        var strip = 0.1 * (view.hi - view.lo); if (z.b < view.lo + strip) view = { lo: z.b - strip, hi: view.hi }; else if (z.a > view.hi - strip) view = { lo: view.lo, hi: z.a + strip };   // and the zone it is in is always seen
        var a = S.top, b = H - S.low, x0 = S.p, x1 = W - S.p, Y = function (q) { return Math.max(a, Math.min(b, b - (q - view.lo) / (view.hi - view.lo) * (b - a))); }, wk = view.lo + '|' + view.hi, moved = wk !== keys.win;
        
        var turn = keys.past !== past.length || past.length > 1 && Math.abs(past[past.length - 1].from - keys.from) > 0.004; if (moved || turn) { keys.win = wk; keys.past = past.length; keys.from = past[past.length - 1].from; bands(back, edges, past, x0, x1 - 4, a, b, Y, x1); }
        if (moved || turn || lineT == null || t < lineT || t - lineT >= 0.7 || Math.abs(Y(x) - keys.y) > 0.4) { lineT = t; keys.y = Y(x); put(line, 'points', path(parts, t, WIN, F, x0, x1 - 4, Y, x)); put(dot, 'cx', n1(x1 - 4)); put(dot, 'cy', n1(Y(x))); }
        put(dot, 'r', 2.4); put(dot, 'fill', c);
      }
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
      memory: function () { return { askLo: askLo, askHi: askHi, ask: ask, mem: mem, memLog: memLog, lim: lim, limLog: limLog, lastT: lastT, epoch: epoch }; },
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
  RD.BoardGauges = { G: G, taller: TALLER, strip: STRIP, clear: clear, fit: fit, asked: asked, RED: RED, K_IR: K_IR, limits: limits, frame: frame, zones: zonesOf, zoneAt: zoneAt, aim: aimOf, word: wordOf, slope: slope, rate: rateText, window: windowOf, build: build, made: made, tune: function (q) { if (q.now) now = q.now; if (q.still != null) calm = q.still; }, fam: famOf, colors: { bar: BAR, num: NUM, back: BACK, edge: EDGE } };
})();
