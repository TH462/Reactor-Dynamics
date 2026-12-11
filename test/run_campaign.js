/*
 * run_campaign.js — the authored missions (ui/campaign_data.js, scenarios/).
 *
 * Part 1 (structural): every mission resolves, beats use the legal M6 trigger vocabulary,
 * commentary carries both registers, every scenario has a level_complete endpoint. The PWR
 * missions were written for the retired engine, so the passes that need an engine's vocabulary
 * skip them.
 * Part 2 (functional): the RBMK and BWR missions, and pwr_xenon on the shipped engine, driven
 * through the full M5 stack to a level_complete.
 *
 *   node test/run_campaign.js
 */
'use strict';
var path = require('path');
function load(p) { require(path.join(__dirname, '..', p)); }
require('./load_pwr2.js');
global.window = global;                       // board scripts attach to window.RD
[
  'engines/rbmk/rbmk_config.js', 'layers/control/rbmk_control.js', 'engines/rbmk/rbmk_kinetics.js',
  'engines/rbmk/rbmk_thermal.js', 'engines/rbmk/rbmk_rods.js', 'engines/rbmk/rbmk_instruments.js', 'engines/rbmk/rbmk_engine.js',
  'engines/bwr/bwr_config.js', 'layers/control/bwr_control.js', 'engines/bwr/bwr_vessel.js',
  'engines/bwr/bwr_recirculation.js', 'engines/bwr/bwr_safety_systems.js', 'engines/bwr/bwr_instruments.js', 'engines/bwr/bwr_engine.js',
  'layers/instructor_layer.js', 'layers/simulation_service.js',
  'scenarios/pwr_hook.js', 'scenarios/pwr_tmi.js', 'scenarios/pwr_sg_flood.js',
  'scenarios/pwr_tmi2_common.js', 'scenarios/pwr_tmi2_p1.js', 'scenarios/pwr_tmi2_p2.js', 'scenarios/pwr_tmi2_p3.js',
  'scenarios/pwr_tour.js', 'scenarios/pwr_chain_reaction.js', 'scenarios/pwr_feedback.js',
  'scenarios/pwr_xenon.js', 'scenarios/pwr_boron.js', 'scenarios/pwr_load_follow.js',
  'scenarios/pwr_feed_pump.js', 'scenarios/pwr_rod_auto.js',
  'scenarios/pwr_startup_challenge.js', 'scenarios/pwr_shift_exam.js',
  'scenarios/pwr_automation.js',
  'scenarios/pwr_protection.js', 'scenarios/pwr_esf.js', 'scenarios/pwr_msiv.js',
  'scenarios/pwr_slb.js', 'scenarios/pwr_lof.js', 'scenarios/pwr_qualify.js',
  'scenarios/pwr_mode5_to_mode3.js', 'scenarios/pwr_mode3_to_mode5.js', 'scenarios/pwr_return_to_mode1.js',
  'scenarios/rbmk_tour.js', 'scenarios/rbmk_void.js', 'scenarios/rbmk_ar.js',
  'scenarios/rbmk_chernobyl.js', 'scenarios/rbmk_az5_fixed.js',
  'scenarios/bwr_tour.js', 'scenarios/bwr_recirc.js', 'scenarios/bwr_isolation.js',
  'scenarios/bwr_fukushima.js', 'scenarios/bwr_qualify.js',
  'ui/manual_procedures.js', 'ui/campaign_data.js',
  // The board DRIVER only (not the renderer) — it owns CONTROL_LABEL_MAP, the
  // vocabulary the highlight check below validates against. Safe headless: top
  // level only defines functions/data. Its data + inspect deps load first.
  'ui/diagram/board/pwr_board_data.js', 'ui/diagram/board/pwr_board_inspect.js',
  'ui/manual_md.js', 'ui/diagram/board/pwr_board_wiring.js',
].forEach(load);
var RD = globalThis.RD;

// ---------------------------------------------------------------- harness
var T = [];
// Optional name filter: `node test/run_campaign.js <substring>` runs only matching
// suites (dev convenience, #418 A1 — the aggregate gate passes no argv, unchanged).
var _only = process.argv[2] || null;
function test(name, fn) {
  if (_only && name.indexOf(_only) === -1) return;
  var checks = [];
  var ck = function (desc, observed, pass, expected) {
    checks.push({ desc: desc, observed: observed, expected: expected, pass: !!pass });
  };
  try { fn(ck); } catch (e) { ck('threw: ' + (e && e.message), String(e && e.stack || e), false, 'no throw'); }
  T.push({ name: name, pass: checks.every(function (c) { return c.pass; }), checks: checks });
}
function report() {
  var passS = 0, failS = 0, passC = 0, failC = 0;
  T.forEach(function (t) {
    console.log((t.pass ? '\x1b[32mPASS\x1b[0m' : '\x1b[31mFAIL\x1b[0m') + '  \x1b[1m' + t.name + '\x1b[0m');
    t.checks.forEach(function (c) {
      if (c.pass) { passC++; if (!t.pass) console.log('\x1b[32m  ✓\x1b[0m ' + c.desc); }
      else { failC++; console.log('\x1b[31m  ✗\x1b[0m ' + c.desc + '\x1b[2m  [expected ' + c.expected + ', observed ' + c.observed + ']\x1b[0m'); }
    });
    if (t.pass) passS++; else failS++;
  });
  console.log('\n\x1b[1m──────────────────────────────────────────\x1b[0m');
  console.log('\x1b[1mSuites: ' + passS + '/' + (passS + failS) + '\x1b[0m   Checks: \x1b[32m' + passC + ' passed\x1b[0m' + (failC ? ', \x1b[31m' + failC + ' failed\x1b[0m' : ''));
  process.exit(failS ? 1 : 0);
}

