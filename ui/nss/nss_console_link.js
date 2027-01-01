/* nss_console_link.js: the two ways in and out of the board. No page, no drawing and no plant in here. The contract is in COMPONENTS.md.
 * OUT: NSS.link.orders() turns what the player did into calls of plant.send(id, command, detail).
 * IN:  NSS.link.pull() asks plant.read(id) for every reading, lamp and order the board shows, and is the only place that asks. */
(function (root) {
  'use strict';
  var NSS = root.RD.nss, L = NSS.link = {}, SLIDE = { station: 1, loader: 1, lever: 1 };

  /* did: { j: position or button, demand: 0 to 100, down: true, up: true, out: a group is cut out }. Gives a list of [id, command, detail]. */
  L.orders = function (it, did, S) {
    if (!it.cmd || it.cover) return [];
    var cmd = it.cmd.split(' ')[0], to = it.to, d = {}, one = did.j != null ? did.j : 0, W = it.pos || (it.parts || []).map(function (p) { return p.l; });
    if (it.id === 'rod-ctl-1') to = S.sw['rod-sel'] > 0 ? S.rods[S.sw['rod-sel']] : 'OFF'; if (it.id === 'rod-ctl-2') to = S.groups[S.sw['grp-sel']];
    if (did.demand != null) d.demand = did.demand;
    else if (it.act === 'tog') { to = to[one]; d.position = did.out ? 'OUT' : 'IN'; }
    else if (it.word) { if (Array.isArray(to)) to = to[one]; d.position = it.word; }
    else if (did.j === -1) d.position = 'HIGHER';
    else if (W[one]) d.position = W[one];
    if (did.down) d.down = true; if (did.up) d.up = true;
    return [].concat(to).map(function (t) { var q = { target: t }; Object.keys(d).forEach(function (k) { q[k] = d[k]; }); return [it.id, cmd, q]; }); };

  /* the chart paper: what each recorder's pens read, against the ship's time. A new point every 5 s, or after 1 s when a pen has moved 1 % of its scale.
   * S.paper = { t: seconds since the watch took over, rows: { recorder: [[t, pen 1, pen 2], ...] }, n: another number when anything was written }, oldest first, PAPER_S long */
  var PAPER_S = L.PAPER_S = 2700, sheets = 0;
  L.paper = function (plant, S) {
    var p = S.paper, d = S.clock - p.clock; if (p.clock == null) d = 0; else if (d < -43200) d += 86400; p.clock = S.clock; if (d < 0) { p.rows = {}; p.n = ++sheets; d = 0; } p.t += d;
    NSS.console.ITEMS.forEach(function (it) { if (it.kind !== 'recorder') return; var R = p.rows[it.id] || (p.rows[it.id] = []), z = R[R.length - 1], v, far; if (z && p.t - z[0] < 1) return;
      v = it.g.map(function (g) { return num(plant.read(g.id)); }); far = z && v.some(function (x, i) { return (x == null) !== (z[i + 1] == null) || Math.abs(x - z[i + 1]) > 0.01 * (it.g[i].sc.max - it.g[i].sc.min); });
      if (z && !far && p.t - z[0] < 5) return; R.push([p.t].concat(v)); p.n = ++sheets; while (R.length > 2 && R[1][0] < p.t - PAPER_S) R.shift(); }); };

  function num(v) { return typeof v === 'number' && isFinite(v) ? v : null; }
  L.pull = function (plant, S) {
    var C = NSS.console, sec;
    C.ITEMS.forEach(function (it) {
      (it.g || []).forEach(function (g) { if (g.sc) S.g[g.id] = num(plant.read(g.pick ? g.pick[1][S.sw[g.pick[0]] || 0] : g.id)); });
      if (it.cover) return;
      if (it.kind === 'set' || it.kind === 'heaters' || it.limit) { var l = plant.read(it.id); if (Array.isArray(l)) S.lit[it.id] = l; else delete S.lit[it.id]; }
      /* a lever or a knob that the plant moves by itself: a throttle after a scram, a station on AUTO */
      if (SLIDE[it.kind]) { var v = num(plant.read(it.id)); if (v != null) S.dem[it.id] = Math.max(0, Math.min(100, v)); }
      if (it.lockAll) { var p = it.pos.indexOf(plant.read(it.id)); if (p >= 0) S.sw[it.id] = p; }
      if (it.kind === 'telegraph') { var o = it.pos.indexOf(plant.read('bridge_order')); if (o >= 0) S.order = o; }
    });
    if ((sec = num(plant.read('shaft_revs'))) != null) S.revs = sec; if ((sec = num(plant.read('ship_clock'))) != null) S.clock = sec; L.paper(plant, S);
    S.power = plant.read('display_power') ? 1 : 0;
    /* gauges to look at: those behind an alarm that stands now. A plant that cannot say has none */
    S.care = {}; if (plant.explain) (plant.alarms() || []).forEach(function (n) { plant.explain(n).forEach(function (g) { (S.care[g] = S.care[g] || []).push(+n); }); });
    /* the data display takes a new figure once a second, so that it can be read */
    var k = [Math.floor(S.clock), S.disp.i, S.disp.held.join(), S.power].join('|'); if (S.xk !== k) { S.xk = k; S.x = {}; [S.disp.i].concat(S.disp.held).forEach(function (i) { if (i != null) S.x[C.DATA[i].id] = num(plant.read(C.DATA[i].id)); }); } };

  /* the board as it stands when the watch takes over. hand: plant.handles(), the engraved word or 0 to 100 for each; without it, the places in the data */
  L.start = function (S, hand) { var C = NSS.console; S.sw = {}; S.dem = {}; S.g = {}; S.lit = {}; S.down = {}; S.win = {}; S.test = {}; S.tog = {}; S.x = {}; S.xk = ''; S.disp = { i: 0, held: [null, null] }; S.power = 0; S.paper = { t: 0, clock: null, rows: {}, n: ++sheets }; S.order = 8; S.revs = 0; S.clock = 0;
    C.ITEMS.forEach(function (i) { if (i.init >= 0) S.sw[i.id] = i.init; if (i.act === 'tog') { S.sw[i.id] = 0; S.tog[i.id] = {}; } if (i.dem != null) S.dem[i.id] = i.dem; if (i.id === 'rod-sel') S.rods = i.pos; if (i.id === 'grp-sel') S.groups = i.pos; });
    if (hand) C.ITEMS.forEach(function (i) { var h = hand[i.id], k; if (h == null) return; if (typeof h === 'number') { S.dem[i.id] = h; if (i.kind === 'station') S.sw[i.id] = 0; return; } k = (i.pos || (i.parts || []).map(function (p) { return p.l; })).indexOf(h); if (i.kind === 'station') S.sw[i.id] = h === 'AUTO' ? 1 : 0; else if (k >= 0) S.sw[i.id] = k; }); return S; };
})(typeof globalThis !== 'undefined' ? globalThis : this);
