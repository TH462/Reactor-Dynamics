/*
 * verify_card_systems_ui.js: what each system under the loop shows on the 1.13 desktop board (ui/board_systems.js; owner, 2026-12-27: "I think if any system is running it has its running animation if its shut off then it goes
 * dull grey."). The plant is stepped into each state through its own commands; then the page is read: is the pipe's bore the dull grey, does its flow run, does the pump turn, is it ringed, what does the word say.
 * Every state is proved on a board whose rule is broken in the file: its check, and it alone is asked, goes red.
 * Run: node test/verify_card_systems_ui.js
 */
'use strict';
var path = require('path'), fs = require('fs'), URL = 'file://' + path.join(__dirname, '..', 'ui', 'shell.html') + '?engine=pwr2&dev=1&board=new&init=', pass = 0, fail = 0;
function ck(n, ok, d) { ok ? pass++ : fail++; console.log((ok ? 'PASS' : 'FAIL') + '  ' + n + (d != null ? '   (' + JSON.stringify(d) + ')' : '')); }
/* in the page: drive, then read. pipe: + runs in its colour, 0 its colour and still, - grey */
async function drive(J) {
  var s = RD.__dev.service(), i; s.stop(); s.attentionStops = false; [].forEach.call(document.querySelectorAll('.pp-read button'), function (b) { if (b.textContent === 'All') b.click(); });
  function go(t) { var e = s.simTime + t; s.timeAcceleration = 1; while (s.simTime < e) s.advanceCycles(1); }
  for (i = 0; i < J.length; i++) typeof J[i] === 'number' ? go(J[i]) : s.handleCommand(J[i]);
  var n = s._assembleWithInstructor(); n.metadata.running = true; s._broadcast(n); await new Promise(function (d) { setTimeout(d, 500); });
  var st = document.querySelector('.pwr-board-stage:not(.pp-col)'), o = { pipe: {}, pump: {}, ring: [], word: {} };
  ['pvRhr', 'pvRhrBack', 'pvSiOut', 'pms3ytv6lm2', 'pms3x1rbkod', 'pvMake', 'pvAcid', 'pms3x29yoq0', 'pms3l178g39', 'pms3l18h7og', 'pms3kx59u4x'].forEach(function (id) { var g = st.querySelector('[data-pipe="' + id + '"]'); o.pipe[id] = [].some.call(g.querySelectorAll('polyline'), function (e) { return e.getAttribute('stroke') === '#46525c'; }) ? '-' : RD.PwrBoard.pipeFlowState(id) === 'running' ? '+' : '0'; });
  ['pvRhrPump', 'imrobnzlha1', 'imrqp87ueqb'].forEach(function (id) { var t = st.querySelector('[data-item="' + id + '"]'); o.pump[id] = !!RD.PwrBoardDriver.compProps({ id: id }, n).running; if (t.classList.contains('cc-fault') && getComputedStyle(t.querySelector('[data-role="pump-casing"]')).stroke === 'rgb(255, 209, 102)') o.ring.push(id); });
  o.cool = st.querySelector('[data-item="pvCooler"] [data-cooling]').getAttribute('data-cooling'); o.acid = st.querySelector('[data-item="pvAcidTank"] [data-running]').getAttribute('data-running');
  ['=w:injection', '=rhr', '=w:boron', '=w:letdown', '=w:charging'].forEach(function (k) { var e = st.querySelector('[data-rd="' + k + '"]'); o.word[k] = e ? e.textContent.trim() : ''; });
  o.sump = document.querySelector('.cc-sump').getBBox().height; o.share = +RD.BoardSystems.share(n).toFixed(2); return o;
}
var HFP = 'hot_full_power', COLD = 'cold_shutdown', SBO = { action: 'inject_failure', failure_id: 'station_blackout', severity: 1 }, BOR = { action: 'set_boron_adjust', rate: 0.05 }, SI = 'imrobnzlha1', CHG = 'imrqp87ueqb', F = 'board_systems.js';
/* name, start, the way there, what must stand, [text in ui/board_systems.js, what a mistake would leave] */
var CASES = [
  ['HOLDING: at power the injection, cooldown, makeup and acid pipes are grey, charging runs', HFP, [3], function (o) { var p = o.pipe; return p.pvRhr + p.pvRhrBack + p.pvSiOut + p.pms3ytv6lm2 + p.pms3x1rbkod + p.pvMake + p.pvAcid === '-------' && p.pms3x29yoq0 === '+' && p.pms3kx59u4x === '-' && !o.pump[SI] && o.pump[CHG] && !o.ring.length && o.word['=w:injection'] === 'STANDBY'; }, ['return GREY;', 'return base.temp("pms3x28fhhm", s);']],
  ['ADDING BORON: acid and makeup water both run, 70 % acid', HFP, [BOR, 20], function (o) { return o.pipe.pvMake === '+' && o.pipe.pvAcid === '+' && o.acid === '1' && Math.abs(o.share - 0.7) < 0.03; }, ["if (k === 'acid') return c.boron_adjust > 0 ? a ? 'run'", "if (k === 'acid') return c.boron_adjust > 0 ? a ? 'off'"]],
  ['DILUTING: makeup water alone, the acid grey', HFP, [{ action: 'set_boron_adjust', rate: -0.05 }, 20], function (o) { return o.pipe.pvMake === '+' && o.pipe.pvAcid === '-' && o.acid === '0'; }, ["if (k === 'acid') return c.boron_adjust > 0 ?", "if (k === 'acid') return c.boron_adjust ?"]],
  ['REPLACING LOST WATER: both run, with nobody changing the boron', HFP, [{ action: 'inject_failure', failure_id: 'rcp_seal_leak', severity: 1 }, 300], function (o) { return o.pipe.pvMake === '+' && o.pipe.pvAcid === '+' && o.word['=w:boron'] === 'HOLD'; }, ['topping = n > 3 ||', 'topping = n > 3e6 ||']],
  ['BORON ASKED, CHARGING OFF: grey, the charging pump ringed, NO CHARGING', HFP, [{ action: 'set_charging_pump', running: false }, 5, BOR, 5], function (o) { return o.pipe.pvMake === '-' && o.pipe.pvAcid === '-' && !o.pump[CHG] && o.ring.join() === CHG && o.word['=w:boron'] === 'NO CHARGING'; }, ["|| !!C(s).boron_adjust && stateOf('charging', s) !== 'run'", '']],
  ['INJECTION AGAINST HIGH PRESSURE: the pump turns, blue and still, NO FLOW', HFP, [{ action: 'set_hpi', active: true }, 10], function (o) { return o.pump[SI] && o.pipe.pvSiOut === '0' && o.pipe.pms3x1rbkod === '0' && o.word['=w:injection'] === 'NO FLOW' && !o.pump.pvRhrPump; }, ["running: o, speed: q === 'run'", "running: q === 'run', speed: q === 'run'"]],
  ['INJECTION RUNNING after a large break: all of its pipe moves, and the full sump stays under the cut corner', HFP, [{ action: 'inject_failure', failure_id: 'large_loca', severity: 1 }, 700], function (o) { return o.pump[SI] && o.pipe.pvSiOut + o.pipe.pms3ytv6lm2 + o.pipe.pms3x1rbkod === '+++' && o.pipe.pvRhr === '-' && o.sump > 30 && o.sump < 78; }, ["pvSiOut: 'injection'", "pvSiOut: 'cooldown'"]],
  ['COOLDOWN SYSTEM RUNNING: suction, cooler and return move, the injection pump and its own pipe do not', COLD, [5], function (o) { var p = o.pipe; return o.pump.pvRhrPump && !o.pump[SI] && p.pvRhr + p.pvRhrBack + p.pms3ytv6lm2 === '+++' && p.pvSiOut === '-' && o.cool === '1' && o.word['=rhr'] === 'RUNNING' && o.word['=w:letdown'] === 'FROM COOLDOWN'; }, ["PICKS.returnByInjection ? 'cooldown'", "PICKS.returnByInjection ? 'injection'"]],
  ['COOLER AT 0 %: the pump runs, the cooler is grey', COLD, [{ action: 'set_rhr_hx', pct: 0 }, 5], function (o) { return o.pump.pvRhrPump && o.pipe.pvRhr === '+' && o.cool === '0'; }, ["on: q && C(s).rhr_hx_fraction > 0", 'on: q']],
  ['COOLDOWN SYSTEM ISOLATED: grey, OFF', COLD, [{ action: 'set_rhr', active: false }, 5], function (o) { return !o.pump.pvRhrPump && o.pipe.pvRhr + o.pipe.pvRhrBack + o.pipe.pms3ytv6lm2 === '---' && !o.ring.length && o.word['=rhr'] === 'OFF'; }, ["return !i.rhr_valve_open ? 'off' :", "return !i.rhr_valve_open ? 'fault' :"]],
  ['BLACKOUT WITH IT ALIGNED: grey, its pump and the charging pump ringed, NO POWER', COLD, [SBO, 10], function (o) { return !o.pump.pvRhrPump && o.pipe.pvRhr === '-' && o.ring.sort().join() === [CHG, 'pvRhrPump'].sort().join() && o.word['=rhr'] === 'NO POWER' && o.word['=w:charging'] === 'NO POWER'; }, ["o.pvRhrPump = stateOf('cooldown', s) === 'fault'", 'o.pvRhrPump = false']]
];
(async function () {
  var b = await require('playwright').chromium.launch({ headless: true, args: ['--mute-audio'] }), only = process.argv[2];
  async function look(c, change) { var p = await b.newPage({ viewport: { width: 1600, height: 1000 } }), hit = 0; if (change) await p.route('**/' + F + '*', function (r) { var u = fs.readFileSync(path.join(__dirname, '..', 'ui', F), 'utf8').replace(change[0], function () { hit = 1; return change[1]; }); r.fulfill({ body: u, contentType: 'text/javascript' }); });
    await p.goto(URL + c[1]); await p.waitForSelector('#mainMenuBtn', { state: 'attached' }); if (await p.isVisible('#missionOverlay')) await p.click('#missionClose'); await p.waitForTimeout(900); var o = await p.evaluate(drive, c[2]); await p.close(); o.hit = hit; return o; }
  for (var c of CASES) { if (only && c[0].indexOf(only) < 0) continue; var o = await look(c); ck(c[0], c[3](o), c[3](o) ? null : o); var x = await look(c, c[4]); ck('INJECTED ' + c[4][1].slice(0, 50) + ': seen', x.hit === 1 && !c[3](x), x.hit ? null : 'the text to change is not in the file'); }
  await b.close(); console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})();
