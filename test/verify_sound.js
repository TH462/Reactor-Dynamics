/* verify_sound.js — control room sound (ui/sound.js, the `sound` flag), rendered in an offline audio context.
 *
 * The snapshots come from the REAL plant (full stack, seed 4242), so a renamed instrument reddens this file; the
 * cases the short ride does not reach are the same snapshot with one instrument changed. A sound is proved by
 * SUBTRACTION: the same render with and without the event, and the difference has to be there after the event and
 * be zero before it. Part 2 drives ui/shell.html and listens to its real output: on by default, nothing before the
 * player's first real click, a stored Off stays off, a hidden tab is silent, and 60x, Rewind, Load and Reset leave nothing
 * sounding. Headless pages never hide, so `document.hidden` is overridden and the event sent by hand.
 * Not checked: whether any of it is pleasant. That is the owner's ear.
 * Run: node test/verify_sound.js */
'use strict';
var path = require('path'), fs = require('fs'), ROOT = path.join(__dirname, '..');
require('./load_pwr2.js'); require('../layers/instructor_layer.js'); require('../layers/simulation_service.js');
var RD = globalThis.RD, pass = 0, fail = 0;
function ck(name, ok, detail) {
  ok ? pass++ : fail++;
  console.log((ok ? '\x1b[32mPASS' : '\x1b[31mFAIL') + '\x1b[0m  ' + name + (detail != null ? '   (' + detail + ')' : ''));
}
function db(x) { return x > 0 ? (20 * Math.log10(x)).toFixed(1) + ' dBFS' : 'silent'; }
function slim(s) { return JSON.parse(JSON.stringify({ metadata: s.metadata, instruments: s.instruments, alarms: s.alarms, true_state: s.true_state })); }

/* In the page. o.at: [{ t, s }] snapshots, held until the next; o.clicks. */
async function renderIn(o) {
  var SR = 22050, ctx = new OfflineAudioContext(1, Math.round(SR * o.dur), SR), y = new RD.Sound.Synth(ctx), k = 0, cur = null;
  for (var n = 0; n * 0.1 < o.dur; n++) {
    var t = n * 0.1;
    while (k < o.at.length && o.at[k].t <= t + 1e-9) cur = o.at[k++].s;
    if (cur) { cur.metadata.sim_time = o.simTime ? cur.metadata.sim_time : t; y.update(cur, t); }
    (o.clicks || []).forEach(function (c) { if (Math.abs(c - t) < 0.05) y.click(t); });
  }
  var d = (await ctx.startRendering()).getChannelData(0);
  window._r = window._r || {}; window._r[o.name] = d;
  return { log: y.log };
}
function measureIn(o) {   // peak and rms of a window; `minus` subtracts another render; `hz` is one pitch's amplitude
  var a = window._r[o.name], b = o.minus && window._r[o.minus], SR = 22050, i0 = Math.round(o.from * SR), i1 = Math.min(a.length, Math.round(o.to * SR)), p = 0, q = 0, re = 0, im = 0;
  for (var i = i0; i < i1; i++) {
    var v = a[i] - (b ? b[i] : 0); p = Math.max(p, Math.abs(v)); q += v * v;
    if (o.hz) { re += v * Math.cos(2 * Math.PI * o.hz * i / SR); im += v * Math.sin(2 * Math.PI * o.hz * i / SR); }
  }
  return { peak: p, rms: Math.sqrt(q / (i1 - i0)), amp: 2 * Math.hypot(re, im) / (i1 - i0) };
}