// Drive broadcast cycles until pred(snapshot) is true or simBudget sim-seconds
// pass. Returns the satisfying snapshot or null.
function runUntil(s, pred, simBudget) {
  var start = s.simTime, snap = null;
  for (var guard = 0; guard < 400000; guard++) {
    snap = s.advanceCycles(1);
    if (pred(snap)) return snap;
    if (s.simTime - start > simBudget) return null;
  }
  return null;
}
// RD_SEED lets the whole campaign gate be re-run on a different instrument-noise
// stream (`RD_SEED=7 node test/run_campaign.js`) without touching the baseline —
// the default is unchanged, so the gate itself is unaffected. Added because several
// campaign endpoints pass on a few points of SG-level margin, and a trajectory that
// only survives one noise ordering is not one anyone can tune against (#210).
var SEED = Number(process.env.RD_SEED) || 42;
function startScenario(id) {
  var s = new RD.SimulationService({ seed: SEED });
  var sc = RD.SCENARIOS[id];
  s.selectPlant(sc.plant_id, sc.initial_state, sc.design_version || null);
  s.handleCommand({ action: 'start_scenario', scenario_id: id });
  s.handleCommand({ action: 'play' });
  return s;
}
// Missions with an auto_channels preset: M5's start_scenario now applies the
// authored preset itself (the channel runtime runs in-stack in the control
// layer), so this is just startScenario. Missions like pwr_automation NEED
// their preset — the bare plant trips on the demand swing the automation is
// there to carry (probed).
function startScenarioAuto(id) {
  return startScenario(id);
}
function lc(snap) { return snap.instructor && snap.instructor.level_complete; }
// current_beat_id is the PENDING beat (armed, waiting on its trigger). A beat
// prompts when it FIRES — i.e. when its successor becomes pending. Scripted
// operator actions must land while the CONSUMING beat is pending, because the
// instructor clears its operator-action memory on every beat fire.
function beatIs(snap, id) { return snap.instructor && snap.instructor.current_beat_id === id; }
function waitBeat(s, id, budget) { return runUntil(s, function (sn) { return beatIs(sn, id); }, budget); }
function settle(s, secs) { var end = s.simTime + secs; var sn; while (s.simTime < end) sn = s.advanceCycles(1); return sn; }

// ---------------------------------------------------------------- Part 1: structure
var TRIGGERS = ['time', 'delay', 'instrument', 'true_state', 'operator_action', 'inaction', 'alarm', 'scram', 'manual', 'all', 'any'];
// campaign plant → the MANUAL_PROCEDURES engine keys its procedures must exist under
var ENGINE_KEYS = { pwr: ['pwr'], rbmk: ['rbmk_pre', 'rbmk_post'], bwr: ['bwr'] };
var EXPECTED_MISSIONS = { pwr: 34, rbmk: 9, bwr: 8 };

// The static passes below walk RD.SCENARIOS DIRECTLY rather than the campaign
// tree (#189). Walking the tree made validation *campaign-gated*: a scenario
// authored but not yet wired into an act received ZERO reference validation and
// could ship with a dangling goto — the permanent-softlock class #152 was about
// — with nothing complaining until a player reached it. Two of these passes were
// narrower still, walking `acts` only, so a bonus mission was skipped as well
// (measured: `pwr_sg_flood` is bonus-only, and got no beat-vocabulary, register
// or level_complete check at all). Campaign coverage is 100 % today, so both
// holes are latent rather than live — which is the reason to close them now, at
// zero cost, instead of after someone authors a scenario ahead of wiring it.
// A scenario carries its own plant (`plant_id`), so nothing needed the campaign
// id except as a proxy for it.
function allScenarios() {
  return Object.keys(RD.SCENARIOS).map(function (id) { return RD.SCENARIOS[id]; })
    .filter(function (sc) { return sc && sc.id && sc.plant_id; });
}

