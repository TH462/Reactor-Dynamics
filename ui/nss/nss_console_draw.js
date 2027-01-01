/* nss_console_draw.js: turns the items of nss_console_data.js into pictures with the parts of nss_console_parts.js.
 * No page and no plant in here: state comes in as S, text comes out.
 * S: { g:{gauge id: value, null = no reading}, lit:{item id: [lamps that burn]}, sw:{item id: position}, dem:{item id: 0..100}, down:{item id: part},
 *      win:{number: 'new'|'ack'|'clr'}, test:{panel: 1}, disp:{i, held}, x:{reading id: value}, power, si, learn, order, revs, hh, mm }. NSS.link fills g, lit, order, revs and x. */
(function (root) {
  'use strict';
  var NSS = root.RD.nss, P = NSS.parts, U = P.util, C = NSS.console, g = U.g, n = U.n, D = NSS.draw = {};

  /* ---------- units: US first, SI on demand ---------- */
  /* code: [US words, SI words, factor, offset, US print on the face, SI print on the face, multiplier printed] */
  var UNIT = NSS.UNIT = {
    gpm: ['gpm', 'L/min', 3.785, 0, 'GPM', 'L/MIN'], umho: ['µmho/cm', 'µS/cm', 1, 0, 'µMHO', 'µS'], psig: ['psig', 'kPa', 6.895, 0, 'PSIG', 'KPA'], MPa: ['psig', 'MPa', 0.006895, 0, 'PSIG', 'MPA'],
    psi: ['psi', 'kPa', 6.895, 0, 'PSI', 'KPA'], F: ['°F', '°C', 5 / 9, -32, '°F', '°C'], dF: ['°F', '°C', 5 / 9, 0, '°F', '°C'], pct: ['%', '%', 1, 0, '%', '%'], inw: ['in', 'cm', 2.54, 0, 'IN', 'CM'],
    klb: ['thousand lb/hr', 't/h', 0.4536, 0, 'LB/HR', 'T/H'], rod: ['in', 'cm', 2.54, 0, 'INCHES', 'CM'], inHg: ['in Hg', 'kPa', 3.386, 0, 'IN HG', 'KPA'], cfm: ['cu ft/min', 'L/min', 28.32, 0, 'CFM', 'L/MIN'],
    'mR/hr': ['mR/hr', 'µSv/h', 10, 0, 'MR/HR', 'µSV/H'], 'uCi/cc': ['µCi/cc', 'kBq/cm³', 37, 0, 'µCI/CC', 'KBQ/CC'], cpm: ['counts a minute', 'counts a minute', 1, 0, 'CPM', 'CPM'], cps: ['counts a second', 'counts a second', 1, 0, 'CPS', 'CPS'],
    Alog: ['A', 'A', 1, 0, 'AMPS', 'AMPS'], dpm: ['decades a minute', 'decades a minute', 1, 0, 'DPM', 'DPM'], MW: ['MW', 'MW', 1, 0, 'MW', 'MW'], A: ['A', 'A', 1, 0, 'AMPS', 'AMPS'], kW: ['kW', 'kW', 1, 0, 'KW', 'KW'], V: ['V', 'V', 1, 0, 'VOLTS', 'VOLTS'], rpm: ['rpm', 'rpm', 1, 0, 'RPM', 'RPM'], none: ['', '', 1, 0, '', '']
  };
  function code(sc) { return sc.unit === 'psig' && sc.max >= 500 ? 'MPa' : sc.unit; }
  D.convert = function (v, sc) { var u = UNIT[code(sc)] || UNIT.none; return (v + u[3]) * u[2]; };
  function nice(x) { var e = Math.pow(10, Math.floor(Math.log(x) / Math.LN10)), m = x / e; return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * e; }
  /* the scale as printed: as the ship had it, or drawn again in round SI figures that cover the same range */
  D.scale = function (sc, si) {
    if (!sc) return null; var u = UNIT[code(sc)] || UNIT.none; if (!si || (u[2] === 1 && !u[3])) return sc;
    var a = D.convert(sc.min, sc), b = D.convert(sc.max, sc); if (sc.log) return { min: a, max: b, log: true, unit: sc.unit, print: 1 };
    var k = Math.max(2, Math.min(7, Math.round((sc.max - sc.min) / sc.step))), s = nice((b - a) / k), q = { min: Math.floor(a / s + 1e-6) * s, max: Math.ceil(b / s - 1e-6) * s, step: s, minor: s / (/^2/.test(String(s / Math.pow(10, Math.floor(Math.log(s) / Math.LN10 + 1e-9)))) ? 4 : 5), unit: sc.unit, print: 1, log: false }; return q; };
  D.value = function (v, sc, si) { return si ? D.convert(v, sc) : v; };
  function num(v) { var a = Math.abs(v); if (a === 0) return '0'; if (a < 1e-12) return '0'; if (a < 0.01 || a >= 1e6) { var e = Math.floor(Math.log(a) / Math.LN10 + 1e-9); return (v / Math.pow(10, e)).toFixed(1) + ' × 10^' + e; } return String(+v.toFixed(a >= 100 ? 0 : a >= 10 ? 1 : 2)); }
  D.num = num;
  /* the scale in force: a pump current dial has a black one and, for the low speed winding, a red one. S is the state of the board */
  D.inUse = function (q, S) { var m = q.red && /^pump_amps_(\d)$/.exec(q.id); return m && S && S.sw && S.sw['amps-sel-' + m[1]] === 1 ? q.red : q.sc; };
  /* where the pointer stands, in the figures of the printed face. No reading: at rest, which is zero for an electric meter and the bottom for one on air */
  D.point = function (q, S) { var sc = q.sc, v = S.g[q.id], use = D.inUse(q, S); if (v == null) return D.value(q.air !== 'P' && sc.min < 0 ? 0 : sc.min, sc, S.si); return D.value(use === sc ? v : v * sc.max / use.max, sc, S.si); };
  /* seconds of ship's time on the paper in sight: 5 minutes to the inch [sourced for the startup recorder, 44.3; estimate for the others] */
  D.paperSpan = function (it) { return it.h * (it.maker === 'HONEYWELL' ? P.PAPER.honeywell : P.PAPER.westronics) * NSS.console.MM / 25.4 * 300; };
  D.pinned = function (sc, v) { var e = sc.log ? sc.min * 1e-6 : (sc.max - sc.min) * 1e-6; return v > sc.max + (sc.log ? sc.max * 1e-6 : e) ? 1 : v < sc.min - e ? -1 : 0; };
  /* a pointer resting at either end of a scale that does not start at zero may stand for anything beyond: 1650 psig on the narrow pressure gauge is "1650 or less" */
  D.atEnd = function (sc, v) { var e = (sc.max - sc.min) * 1e-6; return sc.log && v != null ? (v >= sc.max * (1 - 1e-6) ? 1 : 0) : v == null || sc.min === 0 ? 0 : v >= sc.max - e ? 1 : v <= sc.min + e ? -1 : 0; };
  /* the reading in words: US with SI beside it, or the other way around. Past the end of its scale a gauge gives no number (spec rule 5) */
  D.say = function (q, v, si, S) { if (!q.sc) return 'no reading: the scale is not known'; if (v == null) return 'no reading'; var use = D.inUse(q, S), pin = D.pinned(use, v); if (pin) return 'pinned at the ' + (pin > 0 ? 'top' : 'bottom') + ' of the scale'; return words(q, v, si) + (use === q.sc ? '' : ', on the red scale') + (D.atEnd(use, v) ? ', the ' + (D.atEnd(use, v) > 0 ? 'top' : 'bottom') + ' end of the scale' : ''); };
  function words(q, v, si) { if (!q.sc.log && Math.abs(v) < (q.sc.max - q.sc.min) * 1e-3) v = 0;   /* a hair beside zero is zero */
    var u = UNIT[code(q.sc)] || UNIT.none, a = num(v) + (u[0] ? ' ' + u[0] : ''), b = num(D.convert(v, q.sc)) + ' ' + u[1]; return u[2] === 1 && !u[3] ? a : si ? b + ' (' + a + ')' : a + ' (' + b + ')'; };
  D.range = function (q, si, S) { if (!q.sc) return 'Scale not known'; var u = D.inUse(q, S); return words(q, u.min, si) + ' to ' + words(q, u.max, si); };

  /* ---------- the set point on the tag of an alarm window, in the units in use ---------- */
  var VACUUM = { 137: 1, 139: 1 }, TAGS = [[/^(\d+)' (\d+)"$/, 2.54, 'CM'], [/^()([\d.\/]+)"( TOP)?$/, 2.54, 'CM'], [/^([+-])([\d.]+)"$/, 2.54, 'CM'], [/^(-?)([\d.]+)" H2O$/, 0.24909, 'KPA'], [/^()([\d.\/]+) PSIG?$/, 6.895, 'KPA'], [/^(NF\+)?([\d.]+) GPM$/, 3.785, 'L/MIN'], [/^()([\d.]+)°F$/, 5 / 9, '°C'], [/^()([\d,]+) #\/HR$/, 0.4536 / 1000, 'T/H'], [/^()([\d.]+) CU IN$/, 16.387, 'CM³'], [/^()([\d.]+) MMHOS$/, 1, 'µS']];
  D.tag = function (w, si) { var t = w.tag || '', k, m, q; if (!si) return t;
    for (k = 0; k < TAGS.length; k++) { q = TAGS[k]; m = q[0].exec(t); if (!m) continue; if (k === 0) return Math.round((m[1] * 12 + +m[2]) * q[1]) + ' CM';
      var mega = q[2] === 'KPA' && parseFloat(m[2]) >= 500, f = VACUUM[w.n] ? 3.386 : q[1], L = m[2].replace(/,/g, '').split('/').map(function (x) { return String(+((q[2] === '°C' ? x - 32 : +x) * f / (mega ? 1000 : 1)).toPrecision(3)); });
      return (m[1] || '') + L.join('/') + (q[2] === '°C' ? '' : ' ') + (mega ? 'MPA' : VACUUM[w.n] ? 'KPA' : q[2]) + (m[3] || ''); } return t; };

  /* ---------- the data display, spec 3.3b ---------- */
  /* the figures and the unit of one line of the list; four figures, or dashes when there is no reading or the gauge of it is pinned */
  D.data = function (d, S) { var v = S.x ? S.x[d.id] : null, u = UNIT[d.unit === 'psig' && d.max >= 500 ? 'MPa' : d.unit], x; if (v == null || (d.max && v > d.max)) return ['----', S.si ? u[1] : u[0]]; x = S.si ? (v + u[3]) * u[2] : v; return [x.toFixed(u[1] === 'MPa' && S.si ? 2 : Math.abs(x) >= 1000 ? 0 : 1), S.si ? u[1] : u[0]]; };
  /* what stands in the dark windows: [[small lines], figures, unit] for each of the two, or null for a dark one */
  D.windows = function (it, S) { if (!S.power || !S.disp) return [null, null]; if (it.kind === 'display') { var d = C.DATA[S.disp.i]; return [[rows(d.n + ' ' + up(T(d, S)), 3), '', '']].concat([[[]].concat(D.data(d, S))]); } return S.disp.held.map(function (i) { return i == null ? null : [[String(C.DATA[i].n)]].concat(D.data(C.DATA[i], S)); }); };
  /* what was pressed: the knob steps, a card in the large well jumps to its group, a card in the small well keeps the reading */
  D.displayHit = function (it, x, y, w, h) { x /= w; y /= h; var low = y > 0.45 && y < 0.9; if (it.kind === 'display') { if (x > 0.38 && x < 0.47 && y > 0.36 && y < 0.64) return { step: 1 }; if (low && x < 0.38) return { grp: x < 0.205 ? 0 : 1 }; if (low && x > 0.58) return { grp: y < 0.675 ? 2 : 3 }; return null; } return low && x < 0.38 ? { hold: 0 } : low && x > 0.58 ? { hold: 1 } : null; };

  /* ---------- which part draws which item ---------- */
  function T(it, S) { return S.learn ? it.learn : it.ind; }
  /* what is engraved on the steel. Where no photo lets us read a plate it stays black; the page says why. */
  D.unread = function (it) { return /NOT READ|NOT KNOWN/.test(it.ind || ''); };
  D.steel = function (it, S) { return D.unread(it) ? '' : up(T(it, S)).replace(/\s*\([^)]*\)/g, ''); };
  D.seed = function (id) { var h = 7, k; for (k = 0; k < id.length; k++) h = (h * 31 + id.charCodeAt(k)) % 99991; return h; };
  function up(s) { return String(s || '').toUpperCase(); }
  function rows(s, k) { var w = String(s).split(' '), L = [''], m = Math.max(8, s.length / k); w.forEach(function (x) { var i = L.length - 1; if (L[i] && (L[i] + ' ' + x).length > m * 1.15 && L.length < k) L.push(x); else L[i] = L[i] ? L[i] + ' ' + x : x; }); return L; }
  var HALF = { rod: 160, power: 124 };
  /* the face of a one pointer instrument: { fn, o, sc, half } */
  D.face = function (it, S) {
    var q = it.g[0], sc = D.scale(q.sc, S.si), u = q.sc ? UNIT[code(q.sc)] : UNIT.none, pu = S.si ? u[5] : u[4], t = T(q, S), id = it.id, f = { sc: sc, half: 122, fn: P.ge, o: {} };
    if (it.kind === 'bigdial') { f.fn = P.big; f.half = 135; f.o = { unit: [up(t), pu] }; }
    else if (it.kind === 'meter' && /^sur/.test(id)) { f.fn = P.wh; f.half = 74; f.sc = { min: -0.4, max: 4, step: 1, minor: 0.1, at: [-0.4, 0, 1, 2, 3, 4], unit: 'dpm' }; f.o = { top: 'START UP RATE', unit: ['DECADES PER MINUTE'] }; }
    else if (it.kind === 'meter' && !/^rm-/.test(id)) { f.fn = P.half; f.half = 44; f.o = { ends: ['CLOSED', 'OPEN'], top: ['VALVE', 'POSITION'] }; }
    else if (it.kind === 'meter') { f.half = 120; f.o = { powers: 1, title: ['RADIATION'], unit: [pu, 'POWERS OF TEN'], num: 0.18, limit: D.value(it.limit, q.sc, S.si) }; }
    else if (it.face === 'rod') { f.half = 160; f.o = { hub: 'dark', title: ['ROD TRAVEL'], unit: [S.si ? 'CENTIMETERS' : 'INCHES', 'IN      OUT'], num: 0.125 }; }
    else if (it.face === 'amps') { f.o = { omit: [100], num: 0.12, red: { min: 0, max: 150, step: 30 }, unit: ['A-C', 'AMPERES'], tag: ['2', '10'] }; f.sc = { min: 0, max: 600, step: 100, minor: 10, curve: P.AMPS, unit: 'A' }; }
    else if (it.face === 'power') { f.fn = P.wh; f.half = 124; f.o = { top: 'POWER RANGE', unit: ['%', 'FULL POWER'], arc: [118, 150], skip0: 1 }; }
    else if (/^cnt_567/.test(id)) { f.half = 120; f.o = { powers: 1, title: ['INTERMEDIATE', 'RANGE LEVEL'], unit: ['AMPERES', 'POWERS OF TEN'], num: 0.13 }; }
    else if (/^cnt/.test(id)) { f.half = 120; f.o = { title: ['COUNTING RATE'], unit: ['COUNTS', 'PER SEC'], num: 0.105 }; }
    else if (/^kw/.test(id)) f.o = { unit: ['A-C', 'KILOWATTS'], tag: ['', '100'], num: 0.125, rn: 0.68 };
    else f.o = { title: rows(up(t), 2), unit: [pu], num: 0.14 };
    f.o.sc = f.sc; f.o.half = f.half; return f; };
  D.recScale = function (it) { return it.g[0].sc; };

  /* a lamp shows what the plant says and nothing else; it knows no switch. A black cap has no lamp behind it */
  function lit(it, S, j) { if (S.test[it.p]) return true; if (it.parts[j].c === 'k' && !it.parts[j].lamp) return S.down[it.id] === j; var l = S.lit[it.id]; if (l && (l.indexOf(j) >= 0 || (it.alt && l.length))) return true; return it.act === 'mom' && S.down[it.id] === j; }
  /* where each button of a set stands; the page uses the same table to find what was pressed */
  D.cells = function (it, w, h) { var m = it.parts.length, v = it.dir === 'v', cw = v ? w : w / m, ch = v ? h / m : h, lab = it.parts.some(function (p) { return p.l; }), bw = lab ? Math.min(cw - 3, ch * 0.76, 36) : Math.min(cw, ch, 38) - 2, bh = lab ? Math.min(ch, bw * 1.36) : bw; return it.parts.map(function (p, j) { return { x: v ? 0 : j * cw, y: v ? j * ch : 0, w: cw, h: ch, bx: (v ? 0 : j * cw) + (cw - bw) / 2, by: (v ? j * ch : 0) + (ch - bh) / 2, bw: bw, bh: bh }; }); };
  function set(it, S, w, h) { var L = it.parts, open = L.some(function (p) { return /OPEN/.test(p.l); }); return D.cells(it, w, h).map(function (c, j) { var p = L[j], on = lit(it, S, j), k = it.tab ? 'tab' : (/STOP/.test(p.l) && open) || p.c === 'p' ? 'push' : p.lamp && it.tiny ? 'dome' : it.id === 'bridge-scram' ? 'jewel' : p.lamp ? 'dome' : '', push = S.down[it.id] === j; return g(P.button(c.bw, c.bh, { t: p.l, c: p.c === 'p' ? 'w' : it.alt && !S.test[it.p] && S.lit[it.id] && S.lit[it.id].indexOf(1) >= 0 ? it.alt : p.c, k: k, tab: 'plate', on: on, lamp: p.lamp, collar: p.c === 'p' ? '#b23a30' : 0 }), 'translate(' + n(c.bx) + ' ' + n(c.by + (push ? 1 : 0)) + ')'); }).join(''); }
  function heaters(it, S, w, h, ph) { var L = it.banks, c = w / L.length, b = 21; return (ph ? U.rect(-3, -3, w + 6, h, 3, 'var(--red)') : '') + L.map(function (q, i) { var x = c * (i + 0.5), l = S.lit[it.id], t = S.test[it.p], on = l && l.indexOf(+q[0]) >= 0; function a(y, s) { return U.txt(x, y, s, 9.5, '#f6ead6', { b: 600 }); }
    return a(9, q[1]) + g(P.button(b, b, { c: 'w', lamp: 1, on: t || (l && !on) }), 'translate(' + n(x - b / 2) + ' 13)') + a(46, q[2]) + g(P.button(b, b, { c: q[3], lamp: 1, on: t || on }), 'translate(' + n(x - b / 2) + ' 50)') + g(P.plate(24, 13, { t: 'NO. ' + q[0], screws: false, max: 9 }), 'translate(' + n(x - 12) + ' 77)'); }).join(''); }
  var ROT = []; for (var r0 = 0; r0 < 22; r0++) ROT.push(-88 - r0 * 360 / 22);
  D.angles = function (it) { var k = it.pos.length, i, a = []; if (it.id === 'rod-sel') return ROT; if (it.id === 'start-run') return [-42, 0]; if (it.id === 'exh-fan') return [-72, 0, 72]; if (it.kind === 'telegraph') return [-132, -99, -66, -33, 0, 33, 66, 99, 132]; if (it.kind === 'tsel') return [-90, 90]; if (k === 1) return [0]; for (i = 0; i < k; i++) a.push(k === 2 ? -45 + i * 90 : -(k > 4 ? 60 : 45) + i * 2 * (k > 4 ? 60 : 45) / (k - 1)); return a; };

  function cover(w, h, phone) { if (phone) return ''; var z = Math.min(8, h * 0.2, w * 0.095); return U.rect(1, 1, w - 2, h - 2, 1.5, 'rgba(226,232,226,.42)', U.st('rgba(70,80,72,.75)', 1)) + U.rect(w * 0.12, -2, w * 0.16, 3.5, 1, '#8f8e84') + U.rect(w * 0.72, -2, w * 0.16, 3.5, 1, '#8f8e84') + g(P.plate(w * 0.9, z * 1.5, { t: 'NOT SIMULATED', screws: false, max: z }), 'translate(' + n(w * 0.05) + ' ' + n(h - z * 1.5 - 2) + ')'); }

  function dark(s) { return '<g style="--fr:var(--st);--frHi:var(--stHi);--frLo:var(--stLo)">' + s + '</g>'; }
  /* one instrument, without its name plates, in a box w by h */
  function core(it, S, w, h, ph) {
    var m, i = S.sw[it.id], q = it.g, t = D.steel(it, S), A, o, f, d = S.dem[it.id] || 0, dn = S.down[it.id] != null, nm = !(it.pa || it.pb) && !ph;
    switch (it.kind) {
      case 'dial': case 'meter': case 'bigdial': f = D.face(it, S); o = f.o; o.v = D.point(q[0], S); if (ph && o.title && it.kind === 'dial' && !/rod/.test(it.face || '')) o.title = []; if (f.fn === P.ge && Math.abs(w - h) > 2) { m = Math.min(w, h); return g(P.ge(m, m, o), 'translate(' + n((w - m) / 2) + ' ' + n((h - m) / 2) + ')') + (it.limit ? '<g class="al">' + g(P.button(20, 20, { c: 'r', k: 'dome', lamp: 1, on: !!(S.lit[it.id] || []).length }), 'translate(' + n(w - 21) + ' 1)') + '</g>' : ''); } return f.fn(w, h, o);
      case 'strip': return P.strip(w, h, { g: q.map(function (x) { var u = UNIT[x.sc ? code(x.sc) : 'none'], sc = x.sc ? D.scale(x.sc, S.si) : { min: 0, max: 100, step: 100, minor: 25, print: 1 }; return { sc: sc, name: ph || !x.sc ? '' : up(T(x, S)).slice(0, 20), unit: S.si ? u[5] : u[4], mul: x.sc && x.sc.unit === 'klb' && !S.si ? 1000 : 0, v: x.sc ? D.point(x, S) : 0, redp: false }; }) });
      case 'set': return it.pads ? P.pads(w, h, { on: dn, t: S.learn ? 'SHUT' : 'CLOSE' }) : set(it, S, w, h);
      case 'mush': return P.both(g(P.mush(32, 32), 'translate(' + n(w / 2 - 16) + ' ' + n((h - 32) / 2) + ')'), g(P.deep.mush(30, 38), 'translate(' + n(w / 2 - 15) + ' 1)'));
      case 'sw': if (it.round) return it.id === 'pzr-temp-sw' ? P.knob(w, h, { k: 'round', t: '', pos: it.pos, i: i || 0 }) : P.knob(w, h, { k: 'egg', pos: it.pos, at: D.angles(it), i: i || 0, cy: 0.61 }); o = P.pistol(w, h, { pos: it.pos, at: D.angles(it), i: i || 0, grip: it.id === 'rod-ctl-1' ? 'g' : it.id === 'rod-ctl-2' ? 'r' : 'k' }); return it.black ? '<g style="--fr:#242625;--frHi:#5a5c58;--frLo:#0c0d0d">' + o + '</g>' : o;
      case 'tknob': return P.knob(w, h, { k: 'round', t: it.tag || '', pos: it.pos, i: i || 0 });
      case 'rotary': A = D.angles(it); if (it.fc) return P.fclose(w, h, { c: it.fc, pos: it.pos, i: i || 0 }); if (it.id === 'rod-sel') return P.knob(w, h, { k: 'flute', pos: it.pos.map(function (p) { return p.length > 3 ? p.slice(0, 1) : p; }), at: A, i: i || 0, cy: 0.5, rl: 0.445, pz: 8.4 });
        if (it.id === 'pzr-lvl-sel') return P.knob(w, h, { k: 'bar', t: nm ? rows(t, 2) : '', pos: it.pos, at: A, i: i || 0 });
        if (it.id === 'exh-fan') return (nm ? P.plate(w, 20, { t: rows(t, 2), screws: false, max: 9 }) : '') + g(P.knob(w, h - (nm ? 22 : 0), { k: 'plain', pos: it.pos, at: A, i: i || 0, cy: 0.62, rl: 0.4, z: 9, pz: 8.5 }), nm ? 'translate(0 22)' : '');
        o = nm ? h * 0.2 : 0; return (nm ? P.plate(w, o - 2, { t: rows(t, t.length > 14 ? 2 : 1), screws: false, max: o * 0.6 }) : '') + g(P.knob(w, h - o, { k: 'oval', pos: it.pos, at: A, i: i || 0, wide: 1, cy: 0.62 }), 'translate(0 ' + n(o) + ')');
      case 'station': return dark(P.station(w, h, { t: ph ? '' : it.tag || '', i: i || 0, l: S.g[q[0].id], r: d, dem: d }));
      case 'loader': return dark(P.loader(w, h, { t: ph ? '' : it.tag || '', l: S.g[q[0].id], dem: d }));
      case 'heaters': return heaters(it, S, w, h, ph);
      case 'scram': m = Math.min(w, h); f = g(P.guard(m, m, { k: it.id === 'fast-insert' ? 'fast' : it.id === 'gen-alarm' ? 'alarm' : 'scram', on: dn }), 'translate(' + n((w - m) / 2) + ' ' + n((h - m) / 2) + ')'); return it.id === 'fast-insert' ? P.both(f, g(P.deep.fast(m, h, { on: dn }), 'translate(' + n((w - m) / 2) + ' 0)')) : f;
      case 'plate': return P.plate(w, h, { t: rows(t, h > 24 ? 2 : 1), red: it.red, max: h * 0.6 });
      case 'card': return it.paper ? U.rect(1.5, 2, w, h, 0, 'rgba(0,0,0,.25)') + U.rect(0, 0, w, h, 0, '#eee8d4') + U.block(w / 2, h / 2, it.ind.split('|'), w - 6, h - 6, 10, '#29281f') : P.card(w, h, { lines: it.ind.split('|') });
      case 'display': case 'display2': return P.display(w, h, { t: D.windows(it, S) });
      case 'telegraph': return P.telegraph(w, h, { i: i, order: S.order });
      case 'tsel': return P.disc(w, h, { t2: it.id === 'tel-station' ? 'STATION IN CONTROL' : 'TRANSMITTER', pos: it.pos, at: [0, 90], i: i || 0 });
      case 'rpm': return P.shaft(w, h, { v: Math.max(-130, Math.min(130, D.point(q[0], S))), revs: S.revs });
      case 'lever': o = { c: it.astern ? 'r' : 'k', t: it.astern ? 'ASTERN' : 'AHEAD', v: d / 100, on: d < 2 ? 0 : d > 98 ? 1 : -1 }; return P.lever(w, h, o);
      case 'clock': return P.clock(w, h, { hh: S.hh, mm: S.mm, ss: 0 });
      case 'recorder': var US = { g: S.g, sw: S.sw, si: 0 }, big = it.maker === 'HONEYWELL', pp = S.paper || { t: 0, rows: {} };
        o = { v: q.map(function (x) { return D.point(x, US); }), now: pp.t, span: D.paperSpan(it), ink: q.map(function (x, k) { return (pp.rows[it.id] || []).map(function (r) { return [r[0], r[k + 1] == null ? null : Math.max(0, Math.min(1, (r[k + 1] - x.sc.min) / (x.sc.max - x.sc.min)))]; }); }) };
        if (big) return P.honeywell(w, h, o); if (it.maker) return P.westronics(w, h, o);
        o.v = q.map(function (x) { return (D.point(x, US) - x.sc.min) / (x.sc.max - x.sc.min) * 150; }); o.sc = q[0].sc; o.brand = ['', 'INCHES']; return P.westronics(w, h, o);
      case 'win': var s = S.win[it.n], on = S.test[it.p] || s, tg = D.tag(it, S.si); return P.window(w, h, { no: ph ? '' : String(it.n), tag: ph ? '' : tg, t: up(T(it, S)), red: it.red, on: on && s !== 'new' }) + (s === 'new' ? '<g class="flash">' + P.window(w, h, { no: String(it.n), tag: tg, t: up(T(it, S)), red: it.red, on: 1 }) + '</g><g class="newtag">' + g(P.plate(28, 12, { t: 'NEW', screws: false, red: 1, max: 9 }), 'translate(' + n(w / 2 - 14) + ' 11)') + '</g>' : '');
    } return ''; }
  /* with its plates; ph: the phone card, where the name is page text */
  D.item = function (it, S, ph) { var k = P.seed = D.seed(it.id), s = item(it, S, ph); P.seed = 0; k = k % 7 % 3; return k ? '<g style="--fr:var(--fr' + (k > 1 ? 'A' : 'B') + ')">' + s + '</g>' : s; };
  function item(it, S, ph) {
    var pa = it.pa || 0, pb = it.kind === 'lever' ? 0 : it.pb || 0, h = it.h - pa - (it.pb || 0), t = it.kind === 'tsel' || it.kind === 'win' ? '' : D.steel(it, S), blank = D.unread(it) && it.kind !== 'plate', s = g(core(it, S, it.w, h, ph) + (it.cover ? cover(it.w, h, ph) : ''), ph || !pa ? '' : 'translate(0 ' + pa + ')'); if (ph) return s;
    if (pa && (t || blank)) s += pl0(pa, 0, it.pl && it.pl[0]); if (pb && t) s += pl0(pb, it.h - pb + 2, it.pl && it.pl[1]); return s;
    function pl0(H, y, own) { if (own) t = up(own[S.learn ? 1 : 0]); if (blank) return g(P.plate(it.w * 0.8, H - 2, { t: ' ', screws: it.w * 0.8 > 70 && H > 13 ? undefined : false }), 'translate(' + n(it.w * 0.1) + ' ' + n(y) + ')'); var L = rows(t, H > 13 && t.length > 14 ? 2 : 1), W = Math.min(it.w, Math.max(it.w * 0.55, L.reduce(function (a, b) { return Math.max(a, b.length); }, 0) * (H - 2) / L.length * 0.48 + 10)); return g(P.plate(W, H - 2, { t: L, screws: W > 70 && H > 13 ? undefined : false, max: H * 0.62, arrows: it.id === 'bridge-scram' }), 'translate(' + n((it.w - W) / 2) + ' ' + n(y) + ')'); } }
  D.phoneBox = function (it) { return { w: it.w, h: it.h - (it.pa || 0) - (it.pb || 0) }; };

  /* ---------- pointers: turn the parts already drawn, do not draw again ---------- */
  D.move = function (el, it, S) { var N = el._nd || (el._nd = Array.prototype.slice.call(el.querySelectorAll('.nd'))); N.forEach(function (x) { var i = +x.getAttribute('data-g'), a, q = it.g && it.g[i], v, sc, r, tf;
      if (it.kind === 'station' || it.kind === 'loader') { a = x.getAttribute('data-y').split(' '); tf = 'translate(0 ' + n(a[0] - Math.max(0, Math.min(100, (i ? S.dem[it.id] : S.g[it.g[0].id]) || 0)) / 100 * a[1]) + ')'; }
      else if (it.kind === 'telegraph') return; else if (!q || !q.sc) return;
      else if (x.hasAttribute('data-c')) { a = x.getAttribute('data-c'); if (it.kind === 'rpm') r = Math.max(-130, Math.min(130, D.point(q, S))) * 0.905; else { var f = el._f && el._f.k === (S.si ? 1 : 0) ? el._f : (el._f = D.face(it, S)); f.k = S.si ? 1 : 0; r = P.angle(f.sc, D.point(q, S), f.half); } tf = 'rotate(' + n(r) + ' ' + a + ')'; }
      else if (x.hasAttribute('data-y')) { a = x.getAttribute('data-y').split(' '); sc = D.scale(q.sc, S.si); v = (D.point(q, S) - sc.min) / (sc.max - sc.min); tf = 'translate(0 ' + n(a[0] - Math.max(-0.01, Math.min(1.02, v)) * a[1]) + ')'; }
      else { a = x.getAttribute('data-x').split(' '); v = S.g[q.id] == null ? 0 : (S.g[q.id] - q.sc.min) / (q.sc.max - q.sc.min); tf = 'translate(' + n(+a[0] + Math.max(0, Math.min(1, v)) * a[1]) + ' 0)'; }
      if (x._t !== tf) { x._t = tf; x.setAttribute('transform', tf); } }); };

  /* ---------- the painted diagram ---------- */
  var SOL = P.raised, R = function (w, h, r) { return 'M' + n(r) + ' 0H' + n(w - r) + 'Q' + n(w) + ' 0 ' + n(w) + ' ' + n(r) + 'V' + n(h - r) + 'Q' + n(w) + ' ' + n(h) + ' ' + n(w - r) + ' ' + n(h) + 'H' + n(r) + 'Q0 ' + n(h) + ' 0 ' + n(h - r) + 'V' + n(r) + 'Q0 0 ' + n(r) + ' 0Z'; };
  D.shape = function (s, S) {
    var w = s.w, h = s.h, c = C.SYS[s.sys].color, t = s.label || '', k = s.kind, d = '', x, lab = 1, m = Math.min(w, h);
    if (k === 'circle' || k === 'node') { d = U.circ(w / 2 + 1.2, h / 2 + 2, m / 2, 'rgba(0,0,0,.3)') + U.circ(w / 2, h / 2, m / 2, c, U.st('rgba(0,0,0,.3)', 0.7)) + (k === 'circle' ? U.path('M' + n(w * 0.18) + ' ' + n(h * 0.5) + 'l' + n(w * 0.16) + ' ' + n(-h * 0.16) + 'l' + n(w * 0.16) + ' ' + n(h * 0.32) + 'l' + n(w * 0.16) + ' ' + n(-h * 0.32) + 'l' + n(w * 0.16) + ' ' + n(h * 0.16), 'none', U.st('rgba(255,255,255,.4)', 2)) : ''); }
    else if (k === 'dome') d = SOL('M0 ' + n(w * 0.35) + 'Q0 0 ' + n(w / 2) + ' 0T' + n(w) + ' ' + n(w * 0.35) + 'V' + n(h - w * 0.35) + 'Q' + n(w) + ' ' + n(h) + ' ' + n(w / 2) + ' ' + n(h) + 'T0 ' + n(h - w * 0.35) + 'Z', c).replace(/T([\d.]+) ([\d.]+)V/g, function (_, a, b) { return 'Q' + a + ' 0 ' + a + ' ' + b + 'V'; }).replace(/T0 ([\d.]+)Z/g, function (_, b) { return 'Q0 ' + n(h) + ' 0 ' + b + 'Z'; });
    else if (k === 'capsule') d = SOL(R(w, h, m * 0.42), c); else if (k === 'hatch') { d = SOL(R(w, h, 4), c); for (x = 9 - h; x < w; x += 9) { var x0 = Math.max(2, x), x1 = Math.min(w - 2, x + h); d += U.path('M' + n(x0) + ' ' + n(x0 - x) + 'L' + n(x1) + ' ' + n(x1 - x) + 'M' + n(x0) + ' ' + n(h - x0 + x) + 'L' + n(x1) + ' ' + n(h - x1 + x), 'none', U.st('rgba(20,14,40,.5)', 1)); } }
    else if (k === 'pump' || k === 'pumph') d = P.pump(w, h, { c: c, t: t }), lab = 0; else if (k === 'valve') d = P.valve(w, h, { c: c, t: t }), lab = 0;
    else if (k === 'boiler') d = P.boiler(w, h, {}); else if (k === 'pzr') d = P.pressurizer(w, h, { lamps: false }); else if (k === 'reactor') d = P.reactor(w, h); else if (k === 'check') d = P.check(w, h, { c: c });
    else if (k === 'hp') d = SOL('M0 ' + n(h * 0.3) + 'L' + n(w) + ' 0V' + n(h) + 'L0 ' + n(h * 0.7) + 'Z', c); else if (k === 'lp') d = SOL('M0 0L' + n(w * 0.5) + ' ' + n(h * 0.25) + 'L' + n(w) + ' 0V' + n(h) + 'L' + n(w * 0.5) + ' ' + n(h * 0.75) + 'L0 ' + n(h) + 'Z', c);
    else if (k === 'cond') d = SOL('M0 0H' + n(w) + 'V' + n(h * 0.62) + 'Q' + n(w * 0.5) + ' ' + n(h * 1.38) + ' 0 ' + n(h * 0.62) + 'Z', c); else if (k === 'ejector') d = SOL('M0 0H' + n(w * 0.42) + 'L' + n(w * 0.5) + ' ' + n(h * 0.3) + 'L' + n(w) + ' ' + n(h * 0.18) + 'V' + n(h * 0.82) + 'L' + n(w * 0.5) + ' ' + n(h * 0.7) + 'L' + n(w * 0.42) + ' ' + n(h) + 'H0Z', c);
    else if (k === 'horn') d = SOL('M0 0H' + n(w) + 'L' + n(w * 0.68) + ' ' + n(h) + 'H' + n(w * 0.32) + 'Z', c); else if (k === 'funnel') d = SOL('M0 0H' + n(w) + 'L' + n(w * 0.62) + ' ' + n(h) + 'H' + n(w * 0.38) + 'Z', c);
    else if (k === 'brk') d = P.breaker(w, h, { on: s.lit !== 0 }), lab = 0; else if (k === 'frame' && s.sheet) d = P.sheet(w, h); else if (k === 'frame') d = U.rect(0, 0, w, h, 4, 'rgba(255,255,255,.16)', U.st('rgba(0,0,0,.28)', 1.4));
    else if (k === 'batt') { d = SOL(R(w, h, 1), c); for (x = 0; x < 5; x++) d += U.rect(w * (0.12 + x * 0.17), h * (x % 2 ? 0.3 : 0.15), 2.4, h * (x % 2 ? 0.4 : 0.7), 0, '#1d1710'); }
    else if (k === 'xfmr') { d = SOL(R(w, h, 2), c); for (x = 0; x < 4; x++) d += U.circ(w * 0.33, h * (0.22 + x * 0.18), h * 0.08, 'none', U.st('#f0e4c8', 1.6)) + U.circ(w * 0.67, h * (0.22 + x * 0.18), h * 0.08, 'none', U.st('#f0e4c8', 1.6)); } else d = SOL(R(w, h, 1), c);
    if (s.flip) d = g(d, 'translate(' + n(w) + ' 0) scale(-1 1)').replace(/<text/g, '<text data-flip="1"'); if (k === 'pumph' && s.flip) { d = g(P.pump(w, h, { c: c }), 'translate(' + n(w) + ' 0) scale(-1 1)'); if (t) lab = 1; }
    if (s.rot) { d = (s.rot % 180 ? 'x' : '') + d; if (d[0] === 'x') { d = g(d.slice(1), 'rotate(' + s.rot + ' ' + n(w / 2) + ' ' + n(h / 2) + ')'); } else d = g(d, 'rotate(' + s.rot + ' ' + n(w / 2) + ' ' + n(h / 2) + ')'); }
    if (t && lab && k !== 'valve') { var tw = Math.min(w * 0.94, Math.max(16, t.length * 5.4 + 6)), th = Math.min(h * 0.8, t.length * 5 > w ? 20 : 12), y = s.ly != null ? s.ly : (h - th) / 2; d += g(P.plate(tw, th, { t: t.length * 5 > w ? rows(t, 2) : t, screws: false, max: 9 }), 'translate(' + n((w - tw) / 2) + ' ' + n(y) + ')'); }
    return d; };
  /* a pipe that ends just short of its pump is carried on to it */
  function reach(l) { var p = l.pts.map(function (q) { return q.slice(); }); [[0, 1], [p.length - 1, p.length - 2]].forEach(function (e) { var a = p[e[0]], b = p[e[1]]; if (a[1] !== b[1]) return; C.SHAPES.forEach(function (s) { if (s.p !== l.p || s.area !== l.area || !/^pump/.test(s.kind) || a[1] < s.y - 6 || a[1] > s.y + s.h + 6) return; var m = Math.min(s.w, s.h) * 0.46, L = s.x + (s.flip ? s.w - m : m * 0.3), R = s.x + (s.flip ? s.w - m * 0.3 : s.w - 2); if (a[0] < s.x + 2 && s.x - a[0] < 34 && b[0] < a[0]) a[0] = L; else if (a[0] > s.x + s.w - 2 && a[0] - s.x - s.w < 34 && b[0] > a[0]) a[0] = R; }); }); return p; }
  D.line = function (l) { return P.run(reach(l), C.SYS[l.sys].color, l.w, { arrow: l.arrow }); };

  /* ---------- one board: sheet metal, diagram, instruments. Every live thing gets its own group. ---------- */
  D.UP = 1400; D.DESK = 700; D.GAP = 34; D.DY = D.UP + D.GAP; D.H = D.DY + D.DESK + 46;
  D.MARGIN = 118;
  /* the sides of the ship, over the console; what stands around it is nss_console_room.js */
  D.room = function (W) { var p3 = C.PANELS.filter(function (q) { return q.p === 3; })[0].x; return (NSS.room ? NSS.room.draw(W) : '') + [['STBD', 284], ['PORT', 1152]].map(function (q) { return U.txt(p3 + q[1], -88, q[0], 38, '#2f3832', { b: 700, ls: 4 }); }).join(''); };
  D.board = function (ps, S) { var p0 = C.PANELS.filter(function (q) { return q.p === ps[0]; })[0], W = p0.w, has = function (o) { return ps.indexOf(o.p) >= 0; }, s, k; function put(o, inner, cls, more) { return '<g class="' + cls + '" transform="translate(' + n(o.x) + ' ' + n(o.y + (o.area === 'desk' ? D.DY : 0)) + ')" ' + (more || '') + '>' + inner + '</g>'; }
    /* the sheets meet in thin dark lines; the wings and corners turn toward the operator and take less light */
    var a = p0.p > 1 ? -7 : 0, wd = W - a + (p0.p < 6 ? 7 : 0), fold = D.UP + D.GAP / 2, turn = { 1: 0.12, 2: 0.07, 5: 0.07, 6: 0.12 }[p0.p] || 0;
    s = U.rect(a, 0, wd, fold, 0, 'var(--panel)') + U.rect(a, 0, wd, fold, 0, 'url(#nsPan)') + U.rect(a, 0, wd, 2.5, 0, 'rgba(255,255,255,.55)') + U.rect(a, fold, wd, D.DESK + D.GAP / 2, 0, 'var(--panelHi)') + U.rect(a, fold, wd, D.DESK + D.GAP / 2, 0, 'url(#nsPan)') + (turn ? U.rect(a, 0, wd, D.DY + D.DESK, 0, 'rgba(18,34,26,' + turn + ')', 'class="turn"') : '') +
      U.rect(a, fold - 1.5, wd, 3, 0, '#2b302b', 'class="joint"') + U.rect(a, fold + 1.5, wd, 1.6, 0, 'rgba(255,255,255,.6)') + (a ? U.rect(a - 1.5, 0, 3, D.DY + D.DESK, 0, '#2b302b', 'class="joint"') + U.rect(a + 1.5, 0, 1, D.DY + D.DESK, 0, 'rgba(255,255,255,.4)') : '') +
      U.rect(a, D.DY + D.DESK, wd, 46, 0, '#2f342f') + U.rect(a, D.DY + D.DESK + 10, wd, 22, 0, 'url(#nsRail)');
    for (k = 160; k < W; k += 520) s += U.rect(k, D.DY + D.DESK + 4, 16, 34, 3, '#77766d');
    [[16, 16], [W - 16, 16], [16, D.UP - 16], [W - 16, D.UP - 16], [16, D.DY + 14], [W - 16, D.DY + 14], [16, D.DY + D.DESK - 14], [W - 16, D.DY + D.DESK - 14]].forEach(function (q) { s += U.screw(q[0], q[1], 5, { c: 'var(--panel)' }); });
    s += C.SHAPES.filter(function (o) { return has(o) && o.kind === 'frame'; }).map(function (o) { return put(o, D.shape(o, S), 'sh'); }).join('') + C.LINES.filter(has).map(function (l) { return '<g class="ln"' + (l.area === 'desk' ? ' transform="translate(0 ' + D.DY + ')"' : '') + ' data-tip="' + U.esc(l.ind + '|' + l.learn).replace(/"/g, '&quot;') + '">' + D.line(l) + '</g>'; }).join('');
    s += C.SHAPES.filter(function (o) { return has(o) && o.kind !== 'frame'; }).map(function (o) { return put(o, D.shape(o, S), 'sh', (o.works ? 'data-works="' + o.works + '" ' : '') + 'data-tip="' + U.esc((o.ind || '') + '|' + (o.learn || '')).replace(/"/g, '&quot;') + '"'); }).join('');
    return s + C.ITEMS.concat(C.WINDOWS).filter(has).map(function (it) { return put(it, '', 'it', 'data-id="' + it.id + '"'); }).join(''); };
})(typeof globalThis !== 'undefined' ? globalThis : this);
