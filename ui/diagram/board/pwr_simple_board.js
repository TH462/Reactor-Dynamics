/* pwr_simple_board.js — RD.PwrSimpleBoard, the Simplified PWR board (#950 Phase 1b, layout A).
 *
 * Same mount/render/unmount surface as RD.PwrBoard, so ui/app.js swaps one for the other and
 * nothing else changes. Layout comes from pwr_simple_board_data.js; equipment and tiles are the
 * real RD.BoardComps, fed by RD.PwrBoardDriver.compProps (the full board's own prop builder).
 *
 * New here: the SLIDER (every setpoint, owner 2026-12-16), the hold-to-move rod buttons with a
 * read-only position bar, the flashing REACTOR TRIP button (owner 2026-12-16: "when we would be
 * hitting an automatic trip it should start flashing the scram button"), and the reactivity strip.
 *
 * HR5: every command goes out through ctx.cmd (ui/app.js cmd -> service.handleCommand).
 * HR1: readouts read `instruments`; control positions read `control_state` (the operator's own
 * demand); the reactivity strip reads `true_state.reactivity_terms_pcm` and says so on its face —
 * no plant has an instrument for it.
 */
(function () {
  'use strict';
  var RD = window.RD = window.RD || {};

  var host = null, ctx = null, root = null, world = null, stage = null, under = null, ro = null;
  var mounted = false, last = null, sc = 1, stageSc = 1;
  var C = {}, tilesI = [], sliders = {}, readouts = [], pipesDrawn = {}, kit = null;
  var trip = null, rodUI = null, feedUI = null, rx = null, relief = null, autoFill = null, pumps = null;
  var heldRod = 0, wouldTripPrev = false;

  function D() { return window.RD_PWR_SIMPLE_BOARD_DOC; }
  function fullItem(id) { var a = (window.RD_PWR_BOARD_DOC && window.RD_PWR_BOARD_DOC.items) || []; for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; return null; }
  function drv() { return RD.PwrBoardDriver || null; }
  function cmd(c) { return (ctx && ctx.cmd) ? ctx.cmd(c) : undefined; }
  function el(tag, cls, html, style) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; if (style) e.style.cssText = style; return e; }
  function env() { return { h: RD.BoardH.h, uid: RD.BoardH.uid, StdPipe: window.StdPipe, onControl: function () {} }; }
  function CS(s) { return (s && s.control_state) || {}; }
  function IN(s) { return (s && s.instruments) || {}; }
  function TS(s) { return (s && s.true_state) || {}; }
  function F(c) { return c * 9 / 5 + 32; }
  function psi(mpa) { return mpa * 145.038; }
  function fin(v) { return typeof v === 'number' && isFinite(v); }
  function fmt(v, d) { if (!fin(v)) return '—'; var r = (+v).toFixed(d || 0); return r === '-0' ? '0' : r; }
  function rodGroup(s, id) { var g = CS(s).rod_groups || []; for (var i = 0; i < g.length; i++) if (g[i].id === id) return g[i]; return null; }
  function chan(s, id) { var a = ((s && s.automation) || {}).channels || []; for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; return null; }
  function feedAuto(s) { return CS(s).feed_coupled === true; }
  var GPM_FEED = 1000, GPM_FEED_PER_PCT = 10;   // the full board's feed scale (pwr_board_wiring.js)

  // ------------------------------------------------------------------ the controls
  /* Slider specs. get = the operator's setting (control_state); act = where the plant is
   * (instrument / delivered), drawn as the white triangle; send = the command. */
  var CTL = {
    boron:   { label: 'TARGET', unit: 'ppm', lo: 0, hi: 2000, step: 5,
               get: function (s) { var c = chan(s, 'boron_conc'); return c && fin(c.setpoint) ? c.setpoint : IN(s).boron_analyzer; },
               act: function (s) { return IN(s).boron_analyzer; },
               send: function (v) { cmd({ action: 'set_auto_setpoint', channel_id: 'boron_conc', value: v, engage: true }); } },
    load:    { label: 'LOAD', unit: 'MWe', lo: 0, hi: 120, step: 1,
               get: function (s) { var c = CS(s); return fin(c.load_cmd_mwe) ? c.load_cmd_mwe : c.load_target_mwe; },
               act: function (s) { return IN(s).mwe_output; },
               send: function (v) { cmd({ action: 'set_load_target', mwe: v }); } },
    feed:    { label: 'DEMAND', autoLabel: 'FLOW (MATCHING STEAM)', unit: 'gpm', lo: 0, hi: 1300, mid: 650, step: 10,
               get: function (s) { if (feedAuto(s)) return (IN(s).fw_flow || 0) * GPM_FEED; var c = CS(s); var d = fin(c.feed_asked_pct) ? c.feed_asked_pct : c.feed_demand_pct; return (fin(d) ? d : 0) * GPM_FEED_PER_PCT; },
               act: function (s) { return (IN(s).fw_flow || 0) * GPM_FEED; },
               off: feedAuto,
               send: function (v) { cmd({ action: 'set_feedwater_flow', pct: v / GPM_FEED_PER_PCT }); } },
    /* Thumb = the operator's manual demand (`heater_demand_pct`); triangle = DELIVERED power
     * (`heater_power_pct`), which a shed takes to zero while the demand stands (critic M1). */
    heaters: { label: 'HEATERS', unit: '%', lo: 0, hi: 100, step: 1,
               get: function (s) { var c = CS(s); return fin(c.heater_demand_pct) ? c.heater_demand_pct : c.heater_power_pct; },
               act: function (s) { return CS(s).heater_power_pct; },
               off: function (s) { return CS(s).heater_auto === true; },
               warn: function (s) { return CS(s).heaters_shed === true ? 'SHED' : null; },
               send: function (v) { cmd({ action: 'set_heater', power_pct: v }); } },
    spray:   { label: 'SPRAY', unit: '%', lo: 0, hi: 100, step: 1,
               get: function (s) { var c = CS(s); return fin(c.spray_demand_pct) ? c.spray_demand_pct : c.spray_valve_pct; },
               act: function (s) { return CS(s).spray_valve_pct; },
               off: function (s) { return CS(s).spray_auto === true; },
               send: function (v) { cmd({ action: 'set_spray', pct: v }); } }
  };

  /* THE SLIDER — a new board item kind. Thumb = the setting; the fill runs to it; the white
   * triangle under the track is the plant's own value; the tick is mid-range. Drag or click to
   * set (sent on release), arrow keys step (sent each press). A sent value is held on the thumb
   * until the plant's control_state agrees, so the thumb never jumps back while the command lands. */
  function buildSlider(parent, y, key) {
    var sp = CTL[key];
    var mid = sp.mid != null ? sp.mid : Math.round((sp.lo + sp.hi) / 2);
    var w = el('div', 'sbd-sl', null, 'top:' + y + 'px');
    w.setAttribute('data-sb-slider', key);
    w.innerHTML = '<div class="hdr"><span class="lbl"></span><span class="val"><b></b><span class="u">' + sp.unit + '</span></span></div>' +
      '<div class="trk" tabindex="0" role="slider" aria-valuemin="' + sp.lo + '" aria-valuemax="' + sp.hi + '"><div class="fill"></div><div class="mid"></div><div class="act"></div><div class="thumb"></div></div>' +
      '<div class="scale mono"><span>' + sp.lo + '</span><span>' + mid + '</span><span>' + sp.hi + '</span></div>';
    parent.appendChild(w);
    var trk = w.querySelector('.trk'), fill = w.querySelector('.fill'), thumb = w.querySelector('.thumb'), act = w.querySelector('.act');
    var lbl = w.querySelector('.lbl'), val = w.querySelector('.val b');
    var drag = null, held = null, cur = null, isOff = false;
    function pct(v) { return Math.max(0, Math.min(100, (v - sp.lo) / (sp.hi - sp.lo) * 100)); }
    function snap(v) { v = Math.round(v / sp.step) * sp.step; return Math.max(sp.lo, Math.min(sp.hi, v)); }
    function draw(v) { var p = pct(v); fill.style.width = p + '%'; thumb.style.left = p + '%'; val.textContent = fmt(v, 0); trk.setAttribute('aria-valuenow', fmt(v, 0)); }
    function fromX(cx) { var r = trk.getBoundingClientRect(); return snap(sp.lo + (cx - r.left) / Math.max(1, r.width) * (sp.hi - sp.lo)); }
    function commit(v) { held = { v: v, t: Date.now() }; draw(v); sp.send(v); }
    trk.addEventListener('pointerdown', function (e) {
      if (isOff) return;
      e.preventDefault(); try { trk.setPointerCapture(e.pointerId); } catch (x) {}
      drag = fromX(e.clientX); draw(drag); trk.focus({ preventScroll: true });
    });
    trk.addEventListener('pointermove', function (e) { if (drag == null) return; drag = fromX(e.clientX); draw(drag); });
    function end() { if (drag == null) return; var v = drag; drag = null; commit(v); }
    trk.addEventListener('pointerup', end);
    trk.addEventListener('pointercancel', end);
    trk.addEventListener('keydown', function (e) {
      if (isOff) return;
      var k = e.key, base = held ? held.v : (cur != null ? cur : sp.lo), big = sp.step * 10;
      var v = k === 'ArrowRight' || k === 'ArrowUp' ? base + sp.step : k === 'ArrowLeft' || k === 'ArrowDown' ? base - sp.step
            : k === 'PageUp' ? base + big : k === 'PageDown' ? base - big : null;
      if (v == null) return;
      e.preventDefault(); e.stopPropagation(); commit(snap(v));
    });
    return {
      el: w, key: key,
      update: function (s) {
        isOff = !!(sp.off && sp.off(s));
        w.classList.toggle('off', isOff);
        var wn = sp.warn ? sp.warn(s) : null;
        lbl.textContent = (isOff && sp.autoLabel ? sp.autoLabel : sp.label + (isOff ? ' (AUTO)' : '')) + (wn ? ' · ' + wn : '');
        w.classList.toggle('warn', !!wn); w.setAttribute('data-warn', wn || '');
        var v = sp.get(s); cur = fin(v) ? v : null;
        if (held && (isOff || (cur != null && Math.abs(cur - held.v) <= sp.step / 2) || Date.now() - held.t > 2500)) held = null;
        if (drag == null) draw(held ? held.v : (cur != null ? cur : sp.lo));
        var a = sp.act(s);
        act.style.display = fin(a) ? '' : 'none';
        if (fin(a)) act.style.left = pct(a) + '%';
      },
      // test seam: set as a player would, through the same commit path
      set: function (v) { commit(snap(v)); }
    };
  }

  function buildRodBar(parent, y, gid) {
    gid = gid || 'control_rods';
    var w = el('div', 'sbd-rodbar', '<div class="hdr"><span class="lbl">POSITION</span><span class="val"><b>—</b><span class="u">steps</span></span></div>' +
      '<div class="bar"><div class="fill"></div></div><div class="scale mono"><span>0</span><span class="mx">627</span></div>', 'top:' + y + 'px');
    parent.appendChild(w);
    var fill = w.querySelector('.fill'), val = w.querySelector('.val b'), mx = w.querySelector('.mx');
    return { update: function (s) {
      var g = rodGroup(s, gid); if (!g) return;
      var mxs = g.max_steps || 627;
      fill.style.width = Math.max(0, Math.min(100, g.steps / mxs * 100)) + '%';
      val.textContent = fmt(g.steps, 0); mx.textContent = String(mxs);
    } };
  }
  /* hold-to-move, one group at a time: heldRod is the direction, heldGid the group. The board drives only
   * the control rods (the shutdown rods have no board control, owner 2026-12-16; Reset pulls them). */
  var heldGid = 'control_rods';
  function rodStart(dir, gid) {
    gid = gid || 'control_rods';
    if (heldRod === dir && heldGid === gid) return; if (heldRod) rodStop();
    heldRod = dir; heldGid = gid;
    cmd(gid === 'shutdown_rods' ? { action: 'rod_start', group_id: gid, direction: dir }
                                         : { action: 'rod_start', group_id: gid, direction: dir, speed: 'normal' });
  }
  function rodStop() { if (!heldRod) return; heldRod = 0; cmd({ action: 'rod_stop', group_id: heldGid }); }
  function buildRodButtons(parent, y, gid) {
    gid = gid || 'control_rods';
    var sd = gid === 'shutdown_rods', attr = sd ? 'data-sb-sd' : 'data-sb-rod', nm = sd ? 'shutdown rods' : 'control rods';
    var w = el('div', 'sbd-row', null, 'top:' + y + 'px');
    var bin = el('button', 'bd-btn sbd-btn sbd-rod', '◀ IN'), bout = el('button', 'bd-btn sbd-btn sbd-rod', 'OUT ▶');
    bin.setAttribute(attr, 'in'); bout.setAttribute(attr, 'out');
    bin.title = 'Hold to drive the ' + nm + ' IN (less power)' + (sd ? ' — about 3 seconds all the way' : '');
    bout.title = sd ? 'Hold to pull the shutdown rods OUT — about 3 seconds all the way. Only with the control rods fully IN.'
                    : 'Hold to drive the control rods OUT (more power)';
    [[bin, -1], [bout, 1]].forEach(function (p) {
      var b = p[0], d = p[1];
      function mine() { return heldRod === d && heldGid === gid; }
      b.addEventListener('pointerdown', function (e) { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (x) {} rodStart(d, gid); });
      ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (ev) { b.addEventListener(ev, function () { if (mine()) rodStop(); }); });
      b.addEventListener('keydown', function (e) { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); rodStart(d, gid); } });
      b.addEventListener('keyup', function (e) { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (mine()) rodStop(); } });
      b.addEventListener('blur', function () { if (mine()) rodStop(); });
      w.appendChild(b);
    });
    parent.appendChild(w);
    return { update: function (s) {
      var g = rodGroup(s, gid) || {};
      bin.classList.toggle('bd-active', !!g.moving && g.direction < 0);
      bout.classList.toggle('bd-active', !!g.moving && g.direction > 0);
    } };
  }
  function buildFeedMode(parent, y) {
    var w = el('div', 'sbd-row', null, 'top:' + y + 'px');
    var ba = el('button', 'bd-btn sbd-btn', 'AUTO'), bm = el('button', 'bd-btn sbd-btn', 'MAN');
    ba.setAttribute('data-sb-feed', 'auto'); bm.setAttribute('data-sb-feed', 'man');
    ba.style.setProperty('--bd-color', '#46A35E');
    ba.title = 'AUTO: feed follows steam flow and holds steam generator level';
    bm.title = 'MAN: you set the feed flow with the slider below';
    ba.addEventListener('click', function () { cmd({ action: 'set_feed_coupled', active: true }); });
    bm.addEventListener('click', function () {
      var s = last || {}, f = (IN(s).fw_flow || 0) * 100;   // take over bumplessly at today's flow
      cmd({ action: 'set_feedwater_flow', pct: Math.round(f) });
    });
    w.appendChild(ba); w.appendChild(bm); parent.appendChild(w);
    return { update: function (s) { var a = feedAuto(s); ba.classList.toggle('bd-active', a); bm.classList.toggle('bd-active', !a); } };
  }

  // ------------------------------------------------------------------ readouts
  var READ = {
    boron:      function (s) { return [fmt(IN(s).boron_analyzer, 0), 'ppm']; },
    boronState: function (s) { var c = CS(s), r = c.boron_rate_delivered || c.boron_adjust || 0;
                               return [r > 1e-9 ? 'BORATING' : r < -1e-9 ? 'DILUTING' : 'HOLDING', '', 'dim word']; },
    mwe:        function (s) { return [fmt(IN(s).mwe_output, 0), 'MWe']; },
    steamGpm:   function (s) { return [fmt((IN(s).steam_flow || 0) * GPM_FEED, 0), 'gpm']; },
    feedGpm:    function (s) { return [fmt((IN(s).fw_flow || 0) * GPM_FEED, 0), 'gpm']; },
    sgPsi:      function (s) { return [fin(IN(s).steam_pressure) ? fmt(psi(IN(s).steam_pressure), 0) : '—', 'psi']; },
    thot:       function (s) { return [fin(IN(s).thot) ? fmt(F(IN(s).thot), 0) : '—', '°F']; },
    tcold:      function (s) { return [fin(IN(s).tcold) ? fmt(F(IN(s).tcold), 0) : '—', '°F']; }
  };
  function buildReadout(parent, y, r) {
    var w = el('div', 'sbd-row', '<span class="lbl">' + (r.label || '') + '</span><span class="sp"></span><span class="val dim"><b></b><span class="u"></span></span>', 'top:' + y + 'px');
    parent.appendChild(w);
    var v = w.querySelector('.val'), b = v.querySelector('b'), u = v.querySelector('.u');
    return { update: function (s) {
      var o = READ[r.read](s); b.textContent = o[0]; u.textContent = o[1];
      var warn = false;
      if (r.warnMismatch && !feedAuto(s)) warn = Math.abs((IN(s).steam_flow || 0) - (IN(s).fw_flow || 0)) > 0.05;
      v.className = 'val ' + (o[2] || 'dim') + (warn ? ' warn' : '');
    } };
  }

  // ------------------------------------------------------------------ trip button
  function tripLabels(ids) {
    var f = ctx && ctx.tripLabel;
    return ids.map(function (id) { return f ? f(id) : id; });
  }
  function buildTrip(parent, b) {
    var t = el('button', 'sbd-trip idle', '<span class="big">REACTOR TRIP</span><span class="sub">&nbsp;</span>',
      'left:' + b.x + 'px;top:' + b.y + 'px;width:' + b.w + 'px;height:' + b.h + 'px');
    t.id = 'sbTrip';
    parent.appendChild(t);
    var sub = t.querySelector('.sub'), big = t.querySelector('.big'), isTripped = false;
    /* Tripped, the same button resets the trip (the RPS refuses while a trip function still stands —
     * a real permissive, #950 Phase 1a notes — and the caption says which). */
    t.addEventListener('keydown', function (e) { if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault(); });   // a held key is one press, or it trips and then resets
    t.addEventListener('click', function () { cmd({ action: isTripped ? 'reset_rps' : 'scram' }); });
    return { el: t, update: function (s) {
      var wt = ((s.rps_state || {}).would_trip) || [];
      var tripped = IN(s).rps_scrammed === true;   // the lamp reads the instrument (HR1, critic L3)
      var lit = wt.length > 0 && !tripped;
      t.className = 'sbd-trip ' + (tripped ? 'tripped' : lit ? 'lit' : 'idle');
      t.setAttribute('data-would-trip', wt.join(','));
      var names = tripLabels(wt);
      isTripped = tripped;
      big.textContent = tripped ? 'RESET TRIP' : 'REACTOR TRIP';
      if (tripped) {
        sub.innerHTML = wt.length ? 'TRIPPED · RESET BLOCKED<br>' + names[0].toUpperCase().replace(/&/g, '&amp;').replace(/</g, '&lt;') : 'REACTOR TRIPPED · ALL RODS IN';
        t.title = 'The reactor is tripped: every rod is in. Press to reset the trip' + (wt.length ? ' once ' + names.join(', ') + ' clears.' : '.');
      }
      else if (lit) {
        sub.innerHTML = 'TRIP LIMIT CROSSED<br>' + names[0].toUpperCase().replace(/&/g, '&amp;').replace(/</g, '&lt;') + (names.length > 1 ? ' +' + (names.length - 1) : '');
        t.title = 'A real plant would trip itself now. This one leaves it to you.\nPast the limit: ' + names.join(', ') + '\nPress to trip the reactor.';
      } else { sub.innerHTML = 'WITHIN TRIP LIMITS'; t.title = 'Trip the reactor: drop every rod. It flashes when the plant crosses a limit where a real plant would trip itself.'; }
      /* THE SHUTDOWN-ROD PULL WARNING (OWNER RULING 2026-12-16, "Go with your proposals", item 3): Reset pulls
       * the shutdown rods out in ~3 s; when that pull is unsafe the button says so before and during it, and
       * the pull still happens. The plant computes it (control_state.sd_pull_warning). */
      var warn = CS(s).sd_pull_warning || '';
      t.setAttribute('data-sd-warn', warn);
      t.classList.toggle('sdwarn', !!warn);
      if (warn && !(tripped && wt.length) && !lit) {
        /* plain words, sentence case, at a size readable when the board is scaled to 1366 (critic round 3) */
        var wp = warn.split(': '), esc = function (x) { return x.replace(/&/g, '&amp;').replace(/</g, '&lt;'); };
        sub.innerHTML = '<span class="sdw-head">⚠ ' + esc(wp[0]) + '</span><span class="sdw-body">' +
          esc(wp.slice(1).join(': ').replace(/^./, function (c) { return c.toUpperCase(); })) + '</span>';
        t.title = warn + '.\n' + (tripped ? 'Reset pulls the shutdown rods out in about 3 seconds anyway.' : 'The shutdown rods are coming out now.') + '\n' + t.title;
      }
    } };
  }

  // ------------------------------------------------------------------ relief lamp
  /* ONE lamp for the four relief paths (#950 vent plus instant makeup — coordinator proposal
   * 2026-12-16 on the owner's words: "Or we could cap the pressure without losing inventory?").
   * HR1: every input is an instrument — the PORV position indicator, the pressurizer safety
   * monitor, the SG safety indication and the ADV position. porv_indicator is the COMMANDED
   * position (pwr2_shell, the TMI-2 indicator kept): with the block valve shut it can read open
   * with no flow, and the lamp lights. The simplified board has no block-valve control, so only
   * a command from outside the board (instructor, console) can get there. */
  function reliefOpen(s) {
    var i = IN(s), on = [];
    if (i.porv_indicator === 'open') on.push('porv');
    if (i.safety_relief_active === true) on.push('pzr_safety');
    if (i.sg_safety_open === true) on.push('sg_safety');
    if (fin(i.adv_valve) && i.adv_valve > 1) on.push('adv');
    return on;
  }
  function buildRelief(parent, b) {
    var w = el('div', 'sbd-lamp', 'RELIEF OPEN', 'left:' + b.x + 'px;top:' + b.y + 'px;width:' + b.w + 'px;height:' + b.h + 'px');
    w.id = 'sbRelief';
    w.title = 'Lights while a relief valve is open: the pressurizer relief valve or safeties, the steam generator safeties, or the steam dump to atmosphere. Steam-side water they let out is replaced at once; reactor-coolant water only while PRIMARY AUTO-FILL is ON.';
    parent.appendChild(w);
    return { el: w, update: function (s) {
      var on = reliefOpen(s);
      w.className = 'sbd-lamp' + (on.length ? ' lit' : '');
      w.setAttribute('data-relief', on.join(','));
    } };
  }

  // ------------------------------------------------------------------ primary auto-fill switch
  /* ONE two-position switch (#950, coordinator proposal 2026-12-16 on the owner's words: "Can we make it
   * a toggle option so I can try both and then decide?" / "Don't we want an auto fill for the primary
   * loop that has an on off toggle?"). Reads control_state.primary_auto_fill (the operator's own
   * selection); sends set_primary_auto_fill through ctx.cmd (HR5). */
  var AUTOFILL_TIP = 'PRIMARY AUTO-FILL. ON: charging runs automatically on pressurizer level, and reactor ' +
    'coolant the relief valves let out is put back at once. ON does not protect the core: with the relief ' +
    'valves lifting, the pressurizer can read full while the plant still drains through letdown. OFF: charging ' +
    'is held at the flow that balanced letdown when you switched, so the level drifts (it rises if pressure ' +
    'falls); letdown still shuts itself on low pressurizer level, as on a real plant; relief-valve discharge ' +
    'goes to the relief tank and is lost from the plant.';
  var RCP_TIP = 'Reactor coolant pumps — click to stop / start';
  /* A two-position switch panel (ON / OFF), `isOn(s)` from the snapshot, `send(on)` a service command. */
  function buildSwitch(parent, b, id, title, key, tip, isOn, send) {
    var w = el('div', 'sbd-bx', '<span class="ttl">' + title + '</span>', 'left:' + b.x + 'px;top:' + b.y + 'px;width:' + b.w + 'px;height:' + b.h + 'px');
    w.id = id; w.title = tip;
    var row = el('div', 'sbd-row', null, 'top:28px');
    var bon = el('button', 'bd-btn sbd-btn', 'ON'), boff = el('button', 'bd-btn sbd-btn', 'OFF');
    bon.setAttribute('data-sb-' + key, 'on'); boff.setAttribute('data-sb-' + key, 'off');
    bon.style.setProperty('--bd-color', '#46A35E');
    bon.title = tip; boff.title = tip;
    bon.addEventListener('click', function () { send(true); });
    boff.addEventListener('click', function () { send(false); });
    row.appendChild(bon); row.appendChild(boff); w.appendChild(row); parent.appendChild(w);
    return { el: w, update: function (s) {
      var on = isOn(s);
      bon.classList.toggle('bd-active', on); boff.classList.toggle('bd-active', !on);
      w.setAttribute('data-' + key, on ? 'on' : 'off');
    } };
  }
  function buildAutoFill(parent, b) {
    return buildSwitch(parent, b, 'sbAutoFill', 'PRIMARY AUTO-FILL', 'autofill', AUTOFILL_TIP,
      function (s) { return CS(s).primary_auto_fill !== false; },
      function (on) { cmd({ action: 'set_primary_auto_fill', on: on }); });
  }
  /* REACTOR COOLANT PUMPS (owner 2026-12-16: "The coolant pumps should have the on/off controls"). Reads
   * the BREAKER (instruments.rcp_running), not the rotor: it reads OFF through the coastdown and a press
   * of ON restarts. Sends the full board's own pump command, set_rcp (pwr_board_wiring ON/OFF buttons). */
  function buildPumps(parent, b) {
    return buildSwitch(parent, b, 'sbPumps', 'COOLANT PUMPS', 'rcp', RCP_TIP,
      function (s) { return IN(s).rcp_running === true; },
      function (on) { cmd({ action: 'set_rcp', running: on }); });
  }

  // ------------------------------------------------------------------ reactivity strip
  function buildRx(parent, b) {
    var w = el('div', 'sbd-rx', null, 'left:' + b.x + 'px;top:' + b.y + 'px;width:' + b.w + 'px;height:' + b.h + 'px');
    w.id = 'sbRx';
    var terms = D().rxTerms;
    var cells = terms.map(function (t) {
      return '<div class="cell" data-rx="' + t.key + '"><div class="nm">' + t.label + '<span class="s"></span></div><div class="bar"><div class="axis"></div><div class="b"></div></div><div class="v">0</div></div>';
    }).join('');
    w.innerHTML = '<div class="hd" title="Computed from the physics. No real plant has a meter for reactivity."><span class="ttl mono">REACTIVITY</span>' +
      '<span class="calc mono">COMPUTED</span><span class="since"></span><button class="bd-btn zero" id="sbRxZero" title="Start counting from now, and remember this moment for TRY AGAIN">ZERO</button>' +
      '<button class="bd-btn zero retry" id="sbRxRetry" title="Go back to the moment you last pressed ZERO (or to the start)">TRY AGAIN</button></div>' +
      '<div class="grid">' + cells + '<div class="cell net" data-rx="net"><div class="nm">Net<span class="s"></span></div><div class="bar"><div class="axis"></div><div class="b"></div></div><div class="v">0</div></div></div>' +
      '<div class="foot mono"><span class="lo"></span><span>pcm · + adds power</span><span class="hi"></span></div>';
    parent.appendChild(w);
    var mark = null, markT = 0;
    function setMark(s) { var t = TS(s).reactivity_terms_pcm; if (!t) return; mark = Object.assign({}, t); markT = (s.metadata && s.metadata.sim_time) || 0; }
    /* ZERO also lays the service's Try-again mark; TRY AGAIN restores it (or the boot point) through the
     * service (HR5) and starts the strip over (#950 arcade, coordinator proposal 2026-12-16) */
    w.querySelector('#sbRxZero').addEventListener('click', function () { if (last) setMark(last); if (last) api.update(last); cmd({ action: 'set_retry_mark' }); });
    w.querySelector('#sbRxRetry').addEventListener('click', function () { mark = null; cmd({ action: 'try_again' }); });
    function clock(t) { t = Math.max(0, Math.round(t)); var h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, x = t % 60; return 'T+' + (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m + ':' + (x < 10 ? '0' : '') + x; }
    function sub(key, s) {
      var i = IN(s), t = TS(s), g = rodGroup(s, 'control_rods');
      if (key === 'rods') return g ? fmt(g.steps, 0) + ' steps' : '';
      if (key === 'boron') return fmt(i.boron_analyzer, 0) + ' ppm';
      if (key === 'moderator') return fin(i.tavg) ? 'Tavg ' + fmt(F(i.tavg), 0) + ' °F' : '';
      if (key === 'doppler') { var fc = fin(t.fuel_avg_temp_c) ? t.fuel_avg_temp_c : t.fuel_temp_c; return fin(fc) ? 'fuel ' + fmt(F(fc), 0) + ' °F' : 'fuel temperature'; }
      if (key === 'xenon') return fin(t.xenon_pct_eq) ? fmt(t.xenon_pct_eq, 0) + ' % of equilibrium' : 'builds over hours';
      if (key === 'void') return fin(t.core_void_fraction) ? fmt(t.core_void_fraction * 100, 1) + ' % steam in core' : '';
      return '';
    }
    var api = { el: w,
      update: function (s) {
        var t = TS(s).reactivity_terms_pcm; if (!t) return;
        var now = (s.metadata && s.metadata.sim_time) || 0;
        if (!mark || now < markT) setMark(s);          // a fresh plant, a reset or a rewind past the mark
        var d = {}, net = 0, mx = 0;
        terms.forEach(function (x) { d[x.key] = (t[x.key] || 0) - (mark[x.key] || 0); net += d[x.key]; mx = Math.max(mx, Math.abs(d[x.key])); });
        d.net = net; mx = Math.max(mx, Math.abs(net));
        var FS = mx <= 50 ? 50 : mx <= 100 ? 100 : mx <= 250 ? 250 : mx <= 500 ? 500 : mx <= 1000 ? 1000 : Math.ceil(mx / 1000) * 1000;
        w.querySelector('.foot .lo').textContent = '−' + FS; w.querySelector('.foot .hi').textContent = '+' + FS;
        w.querySelector('.since').textContent = 'change since ' + clock(markT);
        terms.concat([{ key: 'net' }]).forEach(function (x) {
          var c = w.querySelector('[data-rx="' + x.key + '"]'), v = d[x.key], r = Math.round(v);
          var bb = c.querySelector('.b'), ww = Math.min(50, Math.abs(v) / FS * 50);
          bb.style.width = ww + '%'; bb.style.left = v >= 0 ? '50%' : (50 - ww) + '%';
          bb.className = 'b ' + (x.key === 'net' ? 'bnet' : v >= 0 ? 'bpos' : 'bneg');
          var vt = c.querySelector('.v'); vt.textContent = (r > 0 ? '+' : r < 0 ? '−' : '') + Math.abs(r);
          vt.className = 'v ' + (x.key === 'net' ? 'net' : r > 0 ? 'pos' : r < 0 ? 'neg' : 'zer');
          c.setAttribute('data-v', String(v));
          if (x.key !== 'net') c.querySelector('.s').textContent = sub(x.key, s);
          else c.querySelector('.s').textContent = r > 2 ? 'power rising' : r < -2 ? 'power falling' : 'balanced';
        });
      },
      mark: function () { if (last) setMark(last); },
      reset: function () { mark = null; }
    };
    return api;
  }

  // ------------------------------------------------------------------ stage + pipes
  function comp(row) {
    var ref = row[0], it0 = fullItem(ref); if (!it0) return;
    var it = Object.assign({}, it0, row[4] || {});
    var s = row[3], w0 = it.width * s, h0 = it.height * s;
    var t = el('div', 'sbd-t', null, 'left:' + row[1] + 'px;top:' + row[2] + 'px;width:' + w0 + 'px;height:' + h0 + 'px');
    t.setAttribute('data-sb-comp', ref);
    var inner = el('div', 'sbd-ti', null, 'width:' + it.width + 'px;height:' + it.height + 'px;transform:scale(' + s + ')');
    t.appendChild(inner); stage.appendChild(t);
    var reg = RD.BoardComps && RD.BoardComps[it.comp];
    if (!reg) return;
    try { var inst = reg.build(it, env()); inner.appendChild(inst.el); C[ref] = { t: t, it: it, inst: inst }; }
    catch (e) { if (window.console) console.warn('simple board: ' + ref, e); }
  }
  function portXY(ref, name) {
    var c = C[ref]; if (!c) return null;
    var m = c.t.querySelector('[data-port="' + name + '"]'); if (!m) return null;
    var sr = stage.getBoundingClientRect(), r = m.getBoundingClientRect();
    var k = sr.width / D().stage.w;
    if (!k) return null;
    return [(r.left + r.width / 2 - sr.left) / k, (r.top + r.height / 2 - sr.top) / k];
  }
  /* a pipe is drawing: what the full board's driver says a drawing reads (its DR: the plant with the cutaway on, else the instruments) */
  function drawn(s) { var d = drv(); return d && d.cutaway && d.cutaway() ? d.drawn(s) : IN(s); }
  function pipeTempC(key, s) {
    var i = drawn(s);
    switch (key) {
      case 'thot': return fin(i.thot) ? i.thot : 315;
      case 'tcold': return fin(i.tcold) ? i.tcold : 290;
      case 'steam': return fin(i.steam_pressure) && RD.pwr2 && RD.pwr2.water ? RD.pwr2.water.T_sat(Math.max(0.1, i.steam_pressure)) : 270;
      case 'exhaust': return 45;
      case 'condensate': return 38;
      case 'feedwater': return 40 + 1.8 * Math.max(0, Math.min(100, i.power_range || 0));
    }
    return 100;
  }
  function pipeFlowing(key, s) {
    var i = drawn(s), d = drv();
    if (key === 'primary') return i.rcp_running !== false;
    if (key === 'surge' && d && d.cutaway && d.cutaway()) return d.pipeFlow('pms2kupl3b2', s).active;   // the level's own movement
    if (key === 'surge') return Math.abs(i.tavg_rate || 0) > 0.002;
    if (key === 'steam') return (i.steam_flow || 0) > 0.01;
    if (key === 'feed') return (i.fw_flow || 0) > 0.01;
    return true;
  }
  /* Each pipe is laid once; after that only its colour, its contents and whether it moves change, so nothing is redrawn in mid-flow.
   * What the loop holds is the full board's own answer (its driver's loopFill), because this board's vessel, pump and steam
   * generator are fed by that driver too. */
  function drawPipes(s) {
    var S = window.StdPipe, drv = RD.PwrBoardDriver, fill = drv && drv.loopFill ? drv.loopFill(s) : { hot: 0, cold: 0, strat: 0 };
    if (!kit) kit = S.createKit(RD.BoardH.h);
    D().pipes.forEach(function (p, ix) {
      var P = pipesDrawn[ix] || (pipesDrawn[ix] = layPipe(p));
      if (!P.g) { delete pipesDrawn[ix]; return; }
      var tc = Math.round(pipeTempC(p[8], s) / 5) * 5, v = p[8] === 'thot' ? fill.hot : p[8] === 'tcold' ? fill.cold : 0;
      v = Math.round(v * 100) / 100;
      var c = S.fluidAt(p[5], tc, v), st = { bore: c.bore, flow: c.flow, moving: pipeFlowing(p[7], s), speed: 1, rev: false, sys: p[8] === 'steam' ? 'steam' : '',
        still: 0, phase: p[5], temp: tc, v: v, strat: v > 0 ? Math.round(fill.strat * 20) / 20 : 0 };
      var sig = [c.bore, st.moving, v, st.strat].join('|');
      if (P.sig === sig) return;
      P.sig = sig;
      P.g.childNodes[1].setAttribute('stroke', c.bore);
      S.follow(P.g.childNodes[2], st);
      P.joins.forEach(function (j) { j[0].paintLeg(j[1], st); });
    });
  }
  function layPipe(p) {
    var a = portXY(p[0], p[1]), b = portXY(p[2], p[3]);
    if (!a || !b) return {};
    var r = p[6], pts, joins = [];
    if (r.via === 'x') pts = [a, [r.x, a[1]], [r.x, b[1]], b];
    else if (r.via === 'drop') pts = [a, [a[0], b[1]]];
    else if (r.via === 'down' || r.via === 'up') pts = [a, [a[0], b[1]], b];
    else if (r.via === 'loop') pts = [a, [a[0], b[1] + r.dy], [b[0], b[1] + r.dy], b];
    else pts = [a, b];
    var g = kit.pipe({ points: pts, d: p[4], fluid: { phase: p[5], temp: 20 }, dir: 1, speed: 1 });
    under.appendChild(g);
    // a component draws its necks and nozzles from the pipes at them: their colour, their marks, and whether those move
    [[p[0], p[1]], [p[2], p[3]]].forEach(function (e, end) {
      var inst = C[e[0]] && C[e[0]].inst;
      if (!inst || !inst.joinPipe || (end && r.via === 'drop')) return;   // a drop ends on another pipe, not at the port it is aimed at
      if (inst.joinPipe(e[1], RD.PwrBoard.pipeEnd(g.childNodes[2], pts, end)) !== false) joins.push([inst, e[1]]);
    });
    return { g: g, joins: joins };
  }

  function panel(p) {
    var b = el('div', 'sbd-bx', '<span class="ttl">' + p.title + '</span>', 'left:' + p.x + 'px;top:' + p.y + 'px;width:' + p.w + 'px;height:' + p.h + 'px');
    b.setAttribute('data-sb-panel', p.id);
    stage.appendChild(b);
    p.rows.forEach(function (r) {
      if (r.kind === 'slider') { if (p.id === 'pzr' && D().pressurizerAuto) { /* AUTO/MAN row would go here */ } sliders[r.ctl] = buildSlider(b, r.y, r.ctl); }
      else if (r.kind === 'rodbar') { var k1 = r.group === 'shutdown_rods' ? 'sdBar' : 'bar'; rodUI = rodUI || {}; rodUI[k1] = buildRodBar(b, r.y, r.group); }
      else if (r.kind === 'rodbtns') { var k2 = r.group === 'shutdown_rods' ? 'sdBtns' : 'btns'; rodUI = rodUI || {}; rodUI[k2] = buildRodButtons(b, r.y, r.group); }
      else if (r.kind === 'feedmode') { if (D().feedAuto) feedUI = buildFeedMode(b, r.y); }
      else if (r.kind === 'readout') readouts.push(buildReadout(b, r.y, r));
      else if (r.kind === 'word') { var we = el('div', 'sbd-row', '<span class="lbl word"></span>', 'top:' + r.y + 'px'); b.appendChild(we);
        readouts.push({ update: function (s) { we.firstChild.textContent = READ[r.read](s)[0]; } }); }
      else if (r.kind === 'sep') b.appendChild(el('div', 'sbd-sep', null, 'top:' + r.y + 'px'));
    });
  }

  function layout() {
    if (!host || !world) return;
    var W = D().world, hw = host.clientWidth, hh = host.clientHeight;
    if (!hw || !hh) return;
    sc = Math.min(hw / W.w, hh / W.h);
    world.style.transform = 'scale(' + sc + ')';
    world.style.left = Math.max(0, (hw - W.w * sc) / 2) + 'px';
    pipesDrawn = {}; while (under && under.firstChild) under.removeChild(under.firstChild);
    if (last) drawPipes(last);
  }

  // ------------------------------------------------------------------ API
  function mount(hostEl, context) {
    unmount();
    host = hostEl; ctx = context || {};
    var doc = D(); if (!doc) return;
    var d = drv();
    if (d && d.onMount) d.onMount(window.RD_PWR_BOARD_DOC, ctx, {});   // units + protection accessors for compProps
    host.innerHTML = '';
    root = el('div', 'sbd-wrap'); root.id = 'simpleBoard';
    world = el('div', 'sbd-world', null, 'width:' + doc.world.w + 'px;height:' + doc.world.h + 'px');
    root.appendChild(world); host.appendChild(root);

    // tiles
    var tb = doc.tilesBand, n = doc.tiles.length, tw = (tb.w - (n - 1) * 4) / n;
    doc.tiles.forEach(function (id, i) {
      var it = fullItem(id); if (!it) return;
      var s = tw / it.width;
      var wrap = el('div', 'sbd-tile', null, 'left:' + (tb.x + i * (tw + 4)) + 'px;top:' + tb.y + 'px;width:' + it.width + 'px;height:' + it.height + 'px;transform:scale(' + s + ')');
      wrap.setAttribute('data-sb-tile', id);
      world.appendChild(wrap);
      try { var inst = RD.BoardComps['Indicator Panel'].build(it, env()); wrap.appendChild(inst.el); tilesI.push({ it: it, inst: inst }); } catch (e) {}
    });
    trip = buildTrip(world, doc.trip);

    // stage
    var sbw = doc.stageBand;
    stageSc = Math.min(sbw.w / doc.stage.w, sbw.h / doc.stage.h);
    var frame = el('div', 'sbd-frame', null, 'left:' + sbw.x + 'px;top:' + sbw.y + 'px;width:' + sbw.w + 'px;height:' + sbw.h + 'px');
    world.appendChild(frame);
    stage = el('div', 'sbd-stage', null, 'width:' + doc.stage.w + 'px;height:' + doc.stage.h + 'px;transform:scale(' + stageSc + ');left:' + Math.max(0, (sbw.w - doc.stage.w * stageSc) / 2) + 'px');
    frame.appendChild(stage);
    under = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    under.setAttribute('width', doc.stage.w); under.setAttribute('height', doc.stage.h);
    under.style.cssText = 'position:absolute;left:0;top:0;overflow:visible;pointer-events:none';
    stage.appendChild(under);
    doc.comps.forEach(comp);
    doc.panels.forEach(panel);
    if (doc.reliefLamp) relief = buildRelief(stage, doc.reliefLamp);
    if (doc.autoFill) autoFill = buildAutoFill(stage, doc.autoFill);
    if (doc.pumpCtl) pumps = buildPumps(stage, doc.pumpCtl);
    doc.tags.forEach(function (t) {
      var e = el('div', 'sbd-tag', t.label + '<b></b>', 'left:' + t.x + 'px;top:' + t.y + 'px');
      stage.appendChild(e);
      readouts.push({ update: function (s) { var o = READ[t.read](s); e.querySelector('b').innerHTML = o[0] + '<span class="u">' + o[1] + '</span>'; } });
    });

    rx = buildRx(world, doc.rxBand);
    mounted = true;
    if (window.ResizeObserver) { ro = new ResizeObserver(layout); ro.observe(host); }
    window.addEventListener('blur', rodStop);
    layout();
  }
  function unmount() {
    rodStop();
    if (ro) { try { ro.disconnect(); } catch (e) {} ro = null; }
    window.removeEventListener('blur', rodStop);
    if (host && root && root.parentNode === host) host.removeChild(root);
    host = null; root = null; world = null; stage = null; under = null; mounted = false; last = null;
    C = {}; tilesI = []; sliders = {}; readouts = []; pipesDrawn = {}; trip = null; rodUI = null; feedUI = null; rx = null; relief = null; autoFill = null; pumps = null;
    wouldTripPrev = false;
  }
  function render(s) {
    if (!mounted || !s) return;
    last = s;
    var d = drv();
    tilesI.forEach(function (t) { var p = d && d.compProps ? d.compProps(t.it, s) : null; if (p) t.inst.update(p); });
    Object.keys(C).forEach(function (k) {
      var c = C[k], p = null;
      try { p = d && d.compProps ? d.compProps(c.it, s) : null; } catch (e) { p = null; }
      if (p) { if (c.it.showControls === false) p.showControls = false; c.inst.update(p); }
    });
    Object.keys(sliders).forEach(function (k) { sliders[k].update(s); });
    if (rodUI) { ['bar', 'btns', 'sdBar', 'sdBtns', 'why'].forEach(function (k) { if (rodUI[k]) rodUI[k].update(s); }); }
    if (feedUI) feedUI.update(s);
    readouts.forEach(function (r) { r.update(s); });
    if (trip) trip.update(s);
    if (relief) relief.update(s);
    if (autoFill) autoFill.update(s);
    if (pumps) pumps.update(s);
    if (rx) rx.update(s);
    drawPipes(s);
  }
  /* The start lineup this board assumes, issued by ui/app.js after every build of the plant
   * (boot, reset, Free Play pick). Feedwater MANUAL at today's flow (owner 2026-12-16: "Feedwater
   * is manual"; AUTO is a press away). Pressurizer MANUAL at today's heater output and spray shut
   * unless `pressurizerAuto` (coordinator's pick, not yet ruled). Every line a service command. */
  function lineup(send, s) {
    var doc = D(), c = CS(s), i = IN(s), out = [];
    out.push({ action: 'set_feedwater_flow', pct: Math.round((i.fw_flow != null ? i.fw_flow : 1) * 100) });
    if (!doc.pressurizerAuto) {
      out.push({ action: 'set_heater', power_pct: Math.round((fin(c.heater_ask_pct) ? c.heater_ask_pct : fin(c.heater_power_pct) ? c.heater_power_pct : 0) * 10) / 10 });
      out.push({ action: 'set_spray', pct: 0 });
    }
    out.forEach(function (x) { send(x); });
    return out;
  }

  RD.PwrSimpleBoard = {
    mount: mount, unmount: unmount, render: render, lineup: lineup,
    isMounted: function () { return mounted; },
    reliefOpen: reliefOpen,   // the RELIEF OPEN lamp's input law, exposed for verify_simple_board_ui 4j
    lastSnapshot: function () { return last; },
    // test seams (verify_simple_board_ui): the same paths a player's hands take
    slider: function (k) { return sliders[k] || null; },
    rodStart: rodStart, rodStop: rodStop,   // ui/app.js arrow keys (critic L1)
    rx: function () { return rx; }
  };
})();