test('campaign structure — missions resolve, ids unique (all plants)', function (ck) {
  Object.keys(RD.CAMPAIGNS).forEach(function (cid) {
    var camp = RD.CAMPAIGNS[cid];
    var seen = {};
    var missions = [];
    camp.acts.forEach(function (a) { a.missions.forEach(function (m) { missions.push(m); }); });
    var required = missions.length;
    (camp.bonus || []).forEach(function (m) { missions.push(m); });
    ck(cid + ': expected mission count', required, required === EXPECTED_MISSIONS[cid], String(EXPECTED_MISSIONS[cid]));
    missions.forEach(function (m) {
      var key = cid + '/' + m.kind + ':' + m.id;
      ck('unique: ' + key, key, !seen[key], 'no duplicate');
      seen[key] = true;
      if (m.kind === 'scenario') {
        var sc = RD.SCENARIOS[m.id];
        ck('scenario exists: ' + m.id, !!sc, !!sc, 'defined in RD.SCENARIOS');
        if (sc) ck(m.id + ' plant matches campaign', sc.plant_id, sc.plant_id === cid, cid);
      } else {
        ENGINE_KEYS[cid].forEach(function (ek) {
          var pr = (RD.MANUAL_PROCEDURES[ek] || []).filter(function (x) { return x.id === m.id; })[0];
          ck('procedure exists: ' + m.id + ' [' + ek + ']', !!pr, !!pr, 'defined in MANUAL_PROCEDURES.' + ek);
          if (pr) ck(m.id + ' [' + ek + '] followable', !pr.narrative, !pr.narrative, 'narrative:false');
        });
      }
      ck(key + ' has a teaches line', !!m.teaches, !!m.teaches, 'teaches text');
    });
  });
});

test('campaign scenarios — beat vocabulary, registers, endpoints', function (ck) {
  allScenarios().forEach(function (sc) {
    var id = sc.id;
    var beatIds = {};
    var hasLc = false;
    (sc.beats || []).forEach(function (b) {
      ck(id + '.' + b.id + ' unique beat id', b.id, !beatIds[b.id], 'unique');
      beatIds[b.id] = true;
      var check = function (tr, where) {
        if (!tr) { ck(id + '.' + b.id + ' ' + where + ' has trigger', 'missing', false, 'trigger object'); return; }
        ck(id + '.' + b.id + ' ' + where + ' trigger legal (' + tr.type + ')', tr.type, TRIGGERS.indexOf(tr.type) !== -1, TRIGGERS.join('|'));
        (tr.triggers || []).forEach(function (c2) { check(c2, where + '.sub'); });
      };
      check(b.trigger, 'trigger');
      (b.branches || []).forEach(function (br, i) { check(br.trigger, 'branch[' + i + ']'); });
      if (b.commentary) {
        ck(id + '.' + b.id + ' has learning register', !!b.commentary.learning, !!b.commentary.learning, 'learning text');
        ck(id + '.' + b.id + ' has industry register', !!b.commentary.industry, !!b.commentary.industry, 'industry text');
      }
      // Chat-mode dialogue (TMI-2 M5): every line needs a speaker + both registers.
      (b.dialogue || []).forEach(function (dl, di) {
        var ok = !!(dl && dl.speaker && dl.learning && dl.industry);
        ck(id + '.' + b.id + ' dialogue[' + di + '] speaker+registers', ok, ok, 'speaker, learning, industry');
      });
      if (b.chat_button) {
        var cb = b.chat_button;
        ck(id + '.' + b.id + ' chat_button style legal', cb.style, cb.style === 'ack' || cb.style === 'skip', 'ack|skip');
      }
      if (b.level_complete) hasLc = true;
    });
    // Interaction tables (chat-mode props): request + responses in both registers.
    Object.keys(sc.interactions || {}).forEach(function (iid) {
      var it = sc.interactions[iid];
      var reqOk = !!(it.request && it.request.learning && it.request.industry);
      ck(id + ' interaction ' + iid + ' request registers', reqOk, reqOk, 'learning+industry');
      (it.responses || []).concat(it.repeat || []).forEach(function (r, ri) {
        var rOk = !!(r && r.speaker && r.learning && r.industry);
        ck(id + ' interaction ' + iid + ' line[' + ri + '] registers', rOk, rOk, 'speaker, learning, industry');
      });
    });
    ck(id + ' has a level_complete endpoint', hasLc, hasLc, '≥1 level_complete beat');
  });
});

