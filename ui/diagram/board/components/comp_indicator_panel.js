/* comp_indicator_panel.js — vital-parameter tile, ported from the Claude Design
 * project's "Indicator Panel.dc.html" (project 6ad9a164, read 2026-07-27).
 *
 * Six of these form the strip across the top of the board: reactor power, Tavg,
 * subcooling margin, primary pressure, pressurizer level, SG level. Each shows a
 * label, the current value + unit, a trend arrow, a region-coloured sparkline of
 * recent history, and a full-scale gauge band with a marker at the present value.
 *
 * TWO DELIBERATE DEPARTURES FROM THE DESIGN SOURCE:
 *
 * 1. NO SEED AT ALL — neither the design's random walk nor a flat preload. The design
 *    seeds the buffer with 44 jittered samples and ticks a random walk on a 500 ms
 *    setInterval so the card looks alive in the editor. That stays out — a sparkline is
 *    an instrument trace, and inventing excursions the plant never had is fabricating
 *    instrument data (HR1). A FLAT preload (a window of identical samples at the first
 *    real reading) was in from 2026-07-28 to 2026-08-21 *(OWNER RULING, 2026-07-28: "I
 *    want the 6 vital gauges at the top to start with the full amount of data on the
 *    graph starting from a preload… It should be flat")* and was then REMOVED with the
 *    rest of the chart seeds *(OWNER RULING, 2026-08-21: selected "All flat seeds
 *    everywhere" [be removed] from options an agent wrote — #501)*: the trace now fills
 *    live from the right of its fixed time axis, like the strip chart underneath. Known
 *    cosmetic consequence, accepted: for the first window the trace is a stub against
 *    the right-hand edge and the (opacity 0.07) area fill's left edge rises vertically
 *    at the trace's left end.
 *
 * 2. REGION BOUNDS COME FROM THE DRIVER. The design falls back to fractions of the
 *    scale (normal = 25–75 % of span), which is meaningless for a plant parameter —
 *    it would paint 100 % reactor power in the grey "acceptable" band. The driver
 *    passes real normLo/normHi/alarmLo/alarmHi/tripLo/tripHi from plant setpoints;
 *    the fractional defaults survive only so an unconfigured tile still renders.
 *
 * Geometry, colours and the region model are otherwise verbatim from the source.
 */
