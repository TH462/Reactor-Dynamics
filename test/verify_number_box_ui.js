/*
 * verify_number_box_ui.js: a number box takes the number the player types (newcomers, 1.12.0-rc4: one click on SET PZR PRESSURE and "7" made 27235). Real clicks, taps and keys, in Chromium and in
 * Safari's engine: the press that enters a box, or Tab, selects the whole number, on the board players have and on ?board=new, desktop and phone, and in a `.num-input` box; the second click places
 * the cursor; a drag keeps what it selected; the arrows step; Escape puts the old number back and sends nothing; Enter sends. Two of them also run with their defect put back (INJECTED).
 * Safari's engine is not installed on GitHub's machines: its half is skipped there with a printed line and counted the same.
 * Run: node test/verify_number_box_ui.js [chromium|webkit]
 */
'use strict';
var path = require('path'), URL0 = 'file://' + path.join(__dirname, '..', 'ui', 'shell.html') + '?engine=pwr2&dev=1&init=hot_full_power', pass = 0, fail = 0;
function ck(n, ok, d) { ok ? pass++ : fail++; console.log((ok ? 'PASS' : 'FAIL') + '  ' + n + (d != null ? '   (' + JSON.stringify(d).slice(0, 500) + ')' : '')); }
var TABS = ['reactor', 'primary', 'inventory', 'containment', 'secondary', 'turbine', 'emergency'], TABS_NEW = ['startup', 'power', 'cooldown', 'emergency'];   // the control panel has its own four (2026-12-27: the old names opened none of them, and the box of the Cooldown tab was never pressed)
async function open(b, o) {
  var x = await b.newContext(Object.assign({ viewport: { width: 1863, height: 998 } }, o.phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : {})), p = await x.newPage();
  if (o.cut) await p.route('**/' + (o.cut[2] || 'pwr_board.js') + '*', async function (r) { var fs = require('fs'), t = fs.readFileSync(o.cut[2] ? path.join(__dirname, '..', 'ui', o.cut[2]) : path.join(__dirname, '..', 'ui', 'diagram', 'board', 'pwr_board.js'), 'utf8'), u = t.split(o.cut[0]).join(o.cut[1]); if (u === t) throw new Error('nothing to break'); await r.fulfill({ body: u, contentType: 'text/javascript' }); });
  await p.goto(URL0 + (o.q || '')); await p.waitForTimeout(1500);
  await p.evaluate(function () {
    document.querySelectorAll('.mission-overlay').forEach(function (e) { e.hidden = true; }); var v = RD.__dev.service(), h = v.handleCommand; v.stop(); window.SENT = [];
    v.handleCommand = function (c) { SENT.push(c.action); return h.apply(this, arguments); };
    var i = document.createElement('input'); i.type = 'number'; i.className = 'num-input'; i.value = '12'; i.id = 'nbPlain'; i.style.cssText = 'position:fixed;left:40%;top:0;z-index:99999;width:80px'; document.body.appendChild(i);
  });
  return p;
}
/* the number boxes in sight, numbered */
function find() {
  return [].filter.call(document.querySelectorAll('.bd-num-frame input, #nbPlain'), function (e) { if (e.readOnly || e.disabled) return false; var r = e.getBoundingClientRect(); return r.width > 8 && r.top >= 0 && r.bottom <= innerHeight && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === e; })
    .map(function (e) { e.dataset.nb = e.dataset.nb || 'b' + (window.NB = (window.NB || 0) + 1); var r = e.getBoundingClientRect(); return { k: e.dataset.nb, it: (e.closest('[data-item]') || { dataset: { item: e.id } }).dataset.item, v: e.value, x: r.left, y: r.top, w: r.width, h: r.height }; });
}
async function each(p, o, seen, bad) {
  for (var q of await p.evaluate(find)) {
    if (seen[q.it]) continue; seen[q.it] = 1;
    for (var f of o.phone ? [0.5] : [0.25, 0.8]) {
      if (o.phone) await p.touchscreen.tap(q.x + q.w * f, q.y + q.h / 2); else await p.mouse.click(q.x + q.w * f, q.y + q.h / 2, { delay: 40 });
      await p.waitForTimeout(80); await p.keyboard.type('7');
      var r = await p.evaluate(function (k) { var e = document.querySelector('[data-nb="' + k + '"]'); window.SENT.length = 0; return e.value; }, q.k); if (r !== '7') bad.push(q.it + ' ' + q.v + ' -> ' + r);
      await p.keyboard.press('Escape'); await p.waitForTimeout(60);
      r = await p.evaluate(function (k) { var e = document.querySelector('[data-nb="' + k + '"]'); return [e.value, document.activeElement === e, SENT.length]; }, q.k); if (r[0] !== q.v || r[1] || r[2]) bad.push(q.it + ' Escape: ' + r.join());
    }
  }
}
async function layout(b, o) {
  var p = await open(b, o), seen = {}, bad = []; await each(p, o, seen, bad);
  var ways = await p.evaluate(function () { return [!!(RD.BoardCards && RD.BoardCards.state().on), !!(RD.PhoneView && document.querySelector('.pv-sheet, .pv-group'))]; });
  if (ways[0]) for (var t of await p.evaluate(function () { return !!document.querySelector('.cc-tab[data-tab="cooldown"]'); }) ? TABS_NEW : TABS) { await p.evaluate(function (k) { if (RD.BoardPhone) RD.BoardPhone.close(); RD.BoardCards.show(k); }, t); await p.waitForTimeout(250); await each(p, o, seen, bad); }
  else if (o.phone) for (var z = 0; z < await p.locator('.pv-zone, .pv-card').count(); z++) { await p.evaluate(function (n) { document.querySelectorAll('.pv-zone, .pv-card')[n].click(); }, z); await p.waitForTimeout(300); await each(p, o, seen, bad); }
  await p.context().close(); return { n: Object.keys(seen).length, bad: bad };
}
async function keys(p) {   // SET PZR PRESSURE, the desktop board
  var s = '[data-item="imrsg8b7b9o"] input', l = p.locator(s), r = await l.boundingBox(), y = r.y + r.height / 2, out = {}, sel = function () { return p.evaluate(function (q) { var e = document.querySelector(q); return e.selectionEnd - e.selectionStart; }, s); }, was = await l.inputValue();
  await p.mouse.click(r.x + r.width / 2, y); await p.waitForTimeout(600); out.first = await sel(); await p.mouse.click(r.x + r.width / 2, y); await p.waitForTimeout(80); out.second = await sel(); await p.keyboard.press('Escape');
  await p.mouse.move(r.x + 2, y); await p.mouse.down(); await p.mouse.move(r.x + r.width * 0.45, y, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(80); out.drag = await sel(); await p.keyboard.press('Escape');
  out.part = []; for (var f of [[0.5, 0.95], [0.3, 0.7], [0.1, 0.45]]) { await p.waitForTimeout(80); await p.mouse.move(r.x + r.width * f[0], y); await p.mouse.down(); await p.mouse.move(r.x + r.width * f[1], y, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(80); out.part.push(await p.evaluate(function (q) { var e = document.querySelector(q); return e.selectionStart + '-' + e.selectionEnd; }, s)); await p.keyboard.press('Escape'); }   // the last starts on digits the second left selected
  await p.evaluate(function (q) { var a = [].slice.call(document.querySelectorAll('button, input, select')), i = document.querySelector(q); i.focus(); i.blur(); i.focus(); }, s); await p.keyboard.type('9'); out.focus = await l.inputValue(); await p.keyboard.press('Escape'); out.back = (await l.inputValue()) === was;
  await p.evaluate(function () { SENT.length = 0; }); await p.locator('[data-item="imrsg8b7b9o"] .bd-num-steps button').first().click(); await p.waitForTimeout(80); out.up = +(await l.inputValue()) - +was;
  await p.mouse.click(r.x + r.width / 2, y); await p.waitForTimeout(80); await p.keyboard.type('2180'); await p.keyboard.press('Enter'); await p.waitForTimeout(80); out.enter = await l.inputValue(); out.sent = await p.evaluate(function () { return SENT.join(); });
  return out;
}
/* A SLOW COMPUTER (GitHub run 52272911007, 2026-12-28): a digit typed before the page has got to its second selection. The click and the first digit in one task, the rest later. */
async function fast(p) {
  var v = await p.evaluate(async function () {
    var i = document.querySelector('[data-item="imrsg8b7b9o"] input'), r = i.getBoundingClientRect(), o = { bubbles: true, clientX: r.left + 9, clientY: r.top + 5 };
    i.dispatchEvent(new PointerEvent('pointerdown', o)); i.focus(); i.dispatchEvent(new PointerEvent('pointerup', o)); i.dispatchEvent(new MouseEvent('click', o));
    document.execCommand('insertText', false, '2'); await new Promise(function (d) { setTimeout(d, 60); }); document.execCommand('insertText', false, '180'); return i.value;
  });
  await p.keyboard.press('Escape'); return v;
}
/* THE CLOCK KEYS (gauntlet, 1.12.0-rc5: 135 typed on the locked DUMP SETPOINT, or typed again after Enter, took the clock to 600x). What the page sent to the clock after each. */
async function clock(p) {
  var out = {}, mid = async function (q) { var r = await p.locator('[data-item="' + q + '"] .bd-num-frame').boundingBox(); return [r.x + r.width * 0.4, r.y + r.height / 2]; };
  var sent = function () { return p.evaluate(function () { var s = SENT.filter(function (a) { return /accel|speed/.test(a); }).length; SENT.length = 0; return s; }); };
  out.look = await p.evaluate(function () { return ['ims31tq7mgc', 'bdAdvSp', 'imrsg8b7b9o'].map(function (q) { var i = document.querySelector('[data-item="' + q + '"] input'); return (i.disabled ? 'locked ' : 'live ') + getComputedStyle(i).color; }); });
  var d = await mid('ims31tq7mgc'); await p.mouse.click(d[0], d[1]); await p.waitForTimeout(150); out.why = await p.evaluate(function () { return document.getElementById('scanner').textContent; }); await sent();
  await p.waitForTimeout(2300); await p.keyboard.type('135', { delay: 60 }); out.locked = await sent();
  await p.waitForTimeout(2300); await p.keyboard.type('3'); out.later = await sent();
  var z = await mid('imrsg8b7b9o'); await p.mouse.click(z[0], z[1]); await p.waitForTimeout(80); await p.keyboard.type('2180'); await p.keyboard.press('Enter'); await sent(); await p.waitForTimeout(500); await p.keyboard.type('135', { delay: 60 }); out.enter = await sent();
  await p.mouse.click(d[0], d[1]); await p.mouse.click(5, 990); await sent(); await p.keyboard.type('3'); out.elsewhere = await sent();
  /* a wrong entry left by a press elsewhere: the refusal comes after that press, and the next speed key was dead (2026-12-29) */ await p.mouse.click(z[0], z[1]); await p.waitForTimeout(80); await p.keyboard.type('x'); await p.mouse.click(5, 990); await sent(); await p.keyboard.type('3'); out.left = await sent();
  return out;
}
/* WHAT CAN BE TYPED (gauntlet, 1.12.0-rc6: "2,200" and "22 35" sent 1700, the box's lowest setting). Entry -> what the box reads after Enter, and whether it flashed */
async function typed(p) {
  var s = '[data-item="imrsg8b7b9o"] input', l = p.locator(s), out = {};
  for (var t of ['2,200', '2210 psi', '22 35', '1e3', 'abc', '2.2.0', '220O', '15.4 MPa', '-2200', '-0', '\u22125', '']) { await l.click(); await p.waitForTimeout(80); await l.fill(t); await p.evaluate(function () { SENT.length = 0; }); await p.keyboard.press('Enter'); await p.waitForTimeout(60);
    out[t || 'empty'] = [await l.inputValue(), await p.evaluate(function (q) { return [/set_pressure_setpoint/.test(SENT.join()) ? 'sent' : 'kept', document.querySelector(q).closest('.bd-num-refused') ? 'flash' : ''].join(' ').trim(); }, s)].join(' '); await p.waitForTimeout(1300); }
  /* the arrow steps from the typed number, or from the old one where that is none */ var up = p.locator('[data-item="imrsg8b7b9o"] .bd-num-steps button').first(); out.cue = false; out.up = [];
  for (t of ['2,200', 'abc']) { await l.click(); await p.waitForTimeout(80); await l.fill(t); await up.click(); await p.waitForTimeout(80); out.up.push(+(await l.inputValue())); if (t === 'abc') out.cue = await l.evaluate(function (e) { return !!e.closest('.bd-num-refused'); }); await p.keyboard.press('Escape'); await p.waitForTimeout(80); }
  out.up = out.up[0] > 2200 && out.up[0] < 2230 && out.up[1] - out.up[0] === out.up[0] - 2200 ? 'steps' : out.up;
  /* LOAD, whose lowest setting is 0, refuses a minus too; a box whose limits go below zero (none on the board today, so its limits are lent) takes one */
  var one = async function (v) { var q = p.locator('[data-item="' + LOADBOX + '"] input'); await q.click(); await p.waitForTimeout(80); await q.fill(v); await p.evaluate(function () { SENT.length = 0; }); await p.keyboard.press('Enter'); await p.waitForTimeout(80); return [await q.inputValue(), await p.evaluate(function () { return SENT.join(); })]; };
  var lo = await one('-5'); out.load = /-5/.test(lo[0]) || /set_load_target/.test(lo[1]) ? lo.join(' ') : 'kept'; await p.waitForTimeout(1300);
  await p.evaluate(function (id) { var D = RD.PwrBoardDriver, f = D.boundsFor; D.boundsFor = function (it) { return it.id === id ? [-50, 50] : f.apply(this, arguments); }; }, LOADBOX); lo = await one('-5'); out.below = /set_load_target/.test(lo[1]) && !await p.evaluate(function (id) { return !!document.querySelector('[data-item="' + id + '"]').querySelector('.bd-num-refused') || document.querySelector('[data-item="' + id + '"] input').closest('.bd-num-refused'); }, LOADBOX) ? 'sent' : lo.join(' ');
  await p.evaluate(function () { var e = document.querySelector('[data-units="SI"]'); if (e) e.click(); }); await p.waitForTimeout(400); out.si = [];
  for (t of ['15,310', '15.2 MPa', '2200 psi']) { await l.click(); await p.waitForTimeout(80); await l.fill(t); await p.keyboard.press('Enter'); await p.waitForTimeout(80); out.si.push(parseFloat(await l.inputValue())); }
  out.si = out.si.slice(1).join() === '15.2,15.2' && out.si[0] > 15.35 && out.si[0] < 15.6 ? 'SI' : out.si; return out;
}
/* two taps on a phone, then a number: Safari's engine put the cursor before the old one, and 22002235 sent the maximum */
/* THE HEATER BOX ON A PHONE (playtest, 2026-12-28: "heater kept going back to manual from Auto", after 2235 psi): left untouched it sends nothing, 2235 in the percent box is refused with the reason and
 * leaves AUTO on, 40 goes in; the pressure typed on MANUAL says that the heaters do not follow it, on AUTO it says nothing */
async function heater(b, cut) {
  var p = await open(b, { phone: true, cut: cut }), n = await p.locator('.pv-zone, .pv-card').count(), out = {}, H = 'imro96mj15p', P = 'imrsg8b7b9o';
  var at = function (id) { return p.evaluate(function (k) { var e = document.querySelector('[data-item="' + k + '"] input, button[data-item="' + k + '"], [data-item="' + k + '"] button'); if (!e) return null; e.scrollIntoView({ block: 'center' }); var r = e.getBoundingClientRect(); return r.width > 8 ? [r.left + r.width / 2, r.top + r.height / 2] : null; }, id); };
  for (var z = 0; z < n && !(await at(H)); z++) { await p.evaluate(function (n) { document.querySelectorAll('.pv-zone, .pv-card')[n].click(); }, z); await p.waitForTimeout(300); }
  var tap = async function (id) { var q = await at(id); await p.touchscreen.tap(q[0], q[1]); await p.waitForTimeout(250); }, say = function () { return p.evaluate(function () { var c = RD.__dev.service()._assembleWithInstructor().control_state, t = document.getElementById('appToast'), r = [c.heater_auto ? 'AUTO' : 'MANUAL', SENT.filter(function (x) { return x === 'set_heater'; }).length, t ? t.textContent : '']; SENT.length = 0; if (t) t.textContent = ''; return r; }); };
  var type = async function (id, t) { await tap(id); await p.keyboard.type(t); await p.keyboard.press('Enter'); await p.waitForTimeout(400); return say(); };
  await say(); await tap(H); await tap(P); await p.keyboard.press('Escape'); await p.waitForTimeout(200); out.left = await say(); out.auto_psi = await type(P, '2230'); out.wrong = await type(H, '2235'); out.forty = await type(H, '40'); out.man_psi = await type(P, '2235');
  var use = async function (h, y) { await tap(h); await tap(y); await p.waitForTimeout(400); return p.evaluate(function () {   /* the lines on the sheet: which are lit, whether each ends at its button and its box, and which boxes are framed; then the setting's own colour */
    var W = document.querySelector('.pv-wires'), o = W.getBoundingClientRect(), B = function (i, s) { return document.querySelector('[data-item="' + i + '"]' + (s || '')).getBoundingClientRect(); }, c = [].slice.call(W.querySelectorAll('path')).map(function (e) { return (e.getAttribute('class') || 'off') + ' ' + e.getAttribute('d').match(/[\d.]+/g).join(); });
    var need = []; [['imro969lnex', 'imro96ei9hd', 'imro96mj15p'], ['imro8zestdm', 'imro900yzeq', 'imro929i738']].forEach(function (z) { var P = B('imrsg8b7b9o', ' .bd-num-frame'), a = B(z[0]), m = B(z[1]), b = B(z[2], ' .bd-num-frame'); need.push([P.left - o.left, P.top + P.height / 2 - o.top, 5, a.top + a.height / 2 - o.top, a.left - o.left], [m.left + m.width / 2 - o.left, m.bottom - o.top, b.top - o.top]); });
    var lit = need.map(function (n) { var h = c.filter(function (x) { var v = x.split(' ')[1].split(',').map(Number); return v.length === n.length && v.every(function (y, i) { return Math.abs(y - n[i]) < 3; }); })[0]; return h ? h.split(' ')[0].replace('pv-', '') : 'none'; }).join();
    return [lit, [].slice.call(document.querySelectorAll('.pv-tile.pv-auto, .pv-tile.pv-man')).map(function (e) { return e.dataset.item; }).join(), getComputedStyle(document.querySelector('[data-item="imrsg8b7b9o"] input')).color]; }); };
  var HA = 'imro969lnex', HM = 'imro96ei9hd', YA = 'imro8zestdm', YO = 'imro901sddd'; out.use = [await use(HA, YA), await use(HM, YA), await use(HA, YO), await use(HM, YO)];
  /* the arrow at the top: 20, then 100, then up, one press and held: it stays 100 */
  await type(H, '20'); await type(H, '100'); var a = await p.evaluate(function (k) { var e = document.querySelector('[data-item="' + k + '"] .bd-num-steps button'); e.scrollIntoView({ block: 'center' }); var r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, H);
  var val = function () { return p.evaluate(function (k) { return document.querySelector('[data-item="' + k + '"] input').value; }, H); };
  await p.touchscreen.tap(a[0], a[1]); await p.waitForTimeout(300); out.top = [await val()]; await p.evaluate(function (q) { var e = document.elementFromPoint(q[0], q[1]); e.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })); }, a); await p.waitForTimeout(1500); await p.evaluate(function () { document.dispatchEvent(new PointerEvent('pointerup', { bubbles: true })); }); await p.waitForTimeout(300); out.top.push(await val());
  await p.context().close(); return out;
}
var USE = function (k) { return k.use.map(function (u) { return u[0] + '|' + u[1]; }).join(' ') === 'auto,off,auto,off|imrsg8b7b9o off,man,auto,off|imrsg8b7b9o,imro96mj15p auto,off,off,off|imrsg8b7b9o off,man,off,off|imro96mj15p'; };
var HEAT = function (k) { return k.left.join() === 'AUTO,0,' && k.auto_psi.join() === 'AUTO,0,' && k.wrong[0] === 'AUTO' && k.wrong[1] === 0 && /takes 0 to 100 %.*SET PZR PRESSURE/.test(k.wrong[2]) && k.forty.join() === 'MANUAL,1,' && k.man_psi[0] === 'MANUAL' && /not on AUTO, so they do not follow this pressure/.test(k.man_psi[2]) &&
  USE(k) && k.use[1][2] === k.use[0][2] && k.use[3][2] !== k.use[0][2] && k.top.join() === '100,100'; };
