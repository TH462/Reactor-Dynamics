/*
 * run_m4.js — integration smoke test for the Control & Failure Layer (M4) wired onto the
 * shipped PWR: alarm lifecycle and reclassification, action locks, failure bookkeeping,
 * save/restore. PWR2 owns its trips, actuations and interlocks inside the engine, so those
 * are run_pwr2_protection / run_pwr2_shell / run_pwr2_kernel / run_pwr2_ctmt_esf.
 *
 *   node test/run_m4.js
 */
'use strict';
require('./load_pwr2.js');
var RD = globalThis.RD;

// ---- minimal stack: engine + layer, stepped with per-cycle evaluate (like M5) ----
function Stack(initial, seed) {
  this.engine = new RD.pwr2.shell.PWR2Engine({ initial_state: initial || 'hot_full_power', seed: seed });
  this.layer = new RD.ControlFailureLayer(this.engine);
  this.dt = 0.02;
}
Stack.prototype.cmd = function (c) { return this.layer.handleCommand(c); };
// `evaluate` is given the dt DELIBERATELY. It is optional in the kernel, and a harness that
// omits it silently gets the pre-2026-08-03 alarm behaviour — no dropout delay — which is
// exactly the "certifying a plant no player can produce" trap CLAUDE.md documents for the
// protection cadence (#153). This suite owns the alarm lifecycle, so it must run the real one.
Stack.prototype.run = function (seconds) {
  var n = Math.round(seconds / this.dt);
  for (var i = 0; i < n; i++) { this.engine.step(this.dt); this.layer.evaluate(this.engine.getInstruments(), this.dt); }
  return this;
};
Stack.prototype.ts = function () { return this.engine.getTrueState(); };
Stack.prototype.ins = function () { return this.engine.getInstruments(); };
Stack.prototype.alarm = function (id) { return this.layer.getAlarms().find(function (a) { return a.id === id; }); };
Stack.prototype.auto = function () { return this.layer.getAutomationState(); };

function test(name, fn) {
  var checks = [];
  var ck = function (desc, observed, pass, expected) { checks.push({ desc: desc, observed: observed, expected: expected, pass: !!pass }); };
  try { fn(ck); } catch (e) { ck('threw: ' + (e && e.message), String(e && e.stack || e), false, 'no throw'); }
  return { name: name, pass: checks.every(function (c) { return c.pass; }), checks: checks };
}

var T = [];

T.push(test('Trip reads INSTRUMENT not truth — instruments stuck safe, truth wild → NO trip', function (ck) {
  var s = new Stack('hot_full_power');
  s.run(2);
  // Freeze every instrument-based trip parameter at a safe value; pumps stay on
  // so __true_flow__ stays safe too.
  s.cmd({ action: 'set_instrument_failure', instrument_id: 'power_range', mode: 'stuck', value: 100 });
  s.cmd({ action: 'set_instrument_failure', instrument_id: 'tavg', mode: 'stuck', value: 304 });
  s.cmd({ action: 'set_instrument_failure', instrument_id: 'primary_pressure', mode: 'stuck', value: 15.4 });
  s.cmd({ action: 'set_instrument_failure', instrument_id: 'pzr_level', mode: 'stuck', value: 55 });
  s.cmd({ action: 'set_instrument_failure', instrument_id: 'sg_level', mode: 'stuck', value: 65 });
  // Drive TRUE state genuinely unsafe: loss of feedwater boils the SG dry, so
  // true SG level crashes far below its 12% low-level trip — but the frozen
  // instrument still reads 65%.
  s.cmd({ action: 'inject_failure', failure_id: 'loss_of_feedwater' });
  s.run(120);
  ck('true SG level genuinely unsafe (< 12%)', s.ts().sg_level_pct.toFixed(1), s.ts().sg_level_pct < 12, '< 12%');
  ck('instrument still reads safe', s.ins().sg_level.toFixed(1), s.ins().sg_level > 60, 'frozen ~65%');
  ck('no scram (trips read the safe instruments)', String(s.layer.rps.scrammed), s.layer.rps.scrammed === false, 'not scrammed');
}));

T.push(test('TMI — porv_open alarm suppressed by the lying indicator', function (ck) {
  var s = new Stack('hot_full_power');
  s.run(1);
  s.cmd({ action: 'inject_failure', failure_id: 'porv_indicator_stuck_closed' });
  s.cmd({ action: 'open_porv_manual' });
  s.run(2);
  ck('PORV truly open', s.ts().porv_open, s.ts().porv_open === true, true);
  ck('indicator reads closed', s.ins().porv_indicator, s.ins().porv_indicator === 'closed', 'closed');
  ck('porv_open alarm does NOT annunciate', s.alarm('porv_open').state, s.alarm('porv_open').state === 'clear', 'clear');
}));

// ---------------------------------------------------------------- PORV manual switch (#125)
// A real PORV takes two independent inputs to one solenoid: the automatic pressurizer-
// pressure channel and the operator's control switch. They were ONE command here, which is
// why the operator had no PORV control at all — the only way to give them one was to widen
// the command automatic relief already used, and then nothing could tell an operator lift
// from a relief lift. `open_porv_manual` is the operator's switch; `open_porv` stays the
// automatic and scenario-authored one (owner's design, 2026-07-31).
T.push(test('PORV — the operator switch is separate from automatic relief (#125)', function (ck) {
  var s = new Stack('hot_full_power');
  s.run(1);
  ck('nothing locked by default', JSON.stringify(s.auto().action_locks), (s.auto().action_locks || []).length === 0, '[]');
  var r = s.cmd({ action: 'open_porv_manual' });
  ck('operator can open it', JSON.stringify(r), !!(r && r.ok), 'accepted');
  s.run(2);
  ck('valve truly open', s.ts().porv_open, s.ts().porv_open === true, true);
  s.cmd({ action: 'close_porv' }); s.run(2);
  ck('and truly closed again', s.ts().porv_open, s.ts().porv_open === false, false);
}));

// The third check here is the one that matters. Locking the operator's switch must never
// disable overpressure protection — that would turn a teaching lockout into a safety
// defect, and it is exactly what a single shared command would have produced.
T.push(test('PORV — a scenario can lock the operator switch, and relief still works (#125)', function (ck) {
  var s = new Stack('hot_full_power');
  s.run(1);
  s.cmd({ action: 'set_action_lock', action_id: 'open_porv_manual' });
  ck('snapshot lists the locked action', JSON.stringify(s.auto().action_locks),
    (s.auto().action_locks || []).indexOf('open_porv_manual') >= 0, "['open_porv_manual']");

  // REFUSED, not silently dropped — a dead-looking button is the failure mode this repo
  // keeps finding, so the board has to be able to say why.
  var r = s.cmd({ action: 'open_porv_manual' });
  ck('operator open is refused with a reason', r && r.code, !!(r && r.code === 'ACTION_LOCKED'), 'ACTION_LOCKED');
  s.run(2);
  ck('and the valve did not move', s.ts().porv_open, s.ts().porv_open === false, false);

  // close_porv is deliberately NOT locked: it is the TMI-2 action itself, and it has to
  // stay available so a stuck valve can defeat it.
  var rc = s.cmd({ action: 'close_porv' });
  ck('close is still allowed', JSON.stringify(rc), !!(rc && rc.ok), 'accepted');

  // Automatic relief is a DIFFERENT command and is untouched. Drive pressure up on the
  // heaters and watch the valve lift anyway.
  s.cmd({ action: 'set_spray', pct: 0 });
  s.cmd({ action: 'set_heater', power_pct: 100 });
  // SAMPLED FINELY, and that is not cosmetic (2026-08-04, #337). This read `porv_open` once
  // every 15 s, which asserts a LATCH about something that is a pulse: the valve pops, blows
  // down and reseats. Measured over the same 600 s, the lift is open 32.78 % of the time in
  // ~1.55 s spans before #337 and 2.42 % in ~0.72 s spans after — because the PORV's own
  // inventory loss now drives the surge term too, so it relieves more efficiently and cycles
  // less. Nothing about relief got worse; the sample grid simply stopped landing on it. A
  // 0.5 s slice cannot miss a 0.72 s span, and it passes on the pre-#337 engine as well.
  var lifted = false;
  for (var i = 0; i < 1200 && !lifted; i++) { s.run(0.5); lifted = s.ts().porv_open === true; }
  ck('AUTOMATIC relief still lifts while the operator switch is locked',
    lifted + ' @ ' + s.ins().primary_pressure.toFixed(2) + ' MPa', lifted === true, true);
}));

/* #752 — THE REVOKE IS CONFIRMED, NOT TAKEN ON ONE SAMPLE (OWNER RULING 2026-09-14:
 * "Confirmation time (Recommended)"). `_permTest` reads an INSTRUMENT (HR1); this plant's
 * power_range channel carries sigma 0.2 x power/25, so 0.08 % at the 10 % permissive, and one
 * stray sample below it used to remove a standing block. MEASURED on the shipped channel at
 * DT 0.1 s over 24 plant-hours: at a true 10.02 % the first sub-10 reading arrives in 0.30 s
 * and the longest CONTINUOUS sub-10 run is 1.50 s; at 10.10 % they are 5.00 s and 0.50 s.
 * config.trip_block_revoke_confirm_s is 2.0 s and beats all of them.
 *
 * THE PAIR IS THE POINT. "Survives one sample" is satisfied by a revoke that never happens,
 * and "revokes" is satisfied by the shipped defect; neither alone can tell the fix from either
 * failure. The instruments are doctored rather than the plant ridden down, because the real
 * ride-down takes the power through the permissive in a way that cannot isolate ONE sample. */
