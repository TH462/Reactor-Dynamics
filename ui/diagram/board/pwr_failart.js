/* pwr_failart.js — RD.FailArt: a hole in the plant, drawn where the plant has it (on the new board only, 1.13; the board 1.12 ships has none).
 *
 * Owner, 2026-12-25: "Can we add animations for failures. Eg, leaking primary loop, leaking u tube, etc?  They should be in
 * their proper location and scale with severity."
 *
 * ONE RULE: what is drawn is a function of the snapshot and of nothing else, so a rewind, a load, a clear and any time warp
 * show the right state at the next paint. The size follows the flow through the hole NOW (true_state), never the severity
 * chosen: length = L x (floor + (1 - floor) x sqrt(flow / ref)). ref is the flow at the start of the full-size failure from full
 * power, MEASURED 2026-12-25 on the full stack; floor keeps the smallest leak visible, and every larger one is longer than it.
 * No flow, no drawing: a shut steam line valve, equal pressures or a clear all end it.
 * (The plant passes no less than 0.15 kg/s through a seal leak, so 1 % and 5 % are one flow there, and one size.)
 *
 * PLACE is an item id or a pipe id plus the art's own units, never a page position, so any arrangement of the board works. A list
 * is tried in order and the first pipe the arrangement has is used: the upright phone lays fewer pipes than the desktop. The hole
 * is in the pipe's wall and the jet leaves at right angles to the pipe as it runs there; on a level pipe it leans to
 * `angle`, given for one that runs to the right and mirrored on one that runs to the left.
 *   cold leg break      the model's `cold_leg` node, between the coolant pump and the vessel
 *   tube rupture        "at the top of the tube sheet on the outlet (cold leg) side" (Ginna UFSAR §15.6.3, pwr2_shell sgtr):
 *                       out of the outermost tube's cold leg, into the shell side
 *   pump seal           the `rcp` node: at the shaft
 *   steam line breaks   either side of the main steam valve (MSIV)
 *   condenser air leak  the shell's steam space; the air runs IN
 *   cold water          the charging connection on the cold leg; `at` alone says where, so another way in is another `at`
 *   relief tank         whatever the relief valves pass arrives in it; its burst disc vents what arrives
 *
 * THE DRAWING IS A TRUE CUTAWAY (owner, 2026-12-25, Blueprint/RULINGS.md, amending #943): the relief flow drawn is the flow, a
 * healthy open valve's too, and the disc is the disc. The PORV word, every figure and every alarm are indications and may be wrong.
 *
 * SCALES ARE PER EFFECT. A full seal leak passes 1.8 kg/s and a full cold leg break 206 kg/s, so on one scale the seal leak
 * would be under 2 px at the size 5 % of it has. It has its own L instead, about half the break's.
 *
 * MOTION is CSS animation of transform and opacity, driven by the board's one clock (std_pipe tickAnimations): it freezes with
 * the board and is throttled with it on a slow machine. At most five moving elements an effect. Reduced motion keeps the
 * still cloud and the jet. Hook: pwr_board.js render() calls RD.FailArt.render(stage, snapshot).
 *
 * RD.FailArt.hide: false (default, show all) | true (show none) | a list of failure ids to keep off the drawing. The one
 * exception to the cutaway (owner, 2026-12-25): a drill may hide a leak until the player finds it. No scenario sets it. It hides
 * the leak effect only; it never makes a valve or a level drawing false. */