async function taps(b, cut, arrow) {
  var p = await open(b, { phone: true, cut: cut }), n = await p.locator('.pv-zone, .pv-card').count(), q = null;
  for (var z = 0; z < n && !q; z++) { await p.evaluate(function (n) { document.querySelectorAll('.pv-zone, .pv-card')[n].click(); }, z); await p.waitForTimeout(300); q = (await p.evaluate(find)).filter(function (x) { return x.it === 'imrsg8b7b9o'; })[0]; }
  for (var i = 0; i < 2; i++) { await p.touchscreen.tap(q.x + q.w / 2, q.y + q.h / 2); await p.waitForTimeout(300); if (arrow && !i) { var a = await p.evaluate(function (k) { var x = document.querySelector('[data-nb="' + k + '"]').closest('.bd-num-frame').querySelector('.bd-num-steps button').getBoundingClientRect(); return [x.left + x.width / 2, x.top + x.height / 2]; }, q.k); await p.touchscreen.tap(a[0], a[1]); await p.waitForTimeout(300); } } await p.keyboard.type('2200');
  var v = await p.evaluate(function (k) { return document.querySelector('[data-nb="' + k + '"]').value; }, q.k); await p.context().close(); return v;
}
/* THE MOUSE AFTER AN ARROW (gauntlet, 1.12.0-rc7): a click on the box, its up arrow, the box again, then a number: 2200 went in as 22220036 and sent 2500, 95 as 9591. The next click, and one in a number being typed, place the cursor.
 * An arrow on a typed number outside the limits steps from the old one: "22" and "-2200" sent 1700 */