T.push(test('Alarm lifecycle — clear → unack → ack → clear', function (ck) {
  var s = new Stack('hot_full_power');
  s.run(1);
  ck('starts clear', s.alarm('high_tavg').state, s.alarm('high_tavg').state === 'clear', 'clear');
  s.cmd({ action: 'set_instrument_failure', instrument_id: 'tavg', mode: 'stuck', value: 320 }); // > 312.2 alarm, < 335 trip
  s.run(1);
  ck('condition true → active_unacknowledged', s.alarm('high_tavg').state, s.alarm('high_tavg').state === 'active_unacknowledged', 'active_unacknowledged');
  s.cmd({ action: 'acknowledge_alarm', alarm_id: 'high_tavg' });
  s.run(0.2);
  ck('acknowledge → active_acknowledged', s.alarm('high_tavg').state, s.alarm('high_tavg').state === 'active_acknowledged', 'active_acknowledged');
  s.cmd({ action: 'clear_instrument_failure', instrument_id: 'tavg' });
  // 3 s, not 2: the annunciator holds a lit alarm for `alarm_min_on_s` (2.0 s) after its
  // condition goes false. At exactly 2 s this lands on the boundary the dropout is decided
  // on, which is a coin-flip to assert on. The lifecycle claim is unchanged — a cleared
  // condition still clears the alarm — it simply has a documented delay to outlast now.
  s.run(3);
  ck('condition clears → clear', s.alarm('high_tavg').state, s.alarm('high_tavg').state === 'clear', 'clear');
}));

T.push(test('SG PRESS HI RESET DIFFERENTIAL (#565) — in at the setpoint, out only under the clear line', function (ck) {
  // MEASURED full stack before the fix (loss of offsite power then a scram, so the atmospheric relief
  // valve holds the header across the 7.33 MPa setpoint for the first half hour): 52-92 transitions
  // in 30 min over seeds 1/7/99/4242, half of them re-lighting unacknowledged. With the 7.31 MPa clear
  // line: 2-4. Driven through a STUCK instrument so the condition is exact (the dropout-delay suite's
  // reasoning above): a header between the clear line and the setpoint must keep a lit tile lit.
  var row = RD.PWR_CONTROL.protection.alarms.filter(function (a) { return a.id === 'sg_press_high'; })[0];
  ck('the row declares a clear line under its setpoint', row && row.clears_below,
    !!row && row.clears_below != null && row.clears_below < row.setpoint, '< ' + (row && row.setpoint));
  var s = new Stack('hot_full_power');
  s.run(1);
  s.cmd({ action: 'set_instrument_failure', instrument_id: 'steam_pressure', mode: 'stuck', value: 7.34 });
  s.run(1);
  ck('over the setpoint it lights', s.alarm('sg_press_high').state, s.alarm('sg_press_high').state !== 'clear', 'lit');
  s.cmd({ action: 'set_instrument_failure', instrument_id: 'steam_pressure', mode: 'stuck', value: 7.32 });
  s.run(5);
  ck('back under the setpoint but over the clear line, it STAYS lit (no dropout on noise)', s.alarm('sg_press_high').state,
    s.alarm('sg_press_high').state !== 'clear', 'lit');
  s.cmd({ action: 'set_instrument_failure', instrument_id: 'steam_pressure', mode: 'stuck', value: 7.30 });
  s.run(RD.PWR_CONTROL.protection.alarm_min_on_s + 1);
  ck('under the clear line it drops out after the hold', s.alarm('sg_press_high').state,
    s.alarm('sg_press_high').state === 'clear', 'clear');
}));

T.push(test('Alarm DROPOUT DELAY — chatter is coalesced, a real recovery still clears', function (ck) {
  // The defect this guards, MEASURED full stack before the fix: an instrument sitting ON its
  // setpoint chattered at the evaluation cadence — charging_high did 2135 transitions in ten
  // sim-minutes with a MEDIAN LIT TIME OF 0.06 s, and an SGTR flashed eight alarms that way
  // including pzr_level_lolo, a CRITICAL. 60 ms cannot be read.
  //
  // Driven through a STUCK INSTRUMENT rather than by waiting for noise: the mechanism under
  // test is the kernel's timer, and a probe that depends on a PRNG crossing a threshold a
  // certain number of times would pin the noise stream instead (and re-seed into a different
  // answer). Stuck values make the condition exactly controllable.
  var s = new Stack('hot_full_power');
  s.run(1);
  var hold = RD.PWR_CONTROL.protection.alarm_min_on_s;
  ck('the plant declares a minimum on-time at all', hold, hold > 0, '> 0');

  // A single evaluation's worth of condition — the 0.06 s case, made deterministic.
  s.cmd({ action: 'set_instrument_failure', instrument_id: 'tavg', mode: 'stuck', value: 320 });
  s.run(0.06);
  s.cmd({ action: 'clear_instrument_failure', instrument_id: 'tavg' });
  s.run(0.5);
  ck('a momentary condition is still lit half a second later', s.alarm('high_tavg').state,
    s.alarm('high_tavg').state !== 'clear', 'not clear');

  // ...and it is the HOLD keeping it lit, not the condition: it must let go on its own.
  s.run(hold + 0.5);
  ck('and it drops out once the hold expires', s.alarm('high_tavg').state,
    s.alarm('high_tavg').state === 'clear', 'clear');

  // CHATTER: alternate the condition faster than the hold. The timer measures QUIET, not age,
  // so each re-assert resets it and the indication never drops — this is the check that fails
  // on a bare minimum-on-time, which cleared on the first false sample after expiry and
  // re-lit 0.2 s later (measured: 193 on-cycles instead of 8).
  var s2 = new Stack('hot_full_power');
  s2.run(1);
  var drops = 0, litOnce = false;
  for (var k = 0; k < 12; k++) {
    s2.cmd({ action: 'set_instrument_failure', instrument_id: 'tavg', mode: 'stuck', value: 320 });
    s2.run(0.06);
    if (s2.alarm('high_tavg').state !== 'clear') litOnce = true;
    s2.cmd({ action: 'clear_instrument_failure', instrument_id: 'tavg' });
    s2.run(0.4);                                   // quiet gap, comfortably shorter than the hold
    if (litOnce && s2.alarm('high_tavg').state === 'clear') drops++;
  }
  ck('the alarm actually lit — the chatter check is not vacuous', litOnce, litOnce === true, 'true');
  ck('12 chatter cycles produce ZERO dropouts', drops, drops === 0, '0');

  // The ACK survives a hold. Holding must not demand a fresh acknowledgement, or the hold
  // would manufacture the very flashing it exists to remove.
  var s3 = new Stack('hot_full_power');
  s3.run(1);
  s3.cmd({ action: 'set_instrument_failure', instrument_id: 'tavg', mode: 'stuck', value: 320 });
  s3.run(0.5);
  s3.cmd({ action: 'acknowledge_alarm', alarm_id: 'high_tavg' });
  s3.run(0.2);
  s3.cmd({ action: 'clear_instrument_failure', instrument_id: 'tavg' });
  s3.run(0.5);                                      // inside the hold
  ck('an acknowledged alarm stays acknowledged while held', s3.alarm('high_tavg').state,
    s3.alarm('high_tavg').state === 'active_acknowledged', 'active_acknowledged');
}));

T.push(test('acknowledge_all_alarms clears every standing alarm at once (#154)', function (ck) {
  // Only ever asserted as "the instructor gate does not block it" (run_campaign) —
  // the EFFECT was untested, so a no-op implementation passed.
  var s = new Stack('hot_full_power');
  s.run(1);
  s.cmd({ action: 'set_instrument_failure', instrument_id: 'tavg', mode: 'stuck', value: 320 });
  s.cmd({ action: 'set_instrument_failure', instrument_id: 'pzr_level', mode: 'stuck', value: 12 });
  s.run(1);
  var unack = function () {
    return s.layer.getAlarms().filter(function (a) { return a.state === 'active_unacknowledged'; });
  };
  var before = unack();
  ck('at least two alarms standing unacknowledged', before.length, before.length >= 2,
    '≥ 2 (' + before.map(function (a) { return a.id; }).join(',') + ')');
  s.cmd({ action: 'acknowledge_all_alarms' });
  s.run(0.2);
  ck('none left unacknowledged', unack().length, unack().length === 0, '0');
  var acked = s.layer.getAlarms().filter(function (a) { return a.state === 'active_acknowledged'; });
  ck('they are ACKNOWLEDGED, not cleared — the conditions still stand', acked.length,
    acked.length >= before.length, '≥ ' + before.length);
  // A NEW alarm after the sweep must still arrive unacknowledged: the command acks
  // what is standing, it does not latch the board quiet.
  s.cmd({ action: 'set_instrument_failure', instrument_id: 'sg_level', mode: 'stuck', value: 20 });
  s.run(1);
  ck('a later alarm still arrives unacknowledged', unack().length, unack().length >= 1, '≥ 1');
}));

