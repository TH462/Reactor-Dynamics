#!/usr/bin/env node
/* Builds the NS Savannah booklet from booklet.md:   NODE_PATH=<Reactor_Dynamics>/node_modules node Blueprint/nss_booklet/build.js
 *   <out>/index.html    the booklet (no script, no outside request); pictures stand in <out>/img (made by pictures.js from the HAER scans, which are not in the repo)
 *   <out>/ns-savannah-booklet.pdf, page_01.png ..., contact_sheet.png   (left out with --html)
 *   --site              after that, the website's copy: nss-booklet.html, site/nss-booklet.pdf and the pictures site/shots/nss-* (THE WEBSITE, at the end)
 * <out> is BOOKLET_OUT, or nss-booklet in the temporary folder. The ship is drawn by ../nss_ship/savannah_side.js (or SHIP=<file>).
 * A page finds its layout by the HAER sheets its [Picture: ...] line names, never by its number or title, so pages may move.
 * Captions stand in the text as "> picture: words", with {red} and so on for a patch of color; the script adds no words of its own.
 * HTML comments are dropped; [square bracket] lines steer the layout and are not printed. Each build checks that no text is lost
 * and that no page is too full. */
const fs = require('fs'), path = require('path'), vm = require('vm'), os = require('os'), OUT = process.env.BOOKLET_OUT || path.join(os.tmpdir(), 'nss-booklet');
const MD = process.env.BOOKLET || path.join(__dirname, 'booklet.md'), SHIP = process.env.SHIP || path.join(__dirname, '..', 'nss_ship', 'savannah_side.js'), IMG = path.join(OUT, 'img'), SIZES = JSON.parse(fs.readFileSync(path.join(IMG, 'sizes.json')));
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const inl = s => { const keep = []; return esc(s).replace(/https?:\/\/[^\s]+/g, u => { const tail = (u.match(/[.,;]+$/) || [''])[0]; u = u.slice(0, u.length - tail.length); keep.push(`<a href="${u}">${u.replace(/^https?:\/\//, '').replace(/([\/?=_-])/g, '$1<wbr>')}</a>${tail}`); return `\u0001${keep.length - 1}\u0001`; }).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\*(.+?)\*/g, '<em>$1</em>').replace(/\u0001(\d+)\u0001/g, (q, i) => keep[i]).replace(/\{(\w+)\}/g, '<i class="sw $1"></i>').replace(/(\d) (ft|in|lb|knots|mph|psi|MPa|°F|°C|km|m|kg|cm)\b/g, '$1\u00a0$2'); };

