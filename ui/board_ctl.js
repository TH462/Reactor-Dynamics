/* RD.BoardCtl: the desktop's control panel (owner's playtest, 2026-12-26). Never on a phone, never with ?board=classic.
 *
 * "We could have the control panel be a part of the sim screen not the diagram. Being a part of the diagram makes the size odd and it would be nice to be able to resize it separate from the diagram."
 * So it is an element of the screen, #ctlCol, between diagram and walkthrough, in screen pixels, with a divider of its own (ui/diagram/board/pwr_board.js, 'c'). It carries the board's classes .pwr-board-stage and .cc, because
 * the board's own tiles stand in it: their look, rings, clicks and sounds are the same by construction. The diagram's stage comes first in the page, so whoever asks for THE stage gets the diagram.
 * ui/board_cards.js builds and fills it and asks here through pp(). Here: what stands in it, the readings of the diagram, which reading belongs to which control, and the range a walkthrough step asks for. */
(function () {
  'use strict';
  var RD = window.RD = window.RD || {}, NS = 'http://www.w3.org/2000/svg';
  /* THE LETTERS OF THE PANEL: 'plain', the diagram's own, as in the pictures the owner chose the two cards from (2026-12-27), or 'typewriter', as on the board before it. To change it, change this word. ?font=sans and ?font=mono show one or the other for a look */
  var FACE = 'plain';
  if (RD.BoardChoice && RD.BoardChoice.classic) return;
  var plain = (/[?&]font=(sans|mono)\b/.exec(location.search || '') || [0, FACE === 'plain' ? 'sans' : 'mono'])[1] === 'sans';
  var gauges = [], aims = [], col = null, stage = null, low = null, own = [];
  function mk(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }
  function put(e, t) { var n = e.firstChild; if (n && n === e.lastChild && n.nodeType === 3) { if (n.nodeValue !== t) n.nodeValue = t; } else if (e.textContent !== t) e.textContent = t; }   // the text of the node, not a new node
  function sty(e, k, x) { if (e.style[k] !== x) e.style[k] = x; }
  function fin(x) { return typeof x === 'number' && isFinite(x); }

  /* ---- what stands in it: CONTROLS (owner, 2026-12-26: "I'm wondering if we go with the full diagram and just controls on the control panel without extra indications."). A reading stands in the diagram or in the strip over it, not here;
   * the few that are here belong to one key: ΔREF to the rods, what boron and load are now to their targets, and what an automatic is doing where the lit key does not say it.
   * One line per control, name left, keys right, in the same three columns in every tab: 1 AUTO or OPEN, 2 by hand, ON, START, 3 OFF, STOP, CLOSE, TRIP. A box takes 1 and 2, a wide key 2 and 3, the rods' keys half each.
   * A row: [title, ['id@place', ..], 'q', how]. how: w the word of the automatic, f the figure it has now, s a second line of the control above it. A tile is moved (it keeps its command, state and light), '~' and '=' are copies of a reading ---- */
  var PLACE = { 1: '2 / 4', 2: '4 / 6', 3: '6 / 8', 12: '2 / 6', 23: '4 / 8', a: '2 / 5', b: '5 / 8' };
  function Q(t, k, how) { return [t, k ? k.split(' ') : [], 'q', how || {}]; }
  var pinned = [Q('Control rods', 'imrpk6qzjq8@a imrpk79mwng@b', { sec: 'Control rods', big: 1 }), Q('Rod speed', 'imrpk8169ds@1 imrpk8grvcz@2 imrpk8kjsjs@3', { sec: 'Control rods', s: 1 }), ['', ['bdTrefDev'], 'dev'], Q('Load', 'imro8rmka2y@12', { sec: 'Load', f: '~imrppeh5hkb', rate: 1 })];
  var AFW = Q('Auxiliary feed', 'imrmssr9ihq@1 imrmssoa137@3', { w: 'ims3xw3vue6' }), SIS = Q('Safety injection', 'imrle1mc0lk@1 imrldymb837@2 imrldz0wqds@3', { w: 'ims3w61jjbi' }), PORV = Q('Relief valve', 'bdVlvPorv@3'), BLOCK = Q('Block valve', 'bdVlvBlock@3'), MSIV = Q('Main steam valve', 'bdVlvMsiv@3'),
    DUMP = [Q('Steam dump', 'imrppqg6mcc@1 imrppquqg16@2 imrppqxggbj@3'), Q('Dump setting', 'ims31tq7mgc@12', { s: 1 })], AIR = Q('Steam to air', 'bdAdvAuto@1 bdAdvMan@2 bdAdvClose@3'), RCP = Q('Reactor coolant pump', 'imrsjy1m9g@2 imrsjy59pnu@3'), MG = Q('Rod drive power', 'bdRodMg@23');
  function copyOf(r) { var o = Object.assign({}, r[3]); if (o.w) o.w = '~' + o.w; return [r[0], r[1], r[2], o]; }   // the word stands in its own tab; Emergency shows a copy
  function parts(P) {
    var set = function (tab, n, list) { P[tab].parts.filter(function (m) { return m[0] === n; })[0][2] = list; };
    P.reactor.parts = [
      ['Boron', [], [Q('Boron', 'imrpq29jo7t@12 imrqp6avzkw@3', { f: '~ims2jva1ff5', w: 'ims3wy5oym4' })]],
      ['Shutdown rods', [], [Q('Shutdown rods', 'imrpnyaxsb3@a imrpnyf37ju@b'), MG]],
      ['Neutrons', [], [Q('Neutrons', 'bdOneOverM@23')]],
      ['Trips', [], [Q('Trips', 'imrsk4xz2dm@23')]]
    ];
    set('primary', 'Pressurizer', [Q('Pressure setting', 'imrsg8b7b9o@12')]);
    set('primary', 'Heaters', [Q('Heaters', 'imro969lnex@1 imro96ei9hd@2 imro96h8lip@3'), Q('Power by hand', 'imro96mj15p@12', { s: 1 })]);
    set('primary', 'Spray', [Q('Spray', 'imro8zestdm@1 imro900yzeq@2 imro901sddd@3'), Q('Spray by hand', 'imro929i738@12', { s: 1 })]);
    set('primary', 'Relief valves', [PORV, BLOCK]); set('primary', 'Coolant pump', [RCP]);
    set('inventory', 'Safety injection', [SIS]);
    set('inventory', 'Charging', [Q('Charging', 'imrmtg3r8ez@1 imrprbi6ui1@2 imrqn630s3b@3'), Q('Flow by hand', 'imrpq48hn3t@12', { s: 1 })]);
    set('inventory', 'Letdown', [Q('Letdown', 'imrmtimyxef@1 imrmtin8wm3@3', { w: 'bdLetdownStatus' })]);
    set('inventory', 'Accumulator', [Q('Accumulator valve', 'bdVlvAccum@3')]);
    set('inventory', 'Cooldown system', [Q('Cooldown (RHR)', 'ims3wg27iif@1 ims3xfeye1q@3'), Q('Cooler flow', 'ims3xu86zm5@12', { s: 1 })]);
    set('secondary', 'Auxiliary feed', [AFW, Q('Auxiliary feed valve', 'bdVlvAfw@3', { s: 1 })]);
    set('secondary', 'Main feed', [Q('Main feed', 'imrsgjmrjfg@1 imrsgjuh7l0@2 imrsgjwq1q0@3', { w: 'ims89lnqmip' }), Q('Feed by hand', 'imro8xhy2me@12 bdMfwRestore@3', { s: 1 })]);
    set('secondary', 'Main steam valve', [MSIV]); set('secondary', 'Steam dump', DUMP); set('secondary', 'Steam to air', [AIR, Q('Opens at', 'bdAdvSp@12', { s: 1 })]);
    set('turbine', 'Turbine', [Q('Turbine', 'imro8ktzs3u@1 imro8lddxi@2 imro8len0oi@3'), Q('Load rate', 'bdLoadRate@12', { s: 1 })]); set('turbine', 'Condenser', [Q('Cooling water', 'ims3v42jghn@12')]);
    P.containment.parts = [['Cooling', [], [['Nothing here is worked by hand. The fans run by themselves, and the water spray starts by itself at 30 psig (207 kPa).', [], 'text']]]];
  }
  var emergency = [['Safety injection', [], [copyOf(SIS)]], ['Shutdown rods', [], [MG]], ['Auxiliary feed', [], [copyOf(AFW)]], ['Relief valves', [], [PORV, BLOCK]], ['Main steam valve', [], [MSIV]], ['Steam dump', [], DUMP], ['Steam to air', [], [AIR]], ['Coolant pump', [], [RCP]]];

  /* ---- A CONTROL AND ITS READING. While a control is pointed at, its readings are marked in the diagram and the strip, and one that Main leaves out stands there; it stays 30 s after the control was worked ---- */
  var SEE = {}, seen = {}, used = {}, retag = null, STAY = 30000;
  [['imrpk6qzjq8 imrpk79mwng imrpk8169ds imrpk8grvcz imrpk8kjsjs', 'imrpk4pjcpd'], ['imrpnyaxsb3 imrpnyf37ju', 'imrpnzfsfcx'], ['bdRodMg', 'imrpk4pjcpd imrpnzfsfcx'], ['bdOneOverM', 'imro6qutiht imro6rctcgm imro6qsncb9'], ['imrsk4xz2dm', 'bdDtMargin'],
    ['imrpq29jo7t imrqp6avzkw', 'ims2jva1ff5'], ['imrsjy1m9g imrsjy59pnu', 'imsgteavgid bdSealInjection'], ['imrsg8b7b9o', 'ims2immsvn6'], ['imro969lnex imro96ei9hd imro96h8lip imro96mj15p', 'ims5gprvl7n ims2immsvn6'], ['imro8zestdm imro900yzeq imro901sddd imro929i738', 'imsgt6qmdgx ims2immsvn6'],
    ['bdVlvPorv', 'ims2jf7fv7m bdPrtPress'], ['imrsgjmrjfg imrsgjuh7l0 imrsgjwq1q0 bdMfwRestore imro8xhy2me', 'imrsgkz4lq0 ims2imn1nny'], ['imrmssr9ihq imrmssoa137', 'imrmstovyli imrmsu1bl4r'],
    ['imrppqg6mcc imrppquqg16 imrppqxggbj ims31tq7mgc', 'imsgunuyvon bdSgPress'], ['bdAdvAuto bdAdvMan bdAdvClose bdAdvSp', 'bdAdvPct bdSgPress'], ['imro8rmka2y bdLoadRate', 'imrppeh5hkb'], ['imro8ktzs3u imro8lddxi imro8len0oi', 'bdTurbRpm imrppej8ulo'], ['ims3v42jghn', 'ims3xp168iy'],
    ['imrmtg3r8ez imrprbi6ui1 imrqn630s3b imrpq48hn3t', 'imsgti1p0rm ims2immon9z'], ['imrmtimyxef imrmtin8wm3', 'imsgti0gnpf ims2immon9z'], ['imrle1mc0lk imrldymb837 imrldz0wqds', 'ims3w1cb6jc ims3w1lj7n6'], ['bdVlvAccum', 'imrppztrng1 imrppyp0wfo'], ['ims3wg27iif ims3xfeye1q ims3xu86zm5', 'bdRhrCooldownRate ims2immk7ks']
  ].forEach(function (a) { a[0].split(' ').forEach(function (i) { SEE[i] = a[1].split(' '); }); });
  function lit() { [].forEach.call(document.querySelectorAll('.pwr-board-stage:not(.pp-col) :is(.cc-tag, .pp-li, .bd-tile)'), function (e) { var i = e.getAttribute('data-tag') || e.getAttribute('data-li') || e.getAttribute('data-item'); e.classList.toggle('pp-lit', !!seen[i]); }); }
  function point(ids) { var n = {}; ids.forEach(function (i) { (SEE[i] || []).forEach(function (r) { n[r] = 1; }); }); if (Object.keys(n).join() === Object.keys(seen).join()) return; seen = n; if (retag) retag(); lit(); }
  function worked(e) { var t = e.target.closest && e.target.closest('.cc-tile[data-item]'), i = t && t.getAttribute('data-item'); if (!SEE[i] || e.type === 'keydown' && /^(Tab|Shift)$/.test(e.key)) return; SEE[i].forEach(function (r) { used[r] = Date.now() + STAY; }); if (retag) { retag(); setTimeout(function () { if (retag) retag(); }, STAY + 50); } }
  function words(T) { T.primary = 'Primary pressure'; T.inventory = 'Primary inventory'; }

  /* ---- THE READINGS OF THE DIAGRAM never depend on the open tab (owner, 2026-12-26: "I dontk now if i like different gauges popping up on the diagram with different tabs open."). A switch at its edge, moved only by the player and
   * remembered: Main, the ones that always stand there; All, every reading of the tabs too, smaller and quieter. With Main one more stands at its machine only while it is yellow or red, or its alarm is in, or the workstep names it; it goes
   * after 30 s of being normal, so that it does not blink. Those that had no place on the diagram stand in short lists without a line: [x, y, title, tab, [[name, id]..], class] ---- */
  var KEY = 'RD_CARD_READINGS', every = false, HOLD = 30000; try { every = localStorage.getItem(KEY) === 'all'; } catch (e) {}
  function loud(c) { var m = /^#(..)(..)(..)$/.exec(c || '') || null, q = m ? m.slice(1).map(function (x) { return parseInt(x, 16); }) : (/rgb\((\d+), (\d+), (\d+)/.exec(c || '') || []).slice(1).map(Number); return q.length === 3 && q[0] > 200 && q[2] < 170; }
  function readings(el, G, H, S, small) {
    var now = Date.now(), all = every && !small, rows = el.rows || {}, strange = function (i) { var v = S[i] || {}; if (PLAIN[i] && PLAIN[i].test(v.n)) return false; return v.odd || v.shut || BUSY[i] && v.n && BUSY[i].test(v.n); }, yes = function (o, i) { var v = S[i] || {}, bad = strange(i) || o.st && strange(o.st) || o.set && (S[o.set] || {}).other || H[i] || RUNS[i] && parseFloat(v.n) > 0 || v.near || BESIDE[i] && strange(BESIDE[i]) || i === 'bdTrefDev' && loud(hue()); if (bad) o.till = now + HOLD; return all || i === ENDS || !!G[i] || !!bad || !!seen[i] || used[i] > now || o.till > now; };
    Object.keys(el.tags).forEach(function (i) { var t = el.tags[i], y = !!t.always || yes(t, i), bare = !!t.set && !y; if (t.set) { y = true; if (t.bare !== bare) { t.bare = bare; t.e.classList.toggle('pp-bare', bare); t.w = 0; t.key = null; t.e.style.minWidth = t.min || ''; } } if (t.st) { var hush = t.set && PLAIN[t.st] && PLAIN[t.st].test((S[t.st] || {}).n) || small && i === 'imsgunuyvon' /* no room for a second line over the feed pipe */ || (RARE[i] ? !strange(t.st) : (small || QUIET[i] && !all) && !strange(t.st) && !G[i]); if (t.sx.hidden !== hush) { t.sx.hidden = hush; if (QUIET[i]) { t.w = 0; t.key = null; t.e.style.minWidth = t.min || ''; } } } if (t.e.hidden === y) t.e.hidden = !y; if (!t.always) t.e.classList.toggle('pp-odd', !!(t.till > now)); if (i === 'imsgunuyvon') { var dn = parseFloat((S[i] || {}).n); t.e.classList.toggle('pp-some', dn > 0); t.e.classList.toggle('pp-three', dn >= 100); } /* steam passes; its line is at its longest: board_ctl.css */ var al = (S[i] || {}).odd ? S[i].c : ''; if (t.al !== al) { t.al = al; if (al) t.e.style.setProperty('--al', al); else t.e.style.removeProperty('--al'); } if (t.l) sty(t.l, 'display', y ? '' : 'none'); });
    Object.keys(rows).forEach(function (i) { var o = rows[i], y = o.off && !G[i] || i === '=rodroom' && (S[i] || {}).n === '\u2014' ? false : !!(o.main || yes(o, i)); if (o.fold) { if (o.e.hidden === y) { o.e.hidden = !y; foot = null; } } else sty(o.e, 'visibility', y ? '' : 'hidden'); o.e.classList.toggle('cc-guide', !!G[i]); }); if (clus) clus.lines(rows); stand();
    /* the word follows the direction (newcomer, 2026-12-28: "Cooldown rate 115" while the water heated up); at 0 the last one stays */
    var hr = rows.bdRhrCooldownRate, hv = parseFloat(String((S.bdRhrCooldownRate || {}).n || '').replace('\u2212', '-')), hl = hr && hr.e.querySelector('.cc-lab'); if (hl && hv) { hv = hv > 0 ? 'Heatup rate' : 'Cooldown rate'; if (hl.textContent !== hv) hl.textContent = hv; }
  }
  /* THE REACTOR'S OWN GROUP, over its rods (owner, 2026-12-27: "There are other reactor stats we should probably have above the reactor like deltaT and deltaREF? Thats where I look for them."). Temperatures, then rods, startup rate and the neutron range that is in
   * use; under them, with All or when one is out of the ordinary, the shutdown rods and the other range. The group grows downward, so that no main reading ever moves. Its line starts at its foot */
  var foot = null, group = null, clus = null;
  function core(h, R) {
    clus = RD.BoardCluster && RD.BoardCluster.on(h.small) ? RD.BoardCluster : null; if (clus) { group = null; h.mk = mk; clus.build(h, R); return; }
    var e = group = h.stage.appendChild(mk('div', 'pp-rx')), at = h.small ? [543, 288] : [540, 295], add = function (id, name, cls, main) { var d = e.appendChild(mk('div', 'pp-ri ' + cls)); d.appendChild(mk('span', 'cc-lab', name)); d.appendChild(h.copy(id)); d.setAttribute('data-li', id); R[id] = { e: id === '=trip' ? d.lastChild : d, tab: 'reactor', main: main, fold: !main && id !== '=trip' }; return d; };
    e.style.left = at[0] + 'px'; e.style.top = at[1] + 'px'; e.addEventListener('click', function () { h.show('reactor'); });
    add('=trip', 'Reactor', 'pp-rh'); add('bdTrefDev', '\u0394REF', 'pp-ra', 1); add('imro6qpci2d', '\u0394T', 'pp-rb', 1); add('imrpk4pjcpd', 'Control rods', '', 1); add('imro6qsncb9', 'Startup rate', '', 1);
    add('imro6qutiht', h.small ? 'Source' : 'Source range', 'pp-r2'); add('imro6rctcgm', h.small ? 'Interm.' : 'Interm. range', 'pp-r2'); if (!h.small) add('imrpnzfsfcx', 'Shutdown rods', 'pp-r2');
    var N = function (n, p, a) { var x = p.appendChild(document.createElementNS(NS, n)); Object.keys(a).forEach(function (k) { x.setAttribute(k, a[k]); }); return x; }, o = N('g', N('svg', h.stage, { 'class': 'cc-leads', width: 2400, height: 1600 }), { 'data-line': 'rx' });
    e.line = N('polyline', o, { points: '631.3,440 631.3,467' }); N('circle', o, { cx: 631.3, cy: 467, r: h.small ? 3.4 : 2.6 }); foot = null;
  }
  function range(s, el) {
    if (clus && el.rows && el.rows['=trip']) { if (clus.main(s, el.rows) && retag) retag(); return; }   // the range in use is a main reading, the other one stands under it, smaller
    if (!group || !el.rows || !el.rows.imro6qutiht) return; var on = !!(s.instruments || {}).sr_energized; ['imro6qutiht', 'imro6rctcgm'].forEach(function (i, n) { var o = el.rows[i], use = n ? !on : on; if (!!o.main === use) return; o.main = use; o.fold = !use; o.e.hidden = false; o.e.classList.toggle('pp-r2', !use); foot = null; if (retag) retag(); });
    stand();
  }
  function stand() {
    if (group && foot == null && group.offsetHeight) { foot = group.offsetTop + group.offsetHeight; group.line.setAttribute('points', '631.3,' + foot + ' 631.3,467'); }
  }
  /* WHAT A SYSTEM IS DOING, as a small word behind its reading (owner, 2026-12-27: "being able to see the whole plants state at a glance where the new design hid some of it in the control panel cards."): quiet with All while it is the ordinary one,
   * and there with Main too, in its colour, when it is not */
  var DOES = { imsgti1p0rm: '=m:chg', imsgti0gnpf: 'bdLetdownStatus', imrmstovyli: 'ims3xw3vue6', ims3w1cb6jc: 'ims3w61jjbi', imrppyp0wfo: 'imrppztrng1', bdTurbRpm: '=turb', imsgunuyvon: '=holds' };
  if (RD.BoardLayout.NOW !== 'desk') { DOES.ims3w1cb6jc = '=w:injection'; DOES.imsgti0gnpf = '=w:letdown'; DOES.imsgti1p0rm = '=w:charging'; DOES.ims2jva1ff5 = '=w:boron'; DOES.imrsgkz4lq0 = 'ims89lnqmip'; delete DOES.imrppyp0wfo; }   /* the word also says what the system does (ui/board_systems.js); the accumulator's stands at its valve (NEAR) */
  /* the setting of every machine with an AUTO key, behind its reading, whatever Readings says (board_cards.js MODE). Beside it the word of what the machine does stands only while that is out of the ordinary: STANDBY and HOLDING said no more than AUTO does */
  var SET = { imsgt6qmdgx: '=m:spray', ims5gprvl7n: '=m:heat', imsgti1p0rm: '=m:chg', bdAdvPct: '=m:adv', imrmstovyli: '=m:afw', ims3w1cb6jc: '=m:eccs', imrsgkz4lq0: '=m:feed', imsgunuyvon: '=m:dump' };
  var PLAIN = { ims89lnqmip: /^(MAN|AUTO|OFF|HOLDING)/, ims3xw3vue6: /^(STANDBY|SECURED)/, '=holds': /^(MAN|CLOSED|OFF|\u2014)/, '=w:charging': /^(AUTO|MANUAL|OFF)$/ };   // the machine's word that only says the setting again
  var RARE = { bdTurbRpm: 1, imsgti1p0rm: 1, imrmstovyli: 1, ims3w1cb6jc: 1, imrsgkz4lq0: 1 };   // LATCHED says nothing new: the word stands there only when it is another one (owner, 2026-12-28)
  var QUIET = { ims2jva1ff5: 1 };   // a main reading's word: with Main only when it is out of the ordinary
  var BESIDE = { '=imrppxt2aqd': 'imrppztrng1' };   // a word behind the word of a list
  var BUSY = { '=fans': /^(?!Running)./, '=cspray': /^(?!Ready)./, ims3wy5oym4: /^(?!HOLD)./, ims89lnqmip: /^(?!HOLDING|AUTO|MAN)./, ims3xw3vue6: /^(?!STANDBY|SECURED)./, '=holds': /^(?!TEMP$|PRESSURE$|HOLDS|CLOSED|Coolant temp|Steam press|\u2014)./, ims3w61jjbi: /^(?!STANDBY)./, '=w:injection': /^(?!STANDBY|OFF)./, '=w:boron': /^(?!HOLD)./, imrppztrng1: /^(?!ARMED)./ };
  function does(h) { Object.keys(DOES).forEach(function (i) { var t = h.tags[i], c, p; if (!t) return; c = h.copy(DOES[i]); c.classList.add('pp-st'); t.st = DOES[i]; t.sx = c; p = t.e.querySelector('.cc-copy'); (/^(bdTurbRpm|imsgunuyvon)$/.test(i) || t.e.classList.contains('cc-line1') ? t.e : p).appendChild(c); });
    Object.keys(SET).forEach(function (i) { var t = h.tags[i], c, p; if (!t) return; c = h.copy(SET[i]); c.classList.add('pp-set'); t.set = SET[i]; p = /^(bdAdvPct|imsgunuyvon)$/.test(i) ? t.e : t.e.querySelector('.cc-copy'); p.insertBefore(c, p.querySelector(':scope > .pp-st')); }); }   // To air: its word stands behind the name, the room left of the valves is narrow (board_ctl.css)
  /* ONE BUTTON (owner, 2026-12-27: "Make the readings main/all one toggle button, it was fiddly trying to click on the small, individual buttons."): a press anywhere on it changes over. Both words stay on it, the one that is shown filled; pressed, it says
   * so to a screen reader. In a small window the readings have no room: the press says that */
  function choice(h) {
    var e = h.stage.appendChild(mk('div', 'pp-read pp-top')), b = e.appendChild(mk('button', '')), say = e.appendChild(mk('div', 'pp-note', 'All needs a larger window')), w, all = function () { return every && !h.small; }; e.style.left = h.x + 'px'; e.style.top = h.y + 'px'; b.type = 'button'; say.hidden = true; say.setAttribute('role', 'status');
    b.appendChild(mk('span', 'pp-rt', 'Readings')); w = b.appendChild(mk('span', 'pp-two2')); w.appendChild(mk('span', 'pp-main', 'Main')); w.appendChild(mk('span', 'pp-all', 'All'));
    var set = function () { var a = all(); e.setAttribute('data-on', a ? 'all' : 'main'); b.setAttribute('aria-label', 'Readings on the diagram: ' + (a ? 'all of them. Press for the main ones' : 'the main ones. Press for all'));
      b.title = h.small ? 'The main readings are shown. All readings need a larger window' : a ? 'All readings are shown. Press to show the main ones only' : 'The main readings are shown; another one appears when it leaves its limits or a step names it. Press to show all'; };
    set(); b.setAttribute('data-scanner-hint', 'Readings: chooses whether the diagram shows the main readings or all of them.');
    b.addEventListener('click', function (x) { x.stopPropagation(); if (h.small) { say.hidden = false; setTimeout(function () { say.hidden = true; }, 4000); return; } every = !every; try { localStorage.setItem(KEY, every ? 'all' : 'main'); } catch (x) {} set(); h.tick(); });
  }
  var LISTS = [
    [541, 380, '', 'reactor', [['Startup rate', 'imro6qsncb9']], 'pp-group'], [541, 395, '', 'reactor', [['Source', 'imro6qutiht']], 'pp-group'], [625, 395, '', 'reactor', [['Interm.', 'imro6rctcgm']]],
    [757, 590.5, '', 'reactor', [['ΔT hot − cold', 'imro6qpci2d']]],
    [694, 'gauge', '', 'reactor', [['To trip', 'bdDtMargin']], 'pp-two pp-head'],   // in the head of the Reactor power gauge
    [741, 213, '', 'containment', [['Building spray', '=cspray']]],
    [682, 493, '', 'containment', [['Air', '=temp']], 'pp-two'], [677, 462, '', 'containment', [['Fans', '=fans']], 'pp-two'],
    [905, 278, '', 'primary', [['Block valve', '=imrppb3kuav']], 'pp-two'],
    [1133, 470, '', 'secondary', [['Valve', '=imrpp2g2m8k']], 'pp-two'],
    [1072, 394, '', 'secondary', [['Dump holds', 'imrppq5r7kw']], 'pp-two'],
    [1293, 335, '', 'turbine', [['Turbine steam', 'imsgupfprkp']], 'pp-two'],
    [753, 685, '', 'inventory', [['Valve', '=imrppxt2aqd']], 'pp-two'], [914, 755.3, '', 'inventory', [['', 'imrppztrng1']]]
  ];
  /* the same on the board with the old loop */
  var NEAR = [
    [706, 'gauge', '', 'reactor', [['To trip', 'bdDtMargin']], 'pp-two pp-head'],
    /* THE CONTAINMENT'S OWN GROUP in the top of the dome, round its fans and its spray header (owner, 2026-12-28: "the containment indications should be at the top"); the pressure stands with them (LOOP in ui/board_layout.js) */
    [694.5, 221, '', 'containment', [['Fans', '=fans']], 'pp-rt pp-two'], [802, 201.2, '', 'containment', [['Air', '=temp']]], [802, 237, '', 'containment', [['Hydrogen', '=h2']]], [804, 254.5, '', 'containment', [['Containment spray', '=cspray']], 'pp-rt pp-two'],
    /* No words Open and Shut beside the round valves (owner, 2026-12-29: "Since we have identifiable valve states, I don't think we need the shut/open state spelled out on the board like the block valve."): the handle shows it, the valve's key in the panel says it */
    [683, 486, '', 'reactor', [['Rods to limit', '=rodroom']], 'pp-two'], [736.5, 677.6, '', 'inventory', [['Accumulator valve', 'imrppztrng1']], 'pp-two'],
    [889, 782, '', 'inventory', [['Cooldown', '=rhr']]], [902, 717.4, '', 'inventory', [['Cooldown rate', 'bdRhrCooldownRate']]], [977.5, 749, '', 'inventory', [['Cooler', '=cool']], 'pp-two']
  ];
  var ENDS = RD.BoardLayout.NOW !== 'desk' ? 'bdSealInjection' : '';   // it names the end of the pipe beside it, so it stands there with Main too
  var RUNS = { ims3w1cb6jc: 1, imrmstovyli: 1 }; if (RD.BoardLayout.NOW !== 'desk') RUNS.imsgunuyvon = RUNS.bdAdvPct = RUNS.imsgt6qmdgx = 1; RUNS['=h2'] = 1;   // the dump, the valve to air and the spray while they are open; injection and auxiliary feed: any flow is out of the ordinary
  /* A BOX ROUND A READING (owner, 2026-12-26: "a faint grey box when in normal just to keep a box around an indication? The leader line could come off this box."). Room for it beside the pipes, and each line starts at its edge: PX, PY as the rule .cc-tag::before
   * in ui/board_ctl.css draws it. A box keeps the widest figure it has held, so that it does not breathe with the digits */
  var MOVE = { big: { imrr4g29a7c: [8, 5], imsgteavgid: [-22, 5.25], imrsgkz4lq0: [2, 8], imrppeh5hkb: [-14, 0], ims2jva1ff5: [0, 6], imrr4fnxhlc: [0, -3], imrpk4pjcpd: [2, -5], ims3wm0d0bu: [6, 2], bdCtmtPress: [0, 5], ims2jf7fv7m: [0, 1], bdSafetyStatus: [-8.5, -1], imsgunuyvon: [-4, 0], ims3w1lj7n6: [-1, 1.8], imrppyp0wfo: [0, 5.8], imrpq0n2ujv: [0, 4.6], imsgti1p0rm: [0, 1.5], imrmstovyli: [0, 1], bdTurbRpm: [-2, 0] }, small: { imrr4g29a7c: [10, 1], imrr4fnxhlc: [-4.8, 0], imrsgkz4lq0: [-10, 7], imrppeh5hkb: [-1.8, -8], ims2jva1ff5: [0, 6], ims3wm0d0bu: [4, 5], imrpk4pjcpd: [-6, -44], imsgteavgid: [-12, 10] } }, PX = 4,
    WIDE = { imrr4fnxhlc: '610', imrr4g29a7c: '610', imsgteavgid: '34,500', imrpk4pjcpd: '627', ims3wm0d0bu: '1000', imrsgkz4lq0: '1000', imrppeh5hkb: '100', ims2jva1ff5: '2500' };   // the longest value each can show: its box has that width from the start
  function widest(t, i) { var n = t.e.querySelector('.cc-n'), was = n.textContent, w; if (!t.e.offsetWidth) return; if (was.length < WIDE[i].length) n.textContent = WIDE[i]; w = t.e.offsetWidth; var l = t.e.querySelector('.cc-lab'), one = l && l.offsetTop < n.offsetTop + 9 && l.offsetTop + l.offsetHeight > n.offsetTop, k = one ? n.offsetWidth : 0; n.textContent = was; t.wide = true; t.min = t.e.style.minWidth = w + 'px';
    if (k) { n.style.display = 'inline-block'; n.style.minWidth = k + 'px'; n.style.textAlign = 'right'; } }   // name and figure in one line: the figure stands at its unit, so that the room for a longer one is between the two and no empty end
  function ends(el) {
    Object.keys(el.tags).forEach(function (i) {
      var t = el.tags[i], e = t.e; if (WIDE[i] && !t.wide) widest(t, i);
      /* Asked only when the figure has a new shape (every digit is as wide as the next one) or the tag may have come into view, and once in 2 s for a font that came late: the question
       * has the browser lay out the page in the middle of a paint */
      var now = performance.now(), key = e.hidden + e.className + el.stage.className + e.textContent.replace(/\d/g, '0'); if (t.key === key && now - t.at < 2000) return; t.key = key; t.at = now;
      var w = e.offsetWidth; if (!t.l || !w || t.w >= w) return; t.w = w; e.style.minWidth = w + 'px'; var more = e.classList.contains('pp-more'), px = more ? 3 : PX, cs = getComputedStyle(e), py = parseFloat(cs.getPropertyValue('--bt')) || 0, pb = parseFloat(cs.getPropertyValue('--bb')) || 0, x0 = e.offsetLeft - px, y0 = e.offsetTop - py, x1 = x0 + w + 2 * px, y1 = y0 + e.offsetHeight + py + pb, L = t.l.querySelector('polyline');
      var P = t.pts || (t.pts = L.getAttribute('points').trim().split(/\s+/).map(function (q) { return q.split(',').map(Number); })), n = P.length - 1, z = P[n], a = P[n - 1], q = [Math.max(x0, Math.min(x1, z[0])), Math.max(y0, Math.min(y1, z[1]))];
      if (P.length > 2 && !(z[0] >= x0 && z[0] <= x1 || z[1] >= y0 && z[1] <= y1)) { var b = [Math.max(x0, Math.min(x1, a[0])), Math.max(y0, Math.min(y1, a[1]))]; L.setAttribute('points', [b, a, z].map(function (k) { return k.join(','); }).join(' ')); } else L.setAttribute('points', q.join(',') + ' ' + z.join(','));
    });
  }
  var SECOND = ['ims3w1cb6jc', 'imrmstovyli', 'bdCtmtPress', 'bdTurbRpm', 'ims3xp168iy', 'imsgti0gnpf', 'imsgti1p0rm', 'imsgt6qmdgx', 'ims5gprvl7n'];   // injection, auxiliary feed, containment, turbine speed, vacuum, letdown, charging, spray, heaters
  /* WIDE LETTERS. Some machines have no font of the list and draw with a much wider one (DejaVu Sans, most Linux: one line of text 473 px, Segoe UI and the Mac's own about 407). There every letter of the readings stands closer, so that none reaches
   * its neighbour. Asked at the mount and when a font has arrived (test/wide_font.js, 2026-12-28) */
  var LINE = 'The steam turns the turbine. OUTPUT reads 100 MW. It is cooled', wideFor = null;
  /* THE LETTERS STAND WHERE THEY WERE DRAWN FOR (2026-12-30). Every frame, name and figure of this board is placed to a few tenths of a pixel for the Mac's own font. Another font has the same letters at another height in its line:
   * MEASURED at 1600x1000, Segoe UI (Windows) up to 1.3 px lower and DejaVu Sans (Linux) up to 0.9 higher, and the frames ran through them. So the font that is really drawn is asked for its line, and when that is another one it is
   * taken again from the same machine under the name RD Board, the same letters at the same size, with the line of the Mac's (ascent-override). The Mac's own has that line and stays untouched; so does a font that is not in the list. */
  var LINE_UP = 0.967, LINE_DOWN = 0.211, CAP = 0.705, TAIL = 0.19, FONTS = [['Segoe UI', '', ' Semibold', ' Bold'], ['DejaVu Sans', '', ' Bold', ' Bold'], ['Inter', ' Medium', ' SemiBold', ' Bold'], ['Liberation Sans', '', ' Bold', ' Bold'], ['Noto Sans', ' Medium', ' SemiBold', ' Bold'], ['Ubuntu', ' Medium', ' Bold', ' Bold'],
    ['Cantarell', '', ' Bold', ' Bold'], ['Roboto', ' Medium', ' Bold', ' Bold'], ['Arial', '', ' Bold', ' Bold']], stood = null;
  /* the font of this machine with the line of the Mac's; a frame stands off by as much as its capitals are higher and its tails longer than there (px at 13 px letters) */
  function dress(stage, font) {
    var c = document.createElement('canvas').getContext('2d'), m, px = function (x) { return Math.max(0, x * 13).toFixed(2) + 'px'; }; c.font = '500 1000px "RD Board"'; m = c.measureText('H').actualBoundingBoxAscent / 1000 - CAP;
    stage.classList.add('pp-own'); stage.style.setProperty('--cc-font', '"RD Board", ' + font); stage.style.setProperty('--iu', px(m)); stage.style.setProperty('--id', px(c.measureText('p').actualBoundingBoxDescent / 1000 - TAIL));
  }
  function macLine(h) {
    if (!window.FontFace || !document.fonts || !('ascentOverride' in FontFace.prototype)) return; var font = getComputedStyle(h.stage).getPropertyValue('--cc-font'), c = document.createElement('canvas').getContext('2d'), size = function (w, f) { c.font = w + ' 1000px ' + f; var m = c.measureText(LINE); return [m.width, m.fontBoundingBoxAscent, m.fontBoundingBoxDescent]; };
    if (/RD Board/.test(font)) return; if (stood) { if (stood.ok) dress(h.stage, font); return; }
    var a = size(500, font), b = size(600, font); if (!a[1] || Math.abs(a[1] - LINE_UP * 1000) < 12 && Math.abs(a[2] - LINE_DOWN * 1000) < 12) return;
    var near = function (x, y) { return Math.abs(x[0] / y[0] - 1) < 0.004; }, like = FONTS.filter(function (q) { return near(size(500, '"' + q[0] + '", monospace'), a) && near(size(600, '"' + q[0] + '", monospace'), b); }); stood = { ok: false };
    (function next() {   // a machine may answer to a name it does not have with the letters of another font, so each of the like is asked for until one is really there
      var F = like.shift(); if (!F) return; Promise.all([['100 450', ''], ['451 550', F[1]], ['551 650', F[2]], ['651 900', F[3]]].map(function (q) {
        return new FontFace('RD Board', 'local("' + F[0] + q[1] + '"), local("' + F[0] + (q[1] || ' Regular') + '")', { weight: q[0], ascentOverride: LINE_UP * 100 + '%', descentOverride: LINE_DOWN * 100 + '%', lineGapOverride: '0%' }).load(); })).then(function (L) {
        L.forEach(function (q) { document.fonts.add(q); }); if (!near(size(500, '"RD Board"'), a) || !near(size(600, '"RD Board"'), b)) { L.forEach(function (q) { document.fonts.delete(q); }); return next(); }
        stood.ok = true; if (wideFor && wideFor.stage.isConnected) { dress(wideFor.stage, getComputedStyle(wideFor.stage).getPropertyValue('--cc-font')); widths(wideFor); letters(); }
      }).catch(next);
    })();
  }
  function widths(h) { Object.keys(h.tags).forEach(function (i) { var t = h.tags[i]; if (t.w || t.wide) { t.w = 0; t.wide = false; t.key = t.min = null; t.e.style.minWidth = ''; } }); }   // each box takes its width anew
  function letters() {
    if (!wideFor || !wideFor.stage.isConnected) return; macLine(wideFor); var c = document.createElement('canvas').getContext('2d'), h = wideFor, on; c.font = '600 13px ' + getComputedStyle(h.stage).getPropertyValue('--cc-font'); on = c.measureText(LINE).width > 440;
    if (col) { var F = col.querySelector('.bd-value'); c.font = '600 13px ' + getComputedStyle(F || col).fontFamily; col.classList.toggle('pp-broad', c.measureText(LINE).width > 440); /* the tabs are in the same letters whichever face the panel has: asked of a tab of their own, made for it, because at a rebuild (a resize) the real ones do not stand yet */ var B = col.appendChild(document.createElement('span')); B.className = 'cc-tab'; c.font = '600 13px ' + getComputedStyle(B).fontFamily; B.remove(); col.classList.toggle('pp-wide', c.measureText(LINE).width > 440); }   // the panel has a list of fonts of its own
    if (h.stage.classList.contains('pp-broad') === on) return; h.stage.classList.toggle('pp-broad', on); widths(h);
  }
  if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', letters);
  function extra(h) {
    var R = {}, M = MOVE[h.small ? 'small' : 'big']; retag = h.tick; wideFor = h; letters(); choice(h);
    /* TWO RANKS, fixed (owner, 2026-12-26: "On the diagram we could have primary and secondary indications. The secondary ones are hidden with the switch. These could be physically smaller and less prominent than primary.") */
    SECOND.forEach(function (i) { if (h.tags[i]) h.tags[i].always = 0; }); Object.keys(M).forEach(function (i) { var t = h.tags[i], k = t && t.e.style.right ? 'right' : 'left'; if (t && !h.TAGS[i][6]) { t.e.style[k] = parseFloat(t.e.style[k]) + (k === 'right' ? -1 : 1) * M[i][0] + 'px'; t.e.style.top = parseFloat(t.e.style.top) + M[i][1] + 'px'; } }); var was = RD.BoardLayout.NOW === 'desk'; if (!was) { core(h, R); does(h); } if (h.small && was) return R;
    if (!h.small) Object.keys(h.tags).forEach(function (i) { if (!h.tags[i].always) h.tags[i].e.classList.add('pp-more'); });
    (was ? LISTS : h.small ? [[888, 779.5, '', 'inventory', [['Cooldown', '=rhr']], 'pp-tight']] : NEAR).forEach(function (L) { var by = L[0].map && h.tags[L[0][0]], e = h.stage.appendChild(mk('div', 'pp-list')); if (by) L = [parseFloat(by.e.style.left) + L[0][1], parseFloat(by.e.style.top) + L[0][2]].concat(L.slice(2)); e.style.left = L[0] + 'px'; e.style.top = (L[1] === 'gauge' ? h.top + 3 : L[1]) + 'px'; if (L[5]) e.className += ' ' + L[5];
      L[4].forEach(function (r) { var d = e.appendChild(mk('div', 'pp-li')); d.appendChild(mk('span', 'cc-lab', r[0])); var cp = d.appendChild(h.copy(r[1])); if (BESIDE[r[1]]) { cp = d.appendChild(mk('span', 'pp-with')); cp.appendChild(d.querySelector('.cc-copy')); cp.appendChild(h.copy(BESIDE[r[1]])).classList.add('pp-st'); } d.setAttribute('data-tab', L[3]); d.setAttribute('data-li', r[1]); R[r[1]] = { e: d, tab: L[3] }; }); e.addEventListener('click', function () { h.show(L[3]); }); }); return R;
  }

  /* ---- ΔREF, the one gauge of the panel: a quiet bar beside the rods. The figure's colour comes from the gauge of the strip's make, built but not shown, so that yellow means the same here, there and in the diagram ---- */
  function gauge(id, cell) {
    var e = mk('div', 'pp-hid'), o = { w: 200, h: 130 }, was = own.filter(function (q) { return q.id === id; })[0], c = cell('bdTrefDev'); if (c) e.appendChild(c);
    if (was) o.from = was.g.memory(); var g = RD.BoardGauges.build({ id: id }, {}, o); e.appendChild(g.el); gauges.push({ id: id, e: e, g: g, o: o }); own = [{ id: id, g: g }]; return e;
  }
  function props(s, c) {
    var I = s.instruments || {}, si = c.ctx.units && c.ctx.units() === 'SI', k = si ? 5 / 9 : 1;
    return { snap: s, unitKey: si ? 'SI' : 'US', value: I.tavg_tref_dev, min: -25 * k, max: 25 * k, normLo: -5 * k, normHi: 5 * k };
  }
  function drawDev(q, s, c) {
    var I = s.instruments || {}, si = c.ctx.units && c.ctx.units() === 'SI', k = si ? 1 : 1.8, o = low ? { v: I.startup_rate, lo: -1, hi: 2, a: -1, b: 0.7 } : { v: I.tavg_tref_dev * k, lo: -14 * k, hi: 14 * k, a: -5 / 1.8 * k, b: 5 / 1.8 * k }, B = RD.BoardGauges, G = B.asked(low ? 'pp_sur' : 'pp_dref', s, B.fam(low ? 'pp_sur' : 'pp_dref', si)), at = function (x) { return (Math.max(0, Math.min(1, (x - o.lo) / (o.hi - o.lo))) * 100).toFixed(1) + '%'; }, w = function (a, b) { return (parseFloat(at(b)) - parseFloat(at(a))).toFixed(1) + '%'; };
    put(q.n, low ? 'STARTUP RATE' : '\u0394REF'); if (q.d.hidden !== !!low) q.d.hidden = !!low; if (q.u.hidden === !!low) q.u.hidden = !low;
    sty(q.ok, 'left', at(o.a)); sty(q.ok, 'width', w(o.a, o.b)); sty(q.mid, 'left', at(0)); q.is.hidden = !fin(o.v); if (fin(o.v)) sty(q.is, 'left', at(o.v)); var rg = !low && RD.BoardCluster && RD.BoardCluster.ranged(G) ? G : null; if (rg) { sty(q.ok, 'left', at(rg.lo)); sty(q.ok, 'width', w(rg.lo, rg.hi)); } q.e.classList.toggle('pp-ranged', !!rg); q.goal.hidden = !G || !!rg; if (G) { var gl = G.lo == null ? o.lo : G.lo, gh = G.hi == null ? o.hi : G.hi; sty(q.goal, 'left', at(gl)); sty(q.goal, 'width', w(gl, gh)); }
    q.e.classList.toggle('pp-out', !low && !!loud(hue()));
  }

  /* ---- the rows ---- */
  var kinds = { q: 1, dev: 1 };
  function row(r, cell) {
    var k = r[2], how = r[3] || {}, e = mk('div', 'cc-row pp-row pp-q' + (how.s ? ' pp-sub' : '') + (how.big ? ' pp-big' : '')), n = e.appendChild(mk('div', 'pp-name'));
    if (k === 'dev') {
      e.setAttribute('data-sec', 'Control rods'); e.classList.add('pp-dev'); var q = { dev: 1, e: e, n: n.appendChild(mk('span', 'cc-lab')) }; q.d = n.appendChild(cell('~bdTrefDev')); q.u = n.appendChild(cell('~imro6qsncb9')); e.appendChild(gauge('pp_dref', cell));
      var t = e.appendChild(mk('div', 'pp-track')); ['ok', 'mid', 'goal', 'is'].forEach(function (x) { q[x] = t.appendChild(mk('i', 'pp-' + x)); }); aims.push(q); return e;
    }
    n.appendChild(mk(how.s ? 'span' : 'b', how.s ? 'cc-lab' : 'cc-title', r[0])); if (how.sec) e.setAttribute('data-sec', how.sec);
    if (how.f) n.appendChild(cell(how.f)).classList.add('pp-now'); if (how.w) { var l = n.appendChild(mk('div', 'pp-word')), w = cell(how.w); if (w) l.appendChild(w); e.classList.add('pp-has'); }
    var first = 8; r[1].forEach(function (x) { var a = x.split('@'), c = cell(a[0]); if (!c) return; var h = e.appendChild(mk('div', 'pp-k pp-k' + a[1])); h.style.gridColumn = PLACE[a[1]]; first = Math.min(first, parseInt(PLACE[a[1]], 10)); h.appendChild(c); }); n.style.gridColumn = '1 / ' + first;
    if (how.rate) aims.push({ rate: 1, e: e.appendChild(mk('span', 'cc-lab pp-rate')) });
    return e;
  }

  /* ---- the column. Made before each mount and gone where this panel is not: the diagram's room is measured with it in place ---- */
  function column(on) {
    var app = document.querySelector('.app'); if (col) { if (ro) ro.disconnect(); col.remove(); col = null; } gauges = []; aims = []; low = null; at0 = null; seen = {}; retag = null; stage = null; app.classList.toggle('pp-on', on); atFoot(false); RD.BoardCol.words(!on); if (!on) return null;
    col = mk('div', 'pp-col pwr-board-stage bd-cards'); col.id = 'ctlCol'; if (RD.BoardCol.OLD) col.classList.add('pp-was'); if (plain) col.classList.add('pp-plain'); col.style.setProperty('--bd-s', '1'); col.setAttribute('role', 'region'); col.setAttribute('aria-label', 'Controls'); app.insertBefore(col, document.querySelector('.right-col'));
    ro = new ResizeObserver(function () { size(); if (again) again(); }); ro.observe(col); ['pointerdown', 'keydown', 'input'].forEach(function (v) { col.addEventListener(v, worked); }); return col;   // its gauges are drawn to size, also while the plant is paused
  }
  function size() { var p = col && col.querySelector('.cc-panel'); if (p) RD.BoardCol.scale(col, p); grip(); }
  /* THE BAR IN THE GAP beside the cards stands in the middle of the window's height (owner, 2026-12-27: "The drag bars are encroaching the tabs and no longer look like drag bars."). Where that comes within 12 px of the tabs it stands just below them */
  function grip() {
    var app = document.querySelector('.app'), t = col && col.querySelector('.cc-tabs'), y = window.innerHeight / 2, r = t && t.getBoundingClientRect(), H = 29, FREE = 12; if (!app || !col) return;
    if (r && r.height && y - H < r.bottom + FREE && y + H > r.top - FREE) y = r.bottom + FREE + H;
    y = (y - app.getBoundingClientRect().top).toFixed(1) + 'px'; [].forEach.call(app.querySelectorAll('.bd-split-v'), function (e) { if (e.style.getPropertyValue('--grip-y') !== y) e.style.setProperty('--grip-y', y); });
  }
  /* ΔREF, or below 5 % power the startup rate, over the rods' keys: the figure and a quiet bar */
  function dev(h) { return function (y) {
    var e = mk('div', 'pp-dev'), q = { dev: 1, e: e, n: e.appendChild(mk('span', 'pp-text')) }; e.style.top = y + 'px'; q.d = e.appendChild(h.tile('bdTrefDev')); q.d.classList.add('pp-fig', 'pp-hue'); q.d.classList.remove('cc-gone'); q.u = e.appendChild(h.copy('imro6qsncb9')); q.u.classList.add('pp-fig'); e.appendChild(gauge('pp_dref', function () { return null; }));
    var t = e.appendChild(mk('div', 'pp-track')); ['ok', 'mid', 'goal', 'is'].forEach(function (x) { q[x] = t.appendChild(mk('i', 'pp-' + x)); }); aims.push(q); return e; }; }
  var again = null, ro = null;

  /* ---- the machines of a tab: a faint light behind them and their pipes, in their own shape (owner, 2026-12-27: "a nice glow coming from behind/around it"), while the pointer is on the tab or on one of them. At rest the diagram is the same whatever tab is open ---- */
  var at0 = null;
  /* the tabs of the panel are systems, the drawing knows areas: a tab pointed at lights the machines and pipes its cards work. Of the inventory area the accident and cooldown systems belong to Safety, the acid tank to the BORON card */
  var AREAS = { primary: 'coolant', inventory: 'coolant', secondary: 'steam', turbine: 'steam' }, OWN = { pvAcidTank: 'reactor', pvAcid: 'reactor' };
  'imrobnzlha1 imrppx5n1ay imrppxt2aqd pvRhrPump pvCooler pvRhrValve pms3x3czo4r pms3l053p3x pms3x1rbkod pvRhr pvRhrBack pvSiOut pms3ytv6lm2'.split(' ').forEach(function (i) { OWN[i] = 'emergency'; });
  function tabFor(i, area) { return !RD.BoardCol || RD.BoardPhone && RD.BoardPhone.active() ? area : OWN[i] || AREAS[area] || area; }
  function mark(c) {
    if (!c && !(c = at0)) return; at0 = c; var k = c.el.near || '', L = c.LAY, g = c.el.mine; c.el.stage.classList.toggle('pp-ctmt', k === 'containment'); if (g ? g.__k === k : !k) return; var ways = [], own = {}, G = RD.PwrBoard.glow; G.drop(g); c.el.mine = null; if (!k) { G.set('tab', {}); return; }
    var cls = 'cc-glow cc-soft pp-mine cc-g-' + ({ secondary: 'secondary', steam: 'secondary', turbine: 'turbine', emergency: 'emergency' }[k] || 'primary');
    L.ways.forEach(function (w) { if (tabFor(w[0], L.whose[w[0]]) === k) ways.push([null, w.slice(1), null, RD.BoardCards.wide(w[0])]); });
    var P = Object.assign({}, L.parts), big = function (i, tab) { var q = L.at[i]; if (q) P[i] = [tab, q.x, q.y, q.w, q.h]; }; big('reactorVessel', 'reactor'); big('steamGenerator', 'secondary');   // the two big ones stand in no list of parts
    Object.keys(P).forEach(function (i) { var a = P[i]; if (k === 'emergency' && !RD.BoardCol ? !c.bright[i] : tabFor(i, a[0]) !== k) return; own[i] = 1; });
    g = c.el.mine = ways.length ? RD.BoardCards.soft(ways, cls, 0.5, 'var(--tint)') : document.createElementNS(NS, 'svg'); g.setAttribute('class', cls); g.__k = k;
    G.layer().appendChild(g); var ink = '~' + getComputedStyle(g).getPropertyValue('--tint').trim(); Object.keys(own).forEach(function (i) { own[i] = ink; }); G.set('tab', own); G.show(g);
  }

  /* one colour for one reading: ΔREF has its colour from its own gauge, and every copy of it, on the diagram and in the panel, from there */
  var band = '';   // a step gives a range for ΔREF, and it is in or out of it: '' without one
  function inBand(s, c) { var si = c.ctx.units && c.ctx.units() === 'SI', B = RD.BoardGauges, G = B.asked('pp_dref', s, B.fam('pp_dref', si)), v = (s.instruments || {}).tavg_tref_dev * (si ? 1 : 1.8); band = RD.BoardCluster && RD.BoardCluster.ranged(G) && fin(v) ? v >= G.lo && v <= G.hi ? 'best' : 'alarm' : ''; }
  function hue() { if (band) return RD.BoardGauges.colors.num[band]; var gd = gauges.filter(function (q) { return q.id === 'pp_dref'; })[0], n = gd && gd.g.el.querySelector('.bd-ip-val'); return n && n.getAttribute('fill'); }
  /* LOAD ON ITS WAY, beside the output: "to 90" while it moves there, gone when it has arrived. After the ramp has ended the output has a minute of plant time to come within 1 MW, or a plant that cannot reach it would say so for ever */
  var way = null;
  function arriving(s, el) {
    var t = el.tags.imrppeh5hkb, C = s.control_state || {}, I = s.instruments || {}, d = C.load_cmd_mwe - C.load_target_mwe, now = (s.metadata || {}).sim_time || 0, out = parseFloat(((el.seen || {}).imrppeh5hkb || {}).n), on; if (!t || el.stage.classList.contains('cc-small')) return;
    if (I.turbine_tripped === true || !fin(d)) way = null; else if (Math.abs(d) > 0.05) way = now; else if (way != null && (now < way || now - way > 60 || Math.abs(out - C.load_cmd_mwe) <= 1)) way = null; on = way != null;
    if (!t.to) { t.to = t.e.appendChild(mk('span', 'pp-to')); t.to.hidden = true; } if (on) put(t.to, 'to ' + Math.round(C.load_cmd_mwe)); if (t.to.hidden === on) t.to.hidden = !on;
  }
  function tick(s, c) {
    again = function () { tick(s, c); more(c.el); }; ends(c.el); range(s, c.el); mark(c); var P = (s.instruments || {}).power_range, was = low; if (fin(P)) { if (P < 5) low = true; else if (P > 6 || low === null) low = false; }
    gauges.forEach(function (q) { q.g.update(props(s, c)); }); inBand(s, c);
    if (clus) { var pr = c.ctx.protection && c.ctx.protection(); clus.draw(s, (pr && pr.alarms) || [], !!(c.ctx.units && c.ctx.units() === 'SI')); }
    arriving(s, c.el); var dh = hue(); if (dh) c.el.copies.forEach(function (q) { if (q.id === 'bdTrefDev') sty(q.e, 'color', dh); }); if (dh && col && col.__dh !== dh) { col.__dh = dh; col.style.setProperty('--dref', dh); }   // the tile beside the rod keys too: it went yellow at 5 °F while the gauge was green
    aims.forEach(function (q) {
      if (q.dev) { drawDev(q, s, c); return; }
      var C = s.control_state || {}, d = C.load_cmd_mwe - C.load_target_mwe, go = fin(d) && Math.abs(d) > 0.05 && (s.instruments || {}).turbine_tripped !== true && C.load_rate_mwe_min > 0; put(q.e, go ? (d > 0 ? '+' : '\u2212') + +(+C.load_rate_mwe_min).toFixed(1) + '/min' : '');   // on its way: 96 typed and the output still 100 looked dead (play-test, 2026-12-26)
    });
    /* a box that nothing reads now is faint, at its place: the automatic has it. Its row says so by its look, and the keyboard passes by one that cannot be worked. The frame inside the tile, not the tile: the pointer on it still shows what it belongs to */
    [].forEach.call(col.querySelectorAll('.bd-num-frame input'), function (i) { var t = i.closest('.cc-tile'), r = i.closest('.pp-q'); if (!t) return; var off = t.style.visibility === 'hidden' || i.disabled, f = off || !i.classList.contains('bd-alarm-hue') && !/79, 227, 255|4fe3ff/.test(i.style.color); if (r && r.__f !== f) { r.__f = f; r.classList.toggle('pp-faint', f); } var h = i.parentNode; if (h.inert !== off) h.inert = off; });
  }
  /* The same word on the page itself, for the diagram's corner. A class and not `.app:has(> .pp-full)`: with that rule the browser worked out the
   * style of every element of the page again at each change of a figure (verify_style_cost_ui.js) */
  function atFoot(on) { var app = document.querySelector('.app'); if (app) app.classList.toggle('pp-foot', !!on); }
  /* A tab longer than the window scrolls, and says so at its foot. Looked at when the tab, the panel's size or the box above it changes, and as it is scrolled: never per frame */
  function more(el) {
    if (el.low && el.low.offsetHeight) {   // the lower card ends on the diagram's foot, not a hair above it
      col.classList.remove('pp-full'); var full = el.panel.getBoundingClientRect().bottom - el.low.getBoundingClientRect().bottom < 12;
      col.classList.toggle('pp-full', full); atFoot(full);
    }
    var e = el.more; if (!e) { e = el.more = (el.low || el.panel).appendChild(mk('button', 'pp-down')); e.type = 'button'; e.addEventListener('click', function () { el.slot.scrollTop += el.slot.clientHeight * 0.7; }); el.slot.addEventListener('scroll', function () { more(el); }); }
    var s = el.slot, b = s.getBoundingClientRect().bottom, L = s.scrollHeight - s.clientHeight - s.scrollTop > 6 ? [].filter.call(s.querySelectorAll('.bd-box-title, .pp-text'), function (t) { var q = t.getBoundingClientRect(); return q.height && q.bottom > b - 4; }).map(function (t) { return t.textContent; }) : null; e.hidden = !L; if (L) put(e, '\u25be ' + (L.length ? L.slice(0, 2).join(', ') : 'More'));
  }
  RD.BoardCtl = { size: size, grip: grip, dev: dev, emergency: emergency, point: point, mark: function () { mark(); }, home: function (el, i) { return el.rows && el.rows[i] && el.rows[i].tab; }, more: more, extra: extra, readings: readings, pinned: pinned, parts: parts, words: words, kinds: kinds, row: row, column: column, tick: tick, col: function () { return col; } };
})();