T.push(test('#287 — losing shutdown cooling annunciates; the permissive stays one-shot', function (ck) {
  // OWNER RULING, 2026-07-31: "Keep it and enunciate" — and the ruling SURVIVES #453, which
  // is worth stating because the sentence it was written about does not. The ruling is about
  // the INDICATION: losing shutdown cooling must annunciate rather than pass silently, and
  // every check below still asserts exactly that.
  //
  // What changed underneath it (#453, 2026-08-11): there is no longer an RHR auto-entry
  // permissive to be one-shot. The comment here used to say "a real plant re-opens that
  // valve on purpose, not automatically" — correct, and the plant then went on to open it
  // automatically anyway. The auto-entry actuation is gone; the engine's block-open (2.76)
  // and autoclose (4.14) interlocks are untouched, and the absence of any automatic open is
  // pinned by the "#453" test above.
  //
  // Gated on the MODE, not on the RPS latch. The first cut of this alarm asked for
  // `rps_scrammed`, and measured, a Mode 5 plant reads `rps_scrammed = false` — it was
  // never tripped, it is simply cold — so the alarm could not fire in the one regime
  // where losing shutdown cooling is most dangerous. Mode is what says "RHR is the heat
  // sink here".
  var m5 = new Stack('cold_shutdown');
  m5.run(3);
  var st = function (s2) { return s2.alarm('rhr_not_aligned').state; };
  ck('Mode 5 with cooling in service is quiet', m5.ins().plant_mode + '/' + st(m5),
    m5.ins().plant_mode === 5 && st(m5) === 'clear', 'mode 5, clear');
  m5.cmd({ action: 'set_rhr', active: false });        // the loss — however it arises
  m5.run(3);
  ck('losing RHR in Mode 5 ANNUNCIATES', st(m5), st(m5) !== 'clear', 'active');
  ck('it is a warning on panel B, not a casualty alarm', m5.alarm('rhr_not_aligned').priority,
    m5.alarm('rhr_not_aligned').priority === 'warning', 'warning');
  ck('and it is NOT auto-acknowledged — this is news, not a lineup',
    st(m5), st(m5) === 'active_unacknowledged', 'active_unacknowledged');
  // Nothing re-aligns it on its own: the permissive is one-shot AND its condition
  // (rps_scrammed) is false in Mode 5, so the operator owns the recovery.
  ck('nothing re-aligns RHR by itself (the ruled-on one-shot)', m5.ts().rhr_active,
    m5.ts().rhr_active === false, 'false');
  m5.cmd({ action: 'set_rhr', active: true });
  m5.run(3);
  ck('operator re-alignment clears it', st(m5) + ' (rhr_active=' + m5.ts().rhr_active + ')',
    st(m5) === 'clear' && m5.ts().rhr_active === true, 'clear');
  // At power RHR is not aligned either, and that is entirely normal — the alarm must
  // not fire outside the regime, or it is standing for the whole of Mode 1.
  var hot = new Stack('hot_full_power');
  hot.run(3);
  ck('at power, RHR unaligned is NORMAL and stays quiet',
    'mode ' + hot.ins().plant_mode + ', rhr_active=' + hot.ts().rhr_active + ', ' + st(hot),
    hot.ts().rhr_active === false && st(hot) === 'clear', 'clear');
  // ---- PZR HTRS SHED asks for an acknowledgement (#577) -----------------------------------
  //
  // The lamp shipped at `status`, which is the ONE class that cannot ask the operator for
  // anything: a status row is acknowledged on the plant's behalf the moment it arrives *(OWNER
  // RULING, 2026-07-28: "I want status-class alarms to spawn (and arrive) pre-acknowledged")*
  // and the board sorts it last behind a grey dot. Its own authoring comment says the shed is
  // "the one the player is expected to ACT on" — the heaters come back with one button — so it
  // was written as a demand and rendered as furniture. Raised to `caution` at #577 *(OWNER
  // RULING, 2026-08-28: "go with as recommended for all")*.
  //
  // THE EFFECT IS THE CLAIM, not the field. `priority === 'caution'` alone would pass on a
  // kernel that auto-acked every class, so the second check is the one with teeth: the tile
  // must actually arrive UNACKNOWLEDGED. Same pair, same reason, as the RHR block above.
  var shedS = new Stack('hot_full_power');
  shedS.run(3);
  ck('PZR HTRS SHED is quiet on a healthy plant', shedS.alarm('pzr_heaters_shed').state,
    shedS.alarm('pzr_heaters_shed').state === 'clear', 'clear');
  shedS.cmd({ action: 'inject_failure', failure_id: 'large_loca', severity: 0.4 });
  shedS.run(120);
  var shedSt = shedS.alarm('pzr_heaters_shed').state;
  ck('a safety injection sheds the heaters and ANNUNCIATES', shedSt, shedSt !== 'clear', 'active');
  ck('it is a caution, not a status — losing pressure control is not a lineup report',
    shedS.alarm('pzr_heaters_shed').priority,
    shedS.alarm('pzr_heaters_shed').priority === 'caution', 'caution');
  ck('and it is NOT auto-acknowledged — the operator owes the reload',
    shedSt, shedSt === 'active_unacknowledged', 'active_unacknowledged');

  // THE STRUCTURAL CLAIM, strengthened at #453. This used to read the auto-entry row out of
  // config and pin the ABSENCE OF A RESET on it, so it could not quietly re-arm. There is now
  // no row at all, and "no actuation targets set_rhr" is both the stronger claim and one that
  // cannot pass vacuously — a reinstated auto-open of any shape reddens it, including a
  // conditioned one, which the old form would have waved through.
  var acts = (RD.PWR_PROTECTION || RD.PWRControl || {}).actuations ||
             (hot.layer.config && hot.layer.config.actuations) || [];
  var rhrActs = acts.filter(function (a) { return a.action === 'set_rhr' || a.action === 'set_dhr'; });
  ck('NO actuation opens RHR — placing shutdown cooling in service is an operator evolution (#453)',
    rhrActs.length + ' actuation(s) targeting set_rhr/set_dhr', rhrActs.length === 0, '0');
  // …and no ESF arm survives it either: an arm with no actuation to arm is a control that
  // does nothing (the Q4 orphan-control case). Board-side, RHR keeps ALIGN and ISOLATE.
  var esf = (hot.layer.config && hot.layer.config.esf_systems) || [];
  ck('…and the orphaned RHR ESF arm went with it',
    '[' + esf.map(function (e) { return e.id; }).join(', ') + ']',
    esf.filter(function (e) { return e.id === 'rhr'; }).length === 0, 'no rhr arm');
}));

T.push(test('#294 — MODE 4 is a cold mode too: the whole COLD_MODES half was untested', function (ck) {
  // `COLD_MODES = [4, 5]` (pwr_control.js) gates SIX behaviours: the #287 alarm's
  // `condition`, plus four reclassify rules that turn expected cold-plant indications
  // into `status` instead of leaving them as warnings. Everything above this test
  // exercises Mode 5 only, and MEASURED, narrowing COLD_MODES to `[5]` left run_m4,
  // run_pwr, run_ops, run_contract, run_reachability and run_hardrules ALL GREEN —
  // 185/240/351/139/58/75, every one at baseline. So the Mode 4 half could be deleted
  // outright without a gate objecting.
  //
  // What that injection actually does to a correctly-cooled-down plant: low_tavg and
  // pzr_pressure_low revert to warnings, turbine_trip reverts to a warning, and
  // pzr_pressure_lolo comes back as a CRITICAL — a casualty alarm on a plant that is
  // depressurized exactly as the procedure intends — while the one alarm carrying real
  // news, RHR NOT IN SERVICE, vanishes entirely because its condition no longer matches.
  //
  // Mode 4 matters because it is where a plant spends most of a cooldown from power, and
  // it is where the #287 sequence actually lands (measured: the cooldown ends Mode 4 at
  // 147.5 °C / 297 °F, 280 psi / 1.93 MPa). The test above reaches its loss with an
  // operator `set_rhr active:false` in Mode 5; this one reaches Mode 4 the way the plant
  // really does — by LOSING shutdown cooling and heating up on decay + pump heat — so the
  // mechanism is the engine's, not the probe's.
  var m4 = new Stack('cold_shutdown');
  m4.run(3);
  // CLAUDE.md trap: the engine silently ignores a string IC. Assert it rather than trust it.
  ck('IC really is Mode 5 cold shutdown', m4.ins().plant_mode + ', ' + m4.ts().tavg_c.toFixed(1) + ' °C',
    m4.ins().plant_mode === 5 && m4.ts().tavg_c < 93, 'mode 5, < 93 °C');
  m4.cmd({ action: 'set_rhr', active: false });   // lose the heat sink
  m4.cmd({ action: 'set_rcp', running: true });   // pump heat does the rest
  var t = 0;
  while (t < 6000 && m4.ins().plant_mode !== 4) { m4.run(100); t += 100; }
  m4.run(600);   // walk clear of the 93 °C boundary rather than asserting on top of it
  var tavg = m4.ts().tavg_c;
  ck('the plant heated into Mode 4 on its own', 'mode ' + m4.ins().plant_mode + ', ' +
    tavg.toFixed(1) + ' °C (' + (tavg * 9 / 5 + 32).toFixed(0) + ' °F) after ' + t + ' s',
    m4.ins().plant_mode === 4 && tavg > 93 && tavg < 177, 'mode 4, 93..177 °C');
  var pr = function (id) { var a = m4.alarm(id); return a ? a.priority : 'absent'; };
  var stOf = function (id) { var a = m4.alarm(id); return a ? a.state : 'absent'; };
  // The four reclassifications. These are the ones that revert under the injection, and
  // three of them still APPEAR either way — only their priority moves — which is exactly
  // what a presence-only check cannot see. Assert the priority.
  [['low_tavg', 'coolant cold'], ['pzr_pressure_low', 'pzr depressurized'],
   ['pzr_pressure_lolo', 'pzr very low'], ['turbine_trip', 'turbine secured']
  ].forEach(function (p) {
    ck('Mode 4: ' + p[0] + ' reads STATUS, not a warning (' + p[1] + ')', pr(p[0]),
      pr(p[0]) === 'status', 'status');
  });
  // The one that must NOT be downgraded — losing the heat sink is news in Mode 4 just as
  // it is in Mode 5. Under the injection this reads 'absent', not a softer priority.
  ck('Mode 4: losing RHR still ANNUNCIATES as a warning', pr('rhr_not_aligned') + '/' + stOf('rhr_not_aligned'),
    pr('rhr_not_aligned') === 'warning' && stOf('rhr_not_aligned') === 'active_unacknowledged',
    'warning, active_unacknowledged');
  // …and the operator owns the recovery here too. Pressure is below the block-open
  // permissive, so re-alignment is available — the point is that nothing did it for him.
  ck('nothing re-aligned RHR by itself in Mode 4 either', m4.ts().rhr_active,
    m4.ts().rhr_active === false, 'false');
  m4.cmd({ action: 'set_rhr', active: true });
  m4.run(20);
  ck('operator re-alignment clears it, still in Mode 4',
    'mode ' + m4.ins().plant_mode + ', ' + stOf('rhr_not_aligned'),
    m4.ins().plant_mode === 4 && stOf('rhr_not_aligned') === 'clear', 'mode 4, clear');
}));

