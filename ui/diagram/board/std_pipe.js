/*
 * Standardized pipe kit for the PWR reactor components.
 * Single source of truth for pipe geometry, flanges, connection stubs and fluid colors,
 * so every component (pumps, valves, vessels, headers) draws pipes and ports identically.
 *
 * Load once per component:  <script src="./pipes.js"></script>   (inside <helmet>)
 * Then in a logic class:     const K = window.StdPipe.createKit(React.createElement);
 *                            C.push(K.pipe({ key:'p1', x1, y1, x2, y2, d:14, fluid:'hotLeg' }));
 *
 * RENDERING MODEL — "stacked stroke":
 *   each run is 3 overlaid polylines on one centerline:
 *     casing  strokeWidth = d + 2*wall   (a <g>: steel, and the dark line round the water)
 *     bore    strokeWidth = d            (static fluid fill, color = fluid.bore)
 *     flow    the line the marks ride on (dress() draws them beside it: streaks, bubbles or wisps)
 *     sheen   the light on the pipe, over the water and its marks
 *   -> scales with a single `d`; round joins handle elbows; identical everywhere.
 */
(function () {
  // the machines' own steel (comp_pump, comp_pressurizer, comp_condenser): cut metal, its lit edge, the dark line round it
  var EDGE = '#0a1218', WALL = '#4a5e6c', WALL_HI = '#8ea4b3', FLANGE = '#5d7383', BOLT = '#a7b8c3';

  // Fluid presets — bore = static fill inside the pipe, flow = moving dashed line.
  // Temperature + phase encoded as color, per the plant's convention.
  // INVERTED 2026-08-04 (#350 item 20) to match phaseTempColor below: the bore carries the
  // fluid colour at full strength and the DASH is the darker of the two. These are fallbacks
  // only — every board pipe passes { phase, temp } — but a preset table disagreeing with the
  // live model is the kind of thing that gets copied into a new component later.
  var FLUIDS = {
    coldWater:  { bore: '#5aa0e6', flow: '#12314c', label: 'COLD WATER' },   // blue  - cold
    coldLeg:    { bore: '#5aa0e6', flow: '#12314c', label: 'RCS COLD LEG' },
    coolWater:  { bore: '#3fd0d0', flow: '#123a45', label: 'FEEDWATER' },    // teal  - cool/feed
    condensate: { bore: '#7fe0d0', flow: '#123a45', label: 'CONDENSATE' },
    warmWater:  { bore: '#c9d15a', flow: '#2b2f2a', label: 'WARM WATER' },   // amber-ish - warm
    hotWater:   { bore: '#ff6a4d', flow: '#3a1512', label: 'HOT WATER' },    // red   - hot
    hotLeg:     { bore: '#ff6a4d', flow: '#3a1512', label: 'RCS HOT LEG' },
    steam:      { bore: '#ffffff', flow: '#7c868d', label: 'STEAM' },        // light grey - dry/hot steam
    wetSteam:   { bore: '#cfd6db', flow: '#5c666d', label: 'WET STEAM' },    // med grey  - near saturation
    empty:      { bore: '#101a22', flow: '#101a22', label: 'ISOLATED', empty: true }
  };

  // ---------------------------------------------------------------------------
  // GLOBAL TEMPERATURE + PHASE COLOR MODEL
  // One gradient, shared by every pipe and valve, so a given temperature always
  // paints the same color anywhere in the plant. Pass fluid as { phase, temp }:
  //   phase 'water' -> aqua -> blue -> purple -> red, with full RED anchored at
  //         WATER_MAX_C = the hottest liquid water in a PWR (pressurizer, saturated
  //         at operating pressure ~155 bar => ~345 C).
  //   phase 'steam' -> light/medium grey (cool) -> medium-dark grey (hot).
  //   phase 'empty' -> isolated (dark, no flow).
  // ---------------------------------------------------------------------------
  var TEMP_MIN_C = 15;     // coldest rendered temperature
  var WATER_MAX_C = 345;   // hottest liquid water in a PWR -> full red
  // Heat-map ramp: hue varies continuously cold→hot (blue→cyan→green→yellow→orange→red) so
  // ADJACENT temperatures differ in hue, not just brightness — you can read a ~30 °C hot-leg /
  // cold-leg split at a glance and watch a transient sweep colors. Paired with the operating-
  // band expansion below (rampT) so the 200–345 °C band the plant lives in spans most of the ramp.
  var WATER_RAMP = [
    [0.00, [0x2b, 0x66, 0xd8]],  // cold — blue
    [0.20, [0x2a, 0xac, 0xe4]],  // azure
    [0.38, [0x2c, 0xd0, 0xc0]],  // teal
    // The GREEN and ORANGE stops are the two the RCS actually lives on — cold leg lands near
    // 0.50 of the ramp and hot leg near 0.90 — and both are darkened a step at #357 (owner:
    // "make the coolant orange and greens a little darker"). Since #350 inverted the pipe
    // convention these ARE the bore, i.e. the full width of every primary run, so they were the
    // loudest thing on a board where they are the NORMAL state. The lime and yellow between them
    // are transition stops the plant only sweeps through, and are left alone so the ramp keeps
    // its continuous hue walk.
    [0.54, [0x38, 0xa8, 0x4e]],  // green   (was 49cb60)
    [0.68, [0xc6, 0xd6, 0x3a]],  // lime
    [0.80, [0xf2, 0xc0, 0x33]],  // yellow
    [0.90, [0xd4, 0x76, 0x22]],  // orange  (was ef8a2e)
    [1.00, [0xd8, 0x33, 0x26]]   // hot — red
  ];
  // Operating-band expansion. A PWR lives at ~280–345 °C, a thin slice of 15–345 that on a
  // linear scale all reads near-red — so the scale is piecewise, centered on the operating
  // range like a plant HMI's. Retuned 2026-07-28 (#237, owner: "increase the color contrast
  // between the hot and cold sides"): the old single knee gave the whole 200–345 °C band a
  // linear share, which rendered the at-power cold leg (~292 °C) YELLOW and hot leg (~319 °C)
  // ORANGE — adjacent hues, ~0.12 of the ramp apart. The at-power RCS band (285–322 °C) now
  // owns 0.50–0.90 of the ramp, so cold leg reads GREEN, hot leg ORANGE-RED (~0.29 apart —
  // two full hue steps), and only pressurizer saturation (345 °C) reaches deep red.
  var OP_LO = 200, OP_KNEE = 0.28;    // ≤200 °C: shutdown/cold band, compressed (blue→teal)
  var RCS_LO = 285, RCS_KNEE = 0.50;  // 200–285 °C: heatup approach band (teal→green)
  var RCS_HI = 322, RCS_HI_T = 0.90;  // 285–322 °C: the at-power leg band — most of the ramp
  function rampT(tempC) {
    if (tempC <= OP_LO) return clamp01((tempC - TEMP_MIN_C) / (OP_LO - TEMP_MIN_C)) * OP_KNEE;
    if (tempC <= RCS_LO) return OP_KNEE + (tempC - OP_LO) / (RCS_LO - OP_LO) * (RCS_KNEE - OP_KNEE);
    if (tempC <= RCS_HI) return RCS_KNEE + (tempC - RCS_LO) / (RCS_HI - RCS_LO) * (RCS_HI_T - RCS_KNEE);
    return RCS_HI_T + clamp01((tempC - RCS_HI) / (WATER_MAX_C - RCS_HI)) * (1 - RCS_HI_T);
  }
  var STEAM_RAMP = [
    [0.00, [0x5a, 0x64, 0x6b]],  // medium-dark grey  (cooler steam)
    [1.00, [0xd8, 0xde, 0xe2]]   // medium/light grey (hotter steam)
  ];
  /* QUIETER ON THE BOARD OF 1.12 (owner's playtest, 2026-12-26: "The plant seems busy. Maybe we should subdue the colors slightly so that real warnings show up better?"): the water and steam colours
   * with 18 % less colour and 5 % less light. In the table, once, not with a CSS filter over the plant: that is drawn again at every paint, slow where the browser has no graphics card.
   * The classic board keeps its own. */
  function quiet(c) { var m = 0.213 * c[0] + 0.715 * c[1] + 0.072 * c[2]; return c.map(function (v) { return (m + (v - m) * 0.82) * 0.95; }); }
  if (!((window.RD || {}).BoardChoice && (window.RD || {}).BoardChoice.classic)) [WATER_RAMP, STEAM_RAMP].forEach(function (R) { R.forEach(function (p) { p[1] = quiet(p[1]); }); });
  function clamp01(t) { return t < 0 ? 0 : t > 1 ? 1 : t; }
  function hex2(n) { n = Math.max(0, Math.min(255, Math.round(n))); return (n < 16 ? '0' : '') + n.toString(16); }
  function toHex(a) { return '#' + hex2(a[0]) + hex2(a[1]) + hex2(a[2]); }
  function mix3(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function sampleRamp(ramp, t) {
    t = clamp01(t);
    for (var i = 0; i < ramp.length - 1; i++) {
      var p0 = ramp[i], p1 = ramp[i + 1];
      if (t <= p1[0]) { var span = (p1[0] - p0[0]) || 1; return mix3(p0[1], p1[1], (t - p0[0]) / span); }
    }
    return ramp[ramp.length - 1][1];
  }
  // Map a phase + temperature (deg C) to { bore, flow } (+ empty flag).
  //   bore = static fill inside the pipe;  flow = the moving dashed line.
  //
  // THE DASH IS THE DARKER OF THE TWO *(OWNER DIRECTIVE, 2026-08-04: "invert the colors on
  // the pipes so the darker color is the dashes showing water movement.")*, #350 item 20.
  // It used to be the other way round — a near-black bore with a bright dash — which read as
  // an empty pipe with something glowing inside it rather than as a full pipe with fluid
  // moving through it. Inverted, the BORE carries the temperature colour at full strength
  // (so a hot leg reads hot across its whole width, not along a 42 %-wide stripe) and the
  // dash is the same hue darkened, i.e. the shadow of the fluid moving in it.
  //
  // The dash mix is 0.55 toward black where the old bore mix was 0.74: 0.74 against a
  // full-strength bore is nearly invisible at the cold end of the ramp, where the bore is
  // already dark. 0.55 keeps the dash readable at every temperature in the ramp.
  // Item 12 — the reactor's cold-side downcomer dashes — falls out of this: the vessel's
  // internal flow arrows take their colour from the same function, so they now match the
  // darker colour of the pipe they continue.
  var DASH_MIX = 0.55;
  function phaseTempColor(phase, tempC) {
    if (phase === 'empty') return { bore: '#101a22', flow: '#101a22', empty: true, phase: 'empty', temp: tempC };
    var t = rampT(tempC);
    if (phase === 'steam') {
      var s = steamRGB();
      return { bore: toHex(s), flow: toHex(mix3(s, [0x10, 0x17, 0x1d], DASH_MIX)), phase: 'steam', temp: tempC };
    }
    var w = waterRGB(tempC);
    return { bore: toHex(w), flow: toHex(mix3(w, [0x06, 0x0a, 0x0e], DASH_MIX)), phase: 'water', temp: tempC };
  }

  // THE THREE STANDARD PIPE SIZES (bore diameter, canvas px). Every connection stub
  // and every inter-component run must use one of these -- no custom diameters.
  // STUB_LEN is the fixed stub length per size (base to flange face, canvas px).
  var SIZES = { small: 4, medium: 8, large: 12 };
  var STUB_LEN = { small: 20, medium: 26, large: 32 };

  // Dash period is fixed (10+15=25) so the shared clock loops seamlessly at every
  // diameter; only the flow-line THICKNESS scales with d.
  //
  // THE DASHES ARE DRIVEN BY ONE JS CLOCK AT ~24 Hz, NOT BY CSS ANIMATIONS (2026-08-31 bug
  // report: "indications and drawing boxes were flickering under high system load", 4.7 fps).
  // `stroke-dashoffset` is not compositable, so a CSS animation of it repaints the stroke at
  // the display rate — MEASURED over 15 s of the shipped board: 28,765 Paint events and 8.9 s
  // of raster with the animations on, 9,429 and 3.8 s with them off. ~100 strokes each
  // invalidating at 60 Hz was most of the board's browser-side cost, and on a loaded machine
  // it is what starved the app's own rAF down to 4.7 fps. One ticker that writes every
  // stroke's offset in a single rAF-aligned batch cuts the invalidation rate (60 → 24 Hz;
  // first shipped at 12 Hz and raised same day — OWNER, 2026-08-31: "The 12hz may be too
  // slow. It looks choppy.") and keeps
  // every element on the same instant of the shared clock — the #233 world-grid alignment
  // this file exists to preserve (per-element CSS pause/resume actually BROKE that grid: a
  // resumed element kept its private elapsed time and rejoined out of phase; the shared
  // clock cannot).
  //
  // Element contract (set by pipe()/setFlowSpeed here and by comp_reactor_vessel's
  // flowLine): `data-dash-cyc` seconds per period, `data-dash-t` the drawn world phase 0..1,
  // `data-dash-dir` the drawn direction, `data-dash-sign` the EFFECTIVE direction (differs
  // from drawn when setFlowSpeed reversed the line). `style.animationPlayState === 'paused'`
  // still means "hold" — pwr_board writes it and pipeFlowState() reads it back — and the
  // board-wide `.bd-frozen` freeze holds the whole clock.
  var FLOW_FPS = 24;
  var flowClockMs = 0, flowLastMs = 0, flowTimer = 0, flowRafPend = false;

  /* ---- EVERY OTHER ANIMATION ON THE PAGE RIDES THE SAME CLOCK (2026-08-31) ----------------
   * ONE RUNNING CSS ANIMATION ANYWHERE COSTS THE WHOLE 60 Hz FRAME LOOP, so converting the
   * dashes alone bought almost nothing. MEASURED, 15 s traces, main-thread RunTask against a
   * 21.0 s baseline: kill the bubbles 18.6, the spins 20.9, the sprays/puffs/plumes 19.5 —
   * 4.0 s of savings between them — but kill ALL of them together and it is 12.6 s. The
   * per-element cost is small; the fixed per-frame cost (style, layerize, commit) is what
   * dominates, and it is paid at the display rate for as long as ANY animation runs.
   *
   * ALIGNING THE STEP EDGES DOES NOT WORK, and it was the cheaper idea: quantizing every
   * animation's duration AND delay onto one 1/24 s grid so they all step together measured
   * 20.7 s against 21.0 — nothing. Blink commits a frame for a running CSS animation whether
   * or not the computed value changed. The animation has to actually STOP.
   *
   * SO: pause them and SEEK them. `document.getAnimations()` hands back the live CSSAnimation
   * objects for the CSS this board already declares — pausing each one and advancing its
   * `currentTime` here reproduces the motion exactly, at this clock's rate, with no keyframe
   * rewritten and no component file touched. It also covers animations added later for free.
   * (The steps() quantization this replaces was reverted to `linear` in the same change: the
   * clock IS the sample rate now, and a second quantization at a near-but-not-equal rate
   * beats against it.)
   *
   * THREE THINGS IT DELIBERATELY DOES NOT TOUCH: CSSTransition (short, one-shot, and
   * pausing them would strand a half-finished level move), anything whose INLINE
   * animation-play-state says paused (the house "hold" flag), and anything inside a frozen
   * board stage — the board freezes, the alarm flash and the clock pulse do NOT, and they
   * are page-level. Advancing by DELTA rather than to an absolute time is what lets a
   * frozen element hold and then resume in its own phase.
   *
   * THE FIRST EXCLUSION WAS THE FRAME PRODUCER, AND THAT IS THE RULE THIS BLOCK NOW CARRIES
   * (#613 wave 3, 2026-09-04):
   *
   *   A CSS TRANSITION MAY EXIST ONLY ON A PROPERTY THAT CHANGES ON A DISCRETE EVENT.
   *   NEVER ON A VALUE REWRITTEN EVERY BROADCAST.
   *
   * "Short, one-shot" above was true of a valve rotating open. It was NOT true of the level
   * rects, surface lines, level markers, rod groups and the valve needle, whose values are
   * rewritten on EVERY broadcast: a 150 ms transition restarted every ~100 ms never finishes,
   * so those elements were never idle and the compositor drew at the display rate for ever.
   * MEASURED on a settled board at 10x, `tools/perf_trace.js`: 6-7 running CSSTransitions at
   * every one of five sampled instants and ZERO running keyframe animations (this loop had
   * paused all ~90 of them, exactly as designed) — 870 compositor draws per 15 s, i.e. 60 Hz,
   * against ~300 app paints. Knob `notransition` (`* {transition:none !important}`) cut that to
   * 337 frames (-61 %), compositor busy -32 %, GPU busy -25 %; knob `nolevels`, restricted to
   * just the broadcast-rewritten set, got 339 — the level indicators were the WHOLE win, and
   * the one-shot transitions that remain (valve rotation, stroke/fill colour, the PORV plug)
   * cost nothing measurable. With them gone the compositor draws ~1.03 times per app paint.
   *
   * GATED by `test/verify_e2e_ui.js`'s "css transitions" check, which runs the plant at 10x and
   * samples `document.getAnimations()` ten times: it fails if a running CSSTransition ever
   * targets a rect/line/g inside `.pwr-board-stage` on height/y/transform. Restore one of those
   * declarations and it goes red — so this rule is enforced, not just written down. */
  /* THE ALARM FLASHES ARE NOT DECORATION AND ARE NOT ADVANCED HERE (owner 2026-12-15: "Some of the gauge flicker went
   * away when I acknowledged the alarms."). Paused and stepped from the paint, their phases aliased to the app's paint
   * rate (4.6/s on his machine: 104 ms .. >1 s, blinks skipped). Left running they are opacity animations on their own
   * layer (ui/shell.css), which the compositor keeps on the wall clock. Keyed on the keyframe name. */
  /* bdActuatedFlash (protection latch) and bdMsgFlash (board message) joined 2026-12-15 (critic): opacity too, so the
   * compositor runs them. They sit on the board, so a FROZEN board still holds them (syncFlash), as before. */
  /* sbdTripFlash (the Simplified PWR's REACTOR TRIP button) joined 2026-12-17: the owner's "strobing ... sometimes without
   * alarms" -- stepped from the paint it took 7 phases in 6 s. Opacity now, on the overlay (pwr_simple_board.css). */
  var ALARM_FLASH = { alarmCritFlash: 1, 'gauge-alarm-flash': 1, bdActuatedFlash: 1, bdMsgFlash: 1, sbdTripFlash: 1, arcTripFlash: 1 };   /* arcTripFlash: the arcade board's trip button (pwr_arcade_board.css) */
  /* ONE FLASHER: every alarm flash runs, anchored to the document timeline's origin, so all of them blink together
   * and a tile re-parented by the alarm layout (which restarts its CSS animation: layoutAlarms moves every tile through
   * a probe column) picks the common phase back up instead of restarting at "off". Measured before: one tile's flash
   * restarted 3 times in 10 s. A real annunciator panel has one flasher too. */
  function syncFlash(a, frozen) {
    var el = a.effect && a.effect.target;
    if (el && el.style && el.style.animationPlayState === 'paused') return;
    try {
      if (frozen && el && frozen.contains(el)) { if (a.playState === 'running') a.pause(); return; }
      if (a.playState === 'paused') a.play();
      if (a.startTime !== 0) a.startTime = 0;
    } catch (e) {}
  }
  function syncAlarmFlashes() {
    if (!document.getAnimations) return;
    var list; try { list = document.getAnimations(); } catch (e) { return; }
    var frozen = document.querySelector('.pwr-board-stage.bd-frozen');
    for (var i = 0; i < list.length; i++) if (ALARM_FLASH[list[i].animationName]) syncFlash(list[i], frozen);
  }
  var animPrevMs = 0, STEP_MAX_FRAC = 0.4, PAINT_STEP_FRAC = 0.25;   /* < 0.5, where direction is lost; 0.4 binds a full-speed RCP only past 23 ms paints (0.3 bound at 17.5 ms: a 60 Hz machine with jitter) */
  /* PAINT MODE: A QUARTER OF A REPEAT PER PAINT, FOR EVERY PERIODIC MOTION (owner 2026-12-18, SwiftShader: "Still getting
   * flickering on some elements after playing for a few minutes."). 0.4 still blinked, and only the rotors were capped:
   * MEASURED, software GL + CPU x6 at 2236x1289, A-B-A blinks per region over ~117 screencast frames (300-350 ms paints,
   * longer as the strip chart fills, hence "after a few minutes"): feed pump 6868 -> 1658, RCP 5237 -> 1056, condensate
   * pump 3784 -> 625, the vessel's flow lines 9682 -> 1098. Uncapped, the generator scroll stepped 1.38 cycles per paint,
   * the 0.5 s ADV jet and the 0.9 s PORV vent close to half, the flow dashes (no cap at all) 0.37+ of a dash. So in paint
   * mode a rotor steps at most PAINT_STEP_FRAC of its visual repeat, any other LOOPING animation at most PAINT_STEP_FRAC of
   * its cycle (one-shot fades keep real time), and advanceClock caps each flow system's dash phase the same way (paint mode only): such a
   * machine shows the motion slower than plant speed instead of strobing. Clock mode keeps STEP_MAX_FRAC, and at its
   * 24 Hz a dash at the top speed steps 0.16, under the cap: no change on a fast machine. Gate: verify_paint_strobe.js. */
  /* One step's advance for an element: real time x `__animRate`, capped to a fraction of its visual repeat (`__animSym`)
   * or, in paint mode, of a looping cycle. Shared by the CSS-animation path and the inline pose path below. */
  function stepAdv(el, dt, dur, loop, paint) {
    /* `__animRate` (2026-12-11): a rotor or a plume that changes speed sets this instead of rewriting its
     * animation-duration. Progress is currentTime / duration, so a new duration moves the art to an unrelated point
     * in its cycle; MEASURED on a full-power trip, 193 such jumps on the feed pump's impeller alone. */
    /* NO STEP LONGER THAN A FRACTION OF WHAT THE EYE SEES REPEAT (strobe probe 2026-12-17). A step of a whole visual
     * period or more is a wagon wheel: a 6-vane impeller at 0.35 s/rev stepped every 217 ms (the owner's paint rate)
     * turns 223 deg = 43 deg mod 60 per paint, a turbine blade row at 0.2 s/period moves 1.08 periods -- random-looking
     * on/off, the "flashing". `__animSym` = how many times the art repeats per keyframe cycle (impeller: 6). Capped, a
     * fast rotor turns slower than its plant speed on a slow machine instead of strobing. */
    var adv = dt * ((el && el.__animRate) || 1);
    /* OPT-IN: only art that declares its repeat (`__animSym`) is capped; one-shot fades and the refused flash keep real time */
    var per = el && el.__animSym ? dur / el.__animSym : 0, f = paint ? PAINT_STEP_FRAC : STEP_MAX_FRAC;
    if (per > 0 && adv > f * per) adv = f * per;
    else if (!per && paint && loop && adv > PAINT_STEP_FRAC * dur) adv = PAINT_STEP_FRAC * dur;
    return adv;
  }
  function tickAnimations(now) {
    if (!document.getAnimations) return;
    var dt = animPrevMs ? now - animPrevMs : 0;
    animPrevMs = now;
    if (!(dt > 0)) return;
    var frozen = document.querySelector('.pwr-board-stage.bd-frozen');
    var paint = flowMode === 'paint';
    if (paint) { inlStats.ticks++; inlRelease(frozen); } else if (inlEls.size) inlReleaseAll();
    var list;
    try { list = document.getAnimations(); } catch (e) { return; }
    // Read every animation, THEN write: a read after a write makes the browser recompute styles, once per animation.
    var todo = [], other = new Set(), loops = new Map();
    if (paint) for (var j = 0; j < list.length; j++) {   // elements that also run a one-shot, a flash or a transition, or two loops
      var bj = list[j], itj = 1, tj = bj.effect && bj.effect.target; try { itj = bj.effect.getTiming().iterations; } catch (e) {}
      if (!tj) continue;
      if (itj !== Infinity || ALARM_FLASH[bj.animationName] || (bj.constructor && bj.constructor.name === 'CSSTransition')) other.add(tj);
      else if (loops.has(tj)) other.add(tj); else loops.set(tj, 1);
    }
    for (var i = 0; i < list.length; i++) {
      var a = list[i];
      var cn = a.constructor && a.constructor.name;
      if (cn === 'CSSTransition') continue;
      if (ALARM_FLASH[a.animationName]) { syncFlash(a, frozen); continue; }
      var st = a.playState;
      if (st === 'finished' || st === 'idle') continue;
      var dur = 0, loop = false, delay = 0, dir = 'normal';
      try { var tm = a.effect.getTiming(); dur = +tm.duration || 0; loop = tm.iterations === Infinity; delay = +tm.delay || 0; dir = tm.direction || 'normal'; } catch (e) {}
      var tg = a.effect && a.effect.target, t = a.currentTime || 0;
      // a loop released from the pose path resumes where the pose left it, not at the restarted animation's 0
      if (tg && tg.__rdInl && tg.__rdInl.name === a.animationName && tg.__rdInl.t[a.animationName] != null) t = tg.__rdInl.t[a.animationName];
      var inl = paint && !inlOff && loop && dur > 0 && tg && tg.classList && !other.has(tg) && inlEligible(a);
      todo.push({ a: a, el: tg, running: st === 'running', t: t, dur: dur, loop: loop, delay: delay, dir: dir, inl: inl,
        key: inl ? inlKey(tg, a, dur) : null });   // key read here, while styles are clean: no extra style pass
    }
    var fresh = [], still = wantsStill();   // reduced motion: the flow drawn by CSS (SG tubes, core, valves) stands with the pipes
    todo.forEach(function (r) {
      var a = r.a, el = r.el;
      if (r.running) { try { a.pause(); } catch (e) { return; } }
      var held = el && el.style && el.style.animationPlayState === 'paused';
      var adv = (frozen && el && frozen.contains(el)) || held || (still && a.animationName === 'flowmove') || (still && a.animationName === 'flowstreak') ? 0 : stepAdv(el, dt, r.dur, r.loop, paint);
      if (r.inl) { r.t1 = r.t + adv; fresh.push(r); return; }
      if (adv) { try { a.currentTime = r.t + adv; } catch (e) {} }
    });
    if (paint) inlFreeze(fresh, frozen, dt);
  }

  /* PAINT MODE DRAWS THE PROMOTING LOOPS FROM INLINE STYLE, NOT FROM A LIVE ANIMATION (owner 2026-12-18, SwiftShader: "the
   * readout disappears for a fraction of a second and reappears ... a small number of readouts or ... almost all of them ...
   * worse the longer I go and also the more calculations"). A CSS animation of transform or opacity promotes its element to
   * its own compositor layer while it is CURRENT -- paused and seeked from here included -- and everything painted above it
   * is promoted too. MEASURED, software GL, 2236x1289, paint mode, PWR2 at 60x: 107 drawing layers, 6.55 Mpx (61
   * animation, 40 "overlaps other composited content"); with the board's animations off, 3 layers, 3.28 Mpx. Under a tight
   * GPU tile budget (--force-gpu-mem-available-mb=64) the compositor drew 34-42 of every ~50 frames with missing tiles (up
   * to 67): readouts and the six vital panels went blank for a frame or more. Removing any one group is not enough
   * (MEASURED: bubbles + vents + plumes off, 50 layers, 40/55 frames short; the 10 rotor/blade loops alone hold 35 overlap
   * layers up), so every promoting loop goes.
   * HOW, CHEAPLY (critic 2026-12-18: the first form re-created every animation and re-read its style each paint, paintTick
   * x5): the first time a loop is seen, its pose is sampled at POSE_N points of one cycle (one style pass per point, for
   * all new loops together), then the element carries INL_CLASS (`animation-name: none !important`) and each paint
   * writes the interpolated pose as inline style from a stored time -- no animation object, no style read. A component
   * that touches the element (inline style or class attribute) releases it: the CSS animation comes back that paint, at
   * the stored time, and is re-frozen (re-sampled only if its key -- name, duration, custom properties -- changed). Every
   * INL_REFRESH paints each is released and re-checked (a rolling slice), for a change made on an ancestor. Loops on stroke-dashoffset do
   * not promote and keep their seek; an element that also runs a one-shot, a flash or a second loop is left animated.
   * Clock mode is untouched. */
  var INL_CLASS = 'rd-anim-inl', inlEls = new Set(), inlStyled = false, inlCycle = 0, POSE_N = 32, INL_REFRESH = 64, inlIx = 0, inlGlobal = {};
  var INL_SKIP = { offset: 1, easing: 1, composite: 1, computedOffset: 1 };
  function kebab(k) { return k.charAt(0) === '-' ? k : k.replace(/[A-Z]/g, function (c) { return '-' + c.toLowerCase(); }); }
  var INL_PROMOTES = { transform: 1, opacity: 1, filter: 1, translate: 1, rotate: 1, scale: 1 }, inlMeta = {};
  function inlMetaOf(a) {
    var nm = a.animationName, m = inlMeta[nm];
    if (m) return m;
    m = { ok: false, props: [], vars: [] };
    try {
      a.effect.getKeyframes().forEach(function (k) {
        for (var key in k) {
          if (INL_SKIP[key]) continue;
          var p = kebab(key);
          if (INL_PROMOTES[p]) m.ok = true;
          if (m.props.indexOf(p) < 0) m.props.push(p);
          String(k[key]).replace(/var\((--[\w-]+)/g, function (_, v) { if (m.vars.indexOf(v) < 0) m.vars.push(v); return _; });
          if (/%|\d(em|rem|vw|vh)\b/.test(String(k[key]))) m.relative = true;   // depends on the element's own size: no sharing
        }
      });
    } catch (e) {}
    return (inlMeta[nm] = m);
  }
  function inlEligible(a) { return inlMetaOf(a).ok; }
  /* The poses are indexed by fraction of a cycle, so a new duration (a pump changing speed by rewriting `animation`) is
   * the same poses stretched in time: the key is the keyframes' name alone, and only a change of keyframes re-samples. */
  // + the timing function (critic L-G): the same keyframes eased differently are different poses
  function inlKey(el, a, dur) { var tf = ''; try { tf = getComputedStyle(el).animationTimingFunction; } catch (e) {} return a.animationName + '|' + tf; }
  /* The element's own custom properties (`--sg-rise`, `--pzr-rise`: the distance to the water line) shape the pose. The
   * components rewrite them every render with level noise (MEASURED: 20 of 98 loops a paint, 0.1 px steps), so a change
   * under INL_VAR_TOL px neither releases nor re-samples; a real level change does both. */
  var INL_VAR_TOL = 3;
  function inlVars(el) {
    var v = {}, s = el.style;
    for (var i = 0; i < s.length; i++) if (s[i].charAt(0) === '-' && s[i].charAt(1) === '-') v[s[i]] = parseFloat(s.getPropertyValue(s[i]));
    return v;
  }
  // what the component owns: class plus inline style other than custom properties and the props this path writes
  function inlSig(el, props) {
    var s = el.style, out = el.getAttribute('class') + '|';
    for (var i = 0; i < s.length; i++) { var n = s[i]; if ((n.charAt(0) === '-' && n.charAt(1) === '-') || props.indexOf(n) >= 0) continue; out += n + ':' + s.getPropertyValue(n) + ';'; }
    return out;
  }
  /* Touches are found by a MutationObserver, not by re-serialising 98 style attributes a paint (MEASURED: that was the
   * largest single cost, 63 of 294 ms of paintTick). Our own writes are discarded at the end of each freeze. */
  /* The callback must keep what it is handed: a delivered record is gone from takeRecords() (the first form used a no-op
   * callback and saw 0 touches -- the 64-paint re-check was doing all the releasing; caught by the stopped-pump check). */
  var inlTouched = new Set();
  var inlMO = typeof MutationObserver === 'function' ? new MutationObserver(function (recs) { recs.forEach(function (m) { inlTouched.add(m.target); }); }) : null;
  function inlVarsMoved(el, st) {
    if (st.slopes) return false;   // follows its custom property through the slopes
    var now = inlVars(el), k;
    for (k in now) if (!(k in st.vars) || !(Math.abs(now[k] - st.vars[k]) <= INL_VAR_TOL)) return true;
    for (k in st.vars) if (!(k in now)) return true;
    return false;
  }
  /* ELEMENTS BORN BETWEEN PAINTS (L-C, 2026-12-18). A component that rebuilds (comp_pressurizer's bubble field when the
   * heater power changes the count) appends live animations after this paint's freeze: MEASURED, 2 pzrBubbleRise held
   * layers (14 drawing layers) until the next paint. They are adopted in the observer's microtask, before the frame. */
  var inlAddMO = null;
  function inlAdopt(recs) {
    if (flowMode !== 'paint' || inlOff) return;
    var lists = [];
    recs.forEach(function (m) {
      for (var i = 0; i < m.addedNodes.length; i++) {
        var n = m.addedNodes[i];
        if (n.nodeType !== 1 || !n.getAnimations) continue;
        try { lists.push(n.getAnimations({ subtree: true })); } catch (e) { continue; }
      }
    });
    inlAdoptLists(lists);
  }
  /* LOOPS BORN IN THE PAINT ITSELF (critic 2026-12-23). The render that follows paintTick starts a motion on a part already there (a pump
   * spins up, a relief lifts), and it ran live until the next paint. MEASURED, software drawing at 2391x1293 after a loss of the grid: 2
   * layers became 33 to 36 for one paint at 4.2 s (relief tank spray), 14.4 s (atmospheric dump) and 19.8 s (coolant pump). The app calls
   * this after its render. Gate: verify_paint_strobe. */
  function paintSettle() {
    if (flowMode !== 'paint' || inlOff || !document.getAnimations) return;
    try { inlSheet(); inlAdoptLists([document.getAnimations()]); } catch (e) { /* motion only */ }
  }
  function inlAdoptLists(lists) {
    var rows = [], frozenStage = document.querySelector('.pwr-board-stage.bd-frozen');
    lists.forEach(function (list) {
      var per = new Map();
      list.forEach(function (a) { var t = a.effect && a.effect.target; if (t) per.set(t, (per.get(t) || []).concat([a])); });
      per.forEach(function (as, el) {
        if (as.length !== 1 || !el.classList || el.classList.contains(INL_CLASS)) return;
        var a = as[0], tm; try { tm = a.effect.getTiming(); } catch (e) { return; }
        if (tm.iterations !== Infinity || ALARM_FLASH[a.animationName] || a.constructor.name === 'CSSTransition' || !inlEligible(a) || !(+tm.duration > 0)) return;
        try { a.pause(); } catch (e) { return; }
        var t = a.currentTime || 0;
        rows.push({ a: a, el: el, t: t, t1: t, dur: +tm.duration, delay: +tm.delay || 0, dir: tm.direction || 'normal', loop: true, inl: true, key: inlKey(el, a, +tm.duration) });
      });
    });
    if (rows.length) { inlStats.adopted = (inlStats.adopted || 0) + rows.length; inlFreeze(rows, frozenStage, 0); }
  }
  function inlSheet() {
    if (!inlAddMO && typeof MutationObserver === 'function') {
      var stage = document.querySelector('.pwr-board-stage');
      if (stage) { inlAddMO = new MutationObserver(inlAdopt); inlAddMO.observe(stage, { childList: true, subtree: true }); }
    }
    if (inlStyled) return;
    inlStyled = true;
    var css = document.createElement('style');
    css.textContent = '.' + INL_CLASS + '{animation-name:none!important}';
    (document.head || document.documentElement).appendChild(css);
  }
  var inlNorm = document.createElement('div'), inlOff = false;
  var inlStats = { sampled: 0, passes: 0, released: 0, ticks: 0, touched: 0, why: [] };
  function inlLetGo(el) { inlStats.released++; el.classList.remove(INL_CLASS); if (el.__rdInl) el.__rdInl.live = false; }
  // Release what a component touched (or everything, every INL_REFRESH paints); the rest stay posed with no style work.
  function inlRelease(frozen) {
    inlSheet();
    var slot = ++inlCycle % INL_REFRESH, touched = new Set(), all = false;
    if (inlMO) { inlMO.takeRecords().forEach(function (m) { inlTouched.add(m.target); }); touched = inlTouched; inlTouched = new Set(); } else all = true;
    inlEls.forEach(function (el) {
      var st = el.__rdInl;
      if (!el.isConnected || !st) { inlEls.delete(el); return; }
      if (frozen && frozen.contains(el)) return;   // a frozen board keeps the pose it was drawn in
      /* the safety re-check rolls: each loop once every INL_REFRESH paints, a slice a paint -- a release-all in one paint was
       * a 13 ms spike at CPU x6, the p95 of a 6 s window */
      if (all || (el.__rdInlIx == null ? (el.__rdInlIx = inlIx++) : el.__rdInlIx) % INL_REFRESH === slot) inlLetGo(el);
      else if (touched.has(el)) {
        var sg = inlSig(el, st.props);
        if (sg !== st.sig) { inlStats.touched++; if (inlStats.why.length < 12) inlStats.why.push(st.name + ' :: ' + st.sig + ' -> ' + sg); inlLetGo(el); }
        else if (inlVarsMoved(el, st)) { inlStats.touched++; st.poses = null; inlLetGo(el); }
      }
    });
  }
  function inlReleaseAll() { inlEls.forEach(function (el) { inlLetGo(el); inlRestoreEl(el); }); inlEls.clear(); if (inlMO) inlMO.disconnect(); }
  function inlRestoreEl(el) {
    var st = el.__rdInl;
    /* only what is still ours: a value the component wrote since is left alone (critic L-B) */
    if (st && st.saved) Object.keys(st.saved).forEach(function (p) {
      inlNorm.style.setProperty(p, st.wrote[p]);   // what we wrote, as the browser serialises it
      if (el.style.getPropertyValue(p) === inlNorm.style.getPropertyValue(p)) el.style.setProperty(p, st.saved[p]);
    });
    // the sampled poses outlive the release: a pump that restarts, or a loop re-frozen after a mode switch, is not re-sampled
    el.__rdInlCache = st && st.poses ? { key: st.key, poses: st.poses, vars: st.vars, slopes: st.slopes, vname: st.vname } : null;
    el.__rdInl = null;
  }
  function inlNums(v) { var n = []; var tpl = String(v).replace(/-?[\d.]+(?:e-?\d+)?/g, function (x) { n.push(+x); return '#'; }); return { tpl: tpl, n: n }; }
  function inlSample(rows) {
    // all new loops together: one style pass per sample point
    function pass(list, out) {
      for (var k = 0; k <= POSE_N; k++) {
        /* whole cycles on (an even number, for an alternating loop), so the time is never negative: a negative delay sampled at a
         * negative time gives no pose at all, and the art stood unanimated for that share of its cycle (pump bubbles, 2026-12-22) */
        list.forEach(function (r) { try { r.a.currentTime = r.delay + r.dur * (Math.min(k / POSE_N, 1 - 1e-6) + 2 * Math.ceil(Math.max(0, -r.delay) / r.dur)); } catch (e) {} });
        list.forEach(function (r) {
          var cs = getComputedStyle(r.el), props = inlMetaOf(r.a).props;
          r[out].push(props.map(function (p) { return inlNums(cs.getPropertyValue(p)); }));
        });
      }
    }
    rows.forEach(function (r) { r.poses = []; r.vars = inlVars(r.el); r.vname = null; });
    pass(rows, 'poses');
    /* A loop shaped by ONE custom property (the bubbles' rise to the water line) is sampled a second time at another value
     * of it, and each number gets a slope: the pose follows the level with no re-sample (MEASURED: re-sampling on a 3 px
     * move was 5 passes in 8 s at 60x, ~10 ms paints at CPU x6). */
    var lin = rows.filter(function (r) { var ks = Object.keys(r.vars); if (ks.length !== 1) return false; r.vname = ks[0]; return isFinite(r.vars[r.vname]); });
    lin.forEach(function (r) { r.raw = r.el.style.getPropertyValue(r.vname); r.v2 = r.vars[r.vname] ? r.vars[r.vname] * 1.5 : 100; r.el.style.setProperty(r.vname, String(r.raw).replace(/-?[\d.]+/, String(r.v2))); r.poses2 = []; });
    if (lin.length) pass(lin, 'poses2');
    lin.forEach(function (r) {
      r.el.style.setProperty(r.vname, r.raw);
      var dv = r.v2 - r.vars[r.vname];
      r.slopes = r.poses.map(function (row, k) { return row.map(function (a, i) { var b = r.poses2[k][i]; return a.tpl === b.tpl && a.n.length === b.n.length ? a.n.map(function (x, j) { return (b.n[j] - x) / dv; }) : null; }); });
    });
  }
  function inlShift(a, sl, dv) { return { tpl: a.tpl, n: a.n.map(function (x, j) { return x + sl[j] * dv; }) }; }
  function inlPose(st, el) {
    var dur = st.dur[st.name], x = (st.t[st.name] - st.delay) / dur, it = Math.floor(x), f = x - it;
    if (st.dir === 'reverse' || (st.dir === 'alternate' && (it & 1)) || (st.dir === 'alternate-reverse' && !(it & 1))) f = 1 - f;
    var u = f * POSE_N, k = Math.min(POSE_N - 1, Math.floor(u)), w = u - k, A = st.poses[k], B = st.poses[k + 1];
    var dv = st.slopes ? parseFloat(el.style.getPropertyValue(st.vname)) - st.vars[st.vname] : 0;
    if (!isFinite(dv)) dv = 0;
    return st.props.map(function (p, i) {
      var a = A[i], b = B[i];
      if (dv && st.slopes[k][i] && st.slopes[k + 1][i]) { a = inlShift(a, st.slopes[k][i], dv); b = inlShift(b, st.slopes[k + 1][i], dv); }
      if (a.tpl !== b.tpl || a.n.length !== b.n.length) return inlStr(w < 0.5 ? a : b, null, 0);
      return inlStr(a, b, w);
    });
  }
  function inlStr(a, b, w) { var i = 0; return a.tpl.replace(/#/g, function () { var v = b ? a.n[i] + (b.n[i] - a.n[i]) * w : a.n[i]; i++; return String(Math.round(v * 1e4) / 1e4); }); }
  function inlFreeze(fresh, frozen, dt) {
    var need = fresh.filter(function (r) {
      var st = r.el.__rdInl || r.el.__rdInlCache;
      /* A component that rebuilds its elements (comp_pressurizer re-creates its bubbles: MEASURED, the only re-sample left
       * in the gate's windows, 1-26 new pzrBubbleRise at a time) gets the poses of the same keyframes already sampled:
       * absolute keyframes plus one custom property followed by slope are the same for every element. */
      if (!st) { var g = inlGlobal[r.key], vk = Object.keys(inlVars(r.el)); if (g && !inlMetaOf(r.a).relative && (g.vname ? vk.length === 1 && vk[0] === g.vname : !vk.length)) st = g; }
      if (st && st.key === r.key && st.poses && !inlVarsMoved(r.el, st)) { if (!r.el.__rdInl) { r.poses = st.poses; r.vars = st.vars; r.slopes = st.slopes; r.vname = st.vname; } return false; }
      if (st && st === inlGlobal[r.key] && st.slopes) { r.poses = st.poses; r.vars = st.vars; r.slopes = st.slopes; r.vname = st.vname; return false; }
      return true;
    });
    if (need.length) { inlSample(need); need.forEach(function (r) { if (!inlMetaOf(r.a).relative && (r.slopes || !Object.keys(r.vars).length)) inlGlobal[r.key] = { key: r.key, poses: r.poses, vars: r.vars, slopes: r.slopes, vname: r.vname }; }); inlStats.sampled += need.length; inlStats.passes++; if (inlStats.why.length < 12) inlStats.why.push('sampled ' + need.length + ': ' + need.slice(0, 4).map(function (r) { return r.a.animationName + (r.el.__rdInlCache ? ' (cached, other key)' : ' (new element)'); }).join(', ')); }
    var seen = new Set();
    fresh.forEach(function (r) {
      var el = r.el, nm = r.a.animationName, st = el.__rdInl;
      if (!st || st.name !== nm) st = el.__rdInl = { t: {}, dur: {}, saved: {}, wrote: {}, last: {} };
      if (r.poses) { st.poses = r.poses; st.key = r.key; st.vars = r.vars || inlVars(el); st.slopes = r.slopes || null; st.vname = r.vname || null; }
      st.name = nm; st.props = inlMetaOf(r.a).props; st.delay = r.delay; st.dir = r.dir;
      st.t[nm] = r.t1; st.dur[nm] = r.dur; st.live = true; st.last = {};
      el.classList.add(INL_CLASS);
      if (inlMO && !inlEls.has(el)) inlMO.observe(el, { attributes: true, attributeFilter: ['style', 'class'] });
      inlEls.add(el); seen.add(el);
    });
    inlEls.forEach(function (el) {
      var st = el.__rdInl;
      if (!st) { inlEls.delete(el); return; }
      if (!st.live) { inlRestoreEl(el); inlEls.delete(el); return; }   // released and no longer a promoting loop
      if (frozen && frozen.contains(el)) return;
      if (!seen.has(el)) {
        var held = el.style.animationPlayState === 'paused';
        if (!held) st.t[st.name] += stepAdv(el, dt, st.dur[st.name], true, true);
      }
      var vals = inlPose(st, el);
      st.props.forEach(function (p, i) {
        if (st.last[p] === vals[i]) return;
        if (!(p in st.saved)) st.saved[p] = el.style.getPropertyValue(p);
        el.style.setProperty(p, vals[i]); st.last[p] = vals[i]; st.wrote[p] = vals[i];
      });
      if (seen.has(el)) st.sig = inlSig(el, st.props);
    });
    if (inlMO) inlMO.takeRecords();   // our own writes, taken in the same task so the callback never sees them
  }

  /* THE DECORATIVE CLOCK YIELDS WHEN THE FRAME BUDGET IS GONE (#613, owner playtest
   * 2026-09-03: "the sim has issues with large transients causing it to bog down and cause
   * graphical issues like indications and objects disappearing and reappearing").
   *
   * MEASURED, profiled at 10x with a checklist running — the regime his report was in (his step
   * p95 19.3 ms, mine 16.3): `tickAnimations` is the single largest cost in the whole UI, 454 ms
   * of a 15 s profile, 32 % of all ui/ self time, with `drawChart` second at 280 ms. The work
   * itself is ~0.64 ms to pause and re-seek 45 animations, and at FLOW_FPS = 24 that is
   * 15-30 ms EVERY SECOND, spent forever, on bubbles, plumes, rain and pump spin.
   *
   * It is decoration, and it was the one thing on the board with no back-pressure: the ticker
   * ran at a fixed 24 Hz whether the machine could afford it or not. On a loaded machine that is
   * exactly the cost that starves the app's own rAF — which is #596's finding, and #596 fixed
   * the RATE without making it adaptive.
   *
   * So: measure our own frame interval and skip ticks when it slips. The dash grid is unaffected
   * (it is redrawn from the shared clock below, so a skipped tick simply advances further next
   * time and the world alignment #233 protects is preserved by construction). What degrades is
   * how smooth a bubble looks, which is the right thing to spend first.
   *
   * NOT A FIX FOR THE OWNER'S NUMBERS, and it must not be reported as one: his render p95 is
   * 48.6 ms and the worst this harness reproduces is 22 ms, so the absolute cost is
   * environmental and unreproduced here. This removes real, measured waste; whether it is
   * enough is what his next report answers. */
  /* PAINT-LOCKED MODE (#613, OWNER 2026-10-04: "What if we set it to step once per update now
   * if under a threshold."). The owner's work PC renders in software (SwiftShader, acceleration
   * locked by policy) and Chrome hands this page a frame every 216.7 ms. On such a machine the
   * clock's own 24 Hz rAF request is a SECOND frame producer competing with the app's paint
   * (measured on a fast box, wave 3: the request alone commits and draws a frame even when it
   * writes nothing). So when our own interval stays under PAINT_LOCK_FPS for PAINT_LOCK_HOLD_MS
   * while the tab is visible, the clock stops requesting frames and
   * the app's paint drives it instead (`StdPipe.paintTick`, called from ui/app.js's paint rAF):
   * one dash step per painted broadcast. It is never re-tried on such a machine: re-enabling the
   * clock to test it would bring back the slowness it is testing for (a machine with a graphics card gets out: maybeLeavePaint). Whether it buys frames on his
   * machine is UNMEASURED — the bundle carries `flow_mode` so his next report says. */
  var PAINT_LOCK_FPS = 12, PAINT_LOCK_HOLD_MS = 3000;
  var flowMode = 'clock', slowSinceMs = 0, heldClock = false;
  var animSkip = 0, animEma = 0;
  function flowTick(fromPaint) {
    flowRafPend = false;
    var now = performance.now();
    var frozen = !!document.querySelector('.pwr-board-stage.bd-frozen');
    if (!flowLastMs) flowLastMs = now;
    if (!frozen) advanceClock(now - flowLastMs);
    var frameMs = flowLastMs ? now - flowLastMs : 0;
    flowLastMs = now;
    if (fromPaint === true) { tickAnimations(now); if (!frozen) writeDashes(); return; }
    /* An exponential mean of our own interval. Nominal is 1000/FLOW_FPS ms; when the page is
     * healthy the timer lands near it, and when the main thread is contended it does not. */
    if (frameMs > 0 && frameMs < 2000) animEma = animEma ? (animEma * 0.85 + frameMs * 0.15) : frameMs;
    var nominal = 1000 / FLOW_FPS;
    /* A hidden tab's timers are throttled by the browser, not by this machine — never count it. */
    /* Focus too (review, 2026-10-04): an occluded or background window can report 'visible'
     * while the browser throttles its frames, and the latch lasts half a minute at least. */
    var visible = (!document.visibilityState || document.visibilityState === 'visible') &&
      (!document.hasFocus || document.hasFocus());
    if (visible && !heldClock && frameMs < 2000 && animEma > 1000 / PAINT_LOCK_FPS) {
      if (!slowSinceMs) slowSinceMs = now;
      else if (now - slowSinceMs >= PAINT_LOCK_HOLD_MS) { enterPaint(); return; }
    } else slowSinceMs = 0;
    /* 0 skips while we are inside ~2x nominal, then progressively more, capped so the motion
     * never stops outright — a frozen-looking board reads as a crashed sim. */
    var want = animEma > nominal * 4 ? 3 : animEma > nominal * 2 ? 1 : 0;
    /* THE SKIP COVERS THE DASH WRITES TOO (#613 wave 2, and the first wave was half a fix).
     *
     * The owner's rc1 report is what says so. Wave 1 gated `tickAnimations` alone and it WORKED
     * on the numbers it could reach: render p95 48.6 -> 21.7 ms, step 19.3 -> 2.3, budget
     * 49 % -> 17 %. And the frame rate did not move — 4.7 -> 4.6 fps — with the tool's verdict
     * flipping to "PAINTS ARE BEING DROPPED: more broadcasts than frames, with both stages
     * inside budget."
     *
     * That is the whole diagnosis: with our JS comfortably inside budget, the remaining cost is
     * the BROWSER's, and the loop below is what drives it — `stroke-dashoffset` written to ~67
     * polylines at 24 Hz is ~1,600 stroke invalidations a second, every one of which the
     * compositor must repaint. It is the same finding as #596 (dash strokes never composite;
     * measured there at 6x the raster cost of everything else) and wave 1 simply left it out.
     *
     * So one skip gates BOTH halves. The phase is computed from `flowClockMs`, an absolute
     * clock, so a skipped tick is not a dropped frame of motion — the next write lands where the
     * dashes should be by then, and #233's world-grid alignment is preserved exactly as it is
     * for the animation seeks above. */
    var doTick = true;
    if (animSkip > 0) { animSkip--; doTick = false; }
    else { animSkip = want; }
    if (doTick) tickAnimations(now);
    if (frozen || !doTick) return;
    writeDashes();
  }
  /* ONE RUNNING PHASE PER SYSTEM, so a change of speed does not jump the dashes (owner, 2026-12-11: "a lot of visual
   * flashing of components when large transients happened"). A line's position used to be clock / period, and dividing
   * a clock that has run for minutes by a NEW period lands anywhere: every line on the system hopped by up to a whole
   * dash each time its flow crossed a speed band, which a transient does over and over. `flowPhase[sys]` integrates
   * instead. It is keyed by system, not by element, so every pipe, fitting and valve neck on a system stays in step
   * however late it was drawn. Elements with no system key keep the plain clock. */
  var flowPhase = {}, flowCyc = {};
  function advanceClock(ms) {
    if (wantsStill()) return;
    flowClockMs += ms;
    glide(ms);
    for (var k in flowCyc) {
      if (rateNow[k] === 0) continue;   // it has run down: standing steam crept on at the slowest rate for ever (2026-12-28)
      var d = ms / 1000 / flowCyc[k];
      if (flowMode === 'paint' && d > PAINT_STEP_FRAC) d = PAINT_STEP_FRAC;   /* paint mode only: no dash steps more than a quarter period per paint (see PAINT_STEP_FRAC); clock mode and a tab resume keep real time */
      flowPhase[k] = (flowPhase[k] + d) % 8;   // eight dash periods = 200 px: the longest repeat of a row of marks (100 px) at half speed
    }
  }
  /* THE FLOW RATE OF A CIRCUIT, GLIDING (owner, 2026-12-26: "for the water movement markers we could adjust speed and tail length to indicate flow
   * rate."). flowRate(sys, speed) is where a circuit is going (0 = standing); what is drawn follows it, a second behind, speed and tail together,
   * so a pump that stops is seen running down and no mark jumps. Everything on one circuit reads one number, so it is one length all the way round. */
  var rateWant = {}, rateNow = {}, GLIDE_MS = 350;
  /* `told`: the board has said it from the circuit's own measured flow. A machine's neck repainted in the same broadcast then leaves it alone: it asks for the slowest creep where the flow is 0, and its marks crept on in a loop that stood still (2026-12-27) */
  var told = {};
  function flowRate(sys, speed, neck) { if (neck && told[sys]) return; if (!neck) told[sys] = true; rateWant[sys] = speed > 0 ? clampSpeed(speed) : 0; if (rateNow[sys] == null) rateNow[sys] = rateWant[sys]; }
  function glide(ms) {
    for (var k in rateWant) {
      var a = rateNow[k], b = rateWant[k];
      if (a !== b) { a += (b - a) * (1 - Math.exp(-ms / GLIDE_MS)); rateNow[k] = a = Math.abs(a - b) < 0.004 ? b : a; }
      if (a > 0) flowCyc[k] = DASH_CYCLE_S / Math.max(SPEED_MIN, a);
    }
  }
  var beats = new Set();   // a machine's own marks that run with a pipe's (the steam generator's streams): called on every beat, after the pipes
  function writeDashes() {
    if (dressed.size) writeRows();
    beats.forEach(function (f) { f(flowClockMs); });   // the clock every flow runs on: it stands while the plant is paused
    var els = document.querySelectorAll('polyline[data-dash-cyc]');
    if (!els.length) return;
    var t = flowClockMs / 1000;
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (el.style.animationPlayState === 'paused') continue;
      /* DON'T ANIMATE WHAT IS NOT DRAWN (#613 wave 4). Ten of the sixty-nine dashed polylines
       * have zero client rects on a settled board and were being written anyway. MEASURED with
       * inbox/613/probe_board_census.js: every one of them is a DRY valve's pair of internal
       * flow lines, hidden by `comp_valve.js:178`'s inline `display:none` — so the set changes
       * whenever a valve wets or dries, and a visibility set cached at layout time (the shape
       * this was first specified as) would have gone stale on the next valve stroke and left a
       * live pipe frozen. Reading the INLINE display is exact, always current, and free: it is
       * a style read, not a layout query, which is what `getClientRects()` here would have been
       * — 69 forced layout flushes 24 times a second, more expensive than the writes it saves.
       * The A/B knob that DID use getClientRects measured itself: +5.6 % raster. */
      if (el.style.display === 'none' || el.__dress) continue;
      var cyc = parseFloat(el.getAttribute('data-dash-cyc')) || DASH_CYCLE_S;
      var ph = parseFloat(el.getAttribute('data-dash-t')) || 0;
      var drawn = parseFloat(el.getAttribute('data-dash-dir')) || 1;
      var signAttr = parseFloat(el.getAttribute('data-dash-sign'));
      var sign = isFinite(signAttr) ? signAttr : drawn;
      if (sign !== drawn) ph = (1 - ph) % 1;   // same complement setFlowSpeed's reverse used
      var sys = el.getAttribute('data-dash-sys');
      var clock = sys && flowPhase[sys] != null ? flowPhase[sys] : t / cyc, wide = +el.getAttribute('data-dash-wide') || 1;
      if (wide > 1) {   // a mark repeating every 2 or 4 dash periods (the reactor's streaks): the same px a second as the dashes, drawn forward
        el.setAttribute('stroke-dashoffset', ((parseFloat(el.getAttribute('data-dash-s0')) || 0) - DASH_PERIOD * (clock % wide)).toFixed(2));
        continue;
      }
      var prog = (clock + ph) % 1;
      el.setAttribute('stroke-dashoffset', ((sign < 0 ? DASH_PERIOD : -DASH_PERIOD) * prog).toFixed(2));
    }
  }
  function ensureStyles() {
    if (flowTimer || typeof document === 'undefined') return;
    flowTimer = setInterval(function () {
      // Writes land inside a rAF so a frame never composites mid-batch (the 2026-08-06
      // strobing lesson, ui/app.js render()).
      if (flowRafPend || flowMode === 'paint') return;
      flowRafPend = true;
      (window.requestAnimationFrame || setTimeout)(flowTick);
    }, Math.round(1000 / FLOW_FPS));
  }

  function pointsOf(o) {
    return ptArray(o).map(function (p) { return p[0] + ',' + p[1]; }).join(' ');
  }
  function ptArray(o) {
    if (o.points) return o.points.map(function (p) { return [p[0], p[1]]; });
    return [[o.x1, o.y1], [o.x2, o.y2]];
  }

  // ---------------------------------------------------------------------------
  // DASH GRID (#231/#233). Every flowing stroke in the plant shares one 10-on/15-off
  // period anchored to ABSOLUTE WORLD POSITION, so a canvas pipe and the leg of the
  // tee/cross/valve it meets land on the same grid and the dashes cross the joint
  // without a step.
  //
  // Two things have to be true, and both were wrong before:
  //   1. Arc length must grow in the same world direction for EVERY run. A run drawn
  //      in -x/-y is reversed (and its dir flipped) first — otherwise two legs of one
  //      fitting sit on opposite phase grids and meet mismatched at the centre.
  //   2. The phase must be measured in world space. A fitting draws its legs in TILE
  //      coordinates, so without ox/oy its grid starts at the tile instead of the
  //      canvas origin and every leg meets its pipe a fraction of a dash out of step.
  //      Fittings pass their tile origin as phaseX/phaseY; canvas pipes are already in
  //      world space and pass nothing.
  //
  // SPEED, not rate, sets dash velocity. Pipes have no rate slider, so folding a
  // component's 0–100 `flow` into its velocity made every fitting run at a different
  // speed from the pipe it joins. `rate`/`flow` still gates whether flow moves AT ALL.
  // ---------------------------------------------------------------------------
  //
  // LIVE SPEED (#350 item 10, "all dashed lines rate of movement needs to scale with the
  // flow rate"). `setFlowSpeed` re-times an already-drawn flow line WITHOUT rebuilding it,
  // by writing the two animation LONGHANDS. Never the shorthand: it carries the delay, and
  // the delay carries the world dash phase (#233).
  //
  // The phase is re-derived from the stashed `data-dash-t` (the run's 0..1 position on the
  // world grid) so the new delay lands on the SAME grid the old one did — otherwise every
  // speed change would walk the pipe out of step with the fitting it meets.
  //
  // A speed change is a DISCONTINUITY and cannot be made otherwise: CSS computes progress as
  // ((now - delay) / duration) mod 1, `now` grows without bound, so changing `duration` moves
  // the dashes by an amount that depends on how long the page has been open. That is why the
  // caller quantises (see LINE_SPEED in pwr_board_wiring.js) — the hop is one dash period at
  // worst, it happens only when a line genuinely changes flow band, and every element on that
  // system hops together because they all read the same number.
  var DASH_PERIOD = 25;
  var DASH_CYCLE_S = 1.04;   // seconds per period at speed 1 (== the old 10.4s / 10 periods)
  var SPEED_MIN = 0.1, SPEED_MAX = 4;

  function clampSpeed(v) {
    v = +v;
    if (!isFinite(v) || v <= 0) return 1;
    return v < SPEED_MIN ? SPEED_MIN : (v > SPEED_MAX ? SPEED_MAX : v);
  }

  // `reverse` flips the run against the sense it was DRAWN in — for a line whose direction is
  // a plant state rather than a geometry fact (the pressurizer surge line, #350 item 26).
  // Reversing swaps the keyframe AND takes the complement of the world phase, because
  // dashPhase derives t as ph/P forward and (P−ph)/P reverse: keeping the forward t on the
  // reverse keyframe would leave the line a fraction of a dash out of step with the tee it
  // hangs off, which is the #233 defect arriving through the back door.
  function setFlowSpeed(el, speed, reverse, sys) {
    if (!el || !el.style) return;
    var cyc = DASH_CYCLE_S / clampSpeed(speed);
    if (sys) {
      if (flowPhase[sys] == null) flowPhase[sys] = 0;
      flowRate(sys, speed, true); if (flowCyc[sys] == null) flowCyc[sys] = cyc;
      el.setAttribute('data-dash-sys', sys);
    }
    var dir0 = parseFloat(el.getAttribute('data-dash-dir'));
    if (!isFinite(dir0)) dir0 = 1;
    var dir = reverse ? -dir0 : dir0;
    // Re-time by rewriting the clock contract, not CSS longhands — the shared ticker
    // (flowTick above) reads these on its next beat. `data-dash-t` stays the DRAWN phase;
    // the reverse complement is applied by the ticker when sign differs from drawn.
    el.setAttribute('data-dash-cyc', cyc.toFixed(4));
    el.setAttribute('data-dash-sign', String(dir));
  }

  function dashPhase(pts, dir, cycleDur, ox, oy, large) {
    var p = pts.slice();
    var a = p[0], b = p[1] || p[0];
    var horiz = Math.abs(b[1] - a[1]) <= Math.abs(b[0] - a[0]);
    var back = horiz ? (b[0] < a[0]) : (b[1] < a[1]);
    if (back) { p.reverse(); dir = -dir; }
    /* A riser that turns into a run to the left is drawn from the run's end (new board, 2026-12-28). From its top it ran against the tee it joins, and the pattern of bubbles is not the
     * same read backwards, so it broke at that joint: the pipe from the steam generator to the letdown tee. */
    var z = p[p.length - 1], y = p[p.length - 2] || z;
    if (large && !horiz && y[0] - z[0] > Math.abs(z[1] - y[1])) { p.reverse(); dir = -dir; horiz = true; }
    var c0 = (horiz ? p[0][0] : p[0][1]) + (horiz ? (ox || 0) : (oy || 0));
    var ph = ((c0 % DASH_PERIOD) + DASH_PERIOD) % DASH_PERIOD;   // 0..25 along the world axis
    /* The pattern at a point s along the stroke is (s + dashoffset), so for it to read the same as the world
     * coordinate the offset must be +ph. It was -ph, which left every joint out of step by 2*c0 mod 25 (10 px at a
     * 30 px tee). Forward lines run the offset down (-25 * progress), reverse ones up. */
    var t = (dir < 0 ? ph : (DASH_PERIOD - ph) % DASH_PERIOD) / DASH_PERIOD;
    // `t` is published so setFlowSpeed can re-derive the delay for a new duration.
    var w = ((c0 % 100) + 100) % 100;   // the same phase over 100 px (dress)
    return { pts: p, dir: dir, offset: ph, delay: -(t * cycleDur), t: t, w: (dir < 0 ? w : (100 - w) % 100) / 100 };
  }
  function resolveFluid(f) {
    if (f && typeof f === 'object') {
      // { phase, temp } -> global gradient;  { bore, flow } -> used as-is
      if (f.phase) return phaseTempColor(f.phase, f.temp == null ? WATER_MAX_C : f.temp);
      return f;
    }
    return (typeof f === 'string' ? FLUIDS[f] : null) || FLUIDS.coldWater;
  }

  // ---------------------------------------------------------------------------
  // THE PIPE LOOK *(OWNER, 2026-12-22, on the pipe demo: "Wisp"; on bubbles-then-slugs with settling, and wisps stronger on the
  // short main steam runs: "1. As recommended 2.as recommended")*.
  //
  // dress(flowEl, {phase, temp, v, strat, moving, noDash}) draws what is in the pipe over its bore, in place of the one dark dash:
  //   v      steam by volume, 0 (all water) to 1 (all steam). A line whose phase is 'steam' is 1.
  //   strat  0 = carried along mixed, 1 = settled: steam along the top of a level run, water under it.
  //   noDash leave the water's own dash out: a nozzle or a vessel bowl, which shows only what rides in its water.
  // Plain water is drawn as the reactor's streaks. EVERY MARK IS A DASHED STROKE on the pipe's own centre line or a line parallel
  // to it (a dash of no length with a round cap is a bubble), so marks follow bends, need no filter, and move by the one attribute
  // the dashes already use, on the shared clock. Patterns repeat every 25 or 100 px of WORLD position (data-dash-w: the phase over
  // 100 px, as data-dash-t is over 25), so a bubble crosses a joint whole. Every size, colour and opacity is a continuous function
  // of v and strat: no thresholds, so nothing can flip.
  // ---------------------------------------------------------------------------
  /* WHAT EACH THING LOOKS LIKE IS PICKED HERE AND NOWHERE ELSE. Each entry pushes its rows of marks; swap one to change the look. */
  var LOOK = { water: streaks, mixture: bubblesThenSlugs, steam: wisps, settled: settle, pool: scattered };
  /* the main steam header and the turbine's lines are short, 40 to 90 px of pipe: their wisps are drawn stronger. By system, so a
   * pipe, its tees and its valves cannot differ. */
  var STRONG = { steam: 1, msl: 1, turbine: 1 };
  var dressed = new Set(), STEAM_LEG_C = 300;   // the one steam tone of a voided loop leg, whatever its node's temperature does (owner playtest 14)
  function ss(a, b, x) { x = clamp01((x - a) / (b - a)); return x * x * (3 - 2 * x); }
  var WHITE = [255, 255, 255], DARK = [0x06, 0x0a, 0x0e];
  /* STEAM HAS ONE LOOK, HERE (owner, 2026-12-26: "The steam in the reactor should be the same color as the steam in the pipe."): one light gray at every
   * temperature, in every pipe, tube, vessel, dome and shell, laid opaque; soft streaks where it moves (wisps in a pipe, steamFlow in a vessel), none where it stands. */
  var STEAM = sampleRamp(STEAM_RAMP, rampT(STEAM_LEG_C));
  function steamRGB() { return STEAM; }
  FLUIDS.steam.bore = FLUIDS.wetSteam.bore = toHex(STEAM);
  /* the streaks of steam crossing a vessel: `lines` are point lists in the drawing's units, u units a canvas px. Hidden until run(true). run(v, rate): rate 1 is the plant at power, without one the speed stays */
  function steamFlow(h, lines, u) {
    streakPath(h, '', 1, 1); var on = null;
    var ds = lines.map(function (L) {
      var M = measure(L), n = Math.max(2, Math.round(M.L / (5 * u))), seg = 1, haze = [], thin = [];
      for (var i = 0; i <= n; i++) {
        var s = M.L * i / n; while (seg < L.length - 1 && M.c[seg] < s) seg++;
        var a = L[seg - 1], b = L[seg], l = M.c[seg] - M.c[seg - 1] || 1, f = (s - M.c[seg - 1]) / l, x = a[0] + (b[0] - a[0]) * f, y = a[1] + (b[1] - a[1]) * f, nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l;
        [[haze, 1.2, 100], [thin, 2.4, 50]].forEach(function (q) { var o = q[1] * u * Math.sin(s / u / q[2] * 2 * Math.PI); q[0].push(rd(x + nx * o) + ',' + rd(y + ny * o)); });
      }
      return ['M' + haze.join('L'), 'M' + thin.join('L')];
    });
    var g = h('g', { fill: 'none', 'data-role': 'steam-streaks', style: '--pitch:' + 100 * u + ';display:none' }, [[6.7, 0.24, [32, 27, 14, 27], 8], [2.4, 0.5, [46, 12, 30, 12], 4]].map(function (q, i) {
      return h('path', { d: ds.map(function (d) { return d[i]; }).join(' '), stroke: toHex(mix3(STEAM, WHITE, q[1])), strokeWidth: rd(q[0] * u), strokeLinecap: 'round', strokeLinejoin: 'round', strokeDasharray: q[2].map(function (n) { return rd(n * u); }).join(' '), style: 'animation-duration:' + (q[3] * DASH_CYCLE_S) + 's' });
    }));
    g.run = function (v, rate) { if (rate > 0) [].forEach.call(g.childNodes, function (p) { p.__animRate = rate; }); v = !!v; if (v === on) return; on = v; g.setAttribute('class', v ? 'flow-streak' : ''); g.style.display = v ? '' : 'none'; };
    return g;
  }
  /* FROTH: boiling water with its steam still in it, share v of steam. Never steam's flat gray: bubbles are drawn in it (`bubble`). The more steam, the closer to steam's colour */
  function frothAt(tempC, v) { var b = mix3(mix3(waterRGB(tempC), WHITE, 0.3), STEAM, clamp01(v)); return { body: toHex(b), bubble: toHex(mix3(b, WHITE, 0.3)) }; }
  /* Two marks that are no temperatures (ui/board_systems.js): under -300 a system that is off, a dull grey without marks (owner, 2026-12-27: "if its shut off then it goes dull grey"); under -450 boric acid.
   * In the one place every pipe, pump, valve and tee takes its colour from: no CSS filter, which is slow where the browser draws without a graphics card. */
  var OFF_RGB = [0x46, 0x52, 0x5c], ACID_RGB = [0xb0, 0x82, 0x46];
  function isOff(t) { return t < -300 && t > -450; }
  function waterRGB(t) { return t < -450 ? ACID_RGB : t < -300 ? OFF_RGB : sampleRamp(WATER_RAMP, rampT(t)); }
  var BUBBLE = mix3(steamRGB(STEAM_LEG_C), WHITE, 0.72);   // every bubble of steam in the coolant: pipes, SG tubes and bowls, the pump's wheel
  function steamShare(v) { return ss(0.66, 0.9, v); }      // how far a bore's own colour has gone from water to steam
  // the colour of a pipe's contents at steam fraction v, as phaseTempColor gives it for one phase
  function fluidAt(phase, tempC, v) {
    if (phase !== 'water' || !(v > 0)) return phaseTempColor(phase, tempC);
    var b = mix3(waterRGB(tempC), steamRGB(STEAM_LEG_C), steamShare(clamp01(v)));
    return { bore: toHex(b), flow: toHex(mix3(b, DARK, DASH_MIX)), phase: 'water', temp: tempC };
  }
  // one mark row: o offset across the bore, w stroke width, p repeat, c [[centre, length], ..], col, a opacity, still the share of
  // its opacity it keeps when the flow stops
  function row(o, w, p, c, col, a, still) { return { o: o, w: w, p: p, c: c, col: col, a: a, still: still == null ? 1 : still }; }
  function dots(cs, len) { return cs.map(function (c, i) { return [c, len ? len[i] : 0]; }); }

  /* MOVING WATER: ONE MARK, THE SAME EVERYWHERE (owner, 2026-12-26: "some of the flow movements in the reactor are large and then suddenly become
   * small in the pipe exiting the reactor. I think we shoul dkeep the flows the same size. Also, the light color of the flow indications could be
   * comfused for steam. what if we used a slightly darker shade of the coolant color"). A round head and a tail that tapers away to nothing, in canvas px whatever
   * the pipe: HEAD its radius, one every PITCH px. The tail tells the way and, with the speed, the flow rate of the circuit (tailOf). The water's own colour,
   * darker (markOf): light is left to steam, bubbles and froth, and a bubble has a bright face and an edge (owner, 2026-12-23: "One thing to watch is that the new
   * water flow look doesn't get confused with a steam water mix"). Standing water has no marks. LANES: a large pipe's two lines, [offset / bore, place of the head].
   * Drawn as filled shapes laid along the MIDDLE line of the pipe (comets), so a mark that crosses a joint is one shape in two drawings, whatever bends lie before it. */
  var HEAD = 1.35, PITCH = 50, SHADE = 0.46, LANES = [[-0.08, 14], [0.25, 39]];
  function markRGB(w) { return mix3(w, DARK, SHADE); }
  function markOf(hex) { var n = parseInt(hex.slice(1), 16); return toHex(markRGB([n >> 16, (n >> 8) & 255, n & 255])); }
  // px of tail at a speed: 10 at a few per cent of the normal flow, 36 at the normal flow, 40 at most; the last of it draws in as the flow ends
  function tailLen(speed) { return speed > 0 ? Math.min(40, 5 + 31 * speed) * Math.min(1, speed / 0.12) : 0; }
  function tailOf(sys) { return tailLen(rateNow[sys] == null ? 1 : rateNow[sys]); }
  // a line to lay marks on: its points, the way along to each, and, for paths that part from or join another, how much of the mark is drawn there (0 to 1)
  function measure(pts, g) { var c = [0], i; for (i = 1; i < pts.length; i++) c.push(c[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); var L = c[c.length - 1], a = pts[0], b = pts[pts.length - 1], bent = L - Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.05; return { p: pts, c: c, L: L, g: g || null, bent: bent }; }
  /* `g` for a path that shares part of its way with `main`: nothing where the two lie on each other, all of the mark once they are `far` apart */
  function apart(pts, main, far) {
    return pts.map(function (q) {
      var best = 1e9, i;
      for (i = 1; i < main.length; i++) { var a = main[i - 1], b = main[i], x = b[0] - a[0], y = b[1] - a[1], t = clamp01(((q[0] - a[0]) * x + (q[1] - a[1]) * y) / (x * x + y * y || 1)); best = Math.min(best, Math.hypot(q[0] - a[0] - x * t, q[1] - a[1] - y * t)); }
      return ss(0.35 * far, far, best);
    });
  }
  var BODY = [[0, 0], [0.12, 0.48], [0.45, 0.85], [1, 1]], TAIL = [0.16, 0.38, 0.62, 0.84, 1], BENT = [0.07, 0.14, 0.21, 0.28, 0.36, 0.44, 0.52, 0.6, 0.68, 0.76, 0.84, 0.92, 1];   // the head: [along / radius, half width / radius]; the tail's stations
  /* the marks on `line`, heads `head` px along and every PITCH from there, running `way`, tails of `len` px, `o` px off the middle: one path string.
   * `u`: drawing units a px across, `k`: the same along (a path stretched a little to fit) */
  function comets(line, head, way, len, o, r, u, k) {
    if (!(len > 0.3)) return '';
    u = u || 1; k = k || u; r = r || HEAD; way = way < 0 ? -1 : 1;
    var P = PITCH * k, reach = Math.max(len, r) * k, h = ((head * k) % P + P) % P, out = '', st = BODY.map(function (q) { return [q[0] * r * k, q[1] * r * u]; }), seg = 0;
    (line.bent ? BENT : TAIL).forEach(function (t) { if (len > r) st.push([(r + (len - r) * t) * k, Math.max(0.06, 1 - Math.pow(t, 0.8)) * r * u]); });
    while (h - P > -reach) h -= P;
    for (; h < line.L + reach; h += P) {
      var A = [], B = [], i, was = null;
      for (i = 0; i < st.length; i++) {
        var s = h - way * st[i][0], w = st[i][1], inn = s >= 0 && s <= line.L;
        if (was && inn !== was[2]) {   // the line's end cuts the mark: the other drawing has the rest
          var e = (was[0] < 0 || s < 0) ? 0 : line.L, t = (e - was[0]) / (s - was[0] || 1); put1(e, was[1] + (w - was[1]) * t);
        }
        if (inn) put1(s, w);
        was = [s, w, inn];
      }
      if (A.length > 1) out += 'M' + A.join('L') + 'L' + B.reverse().join('L') + 'Z';
    }
    return out;
    function put1(s, w) {
      var c = line.c, n = c.length; if (c[seg] > s) seg = 0; while (seg < n - 2 && c[seg + 1] < s) seg++;
      var a = line.p[seg], b = line.p[seg + 1], l = c[seg + 1] - c[seg] || 1, f = (s - c[seg]) / l, nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l;
      if (line.g) w *= line.g[seg] + (line.g[seg + 1] - line.g[seg]) * f;
      var x = a[0] + (b[0] - a[0]) * f + nx * o, y = a[1] + (b[1] - a[1]) * f + ny * o;
      A.push(rd(x + nx * w) + ' ' + rd(y + ny * w)); B.push(rd(x - nx * w) + ' ' + rd(y - ny * w));
    }
  }
  function rd(v) { return Math.round(v * 100) / 100; }
  /* the same marks on a machine's own water path (condenser tubes, tower rain): one <g> to colour (`stroke`), show
   * and run (class 'flow-streak'), one mark every `pitch` drawing units, all heads at the repeat's end. */
  function streakPath(h, d, w, pitch) {
    if (!document.getElementById('std-pipe-streaks')) {
      var css = document.createElement('style'); css.id = 'std-pipe-streaks';
      css.textContent = '@keyframes flowstreak{to{stroke-dashoffset:calc(var(--pitch) * -1px)}}.flow-streak>path{animation:flowstreak 2.2s linear infinite}';
      document.head.appendChild(css);
    }
    return h('g', { fill: 'none', 'data-role': 'streaks', style: '--pitch:' + pitch }, [[1, 1.2], [0.45, 2.5]].map(function (q) {
      var len = tailLen(1) * q[0] / PITCH * pitch;
      return h('path', { d: d, strokeWidth: (w * q[1] / 2.5).toFixed(2), strokeLinecap: 'butt', strokeLinejoin: 'bevel', strokeDasharray: '0 ' + (pitch - len).toFixed(2) + ' ' + len.toFixed(2) + ' 0' });
    }));
  }
  function streaks(out, d, w, a, fwd, moving) {
    if (a <= 0.02 || !moving) return;
    (d < 10 ? [[0, 20]] : LANES).forEach(function (lane) { var rw = row(lane[0] * d, 1, PITCH, [[lane[1], 1]], markRGB(w), a); rw.head = lane[1]; out.push(rw); });
  }
  /* steam: a gas. A wide pale haze drifting at half the speed of a thin wisp that curls through it (both lie in a slow wave, so
   * nothing runs down the middle of the pipe as water's streak does). */
  function wisps(out, d, sg, a, strong) {
    if (a <= 0.02) return;
    var c = mix3(sg, WHITE, strong ? 0.95 : 0.8), f = strong ? 1.25 : 1, S = [];
    S.push(row(-0.02 * d, 0.56 * d, 100, [[30, 32], [80, 14]], mix3(sg, c, 0.24 * f), a, 0), row(-0.02 * d, d * (d < 6 ? 0.34 : 0.2), 100, [[26, 46], [76, 30]], mix3(sg, c, (d < 6 ? 0.8 : 0.65) * f), a, 0));
    S[0].k = 0.5; S[0].wave = [0.1 * d, 100, 0]; S[1].wave = [0.2 * d, 50, 0];
    S.forEach(function (rw) { rw.thread = true; out.push(rw); });   // standing steam has none
  }
  /* a few small bubbles, then more and larger; past about 35 % the big ones stretch into slugs and take the small ones in, so from
   * there the lit share of the pipe is the steam share; at the end the last of the water rides as drops in the steam */
  function bubblesThenSlugs(out, d, v, w) {
    var fat = d > 6, room = fat ? 0 : 0.26 * ss(0, 0.05, v), gone = 1 - ss(0.76, 0.9, v), share = SLUGS;
    var g = ss(0.3, 0.55, v), bw = d * (0.2 + room + 0.54 * ss(0, 0.5, v)), sm = 1 - ss(0.42, 0.6, v);
    var big = row(fat ? -0.08 * d * (1 - g) : 0, Math.max(1.5, bw), 100, dots([13, 48, 82], share.map(function (q) { return g * Math.max(0, q * 100 * v * 1.02 - bw * 0.8); })), BUBBLE, 0.95 * ss(0, 0.03, v) * gone);
    big.big = true; rim(out, big, d, w, 1 - ss(0.7, 0.8, v)); out.push(big);
    if (fat) {
      [row(0.27 * d, d * (0.12 + 0.17 * ss(0.05, 0.4, v)), 100, dots([4, 30, 60, 71, 96]), BUBBLE, 0.95 * ss(0.03, 0.14, v) * sm),
        row(-0.3 * d, d * (0.11 + 0.15 * ss(0.1, 0.4, v)), 100, dots([25, 34, 65, 72, 98]), BUBBLE, 0.95 * ss(0.08, 0.2, v) * sm)].forEach(function (q) { q.k = 0.5; rim(out, q, d, w); out.push(q); });   // small bubbles lag the big ones
    }
    var da = 0.95 * ss(0.74, 0.86, v) * (1 - ss(0.98, 1, v)), dc = mix3(w, DARK, 0.15), dw = Math.max(1.4, d * (0.3 - 0.17 * ss(0.84, 1, v)));
    out.push(row(fat ? 0.2 * d : 0, dw, 100, dots([28, 41, 62, 97]), dc, da));
    if (fat) out.push(row(-0.22 * d, dw * 0.85, 100, dots([9, 50, 78]), dc, da));
  }
  // the dark skin round every bubble and slug: a bubble is a thing with an edge, a streak of water and a wisp of steam have none
  function rim(out, rw, d, w, gone) { var q = row(rw.o, rw.w + Math.max(1.2, Math.min(2, 0.15 * d)), rw.p, rw.c, mix3(w, DARK, 0.72), rw.a * 0.9 * Math.min(1, gone == null ? 1 : gone)); q.k = rw.k; q.rim = true; out.push(q); }
  var SLUGS = [0.32, 0.38, 0.3];   // the three slugs' shares of a repeat

  /* a WIDE body of coolant, not a pipe (the steam generator's bowl): loose bubbles of mixed sizes, spread so that no line of them
   * reads as a dotted line; more and larger as the steam share rises, and gone where the bore itself has turned to steam */
  var POOL = [[-0.42, 12, 1], [-0.3, 71, 0.7], [-0.2, 38, 1.15], [-0.07, 88, 0.8], [0.03, 20, 0.95], [0.14, 59, 1.2], [0.25, 5, 0.75], [0.33, 79, 1.05], [0.44, 43, 0.85]];
  function scattered(out, d, v) {
    var gone = 1 - ss(0.76, 0.9, v), g = 0.045 + 0.13 * ss(0, 0.6, v);
    POOL.forEach(function (q, i) {
      var late = 0.02 * ((i * 4 + 2) % 9), c = [[q[1], 0]];
      if (i % 2) c.push([(q[1] + 52) % 100, 0]);
      out.push(row(q[0] * d, d * g * q[2], 100, c, BUBBLE, 0.95 * ss(late, late + 0.05, v) * gone));
    });
  }

  /* SETTLED COOLANT IN A HOLLOW THAT IS NOT A PIPE (a pump's casing, the bowl and the tubes of a steam generator): the two colours
   * of a settled pipe, and how opaque each lies over the mixture (aw water, as steam) as the flow dies. settle() draws the pipes
   * with the same steam colour, so the layers meet in one tone. Both come in over the first few per cent of steam: the water layer hides
   * the mixture's own dashes, and at one per cent it must not wipe them out at a stroke. `body`: a small part drawn in one colour. */
  function layerRGB(sg) { return sg; }
  function settledAt(tempC, v, strat) {
    v = clamp01(v || 0);
    var e = v > 0 ? ss(0.05, 0.75, clamp01(strat || 0)) : 0, aw = e * ss(0, 0.06, v) * (1 - ss(0.96, 1, v)), w = waterRGB(tempC);
    var b = v > 0 ? mix3(w, steamRGB(STEAM_LEG_C), steamShare(v)) : w;
    return { water: toHex(w), steam: toHex(layerRGB(steamRGB(STEAM_LEG_C), v)), aw: aw, as: e * ss(0, 0.03, v), body: toHex(mix3(b, w, aw)) };
  }

  // the rows of a level stretch as it settles: k 0 = mixed as given, 1 = a layer of steam over a layer of water
  function settle(list, d, v, k, flip, w, sg, moving) {
    var h = Math.max(0.6, v * d), out = [], lay = layerRGB(sg, v), e = ss(0, 1, k), few = ss(0, 0.06, v);
    out.push(row(d / 2 - (d - h) / 2, Math.max(0.1, d - h), 100, [[50, 99.98]], w, e * (1 - ss(0.96, 1, v))));   // the water's own colour back under it
    out[0].cap = 'butt';
    list.forEach(function (rw) {
      var had = out.length; one(rw); if (out.length > had) out[had].from = rw;
    });
    function one(rw) {
      if (rw.rim) { if (e < 0.98) { var q = row(rw.o * flip, rw.w, rw.p, rw.c, rw.col, rw.a * (1 - ss(0, 0.5, k))); q.k = rw.k; out.push(q); } return; }
      if (rw.big) {
        var c = rw.c.map(function (q, i) { return [q[0], q[1] + (SLUGS[i] * 100 - 0.01 - q[1]) * e]; });
        if (e > 0.98) c = [[50, 99.98]];
        out.push(row(rw.o * flip * (1 - e) - (d - h) / 2 * e, rw.w + (h - rw.w) * e, 100, c, mix3(rw.col, lay, e), rw.a + (ss(0, 0.03, v) - rw.a) * e));
        if (e > 0.98) out[out.length - 1].cap = 'butt';
      } else out.push(row(rw.o * flip, rw.w, rw.p, rw.c, rw.col, rw.a * (rw.thread ? 1 : 1 - ss(0, 0.6, k) * few), rw.still));
      if (!rw.big) { var last = out[out.length - 1]; last.k = rw.k; last.wave = rw.wave; last.cap = rw.cap; last.head = rw.head; }
    }
    // the water still moves under it, slowly
    if (moving) {
      var run = row(d / 2 - (d - h) / 2, Math.min(1, 0.36 * (d - h) / HEAD), PITCH, [[14, 1]], markRGB(w), e * few * (1 - ss(0.8, 0.93, v))); run.head = 14; out.push(run);
    }
    return out;
  }

  // the polyline moved sideways by o (mitred at bends); up / left is minus whichever end it is drawn from
  function sideOf(pts) { var a = pts[0], b = pts[1] || a; return Math.abs(b[1] - a[1]) <= Math.abs(b[0] - a[0]) ? (b[0] < a[0] ? -1 : 1) : (b[1] > a[1] ? -1 : 1); }
  function sidePts(pts, o, side) {   // side: a fitting's leg keeps its pipe's (data-dash-side), so a row stays on its own side past a bend
    if (!o) return pts;
    o *= side || sideOf(pts);
    function nrm(p, q) { var dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1; return [-dy / l, dx / l]; }
    return pts.map(function (p, i) {
      var n1 = i ? nrm(pts[i - 1], p) : nrm(p, pts[i + 1]), n2 = i < pts.length - 1 ? nrm(p, pts[i + 1]) : n1;
      var m = 1 + n1[0] * n2[0] + n1[1] * n2[1]; if (m < 0.3) m = 0.3;
      return [p[0] + (n1[0] + n2[0]) / m * o, p[1] + (n1[1] + n2[1]) / m * o];
    });
  }
  /* EVERY `points` ON THE BOARD GOES THROUGH HERE: A STRAIGHT LINE IS WRITTEN WITH ITS MIDDLE POINT TOO (owner, 2026-12-26, Safari 27.2:
   * "I am getting a lot of strobing /flashing on most of the pipes. seems to go away when time warping. comes back at 1x."). WebKit
   * strokes a polyline of exactly two points by a short cut that can lose the stroke's own colour when only part of the page is
   * redrawn: the pipe's water then shows the steel's or the sheen's gray for a frame or more. MEASURED, WebKit 26.5, 1863x998, real
   * frames at 25 a second: 45 to 60 of 100 frames gray at 1x, 0 with a third point, 0 in Chromium. The page's own colours never
   * changed. A still board in Chromium differs by at most 15 steps of 255, on 2,484 edge pixels. Gate: verify_pipe_flicker.js. */
  function pointsAttr(pts, dp) {
    var q = pts.length === 2 ? [pts[0], [(pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2], pts[1]] : pts;
    return q.map(function (p) { return dp == null ? p[0] + ',' + p[1] : p[0].toFixed(dp) + ',' + p[1].toFixed(dp); }).join(' ');
  }
  function str(pts) { return pointsAttr(pts, 2); }
  function put(el, k, val) { val = String(val); if (el['__' + k] !== val) { el['__' + k] = val; el.setAttribute(k, val); } }
  function svgEl(tag, parent) { var e = document.createElementNS('http://www.w3.org/2000/svg', tag); e.setAttribute('fill', 'none'); parent.appendChild(e); return e; }

  var cuts = 0;
  function longer(pts, by) {
    var all = pts; pts = pts.filter(function (p, i) { return !i || Math.hypot(p[0] - all[i - 1][0], p[1] - all[i - 1][1]) > 0.05; });   // a bend's last point can lie on the pipe's end
    if (pts.length < 2) return all;   // a pipe of no length (a part not laid out yet)
    function out(a, b) { var l = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1; return [a[0] + (a[0] - b[0]) / l * by, a[1] + (a[1] - b[1]) / l * by]; }
    var n = pts.length; return n < 2 ? pts : [out(pts[0], pts[1])].concat(pts.slice(1, n - 1), [out(pts[n - 1], pts[n - 2])]);
  }
  function undress(el) {
    var D = el.__dress; if (!D) return;
    if (D.g.parentNode) D.g.parentNode.removeChild(D.g);
    el.removeAttribute('visibility'); el.__dress = null; dressed.delete(el);
  }
  function dress(el, s) {
    if (!el) return;
    var hood = el.parentNode && el.parentNode.querySelector ? el.parentNode.querySelector('[data-role="pipe-sheen"]') : null;
    if (hood) put(hood, 'display', s.phase === 'empty' ? 'none' : 'inline');   // no water, no shine on it
    var empty = s.phase === 'empty', steamy = s.phase === 'steam', v = steamy ? 1 : empty ? 0 : clamp01(s.v || 0), mixed = v > 0 && !steamy;
    var strat = mixed ? clamp01(s.strat || 0) : 0, strong = !!STRONG[el.getAttribute('data-dash-sys')], moving = s.moving !== false, fwd = parseFloat(el.getAttribute('data-dash-sign')) < 0 ? -1 : 1;
    el.__drawn = empty ? 'empty' : [steamy ? 'steam' : 'water', v.toFixed(2), strat.toFixed(2), v > 0 && strong ? 'strong' : ''].join(' ');   // what is in it, for pwr_board pipeJoints
    if (empty) { undress(el); return; }
    var D = el.__dress, d = parseFloat(el.getAttribute('data-d')) || 12;
    if (!D) {
      D = el.__dress = { g: svgEl('g', el.parentNode), rows: [] };
      el.parentNode.insertBefore(D.g, el.nextSibling); el.setAttribute('visibility', 'hidden');
    }
    dressed.add(el);   // every time: writeRows lets go of a line it finds off the board
    var gk = el.getAttribute('points');
    D.side = parseFloat(el.getAttribute('data-dash-side')) || 0;
    var key = [gk, d, D.side, s.phase, Math.round((s.temp || 0) * 2), v.toFixed(3), strat.toFixed(2), moving, strong, fwd, !!s.noDash].join('|');
    if (key === D.key) return;
    D.key = key;
    if (gk !== D.gk) { D.gk = gk; D.pts = gk.trim().split(/\s+/).map(function (q) { return q.split(',').map(Number); }); }
    var w = waterRGB(s.temp), sg = steamRGB(steamy ? s.temp : STEAM_LEG_C), list = [], whole = 0;
    if (s.pool) { if (mixed) LOOK.pool(list, d, v); }
    else {
    if (!steamy && !empty && !s.noDash && !isOff(s.temp)) LOOK.water(list, d, w, 1 - ss(0.02, 0.22, v), fwd, moving);
    if (mixed) { var n0 = list.length; LOOK.mixture(list, d, v, w); if (d === 12 && !s.noDash && !(strat > 0) && !((window.RD || {}).BoardChoice && window.RD.BoardChoice.classic)) list.slice(n0).forEach(function (rw) { rw.past = d; whole = d / 2 + 1.5; }); }
    LOOK.steam(list, d, sg, steamy ? 1 : ss(0.86, 1, v), strong);
    }
    D.mix = mixed && !s.pool ? { v: v, strat: strat, w: w, d: d, moving: moving, rows: null } : null;   // what mixture() reads
    var n = 0, still0 = (parseFloat(el.getAttribute('data-dash-dir')) < 0 ? 100 : -100) * (parseFloat(el.getAttribute('data-dash-w')) || 0);
    // the line laid in a slow wave, fixed to world position like the marks, so a wisp curls along it and crosses a joint whole
    function wavePts(pts, rw, at, side) {
      var out = [], s0 = at, s = at, i, q, sd = side || sideOf(pts);
      function put1(p, nx, ny) { var o = sd * (rw.o + rw.wave[0] * Math.sin((s + still0) / rw.wave[1] * 2 * Math.PI + rw.wave[2])); out.push([p[0] + nx * o, p[1] + ny * o]); }
      for (i = 1; i < pts.length; i++) {
        var a = pts[i - 1], b = pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, m = Math.max(1, Math.round(l / 5)), nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l;
        for (q = i > 1 ? 1 : 0; q <= m; q++) { s = s0 + l * q / m; put1([a[0] + (b[0] - a[0]) * q / m, a[1] + (b[1] - a[1]) * q / m], nx, ny); }   // s: the point's own place along the line (it ran one step late after every point)
        s0 += l;
      }
      return out;
    }
    D.marks = [];
    function draw(rw, pts, at, side) {
      if (rw.head != null) { D.marks.push({ line: measure(pts, el.__share ? pts.map(el.__share) : null), o: rw.o * (side || sideOf(pts)), r: HEAD * rw.w * Math.sqrt(rw.a), head: rw.head - at }); D.markCol = toHex(rw.col); return; }
      if (rw.past) { pts = longer(pts, rw.past); at -= rw.past; }
      var L = D.rows[n]; if (!L) L = D.rows[n] = { el: svgEl('polyline', D.g) }; n++;
      var c = rw.c.slice().sort(function (p, q) { return p[0] - p[1] / 2 - q[0] + q[1] / 2; }), da = [], i;
      for (i = 0; i < c.length; i++) { var end = c[i][0] + c[i][1] / 2, nx = i < c.length - 1 ? c[i + 1][0] - c[i + 1][1] / 2 : c[0][0] - c[0][1] / 2 + rw.p; da.push(Math.max(0.01, c[i][1]).toFixed(2), Math.max(0.01, nx - end).toFixed(2)); }
      L.s0 = c[0][0] - c[0][1] / 2 - at; L.k = rw.k == null ? 1 : rw.k; L.a = rw.a * (moving ? 1 : rw.still); L.off = null;
      put(L.el, 'points', str(rw.wave ? wavePts(pts, rw, at, side) : sidePts(pts, rw.o, side))); put(L.el, 'stroke', toHex(rw.col)); put(L.el, 'stroke-width', rw.w.toFixed(2));
      put(L.el, 'stroke-linecap', rw.cap || 'round'); put(L.el, 'stroke-linejoin', 'bevel'); put(L.el, 'stroke-dasharray', da.join(' ')); put(L.el, 'stroke-opacity', L.a > 0.985 ? '1' : L.a.toFixed(3)); put(L.el, 'display', 'inline');
    }
    if (!(strat > 0)) list.forEach(function (rw) { if (rw.a > 0.02) draw(rw, D.pts, 0, D.side); });
    else {
      /* settling: on a near-level stretch the bubbles rise to the top of the bore and join into one layer over the water; a riser
       * keeps its bubbles. So the line is drawn stretch by stretch, neighbours of one kind together. */
      var arc = 0, from = 0, was = null, i, a, b;
      for (i = 1; i <= D.pts.length; i++) {
        a = D.pts[i - 1]; b = D.pts[i];
        var lv = b ? Math.abs(b[1] - a[1]) < 0.25 * Math.abs(b[0] - a[0]) : null;
        if (was !== null && lv !== was) { stretch(D.pts.slice(from, i), was); from = i - 1; }
        was = lv;
      }
    }
    function stretch(pts, level) {
      var own = level ? sideOf(pts) : D.side, flip = level && D.side && D.side !== own ? -1 : 1, at = arc, q;
      for (q = 1; q < pts.length; q++) arc += Math.hypot(pts[q][0] - pts[q - 1][0], pts[q][1] - pts[q - 1][1]);
      (level ? LOOK.settled(list, d, v, strat, flip, w, sg, moving) : list).forEach(function (rw) { if (rw.a > 0.02) draw(rw, pts, at, own); });
    }
    for (var j = n; j < D.rows.length; j++) put(D.rows[j].el, 'display', 'none');
    /* A BUBBLE ON A JOINT IS ONE BUBBLE (2026-12-28). A dot whose middle lies past the line's end is not drawn at all, so it had only the half that the line under its middle
     * showed, and a slug a second round end inside it. So the rows run on past both ends (`past`) and the pipe is cut square there: each line shows its own part. New board; the loop. */
    if (whole) {
      if (!D.cut) { var cp = svgEl('clipPath', D.g); D.cutId = 'pipecut' + (++cuts); cp.setAttribute('id', D.cutId); D.cut = svgEl('polygon', cp); }
      var far = longer(D.pts, 0.4); put(D.cut, 'points', str(sidePts(far, whole, 1).concat(sidePts(far, -whole, 1).reverse()))); D.g.setAttribute('clip-path', 'url(#' + D.cutId + ')');
    } else if (D.cut) D.g.removeAttribute('clip-path');
    D.n = n;
    placeRows(el, D, false);
  }
  function placeRows(el, D, run) {
    if (run || D.base == null) {
      var drawn = parseFloat(el.getAttribute('data-dash-dir')) || 1, sg = parseFloat(el.getAttribute('data-dash-sign')), T = parseFloat(el.getAttribute('data-dash-w')) || 0;
      if (!isFinite(sg)) sg = drawn;
      if (sg !== drawn) T = 1 - T;
      var sys = el.getAttribute('data-dash-sys'), cyc = parseFloat(el.getAttribute('data-dash-cyc')) || DASH_CYCLE_S;
      D.sign = sg; D.base = (sg < 0 ? 100 : -100) * T; D.run = (sg < 0 ? 25 : -25) * ((sys && flowPhase[sys] != null ? flowPhase[sys] : flowClockMs / 1000 / cyc) % 8);
    }
    if (D.marks && (D.marks.length || D.mk)) {
      var sys0 = el.getAttribute('data-dash-sys'), len = sys0 ? tailOf(sys0) : tailLen(DASH_CYCLE_S / (parseFloat(el.getAttribute('data-dash-cyc')) || DASH_CYCLE_S)), path = '';
      D.marks.forEach(function (m) { path += comets(m.line, m.head - D.base - D.run, D.sign, len, m.o, m.r); });
      if (!D.mk) { D.mk = document.createElementNS('http://www.w3.org/2000/svg', 'path'); D.mk.setAttribute('data-role', 'flow-marks'); D.mk.setAttribute('stroke', 'none'); D.g.appendChild(D.mk); }
      if (D.marks.length) put(D.mk, 'fill', D.markCol);
      put(D.mk, 'd', path || 'M0 0'); put(D.mk, 'display', path ? 'inline' : 'none');
    }
    for (var i = 0; i < D.n; i++) { var L = D.rows[i];
      var o = ((D.base + D.run * L.k - L.s0) % 100).toFixed(2); if (o !== L.off) { L.off = o; L.el.setAttribute('stroke-dashoffset', o); } }
  }
  function writeRows() {
    dressed.forEach(function (el) {
      if (!el.isConnected) { if (el.__seen) dressed.delete(el); el.__seen = true; return; }   // off the board: once may be a line not placed yet, twice is one that was replaced
      el.__seen = true;
      if (el.style.display === 'none') { put(el.__dress.g, 'display', 'none'); return; }
      put(el.__dress.g, 'display', 'inline');
      if (el.style.animationPlayState !== 'paused' || el.getAttribute('data-dash-sys')) placeRows(el, el.__dress, true);   // on a circuit: it runs down with the circuit's own rate
    });
  }
  /* where line i of a large pipe's streaks stands NOW on a dressed line `el`: its two ends, its length, and `at`, the arc length from
   * the first of them to the middle of a streak (they repeat every 50). For a machine whose own streaks carry on from the pipe's. */
  function lane(el, i) {
    var D = el && el.__dress; if (!D || D.base == null) return null;
    var p = sidePts(D.pts, LANES[i][0] * (parseFloat(el.getAttribute('data-d')) || 12), D.side), len = 0, k;
    for (k = 1; k < D.pts.length; k++) len += Math.hypot(D.pts[k][0] - D.pts[k - 1][0], D.pts[k][1] - D.pts[k - 1][1]);
    return { a: p[0], b: p[p.length - 1], first: D.pts[0], len: len, at: LANES[i][1] - D.base - D.run };
  }
  /* THE BUBBLES ON A DRESSED LINE, for a vessel that carries them on past the pipe's end (board_h carry): each row of the mixture as it is drawn (`off`: how far
   * the marks have run, `side`: which way off the middle), or null with none. Mark i of a row stands c[i][0] - off along the line, and every p from there. */
  function mixture(el) {
    var D = el && el.__dress, m = D && D.mix; if (!m || D.base == null) return null;
    if (!m.rows) {
      var list = [], skin = null, small = 0, a = D.pts[0], b = D.pts[1], own = sideOf(D.pts); LOOK.mixture(list, m.d, m.v, m.w); m.rows = [];
      if (m.strat > 0 && Math.abs(b[1] - a[1]) < 0.25 * Math.abs(b[0] - a[0])) list = settle(list, m.d, m.v, m.strat, D.side && D.side !== own ? -1 : 1, m.w, steamRGB(STEAM_LEG_C), false).filter(function (q) { return q.from; });   // on their way to one layer
      list.forEach(function (rw) {
        var as = rw.from || rw;
        if (as.rim) { skin = rw; return; }
        var k = skin; skin = null;
        var i = as.big ? 0 : !k ? 3 : ++small;   // the big ones, the two rows of small ones, the drops
        if (rw.a > 0.02) m.rows.push({ i: i, o: rw.o, r: rw.w / 2, a: rw.a, p: rw.p, c: rw.c, c0: as.c, k: rw.k == null ? 1 : rw.k, col: toHex(rw.col), rim: k && k.a > 0.02 ? { w: k.w - rw.w, a: k.a, col: toHex(k.col) } : null });
      });
      var q = sidePts(D.pts, 1, D.side)[0]; m.side = [q[0] - D.pts[0][0], q[1] - D.pts[0][1]];
    }
    var len = 0, i; for (i = 1; i < D.pts.length; i++) len += Math.hypot(D.pts[i][0] - D.pts[i - 1][0], D.pts[i][1] - D.pts[i - 1][1]);
    return { v: m.v, strat: m.strat, moving: m.moving, first: D.pts[0], len: len, side: m.side, rows: m.rows, key: D.key, off: function (rw) { return D.base + D.run * rw.k; } };
  }
  var stillPrefs = null;   // a player who asks for reduced motion gets the same picture, standing still
  function wantsStill() { if (!stillPrefs) stillPrefs = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false }; return stillPrefs.matches; }

  /* A COMPONENT'S OWN LINE THAT CARRIES ON FROM THE PIPE BOLTED TO IT: a tee's leg, a valve's neck and bore, a nozzle, a riser.
   * seat() draws it the same way along as the pipe (`j`: pwr_board pipeEnd), with its marks offset by the arc length to the joint,
   * so they cross the flange unbroken. `inward`: its points from the pipe's end into the component; `gap`: how far past that end
   * the first one stands (minus: up the pipe); `mirrored`: the art is drawn in a flipped group. A mark's place at arc s is
   * (s + offset); the writer's static offset is -25t on a line drawn forward and +25t on one in reverse (writeDashes), and the
   * same over 100 px (data-dash-w). follow() gives the line the pipe's state: colour, speed, stopped or moving, and contents. */
  function seat(el, inward, j, gap, mirrored) {
    var back = j.drawn < 0, pts = j.atEnd ? inward : inward.slice().reverse(), len = 0, i;
    for (i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    var shift = j.atEnd ? j.len + (gap || 0) : -len - (gap || 0);
    function at(P, t) { var off = (back ? 1 : -1) * P * t + shift; return ((((back ? off : -off) / P) % 1 + 1) % 1).toFixed(6); }
    el.setAttribute('points', pointsAttr(pts));
    el.setAttribute('data-dash-t', at(DASH_PERIOD, j.t));
    el.setAttribute('data-dash-w', at(100, j.w || 0));
    el.setAttribute('data-dash-side', String((j.side || 0) * (mirrored ? -1 : 1)));
    el.setAttribute('data-dash-dir', String(j.drawn));
    el.setAttribute('data-dash-sign', String(j.drawn));
    if (isFinite(j.offset)) el.setAttribute('stroke-dashoffset', (j.offset + shift).toFixed(2));   // where a held line's dashes stand
    if (el.__dress) el.__dress.key = el.__dress.base = null;   // its marks are placed again
  }
  function follow(el, s, noDash) {
    el.setAttribute('stroke', s.flow);
    if (s.speed > 0) setFlowSpeed(el, s.speed, s.rev, s.sys);
    el.style.animationPlayState = s.moving ? 'running' : 'paused';
    dress(el, noDash ? { phase: s.phase, temp: s.temp, v: s.v, strat: s.strat, moving: s.moving, noDash: true, pool: s.pool } : s);
  }
  /* A STEAM FRACTION THAT JUMPS IS DRAWN OVER A FEW PAINTS (at 3600x one update carries six plant minutes). One step per
   * update: small moves pass straight through; a jump closes 40 % of the gap, at most a fifth of the range. `now` = no easing:
   * the first picture, a paused clock, a rewind, a load, another plant. */
  function easer() {
    var cur = {};
    return function (key, want, now) {
      var d = want - cur[key];
      return (cur[key] = now || !isFinite(d) || Math.abs(d) <= 0.02 ? want : cur[key] + Math.max(-0.2, Math.min(0.2, Math.abs(d) < 0.05 ? (d < 0 ? -0.02 : 0.02) : d * 0.4)));
    };
  }

  /* THE PIPE'S STEEL AND THE LIGHT ON IT (owner, 2026-12-23: "bring them up to the level of the rest of the reworked plant"): cut
   * steel, then the dark line the machines have round their water; no room for the line on a small pipe (width 0 = not drawn). */
  function wallStrokes(d, w) { return [[WALL, d + 2 * w], [EDGE, d > 6 ? d + 1 : 0]]; }
  // offset / d, width / d, colour, opacity, offset / wall: the lit edge of the steel, the shade low in the water, the light high in it
  var SHEEN = [[-0.5, 0, '#c4d3dc', 0.9, -0.62], [0.33, 0.34, '#060a0e', 0.26], [-0.25, 0.17, '#ffffff', 0.34]];
  /* A pipe's corners as bends with a proper radius (centre line): the same polyline, each corner replaced by the points of an arc,
   * so everything that follows the line (marks, settled layers, joints) follows the bend. `keep`: how much of a run's first and last
   * stretch stays straight, for the flange on it. */
  function bend(pts, d, keep) {
    if (keep == null) keep = 4;
    pts = plumb(pts);
    var R = Math.max(8, d * 1.2), out = [pts[0]], weld = [], hw = d * 0.7 + 0.5;
    function unit(a, b) { var x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y) || 1; return [x / l, y / l, l]; }
    for (var i = 1; i < pts.length - 1; i++) {
      var p = pts[i], u = unit(pts[i - 1], p), v = unit(p, pts[i + 1]), th = Math.acos(Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1])));
      if (th < 0.05) { out.push(p); continue; }
      var room = Math.min(u[2] * (i === 1 ? 1 : 0.5) - (i === 1 ? keep : 0), v[2] * (i === pts.length - 2 ? 1 : 0.5) - (i === pts.length - 2 ? keep : 0));
      if (room < 0.5) { out.push(p); continue; }   // no room to bend: a square corner, never an arc run backwards
      var t = Math.min(R * Math.tan(th / 2), room), r = t / Math.tan(th / 2), s = u[0] * v[1] - u[1] * v[0] < 0 ? -1 : 1, n = Math.max(2, Math.ceil(th / 0.26));
      var a = [p[0] - u[0] * t, p[1] - u[1] * t], c = [a[0] - u[1] * r * s, a[1] + u[0] * r * s];
      for (var k = 0; k <= n; k++) { var f = s * th * k / n, x = a[0] - c[0], y = a[1] - c[1]; out.push([c[0] + x * Math.cos(f) - y * Math.sin(f), c[1] + x * Math.sin(f) + y * Math.cos(f)]); }
      var b = out[out.length - 1];
      weld.push([[a[0] - u[1] * hw, a[1] + u[0] * hw], [a[0] + u[1] * hw, a[1] - u[0] * hw]], [[b[0] - v[1] * hw, b[1] + v[0] * hw], [b[0] + v[1] * hw, b[1] - v[0] * hw]]);
    }
    out.push(pts[pts.length - 1]);
    if (pts.length < 3) return pts;
    out.weld = weld;
    return out;
  }
  /* A corner lies on its end's own line, and none lies on the end itself: a port stands on a whole px, the corner was worked out to a part of one,
   * and the run between them sloped by that part, or doubled back over it. */
  function plumb(pts) {
    if (pts.length < 3) return pts;
    var q = pts.map(function (p) { return [p[0], p[1]]; }), n = q.length - 1;
    [[0, 1], [n, n - 1]].forEach(function (e) { var a = q[e[0]], w = q[e[1]], x = Math.abs(w[0] - a[0]), y = Math.abs(w[1] - a[1]); if (x < 1 && y >= 1) w[0] = a[0]; else if (y < 1 && x >= 1) w[1] = a[1]; });
    return q.filter(function (p, i) { return !i || i === n || (Math.hypot(p[0] - q[i - 1][0], p[1] - q[i - 1][1]) >= 1.5 && Math.hypot(p[0] - q[n][0], p[1] - q[n][1]) >= 1.5); });
  }
  /* the line moved o px off the centre, minus = the side the light is on (above, or left of a riser). Through a bend that swaps the
   * sides it crosses over, as a reflection on a bent pipe does. */
  function lit(pts, o, split, mirror) {   // mirror: drawn in a picture that is turned left to right, where the light must still come from the left
    var n = pts.length, seg = [], i;
    for (i = 1; i < n; i++) { var x = pts[i][0] - pts[i - 1][0], y = pts[i][1] - pts[i - 1][1], l = Math.hypot(x, y) || 1, nx = -y / l, ny = x / l; seg.push({ n: [nx, ny], l: l, s: nx * (mirror ? -0.45 : 0.45) + ny * 0.9 > 0 ? 1 : -1 }); }
    // straight runs keep their own side; the short chords of a bend pass from one to the other
    var long = seg.map(function (q, k) { return q.l > 5 || n === 2 || ((k === 0 || k === n - 2) && Math.min(Math.abs(q.n[0]), Math.abs(q.n[1])) < 0.001); }), sg = seg.map(function (q, k) {
      if (long[k]) return q.s;
      var a = k, b = k; while (a >= 0 && !long[a]) a--; while (b < seg.length && !long[b]) b++;
      if (a < 0 || b >= seg.length) return a < 0 ? (b < seg.length ? seg[b].s : q.s) : seg[a].s;
      var m = b - a; return seg[a].s + (seg[b].s - seg[a].s) * (k - a) / m;
    });
    var out = [[]];
    pts.forEach(function (p, k) {
      var A = seg[Math.max(0, k - 1)], B = seg[Math.min(seg.length - 1, k)], sa = sg[Math.max(0, k - 1)], sb = sg[Math.min(sg.length - 1, k)];
      if (split && Math.abs(sa) < 1 && Math.abs(sb) < 1) { if (out[out.length - 1].length) out.push([]); return; }
      /* a square corner that takes the light to the other side: one run ends there and the next begins, or it would cross the pipe on the slant all the way along */
      if (sa !== sb && Math.abs(sa) === 1 && Math.abs(sb) === 1) { out[out.length - 1].push([p[0] + A.n[0] * o * sa, p[1] + A.n[1] * o * sa]); out.push([[p[0] + B.n[0] * o * sb, p[1] + B.n[1] * o * sb]]); return; }
      if (split && sa !== sb) { sa = sb = Math.abs(sa) === 1 ? sa : sb; if (k && Math.abs(sg[k - 1]) < 1 && out[out.length - 1].length) out.push([]); }
      var mx = A.n[0] + B.n[0], my = A.n[1] + B.n[1], ml = Math.hypot(mx, my) || 1, e = o * (sa + sb) / 2;
      out[out.length - 1].push([p[0] + mx / ml * e, p[1] + my / ml * e]);
    });
    return out.filter(function (r) { return r.length > 1; });
  }

  function createKit(h) {
    ensureStyles();

    // A pipe run. o: { key, (x1,y1,x2,y2 | points:[[x,y]..]), d, fluid, flow, dir, speed, wall }
    //   d     pipe (bore) diameter        default 12
    //   fluid preset name or {bore,flow}  default coldWater
    //   flow  false to disable animation  default true
    //   dir   +1 forward / -1 reverse     default +1
    //   speed relative flow speed         default 1
    function pipe(o) {
      var d = o.d || 12;
      var fl = resolveFluid(o.fluid);
      var wall = o.wall == null ? Math.max(1.5, d * 0.2) : o.wall;
      var P = ptArray(o), pts = str(P);
      var kids = [
        h('g', { key: 'case', stroke: WALL, 'data-role': 'pipe-wall' }, wallStrokes(d, wall).filter(function (w) { return w[1] > 0; }).map(function (w) { return line(pts, w[1], w[0]); })),
        h('polyline', { key: 'bore', points: pts, fill: 'none', stroke: fl.bore, strokeWidth: d, strokeLinecap: 'butt', strokeLinejoin: 'bevel' })
      ];
      if (o.flow !== false && !fl.empty) {
        kids.push(flowLine(o, d, fl));
      }
      if (o.sheen !== false && !fl.empty) kids.push(sheen(P, d, wall, o.mirror));
      return h('g', { key: o.key }, kids);
    }
    function line(pts, w, col, op) { return h('polyline', { points: pts, fill: 'none', stroke: col, strokeWidth: +w.toFixed(2), strokeOpacity: op == null ? undefined : op, strokeLinecap: 'butt', strokeLinejoin: 'bevel' }); }
    /* light on a round pipe, laid over the water and its marks */
    function sheen(P, d, wall, mirror, part) {   // part: 'wall' or 'water' alone
      var kids = [];
      SHEEN.forEach(function (q, i) {
        if (part && (part === 'wall') !== !!q[4]) return;
        if (d < 6 && i === 1) return;   // no room for shade on a small pipe
        // on the wall (q[4]) the light stops at a bend that takes it to the other side; in the water it crosses over
        lit(P, q[0] * d + (q[4] || 0) * wall, !!q[4], mirror).forEach(function (run) { kids.push(line(str(run), Math.max(0.7, q[1] * d), q[2], q[3])); });
      });
      return h('g', { key: 'sheen', 'data-role': 'pipe-sheen' }, kids);
    }
    // the dashes alone: pipe()'s third stroke, and a component's own line that carries on from a pipe (its nozzle, bore or riser)
    function flowLine(o, d, fl) {
        d = d || o.d || 12; fl = fl || resolveFluid(o.fluid);
        // 1.04s per dash period == the old 10.4s per ten periods, so speeds are unchanged
        var cyc = DASH_CYCLE_S / (o.speed || 1);
        var ph = dashPhase(ptArray(o), o.dir == null ? 1 : o.dir, cyc, o.phaseX, o.phaseY, o.d === 12 && !((window.RD || {}).BoardChoice && window.RD.BoardChoice.classic));
        return h('polyline', {
          key: 'flow', points: pointsAttr(ph.pts),
          fill: 'none', stroke: fl.flow,
          strokeWidth: Math.max(2, d * 0.42), strokeLinecap: 'round', strokeLinejoin: 'bevel',
          strokeDasharray: '10 15', strokeDashoffset: ph.offset,
          'data-dash-t': ph.t.toFixed(6), 'data-dash-dir': String(ph.dir), 'data-dash-w': ph.w.toFixed(6), 'data-d': String(d), 'data-dash-side': String(sideOf(ph.pts)),
          // The shared clock (flowTick) animates every element carrying data-dash-cyc; a
          // paused line holds via animationPlayState, same flag pwr_board always wrote.
          'data-dash-cyc': cyc.toFixed(4), 'data-dash-sign': String(ph.dir),
          style: o.paused ? { animationPlayState: 'paused' } : {}
        });
    }

    // Flange bar centered at (x,y), with a standard bolt pair. angle = pipe direction in degrees.
    function flange(o) {
      var d = o.d || 12;
      var over = o.over == null ? Math.max(4, d * 0.4) : o.over;
      var t = o.t == null ? Math.max(3.5, d * 0.32) : o.t;
      var len = d + over * 2;
      var bx = d / 2 + over / 2;   // bolt offset toward each flange end
      return h('g', {
        key: o.key,
        transform: 'translate(' + o.x + ',' + o.y + ') rotate(' + (90 - (o.angle || 0)) + ')'
      }, [
        h('rect', { key: 'bar', 'data-role': 'flange', x: -len / 2, y: -t / 2, width: len, height: t, rx: 1, fill: FLANGE, stroke: EDGE, strokeWidth: 1 }),
        h('path', { key: 'bolts', d: 'M' + -bx + ',0 h0.01 M' + bx + ',0 h0.01', fill: 'none', stroke: BOLT, strokeWidth: 2.8, strokeLinecap: 'round' })   // both in one stroke
      ]);
    }

    // Connection stub on a component edge: a short pipe + a flange at its free (mating) end.
    // dir points AWAY from the component: 'up' | 'down' | 'left' | 'right'.
    // out: true = fluid flows OUT of the component, false = INTO it (overrides default).
    // Returns { el, tip:[x,y] } so callers know exactly where the mating pipe should land.
    function stub(o) {
      var d = o.d || 12, len = o.len == null ? d + 8 : o.len;
      var x = o.x, y = o.y, ex = x, ey = y, ang = 0, fdir = 1;
      if (o.dir === 'up') { ey = y - len; ang = 90; fdir = -1; }
      else if (o.dir === 'down') { ey = y + len; ang = 90; fdir = 1; }
      else if (o.dir === 'left') { ex = x - len; ang = 0; fdir = -1; }
      else { ex = x + len; ang = 0; fdir = 1; }
      if (o.out != null) fdir = o.out ? 1 : -1;
      var el = h('g', { key: o.key }, [
        pipe({ key: 'p', x1: x, y1: y, x2: ex, y2: ey, d: d, fluid: o.fluid, flow: o.flow, dir: fdir, speed: o.speed }),
        flange({ key: 'f', x: ex, y: ey, angle: ang, d: d })
      ]);
      return { el: el, tip: [ex, ey] };
    }

    // Tee/junction marker where a pipe taps into another pipe. o: { key, x, y, d, fluid }
    function junction(o) {
      var d = o.d || 12;
      var fl = resolveFluid(o.fluid);
      var wall = Math.max(1.5, d * 0.2);
      return h('g', { key: o.key }, [
        h('circle', { key: 'o', cx: o.x, cy: o.y, r: d / 2 + wall + 1, fill: WALL, stroke: EDGE, strokeWidth: 1 }),
        h('circle', { key: 'i', cx: o.x, cy: o.y, r: d / 2, fill: fl.bore }),
        h('circle', { key: 'c', cx: o.x, cy: o.y, r: Math.max(1.4, d * 0.18), fill: fl.flow, opacity: 0.9 })
      ]);
    }

    return { pipe: pipe, flowLine: flowLine, flange: flange, stub: stub, junction: junction, bend: bend, sheen: sheen, wallStrokes: wallStrokes, dashPhase: dashPhase, setFlowSpeed: setFlowSpeed, DASH_PERIOD: DASH_PERIOD, DASH_CYCLE_S: DASH_CYCLE_S, FLUIDS: FLUIDS, SIZES: SIZES, STUB_LEN: STUB_LEN, phaseTempColor: phaseTempColor, TEMP_MIN_C: TEMP_MIN_C, WATER_MAX_C: WATER_MAX_C };
  }

  // watchScale(svgEl, onChange): reports the svg's LAYOUT scale (CSS px per viewBox
  // unit, min of both axes -- matches preserveAspectRatio 'meet'). Uses computed
  // style, so canvas pan/zoom transforms do NOT affect it. Components use this to
  // draw controls/connectors at a fixed on-screen size regardless of tile resizing.
  // Returns a cleanup function.
  function watchScale(svgEl, onChange) {
    function compute() {
      if (!svgEl || !svgEl.isConnected) return;
      var vb = svgEl.viewBox && svgEl.viewBox.baseVal;
      if (!vb || !vb.width || !vb.height) return;
      var cs = getComputedStyle(svgEl);
      var w = parseFloat(cs.width), hh = parseFloat(cs.height);
      if (!w || !hh) return;
      var s = Math.min(w / vb.width, hh / vb.height);
      if (s > 0.01 && isFinite(s)) onChange(s);
    }
    var ro = new ResizeObserver(function () { compute(); });
    ro.observe(svgEl);
    compute();
    return function () { ro.disconnect(); };
  }

  /* PAINT MODE: NOTHING MOVES BETWEEN PAINTS, AND NOTHING IS PROMOTED (owner, 2026-12-23: "Still getting strobing of some
   * elements like the strip chart, instructor block and vital gauge strip."; the computer's policy blocks hardware
   * acceleration, so this is its permanent state). MEASURED, software drawing at 2391x1293, a loss of the grid at full power:
   *   - an unacknowledged critical alarm's flash ran on the compositor. It promoted itself and everything over it (3 layers ->
   *     7, one of them 1792x986) and made the browser draw the whole window 59 times a second, from 10 without it;
   *   - each valve stroke's 0.4 s transform transition did the same to every tile drawn after it: 33 layers;
   * WHAT THIS IS AND IS NOT: it brings the redraws down to about 11 a second and the page to 2 layers. That this is what he sees as strobing
   * is a guess. A frame drawn without a tile (short of tile memory) does lose the vital strip, the middle of the board or the strip chart,
   * a tile being the window's width by a quarter of its height, but at 64 MB the strip chart went in 3 of 35 frames before and 2 of 31
   * after: no difference shown, and never seen on his machine from here. Not confirmed cured until he says so.
   * So in this mode there are no transitions, no promotion hints and no flash animations. ONE CLASS on the root blinks every
   * alarm flash, all in step, 0.45 s on and off, changed on a paint that was coming anyway (on its own only while none comes,
   * the plant paused). The rules are here, not in a stylesheet, so all three boards get them. A frozen board holds its own
   * flashes, and reduced motion keeps its standing cues, both as in clock mode. Gate: verify_paint_strobe.js. */
  var BLINK_MS = 450, BLINK_WAIT_MS = 250, blinkDue = 0;
  var BLINK_FULL = ['.alarm-tile.unack.crit::after', '#simpleBoard .sbd-trip.lit::after', '.bd-scram.limit::after'];
  var BLINK_DIM = ['.bd-btn.bd-actuated', '.bd-btn.bd-msg.bd-unack', '.bd-value.bd-val-hfas', '.gauge.alarm .g-value', '.pd-row.subcool .pv.alarm'];
  function enterPaint(forced) {
    if (flowMode === 'paint') return;
    flowMode = 'paint';
    canLeave = forced !== true && hasGraphicsCard(); fastSinceMs = 0; probeAtMs = performance.now();
    needMs = needMs ? Math.min(NEED_MAX_MS, needMs * 4) : NEED_FIRST_MS;
    var R = 'html.rd-paint ', B = 'html.rd-paint.rd-blink ', all = BLINK_FULL.concat(BLINK_DIM), css = paintCss = document.createElement('style');
    function each(pre, list) { return list.map(function (x) { return pre + x; }).join(','); }
    css.textContent =
      R + '*,' + R + '*::before,' + R + '*::after{transition:none!important;will-change:auto!important}' +
      each(R, all) + '{animation:none!important}' +
      R + '.bd-focus-ol.on{animation:none!important;opacity:.9}' + R + '.bd-focus-ol.bd-out{animation:none!important;opacity:0}' +
      '@media (prefers-reduced-motion: no-preference){' + each(B, BLINK_FULL) + '{opacity:1!important}' +
      each(B, BLINK_DIM) + '{opacity:.45!important}' + each(B + '.bd-frozen ', BLINK_DIM) + '{opacity:1!important}}';
    (document.head || document.documentElement).appendChild(css);
    document.documentElement.classList.add('rd-paint');
    var some = all.map(function (x) { return x.replace('::after', ''); }).join(',');
    blinkTimer = setInterval(function () {
      if (!document.querySelector(some)) return;
      var due = blinkDue = performance.now();
      setTimeout(function () { if (blinkDue === due) blink(); }, BLINK_WAIT_MS);
    }, BLINK_MS);
  }
  /* A COMPUTER WITH A GRAPHICS CARD GETS OUT AGAIN (critic 2026-12-23). The latch was for the rest of the session, so 3 slow seconds, a scan
   * or a call starting, cost valve slides and smooth motion until a reload. MEASURED: 5 s of CPU throttling, then none for 60 s, still paint
   * mode. Now, every PROBE_EVERY_MS, three frames are timed from a paint; when all are under PROBE_FAST_MS for `needMs` on end the clock comes
   * back. It cannot flap: each new latch asks four times as long a stretch (30 s, 2 min, 8 min, 32 min, then an hour). A browser that draws in
   * software (no WebGL, or WebGL with a performance caveat) never leaves: with nothing moving its frames look fast, and the clock is what
   * makes them slow. Neither does a gate that forced the mode. */
  var PROBE_EVERY_MS = 5000, PROBE_FAST_MS = 40, NEED_FIRST_MS = 30000, NEED_MAX_MS = 3600000;
  var needMs = 0, fastSinceMs = 0, probeAtMs = 0, probing = false, canLeave = false, blinkTimer = 0, paintCss = null;
  function hasGraphicsCard() {
    try {
      var c = document.createElement('canvas'), o = { failIfMajorPerformanceCaveat: true }, gl = c.getContext('webgl2', o) || c.getContext('webgl', o);
      if (!gl) return false;
      var x = gl.getExtension('WEBGL_debug_renderer_info'), n = String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER)), l = gl.getExtension('WEBGL_lose_context');
      if (l) l.loseContext();
      return !/swiftshader|llvmpipe|software|basic render/i.test(n);
    } catch (e) { return false; }
  }
  function maybeLeavePaint() {
    var now = performance.now();
    if (!canLeave || probing || now - probeAtMs < PROBE_EVERY_MS) return;
    probing = true; probeAtMs = now;
    var last = now, worst = 0, n = 0;
    requestAnimationFrame(function f() {
      var at = performance.now(); worst = Math.max(worst, at - last); last = at;
      if (++n < 3) { requestAnimationFrame(f); return; }
      probing = false;
      if (document.visibilityState === 'hidden' || (document.hasFocus && !document.hasFocus())) { fastSinceMs = 0; return; }   // the browser's own throttling, not this machine; away time is not fast time
      probed(worst, at);
    });
  }
  function probed(worst, at) {
    if (flowMode !== 'paint' || !canLeave) return;
    if (worst > PROBE_FAST_MS) { fastSinceMs = 0; return; }
    if (!fastSinceMs) fastSinceMs = at;
    else if (at - fastSinceMs >= needMs) leavePaint();
  }
  function leavePaint() {
    flowMode = 'clock'; slowSinceMs = 0; animEma = 0; animSkip = 0; blinkDue = 0;
    clearInterval(blinkTimer);
    if (paintCss) paintCss.remove();
    document.documentElement.classList.remove('rd-paint', 'rd-blink');
  }
  function blink() { blinkDue = 0; document.documentElement.classList.toggle('rd-blink'); }

  /* Called from the app's paint rAF every painted broadcast; a no-op unless paint-locked. */
  function paintTick() { if (flowMode !== 'paint') return; if (blinkDue) blink(); flowTick(true); maybeLeavePaint(); }
  window.StdPipe = { STEAM: toHex(STEAM), steamFlow: steamFlow, frothAt: frothAt, pointsAttr: pointsAttr, dress: dress, streakPath: streakPath, PITCH: PITCH, LANES: LANES, measure: measure, apart: apart, comets: comets, tailOf: tailOf, flowRate: flowRate, lane: lane, mixture: mixture, smooth: ss, beat: function (f) { beats.add(f); return function () { beats.delete(f); }; }, markOf: markOf, fluidAt: fluidAt, settledAt: settledAt, steamShare: steamShare, BUBBLE: toHex(BUBBLE), seat: seat, follow: follow, easer: easer, wantsStill: wantsStill, paintTick: paintTick, paintSettle: paintSettle, flowMode: function () { return flowMode; },
    _forcePaintLock: function () { enterPaint(true); }, _latch: function (card) { enterPaint(); if (card != null) canLeave = !!card; return { canLeave: canLeave, needS: needMs / 1000 }; }, _probed: probed, _hasCard: hasGraphicsCard, _holdClock: function () { heldClock = true; } /* gates: grade clock mode on a throttled page */, _dressedCount: function () { return dressed.size; }, _writeDashes: writeDashes, _advanceClock: advanceClock, _resetClock: function () { flowClockMs = 0; flowPhase = {}; flowCyc = {}; rateWant = {}; rateNow = {}; told = {}; }, _inlCount: function () { return inlEls.size; }, _inlStats: function () { return inlStats; }, _inlOff: function (v) { inlOff = !!v; if (inlOff) inlReleaseAll(); }, _inlRefresh: function (n) { var o = INL_REFRESH; if (n) INL_REFRESH = n; return o; }, syncAlarmFlashes: syncAlarmFlashes, createKit: createKit, watchScale: watchScale, dashPhase: dashPhase, setFlowSpeed: setFlowSpeed, DASH_PERIOD: DASH_PERIOD, DASH_CYCLE_S: DASH_CYCLE_S, FLUIDS: FLUIDS, SIZES: SIZES, STUB_LEN: STUB_LEN, phaseTempColor: phaseTempColor, TEMP_MIN_C: TEMP_MIN_C, WATER_MAX_C: WATER_MAX_C };
})();