// Every highlight a campaign beat names must resolve to something that can
// actually glow: PWR control labels against the board driver's CONTROL_LABEL_MAP
// (exported as controlLabels()), gauge ids against the per-plant gauge strip
// (mirrors app.js PROFILES). Playtest finding: four PWR beats named labels
// the map did not know, and pwr_sg_flood pointed at a nonexistent gauge id.
//
// The pool was the retired V1 synoptic's SYN_CONTROL_MAP until #246. That was the
// wrong authority even before the file was deleted: app.js resolves a highlight
// through RD.PwrBoard.revealControl, so the board's map is what decides whether a
// label glows. The board map is a strict SUPERSET of the V1 one (51 labels vs 34 —
// the 17 extras are indication labels the checklist hover uses), so the swap
// cannot hide a beat that used to resolve, and every extra it now accepts is a
// label that does in fact glow.
var GAUGE_IDS = {
  pwr:  ['power', 'press', 'tavg', 'pzr', 'sg', 'subcool'],
  rbmk: ['power', 'steam_p', 'drum', 'flow', 'void', 'orm'],
  bwr:  ['power', 'vessel_p', 'level', 'recirc', 'void', 'steam'],
};
// RBMK/BWR highlights resolve through findPdControl against the plant-display
// view-bar labels (mirrors app.js legacy PD controls + the scram button).
var PD_LABELS = {
  rbmk: ['Control Bank', 'Rod Speed', 'AR Rods (Auto Regulator)', 'Shutdown Bank', 'MCP / Channel Flow',
    'Emergency Core Cooling (ECCS)', 'EPS', 'Feedwater', 'Turbine Load', 'Steam Dump', 'AZ-5'],
  bwr: ['Control Bank', 'Rod Speed', 'Shutdown Bank', 'Recirc Drive', 'RCIC',
    'Isolation Condenser (IC)', 'HPCI', 'ADS', 'LPCI', 'Core Spray (LPCS)', 'Manual SRV',
    'Standby Liquid Control (SLC)', 'Steam Dump', 'Turbine Load', 'Feedwater', 'SCRAM'],
};
test('campaign highlights — every named control/gauge resolves on the board', function (ck) {
  allScenarios().forEach(function (sc) {
    var pid = sc.plant_id;
    (sc.beats || []).forEach(function (b) {
      if (!b.highlight) return;
      if (b.highlight.control_label) {
        var pool = pid === 'pwr' ? RD.PwrBoardDriver.controlLabels() : (PD_LABELS[pid] || []);
        var known = pool.indexOf(b.highlight.control_label) !== -1;
        ck(sc.id + '.' + b.id + ' control highlight resolves (' + b.highlight.control_label + ')',
          b.highlight.control_label, known, pid === 'pwr' ? 'a CONTROL_LABEL_MAP label' : 'a PD view-bar label');
      }
      if (b.highlight.instrument_id) {
        var ids = GAUGE_IDS[pid] || [];
        ck(sc.id + '.' + b.id + ' gauge highlight resolves (' + b.highlight.instrument_id + ')',
          b.highlight.instrument_id, ids.indexOf(b.highlight.instrument_id) !== -1, ids.join('|'));
      }
    });
  });
});

// Authored automation presets must name real channels: every auto_channels id
// on a campaign scenario resolves in that plant's control-layer channel list.
function plantChannelIds(plant) {
  var cfg = plant === 'pwr' ? RD.PWR_CONTROL.protection
    : plant === 'bwr' ? RD.BWR_CONTROL.protection
    : RD.RBMK_CONTROL.forVersion('post_chernobyl');
  return (cfg.channels || []).map(function (d) { return d.id; });
}
test('campaign scenarios — auto_channels resolve to automation channels', function (ck) {
  var chanCache = {};
  allScenarios().forEach(function (sc) {
    if (!sc.auto_channels) return;
    var pid = sc.plant_id;
    var chanIds = chanCache[pid] || (chanCache[pid] = plantChannelIds(pid));
    sc.auto_channels.forEach(function (id) {
      ck(sc.id + ' auto_channels: ' + id, id, chanIds.indexOf(id) !== -1, 'a ' + pid + ' channel (' + chanIds.join('|') + ')');
    });
  });
});