T.push(test('Failure bookkeeping — re-inject updates severity in place; snapshot {id,severity}', function (ck) {
  var s = new Stack('hot_full_power');
  s.cmd({ action: 'inject_failure', failure_id: 'sgtr', severity: 0.3 });
  var af1 = s.layer.getActiveFailures();
  ck('active_failures carries {id,severity}', JSON.stringify(af1), af1.length === 1 && af1[0].id === 'sgtr' && Math.abs(af1[0].severity - 0.3) < 1e-9, '[{sgtr,0.3}]');
  s.cmd({ action: 'inject_failure', failure_id: 'sgtr', severity: 0.7 });   // re-inject
  var af2 = s.layer.getActiveFailures();
  ck('re-inject updates in place (no duplicate)', af2.length, af2.length === 1, '1 entry');
  ck('severity updated to 0.7', af2[0].severity, Math.abs(af2[0].severity - 0.7) < 1e-9, '0.7');
  s.cmd({ action: 'clear_failure', failure_id: 'sgtr' });
  ck('clear removes it', s.layer.getActiveFailures().length, s.layer.getActiveFailures().length === 0, '0');
}));

T.push(test('Failure catalog — built from data, categorized, with severity meta', function (ck) {
  var s = new Stack('hot_full_power');
  var cat = s.layer.getFailureCatalog();
  var sgtr = cat.find(function (e) { return e.id === 'sgtr'; });
  var sensor = cat.find(function (e) { return e.id === 'tavg_sensor_failure'; });
  var cats = {}; cat.forEach(function (e) { cats[e.category] = true; });
  ck('catalog non-empty', cat.length, cat.length >= 20, '≥ 20');
  ck('sgtr categorized coolant + has severity_meta', sgtr && sgtr.category + '/' + !!sgtr.severity_meta, sgtr && sgtr.category === 'coolant' && !!sgtr.severity_meta, 'coolant/true');
  ck('instrument failure categorized', sensor && sensor.category, sensor && sensor.category === 'instrument', 'instrument');
  ck('uses the documented category set', Object.keys(cats).join(','),
    Object.keys(cats).every(function (c) { return ['reactivity', 'coolant', 'power', 'instrument', 'safety_system'].indexOf(c) !== -1; }), 'valid categories');
}));

T.push(test('Save / restore — layer runtime state round-trips', function (ck) {
  var s = new Stack('hot_full_power', 7);
  s.run(1);
  s.cmd({ action: 'inject_failure', failure_id: 'sgtr', severity: 0.4 });
  s.cmd({ action: 'set_instrument_failure', instrument_id: 'tavg', mode: 'stuck', value: 320 });
  s.run(1);
  s.cmd({ action: 'acknowledge_alarm', alarm_id: 'high_tavg' });
  var snap = s.layer.saveState();
  // Mutate, then restore.
  s.cmd({ action: 'clear_all_failures' });
  s.layer.register = 'industry';
  s.layer.loadState(snap);
  ck('register restored', s.layer.register, s.layer.register === 'learning', 'learning');
  ck('active failure + severity restored', JSON.stringify(s.layer.getActiveFailures()), s.layer.getActiveFailures().length === 1 && Math.abs(s.layer.getActiveFailures()[0].severity - 0.4) < 1e-9, '[{sgtr,0.4}]');
  ck('alarm ack state restored', s.alarm('high_tavg').state, s.alarm('high_tavg').state === 'active_acknowledged', 'active_acknowledged');
}));

// ---------------------------------------------------------------------------
// #240 — alarm CONDITION PROCESSING. Owner ruling 2026-07-28: mode-dependent
// severity (option 1) + reword the RCP annunciator when the pumps were secured
// rather than tripped (option 2). Sourced to NUREG-0700 Rev 4 (ML26022A094)
// §4.1.2-7 / Table 4.1 — see the comment block over ControlLayer._reclassify.
//
// The four suites below are deliberately split into the two claims that MUST
// change and the two that MUST NOT. The must-nots pin what the reclassification
// is forbidden to touch, which is the half of this feature that can go wrong
// silently (HR10).
//
// Validated against the OLD behaviour, 2026-07-28 (`git stash` of the four source
// files, this file kept): every SUBSTANTIVE check in the two must-not suites
// passes pre-#240 — PZR PRESS LO stays warning, PZR PRESS LO LO stays critical,
// TURB TRIP stays warning post-trip, the lifecycle and ACK behaviour are
// unchanged, and stripping the rules reproduces the old two standing criticals.
// The only pre-#240 failures there are the checks that read machinery which did
// not yet exist (`plant_mode`, `base_priority`), which cannot be satisfied on
// either side. Both must-change suites fail wholesale pre-#240, as they should.
// ---------------------------------------------------------------------------

T.push(test('#240 — a planned Mode 5 lineup annunciates as STATUS, not as a casualty', function (ck) {
  var s = new Stack('cold_shutdown');
  s.run(2);
  ck('plant declares Mode 5', String(s.ins().plant_mode), s.ins().plant_mode === 5, '5');
  var active = s.layer.getAlarms().filter(function (a) { return a.state !== 'clear'; });
  var crit = active.filter(function (a) { return a.priority === 'critical'; });
  // The headline defect: two CRITICAL alarms standing on a healthy, planned
  // cold-shutdown spawn. Pre-#240 this observed 2 (pzr_pressure_lolo, rcp_trip).
  ck('no critical alarm stands on a healthy cold plant', crit.map(function (a) { return a.id; }).join(',') || 'none',
     crit.length === 0, 'none');
  // …but every condition is still annunciated. Reclassify must never filter.
  ck('all five conditions still annunciate', active.length, active.length === 5, '5');
  ['low_tavg', 'pzr_pressure_low', 'pzr_pressure_lolo', 'rcp_trip', 'turbine_trip'].forEach(function (id) {
    var a = s.alarm(id);
    ck(id + ' reads status', a && a.priority, a && a.priority === 'status', 'status');
    // §4.3.6-3: personnel must not be left to guess that a mode-defined change
    // took effect — the tile says why, and reports what it was authored as.
    ck(id + ' says it was reclassified', a && a.base_priority, a && !!a.base_priority, 'a base priority');
  });
  ck('the RCP tile reads SECURED, not TRIP', s.alarm('rcp_trip').tile_label,
     /Secured/.test(s.alarm('rcp_trip').tile_label), 'Reactor Coolant Pumps Secured');
}));

T.push(test('#240 — the RCP annunciator discriminates SECURED from TRIPPED, in any mode', function (ck) {
  // Option 2 is keyed on the handswitch, NOT on the plant mode: securing at power
  // is planned, and a pump lost in Mode 5 is still a casualty. Both directions.
  var s = new Stack('hot_full_power');
  s.run(2);
  s.cmd({ action: 'set_rcp', running: false });
  s.run(2);
  ck('secured by command at power → status', s.alarm('rcp_trip').priority, s.alarm('rcp_trip').priority === 'status', 'status');
  ck('…and reads SECURED', s.alarm('rcp_trip').tile_label, /Secured/.test(s.alarm('rcp_trip').tile_label), 'Secured');
  // ...and the same pumps lost to a trip at power are a casualty.
  var t = new Stack('hot_full_power');
  t.run(2);
  t.cmd({ action: 'inject_failure', failure_id: 'rcp_trip' });
  t.run(2);
  ck('tripped at power → critical', t.alarm('rcp_trip').priority, t.alarm('rcp_trip').priority === 'critical', 'critical');
  ck('…and reads TRIP', t.alarm('rcp_trip').tile_label, /Trip/.test(t.alarm('rcp_trip').tile_label), 'Reactor Coolant Pump Trip');
  // The mirror case: a genuine loss of the pumps in the COLD plant, where a
  // mode-based rule would have wrongly called it planned.
  var c = new Stack('cold_shutdown');
  c.run(2);
  c.cmd({ action: 'set_rcp', running: true });     // heatup: pumps started
  c.run(2);
  ck('RCP alarm clears once the pumps run', c.alarm('rcp_trip').state, c.alarm('rcp_trip').state === 'clear', 'clear');
  c.cmd({ action: 'inject_failure', failure_id: 'rcp_trip' });
  c.run(2);
  ck('a pump lost in Mode 5 still reads CRITICAL', c.alarm('rcp_trip').priority,
     c.alarm('rcp_trip').priority === 'critical', 'critical');
}));