/* ---------- reading the text ---------- */
const raw = fs.readFileSync(MD, 'utf8').replace(/<!--[\s\S]*?-->/g, '').replace(/[ \t]+$/gm, '');
const CAP = {};
function blocks(txt) {
  const L = txt.split('\n'), out = []; let i = 0;
  while (i < L.length) {
    const l = L[i]; if (!l.trim() || /^---+$/.test(l)) { i++; continue; }
    if (/^\[/.test(l)) { let t = l; while (!/\]$/.test(t) && i + 1 < L.length && L[i + 1].trim()) t += ' ' + L[++i]; i++; out.push({ t: /^\[box/i.test(t) ? 'box' : 'pic', s: t }); continue; }
    { const m = l.match(/^> (\w+): (.*)$/); if (m) { CAP[m[1]] = m[2]; i++; continue; } }
    if (/^#{3,}\s/.test(l)) { out.push({ t: 'h3', s: l.replace(/^#+\s*/, '') }); i++; continue; }
    if (/^\|/.test(l)) { const r = []; while (i < L.length && /^\|/.test(L[i])) r.push(L[i++].replace(/^\||\|$/g, '').split('|').map(q => q.trim())); out.push({ t: 'table', head: r[0].some(Boolean) ? r[0] : null, rows: r.slice(2) }); continue; }
    if (/^\s*(\* |\d+\. )/.test(l)) { const ol = /^\s*\d/.test(l), items = []; while (i < L.length && /^\s*(\* |\d+\. )/.test(L[i])) { const m = L[i++].match(/^(\s*)(?:\*|\d+\.) (.*)$/); if (m[1] && items.length) items[items.length - 1].sub.push(m[2]); else items.push({ s: m[2], sub: [] }); } out.push({ t: 'list', ol, items }); continue; }
    if (/^\*[^*].*\*$/.test(l) && /HAER|Photo|drawing|Drawn/.test(l)) { out.push({ t: 'credit', s: l.slice(1, -1) }); i++; continue; }
    const p = [l]; i++; while (i < L.length && L[i].trim() && !/^(\[|#|>|\||\* |\d+\. |---)/.test(L[i])) p.push(L[i++]); out.push({ t: 'p', s: p.join(' ') });
  } return out;
}
const pages = raw.split(/^## Page /m).slice(1).map(q => { const [h, ...r] = q.split('\n'), b = blocks(r.join('\n')), k = b.findIndex(x => x.t === 'box'), main = k < 0 ? b : b.slice(0, k), box = k < 0 ? null : b.slice(k + 1); return { title: h.replace(/^\d+\.\s*/, ''), main, box }; });
const pics = b => (b || []).filter(q => q.t === 'pic').map(q => q.s).join(' '), sheetsOf = s => new Set((s.replace(/Do not use[^.\]]*/gi, '').match(/sheets? [\d, and]+/gi) || []).flatMap(q => q.match(/\d+/g) || []).map(Number));

/* ---------- pieces ---------- */
/* name: file, alternative text, short line under it */
const PIC = {
  cut: 'The ship cut down the middle, bow at the right, with the reactor, the engine room, the control room, the propeller, the passenger rooms and the cargo holds in color and labeled',
  deckProm: 'Plan of the promenade deck: pool, veranda with bar, card room and main lounge, and the hatch above the reactor',
  side: 'The reactor compartment seen from the side, bow at the left: the pressurizer in front of the reactor, the control rod machinery above it, the containment around them',
  gone: 'The same view of the reactor compartment, with the whole reactor and the tower of the control rod machinery striped as removed',
  core: 'The reactor cut open: control rods, fuel, and the flow of the water', rod: 'A control rod cut across: the shape of a cross', fuel: 'One fuel bundle cut across: four square groups of 41 tubes around a center shaft',
  steam: 'The engine room as a flow drawing: steam in yellow, water in blue, sea water in green', boil: 'The reactor, the two steam generators, the pressurizer, the pumps and the pipes between them',
  consB: 'The console seen toward starboard, with a man for scale', consP: 'The console seen toward port', photo: 'Color photograph of the reactor panel of the console',
  roll: 'Two views of the ship from the front in waves: rolling with the fins in, steady with the fins out',
};
const cap = (k, c) => CAP[k] ? `<p class="cap ${c || ''}">${inl(CAP[k])}</p>` : '';
const fig = (k, cls) => { const z = SIZES[k], big = z.big ? k + '_large.webp' : k + '.webp', im = `<img src="img/${k}.webp" width="${z.w}" height="${z.h}" alt="${PIC[k]}">`; return `<figure class="${cls || ''} f-${k}"><a class="pic" href="img/${big}" title="Open the larger picture">${k === 'cut' ? `<span class="half a">${im}</span><span class="half b">${im.replace(/alt="[^"]*"/, 'alt="The same drawing, the half toward the bow"')}</span>` : im}</a>${cap(k)}</figure>`; };
/* letters and colors of the parts, as on the sheets */
const CON = [[/left end/i, 'A'], [/left corner/i, 'B'], [/^middle/i, 'C D'], [/right corner/i, 'E'], [/right end/i, 'F']];
const tag = (l, c) => l.split(' ').map(q => `<i class="tag ${c || ''}">${q}</i>`).join('');
function html(b, o) { o = o || {}; switch (b.t) {
  case 'p': return `<p>${inl(b.s)}</p>`; case 'h3': return `<h3>${inl(b.s)}</h3>`;
  case 'table': return `<table class="${b.head ? 'wide' : 'facts'} c${b.rows[0].length}">${b.head ? `<thead><tr>${b.head.map(q => `<th scope="col">${inl(q)}</th>`).join('')}</tr></thead>` : ''}<tbody>${b.rows.map(r => `<tr>${r.map((q, i) => i ? `<td>${inl(q)}</td>` : `<th scope="row">${inl(q)}</th>`).join('')}</tr>`).join('')}</tbody></table>`;
  case 'list': { const e = b.ol ? 'ol' : 'ul'; let keyed = false; const li = b.items.map(q => { const name = (q.s.match(/^\*\*(.+?)\*\*/) || [])[1] || '', k = (o.key || []).find(x => x[0].test(name)); if (k) keyed = true; const sw = q.s.match(/^\{(\w+)\} /); if (sw) { keyed = true; return `<li><i class="sw ${sw[1]}"></i><span>${inl(q.s.slice(sw[0].length))}</span></li>`; } return `<li>${k ? `<span class="tags">${tag(k[1], k[2])}</span>` : ''}<span>${inl(q.s)}</span>${q.sub.length ? `<ul>${q.sub.map(x => `<li>${inl(x)}</li>`).join('')}</ul>` : ''}</li>`; }).join(''); return `<${e}${keyed ? ' class="keyed"' : ''}>${li}</${e}>`; }
  case 'credit': return ''; } return ''; }
const notes = [];
/* a credit must name the collection and say who made the colors */
const credit = (b, used, where) => b.filter(q => q.t === 'credit').map(q => { const s = q.s; if (/^HAER DC-64, sheet/.test(s) && (!/Historic American Engineering Record/.test(s) || (!/added for this booklet/i.test(s) && used.some(k => SIZES[k].colored)))) notes.push(`${where}: credit incomplete`); return `<p class="credit">${inl(s)}</p>`; });
const flow = (b, o) => b.map(q => html(q, o)).join('\n');

/* ---------- our ship ---------- */
const box = {}; vm.runInNewContext(fs.readFileSync(SHIP, 'utf8'), box); const S = box.Savannah, WL = S.WL, FT = 1.873;
const wave = (x0, x1, y) => { let d = `M${x0} ${y}`; for (let x = x0; x < x1; x += 14) d += 'q3.5 -1.5 7 0t7 0'; return d; };
const bar = () => { const x0 = 100, y = 436, T = (x, yy, t, a) => `<text x="${x}" y="${yy}" font-family="Helvetica Neue,Helvetica,Arial,sans-serif" font-size="14" fill="#12284a" text-anchor="${a || 'middle'}">${t}</text>`; let s = ''; for (let f = 0; f < 500; f += 50) s += `<rect x="${x0 + f * FT}" y="${y}" width="${50 * FT}" height="5" fill="${f / 50 % 2 ? '#fff' : '#12284a'}" stroke="#12284a" stroke-width=".8"/>`; for (let f = 0; f <= 500; f += 100) s += T(x0 + f * FT, y - 5, f); s += T(x0 + 500 * FT + 18, y + 1, 'feet', 'start'); const M = FT / .3048; for (let m = 0; m < 150; m += 10) s += `<rect x="${x0 + m * M}" y="${y + 9}" width="${10 * M}" height="5" fill="${m / 10 % 2 ? '#fff' : '#8d2a24'}" stroke="#8d2a24" stroke-width=".8"/>`; for (let m = 0; m <= 150; m += 50) s += T(x0 + m * M, y + 28, m); s += T(x0 + 150 * M + 18, y + 21, 'meters', 'start'); return s; };
const shipFile = (name, sea, scale) => { const h = scale ? 306 : 250; fs.writeFileSync(path.join(IMG, name), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="88 164 1146 ${h}">${S.draw()}${sea ? `<path d="${wave(88, 1234, WL)}V414H88Z" fill="#4d93b4" opacity=".42"/><path d="${wave(88, 1234, WL)}" fill="none" stroke="#2f6f8f" stroke-width=".9"/>` : ''}${scale ? bar() : ''}</svg>`); return h; };
const ship = (name, sea, scale, cls) => { const h = shipFile(name, sea, scale); return `<figure class="ship ${cls || ''}"><a class="pic" href="img/${name}" title="Open the larger picture"><img src="img/${name}" width="1146" height="${h}" alt="NS Savannah from the side, in color${scale ? ', with a scale bar in feet and meters' : ''}"></a></figure>`; };
function cover(p) {
  const t = p.main.filter(q => q.t === 'p').flatMap(q => q.s.split(/(?<=\*\*)\s+/)), lines = raw.split(/^## Page /m)[1].split('\n').slice(1).filter(q => q.trim() && !/^(\[|\*[^*]|---)/.test(q)).map(q => q.trim()), W = 1056, H = 816, k = .9, y0 = 560;
  let g = ''; for (let x = 24; x < W; x += 24) g += `M${x} 0V${y0}`; for (let y = 24; y < y0; y += 24) g += `M0 ${y}H${W}`;
  const art = `<svg class="art" viewBox="0 0 ${W} ${H}" role="img" aria-label="NS Savannah at sea, in front of one of her deck plans"><defs><linearGradient id="sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3f86a6"/><stop offset="1" stop-color="#0a2b44"/></linearGradient><linearGradient id="seaf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7fc0d8" stop-opacity=".12"/><stop offset=".22" stop-color="#3f86a6" stop-opacity=".2"/><stop offset=".5" stop-color="#1c5573" stop-opacity=".6"/></linearGradient></defs><path d="${g}" stroke="#8ec3e6" stroke-width=".5" opacity=".2"/><image href="img/lines.webp" x="-64" y="236" width="1180" height="${Math.round(1180 * SIZES.lines.h / SIZES.lines.w)}" opacity=".34"/><rect y="${y0}" width="${W}" height="${H - y0}" fill="url(#sea)"/><g transform="translate(${W / 2 - 661 * k} ${y0 - WL * k}) scale(${k})">${S.draw()}</g><path d="${wave(0, W, y0)}V${H}H0Z" fill="url(#seaf)"/><path d="${wave(0, W, y0)}" fill="none" stroke="#cfe8f2" stroke-width="1.2" opacity=".85"/><path d="${wave(0, W, y0 + 7)}" fill="none" stroke="#cfe8f2" stroke-width=".6" opacity=".4"/><path d="M978 ${y0 + 1}q24 -9 42 -1q-20 1 -27 5z" fill="#e8f5f8" opacity=".9"/></svg>`;
  const name = lines[0].replace(/\*\*/g, '').replace(/(Savannah)/, '<em>$1</em>');
  return `<section class="page cover" id="p1">${art}<div class="ct"><h1>${name}</h1>${lines.slice(1).map((q, i) => `<p class="${i ? 'sub' : 'lead'}">${inl(q)}</p>`).join('')}</div>${credit(p.main, [], 'Cover').join('')}</section>`;
}

/* ---------- layouts ---------- */
function body(p) {
  const text = p.main.filter(q => !['pic', 'credit'].includes(q.t)), note = pics(p.main), sh = sheetsOf(note), W = p.title, T = text.filter(q => q.t === 'table'), h2 = `<h2>${inl(p.title)}</h2>`, used = [], F = (k, c) => { used.push(k); return fig(k, c); }, cr = () => credit(p.main, used, W), at = re => text.findIndex(q => re.test(q.s || ''));
  if (sh.has(16) && sh.has(19)) { const i = at(/^These parts/); return ['comp', `<div class="up">${F('side')}<div class="text">${h2}${flow(text.slice(0, i))}</div></div><div class="low">${F('boil')}<div class="text">${flow(text.slice(i))}</div></div>${cr().join('')}`]; }
  if (sh.has(16)) { const i = at(/^On January 30/); return ['now', `${h2}<div class="split"><div class="text">${flow(text.slice(0, i))}</div><div>${F('gone')}${cr().join('')}<div class="text">${flow(text.slice(i))}</div></div></div>`]; }
  if (sh.has(2)) { let b = ''; if (p.box) { const bt = p.box.filter(q => !['pic', 'credit'].includes(q.t)), bu = []; const f = sheetsOf(pics(p.box)).has(21) ? (bu.push('roll'), fig('roll')) : ''; b = `<aside class="box">${f}<div>${flow(bt)}${credit(p.box, bu, W + ', box').join('')}</div></aside>`; }
    return ['cutpage', `${h2}<div class="top">${F('cut')}${cap('tap', 'tap')}${cr().join('')}</div><div class="text cols">${flow(text)}</div>${b}`]; }
  if (sh.has(4)) { const i = at(/^\*\*Cargo/); return ['deck', `${h2}${F('deckProm')}${cr().join('')}<div class="split"><div class="text">${flow(text.slice(0, i))}</div><div class="text">${flow(text.slice(i))}</div></div>`]; }
  if (sh.has(17)) return ['core', `<div class="left">${F('core')}</div><div class="right">${h2}<div class="text">${flow(text)}</div><div class="insets">${F('rod')}${F('fuel')}</div>${cr().join('')}</div>`];
  if (sh.has(20)) { const i = at(/^\*\*If the steam/); return ['steam', `<div class="left">${F('steam')}<div class="text">${flow(text.slice(i))}</div>${cr().join('')}</div><div class="right">${h2}<div class="text">${flow(text.slice(0, i))}</div></div>`]; }
  if (sh.has(18)) { const a = F('consB') + F('consP'), c = cr(); return ['console', `<div class="left"><div class="pair">${a}</div><div class="ph"><figure class="f-photo">${(used.push('photo'), fig('photo').replace(/<p class="cap[\s\S]*?<\/p>/, '').replace(/^<figure[^>]*>|<\/figure>$/g, ''))}</figure><div>${cap('photo', 'rows')}${cap('engines', 'rows')}${cap('nums', 'nums')}</div></div>${c.join('')}</div><div class="right">${h2}<div class="text">${flow(text, { key: CON })}</div></div>`]; }
  if (/color drawing/i.test(note)) return ['what', `${h2}<div class="split"><div class="text">${flow(text.filter(q => q.t !== 'table'))}</div><div>${flow(T)}</div></div>${ship('ship_scale.svg', false, true)}${cr().join('')}`];
  if (T.length > 1) { const i = text.indexOf(T[0]); return ['years', `${h2}<div class="split"><div class="text">${flow(text.slice(0, i + 1))}</div><div class="text">${flow(text.slice(i + 1))}</div></div>`]; }
  return [text.some(q => q.t === 'list' && q.items.some(x => /https?:/.test(x.s))) ? 'sources' : 'plain', `${h2}<div class="text cols">${flow(text)}</div>${cr().join('')}`];
}
const css = `
:root{--navy:#12284a;--ink:#1b2733;--dim:#46586a;--red:#8d2a24;}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%;text-size-adjust:100%}
body{margin:0;background:#c9d3da;color:var(--ink);font:400 15px/1.42 "Helvetica Neue",Helvetica,Arial,sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}
h1,h2,h3,p,ul,ol,figure,table{margin:0;padding:0}a{color:#1c5573}img{display:block;width:100%;height:auto}em{font-style:italic}
.page{position:relative;width:1056px;min-height:816px;margin:0 auto 22px;padding:40px 44px 46px;background:#fff;overflow:hidden}
.page::before{content:"";position:absolute;left:0;right:0;top:0;height:9px;background:var(--navy)}
.foot{position:absolute;left:0;right:0;bottom:0;height:27px;padding:0 44px;background:var(--red);border-top:2px solid #fff;outline:2px solid var(--red);display:flex;justify-content:space-between;align-items:center;color:#fff;font-size:12px}
h1 em,h2,h3,.foot span{font-family:Georgia,"Times New Roman",serif}.foot b{font-size:14px}
h2{color:var(--navy);font-size:35px;line-height:1.1;font-weight:400;margin-bottom:14px}h3{color:var(--navy);font-size:22px;line-height:1.2;font-weight:400;margin-bottom:8px}
.text>*+*{margin-top:9px}strong{color:var(--navy)}
.credit{font-size:12px;line-height:1.35;color:var(--dim)}.cap{font-size:13.5px;line-height:1.5;color:var(--navy);font-weight:600;margin-top:5px}.cap .sw{margin:0 5px 0 9px}.cap .sw:first-child{margin-left:0}.sw{display:inline-block;width:22px;height:13px;border:1.2px solid #1b2733;vertical-align:-1.5px;flex:none}.tap,.half.b{display:none}.half{display:block}.credit{margin-top:6px}
.cols{columns:2;column-gap:36px}.cols li,.cols h3{break-inside:avoid}.cols p{orphans:2;widows:2}
.split{display:grid;gap:36px}.pair{display:grid;grid-template-columns:1fr 1fr;gap:20px;align-items:end}
ul,ol{list-style:none}ul li,ol li{position:relative}li+li{margin-top:6px}
.keyed li{display:flex;gap:10px}.tags{flex:none;display:flex;gap:3px}.tag{display:grid;place-items:center;width:22px;height:22px;border-radius:50%;border:1.3px solid #1b2733;background:#fff;font:700 13px/1 "Helvetica Neue",Helvetica,Arial,sans-serif;color:#111}
.red{background:#e9695c}.redL{background:#f5b0a6}.yel{background:#f7cf4d}.yelL{background:#fae6a2}.blue{background:#74b4e4}.grn{background:#6fbd95}.vio{background:#b596df}.org{background:#f2a257}.navy{background:#4f6fa3}.tan{background:#e6d3a8}.pass{background:#f4bfd1}.gray{background:#9dabb5}.gone{background:repeating-linear-gradient(135deg,#6f86b4 0 3px,#fff 3px 6px)}.keyed .sw{margin-top:4px}
table{border-collapse:collapse;width:100%}th,td{text-align:left;vertical-align:top;padding:4.5px 0;border-bottom:1px solid #c4ced6}th+td,td+td,th+th{padding-left:14px}tbody th{font-weight:700;color:var(--navy)}thead th{color:var(--navy);border-bottom:2px solid var(--navy);vertical-align:bottom}.facts th{width:41%}.wide.c2 tbody th{width:150px}
.cover{padding:0;background:#0a2b44 linear-gradient(135deg,#123a5e,#0a2340);color:#fff}.cover::before{display:none}.art{position:absolute;inset:0;width:100%;height:100%;display:block}.ct{position:absolute;left:54px;top:50px}h1{font-size:88px;line-height:1;letter-spacing:1px}.lead{font-size:27px;margin-top:16px}.sub{font-size:19px;margin-top:8px;color:#cfe2ee}.cover .credit{position:absolute;left:54px;right:54px;bottom:26px;color:#dcecf4;max-width:720px}
.what .split{grid-template-columns:376px 1fr;gap:32px}.what .facts th{width:47%}.what table{line-height:1.3}.what th,.what td{padding:3px 0}.what td{padding-left:14px}.what .ship{margin:14px auto 0;width:776px}
.cutpage .top{margin:0 -22px}.cutpage .cap,.cutpage .top .credit{margin-left:22px;margin-right:22px}.cutpage .f-cut .cap{font-size:15px}.cutpage .text{font-size:15.5px;margin-top:10px}.box{border:2px solid var(--navy);padding:12px 16px;background:#eef4f8;margin-top:10px;display:grid;grid-template-columns:410px 1fr;gap:20px;align-items:center}.box figure{background:#fff;padding:10px 8px;border:1px solid #c4ced6}
.deck .split{margin-top:14px;grid-template-columns:1fr 1fr;font-size:15px}
.comp{padding-top:30px}.up{display:grid;grid-template-columns:390px 1fr;gap:28px}.low{display:grid;grid-template-columns:530px 1fr;gap:26px;margin-top:12px}.comp .low li+li{margin-top:9px}
.core,.steam,.console{display:grid;gap:30px}.core{grid-template-columns:311px 1fr;align-items:start}.core .text{font-size:15.5px}.insets{display:grid;grid-template-columns:190px 205px;gap:60px;margin-top:14px}.core .insets .cap{margin-right:-30px}
.steam{grid-template-columns:590px 1fr;gap:0 28px;padding-top:30px}.steam .right{padding-top:8px;font-size:15.5px}.steam .left .text{margin-top:6px}
.console{grid-template-columns:600px 1fr;gap:28px;padding-top:32px}.console .pair{gap:14px}.ph{display:grid;grid-template-columns:354px 1fr;gap:16px;margin:10px 0}.rows .sw{display:inline-block}.nums{font-weight:400;font-size:13px;color:var(--ink)}.ph .rows{margin-top:0}.ph .rows+.rows{margin-top:4px}
.years .split{grid-template-columns:500px 1fr;gap:44px;font-size:16.5px}.years th,.years td{padding-top:8px;padding-bottom:8px}.years .text>*+*{margin-top:20px}.years .wide.c2 tbody th{width:172px}
.now .split{grid-template-columns:1fr 1fr;gap:36px;font-size:16px}.now .split .text>*+*{margin-top:13px}.now .split figure+.credit{margin-bottom:18px}
.sources .cols{column-gap:32px;line-height:1.32;column-fill:balance}.sources li+li{margin-top:5px}.sources li{padding-left:13px}.sources li::before{content:"";position:absolute;left:0;top:.55em;width:5px;height:5px;background:var(--red)}.sources li ul{margin-top:3px}.sources li li{margin-top:1px}.sources a{overflow-wrap:anywhere;text-decoration:none}
@media screen and (min-width:1210px) and (min-height:850px){.page{zoom:1.1}}@media screen and (min-width:1640px) and (min-height:1100px){.page{zoom:1.35}}
@media screen and (max-width:1089px){body{background:#fff;font-size:17px;line-height:1.5}.page{width:auto;max-width:760px;min-height:0;margin:0 auto;padding:36px 18px 62px}.page::before{height:7px}.foot{padding:0 18px;font-size:13px}h2{font-size:29px}
.cols{columns:1}.split,.pair,.core,.steam,.console,.ph,.up,.low,.what .split,.years .split,.now .split,.deck .split{display:block}.split>*+*,.pair>*+*,.right,.ph>*+*,.text,.left .text{margin-top:18px}.core,.steam,.console,.up{display:flex;flex-direction:column;gap:0}.core .left{order:2;margin-top:18px}.core .right,.console .right,.steam .right,.up .text{margin-top:0}.console .left,.steam .left,.up figure{order:2;margin-top:20px}
.box{display:block}.box>*+*{margin-top:14px}.cutpage .text,.deck .split,.core .text,.steam .right,.years .split{font-size:17px}.credit,.cap,.nums{font-size:14px}.cutpage .f-cut .cap{font-size:15px}.tap{display:block;font-weight:400}figure{margin-top:14px}.cutpage .top{margin:0 -10px}.cutpage .cap,.cutpage .top .credit{margin-left:10px;margin-right:10px}.what .ship{width:auto}.now .split{font-size:17px}.insets{grid-template-columns:1fr 1fr;gap:20px}.core .insets .cap{margin-right:0}
.half{overflow:hidden}.half.b{display:block;margin-top:10px}.half img{aspect-ratio:1111/416;object-fit:cover;object-position:left}.half.b img{object-position:right}
.wide.c3 th,.wide.c3 td{font-size:15px}.wide.c2 tbody th{width:112px}.facts th{width:40%}li+li{margin-top:9px}a.pic{display:block}.sources{font-size:16px}
.cover{max-width:none;padding:0;display:flex;flex-direction:column;background:#0a2b44 linear-gradient(180deg,#123a5e,#0a2b44 70%)}.ct{position:static;padding:36px 20px 0;order:0}h1{font-size:clamp(46px,14.5vw,96px)}.lead{font-size:21px}.sub{font-size:17px}.art{position:static;height:auto;order:1;margin-top:-16%}.cover .credit{position:static;order:2;margin:0;padding:16px 20px 26px;background:#0a2b44;max-width:none}}
@media print{@page{size:11in 8.5in;margin:0}body{background:#fff}.page{margin:0;break-after:page;break-inside:avoid;min-height:8.5in}.page:last-child{break-after:auto}a{color:inherit;text-decoration:none}}
`;
const out = pages.map((p, i) => { if (!i) return cover(p); const [c, h] = body(p); return `<section class="page ${c}" id="p${i + 1}">${h}<div class="foot"><span>NS <em>Savannah</em></span><b>${i + 1}</b></div></section>`; });
const doc = `<!DOCTYPE html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>NS Savannah: Drawings and facts</title><meta name="description" content="A booklet of drawings and facts about the NS Savannah, the first nuclear-powered merchant ship."><style>${css}</style></head>\n<body>\n${out.join('\n')}\n</body></html>\n`;
fs.writeFileSync(path.join(OUT, 'index.html'), doc);

/* ---------- checks: nothing lost, nothing that should not show ---------- */
const plain = s => s.replace(/\{\w+\}/g, ' ').replace(/<svg[\s\S]*?<\/svg>/g, ' ').replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<wbr>/g, '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/https?:\/\//g, '').replace(/[*\s\u00a0|]+/g, '');
const hay = plain(doc); let bad = 0; for (const l of raw.split(/^## Page /m).slice(1).join('\n').split('\n').slice(1)) { if (!l.trim() || /^(\[|---|\d+\. [A-Z].*$(?<!\.)|\|[-| ]+\|$)/.test(l)) continue; for (const c of l.replace(/^#+ |^\s*\* |^\d+\. |^> \w+: /, '').split('|')) { const q = plain(c); if (q && !hay.includes(q)) { bad++; console.log('NOT ON A PAGE:', c.trim().slice(0, 100)); } } }
if (/<!--|\[Pict|\[Box/i.test(doc)) { bad++; console.log('layout notes or comments left in the page'); }
console.log(`${pages.length} pages, index.html ${Math.round(doc.length / 1024)} KB`); notes.forEach(n => { bad++; console.log('CREDIT:', n); }); { const t = doc.replace(/<style[\s\S]*?<\/style>|<[^>]+>/g, ' '); if (/["'–—]/.test(t)) { bad++; console.log('straight quote or dash in the text:', t.match(/.{20}["'–—].{10}/g)); } }

(async () => {
  if (process.argv.includes('--html')) return; const { chromium } = require('playwright-core'), b = await chromium.launch(), url = 'file://' + path.join(OUT, 'index.html');
  const c = await b.newContext({ viewport: { width: 1056, height: 816 }, deviceScaleFactor: 2, javaScriptEnabled: true }), g = await c.newPage(); const ext = []; g.on('request', r => { if (!r.url().startsWith('file:')) ext.push(r.url()); }); await g.goto(url); await g.emulateMedia({ media: 'print' });
  await g.evaluate(() => Promise.all([...document.images].map(i => i.decode())));
  for (const r of await g.evaluate(() => [...document.querySelectorAll('.page')].map((p, i) => { const t = p.getBoundingClientRect(), f = p.querySelector('.foot'), lim = f ? f.getBoundingClientRect().top : t.bottom; let low = 0, wide = []; p.querySelectorAll('p,li,td,th,figure,table,aside,h2').forEach(e => { const q = e.getBoundingClientRect(); low = Math.max(low, q.bottom); if (q.right > t.right + 1 || q.left < t.left - 1) wide.push(e.textContent.slice(0, 30)); }); return { n: i + 1, h: Math.round(t.height), free: Math.round(lim - low), wide }; }))) { const over = r.h > 817 || r.free < 4; if (over || r.wide.length) bad++; console.log(`page ${r.n}: ${over ? 'TOO FULL, ' : ''}height ${r.h}, free ${r.free} px`, r.wide.join(' | ')); }
  const pgs = await g.$$('.page'); for (let i = 0; i < pgs.length; i++) await pgs[i].screenshot({ path: path.join(OUT, `page_${String(i + 1).padStart(2, '0')}.png`) });
  /* links to picture files would point into this folder from inside the PDF */ await g.evaluate(() => document.querySelectorAll('a.pic').forEach(a => { a.removeAttribute('href'); a.removeAttribute('title'); }));
  /* JPEG goes into a PDF as it is; WebP would be unpacked and make it three times as large */ for (const im of await g.$$('img[src$=".webp"]')) { const d = 'data:image/webp;base64,' + fs.readFileSync(path.join(OUT, await im.getAttribute('src'))).toString('base64'); await im.evaluate(async (e, d) => { const q = new Image(); q.src = d; await q.decode(); const c = document.createElement('canvas'); c.width = q.naturalWidth; c.height = q.naturalHeight; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(q, 0, 0); e.src = c.toDataURL('image/jpeg', .86); await e.decode(); }, d); }
  await g.pdf({ path: path.join(OUT, 'ns-savannah-booklet.pdf'), preferCSSPageSize: true, printBackground: true, tagged: true, outline: true });
  const s = await (await b.newContext({ viewport: { width: 1640, height: 900 } })).newPage(); fs.mkdirSync(path.join(OUT, 'work'), { recursive: true }); fs.writeFileSync(path.join(OUT, 'work', 'sheet.html'), `<body style="margin:0;padding:16px;background:#c9d3da;display:grid;grid-template-columns:repeat(4,1fr);gap:16px">${pgs.map((q, i) => `<img style="width:100%;display:block" src="../page_${String(i + 1).padStart(2, '0')}.png">`).join('')}</body>`); await s.goto('file://' + path.join(OUT, 'work', 'sheet.html')); await s.screenshot({ path: path.join(OUT, 'contact_sheet.png'), fullPage: true });
  if (ext.length) { bad++; console.log('OUTSIDE REQUESTS:', ext); } console.log('pdf', Math.round(fs.statSync(path.join(OUT, 'ns-savannah-booklet.pdf')).size / 1024), 'KB'); await b.close(); if (process.argv.includes('--site') && !bad) await site(); console.log(bad ? `${bad} problem(s)` : 'all checks passed'); process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error(e); process.exit(1); });

/* ---------- THE WEBSITE: node build.js --site ---------- */
/* nss-booklet.html has the head, the menu and the footer of ns-savannah.html, so the two stay alike. The classes and colors of the booklet get k- in front of their
 * names and every rule stands under .booklet, so site.css and the booklet do not touch each other. The cover is a picture here, and the pictures are
 * no wider than twice the size they are shown at; each opens the large one. The ship herself is already nss-side there, so the compartment's side view is nss-compartment. Every file begins with nss-: site/build_site.js holds them back by that name. */
const WIDE = { boil: 1360, consB: 1200, consP: 900, core: 800, fuel: 480, rod: 400, gone: 1000, side: 900, steam: 1360, photo: 1000 };
/* what site.css gives every heading, taken back; on a phone the cover picture is cut to the ship and fades in under the title */
const WEB = `.booklet h1,.booklet h2,.booklet h3{text-transform:none;letter-spacing:0;overflow-wrap:normal}.booklet h1{font-family:"Helvetica Neue",Helvetica,Arial,sans-serif;font-weight:700}
@media screen and (max-width:1089px){.booklet .k-art{aspect-ratio:1056/560;object-fit:cover;object-position:50% 78%;margin-top:0;mask-image:linear-gradient(transparent,#000 22%)}}
`;
async function site() {
  const ROOT = path.join(__dirname, '..', '..'), SHOTS = path.join(ROOT, 'site', 'shots'), { chromium } = require('playwright-core'), b = await chromium.launch(), g = await b.newPage({ viewport: { width: 1056, height: 816 }, deviceScaleFactor: 2 });
  const named = n => n.replace(/^side/, 'compartment'), put = (n, d) => fs.writeFileSync(path.join(SHOTS, 'nss-' + named(n) + '.webp'), typeof d === 'string' ? Buffer.from(d.split(',')[1], 'base64') : d);
  const size = (type, buf, w, q) => g.evaluate(async ([src, W, q]) => { const i = new Image(); i.src = src; await i.decode(); let s = i, sw = i.width, sh = i.height; const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(s, 0, 0, w, h); s = c; sw = w; sh = h; }; while (sw > W * 2) mk(sw >> 1, sh >> 1); mk(W, Math.round(W * i.height / i.width)); return s.toDataURL('image/webp', q); }, [`data:image/${type};base64,${buf.toString('base64')}`, w, q]);
  await g.goto('file://' + path.join(OUT, 'index.html')); await g.evaluate(() => Promise.all([...document.images].map(i => i.decode())));
  const first = await (await g.$('.cover')).screenshot(); await g.addStyleTag({ content: '.ct,.cover .credit{visibility:hidden}' }); const art = await (await g.$('.cover')).screenshot();
  put('cover', await size('png', art, 1600, .8)); put('booklet', await size('png', first, 1000, .82));
  for (const [k, z] of Object.entries(SIZES)) { const small = path.join(IMG, k + '.webp'), big = path.join(IMG, k + '_large.webp'); if (k === 'lines' || !doc.includes(`img/${k}.webp`)) continue; put(k, WIDE[k] ? await size('webp', fs.readFileSync(z.big ? big : small), WIDE[k], .78) : fs.readFileSync(small)); if (z.big) put(k + '_large', fs.readFileSync(big)); }
  fs.copyFileSync(path.join(IMG, 'ship_scale.svg'), path.join(SHOTS, 'nss-ship_scale.svg')); fs.copyFileSync(path.join(OUT, 'ns-savannah-booklet.pdf'), path.join(ROOT, 'site', 'nss-booklet.pdf')); await b.close();
  const k = s => s.replace(/--(\w+)/g, '--k-$1').replace(/\.([a-zA-Z][\w-]*)/g, '.k-$1');
  const style = k(css.replace(/@media print\{.*\n/, '').replace(/html\{[^}]*\}/, '')).replace(/([^{}]+)\{/g, (q, sel) => /^\s*@/.test(sel) ? q : sel.trim().split(',').map(x => /^(:root|body)$/.test(x) ? '.booklet' : '.booklet ' + x).join(',') + '{') + WEB;
  const pagesOut = out.join('\n').replace(/<svg class="art"[\s\S]*?<\/svg>/, `<img class="art" src="img/cover.webp" width="1600" height="1236" alt="NS Savannah at sea, in front of one of her deck plans">`).replace(/class="([^"]+)"/g, (q, c) => `class="${c.trim().split(/\s+/).map(x => 'k-' + x).join(' ')}"`).replace(/(src|href)="img\//g, '$1="site/shots/nss-').replace(/shots\/nss-side/g, 'shots/nss-compartment').replace(/<img (?!class)/g, '<img loading="lazy" ');
  const page = fs.readFileSync(path.join(ROOT, 'ns-savannah.html'), 'utf8'), at = page.indexOf('<main'), to = page.indexOf('<footer class="site-footer"'), NAME = 'NS Savannah, the booklet: Reactor Dynamics', ABOUT = 'A booklet of drawings and facts about the NS Savannah, the first nuclear-powered merchant ship: why she was built, how she worked and what became of her.';
  const head = page.slice(0, at).replace(/<title>[^<]*/, '<title>' + NAME).replace(/((?:og|twitter):title" content=")[^"]*/g, '$1' + NAME).replace(/((?:name="description"|og:description"|twitter:description") content=")[^"]*/g, '$1' + ABOUT).replace(/reactordynamics\.com\/ns-savannah\.html/g, 'reactordynamics.com/nss-booklet.html').replace('</head>', `<style>${style}</style>\n</head>`);
  const bar = '<p class="booklet-bar"><a href="ns-savannah.html">&larr; The ship&rsquo;s page</a><a href="site/nss-booklet.pdf" download="ns-savannah-booklet.pdf">Download as PDF</a></p>';
  const html = `${head}<!-- MADE BY Blueprint/nss_booklet/build.js from booklet.md: change it there. Test site only: TEST_PAGES in site/build_site.js. -->\n<main>\n${bar}\n<div class="booklet">\n${pagesOut}\n</div>\n${bar}\n</main>\n\n${page.slice(to)}`;
  fs.writeFileSync(path.join(ROOT, 'nss-booklet.html'), html); console.log('website: nss-booklet.html', Math.round(html.length / 1024), 'KB');
}
