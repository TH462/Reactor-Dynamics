/* sound.js — RD.Sound: control room sound, synthesised with Web Audio (prototype behind the `sound` flag).
 *
 * No files, no network, no library. OFF by default. While it is off there is no AudioContext at all.
 *
 * WHAT IT MAY LISTEN TO: `instruments`, `alarms` and `metadata`, never `true_state` (Hard Rule 1). A valve
 * whose position light reads shut makes no noise, and every source below is drawn on the board. It sends no
 * command (Hard Rule 5).
 *
 * ALARM CODES are from NUREG-0700 Rev 3 (ML20162A214) section 4.2.6.3: at most three pitches, 500 to 3,000 Hz,
 * none an octave apart (-14, -15) and each over 20 % from the next (-7); pulse rates 1, 2 and 4 per second, a
 * factor of two apart (-16); 0.1 s pulses with 0.15 s gaps, five to the most urgent burst (-19); less important
 * alarms held back while a more important one stands (-1); a slow reminder after the fast repeats stop (-5).
 * DEPARTURE, declared: -11 says an operator must not be able to turn alarm sound off. This is a game in a
 * browser, so the player can.
 *
 * Synth takes any BaseAudioContext and an explicit time on every call, so test/verify_sound.js renders the
 * same code offline. */
;(function (RD) {
  'use strict';

  var WARP_MAX = 10;        // above this rate steady sounds fade out and an alarm sounds once
  // Peak level of each voice. They sum below 1, so nothing can clip and no limiter is needed.
  var LEVEL = { turbine: 0.025, pump: 0.025, cavitation: 0.10, relief: 0.12, dump: 0.10, alarm: 0.28, trip: 0.26, click: 0.06 };
  var RUSH_SETTLED = 0.35;  // a valve that stays open falls to this share of its opening rush
  var ALARM = {
    critical: { rank: 3, hz: 1290, pulses: 5, on: 0.10, every: 0.25, repeat: 4, remind: 20, level: 1 },
    warning:  { rank: 2, hz: 840,  pulses: 3, on: 0.20, every: 0.50, repeat: 8, remind: 30, level: 0.7 },
    caution:  { rank: 1, hz: 560,  pulses: 1, on: 0.40, every: 1.00, repeat: 60, remind: 60, level: 0.5 },
  };
  var FAST_S = 20;          // fast repeats last this long, then only the reminder
  var MIN_GAP_S = 0.4, WARP_GAP_S = 3, TRIP_S = 1.1;

  function num(v) { return typeof v === 'number' && isFinite(v) ? v : 0; }

  function Synth(ctx, dest) {
    this.ctx = ctx;
    this.master = ctx.createGain(); this.master.gain.value = 1; this.master.connect(dest || ctx.destination);
    this.bed = ctx.createGain(); this.bed.gain.value = 0; this.bed.connect(this.master);
    this.prev = null; this.seen = {}; this.top = null; this.burst = null;
    this.fresh = false; this.nextAt = 0; this.since = 0; this.holdTo = 0; this.burstEnd = -1; this.warp = false; this.idle = true;
    this.log = [];          // what was started and when, the last 100: the runner reads it
    var self = this, noise = this._noise(4, 1), crackle = this._noise(2.7, 0.012);
    // Rotating machines: one tone each, rich enough to be heard on a phone speaker.
    this.turbine = this._tone([0.45, 0.25, 0, 0, 0.18, 0, 0, 0, 0.12]);
    this.pump = this._tone([0.4, 0.3, 0.15, 0.1, 0, 0.05]);
    function rush(buf, hz, q) {
      var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = buf; s.loop = true; f.type = 'bandpass'; f.frequency.value = hz; f.Q.value = q; g.gain.value = 0;
      s.connect(f); f.connect(g); g.connect(self.bed); s.start(0);
      return { gain: g.gain, level: 0, openAt: null };
    }
    this.relief = rush(noise, 2600, 0.6);
    this.dump = rush(noise, 900, 0.5);
    this.cavitation = rush(crackle, 700, 0.5);
  }

  /* Noise from a fixed sequence, so two renders are the same. density < 1 gives separate knocks, not a hiss. */
  Synth.prototype._noise = function (seconds, density) {
    var n = Math.floor(this.ctx.sampleRate * seconds), b = this.ctx.createBuffer(1, n, this.ctx.sampleRate), d = b.getChannelData(0), x = 12345, knock = 0;
    function r() { x = (x * 1103515245 + 12345) % 2147483648; return x / 2147483648; }
    for (var i = 0; i < n; i++) {
      if (density >= 1) d[i] = r() * 2 - 1;
      else { if (r() < density / 8) knock = 1; knock *= 0.996; d[i] = knock * (r() * 2 - 1); }
    }
    return b;
  };
  Synth.prototype._note = function (e) { this.log.push(e); if (this.log.length > 100) this.log.shift(); };
  Synth.prototype._tone = function (partials) {
    var c = this.ctx, o = c.createOscillator(), g = c.createGain(), im = new Float32Array(partials.length + 1);
    partials.forEach(function (p, i) { im[i + 1] = p; });      // the partials sum to 1, so the peak is at most 1
    o.setPeriodicWave(c.createPeriodicWave(new Float32Array(im.length), im, { disableNormalization: true }));
    o.frequency.value = 1; g.gain.value = 0; o.connect(g); g.connect(this.bed); o.start(0);
    return { freq: o.frequency, gain: g.gain, hz: 0 };
  };

  /* Glide a level, only when the target changed: a steady hour must not queue ten events a second. */
  function to(g, v, t, tau) { if (g._to === v) return; g._to = v; g.setTargetAtTime(v, t, tau); }

  function machine(v, baseHz, frac, level, t) {
    if (frac > 0 && !v.hz) v.freq.setValueAtTime(baseHz * frac, t);   // silent until now: start on pitch, no sweep
    if (frac > 0) v.freq.setTargetAtTime(baseHz * frac, t, 0.3);
    to(v.gain, frac > 0 ? level * Math.min(1, frac) : 0, t, 0.4);
    v.hz = baseHz * frac;
  }
  function rushTo(v, open, level, t) {
    if (!(open > 0)) { v.openAt = null; v.level = 0; to(v.gain, 0, t, 0.15); return; }
    if (v.openAt === null) v.openAt = t;
    var held = Math.max(0, t - v.openAt - 4);
    v.level = level * Math.sqrt(Math.min(1, open)) * (RUSH_SETTLED + (1 - RUSH_SETTLED) * Math.exp(-held / 6));
    to(v.gain, v.level, t, 0.12);
  }

  /* One plant snapshot, heard at audio time t. */
  Synth.prototype.update = function (s, t) {
    var i = s.instruments || {}, m = s.metadata || {}, p = this.prev, self = this;
    this.warp = num(m.time_acceleration) > WARP_MAX;
    this.idle = m.running === false;
    to(this.bed.gain, this.warp || this.idle ? 0 : 1, t, 0.4);

    var rpm = num(i.turbine_rpm) / 1800, flow = num(i.rcs_flow) / 100, turning = i.rcp_running === true || flow > 0.15;
    machine(this.turbine, 120, rpm > 0.02 ? rpm : 0, LEVEL.turbine, t);
    machine(this.pump, 88, turning && flow > 0.02 ? Math.min(1.2, flow) : 0, LEVEL.pump, t);
    to(this.cavitation.gain, i.rcp_cavitating === true && turning ? LEVEL.cavitation : 0, t, 0.15);
    rushTo(this.relief, i.porv_indicator === 'open' || i.safety_relief_active === true ? 1 : 0, LEVEL.relief, t);
    var steam = Math.max(num(i.steam_dump_valve), num(i.adv_valve)) / 100;
    rushTo(this.dump, steam > 0.02 ? steam : 0, LEVEL.dump, t);

    // The trip is an edge on the scram indication. A reset or a rewind is not an edge.
    var same = p && p.epoch === m.timeline_epoch && num(m.sim_time) >= p.t;
    if (same && !p.scram && i.rps_scrammed === true) { this._trip(t); this.holdTo = t + TRIP_S; }
    this.prev = { epoch: m.timeline_epoch, t: num(m.sim_time), scram: i.rps_scrammed === true };

    var standing = {}, top = null;
    (s.alarms || []).forEach(function (a) {
      var c = ALARM[a.priority];
      if (a.state !== 'active_unacknowledged' || !c) return;
      standing[a.id] = c.rank;
      if (!top || c.rank > ALARM[top].rank) top = a.priority;
    });
    // Only the most important standing alarm sounds; a new one below it stays quiet.
    var news = top && Object.keys(standing).some(function (id) { return standing[id] === ALARM[top].rank && self.seen[id] !== standing[id]; });
    if (news) this.fresh = true;
    if (!top) { this.silence(t); this.fresh = false; }
    else if (top !== this.top) { this.since = t; this.nextAt = news ? t : t + ALARM[top].remind; }
    this.seen = standing; this.top = top;
    this.tick(t);
  };

  /* Alarm repeats. Called between snapshots too, so the rhythm does not depend on the broadcast rate. */
  Synth.prototype.tick = function (t) {
    if (!this.top || t < this.holdTo || t < this.burstEnd + (this.warp ? WARP_GAP_S : MIN_GAP_S)) return;
    if (!this.fresh && (this.warp || this.idle || t < this.nextAt)) return;
    var c = ALARM[this.top];
    this.fresh = false;
    this._burst(c, t);
    this.nextAt = t + (t - this.since < FAST_S ? c.repeat : c.remind);
  };

  Synth.prototype._burst = function (c, t) {
    var x = this.ctx, g = x.createGain(), oscs = [];
    g.gain.value = LEVEL.alarm * c.level; g.connect(this.master);
    for (var k = 0; k < c.pulses; k++) {
      var a = t + k * c.every, e = x.createGain();
      e.gain.setValueAtTime(0, a); e.gain.linearRampToValueAtTime(1, a + 0.012);
      e.gain.setValueAtTime(1, a + c.on - 0.03); e.gain.linearRampToValueAtTime(0, a + c.on);
      e.connect(g);
      [[1, 0.7], [2, 0.2], [3, 0.1]].forEach(function (h) {
        var o = x.createOscillator(), og = x.createGain();
        o.frequency.value = c.hz * h[0]; og.gain.value = h[1]; o.connect(og); og.connect(e); o.start(a); o.stop(a + c.on); oscs.push(o);
      });
    }
    this.burst = { gain: g.gain, oscs: oscs };
    this.burstEnd = t + (c.pulses - 1) * c.every + c.on;
    this._note({ t: t, what: 'alarm', hz: c.hz });
  };

  /* Acknowledged: the burst in progress stops too. */
  Synth.prototype.silence = function (t) {
    if (this.burst && t < this.burstEnd) {
      this.burst.gain.setTargetAtTime(0, t, 0.01);
      this.burst.oscs.forEach(function (o) { try { o.stop(t + 0.08); } catch (e) { /* already ended */ } });
      this.burstEnd = t;
    }
    this.burst = null;
  };

  Synth.prototype._trip = function (t) {
    var x = this.ctx, o = x.createOscillator(), f = x.createBiquadFilter(), g = x.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(660, t); o.frequency.exponentialRampToValueAtTime(165, t + 0.9);
    f.type = 'lowpass'; f.frequency.value = 1800;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(LEVEL.trip, t + 0.02);
    g.gain.setValueAtTime(LEVEL.trip, t + 0.5); g.gain.linearRampToValueAtTime(0, t + 1);
    o.connect(f); f.connect(g); g.connect(this.master); o.start(t); o.stop(t + 1);
    this._note({ t: t, what: 'trip' });
  };

  Synth.prototype.click = function (t) {
    var x = this.ctx, o = x.createOscillator(), g = x.createGain();
    o.frequency.setValueAtTime(1700, t); o.frequency.exponentialRampToValueAtTime(500, t + 0.025);
    g.gain.setValueAtTime(LEVEL.click, t); g.gain.linearRampToValueAtTime(0, t + 0.03);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.03);
    this._note({ t: t, what: 'click' });
  };
  Synth.prototype.volume = function (v, t) { this.master.gain.setTargetAtTime(Math.max(0, Math.min(1, v)), t, 0.03); };

  // ------------------------------------------------------------------ the page
  var KEY = 'rd_sound', pref = { on: false, vol: 0.7 }, ctx = null, synth = null, last = 0, timer = null;
  function flag() { return !RD.Flags || RD.Flags.on('sound'); }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(pref)); } catch (e) { /* private mode */ } }
  function el(id) { return document.getElementById(id); }

  function start() {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (ctx || !AC) return;
    ctx = new AC(); synth = new Synth(ctx);
    synth.master.gain.value = pref.vol;
    if (ctx.state === 'suspended') ctx.resume();
    timer = setInterval(function () {
      var t = ctx.currentTime;
      // no snapshot for a while is a stopped plant; a hidden page is quiet too
      if (t - last > 1.2 || document.hidden) { synth.idle = true; to(synth.bed.gain, 0, t, 0.2); }
      synth.tick(t);
    }, 100);
  }
  function stop() {
    if (!ctx) return;
    var c = ctx; clearInterval(timer); synth.volume(0, c.currentTime); ctx = synth = null;
    setTimeout(function () { c.close(); }, 150);
  }
  function show() {
    var row = el('soundRow'); if (!row) return;
    row.hidden = !flag();
    [].forEach.call(row.querySelectorAll('[data-sound]'), function (b) { b.classList.toggle('on', (b.getAttribute('data-sound') === 'on') === pref.on); });
    el('soundVol').value = Math.round(pref.vol * 100); el('soundVol').disabled = !pref.on;
  }
  // Settings holds the plant, so the switch and the slider play one tone to set the level by.
  function sample() { if (synth) { synth.silence(ctx.currentTime); synth._burst(ALARM.warning, ctx.currentTime + 0.02); } }

  function boot() {
    try { var o = JSON.parse(localStorage.getItem(KEY) || '{}'); pref.on = o.on === true; if (typeof o.vol === 'number') pref.vol = Math.max(0, Math.min(1, o.vol)); } catch (e) { /* private mode */ }
    show();
    document.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-sound]');
      if (b) { pref.on = b.getAttribute('data-sound') === 'on'; save(); }
      if (pref.on && flag()) start(); else stop();        // first click of the visit, or a flag turned off
      if (b && pref.on) sample();
      if (b || e.target.closest && e.target.closest('#settingsBtn')) show();
      if (synth && e.target.closest && e.target.closest('.pwr-board-stage button')) synth.click(ctx.currentTime);
    }, true);
    if (el('soundVol')) el('soundVol').addEventListener('input', function () {
      pref.vol = +this.value / 100; save();
      if (synth) { synth.volume(pref.vol, ctx.currentTime); if (ctx.currentTime > synth.burstEnd + 0.2) sample(); }
    });
  }

  RD.Sound = {
    Synth: Synth, LEVEL: LEVEL, ALARM: ALARM,
    /* app.js calls this once per broadcast. The PWR only: the other plants are on hold. */
    update: function (s) {
      if (!synth || !s || !s.metadata || !/^pwr/.test(s.metadata.plant_id || '')) return;
      last = ctx.currentTime; synth.update(s, last);
    },
    state: function () { return { on: pref.on, vol: pref.vol, context: ctx ? ctx.state : null, log: synth ? synth.log.slice(-50) : [] }; },
  };
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
  }
})(globalThis.RD = globalThis.RD || {});