T.push(test('#240 — Mode 3 keeps full severity (the mode floor must not reach Hot Standby)', function (ck) {
  // Hot Standby is where a plant sits after a trip and where a real
  // depressurization must read at full severity. This suite passes on the
  // pre-#240 code too: it pins what must NOT move.
  var s = new Stack('hot_zero_power');   // the Mode 3, Hot Standby IC
  s.run(2);
  ck('plant declares Mode 3', String(s.ins().plant_mode), s.ins().plant_mode === 3, '3');
  // Drive the pressure indication below both alarm setpoints without touching
  // the mode (a stuck transmitter — the alarm layer reads instruments, HR1).
  s.cmd({ action: 'set_instrument_failure', instrument_id: 'primary_pressure', mode: 'stuck', value: 12.0 });
  s.run(2);
  ck('PZR PRESS LO stays a warning in Mode 3', s.alarm('pzr_pressure_low').priority,
     s.alarm('pzr_pressure_low').priority === 'warning', 'warning');
  ck('PZR PRESS LO LO stays CRITICAL in Mode 3', s.alarm('pzr_pressure_lolo').priority,
     s.alarm('pzr_pressure_lolo').priority === 'critical', 'critical');
  ck('neither carries a base_priority (no rule fired)', String(s.alarm('pzr_pressure_lolo').base_priority),
     s.alarm('pzr_pressure_lolo').base_priority === undefined, 'undefined');
  // The post-trip case for the turbine annunciator: after a scram the plant is in
  // Mode 3 with the turbine tripped, and that is real news, not a lineup.
  var t = new Stack('hot_full_power');
  t.run(2);
  t.cmd({ action: 'scram' });
  t.run(60);
  ck('post-trip plant is in Mode 3', String(t.ins().plant_mode), t.ins().plant_mode === 3, '3');
  ck('TURB TRIP stays a warning post-trip', t.alarm('turbine_trip').priority,
     t.alarm('turbine_trip').priority === 'warning', 'warning');
}));

T.push(test('#240 — reclassification never suppresses, delays or invents an annunciation', function (ck) {
  // The HR1 property the whole mechanism rests on: a rule may not suppress, delay
  // or invent an annunciation. Same instrument condition, same lifecycle — only
  // priority, label, and (per the follow-up ruling) the ACK demand differ.
  //
  // CHANGED 2026-07-29 by the follow-up ruling ("I want status-class alarms to
  // spawn (and arrive) pre-acknowledged"): this suite used to assert that every
  // active tile read `active_unacknowledged`, which was true pre-ruling and is
  // deliberately false now. What it was actually pinning — that a reclassified
  // tile is genuinely ACTIVE and runs a normal lifecycle — is pinned below
  // without pinning the ack state, which its own suite now owns.
  var s = new Stack('cold_shutdown');
  s.run(2);
  var alarms = s.layer.getAlarms();
  var active = alarms.filter(function (a) { return a.state !== 'clear'; });
  ck('reclassified tiles carry a real lifecycle state', active.map(function (a) { return a.state; }).join(','),
     active.every(function (a) { return a.state === 'active_acknowledged' || a.state === 'active_unacknowledged'; }),
     'all active_*');
  // …and it ends normally: the condition goes away, the tile clears, whatever it
  // was reclassified to. On its OWN stack — `s` must keep its reclassified tiles
  // active for the restore check at the bottom of this suite.
  var lc = new Stack('cold_shutdown');
  lc.run(2);
  lc.cmd({ action: 'set_rcp', running: true });
  lc.run(2);
  ck('a reclassified alarm clears normally', lc.alarm('rcp_trip').state,
     lc.alarm('rcp_trip').state === 'clear', 'clear');
  // And a CLEAR alarm is never reclassified (there is nothing to present).
  ck('a clear alarm carries no base_priority', String(s.alarm('high_flux').base_priority),
     s.alarm('high_flux').base_priority === undefined, 'undefined');
  // Falsification: with the rules stripped, the Mode 5 spawn must go back to
  // reading two criticals. This is what proves the suite above is measuring the
  // rules and not some incidental property of the cold IC.
  //
  // The alarm SPECS are shared module-level objects (config.alarms is a concat,
  // but its elements are not copies), so this saves and restores rather than
  // deleting — leaving them stripped would silently disarm any later suite.
  var bare = new Stack('cold_shutdown');
  var saved = bare.layer.config.alarms.map(function (a) { return a.reclassify; });
  bare.layer.config.alarms.forEach(function (a) { delete a.reclassify; });
  var bareCrit;
  try {
    bare.run(2);
    bareCrit = bare.layer.getAlarms().filter(function (a) {
      return a.state !== 'clear' && a.priority === 'critical';
    });
  } finally {
    bare.layer.config.alarms.forEach(function (a, i) { if (saved[i]) a.reclassify = saved[i]; });
  }
  ck('without the rules, the old 2 criticals return', bareCrit.map(function (a) { return a.id; }).join(','),
     bareCrit.length === 2 && bareCrit.map(function (a) { return a.id; }).sort().join(',') === 'pzr_pressure_lolo,rcp_trip',
     'pzr_pressure_lolo,rcp_trip');
  ck('the rules are restored afterwards', String(!!s.alarm('rcp_trip').base_priority),
     !!s.layer.getAlarms().find(function (a) { return a.id === 'rcp_trip'; }).base_priority, 'true');
}));

// ---------------------------------------------------------------------------
// #240 follow-up — the STATUS class does not demand an acknowledgment.
// Owner ruling 2026-07-29: "I want status-class alarms to spawn (and arrive)
// pre-acknowledged." NUREG-0700 Rev 4 Table 4.1, Status-Alarm Separation:
// "separates status annunciators from alarms that require operator action."
//
// This is the whole `status` tier, not only #240's reclassified tiles — the
// authored ones (hpi_active here; RCIC RUNNING on the BWR) have never required
// action either and demanded an ACK anyway.
//
// Both suites FAIL wholesale on the pre-ruling source (everything active spawned
// unacknowledged), as they must. The regression checks inside them — a warning
// alarm still arrives unacknowledged, an operator ack is never undone — pass on
// BOTH sides, which is what makes them worth having.
// ---------------------------------------------------------------------------

T.push(test('#240 — a status-class alarm arrives pre-acknowledged; a real one still does not', function (ck) {
  // (a) reclassified status: the whole cold-shutdown spawn.
  var s = new Stack('cold_shutdown');
  s.run(2);
  var active = s.layer.getAlarms().filter(function (a) { return a.state !== 'clear'; });
  var unack = active.filter(function (a) { return a.state === 'active_unacknowledged'; });
  ck('the healthy cold spawn asks for no acknowledgment', unack.map(function (a) { return a.id; }).join(',') || 'none',
     unack.length === 0, 'none');
  ck('…and all five are still annunciating', active.length, active.length === 5, '5');
  ck('every one reads acknowledged', active.map(function (a) { return a.state; }).join(','),
     active.every(function (a) { return a.state === 'active_acknowledged'; }), 'all active_acknowledged');

  // (b) AUTHORED status, with no reclassify rule anywhere near it.
  var h = new Stack('hot_full_power');
  h.run(1);
  /* The fan-cooler realign: indication-only, no reclassify rule. A large LOCA raises it, and
   * raises SAFETY INJECTION beside it, which #603 moved off `status`: it must ask for an ack. */
  ck('CTMT FANS SI is authored `status`', h.alarm('ctmt_fans_si').priority,
     h.alarm('ctmt_fans_si').priority === 'status', 'status');
  ck('…with no rule involved', String(h.alarm('ctmt_fans_si').base_priority),
     h.alarm('ctmt_fans_si').base_priority === undefined, 'undefined');
  h.cmd({ action: 'inject_failure', failure_id: 'large_loca', severity: 1 });
  h.run(90);
  ck('an authored status alarm arrives acknowledged too', h.alarm('ctmt_fans_si').state,
     h.alarm('ctmt_fans_si').state === 'active_acknowledged', 'active_acknowledged');
  ck('SAFETY INJECTION is critical and arrives UNACKNOWLEDGED (#603)',
     h.alarm('hpi_active').priority + '/' + h.alarm('hpi_active').state,
     h.alarm('hpi_active').priority === 'critical' &&
     h.alarm('hpi_active').state === 'active_unacknowledged', 'critical/active_unacknowledged');

  // (c) The regression that matters: a real alarm is untouched. Passes pre-ruling.
  h = new Stack('hot_full_power');
  h.run(1);
  h.cmd({ action: 'set_instrument_failure', instrument_id: 'tavg', mode: 'stuck', value: 320 });
  h.run(1);
  ck('a warning alarm still arrives UNACKNOWLEDGED', h.alarm('high_tavg').state,
     h.alarm('high_tavg').state === 'active_unacknowledged', 'active_unacknowledged');
  ck('…and still reads warning', h.alarm('high_tavg').priority,
     h.alarm('high_tavg').priority === 'warning', 'warning');
}));