(function () {
  'use strict';
  var RD = window.RD = window.RD || {};
  var ON = !(RD.BoardChoice && RD.BoardChoice.classic);
  var KGS = 60 * 264.172 / 1000 / 450000;   // true_state.leak_flow's unit, per kg/s (pwr2_true_state FRAC_PER_KGS)
  var FLOOR = 0.12, STEP = 0.02;            // spec.floor: more where the art is small or crowded; a change of size under 2 % of full is noise
  var STEAM = '#e8eff3';

  function T(s) { return s.true_state || {}; }
  // the plant by its instruments' names (pwr_board_wiring DR): the drawing's own pressures and temperatures, never a gauge
  function I(s) { var d = RD.PwrBoardDriver; return d && d.drawn ? d.drawn(s) : s.instruments || {}; }
  function leak(s) { return (T(s).leak_flow || 0) / KGS; }
  function steamBreak(s) { return T(s).steam_break_kgs || 0; }
  function relief(s) { return T(s).relief_flow_kgs || 0; }
  function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  // how much of hot water flashes to steam at the hole, as the eye sees it: none below boiling, a full cloud from 160 degC
  function flash(tempC) { return clamp01((tempC - 100) / 60); }
  function always() { return 1; }
  function water() { return (RD.pwr2 && RD.pwr2.water) || RD.water; }
  /* What the relief valves pass is the pressurizer's steam, or its water once it is full: the relief line's own rule, so the tank and
   * its disc agree with the pipe that feeds them. Not the enthalpy passed: at a full pressurizer that swings between water and
   * steam twice a second (MEASURED 2026-12-25: 116 changes in a plant-minute). Either way it is as hot as boiling at that pressure. */
  function reliefWet(s) { var d = RD.PwrBoardDriver; return !!(d && d.pzrSolid && d.pzrSolid(s)); }
  function reliefTemp(s) { var W = water(); return W.T_sat(Math.max(W.LIMITS.P_MIN, I(s).primary_pressure || 0)); }
  function reliefSteam(s) { return reliefWet(s) ? flash(reliefTemp(s)) : 1; }
  function sizeOf(spec, f) { var lo = spec.floor || FLOOR; return Math.min(1.15, lo + (1 - lo) * Math.sqrt(f / spec.ref)); }

  /* ids: the failures it draws (null: `stands` says when). at: one place or a list: { item, x, y } in that art's own
   * viewBox, { pipe, frac } (share of its length) or { pipe, dist } (units from its start). `without`: only where that pipe is
   * absent (the upright phone has no pms3yu50gqp); such a place may have its own angle and L, to keep clear of the readings there.
   * angle: degrees clockwise from right; on a pipe, the side it leaves by. An upright pipe is left at right angles whatever `angle` says; `lean` turns the jet from there. L: length at full flow, in the units of the place.
   * ref: that flow. steam(s): 0 water .. 1 steam. wet(s): there is water in it. */
  var SPECS = [
    { key: 'cold-leg', ids: ['large_loca'], name: 'Coolant leaking from the cold leg into containment', at: [{ pipe: 'pms3yu50gqp', frac: 0.25 }, { pipe: 'pms2kp1148p', frac: 0.4 }, { pipe: 'pms3x37ze9p', frac: 0.5 }], angle: 90, L: 66,
      flow: leak, ref: 206, steam: function (s) { return flash(I(s).tcold); } },
    { key: 'tube', ids: ['sgtr'], name: 'Reactor coolant leaking from a steam generator tube into the shell side', at: { item: 'steamGenerator', x: 274, y: 428 }, angle: -92, L: 150, floor: 0.3, kind: 'tube',
      clip: 'M122,112 A88 71 0 0 1 298,112 L298,316 L288,349 L288,435 L132,435 L132,349 L122,316 Z',
      flow: leak, ref: 51.5, steam: function (s) { var W = water(), p = I(s).steam_pressure; return W && W.T_sat && p > 0.001 ? clamp01((I(s).tcold - W.T_sat(p)) / 15) : 0.5; } },
    { key: 'seal', ids: ['rcp_seal_leak'], name: 'Reactor coolant pump seal leaking into containment', at: { item: 'imrobpq4a70', x: 0, y: 0 }, angle: -52, L: 38, floor: 0.3,
      flow: leak, ref: 1.82, steam: function (s) { return flash(I(s).tcold); } },
    { key: 'steam-in', ids: ['steam_line_break_upstream'], name: 'Steam leaking from the main steam line inside containment, before the steam line valve', at: [{ pipe: 'pmsgu7y5cn4', dist: 38, without: 'pms3yu50gqp', L: 70 }, { pipe: 'pmsgu7y5cn4', dist: 38 }], angle: 58, L: 84,
      flow: steamBreak, ref: 287, steam: always },
    { key: 'steam-out', ids: ['steam_line_break'], name: 'Steam leaking from the main steam line outside containment, after the steam line valve', at: [{ pipe: 'pmsgu7mar1c', frac: 0.5, without: 'pms3yu50gqp', angle: -90, L: 74 }, { pipe: 'pmsgu7mar1c', frac: 0.5 }], angle: 118, L: 96,
      flow: steamBreak, ref: 287, steam: always },
    { key: 'air', ids: ['condenser_air_leak'], name: 'Air leaking into the condenser', at: [{ item: 'condenser', x: 431, y: 190, without: 'pms3yu50gqp' }, { item: 'condenser', x: 352, y: 190 }], angle: -90, L: 80, floor: 0.3, kind: 'air',
      flow: function (s) { return (T(s).condenser_air_leak_frac || 0) * (I(s).condenser_vacuum > 1 ? 1 : 0); }, ref: 1, steam: always },
    { key: 'relief', ids: null, name: 'Pressurizer relief valve discharging into the relief tank', at: { item: 'imrsi2svtgn', x: null, y: 4 }, angle: 90, L: 26, floor: 0.3, kind: 'tank',
      clip: 'M7,4 H43 C47.5,6 47.5,23 43,25 H7 C2.5,23 2.5,6 7,4 Z',
      stands: function (s) { return relief(s) > 0; }, flow: relief, ref: 4.2, steam: reliefSteam, wet: reliefWet, temp: reliefTemp },   // 4.2 kg/s: one valve wide open at 2235 psi (15.41 MPa)
    // the disc is the tank's state, whatever filled the tank
    { key: 'disc', ids: null, name: 'Relief tank disc burst, venting into containment', at: { item: 'imrsi2svtgn', x: 36, y: 1 }, angle: -76, L: 38, kind: 'disc',
      stands: function (s) { return T(s).prt_disc_ruptured === true; }, flow: relief, ref: 4.2, steam: reliefSteam, wet: reliefWet, temp: reliefTemp }
  ];

  /* COLD WATER INJECTION (owner, 2026-12-25: "We could show it in the diagram as colder colored water mixing into the primary
   * loop."). Not a hole: a stream coming IN, in the colour of ITS OWN temperature on the board's scale, gone into the loop's water
   * a short way on. The pipe keeps its own colour: MEASURED, 26.3 gpm cools the cold leg a few degF. The stream is the length of
   * the failure's own flow against the loop's: short with the coolant pump on, a long tongue with it off.
   * at.branch: the pipe it comes in by. at.loop: the pipes it runs on into, nearest first. THE ENTRY POINT IS `at` AND NOTHING ELSE.
   * A list is tried in order. The upright phone draws the charging connection as a line, not a pipe, so there it is at.dist: units
   * along the first loop pipe from the pump, coming in from below.
   * THE FLOW: the setting, while the charging line can carry it. The plant publishes no flow for this stream; seal injection rides
   * the same pump behind the same three stops (pump off, charging isolated, no AC power: pwr2_engine), so its flow is the gate. */
  var STREAM = { key: 'cold-water', ids: ['cold_water_injection'], name: 'Water injected into the cold leg, mixing into the coolant', kind: 'stream',
    at: [{ branch: 'pms3l178g39', loop: ['pms3yu50gqp', 'pmColdSpray', 'pms3yu3x86i', 'pms3x37ze9p'] }, { dist: 18, loop: ['pms2kp1148p', 'pms3x37ze9p'] }], ref: 26.3,
    set: function (s) { var f = (s.active_failures || []).filter(function (a) { return a && a.id === 'cold_water_injection'; })[0]; return (f && f.params) || {}; },
    flow: function (s) { return T(s).seal_injection_flow_actual > 0 ? +STREAM.set(s).flow_gpm || 0 : 0; } };

  function ends(el) { var n = el.getTotalLength(); return [el.getPointAtLength(0), el.getPointAtLength(n)]; }
  function placeStream(at, stage) { var o = null; [].concat(at).some(function (a) { o = streamAt(a, stage); return !!o; }); return o; }
  function streamAt(at, stage) {
    function bore(id) { var g = stage.querySelector('[data-pipe="' + id + '"]'); return g && g.childNodes[1]; }
    var br = at.branch ? bore(at.branch) : bore(at.loop[0]), loop = at.loop.map(bore).filter(Boolean);
    if (!br || !loop.length) return null;
    function far(p, q) { return Math.hypot(p.x - q.x, p.y - q.y); }
    var L0 = ends(loop[0]), be = ends(br), e0 = at.branch ? null : br.getPointAtLength(at.dist), in0 = e0 ? { x: e0.x, y: e0.y + 11 } : Math.min(far(be[0], L0[0]), far(be[0], L0[1])) < Math.min(far(be[1], L0[0]), far(be[1], L0[1])) ? be[0] : be[1];
    if (far(L0[0], in0) > far(L0[1], in0)) L0.reverse();
    var flat = Math.abs(L0[1].x - L0[0].x) >= Math.abs(L0[1].y - L0[0].y), c = flat ? { x: in0.x, y: L0[0].y } : { x: L0[0].x, y: in0.y };
    var ux = flat ? (L0[1].x < c.x ? -1 : 1) : 0, uy = flat ? 0 : (L0[1].y < c.y ? -1 : 1), room = 0;
    loop.forEach(function (b) { ends(b).forEach(function (p) { if (Math.abs(flat ? p.y - c.y : p.x - c.x) < 1) room = Math.max(room, (p.x - c.x) * ux + (p.y - c.y) * uy); }); });
    // side: which wall of the loop the branch comes through, seen looking downstream
    var side = (in0.x - c.x) * -uy + (in0.y - c.y) * ux > 0 ? 1 : -1;
    var host = stage.querySelector('svg[data-failart-top]');
    if (!host) {   // over the tees, which are drawn over the pipes; it never leaves the bore
      host = br.ownerSVGElement.cloneNode(false); host.setAttribute('data-failart-top', '1'); stage.appendChild(host);
    }
    return { host: host, ref: br, x: c.x, y: c.y, ang: Math.atan2(uy, ux) * 180 / Math.PI, side: side, room: room, d: parseFloat(loop[0].getAttribute('stroke-width')) || 12, db: at.branch ? parseFloat(br.getAttribute('stroke-width')) || 4 : 6, gap: far(in0, c) };
  }
  function streamArt(at) {
    var B = RD.BoardH, h = B.h, id = B.uid('faS'), sd = B.uid('faT'), run = at.gap + 9, half = at.d / 2;
    var stops = [0.96, 0.85, 0].map(function (o, i) { return h('stop', { offset: [0, 0.4, 1][i], stopOpacity: o }); });
    var pre = [0, 1].map(function (o) { return h('stop', { offset: o * 0.7, stopOpacity: o * 0.96 }); });
    var fill = 'url(#' + id + ')', drops = [];
    // the tongue: 100 long, 12 deep (the bore), its flat side on the wall it came through
    var tongue = h('g', { 'data-fa': 'size' }, h('path', { d: 'M-4,0 C-4,-9 10,-12 30,-12 C62,-12 86,-9 100,-5 V0 Z', fill: fill, opacity: 0.5 }), h('path', { d: 'M-3,0 C-3,-6 10,-9 28,-9 C56,-9 78,-6 92,-2 V0 Z', fill: fill }));
    ['M4,-3 h12 M24,-7 h10', 'M10,-6 h11 M30,-3 h12'].forEach(function (d, i) {
      var p = h('path', { d: d, fill: 'none', strokeWidth: 1.5, strokeLinecap: 'round' });
      p.setAttribute('class', 'fa-drop'); p.style.animationDelay = (-i / 2) + 's'; drops.push(p); tongue.appendChild(p);
    });
    var stub = h('rect', { x: -at.db / 2, y: half - 1, width: at.db, height: run - half + 1, fill: 'url(#' + sd + ')' });
    var turn = h('g', { transform: 'rotate(' + at.ang.toFixed(1) + ') scale(1 ' + at.side + ')' }, stub, h('g', { transform: 'translate(0 ' + half + ')' }, tongue));
    var root = h('g', { 'data-failart': STREAM.key, 'data-no-outline': '1', role: 'img', 'aria-label': STREAM.name, style: { pointerEvents: 'none' }, transform: 'translate(' + at.x.toFixed(2) + ' ' + at.y.toFixed(2) + ')' },
      h('defs', null, h('linearGradient', { id: id, gradientUnits: 'userSpaceOnUse', x1: 0, y1: 0, x2: 100, y2: 0 }, stops), h('linearGradient', { id: sd, gradientUnits: 'userSpaceOnUse', x1: 0, y1: run, x2: 0, y2: half }, pre)), turn);
    return { root: root, size: tongue, drops: drops, stops: stops.concat(pre) };
  }
  function renderStream(stage, s) {
    var f = standing(STREAM, s) ? STREAM.flow(s) : 0;
    if (!(f > 0)) { drop(STREAM); return; }
    var r = recs[STREAM.key];
    if (r && (!r.at.ref.isConnected || !stage.contains(r.a.root) || r.from !== STREAM.at)) { drop(STREAM); r = null; }
    if (!r) {
      var at = placeStream(STREAM.at, stage);
      if (!at) return;
      ensureStyles();
      r = recs[STREAM.key] = { at: at, a: streamArt(at), from: STREAM.at, k: -1, w: null };
      at.host.appendChild(r.a.root);
    }
    var q = Math.sqrt(clamp01(f / STREAM.ref)), u = clamp01(((s.true_state || {}).pump_flow_pct != null ? s.true_state.pump_flow_pct : I(s).rcs_flow || 0) / 100);   // the reactor side of the loop
    var len = Math.min(r.at.room - 4, 40 * Math.max(0.35, q) * Math.pow(u + 0.02, -0.33)), deep = r.at.d * Math.min(0.95, 0.35 + 0.3 * q + 0.3 * (1 - u));
    if (r.k < 0 || Math.abs(len - r.k) > 1.2) {
      r.k = len; r.a.root.setAttribute('data-size', len.toFixed(1));
      r.a.size.setAttribute('transform', 'scale(' + (len / 100).toFixed(4) + ' ' + (deep / 12).toFixed(4) + ')');
      r.a.drops.forEach(function (e) { e.__animRate = 0.35 + 0.9 * u; });
    }
    var tc = (+STREAM.set(s).temp_f - 32) * 5 / 9;
    if (tc !== r.w) {
      r.w = tc; var c = window.StdPipe.fluidAt('water', tc, 0).bore;
      r.a.root.setAttribute('data-color', c);
      r.a.stops.forEach(function (e) { e.setAttribute('stop-color', c); }); r.a.drops.forEach(function (e) { e.setAttribute('stroke', mix(c, 0.4)); });
    }
  }

  function ensureStyles() {
    if (document.getElementById('bd-failart-styles')) return;
    var st = document.createElement('style');
    st.id = 'bd-failart-styles';
    // every effect is drawn along +x, 100 units long, and turned and sized by the groups above it
    st.textContent =
      '@keyframes faPuff{0%{transform:translate(0,0) scale(0.3);opacity:0}15%{opacity:0.75}60%{opacity:0.4}100%{transform:translate(88px,0) scale(1.35);opacity:0}}' +
      '@keyframes faDrop{0%{transform:translate(0,0);opacity:0}12%{opacity:1}70%{opacity:0.8}100%{transform:translate(62px,0);opacity:0}}' +
      '@keyframes faAir{0%{transform:translate(58px,0);opacity:0}30%{opacity:0.95}80%{opacity:0.9}100%{transform:translate(-26px,0);opacity:0}}' +
      '.fa-puff{animation:faPuff 1.5s linear infinite;opacity:0}.fa-drop{animation:faDrop 1s linear infinite;opacity:0.8}.fa-air{animation:faAir 1.3s linear infinite;opacity:0.9}' +
      '@media (prefers-reduced-motion: reduce){.fa-puff,.fa-drop,.fa-air{animation:none!important}}';
    (document.head || document.documentElement).appendChild(st);
  }

  /* ---- the drawings, 100 units long along +x ---- */
  function art(spec) {
    var B = RD.BoardH, h = B.h, kids = [], defs = [], puffs = [], drops = [], stops = [], cloud = null, core = null;
    function delay(el, share, dur) { el.style.animationDelay = (-share * dur).toFixed(2) + 's'; return el; }
    if (spec.kind === 'air') {
      // three curved threads drawn together into the hole: the wide end is outside
      var AIR = ['M52,-26 Q26,-20 3,-2', 'M58,0 H3', 'M52,26 Q26,20 3,2'];
      kids.push(h('path', { d: AIR.join(' '), fill: 'none', stroke: '#bcd3e0', strokeWidth: 3.5, strokeLinecap: 'round', opacity: 0.55 }));
      ['M2,-6 h13 M22,5 h12', 'M6,0 h16 M30,-6 h10', 'M0,6 h12 M20,-1 h14'].forEach(function (d, i) {
        var a = h('path', { d: d, fill: 'none', stroke: '#eaf4fa', strokeWidth: 4.5, strokeLinecap: 'round' });
        a.setAttribute('class', 'fa-air'); drops.push(delay(a, i / 3, 1.3)); kids.push(a);
      });
    } else {
      var g = B.softGlow(B.uid('faG'), STEAM), jid = B.uid('faJ'), wid = B.uid('faW'), tube = spec.kind === 'tube';
      stops = [0.95, 0.8, 0].map(function (o, i) { return h('stop', { offset: [0, 0.45, 1][i], stopColor: '#5aa0e6', stopOpacity: o }); });
      defs = [g.def,
        h('linearGradient', { id: jid, gradientUnits: 'userSpaceOnUse', x1: 0, y1: 0, x2: 100, y2: 0 },
          [0.95, 0.5, 0].map(function (o, i) { return h('stop', { offset: i / 2, stopColor: STEAM, stopOpacity: o }); })),
        h('linearGradient', { id: wid, gradientUnits: 'userSpaceOnUse', x1: 0, y1: 0, x2: 74, y2: 0 }, stops)];
      cloud = h('g', { 'data-fa': 'steam' }, h('path', { d: 'M0,-4 L96,-24 Q106,0 96,24 L0,4 Z', fill: 'url(#' + jid + ')' }),
        tube ? null : [0.3, 0.58, 0.84].map(function (q) { return h('ellipse', { cx: 100 * q, cy: 0, rx: 15 + 14 * q, ry: 8 + 19 * q, fill: g.paint, opacity: 0.85 - 0.45 * q }); }));
      core = h('g', { 'data-fa': 'water' }, h('path', { d: 'M0,-4 Q40,-6 74,-13 L74,13 Q40,6 0,4 Z', fill: 'url(#' + wid + ')' }));
      kids.push(cloud, core);
      if (tube) {
        // steam made in the shell water is bubbles, not a cloud
        [[[8, -3, 3.4], [30, 6, 4.2], [48, -8, 3]], [[2, 3, 3], [22, -7, 3.8], [40, 5, 4.6]], [[14, 2, 4], [34, -4, 3], [52, 9, 3.6]]].forEach(function (set, i) {
          var b = h('g', { fill: 'none', stroke: '#f2fbff', strokeWidth: 1.6 }, set.map(function (c) { return h('circle', { cx: c[0], cy: c[1], r: c[2] }); }));
          b.setAttribute('class', 'fa-drop'); puffs.push(delay(b, i / 3, 1)); kids.push(b);
        });
      } else {
        [[-5, 13], [5, 15], [0, 12]].forEach(function (q, i) {
          var e = h('ellipse', { cx: 6, cy: q[0], rx: q[1] + 2, ry: q[1], fill: g.paint, style: { transformBox: 'fill-box', transformOrigin: '50% 50%' } });
          e.setAttribute('class', 'fa-puff'); puffs.push(delay(e, i / 3, 1.5)); kids.push(e);
        });
        ['M4,-2 l9,-1 M22,4 l10,2 M34,-6 l9,-2', 'M2,2 l9,1 M18,-4 l10,-2 M36,5 l9,2'].forEach(function (d, i) {
          var p = h('path', { d: d, fill: 'none', stroke: '#5aa0e6', strokeWidth: 3.6, strokeLinecap: 'round' });
          p.setAttribute('class', 'fa-drop'); drops.push(delay(p, i / 2, 1)); kids.push(p);
        });
      }
    }
    var size = h('g', { 'data-fa': 'size' }, kids), turn = h('g', null, size), clip = null, body = turn;
    if (spec.clip) { var cid = B.uid('faC'); clip = h('clipPath', { id: cid }, h('path', { 'data-fa': 'clip', d: spec.clip })); body = h('g', { clipPath: 'url(#' + cid + ')' }, turn); }
    var mark = h('g', null);   // the hole itself: it does not grow with the jet
    if (spec.kind === 'disc') mark.appendChild(h('path', { d: 'M-1,-6 L1,-2.2 L-0.4,0 L1,2.4 L-1,6 M1,-6 L6,-8 M1,6 L6,8', fill: 'none', stroke: '#c4d3dc', strokeWidth: 1.6, strokeLinejoin: 'round' }));
    else if (spec.kind !== 'tank') mark.appendChild(h('ellipse', { cx: 0, cy: 0, rx: 1.5, ry: spec.kind === 'tube' ? 5 : 3, fill: '#0a1218' }));
    var root = h('g', { 'data-failart': spec.key, 'data-no-outline': '1', role: 'img', 'aria-label': spec.name, style: { pointerEvents: 'none' } }, h('defs', null, defs, clip), body, mark);
    return { root: root, turn: turn, size: size, mark: mark, cloud: cloud, core: core, puffs: puffs, drops: drops, stops: stops };
  }

  /* ---- where it stands ---- */
  function place(spec, stage) {
    var a = spec.at, host, x, y;
    function pipeOf(id) { return stage.querySelector('[data-pipe="' + id + '"]'); }
    a = [].concat(a).filter(function (c) { return !(c.pipe && !pipeOf(c.pipe)) && !(c.without && pipeOf(c.without)); })[0];
    if (!a) return null;
    if (a.pipe) {
      var pipe = pipeOf(a.pipe), bore = pipe.childNodes[1];
      if (!bore || !bore.getTotalLength) return null;
      var n = bore.getTotalLength(), l = Math.min(a.dist != null ? a.dist : n * a.frac, n - 1), p = bore.getPointAtLength(l), r = (parseFloat(bore.getAttribute('stroke-width')) || 8) / 2;
      var p0 = bore.getPointAtLength(Math.max(0, l - 1)), p1 = bore.getPointAtLength(l + 1), run = Math.atan2(p1.y - p0.y, p1.x - p0.x) * 180 / Math.PI;
      // of the pipe's two walls, the one nearer the wanted side
      var want = a.angle != null ? a.angle : spec.angle, wall = Math.cos((run + 90 - want) * Math.PI / 180) >= 0 ? run + 90 : run - 90, q = wall * Math.PI / 180;
      host = stage.querySelector('svg[data-failart-layer]');
      if (!host) {   // over the pipes, under every machine, card and reading
        var under = pipe.ownerSVGElement;
        host = under.cloneNode(false); host.setAttribute('data-failart-layer', '1');
        under.parentNode.insertBefore(host, under.nextSibling);
      }
      return { host: host, ref: bore, x: p.x + (r + 1) * Math.cos(q), y: p.y + (r + 1) * Math.sin(q), angle: Math.abs(Math.sin(run * Math.PI / 180)) >= 0.1 ? wall + (a.lean || 0) : p1.x < p0.x ? 180 - want : want, L: a.L || spec.L, bore: bore };
    }
    host = stage.querySelector('[data-item="' + a.item + '"] svg');
    if (!host) return null;
    x = a.x; y = a.y;
    if (x == null) { var port = host.querySelector('[data-port="in"]'); x = port ? +port.getAttribute('cx') : 0; }
    return { host: host, ref: host, x: x, y: y, angle: a.angle != null ? a.angle : spec.angle, L: a.L || spec.L, bore: null };
  }

  /* ---- each paint ---- */
  var recs = {};
  function hidden(id) { var H = RD.FailArt.hide; return H === true || (!!H && H.indexOf && H.indexOf(id) >= 0); }
  function standing(spec, s) {
    if (!spec.ids) return !hidden(spec.key) && !hidden('stuck_porv_open') && spec.stands(s);
    return (s.active_failures || []).some(function (f) { return f && f.armed !== true && spec.ids.indexOf(f.id) >= 0 && !hidden(f.id); });
  }
  function put(el, k, v) { if (el && el['__fa' + k] !== v) { el['__fa' + k] = v; el.setAttribute(k, v); } }
  /* the board knows which leaks are drawn, so that words can make room: .has-leak-<key> on the stage (not .fa-<key>: .fa-air is a moving wisp's own class) */
  function drop(spec) { var r = recs[spec.key]; if (r) { if (r.stage) r.stage.classList.remove('has-leak-' + spec.key); if (r.a.root.parentNode) r.a.root.parentNode.removeChild(r.a.root); delete recs[spec.key]; } }
  function mix(hex, t) { var n = parseInt(String(hex).slice(1), 16); return isFinite(n) ? 'rgb(' + [n >> 16, (n >> 8) & 255, n & 255].map(function (c) { return Math.round(c + (255 - c) * t); }).join(',') + ')' : '#5aa0e6'; }

  function render(stage, s) {
    if (!RD.FailArt.on || !stage || !s) return;
    renderStream(stage, s);
    SPECS.forEach(function (spec) {
      var f = standing(spec, s) ? Math.max(0, +spec.flow(s) || 0) : 0, open = f > spec.ref * 1e-4;
      if (!open && !(spec.kind === 'disc' && standing(spec, s))) { drop(spec); return; }
      var r = recs[spec.key];
      // the board was mounted again, or its pipes laid again: stand it on the new ones
      if (r && (!r.at.ref.isConnected || !r.a.root.isConnected || !stage.contains(r.a.root))) { drop(spec); r = null; }
      if (!r) {
        var at = place(spec, stage);
        if (!at) return;
        ensureStyles();
        r = recs[spec.key] = { at: at, a: art(spec), k: -1, w: -1, stage: stage }; stage.classList.add('has-leak-' + spec.key);
        r.a.root.setAttribute('transform', 'translate(' + at.x.toFixed(2) + ' ' + at.y.toFixed(2) + ')');
        r.a.turn.setAttribute('transform', 'rotate(' + at.angle.toFixed(1) + ')');
        r.a.mark.setAttribute('transform', 'rotate(' + at.angle.toFixed(1) + ')');
        var cp = r.a.root.querySelector('[data-fa="clip"]');   // the clip is the machine's own outline, so it does not move with the hole
        if (cp) cp.setAttribute('transform', 'translate(' + (-at.x).toFixed(2) + ' ' + (-at.y).toFixed(2) + ')');
        at.host.appendChild(r.a.root);
      }
      var a = r.a, k = open ? sizeOf(spec, f) : 0;
      if (Math.abs(k - r.k) >= STEP || (k === 0) !== (r.k === 0)) {
        r.k = k;
        a.size.style.display = k ? '' : 'none';
        a.size.setAttribute('transform', 'scale(' + (k * r.at.L / 100).toFixed(4) + ')');
        a.root.setAttribute('data-size', k.toFixed(3));
        a.puffs.concat(a.drops).forEach(function (e) { e.__animRate = 0.6 + 0.8 * k; });
      }
      if (!a.core) return;
      var w = Math.round(clamp01(spec.steam(s)) * 20) / 20, wet = spec.wet ? spec.wet(s) : spec.steam !== always;   // steam share, as drawn; and whether there is water
      if (w !== r.w || wet !== r.wet) {
        r.w = w; r.wet = wet;
        a.root.setAttribute('data-water', wet ? 1 : 0);
        a.root.setAttribute('data-steam', w);
        put(a.cloud, 'opacity', w);
        put(a.core, 'opacity', wet ? 1 : 0);
        if (spec.kind !== 'tube') a.drops.forEach(function (e) { e.style.display = wet ? '' : 'none'; });
        a.puffs.forEach(function (e) { e.style.display = w > 0.1 ? '' : 'none'; });
      }
      if (wet) {
        // the water keeps the pipe's own colour, which is its temperature
        var c = r.at.bore ? r.at.bore.getAttribute('stroke') : window.StdPipe.fluidAt('water', Math.round((spec.temp ? spec.temp(s) : I(s).tcold) / 4) * 4, 0).bore;
        if (c !== r.c) { r.c = c; a.stops.forEach(function (q) { q.setAttribute('stop-color', mix(c, spec.kind === 'tube' ? 0.45 : 0.15)); }); if (spec.kind !== 'tube') a.drops.forEach(function (e) { e.setAttribute('stroke', mix(c, 0.35)); }); }
      }
    });
  }

  RD.FailArt = { on: ON, hide: false, render: render,
    passes: function (key, s) { var q = SPECS.filter(function (o) { return o.key === key; })[0]; return !!q && (s.active_failures || []).some(function (f) { return f && f.armed !== true && q.ids.indexOf(f.id) >= 0; }) && +q.flow(s) > q.ref * 1e-4; },   // does this hole pass anything now, drawn or hidden
    stream: STREAM,   // stream.at: where injected water comes in
    places: SPECS.reduce(function (o, q) { o[q.key] = q; return o; }, {}),   // by key, for the checks to move
    // for the checks: what is drawn now
    state: function () { var o = {}; Object.keys(recs).forEach(function (k) { o[k] = { size: recs[k].k, steam: recs[k].w }; }); return o; } };
})();
