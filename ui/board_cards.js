/* RD.BoardCards: a prototype of a calmer desktop board (owner, 2026-12-24: "a new desktop board with hidden controls for the less used
 * controls ... each component or cluster of components will sit on a card. You click on the card and the controls slide out or appear in
 * a control panel"). ?board=cards: one control panel at a fixed place. ?board=cards-b: the controls slide out beside the part.
 * Without the parameter nothing here runs.
 *
 * It draws no control and decides no rule: after the board's own mount it MOVES the finished tiles into groups, as the phone does
 * (ui/phone_view.js). Presses, colours, disabled states and confirm presses are the board's own. The machines and pipes stay where the
 * board has them. A control that no group names lands in "Other controls" on the reactor's card. */
(function () {
  'use strict';
  var RD = window.RD = window.RD || {};
  var which = (/[?&]board=(cards-b|cards)(?=&|$)/.exec(location.search || '') || [])[1] || null, B = which === 'cards-b';
  var TOP = -6, Y0 = 118, Y1 = 790, X1 = 1452, PANEL = { x: 1464, y: Y0, w: 300, h: Y1 - Y0 };
  var BOUNDS = { x: 518, y: TOP - 8, w: (B ? 1600 : 1776) - 518, h: Y1 - TOP + 18 }, GW = (BOUNDS.w - 24 + 5) / 6;   // GW: one gauge and its gap
  var GAUGES = ['imrzl4b7g9m', 'ims2immk7ks', 'ims2immxl2s', 'ims2immsvn6', 'ims2immon9z', 'ims2imn1nny'];

  /* a row: [label, ids, how]. Readings stand right of their label; keys fill the row under it; 'box' = a number box right of its label;
   * 'head' = a machine's name with its main reading. */
  var CARDS = {   // always open: x, y, w, h, rows
    rods: [530, Y0, 248, 192, [['Control rods', ['imrpk4pjcpd'], 'head'], ['', ['imrqr8ecji6'], 'scram'], ['', ['imrpk6qzjq8', 'imrpk79mwng'], 'big'], ['Speed', ['imrpk8169ds', 'imrpk8grvcz', 'imrpk8kjsjs'], 'keys']]],
    boron: [1056, 604, 192, 100, [['Boron', ['ims3wy5oym4'], 'head'], ['In the coolant', ['ims2jva1ff5']], ['', ['imrqp6avzkw', 'imrpq29jo7t'], 'pair']]],
    load: [1258, 604, 194, 100, [['Turbine load', [], 'head'], ['Output', ['imrppeh5hkb'], 'main'], ['Load', ['imro8rmka2y'], 'box']]]
  };
  /* A group: title, card [x, y, w, h], readings of the closed card, machines. A machine: name, [state keys], [its drawings], rows of its part of the
   * panel. The groups are the owner's (2026-12-25: "combine cards ... something like primary, secondary and tertiary ... one more if needed maybe for
   * primary inventory control"). The turbine and condenser are secondary systems, so their card says what they are. "Reactor startup" is a fifth: its
   * 14 controls and readings are used at a startup, and Primary with them would not fit without scrolling. */
  var WITH = { Pressurizer: ['Heaters', 'Spray'], Charging: ['Letdown'] };   // one drawing, more than one set of controls
  var AUTO = { AUTO: 'AUTO', MANUAL: 'By hand', MAN: 'By hand', OFF: 'Off', STOP: 'Off', START: 'Running', CLOSE: 'Shut', OPEN: 'Open', SHUT: 'Shut', ON: 'Running', ALIGN: 'Running', ISOLATE: 'Off', LATCH: 'Running', TRIP: 'Tripped', UNLOAD: 'Unloaded' };
  var PARTS = {
    reactor: { title: 'Reactor startup', card: [530, 316, 248, 48], line: 1, reads: [['Startup rate', 'imro6qsncb9']], parts: [
      ['Shutdown rods', [], [], [['Shutdown rods', ['imrpnzfsfcx'], 'head'], ['', ['imrpnyaxsb3', 'imrpnyf37ju']], ['Rod drive power', ['bdRodMg'], 'side']]],
      ['Neutron level', [], [], [['Startup rate', ['imro6qsncb9'], 'head'], ['Source range', ['imro6qutiht']], ['Intermediate range', ['imro6rctcgm']], ['', ['bdOneOverM']]]],
      ['Core', [], [], [['Core temperature rise', ['imro6qpci2d'], 'head'], ['Coolant against program', ['bdTrefDev']]]],
      ['Trips', [], [], [['Margin to trip', ['bdDtMargin'], 'head'], ['', ['imrsk4xz2dm']]]]] },
    primary: { title: 'Primary', card: [786, Y0, 180, 66], reads: [['Coolant flow', 'imsgteavgid'], ['Heaters', 'ims5gprvl7n']], parts: [
      ['Coolant pump', ['imrsjy1m9g', 'imrsjy59pnu'], [[926, 560, 90, 60]], [['Reactor coolant pump', ['imsgteavgid'], 'head'], ['', ['imrsjy1m9g', 'imrsjy59pnu']], ['Seal injection', ['bdSealInjection']]]],
      ['Pressurizer', [], [[795, 193, 108, 231]], [['Pressurizer', [], 'head'], ['Water temperature', ['ims5gq44zgr']], ['Pressure setting', ['imrsg8b7b9o'], 'box']]],
      ['Heaters', ['imro969lnex', 'imro96ei9hd', 'imro96h8lip'], [], [['Heaters', ['ims5gprvl7n'], 'head'], ['', ['imro969lnex', 'imro96ei9hd', 'imro96h8lip']], ['Power by hand', ['imro96mj15p'], 'box']]],
      ['Spray', ['imro8zestdm', 'imro900yzeq', 'imro901sddd'], [], [['Spray', ['imsgt6qmdgx'], 'head'], ['', ['imro8zestdm', 'imro900yzeq', 'imro901sddd']], ['Spray by hand', ['imro929i738'], 'box']]],
      ['Relief valves', [], [[810, 185, 145, 72]], [['Relief valves', [], 'head'], ['Relief valve (PORV)', ['ims2jf7fv7m', 'bdVlvPorv'], 'side'], ['Block valve', ['bdVlvBlock'], 'side', 'imrppb3kuav'], ['Safety valves', ['bdSafetyStatus']], ['Pipe after the valves', ['imrsgch20pv']], ['Relief tank', ['bdPrtPress']]]]] },
    secondary: { title: 'Secondary', card: [974, Y0, 220, 66], reads: [['Feed flow', 'imrsgkz4lq0'], ['Steam flow', 'ims3wm0d0bu']], parts: [
      ['Main feed', ['imrsgjmrjfg', 'imrsgjuh7l0', 'imrsgjwq1q0'], [[1207, 440, 140, 156]], [['Main feed', ['imrsgkz4lq0'], 'head'], ['', ['imrsgjmrjfg', 'imrsgjuh7l0', 'imrsgjwq1q0']], ['', ['bdMfwRestore', 'imro8xhy2me'], 'pair'], ['State', ['ims89lnqmip']], ['Condensate polisher', ['imrqrouhrdr']]]],
      ['Auxiliary feed', ['imrmssr9ihq', 'imrmssoa137'], [[1092, 485, 110, 70], [1120, 425, 40, 40]], [['Auxiliary feed', ['imrmstovyli'], 'head'], ['', ['imrmssr9ihq', 'imrmssoa137']], ['State', ['ims3xw3vue6']], ['Pump pressure', ['imrmsu1bl4r']], ['Valve', ['bdVlvAfw'], 'side', 'imrpp2g2m8k']]],
      ['Steam generator', [], [[966, 245, 138, 324]], [['Steam generator', ['imrr1gwi93j'], 'head'], ['Steam flow', ['ims3wm0d0bu']]]],
      ['Main steam valve', [], [[1112, 198, 62, 78]], [['Main steam valve', ['bdVlvMsiv'], 'head', 'imrpp99kx2y']]],
      ['Steam dump', ['imrppqg6mcc', 'imrppquqg16', 'imrppqxggbj'], [[1158, 276, 62, 40], [1174, 252, 46, 24]], [['Steam dump to condenser', ['imsgunuyvon'], 'head'], ['', ['imrppqg6mcc', 'imrppquqg16', 'imrppqxggbj']], ['Works from', ['imrppq5r7kw']], ['Setting', ['ims31tq7mgc'], 'box']]],
      ['Steam to air', ['bdAdvAuto', 'bdAdvMan', 'bdAdvClose'], [[1068, 183, 44, 36]], [['Steam to air', ['bdAdvPct'], 'head'], ['', ['bdAdvAuto', 'bdAdvMan', 'bdAdvClose']], ['Setting', ['bdAdvSp'], 'box']]]] },
    turbine: { title: 'Turbine and condenser', card: [1202, Y0, 250, 66], reads: [['Turbine speed', 'bdTurbRpm'], ['Condenser vacuum', 'ims3xp168iy']], parts: [
      ['Turbine', ['imro8ktzs3u', 'imro8lddxi', 'imro8len0oi'], [[1220, 200, 230, 95]], [['Turbine', ['bdTurbRpm'], 'head'], ['', ['imro8ktzs3u', 'imro8lddxi', 'imro8len0oi']], ['Load rate', ['bdLoadRate'], 'box'], ['Governor valve', ['imrppej8ulo']], ['Steam to the turbine', ['imsgupfprkp']]]],
      ['Condenser', [], [[1193, 325, 168, 107], [1365, 290, 90, 145]], [['Condenser vacuum', ['ims3xp168iy'], 'head'], ['Cooling water', ['ims3v42jghn'], 'box']]]] },
    inventory: { title: 'Primary inventory', card: [1056, 711, 396, 79], two: 1, reads: [['Charging', 'imsgti1p0rm'], ['Safety injection', 'ims3w1cb6jc'], ['Cooldown system', '=rhr'], ['Containment', 'bdCtmtPress']], parts: [
      ['Charging', ['imrmtg3r8ez', 'imrprbi6ui1', 'imrqn630s3b'], [[835, 680, 205, 105], [858, 596, 48, 48]], [['Charging', ['imsgti1p0rm'], 'head'], ['', ['imrmtg3r8ez', 'imrprbi6ui1', 'imrqn630s3b']], ['Flow by hand', ['imrpq48hn3t'], 'box']]],
      ['Letdown', ['imrmtimyxef', 'imrmtin8wm3'], [], [['Letdown', ['imsgti0gnpf'], 'head'], ['', ['imrmtimyxef', 'imrmtin8wm3']], ['State', ['bdLetdownStatus']]]],
      ['Safety injection', ['imrle1mc0lk', 'imrldymb837', 'imrldz0wqds'], [[735, 655, 90, 130], [763, 594, 48, 50]], [['Safety injection', ['ims3w1cb6jc'], 'head'], ['', ['imrle1mc0lk', 'imrldymb837', 'imrldz0wqds']], ['State', ['ims3w61jjbi']], ['Pump pressure', ['ims3w1lj7n6']]]],
      ['Accumulator', [], [[664, 716, 66, 70], [700, 612, 40, 40]], [['Accumulator', ['imrppyp0wfo'], 'head'], ['State', ['imrppztrng1']], ['Water left', ['imrpq0n2ujv']], ['Valve', ['bdVlvAccum'], 'side', 'imrppxt2aqd']]],
      ['Cooldown system', ['ims3wg27iif', 'ims3xfeye1q'], [], [['Cooldown system (RHR)', [], 'head'], ['', ['ims3wg27iif', 'ims3xfeye1q']], ['Through the cooler', ['ims3xu86zm5'], 'box'], ['Cooldown rate', ['bdRhrCooldownRate']]]],
      ['Containment', [], [], [['Containment', ['bdCtmtPress'], 'head']]]] }
  };
  var SHOW = ['imrr4fnxhlc', 'imrr4g29a7c', 'imsgt98wjjc', 'bdSgPress'];   // the readings that stay on the drawing
  /* which group an alarm belongs to when none of its readings shows the instrument (ids as in ui/phone_view.js PLACE) */
  var PLACE = { rcp_trip: 'primary', rcp_cavitation: 'primary', pzr_heaters_shed: 'primary', pzr_level_low: 'primary', pzr_level_dev_low: 'primary', pzr_level_dev_high: 'primary', ctmt_h2_hi: 'inventory', ctmt_h2_burn: 'inventory',
    prt_temp_hi: 'primary', otdt_approach: 'reactor', opdt_approach: 'reactor', sr_high_flux: 'reactor', hi_flux_shutdown: 'reactor', msiv_closed: 'secondary', rhr_not_aligned: 'inventory', hpi_active: 'inventory', accum_aligned: 'inventory',
    turbine_trip: 'turbine', load_imbalance: 'secondary', hotwell_lvl_lo: 'turbine', hotwell_lvl_hi: 'turbine', cst_lvl_lo: 'secondary' };
  var GHOME = { ims2immsvn6: 'primary', ims2immon9z: 'primary', ims2imn1nny: 'secondary' }, PRIO = { critical: 3, warning: 2, caution: 1 };

  var on = false, ctx = null, by = {}, homeOf = {}, el = null, open = null, mark = null, deps = {};
  function drv() { return RD.PwrBoardDriver; }
  function mk(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }
  function tile(id) { return document.querySelector('.pwr-board-stage [data-item="' + id + '"]'); }
  function at(e, x, y, w, h) { e.style.left = x + 'px'; e.style.top = y + 'px'; if (w) e.style.width = w + 'px'; if (h) e.style.height = h + 'px'; return e; }
  function put(e, t) { if (e.textContent !== t) e.textContent = t; }

  function prepare(c, main) {
    on = !!which && main && !(RD.PhoneView && RD.PhoneView.active()); open = null; mark = null; el = null; deps = {};
    document.documentElement.classList.toggle('cc-on', on);
    if (on) { ctx = c; c.bounds = BOUNDS; }
  }
  function rows(list, host, id) {
    list.forEach(function (r) {
      var kind = r[2] || '', row = mk('div', 'cc-row' + (kind ? ' cc-' + kind : ''));
      if (r[0]) row.appendChild(mk(kind === 'head' ? 'b' : 'span', kind === 'head' ? 'cc-title' : 'cc-lab', r[0]));
      var cells = mk('div', 'cc-cells'), reads = true; if (r[3]) { var w = cells.appendChild(mk('span', 'cc-word')); el.valves.push([r[3], w]); }
      r[1].forEach(function (i) { var t = tile(i); if (!t) return; homeOf[i] = id; t.classList.add('cc-tile'); if (!/bd-value|bd-readout/.test(t.className)) reads = false; cells.appendChild(t); });
      if (reads) row.classList.add('cc-read'); else if (!kind && r[0]) row.classList.add('cc-keys');
      row.appendChild(cells); host.appendChild(row);
    });
  }
  function mounted() {
    if (!on) return;
    var stage = document.querySelector('.pwr-board-stage'), doc = window.RD_PWR_BOARD_DOC, keep = {};
    stage.classList.add('cc', B ? 'cc-b' : 'cc-a');
    by = {}; homeOf = {}; doc.items.forEach(function (i) { by[i.id] = i; if (i.kind === 'component') keep[i.id] = 1; });
    el = { stage: stage, parts: {}, bodies: {}, valves: [] };
    ['imrmsjta95r', 'ims3vqox0fc', 'imrppx5n1ay', 'ims2k81zwi8', 'imrqrnclhn', 'imrsi2svtgn'].concat(SHOW).forEach(function (i) { keep[i] = 1; });   // the tanks and machines the board draws as boxes
    put(tile('ims2k81zwi8').querySelector('.bd-box-title'), 'Auxiliary feed');
    put(tile('imrppx5n1ay').querySelector('.bd-box-title'), 'Accumulator');
    GAUGES.forEach(function (g, i) { var t = tile(g), k = (GW - 5) / 220; t.style.transformOrigin = '0 0'; t.style.transform = 'scale(' + k.toFixed(4) + ')'; t.style.top = (TOP + 114 * (1 - k)) + 'px'; t.style.left = (530 + i * GW) + 'px'; });
    Object.keys(CARDS).forEach(function (k) { var c = CARDS[k], e = at(mk('div', 'cc-card cc-fixed cc-k-' + k), c[0], c[1], c[2], c[3]); rows(c[4], e, k); stage.appendChild(e); });
    /* the drawings open their part's controls; the card is the control a keyboard reaches */
    Object.keys(PARTS).forEach(function (k) {
      var p = PARTS[k], c = p.card, body = mk('div', 'cc-body'); el.bodies[k] = body;
      p.parts.forEach(function (m) {
        var sec = mk('section', 'cc-sec'); sec.setAttribute('data-sec', m[0]); rows(m[3], sec, k); body.appendChild(sec);
        m[2].forEach(function (a) { var z = at(mk('div', 'cc-zone'), a[0], a[1], a[2], a[3]); z.setAttribute('data-zone', k); z.title = m[0]; z.addEventListener('click', function () { if (open === k && mark === m[0]) show(null); else show(k, m[0]); }); stage.appendChild(z); });
      });
      var b = at(mk('button', 'cc-card cc-part'), c[0], c[1], c[2], c[3]); if (p.line) b.classList.add('cc-slim'); if (p.two) b.classList.add('cc-two'); b.type = 'button'; b.setAttribute('data-cc', k); b.setAttribute('aria-expanded', 'false');
      var hd = mk('span', 'cc-head'); hd.appendChild(mk('b', 'cc-title', p.title)); var st = hd.appendChild(mk('span', 'cc-state')); b.appendChild(hd);
      var ls = b.appendChild(mk('span', 'cc-lines')), rs = p.reads.map(function (q) { var l = mk('span', 'cc-line'); l.appendChild(mk('span', 'cc-lab', q[0])); var v = l.appendChild(mk('span', 'cc-val')); ls.appendChild(l); return { id: q[1], v: v, l: l }; });
      var nt = (p.two ? ls : b).appendChild(mk('span', 'cc-note')); b.addEventListener('click', function () { toggle(k); });
      stage.appendChild(b); el.parts[k] = { b: b, st: st, rs: rs, nt: nt };
    });
    var ids = {}, d = drv(); d.pressableIds().concat(d.actionableIds()).forEach(function (i) { ids[i] = 1; });
    doc.items.forEach(function (i) { if (/button|number|scram/.test(i.kind)) ids[i.id] = 1; });
    var left = Object.keys(ids).filter(function (i) { return !homeOf[i] && tile(i) && by[i] && by[i].kind !== 'component' && getComputedStyle(tile(i)).display !== 'none'; }); el.left = left;
    if (left.length) rows([['Other controls', left, 'keys']], el.bodies.reactor, 'reactor');
    [].forEach.call(stage.querySelectorAll(':scope > .bd-tile'), function (t) { if (!keep[t.getAttribute('data-item')]) t.classList.add('cc-gone'); });
    /* the panel */
    var pn = el.panel = mk('div', 'cc-panel'), hd = mk('div', 'cc-phead'); el.ptitle = hd.appendChild(mk('b', 'cc-title')); el.x = hd.appendChild(mk('button', 'cc-close', 'Close')); el.x.type = 'button'; el.x.addEventListener('click', function () { show(null); });
    pn.appendChild(hd); el.slot = pn.appendChild(mk('div', 'cc-slot')); if (!B) at(pn, PANEL.x, PANEL.y, PANEL.w, PANEL.h);
    el.idle = mk('div', 'cc-idle'); el.idle.innerHTML = '<p>Click a card or a part of the plant. Its controls appear here.</p><ul><li class="g">Running, as it should</li><li class="w">Off, as it should be</li><li class="y">Unusual</li><li class="r">Needs action</li></ul>';
    /* closed bodies stay in the page: the board keeps painting their tiles */
    el.store = mk('div', 'cc-store'); Object.keys(el.bodies).forEach(function (k) { el.store.appendChild(el.bodies[k]); }); stage.appendChild(el.store); stage.appendChild(pn);
    ctx.popHost = el.slot; show(null);   // the trip-block list opens in the panel
  }
  function toggle(k) { show(open === k && !mark ? null : k); }
  function show(k, m) {
    if (RD.PwrBoard && RD.PwrBoard.releaseHeld) RD.PwrBoard.releaseHeld();
    if (open) { el.store.appendChild(el.bodies[open]); el.parts[open].b.classList.remove('cc-open'); el.parts[open].b.setAttribute('aria-expanded', 'false'); }
    open = k; mark = m || null; el.idle.remove(); el.panel.classList.toggle('on', !!k); el.x.hidden = !k;
    [].forEach.call(el.stage.querySelectorAll('.cc-sec'), function (x) { x.classList.toggle('cc-mark', !!mark && (x.getAttribute('data-sec') === mark || (WITH[mark] || []).indexOf(x.getAttribute('data-sec')) >= 0)); });
    put(el.ptitle, k ? PARTS[k].title : 'Controls');
    if (!k) { if (!B) el.slot.appendChild(el.idle); return; }
    el.slot.appendChild(el.bodies[k]); el.parts[k].b.classList.add('cc-open'); el.parts[k].b.setAttribute('aria-expanded', 'true');
    if (B) beside(k);
  }
  /* B: next to the part, never over it or its card: right of it, left of it, else where it covers least */
  function beside(k) {
    var p = PARTS[k], w = 300, boxes = []; p.parts.forEach(function (m) { boxes = boxes.concat(m[2]); }); boxes.push(p.card); var pn = el.panel; at(pn, 0, 0, w); pn.style.height = '';
    var h = pn.offsetHeight, best = null;
    boxes.forEach(function (a) { [a[0] + a[2] + 10, a[0] - w - 10].forEach(function (x) { [a[1], a[1] + a[3] - h, Y1 - h, Y0].forEach(function (y) {
      y = Math.max(Y0, Math.min(Y1 - h, y)); if (x < 526 || x + w > BOUNDS.x + BOUNDS.w - 8) return;
      var hit = 0; boxes.forEach(function (q) { var ox = Math.min(x + w, q[0] + q[2]) - Math.max(x, q[0]), oy = Math.min(y + h, q[1] + q[3]) - Math.max(y, q[1]); if (ox > 0 && oy > 0) hit += ox * oy; });
      Object.keys(CARDS).forEach(function (c) { c = CARDS[c]; var ox = Math.min(x + w, c[0] + c[2]) - Math.max(x, c[0]), oy = Math.min(y + h, c[1] + c[3]) - Math.max(y, c[1]); if (ox > 0 && oy > 0) hit += ox * oy * 3; });   // what is always on screen stays in sight
      var cx = p.card[0] + p.card[2] / 2, far = Math.abs(x + w / 2 - cx) + Math.abs(y - p.card[1]), s = hit * 10 + far; if (!best || s < best.s) best = { s: s, x: x, y: y, hit: hit };
    }); }); });
    at(pn, best.x, best.y, w); pn.style.setProperty('--from', best.x > p.card[0] ? '-26px' : '26px'); pn.classList.remove('cc-in'); void pn.offsetWidth; pn.classList.add('cc-in'); el.hit = best.hit;
  }

  function valve(id, s) { var o = drv().compProps({ id: id }, s), f = o && o.openFrac; return f == null ? '' : f >= 0.98 ? 'Open' : f <= 0.02 ? 'Shut' : Math.round(f * 100) + ' %'; }
  function reading(id, s) {
    if (id === '=rhr') return { text: drv().buttonActive({ id: 'ims3wg27iif' }, s) ? ((s.instruments || {}).rhr_running === false ? 'No flow' : 'Running') : 'Off' };
    var it = by[id], v = drv().valueFor(it, s); if (v == null) return { text: '\u2014' }; if (typeof v !== 'object') v = { text: String(v) };
    var u = v.unit == null ? it.unit || '' : v.unit, n = String(v.text).trim(); if (id === 'bdDtMargin') n = n.replace(/^.*MGN\s*/, '').replace(/^.*?(-?[\d.]+)$/, '$1'); if (id === 'imsgunuyvon') u = '%';
    return { text: n + (u ? ' ' + String(u).trim() : ''), color: null };
  }
  function alarms(s) {
    var P = ctx.protection && ctx.protection(), rowsOf = {}, out = {}; ((P && P.alarms) || []).forEach(function (a) { rowsOf[a.id] = a; });
    (s.alarms || []).forEach(function (a) {
      var p = a.state !== 'clear' && PRIO[a.priority], w = rowsOf[a.id]; if (!p || (w && w.instrument === 'tavg_rate')) return;   // a rate alarm names no one part
      var hs = PLACE[a.id] ? [PLACE[a.id]] : [];
      if (!hs.length && w) { var k = w.instrument, ids = deps[k] || drv().readoutDeps(k, s); if (ids.length) deps[k] = ids; ids.forEach(function (i) { var h = GHOME[i] || homeOf[i]; if (PARTS[h] && hs.indexOf(h) < 0) hs.push(h); }); hs = hs.slice(0, 1); }
      hs.forEach(function (h) { if (!out[h] || out[h].p < p) out[h] = { p: p, t: a.tile_label }; });
    });
    return out;
  }
  function tick(s) {
    if (!on || !el || !s) return;
    el.valves.forEach(function (v) { put(v[1], valve(v[0], s)); });
    var A = alarms(s), RANK = { g: 0, w: 1, y: 2, r: 3 };
    Object.keys(PARTS).forEach(function (k) {
      var p = PARTS[k], e = el.parts[k], tone = '', word = '', note = '', main = null;
      p.parts.forEach(function (g) {
        g[1].forEach(function (i) { var t = tile(i), b = t && t.querySelector('.bd-btn'); if (!b || !b.classList.contains('bd-active')) return;
          var m = /bd-fit-([gwyr])/.exec(b.className), c = b.classList.contains('bd-actuated') || b.classList.contains('bd-warn') ? 'y' : m ? m[1] : 'w', x = AUTO[(b.firstChild.nodeValue || '').trim()] || b.textContent;
          if (main === null) { word = x; main = c; } if (RANK[c] >= 2 && (!note || RANK[c] > RANK[tone])) note = g[0] + ': ' + (x === 'AUTO' ? x : x.toLowerCase());
          if (!tone || RANK[c] > RANK[tone]) tone = c; });
      });
      var a = A[k]; if (a) { note = a.t; tone = a.p === 3 ? 'r' : tone === 'r' ? 'r' : 'y'; }
      put(e.st, word); var sc = 'cc-state' + (word ? ' cc-t-' + (main || 'w') : ' cc-none'); if (e.st.className !== sc) e.st.className = sc;
      e.rs.forEach(function (r, n) { put(r.v, reading(r.id, s).text); var hide = !!note && n === e.rs.length - 1 && (e.rs.length > 1); if (r.l.hidden !== hide) r.l.hidden = hide; });
      put(e.nt, note); if (e.nt.hidden === !!note) e.nt.hidden = !note;
      ['y', 'r'].forEach(function (c) { e.b.classList.toggle('cc-is-' + c, tone === c); });
    });
  }
  RD.BoardCards = { prepare: prepare, mounted: mounted, tick: tick, show: function (k) { show(k); }, state: function () { return { on: on, open: open, left: el && el.left, mark: mark, hit: el && el.hit }; } };
})();
