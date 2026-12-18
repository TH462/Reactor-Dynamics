/* ui/diag_recorder.js — the session recorder behind the in-sim bug report.
 *
 * Records the plant so a report can be diagnosed after the fact: a sampled true-state
 * history, alarm transitions, scram edges, every issued command, and — assembled at
 * export — a full `service.saveState()`.
 *
 * A PLAIN GLOBAL SCRIPT (RD.DiagRecorder), not part of ui/app.js, for one reason: app.js
 * is browser-only and no Node runner can reach it, so nothing in `test/` had ever touched
 * this code. That is how #432 shipped. `test/run_diag_bundle.js` drives this file directly,
 * the same way seven runners already `require('../ui/manual_procedures.js')`.
 *
 * ------------------------------------------------------------------- WHAT #432 WAS
 * Sampling used to happen once per BROADCAST, so its resolution in SIM time was
 * `timeAcceleration × broadcastMs` — 1 Hz at 1×, but one sample per 180 s at 3600×, under
 * a manifest that said `sample_hz: 1` unconditionally. Measured on the owner's own report
 * (`msmjyei2-yav89rpu`): a `large_loca` at 3600× is TWO ROWS, 100 % power / 2235 psi
 * followed by 0 % / 56 psi, with the blowdown, the scram and the SI all inside the gap.
 *
 * The plant was never wrong — protection has run on a 0.1 s sim-time cadence at every
 * speed since #153. Only the recording was. And the strip chart had already been fixed for
 * exactly this on 2026-08-05: the service samples inside its step loop on a sim-time grid
 * and folds MIN/MAX over each bucket, so a three-second excursion leaves a mark instead of
 * falling between two samples. The recorder now rides that same seam.
 *
 * THE GRID IS AN EMIT RULE, NOT A CONSTANT TO KEEP IN STEP. Fine rows arrive at whatever
 * interval the service chose; this file emits one sample when `GRID_SEC` of sim has passed
 * since the last, folding everything between into the extremes. That makes the spacing
 * `max(GRID_SEC, service's fine grid)` automatically — 1 s at 1× (unchanged from the old
 * behaviour), 1 s at 600×, 6 s at 3600× — without this file knowing CHART_FINE_MAX or the
 * acceleration. Nothing to desynchronise.
 *
 * ---------------------------------------------------------------- WHY dv, NOT the chart's tv
 * The sampler's `tv` side is the chart's, and two of its series SCALE FOR DISPLAY
 * (`steam_flow`/`fw_flow` are `tru: t.steam_flow_normalized * 100`). Reading those columns
 * would silently change the bundle's units, so a tool comparing an old report against a new
 * one would compare 0.069 against 6.9. The sampler carries a third side, `dv`, packed over
 * FIELDS below in raw true-state units, and this file stays the authority on what a
 * recording contains.
 *
 * ------------------------------------------------------------------------- the manifest
 * `sample_hz: 1` is gone and is not replaced by another scalar. The grid MOVES with
 * acceleration inside a single session, so no single number can describe it; `sampling`
 * declares the floor and the source, and the per-row `t` carries what actually happened.
 * A reader that wants the rate subtracts two timestamps — a fact the bundle cannot lie
 * about, which is the whole complaint in #432.
 */