T.push(test('#240 — an auto-acknowledged alarm hands the ACK back when it escalates', function (ck) {
  // The failure mode this exists to prevent: the plant acknowledges a tile
  // because the condition is planned, the condition then stops being planned, and
  // a genuine critical sits lit and steady having never flashed.
  var s = new Stack('hot_full_power');
  s.run(2);
  s.cmd({ action: 'set_rcp', running: false });          // planned securing
  s.run(2);
  ck('secured pumps annunciate as status', s.alarm('rcp_trip').priority,
     s.alarm('rcp_trip').priority === 'status', 'status');
  ck('…and arrive acknowledged', s.alarm('rcp_trip').state,
     s.alarm('rcp_trip').state === 'active_acknowledged', 'active_acknowledged');
  // PWR2 cannot turn a secured pump into a tripped one, so the rule's own condition is dropped.
  var gi = s.engine.getInstruments;
  s.engine.getInstruments = function () { return Object.assign({}, gi.call(this), { rcp_secured: false }); };
  s.run(2);
  ck('the escalated alarm is critical again', s.alarm('rcp_trip').priority,
     s.alarm('rcp_trip').priority === 'critical', 'critical');
  ck('…and DEMANDS acknowledgment again', s.alarm('rcp_trip').state,
     s.alarm('rcp_trip').state === 'active_unacknowledged', 'active_unacknowledged');
  ck('the auto-ack bookkeeping was released', JSON.stringify(s.layer.alarmAutoAcked),
     s.layer.alarmAutoAcked.rcp_trip === undefined, 'no rcp_trip entry');

  // An OPERATOR acknowledgment is never handed back — only the plant's own is.
  s.cmd({ action: 'acknowledge_alarm', alarm_id: 'rcp_trip' });
  s.run(2);
  ck('an operator ack sticks through the same evaluation', s.alarm('rcp_trip').state,
     s.alarm('rcp_trip').state === 'active_acknowledged', 'active_acknowledged');

  // Save/restore carries the distinction: without it, a restored cold plant would
  // never hand its acknowledgments back on heatup.
  var c = new Stack('cold_shutdown');
  c.run(2);
  ck('the cold spawn records what IT acknowledged', Object.keys(c.layer.alarmAutoAcked).sort().join(','),
     Object.keys(c.layer.alarmAutoAcked).length === 5, '5 ids');
  c.layer.loadState(c.layer.saveState());
  ck('…and it round-trips', Object.keys(c.layer.alarmAutoAcked).sort().join(','),
     Object.keys(c.layer.alarmAutoAcked).length === 5, '5 ids');
  // Old saves predate the field: nothing is auto-acked, so nothing is handed
  // back. Conservative — re-flashing a tile the operator dealt with is the
  // harmful direction.
  var legacy = c.layer.saveState();
  delete legacy.alarmAutoAcked;
  c.layer.loadState(legacy);
  ck('an old save restores with no auto-acks', JSON.stringify(c.layer.alarmAutoAcked),
     Object.keys(c.layer.alarmAutoAcked).length === 0, '{}');
  ck('…and the alarm states themselves are unharmed', c.alarm('rcp_trip').state,
     c.alarm('rcp_trip').state === 'active_acknowledged', 'active_acknowledged');
}));

// 2026-12-21 (lane/grade named_wc, heat-up step 1): a HELD tile keeps its classification. Starting
// the pumps ends `rcp_running is_false` and `rcp_secured` on the same evaluation; the 2-s dropout
// hold kept RCPs SECURED lit, and getAlarms re-read its rules against the instruments that cleared
// it, so the tile drew as critical REACTOR COOLANT PUMP TRIP for the whole hold (MEASURED on the
// full stack: +5.2 s to +7.1 s of heat-up step 1, every typical route). INJECTION: drop the
// held-class branch in getAlarms -> checks 2 and 5 read critical / Reactor Coolant Pump Trip.
T.push(test('a planned pump START never draws RCP TRIP during the dropout hold', function (ck) {
  var s = new Stack('cold_shutdown');
  s.run(2);
  ck('cold spawn: the pumps read SECURED (status)', s.alarm('rcp_trip').priority + '/' + s.alarm('rcp_trip').tile_label,
     s.alarm('rcp_trip').priority === 'status' && s.alarm('rcp_trip').tile_label === 'Reactor Coolant Pumps Secured', 'status/Reactor Coolant Pumps Secured');
  s.cmd({ action: 'set_rcp', running: true });
  var seen = {}, heldN = 0, clearAt = null;
  for (var i = 0; i < 150; i++) {      // 3.0 s in 0.02-s evaluations
    s.run(0.02);
    var a = s.alarm('rcp_trip');
    if (a.state === 'clear') { if (clearAt == null) clearAt = (i + 1) * 0.02; continue; }
    heldN++; seen[a.priority + '/' + a.tile_label + '/' + a.state] = 1;
  }
  ck('every held reading stays status / Reactor Coolant Pumps Secured / acknowledged', Object.keys(seen).join(', ') || 'none',
     Object.keys(seen).length === 1 && seen['status/Reactor Coolant Pumps Secured/active_acknowledged'] === 1, 'status/Reactor Coolant Pumps Secured/active_acknowledged only');
  ck('the hold really ran (the tile was lit after the start)', heldN, heldN >= 50, '>= 50 of 150 readings');
  ck('and it clears once the hold ends', clearAt == null ? 'never' : clearAt.toFixed(2) + ' s',
     clearAt != null && clearAt <= 2.5, '<= 2.5 s');
  // the class survives a save/restore made mid-hold (Rewind stays bit-exact)
  var r = new Stack('cold_shutdown');
  r.run(2); r.cmd({ action: 'set_rcp', running: true }); r.run(1);
  r.layer.loadState(JSON.parse(JSON.stringify(r.layer.saveState())));
  ck('a mid-hold save/restore keeps status / Reactor Coolant Pumps Secured', r.alarm('rcp_trip').state + '/' + r.alarm('rcp_trip').priority + '/' + r.alarm('rcp_trip').tile_label,
     r.alarm('rcp_trip').state !== 'clear' && r.alarm('rcp_trip').priority === 'status' && r.alarm('rcp_trip').tile_label === 'Reactor Coolant Pumps Secured', 'lit/status/Reactor Coolant Pumps Secured');
}));

// #273 — the accumulator-isolation cue, and the lineup gate that makes it usable.
//
// THIS IS THE BY-INJECTION PROOF. The interesting checks are 4 and 5: the alarm must go
// ACTIVE on a cold plant whose discharge valve is still open, and CLEAR the moment it is
// shut. Checks 2 and 3 are the other half — an alarm that also fires at power, or in the
// shipped Mode 5 lineup where the tanks are correctly isolated, would be a nuisance tile
// and would have been "green" against pressure alone. The whole point of `condition` is
// that pressure alone is not the condition.
T.push(test('#273 — SI ACCUM ALIGNED annunciates on the lineup, not on pressure alone', function (ck) {
  var ins = function (s) { return s.engine.getInstruments(); };

  // 1. the indication exists and tracks the valve (it is what the gate reads).
  var v = new Stack('hot_zero_power', 7).run(2);
  ck('accum_valve_open is an indication', 'accum_valve_open' in ins(v), 'accum_valve_open' in ins(v), 'present');
  ck('…and reads ALIGNED by default', ins(v).accum_valve_open, ins(v).accum_valve_open === true, 'true');

  // 2. at power — aligned, but nowhere near the setpoint. Must be silent.
  var h = new Stack('hot_full_power', 7).run(20);
  ck('silent at power (aligned, 2235 psi)', h.alarm('accum_aligned').state,
     h.alarm('accum_aligned').state === 'clear', 'clear');

  // 3. the shipped Mode 5 lineup is ALREADY isolated — silent, with no mode rule needed.
  var c = new Stack('cold_shutdown', 7).run(20);
  ck('cold_shutdown ships isolated', ins(c).accum_valve_open, ins(c).accum_valve_open === false, 'false');
  ck('…so the cue is silent in Mode 5', c.alarm('accum_aligned').state,
     c.alarm('accum_aligned').state === 'clear', 'clear');

  // 4. THE INJECTION. Same cold plant, valve left aligned — the #273 defect state.
  var d = new Stack('cold_shutdown', 7).run(5);
  d.cmd({ action: 'open_accumulator_valve' }); d.run(5);
  var p = ins(d).primary_pressure;
  ck('cold + ALIGNED annunciates', d.alarm('accum_aligned').state,
     d.alarm('accum_aligned').state !== 'clear', 'not clear');
  // The setpoint is Ginna's 1600 psig, not NUREG-1431's bracketed "[1000] psig" (lane/accum 2026-12-21; Ginna TS
  // Bases B 3.5.1, ML20339A221: "In MODE 3, with RCS pressure <= 1600 psig, and in MODES 4, 5, and 6, the accumulator
  // motor operated isolation valves are closed"). Same number as the shell's valve-power lock (#845).
  // INJECTION: setpoint back to 6.895 -> this check reads 985 psig and goes red.
  var row = RD.PWR_PROTECTION.alarms.filter(function (a) { return a.id === 'accum_aligned'; })[0];
  var spPsig = row.setpoint * 145.038 - 14.7;
  ck('…setpoint is the sourced 1600 psig (Ginna TS Bases B 3.5.1), the valve-power lock', spPsig.toFixed(1) + ' psig',
     Math.abs(spPsig - 1600) < 1, '1600 ± 1 psig');
  ck('…below the 1600 psig (11.133 MPa) setpoint', (p * 145.038).toFixed(0) + ' psi', p < row.setpoint, '< 1615 psia');
  ck('…as a caution, not a status (it wants an ACK)', d.alarm('accum_aligned').priority,
     d.alarm('accum_aligned').priority === 'caution', 'caution');

  // 5. …and isolating is what clears it. This is the operator action the cue exists for.
  d.cmd({ action: 'close_accumulator_valve' }); d.run(5);
  ck('isolating clears the cue', d.alarm('accum_aligned').state,
     d.alarm('accum_aligned').state === 'clear', 'clear');

  // 6. the conditioned alarm must NOT have been paired as a lo_lo escalation of the
  // pressurizer low-pressure tiles that share its instrument (control_kernel
  // _buildAlarmModel). If it had been, it would silently require their condition too.
  ck('not paired as an escalation of a pzr-pressure tile', String(d.layer._loSibling['accum_aligned']),
     !d.layer._loSibling['accum_aligned'], 'undefined');
}));