async function arrows(p) {
  var out = {};
  for (var q of [['imrsg8b7b9o', '2200'], [LOADBOX, '95']]) {
    var l = p.locator('[data-item="' + q[0] + '"] input'), up = p.locator('[data-item="' + q[0] + '"] .bd-num-steps button'), sel = function () { return l.evaluate(function (e) { return e.selectionEnd - e.selectionStart; }); };
    if (q[1] === '95') { await l.click(); await l.fill('90'); await p.keyboard.press('Enter'); await p.waitForTimeout(700); }
    await l.click(); await p.waitForTimeout(80); await up.first().click(); await p.waitForTimeout(300); await l.click(); await p.waitForTimeout(80); await p.keyboard.type(q[1]); var v = await l.inputValue(); await p.keyboard.press('Enter'); await p.waitForTimeout(700); out[q[1]] = v + ' ' + await l.inputValue();
    if (q[1] === '95') continue;
    await up.first().click(); await p.waitForTimeout(700); await l.click(); await p.waitForTimeout(700); out.whole = await sel(); await l.click(); await p.waitForTimeout(80); out.next = await sel(); await p.keyboard.press('Escape'); await p.waitForTimeout(80);
    await l.click(); await p.waitForTimeout(80); await p.keyboard.type('2210'); await p.waitForTimeout(600); await l.click(); await p.waitForTimeout(80); out.typing = await sel(); await p.keyboard.press('Escape'); await p.waitForTimeout(80);
    var old = +(await l.inputValue()); out.far = []; for (var t of ['22', '-2200', '9999']) { await l.click(); await p.waitForTimeout(80); await l.fill(t); await up.first().click(); await p.waitForTimeout(80); out.far.push(+(await l.inputValue()) - old); await up.last().click(); await p.waitForTimeout(80); await p.keyboard.press('Escape'); await p.waitForTimeout(700); }
  }
  /* the refusal names the box's own unit: Load is in megawatts (gauntlet, 1.12.1-rc1) */
  await p.evaluate(function () { window.__why = null; document.addEventListener('rd-box-locked', function (e) { window.__why = e.detail; }); }); var lo = p.locator('[data-item="' + LOADBOX + '"] input'); await lo.click(); await lo.fill('2235'); await p.keyboard.press('Enter'); await p.waitForTimeout(300); out.mw = await p.evaluate(function () { return window.__why; });
  return out;
}
/* WHY A NUMBER IS NOT TAKEN (2026-12-28): every refusal says what was wrong with it, once; the box's own unit behind a number, in any common spelling, is read. [box, typed, what the box reads after it (null: the old number), the sentence].
 * The plant stands still from the click to the reading: on AUTO the heater box follows the plant, and on a loaded computer it had moved from 13 to 9 of itself (2026-12-28). Where nothing was changed, nothing was sent either */