(function (G) {
  'use strict';
  var RD = G.RD = G.RD || {};

  // Per-plant true-state fields. Append-only in spirit: a reader keys off `timeseries.fields`,
  // so adding one is safe, but reordering breaks nothing only because the names ride along.
  //
  // PWR2 HAD NO LIST OF ITS OWN (#702) — `fieldsFor()` fell back to `FIELDS.pwr`, the
  // RETIRED engine's ten channels, none of them reactivity. A real report
  // (`mtsmvirv-yav1uix2`) showed a pressurizer-level symptom with no way to see the
  // boron/xenon/rod cause behind it, and had to be reproduced by hand over roughly a dozen
  // scratch rides. `pwr2` now gets its own list: the ten `pwr` channels plus the four
  // ruled-minimum reactivity fields, all already in PWR2's `true_state`/facade —
  // `boron_ppm`, `rod_steps` (the control bank's position in steps, the board's own
  // "Control Rod Steps" series), `xenon_pct_eq`, `reactivity_pcm`. Cost measured and
  // re-checked against the #681 wire budget before landing — see the recorder's own
  // precision comment below and `Diagnostic/TUNING_LOG.md`.
  var FIELDS = {
    pwr: ['power_pct', 'tavg_c', 'thot_c', 'tcold_c', 'pressure_mpa', 'pzr_level_pct', 'sg_level_pct', 'steam_flow_normalized', 'fw_flow_normalized', 'steam_pressure_mpa'],
    pwr2: ['power_pct', 'tavg_c', 'thot_c', 'tcold_c', 'pressure_mpa', 'pzr_level_pct', 'sg_level_pct', 'steam_flow_normalized', 'fw_flow_normalized', 'steam_pressure_mpa', 'boron_ppm', 'rod_steps', 'xenon_pct_eq', 'reactivity_pcm'],
    rbmk: ['power_pct', 'fuel_temp_c', 'graphite_temp_avg_c', 'void_fraction_avg', 'reactivity_pcm', 'xenon_pct_eq', 'steam_pressure_mpa', 'drum_level_pct', 'channel_flow_pct'],
    bwr: ['power_pct', 'fuel_temp_c', 'vessel_pressure_mpa', 'vessel_level_pct', 'core_void_fraction', 'recirc_flow_pct', 'decay_heat_pct']
  };

  var GRID_SEC = 1.0;      // never sample finer than this, however slowly the plant is run
  var MAX_SAMPLES = 28800; // 8 h at 1× · 48 h at 3600×, where the grid is 6 s (14,400 -> 28,800 2026-12-18, owner: "sends the whole recording instead of cutting it off"; the Worker cap went 2 -> 4 MB with it)
  var MAX_EVENTS = 5000;
  var MAX_COMMANDS = 2000;
  var EPS = 1e-9;

  /* ------------------------------------------------------- SERIALISATION PRECISION (#681)
   * The ring is bounded in ROWS and was never bounded in BYTES, and the bytes were not
   * history — they were digits. Measured on PWR2 hot full power, 4 plant-hours, full stack:
   * 14,400 rows x 10 fields x 3 sides = 432,000 doubles written as `15.522619140623991`,
   * `304.61355115336687` — 5.3 MB of numbers inflated into 7.88 MB of JSON, gzipping to
   * 2,939 KB against the Worker's 2 MB cap. The report crossed the cap at 2 h 45 min of
   * plant time and could never be sent again for the rest of the session.
   *
   * Rounding happens HERE, at build() — the serialisation boundary — and NOT in the ring.
   * The recorder keeps full precision in memory for anything else that reads it; only the
   * exported copy is rounded, which is also why build() now COPIES its columns instead of
   * handing out live arrays.
   *
   * THE RULE IS MAGNITUDE-AWARE, not a flat number of decimals, because two of the ten PWR
   * channels are FRACTIONS (`steam_flow_normalized`, `fw_flow_normalized`) and the RBMK/BWR
   * lists add `void_fraction_avg` and `core_void_fraction`. A flat 4 dp is 1e-4 absolute,
   * which is three orders of magnitude under this plant's own instrument noise on a
   * pressure (sigma 0.02 MPa = 2.9 psi) — but on a decay-heat steam flow of 0.0008 it is a
   * 6 % quantisation, and natural circulation is exactly the regime a report is sent about.
   * So: 1e-4 absolute at or above unity, SIX SIGNIFICANT DIGITS below it. That is a rule a
   * newly added field cannot fall foul of, which a per-field decimal map would not be. */
  var VALUE_DP = 4;        // 1e-4 absolute for |x| >= 1 — 1 Pa on a pressure, 0.002 degF on a temp
  var VALUE_SIG = 6;       // ...and 6 significant digits below 1, so a fraction is not quantised
  var TIME_DP = 3;         // row timestamps to 1 ms; the grid floor is 1 s
  var MIN_KEPT_SAMPLES = 100;   // the byte trim never empties the recording

  function roundTo(x, dp) { var m = Math.pow(10, dp); return Math.round(x * m) / m; }

  function roundValue(x) {
    if (typeof x !== 'number' || !isFinite(x)) return x;   // null / NaN pass through as "no reading"
    var a = Math.abs(x);
    if (a === 0) return 0;
    if (a >= 1) return roundTo(x, VALUE_DP);
    return roundTo(x, Math.min(15, VALUE_SIG - 1 - Math.floor(Math.log10(a))));
  }

  function roundCol(col) {
    var out = new Array(col.length);
    for (var i = 0; i < col.length; i++) out[i] = roundValue(col[i]);
    return out;
  }

  /* Drop the OLDEST `rows` timeseries rows from an already-built bundle, IN PLACE, and say
   * so in the manifest. The wire budget lives in site/telemetry.js because only the code
   * about to POST knows how many bytes the body actually came to; this is the operation it
   * drives, and it is here because the SCHEMA is here (the same reason build() is).
   *
   * *(OWNER, 2026-09-09, #675: "When we hit the max length we can send for feedback we
   * should trim older data. Usually the most recent data is the most relevant.")* Note that
   * the ring ALREADY bounds itself — MAX_SAMPLES by compacting old rows (2026-12-18), MAX_EVENTS/MAX_COMMANDS by shift().
   * This is a second DENOMINATION of that same behaviour, in bytes rather than rows, not a
   * new policy. It is the BACKSTOP: with the rounding above, a full 4-hour ring gzips to
   * 32 % of the cap and this never fires. It exists so a wider field list or a longer ring
   * can never put the report back over the wire again.
   *
   * Returns the number of rows actually dropped — 0 when there is nothing left to give, so
   * the caller can stop rather than loop. */
  function trimOldest(bundle, rows) {
    var ts = bundle && bundle.timeseries;
    if (!ts || !ts.t || !ts.t.length) return 0;
    var n = Math.min(Math.max(0, Math.floor(rows)), ts.t.length - MIN_KEPT_SAMPLES);
    if (n <= 0) return 0;
    var from = ts.t[0];
    ts.t.splice(0, n);
    if (ts.accel) ts.accel.splice(0, n);
    ['v', 'lo', 'hi'].forEach(function (side) {
      if (!ts[side]) return;
      for (var i = 0; i < ts[side].length; i++) ts[side][i].splice(0, n);
    });
    var m = bundle.manifest || (bundle.manifest = {});
    var tr = m.trimmed || (m.trimmed = { reason: 'wire_budget', rows_dropped: 0, dropped_from_sim_time: from });
    tr.rows_dropped += n;
    tr.window_start_sim_time = ts.t.length ? ts.t[0] : null;
    return n;
  }

  function fieldsFor(plant) { return FIELDS[plant] || FIELDS.pwr; }

  /* Pack a true_state into the sampler's third side. Called from the fine sampler, which
   * runs up to CHART_SUB_MAX (240) times per broadcast — hence a typed array of the same
   * shape the other two sides use, so `foldExtremes` folds it with no special case. NaN is
   * "no reading", exactly as it is for the chart sides. */
  function pack(plant, trueState) {
    var F = fieldsFor(plant), out = new Float64Array(F.length);
    for (var i = 0; i < F.length; i++) {
      var x = trueState ? trueState[F[i]] : undefined;
      out[i] = (typeof x === 'number') ? x : NaN;
    }
    return out;
  }

  // ------------------------------------------------------------------ the recorder
  function Recorder(opts) {
    this._onEvent = (opts && opts.onEvent) || null;   // app.js hooks scram -> telemetry here
    this.rec = null;
  }

  Recorder.prototype.active = function () { return !!this.rec; };

  /* Start a new recording. A recording is per PLANT — a plant change resets, which is why
   * the field list is fixed here rather than read at export. */
  Recorder.prototype.reset = function (reason, meta, t, plant) {
    t = t || 0;
    var F = fieldsFor(plant);
    this.rec = {
      plant: plant, reason: reason, meta: meta || null,
      startSim: t, lastT: t,
      fields: F,
      // Columnar, not an array of row objects. Repeating ten property NAMES per row is what
      // costs; the same lesson the strip chart's buffer learned when 40 series cost 39.5 MB
      // as properties.
      //
      // THE FIGURE THAT USED TO BE HERE — "720 KB gzipped at the 14,400-row ring" — WAS
      // WRONG BY 4.07x (#681). It was measured on the RETIRED `pwr` engine's data and
      // inherited by reference ever since; on PWR2 the same ring measured 2,929 KB against
      // a 2 MB cap, which is how the report came to be unsendable from 2 h 45 min of plant
      // time onward. Measured 2026-09-10 on PWR2 hot full power, 4 plant-hours, full stack:
      // 2,939 KB as shipped, 646 KB with the build()-time rounding above. Re-measure it on
      // THIS plant before quoting it again.
      t: [], accel: [], v: [], lo: [], hi: [],
      events: [], commands: [],
      lastAlarms: null, lastScrammed: false,
      // Emit state: `nextT` is the sim time the next sample is due at; `pend` folds
      // everything since the last emit so a short excursion survives a coarse grid.
      nextT: t, pend: null, pendT: t,
      sawFine: false, sawBroadcast: false
    };
    for (var i = 0; i < F.length; i++) { this.rec.v.push([]); this.rec.lo.push([]); this.rec.hi.push([]); }
    this.event(t, 'session_start', { reason: reason, meta: meta || null });
    return this;
  };

  Recorder.prototype.event = function (t, type, detail) {
    var r = this.rec; if (!r) return;
    r.events.push({ t: t, type: type, detail: detail });
    if (r.events.length > MAX_EVENTS) r.events.shift();
    if (this._onEvent) this._onEvent(t, type, detail);
  };

  Recorder.prototype.command = function (t, command, blocked, error) {
    var r = this.rec; if (!r) return;
    r.commands.push({ t: t, command: command, blocked: !!blocked, error: !!error });
    if (r.commands.length > MAX_COMMANDS) r.commands.shift();
  };

  // ---- sampling -------------------------------------------------------------------
  // Fold one reading into the pending bucket. `v` may be a Float64Array from the sampler's
  // `dv` side or a plain array built from a broadcast snapshot; both index by field.
  function fold(r, v, lo, hi) {
    if (!r.pend) { r.pend = { v: [], lo: [], hi: [] }; for (var j = 0; j < r.fields.length; j++) { r.pend.v.push(null); r.pend.lo.push(null); r.pend.hi.push(null); } }
    var p = r.pend;
    for (var i = 0; i < r.fields.length; i++) {
      var x = v ? v[i] : NaN;
      if (x == null || !isFinite(x)) continue;         // no reading on this field
      p.v[i] = x;                                      // the LAST value, as the old row was
      var a = (lo && isFinite(lo[i])) ? lo[i] : x;
      var b = (hi && isFinite(hi[i])) ? hi[i] : x;
      // Negated comparisons: `p.lo[i]` starts null and every comparison against it must
      // seed rather than skip. Same shape as foldSide() in simulation_service.js.
      if (p.lo[i] == null || a < p.lo[i]) p.lo[i] = a;
      if (p.hi[i] == null || b > p.hi[i]) p.hi[i] = b;
    }
  }

  function emit(r, t, accel) {
    if (!r.pend) return;
    r.t.push(t); r.accel.push(accel);
    for (var i = 0; i < r.fields.length; i++) {
      r.v[i].push(r.pend.v[i]); r.lo[i].push(r.pend.lo[i]); r.hi[i].push(r.pend.hi[i]);
    }
    r.pend = null;
    if (r.t.length > MAX_SAMPLES) compact(r);
  }

  /* KEEP THE WHOLE SESSION *(OWNER, 2026-12-18: "Can we make it so when I send feedback on the test
   * site it sends the whole recording instead of cutting it off?")*. The ring used to shift() its
   * oldest row once full, so a 5 h 31 min TMI report arrived with only its last 4 h (bundle
   * mxsyilq2, 14,400 rows from 5238 s). Now a full ring MERGES the older half in pairs: each pair
   * becomes one row stamped at the later instant, carrying the later value and the min/max of both
   * buckets, so a short excursion still leaves its mark (the same fold the grid already does). Every
   * compaction frees a quarter of the ring; repeated ones leave the oldest stretch coarsest and the
   * recent hours at full resolution. Row count, and so the wire size, stays bounded by MAX_SAMPLES.
   * `r.compactions` rides out in manifest.sampling so a reader knows the spacing is not uniform. */
  function compact(r) {
    var n = r.t.length, half = Math.floor(n / 2), pairs = Math.floor(half / 2), F = r.fields.length;
    function fold(arr, pick) {
      var out = [];
      for (var i = 0; i < pairs; i++) out.push(pick(arr[2 * i], arr[2 * i + 1]));
      return out.concat(arr.slice(2 * pairs));
    }
    var later = function (a, b) { return b; };
    // A missing reading (null / NaN) is "no reading", never 0: Math.min(null, 5) is 0.
    var ok = function (x) { return typeof x === 'number' && isFinite(x); };
    var lo = function (a, b) { return !ok(a) ? b : !ok(b) ? a : Math.min(a, b); };
    var hi = function (a, b) { return !ok(a) ? b : !ok(b) ? a : Math.max(a, b); };
    r.t = fold(r.t, later); r.accel = fold(r.accel, later);
    for (var k = 0; k < F; k++) {
      r.v[k] = fold(r.v[k], later);
      r.lo[k] = fold(r.lo[k], lo);
      r.hi[k] = fold(r.hi[k], hi);
    }
    r.compactions = (r.compactions || 0) + 1;
  }

  /* One broadcast. `fineRows` is what the service accrued inside its step loop — the same
   * rows the strip chart draws — each carrying `dv` plus the `dlo`/`dhi` extremes folded
   * over its own sub-interval. Passing none is not an error: a headless harness or a plant
   * with no chart profile registers no sampler, and the recorder falls back to sampling the
   * broadcast snapshot, which is exactly what it did before #432. The bundle SAYS which
   * happened rather than leaving the reader to infer it from the spacing. */
  Recorder.prototype.tick = function (s, fineRows) {
    var r = this.rec;
    if (!r || !s || !s.metadata) return;
    var t = s.metadata.sim_time, accel = s.metadata.time_acceleration || 1;

    if (t < r.lastT - 0.001) this._rewind(t);
    r.lastT = t;

    this._alarms(s, t);

    var i;
    if (fineRows && fineRows.length) {
      r.sawFine = true;
      for (i = 0; i < fineRows.length; i++) {
        var f = fineRows[i];
        if (!f || f.t == null) continue;
        fold(r, f.dv, f.dlo, f.dhi);
        if (f.t >= r.nextT - EPS) { emit(r, f.t, accel); r.nextT = f.t + GRID_SEC; }
      }
    }
    // The broadcast instant itself. It is folded in every time — it costs one reading and
    // it is the only sample there is when no fine rows arrived.
    fold(r, pack(r.plant, s.true_state), null, null);
    if (!(fineRows && fineRows.length)) r.sawBroadcast = true;
    if (t >= r.nextT - EPS || !r.t.length) { emit(r, t, accel); r.nextT = t + GRID_SEC; }
  };

  Recorder.prototype._alarms = function (s, t) {
    var r = this.rec, byId = {}, i;
    for (i = 0; i < s.alarms.length; i++) {
      var a = s.alarms[i]; byId[a.id] = a.state;
      var was = r.lastAlarms ? r.lastAlarms[a.id] : a.state;
      // First pass (lastAlarms === null): capture only the NON-CLEAR starting state — an
      // already-alarmed panel is information, an all-clear one is inferable. The old rule
      // emitted every alarm as a clear→clear non-transition, 47 noise rows of the 48
      // events in each 2026-08-21 bundle (#504). Later passes log transitions only.
      var firstPass = r.lastAlarms === null;
      if (firstPass ? a.state !== 'clear' : was !== a.state) this.event(t, 'alarm', { id: a.id, state: a.state, was: was });
    }
    r.lastAlarms = byId;
    var sc = !!(s.rps_state && s.rps_state.scrammed);
    if (sc && !r.lastScrammed) {
      var reason = (s.rps_state.last_trip_reason || 'unknown');
      this.event(t, 'scram', { trip_reason: reason });
      this.event(t, 'trip_reason', { reason: reason });
    }
    r.lastScrammed = sc;
  };

  // Rewind / replay: drop the recorded future. The service clears its own fine buffer on the
  // same event, so no stale sub-sample splices in behind this.
  Recorder.prototype._rewind = function (t) {
    var r = this.rec, keep = function (e) { return e.t <= t + 0.001; };
    var n = 0;
    while (n < r.t.length && r.t[n] <= t + 0.001) n++;
    r.t.length = n; r.accel.length = n;
    for (var i = 0; i < r.fields.length; i++) { r.v[i].length = n; r.lo[i].length = n; r.hi[i].length = n; }
    r.events = r.events.filter(keep); r.commands = r.commands.filter(keep);
    r.pend = null; r.nextT = t;
    this.event(t, 'time_rewind', { to: t });
  };

  // ---- export ---------------------------------------------------------------------
  Recorder.prototype.readout = function () {
    var r = this.rec;
    return r ? { plant: r.plant, reason: r.reason, t: r.lastT || 0, samples: r.t.length,
                 events: r.events.length, commands: r.commands.length } : null;
  };

  /* Assemble the bundle. `ctx` carries everything that lives outside this file — the
   * snapshot, the ids the UI knows, the service seed, the perf summary and saveState() —
   * so the SCHEMA is here (and gateable) while the reaching-around stays in app.js. */
  Recorder.prototype.build = function (ctx) {
    var r = this.rec;
    if (!r) return null;
    ctx = ctx || {};
    var s = ctx.snapshot, t = (s && s.metadata) ? s.metadata.sim_time : r.lastT;
    // Final partial-grid sample, as the old export did — but ONLY if the export instant is
    // actually past the last recorded row. Emitting it unconditionally appends a duplicate
    // timestamp whenever a grid row landed exactly on the broadcast (every export at 3600×,
    // where the grid and the broadcast share instants), and a zero dt reads to any consumer
    // as an infinite sample rate.
    if (s && (!r.t.length || t > r.t[r.t.length - 1] + EPS)) {
      fold(r, pack(r.plant, s.true_state), null, null);
      emit(r, t, (s.metadata.time_acceleration || 1));
    }
    var bundle = {
      // 1.2 (#681): the timeseries is ROUNDED on the way out — see the precision block above.
      // A reader needs to know it is looking at 1e-4 resolution rather than raw doubles, and
      // `manifest.precision` says so in the bundle rather than in a changelog it cannot see.
      schema_version: '1.2', kind: 'reactor_dynamics_diagnosis',
      exported_at: ctx.exported_at || new Date().toISOString(),
      manifest: {
        plant_id: r.plant, design_version: ctx.design_version || null, engine_key: ctx.engine_key || null,
        initial_state: ctx.initial_state || null,
        scenario_id: ctx.scenario_id || null,
        follow_procedure_id: ctx.follow_procedure_id || null,
        session_start_reason: r.reason, session_start_meta: r.meta,
        session_start_sim_time: r.startSim, exported_sim_time: t,
        seed: ctx.seed,
        // NOT a rate. `grid_s` is the FLOOR — the true spacing is whatever the service's
        // fine grid gave, and only the per-row `t` knows it. See the header.
        sampling: {
          grid_s: GRID_SEC, extremes: true, compactions: r.compactions || 0,
          source: r.sawFine ? (r.sawBroadcast ? 'mixed' : 'fine') : 'broadcast'
        },
        precision: { value_dp: VALUE_DP, value_sig_below_1: VALUE_SIG, time_dp: TIME_DP }
      },
      // COPIES, rounded. Two reasons and both matter: the recorder keeps full precision in
      // memory (this is a serialisation rule, not a storage one), and a bundle that aliased
      // the live ring kept changing after it was handed out — the trim below would then have
      // eaten the recording itself.
      timeseries: {
        fields: r.fields.slice(),
        t: r.t.map(function (x) { return roundTo(x, TIME_DP); }),
        accel: r.accel.slice(),
        v: r.v.map(roundCol), lo: r.lo.map(roundCol), hi: r.hi.map(roundCol)
      },
      events: r.events, commands: r.commands,
      performance: ctx.performance || null,
      snapshot_end: ctx.snapshot_end || null
    };
    if (ctx.notes) bundle.notes = ctx.notes;
    return bundle;
  };

  RD.DiagRecorder = {
    create: function (opts) { return new Recorder(opts); },
    FIELDS: FIELDS,
    fieldsFor: fieldsFor,
    pack: pack,
    GRID_SEC: GRID_SEC,
    MAX_SAMPLES: MAX_SAMPLES,
    MIN_KEPT_SAMPLES: MIN_KEPT_SAMPLES,
    // The wire backstop (#681). site/telemetry.js drives it; it lives here because the
    // schema does. `roundValue` is exported so a gate can assert the rule directly rather
    // than infer it from a serialised string.
    trimOldest: trimOldest,
    roundValue: roundValue
  };
}(typeof globalThis !== 'undefined' ? globalThis : this));