// Static "references resolve" pass (2026-07-19 review): every name a beat uses
// must resolve against the live vocabularies — a typo'd goto softlocks the
// mission, a typo'd instrument/alarm/command means the beat/gate silently never
// fires (instructor_layer treats unknowns as compare-false). All cheap static
// checks over RD.SCENARIOS; runs on ALL campaign scenarios including bonus.
var DIRECTIONS = ['below', 'above', 'is_true', 'is_false', 'is_open'];
var ADVANCE_VOCAB = [undefined, null, 'auto', 'end', 'wait_for_trigger'];
function plantVocab(plant) {
  var eng, alarms, failures;
  if (plant === 'bwr') {
    eng = [new RD.BWREngine({ initial_state: 'full_power' })];
    alarms = RD.BWR_CONTROL.protection.alarms;
    failures = Object.keys(RD.BWR_CONTROL.protection.failures);
  } else {
    eng = [new RD.RBMKEngine({ design_version: 'pre_chernobyl' }),
           new RD.RBMKEngine({ design_version: 'post_chernobyl' })];
    var pre = RD.RBMK_CONTROL.forVersion('pre_chernobyl'), post = RD.RBMK_CONTROL.forVersion('post_chernobyl');
    alarms = pre.alarms.concat(post.alarms);
    failures = Object.keys(pre.failures);
    Object.keys(post.failures).forEach(function (k) { if (failures.indexOf(k) === -1) failures.push(k); });
  }
  var ins = {}, ts = {};
  eng.forEach(function (e) {
    Object.keys(e.getInstruments()).forEach(function (k) { ins[k] = true; });
    Object.keys(e.getTrueState()).forEach(function (k) { ts[k] = true; });
  });
  return { instruments: ins, true_state: ts,
    alarm_ids: alarms.map(function (a) { return a.id; }), failure_ids: failures };
}
// Command vocabulary: every `case 'x':` in the engine/kernel/service dispatchers.
// Over-permissive (switch cases that aren't commands slip in) but never wrong —
// it exists to catch typos like 'opne_porv', not to be a strict schema.
function commandVocab() {
  var fs = require('fs');
  var files = ['engines/rbmk/rbmk_engine.js', 'engines/bwr/bwr_engine.js',
    'layers/control/control_kernel.js', 'layers/simulation_service.js', 'layers/instructor_layer.js'];
  var vocab = {};
  files.forEach(function (f) {
    var src = fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
    var m; var re = /case '([a-z0-9_]+)':/g;
    while ((m = re.exec(src))) vocab[m[1]] = true;
  });
  vocab.manual_scram = true;   // UI alias routed before the dispatchers
  return vocab;
}
test('campaign scenarios — every RBMK/BWR reference resolves (goto, instruments, alarms, commands, gates)', function (ck) {
  var CMDS = commandVocab();
  var vocabCache = {};
  allScenarios().forEach(function (sc) {
    var cid = sc.plant_id;
    if (cid === 'pwr') return;   // the retired engine's vocabulary went with it
    var vocab = vocabCache[cid] || (vocabCache[cid] = plantVocab(cid));
    var beatIds = {};
    (sc.beats || []).forEach(function (b) { beatIds[b.id] = true; });
    function checkTrigger(tr, where) {
      if (!tr) return;
      switch (tr.type) {
        case 'time': case 'delay':
          ck(where + ' has numeric value', String(tr.value), typeof tr.value === 'number', 'number'); break;
        case 'inaction':
          ck(where + ' has numeric window', String(tr.window), typeof tr.window === 'number', 'number'); break;
        case 'instrument':
          ck(where + ' instrument resolves (' + tr.instrument + ')', tr.instrument,
            vocab.instruments[tr.instrument] === true, 'a ' + cid + ' instrument');
          ck(where + ' direction legal (' + tr.direction + ')', tr.direction,
            DIRECTIONS.indexOf(tr.direction) !== -1, DIRECTIONS.join('|'));
          break;
        case 'true_state':
          ck(where + ' field resolves (' + tr.field + ')', tr.field,
            vocab.true_state[tr.field] === true, 'a ' + cid + ' true_state field');
          ck(where + ' direction legal (' + tr.direction + ')', tr.direction,
            DIRECTIONS.indexOf(tr.direction) !== -1, DIRECTIONS.join('|'));
          break;
        case 'alarm':
          ck(where + ' alarm resolves (' + tr.alarm_id + ')', tr.alarm_id,
            vocab.alarm_ids.indexOf(tr.alarm_id) !== -1, 'a ' + cid + ' alarm id');
          break;
        case 'operator_action':
          ck(where + ' command resolves (' + tr.command + ')', tr.command,
            CMDS[tr.command] === true, 'a known command');
          break;
        case 'all': case 'any':
          ck(where + ' has sub-triggers', (tr.triggers || []).length, (tr.triggers || []).length > 0, '≥ 1');
          (tr.triggers || []).forEach(function (c2, i2) { checkTrigger(c2, where + '.sub[' + i2 + ']'); });
          break;
        // 'scram' and 'manual' are legal and carry no fields, so they fall through
        // to the default arm — which asserts only that the TYPE is one the
        // instructor knows (#189). Without it the switch silently accepted a
        // typo'd type such as 'instrment': _evalTrigger returns falsy for an
        // unknown type, so that beat never fires — the same permanent softlock
        // #152 was about, reached by misspelling instead of a bad goto. The
        // legality pass above catches typos on `b.trigger` and branch triggers,
        // but it never descends into `gate.until` or `all`/`any` sub-triggers;
        // this walk does, so the default arm is what makes the check complete.
        default:
          ck(where + ' trigger type known (' + tr.type + ')', String(tr.type),
            TRIGGERS.indexOf(tr.type) !== -1, TRIGGERS.join('|'));
      }
    }
    (sc.beats || []).forEach(function (b) {
      var at = sc.id + '.' + b.id;
      checkTrigger(b.trigger, at + ' trigger');
      (b.branches || []).forEach(function (br, i) {
        checkTrigger(br.trigger, at + ' branch[' + i + ']');
        ck(at + ' branch[' + i + '] goto resolves (' + br.goto + ')', br.goto,
          beatIds[br.goto] === true, 'an existing beat id');
      });
      ck(at + ' advance vocabulary (' + b.advance + ')', String(b.advance),
        ADVANCE_VOCAB.indexOf(b.advance) !== -1, 'auto|end|wait_for_trigger|unset');
      if (b.gate) {
        if (b.gate.message != null) {
          var gm = b.gate.message;
          var gmOk = typeof gm === 'object' && !!gm.learning && !!gm.industry;
          ck(at + ' gate.message has both registers (strings render as NOTHING)', gmOk ? 'ok' : typeof gm,
            gmOk, '{learning, industry}');
        }
        (b.gate.block_actions || []).concat(b.gate.allow_actions || []).forEach(function (a2) {
          ck(at + ' gate action resolves (' + a2 + ')', a2, CMDS[a2] === true, 'a known command');
        });
        if (b.gate.until) checkTrigger(b.gate.until, at + ' gate.until');
      }
      (b.inject_failures || []).forEach(function (f2, fi) {
        var fid = typeof f2 === 'string' ? f2 : (f2 && f2.failure_id);
        ck(at + ' inject_failures[' + fi + '] resolves (' + fid + ')', fid,
          vocab.failure_ids.indexOf(fid) !== -1, 'a ' + cid + ' failure id');
      });
    });
  });
});