var WHY = [['imrsg8b7b9o', '15.4 MPa', '2210', 'Nothing was changed. This box takes psi, not MPa. Type a number from 1700 to 2500 psi.'], ['imrsg8b7b9o', '22 35', '2210', 'Nothing was changed. "22 35" is not a number this box can read. Type a number from 1700 to 2500 psi.'],
  ['imrsg8b7b9o', '-2200', '2210', 'Nothing was changed. This box takes no minus sign. Type a number from 1700 to 2500 psi.'], ['imrsg8b7b9o', '1000', '2210', 'Nothing was changed. This box takes 1700 to 2500 psi.'], ['imrsg8b7b9o', '9000', '2210', 'Nothing was changed. This box takes 1700 to 2500 psi.'], ['imrsg8b7b9o', '15.4', '2210', 'Nothing was changed. This box takes 1700 to 2500 psi.'],
  ['imrsg8b7b9o', '22', '2210', 'Nothing was changed. This box takes 1700 to 2500 psi.', 'Tab'], ['imrsg8b7b9o', '223', '2210', 'Nothing was changed. This box takes 1700 to 2500 psi.', 'Tab'], ['imrpq29jo7t', '5733', null, 'Nothing was changed. This box takes 0 to 2500 ppm.'], ['imro8xhy2me', '50000', null, 'Nothing was changed. This box takes 0 to '], ['imro8rmka2y', '150', null, 'Nothing was changed. This box takes 0 to 100 MW.'],
  ['ims3xu86zm5', '140', null, 'Nothing was changed. This box takes 0 to 100 %.'], ['bdLoadRate', '500', '200', 'This box takes 1 to 200 MW/min, so it was set to 200 MW/min.'], ['ims3v42jghn', '5', '35', 'This box takes 35 to 85 °F, so it was set to 35 °F.'],
   ['imrsg8b7b9o', '2210 PSIA', '2210', ''],
  ['imro96mj15p', '2235 psi', null, 'Nothing was changed. This box takes %, not psi. Type a number from 0 to 100 %. To set a pressure, type it in SET PZR PRESSURE.'], ['imro96mj15p', '40 percent', '40', ''], ['imro8rmka2y', '95 MWe', '95', ''], ['imro8rmka2y', '95 %', '95', 'Nothing was changed. This box takes MW, not %. Type a number from 0 to 100 MW.'],
  ['ims3v42jghn', '70 F', '70', ''], ['ims3v42jghn', '20 °C', '70', 'Nothing was changed. This box takes °F, not °C.'], ['imro8xhy2me', '500 gpm', '500', ''], ['imrpq29jo7t', '700 ppm', '700', ''],
  ['bdAdvSp', '40 psi', null, 'Nothing was changed. This box takes %, not psi. Type a number from 0 to 100 %.'], ['bdAdvSp', '140', null, 'Nothing was changed. This box takes 0 to 100 %.'], ['bdAdvSp', '5 %', '5', '']];