// Steps the engine AND evaluates, forcing chosen instrument values every cycle. Needed
// because getInstruments() is refreshed by step() — a probe that hand-sets a value and only
// calls evaluate() reads a STALE snapshot afterwards and sees none of its own effect. The
// first draft of the suite below did exactly that and reported the isolation never happening
// while the seal-in it was testing was demonstrably working.
function driveWith(s, seconds, patch) {
  var n = Math.round(seconds / s.dt);
  for (var i = 0; i < n; i++) {
    s.engine.step(s.dt);
    var ins = s.engine.getInstruments();
    if (patch) for (var k in patch) ins[k] = patch[k];
    s.layer.evaluate(ins, s.dt);
  }
  return s.engine.getInstruments();
}

T.push(test('#370b — a condition can be a NUMERIC threshold on a second instrument (coincidence logic)', function (ck) {
  // A real ESFAS function fires on one signal only while a SECOND analog signal agrees:
  // "high steam flow coincident with low-low Tavg or low steam pressure" (WTSM §12.3.5.1,
  // ML11223A310). Before #370b the kernel's conditions were truthy or membership only, so a
  // coincidence could not be written down at all. Tested at the PREDICATE, because that is
  // the claim — the isolation that uses it is TR-12c's subject, and a probe that exercised
  // both at once could not say which one failed.
  var s = new Stack('hot_full_power');
  var L = s.layer;

  ck('fires when the second signal is past the threshold',
    String(L._evaluateCondition({ instrument: 'steam_pressure', direction: 'low', setpoint: 4.14 }, { steam_pressure: 3.0 })),
    L._evaluateCondition({ instrument: 'steam_pressure', direction: 'low', setpoint: 4.14 }, { steam_pressure: 3.0 }) === true, 'true');
  ck('…and does NOT while it is not (the half that makes it a coincidence)',
    String(L._evaluateCondition({ instrument: 'steam_pressure', direction: 'low', setpoint: 4.14 }, { steam_pressure: 5.65 })),
    L._evaluateCondition({ instrument: 'steam_pressure', direction: 'low', setpoint: 4.14 }, { steam_pressure: 5.65 }) === false, 'false');
  ck('the other direction works too',
    String(L._evaluateCondition({ instrument: 'tavg', direction: 'high', setpoint: 300 }, { tavg: 310 })),
    L._evaluateCondition({ instrument: 'tavg', direction: 'high', setpoint: 300 }, { tavg: 310 }) === true, 'true');

  // FAILS CLOSED on an absent instrument — the same rule the membership form already had.
  // A condition that silently evaluated TRUE against a missing gauge would arm protection
  // on a signal nobody is reading, which is the defect class HR1 exists for.
  ck('an ABSENT instrument fails closed, not open',
    String(L._evaluateCondition({ instrument: 'no_such_gauge', direction: 'low', setpoint: 1 }, { steam_pressure: 5.65 })),
    L._evaluateCondition({ instrument: 'no_such_gauge', direction: 'low', setpoint: 1 }, { steam_pressure: 5.65 }) === false, 'false');

  // The membership form is untouched — the numeric branch is additive, not a replacement.
  ck('the { instrument, in: [...] } form still works',
    String(L._evaluateCondition({ instrument: 'plant_mode', in: [4, 5] }, { plant_mode: 5 })),
    L._evaluateCondition({ instrument: 'plant_mode', in: [4, 5] }, { plant_mode: 5 }) === true, 'true');
}));

T.push(test('noisy failure BITES on an appended noise-0 channel — adv_valve (#387)', function (ck) {
  // Every appended instrument ships noise: 0 (the cross-step PRNG rule), so the sigma an
  // injected `noisy` failure scales comes from `noise_failure` — and adv_valve shipped
  // without one, which made the failure a silent no-op: fSigma resolved to 0 and _gauss
  // returned the mean without drawing (pwr_instruments.js). This is the repo's FIRST
  // `noisy`-mode assertion; it is red on the pre-#387 config (byte-identical samples),
  // which is its injection verification.
  var s = new Stack('hot_full_power');
  s.run(5);
  var sample = function (n) {
    var out = [];
    for (var i = 0; i < n; i++) { s.run(s.dt); out.push(s.ins().adv_valve); }
    return out;
  };
  var spread = function (a) { return Math.max.apply(null, a) - Math.min.apply(null, a); };
  var base = sample(100);
  ck('baseline is byte-constant — noise 0 means NO draw, not small noise',
    'spread ' + spread(base), spread(base) === 0, '0');
  s.cmd({ action: 'set_instrument_failure', instrument_id: 'adv_valve', mode: 'noisy', value: 5 });
  var noisy = sample(100);
  // fSigma = noise_failure (1.0) × scale (5) = 5.0, drawn about the lagged reading (~0)
  // and clipped to [0, 100] — a half-normal, so assert the spread is unmistakably alive
  // and sane rather than a fragile clipped-sigma estimate.
  ck('injected noisy failure moves the channel (was silently inert before #387)',
    'spread ' + spread(noisy).toFixed(2), spread(noisy) > 1.0, '> 1 point of jitter');
  ck('…and stays clipped inside the instrument range',
    Math.min.apply(null, noisy).toFixed(2) + '…' + Math.max.apply(null, noisy).toFixed(2),
    Math.min.apply(null, noisy) >= 0 && Math.max.apply(null, noisy) <= 100, 'within [0, 100]');
  s.cmd({ action: 'clear_instrument_failure', instrument_id: 'adv_valve' });
  var cleared = sample(100);
  ck('clearing the failure restores the quiet channel',
    'spread ' + spread(cleared), spread(cleared) === 0, '0');
}));

// LTOP LIFT ANNUNCIATOR (#854; owner 2026-12-12: "What if we put a message in the alarm panel when
// it lifts?"). A cold, water-solid plant is driven into the 425 psia (410 psig) lift by charging
// against isolated letdown (~2500 s of plant time; MEASURED the lift at 2540 s). ONE tile shows per
// regime: LTOP PORV OPEN while the low setpoint is armed, PORV OPEN at the normal lift.
T.push(test('LTOP lift annunciates as its own tile; a hot PORV lift does not (#854)', function (ck) {
  var s = new Stack('cold_shutdown', 1); s.dt = 0.1;
  var ltop = function () { return s.alarm('ltop_porv_lift'); }, hot = function () { return s.alarm('porv_open'); };
  s.cmd({ action: 'set_cvcs_auto', active: false });
  s.cmd({ action: 'set_charging_flow', normalized: 400 / 450000 });
  s.cmd({ action: 'set_letdown', params: { open: false } });
  var bothSeen = false, lifted = false, t = 0;
  while (t < 4000 && !lifted) {
    s.run(5); t += 5;
    if (ltop().state !== 'clear' && hot().state !== 'clear') bothSeen = true;
    lifted = s.ts().porv_open === true;
  }
  s.run(2);
  ck('the plant reaches the LTOP lift armed', 'armed ' + s.ins().ltop_armed + ', lifted at ' + t + ' s',
     lifted && s.ins().ltop_armed === true, 'armed and open');
  ck('LTOP PORV OPEN is in', ltop().state, ltop().state !== 'clear', 'active');
  ck('its label says cold overpressure (Learning)', ltop().tile_label, /Cold Overpressure Relief Lifted \(LTOP\)/.test(ltop().tile_label || ''), 'plain label');
  s.cmd({ action: 'set_register', value: 'industry' });
  ck('and its Industry label', ltop().tile_label, ltop().tile_label === 'LTOP PORV OPEN', 'LTOP PORV OPEN');
  s.cmd({ action: 'set_register', value: 'learning' });
  ck('the ordinary PORV OPEN tile is NOT also lit', hot().state, hot().state === 'clear', 'clear');
  // the valve chatters between 410 and 425 psia on the continuing charging; follow it for 120 s
  // at 1 s: an OPEN indication must always have the tile in, and the tile must go out after a reseat
  var openNoTile = 0, sawOpen = 0, sawClosedClear = 0;
  for (var i = 0; i < 120; i++) {
    s.run(1);
    if (s.ins().porv_indicator === 'open') { sawOpen++; if (ltop().state === 'clear') openNoTile++; }
    else if (ltop().state === 'clear' && hot().state === 'clear') sawClosedClear++;
  }
  ck('while the valve reads open the LTOP tile is in, every second', 'open ' + sawOpen + ' s, tile missing ' + openNoTile + ' s',
     sawOpen > 0 && openNoTile === 0, '0 s missing');
  ck('after a reseat the tile clears (the valve closes between lifts)', 'closed-and-clear ' + sawClosedClear + ' s',
     sawClosedClear > 0, '> 0 s');
  ck('the two tiles never showed together', String(bothSeen), bothSeen === false, 'false');
}));
T.push(test('a PORV opened by hand at power shows PORV OPEN and not the LTOP message (#854)', function (ck) {
  var s = new Stack('hot_full_power');
  s.run(1);
  s.cmd({ action: 'open_porv_manual' }); s.run(3);
  ck('LTOP is not armed at power', s.ins().ltop_armed, s.ins().ltop_armed === false, false);
  ck('valve truly open', s.ts().porv_open, s.ts().porv_open === true, true);
  ck('PORV OPEN annunciates', s.alarm('porv_open').state, s.alarm('porv_open').state !== 'clear', 'active');
  ck('the LTOP message stays out', s.alarm('ltop_porv_lift').state, s.alarm('ltop_porv_lift').state === 'clear', 'clear');
}));