// ---------------------------------------------------------------- Part 2: functional

test('pwr_xenon — post-trip build, peak, and decay observed', function (ck) {
  /* ON THE SHIPPED ENGINE (2026-12-10, #866): the beats are timed on PWR2's xenon, which crests at 189 % of
   * equilibrium about 8.5 h after the trip. The retired engine's crests at 114 % and never reaches them. */
  var sc = JSON.parse(JSON.stringify(RD.SCENARIOS.pwr_xenon));
  sc.id = 'pwr_xenon__pwr2'; sc.plant_id = 'pwr2'; RD.SCENARIOS[sc.id] = sc;
  var s = startScenario(sc.id); delete RD.SCENARIOS[sc.id];   /* a structural suite walks the registry */
  var snap = runUntil(s, function (sn) { return sn.true_state.scrammed; }, 120);
  ck('instructor scrams the plant', !!snap, !!snap, 'scrammed');
  if (!snap) return;
  snap = waitBeat(s, 'peak', 4 * 3600);
  ck('xenon build narrated (>125% eq)', !!snap, !!snap, 'peak pending');
  if (!snap) return;
  snap = waitBeat(s, 'complete', 9 * 3600);
  ck('peak crossed (>188% eq)', !!snap, !!snap, 'complete pending');
  if (!snap) return;
  snap = runUntil(s, function (sn) { return lc(sn); }, 6 * 3600);
  ck('decay past the crest completes the arc', !!snap, !!snap, 'level_complete');
  /* the hours the cards tell the player: crest passed between 8.5 and 12 plant-hours */
  if (snap) ck('the arc ends 9 to 12 h after the trip', (s.simTime / 3600).toFixed(1) + ' h', s.simTime > 9 * 3600 && s.simTime < 12 * 3600, '9-12 h');
});

// ------------------------------------------------------------ RBMK campaign
test('rbmk_tour — orientation chain completes', function (ck) {
  var s = startScenario('rbmk_tour');
  var snap = runUntil(s, function (sn) { return lc(sn); }, 300);
  ck('tour completes on its own', !!snap, !!snap, 'level_complete');
});

test('rbmk_void — flow cut raises power, restore completes', function (ck) {
  var s = startScenario('rbmk_void');
  // cut_task carries the branch watch: settle past its delay-16 fire, then
  // cut inside the watch.
  var snap = waitBeat(s, 'cut_task', 120);
  ck('flow-cut beat arms', !!snap, !!snap, 'cut_task pending');
  if (!snap) return;
  settle(s, 18);
  s.handleCommand({ action: 'set_channel_flow', pct: 60 });
  snap = waitBeat(s, 'restore_task', 600);
  ck('power rise observed → restore prompt', !!snap, !!snap, 'restore_task pending');
  if (!snap) return;
  settle(s, 4);                         // restore_task fires (delay 2)
  s.handleCommand({ action: 'set_channel_flow', pct: 80 });
  snap = runUntil(s, function (sn) { return lc(sn); }, 600);
  ck('restoration completes the mission', !!snap, !!snap, 'level_complete');
  if (snap) ck('endpoint is the felt card', lc(snap).title, /Felt/i.test(lc(snap).title), 'Wrong-Way Machine — Felt card');
  // A trip mid-experiment (deep cut spikes ~120% and the protection acts, or
  // a manual AZ-5) lands on the overpowered card, not a softlock (playtest).
  var s2 = startScenario('rbmk_void');
  snap = waitBeat(s2, 'cut_task', 120);
  if (snap) {
    settle(s2, 18);
    s2.handleCommand({ action: 'set_channel_flow', pct: 30 });
    snap = runUntil(s2, function (sn) { return lc(sn); }, 600);
  }
  ck('deep cut reaches an endpoint (no softlock)', !!snap, !!snap, 'level_complete');
  if (snap) ck('endpoint is the overpowered card', lc(snap).title, /Bit/i.test(lc(snap).title), 'It Bit card');
});