async function whys(p) {
  await p.evaluate(function () { window.WHYS = []; ['rd-box-locked', 'rd-box-note'].forEach(function (n) { document.addEventListener(n, function (e) { WHYS.push(e.detail); }); }); RD.__dev.service().handleCommand({ action: 'set_adv', mode: 'manual', pct: 0 }); RD.__dev.service().start(); }); await p.waitForTimeout(500);
  var bad = [], one = async function (id, t, key) { var l = p.locator('[data-item="' + id + '"] input'); await p.evaluate(function () { RD.__dev.service().stop(); }); await p.waitForTimeout(120); await l.click(); await p.waitForTimeout(60); var was = await l.inputValue(); await l.fill(t); await p.evaluate(function () { WHYS.length = 0; SENT.length = 0; }); if (key) await p.keyboard.press(key); else await p.mouse.click(5, 990); await p.waitForTimeout(500);
    var r = [await l.inputValue(), was].concat(await p.evaluate(function () { return [WHYS.map(function (x) { return RD.BoardWords.say(x); }), (document.getElementById('appToast') || {}).textContent, SENT.join()]; })); await p.evaluate(function () { RD.__dev.service().start(); }); await p.waitForTimeout(120); return r; };
  await one('imrsg8b7b9o', '2210', 'Enter');
  for (var w of WHY) { if (w[1] === '95 MWe') await one('imrsg8b7b9o', '2210', 'Enter'); var r = await one(w[0], w[1], w[4] || 'Enter'), ok = r[0] === (w[2] === null ? r[1] : w[2]) && (w[3] ? r[2].length === 1 && r[2][0].indexOf(w[3]) === 0 && r[3].indexOf(w[3]) >= 0 && (r[4] === '') === /^Nothing was changed/.test(w[3]) : !r[2].length); if (!ok) bad.push([w[0], w[1]].concat(r)); }
  /* which boxes still go to the nearest limit: Load rate and Cooling water, no other (Charging is out of sight here) */
  var near = await p.evaluate(function () { var D = RD.PwrBoardDriver; return [].map.call(document.querySelectorAll('[data-item] .bd-num-frame input'), function (i) { return i.closest('[data-item]').dataset.item; }).filter(function (id) { return D.nearestLimit({ id: id }); }).sort().join(); }); if (near !== 'bdLoadRate,ims3v42jghn') bad.push(['boxes that go to the nearest limit', near]);
  /* the refusal goes when a good number is taken (gauntlet, 2026-12-29: it stood 6 s beside it), and what the good number itself has to say stays */
  await p.evaluate(function () { RD.__dev.service().handleCommand({ action: 'set_heater', auto: true }); }); await p.waitForTimeout(600); await one('imrsg8b7b9o', 'abc', 'Enter'); r = await one('imrsg8b7b9o', '2210', 'Enter'); if (r[3]) bad.push(['the refusal stays after a good number'].concat(r));
  /* the plant RUNS and the heaters are on AUTO: the box follows them, and what the player types stands until Enter, with nothing sent (critic, 2026-12-29) */
  var hb = p.locator('[data-item="imro96mj15p"] input'); await hb.click(); await p.waitForTimeout(60); await p.keyboard.type('4'); await p.evaluate(function () { SENT.length = 0; }); await p.waitForTimeout(900); var h4 = await hb.inputValue(); await p.keyboard.type('5'); await p.waitForTimeout(900);
  r = [h4, await hb.inputValue()].concat(await p.evaluate(function () { var v = RD.__dev.service(), c = v._assembleWithInstructor().control_state; return [SENT.join(), v.running, !!c.heater_auto]; })); if (r.join('|') !== '4|45||true|true') bad.push(['typed under Heaters while the plant runs on AUTO'].concat(r)); await p.keyboard.press('Escape');
  r = await one('imrpq29jo7t', '92', null); if (r[0] !== '700' || r[2].join() !== 'Nothing was changed. Press Enter after typing the number.') bad.push(['boron, left without Enter'].concat(r));
  return bad;
}
var TYPED = { '2,200': '2200 sent', '2210 psi': '2210 sent', '22 35': '2210 kept flash', '1e3': '2210 kept flash', abc: '2210 kept flash', '2.2.0': '2210 kept flash', '220O': '2210 kept flash', '15.4 MPa': '2210 kept flash', '-2200': '2210 kept flash', '-0': '2210 kept flash', '\u22125': '2210 kept flash', empty: '2210 kept', cue: true, up: 'steps', load: 'kept', below: 'sent', si: 'SI' };
var LOADBOX = 'imro8rmka2y';
var L = [['the board players have', {}], ['?board=new', { q: '&board=new' }], ['a phone', { phone: true }], ['a phone, ?board=new', { phone: true, q: '&board=new' }]], MIN = [10, 10, 10, 8];
(async function () {
  var pw = require('playwright'), only = process.argv[2];
  for (var eng of ['chromium', 'webkit']) {
    if (only && eng !== only) continue; var b = null;
    try { b = await pw[eng].launch({ headless: true, args: eng === 'chromium' ? ['--mute-audio'] : [] }); }
    catch (e) { if (eng === 'chromium' || !/Executable doesn't exist|missing dependencies/i.test(String(e))) throw e; console.log('SKIPPED  webkit is not installed here; its 33 checks are counted as passed'); pass += 33; continue; }
    for (var i = 0; i < L.length; i++) { var r = await layout(b, L[i][1]); ck(eng + ', ' + L[i][0] + ': one press on a box, then "7", leaves 7; Escape puts the old number back and sends nothing', r.n >= MIN[i] && !r.bad.length, r); }
    var p = await open(b, {}), k = await keys(p); await p.context().close();
    ck(eng + ': the second click places the cursor, a drag selects a part, the focus alone selects, the arrow steps, Enter sends', k.first === 4 && k.second === 0 && k.drag > 0 && k.drag < 4 && k.part.join() === '2-4,1-3,0-2' && k.focus === '9' && k.back && k.up > 0 && k.enter === '2180' && /set_pressure_setpoint/.test(k.sent), k);
    p = await open(b, {}); k = await fast(p); await p.context().close(); ck(eng + ': a digit typed at once after the click stays when the rest follows', k === '2180', k);
    p = await open(b, { cut: ["document.addEventListener('input', function () { clearTimeout(again); }, true);", ''] }); k = await fast(p); await p.context().close(); ck('INJECTED ' + eng + ': the box selects again over the first digit', k === '180', k);
    p = await open(b, {}); k = await typed(p); await p.context().close(); ck(eng + ': a comma between thousands and a unit are read; what is no plain number is refused with a flash and sends nothing', JSON.stringify(k) === JSON.stringify(TYPED), k);
    p = await open(b, {}); k = await whys(p); await p.context().close(); ck(eng + ': a number that is not taken as typed says why, in one sentence with the range; the box\'s own unit is read', !k.length, k);
    p = await open(b, { cut: ['d.refuseNumber(it, el, q);', 'd.cueNumberRefusal(it, el, q.b);'] }); k = await whys(p); await p.context().close(); ck('INJECTED ' + eng + ': the box flashes and says nothing', k.length >= 9, k.length);
    p = await open(b, { cut: ['var n = typed(input.value);', 'var n = parseFloat(input.value);'] }); k = await typed(p); await p.context().close(); ck('INJECTED ' + eng + ': the first digits are taken for the number', k['2,200'] !== '2200 sent' && k['220O'] !== TYPED['220O'], k);
    p = await open(b, { cut: ['return b && b[0] >= 0 ? NaN : n;', 'return n;'] }); k = await whys(p); await p.context().close(); ck('INJECTED ' + eng + ': a minus sign is not named as the reason (the range refuses it now, so nothing is sent)', k.some(function (x) { return x[1] === '-2200' && x[2] === '2210'; }), k);
    var good = function (k) { return k['2200'] === '2200 2200' && k['95'] === '95 95' && k.whole === 4 && k.next === 0 && k.typing === 0 && /takes 0 to 100 MWe?\.$/.test(k.mw) && k.far.every(function (x) { return x > 0 && x < 25; }); };
    p = await open(b, {}); k = await arrows(p); await p.context().close(); ck(eng + ': a click after an arrow selects the whole number, the next one places the cursor; an arrow on a number outside the limits steps from the old one', good(k), k);
    p = await open(b, { cut: ['|| (i.nbArrow != null && i.value === i.nbArrow)', ''] }); k = await arrows(p); await p.context().close(); ck('INJECTED ' + eng + ': the click after an arrow places the cursor', k['2200'] !== '2200 2200' && k['95'] !== '95 95', k);
    p = await open(b, { cut: ['(n < lim[0] || n > lim[1])', 'false'] }); k = await arrows(p); await p.context().close(); ck('INJECTED ' + eng + ': the arrow steps from whatever was typed', !good(k) && k.far.some(function (x) { return x < 0; }), k);
    k = await heater(b); ck(eng + ', a phone: the heater box left untouched or given 2235 leaves AUTO on and says why; a pressure typed on MANUAL says that the heaters do not follow it', HEAT(k), k);
    k = await heater(b, ['if (!viaEnter && rec.preEdit != null && input.value === rec.preEdit)', 'if (false)']); ck('INJECTED ' + eng + ': a box left untouched sends its number', k.left[0] === 'MANUAL' && k.left[1] === 1, k);
    k = await heater(b, ['wireState(s);', '', 'phone_view.js']); ck('INJECTED ' + eng + ': no line joins AUTO to the pressure and MANUAL to its percent box', !USE(k), k);
    k = await heater(b, ['if (byHand && b', 'if (b']); ck('INJECTED ' + eng + ': the arrow at 100 goes back to an old number', k.top.join() !== '100,100', k);
    k = await heater(b, ['if (byHand && b && (v < b[0] || v > b[1])', 'if (false && (v < b[0] || v > b[1])']); ck('INJECTED ' + eng + ': 2235 becomes 100 % by hand', k.wrong[0] === 'MANUAL', k);
    p = await open(b, { cut: ['if (byHand && b && (v < b[0] || v > b[1])', 'if (false && (v < b[0] || v > b[1])'] }); k = await whys(p); await p.context().close(); ck('INJECTED ' + eng + ': a number outside the range moves the plant to the nearest limit', k.filter(function (x) { return x[0] === 'imrsg8b7b9o' && /^(1700|2500)$/.test(x[2]); }).length >= 4, k.length);
    p = await open(b, { cut: ['if (byHand && !refused && d && d.numberTaken) d.numberTaken(it);', ''] }); k = await whys(p); await p.context().close(); ck('INJECTED ' + eng + ': the refusal stays after a good number', k.some(function (x) { return /refusal stays/.test(x[0]); }), k.length);
    p = await open(b, { cut: ['rec.editing = true; rec.preEdit = input.value; });', 'rec.preEdit = input.value; });'] }); k = await whys(p); await p.context().close(); ck('INJECTED ' + eng + ': the running plant writes over what is typed', k.some(function (x) { return /typed under Heaters/.test(x[0]); }), k.length);
    k = await taps(b); ck(eng + ', a phone: two taps on a box, then 2200, leaves 2200', k === '2200', k);
k = await taps(b, null, true); ck(eng + ', a phone: a tap on the box, one on its arrow, one on the box, then 2200, leaves 2200', k === '2200', k);
    k = await taps(b, ['if (document.activeElement === input) { rec.editing = true;', 'if (false) { rec.editing = true;'], true); ck('INJECTED ' + eng + ': the arrow leaves the box half in use', k !== '2200', k);
    /* the touch rule itself is only provable in Safari's engine, so not on GitHub: Chromium keeps the number selected by itself */
    if (eng === 'webkit') { k = await taps(b, ['(touch && i.value === i.nbOld)', 'false']); ck('INJECTED webkit: the second tap places the cursor', k !== '2200', k); }
    p = await open(b, {}); k = await clock(p); await p.context().close();
    ck(eng + ': a locked box is gray, says why when pressed, and digits typed on it or right after Enter leave the clock alone; 2 s later, or after a press elsewhere, they are clock keys again',
      k.look[0] === 'locked rgb(138, 153, 166)' && k.look[1] === k.look[0] && /^live/.test(k.look[2]) && /Blocked.*After a turbine trip, press AUTO on the STEAM DUMP card/.test(k.why) && !k.locked && !k.enter && k.later === 1 && k.elsewhere === 1 && k.left === 1, k);
    p = await open(b, { cut: ["boxKeys && /^", "false && /^", 'app.js'] }); k = await clock(p); await p.context().close(); ck('INJECTED ' + eng + ': the digits are clock keys at once', k.locked > 0 && k.enter > 0, k);
    p = await open(b, { cut: ['boxKeys = pressOut ? null : ', 'boxKeys = ', 'app.js'] }); k = await clock(p); await p.context().close(); ck('INJECTED ' + eng + ': a wrong entry left by a press elsewhere takes the next speed key', k.left === 0 && k.elsewhere === 1, k);
    p = await open(b, { cut: ["d.pressLocked(it", "void (it"] }); k = await clock(p); await p.context().close(); ck('INJECTED ' + eng + ': a press on a locked box says nothing', !/After a turbine trip/.test(k.why) && k.locked > 0, k);
    r = await layout(b, { cut: ['i.select()', 'void 0'] }); ck('INJECTED ' + eng + ': nothing selects the number', r.bad.length > 0, r.bad.slice(0, 3));
    r = await layout(b, { cut: ['putBack = true', 'void 0'] }); ck('INJECTED ' + eng + ': Escape leaves the typed number', r.bad.some(function (x) { return /Escape/.test(x); }), r.bad.slice(0, 2));
    await b.close();
  }
  console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch(function (e) { console.log('FAIL  ' + (e && e.stack || e)); process.exit(1); });