(function () {
  'use strict';
  var RD = window.RD = window.RD || {};
  RD.BoardComps = RD.BoardComps || {};
  RD.BoardComps['Indicator Panel'] = { build: build };

  // Operating regions, low side to high side:
  //   trip (red) | alarm (yellow) | acceptable (grey) | NORMAL (green) | acceptable | alarm | trip
  var REGION_COLORS = { normal: '#74dc9c', ok: '#7f95a5', alarm: '#ffd166', trip: '#ff6a4d' };

  var W = 240, H = 36, PAD = 5;   // sparkline viewBox
  var GW = W - 4;                 // gauge inner width
  /* THE TRACE: THE LAST TEN MINUTES OF PLANT TIME (owner, 2026-12-27: "I think the vital gauge strip charts should show 10 minutes"; 180 s before).
   * The same length at every speed (owner, 2026-09-03, #619 item 17: "Dont change the 6 vital indication strip chart time window when time warping.").
   *
   * A PLANT YOUNGER THAN THAT: the first three minutes fill from the right, as they always did, then the line fills the tile and its length grows with the plant until it is ten
   * minutes. So a new game does not look at an empty tile for ten minutes, and no slope is drawn steeper than the tile drew it before. Nothing is made up for the time before the start.
   *
   * KEPT AS PARTS OF STEP_S on an absolute grid, each with its mean, lowest and highest reading: at most 201 points (230 were drawn for three minutes, out of up to 1,200 samples
   * kept), a point once drawn does not move against its neighbours, and a spike shorter than a part still shows in the shading. The service's fine samples (`props.fine`) are folded in,
   * so a part has a reading in it up to 1800x; at 3600x every other part has one. The strip chart below sizes its own window from the speed (ui/app.js CHART_WINDOWS). */
  var WINDOW_S = 600, LEAST_S = 180, STEP_S = 3;
  // Smallest vertical window the sparkline will auto-scale to, as a fraction of full scale.
  // Caps how far instrument noise can be magnified — see paint().
  var MIN_WINDOW = 0.15;
  // Auto-range dwell: how many consecutive paints the data must sit well inside the held
  // band before the axis is allowed to zoom back in. Mirrors CHART_SHRINK_FRAMES.
  var SHRINK_FRAMES = 40;

  function num(v, d) { var n = +v; return isFinite(n) ? n : d; }

  // Write only what changed. `el.textContent = s` replaces the text node even when the
  // string is byte-identical, and paint() runs once per board render (10 Hz, 20 Hz in a
  // transient). MEASURED before this: 330 childList mutations per tile per 10 s of
  // transient — 2000 across the six-tile strip, none carrying new information. The unit
  // never changes at all, and the value only changes when the rounded reading does.
  function txt(el, v) { if (el && el.textContent !== v) el.textContent = v; }
  function sty(el, k, v) { if (el && el.style[k] !== v) el.style[k] = v; }

  // The 1-2-5 ladder and the held-axis policy now live in ui/chart_math.js (#393). They
  // were duplicated here behind a "KEEP IN SYNC WITH ui/app.js" marker — a comment doing
  // a function's job, on two surfaces 12 px apart showing the same six quantities, where
  // a divergence reads directly as "the tile jumped and the chart did not".
  function chartMath() { return (typeof RD !== 'undefined' && RD.ChartMath) || null; }

  function build(cfg, env) {
    var h = env.h;

    var st = {
      label: cfg.label || '',
      unit: cfg.unit || '',
      value: num(cfg.value, 0),
      decimals: Math.max(0, Math.round(num(cfg.digits != null ? cfg.digits : cfg.decimals, 1))),
      min: num(cfg.min, 0),
      max: num(cfg.max, 100),
      note: '', noteKind: 'trip',
      normLo: null, normHi: null, alarmLo: null, alarmHi: null, tripLo: null, tripHi: null
    };
    var parts = [];        // [{ k, n, sum, lo, hi }], oldest first; k = floor(t / STEP_S), null for build()'s untimed placeholder
    var lastT = null, epoch;   // sim time of the last sample; the run it belongs to (metadata.timeline_epoch)
    var drawn = null;      // when the trace was last drawn: { t, k, lo, hi, y }
    // Held vertical axis + its zoom-in dwell counter. Null means "re-fit on the next
    // paint" — which is also how a band change, a rewind and reset() invalidate it.
    var held = null, shrinkFor = 0, trend = 0;
    var unitKey = null, lin = null;    // display unit the parts are in, and how it comes from the plant's own

    var padX = num(cfg.padX, 8), padY = num(cfg.padY, 7), gap = num(cfg.gap, 5);
    var labelSize = num(cfg.labelSize, 13), valueSize = num(cfg.valueSize, 28);
    var unitSize = Math.max(9, Math.round(valueSize * 0.4));

    // ------------------------------------------------------------- structure --
    var accentBar = h('div', { style: {
      position: 'absolute', left: 0, top: 0, right: 0, height: '2px', opacity: 0.55
    } });

    var labelEl = h('div', { style: {
      minWidth: 0, color: '#96abbb', fontFamily: "'IBM Plex Sans',system-ui,sans-serif",
      fontSize: labelSize + 'px', fontWeight: 500, letterSpacing: '0.01em', lineHeight: 1.1,
      overflowWrap: 'break-word'
    } }, st.label);

    // EXCEPTION NOTE (#267) — a short right-aligned annotation naming the limit the reading
    // is currently working to, shown only when that limit is NOT the tile's at-power default.
    // A coloured region says "there is a boundary there"; it cannot say WHICH trip, and the
    // operator has no other way to find out without opening the trip-blocks popover. Hidden
    // when empty, so a tile with nothing exceptional to report is unchanged — this is an
    // exception marker, not a permanent caption, and a caption on every tile every second is
    // one nobody reads. It sits in the label row rather than on its own line because the tile
    // is 114 px tall and the sparkline is what would have paid for the extra row.
    // `noteKind` picks the colour from the same region palette the bands use, because the note
    // is not always a warning: a limit you can hit is `trip` (red), whereas protection that is
    // deliberately bypassed for the plant mode you are in is `ok` (grey-blue) — the control
    // layer already reclassifies those alarms to `status` priority when cold, and painting the
    // tile red for the expected state would contradict its own annunciator.
    var noteEl = h('div', { style: {
      flex: 'none', display: 'none', color: REGION_COLORS.trip,
      fontFamily: "'IBM Plex Sans',system-ui,sans-serif",
      fontSize: Math.max(9, labelSize - 2) + 'px', fontWeight: 700, letterSpacing: '0.02em',
      lineHeight: 1.1, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums'
    } }, '');
    var labelRow = h('div', { style: {
      flex: 'none', display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '6px'
    } }, labelEl, noteEl);

    var valEl = h('span', { style: {
      textAlign: 'right', fontFamily: "'IBM Plex Sans',system-ui,sans-serif", fontSize: valueSize + 'px',
      fontWeight: 700, lineHeight: 0.9, letterSpacing: '-0.01em', fontVariantNumeric: 'tabular-nums'
    } }, '—');
    if (valEl.setAttribute) valEl.setAttribute('class', 'bd-ip-val');   /* the alarm box's hook (pwr_board.css) */
    var unitEl = h('span', { style: {
      color: '#9ab0c0', fontFamily: "'IBM Plex Sans',system-ui,sans-serif",
      fontSize: unitSize + 'px', fontWeight: 500
    } }, st.unit);
    if (unitEl.setAttribute) unitEl.setAttribute('class', 'bd-ip-unit');   /* the HI/LO tag's hook */
    var trendEl = h('div', { style: {
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      width: '22px', height: '22px', flex: 'none', fontSize: '15px', lineHeight: 1
    } }, '–');

    var readRow = h('div', { style: {
      flex: 'none', display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: '8px'
    } },
      h('div', { style: { display: 'flex', alignItems: 'baseline', gap: '5px', minWidth: 0 } }, valEl, unitEl),
      trendEl);

    // sparkline: bands + area + per-region trace segments + current-sample dot
    var chartBandsG = h('g', null);
    var areaEl = h('path', { d: '', fill: REGION_COLORS.normal, opacity: 0.07 });
    // Per-bucket min/max envelope, drawn UNDER the trace — one polygon per region run, so
    // it inherits the trace's own colour segmentation instead of inventing a second one.
    var envG = h('g', null);
    var segsG = h('g', null);
    var dotEl = h('circle', { cx: W - PAD, cy: H / 2, r: 2.4, fill: REGION_COLORS.normal });
    var sparkSvg = h('svg', {
      viewBox: '0 0 ' + W + ' ' + H, preserveAspectRatio: 'none',
      style: { position: 'absolute', inset: 0, width: '100%', height: '100%', overflow: 'visible' }
    }, chartBandsG, areaEl, envG, segsG, dotEl);
    var sparkWrap = h('div', { style: { flex: 1, minHeight: 0, position: 'relative' } }, sparkSvg);

    // gauge: static track + static full-scale region bands + moving marker
    var gaugeBandsG = h('g', null);
    var markerEl = h('rect', { x: 0, y: -1, width: 3, height: 10, rx: 1.5, fill: '#eef6fb' });
    var gaugeSvg = h('svg', {
      viewBox: '0 0 ' + W + ' 8', preserveAspectRatio: 'none',
      style: { flex: 'none', width: '100%', height: '8px', overflow: 'visible' }
    },
      h('rect', { x: 0, y: 2, width: W, height: 4, rx: 2, fill: '#182634' }),
      gaugeBandsG, markerEl);

    var root = h('div', { style: {
      width: '100%', height: '100%', padding: padY + 'px ' + padX + 'px',
      background: '#0e1620', border: '1px solid #22323e', borderRadius: '12px',
      position: 'relative', overflow: 'hidden',
      display: 'flex', flexDirection: 'column', gap: gap + 'px',
      fontFamily: "'IBM Plex Sans',system-ui,sans-serif"
    } }, accentBar, labelRow, readRow, sparkWrap, gaugeSvg);

    // Reuse SVG children instead of clear-and-append. The tile repaints ~10x a second and
    // rebuilt its band rects and trace polylines from scratch each time; app.js already
    // documents that mutating markup off the paint cycle lets the compositor present a
    // half-built frame, which is what the vital strip's flicker was — worst during a
    // transient, when the bands move as well. Pooling means an update is attribute writes
    // on elements that already exist, so there is never an empty intermediate state.
    function poolAt(g, i, tag) {
      var el = g.childNodes[i];
      if (!el) { el = document.createElementNS(RD.BoardH.svgNS, tag); g.appendChild(el); }
      return el;
    }
    function poolTrim(g, n) { while (g.childNodes.length > n) g.removeChild(g.lastChild); }
    function setAttrs(el, a) { for (var k in a) el.setAttribute(k, a[k]); }

    // ---------------------------------------------------------------- regions --
    function regions() {
      var span = (st.max - st.min) || 1;
      function at(f) { return st.min + f * span; }
      var tripLo = st.tripLo != null ? st.tripLo : at(0.05);
      var alarmLo = st.alarmLo != null ? st.alarmLo : at(0.12);
      var normLo = st.normLo != null ? st.normLo : at(0.25);
      var normHi = st.normHi != null ? st.normHi : at(0.75);
      var alarmHi = st.alarmHi != null ? st.alarmHi : at(0.88);
      var tripHi = st.tripHi != null ? st.tripHi : at(0.95);
      return [
        { lo: -Infinity, hi: tripLo, key: 'trip' },
        { lo: tripLo, hi: alarmLo, key: 'alarm' },
        { lo: alarmLo, hi: normLo, key: 'ok' },
        { lo: normLo, hi: normHi, key: 'normal' },
        { lo: normHi, hi: alarmHi, key: 'ok' },
        { lo: alarmHi, hi: tripHi, key: 'alarm' },
        { lo: tripHi, hi: Infinity, key: 'trip' }
      ];
    }
    function regionAt(REG, v) {
      for (var i = 0; i < REG.length; i++) if (v < REG[i].hi) return REG[i];
      return REG[REG.length - 1];
    }

    // ---- the CURRENT reading's region, with hysteresis (#350 item 16) ----------------
    // A reading parked ON a band edge crosses it on instrument noise alone, and the tile
    // repaints the value colour, the accent bar, the area fill and the trace dot from that
    // region every render — so the whole strip strobes. MEASURED, board driven headless:
    // reactor power at STEADY hot full power changed region **49 times in 40 sim-seconds**
    // (~1.2 Hz) with nothing wrong with the plant, because 100.0 % sits on a boundary and the
    // NIS channel's own sigma is 0.21 %. This is #306's alarm chatter one layer up, and the
    // remedy is the one a real indicator has: the reading must get CLEAR of the edge before
    // the tile agrees that it crossed.
    //
    // Hysteresis is 1 % of the displayed span, applied only to the edge being crossed — so a
    // genuine excursion still repaints the instant it is unambiguous, and only dither is held.
    // It is NOT applied to the trace segmentation below: those are historical samples, each
    // one a fact about where the reading was, and a stateful classifier would rewrite history
    // differently depending on which order the points happened to arrive in.
    var heldRegion = null;
    function currentRegion(REG, v) {
      var r = regionAt(REG, v);
      if (heldRegion) {
        var hy = 0.01 * ((st.max - st.min) || 1);
        // Still inside the held region once its edges are relaxed outward by hy? Stay.
        var lo = isFinite(heldRegion.lo) ? heldRegion.lo - hy : -Infinity;
        var hi = isFinite(heldRegion.hi) ? heldRegion.hi + hy : Infinity;
        if (v >= lo && v < hi) return heldRegion;
      }
      heldRegion = r;
      return r;
    }

    // Gauge bands span the full authored scale, so they only change if min/max or
    // the region bounds change — rebuilt from setBands(), not every frame.
    function rebuildGaugeBands() {
      // The held region (see currentRegion) is an object off the OLD band table; once the
      // bands move it describes bounds the tile no longer has, so drop it and re-classify.
      heldRegion = null;
      var REG = regions(), span = (st.max - st.min) || 1, used = 0;
      REG.forEach(function (r) {
        var a = Math.max(st.min, isFinite(r.lo) ? r.lo : st.min);
        var b = Math.min(st.max, isFinite(r.hi) ? r.hi : st.max);
        if (b <= a) return;
        var x0 = ((a - st.min) / span) * GW, x1 = ((b - st.min) / span) * GW;
        setAttrs(poolAt(gaugeBandsG, used++, 'rect'), {
          x: x0.toFixed(1), y: 2, width: (x1 - x0).toFixed(1), height: 4,
          fill: REGION_COLORS[r.key], opacity: 0.75
        });
      });
      poolTrim(gaugeBandsG, used);
    }

    // ------------------------------------------------------------------ paint --
    function paint() {
      if (!parts.length) return;
      var REG = regions(), m = parts.length, last = parts[m - 1], cur = st.value;
      var tNow = lastT, useTime = tNow != null && last.k != null;
      var tSpan = useTime ? Math.max(LEAST_S, Math.min(WINDOW_S, tNow - parts[0].k * STEP_S)) : 1, t0 = useTime ? tNow - tSpan : 0;
      function mean(p) { return p.sum / p.n; }

      // ---- RANGE. Two rules, and the order matters.
      //
      // (a) THE BAND SETS IT, NOT THE LINE. Otherwise the excursion the envelope exists to
      //     reveal gets drawn outside the axis and clipped away.
      // (b) A FLOOR of MIN_WINDOW of full scale. Without it a dead-steady plant fills the
      //     whole 36 px with instrument noise: primary pressure sitting at 2235 ±1 psi drew
      //     a trace that looked like a transient. Magnifying sub-resolution noise is not
      //     showing the operator more, it is showing them alarm where there is none.
      var lo = Infinity, hi = -Infinity;
      for (var w = 0; w < m; w++) {
        if (parts[w].lo < lo) lo = parts[w].lo;
        if (parts[w].hi > hi) hi = parts[w].hi;
      }
      // The real data extremes used to be kept here so the clamp below could not exclude
      // the trace. holdRange owns that guarantee now (#393) — it re-expands to contain the
      // data after applying the clamp preference — so there is nothing left to carry.
      var floorSpan = (st.max - st.min) * MIN_WINDOW;
      if ((hi - lo) < floorSpan) {
        var mid = (hi + lo) / 2;
        lo = mid - floorSpan / 2; hi = mid + floorSpan / 2;
      }
      // ---- HOLD the axis on a 1-2-5 ladder instead of re-fitting every paint.
      // Re-fitting each frame re-projects the WHOLE trace each frame: history that had
      // already been drawn kept sliding and changing shape, which reads as the tile
      // breathing and contributed to the transient flicker reported 2026-08-06. Between
      // re-fits every drawn point is frozen.
      //
      // The policy is RD.ChartMath.holdRange (#393) — the same call the strip chart makes,
      // so the two cannot drift. What stays here is PLACEMENT: this tile applies none, the
      // chart slides the band onto a lane. `st.min`/`st.max` go in as a clamp PREFERENCE,
      // which holdRange is careful never to let beat the data — see the 2026-08-06
      // trace-drew-outside-the-card note there, which is this tile's own bug.
      var cm = chartMath();
      if (cm) {
        var hr = cm.holdRange(held, lo, hi, {
          minSpan: floorSpan, shrinkFrames: SHRINK_FRAMES, shrinkFor: shrinkFor,
          clampLo: st.min, clampHi: st.max
        });
        lo = hr.lo; hi = hr.hi; held = hr.held; shrinkFor = hr.shrinkFor;
      }
      if (hi - lo < 1e-9) hi = lo + 1;
      function xs(i) {
        if (m < 2 || !useTime) return W - PAD;
        var x = Math.min(tNow, (parts[i].k + 0.5) * STEP_S);   // the middle of its part, never ahead of the clock
        return Math.max(PAD, PAD + ((x - t0) / tSpan) * (W - 2 * PAD));
      }
      // HARD GUARD. The range logic above should always contain the data, but a value
      // plotted outside the viewBox escapes the card entirely (overflow:visible), so a
      // range bug becomes a board-wide visual defect rather than a clipped trace. Pinned
      // to the edge it reads as "off scale", which is honest and stays inside the tile.
      function ys(v) {
        var y = PAD + (1 - (v - lo) / (hi - lo)) * (H - 2 * PAD);
        return y < 0 ? 0 : y > H ? H : y;
      }
      function colorAt(v) { return REGION_COLORS[regionAt(REG, v).key]; }

      // currentRegion, not regionAt — this is the live reading and it carries the hysteresis.
      var curKey = currentRegion(REG, cur).key, curColor = REGION_COLORS[curKey];
      sty(valEl, 'color', curColor);
      // ALARM HUE (#811, OWNER RULING 2026-09-28): a reading in its alarm or trip band keeps its
      // colour when the instructor's scope dims this tile (pwr_board.css, bd-alarm-hue).
      var inAlarm = curKey === 'alarm' || curKey === 'trip';
      if (root.classList.contains('bd-alarm-hue') !== inAlarm) root.classList.toggle('bd-alarm-hue', inAlarm);
      /* NEGATIVE ZERO IS A READING (#670 operator pass 2, S-11). `(-0.18).toFixed(0)` is the
       * string "-0", and SUBCOOLING MARGIN genuinely sits there for minutes as the plant
       * reaches saturation — an operator watching the one gauge that says whether the coolant
       * is still water read "-0 F" off this tile through the TMI-2 walkthrough. The board's own
       * `fmtNum` (pwr_board_wiring.js) has rounded this way since it was written, and its
       * comment names this exact trap; the tile component was doing the cheap thing four files
       * away and nothing compared the two. Math.round(-0.18) is -0 and String(-0) is "0". */
      txt(valEl, st.decimals > 0 ? cur.toFixed(st.decimals) : String(Math.round(cur)));
      // THE NUMBER HOLDS ITS WIDTH (owner, 2026-12-11, "strobing"): sized to the scale's widest reading and
      // right-aligned, so a digit gained or lost no longer throws the unit 10-14 px sideways (MEASURED at 60x).
      sty(valEl, 'minWidth', Math.max(Math.abs(st.min), Math.abs(st.max)).toFixed(st.decimals).length + (st.min < 0 ? 1 : 0) + 'ch');
      txt(unitEl, st.unit);
      sty(accentBar, 'background', 'linear-gradient(90deg,transparent,' + curColor + ',transparent)');
      areaEl.setAttribute('fill', curColor);
      dotEl.setAttribute('fill', curColor);

      dotEl.setAttribute('cx', W - PAD);
      dotEl.setAttribute('cy', ys(cur).toFixed(1));

      /* THE TRACE IS DRAWN ONCE A PLANT SECOND AT MOST (a quarter of a pixel of its way), and at once where the scale moved or its newest end did: at 1x that is one drawing in ten. */
      var endY = ys(mean(last));
      if (!drawn || !useTime || last.k !== drawn.k || tNow - drawn.t >= 1 || lo !== drawn.lo || hi !== drawn.hi || Math.abs(endY - drawn.y) > 0.6) {
      drawn = { t: tNow, k: last.k, lo: lo, hi: hi, y: endY };
      // trace, split into one polyline per run of samples in the same region so the
      // line changes colour where it crosses a band edge; each run is extended one
      // sample so consecutive runs stay visually joined.
      //
      // The min/max ENVELOPE is emitted from the SAME run boundaries, one translucent
      // polygon per run, which is what keeps the two in step by construction — a single
      // envelope in the current colour would be wrong wherever it straddles a band edge.
      // Only where the band is actually wider than the stroke (~1.2 px), so a steady
      // trace does not get a permanent grey halo.
      var segUsed = 0, envUsed = 0;
      var runStart = 0, runKey = regionAt(REG, mean(parts[0])).key;
      for (var i = 1; i <= m; i++) {
        var k = i < m ? regionAt(REG, mean(parts[i])).key : null;
        if (k === runKey) continue;
        var end = Math.min(m - 1, i), seg = [], top = [], bot = [], wide = false;
        for (var j = runStart; j <= end; j++) {
          var x = xs(j), yl = ys(parts[j].lo), yh = ys(parts[j].hi);
          seg.push(x.toFixed(1) + ',' + ys(mean(parts[j])).toFixed(1));
          top.push(x.toFixed(1) + ',' + yh.toFixed(1));
          bot.push(x.toFixed(1) + ',' + yl.toFixed(1));
          if (yl - yh > 1.2) wide = true;
        }
        /* a color that lasts one sample is a line of two points: it gets its middle, as StdPipe.pointsAttr gives a straight pipe (Safari can lose the color of a line of two points; GitHub run 52184001699 caught one) */
        if (seg.length === 2) seg.splice(1, 0, ((xs(runStart) + xs(end)) / 2).toFixed(1) + ',' + ((ys(mean(parts[runStart])) + ys(mean(parts[end]))) / 2).toFixed(1));
        setAttrs(poolAt(segsG, segUsed++, 'polyline'), {
          points: seg.join(' '), fill: 'none', stroke: REGION_COLORS[runKey],
          'stroke-width': 1.6, 'stroke-linejoin': 'round', 'stroke-linecap': 'round',
          opacity: 0.9, 'vector-effect': 'non-scaling-stroke'
        });
        if (wide) {
          bot.reverse();
          setAttrs(poolAt(envG, envUsed++, 'polygon'), {
            points: top.concat(bot).join(' '), fill: REGION_COLORS[runKey],
            stroke: 'none', opacity: 0.22
          });
        }
        runStart = i; runKey = k;
      }
      poolTrim(segsG, segUsed);
      poolTrim(envG, envUsed);

      // faint region shading behind the trace — tracks the auto-scaled window
      var bandUsed = 0;
      REG.forEach(function (r) {
        var top = isFinite(r.hi) ? r.hi : hi, bot = isFinite(r.lo) ? r.lo : lo;
        var y0 = Math.max(0, Math.min(H, ys(Math.min(top, hi))));
        var y1 = Math.max(0, Math.min(H, ys(Math.max(bot, lo))));
        if (y1 - y0 <= 0.3) return;
        setAttrs(poolAt(chartBandsG, bandUsed++, 'rect'), {
          x: 0, y: y0.toFixed(1), width: W, height: (y1 - y0).toFixed(1),
          fill: REGION_COLORS[r.key], opacity: 0.09
        });
      });
      poolTrim(chartBandsG, bandUsed);

      var area = 'M' + xs(0).toFixed(1) + ',' + (H - PAD);
      for (var a = 0; a < m; a++) area += ' L' + xs(a).toFixed(1) + ',' + ys(mean(parts[a])).toFixed(1);
      area += ' L' + xs(m - 1).toFixed(1) + ',' + (H - PAD) + ' Z';
      areaEl.setAttribute('d', area);
      }

      // gauge marker
      var pct = Math.max(0, Math.min(1, (cur - st.min) / ((st.max - st.min) || 1)));
      markerEl.setAttribute('x', (pct * GW).toFixed(1));

      // Trend from the slope of the recent stretch against the one before it: 24 s against 24 s of plant time.
      var kk = Math.min(8, Math.floor(m / 2)) || 1;
      function avg(from, to) { var a = 0, c = 0; for (var q = Math.max(0, from); q < to; q++) { a += parts[q].sum; c += parts[q].n; } return c ? a / c : null; }
      var ra = avg(m - kk, m), oa = avg(m - 2 * kk, m - kk); if (oa === null) oa = ra;
      var slope = (ra - oa) / ((hi - lo) || 1);
      // Hysteresis: an arrow lights past 3 % of the band and goes out under 1 %, so noise on the
      // threshold no longer flaps it orange/grey (MEASURED: SG level, 7 flaps in 8 s at 60x, TMI).
      trend = slope > 0.03 ? 1 : slope < -0.03 ? -1 : (Math.abs(slope) < 0.01 || trend * slope < 0) ? 0 : trend;
      if (trend > 0) { txt(trendEl, '▲'); sty(trendEl, 'color', '#6fe0a8'); }
      else if (trend < 0) { txt(trendEl, '▼'); sty(trendEl, 'color', '#e8975a'); }
      else { txt(trendEl, '–'); sty(trendEl, 'color', '#5c7182'); }
    }

    // ----------------------------------------------------------------- update --
    // Called once per board render with the live instrument value. One sample in,
    // one sample onto the trace — no interpolation, no invented intermediate points.
    /* THE BOX AND THE HI/LO TAG (OWNER, 2026-12-18: "We could do a dashed amber box and a solid red box and
     * color the numbers too ... We could do it with the vital strip too"). Driven by the ANNUNCIATOR, not by
     * this tile's value band: the driver hands `cue` = { cls, tag } from the active alarms on the tile's
     * instrument (pwr_board_wiring.js readoutAlarms — critical -> solid red, warning/caution -> dashed amber),
     * or null. A band is not an alarm: PZR LEVEL LO-LO at 10 % sat in the amber band, and HIGH FLUX at 108.5 %
     * in none (critic round 1). The digits keep their band colour. Written only on a change. The tag rides
     * AFTER THE UNIT: the number is pinned to the tile's left edge at a fixed width. */
    var cueCls = '', cueDir = '';
    function applyCue(cue) {
      var c = (cue && cue.cls) || '', d = (cue && c && cue.tag) || '';
      if (valEl.classList && c !== cueCls) {
        if (cueCls) valEl.classList.remove(cueCls);
        if (c) valEl.classList.add(c);
      }
      if (unitEl.setAttribute && (d + c) !== (cueDir + cueCls)) {
        if (d) { unitEl.setAttribute('data-ro-dir', d); unitEl.setAttribute('data-ro-sev', c); }
        else { unitEl.removeAttribute('data-ro-dir'); unitEl.removeAttribute('data-ro-sev'); }
      }
      cueCls = c; cueDir = d;
    }
    function forget() { parts = []; lastT = null; drawn = null; }
    function add(t, v, lo, hi) {
      var k = Math.floor(t / STEP_S), p = parts[parts.length - 1];
      if (!p || p.k !== k) parts.push(p = { k: k, n: 0, sum: 0, lo: Infinity, hi: -Infinity });
      p.n++; p.sum += v; p.lo = Math.min(p.lo, v, lo != null && isFinite(lo) ? lo : v); p.hi = Math.max(p.hi, v, hi != null && isFinite(hi) ? hi : v);
    }
    function update(props) {
      if (!props) return;
      if (props.cue !== undefined) applyCue(props.cue);
      var bandsChanged = false;
      ['min', 'max', 'normLo', 'normHi', 'alarmLo', 'alarmHi', 'tripLo', 'tripHi'].forEach(function (k) {
        if (props[k] != null && props[k] !== st[k]) { st[k] = +props[k]; bandsChanged = true; }
      });
      if (props.label != null && props.label !== st.label) { st.label = props.label; labelEl.textContent = st.label; }
      // `note` is tri-state on purpose: undefined leaves it alone (a driver that never sets
      // it is unaffected), null/'' clears it, a string shows it.
      if (props.note !== undefined) {
        var note = props.note || '';
        var kind = REGION_COLORS[props.noteKind] ? props.noteKind : 'trip';
        if (note !== st.note || kind !== st.noteKind) {
          st.note = note; st.noteKind = kind;
          noteEl.textContent = note;
          noteEl.style.color = REGION_COLORS[kind];
          noteEl.style.display = note ? '' : 'none';
        }
      }
      if (props.unit != null) st.unit = props.unit;
      if (props.decimals != null) st.decimals = Math.max(0, Math.round(+props.decimals));
      // A band change is a SCALE change, so the held axis no longer describes this tile.
      if (bandsChanged) { rebuildGaugeBands(); held = null; shrinkFor = 0; drawn = null; }

      // A DISPLAY-UNIT FLIP: st.min / st.max arrive converted, so what is remembered has to follow, or a °F stretch would stand beside a °C one.
      if (props.unitKey != null && props.unitKey !== unitKey) {
        /* the readings behind it stay, turned into the new unit: v = lin[0] + lin[1] x base (pwr_board_wiring tile()); without `lin` they go */
        if (unitKey !== null) {
          var L0 = lin, L1 = props.lin, turn = L0 && L1 ? function (x) { return L1[0] + (x - L0[0]) / L0[1] * L1[1]; } : null;
          if (turn) parts.forEach(function (p) { p.sum = p.n * turn(p.sum / p.n); p.lo = turn(p.lo); p.hi = turn(p.hi); }); else forget();
          held = null; shrinkFor = 0; drawn = null;
        }
        unitKey = props.unitKey; lin = props.lin || null;
      }

      /* `props.speed` is delivered and not read: the length is the same at every speed (WINDOW_S). */

      // A missing/failed instrument must not push a fabricated sample onto the trace.
      if (props.value == null || !isFinite(+props.value)) { txt(valEl, '—'); return; }
      st.value = +props.value;

      /* ANOTHER RUN (reset, another start, a loaded save: metadata.timeline_epoch) begins with nothing behind it. A REWIND keeps what came before the moment
       * it goes back to, which did happen, and drops the rest. */
      var t = (props.t != null && isFinite(+props.t)) ? +props.t : null;
      if (props.epoch !== undefined && props.epoch !== epoch) { epoch = props.epoch; forget(); held = null; shrinkFor = 0; }
      if (t != null && lastT != null && t < lastT) {
        var kB = Math.floor(t / STEP_S);
        parts = parts.filter(function (p) { return p.k != null && p.k < kB; }); lastT = null; drawn = null;
        held = null; shrinkFor = 0;   // the held axis described the abandoned future
      }
      if (t != null && parts.length && parts[0].k == null) parts = [];   // build()'s untimed placeholder is not history
      // The fine samples between two broadcasts first, then the broadcast's own instant. A batch delivered twice (a unit flip renders the same snapshot again) adds nothing.
      if (props.fine && t != null && lastT != null) {   // not on the first picture of a run or after a rewind: those rows can be the old run's
        for (var fi = 0; fi < props.fine.length; fi++) {
          var fr = props.fine[fi];
          if (fr.t == null || !isFinite(fr.t) || !isFinite(fr.v) || (lastT != null && fr.t <= lastT) || fr.t >= t) continue;
          add(fr.t, fr.v, fr.lo, fr.hi); lastT = fr.t;
        }
      }
      if (t == null) parts = [{ k: null, n: 1, sum: st.value, lo: st.value, hi: st.value }];
      else if (lastT == null || t > lastT) add(t, st.value);
      lastT = t;
      if (t != null) { var kO = Math.floor((t - WINDOW_S) / STEP_S), d = 0; while (d < parts.length && parts[d].k < kO) d++; if (d) parts.splice(0, d); }
      paint();
    }

    // Discard history — used when the sim rewinds or reloads, so the trace does not
    // splice a pre-rewind tail onto a post-rewind plant.
    function reset() {
      forget(); heldRegion = null;
      held = null; shrinkFor = 0;
      txt(valEl, '—');
    }

    rebuildGaugeBands();
    if (cfg.value != null && isFinite(+cfg.value)) update({ value: +cfg.value });

    return { el: root, update: update, reset: reset, destroy: function () {},
      trace: function () { return { parts: parts, t: lastT, drawn: drawn, line: segsG, dot: dotEl }; } };   // read by test/verify_vital_trend.js
  }
})();