test('rbmk_ar — take the AR manual, sag, restore, hand back', function (ck) {
  // Headless there is no UI automation, so the AR simply sits where the state
  // parked it (50% inserted) — the mission's triggers depend only on the
  // player's own AR motion and the power response, by design.
  var s = startScenario('rbmk_ar');
  var snap = waitBeat(s, 'take_manual', 60);
  ck('take-manual beat arms', !!snap, !!snap, 'take_manual pending');
  if (!snap) return;
  settle(s, 16);                        // its delay-14 fires; branch watch opens
  s.handleCommand({ action: 'rod_start', group_id: 'auto_rods', direction: -1, speed: 'normal' });
  snap = waitBeat(s, 'sag_observed', 300);
  s.handleCommand({ action: 'rod_stop', group_id: 'auto_rods' });
  ck('insertion + sag observed → restore prompt', !!snap, !!snap, 'sag_observed pending');
  if (!snap) return;
  settle(s, 4);                         // sag_observed fires (delay 2)
  s.handleCommand({ action: 'rod_start', group_id: 'auto_rods', direction: 1, speed: 'normal' });
  snap = waitBeat(s, 'hand_back', 400);
  s.handleCommand({ action: 'rod_stop', group_id: 'auto_rods' });
  ck('withdrawal + recovery observed → hand-back prompt', !!snap, !!snap, 'hand_back pending');
  if (!snap) return;
  settle(s, 4);                         // hand_back fires (delay 2); manual trigger waits
  s.handleCommand({ action: 'instructor_continue' });
  snap = runUntil(s, function (sn) { return lc(sn); }, 120);
  ck('continue completes the mission', !!snap, !!snap, 'level_complete');
  if (snap) ck('endpoint is the met card', lc(snap).title, /Met/i.test(lc(snap).title), 'Steady Hand — Met card');
  // A scram mid-exercise lands on the fumbled card, not a softlock.
  var s2 = startScenario('rbmk_ar');
  snap = waitBeat(s2, 'take_manual', 60);
  if (snap) {
    settle(s2, 16);
    s2.handleCommand({ action: 'manual_scram' });
    snap = runUntil(s2, function (sn) { return lc(sn); }, 300);
  }
  ck('scram mid-exercise reaches an endpoint (no softlock)', !!snap, !!snap, 'level_complete');
  if (snap) ck('endpoint is the fumbled card', lc(snap).title, /Fumbled/i.test(lc(snap).title), 'Fumbled card');
});

test('rbmk_chernobyl — the excursion is witnessed to its end', function (ck) {
  var s = startScenario('rbmk_chernobyl');
  var snap = runUntil(s, function (sn) { return sn.true_state.melted; }, 300);
  ck('the excursion destroys the core', !!snap, !!snap, 'melted');
  if (!snap) return;
  snap = runUntil(s, function (sn) { return lc(sn); }, 120);
  ck('aftermath completes the witnessing', !!snap, !!snap, 'level_complete');
  if (snap) ck('endpoint is the witnessing card', lc(snap).title, /Witnessed/i.test(lc(snap).title), 'Witnessed card');
});

test('rbmk_az5_fixed — prompt AZ-5 saves the rebuilt core', function (ck) {
  var s = startScenario('rbmk_az5_fixed');
  var snap = waitBeat(s, 'act', 30);
  ck('the decision beat arms', !!snap, !!snap, 'act pending');
  if (!snap) return;
  settle(s, 1.5);
  s.handleCommand({ action: 'scram' });
  snap = runUntil(s, function (sn) { return lc(sn); }, 300);
  ck('clean shutdown reaches an endpoint', !!snap, !!snap, 'level_complete');
  if (snap) ck('outcome is the fix holding', lc(snap).title, /Held/i.test(lc(snap).title), 'Fix Held card');
});

test('rbmk_az5_fixed — hesitation loses the core (failure endpoint)', function (ck) {
  var s = startScenario('rbmk_az5_fixed');
  var snap = runUntil(s, function (sn) { return lc(sn); }, 300);
  ck('inaction reaches an endpoint', !!snap, !!snap, 'level_complete');
  if (snap) ck('endpoint is the failure card', lc(snap).title, /Slow/i.test(lc(snap).title), 'Too Slow card');
});

// ------------------------------------------------------------ BWR campaign
test('bwr_tour — orientation chain completes', function (ck) {
  var s = startScenario('bwr_tour');
  var snap = runUntil(s, function (sn) { return lc(sn); }, 300);
  ck('tour completes on its own', !!snap, !!snap, 'level_complete');
});