(async function () {
  // ---------------------------------------------------------------- the real plant
  var svc = new RD.SimulationService({ seed: 4242 }); svc.selectPlant('pwr2', 'hot_full_power'); svc.running = true;
  svc.handleCommand({ action: 'set_attention_stops', value: false });
  var ride = [], t0 = null, base = null, acked = false, ACK = 17, fresh = [], was = {};   // fresh: the alarms that come in after the acknowledge. PZR PRESS LO does, at 24.2 s (24.9 until 1.12.2)
  for (;;) {
    svc.tick(); var s = svc.assembleSnapshot(); if (t0 === null) { t0 = s.metadata.sim_time; }
    var t = s.metadata.sim_time - t0; if (t > 27) break;
    if (!base) { base = slim(s); svc.handleCommand({ action: 'inject_failure', failure_id: 'loss_of_feedwater' }); }
    if (!acked && t >= ACK) { acked = true; svc.handleCommand({ action: 'acknowledge_all_alarms' }); s = svc.assembleSnapshot(); }
    s.alarms.forEach(function (a) { if (acked && a.state !== 'clear' && was[a.id] === 'clear') fresh.push({ t: t, id: a.id }); was[a.id] = a.state; });
    ride.push({ t: t, s: slim(s) });
  }
  base.alarms.forEach(function (a) { a.state = 'clear'; });
  function mod(f) { var c = JSON.parse(JSON.stringify(base)); f(c.instruments, c.metadata, c.alarms, c.true_state); return c; }
  function alarm(p) { return function (i, m, al) { var a = al.filter(function (x) { return x.priority === p; })[0]; a.state = 'active_unacknowledged'; }; }
  function off(i) { i.turbine_rpm = 0; i.rcs_flow = 0; i.rcp_running = false; }
  var missing = ['rcs_flow', 'rcp_running', 'rcp_cavitating', 'porv_indicator', 'safety_relief_active', 'steam_dump_valve', 'adv_valve', 'steam_pressure', 'rps_scrammed']
    .filter(function (k) { return !(k in base.instruments); });
  var DUMP = function (i) { i.steam_dump_valve = 50; };   // the steady sound the checks of warp and pause need
  ck('every instrument the sounds read exists on the plant', !missing.length, missing.join(' ') || '9 of 9');

  var browser = await require('playwright').chromium.launch({ headless: true, args: ['--mute-audio'] });
  var page = await (await browser.newContext()).newPage();
  await page.goto('about:blank'); await page.addScriptTag({ path: path.join(ROOT, 'ui', 'sound.js') });
  async function render(name, at, dur, extra) { return page.evaluate(renderIn, Object.assign({ name: name, at: at, dur: dur }, extra || {})); }
  function measure(o) { return page.evaluate(measureIn, o); }
  var codes = await page.evaluate(function () { return { L: RD.Sound.LEVEL, A: RD.Sound.ALARM, page: RD.Sound.state() }; });

  // ---------------------------------------------------------------- each event makes a sound
  await render('base', [{ t: 0, s: base }], 5);
  var EV = {
    'reactor trip': function (i) { i.rps_scrammed = true; },
    'critical alarm': alarm('critical'), 'warning alarm': alarm('warning'), 'caution alarm': alarm('caution'),
    'relief valve (PORV) indicated open': function (i) { i.porv_indicator = 'open'; },
    'pressurizer safety valve': function (i) { i.safety_relief_active = true; },
    'steam dump at 50 %': function (i) { i.steam_dump_valve = 50; },
    'atmospheric dump at 50 %': function (i) { i.adv_valve = 50; },
    'pump cavitation': function (i) { i.rcp_cavitating = true; },
  };
  for (var name in EV) {
    await render(name, [{ t: 0, s: base }, { t: 2, s: mod(EV[name]) }], 5);
    var before = await measure({ name: name, minus: 'base', from: 0, to: 1.95 }), after = await measure({ name: name, minus: 'base', from: 2, to: 4 });
    ck(name + ' is heard, and nothing before it', before.peak < 1e-6 && after.rms > 0.004, db(after.rms));
  }
  /* The steam dump is past the MSIV: shut, the open valve has nothing to pass. The atmospheric dump is before it and still sounds. */
  await render('iso0', [{ t: 0, s: mod(function (i) { i.msiv_open = false; }) }], 6);
  for (var mv of [['steam_dump_valve', false], ['adv_valve', true]]) {
    var opn = function (i) { i.msiv_open = false; i[mv[0]] = 100; };
    await render('iso', [{ t: 0, s: mod(opn) }], 6); var iso = await measure({ name: 'iso', minus: 'iso0', from: 2, to: 6 });
    ck(mv[0] + ' open with the MSIV shut ' + (mv[1] ? 'still sounds' : 'is silent'), mv[1] ? iso.rms > 0.004 : iso.peak < 1e-4, db(iso.rms));
  }
  /* AN OPEN STEAM VALVE WITH NO STEAM BEHIND IT IS SILENT, like its drawing (2026-12-23): 1.8 psia (0.012 MPa) is cold shutdown. Heard at -40 dB or
   * louder before the fix. The pressure is the indicated one; `lost` has steam and then loses it. */
  var P0 = 1.8 / 145.038;
  for (var dv of ['adv_valve', 'steam_dump_valve']) {
    var shut = function (i) { i.steam_pressure = P0; }, op = function (p) { return function (i) { i.steam_pressure = p; i[dv] = 100; }; };
    await render('cold0', [{ t: 0, s: mod(shut) }], 7); await render('cold', [{ t: 0, s: mod(shut) }, { t: 1, s: mod(op(P0)) }], 7);
    await render('lost', [{ t: 0, s: mod(op(6)) }, { t: 3, s: mod(op(P0)) }], 7);
    var cold = await measure({ name: 'cold', minus: 'cold0', from: 1, to: 7 }), had = await measure({ name: 'lost', minus: 'cold0', from: 1, to: 3 }), lost = await measure({ name: 'lost', minus: 'cold0', from: 5, to: 7 });
    ck(dv + ' open with no steam behind it is silent, and falls silent when the steam goes', cold.peak < 1e-4 && had.rms > 0.004 && lost.peak < 1e-3, db(cold.rms) + ' cold, ' + db(had.rms) + ' with steam, then ' + db(lost.rms));
  }
  await render('click', [{ t: 0, s: base }], 5, { clicks: [2] });
  var c = await measure({ name: 'click', minus: 'base', from: 2, to: 2.03 });
  ck('a board button clicks', c.peak > 0.02, 'peak ' + db(c.peak));

  // ---------------------------------------------------------------- the instruments, never the hidden truth
  await render('truth', [{ t: 0, s: base }, { t: 2, s: mod(function (i, m, a, tr) { tr.porv_open = true; tr.porv_position = 1; tr.scrammed = true; tr.rps_scrammed = true; tr.rcp_cavitating = true; tr.turbine_rpm = 0; }) }], 5);
  ck('a hidden change the instruments do not show changes nothing', (await measure({ name: 'truth', minus: 'base', from: 0, to: 5 })).peak === 0);

  // ---------------------------------------------------------------- no steady base sound (owner, 2026-12-27)
  ck('a plant that runs normally is silent: no turbine or pump tone', (await measure({ name: 'base', from: 0, to: 5 })).peak < 1e-6);

  // ---------------------------------------------------------------- alarms: hold back, stop, repeat
  var quiet = mod(off), crit = mod(function (i, m, a) { off(i); alarm('critical')(i, m, a); }), both = mod(function (i, m, a) { off(i); alarm('critical')(i, m, a); alarm('caution')(i, m, a); });
  await render('ack', [{ t: 0, s: quiet }, { t: 1, s: crit }, { t: 1.5, s: quiet }], 8);
  var on = await measure({ name: 'ack', from: 1, to: 1.5 }), gone = await measure({ name: 'ack', from: 1.6, to: 8 });
  ck('acknowledge stops the tone, mid-burst', on.rms > 0.03 && gone.peak < 1e-4, db(on.rms) + ' then ' + db(gone.peak));
  var alone = (await render('alone', [{ t: 0, s: quiet }, { t: 1, s: crit }], 10)).log, lg = (await render('held', [{ t: 0, s: quiet }, { t: 1, s: crit }, { t: 3, s: both }], 10)).log;
  ck('a caution under a standing critical alarm adds nothing', lg.length >= 2 && JSON.stringify(lg) === JSON.stringify(alone), lg.length + ' bursts, ' + alone.length + ' without it');
  lg = (await render('hour', [{ t: 0, s: crit }], 120)).log;
  var gaps = lg.slice(1).map(function (e, i) { return e.t - lg[i].t; });
  ck('an unanswered critical alarm repeats, then slows to a reminder', gaps[0] < 5 && gaps[gaps.length - 1] >= 19, lg.length + ' bursts in 2 min');

  function speed(x, f) { return mod(function (i, m, a) { if (f) f(i, m, a); m.time_acceleration = x; }); }
  function two(p1, p2) { return function (i, m, al) { alarm(p1)(i, m, al); alarm(p2)(i, m, al); }; }
  for (var x of [1, 60]) for (var low of ['warning', 'caution']) {
    lg = (await render('drop', [{ t: 0, s: speed(x) }, { t: 1, s: speed(x, two('critical', low)) }, { t: 6, s: speed(x, alarm(low)) }], 20)).log.filter(function (e) { return e.hz === codes.A[low].hz; });
    ck('critical answered, the unheard ' + low + ' sounds at once at ' + x + 'x', lg.length >= 1 && lg[0].t < 6.6, lg.map(function (e) { return e.t.toFixed(1); }).join(' '));
  }
  lg = (await render('again', [{ t: 0, s: quiet }, { t: 1, s: mod(alarm('warning')) }, { t: 4, s: mod(two('critical', 'warning')) }, { t: 7, s: mod(alarm('warning')) }], 20)).log.filter(function (e) { return e.hz === codes.A.warning.hz; });
  ck('a warning already heard does not sound again when the critical is answered', lg.length === 1, lg.map(function (e) { return e.t.toFixed(1); }).join(' '));
  // 40 s of the real plant at full power, its instrument noise included
  var hold = new RD.SimulationService({ seed: 4242 }), calm = []; hold.selectPlant('pwr2', 'hot_full_power'); hold.running = true;
  for (var h0 = null; ;) { hold.tick(); var hs = hold.assembleSnapshot(); if (h0 === null) h0 = hs.metadata.sim_time; if (hs.metadata.sim_time - h0 > 40) break; calm.push({ t: hs.metadata.sim_time - h0, s: slim(hs) }); }
  var ev = await page.evaluate(function (o) {
    var f = AudioParam.prototype.setTargetAtTime, n = 0; AudioParam.prototype.setTargetAtTime = function () { n++; return f.apply(this, arguments); };
    var y = new RD.Sound.Synth(new OfflineAudioContext(1, 22050 * 40, 22050)); o.forEach(function (e) { y.update(e.s, e.t); });
    AudioParam.prototype.setTargetAtTime = f; return n;
  }, calm);
  ck('steady running queues almost nothing', calm.length > 350 && ev < calm.length / 4, ev + ' events in ' + calm.length + ' broadcasts');

  // ---------------------------------------------------------------- fast forward, pause, reset
  await render('ten', [{ t: 0, s: speed(10, DUMP) }], 8); await render('sixty', [{ t: 0, s: mod(DUMP) }, { t: 2, s: speed(60, DUMP) }], 8);
  await render('pause', [{ t: 0, s: mod(DUMP) }, { t: 2, s: mod(function (i, m) { DUMP(i); m.running = false; }) }], 8);
  var ten = await measure({ name: 'ten', from: 6, to: 8 }), sixty = await measure({ name: 'sixty', from: 6, to: 8 }), paused = await measure({ name: 'pause', from: 6, to: 8 });
  ck('an open steam valve is heard at 10x and not at 60x', ten.rms > 0.005 && sixty.peak < 1e-4, db(ten.rms) + ' / ' + db(sixty.peak));
  ck('a paused plant is quiet', paused.peak < 1e-4, db(paused.peak));
  lg = (await render('warpalarm', [{ t: 0, s: speed(60) }, { t: 1, s: speed(60, alarm('critical')) }], 60)).log;
  ck('at 60x an alarm sounds once', lg.length === 1, lg.length + ' burst in 59 s');
  var reset = mod(function (i, m) { i.rps_scrammed = true; m.timeline_epoch = (m.timeline_epoch || 0) + 1; });
  lg = (await render('reset', [{ t: 0, s: base }, { t: 2, s: reset }], 5)).log;
  ck('loading a tripped plant is not a trip', !lg.some(function (e) { return e.what === 'trip'; }));

  // ---------------------------------------------------------------- levels
  var worst = mod(function (i, m, a) { i.rps_scrammed = true; i.porv_indicator = 'open'; i.steam_dump_valve = 100; i.rcp_cavitating = true; alarm('critical')(i, m, a); });
  await render('worst', [{ t: 0, s: speed(1, alarm('warning')) }, { t: 0.5, s: worst }], 6, { clicks: [0.5, 1, 1.6, 2, 2.6] });
  var w = await measure({ name: 'worst', from: 0, to: 6 }), sum = Object.keys(codes.L).reduce(function (a, k) { return a + codes.L[k]; }, 0);
  ck('everything at once at full volume does not clip', w.peak < 0.95 && sum < 1, 'peak ' + db(w.peak) + ', levels sum to ' + sum.toFixed(2));
  var r = await render('ride', ride, 27, { simTime: true }), rp = await measure({ name: 'ride', from: 0, to: 27 });
  var trips = r.log.filter(function (e) { return e.what === 'trip'; });
  /* after the acknowledge nothing sounds until a NEW alarm comes in, and that one does at once. Until 2026-12-29 the ride ended before the new one, by a margin of 0.4 s that the plant's own changes used up */
  var tones = r.log.filter(function (e) { return e.what === 'alarm' && e.t > ACK + 0.15; });
  ck('a real loss of feedwater: one trip sound, alarms until acknowledge, then none until the next alarm comes in, and that one at once', trips.length === 1 && r.log.some(function (e) { return e.what === 'alarm' && e.t < ACK; }) &&
    fresh.length > 0 && fresh[0].t > ACK + 1 && tones.length > 0 && Math.abs(tones[0].t - fresh[0].t) < 0.3 && rp.peak < 0.95, fresh.map(function (f) { return f.id + '@' + f.t.toFixed(1); }).join(' ') + ' new; ' + r.log.map(function (e) { return (e.hz || e.what) + '@' + e.t.toFixed(1); }).join(' ') + ', peak ' + db(rp.peak));

  // ---------------------------------------------------------------- the page
  async function shell(channelFlag, stored) {
    var x = await browser.newContext({ viewport: { width: 1600, height: 1000 }, acceptDownloads: true }), p = await x.newPage();
    await p.addInitScript(function (st) {
      window._ctx = 0; window._hide = false; var AC = window.AudioContext, conn = AudioNode.prototype.connect;
      window.AudioContext = function () { window._ctx++; return window._ac = new AC(); };
      Object.defineProperty(Document.prototype, 'hidden', { configurable: true, get: function () { return window._hide; } });
      window._tab = function (h) { window._hide = h; document.dispatchEvent(new Event('visibilitychange')); };
      // the last thing before the loudspeaker: what the player really hears
      AudioNode.prototype.connect = function (d) {
        if (!(d instanceof AudioDestinationNode) || d.context instanceof OfflineAudioContext) return conn.apply(this, arguments);
        var an = d.context.createAnalyser(); an.fftSize = 32768; window._an = an; conn.call(this, an); return conn.call(an, d);
      };
      window._level = function () { var b = new Float32Array(32768); window._an.getFloatTimeDomainData(b); return b.reduce(function (m, v) { return Math.max(m, Math.abs(v)); }, 0); };
      if (st && !localStorage.getItem('rd_sound')) localStorage.setItem('rd_sound', st);
    }, stored);
    await p.goto('file://' + path.join(ROOT, 'ui', 'shell.html') + '?engine=pwr2&init=hot_full_power&dev=1' + channelFlag);
    await p.waitForSelector('#mainMenuBtn'); await p.waitForTimeout(800);
    p.x = x; p.n = function () { return p.evaluate(function () { return { made: window._ctx, st: RD.Sound.state(), level: window._an && window._ac.state === 'running' ? window._level() : 0 }; }); };
    p.dev = function (c) { return p.evaluate(function (c) { return RD.__dev.cmd(c); }, c); };
    return p;
  }
  function since(a, b) { var t = a.st.log.length ? a.st.log[a.st.log.length - 1].t : -1; return b.st.log.filter(function (e) { return e.t > t; }); }
  function words(l) { return l.map(function (e) { return (e.hz || e.what) + '@' + e.t.toFixed(1); }).join(' ') || 'none'; }

  var p = await shell('', null), a = await p.n();
  ck('on by default, and nothing before the first click', a.st.on === true && a.made === 0, 'volume ' + a.st.vol);
  await p.evaluate(function () { document.body.click(); }); a = await p.n();
  ck('a scripted click does not start audio', a.made === 0);
  if (await p.isVisible('#missionOverlay')) await p.click('#missionClose'); else await p.mouse.click(5, 5);
  await p.waitForTimeout(2500); a = await p.n();
  ck('the first real click does, at a moderate volume', a.made === 1 && a.st.context === 'running' && a.st.vol === 0.5 && await heard(), 'a press is heard');
  var calls = await p.evaluate(function () { var n = 0, f = RD.Sound.update; RD.Sound.update = function (s) { n++; return f(s); }; return new Promise(function (ok) { setTimeout(function () { ok(n); }, 2000); }); });
  ck('the board feeds it every broadcast', calls >= 5, calls + ' in 2 s');
  await p.evaluate(function () { return window._ac.suspend(); });
  await p.mouse.click(5, 5); await p.waitForTimeout(200); a = await p.n();
  ck('audio the browser stopped comes back on a click', a.made === 1 && a.st.context === 'running');
  await p.evaluate(function () { return window._ac.suspend(); });
  await p.evaluate(function () { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true })); }); await p.waitForTimeout(200); var sk = await p.n();
  await p.keyboard.press('Shift'); await p.waitForTimeout(200); a = await p.n();
  ck('a real key press starts it too, a scripted one does not (a player who never clicks)', sk.st.context !== 'running' && a.st.context === 'running', sk.st.context + ' -> ' + a.st.context);
  var clicked = await p.evaluate(function () { var n = RD.Sound.state().log.length; document.querySelector('.pwr-board-stage button').dispatchEvent(new MouseEvent('click', { bubbles: true })); return RD.Sound.state().log.slice(n); });
  ck('a board button press clicks', clicked.some(function (e) { return e.what === 'click'; }));

  // a save of the quiet plant, for the Load below; Settings holds the plant while it is open
  await p.click('#settingsBtn'); ck('the Sound row is in Settings', await p.isVisible('#soundRow'));
  var dl = (await Promise.all([p.waitForEvent('download', { timeout: 20000 }), p.click('#settingsOverlay [data-act="save"]')]))[0];
  var saved = fs.readFileSync(await dl.path());
  await p.click('#settingsClose'); await p.waitForTimeout(500);

  /* Quiet again: the plant runs, nothing comes out, no alarm or trip starts, for 4.5 s (a critical
   * alarm repeats every 4). A dead sound is quiet too, so a press on
   * the board must be heard afterwards. */
  async function heard() { await p.evaluate(function () { var b = document.createElement('button'); document.querySelector('.pwr-board-stage').appendChild(b); b.click(); b.remove(); }); await p.waitForTimeout(250); return (await p.n()).level > 0.002; }
  async function calmed(name) {
    await p.waitForTimeout(2500);
    var a0 = await p.n(); await p.waitForTimeout(4500); var a1 = await p.n(), run = await p.evaluate(function () { return !document.getElementById('playBtn').classList.contains('paused'); });
    var nw = since(a0, a1);
    ck(name + ' leaves nothing stuck, and the sound is not dead', run && !nw.length && a0.st.context === 'running' && a0.level < 1e-3 && a1.level < 1e-3 && await heard(), 'new ' + words(nw) + ', level ' + db(a0.level) + ' then ' + db(a1.level) + (run ? '' : ', PLANT HELD'));
  }
  async function play() { await p.evaluate(function () { var b = document.getElementById('playBtn'); if (b.classList.contains('paused')) b.click(); }); }
  async function tripIt() {   // and prove it is sounding, or a calm afterwards proves nothing
    var b0 = await p.n(); await p.dev({ action: 'scram' }); await p.waitForTimeout(1700);
    var l = since(b0, await p.n()); return l.some(function (e) { return e.what === 'trip'; }) && l.some(function (e) { return e.hz === codes.A.critical.hz; });
  }

  // hidden tab, in the middle of the trip sound's alarm
  var t1 = await tripIt(); await p.evaluate(function () { window._tab(true); }); await p.waitForTimeout(300);
  var hid0 = await p.n(); await p.waitForTimeout(6000); var hid1 = await p.n();
  ck('a hidden tab is silent and starts nothing', t1 && hid1.st.context === 'suspended' && !since(hid0, hid1).length && hid1.level === 0, hid1.st.context + ', new ' + words(since(hid0, hid1)));
  await p.evaluate(function () { window._tab(false); }); await p.waitForTimeout(1000); var back = await p.n();
  ck('coming back is quiet: running again, no trip and no burst replayed', back.st.context === 'running' && !since(hid0, back).length && back.level < 0.05, 'new ' + words(since(hid0, back)) + ', level ' + db(back.level));

  await p.click('#mainMenuBtn'); await p.click('[data-mreset]'); await p.click('[data-mreset]'); await p.waitForTimeout(500);
  if (await p.isVisible('#missionOverlay')) await p.click('#missionClose'); await play();
  await calmed('Main Menu, Reset the plant');

  // a trip that happens while the tab is hidden
  await p.evaluate(function () { window._tab(true); }); await p.waitForTimeout(200); var h2 = await p.n(); await p.dev({ action: 'scram' }); await p.waitForTimeout(1500);
  await p.evaluate(function () { window._tab(false); }); await p.waitForTimeout(1500); var l2 = since(h2, await p.n());
  ck('a trip while hidden is not replayed; its unanswered alarm sounds once', !l2.some(function (e) { return e.what === 'trip'; }) && l2.length === 1, words(l2));
  await p.setInputFiles('#loadFile', { name: 's.json', mimeType: 'application/json', buffer: saved }); await p.waitForTimeout(500); await play();
  await calmed('Load');

  var t3 = await tripIt();
  await p.dev({ action: 'rewind', steps: 2, exact: true }); await p.waitForTimeout(300); await play();
  ck('the trip before the rewind was heard', t3); await calmed('Rewind');

  await p.click('#speed [data-speed="60"]'); await p.waitForTimeout(2500); a = await p.n();
  ck('60x: quiet', a.level < 1e-3, db(a.level));
  await p.click('#speed [data-speed="1"]'); await calmed('60x and back');

  await p.click('#settingsBtn'); await p.click('[data-sound="off"]'); a = await p.n();
  ck('Off in Settings closes the audio', a.st.context === null && a.st.on === false);
  await p.reload(); await p.waitForTimeout(1500); await p.mouse.click(5, 5); await p.waitForTimeout(200); a = await p.n();
  ck('a stored Off stays off', a.made === 0 && a.st.on === false);
  if (await p.isVisible('#missionOverlay')) await p.click('#missionClose');
  await p.click('#settingsBtn'); await p.click('[data-sound="on"]'); await p.waitForTimeout(300); a = await p.n();
  ck('On starts it and plays one tone', a.made === 1 && a.st.context === 'running' && a.st.log.length === 1);
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);   // out of Settings: the speaker icon (owner, 2026-12-24)
  await p.click('#soundBtn'); a = await p.n(); var ic = await p.getAttribute('#soundBtn', 'aria-label');
  ck('the speaker icon mutes with one press, and says how to undo it', a.st.context === null && a.st.on === false && ic === 'Turn sound on', ic);
  ck('...Settings agrees', await p.evaluate(function () { return document.querySelector('[data-sound="off"]').classList.contains('on') && document.getElementById('soundVol').disabled; }));
  ck('...and the row holds it', await p.evaluate(function () { var t = document.querySelector('.sim-tools'); return t.scrollWidth <= t.clientWidth; }));
  await p.click('#soundBtn'); await p.waitForTimeout(300); a = await p.n();
  ck('a second press brings the sound back, without a test tone', a.st.context === 'running' && a.st.on === true && a.st.log.length === 0, a.st.log.length);
  await p.x.close();

  p = await shell('&flags=-sound', '{"on":true,"vol":0.5}');
  if (await p.isVisible('#missionOverlay')) await p.click('#missionClose');
  await p.click('#settingsBtn'); a = await p.n();
  ck('flag off: no row, no icon and no sound, whatever was stored', a.made === 0 && !(await p.isVisible('#soundRow')) && !(await p.isVisible('#soundBtn')));
  await p.x.close();
  /* THE PUBLIC BUILD HAS NO SOUND (owner, 2026-12-27): the flag's own stage, no override in the address. The key is out of the row, so no gap is left. */
  p = await shell('&channel=public', '{"on":true,"vol":0.5}');
  if (await p.isVisible('#missionOverlay')) await p.click('#missionClose'); await p.mouse.click(5, 5); await p.waitForTimeout(400); a = await p.n();
  var pubRow = await p.evaluate(function () { var b = document.getElementById('soundBtn'), k = [].filter.call(b.parentNode.children, function (e) { return e.offsetWidth; }).map(function (e) { return e.getBoundingClientRect(); }), g = k.slice(1).map(function (r, i) { return Math.round(r.left - k[i].right); }); return { ch: RD.Flags.channel(), w: b.offsetWidth, gaps: g }; });
  await p.click('#settingsBtn');
  ck('public: no key and no gap in its row, no setting, no audio', pubRow.ch === 'public' && a.made === 0 && pubRow.w === 0 && pubRow.gaps.every(function (g) { return g <= 12; }) && !(await p.isVisible('#soundRow')) && !/\bsound\b/i.test(await p.evaluate(function () { return document.body.innerText; })), JSON.stringify(pubRow));
  var MD = fs.readFileSync(path.join(ROOT, 'Manuals', 'ch3_board_steam.md'), 'utf8') + fs.readFileSync(path.join(ROOT, 'changelog.html'), 'utf8').split('<details class="log-entry"')[1];
  ck('public: the manual and the newest changelog entry say nothing about sound', !/\bsounds?\b|loudspeaker|you hear/i.test(MD));
  await browser.close();
  console.log('\n' + pass + '/' + (pass + fail));
  process.exit(fail ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(2); });
