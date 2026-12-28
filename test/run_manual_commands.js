/*
 * run_manual_commands.js — DOES THE OPERATOR'S MANUAL DOCUMENT THE PLANT WE SHIP? (#570)
 *
 * `Manuals/03_CONTROLS_AND_INDICATIONS.md` §18 is the operator's command reference: one row per
 * control, naming the action and its payload. It is the closest thing the manual has to a machine-
 * readable claim about the plant, and nothing checked it. Measured when this runner was written:
 * **4 of 46 documented actions were REFUSED by the plant the site runs** —
 *
 *     open_porv (§6.1)              the operator path is open_porv_manual / close_porv (#547's
 *                                   action name, the one the control kernel used to rewrite into)
 *     set_sr_detector (§4.3)        the SR channel auto-energizes below the P-6 class point
 *     set_condenser_cw_temp (§13.1) the condenser model has CW pumps on/off only
 *     set_steam_demand (§12.2)      the turbine is dispatched by load target only
 *
 * — and a fifth row documented `set_steam_dump {mode | pct}` when `pct` was silently swallowed.
 *
 * THE CLASS. #562 shipped because three documents described an auxiliary-feedwater throttle the
 * engine did not have; #567 shipped because five board controls sent actions the plant refuses.
 * Both are the manual and the plant drifting apart with nothing in between. This is the cheapest
 * possible check on that seam: the doc names an action, the shell's registries say whether the
 * plant has it. **The DOC is the thing under test here** — that is the one case where reading a
 * hand-maintained table is the right thing to do rather than the trap (a gate that iterates a
 * hand-maintained map to test the CODE tests the map instead; here the map IS the claim).
 *
 * WHAT IT CANNOT DO, stated so nobody trusts it further than it goes: it checks that a documented
 * action EXISTS and is not refused. It cannot check the payload KEY (#562's `set_afw_flow {pct}`
 * row was correct while the shell read only `normalized`), and it cannot check that the prose
 * around the row is true. `run_pwr2_roundtrip` covers the first of those; nothing covers the
 * second, which is why #570 exists.
 *
 * Run: node test/run_manual_commands.js
 */
'use strict';
var MT = require('../tools/manual_tables.js');
var path = require('path');
var SRC = path.join(__dirname, '..', 'engines', 'pwr2');
require(path.join(__dirname, '..', 'engines', 'load_mode.js'));
require(path.join(__dirname, '..', 'engines', 'pwr', 'pwr_config.js'));
require(path.join(__dirname, '..', 'layers', 'control', 'control_kernel.js'));
require(path.join(__dirname, '..', 'layers', 'control', 'pwr_control.js'));
require(path.join(__dirname, '..', 'engines', 'pwr', 'pwr_instruments.js'));
['pwr2_water', 'pwr2_vtable', 'pwr2_geometry', 'pwr2_core', 'pwr2_loop', 'pwr2_kinetics',
 'pwr2_fuel', 'pwr2_reactor', 'pwr2_sources', 'pwr2_sg', 'pwr2_turbine', 'pwr2_relief',
 'pwr2_condenser', 'pwr2_cvcs', 'pwr2_eccs', 'pwr2_afw', 'pwr2_damage', 'pwr2_protection',
 'pwr2_pressurizer', 'pwr2_dumpctl', 'pwr2_break', 'pwr2_containment', 'pwr2_rhr',
 'pwr2_true_state', 'pwr2_instruments', 'pwr2_feedwater', 'pwr2_engine', 'pwr2_shell'
].forEach(function (f) { require(path.join(SRC, f + '.js')); });

var SH = globalThis.RD.pwr2.shell;
var RED = '[31m', GREEN = '[32m', BOLD = '[1m', DIM = '[2m', RST = '[0m';
var nPass = 0, nFail = 0;
function ck(name, cond, note) {
  var ok = !!cond;
  if (ok) nPass++; else nFail++;
  console.log((ok ? '  ' + GREEN + 'PASS' + RST + '  ' : '  ' + RED + 'FAIL' + RST + '  ') + name +
              (note ? '  -- ' + note : ''));
  return ok;
}