test('bwr_recirc — throttle up to ~70%, back to 50%', function (ck) {
  var s = startScenario('bwr_recirc');
  // up_task carries the branch watch: settle past its delay-18 fire, then
  // throttle inside the watch.
  var snap = waitBeat(s, 'up_task', 120);
  ck('throttle-up beat arms', !!snap, !!snap, 'up_task pending');
  if (!snap) return;
  settle(s, 20);
  s.handleCommand({ action: 'set_recirc_flow', pct: 25 });
  snap = waitBeat(s, 'down_task', 600);
  ck('power rise observed → throttle-down prompt', !!snap, !!snap, 'down_task pending');
  if (!snap) return;
  settle(s, 4);                         // down_task fires (delay 2)
  s.handleCommand({ action: 'set_recirc_flow', pct: 19 });
  snap = runUntil(s, function (sn) { return lc(sn); }, 600);
  ck('return to 50% completes the mission', !!snap, !!snap, 'level_complete');
  if (snap) ck('endpoint is the licensed card', lc(snap).title, /Licensed/i.test(lc(snap).title), 'Flow Throttle — Licensed card');
  // A scram mid-maneuver lands on the tripped card, not a softlock (playtest).
  var s2 = startScenario('bwr_recirc');
  snap = waitBeat(s2, 'up_task', 120);
  if (snap) {
    settle(s2, 20);
    s2.handleCommand({ action: 'scram' });
    snap = runUntil(s2, function (sn) { return lc(sn); }, 300);
  }
  ck('scram mid-maneuver reaches an endpoint (no softlock)', !!snap, !!snap, 'level_complete');
  if (snap) ck('endpoint is the tripped card', lc(snap).title, /Tripped/i.test(lc(snap).title), 'Flow Throttle — Tripped card');
});

test('bwr_isolation — MSIV slam, shrink, recovery witnessed', function (ck) {
  var s = startScenario('bwr_isolation');
  var snap = runUntil(s, function (sn) { return sn.rps_state.scrammed; }, 120);
  ck('isolation trips the reactor', !!snap, !!snap, 'scrammed');
  if (!snap) return;
  snap = runUntil(s, function (sn) { return lc(sn); }, 900);
  ck('shrink + recovery chain completes', !!snap, !!snap, 'level_complete');
});

test('bwr_fukushima — IC branch buys hours, ends at uncovery', function (ck) {
  var s = startScenario('bwr_fukushima');
  var snap = waitBeat(s, 'batteries_die', 600);
  ck('the hold phase reaches the battery failure', !!snap, !!snap, 'batteries_die pending');
  if (!snap) return;
  settle(s, 2450);                      // let the beat fire (delay 2400) + a beat of thought
  s.handleCommand({ action: 'set_ic', active: true });
  snap = runUntil(s, function (sn) { return lc(sn); }, 12 * 3600);
  ck('IC path reaches the uncovery endpoint', !!snap, !!snap, 'level_complete');
  if (snap) ck('endpoint is the IC card', lc(snap).title, /Hours/i.test(lc(snap).title), 'Hours You Bought card');
});

test('bwr_fukushima — bare branch (no IC) also completes', function (ck) {
  var s = startScenario('bwr_fukushima');
  var snap = runUntil(s, function (sn) { return lc(sn); }, 12 * 3600);
  ck('bare path reaches the uncovery endpoint', !!snap, !!snap, 'level_complete');
  if (snap) ck('endpoint is the long-night card', lc(snap).title, /Long Night/i.test(lc(snap).title), 'Long Night card');
});

test('bwr_qualify — careful ascension passes', function (ck) {
  var s = startScenario('bwr_qualify');
  var snap = waitBeat(s, 'exam', 60);
  ck('exam window opens', !!snap, !!snap, 'exam pending');
  if (!snap) return;
  settle(s, 10);
  s.handleCommand({ action: 'set_recirc_flow', pct: 28 });
  snap = runUntil(s, function (sn) { return lc(sn); }, 1200);
  ck('band hold reaches an endpoint', !!snap, !!snap, 'level_complete');
  if (snap) ck('outcome is qualification', lc(snap).title, /Qualified/i.test(lc(snap).title), 'Qualified card');
});

test('bwr_qualify — greedy ask overshoots and fails', function (ck) {
  var s = startScenario('bwr_qualify');
  var snap = waitBeat(s, 'exam', 60);
  ck('exam window opens', !!snap, !!snap, 'exam pending');
  if (!snap) return;
  settle(s, 10);
  s.handleCommand({ action: 'set_recirc_flow', pct: 40 });
  snap = runUntil(s, function (sn) { return lc(sn); }, 1200);
  ck('overshoot reaches an endpoint', !!snap, !!snap, 'level_complete');
  if (snap) ck('endpoint is the overpower card', lc(snap).title, /Overpower/i.test(lc(snap).title), 'Overpower card');
});

report();