// A hand-opened PORV while LTOP is still armed is the OPERATOR's valve: PORV OPEN, not the LTOP
// message (critic round 1, 2026-12-12: at 29 psia it read "Cold Overpressure Relief Lifted").
T.push(test('a PORV opened by hand while LTOP is armed reads PORV OPEN, not LTOP (#854)', function (ck) {
  var s = new Stack('cold_shutdown', 1); s.dt = 0.1;
  s.cmd({ action: 'set_cvcs_auto', active: false });
  s.cmd({ action: 'set_charging_flow', normalized: 400 / 450000 });
  s.cmd({ action: 'set_letdown', params: { open: false } });
  var t = 0; while (t < 4000 && s.ts().porv_open !== true) { s.run(5); t += 5; }
  s.cmd({ action: 'set_charging_flow', normalized: 0 });
  s.cmd({ action: 'set_letdown', params: { open: true } });
  s.run(120);
  ck('plant still armed, valve reseated, pressure well below the lift',
     'armed ' + s.ins().ltop_armed + ', open ' + s.ts().porv_open + ', ' + (s.ins().primary_pressure * 145.04 - 14.7).toFixed(0) + ' psig',
     s.ins().ltop_armed === true && s.ts().porv_open === false && s.ins().primary_pressure * 145.04 - 14.7 < 380, 'armed, closed, < 380 psig');
  ck('the LTOP tile is out before the hand opens it', s.alarm('ltop_porv_lift').state, s.alarm('ltop_porv_lift').state === 'clear', 'clear');
  s.cmd({ action: 'open_porv_manual' }); s.run(4);
  ck('valve truly open by hand', s.ts().porv_open, s.ts().porv_open === true, true);
  ck('ltop_lift instrument stays false', s.ins().ltop_lift, s.ins().ltop_lift === false, false);
  ck('PORV OPEN annunciates', s.alarm('porv_open').state, s.alarm('porv_open').state !== 'clear', 'active');
  ck('the LTOP message stays out', s.alarm('ltop_porv_lift').state, s.alarm('ltop_porv_lift').state === 'clear', 'clear');
}));

T.push(test('Kernel-seam defects on an engine-owned plant (#568 items 1, 2, 3, 5, 6, 7)', function (ck) {
  // item 1: clear-all reaches the engine's own sweep. A break with NO catalog def is a casualty the kernel's list can never hold.
  var a = new Stack('hot_full_power'); a.run(1);
  a.engine.applyCommand({ action: 'inject_failure', failure_id: 'primary_leak', severity: 0.5 });
  var before = a.engine.getActiveFailures().join(',');
  a.cmd({ action: 'clear_all_failures' });
  var after = a.engine.getActiveFailures().join(',');
  ck('item 1: clear_all_failures clears an engine-side break the kernel never recorded', before + ' -> [' + after + ']',
    before === 'primary_leak' && after === '', 'primary_leak -> []');
  // item 7: a casualty the plant raises itself lights a Failures row, and the row goes when the engine clears it
  var b = new Stack('hot_full_power'); b.run(1);
  b.engine.applyCommand({ action: 'inject_failure', failure_id: 'stuck_porv_open', severity: 1 });
  b.run(0.2);
  var ids = b.layer.getActiveFailures().map(function (f) { return f.id; }).join(',');
  ck('item 7: an engine-raised casualty appears in active_failures', ids, ids === 'stuck_porv_open', 'stuck_porv_open');
  b.engine.applyCommand({ action: 'clear_failure', failure_id: 'stuck_porv_open' }); b.run(0.2);
  ck('item 7: the adopted row goes when the engine stops reporting it', b.layer.getActiveFailures().length,
    b.layer.getActiveFailures().length === 0, 0);
  var c = new Stack('hot_full_power'); c.run(1);
  c.cmd({ action: 'inject_failure', failure_id: 'stuck_porv_open', severity: 0.4 }); c.run(0.2);
  var ownRow = c.layer.getActiveFailures();
  ck('item 7: a row the operator injected keeps its own severity, one row', ownRow.length + '/' + ownRow[0].severity,
    ownRow.length === 1 && ownRow[0].severity === 0.4, '1/0.4 (the row reports the size the plant got, so the box shows it after a load; null until 2026-12-27)');
  // item 3: the stuck-fraction slider reaches the plant
  ck('item 3: the PORV stuck fraction the slider sends is what the engine latches', c.engine.eng.pzDrivers.porv_stick,
    c.engine.eng.pzDrivers.porv_stick === 0.4, 0.4);
  // item 2: every field of an inject rides through
  var d = new Stack('hot_full_power'); var seen = [], orig = d.engine.applyCommand.bind(d.engine);
  d.engine.applyCommand = function (x) { seen.push(x); return orig(x); };
  d.cmd({ action: 'inject_failure', failure_id: 'rcp_seal_leak', severity: 0.3, node: 'hot_leg' });
  var fw = seen.filter(function (x) { return x.action === 'inject_failure'; })[0];
  ck('item 2: inject_failure forwards the caller\'s node', JSON.stringify(fw), !!fw && fw.node === 'hot_leg' && fw.failure_id === 'rcp_seal_leak', 'node hot_leg present');
  // item 5: a stale kernel trip-block copy (a restored save) is not published against the engine's
  var e = new Stack('hot_full_power'); e.run(0.2);
  e.layer.tripBlocks = { lo_press: true, si_trip: true, rcp_flow_low: true };   // lo_press/si_trip the engine overrides; the third it never publishes
  var pub = e.layer.getRpsState().trip_blocks, eng = e.engine.getTripBlocks().trip_blocks;
  ck('item 5: published trip_blocks are the engine\'s keys and values, no stale extra', Object.keys(pub).sort().join(',') + ' / stale=' + pub.rcp_flow_low,
    Object.keys(pub).sort().join(',') === Object.keys(eng).sort().join(',') && pub.rcp_flow_low === undefined, Object.keys(eng).sort().join(','));
  // item 6: a manual-scram latch the engine has not echoed is not erased by the #509 mirror
  var f = new Stack('hot_full_power'); f.run(0.2);
  var o6 = f.engine.applyCommand.bind(f.engine);
  f.engine.applyCommand = function (x) { return x.action === 'scram' ? null : o6(x); };   // an engine that has not latched
  f.cmd({ action: 'scram' }); f.run(0.2);
  ck('item 6: the kernel\'s manual-scram latch survives the mirror', f.layer.getRpsState().scrammed, f.layer.getRpsState().scrammed === true, true);
  var g = new Stack('hot_full_power'); g.run(0.2); g.cmd({ action: 'scram' }); g.run(0.5);
  ck('item 6: with the engine latching, the snapshot carries it and the mirror still agrees', String(g.layer.getRpsState().scrammed) + '/' + g.ins().rps_scrammed,
    g.layer.getRpsState().scrammed === true && g.ins().rps_scrammed === true, 'true/true');
  // item 6 (critic LOW-1): a REFUSED scram press latches nothing — the breakers never opened
  var h = new Stack('hot_full_power'); h.run(0.2);
  h.cmd({ action: 'set_action_lock', action_id: 'scram' });
  var hr = h.cmd({ action: 'scram' }); h.run(0.5);
  ck('item 6: a locked-out scram press leaves the RPS untripped', (hr && hr.code) + '/' + h.layer.getRpsState().scrammed,
    !!hr && hr.code === 'ACTION_LOCKED' && h.layer.getRpsState().scrammed === false, 'ACTION_LOCKED/false');
}));

// -------- report --------
var GREEN = '\x1b[32m', RED = '\x1b[31m', DIM = '\x1b[2m', RST = '\x1b[0m', BOLD = '\x1b[1m';
var pass = 0, fail = 0;
T.forEach(function (r) {
  console.log('\n' + (r.pass ? GREEN + 'PASS' + RST : RED + 'FAIL' + RST) + '  ' + BOLD + r.name + RST);
  r.checks.forEach(function (c) {
    console.log((c.pass ? GREEN + '  ✓' + RST : RED + '  ✗' + RST) + ' ' + c.desc +
      DIM + (c.pass ? '  (' + c.observed + ')' : '  [expected ' + c.expected + ', observed ' + c.observed + ']') + RST);
    if (c.pass) pass++; else fail++;
  });
});
var suites = T.filter(function (r) { return r.pass; }).length;
console.log('\n' + BOLD + '──────────────────────────────────────────' + RST);
console.log(BOLD + 'Suites: ' + suites + '/' + T.length + RST + '   Checks: ' + GREEN + pass + ' passed' + RST + (fail ? ', ' + RED + fail + ' failed' + RST : ''));
process.exit(fail ? 1 : 0);