/* KERNEL-OWNED ACTIONS never reach the engine's registries — the control layer answers them, so
 * their absence from MAPPED/REHOMED/REFUSED is correct. Same list `run_pwr2_kernel` band 4 keeps,
 * and it is short on purpose: every addition is a claim that the KERNEL handles it. */
var KERNEL_OWNED = {
  set_auto_channel: 1, set_auto_setpoint: 1, set_esf_auto: 1, acknowledge_all_alarms: 1
};

/* A documented action the plant legitimately REFUSES, with the reason the manual gives for
 * documenting it anyway. Empty, deliberately: a manual that tells the operator to use a command
 * the plant refuses is the defect, and an exemption here needs a better argument than "the row
 * is old". */
var DOCUMENTED_REFUSALS = {};

/* §18's rows are `| control (§x) | \`action\` [/ \`action\`] | payload |`. Parse the ACTION cell
 * only — the label and payload columns carry backticked prose that is not an action name. */
/* Found by its `<!-- check:commands -->` marker, in any chapter or development document
 * (tools/manual_tables.js). */
var section = MT.table('commands').map(function (l) { return l.text; });
var actions = {};
section.forEach(function (line) {
  var cells = line.split('|');
  if (cells.length < 4) return;
  var label = (cells[1] || '').trim(), cell = cells[2] || '';
  (cell.match(/`[a-z_]+`/g) || []).forEach(function (m) {
    actions[m.replace(/`/g, '')] = label;
  });
});

console.log('\n' + BOLD + 'THE MANUAL vs THE SHIPPED COMMAND SURFACE  (check:commands)' + RST);

/* The commands the table listed when it became movable: one the plant still has and no row names was
 * lost in a move. Not the reverse direction declined below: a NEW action still needs no row. */
var LISTED = ('close_accumulator_valve close_block_valve close_msiv close_porv disconnect_grid ' +
  'feed_pump_nudge latch_turbine open_accumulator_valve open_block_valve open_msiv ' +
  'open_porv_manual reset_rod_mg rod_nudge rod_start rod_stop rod_stop_all scram set_afw ' +
  'set_afw_block set_afw_flow set_auto_channel set_auto_setpoint set_boron_adjust ' +
  'set_charging_flow set_charging_pump set_cvcs_auto set_esf_auto set_feed_pump_speed ' +
  'set_heater set_hpi set_letdown set_load_rate set_load_target set_pressure_setpoint set_rcp ' +
  'set_rhr set_rhr_hx set_spray set_steam_dump set_steam_dump_setpoint set_trip_block ' +
  'take_boron_sample trip_rod_mg trip_turbine').split(' ');
var lost = LISTED.filter(function (a) { return !actions[a] && (KERNEL_OWNED[a] || SH.MAPPED[a] || SH.REHOMED[a]); });
/* Two rows name no command in the Command column, so the list above cannot miss them. */
[['the circulating-water temperature row', /^\|\s*Circulating-water inlet temperature.*`set_condenser_cw_temp`/],
 ['the source-range detector row', /^\|\s*SR detector/]].forEach(function (r) {
  if (!section.some(function (l) { return r[1].test(l); })) lost.push(r[0]);
});
ck('the command table parses — check:commands exists and carries rows',
   Object.keys(actions).length > 20 && !lost.length,
   (lost.length ? 'NO ROW for ' + lost.join(', ') + '; ' : '') + Object.keys(actions).length + ' actions found (a parse that silently found none would pass ' +
   'every check below)');

var refused = [], missing = [];
Object.keys(actions).sort().forEach(function (a) {
  if (KERNEL_OWNED[a]) return;
  if (SH.REFUSED[a] !== undefined) {
    if (!DOCUMENTED_REFUSALS[a]) refused.push(a + '  (' + actions[a] + ')');
    return;
  }
  if (!SH.MAPPED[a] && !SH.REHOMED[a]) missing.push(a + '  (' + actions[a] + ')');
});

ck('every documented action EXISTS on the shipped plant',
   missing.length === 0,
   missing.length ? missing.join(' | ')
                  : Object.keys(actions).length + ' actions, all in a registry or kernel-owned');
ck('...and none of them is one the plant REFUSES — the manual must not instruct an action the ' +
   'operator will be refused for',
   refused.length === 0,
   refused.length ? refused.join(' | ') : 'no documented action lands in REFUSED');

/* ---- THE ESF ARM PAYLOAD (#532) -----------------------------------------------------------
 * `set_esf_auto` is KERNEL_OWNED above, so the two checks either side of this one pass it
 * without ever asking WHICH systems it accepts — and that exemption is exactly where a defect
 * hid for as long as PWR2 has shipped. Measured 2026-08-30: §17.4 taught an "ESF AUTO / MAN
 * arms" model in which manual action takes HPI or AFW to MANUAL and AUTO re-arms it, while the
 * shipped plant declares ONE arm (`afw`), no operator command disarms even that one, and
 * `set_esf_auto {system:'hpi'}` is REFUSED — `unknown esf system`. The board already knew
 * (#503 disables an arm button whose system the snapshot does not declare); only the manual
 * did not.
 *
 * The §18 row is the machine-readable half of that claim: its payload cell names the system
 * ids the manual instructs the operator to send. They must be ids this plant declares.
 *
 * ⚠ It holds the PAYLOAD, not the prose — §17.4's model is not gateable and is checked by
 * reading. What it does guarantee is that the day an arm is added or removed, the row that
 * tells the operator to send it goes red. */
var esfSystems = ((new SH.PWR2Engine({})).getProtectionConfig().esf_systems || [])
                 .map(function (e) { return e.id; });
var esfRow = section.filter(function (l) { return /`set_esf_auto`/.test(l); })[0] || '';
var esfNamed = (esfRow.match(/'([a-z][a-z0-9_]*)'/g) || [])
               .map(function (m) { return m.replace(/'/g, ''); });

ck('the ESF arm row names the system ids explicitly — a bare `{system, auto}` payload is a ' +
   'claim that any system works',
   esfNamed.length > 0,
   esfRow ? 'row: ' + esfRow.trim() : 'NO set_esf_auto ROW FOUND in §18');
ck('...and every arm the manual names EXISTS on the shipped plant',
   esfNamed.length > 0 && esfNamed.every(function (id) { return esfSystems.indexOf(id) !== -1; }),
   'manual names [' + esfNamed.join(', ') + '] · plant declares [' + esfSystems.join(', ') + ']');
ck('...and every arm the plant declares is named — an undocumented arm is a control the ' +
   'operator has no way to learn',
   esfSystems.every(function (id) { return esfNamed.indexOf(id) !== -1; }),
   esfSystems.filter(function (id) { return esfNamed.indexOf(id) === -1; }).join(', ') ||
   esfSystems.length + ' declared arm(s), all documented');

/* ---- THE CASUALTY MENU (#532) -------------------------------------------------------------
 * The same seam one door over: `07_ABNORMAL_EMERGENCY.md` names a failure id per event, and the
 * shipped plant either has that lever or it does not. Found when this was written: THREE events
 * documented a casualty the player cannot cause — `steam_line_break`, `steam_line_break_upstream`
 * and `stuck_rod_on_scram` (#530). They are not deleted; a procedure is real operator knowledge
 * and the reasoning in it is true of the plant's steam path as modelled. They carry a NOT
 * INJECTABLE note instead, which is the §8.36 ROD AUTO convention applied to a casualty, and this
 * check holds that note in place.
 *
 * ⚠ BOTH DIRECTIONS, for the reason the setpoint gate gives: a marker that can be applied to
 * anything is a hiding place. An id the plant HAS must not carry the note, and an id it lacks
 * must. */
var shipped = (new SH.PWR2Engine({})).getProtectionConfig().failures || {};
/* A Failure BLOCK is `### Failure` followed by the backticked ids that event injects, up to the
 * next heading. Parsing the block rather than the whole file keeps prose mentions of a casualty
 * out of it — the claim is "this event injects X", not "X is mentioned".
 *
 * A section that does not print the ids to the player names them in a marker instead, anywhere in the
 * section: `<!-- check:failure stuck_porv_open porv_indicator_stuck_closed -->`. Both forms are read
 * in every chapter. */
var blocks = [];
MT.docs().forEach(function (d) {
  d.text.split(/\n### Failure\n/).slice(1).forEach(function (b) {
    var body = b.split(/\n##+ /)[0];
    blocks.push({ body: body, player: d.player, ids: (body.match(/`[a-z][a-z0-9_]+`/g) || []).map(function (m) { return m.replace(/`/g, ''); }) });
  });
  d.text.split(/\n(?=#{1,6} )/).forEach(function (sec) {
    (sec.match(/^<!-- check:failure [^>]*-->/gm) || []).forEach(function (m) {
      blocks.push({ body: sec, player: d.player, ids: m.replace(/^<!-- check:failure |-->/g, '').trim().split(/\s+/) });
    });
  });
});
var noteMissing = [], noteSpurious = [], nIds = 0, covered = {};
blocks.forEach(function (b) {
  var marked = /NOT INJECTABLE/i.test(b.body);
  b.ids.forEach(function (id) {
    if (b.player) covered[id] = true;
    if (!/_/.test(id)) return;
    nIds++;
    if (!shipped[id] && !marked) noteMissing.push(id);
    if (shipped[id] && marked) noteSpurious.push(id);
  });
});
/* The casualties the manual covered when its sections became movable. */
var COVERED = ('sgtr loss_of_feedwater rcp_trip turbine_trip loss_of_offsite_power station_blackout ' +
  'stuck_porv_open porv_indicator_stuck_closed loss_of_condenser_vacuum degraded_hpi ' +
  'afw_failure failure_to_scram stuck_open_spray failed_pzr_heaters sg_overfeed ' +
  'continuous_rod_withdrawal stuck_rod_on_scram steam_line_break steam_line_break_upstream ' +
  'tavg_sensor_failure pzr_level_sensor_stuck pzr_level_sensor_low rcp_seal_leak ' +
  'cold_water_injection stuck_pzr_heaters').split(' ');
COVERED.forEach(function (id) { if (shipped[id] && !covered[id]) noteMissing.push(id + ' (no section in the player\'s manual covers it)'); });
ck('every casualty an event documents EXISTS in the shipped failure menu, or the event says it ' +
   'does not', noteMissing.length === 0,
   noteMissing.length ? noteMissing.join(' | ') : nIds + ' documented failure ids, all accounted for');
ck('...and no event carries the NOT INJECTABLE note over a casualty the plant DOES have',
   noteSpurious.length === 0,
   noteSpurious.length ? noteSpurious.join(' | ') : 'the marker is not a hiding place');

/* THE REVERSE DIRECTION is deliberately NOT asserted. Plenty of MAPPED actions have no board
 * control and no manual row — the instructor's casualty levers, the facade doors scenarios drive
 * — and requiring a row for each would push the manual toward a command dump, which is not what
 * an operator's manual is. The asymmetry is the point: the manual may say less than the plant
 * does, but nothing it says may be false. */
console.log(DIM + '  (the reverse — every action documented — is deliberately not asserted; see the ' +
            'note in this file)' + RST);

console.log('\n' + '='.repeat(74));
console.log('  run_manual_commands: ' + nPass + ' passed, ' + nFail + ' failed  (' +
            (nPass + nFail) + ' checks)');
console.log('='.repeat(74) + '\n');
process.exit(nFail > 0 ? 1 : 0);
